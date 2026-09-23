import * as THREE from "three";
import type { GameModule } from "../core/Module";
import { COLORS, label, led, mat, roundedBox, screw, sevenSegment, slab, type Led } from "./kit";

/**
 * The standard module casing: recessed box, face plate, four screws, nameplate and status light
 * (or a needy countdown). The module's own `root` is added on top of the face plate.
 */
export class Housing {
  readonly group = new THREE.Group();
  readonly status: Led;
  private needyCanvas?: HTMLCanvasElement;
  private needyTex?: THREE.CanvasTexture;
  private lastNeedyText = "";
  private flash = 0;

  constructor(readonly module: GameModule) {
    const g = this.group;
    const box = roundedBox(1.04, 1.04, 0.16, 0.035, mat.bezel());
    box.position.z = -0.07;
    g.add(box);
    const face = slab(0.99, 0.99, 0.02, 0.02, mat.panel());
    g.add(face);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const s = screw(0.018);
      s.position.set(sx * 0.462, sy * 0.462, 0.02);
      g.add(s);
    }

    // Nameplate strip
    const strip = slab(0.62, 0.075, 0.006, 0.01, mat.paint(0x101317, 0.6));
    strip.position.set(-0.13, 0.405, 0.02);
    g.add(strip);
    const name = label(module.meta.name, { size: 0.04, maxWidth: 0.58, weight: 700, tracking: 0.12, color: "#f3eee0" });
    name.position.set(-0.13, 0.405, 0.028);
    g.add(name);

    this.status = led(COLORS.green, 0.03);
    this.status.mesh.position.set(0.4, 0.405, 0.02);
    if (module.meta.kind === "needy") {
      // Needy modules show a two-digit countdown instead of a status light.
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 128;
      this.needyCanvas = c;
      this.needyTex = new THREE.CanvasTexture(c);
      this.needyTex.colorSpace = THREE.SRGBColorSpace;
      const back = slab(0.2, 0.1, 0.02, 0.01, mat.bezel());
      back.position.set(0.34, 0.405, 0.02);
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.085), new THREE.MeshBasicMaterial({ map: this.needyTex, toneMapped: false }));
      disp.position.set(0.34, 0.405, 0.041);
      g.add(back, disp);
      this.drawNeedy("");
    } else {
      g.add(this.status.mesh);
    }

    module.root.position.z = 0.02;
    g.add(module.root);
  }

  private drawNeedy(text: string) {
    if (!this.needyCanvas || text === this.lastNeedyText) return;
    this.lastNeedyText = text;
    const ctx = this.needyCanvas.getContext("2d")!;
    ctx.fillStyle = "#120302";
    ctx.fillRect(0, 0, 256, 128);
    sevenSegment(ctx, text || "  ", 40, 18, 92, "#ff3a22", "rgba(255,60,30,0.07)");
    this.needyTex!.needsUpdate = true;
  }

  flashStrike() {
    this.flash = 1.2;
  }

  update(dt: number, t: number) {
    const m = this.module;
    if (m.meta.kind === "needy") {
      if (this.flash > 0) {
        // Strike on a needy module: blink "--" on its countdown.
        this.flash -= dt;
        this.drawNeedy(Math.sin(t * 30) > 0 ? "--" : "");
        return;
      }
      this.drawNeedy(m.needyActive ? String(Math.ceil(m.needyTimeLeft)).padStart(2, "0") : "");
      return;
    }
    if (this.flash > 0) {
      this.flash -= dt;
      const on = Math.sin(t * 30) > 0;
      this.status.set(on ? 1.6 : 0.2, COLORS.red);
      if (this.flash <= 0) this.status.set(m.solved ? 1 : 0, m.solved ? COLORS.green : COLORS.green);
    } else if (m.solved) {
      if (this.status.level !== 1) this.status.set(1, COLORS.green);
    }
  }
}

/** Blank plate for unused slots, with vents and an "INOP" sticker now and then. */
export function blankSlot(seed: number): THREE.Group {
  const g = new THREE.Group();
  const box = roundedBox(1.04, 1.04, 0.16, 0.035, mat.bezel());
  box.position.z = -0.07;
  g.add(box);
  g.add(slab(0.99, 0.99, 0.02, 0.02, mat.panel()));
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const s = screw(0.018);
    s.position.set(sx * 0.462, sy * 0.462, 0.02);
    g.add(s);
  }
  for (let i = 0; i < 7; i++) {
    const v = slab(0.6, 0.028, 0.004, 0.012, mat.rubber());
    v.position.set(0, 0.24 - i * 0.07, 0.02);
    g.add(v);
  }
  if (seed % 3 === 0) {
    const sticker = label("INOP", { size: 0.07, color: "#1b1b1b", bg: "#f2c10f", backlit: false, weight: 800, tracking: 0.2 });
    sticker.position.set(0.12, -0.3, 0.025);
    sticker.rotation.z = -0.12;
    g.add(sticker);
  }
  return g;
}
