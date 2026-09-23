export type Speaker = "pilot" | "karen" | "desk" | "game";

export interface Turn {
  speaker: Speaker;
  text: string;
  /** Milliseconds from the start of the round. */
  startMs: number;
  endMs: number;
}

/**
 * Builds readable turns from GPT-Live transcript deltas (which have no turn boundaries) plus game events.
 * A new turn starts when the speaker changes or after a pause.
 */
export class Transcript {
  readonly turns: Turn[] = [];
  private readonly t0 = performance.now();
  onChange?: () => void;

  now(): number {
    return performance.now() - this.t0;
  }

  /** Append a transcript fragment. `startMs`/`endMs` are optional session-timeline times. */
  add(speaker: Speaker, delta: string, gapMs = 1400) {
    const t = this.now();
    // Desk (backend) text and game events never split the spoken conversation into extra turns.
    const spoken = (x: Turn) => x.speaker === "pilot" || x.speaker === "karen";
    let prev: Turn | undefined;
    for (let i = this.turns.length - 1; i >= 0; i--) {
      const x = this.turns[i];
      if (speaker === "desk" ? x.speaker === "desk" : spoken(x)) {
        prev = x;
        break;
      }
    }
    let turn = prev && prev.speaker === speaker && t - prev.endMs <= gapMs ? prev : undefined;
    if (!turn) {
      turn = { speaker, text: "", startMs: t, endMs: t };
      this.turns.push(turn);
    }
    turn.text += delta;
    turn.endMs = t;
    this.onChange?.();
  }

  event(text: string) {
    const t = this.now();
    this.turns.push({ speaker: "game", text, startMs: t, endMs: t });
    this.onChange?.();
  }

  toText(header: string): string {
    const fmt = (ms: number) => {
      const s = Math.floor(ms / 1000);
      return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };
    const who: Record<Speaker, string> = { pilot: "PILOT", karen: "KAREN", desk: "MANUAL DESK", game: "***" };
    return (
      header +
      "\n\n" +
      this.turns
        .filter((t) => t.text.trim())
        .map((t) => `[${fmt(t.startMs)}] ${who[t.speaker]}: ${t.text.trim()}`)
        .join("\n")
    );
  }
}
