import { Rng } from "./rng";

/**
 * "Edgework": facts about this particular aircraft that module rules can reference,
 * the plane-themed equivalent of KTANE's serial number / batteries / indicators / ports.
 *
 * Where the pilot finds them in the cockpit:
 * - Tail number ........ engraved placard on the glareshield (centre, below the windshield)
 * - Annunciators ....... row of labelled square lights on the glareshield (lit or unlit)
 * - Engines ............ number of thrust levers on the centre pedestal (2, 3 or 4)
 * - Data ports ......... connector plates on the side of the pedestal
 * - Manifest ........... clipboard on the pedestal: airline, flight number, passengers, route
 */

export const ANNUNCIATOR_LABELS = [
  "APU", "BAT", "GEN", "HYD", "ICE", "YAW", "PAX", "CRG", "OXY", "GPU", "ELT", "SPD",
] as const;
export type AnnunciatorLabel = (typeof ANNUNCIATOR_LABELS)[number];

export interface Annunciator {
  label: AnnunciatorLabel;
  lit: boolean;
}

export const PORT_TYPES = ["ARINC", "USB", "HEADSET", "PITOT", "SATCOM", "ACARS"] as const;
export type PortType = (typeof PORT_TYPES)[number];

/** Connector plate: 0..3 ports. An empty plate is possible (like KTANE). */
export type PortPlate = PortType[];

export const AIRLINES = ["KAREN AIR", "SKYBUDGET", "MEH AIRWAYS", "PASSIVE AGGRESSIVE AIR", "COACH CLASS CO."] as const;
export const AIRPORTS = ["KJFK", "EGLL", "EHAM", "KLAX", "LFPG", "EDDF", "RJTT", "YSSY", "KORD", "LEMD", "KSEA", "EIDW"] as const;

export interface FlightInfo {
  /** e.g. "PH-3KA7" (6 characters excluding the hyphen; never contains O or I). */
  tailNumber: string;
  annunciators: Annunciator[];
  engines: 2 | 3 | 4;
  portPlates: PortPlate[];
  airline: string;
  /** e.g. "KA 412" */
  flightNumber: string;
  passengers: number;
  origin: string;
  destination: string;
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXZ"; // no I, O, Y
const DIGITS = "0123456789";
const TAIL_PREFIXES = ["PH", "VH", "JA", "EC", "HB", "OE", "SE", "LN", "EI", "ZK", "CS", "DQ"]
  .filter((p) => !/[IOY]/.test(p));

export function generateFlight(rng: Rng): FlightInfo {
  const prefix = rng.pick(TAIL_PREFIXES);
  const c3 = DIGITS[rng.int(0, 9)];
  const c4 = rng.bool(0.6) ? LETTERS[rng.int(0, LETTERS.length - 1)] : DIGITS[rng.int(0, 9)];
  const c5 = rng.bool(0.6) ? LETTERS[rng.int(0, LETTERS.length - 1)] : DIGITS[rng.int(0, 9)];
  const c6 = DIGITS[rng.int(0, 9)];
  const tailNumber = `${prefix}-${c3}${c4}${c5}${c6}`;

  const annCount = rng.weighted([[0, 1], [1, 3], [2, 4], [3, 3], [4, 2], [5, 1]] as const);
  const annunciators = rng
    .sample(ANNUNCIATOR_LABELS, annCount)
    .map((label) => ({ label, lit: rng.bool(0.5) }));

  const engines = rng.weighted([[2, 5], [3, 2], [4, 3]] as const) as 2 | 3 | 4;

  const plateCount = rng.weighted([[0, 1], [1, 3], [2, 4], [3, 2]] as const);
  const portPlates: PortPlate[] = [];
  for (let i = 0; i < plateCount; i++) {
    const n = rng.weighted([[0, 1], [1, 3], [2, 3], [3, 1]] as const);
    portPlates.push(rng.sample(PORT_TYPES, n));
  }

  const origin = rng.pick(AIRPORTS);
  let destination = rng.pick(AIRPORTS);
  while (destination === origin) destination = rng.pick(AIRPORTS);

  return {
    tailNumber,
    annunciators,
    engines,
    portPlates,
    airline: rng.pick(AIRLINES),
    flightNumber: `KA ${rng.int(10, 9899)}`,
    passengers: rng.int(12, 312),
    origin,
    destination,
  };
}

// ---------------------------------------------------------------------------
// Query helpers. Module logic should use these so rules read like the manual.
// ---------------------------------------------------------------------------

export const Edge = {
  /** Tail number characters without the hyphen, e.g. "PH3KA7". */
  tailChars(f: FlightInfo): string {
    return f.tailNumber.replace("-", "");
  },
  tailHasVowel(f: FlightInfo): boolean {
    return /[AEU]/.test(Edge.tailChars(f));
  },
  /** Last character of the tail number is always a digit. */
  tailLastDigit(f: FlightInfo): number {
    const t = Edge.tailChars(f);
    return Number(t[t.length - 1]);
  },
  tailLastDigitOdd(f: FlightInfo): boolean {
    return Edge.tailLastDigit(f) % 2 === 1;
  },
  tailDigits(f: FlightInfo): number[] {
    return [...Edge.tailChars(f)].filter((c) => /\d/.test(c)).map(Number);
  },
  tailLetters(f: FlightInfo): string[] {
    return [...Edge.tailChars(f)].filter((c) => /[A-Z]/.test(c));
  },
  tailContains(f: FlightInfo, ch: string): boolean {
    return Edge.tailChars(f).includes(ch.toUpperCase());
  },
  litAnnunciator(f: FlightInfo, label: AnnunciatorLabel): boolean {
    return f.annunciators.some((a) => a.label === label && a.lit);
  },
  unlitAnnunciator(f: FlightInfo, label: AnnunciatorLabel): boolean {
    return f.annunciators.some((a) => a.label === label && !a.lit);
  },
  hasAnnunciator(f: FlightInfo, label: AnnunciatorLabel): boolean {
    return f.annunciators.some((a) => a.label === label);
  },
  litCount(f: FlightInfo): number {
    return f.annunciators.filter((a) => a.lit).length;
  },
  unlitCount(f: FlightInfo): number {
    return f.annunciators.filter((a) => !a.lit).length;
  },
  hasPort(f: FlightInfo, p: PortType): boolean {
    return f.portPlates.some((pl) => pl.includes(p));
  },
  portCount(f: FlightInfo): number {
    return f.portPlates.reduce((s, pl) => s + pl.length, 0);
  },
  hasEmptyPlate(f: FlightInfo): boolean {
    return f.portPlates.some((pl) => pl.length === 0);
  },
  engines(f: FlightInfo): number {
    return f.engines;
  },
};

/** Plain-language description of the edgework, as a pilot would read it out. Used by the eval harness. */
export function describeFlight(f: FlightInfo): string {
  const ann = f.annunciators.length
    ? f.annunciators.map((a) => `${a.label} (${a.lit ? "lit" : "unlit"})`).join(", ")
    : "none";
  const plates = f.portPlates.length
    ? f.portPlates.map((p, i) => `plate ${i + 1}: ${p.length ? p.join(" + ") : "empty"}`).join("; ")
    : "no port plates";
  return [
    `Tail number ${f.tailNumber}.`,
    `Annunciator lights: ${ann}.`,
    `${f.engines} engines (thrust levers).`,
    `Data ports: ${plates}.`,
    `Manifest: ${f.airline} flight ${f.flightNumber}, ${f.passengers} passengers, ${f.origin} to ${f.destination}.`,
  ].join(" ");
}
