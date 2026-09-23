import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * The cockpit hardware kit: materials and ready-made parts (buttons, toggles, knobs, lamps, screens, labels).
 *
 * Units: one module face is 1 x 1 units. The front face of a module is the plane z = 0 and +z points at the pilot.
 * Parts are built so that their base sits on z = 0 and they protrude towards +z.
 */

export const FONTS = {
  label: '"Barlow Condensed", "Arial Narrow", sans-serif',
  mono: '"Share Tech Mono", "Courier New", monospace',
  display: '"Bungee", "Impact", sans-serif',
};

export const COLORS = {
  panel: 0x2a323c,
  bezel: 0x14171b,
  labelWhite: 0xf2efe6,
  amber: 0xffa21a,
  green: 0x37ff6b,
  red: 0xff2a1f,
  blue: 0x2e8bff,
  cyan: 0x3ff0ff,
  yellow: 0xffd21a,
  white: 0xfff6e0,
  magenta: 0xff3fd0,
};

/** Palette for coloured parts that rules refer to. Keep names in sync with the manual. */
export const PART_COLORS: Record<string, number> = {
  red: 0xd9261c,
  blue: 0x1f5fd6,
  yellow: 0xf2c10f,
  green: 0x1f9e46,
  white: 0xe8e6df,
  black: 0x1b1b1d,
  orange: 0xf06a0f,
  purple: 0x7b3fd1,
  grey: 0x7a818a,
};

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

const matCache = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key) as T | undefined;
  if (!m) {
    m = make();
    matCache.set(key, m);
  }
  return m;
}

const textures: { panel?: THREE.Texture; plastic?: THREE.Texture; fabric?: THREE.Texture } = {};

/** Called once at boot with whatever texture maps loaded (all optional). */
export function setKitTextures(t: typeof textures) {
  Object.assign(textures, t);
  matCache.clear();
}

