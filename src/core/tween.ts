/** Tiny tween manager. Call `update(dt)` every frame. */

export type Ease = (t: number) => number;

export const Easing = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t: number) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t: number) =>
    t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  outBounce: (t: number) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

interface Tween {
  target: any;
  key: string;
  from: number;
  to: number;
  dur: number;
  t: number;
  ease: Ease;
  done?: () => void;
}

export class Tweens {
  private list: Tween[] = [];

  /**
   * Animate `target[key]` to `to` over `dur` seconds. Replaces any running tween on the same target+key.
   * Returns a promise that resolves when finished.
   */
  to(target: any, key: string, to: number, dur = 0.15, ease: Ease = Easing.outCubic): Promise<void> {
    this.list = this.list.filter((tw) => !(tw.target === target && tw.key === key));
    return new Promise((resolve) => {
      if (dur <= 0) {
        target[key] = to;
        resolve();
        return;
      }
      this.list.push({ target, key, from: target[key], to, dur, t: 0, ease, done: resolve });
    });
  }

  /** Run `fn(t)` with t going 0→1 over `dur` seconds. */
  run(dur: number, fn: (t: number) => void, ease: Ease = Easing.linear): Promise<void> {
    let v = 0;
    const proxy = {
      get v() { return v; },
      set v(x: number) { v = x; fn(ease(x)); },
    };
    return this.to(proxy, "v", 1, dur, Easing.linear);
  }

  wait(seconds: number): Promise<void> {
    return this.run(seconds, () => {});
  }

  update(dt: number) {
    if (!this.list.length) return;
    const finished: Tween[] = [];
    for (const tw of this.list) {
      tw.t = Math.min(tw.dur, tw.t + dt);
      const k = tw.ease(tw.t / tw.dur);
      tw.target[tw.key] = tw.from + (tw.to - tw.from) * k;
      if (tw.t >= tw.dur) finished.push(tw);
    }
    if (finished.length) {
      this.list = this.list.filter((tw) => !finished.includes(tw));
      for (const tw of finished) tw.done?.();
    }
  }

  clear() {
    this.list = [];
  }
}
