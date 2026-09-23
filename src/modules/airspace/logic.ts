// AIRSPACE NAV — pure rules (no three.js). Keep in sync with manual/modules/airspace.md.
import type { FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const SIZE = 6;
export const COLS = "ABCDEF";
export const DIRS = ["N", "E", "S", "W"] as const;
export type Dir = (typeof DIRS)[number];
export const DIR_NAME: Record<Dir, string> = { N: "north", E: "east", S: "south", W: "west" };
const DELTA: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

/** x = column 0..5 (A..F, left to right), y = row 0..5 (1..6, top to bottom). */
export interface Cell {
  x: number;
  y: number;
}

export const cellName = (c: Cell) => `${COLS[c.x]}${c.y + 1}`;
export const parseCell = (s: string): Cell => ({ x: COLS.indexOf(s[0]), y: Number(s.slice(1)) - 1 });
export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

export interface AirspaceMap {
  /** The two VOR ring positions, e.g. ["A2", "F3"]. */
  rings: [string, string];
  /** Restricted-airspace boundaries. Each cell is 3 characters wide; "|" = boundary east/west, "---" = boundary north/south. */
  ascii: string[];
}

export const MAPS: AirspaceMap[] = [
  {
    rings: ["A2", "F3"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|                   |   |",
      "+   +---+---+---+   +   +",
      "|   |           |       |",
      "+   +   +---+   +---+   +",
      "|   |   |       |       |",
      "+   +   +   +---+   +---+",
      "|       |   |   |   |   |",
      "+---+---+   +   +   +   +",
      "|       |       |   |   |",
      "+   +---+---+---+   +   +",
      "|                       |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["B5", "D2"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|               |       |",
      "+   +---+---+   +   +---+",
      "|           |           |",
      "+   +---+---+   +   +---+",
      "|           |   |       |",
      "+   +   +---+---+   +---+",
      "|   |       |   |       |",
      "+   +---+---+   +   +   +",
      "|               |   |   |",
      "+---+   +   +---+---+   +",
      "|       |       |       |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["D4", "F1"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|           |           |",
      "+   +   +   +---+   +   +",
      "|   |   |           |   |",
      "+   +   +   +---+---+   +",
      "|   |   |   |       |   |",
      "+   +   +   +   +   +---+",
      "|   |   |   |   |       |",
      "+   +   +---+   +---+   +",
      "|   |           |       |",
      "+   +---+---+---+   +   +",
      "|           |       |   |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["A2", "E6"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|   |           |   |   |",
      "+   +---+---+   +   +   +",
      "|   |       |   |   |   |",
      "+   +---+   +   +   +   +",
      "|               |       |",
      "+---+---+---+   +   +---+",
      "|       |   |   |   |   |",
      "+   +   +   +   +   +   +",
      "|   |                   |",
      "+---+   +---+   +---+---+",
      "|       |               |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["C3", "F5"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|                       |",
      "+---+   +---+---+---+---+",
      "|       |       |       |",
      "+   +---+   +   +   +   +",
      "|           |       |   |",
      "+---+---+---+   +---+   +",
      "|           |   |       |",
      "+   +---+---+---+   +   +",
      "|   |               |   |",
      "+   +---+   +---+---+   +",
      "|           |           |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["B5", "E1"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|       |   |   |   |   |",
      "+   +   +   +   +   +   +",
      "|   |           |       |",
      "+---+---+---+   +---+   +",
      "|           |           |",
      "+---+---+   +---+   +---+",
      "|   |   |           |   |",
      "+   +   +---+   +---+   +",
      "|       |               |",
      "+---+   +---+---+   +   +",
      "|                   |   |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["C1", "D6"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|                       |",
      "+   +---+   +---+---+   +",
      "|   |   |           |   |",
      "+   +   +---+---+   +   +",
      "|   |   |           |   |",
      "+   +   +   +---+---+---+",
      "|   |   |               |",
      "+   +   +---+---+---+   +",
      "|           |   |       |",
      "+---+---+   +   +   +   +",
      "|               |   |   |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["D4", "A6"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|               |       |",
      "+---+---+   +---+---+   +",
      "|                       |",
      "+---+   +---+---+---+   +",
      "|       |           |   |",
      "+   +---+---+---+   +   +",
      "|   |                   |",
      "+---+---+---+---+   +   +",
      "|   |   |   |       |   |",
      "+   +   +   +   +   +   +",
      "|               |   |   |",
      "+---+---+---+---+---+---+",
    ],
  },
  {
    rings: ["C3", "E4"],
    ascii: [
      "+---+---+---+---+---+---+",
      "|               |       |",
      "+   +---+---+   +   +   +",
      "|   |       |   |   |   |",
      "+   +---+   +---+   +   +",
      "|           |       |   |",
      "+---+---+   +   +---+   +",
      "|       |       |   |   |",
      "+   +---+---+---+   +   +",
      "|               |       |",
      "+   +---+---+   +   +---+",
      "|           |           |",
      "+---+---+---+---+---+---+",
    ],
  },
];

/** True if a restricted boundary (or the edge of the display) blocks flying `dir` out of `c` on map `m`. */
export function blocked(m: number, c: Cell, dir: Dir): boolean {
  const a = MAPS[m].ascii;
  const [dx, dy] = DELTA[dir];
  const nx = c.x + dx, ny = c.y + dy;
  if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) return true;
  const row = 2 * c.y + 1;
  switch (dir) {
    case "E": return a[row][4 * c.x + 4] === "|";
    case "W": return a[row][4 * c.x] === "|";
    case "S": return a[row + 1][4 * c.x + 2] === "-";
    case "N": return a[row - 1][4 * c.x + 2] === "-";
  }
}

