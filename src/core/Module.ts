import * as THREE from "three";
import type { FlightInfo } from "./flight";
import type { Rng } from "./rng";
import { Tweens } from "./tween";

export type ModuleKind = "regular" | "needy";

export interface ModuleMeta {
  /** Stable id, e.g. "vor". Also the manual file name: manual/modules/<id>.md */
  id: string;
  /** Name printed on the module's nameplate and used as the manual heading, e.g. "VOR IDENT". */
  name: string;
  kind: ModuleKind;
  /** 1 = easy … 3 = hard. Used by the mission generator. */
  difficulty: 1 | 2 | 3;
}

/** Services the game gives every module. */
export interface ModuleEnv {
  flight: FlightInfo;
  /** Module-private seeded RNG. Use it for ALL randomness so seeds are reproducible. */
  rng: Rng;
  /** Play a sound effect by id (see src/audio/sfx.ts). */
  sfx(id: string, opts?: { volume?: number; rate?: number }): void;
  /** Countdown exactly as shown on the glareshield clock, "MM:SS" (e.g. "04:07"). */
  timerText(): string;
  secondsLeft(): number;
  strikes(): number;
  solvedCount(): number;
  moduleCount(): number;
}

export interface PointerInfo {
  /** Hit point in the module's local space (module face is x,y ∈ [-0.5,0.5], front at z=0). */
  point: THREE.Vector3;
  /** Pixel offset since pointer-down (x right, y up). */
  dx: number;
  dy: number;
  /** Seconds since pointer-down. */
  held: number;
  button: number;
}

export interface InteractiveHandlers {
  down?(e: PointerInfo): void;
  up?(e: PointerInfo): void;
  /** Called every pointermove while this object is held. */
  drag?(e: PointerInfo): void;
  /** Return false to ignore input (e.g. already used). */
  enabled?(): boolean;
}

export interface Interactive extends InteractiveHandlers {
  object: THREE.Object3D;
  module: GameModule;
}

/** Content area inside the standard housing (module units). Stay inside this. */
export const CONTENT = {
  left: -0.44,
  right: 0.44,
  bottom: -0.44,
  /** Below the nameplate strip. The status light sits top-right above this line. */
  top: 0.33,
};

/**
 * Base class for all cockpit modules.
 *
 * Lifecycle: constructor → `build()` (create meshes in `this.root`, register interactives) → `update(dt)` each frame.
 * Call `this.pass()` when solved and `this.strike(reason)` on a mistake.
 *
 * Keep the puzzle rules in a pure, three-free logic file next to the module (see src/modules/README.md)
 * so they can be unit tested and evaluated against the manual.
 */
export abstract class GameModule {
  static meta: ModuleMeta;

  readonly root = new THREE.Group();
  readonly tweens = new Tweens();
  readonly interactives: Interactive[] = [];
  solved = false;

  // Needy state (managed by the game for needy modules)
  needyActive = false;
  needyTimeLeft = 0;

  /** Set by the game. */
  onSolve?: (m: GameModule) => void;
  onStrike?: (m: GameModule, reason: string) => void;

  constructor(public readonly env: ModuleEnv) {}

  get meta(): ModuleMeta {
    return (this.constructor as typeof GameModule).meta;
  }

  /** Build meshes into `this.root` (inside CONTENT). The housing, nameplate and status light are added by the game. */
  abstract build(): void;

  /** Per-frame update. `t` is total seconds since the round began. Remember to call super.update(dt, t). */
  update(dt: number, _t: number): void {
    this.tweens.update(dt);
  }

  /** Register an interactive object (it and its children receive pointer input and the hover outline). */
  interact(object: THREE.Object3D, handlers: InteractiveHandlers): Interactive {
    const it: Interactive = { object, module: this, ...handlers };
    object.userData.interactive = it;
    this.interactives.push(it);
    return it;
  }

  /** Mark the module solved (idempotent). */
  protected pass(): void {
    if (this.solved) return;
    this.solved = true;
    this.onSolve?.(this);
  }

  /** Record a mistake. `reason` is shown in the post-flight report and passed to Karen. */
  protected strike(reason: string): void {
    this.onStrike?.(this, reason);
  }

  /** Human-readable solution for the current state (debug overlay / tests). */
  abstract debugSolution(): string;

  /** Optional: automatically solve (used by the debug "autopilot" key). */
  debugSolve?(): void;

  // --- Needy hooks -----------------------------------------------------------

  /** Needy modules: seconds the pilot has to deal with each activation. */
  needyDuration(): number {
    return 40;
  }
  /** Needy modules: called when the module becomes active. */
  onNeedyActivate(): void {}
  /** Needy modules: called when handled or timed out. */
  onNeedyDeactivate(): void {}

  /** Needy modules call this when the pilot dealt with the request. */
  protected needyResolve(): void {
    if (!this.needyActive) return;
    this.needyActive = false;
    this.onNeedyDeactivate();
  }

  /** Called by the game when the needy timer hits zero. Default: strike and deactivate. */
  needyTimeout(): void {
    this.needyActive = false;
    this.strike("Needy module timed out");
    this.onNeedyDeactivate();
  }

  /** Freeze everything at the end of a round. */
  freeze(): void {}
}

export type ModuleClass = (new (env: ModuleEnv) => GameModule) & { meta: ModuleMeta };
