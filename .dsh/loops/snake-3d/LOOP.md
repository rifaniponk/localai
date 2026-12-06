# LOOP — Autonomous Milestone Plan (`snake-3d`)

Follow the `game-loop-engineering` and `threejs-game-craft` skills strictly. Complete milestones **M0 → M7 in order**. Never advance past a milestone until EVERY command in its Exit Gate passes and all visual/invariant defects are resolved.

---

## M0 — Scaffold & Vendored Three.js Setup

**Deliverables**:
1. Create `apps/snake-3d/` with directories `css/`, `js/`, `js/vendor/`.
2. Copy Three.js r160 vendor files verbatim from `apps/math-survivor3/js/vendor/` into `apps/snake-3d/js/vendor/` (including `three.module.js`, `addons/postprocessing/*`, `addons/shaders/*`).
3. Create `apps/snake-3d/app.json` per `SPEC.md` (`slug: "snake-3d"`, `model: "qwen-4-35b"`, `status: "draft"`, `build: ""`, `dist: "."`, `thumb: "thumb.png"`).

**Exit Gate**:
```bash
node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d
```
Checkpoint `M0 = passed` in `.dsh/loops/snake-3d/STATE.json`, log in `LEDGER.md`.

---

## M1 — Pure Deterministic Snake Engine (`js/logic.js`)

**Deliverables**:
1. Read `.dsh/skills/threejs-game-craft/references/anti-glitch-invariants.md` (Section 1).
2. Implement `apps/snake-3d/js/logic.js` (ZERO Three.js/DOM imports) exporting `DIRS` and `SnakeGame` matching `SPEC.md`.

**Exit Gate**:
```bash
node --test .dsh/loops/snake-3d/tests/logic.test.mjs
node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d
```
All 14 contract tests must pass. Checkpoint `M1 = passed`.

---

## M2 — Sunlit 3D Garden World & Procedural PBR Textures

**Deliverables**:
1. Read `.dsh/skills/threejs-game-craft/references/environment-and-character.md` (Sections 1–3, 6) and `anti-glitch-invariants.md` (Section 2 Y-layering).
2. Implement `apps/snake-3d/js/textures.js` (procedural canvas albedo/bump/roughness maps for mossy grass tiles, carved limestone walls, iridescent snake scales, fruit skins, bark).
3. Implement `apps/snake-3d/js/world.js` (WebGLRenderer r160 ACES + sRGB, PMREM studio-sun envmap, sunlit sky dome shader, hemisphere + warm sun PCFSoftShadowMap + cool rim light, 18×18 mosaic garden courtyard, carved mossy border walls, 4 corner lanterns, surrounding water moat + stepped terrace + swaying stylized trees/rocks/lotus pads keeping south sightline low, floating pollen motes, EffectComposer + subtle UnrealBloomPass + OutputPass, responsive camera rig).
4. Create initial `apps/snake-3d/index.html`, `apps/snake-3d/css/style.css`, and minimal `apps/snake-3d/js/main.js` booting `World`.

**Exit Gate**:
```bash
node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d
node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d --mode world --shots .dsh/loops/snake-3d/shots
```
**Visual Audit (Required)**:
Inspect `.dsh/loops/snake-3d/shots/01-world.png`. Verify: warm sunlit palette (not dark/muddy), all 4 board corners cleanly visible, zero south-side props blocking cells, subtle readable grass grid, crisp shadows, zero z-fighting or floating walls. Patch any defects before checkpointing `M2 = passed`.

---

## M3 — Sculpted 3D Snake Character & Seamless Body Interpolation

**Deliverables**:
1. Read `environment-and-character.md` (Section 4) and `anti-glitch-invariants.md` (Sections 3, 6).
2. Implement `apps/snake-3d/js/snake.js` with:
   - Sculpted articulated head (snout, cranium, brow ridges, jade/gold crown crest, multi-layer amber-gold glossy eyes with pupils & catchlights, nostrils, hinged jaw with fruit-proximity anticipation & bite squash, animated forked crimson tongue).
   - Smooth centripetal spline / arc-length body sampling with pooled overlapping tapered clearcoat scale segments (`radius` tapering smoothly into a wagging tail tip), dorsal accents, subtle lateral slither wave, eat-digest luminous pulse, and clean collision recoil animation.
   - Zero per-frame mesh allocations during normal movement; idempotent `reset()`.
3. Wire `SnakeGame` + `SnakeRenderer` into `apps/snake-3d/js/main.js` with fixed-timestep accumulator (`dt <= 0.05`), `alpha` interpolation, keyboard steering, and `window.__GAME_DEBUG__` (including `growToDemo` and `setCameraPreset('closeup')`).

**Exit Gate**:
```bash
node --test .dsh/loops/snake-3d/tests/logic.test.mjs
node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d --mode snake --shots .dsh/loops/snake-3d/shots
```
**Visual Audit (Required)**:
Inspect `02-play-start.png`, `03-play-grown.png`, and especially `04-closeup-hero.png`! Verify: head looks charming & sculpted with expressive eyes clearly visible, zero gaps/kinks/z-fighting around 90° bends on the 14-segment snake, graceful tail taper, belly sits cleanly above grass, zero wall clipping. Patch with surgical edits until clean, then checkpoint `M3 = passed`.

---

## M4 — Sculpted 3D Fruits, Eating Loop, VFX & Web Audio

