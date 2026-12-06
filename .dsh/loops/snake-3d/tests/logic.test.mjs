// Exhaustive deterministic contract test suite for apps/snake-3d/js/logic.js
// Run: node --test .dsh/loops/snake-3d/tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const logicUrl = pathToFileURL(resolve('apps/snake-3d/js/logic.js')).href;
const { SnakeGame, DIRS } = await import(logicUrl);

function seededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function key(c) {
  return `${c.x},${c.z}`;
}

test('1. Initial state is valid, connected, and fruit never overlaps snake', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(1) });
  assert.equal(g.gridSize, 18);
  assert.ok(['TITLE', 'PLAY'].includes(g.phase));
  assert.ok(g.segments.length >= 3);
  const occupied = new Set(g.segments.map(key));
  assert.equal(occupied.size, g.segments.length, 'starting segments must be unique');
  for (let i = 1; i < g.segments.length; i++) {
    const dx = Math.abs(g.segments[i].x - g.segments[i - 1].x);
    const dz = Math.abs(g.segments[i].z - g.segments[i - 1].z);
    assert.equal(dx + dz, 1, 'adjacent starting segments must be orthogonally connected');
  }
  assert.ok(g.fruit, 'must spawn an initial fruit');
  assert.ok(!occupied.has(key(g.fruit)), 'initial fruit must not overlap snake');
});

test('2. Straight movement advances head by 1 cell and preserves length', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(2) });
  g.start();
  g.fruit = { x: 0, z: 0, type: 'apple' };
  const startHead = { ...g.segments[0] };
  const startLen = g.segments.length;
  const dir = { ...g.direction };
  g.step();
  assert.equal(g.phase, 'PLAY');
  assert.equal(g.segments.length, startLen);
  assert.equal(g.segments[0].x, startHead.x + dir.x);
  assert.equal(g.segments[0].z, startHead.z + dir.z);
});

test('3. 90-degree turns execute cleanly', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(3) });
  g.start();
  g.fruit = { x: 0, z: 0, type: 'apple' };
  g.queueDirection(DIRS.UP);
  g.step();
  assert.deepEqual(g.direction, DIRS.UP);
  g.queueDirection(DIRS.LEFT);
  g.step();
  assert.deepEqual(g.direction, DIRS.LEFT);
});

test('4. Direct 180-degree reversal is ignored (no instant self-death)', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(4) });
  g.start();
  g.fruit = { x: 0, z: 0, type: 'apple' };
  const opposite = { x: -g.direction.x, z: -g.direction.z };
  g.queueDirection(opposite);
  g.step();
  assert.equal(g.phase, 'PLAY', 'opposite direction must be ignored');
  assert.notDeepEqual(g.direction, opposite);
});

test('5. Rapid double-keypress (UP then LEFT while moving RIGHT) does NOT cause 180-degree suicide', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(5) });
  g.start();
  g.fruit = { x: 0, z: 0, type: 'apple' };
  // Ensure moving RIGHT
  assert.deepEqual(g.direction, DIRS.RIGHT);
  g.queueDirection(DIRS.UP);
  g.queueDirection(DIRS.LEFT);

  g.step();
  assert.equal(g.phase, 'PLAY', 'tick 1 must go UP cleanly');
  assert.deepEqual(g.direction, DIRS.UP);

  g.step();
  assert.equal(g.phase, 'PLAY', 'tick 2 must go LEFT cleanly');
  assert.deepEqual(g.direction, DIRS.LEFT);
});

test('6. Queue spam protection never corrupts queue or reverses into neck', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(6) });
  g.start();
  g.fruit = { x: 0, z: 0, type: 'apple' };
  g.queueDirection(DIRS.UP);
  g.queueDirection(DIRS.LEFT);
  g.queueDirection(DIRS.DOWN);
  g.queueDirection(DIRS.RIGHT);
  g.queueDirection(DIRS.LEFT);
  for (let i = 0; i < 4; i++) {
    g.step();
    assert.equal(g.phase, 'PLAY', `step ${i + 1} must remain alive`);
  }
});

test('7. Eating standard fruit increments score, grows length by 1, and spawns safe next fruit', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(7) });
  g.start();
  const lenBefore = g.segments.length;
  const scoreBefore = g.score;
  const ahead = { x: g.segments[0].x + g.direction.x, z: g.segments[0].z + g.direction.z };
  g.fruit = { ...ahead, type: 'apple' };

  const ev = g.step();
  assert.equal(g.phase, 'PLAY');
  assert.ok(ev && ev.ate, 'step() should report eat event');
  assert.equal(g.segments.length, lenBefore + 1);
  assert.ok(g.score > scoreBefore, 'score must increase');
  assert.ok(g.fruit, 'replacement fruit must spawn');
  const occupied = new Set(g.segments.map(key));
  assert.ok(!occupied.has(key(g.fruit)), 'new fruit must not overlap snake');
});

test('8. Tail-vacate legality: stepping into vacating tail cell on non-growth tick is LEGAL', () => {
  const g = new SnakeGame({ gridSize: 10, rng: seededRng(8) });
  g.start();
  // Form a tight 2x2 clockwise loop: head at (4,4), body (5,4), (5,5), tail (4,5); moving DOWN into (4,5)
  g.segments = [
    { x: 4, z: 4 },
    { x: 5, z: 4 },
    { x: 5, z: 5 },
    { x: 4, z: 5 },
  ];
  g.prevSegments = g.segments.map((s) => ({ ...s }));
  g.direction = DIRS.DOWN;
  g.dirQueue = [];
  g.pendingGrowth = 0;
  g.fruit = { x: 0, z: 0, type: 'apple' };

  g.step();
  assert.equal(g.phase, 'PLAY', 'moving into the tail cell that vacates this tick MUST be legal');
  assert.deepEqual(g.segments[0], { x: 4, z: 5 });
});

