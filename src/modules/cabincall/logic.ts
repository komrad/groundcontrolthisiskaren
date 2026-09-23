// CABIN CALL — pure rules (no three.js). Keep in sync with manual/modules/cabincall.md.
//
// A needy module: every so often a flight attendant calls the flight deck with a request. The interphone
// screen shows the calling seat and the request (with one KEYWORD in capitals). The pilot must press
// YES, NO or STANDBY. The right answer depends on the request, the calling seat and the aircraft.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const ANSWERS = ["YES", "NO", "STANDBY"] as const;
export type Answer = (typeof ANSWERS)[number];

export const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export type SeatLetter = (typeof SEAT_LETTERS)[number];
export const MIN_ROW = 1;
export const MAX_ROW = 38;

/** Everything a rule may look at. `strikes` = strikes the aircraft has at the moment of answering. */
export interface Ctx {
  row: number;
  letter: SeatLetter;
  flight: FlightInfo;
  strikes: number;
}

export interface Request {
  /** The single word shown in capitals on the screen. */
  keyword: string;
  /** Full message; the keyword appears in it exactly once, in capitals. */
  text: string;
  answer(c: Ctx): Answer;
  /** The rule as printed in the manual. */
  rule: string;
}

const always = (a: Answer) => () => a;

export const REQUESTS: Request[] = [
  {
    keyword: "MANAGER",
    text: "Passenger demands to speak to the captain's MANAGER.",
    answer: (c) => (Edge.litAnnunciator(c.flight, "PAX") ? "STANDBY" : "NO"),
    rule: "If there is a lit PAX annunciator, STANDBY. Otherwise NO.",
  },
  {
    keyword: "COFFEE",
    text: "Can we still serve hot COFFEE?",
    answer: (c) => (c.strikes >= 1 ? "NO" : "YES"),
    rule: "If the aircraft has 1 or more strikes, NO. Otherwise YES.",
  },
  {
    keyword: "PEACOCK",
    text: "Someone's emotional support PEACOCK is loose. Can it have a spare seat?",
    answer: (c) => (c.flight.passengers <= 150 ? "YES" : "NO"),
    rule: "If the manifest lists 150 passengers or fewer, YES. Otherwise NO.",
  },
  {
    keyword: "DUTY-FREE",
    text: "May we start the DUTY-FREE cart?",
    answer: (c) => (c.flight.engines >= 3 ? "YES" : "STANDBY"),
    rule: "If the aircraft has 3 or more engines, YES. Otherwise STANDBY.",
  },
  {
    keyword: "DIE",
    text: "A passenger asks if we're all going to DIE.",
    answer: (c) => (c.strikes === 0 ? "NO" : "STANDBY"),
    rule: "If the aircraft has no strikes, NO. Otherwise STANDBY.",
  },
  {
    keyword: "SMOKE",
    text: "The lavatory SMOKE detector is beeping again. Should we check it?",
    answer: always("YES"),
    rule: "Always YES.",
  },
  {
    keyword: "WIFI",
    text: "The WIFI is down. Can we blame it on a solar flare?",
    answer: (c) => (Edge.hasPort(c.flight, "SATCOM") ? "NO" : "YES"),
    rule: "If the aircraft has a SATCOM port, NO. Otherwise YES.",
  },
  {
    keyword: "ARMREST",
    text: "Two passengers are fighting over an ARMREST. Should we step in?",
    answer: (c) => (c.row % 2 === 0 ? "YES" : "STANDBY"),
    rule: "If the calling seat's row number is even, YES. Otherwise STANDBY.",
  },
  {
    keyword: "UPGRADE",
    text: "The caller wants a free UPGRADE to business class. Allow it?",
    answer: (c) => (Edge.tailHasVowel(c.flight) ? "YES" : "NO"),
    rule: "If the tail number contains a vowel (A, E or U), YES. Otherwise NO.",
  },
  {
    keyword: "PILOT",
    text: "A kid wants to meet the PILOT. Can they visit the flight deck?",
    answer: always("NO"),
    rule: "Always NO.",
  },
  {
    keyword: "VIDEO",
    text: "Nobody watched the safety VIDEO. Can we play it again?",
    answer: (c) => (Edge.hasPort(c.flight, "HEADSET") ? "YES" : "NO"),
    rule: "If the aircraft has a HEADSET port, YES. Otherwise NO.",
  },
  {
    keyword: "RECLINE",
    text: "The caller wants to RECLINE during the meal. Allow it?",
    answer: (c) => (c.letter === "A" || c.letter === "F" ? "YES" : "NO"),
    rule: "If the calling seat's letter is A or F (a window seat), YES. Otherwise NO.",
  },
  {
    keyword: "SNAKE",
    text: "There's a SNAKE in an overhead bin. Should we open it?",
    answer: (c) => (Edge.litAnnunciator(c.flight, "CRG") ? "STANDBY" : "NO"),
    rule: "If there is a lit CRG annunciator, STANDBY. Otherwise NO.",
  },
  {
    keyword: "CHOIR",
    text: "A school CHOIR started singing. Let them continue?",
    answer: (c) => (c.flight.engines === 4 ? "YES" : "NO"),
    rule: "If the aircraft has exactly 4 engines, YES. Otherwise NO.",
  },
  {
    keyword: "BIRTHDAY",
    text: "It's a passenger's BIRTHDAY. Can we sing over the speakers?",
    answer: (c) => (Edge.tailLastDigitOdd(c.flight) ? "YES" : "NO"),
    rule: "If the last digit of the tail number is odd, YES. Otherwise NO.",
  },
  {
    keyword: "ETA",
    text: "Everyone keeps asking for our ETA. Can we announce one?",
    answer: always("STANDBY"),
    rule: "Always STANDBY.",
  },
  {
    keyword: "FISH",
    text: "Someone is microwaving FISH in the galley. Can we confiscate it?",
    answer: always("YES"),
    rule: "Always YES.",
  },
  {
    keyword: "WINE",
    text: "Can we hand out free WINE to calm everyone down?",
    answer: (c) => (c.strikes >= 2 ? "YES" : "NO"),
    rule: "If the aircraft has 2 strikes, YES. Otherwise NO.",
  },
  {
    keyword: "OXYGEN",
    text: "The OXYGEN masks in the caller's row dropped by themselves. Stuff them back up?",
    answer: (c) => (Edge.litAnnunciator(c.flight, "OXY") ? "NO" : "YES"),
    rule: "If there is a lit OXY annunciator, NO. Otherwise YES.",
  },
  {
    keyword: "PARACHUTE",
    text: "A passenger asks for a PARACHUTE. Do we have any?",
    answer: always("NO"),
    rule: "Always NO.",
  },
];

