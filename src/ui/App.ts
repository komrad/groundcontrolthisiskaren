import { sandboxConfig, MAX_STRIKES, type GameEvent, type MissionConfig } from "../core/Game";
import { MODULES } from "../core/registry";
import { randomSeed } from "../core/rng";
import { loadAssets, type Assets } from "../render/assets";
import { sound, type LoopHandle } from "../audio/sfx";
import { LiveClient, type LinkState } from "../voice/LiveClient";
import { Transcript } from "../voice/Transcript";
import { Round } from "./Round";
import { MISSIONS, VOICES, loadSettings, saveSettings, type Settings } from "./missions";
import { renderMarkdown } from "./markdown";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Top-level flow: title → mission select → radio check → flight → report. */
export class App {
  assets!: Assets;
  round: Round | null = null;
  live: LiveClient | null = null;
  transcript: Transcript | null = null;
  settings: Settings = loadSettings();
  private music: LoopHandle | null = null;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;
  private pttDown = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly ui: HTMLElement) {}

  async boot() {
    if (location.pathname.replace(/\/$/, "") === "/manual") return this.manualPage();
    this.ui.innerHTML = `<div class="loading"><div class="spinner"></div>Loading the cockpit…</div>`;
    await Promise.all([document.fonts.load('700 40px "Barlow Condensed"'), document.fonts.load('40px "Share Tech Mono"'), document.fonts.load('40px "Bungee"')]).catch(() => {});
    this.assets = await loadAssets();
    const q = new URLSearchParams(location.search);
    const sandbox = q.get("sandbox");
    if (sandbox) return this.sandbox(sandbox, q.get("seed") ?? randomSeed());
    const quick = MISSIONS.find((m) => m.id === q.get("quick"));
    if (q.get("karen") === "0") this.settings.karen = false;
    if (quick) {
      // Dev shortcut: one click straight into a flight.
      this.ui.innerHTML = `<section class="screen connect-screen"><button class="btn btn-hot" id="quick">Start ${esc(quick.name)}</button></section>`;
      this.ui.querySelector("#quick")!.addEventListener("click", () => void this.fly({ ...quick, seed: q.get("seed") ?? randomSeed() }));
      return;
    }
    this.title();
  }

  // ---------------------------------------------------------------------------
  // Title & menus
  // ---------------------------------------------------------------------------

  private async ensureAudio() {
    await sound.init();
    sound.setMasterVolume(this.settings.volume);
  }

  private playMenuMusic() {
    if (!this.music) this.music = sound.loop("music_hold", 0.8, "music", 1.5);
  }

  private stopMenuMusic() {
    this.music?.stop(1);
    this.music = null;
  }

  title() {
    this.canvas.style.visibility = "hidden";
    this.ui.innerHTML = `
      <section class="screen title-screen">
        <div class="keyart" style="background-image:url(/assets/img/keyart.webp)"></div>
        <div class="title-shade"></div>
        <div class="title-block">
          <div class="title-kicker">An emergency landing with the worst ground controller alive</div>
          <h1 class="title">Ground Control,<br/><span>This Is Karen</span></h1>
          <div class="title-actions">
            <button class="btn btn-hot" data-act="fly">Fly</button>
            <button class="btn" data-act="manual">Read the manual</button>
          </div>
          <p class="title-hint">Headphones and a microphone recommended. Karen can hear you. Unfortunately.</p>
        </div>
      </section>`;
    this.ui.querySelector('[data-act="fly"]')!.addEventListener("click", async () => {
      await this.ensureAudio();
      sound.play("push_button");
      this.playMenuMusic();
      this.missionSelect();
    });
    this.ui.querySelector('[data-act="manual"]')!.addEventListener("click", () => window.open("/manual", "_blank"));
    // Any first click also starts the hold music.
    this.ui.querySelector(".title-screen")!.addEventListener(
      "pointerdown",
      async () => {
        await this.ensureAudio();
        this.playMenuMusic();
      },
      { once: true },
    );
  }

  missionSelect() {
    const s = this.settings;
    const custom = { modules: 4, needy: 1, time: 300, seed: "" };
    this.ui.innerHTML = `
      <section class="screen menu-screen">
        <div class="menu-bg" style="background-image:url(/assets/img/keyart.webp)"></div>
        <div class="menu">
          <header class="menu-head">
            <button class="btn btn-ghost" data-act="back">← Back</button>
            <h2>Choose your flight</h2>
          </header>
          <div class="missions">
            ${MISSIONS.map(
              (m) => `
              <button class="mission" data-id="${m.id}">
                <span class="mission-tag tag-${m.id}">${m.tag}</span>
                <span class="mission-name">${m.name}</span>
                <span class="mission-blurb">${m.blurb}</span>
                <span class="mission-stats"><b>${m.modules}</b> modules · <b>${m.needy}</b> needy · <b>${fmtTime(m.time)}</b></span>
              </button>`,
            ).join("")}
            <div class="mission custom">
              <span class="mission-tag">CUSTOM</span>
              <span class="mission-name">Free flight</span>
              <label>Modules <input type="range" min="1" max="11" value="${custom.modules}" data-c="modules"/><output>${custom.modules}</output></label>
              <label>Needy <input type="range" min="0" max="2" value="${custom.needy}" data-c="needy"/><output>${custom.needy}</output></label>
              <label>Minutes <input type="range" min="2" max="12" value="${custom.time / 60}" data-c="time"/><output>${custom.time / 60}</output></label>
              <label>Seed <input type="text" placeholder="random" maxlength="12" data-c="seed"/></label>
              <button class="btn btn-hot" data-act="custom">Take off</button>
            </div>
          </div>
          <div class="settings">
            <h3>Radio settings</h3>
            <label class="toggle"><input type="checkbox" data-s="karen" ${s.karen ? "checked" : ""}/> Connect to Karen (voice AI)</label>
            <label>Karen's voice
              <select data-s="voice">${VOICES.map((v) => `<option value="${v.id}" ${v.id === s.voice ? "selected" : ""}>${v.label}</option>`).join("")}</select>
            </label>
            <label>Attitude
              <select data-s="attitude">
                <option value="mild" ${s.attitude === "mild" ? "selected" : ""}>Mild — just sarcastic</option>
                <option value="classic" ${s.attitude === "classic" ? "selected" : ""}>Classic Karen</option>
                <option value="unhinged" ${s.attitude === "unhinged" ? "selected" : ""}>Unhinged — wants your manager</option>
              </select>
            </label>
            <label>Microphone
              <select data-s="micMode">
                <option value="open" ${s.micMode === "open" ? "selected" : ""}>Open mic (talk any time)</option>
                <option value="ptt" ${s.micMode === "ptt" ? "selected" : ""}>Push-to-talk (hold Space)</option>
              </select>
            </label>
            <label class="toggle"><input type="checkbox" data-s="captions" ${s.captions ? "checked" : ""}/> Radio captions</label>
            <label>Volume <input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-s="volume"/></label>
            <p class="settings-note">Without Karen you can fly with a human expert reading <a href="/manual" target="_blank">the manual</a>.</p>
          </div>
        </div>
      </section>`;
    const root = this.ui;
    root.querySelector('[data-act="back"]')!.addEventListener("click", () => this.title());
    root.querySelectorAll<HTMLButtonElement>(".mission[data-id]").forEach((b) =>
      b.addEventListener("click", () => {
        const m = MISSIONS.find((x) => x.id === b.dataset.id)!;
        sound.play("push_button");
        void this.fly({ ...m, seed: randomSeed() });
      }),
    );
    root.querySelectorAll<HTMLInputElement>("[data-c]").forEach((inp) =>
      inp.addEventListener("input", () => {
        const k = inp.dataset.c as keyof typeof custom;
        if (k === "seed") custom.seed = inp.value.trim().toUpperCase();
        else {
          const v = Number(inp.value);
          (custom as any)[k] = k === "time" ? v * 60 : v;
          (inp.nextElementSibling as HTMLOutputElement).value = String(v);
        }
        sound.play("knob_detent", { volume: 0.4 });
      }),
    );
    root.querySelector('[data-act="custom"]')!.addEventListener("click", () => {
      sound.play("push_button");
      void this.fly({
        id: "custom",
        name: "Free flight",
        blurb: "",
        modules: custom.modules,
        needy: custom.needy,
        time: custom.time,
        maxDifficulty: 3,
        seed: custom.seed || randomSeed(),
      });
    });
    root.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-s]").forEach((el) =>
      el.addEventListener("change", () => {
        const k = el.dataset.s as keyof Settings;
        const v = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el instanceof HTMLInputElement && el.type === "range" ? Number(el.value) : el.value;
        (this.settings as any)[k] = v;
        saveSettings(this.settings);
        if (k === "volume") sound.setMasterVolume(this.settings.volume);
        sound.play("toggle_switch", { volume: 0.5 });
      }),
    );
  }

  // ---------------------------------------------------------------------------
  // Flight
  // ---------------------------------------------------------------------------

  private async fly(config: MissionConfig) {
    await this.ensureAudio();
    this.stopMenuMusic();
    this.transcript = new Transcript();
    this.ui.innerHTML = `
      <section class="screen connect-screen">
        <div class="radio-box">
          <div class="radio-led"></div>
          <div class="radio-title">${esc(config.name)} · <span class="mono">${esc(config.seed)}</span></div>
          <div class="radio-status" id="rs">${this.settings.karen ? "Contacting ground control…" : "Preparing the aircraft…"}</div>
          <div class="radio-actions" id="ra"></div>
        </div>
      </section>`;
    const status = this.ui.querySelector("#rs")!;
    const actions = this.ui.querySelector("#ra")!;

    if (this.settings.karen) {
      sound.play("radio_connect", { volume: 0.8 });
      try {
        await this.connectKaren();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const micHint = /permission|notallowed|denied/i.test(msg) ? "<br/><small>Allow microphone access for this page so Karen can hear you.</small>" : "";
        status.innerHTML = `Karen is not answering.<br/><small>${esc(msg)}</small>${micHint}`;
        actions.innerHTML = `<button class="btn" data-act="retry">Try again</button><button class="btn btn-hot" data-act="solo">Fly without Karen</button><button class="btn btn-ghost" data-act="menu">Menu</button>`;
        actions.querySelector('[data-act="retry"]')!.addEventListener("click", () => void this.fly(config));
        actions.querySelector('[data-act="solo"]')!.addEventListener("click", () => this.startRound(config));
        actions.querySelector('[data-act="menu"]')!.addEventListener("click", () => this.missionSelect());
        return;
      }
    }
    this.startRound(config);
  }

  private async connectKaren() {
    const t = this.transcript!;
    this.live = new LiveClient({
      onPilotText: (d) => {
        t.add("pilot", d);
        this.caption("pilot", t);
      },
      onKarenText: (d) => {
        t.add("karen", d);
        this.caption("karen", t);
      },
      onDeskText: (d) => t.add("desk", d, 4000),
      onDelegating: (busy) => {
        this.ui.querySelector(".desk")?.classList.toggle("on", busy);
        if (busy) this.round?.cockpit.glare.setMood("eyeroll", 2.5);
      },
      onState: (s: LinkState, detail?: string) => {
        this.round?.cockpit.glare.setLink(s === "online" ? "online" : s === "connecting" ? "connecting" : "offline");
        const el = this.ui.querySelector(".link-state");
        if (el) el.textContent = s === "online" ? "LINKED" : s.toUpperCase();
        if (s === "error") console.warn("[live]", detail);
      },
    });
    const silentMic = new URLSearchParams(location.search).has("nomic");
    await this.live.connect({ voice: this.settings.voice, difficulty: this.settings.attitude, audioCtx: sound.ctx!, silentMic });
  }

  private startRound(config: MissionConfig) {
    this.canvas.style.visibility = "visible";
    this.round?.dispose();
    const round = (this.round = new Round(this.canvas, config, this.assets));
    const live = this.live;
    const cockpit = round.cockpit;
    cockpit.glare.setLink(live?.state === "online" ? "online" : "offline");
    this.hud(config);

    round.onFrame = (dt) => {
      if (live) {
        live.update(dt);
        cockpit.glare.setVoiceLevel(live.radio?.level ?? 0);
        const meter = this.ui.querySelector<HTMLElement>(".mic-meter i");
        if (meter) meter.style.width = `${Math.round(live.micLevel * 100)}%`;
      }
      const clock = this.ui.querySelector(".hud-clock");
      if (clock) clock.textContent = round.game.timerText();
    };
    cockpit.onFocusChange = (name) => {
      const el = this.ui.querySelector(".focus-label")!;
      el.textContent = name ?? "";
      el.classList.toggle("on", !!name);
      sound.play("whoosh_soft", { volume: 0.25 });
      this.updateNav();
    };
    cockpit.onSilence = () => {
      sound.play("push_button");
      this.silence();
    };
    round.on((e) => this.onGameEvent(e));

    // Keyboard
    this.keyHandler = (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space" && this.settings.micMode === "ptt") {
        e.preventDefault();
        if (!this.pttDown) {
          this.pttDown = true;
          live?.setMicOpen(true);
          sound.play("radio_squelch_on", { volume: 0.3 });
          this.ui.querySelector(".ptt")?.classList.add("on");
        }
        return;
      }
      if (e.key === "Escape") cockpit.back();
      if (e.key === "w" || e.key === "ArrowUp") cockpit.cycleView(1);
      if (e.key === "s" || e.key === "ArrowDown") cockpit.cycleView(-1);
      if (e.key === "m") this.silence();
      this.updateNav();
    };
    this.keyUpHandler = (e) => {
      if (e.code === "Space" && this.settings.micMode === "ptt") {
        this.pttDown = false;
        live?.setMicOpen(false);
        sound.play("radio_squelch_off", { volume: 0.3 });
        this.ui.querySelector(".ptt")?.classList.remove("on");
      }
    };
    window.addEventListener("keydown", this.keyHandler);
    window.addEventListener("keyup", this.keyUpHandler);
    live?.setMicOpen(this.settings.micMode === "open");

    round.start();
    this.transcript?.event(`Round started: ${config.name} (seed ${config.seed}). Tail ${round.game.flight.tailNumber}. ${round.game.regularModules.length} modules, ${round.game.timerText()} on the clock.`);
    if (live?.state === "online") {
      live.instruct(
        `Greet the caller now in English. Say exactly "Ground Control, this is Karen." and then ask, annoyed, what they want this time. Begin speaking immediately, then pause and listen.`,
      );
      live.think(
        `The pilot has ${round.game.regularModules.length} broken cockpit modules to fix in ${round.game.timerText()}. You do not know the tail number, lights or modules; the pilot must describe them.`,
      );
    }
  }

  private updateNav() {
    const c = this.round?.cockpit;
    if (!c) return;
    this.ui.querySelectorAll<HTMLButtonElement>(".nav [data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === c.view && !c.focus));
    this.ui.querySelector(".nav-back")?.classList.toggle("on", !!c.focus);
  }

  private silence() {
    this.round?.silenceWarning();
  }

  private hud(config: MissionConfig) {
    const ptt = this.settings.micMode === "ptt";
    this.ui.innerHTML = `
      <div class="hud">
        <div class="hud-top">
          <div class="hud-mission"><b>${esc(config.name)}</b><span class="mono">${esc(config.seed)}</span></div>
          <div class="focus-label"></div>
          <div class="hud-clock mono">--:--</div>
        </div>
        <nav class="nav">
          <button data-view="overhead" title="Look up (W / ↑ / scroll)">▲ Overhead</button>
          <button data-view="main" title="Main panel">● Main panel</button>
          <button data-view="pedestal" title="Look down (S / ↓ / scroll)">▼ Pedestal</button>
          <button class="nav-back" title="Back (Esc / right-click)">✕ Zoom out</button>
        </nav>
        <div class="captions ${this.settings.captions ? "" : "hidden"}">
          <div class="cap cap-karen"><b>KAREN</b><span></span></div>
          <div class="cap cap-pilot"><b>YOU</b><span></span></div>
        </div>
        <div class="help on">
          <b>Click</b> a module to zoom in · <b>Right-click / Esc</b> to zoom out · <b>W / S</b> or scroll to look up and down<br/>
          Tell Karen what you see. The tail number, lights, engines and ports are on the glareshield and the pedestal.
        </div>
        <div class="radio-panel">
          <div class="link"><span class="dot"></span><span class="link-state">${this.live?.state === "online" ? "LINKED" : "NO KAREN"}</span></div>
          <div class="mic">${ptt ? `<span class="ptt">HOLD SPACE TO TALK</span>` : `<span class="ptt on">OPEN MIC</span>`}<div class="mic-meter"><i></i></div></div>
          <div class="desk">Karen is looking it up…</div>
        </div>
      </div>`;
    const c = this.round!.cockpit;
    this.ui.querySelectorAll<HTMLButtonElement>(".nav [data-view]").forEach((b) =>
      b.addEventListener("click", () => {
        c.setView(b.dataset.view as any);
        this.updateNav();
      }),
    );
    this.ui.querySelector(".nav-back")!.addEventListener("click", () => c.back());
    this.updateNav();
    setTimeout(() => this.ui.querySelector(".help")?.classList.remove("on"), 12000);
  }

  private capTimers: Record<string, number> = {};
  private caption(who: "pilot" | "karen", t: Transcript) {
    const last = [...t.turns].reverse().find((x) => x.speaker === who);
    const el = this.ui.querySelector<HTMLElement>(`.cap-${who}`);
    if (!el || !last) return;
    el.querySelector("span")!.textContent = last.text.trim().slice(-220);
    el.classList.add("on");
    clearTimeout(this.capTimers[who]);
    this.capTimers[who] = window.setTimeout(() => el.classList.remove("on"), 6000);
  }

  private onGameEvent(e: GameEvent) {
    const live = this.live?.state === "online" ? this.live : null;
    const glare = this.round?.cockpit.glare;
    switch (e.type) {
      case "strike":
        this.transcript?.event(`STRIKE ${e.strikes}/${MAX_STRIKES} on ${e.module.meta.name}: ${e.reason}`);
        glare?.setMood(e.strikes >= 2 ? "yell" : "smug", 4);
        if (e.strikes < MAX_STRIKES)
          live?.instruct(
            `Over the radio you just heard the pilot's master caution alarm: they made a mistake on the ${e.module.meta.name} module (${e.strikes} of ${MAX_STRIKES - 1} allowed mistakes used). React in one short, snide sentence, then keep helping.`,
          );
        break;
      case "solve":
        this.transcript?.event(`Solved ${e.module.meta.name} (${e.solved}/${e.total})`);
        glare?.setMood("smug", 3);
        live?.think(`The pilot fixed the ${e.module.meta.name} module. ${e.solved} of ${e.total} modules fixed.`);
        break;
      case "minute":
        if (e.secondsLeft < 61) live?.think(`Less than a minute until the aircraft hits the ground. You still don't really care.`);
        break;
      case "needy":
        if (e.active) this.transcript?.event(`${e.module.meta.name} needs attention`);
        break;
      case "end":
        this.transcript?.event(e.reason);
        void this.endRound(e.won, e.reason);
        break;
    }
  }

  private async endRound(won: boolean, reason: string) {
    const round = this.round!;
    const game = round.game;
    if (won) {
      sound.play("gpws_minimums", { volume: 0.9 });
      round.cockpit.turbulence = 0.05;
      const sky = round.cockpit.sky;
      const t0 = performance.now();
      const fade = () => {
        const k = Math.min(1, (performance.now() - t0) / 3500);
        sky.approach = k;
        if (k < 1) requestAnimationFrame(fade);
      };
      fade();
      round.cockpit.setView("main");
      setTimeout(() => sound.play("touchdown"), 2500);
      setTimeout(() => sound.play("applause", { volume: 0.8 }), 4200);
    } else {
      sound.play("gpws_pull_up", { volume: 1 });
      round.cockpit.bump(1.5);
      setTimeout(() => sound.play("crash"), 900);
      const t0 = performance.now();
      const fade = () => {
        const k = Math.min(1, (performance.now() - t0) / 1600);
        round.cockpit.fade = k;
        round.cockpit.bump(1);
        if (k < 1) requestAnimationFrame(fade);
      };
      setTimeout(fade, 900);
    }
    const live = this.live;
    if (live?.state === "online") {
      live.instruct(
        won
          ? `The pilot just landed safely. Say one short, grudging, backhanded line about it and mention your break.`
          : `The radio just went dead with a horrible crunch. Say one short, oblivious line as if nothing happened, like asking if they're still there because you're about to go on break.`,
      );
      setTimeout(() => void live.close(), 9000);
    }
    window.removeEventListener("keydown", this.keyHandler!);
    window.removeEventListener("keyup", this.keyUpHandler!);

    const header = [
      `GROUND CONTROL, THIS IS KAREN — flight transcript`,
      `Mission: ${game.config.name} · seed ${game.config.seed} · tail ${game.flight.tailNumber}`,
      `Result: ${won ? "LANDED" : "CRASHED"} — ${reason}`,
      `Time used: ${fmtTime(Math.round(game.elapsed))} · strikes: ${game.strikes} · modules fixed: ${game.regularModules.filter((m) => m.solved).length}/${game.regularModules.length}`,
      `Karen: voice ${this.settings.voice}, attitude ${this.settings.attitude}, session ${live?.sessionId || "none"}`,
    ].join("\n");

    await new Promise((r) => setTimeout(r, won ? 6500 : 3200));
    // Give Karen's last line a moment to arrive in the transcript.
    const t = this.transcript!;
    const text = t.toText(header);
    const payload = {
      seed: game.config.seed,
      mission: game.config,
      won,
      reason,
      flight: game.flight,
      strikes: game.strikes,
      elapsedSeconds: game.elapsed,
      modules: game.modules.map((m) => ({ id: m.meta.id, name: m.meta.name, kind: m.meta.kind, solved: m.solved })),
      settings: this.settings,
      sessionId: live?.sessionId ?? null,
      gameLog: game.log,
      turns: t.turns,
      text,
    };
    let savedAs = "";
    try {
      const r = await fetch("/api/transcript", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (r.ok) savedAs = (await r.json()).saved;
    } catch {
      /* offline */
    }
    this.report(won, reason, payload, savedAs);
  }

  private report(won: boolean, reason: string, payload: any, savedAs: string) {
    const game = this.round!.game;
    const t = this.transcript!;
    this.canvas.style.visibility = "hidden";
    this.round?.dispose();
    this.round = null;
    this.live = null;
    this.playMenuMusic();
    const rows = t.turns
      .filter((x) => x.text.trim() && x.speaker !== "desk")
      .map((x) => `<div class="tr tr-${x.speaker}"><span class="tr-t mono">${fmtTime(Math.floor(x.startMs / 1000))}</span><b>${x.speaker === "game" ? "✈" : x.speaker === "karen" ? "KAREN" : "YOU"}</b><span>${esc(x.text.trim())}</span></div>`)
      .join("");
    this.ui.innerHTML = `
      <section class="screen report-screen ${won ? "won" : "lost"}">
        <div class="report-art" style="background-image:url(/assets/img/${won ? "ending_landed" : "ending_crash"}.webp)"></div>
        <div class="report">
          <div class="report-head">
            <div class="stamp">${won ? "LANDED" : "CRASHED"}</div>
            <p class="reason">${esc(reason)}</p>
            <div class="stats">
              <div><b>${fmtTime(Math.round(game.elapsed))}</b><span>flight time</span></div>
              <div><b>${game.strikes}</b><span>strikes</span></div>
              <div><b>${game.regularModules.filter((m) => m.solved).length}/${game.regularModules.length}</b><span>modules fixed</span></div>
              <div><b>${t.turns.filter((x) => x.speaker === "pilot").length}</b><span>radio calls</span></div>
            </div>
            <div class="report-actions">
              <button class="btn btn-hot" data-act="again">Fly again</button>
              <button class="btn" data-act="same">Same seed</button>
              <button class="btn" data-act="txt">Download transcript</button>
              <button class="btn" data-act="json">JSON</button>
              <button class="btn btn-ghost" data-act="menu">Menu</button>
            </div>
            ${savedAs ? `<p class="saved">Saved to <span class="mono">${esc(savedAs)}</span></p>` : ""}
          </div>
          <h3>Radio transcript</h3>
          <div class="transcript">${rows || `<p class="muted">No radio traffic recorded.</p>`}</div>
        </div>
      </section>`;
    const cfg = game.config;
    const q = (a: string) => this.ui.querySelector(`[data-act="${a}"]`)!;
    q("again").addEventListener("click", () => void this.fly({ ...cfg, seed: randomSeed() }));
    q("same").addEventListener("click", () => void this.fly({ ...cfg }));
    q("menu").addEventListener("click", () => this.missionSelect());
    q("txt").addEventListener("click", () => download(`karen-${cfg.seed}.txt`, payload.text, "text/plain"));
    q("json").addEventListener("click", () => download(`karen-${cfg.seed}.json`, JSON.stringify(payload, null, 2), "application/json"));
  }

  // ---------------------------------------------------------------------------
  // Manual page (for human experts and for reading along)
  // ---------------------------------------------------------------------------

  private async manualPage() {
    document.body.classList.add("manual-body");
    this.canvas.remove();
    const md = await fetch("/api/manual").then((r) => r.text());
    this.ui.innerHTML = `<article class="manual">${renderMarkdown(md)}</article>`;
    document.title = "Emergency Procedures Manual — Ground Control, This Is Karen";
  }

  // ---------------------------------------------------------------------------
  // Sandbox (dev): one module, zoomed in, solution shown
  // ---------------------------------------------------------------------------

  private sandbox(id: string, seed: string) {
    this.ui.innerHTML = `
      <div class="sandbox-bar">
        <select id="sb-mod">${MODULES.map((m) => `<option ${m.meta.id === id ? "selected" : ""} value="${m.meta.id}">${m.meta.name}</option>`).join("")}</select>
        <input id="sb-seed" value="${esc(seed)}" size="8" />
        <button id="sb-go">Load</button>
        <button id="sb-rand">Random seed</button>
        <span id="sb-status"></span>
      </div>
      <pre id="sb-solution" class="sandbox-solution"></pre>
      <div id="sb-click" class="sandbox-click">Click to start (enables audio)</div>`;
    const go = (seedv: string) => {
      const mod = (this.ui.querySelector("#sb-mod") as HTMLSelectElement).value;
      location.search = `?sandbox=${mod}&seed=${encodeURIComponent(seedv)}`;
    };
    this.ui.querySelector("#sb-go")!.addEventListener("click", () => go((this.ui.querySelector("#sb-seed") as HTMLInputElement).value));
    this.ui.querySelector("#sb-rand")!.addEventListener("click", () => go(randomSeed()));
    const cfg: MissionConfig = sandboxConfig(id, seed);
    const round = (this.round = new Round(this.canvas, cfg, this.assets, { debug: true }));
    const status = this.ui.querySelector("#sb-status")!;
    const sol = this.ui.querySelector("#sb-solution")!;
    const flight = round.game.flight;
    round.onFrame = () => {
      const g = round.game;
      const m = g.modules[0];
      status.textContent = `${g.timerText()} · strikes ${g.strikes} · ${m?.solved ? "SOLVED" : m?.needyActive ? `NEEDY ACTIVE ${Math.ceil(m.needyTimeLeft)}s` : "unsolved"}`;
      const text = `Tail ${flight.tailNumber} · engines ${flight.engines} · ann ${flight.annunciators.map((a) => a.label + (a.lit ? "*" : "")).join(" ")} · ports ${flight.portPlates.map((p) => "[" + p.join(",") + "]").join(" ")} · pax ${flight.passengers}\n${m?.debugSolution() ?? "(module not found)"}`;
      if (sol.textContent !== text) sol.textContent = text;
    };
    round.on((e) => {
      if (e.type === "strike") console.log("STRIKE", e.reason);
      if (e.type === "solve") console.log("SOLVED", e.module.meta.id);
    });
    round.start();
    round.cockpit.focusModuleIndex(0);
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") round.cockpit.back();
      if (e.key === "w" || e.key === "ArrowUp") round.cockpit.cycleView(1);
      if (e.key === "s" || e.key === "ArrowDown") round.cockpit.cycleView(-1);
      if (e.key === "f") round.cockpit.focusModuleIndex(0);
      if (e.key === "p") round.game.modules[0]?.debugSolve?.();
    });
    const click = this.ui.querySelector("#sb-click") as HTMLElement;
    click.addEventListener("click", async () => {
      click.remove();
      await sound.init();
    });
  }
}

function fmtTime(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function download(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
