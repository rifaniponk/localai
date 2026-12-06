# Anti-Glitch Engineering Invariants (3D Classic Snake)

Every classic Snake glitch has a known root cause. Enforce ALL invariants below by construction — never patch symptoms after the fact.

## 1. Deterministic Grid Logic (`js/logic.js`)

`js/logic.js` must have **ZERO Three.js and ZERO DOM imports** so Node.js can unit-test and fuzz-test it directly.

1. **Grid Coordinates**:
   - Integer grid `0 <= x < gridSize`, `0 <= z < gridSize` (recommended `gridSize = 18`).
   - `segments[0]` is always the head; `segments[segments.length - 1]` is the tail tip.
   - All segments are strictly 4-connected orthogonal neighbors (or wrapped neighbors if wrap mode is enabled).
2. **2-Slot Buffered Input Queue (No 180° Suicide, No Dropped Turns)**:
   - Store `direction` (last committed tick direction) and `dirQueue` (array, max length `2`).
   - When the user presses a direction `next`:
     - Compare `next` against `ref = dirQueue.length ? dirQueue[dirQueue.length - 1] : direction`.
     - Ignore if `next` equals `ref` OR `next` is the exact opposite of `ref` (`next.x === -ref.x && next.z === -ref.z`).
     - Otherwise push `next` if `dirQueue.length < 2` (or replace slot 1 if full so rapid corrections feel responsive without reversing!).
   - On each logic tick, shift at most ONE direction from `dirQueue` into `direction`.
   - **Why this matters**: Pressing `Up` then `Left` rapidly while moving `Right` cleanly executes `Up` on tick N and `Left` on tick N+1 — NEVER reversing directly into the neck!
3. **Exact Tail-Vacate Collision Order**:
   - Compute `nextHead`.
   - Check wall collision first (unless wrap mode wraps `nextHead` modulo `gridSize`).
   - Determine `willGrow = (hitsFruit || pendingGrowth > 0)`.
   - Determine which existing segments will remain occupied after this step:
     - If `!willGrow`, the current tail cell (`segments[segments.length - 1]`) vacates this tick, so exclude it from self-collision!
     - If `willGrow`, the tail stays in place, so include all current segments in self-collision.
   - Check self-collision against that exact set.
   - Only if alive: prepend `nextHead`, pop tail if `!willGrow` (else decrement `pendingGrowth`), resolve fruit pickup + score + combo + next fruit spawn.
4. **Guaranteed Safe Fruit Spawning**:
   - Collect all unoccupied cells `(x, z)` not in `snake` and not in any existing active fruit.
   - If zero free cells remain → set `phase = 'WIN'` cleanly (never infinite-loop a `while (true)` random search!).
   - Select from the free list using injectable RNG (`rng = Math.random`) so tests are 100% deterministic.
5. **Fixed-Timestep Accumulator & Tab-Switch Safety**:
   - In `main.js`, clamp frame delta: `const dt = Math.min(rawDt, 0.05);`
   - Accumulate `tickAcc += dt` while `phase === 'PLAY'`; step `logic.step()` while `tickAcc >= stepInterval` (cap max 2 steps/frame as safety guard).
   - Compute `alpha = clamp(tickAcc / stepInterval, 0, 1)` for smooth visual interpolation between `prevSegments` and `segments`.
   - Listen to `document.addEventListener('visibilitychange', ...)` and auto-pause when `document.hidden && phase === 'PLAY'` so switching tabs NEVER teleports the snake into a wall.

## 2. Explicit Y-Layering Table (Zero Z-Fighting)

Never place two coplanar surfaces at the same Y height! Follow strict vertical separation:

| Layer | Y Range | Notes |
|---|---|---|
| Outer water moat / abyss plane | `-0.85` | Well below terrace foundation |
| Stone terrace foundation | `-0.60 .. -0.02` | Solid base under playfield |
| Playfield grass/stone tiles | `0.00` (top surface) | Single unified height; never overlap tile meshes |
| Fruit ground halo / bonus countdown ring | `0.022` | `polygonOffset` or explicit `+0.022` clearance, `depthWrite: false` |
| Snake drop-shadow / subtle trail glow | `0.015` | Strictly below halo, above ground |
| Snake body segments | center `y = radius + 0.02` | Bottom rests cleanly above grass without sinking or floating |
| Carved arena border walls | `0.00 .. 0.62` | Strictly outside `[-halfBoard, +halfBoard]` with `>= 0.04` margin so snake never clips walls |
| Floating fruits | `0.42 .. 0.54` (bobbing) | Clearly readable above grass and halo |
| Burst VFX & score popups | `0.35 .. 2.20` | `depthWrite: false` on additive/transparent particles |

