#!/usr/bin/env node
// Static repo & Three.js r160 contract validator for localai 3D games.
// Usage: node check-repo-contract.mjs apps/<slug> [--live]
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const appArg = args.find((a) => !a.startsWith('-'));
const requireLive = args.includes('--live');

if (!appArg) {
  console.error('Usage: node check-repo-contract.mjs apps/<slug> [--live]');
  process.exit(2);
}

const appDir = resolve(appArg);
const slug = basename(appDir);
const repoRoot = resolve(appDir, '../..');
const errors = [];
const warnings = [];

const fail = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

if (!existsSync(appDir) || !statSync(appDir).isDirectory()) {
  fail(`App directory does not exist: ${appDir}`);
} else {
  // 1. Validate app.json
  const appJsonPath = join(appDir, 'app.json');
  if (!existsSync(appJsonPath)) {
    fail('Missing apps/<slug>/app.json');
  } else {
    try {
      const m = JSON.parse(readFileSync(appJsonPath, 'utf8'));
      for (const field of ['name', 'slug', 'description', 'stack', 'model', 'status', 'created']) {
        if (!m[field]) fail(`app.json missing required field "${field}"`);
      }
      if (m.slug !== slug) fail(`app.json slug "${m.slug}" !== folder "${slug}"`);
      if (typeof m.model === 'string' && /replace-me/i.test(m.model)) {
        fail(`app.json model still has placeholder value: "${m.model}"`);
      }
      if (m.build !== '' && m.build !== undefined) {
        warn(`app.json build is "${m.build}" (expected "" for static vendored Three.js app)`);
      }
      if (requireLive) {
        if (m.status !== 'live') fail(`--live check failed: app.json status is "${m.status}", expected "live"`);
        const thumbName = m.thumb || 'thumb.png';
        const thumbPath = join(appDir, thumbName);
        if (!existsSync(thumbPath)) {
          fail(`--live check failed: missing thumbnail ${thumbName}`);
        } else {
          const buf = readFileSync(thumbPath);
          const isPng = buf.length > 5000 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
          if (!isPng) fail(`Thumbnail ${thumbName} is not a valid non-trivial PNG (${buf.length} bytes)`);
        }
      }
    } catch (e) {
      fail(`app.json is invalid JSON: ${e.message}`);
    }
  }

  // 2. Validate vendored Three.js r160
  const threePath = join(appDir, 'js/vendor/three.module.js');
  if (!existsSync(threePath)) {
    fail('Missing vendored Three.js at js/vendor/three.module.js (copy from apps/math-survivor3/js/vendor/)');
  }

  // 3. Validate index.html (if present; M0 may only have scaffold)
  const indexPath = join(appDir, 'index.html');
  if (existsSync(indexPath)) {
    const html = readFileSync(indexPath, 'utf8');
    if (!/meta[^>]+name=["']viewport["']/i.test(html)) {
      fail('index.html missing <meta name="viewport" ...>');
    }
    if (!/three\.module\.js/.test(html)) {
      fail('index.html missing importmap referencing ./js/vendor/three.module.js');
    }
    // Check relative script/link local targets exist
    const refs = [...html.matchAll(/(?:src|href)=["'](\.\/[^"'?#]+)["']/g)].map((m) => m[1]);
    for (const ref of refs) {
      const target = join(appDir, ref);
      if (!existsSync(target)) fail(`index.html references missing local file: ${ref}`);
    }
  } else if (requireLive) {
    fail('Missing index.html');
  }

  // 4. Scan JS files for deprecated Three.js APIs or external CDN imports
  const walkJs = (dir, out = []) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'vendor' || ent.name === 'node_modules') continue;
        walkJs(full, out);
      } else if (/\.(m?js)$/.test(ent.name)) {
        out.push(full);
      }
    }
    return out;
  };

  const bannedPatterns = [
    { re: /\boutputEncoding\b/, msg: 'Deprecated Three.js API: use outputColorSpace = THREE.SRGBColorSpace (r160)' },
    { re: /\bsRGBEncoding\b/, msg: 'Deprecated Three.js API: use THREE.SRGBColorSpace (r160)' },
    { re: /\bphysicallyCorrectLights\b/, msg: 'Removed Three.js API: physicallyCorrectLights is default in r160' },
    { re: /\bTHREE\.Geometry\b/, msg: 'Removed Three.js API: use BufferGeometry in r160' },
    { re: /\bTHREE\.Face3\b/, msg: 'Removed Three.js API: Face3 was removed before r160' },
    { re: /from\s+['"]https?:\/\//, msg: 'External CDN module import forbidden; use local ./js/vendor/ importmap' },
  ];

  for (const file of walkJs(appDir)) {
    const src = readFileSync(file, 'utf8');
    const rel = file.slice(appDir.length + 1);
    for (const { re, msg } of bannedPatterns) {
      if (re.test(src)) fail(`${rel}: ${msg}`);
    }
    if (/\.test\.m?js$/.test(rel)) {
      fail(`Test file leaked into publishable app folder: ${rel} (keep tests under .dsh/loops/${slug}/tests/)`);
    }
  }

  // 5. Ensure no loop state/artifact files leaked into apps/<slug>/
  for (const forbidden of ['STATE.json', 'LEDGER.md', 'SPEC.md', 'LOOP.md', 'shots', 'node_modules']) {
    if (existsSync(join(appDir, forbidden))) {
      fail(`Non-app artifact found inside apps/${slug}/: ${forbidden} (keep under .dsh/loops/${slug}/)`);
    }
  }

  // 6. Verify build-manifest.mjs accepts all apps cleanly
  const buildManifest = join(repoRoot, 'scripts/build-manifest.mjs');
  if (requireLive && existsSync(buildManifest)) {
    try {
      execFileSync(process.execPath, [buildManifest], { cwd: repoRoot, stdio: 'pipe' });
    } catch (e) {
      fail(`scripts/build-manifest.mjs failed: ${e.stderr?.toString() || e.message}`);
    }
  }
}

if (warnings.length) {
  for (const w of warnings) console.log(`[WARN] ${w}`);
}
if (errors.length) {
  console.error(`check-repo-contract FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`check-repo-contract PASSED for apps/${slug}${requireLive ? ' (--live)' : ''}`);