export const mat = {
  panel(): THREE.MeshStandardMaterial {
    return cached("panel", () => {
      const m = new THREE.MeshStandardMaterial({ color: COLORS.panel, roughness: 0.78, metalness: 0.25 });
      if (textures.panel) {
        m.map = textures.panel;
        m.color.set(0xb8c2cc);
      }
      return m;
    });
  },
  bezel: () => cached("bezel", () => new THREE.MeshStandardMaterial({ color: COLORS.bezel, roughness: 0.42, metalness: 0.55 })),
  plastic: () =>
    cached("plastic", () => {
      const m = new THREE.MeshStandardMaterial({ color: 0x23272d, roughness: 0.6, metalness: 0.05 });
      if (textures.plastic) {
        m.map = textures.plastic;
        m.color.set(0x4a5058);
      }
      return m;
    }),
  rubber: () => cached("rubber", () => new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.95, metalness: 0 })),
  chrome: () => cached("chrome", () => new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.3, metalness: 1 })),
  brushed: () => cached("brushed", () => new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.45, metalness: 0.85 })),
  darkMetal: () => cached("darkMetal", () => new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.4, metalness: 0.85 })),
  glass: () =>
    cached("glass", () =>
      new THREE.MeshPhysicalMaterial({
        color: 0x0a1016, roughness: 0.3, metalness: 0, transmission: 0, transparent: true, opacity: 0.12,
        clearcoat: 0.6, clearcoatRoughness: 0.35, depthWrite: false,
      }),
    ),
  /** Painted part (switch caps, knobs, handles). `name` can be a PART_COLORS key or a hex number. */
  paint(color: string | number, roughness = 0.45): THREE.MeshStandardMaterial {
    const hex = typeof color === "string" ? PART_COLORS[color] ?? 0xff00ff : color;
    return cached(`paint-${hex}-${roughness}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.08 }));
  },
  /** Glowing material (not cached: callers usually animate intensity). */
  glow(color: number, intensity = 2.5): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(0.25),
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.35,
      metalness: 0,
    });
  },
};

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export function roundedBox(w: number, h: number, d: number, r: number, material: THREE.Material): THREE.Mesh {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A box whose back face sits on z=0 (so it protrudes towards the pilot). */
export function slab(w: number, h: number, d: number, r: number, material: THREE.Material): THREE.Mesh {
  const m = roundedBox(w, h, d, r, material);
  m.position.z = d / 2;
  return m;
}

export function cylinder(rTop: number, rBottom: number, h: number, material: THREE.Material, segments = 32): THREE.Mesh {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, segments);
  g.rotateX(Math.PI / 2); // axis along z
  g.translate(0, 0, h / 2); // base on z=0
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

let screwCount = 0;

/** Phillips-ish panel screw. */
export function screw(size = 0.022): THREE.Group {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.brushed());
  head.rotation.x = Math.PI / 2;
  head.scale.set(1, 0.45, 1);
  head.castShadow = true;
  g.add(head);
  const slotMat = mat.rubber();
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.5, size * 0.22, size * 0.2), slotMat);
  s1.position.z = size * 0.4;
  s1.rotation.z = (screwCount++ * 2.39996) % Math.PI; // deterministic 'random' angle
  const s2 = s1.clone();
  s2.rotation.z += Math.PI / 2;
  g.add(s1, s2);
  return g;
}

/** A flat sub-plate with four screws, sitting on z=0. */
export function plate(w: number, h: number, material: THREE.Material = mat.plastic(), depth = 0.02): THREE.Group {
  const g = new THREE.Group();
  g.add(slab(w, h, depth, 0.012, material));
  const inset = 0.03;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const s = screw(0.012);
    s.position.set(sx * (w / 2 - inset), sy * (h / 2 - inset), depth);
    g.add(s);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Canvas text & screens
// ---------------------------------------------------------------------------

export interface LabelOptions {
  /** Height of one text line in module units. Default 0.045. */
  size?: number;
  color?: string;
  /** Background fill; omit for transparent. */
  bg?: string;
  font?: string;
  weight?: string | number;
  align?: "left" | "center" | "right";
  /** Glow in the dark (backlit placard). Default true. */
  backlit?: boolean;
  /** Letter spacing in em. */
  tracking?: number;
  /** Fixed plane width in units (text scaled down to fit). */
  maxWidth?: number;
  padding?: number;
}

/** Flat text label on a plane (lies on z=0.001, faces +z). */
export function label(text: string, opts: LabelOptions = {}): THREE.Mesh {
  const size = opts.size ?? 0.045;
  const pxPerUnit = 2400;
  const lines = text.split("\n");
  const fontPx = Math.round(size * pxPerUnit);
  const font = `${opts.weight ?? 600} ${fontPx}px ${opts.font ?? FONTS.label}`;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  const tracking = (opts.tracking ?? 0.06) * fontPx;
  const measure = (s: string) => ctx.measureText(s).width + tracking * Math.max(0, s.length - 1);
  const pad = Math.round((opts.padding ?? 0.25) * fontPx);
  let textW = Math.max(...lines.map(measure));
  const lineH = fontPx * 1.12;
  c.width = Math.ceil(textW + pad * 2);
  c.height = Math.ceil(lineH * lines.length + pad * 2 * 0.6);
  const ctx2 = c.getContext("2d")!;
  if (opts.bg) {
    ctx2.fillStyle = opts.bg;
    ctx2.fillRect(0, 0, c.width, c.height);
  }
  ctx2.font = font;
  ctx2.fillStyle = opts.color ?? "#f2efe6";
  ctx2.textBaseline = "middle";
  const align = opts.align ?? "center";
  lines.forEach((line, i) => {
    const w = measure(line);
    let x = align === "left" ? pad : align === "right" ? c.width - pad - w : (c.width - w) / 2;
    const y = pad * 0.6 + lineH * (i + 0.5);
    for (const ch of line) {
      ctx2.fillText(ch, x, y);
      x += ctx2.measureText(ch).width + tracking;
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let w = c.width / pxPerUnit;
  let h = c.height / pxPerUnit;
  if (opts.maxWidth && w > opts.maxWidth) {
    h *= opts.maxWidth / w;
    w = opts.maxWidth;
  }
  const backlit = opts.backlit ?? true;
  const material = backlit
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, color: 0xd8d4c8 })
    : new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.7 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.z = 0.001;
  mesh.renderOrder = 2;
  if (align === "left") mesh.geometry.translate(w / 2, 0, 0);
  if (align === "right") mesh.geometry.translate(-w / 2, 0, 0);
  return mesh;
}

export type ScreenStyle = "green" | "amber" | "lcd" | "crt" | "color";

export interface Screen {
  mesh: THREE.Group;
  face: THREE.Mesh;
  glass: THREE.Mesh;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Call after drawing to upload the canvas. */
  update(): void;
  /** Clear with the style's background and draw the subtle grid/scanlines. */
  clear(): void;
  /** Foreground ink colour for this style. */
  ink: string;
  dim: string;
  bg: string;
}

const SCREEN_STYLES: Record<ScreenStyle, { bg: string; ink: string; dim: string }> = {
  green: { bg: "#031208", ink: "#5dff8a", dim: "#1a5a2c" },
  amber: { bg: "#140a00", ink: "#ffb238", dim: "#5a3a0c" },
  lcd: { bg: "#9fb38a", ink: "#15200f", dim: "#8a9d76" },
  crt: { bg: "#050a14", ink: "#8fe9ff", dim: "#173246" },
  color: { bg: "#05070c", ink: "#f4f7ff", dim: "#2a3140" },
};

/**
 * A recessed display with a bezel and glass. Draw on `ctx` then call `update()`.
 * `w`,`h` in module units; `ppu` canvas pixels per unit.
 */
export function screen(w: number, h: number, style: ScreenStyle = "green", ppu = 1400): Screen {
  const g = new THREE.Group();
  const bezelD = 0.03;
  // bezel frame
  const frame = slab(w + 0.05, h + 0.05, bezelD, 0.015, mat.bezel());
  g.add(frame);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * ppu);
  canvas.height = Math.round(h * ppu);
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const s = SCREEN_STYLES[style];
  const lit = style !== "lcd";
  const faceMat = lit
    ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0x2a3322, emissiveMap: tex, emissiveIntensity: 0.35 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  face.position.z = bezelD + 0.001;
  g.add(face);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat.glass());
  glass.position.z = bezelD + 0.004;
  glass.renderOrder = 3;
  g.add(glass);

  const scr: Screen = {
    mesh: g,
    face,
    glass,
    canvas,
    ctx,
    width: canvas.width,
    height: canvas.height,
    ink: s.ink,
    dim: s.dim,
    bg: s.bg,
    update() {
      tex.needsUpdate = true;
    },
    clear() {
      ctx.save();
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (style === "crt" || style === "green" || style === "amber") {
        const grd = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 0, canvas.width / 2, canvas.height / 2, canvas.width * 0.7);
        grd.addColorStop(0, "rgba(255,255,255,0.05)");
        grd.addColorStop(1, "rgba(0,0,0,0.35)");
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.restore();
    },
  };
  scr.clear();
  scr.update();
  return scr;
}

/** Draw horizontal scanlines over the current screen contents (call before update()). */
export function scanlines(scr: Screen, alpha = 0.18) {
  const { ctx, width, height } = scr;
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 2);
  ctx.restore();
}

/** Glowing text on a screen canvas. */
export function screenText(
  scr: Screen,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; color?: string; align?: CanvasTextAlign; font?: string; glow?: number; weight?: string | number; baseline?: CanvasTextBaseline } = {},
) {
  const { ctx } = scr;
  ctx.save();
  ctx.font = `${opts.weight ?? 400} ${opts.size ?? 48}px ${opts.font ?? FONTS.mono}`;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = opts.baseline ?? "middle";
  ctx.fillStyle = opts.color ?? scr.ink;
  ctx.shadowColor = opts.color ?? scr.ink;
  ctx.shadowBlur = opts.glow ?? 12;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Seven segment digits ---------------------------------------------------------

const SEGMENTS: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc",
  "8": "abcdefg", "9": "abcfgd", "-": "g", " ": "", A: "abcefg", b: "cdefg", C: "adef", d: "bcdeg", E: "adefg", F: "aefg",
  H: "bcefg", L: "def", P: "abefg", U: "bcdef", r: "eg", o: "cdeg", n: "ceg", t: "defg", y: "bcdfg",
};

/** Draw seven-segment text (digits, ':' and '.' supported). Unlit segments are drawn faintly. */
export function sevenSegment(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, h: number,
  color: string, ghost = "rgba(255,255,255,0.05)",
) {
  const w = h * 0.55, t = h * 0.12, gap = h * 0.18;
  let cx = x;
  const seg = (on: boolean, x0: number, y0: number, horiz: boolean) => {
    ctx.fillStyle = on ? color : ghost;
    ctx.shadowColor = on ? color : "transparent";
    ctx.shadowBlur = on ? h * 0.25 : 0;
    ctx.beginPath();
    if (horiz) {
      const l = w - t;
      ctx.moveTo(x0 + t / 2, y0);
      ctx.lineTo(x0 + t, y0 - t / 2);
      ctx.lineTo(x0 + l, y0 - t / 2);
      ctx.lineTo(x0 + l + t / 2, y0);
      ctx.lineTo(x0 + l, y0 + t / 2);
      ctx.lineTo(x0 + t, y0 + t / 2);
    } else {
      const l = h / 2 - t;
      ctx.moveTo(x0, y0 + t / 2);
      ctx.lineTo(x0 + t / 2, y0 + t);
      ctx.lineTo(x0 + t / 2, y0 + l);
      ctx.lineTo(x0, y0 + l + t / 2);
      ctx.lineTo(x0 - t / 2, y0 + l);
      ctx.lineTo(x0 - t / 2, y0 + t);
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  for (const ch of text) {
    if (ch === ":" || ch === ".") {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = h * 0.25;
      const r = t * 0.6;
      if (ch === ":") {
        ctx.beginPath(); ctx.arc(cx + t, y + h * 0.3, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + t, y + h * 0.7, r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(cx + t, y + h - r, r, 0, Math.PI * 2); ctx.fill();
      }
      cx += t * 2.4;
      continue;
    }
    const on = SEGMENTS[ch] ?? "";
    const sx = cx + t / 2, top = y, mid = y + h / 2, bot = y + h;
    seg(on.includes("a"), sx, top, true);
    seg(on.includes("g"), sx, mid, true);
    seg(on.includes("d"), sx, bot, true);
    seg(on.includes("f"), sx, top, false);
    seg(on.includes("e"), sx, mid, false);
    seg(on.includes("b"), sx + w, top, false);
    seg(on.includes("c"), sx + w, mid, false);
    cx += w + gap + t;
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------

export interface Led {
  mesh: THREE.Group;
  /** 0 = off, 1 = fully lit (values > 1 allowed for flashes). */
  set(level: number, color?: number): void;
  level: number;
}

/** Small round LED in a chrome bezel. */
export function led(color: number = COLORS.green, radius = 0.028): Led {
  const g = new THREE.Group();
  const ring = cylinder(radius * 1.45, radius * 1.55, 0.012, mat.darkMetal());
  g.add(ring);
  const glowMat = mat.glow(color, 0);
  glowMat.roughness = 0.6;
  const dome =new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glowMat);
  dome.rotation.x = Math.PI / 2;
  dome.position.z = 0.01;
  dome.scale.set(1, 0.7, 1);
  g.add(dome);
  const off = new THREE.Color(color).multiplyScalar(0.08);
  const res: Led = {
    mesh: g,
    level: 0,
    set(level: number, c?: number) {
      res.level = level;
      if (c !== undefined) {
        glowMat.emissive.set(c);
        off.set(c).multiplyScalar(0.08);
      }
      glowMat.emissiveIntensity = level * 3.2;
      glowMat.color.copy(off).multiplyScalar(1 + level * 2);
    },
  };
  res.set(0);
  return res;
}

export interface Lamp {
  mesh: THREE.Group;
  set(on: boolean | number): void;
  setColor(color: number): void;
  setText(text: string): void;
}

/**
 * Rectangular annunciator lamp with legend text (like "FIRE", "LOW PRESS").
 * Unlit it shows dark tinted glass with faintly readable text; lit it glows.
 */
export function lamp(text: string, color: number = COLORS.amber, w = 0.2, h = 0.1): Lamp {
  const g = new THREE.Group();
  g.add(slab(w + 0.02, h + 0.02, 0.025, 0.006, mat.bezel()));
  const c = document.createElement("canvas");
  c.width = Math.round(w * 1600);
  c.height = Math.round(h * 1600);
  const ctx = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  face.position.z = 0.026;
  g.add(face);
  let col = new THREE.Color(color);
  let level = 0;
  let legend = text;
  const draw = () => {
    const lit = level > 0.01;
    const k = Math.min(1, level);
    // Lit: the legend glows in the lamp colour on a tinted face (like a real Korry light).
    // Unlit: dark smoked glass with a faint grey legend.
    const base = lit ? col.clone().multiplyScalar(0.22 + 0.18 * k) : new THREE.Color(0x0b0c0e);
    ctx.fillStyle = `#${base.getHexString()}`;
    ctx.fillRect(0, 0, c.width, c.height);
    const grd = ctx.createLinearGradient(0, 0, 0, c.height);
    grd.addColorStop(0, lit ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)");
    grd.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, c.width, c.height);
    const lines = legend.split("\n");
    const fs = Math.min(c.height * (lines.length > 1 ? 0.36 : 0.52), (c.width * 1.5) / Math.max(...lines.map((l) => l.length), 1));
    ctx.font = `700 ${fs}px ${FONTS.label}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ink = lit ? col.clone().lerp(new THREE.Color(0xffffff), 0.12) : new THREE.Color(0x3a3d42);
    ctx.fillStyle = `#${ink.getHexString()}`;
    ctx.shadowColor = lit ? `#${col.getHexString()}` : "transparent";
    ctx.shadowBlur = lit ? fs * 0.5 : 0;
    lines.forEach((l, i) => ctx.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.05));
    ctx.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  draw();
  return {
    mesh: g,
    set(on) {
      level = typeof on === "number" ? on : on ? 1 : 0;
      faceMat.color.setScalar(level > 0.01 ? 0.9 + 0.15 * Math.min(1, level) : 1);
      draw();
    },
    setColor(c2) {
      col = new THREE.Color(c2);
      draw();
    },
    setText(t) {
      legend = t;
      draw();
    },
  };
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

