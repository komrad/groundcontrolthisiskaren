/**
 * CockpitUI — Main cockpit layout and windshield.
 *
 * Creates the overall cockpit DOM structure matching the GDD layout:
 *   - Windshield at top (clouds, slight turbulence CSS animation)
 *   - Timer and strike indicator row
 *   - Flight manifest panel (left side)
 *   - 3 module panels in a row
 *   - Radio channel bar at bottom
 *
 * All DOM-based (no canvas) with CSS for styling.
 */

const STYLES = `
  /* ===================== KEYFRAMES ===================== */

  @keyframes cockpit-vibrate {
    0%, 100% { transform: translate(0, 0); }
    25%      { transform: translate(0.5px, -0.5px); }
    50%      { transform: translate(-0.5px, 0.5px); }
    75%      { transform: translate(0.5px, 0.5px); }
  }

  @keyframes cloud-drift {
    0%   { background-position: 0 50%; }
    100% { background-position: 2000px 50%; }
  }

  @keyframes cloud-drift-slow {
    0%   { background-position: 500px 30%; }
    100% { background-position: 2500px 30%; }
  }

  @keyframes turbulence {
    0%, 100% { transform: translateY(0); }
    20%      { transform: translateY(-2px); }
    40%      { transform: translateY(1px); }
    60%      { transform: translateY(-1px); }
    80%      { transform: translateY(2px); }
  }

  @keyframes urgent-tint {
    0%, 100% { box-shadow: inset 0 0 60px rgba(220, 38, 38, 0); }
    50%      { box-shadow: inset 0 0 60px rgba(220, 38, 38, 0.25); }
  }

  @keyframes windshield-sun-shift {
    0%, 100% { opacity: 0.15; }
    50%      { opacity: 0.25; }
  }

  /* ===================== BASE ===================== */

  .cockpit-root {
    position: relative;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
    background: #1a1a2e;
    border: 4px solid #2d2d4a;
    border-radius: 18px;
    overflow: hidden;
    box-shadow: 0 8px 40px rgba(0,0,0,0.6);
    animation: cockpit-vibrate 0.12s infinite linear;
    display: flex;
    flex-direction: column;
    user-select: none;
  }

  .cockpit-root.urgent {
    animation: cockpit-vibrate 0.06s infinite linear, urgent-tint 1.2s infinite ease-in-out;
  }

  /* ===================== WINDSHIELD ===================== */

  .cockpit-windshield {
    position: relative;
    height: 160px;
    background: linear-gradient(180deg, #5baadf 0%, #8fd4f5 55%, #c9ecff 100%);
    border-bottom: 4px solid #3a3a5c;
    overflow: hidden;
    animation: turbulence 2.5s infinite ease-in-out;
  }

  .cockpit-windshield-clouds {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 120px 50px at 200px 60px, rgba(255,255,255,0.85), transparent 70%),
      radial-gradient(ellipse 180px 60px at 600px 40px, rgba(255,255,255,0.7), transparent 70%),
      radial-gradient(ellipse 100px 40px at 900px 90px, rgba(255,255,255,0.75), transparent 70%),
      radial-gradient(ellipse 140px 45px at 400px 110px, rgba(255,255,255,0.6), transparent 70%);
    background-size: 2000px 160px;
    animation: cloud-drift 30s linear infinite;
  }

  .cockpit-windshield-clouds-back {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 200px 70px at 100px 50px, rgba(255,255,255,0.35), transparent 70%),
      radial-gradient(ellipse 250px 80px at 700px 70px, rgba(255,255,255,0.3), transparent 70%),
      radial-gradient(ellipse 160px 55px at 1100px 40px, rgba(255,255,255,0.25), transparent 70%);
    background-size: 2000px 160px;
    animation: cloud-drift-slow 50s linear infinite;
    opacity: 0.7;
  }

  .cockpit-windshield-frame {
    position: absolute;
    inset: 0;
    border: 8px solid #3a3a5c;
    border-radius: 0;
    box-shadow: inset 0 0 30px rgba(0,0,0,0.2);
    pointer-events: none;
  }

  .cockpit-windshield-frame::before,
  .cockpit-windshield-frame::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    width: 4px;
    background: #3a3a5c;
  }
  .cockpit-windshield-frame::before { left: 33%; }
  .cockpit-windshield-frame::after  { left: 66%; }

  .cockpit-windshield-sun {
    position: absolute;
    top: -30px;
    right: 80px;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255,240,180,0.9), rgba(255,200,80,0.3) 60%, transparent 70%);
    animation: windshield-sun-shift 8s ease-in-out infinite;
    pointer-events: none;
  }

  /* ===================== TOP BAR (timer + strikes) ===================== */

  .cockpit-top-bar {
    display: flex;
    align-items: stretch;
    background: linear-gradient(180deg, #23233a, #1a1a2e);
    border-bottom: 3px solid #3a3a5c;
    min-height: 70px;
  }

  .cockpit-manifest-header {
    flex: 0 0 220px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #1e1e32;
    border-right: 3px solid #3a3a5c;
    padding: 8px;
  }

  .cockpit-manifest-header-label {
    color: #e2c17a;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 2px;
  }

  .cockpit-timer-area {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px 16px;
  }

  .cockpit-strike-area {
    flex: 0 0 200px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px 16px;
    border-left: 3px solid #3a3a5c;
  }

  /* ===================== MAIN AREA (manifest + modules) ===================== */

  .cockpit-main {
    display: flex;
    flex: 1;
    min-height: 340px;
  }

  .cockpit-manifest-panel {
    flex: 0 0 220px;
    background: linear-gradient(180deg, #1e1e32, #191930);
    border-right: 3px solid #3a3a5c;
    padding: 12px;
    overflow-y: auto;
  }

  .cockpit-manifest-title {
    color: #e2c17a;
    font-size: 13px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    margin-bottom: 10px;
    padding-bottom: 6px;
    border-bottom: 2px solid #3a3a5c;
    text-align: center;
  }

  .cockpit-manifest-row {
    margin-bottom: 8px;
  }

  .cockpit-manifest-label {
    color: #7a8ba8;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 2px;
  }

  .cockpit-manifest-value {
    color: #d4f0ff;
    font-size: 14px;
    font-weight: 600;
    font-family: 'Courier New', monospace;
  }

  .cockpit-manifest-lights {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 4px;
  }

  .cockpit-manifest-light {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .cockpit-manifest-light-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.2);
  }

  .cockpit-manifest-light-dot.on {
    box-shadow: 0 0 6px currentColor;
  }

  .cockpit-manifest-light-dot.off {
    opacity: 0.25;
  }

  /* ===================== MODULES ROW ===================== */

  .cockpit-modules-row {
    flex: 1;
    display: flex;
    gap: 0;
  }

  .cockpit-module-container {
    flex: 1;
    display: flex;
    flex-direction: column;
    border-right: 3px solid #3a3a5c;
    background: linear-gradient(180deg, #1c1c34, #16162c);
    position: relative;
    overflow: hidden;
  }

  .cockpit-module-container:last-child {
    border-right: none;
  }

  .cockpit-module-header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    background: #23233a;
    border-bottom: 2px solid #3a3a5c;
  }

  .cockpit-module-indicator {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #333;
    border: 2px solid #555;
    transition: background 0.3s, box-shadow 0.3s;
  }

  .cockpit-module-indicator.solved {
    background: #22c55e;
    border-color: #16a34a;
    box-shadow: 0 0 10px rgba(34,197,94,0.6);
  }

  .cockpit-module-label {
    color: #a0b4cc;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 1.5px;
  }

  .cockpit-module-body {
    flex: 1;
    padding: 10px;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  /* ===================== RADIO BAR ===================== */

  .cockpit-radio-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 10px 16px;
    background: linear-gradient(180deg, #1e1e34, #14142a);
    border-top: 3px solid #3a3a5c;
    min-height: 50px;
  }

  .cockpit-radio-icon {
    font-size: 22px;
    color: #e2c17a;
  }

  .cockpit-radio-label {
    color: #a0b4cc;
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 1.5px;
  }

  .cockpit-radio-status {
    color: #60d394;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 10px;
    border: 2px solid #60d394;
    border-radius: 12px;
  }

  .cockpit-radio-status.inactive {
    color: #666;
    border-color: #444;
  }

  /* ===================== MODULE SOLVE GLOW ===================== */

  @keyframes module-solve-glow {
    0%   { box-shadow: inset 0 0 0 rgba(34,197,94,0); }
    50%  { box-shadow: inset 0 0 40px rgba(34,197,94,0.25); }
    100% { box-shadow: inset 0 0 15px rgba(34,197,94,0.1); }
  }

  .cockpit-module-container.solved {
    animation: module-solve-glow 0.8s ease-out forwards;
  }
`;

