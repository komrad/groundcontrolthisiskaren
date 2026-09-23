import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/cabincall/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB8",
  annunciators: [],
  engines: 2,
  portPlates: [],
  passengers: 100,
  ...over,
});
const idx = (k: string) => L.REQUESTS.findIndex((r) => r.keyword === k);
const call = (k: string, row = 12, letter: L.SeatLetter = "C"): L.CallState => ({ request: idx(k), row, letter });

describe("cabin call rules", () => {
  it("has about 20 requests with unique keywords that appear once, in capitals, in the text", () => {
    expect(L.REQUESTS.length).toBe(20);
    const keys = new Set(L.REQUESTS.map((r) => r.keyword));
    expect(keys.size).toBe(L.REQUESTS.length);
    for (const r of L.REQUESTS) {
      expect(r.text.split(r.keyword).length - 1).toBe(1);
      // No other all-caps word of 2+ letters that could be mistaken for the keyword.
      const caps = r.text.match(/\b[A-Z][A-Z-]+\b/g) ?? [];
      expect(caps).toEqual([r.keyword]);
    }
  });

  it("edgework rules", () => {
    expect(L.correctAnswer(call("MANAGER"), flight({ annunciators: [{ label: "PAX", lit: true }] }), 0)).toBe("STANDBY");
    expect(L.correctAnswer(call("MANAGER"), flight({ annunciators: [{ label: "PAX", lit: false }] }), 0)).toBe("NO");
    expect(L.correctAnswer(call("PEACOCK"), flight({ passengers: 150 }), 0)).toBe("YES");
    expect(L.correctAnswer(call("PEACOCK"), flight({ passengers: 151 }), 0)).toBe("NO");
    expect(L.correctAnswer(call("DUTY-FREE"), flight({ engines: 3 }), 0)).toBe("YES");
    expect(L.correctAnswer(call("DUTY-FREE"), flight({ engines: 2 }), 0)).toBe("STANDBY");
    expect(L.correctAnswer(call("WIFI"), flight({ portPlates: [["USB", "SATCOM"]] }), 0)).toBe("NO");
    expect(L.correctAnswer(call("WIFI"), flight(), 0)).toBe("YES");
    expect(L.correctAnswer(call("VIDEO"), flight({ portPlates: [[], ["HEADSET"]] }), 0)).toBe("YES");
    expect(L.correctAnswer(call("VIDEO"), flight(), 0)).toBe("NO");
    expect(L.correctAnswer(call("UPGRADE"), flight({ tailNumber: "PH-3KA8" }), 0)).toBe("YES");
    expect(L.correctAnswer(call("UPGRADE"), flight(), 0)).toBe("NO");
    expect(L.correctAnswer(call("BIRTHDAY"), flight({ tailNumber: "PH-3KB7" }), 0)).toBe("YES");
    expect(L.correctAnswer(call("BIRTHDAY"), flight(), 0)).toBe("NO");
    expect(L.correctAnswer(call("CHOIR"), flight({ engines: 4 }), 0)).toBe("YES");
    expect(L.correctAnswer(call("CHOIR"), flight({ engines: 3 }), 0)).toBe("NO");
    expect(L.correctAnswer(call("SNAKE"), flight({ annunciators: [{ label: "CRG", lit: true }] }), 0)).toBe("STANDBY");
    expect(L.correctAnswer(call("OXYGEN"), flight({ annunciators: [{ label: "OXY", lit: true }] }), 0)).toBe("NO");
    expect(L.correctAnswer(call("OXYGEN"), flight({ annunciators: [{ label: "OXY", lit: false }] }), 0)).toBe("YES");
  });

  it("strike and seat rules", () => {
    expect(L.correctAnswer(call("COFFEE"), flight(), 0)).toBe("YES");
    expect(L.correctAnswer(call("COFFEE"), flight(), 1)).toBe("NO");
    expect(L.correctAnswer(call("DIE"), flight(), 0)).toBe("NO");
    expect(L.correctAnswer(call("DIE"), flight(), 2)).toBe("STANDBY");
    expect(L.correctAnswer(call("WINE"), flight(), 1)).toBe("NO");
    expect(L.correctAnswer(call("WINE"), flight(), 2)).toBe("YES");
    expect(L.correctAnswer(call("ARMREST", 14), flight(), 0)).toBe("YES");
    expect(L.correctAnswer(call("ARMREST", 23), flight(), 0)).toBe("STANDBY");
    expect(L.correctAnswer(call("RECLINE", 5, "F"), flight(), 0)).toBe("YES");
    expect(L.correctAnswer(call("RECLINE", 5, "A"), flight(), 0)).toBe("YES");
    expect(L.correctAnswer(call("RECLINE", 5, "D"), flight(), 0)).toBe("NO");
    for (const k of ["SMOKE", "FISH"]) expect(L.correctAnswer(call(k), flight(), 1)).toBe("YES");
    for (const k of ["PILOT", "PARACHUTE"]) expect(L.correctAnswer(call(k), flight(), 1)).toBe("NO");
    expect(L.correctAnswer(call("ETA"), flight(), 0)).toBe("STANDBY");
  });

  it("check returns null for the right answer and a reason otherwise", () => {
    const f = flight();
    expect(L.check(call("PILOT"), f, 0, "NO")).toBeNull();
    expect(L.check(call("PILOT"), f, 0, "YES")).toMatch(/PILOT.*needed NO/);
  });

  it("generate never repeats the previous request and covers all requests, rows and letters", () => {
    const rng = new Rng("cabincall");
    let prev: L.CallState | undefined;
    const reqs = new Set<number>(), rows = new Set<number>(), letters = new Set<string>();
    const answers = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const s = L.generate(rng, prev);
      if (prev) expect(s.request).not.toBe(prev.request);
      expect(s.row).toBeGreaterThanOrEqual(L.MIN_ROW);
      expect(s.row).toBeLessThanOrEqual(L.MAX_ROW);
      reqs.add(s.request);
      rows.add(s.row);
      letters.add(s.letter);
      answers.add(L.correctAnswer(s, generateFlight(rng), rng.int(0, 2)));
      prev = s;
    }
    expect(reqs.size).toBe(L.REQUESTS.length);
    expect(rows.size).toBe(L.MAX_ROW - L.MIN_ROW + 1);
    expect(letters.size).toBe(6);
    expect([...answers].sort()).toEqual(["NO", "STANDBY", "YES"]);
  });

  it("the manual table matches logic.ts exactly", () => {
    const md = readFileSync("manual/modules/cabincall.md", "utf8");
    expect(md.startsWith("# CABIN CALL\n")).toBe(true);
    const rows = md.split("\n").filter((l) => /^\| \*\*[A-Z-]+\*\* \|/.test(l));
    expect(rows.length).toBe(L.REQUESTS.length);
    for (const r of L.REQUESTS) {
      const line = rows.find((l) => l.startsWith(`| **${r.keyword}** |`));
      expect(line, r.keyword).toBeDefined();
      const [, , text, rule] = line!.split("|").map((c) => c.trim());
      expect(text.replace(/\*\*/g, "")).toBe(r.text);
      expect(rule).toBe(r.rule);
    }
  });

  it("evalCase produces a prompt with the request and a one-button answer", () => {
    const rng = new Rng("cc-eval");
    for (let i = 0; i < 50; i++) {
      const c = L.evalCase(rng, generateFlight(rng));
      expect(c.prompt).toMatch(/SEAT \d+[A-F]/);
      expect(c.expected).toMatch(/^Press (YES|NO|STANDBY)\.$/);
    }
  });
});
