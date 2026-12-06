// Serpent Grove 3D — orchestration: fixed-timestep loop, input, camera rig,
// and the window.__GAME_DEBUG__ verification bridge.
import * as THREE from 'three';
import { SnakeGame, DIRS } from './logic.js';
import { World, cellToWorld } from './world.js';
import { SnakeRenderer } from './snake.js';
import { FruitRenderer } from './fruit.js';
import { Vfx } from './vfx.js';
import { AudioSynth } from './audio.js';
import { UI } from './ui.js';
import { loadSave, saveSave } from './save.js';

const canvas = document.getElementById('game');
const world = new World(canvas);
const snake = new SnakeRenderer(world.scene);
const fruits = new FruitRenderer(world.scene);
const vfx = new Vfx(world.scene);
const audio = new AudioSynth();
const store = loadSave();
audio.muted = store.muted;
const logic = new SnakeGame({ gridSize: 18 }); // classic walls only by design
logic.best = store.best;

let elapsed = 0;
let acc = 0;
let camPreset = store.cam;
let camSnap = true;
let demoFreeze = false; // hero-shot pose: no logic ticks, but visuals stay alive
let fpsAvg = 60;

const _camPos = new THREE.Vector3();
const _camTgt = new THREE.Vector3();
const _headW = new THREE.Vector3();
const _fruitW = new THREE.Vector3();

// ---- run lifecycle ----------------------------------------------------------------

let bestBefore = 0;
let newBestFlag = false;

function startRun() {
  logic.start();
  snake.reset();
  acc = 0;
  demoFreeze = false;
  window.__GAME_DEBUG__.demoEatFreeze = false; // Clear freeze on restart!
  bestBefore = logic.best;
  newBestFlag = false;
}

function goMenu() {
  commitBest();
  logic.start();
  logic.phase = 'TITLE';
  attractStep();
  logic.fruit = { x: 16, z: 16, type: 'apple' }; // decorative corner apple, off the ring path
  snake.reset();
  camSnap = true;
  demoFreeze = false;
  window.__GAME_DEBUG__.demoEatFreeze = false; // Clear freeze on menu!
  acc = 0;
  newBestFlag = false;
}

function commitBest() {
  if (logic.score > bestBefore && logic.score > 0) {
    newBestFlag = true;
    logic.best = Math.max(logic.best, logic.score);
    saveSave({ best: logic.best });
  }
}

function onGameOver() {
  snake.triggerDeath();
  audio.gameover();
  commitBest();
}

function onEatEvent(ev) {
  const h = logic.segments[0];
  cellToWorld(h.x, h.z, _headW);
  const col = ev.fruitType === 'pear' ? 0xffd766 : ev.fruitType === 'berry' ? 0xc9a0ff : 0xe05548;
  vfx.burst(_headW.x, 0.5, _headW.z, col);
  vfx.ring(_headW.x, _headW.z, col);
  audio.eat(logic.combo);
  if (ev.fruitType === 'pear' || ev.fruitType === 'berry') audio.bonus();
  snake.triggerEat();
  const css = ev.fruitType === 'pear' ? '#ffd766' : ev.fruitType === 'berry' ? '#d8b0ff' : '#ff8a7a';
  ui.popup(`+${ev.points}${logic.combo > 1 ? ` ×${logic.combo}!` : ''}`, _headW, world.camera, css);
}

// ---- input --------------------------------------------------------------------------

const KEY_DIRS = {
  ArrowUp: DIRS.UP, KeyW: DIRS.UP,
  ArrowDown: DIRS.DOWN, KeyS: DIRS.DOWN,
  ArrowLeft: DIRS.LEFT, KeyA: DIRS.LEFT,
  ArrowRight: DIRS.RIGHT, KeyD: DIRS.RIGHT,
};

const CAM_PRESETS = ['default', 'follow'];

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (KEY_DIRS[e.code]) {
    logic.queueDirection(KEY_DIRS[e.code]);
    e.preventDefault();
  } else if (e.code === 'Space' || e.code === 'Enter') {
    if (logic.phase !== 'PLAY') startRun();
    e.preventDefault();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (logic.phase === 'PLAY' || logic.phase === 'PAUSE') logic.togglePause();
    else if (e.code === 'Escape' && (logic.phase === 'GAMEOVER' || logic.phase === 'WIN')) goMenu();
  } else if (e.code === 'KeyM') {
    toggleMute();
  } else if (e.code === 'KeyC') {
    cycleCamera();
  }
});
window.addEventListener('pointerdown', () => audio.unlock());