const WARNING_LIGHT_DISPLAY_COLORS = {
  ENGINE: '#f59e0b',
  FUEL: '#ef4444',
  HYDRAULIC: '#eab308',
  ELECTRICAL: '#3b82f6',
};

export default class CockpitUI {
  constructor() {
    this._root = null;
    this._windshield = null;
    this._timerArea = null;
    this._strikeArea = null;
    this._manifestPanel = null;
    this._moduleContainers = [];
    this._radioBar = null;
    this._styleEl = null;
  }

  /**
   * Build the full cockpit DOM and append it to the given container.
   * @param {HTMLElement} container - Parent element to mount the cockpit into.
   */
  create(container) {
    // Inject styles
    this._styleEl = document.createElement('style');
    this._styleEl.textContent = STYLES;
    document.head.appendChild(this._styleEl);

    // Root
    this._root = this._el('div', 'cockpit-root');

    // Windshield
    this._windshield = this._createWindshield();
    this._root.appendChild(this._windshield);

    // Top bar (timer + strikes)
    const topBar = this._createTopBar();
    this._root.appendChild(topBar);

    // Main area (manifest + modules)
    const main = this._createMain();
    this._root.appendChild(main);

    // Radio bar
    this._radioBar = this._createRadioBar();
    this._root.appendChild(this._radioBar);

    container.appendChild(this._root);
  }

