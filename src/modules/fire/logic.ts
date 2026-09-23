// ENGINE FIRE — pure rules (no three.js). Keep in sync with manual/modules/fire.md.
//
// One red T-handle per engine. Step 1 decides which engines get extinguished, step 2 which bottle each one gets
// (twist left = bottle 1, twist right = bottle 2), step 3 the order. Pull a handle, then twist it.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const FIRE_LIGHTS = ["off", "steady", "flashing"] as const;
export type FireLight = (typeof FIRE_LIGHTS)[number];
export type Bottle = 1 | 2;

export interface Engine {
  fire: FireLight;
  /** OVHT lamp lit. */
  ovht: boolean;
  /** BTL 1 LOW lamp lit (bottle 1 is empty and cannot be used). */
  low1: boolean;
  /** BTL 2 LOW lamp lit. Never both low on one engine. */
  low2: boolean;
}

export interface FireState {
  /** Index 0 = ENG 1 (left-most handle). */
  engines: Engine[];
}

// ---------------------------------------------------------------------------
// Step 1: which engines
// ---------------------------------------------------------------------------

export type Step1Rule = 1 | 2 | 3 | 4;

/** Rules 1 and 2 only (a real or confirmed fire), used by rule 3's neighbour check. */
function primaryFire(e: Engine, f: FlightInfo): boolean {
  if (e.fire === "steady") return true;
  if (e.fire === "flashing") return e.ovht || Edge.tailHasVowel(f);
  return false;
}

export function step1(s: FireState, f: FlightInfo, i: number): { discharge: boolean; rule: Step1Rule } {
  const e = s.engines[i];
  if (e.fire === "steady") return { discharge: true, rule: 1 };
  if (e.fire === "flashing") return { discharge: primaryFire(e, f), rule: 2 };
  if (e.ovht) {
    const left = s.engines[i - 1];
    const right = s.engines[i + 1];
    const spread = (!!left && primaryFire(left, f)) || (!!right && primaryFire(right, f));
    return { discharge: spread, rule: 3 };
  }
  return { discharge: false, rule: 4 };
}

// ---------------------------------------------------------------------------
// Step 2: which bottle
// ---------------------------------------------------------------------------

export type Step2Rule = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function step2(s: FireState, f: FlightInfo, i: number): { bottle: Bottle; rule: Step2Rule } {
  const e = s.engines[i];
  if (e.low1) return { bottle: 2, rule: 1 };
  if (e.low2) return { bottle: 1, rule: 2 };
  if (e.ovht) return { bottle: 2, rule: 3 };
  if (Edge.tailContains(f, String(i + 1))) return { bottle: 1, rule: 4 };
  if (e.fire === "flashing") return { bottle: 2, rule: 5 };
  if (Edge.litCount(f) >= 2) return { bottle: 2, rule: 6 };
  return { bottle: 1, rule: 7 };
}

// ---------------------------------------------------------------------------
// Step 3: order
// ---------------------------------------------------------------------------

/** 1 = steady FIRE, 2 = flashing FIRE, 3 = FIRE off (OVHT only). */
export function group(e: Engine): 1 | 2 | 3 {
  return e.fire === "steady" ? 1 : e.fire === "flashing" ? 2 : 3;
}

export function descendingWithinGroups(f: FlightInfo): boolean {
  return Edge.tailLastDigitOdd(f);
}

/** Engine indices (0-based) to extinguish, in the required order. */
export function order(s: FireState, f: FlightInfo): number[] {
  const idx = s.engines.map((_, i) => i).filter((i) => step1(s, f, i).discharge);
  const desc = descendingWithinGroups(f);
  return idx.sort((a, b) => {
    const g = group(s.engines[a]) - group(s.engines[b]);
    if (g !== 0) return g;
    return desc ? b - a : a - b;
  });
}

export interface Step {
  engine: number; // 0-based
  bottle: Bottle;
}

export function plan(s: FireState, f: FlightInfo): Step[] {
  return order(s, f).map((i) => ({ engine: i, bottle: step2(s, f, i).bottle }));
}

// ---------------------------------------------------------------------------
// Checks (return null if correct, else the strike reason)
// ---------------------------------------------------------------------------

