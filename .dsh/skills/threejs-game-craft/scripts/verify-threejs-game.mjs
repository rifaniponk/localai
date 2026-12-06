#!/usr/bin/env node
// Automated Headless Chrome WebGL + Gameplay + Visual + HUD Verifier for localai 3D games.
// Zero npm dependencies (Node 22+ built-in WebSocket + local HTTP server + system/Playwright Chrome).
//
// Usage:
//   node verify-threejs-game.mjs apps/<slug> --mode <world|snake|gameplay|full> [--shots DIR] [--thumb FILE]
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';

const args = process.argv.slice(2);
const appArg = args.find((a) => !a.startsWith('-'));
const opt = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

if (!appArg || args.includes('-h') || args.includes('--help')) {
  console.log('Usage: node verify-threejs-game.mjs apps/<slug> [--mode world|snake|gameplay|full] [--shots DIR] [--thumb FILE]');
  process.exit(appArg ? 0 : 2);
}

const appDir = resolve(appArg);
const mode = opt('--mode', 'world');
const shotsDir = opt('--shots', null) ? resolve(opt('--shots')) : null;
const thumbPath = opt('--thumb', null) ? resolve(opt('--thumb')) : null;

if (!existsSync(join(appDir, 'index.html'))) {
  console.error(`verify-threejs-game: missing ${join(appDir, 'index.html')}`);
  process.exit(1);
}
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

// ---------- 1. Locate a working Chrome/Chromium binary ----------
function isExecutableFile(p) {
  try {
    return Boolean(p) && existsSync(p) && statSync(p).isFile();
  } catch {
    return false;
  }
}

function findChrome() {
  if (isExecutableFile(process.env.CHROME_BIN)) return process.env.CHROME_BIN;
  const pathDirs = (process.env.PATH || '').split(':');
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    for (const d of pathDirs) {
      const candidate = join(d, name);
      if (isExecutableFile(candidate)) return candidate;
    }
  }
  for (const p of [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]) {
    if (isExecutableFile(p)) return p;
  }
  // Playwright browser cache fallback
  const pwRoot = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(pwRoot)) {
    const dirs = readdirSync(pwRoot)
      .filter((d) => /^chromium-\d+/.test(d))
      .sort()
      .reverse();
    for (const d of dirs) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = join(pwRoot, d, sub);
        if (isExecutableFile(candidate)) return candidate;
      }
    }
  }
  return null;
}

const CHROME = findChrome();
if (!CHROME) {
  console.error('verify-threejs-game: no working Chrome/Chromium found (set CHROME_BIN to override)');
  process.exit(2);
}

// ---------- 2. Serve apps/<slug>/ over ephemeral localhost HTTP ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

const server = createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];
  let relPath = decodeURIComponent(rawUrl === '/' ? '/index.html' : rawUrl);
  const safePath = normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = join(appDir, safePath);
  if (!filePath.startsWith(appDir) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  const ext = extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  res.end(readFileSync(filePath));
});

await new Promise((res) => server.listen(0, '127.0.0.1', res));
const baseUrl = `http://127.0.0.1:${server.address().port}/`;

