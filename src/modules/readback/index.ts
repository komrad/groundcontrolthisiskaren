import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import {
  COLORS, FONTS, button, cylinder, hitBox, label, led, mat, plate, scanlines, screen, screenText, screw, slab,
  type Button, type Led, type Screen,
} from "../../render/kit";
import * as L from "./logic";

/** Key centres in POSITIONS order (TL, TR, ML, MR, BL, BR). */
const KEY_W = 0.34;
const KEY_H = 0.1;
const KEY_D = 0.045;
const COLS = [-0.195, 0.195];
const ROWS = [-0.05, -0.192, -0.334];

type ScreenMode = "msg" | "ack" | "error" | "closed" | "connect";

export default class DatalinkReadback extends GameModule {
  static meta: ModuleMeta = { id: "readback", name: "DATALINK READBACK", kind: "regular", difficulty: 3 };

  private stage = 1;
  private s!: L.ReadbackStage;
  private scr!: Screen;
  private faceMat!: THREE.MeshBasicMaterial;
  private keys: Button[] = [];
  private keyRest: number[] = [];
  private leds: Led[] = [];
  private busy = true;
  private mode: ScreenMode = "connect";
  /** Number of message characters revealed (typing effect). */
  private typed = 0;
  private cursorOn = false;
  private flicker = 0;
  private shake = { x: 0 };

