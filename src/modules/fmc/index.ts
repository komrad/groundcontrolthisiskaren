import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import {
  COLORS, FONTS, button, knob, label, lamp, mat, plate, screen, screw, slab,
  type Button, type Lamp, type Screen,
} from "../../render/kit";
import * as L from "./logic";

const COL_X = [-0.22, -0.11, 0, 0.11, 0.22];
const SCR_W = 0.62;
const SCR_H = 0.27;
const SCR_Y = 0.17;
const UP_Y = -0.03;
const DN_Y = -0.125;

const BODY = 0x2f2d2a; // warm charcoal CDU body
const KEY_LIGHT = 0xd8d3c6; // cream arrow keys
const KEY_DARK = 0x3b3e44; // grey function keys

const INK = {
  white: "#f2f4f0",
  green: "#5dff8a",
  amber: "#ffb238",
  magenta: "#ff5ce1",
  cyan: "#6fe8ff",
  dim: "#8e9a90",
};

type Msg = { text: string; color: string; until: number } | null;

export default class FmcWaypoint extends GameModule {
  static meta: ModuleMeta = { id: "fmc", name: "FMC WAYPOINT", kind: "regular", difficulty: 2 };

  private s!: L.FmcState;
  private idx: number[] = [];
  /** Per-column roll offset (-1..1) for the letter slide animation, and the letter that is rolling away. */
  private roll = [0, 0, 0, 0, 0];
  private rollFrom = ["", "", "", "", ""];
  private shakeX = 0;
  private scr!: Screen;
  private busy = false;
  private frozen = false;
  private clock = 0;
  private msg: Msg = null;
  private done = false;
  private brightness = 1;
  private dirty = true;

  private execBar!: THREE.MeshStandardMaterial;
  private execBarLevel = 1;
  private msgLamp!: Lamp;
  private execBtn!: Button;
  private brt!: THREE.Object3D;

  build() {
    this.s = L.generate(this.env.rng, this.env.flight);
    this.idx = this.s.start.slice();
    const r = this.root;

    // --- Body -----------------------------------------------------------------
    const body = slab(0.9, 0.79, 0.02, 0.03, mat.paint(BODY, 0.62));
    body.position.set(0, -0.055, 0);
    r.add(body);
    // lighter raised keyboard deck
    const deck = slab(0.86, 0.47, 0.008, 0.02, mat.paint(0x3a3834, 0.7));
    deck.position.set(0, -0.19, 0.02);
    r.add(deck);
    for (const [x, y] of [[-0.425, 0.325], [0.425, 0.325], [-0.425, -0.435], [0.425, -0.435]]) {
      const sc = screw(0.011);
      sc.position.set(x, y, 0.02);
      r.add(sc);
    }

    this.buildScreen();
    this.buildColumnKeys();
    this.buildFunctionKeys();
    this.buildExec();
    this.draw();
  }

  // ---------------------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------------------

