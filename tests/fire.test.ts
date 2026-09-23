import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/fire/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-6KB8", // no vowel, last digit even, contains no 1-4
  annunciators: [],
  engines: 2,
  portPlates: [],
  ...over,
});

const eng = (over: Partial<L.Engine> = {}): L.Engine => ({ fire: "off", ovht: false, low1: false, low2: false, ...over });

describe("engine fire rules", () => {
  it("step 1: steady fires always, flashing needs OVHT or a vowel", () => {
    const f = flight();
    const s: L.FireState = { engines: [eng({ fire: "steady" }), eng({ fire: "flashing" }), eng({ fire: "flashing", ovht: true })] };
    expect(L.step1(s, f, 0)).toEqual({ discharge: true, rule: 1 });
    expect(L.step1(s, f, 1)).toEqual({ discharge: false, rule: 2 });
    expect(L.step1(s, f, 2)).toEqual({ discharge: true, rule: 2 });
    expect(L.step1(s, flight({ tailNumber: "PH-6KA8" }), 1).discharge).toBe(true);
  });

  it("step 1 rule 3: OVHT-only spreads from a neighbour with a real fire (not from another OVHT-only)", () => {
    const f = flight({ engines: 4 });
    const s: L.FireState = { engines: [eng({ ovht: true }), eng({ fire: "steady" }), eng({ ovht: true }), eng({ ovht: true })] };
    expect(L.step1(s, f, 0)).toEqual({ discharge: true, rule: 3 });
    expect(L.step1(s, f, 2)).toEqual({ discharge: true, rule: 3 });
    expect(L.step1(s, f, 3)).toEqual({ discharge: false, rule: 3 }); // neighbour ENG 3 is only OVHT
    // A flashing neighbour that is a false alarm does not spread
    const s2: L.FireState = { engines: [eng({ ovht: true }), eng({ fire: "flashing" })] };
    expect(L.step1(s2, f, 0).discharge).toBe(false);
    expect(L.step1(s2, flight({ tailNumber: "EC-6KB8" }), 0).discharge).toBe(true);
    expect(L.step1({ engines: [eng(), eng({ fire: "steady" })] }, f, 0)).toEqual({ discharge: false, rule: 4 });
  });

  it("step 2: bottle rules in order", () => {
    const f = flight();
    const one = (e: L.Engine, i = 0, ff = f) => {
      const engines = [eng(), eng(), eng(), eng()];
      engines[i] = e;
      return L.step2({ engines }, ff, i);
    };
    expect(one(eng({ low1: true, ovht: true }))).toEqual({ bottle: 2, rule: 1 });
    expect(one(eng({ low2: true, ovht: true }))).toEqual({ bottle: 1, rule: 2 });
    expect(one(eng({ ovht: true, fire: "steady" }), 0, flight({ tailNumber: "PH-1KB8" }))).toEqual({ bottle: 2, rule: 3 });
    expect(one(eng({ fire: "flashing" }), 2, flight({ tailNumber: "PH-6K38" }))).toEqual({ bottle: 1, rule: 4 });
    expect(one(eng({ fire: "flashing" }), 2)).toEqual({ bottle: 2, rule: 5 });
    const lit2 = flight({ annunciators: [{ label: "APU", lit: true }, { label: "GEN", lit: true }, { label: "BAT", lit: false }] });
    expect(one(eng({ fire: "steady" }), 1, lit2)).toEqual({ bottle: 2, rule: 6 });
    const lit1 = flight({ annunciators: [{ label: "APU", lit: true }, { label: "GEN", lit: false }] });
    expect(one(eng({ fire: "steady" }), 1, lit1)).toEqual({ bottle: 1, rule: 7 });
  });

  it("step 3: groups first, then engine number (reversed when the tail's last digit is odd)", () => {
    const s: L.FireState = {
      engines: [eng({ fire: "flashing", ovht: true }), eng({ ovht: true }), eng({ fire: "steady" }), eng({ fire: "steady" })],
    };
    expect(L.order(s, flight({ engines: 4 }))).toEqual([2, 3, 0, 1]);
    expect(L.order(s, flight({ engines: 4, tailNumber: "PH-6KB7" }))).toEqual([3, 2, 0, 1]);
  });

  it("pull and twist checks", () => {
    const f = flight({ engines: 3 });
    const s: L.FireState = { engines: [eng({ fire: "steady", low1: true }), eng(), eng({ fire: "steady" })] };
    // plan: ENG 1 bottle 2, ENG 3 bottle 1 (rule 7)
    expect(L.plan(s, f)).toEqual([{ engine: 0, bottle: 2 }, { engine: 2, bottle: 1 }]);
    expect(L.checkPull(s, f, 1, 0)).toMatch(/did not need/);
    expect(L.checkPull(s, f, 2, 0)).toMatch(/out of order/);
    expect(L.checkPull(s, f, 0, 0)).toBeNull();
    expect(L.checkTwist(s, f, 0, 1)).toMatch(/empty bottle/);
    expect(L.checkTwist(s, f, 0, 2)).toBeNull();
    expect(L.checkPull(s, f, 2, 1)).toBeNull();
    expect(L.checkTwist(s, f, 2, 2)).toMatch(/needed bottle 1/);
    expect(L.checkTwist(s, f, 2, 1)).toBeNull();
  });

  it("generated fires: handle count = engines, 1-3 discharges, never both bottles low", () => {
    const rng = new Rng("fire-gen");
    for (let i = 0; i < 2000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      expect(s.engines).toHaveLength(f.engines);
      const p = L.plan(s, f);
      expect(p.length).toBeGreaterThanOrEqual(1);
      expect(p.length).toBeLessThanOrEqual(3);
      for (const e of s.engines) expect(e.low1 && e.low2).toBe(false);
      // The plan never asks for an empty bottle and always passes its own checks.
      p.forEach((st, k) => {
        expect(L.checkPull(s, f, st.engine, k)).toBeNull();
        expect(L.checkTwist(s, f, st.engine, st.bottle)).toBeNull();
        expect(L.checkTwist(s, f, st.engine, st.bottle === 1 ? 2 : 1)).not.toBeNull();
      });
    }
  });

  it("every rule outcome is reachable in generated play", () => {
    const rng = new Rng("fire-reach");
    const s1 = new Set<string>();
    const s2 = new Set<number>();
    const orders = new Set<boolean>();
    const counts = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      counts.add(L.plan(s, f).length);
      s.engines.forEach((_, k) => {
        const a = L.step1(s, f, k);
        s1.add(`${a.rule}:${a.discharge}`);
        if (a.discharge) s2.add(L.step2(s, f, k).rule);
      });
      if (L.order(s, f).length > 1) orders.add(L.descendingWithinGroups(f));
    }
    expect([...s1].sort()).toEqual(["1:true", "2:false", "2:true", "3:false", "3:true", "4:false"]);
    expect([...s2].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect([...orders].sort()).toEqual([false, true]);
    expect([...counts].sort()).toEqual([1, 2, 3]);
  });

  it("eval text", () => {
    const f = flight({ engines: 3 });
    const s: L.FireState = { engines: [eng({ fire: "steady", low1: true }), eng(), eng({ fire: "steady" })] };
    expect(L.expectedText(s, f)).toBe("Pull ENG 1 and twist RIGHT (bottle 2), then pull ENG 3 and twist LEFT (bottle 1). Leave ENG 2 alone.");
    const c = L.evalCase(new Rng("x"), generateFlight(new Rng("y")));
    expect(c.prompt).toMatch(/ENGINE FIRE/);
  });
});