function toggleMute() {
  const m = audio.toggleMute();
  ui.setMuted(m);
  saveSave({ muted: m });
}

function cycleCamera() {
  const i = CAM_PRESETS.indexOf(camPreset);
  const next = CAM_PRESETS[(i + 1) % CAM_PRESETS.length];
  window.__GAME_DEBUG__.setCameraPreset(next);
  ui.setCamLabel(next);
  saveSave({ cam: next });
}

const ui = new UI({
  onDirection: (dir) => {
    audio.unlock();
    logic.queueDirection(dir);
  },
  onStart: () => {
    audio.unlock();
    startRun();
  },
  onResume: () => logic.togglePause(),
  onRestart: () => startRun(),
  onPause: () => {
    if (logic.phase === 'PLAY' || logic.phase === 'PAUSE') logic.togglePause();
  },
  onCamera: cycleCamera,
  onMute: toggleMute,
  onMenu: () => goMenu(),
});
ui.setMuted(audio.muted);
ui.setCamLabel(camPreset);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && logic.phase === 'PLAY') logic.togglePause();
});

// ---- attract mode: gentle gliding demo snake behind the title panel -------------------

const ATTRACT_PATH = [
  [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2], [13, 2], [14, 2], [15, 2],
  [15, 3], [15, 4], [15, 5], [15, 6], [15, 7], [15, 8], [15, 9], [15, 10], [15, 11], [15, 12], [15, 13], [15, 14], [15, 15],
  [14, 15], [13, 15], [12, 15], [11, 15], [10, 15], [9, 15], [8, 15], [7, 15], [6, 15], [5, 15], [4, 15], [3, 15], [2, 15],
  [2, 14], [2, 13], [2, 12], [2, 11], [2, 10], [2, 9], [2, 8], [2, 7], [2, 6], [2, 5], [2, 4], [2, 3],
];
const ATTRACT_STEP_TIME = 0.16;
let attractIdx = 0;
let attractAcc = 0;

function attractStep() {
  attractIdx = (attractIdx + 1) % ATTRACT_PATH.length;
  const n = 12;
  const cells = [];
  for (let i = 0; i < n; i++) {
    const c = ATTRACT_PATH[(attractIdx - i + ATTRACT_PATH.length) % ATTRACT_PATH.length];
    cells.push({ x: c[0], z: c[1] });
  }
  logic.prevSegments = logic.segments.length === n ? logic.segments : cells.map((s) => ({ ...s }));
  logic.segments = cells;
  const hd = ATTRACT_PATH[attractIdx];
  const nxt = ATTRACT_PATH[(attractIdx + 1) % ATTRACT_PATH.length];
  logic.direction = { x: Math.sign(nxt[0] - hd[0]), z: Math.sign(nxt[1] - hd[1]) };
}
attractStep();
logic.fruit = { x: 16, z: 16, type: 'apple' }; // decorative corner, clear of ring + panel

// ---- camera rig ----------------------------------------------------------------------

