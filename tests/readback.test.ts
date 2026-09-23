import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/readback/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  tailNumber: "PH-3KB8",
  annunciators: [],
  engines: 2,
  portPlates: [],
  ...over,
});

const stage = (display: L.DisplayWord, keys: L.KeyWord[]): L.ReadbackStage => ({ display, keys });

const MANUAL = readFileSync(new URL("../manual/modules/readback.md", import.meta.url), "utf8");
const NAME_TO_POS = Object.fromEntries(Object.entries(L.POSITION_NAMES).map(([k, v]) => [v, k])) as Record<string, L.Position>;

describe("datalink readback rules", () => {
  it("step 1 reads the tabled position, step 2 presses the first listed word on the keys", () => {
    // NINER → bottom right = LEFT. LEFT list: WEIGHT, STANDBY, CLEAR, ... → CLEAR is on the keys, WEIGHT/STANDBY are not.
    const s = stage("NINER", ["WAIT", "CLEAR", "HOLD", "WHAT", "RIGHT", "LEFT"]);
    const d = L.decide(s, flight(), 1);
    expect(d.readPos).toBe("BR");
    expect(d.readWord).toBe("LEFT");
    expect(d.press).toBe("CLEAR");
    expect(d.pressIndex).toBe(1);
    expect(L.checkPress(s, flight(), 1, 1)).toBeNull();
    expect(L.checkPress(s, flight(), 1, 5)).toMatch(/needed "CLEAR"/);
  });

  it("ACARS port reverses the lists", () => {
    const s = stage("NINER", ["WAIT", "CLEAR", "HOLD", "WHAT", "RIGHT", "LEFT"]);
    // LEFT list reversed: READ BACK, HOLD, ... → HOLD
    const d = L.decide(s, flight({ portPlates: [["USB"], ["ACARS", "PITOT"]] }), 1);
    expect(d.reversed).toBe(true);
    expect(d.press).toBe("HOLD");
    expect(L.decide(s, flight({ portPlates: [["USB", "SATCOM"]] }), 1).press).toBe("CLEAR");
  });

  it("the key that was read can itself be the answer", () => {
    // SAY AGAIN is last in its own list: reversed, it is always the answer.
    const s = stage("KNOW", ["SAY AGAIN", "LEFT", "UNABLE", "WAIT", "READY", "HOLD"]);
    expect(L.decide(s, flight({ portPlates: [["ACARS"]] }), 2).press).toBe("SAY AGAIN");
    expect(L.decide(s, flight(), 2).press).toBe("LEFT");
  });

  it("exceptions use aircraft facts and the message number", () => {
    const f = flight();
    expect(L.readPosition("ROGER", f, 1).pos).toBe("ML");
    expect(L.readPosition("ROGER", flight({ engines: 3 }), 1).pos).toBe("TR");
    expect(L.readPosition("COPY", f, 2).pos).toBe("TR");
    expect(L.readPosition("COPY", f, 3).pos).toBe("BL");
    const lit2 = flight({ annunciators: [{ label: "APU", lit: true }, { label: "BAT", lit: true }, { label: "GEN", lit: false }] });
    const lit1 = flight({ annunciators: [{ label: "APU", lit: true }, { label: "BAT", lit: false }] });
    expect(L.readPosition("NEGATIVE", lit2, 1).pos).toBe("TL");
    expect(L.readPosition("NEGATIVE", lit1, 1).pos).toBe("BR");
    expect(L.readPosition("FOUR", flight({ engines: 4 }), 1).pos).toBe("BR");
    expect(L.readPosition("FOUR", flight({ engines: 3 }), 1).pos).toBe("ML");
    expect(L.readPosition("", flight({ tailNumber: "PH-3KB7" }), 1).pos).toBe("TL");
    expect(L.readPosition("", flight({ tailNumber: "PH-3KB8" }), 1).pos).toBe("MR");
  });

  it("generated stages are valid and all branches are reachable", () => {
    const rng = new Rng("readback");
    const displays = new Set<string>();
    const exceptionsHit = new Set<string>();
    const exceptionsMissed = new Set<string>();
    const pressed = new Set<number>();
    const pressedWords = new Set<string>();
    const readWords = new Set<string>();
    const reversed = new Set<boolean>();
    let bad = 0;
    for (let i = 0; i < 8000; i++) {
      const f = generateFlight(rng);
      const st = rng.int(1, 3);
      const s = L.rollStage(rng);
      if (new Set(s.keys).size !== 6) bad++;
      const d = L.decide(s, f, st);
      if (!s.keys.includes(d.press)) bad++;
      if (L.checkPress(s, f, st, d.pressIndex) !== null) bad++;
      displays.add(s.display);
      const ex = L.STEP1[s.display].except;
      if (ex) (d.exception ? exceptionsHit : exceptionsMissed).add(ex.when);
      pressed.add(d.pressIndex);
      pressedWords.add(d.press);
      readWords.add(d.readWord);
      reversed.add(d.reversed);
    }
    expect(bad).toBe(0);
    expect(displays.size).toBe(L.DISPLAY_WORDS.length);
    expect(exceptionsHit.size).toBe(5);
    expect(exceptionsMissed.size).toBe(5);
    expect(pressed.size).toBe(6);
    expect(pressedWords.size).toBe(L.KEY_WORDS.length);
    expect(readWords.size).toBe(L.KEY_WORDS.length);
    expect(reversed).toEqual(new Set([true, false]));
  });

  it("every priority list is a permutation of all key words", () => {
    for (const w of L.KEY_WORDS) {
      expect([...L.STEP2[w]].sort()).toEqual([...L.KEY_WORDS].sort());
    }
  });

  it("describe / evalCase mention everything the rules need", () => {
    const rng = new Rng(7);
    const f = flight({ portPlates: [["ACARS"]] });
    const c = L.evalCase(rng, f);
    expect(c.prompt).toMatch(/message [123] of 3/);
    expect(c.prompt).toMatch(/ACARS/);
    expect(c.expected).toMatch(/^Press the key labelled "/);
    expect(L.describe(stage("", ["WAIT", "CLEAR", "HOLD", "WHAT", "RIGHT", "LEFT"]), 1)).toMatch(/completely empty/);
  });
});

describe("readback manual matches logic.ts", () => {
  it("step 1 table", () => {
    const rows = MANUAL.split("\n").filter((l) => /^\| (`|\*\(nothing)/.test(l));
    expect(rows.length).toBe(L.DISPLAY_WORDS.length);
    const seen = new Set<string>();
    for (const row of rows) {
      const [, word, pos, exc] = row.split("|").map((c) => c.trim());
      const display = (word.startsWith("*(nothing") ? "" : word.match(/`([^`]+)`/)![1]) as L.DisplayWord;
      seen.add(display);
      const rule = L.STEP1[display];
      expect(rule, `row for ${display}`).toBeDefined();
      expect(NAME_TO_POS[pos]).toBe(rule.pos);
      if (!rule.except) expect(exc).toBe("none");
      else {
        const m = exc.match(/^If (.+): (.+)$/)!;
        expect(m[1]).toBe(L.EXCEPTION_TEXT[rule.except.when]);
        expect(NAME_TO_POS[m[2]]).toBe(rule.except.pos);
      }
    }
    expect(seen.size).toBe(L.DISPLAY_WORDS.length);
  });

  it("step 2 lists", () => {
    const lines = MANUAL.split("\n").filter((l) => /^- \*\*[A-Z ]+\*\* → /.test(l));
    expect(lines.length).toBe(L.KEY_WORDS.length);
    for (const l of lines) {
      const m = l.match(/^- \*\*([A-Z ]+)\*\* → (.+)$/)!;
      expect(m[2].split(", ")).toEqual([...L.STEP2[m[1] as L.KeyWord]]);
    }
  });

  it("word inventories", () => {
    for (const w of L.KEY_WORDS) expect(MANUAL).toContain(w);
    for (const w of L.DISPLAY_WORDS) if (w) expect(MANUAL).toContain(w);
    expect(MANUAL).toMatch(/ACARS/);
  });
});
