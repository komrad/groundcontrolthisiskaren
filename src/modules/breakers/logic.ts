// CIRCUIT BREAKERS — pure rules (no three.js). Keep in sync with manual/modules/breakers.md.
//
// A re-imagined "Complicated Wires": every breaker is judged on its own. Collar colour + LED + "label has a digit"
// pick a letter from a table; the letter (using the TRIP flag and aircraft facts) says whether the breaker must end
// PULLED or IN. The pilot sets every breaker, then lifts the BUS TIE guard and presses BUS TIE to commit.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const COLLARS = ["white", "yellow", "red", "blue", "black"] as const;
export type Collar = (typeof COLLARS)[number];

/** Labels that contain a printed digit. */
export const DIGIT_LABELS = [
  "FUEL PMP 2", "NAV 2", "WX 1", "COM 1", "ADC 2", "XPDR 1", "IRS 3", "DU 4", "FMC 1", "PACK 2",
  "LAV 3 FAN", "OVEN 2", "TOASTER 2", "CATERING 4U", "HYD 3", "WIPER 1",
] as const;
/** Labels without a digit (spelled-out numbers like TWO do NOT count as digits). */
export const PLAIN_LABELS = [
  "PITOT HT", "HYD A", "RADAR", "GALLEY", "COFFEE MKR", "ANTI ICE", "STROBE", "BEACON", "YAW DAMP",
  "PA SYS", "KARAOKE", "DISCO BALL", "MINIBAR", "TEA FOR TWO", "SNACK CART", "SEAT MASSAGE",
] as const;
export const ALL_LABELS: readonly string[] = [...DIGIT_LABELS, ...PLAIN_LABELS];

export const POSITIONS = 8; // two rows of four: 0-3 top (left→right), 4-7 bottom

export interface Breaker {
  label: string;
  collar: Collar;
  /** Amber LED above the breaker. Never changes. */
  led: boolean;
  /** Found popped at the start of the flight. Shown permanently by the orange TRIP flag. */
  tripped: boolean;
}

export interface BreakerState {
  /** Eight positions; null = blank cap. */
  slots: (Breaker | null)[];
}

export type Code = "P" | "I" | "T" | "K" | "E" | "N" | "A";
export const CODES: readonly Code[] = ["P", "I", "T", "K", "E", "N", "A"];

/**
 * Section 1 table. Column index = (LED lit ? 2 : 0) + (label has a digit ? 1 : 0):
 * 0 = LED unlit, no digit · 1 = LED unlit, digit · 2 = LED lit, no digit · 3 = LED lit, digit.
 */
export const TABLE: Record<Collar, readonly [Code, Code, Code, Code]> = {
  white: ["I", "E", "T", "N"],
  yellow: ["K", "A", "P", "E"],
  red: ["P", "T", "N", "I"],
  blue: ["T", "N", "E", "A"],
  black: ["A", "P", "K", "T"],
};

export function hasDigit(label: string): boolean {
  return /[0-9]/.test(label);
}

export function column(b: Breaker): 0 | 1 | 2 | 3 {
  return ((b.led ? 2 : 0) + (hasDigit(b.label) ? 1 : 0)) as 0 | 1 | 2 | 3;
}

export function code(b: Breaker): Code {
  return TABLE[b.collar][column(b)];
}

/** Section 2: true = must end PULLED, false = must end IN. */
export function mustBePulled(b: Breaker, f: FlightInfo): boolean {
  switch (code(b)) {
    case "P": return true;
    case "I": return false;
    case "T": return !b.tripped; // opposite of how it was found
    case "K": return b.tripped; // as it was found
    case "E": return !Edge.tailLastDigitOdd(f);
    case "N": return f.engines >= 3;
    case "A": return Edge.hasPort(f, "ARINC");
  }
}

/** Required final position for every slot (null for blank caps). */
export function solution(s: BreakerState, f: FlightInfo): (boolean | null)[] {
  return s.slots.map((b) => (b ? mustBePulled(b, f) : null));
}

/** Initial physical positions (pulled = found popped). */
export function initialPositions(s: BreakerState): boolean[] {
  return s.slots.map((b) => !!b?.tripped);
}

