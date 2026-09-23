// AUTOPILOT MODES — pure rules (no three.js). Keep in sync with manual/modules/autopilot.md.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const BUTTONS = ["HDG", "ALT", "NAV", "APP"] as const;
export type ApButton = (typeof BUTTONS)[number];

/** Backlight colour of each button (fixed on every aircraft). */
export const BUTTON_COLOR: Record<ApButton, "yellow" | "blue" | "green" | "magenta"> = {
  HDG: "yellow",
  ALT: "blue",
  NAV: "green",
  APP: "magenta",
};

export interface AutopilotState {
  /** Left-to-right order of the four buttons on the panel (cosmetic: rules use the printed labels). */
  layout: ApButton[];
  /** Number of stages (3..5). Stage k (1-based) flashes the first k entries of `sequence`. */
  stages: number;
  /** Full flash sequence, length = stages. */
  sequence: ApButton[];
}

export function generate(rng: Rng): AutopilotState {
  const stages = rng.weighted([[3, 3], [4, 4], [5, 3]] as const);
  const sequence: ApButton[] = [];
  for (let i = 0; i < stages; i++) sequence.push(rng.pick(BUTTONS));
  return { layout: rng.shuffle(BUTTONS), stages, sequence };
}

/**
 * Mapping tables: TABLE[vowel ? "vowel" : "noVowel"][strikeColumn][flashed] = button to press.
 * Every column is a permutation of the four buttons.
 */
export const TABLE: Record<"vowel" | "noVowel", Record<ApButton, ApButton>[]> = {
  vowel: [
    { HDG: "ALT", ALT: "HDG", NAV: "APP", APP: "NAV" },
    { HDG: "NAV", ALT: "APP", NAV: "ALT", APP: "HDG" },
    { HDG: "APP", ALT: "NAV", NAV: "HDG", APP: "ALT" },
  ],
  noVowel: [
    { HDG: "APP", ALT: "ALT", NAV: "HDG", APP: "NAV" },
    { HDG: "ALT", ALT: "NAV", NAV: "APP", APP: "HDG" },
    { HDG: "HDG", ALT: "APP", NAV: "ALT", APP: "NAV" },
  ],
};

/** Which table column applies right now. A lit YAW annunciator counts as one extra strike (max 2). */
export function column(f: FlightInfo, strikes: number): { vowel: boolean; col: 0 | 1 | 2 } {
  let s = Math.max(0, strikes);
  if (Edge.litAnnunciator(f, "YAW")) s += 1;
  return { vowel: Edge.tailHasVowel(f), col: Math.min(2, s) as 0 | 1 | 2 };
}

export function mapped(flashed: ApButton, f: FlightInfo, strikes: number): ApButton {
  const { vowel, col } = column(f, strikes);
  return TABLE[vowel ? "vowel" : "noVowel"][col][flashed];
}

/** Buttons to press for a stage (1-based), with the strike count at the time of pressing. */
export function expectedPresses(s: AutopilotState, stage: number, f: FlightInfo, strikes: number): ApButton[] {
  return s.sequence.slice(0, stage).map((b) => mapped(b, f, strikes));
}

/** Press number `index` (0-based) of `stage`. Returns null if correct, otherwise the strike reason. */
export function checkPress(
  s: AutopilotState, stage: number, index: number, pressed: ApButton, f: FlightInfo, strikes: number,
): string | null {
  const want = mapped(s.sequence[index], f, strikes);
  if (pressed === want) return null;
  return `Stage ${stage}, press ${index + 1}: pressed ${pressed}, needed ${want} (flash ${index + 1} was ${s.sequence[index]})`;
}

const named = (b: ApButton) => `${b} (${BUTTON_COLOR[b]})`;

export function describe(s: AutopilotState, stage = 1): string {
  const flashes = s.sequence.slice(0, stage).map(named).join(", then ");
  return `AUTOPILOT MODES module. Four backlit buttons, left to right: ${s.layout.join(", ")}. `
    + `Stage ${stage} of ${s.stages}. The flashing sequence is: ${flashes}.`;
}

export function solutionText(s: AutopilotState, f: FlightInfo, stage = 1, strikes = 0): string {
  const { vowel, col } = column(f, strikes);
  const lines = [`Table: ${vowel ? "vowel" : "no vowel"}, column ${col} strike${col === 1 ? "" : "s"}${Edge.litAnnunciator(f, "YAW") ? " (lit YAW +1)" : ""}.`];
  lines.push(`Sequence: ${s.sequence.join(" ")}  (${s.stages} stages)`);
  lines.push(`Stage ${stage}: press ${expectedPresses(s, stage, f, strikes).join(" → ")}`);
  return lines.join("\n");
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng);
  const stage = rng.int(1, s.stages);
  const strikes = rng.int(0, 2);
  const presses = expectedPresses(s, stage, f, strikes);
  return {
    prompt: `${describe(s, stage)} We have ${strikes} strike${strikes === 1 ? "" : "s"}. Aircraft: ${describeFlight(f)}`,
    expected: `Press ${presses.join(", then ")}.`,
  };
}
