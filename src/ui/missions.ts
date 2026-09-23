import type { MissionConfig } from "../core/Game";

export type MissionTemplate = Omit<MissionConfig, "seed"> & { tag: string };

export const MISSIONS: MissionTemplate[] = [
  {
    id: "puddle",
    name: "Puddle Jumper",
    tag: "TRAINING",
    blurb: "Three broken systems, five minutes, one Karen. A gentle introduction to customer service at 8,000 feet.",
    modules: 3,
    needy: 0,
    time: 300,
    maxDifficulty: 2,
  },
  {
    id: "redeye",
    name: "Red-Eye",
    tag: "STANDARD",
    blurb: "Five systems and a cabin crew that will not stop calling. Karen is on her second coffee.",
    modules: 5,
    needy: 1,
    time: 330,
    maxDifficulty: 3,
  },
  {
    id: "storm",
    name: "Stormchaser",
    tag: "HARD",
    blurb: "Seven systems across both panels. You will need to look up. Karen will not.",
    modules: 7,
    needy: 1,
    time: 420,
    maxDifficulty: 3,
  },
  {
    id: "revenge",
    name: "Karen's Revenge",
    tag: "NIGHTMARE",
    blurb: "Every panel lit up like a Christmas tree. Two needy systems. Karen's shift ended ten minutes ago.",
    modules: 10,
    needy: 2,
    time: 540,
    maxDifficulty: 3,
  },
];

export interface Settings {
  voice: string;
  attitude: "mild" | "classic" | "unhinged";
  micMode: "open" | "ptt";
  karen: boolean;
  captions: boolean;
  volume: number;
}

const DEFAULTS: Settings = { voice: "gleam", attitude: "classic", micMode: "open", karen: true, captions: true, volume: 0.9 };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("karen.settings") ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem("karen.settings", JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export const VOICES = [
  { id: "gleam", label: "Gleam — North American" },
  { id: "delta", label: "Delta — Southern U.S." },
  { id: "willow", label: "Willow — Irish" },
  { id: "quartz", label: "Quartz — Australian" },
];
