import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/vor/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3BC2", // no vowel, even last digit
  annunciators: [],
  engines: 2,
  portPlates: [["USB"]],
  ...over,
});

const state = (over: Partial<L.VorState> = {}): L.VorState => ({ ident: "KRN", lamp: "white", flag: "TO", start: 10800, ...over });

const manual = readFileSync(new URL("../manual/modules/vor.md", import.meta.url), "utf8");

describe("VOR manual matches logic", () => {
  it("station table is identical", () => {
    const rows = [...manual.matchAll(/^\| ([A-Z]{3}) \| ([^|]+) \| (\d+\.\d\d) \| (\d+\.\d\d) \| (\d+\.\d\d) \|$/gm)];
    expect(rows.length).toBe(L.STATIONS.length);
    rows.forEach((r, i) => {
      const s = L.STATIONS[i];
      expect(r[1]).toBe(s.ident);
      expect(r[2].trim()).toBe(s.name);
      expect([r[3], r[4], r[5]]).toEqual(s.freqs.map(L.fmtFreq));
    });
  });

  it("morse table is identical", () => {
    const cells = [...manual.matchAll(/\| ([A-Z]) \| ([·– ]+) /g)];
    expect(cells.length).toBe(26);
    for (const c of cells) {
      const code = c[2].trim().split(" ").map((x) => (x === "·" ? "." : "-")).join("");
      expect(code).toBe(L.MORSE[c[1]]);
    }
  });

  it("station data is sane", () => {
    const idents = new Set(L.STATIONS.map((s) => s.ident));
    expect(idents.size).toBe(16);
    const all = L.STATIONS.flatMap((s) => s.freqs);
    expect(new Set(all).size).toBe(all.length); // every frequency unique
    for (const fq of all) {
      expect(fq % 5).toBe(0);
      // corrections (+0.10 / -0.05) must stay in range
      expect(fq - 5).toBeGreaterThanOrEqual(L.FREQ_MIN);
      expect(fq + 10).toBeLessThanOrEqual(L.FREQ_MAX);
    }
    // With letter gaps, every ident's Morse is unique.
    const withGaps = new Set(L.STATIONS.map((s) => L.spokenMorse(s.ident)));
    expect(withGaps.size).toBe(16);
  });
});

describe("VOR rules", () => {
  it("rule 1: OFF flag + vowel → STANDBY, beats blue lamp", () => {
    const s = state({ flag: "OFF", lamp: "blue" });
    expect(L.chooseColumn(s, flight({ tailNumber: "PH-3AC2" }))).toEqual({ column: "STANDBY", rule: 1 });
    expect(L.chooseColumn(s, flight())).toEqual({ column: "ALTERNATE", rule: 2 });
  });

  it("rule 3: FROM + 3 engines", () => {
    const s = state({ flag: "FROM" });
    expect(L.chooseColumn(s, flight({ engines: 3 })).rule).toBe(3);
    expect(L.chooseColumn(s, flight({ engines: 2 })).rule).toBe(7);
  });

  it("rule 4: shared letter with the tail number", () => {
    const s = state({ ident: "KRN" });
    expect(L.chooseColumn(s, flight({ tailNumber: "ZK-3BC2" })).rule).toBe(4); // K
    expect(L.chooseColumn(s, flight({ tailNumber: "LN-3BC2" })).rule).toBe(4); // N
    expect(L.chooseColumn(s, flight({ tailNumber: "PH-3BC2" })).rule).toBe(7); // white lamp, no shared letter
  });

  it("rules 5-7", () => {
    expect(L.chooseColumn(state({ lamp: "green", flag: "TO" }), flight()).rule).toBe(5);
    expect(L.chooseColumn(state({ lamp: "green", flag: "FROM" }), flight()).rule).toBe(7);
    expect(L.chooseColumn(state({ lamp: "amber" }), flight({ portPlates: [["USB"], []] })).rule).toBe(6);
    expect(L.chooseColumn(state({ lamp: "amber" }), flight()).rule).toBe(7);
  });

  it("corrections: lit ELT +0.10, odd tail -0.05", () => {
    const s = state({ ident: "KRN", lamp: "white", flag: "TO" }); // PRIMARY 114.25
    expect(L.targetFrequency(s, flight())).toBe(11425);
    expect(L.targetFrequency(s, flight({ annunciators: [{ label: "ELT", lit: true }] }))).toBe(11435);
    expect(L.targetFrequency(s, flight({ annunciators: [{ label: "ELT", lit: false }] }))).toBe(11425);
    expect(L.targetFrequency(s, flight({ tailNumber: "PH-3BC7" }))).toBe(11420);
    expect(L.targetFrequency(s, flight({ tailNumber: "PH-3BC7", annunciators: [{ label: "ELT", lit: true }] }))).toBe(11430);
    expect(L.checkSet(s, flight(), 11425)).toBeNull();
    expect(L.checkSet(s, flight(), 11420)).toMatch(/needed 114.25/);
  });

  it("knobs wrap without carry", () => {
    expect(L.stepOuter(11795, 1)).toBe(10895);
    expect(L.stepOuter(10805, -1)).toBe(11705);
    expect(L.stepInner(11295, 1)).toBe(11200);
    expect(L.stepInner(11200, -1)).toBe(11295);
    expect(L.fmtFreq(10805)).toBe("108.05");
  });

  it("the morse schedule is well formed", () => {
    const sched = L.morseSchedule("TEA");
    expect(sched.filter((x) => x.on).map((x) => x.units)).toEqual([3, 1, 1, 3]);
    expect(sched[sched.length - 1]).toEqual({ on: false, units: L.REPEAT_GAP_UNITS });
  });

  it("all rules and corrections are reachable from random generation; start never equals target", () => {
    const rng = new Rng("vor");
    const rules = new Set<number>();
    const corr = new Set<string>();
    const idents = new Set<string>();
    for (let i = 0; i < 20000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      const t = L.targetFrequency(s, f);
      expect(s.start).not.toBe(t);
      expect(t).toBeGreaterThanOrEqual(L.FREQ_MIN);
      expect(t).toBeLessThanOrEqual(L.FREQ_MAX);
      rules.add(L.chooseColumn(s, f).rule);
      const c = L.corrections(f);
      corr.add(`${c.elt}/${c.odd}`);
      idents.add(s.ident);
    }
    expect([...rules].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(corr.size).toBe(4);
    expect(idents.size).toBe(16);
  });

  it("evalCase produces a prompt with morse and an expected frequency", () => {
    const rng = new Rng("vor-eval");
    const f = generateFlight(rng);
    const c = L.evalCase(rng, f);
    expect(c.prompt).toMatch(/dash|dot/);
    expect(c.expected).toMatch(/^Tune 1\d\d\.\d\d MHz/);
  });
});
