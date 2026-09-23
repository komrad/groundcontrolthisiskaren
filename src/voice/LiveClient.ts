import { RadioFX } from "./RadioFX";

export type LinkState = "offline" | "connecting" | "online" | "closing" | "error";

export interface LiveCallbacks {
  onState?(s: LinkState, detail?: string): void;
  onPilotText?(delta: string): void;
  onKarenText?(delta: string): void;
  /** Backend (manual desk) text, for the transcript. */
  onDeskText?(delta: string): void;
  /** True while the backend works on a delegated request. */
  onDelegating?(busy: boolean): void;
  onKarenSpeaking?(on: boolean): void;
}

/**
 * GPT-Live over WebRTC. The server exchanges our SDP offer for an answer (POST /api/session);
 * audio flows on media tracks, JSON events on the "oai-events" data channel.
 */
export class LiveClient {
  state: LinkState = "offline";
  radio: RadioFX | null = null;
  micLevel = 0;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private mic: MediaStream | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micBuf = new Float32Array(512);
  private pendingDelegations = new Set<string>();
  private eventSeq = 0;
  private closeResolve: (() => void) | null = null;
  sessionId = "";
  usage: unknown = null;
  private testDest: MediaStreamAudioDestinationNode | null = null;
  private testCtx: AudioContext | null = null;

  /** Test mode only (?nomic): play an audio file into Karen's "microphone". */
  async injectAudio(url: string) {
    if (!this.testDest || !this.testCtx) throw new Error("injectAudio needs ?nomic test mode");
    const buf = await this.testCtx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const src = this.testCtx.createBufferSource();
    src.buffer = buf;
    src.connect(this.testDest);
    src.start();
    return buf.duration;
  }

  constructor(private cb: LiveCallbacks) {}

  private set(s: LinkState, detail?: string) {
    this.state = s;
    this.cb.onState?.(s, detail);
  }

