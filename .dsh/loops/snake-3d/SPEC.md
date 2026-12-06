# SPEC — Serpent Grove 3D (`apps/snake-3d`)

## 1. Concept & Art Direction

- **Title**: **Serpent Grove 3D**
- **Slug / Route**: `snake-3d` → `apps/snake-3d/` → `/snake-3d/`
- **Model Attribution**: `"model": "qwen-4-35b"` in `apps/snake-3d/app.json`
- **Genre**: Classic 3D Snake — eat juicy orchard fruits, grow longer, avoid walls and your own tail, chase combos & high scores.
- **Visual Theme — Sunlit Zen Orchard Sanctuary**:
  - A warm, radiant, handcrafted floating stone-and-moss garden courtyard bathed in golden afternoon sunlight above a tranquil emerald water basin.
  - **Playfield (`18×18` grid)**: Subtle alternating mossy meadow grass tiles and sun-warmed limestone border inlays (gentle contrast so every grid cell is readable without harsh checkerboard glare).
  - **Perimeter & Framing**: Carved beveled stone garden walls with moss accents, four warm glowing stone corner lanterns, outer terraced garden edges with stylized swaying cypress/blossom trees, mossy boulders, stepping stones, lotus pads on the surrounding water moat, and drifting golden pollen motes. **All props on the south (camera-facing) side stay low so 100% of the 18×18 playfield is unobstructed.**
  - **Sky & Atmosphere**: Custom gradient sunlit sky dome shader (cerulean zenith → turquoise mid-sky → golden-peach horizon + glowing sun disc + soft cloud bands), `PMREMGenerator` studio-sun environment map, warm shadow-casting sun (`PCFSoftShadowMap` tightly fitted to board), cool sky rim light, soft matching distance fog, and selective high-threshold `UnrealBloomPass` (`threshold: 0.88`, `strength: 0.30`).

## 2. Character & Collectible Craft

### Stylized 3D Snake (`js/snake.js`)
- **Head**: Sculpted organic silhouette (tapered snout, rounded cranium, cheek pads, brow ridges, subtle jade/gold forehead crest), two glossy multi-layered eyes (ivory sclera, amber-gold iris, dark pupil, white catchlight oriented for clear top-angled readability), nostrils, **hinged lower jaw** (anticipates opening within `1.5` cells of fruit and snaps closed with elastic squash-and-stretch on eat), and **animated crimson forked tongue** that flicks delicately ahead of the snout.
- **Body**: Glossy clearcoat iridescent emerald-jade scales with procedural canvas albedo/bump/roughness maps, warm gold diamond dorsal accents, and cream belly scutes.
- **Smooth Continuity**: Sampled along a continuous centripetal spline / arc-length polyline combining `prevSegments` and `segments` via render `alpha` (`0..1`), using overlapping rounded scale segments spaced at `<= 0.42` cell spacing so 90° turns curve organically with **zero gaps, zero kinks, zero detachment, and zero z-fighting**.
- **Taper & Motion**: Smooth neck transition → plump mid-body → gracefully tapered wagging tail tip; subtle lateral slither wave damped near corners; luminous "gulp/digest" pulse traveling head-to-tail when eating fruit; crisp recoil/star-stun animation on collision.

### Juicy 3D Fruits (`js/fruit.js`)
- **Orchard Apple** (standard: `+10` pts × combo, `+1` length): Sculpted dimpled crimson body (`LatheGeometry` / layered mesh), curved woody stem, 2 emerald leaves, glossy clearcoat, gentle bob & spin, warm ground halo ring at `y = 0.022`.
- **Golden Sun Pear** (bonus: spawns every 5 apples for 8 seconds, `+30` pts × combo, `+2` length): Radiant metallic-gold teardrop pear with leafy crown, orbiting sparkles, and shrinking radial timer ring on its tile.
- **Starlight Berry** (rare: replaces bonus every 15 apples, `+50` pts × combo, `+1` length, gentle speed calm): Crystalline faceted violet-gold berry with glowing core.

## 3. Gameplay & Controls

