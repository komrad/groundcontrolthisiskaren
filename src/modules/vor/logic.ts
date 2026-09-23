// VOR IDENT — pure rules (no three.js). Keep in sync with manual/modules/vor.md.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

/** International Morse for every letter used by the station idents. */
export const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---",
  K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-",
  U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
};

export const COLUMNS = ["PRIMARY", "ALTERNATE", "STANDBY"] as const;
export type Column = (typeof COLUMNS)[number];

export interface Station {
  ident: string;
  name: string;
  /** Frequencies in hundredths of a MHz (11425 = 114.25 MHz): PRIMARY, ALTERNATE, STANDBY. */
  freqs: [number, number, number];
}

/** The station table printed in the manual. Order matters only for the manual. */
export const STATIONS: Station[] = [
  { ident: "KRN", name: "Karenville", freqs: [11425, 10960, 11685] },
  { ident: "KRM", name: "Karma Point", freqs: [11270, 11535, 11015] },
  { ident: "RKN", name: "Reckoning Bay", freqs: [11045, 11390, 10875] },
  { ident: "NRK", name: "Narc Island", freqs: [11610, 11125, 11460] },
  { ident: "MRN", name: "Mourning Glory", freqs: [10935, 11720, 11240] },
  { ident: "MGR", name: "Manager's Office", freqs: [11700, 11515, 11185] },
  { ident: "DUG", name: "Dugout Flats", freqs: [11305, 10890, 11570] },
  { ident: "GUD", name: "Good Enough", freqs: [11745, 11080, 11315] },
  { ident: "WGD", name: "Wedgie Downs", freqs: [11165, 11640, 10910] },
  { ident: "GWD", name: "Gawd Almighty", freqs: [10855, 11215, 11760] },
  { ident: "BVL", name: "Big Vanilla Latte", freqs: [11590, 10985, 11150] },
  { ident: "VBL", name: "Verbal Lake", freqs: [11095, 11405, 11630] },
  { ident: "FLT", name: "Flat White", freqs: [11225, 11775, 10835] },
  { ident: "LFT", name: "Left On Read", freqs: [11665, 11100, 11495] },
  { ident: "TEA", name: "Tea Time", freqs: [10920, 11345, 11060] },
  { ident: "ETA", name: "Eventually", freqs: [11480, 10820, 11295] },
];

export const LAMP_COLORS = ["white", "amber", "green", "blue"] as const;
export type LampColor = (typeof LAMP_COLORS)[number];
export const FLAGS = ["TO", "FROM", "OFF"] as const;
export type Flag = (typeof FLAGS)[number];

/** Frequency limits (hundredths of MHz). The outer knob changes whole MHz, the inner knob 0.05 MHz. */
export const FREQ_MIN = 10800;
export const FREQ_MAX = 11795;

export interface VorState {
  ident: string;
  lamp: LampColor;
  flag: Flag;
  /** Frequency shown on the display when the module appears (hundredths of MHz). */
  start: number;
}

export function station(ident: string): Station {
  const s = STATIONS.find((x) => x.ident === ident);
  if (!s) throw new Error(`Unknown VOR ident ${ident}`);
  return s;
}

export function generate(rng: Rng, flight?: FlightInfo): VorState {
  const s: VorState = {
    ident: rng.pick(STATIONS).ident,
    lamp: rng.pick(LAMP_COLORS),
    flag: rng.weighted([["TO", 2], ["FROM", 2], ["OFF", 1]] as const),
    start: randomFreq(rng),
  };
  if (flight) {
    const target = targetFrequency(s, flight);
    while (s.start === target) s.start = randomFreq(rng);
  }
  return s;
}

