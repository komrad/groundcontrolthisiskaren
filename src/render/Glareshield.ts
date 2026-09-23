import * as THREE from "three";
import type { FlightInfo } from "../core/flight";
import { button, COLORS, FONTS, label, lamp, mat, screen, scanlines, screw, sevenSegment, slab, type Button, type Lamp, type Screen } from "./kit";

export type KarenMood = "idle" | "talk" | "eyeroll" | "yell" | "smug" | "phone";

/**
 * The strip under the windshield: ATC video link (Karen), master warning/caution, the countdown clock,
 * strike lamps, the tail-number placard and the annunciator lights.
 * Face plane is local z = 0, 4.0 wide x 0.8 tall, centred on the origin.
 */
export class Glareshield {
  readonly group = new THREE.Group();
  readonly clock: Screen;
  readonly atc: Screen;
  readonly masterWarn: Button;
  readonly masterCaution: Button;
  readonly strikeLamps: Lamp[] = [];
  private karenImgs = new Map<KarenMood, HTMLImageElement>();
  private mood: KarenMood = "idle";
  private moodUntil = 0;
  private talking = 0;
  private level = 0;
  private lastClock = "";
  private warnOn = false;
  private cautionOn = false;
  private linkState: "offline" | "connecting" | "online" = "offline";

