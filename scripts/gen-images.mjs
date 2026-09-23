#!/usr/bin/env node
// Generates the game's 2D art with OpenAI gpt-image-2.
//
//   node --env-file=.env scripts/gen-images.mjs                 # generate every missing asset
//   node --env-file=.env scripts/gen-images.mjs --force karen_talk --force keyart
//   node --env-file=.env scripts/gen-images.mjs --only sky_storm
//   node --env-file=.env scripts/gen-images.mjs --credits       # only rewrite CREDITS.md
//
// Flags: --force <id> (repeatable) regenerate even if the file exists
//        --only <id>  (repeatable) restrict the run to these ids
//        --quality <low|medium|high> override quality (e.g. cheap drafts)
//
// No npm dependencies. Uses `cwebp` (or ffmpeg) for .webp conversion and
// ImageMagick `magick` for making textures tileable, when available.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public/assets/img');
const API = 'https://api.openai.com/v1/images';
const MODEL = 'gpt-image-2';
const QUALITY = 'high';
const CONCURRENCY = 3;
const MAX_ATTEMPTS = 4;
const REQUEST_TIMEOUT_MS = 6 * 60 * 1000;
const MAX_BYTES = 600 * 1024;

// ---------------------------------------------------------------------------
// Shared prompt fragments
// ---------------------------------------------------------------------------
const STYLE =
  'Art style: stylized modern comic / graphic-novel illustration, heavy confident black ink outlines, ' +
  'painterly cel shading, saturated expressive colours built on a teal, orange and magenta storm palette, ' +
  'high detail, polished premium indie-game key art. Funny, quirky, bold. No watermark, no signature.';

const KAREN =
  'Karen is a white woman in her late 40s with the classic asymmetrical blonde "can I speak to the manager" ' +
  'inverted bob haircut: short and stacked at the back, longer and angled on one side at the front, with chunky ' +
  'platinum and caramel highlights. She wears rectangular red-framed reading glasses on a beaded eyeglass chain, ' +
  'a lilac knit cardigan over a cream blouse, a teal lanyard with a white ID badge reading "KAREN – ATC", ' +
  'a black aviation headset with a boom microphone, long glossy magenta acrylic nails, and she has a huge white ' +
  'coffee mug printed with "WORLD\'S OKAYEST CONTROLLER".';

const KEEP_KAREN =
  'The reference image shows Karen, the character. Keep her design IDENTICAL: same face, age, hairstyle and ' +
  'highlights, red rectangular glasses and beaded chain, lilac cardigan, cream blouse, teal lanyard and ' +
  '"KAREN – ATC" badge, black headset with boom mic, magenta acrylic nails, "WORLD\'S OKAYEST CONTROLLER" mug, ' +
  'same art style and colour palette.';

const PORTRAIT_SAME =
  'Keep the exact same head-and-shoulders framing, camera angle, character position (centred), lighting, ' +
  'dim control-tower background with green radar glow and rain on the windows, and art style as the reference ' +
  'image. Only change her expression and pose as described:';

const TEXTURE =
  'Seamless tileable texture, perfectly flat orthographic top-down view filling the entire frame edge to edge, ' +
  'completely even diffuse lighting, no shadows, no highlights, no vignette, no perspective, no objects, no text, ' +
  'no border. Photographic material reference suitable as a 3D albedo map.';