// ---------- 3. Launch headless Chrome with SwiftShader WebGL ----------
const profileDir = mkdtempSync(join(tmpdir(), 'threejs-verify-'));
let chromeStderr = '';
const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-crash-reporter',
  '--password-store=basic',
  '--use-mock-keychain',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--no-first-run',
  '--no-default-browser-check',
  '--hide-scrollbars',
  '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=0',
  `--user-data-dir=${profileDir}`,
  'about:blank',
], {
  stdio: ['ignore', 'ignore', 'pipe'],
  env: {
    ...process.env,
    XDG_CONFIG_HOME: profileDir,
    XDG_CACHE_HOME: profileDir,
  },
});
chrome.stderr?.on('data', (chunk) => {
  if (chromeStderr.length < 4000) chromeStderr += chunk.toString();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null;
const cleanup = () => {
  try { ws?.close(); } catch {}
  try { chrome.kill('SIGKILL'); } catch {}
  try { server.closeAllConnections?.(); server.close(); } catch {}
  try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
};

const WATCHDOG = setTimeout(() => {
  console.error('verify-threejs-game: TIMEOUT (90s) — possible infinite loop or stalled WebGL frame');
  cleanup();
  process.exit(1);
}, 90000);

let port = null;
for (let i = 0; i < 120 && !port; i++) {
  await sleep(100);
  const f = join(profileDir, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').trim().split('\n')[0];
}
if (!port) {
  console.error(`verify-threejs-game: Chrome failed to start (${CHROME})`);
  if (chromeStderr.trim()) console.error(chromeStderr.trim().slice(0, 1200));
  clearTimeout(WATCHDOG);
  cleanup();
  process.exit(2);
}

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let seq = 0;
const pending = new Map();
const errors = [];
const warnings = [];
const networkFailures = [];
const waiters = [];

ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    errors.push(`PageException: ${d?.exception?.description || d?.text || 'unknown'}`);
  } else if (m.method === 'Runtime.consoleAPICalled') {
    const text = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (m.params.type === 'error') errors.push(`ConsoleError: ${text}`);
    else if (m.params.type === 'warning') warnings.push(text);
  } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    const u = m.params.entry.url || '';
    // Ignore optional Google Fonts offline failures if any, fail on local resources
    if (!u || u.startsWith(baseUrl)) {
      errors.push(`LogError: ${m.params.entry.text}${u ? ` (${u})` : ''}`);
    }
  } else if (m.method === 'Network.responseReceived') {
    const r = m.params.response;
    if (r.url.startsWith(baseUrl) && r.status >= 400) {
      networkFailures.push(`HTTP ${r.status}: ${r.url.slice(baseUrl.length)}`);
    }
  } else if (m.method === 'Network.loadingFailed') {
    if (m.params.type !== 'Font') {
      networkFailures.push(`NetworkFailed: ${m.params.errorText || 'unknown'}`);
    }
  }
  for (const w of [...waiters]) {
    if (w.method === m.method) {
      waiters.splice(waiters.indexOf(w), 1);
      w.resolve(m);
    }
  }
});

const send = (method, params = {}) => new Promise((res) => {
  const id = ++seq;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});

const once = (method, ms = 15000) => new Promise((resolveFn) => {
  const entry = { method, resolve: resolveFn };
  waiters.push(entry);
  setTimeout(() => {
    const idx = waiters.indexOf(entry);
    if (idx >= 0) waiters.splice(idx, 1);
    resolveFn(null);
  }, ms);
});

const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.result?.exceptionDetails) {
    throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  }
  return r.result?.result?.value;
};

async function setViewport(width, height, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile,
  });
  await sleep(250);
  await evalJs('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
}

async function waitFrames(n = 6) {
  await evalJs(`new Promise(resolve => {
    let k = ${n};
    function tick() { if (--k <= 0) resolve(true); else requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  })`);
}

async function pressKey(code, key) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: 0 });
  await sleep(30);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: 0 });
}

async function captureAndAnalyze(filename = null) {
  await waitFrames(4);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const b64 = shot.result?.data;
  if (!b64) throw new Error('Page.captureScreenshot returned no image data');
  if (filename && shotsDir) {
    writeFileSync(join(shotsDir, filename), Buffer.from(b64, 'base64'));
  }
  // Analyze rendered pixels inside Chrome via 2D canvas (zero external PNG libs!)
  const metrics = await evalJs(`(async () => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + ${JSON.stringify(b64)};
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const c = document.createElement('canvas');
    const sw = 160, sh = Math.max(90, Math.round(160 * img.height / img.width));
    c.width = sw; c.height = sh;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, sw, sh);
    const d = ctx.getImageData(0, 0, sw, sh).data;
    let sumL = 0, sumL2 = 0, darkPx = 0;
    const buckets = new Set();
    const n = sw * sh;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumL += lum;
      sumL2 += lum * lum;
      if (lum < 12) darkPx++;
      buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }
    const meanLum = sumL / n;
    const stdLum = Math.sqrt(Math.max(0, sumL2 / n - meanLum * meanLum));
    return {
      width: img.width,
      height: img.height,
      meanLum: Number(meanLum.toFixed(1)),
      stdLum: Number(stdLum.toFixed(1)),
      darkRatio: Number((darkPx / n).toFixed(3)),
      colorBuckets: buckets.size,
    };
  })()`);
  return { b64, metrics };
}

