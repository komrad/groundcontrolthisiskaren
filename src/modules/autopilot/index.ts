import * as THREE from "three";
import { sound } from "../../audio/sfx";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { COLORS, hitBox, label, lamp, led, mat, plate, screen, screenText, screw, slab, type Lamp, type Led, type Screen } from "../../render/kit";
import * as L from "./logic";

const HEX: Record<L.ApButton, number> = { HDG: 0xffc81a, ALT: 0x2e8bff, NAV: 0x2bff6a, APP: 0xff3fd0 };
/** One pitch per button (G4, C5, E5, G5). */
const TONE: Record<L.ApButton, number> = { HDG: 392, ALT: 523.25, NAV: 659.25, APP: 783.99 };

const FLASH_ON = 0.48;
const FLASH_STEP = 0.78;
const LOOP_GAP = 2.4;
const IDLE_RESET = 7;

const LATERAL = ["ROLL", "HDG SEL", "NAV ARM", "LOC", "LOC*", "LAND"];
const VERTICAL = ["PITCH", "V/S", "ALT HOLD", "G/S ARM", "G/S*", "FLARE"];

interface ApKey {
  name: L.ApButton;
  group: THREE.Group;
  cap: THREE.Group;
  capMat: THREE.MeshStandardMaterial;
  barMat: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
  text: THREE.MeshBasicMaterial;
  faceMat: THREE.MeshStandardMaterial;
  level: number;
  target: number;
}

