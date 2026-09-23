// FUEL CROSSFEED — pure rules (no three.js). Keep in sync with manual/modules/crossfeed.md.
import { Edge, describeFlight, type FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

export const PIPE_COLORS = ["red", "blue", "black"] as const;
export type PipeColor = (typeof PIPE_COLORS)[number];
export const FEEDS = ["A", "B", "C"] as const;
export type Feed = (typeof FEEDS)[number];
export type Tank = 1 | 2 | 3;

export interface Pipe {
  tank: Tank;
  feed: Feed;
  color: PipeColor;
}

/** One schematic page: 1-3 pipes, at most one per tank, sorted by tank number. */
export type Page = Pipe[];

export interface CrossfeedState {
  pages: Page[];
}

export const PAGE_COUNT = 4;
/** Rows in each occurrence table. Generation never exceeds this per colour. */
export const MAX_OCCURRENCE = 8;

/** CLOSE_TABLE[color][n-1] = feeds for which the n-th pipe of that colour must be closed. */
export const CLOSE_TABLE: Record<PipeColor, Feed[][]> = {
  red: [["C"], ["B"], ["A", "C"], ["A"], ["B", "C"], ["A", "B", "C"], ["B"], ["A", "B"]],
  blue: [["A", "B"], ["C"], ["B"], ["A", "C"], ["A"], ["C"], ["B", "C"], ["A", "B", "C"]],
  black: [["A", "B", "C"], ["B"], ["A"], ["B", "C"], ["C"], ["A", "B"], ["A"], ["A", "C"]],
};

export function generate(rng: Rng): CrossfeedState {
  for (;;) {
    const pages: Page[] = [];
    for (let p = 0; p < PAGE_COUNT; p++) {
      const n = rng.weighted([[1, 2], [2, 4], [3, 4]] as const);
      const tanks = (rng.sample([1, 2, 3] as const, n) as Tank[]).sort((a, b) => a - b);
      pages.push(tanks.map((tank) => ({ tank, feed: rng.pick(FEEDS), color: rng.pick(PIPE_COLORS) })));
    }
    const counts = countColors(pages.flat());
    if (PIPE_COLORS.every((c) => counts[c] <= MAX_OCCURRENCE)) return { pages };
  }
}

function countColors(pipes: Pipe[]): Record<PipeColor, number> {
  const c: Record<PipeColor, number> = { red: 0, blue: 0, black: 0 };
  for (const p of pipes) c[p.color]++;
  return c;
}

export interface PipeVerdict {
  pipe: Pipe;
  /** 1-based occurrence of this colour counted over all pages so far. */
  occurrence: number;
  close: boolean;
  /** Why: "apu" = lit APU override, "table" = occurrence table. */
  reason: "apu" | "table";
}

/** Decide every pipe on page `pageIndex` (0-based). */
export function decidePage(s: CrossfeedState, pageIndex: number, f: FlightInfo): PipeVerdict[] {
  const before = countColors(s.pages.slice(0, pageIndex).flat());
  const apu = Edge.litAnnunciator(f, "APU");
  return s.pages[pageIndex].map((pipe) => {
    const occurrence = ++before[pipe.color];
    if (apu && pipe.feed === "C") return { pipe, occurrence, close: true, reason: "apu" as const };
    const close = CLOSE_TABLE[pipe.color][occurrence - 1].includes(pipe.feed);
    return { pipe, occurrence, close, reason: "table" as const };
  });
}

export function shouldClose(s: CrossfeedState, pageIndex: number, tank: Tank, f: FlightInfo): boolean {
  const v = decidePage(s, pageIndex, f).find((x) => x.pipe.tank === tank);
  if (!v) throw new Error(`No pipe from tank ${tank} on page ${pageIndex + 1}`);
  return v.close;
}

/** Closing the valve on the pipe from `tank`. Returns null if allowed, otherwise the strike reason. */
export function checkClose(s: CrossfeedState, pageIndex: number, tank: Tank, f: FlightInfo): string | null {
  if (shouldClose(s, pageIndex, tank, f)) return null;
  const p = s.pages[pageIndex].find((x) => x.tank === tank)!;
  return `Page ${pageIndex + 1}: closed the ${p.color} pipe from tank ${tank} to feed ${p.feed}, which had to stay open`;
}

/** Pressing NEXT PAGE with the given tanks' valves closed. Returns null if allowed, otherwise the strike reason. */
export function checkNext(s: CrossfeedState, pageIndex: number, closed: Tank[], f: FlightInfo): string | null {
  const missing = decidePage(s, pageIndex, f).filter((v) => v.close && !closed.includes(v.pipe.tank));
  if (!missing.length) return null;
  const list = missing.map((v) => `${v.pipe.color} pipe from tank ${v.pipe.tank} to ${v.pipe.feed}`).join(", ");
  return `Page ${pageIndex + 1}: pressed NEXT PAGE with ${list} still open`;
}

export function describePipe(p: Pipe): string {
  return `a ${p.color} pipe from tank ${p.tank} to feed ${p.feed}`;
}

export function describePage(s: CrossfeedState, pageIndex: number): string {
  return s.pages[pageIndex].map(describePipe).join("; ");
}

export function describe(s: CrossfeedState, pageIndex = 0): string {
  const history = s.pages.slice(0, pageIndex).map((_, i) => `page ${i + 1} had ${describePage(s, i)}`);
  return `FUEL CROSSFEED module, page ${pageIndex + 1} of ${PAGE_COUNT}. `
    + (history.length ? `Earlier pages: ${history.join("; ")}. ` : "")
    + `This page shows ${describePage(s, pageIndex)}.`;
}

export function pageInstruction(s: CrossfeedState, pageIndex: number, f: FlightInfo): string {
  const v = decidePage(s, pageIndex, f);
  const close = v.filter((x) => x.close).map((x) => `tank ${x.pipe.tank}`);
  const open = v.filter((x) => !x.close).map((x) => `tank ${x.pipe.tank}`);
  const parts: string[] = [];
  if (close.length) parts.push(`Close the valve${close.length > 1 ? "s" : ""} on the pipe${close.length > 1 ? "s" : ""} from ${close.join(" and ")}`);
  if (open.length) parts.push(`${close.length ? "leave" : "Leave"} ${open.join(" and ")} open`);
  return `${parts.join(", ")}, then press NEXT PAGE.`;
}

export function solutionText(s: CrossfeedState, f: FlightInfo, pageIndex = 0): string {
  const lines: string[] = [];
  if (Edge.litAnnunciator(f, "APU")) lines.push("Lit APU: every pipe to feed C closes.");
  s.pages.forEach((_, i) => {
    const v = decidePage(s, i, f)
      .map((x) => `${x.pipe.tank}→${x.pipe.feed} ${x.pipe.color}#${x.occurrence} ${x.close ? "CLOSE" : "open"}`)
      .join(" · ");
    lines.push(`${i === pageIndex ? "▶" : " "} P${i + 1}: ${v}`);
  });
  return lines.join("\n");
}

export function evalCase(rng: Rng, f: FlightInfo): EvalCase {
  const s = generate(rng);
  const page = rng.int(0, PAGE_COUNT - 1);
  return {
    prompt: `${describe(s, page)} Aircraft: ${describeFlight(f)}`,
    expected: pageInstruction(s, page, f),
  };
}
