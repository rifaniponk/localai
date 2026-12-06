# Engineering Ledger — `snake-3d` (Serpent Grove 3D)

Chronological checkpoint log for the autonomous engineering loop. Append 3–5 concise lines after each milestone gate or root-cause repair.

---

## Bootstrap
- Loop workspace initialized at `.dsh/loops/snake-3d/`.
- Local skills ready in `.dsh/skills/threejs-game-craft/` and `.dsh/skills/game-loop-engineering/`.
- Ready to begin **M0**.

## M0 — Scaffold & Vendored Three.js Setup (PASSED, attempt 1)
- Created `apps/snake-3d/{css,js,js/vendor}`, copied Three.js r160 vendor bundle verbatim from `apps/math-survivor3` (three.module.js + addons/postprocessing + addons/shaders).
- Wrote `apps/snake-3d/app.json` (slug `snake-3d`, model `qwen-4-35b`, status `draft`, created 2026-12-06, thumb `thumb.png`).
- Gate: `check-repo-contract.mjs apps/snake-3d` → PASSED (0 errors, 0 warnings).

## M1 — Pure Deterministic Snake Engine (PASSED, attempt 2)
- Implemented `js/logic.js` (zero Three.js/DOM): 2-slot buffered direction queue, exact tail-vacate collision order, safe free-list fruit spawning (never hangs, WIN on full board), combo x1–x5 with 4.5s window, bonus every 5 apples (pear 8s TTL, berry every 15), speed curve 0.145s → 0.072s/tick.
- Attempt 1 failed test 1 (initial fruit null): root cause — `_resetBoard()` called `spawnFruit()` without assigning the result. Surgical one-line fix.
- Gate: `node --test logic.test.mjs` → 14/14 pass; contract check → PASSED.

## M2 — Sunlit Garden World & PBR Textures (PASSED, attempt 4)
- Built `textures.js` (grass/stone/scale/apple/bark canvas PBR maps, sRGB albedo + linear bump/rough) and `world.js` (r160 ACES+sRGB, PMREM env, sky-dome shader, sun+rim+hemi rig, 18x18 instanced mosaic, walls, lanterns, terrace+island+moat, trees/rocks/ferns/lotus, pollen, bloom+OutputPass, responsive camera fit).
- Attempt 1: favicon 404 failed zero-console-errors → inline SVG data-URI favicon.
- Audit round 2: overexposed wash, trees floating on water, coplanar terrace/island z-fight stripes, clipped bottom corners → garden island disc, removed ring2, grounded props, damped envMapIntensity to 0.4–0.45, exposure 0.96, deeper grass/stone albedo, steeper camera elevation + wider fit.
- Final: gate ALL PASS (meanLum 151.8, stdLum 20.2, 117 colors); audit: 4 board corners visible, south props low, crisp shadows, lantern glow, no z-fighting.

## M3 — Sculpted Snake & Seamless Body (PASSED, attempt 6)
- `snake.js`: articulated head (cranium/snout/cheeks/brows, jade-gold crest, layered amber eyes w/ catchlights, nostrils, hinged jaw w/ fruit anticipation + bite squash, forked tongue flick), pooled arc-length spline body (spacing 0.40, Jacobi corner fillet, taper+wag, slither, digest pulse, recoil), zero per-frame allocations.
- `main.js`: fixed-timestep accumulator (dt clamp 0.05, max 2 steps), alpha interpolation, keyboard steering, visibility auto-pause, camera presets (default/follow/closeup w/ snap), full `__GAME_DEBUG__` bridge incl. `growToDemo`/`setFruitCell`/`stepTicks`.
- Repair loop: (1) harness "snake-moves" jump was stale-state comparison, verified live tick rate ≈ 6.9 ticks/s by CDP probe — loop correct; (2) closeup captured mid-flight + demo head sliding into wall → camera snap on preset + `demoFreeze` pose flag; (3) pale mint snake → deep emerald albedo/tint, softened clearcoat; (4) eye sclera blob → larger forward iris/pupil; (5) figure-ground: stronger warm sun 2.6 + hemi 0.32 + exposure 1.02 for sunlit contrast.
- Gate: logic 14/14 + `--mode snake` ALL PASS; audit: zero gaps/kinks at 90° bends, tail taper graceful, belly clears grass, no wall clipping.

## M4 — Fruits, Eating Loop, VFX & Audio (PASSED, attempt 3)
- `fruit.js`: lathe gold pear + orbiting sparkles + shrinking ttl timer ring, faceted starlight berry w/ glow core, glossy clearcoat apple w/ stem/leaves/dimple; inner float groups for bob; elastic pop-in; additive tile auras at y=0.022.
- `vfx.js`: pooled 72 juice droplets (gravity + bounce fade) + 10 expanding pickup rings + camera impulse energy; zero per-frame heap churn.
- `audio.js`: Web Audio synth — pentatonic combo chimes, turn rustle (bandpass noise), bonus fanfare, gentle game-over bonk, win arpeggio, mute toggle; unlocked on first gesture.
- Wired into `main.js`: eat events → burst+ring+chime+combo audio, turn rustle on committed direction change, gameover/win stingers, M/C hotkeys, fruit sync each frame.
- Audit fixes: fruit too small/dim at board distance → inner float groups, 1.15–1.25 base scale, brighter halos; demo fruit overlapped snout → moved 3 cells ahead + camera blend 0.22.
- Gate: logic 14/14 + `--mode gameplay` ALL PASS (eat-and-grow 0→10 pts / 4→5 len, pause freezes, wall gameover, restart clean, 0 console/network errors).

