/**
 * HumeClient.js
 * Hume AI EVI 3 WebSocket client for Karen voice integration.
 * Drop-in replacement for RealtimeClient.js with the same public interface.
 * Vanilla JS, ES module.
 */

const EVI_URL = 'wss://api.hume.ai/v0/evi/chat';

export class HumeClient {
  constructor() {
    /** @type {WebSocket|null} */
    this._ws = null;
    this._connected = false;

    // Public callbacks — set these before calling connect()
    /**
     * @callback AudioCallback
     * @param {ArrayBuffer} pcmChunk  Raw PCM16 audio data
     * @param {number} sampleRate     Sample rate of the audio (typically 48000)
     */
    this.onAudioReceived = null;

    /**
     * @callback TranscriptCallback
     * @param {'player'|'karen'} speaker
     * @param {string} text
     */
    this.onTranscript = null;

    /** Fires when the session is ready */
    this.onSessionReady = null;

    /** Fires on any error */
    this.onError = null;

    /** Fires when Karen's audio response is complete */
    this.onAudioDone = null;

    /** Fires on disconnect */
    this.onDisconnect = null;

    /**
     * Fires when player emotion is detected.
     * @callback EmotionCallback
     * @param {Object<string, number>} scores  Top emotion scores
     */
    this.onEmotionDetected = null;

    // Throttle emotion context injection (max once per 3 seconds)
    this._lastEmotionInjection = 0;
  }

  // ------------------------------------------------------------------ public

  /** Whether the WebSocket is currently connected. */
  get connected() {
    return this._connected;
  }

  /**
   * Open a WebSocket connection to Hume EVI and configure the session.
   * @param {string} apiKey       Hume API key
   * @param {string} systemPrompt Karen system prompt (includes manual text)
   * @param {string} configId     EVI configuration ID
   */
  connect(apiKey, systemPrompt, configId) {
    if (this._ws) {
      this.disconnect();
    }

    this._systemPrompt = systemPrompt;

    const url = `${EVI_URL}?config_id=${encodeURIComponent(configId)}&api_key=${encodeURIComponent(apiKey)}`;

    this._ws = new WebSocket(url);

    this._ws.addEventListener('open', () => {
      this._connected = true;
      this._configureSession();
    });

    this._ws.addEventListener('message', (evt) => this._handleMessage(evt));

    this._ws.addEventListener('close', () => {
      this._connected = false;
      if (this.onDisconnect) this.onDisconnect();
    });

    this._ws.addEventListener('error', (err) => {
      if (this.onError) this.onError(err);
    });
  }

  /** Gracefully close the connection. */
  disconnect() {
    if (this._ws) {
      this._ws.close();
      this._ws = null;
    }
    this._connected = false;
  }

  /**
   * Stream a chunk of microphone audio to Hume.
   * @param {Int16Array|ArrayBuffer} audioData  Raw 16-bit PCM audio at 24 kHz
   */
  sendAudio(audioData) {
    if (!this._connected) return;

    let bytes;
    if (audioData instanceof Int16Array) {
      bytes = new Uint8Array(audioData.buffer);
    } else if (audioData instanceof ArrayBuffer) {
      bytes = new Uint8Array(audioData);
    } else {
      bytes = new Uint8Array(audioData);
    }

    const base64 = this._arrayBufferToBase64(bytes);

    this._send({
      type: 'audio_input',
      data: base64,
    });
  }

  /**
   * Send a game-state update to Karen as a text message so she can
   * react contextually (e.g. "player got a strike", "module solved").
   * @param {string} text  Description of the game event
   */
  sendGameEvent(text) {
    if (!this._connected) return;

    this._send({
      type: 'user_input',
      text: `[GAME EVENT — not spoken by the player, this is a system notification]: ${text}`,
    });
  }

  // ---------------------------------------------------------------- private

  /** Configure the EVI session after the WebSocket opens. */
  _configureSession() {
    this._send({
      type: 'session_settings',
      audio: {
        channels: 1,
        encoding: 'linear16',
        sample_rate: 24000,
      },
      system_prompt: this._systemPrompt,
    });
  }

