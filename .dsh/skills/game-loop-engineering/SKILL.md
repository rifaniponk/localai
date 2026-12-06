---
name: game-loop-engineering
description: Run a disciplined, checkpointed, gate-verified autonomous engineering loop to build a high-craft, low-glitch 3D game across multiple milestones. Use whenever starting, resuming, or executing a milestone loop defined under .dsh/loops/<slug>/.
---

# Game Loop Engineering Protocol

This protocol turns a large 3D game build into a deterministic sequence of **small, verifiable milestones (M0 → M7)** backed by persistent state files and automated verification gates. Follow it strictly from start to finish without skipping milestones or stopping early.

## 1. Source of Truth (Always Read First)

Every loop lives under `.dsh/loops/<slug>/`:

| File | Role |
|---|---|
| `SPEC.md` | Game design, visual direction, module interfaces, and acceptance contract. |
| `LOOP.md` | Ordered milestones (`M0`..`M7`) with exact deliverables and executable Exit Gates. |
| `STATE.json` | Machine-readable checkpoint: `currentMilestone`, per-milestone `status` (`pending` \| `in_progress` \| `passed`), `attempts`, `lastGateOutput`, `openDefects`. |
| `LEDGER.md` | Concise chronological engineering log (milestone completions, visual audit notes, root-cause fixes). |
| `tests/` | Automated unit/contract tests (e.g. `logic.test.mjs`). |
| `shots/` | Rendered verification PNGs produced by the headless browser harness. |

**Rule**: Never rely on memory across long sessions. At the start of the run — and after any context compaction or resume — read `STATE.json` and the active milestone section in `LOOP.md`.

## 2. The Core Engineering Loop (Repeat Until `M7` = `passed`)

For the active milestone `M_k`:

1. **Load Context**:
   - Read `STATE.json`, the `M_k` block in `LOOP.md`, and the relevant sections of `SPEC.md` + `threejs-game-craft` references.
   - Mark `M_k` as `"in_progress"` in `STATE.json`.
2. **Design Before Editing**:
   - Keep every JS module focused (~150–350 lines) with clean ES exports matching `SPEC.md`.
   - Write or edit ONLY the files needed for `M_k`. Do not prematurely jump into later milestones.
3. **Run the Milestone Exit Gate**:
   - Execute EVERY shell command listed under `M_k`'s Exit Gate in `LOOP.md`.
   - A gate **FAILS** if any test fails, any console/page/network error occurs, the WebGL canvas is blank or flat, any high/medium HUD layout defect is reported, or any milestone invariant is violated.
4. **Visual & Craft Audit (Milestones M2–M7)**:
   - Whenever the Exit Gate captures screenshots under `.dsh/loops/<slug>/shots/`, inspect the screenshots (using your file/image read tool if vision is available) with a strict Art Director + QA eye:
     - **Beauty & Readability**: Is the scene richly lit with clear figure-ground contrast? Does the snake look sculpted, organic, and expressive (eyes, snout, glossy scales, smooth corners, tapered tail)? Do fruits pop unmistakably? Does the environment feel lush and layered without blocking the playfield?
     - **Zero Glitches**: Check for clipping into walls, gaps or kinks between snake segments, detached head/eyes, z-fighting flicker, floating props, cut-off arena corners, overlapping or low-contrast HUD elements, broken mobile layout.
   - Record every real defect in `STATE.json` (`openDefects`) and `LEDGER.md`.
5. **Bounded Repair Loop (Max 3 Repair Passes Per Gate)**:
   - If the Exit Gate fails OR the visual audit finds defects:
     - Diagnose the **root cause** in one line in `LEDGER.md`.
     - Apply **surgical edits** (`edit` / patch) to fix ONLY the broken parts.
     - **PATCH-NEVER-REWRITE RULE**: Once a module has been written, NEVER rewrite the entire file from scratch to fix a bug. Full rewrites waste context and silently reintroduce already-fixed bugs.
     - Re-run the Exit Gate. Increment `attempts` in `STATE.json`.
     - If a gate still fails after 3 attempts, pause and re-read `SPEC.md` + `references/anti-glitch-invariants.md` to verify you did not violate a fundamental invariant (e.g., Three.js r160 API mismatch, Y-layering, or debug bridge contract), then fix the invariant directly.
6. **Checkpoint & Advance**:
   - Once all Exit Gate checks pass AND `openDefects` is empty:
     - Update `STATE.json`: set `M_k` `"status": "passed"`, advance `currentMilestone` to `M_{k+1}`.
     - Append a concise 3–5 line entry to `LEDGER.md` (what was built, gate metrics, visual polish notes).
     - Immediately proceed to `M_{k+1}` until `M7` is `"passed"`.

## 3. Anti-Regression Rules

- **Keep previous gates green**: In `M4`, `M5`, `M6`, and `M7`, always re-run `node --test .dsh/loops/<slug>/tests/logic.test.mjs` alongside the browser verifier so logic invariants never regress.
- **Keep `apps/<slug>/` clean**: Never put test scripts, loop state, notes, or debug screenshots inside `apps/<slug>/`. Only shipped app assets (`index.html`, `app.json`, `thumb.png`, `css/`, `js/`) belong inside `apps/<slug>/`.
- **Do not weaken tests or gates**: Never delete assertions, suppress console errors, or skip mobile/leak checks to make a gate pass. Fix the game code instead.
- **Keep `AGENTS.md` compliance**: Remember that before any git commit, `landing/index.html` needs the refreshed localai token counter per `AGENTS.md` (only commit if the user explicitly asked to commit; otherwise leave the working tree verified and ready for review).

## 4. Completion Report Format

Only stop and report to the user after **`M7` is `passed`** (or if blocked by an external environment failure you cannot fix). Report concisely:
1. Summary of milestones `M0`–`M7` status and key metrics (logic tests passed, E2E checks passed, draw calls / leak check, desktop + mobile HUD defects = 0).
2. Highlights of visual & character craft implemented.
3. Exact paths of the built app (`apps/<slug>/`), thumbnail (`apps/<slug>/thumb.png`), and verification screenshots (`.dsh/loops/<slug>/shots/`).
4. Next step for the user (preview locally, or commit after refreshing `landing/index.html` token count per `AGENTS.md`).
