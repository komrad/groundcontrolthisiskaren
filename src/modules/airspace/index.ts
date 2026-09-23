import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { COLORS, FONTS, button, cylinder, hitBox, label, lamp, mat, plate, screen, scanlines, type Button, type Lamp, type Screen } from "../../render/kit";
import * as L from "./logic";

const SCR = 0.56;
const SCR_X = -0.13;
const SCR_Y = -0.06;
const PITCH = 78; // canvas px between dots
const PAD_X = 0.318;
const PAD_Y = -0.165;
const PAD_STEP = 0.078;

const PAD: Record<L.Dir, [number, number]> = {
  N: [0, PAD_STEP], E: [PAD_STEP, 0], S: [0, -PAD_STEP], W: [-PAD_STEP, 0],
};

export default class AirspaceNav extends GameModule {
  static meta: ModuleMeta = { id: "airspace", name: "AIRSPACE NAV", kind: "regular", difficulty: 3 };

  private s!: L.AirspaceState;
  private pos!: L.Cell;
  /** Animated aircraft position in cell units. */
  private ac = { x: 0, y: 0 };
  private trail: L.Cell[] = [];
  private nd!: Screen;
  private buttons = {} as Record<L.Dir, Button>;
  private restrLamp!: Lamp;
  private wptLamp!: Lamp;
  private wall: { a: L.Cell; dir: L.Dir; t: number } | null = null;
  private capture = 0;
  private busy = false;
  private time = 0;
  private acc = 1;

  build() {
    this.s = L.generate(this.env.rng);
    this.pos = { ...this.s.start };
    this.ac = { x: this.pos.x, y: this.pos.y };
    this.trail = [{ ...this.pos }];
    const r = this.root;

    // ND housing: thick bezel plate + screen
    const housing = plate(SCR + 0.1, SCR + 0.14, mat.bezel(), 0.022);
    housing.position.set(SCR_X, SCR_Y + 0.015, 0);
    r.add(housing);
    this.nd = screen(SCR, SCR, "crt", 1400);
    this.nd.mesh.position.set(SCR_X, SCR_Y, 0.022);
    r.add(this.nd.mesh);
    const ndl = label("ND · MAP", { size: 0.03, tracking: 0.3, color: "#bfe6ff" });
    ndl.position.set(SCR_X, SCR_Y + SCR / 2 + 0.05, 0.023);
    r.add(ndl);

    // Status lamps
    this.restrLamp = lamp("RESTRICTED", COLORS.red, 0.2, 0.062);
    this.restrLamp.mesh.position.set(PAD_X, 0.26, 0);
    r.add(this.restrLamp.mesh);
    this.wptLamp = lamp("WPT CAPTURED", COLORS.green, 0.2, 0.062);
    this.wptLamp.mesh.position.set(PAD_X, 0.165, 0);
    r.add(this.wptLamp.mesh);

    // Direction pad on a round plate
    const base = cylinder(0.124, 0.128, 0.014, mat.darkMetal(), 48);
    base.position.set(PAD_X, PAD_Y, 0);
    r.add(base);
    const hub = cylinder(0.022, 0.026, 0.03, mat.chrome(), 24);
    hub.position.set(PAD_X, PAD_Y, 0.014);
    r.add(hub);
    for (const d of L.DIRS) this.buildButton(d);
    const fl = label("DIRECT", { size: 0.03, tracking: 0.3 });
    fl.position.set(PAD_X, PAD_Y - 0.155, 0.001);
    r.add(fl);

    this.draw();
  }

  private buildButton(d: L.Dir) {
    const b = button({ shape: "round", w: 0.056, h: 0.056, depth: 0.03, color: 0x23272d, label: d, labelSize: 0.036, labelColor: "#f4f1e8" });
    const [dx, dy] = PAD[d];
    b.mesh.position.set(PAD_X + dx, PAD_Y + dy, 0.014);
    b.cap.add(hitBox(0.075, 0.075, 0.05));
    this.root.add(b.mesh);
    this.buttons[d] = b;
    this.interact(b.cap, {
      enabled: () => !this.solved && !this.busy,
      down: () => {
        b.setPressed(true);
        this.env.sfx("push_button", { volume: 0.7, rate: 1.05 });
      },
      up: () => {
        b.setPressed(false);
        this.fly(d);
      },
    });
  }

