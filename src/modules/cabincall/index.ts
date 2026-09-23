import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import {
  COLORS, FONTS, button, cylinder, hitBox, lamp, mat, plate, roundedBox, scanlines, screen, screenText, slab,
  type Button, type Lamp, type Screen,
} from "../../render/kit";
import * as L from "./logic";

const SCR_W = 0.82;
const SCR_H = 0.3;
const SCR_Y = 0.005;
const BTN_Y = -0.315;
const KEY_INK = "#ffe36a";

type Mode = "idle" | "call" | "ok" | "bad" | "timeout";

interface BtnSpec {
  answer: L.Answer;
  x: number;
  color: number;
  glow: number;
  ink: string;
}

const BTNS: BtnSpec[] = [
  { answer: "YES", x: -0.285, color: 0x1f9e46, glow: COLORS.green, ink: "#0b2412" },
  { answer: "NO", x: 0, color: 0xd9261c, glow: COLORS.red, ink: "#fffaf0" },
  { answer: "STANDBY", x: 0.285, color: 0xf06a0f, glow: COLORS.amber, ink: "#2a1200" },
];

export default class CabinCall extends GameModule {
  static meta: ModuleMeta = { id: "cabincall", name: "CABIN CALL", kind: "needy", difficulty: 2 };

  private scr!: Screen;
  private callLamp!: Lamp;
  private btns: Button[] = [];
  private handset = new THREE.Group();
  private call: L.CallState | null = null;
  private last?: L.CallState;
  private mode: Mode = "idle";
  private modeT = 0;
  private busy = false;
  private frozen = false;
  private blink = 0;
  private lastDrawKey = "";

  needyDuration() {
    return 35;
  }

  build() {
    const r = this.root;

    // ---- Top row: CALL light + handset in its cradle ---------------------
    this.callLamp = lamp("CALL", COLORS.magenta, 0.17, 0.085);
    this.callLamp.mesh.position.set(-0.335, 0.262, 0);
    r.add(this.callLamp.mesh);

    const cradle = plate(0.5, 0.11, mat.darkMetal(), 0.016);
    cradle.position.set(0.125, 0.262, 0);
    r.add(cradle);
    const well = slab(0.4, 0.05, 0.006, 0.02, mat.rubber());
    well.position.set(0.125, 0.262, 0.016);
    r.add(well);
    this.buildHandset();
    this.handset.position.set(0.125, 0.262, 0.022);
    r.add(this.handset);

    // ---- Interphone screen --------------------------------------------------
    const back = plate(SCR_W + 0.06, SCR_H + 0.065, mat.plastic(), 0.012);
    back.position.set(0, SCR_Y, 0);
    r.add(back);
    this.scr = screen(SCR_W, SCR_H, "crt", 1400);
    this.scr.mesh.position.set(0, SCR_Y, 0.012);
    r.add(this.scr.mesh);

    // ---- Answer buttons -------------------------------------------------------
    const strip = slab(0.86, 0.15, 0.01, 0.015, mat.bezel());
    strip.position.set(0, BTN_Y, 0);
    r.add(strip);
    for (const spec of BTNS) {
      const b = button({
        w: 0.235, h: 0.105, depth: 0.045, color: spec.color, backlit: true, glowColor: spec.glow,
        label: spec.answer, labelSize: spec.answer === "STANDBY" ? 0.036 : 0.044, labelColor: spec.ink,
      });
      b.mesh.position.set(spec.x, BTN_Y, 0.01);
      const hb = hitBox(0.25, 0.12, 0.08);
      b.cap.add(hb);
      r.add(b.mesh);
      this.btns.push(b);
      this.interact(b.cap, {
        enabled: () => !this.frozen && !this.busy,
        down: () => {
          b.setPressed(true);
          this.env.sfx("push_button");
        },
        up: () => {
          b.setPressed(false);
          this.press(spec.answer);
        },
      });
    }
    this.draw(true);
  }

