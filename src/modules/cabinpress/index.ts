import * as THREE from "three";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { COLORS, FONTS, cylinder, hitBox, label, lamp, mat, plate, roundedBox, screw, slab, toggle, type Lamp, type Toggle } from "../../render/kit";
import * as L from "./logic";

// Layout (module units)
const GAUGE_X = -0.155;
const GAUGE_Y = 0.02;
const DIAL_R = 0.235;
const COL_X = 0.29;
const SW_X = COL_X + 0.025;
const TOG_Y = -0.17;
const GUARD_W = 0.13;
const GUARD_H = 0.18;
const GUARD_D = 0.15;
const HINGE_Y = TOG_Y + GUARD_H / 2 + 0.005;
const GUARD_OPEN = -1.35;
const SEGMENTS = 8;

const TOG_DOWN = Math.PI / 2 + 0.62;
const TOG_UP = Math.PI / 2 - 0.62;

/** Angle (radians, CCW from +x) of the needle for a cabin altitude in thousands of feet. */
function needleAngle(alt: number): number {
  const v = Math.max(-0.3, Math.min(L.SCALE_MAX + 0.3, alt));
  return (5 * Math.PI) / 4 - (v / L.SCALE_MAX) * ((3 * Math.PI) / 2);
}

/** Canvas-drawn dial face: coloured bands, ticks, numbers and legends. */
function dialFace(radius: number): THREE.Mesh {
  const S = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  const cx = S / 2, cy = S / 2, R = S * 0.48;
  const g = ctx.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
  g.addColorStop(0, "#1b1f26");
  g.addColorStop(1, "#07080a");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, S / 2, 0, Math.PI * 2);
  ctx.fill();
  // Canvas angles are clockwise, so negate the math angle.
  const band = (from: number, to: number, color: string, glow: string) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 18;
    ctx.lineWidth = R * 0.1;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.86, -needleAngle(from), -needleAngle(to), false);
    ctx.stroke();
    ctx.restore();
  };
  band(0, L.GREEN_TOP, "#27c65a", "#37ff6b");
  band(L.GREEN_TOP, L.RED_BOTTOM, "#f2a81a", "#ffb238");
  band(L.RED_BOTTOM, L.SCALE_MAX, "#e8261c", "#ff3a22");
  // Ticks
  ctx.strokeStyle = "#f2efe6";
  ctx.lineCap = "butt";
  for (let v = 0; v <= L.SCALE_MAX; v += 1) {
    const a = -needleAngle(v);
    const major = v % 2 === 0;
    const r0 = R * (major ? 0.72 : 0.78), r1 = R * 0.92;
    ctx.lineWidth = major ? 9 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = "#f2efe6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 84px ${FONTS.label}`;
  for (let v = 0; v <= L.SCALE_MAX; v += 2) {
    const a = -needleAngle(v);
    ctx.fillText(String(v), cx + Math.cos(a) * R * 0.56, cy + Math.sin(a) * R * 0.56);
  }
  // Legends sit in the bottom gap of the scale, where the needle never goes.
  ctx.font = `700 74px ${FONTS.label}`;
  ctx.fillText("CABIN ALT", cx, cy + R * 0.42);
  ctx.font = `600 62px ${FONTS.label}`;
  ctx.fillStyle = "#c9c4b6";
  ctx.fillText("FT × 1000", cx, cy + R * 0.62);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xc4c0b4 }),
  );
  return m;
}

/** Yellow/black hazard-striped backing plate. */
function hazardPlate(w: number, h: number): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = Math.round(w * 800);
  c.height = Math.round(h * 800);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f2c10f";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#15161a";
  const step = 44;
  for (let i = -c.height; i < c.width + c.height; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + step / 2, 0);
    ctx.lineTo(i + step / 2 - c.height, c.height);
    ctx.lineTo(i - c.height, c.height);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return slab(w, h, 0.012, 0.012, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 }));
}

export default class CabinPressure extends GameModule {
  static meta: ModuleMeta = { id: "cabinpress", name: "CABIN PRESSURE", kind: "needy", difficulty: 1 };

  private needle = new THREE.Group();
  private gauge = new THREE.Group();
  private warn!: Lamp;
  private segs: THREE.MeshStandardMaterial[] = [];
  private tog!: Toggle;
  private guardPivot = new THREE.Group();
  private ventLed!: THREE.MeshStandardMaterial;

  private guardOpen = false;
  private holding = false;
  private frozen = false;
  /** 0 = valve closed, 1 = fully open (lags the switch a little). */
  private valve = 0;
  private alt = L.REST_ALT;
  private hissTimer = 0;
  private warned = false;
  private timedOut = false;
  private closeTimer = -1;
  private flashT = 0;

