/**
 * FuelLineValves — Module 1: Fuel Line Valves.
 *
 * Randomizes 3-5 colored fuel lines and implements the full decision tree
 * from GDD section 4 to determine the single correct valve to close.
 * Pure logic — no DOM manipulation.
 */

const FUEL_COLORS = ['Red', 'Blue', 'Yellow', 'Green', 'White'];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default class FuelLineValves {
  constructor() {
    this._lines = [];
    this._correctValve = null;
    this._solved = false;
    this._attempted = false;
  }

  /**
   * Generate the fuel line configuration for this round.
   * @param {import('../FlightManifest').default} manifest — the flight manifest for this round.
   */
  generate(manifest) {
    const lineCount = randomInt(3, 5);
    this._lines = Array.from({ length: lineCount }, () => randomChoice(FUEL_COLORS));
    this._correctValve = this._solve(manifest);
    this._solved = false;
    this._attempted = false;
  }

  /**
   * Determine the correct valve index (0-based) using the GDD decision trees.
   * @param {import('../FlightManifest').default} manifest
   * @returns {number} 0-based index of the correct valve.
   */
  _solve(manifest) {
    const lines = this._lines;
    const count = lines.length;

    if (count === 3) {
      return this._solve3(lines, manifest);
    } else if (count === 4) {
      return this._solve4(lines, manifest);
    } else {
      return this._solve5(lines, manifest);
    }
  }

  /**
   * Decision tree for 3 fuel lines.
   */
  _solve3(lines, manifest) {
    const redIndices = this._indicesOf(lines, 'Red');

    // If there are no red lines -> close the second valve (index 1)
    if (redIndices.length === 0) {
      return 1;
    }

    // Otherwise, if last digit is odd -> close the last red line's valve
    if (manifest.lastDigitIsOdd) {
      return redIndices[redIndices.length - 1];
    }

    // Otherwise, if FUEL warning light is on -> close the first valve (index 0)
    if (manifest.isWarningLightOn('FUEL')) {
      return 0;
    }

    // Otherwise -> close the last valve
    return lines.length - 1;
  }

  /**
   * Decision tree for 4 fuel lines.
   */
  _solve4(lines, manifest) {
    const blueIndices = this._indicesOf(lines, 'Blue');
    const redIndices = this._indicesOf(lines, 'Red');

    // If more than one blue line AND ENGINE warning light is on -> last blue line's valve
    if (blueIndices.length > 1 && manifest.isWarningLightOn('ENGINE')) {
      return blueIndices[blueIndices.length - 1];
    }

    // Otherwise, if last line is yellow AND no red lines -> first valve (index 0)
    if (lines[lines.length - 1] === 'Yellow' && redIndices.length === 0) {
      return 0;
    }

    // Otherwise, if passenger count > 100 -> third valve (index 2)
    if (manifest.passengerCount > 100) {
      return 2;
    }

    // Otherwise -> last valve
    return lines.length - 1;
  }

  /**
   * Decision tree for 5 fuel lines.
   */
  _solve5(lines, manifest) {
    const redIndices = this._indicesOf(lines, 'Red');
    const yellowIndices = this._indicesOf(lines, 'Yellow');
    const greenIndices = this._indicesOf(lines, 'Green');

    // If last line is green AND FUEL warning light is on -> fourth valve (index 3)
    if (lines[lines.length - 1] === 'Green' && manifest.isWarningLightOn('FUEL')) {
      return 3;
    }

    // Otherwise, if exactly one red line AND more than one yellow line -> first valve (index 0)
    if (redIndices.length === 1 && yellowIndices.length > 1) {
      return 0;
    }

    // Otherwise, if no green lines -> second valve (index 1)
    if (greenIndices.length === 0) {
      return 1;
    }

    // Otherwise, if aircraft livery is Red (Embraer E175) -> third valve (index 2)
    if (manifest.liveryColor === 'Red') {
      return 2;
    }

    // Otherwise -> first valve (index 0)
    return 0;
  }

  /** Find all indices of a given color in the lines array. */
  _indicesOf(lines, color) {
    const indices = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i] === color) indices.push(i);
    }
    return indices;
  }

  /**
   * Check the player's answer.
   * @param {number} valveIndex — 0-based index of the valve the player chose.
   * @returns {{ correct: boolean, correctValve: number }}
   */
  checkAnswer(valveIndex) {
    this._attempted = true;
    const correct = valveIndex === this._correctValve;
    if (correct) {
      this._solved = true;
    }
    return { correct, correctValve: this._correctValve };
  }

  /**
   * Returns the current module state (for rendering).
   */
  getState() {
    return {
      lines: [...this._lines],
      lineCount: this._lines.length,
      solved: this._solved,
      attempted: this._attempted,
    };
  }
}
