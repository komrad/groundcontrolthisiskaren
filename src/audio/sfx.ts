/**
 * Web Audio sound bank. Files live in public/assets/sfx/<id>.mp3 (see scripts/gen-sfx.mjs).
 * Missing files fall back to a short synthesized blip so modules never break.
 */

export const SFX_IDS = [
  "toggle_switch", "push_button", "knob_detent", "knob_turn", "breaker_pull", "breaker_push", "lever_clunk",
  "lever_slide", "keypad_beep", "crank", "cover_flip", "paper", "whoosh_soft",
  "module_solved", "strike", "master_caution", "master_warning_loop", "stall_shaker_loop", "seatbelt_chime",
  "needy_alert", "timer_tick", "timer_tick_fast",
  "radio_squelch_on", "radio_squelch_off", "radio_static_loop", "radio_connect",
  "engine_drone_loop", "rain_windshield_loop", "turbulence_rattle", "thunder_near", "thunder_far", "wipers_loop",
  "crash", "touchdown", "applause", "coffee_slurp", "nails_tapping",
  "gpws_pull_up", "gpws_terrain", "gpws_sink_rate", "gpws_too_low", "gpws_minimums", "gpws_retard",
  "music_hold", "music_tension",
] as const;
export type SfxId = (typeof SFX_IDS)[number];

export interface LoopHandle {
  setVolume(v: number, ramp?: number): void;
  stop(fade?: number): void;
}

class SoundBank {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxBus!: GainNode;
  musicBus!: GainNode;
  ambienceBus!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private lastPlayed = new Map<string, number>();

  /** Must be called from a user gesture. */
  async init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.bus(0.9);
    this.musicBus = this.bus(0.35);
    this.ambienceBus = this.bus(0.7);
    // Preload everything in the background.
    for (const id of SFX_IDS) void this.load(id);
  }

  private bus(gain: number) {
    const g = this.ctx!.createGain();
    g.gain.value = gain;
    g.connect(this.master);
    return g;
  }

  load(id: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return Promise.resolve(null);
    const hit = this.buffers.get(id);
    if (hit) return Promise.resolve(hit);
    let p = this.loading.get(id);
    if (!p) {
      p = fetch(`/assets/sfx/${id}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((ab) => this.ctx!.decodeAudioData(ab))
        .then((b) => {
          this.buffers.set(id, b);
          return b;
        })
        .catch(() => null);
      this.loading.set(id, p);
    }
    return p;
  }

  /** Fire-and-forget one-shot. */
  play(id: string, opts: { volume?: number; rate?: number; bus?: "sfx" | "music" | "ambience"; pan?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    // Avoid machine-gunning the same sound within 30 ms.
    const now = ctx.currentTime;
    if ((this.lastPlayed.get(id) ?? -1) > now - 0.03) return;
    this.lastPlayed.set(id, now);
    const buf = this.buffers.get(id);
    if (!buf) {
      void this.load(id).then((b) => (b ? this.play(id, opts) : this.blip()));
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = opts.volume ?? 1;
    let node: AudioNode = g;
    if (opts.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = opts.pan;
      g.connect(p);
      node = p;
    }
    src.connect(g);
    node.connect(opts.bus === "music" ? this.musicBus : opts.bus === "ambience" ? this.ambienceBus : this.sfxBus);
    src.start();
  }

  /** Start a seamless loop. */
  loop(id: string, volume = 1, bus: "sfx" | "music" | "ambience" = "ambience", fadeIn = 1): LoopHandle {
    const ctx = this.ctx;
    const g = ctx?.createGain();
    let src: AudioBufferSourceNode | null = null;
    let stopped = false;
    if (ctx && g) {
      g.gain.value = 0;
      g.connect(bus === "music" ? this.musicBus : bus === "sfx" ? this.sfxBus : this.ambienceBus);
      void this.load(id).then((buf) => {
        if (!buf || stopped) return;
        src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(g);
        src.start();
        g.gain.setTargetAtTime(volume, ctx.currentTime, fadeIn / 3);
      });
    }
    return {
      setVolume(v, ramp = 0.3) {
        if (ctx && g) g.gain.setTargetAtTime(v, ctx.currentTime, ramp / 3);
      },
      stop(fade = 0.5) {
        stopped = true;
        if (!ctx || !g) return;
        g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
        const s = src;
        setTimeout(() => {
          try { s?.stop(); } catch { /* already stopped */ }
          g.disconnect();
        }, fade * 1000 + 200);
      },
    };
  }

  /** Simple synthesized beep (fallback and Morse tones). */
  tone(freq: number, dur: number, volume = 0.2, type: OscillatorType = "sine") {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.005);
    g.gain.setValueAtTime(volume, t + dur - 0.01);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private blip() {
    this.tone(880, 0.05, 0.08, "square");
  }

  setMasterVolume(v: number) {
    if (this.master) this.master.gain.value = v;
  }
}

export const sound = new SoundBank();
