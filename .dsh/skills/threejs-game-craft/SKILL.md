---
name: threejs-game-craft
description: Build visually rich, glitch-free 3D browser games in Three.js r160 inside the localai monorepo. Use when designing, implementing, polishing, or verifying any 3D Three.js game under apps/<slug>/, including procedural PBR environments, sculpted 3D characters, smooth animation, lighting, Web Audio, responsive HUD, and automated headless WebGL verification.
---

# Three.js Game Craft (localai · Three.js r160)

Build 3D browser games that look **handcrafted, warm, dimensional, and alive** — never dark boxes with flat untextured primitives — and run with **super-minimal glitches** across desktop and mobile.

## 1. Repository & Stack Rules

- **Location**: `apps/<slug>/` (`slug = folder name = URL route`).
- **Self-contained static app**: copy vendored Three.js r160 directly from `apps/math-survivor3/js/vendor/` into `apps/<slug>/js/vendor/`. Never depend on external CDNs for Three.js or fonts that break offline rendering.
- **Import map in `index.html`**:
  ```html
  <script type="importmap">
  {
    "imports": {
      "three": "./js/vendor/three.module.js",
      "three/addons/": "./js/vendor/addons/"
    }
  }
  </script>
  ```
- **Required `app.json`** in `apps/<slug>/app.json`:
  ```json
  {
    "name": "Display Name",
    "slug": "<slug>",
    "description": "One-line English description.",
    "stack": "vanilla",
    "model": "qwen-4-35b",
    "tags": ["arcade", "web", "three.js", "3d"],
    "status": "draft",
    "created": "YYYY-MM-DD",
    "build": "",
    "dist": ".",
    "thumb": "thumb.png"
  }
  ```
  Keep `"status": "draft"` during development; switch to `"live"` only in the final ship milestone after every check passes and `thumb.png` exists.
- **All copy in English**. Keep loop logs, tests, and temporary screenshots outside `apps/<slug>/` (under `.dsh/loops/<slug>/`) so GitHub Pages only publishes clean app files.

## 2. Three.js r160 Exact API Rules (Avoid Deprecated Hallucinations)

The vendored engine is **Three.js r160**. Follow these exact APIs:

- **Color management & tone mapping**:
  - `renderer.outputColorSpace = THREE.SRGBColorSpace` (NEVER `outputEncoding` or `sRGBEncoding`).
  - `renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;`
  - Canvas/albedo textures: set `tex.colorSpace = THREE.SRGBColorSpace` (NEVER `tex.encoding`). Bump/roughness/normal maps stay linear (`NoColorSpace`).
- **Post-processing imports** (exact available files in `js/vendor/addons/postprocessing/`):
  - `EffectComposer.js`, `RenderPass.js`, `UnrealBloomPass.js`, `ShaderPass.js`, `OutputPass.js`.
  - Always end composer chain with `new OutputPass()` so ACES tone mapping + sRGB conversion apply properly.
- **Lighting**:
  - Physically correct lighting is ON by default in r160 — NEVER set `renderer.physicallyCorrectLights`.
  - Use `THREE.PMREMGenerator` over a small procedural light-panel scene to populate `scene.environment` so every `MeshStandardMaterial` / `MeshPhysicalMaterial` has rich specular reflections.
- **Geometry**:
  - Always use `BufferGeometry` subclasses (`SphereGeometry`, `CylinderGeometry`, `CapsuleGeometry`, `ExtrudeGeometry`, `LatheGeometry`, `TubeGeometry`, `PlaneGeometry`, `BoxGeometry`, `ConeGeometry`, `TorusGeometry`, `DodecahedronGeometry`, `IcosahedronGeometry`). NEVER use removed `THREE.Geometry` or `THREE.Face3`.

## 3. Modular File Layout (Keep Modules Focused)

Keep each JS module concise (~150–350 lines) with clear responsibilities so edits stay surgical and bugs stay isolated:

| Module | Responsibility |
|---|---|
| `js/logic.js` | Pure deterministic simulation (grid, buffered input queue, tick, collision, spawning, score). **Zero Three.js or DOM imports** — directly unit-testable in Node. |
| `js/textures.js` | Procedural `HTMLCanvasElement` PBR maps (albedo + bump + roughness) for terrain, stone, character scales, fruit skins, foliage. |
| `js/world.js` | Renderer, `PMREMGenerator` env map, sky dome shader, lighting + tightly fitted shadow frustum, handcrafted 3D environment, ambient particles, composer, camera rig. |
| `js/snake.js` | Sculpted multi-part 3D hero character (head, expressive eyes, animated tongue/jaw, smooth arc-length body segments, dorsal crest, tapered wagging tail, eat ripple, clean disposal). |
| `js/fruit.js` | Sculpted 3D collectibles (standard + bonus + rare) with stems, leaves, gentle bob/spin, ground aura ring, spawn pop-in. |
| `js/vfx.js` | Pooled particle bursts, expanding pickup rings, floating score popups, subtle camera impulse. Zero per-frame heap churn. |
| `js/audio.js` | Procedural Web Audio synthesizer (clean musical chimes, turn rustle, combo ascent, gentle game-over tone, mute toggle). |
| `js/ui.js` | Theme-matched HUD, title/pause/gameover overlays, mobile touch swipe + D-pad, keyboard bindings. |
| `js/save.js` | Safe `localStorage` wrapper for high score and user preferences. |
| `js/main.js` | Fixed-timestep game loop with `dt` clamp, visibility auto-pause, module orchestration, and `window.__GAME_DEBUG__` verification bridge. |

## 4. Visual Craftsmanship & Zero-Glitch References

Read these bundled reference docs on demand before implementing the corresponding milestones:

- **`references/environment-and-character.md`** — Concrete recipes for procedural PBR textures, sunlit/atmospheric lighting, sculpted organic 3D characters, layered environment framing, juicy 3D fruits, and subtle selective bloom.
- **`references/anti-glitch-invariants.md`** — Hard invariants for fixed-timestep grid simulation, 2-slot direction input buffering, exact tail-vacate collision rules, Y-layering against z-fighting, smooth spline body interpolation, GPU resource disposal, camera sightlines, and responsive HUD.

## 5. Verification Scripts (Run After Every Milestone)

The scripts below live inside this skill's `scripts/` directory:

1. **Static repo & Three.js r160 contract check**:
   ```bash
   node .dsh/skills/threejs-game-craft/scripts/check-repo-contract.mjs apps/<slug>
   ```
2. **Headless Chrome WebGL + Gameplay + Visual + HUD audit**:
   ```bash
   node .dsh/skills/threejs-game-craft/scripts/verify-threejs-game.mjs apps/<slug> \
     --shots .dsh/loops/<slug>/shots \
     --mode <world|snake|gameplay|full>
   ```
   - `--mode world`: checks WebGL render, zero console/network errors, non-blank lit canvas, captures world shot.
   - `--mode snake`: verifies snake renders, moves across cells smoothly, grows cleanly, captures gameplay + close-up hero shot.
   - `--mode gameplay`: drives eating, growth, score increment, VFX, pause/resume, collision → game over, and restart with leak checks.
   - `--mode full`: runs full E2E + desktop (`1440x900`) & mobile (`390x844`) HUD/layout audit + 5x restart leak check + all 6 inspection screenshots.
   - Add `--thumb apps/<slug>/thumb.png` in the final milestone to capture an `800x500` showcase card thumbnail.

Always inspect captured screenshots (if vision is available) AND read the numeric/defect report closely. Fix root causes with targeted edits — never ignore a console error, blank frame, clipping mesh, or overlapping HUD element.
