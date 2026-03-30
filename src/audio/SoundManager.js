/**
 * SoundManager.js
 * Procedural sound effects and ambient audio using Web Audio API.
 * No external sound files required.
 *
 * Vanilla JS, ES module.
 */

export class SoundManager {
  /**
   * @param {AudioContext} [audioCtx]  Optional shared AudioContext
   */
  constructor(audioCtx) {
    this._ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    this._masterGain = this._ctx.createGain();
    this._masterGain.gain.value = 0.6;
    this._masterGain.connect(this._ctx.destination);

    // Ambient nodes (long-running, started/stopped explicitly)
    this._engineDrone = null;
    this._windNoise = null;
    this._warningAlarm = null;
    this._ambientRunning = false;
  }

  /** Resume AudioContext (must be called from a user gesture). */
  async resume() {
    if (this._ctx.state === 'suspended') {
      await this._ctx.resume();
    }
  }

  // ====================================================================
  //  SOUND EFFECTS
  // ====================================================================

  /** Valve close — correct: metallic clunk + pressure hiss. */
  valveCorrect() {
    const t = this._ctx.currentTime;

    // Metallic clunk: short low-frequency impact
    this._playTone(80, 'sine', 0.4, 0.08, t);
    this._playTone(160, 'square', 0.15, 0.05, t);

    // Pressure hiss: filtered noise
    this._playNoiseBurst(0.3, 0.4, 2000, 'highpass', t + 0.05);
  }

  /** Valve close — wrong: engine sputter + alarm. */
  valveWrong() {
    const t = this._ctx.currentTime;

    // Sputtering: rapid low tones
    for (let i = 0; i < 6; i++) {
      this._playTone(60 + Math.random() * 40, 'sawtooth', 0.2, 0.06, t + i * 0.08);
    }

    // Alarm beep
    this._playTone(800, 'square', 0.3, 0.15, t + 0.5);
    this._playTone(800, 'square', 0.3, 0.15, t + 0.75);
  }

  /** Radio tune click: single short click per frequency increment. */
  radioTuneClick() {
    const t = this._ctx.currentTime;
    this._playTone(3000, 'square', 0.1, 0.01, t);
    this._playNoiseBurst(0.08, 0.02, 4000, 'highpass', t);
  }

  /** TX success: confirmation beep + radio crackle. */
  txSuccess() {
    const t = this._ctx.currentTime;
    this._playTone(880, 'sine', 0.25, 0.12, t);
    this._playTone(1100, 'sine', 0.25, 0.12, t + 0.15);
    this._playNoiseBurst(0.1, 0.15, 1500, 'bandpass', t + 0.3);
  }

  /** TX failure: static burst + error buzz. */
  txFailure() {
    const t = this._ctx.currentTime;
    this._playNoiseBurst(0.35, 0.3, 1200, 'bandpass', t);
    this._playTone(200, 'sawtooth', 0.3, 0.3, t + 0.1);
  }

  /** Breaker flip — correct: electrical clunk + hum. */
  breakerCorrect() {
    const t = this._ctx.currentTime;

    // Clunk
    this._playTone(100, 'sine', 0.3, 0.04, t);
    this._playNoiseBurst(0.12, 0.03, 800, 'lowpass', t);

    // Electrical hum (60 Hz style, brief)
    this._playTone(120, 'sine', 0.08, 0.3, t + 0.05);
  }

  /** Breaker flip — wrong: spark + buzzer. */
  breakerWrong() {
    const t = this._ctx.currentTime;

    // Spark: short bright noise
    this._playNoiseBurst(0.3, 0.06, 6000, 'highpass', t);

    // Buzzer
    this._playTone(150, 'sawtooth', 0.35, 0.25, t + 0.08);
    this._playTone(150, 'sawtooth', 0.35, 0.25, t + 0.4);
  }

  /** Strike alarm: loud alarm + designed to pair with cockpit shake. */
  strikeAlarm() {
    const t = this._ctx.currentTime;

    // Two-tone alarm, repeated
    for (let i = 0; i < 4; i++) {
      this._playTone(700, 'square', 0.35, 0.12, t + i * 0.3);
      this._playTone(500, 'square', 0.35, 0.12, t + i * 0.3 + 0.15);
    }
  }

