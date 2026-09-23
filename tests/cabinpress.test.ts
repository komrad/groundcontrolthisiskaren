import { describe, expect, it } from "vitest";
import { Rng } from "../src/core/rng";
import { generateFlight } from "../src/core/flight";
import * as L from "../src/modules/cabinpress/logic";

describe("cabin pressure rules", () => {
  it("needle starts at the top of green and reaches red when the countdown ends", () => {
    expect(L.altitudeFor(L.DURATION)).toBe(L.GREEN_TOP);
    expect(L.altitudeFor(0)).toBe(L.RED_BOTTOM);
    expect(L.zoneOf(L.altitudeFor(L.DURATION))).toBe("green");
    expect(L.zoneOf(L.altitudeFor(L.DURATION / 2))).toBe("amber");
    expect(L.zoneOf(L.altitudeFor(0))).toBe("red");
  });

  it("the needle climbs monotonically as the countdown drains", () => {
    let prev = -Infinity;
    for (let t = L.DURATION; t >= 0; t -= 0.5) {
      const a = L.altitudeFor(t);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
  });

  it("the manual's numbers match the logic (45 s, ~5 s per second, ~9 s from red)", () => {
    expect(L.DURATION).toBe(45);
    expect(L.VENT_GAIN).toBe(5);
    expect(L.ventSecondsNeeded(0)).toBeCloseTo(9, 5);
    expect([L.GREEN_TOP, L.RED_BOTTOM, L.SCALE_MAX]).toEqual([8, 14, 16]);
    expect(L.zoneOf(L.REST_ALT)).toBe("green");
  });

  it("venting (with the game draining dt each frame) refills the countdown at VENT_GAIN per second and finishes", () => {
    let t = 10;
    let done = false;
    let secs = 0;
    const dt = 1 / 60;
    while (!done && secs < 30) {
      t -= dt; // the game's own drain
      const r = L.vent(t, dt);
      t = r.timeLeft;
      done = r.done;
      secs += dt;
    }
    expect(done).toBe(true);
    expect(t).toBe(L.DURATION);
    expect(secs).toBeCloseTo(L.ventSecondsNeeded(10), 1);
  });

  it("vent never overshoots the duration", () => {
    expect(L.vent(44.9, 1).timeLeft).toBe(L.DURATION);
    expect(L.vent(20, 0.1).done).toBe(false);
  });

  it("decide and evalCase cover both states", () => {
    const rng = new Rng("cabinpress");
    const f = generateFlight(rng);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = L.generate(rng);
      if (s.active) {
        expect(s.alt).toBeGreaterThan(L.GREEN_TOP);
        expect(s.alt).toBeLessThan(L.RED_BOTTOM);
      }
      seen.add(L.decide(s));
      const c = L.evalCase(rng, f);
      expect(c.prompt).toMatch(/CABIN PRESSURE/);
      expect(c.expected.length).toBeGreaterThan(10);
    }
    expect([...seen].sort()).toEqual(["none", "vent"]);
  });
});
