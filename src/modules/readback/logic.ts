// DATALINK READBACK — pure rules (no three.js). Keep in sync with manual/modules/readback.md.
// A "Who's on First" analogue built on radio phraseology and sound-alikes.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const STAGES = 3;

/** Key positions, in reading order (row by row, left then right). */
export const POSITIONS = ["TL", "TR", "ML", "MR", "BL", "BR"] as const;
export type Position = (typeof POSITIONS)[number];
export const POSITION_NAMES: Record<Position, string> = {
  TL: "top left", TR: "top right", ML: "middle left", MR: "middle right", BL: "bottom left", BR: "bottom right",
};

/** Words the uplink screen can show. "" = the message box is completely empty. */
export const DISPLAY_WORDS = [
  "NINER", "NINE", "NEIN", "NONE", "NO", "KNOW", "NOW",
  "ROGER", "WILCO", "COPY", "AFFIRM", "AFFIRMATIVE", "NEGATIVE",
  "READ", "RED", "REED",
  "TWO", "TO", "TOO", "2",
  "FOR", "FOUR", "FORE", "4",
  "BLANK", "EMPTY", "",
] as const;
export type DisplayWord = (typeof DISPLAY_WORDS)[number];

/** Words printed on the six response keys (six distinct ones per message). */
export const KEY_WORDS = [
  "UNABLE", "STANDBY", "SAY AGAIN", "WHAT", "WAIT", "WEIGHT", "HOLD", "HOLDING", "HOLD SHORT",
  "READY", "READ BACK", "RIGHT", "WRITE", "LEFT", "LEFT TURN", "CLEARED", "CLEAR",
] as const;
export type KeyWord = (typeof KEY_WORDS)[number];

export type Exception = "engines3plus" | "stage3" | "lit2plus" | "engines4" | "tailOdd";

export interface DisplayRule {
  pos: Position;
  /** If the exception holds, read this position instead. */
  except?: { when: Exception; pos: Position };
}

/** Step 1 table (manual section "Step 1"). */
export const STEP1: Record<DisplayWord, DisplayRule> = {
  NINER: { pos: "BR" },
  NINE: { pos: "ML" },
  NEIN: { pos: "TR" },
  NONE: { pos: "BL" },
  NO: { pos: "MR" },
  KNOW: { pos: "TL" },
  NOW: { pos: "BR" },
  ROGER: { pos: "ML", except: { when: "engines3plus", pos: "TR" } },
  WILCO: { pos: "BL" },
  COPY: { pos: "TR", except: { when: "stage3", pos: "BL" } },
  AFFIRM: { pos: "MR" },
  AFFIRMATIVE: { pos: "TL" },
  NEGATIVE: { pos: "BR", except: { when: "lit2plus", pos: "TL" } },
  READ: { pos: "MR" },
  RED: { pos: "BL" },
  REED: { pos: "TR" },
  TWO: { pos: "BR" },
  TO: { pos: "ML" },
  TOO: { pos: "TL" },
  "2": { pos: "BL" },
  FOR: { pos: "TR" },
  FOUR: { pos: "ML", except: { when: "engines4", pos: "BR" } },
  FORE: { pos: "MR" },
  "4": { pos: "TL" },
  BLANK: { pos: "BR" },
  EMPTY: { pos: "ML" },
  "": { pos: "MR", except: { when: "tailOdd", pos: "TL" } },
};

export const EXCEPTION_TEXT: Record<Exception, string> = {
  engines3plus: "the aircraft has 3 or more engines",
  stage3: "this is message 3",
  lit2plus: "2 or more annunciators are lit",
  engines4: "the aircraft has exactly 4 engines",
  tailOdd: "the last digit of the tail number is odd",
};

