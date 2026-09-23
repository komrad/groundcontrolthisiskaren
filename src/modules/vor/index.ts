import * as THREE from "three";
import { GameModule, type ModuleMeta, type PointerInfo } from "../../core/Module";
import { Easing } from "../../core/tween";
import { sound } from "../../audio/sfx";
import {
  COLORS, FONTS, button, cylinder, hitBox, knob, label, mat, screen, screw, sevenSegment, slab,
  type Button, type Screen,
} from "../../render/kit";
import * as L from "./logic";

const LAMP_HEX: Record<L.LampColor, number> = {
  white: 0xfff1d6,
  amber: 0xffa21a,
  green: 0x37ff6b,
  blue: 0x2e8bff,
};

const FACE = 0x163a55; // anodised navy-teal faceplate
const KNOB_X = 0.285;
const KNOB_Y = -0.19;
const GAUGE_X = -0.245;
const GAUGE_Y = -0.165;
const MORSE_TONE_HZ = 1020;

/** Radial glow texture shared by the IDENT lamp halo. */
let haloTex: THREE.Texture | null = null;
function halo(): THREE.Texture {
  if (haloTex) return haloTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

/** Knurled ring (outer frequency knob). Rotates about z. */
function knurledRing(radius: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = mat.brushed();
  g.add(cylinder(radius * 0.96, radius, height, bodyMat, 48));
  const ridges = 36;
  const ridgeMat = mat.darkMetal();
  for (let i = 0; i < ridges; i++) {
    const a = (i / ridges) * Math.PI * 2;
    const r = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.07, radius * 0.07, height * 0.92), ridgeMat);
    r.position.set(Math.cos(a) * radius * 0.985, Math.sin(a) * radius * 0.985, height / 2);
    r.rotation.z = a;
    g.add(r);
  }
  // dark face ring + white index mark
  const face = cylinder(radius * 0.86, radius * 0.86, 0.003, mat.paint(0x1a1c20, 0.5), 48);
  face.position.z = height;
  g.add(face);
  const mark = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.08, radius * 0.24, 0.004),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  );
  mark.position.set(0, radius * 0.72, height + 0.003);
  g.add(mark);
  return g;
}

export default class VorIdent extends GameModule {
  static meta: ModuleMeta = { id: "vor", name: "VOR IDENT", kind: "regular", difficulty: 2 };

  private s!: L.VorState;
  private freq = 0;
  private busy = false;
  private frozen = false;

  // display
  private disp!: Screen;
  private errUntil = 0;
  private flashUntil = 0;
  private clock = 0;

  // ident lamp
  private lensMat!: THREE.MeshStandardMaterial;
  private haloMat!: THREE.MeshBasicMaterial;
  private lampLevel = 0;
  private sched: { on: boolean; units: number }[] = [];
  private schedIdx = 0;
  private schedT = 0;
  private audioOn = false;
  private audioBtn!: Button;
  private audioLed!: THREE.MeshStandardMaterial;
  private grille = new THREE.Group();

  // knobs
  private outer = new THREE.Group();
  private inner!: THREE.Object3D;
  private outerAngle = 0;
  private innerAngle = 0;

  // gauge
  private needle = new THREE.Group();
  private needleX = 0;
  private flagPivot = new THREE.Group();
  private flagFace!: THREE.Mesh;
  private obsCard = new THREE.Group();
  private obsSpinner!: THREE.Object3D;

  private setBtn!: Button;

  build() {
    this.s = L.generate(this.env.rng, this.env.flight);
    this.freq = this.s.start;
    this.sched = L.morseSchedule(this.s.ident);
    // Start in the long gap so the first repetition begins cleanly after ~1 s.
    this.schedIdx = this.sched.length - 1;
    this.schedT = this.sched[this.schedIdx].units * L.DIT - 1.0;

    const r = this.root;

    // --- Faceplate -----------------------------------------------------------
    const face = slab(0.9, 0.79, 0.014, 0.018, mat.paint(FACE, 0.5));
    face.position.set(0, -0.055, 0);
    r.add(face);
    // pinstripe inset
    const stripe = slab(0.86, 0.75, 0.002, 0.014, mat.paint(0x2a6f8f, 0.4));
    stripe.position.set(0, -0.055, 0.014);
    r.add(stripe);
    const inset = slab(0.85, 0.74, 0.003, 0.012, mat.paint(FACE, 0.55));
    inset.position.set(0, -0.055, 0.0145);
    r.add(inset);
    for (const [x, y] of [[-0.425, 0.325], [0.425, 0.325], [-0.425, -0.435], [0.425, -0.435]]) {
      const sc = screw(0.011);
      sc.position.set(x, y, 0.016);
      r.add(sc);
    }

    this.buildHead();
    this.buildGauge();
    this.buildKnobs();
    this.buildButtons();
    this.drawDisplay();
  }

