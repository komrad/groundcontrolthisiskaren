import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { FONTS, hitBox, knob, label, led, mat, plate, screen, screenText, scanlines, slab, cylinder, type Led, type Screen } from "../../render/kit";
import * as L from "./logic";
import { drawSymbol } from "./symbols";

const INK: Record<L.KeyColor, string> = { green: "#46ff7c", amber: "#ffae1f", magenta: "#ff45d6" };
const KEY_XY: [number, number][] = [[-0.27, 0.14], [0.05, 0.14], [-0.27, -0.18], [0.05, -0.18]];
const FACE = 0.232;
const PX = 384;

interface KeyView {
  cap: THREE.Group;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  rim: THREE.MeshStandardMaterial;
  accepted: boolean;
  /** 0..1 red strike flash. */
  flash: number;
  /** 0..1 white acceptance flash. */
  ack: number;
  phase: number;
}

export default class WeatherRadar extends GameModule {
  static meta: ModuleMeta = { id: "wx", name: "WEATHER RADAR", kind: "regular", difficulty: 2 };

  private s!: L.WxState;
  private keys: KeyView[] = [];
  private pressed: number[] = [];
  private seqLeds: Led[] = [];
  private scope!: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture };
  private rng!: Screen;
  private gainKnob!: THREE.Object3D;
  private gain = 3;
  private scopeFlash = 0;
  private scopeFlashColor = "#ff2a1f";
  private blips: { a: number; r: number; life: number; big?: boolean }[] = [];
  private busy = false;
  private redrawAcc = 1;
  private time = 0;

  build() {
    this.s = L.generate(this.env.rng);
    const r = this.root;

    // Key bank backing plate with a painted radar-green pinstripe
    const back = plate(0.64, 0.66, mat.darkMetal(), 0.018);
    back.position.set(-0.11, -0.02, 0);
    r.add(back);
    const stripe = slab(0.6, 0.006, 0.002, 0.001, mat.glow(0x1f7a3a, 0.6));
    stripe.position.set(-0.11, -0.02, 0.018);
    r.add(stripe);

    this.s.keys.forEach((k, i) => this.buildKey(i, k));

    this.buildSidePanel();
  }

  private buildKey(i: number, _k: L.WxKey) {
    const [x, y] = KEY_XY[i];
    const g = new THREE.Group();
    g.position.set(x, y, 0.018);
    // housing + dark well
    g.add(slab(0.295, 0.295, 0.028, 0.022, mat.bezel()));
    const well = slab(0.27, 0.27, 0.004, 0.01, mat.rubber());
    well.position.z = 0.028;
    g.add(well);
    // glowing rim (visible as a sliver around the cap)
    const rim = new THREE.MeshStandardMaterial({ color: 0x0a0f0c, emissive: 0x46ff7c, emissiveIntensity: 0, roughness: 0.4 });
    const rimMesh = slab(0.268, 0.268, 0.012, 0.012, rim);
    rimMesh.position.z = 0.03;
    g.add(rimMesh);

    const cap = new THREE.Group();
    cap.position.z = 0.03;
    cap.add(slab(0.256, 0.256, 0.034, 0.016, mat.plastic()));
    // inner screen bezel
    const inner = slab(FACE + 0.012, FACE + 0.012, 0.004, 0.006, mat.bezel());
    inner.position.z = 0.034;
    cap.add(inner);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PX;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(FACE, FACE), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.z = 0.0385;
    cap.add(face);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(FACE, FACE), mat.glass());
    glass.position.z = 0.041;
    glass.renderOrder = 3;
    cap.add(glass);
    const hit = hitBox(0.28, 0.28, 0.08);
    cap.add(hit);
    g.add(cap);
    this.root.add(g);

    const view: KeyView = { cap, ctx, tex, rim, accepted: false, flash: 0, ack: 0, phase: i * 1.7 };
    this.keys.push(view);

    this.interact(cap, {
      enabled: () => !this.solved && !this.busy && !view.accepted,
      down: () => {
        this.env.sfx("push_button", { volume: 0.8, rate: 0.95 + i * 0.04 });
        void this.tweens.to(cap.position, "z", 0.016, 0.06, Easing.outQuad);
      },
      up: () => {
        void this.tweens.to(cap.position, "z", 0.03, 0.22, Easing.outBack);
        this.press(i);
      },
    });
  }

  private buildSidePanel() {
    const r = this.root;
    const cx = 0.335;

    // Round sweep scope
    const scopeY = 0.165;
    const ring = cylinder(0.1, 0.106, 0.026, mat.bezel(), 48);
    ring.position.set(cx, scopeY, 0);
    r.add(ring);
    const chromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.091, 0.005, 10, 48), mat.darkMetal());
    chromeRing.position.set(cx, scopeY, 0.026);
    r.add(chromeRing);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.088, 48), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(cx, scopeY, 0.0265);
    r.add(face);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.088, 48), mat.glass());
    glass.position.set(cx, scopeY, 0.029);
    glass.renderOrder = 3;
    r.add(glass);
    this.scope = { ctx, tex };
    const scan = label("SCAN", { size: 0.03, tracking: 0.25, color: "#9fe8b0" });
    scan.position.set(cx, 0.3, 0.001);
    r.add(scan);

    // Sequence LEDs
    for (let i = 0; i < 4; i++) {
      const l = led(0x46ff7c, 0.015);
      l.mesh.position.set(cx - 0.075 + i * 0.05, 0.03, 0);
      r.add(l.mesh);
      this.seqLeds.push(l);
    }
    const seq = label("SEQ", { size: 0.03, tracking: 0.25 });
    seq.position.set(cx, -0.012, 0.001);
    r.add(seq);

    // Range readout
    this.rng = screen(0.19, 0.06, "amber", 1400);
    this.rng.mesh.position.set(cx, -0.085, 0);
    r.add(this.rng.mesh);

    // Gain knob (only changes the scope brightness)
    const k = knob({ radius: 0.042, height: 0.04, color: 0x2a2f36 });
    k.mesh.position.set(cx, -0.235, 0);
    r.add(k.mesh);
    this.gainKnob = k.spinner;
    k.spinner.rotation.z = this.gainAngle();
    const hit = hitBox(0.11, 0.11, 0.07);
    k.spinner.add(hit);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + 1.2 - (i * 2.4) / 4;
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.005, 0.016), new THREE.MeshBasicMaterial({ color: 0xe8e4da, toneMapped: false }));
      tick.position.set(cx + Math.cos(a) * 0.078, -0.235 + Math.sin(a) * 0.078, 0.002);
      tick.rotation.z = a - Math.PI / 2;
      r.add(tick);
    }
    const gl = label("GAIN", { size: 0.032, tracking: 0.2 });
    gl.position.set(cx, -0.345, 0.001);
    r.add(gl);
    this.interact(k.spinner, {
      enabled: () => !this.solved,
      down: () => {
        this.gain = this.gain >= 5 ? 1 : this.gain + 1;
        this.env.sfx("knob_detent", { rate: 0.9 + this.gain * 0.05 });
        void this.tweens.to(this.gainKnob.rotation, "z", this.gainAngle(), 0.18, Easing.outBack);
      },
    });

    this.drawRange();
  }

  private gainAngle() {
    // gain 1 = far left, 5 = far right (pointer starts pointing up)
    return 1.2 - ((this.gain - 1) * 2.4) / 4;
  }

  private drawRange() {
    const s = this.rng;
    s.clear();
    const done = this.solved;
    screenText(s, done ? "WX CLEAR" : "RNG 40", s.width / 2, s.height / 2 + 2, { size: 44, color: done ? "#6dff9a" : undefined });
    scanlines(s, 0.2);
    s.update();
  }

  // --- input ---------------------------------------------------------------

  private press(i: number) {
    const err = L.checkPress(this.s, this.pressed, i);
    const view = this.keys[i];
    if (err) {
      this.env.sfx("keypad_beep", { rate: 0.5, volume: 0.6 });
      view.flash = 1;
      this.scopeFlash = 1;
      this.scopeFlashColor = "#ff2a1f";
      this.shake(view);
      this.strike(err);
      return;
    }
    this.pressed.push(i);
    view.accepted = true;
    view.ack = 1;
    this.env.sfx("keypad_beep", { rate: 1 + this.pressed.length * 0.12, volume: 0.7 });
    const l = this.seqLeds[this.pressed.length - 1];
    void this.tweens.run(0.35, (t) => l.set(1 + (1 - t) * 1.5));
    this.blips.push({ a: Math.random() * Math.PI * 2, r: 0.3 + Math.random() * 0.5, life: 1.4, big: true });
    void this.tweens.to(view.rim, "emissiveIntensity", 2.2, 0.25, Easing.outCubic);
    if (this.pressed.length === 4) void this.succeed();
  }

  private async shake(view: KeyView) {
    view.rim.emissive.set(0xff2a1f);
    view.rim.emissiveIntensity = 3;
    await this.tweens.run(0.45, (t) => {
      view.cap.position.x = Math.sin(t * Math.PI * 9) * 0.008 * (1 - t);
    });
    view.cap.position.x = 0;
    view.rim.emissive.set(0x46ff7c);
    void this.tweens.to(view.rim, "emissiveIntensity", view.accepted ? 2.2 : 0, 0.3);
  }

  private async succeed() {
    this.busy = true;
    await this.tweens.wait(0.25);
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < 4; i++) {
        this.keys[i].ack = 1;
        this.env.sfx("keypad_beep", { rate: 1.6 + i * 0.1, volume: 0.4 });
        await this.tweens.wait(0.09);
      }
    }
    this.scopeFlash = 1;
    this.scopeFlashColor = "#6dff9a";
    this.pass();
    this.drawRange();
  }

  // --- drawing ---------------------------------------------------------------

  update(dt: number, t: number) {
    super.update(dt, t);
    this.time += dt;
    this.redrawAcc += dt;
    for (const k of this.keys) {
      k.flash = Math.max(0, k.flash - dt * 1.6);
      k.ack = Math.max(0, k.ack - dt * 2.5);
    }
    this.scopeFlash = Math.max(0, this.scopeFlash - dt * 1.2);
    if (this.redrawAcc < 1 / 30) return;
    this.redrawAcc = 0;
    this.keys.forEach((k, i) => this.drawKey(k, i));
    this.drawScope();
  }

  private drawKey(k: KeyView, i: number) {
    const c = k.ctx;
    const key = this.s.keys[i];
    const t = this.time;
    c.save();
    c.fillStyle = k.accepted ? "#041a0c" : "#020906";
    c.fillRect(0, 0, PX, PX);
    const grd = c.createRadialGradient(PX / 2, PX / 2, 10, PX / 2, PX / 2, PX * 0.72);
    grd.addColorStop(0, "rgba(40,255,120,0.07)");
    grd.addColorStop(1, "rgba(0,0,0,0.5)");
    c.fillStyle = grd;
    c.fillRect(0, 0, PX, PX);

    // weather-radar fan from the bottom centre
    const ox = PX / 2, oy = PX + 30;
    c.strokeStyle = "rgba(70,255,124,0.16)";
    c.lineWidth = 2;
    for (const rr of [130, 230, 330]) {
      c.beginPath();
      c.arc(ox, oy, rr, Math.PI * 1.17, Math.PI * 1.83);
      c.stroke();
    }
    for (const a of [-60, -30, 0, 30, 60]) {
      const ang = -Math.PI / 2 + (a * Math.PI) / 180;
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ox + Math.cos(ang) * 420, oy + Math.sin(ang) * 420);
      c.stroke();
    }
    // sweeping beam (back and forth)
    const sweep = -Math.PI / 2 + Math.sin(t * 0.9 + k.phase) * 1.05;
    for (let j = 0; j < 10; j++) {
      const a = sweep - Math.cos(t * 0.9 + k.phase) * j * 0.025;
      c.strokeStyle = `rgba(70,255,124,${0.2 * (1 - j / 10)})`;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ox + Math.cos(a) * 440, oy + Math.sin(a) * 440);
      c.stroke();
    }

    // the symbol
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.3 + k.phase);
    drawSymbol(c, key.symbol, PX / 2, PX / 2 - 6, 270, INK[key.color], pulse + k.ack * 2);

    // accepted frame
    if (k.accepted || k.ack > 0) {
      c.strokeStyle = `rgba(200,255,220,${0.55 + 0.45 * k.ack})`;
      c.shadowColor = "#46ff7c";
      c.shadowBlur = 18;
      c.lineWidth = 12;
      c.strokeRect(10, 10, PX - 20, PX - 20);
      c.shadowBlur = 0;
      c.font = `700 30px ${FONTS.mono}`;
      c.fillStyle = "#c8ffdc";
      c.textAlign = "right";
      c.fillText("ACK", PX - 26, 50);
    }
    if (k.flash > 0) {
      c.fillStyle = `rgba(255,30,20,${0.45 * k.flash})`;
      c.fillRect(0, 0, PX, PX);
      c.strokeStyle = `rgba(255,60,40,${k.flash})`;
      c.lineWidth = 16;
      c.strokeRect(8, 8, PX - 16, PX - 16);
    }
    // corner brackets + scanlines
    c.strokeStyle = "rgba(160,255,190,0.35)";
    c.lineWidth = 4;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const bx = sx > 0 ? 22 : PX - 22, by = sy > 0 ? 22 : PX - 22;
      c.beginPath();
      c.moveTo(bx, by + sy * 26);
      c.lineTo(bx, by);
      c.lineTo(bx + sx * 26, by);
      c.stroke();
    }
    c.fillStyle = "rgba(0,0,0,0.22)";
    for (let y = 0; y < PX; y += 4) c.fillRect(0, y, PX, 2);
    c.restore();
    k.tex.needsUpdate = true;
  }

  private drawScope() {
    const c = this.scope.ctx;
    const S = 320, R = S / 2;
    const t = this.time;
    c.save();
    const g = this.gain / 5;
    const bg = c.createRadialGradient(R, R, 0, R, R, R);
    bg.addColorStop(0, `rgba(10,${40 + 30 * g},20,1)`);
    bg.addColorStop(1, "#010703");
    c.fillStyle = bg;
    c.fillRect(0, 0, S, S);
    c.translate(R, R);
    c.strokeStyle = `rgba(70,255,124,${0.25 + 0.2 * g})`;
    c.lineWidth = 3;
    for (const rr of [0.33, 0.66, 0.97]) {
      c.beginPath();
      c.arc(0, 0, rr * R, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R);
    c.stroke();
    // rotating sweep with fading wedge
    const a = t * 1.6;
    for (let j = 0; j < 24; j++) {
      c.fillStyle = `rgba(70,255,124,${(0.3 + 0.25 * g) * (1 - j / 24) ** 1.5})`;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, R, a - (j + 1) * 0.03, a - j * 0.03);
      c.closePath();
      c.fill();
    }
    // ambient weather returns
    if (Math.random() < 0.08 * g) this.blips.push({ a: a, r: 0.2 + Math.random() * 0.75, life: 1 });
    this.blips = this.blips.filter((b) => (b.life -= 1 / 30) > 0);
    for (const b of this.blips) {
      const col = b.big ? `rgba(220,255,230,${b.life / 1.4})` : `rgba(255,174,31,${0.8 * b.life * g})`;
      c.fillStyle = col;
      c.shadowColor = col;
      c.shadowBlur = 10;
      c.beginPath();
      c.arc(Math.cos(b.a) * b.r * R, Math.sin(b.a) * b.r * R, b.big ? 12 : 5 + 4 * g, 0, Math.PI * 2);
      c.fill();
    }
    c.shadowBlur = 0;
    if (this.solved) {
      c.fillStyle = "rgba(70,255,124,0.18)";
      c.beginPath();
      c.arc(0, 0, R, 0, Math.PI * 2);
      c.fill();
    }
    if (this.scopeFlash > 0) {
      c.globalAlpha = this.scopeFlash * 0.6;
      c.fillStyle = this.scopeFlashColor;
      c.beginPath();
      c.arc(0, 0, R, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }
    c.restore();
    this.scope.tex.needsUpdate = true;
  }

  debugSolution() {
    return L.solutionText(this.s) + (this.pressed.length ? `  [${this.pressed.length}/4 accepted]` : "");
  }

  async debugSolve() {
    if (this.solved || this.busy) return;
    const { order } = L.solve(this.s);
    for (const i of order.slice(this.pressed.length)) {
      const cap = this.keys[i].cap;
      this.env.sfx("push_button", { volume: 0.8 });
      await this.tweens.to(cap.position, "z", 0.016, 0.06);
      void this.tweens.to(cap.position, "z", 0.03, 0.22, Easing.outBack);
      this.press(i);
      await this.tweens.wait(0.25);
    }
  }
}
