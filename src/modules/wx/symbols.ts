// Procedural WMO-style weather chart symbols. Coordinates are in a 100x100 box centred on 0,0 (y down).
import type { SymbolId } from "./logic";

type C = CanvasRenderingContext2D;

const dot = (c: C, x: number, y: number, r = 7.5) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

const line = (c: C, pts: [number, number][]) => {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.stroke();
};

const tri = (c: C, pts: [number, number][], fill: boolean) => {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  c.lineTo(pts[1][0], pts[1][1]);
  c.lineTo(pts[2][0], pts[2][1]);
  c.closePath();
  if (fill) c.fill();
  c.stroke();
};

/** Six-armed asterisk. */
const star = (c: C, x: number, y: number, r = 12) => {
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 3;
    line(c, [[x + Math.cos(a) * r, y + Math.sin(a) * r], [x - Math.cos(a) * r, y - Math.sin(a) * r]]);
  }
};

const comma = (c: C, x: number, y: number) => {
  dot(c, x, y, 7.5);
  c.beginPath();
  c.moveTo(x + 6.5, y + 2);
  c.quadraticCurveTo(x + 4, y + 16, x - 8, y + 20);
  c.stroke();
};

const arrowHead = (c: C, x: number, y: number, ang: number, s = 11) => {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - Math.cos(ang - 0.45) * s, y - Math.sin(ang - 0.45) * s);
  c.lineTo(x - Math.cos(ang + 0.45) * s, y - Math.sin(ang + 0.45) * s);
  c.closePath();
  c.fill();
};

const tilde = (c: C, cx: number, cy: number, w = 60, amp = 8) => {
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = cx - w / 2 + w * t;
    const y = cy - Math.sin(t * Math.PI * 2) * amp;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
};

const downTri = (c: C, top = -4, bottom = 30, half = 22) => tri(c, [[-half, top], [half, top], [0, bottom]], false);

const cyclone = (c: C, filled: boolean) => {
  c.beginPath();
  c.arc(0, 0, 12, 0, Math.PI * 2);
  if (filled) c.fill();
  c.stroke();
  // top arm sweeps right, bottom arm sweeps left (S-shaped rotation)
  c.beginPath();
  c.moveTo(0, -12);
  c.bezierCurveTo(4, -30, 22, -34, 30, -26);
  c.stroke();
  c.beginPath();
  c.moveTo(0, 12);
  c.bezierCurveTo(-4, 30, -22, 34, -30, 26);
  c.stroke();
};

const icingCup = (c: C, lines: number[]) => {
  c.beginPath();
  c.arc(0, -2, 24, 0.05, Math.PI - 0.05);
  c.stroke();
  for (const x of lines) {
    const yb = -2 + Math.sqrt(24 * 24 - x * x);
    line(c, [[x, yb], [x, -32]]);
  }
};