  // ---------------------------------------------------------------------------
  // Build helpers
  // ---------------------------------------------------------------------------

  private buildHead() {
    const r = this.root;
    const Z = 0.018;
    const head = slab(0.84, 0.2, 0.03, 0.02, mat.bezel());
    head.position.set(0, 0.22, Z);
    r.add(head);
    const HZ = Z + 0.03;

    // Frequency display
    this.disp = screen(0.44, 0.12, "color", 1400);
    this.disp.mesh.position.set(-0.17, 0.22, HZ);
    r.add(this.disp.mesh);

    // Speaker grille
    this.grille.position.set(0.14, 0.22, HZ);
    const grilleBase = cylinder(0.052, 0.056, 0.008, mat.darkMetal(), 40);
    this.grille.add(grilleBase);
    const holeMat = mat.rubber();
    const holeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 10);
    holeGeo.rotateX(Math.PI / 2);
    for (let yy = -4; yy <= 4; yy++) {
      for (let xx = -4; xx <= 4; xx++) {
        const px = xx * 0.0105 + (yy % 2 ? 0.005 : 0);
        const py = yy * 0.0095;
        if (px * px + py * py > 0.043 * 0.043) continue;
        const h = new THREE.Mesh(holeGeo, holeMat);
        h.position.set(px, py, 0.009);
        this.grille.add(h);
      }
    }
    const grilleRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.005, 8, 40), mat.darkMetal());
    grilleRing.position.z = 0.008;
    this.grille.add(grilleRing);
    r.add(this.grille);

    // IDENT lamp: chrome bezel, coloured glass dome, glow halo
    const lampG = new THREE.Group();
    lampG.position.set(0.33, 0.24, HZ);
    lampG.add(cylinder(0.066, 0.07, 0.016, mat.chrome(), 48));
    const collar = cylinder(0.058, 0.06, 0.02, mat.bezel(), 48);
    collar.position.z = 0.01;
    lampG.add(collar);
    const hex = LAMP_HEX[this.s.lamp];
    this.lensMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex).multiplyScalar(0.42),
      emissive: hex,
      emissiveIntensity: 0.06,
      roughness: 0.18,
      metalness: 0,
    });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.05, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 0.55, 1);
    lens.position.z = 0.028;
    lampG.add(lens);
    // faceted ring pattern on the lens
    const facetMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false });
    for (const rr of [0.018, 0.034]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0018, 6, 40), facetMat);
      ring.position.z = 0.028 + 0.027 * Math.sqrt(1 - (rr / 0.05) ** 2);
      lampG.add(ring);
    }
    this.haloMat = new THREE.MeshBasicMaterial({
      map: halo(), color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), this.haloMat);
    haloMesh.position.z = 0.06;
    haloMesh.renderOrder = 4;
    lampG.add(haloMesh);
    r.add(lampG);
    const identLbl = label("IDENT", { size: 0.03, weight: 700, tracking: 0.2 });
    identLbl.position.set(0.33, 0.143, HZ + 0.001);
    r.add(identLbl);
  }

  private buildGauge() {
    const r = this.root;
    const Z = 0.018;
    const g = new THREE.Group();
    g.position.set(GAUGE_X, GAUGE_Y, Z);
    r.add(g);

    // square mounting plate with 3 screws (4th corner hosts the OBS knob)
    g.add(slab(0.39, 0.39, 0.016, 0.02, mat.bezel()));
    for (const [x, y] of [[-0.165, 0.165], [0.165, 0.165], [0.165, -0.165]]) {
      const sc = screw(0.011);
      sc.position.set(x, y, 0.016);
      g.add(sc);
    }
    // bezel ring
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.016, 16, 72), mat.darkMetal());
    bez.position.z = 0.03;
    bez.scale.z = 1.3;
    g.add(bez);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.163, 0.004, 8, 64), mat.brushed());
    lip.position.z = 0.043;
    g.add(lip);

    // rotating compass card (canvas)
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#07090c";
    ctx.beginPath(); ctx.arc(256, 256, 256, 0, Math.PI * 2); ctx.fill();
    ctx.translate(256, 256);
    for (let d = 0; d < 360; d += 5) {
      const a = (d * Math.PI) / 180;
      const long = d % 10 === 0;
      ctx.strokeStyle = "#f3efe4";
      ctx.lineWidth = long ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.sin(a) * 250, -Math.cos(a) * 250);
      ctx.lineTo(Math.sin(a) * (long ? 214 : 228), -Math.cos(a) * (long ? 214 : 228));
      ctx.stroke();
    }
    const names: Record<number, string> = { 0: "N", 90: "E", 180: "S", 270: "W" };
    ctx.fillStyle = "#f3efe4";
    ctx.font = `700 46px ${FONTS.label}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let d = 0; d < 360; d += 30) {
      const a = (d * Math.PI) / 180;
      ctx.save();
      ctx.rotate(a);
      ctx.fillText(names[d] ?? String(d / 10), 0, -180);
      ctx.restore();
    }
    const cardTex = new THREE.CanvasTexture(c);
    cardTex.colorSpace = THREE.SRGBColorSpace;
    cardTex.anisotropy = 8;
    const card = new THREE.Mesh(new THREE.CircleGeometry(0.162, 64), new THREE.MeshBasicMaterial({ map: cardTex, toneMapped: false, color: 0xd6d2c6 }));
    this.obsCard.add(card);
    this.obsCard.position.z = 0.02;
    g.add(this.obsCard);

    // fixed inner mask with deviation dots
    const inner = document.createElement("canvas");
    inner.width = inner.height = 512;
    const ic = inner.getContext("2d")!;
    ic.fillStyle = "#0b0e12";
    ic.beginPath(); ic.arc(256, 256, 256, 0, Math.PI * 2); ic.fill();
    ic.fillStyle = "#f3efe4";
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      ic.beginPath();
      ic.arc(256 + i * 50, 250, 11, 0, Math.PI * 2);
      ic.lineWidth = 5;
      ic.strokeStyle = "#f3efe4";
      ic.stroke();
    }
    ic.beginPath(); ic.arc(256, 250, 30, 0, Math.PI * 2); ic.lineWidth = 6; ic.stroke();
    ic.font = `700 38px ${FONTS.label}`;
    ic.textAlign = "center";
    ic.fillText("NAV 1", 256, 110);
    const innerTex = new THREE.CanvasTexture(inner);
    innerTex.colorSpace = THREE.SRGBColorSpace;
    const innerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.118, 64), new THREE.MeshBasicMaterial({ map: innerTex, toneMapped: false, color: 0xd6d2c6 }));
    innerDisc.position.z = 0.024;
    g.add(innerDisc);
    // lubber line (fixed triangle at top)
    const lub = new THREE.Mesh(new THREE.CircleGeometry(0.016, 3), new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }));
    lub.rotation.z = -Math.PI / 2;
    lub.position.set(0, 0.128, 0.026);
    g.add(lub);

    // flag window (below centre): recessed slot + flag plate that can flip
    const win = slab(0.108, 0.058, 0.004, 0.006, mat.rubber());
    win.position.set(0, -0.068, 0.024);
    g.add(win);
    this.flagPivot.position.set(0, -0.068, 0.03);
    this.flagFace = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.flagFace.position.z = 0.001;
    this.flagPivot.add(this.flagFace);
    g.add(this.flagPivot);
    this.drawFlag(this.s.flag);

    // deviation needle
    const needleMat = new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.0075, 0.19, 0.003), needleMat);
    this.needle.add(bar);
    this.needle.position.set(0, 0.0, 0.034);
    g.add(this.needle);

    // glass
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.168, 64), mat.glass());
    glass.position.z = 0.044;
    glass.renderOrder = 3;
    g.add(glass);

    // decorative OBS knob (bottom-left corner)
    const obs = knob({ radius: 0.03, height: 0.035, color: 0x1b1b1d, skirt: false });
    obs.mesh.position.set(-0.158, -0.158, 0.016);
    g.add(obs.mesh);
    this.obsSpinner = obs.spinner;
    const obsHit = hitBox(0.07, 0.07, 0.06);
    obs.spinner.add(obsHit);
    const obsLbl = label("OBS", { size: 0.03, weight: 700 });
    obsLbl.position.set(-0.108, -0.176, 0.017);
    g.add(obsLbl);
    this.interact(obs.spinner, {
      enabled: () => !this.frozen,
      down: (e) => {
        const dir = e.point.x < GAUGE_X - 0.158 ? 1 : -1;
        this.env.sfx("knob_detent", { volume: 0.5, rate: 1.4 });
        void this.tweens.to(this.obsSpinner.rotation, "z", this.obsSpinner.rotation.z - dir * 0.35, 0.16, Easing.outBack);
        void this.tweens.to(this.obsCard.rotation, "z", this.obsCard.rotation.z + dir * (Math.PI / 18), 0.3, Easing.outBack);
      },
    });
  }

  private drawFlag(flag: L.Flag | "OK") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    if (flag === "OFF") {
      ctx.fillStyle = "#d8231a";
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = "#fbf6ea";
      for (let x = -128; x < 300; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 128); ctx.lineTo(x + 20, 128); ctx.lineTo(x + 20 + 128, 0); ctx.lineTo(x + 128, 0);
        ctx.fill();
      }
      ctx.fillStyle = "#d8231a";
      ctx.fillRect(58, 24, 140, 80);
      ctx.fillStyle = "#fbf6ea";
      ctx.font = `800 78px ${FONTS.label}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("OFF", 128, 68);
    } else {
      ctx.fillStyle = "#101216";
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = "#f5f1e6";
      ctx.font = `800 80px ${FONTS.label}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const text = flag === "OK" ? "TO" : flag;
      ctx.fillText(text, 146, 68);
      // arrow
      ctx.beginPath();
      if (text === "FROM") {
        ctx.moveTo(22, 46); ctx.lineTo(54, 46); ctx.lineTo(38, 84);
      } else {
        ctx.moveTo(54, 84); ctx.lineTo(86, 84); ctx.lineTo(70, 46);
      }
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = this.flagFace.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = tex;
    m.needsUpdate = true;
  }

  private buildKnobs() {
    const r = this.root;
    const Z = 0.018;
    // Printed dial plate
    const dial = cylinder(0.15, 0.152, 0.006, mat.paint(0x0f2233, 0.6), 64);
    dial.position.set(KNOB_X, KNOB_Y, Z);
    r.add(dial);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0xe8e4da, toneMapped: false });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.004, i % 5 === 0 ? 0.018 : 0.01), tickMat);
      t.position.set(KNOB_X + Math.cos(a) * 0.138, KNOB_Y + Math.sin(a) * 0.138, Z + 0.007);
      t.rotation.z = a - Math.PI / 2;
      r.add(t);
    }
    const minus = label("−", { size: 0.05, weight: 800, color: "#9fe3ff" });
    minus.position.set(KNOB_X - 0.132, KNOB_Y + 0.118, Z + 0.007);
    const plus = label("+", { size: 0.05, weight: 800, color: "#9fe3ff" });
    plus.position.set(KNOB_X + 0.132, KNOB_Y + 0.118, Z + 0.007);
    r.add(minus, plus);
    const legend = label("OUTER MHz · INNER .05", { size: 0.03, weight: 700, tracking: 0.08, maxWidth: 0.3 });
    legend.position.set(KNOB_X - 0.01, -0.405, Z + 0.001);
    r.add(legend);

    // Outer knurled ring
    this.outer.position.set(KNOB_X, KNOB_Y, Z + 0.006);
    const ring = knurledRing(0.118, 0.042);
    this.outer.add(ring);
    r.add(this.outer);

    // Inner knob (black, taller)
    const ik = knob({ radius: 0.058, height: 0.09, color: 0x17181b, skirt: false });
    ik.mesh.position.set(KNOB_X, KNOB_Y, Z + 0.006);
    r.add(ik.mesh);
    this.inner = ik.spinner;
    const cap = cylinder(0.02, 0.02, 0.004, mat.chrome(), 24);
    cap.position.z = 0.094;
    this.inner.add(cap);

    this.bindKnob(this.outer, "outer");
    this.bindKnob(this.inner, "inner");
  }

  private bindKnob(obj: THREE.Object3D, which: "outer" | "inner") {
    let applied = 0;
    let dragged = false;
    let downX = 0;
    obj.userData.baseZ = obj.position.z;
    this.interact(obj, {
      enabled: () => !this.solved && !this.busy && !this.frozen,
      down: (e: PointerInfo) => {
        applied = 0;
        dragged = false;
        downX = e.point.x;
        this.push(obj, true);
      },
      drag: (e) => {
        const steps = Math.trunc(e.dx / 26);
        while (applied !== steps) {
          const dir = steps > applied ? 1 : -1;
          applied += dir;
          dragged = true;
          this.turn(which, dir);
        }
      },
      up: () => {
        this.push(obj, false);
        if (!dragged) this.turn(which, downX < KNOB_X ? -1 : 1);
      },
    });
  }

  private push(obj: THREE.Object3D, down: boolean) {
    void this.tweens.to(obj.position, "z", down ? obj.userData.baseZ - 0.004 : obj.userData.baseZ, 0.08, down ? Easing.outQuad : Easing.outBack);
  }

  private turn(which: "outer" | "inner", dir: 1 | -1) {
    if (which === "outer") {
      this.freq = L.stepOuter(this.freq, dir);
      this.outerAngle -= dir * ((Math.PI * 2) / 10);
      void this.tweens.to(this.outer.rotation, "z", this.outerAngle, 0.2, Easing.outBack);
      this.env.sfx("knob_detent", { volume: 0.8, rate: 0.85 });
    } else {
      this.freq = L.stepInner(this.freq, dir);
      this.innerAngle -= dir * ((Math.PI * 2) / 20);
      void this.tweens.to(this.inner.rotation, "z", this.innerAngle, 0.14, Easing.outBack);
      this.env.sfx("knob_detent", { volume: 0.6, rate: 1.3 });
    }
    this.drawDisplay();
  }

  private buildButtons() {
    const r = this.root;
    const Z = 0.018;
    const MX = 0.04;

    // SET button: chunky, white cap with green backlit legend
    this.setBtn = button({ w: 0.13, h: 0.1, depth: 0.05, color: 0x2a2e34, label: "SET", labelColor: "#ffffff", labelSize: 0.05, backlit: true, glowColor: 0x37ff6b });
    this.setBtn.mesh.position.set(MX, -0.09, Z);
    r.add(this.setBtn.mesh);
    const guardL = slab(0.012, 0.13, 0.05, 0.004, mat.darkMetal());
    guardL.position.set(MX - 0.088, -0.09, Z);
    const guardR = guardL.clone();
    guardR.position.x = MX + 0.088;
    r.add(guardL, guardR);
    this.interact(this.setBtn.cap, {
      enabled: () => !this.solved && !this.busy && !this.frozen,
      down: () => {
        this.setBtn.setPressed(true);
        this.env.sfx("push_button");
      },
      up: () => {
        this.setBtn.setPressed(false);
        this.pressSet();
      },
    });

    const navPlac = label("VOR / LOC\nNAV 1", { size: 0.03, weight: 700, tracking: 0.12, color: "#9fd4ea" });
    navPlac.position.set(MX, -0.215, Z + 0.001);
    r.add(navPlac);

    // AUDIO latching button with LED
    this.audioBtn = button({ w: 0.12, h: 0.06, depth: 0.03, color: 0x23262b, label: "AUDIO", labelSize: 0.03, backlit: true, glowColor: 0x6fd8ff });
    this.audioBtn.mesh.position.set(MX, -0.33, Z);
    r.add(this.audioBtn.mesh);
    this.audioLed = new THREE.MeshStandardMaterial({ color: 0x0a2a10, emissive: COLORS.green, emissiveIntensity: 0 });
    const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), this.audioLed);
    ledMesh.position.set(MX, -0.28, Z + 0.004);
    r.add(ledMesh);
    this.interact(this.audioBtn.cap, {
      enabled: () => !this.frozen,
      down: () => {
        this.audioBtn.setPressed(true);
        this.env.sfx("toggle_switch", { volume: 0.7 });
      },
      up: () => {
        this.audioBtn.setPressed(false);
        this.audioOn = !this.audioOn;
        this.audioBtn.setLit(this.audioOn ? 0.22 : 0);
        this.audioLed.emissiveIntensity = this.audioOn ? 2.5 : 0;
        this.env.sfx(this.audioOn ? "radio_squelch_on" : "radio_squelch_off", { volume: 0.35 });
      },
    });

  }

  // ---------------------------------------------------------------------------
  // Display
  // ---------------------------------------------------------------------------

  private drawDisplay() {
    const d = this.disp;
    const { ctx, width: W, height: H } = d;
    d.clear();
    const err = this.clock < this.errUntil;
    const flash = this.clock < this.flashUntil;
    const ink = err ? "#ff3b2a" : flash ? "#7dffa8" : "#ff9820";
    ctx.save();
    ctx.font = `700 40px ${FONTS.label}`;
    ctx.fillStyle = "#7d8899";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("NAV", 14, 12);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("MHz", W - 10, H - 8);
    ctx.restore();
    const text = err ? " Err " : L.fmtFreq(this.freq);
    const h = 100;
    sevenSegment(ctx, text, 78, (H - h) / 2, h, ink, "rgba(255,150,40,0.06)");
    d.update();
  }

  // ---------------------------------------------------------------------------
  // SET
  // ---------------------------------------------------------------------------

  private async pressSet() {
    const err = L.checkSet(this.s, this.env.flight, this.freq);
    if (err) {
      this.busy = true;
      this.strike(err);
      this.env.sfx("radio_squelch_off", { volume: 0.7 });
      this.errUntil = this.clock + 1.1;
      this.drawDisplay();
      // needle judders violently
      const base = this.needleX;
      await this.tweens.run(0.5, (t) => {
        this.needle.position.x = base + Math.sin(t * 50) * 0.06 * (1 - t);
      });
      await this.tweens.wait(0.6);
      this.drawDisplay();
      this.busy = false;
      return;
    }
    await this.succeed();
  }

  private async succeed() {
    if (this.solved) return;
    this.busy = true;
    this.env.sfx("radio_squelch_on", { volume: 0.8 });
    this.flashUntil = this.clock + 99;
    this.setBtn.setLit(0.3);
    this.drawDisplay();
    // flag flips to TO, needle springs to centre
    await this.tweens.run(0.12, (t) => (this.flagPivot.rotation.x = t * (Math.PI / 2)));
    this.drawFlag("OK");
    await this.tweens.run(0.2, (t) => (this.flagPivot.rotation.x = (1 - t) * (Math.PI / 2)), Easing.outBack);
    this.env.sfx("keypad_beep", { volume: 0.5 });
    await this.tweens.to(this.needle.position, "x", 0, 0.5, Easing.outElastic);
    this.needleX = 0;
    this.pass();
    this.busy = false;
  }

  // ---------------------------------------------------------------------------
  // Frame update: Morse, needle, lamp
  // ---------------------------------------------------------------------------

  update(dt: number, t: number) {
    super.update(dt, t);
    this.clock += dt;
    if (this.frozen) return;

    // Morse schedule
    this.schedT += dt;
    let seg = this.sched[this.schedIdx];
    while (this.schedT >= seg.units * L.DIT) {
      this.schedT -= seg.units * L.DIT;
      this.schedIdx = (this.schedIdx + 1) % this.sched.length;
      seg = this.sched[this.schedIdx];
      if (seg.on && this.audioOn && !this.solved) sound.tone(MORSE_TONE_HZ, seg.units * L.DIT, 0.07);
      if (seg.on && this.audioOn) {
        // speaker cone "pulse"
        this.grille.scale.setScalar(1.04);
      }
    }
    const target = this.solved ? 0.55 : seg.on ? 1 : 0;
    const k = 1 - Math.exp(-dt * (target > this.lampLevel ? 60 : 30));
    this.lampLevel += (target - this.lampLevel) * k;
    this.lensMat.emissiveIntensity = 0.08 + this.lampLevel * 1.5;
    this.haloMat.opacity = this.lampLevel * 0.7;
    this.grille.scale.setScalar(1 + (this.grille.scale.x - 1) * Math.exp(-dt * 12));

    // needle: lazy drift (unless solved or juddering)
    if (!this.solved && !this.busy) {
      const flagOff = this.s.flag === "OFF";
      this.needleX = flagOff ? -0.085 + Math.sin(t * 7.3) * 0.004 : Math.sin(t * 0.7) * 0.05 + Math.sin(t * 1.9) * 0.012;
      this.needle.position.x = this.needleX;
    }

    // expire error display
    if (this.errUntil > 0 && this.clock >= this.errUntil) {
      this.errUntil = 0;
      this.drawDisplay();
    }
  }

  freeze() {
    this.frozen = true;
    this.audioOn = false;
  }

  debugSolution() {
    return `${L.solutionText(this.s, this.env.flight)}\nMorse: ${L.spokenMorse(this.s.ident)} · lamp ${this.s.lamp} · flag ${this.s.flag}`;
  }

  debugSolve() {
    this.freq = L.targetFrequency(this.s, this.env.flight);
    this.drawDisplay();
    void this.succeed();
  }
}