function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 5);
  if (camPreset === 'closeup') {
    snake.headWorldPos(_headW);
    _camTgt.copy(_headW);
    if (logic.fruit) {
      cellToWorld(logic.fruit.x, logic.fruit.z, _fruitW);
      if (_fruitW.distanceTo(_headW) < 5) _camTgt.lerp(_fruitW, 0.22);
    }
    // Frame the FACE: stand front-side of the head's travel direction (3/4 portrait),
    // pulled in tight and low so the arrowhead silhouette + eyes fill the frame.
    const fx = logic.direction.x, fz = logic.direction.z;
    _camPos.set(
      _headW.x + fx * 2.15 - fz * 1.7,
      _headW.y + 1.55,
      _headW.z + fz * 2.15 + fx * 1.7
    );
    if (camSnap) world.camera.position.copy(_camPos);
    else world.camera.position.lerp(_camPos, Math.min(1, k * 1.6));
    camSnap = false;
    if (vfx.impulse > 0) {
      world.camera.position.x += Math.sin(elapsed * 55) * 0.06 * vfx.impulse;
      world.camera.position.y += Math.cos(elapsed * 47) * 0.05 * vfx.impulse;
    }
    world.camera.lookAt(_camTgt);
  } else if (camPreset === 'follow') {
    snake.headWorldPos(_headW);
    _camTgt.copy(_headW);
    _camPos.set(_headW.x, _headW.y + 9.5, _headW.z + 11);
    world.camera.position.lerp(_camPos, k);
    world.camera.lookAt(_camTgt.x, 0, _camTgt.z - 1.5);
  } else {
    world.setCameraPreset('default');
    if (vfx.impulse > 0) {
      world.camera.position.x += Math.sin(elapsed * 55) * 0.06 * vfx.impulse;
      world.camera.position.y += Math.cos(elapsed * 47) * 0.05 * vfx.impulse;
    }
  }
}

// ---- deterministic tick helpers ----------------------------------------------------------

function runTicks(n) {
  for (let i = 0; i < n; i++) {
    if (logic.phase !== 'PLAY') break;
    const dirBefore = { ...logic.direction };
    const ev = logic.step();
    if (ev.ate) onEatEvent(ev);
    else if (logic.direction.x !== dirBefore.x || logic.direction.z !== dirBefore.z) audio.turn();
    if (!ev.alive) onGameOver();
    if (ev.won) {
      audio.win();
      commitBest();
    }
    if (logic.phase !== 'PLAY') {
      acc = 0;
      break;
    }
  }
  acc = 0;
}

// ---- verification bridge --------------------------------------------------------------------

window.__GAME_DEBUG__ = {
  getState: () => ({
    phase: logic.phase,
    score: logic.score,
    best: logic.best,
    length: logic.segments.length,
    head: { ...logic.segments[0] },
    direction: { ...logic.direction },
    fruit: logic.fruit ? { ...logic.fruit } : null,
    bonusFruit: logic.bonusFruit ? { ...logic.bonusFruit } : null,
    gridSize: logic.gridSize,
    eaten: logic.eatenCount,
    newBest: newBestFlag,
    wrap: logic.wrapWalls,
    combo: logic.combo,
    drawCalls: world.renderer.info.render.calls,
    geometries: world.renderer.info.memory.geometries,
    textures: world.renderer.info.memory.textures,
    fps: Math.round(fpsAvg),
  }),
  startGame: () => startRun(),
  restartGame: () => startRun(),
  togglePause: () => logic.togglePause(),
  stepTicks: (n = 1) => {
    runTicks(n);
    snake.update(logic, 1, elapsed, 0.016, Infinity);
  },
  setFruitCell: (x, z) => {
    logic.fruit = { x, z, type: 'apple' };
  },
  growToDemo: (len = 14) => {
    // Picturesque S-curve living snake for hero/close-up inspection.
    const tailToHead = [
      [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6],
      [10, 7], [10, 8], [10, 9], [10, 10], [9, 10], [8, 10], [7, 10],
      [6, 10], [5, 10],
    ];
    const cells = tailToHead.slice(Math.max(0, tailToHead.length - len)).map(([x, z]) => ({ x, z }));
    cells.reverse(); // head first
    logic.segments = cells;
    logic.prevSegments = cells.map((s) => ({ ...s }));
    logic.direction = { x: -1, z: 0 };
    logic.dirQueue = [];
    logic.pendingGrowth = 0;
    logic.fruit = { x: 3, z: 10, type: 'apple' }; // 2 cells ahead — sharp unobstructed front-3/4 closeup framing the viper face
    logic.bonusFruit = null;
    logic.phase = 'PLAY';
    acc = 0;
    demoFreeze = true;
    snake.reset();
  },
  demoEating: () => {
    // Debug helper: sets a grown 14-segment snake, triggers triggerEat('apple') mid-swallow
    // with jaw open + fruit visibly halfway into the open mouth & fangs erected + a bolus
    // traveling at u=0.42 down the body. Frozen so the exact pose holds for screenshots.
    window.__GAME_DEBUG__.growToDemo(14);
    // Trigger eating animation immediately.
    snake.triggerEat('apple');
    // Force bolus to u=0.42 for inspection (skip delay, set position directly).
    const slot = snake.boluses.find(b => b.active);
    if (slot) {
      slot.delayT = 0;
      slot.u = 0.42;
    }
    // Set eatAnimT to mid wide-gape: fruit halfway into the open mouth, fangs erected!
    snake.eatAnimT = 0.24;
    snake.jawOpen = 1.0;
    // Freeze demoEatFreeze so the pose holds cleanly for screenshot inspection until reset/restartGame!
    window.__GAME_DEBUG__.demoEatFreeze = true;
    // Update the pose right away so the frozen mid-swallow frame renders immediately.
    snake.update(logic, 1, elapsed, 0.016, 1.0, true);
  },
  setCameraPreset: (preset) => {
    camPreset = preset;
    camSnap = true; // never capture mid-flight camera transitions
    if (preset === 'default') world.setCameraPreset('default');
  },
  winDemo: () => {
    // Boustrophedon fill leaving exactly one pear ahead: one tick from WIN.
    const order = [];
    for (let z = 0; z < logic.gridSize; z++) {
      for (let i = 0; i < logic.gridSize; i++) {
        order.push({ x: z % 2 === 0 ? i : logic.gridSize - 1 - i, z });
      }
    }
    const cells = order.slice(0, order.length - 2).reverse(); // head first
    logic.segments = cells;
    logic.prevSegments = cells.map((s) => ({ ...s }));
    const nextCell = order[order.length - 2];
    const head = cells[0];
    logic.direction = {
      x: Math.sign(nextCell.x - head.x),
      z: Math.sign(nextCell.z - head.z),
    };
    logic.dirQueue = [];
    logic.pendingGrowth = 0;
    logic.fruit = { x: nextCell.x, z: nextCell.z, type: 'pear' };
    logic.bonusFruit = null;
    logic.phase = 'PLAY';
    acc = 0;
    demoFreeze = false;
    snake.reset();
  },
};

