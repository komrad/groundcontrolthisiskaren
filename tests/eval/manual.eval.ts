/**
 * Manual check: can Karen's backend solve real module instances using only the manual?
 *
 * For every module it generates random cases with logic.ts `evalCase()`, sends the pilot's description to the
 * same backend model and instructions Karen uses in a live session, and has a judge model compare the answer
 * with the expected instruction. Costs API credits. Run with:
 *
 *   npm run eval:manual              (all modules, 6 cases each)
 *   CASES=10 ONLY=vor,gear npm run eval:manual
 */
import { describe, it, expect } from "vitest";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Rng } from "../../src/core/rng";
import { generateFlight } from "../../src/core/flight";
import type { EvalCaseFn } from "../../src/core/registry";
// @ts-expect-error plain JS module
import { backendInstructions, loadManual } from "../../server/karen.mjs";

const logics = import.meta.glob("../../src/modules/*/logic.ts", { eager: true }) as Record<string, { evalCase?: EvalCaseFn }>;
const CASES = Number(process.env.CASES ?? 6);
const ONLY = process.env.ONLY?.split(",").map((s) => s.trim());
const MODEL = process.env.KAREN_BACKEND_MODEL ?? "gpt-5.6-terra";
const EFFORT = process.env.KAREN_BACKEND_EFFORT ?? "low";
const JUDGE = process.env.JUDGE_MODEL ?? "gpt-5.6-luna";
const root = process.cwd();

async function responses(body: Record<string, unknown>): Promise<string> {
  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j: any = await r.json();
  if (!r.ok) throw new Error(`${r.status}: ${j.error?.message ?? JSON.stringify(j)}`);
  if (typeof j.output_text === "string") return j.output_text;
  return (j.output ?? [])
    .flatMap((o: any) => o.content ?? [])
    .filter((c: any) => c.type === "output_text")
    .map((c: any) => c.text)
    .join("");
}

describe("manual eval", async () => {
  if (!process.env.OPENAI_API_KEY) {
    it.skip("needs OPENAI_API_KEY", () => {});
    return;
  }
  const manual = await loadManual(root);
  const instructions = backendInstructions(manual);
  const results: any[] = [];

  const entries = Object.entries(logics)
    .map(([path, mod]) => [path.split("/").slice(-2)[0], mod] as const)
    .filter(([id, mod]) => mod.evalCase && (!ONLY || ONLY.includes(id)));

  for (const [id, mod] of entries) {
    it(`${id}: backend follows the manual`, async () => {
      const rng = new Rng(`eval-${id}-${process.env.SEED ?? "1"}`);
      let correct = 0;
      for (let i = 0; i < CASES; i++) {
        const flight = generateFlight(rng);
        const c = mod.evalCase!(rng, flight);
        const t0 = Date.now();
        const answer = await responses({
          model: MODEL,
          instructions,
          reasoning: { effort: EFFORT },
          input: `The pilot says: "${c.prompt}" What exactly should the pilot do now?`,
        });
        const ms = Date.now() - t0;
        const verdict = await responses({
          model: JUDGE,
          reasoning: { effort: "low" },
          input: `You grade a cockpit instruction against the correct answer.\nPilot's description of the current state: ${c.prompt}\nCorrect answer: ${c.expected}\nGiven answer: ${answer}\nIs the given answer's action consistent with the correct answer (same controls, values, order)? Rules: for a multi-step sequence, giving only the first step(s) counts as correct if those steps are right, because the radio conversation goes one step at a time. An answer that lists only the changes from the current state ("pull X, push in Y", leaving the rest as they are) is correct if the resulting final state matches. Wording differences, missing obvious words (like 'down'), and omitting internal details (like a map number) are fine. Wrong controls, values or order, or asking for information the pilot already gave, count as wrong. Reply with JSON only: {"correct": true|false, "why": "..."}`,
        });
        let ok = false;
        try {
          ok = JSON.parse(verdict.replace(/^[^{]*/, "").replace(/[^}]*$/, "")).correct === true;
        } catch {
          ok = false;
        }
        if (ok) correct++;
        results.push({ module: id, prompt: c.prompt, expected: c.expected, answer, verdict, ok, ms });
        console.log(`${ok ? "✓" : "✗"} ${id} #${i + 1}\n  expected: ${c.expected}\n  got:      ${answer.replace(/\n/g, " ")}`);
      }
      console.log(`== ${id}: ${correct}/${CASES}`);
      await writeFile(resolve(root, "eval-results.json"), JSON.stringify(results, null, 2));
      expect(correct / CASES).toBeGreaterThanOrEqual(Number(process.env.MIN_ACCURACY ?? 0.8));
    }, 600_000);
  }
});
