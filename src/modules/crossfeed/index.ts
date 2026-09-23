import * as THREE from "three";
import { sound } from "../../audio/sfx";
import { GameModule, type ModuleMeta } from "../../core/Module";
import { Easing } from "../../core/tween";
import { button, cylinder, FONTS, hitBox, label, led, mat, plate, screen, screenText, slab, type Button, type Led, type Screen } from "../../render/kit";
import * as L from "./logic";

// Schematic plane (module units)
const SX = 0, SY = 0.045, SW = 0.82, SH = 0.5;
const PPU = 1150;
const ROW_Y: Record<L.Tank, number> = { 1: 0.19, 2: 0.045, 3: -0.1 };
const FEED_Y: Record<L.Feed, number> = { A: 0.19, B: 0.045, C: -0.1 };
const TANK_X0 = -0.395, TANK_X1 = -0.255;
const VALVE_X = -0.165;
const BEND_X = -0.075;
const FEED_X = 0.315, FEED_R = 0.052;
const GLASS_Z = 0.034;

const PIPE_INK: Record<L.PipeColor, { core: string; fuel: string }> = {
  red: { core: "#d42a1f", fuel: "#ffd0c8" },
  blue: { core: "#1f5fd6", fuel: "#cfe4ff" },
  black: { core: "#15161a", fuel: "#9aa3ae" },
};

interface Valve {
  tank: L.Tank;
  group: THREE.Group;
  handle: THREE.Group;
  lamp: Led;
}

export default class FuelCrossfeed extends GameModule {
  static meta: ModuleMeta = { id: "crossfeed", name: "FUEL CROSSFEED", kind: "regular", difficulty: 3 };

  private s!: L.CrossfeedState;
  private page = 0;
  private closed = new Set<L.Tank>();
  private valves: Valve[] = [];
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private tex!: THREE.CanvasTexture;
  private pageScr!: Screen;
  private next!: Button;
  private flowLed!: Led;
  private busy = false;
  private frozen = false;
  /** 0..1 progress of fuel filling the pipes after a page change. */
  private fill = 1;
  private flowT = 0;
  private drawAcc = 1;
  private errFlash = 0;
  private done = false;
  /** Per-pipe flow speed multiplier (eases to 0 when closed). */
  private flowSpeed = new Map<L.Tank, number>();
  private flowOffset = new Map<L.Tank, number>();

