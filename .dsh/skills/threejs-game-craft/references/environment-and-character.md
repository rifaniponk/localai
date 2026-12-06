# Environment, Lighting & Character Craftsmanship (Three.js r160)

This guide gives concrete recipes for making a 3D Three.js game look **lush, cohesive, and handcrafted** using only procedural geometry, shaders, and canvas PBR textures (zero external `.glb` or image dependencies).

## 1. Visual Art Direction: Avoid the "Dark Neon Box" Cliché

Defaulting to a pitch-black void with flat neon boxes looks generic and hides silhouettes. Instead, pick a cohesive, sunlit or richly lit organic palette where **figure-ground separation** makes gameplay effortless to read:

- **Ground (Playfield)**: Soft, low-saturation organic mosaic (e.g., sunlit mossy meadow tiles + warm limestone pavers in subtle alternating checker tones — low contrast between tile A and tile B so grid alignment is readable without causing eye strain).
- **Character (Snake)**: High-clarity focal color that pops cleanly against the ground (e.g., glossy emerald-jade back with warm gold diamond dorsal accents, soft cream belly scutes, amber-gold eyes with dark pupils and bright white specular catchlights).
- **Collectibles (Fruits)**: Warm complementary jewel tones that read instantly from across the board (crimson-ruby apple with green leaf, radiant honey-gold pear, amethyst-star berry) plus a soft glowing halo ring on the tile beneath them so depth/grid position is 100% unambiguous!
- **Environment Framing**: Layered depth around the arena — carved mossy stone parapet walls with beveled caps, warm stone lanterns at the four corners, a tranquil reflective water moat or stepped garden terrace below, stylized layered foliage trees (clustered low-poly/sculpted leaf canopies on curved trunks, gently swaying in vertex/group wind), mossy boulders, stepping stones, and drifting golden pollen motes.

## 2. Procedural PBR Textures (`js/textures.js`)

Flat untextured `MeshStandardMaterial` looks like cheap plastic. Generate reusable `256x256` or `512x512` `CanvasTexture` maps once at startup:

- **Grass / Moss Tile Map**: Layered dappled greens, subtle blade strokes, fine soil speckles, soft dark bevel vignette around tile edges + matching grayscale `bumpMap` and `roughnessMap` (`roughness: 0.85`).
- **Carved Temple Stone Map**: Warm limestone/slate base, fine mineral noise, subtle hairline cracks, recessed mortar bevel, mossy edge tint + matching `bumpMap` (`bumpScale: 0.04`).
- **Snake Scale Map**: Overlapping hexagonal/diamond scale pattern drawn on canvas in emerald → jade gradient with delicate golden dorsal diamond markings + matching `bumpMap` (bright scale centers, dark scale seams) + `roughnessMap` (glossy scale tops `0.22`, slightly matte seams `0.55`).
  - Use `MeshPhysicalMaterial` for the snake (`roughness: 0.28`, `metalness: 0.08`, `clearcoat: 0.7`, `clearcoatRoughness: 0.18`) so sunlight glints across each curved segment!
- **Fruit Skin Map**: Subtle mottled apple speckles / pear gradient blush + glossy clearcoat (`clearcoat: 0.85`, `roughness: 0.2`).
- **ColorSpace rule**: Set `albedo.colorSpace = THREE.SRGBColorSpace`; leave bump and roughness maps in default linear space! Set `anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())` on ground textures so angled grass tiles stay crisp instead of blurry.

## 3. Lighting, Environment Map & Atmosphere (`js/world.js`)

1. **Procedural `PMREMGenerator` Environment Map**:
   Build a tiny offscreen `envScene` containing a warm sky gradient sphere and 3 bright softbox planes (warm golden sun panel, cool sky-blue fill panel, soft mint ground bounce), compile via `pmrem.fromScene(envScene, 0.04).texture`, assign to `scene.environment`, and dispose the `PMREMGenerator` and temporary env geometries immediately.
2. **Three-Point Outdoor Sun Rig**:
   - `HemisphereLight(0xdff4ff, 0x3b5a34, 0.85)` — crisp sky fill + warm mossy ground bounce (no crushed black shadows!).
   - `DirectionalLight(0xfff1d0, 2.2)` — warm afternoon sun casting soft shadows (`PCFSoftShadowMap`, `2048x2048`, `shadow.bias = -0.0005`, `shadow.normalBias = 0.025`). **Crucial**: fit `shadow.camera.left/right/top/bottom` tightly to `arenaHalfSize + 4` so shadow texels stay razor-sharp!
   - `DirectionalLight(0x88d4ff, 0.55)` — cool opposite rim light to carve out the silhouette of the snake and stone edges.
   - Subtle warm `PointLight` (short range, no shadows) or emissive glow inside corner garden lanterns.
