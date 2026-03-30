/**
 * GameState — Central game state manager.
 *
 * Manages: countdown timer (5:00 with acceleration per strike),
 * strike tracking (max 2, 3rd = crash), module completion,
 * and win/lose conditions. Emits events for state changes.
 */

const TOTAL_TIME_MS = 5 * 60 * 1000; // 5 minutes
const MAX_STRIKES = 2; // 3rd strike causes crash
const ACCELERATION_PER_STRIKE = 0.1; // 10% faster per strike
const MODULE_COUNT = 3;

export default class GameState {
  constructor() {
    this._listeners = {};
    this._strikes = 0;
    this._modulesCompleted = [false, false, false]; // fuel, radio, circuit
    this._timeRemainingMs = TOTAL_TIME_MS;
    this._running = false;
    this._lastTick = null;
    this._tickInterval = null;
    this._result = null; // 'win' | 'lose' | null
    this._startTime = null;
  }

  // --- Event Emitter ---

  /**
   * Register an event listener.
   * Events: 'tick', 'strike', 'moduleComplete', 'win', 'lose', 'start', 'stop'
   */
  on(event, callback) {
    if (!this._listeners[event]) {
      this._listeners[event] = [];
    }
    this._listeners[event].push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter((cb) => cb !== callback);
  }

  _emit(event, data) {
    const callbacks = this._listeners[event];
    if (!callbacks) return;
    for (const cb of callbacks) {
      cb(data);
    }
  }

  // --- Timer ---

  /** Start the game timer. */
  start() {
    if (this._running || this._result) return;

    this._running = true;
    this._startTime = Date.now();
    this._lastTick = performance.now();
    this._tickInterval = setInterval(() => this._tick(), 50); // ~20 Hz updates
    this._emit('start', { timeRemainingMs: this._timeRemainingMs });
  }

  /** Stop the game timer (does not set a result). */
  stop() {
    if (!this._running) return;
    this._running = false;
    clearInterval(this._tickInterval);
    this._tickInterval = null;
    this._emit('stop', { timeRemainingMs: this._timeRemainingMs });
  }

  _tick() {
    if (!this._running) return;

    const now = performance.now();
    const elapsed = now - this._lastTick;
    this._lastTick = now;

    // Apply acceleration: base speed x (1 + 0.1 x strikes)
    const speedMultiplier = 1 + ACCELERATION_PER_STRIKE * this._strikes;
    this._timeRemainingMs -= elapsed * speedMultiplier;

    if (this._timeRemainingMs <= 0) {
      this._timeRemainingMs = 0;
      this._endGame('lose');
      return;
    }

    this._emit('tick', {
      timeRemainingMs: this._timeRemainingMs,
      formatted: this.formattedTime,
      speedMultiplier,
    });
  }

  /** Formatted time string, e.g. "4:32". */
  get formattedTime() {
    const totalSeconds = Math.ceil(this._timeRemainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  /** Time remaining in milliseconds. */
  get timeRemainingMs() {
    return this._timeRemainingMs;
  }

  /** Total elapsed time in seconds since game start. */
  get elapsedSeconds() {
    if (!this._startTime) return 0;
    return Math.floor((Date.now() - this._startTime) / 1000);
  }

  // --- Strikes ---

  /** Current strike count. */
  get strikes() {
    return this._strikes;
  }

  /**
   * Record a strike. Returns true if the game is still active,
   * false if this strike caused a crash (game over).
   */
  addStrike() {
    if (this._result) return false;

    this._strikes += 1;

    this._emit('strike', {
      strikes: this._strikes,
      maxStrikes: MAX_STRIKES,
      speedMultiplier: 1 + ACCELERATION_PER_STRIKE * this._strikes,
    });

    if (this._strikes > MAX_STRIKES) {
      this._endGame('lose');
      return false;
    }

    return true;
  }

  // --- Module Completion ---

  /** Mark a module as complete (0 = fuel, 1 = radio, 2 = circuit). */
  completeModule(moduleIndex) {
    if (this._result) return;
    if (moduleIndex < 0 || moduleIndex >= MODULE_COUNT) return;
    if (this._modulesCompleted[moduleIndex]) return;

    this._modulesCompleted[moduleIndex] = true;

    this._emit('moduleComplete', {
      moduleIndex,
      modulesCompleted: [...this._modulesCompleted],
    });

    // Check win condition
    if (this._modulesCompleted.every(Boolean)) {
      this._endGame('win');
    }
  }

  /** Returns whether a specific module is completed. */
  isModuleComplete(moduleIndex) {
    return this._modulesCompleted[moduleIndex] ?? false;
  }

  /** Returns a copy of the modules-completed array. */
  get modulesCompleted() {
    return [...this._modulesCompleted];
  }

  /** Count of completed modules. */
  get completedModuleCount() {
    return this._modulesCompleted.filter(Boolean).length;
  }

  // --- Win/Lose ---

  _endGame(result) {
    this.stop();
    this._result = result;

    this._emit(result, {
      result,
      strikes: this._strikes,
      modulesCompleted: [...this._modulesCompleted],
      timeRemainingMs: this._timeRemainingMs,
      elapsedSeconds: this.elapsedSeconds,
    });
  }

  /** Current game result: 'win', 'lose', or null if still in progress. */
  get result() {
    return this._result;
  }

  /** True if the game is currently running. */
  get isRunning() {
    return this._running;
  }

  /** True if the game has ended (win or lose). */
  get isOver() {
    return this._result !== null;
  }

  // --- State Snapshot ---

  /** Returns a plain-object snapshot of the full game state. */
  getState() {
    return {
      running: this._running,
      result: this._result,
      strikes: this._strikes,
      maxStrikes: MAX_STRIKES,
      timeRemainingMs: this._timeRemainingMs,
      formattedTime: this.formattedTime,
      speedMultiplier: 1 + ACCELERATION_PER_STRIKE * this._strikes,
      modulesCompleted: [...this._modulesCompleted],
      elapsedSeconds: this.elapsedSeconds,
    };
  }

  /** Serialize for transcript export. */
  toJSON() {
    return {
      result: this._result,
      strikes: this._strikes,
      modulesCompleted: [...this._modulesCompleted],
      durationSeconds: this.elapsedSeconds,
    };
  }
}