  private fly(d: L.Dir) {
    const err = L.checkMove(this.s, this.pos, d);
    if (err) {
      this.bump(d);
      this.strike(err);
      return;
    }
    this.pos = L.step(this.pos, d);
    this.trail.push({ ...this.pos });
    this.env.sfx("whoosh_soft", { volume: 0.35, rate: 1.3 });
    void this.tweens.to(this.ac, "x", this.pos.x, 0.22, Easing.outCubic);
    void this.tweens.to(this.ac, "y", this.pos.y, 0.22, Easing.outCubic);
    if (L.sameCell(this.pos, this.s.dest)) void this.arrive();
  }

  private async bump(d: L.Dir) {
    this.wall = { a: { ...this.pos }, dir: d, t: 1.4 };
    this.env.sfx("keypad_beep", { rate: 0.45, volume: 0.6 });
    const [dx, dy] = d === "E" ? [1, 0] : d === "W" ? [-1, 0] : d === "S" ? [0, 1] : [0, -1];
    const home = { ...this.pos };
    void this.tweens.run(0.2, (t) => {
      this.restrLamp.set(1 - t * 0.2);
    });
    await this.tweens.run(0.35, (t) => {
      const k = Math.sin(t * Math.PI) * 0.28;
      this.ac.x = home.x + dx * k;
      this.ac.y = home.y + dy * k;
    });
    this.ac.x = this.pos.x;
    this.ac.y = this.pos.y;
    // blink the lamp a few times
    for (let i = 0; i < 3; i++) {
      this.restrLamp.set(i % 2 ? 1 : 0.15);
      await this.tweens.wait(0.12);
    }
    this.restrLamp.set(0);
  }

  private async arrive() {
    this.busy = true;
    await this.tweens.wait(0.24);
    this.env.sfx("seatbelt_chime", { volume: 0.5 });
    for (let i = 0; i < 3; i++) {
      this.wptLamp.set(1);
      this.capture = 1;
      await this.tweens.wait(0.14);
      this.wptLamp.set(0.2);
      await this.tweens.wait(0.1);
    }
    this.wptLamp.set(1);
    this.pass();
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    this.time += dt;
    this.acc += dt;
    if (this.wall) {
      this.wall.t -= dt;
      if (this.wall.t <= 0) this.wall = null;
    }
    this.capture = Math.max(0, this.capture - dt * 1.5);
    if (this.acc >= 1 / 30) {
      this.acc = 0;
      this.draw();
    }
  }

  // --- ND drawing ------------------------------------------------------------

  private cellPx(x: number, y: number): [number, number] {
    const c = this.nd.width / 2;
    return [c + (x - 2.5) * PITCH, c + (y - 2.5) * PITCH];
  }

  private draw() {
    const scr = this.nd;
    const { ctx: c, width: W } = scr;
    const C = W / 2;
    scr.clear();
    c.save();

    // Compass rose
    const R = C - 18;
    c.strokeStyle = "#e8eef8";
    c.lineCap = "round";
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      const len = deg % 30 === 0 ? 22 : deg % 10 === 0 ? 15 : 8;
      c.lineWidth = deg % 10 === 0 ? 3 : 2;
      c.globalAlpha = deg % 10 === 0 ? 0.9 : 0.55;
      c.beginPath();
      c.moveTo(C + Math.cos(a) * R, C + Math.sin(a) * R);
      c.lineTo(C + Math.cos(a) * (R - len), C + Math.sin(a) * (R - len));
      c.stroke();
    }
    c.globalAlpha = 0.35;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(C, C, R, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
    c.font = `600 30px ${FONTS.mono}`;
    c.fillStyle = "#e8eef8";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let deg = 0; deg < 360; deg += 30) {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      const txt = deg === 0 ? "36" : String(deg / 10);
      c.save();
      c.translate(C + Math.cos(a) * (R - 42), C + Math.sin(a) * (R - 42));
      c.rotate(a + Math.PI / 2);
      c.fillText(txt, 0, 0);
      c.restore();
    }
    // lubber line / heading pointer at the top
    c.fillStyle = "#ffd21a";
    c.beginPath();
    c.moveTo(C, 30);
    c.lineTo(C - 14, 4);
    c.lineTo(C + 14, 4);
    c.closePath();
    c.fill();

    // Corner readouts (decoration)
    c.font = `500 26px ${FONTS.mono}`;
    c.textAlign = "left";
    c.fillStyle = "#7df59a";
    c.fillText("GS 284", 16, 26);
    c.fillText("TAS 301", 16, 56);
    c.textAlign = "right";
    c.fillStyle = "#ff5ad8";
    c.fillText("KAREN", W - 16, 26);
    c.fillStyle = "#e8eef8";
    c.fillText("TRK 360", W - 16, 56);
    c.textAlign = "left";
    c.fillStyle = "#7df59a";
    c.fillText("MAP", 16, W - 26);
    c.textAlign = "right";
    c.fillStyle = "#e8eef8";
    c.fillText("TERR OFF", W - 16, W - 26);