  /**
   * Returns the three module body containers in order: [fuel, radio, circuit].
   * @returns {HTMLElement[]}
   */
  getModuleContainers() {
    return this._moduleContainers.map((mc) => mc.body);
  }

  /**
   * Update windshield appearance based on game state.
   * @param {{ urgent: boolean, solved: number, turbulence: number }} state
   *   - urgent: true if < 60 seconds remaining
   *   - solved: number of modules solved (0-3)
   *   - turbulence: 0-1 intensity multiplier
   */
  updateWindshield(state) {
    if (state.urgent) {
      this._root.classList.add('urgent');
    } else {
      this._root.classList.remove('urgent');
    }

    // Increase turbulence intensity
    if (state.turbulence !== undefined) {
      const duration = Math.max(0.5, 2.5 - state.turbulence * 2);
      this._windshield.style.animationDuration = `${duration}s`;
    }

    // Brighten sky when modules are solved (calm approach)
    if (state.solved !== undefined && state.solved > 0) {
      const brightness = 1 + state.solved * 0.08;
      this._windshield.style.filter = `brightness(${brightness})`;
    }
  }

  /**
   * Populate the flight manifest panel with manifest data.
   * @param {import('../game/FlightManifest.js').default} manifest
   */
  setManifest(manifest) {
    if (!this._manifestPanel) return;
    this._manifestPanel.innerHTML = '';

    const title = this._el('div', 'cockpit-manifest-title');
    title.textContent = 'Flight Manifest';
    this._manifestPanel.appendChild(title);

    // Flight number
    this._addManifestRow('Flight No.', manifest.flightNumber);
    // Passengers
    this._addManifestRow('Passengers', String(manifest.passengerCount));
    // Aircraft
    this._addManifestRow('Aircraft', manifest.aircraftType);
    // Livery
    this._addManifestRow('Livery', manifest.liveryColor);
    // Route
    this._addManifestRow('Route', manifest.routeString);
    // Warning lights
    this._addWarningLights(manifest);
  }

  /**
   * Mark a module as solved (green indicator + glow).
   * @param {number} index - Module index (0, 1, or 2)
   */
  setModuleSolved(index) {
    const mc = this._moduleContainers[index];
    if (!mc) return;
    mc.indicator.classList.add('solved');
    mc.wrapper.classList.add('solved');
  }

  /**
   * Set radio bar status text.
   * @param {string} text
   * @param {boolean} active
   */
  setRadioStatus(text, active = true) {
    if (this._radioStatus) {
      this._radioStatus.textContent = text;
      this._radioStatus.classList.toggle('inactive', !active);
    }
  }

  // ─────────────── Private helpers ───────────────

  _el(tag, className) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  _createWindshield() {
    const ws = this._el('div', 'cockpit-windshield');
    const cloudsBack = this._el('div', 'cockpit-windshield-clouds-back');
    const clouds = this._el('div', 'cockpit-windshield-clouds');
    const frame = this._el('div', 'cockpit-windshield-frame');
    const sun = this._el('div', 'cockpit-windshield-sun');
    ws.appendChild(cloudsBack);
    ws.appendChild(clouds);
    ws.appendChild(sun);
    ws.appendChild(frame);
    return ws;
  }