async function auditLayout(label, expectMobile = false) {
  return evalJs(`(() => {
    const issues = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    const vp = document.querySelector('meta[name="viewport"]');
    if (!vp) issues.push({ sev: 'high', msg: '${label}: missing <meta name="viewport">' });
    if (document.documentElement.scrollWidth > vw + 2) {
      issues.push({ sev: 'high', msg: '${label}: horizontal overflow scrollWidth=' + document.documentElement.scrollWidth + ' > innerWidth=' + vw });
    }
    const canvas = document.querySelector('canvas');
    if (!canvas) {
      issues.push({ sev: 'high', msg: '${label}: missing <canvas> element' });
    } else {
      const r = canvas.getBoundingClientRect();
      if (r.width < vw * 0.8 || r.height < vh * 0.45) {
        issues.push({ sev: 'high', msg: '${label}: canvas too small (' + Math.round(r.width) + 'x' + Math.round(r.height) + ' in ' + vw + 'x' + vh + ')' });
      }
    }
    // Check visible buttons/HUD chips stay within viewport and do not overlap
    const visibleEls = [...document.querySelectorAll('button, .hud-chip, .chip, [data-hud]')].filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4;
    });
    const rects = [];
    for (const el of visibleEls) {
      const r = el.getBoundingClientRect();
      const name = el.id || el.className || el.tagName;
      if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) {
        issues.push({ sev: 'high', msg: '${label}: clipped UI element "' + name + '" rect=(' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom) + ')' });
      }
      if (${expectMobile} && el.tagName === 'BUTTON' && (r.width < 34 || r.height < 34)) {
        issues.push({ sev: 'med', msg: '${label}: small mobile button "' + name + '" (' + Math.round(r.width) + 'x' + Math.round(r.height) + ')' });
      }
      for (const prev of rects) {
        // Ignore parent-child containment
        if (el.contains(prev.el) || prev.el.contains(el)) continue;
        const ox = Math.min(r.right, prev.r.right) - Math.max(r.left, prev.r.left);
        const oy = Math.min(r.bottom, prev.r.bottom) - Math.max(r.top, prev.r.top);
        if (ox > 4 && oy > 4) {
          issues.push({ sev: 'med', msg: '${label}: overlapping UI elements "' + prev.name + '" & "' + name + '"' });
        }
      }
      rects.push({ el, r, name });
    }
    return { viewport: vw + 'x' + vh, visibleControls: visibleEls.length, issues };
  })()`);
}

// ---------- 4. Execute verification flow ----------
const report = {
  mode,
  chrome: CHROME,
  checks: [],
  screenshots: [],
  failures: [],
  warnings: [],
};

