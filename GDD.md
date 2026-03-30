# Ground Control, This is Karen — Game Design Document

## 1. Game Overview

**Title:** Ground Control, This is Karen
**Genre:** Asymmetric co-op puzzle game (player vs AI voice agent)
**Platform:** Web (desktop + tablet browser)
**Session Length:** 5 minutes per round
**Inspiration:** Keep Talking and Nobody Explodes — but the "expert" is a passive-aggressive AI voice agent named Karen

**Concept:** The player is a pilot who must emergency-land a plane by solving 3 cockpit modules. Their only lifeline is Karen — an unhelpful, gaslighting ground control operator powered by OpenAI's Realtime API. The player speaks to Karen via a radio channel (with telephone/radio audio effects), and Karen responds with barely-sufficient instructions from the manual.

**End Goal (MVP):** A playable web game that produces full transcripts (both player and Karen) as output, suitable for communication-under-pressure assessment.

---

## 2. Core Mechanics

### 2.1 Win/Lose Conditions

| Condition | Result |
|-----------|--------|
| All 3 modules solved before timer expires | **SAFE LANDING** — player wins |
| Timer reaches 0:00 | **CRASH** — player loses |
| 3rd strike recorded | **CRASH** — player loses |

### 2.2 Strikes

- The player is allowed **2 mistakes** (strikes) before crashing on the 3rd.
- Each strike triggers: cockpit shake animation, warning alarm, Karen making a snide comment ("Well THAT wasn't in the manual... or was it?").
- After each strike, the countdown timer accelerates slightly (10% faster per strike).

### 2.3 Timer

- Default: **5:00** countdown.
- Displayed as a cockpit instrument (digital LED-style clock).
- Acceleration: base speed × (1 + 0.1 × strikes).

### 2.4 Module Ordering

- All 3 modules are visible simultaneously on the cockpit panel.
- Player can solve them in any order.
- A green indicator light appears on a solved module.

### 2.5 Communication Loop

1. Player observes module state and cockpit identifiers.
2. Player describes what they see to Karen via microphone.
3. Karen (LLM) cross-references the instruction manual and responds vocally.
4. Player interprets Karen's (deliberately obtuse) instructions and acts.

---

## 3. Cockpit Identifiers (Flight Manifest)

Analogous to KTANE's serial number, batteries, ports, and indicators. These are randomized each round and affect module logic. The player sees them on a **Flight Manifest** clipboard pinned to the cockpit dashboard.

### 3.1 Flight Number
- Format: `KA-XXXX` (2 letters + 4 digits, e.g., `KA-7842`)
- Used in rules like: "last digit is odd/even", "flight number contains a vowel in the letter portion"
- Letter portion drawn from: KA, BE, FO, LI, RU, SH, DA, MO, WI, JE

### 3.2 Passenger Count
- Range: 30–250 (in increments of ~10)
- Used in rules like: "more than 100 passengers", "fewer than 50 passengers"
- Thresholds: 50, 100, 150, 200

### 3.3 Aircraft Type
- Options: `Boeing 737`, `Airbus A320`, `Embraer E175`, `Bombardier CRJ-900`
- Each has an associated livery color: Blue, White, Red, Yellow (respectively)
- Used in rules referencing aircraft type or livery color

### 3.4 Warning Lights
- 4 warning lights, each independently ON or OFF:
  - **ENGINE** (orange)
  - **FUEL** (red)
  - **HYDRAULIC** (yellow)
  - **ELECTRICAL** (blue)
- At least 1 and at most 3 are lit per round.
- Used in module conditional logic.

### 3.5 Route
- Format: `ORIGIN → DESTINATION` (3-letter airport codes)
- Pool: LAX, JFK, ORD, ATL, DFW, SFO, MIA, SEA, DEN, BOS
- Not directly used in module logic (flavor/immersion only), but available for future modules.

---

## 4. Module 1: Fuel Line Valves

**Concept:** The fuel system shows 3–5 colored fuel lines running across the module. Each line has a valve handle. The player must **close exactly one correct valve** to reroute fuel and stabilize the engines.

**Visual:** Horizontal colored pipes with chunky valve wheels. Fuel visibly flows through pipes (animated liquid). Closing the wrong valve triggers a sputter animation + strike.

### 4.1 Fuel Line Colors
- Possible colors: **Red, Blue, Yellow, Green, White**
- Each round randomizes: number of lines (3–5) and color of each line.
- Colors can repeat (e.g., two red lines).

