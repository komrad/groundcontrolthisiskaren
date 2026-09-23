#!/usr/bin/env node
// Generates the game's audio assets with the ElevenLabs API.
//
//   node --env-file=.env scripts/gen-sfx.mjs              generate missing files
//   node --env-file=.env scripts/gen-sfx.mjs --force id   regenerate one id (comma list or "all")
//   node --env-file=.env scripts/gen-sfx.mjs --only id    only consider these ids (comma list)
//   node --env-file=.env scripts/gen-sfx.mjs --no-post    skip ffmpeg post-processing
//   node scripts/gen-sfx.mjs --reprocess id               re-run trim/loudness on existing files (no API call)
//   node scripts/gen-sfx.mjs --check                      only inspect existing files + rewrite CREDITS.md
//   node scripts/gen-sfx.mjs --list                       print the sound list
//
// Output: public/assets/sfx/<id>.mp3, plus manifest.json and CREDITS.md in the same folder.
// Node 22, ESM, no dependencies. ffmpeg/ffprobe are used when on PATH.

import { mkdir, readFile, writeFile, stat, rm, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public/assets/sfx');
const MANIFEST = path.join(OUT_DIR, 'manifest.json');
const CREDITS = path.join(OUT_DIR, 'CREDITS.md');
const API = 'https://api.elevenlabs.io';
const CONCURRENCY = 3;
const MAX_ATTEMPTS = 5;
const SILENT_PEAK_DB = -35; // a generation whose peak stays below this is treated as a dud
const SILENT_RETRIES = 3;

// Robotic male GPWS voice. Only used when the key has the text_to_speech permission;
// otherwise the speech items fall back to the sound-effects endpoint.
const TTS_VOICE_ID = process.env.GPWS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB'; // "Adam" (premade)
const TTS_MODEL = 'eleven_multilingual_v2';

// Loudness targets (integrated LUFS)
const LUFS = { oneshot: -14, ambient: -24, alarm: -16, music: -20, quiet: -28 };

const UI = 'Close-mic\'d, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware.';
const FB = 'Isolated game sound effect, no music.';
const AMB = 'Seamless ambience, no music, no voices.';

// kind: sfx | tts | music. duration in seconds. loop: seamless loop wanted.
// lufs: loudness target. maxDuration: hard cap after trimming (for sounds shorter than the API minimum of 0.5s).
// fallback: prompt for the sound-effects endpoint when TTS / music is not permitted.
const SOUNDS = [
  // UI / controls
  { id: 'toggle_switch', kind: 'sfx', duration: 0.5, prompt: `Heavy metal aircraft toggle switch flicked, sharp click with spring. ${UI}` },
  { id: 'push_button', kind: 'sfx', duration: 0.4, prompt: `Chunky backlit cockpit push button pressed, plastic click. ${UI}` },
  { id: 'knob_detent', kind: 'sfx', duration: 0.3, prompt: `Single tiny detent click of a rotary knob. ${UI}` },
  { id: 'knob_turn', kind: 'sfx', duration: 0.8, prompt: `Rotary knob turned through several ratchet detents, series of small clicks. ${UI}` },
  { id: 'breaker_pull', kind: 'sfx', duration: 0.5, prompt: `Loud sharp click: a push-pull circuit breaker button yanked out of an aircraft cockpit panel, crisp metallic pop. ${UI}` },
  { id: 'breaker_push', kind: 'sfx', duration: 0.5, prompt: `Aircraft circuit breaker pushed back in, firm click. ${UI}` },
  { id: 'lever_clunk', kind: 'sfx', duration: 1.0, prompt: `Heavy landing gear lever slammed down into detent, big metallic clunk. ${UI}` },
  { id: 'lever_slide', kind: 'sfx', duration: 0.8, prompt: `Heavy metal lever sliding through a metal gate, scraping slide. ${UI}` },
  { id: 'keypad_beep', kind: 'sfx', duration: 0.3, prompt: `Avionics keypad button beep, clean short electronic beep. Isolated, dry, no music.` },
  { id: 'crank', kind: 'sfx', duration: 1.2, prompt: `Trim wheel hand crank turned, ratcheting mechanical clicks. ${UI}` },
  { id: 'cover_flip', kind: 'sfx', duration: 0.5, prompt: `Spring-loaded guarded switch cover flipped open, plastic snap. ${UI}` },
  { id: 'paper', kind: 'sfx', duration: 0.8, prompt: 'Laminated plastic checklist card handled and flipped, crisp rustle. Close-mic\'d, dry, isolated, no music.' },
  { id: 'whoosh_soft', kind: 'sfx', duration: 0.5, prompt: 'Soft short air whoosh, subtle swish for a camera move. Isolated, no music.' },

  // Feedback
  { id: 'module_solved', kind: 'sfx', duration: 1.5, prompt: `Satisfying success sound: heavy relay clunk followed by a bright two-tone confirmation chime, like a system coming back online. ${FB}` },
  { id: 'strike', kind: 'sfx', duration: 1.5, prompt: `Harsh aggressive electronic error buzzer with a mechanical jolt, failed system and a short warning horn blast. ${FB}` },
  { id: 'master_caution', kind: 'sfx', duration: 1.5, prompt: `Airliner cockpit master caution alert: triple electronic chime, ding ding ding. ${FB}` },
  { id: 'master_warning_loop', kind: 'sfx', duration: 3, loop: true, lufs: LUFS.alarm, prompt: 'Continuous airliner cockpit master warning alarm, repeating fire bell style ringing alarm, steady rhythm. Isolated, no music.' },
  { id: 'stall_shaker_loop', kind: 'sfx', duration: 3, loop: true, lufs: LUFS.alarm, prompt: 'Aircraft stick shaker stall warning, loud continuous mechanical rattling vibration of the control column. Isolated, no music.' },
  { id: 'seatbelt_chime', kind: 'sfx', duration: 1.5, prompt: 'Airliner cabin seatbelt sign chime, single soft two-tone ding. Isolated, no music.' },
  { id: 'needy_alert', kind: 'sfx', duration: 1.0, prompt: `Urgent two-tone electronic alert beeps, a system needs attention. ${FB}` },
  { id: 'timer_tick', kind: 'sfx', duration: 0.2, prompt: 'Single crisp digital clock tick, very short electronic click. Isolated, dry, no music.' },
  { id: 'timer_tick_fast', kind: 'sfx', duration: 0.2, prompt: 'Single high-pitched urgent digital tick, very short sharp electronic blip. Isolated, dry, no music.' },

  // Radio
  { id: 'radio_squelch_on', kind: 'sfx', duration: 0.3, prompt: 'VHF aviation radio squelch break, very short burst of static as a transmission starts. Isolated, no voices, no music.' },
  { id: 'radio_squelch_off', kind: 'sfx', duration: 0.4, prompt: 'VHF aviation radio squelch tail, short static burst with a roger beep as a transmission ends. Isolated, no voices, no music.' },
  { id: 'radio_static_loop', kind: 'sfx', duration: 4, loop: true, lufs: LUFS.quiet, prompt: 'Quiet steady VHF radio background hiss with faint occasional crackle. No voices, no music.' },
  { id: 'radio_connect', kind: 'sfx', duration: 2.0, prompt: 'Radio tuning into a channel: dial sweeping through static and whistles, then locks onto a clear carrier. No voices, no music.' },

  // Ambience
  { id: 'engine_drone_loop', kind: 'sfx', duration: 8, loop: true, lufs: LUFS.ambient, prompt: `Inside a jet airliner cockpit at cruise: deep constant engine drone and airflow rumble. ${AMB}` },
  { id: 'rain_windshield_loop', kind: 'sfx', duration: 8, loop: true, lufs: LUFS.ambient, prompt: `Heavy rain hammering an aircraft cockpit windshield plus strong wind. ${AMB}` },
  { id: 'turbulence_rattle', kind: 'sfx', duration: 3.0, prompt: 'Aircraft turbulence inside the cabin: fuselage creaks, overhead bins and cockpit fittings rattling and shaking. No voices, no music.' },
  { id: 'thunder_near', kind: 'sfx', duration: 5.0, prompt: 'Very close violent thunder crack followed by a heavy rumble. No rain, no music.' },
  { id: 'thunder_far', kind: 'sfx', duration: 6.0, prompt: 'Distant rolling thunder, long low rumble. No music.' },
  { id: 'wipers_loop', kind: 'sfx', duration: 3, loop: true, lufs: LUFS.ambient, prompt: 'Aircraft windshield wipers running at high speed, rhythmic heavy thumps and swishes. No music.' },

  // Endings / Karen
  { id: 'crash', kind: 'sfx', duration: 5.0, prompt: 'Cartoonish but big plane crash: descending falling whistle, huge crunching impact, metal debris clattering, then a single last metal clang. No music.' },
  { id: 'touchdown', kind: 'sfx', duration: 5.0, prompt: 'Airliner landing: tyres chirp and thump onto the runway, then reverse thrust roar winding down. No music.' },
  { id: 'applause', kind: 'sfx', duration: 5.0, prompt: 'Airplane cabin full of passengers cheering and applauding in relief, whoops and clapping. No music.' },
  { id: 'coffee_slurp', kind: 'sfx', duration: 1.2, prompt: 'Someone loudly slurping hot coffee from a mug, close to a microphone. Isolated, no music.' },
  { id: 'nails_tapping', kind: 'sfx', duration: 2.0, prompt: 'Long acrylic fingernails impatiently tapping on a desk, rhythmic clicking drumming. Close-mic\'d, isolated, no music.' },

  // Speech (GPWS)
  ...[
    ['gpws_pull_up', 'PULL UP. PULL UP.', 'PULL UP, PULL UP', 2.0],
    ['gpws_terrain', 'TERRAIN. TERRAIN.', 'TERRAIN, TERRAIN', 2.0],
    ['gpws_sink_rate', 'SINK RATE.', 'SINK RATE', 1.5],
    ['gpws_too_low', 'TOO LOW. GEAR.', 'TOO LOW, GEAR', 2.0],
    ['gpws_minimums', 'MINIMUMS.', 'MINIMUMS', 1.5],
    ['gpws_retard', 'RETARD. RETARD.', 'RETARD, RETARD', 2.0],
  ].map(([id, text, spoken, duration]) => ({
    id, kind: 'tts', text, duration,
    prompt: text,
    fallback: `Robotic synthetic male cockpit ground proximity warning system voice clearly saying "${spoken}". Flat monotone computerized aviation alert voice, no music.`,
  })),

  // Music (loops)
  { id: 'music_hold', kind: 'music', duration: 30, loop: true, lufs: LUFS.music,
    prompt: 'Cheesy, slightly out-of-tune corporate "please hold" elevator muzak. Smooth jazz with a cheap, thin synth lead, soft electric piano, lazy bass and brushed drums. Instrumental, loopable, steady tempo, no intro or ending.',
    fallback: 'Cheesy slightly out-of-tune corporate telephone hold music, elevator muzak smooth jazz with a cheap synth, instrumental.' },
  { id: 'music_tension', kind: 'music', duration: 30, loop: true, lufs: LUFS.music,
    prompt: 'Tense, pulsing low synth bass ostinato with taiko drum percussion, dark cinematic tension bed for a video game. Not melodic, sparse mid-range to leave room for dialogue. Instrumental, loopable, steady tempo, no intro or ending.',
    fallback: 'Tense pulsing low synth drone with taiko drum percussion, dark cinematic tension bed, no melody, instrumental.' },
];

// ---------------------------------------------------------------- CLI
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const listOpt = (name) => (opt(name) || '').split(',').map((s) => s.trim()).filter(Boolean);

if (flag('--list')) {
  for (const s of SOUNDS) console.log(`${s.id.padEnd(22)} ${s.kind.padEnd(6)} ${String(s.duration).padStart(4)}s ${s.loop ? 'loop' : '    '} ${s.prompt}`);
  process.exit(0);
}

const only = new Set(listOpt('--only'));
const forceList = listOpt('--force');
const forceAll = forceList.includes('all');
const force = new Set(forceList);
for (const id of [...only, ...force]) {
  if (id !== 'all' && !SOUNDS.some((s) => s.id === id)) { console.error(`Unknown id: ${id}`); process.exit(1); }
}
const reprocess = listOpt('--reprocess');
const checkOnly = flag('--check') || reprocess.length > 0;
const KEY = process.env.ELEVENLABS_API_KEY;
if (!checkOnly && !KEY) { console.error('ELEVENLABS_API_KEY missing (run with node --env-file=.env)'); process.exit(1); }

const hasBin = async (bin) => { try { await run(bin, ['-version']); return true; } catch { return false; } };
const HAVE_FFMPEG = !flag('--no-post') && (await hasBin('ffmpeg')) && (await hasBin('ffprobe'));

// ---------------------------------------------------------------- helpers
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const denied = { tts: false, music: false }; // set when the key lacks a permission

class PermissionError extends Error {}
class HttpError extends Error { constructor(status, body) { super(`HTTP ${status}: ${body}`); this.status = status; } }

async function post(pathname, body, query = '') {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(`${API}${pathname}${query}`, {
        method: 'POST',
        headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(240_000),
      });
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS) throw err;
      await sleep(backoff(attempt));
      continue;
    }
    if (res.ok) return { buf: Buffer.from(await res.arrayBuffer()), headers: res.headers };
    const text = (await res.text()).slice(0, 500);
    if (res.status === 401 || res.status === 403) {
      if (/missing_permissions|permission/i.test(text)) throw new PermissionError(text);
      throw new HttpError(res.status, text);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_ATTEMPTS) {
      const ra = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(ra) && ra > 0 ? ra * 1000 : backoff(attempt));
      continue;
    }
    throw new HttpError(res.status, text);
  }
}
const backoff = (attempt) => Math.min(30_000, 1000 * 2 ** attempt) + Math.random() * 500;

