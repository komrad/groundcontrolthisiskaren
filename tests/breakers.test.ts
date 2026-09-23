import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/breakers/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB7",
  annunciators: [],
  engines: 2,
  portPlates: [],
  ...over,
});

const br = (over: Partial<L.Breaker> = {}): L.Breaker => ({
  label: "RADAR", collar: "white", led: false, tripped: false, ...over,
});

describe("circuit breaker rules", () => {
  it("digit detection ignores spelled-out numbers", () => {
    expect(L.hasDigit("TEA FOR TWO")).toBe(false);
    expect(L.hasDigit("CATERING 4U")).toBe(true);
    expect(L.hasDigit("HYD A")).toBe(false);
    for (const l of L.DIGIT_LABELS) expect(L.hasDigit(l)).toBe(true);
    for (const l of L.PLAIN_LABELS) expect(L.hasDigit(l)).toBe(false);
  });

  it("labels are unique and never use the digit 0", () => {
    expect(new Set(L.ALL_LABELS).size).toBe(L.ALL_LABELS.length);
    for (const l of L.ALL_LABELS) expect(l).not.toMatch(/0/);
  });

  it("table columns: LED and digit", () => {
    expect(L.code(br({ collar: "white" }))).toBe("I");
    expect(L.code(br({ collar: "white", label: "NAV 2" }))).toBe("E");
    expect(L.code(br({ collar: "white", led: true }))).toBe("T");
    expect(L.code(br({ collar: "white", led: true, label: "NAV 2" }))).toBe("N");
    expect(L.code(br({ collar: "black", led: true, label: "TEA FOR TWO" }))).toBe("K");
  });

  it("every letter is used in the table", () => {
    const used = new Set(Object.values(L.TABLE).flat());
    expect([...used].sort()).toEqual([...L.CODES].sort());
  });

  it("letters resolve with trip flag and edgework", () => {
    const f = flight();
    expect(L.mustBePulled(br({ collar: "red" }), f)).toBe(true); // P
    expect(L.mustBePulled(br({ collar: "white" }), f)).toBe(false); // I
    // T: opposite of how found
    expect(L.mustBePulled(br({ collar: "blue", tripped: false }), f)).toBe(true);
    expect(L.mustBePulled(br({ collar: "blue", tripped: true }), f)).toBe(false);
    // K: as found
    expect(L.mustBePulled(br({ collar: "yellow", tripped: true }), f)).toBe(true);
    expect(L.mustBePulled(br({ collar: "yellow", tripped: false }), f)).toBe(false);
    // E: tail last digit even
    const e = br({ collar: "white", label: "NAV 2" });
    expect(L.mustBePulled(e, flight({ tailNumber: "PH-3KB8" }))).toBe(true);
    expect(L.mustBePulled(e, flight({ tailNumber: "PH-3KB7" }))).toBe(false);
    expect(L.mustBePulled(e, flight({ tailNumber: "PH-3KB0" }))).toBe(true); // zero is even
    // N: 3+ engines
    const n = br({ collar: "blue", label: "NAV 2" });
    expect(L.mustBePulled(n, flight({ engines: 3 }))).toBe(true);
    expect(L.mustBePulled(n, flight({ engines: 4 }))).toBe(true);
    expect(L.mustBePulled(n, flight({ engines: 2 }))).toBe(false);
    // A: ARINC port anywhere
    const a = br({ collar: "black" });
    expect(L.mustBePulled(a, flight({ portPlates: [[], ["USB", "ARINC"]] }))).toBe(true);
    expect(L.mustBePulled(a, flight({ portPlates: [["USB"]] }))).toBe(false);
  });

  it("commit check names wrong breakers", () => {
    const f = flight();
    const s: L.BreakerState = {
      slots: [br({ collar: "red", label: "RADAR" }), null, br({ collar: "white", label: "GALLEY", tripped: true }), null, null, null, null, null],
    };
    // RADAR must be PULLED (P), GALLEY must be IN (I)
    expect(L.checkCommit(s, f, [true, false, false, false, false, false, false, false])).toBeNull();
    expect(L.checkCommit(s, f, L.initialPositions(s))).toMatch(/2 breakers wrong/);
    expect(L.checkCommit(s, f, [true, false, true, false, false, false, false, false])).toMatch(/GALLEY pulled \(should be in\)/);
    // blank caps are ignored even if their "position" is weird
    expect(L.checkCommit(s, f, [true, true, false, true, true, true, true, true])).toBeNull();
  });

  it("generated panels: 6-8 breakers, unique labels, 2+ moves needed, never already solved", () => {
    const rng = new Rng("breakers-gen");
    for (let i = 0; i < 1500; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      const bs = s.slots.filter(Boolean) as L.Breaker[];
      expect(s.slots).toHaveLength(8);
      expect(bs.length).toBeGreaterThanOrEqual(6);
      expect(bs.length).toBeLessThanOrEqual(8);
      expect(new Set(bs.map((b) => b.label)).size).toBe(bs.length);
      expect(L.changesNeeded(s, f)).toBeGreaterThanOrEqual(2);
      expect(L.checkCommit(s, f, L.initialPositions(s))).not.toBeNull();
      expect(L.checkCommit(s, f, L.solution(s, f).map(Boolean))).toBeNull();
    }
  });

  it("all 20 table cells and every letter with both outcomes are reachable", () => {
    const rng = new Rng("breakers-reach");
    const cells = new Set<string>();
    const outcomes = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      for (const b of s.slots) {
        if (!b) continue;
        cells.add(`${b.collar}:${L.column(b)}`);
        outcomes.add(`${L.code(b)}:${L.mustBePulled(b, f)}`);
      }
    }
    expect(cells.size).toBe(20);
    const expected = ["P:true", "I:false", ...["T", "K", "E", "N", "A"].flatMap((c) => [`${c}:true`, `${c}:false`])];
    expect([...outcomes].sort()).toEqual(expected.sort());
  });

  it("eval case and texts are well formed", () => {
    const rng = new Rng("breakers-eval");
    const f = generateFlight(rng);
    const c = L.evalCase(rng, f);
    expect(c.prompt).toMatch(/CIRCUIT BREAKERS/);
    expect(c.prompt).toMatch(/Tail number/);
    expect(c.expected).toMatch(/BUS TIE/);
  });
});