function randomFreq(rng: Rng): number {
  return rng.int(108, 117) * 100 + rng.int(0, 19) * 5;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Section 2: which frequency column to use. First rule that applies. */
export function chooseColumn(s: VorState, f: FlightInfo): { column: Column; rule: number } {
  if (s.flag === "OFF" && Edge.tailHasVowel(f)) return { column: "STANDBY", rule: 1 };
  if (s.lamp === "blue") return { column: "ALTERNATE", rule: 2 };
  if (s.flag === "FROM" && f.engines >= 3) return { column: "STANDBY", rule: 3 };
  if ([...s.ident].some((ch) => Edge.tailContains(f, ch))) return { column: "ALTERNATE", rule: 4 };
  if (s.lamp === "green" && s.flag === "TO") return { column: "STANDBY", rule: 5 };
  if (s.lamp === "amber" && Edge.hasEmptyPlate(f)) return { column: "ALTERNATE", rule: 6 };
  return { column: "PRIMARY", rule: 7 };
}

/** Section 3: corrections, each applied if true (hundredths of MHz). */
export function corrections(f: FlightInfo): { elt: boolean; odd: boolean; delta: number } {
  const elt = Edge.litAnnunciator(f, "ELT");
  const odd = Edge.tailLastDigitOdd(f);
  return { elt, odd, delta: (elt ? 10 : 0) - (odd ? 5 : 0) };
}

export function baseFrequency(s: VorState, f: FlightInfo): number {
  const { column } = chooseColumn(s, f);
  return station(s.ident).freqs[COLUMNS.indexOf(column)];
}

/** The frequency that must be SET (hundredths of MHz). */
export function targetFrequency(s: VorState, f: FlightInfo): number {
  return baseFrequency(s, f) + corrections(f).delta;
}

export function checkSet(s: VorState, f: FlightInfo, freq: number): string | null {
  const want = targetFrequency(s, f);
  return freq === want ? null : `VOR set to ${fmtFreq(freq)} MHz (needed ${fmtFreq(want)})`;
}

// ---------------------------------------------------------------------------
// Knob arithmetic (wrap-around, no carry — like a real nav radio)
// ---------------------------------------------------------------------------

export function stepOuter(freq: number, dir: 1 | -1): number {
  const mhz = Math.floor(freq / 100);
  const frac = freq % 100;
  const next = ((mhz - 108 + dir + 10) % 10) + 108;
  return next * 100 + frac;
}

export function stepInner(freq: number, dir: 1 | -1): number {
  const mhz = Math.floor(freq / 100);
  const frac = freq % 100;
  const next = (frac + dir * 5 + 100) % 100;
  return mhz * 100 + next;
}

/** "114.25" */
export function fmtFreq(freq: number): string {
  return `${Math.floor(freq / 100)}.${String(freq % 100).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Morse timing
// ---------------------------------------------------------------------------

/** Dit length in seconds. Dash = 3 dits, gap inside a letter = 1, between letters = 3, between repeats = REPEAT_GAP. */
export const DIT = 0.24;
export const REPEAT_GAP_UNITS = 14;

/** On/off schedule (in dit units) for one repetition of the ident, followed by the long repeat gap. */
export function morseSchedule(ident: string): { on: boolean; units: number }[] {
  const out: { on: boolean; units: number }[] = [];
  [...ident].forEach((ch, li) => {
    if (li > 0) out.push({ on: false, units: 3 });
    [...MORSE[ch]].forEach((el, ei) => {
      if (ei > 0) out.push({ on: false, units: 1 });
      out.push({ on: true, units: el === "-" ? 3 : 1 });
    });
  });
  out.push({ on: false, units: REPEAT_GAP_UNITS });
  return out;
}

/** "dash dot dash / dot dash dot / dash dot" */
export function spokenMorse(ident: string): string {
  return [...ident].map((ch) => [...MORSE[ch]].map((e) => (e === "-" ? "dash" : "dot")).join(" ")).join(" / ");
}

// ---------------------------------------------------------------------------
// Descriptions
// ---------------------------------------------------------------------------

export function describe(s: VorState): string {
  return (
    `VOR IDENT module. The IDENT lamp is ${s.lamp} and blinks, with a pause between letters: ${spokenMorse(s.ident)}, then a long pause and it repeats. ` +
    `The round needle gauge's flag window shows ${s.flag}. The frequency display currently shows ${fmtFreq(s.start)}.`
  );
}

export function solutionText(s: VorState, f: FlightInfo): string {
  const st = station(s.ident);
  const { column, rule } = chooseColumn(s, f);
  const c = corrections(f);
  const parts = [`${st.ident} (${st.name}) ${column} ${fmtFreq(baseFrequency(s, f))} [rule ${rule}]`];
  if (c.elt) parts.push("+0.10 ELT");
  if (c.odd) parts.push("-0.05 odd tail");
  return `${parts.join(", ")} → SET ${fmtFreq(targetFrequency(s, f))}`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng, f);
  return {
    prompt: `${describe(s)} Aircraft: ${describeFlight(f)}`,
    expected: `Tune ${fmtFreq(targetFrequency(s, f))} MHz and press SET (station ${s.ident}, ${chooseColumn(s, f).column.toLowerCase()} frequency).`,
  };
}
