import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { COLORS, cylinder, hitBox, label, lamp, mat, plate, slab, type Lamp } from "../../render/kit";
import * as L from "./logic";

const UP_Y = 0.2;
const MID_Y = -0.02;
const DOWN_Y = -0.28;

const STRIP_HEX: Record<L.StripColor, number> = {
  blue: 0x2e7bff, white: 0xfff4e0, yellow: 0xffd21a, red: 0xff2a1f, green: 0x37ff6b,
};

export default class LandingGear extends GameModule {
  static meta: ModuleMeta = { id: "gear", name: "LANDING GEAR", kind: "regular", difficulty: 1 };

  private s!: L.GearState;
  private lever = new THREE.Group();
  private lights: Lamp[] = [];
  private strip!: Lamp;
  private holding = false;
  private stripOn = false;
  private busy = false;

  build() {
    this.s = L.generate(this.env.rng);
    const r = this.root;

    // Gate plate with the slot the lever rides in
    const gate = plate(0.3, 0.72, mat.darkMetal());
    gate.position.set(-0.18, -0.05, 0);
    r.add(gate);
    const slot = slab(0.05, 0.6, 0.004, 0.02, mat.rubber());
    slot.position.set(-0.18, -0.05, 0.02);
    r.add(slot);
    const up = label("UP", { size: 0.05, weight: 800 });
    up.position.set(-0.36, UP_Y, 0.001);
    const dn = label("DN", { size: 0.05, weight: 800 });
    dn.position.set(-0.36, DOWN_Y, 0.001);
    r.add(up, dn);

    // Lever: rod + wheel-shaped knob + placard
    this.lever.position.set(-0.18, UP_Y, 0.02);
    const rod = cylinder(0.018, 0.022, 0.2, mat.chrome());
    this.lever.add(rod);
    const knobMat = mat.paint(this.s.knob, 0.35);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.028, 16, 40), knobMat);
    wheel.position.z = 0.22;
    wheel.castShadow = true;
    const hub = cylinder(0.045, 0.045, 0.05, knobMat, 32);
    hub.position.z = 0.195;
    this.lever.add(wheel, hub);
    const placardPlate = slab(0.13, 0.05, 0.006, 0.006, mat.paint(0x111317));
    placardPlate.position.set(0, -0.14, 0.02);
    const placardText = label(this.s.placard, { size: 0.036, weight: 800, color: "#ffe9a8" });
    placardText.position.set(0, -0.14, 0.027);
    this.lever.add(placardPlate, placardText);
    const hit = hitBox(0.2, 0.3, 0.3);
    hit.position.y = -0.04;
    this.lever.add(hit);
    r.add(this.lever);

    // Transit strip
    this.strip = lamp("IN\nTRANSIT", 0x8899aa, 0.1, 0.34);
    this.strip.mesh.position.set(0.02, -0.05, 0);
    r.add(this.strip.mesh);

    // Gear lights: nose on top, left + right below
    const names = ["NOSE", "LEFT", "RIGHT"];
    const pos: [number, number][] = [[0.27, 0.14], [0.17, -0.12], [0.37, -0.12]];
    this.s.lights.forEach((state, i) => {
      const color = state === "red" ? COLORS.red : COLORS.green;
      const l = lamp(names[i], color, 0.16, 0.1);
      l.set(state !== "off");
      l.mesh.position.set(pos[i][0], pos[i][1], 0);
      r.add(l.mesh);
      this.lights.push(l);
    });
    const gl = label("GEAR POSITION", { size: 0.032, tracking: 0.15 });
    gl.position.set(0.27, 0.27, 0.001);
    r.add(gl);

    this.interact(this.lever, {
      enabled: () => !this.solved && !this.busy,
      down: () => {
        this.holding = true;
        this.stripOn = false;
        this.env.sfx("lever_slide", { volume: 0.7 });
        void this.tweens.to(this.lever.position, "y", MID_Y, 0.18, Easing.outCubic);
      },
      up: (e) => {
        if (!this.holding) return;
        this.holding = false;
        const wasHold = e.held >= L.HOLD_THRESHOLD;
        this.strip.set(false);
        this.strip.setColor(0x8899aa);
        const err = wasHold ? L.checkRelease(this.s, this.env.flight, this.env.timerText()) : L.checkSlam(this.s, this.env.flight);
        if (err) this.fail(err);
        else this.succeed();
      },
    });
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    if (this.holding) {
      // The strip lights once the lever has been held past the threshold.
      this.holdTime += dt;
      if (!this.stripOn && this.holdTime >= L.HOLD_THRESHOLD) {
        this.stripOn = true;
        this.strip.setColor(STRIP_HEX[this.s.strip]);
        this.strip.set(1);
        this.env.sfx("push_button", { volume: 0.4 });
      }
      // Gentle judder while held
      this.lever.position.x = -0.18 + Math.sin(t * 60) * 0.002;
    } else {
      this.holdTime = 0;
    }
  }
  private holdTime = 0;

  private async succeed() {
    this.busy = true;
    this.env.sfx("lever_clunk");
    await this.tweens.to(this.lever.position, "y", DOWN_Y, 0.12, Easing.inQuad);
    this.env.sfx("crank", { volume: 0.5, rate: 0.8 });
    for (const l of this.lights) {
      l.setColor(COLORS.red);
      l.set(1);
    }
    await this.tweens.wait(0.7);
    for (const l of this.lights) {
      l.setColor(COLORS.green);
      l.set(1);
      this.env.sfx("keypad_beep", { volume: 0.4 });
      await this.tweens.wait(0.15);
    }
    this.pass();
  }

  private async fail(reason: string) {
    this.busy = true;
    this.strike(reason);
    await this.tweens.to(this.lever.position, "y", UP_Y, 0.4, Easing.outBounce);
    this.busy = false;
  }

  debugSolution() {
    return L.solutionText(this.s, this.env.flight);
  }

  debugSolve() {
    this.succeed();
  }
}
