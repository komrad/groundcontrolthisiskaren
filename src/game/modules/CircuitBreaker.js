/**
 * CircuitBreaker — Module 3: Circuit Breaker Panel.
 *
 * 4-stage memory puzzle with randomized label positions.
 * The player must flip the correct breaker each stage, remembering
 * previous actions. Incorrect flip resets to stage 1 with new labels.
 * Pure logic — no DOM manipulation.
 */

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const TOTAL_STAGES = 4;
const BREAKER_COUNT = 4;

export default class CircuitBreaker {
  constructor() {
    this._stages = [];       // per-stage config: { labels, displayValue }
    this._currentStage = 0;  // 0-based (0 = stage 1)
    this._history = [];      // records of each completed stage: { position, label }
    this._solved = false;
    this._strikeOccurred = false;
  }

  /**
   * Generate (or regenerate) the circuit breaker puzzle.
   * Creates all 4 stages upfront with randomized labels and display values.
   */
  generate() {
    this._stages = [];
    this._currentStage = 0;
    this._history = [];
    this._solved = false;
    this._strikeOccurred = false;

    for (let i = 0; i < TOTAL_STAGES; i++) {
      this._stages.push({
        labels: shuffle([1, 2, 3, 4]), // labels[position] = label at that position (0-based)
        displayValue: randomInt(1, 4),
      });
    }
  }

  /**
   * Get the current stage number (1-based, for display).
   */
  getCurrentStage() {
    return this._currentStage + 1;
  }

  /**
   * Check the player's answer for the current stage.
   * @param {number} position — 0-based position of the breaker the player flipped (0-3).
   * @returns {{ correct: boolean, correctPosition: number, stage: number, solved: boolean, reset: boolean }}
   */
  checkAnswer(position) {
    if (this._solved) {
      return { correct: true, correctPosition: position, stage: TOTAL_STAGES, solved: true, reset: false };
    }

    const correctPosition = this._getCorrectPosition();
    const correct = position === correctPosition;

    if (correct) {
      // Record this stage's result
      const stageConfig = this._stages[this._currentStage];
      this._history.push({
        position: correctPosition,
        label: stageConfig.labels[correctPosition],
      });

      this._currentStage += 1;

      if (this._currentStage >= TOTAL_STAGES) {
        this._solved = true;
      }

      return {
        correct: true,
        correctPosition,
        stage: this._currentStage, // already advanced
        solved: this._solved,
        reset: false,
      };
    }

    // Incorrect: reset to stage 1 with new labels
    this._strikeOccurred = true;
    this._resetToStage1();

    return {
      correct: false,
      correctPosition,
      stage: 1,
      solved: false,
      reset: true,
    };
  }

  /**
   * Determine the correct 0-based position for the current stage.
   */
  _getCorrectPosition() {
    const stage = this._currentStage; // 0-based
    const config = this._stages[stage];
    const display = config.displayValue;
    const labels = config.labels;

    if (stage === 0) {
      return this._solveStage1(display, labels);
    } else if (stage === 1) {
      return this._solveStage2(display, labels);
    } else if (stage === 2) {
      return this._solveStage3(display, labels);
    } else {
      return this._solveStage4(display, labels);
    }
  }

  /**
   * Stage 1 rules:
   * display 1 -> position 2 (index 1)
   * display 2 -> position 1 (index 0)
   * display 3 -> position 3 (index 2)
   * display 4 -> breaker labeled "4"
   */
  _solveStage1(display, labels) {
    switch (display) {
      case 1: return 1; // position 2 = index 1
      case 2: return 0; // position 1 = index 0
      case 3: return 2; // position 3 = index 2
      case 4: return this._findByLabel(labels, 4);
    }
  }

  /**
   * Stage 2 rules:
   * display 1 -> breaker labeled "3"
   * display 2 -> same position as stage 1
   * display 3 -> position 1 (index 0)
   * display 4 -> same position as stage 1
   */
  _solveStage2(display, labels) {
    switch (display) {
      case 1: return this._findByLabel(labels, 3);
      case 2: return this._history[0].position; // same position as stage 1
      case 3: return 0; // position 1 = index 0
      case 4: return this._history[0].position; // same position as stage 1
    }
  }

  /**
   * Stage 3 rules:
   * display 1 -> breaker with same label as stage 2
   * display 2 -> breaker with same label as stage 1
   * display 3 -> position 4 (index 3)
   * display 4 -> breaker labeled "1"
   */
  _solveStage3(display, labels) {
    switch (display) {
      case 1: return this._findByLabel(labels, this._history[1].label); // same label as stage 2
      case 2: return this._findByLabel(labels, this._history[0].label); // same label as stage 1
      case 3: return 3; // position 4 = index 3
      case 4: return this._findByLabel(labels, 1);
    }
  }

  /**
   * Stage 4 rules:
   * display 1 -> same position as stage 2
   * display 2 -> position 1 (index 0)
   * display 3 -> same position as stage 1
   * display 4 -> breaker with same label as stage 3
   */
  _solveStage4(display, labels) {
    switch (display) {
      case 1: return this._history[1].position; // same position as stage 2
      case 2: return 0; // position 1 = index 0
      case 3: return this._history[0].position; // same position as stage 1
      case 4: return this._findByLabel(labels, this._history[2].label); // same label as stage 3
    }
  }

  /**
   * Find the 0-based position of a breaker with the given label.
   */
  _findByLabel(labels, targetLabel) {
    return labels.indexOf(targetLabel);
  }

  /**
   * Reset to stage 1 with re-randomized labels and new display values.
   */
  _resetToStage1() {
    this._currentStage = 0;
    this._history = [];

    // Re-randomize labels and display values for all stages
    for (let i = 0; i < TOTAL_STAGES; i++) {
      this._stages[i] = {
        labels: shuffle([1, 2, 3, 4]),
        displayValue: randomInt(1, 4),
      };
    }
  }

  /**
   * Returns the current module state (for rendering).
   */
  getState() {
    const stageConfig = this._stages[this._currentStage] ?? this._stages[TOTAL_STAGES - 1];

    return {
      currentStage: this._currentStage + 1, // 1-based for display
      totalStages: TOTAL_STAGES,
      labels: [...stageConfig.labels],       // labels at each position (0-based array)
      displayValue: stageConfig.displayValue,
      solved: this._solved,
      stagesCompleted: this._history.length,
    };
  }
}
