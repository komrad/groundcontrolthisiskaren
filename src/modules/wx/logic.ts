// WEATHER RADAR — pure rules (no three.js). Keep in sync with manual/modules/wx.md.
import type { FlightInfo } from "../../core/flight";
import type { Rng } from "../../core/rng";
import type { EvalCase } from "../../core/registry";

/** Every symbol: canonical manual name + the description a pilot can match by voice. */
export const SYMBOLS = {
  rain: { name: "RAIN", look: "Three solid dots in a triangle: one dot on top, two dots underneath." },
  heavyRain: { name: "HEAVY RAIN", look: "Four solid dots in a diamond: top, left, right and bottom." },
  drizzle: { name: "DRIZZLE", look: "Two commas side by side (solid dots with a little tail curling down to the left)." },
  snow: { name: "SNOW", look: "Two six-armed asterisks (little stars) side by side." },
  rainSnow: { name: "RAIN AND SNOW", look: "One solid dot directly above one asterisk." },
  rainShower: { name: "RAIN SHOWER", look: "One solid dot above an outlined triangle pointing down." },
  snowShower: { name: "SNOW SHOWER", look: "One asterisk above an outlined triangle pointing down." },
  hail: { name: "HAIL", look: "A small solid triangle pointing up, above a bigger outlined triangle pointing down." },
  sleet: { name: "SLEET", look: "One outlined triangle pointing up with a solid dot inside it." },
  snowGrains: { name: "SNOW GRAINS", look: "One outlined triangle pointing up, empty inside, nothing else." },
  frzRain: { name: "FREEZING RAIN", look: "One solid dot above a single wavy line (a tilde ~)." },
  fog: { name: "FOG", look: "Three horizontal lines stacked, all the same length, nothing crossing them." },
  mist: { name: "MIST", look: "Two horizontal lines stacked, like an equals sign." },
  frzFog: { name: "FREEZING FOG", look: "Three stacked horizontal lines crossed by one vertical line through their middle." },
  haze: { name: "HAZE", look: "An infinity sign (a figure 8 lying on its side)." },
  smoke: { name: "SMOKE", look: "A vertical line with a wavy line flowing from its top to the right, like a flag on a pole." },
  dustStorm: { name: "DUST STORM", look: "A capital letter S with a horizontal arrow pointing right drawn through its middle." },
  dustDevil: { name: "DUST DEVIL", look: "A spiral curling inward, like a snail shell." },
  tstorm: {
    name: "THUNDERSTORM",
    look: "An upside-down L (vertical line on the left, line across the top) whose right end drops down as a zigzag lightning bolt with an arrowhead.",
  },
  lightning: { name: "LIGHTNING", look: "A single zigzag lightning bolt with an arrowhead at the bottom, and no other lines." },
  tropStorm: {
    name: "TROPICAL STORM",
    look: "A hollow (outlined) circle with two curved arms, one sweeping off the top and one off the bottom, like a spinning hurricane sign.",
  },
  hurricane: {
    name: "HURRICANE",
    look: "A solid (filled) circle with two curved arms, one sweeping off the top and one off the bottom, like a spinning hurricane sign.",
  },
  ash: { name: "VOLCANIC ASH", look: "The outline of a mountain with a flat top, with three dots rising above the top like a plume." },
  modIcing: { name: "MODERATE ICING", look: "A U-shaped cup with ONE vertical line rising through its middle." },
  sevIcing: { name: "SEVERE ICING", look: "A U-shaped cup with TWO vertical lines rising through its middle." },
  sevTurb: { name: "SEVERE TURBULENCE", look: "Two upward-pointing chevrons stacked one above the other (^ above ^)." },
  mtnWave: { name: "MOUNTAIN WAVE", look: "A wavy line (tilde ~) above a solid (filled) triangle pointing up, like a wave over a mountain." },
  funnel: { name: "FUNNEL CLOUD", look: "Two curved brackets back to back, )( , bulging toward each other in the middle." },
} as const;

export type SymbolId = keyof typeof SYMBOLS;
export const SYMBOL_IDS = Object.keys(SYMBOLS) as SymbolId[];