- **Grid**: `18×18` cells (`x, z ∈ [0..17]`), cell world size `1.0`, centered at `(0, 0, 0)` so grid `(x, z)` maps to world `((x - 8.5), y, (z - 8.5))`.
- **Starting Snake**: Length 4, centered around `(7, 9), (6, 9), (5, 9), (4, 9)` moving `RIGHT` (`{ x: 1, z: 0 }`).
- **Speed Curve**: Starts brisk and approachable (`0.145s`/tick), smoothly tightens with apples eaten down to a thrilling but fair floor (`0.072s`/tick).
- **Combo**: Eating the next fruit within `4.5s` increments combo (`x1` → `x2` → ... up to `x5`), driving ascending marimba chimes and floating score popups.
- **Modes**: Default `Classic Walls` (hit wall = Game Over); optional `Garden Wrap` toggle on the Title screen.
- **Controls**:
  - Desktop: `Arrow Keys` or `WASD` to steer, `Space`/`Enter` to Start or Restart, `P` or `Esc` to Pause/Resume, `M` to Mute, `C` to cycle Camera (`Classic Garden` / `Dynamic Follow`).
  - Mobile: Full-screen touch swipe (`touch-action: none`) + sleek responsive bottom D-pad on coarse/narrow viewports.
  - Auto-pause automatically on browser tab switch (`visibilitychange`).

## 4. Required Module Contracts

### `apps/snake-3d/js/logic.js` (Pure JS — ZERO Three.js/DOM imports)
Must export `DIRS` and `SnakeGame` matching `.dsh/loops/snake-3d/tests/logic.test.mjs`:

```js
export const DIRS = {
  UP:    { x: 0, z: -1 },
  DOWN:  { x: 0, z: 1 },
  LEFT:  { x: -1, z: 0 },
  RIGHT: { x: 1, z: 0 },
};

export class SnakeGame {
  constructor({ gridSize = 18, wrapWalls = false, rng = Math.random } = {})
  // Fields: gridSize, wrapWalls, phase ('TITLE'|'PLAY'|'PAUSE'|'GAMEOVER'|'WIN'),
  // segments, prevSegments, direction, dirQueue, pendingGrowth,
  // fruit, bonusFruit, score, eatenCount, combo, comboTimer, stepInterval
  start()                // Resets board/state cleanly and sets phase = 'PLAY'
  resetToTitle()         // Resets board/state cleanly and sets phase = 'TITLE'
  togglePause()          // PLAY <-> PAUSE
  queueDirection(dir)    // 2-slot buffered queue rejecting duplicates and 180-deg reversals
  spawnFruit(type)       // Returns { x, z, type, ... } on unoccupied cell, or null if full
  updateTimers(dt)       // Advances comboTimer & bonusFruit TTL while phase === 'PLAY'
  step()                 // Advances 1 deterministic tick; returns { alive, ate, fruitType, points, grew, won, cause }
}
```

### `window.__GAME_DEBUG__` (Exposed by `apps/snake-3d/js/main.js`)
Required by `verify-threejs-game.mjs`:
- `getState()` → `{ phase, score, best, length, head, direction, fruit, bonusFruit, gridSize, drawCalls, geometries, textures, fps }`
- `startGame()` → starts fresh run in `PLAY`
- `restartGame()` → idempotent clean restart in `PLAY`
- `togglePause()` → toggles `PLAY` ↔ `PAUSE`
- `stepTicks(n = 1)` → executes `n` deterministic logic ticks and immediately refreshes snake/fruit/HUD visuals
- `setFruitCell(x, z)` → moves active standard fruit to `(x, z)` and syncs fruit mesh
- `growToDemo(len = 14)` → arranges a picturesque S-curved living snake of length `len` + nearby fruit for hero & close-up visual inspection
- `setCameraPreset(preset)` → `'default' | 'follow' | 'closeup'` (`'closeup'` frames snake head + nearby fruit at a flattering 3/4 portrait angle)

## 5. UI & Aesthetic Polish (`css/style.css`, `js/ui.js`)

- Warm botanical glassmorphism matching the sunlit garden: translucent deep forest-slate cards (`rgba(15, 29, 22, 0.78)` with subtle warm gold hairline border `rgba(244, 212, 134, 0.35)` and crisp cream/ivory text `#f7f4e8` — WCAG AA contrast everywhere).
- Title screen floats cleanly over the live, softly orbiting 3D sunlit garden with a demo snake gliding gently in the background — instant "wow" factor on load!
- Minimal, non-intrusive top HUD during play (`Score`, `Best`, `Length`, `Combo badge`, `Pause`, `Camera`, `Sound`).
- Clean Game Over card showing Final Score, Best Score (with "NEW BEST!" badge if beaten), Max Length, Fruits Eaten, and instant `Play Again` button (`Enter`/`Space`).
