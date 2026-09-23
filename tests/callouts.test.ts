import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/callouts/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB8",
  annunciators: [],
  engines: 2,
  portPlates: [],
  ...over,
});

const st = (display: number, labels: number[]): L.CalloutStage => ({ display, labels });

/** Plays a sequence of stages with correct presses and returns the history. */
function play(stages: L.CalloutStage[], f: FlightInfo): L.Press[] {
  const h: L.Press[] = [];
  stages.forEach((s, i) => {
    const t = L.decide(i, s, h, f);
    h.push({ position: t.position, label: s.labels[t.position - 1], display: s.display });
  });
  return h;
}

describe("radio altimeter rules", () => {
  it("stage 2500", () => {
    const labels = [3, 1, 4, 2];
    expect(L.decide(0, st(1, labels), [], flight()).position).toBe(2);
    expect(L.decide(0, st(2, labels), [], flight({ engines: 2 })).position).toBe(4);
    expect(L.decide(0, st(2, labels), [], flight({ engines: 3 })).position).toBe(1);
    expect(L.decide(0, st(3, labels), [], flight()).position).toBe(3);
    expect(L.decide(0, st(4, labels), [], flight()).position).toBe(2); // labelled 1
  });

  it("stage 1000 uses stage 2500 and the tail digit", () => {
    const f = flight();
    const h = play([st(3, [2, 4, 1, 3])], f); // pressed pos 3, label 1
    expect(L.decide(1, st(1, [4, 3, 2, 1]), h, f).position).toBe(1); // labelled 4
    expect(L.decide(1, st(2, [4, 3, 2, 1]), h, f).position).toBe(3); // same position
    expect(L.decide(1, st(3, [4, 3, 2, 1]), h, f).position).toBe(1);
    expect(L.decide(1, st(4, [4, 3, 2, 1]), h, flight({ tailNumber: "PH-3KB7" })).position).toBe(4); // label 1
    expect(L.decide(1, st(4, [4, 3, 2, 1]), h, f).position).toBe(2);
  });

  it("stage 500 uses labels and the engine count", () => {
    const f = flight({ engines: 3 });
    const h = play([st(1, [1, 2, 3, 4]), st(1, [2, 3, 4, 1])], f); // 2500: pos2 lbl2; 1000: lbl4 pos3
    expect(h.map((p) => p.label)).toEqual([2, 4]);
    const labels = [4, 2, 1, 3];
    expect(L.decide(2, st(1, labels), h, f).position).toBe(1); // label 4
    expect(L.decide(2, st(2, labels), h, f).position).toBe(2); // label 2
    expect(L.decide(2, st(3, labels), h, f).position).toBe(4); // label 3 = engines
    expect(L.decide(2, st(3, labels), h, flight({ engines: 4 })).position).toBe(1);
    expect(L.decide(2, st(4, labels), h, f).position).toBe(4);
  });

  it("stage 100 uses positions and the data port count", () => {
    const f = flight();
    const h = play([st(3, [1, 2, 3, 4]), st(3, [1, 2, 3, 4]), st(1, [4, 1, 2, 3])], f); // pos 3, 1 (label 1), then label 1 → pos 2
    expect(h.map((p) => p.position)).toEqual([3, 1, 2]);
    const labels = [1, 2, 3, 4];
    expect(L.decide(3, st(1, labels), h, f).position).toBe(3);
    expect(L.decide(3, st(2, labels), h, f).position).toBe(1);
    expect(L.decide(3, st(3, labels), h, f).position).toBe(1);
    expect(L.decide(3, st(4, labels), h, flight({ portPlates: [["USB", "ACARS"], [], ["PITOT"]] })).position).toBe(4);
    expect(L.decide(3, st(4, labels), h, flight({ portPlates: [["USB", "ACARS"], []] })).position).toBe(2);
  });

  it("stage 50 remembers the first display", () => {
    const f = flight();
    const h = play([st(2, [1, 2, 3, 4]), st(3, [4, 3, 2, 1]), st(4, [1, 2, 3, 4]), st(2, [2, 3, 4, 1])], f);
    // 2500 d2, 2 engines → pos 4 label 4; 1000 d3 → pos1 label 4; 500 d4 → pos 4 label 4; 100 d2 → pos1 label 2
    expect(h.map((p) => [p.position, p.label])).toEqual([[4, 4], [1, 4], [4, 4], [1, 2]]);
    const labels = [3, 1, 2, 4];
    expect(L.decide(4, st(1, labels), h, f).position).toBe(4); // label 4
    expect(L.decide(4, st(3, labels), h, f).position).toBe(3); // label 2
    expect(L.decide(4, st(4, labels), h, f).position).toBe(3); // label = display at 2500 = 2
  });

  it("wrong presses are reported", () => {
    expect(L.checkPress(0, st(3, [1, 2, 3, 4]), [], flight(), 3)).toBeNull();
    expect(L.checkPress(0, st(3, [1, 2, 3, 4]), [], flight(), 1)).toMatch(/needed position 3/);
  });

  it("random full runs always resolve and every rule branch is reachable", () => {
    const rng = new Rng("callouts");
    const rules = new Set<string>();
    const positions = new Set<number>();
    let bad = 0;
    for (let i = 0; i < 5000; i++) {
      const f = generateFlight(rng);
      const h: L.Press[] = [];
      for (let k = 0; k < L.STAGES; k++) {
        const s = L.rollStage(rng);
        if ([...s.labels].sort().join() !== "1,2,3,4") bad++;
        const t = L.decide(k, s, h, f);
        if (!(t.position >= 1 && t.position <= 4)) bad++;
        if (L.checkPress(k, s, h, f, t.position) !== null) bad++;
        rules.add(t.rule);
        positions.add(t.position);
        h.push({ position: t.position, label: s.labels[t.position - 1], display: s.display });
      }
    }
    expect(bad).toBe(0);
    expect([...rules].sort()).toEqual([
      "100-1", "100-2", "100-3", "100-4a", "100-4b",
      "1000-1", "1000-2", "1000-3", "1000-4a", "1000-4b",
      "2500-1", "2500-2a", "2500-2b", "2500-3", "2500-4",
      "50-1", "50-2", "50-3", "50-4",
      "500-1", "500-2", "500-3", "500-4",
    ]);
    expect(positions.size).toBe(4);
  });

  it("evalCase describes history and current stage", () => {
    const rng = new Rng(3);
    for (let i = 0; i < 50; i++) {
      const c = L.evalCase(rng, generateFlight(rng));
      expect(c.prompt).toMatch(/tape marker is at (2500|1000|500|100|50)/);
      expect(c.expected).toMatch(/^Press the button in position [1-4]/);
    }
  });
});

describe("radio altimeter manual", () => {
  it("has a section with four display rules for every stage", async () => {
    const { readFileSync } = await import("node:fs");
    const md = readFileSync(new URL("../manual/modules/callouts.md", import.meta.url), "utf8");
    const sections = md.split(/^## /m).slice(1);
    expect(sections.map((s) => s.split("\n")[0].trim())).toEqual(L.ALTITUDES.map((a) => `Stage ${a}`));
    for (const s of sections) {
      for (let d = 1; d <= 4; d++) expect(s).toContain(`- Display **${d}**:`);
    }
  });
});
