/**
 * RadioFilter.js
 * Web Audio API filter chain that applies a cockpit radio effect to audio.
 * Band-pass 300-3400 Hz, light distortion, static hiss, random crackle,
 * squelch tones at start/end of transmissions.
 *
 * Vanilla JS, ES module.
 */

export class RadioFilter {
  /**
   * @param {AudioContext} audioCtx
   */
  constructor(audioCtx) {
    this._ctx = audioCtx;

    // ---- Band-pass filter (300 Hz – 3400 Hz) ----
    // Implemented as a high-pass at 300 Hz chained with a low-pass at 3400 Hz.
    this._highPass = this._ctx.createBiquadFilter();
    this._highPass.type = 'highpass';
    this._highPass.frequency.value = 300;
    this._highPass.Q.value = 0.7;

    this._lowPass = this._ctx.createBiquadFilter();
    this._lowPass.type = 'lowpass';
    this._lowPass.frequency.value = 3400;
    this._lowPass.Q.value = 0.7;

    // ---- Light distortion via WaveShaperNode ----
    this._distortion = this._ctx.createWaveShaper();
    this._distortion.curve = this._makeDistortionCurve(8); // subtle saturation
    this._distortion.oversample = '4x';

    // ---- Gain staging ----
    this._inputGain = this._ctx.createGain();
    this._inputGain.gain.value = 1.0;

    this._outputGain = this._ctx.createGain();
    this._outputGain.gain.value = 0.85;

    // ---- Noise floor (continuous static hiss) ----
    this._noiseGain = this._ctx.createGain();
    this._noiseGain.gain.value = 0; // starts silent until startNoise()
    this._noiseSource = null;

    // ---- Crackle scheduling ----
    this._crackleInterval = null;

    // ---- Wire the main chain ----
    // input -> highPass -> lowPass -> distortion -> outputGain
    this._inputGain.connect(this._highPass);
    this._highPass.connect(this._lowPass);
    this._lowPass.connect(this._distortion);
    this._distortion.connect(this._outputGain);

    // Noise merges into output independently
    this._noiseGain.connect(this._outputGain);
  }

  // ------------------------------------------------------------------ public

  /**
   * Connect an external source node (e.g. MediaStreamSource) into the filter
   * chain.
   * @param {AudioNode} sourceNode
   */
  connectSource(sourceNode) {
    sourceNode.connect(this._inputGain);
  }

  /**
   * Return the output node to connect to ctx.destination or another node.
   * @returns {GainNode}
   */
  getOutput() {
    return this._outputGain;
  }

  /** Start the continuous noise floor and periodic crackle. */
  startNoise() {
    if (!this._noiseSource) {
      this._noiseSource = this._createNoiseSource();
      this._noiseSource.connect(this._noiseGain);
      this._noiseSource.start();
    }
    this._noiseGain.gain.setValueAtTime(0.02, this._ctx.currentTime);

    // Schedule random crackle bursts every 10-30 s
    this._scheduleCrackle();
  }

  /** Stop noise floor and crackle. */
  stopNoise() {
    this._noiseGain.gain.setValueAtTime(0, this._ctx.currentTime);
    if (this._noiseSource) {
      this._noiseSource.stop();
      this._noiseSource.disconnect();
      this._noiseSource = null;
    }
    if (this._crackleInterval) {
      clearTimeout(this._crackleInterval);
      this._crackleInterval = null;
    }
  }

  /**
   * Play a short squelch click to mark start/end of a Karen transmission.
   * Call this when Karen starts or stops speaking.
   */
  playSquelch() {
    const now = this._ctx.currentTime;

    // Short burst of noise + a quick sine pop
    const osc = this._ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 1800;

    const oscGain = this._ctx.createGain();
    oscGain.gain.setValueAtTime(0.3, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(oscGain);
    oscGain.connect(this._outputGain);

    osc.start(now);
    osc.stop(now + 0.06);

    // Noise burst component
    const noiseBuf = this._createNoiseBuffer(0.05);
    const noiseSrc = this._ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;

    const nbGain = this._ctx.createGain();
    nbGain.gain.setValueAtTime(0.15, now);
    nbGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    noiseSrc.connect(nbGain);
    nbGain.connect(this._outputGain);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.05);
  }

  // ---------------------------------------------------------------- private

  /**
   * Generate a soft-clipping distortion curve.
   * @param {number} amount  Distortion intensity (1-50 range reasonable)
   * @returns {Float32Array}
   */
  _makeDistortionCurve(amount) {
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  /**
   * Create a white-noise AudioBufferSourceNode that loops.
   * @returns {AudioBufferSourceNode}
   */
  _createNoiseSource() {
    const bufferSize = 2 * this._ctx.sampleRate; // 2 seconds of noise
    const buffer = this._ctx.createBuffer(1, bufferSize, this._ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this._ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  /**
   * Create a short noise AudioBuffer (for crackle / squelch).
   * @param {number} durationSec
   * @returns {AudioBuffer}
   */
  _createNoiseBuffer(durationSec) {
    const length = Math.ceil(this._ctx.sampleRate * durationSec);
    const buffer = this._ctx.createBuffer(1, length, this._ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Schedule periodic crackle bursts every 10-30 seconds. */
  _scheduleCrackle() {
    const delayMs = 10000 + Math.random() * 20000; // 10-30 s
    this._crackleInterval = setTimeout(() => {
      this._playCrackle();
      if (this._noiseSource) {
        this._scheduleCrackle();
      }
    }, delayMs);
  }

  /** Play a brief static crackle burst. */
  _playCrackle() {
    const now = this._ctx.currentTime;
    const duration = 0.05 + Math.random() * 0.1; // 50-150 ms
    const noiseBuf = this._createNoiseBuffer(duration);
    const src = this._ctx.createBufferSource();
    src.buffer = noiseBuf;

    const gain = this._ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Band-limit the crackle to radio range
    const bp = this._ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1500;
    bp.Q.value = 0.5;

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this._outputGain);

    src.start(now);
    src.stop(now + duration);
  }
}