let haloTex: THREE.Texture | null = null;
function haloTexture(): THREE.Texture {
  if (haloTex) return haloTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

type Phase = "show" | "input" | "pause" | "done";

export default class AutopilotModes extends GameModule {
  static meta: ModuleMeta = { id: "autopilot", name: "AUTOPILOT MODES", kind: "regular", difficulty: 2 };

  private s!: L.AutopilotState;
  private keys = new Map<L.ApButton, ApKey>();
  private fma!: Screen;
  private disc!: Lamp;
  private cmdLeds: Led[] = [];

  private stage = 1;
  private inputIndex = 0;
  private phase: Phase = "pause";
  private phaseT = -1.2; // initial delay before the first flash
  private showStep = -1;
  private idle = 0;
  private audible = false;
  private frozen = false;
  private discT = 0;
  private strikeFlash = 0;
  private fmaDirty = true;
  private fmaBlink = 0;
  private autoSolving = false;

  build() {
    this.s = L.generate(this.env.rng);
    const r = this.root;

    // --- FMA display --------------------------------------------------------
    const fmaBack = plate(0.9, 0.22, mat.darkMetal(), 0.012);
    fmaBack.position.set(0, 0.225, 0);
    r.add(fmaBack);
    this.fma = screen(0.8, 0.15, "color", 1500);
    this.fma.mesh.position.set(0, 0.225, 0.012);
    r.add(this.fma.mesh);

    // --- Mode control panel sub-plate --------------------------------------
    const mcp = slab(0.9, 0.3, 0.02, 0.02, mat.paint(0x1c2128, 0.55));
    mcp.position.set(0, -0.03, 0);
    r.add(mcp);
    // bevelled lip along the top of the MCP
    const lip = slab(0.9, 0.012, 0.03, 0.004, mat.brushed());
    lip.position.set(0, 0.114, 0);
    r.add(lip);
    for (const [sx, sy] of [[-0.425, 0.085], [0.425, 0.085], [-0.425, -0.155], [0.425, -0.155]]) {
      const sc = screw(0.011);
      sc.position.set(sx, sy, 0.02);
      r.add(sc);
    }
    const legend = label("MODE SELECT", { size: 0.03, tracking: 0.3, color: "#cfd6de" });
    legend.position.set(0, 0.092, 0.021);
    r.add(legend);

    const xs = [-0.315, -0.105, 0.105, 0.315];
    this.s.layout.forEach((name, i) => this.buildKey(name, xs[i], -0.035));

    // CMD engage LEDs (decorative, they go out on a strike)
    const cmdL = label("CMD", { size: 0.03, color: "#cfd6de" });
    cmdL.position.set(-0.36, -0.148, 0.021);
    r.add(cmdL);
    for (let i = 0; i < 2; i++) {
      const l = led(COLORS.green, 0.014);
      l.mesh.position.set(-0.305 + i * 0.045, -0.148, 0.02);
      l.set(1);
      r.add(l.mesh);
      this.cmdLeds.push(l);
    }
    const fdL = label("A/P  ENGAGED", { size: 0.03, color: "#cfd6de", tracking: 0.12 });
    fdL.position.set(0.3, -0.148, 0.021);
    r.add(fdL);

    // --- AP DISCONNECT bar ---------------------------------------------------
    const discPlate = plate(0.86, 0.13, mat.darkMetal(), 0.012);
    discPlate.position.set(0, -0.345, 0);
    r.add(discPlate);
    // hazard chevrons either side
    for (const sx of [-1, 1]) {
      const h = this.hazard();
      h.position.set(sx * 0.37, -0.345, 0.013);
      r.add(h);
    }
    this.disc = lamp("AP DISCONNECT", COLORS.red, 0.6, 0.075);
    this.disc.mesh.position.set(0, -0.345, 0.012);
    r.add(this.disc.mesh);

    this.drawFma();
  }

  private hazard(): THREE.Mesh {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#e0231a"; ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = "#f4efe2";
    for (let y = -64; y < 192; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(64, y + 32); ctx.lineTo(64, y + 50); ctx.lineTo(0, y + 18); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.095), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    return m;
  }

  private buildKey(name: L.ApButton, x: number, y: number) {
    const hex = HEX[name];
    const g = new THREE.Group();
    g.position.set(x, y, 0.02);
    // glow halo on the panel around the key
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.34),
      new THREE.MeshBasicMaterial({ map: haloTexture(), color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    halo.position.z = 0.002;
    halo.renderOrder = 1;
    g.add(halo);
    // chunky bezel + dark well
    g.add(slab(0.192, 0.192, 0.026, 0.022, mat.bezel()));
    const well = slab(0.172, 0.172, 0.03, 0.014, mat.rubber());
    g.add(well);
    const cap = new THREE.Group();
    cap.position.z = 0.03;
    const base = new THREE.Color(hex);
    const capMat = new THREE.MeshStandardMaterial({
      color: base.clone().multiplyScalar(0.16), emissive: hex, emissiveIntensity: 0.05, roughness: 0.22, metalness: 0,
    });
    cap.add(slab(0.158, 0.158, 0.048, 0.02, capMat));
    // frosted face inset
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.35, transparent: true, opacity: 0.55 });
    const face = slab(0.13, 0.08, 0.004, 0.01, faceMat);
    face.position.set(0, -0.022, 0.048);
    cap.add(face);
    const barMat = mat.glow(hex, 0.15);
    const bar = slab(0.1, 0.024, 0.005, 0.006, barMat);
    bar.position.set(0, 0.046, 0.048);
    cap.add(bar);
    const txt = label(name, { size: 0.056, weight: 800, color: "#ffffff", tracking: 0.08 });
    txt.position.set(0, -0.022, 0.054);
    cap.add(txt);
    const hit = hitBox(0.19, 0.19, 0.1);
    cap.add(hit);
    g.add(cap);
    this.root.add(g);

    const key: ApKey = { name, group: g, cap, capMat, barMat, halo, text: txt.material as THREE.MeshBasicMaterial, faceMat, level: 0, target: 0 };
    this.keys.set(name, key);
    this.interact(cap, {
      enabled: () => !this.solved && !this.frozen && !this.autoSolving && (this.phase === "show" || this.phase === "input"),
      down: () => this.press(name),
    });
  }

  // ---------------------------------------------------------------------------

  private setLevel(k: ApKey, level: number) {
    k.level = level;
    k.capMat.emissiveIntensity = 0.05 + level * 0.9;
    // the legend sits on a dark inset and lights up white, so it stays legible against the glowing cap
    k.text.color.setScalar(0.8 + Math.min(1, level) * 0.6);
    k.faceMat.opacity = 0.55 + Math.min(1, level) * 0.3;
    k.barMat.emissiveIntensity = 0.15 + level * 5;
    (k.halo.material as THREE.MeshBasicMaterial).opacity = level * 0.9;
    k.cap.scale.setScalar(1 + level * 0.03);
  }

  private beep(b: L.ApButton, dur = 0.26) {
    if (!this.audible) return;
    sound.tone(TONE[b], dur, 0.12, "triangle");
    sound.tone(TONE[b] * 2, dur * 0.6, 0.025, "sine");
  }

  private flashKey(b: L.ApButton, hold = 0.2) {
    const k = this.keys.get(b)!;
    k.target = 1;
    this.setLevel(k, 1.15);
    void this.tweens.wait(hold).then(() => { if (k.target === 1 && this.phase !== "show") k.target = 0; });
  }

  private press(b: L.ApButton) {
    if (this.solved || this.frozen) return;
    this.audible = true;
    const k = this.keys.get(b)!;
    this.env.sfx("push_button", { volume: 0.55, rate: 0.9 + Math.random() * 0.2 });
    // chunky press with springy return
    void this.tweens.to(k.cap.position, "z", 0.008, 0.05, Easing.outQuad).then(() =>
      this.tweens.to(k.cap.position, "z", 0.03, 0.4, Easing.outElastic));

    if (this.phase === "show") {
      // first press interrupts the flashing
      for (const kk of this.keys.values()) kk.target = 0;
      this.phase = "input";
      this.inputIndex = 0;
    }
    this.idle = 0;
    const err = L.checkPress(this.s, this.stage, this.inputIndex, b, this.env.flight, this.env.strikes());
    if (err) {
      this.fail(err);
      return;
    }
    this.beep(b, 0.2);
    this.flashKey(b, 0.18);
    this.inputIndex++;
    this.fmaDirty = true;
    if (this.inputIndex >= this.stage) this.stageComplete();
  }

  private stageComplete() {
    if (this.stage >= this.s.stages) {
      this.phase = "done";
      void this.celebrate();
      return;
    }
    this.phase = "pause";
    this.phaseT = -1.1;
    this.stage++;
    this.inputIndex = 0;
    this.fmaBlink = 1.2;
    this.fmaDirty = true;
    this.env.sfx("keypad_beep", { volume: 0.35, rate: 1.3 });
  }

  private fail(reason: string) {
    this.strike(reason);
    this.inputIndex = 0;
    this.phase = "pause";
    this.phaseT = -2.0;
    this.discT = 1.8;
    this.strikeFlash = 1;
    this.fmaDirty = true;
    for (const k of this.keys.values()) k.target = 0;
    void this.cavalryCharge();
    // judder the whole panel
    void this.tweens.run(0.45, (t) => {
      this.root.position.x = Math.sin(t * 60) * 0.006 * (1 - t);
    });
  }

  private async cavalryCharge() {
    const notes = [880, 1109, 1319, 880, 1109, 1319];
    for (const n of notes) {
      sound.tone(n, 0.09, 0.05, "square");
      await this.tweens.wait(0.1);
    }
  }

  private async celebrate() {
    this.fmaDirty = true;
    const order = this.s.layout;
    for (let rep = 0; rep < 2; rep++) {
      for (const b of order) {
        sound.tone(TONE[b] * (rep ? 2 : 1), 0.1, 0.06, "triangle");
        this.flashKey(b, 0.12);
        await this.tweens.wait(0.08);
      }
    }
    for (const k of this.keys.values()) k.target = 0.35;
    this.pass();
    this.fmaDirty = true;
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    if (this.frozen) return;

    if (this.phase === "pause") {
      this.phaseT += dt;
      if (this.phaseT >= 0) {
        this.phase = "show";
        this.phaseT = 0;
        this.showStep = -1;
        this.fmaDirty = true;
      }
    } else if (this.phase === "show") {
      this.phaseT += dt;
      const cycle = this.stage * FLASH_STEP + LOOP_GAP;
      if (this.phaseT >= cycle) {
        this.phaseT -= cycle;
        this.showStep = -1;
      }
      const idx = Math.floor(this.phaseT / FLASH_STEP);
      const within = this.phaseT - idx * FLASH_STEP;
      const on = idx < this.stage && within < FLASH_ON;
      for (const k of this.keys.values()) k.target = 0;
      if (on) {
        const b = this.s.sequence[idx];
        this.keys.get(b)!.target = 1;
        if (this.showStep !== idx) {
          this.showStep = idx;
          this.setLevel(this.keys.get(b)!, 1.2);
          this.beep(b, FLASH_ON * 0.85);
        }
      }
    } else if (this.phase === "input") {
      this.idle += dt;
      if (this.idle >= IDLE_RESET) {
        // pilot went quiet: reset the stage and replay
        this.inputIndex = 0;
        this.phase = "pause";
        this.phaseT = -0.4;
        this.idle = 0;
        this.fmaDirty = true;
        this.env.sfx("keypad_beep", { volume: 0.3, rate: 0.7 });
      }
    }

    // ease key lights towards their targets (fast attack, slower release)
    for (const k of this.keys.values()) {
      const rate = k.target > k.level ? 30 : 9;
      const next = k.level + (k.target - k.level) * Math.min(1, dt * rate);
      if (Math.abs(next - k.level) > 1e-4) this.setLevel(k, next);
    }

    // AP DISCONNECT flashing
    if (this.discT > 0) {
      this.discT -= dt;
      const blink = this.discT > 0 && Math.floor(this.discT * 7) % 2 === 0;
      this.disc.set(blink ? 1 : 0);
      for (const l of this.cmdLeds) l.set(this.discT > 0 ? 0 : 1);
      if (this.discT <= 0) this.fmaDirty = true;
    }
    if (this.strikeFlash > 0) this.strikeFlash = Math.max(0, this.strikeFlash - dt * 0.6);

    if (this.fmaBlink > 0) {
      const before = Math.floor(this.fmaBlink * 6) % 2;
      this.fmaBlink -= dt;
      if (Math.floor(this.fmaBlink * 6) % 2 !== before) this.fmaDirty = true;
      if (this.fmaBlink <= 0) this.fmaDirty = true;
    }
    if (this.fmaDirty) {
      this.fmaDirty = false;
      this.drawFma();
    }
  }

  private drawFma() {
    const scr = this.fma;
    const { ctx, width: W, height: H } = scr;
    scr.clear();
    const done = this.solved || this.phase === "done";
    const completed = done ? this.s.stages : this.stage - 1;
    const modeIdx = done ? 5 : Math.min(4, Math.round((completed / this.s.stages) * 5));
    const colW = W / 4;
    // column separators
    ctx.save();
    ctx.strokeStyle = "rgba(200,210,230,0.35)";
    ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(colW * i, 14); ctx.lineTo(colW * i, H * 0.62); ctx.stroke();
    }
    ctx.restore();
    const blinkOff = this.fmaBlink > 0 && Math.floor(this.fmaBlink * 6) % 2 === 1;
    const disc = this.discT > 0;
    screenText(scr, "SPEED", colW * 0.5, H * 0.2, { size: 50, color: "#5dff8a" });
    screenText(scr, done ? "RETARD" : "MACH", colW * 0.5, H * 0.45, { size: 38, color: "#ffffff", glow: 6 });
    if (!blinkOff) {
      screenText(scr, LATERAL[modeIdx], colW * 1.5, H * 0.2, { size: 50, color: "#5dff8a" });
      screenText(scr, VERTICAL[modeIdx], colW * 2.5, H * 0.2, { size: 50, color: "#5dff8a" });
    }
    screenText(scr, LATERAL[Math.min(5, modeIdx + 1)], colW * 1.5, H * 0.45, { size: 38, color: "#3ff0ff", glow: 6 });
    screenText(scr, VERTICAL[Math.min(5, modeIdx + 1)], colW * 2.5, H * 0.45, { size: 38, color: "#3ff0ff", glow: 6 });
    if (disc) {
      screenText(scr, "AP OFF", colW * 3.5, H * 0.3, { size: 58, color: "#ff3a22", weight: 700 });
    } else {
      screenText(scr, done ? "LAND 3" : "AP1", colW * 3.5, H * 0.2, { size: 50, color: "#ffffff" });
      screenText(scr, "1 FD 2", colW * 3.5, H * 0.45, { size: 38, color: "#ffffff", glow: 6 });
    }
    // stage boxes
    const n = this.s.stages;
    const bw = 64, gap = 22;
    const total = n * bw + (n - 1) * gap;
    const x0 = W / 2 - total / 2 + 60;
    screenText(scr, "STAGE", x0 - 90, H * 0.82, { size: 36, color: "#9aa6ba", glow: 0 });
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (bw + gap);
      const y = H * 0.82 - 18;
      const filled = i < completed;
      const current = !done && i === completed;
      ctx.save();
      ctx.lineWidth = 4;
      ctx.strokeStyle = filled ? "#5dff8a" : current ? "#ffffff" : "#4a5566";
      ctx.fillStyle = filled ? "#5dff8a" : "transparent";
      ctx.shadowColor = filled ? "#5dff8a" : "transparent";
      ctx.shadowBlur = filled ? 12 : 0;
      if (filled) ctx.fillRect(x, y, bw, 36);
      ctx.strokeRect(x, y, bw, 36);
      ctx.restore();
    }
    // input progress dots (what has been entered this stage)
    if (this.phase === "input" && !done) {
      for (let i = 0; i < this.stage; i++) {
        ctx.save();
        ctx.fillStyle = i < this.inputIndex ? "#ffd21a" : "#3a4250";
        ctx.beginPath();
        ctx.arc(W - 60 - (this.stage - 1 - i) * 34, H * 0.82, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    scr.update();
  }

  freeze() {
    this.frozen = true;
    for (const k of this.keys.values()) this.setLevel(k, k.target);
    this.disc.set(0);
  }

  debugSolution() {
    const lines = [L.solutionText(this.s, this.env.flight, this.stage, this.env.strikes())];
    lines.push(`Phase ${this.phase}, entered ${this.inputIndex}/${this.stage}`);
    return lines.join("\n");
  }

  async debugSolve() {
    if (this.solved || this.autoSolving) return;
    this.autoSolving = true;
    while (!this.solved && this.phase !== "done") {
      if (this.phase === "pause") {
        await this.tweens.wait(0.2);
        continue;
      }
      const want = L.expectedPresses(this.s, this.stage, this.env.flight, this.env.strikes())[this.inputIndex];
      this.press(want);
      await this.tweens.wait(0.3);
    }
    this.autoSolving = false;
  }
}