/** The six manual columns, each listed top to bottom. Any two columns share at most three symbols. */
export const COLUMNS: SymbolId[][] = [
  ["hail", "rain", "frzFog", "dustDevil", "hurricane", "modIcing", "snowGrains"],
  ["sleet", "hail", "snowGrains", "lightning", "modIcing", "fog", "ash"],
  ["haze", "funnel", "sleet", "tstorm", "rain", "mtnWave", "drizzle"],
  ["rainShower", "mist", "sevTurb", "funnel", "heavyRain", "tropStorm", "snow"],
  ["frzRain", "snowShower", "tropStorm", "rainSnow", "dustStorm", "smoke", "sevIcing"],
  ["hurricane", "heavyRain", "mtnWave", "snowShower", "frzRain", "sevIcing", "tstorm"],
];

export const KEY_COLORS = ["green", "amber", "magenta"] as const;
export type KeyColor = (typeof KEY_COLORS)[number];

/** Keys in reading order: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right. */
export const KEY_POS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

export interface WxKey {
  symbol: SymbolId;
  color: KeyColor;
}

export interface WxState {
  keys: [WxKey, WxKey, WxKey, WxKey];
}

/** Indices of the columns that contain all four shown symbols. */
export function matchingColumns(symbols: SymbolId[]): number[] {
  const out: number[] = [];
  COLUMNS.forEach((col, i) => {
    if (symbols.every((s) => col.includes(s))) out.push(i);
  });
  return out;
}

export function generate(rng: Rng): WxState {
  for (;;) {
    const col = rng.int(0, COLUMNS.length - 1);
    const symbols = rng.sample(COLUMNS[col], 4);
    if (matchingColumns(symbols).length !== 1) continue; // never happens with the current table (max overlap 3)
    const keys = symbols.map((symbol) => ({
      symbol,
      color: rng.weighted([["green", 45], ["amber", 30], ["magenta", 25]] as const) as KeyColor,
    }));
    return { keys: keys as WxState["keys"] };
  }
}

export type OrderRule = "column" | "magentaFirst" | "reverse";

/** Section 1 + 2 of the manual: the column (0-based) and the key indices in press order. */
export function solve(s: WxState): { column: number; order: number[]; rule: OrderRule } {
  const cols = matchingColumns(s.keys.map((k) => k.symbol));
  if (cols.length !== 1) throw new Error(`WX: ${cols.length} matching columns`);
  const column = cols[0];
  const rank = (i: number) => COLUMNS[column].indexOf(s.keys[i].symbol);
  const byColumn = [0, 1, 2, 3].sort((a, b) => rank(a) - rank(b));
  const magenta = [0, 1, 2, 3].filter((i) => s.keys[i].color === "magenta");
  if (magenta.length === 1) {
    return { column, order: [magenta[0], ...byColumn.filter((i) => i !== magenta[0])], rule: "magentaFirst" };
  }
  if (magenta.length >= 2) return { column, order: byColumn.reverse(), rule: "reverse" };
  return { column, order: byColumn, rule: "column" };
}

/** `pressed` = key indices already accepted, in order. Returns null if `key` is the correct next press. */
export function checkPress(s: WxState, pressed: number[], key: number): string | null {
  const { order } = solve(s);
  const want = order[pressed.length];
  if (key === want) return null;
  return `Pressed the ${KEY_POS[key]} key (${SYMBOLS[s.keys[key].symbol].name}) when the ${KEY_POS[want]} key (${SYMBOLS[s.keys[want].symbol].name}) was next`;
}

export function describe(s: WxState): string {
  const parts = s.keys.map((k, i) => `${KEY_POS[i]} key: ${k.color} symbol, ${SYMBOLS[k.symbol].look.replace(/\.$/, "")}`);
  return `WEATHER RADAR module: four square screen keys, each showing one glowing weather symbol. ${parts.join(". ")}.`;
}

function orderText(s: WxState, order: number[]): string {
  return order.map((i) => `${KEY_POS[i]} (${SYMBOLS[s.keys[i].symbol].name})`).join(", then ");
}

export function solutionText(s: WxState, _f?: FlightInfo): string {
  const { column, order, rule } = solve(s);
  const why = rule === "column" ? "no magenta: top to bottom" : rule === "magentaFirst" ? "one magenta key first, rest top to bottom" : "2+ magenta: bottom to top";
  return `Column ${column + 1} (${why}). Press: ${orderText(s, order)}.`;
}

export function evalCase(rng: Rng, _f: FlightInfo): EvalCase {
  const s = generate(rng);
  const { order } = solve(s);
  return {
    prompt: describe(s),
    expected: `Press the keys in this order: ${order.map((i) => KEY_POS[i]).join(", ")}.`,
  };
}