  build() {
    this.s = L.generate(this.env.rng);
    const r = this.root;

    // --- schematic frame ------------------------------------------------------
    const back = plate(0.9, 0.6, mat.darkMetal(), 0.014);
    back.position.set(SX, SY, 0);
    r.add(back);
    const frame = slab(SW + 0.03, SH + 0.03, 0.03, 0.012, mat.bezel());
    frame.position.set(SX, SY, 0.004);
    r.add(frame);

    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.round(SW * PPU);
    this.canvas.height = Math.round(SH * PPU);
    this.ctx = this.canvas.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, color: 0xe6e6e6 }));
    face.position.set(SX, SY, GLASS_Z - 0.001);
    r.add(face);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), mat.glass());
    glass.position.set(SX, SY, GLASS_Z + 0.002);
    glass.renderOrder = 3;
    r.add(glass);

    // --- valves (one per tank row; shown when that tank has a pipe) -----------
    for (const tank of [1, 2, 3] as L.Tank[]) this.buildValve(tank);

    // --- bottom row: page display, flow LED, NEXT PAGE -----------------------
    const bottom = plate(0.9, 0.16, mat.paint(0x1d2229, 0.6), 0.014);
    bottom.position.set(0, -0.355, 0);
    r.add(bottom);
    this.pageScr = screen(0.22, 0.085, "amber", 1600);
    this.pageScr.mesh.position.set(-0.27, -0.355, 0.014);
    r.add(this.pageScr.mesh);
    const pl = label("PAGE", { size: 0.03, color: "#cfd6de", tracking: 0.2 });
    pl.position.set(-0.27, -0.28, 0.015);
    r.add(pl);

    this.flowLed = led(0x37ff6b, 0.017);
    this.flowLed.mesh.position.set(-0.07, -0.34, 0.014);
    r.add(this.flowLed.mesh);
    const fl = label("FLOW", { size: 0.03, color: "#cfd6de" });
    fl.position.set(-0.07, -0.395, 0.015);
    r.add(fl);

    this.next = button({ w: 0.25, h: 0.1, depth: 0.045, color: 0x1f6b3a, backlit: true, glowColor: 0x37ff6b, label: "NEXT PAGE ▸", labelSize: 0.038, labelColor: "#0d2a16" });
    this.next.mesh.position.set(0.25, -0.355, 0.014);
    this.next.setLit(0.25);
    this.next.cap.add(hitBox(0.27, 0.12, 0.08));
    r.add(this.next.mesh);
    this.interact(this.next.cap, {
      enabled: () => !this.solved && !this.busy && !this.frozen,
      down: () => this.pressNext(),
    });

    this.showPage(true);
    this.drawPageDisplay();
  }

  private buildValve(tank: L.Tank) {
    const g = new THREE.Group();
    g.position.set(VALVE_X, ROW_Y[tank], GLASS_Z);
    const ring = cylinder(0.042, 0.046, 0.01, mat.darkMetal(), 40);
    g.add(ring);
    const body = cylinder(0.033, 0.036, 0.022, mat.darkMetal(), 6);
    body.position.z = 0.008;
    g.add(body);
    const handle = new THREE.Group();
    handle.position.z = 0.03;
    const yellow = mat.paint(0xe8a800, 0.7);
    const bar = slab(0.12, 0.028, 0.016, 0.008, yellow);
    handle.add(bar);
    const hub = cylinder(0.02, 0.022, 0.024, yellow, 24);
    handle.add(hub);
    const cap = cylinder(0.009, 0.009, 0.004, mat.darkMetal(), 16);
    cap.position.z = 0.024;
    handle.add(cap);
    // arrow notch on the bar so rotation reads clearly
    const notch = slab(0.03, 0.006, 0.002, 0.001, mat.rubber());
    notch.position.set(0.035, 0, 0.016);
    handle.add(notch);
    handle.add(hitBox(0.13, 0.1, 0.05));
    g.add(handle);
    const lampLed = led(0x37ff6b, 0.009);
    lampLed.mesh.position.set(0, -0.056, 0);
    g.add(lampLed.mesh);
    g.scale.setScalar(0.001);
    g.visible = false;
    this.root.add(g);
    const v: Valve = { tank, group: g, handle, lamp: lampLed };
    this.valves.push(v);
    this.interact(handle, {
      enabled: () => !this.solved && !this.busy && !this.frozen && this.hasPipe(tank) && !this.closed.has(tank),
      down: () => this.closeValve(v),
    });
  }

  private hasPipe(tank: L.Tank) {
    return this.s.pages[this.page].some((p) => p.tank === tank);
  }

  private showPage(first = false) {
    this.closed.clear();
    this.fill = 0;
    for (const v of this.valves) {
      const on = this.hasPipe(v.tank);
      v.handle.rotation.z = 0;
      v.lamp.set(on ? 1 : 0, 0x37ff6b);
      this.flowSpeed.set(v.tank, 1);
      this.flowOffset.set(v.tank, Math.random() * 100);
      if (on) {
        v.group.visible = true;
        v.group.scale.setScalar(0.001);
        const delay = first ? 0.1 : 0.25 + v.tank * 0.07;
        void this.tweens.wait(delay).then(() => {
          if (!first) this.env.sfx("knob_detent", { volume: 0.35, rate: 1.1 + v.tank * 0.08 });
          return this.tweens.run(0.4, (k) => v.group.scale.setScalar(Math.max(0.001, k)), Easing.outBack);
        });
      } else {
        v.group.visible = false;
      }
    }
    void this.tweens.to(this, "fill", 1, first ? 0.6 : 0.9, Easing.inOutQuad);
  }

  private async closeValve(v: Valve) {
    const err = L.checkClose(this.s, this.page, v.tank, this.env.flight);
    this.closed.add(v.tank);
    if (err) {
      this.strike(err);
      this.errFlash = 1.2;
    }
    this.env.sfx("knob_turn", { volume: 0.7 });
    v.lamp.set(1, 0xff3a22);
    await this.tweens.to(v.handle.rotation, "z", Math.PI / 2, 0.28, Easing.outBack);
    this.env.sfx("lever_clunk", { volume: 0.45, rate: 1.3 });
    // a little judder of the valve body as the flow slams shut
    void this.tweens.run(0.3, (t) => {
      v.group.position.x = VALVE_X + Math.sin(t * 50) * 0.003 * (1 - t);
    });
  }

  private async pressNext() {
    this.busy = true;
    this.next.setPressed(true);
    this.env.sfx("push_button", { volume: 0.7 });
    await this.tweens.wait(0.09);
    const err = L.checkNext(this.s, this.page, [...this.closed], this.env.flight);
    if (err) {
      this.strike(err);
      this.errFlash = 1.4;
      this.next.setLit(0);
      await this.springBack();
      this.next.setLit(0.25);
      this.busy = false;
      return;
    }
    await this.springBack();
    if (this.page >= L.PAGE_COUNT - 1) {
      this.done = true;
      this.drawPageDisplay();
      this.env.sfx("crank", { volume: 0.4, rate: 1.2 });
      await this.tweens.wait(0.6);
      this.pass();
      this.next.setLit(0.6);
      this.busy = false;
      return;
    }
    // page change: drain, swap, refill
    this.env.sfx("whoosh_soft", { volume: 0.4 });
    await this.drain();
    this.page++;
    this.drawPageDisplay();
    sound.tone(660, 0.06, 0.05, "square");
    this.showPage();
    await this.tweens.wait(0.5);
    this.busy = false;
  }

  private async springBack() {
    const cap = this.next.cap;
    await this.tweens.to(cap.position, "z", 0.02, 0.35, Easing.outElastic);
  }

  private async drain() {
    const hide = this.valves.filter((v) => v.group.visible);
    for (const v of hide) void this.tweens.run(0.2, (k) => v.group.scale.setScalar(Math.max(0.001, 1 - k)), Easing.inQuad);
    await this.tweens.to(this, "fill", 0, 0.35, Easing.inQuad);
    for (const v of hide) v.group.visible = false;
  }

  update(dt: number, t: number) {
    super.update(dt, t);
    if (this.frozen) return;
    this.flowT += dt;
    let anyFlow = false;
    for (const p of this.s.pages[this.page]) {
      const target = this.closed.has(p.tank) ? 0 : 1;
      const cur = this.flowSpeed.get(p.tank) ?? 1;
      const next = cur + (target - cur) * Math.min(1, dt * 4);
      this.flowSpeed.set(p.tank, next);
      this.flowOffset.set(p.tank, (this.flowOffset.get(p.tank) ?? 0) + dt * 90 * next);
      if (next > 0.05) anyFlow = true;
    }
    this.flowLed.set(anyFlow ? 0.6 + 0.4 * Math.sin(t * 9) : 0, 0x37ff6b);
    if (this.errFlash > 0) {
      const before = Math.floor(this.errFlash * 8) % 2;
      this.errFlash = Math.max(0, this.errFlash - dt);
      if (Math.floor(this.errFlash * 8) % 2 !== before || this.errFlash === 0) this.drawPageDisplay();
    }
    // redraw the schematic at ~30 fps
    this.drawAcc += dt;
    if (this.drawAcc >= 1 / 30) {
      this.drawAcc = 0;
      this.drawSchematic(t);
    }
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------

  private px(x: number) {
    return (x - SX + SW / 2) * PPU;
  }
  private py(y: number) {
    return (SY + SH / 2 - y) * PPU;
  }

  private pipePath(p: L.Pipe): [number, number][] {
    const yt = ROW_Y[p.tank], yf = FEED_Y[p.feed];
    return [
      [this.px(TANK_X1), this.py(yt)],
      [this.px(BEND_X), this.py(yt)],
      [this.px(FEED_X - FEED_R - 0.07), this.py(yf)],
      [this.px(FEED_X - FEED_R + 0.004), this.py(yf)],
    ];
  }

  private strokePath(pts: [number, number][]) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  private pathLength(pts: [number, number][]) {
    let l = 0;
    for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return l;
  }

  private drawSchematic(t: number) {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    // enamel background with a faint engineering grid
    ctx.fillStyle = "#d8dcd6";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(60,80,90,0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 23) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 23) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, "rgba(255,255,255,0.15)");
    vg.addColorStop(1, "rgba(0,0,0,0.18)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#39424c";
    ctx.font = `700 38px ${FONTS.label}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("FUEL  X-FEED  SYNOPTIC", 20, 26);
    ctx.textAlign = "right";
    ctx.fillText(`PG ${this.page + 1}`, W - 20, 26);

    const pipes = this.s.pages[this.page];
    const feedFlow: Record<L.Feed, number> = { A: 0, B: 0, C: 0 };
    for (const p of pipes) feedFlow[p.feed] = Math.max(feedFlow[p.feed], (this.flowSpeed.get(p.tank) ?? 0) * this.fill);

    // pipes: grey casing, coloured core, flowing fuel dashes
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const p of this.fill > 0.01 ? pipes : []) {
      const pts = this.pipePath(p);
      const len = this.pathLength(pts);
      const shown = len * this.fill;
      ctx.save();
      ctx.setLineDash([shown, len + 10]);
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 40;
      ctx.translate(3, 5);
      this.strokePath(pts);
      ctx.translate(-3, -5);
      ctx.strokeStyle = "#6c747d";
      ctx.lineWidth = 38;
      this.strokePath(pts);
      ctx.strokeStyle = PIPE_INK[p.color].core;
      ctx.lineWidth = 26;
      this.strokePath(pts);
      ctx.restore();
      const speed = this.flowSpeed.get(p.tank) ?? 0;
      if (this.fill > 0.98 && speed > 0.02) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, speed * 1.2);
        ctx.setLineDash([16, 22]);
        ctx.lineDashOffset = -(this.flowOffset.get(p.tank) ?? 0);
        ctx.strokeStyle = PIPE_INK[p.color].fuel;
        ctx.lineWidth = 8;
        this.strokePath(pts);
        ctx.restore();
      }
      if (this.closed.has(p.tank) && this.fill > 0.98) {
        // blocked-flow marker right after the valve
        const x = this.px(VALVE_X + 0.055), y = this.py(ROW_Y[p.tank]);
        ctx.save();
        ctx.fillStyle = "#b8231a";
        ctx.fillRect(x - 5, y - 22, 10, 44);
        ctx.restore();
      }
    }

    // tanks
    for (const tank of [1, 2, 3] as L.Tank[]) {
      const x0 = this.px(TANK_X0), x1 = this.px(TANK_X1);
      const yc = this.py(ROW_Y[tank]);
      const h = 0.1 * PPU;
      const active = pipes.some((p) => p.tank === tank);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      this.roundRect(x0 + 4, yc - h / 2 + 6, x1 - x0, h, 14);
      ctx.fill();
      ctx.fillStyle = "#f3f1ea";
      ctx.strokeStyle = "#2a3038";
      ctx.lineWidth = 6;
      this.roundRect(x0, yc - h / 2, x1 - x0, h, 14);
      ctx.fill();
      // fuel level with a sloshing surface
      ctx.save();
      ctx.clip();
      const level = yc + h / 2 - h * (active ? 0.62 : 0.3);
      ctx.fillStyle = active ? "#f2b233" : "#c9c3b3";
      ctx.beginPath();
      ctx.moveTo(x0, yc + h / 2);
      for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, level + Math.sin(x * 0.05 + t * 3 + tank) * 3);
      ctx.lineTo(x1, yc + h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      this.roundRect(x0, yc - h / 2, x1 - x0, h, 14);
      ctx.stroke();
      ctx.fillStyle = "#15181c";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `700 36px ${FONTS.label}`;
      ctx.fillText("TANK", x0 + 12, yc - 14);
      ctx.font = `800 68px ${FONTS.label}`;
      ctx.textAlign = "right";
      ctx.fillText(String(tank), x1 - 12, yc + 4);
      ctx.restore();
    }

    // feeds
    for (const feed of L.FEEDS) {
      const x = this.px(FEED_X), y = this.py(FEED_Y[feed]);
      const r = FEED_R * PPU;
      const flow = feedFlow[feed];
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath(); ctx.arc(x + 4, y + 6, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = flow > 0.05 ? `rgb(${Math.round(243 - 170 * flow)},${Math.round(241 - 10 * flow)},${Math.round(234 - 150 * flow)})` : "#f3f1ea";
      ctx.strokeStyle = "#2a3038";
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // spinning impeller tick when fuel arrives
      if (flow > 0.05) {
        ctx.strokeStyle = "rgba(20,60,30,0.5)";
        ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          const a = t * 6 * flow + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(x, y, r * 0.78, a, a + 0.6);
          ctx.stroke();
        }
      }
      ctx.fillStyle = "#15181c";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 64px ${FONTS.label}`;
      ctx.fillText(feed, x, y + 3);
      ctx.font = `700 36px ${FONTS.label}`;
      ctx.fillStyle = "#39424c";
      ctx.fillText("FEED", x, y + r + 24);
      ctx.restore();
    }
    if (this.done) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.88);
      ctx.rotate(-0.06);
      ctx.strokeStyle = "#1f9e46";
      ctx.fillStyle = "rgba(31,158,70,0.12)";
      ctx.lineWidth = 6;
      this.roundRect(-190, -34, 380, 68, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1f9e46";
      ctx.font = `800 46px ${FONTS.label}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CROSSFEED NORMAL", 0, 3);
      ctx.restore();
    }
    this.tex.needsUpdate = true;
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  private drawPageDisplay() {
    const scr = this.pageScr;
    scr.clear();
    const err = this.errFlash > 0 && Math.floor(this.errFlash * 8) % 2 === 0;
    const txt = this.done ? "DONE" : err ? "ERR" : `${this.page + 1}/${L.PAGE_COUNT}`;
    screenText(scr, txt, scr.width / 2, scr.height / 2 + 4, { size: 96, color: err ? "#ff3a22" : this.done ? "#5dff8a" : scr.ink, glow: 16 });
    scr.update();
  }

  freeze() {
    this.frozen = true;
  }

  debugSolution() {
    return L.solutionText(this.s, this.env.flight, this.page) + `\nClosed now: ${[...this.closed].join(",") || "-"}`;
  }

  async debugSolve() {
    if (this.solved || this.busy) return;
    while (!this.solved) {
      if (this.busy) {
        await this.tweens.wait(0.1);
        continue;
      }
      const todo = L.decidePage(this.s, this.page, this.env.flight).filter((v) => v.close && !this.closed.has(v.pipe.tank));
      if (todo.length) {
        await this.closeValve(this.valves.find((v) => v.tank === todo[0].pipe.tank)!);
        continue;
      }
      await this.pressNext();
    }
  }
}