// ---------------------------------------------------------------------------
// Asset list. ref = id of an asset used as the reference image (edits endpoint).
// ---------------------------------------------------------------------------
export const ASSETS = [
  {
    id: 'karen_idle',
    size: '1024x1024',
    prompt:
      `Head-and-shoulders portrait of Karen, an air traffic controller, sitting at her control-tower console at night, ` +
      `looking straight at the camera with a bored, neutral-annoyed expression, one eyebrow slightly raised. ` +
      `${KAREN} She holds the mug near her chest so its text is readable; the badge is visible on her lanyard. ` +
      `She is centred in the frame with clear readable silhouette, as if seen on a small video-call screen. ` +
      `Background: dim control tower interior, green radar screen glow lighting her from below, rain-streaked ` +
      `windows behind her with a dark stormy purple night sky. The only text in the image is on the mug and badge. ${STYLE}`,
  },
  {
    id: 'karen_talk',
    size: '1024x1024',
    ref: 'karen_idle',
    prompt: `${KEEP_KAREN} ${PORTRAIT_SAME} her mouth is open mid-sentence, lecturing condescendingly, one index finger ` +
      `raised in the air with its long magenta nail, eyebrows raised, the other hand still holding the mug. ${STYLE}`,
  },
  {
    id: 'karen_eyeroll',
    size: '1024x1024',
    ref: 'karen_idle',
    prompt: `${KEEP_KAREN} ${PORTRAIT_SAME} a dramatic exaggerated eye roll with her pupils rolled up so mostly the ` +
      `whites show, head tilted back slightly, cheeks puffed in a big exasperated sigh, shoulders slumped. ${STYLE}`,
  },
  {
    id: 'karen_yell',
    size: '1024x1024',
    ref: 'karen_idle',
    prompt: `${KEEP_KAREN} ${PORTRAIT_SAME} she leans forward into the boom microphone yelling furiously, mouth wide ` +
      `open, eyebrows slammed down, face flushed red, a vein on her forehead, glasses slipping, hair slightly ` +
      `ruffled, comic motion lines. ${STYLE}`,
  },
  {
    id: 'karen_smug',
    size: '1024x1024',
    ref: 'karen_idle',
    prompt: `${KEEP_KAREN} ${PORTRAIT_SAME} a smug, satisfied smirk with half-closed eyes, sipping from the ` +
      `"WORLD'S OKAYEST CONTROLLER" mug held up to her lips with both hands, a wisp of steam rising. ${STYLE}`,
  },
  {
    id: 'karen_phone',
    size: '1024x1024',
    ref: 'karen_idle',
    prompt: `${KEEP_KAREN} ${PORTRAIT_SAME} she completely ignores the viewer, looking down at a smartphone in her hand, ` +
      `scrolling with a long magenta acrylic nail, the phone screen glow lighting her face, bored expression, ` +
      `small comic "tap tap" motion ticks near her nails (no letters). The mug sits on the console beside her. ${STYLE}`,
  },
  {
    id: 'keyart',
    size: '1536x1024',
    ref: 'karen_idle',
    prompt:
      `${KEEP_KAREN} New wide title-screen key art composition. Foreground left: Karen at her control-tower desk, ` +
      `headset on, rolling her eyes, holding the "WORLD'S OKAYEST CONTROLLER" coffee mug in one hand and raising ` +
      `her other palm toward the viewer in a "talk to the hand" gesture. Background right: through the tower's huge ` +
      `rain-streaked window, a cartoony white airliner with one smoking, sputtering engine lurches through a violent ` +
      `purple thunderstorm with bright forked lightning. Keep the top quarter of the image relatively calm and dark ` +
      `(dark night sky, low detail) so a game title can be overlaid there. No text anywhere apart from the mug and ` +
      `badge. ${STYLE}`,
  },
  {
    id: 'sky_storm',
    size: '1536x1024',
    prompt:
      `The view a pilot sees looking forward at night at about 8,000 ft inside a thunderstorm: towering dark ` +
      `cumulonimbus clouds lit from within by purple and teal lightning glow, distant lightning flashes, rain haze ` +
      `and mist, and far below near the horizon a faint cluster of warm orange city lights. The horizon line sits ` +
      `slightly below the centre of the image. Painterly, moody, atmospheric, fairly dark overall. Seamless ` +
      `full-bleed backdrop: absolutely no aircraft parts, no windshield frame, no cockpit, no text, no border. ` +
      `Painterly graphic-novel style with teal, magenta and orange storm palette. No watermark.`,
  },
  {
    id: 'sky_runway',
    size: '1536x1024',
    prompt:
      `A pilot's forward view on a night final approach through light rain toward a lit airport runway: rows of ` +
      `bright white approach lights leading in, a bar of green threshold lights, white runway edge lights ` +
      `converging in perspective to the horizon, wet reflective ground, the storm clouds clearing behind with a few ` +
      `stars and a teal glow. Horizon slightly below centre. Painterly, moody, atmospheric graphic-novel style ` +
      `with teal, magenta and orange palette. Full-bleed backdrop: absolutely no aircraft parts, no windshield ` +
      `frame, no cockpit, no text, no border. No watermark.`,
  },
  {
    id: 'ending_landed',
    size: '1536x1024',
    ref: 'karen_idle',
    prompt:
      `${KEEP_KAREN} New comic celebration scene: a battered, dented white airliner has come to a stop on a wet ` +
      `runway at night after the storm; airport fire trucks spray white foam over it, passengers slide down the ` +
      `yellow inflatable evacuation slide cheering with arms in the air, confetti-like rain sparkles. In the ` +
      `lower-right corner, a rounded-rectangle comic inset panel shows Karen at her console looking completely ` +
      `unimpressed, sipping from her mug. Funny, triumphant, colourful. No text anywhere apart from the mug and ` +
      `badge. ${STYLE}`,
  },
  {
    id: 'ending_crash',
    size: '1536x1024',
    ref: 'karen_idle',
    prompt:
      `${KEEP_KAREN} New wide comic slapstick aftermath scene (lighthearted cartoon, not gory, nobody hurt), NOT set ` +
      `in the control tower: at dawn, a cartoony white airliner is stuck nose-first in a muddy cornfield with its ` +
      `tail sticking straight up in the air, cartoon smoke puffs drifting from it; a cow in the foreground stares at ` +
      `it blankly; the unharmed passengers stand around with comically soot-blackened faces, wrapped in silver foil ` +
      `emergency blankets, arms crossed, glaring annoyed. Karen appears ONLY ONCE, and small: in the lower-right ` +
      `corner, a hand holds up a smartphone whose screen shows a video call of Karen at her console shrugging with ` +
      `both palms up, indifferent. Karen must not appear anywhere else in the image and the scene is not framed by ` +
      `tower windows or consoles. No text anywhere. ${STYLE}`,
  },
  {
    id: 'polaroid_karen',
    size: '1024x1024',
    ref: 'karen_idle',
    background: 'transparent',
    prompt:
      `${KEEP_KAREN} A single slightly crooked (rotated about 6 degrees) instant photo print (polaroid-style) of ` +
      `Karen giving an awkward, forced smile, framed head-and-shoulders inside the photo. The photo has the classic ` +
      `thick white border with a wider bottom strip, on which is handwritten in black marker: "EMPLOYEE OF THE ` +
      `MONTH" (spelled exactly like that). A strip of translucent yellowed sticky tape holds the top edge, like a ` +
      `decal taped inside a cockpit. The polaroid is isolated on a fully transparent background with nothing ` +
      `around it, no drop shadow on a surface. ${STYLE}`,
  },
  {
    id: 'sticker_sheet',
    size: '1024x1024',
    background: 'transparent',
    prompt:
      `Six separate cartoon die-cut vinyl stickers, each with a thick white sticker border, isolated on a fully ` +
      `transparent background, arranged in a neat 3 columns by 2 rows grid with generous empty gaps between them ` +
      `(no sticker touches another). The six stickers: 1) a white coffee mug with feathered angel wings; ` +
      `2) a badge-shaped sticker with the text "I ♥ HOLDING PATTERNS" (spelled exactly, with a red heart symbol); ` +
      `3) an icon of an angry asymmetrical blonde "speak to the manager" bob haircut with cartoon anger marks; ` +
      `4) a smiling cute cloud with a lightning bolt; 5) a yellow rubber duck wearing a pilot captain cap; ` +
      `6) a tiny cartoon white airliner with a rectangular sign on top reading "STUDENT DRIVER" (spelled exactly). ` +
      `Bold ink outlines, saturated teal, orange and magenta colours, glossy comic style. No other text.`,
  },
  {
    id: 'tex_panel',
    size: '1024x1024',
    tileable: true,
    prompt:
      `${TEXTURE} Material: aircraft instrument panel surface, matte dark grey-blue painted aluminium with a fine ` +
      `powder-coat grain, subtle uniform wear, many clearly visible tiny fine hairline scratches in random ` +
      `directions, small paint scuffs, a few faint fingerprint smudges, very even and uniform across the whole ` +
      `image, no screws, no seams, no panel lines, no instruments.`,
  },
  {
    id: 'tex_fabric',
    size: '1024x1024',
    tileable: true,
    prompt:
      `${TEXTURE} Material: dark charcoal grey cockpit seat and wall upholstery fabric with a fine tight uniform ` +
      `weave, very even and uniform across the whole image, no stitching, no seams, no folds.`,
  },
  {
    id: 'tex_plastic',
    size: '1024x1024',
    tileable: true,
    prompt:
      `${TEXTURE} Material: dark grey injection-moulded plastic with a fine uniform stipple / leather-grain texture, ` +
      `like cockpit interior trim, very even and uniform across the whole image, no seams, no edges, no objects.`,
  },
];

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
const force = new Set();
const only = new Set();
let qualityOverride = null;
let creditsOnly = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--force') force.add(args[++i]);
  else if (a === '--only') only.add(args[++i]);
  else if (a === '--quality') qualityOverride = args[++i];
  else if (a === '--credits') creditsOnly = true;
  else { console.error(`Unknown argument: ${a}`); process.exit(2); }
}
for (const id of [...force, ...only]) {
  if (!ASSETS.find((a) => a.id === id)) { console.error(`Unknown asset id: ${id}`); process.exit(2); }
}