## 3. Smooth Corner & Growth Geometry (Zero Gaps, Zero Detachment)

- **Head-to-Neck Continuity**:
  - Maintain a smooth continuous polyline `points`:
    - `points[0]` = `lerp(prevHead, currHead, alpha)`
    - `points[1..k]` = intermediate current segment centers `segments[1..n-1]`
    - `points[k+1]` = `lerp(prevTail, currTail, alpha)` (when not growing, tail slides smoothly; when growing, tail holds position cleanly so the snake extends smoothly from the back without snapping!).
  - Resample this polyline at uniform arc-length intervals (using `CatmullRomCurve3` or exact polyline arc-length sampling with gentle corner filleting).
  - Never allow `CatmullRomCurve3` overshoot to exceed `0.25 * cellSize` (use `curveType = 'centripetal'` with `tension = 0.5` — centripetal Catmull-Rom is mathematically guaranteed free of cusps and loops!).
- **No Sudden Mesh Flicker on Growth**:
  - Pre-allocate or cleanly pool segment meshes (e.g. pool up to `gridSize * gridSize * 2` or grow pool dynamically without disposing/recreating existing segments every tick!).
  - Simply update transforms (`position`, `quaternion`, `scale`, `visible`) each frame — **zero `new THREE.Mesh()` allocations inside `requestAnimationFrame`** during normal movement!

## 4. Clean Lifecycle & Zero Memory Leaks

- **Single Loop**: Exactly one `requestAnimationFrame` loop started once on boot. Never spawn a second `requestAnimationFrame` on Restart!
- **Idempotent `restart()`**:
  - Resets `logic.reset()`, clears VFX pool (`active = false`), resets fruit meshes, resets snake trail/segments, resets camera impulse, restores HUD, transitions directly to `PLAY`.
  - After 5 consecutive Play → Game Over → Restart cycles, `renderer.info.memory.geometries`, `renderer.info.memory.textures`, and `renderer.info.render.calls` MUST remain flat (no unbounded growth).
- **WebGL Context Loss Guard**: Listen to `webglcontextlost` on the canvas (`e.preventDefault()`) and pause cleanly.

## 5. Camera Sightlines & Responsive Viewport Contract

- Handle `window.addEventListener('resize', ...)` with debounced/clean update of:
  - `camera.aspect = w / h`
  - Dynamic camera distance/zoom scaling when `aspect < 1.1` (portrait mobile) so the ENTIRE width of the `18x18` arena + stone border stays inside the viewport with comfortable horizontal margin and space below for mobile touch controls!
  - `renderer.setSize(w, h)` and `composer.setSize(w, h)`.
- **HUD Discipline**:
  - Compact top bar (`Score`, `Best`, `Length`, `Combo`, `Pause`, `Sound`, `Camera`) pinned cleanly to top edges with generous safe padding — never covering the arena center or playfield cells!
  - On mobile (`<= 768px` or coarse pointer), show a sleek compact D-pad in the lower safe area below the board AND support full-screen swipe gestures (min swipe threshold `22px`, debounce per gesture) with `touch-action: none` on the canvas so swiping never scrolls the page.

## 6. Verification Bridge Contract (`window.__GAME_DEBUG__`)

Expose a lightweight read/test bridge on `window.__GAME_DEBUG__` in `js/main.js` (used by `verify-threejs-game.mjs` — zero impact on normal play):

```js
window.__GAME_DEBUG__ = {
  getState: () => ({
    phase: logic.phase,           // 'TITLE' | 'PLAY' | 'PAUSE' | 'GAMEOVER' | 'WIN'
    score: logic.score,
    best: save.getBest(),
    length: logic.segments.length,
    head: { ...logic.segments[0] },
    direction: { ...logic.direction },
    fruit: logic.fruit ? { ...logic.fruit } : null,
    bonusFruit: logic.bonusFruit ? { ...logic.bonusFruit } : null,
    gridSize: logic.gridSize,
    drawCalls: world.renderer.info.render.calls,
    geometries: world.renderer.info.memory.geometries,
    textures: world.renderer.info.memory.textures,
    fps: Math.round(fpsAvg),
  }),
  startGame: () => startRun(),
  restartGame: () => startRun(),
  togglePause: () => togglePause(),
  stepTicks: (n = 1) => { /* advances n deterministic logic ticks & updates visuals immediately */ },
  setFruitCell: (x, z) => { /* moves active fruit to (x, z) for deterministic eat verification */ },
  growToDemo: (len = 12) => { /* builds a clean curved snake of length `len` for visual/closeup inspection */ },
  setCameraPreset: (preset) => { /* 'default' | 'follow' | 'closeup' — closeup frames snake head + fruit */ },
};
```
