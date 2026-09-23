import type { ModuleClass } from "./Module";
import type { FlightInfo } from "./flight";
import type { Rng } from "./rng";

/** Each module lives in src/modules/<id>/ with an index.ts that default-exports its class. */
const found = import.meta.glob("../modules/*/index.ts", { eager: true }) as Record<string, { default: ModuleClass }>;

export const MODULES: ModuleClass[] = Object.values(found)
  .map((m) => m.default)
  .filter((c) => c && c.meta)
  .sort((a, b) => a.meta.id.localeCompare(b.meta.id));

export function moduleById(id: string): ModuleClass | undefined {
  return MODULES.find((m) => m.meta.id === id);
}

/** Pure logic contract every module's logic.ts exports (used by tests and the manual eval). */
export interface EvalCase {
  /** What the pilot would say to Karen: the module's visible state (and the relevant edgework, if needed). */
  prompt: string;
  /** The correct instruction, short and unambiguous. */
  expected: string;
}
export type EvalCaseFn = (rng: Rng, flight: FlightInfo) => EvalCase;