/** Step 2 lists: all 17 key words, in priority order. */
export const STEP2: Record<KeyWord, readonly KeyWord[]> = {
  "UNABLE": ["HOLDING", "CLEARED", "READ BACK", "UNABLE", "WHAT", "SAY AGAIN", "WEIGHT", "LEFT TURN", "HOLD", "CLEAR", "STANDBY", "WRITE", "HOLD SHORT", "LEFT", "READY", "WAIT", "RIGHT"],
  "STANDBY": ["READY", "UNABLE", "WAIT", "CLEARED", "HOLDING", "LEFT TURN", "HOLD", "READ BACK", "SAY AGAIN", "CLEAR", "HOLD SHORT", "WEIGHT", "STANDBY", "RIGHT", "LEFT", "WRITE", "WHAT"],
  "SAY AGAIN": ["LEFT", "UNABLE", "WAIT", "READ BACK", "READY", "STANDBY", "RIGHT", "HOLD", "WHAT", "CLEAR", "HOLD SHORT", "LEFT TURN", "WRITE", "HOLDING", "CLEARED", "WEIGHT", "SAY AGAIN"],
  "WHAT": ["WRITE", "HOLD", "SAY AGAIN", "LEFT", "CLEARED", "UNABLE", "HOLD SHORT", "HOLDING", "RIGHT", "LEFT TURN", "WAIT", "WHAT", "READY", "WEIGHT", "CLEAR", "STANDBY", "READ BACK"],
  "WAIT": ["HOLDING", "LEFT TURN", "STANDBY", "CLEARED", "SAY AGAIN", "LEFT", "UNABLE", "READY", "WRITE", "HOLD SHORT", "RIGHT", "WEIGHT", "READ BACK", "WHAT", "HOLD", "CLEAR", "WAIT"],
  "WEIGHT": ["READY", "READ BACK", "SAY AGAIN", "WRITE", "STANDBY", "WAIT", "CLEAR", "LEFT TURN", "WEIGHT", "HOLD", "UNABLE", "LEFT", "RIGHT", "HOLDING", "WHAT", "CLEARED", "HOLD SHORT"],
  "HOLD": ["SAY AGAIN", "WEIGHT", "RIGHT", "HOLD", "LEFT", "WAIT", "CLEAR", "STANDBY", "LEFT TURN", "CLEARED", "UNABLE", "HOLD SHORT", "HOLDING", "WRITE", "READ BACK", "READY", "WHAT"],
  "HOLDING": ["READ BACK", "WHAT", "LEFT", "HOLDING", "STANDBY", "LEFT TURN", "SAY AGAIN", "CLEARED", "WEIGHT", "RIGHT", "HOLD SHORT", "WRITE", "READY", "WAIT", "UNABLE", "CLEAR", "HOLD"],
  "HOLD SHORT": ["CLEARED", "LEFT", "UNABLE", "WEIGHT", "CLEAR", "WAIT", "LEFT TURN", "WHAT", "READ BACK", "SAY AGAIN", "HOLD", "STANDBY", "HOLD SHORT", "WRITE", "READY", "HOLDING", "RIGHT"],
  "READY": ["CLEAR", "HOLDING", "READ BACK", "WRITE", "STANDBY", "WEIGHT", "UNABLE", "RIGHT", "WAIT", "WHAT", "CLEARED", "LEFT", "HOLD", "READY", "LEFT TURN", "HOLD SHORT", "SAY AGAIN"],
  "READ BACK": ["WAIT", "CLEARED", "WEIGHT", "WRITE", "UNABLE", "RIGHT", "HOLD", "READY", "LEFT", "WHAT", "HOLDING", "HOLD SHORT", "READ BACK", "LEFT TURN", "CLEAR", "SAY AGAIN", "STANDBY"],
  "RIGHT": ["STANDBY", "HOLDING", "UNABLE", "READY", "HOLD", "READ BACK", "WEIGHT", "WAIT", "SAY AGAIN", "RIGHT", "WRITE", "LEFT TURN", "CLEARED", "LEFT", "HOLD SHORT", "CLEAR", "WHAT"],
  "WRITE": ["CLEARED", "READY", "RIGHT", "LEFT TURN", "HOLD SHORT", "READ BACK", "WHAT", "SAY AGAIN", "WEIGHT", "WRITE", "HOLDING", "WAIT", "CLEAR", "HOLD", "STANDBY", "UNABLE", "LEFT"],
  "LEFT": ["WEIGHT", "STANDBY", "CLEAR", "LEFT TURN", "HOLDING", "CLEARED", "SAY AGAIN", "WRITE", "HOLD SHORT", "READY", "RIGHT", "WAIT", "UNABLE", "WHAT", "LEFT", "HOLD", "READ BACK"],
  "LEFT TURN": ["LEFT", "STANDBY", "READY", "SAY AGAIN", "WAIT", "UNABLE", "LEFT TURN", "CLEAR", "WEIGHT", "HOLDING", "WHAT", "READ BACK", "HOLD SHORT", "HOLD", "RIGHT", "CLEARED", "WRITE"],
  "CLEARED": ["UNABLE", "CLEAR", "HOLD SHORT", "WHAT", "WRITE", "READY", "WEIGHT", "HOLDING", "RIGHT", "STANDBY", "SAY AGAIN", "LEFT TURN", "HOLD", "CLEARED", "READ BACK", "LEFT", "WAIT"],
  "CLEAR": ["WAIT", "WEIGHT", "HOLD", "READ BACK", "LEFT TURN", "HOLDING", "CLEARED", "HOLD SHORT", "LEFT", "UNABLE", "STANDBY", "SAY AGAIN", "READY", "CLEAR", "WRITE", "WHAT", "RIGHT"],
};