const sfxRequest = (text, duration, loop, influence) =>
  post('/v1/sound-generation', {
    text,
    model_id: 'eleven_text_to_sound_v2',
    duration_seconds: Math.min(30, Math.max(0.5, duration)),
    prompt_influence: influence,
    loop: !!loop,
  }, '?output_format=mp3_44100_128');

async function generate(s) {
  const influence = s.kind === 'sfx' && s.duration <= 1.2 ? 0.6 : 0.45;
  if (s.kind === 'tts' && !denied.tts) {
    try {
      const { buf } = await post(`/v1/text-to-speech/${TTS_VOICE_ID}`, {
        text: s.text, model_id: TTS_MODEL,
        voice_settings: { stability: 1.0, similarity_boost: 0.5, style: 0, use_speaker_boost: false, speed: 0.95 },
      }, '?output_format=mp3_44100_128');
      return { buf, method: 'text-to-speech', prompt: s.text, apiLoop: false };
    } catch (err) {
      if (!(err instanceof PermissionError)) throw err;
      denied.tts = true;
      console.warn('  text-to-speech not permitted for this key, falling back to sound-generation');
    }
  }
  if (s.kind === 'music' && !denied.music) {
    try {
      const { buf } = await post('/v1/music', {
        prompt: s.prompt, music_length_ms: Math.round(s.duration * 1000) + 2000, force_instrumental: true,
      }, '?output_format=mp3_44100_128');
      return { buf, method: 'music', prompt: s.prompt, apiLoop: false };
    } catch (err) {
      if (!(err instanceof PermissionError)) throw err;
      denied.music = true;
      console.warn('  music API not permitted for this key, falling back to sound-generation');
    }
  }
  const prompt = s.kind === 'sfx' ? s.prompt : s.fallback;
  const loop = !!s.loop;
  try {
    const { buf } = await sfxRequest(prompt, s.duration, loop, influence);
    return { buf, method: 'sound-generation', prompt, apiLoop: loop };
  } catch (err) {
    // If the loop flag were ever rejected, retry without it and crossfade locally.
    if (loop && err instanceof HttpError && err.status === 422) {
      const { buf } = await sfxRequest(prompt, s.duration, false, influence);
      return { buf, method: 'sound-generation', prompt, apiLoop: false };
    }
    throw err;
  }
}

