/**
 * ModuleRenderer — Renders the 3 game modules to their containers.
 *
 * Handles all DOM creation, animations, and click events for:
 *   1. FuelLineValves: colored horizontal pipes with valve wheels, animated liquid flow
 *   2. RadioFrequency: signal lamp (flashing), rotary frequency dial, TX button
 *   3. CircuitBreaker: 4 toggle switches with number labels, warning display, stage dots
 */

const MODULE_STYLES = `
  /* ===================== SHARED ===================== */

  @keyframes mod-solve-glow {
    0%   { box-shadow: 0 0 0 rgba(34,197,94,0); }
    50%  { box-shadow: 0 0 30px rgba(34,197,94,0.5); }
    100% { box-shadow: 0 0 12px rgba(34,197,94,0.2); }
  }

  /* ===================== FUEL LINES ===================== */

  @keyframes fuel-flow {
    0%   { background-position: 0 0; }
    100% { background-position: 40px 0; }
  }

  @keyframes fuel-flow-solved {
    0%   { background-position: 0 0; }
    100% { background-position: 40px 0; }
  }

  @keyframes valve-turn {
    0%   { transform: rotate(0deg); }
    100% { transform: rotate(90deg); }
  }

  @keyframes fuel-sputter {
    0%, 100% { opacity: 1; }
    25%      { opacity: 0.3; }
    50%      { opacity: 0.8; }
    75%      { opacity: 0.4; }
  }

  .fuel-module {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  .fuel-line-row {
    display: flex;
    align-items: center;
    gap: 0;
    height: 36px;
    position: relative;
  }

  .fuel-pipe {
    flex: 1;
    height: 20px;
    border: 3px solid;
    border-radius: 4px;
    position: relative;
    overflow: hidden;
    box-shadow: inset 0 -4px 6px rgba(0,0,0,0.3), inset 0 2px 4px rgba(255,255,255,0.15);
  }

  .fuel-pipe-flow {
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(
      90deg,
      rgba(255,255,255,0.15) 0px,
      rgba(255,255,255,0.0) 10px,
      rgba(255,255,255,0.15) 20px,
      rgba(255,255,255,0.0) 30px,
      rgba(255,255,255,0.15) 40px
    );
    background-size: 40px 100%;
    animation: fuel-flow 0.8s linear infinite;
  }

  .fuel-pipe.closed .fuel-pipe-flow {
    animation: none;
    opacity: 0.2;
  }

  .fuel-pipe.solved-correct .fuel-pipe-flow {
    background: repeating-linear-gradient(
      90deg,
      rgba(34,197,94,0.3) 0px,
      rgba(34,197,94,0.0) 10px,
      rgba(34,197,94,0.3) 20px,
      rgba(34,197,94,0.0) 30px,
      rgba(34,197,94,0.3) 40px
    );
    background-size: 40px 100%;
    animation: fuel-flow-solved 1s linear infinite;
  }

  .fuel-pipe.sputtering {
    animation: fuel-sputter 0.4s ease-in-out 3;
  }

  .fuel-valve {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 3px solid #555;
    background: radial-gradient(circle at 35% 35%, #888, #444);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    z-index: 2;
    margin: 0 -4px;
    transition: transform 0.4s ease, border-color 0.3s;
    box-shadow: 0 2px 6px rgba(0,0,0,0.4);
  }

  .fuel-valve:hover {
    border-color: #e2c17a;
    box-shadow: 0 0 10px rgba(226,193,122,0.3);
  }

  .fuel-valve::before,
  .fuel-valve::after {
    content: '';
    position: absolute;
    background: #666;
    border-radius: 2px;
  }
  .fuel-valve::before {
    width: 16px; height: 3px;
  }
  .fuel-valve::after {
    width: 3px; height: 16px;
  }

  .fuel-valve.closed {
    transform: rotate(90deg);
    border-color: #ef4444;
    cursor: default;
  }

  .fuel-valve.correct {
    border-color: #22c55e;
    box-shadow: 0 0 12px rgba(34,197,94,0.5);
  }

  .fuel-valve.disabled {
    cursor: default;
    opacity: 0.6;
  }

  .fuel-line-label {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    font-size: 8px;
    font-weight: 700;
    color: rgba(255,255,255,0.5);
    text-transform: uppercase;
    letter-spacing: 1px;
    pointer-events: none;
    z-index: 3;
  }

  /* ===================== RADIO FREQUENCY ===================== */

  @keyframes signal-flash-short {
    0%, 100% { background: #eee; box-shadow: 0 0 4px rgba(255,255,255,0.3); }
    10%, 90%  { background: #fbbf24; box-shadow: 0 0 20px rgba(251,191,36,0.8), 0 0 40px rgba(251,191,36,0.3); }
  }

  @keyframes signal-flash-long {
    0%, 100% { background: #eee; box-shadow: 0 0 4px rgba(255,255,255,0.3); }
    5%, 95%  { background: #fbbf24; box-shadow: 0 0 20px rgba(251,191,36,0.8), 0 0 40px rgba(251,191,36,0.3); }
  }

  .radio-module {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: 100%;
  }

  .radio-signal-lamp {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #333;
    border: 3px solid #555;
    box-shadow: inset 0 2px 4px rgba(0,0,0,0.5);
    transition: background 0.1s, box-shadow 0.1s;
  }

  .radio-signal-lamp.on {
    background: #fbbf24;
    border-color: #f59e0b;
    box-shadow: 0 0 20px rgba(251,191,36,0.8), 0 0 40px rgba(251,191,36,0.3);
  }

  .radio-signal-label {
    font-size: 8px;
    font-weight: 700;
    color: #666;
    text-transform: uppercase;
    letter-spacing: 1px;
    text-align: center;
    margin-top: -4px;
  }

  .radio-freq-display {
    font-family: 'Courier New', monospace;
    font-size: 24px;
    font-weight: 900;
    color: #22d37a;
    text-shadow: 0 0 8px rgba(34,211,122,0.4);
    background: #0a0a14;
    border: 3px solid #3a3a5c;
    border-radius: 8px;
    padding: 6px 16px;
    text-align: center;
    min-width: 160px;
    box-shadow: inset 0 2px 8px rgba(0,0,0,0.6);
  }

  .radio-dial-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .radio-dial-btn {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 3px solid #555;
    background: radial-gradient(circle at 35% 35%, #666, #333);
    color: #ddd;
    font-size: 18px;
    font-weight: 900;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: border-color 0.2s, background 0.2s;
    box-shadow: 0 2px 6px rgba(0,0,0,0.4);
    user-select: none;
  }

  .radio-dial-btn:hover {
    border-color: #e2c17a;
    background: radial-gradient(circle at 35% 35%, #888, #555);
  }

  .radio-dial-btn:active {
    transform: scale(0.95);
  }

  .radio-dial-knob {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 4px solid #555;
    background: conic-gradient(from 0deg, #444, #666, #444);
    position: relative;
    box-shadow: 0 3px 8px rgba(0,0,0,0.5), inset 0 0 8px rgba(0,0,0,0.3);
  }

  .radio-dial-knob::after {
    content: '';
    position: absolute;
    top: 4px;
    left: 50%;
    transform: translateX(-50%);
    width: 3px;
    height: 12px;
    background: #e2c17a;
    border-radius: 2px;
  }

  .radio-tx-btn {
    padding: 8px 28px;
    border: 3px solid #ef4444;
    border-radius: 8px;
    background: linear-gradient(180deg, #b91c1c, #7f1d1d);
    color: #fff;
    font-size: 14px;
    font-weight: 900;
    letter-spacing: 3px;
    text-transform: uppercase;
    cursor: pointer;
    transition: background 0.2s, box-shadow 0.2s;
    box-shadow: 0 3px 8px rgba(0,0,0,0.4);
    user-select: none;
  }

  .radio-tx-btn:hover {
    background: linear-gradient(180deg, #dc2626, #991b1b);
    box-shadow: 0 0 16px rgba(239,68,68,0.4);
  }

  .radio-tx-btn:active {
    transform: scale(0.97);
  }

  .radio-tx-btn.disabled {
    opacity: 0.5;
    cursor: default;
    pointer-events: none;
  }

  .radio-freq-unit {
    font-size: 10px;
    color: #666;
    font-weight: 700;
    letter-spacing: 1px;
  }

  /* ===================== CIRCUIT BREAKER ===================== */

  @keyframes breaker-flip-on {
    0%   { transform: rotateX(0deg); }
    50%  { transform: rotateX(-15deg); }
    100% { transform: rotateX(0deg); }
  }

  @keyframes breaker-spark {
    0%   { opacity: 1; transform: scale(1); }
    50%  { opacity: 0.8; transform: scale(1.3); }
    100% { opacity: 0; transform: scale(0.5); }
  }

  .circuit-module {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: 100%;
  }

  .circuit-display {
    font-family: 'Courier New', monospace;
    font-size: 40px;
    font-weight: 900;
    color: #fbbf24;
    text-shadow: 0 0 12px rgba(251,191,36,0.5);
    background: #0a0a14;
    border: 3px solid #3a3a5c;
    border-radius: 8px;
    padding: 4px 20px;
    text-align: center;
    min-width: 60px;
    box-shadow: inset 0 2px 8px rgba(0,0,0,0.6);
  }

  .circuit-display-label {
    font-size: 8px;
    font-weight: 700;
    color: #666;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-top: -4px;
    text-align: center;
  }

  .circuit-breakers-row {
    display: flex;
    gap: 10px;
    justify-content: center;
  }

  .circuit-breaker {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    user-select: none;
  }

  .circuit-breaker.disabled {
    cursor: default;
    opacity: 0.5;
    pointer-events: none;
  }

  .circuit-switch-housing {
    width: 40px;
    height: 56px;
    background: linear-gradient(180deg, #2a2a44, #1e1e34);
    border: 3px solid #3a3a5c;
    border-radius: 6px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 4px;
    position: relative;
    overflow: hidden;
    box-shadow: inset 0 2px 6px rgba(0,0,0,0.4);
  }

  .circuit-switch-toggle {
    width: 20px;
    height: 32px;
    border-radius: 4px;
    border: 2px solid #555;
    background: linear-gradient(180deg, #888, #555);
    transition: transform 0.3s ease, background 0.3s;
    transform-origin: bottom center;
    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
  }

  .circuit-switch-toggle.flipped {
    transform: translateY(-12px);
    background: linear-gradient(180deg, #22c55e, #16a34a);
    border-color: #22c55e;
    box-shadow: 0 0 8px rgba(34,197,94,0.4);
    animation: breaker-flip-on 0.3s ease-out;
  }

  .circuit-switch-toggle.wrong {
    background: linear-gradient(180deg, #ef4444, #b91c1c);
    border-color: #ef4444;
  }

  .circuit-switch-toggle:hover {
    border-color: #e2c17a;
  }

  .circuit-switch-label {
    font-family: 'Courier New', monospace;
    font-size: 16px;
    font-weight: 900;
    color: #e2c17a;
    text-shadow: 0 0 4px rgba(226,193,122,0.3);
    background: #1a1a2e;
    border: 2px solid #3a3a5c;
    border-radius: 4px;
    padding: 1px 8px;
    text-align: center;
  }

  .circuit-stage-dots {
    display: flex;
    gap: 8px;
    justify-content: center;
  }

  .circuit-stage-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid #3a3a5c;
    background: #1a1a2e;
    transition: background 0.3s, box-shadow 0.3s, border-color 0.3s;
  }

  .circuit-stage-dot.completed {
    background: #22c55e;
    border-color: #16a34a;
    box-shadow: 0 0 6px rgba(34,197,94,0.4);
  }

  .circuit-stage-dot.current {
    background: #fbbf24;
    border-color: #f59e0b;
    box-shadow: 0 0 8px rgba(251,191,36,0.4);
  }

  .circuit-stage-label {
    font-size: 8px;
    font-weight: 700;
    color: #666;
    text-transform: uppercase;
    letter-spacing: 1px;
    text-align: center;
  }

  .circuit-spark {
    position: absolute;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #fbbf24;
    box-shadow: 0 0 8px #fbbf24;
    pointer-events: none;
    animation: breaker-spark 0.4s ease-out forwards;
  }
`;

