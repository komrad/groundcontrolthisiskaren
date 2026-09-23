import * as THREE from "three";
import type { FlightInfo, PortType } from "../core/flight";
import { cylinder, FONTS, label, mat, plate, roundedBox, screw, slab } from "./kit";

/**
 * Centre pedestal: thrust levers (one per engine), data-port plates and the manifest clipboard.
 * Local face plane z = 0, 2.6 wide x 2.3 deep (y), centred on the origin; +y points towards the windshield.
 */
export class Pedestal {
  readonly group = new THREE.Group();
  readonly throttles: THREE.Group[] = [];

  constructor(flight: FlightInfo, images: { polaroid?: THREE.Texture; stickers?: THREE.Texture }) {
    const g = this.group;
    const top = slab(2.7, 2.4, 0.08, 0.05, mat.plastic());
    top.position.z = -0.08;
    g.add(top);
    const body = roundedBox(2.7, 2.4, 1.6, 0.06, mat.bezel());
    body.position.z = -0.9;
    g.add(body);

    // Thrust quadrant
    const quad = slab(1.0, 1.1, 0.12, 0.04, mat.darkMetal());
    quad.position.set(0, 0.35, 0);
    g.add(quad);
    const n = flight.engines;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.2;
      const slot = slab(0.05, 0.8, 0.01, 0.02, mat.rubber());
      slot.position.set(x, 0.35, 0.12);
      g.add(slot);
      const lever = new THREE.Group();
      lever.position.set(x, 0.2 + Math.random() * 0.3, 0.12);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.45), mat.chrome());
      shaft.position.z = 0.22;
      shaft.castShadow = true;
      const grip = roundedBox(0.16, 0.08, 0.1, 0.03, mat.paint("black", 0.6));
      grip.position.z = 0.47;
      lever.add(shaft, grip);
      const num = label(String(i + 1), { size: 0.045, weight: 800 });
      num.position.set(0, 0, 0.525);
      lever.add(num);
      g.add(lever);
      this.throttles.push(lever);
    }
    const thr = label("THRUST", { size: 0.04, tracking: 0.3 });
    thr.position.set(0, 0.95, 0.13);
    g.add(thr);

    // Port plates along both sides
    const positions: [number, number][] = [[-0.95, 0.65], [0.95, 0.65], [-0.95, 0.05], [0.95, 0.05]];
    flight.portPlates.forEach((ports, i) => {
      const [x, y] = positions[i];
      const pg = plate(0.62, 0.5, mat.darkMetal(), 0.02);
      pg.position.set(x, y, 0);
      g.add(pg);
      ports.forEach((p, j) => {
        const port = makePort(p);
        const px = ports.length === 1 ? 0 : (j - (ports.length - 1) / 2) * 0.19;
        port.position.set(x + px, y + 0.03, 0.02);
        g.add(port);
        const l = label(p, { size: 0.028, tracking: 0.08, maxWidth: 0.18 });
        l.position.set(x + px, y - 0.15, 0.022);
        g.add(l);
      });
    });
    const dp = label("DATA PORTS", { size: 0.035, tracking: 0.25 });
    dp.position.set(-0.95, 0.98, 0.01);
    g.add(dp);

    // Manifest clipboard
    const clip = new THREE.Group();
    clip.position.set(0.05, -0.72, 0.02);
    clip.rotation.z = 0.06;
    const board = slab(0.95, 0.8, 0.02, 0.03, mat.paint(0x6b4a2b, 0.7));
    clip.add(board);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.66), new THREE.MeshStandardMaterial({ map: manifestTexture(flight), roughness: 0.9 }));
    paper.position.set(0, -0.04, 0.022);
    clip.add(paper);
    const clamp = slab(0.34, 0.08, 0.04, 0.015, mat.chrome());
    clamp.position.set(0, 0.36, 0.022);
    clip.add(clamp);
    g.add(clip);

    if (images.polaroid) {
      const p = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.42),
        new THREE.MeshStandardMaterial({ map: images.polaroid, transparent: true, roughness: 0.8 }),
      );
      p.position.set(0.95, -0.72, 0.03);
      p.rotation.z = -0.18;
      g.add(p);
    }
    for (const [sx, sy] of [[-1.3, -1.15], [1.3, -1.15], [-1.3, 1.15], [1.3, 1.15]]) {
      const s = screw(0.02);
      s.position.set(sx, sy, 0.001);
      g.add(s);
    }
  }
}

