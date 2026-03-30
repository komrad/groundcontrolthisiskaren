/**
 * TranscriptStore.js
 * Captures conversation transcripts and session metadata, exports as JSON.
 * Vanilla JS, ES module.
 */

export class TranscriptStore {
  constructor() {
    /** @type {Array<{speaker: string, text: string, timestamp: number}>} */
    this._transcript = [];

    /** Session start time (epoch ms) */
    this._startTime = Date.now();

    /** @type {object|null} */
    this._metadata = {
      session_id: this._generateId(),
      timestamp: new Date().toISOString(),
      flight_manifest: null,
      modules_solved: [false, false, false],
      result: null,        // 'win' | 'lose'
      strikes: 0,
      duration_seconds: 0,
    };
  }

  // ------------------------------------------------------------------ public

  /**
   * Add a transcript entry.
   * @param {'player'|'karen'} speaker
   * @param {string} text
   */
  addEntry(speaker, text) {
    if (!text || !text.trim()) return;

    const elapsed = (Date.now() - this._startTime) / 1000;

    this._transcript.push({
      speaker,
      text: text.trim(),
      timestamp: parseFloat(elapsed.toFixed(1)),
    });
  }

  /**
   * Update session metadata (partial merge).
   * @param {object} data  Any subset of metadata fields
   */
  setMetadata(data) {
    Object.assign(this._metadata, data);
  }

  /**
   * Return the full transcript array (read-only copy).
   * @returns {Array<{speaker: string, text: string, timestamp: number}>}
   */
  getTranscript() {
    return this._transcript.slice();
  }

  /**
   * Export the full session record as a JSON string.
   * @returns {string}
   */
  exportJSON() {
    // Compute final duration
    this._metadata.duration_seconds = Math.round(
      (Date.now() - this._startTime) / 1000
    );

    const payload = {
      ...this._metadata,
      transcript: this._transcript,
    };

    return JSON.stringify(payload, null, 2);
  }

  // ---------------------------------------------------------------- private

  /** Generate a simple UUID-v4-style identifier. */
  _generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
}
