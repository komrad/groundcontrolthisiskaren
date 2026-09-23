import * as THREE from "three";
import { GameModule, type ModuleMeta, type PointerInfo } from "../../core/Module";
import { Easing } from "../../core/tween";
import { COLORS, cylinder, hitBox, label, lamp, mat, plate, roundedBox, screw, slab, type Lamp } from "../../render/kit";
import * as L from "./logic";

const HANDLE_Y = 0.165;
const PULL_OUT = 0.1;
const TWIST_PX = 28; // drag distance that counts as a twist
const TWIST_ANGLE = 0.72;

type HandleState = "in" | "pulled" | "done";

interface HandleView {
  i: number;
  group: THREE.Group; // slides along z
  twist: THREE.Group; // rotates about z
  state: HandleState;
  fireMat: THREE.MeshStandardMaterial;
  fireText: THREE.MeshBasicMaterial;
  ovht: Lamp;
  low1: Lamp;
  low2: Lamp;
  disch: Lamp;
  out: boolean; // FIRE light extinguished
  dragging: boolean;
  lastDetent: number;
}

function hazardTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c61a12";
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = "#f1ece0";
  for (let x = -64; x < 576; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 20, 64);
    ctx.lineTo(x + 84, 0);
    ctx.lineTo(x + 64, 0);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export default class EngineFire extends GameModule {
  static meta: ModuleMeta = { id: "fire", name: "ENGINE FIRE", kind: "regular", difficulty: 2 };

  private s!: L.FireState;
  private handles: HandleView[] = [];
  private done = 0;
  private busy = false;
  private frozen = false;
  private alarmTimer = 3;

  build() {
    this.s = L.generate(this.env.rng, this.env.flight);
    const r = this.root;
    const n = this.s.engines.length;
    const pitch = 0.88 / n;

    // Base: charcoal plate with a red/white hazard band framing the handle bay
    const base = plate(0.89, 0.78, mat.paint(0x1c1e22, 0.8), 0.016);
    base.position.set(0, -0.055, -0.002);
    r.add(base);
    const bayTex = hazardTexture();
    bayTex.repeat.set(3, 1);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.018), new THREE.MeshStandardMaterial({ map: bayTex, roughness: 0.5 }));
    band.position.set(0, 0.0, 0.0145);
    r.add(band);
    const band2 = band.clone();
    band2.position.y = 0.335;
    r.add(band2);

    for (let i = 0; i < n; i++) this.handles.push(this.buildEngine(i, -0.44 + pitch * (i + 0.5), pitch));
  }

  private buildEngine(i: number, x: number, pitch: number): HandleView {
    const r = this.root;
    const e = this.s.engines[i];
    const hs = pitch > 0.4 ? 1.3 : pitch > 0.28 ? 1.15 : 1; // bigger handles when there is room

    // Engine placard
    const placard = slab(Math.min(0.15, pitch - 0.04), 0.05, 0.008, 0.008, mat.paint(0x0c0d0f, 0.6));
    placard.position.set(x, 0.3, 0.014);
    r.add(placard);
    const eng = label(`ENG ${i + 1}`, { size: 0.036, weight: 800, tracking: 0.1, color: "#fff3dc" });
    eng.position.set(x, 0.3, 0.0235);
    r.add(eng);

    // Escutcheon + boss the handle slides out of
    const escW = Math.min(0.24, pitch - 0.03);
    const esc = slab(escW, 0.22, 0.012, 0.02, mat.paint(0x2f353f, 0.6));
    esc.position.set(x, HANDLE_Y - 0.02, 0.014);
    r.add(esc);
    for (const sx of [-1, 1]) {
      const sc = screw(0.009);
      sc.position.set(x + sx * (escW / 2 - 0.016), HANDLE_Y + 0.08, 0.026);
      r.add(sc);
    }
    const boss = cylinder(0.034, 0.038, 0.025, mat.darkMetal(), 32);
    boss.position.set(x, HANDLE_Y, 0.02);
    r.add(boss);

    // Bottle markings: "1" left, "2" right with little twist arcs
    for (const [sx, txt] of [[-1, "1"], [1, "2"]] as const) {
      const t = label(txt, { size: 0.036, weight: 800, color: "#f6f1e4" });
      t.position.set(x + sx * 0.07 * hs, HANDLE_Y - 0.1, 0.027);
      r.add(t);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1 * hs, 0.004, 6, 24, 0.42), new THREE.MeshBasicMaterial({ color: 0xf6f1e4, toneMapped: false }));
      arc.position.set(x, HANDLE_Y, 0.027);
      arc.rotation.z = sx < 0 ? Math.PI + 0.35 : -0.35 - 0.42;
      r.add(arc);
    }

    // Handle: slide group → twist group → stem + T grip
    const group = new THREE.Group();
    group.position.set(x, HANDLE_Y, 0.02);
    group.scale.setScalar(hs);
    const twist = new THREE.Group();
    group.add(twist);
    const stem = cylinder(0.017, 0.017, 0.1, mat.chrome(), 24);
    stem.position.z = -0.06;
    // Yellow/black warning sleeve: only visible once pulled out
    const sleeve = cylinder(0.02, 0.02, 0.06, new THREE.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.4, emissive: 0xffb000, emissiveIntensity: 0.15 }), 24);
    sleeve.position.z = -0.035;
    const red = new THREE.MeshStandardMaterial({ color: 0xd8160f, roughness: 0.28, metalness: 0.05 });
    const bar = roundedBox(0.17, 0.058, 0.046, 0.018, red);
    bar.position.set(0, 0.012, 0.07);
    const tongue = roundedBox(0.064, 0.07, 0.04, 0.016, red);
    tongue.position.set(0, -0.04, 0.066);
    const grooveMat = mat.paint(0x7a0a06, 0.5);
    for (const gy of [-0.052, -0.04, -0.028]) {
      const groove = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.004, 0.004), grooveMat);
      groove.position.set(0, gy, 0.087);
      twist.add(groove);
    }
    // FIRE window in the grip
    const fireMat = new THREE.MeshStandardMaterial({ color: 0x2a0503, emissive: COLORS.red, emissiveIntensity: 0, roughness: 0.7 });
    const win = roundedBox(0.12, 0.04, 0.006, 0.004, fireMat);
    win.position.set(0, 0.012, 0.093);
    const fireLbl = label("FIRE", { size: 0.03, weight: 800, tracking: 0.2, color: "#ffffff" });
    fireLbl.position.set(0, 0.012, 0.0975);
    const fireText = fireLbl.material as THREE.MeshBasicMaterial;
    twist.add(stem, sleeve, bar, tongue, win, fireLbl);
    const hit = hitBox(0.19, 0.15, 0.13);
    hit.position.set(0, -0.01, 0.0);
    twist.add(hit);
    r.add(group);

    // Lamp column
    const lw = Math.min(0.18, pitch - 0.04);
    const mk = (text: string, color: number, y: number, on: boolean) => {
      const l = lamp(text, color, lw, 0.062);
      l.mesh.position.set(x, y, 0.014);
      l.set(on);
      r.add(l.mesh);
      return l;
    };
    const ovht = mk("OVHT", COLORS.amber, -0.045, e.ovht);
    const low1 = mk("BTL 1 LOW", COLORS.amber, -0.145, e.low1);
    const low2 = mk("BTL 2 LOW", COLORS.amber, -0.245, e.low2);
    const disch = mk("DISCH", COLORS.green, -0.345, false);

    const h: HandleView = {
      i, group, twist, state: "in", fireMat, fireText, ovht, low1, low2, disch, out: false, dragging: false, lastDetent: 0,
    };
    this.interact(twist, {
      enabled: () => !this.solved && !this.busy && !this.frozen && h.state !== "done",
      down: () => this.onDown(h),
      drag: (p) => this.onDrag(h, p),
      up: (p) => this.onUp(h, p),
    });
    return h;
  }

  // --- input ------------------------------------------------------------------

  private onDown(h: HandleView) {
    if (h.state === "in") {
      void this.pull(h);
      return;
    }
    if (h.state === "pulled") {
      h.dragging = true;
      h.lastDetent = 0;
      this.env.sfx("knob_detent", { volume: 0.5 });
    }
  }

  private onDrag(h: HandleView, p: PointerInfo) {
    if (!h.dragging) return;
    const k = Math.max(-1, Math.min(1, -p.dx / (TWIST_PX * 1.6)));
    h.twist.rotation.z = k * TWIST_ANGLE * 1.1;
    const detent = Math.abs(p.dx) >= TWIST_PX ? Math.sign(p.dx) : 0;
    if (detent !== h.lastDetent) {
      h.lastDetent = detent;
      this.env.sfx(detent ? "knob_turn" : "knob_detent", { volume: 0.6 });
    }
  }

  private onUp(h: HandleView, p: PointerInfo) {
    if (!h.dragging) return;
    h.dragging = false;
    if (Math.abs(p.dx) < TWIST_PX) {
      void this.tweens.to(h.twist.rotation, "z", 0, 0.35, Easing.outElastic);
      return;
    }
    void this.twistTo(h, p.dx < 0 ? 1 : 2);
  }

  // --- actions ----------------------------------------------------------------

  private async pull(h: HandleView) {
    this.busy = true;
    const err = L.checkPull(this.s, this.env.flight, h.i, this.done);
    this.env.sfx("lever_slide", { volume: 0.7, rate: 1.2 });
    if (err) {
      await this.tweens.to(h.group.position, "z", 0.02 + PULL_OUT * 0.45, 0.12, Easing.outCubic);
      this.env.sfx("lever_clunk", { rate: 0.8 });
      this.strike(err);
      await this.tweens.to(h.group.position, "z", 0.02, 0.4, Easing.outBounce);
      this.busy = false;
      return;
    }
    const s0 = h.group.scale.x;
    void this.tweens.run(0.2, (t) => h.group.scale.setScalar(s0 * (1 + 0.1 * t)), Easing.outBack);
    await this.tweens.to(h.group.position, "z", 0.02 + PULL_OUT, 0.2, Easing.outBack);
    this.env.sfx("lever_clunk");
    h.state = "pulled";
    // little judder as it latches
    await this.tweens.run(0.18, (t) => (h.twist.rotation.z = Math.sin(t * Math.PI * 6) * 0.04 * (1 - t)));
    h.twist.rotation.z = 0;
    this.busy = false;
  }

  private async twistTo(h: HandleView, bottle: L.Bottle) {
    this.busy = true;
    const sign = bottle === 1 ? 1 : -1;
    await this.tweens.to(h.twist.rotation, "z", sign * TWIST_ANGLE, 0.12, Easing.outCubic);
    this.env.sfx("lever_clunk", { volume: 0.7, rate: 1.4 });
    const err = L.checkTwist(this.s, this.env.flight, h.i, bottle);
    if (err) {
      this.strike(err);
      await this.tweens.to(h.twist.rotation, "z", 0, 0.6, Easing.outElastic);
      this.busy = false;
      return;
    }
    h.state = "done";
    this.done++;
    this.env.sfx("whoosh_soft", { volume: 0.9, rate: 0.8 });
    // DISCH flickers in, then the fire goes out
    for (const lvl of [1, 0.2, 1, 0.5, 1]) {
      h.disch.set(lvl);
      await this.tweens.wait(0.05);
    }
    this.env.sfx("keypad_beep", { volume: 0.4, rate: 0.8 });
    await this.tweens.wait(0.35);
    h.out = true;
    h.ovht.set(false);
    this.busy = false;
    if (this.done >= L.plan(this.s, this.env.flight).length) this.pass();
  }

  // --- frame ------------------------------------------------------------------

  update(dt: number, t: number) {
    super.update(dt, t);
    let anyFire = false;
    for (const h of this.handles) {
      const e = this.s.engines[h.i];
      let lvl = 0;
      if (!h.out && e.fire === "steady") lvl = 1;
      if (!h.out && e.fire === "flashing") lvl = (t * 2.2) % 1 < 0.5 ? 1 : 0.05;
      if (!h.out && e.fire !== "off") anyFire = true;
      h.fireMat.emissiveIntensity = lvl * 2.6;
      h.fireText.color.setScalar(0.25 + 0.75 * lvl);
      if (lvl > 0.5) h.fireText.color.setRGB(1, 0.92, 0.85);
    }
    // Quiet periodic caution chime while something is still burning
    if (!this.solved && !this.frozen && anyFire) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this.alarmTimer = 12;
        this.env.sfx("master_caution", { volume: 0.18, rate: 0.95 });
      }
    }
  }

  freeze() {
    this.frozen = true;
  }

  debugSolution() {
    return L.solutionText(this.s, this.env.flight);
  }

  async debugSolve() {
    if (this.busy) return;
    const p = L.plan(this.s, this.env.flight);
    for (let k = this.done; k < p.length; k++) {
      const h = this.handles[p[k].engine];
      if (h.state === "in") await this.pull(h);
      await this.twistTo(h, p[k].bottle);
    }
  }
}
