import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight } from "../src/core/flight";
import * as L from "../src/modules/airspace/logic";

const manual = readFileSync(new URL("../manual/modules/airspace.md", import.meta.url), "utf8");
const all = (): L.Cell[] => {
  const out: L.Cell[] = [];
  for (let y = 0; y < L.SIZE; y++) for (let x = 0; x < L.SIZE; x++) out.push({ x, y });
  return out;
};

describe("airspace maps", () => {
  it("ASCII drawings are well-formed and consistent", () => {
    expect(L.MAPS.length).toBe(9);
    for (const m of L.MAPS) {
      expect(m.ascii.length).toBe(13);
      for (const [i, l] of m.ascii.entries()) {
        expect(l.length).toBe(25);
        if (i % 2 === 0) expect(l).toMatch(/^\+((---| {3})\+){6}$/);
        else expect(l).toMatch(/^\|( {3}[| ]){5} {3}\|$/);
      }
      expect(m.ascii[0]).toBe("+---+---+---+---+---+---+");
      expect(m.ascii[12]).toBe("+---+---+---+---+---+---+");
    }
  });

  it("boundaries are symmetric and the edge is always blocked", () => {
    for (let m = 0; m < 9; m++)
      for (const c of all()) {
        for (const d of L.DIRS) {
          const n = L.step(c, d);
          const inside = n.x >= 0 && n.y >= 0 && n.x < 6 && n.y < 6;
          if (!inside) expect(L.blocked(m, c, d)).toBe(true);
          else {
            const back = ({ N: "S", S: "N", E: "W", W: "E" } as const)[d];
            expect(L.blocked(m, n, back)).toBe(L.blocked(m, c, d));
          }
        }
      }
  });

  it("every map is fully connected", () => {
    for (let m = 0; m < 9; m++) {
      const seen = new Set<string>(["A1"]);
      const q: L.Cell[] = [{ x: 0, y: 0 }];
      while (q.length) {
        const c = q.shift()!;
        for (const d of L.openDirs(m, c)) {
          const n = L.step(c, d);
          if (!seen.has(L.cellName(n))) {
            seen.add(L.cellName(n));
            q.push(n);
          }
        }
      }
      expect(seen.size).toBe(36);
    }
  });

  it("ring pairs are unique across maps, and both rings are needed for some maps", () => {
    const pairs = L.MAPS.map((m) => [...m.rings].sort().join("+"));
    expect(new Set(pairs).size).toBe(9);
    for (const m of L.MAPS) {
      expect(m.rings[0]).not.toBe(m.rings[1]);
      for (const r of m.rings) expect(r).toMatch(/^[A-F][1-6]$/);
    }
    L.MAPS.forEach((m, i) => {
      expect(L.mapForRings(m.rings[1], m.rings[0])).toBe(i);
      expect(L.mapForRings(m.rings[0], m.rings[1])).toBe(i);
    });
    const singles = L.MAPS.flatMap((m) => m.rings);
    const shared = singles.filter((r, i) => singles.indexOf(r) !== i);
    expect(shared.length).toBeGreaterThanOrEqual(3);
  });
});

describe("airspace manual matches logic", () => {
  it("identification table", () => {
    const rows = [...manual.matchAll(/^\| Map (\d) \| ([A-F][1-6]) and ([A-F][1-6]) \|$/gm)];
    expect(rows.length).toBe(9);
    rows.forEach((r, i) => {
      expect(Number(r[1])).toBe(i + 1);
      expect([r[2], r[3]]).toEqual(L.MAPS[i].rings);
    });
  });

  it("every map section has the exact drawing and cell list", () => {
    for (let m = 0; m < 9; m++) {
      const [a, b] = L.MAPS[m].rings;
      const section = `## Map ${m + 1}: rings at ${a} and ${b}\n\n\`\`\`\n${L.manualAscii(m)}\n\`\`\`\n\n${L.manualCellList(m)}\n`;
      expect(manual).toContain(section);
    }
  });

  it("the cell lists agree with blocked() (independent parse)", () => {
    const sections = manual.split(/^## Map /m).slice(1);
    expect(sections.length).toBe(9);
    sections.forEach((sec, m) => {
      const lines = [...sec.matchAll(/^- ([A-F][1-6]): open ([NESW, ]+) \| blocked ([NESW, ]+|none)$/gm)];
      expect(lines.length).toBe(36);
      for (const l of lines) {
        const c = L.parseCell(l[1]);
        const open = l[2].split(", ");
        for (const d of L.DIRS) expect(L.blocked(m, c, d)).toBe(!open.includes(d));
        const shut = l[3] === "none" ? [] : l[3].split(", ");
        expect([...open, ...shut].sort()).toEqual([...L.DIRS].sort());
      }
    });
  });

  it("the drawing marks the rings", () => {
    const art = L.manualAscii(0).split("\n");
    // A2 → row line for 2, column A
    expect(art[4]).toBe(" 2  | O |           |       |");
    expect(art[0]).toBe("     A   B   C   D   E   F");
  });
});

describe("airspace rules", () => {
  it("checkMove strikes on boundaries and the edge", () => {
    const s: L.AirspaceState = { map: 0, start: { x: 0, y: 0 }, dest: { x: 5, y: 5 } };
    expect(L.checkMove(s, { x: 0, y: 0 }, "N")).toMatch(/north from A1/);
    expect(L.checkMove(s, { x: 0, y: 0 }, "W")).toMatch(/west from A1/);
    expect(L.checkMove(s, { x: 0, y: 0 }, "E")).toBeNull();
    expect(L.checkMove(s, { x: 0, y: 0 }, "S")).toBeNull();
    // Map 1, B5 is a dead end open only to the west
    expect(L.checkMove(s, L.parseCell("B5"), "E")).toMatch(/restricted/);
    expect(L.checkMove(s, L.parseCell("B5"), "W")).toBeNull();
  });

  it("route follows open directions and reaches the destination", () => {
    for (let m = 0; m < 9; m++)
      for (const a of all())
        for (const b of [{ x: 5, y: 5 }, { x: 0, y: 5 }, { x: 3, y: 2 }]) {
          let p = a;
          for (const d of L.route(m, a, b)) {
            expect(L.blocked(m, p, d)).toBe(false);
            p = L.step(p, d);
          }
          expect(L.sameCell(p, b)).toBe(true);
        }
  });

  it("generation: all maps used, never on a ring, route at least MIN_ROUTE", () => {
    const rng = new Rng("airspace");
    const maps = new Set<number>();
    let longest = 0;
    for (let i = 0; i < 2000; i++) {
      const s = L.generate(rng);
      maps.add(s.map);
      const rings = L.MAPS[s.map].rings;
      expect(rings).not.toContain(L.cellName(s.start));
      expect(rings).not.toContain(L.cellName(s.dest));
      const n = L.route(s.map, s.start, s.dest).length;
      expect(n).toBeGreaterThanOrEqual(L.MIN_ROUTE);
      longest = Math.max(longest, n);
    }
    expect(maps.size).toBe(9);
    expect(longest).toBeGreaterThan(15);
  });

  it("evalCase names the map and the full route", () => {
    const rng = new Rng(3);
    const c = L.evalCase(rng, generateFlight(rng));
    expect(c.prompt).toMatch(/VOR rings are at [A-F][1-6] and [A-F][1-6]/);
    expect(c.expected).toMatch(/^Map \d\. Fly (north|east|south|west)(, (north|east|south|west))+ \(\d+ moves\)\.$/);
  });
});
