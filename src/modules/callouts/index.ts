import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import {
  COLORS, FONTS, button, cylinder, hitBox, label, lamp, mat, plate, scanlines, screen, screw, sevenSegment, slab,
  type Button, type Lamp, type Screen,
} from "../../render/kit";
import * as L from "./logic";

// Altitude tape geometry
const TAPE_X = -0.33;
const TAPE_Y = -0.075;
const TAPE_W = 0.15;
const TAPE_H = 0.62;
const TAPE_PPU = 1400;
const TAPE_MARGIN = 90; // canvas px above the first and below the last mark

// Callout window
const WIN_X = 0.15;
const WIN_Y = 0.105;
const WIN_R = 0.135;

// Buttons
const BTN_X = [-0.078, 0.068, 0.214, 0.36];
const BTN_Y = -0.265;
const BTN_W = 0.112;
const BTN_H = 0.155;
const BTN_D = 0.05;

const AMBER = "#ffb23a";

export default class RadioAltimeter extends GameModule {
  static meta: ModuleMeta = { id: "callouts", name: "RADIO ALTIMETER", kind: "regular", difficulty: 2 };

  private stageIdx = 0;
  private s!: L.CalloutStage;
  private history: L.Press[] = [];
  private busy = false;

  private tape!: Screen;
  /** Marker position in stage units (0 = 2500 … 4 = 50, 5 = touchdown). */
  private marker = { v: 0 };
  private markerMesh = new THREE.Group();
  private winCanvas!: HTMLCanvasElement;
  private winTex!: THREE.CanvasTexture;
  private winText = "";
  private buttons: Button[] = [];
  private btnRest: number[] = [];
  private mins!: Lamp;
  private shake = { x: 0 };