export function openDirs(m: number, c: Cell): Dir[] {
  return DIRS.filter((d) => !blocked(m, c, d));
}

export function step(c: Cell, dir: Dir): Cell {
  const [dx, dy] = DELTA[dir];
  return { x: c.x + dx, y: c.y + dy };
}

/** Shortest route from `a` to `b` as a list of directions (BFS). */
export function route(m: number, a: Cell, b: Cell): Dir[] {
  const key = (c: Cell) => c.y * SIZE + c.x;
  const prev = new Map<number, [number, Dir]>();
  const q: Cell[] = [a];
  const seen = new Set([key(a)]);
  while (q.length) {
    const c = q.shift()!;
    if (sameCell(c, b)) break;
    for (const d of openDirs(m, c)) {
      const n = step(c, d);
      if (seen.has(key(n))) continue;
      seen.add(key(n));
      prev.set(key(n), [key(c), d]);
      q.push(n);
    }
  }
  const out: Dir[] = [];
  let k = key(b);
  if (!seen.has(k)) throw new Error("unreachable");
  while (k !== key(a)) {
    const [p, d] = prev.get(k)!;
    out.unshift(d);
    k = p;
  }
  return out;
}

export interface AirspaceState {
  map: number;
  start: Cell;
  dest: Cell;
}

/** Minimum number of moves between the aircraft and the waypoint. */
export const MIN_ROUTE = 6;

export function generate(rng: Rng): AirspaceState {
  const map = rng.int(0, MAPS.length - 1);
  const rings = MAPS[map].rings.map(parseCell);
  const free: Cell[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!rings.some((r) => r.x === x && r.y === y)) free.push({ x, y });
  for (;;) {
    const start = rng.pick(free);
    const dest = rng.pick(free);
    if (sameCell(start, dest)) continue;
    if (route(map, start, dest).length < MIN_ROUTE) continue;
    return { map, start, dest };
  }
}

/** Returns null if the move is allowed, otherwise the strike reason. */
export function checkMove(s: AirspaceState, pos: Cell, dir: Dir): string | null {
  if (!blocked(s.map, pos, dir)) return null;
  return `Flew ${DIR_NAME[dir]} from ${cellName(pos)} into restricted airspace (map ${s.map + 1})`;
}

/** Identify the map from the two ring positions (any order). Returns -1 if no map matches. */
export function mapForRings(a: string, b: string): number {
  return MAPS.findIndex((m) => (m.rings[0] === a && m.rings[1] === b) || (m.rings[0] === b && m.rings[1] === a));
}

export function describe(s: AirspaceState, pos: Cell = s.start): string {
  const [r1, r2] = MAPS[s.map].rings;
  return `AIRSPACE NAV module: a navigation display with a 6 by 6 grid of dots, columns A to F left to right and rows 1 to 6 top to bottom, and four buttons N, E, S, W. The two VOR rings are at ${r1} and ${r2}. The aircraft is at ${cellName(pos)}. The destination triangle is at ${cellName(s.dest)}.`;
}

export function solutionText(s: AirspaceState, pos: Cell = s.start): string {
  const r = route(s.map, pos, s.dest);
  return `Map ${s.map + 1} (rings ${MAPS[s.map].rings.join(" + ")}). From ${cellName(pos)} to ${cellName(s.dest)}: ${r.join(" ")} (${r.length} moves).`;
}

export function evalCase(rng: Rng, _f: FlightInfo): EvalCase {
  const s = generate(rng);
  const r = route(s.map, s.start, s.dest);
  return {
    prompt: describe(s),
    expected: `Map ${s.map + 1}. Fly ${r.map((d) => DIR_NAME[d]).join(", ")} (${r.length} moves).`,
  };
}

// ---------------------------------------------------------------------------
// Manual text (the manual page embeds exactly this; tests compare them)
// ---------------------------------------------------------------------------

/** ASCII drawing with column letters, row numbers and "O" for the two rings. */
export function manualAscii(m: number): string {
  const rings = MAPS[m].rings.map(parseCell);
  const lines = ["     A   B   C   D   E   F"];
  MAPS[m].ascii.forEach((l, i) => {
    let line = l;
    if (i % 2 === 1) {
      const y = (i - 1) / 2;
      for (const r of rings) if (r.y === y) line = line.slice(0, 4 * r.x + 2) + "O" + line.slice(4 * r.x + 3);
      lines.push(` ${y + 1}  ${line}`);
    } else lines.push(`    ${line}`);
  });
  return lines.join("\n");
}

export function manualCellList(m: number): string {
  const out: string[] = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const c = { x, y };
      const open = openDirs(m, c);
      const shut = DIRS.filter((d) => !open.includes(d));
      out.push(`- ${cellName(c)}: open ${open.join(", ")} | blocked ${shut.length ? shut.join(", ") : "none"}`);
    }
  return out.join("\n");
}