export interface ReadbackStage {
  display: DisplayWord;
  /** Key labels in POSITIONS order (TL, TR, ML, MR, BL, BR). */
  keys: KeyWord[];
}

/** Random message for one stage. */
export function rollStage(rng: Rng): ReadbackStage {
  return { display: rng.pick(DISPLAY_WORDS), keys: rng.sample(KEY_WORDS, 6) };
}

/** True when the datalink is "live": lists are read from the bottom up. */
export function listsReversed(f: FlightInfo): boolean {
  return Edge.hasPort(f, "ACARS");
}

export function exceptionHolds(e: Exception, f: FlightInfo, stage: number): boolean {
  switch (e) {
    case "engines3plus": return f.engines >= 3;
    case "stage3": return stage === 3;
    case "lit2plus": return Edge.litCount(f) >= 2;
    case "engines4": return f.engines === 4;
    case "tailOdd": return Edge.tailLastDigitOdd(f);
  }
}

/** Step 1: which key to read. `stage` is 1-based. */
export function readPosition(display: DisplayWord, f: FlightInfo, stage: number): { pos: Position; exception: boolean } {
  const r = STEP1[display];
  if (r.except && exceptionHolds(r.except.when, f, stage)) return { pos: r.except.pos, exception: true };
  return { pos: r.pos, exception: false };
}

export interface Decision {
  readPos: Position;
  readWord: KeyWord;
  press: KeyWord;
  pressIndex: number;
  reversed: boolean;
  exception: boolean;
}

export function decide(s: ReadbackStage, f: FlightInfo, stage: number): Decision {
  const { pos, exception } = readPosition(s.display, f, stage);
  const readWord = s.keys[POSITIONS.indexOf(pos)];
  const reversed = listsReversed(f);
  const list = reversed ? [...STEP2[readWord]].reverse() : STEP2[readWord];
  const press = list.find((w) => s.keys.includes(w))!;
  return { readPos: pos, readWord, press, pressIndex: s.keys.indexOf(press), reversed, exception };
}

/** Null if pressing key `index` is correct, otherwise the strike reason. */
export function checkPress(s: ReadbackStage, f: FlightInfo, stage: number, index: number): string | null {
  const d = decide(s, f, stage);
  if (index === d.pressIndex) return null;
  return `Pressed "${s.keys[index]}" on message ${stage} (screen ${showDisplay(s.display)}); needed "${d.press}"`;
}

export function showDisplay(d: DisplayWord): string {
  return d === "" ? "empty" : `"${d}"`;
}

export function describe(s: ReadbackStage, stage: number): string {
  const screen = s.display === "" ? "The message box on the screen is completely empty." : `The screen shows "${s.display}".`;
  const keys = POSITIONS.map((p, i) => `${POSITION_NAMES[p]} "${s.keys[i]}"`).join(", ");
  return `DATALINK READBACK module, message ${stage} of ${STAGES}. ${screen} Keys: ${keys}.`;
}

export function solutionText(s: ReadbackStage, f: FlightInfo, stage: number): string {
  const d = decide(s, f, stage);
  return `Msg ${stage}: screen ${showDisplay(s.display)} → read ${POSITION_NAMES[d.readPos]}${d.exception ? " (exception)" : ""} = ${d.readWord}` +
    ` → list ${d.reversed ? "REVERSED (ACARS)" : "top-down"} → PRESS "${d.press}" (${POSITION_NAMES[POSITIONS[d.pressIndex]]})`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const stage = rng.int(1, STAGES);
  const s = rollStage(rng);
  const d = decide(s, f, stage);
  return {
    prompt: `${describe(s, stage)} Aircraft: ${describeFlight(f)}`,
    expected: `Press the key labelled "${d.press}" (${POSITION_NAMES[POSITIONS[d.pressIndex]]}).`,
  };
}
