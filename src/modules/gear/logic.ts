// LANDING GEAR — pure rules (no three.js). Keep in sync with manual/modules/gear.md.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const KNOB_COLORS = ["red", "blue", "yellow", "white", "black"] as const;
export type KnobColor = (typeof KNOB_COLORS)[number];
export const PLACARDS = ["UP", "DOWN", "LOCK", "ALTN", "HOLD"] as const;
export type Placard = (typeof PLACARDS)[number];
export const GEAR_LIGHT = ["green", "red", "off"] as const;
export type GearLight = (typeof GEAR_LIGHT)[number];
export const STRIP_COLORS = ["blue", "white", "yellow", "red", "green"] as const;
export type StripColor = (typeof STRIP_COLORS)[number];

export interface GearState {
  knob: KnobColor;
  placard: Placard;
  /** nose, left, right */
  lights: [GearLight, GearLight, GearLight];
  /** Colour the IN TRANSIT strip shows while the lever is held. */
  strip: StripColor;
}

export function generate(rng: Rng): GearState {
  return {
    knob: rng.pick(KNOB_COLORS),
    placard: rng.pick(PLACARDS),
    lights: [rng.pick(GEAR_LIGHT), rng.pick(GEAR_LIGHT), rng.pick(GEAR_LIGHT)],
    strip: rng.pick(STRIP_COLORS),
  };
}

export type GearAction = "slam" | "hold";

/** Section 1 of the manual: first rule that applies. */
export function decide(s: GearState, f: FlightInfo): { action: GearAction; rule: number } {
  const reds = s.lights.filter((l) => l === "red").length;
  if (s.knob === "blue" && s.placard === "UP") return { action: "hold", rule: 1 };
  if (s.placard === "DOWN" && f.engines >= 3) return { action: "slam", rule: 2 };
  if (reds === 2) return { action: "slam", rule: 3 };
  if (s.knob === "white" && Edge.litAnnunciator(f, "GPU")) return { action: "hold", rule: 4 };
  if (s.lights.every((l) => l === "off")) return { action: "hold", rule: 5 };
  if (s.knob === "yellow") return { action: "hold", rule: 6 };
  if (s.placard === "LOCK" && Edge.litAnnunciator(f, "APU")) return { action: "slam", rule: 7 };
  if (s.lights[0] === "green" && Edge.tailHasVowel(f)) return { action: "slam", rule: 8 };
  return { action: "hold", rule: 9 };
}

/** Section 2: digit that must appear anywhere on the countdown clock when releasing. */
export function releaseDigit(strip: StripColor): number {
  switch (strip) {
    case "blue": return 4;
    case "white": return 1;
    case "yellow": return 5;
    default: return 1;
  }
}

/** Held longer than this counts as a hold; shorter is a slam. */
export const HOLD_THRESHOLD = 0.6;

/** Returns null if correct, otherwise the strike reason. */
export function checkSlam(s: GearState, f: FlightInfo): string | null {
  return decide(s, f).action === "slam" ? null : "Gear lever slammed when it had to be held";
}

export function checkRelease(s: GearState, f: FlightInfo, timerText: string): string | null {
  if (decide(s, f).action !== "hold") return "Gear lever held when it had to be slammed";
  const d = String(releaseDigit(s.strip));
  return timerText.includes(d) ? null : `Released with ${timerText} on the clock (needed a ${d})`;
}

export function describe(s: GearState): string {
  const [n, l, r] = s.lights;
  return `LANDING GEAR module. The gear lever knob is ${s.knob} and the placard on the lever says "${s.placard}". Gear lights: nose ${n}, left ${l}, right ${r}.`;
}

export function solutionText(s: GearState, f: FlightInfo): string {
  const { action, rule } = decide(s, f);
  if (action === "slam") return `SLAM the lever down (quick click). [rule ${rule}]`;
  return `HOLD the lever (rule ${rule}). Strip will light ${s.strip}: release when the clock shows a ${releaseDigit(s.strip)}.`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng);
  const { action } = decide(s, f);
  return {
    prompt: `${describe(s)} If I hold the lever, the IN TRANSIT strip lights ${s.strip}. Aircraft: ${describeFlight(f)}`,
    expected: action === "slam" ? "Slam the lever down (quick pull, do not hold)." : `Hold the lever and release when the countdown shows a ${releaseDigit(s.strip)} in any position.`,
  };
}
