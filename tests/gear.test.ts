import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/gear/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB7",
  annunciators: [],
  engines: 2,
  ...over,
});

describe("landing gear rules", () => {
  it("rule 1: blue knob + UP placard holds", () => {
    const s: L.GearState = { knob: "blue", placard: "UP", lights: ["red", "red", "off"], strip: "blue" };
    expect(L.decide(s, flight())).toEqual({ action: "hold", rule: 1 });
  });

  it("rule 2: DOWN with 3+ engines slams", () => {
    const s: L.GearState = { knob: "red", placard: "DOWN", lights: ["off", "off", "off"], strip: "blue" };
    expect(L.decide(s, flight({ engines: 3 })).action).toBe("slam");
    expect(L.decide(s, flight({ engines: 2 })).rule).toBe(5);
  });

  it("rule 4 needs a LIT GPU", () => {
    const s: L.GearState = { knob: "white", placard: "HOLD", lights: ["green", "off", "off"], strip: "white" };
    expect(L.decide(s, flight({ annunciators: [{ label: "GPU", lit: true }] })).rule).toBe(4);
    expect(L.decide(s, flight({ annunciators: [{ label: "GPU", lit: false }] })).rule).toBe(9);
  });

  it("rule 8: green nose + vowel slams", () => {
    const s: L.GearState = { knob: "black", placard: "ALTN", lights: ["green", "red", "off"], strip: "red" };
    expect(L.decide(s, flight({ tailNumber: "PH-3KA7" })).rule).toBe(8);
    expect(L.decide(s, flight({ tailNumber: "PH-3KB7" })).rule).toBe(9);
  });

  it("release checks the clock digit", () => {
    const s: L.GearState = { knob: "yellow", placard: "UP", lights: ["off", "red", "green"], strip: "yellow" };
    expect(L.checkRelease(s, flight(), "04:15")).toBeNull();
    expect(L.checkRelease(s, flight(), "04:13")).toMatch(/needed a 5/);
    expect(L.checkSlam(s, flight())).toMatch(/held/);
  });

  it("every generated case resolves to exactly one action", () => {
    const rng = new Rng("gear");
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const f = generateFlight(rng);
      const d = L.decide(L.generate(rng), f);
      expect(["slam", "hold"]).toContain(d.action);
      seen.add(d.rule);
    }
    // All rules are reachable.
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
