import * as THREE from "three";
import type { KarenMood } from "./Glareshield";
import { setKitTextures } from "./kit";

export interface Assets {
  tex: Partial<Record<"sky_storm" | "sky_runway" | "polaroid_karen" | "sticker_sheet" | "tex_panel" | "tex_fabric" | "tex_plastic", THREE.Texture>>;
  karen: Partial<Record<KarenMood, HTMLImageElement>>;
}

const IMG = "/assets/img/";

function loadImage(name: string): Promise<HTMLImageElement | null> {
  const tryExt = (exts: string[]): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!exts.length) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => tryExt(exts.slice(1)).then(resolve);
      img.src = `${IMG}${name}.${exts[0]}`;
    });
  return tryExt(["webp", "png", "jpg"]);
}

async function loadTexture(name: string, opts: { repeat?: number; srgb?: boolean } = {}): Promise<THREE.Texture | undefined> {
  const img = await loadImage(name);
  if (!img) return undefined;
  const t = new THREE.Texture(img);
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat, opts.repeat);
  }
  t.needsUpdate = true;
  return t;
}

let cache: Promise<Assets> | null = null;

/** Load every optional art asset. Missing files are simply left out. */
export function loadAssets(): Promise<Assets> {
  if (cache) return cache;
  cache = (async () => {
    const [sky_storm, sky_runway, polaroid_karen, sticker_sheet, tex_panel, tex_fabric, tex_plastic] = await Promise.all([
      loadTexture("sky_storm"),
      loadTexture("sky_runway"),
      loadTexture("polaroid_karen"),
      loadTexture("sticker_sheet"),
      loadTexture("tex_panel", { repeat: 1 }),
      loadTexture("tex_fabric", { repeat: 3 }),
      loadTexture("tex_plastic", { repeat: 2 }),
    ]);
    const moods: KarenMood[] = ["idle", "talk", "eyeroll", "yell", "smug", "phone"];
    const imgs = await Promise.all(moods.map((m) => loadImage(`karen_${m}`)));
    const karen: Assets["karen"] = {};
    moods.forEach((m, i) => {
      if (imgs[i]) karen[m] = imgs[i]!;
    });
    setKitTextures({ panel: tex_panel, plastic: tex_plastic, fabric: tex_fabric });
    return { tex: { sky_storm, sky_runway, polaroid_karen, sticker_sheet, tex_panel, tex_fabric, tex_plastic }, karen };
  })();
  return cache;
}