// Fuel line color palette
const FUEL_COLORS = {
  Red:    { bg: '#dc2626', border: '#991b1b', light: '#fca5a5' },
  Blue:   { bg: '#2563eb', border: '#1e40af', light: '#93c5fd' },
  Yellow: { bg: '#eab308', border: '#a16207', light: '#fde68a' },
  Green:  { bg: '#16a34a', border: '#166534', light: '#86efac' },
  White:  { bg: '#d1d5db', border: '#9ca3af', light: '#f3f4f6' },
};

let stylesInjected = false;

export default class ModuleRenderer {
  constructor() {
    this._containers = {};
    this._signalInterval = null;
  }

  _injectStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const style = document.createElement('style');
    style.textContent = MODULE_STYLES;
    document.head.appendChild(style);
  }

  // ═══════════════════════════════════════════════════════════
  //  FUEL LINE VALVES
  // ═══════════════════════════════════════════════════════════

  /**
   * Render the fuel line module.
   * @param {HTMLElement} container
   * @param {{ lines: string[], closedIndex: number|null, solved: boolean, wrongIndex: number|null }} moduleState
   *   - lines: array of color names, e.g. ['Red','Blue','Yellow']
   *   - closedIndex: which valve is closed (null if none)
   *   - solved: true if module is solved
   *   - wrongIndex: temporarily set on wrong answer
   * @param {(index: number) => void} onClick - Called when a valve is clicked
   */
  renderFuelLines(container, moduleState, onClick) {
    this._injectStyles();
    container.innerHTML = '';

    const mod = document.createElement('div');
    mod.className = 'fuel-module';

    const { lines, closedIndex, solved, wrongIndex } = moduleState;

    lines.forEach((color, i) => {
      const row = document.createElement('div');
      row.className = 'fuel-line-row';

      // Left pipe segment
      const pipeLeft = this._createFuelPipe(color, solved && closedIndex === i, closedIndex === i, wrongIndex === i);
      pipeLeft.style.borderTopRightRadius = '0';
      pipeLeft.style.borderBottomRightRadius = '0';
      pipeLeft.style.borderRight = 'none';
      row.appendChild(pipeLeft);

      // Valve wheel
      const valve = document.createElement('div');
      valve.className = 'fuel-valve';
      if (closedIndex === i) {
        valve.classList.add('closed');
        if (solved) valve.classList.add('correct');
      }
      if (solved || closedIndex !== null) {
        valve.classList.add('disabled');
      }
      valve.addEventListener('click', () => {
        if (solved || closedIndex !== null) return;
        onClick(i);
      });
      row.appendChild(valve);

      // Right pipe segment
      const pipeRight = this._createFuelPipe(color, solved && closedIndex === i, closedIndex === i, wrongIndex === i);
      pipeRight.style.borderTopLeftRadius = '0';
      pipeRight.style.borderBottomLeftRadius = '0';
      pipeRight.style.borderLeft = 'none';
      row.appendChild(pipeRight);

      // Color label
      const label = document.createElement('div');
      label.className = 'fuel-line-label';
      label.textContent = color.toUpperCase();
      row.appendChild(label);

      mod.appendChild(row);
    });

    container.appendChild(mod);
    this._containers.fuel = container;
  }

  _createFuelPipe(color, solvedCorrect, closed, wrong) {
    const colors = FUEL_COLORS[color] || FUEL_COLORS.White;
    const pipe = document.createElement('div');
    pipe.className = 'fuel-pipe';
    pipe.style.backgroundColor = colors.bg;
    pipe.style.borderColor = colors.border;

    if (closed) pipe.classList.add('closed');
    if (solvedCorrect) pipe.classList.add('solved-correct');
    if (wrong) pipe.classList.add('sputtering');

    const flow = document.createElement('div');
    flow.className = 'fuel-pipe-flow';
    pipe.appendChild(flow);

    return pipe;
  }

  // ═══════════════════════════════════════════════════════════
  //  RADIO FREQUENCY
  // ═══════════════════════════════════════════════════════════

  /**
   * Render the radio frequency module.
   * @param {HTMLElement} container
   * @param {{ frequency: number, solved: boolean, signalPattern: Array<{type:'short'|'long', letter:string}[]>, currentFlashIndex: number|null, lampOn: boolean }} moduleState
   *   - frequency: current dial frequency (e.g. 121.50)
   *   - solved: true if module is solved
   *   - lampOn: whether the signal lamp is currently lit
   * @param {{ onTune: (delta: number) => void, onTransmit: () => void }} onClick
   */
  renderRadio(container, moduleState, onClick) {
    this._injectStyles();
    container.innerHTML = '';

    const mod = document.createElement('div');
    mod.className = 'radio-module';

    const { frequency, solved, lampOn } = moduleState;

    // Signal lamp
    const lampWrap = document.createElement('div');
    lampWrap.style.display = 'flex';
    lampWrap.style.flexDirection = 'column';
    lampWrap.style.alignItems = 'center';
    lampWrap.style.gap = '2px';

    const lamp = document.createElement('div');
    lamp.className = 'radio-signal-lamp' + (lampOn ? ' on' : '');
    lamp.setAttribute('data-role', 'signal-lamp');
    lampWrap.appendChild(lamp);

    const lampLabel = document.createElement('div');
    lampLabel.className = 'radio-signal-label';
    lampLabel.textContent = 'Signal';
    lampWrap.appendChild(lampLabel);

    mod.appendChild(lampWrap);

    // Frequency display
    const freqDisplay = document.createElement('div');
    freqDisplay.className = 'radio-freq-display';
    freqDisplay.setAttribute('data-role', 'freq-display');
    freqDisplay.textContent = frequency.toFixed(2);
    mod.appendChild(freqDisplay);

    const freqUnit = document.createElement('div');
    freqUnit.className = 'radio-freq-unit';
    freqUnit.textContent = 'MHz';
    mod.appendChild(freqUnit);

    // Dial row
    const dialRow = document.createElement('div');
    dialRow.className = 'radio-dial-row';

    const btnLeft = document.createElement('button');
    btnLeft.className = 'radio-dial-btn';
    btnLeft.textContent = '\u25C0'; // left arrow
    btnLeft.addEventListener('click', () => {
      if (solved) return;
      onClick.onTune(-0.05);
    });
    dialRow.appendChild(btnLeft);

    const knob = document.createElement('div');
    knob.className = 'radio-dial-knob';
    // Rotate knob to reflect frequency position
    const range = 124.0 - 118.0;
    const normalizedPos = (frequency - 118.0) / range;
    knob.style.transform = `rotate(${normalizedPos * 300 - 150}deg)`;
    dialRow.appendChild(knob);

    const btnRight = document.createElement('button');
    btnRight.className = 'radio-dial-btn';
    btnRight.textContent = '\u25B6'; // right arrow
    btnRight.addEventListener('click', () => {
      if (solved) return;
      onClick.onTune(0.05);
    });
    dialRow.appendChild(btnRight);

    mod.appendChild(dialRow);

    // TX button
    const txBtn = document.createElement('button');
    txBtn.className = 'radio-tx-btn' + (solved ? ' disabled' : '');
    txBtn.textContent = 'TX';
    txBtn.addEventListener('click', () => {
      if (solved) return;
      onClick.onTransmit();
    });
    mod.appendChild(txBtn);

    container.appendChild(mod);
    this._containers.radio = container;
  }

  /**
   * Update just the signal lamp state without full re-render.
   * @param {HTMLElement} container
   * @param {boolean} on
   */
  updateSignalLamp(container, on) {
    const lamp = container.querySelector('[data-role="signal-lamp"]');
    if (lamp) {
      lamp.classList.toggle('on', on);
    }
  }

  /**
   * Update just the frequency display without full re-render.
   * @param {HTMLElement} container
   * @param {number} frequency
   */
  updateFrequencyDisplay(container, frequency) {
    const display = container.querySelector('[data-role="freq-display"]');
    if (display) {
      display.textContent = frequency.toFixed(2);
    }
    // Update knob rotation
    const knob = container.querySelector('.radio-dial-knob');
    if (knob) {
      const range = 124.0 - 118.0;
      const pos = (frequency - 118.0) / range;
      knob.style.transform = `rotate(${pos * 300 - 150}deg)`;
    }
  }

  // ═══════════════════════════════════════════════════════════
  //  CIRCUIT BREAKER
  // ═══════════════════════════════════════════════════════════

  /**
   * Render the circuit breaker module.
   * @param {HTMLElement} container
   * @param {{ labels: number[], displayValue: number, stage: number, flippedPositions: number[], solved: boolean, wrongPosition: number|null }} moduleState
   *   - labels: array of 4 numbers (label on each breaker, left to right)
   *   - displayValue: the number shown on the warning display
   *   - stage: current stage (1-4)
   *   - flippedPositions: array of positions (0-3) that are flipped
   *   - solved: true if module is solved
   *   - wrongPosition: temporarily set on wrong answer
   * @param {(position: number) => void} onClick - Called with 0-indexed position
   */
  renderCircuitBreaker(container, moduleState, onClick) {
    this._injectStyles();
    container.innerHTML = '';

    const mod = document.createElement('div');
    mod.className = 'circuit-module';

    const { labels, displayValue, stage, flippedPositions = [], solved, wrongPosition } = moduleState;

    // Warning display
    const display = document.createElement('div');
    display.className = 'circuit-display';
    display.setAttribute('data-role', 'circuit-display');
    display.textContent = solved ? '\u2713' : String(displayValue);
    mod.appendChild(display);

    const displayLabel = document.createElement('div');
    displayLabel.className = 'circuit-display-label';
    displayLabel.textContent = solved ? 'Complete' : 'Warning';
    mod.appendChild(displayLabel);

    // Breakers row
    const breakersRow = document.createElement('div');
    breakersRow.className = 'circuit-breakers-row';

    for (let i = 0; i < 4; i++) {
      const breaker = document.createElement('div');
      breaker.className = 'circuit-breaker';
      if (solved) breaker.classList.add('disabled');

      // Switch housing
      const housing = document.createElement('div');
      housing.className = 'circuit-switch-housing';

      const toggle = document.createElement('div');
      toggle.className = 'circuit-switch-toggle';
      const isFlipped = flippedPositions.includes(i);
      if (isFlipped) toggle.classList.add('flipped');
      if (wrongPosition === i) toggle.classList.add('wrong');

      housing.appendChild(toggle);
      breaker.appendChild(housing);

      // Label plate
      const label = document.createElement('div');
      label.className = 'circuit-switch-label';
      label.textContent = String(labels[i]);
      breaker.appendChild(label);

      breaker.addEventListener('click', () => {
        if (solved || isFlipped) return;
        onClick(i);
      });

      breakersRow.appendChild(breaker);
    }

    mod.appendChild(breakersRow);

    // Stage dots
    const dotsWrap = document.createElement('div');
    dotsWrap.style.display = 'flex';
    dotsWrap.style.flexDirection = 'column';
    dotsWrap.style.alignItems = 'center';
    dotsWrap.style.gap = '2px';

    const dots = document.createElement('div');
    dots.className = 'circuit-stage-dots';

    for (let i = 1; i <= 4; i++) {
      const dot = document.createElement('div');
      dot.className = 'circuit-stage-dot';
      if (i < stage) dot.classList.add('completed');
      else if (i === stage && !solved) dot.classList.add('current');
      else if (solved) dot.classList.add('completed');
      dots.appendChild(dot);
    }
    dotsWrap.appendChild(dots);

    const stageLabel = document.createElement('div');
    stageLabel.className = 'circuit-stage-label';
    stageLabel.textContent = solved ? 'All Stages Complete' : `Stage ${stage} of 4`;
    dotsWrap.appendChild(stageLabel);

    mod.appendChild(dotsWrap);

    container.appendChild(mod);
    this._containers.circuit = container;
  }

  /**
   * Spawn spark particles at a breaker position (for wrong answers).
   * @param {HTMLElement} container
   * @param {number} position - 0-indexed breaker position
   */
  spawnSparks(container, position) {
    const housings = container.querySelectorAll('.circuit-switch-housing');
    const housing = housings[position];
    if (!housing) return;

    for (let i = 0; i < 4; i++) {
      const spark = document.createElement('div');
      spark.className = 'circuit-spark';
      spark.style.left = `${10 + Math.random() * 20}px`;
      spark.style.top = `${5 + Math.random() * 30}px`;
      housing.appendChild(spark);
      spark.addEventListener('animationend', () => spark.remove());
    }
  }

  // ═══════════════════════════════════════════════════════════
  //  GENERIC UPDATE
  // ═══════════════════════════════════════════════════════════

  /**
   * Re-render a module by ID. Convenience wrapper.
   * @param {'fuel'|'radio'|'circuit'} moduleId
   * @param {object} state - Module state object (same shape as render methods)
   * @param {function} onClick - Click handler (same shape as render methods)
   */
  updateModule(moduleId, state, onClick) {
    const container = this._containers[moduleId];
    if (!container) return;

    switch (moduleId) {
      case 'fuel':
        this.renderFuelLines(container, state, onClick);
        break;
      case 'radio':
        this.renderRadio(container, state, onClick);
        break;
      case 'circuit':
        this.renderCircuitBreaker(container, state, onClick);
        break;
    }
  }
}
