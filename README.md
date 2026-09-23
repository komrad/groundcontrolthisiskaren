# Ground Control, This Is Karen

A Keep-Talking-and-Nobody-Explodes-style emergency landing game for one player and one very unhelpful AI.

You are the pilot of a crippled airliner in a thunderstorm. The cockpit is full of broken **modules**: circuit breakers,
fire handles, radios, a gear lever with opinions. Fix them all before the clock runs out. You can't do it alone:
the only person with the **Emergency Procedures Manual** is **Karen**, the ground controller on duty. Karen is a
real-time voice AI (OpenAI **GPT-Live-1**). She is impatient, passive-aggressive and completely unbothered by your
emergency, but she does know the manual. Describe what you see, survive her attitude, land the plane.

Every flight is saved as a transcript (pilot, Karen, and game events) for later analysis.

## Run it

```bash
npm install
cp .env.example .env   # then fill in OPENAI_API_KEY
npm run dev            # http://localhost:5173
```

- Use Chrome or Edge, headphones and a microphone. Allow microphone access when asked.
- The OpenAI project needs API credits and access to `gpt-live-1` and `gpt-5.6-terra`.
- No key or no mic? Untick **Connect to Karen** and play with a human reading `/manual`.

## How to play

| Action | Control |
|---|---|
| Zoom into a module / the glareshield / the pedestal | Click it |
| Use a control | Click, hold or drag it (hovered parts get a yellow outline) |
| Zoom out | Right-click, `Esc`, or click empty space |
| Look up (overhead panel) / down (pedestal) | `W` / `S`, arrow keys, mouse wheel, or the buttons on the left |
| Push-to-talk (if enabled) | Hold `Space` |
| Silence the master warning | Click the flashing MASTER WARNING button, or press `M` |

Two mistakes are allowed. The third **strike** destroys the aircraft, and every strike makes the clock run faster.
Needy modules (red two-digit countdown) keep asking for attention; handle them before they hit zero.

Aircraft facts that the manual refers to (tail number, annunciator lights, number of engines, data ports) are on the
glareshield and the centre pedestal.

## Modules

| Panel | Module | Inspired by |
|---|---|---|
| LANDING GEAR | slam or hold the gear lever, release on the right digit | The Button |
| CIRCUIT BREAKERS | pull/reset breakers from a condition table, commit with BUS TIE | Complicated Wires |
| ENGINE FIRE | pull and twist the right fire handles | — |
| DATALINK READBACK | radio-phraseology homophones | Who's on First |
| RADIO ALTIMETER | five altitude callouts with memory | Memory |
| VOR IDENT | decode a Morse ident, tune the station | Morse Code |
| FMC WAYPOINT | find the valid waypoint name | Password |
| AUTOPILOT MODES | mapped flash sequence | Simon Says |
| FUEL CROSSFEED | close valves by occurrence, page by page | Wire Sequences |
| WEATHER RADAR | four chart symbols, one column | Keypads |
| AIRSPACE NAV | fly through invisible restricted airspace | Maze |
| CABIN PRESSURE (needy) | hold the outflow valve open | Capacitor |
| CABIN CALL (needy) | answer the flight attendant | Venting Gas |

## How Karen works

```
browser ──SDP offer──▶ server (/api/session) ──POST /v1/live/sessions──▶ OpenAI
   ▲  mic / speech on WebRTC media tracks, JSON events on the "oai-events" data channel  │
   └─────────────────────────────────────────────────────────────────────────────────────┘
```

- **Voice layer**: `gpt-live-1` with Karen's personality (`server/karen.mjs`). It listens and talks at the same time
  (full duplex), so you can interrupt her and she can interrupt you.
- **Reference desk**: Responses delegation to `gpt-5.6-terra`, whose instructions contain the complete manual
  (`manual/**/*.md`). Karen delegates every cockpit question to it, then passes on the answer with attitude.
- The game tells Karen about strikes and fixes with `session.instructions.append` / `session.thinking.append`,
  so she can gloat.
- Her voice runs through a VHF radio chain in Web Audio (band-pass, drive, compression, squelch, static):
  `src/voice/RadioFX.ts`.
- The API key stays on the server. The browser only sends its SDP offer.

Settings (menu): voice (`gleam`, `delta`, `willow`, `quartz`), attitude (mild / classic / unhinged), open mic or
push-to-talk, captions. Server env overrides: `KAREN_VOICE`, `KAREN_BACKEND_MODEL`, `KAREN_BACKEND_EFFORT`.

## Transcripts

At the end of each flight the report screen shows the radio transcript. It is also saved on the server as
`transcripts/<timestamp>_<seed>.json` and `.txt`, and can be downloaded. The JSON has timed turns (pilot, Karen,
manual desk, game events), the aircraft, the modules, strikes and the result.

## Project layout

```
server/            Express server: GPT-Live session creation, manual, transcript storage
  karen.mjs        Karen's prompt + backend prompt + session config
manual/            The Emergency Procedures Manual (Markdown). Karen's backend reads all of it.
src/core/          Game state, seeded RNG, edgework (flight.ts), module base class, registry
src/modules/<id>/  One folder per module: logic.ts (pure rules) + index.ts (3D + input). See src/modules/README.md
src/render/        Three.js cockpit, hardware kit, glareshield, pedestal, sky, post-processing
src/voice/         GPT-Live WebRTC client, radio effect, transcript
src/ui/            App flow, menus, HUD, report, manual page
scripts/           Asset generation (gpt-image-2 art, ElevenLabs sound)
tests/             Unit tests per module; tests/eval = manual eval against the real backend model
```

## Development

```bash
npm test                 # rule unit tests
npm run typecheck
npm run eval:manual      # asks the real backend model to solve random cases from the manual (uses credits)
```

- Module sandbox: `http://localhost:5173/?sandbox=<module id>&seed=ABC` shows one module with its solution.
  `p` auto-solves, `Esc` zooms out.
- Quick start: `http://localhost:5173/?quick=redeye` (add `&karen=0` to fly without Karen).
- New module: copy `src/modules/gear/`, write `manual/modules/<id>.md`, add `tests/<id>.test.ts`.
  The registry finds it automatically.

## Assets

- Art: generated with `gpt-image-2` (`npm run gen:images`, prompts in `scripts/gen-images.mjs`).
- Sound effects, GPWS callouts and music: generated with ElevenLabs (`npm run gen:sfx`, prompts in `scripts/gen-sfx.mjs`).
- Fonts: Bungee, Barlow Condensed, Share Tech Mono, Inter (Google Fonts).