  build() {
    const r = this.root;
    this.s = L.rollStage(this.env.rng);

    // Instrument body: navy base plate + raised instrument deck on the right
    const base = plate(0.88, 0.77, mat.paint(0x1c2733, 0.6), 0.02);
    base.position.set(0, -0.055, 0);
    r.add(base);
    const deck = slab(0.62, 0.74, 0.012, 0.03, mat.paint(0x131b25, 0.85));
    deck.position.set(0.135, -0.055, 0.02);
    r.add(deck);

    // --- Altitude tape (left) ---------------------------------------------------
    const tapeHousing = slab(TAPE_W + 0.07, TAPE_H + 0.06, 0.012, 0.02, mat.darkMetal());
    tapeHousing.position.set(TAPE_X, TAPE_Y, 0.02);
    r.add(tapeHousing);
    this.tape = screen(TAPE_W, TAPE_H, "crt", TAPE_PPU);
    this.tape.mesh.position.set(TAPE_X, TAPE_Y, 0.032);
    r.add(this.tape.mesh);

    // Rail + sliding yellow marker to the right of the tape
    const rail = slab(0.012, TAPE_H, 0.01, 0.004, mat.darkMetal());
    rail.position.set(TAPE_X + TAPE_W / 2 + 0.07, TAPE_Y, 0.032);
    r.add(rail);
    const tri = new THREE.Shape();
    tri.moveTo(0, 0);
    tri.lineTo(0.058, 0.03);
    tri.lineTo(0.058, -0.03);
    tri.lineTo(0, 0);
    const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
    const triMesh = new THREE.Mesh(triGeo, mat.paint(0xffc21a, 0.3));
    triMesh.castShadow = true;
    this.markerMesh.add(triMesh);
    const glowDot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), mat.glow(0xffd84a, 2));
    glowDot.position.set(0.036, 0, 0.03);
    this.markerMesh.add(glowDot);
    this.markerMesh.position.set(TAPE_X + TAPE_W / 2 + 0.032, this.stageWorldY(0), 0.036);
    r.add(this.markerMesh);
    const ftLbl = label("FT", { size: 0.03, weight: 700, color: "#9fb3c8" });
    ftLbl.position.set(TAPE_X, 0.298, 0.034);
    r.add(ftLbl);

    // --- CALLOUT window (round gauge) -------------------------------------------
    const ring = cylinder(WIN_R + 0.02, WIN_R + 0.03, 0.03, mat.darkMetal(), 64);
    ring.position.set(WIN_X, WIN_Y, 0.032);
    r.add(ring);
    const well = cylinder(WIN_R, WIN_R, 0.032, mat.rubber(), 64);
    well.position.set(WIN_X, WIN_Y, 0.032);
    r.add(well);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const s = screw(0.012);
      s.position.set(WIN_X + Math.cos(a) * (WIN_R + 0.025), WIN_Y + Math.sin(a) * (WIN_R + 0.025), 0.062);
      r.add(s);
    }
    this.winCanvas = document.createElement("canvas");
    this.winCanvas.width = this.winCanvas.height = 512;
    this.winTex = new THREE.CanvasTexture(this.winCanvas);
    this.winTex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(WIN_R - 0.004, 64), new THREE.MeshBasicMaterial({ map: this.winTex, toneMapped: false }));
    face.position.set(WIN_X, WIN_Y, 0.0645);
    r.add(face);
    const satin = (mat.glass() as THREE.MeshPhysicalMaterial).clone();
    satin.roughness = 0.55;
    satin.clearcoatRoughness = 0.6;
    satin.opacity = 0.12;
    const glass = new THREE.Mesh(new THREE.CircleGeometry(WIN_R, 64), satin);
    glass.position.set(WIN_X, WIN_Y, 0.068);
    glass.renderOrder = 3;
    r.add(glass);
    const wl = label("CALLOUT", { size: 0.032, weight: 700, tracking: 0.25, color: "#ffd9a0" });
    wl.position.set(WIN_X, WIN_Y + WIN_R + 0.062, 0.034);
    r.add(wl);

    // MINS lamp (lights when the module is fixed)
    this.mins = lamp("MINS", COLORS.amber, 0.1, 0.055);
    this.mins.mesh.position.set(0.375, 0.275, 0.032);
    r.add(this.mins.mesh);

    // --- Buttons ------------------------------------------------------------------
    const guardRail = slab(0.6, 0.02, 0.018, 0.008, mat.darkMetal());
    guardRail.position.set(0.141, BTN_Y - BTN_H / 2 - 0.05, 0.032);
    r.add(guardRail);
    const topRail = guardRail.clone();
    topRail.position.y = BTN_Y + BTN_H / 2 + 0.05;
    r.add(topRail);
    BTN_X.forEach((x, i) => {
      const b = button({
        w: BTN_W, h: BTN_H, depth: BTN_D, color: 0x17191d, labelColor: AMBER, labelSize: 0.085,
        backlit: true, glowColor: COLORS.amber,
      });
      b.mesh.position.set(x, BTN_Y, 0.032);
      b.cap.add(hitBox(BTN_W + 0.02, BTN_H + 0.02, 0.09));
      r.add(b.mesh);
      this.buttons.push(b);
      this.btnRest.push(b.cap.position.z);
      this.interact(b.cap, {
        enabled: () => !this.solved && !this.busy,
        down: () => void this.press(i + 1),
      });
    });
    this.labelButtons();

    this.drawTape();
    this.drawWindow(String(this.s.display));
  }

  private stageWorldY(v: number): number {
    const hPx = TAPE_H * TAPE_PPU;
    const yPx = TAPE_MARGIN + (v * (hPx - 2 * TAPE_MARGIN)) / (L.STAGES - 1);
    return TAPE_Y + (0.5 - yPx / hPx) * TAPE_H;
  }

  private labelButtons() {
    this.buttons.forEach((b, i) => b.setLabel(String(this.s.labels[i])));
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------

  private drawTape() {
    const scr = this.tape;
    const { ctx, width: W, height: H } = scr;
    scr.clear();
    const step = (H - 2 * TAPE_MARGIN) / (L.STAGES - 1);
    // Minor ticks
    ctx.save();
    ctx.strokeStyle = scr.dim;
    ctx.lineWidth = 3;
    for (let y = TAPE_MARGIN - step / 2; y < H; y += step / 4) {
      ctx.beginPath();
      ctx.moveTo(W - 34, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
    const cur = Math.round(this.marker.v);
    L.ALTITUDES.forEach((alt, k) => {
      const y = TAPE_MARGIN + k * step;
      const passed = k < cur || this.solved;
      const active = k === cur && !this.solved;
      ctx.save();
      ctx.strokeStyle = active ? scr.ink : passed ? "#3fd07a" : "#4f7f99";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(W - 60, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      if (active) {
        ctx.fillStyle = "rgba(143,233,255,0.14)";
        ctx.fillRect(8, y - 46, W - 16, 92);
        ctx.strokeStyle = scr.ink;
        ctx.lineWidth = 3;
        ctx.strokeRect(8, y - 46, W - 16, 92);
      }
      ctx.restore();
      ctx.save();
      ctx.font = `700 ${alt >= 1000 ? 50 : 56}px ${FONTS.mono}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const col = active ? "#e8fbff" : passed ? "#3fd07a" : "#7fb6d0";
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = active ? 16 : 6;
      ctx.fillText(String(alt), W - 70, y);
      ctx.restore();
    });
    scanlines(scr, 0.15);
    scr.update();
  }

  private drawWindow(text: string) {
    this.winText = text;
    const c = this.winCanvas;
    const ctx = c.getContext("2d")!;
    const S = c.width;
    ctx.fillStyle = "#070503";
    ctx.fillRect(0, 0, S, S);
    const grd = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, "rgba(255,160,40,0.08)");
    grd.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, S, S);
    // Decorative gauge ticks around the rim
    ctx.save();
    ctx.translate(S / 2, S / 2);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? "rgba(255,178,58,0.55)" : "rgba(255,178,58,0.22)";
      ctx.lineWidth = major ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * S * 0.47, Math.sin(a) * S * 0.47);
      ctx.lineTo(Math.cos(a) * S * (major ? 0.4 : 0.43), Math.sin(a) * S * (major ? 0.4 : 0.43));
      ctx.stroke();
    }
    ctx.restore();
    // Big seven-segment digit
    const h = S * 0.46;
    const w = h * 0.55 + h * 0.12;
    sevenSegment(ctx, text, S / 2 - w / 2 - h * 0.03, S / 2 - h / 2, h, AMBER, "rgba(255,178,58,0.07)");
    this.winTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // Input & feedback
  // ---------------------------------------------------------------------------

  private async pushButton(i: number) {
    const b = this.buttons[i];
    const rest = this.btnRest[i];
    this.env.sfx("push_button", { volume: 0.65, rate: 0.9 });
    b.setLit(1);
    await this.tweens.to(b.cap.position, "z", rest - BTN_D * 0.5, 0.06, Easing.outQuad);
    void this.tweens.to(b.cap.position, "z", rest, 0.5, Easing.outElastic);
    void this.tweens.run(0.6, (k) => b.setLit(1 - k));
  }

  private async press(position: number) {
    if (this.busy || this.solved) return;
    this.busy = true;
    await this.pushButton(position - 1);
    const err = L.checkPress(this.stageIdx, this.s, this.history, this.env.flight, position);
    if (err) {
      await this.fail(err);
      return;
    }
    this.history.push({ position, label: this.s.labels[position - 1], display: this.s.display });
    this.env.sfx("seatbelt_chime", { volume: 0.35, rate: 1 + this.stageIdx * 0.06 });
    if (this.stageIdx >= L.STAGES - 1) {
      await this.touchdown();
      return;
    }
    this.stageIdx++;
    this.s = L.rollStage(this.env.rng);
    await Promise.all([this.moveMarker(this.stageIdx, Easing.outBack, 0.6), this.scramble(String(this.s.display)), this.relabel()]);
    this.busy = false;
  }

  private moveMarker(v: number, ease = Easing.outBack, dur = 0.6): Promise<void> {
    this.env.sfx("lever_slide", { volume: 0.35, rate: 1.3 });
    return this.tweens.to(this.marker, "v", v, dur, ease).then(() => this.drawTape());
  }

  /** Display digits roll before settling. */
  private async scramble(final: string) {
    const seq = ["8", "3", "7", "1", "4", "2", "6"];
    for (let i = 0; i < 6; i++) {
      this.drawWindow(seq[(i + this.stageIdx * 2) % seq.length]);
      this.env.sfx("timer_tick", { volume: 0.12, rate: 1.8 });
      await this.tweens.wait(0.05);
    }
    this.drawWindow(final);
    this.env.sfx("knob_detent", { volume: 0.4 });
  }

  /** Buttons sink, swap labels, and spring back one after another. */
  private async relabel() {
    this.buttons.forEach((b, i) => void this.tweens.to(b.cap.position, "z", this.btnRest[i] - BTN_D * 0.6, 0.08, Easing.inQuad));
    await this.tweens.wait(0.12);
    this.labelButtons();
    await Promise.all(
      this.buttons.map((b, i) =>
        this.tweens.wait(0.05 * i).then(() => {
          this.env.sfx("toggle_switch", { volume: 0.18, rate: 1.5 + i * 0.07 });
          return this.tweens.to(b.cap.position, "z", this.btnRest[i], 0.4, Easing.outBack);
        }),
      ),
    );
  }

  private async fail(reason: string) {
    this.strike(reason);
    this.drawWindow("-");
    void this.tweens.run(0.5, (k) => {
      this.shake.x = Math.sin(k * Math.PI * 10) * 0.012 * (1 - k);
    });
    await this.tweens.wait(0.45);
    // Go around: back to the top with fresh numbers.
    this.env.sfx("whoosh_soft", { volume: 0.5 });
    this.stageIdx = 0;
    this.history = [];
    this.s = L.rollStage(this.env.rng);
    await Promise.all([this.moveMarker(0, Easing.outBounce, 0.8), this.relabel()]);
    await this.scramble(String(this.s.display));
    this.busy = false;
  }

  private async touchdown() {
    this.drawWindow(" ");
    await this.moveMarker(L.STAGES - 1 + 0.35, Easing.outCubic, 0.5);
    this.env.sfx("gpws_retard", { volume: 0.8 });
    this.mins.set(1);
    this.solvedFx = true;
    this.pass();
    this.drawTape();
  }
  private solvedFx = false;

  update(dt: number, t: number) {
    super.update(dt, t);
    this.root.position.x = this.shake.x;
    this.markerMesh.position.y = this.stageWorldY(this.marker.v);
    // Marker bobs very slightly like a live needle
    this.markerMesh.position.x = TAPE_X + TAPE_W / 2 + 0.032 + Math.sin(t * 7) * 0.0015;
    if (this.solvedFx) this.mins.set(0.75 + 0.25 * Math.sin(t * 3));
  }

  debugSolution() {
    return L.solutionText(this.stageIdx, this.s, this.history, this.env.flight);
  }

  async debugSolve() {
    while (!this.solved) {
      if (this.busy) {
        await this.tweens.wait(0.1);
        continue;
      }
      await this.press(L.decide(this.stageIdx, this.s, this.history, this.env.flight).position);
    }
  }
}