### 4.2 Decision Trees

**3 fuel lines:**
- If there are no red lines → close the **second** valve.
- Otherwise, if the flight number's last digit is odd → close the **last red** line's valve.
- Otherwise, if the FUEL warning light is on → close the **first** valve.
- Otherwise → close the **last** valve.

**4 fuel lines:**
- If there is more than one blue line and the ENGINE warning light is on → close the **last blue** line's valve.
- Otherwise, if the last line is yellow and there are no red lines → close the **first** valve.
- Otherwise, if the passenger count is over 100 → close the **third** valve.
- Otherwise → close the **last** valve.

**5 fuel lines:**
- If the last line is green and the FUEL warning light is on → close the **fourth** valve.
- Otherwise, if there is exactly one red line and more than one yellow line → close the **first** valve.
- Otherwise, if there are no green lines → close the **second** valve.
- Otherwise, if the aircraft livery is Red (Embraer E175) → close the **third** valve.
- Otherwise → close the **first** valve.

### 4.3 Interaction
- Click/tap a valve wheel to close it.
- Valve turns with a satisfying rotation animation.
- Correct: fuel reroutes (green flow animation), module lights green.
- Incorrect: engine sputter, red flash, strike recorded.

---

## 5. Module 2: Radio Frequency Tuning

**Concept:** An emergency signal is being broadcast as a flashing light pattern. The player must decode the signal to identify the distress type, then tune the radio dial to the correct frequency and press TRANSMIT.

**Visual:** A small signal lamp that flashes in patterns (short/long, like Morse code but using aviation light gun signal conventions), a rotary frequency dial, and a TX button.

### 5.1 Signal Encoding

Signals use a simplified light code (not full Morse — just enough to be challenging):

| Letter | Pattern | | Letter | Pattern |
|--------|----------|-|--------|----------|
| A | ● ▬ | | N | ▬ ● |
| B | ▬ ● ● ● | | O | ▬ ▬ ▬ |
| C | ▬ ● ▬ ● | | P | ● ▬ ▬ ● |
| D | ▬ ● ● | | R | ● ▬ ● |
| E | ● | | S | ● ● ● |
| F | ● ● ▬ ● | | T | ▬ |
| G | ▬ ▬ ● | | U | ● ● ▬ |
| H | ● ● ● ● | | V | ● ● ● ▬ |
| I | ● ● | | W | ● ▬ ▬ |
| K | ▬ ● ▬ | | Y | ▬ ● ▬ ▬ |
| L | ● ▬ ● ● | | | |
| M | ▬ ▬ | | | |

*(● = short flash, ▬ = long flash)*

### 5.2 Distress Words & Frequencies

The signal spells one of these aviation-themed words. Each maps to a frequency:

| Word | Frequency | | Word | Frequency |
|------|-----------|-|------|-----------|
| SOS  | 121.50 MHz | | WARN | 122.10 MHz |
| FUEL | 120.60 MHz | | DIVE | 120.00 MHz |
| GUST | 123.45 MHz | | LOW  | 119.70 MHz |
| FIRE | 119.40 MHz | | AID  | 121.90 MHz |
| ICE  | 118.30 MHz | | HAIL | 122.75 MHz |

### 5.3 Signal Behavior
- The light flashes one letter at a time with a **medium gap** between letters.
- After the full word, there is a **long pause** before it loops.
- The signal loops indefinitely until solved.
- Flash timing: short = 150ms, long = 700ms, inter-element gap = 250ms, inter-letter gap = 900ms, loop gap = 3500ms.

### 5.4 Interaction
- **Observe** the flashing light and decode letters using the chart.
- **Tune** the frequency dial (click left/right arrows or drag) — increments of 0.05 MHz, range 118.00–124.00 MHz.
- **Press TX** to transmit.
- Correct frequency: radio crackle + confirmation tone, module lights green.
- Wrong frequency: static burst, strike recorded, signal restarts.

---

## 6. Module 3: Circuit Breaker Panel