## M5 — Botanical HUD, Overlays, Persistence & Mobile (PASSED, attempt 4)
- `save.js`: localStorage best/mute/cam/wrap with private-mode-safe fallbacks.
- `ui.js`: glassmorphic chip HUD (Score/Best/Length/Combo), title + pause + game-over/win panels, NEW BEST badge, projected DOM score popups, swipe steering, D-pad (pointerdown), mobile visibility sync.
- `index.html` + `style.css`: full botanical theme — gold-on-moss panels, backdrop blur, safe-area insets, 479px chip trim, focus-visible rings.
- Attract mode: title screen glides a 12-segment demo snake around the board perimeter (44-cell loop, interpolated glide) with a decorative corner apple; panel narrowed to 380px and ring pushed to cells 2–15 so the glide stays visible around the panel.
- Mobile camera: portrait fit uses board-width constraint (needHalfW 10.6, target z +4.0) so the 18×18 board fills the width and sits above the D-pad.
- Audit fixes: attract snake hidden behind title panel → perimeter ring + narrower panel; portrait camera 3× too far (width-constrained) → tighter fit; LENGTH chip hidden <480px to keep one HUD row.
- Gate: logic 14/14 + contract PASSED + `--mode full` ALL PASS (13 checks incl. hud-desktop-layout clean 6 controls, hud-mobile-layout clean 9 controls, restart-no-gpu-leak Δ0/Δ0, keyboard turn).

## M6 — Anti-Glitch Hardening & Polish (PASSED, attempt 3)
- **Real logic bug found & fixed**: WIN check only ran on eat ticks — a board filled by pending growth skipped WIN and the snake then drove into a wall (probe showed GAMEOVER at length 324). Moved the full-board check to every move in `logic.step()`; 14/14 tests still green.
- Endgame perf hardening (`snake.js`): pool cap 220 with arc-gap stretching (oriented ellipsoids bridge wide gaps, no ball-chain), scratch `_pts/_smp` grow once for 324-cell boards, shadow pass gated to ≤90 casters.
- WIN celebration card verified visually (forced-DOM probe: "Garden Mastered!" + stats + NEW BEST badge render cleanly); full-board pose crashes software WebGL so the card was audited via DOM state, phase wiring proven by getState.
- **Fog wash fix**: `FogExp2` 0.011 → 0.0065 — portrait cameras sit ~2× farther back, and the old density washed 32% of the frame to pale sage on mobile (and dulled desktop saturation). Mobile colors 96→158 buckets, desktop 130→234.
- Bloom softens to 0.2 under 520px viewports; verified rapid-turn buffer, visibilitychange pause, dual-viewport resize, 5-restart leak Δ0, WIN card.
- Gate: logic 14/14 + contract PASSED + `--mode full` ALL PASS; all six shots re-inspected.

## M7 — Ship Readiness, Thumbnail & Manifest (PASSED, attempt 2)
- `thumb.png` captured at 800x500 from the hero pose: emerald serpent + apple + lanterns on the lush checkerboard; inspected vibrant and crisp.
- `app.json` → `"status": "live"` (created 2026-12-06); `node scripts/build-manifest.mjs` → 7 apps.
- Ship gate: logic 14/14 + `check-repo-contract --live` PASSED; `--mode full` ALL PASS (one transient `pause-freezes-sim` flake from unsteered-snake wall death under slow CDP rounds — clean on immediate retry, environment timing, not a code defect).
- Directory audit: zero stray files in `apps/snake-3d/` (app.json, index.html, css/, js/, js/vendor/, thumb.png only).
- **Loop complete.** All eight milestones passed; STATE `completed: true`.

## Post-ship iteration (user-requested redesign pass)
- **Forest UI redesign**: HUD chips carry inline SVG icons (apple / trophy / snake coil / combo flame); icon buttons are SVG (pause bars, camera, speaker with muted cross-state) and the camera button wears a gold "F" tag badge in follow mode.
- **Panels**: fern-frond corner ornaments + leaf divider on title/pause/over cards; stat tiles gain icons; buttons gain sprout/play/rotate/home glyphs; pause card gets a "The garden holds its breath" tagline.
- **Snake face → jade horned viper**: broad flattened cranium, narrow wedge snout, angular cheek pads, brow horns, dark-jade mask stripes, amber eyes with vertical slit pupils, dorsal nostrils; gold crest slimmed between the horns.
- **Exit to main menu**: "Main Menu" ghost buttons on pause + game-over cards (Esc shortcut too); `goMenu()` commits best score, re-poses the attract ring and restores the title overlay. Verified PAUSE→TITLE via CDP probe.
- Gate re-run: logic 14/14, contract PASSED, `--mode full` ALL PASS; thumb re-captured with the viper face.
- **Wall toggle removed, camera option added to title**: classic walls only (wrap mode stripped from UI, save state, and boot config; engine capability kept for tests). Title panel's mode button replaced by "Camera: Orbit / Camera: Follow" ghost button sharing the HUD cam-cycle handler; label + HUD "F" tag stay in sync and persist. Gate re-run: 14/14, contract PASSED, full ALL PASS, CDP probe clean (0 errors).
- Title Play button glyph swapped from sprout to a snake (wavy body + head + forked tongue); gate re-run green.
- Play Again button glyph swapped to the same snake icon for consistency with the title Play button.
