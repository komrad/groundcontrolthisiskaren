// RADIO ALTIMETER — pure rules (no three.js). Keep in sync with manual/modules/callouts.md.
// A "Memory" analogue themed as descent altitude callouts.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

/** Stage labels on the altitude tape, top to bottom. */
export const ALTITUDES = [2500, 1000, 500, 100, 50] as const;
export const STAGES = ALTITUDES.length;

export interface CalloutStage {
  /** Number on the CALLOUT display, 1..4. */
  display: number;
  /** Labels on the four buttons, left to right (a permutation of 1..4). */
  labels: number[];
}

export interface Press {
  /** 1-based position from the left. */
  position: number;
  label: number;
  /** What the display showed when this press was made. */
  display: number;
}

export function rollStage(rng: Rng): CalloutStage {
  return { display: rng.int(1, 4), labels: rng.shuffle([1, 2, 3, 4]) };
}

/** A resolved target: press this position (1-based). */
export interface Target {
  position: number;
  /** Manual rule text id, e.g. "S1D2b". */
  rule: string;
}

const byPos = (position: number, rule: string): Target => ({ position, rule });
const byLabel = (s: CalloutStage, label: number, rule: string): Target => ({ position: s.labels.indexOf(label) + 1, rule });

/**
 * Which button to press at `stageIdx` (0-based: 0 = 2500 … 4 = 50) given the earlier correct presses of this run.
 */
export function decide(stageIdx: number, s: CalloutStage, history: readonly Press[], f: FlightInfo): Target {
  const d = s.display;
  const h = history;
  switch (stageIdx) {
    case 0: // 2500
      if (d === 1) return byPos(2, "2500-1");
      if (d === 2) return f.engines === 2 ? byPos(4, "2500-2a") : byPos(1, "2500-2b");
      if (d === 3) return byPos(3, "2500-3");
      return byLabel(s, 1, "2500-4");
    case 1: // 1000
      if (d === 1) return byLabel(s, 4, "1000-1");
      if (d === 2) return byPos(h[0].position, "1000-2");
      if (d === 3) return byPos(1, "1000-3");
      return Edge.tailLastDigitOdd(f) ? byLabel(s, h[0].label, "1000-4a") : byPos(2, "1000-4b");
    case 2: // 500
      if (d === 1) return byLabel(s, h[1].label, "500-1");
      if (d === 2) return byLabel(s, h[0].label, "500-2");
      if (d === 3) return byLabel(s, f.engines, "500-3");
      return byPos(4, "500-4");
    case 3: // 100
      if (d === 1) return byPos(h[0].position, "100-1");
      if (d === 2) return byPos(1, "100-2");
      if (d === 3) return byPos(h[1].position, "100-3");
      return Edge.portCount(f) >= 3 ? byPos(4, "100-4a") : byPos(h[2].position, "100-4b");
    default: // 50
      if (d === 1) return byLabel(s, h[0].label, "50-1");
      if (d === 2) return byLabel(s, h[1].label, "50-2");
      if (d === 3) return byLabel(s, h[3].label, "50-3");
      return byLabel(s, h[0].display, "50-4");
  }
}

/** Null if pressing `position` (1-based) is right, otherwise the strike reason. */
export function checkPress(stageIdx: number, s: CalloutStage, history: readonly Press[], f: FlightInfo, position: number): string | null {
  const t = decide(stageIdx, s, history, f);
  if (t.position === position) return null;
  return `At ${ALTITUDES[stageIdx]} ft (display ${s.display}) pressed position ${position} (label ${s.labels[position - 1]}); needed position ${t.position} (label ${s.labels[t.position - 1]})`;
}

export function describeStage(stageIdx: number, s: CalloutStage): string {
  return `The tape marker is at ${ALTITUDES[stageIdx]}. The CALLOUT display shows ${s.display}. The buttons from left to right are labelled ${s.labels.join(", ")}.`;
}

export function describeHistory(history: readonly Press[]): string {
  if (!history.length) return "";
  return "Earlier: " + history
    .map((p, i) => `at ${ALTITUDES[i]} the display showed ${p.display} and I pressed position ${p.position}, labelled ${p.label}`)
    .join("; ") + ".";
}

export function describe(stageIdx: number, s: CalloutStage, history: readonly Press[]): string {
  return `RADIO ALTIMETER module. ${describeHistory(history)} ${describeStage(stageIdx, s)}`.replace(/\s+/g, " ");
}

export function solutionText(stageIdx: number, s: CalloutStage, history: readonly Press[], f: FlightInfo): string {
  const t = decide(stageIdx, s, history, f);
  const hist = history.map((p, i) => `${ALTITUDES[i]}: d${p.display} pos${p.position} lbl${p.label}`).join(" | ");
  return `${ALTITUDES[stageIdx]} ft, display ${s.display}, labels ${s.labels.join(" ")} → PRESS position ${t.position} (label ${s.labels[t.position - 1]}) [${t.rule}]` +
    (hist ? `\nhistory: ${hist}` : "");
}

/** Plays the correct sequence up to a random stage, then asks for that stage's press. */
export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const upto = rng.int(0, STAGES - 1);
  const history: Press[] = [];
  for (let i = 0; i < upto; i++) {
    const s = rollStage(rng);
    const t = decide(i, s, history, f);
    history.push({ position: t.position, label: s.labels[t.position - 1], display: s.display });
  }
  const s = rollStage(rng);
  const t = decide(upto, s, history, f);
  return {
    prompt: `${describe(upto, s, history)} Aircraft: ${describeFlight(f)}`,
    expected: `Press the button in position ${t.position} from the left (labelled ${s.labels[t.position - 1]}).`,
  };
}