/** Pulling handle `i` when `done` discharges have been completed so far. */
export function checkPull(s: FireState, f: FlightInfo, i: number, done: number): string | null {
  const p = plan(s, f);
  if (!p.some((st) => st.engine === i)) return `Pulled the ENG ${i + 1} fire handle, which did not need extinguishing`;
  const next = p[done];
  if (!next) return `Pulled ENG ${i + 1} after all fires were out`;
  if (next.engine !== i) return `Pulled ENG ${i + 1} out of order (ENG ${next.engine + 1} had to go first)`;
  return null;
}

/** Twisting pulled handle `i` towards `bottle`. */
export function checkTwist(s: FireState, f: FlightInfo, i: number, bottle: Bottle): string | null {
  const e = s.engines[i];
  if ((bottle === 1 && e.low1) || (bottle === 2 && e.low2))
    return `Twisted ENG ${i + 1} ${bottle === 1 ? "left" : "right"} into an empty bottle ${bottle}`;
  const need = step2(s, f, i).bottle;
  if (need !== bottle) return `Twisted ENG ${i + 1} ${bottle === 1 ? "left (bottle 1)" : "right (bottle 2)"}; needed bottle ${need}`;
  return null;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

function rollEngine(rng: Rng): Engine {
  const fire = rng.weighted([["off", 4], ["steady", 3], ["flashing", 3]] as const) as FireLight;
  const low = rng.weighted([[0, 5], [1, 2], [2, 2]] as const);
  return { fire, ovht: rng.bool(0.4), low1: low === 1, low2: low === 2 };
}

/**
 * `flight.engines` handles. With a flight, re-rolls until 1–3 engines need extinguishing. Without one, only
 * guarantees an obvious fire (steady FIRE) exists.
 */
export function generate(rng: Rng, flight?: FlightInfo): FireState {
  const n = flight?.engines ?? 2;
  const roll = (): FireState => ({ engines: Array.from({ length: n }, () => rollEngine(rng)) });
  let s = roll();
  for (let k = 0; k < 200; k++) {
    if (flight) {
      const c = order(s, flight).length;
      if (c >= 1 && c <= 3) return s;
    } else if (s.engines.some((e) => e.fire === "steady")) return s;
    s = roll();
  }
  return s;
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

export function describeEngine(e: Engine, i: number): string {
  const lit = (b: boolean) => (b ? "lit" : "unlit");
  return `ENG ${i + 1}: FIRE light ${e.fire}, OVHT ${lit(e.ovht)}, BTL 1 LOW ${lit(e.low1)}, BTL 2 LOW ${lit(e.low2)}`;
}

export function describe(s: FireState): string {
  return `ENGINE FIRE module with ${s.engines.length} red fire handles, left to right. ${s.engines.map(describeEngine).join(". ")}. All DISCH lamps are unlit.`;
}

export function stepText(st: Step): string {
  return `pull ENG ${st.engine + 1} and twist ${st.bottle === 1 ? "LEFT (bottle 1)" : "RIGHT (bottle 2)"}`;
}

export function expectedText(s: FireState, f: FlightInfo): string {
  const p = plan(s, f);
  const skip = s.engines.map((_, i) => i).filter((i) => !p.some((st) => st.engine === i));
  const first = p.map(stepText).join(", then ");
  const names = skip.map((i) => `ENG ${i + 1}`);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  const rest = skip.length ? ` Leave ${list} alone.` : "";
  return `${first[0].toUpperCase()}${first.slice(1)}.${rest}`;
}

export function solutionText(s: FireState, f: FlightInfo): string {
  const lines = s.engines.map((_, i) => {
    const a = step1(s, f, i);
    if (!a.discharge) return `ENG ${i + 1}: leave (step 1 rule ${a.rule})`;
    const b = step2(s, f, i);
    return `ENG ${i + 1}: extinguish, bottle ${b.bottle} (step 1 rule ${a.rule}, step 2 rule ${b.rule})`;
  });
  return `${lines.join("\n")}\nOrder${descendingWithinGroups(f) ? " (descending in groups)" : ""}: ${expectedText(s, f)}`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng, f);
  return { prompt: `${describe(s)} Aircraft: ${describeFlight(f)}`, expected: expectedText(s, f) };
}
