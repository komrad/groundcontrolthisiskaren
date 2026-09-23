import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight, type FlightInfo } from "../src/core/flight";
import * as L from "../src/modules/fmc/logic";

const flight = (over: Partial<FlightInfo> = {}): FlightInfo => ({
  ...generateFlight(new Rng(1)),
  portPlates: [["USB", "PITOT"]],
  ...over,
});

const manual = readFileSync(new URL("../manual/modules/fmc.md", import.meta.url), "utf8");

function manualList(name: string): string[] {
  const section = manual.split(`### ${name}`)[1].split(/\n#|\nWhen/)[0];
  return [...section.matchAll(/\b[A-Z]{5}\b/g)].map((m) => m[0]);
}

/** Brute force every combination the pilot could spell. */
function allSpellable(columns: string[][]): string[] {
  const out: string[] = [];
  const rec = (i: number, acc: string) => {
    if (i === columns.length) return void out.push(acc);
    for (const ch of columns[i]) rec(i + 1, acc + ch);
  };
  rec(0, "");
  return out;
}

describe("FMC manual matches logic", () => {
  it("database lists are identical and disjoint", () => {
    expect(manualList("DATABASE A")).toEqual([...L.DATABASE_A]);
    expect(manualList("DATABASE B")).toEqual([...L.DATABASE_B]);
    const all = [...L.DATABASE_A, ...L.DATABASE_B];
    expect(new Set(all).size).toBe(all.length);
    for (const w of all) expect(w).toMatch(/^[A-Z]{5}$/);
    expect([...L.DATABASE_A]).toEqual([...L.DATABASE_A].sort());
    expect([...L.DATABASE_B]).toEqual([...L.DATABASE_B].sort());
  });
});

describe("FMC rules", () => {
  it("database table (section 1)", () => {
    const none = flight({ portPlates: [["USB"], []] });
    const sat = flight({ portPlates: [["USB", "SATCOM"]] });
    const acars = flight({ portPlates: [[], ["ACARS"]] });
    expect(L.activeDatabase("CURRENT", none)).toBe("A");
    expect(L.activeDatabase("CURRENT", sat)).toBe("B");
    expect(L.activeDatabase("CURRENT", acars)).toBe("B");
    expect(L.activeDatabase("EXPIRED", none)).toBe("B");
    expect(L.activeDatabase("EXPIRED", sat)).toBe("A");
    expect(L.activeDatabase("EXPIRED", flight({ portPlates: [] }))).toBe("B");
  });

  it("checkExec accepts only the answer and explains wrong-database entries", () => {
    const f = flight({ portPlates: [] }); // no datalink → A when CURRENT
    const s: L.FmcState = {
      navData: "CURRENT",
      columns: [
        ["K", "B", "X", "Z", "Q", "J"],
        ["A", "R", "X", "Z", "Q", "J"],
        ["R", "E", "X", "Z", "Q", "J"],
        ["E", "A", "X", "Z", "Q", "J"],
        ["N", "K", "X", "Z", "Q", "J"],
      ],
      start: [0, 0, 0, 0, 0],
    };
    expect(L.solve(s, f)).toBe("KAREN");
    expect(L.decoy(s, f)).toBe("BREAK");
    expect(L.checkExec(s, f, "KAREN")).toBeNull();
    expect(L.checkExec(s, f, "BREAK")).toMatch(/wrong database/);
    expect(L.checkExec(s, f, "KAREK")).toMatch(/not a waypoint/);
    // Expired nav data flips the database: now BREAK is right.
    expect(L.solve({ ...s, navData: "EXPIRED" }, f)).toBe("BREAK");
  });

  it("every generated puzzle has exactly one valid answer (brute force) and well-formed columns", () => {
    const rng = new Rng("fmc");
    const answers = new Set<string>();
    const combos = new Set<string>();
    let decoys = 0;
    for (let i = 0; i < 1500; i++) {
      const f = generateFlight(rng);
      const s = L.generate(rng, f);
      expect(s.columns.length).toBe(5);
      for (const c of s.columns) {
        expect(c.length).toBe(6);
        expect(new Set(c).size).toBe(6);
      }
      const db = L.activeDatabase(s.navData, f);
      const valid = new Set<string>(L.words(db));
      const spellable = allSpellable(s.columns);
      const hits = spellable.filter((w) => valid.has(w));
      expect(hits).toEqual([L.solve(s, f)]);
      // At most one decoy from the other database.
      const other = new Set<string>(L.words(db === "A" ? "B" : "A"));
      const otherHits = spellable.filter((w) => other.has(w));
      expect(otherHits.length).toBeLessThanOrEqual(1);
      if (otherHits.length) decoys++;
      // Initial display is never the answer.
      expect(s.start.map((k, j) => s.columns[j][k]).join("")).not.toBe(hits[0]);
      answers.add(hits[0]);
      combos.add(`${f.portPlates.some((p) => p.includes("SATCOM") || p.includes("ACARS"))}/${s.navData}`);
    }
    // All four database-table rows occur, every waypoint can be the answer, and most puzzles carry a decoy.
    expect(combos.size).toBe(4);
    expect(answers.size).toBe(L.DATABASE_A.length + L.DATABASE_B.length);
    expect(decoys).toBeGreaterThan(700);
  });

  it("evalCase", () => {
    const rng = new Rng("fmc-eval");
    const f = generateFlight(rng);
    const c = L.evalCase(rng, f);
    expect(c.prompt).toMatch(/NAV DATA (CURRENT|EXPIRED)/);
    expect(c.expected).toMatch(/^Spell [A-Z]{5} and press EXEC/);
  });
});