async function probeDuration(file) {
  try {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
    const d = parseFloat(stdout.trim());
    if (Number.isFinite(d)) return d;
  } catch {}
  try {
    const { stdout } = await run('afinfo', [file]);
    const m = stdout.match(/estimated duration:\s*([\d.]+)/);
    if (m) return parseFloat(m[1]);
  } catch {}
  return null;
}

async function measure(file) {
  // Integrated loudness + true peak via ebur128.
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { maxBuffer: 64 << 20 });
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const I = parseFloat((summary.match(/I:\s*(-?[\d.]+|-inf|nan)\s*LUFS/) || [])[1]);
  const tp = parseFloat((summary.match(/Peak:\s*(-?[\d.]+|-inf)\s*dBFS/) || [])[1]);
  return { I: Number.isFinite(I) ? I : null, tp: Number.isFinite(tp) ? tp : null };
}

const ff = (a) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { maxBuffer: 64 << 20 });

// Returns the final mp3 buffer and processing notes.
async function postProcess(s, rawBuf, apiLoop) {
  const dir = await mkdtemp(path.join(tmpdir(), 'gen-sfx-'));
  try {
    const raw = path.join(dir, 'raw.mp3');
    const wav = path.join(dir, 'stage.wav');
    const out = path.join(dir, 'out.mp3');
    await writeFile(raw, rawBuf);
    const notes = [];
    const target = s.lufs ?? LUFS.oneshot;
    const rawLevel = await measure(raw);
    const silent = rawLevel.tp === null || rawLevel.tp < SILENT_PEAK_DB;

    if (!s.loop) {
      // Trim leading/trailing silence, cap length, short fade-out to avoid a click.
      const chain = [
        'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.005',
        'areverse',
        'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-55dB:start_silence=0.03',
        'areverse',
      ];
      if (s.maxDuration || s.duration < 0.5) chain.push(`atrim=0:${s.maxDuration ?? s.duration}`);
      await ff(['-i', raw, '-af', chain.join(','), '-ar', '44100', wav]);
      let d = await probeDuration(wav);
      if (d === null || d < 0.04) {
        // Trim ate the whole sound (very quiet or noisy source): keep it untrimmed instead.
        const keep = s.maxDuration || s.duration < 0.5 ? ['-af', `atrim=0:${s.maxDuration ?? s.duration}`] : [];
        await ff(['-i', raw, ...keep, '-ar', '44100', wav]);
        d = await probeDuration(wav);
        notes.push('trim skipped');
      }
      const fade = Math.min(0.03, (d ?? 0.1) / 4);
      await ff(['-i', wav, '-af', `afade=t=out:st=${Math.max(0, (d ?? 0) - fade).toFixed(3)}:d=${fade.toFixed(3)}`, path.join(dir, 'faded.wav')]);
      await rm(wav); await run('mv', [path.join(dir, 'faded.wav'), wav]);
      if (!notes.includes('trim skipped')) notes.push('trimmed');
    } else if (!apiLoop) {
      // Crossfade loop: move the first X seconds to overlap the tail so end -> start is continuous.
      const d = await probeDuration(raw);
      const x = Math.min(2, (d ?? 4) * 0.1);
      await ff(['-i', raw, '-filter_complex',
        `[0:a]asplit[a][b];[a]atrim=start=${x},asetpts=PTS-STARTPTS[body];[b]atrim=0:${x},asetpts=PTS-STARTPTS[head];[body][head]acrossfade=d=${x}:c1=tri:c2=tri[o]`,
        '-map', '[o]', '-ar', '44100', wav]);
      notes.push(`crossfade-loop ${x.toFixed(2)}s`);
    } else {
      await ff(['-i', raw, '-ar', '44100', wav]);
    }

    // Loudness: linear gain (keeps transients and loop points intact), capped so true peak <= -1 dBTP.
    // One-shots that are peak-bound get up to 6 dB more through a brick-wall limiter.
    const { I, tp } = await measure(wav);
    const measurable = I !== null && I > -69;
    let gain, limit = 0;
    if (measurable) gain = target - I;
    else if (tp !== null) gain = -3 - tp; // too short for integrated loudness: peak-normalise
    else gain = 0;
    if (tp !== null && gain > -1 - tp) {
      const want = gain;
      gain = -1 - tp;
      if (!s.loop && measurable) limit = Math.min(6, want - gain);
      if (limit < 1) limit = 0;
    }
    notes.push(`gain ${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB${measurable ? ` (from ${I.toFixed(1)} LUFS)` : ' (peak)'}${limit ? ` + ${limit.toFixed(1)} dB limited` : ''}`);
    const af = limit
      ? `volume=${(gain + limit).toFixed(2)}dB,alimiter=limit=${Math.pow(10, -2 / 20).toFixed(4)}:attack=1:release=40:level=false`
      : `volume=${gain.toFixed(2)}dB`;
    await ff(['-i', wav, '-af', af, '-c:a', 'libmp3lame', '-q:a', '2', '-ar', '44100', out]);
    const outDur = await probeDuration(out);
    if (outDur === null || outDur < 0.04) return { buf: rawBuf, notes: ['post-processing failed, raw kept'], silent, peak: rawLevel.tp ?? -Infinity };
    return { buf: await readFile(out), notes, silent, peak: rawLevel.tp ?? -Infinity };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const item = items[i++]; await fn(item); }
  }));
}