  /** Route an incoming message to the appropriate handler. */
  _handleMessage(evt) {
    let msg;
    try {
      msg = JSON.parse(typeof evt.data === 'string' ? evt.data : new TextDecoder().decode(evt.data));
    } catch {
      return;
    }

    switch (msg.type) {
      case 'chat_metadata':
        console.log('[HumeClient] Session ready:', msg.chat_id);
        if (this.onSessionReady) this.onSessionReady(msg);
        break;

      case 'audio_output':
        this._handleAudioOutput(msg);
        break;

      case 'user_message':
        if (this.onTranscript && msg.message?.content) {
          this.onTranscript('player', msg.message.content);
        }
        this._handleEmotion(msg);
        break;

      case 'assistant_message':
        if (this.onTranscript && msg.message?.content) {
          this.onTranscript('karen', msg.message.content);
        }
        break;

      case 'assistant_end':
        if (this.onAudioDone) this.onAudioDone();
        break;

      case 'user_interruption':
        // Player interrupted Karen — stop current playback
        if (this.onAudioDone) this.onAudioDone();
        break;

      case 'error':
        console.error('[HumeClient] API error:', msg.message || msg.slug || JSON.stringify(msg));
        if (this.onError) this.onError(msg);
        break;

      default:
        break;
    }
  }

  /**
   * Decode a WAV audio output chunk and forward raw PCM to the callback.
   * Hume sends base64-encoded WAV segments at 48 kHz.
   */
  _handleAudioOutput(msg) {
    if (!this.onAudioReceived || !msg.data) return;

    const wavBytes = this._base64ToUint8Array(msg.data);
    const parsed = this._parseWav(wavBytes);

    if (parsed) {
      this.onAudioReceived(parsed.pcmData, parsed.sampleRate);
    }
  }

  /**
   * Extract player emotion scores and optionally inject context for Karen.
   */
  _handleEmotion(msg) {
    const scores = msg.models?.prosody?.scores;
    if (!scores) return;

    // Fire the emotion callback with top scores
    if (this.onEmotionDetected) {
      const top = Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .reduce((obj, [k, v]) => { obj[k] = parseFloat(v.toFixed(3)); return obj; }, {});
      this.onEmotionDetected(top);
    }

    // Inject emotion context for Karen (throttled to every 3s)
    const now = Date.now();
    if (now - this._lastEmotionInjection < 3000) return;

    const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const dominant = sorted[0];
    if (!dominant || dominant[1] < 0.4) return; // Only inject if emotion is strong enough

    const topEmotions = sorted.slice(0, 3)
      .filter(([, v]) => v > 0.3)
      .map(([name]) => name.toLowerCase());

    if (topEmotions.length === 0) return;

    this._lastEmotionInjection = now;
    this._send({
      type: 'session_settings',
      context: {
        text: `[The player's voice conveys: ${topEmotions.join(', ')}]`,
        type: 'temporary',
      },
    });
  }

  /**
   * Parse a WAV byte array and extract raw PCM16 data.
   * Scans for the "data" chunk rather than assuming a fixed header size.
   * @param {Uint8Array} wavBytes
   * @returns {{ pcmData: ArrayBuffer, sampleRate: number }|null}
   */
  _parseWav(wavBytes) {
    if (wavBytes.length < 44) return null;

    // Verify RIFF header
    const riff = String.fromCharCode(wavBytes[0], wavBytes[1], wavBytes[2], wavBytes[3]);
    const wave = String.fromCharCode(wavBytes[8], wavBytes[9], wavBytes[10], wavBytes[11]);
    if (riff !== 'RIFF' || wave !== 'WAVE') {
      // Not a WAV — might be raw PCM, pass through as-is at 48kHz
      console.warn('[HumeClient] Non-WAV audio received, treating as raw PCM');
      return { pcmData: wavBytes.buffer, sampleRate: 48000 };
    }

    // Read sample rate from bytes 24-27 (little-endian uint32)
    const sampleRate = wavBytes[24] | (wavBytes[25] << 8) | (wavBytes[26] << 16) | (wavBytes[27] << 24);

    // Scan for "data" sub-chunk
    let dataOffset = -1;
    let dataSize = 0;
    for (let i = 12; i < wavBytes.length - 8; i++) {
      if (wavBytes[i] === 0x64 && wavBytes[i + 1] === 0x61 &&
          wavBytes[i + 2] === 0x74 && wavBytes[i + 3] === 0x61) { // "data"
        dataSize = wavBytes[i + 4] | (wavBytes[i + 5] << 8) | (wavBytes[i + 6] << 16) | (wavBytes[i + 7] << 24);
        dataOffset = i + 8;
        break;
      }
    }

    if (dataOffset === -1) {
      console.warn('[HumeClient] Could not find data chunk in WAV');
      return null;
    }

    // Extract the PCM data
    const end = Math.min(dataOffset + dataSize, wavBytes.length);
    const pcmData = wavBytes.slice(dataOffset, end).buffer;

    return { pcmData, sampleRate };
  }

  /** Send a JSON message over the WebSocket. */
  _send(obj) {
    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify(obj));
    }
  }

  /** Convert a Uint8Array to a base64 string. */
  _arrayBufferToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /** Convert a base64 string to a Uint8Array. */
  _base64ToUint8Array(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}
