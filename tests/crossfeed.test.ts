import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/crossfeed/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB7",
  annunciators: [],
  engines: 2,
  ...over,
});
const APU_LIT = { annunciators: [{ label: "APU" as const, lit: true }] };

describe("fuel crossfeed rules", () => {
  it("the manual tables match logic.ts exactly", () => {
    const md = readFileSync(new URL("../manual/modules/crossfeed.md", import.meta.url), "utf8");
    for (const color of L.PIPE_COLORS) {
      const rows = md.split("\n").filter((l) => new RegExp(`^\\| \\d(st|nd|rd|th) ${color} \\|`).test(l));
      expect(rows).toHaveLength(L.MAX_OCCURRENCE);
      rows.forEach((row, i) => {
        const [occ, feeds] = row.split("|").map((c) => c.trim()).filter(Boolean);
        expect(parseInt(occ)).toBe(i + 1);
        expect(feeds.split(/, | or /)).toEqual(L.CLOSE_TABLE[color][i]);
      });
    }
  });

  it("counts occurrences per colour across pages in tank order", () => {
    const s: L.CrossfeedState = {
      pages: [
        [{ tank: 2, feed: "C", color: "red" }],
        [{ tank: 1, feed: "C", color: "red" }, { tank: 3, feed: "A", color: "red" }],
        [{ tank: 1, feed: "A", color: "blue" }, { tank: 2, feed: "B", color: "black" }],
        [{ tank: 3, feed: "C", color: "blue" }],
      ],
    };
    const f = flight();
    // red #1 to C -> close; red #2 to C -> open (B only); red #3 to A -> close (A or C)
    expect(L.decidePage(s, 0, f).map((v) => [v.occurrence, v.close])).toEqual([[1, true]]);
    expect(L.decidePage(s, 1, f).map((v) => [v.occurrence, v.close])).toEqual([[2, false], [3, true]]);
    // blue #1 to A -> close; black #1 to B -> close
    expect(L.decidePage(s, 2, f).map((v) => v.close)).toEqual([true, true]);
    // blue #2 to C -> close
    expect(L.decidePage(s, 3, f).map((v) => v.close)).toEqual([true]);
  });

  it("a lit APU forces pipes to feed C closed but still counts them", () => {
    const s: L.CrossfeedState = {
      pages: [
        [{ tank: 1, feed: "C", color: "blue" }, { tank: 2, feed: "C", color: "blue" }],
        [{ tank: 1, feed: "B", color: "blue" }],
        [{ tank: 1, feed: "A", color: "red" }],
        [{ tank: 1, feed: "A", color: "black" }],
      ],
    };
    // blue #1 to C: table says open (A or B)
    expect(L.decidePage(s, 0, flight())[0].close).toBe(false);
    expect(L.decidePage(s, 0, flight(APU_LIT))[0]).toMatchObject({ close: true, reason: "apu" });
    // unlit APU does not trigger it
    expect(L.decidePage(s, 0, flight({ annunciators: [{ label: "APU", lit: false }] }))[0].close).toBe(false);
    // page 2: blue #3 to B -> close, regardless of APU (both earlier blues counted)
    expect(L.decidePage(s, 1, flight(APU_LIT))[0]).toMatchObject({ occurrence: 3, close: true, reason: "table" });
  });

  it("checkClose and checkNext produce strikes for the right mistakes", () => {
    const s: L.CrossfeedState = {
      pages: [
        [{ tank: 1, feed: "C", color: "red" }, { tank: 3, feed: "A", color: "blue" }, { tank: 2, feed: "C", color: "black" }].sort((a, b) => a.tank - b.tank) as L.Page,
        [{ tank: 1, feed: "A", color: "red" }],
        [{ tank: 1, feed: "A", color: "red" }],
        [{ tank: 1, feed: "A", color: "red" }],
      ],
    };
    const f = flight();
    // red#1->C close, black#1->C close, blue#1->A close
    expect(L.checkClose(s, 0, 1, f)).toBeNull();
    expect(L.checkNext(s, 0, [1, 2], f)).toMatch(/tank 3/);
    expect(L.checkNext(s, 0, [1, 2, 3], f)).toBeNull();
    // page 2: red #2 to A -> must stay open
    expect(L.checkClose(s, 1, 1, f)).toMatch(/stay open/);
    expect(L.checkNext(s, 1, [], f)).toBeNull();
    expect(() => L.checkClose(s, 1, 2, f)).toThrow();
  });

  it("generation stays within the tables and every rule branch is reachable", () => {
    const rng = new Rng("crossfeed");
    const seenRows = new Set<string>();
    const outcomes = new Set<string>();
    const pipeCounts = new Set<number>();
    for (let i = 0; i < 4000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng);
      expect(s.pages).toHaveLength(L.PAGE_COUNT);
      for (let p = 0; p < L.PAGE_COUNT; p++) {
        const page = s.pages[p];
        pipeCounts.add(page.length);
        expect(page.length).toBeGreaterThanOrEqual(1);
        expect(page.length).toBeLessThanOrEqual(3);
        expect(new Set(page.map((x) => x.tank)).size).toBe(page.length);
        expect(page.map((x) => x.tank)).toEqual([...page.map((x) => x.tank)].sort());
        for (const v of L.decidePage(s, p, f)) {
          expect(v.occurrence).toBeLessThanOrEqual(L.MAX_OCCURRENCE);
          if (v.reason === "table") seenRows.add(`${v.pipe.color}-${v.occurrence}-${v.close}`);
          outcomes.add(`${v.reason}-${v.close}`);
        }
      }
      const ev = L.evalCase(rng, f);
      expect(ev.expected).toMatch(/NEXT PAGE\.$/);
    }
    expect([...pipeCounts].sort()).toEqual([1, 2, 3]);
    expect(outcomes).toEqual(new Set(["table-true", "table-false", "apu-true"]));
    // every table row is reached both with a pipe that closes and (unless it lists all feeds) one that stays open
    for (const color of L.PIPE_COLORS) {
      L.CLOSE_TABLE[color].forEach((feeds, i) => {
        expect(seenRows.has(`${color}-${i + 1}-true`)).toBe(true);
        if (feeds.length < 3) expect(seenRows.has(`${color}-${i + 1}-false`)).toBe(true);
      });
    }
  }, 30000);

  it("pageInstruction reads naturally", () => {
    const s: L.CrossfeedState = {
      pages: [[{ tank: 1, feed: "C", color: "red" }, { tank: 2, feed: "A", color: "red" }], [], [], []],
    };
    expect(L.pageInstruction(s, 0, flight())).toBe("Close the valve on the pipe from tank 1, leave tank 2 open, then press NEXT PAGE.");
  });
});
