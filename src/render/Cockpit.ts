import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutlinePass } from "three/examples/jsm/postprocessing/OutlinePass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Game } from "../core/Game";
import type { GameModule, Interactive, PointerInfo } from "../core/Module";
import { Housing, blankSlot } from "./Housing";
import { Glareshield } from "./Glareshield";
import { Pedestal } from "./Pedestal";
import { Sky } from "./Sky";
import { label, mat, roundedBox, screw, slab } from "./kit";
import type { Assets } from "./assets";

export type ViewName = "main" | "overhead" | "pedestal";

interface Slot {
  group: THREE.Group;
  panel: "main" | "overhead";
  module?: GameModule;
  housing?: Housing;
}

type Focus = { kind: "slot"; slot: Slot } | { kind: "glare" } | { kind: "pedestal" } | null;

const PITCH = 1.12;

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    vignette: { value: 1.0 },
    alarm: { value: 0 },
    glitch: { value: 0 },
    fade: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time, vignette, alarm, glitch, fade;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      float g = glitch;
      if (g > 0.0) {
        float band = step(0.92, hash(vec2(floor(uv.y * 40.0), floor(time * 30.0))));
        uv.x += band * (hash(vec2(time, uv.y)) - 0.5) * 0.08 * g;
      }
      float ca = 0.0015 + 0.006 * g;
      vec2 dir = (uv - 0.5);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir * ca).b;
      float v = smoothstep(0.95, 0.25, length(dir) * vignette);
      col *= mix(0.55, 1.0, v);
      col += alarm * vec3(0.35, 0.0, 0.0) * (1.0 - v * 0.6);
      col += (hash(uv * 800.0 + time) - 0.5) * 0.035;
      col = mix(col, vec3(0.0), fade);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class Cockpit {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
  readonly sky: Sky;
  readonly glare: Glareshield;
  readonly pedestal: Pedestal;
  readonly slots: Slot[] = [];
  private composer: EffectComposer;
  private outline: OutlinePass;
  private finalPass: ShaderPass;
  private mainPanel = new THREE.Group();
  private overhead = new THREE.Group();
  private pedGroup = new THREE.Group();
  private glareGroup = new THREE.Group();
  private alarmLight = new THREE.PointLight(0xff2010, 0, 12, 1.5);
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2(9, 9);
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camUp = new THREE.Vector3(0, 1, 0);
  private tgtPos = new THREE.Vector3();
  private tgtLook = new THREE.Vector3();
  private tgtUp = new THREE.Vector3(0, 1, 0);
  view: ViewName = "main";
  focus: Focus = null;
  private held: { it: Interactive; x: number; y: number; t0: number; button: number } | null = null;
  private hovered: THREE.Object3D | null = null;
  private shake = 0;
  private glitch = 0;
  private alarm = 0;
  turbulence = 0.3;
  fade = 0;
  enabled = true;
  /** Hooks for the app. */
  onFocusChange?: (label: string | null) => void;
  onInteract?: () => void;
  /** Master warning / caution button pressed (while zoomed on the glareshield). */
  onSilence?: () => void;

  constructor(private canvas: HTMLCanvasElement, private game: Game, private assets: Assets) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    this.scene.background = new THREE.Color(0x020308);

    this.sky = new Sky(assets.tex.sky_storm ?? null, assets.tex.sky_runway ?? null);
    this.scene.add(this.sky.group);

    this.buildLights();
    this.buildShell();

    // Main panel: 3 x 2 slots
    this.mainPanel.position.set(0, 0.1, 0);
    this.mainPanel.rotation.x = -0.1;
    this.scene.add(this.mainPanel);
    const mainBack = roundedBox(3 * PITCH + 0.4, 2 * PITCH + 0.3, 0.3, 0.05, mat.panel());
    mainBack.position.z = -0.25;
    this.mainPanel.add(mainBack);

    // Overhead: 3 x 2 slots, above and behind the windshield, facing down at the pilot
    this.overhead.position.set(0, 4.35, 3.55);
    this.overhead.rotation.x = 1.12;
    this.scene.add(this.overhead);
    const ohBack = roundedBox(3 * PITCH + 0.5, 2 * PITCH + 0.5, 0.3, 0.05, mat.panel());
    ohBack.position.z = -0.25;
    this.overhead.add(ohBack);
    const ohLbl = label("OVERHEAD PANEL", { size: 0.06, tracking: 0.35 });
    ohLbl.position.set(0, PITCH + 0.15, 0.001);
    this.overhead.add(ohLbl);

    for (const [panel, group] of [["main", this.mainPanel], ["overhead", this.overhead]] as const) {
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 3; col++) {
          const g = new THREE.Group();
          g.position.set((col - 1) * PITCH, (0.5 - row) * PITCH, 0);
          group.add(g);
          this.slots.push({ group: g, panel });
        }
    }

    // Place modules: fill the main panel first, then the overhead, in a shuffled order per panel.
    const order = [...this.game.rng.fork("layout").shuffle([0, 1, 2, 3, 4, 5]), ...this.game.rng.fork("layout2").shuffle([6, 7, 8, 9, 10, 11])];
    const mods = this.game.modules;
    mods.forEach((m, i) => {
      const slot = this.slots[order[i]];
      if (!slot) return;
      m.build();
      const h = new Housing(m);
      slot.module = m;
      slot.housing = h;
      slot.group.add(h.group);
    });
    this.slots.forEach((s, i) => {
      if (!s.module) s.group.add(blankSlot(i + this.game.rng.int(0, 99)));
    });

    // Glareshield
    this.glare = new Glareshield(this.game.flight);
    this.glare.loadKaren(assets.karen);
    this.glareGroup.add(this.glare.group);
    this.glareGroup.position.set(0, 1.78, 0.45);
    this.glareGroup.rotation.x = -0.05;
    this.scene.add(this.glareGroup);

    // Pedestal
    this.pedestal = new Pedestal(this.game.flight, { polaroid: assets.tex.polaroid_karen });
    this.pedGroup.add(this.pedestal.group);
    this.pedGroup.position.set(0, -2.35, 2.9);
    this.pedGroup.rotation.x = -0.8;
    this.scene.add(this.pedGroup);

    // Post-processing
    const size = new THREE.Vector2(canvas.clientWidth || 1280, canvas.clientHeight || 720);
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.outline = new OutlinePass(size, this.scene, this.camera);
    this.outline.edgeStrength = 4;
    this.outline.edgeGlow = 0.6;
    this.outline.edgeThickness = 1.5;
    this.outline.pulsePeriod = 1.6;
    this.outline.visibleEdgeColor.set(0xffd23a);
    this.outline.hiddenEdgeColor.set(0x5a4a10);
    this.composer.addPass(this.outline);
    this.composer.addPass(new UnrealBloomPass(size, 0.5, 0.45, 0.9));
    this.finalPass = new ShaderPass(FinalShader);
    this.composer.addPass(this.finalPass);
    this.composer.addPass(new OutputPass());

    this.setView("main", true);
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  // ---------------------------------------------------------------------------
  // Scene construction
  // ---------------------------------------------------------------------------

  private buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x4a5a88, 0x120c08, 0.3));
    const dome = new THREE.SpotLight(0xffe2b8, 34, 22, 0.62, 0.75, 1.6);
    dome.position.set(0.6, 3.0, 7.2);
    dome.target.position.set(0, 0.1, 0);
    dome.castShadow = true;
    dome.shadow.mapSize.set(2048, 2048);
    dome.shadow.bias = -0.0004;
    dome.shadow.radius = 4;
    s.add(dome, dome.target);
    const oh = new THREE.SpotLight(0xd8e4ff, 26, 14, 0.9, 0.7, 1.5);
    oh.position.set(0, 0.8, 6);
    oh.target.position.set(0, 4.3, 3.5);
    s.add(oh, oh.target);
    const ped = new THREE.SpotLight(0xffd8a8, 26, 12, 0.8, 0.7, 1.5);
    ped.position.set(0.8, 2.5, 5.2);
    ped.target.position.set(0, -2.3, 2.9);
    ped.castShadow = true;
    ped.shadow.mapSize.set(1024, 1024);
    s.add(ped, ped.target);
    // Cool rim from the storm outside
    const rim = new THREE.DirectionalLight(0x6a7cff, 0.5);
    rim.position.set(-3, 6, -8);
    s.add(rim);
    this.alarmLight.position.set(0, 1.6, 2.2);
    s.add(this.alarmLight);
  }

  private buildShell() {
    const s = this.scene;
    const shell = new THREE.Group();
    s.add(shell);
    const fabric = this.assets.tex.tex_fabric
      ? new THREE.MeshStandardMaterial({ map: this.assets.tex.tex_fabric, color: 0x8a8f99, roughness: 0.95 })
      : new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.95 });

    // Windshield: three panes raked back towards the overhead panel.
    const bottom = new THREE.Vector3(0, 2.2, 0.55);
    const top = new THREE.Vector3(0, 3.78, 2.45);
    const mid = bottom.clone().add(top).multiplyScalar(0.5);
    const h = bottom.distanceTo(top);
    const tilt = Math.atan2(top.z - bottom.z, top.y - bottom.y);
    const frameMat = mat.plastic();
    const paneW = [2.3, 1.7, 1.7];
    const paneX = [0, -2.05, 2.05];
    const paneYaw = [0, 0.45, -0.45];
    for (let i = 0; i < 3; i++) {
      const pane = new THREE.Group();
      pane.position.set(paneX[i], mid.y, mid.z + (i ? 0.35 : 0));
      pane.rotation.set(-tilt, paneYaw[i], 0, "YXZ");
      const glass = this.sky.makeRainGlass(paneW[i], h);
      pane.add(glass);
      shell.add(pane);
      // posts
      for (const sx of [-1, 1]) {
        const post = roundedBox(0.16, h + 0.2, 0.18, 0.05, frameMat);
        post.position.set((sx * paneW[i]) / 2, 0, 0.05);
        pane.add(post);
      }
      if (i === 0) {
        // Two wipers parked on the lower sill, sweeping across the centre pane.
        for (const sx of [-0.55, 0.55]) {
          const pivot = new THREE.Group();
          pivot.position.set(sx, -h / 2 + 0.1, 0.06);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.05, 0.03), mat.rubber());
          arm.position.y = 0.52;
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.04), mat.darkMetal());
          blade.position.set(0, 0.62, 0.02);
          pivot.add(arm, blade);
          pane.add(pivot);
          this.wipers.push(pivot);
        }
      }
      const sill = roundedBox(paneW[i] + 0.2, 0.16, 0.2, 0.05, frameMat);
      sill.position.set(0, -h / 2, 0.05);
      const header = sill.clone();
      header.position.y = h / 2;
      pane.add(sill, header);
    }

    // Side walls with small windows
    for (const sx of [-1, 1]) {
      const wall = roundedBox(0.3, 7, 8, 0.1, fabric);
      wall.position.set(sx * 3.5, 1, 3);
      shell.add(wall);
      const sideWin = new THREE.Group();
      sideWin.position.set(sx * 3.33, 2.6, 2.8);
      sideWin.rotation.y = -sx * Math.PI / 2;
      const g = this.sky.makeRainGlass(1.6, 1.0);
      sideWin.add(g);
      const frame = roundedBox(1.8, 1.2, 0.05, 0.2, mat.plastic());
      frame.position.z = -0.03;
      sideWin.add(frame);
      shell.add(sideWin);
      // Side consoles
      const console = roundedBox(1.2, 0.5, 3.2, 0.12, mat.plastic());
      console.position.set(sx * 2.8, -1.7, 3.2);
      shell.add(console);
    }

    // Ceiling / roof lining
    const roof = roundedBox(7.2, 0.3, 5, 0.1, fabric);
    roof.position.set(0, 5.4, 4.8);
    roof.rotation.x = 0.35;
    shell.add(roof);

    // Lower panel between main panel and pedestal (knee panel)
    const knee = roundedBox(4.0, 1.2, 0.8, 0.1, mat.panel());
    knee.position.set(0, -1.45, 0.9);
    knee.rotation.x = -0.5;
    shell.add(knee);
    for (const sx of [-1, 1]) {
      const vent = new THREE.Group();
      vent.position.set(sx * 1.4, -1.3, 1.3);
      vent.rotation.x = -0.5;
      for (let i = 0; i < 5; i++) {
        const v = slab(0.5, 0.03, 0.01, 0.01, mat.rubber());
        v.position.y = i * 0.07;
        vent.add(v);
      }
      shell.add(vent);
    }

    // Side panels flanking the main panel (with a few decorative gauges)
    for (const sx of [-1, 1]) {
      const side = new THREE.Group();
      side.position.set(sx * 2.55, 0.1, 0.25);
      side.rotation.set(-0.1, -sx * 0.35, 0);
      const back = roundedBox(1.2, 2.5, 0.3, 0.05, mat.panel());
      back.position.z = -0.2;
      side.add(back);
      for (let i = 0; i < 2; i++) side.add(this.decoGauge(0, 0.6 - i * 1.2, i + (sx > 0 ? 2 : 0)));
      for (const [px, py] of [[-0.5, 1.15], [0.5, 1.15], [-0.5, -1.15], [0.5, -1.15]]) {
        const sc = screw(0.02);
        sc.position.set(px, py, -0.05);
        side.add(sc);
      }
      shell.add(side);
    }

    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -3.4, 3);
    shell.add(floor);
  }

  private wipers: THREE.Group[] = [];
  private decoGauges: { needle: THREE.Object3D; phase: number; speed: number }[] = [];

  /** Round steam gauge with a wandering needle (pure decoration). */
  private decoGauge(x: number, y: number, kind: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, -0.05);
    const titles = ["AIRSPEED", "ALTITUDE", "VERT SPEED", "HEADING"];
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 12, 48), mat.darkMetal());
    bezel.position.z = 0.06;
    g.add(bezel);
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#0b0d10";
    ctx.beginPath(); ctx.arc(256, 256, 256, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e8e4da";
    ctx.fillStyle = "#e8e4da";
    ctx.lineWidth = 6;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r0 = i % 5 === 0 ? 190 : 215;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0);
      ctx.lineTo(256 + Math.cos(a) * 238, 256 + Math.sin(a) * 238);
      ctx.stroke();
    }
    ctx.font = "600 44px 'Barlow Condensed', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(titles[kind % 4], 256, 340);
    ctx.fillStyle = "#d9261c";
    ctx.beginPath(); ctx.arc(256, 256, 180, -0.6, -0.2); ctx.lineTo(256, 256); ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48), new THREE.MeshBasicMaterial({ map: tex, color: 0xb8b4a8 }));
    face.position.z = 0.03;
    g.add(face);
    const needle = new THREE.Group();
    needle.position.z = 0.05;
    const n = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.01), new THREE.MeshBasicMaterial({ color: 0xfff2d0, toneMapped: false }));
    n.position.y = 0.15;
    needle.add(n);
    g.add(needle);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.41, 48), mat.glass());
    glass.position.z = 0.07;
    g.add(glass);
    this.decoGauges.push({ needle, phase: Math.random() * 10, speed: 0.3 + Math.random() * 0.5 });
    return g;
  }

  // ---------------------------------------------------------------------------
  // Camera
  // ---------------------------------------------------------------------------

  private viewPose(v: ViewName): { pos: THREE.Vector3; look: THREE.Vector3; up: THREE.Vector3 } {
    switch (v) {
      case "main":
        return { pos: new THREE.Vector3(0, 0.55, 6.1), look: new THREE.Vector3(0, 0.75, 0), up: new THREE.Vector3(0, 1, 0) };
      case "overhead": {
        const look = this.overhead.getWorldPosition(new THREE.Vector3());
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.overhead.getWorldQuaternion(new THREE.Quaternion()));
        return { pos: new THREE.Vector3(0, 0.3, 6.6), look, up };
      }
      case "pedestal": {
        const look = this.pedGroup.getWorldPosition(new THREE.Vector3());
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.pedGroup.getWorldQuaternion(new THREE.Quaternion()));
        return { pos: new THREE.Vector3(0, 1.2, 6.4), look, up };
      }
    }
  }

  setView(v: ViewName, instant = false) {
    this.view = v;
    this.focus = null;
    this.onFocusChange?.(null);
    const p = this.viewPose(v);
    this.tgtPos.copy(p.pos);
    this.tgtLook.copy(p.look);
    this.tgtUp.copy(p.up);
    if (instant) {
      this.camPos.copy(p.pos);
      this.camLook.copy(p.look);
      this.camUp.copy(p.up);
    }
  }

  private focusObject(obj: THREE.Object3D, distance: number, f: Focus, name: string) {
    obj.updateWorldMatrix(true, false);
    const center = obj.getWorldPosition(new THREE.Vector3());
    const q = obj.getWorldQuaternion(new THREE.Quaternion());
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    this.tgtLook.copy(center);
    this.tgtPos.copy(center).addScaledVector(normal, distance);
    this.tgtUp.set(0, 1, 0).applyQuaternion(q);
    this.focus = f;
    this.onFocusChange?.(name);
  }

  focusSlot(slot: Slot) {
    if (!slot.module) return;
    this.view = slot.panel;
    this.focusObject(slot.group, 1.8, { kind: "slot", slot }, slot.module.meta.name);
  }

  focusModuleIndex(i: number) {
    const slot = this.slots.find((s) => s.module === this.game.modules[i]);
    if (slot) this.focusSlot(slot);
  }

  back() {
    if (this.focus) this.setView(this.view);
  }

  cycleView(dir: 1 | -1) {
    const order: ViewName[] = ["overhead", "main", "pedestal"];
    const i = order.indexOf(this.view);
    const next = order[Math.max(0, Math.min(2, i - dir))];
    if (this.focus || next !== this.view) this.setView(next);
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  private bindInput() {
    const c = this.canvas;
    c.addEventListener("pointermove", (e) => this.onMove(e));
    c.addEventListener("pointerdown", (e) => this.onDown(e));
    window.addEventListener("pointerup", (e) => this.onUp(e));
    c.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (this.enabled) this.back();
    });
    c.addEventListener(
      "wheel",
      (e) => {
        if (!this.enabled || this.held) return;
        e.preventDefault();
        if (Math.abs(e.deltaY) < 8) return;
        this.wheelAccum += e.deltaY;
        if (Math.abs(this.wheelAccum) > 60) {
          this.cycleView(this.wheelAccum < 0 ? 1 : -1);
          this.wheelAccum = 0;
        }
      },
      { passive: false },
    );
  }
  private wheelAccum = 0;

  private setNdc(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  private pickInteractive(): { it: Interactive; point: THREE.Vector3 } | null {
    if (this.focus?.kind !== "slot") return null;
    const mod = this.focus.slot.module!;
    if (mod.solved && mod.meta.kind === "regular") return null;
    const objs = mod.interactives.filter((i) => i.enabled?.() ?? true).map((i) => i.object);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.interactive) o = o.parent;
      if (o) return { it: o.userData.interactive as Interactive, point: mod.root.worldToLocal(h.point.clone()) };
    }
    return null;
  }

  private pickFocusable(): Focus {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const targets: THREE.Object3D[] = [...this.slots.filter((s) => s.module).map((s) => s.group), this.glareGroup, this.pedGroup];
    const hit = this.raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o) {
      const slot = this.slots.find((s) => s.group === o);
      if (slot) return { kind: "slot", slot };
      if (o === this.glareGroup) return { kind: "glare" };
      if (o === this.pedGroup) return { kind: "pedestal" };
      o = o.parent;
    }
    return null;
  }

  private onMove(e: PointerEvent) {
    this.setNdc(e);
    if (!this.enabled) return;
    if (this.held) {
      const it = this.held.it;
      const hit = this.pickInteractive();
      const info: PointerInfo = {
        point: hit?.point ?? new THREE.Vector3(),
        dx: e.clientX - this.held.x,
        dy: -(e.clientY - this.held.y),
        held: (performance.now() - this.held.t0) / 1000,
        button: this.held.button,
      };
      it.drag?.(info);
      return;
    }
    this.updateHover();
  }

  private updateHover() {
    let target: THREE.Object3D | null = null;
    let cursor = "default";
    if (this.focus?.kind === "slot") {
      const hit = this.pickInteractive();
      if (hit) {
        target = hit.it.object;
        cursor = "pointer";
      }
    } else if (!this.focus) {
      const f = this.pickFocusable();
      if (f?.kind === "slot") target = f.slot.group;
      else if (f?.kind === "glare") target = this.glare.group;
      else if (f?.kind === "pedestal") target = this.pedestal.group;
      if (target) cursor = "zoom-in";
    }
    if (target !== this.hovered) {
      this.hovered = target;
      this.outline.selectedObjects = target ? [target] : [];
    }
    this.canvas.style.cursor = cursor;
  }

  private onDown(e: PointerEvent) {
    this.setNdc(e);
    if (!this.enabled) return;
    if (e.button === 2) return;
    if (this.focus?.kind === "slot") {
      const hit = this.pickInteractive();
      if (hit) {
        this.canvas.setPointerCapture(e.pointerId);
        this.held = { it: hit.it, x: e.clientX, y: e.clientY, t0: performance.now(), button: e.button };
        hit.it.down?.({ point: hit.point, dx: 0, dy: 0, held: 0, button: e.button });
        this.onInteract?.();
        return;
      }
      // Clicked elsewhere: if on another module, jump there; otherwise zoom out.
      const f = this.pickFocusable();
      if (f?.kind === "slot" && f.slot !== this.focus.slot) this.focusSlot(f.slot);
      else if (!(f?.kind === "slot" && f.slot === this.focus.slot)) this.back();
      return;
    }
    if (this.focus?.kind === "glare") {
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const caps = [this.glare.masterWarn, this.glare.masterCaution];
      const hit = caps.find((b) => this.raycaster.intersectObject(b.cap, true).length);
      if (hit) {
        hit.setPressed(true);
        setTimeout(() => hit.setPressed(false), 150);
        this.onSilence?.();
        return;
      }
    }
    const f = this.pickFocusable();
    if (!f) {
      if (this.focus) this.back();
      return;
    }
    if (f.kind === "slot") this.focusSlot(f.slot);
    else if (f.kind === "glare") {
      if (this.focus?.kind === "glare") this.back();
      else this.focusObject(this.glareGroup, 2.6, f, "GLARESHIELD");
    } else if (f.kind === "pedestal") {
      if (this.focus?.kind === "pedestal") this.back();
      else this.focusObject(this.pedGroup, 3.3, f, "PEDESTAL");
    }
    this.outline.selectedObjects = [];
  }

  private onUp(e: PointerEvent) {
    if (!this.held) return;
    this.setNdc(e);
    const h = this.held;
    this.held = null;
    const hit = this.pickInteractive();
    h.it.up?.({
      point: hit?.point ?? new THREE.Vector3(),
      dx: e.clientX - h.x,
      dy: -(e.clientY - h.y),
      held: (performance.now() - h.t0) / 1000,
      button: h.button,
    });
    try { this.canvas.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
  }

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------

  strikeFx(m: GameModule) {
    this.shake = 1;
    this.glitch = 1;
    this.slots.find((s) => s.module === m)?.housing?.flashStrike();
  }

  bump(amount = 0.5) {
    this.shake = Math.max(this.shake, amount);
  }

  setAlarm(level: number) {
    this.alarm = level;
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    // Keep the main panel in frame on narrow screens.
    this.camera.fov = w / h < 1.2 ? 64 : 50;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------

  update(dt: number, t: number) {
    const k = 1 - Math.exp(-dt * 7);
    this.camPos.lerp(this.tgtPos, k);
    this.camLook.lerp(this.tgtLook, k);
    this.camUp.lerp(this.tgtUp, k).normalize();

    // Mouse parallax when not zoomed; turbulence and strike shake always.
    const par = this.focus ? 0.04 : 0.35;
    const nx = THREE.MathUtils.clamp(this.ndc.x, -1, 1), ny = THREE.MathUtils.clamp(this.ndc.y, -1, 1);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.glitch = Math.max(0, this.glitch - dt * 2.5);
    const turb = this.turbulence * (this.focus ? 0.25 : 1);
    const amp = 0.012 * turb + 0.06 * this.shake * this.shake;
    const n = (f: number, p: number) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 2.3 + p * 1.7) * 0.4;
    this.camera.position.copy(this.camPos).add(new THREE.Vector3(n(1.7, 0) * amp, n(2.1, 3) * amp, 0));
    const look = this.camLook.clone().add(new THREE.Vector3(nx * par, ny * par * 0.6, 0));
    this.camera.up.copy(this.camUp);
    this.camera.lookAt(look);
    this.camera.rotateZ(n(0.9, 5) * amp * 0.6);

    this.sky.update(dt, t);
    // Wipers: fast sweep, parked flat along the sill at the ends.
    const sweep = (Math.sin(t * 2.6) + 1) / 2;
    for (const w of this.wipers) w.rotation.z = 1.35 - sweep * 1.55;
    this.sky.group.rotation.z = Math.sin(t * 0.13) * 0.04 * (1 + this.turbulence);

    for (const s of this.slots) {
      if (!s.module) continue;
      s.module.update(dt, t);
      s.housing?.update(dt, t);
    }
    for (const gauge of this.decoGauges) gauge.needle.rotation.z = Math.sin(t * gauge.speed + gauge.phase) * 1.2 + Math.sin(t * 3.1 + gauge.phase) * 0.05 * (1 + this.turbulence);
    this.pedestal.throttles.forEach((th, i) => (th.rotation.x = Math.sin(t * 0.7 + i) * 0.02 * this.turbulence));
    this.glare.update(dt, t, this.game.timerText(), this.game.strikes);

    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    this.alarmLight.intensity = this.alarm * pulse * 12;
    const fu = this.finalPass.uniforms;
    fu.time.value = t;
    fu.alarm.value = this.alarm * pulse * 0.25;
    fu.glitch.value = this.glitch;
    fu.fade.value = this.fade;
    this.composer.render(dt);
  }
}