  private buildHandset() {
    const cream = new THREE.MeshStandardMaterial({ color: 0xb9ab8a, roughness: 0.65, metalness: 0 });
    const h = this.handset;
    const body = roundedBox(0.3, 0.05, 0.04, 0.02, cream);
    body.position.z = 0.03;
    h.add(body);
    for (const sx of [-1, 1]) {
      const cup = cylinder(0.038, 0.042, 0.05, cream, 28);
      cup.position.set(sx * 0.155, 0, 0.008);
      h.add(cup);
      const grille = cylinder(0.028, 0.028, 0.004, mat.darkMetal(), 24);
      grille.position.set(sx * 0.155, 0, 0.058);
      h.add(grille);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const hole = cylinder(0.004, 0.004, 0.003, mat.rubber(), 8);
        const rr = i === 0 ? 0 : 0.015;
        hole.position.set(sx * 0.155 + Math.cos(a) * rr, Math.sin(a) * rr, 0.061);
        h.add(hole);
      }
    }
    // PTT button on the grip
    const ptt = roundedBox(0.05, 0.02, 0.012, 0.004, mat.paint(0x1b1b1d));
    ptt.position.set(0, 0, 0.052);
    h.add(ptt);
  }

  // ---------------------------------------------------------------------------

  onNeedyActivate() {
    this.call = L.generate(this.env.rng, this.last);
    this.last = this.call;
    this.setMode("call");
    this.env.sfx("seatbelt_chime");
    this.blink = 0;
    // Handset rattles in its cradle.
    void this.tweens.run(0.6, (k) => {
      this.handset.position.x = 0.125 + Math.sin(k * Math.PI * 14) * 0.004 * (1 - k);
      this.handset.rotation.z = Math.sin(k * Math.PI * 10) * 0.03 * (1 - k);
    });
  }

  onNeedyDeactivate() {
    this.callLamp.set(false);
    // A handled call already switched to ok/bad; anything else is a timeout.
    if (this.mode === "call") {
      this.setMode("timeout");
      this.env.sfx("radio_squelch_off", { volume: 0.6 });
    }
  }

  private press(answer: L.Answer) {
    if (!this.needyActive || !this.call || this.mode !== "call") {
      // Nobody on the line: just a dull click.
      this.env.sfx("keypad_beep", { volume: 0.25, rate: 0.6 });
      return;
    }
    const err = L.check(this.call, this.env.flight, this.env.strikes(), answer);
    this.busy = true;
    if (err) {
      this.setMode("bad");
      this.strike(err);
      this.needyResolve();
    } else {
      this.setMode("ok");
      this.env.sfx("keypad_beep", { volume: 0.6, rate: 1.5 });
      void this.tweens.wait(0.14).then(() => this.env.sfx("keypad_beep", { volume: 0.6, rate: 2 }));
      this.needyResolve();
    }
    void this.tweens.wait(0.35).then(() => (this.busy = false));
  }

  private setMode(m: Mode) {
    this.mode = m;
    this.modeT = 0;
    this.draw(true);
  }

  // ---------------------------------------------------------------------------
  // Screen

  private draw(force = false) {
    const cursor = Math.floor(this.blink * 2) % 2 === 0;
    const key = `${this.mode}|${this.call?.request}|${this.call?.row}|${cursor}`;
    if (!force && key === this.lastDrawKey) return;
    this.lastDrawKey = key;
    const s = this.scr;
    const { ctx, width: W, height: H } = s;
    s.clear();
    const dim = "#4f8fa6";

    // Header
    ctx.fillStyle = "rgba(143,233,255,0.08)";
    ctx.fillRect(0, 0, W, 92);
    ctx.fillStyle = "rgba(143,233,255,0.35)";
    ctx.fillRect(24, 92, W - 48, 3);
    screenText(s, "CABIN INTERPHONE", 30, 48, { size: 44, align: "left", color: dim, glow: 4 });

    if (this.mode === "idle" || !this.call) {
      screenText(s, "NO CALLS", W / 2, H / 2 + 30, { size: 92, color: dim, glow: 8, font: FONTS.label, weight: 700 });
      screenText(s, "STANDING BY", W / 2, H / 2 + 110, { size: 46, color: "#2f5d6e", glow: 0 });
    } else {
      const seat = `SEAT ${L.seatText(this.call)}`;
      screenText(s, seat, W - 30, 50, { size: 66, align: "right", color: "#ffffff", glow: 14, font: FONTS.label, weight: 700 });
      if (this.mode === "call") {
        this.wrapRequest(L.requestOf(this.call).text, L.requestOf(this.call).keyword, 44, 158, W - 88, 76);
        screenText(s, "YES / NO / STANDBY ?" + (cursor ? " ▌" : "  "), W / 2, H - 38, { size: 44, color: dim, glow: 4 });
      } else if (this.mode === "ok") {
        screenText(s, "✓ THANK YOU, CAPTAIN", W / 2, H / 2 + 30, { size: 80, color: "#7dffa0", glow: 18, font: FONTS.label, weight: 700 });
        screenText(s, "CALL ENDED", W / 2, H / 2 + 110, { size: 46, color: dim, glow: 4 });
      } else if (this.mode === "bad") {
        screenText(s, "✗ SERIOUSLY, CAPTAIN?", W / 2, H / 2 + 30, { size: 80, color: "#ff5a44", glow: 18, font: FONTS.label, weight: 700 });
        screenText(s, "CALL ENDED", W / 2, H / 2 + 110, { size: 46, color: dim, glow: 4 });
      } else {
        screenText(s, "NO ANSWER — CALL DROPPED", W / 2, H / 2 + 30, { size: 72, color: "#ffb238", glow: 14, font: FONTS.label, weight: 700 });
        screenText(s, "CALL ENDED", W / 2, H / 2 + 110, { size: 46, color: dim, glow: 4 });
      }
    }
    scanlines(s, 0.16);
    s.update();
  }

  /** Word-wrapped request with the keyword highlighted. */
  private wrapRequest(text: string, keyword: string, x0: number, y0: number, maxW: number, lineH: number) {
    const { ctx } = this.scr;
    ctx.save();
    const isKey = (word: string) => word.replace(/[^A-Z-]/g, "") === keyword && /[A-Z]{2,}/.test(word);
    const fontFor = (word: string) => `${isKey(word) ? 800 : 600} 68px ${FONTS.label}`;
    const measure = (word: string) => {
      ctx.font = fontFor(word);
      return ctx.measureText(word).width;
    };
    ctx.font = fontFor("");
    const space = ctx.measureText(" ").width;
    const lines: string[][] = [[]];
    let w = 0;
    for (const word of text.split(" ")) {
      const ww = measure(word);
      if (w > 0 && w + space + ww > maxW) {
        lines.push([]);
        w = 0;
      }
      lines[lines.length - 1].push(word);
      w += (w > 0 ? space : 0) + ww;
    }
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    lines.forEach((line, i) => {
      let x = x0;
      const y = y0 + i * lineH;
      for (const word of line) {
        const key = isKey(word);
        ctx.font = fontFor(word);
        ctx.fillStyle = key ? KEY_INK : this.scr.ink;
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = key ? 16 : 8;
        ctx.fillText(word, x, y);
        x += ctx.measureText(word).width + space;
      }
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------------------

  update(dt: number, t: number) {
    super.update(dt, t);
    this.modeT += dt;
    if (this.mode === "call" && this.needyActive) {
      this.blink += dt;
      const on = (this.blink * 2.5) % 1 < 0.55;
      this.callLamp.set(on ? 1 : 0.02);
      const pulse = 0.4 + 0.2 * Math.sin(t * 6);
      for (const b of this.btns) b.setLit(pulse);
      this.draw();
    } else {
      for (const b of this.btns) b.setLit(0.08);
      if ((this.mode === "ok" || this.mode === "bad" || this.mode === "timeout") && this.modeT > 2.2) this.setMode("idle");
    }
  }

  freeze() {
    this.frozen = true;
  }

  debugSolution() {
    if (!this.needyActive || !this.call) return "No call. Nothing to do.";
    return L.solutionText(this.call, this.env.flight, this.env.strikes());
  }

  debugSolve() {
    if (!this.needyActive || !this.call) return;
    this.press(L.correctAnswer(this.call, this.env.flight, this.env.strikes()));
  }
}