/**
 * Commit check when BUS TIE is pressed. `pulled[i]` is the current position of slot i.
 * Returns null if every breaker is right, otherwise a strike reason naming the first wrong breaker.
 */
export function checkCommit(s: BreakerState, f: FlightInfo, pulled: readonly boolean[]): string | null {
  const wrong: string[] = [];
  s.slots.forEach((b, i) => {
    if (!b) return;
    const need = mustBePulled(b, f);
    if (pulled[i] !== need) wrong.push(`${b.label} ${pulled[i] ? "pulled" : "in"} (should be ${need ? "pulled" : "in"})`);
  });
  if (!wrong.length) return null;
  return `BUS TIE pressed with ${wrong.length} breaker${wrong.length > 1 ? "s" : ""} wrong: ${wrong.join(", ")}`;
}

/** How many breakers must change position from how they were found. */
export function changesNeeded(s: BreakerState, f: FlightInfo): number {
  return s.slots.filter((b) => b && mustBePulled(b, f) !== b.tripped).length;
}

function roll(rng: Rng): BreakerState {
  const count = rng.weighted([[6, 3], [7, 4], [8, 3]] as const);
  const filled = new Set(rng.sample([0, 1, 2, 3, 4, 5, 6, 7], count));
  const labels = rng.sample(ALL_LABELS, count);
  let k = 0;
  const slots: (Breaker | null)[] = [];
  for (let i = 0; i < POSITIONS; i++) {
    if (!filled.has(i)) {
      slots.push(null);
      continue;
    }
    slots.push({ label: labels[k++], collar: rng.pick(COLLARS), led: rng.bool(0.5), tripped: rng.bool(0.4) });
  }
  return { slots };
}

/**
 * With a flight, re-rolls until at least two breakers have to move (so pressing BUS TIE straight away never works)
 * and at least one stays where it is.
 */
export function generate(rng: Rng, flight?: FlightInfo): BreakerState {
  let s = roll(rng);
  if (!flight) return s;
  for (let i = 0; i < 100; i++) {
    const n = changesNeeded(s, flight);
    const total = s.slots.filter(Boolean).length;
    if (n >= 2 && n < total) return s;
    s = roll(rng);
  }
  return s;
}

const ROW_NAMES = ["Top row", "Bottom row"];

export function describeBreaker(b: Breaker): string {
  return `label "${b.label}", ${b.collar} collar, LED ${b.led ? "lit" : "unlit"}, ${b.tripped ? "popped out with the orange TRIP flag showing" : "pushed in, no TRIP flag"}`;
}

export function describe(s: BreakerState): string {
  const rows = [0, 1].map((r) => {
    const items = s.slots.slice(r * 4, r * 4 + 4).map((b, i) => `${i + 1}) ${b ? describeBreaker(b) : "blank cap"}`);
    return `${ROW_NAMES[r]}, left to right: ${items.join("; ")}.`;
  });
  return `CIRCUIT BREAKERS module: two rows of four positions. ${rows.join(" ")}`;
}

export function solutionText(s: BreakerState, f: FlightInfo): string {
  const lines = s.slots.map((b, i) => {
    if (!b) return null;
    const need = mustBePulled(b, f);
    const move = need === b.tripped ? "leave" : need ? "PULL" : "PUSH IN";
    return `${i + 1}. ${b.label.padEnd(12)} ${b.collar.padEnd(6)} led:${b.led ? "on " : "off"} ${code(b)} → ${need ? "PULLED" : "IN"} (${move})`;
  });
  return `${lines.filter(Boolean).join("\n")}\nThen lift the guard and press BUS TIE.`;
}

export function expectedText(s: BreakerState, f: FlightInfo): string {
  const pulled: string[] = [];
  const inn: string[] = [];
  for (const b of s.slots) if (b) (mustBePulled(b, f) ? pulled : inn).push(b.label);
  const list = (a: string[]) => (a.length ? a.join(", ") : "none");
  return `Final positions: PULLED: ${list(pulled)}. IN: ${list(inn)}. Then lift the guard and press BUS TIE.`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng, f);
  return { prompt: `${describe(s)} Aircraft: ${describeFlight(f)}`, expected: expectedText(s, f) };
}