export interface Button {
  mesh: THREE.Group;
  /** The part to register as interactive and to animate. */
  cap: THREE.Object3D;
  /** Visually depress (true) or release (false). */
  setPressed(down: boolean): void;
  /** Backlight level 0..1 (only for backlit buttons). */
  setLit(level: number): void;
  setLabel(text: string): void;
  capMaterial: THREE.MeshStandardMaterial;
}

export interface ButtonOptions {
  w?: number;
  h?: number;
  depth?: number;
  color?: string | number;
  label?: string;
  labelColor?: string;
  shape?: "rect" | "round";
  /** Translucent cap that lights up (like a Korry switch). */
  backlit?: boolean;
  glowColor?: number;
  labelSize?: number;
}

/** Chunky push button in a housing. */
export function button(opts: ButtonOptions = {}): Button {
  const w = opts.w ?? 0.16, h = opts.h ?? 0.12, d = opts.depth ?? 0.05;
  const g = new THREE.Group();
  const round = opts.shape === "round";
  const housing = round ? cylinder(w / 2 + 0.018, w / 2 + 0.022, 0.02, mat.bezel()) : slab(w + 0.03, h + 0.03, 0.02, 0.01, mat.bezel());
  g.add(housing);
  const capGroup = new THREE.Group();
  capGroup.position.z = 0.02;
  const capMaterial = opts.backlit
    ? new THREE.MeshStandardMaterial({
        color: PART_COLORS[opts.color as string] ?? (typeof opts.color === "number" ? opts.color : 0x2b2f35),
        roughness: 0.3, metalness: 0, emissive: opts.glowColor ?? COLORS.white, emissiveIntensity: 0,
      })
    : mat.paint(opts.color ?? "grey", 0.4).clone();
  const cap = round ? cylinder(w / 2, w / 2 * 0.96, d, capMaterial, 40) : slab(w, h, d, Math.min(0.02, w * 0.15), capMaterial);
  capGroup.add(cap);
  let labelMesh: THREE.Mesh | null = null;
  const setLabel = (text: string) => {
    if (labelMesh) {
      capGroup.remove(labelMesh);
      (labelMesh.material as THREE.Material).dispose();
    }
    if (!text) return;
    labelMesh = label(text, {
      size: opts.labelSize ?? Math.min(h * 0.32, 0.05), color: opts.labelColor ?? "#f4f1e8",
      maxWidth: w * 0.88, backlit: true, weight: 700,
    });
    labelMesh.position.z = d + 0.001;
    capGroup.add(labelMesh);
  };
  if (opts.label) setLabel(opts.label);
  g.add(capGroup);
  return {
    mesh: g,
    cap: capGroup,
    capMaterial,
    setPressed(down) {
      capGroup.position.z = down ? 0.02 - d * 0.45 : 0.02;
    },
    setLit(level) {
      capMaterial.emissiveIntensity = level * 1.6;
    },
    setLabel,
  };
}