  needyDuration() {
    return L.DURATION;
  }

  build() {
    const r = this.root;

    // ---- Gauge ------------------------------------------------------------
    const gp = plate(0.56, 0.56, mat.darkMetal());
    gp.position.set(GAUGE_X, GAUGE_Y, 0);
    r.add(gp);
    this.gauge.position.set(GAUGE_X, GAUGE_Y, 0.02);
    r.add(this.gauge);
    const bezel = cylinder(DIAL_R + 0.028, DIAL_R + 0.034, 0.035, mat.bezel(), 64);
    this.gauge.add(bezel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(DIAL_R + 0.014, 0.011, 12, 72), mat.brushed());
    ring.position.z = 0.04;
    this.gauge.add(ring);
    const face = dialFace(DIAL_R);
    face.position.z = 0.0365;
    this.gauge.add(face);

    // Needle: white pointer, red tip, dark counterweight, chrome hub
    this.needle.position.z = 0.042;
    const white = new THREE.MeshBasicMaterial({ color: 0xe8e2d2, toneMapped: false });
    const red = new THREE.MeshBasicMaterial({ color: 0xff3a22, toneMapped: false });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.15, 0.005), white);
    shaft.position.y = 0.075;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0115, 0.055, 4), red);
    tip.position.y = 0.176;
    tip.scale.z = 0.4;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.06, 0.006), mat.darkMetal());
    tail.position.y = -0.03;
    this.needle.add(shaft, tip, tail);
    const hub = cylinder(0.024, 0.026, 0.016, mat.darkMetal(), 24);
    hub.position.z = 0.044;
    this.gauge.add(this.needle, hub);
    // Faint glass (a shiny physical material blooms into a white disc under the cockpit lights).
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(DIAL_R + 0.01, 64),
      new THREE.MeshBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.05, depthWrite: false }),
    );
    glass.position.z = 0.07;
    glass.renderOrder = 3;
    this.gauge.add(glass);
    // Glass glint
    const glint = new THREE.Mesh(
      new THREE.RingGeometry(DIAL_R * 0.78, DIAL_R * 0.86, 32, 1, Math.PI * 0.58, Math.PI * 0.32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false }),
    );
    glint.position.z = 0.072;
    this.gauge.add(glint);

    // ---- CABIN ALT warning lamp under the gauge ---------------------------
    this.warn = lamp("CABIN ALT", COLORS.red, 0.3, 0.09);
    this.warn.mesh.position.set(GAUGE_X, -0.375, 0);
    r.add(this.warn.mesh);

    // ---- Valve position bar (top right) ------------------------------------
    const lc = label("CLOSED", { size: 0.03, weight: 700 });
    lc.position.set(COL_X - 0.09, 0.305, 0.001);
    const lo = label("OPEN", { size: 0.03, weight: 700 });
    lo.position.set(COL_X + 0.1, 0.305, 0.001);
    r.add(lc, lo);
    const barBack = slab(0.29, 0.07, 0.018, 0.01, mat.bezel());
    barBack.position.set(COL_X, 0.25, 0);
    r.add(barBack);
    for (let i = 0; i < SEGMENTS; i++) {
      const m = mat.glow(i >= SEGMENTS - 2 ? COLORS.cyan : COLORS.green, 0);
      m.color.set(0x0c1a10);
      const s = roundedBox(0.026, 0.044, 0.01, 0.003, m);
      s.position.set(COL_X - 0.12 + i * 0.0343, 0.25, 0.022);
      r.add(s);
      this.segs.push(m);
    }
    const t1 = label("OUTFLOW VALVE", { size: 0.034, weight: 800, tracking: 0.1 });
    t1.position.set(COL_X, 0.175, 0.001);
    const t2 = label("MANUAL OPEN", { size: 0.03, weight: 700, tracking: 0.12, color: "#ffd21a" });
    t2.position.set(COL_X, 0.135, 0.001);
    r.add(t1, t2);

    // ---- Guarded spring-loaded toggle -------------------------------------
    const hz = hazardPlate(0.29, 0.53);
    hz.position.set(COL_X, -0.175, 0);
    r.add(hz);
    const inner = plate(0.25, 0.49, mat.plastic(), 0.014);
    inner.position.set(COL_X, -0.175, 0.012);
    r.add(inner);
    const sw = new THREE.Group();
    sw.position.set(SW_X, TOG_Y, 0.026);
    r.add(sw);
    this.tog = toggle({ length: 0.1 });
    this.tog.lever.rotation.x = TOG_DOWN;
    sw.add(this.tog.mesh);
    const hb = hitBox(0.09, 0.12, 0.14);
    hb.position.y = 0.02;
    this.tog.lever.add(hb);
    // Switch legends on the left of the guard (the open guard would hide anything above it).
    const LEG_X = SW_X - GUARD_W / 2 - 0.045;
    const lOpen = label("OPEN ▲", { size: 0.03, weight: 800, color: "#ffd21a" });
    lOpen.position.set(LEG_X, TOG_Y + 0.055, 0.027);
    const lAuto = label("AUTO ▼", { size: 0.03, weight: 800 });
    lAuto.position.set(LEG_X, TOG_Y - 0.055, 0.027);
    r.add(lOpen, lAuto);

    // Green VENT indicator below the switch
    const LED_Y = TOG_Y - GUARD_H / 2 - 0.035;
    this.ventLed = mat.glow(COLORS.green, 0);
    const ledRing = cylinder(0.02, 0.022, 0.01, mat.chrome());
    ledRing.position.set(SW_X - 0.04, LED_Y, 0.026);
    const ledDome = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.ventLed);
    ledDome.rotation.x = Math.PI / 2;
    ledDome.position.set(SW_X - 0.04, LED_Y, 0.034);
    const lVent = label("VENT", { size: 0.03, weight: 800 });
    lVent.position.set(SW_X + 0.015, LED_Y, 0.027);
    r.add(ledRing, ledDome, lVent);

    // Warning sticker
    const sticker = label("HOLD TO VENT", { size: 0.032, weight: 800, color: "#15161a", bg: "#f2c10f", backlit: false, tracking: 0.04 });
    sticker.position.set(COL_X, -0.345, 0.027);
    r.add(sticker);

    // Guard: translucent red flip cover hinged along its top edge
    this.guardPivot.position.set(SW_X, HINGE_Y, 0.026);
    r.add(this.guardPivot);
    const gm = new THREE.MeshPhysicalMaterial({
      color: 0xd8180f, roughness: 0.22, metalness: 0, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false,
    });
    const front = roundedBox(GUARD_W, GUARD_H, 0.012, 0.005, gm);
    front.position.set(0, -GUARD_H / 2, GUARD_D);
    const sideL = roundedBox(0.012, GUARD_H, GUARD_D, 0.004, gm);
    sideL.position.set(-GUARD_W / 2 + 0.006, -GUARD_H / 2, GUARD_D / 2);
    const sideR = sideL.clone();
    sideR.position.x = GUARD_W / 2 - 0.006;
    const lip = roundedBox(GUARD_W, 0.012, GUARD_D, 0.004, gm);
    lip.position.set(0, -GUARD_H + 0.006, GUARD_D / 2);
    for (const m of [front, sideL, sideR, lip]) {
      m.renderOrder = 4;
      m.castShadow = false;
    }
    const lift = label("LIFT", { size: 0.034, weight: 800, color: "#ffffff" });
    lift.position.set(0, -GUARD_H * 0.62, GUARD_D + 0.0075);
    lift.renderOrder = 5;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, GUARD_W + 0.03, 16), mat.darkMetal());
    barrel.rotation.z = Math.PI / 2;
    barrel.position.z = 0.012;
    const ghb = hitBox(GUARD_W, GUARD_H, GUARD_D + 0.01);
    ghb.position.y = -GUARD_H / 2;
    this.guardPivot.add(front, sideL, sideR, lip, lift, barrel, ghb);
    for (const sx of [-1, 1]) {
      const bracket = slab(0.02, 0.03, 0.03, 0.004, mat.brushed());
      bracket.position.set(SW_X + sx * (GUARD_W / 2 + 0.022), HINGE_Y, 0.026);
      r.add(bracket);
      const sc = screw(0.008);
      sc.position.set(SW_X + sx * (GUARD_W / 2 + 0.022), HINGE_Y, 0.056);
      r.add(sc);
    }

    this.interact(this.guardPivot, {
      enabled: () => !this.frozen,
      down: () => this.setGuard(!this.guardOpen),
    });

    this.interact(this.tog.lever, {
      enabled: () => !this.frozen && this.guardOpen,
      down: () => {
        this.holding = true;
        this.closeTimer = -1;
        this.env.sfx("toggle_switch");
        void this.tweens.to(this.tog.lever.rotation, "x", TOG_UP, 0.1, Easing.outBack);
      },
      up: () => this.release(),
    });
  }

  private setGuard(open: boolean) {
    this.guardOpen = open;
    this.closeTimer = -1;
    this.env.sfx("cover_flip", { rate: open ? 1 : 0.85 });
    void this.tweens.to(this.guardPivot.rotation, "x", open ? GUARD_OPEN : 0, open ? 0.28 : 0.35, open ? Easing.outBack : Easing.outBounce);
  }

  private release() {
    if (!this.holding) return;
    this.holding = false;
    this.env.sfx("toggle_switch", { rate: 1.15 });
    void this.tweens.to(this.tog.lever.rotation, "x", TOG_DOWN, 0.45, Easing.outElastic);
    // The guard springs shut on its own once the cabin is back in the green.
    if (!this.needyActive && this.guardOpen) this.closeTimer = 0.7;
  }

  onNeedyActivate() {
    this.warned = false;
    this.timedOut = false;
    this.flashT = 0;
    this.env.sfx("master_caution", { volume: 0.45, rate: 1.1 });
  }

  onNeedyDeactivate() {
    this.warn.set(this.timedOut ? 1 : false);
    if (this.timedOut) {
      // Leave the lamp burning red for a moment, then the auto system takes over again.
      void this.tweens.wait(1.2).then(() => {
        if (!this.needyActive) this.warn.set(false);
      });
    } else {
      this.env.sfx("keypad_beep", { volume: 0.6, rate: 0.8 });
      void this.tweens.wait(0.18).then(() => this.env.sfx("keypad_beep", { volume: 0.6, rate: 1.2 }));
    }
    if (!this.holding && this.guardOpen) this.closeTimer = 0.9;
  }

  needyTimeout() {
    this.timedOut = true;
    this.needyActive = false;
    this.strike("Cabin altitude reached the red band (outflow valve not held open in time)");
    this.onNeedyDeactivate();
  }

  update(dt: number, t: number) {
    super.update(dt, t);

    // Valve follows the switch with a little lag.
    const target = this.holding ? 1 : 0;
    this.valve += (target - this.valve) * Math.min(1, dt * (this.holding ? 9 : 5));
    const lit = this.valve * SEGMENTS;
    this.segs.forEach((m, i) => {
      const k = Math.max(0, Math.min(1, lit - i));
      m.emissiveIntensity = k * 2.6;
    });
    this.ventLed.emissiveIntensity = this.holding && this.needyActive ? 2.5 + Math.sin(t * 25) * 0.8 : this.holding ? 1.2 : 0;

    // Venting
    if (this.holding && !this.frozen) {
      this.hissTimer -= dt;
      if (this.hissTimer <= 0) {
        this.hissTimer = 0.26;
        this.env.sfx("whoosh_soft", { volume: 0.25 + 0.45 * this.valve, rate: 0.75 + Math.random() * 0.3 });
      }
      if (this.needyActive) {
        const r = L.vent(this.needyTimeLeft, dt * this.valve, this.needyDuration());
        this.needyTimeLeft = r.timeLeft;
        if (r.done) this.needyResolve();
      }
    } else {
      this.hissTimer = 0;
    }

    // Needle
    const targetAlt = this.needyActive ? L.altitudeFor(this.needyTimeLeft, this.needyDuration()) : L.REST_ALT;
    this.alt += (targetAlt - this.alt) * Math.min(1, dt * (this.needyActive ? 8 : 1.6));
    let jitter = Math.sin(t * 2.1) * 0.03;
    if (this.needyActive) jitter += Math.sin(t * 37) * 0.04 + Math.sin(t * 11) * 0.03;
    if (this.holding) jitter += Math.sin(t * 61) * 0.08 * this.valve;
    this.needle.rotation.z = needleAngle(this.alt + jitter) - Math.PI / 2;
    this.gauge.position.x = GAUGE_X + (this.holding ? Math.sin(t * 70) * 0.0012 * this.valve : 0);

    // Warning lamp
    if (this.needyActive) {
      const zone = L.zoneOf(L.altitudeFor(this.needyTimeLeft, this.needyDuration()));
      this.flashT += dt * (this.needyTimeLeft < 10 ? 5 : zone === "amber" ? 2.5 : 1.6);
      this.warn.set(this.flashT % 1 < 0.55 ? 1 : 0.02);
      if (!this.warned && this.needyTimeLeft < 10) {
        this.warned = true;
        this.env.sfx("master_caution", { volume: 0.6 });
      }
      if (this.warned && this.needyTimeLeft > 14) this.warned = false;
    }

    // Guard auto-close
    if (this.closeTimer > 0) {
      this.closeTimer -= dt;
      if (this.closeTimer <= 0) {
        this.closeTimer = -1;
        if (this.guardOpen && !this.holding) this.setGuard(false);
      }
    }
  }

  freeze() {
    this.frozen = true;
    if (this.holding) this.release();
  }

  private state(): L.PressState {
    return { active: this.needyActive, alt: this.needyActive ? L.altitudeFor(this.needyTimeLeft, this.needyDuration()) : L.REST_ALT };
  }

  debugSolution() {
    return L.solutionText(this.state());
  }

  debugSolve() {
    if (!this.needyActive) return;
    this.needyTimeLeft = this.needyDuration();
    this.needyResolve();
  }
}