  private buildScreen() {
    const r = this.root;
    // deep hood around the display
    const hood = slab(SCR_W + 0.1, SCR_H + 0.07, 0.03, 0.02, mat.bezel());
    hood.position.set(0, SCR_Y, 0.02);
    r.add(hood);
    this.scr = screen(SCR_W, SCR_H, "green", 1400);
    this.scr.mesh.position.set(0, SCR_Y, 0.035);
    r.add(this.scr.mesh);

    // Line select keys (decorative)
    for (const side of [-1, 1]) {
      for (const y of [0.25, 0.17, 0.09]) {
        const k = button({ w: 0.05, h: 0.034, depth: 0.018, color: KEY_DARK });
        k.mesh.position.set(side * 0.395, y, 0.02);
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.005), new THREE.MeshBasicMaterial({ color: 0xf2efe6, toneMapped: false }));
        dash.position.z = 0.019;
        k.cap.add(dash);
        r.add(k.mesh);
        this.decorKey(k, 0.75);
      }
    }
  }

  private buildColumnKeys() {
    const r = this.root;
    const triMat = new THREE.MeshBasicMaterial({ color: 0x15171a });
    COL_X.forEach((x, i) => {
      for (const dir of [1, -1] as const) {
        const k = button({ w: 0.078, h: 0.062, depth: 0.035, color: KEY_LIGHT });
        k.mesh.position.set(x, dir === 1 ? UP_Y : DN_Y, 0.028);
        const tri = new THREE.Mesh(new THREE.CircleGeometry(0.02, 3), triMat);
        tri.rotation.z = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        tri.position.set(0, dir === 1 ? -0.003 : 0.003, 0.0355);
        tri.scale.set(0.8, 1.15, 1);
        k.cap.add(tri);
        r.add(k.mesh);
        this.interact(k.cap, {
          enabled: () => !this.solved && !this.busy && !this.frozen,
          down: () => {
            this.pressAnim(k, true);
            this.env.sfx("keypad_beep", { volume: 0.55, rate: 1.05 + i * 0.04 + (dir === 1 ? 0.06 : 0) });
          },
          up: () => {
            this.pressAnim(k, false);
            this.cycle(i, dir);
          },
        });
      }
    });

    // MSG / OFST annunciators (left) and BRT knob (right)
    this.msgLamp = lamp("MSG", COLORS.amber, 0.1, 0.06);
    this.msgLamp.mesh.position.set(-0.37, UP_Y, 0.028);
    r.add(this.msgLamp.mesh);
    const ofst = lamp("OFST", COLORS.white, 0.1, 0.06);
    ofst.mesh.position.set(-0.37, DN_Y, 0.028);
    r.add(ofst.mesh);

    const bk = knob({ radius: 0.034, height: 0.035, color: 0x1f2024 });
    bk.mesh.position.set(0.37, -0.09, 0.028);
    r.add(bk.mesh);
    this.brt = bk.spinner;
    const brtLbl = label("BRT", { size: 0.03, weight: 700, color: "#cfc9ba" });
    brtLbl.position.set(0.37, -0.015, 0.029);
    r.add(brtLbl);
    this.interact(this.brt, {
      enabled: () => !this.frozen,
      down: (e) => {
        const dir = e.point.x < 0.37 ? -1 : 1;
        this.brightness = Math.max(0.45, Math.min(1, this.brightness + dir * 0.18));
        this.env.sfx("knob_detent", { volume: 0.5, rate: 1.2 });
        void this.tweens.to(this.brt.rotation, "z", this.brt.rotation.z - dir * 0.45, 0.16, Easing.outBack);
        this.dirty = true;
      },
    });
  }

  private buildFunctionKeys() {
    const r = this.root;
    const names = ["INIT\nREF", "RTE", "LEGS", "HOLD", "PROG", "FIX", "MENU", "CLR"];
    names.forEach((n, i) => {
      const x = -0.365 + (i % 4) * 0.155;
      const y = i < 4 ? -0.24 : -0.36;
      const k = button({ w: 0.12, h: 0.08, depth: 0.032, color: KEY_DARK, label: n, labelSize: n.includes("\n") ? 0.03 : 0.034 });
      k.mesh.position.set(x, y, 0.028);
      r.add(k.mesh);
      this.decorKey(k, 0.85);
    });
  }

  private buildExec() {
    const r = this.root;
    // light bar
    const barBase = slab(0.19, 0.036, 0.012, 0.006, mat.bezel());
    barBase.position.set(0.31, -0.212, 0.028);
    r.add(barBase);
    this.execBar = new THREE.MeshStandardMaterial({ color: 0x777777, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.3 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.006), this.execBar);
    bar.position.set(0.31, -0.212, 0.043);
    r.add(bar);

    // chunky EXEC key on a raised plinth
    const plinth = plate(0.22, 0.15, mat.darkMetal(), 0.012);
    plinth.position.set(0.31, -0.32, 0.028);
    r.add(plinth);
    this.execBtn = button({ w: 0.16, h: 0.095, depth: 0.05, color: 0x1a1b1e, label: "EXEC", labelSize: 0.045 });
    this.execBtn.mesh.position.set(0.31, -0.32, 0.04);
    r.add(this.execBtn.mesh);
    this.interact(this.execBtn.cap, {
      enabled: () => !this.solved && !this.busy && !this.frozen,
      down: () => {
        this.pressAnim(this.execBtn, true);
        this.env.sfx("push_button", { volume: 0.9, rate: 0.85 });
      },
      up: () => {
        this.pressAnim(this.execBtn, false);
        void this.exec();
      },
    });
  }

  /** Decorative key: moves and beeps, does nothing. */
  private decorKey(k: Button, rate: number) {
    this.interact(k.cap, {
      enabled: () => !this.frozen,
      down: () => {
        this.pressAnim(k, true);
        this.env.sfx("keypad_beep", { volume: 0.35, rate });
      },
      up: () => this.pressAnim(k, false),
    });
  }

  private pressAnim(k: Button, down: boolean) {
    const cap = k.cap;
    if (down) void this.tweens.to(cap.position, "z", 0.006, 0.05, Easing.outQuad);
    else void this.tweens.to(cap.position, "z", 0.02, 0.22, Easing.outElastic);
  }

  // ---------------------------------------------------------------------------
  // Logic glue
  // ---------------------------------------------------------------------------

  private cycle(i: number, dir: 1 | -1) {
    const col = this.s.columns[i];
    this.rollFrom[i] = col[this.idx[i]];
    this.idx[i] = (this.idx[i] + dir + col.length) % col.length;
    this.roll[i] = dir; // new letter slides in from below (up key) or above (down key)
    void this.tweens.to(this.roll, String(i), 0, 0.16, Easing.outBack);
    this.dirty = true;
  }

  private entered(): string {
    return this.idx.map((k, i) => this.s.columns[i][k]).join("");
  }

  private async exec() {
    const err = L.checkExec(this.s, this.env.flight, this.entered());
    if (err) {
      this.busy = true;
      this.strike(err);
      this.msg = { text: "NOT IN DATABASE", color: INK.amber, until: this.clock + 2.5 };
      this.msgLamp.set(true);
      // scratchpad judders, light bar flickers
      await this.tweens.run(0.45, (t) => {
        this.shakeX = Math.sin(t * 60) * 18 * (1 - t);
        this.execBarLevel = Math.sin(t * 40) > 0 ? 1 : 0.15;
        this.dirty = true;
      });
      this.shakeX = 0;
      this.execBarLevel = 1;
      this.dirty = true;
      this.busy = false;
      await this.tweens.wait(2);
      this.msgLamp.set(false);
      return;
    }
    await this.succeed();
  }

  private async succeed() {
    if (this.solved) return;
    this.busy = true;
    this.done = true;
    this.msg = { text: "EXECUTED", color: INK.green, until: Infinity };
    this.dirty = true;
    await this.tweens.to(this, "execBarLevel", 0, 0.25, Easing.inQuad);
    this.env.sfx("keypad_beep", { volume: 0.6, rate: 1.5 });
    await this.tweens.wait(0.12);
    this.env.sfx("keypad_beep", { volume: 0.6, rate: 1.9 });
    this.pass();
    this.busy = false;
  }

  // ---------------------------------------------------------------------------
  // Screen
  // ---------------------------------------------------------------------------

  private colCanvasX(x: number): number {
    return ((x + SCR_W / 2) / SCR_W) * this.scr.width;
  }

  private draw() {
    const d = this.scr;
    const { ctx, width: W, height: H } = d;
    const b = this.brightness;
    d.clear();
    ctx.save();
    ctx.globalAlpha = b;
    const txt = (t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", font = FONTS.mono) => {
      ctx.font = `400 ${size}px ${font}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillText(t, x, y);
    };
    const f = this.env.flight;
    txt("DIRECT TO", W / 2, 34, 44, INK.white, "center");
    txt("1/1", W - 22, 34, 32, INK.white, "right");
    txt("ACT RTE", 22, 80, 40, INK.dim);
    txt("NAV DATA", W - 22, 80, 40, INK.dim, "right");
    txt(`${f.origin}-${f.destination}`, 22, 122, 46, INK.green);
    txt(this.s.navData, W - 22, 122, 46, this.s.navData === "EXPIRED" ? INK.amber : INK.green, "right");
    // separator
    ctx.shadowBlur = 0;
    ctx.fillStyle = INK.dim;
    for (let x = 22; x < W - 22; x += 22) ctx.fillRect(x, 154, 12, 3);

    // scratchpad boxes + letters
    const boxW = 112, boxH = 138, top = 172;
    const letterColor = this.done ? INK.magenta : INK.white;
    this.s.columns.forEach((col, i) => {
      const cx = this.colCanvasX(COL_X[i]) + this.shakeX;
      ctx.save();
      ctx.strokeStyle = this.done ? INK.magenta : INK.cyan;
      ctx.lineWidth = 4;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8;
      ctx.strokeRect(cx - boxW / 2, top, boxW, boxH);
      ctx.font = `400 30px ${FONTS.mono}`;
      ctx.fillStyle = INK.dim;
      ctx.shadowBlur = 0;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(String(i + 1), cx - boxW / 2 + 8, top + 6);
      ctx.beginPath();
      ctx.rect(cx - boxW / 2 + 3, top + 3, boxW - 6, boxH - 6);
      ctx.clip();
      const cy = top + boxH / 2 + 6;
      const o = this.roll[i];
      txt(col[this.idx[i]], cx, cy + o * boxH, 116, letterColor, "center");
      if (Math.abs(o) > 0.001) txt(this.rollFrom[i], cx, cy + (o - Math.sign(o)) * boxH, 116, letterColor, "center");
      ctx.restore();
    });

    // bottom line
    txt("< INDEX", 22, H - 30, 32, INK.white);
    if (this.msg && this.clock < this.msg.until) {
      const blinkOn = this.msg.until === Infinity || Math.floor(this.clock * 4) % 2 === 0;
      if (blinkOn) txt(this.msg.text, W - 22, H - 30, 32, this.msg.color, "right");
    }
    ctx.restore();
    d.update();
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    this.clock += dt;
    if (this.frozen) return;
    const animating = this.roll.some((o) => Math.abs(o) > 0.0005) || (this.msg !== null && this.msg.until !== Infinity);
    if (this.msg && this.clock >= this.msg.until) this.msg = null;
    if (animating || this.dirty) {
      this.dirty = false;
      this.draw();
    }
    // EXEC light bar: gentle hum while a modification is pending
    const hum = this.done ? 1 : 0.9 + 0.1 * Math.sin(t * 3);
    this.execBar.emissiveIntensity = 1.8 * this.execBarLevel * hum;
    this.execBar.color.setScalar(0.2 + 0.4 * this.execBarLevel);
  }

  freeze() {
    this.frozen = true;
  }

  debugSolution() {
    return `${L.solutionText(this.s, this.env.flight)}\nColumns: ${this.s.columns.map((c) => c.join("")).join(" | ")}`;
  }

  debugSolve() {
    const want = L.solve(this.s, this.env.flight);
    this.idx = [...want].map((ch, i) => this.s.columns[i].indexOf(ch));
    this.dirty = true;
    void this.succeed();
  }
}