  build() {
    const r = this.root;
    this.s = L.rollStage(this.env.rng);

    // Main datalink unit: layered plates with a raised bezel strip
    const unit = plate(0.88, 0.77, mat.paint(0x30353c, 0.55), 0.022);
    unit.position.set(0, -0.055, 0);
    r.add(unit);
    const keyBed = slab(0.84, 0.46, 0.01, 0.02, mat.paint(0x1d2025, 0.7));
    keyBed.position.set(0, -0.19, 0.022);
    r.add(keyBed);
    const bezelTop = slab(0.84, 0.29, 0.012, 0.02, mat.paint(0x24282e, 0.5));
    bezelTop.position.set(0, 0.185, 0.022);
    r.add(bezelTop);

    // Green phosphor screen
    this.scr = screen(0.6, 0.21, "green", 1400);
    this.scr.mesh.position.set(-0.07, 0.19, 0.034);
    r.add(this.scr.mesh);
    this.faceMat = (this.scr.mesh.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    // Satin anti-glare glass so the specular hotspot does not wash out the message
    const glass = this.scr.mesh.children[2] as THREE.Mesh;
    const satin = (glass.material as THREE.MeshPhysicalMaterial).clone();
    satin.roughness = 0.55;
    satin.clearcoatRoughness = 0.6;
    satin.opacity = 0.12;
    glass.material = satin;
    const tag = label("CPDLC  ·  VHF DATA LINK", { size: 0.03, weight: 700, tracking: 0.18, color: "#7fd8a0", align: "left" });
    tag.position.set(-0.4, 0.043, 0.035);
    r.add(tag);

    // Message progress lights
    const msgLbl = label("MSG", { size: 0.03, weight: 700, tracking: 0.2, color: "#b9c2b5" });
    msgLbl.position.set(0.345, 0.29, 0.035);
    r.add(msgLbl);
    for (let i = 0; i < L.STAGES; i++) {
      const y = 0.235 - i * 0.07;
      const socket = cylinder(0.034, 0.036, 0.008, mat.darkMetal());
      socket.position.set(0.33, y, 0.034);
      r.add(socket);
      const l = led(COLORS.green, 0.021);
      l.mesh.position.set(0.33, y, 0.042);
      r.add(l.mesh);
      this.leds.push(l);
      const n = label(String(i + 1), { size: 0.032, weight: 700, color: "#dfe6da" });
      n.position.set(0.395, y, 0.035);
      r.add(n);
    }

    // Six response keys
    L.POSITIONS.forEach((_, i) => {
      const x = COLS[i % 2];
      const y = ROWS[Math.floor(i / 2)];
      const b = button({
        w: KEY_W, h: KEY_H, depth: KEY_D, color: 0x48515c, labelColor: "#ffffff", labelSize: 0.038,
        backlit: true, glowColor: COLORS.green,
      });
      b.mesh.position.set(x, y, 0.032);
      // Little green "armed" strip on each key housing
      const strip = slab(0.05, 0.008, 0.004, 0.002, mat.glow(COLORS.green, 0.6));
      strip.position.set(-KEY_W / 2 + 0.04, KEY_H / 2 + 0.006, 0.02);
      b.mesh.add(strip);
      const hb = hitBox(KEY_W, KEY_H, 0.08);
      b.cap.add(hb);
      r.add(b.mesh);
      this.keys.push(b);
      this.keyRest.push(b.cap.position.z);
      this.interact(b.cap, {
        enabled: () => !this.solved && !this.busy,
        down: () => this.press(i),
      });
    });
    this.labelKeys();

    // Corner screws on the key bed
    for (const [sx, sy] of [[-0.4, -0.4], [0.4, -0.4]]) {
      const s = screw(0.014);
      s.position.set(sx, sy, 0.032);
      r.add(s);
    }

    void this.connect();
  }

  private labelKeys() {
    this.keys.forEach((b, i) => b.setLabel(this.s.keys[i]));
  }

  // ---------------------------------------------------------------------------
  // Screen
  // ---------------------------------------------------------------------------

  private draw() {
    const scr = this.scr;
    const { ctx, width: W, height: H } = scr;
    scr.clear();
    const ink = scr.ink;
    const dim = "#2f8f4c";
    // Header line
    screenText(scr, "ATC UPLINK", 22, 32, { size: 34, align: "left", color: dim, glow: 4 });
    screenText(scr, `MSG ${this.stage}/${L.STAGES}`, W - 22, 32, { size: 34, align: "right", color: dim, glow: 4 });
    ctx.save();
    ctx.strokeStyle = dim;
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 60, W - 32, H - 76);
    ctx.restore();
    const cy = 60 + (H - 76) / 2;

    if (this.mode === "msg") {
      const word = this.s.display;
      const shown = word.slice(0, this.typed);
      const size = Math.min(128, (W - 90) / Math.max(1, word.length * 0.56));
      ctx.save();
      ctx.font = `400 ${size}px ${FONTS.mono}`;
      const fullW = ctx.measureText(word).width;
      const shownW = ctx.measureText(shown).width;
      ctx.restore();
      const x0 = W / 2 - fullW / 2;
      if (shown) screenText(scr, shown, x0, cy + 4, { size, align: "left", glow: 18, color: ink });
      if (this.cursorOn && this.typed < word.length) {
        ctx.save();
        ctx.fillStyle = ink;
        ctx.shadowColor = ink;
        ctx.shadowBlur = 12;
        ctx.fillRect(x0 + shownW + 4, cy - size * 0.38, size * 0.45, size * 0.78);
        ctx.restore();
      }
    } else if (this.mode === "ack") {
      screenText(scr, "ACK", W / 2, cy - 30, { size: 64, glow: 16 });
      screenText(scr, "RESPONSE LOGGED", W / 2, cy + 40, { size: 38, color: dim, glow: 6 });
    } else if (this.mode === "error") {
      ctx.save();
      ctx.fillStyle = ink;
      ctx.shadowColor = ink;
      ctx.shadowBlur = 20;
      ctx.fillRect(40, cy - 56, W - 80, 112);
      ctx.restore();
      screenText(scr, "READBACK ERROR", W / 2, cy, { size: 64, color: scr.bg, glow: 0 });
    } else if (this.mode === "closed") {
      screenText(scr, "LOGOFF", W / 2, cy - 30, { size: 72, glow: 18 });
      screenText(scr, "HAVE A NICE DAY. OR DON'T.", W / 2, cy + 44, { size: 32, color: dim, glow: 6 });
    } else {
      screenText(scr, "CONNECTING" + ".".repeat(1 + (Math.floor(this.typed) % 3)), W / 2, cy, { size: 48, color: dim, glow: 8 });
    }
    scanlines(scr, 0.2);
    scr.update();
  }

  /** Type the current message onto the screen, character by character. */
  private async typeMessage() {
    this.mode = "msg";
    this.typed = 0;
    this.cursorOn = true;
    this.env.sfx("radio_squelch_on", { volume: 0.35, rate: 1.2 });
    this.draw();
    const word = this.s.display;
    for (let i = 1; i <= word.length; i++) {
      await this.tweens.wait(0.055);
      this.typed = i;
      this.env.sfx("keypad_beep", { volume: 0.12, rate: 1.6 + (i % 3) * 0.08 });
      this.draw();
    }
    await this.tweens.wait(0.08);
    this.cursorOn = false;
    this.draw();
  }