**Deliverables**:
1. Read `environment-and-character.md` (Section 5).
2. Implement `apps/snake-3d/js/fruit.js` (sculpted Orchard Apple, Golden Sun Pear with radial timer ring, Starlight Berry — stems, leaves, clearcoat PBR skins, bob/spin, elastic pop-in, tile aura halo at `y = 0.022`).
3. Implement `apps/snake-3d/js/vfx.js` (pooled juice droplet bursts, expanding golden/crimson pickup rings, subtle camera micro-impulse, eat ripple trigger — zero per-frame GC churn).
4. Implement `apps/snake-3d/js/audio.js` (procedural Web Audio synth: crisp marimba eat chimes scaling with combo, soft leaf turn tick, golden fruit fanfare, gentle bonk game-over, safe mute toggle).
5. Wire fruit, VFX, audio, jaw anticipation (opening mouth near fruit), combo timer, and collision → `GAMEOVER` into `js/main.js`.

**Exit Gate**:
```bash
node --test .dsh/loops/snake-3d/tests/logic.test.mjs
node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d --mode gameplay --shots .dsh/loops/snake-3d/shots
```
**Visual Audit (Required)**:
Inspect `02-play-start.png`, `03-play-grown.png`, `04-closeup-hero.png`, and `05-gameover.png`. Verify fruits look juicy, pop against the meadow, align cleanly with tile centers, and show zero visual glitches. Checkpoint `M4 = passed`.

---

## M5 — Botanical HUD, Overlays, Persistence & Mobile Controls

**Deliverables**:
1. Implement `apps/snake-3d/js/save.js` (`localStorage` best score, sound mute, camera preset, wall mode).
2. Implement `apps/snake-3d/js/ui.js`, full `apps/snake-3d/css/style.css`, and complete `apps/snake-3d/index.html`:
   - Warm botanical glassmorphic HUD (Score, Best, Length, Combo badge, Pause, Camera toggle, Mute toggle).
   - Inviting Title overlay over the live animated sunlit garden + gently gliding attract-mode snake + Wall Mode toggle (`Classic` / `Wrap`) + `Play` button.
   - Crisp Pause modal (`Resume`, `Restart`) + auto-pause on `visibilitychange`.
   - Polished Game Over summary card (Score, Best + `NEW BEST` tag, Length, Fruits, instant `Play Again`).
   - Mobile responsive layout (`390x844`): touch swipe (`touch-action: none`) + ergonomic bottom D-pad + dynamically zoomed camera so entire 18×18 board fits cleanly above the D-pad!
   - Floating DOM/3D score popups (`+10`, `+30 ×3!`) on fruit pickup.

**Exit Gate**:
```bash
node --test .dsh/loops/snake-3d/tests/logic.test.mjs
node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d
node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d --mode full --shots .dsh/loops/snake-3d/shots
```
**Visual Audit (Required)**:
Inspect ALL 6 shots (`01-title.png`, `02-play-start.png`, `03-play-grown.png`, `04-closeup-hero.png`, `05-gameover.png`, `06-mobile.png`). Verify crisp typography, WCAG contrast, zero overlapping/clipped buttons, clean mobile portrait framing with full board visible above D-pad. Checkpoint `M5 = passed`.

---

## M6 — Anti-Glitch Hardening & Visual Polish Pass

**Deliverables**:
Conduct a dedicated quality & polish pass targeting subtle defects before shipping:
1. Review every screenshot (`01`–`06`) critically for ANY remaining visual roughness: lighting balance, shadow softness, bloom restraint, tree/lantern silhouettes, snake eye clarity, segment seam smoothness on tight U-turns, fruit alignment, HUD spacing.
2. Verify edge cases in code:
   - Rapid double-key turns (`ArrowUp`+`ArrowLeft`) feel snappy and never self-collide.
   - `visibilitychange` auto-pauses cleanly without huge `dt` jumps.
   - `resize` smoothly adapts between `1440x900` and `390x844` without stretching or clipping.
   - 5 consecutive restarts leak `0` geometries and `0` textures.
   - `WIN` state (full board) displays a celebratory victory card cleanly.
3. Apply **surgical edits** only (no full-file rewrites) to polish the top visual & gameplay findings.

**Exit Gate**:
```bash
node --test .dsh/loops/snake-3d/tests/logic.test.mjs
node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d
node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d --mode full --shots .dsh/loops/snake-3d/shots
```
Re-inspect updated screenshots to confirm zero regressions and visibly polished quality. Checkpoint `M6 = passed`.

---

## M7 — Ship Readiness, Thumbnail & Manifest Integration

**Deliverables**:
1. Capture the showcase cabinet thumbnail directly to `apps/snake-3d/thumb.png` (`800x500` clean hero view):
   ```bash
   node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/snake-3d \
     --mode full \
     --shots .dsh/loops/snake-3d/shots \
     --thumb apps/snake-3d/thumb.png
   ```
2. Inspect `apps/snake-3d/thumb.png` to confirm it looks vibrant, crisp, and appealing as an arcade showcase card.
3. Update `apps/snake-3d/app.json`: set `"status": "live"` and ensure `"created"` has today's date (`YYYY-MM-DD`).
4. Run `node scripts/build-manifest.mjs` to validate manifest generation.
5. Run final Ship Gate:
   ```bash
   node --test .dsh/loops/snake-3d/tests/logic.test.mjs
   node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/snake-3d --live
   ```
6. Ensure ZERO stray debug/test files exist inside `apps/snake-3d/`.
7. Update `STATE.json` (`M7 = passed`, `completed: true`) and write final summary in `LEDGER.md`.
8. Report final completion summary to the user (do NOT commit unless asked; remind user about refreshing `landing/index.html` token count per `AGENTS.md` before committing).
