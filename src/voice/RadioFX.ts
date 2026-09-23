import { sound, type LoopHandle } from "../audio/sfx";

/**
 * Turns Karen's clean WebRTC voice into a crackly VHF radio: band-limited, saturated, compressed,
 * with squelch bursts at the start and end of each transmission and a hiss bed while she talks.
 */
export class RadioFX {
  private analyser: AnalyserNode;
  private buf: Float32Array<ArrayBuffer>;
  private out: GainNode;
  private hiss: LoopHandle | null = null;
  private speaking = false;
  private quietFor = 0;
  private sink: HTMLAudioElement;
  level = 0;
  onSpeaking?: (on: boolean) => void;

  constructor(stream: MediaStream) {
    const ctx = sound.ctx!;
    // Chrome only pulls remote WebRTC audio into Web Audio if the stream is also attached to a media element.
    this.sink = new Audio();
    this.sink.muted = true;
    this.sink.srcObject = stream;
    void this.sink.play().catch(() => {});

    const src = ctx.createMediaStreamSource(stream);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 380;
    hp.Q.value = 0.9;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3200;
    lp.Q.value = 1.1;
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 1700;
    presence.gain.value = 6;
    presence.Q.value = 1.2;
    const drive = ctx.createWaveShaper();
    drive.curve = makeDriveCurve(4.5);
    drive.oversample = "2x";
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -28;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    this.out = ctx.createGain();
    this.out.gain.value = 1.35;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.buf = new Float32Array(this.analyser.fftSize);

    src.connect(hp).connect(presence).connect(lp).connect(drive).connect(comp).connect(this.out).connect(sound.master);
    src.connect(this.analyser);
    this.hiss = sound.loop("radio_static_loop", 0.0, "sfx", 0.2);
  }

  setVolume(v: number) {
    this.out.gain.value = 1.35 * v;
  }

  /** Call every frame. */
  update(dt: number) {
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    this.level = Math.min(1, rms * 9);
    const loud = rms > 0.012;
    if (loud) {
      this.quietFor = 0;
      if (!this.speaking) {
        this.speaking = true;
        sound.play("radio_squelch_on", { volume: 0.55 });
        this.hiss?.setVolume(0.55, 0.05);
        this.onSpeaking?.(true);
      }
    } else if (this.speaking) {
      this.quietFor += dt;
      if (this.quietFor > 0.7) {
        this.speaking = false;
        sound.play("radio_squelch_off", { volume: 0.5 });
        this.hiss?.setVolume(0.0, 0.2);
        this.onSpeaking?.(false);
      }
    }
  }

  dispose() {
    this.hiss?.stop(0.1);
    this.out.disconnect();
    this.sink.srcObject = null;
  }
}

function makeDriveCurve(k: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}