// ---- frame loop -----------------------------------------------------------------------------

window.addEventListener('resize', () => world.resize(window.innerWidth, window.innerHeight));

let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05); // tab-switch safe clamp
  last = now;
  elapsed += dt;
  fpsAvg += ((dt > 0 ? 1 / dt : 60) - fpsAvg) * 0.05;

  if (logic.phase === 'PLAY' && !demoFreeze) {
    acc += dt;
    let steps = 0;
    while (acc >= logic.stepInterval && steps < 2) {
      acc -= logic.stepInterval;
      steps++;
      const dirBefore = { ...logic.direction };
      const ev = logic.step();
      if (ev.ate) onEatEvent(ev);
      else if (logic.direction.x !== dirBefore.x || logic.direction.z !== dirBefore.z) audio.turn();
      if (!ev.alive) onGameOver();
      if (ev.won) {
        audio.win();
        commitBest();
      }
      if (logic.phase !== 'PLAY') {
        acc = 0;
        break;
      }
    }
  } else if (logic.phase === 'TITLE') {
    attractAcc += dt;
    while (attractAcc >= ATTRACT_STEP_TIME) {
      attractAcc -= ATTRACT_STEP_TIME;
      attractStep();
    }
  }
  fruits.update(dt, elapsed, logic);
  vfx.update(dt);

  const alpha = logic.phase === 'PLAY'
    ? Math.min(1, acc / logic.stepInterval)
    : logic.phase === 'TITLE'
      ? Math.min(1, attractAcc / ATTRACT_STEP_TIME)
      : 1;
  let fruitDist = Infinity;
  if (logic.fruit) {
    const h = logic.segments[0];
    fruitDist = Math.hypot(logic.fruit.x - h.x, logic.fruit.z - h.z);
  }
  snake.update(logic, alpha, elapsed, dt, fruitDist, Boolean(window.__GAME_DEBUG__.demoEatFreeze));
  world.update(dt, elapsed);
  updateCamera(dt);
  ui.update(
    {
      phase: logic.phase,
      score: logic.score,
      best: logic.best,
      length: logic.segments.length,
      eaten: logic.eatenCount,
      newBest: newBestFlag,
    },
    logic
  );
  world.render();
}
requestAnimationFrame(frame);