    // Coordinate labels
    c.font = `700 44px ${FONTS.label}`;
    c.fillStyle = "#9fdcff";
    c.textAlign = "center";
    for (let i = 0; i < 6; i++) {
      const [x] = this.cellPx(i, 0);
      c.fillText(L.COLS[i], x, this.cellPx(0, 0)[1] - 46);
      const [, y] = this.cellPx(0, i);
      c.fillText(String(i + 1), this.cellPx(0, 0)[0] - 48, y + 2);
    }

    // Grid dots
    c.fillStyle = "#c9d3e2";
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 6; x++) {
        const [px, py] = this.cellPx(x, y);
        c.beginPath();
        c.arc(px, py, 6, 0, Math.PI * 2);
        c.fill();
      }

    // VOR rings
    c.strokeStyle = "#3ff0ff";
    c.shadowColor = "#3ff0ff";
    c.shadowBlur = 12;
    c.lineWidth = 5;
    for (const rs of L.MAPS[this.s.map].rings) {
      const rc = L.parseCell(rs);
      const [px, py] = this.cellPx(rc.x, rc.y);
      c.beginPath();
      c.arc(px, py, 26, 0, Math.PI * 2);
      c.stroke();
    }
    c.shadowBlur = 0;

    // Route trail (magenta)
    c.strokeStyle = "#ff45d6";
    c.shadowColor = "#ff45d6";
    c.shadowBlur = 10;
    c.lineWidth = 6;
    c.lineJoin = "round";
    c.beginPath();
    this.trail.forEach((p, i) => {
      const [px, py] = this.cellPx(p.x, p.y);
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    });
    const [ax, ay] = this.cellPx(this.ac.x, this.ac.y);
    if (this.trail.length) c.lineTo(ax, ay);
    c.stroke();

    // Destination triangle
    const [dx, dy] = this.cellPx(this.s.dest.x, this.s.dest.y);
    const pulse = 1 + 0.08 * Math.sin(this.time * 5) + this.capture * 0.6;
    c.fillStyle = "#ff45d6";
    c.shadowBlur = 16 + this.capture * 30;
    c.beginPath();
    c.moveTo(dx, dy - 24 * pulse);
    c.lineTo(dx - 21 * pulse, dy + 14 * pulse);
    c.lineTo(dx + 21 * pulse, dy + 14 * pulse);
    c.closePath();
    c.fill();
    c.shadowBlur = 0;

    // Restricted boundary flash
    if (this.wall) {
      const w = this.wall;
      const k = Math.max(0, Math.min(1, w.t)) * (0.6 + 0.4 * Math.sin(this.time * 30));
      const [cx, cy] = this.cellPx(w.a.x, w.a.y);
      const h = PITCH / 2;
      c.strokeStyle = `rgba(255,42,31,${k})`;
      c.shadowColor = "#ff2a1f";
      c.shadowBlur = 24;
      c.lineWidth = 10;
      c.beginPath();
      if (w.dir === "E" || w.dir === "W") {
        const x = cx + (w.dir === "E" ? h : -h);
        c.moveTo(x, cy - h);
        c.lineTo(x, cy + h);
      } else {
        const y = cy + (w.dir === "S" ? h : -h);
        c.moveTo(cx - h, y);
        c.lineTo(cx + h, y);
      }
      c.stroke();
      c.fillStyle = `rgba(255,42,31,${0.12 * k})`;
      c.fillRect(0, 0, W, W);
      c.shadowBlur = 0;
    }

    // Aircraft symbol (heading-up)
    c.save();
    c.translate(ax, ay);
    c.strokeStyle = "#ffd21a";
    c.shadowColor = "#ffd21a";
    c.shadowBlur = 12;
    c.lineWidth = 7;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, -24); c.lineTo(0, 22); // fuselage
    c.moveTo(-24, -4); c.lineTo(24, -4); // wings
    c.moveTo(-10, 18); c.lineTo(10, 18); // tail
    c.stroke();
    c.restore();

    c.restore();
    scanlines(scr, 0.12);
    scr.update();
  }

  debugSolution() {
    return L.solutionText(this.s, this.pos);
  }

  async debugSolve() {
    if (this.solved || this.busy) return;
    for (const d of L.route(this.s.map, this.pos, this.s.dest)) {
      const b = this.buttons[d];
      b.setPressed(true);
      this.env.sfx("push_button", { volume: 0.7 });
      await this.tweens.wait(0.08);
      b.setPressed(false);
      this.fly(d);
      await this.tweens.wait(0.2);
    }
  }
}