  async connect(opts: { voice: string; difficulty: string; audioCtx: AudioContext; silentMic?: boolean }) {
    this.set("connecting");
    try {
      const pc = (this.pc = new RTCPeerConnection());
      pc.addEventListener("track", (e) => {
        const stream = e.streams[0] ?? new MediaStream([e.track]);
        this.radio?.dispose();
        this.radio = new RadioFX(stream);
        this.radio.onSpeaking = (on) => this.cb.onKarenSpeaking?.(on);
      });
      if (opts.silentMic) {
        // Test mode: a silent track so the session can start without microphone access.
        const dest = opts.audioCtx.createMediaStreamDestination();
        // Near-silent noise keeps audio frames (and the session timeline) flowing.
        const osc = opts.audioCtx.createOscillator();
        const g = opts.audioCtx.createGain();
        g.gain.value = 0.0005;
        osc.connect(g).connect(dest);
        osc.start();
        this.testDest = dest;
        this.testCtx = opts.audioCtx;
        this.mic = dest.stream;
      } else {
        this.mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      }
      for (const track of this.mic.getAudioTracks()) pc.addTrack(track, this.mic);
      const src = opts.audioCtx.createMediaStreamSource(this.mic);
      this.micAnalyser = opts.audioCtx.createAnalyser();
      this.micAnalyser.fftSize = 512;
      src.connect(this.micAnalyser);

      const dc = (this.dc = pc.createDataChannel("oai-events"));
      dc.addEventListener("message", (e) => this.onEvent(JSON.parse(e.data)));
      dc.addEventListener("close", () => {
        if (this.state !== "offline") this.set("offline");
        this.closeResolve?.();
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc);
      const sdp = pc.localDescription?.sdp;
      if (!sdp) throw new Error("Missing local SDP offer");
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp, voice: opts.voice, difficulty: opts.difficulty }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(`${body.error ?? "Session failed"}${body.detail ? `: ${JSON.stringify(body.detail)}` : ""}`);
      }
      const result = await res.json();
      this.sessionId = result.session?.id ?? "";
      await pc.setRemoteDescription({ type: "answer", sdp: result.transport.sdp });
      // Wait for session.started (set in onEvent)
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("Timed out waiting for session.started")), 15000);
        const check = () => {
          if (this.state === "online") {
            clearTimeout(t);
            resolve();
          } else if (this.state === "error" || this.state === "offline") {
            clearTimeout(t);
            reject(new Error("Connection failed"));
          } else setTimeout(check, 50);
        };
        check();
      });
    } catch (err) {
      this.cleanup();
      this.set("error", err instanceof Error ? err.message : String(err));
      throw err;
    }
  }

  private onEvent(ev: any) {
    switch (ev.type) {
      case "session.started":
        this.sessionId = ev.session?.id ?? this.sessionId;
        this.set("online");
        break;
      case "session.input_transcript.delta":
        this.cb.onPilotText?.(ev.delta);
        break;
      case "session.output_transcript.delta":
        this.cb.onKarenText?.(ev.delta);
        break;
      case "session.delegation.created":
        this.pendingDelegations.add(ev.delegation?.id);
        this.cb.onDelegating?.(true);
        break;
      case "response.event": {
        const inner = ev.event ?? {};
        if (inner.type === "response.output_text.delta") this.cb.onDeskText?.(inner.delta);
        if (inner.type === "response.completed" || inner.type === "response.failed" || inner.type === "response.incomplete") {
          this.pendingDelegations.delete(ev.delegation_id);
          if (!this.pendingDelegations.size) this.cb.onDelegating?.(false);
          if (inner.type !== "response.completed") console.warn("[live] backend", inner.type, inner);
        }
        break;
      }
      case "session.closed":
        this.usage = ev.usage;
        console.log("[live] session closed", ev.usage);
        this.closeResolve?.();
        this.cleanup();
        this.set("offline");
        break;
      case "error":
        console.warn("[live] error", ev);
        break;
      default:
        if (localStorage.getItem("karen.debug")) console.log("[live]", ev.type, ev);
    }
  }

  private send(ev: Record<string, unknown>) {
    if (this.dc?.readyState !== "open") return;
    this.dc.send(JSON.stringify({ event_id: `app_${++this.eventSeq}`, ...ev }));
  }

  /** Background facts Karen can use (not spoken immediately). */
  think(content: string) {
    this.send({ type: "session.thinking.append", delegation_id: null, content });
  }

  /** Trusted instruction for Karen (can interrupt her). */
  instruct(content: string) {
    this.send({ type: "session.instructions.append", delegation_id: null, content });
  }

  /** Push-to-talk: disable the mic track without ending the session. */
  setMicOpen(open: boolean) {
    for (const t of this.mic?.getAudioTracks() ?? []) t.enabled = open;
  }

  update(dt: number) {
    this.radio?.update(dt);
    if (this.micAnalyser) {
      this.micAnalyser.getFloatTimeDomainData(this.micBuf);
      let s = 0;
      for (const v of this.micBuf) s += v * v;
      const open = this.mic?.getAudioTracks()[0]?.enabled ?? false;
      this.micLevel = open ? Math.min(1, Math.sqrt(s / this.micBuf.length) * 8) : 0;
    }
  }

  /** Graceful close: ask the server to finalize, then tear down. */
  async close() {
    if (!this.dc || this.dc.readyState !== "open") {
      this.cleanup();
      return;
    }
    this.set("closing");
    const done = new Promise<void>((r) => (this.closeResolve = r));
    this.send({ type: "session.close" });
    await Promise.race([done, new Promise((r) => setTimeout(r, 6000))]);
    this.cleanup();
    this.set("offline");
  }

  private cleanup() {
    this.mic?.getTracks().forEach((t) => t.stop());
    this.dc?.close();
    this.pc?.close();
    this.radio?.dispose();
    this.radio = null;
    this.mic = null;
    this.dc = null;
    this.pc = null;
  }
}

function waitForIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", on);
      // Proceed with what we have rather than failing.
      resolve();
    }, 4000);
    function on() {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timeout);
      pc.removeEventListener("icegatheringstatechange", on);
      resolve();
    }
    pc.addEventListener("icegatheringstatechange", on);
    void reject;
  });
}