  _createTopBar() {
    const bar = this._el('div', 'cockpit-top-bar');

    // Manifest header label
    const mh = this._el('div', 'cockpit-manifest-header');
    const mhLabel = this._el('div', 'cockpit-manifest-header-label');
    mhLabel.textContent = 'Manifest';
    mh.appendChild(mhLabel);
    bar.appendChild(mh);

    // Timer
    this._timerArea = this._el('div', 'cockpit-timer-area');
    bar.appendChild(this._timerArea);

    // Strike
    this._strikeArea = this._el('div', 'cockpit-strike-area');
    bar.appendChild(this._strikeArea);

    return bar;
  }

  _createMain() {
    const main = this._el('div', 'cockpit-main');

    // Manifest panel
    this._manifestPanel = this._el('div', 'cockpit-manifest-panel');
    main.appendChild(this._manifestPanel);

    // Modules row
    const row = this._el('div', 'cockpit-modules-row');

    const MODULE_LABELS = ['Fuel Line Valves', 'Radio Frequency', 'Circuit Breakers'];
    for (let i = 0; i < 3; i++) {
      const wrapper = this._el('div', 'cockpit-module-container');

      const header = this._el('div', 'cockpit-module-header');
      const indicator = this._el('div', 'cockpit-module-indicator');
      const label = this._el('div', 'cockpit-module-label');
      label.textContent = MODULE_LABELS[i];
      header.appendChild(indicator);
      header.appendChild(label);
      wrapper.appendChild(header);

      const body = this._el('div', 'cockpit-module-body');
      wrapper.appendChild(body);

      this._moduleContainers.push({ wrapper, indicator, body });
      row.appendChild(wrapper);
    }

    main.appendChild(row);
    return main;
  }

  _createRadioBar() {
    const bar = this._el('div', 'cockpit-radio-bar');

    const icon = this._el('div', 'cockpit-radio-icon');
    icon.textContent = '\uD83C\uDF99'; // microphone emoji
    bar.appendChild(icon);

    const label = this._el('div', 'cockpit-radio-label');
    label.textContent = 'Radio Channel';
    bar.appendChild(label);

    this._radioStatus = this._el('div', 'cockpit-radio-status inactive');
    this._radioStatus.textContent = 'Standby';
    bar.appendChild(this._radioStatus);

    return bar;
  }

  _addManifestRow(labelText, valueText) {
    const row = this._el('div', 'cockpit-manifest-row');
    const label = this._el('div', 'cockpit-manifest-label');
    label.textContent = labelText;
    const value = this._el('div', 'cockpit-manifest-value');
    value.textContent = valueText;
    row.appendChild(label);
    row.appendChild(value);
    this._manifestPanel.appendChild(row);
  }

  _addWarningLights(manifest) {
    const row = this._el('div', 'cockpit-manifest-row');
    const label = this._el('div', 'cockpit-manifest-label');
    label.textContent = 'Warning Lights';
    row.appendChild(label);

    const lightsWrap = this._el('div', 'cockpit-manifest-lights');
    const names = ['ENGINE', 'FUEL', 'HYDRAULIC', 'ELECTRICAL'];
    for (const name of names) {
      const lightEl = this._el('div', 'cockpit-manifest-light');
      const dot = this._el('div', 'cockpit-manifest-light-dot');
      const isOn = manifest.isWarningLightOn(name);
      dot.classList.add(isOn ? 'on' : 'off');
      dot.style.backgroundColor = WARNING_LIGHT_DISPLAY_COLORS[name];
      dot.style.color = WARNING_LIGHT_DISPLAY_COLORS[name];
      lightEl.appendChild(dot);

      const txt = document.createTextNode(name.slice(0, 3));
      lightEl.style.color = isOn ? WARNING_LIGHT_DISPLAY_COLORS[name] : '#555';
      lightEl.appendChild(txt);
      lightsWrap.appendChild(lightEl);
    }
    row.appendChild(lightsWrap);
    this._manifestPanel.appendChild(row);
  }

  /** Returns the timer container for the Timer class to mount into. */
  getTimerContainer() {
    return this._timerArea;
  }

  /** Returns the strike container for the StrikeIndicator class to mount into. */
  getStrikeContainer() {
    return this._strikeArea;
  }
}