export interface CallState {
  /** Index into REQUESTS. */
  request: number;
  row: number;
  letter: SeatLetter;
}

/** A new call. Never repeats the previous request. */
export function generate(rng: Rng, prev?: CallState): CallState {
  let request = rng.int(0, REQUESTS.length - 1);
  if (prev && request === prev.request) request = (request + 1 + rng.int(0, REQUESTS.length - 2)) % REQUESTS.length;
  return { request, row: rng.int(MIN_ROW, MAX_ROW), letter: rng.pick(SEAT_LETTERS) };
}

export function seatText(s: CallState): string {
  return `${s.row}${s.letter}`;
}

export function requestOf(s: CallState): Request {
  return REQUESTS[s.request];
}

export function correctAnswer(s: CallState, flight: FlightInfo, strikes: number): Answer {
  return requestOf(s).answer({ row: s.row, letter: s.letter, flight, strikes });
}

/** Returns null if the answer is right, otherwise the strike reason. */
export function check(s: CallState, flight: FlightInfo, strikes: number, given: Answer): string | null {
  const want = correctAnswer(s, flight, strikes);
  return given === want ? null : `Answered ${given} to the ${requestOf(s).keyword} call from seat ${seatText(s)} (needed ${want})`;
}

export function describe(s: CallState): string {
  return `CABIN CALL module. The pink CALL light is blinking and the chime rang. The screen says: call from SEAT ${seatText(s)}: "${requestOf(s).text}" The buttons are YES, NO and STANDBY.`;
}

export function solutionText(s: CallState, flight: FlightInfo, strikes: number): string {
  const r = requestOf(s);
  return `Press ${correctAnswer(s, flight, strikes)}  (${r.keyword}, seat ${seatText(s)}, ${strikes} strike${strikes === 1 ? "" : "s"}: ${r.rule})`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng);
  const strikes = rng.int(0, 2);
  return {
    prompt: `${describe(s)} We have ${strikes} strike${strikes === 1 ? "" : "s"} so far. Aircraft: ${describeFlight(f)}`,
    expected: `Press ${correctAnswer(s, f, strikes)}.`,
  };
}