export interface Toggle {
  mesh: THREE.Group;
  /** Rotating lever pivot — register this as interactive. */
  lever: THREE.Object3D;
  /** -1 = down, 0 = centre, 1 = up. */
  state: number;
  set(state: number): void;
}

/** Classic aircraft bat-handle toggle switch. Pivot rotates about x. */
export function toggle(opts: { color?: string | number; length?: number } = {}): Toggle {
  const len = opts.length ?? 0.11;
  const g = new THREE.Group();
  g.add(cylinder(0.035, 0.04, 0.014, mat.chrome()));
  const nut = cylinder(0.026, 0.026, 0.022, mat.brushed(), 6);
  nut.position.z = 0.012;
  g.add(nut);
  const pivot = new THREE.Group();
  pivot.position.z = 0.03;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, len, 16), mat.chrome());
  shaft.position.y = len / 2;
  shaft.castShadow = true;
  pivot.add(shaft);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 12), opts.color ? mat.paint(opts.color) : mat.chrome());
  tip.scale.set(1, 1.5, 1);
  tip.position.y = len;
  tip.castShadow = true;
  pivot.add(tip);
  // Hit helper (invisible, larger target)
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.07, len + 0.04, 0.07), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = len / 2;
  pivot.add(hit);
  g.add(pivot);
  const t: Toggle = {
    mesh: g,
    lever: pivot,
    state: 1,
    set(state) {
      t.state = state;
      // The shaft is built along +y. rotation.x = PI/2 points it straight out of the panel (+z);
      // less than that leans it up, more leans it down.
      pivot.rotation.x = state === 0 ? Math.PI / 2 : state > 0 ? Math.PI / 2 - 0.62 : Math.PI / 2 + 0.62;
    },
  };
  t.set(1);
  return t;
}

