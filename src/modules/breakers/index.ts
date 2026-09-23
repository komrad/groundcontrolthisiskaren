import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import {
  COLORS, button, cylinder, guard, hitBox, label, lamp, led, mat, plate, screen, screw, sevenSegment, slab,
  type Button, type Lamp, type Led, type Screen,
} from "../../render/kit";
import * as L from "./logic";

// Layout -----------------------------------------------------------------------
const COL_X = [-0.36, -0.195, -0.03, 0.135];
const ROW_TOP = [0.33, -0.065];
const RIGHT_X = 0.335;
const WELL_Z = 0.054; // front of the collar's dark well
const PLUNGER_IN = 0.052;
const PLUNGER_OUT = 0.11;

/** Collar colours: slightly punchier than PART_COLORS so they read on a black panel. */
const COLLAR_HEX: Record<L.Collar, number> = {
  white: 0xc9c6bd,
  yellow: 0xffc814,
  red: 0xe0231a,
  blue: 0x1d63e8,
  black: 0x141416,
};

interface BreakerView {
  plunger: THREE.Group;
  x: number;
  pulled: boolean;
  led: Led;
}

/** Wrap a long label onto two lines at the space closest to its middle. */
function wrap(text: string): string {
  if (text.length <= 8 || !text.includes(" ")) return text;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " " && (best < 0 || Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2))) best = i;
  }
  return `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

/** Thin white stencil line (a flat plane). */
function line(w: number, h: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xcfcac0, toneMapped: false }));
  m.position.z = 0.0215;
  return m;
}

function stripeTexture(w: number, h: number, a: string, b: string, stripe = 24): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = b;
  for (let x = -h; x < w + h; x += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + stripe, h);
    ctx.lineTo(x + stripe + h, 0);
    ctx.lineTo(x + h, 0);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default class CircuitBreakers extends GameModule {
  static meta: ModuleMeta = { id: "breakers", name: "CIRCUIT BREAKERS", kind: "regular", difficulty: 2 };

  private s!: L.BreakerState;
  private views: (BreakerView | null)[] = [];
  private guardPivot!: THREE.Group;
  private guardOpen = false;
  private bus!: Button;
  private tied!: Lamp;
  private volts!: Screen;
  private voltsTimer = 0;
  private voltsValue = 24.6;
  private committing = false;
  private faultUntil = 0;
  private time = 0;
  private tiedOk = false;

  build() {
    this.s = L.generate(this.env.rng, this.env.flight);
    const r = this.root;

    // Back panel: black crinkle plate with a blue-grey bevel frame
    const frame = slab(0.9, 0.79, 0.014, 0.02, mat.paint(0x2c3440, 0.5));
    frame.position.set(0, -0.055, 0);
    r.add(frame);
    const back = slab(0.87, 0.76, 0.02, 0.012, mat.paint(0x121417, 0.85));
    back.position.set(0, -0.055, 0.008); // front face at z = 0.018
    r.add(back);

    // Stencil frames around the breaker field and a divider between rows
    const fieldCx = (COL_X[0] + COL_X[3]) / 2;
    const fieldW = COL_X[3] - COL_X[0] + 0.17;
    const top = line(fieldW, 0.004);
    top.position.set(fieldCx, 0.325, 0.0215);
    const mid = line(fieldW, 0.004);
    mid.position.set(fieldCx, -0.045, 0.0215);
    const bot = line(fieldW, 0.004);
    bot.position.set(fieldCx, -0.375, 0.0215);
    const rightEdge = line(0.004, 0.7);
    rightEdge.position.set(fieldCx + fieldW / 2 + 0.005, -0.025, 0.0215);
    r.add(top, mid, bot, rightEdge);
    const foot = label("PULL TO TRIP · PUSH TO RESET", { size: 0.03, color: "#d8d2c4", tracking: 0.12, weight: 700 });
    foot.position.set(fieldCx, -0.407, 0.022);
    r.add(foot);

    // Breakers
    this.s.slots.forEach((b, i) => {
      const x = COL_X[i % 4];
      const yt = ROW_TOP[Math.floor(i / 4)];
      if (!b) {
        this.views.push(null);
        this.buildBlank(x, yt - 0.175);
        return;
      }
      this.views.push(this.buildBreaker(b, i, x, yt));
    });

    this.buildRightColumn();
  }

  private buildBlank(x: number, y: number) {
    const g = new THREE.Group();
    g.position.set(x, y, 0.02);
    const base = cylinder(0.04, 0.042, 0.012, mat.paint(0x0b0c0e, 0.9), 40);
    const cap = cylinder(0.03, 0.033, 0.014, mat.paint(0x1b1d21, 0.7), 40);
    cap.position.z = 0.012;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.004), mat.rubber());
    slot.position.z = 0.027;
    slot.rotation.z = 0.5 + x * 3;
    g.add(base, cap, slot);
    this.root.add(g);
  }

  private buildBreaker(b: L.Breaker, i: number, x: number, yt: number): BreakerView {
    const r = this.root;
    const by = yt - 0.175;

    // Label
    const lbl = label(wrap(b.label), { size: 0.03, weight: 700, color: "#f4efe2", maxWidth: 0.158, tracking: 0.04 });
    lbl.position.set(x, yt - 0.042, 0.022);
    r.add(lbl);

    // Amber LED
    const l = led(COLORS.amber, 0.013);
    l.mesh.position.set(x, yt - 0.1, 0.02);
    l.set(b.led ? 1 : 0);
    r.add(l.mesh);

    // Hex nut base + coloured collar ring with a dark well in the middle
    const nut = cylinder(0.056, 0.058, 0.012, mat.darkMetal(), 6);
    nut.rotation.z = Math.PI / 6;
    nut.position.set(x, by, 0.02);
    r.add(nut);
    const hex = COLLAR_HEX[b.collar];
    const collarMat = new THREE.MeshStandardMaterial({
      color: hex, roughness: 0.55, metalness: 0,
      emissive: hex, emissiveIntensity: b.collar === "black" || b.collar === "white" ? 0 : 0.18,
    });
    const collar = cylinder(0.046, 0.048, 0.02, collarMat, 48);
    collar.position.set(x, by, 0.032);
    r.add(collar);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.0028, 8, 48), mat.paint(b.collar === "black" ? 0x5a616b : 0x0c0d0f, 0.4));
    edge.position.set(x, by, 0.051);
    r.add(edge);
    const well = cylinder(0.034, 0.034, 0.002, mat.paint(0x050506, 0.95), 40);
    well.position.set(x, by, WELL_Z - 0.002);
    r.add(well);

    // Plunger: black cap + white band. IN: the band hides inside the collar. PULLED: the band fills the well.
    const plunger = new THREE.Group();
    plunger.position.set(x, by, b.tripped ? PLUNGER_OUT : PLUNGER_IN);
    const band = cylinder(0.033, 0.033, 0.055, new THREE.MeshStandardMaterial({
      color: 0xd9d6cf, emissive: 0xffffff, emissiveIntensity: 0.04, roughness: 0.85,
    }), 32);
    band.position.z = -0.055;
    const cap = cylinder(0.022, 0.024, 0.03, mat.paint(0x0e0f11, 0.75), 32);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.004, 8, 32), mat.paint(0x1a1c20, 0.7));
    rim.position.z = 0.03;
    const dimple = cylinder(0.012, 0.012, 0.002, mat.paint(0x08090a, 0.9), 24);
    dimple.position.z = 0.03;
    plunger.add(band, cap, rim, dimple);
    const hit = hitBox(0.13, 0.13, 0.13);
    hit.position.z = -0.06;
    plunger.add(hit);
    r.add(plunger);

    // TRIP flag window
    const win = slab(0.1, 0.044, 0.008, 0.006, mat.bezel());
    win.position.set(x, yt - 0.268, 0.02);
    r.add(win);
    if (b.tripped) {
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.086, 0.032),
        new THREE.MeshBasicMaterial({ map: stripeTexture(172, 64, "#ff7a12", "#1a1a1a", 14), toneMapped: false }),
      );
      flag.position.set(x, yt - 0.268, 0.0285);
      r.add(flag);
      const txt = label("TRIP", { size: 0.03, weight: 800, color: "#101010", bg: "#ff8a1f", padding: 0.12, tracking: 0.14 });
      txt.position.set(x, yt - 0.268, 0.0295);
      r.add(txt);
    } else {
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(0.086, 0.032), mat.paint(0x050506, 0.9));
      dark.position.set(x, yt - 0.268, 0.0285);
      r.add(dark);
    }

    const view: BreakerView = { plunger, x, pulled: b.tripped, led: l };
    this.interact(plunger, {
      enabled: () => !this.solved && !this.committing,
      down: () => this.toggleBreaker(view),
    });
    void i;
    return view;
  }

  private buildRightColumn() {
    const r = this.root;
    const x = RIGHT_X;

    // DC VOLTS display
    const cap = label("DC VOLTS", { size: 0.03, weight: 700, tracking: 0.12 });
    cap.position.set(x, 0.305, 0.022);
    r.add(cap);
    this.volts = screen(0.15, 0.07, "amber", 1600);
    this.volts.mesh.position.set(x, 0.235, 0.02);
    r.add(this.volts.mesh);
    this.drawVolts();

    // BUS TIE button under a striped guard, on a brushed sub-plate
    const sub = plate(0.19, 0.3, mat.paint(0x3a414b, 0.6), 0.012);
    sub.position.set(x, -0.005, 0.02);
    r.add(sub);
    const cap2 = label("BUS TIE", { size: 0.032, weight: 800, tracking: 0.14, color: "#ffd21a" });
    cap2.position.set(x, 0.122, 0.033);
    r.add(cap2);
    this.bus = button({ w: 0.12, h: 0.1, depth: 0.05, backlit: true, color: 0x22262c, glowColor: COLORS.green, label: "BUS\nTIE", labelSize: 0.03 });
    this.bus.mesh.position.set(x, -0.03, 0.032);
    r.add(this.bus.mesh);
    const g = guard(0.16, 0.15);
    g.mesh.position.set(x, -0.03, 0.032);
    this.guardPivot = g.pivot;
    // hinge blocks
    for (const sx of [-1, 1]) {
      const hinge = cylinder(0.012, 0.012, 0.05, mat.darkMetal(), 16);
      hinge.rotation.y = Math.PI / 2;
      hinge.position.set(x + sx * 0.07 - 0.025 * sx, -0.03 + 0.075, 0.1);
      r.add(hinge);
    }
    r.add(g.mesh);
    const gh = hitBox(0.17, 0.16, 0.03);
    gh.position.set(0, -0.075, -0.015);
    this.guardPivot.add(gh);

    this.interact(this.guardPivot, {
      enabled: () => !this.solved && !this.committing,
      down: () => this.setGuard(!this.guardOpen),
    });
    this.interact(this.bus.cap, {
      enabled: () => !this.solved && !this.committing && this.guardOpen,
      down: () => void this.commit(),
    });

    // BUS TIED lamp
    this.tied = lamp("BUS\nTIED", COLORS.green, 0.16, 0.085);
    this.tied.mesh.position.set(x, -0.3, 0.02);
    r.add(this.tied.mesh);
    for (const sy of [-1, 1]) {
      const s = screw(0.011);
      s.position.set(x + 0.075, -0.3 + sy * 0.062, 0.022);
      r.add(s);
    }
  }

  private toggleBreaker(v: BreakerView) {
    v.pulled = !v.pulled;
    const p = v.plunger;
    if (v.pulled) {
      this.env.sfx("breaker_pull", { rate: 0.95 + Math.random() * 0.1 });
      void this.tweens.to(p.position, "z", PLUNGER_OUT, 0.24, Easing.outBack);
      void this.tweens.run(0.3, (t) => {
        p.rotation.z = Math.sin(t * Math.PI * 5) * 0.12 * (1 - t);
      });
    } else {
      this.env.sfx("breaker_push", { rate: 0.95 + Math.random() * 0.1 });
      void this.tweens.to(p.position, "z", PLUNGER_IN, 0.16, Easing.outBounce);
      const x0 = v.x;
      void this.tweens.run(0.22, (t) => {
        p.position.x = x0 + Math.sin(t * Math.PI * 8) * 0.0025 * (1 - t);
      });
    }
  }

  private setGuard(open: boolean) {
    this.guardOpen = open;
    this.env.sfx("cover_flip", { rate: open ? 1 : 1.15 });
    void this.tweens.to(this.guardPivot.rotation, "x", open ? -2.05 : 0, open ? 0.35 : 0.22, open ? Easing.outBack : Easing.outBounce);
  }

  private async commit() {
    this.committing = true;
    this.bus.setPressed(true);
    this.env.sfx("push_button");
    this.env.sfx("lever_clunk", { volume: 0.5, rate: 1.3 });
    const pulled = this.views.map((v) => !!v?.pulled);
    const err = L.checkCommit(this.s, this.env.flight, pulled);
    await this.tweens.wait(0.18);
    this.bus.setPressed(false);
    if (!err) {
      this.tiedOk = true;
      this.env.sfx("crank", { volume: 0.4, rate: 1.4 });
      this.bus.setLit(1);
      this.tied.setColor(COLORS.green);
      this.tied.setText("BUS\nTIED");
      this.tied.set(1);
      this.voltsValue = 28;
      this.drawVolts();
      for (const v of this.views) {
        if (!v) continue;
        void this.tweens.run(0.25, (t) => (v.plunger.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.08)));
      }
      await this.tweens.wait(0.3);
      this.setGuard(false);
      this.pass();
      return;
    }
    this.strike(err);
    this.faultUntil = this.time + 1.6;
    this.tied.setText("XFER\nFAULT");
    this.tied.setColor(COLORS.amber);
    // Voltage sags and the whole panel shudders
    this.voltsValue = 17.3;
    this.drawVolts();
    const r = this.root;
    await this.tweens.run(0.4, (t) => {
      r.position.x = Math.sin(t * Math.PI * 10) * 0.006 * (1 - t);
    });
    r.position.x = 0;
    await this.tweens.wait(0.2);
    this.setGuard(false);
    this.committing = false;
  }

  private drawVolts() {
    const v = this.volts;
    v.clear();
    const col = this.tiedOk || this.voltsValue >= 27.9 ? "#7dff9a" : this.voltsValue < 20 ? "#ff4a2a" : v.ink;
    sevenSegment(v.ctx, this.voltsValue.toFixed(1).padStart(4, " "), v.width * 0.1, v.height * 0.2, v.height * 0.6, col, "rgba(255,170,60,0.07)");
    v.update();
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    this.time = t;
    // Flickering bus voltage while unsolved
    this.voltsTimer -= dt;
    if (!this.tiedOk && this.voltsTimer <= 0) {
      this.voltsTimer = 0.35 + Math.random() * 0.3;
      if (this.faultUntil < t) this.voltsValue = 23.8 + Math.random() * 1.6;
      this.drawVolts();
    }
    if (!this.tiedOk) {
      if (this.faultUntil > t) this.tied.set(Math.floor(t * 6) % 2 ? 1 : 0.15);
      else if (this.faultUntil > 0) {
        this.faultUntil = 0;
        this.tied.set(0);
        this.tied.setColor(COLORS.green);
        this.tied.setText("BUS\nTIED");
      }
    }
  }

  debugSolution() {
    return L.solutionText(this.s, this.env.flight);
  }

  debugSolve() {
    const need = L.solution(this.s, this.env.flight);
    this.views.forEach((v, i) => {
      if (v && v.pulled !== need[i]) this.toggleBreaker(v);
    });
    if (!this.guardOpen) this.setGuard(true);
    void this.tweens.wait(0.5).then(() => this.commit());
  }
}