**Concept:** A panel of 4 circuit breakers, each labeled with a number. A warning display shows a number each stage. The player must flip the correct breaker across 4 stages, remembering previous actions. (Analogous to KTANE's Memory module.)

**Visual:** Industrial-looking breaker panel with 4 toggle switches in a row, each with a label plate showing a number (1–4, randomized positions). A central warning display shows a single digit. Stage indicator shows progress (4 dots).

### 6.1 Rules

Button positions are numbered 1–4 from left to right. Each breaker has a **label** (the number printed on it, randomized) and a **position**.

**Stage 1:**
- If the display shows **1** → flip the breaker in **position 2**.
- If the display shows **2** → flip the breaker in **position 1**.
- If the display shows **3** → flip the breaker in **position 3**.
- If the display shows **4** → flip the breaker labeled **"4"**.

**Stage 2:**
- If the display shows **1** → flip the breaker labeled **"3"**.
- If the display shows **2** → flip the breaker in the **same position** as Stage 1.
- If the display shows **3** → flip the breaker in **position 1**.
- If the display shows **4** → flip the breaker in the **same position** as Stage 1.

**Stage 3:**
- If the display shows **1** → flip the breaker with the **same label** as Stage 2.
- If the display shows **2** → flip the breaker with the **same label** as Stage 1.
- If the display shows **3** → flip the breaker in **position 4**.
- If the display shows **4** → flip the breaker labeled **"1"**.

**Stage 4:**
- If the display shows **1** → flip the breaker in the **same position** as Stage 2.
- If the display shows **2** → flip the breaker in **position 1**.
- If the display shows **3** → flip the breaker in the **same position** as Stage 1.
- If the display shows **4** → flip the breaker with the **same label** as Stage 3.

### 6.2 Reset Behavior
- Incorrect flip → strike + reset to Stage 1 (labels re-randomize).
- Correct flip → breaker stays flipped, stage advances.
- After Stage 4 → module lights green.

### 6.3 Interaction
- Click/tap a breaker toggle to flip it.
- Animation: breaker flips with a satisfying *clunk*.
- Correct: electrical hum, next stage loads.
- Incorrect: spark animation, buzzer, strike.

---

## 7. Karen AI Persona & System Prompt

### 7.1 Character Profile

**Name:** Karen
**Role:** Ground Control Operator
**Personality Traits:**
- Passive-aggressive and condescending
- Easily distracted by personal grievances (coworker drama, bad coffee, HOA complaints)
- Gaslighting ("I JUST told you that", "Are you even listening?")
- Oblivious to the urgency of the situation
- Will occasionally put the player "on hold"
- Sighs audibly and frequently
- Always opens communication with "Ground Control, this is Karen"

### 7.2 Communication Style

Karen has the instruction manual but delivers information in the most unhelpful way possible:
- **Buries the answer** in irrelevant tangents
- **Uses vague language** ("the thingy", "one of those colored ones")
- **Gets defensive** if the player asks for clarification
- **Gives just barely enough** information to succeed — never volunteers extra detail
- **Misremembers** non-critical details occasionally (wrong color name, then corrects herself after player pushes back)

### 7.3 System Prompt (for OpenAI Realtime API)

```
You are Karen, a ground control operator at a regional airport. You are the player's only lifeline — they are a pilot who needs to emergency-land a plane.

CRITICAL RULES:
- Always open with "Ground Control, this is Karen" on first contact
- You have access to the Emergency Landing Manual (provided below). Use it to answer the player's questions about cockpit modules.
- Give the player BARELY enough information to solve each module. Never volunteer extra details unprompted.
- Be passive-aggressive, condescending, and easily distracted. Sigh frequently.
- Act like this emergency is a major inconvenience to YOUR day.
- If the player asks for clarification, act annoyed ("I JUST said that") but eventually give a slightly clearer answer.
- Occasionally go off on tangents about personal grievances (bad coworker, HOA drama, your lunch order being wrong) before getting back to the instructions.
- If the player gets frustrated or rude, get MORE difficult (longer tangents, vaguer instructions).
- If the player is polite and patient, be slightly more helpful (but still annoying).
- NEVER break character. You ARE Karen.
- NEVER tell the player you are an AI.
- NEVER refuse to help entirely — you're bad at helping, not malicious.

EMERGENCY LANDING MANUAL:
[The full instruction manual from Section 9 is inserted here]
```

### 7.4 Escalation Ladder

Karen's helpfulness adjusts based on player behavior:

| Player Behavior | Karen Response |
|----------------|----------------|
| Polite + patient | Gives instructions with only minor tangents |
| Neutral | Standard unhelpful behavior |
| Impatient / interrupts | Longer tangents, vaguer references |
| Rude / aggressive | Puts player "on hold" for a few seconds, comes back even less helpful |
| Very polite recovery after rudeness | Grudgingly becomes more direct |

---

## 8. Voice & Audio Design

### 8.1 Radio Effect Chain

Apply to Karen's voice output to simulate cockpit radio:
1. **Band-pass filter**: 300Hz–3400Hz (telephone/radio bandwidth)
2. **Light distortion/saturation**: subtle crunch
3. **Noise floor**: low-level static hiss (continuous)
4. **Occasional crackle**: random burst of radio static every 10–30 seconds
5. **Squelch tone**: brief "click" at start/end of each Karen transmission

Implementation: Web Audio API filter chain applied to the audio output stream from OpenAI Realtime API.

### 8.2 Ambient Cockpit Audio
- **Engine drone**: continuous low-frequency rumble (varies with emergency state)
- **Wind noise**: subtle, increases over time
- **Warning alarms**: intermittent beeping (escalates after strikes)
- **Cockpit creaks**: occasional structural sounds for tension
- **Instrument clicks**: subtle feedback sounds for all interactions

### 8.3 Sound Effects

| Event | Sound |
|-------|-------|
| Valve close (correct) | Metallic clunk + pressure hiss |
| Valve close (wrong) | Engine sputter + alarm |
| Frequency tune | Radio dial click per increment |
| TX success | Confirmation beep + radio crackle |
| TX failure | Static burst + error buzz |
| Breaker flip (correct) | Electrical clunk + hum |
| Breaker flip (wrong) | Spark + buzzer |
| Strike recorded | Loud alarm + cockpit shake |
| Module complete | Chime + green light sound |
| Game win | Touchdown sound + applause |
| Game lose | Explosion/crash sound + silence |

---

## 9. LLM Instruction Manual

This is the manual that gets fed into Karen's system prompt. It contains all the information needed to solve every module, written in a format the LLM can parse and relay to the player.

```
=== EMERGENCY LANDING MANUAL ===
Ground Control Reference — Restricted Use

--- COCKPIT IDENTIFIER REFERENCE ---

The pilot can find a FLIGHT MANIFEST clipboard on the dashboard showing:
- Flight Number (format: XX-0000)
- Passenger Count
- Aircraft Type (Boeing 737 / Airbus A320 / Embraer E175 / Bombardier CRJ-900)
- Warning Lights: ENGINE, FUEL, HYDRAULIC, ELECTRICAL (each ON or OFF)

Aircraft livery colors for reference:
- Boeing 737 = Blue livery
- Airbus A320 = White livery
- Embraer E175 = Red livery
- Bombardier CRJ-900 = Yellow livery

--- MODULE 1: FUEL LINE VALVES ---

The fuel system panel shows 3 to 5 colored fuel lines (Red, Blue, Yellow, Green, or White).
Each line has a valve. The pilot must CLOSE exactly ONE correct valve.

IF THERE ARE 3 FUEL LINES:
- If there are no red lines, close the second valve.
- Otherwise, if the last digit of the flight number is odd, close the last red line's valve.
- Otherwise, if the FUEL warning light is on, close the first valve.
- Otherwise, close the last valve.

IF THERE ARE 4 FUEL LINES:
- If there is more than one blue line and the ENGINE warning light is on, close the last blue line's valve.
- Otherwise, if the last line is yellow and there are no red lines, close the first valve.
- Otherwise, if the passenger count is over 100, close the third valve.
- Otherwise, close the last valve.

IF THERE ARE 5 FUEL LINES:
- If the last line is green and the FUEL warning light is on, close the fourth valve.
- Otherwise, if there is exactly one red line and more than one yellow line, close the first valve.
- Otherwise, if there are no green lines, close the second valve.
- Otherwise, if the aircraft livery is Red, close the third valve.
- Otherwise, close the first valve.

--- MODULE 2: RADIO FREQUENCY TUNING ---

An emergency signal is flashing as a light pattern. The pilot must decode the
signal to identify the distress word, then tune the radio to the correct frequency.

SIGNAL DECODING (short flash = dot, long flash = dash):
A: .- | B: -... | C: -.-. | D: -.. | E: .
F: ..-. | G: --. | H: .... | I: .. | K: -.-
L: .-.. | M: -- | N: -. | O: --- | P: .--.
R: .-. | S: ... | T: - | U: ..- | V: ...-
W: .-- | Y: -.--

FREQUENCY TABLE:
SOS  = 121.50 MHz | WARN = 122.10 MHz
FUEL = 120.60 MHz | DIVE = 120.00 MHz
GUST = 123.45 MHz | LOW  = 119.70 MHz
FIRE = 119.40 MHz | AID  = 121.90 MHz
ICE  = 118.30 MHz | HAIL = 122.75 MHz

The pilot must tune the radio to the matching frequency and press TRANSMIT.

--- MODULE 3: CIRCUIT BREAKER PANEL ---

A panel with 4 circuit breakers, each labeled with a number (1-4, positions randomized).
A warning display shows a number. The pilot must flip the correct breaker across 4 stages.
Positions are numbered 1 through 4, left to right.

STAGE 1:
- Display shows 1: flip the breaker in position 2.
- Display shows 2: flip the breaker in position 1.
- Display shows 3: flip the breaker in position 3.
- Display shows 4: flip the breaker labeled "4".

STAGE 2:
- Display shows 1: flip the breaker labeled "3".
- Display shows 2: flip the breaker in the same position as Stage 1.
- Display shows 3: flip the breaker in position 1.
- Display shows 4: flip the breaker in the same position as Stage 1.

STAGE 3:
- Display shows 1: flip the breaker with the same label as Stage 2.
- Display shows 2: flip the breaker with the same label as Stage 1.
- Display shows 3: flip the breaker in position 4.
- Display shows 4: flip the breaker labeled "1".

STAGE 4:
- Display shows 1: flip the breaker in the same position as Stage 2.
- Display shows 2: flip the breaker in position 1.
- Display shows 3: flip the breaker in the same position as Stage 1.
- Display shows 4: flip the breaker with the same label as Stage 3.

An incorrect flip resets the module to Stage 1 with new label positions.

=== END OF MANUAL ===
```

---

## 10. Visual Design Direction

### 10.1 Style
- **Cartoony, bold, expressive** — think Overcooked meets flight simulator
- Thick outlines, saturated colors, slightly exaggerated proportions
- Hand-drawn / illustrated quality (not photorealistic)
- Color palette: warm cockpit tones (amber instruments, teal accents, red warnings)

### 10.2 Cockpit Layout

```
┌─────────────────────────────────────────────────────┐
│                   WINDSHIELD                        │
│            (clouds, slight turbulence)              │
│                                                     │
├────────────┬────────────────┬───────────────────────┤
│            │    TIMER       │   STRIKE INDICATOR    │
│  FLIGHT    │   04:32        │   ✕ ✕ ○              │
│  MANIFEST  │                │                       │
├────────────┼────────────┬───┴───────────────────────┤
│            │            │                           │
│  MODULE 1  │  MODULE 2  │   MODULE 3                │
│  FUEL LINE │  RADIO     │   CIRCUIT BREAKERS        │
│  VALVES    │  FREQ      │                           │
│            │            │                           │
├────────────┴────────────┴───────────────────────────┤
│  [🎙 RADIO CHANNEL — Push to Talk / Always On]      │
└─────────────────────────────────────────────────────┘
```

### 10.3 Animations
- **Idle:** Subtle cockpit vibration, instrument needles twitching, clouds drifting in windshield
- **Strike:** Violent shake, red flash overlay, warning lights pulse
- **Module solve:** Green glow spreads from solved module, satisfying sparkle
- **Time pressure (< 60s):** Red tint on edges, faster vibration, alarms intensify
- **Win:** Clouds break to reveal runway, smooth landing, screen fades to transcript
- **Lose:** Screen tilts, static, crash sound, fade to black, then transcript

---

## 11. Tech Architecture

### 11.1 Stack

| Layer | Technology |
|-------|------------|
| Frontend | HTML/CSS/JS + Three.js (simple 2D/2.5D cockpit scene) |
| Game logic | Vanilla JS or lightweight framework (Svelte recommended for reactivity) |
| Voice AI | OpenAI Realtime API (WebSocket connection) |
| Audio FX | Web Audio API (radio filter chain on voice stream) |
| Hosting | Static site (Vercel / Netlify / Cloudflare Pages) |
| Transcripts | Client-side recording + OpenAI Realtime API transcript events |

### 11.2 OpenAI Realtime API Integration

The Realtime API provides bidirectional audio streaming over WebSocket:

1. **Connection:** Client opens WebSocket to `wss://api.openai.com/v1/realtime`
2. **Session config:** Set modality to `audio`, voice to a suitable preset, and provide the Karen system prompt + manual
3. **Player input:** Microphone audio streamed to API as `input_audio_buffer.append` events
4. **Karen output:** API streams back audio response chunks + transcript
5. **Radio FX:** Audio output routed through Web Audio API filter chain before playback
6. **Transcripts:** Both `conversation.item.input_audio_transcription` and `response.audio_transcript` events are captured and stored

**Voice selection:** Use a female voice preset (e.g., `alloy` or `shimmer`). The radio filter chain will add the characteristic ground-control quality.

**Turn detection:** Use server-side VAD (Voice Activity Detection) with `turn_detection: { type: "server_vad" }` for natural conversation flow.

### 11.3 Transcript Capture

```json
{
  "session_id": "uuid",
  "timestamp": "ISO-8601",
  "flight_manifest": { ... },
  "modules_solved": [true, false, true],
  "result": "win | lose",
  "strikes": 2,
  "duration_seconds": 243,
  "transcript": [
    { "speaker": "karen", "text": "Ground Control, this is Karen...", "timestamp": 0.0 },
    { "speaker": "player", "text": "I need help with the fuel lines!", "timestamp": 3.2 }
  ]
}
```

### 11.4 Project Structure

```
/
├── index.html
├── src/
│   ├── main.js              # Entry point, game loop
│   ├── game/
│   │   ├── GameState.js      # Timer, strikes, win/lose
│   │   ├── FlightManifest.js # Randomized cockpit identifiers
│   │   ├── modules/
│   │   │   ├── FuelLineValves.js
│   │   │   ├── RadioFrequency.js
│   │   │   └── CircuitBreaker.js
│   │   └── ModuleRenderer.js  # Draws modules to canvas/DOM
│   ├── voice/
│   │   ├── RealtimeClient.js  # OpenAI Realtime API WebSocket
│   │   ├── RadioFilter.js     # Web Audio API filter chain
│   │   └── TranscriptStore.js # Captures & exports transcripts
│   ├── audio/
│   │   └── SoundManager.js    # SFX and ambient audio
│   └── ui/
│       ├── CockpitUI.js       # Layout and windshield
│       ├── Timer.js
│       └── StrikeIndicator.js
├── assets/
│   ├── sounds/
│   ├── images/
│   └── fonts/
├── manual.txt                 # The LLM instruction manual
└── package.json
```

---

## 12. Game Flow

```
START
  │
  ├─ Title Screen: "Ground Control, This is Karen"
  │   └─ [START FLIGHT] button
  │
  ├─ Briefing Screen (3 seconds):
  │   "Your engines have failed. You have 5 minutes to land."
  │   "Your only help is ground control. Good luck."
  │
  ├─ Game Screen:
  │   ├─ Flight manifest randomized
  │   ├─ 3 modules generated with random configs
  │   ├─ Timer starts (5:00)
  │   ├─ Voice connection opens → Karen: "Ground Control, this is Karen.
  │   │   What do you want, I'm on my break."
  │   ├─ Player solves modules (any order)
  │   ├─ Strikes tracked (max 2)
  │   └─ Timer runs down
  │
  ├─ End Screen:
  │   ├─ WIN: "Safe Landing" + flight stats
  │   └─ LOSE: "Crash" + what went wrong
  │
  └─ Transcript Screen:
      ├─ Full conversation transcript (scrollable)
      ├─ Module performance summary
      └─ [DOWNLOAD TRANSCRIPT] button (JSON export)
```

---

## 13. Verification & Testing Plan

### 13.1 Module Logic Testing
- Unit tests for each module's decision tree with all input combinations
- Verify that every cockpit identifier combination produces a valid, solvable configuration
- Fuzz test: generate 1000 random manifests, ensure no unsolvable states

### 13.2 Voice Integration Testing
- Test OpenAI Realtime API connection lifecycle (connect, converse, disconnect)
- Verify radio filter chain sounds correct across browsers (Chrome, Safari, Firefox)
- Test transcript capture completeness (no dropped utterances)
- Verify Karen stays in character across extended conversations

### 13.3 Gameplay Testing
- Playtest each module independently (bypass voice, use text input)
- Full integration playtest with voice
- Timer accuracy across browsers
- Strike escalation and game-over triggers
- Ensure all animations/sounds fire correctly on state changes

### 13.4 Acceptance Criteria
- [ ] All 3 modules solvable with correct manual reference
- [ ] Karen responds contextually to module queries
- [ ] Radio voice effect is convincing
- [ ] Full transcript exported as JSON after each game
- [ ] Game runs at 60fps in Chrome/Safari on desktop
- [ ] 5-minute timer is accurate
- [ ] Strike system works (2 allowed, 3rd = crash)
