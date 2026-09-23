import { Game, type GameEvent, type MissionConfig } from "../core/Game";
import { Cockpit } from "../render/Cockpit";
import type { Assets } from "../render/assets";
import { sound, type LoopHandle } from "../audio/sfx";

export interface RoundOptions {
  debug?: boolean;
}

/** One flight: game state + 3D cockpit + ambience. The App wires voice and HUD on top. */
export class Round {
  readonly game: Game;
  readonly cockpit: Cockpit;
  private raf = 0;
  private last = 0;
  private t = 0;
  private loops: LoopHandle[] = [];
  private warnLoop: LoopHandle | null = null;
  private listeners: ((e: GameEvent) => void)[] = [];
  private lastTick = -1;
  paused = false;
  onFrame?: (dt: number, t: number) => void;

  constructor(canvas: HTMLCanvasElement, config: MissionConfig, assets: Assets, readonly opts: RoundOptions = {}) {
    this.game = new Game(config, (id, o) => sound.play(id, o));
    this.cockpit = new Cockpit(canvas, this.game, assets);
    this.cockpit.sky.onThunder = (near) => {
      sound.play(near ? "thunder_near" : "thunder_far", { volume: near ? 0.8 : 0.6, bus: "ambience" });
      if (near) {
        this.cockpit.bump(0.35);
        sound.play("turbulence_rattle", { volume: 0.5, bus: "ambience" });
      }
    };
    this.game.on((e) => this.handle(e));
  }

  on(fn: (e: GameEvent) => void) {
    this.listeners.push(fn);
  }

  start() {
    this.loops.push(sound.loop("engine_drone_loop", 0.7), sound.loop("rain_windshield_loop", 0.55), sound.loop("wipers_loop", 0.25), sound.loop("music_tension", 0.5, "music", 3));
    this.game.start();
    this.last = performance.now();
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.paused) {
        this.t += dt;
        this.game.update(dt);
        this.tickSounds();
        this.randomTurbulence(dt);
      }
      this.cockpit.update(this.paused ? 0 : dt, this.t);
      this.onFrame?.(dt, this.t);
    };
    this.raf = requestAnimationFrame(frame);
  }

  private tickSounds() {
    const g = this.game;
    if (g.state !== "running") return;
    const s = Math.ceil(g.timeLeft);
    if (s !== this.lastTick) {
      this.lastTick = s;
      if (s <= 30) sound.play("timer_tick_fast", { volume: 0.6 });
      else if (s <= 60 || s % 2 === 0) sound.play("timer_tick", { volume: 0.25 });
      if (s === 60) sound.play("gpws_terrain", { volume: 0.9 });
      if (s === 30) sound.play("gpws_pull_up", { volume: 0.9 });
      if (s === 10) sound.play("gpws_too_low", { volume: 0.9 });
    }
    const low = g.timeLeft < 60;
    this.cockpit.setAlarm(low ? 1 : g.strikes >= 2 ? 0.6 : 0);
    this.cockpit.glare.setAlarms(low || g.strikes >= 2, g.strikes >= 1 || g.modules.some((m) => m.needyActive));
    if ((low || g.strikes >= 2) && !this.warnLoop && !this.warnSilenced) this.warnLoop = sound.loop("master_warning_loop", 0.25, "sfx", 0.2);
  }

  private bumpTimer = 6;
  private randomTurbulence(dt: number) {
    this.bumpTimer -= dt;
    if (this.bumpTimer <= 0) {
      this.bumpTimer = 6 + Math.random() * 14;
      this.cockpit.bump(0.25 + Math.random() * 0.3);
      sound.play("turbulence_rattle", { volume: 0.45, bus: "ambience" });
    }
  }

  /** Silence the master warning (clicking the flashing button). */
  private warnSilenced = false;
  silenceWarning() {
    this.warnSilenced = true;
    this.warnLoop?.stop(0.2);
    this.warnLoop = null;
  }

  private handle(e: GameEvent) {
    switch (e.type) {
      case "strike":
        sound.play("strike");
        this.warnSilenced = false;
        sound.play("master_caution", { volume: 0.7 });
        this.cockpit.strikeFx(e.module);
        this.cockpit.glare.setStrikes(e.strikes);
        this.cockpit.turbulence = 0.3 + 0.35 * e.strikes;
        break;
      case "solve":
        sound.play("module_solved");
        break;
      case "needy":
        if (e.active) sound.play("needy_alert");
        break;
      case "end":
        this.cockpit.enabled = false;
        this.warnLoop?.stop(0.3);
        for (const l of this.loops) l.stop(e.won ? 3 : 0.1);
        break;
    }
    for (const l of this.listeners) l(e);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    for (const l of this.loops) l.stop(0.3);
    this.warnLoop?.stop(0.1);
    this.cockpit.renderer.dispose();
  }
}