  /** Module complete: pleasant ascending chime. */
  moduleComplete() {
    const t = this._ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      this._playTone(freq, 'sine', 0.2, 0.15, t + i * 0.12);
    });
  }

  /** Game win: touchdown rumble + triumphant tone + applause noise. */
  gameWin() {
    const t = this._ctx.currentTime;

    // Touchdown rumble
    this._playTone(50, 'sine', 0.3, 0.6, t);
    this._playNoiseBurst(0.15, 0.5, 300, 'lowpass', t);

    // Triumphant chime
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      this._playTone(f, 'sine', 0.2, 0.25, t + 0.8 + i * 0.18);
    });

    // Applause: shaped noise
    this._playNoiseBurst(0.1, 1.5, 3000, 'bandpass', t + 1.5);
  }

  /** Game lose: explosion rumble + descending tone + silence. */
  gameLose() {
    const t = this._ctx.currentTime;

    // Explosion: loud noise + sub-bass
    this._playNoiseBurst(0.5, 0.8, 500, 'lowpass', t);
    this._playTone(40, 'sine', 0.5, 0.8, t);

    // Descending whine
    const osc = this._ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, t + 0.5);
    osc.frequency.exponentialRampToValueAtTime(50, t + 2.0);

    const g = this._ctx.createGain();
    g.gain.setValueAtTime(0.2, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);

    osc.connect(g);
    g.connect(this._masterGain);
    osc.start(t + 0.5);
    osc.stop(t + 2.5);
  }

  // ====================================================================
  //  AMBIENT AUDIO
  // ====================================================================

  /** Start all ambient layers (engine drone, wind noise, warning beeps). */
  startAmbient() {
    if (this._ambientRunning) return;
    this._ambientRunning = true;
    this._startEngineDrone();
    this._startWindNoise();
  }

  /** Stop all ambient layers. */
  stopAmbient() {
    this._ambientRunning = false;

    if (this._engineDrone) {
      this._engineDrone.osc1.stop();
      this._engineDrone.osc2.stop();
      this._engineDrone = null;
    }
    if (this._windNoise) {
      this._windNoise.source.stop();
      this._windNoise = null;
    }
    this.stopWarningAlarm();
  }

  /**
   * Start an intermittent warning alarm. Escalate rate with strikes.
   * @param {number} [strikes=0]  Current number of strikes (0-2)
   */
  startWarningAlarm(strikes = 0) {
    this.stopWarningAlarm();

    const intervalMs = Math.max(800, 2000 - strikes * 500);
    this._warningAlarm = setInterval(() => {
      const t = this._ctx.currentTime;
      this._playTone(900, 'square', 0.08, 0.06, t);
    }, intervalMs);
  }

  /** Stop the warning alarm beeps. */
  stopWarningAlarm() {
    if (this._warningAlarm) {
      clearInterval(this._warningAlarm);
      this._warningAlarm = null;
    }
  }

  // ====================================================================
  //  PRIVATE HELPERS
  // ====================================================================

  _startEngineDrone() {
    const ctx = this._ctx;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55; // Low rumble

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 110; // Harmonic

    const gain = ctx.createGain();
    gain.gain.value = 0.04;

    // Subtle LFO to add vibration feel
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 3;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 5;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfo.start(now);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this._masterGain);

    osc1.start(now);
    osc2.start(now);

    this._engineDrone = { osc1, osc2, gain, lfo };
  }

  _startWindNoise() {
    const ctx = this._ctx;
    const bufferSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    // Shape the wind: low-pass to sound like rushing air
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    lp.Q.value = 1;

    const gain = ctx.createGain();
    gain.gain.value = 0.015;

    source.connect(lp);
    lp.connect(gain);
    gain.connect(this._masterGain);
    source.start();

    this._windNoise = { source, gain };
  }

  /**
   * Play a single tone burst.
   * @param {number} freq  Frequency in Hz
   * @param {OscillatorType} type
   * @param {number} volume  0-1
   * @param {number} duration  Seconds
   * @param {number} startTime  AudioContext time
   */
  _playTone(freq, type, volume, duration, startTime) {
    const osc = this._ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;

    const gain = this._ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this._masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  /**
   * Play a shaped noise burst.
   * @param {number} volume  0-1
   * @param {number} duration  Seconds
   * @param {number} filterFreq  Filter frequency
   * @param {BiquadFilterType} filterType
   * @param {number} startTime  AudioContext time
   */
  _playNoiseBurst(volume, duration, filterFreq, filterType, startTime) {
    const ctx = this._ctx;
    const length = Math.ceil(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = 1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}