3. **Custom Sky Dome Shader + Soft Atmospheric Fog**:
   - Large `BackSide` sphere (`radius 110`, `depthWrite: false`) with a smooth zenith-to-horizon sunlit gradient shader (cerulean zenith → soft turquoise mid-sky → warm golden-peach horizon haze + subtle glowing sun disc and soft drifting cloud wisps).
   - `THREE.FogExp2(0xc8e4d8, 0.011)` (or tuned to match the horizon color) so outer terraces fade gently into atmospheric depth without ever dulling the playfield.
4. **Subtle Selective Bloom**:
   - `UnrealBloomPass` with high threshold (`threshold: 0.88`, `strength: 0.32`, `radius: 0.45`) so ONLY genuinely bright accents (fruit halo, lantern cores, golden pear sparkle, eat-burst VFX, sun specular glint) glow softly — never turning the whole grass board into blurry neon soup!

## 4. Sculpted 3D Snake Character (`js/snake.js`)

Make the snake feel like a charming, tactile Pixar/Nintendo-grade creature — NOT a row of disjoint cubes or spheres:

- **Articulated Head Group**:
  - Sculpted tapered snout + rounded cranium (`SphereGeometry` non-uniformly scaled & layered with cheek pads and gentle brow ridges).
  - Glossy two-layer eyes on left/right sides of the upper brow: ivory sclera + rich amber-gold iris + deep dark pupil + tiny bright white catchlight dot (faces slightly forward/outward so it reads from the top-down angled camera!).
  - Subtle nostril indentations + decorative jade crown/horn crest or gold forehead diamond.
  - **Hinged lower jaw**: slightly opens when within 1.5 cells of a fruit (anticipation!) and snaps shut on bite with a brief squash-and-stretch scale pulse (`1.18, 0.88, 1.12` decaying smoothly back to `1, 1, 1`).
  - **Animated forked crimson tongue**: periodically darts out and flickers delicately in front of the snout (using a smooth phase curve, retracted during bite).
- **Seamless Organic Body**:
  - Maintain a high-resolution world-space trail of path samples behind the smoothly interpolated head position (or sample a `CatmullRomCurve3` / arc-length resampled polyline along the grid history + head interpolation `alpha`).
  - Place overlapping rounded scale segments (`SphereGeometry` / `CapsuleGeometry` or custom oriented ellipses) spaced at `<= 0.42 * cellSize` along the exact arc-length path so segments **overlap smoothly around 90° corners with ZERO gaps and ZERO sharp kinks**!
  - **Natural Taper**: Neck starts smoothly behind head (`radius ~0.40`), full plump mid-body (`radius ~0.43`), gracefully tapering over the last 30% of segments down to a pointed, lively wagging tail tip (`radius ~0.12`).
  - **Dorsal Ridge & Belly Detail**: Slight alternating golden-jade scale tint or tiny subtle dorsal ridge beads along the spine, plus an organic sinusoidal slither sway perpendicular to travel (damped near head & corners so it never clips walls!).
  - **Eat Digest Pulse**: When a fruit is eaten, send a subtle luminous/scale "gulp wave" traveling from head to tail over `0.6s`.
  - **Zero Z-Fighting**: Give every body segment slightly staggered vertical micro-offset or smooth monotonic radius/orientation along the spline, and keep belly bottom at `y = 0.04` strictly above the grass surface (`y = 0.0`).

## 5. Juicy 3D Fruits (`js/fruit.js`)

Never use a bare red sphere! Build distinct sculpted groups:
- **Orchard Apple** (standard): Slightly squashed ribbed/dimpled crimson sphere (`LatheGeometry` or layered spheres) + glossy highlight + dark curved twig stem (`CylinderGeometry` tilted) + 2 sculpted emerald leaves (`ExtrudeGeometry` or shaped flat teardrop meshes) + subtle rotating warm aura ring resting cleanly at `y = 0.025` so the player always knows the EXACT grid cell!
- **Golden Sun Pear** (bonus): Teardrop `LatheGeometry` body in radiant metallic-clearcoat gold + leafy crown + orbiting sparkle motes + shrinking progress ring on the tile showing remaining bonus time.
- **Starlight Berry** (rare): Faceted crystalline violet-gold berry cluster with luminous core and gentle chime aura.
- **Animation**: Smooth bobbing (`y = 0.44 + Math.sin(t * 3.2) * 0.08`), gentle spin, and elastic pop-in scale (`0 → 1.15 → 1.0`) when spawning.

## 6. Unobstructed Camera & Environment Framing

- Place ALL tall environmental props (trees, lantern posts, garden rocks, pergola/arches) **strictly outside** the arena perimeter wall, and keep props on the **south (camera-facing) side** low (stepping stones, low ferns, lotus pads) so **nothing EVER blocks the player's view of the bottom row of cells!**
- Frame the arena so all 4 corners + outer stone border + lush garden surroundings are comfortably visible at both `1440x900` (desktop) and `390x844` (mobile portrait — dynamically adjust camera distance/FOV on resize based on aspect ratio!).