const DRAW: Record<SymbolId, (c: C) => void> = {
  rain: (c) => { dot(c, 0, -14); dot(c, -16, 13); dot(c, 16, 13); },
  heavyRain: (c) => { dot(c, 0, -22); dot(c, -21, 0); dot(c, 21, 0); dot(c, 0, 22); },
  drizzle: (c) => { comma(c, -16, -6); comma(c, 20, -6); },
  snow: (c) => { star(c, -19, 0, 13); star(c, 19, 0, 13); },
  rainSnow: (c) => { dot(c, 0, -20); star(c, 0, 16, 13); },
  rainShower: (c) => { dot(c, 0, -24); downTri(c, -2, 32, 22); },
  snowShower: (c) => { star(c, 0, -26, 10); downTri(c, -2, 32, 22); },
  hail: (c) => { tri(c, [[0, -38], [-11, -18], [11, -18]], true); downTri(c, -2, 34, 22); },
  sleet: (c) => { tri(c, [[0, -30], [-27, 20], [27, 20]], false); dot(c, 0, 5, 7); },
  snowGrains: (c) => tri(c, [[0, -30], [-27, 20], [27, 20]], false),
  frzRain: (c) => { dot(c, 0, -14); tilde(c, 0, 16, 60, 8); },
  fog: (c) => { for (const y of [-18, 0, 18]) line(c, [[-30, y], [30, y]]); },
  mist: (c) => { for (const y of [-10, 10]) line(c, [[-30, y], [30, y]]); },
  frzFog: (c) => { for (const y of [-18, 0, 18]) line(c, [[-30, y], [30, y]]); line(c, [[0, -32], [0, 32]]); },
  haze: (c) => {
    c.beginPath();
    for (let i = 0; i <= 80; i++) {
      const t = (i / 80) * Math.PI * 2;
      const d = 1 + Math.sin(t) ** 2;
      const x = (32 * Math.cos(t)) / d;
      const y = (32 * Math.sin(t) * Math.cos(t)) / d;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  },
  smoke: (c) => {
    line(c, [[-22, 32], [-22, -22]]);
    c.beginPath();
    c.moveTo(-22, -22);
    for (let i = 1; i <= 30; i++) {
      const t = i / 30;
      c.lineTo(-22 + 52 * t, -22 + Math.sin(t * Math.PI * 2) * 9);
    }
    c.stroke();
  },
  dustStorm: (c) => {
    // S: top bowl opens to the right, bottom bowl opens to the left
    c.beginPath();
    c.arc(0, -13, 13, Math.PI * 1.8, Math.PI * 0.5, true);
    c.stroke();
    c.beginPath();
    c.arc(0, 13, 13, Math.PI * 1.5, Math.PI * 0.8, false);
    c.stroke();
    line(c, [[-34, 0], [30, 0]]);
    arrowHead(c, 38, 0, 0, 13);
  },
  dustDevil: (c) => {
    c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const t = i / 120;
      const a = t * Math.PI * 5;
      const r = 3 + t * 30;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  },
  tstorm: (c) => {
    line(c, [[-24, 32], [-24, -28], [14, -28], [2, -2], [18, -2], [6, 24]]);
    arrowHead(c, 3, 32, Math.atan2(24 - -2, 6 - 18), 13);
  },
  lightning: (c) => {
    line(c, [[8, -34], [-10, -2], [10, -2], [-5, 24]]);
    arrowHead(c, -9, 33, Math.atan2(24 - -2, -5 - 10), 14);
  },
  tropStorm: (c) => cyclone(c, false),
  hurricane: (c) => cyclone(c, true),
  ash: (c) => {
    line(c, [[-36, 34], [-14, 2], [14, 2], [36, 34]]);
    dot(c, 0, -10, 5);
    dot(c, -6, -23, 5.5);
    dot(c, 4, -37, 6);
  },
  modIcing: (c) => icingCup(c, [0]),
  sevIcing: (c) => icingCup(c, [-7, 7]),
  sevTurb: (c) => {
    line(c, [[-28, -2], [0, -24], [28, -2]]);
    line(c, [[-28, 22], [0, 0], [28, 22]]);
  },
  mtnWave: (c) => {
    tilde(c, 0, -28, 60, 8);
    tri(c, [[0, 0], [-28, 34], [28, 34]], true);
  },
  funnel: (c) => {
    c.beginPath();
    c.moveTo(-26, -30);
    c.quadraticCurveTo(0, 0, -26, 30);
    c.stroke();
    c.beginPath();
    c.moveTo(26, -30);
    c.quadraticCurveTo(0, 0, 26, 30);
    c.stroke();
  },
};

/** Draw `id` centred at (cx, cy), `size` px across, glowing in `color`. */
export function drawSymbol(ctx: C, id: SymbolId, cx: number, cy: number, size: number, color: string, glow = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  const k = size / 100;
  ctx.scale(k, k);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = 14 * k * glow;
  DRAW[id](ctx);
  // second pass without blur for a crisp core
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.9;
  DRAW[id](ctx);
  ctx.restore();
}