// ---------------------------------------------------------------- main
await mkdir(OUT_DIR, { recursive: true });
let manifest = {};
try { manifest = JSON.parse(await readFile(MANIFEST, 'utf8')); } catch {}

const selected = SOUNDS.filter((s) => only.size === 0 || only.has(s.id));
const todo = checkOnly ? [] : selected.filter((s) => forceAll || force.has(s.id) || !existsSync(path.join(OUT_DIR, `${s.id}.mp3`)));
if (!HAVE_FFMPEG && !checkOnly) console.warn('ffmpeg/ffprobe not available (or --no-post): skipping post-processing');
console.log(`${todo.length} to generate, ${selected.length - todo.length} already present`);

const failures = [];
if (reprocess.length) {
  if (!(await hasBin('ffmpeg'))) { console.error('--reprocess needs ffmpeg'); process.exit(1); }
  for (const s of SOUNDS.filter((x) => reprocess.includes('all') || reprocess.includes(x.id))) {
    const file = path.join(OUT_DIR, `${s.id}.mp3`);
    if (!existsSync(file)) continue;
    // apiLoop=true: never crossfade an existing loop a second time.
    const { buf, notes } = await postProcess(s, await readFile(file), true);
    await writeFile(file, buf);
    if (manifest[s.id]) manifest[s.id].processing = [...(manifest[s.id].processing ?? []), `reprocess: ${notes.join(', ')}`];
    console.log(`reprocessed ${s.id}: ${notes.join(', ')}`);
  }
}
await pool(todo, CONCURRENCY, async (s) => {
  const file = path.join(OUT_DIR, `${s.id}.mp3`);
  const t0 = Date.now();
  try {
    let gen, final, notes = ['raw'];
    for (let attempt = 1; ; attempt++) {
      gen = await generate(s);
      final = gen.buf;
      if (!HAVE_FFMPEG) break;
      const res = await postProcess(s, gen.buf, gen.apiLoop);
      if (!res.silent) { ({ buf: final, notes } = res); break; }
      if (attempt >= SILENT_RETRIES) { ({ buf: final, notes } = res); notes.push('SOURCE NEARLY SILENT'); break; }
      console.warn(`  ${s.id}: generated audio is nearly silent (peak ${res.peak.toFixed(1)} dBFS), regenerating`);
    }
    const { method, prompt, apiLoop } = gen;
    await writeFile(file, final);
    manifest[s.id] = {
      file: `${s.id}.mp3`, kind: s.kind, method, prompt, requestedDuration: s.duration,
      loop: !!s.loop, apiLoop, lufsTarget: HAVE_FFMPEG ? (s.lufs ?? LUFS.oneshot) : null,
      processing: notes, generatedAt: new Date().toISOString(),
    };
    console.log(`ok   ${s.id} (${method}, ${((Date.now() - t0) / 1000).toFixed(1)}s) ${notes.join(', ')}`);
  } catch (err) {
    failures.push(s.id);
    console.error(`FAIL ${s.id}: ${err.message}`);
  }
});

