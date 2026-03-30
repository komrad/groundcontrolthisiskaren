/**
 * FlightManifest — Randomized cockpit identifiers for each game round.
 *
 * Generates: flight number, passenger count, aircraft type (with livery),
 * warning lights, and route. These values feed into module decision trees.
 */

const FLIGHT_PREFIXES = ['KA', 'BE', 'FO', 'LI', 'RU', 'SH', 'DA', 'MO', 'WI', 'JE'];

const AIRCRAFT_TYPES = [
  { name: 'Boeing 737', livery: 'Blue' },
  { name: 'Airbus A320', livery: 'White' },
  { name: 'Embraer E175', livery: 'Red' },
  { name: 'Bombardier CRJ-900', livery: 'Yellow' },
];

const AIRPORT_CODES = ['LAX', 'JFK', 'ORD', 'ATL', 'DFW', 'SFO', 'MIA', 'SEA', 'DEN', 'BOS'];

const WARNING_LIGHT_NAMES = ['ENGINE', 'FUEL', 'HYDRAULIC', 'ELECTRICAL'];
const WARNING_LIGHT_COLORS = {
  ENGINE: 'orange',
  FUEL: 'red',
  HYDRAULIC: 'yellow',
  ELECTRICAL: 'blue',
};

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default class FlightManifest {
  constructor() {
    this.flightNumber = this._generateFlightNumber();
    this.passengerCount = this._generatePassengerCount();
    this.aircraft = this._generateAircraft();
    this.warningLights = this._generateWarningLights();
    this.route = this._generateRoute();
  }

  // --- Flight Number ---

  _generateFlightNumber() {
    const prefix = randomChoice(FLIGHT_PREFIXES);
    const digits = String(randomInt(1000, 9999));
    return `${prefix}-${digits}`;
  }

  /** Returns the two-letter prefix portion (e.g. "KA"). */
  get flightPrefix() {
    return this.flightNumber.split('-')[0];
  }

  /** Returns the 4-digit numeric portion as a string. */
  get flightDigits() {
    return this.flightNumber.split('-')[1];
  }

  /** Returns the last digit of the flight number as a number. */
  get lastDigit() {
    return Number(this.flightDigits[3]);
  }

  /** True if the last digit of the flight number is odd. */
  get lastDigitIsOdd() {
    return this.lastDigit % 2 !== 0;
  }

  /** True if the letter prefix contains a vowel (A, E, I, O, U). */
  get prefixContainsVowel() {
    return /[AEIOU]/i.test(this.flightPrefix);
  }

  // --- Passenger Count ---

  _generatePassengerCount() {
    // Range 30-250 in increments of ~10
    return randomInt(3, 25) * 10;
  }

  // --- Aircraft ---

  _generateAircraft() {
    return { ...randomChoice(AIRCRAFT_TYPES) };
  }

  /** Shorthand for the aircraft livery color string. */
  get liveryColor() {
    return this.aircraft.livery;
  }

  /** Shorthand for the aircraft type name. */
  get aircraftType() {
    return this.aircraft.name;
  }

  // --- Warning Lights ---

  _generateWarningLights() {
    // At least 1 and at most 3 are lit per round.
    const count = randomInt(1, 3);
    const chosen = shuffle(WARNING_LIGHT_NAMES).slice(0, count);

    const lights = {};
    for (const name of WARNING_LIGHT_NAMES) {
      lights[name] = {
        on: chosen.includes(name),
        color: WARNING_LIGHT_COLORS[name],
      };
    }
    return lights;
  }

  /** Check if a specific warning light is on. */
  isWarningLightOn(name) {
    const upper = name.toUpperCase();
    return this.warningLights[upper]?.on ?? false;
  }

  /** Returns an array of warning light names that are currently on. */
  get activeWarningLights() {
    return WARNING_LIGHT_NAMES.filter((n) => this.warningLights[n].on);
  }

  // --- Route ---

  _generateRoute() {
    const codes = shuffle(AIRPORT_CODES);
    return { origin: codes[0], destination: codes[1] };
  }

  /** Formatted route string, e.g. "LAX -> JFK". */
  get routeString() {
    return `${this.route.origin} \u2192 ${this.route.destination}`;
  }

  // --- Serialization ---

  toJSON() {
    return {
      flightNumber: this.flightNumber,
      passengerCount: this.passengerCount,
      aircraft: this.aircraft,
      warningLights: this.warningLights,
      route: this.route,
    };
  }
}