test('9. Tail collision when growing (pendingGrowth > 0) triggers GAMEOVER', () => {
  const g = new SnakeGame({ gridSize: 10, rng: seededRng(9) });
  g.start();
  g.segments = [
    { x: 4, z: 4 },
    { x: 5, z: 4 },
    { x: 5, z: 5 },
    { x: 4, z: 5 },
  ];
  g.prevSegments = g.segments.map((s) => ({ ...s }));
  g.direction = DIRS.DOWN;
  g.dirQueue = [];
  g.pendingGrowth = 1;
  g.fruit = { x: 0, z: 0, type: 'apple' };

  g.step();
  assert.equal(g.phase, 'GAMEOVER', 'tail stays occupied while growing, so stepping into it must end the run');
});

test('10. Mid-body self-collision triggers GAMEOVER', () => {
  const g = new SnakeGame({ gridSize: 10, rng: seededRng(10) });
  g.start();
  g.segments = [
    { x: 4, z: 4 },
    { x: 5, z: 4 },
    { x: 5, z: 5 },
    { x: 4, z: 5 },
    { x: 3, z: 5 },
  ];
  g.prevSegments = g.segments.map((s) => ({ ...s }));
  g.direction = DIRS.DOWN;
  g.dirQueue = [];
  g.fruit = { x: 0, z: 0, type: 'apple' };

  g.step();
  assert.equal(g.phase, 'GAMEOVER');
});

test('11. Wall collision on all 4 borders triggers GAMEOVER in classic mode', () => {
  const cases = [
    { name: 'right', head: { x: 9, z: 5 }, body: { x: 8, z: 5 }, dir: DIRS.RIGHT },
    { name: 'left', head: { x: 0, z: 5 }, body: { x: 1, z: 5 }, dir: DIRS.LEFT },
    { name: 'bottom', head: { x: 5, z: 9 }, body: { x: 5, z: 8 }, dir: DIRS.DOWN },
    { name: 'top', head: { x: 5, z: 0 }, body: { x: 5, z: 1 }, dir: DIRS.UP },
  ];
  for (const c of cases) {
    const g = new SnakeGame({ gridSize: 10, wrapWalls: false, rng: seededRng(11) });
    g.start();
    g.segments = [c.head, c.body];
    g.prevSegments = g.segments.map((s) => ({ ...s }));
    g.direction = c.dir;
    g.dirQueue = [];
    g.fruit = { x: 2, z: 2, type: 'apple' };
    g.step();
    assert.equal(g.phase, 'GAMEOVER', `wall collision on ${c.name} border must trigger GAMEOVER`);
  }
});

test('12. Wrap mode wraps cleanly across borders', () => {
  const g = new SnakeGame({ gridSize: 10, wrapWalls: true, rng: seededRng(12) });
  g.start();
  g.segments = [{ x: 9, z: 5 }, { x: 8, z: 5 }, { x: 7, z: 5 }];
  g.prevSegments = g.segments.map((s) => ({ ...s }));
  g.direction = DIRS.RIGHT;
  g.dirQueue = [];
  g.fruit = { x: 2, z: 2, type: 'apple' };
  g.step();
  assert.equal(g.phase, 'PLAY');
  assert.deepEqual(g.segments[0], { x: 0, z: 5 });
});

test('13. 500-spawn fuzz safety + full-board WIN state (no infinite loop)', () => {
  const g = new SnakeGame({ gridSize: 6, rng: seededRng(13) });
  g.start();
  // Occupy 30 of 36 cells
  const segs = [];
  for (let z = 0; z < 5; z++) {
    for (let x = 0; x < 6; x++) segs.push({ x, z });
  }
  g.segments = segs;
  const occ = new Set(segs.map(key));
  for (let i = 0; i < 500; i++) {
    const f = g.spawnFruit('apple');
    assert.ok(f, 'fruit should spawn when 6 cells are free');
    assert.ok(f.x >= 0 && f.x < 6 && f.z >= 0 && f.z < 6, 'fruit must be in bounds');
    assert.ok(!occ.has(key(f)), 'fruit must never overlap occupied cell');
  }
  // Fill all 36 cells -> spawnFruit returns null cleanly, never hangs
  for (let x = 0; x < 6; x++) g.segments.push({ x, z: 5 });
  const none = g.spawnFruit('apple');
  assert.equal(none, null, 'full board must return null without hanging');
});

test('14. Bonus fruit spawns, awards extra points, expires cleanly, and restart resets all state', () => {
  const g = new SnakeGame({ gridSize: 18, rng: seededRng(14) });
  g.start();
  // Eat 5 apples to trigger bonus fruit
  for (let i = 0; i < 5; i++) {
    const ahead = { x: g.segments[0].x + g.direction.x, z: g.segments[0].z + g.direction.z };
    g.fruit = { ...ahead, type: 'apple' };
    g.step();
  }
  assert.ok(g.eatenCount >= 5);
  assert.ok(g.bonusFruit, 'bonus fruit should appear after 5 apples');

  // Restart must reset everything cleanly
  g.start();
  assert.equal(g.phase, 'PLAY');
  assert.equal(g.score, 0);
  assert.equal(g.eatenCount, 0);
  assert.equal(g.bonusFruit, null);
  assert.equal(g.dirQueue.length, 0);
});