function makePort(p: PortType): THREE.Group {
  const g = new THREE.Group();
  switch (p) {
    case "ARINC": {
      // circular mil-spec connector with pins
      g.add(cylinder(0.065, 0.07, 0.05, mat.brushed(), 24));
      const inner = cylinder(0.045, 0.045, 0.052, mat.rubber(), 24);
      g.add(inner);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const pin = cylinder(0.006, 0.006, 0.058, mat.chrome(), 8);
        pin.position.set(Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0);
        g.add(pin);
      }
      break;
    }
    case "USB": {
      g.add(slab(0.09, 0.05, 0.02, 0.008, mat.plastic()));
      const hole = slab(0.06, 0.022, 0.022, 0.003, mat.rubber());
      g.add(hole);
      const tongue = slab(0.045, 0.008, 0.024, 0.002, mat.paint("blue"));
      g.add(tongue);
      break;
    }
    case "HEADSET": {
      for (const x of [-0.04, 0.04]) {
        const r = cylinder(0.028, 0.03, 0.02, mat.chrome(), 20);
        r.position.x = x;
        const hole = cylinder(0.012, 0.012, 0.022, mat.rubber(), 16);
        hole.position.x = x;
        g.add(r, hole);
      }
      break;
    }
    case "PITOT": {
      g.add(cylinder(0.04, 0.045, 0.015, mat.brushed(), 6));
      const tube = cylinder(0.014, 0.018, 0.08, mat.paint(0xc08a3a, 0.3), 16);
      g.add(tube);
      break;
    }
    case "SATCOM": {
      g.add(cylinder(0.04, 0.042, 0.03, mat.paint(0xc8a24a, 0.25), 6));
      const barrel = cylinder(0.026, 0.026, 0.06, mat.paint(0xd4b060, 0.25), 20);
      g.add(barrel);
      const pin = cylinder(0.006, 0.006, 0.062, mat.chrome(), 8);
      g.add(pin);
      break;
    }
    case "ACARS": {
      const shell = new THREE.Shape();
      shell.moveTo(-0.07, 0.03); shell.lineTo(0.07, 0.03); shell.lineTo(0.055, -0.03); shell.lineTo(-0.055, -0.03); shell.closePath();
      const geo = new THREE.ExtrudeGeometry(shell, { depth: 0.03, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 });
      const m = new THREE.Mesh(geo, mat.brushed());
      g.add(m);
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < (r ? 5 : 6); i++) {
          const pin = cylinder(0.005, 0.005, 0.04, mat.rubber(), 8);
          pin.position.set((i - (r ? 2 : 2.5)) * 0.019, r ? -0.01 : 0.012, 0);
          g.add(pin);
        }
      break;
    }
  }
  return g;
}

function manifestTexture(f: FlightInfo): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 800;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f4efe2";
  ctx.fillRect(0, 0, c.width, c.height);
  // faint ruled lines
  ctx.strokeStyle = "rgba(60,90,160,0.18)";
  ctx.lineWidth = 2;
  for (let y = 150; y < c.height; y += 52) {
    ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(c.width - 40, y); ctx.stroke();
  }
  ctx.fillStyle = "#1c2230";
  ctx.font = `700 64px ${FONTS.display}`;
  ctx.fillText(f.airline, 50, 95);
  ctx.font = `600 34px ${FONTS.label}`;
  ctx.fillStyle = "#6a6f7a";
  ctx.fillText("PASSENGER & FLIGHT MANIFEST", 52, 135);
  const rows: [string, string][] = [
    ["FLIGHT", f.flightNumber],
    ["ROUTE", `${f.origin}  →  ${f.destination}`],
    ["PASSENGERS", String(f.passengers)],
    ["TAIL No.", f.tailNumber],
    ["ENGINES", String(f.engines)],
  ];
  rows.forEach(([k, v], i) => {
    const y = 230 + i * 104;
    ctx.fillStyle = "#6a6f7a";
    ctx.font = `600 36px ${FONTS.label}`;
    ctx.fillText(k, 60, y);
    ctx.fillStyle = "#12151c";
    ctx.font = `700 60px ${FONTS.mono}`;
    ctx.fillText(v, 330, y + 6);
  });
  // coffee ring
  ctx.strokeStyle = "rgba(120,70,20,0.35)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(840, 620, 95, 0.3, Math.PI * 1.85);
  ctx.stroke();
  ctx.fillStyle = "rgba(200,30,30,0.85)";
  ctx.font = `700 42px ${FONTS.display}`;
  ctx.save();
  ctx.translate(700, 180);
  ctx.rotate(-0.2);
  ctx.fillText("URGENT", 0, 0);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
