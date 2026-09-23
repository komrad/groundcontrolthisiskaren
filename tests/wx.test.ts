import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight } from "../src/core/flight";
import * as L from "../src/modules/wx/logic";

const manual = readFileSync(new URL("../manual/modules/wx.md", import.meta.url), "utf8");

const st = (syms: L.SymbolId[], colors: L.KeyColor[] = ["green", "green", "green", "green"]): L.WxState => ({
  keys: syms.map((symbol, i) => ({ symbol, color: colors[i] })) as L.WxState["keys"],
});

describe("WX manual matches logic", () => {
  it("symbol table is identical (names and descriptions)", () => {
    const rows = [...manual.matchAll(/^\| ([A-Z][A-Z ]+) \| (.+) \|$/gm)];
    expect(rows.length).toBe(L.SYMBOL_IDS.length);
    rows.forEach((r, i) => {
      const s = L.SYMBOLS[L.SYMBOL_IDS[i]];
      expect(r[1]).toBe(s.name);
      expect(r[2].replace(/\*\*/g, "")).toBe(s.look);
    });
  });

  it("columns are identical", () => {
    const blocks = [...manual.matchAll(/\*\*Column (\d)\*\*\n((?:\d\. .+\n)+)/g)];
    expect(blocks.length).toBe(6);
    blocks.forEach((b, i) => {
      expect(Number(b[1])).toBe(i + 1);
      const names = b[2].trim().split("\n").map((l) => l.replace(/^\d\. /, ""));
      expect(names).toEqual(L.COLUMNS[i].map((id) => L.SYMBOLS[id].name));
    });
  });
});

describe("WX table design", () => {
  it("names and descriptions are unique", () => {
    const names = L.SYMBOL_IDS.map((id) => L.SYMBOLS[id].name);
    const looks = L.SYMBOL_IDS.map((id) => L.SYMBOLS[id].look);
    expect(new Set(names).size).toBe(28);
    expect(new Set(looks).size).toBe(28);
  });

  it("6 columns of 7 distinct symbols, every symbol used", () => {
    expect(L.COLUMNS.length).toBe(6);
    for (const c of L.COLUMNS) {
      expect(c.length).toBe(7);
      expect(new Set(c).size).toBe(7);
    }
    expect(new Set(L.COLUMNS.flat()).size).toBe(L.SYMBOL_IDS.length);
  });

  it("any two columns share at most 3 symbols, so every 4-subset of a column is unique", () => {
    for (let a = 0; a < 6; a++)
      for (let b = a + 1; b < 6; b++) {
        expect(L.COLUMNS[a].filter((s) => L.COLUMNS[b].includes(s)).length).toBeLessThanOrEqual(3);
      }
    // exhaustive: all C(7,4) subsets of every column
    for (let c = 0; c < 6; c++) {
      const col = L.COLUMNS[c];
      for (let i = 0; i < 7; i++)
        for (let j = i + 1; j < 7; j++)
          for (let k = j + 1; k < 7; k++)
            for (let l = k + 1; l < 7; l++) expect(L.matchingColumns([col[i], col[j], col[k], col[l]])).toEqual([c]);
    }
  });
});

describe("WX rules", () => {
  it("no magenta: column order top to bottom", () => {
    // column 3: haze(1) funnel(2) tstorm(4) drizzle(7)
    const s = st(["drizzle", "tstorm", "haze", "funnel"]);
    expect(L.solve(s)).toEqual({ column: 2, order: [2, 3, 1, 0], rule: "column" });
  });

  it("exactly one magenta: that key first, then top to bottom", () => {
    const s = st(["drizzle", "tstorm", "haze", "funnel"], ["amber", "magenta", "green", "amber"]);
    expect(L.solve(s)).toEqual({ column: 2, order: [1, 2, 3, 0], rule: "magentaFirst" });
    // magenta key that is already first in the column
    const s2 = st(["drizzle", "tstorm", "haze", "funnel"], ["green", "green", "magenta", "green"]);
    expect(L.solve(s2).order).toEqual([2, 3, 1, 0]);
  });

  it("two or more magenta: bottom to top", () => {
    const s = st(["drizzle", "tstorm", "haze", "funnel"], ["magenta", "magenta", "green", "amber"]);
    expect(L.solve(s)).toEqual({ column: 2, order: [0, 1, 3, 2], rule: "reverse" });
    const all = st(["drizzle", "tstorm", "haze", "funnel"], ["magenta", "magenta", "magenta", "magenta"]);
    expect(L.solve(all).order).toEqual([0, 1, 3, 2]);
  });

  it("shared symbols resolve to the right column", () => {
    // hail, modIcing, snowGrains are in columns 1 and 2; the 4th symbol decides
    expect(L.solve(st(["hail", "modIcing", "snowGrains", "rain"])).column).toBe(0);
    expect(L.solve(st(["hail", "modIcing", "snowGrains", "fog"])).column).toBe(1);
    // relative order differs between the two columns
    expect(L.solve(st(["hail", "modIcing", "snowGrains", "rain"])).order).toEqual([0, 3, 1, 2]);
    expect(L.solve(st(["hail", "modIcing", "snowGrains", "fog"])).order).toEqual([0, 2, 1, 3]);
  });

  it("checkPress walks the order and names the expected key on a mistake", () => {
    const s = st(["drizzle", "tstorm", "haze", "funnel"]);
    expect(L.checkPress(s, [], 2)).toBeNull();
    expect(L.checkPress(s, [2], 3)).toBeNull();
    expect(L.checkPress(s, [2, 3], 0)).toMatch(/top-left key \(DRIZZLE\).*top-right key \(THUNDERSTORM\)/);
    expect(L.checkPress(s, [2, 3, 1], 0)).toBeNull();
  });
});

describe("WX generation", () => {
  it("always exactly one column, all rules and columns reachable, every symbol shows up", () => {
    const rng = new Rng("wx");
    const rules = new Set<string>();
    const cols = new Set<number>();
    const syms = new Set<string>();
    const colors = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const s = L.generate(rng);
      expect(new Set(s.keys.map((k) => k.symbol)).size).toBe(4);
      expect(L.matchingColumns(s.keys.map((k) => k.symbol)).length).toBe(1);
      const sol = L.solve(s);
      expect([...sol.order].sort()).toEqual([0, 1, 2, 3]);
      rules.add(sol.rule);
      cols.add(sol.column);
      s.keys.forEach((k) => { syms.add(k.symbol); colors.add(k.color); });
    }
    expect([...rules].sort()).toEqual(["column", "magentaFirst", "reverse"]);
    expect(cols.size).toBe(6);
    expect(syms.size).toBe(28);
    expect(colors.size).toBe(3);
  });

  it("evalCase describes without names and gives a full order", () => {
    const rng = new Rng(7);
    const c = L.evalCase(rng, generateFlight(rng));
    for (const id of L.SYMBOL_IDS) expect(c.prompt).not.toContain(L.SYMBOLS[id].name + " ");
    expect(c.expected).toMatch(/^Press the keys in this order: (top|bottom)-(left|right)(, (top|bottom)-(left|right)){3}\.$/);
  });
});
