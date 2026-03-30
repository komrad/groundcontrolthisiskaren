/**
 * RadioFrequency — Module 2: Radio Frequency Tuning.
 *
 * Picks a random distress word, encodes it as morse-like light patterns,
 * handles frequency tuning and TX verification.
 * Pure logic — no DOM manipulation.
 */

// Morse-like light code: true = long (dash/600ms), false = short (dot/200ms)
const LETTER_PATTERNS = {
  A: [false, true],          // .-
  B: [true, false, false, false], // -...
  C: [true, false, true, false],  // -.-.
  D: [true, false, false],        // -..
  E: [false],                     // .
  F: [false, false, true, false], // ..-.
  G: [true, true, false],         // --.
  H: [false, false, false, false],// ....
  I: [false, false],              // ..
  K: [true, false, true],         // -.-
  L: [false, true, false, false], // .-..
  M: [true, true],                // --
  N: [true, false],               // -.
  O: [true, true, true],          // ---
  P: [false, true, true, false],  // .--.
  R: [false, true, false],        // .-.
  S: [false, false, false],       // ...
  T: [true],                      // -
  U: [false, false, true],        // ..-
  V: [false, false, false, true], // ...-
  W: [false, true, true],         // .--
  Y: [true, false, true, true],   // -.--
};

const DISTRESS_WORDS = {
  SOS:  121.50,
  FUEL: 120.60,
  GUST: 123.45,
  FIRE: 119.40,
  ICE:  118.30,
  WARN: 122.10,
  DIVE: 120.00,
  LOW:  119.70,
  AID:  121.90,
  HAIL: 122.75,
};

// Timing constants (milliseconds)
const TIMING = {
  SHORT_FLASH: 150,
  LONG_FLASH: 700,
  INTER_ELEMENT_GAP: 250,
  INTER_LETTER_GAP: 900,
  LOOP_GAP: 3500,
};

const FREQ_MIN = 118.00;
const FREQ_MAX = 124.00;
const FREQ_STEP = 0.05;

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default class RadioFrequency {
  constructor() {
    this._word = null;
    this._correctFrequency = null;
    this._solved = false;
    this._attempted = false;
    this._timeline = []; // precomputed flash timeline
    this._totalCycleDuration = 0;
  }

  /**
   * Generate the radio frequency puzzle for this round.
   * manifest is not used by this module but accepted for interface consistency.
   */
  generate() {
    const words = Object.keys(DISTRESS_WORDS);
    this._word = randomChoice(words);
    this._correctFrequency = DISTRESS_WORDS[this._word];
    this._solved = false;
    this._attempted = false;
    this._buildTimeline();
  }

  /**
   * Precompute a timeline of flash events for one full cycle of the word.
   * Each entry: { startMs, durationMs, type: 'flash'|'gap' }
   * The timeline makes getCurrentFlashState() a simple lookup.
   */
  _buildTimeline() {
    this._timeline = [];
    let cursor = 0;
    const letters = this._word.split('');

    for (let li = 0; li < letters.length; li++) {
      const pattern = LETTER_PATTERNS[letters[li]];
      if (!pattern) continue;

      for (let ei = 0; ei < pattern.length; ei++) {
        const isLong = pattern[ei];
        const flashDuration = isLong ? TIMING.LONG_FLASH : TIMING.SHORT_FLASH;

        this._timeline.push({
          startMs: cursor,
          durationMs: flashDuration,
          type: 'flash',
          isLong,
          letterIndex: li,
          letter: letters[li],
        });
        cursor += flashDuration;

        // Inter-element gap (within a letter, not after the last element)
        if (ei < pattern.length - 1) {
          this._timeline.push({
            startMs: cursor,
            durationMs: TIMING.INTER_ELEMENT_GAP,
            type: 'gap',
          });
          cursor += TIMING.INTER_ELEMENT_GAP;
        }
      }

      // Inter-letter gap (not after the last letter)
      if (li < letters.length - 1) {
        this._timeline.push({
          startMs: cursor,
          durationMs: TIMING.INTER_LETTER_GAP,
          type: 'letterGap',
        });
        cursor += TIMING.INTER_LETTER_GAP;
      }
    }

    // Loop gap after the full word
    this._timeline.push({
      startMs: cursor,
      durationMs: TIMING.LOOP_GAP,
      type: 'loopGap',
    });
    cursor += TIMING.LOOP_GAP;

    this._totalCycleDuration = cursor;
  }

  /**
   * Given an absolute timestamp (ms), determine the current flash state.
   * @param {number} timestamp — a monotonically increasing time value (e.g. performance.now()).
   *   The first call's value is used as the reference origin.
   * @returns {{ on: boolean, isLong: boolean|null, letter: string|null, progress: number }}
   *   on: whether the light is currently flashing.
   *   isLong: if on, whether it's a long flash.
   *   letter: the letter currently being flashed (or null).
   *   progress: 0-1 how far through the full cycle we are.
   */
  getCurrentFlashState(timestamp) {
    if (this._totalCycleDuration === 0) {
      return { on: false, isLong: null, letter: null, progress: 0 };
    }

    const posInCycle = ((timestamp % this._totalCycleDuration) + this._totalCycleDuration) % this._totalCycleDuration;

    for (const entry of this._timeline) {
      if (posInCycle >= entry.startMs && posInCycle < entry.startMs + entry.durationMs) {
        if (entry.type === 'flash') {
          return {
            on: true,
            isLong: entry.isLong,
            letter: entry.letter,
            progress: posInCycle / this._totalCycleDuration,
          };
        }
        return {
          on: false,
          isLong: null,
          letter: null,
          progress: posInCycle / this._totalCycleDuration,
        };
      }
    }

    return { on: false, isLong: null, letter: null, progress: 1 };
  }

  /**
   * Check the player's submitted frequency.
   * @param {number} frequency — the frequency the player dialed, e.g. 121.50.
   * @returns {{ correct: boolean, correctFrequency: number, word: string }}
   */
  checkAnswer(frequency) {
    this._attempted = true;
    // Round both to avoid floating point issues
    const rounded = Math.round(frequency * 100) / 100;
    const target = Math.round(this._correctFrequency * 100) / 100;
    const correct = rounded === target;

    if (correct) {
      this._solved = true;
    }

    return {
      correct,
      correctFrequency: this._correctFrequency,
      word: this._word,
    };
  }

  /**
   * Returns the current module state (for rendering).
   */
  getState() {
    return {
      word: this._word,
      wordLength: this._word ? this._word.length : 0,
      correctFrequency: this._correctFrequency,
      solved: this._solved,
      attempted: this._attempted,
      totalCycleDuration: this._totalCycleDuration,
      frequencyRange: { min: FREQ_MIN, max: FREQ_MAX, step: FREQ_STEP },
    };
  }

  /** Static access to the letter patterns for UI rendering of a reference chart. */
  static get LETTER_PATTERNS() {
    return LETTER_PATTERNS;
  }

  /** Static access to the distress word/frequency table. */
  static get DISTRESS_WORDS() {
    return DISTRESS_WORDS;
  }

  /** Static access to timing constants. */
  static get TIMING() {
    return { ...TIMING };
  }
}
