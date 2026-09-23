import { Rng } from "./rng";
import { generateFlight, type FlightInfo } from "./flight";
import type { GameModule, ModuleClass, ModuleEnv } from "./Module";
import { MODULES, moduleById } from "./registry";

export interface MissionConfig {
  id: string;
  name: string;
  blurb: string;
  /** Number of regular modules. */
  modules: number;
  /** Number of needy modules. */
  needy: number;
  /** Seconds on the clock. */
  time: number;
  /** Max module difficulty to draw from. */
  maxDifficulty: 1 | 2 | 3;
  /** Force specific module ids (optional). */
  pool?: string[];
  seed: string;
}

export type GameEvent =
  | { type: "strike"; module: GameModule; reason: string; strikes: number }
  | { type: "solve"; module: GameModule; solved: number; total: number }
  | { type: "needy"; module: GameModule; active: boolean }
  | { type: "end"; won: boolean; reason: string }
  | { type: "minute"; secondsLeft: number };

export const MAX_STRIKES = 3; // the third strike crashes the plane (two mistakes allowed)

export class Game {
  readonly rng: Rng;
  readonly flight: FlightInfo;
  readonly modules: GameModule[] = [];
  strikes = 0;
  timeLeft: number;
  elapsed = 0;
  state: "ready" | "running" | "won" | "lost" = "ready";
  endReason = "";
  readonly log: { t: number; text: string }[] = [];
  private listeners: ((e: GameEvent) => void)[] = [];
  private needyTimers = new Map<GameModule, number>();
  private lastWholeMinute = -1;

  constructor(readonly config: MissionConfig, sfx: ModuleEnv["sfx"]) {
    this.rng = new Rng(config.seed);
    this.flight = generateFlight(this.rng.fork("flight"));
    this.timeLeft = config.time;

    const pickRng = this.rng.fork("pick");
    const eligible = (kind: "regular" | "needy") =>
      MODULES.filter((m) => m.meta.kind === kind && m.meta.difficulty <= config.maxDifficulty && (!config.pool || config.pool.includes(m.meta.id)));

    const chosen: ModuleClass[] = [];
    const drawN = (list: ModuleClass[], n: number) => {
      // Prefer distinct modules; repeat only if the pool is too small.
      let bag = pickRng.shuffle(list);
      for (let i = 0; i < n && list.length; i++) {
        if (!bag.length) bag = pickRng.shuffle(list);
        chosen.push(bag.pop()!);
      }
    };
    drawN(eligible("regular"), config.modules);
    drawN(eligible("needy"), config.needy);

    chosen.forEach((Cls, i) => {
      const env: ModuleEnv = {
        flight: this.flight,
        rng: this.rng.fork(`${Cls.meta.id}#${i}`),
        sfx,
        timerText: () => this.timerText(),
        secondsLeft: () => this.timeLeft,
        strikes: () => this.strikes,
        solvedCount: () => this.modules.filter((m) => m.solved).length,
        moduleCount: () => this.modules.filter((m) => m.meta.kind === "regular").length,
      };
      const m = new Cls(env);
      m.onSolve = (mod) => this.handleSolve(mod);
      m.onStrike = (mod, reason) => this.handleStrike(mod, reason);
      this.modules.push(m);
      if (m.meta.kind === "needy") this.needyTimers.set(m, 25 + pickRng.int(0, 30));
    });
  }

  on(fn: (e: GameEvent) => void) {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((l) => l !== fn));
  }

  private emit(e: GameEvent) {
    for (const l of this.listeners) l(e);
  }

  private note(text: string) {
    this.log.push({ t: this.elapsed, text });
  }

  get regularModules() {
    return this.modules.filter((m) => m.meta.kind === "regular");
  }

  /** Clock speeds up with each strike (like KTANE). */
  get clockRate() {
    return 1 + 0.25 * this.strikes;
  }

  timerText(): string {
    const s = Math.max(0, Math.ceil(this.timeLeft));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  start() {
    this.state = "running";
    this.note(`Round started: ${this.config.name}, ${this.regularModules.length} modules, ${this.timerText()} on the clock.`);
  }

  update(dt: number) {
    if (this.state !== "running") return;
    this.elapsed += dt;
    this.timeLeft -= dt * this.clockRate;

    const minute = Math.floor(this.timeLeft / 60);
    if (minute !== this.lastWholeMinute) {
      if (this.lastWholeMinute !== -1) this.emit({ type: "minute", secondsLeft: this.timeLeft });
      this.lastWholeMinute = minute;
    }

    for (const m of this.modules) {
      if (m.meta.kind !== "needy") continue;
      if (m.needyActive) {
        m.needyTimeLeft -= dt;
        if (m.needyTimeLeft <= 0) {
          m.needyTimeLeft = 0;
          m.needyTimeout();
        }
      } else {
        const t = (this.needyTimers.get(m) ?? 30) - dt;
        this.needyTimers.set(m, t);
        if (t <= 0) {
          m.needyActive = true;
          m.needyTimeLeft = m.needyDuration();
          m.onNeedyActivate();
          this.needyTimers.set(m, 20 + this.rng.int(0, 25));
          this.emit({ type: "needy", module: m, active: true });
        }
      }
    }

    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.end(false, "Out of time: the aircraft hit the ground.");
    }
  }

  private handleSolve(m: GameModule) {
    if (this.state !== "running") return;
    const solved = this.regularModules.filter((x) => x.solved).length;
    const total = this.regularModules.length;
    this.note(`Solved ${m.meta.name} (${solved}/${total}).`);
    this.emit({ type: "solve", module: m, solved, total });
    if (solved === total) this.end(true, "All systems restored. Safe landing.");
  }

  private handleStrike(m: GameModule, reason: string) {
    if (this.state !== "running") return;
    this.strikes++;
    this.note(`Strike ${this.strikes} on ${m.meta.name}: ${reason}`);
    this.emit({ type: "strike", module: m, reason, strikes: this.strikes });
    if (this.strikes >= MAX_STRIKES) this.end(false, `Third strike (${m.meta.name}): the aircraft broke up.`);
  }

  end(won: boolean, reason: string) {
    if (this.state !== "running") return;
    this.state = won ? "won" : "lost";
    this.endReason = reason;
    this.note(reason);
    for (const m of this.modules) m.freeze();
    this.emit({ type: "end", won, reason });
  }
}

export function sandboxConfig(id: string, seed: string): MissionConfig {
  const m = moduleById(id);
  return {
    id: "sandbox",
    name: `Sandbox: ${m?.meta.name ?? id}`,
    blurb: "",
    modules: m?.meta.kind === "needy" ? 0 : 1,
    needy: m?.meta.kind === "needy" ? 1 : 0,
    time: 600,
    maxDifficulty: 3,
    pool: [id],
    seed,
  };
}
