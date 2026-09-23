// FMC WAYPOINT — pure rules (no three.js). Keep in sync with manual/modules/fmc.md.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

/** Waypoints the FMC accepts when DATABASE A is active. Alphabetical (as printed in the manual). */
export const DATABASE_A = [
  "BLAME", "BOGEY", "CIDER", "DUCKS", "GRUMP", "HALOS", "KAREN", "LATTE", "MANGO",
  "NEVIL", "OPERA", "PETTY", "RINGO", "SPEAK", "SULKY", "TOPAZ", "VAPOR", "WHINY",
] as const;

/** Waypoints the FMC accepts when DATABASE B is active. Alphabetical. */
export const DATABASE_B = [
  "BINGO", "BREAK", "CRANK", "DENSE", "FUDGE", "GLOAT", "KOALA", "LIMBO", "MERCY",
  "NOTAM", "PLUMB", "QUAIL", "RUMBA", "SALTY", "SHIFT", "TANGO", "TWEET", "WAFER",
] as const;

export type Database = "A" | "B";
export const NAV_DATA = ["CURRENT", "EXPIRED"] as const;
export type NavData = (typeof NAV_DATA)[number];

export const COLS = 5;
export const LETTERS_PER_COL = 6;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export interface FmcState {
  /** columns[i] = the 6 letters column i cycles through, in cycling order (UP key moves forward). */
  columns: string[][];
  /** Index into each column shown when the module appears. */
  start: number[];
  navData: NavData;
}

export function words(db: Database): readonly string[] {
  return db === "A" ? DATABASE_A : DATABASE_B;
}

/** The data-link ports that load database B. */
export function hasDatalink(f: FlightInfo): boolean {
  return Edge.hasPort(f, "SATCOM") || Edge.hasPort(f, "ACARS");
}

/** Section 1 of the manual: which database is active. */
export function activeDatabase(navData: NavData, f: FlightInfo): Database {
  const base: Database = hasDatalink(f) ? "B" : "A";
  if (navData === "CURRENT") return base;
  return base === "A" ? "B" : "A";
}

/** Can `word` be spelled with the given columns? */
export function formable(columns: string[][], word: string): boolean {
  return [...word].every((ch, i) => columns[i].includes(ch));
}

/** Every word of `db` that can be spelled. */
export function formableWords(columns: string[][], db: Database): string[] {
  return words(db).filter((w) => formable(columns, w));
}

export function solve(s: FmcState, f: FlightInfo): string {
  const found = formableWords(s.columns, activeDatabase(s.navData, f));
  if (found.length !== 1) throw new Error(`FMC puzzle has ${found.length} answers`);
  return found[0];
}

/** The decoy (a waypoint from the inactive database that can also be spelled), if any. */
export function decoy(s: FmcState, f: FlightInfo): string | null {
  const other: Database = activeDatabase(s.navData, f) === "A" ? "B" : "A";
  return formableWords(s.columns, other)[0] ?? null;
}

export function generate(rng: Rng, flight?: FlightInfo): FmcState {
  const navData: NavData = rng.bool(0.35) ? "EXPIRED" : "CURRENT";
  const db: Database = flight ? activeDatabase(navData, flight) : rng.pick(["A", "B"] as const);
  const other: Database = db === "A" ? "B" : "A";
  for (let attempt = 0; attempt < 500; attempt++) {
    const answer = rng.pick(words(db));
    // Most puzzles also contain one waypoint from the wrong database: the trap for a skipped Section 1.
    const bait = attempt < 400 && rng.bool(0.7) ? rng.pick(words(other)) : null;
    const columns: string[][] = [];
    for (let i = 0; i < COLS; i++) {
      const set = new Set<string>([answer[i]]);
      if (bait) set.add(bait[i]);
      while (set.size < LETTERS_PER_COL) set.add(ALPHABET[rng.int(0, 25)]);
      columns.push(rng.shuffle([...set]));
    }
    if (formableWords(columns, db).length !== 1) continue;
    if (formableWords(columns, other).length !== (bait ? 1 : 0)) continue;
    const start = columns.map(() => rng.int(0, LETTERS_PER_COL - 1));
    // Never start on the answer.
    if (start.every((k, i) => columns[i][k] === answer[i])) start[0] = (start[0] + 1) % LETTERS_PER_COL;
    return { columns, start, navData };
  }
  throw new Error("FMC generation failed");
}

export function checkExec(s: FmcState, f: FlightInfo, entered: string): string | null {
  const want = solve(s, f);
  if (entered === want) return null;
  const inOther = (words("A") as readonly string[]).includes(entered) || (words("B") as readonly string[]).includes(entered);
  return inOther
    ? `EXEC with ${entered}: that waypoint is in the wrong database (needed ${want})`
    : `EXEC with ${entered}: not a waypoint (needed ${want})`;
}

export function describe(s: FmcState): string {
  const cols = s.columns.map((c, i) => `column ${i + 1}: ${c.join(" ")}`).join("; ");
  return `FMC WAYPOINT module. The screen says NAV DATA ${s.navData}. Cycling each letter column gives these letters: ${cols}.`;
}

export function solutionText(s: FmcState, f: FlightInfo): string {
  const db = activeDatabase(s.navData, f);
  const d = decoy(s, f);
  return `DATABASE ${db} (datalink port: ${hasDatalink(f) ? "yes" : "no"}, NAV DATA ${s.navData}) → spell ${solve(s, f)}, EXEC${d ? ` (trap: ${d})` : ""}`;
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng, f);
  return {
    prompt: `${describe(s)} Aircraft: ${describeFlight(f)}`,
    expected: `Spell ${solve(s, f)} and press EXEC (database ${activeDatabase(s.navData, f)}).`,
  };
}