export interface Knob {
  mesh: THREE.Group;
  /** Rotating part — register as interactive; set `.rotation.z`. */
  spinner: THREE.Object3D;
}

/** Fluted rotary knob with a white pointer line. Rotation about z (positive = counter-clockwise). */
export function knob(opts: { radius?: number; height?: number; color?: string | number; pointer?: boolean; skirt?: boolean } = {}): Knob {
  const r = opts.radius ?? 0.06, h = opts.height ?? 0.05;
  const g = new THREE.Group();
  if (opts.skirt ?? true) g.add(cylinder(r * 1.35, r * 1.4, 0.01, mat.brushed(), 48));
  const spinner = new THREE.Group();
  const bodyMat = opts.color !== undefined ? mat.paint(opts.color, 0.5) : mat.plastic();
  // fluted body: base cylinder + ridges
  const body = cylinder(r * 0.92, r, h, bodyMat, 40);
  spinner.add(body);
  const ridges = 18;
  for (let i = 0; i < ridges; i++) {
    const a = (i / ridges) * Math.PI * 2;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(r * 0.12, r * 0.12, h * 0.96), bodyMat);
    ridge.position.set(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, h / 2);
    ridge.rotation.z = a;
    ridge.castShadow = true;
    spinner.add(ridge);
  }
  const top = cylinder(r * 0.8, r * 0.8, 0.004, mat.darkMetal(), 40);
  top.position.z = h;
  spinner.add(top);
  if (opts.pointer ?? true) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(r * 0.14, r * 0.95, 0.004), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    p.position.set(0, r * 0.45, h + 0.004);
    spinner.add(p);
  }
  g.add(spinner);
  return { mesh: g, spinner };
}