// ---------------------------------------------------------------- check + credits
const rows = [];
for (const s of SOUNDS) {
  const file = path.join(OUT_DIR, `${s.id}.mp3`);
  if (!existsSync(file)) { rows.push({ s, missing: true }); continue; }
  const size = (await stat(file)).size;
  const dur = await probeDuration(file);
  const flags = [];
  if (size < 1024) flags.push('under 1 KB');
  for (const n of manifest[s.id]?.processing ?? []) if (/SILENT|failed|skipped/.test(n)) flags.push(n);
  if (dur === null) flags.push('unreadable');
  else {
    const want = s.maxDuration ?? s.duration;
    if (s.loop && s.kind !== 'music' && Math.abs(dur - want) > 0.5) flags.push(`duration ${dur.toFixed(2)}s vs ${want}s`);
    if (!s.loop && dur < Math.min(0.05, want / 4)) flags.push('almost empty after trim');
    if (!s.loop && dur > want * 1.5 + 0.3) flags.push(`longer than requested (${want}s)`);
  }
  if (manifest[s.id]) manifest[s.id].duration = dur !== null ? +dur.toFixed(3) : null;
  rows.push({ s, size, dur, flags });
}
await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

console.log('\nid                      kind   dur(s)   size    notes');
for (const r of rows) {
  if (r.missing) { console.log(`${r.s.id.padEnd(23)} ${r.s.kind.padEnd(6)} MISSING`); continue; }
  console.log(`${r.s.id.padEnd(23)} ${r.s.kind.padEnd(6)} ${(r.dur?.toFixed(2) ?? '?').padStart(6)} ${String(Math.round(r.size / 1024) + 'K').padStart(6)}   ${[manifest[r.s.id]?.method, r.s.loop ? 'loop' : '', ...r.flags].filter(Boolean).join(', ')}`);
}

const esc = (t) => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const credits = [
  '# Sound credits',
  '',
  'All files in this folder were generated with the ElevenLabs API by `scripts/gen-sfx.mjs`',
  '(sound effects: `eleven_text_to_sound_v2`; speech via text-to-speech and music via the music API when the key permits,',
  'otherwise via the sound-effects endpoint). Post-processing (silence trim on one-shots, loudness normalisation, crossfade',
  'for loops the API could not loop natively) was done with ffmpeg. See `manifest.json` for per-file details.',
  '',
  '| File | Kind | Method | Loop | Duration (s) | Prompt |',
  '| --- | --- | --- | --- | --- | --- |',
  ...rows.filter((r) => !r.missing).map((r) => {
    const m = manifest[r.s.id] || {};
    return `| \`${r.s.id}.mp3\` | ${r.s.kind} | ${m.method ?? '?'} | ${r.s.loop ? 'yes' : 'no'} | ${r.dur?.toFixed(2) ?? '?'} | ${esc(m.prompt ?? r.s.prompt)} |`;
  }),
  '',
];
await writeFile(CREDITS, credits.join('\n'));

if (failures.length) { console.error(`\n${failures.length} failed: ${failures.join(', ')}`); process.exitCode = 1; }