const has = (bin) => { try { execFileSync('which', [bin], { stdio: 'ignore' }); return true; } catch { return false; } };
const HAS_CWEBP = has('cwebp');
const HAS_FFMPEG = has('ffmpeg');
const HAS_MAGICK = has('magick');

const existingFile = (id) => ['webp', 'png'].map((e) => path.join(OUT_DIR, `${id}.${e}`)).find((f) => fs.existsSync(f));

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callApi(endpoint, body, label) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY missing (run with node --env-file=.env)');
  for (let attempt = 1; ; attempt++) {
    let status = 0, err;
    try {
      const res = await fetch(`${API}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      status = res.status;
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data?.[0]?.b64_json) return json;
      err = new Error(`HTTP ${status}: ${json.error?.code ?? ''} ${json.error?.message ?? 'no image data'}`);
      err.status = status;
    } catch (e) {
      err = e;
    }
    const retryable = !status || status === 408 || status === 409 || status === 429 || status >= 500;
    if (!retryable || attempt >= MAX_ATTEMPTS) throw err;
    const wait = 5000 * 3 ** (attempt - 1) + Math.random() * 2000;
    console.warn(`  [${label}] attempt ${attempt} failed (${err.message.trim()}); retrying in ${Math.round(wait / 1000)}s`);
    await sleep(wait);
  }
}

function toDataUrl(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

// ---------------------------------------------------------------------------
// Post-processing
// ---------------------------------------------------------------------------
function makeTileable(pngPath) {
  if (!HAS_MAGICK) { console.warn('  magick not found; skipping tileable pass'); return; }
  // One axis at a time: cross-fade the image with a copy rolled by half its size along
  // that axis. The rolled copy wraps seamlessly at the borders but has a seam in the
  // middle; the original (weighted 1 in the middle, fading to 0 at the borders) covers it.
  const dir = path.dirname(pngPath);
  const rolled = path.join(dir, 'rolled.png');
  const mask = path.join(dir, 'mask.png');
  const out = path.join(dir, 'tiled.png');
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', pngPath]).toString().split(' ').map(Number);
  // Flatten low-frequency lighting (divide by a heavy blur, rescale to the mean) so the albedo is even.
  execFileSync('magick', [pngPath, '(', '+clone', '-blur', '0x64', ')', '-compose', 'DivideSrc', '-composite',
    '(', pngPath, '-scale', '1x1!', '-scale', `${w}x${h}!`, ')', '-compose', 'Multiply', '-composite', out]);
  fs.renameSync(out, pngPath);
  for (const axis of ['x', 'y']) {
    const roll = axis === 'x' ? `+${w / 2}+0` : `+0+${h / 2}`;
    const [c, len] = axis === 'x' ? ['i', 'w'] : ['j', 'h'];
    // (fx user variables need multi-letter names: single letters are channel symbols.)
    const fx = `ramp=min(1,min(${c},${len}-1-${c})/(${len}*0.3));ramp*ramp*(3-2*ramp)`;
    execFileSync('magick', [pngPath, '-roll', roll, rolled]);
    execFileSync('magick', ['-size', `${w}x${h}`, 'xc:', '-fx', fx, mask]);
    execFileSync('magick', [rolled, pngPath, mask, '-composite', out]);
    fs.renameSync(out, pngPath);
  }
}

function toWebp(pngPath, outBase) {
  const webp = `${outBase}.webp`;
  for (const q of [85, 80, 72, 64]) {
    if (HAS_CWEBP) {
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', '-m', '6', pngPath, '-o', webp]);
    } else if (HAS_FFMPEG) {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-c:v', 'libwebp', '-quality', String(q), webp]);
    } else {
      return null;
    }
    if (fs.statSync(webp).size <= MAX_BYTES) break;
  }
  return webp;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------
async function generate(asset, tmpDir) {
  const body = {
    model: MODEL,
    prompt: asset.prompt,
    size: asset.size,
    quality: qualityOverride ?? QUALITY,
    output_format: 'png',
    moderation: 'low',
    n: 1,
  };
  if (asset.background) body.background = asset.background;

  let endpoint = 'generations';
  if (asset.ref) {
    const refFile = existingFile(asset.ref);
    if (!refFile) throw new Error(`reference ${asset.ref} is missing`);
    endpoint = 'edits';
    body.images = [{ image_url: toDataUrl(refFile) }];
  }

  const t0 = Date.now();
  const json = await callApi(endpoint, body, asset.id);
  const png = path.join(tmpDir, `${asset.id}.png`);
  fs.writeFileSync(png, Buffer.from(json.data[0].b64_json, 'base64'));
  if (asset.tileable) makeTileable(png);

  for (const e of ['webp', 'png']) fs.rmSync(path.join(OUT_DIR, `${asset.id}.${e}`), { force: true });
  const base = path.join(OUT_DIR, asset.id);
  let final = toWebp(png, base);
  if (!final) { final = `${base}.png`; fs.copyFileSync(png, final); }
  const kb = Math.round(fs.statSync(final).size / 1024);
  const u = json.usage ?? {};
  console.log(`  [${asset.id}] ${endpoint} ${json.size} q=${json.quality} bg=${json.background} ` +
    `-> ${path.relative(ROOT, final)} (${kb} KB, ${((Date.now() - t0) / 1000).toFixed(0)}s, ` +
    `tokens in=${u.input_tokens ?? '?'} out=${u.output_tokens ?? '?'})`);
}

function writeCredits() {
  const lines = [
    '# Image credits',
    '',
    `All images in this folder were generated with OpenAI \`${MODEL}\` (Image API, quality \`${QUALITY}\`) by ` +
      '`scripts/gen-images.mjs`, which holds the canonical prompts. Files marked "edit of X" were made with the ' +
      '`/v1/images/edits` endpoint using X as the reference image, to keep Karen\'s design consistent. ' +
      'Textures were post-processed with ImageMagick (low-frequency lighting flattened, then made to tile seamlessly). Rasters were converted to WebP with cwebp.',
    '',
  ];
  for (const a of ASSETS) {
    const file = existingFile(a.id);
    lines.push(`## ${file ? path.basename(file) : `${a.id} (not generated)`}`, '');
    lines.push(`- Size: ${a.size}` + (a.background ? `, background: ${a.background}` : '') +
      (a.ref ? `, edit of \`${a.ref}\`` : '') + (a.tileable ? ', made tileable' : ''));
    lines.push(`- Model: ${MODEL}`, '', '> ' + a.prompt.replace(/\n/g, ' '), '');
  }
  fs.writeFileSync(path.join(OUT_DIR, 'CREDITS.md'), lines.join('\n'));
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  if (creditsOnly) { writeCredits(); return; }
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'gen-images-'));

  const todo = ASSETS.filter((a) => (only.size ? only.has(a.id) : true))
    .filter((a) => force.has(a.id) || !existingFile(a.id));
  if (!todo.length) { console.log('Nothing to do: all assets exist (use --force <id>).'); writeCredits(); return; }
  console.log(`Generating ${todo.length} asset(s) with ${MODEL}: ${todo.map((a) => a.id).join(', ')}`);

  // Simple semaphore; assets with a reference wait for that reference first.
  let slots = CONCURRENCY;
  const waiters = [];
  const acquire = () => (slots > 0 ? (slots--, Promise.resolve()) : new Promise((r) => waiters.push(r)));
  const release = () => (waiters.length ? waiters.shift()() : slots++);

  const done = new Map();
  const failures = [];
  const run = async (asset) => {
    const perTaskTmp = await fsp.mkdtemp(path.join(tmpDir, `${asset.id}-`));
    if (asset.ref && done.has(asset.ref)) {
      const ok = await done.get(asset.ref);
      if (!ok) { failures.push([asset.id, `reference ${asset.ref} failed`]); return false; }
    }
    await acquire();
    try {
      await generate(asset, perTaskTmp);
      return true;
    } catch (e) {
      console.error(`  [${asset.id}] FAILED: ${e.message}`);
      failures.push([asset.id, e.message]);
      return false;
    } finally {
      release();
    }
  };
  for (const a of todo) done.set(a.id, null);
  // Register all promises before awaiting so dependants can find their references.
  for (const a of todo) done.set(a.id, run(a));
  await Promise.all(done.values());

  await fsp.rm(tmpDir, { recursive: true, force: true });
  writeCredits();
  if (failures.length) {
    console.error(`\n${failures.length} failure(s):`);
    for (const [id, msg] of failures) console.error(`  ${id}: ${msg}`);
    process.exitCode = 1;
  } else {
    console.log('\nAll done.');
  }
}

main();
