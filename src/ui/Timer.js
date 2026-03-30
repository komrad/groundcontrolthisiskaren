/**
 * Timer — Cockpit digital LED-style clock display.
 *
 * Shows MM:SS format with a retro LED aesthetic using CSS styling.
 * Red pulsing effect when < 60 seconds remain.
 */

const TIMER_STYLES = `
  @keyframes timer-pulse-urgent {
    0%, 100% { text-shadow: 0 0 8px rgba(239, 68, 68, 0.4); color: #ef4444; }
    50%      { text-shadow: 0 0 24px rgba(239, 68, 68, 0.9), 0 0 48px rgba(239, 68, 68, 0.4); color: #ff6b6b; }
  }

  @keyframes timer-colon-blink {
    0%, 49%  { opacity: 1; }
    50%, 100% { opacity: 0.3; }
  }

  .timer-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 6px 18px;
    background: #0a0a14;
    border: 3px solid #3a3a5c;
    border-radius: 10px;
    box-shadow: inset 0 2px 8px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.05);
  }

  .timer-digit {
    font-family: 'Courier New', 'Lucida Console', monospace;
    font-size: 36px;
    font-weight: 900;
    color: #22d37a;
    text-shadow: 0 0 8px rgba(34, 211, 122, 0.4);
    letter-spacing: 2px;
    min-width: 24px;
    text-align: center;
    line-height: 1;
  }

  .timer-colon {
    font-family: 'Courier New', monospace;
    font-size: 36px;
    font-weight: 900;
    color: #22d37a;
    text-shadow: 0 0 8px rgba(34, 211, 122, 0.4);
    animation: timer-colon-blink 1s step-end infinite;
    line-height: 1;
    margin: 0 1px;
  }

  .timer-wrap.urgent .timer-digit,
  .timer-wrap.urgent .timer-colon {
    animation: timer-pulse-urgent 0.6s ease-in-out infinite;
  }

  .timer-label {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: #555;
    text-align: center;
    margin-top: 2px;
  }

  /* LED segment background ghost (dim unlit segments for realism) */
  .timer-segment-bg {
    position: relative;
  }

  .timer-segment-bg::before {
    content: '8';
    position: absolute;
    inset: 0;
    font-family: 'Courier New', monospace;
    font-size: 36px;
    font-weight: 900;
    color: rgba(34, 211, 122, 0.06);
    text-align: center;
    line-height: 1;
    pointer-events: none;
  }

  .timer-wrap.urgent .timer-segment-bg::before {
    color: rgba(239, 68, 68, 0.06);
  }
`;

export default class Timer {
  constructor() {
    this._wrap = null;
    this._digitEls = [];
    this._colonEl = null;
    this._urgent = false;
    this._styleEl = null;
  }

  /**
   * Build the timer DOM and append it to the given container.
   * @param {HTMLElement} container
   */
  create(container) {
    // Inject styles once
    this._styleEl = document.createElement('style');
    this._styleEl.textContent = TIMER_STYLES;
    document.head.appendChild(this._styleEl);

    const outer = document.createElement('div');
    outer.style.display = 'flex';
    outer.style.flexDirection = 'column';
    outer.style.alignItems = 'center';

    this._wrap = document.createElement('div');
    this._wrap.className = 'timer-wrap';

    // MM : SS  — 4 digit slots + colon
    for (let i = 0; i < 4; i++) {
      const digit = document.createElement('span');
      digit.className = 'timer-digit timer-segment-bg';
      digit.textContent = '0';
      this._digitEls.push(digit);
      this._wrap.appendChild(digit);

      if (i === 1) {
        this._colonEl = document.createElement('span');
        this._colonEl.className = 'timer-colon';
        this._colonEl.textContent = ':';
        this._wrap.appendChild(this._colonEl);
      }
    }

    outer.appendChild(this._wrap);

    const label = document.createElement('div');
    label.className = 'timer-label';
    label.textContent = 'Time Remaining';
    outer.appendChild(label);

    container.appendChild(outer);
  }

  /**
   * Update the displayed time.
   * @param {number} timeRemaining - Seconds remaining (can be fractional).
   */
  update(timeRemaining) {
    const total = Math.max(0, Math.ceil(timeRemaining));
    const mins = Math.floor(total / 60);
    const secs = total % 60;

    const str = String(mins).padStart(2, '0') + String(secs).padStart(2, '0');
    for (let i = 0; i < 4; i++) {
      this._digitEls[i].textContent = str[i];
    }

    // Auto-set urgency below 60 seconds
    if (total < 60 && !this._urgent) {
      this.setUrgent(true);
    }
  }

  /**
   * Enable or disable the urgent (red pulse) mode.
   * @param {boolean} urgent
   */
  setUrgent(urgent) {
    this._urgent = urgent;
    if (this._wrap) {
      this._wrap.classList.toggle('urgent', urgent);
    }
  }
}
