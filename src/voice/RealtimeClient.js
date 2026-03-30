/**
 * RealtimeClient.js
 * OpenAI Realtime API WebSocket client for Karen voice integration.
 * Updated to GA API (no beta header, new event names, nested audio config).
 * Vanilla JS, ES module.
 */

const REALTIME_URL = 'wss://api.openai.com/v1/realtime';
const MODEL = 'gpt-realtime';

export class RealtimeClient {
  constructor() {
    /** @type {WebSocket|null} */
    this._ws = null;
    this._connected = false;
    this._apiKey = null;

    // Public callbacks — set these before calling connect()
    /** @callback AudioCallback @param {ArrayBuffer} pcmChunk */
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
  }

  // ------------------------------------------------------------------ public

  /**
   * Open a WebSocket connection to the Realtime API and configure the session.
   * @param {string} apiKey  OpenAI API key
   * @param {string} systemPrompt  Karen system prompt (includes manual text)
   */
  connect(apiKey, systemPrompt) {
    if (this._ws) {
      this.disconnect();
    }

    this._apiKey = apiKey;
    this._systemPrompt = systemPrompt;

    const url = `${REALTIME_URL}?model=${MODEL}`;

    // GA API: no beta subprotocol needed
    this._ws = new WebSocket(url, [
      'realtime',
      `openai-insecure-api-key.${apiKey}`,
    ]);

    this._ws.binaryType = 'arraybuffer';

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
   * Stream a chunk of microphone audio to the API.
   * @param {Int16Array|ArrayBuffer} audioData  Raw 16-bit PCM audio at 24 kHz
   */
  sendAudio(audioData) {
    if (!this._connected) return;

    // Convert to base64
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
      type: 'input_audio_buffer.append',
      audio: base64,
    });
  }

  /**
   * Send a game-state update to Karen as a system/user message so she can
   * react contextually (e.g. "player got a strike", "module solved").
   * @param {string} text  Description of the game event
   */
  sendGameEvent(text) {
    if (!this._connected) return;

    this._send({
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: `[GAME EVENT — not spoken by the player, this is a system notification]: ${text}`,
          },
        ],
      },
    });

    // Trigger a response so Karen can react
    this._send({ type: 'response.create' });
  }

  // ---------------------------------------------------------------- private

  /** Configure the Realtime session after the WebSocket opens. */
  _configureSession() {
    console.log('[RealtimeClient] Sending session.update with instructions length:', this._systemPrompt?.length);
    this._send({
      type: 'session.update',
      session: {
        type: 'realtime',
        model: MODEL,
        instructions: this._systemPrompt,
        output_modalities: ['audio'],
        audio: {
          input: {
            format: {
              type: 'audio/pcm',
              rate: 24000,
            },
            transcription: {
              model: 'gpt-4o-transcribe',
              language: 'en',
            },
            turn_detection: {
              type: 'server_vad',
              threshold: 0.6,
              prefix_padding_ms: 300,
              silence_duration_ms: 800,
              create_response: true,
              interrupt_response: true,
            },
          },
          output: {
            format: {
              type: 'audio/pcm',
              rate: 24000,
            },
            voice: 'shimmer',
          },
        },
      },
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
      case 'session.created':
        console.log('[RealtimeClient] session.created:', JSON.stringify(msg, null, 2));
        break;

      case 'session.updated':
        console.log('[RealtimeClient] session.updated:', JSON.stringify(msg, null, 2));
        if (this.onSessionReady) this.onSessionReady(msg);
        break;

      // GA event names for audio output
      case 'response.output_audio.delta':
        this._handleAudioDelta(msg);
        break;

      case 'response.output_audio_transcript.delta':
        // Partial Karen transcript — wait for .done
        break;

      case 'response.output_audio_transcript.done':
        if (this.onTranscript) {
          this.onTranscript('karen', msg.transcript);
        }
        break;

      // Player input transcription
      case 'conversation.item.input_audio_transcription.completed':
        if (this.onTranscript) {
          this.onTranscript('player', msg.transcript);
        }
        break;

      case 'response.output_audio.done':
        if (this.onAudioDone) this.onAudioDone();
        break;

      case 'error':
        console.error('[RealtimeClient] API error:', JSON.stringify(msg, null, 2));
        if (this.onError) this.onError(msg.error);
        break;

      default:
        // Other event types are ignored for now
        break;
    }
  }

  /** Decode a base64 audio delta and forward to the callback. */
  _handleAudioDelta(msg) {
    if (!this.onAudioReceived || !msg.delta) return;

    const binary = atob(msg.delta);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    this.onAudioReceived(bytes.buffer);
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
}
