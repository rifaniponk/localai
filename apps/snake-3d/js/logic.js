// Serpent Grove 3D — pure deterministic snake simulation.
// ZERO Three.js / ZERO DOM imports: directly unit-testable in Node.
// Contract mirrors .dsh/loops/snake-3d/SPEC.md section 4.

export const DIRS = {
  UP: { x: 0, z: -1 },
  DOWN: { x: 0, z: 1 },
  LEFT: { x: -1, z: 0 },
  RIGHT: { x: 1, z: 0 },
};

const START_LENGTH = 4;
const BASE_INTERVAL = 0.145; // seconds per tick at start
const MIN_INTERVAL = 0.072; // thrilling-but-fair floor
const INTERVAL_STEP = 0.004; // tightening per apple eaten
const COMBO_WINDOW = 4.5; // seconds to chain the next fruit
const COMBO_MAX = 5;
const BONUS_TTL = 8; // golden sun pear lifetime
const BONUS_EVERY = 5; // bonus appears every N apples
const RARE_EVERY = 15; // starlight berry replaces pear every N apples

const FRUIT_POINTS = { apple: 10, pear: 30, berry: 50 };
const FRUIT_GROWTH = { apple: 1, pear: 2, berry: 1 };

export class SnakeGame {
  constructor({ gridSize = 18, wrapWalls = false, rng = Math.random } = {}) {
    this.gridSize = gridSize;
    this.wrapWalls = wrapWalls;
    this.rng = rng;
    this.phase = 'TITLE';
    this.direction = { ...DIRS.RIGHT };
    this.dirQueue = [];
    this.prevSegments = [];
    this.segments = [];
    this.pendingGrowth = 0;
    this.fruit = null;
    this.bonusFruit = null;
    this.score = 0;
    this.best = 0;
    this.eatenCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.stepInterval = BASE_INTERVAL;
    this._resetBoard();
  }

  // ---- lifecycle -----------------------------------------------------------

  _resetBoard() {
    const g = this.gridSize;
    // Starting snake centered, head right of body, gliding RIGHT.
    const hz = Math.min(g - 1, Math.floor(g / 2));
    const hx = Math.max(0, Math.min(g - 1, hz - 2));
    this.segments = [{ x: hx, z: hz }];
    for (let i = 1; i < START_LENGTH; i++) {
      const prev = this.segments[i - 1];
      let nx = prev.x - 1;
      let nz = prev.z;
      if (nx < 0) {
        nx = prev.x;
        nz = Math.min(g - 1, prev.z + 1);
      }
      this.segments.push({ x: nx, z: nz });
    }
    this.prevSegments = this.segments.map((s) => ({ ...s }));
    this.direction = { ...DIRS.RIGHT };
    this.dirQueue = [];
    this.pendingGrowth = 0;
    this.fruit = null;
    this.bonusFruit = null;
    this.score = 0;
    this.eatenCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.stepInterval = BASE_INTERVAL;
    this.fruit = this.spawnFruit('apple');
  }

  start() {
    this._resetBoard();
    this.phase = 'PLAY';
  }

  resetToTitle() {
    this._resetBoard();
    this.phase = 'TITLE';
  }

  togglePause() {
    if (this.phase === 'PLAY') this.phase = 'PAUSE';
    else if (this.phase === 'PAUSE') this.phase = 'PLAY';
  }

  // ---- input ---------------------------------------------------------------

  queueDirection(dir) {
    if (!dir || typeof dir.x !== 'number' || typeof dir.z !== 'number') return;
    if (this.phase !== 'PLAY' && this.phase !== 'PAUSE') return;
    const ref = this.dirQueue.length
      ? this.dirQueue[this.dirQueue.length - 1]
      : this.direction;
    if (dir.x === ref.x && dir.z === ref.z) return; // duplicate
    if (dir.x === -ref.x && dir.z === -ref.z) return; // 180-degree reversal
    if (this.dirQueue.length < 2) {
      this.dirQueue.push({ x: dir.x, z: dir.z });
    } else {
      // Rapid corrections replace the pending slot (never a reversal).
      this.dirQueue[1] = { x: dir.x, z: dir.z };
    }
  }

  // ---- spawning ------------------------------------------------------------

  _occupiedCells() {
    const occ = new Set();
    for (const s of this.segments) occ.add(`${s.x},${s.z}`);
    if (this.bonusFruit) occ.add(`${this.bonusFruit.x},${this.bonusFruit.z}`);
    if (this.fruit) occ.add(`${this.fruit.x},${this.fruit.z}`);
    return occ;
  }