  constructor(flight: FlightInfo) {
    const g = this.group;
    // Body of the glareshield: face + hood
    const face = slab(4.1, 0.86, 0.06, 0.03, mat.plastic());
    face.position.z = -0.06;
    g.add(face);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 1.1), mat.rubber());
    hood.position.set(0, 0.46, -0.45);
    hood.receiveShadow = true;
    g.add(hood);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 16), mat.rubber());
    lip.rotation.z = Math.PI / 2;
    lip.position.set(0, 0.46, 0.05);
    g.add(lip);

    // ATC video link
    this.atc = screen(0.78, 0.56, "color", 900);
    this.atc.mesh.position.set(-1.55, -0.02, 0);
    g.add(this.atc.mesh);
    const atcLbl = label("ATC LINK", { size: 0.035, tracking: 0.2 });
    atcLbl.position.set(-1.55, -0.36, 0.01);
    g.add(atcLbl);

    // Master warning / caution
    this.masterWarn = button({ w: 0.2, h: 0.13, backlit: true, color: 0x3a0505, glowColor: COLORS.red, label: "MASTER\nWARNING", labelColor: "#ff9a8a", labelSize: 0.03 });
    this.masterWarn.mesh.position.set(-0.92, 0.12, 0);
    this.masterCaution = button({ w: 0.2, h: 0.13, backlit: true, color: 0x3a2605, glowColor: COLORS.amber, label: "MASTER\nCAUTION", labelColor: "#ffd08a", labelSize: 0.03 });
    this.masterCaution.mesh.position.set(-0.92, -0.14, 0);
    g.add(this.masterWarn.mesh, this.masterCaution.mesh);

    // Countdown clock
    this.clock = screen(0.86, 0.3, "color", 900);
    this.clock.mesh.position.set(-0.1, 0.13, 0);
    g.add(this.clock.mesh);
    const tl = label("TIME TO IMPACT", { size: 0.03, tracking: 0.25, color: "#ffb0a0" });
    tl.position.set(-0.1, 0.33, 0.01);
    g.add(tl);

    // Strike lamps
    for (let i = 0; i < 2; i++) {
      const l = lamp("✕", COLORS.red, 0.13, 0.13);
      l.mesh.position.set(0.5 + i * 0.17, 0.13, 0);
      g.add(l.mesh);
      this.strikeLamps.push(l);
    }
    const sl = label("STRIKES", { size: 0.028, tracking: 0.25 });
    sl.position.set(0.585, 0.26, 0.01);
    g.add(sl);

    // Tail number placard (engraved metal)
    const placard = slab(0.9, 0.17, 0.012, 0.01, new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.7, metalness: 0.35 }));
    placard.position.set(0.1, -0.2, 0);
    g.add(placard);
    for (const sx of [-1, 1]) {
      const s = screw(0.012);
      s.position.set(0.1 + sx * 0.41, -0.2, 0.012);
      g.add(s);
    }
    const tailLbl = label("TAIL No.", { size: 0.028, color: "#1c1f24", backlit: false, weight: 700, tracking: 0.2 });
    tailLbl.position.set(-0.23, -0.2, 0.014);
    g.add(tailLbl);
    const tail = label(flight.tailNumber, { size: 0.085, color: "#15171a", backlit: false, weight: 700, font: FONTS.mono, tracking: 0.12 });
    tail.position.set(0.2, -0.2, 0.014);
    g.add(tail);

    // Annunciators
    const annLbl = label("ANNUNCIATORS", { size: 0.028, tracking: 0.25 });
    annLbl.position.set(1.45, 0.33, 0.01);
    g.add(annLbl);
    const slots = flight.annunciators;
    const cols = 3;
    const grid = new THREE.Group();
    grid.position.set(1.45, 0.02, 0);
    g.add(grid);
    for (let i = 0; i < 6; i++) {
      const a = slots[i];
      const x = ((i % cols) - 1) * 0.3;
      const y = i < cols ? 0.11 : -0.1;
      if (!a) {
        const blank = slab(0.26, 0.15, 0.02, 0.006, mat.bezel());
        blank.position.set(x, y, 0);
        grid.add(blank);
        continue;
      }
      const l = lamp(a.label, a.lit ? COLORS.amber : 0x8899aa, 0.24, 0.13);
      l.set(a.lit ? 1 : 0);
      l.mesh.position.set(x, y, 0);
      grid.add(l.mesh);
    }

    this.drawClock("--:--", 0);
    this.drawAtc(0);
  }

  loadKaren(imgs: Partial<Record<KarenMood, HTMLImageElement>>) {
    for (const [k, v] of Object.entries(imgs)) if (v) this.karenImgs.set(k as KarenMood, v);
  }

  setLink(state: "offline" | "connecting" | "online") {
    this.linkState = state;
  }

  /** Temporarily show an expression. */
  setMood(mood: KarenMood, seconds = 3) {
    this.mood = mood;
    this.moodUntil = performance.now() + seconds * 1000;
  }

  /** Output level of Karen's voice (0..1), drives the talking animation. */
  setVoiceLevel(level: number) {
    this.level = level;
    if (level > 0.05) this.talking = 0.25;
  }

  setStrikes(n: number) {
    this.strikeLamps.forEach((l, i) => l.set(i < n));
  }

  setAlarms(warn: boolean, caution: boolean) {
    this.warnOn = warn;
    this.cautionOn = caution;
  }

  private drawClock(text: string, strikes: number) {
    const s = this.clock;
    s.clear();
    const col = strikes >= 2 ? "#ff3322" : strikes === 1 ? "#ff7a22" : "#ff4a2a";
    sevenSegment(s.ctx, text, 50, 50, s.height - 100, col, "rgba(255,80,40,0.06)");
    scanlines(s, 0.12);
    s.update();
  }

  private drawAtc(t: number) {
    const s = this.atc;
    const { ctx, width: W, height: H } = s;
    s.clear();
    if (this.linkState !== "online") {
      // static noise
      const img = ctx.createImageData(W / 4, H / 4);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * (this.linkState === "connecting" ? 160 : 60);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      const tmp = document.createElement("canvas");
      tmp.width = W / 4;
      tmp.height = H / 4;
      tmp.getContext("2d")!.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, W, H);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, H / 2 - 40, W, 80);
      ctx.font = `700 44px ${FONTS.mono}`;
      ctx.fillStyle = this.linkState === "connecting" ? "#ffd23a" : "#ff5a3a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.linkState === "connecting" ? "CONNECTING…" : "NO SIGNAL", W / 2, H / 2);
    } else {
      let mood: KarenMood = performance.now() < this.moodUntil ? this.mood : "idle";
      if (mood === "idle" && this.talking > 0) mood = Math.sin(t * 18) > -0.2 ? "talk" : "idle";
      const img = this.karenImgs.get(mood) ?? this.karenImgs.get("idle");
      if (img) {
        // cover-fit and a little breathing zoom
        const z = 1.02 + 0.01 * Math.sin(t * 0.8);
        const scale = Math.max(W / img.width, H / img.height) * z;
        const iw = img.width * scale, ih = img.height * scale;
        ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2 + 20, iw, ih);
      } else {
        ctx.fillStyle = "#223";
        ctx.fillRect(0, 0, W, H);
      }
      // HUD overlay
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(0, 0, W, 48);
      ctx.font = `700 30px ${FONTS.mono}`;
      ctx.fillStyle = "#ff3b3b";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      if (Math.sin(t * 4) > 0) {
        ctx.beginPath();
        ctx.arc(24, 24, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#e8f4ff";
      ctx.fillText("GND CTL · KAREN", 44, 25);
      // voice meter
      const bars = 14;
      for (let i = 0; i < bars; i++) {
        const v = this.level * (0.6 + 0.4 * Math.sin(t * 25 + i * 1.7));
        ctx.fillStyle = i / bars < v ? "#5dff8a" : "rgba(255,255,255,0.12)";
        ctx.fillRect(W - 20 - (bars - i) * 14, 14, 9, 20);
      }
    }
    scanlines(s, 0.2);
    // slight vignette
    const grd = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
    grd.addColorStop(0, "rgba(0,0,0,0)");
    grd.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    s.update();
  }

  private atcAccum = 0;

  update(dt: number, t: number, clockText: string, strikes: number) {
    const key = clockText + strikes;
    if (key !== this.lastClock) {
      this.lastClock = key;
      this.drawClock(clockText, strikes);
    }
    this.talking = Math.max(0, this.talking - dt);
    this.atcAccum += dt;
    if (this.atcAccum > 1 / 20) {
      this.atcAccum = 0;
      this.drawAtc(t);
    }
    const blink = Math.sin(t * 7) > 0 ? 1 : 0.15;
    this.masterWarn.setLit(this.warnOn ? blink : 0);
    this.masterCaution.setLit(this.cautionOn ? blink : 0);
  }
}