const record = (name, ok, detail = '') => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}: ${detail}`);
};

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');

  await setViewport(1440, 900, false);
  const loaded = once('Page.loadEventFired', 15000);
  await send('Page.navigate', { url: baseUrl });
  await loaded;
  await sleep(600);
  await waitFrames(10);

  // Check canvas & WebGL rendering
  const canvasInfo = await evalJs(`(() => {
    const c = document.querySelector('canvas');
    if (!c) return { ok: false, reason: 'no canvas element' };
    const r = c.getBoundingClientRect();
    return { ok: r.width >= 300 && r.height >= 200, width: Math.round(r.width), height: Math.round(r.height) };
  })()`);
  record('canvas-present', canvasInfo.ok, `${canvasInfo.width || 0}x${canvasInfo.height || 0}`);

  // Capture initial frame (world / title)
  const firstShotName = mode === 'world' ? '01-world.png' : '01-title.png';
  const firstShot = await captureAndAnalyze(firstShotName);
  report.screenshots.push({ file: firstShotName, ...firstShot.metrics });

  // Non-blank / non-flat scene validation
  const richScene = firstShot.metrics.stdLum >= 8 && firstShot.metrics.colorBuckets >= 12 && firstShot.metrics.darkRatio < 0.92;
  record(
    'webgl-non-blank-lit',
    richScene,
    `meanLum=${firstShot.metrics.meanLum} stdLum=${firstShot.metrics.stdLum} colors=${firstShot.metrics.colorBuckets} darkRatio=${firstShot.metrics.darkRatio}`,
  );

  // Modes snake / gameplay / full require window.__GAME_DEBUG__
  if (mode !== 'world') {
    const hasDebug = await evalJs('Boolean(window.__GAME_DEBUG__ && typeof window.__GAME_DEBUG__.getState === "function")');
    record('debug-bridge', hasDebug, hasDebug ? 'window.__GAME_DEBUG__ ready' : 'missing window.__GAME_DEBUG__ contract');

    if (hasDebug) {
      const s0 = await evalJs('window.__GAME_DEBUG__.getState()');
      record('initial-state', Boolean(s0 && s0.phase), `phase=${s0?.phase} grid=${s0?.gridSize}`);

      // Start game
      await evalJs('window.__GAME_DEBUG__.startGame()');
      await waitFrames(6);
      const sPlay = await evalJs('window.__GAME_DEBUG__.getState()');
      record('start-play', sPlay.phase === 'PLAY', `phase=${sPlay.phase} len=${sPlay.length} head=(${sPlay.head?.x},${sPlay.head?.z})`);

      const playShot = await captureAndAnalyze('02-play-start.png');
      report.screenshots.push({ file: '02-play-start.png', ...playShot.metrics });

      // Advance movement & verify snake moves
      const hBefore = sPlay.head;
      await evalJs('window.__GAME_DEBUG__.stepTicks(2)');
      await waitFrames(4);
      const sMoved = await evalJs('window.__GAME_DEBUG__.getState()');
      const moved = sMoved.head.x !== hBefore.x || sMoved.head.z !== hBefore.z;
      record('snake-moves', moved, `(${hBefore.x},${hBefore.z}) -> (${sMoved.head.x},${sMoved.head.z})`);

      // Gameplay eat + pause + collision + restart checks
      if (mode === 'gameplay' || mode === 'full') {
        const beforeEat = await evalJs('window.__GAME_DEBUG__.getState()');
        // Place fruit directly 1 cell ahead in current travel direction
        const tx = beforeEat.head.x + beforeEat.direction.x;
        const tz = beforeEat.head.z + beforeEat.direction.z;
        const inBounds = tx >= 0 && tx < beforeEat.gridSize && tz >= 0 && tz < beforeEat.gridSize;
        if (inBounds) {
          await evalJs(`window.__GAME_DEBUG__.setFruitCell(${tx}, ${tz})`);
          await evalJs('window.__GAME_DEBUG__.stepTicks(1)');
          await waitFrames(5);
          const afterEat = await evalJs('window.__GAME_DEBUG__.getState()');
          record(
            'eat-and-grow',
            afterEat.score > beforeEat.score && afterEat.length > beforeEat.length,
            `score ${beforeEat.score}->${afterEat.score}, length ${beforeEat.length}->${afterEat.length}`,
          );
        } else {
          record('eat-and-grow', false, `snake head too close to wall at (${beforeEat.head.x},${beforeEat.head.z})`);
        }

        // Test keyboard turn + pause/resume
        await evalJs('window.__GAME_DEBUG__.togglePause()');
        const sPaused = await evalJs('window.__GAME_DEBUG__.getState()');
        await sleep(250);
        const sPausedAfter = await evalJs('window.__GAME_DEBUG__.getState()');
        const pauseWorks = sPaused.phase === 'PAUSE' && sPausedAfter.head.x === sPaused.head.x && sPausedAfter.head.z === sPaused.head.z;
        record('pause-freezes-sim', pauseWorks, `phase=${sPaused.phase}`);
        await evalJs('window.__GAME_DEBUG__.togglePause()');
        await waitFrames(2);
      }

      // Grown snake & close-up hero visual shots
      const hasDemo = await evalJs('typeof window.__GAME_DEBUG__.growToDemo === "function"');
      if (hasDemo) {
        await evalJs('window.__GAME_DEBUG__.growToDemo(14)');
        await waitFrames(6);
        const grownShot = await captureAndAnalyze('03-play-grown.png');
        report.screenshots.push({ file: '03-play-grown.png', ...grownShot.metrics });

        // Capture showcase thumbnail from clean grown gameplay view if requested
        if (thumbPath) {
          await setViewport(800, 500, false);
          await evalJs(`(() => {
            document.body.dataset.thumbCapture = '1';
            for (const el of document.querySelectorAll('#hud, .hud, header, [data-hud], .mobile-controls')) {
              el.dataset.prevDisplay = el.style.display;
              el.style.display = 'none';
            }
          })()`);
          await waitFrames(5);
          const tShot = await send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(thumbPath, Buffer.from(tShot.result.data, 'base64'));
          await evalJs(`(() => {
            delete document.body.dataset.thumbCapture;
            for (const el of document.querySelectorAll('#hud, .hud, header, [data-hud], .mobile-controls')) {
              el.style.display = el.dataset.prevDisplay || '';
            }
          })()`);
          await setViewport(1440, 900, false);
          record('thumb-captured', existsSync(thumbPath), thumbPath);
        }

        const hasCam = await evalJs('typeof window.__GAME_DEBUG__.setCameraPreset === "function"');
        if (hasCam) {
          await evalJs('window.__GAME_DEBUG__.setCameraPreset("closeup")');
          await waitFrames(6);
          const closeShot = await captureAndAnalyze('04-closeup-hero.png');
          report.screenshots.push({ file: '04-closeup-hero.png', ...closeShot.metrics });
          await evalJs('window.__GAME_DEBUG__.setCameraPreset("default")');
          await waitFrames(4);
        }
      }

      if (mode === 'gameplay' || mode === 'full') {
        // Drive snake into wall to verify GAMEOVER transition
        await evalJs('window.__GAME_DEBUG__.restartGame()');
        await waitFrames(2);
        const sOver = await evalJs(`(() => {
          for (let i = 0; i < 30; i++) {
            const st = window.__GAME_DEBUG__.getState();
            if (st.phase === 'GAMEOVER') return st;
            window.__GAME_DEBUG__.stepTicks(1);
          }
          return window.__GAME_DEBUG__.getState();
        })()`);
        record('wall-gameover', sOver.phase === 'GAMEOVER', `phase=${sOver.phase}`);
        await waitFrames(5);
        const overShot = await captureAndAnalyze('05-gameover.png');
        report.screenshots.push({ file: '05-gameover.png', ...overShot.metrics });

        // Restart clean check
        await evalJs('window.__GAME_DEBUG__.restartGame()');
        await waitFrames(4);
        const sRestart = await evalJs('window.__GAME_DEBUG__.getState()');
        record('restart-clean', sRestart.phase === 'PLAY' && sRestart.score === 0, `phase=${sRestart.phase} score=${sRestart.score}`);
      }

      if (mode === 'full') {
        // 5x Restart leak check
        const baseMem = await evalJs('window.__GAME_DEBUG__.getState()');
        for (let cycle = 0; cycle < 5; cycle++) {
          await evalJs('window.__GAME_DEBUG__.restartGame(); window.__GAME_DEBUG__.stepTicks(4);');
          await waitFrames(2);
        }
        const afterMem = await evalJs('window.__GAME_DEBUG__.getState()');
        const geoDelta = (afterMem.geometries ?? 0) - (baseMem.geometries ?? 0);
        const texDelta = (afterMem.textures ?? 0) - (baseMem.textures ?? 0);
        record(
          'restart-no-gpu-leak',
          geoDelta <= 2 && texDelta <= 2,
          `geometries ${baseMem.geometries}->${afterMem.geometries} (Δ${geoDelta}), textures ${baseMem.textures}->${afterMem.textures} (Δ${texDelta}), drawCalls=${afterMem.drawCalls}`,
        );

        // Desktop layout audit
        await evalJs('window.__GAME_DEBUG__.restartGame()');
        await waitFrames(4);
        const deskAudit = await auditLayout('desktop-1440', false);
        const deskBad = deskAudit.issues.filter((i) => i.sev === 'high' || i.sev === 'med');
        record('hud-desktop-layout', deskBad.length === 0, deskBad.length ? deskBad.map((i) => i.msg).join('; ') : `clean (${deskAudit.visibleControls} controls)`);

        // Mobile 390x844 layout audit + screenshot
        await setViewport(390, 844, true);
        await waitFrames(6);
        const mobShot = await captureAndAnalyze('06-mobile.png');
        report.screenshots.push({ file: '06-mobile.png', ...mobShot.metrics });
        const mobAudit = await auditLayout('mobile-390', true);
        const mobBad = mobAudit.issues.filter((i) => i.sev === 'high' || i.sev === 'med');
        record('hud-mobile-layout', mobBad.length === 0, mobBad.length ? mobBad.map((i) => i.msg).join('; ') : `clean (${mobAudit.visibleControls} controls)`);

        // Test keyboard input via CDP on desktop
        await setViewport(1440, 900, false);
        await evalJs('window.__GAME_DEBUG__.restartGame()');
        await pressKey('ArrowUp', 'ArrowUp');
        await evalJs('window.__GAME_DEBUG__.stepTicks(1)');
        const sKey = await evalJs('window.__GAME_DEBUG__.getState()');
        record('keyboard-input-turn', sKey.direction.z === -1, `dir=(${sKey.direction.x},${sKey.direction.z})`);
      }
    }
  }

  record('zero-console-errors', errors.length === 0, errors.length ? errors.join(' | ') : '0 errors');
  record('zero-network-errors', networkFailures.length === 0, networkFailures.length ? networkFailures.join(' | ') : '0 network errors');
  report.warnings = warnings.slice(0, 10);
} catch (err) {
  report.failures.push(`HarnessException: ${err.message}`);
} finally {
  clearTimeout(WATCHDOG);
  cleanup();
}

// ---------- 5. Print structured report ----------
console.log(`\n=== verify-threejs-game (${mode}) ===`);
for (const c of report.checks) {
  console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
}
if (report.screenshots.length) {
  console.log('Screenshots:');
  for (const s of report.screenshots) {
    console.log(`  - ${shotsDir ? join(shotsDir, s.file) : s.file} (${s.width}x${s.height}, meanLum=${s.meanLum}, stdLum=${s.stdLum}, colors=${s.colorBuckets})`);
  }
}
if (report.warnings.length) {
  console.log(`Console warnings (${report.warnings.length}): ${report.warnings[0]}`);
}
if (report.failures.length) {
  console.error(`\nFAILED (${report.failures.length} failure(s)):`);
  for (const f of report.failures) console.error(`  * ${f}`);
  process.exit(1);
}
console.log('\nALL CHECKS PASSED.');
process.exit(0);