  spawnFruit(type = 'apple') {
    const occ = this._occupiedCells();
    const free = [];
    for (let z = 0; z < this.gridSize; z++) {
      for (let x = 0; x < this.gridSize; x++) {
        if (!occ.has(`${x},${z}`)) free.push({ x, z });
      }
    }
    if (free.length === 0) return null; // full board — never loop forever
    const cell = free[Math.floor(this.rng() * free.length) % free.length];
    return { x: cell.x, z: cell.z, type };
  }

  _spawnBonus() {
    const type = this.eatenCount % RARE_EVERY === 0 ? 'berry' : 'pear';
    const cell = this.spawnFruit(type);
    if (cell) this.bonusFruit = { ...cell, ttl: BONUS_TTL };
  }

  // ---- timers --------------------------------------------------------------

  updateTimers(dt) {
    if (this.phase !== 'PLAY') return;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 1;
      }
    }
    if (this.bonusFruit) {
      this.bonusFruit.ttl -= dt;
      if (this.bonusFruit.ttl <= 0) this.bonusFruit = null;
    }
  }

  // ---- deterministic tick ----------------------------------------------------

  step() {
    if (this.phase !== 'PLAY') {
      return { alive: false, ate: false, fruitType: null, points: 0, grew: false, won: false, cause: 'idle' };
    }

    // Commit at most one buffered direction per tick.
    if (this.dirQueue.length) {
      this.direction = { ...this.dirQueue.shift() };
    }

    const head = this.segments[0];
    let nx = head.x + this.direction.x;
    let nz = head.z + this.direction.z;

    // Wall / wrap resolution first.
    if (this.wrapWalls) {
      nx = (nx + this.gridSize) % this.gridSize;
      nz = (nz + this.gridSize) % this.gridSize;
    } else if (nx < 0 || nz < 0 || nx >= this.gridSize || nz >= this.gridSize) {
      this.phase = 'GAMEOVER';
      return { alive: false, ate: false, fruitType: null, points: 0, grew: false, won: false, cause: 'wall' };
    }

    // Fruit pickup (standard or bonus).
    let ateType = null;
    if (this.fruit && this.fruit.x === nx && this.fruit.z === nz) {
      ateType = this.fruit.type;
    } else if (this.bonusFruit && this.bonusFruit.x === nx && this.bonusFruit.z === nz) {
      ateType = this.bonusFruit.type;
    }

    if (ateType) this.pendingGrowth += FRUIT_GROWTH[ateType] ?? 1;
    const willGrow = this.pendingGrowth > 0;

    // Self-collision: the tail vacates this tick unless we are growing.
    const bodyLen = willGrow ? this.segments.length : this.segments.length - 1;
    for (let i = 0; i < bodyLen; i++) {
      const s = this.segments[i];
      if (s.x === nx && s.z === nz) {
        this.phase = 'GAMEOVER';
        return { alive: false, ate: false, fruitType: null, points: 0, grew: false, won: false, cause: 'self' };
      }
    }

    // Commit the move.
    this.prevSegments = this.segments.map((s) => ({ ...s }));
    const next = [{ x: nx, z: nz }, ...this.segments];
    if (willGrow) {
      this.pendingGrowth -= 1;
    } else {
      next.pop();
    }
    this.segments = next;

    // Win check runs on EVERY move: the board can fill on a non-eat tick
    // (growth pending), and waiting for the next eat would let the snake
    // drive into a wall on a full board.
    if (this.segments.length >= this.gridSize * this.gridSize) {
      this.phase = 'WIN';
      won = true;
    }

    let points = 0;
    let won = this.phase === 'WIN';

    if (ateType) {
      // Combo chain: eating inside the window escalates x1 → x5.
      this.combo = this.comboTimer > 0 ? Math.min(this.combo + 1, COMBO_MAX) : 1;
      this.comboTimer = COMBO_WINDOW;
      points = (FRUIT_POINTS[ateType] ?? 10) * this.combo;
      this.score += points;
      this.eatenCount += 1;

      if (ateType === 'berry') {
        // Starlight Berry gently calms the pace.
        this.stepInterval = Math.min(BASE_INTERVAL, this.stepInterval + 0.012);
      } else {
        this.stepInterval = Math.max(MIN_INTERVAL, BASE_INTERVAL - this.eatenCount * INTERVAL_STEP);
      }

      if (ateType === 'pear' || ateType === 'berry') {
        this.bonusFruit = null;
      } else {
        this.fruit = null;
        this.fruit = this.spawnFruit('apple');
        if (this.eatenCount % BONUS_EVERY === 0 && !this.bonusFruit) {
          this._spawnBonus();
        }
      }

    }

    return {
      alive: this.phase === 'PLAY' || this.phase === 'WIN',
      ate: !!ateType,
      fruitType: ateType,
      points,
      grew: !!ateType,
      won,
      cause: null,
    };
  }
}