  private async connect() {
    this.busy = true;
    this.mode = "connect";
    for (let i = 0; i < 3; i++) {
      this.typed = i;
      this.draw();
      await this.tweens.wait(0.25);
    }
    this.env.sfx("radio_connect", { volume: 0.4 });
    await this.typeMessage();
    this.busy = false;
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  private async pushKey(i: number) {
    const cap = this.keys[i].cap;
    const rest = this.keyRest[i];
    this.env.sfx("push_button", { volume: 0.6 });
    this.keys[i].setLit(1.2);
    await this.tweens.to(cap.position, "z", rest - KEY_D * 0.5, 0.05, Easing.outQuad);
    this.env.sfx("keypad_beep", { volume: 0.35 });
    void this.tweens.to(cap.position, "z", rest, 0.45, Easing.outElastic);
    void this.tweens.run(0.5, (k) => this.keys[i].setLit(1.2 * (1 - k)));
  }

  private async press(i: number) {
    if (this.busy || this.solved) return;
    this.busy = true;
    await this.pushKey(i);
    const err = L.checkPress(this.s, this.env.flight, this.stage, i);
    if (err) await this.fail(err);
    else await this.advance();
  }

  private async advance() {
    const led = this.leds[this.stage - 1];
    this.mode = "ack";
    this.draw();
    this.env.sfx("radio_squelch_off", { volume: 0.4 });
    void this.tweens.run(0.5, (k) => led.set(2.2 - 1.2 * k, COLORS.green), Easing.outCubic);
    await this.tweens.wait(0.55);
    if (this.stage >= L.STAGES) {
      this.mode = "closed";
      this.draw();
      this.pass();
      return;
    }
    this.stage++;
    this.s = L.rollStage(this.env.rng);
    await this.reKey();
    await this.typeMessage();
    this.busy = false;
  }

  /** Keys pop out and come back with new legends. */
  private async reKey() {
    this.keys.forEach((b, i) => {
      void this.tweens.to(b.cap.position, "z", this.keyRest[i] - KEY_D * 0.55, 0.08, Easing.inQuad);
    });
    this.env.sfx("toggle_switch", { volume: 0.3, rate: 1.4 });
    await this.tweens.wait(0.1);
    this.labelKeys();
    this.keys.forEach((b, i) => {
      void this.tweens.wait(i * 0.04).then(() => {
        this.env.sfx("knob_detent", { volume: 0.18, rate: 1.3 + i * 0.05 });
        return this.tweens.to(b.cap.position, "z", this.keyRest[i], 0.35, Easing.outBack);
      });
    });
    await this.tweens.wait(0.4);
  }

  private async fail(reason: string) {
    this.strike(reason);
    this.mode = "error";
    this.draw();
    // Judder the whole unit
    void this.tweens.run(0.45, (k) => {
      this.shake.x = Math.sin(k * Math.PI * 9) * 0.012 * (1 - k);
    });
    await this.tweens.wait(0.8);
    this.s = L.rollStage(this.env.rng);
    await this.reKey();
    await this.typeMessage();
    this.busy = false;
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    this.root.position.x = this.shake.x;
    // Phosphor flicker
    this.flicker = 0.96 + 0.04 * Math.sin(t * 57) * Math.sin(t * 13.3);
    this.faceMat.color.setScalar(this.flicker);
    // Current message light pulses amber, answered ones glow green
    // (answered lights are driven by the flash tween in advance() and then left alone)
    if (!this.solved && this.mode !== "ack") {
      const cur = this.leds[this.stage - 1];
      cur.set(0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 4)), COLORS.amber);
      for (let i = this.stage; i < L.STAGES; i++) if (this.leds[i].level !== 0) this.leds[i].set(0, COLORS.green);
    }
  }

  debugSolution() {
    return L.solutionText(this.s, this.env.flight, this.stage);
  }

  async debugSolve() {
    while (!this.solved) {
      if (this.busy) {
        await this.tweens.wait(0.1);
        continue;
      }
      await this.press(L.decide(this.s, this.env.flight, this.stage).pressIndex);
    }
  }
}