/** Arrange evenly spaced tick marks + optional labels in a ring around a knob. */
export function dialRing(radius: number, values: string[], startAngle: number, endAngle: number, size = 0.028): THREE.Group {
  const g = new THREE.Group();
  const n = values.length;
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? startAngle : startAngle + ((endAngle - startAngle) * i) / (n - 1);
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.02), new THREE.MeshBasicMaterial({ color: 0xe8e4da, toneMapped: false }));
    tick.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0.002);
    tick.rotation.z = a - Math.PI / 2;
    g.add(tick);
    if (values[i]) {
      const l = label(values[i], { size });
      l.position.set(Math.cos(a) * (radius + size * 1.1), Math.sin(a) * (radius + size * 1.1), 0.002);
      g.add(l);
    }
  }
  return g;
}

/** Yellow/black striped guard cover (hinged along its top edge). Returns the pivot to rotate about x. */
export function guard(w = 0.16, h = 0.2): { mesh: THREE.Group; pivot: THREE.Group } {
  const g = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.set(0, h / 2, 0.07);
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f2c10f"; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#111";
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 32, 0); ctx.lineTo(i + 32 + 256, 256); ctx.lineTo(i + 256, 256); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, transparent: true, opacity: 0.92 });
  const cover = roundedBox(w, h, 0.012, 0.005, m);
  cover.position.set(0, -h / 2, 0);
  pivot.add(cover);
  g.add(pivot);
  return { mesh: g, pivot };
}

/** Invisible box used to enlarge a hit target. */
export function hitBox(w: number, h: number, d: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.z = d / 2;
  return m;
}
