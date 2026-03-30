/**
 * StrikeIndicator — Strike display for the cockpit.
 *
 * Shows 3 indicators (filled X for strikes, empty O for remaining).
 * Animation on new strike (shake + red flash).
 */

const STRIKE_STYLES = `
  @keyframes strike-shake {
    0%, 100% { transform: translateX(0); }
    10%      { transform: translateX(-6px); }
    20%      { transform: translateX(6px); }
    30%      { transform: translateX(-5px); }
    40%      { transform: translateX(5px); }
    50%      { transform: translateX(-3px); }
    60%      { transform: translateX(3px); }
    70%      { transform: translateX(-2px); }
    80%      { transform: translateX(2px); }
    90%      { transform: translateX(-1px); }
  }

  @keyframes strike-flash {
    0%   { background: rgba(239, 68, 68, 0.5); }
    100% { background: transparent; }
  }

  @keyframes strike-pop {
    0%   { transform: scale(0.5); opacity: 0; }
    50%  { transform: scale(1.3); }
    100% { transform: scale(1); opacity: 1; }
  }

  .strike-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 14px;
    background: #0a0a14;
    border: 3px solid #3a3a5c;
    border-radius: 10px;
    box-shadow: inset 0 2px 8px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.05);
    position: relative;
    overflow: hidden;
  }

  .strike-wrap.shaking {
    animation: strike-shake 0.5s ease-out;
  }

  .strike-flash-overlay {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: transparent;
    border-radius: 8px;
  }

  .strike-flash-overlay.active {
    animation: strike-flash 0.6s ease-out forwards;
  }

  .strike-slot {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    border: 3px solid #3a3a5c;
    font-size: 16px;
    font-weight: 900;
    font-family: 'Courier New', monospace;
    transition: all 0.3s;
    position: relative;
  }

  .strike-slot.empty {
    background: #1a1a2e;
    color: #3a3a5c;
    border-color: #3a3a5c;
  }

  .strike-slot.filled {
    background: radial-gradient(circle, #ef4444, #b91c1c);
    color: #fff;
    border-color: #ef4444;
    box-shadow: 0 0 12px rgba(239, 68, 68, 0.5);
    animation: strike-pop 0.4s ease-out;
  }

  .strike-label-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .strike-label {
    font-family: 'Segoe UI', Arial, sans-serif;
    font-size: 8px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: #555;
    margin-top: 2px;
  }
`;

export default class StrikeIndicator {
  constructor() {
    this._wrap = null;
    this._slots = [];
    this._flashOverlay = null;
    this._currentStrikes = 0;
    this._styleEl = null;
  }

  /**
   * Build the strike indicator DOM and append it to the given container.
   * @param {HTMLElement} container
   */
  create(container) {
    this._styleEl = document.createElement('style');
    this._styleEl.textContent = STRIKE_STYLES;
    document.head.appendChild(this._styleEl);

    const outer = document.createElement('div');
    outer.className = 'strike-label-wrap';

    this._wrap = document.createElement('div');
    this._wrap.className = 'strike-wrap';

    this._flashOverlay = document.createElement('div');
    this._flashOverlay.className = 'strike-flash-overlay';
    this._wrap.appendChild(this._flashOverlay);

    for (let i = 0; i < 3; i++) {
      const slot = document.createElement('div');
      slot.className = 'strike-slot empty';
      slot.textContent = '\u25CB'; // empty circle
      this._slots.push(slot);
      this._wrap.appendChild(slot);
    }

    outer.appendChild(this._wrap);

    const label = document.createElement('div');
    label.className = 'strike-label';
    label.textContent = 'Strikes';
    outer.appendChild(label);

    container.appendChild(outer);
  }

  /**
   * Update the strike display.
   * @param {number} strikeCount - Number of strikes (0-3).
   */
  update(strikeCount) {
    const clamped = Math.min(3, Math.max(0, strikeCount));
    const isNewStrike = clamped > this._currentStrikes;
    this._currentStrikes = clamped;

    for (let i = 0; i < 3; i++) {
      const slot = this._slots[i];
      if (i < clamped) {
        slot.className = 'strike-slot filled';
        slot.textContent = '\u2715'; // X mark
      } else {
        slot.className = 'strike-slot empty';
        slot.textContent = '\u25CB'; // empty circle
      }
    }

    if (isNewStrike) {
      this._triggerShake();
      this._triggerFlash();
    }
  }

  _triggerShake() {
    this._wrap.classList.remove('shaking');
    // Force reflow to restart animation
    void this._wrap.offsetWidth;
    this._wrap.classList.add('shaking');
    this._wrap.addEventListener('animationend', () => {
      this._wrap.classList.remove('shaking');
    }, { once: true });
  }

  _triggerFlash() {
    this._flashOverlay.classList.remove('active');
    void this._flashOverlay.offsetWidth;
    this._flashOverlay.classList.add('active');
    this._flashOverlay.addEventListener('animationend', () => {
      this._flashOverlay.classList.remove('active');
    }, { once: true });
  }
}
