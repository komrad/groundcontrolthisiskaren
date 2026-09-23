// CABIN PRESSURE — pure rules (no three.js). Keep in sync with manual/modules/cabinpress.md.
//
// A needy module in the spirit of KTANE's capacitor: while active, the cabin altitude needle creeps up
// from the top of the green band towards the red band. Holding the OUTFLOW VALVE switch vents the cabin
// and pushes the needle back down. When the needle is back at the top of the green band the module goes
// quiet (the CABIN ALT light goes out). If the needle reaches the red band, that is a strike.
import type { FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

/** Seconds from "just activated" (needle at the top of green) to "needle in the red" if nobody vents. */
export const DURATION = 45;
/** Seconds of countdown regained per second of venting (on top of the normal countdown drain). */
export const VENT_GAIN = 5;

/** Gauge scale, in thousands of feet. */
export const SCALE_MAX = 16;
/** Green band: 0 up to GREEN_TOP. Amber: GREEN_TOP to RED_BOTTOM. Red: RED_BOTTOM to SCALE_MAX. */
export const GREEN_TOP = 8;
export const RED_BOTTOM = 14;
/** Where the needle rests while the module is quiet. */
export const REST_ALT = 6;

export type Zone = "green" | "amber" | "red";

/** Cabin altitude (thousands of feet) shown for a given needy countdown. */
export function altitudeFor(timeLeft: number, duration = DURATION): number {
  const f = Math.max(0, Math.min(1, timeLeft / duration));
  return RED_BOTTOM - (RED_BOTTOM - GREEN_TOP) * f;
}

export function zoneOf(alt: number): Zone {
  if (alt >= RED_BOTTOM) return "red";
  if (alt > GREEN_TOP) return "amber";
  return "green";
}

/**
 * One frame of venting while the switch is held. The game has already subtracted `dt` from the
 * countdown this frame; venting adds back (1 + VENT_GAIN) * dt, so the net gain is VENT_GAIN per second.
 * Returns the new countdown and whether the cabin is fully vented (back at the top of the green band).
 */
export function vent(timeLeft: number, dt: number, duration = DURATION): { timeLeft: number; done: boolean } {
  const t = Math.min(duration, timeLeft + (1 + VENT_GAIN) * dt);
  return { timeLeft: t, done: t >= duration };
}

/** Seconds of holding needed to bring the needle from `timeLeft` back to the green band. */
export function ventSecondsNeeded(timeLeft: number, duration = DURATION): number {
  return Math.max(0, (duration - timeLeft) / VENT_GAIN);
}

// ---------------------------------------------------------------------------
// Describe / evaluate
// ---------------------------------------------------------------------------

export interface PressState {
  active: boolean;
  /** Cabin altitude in thousands of feet (needle position). */
  alt: number;
}

export function generate(rng: Rng): PressState {
  const active = rng.bool(0.75);
  if (!active) return { active, alt: REST_ALT };
  // Needle somewhere between the top of green and just short of red, rounded to 250 ft.
  const alt = Math.round((GREEN_TOP + 0.25 + rng.next() * (RED_BOTTOM - GREEN_TOP - 0.5)) * 4) / 4;
  return { active, alt };
}

export type PressAction = "vent" | "none";

export function decide(s: PressState): PressAction {
  return s.active ? "vent" : "none";
}

function fmt(alt: number): string {
  return `${Math.round(alt * 1000).toLocaleString("en-US")} ft`;
}

export function describe(s: PressState): string {
  if (!s.active) {
    return `CABIN PRESSURE module. The CABIN ALT light is off, the needle sits still in the green band at about ${fmt(s.alt)}, and there is no countdown.`;
  }
  return `CABIN PRESSURE module. The red CABIN ALT light is flashing and the needle is climbing: it is at about ${fmt(s.alt)}, in the ${zoneOf(s.alt)} band. There's a red countdown in the corner.`;
}

export function solutionText(s: PressState, _f?: FlightInfo): string {
  if (!s.active) return "Quiet. Nothing to do (the needle rests in the green).";
  return `Lift the red guard, then HOLD the OUTFLOW VALVE switch up until the needle is back in the green band (CABIN ALT light goes out). About ${ventSecondsNeeded(
    DURATION * ((RED_BOTTOM - s.alt) / (RED_BOTTOM - GREEN_TOP)),
  ).toFixed(1)} s of holding.`;
}

export function evalCase(rng: Rng, _f: FlightInfo): EvalCase {
  const s = generate(rng);
  return {
    prompt: describe(s),
    expected:
      decide(s) === "vent"
        ? "Lift the guard and hold the OUTFLOW VALVE switch up until the needle is back in the green band and the CABIN ALT light goes out."
        : "Nothing to do: leave the module alone until the CABIN ALT light flashes.",
  };
}
