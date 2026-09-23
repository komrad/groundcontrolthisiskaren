# Writing a cockpit module

Each module is a folder `src/modules/<id>/` that the game discovers automatically (see `src/core/registry.ts`).
`src/modules/gear/` is the reference implementation: copy its structure.

```
src/modules/<id>/
  logic.ts    pure rules: no three.js, no DOM. Unit-tested. The single source of truth for the puzzle.
  index.ts    default-exports the module class (extends GameModule): 3D build + input + animation.
manual/modules/<id>.md   the manual page Karen's backend reads. MUST match logic.ts exactly.
tests/<id>.test.ts       vitest tests for logic.ts.
```

## logic.ts contract

- `generate(rng, flight?) → State` — all randomness through the given `Rng` (seeded; never `Math.random`).
- The rules as small pure functions (`decide`, `check…`) returning a strike reason string or `null`.
- `describe(state) → string` — what the pilot would say out loud when describing the module.
- `solutionText(state, flight) → string` — shown in the sandbox debug overlay.
- `evalCase(rng, flight) → { prompt, expected }` — a random instance for the automatic manual check:
  `prompt` = the pilot's description (+ `describeFlight(flight)` if the rules use edgework),
  `expected` = the correct instruction in one or two short sentences.
  For multi-stage modules, describe the current stage and any earlier stage history the rules need.

## index.ts contract (see `src/core/Module.ts`)

- `static meta = { id, name, kind: "regular" | "needy", difficulty: 1|2|3 }`. `name` is printed on the nameplate
  and MUST be the manual heading (`# NAME`).
- `build()` fills `this.root`. The module face is 1×1 units, front plane z = 0, +z towards the pilot.
  Stay inside `CONTENT` (x ∈ [-0.44, 0.44], y ∈ [-0.44, 0.33]); the nameplate and status light live above y = 0.36.
- Register clickable parts with `this.interact(object, { down, up, drag, enabled })`. Add `hitBox()` children to make
  small parts easy to click. Hovered interactives get a yellow outline automatically.
- Call `this.pass()` once solved, `this.strike("reason")` on a mistake. Keep a `busy` flag during animations.
- Use `this.tweens` for animation (`to`, `run`, `wait`) and `this.env.sfx(id)` for sounds (ids in `src/audio/sfx.ts`).
- Everything the rules depend on must be visible and describable by voice.
- Implement `debugSolution()` (sandbox overlay) and, if easy, `debugSolve()` (press `p` in the sandbox).
- Needy modules: override `needyDuration()`, `onNeedyActivate()`, `onNeedyDeactivate()` and call `this.needyResolve()`
  when the pilot handles the request. The housing shows the countdown; a timeout is a strike automatically.

## Visual kit (`src/render/kit.ts`)

`mat.*` materials, `slab`, `roundedBox`, `cylinder`, `plate`, `screw`, `label`, `screen` (+ `screenText`, `scanlines`,
`sevenSegment`), `led`, `lamp`, `button`, `toggle`, `knob`, `dialRing`, `guard`, `hitBox`, `PART_COLORS`, `COLORS`, `FONTS`.
Aim for KTANE-level richness: layered plates, screws, bezels, glowing displays, chunky satisfying controls,
tactile animation (springs, overshoot, judder) and a sound on every interaction.

## Testing

- `npx vitest run tests/<id>.test.ts`
- `npx tsc --noEmit`
- Sandbox: http://localhost:5173/?sandbox=<id>&seed=<any> — shows the module zoomed in with the solution.
  `Esc` zooms out, `f` focuses the module, `p` auto-solves.

## Manual style

Write for a reader who cannot see the module: start with **What it looks like** (every part and every value a
part can show, with the exact words printed on it), then the rules as numbered lists or tables. Use the exact
colour and label names from logic.ts. Keep "first rule that applies" semantics explicit. Aircraft-wide facts are
described in `manual/01-edgework.md`; refer to them by those names (tail number, lit/unlit annunciator X, engines,
data ports, port plates).
