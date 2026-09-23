import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/autopilot/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB7",
  annunciators: [],
  engines: 2,
  ...over,
});
const VOWEL = { tailNumber: "PH-3KA7" };
const NO_VOWEL = { tailNumber: "PH-3KB7" };

describe("autopilot modes rules", () => {
  it("every table column is a permutation of the four buttons", () => {
    for (const side of ["vowel", "noVowel"] as const) {
      for (const col of L.TABLE[side]) {
        expect(Object.values(col).sort()).toEqual([...L.BUTTONS].sort());
      }
    }
  });

  it("the manual tables match logic.ts exactly", () => {
    const md = readFileSync(new URL("../manual/modules/autopilot.md", import.meta.url), "utf8");
    const sections = md.split(/\*\*Tail number (contains|does not contain) a vowel:\*\*/);
    // sections: [pre, "contains", body, "does not contain", body]
    const parse = (body: string) => {
      const rows = body.split("\n").filter((l) => /^\| (HDG|ALT|NAV|APP) \(/.test(l));
      expect(rows).toHaveLength(4);
      const cols: Record<string, string>[] = [{}, {}, {}];
      for (const row of rows) {
        const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
        const flashed = cells[0].split(" ")[0];
        const colour = cells[0].match(/\((\w+)\)/)![1];
        expect(colour).toBe(L.BUTTON_COLOR[flashed as L.ApButton]);
        cells.slice(1).forEach((c, i) => (cols[i][flashed] = c.replace("press ", "")));
      }
      return cols;
    };
    expect(sections[1]).toBe("contains");
    expect(parse(sections[2])).toEqual(L.TABLE.vowel);
    expect(sections[3]).toBe("does not contain");
    expect(parse(sections[4])).toEqual(L.TABLE.noVowel);
  });

  it("uses the vowel and strike count at press time", () => {
    expect(L.mapped("HDG", flight(VOWEL), 0)).toBe("ALT");
    expect(L.mapped("HDG", flight(VOWEL), 1)).toBe("NAV");
    expect(L.mapped("HDG", flight(VOWEL), 2)).toBe("APP");
    expect(L.mapped("HDG", flight(NO_VOWEL), 0)).toBe("APP");
    expect(L.mapped("HDG", flight(NO_VOWEL), 1)).toBe("ALT");
    expect(L.mapped("HDG", flight(NO_VOWEL), 2)).toBe("HDG");
  });

  it("a lit YAW annunciator counts as one extra strike (capped at 2)", () => {
    const yaw = { annunciators: [{ label: "YAW" as const, lit: true }] };
    expect(L.column(flight({ ...NO_VOWEL, ...yaw }), 0).col).toBe(1);
    expect(L.column(flight({ ...NO_VOWEL, ...yaw }), 1).col).toBe(2);
    expect(L.column(flight({ ...NO_VOWEL, ...yaw }), 2).col).toBe(2);
    expect(L.column(flight({ ...NO_VOWEL, annunciators: [{ label: "YAW", lit: false }] }), 0).col).toBe(0);
  });

  it("checkPress validates each press of a stage against the flashed sequence", () => {
    const s: L.AutopilotState = { layout: ["APP", "HDG", "NAV", "ALT"], stages: 3, sequence: ["NAV", "ALT", "APP"] };
    const f = flight(NO_VOWEL);
    expect(L.expectedPresses(s, 2, f, 0)).toEqual(["HDG", "ALT"]);
    expect(L.checkPress(s, 2, 0, "HDG", f, 0)).toBeNull();
    expect(L.checkPress(s, 2, 1, "ALT", f, 0)).toBeNull();
    expect(L.checkPress(s, 2, 1, "NAV", f, 0)).toMatch(/needed ALT/);
    // after a strike the same flashes map differently
    expect(L.expectedPresses(s, 3, f, 1)).toEqual(["APP", "NAV", "HDG"]);
  });

  it("generation covers 3-5 stages, every column and every mapping", () => {
    const rng = new Rng("autopilot");
    const stages = new Set<number>();
    const cols = new Set<string>();
    const pairs = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng);
      expect(s.sequence).toHaveLength(s.stages);
      expect([...s.layout].sort()).toEqual([...L.BUTTONS].sort());
      stages.add(s.stages);
      const strikes = rng.int(0, 2);
      const c = L.column(f, strikes);
      cols.add(`${c.vowel}-${c.col}`);
      for (const b of s.sequence) pairs.add(`${c.vowel}-${c.col}-${b}`);
      const ev = L.evalCase(rng, f);
      expect(ev.expected).toMatch(/^Press (HDG|ALT|NAV|APP)/);
    }
    expect([...stages].sort()).toEqual([3, 4, 5]);
    expect(cols.size).toBe(6);
    expect(pairs.size).toBe(24);
  }, 30000);
});
