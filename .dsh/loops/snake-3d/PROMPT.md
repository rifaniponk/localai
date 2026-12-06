# Starter Prompt for `dsh` (Qwen 4 35B)

Copy and paste the single prompt below into your `dsh` session opened in `/home/rifan/project/localai`:

```text
Load the local skills `game-loop-engineering` and `threejs-game-craft`, then execute the full autonomous engineering loop defined in `.dsh/loops/snake-3d/LOOP.md` (with spec in `.dsh/loops/snake-3d/SPEC.md` and state in `.dsh/loops/snake-3d/STATE.json`) from the current milestone through M7 until the entire 3D Three.js Snake game (`apps/snake-3d`) passes every unit test, headless WebGL gameplay check, visual polish audit, and `--live` ship gate. Do not stop between milestones — checkpoint `STATE.json` and `LEDGER.md` after each passing gate, inspect captured screenshots to polish visual craft and eliminate glitches, and only finish once M7 is marked `passed`.
```
