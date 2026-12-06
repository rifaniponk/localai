// Serpent Grove 3D — procedural canvas PBR texture maps (zero external images).
// Albedo maps are sRGB; bump/roughness maps stay linear (Three.js r160 rule).
import * as THREE from 'three';

const cache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTexture(size, draw, { srgb = false, repeat = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size, mulberry32(size * 7919 + draw.toString().length));
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

function cached(key, factory) {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key);
}

// Call once after the renderer exists so ground maps stay crisp at angles.
export function applyAnisotropy(renderer) {
  const max = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const tex of cache.values()) {
    if (Array.isArray(tex)) tex.forEach((t) => (t.anisotropy = max));
    else tex.anisotropy = max;
  }
}

// ---- Mossy meadow grass tile ------------------------------------------------

function drawGrassAlbedo(ctx, s, rand) {
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#6ba04b');
  g.addColorStop(1, '#5c9243');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 170; i++) {
    const x = rand() * s, y = rand() * s, r = 4 + rand() * 22;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(88,140,66,0.16)' : 'rgba(152,198,112,0.13)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < 950; i++) {
    const x = rand() * s, y = rand() * s;
    const len = 3 + rand() * 5;
    const a = -Math.PI / 2 + (rand() - 0.5) * 0.9;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(58,104,48,0.35)' : 'rgba(180,216,130,0.30)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
  }
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = 'rgba(96,78,52,0.18)';
    ctx.fillRect(rand() * s, rand() * s, 1.6, 1.6);
  }
  // Tile seam bevel: dark groove + soft inner highlight keeps the grid readable.
  ctx.strokeStyle = 'rgba(38,60,32,0.55)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, s - 6, s - 6);
  ctx.strokeStyle = 'rgba(216,238,172,0.30)'; ctx.lineWidth = 2; ctx.strokeRect(9, 9, s - 18, s - 18);
}

function drawGrassBump(ctx, s, rand) {
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);
  ctx.lineWidth = 1;
  for (let i = 0; i < 950; i++) {
    const x = rand() * s, y = rand() * s;
    const len = 3 + rand() * 5;
    const a = -Math.PI / 2 + (rand() - 0.5) * 0.9;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(40,40,40,0.5)' : 'rgba(220,220,220,0.5)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,20,20,0.9)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, s - 6, s - 6);
}

function drawGrassRough(ctx, s, rand) {
  ctx.fillStyle = '#d9d9d9'; // ~0.85 roughness
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(200,200,200,0.35)' : 'rgba(240,240,240,0.3)';
    ctx.beginPath(); ctx.arc(rand() * s, rand() * s, 3 + rand() * 14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(245,245,245,0.8)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, s - 6, s - 6);
}

export function grassMaps() {
  return cached('grass', () => ({
    map: makeTexture(256, drawGrassAlbedo, { srgb: true }),
    bumpMap: makeTexture(256, drawGrassBump),
    roughnessMap: makeTexture(256, drawGrassRough),
  }));
}

// ---- Carved warm limestone ---------------------------------------------------

function drawStoneAlbedo(ctx, s, rand) {
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#bda67c');
  g.addColorStop(1, '#a9926a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    const v = rand();
    ctx.fillStyle = v < 0.5 ? 'rgba(150,134,102,0.20)' : 'rgba(228,216,186,0.18)';
    ctx.fillRect(rand() * s, rand() * s, 1 + rand() * 3, 1 + rand() * 3);
  }
  // Hairline cracks
  ctx.lineWidth = 1;
  for (let c = 0; c < 5; c++) {
    let x = rand() * s, y = rand() * s;
    ctx.strokeStyle = 'rgba(92,80,60,0.5)';
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let i = 0; i < 7; i++) {
      x += (rand() - 0.5) * 34; y += (rand() - 0.5) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Mossy edge tint
  for (let i = 0; i < 46; i++) {
    const edge = Math.floor(rand() * 4);
    const t = rand() * s;
    const x = edge === 0 ? t : edge === 1 ? s - rand() * 26 : rand() * 26;
    const y = edge === 2 ? t : edge === 3 ? s - rand() * 26 : rand() * 26;
    ctx.fillStyle = 'rgba(98,134,72,0.22)';
    ctx.beginPath(); ctx.arc(x, y, 3 + rand() * 9, 0, Math.PI * 2); ctx.fill();
  }
  // Recessed mortar bevel
  ctx.strokeStyle = 'rgba(74,64,46,0.6)'; ctx.lineWidth = 7; ctx.strokeRect(3.5, 3.5, s - 7, s - 7);
  ctx.strokeStyle = 'rgba(238,228,200,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(10, 10, s - 20, s - 20);
}

function drawStoneBump(ctx, s, rand) {
  ctx.fillStyle = '#8a8a8a';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) {
    const v = rand();
    ctx.fillStyle = v < 0.5 ? 'rgba(70,70,70,0.3)' : 'rgba(200,200,200,0.3)';
    ctx.fillRect(rand() * s, rand() * s, 1 + rand() * 3, 1 + rand() * 3);
  }
  ctx.strokeStyle = 'rgba(30,30,30,0.9)'; ctx.lineWidth = 7; ctx.strokeRect(3.5, 3.5, s - 7, s - 7);
}

export function stoneMaps() {
  return cached('stone', () => ({
    map: makeTexture(256, drawStoneAlbedo, { srgb: true }),
    bumpMap: makeTexture(256, drawStoneBump),
  }));
}

// ---- Iridescent emerald-jade snake scales ------------------------------------

function drawScaleAlbedo(ctx, s, rand) {
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#2e8556');
  g.addColorStop(1, '#1c5a38');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const w = 32, h = 26;
  for (let row = -1; row * h < s + h; row++) {
    for (let col = -1; col * w < s + w; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0);
      const cy = row * h + h / 2;
      const rg = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, w * 0.62);
      rg.addColorStop(0, '#4cb87c');
      rg.addColorStop(0.65, '#2e8a57');
      rg.addColorStop(1, '#15452b');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.62);
      ctx.lineTo(cx + w * 0.52, cy);
      ctx.lineTo(cx, cy + h * 0.62);
      ctx.lineTo(cx - w * 0.52, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,40,26,0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  // Delicate golden dorsal-fleck accents
  for (let i = 0; i < 26; i++) {
    const x = rand() * s, y = rand() * s, r = 1.5 + rand() * 2.4;
    ctx.fillStyle = 'rgba(232,196,102,0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y);
    ctx.closePath(); ctx.fill();
  }
}

function drawScaleBump(ctx, s) {
  ctx.fillStyle = '#282828';
  ctx.fillRect(0, 0, s, s);
  const w = 32, h = 26;
  for (let row = -1; row * h < s + h; row++) {
    for (let col = -1; col * w < s + w; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0);
      const cy = row * h + h / 2;
      const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.6);
      rg.addColorStop(0, '#c9c9c9');
      rg.addColorStop(0.7, '#6a6a6a');
      rg.addColorStop(1, '#1a1a1a');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.62);
      ctx.lineTo(cx + w * 0.52, cy);
      ctx.lineTo(cx, cy + h * 0.62);
      ctx.lineTo(cx - w * 0.52, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawScaleRough(ctx, s) {
  ctx.fillStyle = '#8c8c8c'; // matte seams ~0.55
  ctx.fillRect(0, 0, s, s);
  const w = 32, h = 26;
  for (let row = -1; row * h < s + h; row++) {
    for (let col = -1; col * w < s + w; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0);
      const cy = row * h + h / 2;
      const rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.55);
      rg.addColorStop(0, '#565656'); // glossy scale tops ~0.34
      rg.addColorStop(1, '#8c8c8c');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.62);
      ctx.lineTo(cx + w * 0.52, cy);
      ctx.lineTo(cx, cy + h * 0.62);
      ctx.lineTo(cx - w * 0.52, cy);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function scaleMaps() {
  return cached('scales', () => ({
    map: makeTexture(256, drawScaleAlbedo, { srgb: true, repeat: [3, 1] }),
    bumpMap: makeTexture(256, drawScaleBump, { repeat: [3, 1] }),
    roughnessMap: makeTexture(256, drawScaleRough, { repeat: [3, 1] }),
  }));
}

// ---- Fierce viper eye (amber iris, vertical slit pupil, catchlight) --------------
// Painted for a sphere with planar front-projection UVs: canvas center = eye apex.
// The slit runs vertically in world space after +PI/2 X rotation aligns dome to +Z.

function drawViperEye(ctx, s) {
  const cx = s / 2, cy = s / 2;
  // Dark base (sclera reads as deep shadowed socket skin).
  ctx.fillStyle = '#131a10';
  ctx.fillRect(0, 0, s, s);
  // Soft mossy-amber halo bleeding into the socket.
  let rg = ctx.createRadialGradient(cx, cy, s * 0.18, cx, cy, s * 0.5);
  rg.addColorStop(0, 'rgba(214,140,36,0.55)');
  rg.addColorStop(0.7, 'rgba(120,80,24,0.22)');
  rg.addColorStop(1, 'rgba(19,26,16,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, s, s);
  // Molten amber-gold iris disc — centered at canvas center for planar UV projection.
  const irisR = s * 0.34;
  rg = ctx.createRadialGradient(cx - irisR * 0.2, cy - irisR * 0.25, irisR * 0.1, cx, cy, irisR);
  rg.addColorStop(0, '#ffd76a');
  rg.addColorStop(0.45, '#f0a52e');
  rg.addColorStop(0.8, '#b45f10');
  rg.addColorStop(1, '#6e3406');
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.arc(cx, cy, irisR, 0, Math.PI * 2); ctx.fill();
  // Radial fibers.
  const rand = mulberry32(s * 7919 + 4242);
  ctx.lineWidth = s * 0.008;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + rand() * 0.05;
    const r0 = irisR * (0.16 + rand() * 0.1);
    const r1 = irisR * (0.78 + rand() * 0.2);
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(90,44,6,0.5)' : 'rgba(255,214,120,0.4)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  // Dark outer limbal ring.
  ctx.strokeStyle = '#241203';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath(); ctx.arc(cx, cy, irisR * 0.97, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,30,6,0.8)';
  ctx.lineWidth = s * 0.015;
  ctx.beginPath(); ctx.arc(cx, cy, irisR * 0.86, 0, Math.PI * 2); ctx.stroke();
  // Razor vertical slit pupil (vertical on canvas = vertical in world after rotation).
  const pw = s * 0.055, ph = irisR * 1.5;
  const pg = ctx.createLinearGradient(cx - pw, cy, cx + pw, cy);
  pg.addColorStop(0, '#000000');
  pg.addColorStop(0.5, '#0a0704');
  pg.addColorStop(1, '#000000');
  ctx.fillStyle = pg;
  ctx.beginPath();
  // Lens-shaped slit: pointed top and bottom, wide middle.
  ctx.moveTo(cx, cy - ph);
  ctx.quadraticCurveTo(cx + pw * 1.6, cy, cx, cy + ph);
  ctx.quadraticCurveTo(cx - pw * 1.6, cy, cx, cy - ph);
  ctx.closePath();
  ctx.fill();
  // Crisp white specular catchlight (upper-left of the eye).
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(cx - irisR * 0.38, cy - irisR * 0.42, s * 0.045, s * 0.065, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.3, cy + irisR * 0.45, s * 0.018, 0, Math.PI * 2);
  ctx.fill();
}

export function viperEyeTexture() {
  return cached('viperEye', () => makeTexture(256, drawViperEye, { srgb: true }));
}

// ---- Warm ivory-sage chin scales (lower jaw / throat) ----------------------------

function drawChinScaleAlbedo(ctx, s) {
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#d9d4b2');
  g.addColorStop(1, '#b8bd96');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const w = 32, h = 26;
  for (let row = -1; row * h < s + h; row++) {
    for (let col = -1; col * w < s + w; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0);
      const cy = row * h + h / 2;
      const rg = ctx.createRadialGradient(cx, cy - 3, 2, cx, cy, w * 0.62);
      rg.addColorStop(0, '#efeccb');
      rg.addColorStop(0.65, '#d3cfa8');
      rg.addColorStop(1, '#9aa077');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.62);
      ctx.lineTo(cx + w * 0.52, cy);
      ctx.lineTo(cx, cy + h * 0.62);
      ctx.lineTo(cx - w * 0.52, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(96,100,70,0.6)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}

export function chinScaleMaps() {
  return cached('chinScales', () => ({
    map: makeTexture(256, drawChinScaleAlbedo, { srgb: true, repeat: [3, 1] }),
  }));
}

// ---- Orchard apple skin -------------------------------------------------------

function drawAppleAlbedo(ctx, s, rand) {
  const g = ctx.createRadialGradient(s * 0.4, s * 0.35, s * 0.1, s * 0.5, s * 0.5, s * 0.75);
  g.addColorStop(0, '#e05548');
  g.addColorStop(1, '#b02733');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(240,110,80,0.20)' : 'rgba(140,26,38,0.22)';
    ctx.beginPath(); ctx.arc(rand() * s, rand() * s, 3 + rand() * 10, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(244,222,150,0.28)';
    ctx.fillRect(rand() * s, rand() * s, 1.4, 1.4);
  }
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const x = rand() * s;
    ctx.strokeStyle = 'rgba(255,150,110,0.10)';
    ctx.beginPath(); ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 20, s / 2, x + (rand() - 0.5) * 12, s);
    ctx.stroke();
  }
}

export function appleMaps() {
  return cached('apple', () => ({
    map: makeTexture(128, drawAppleAlbedo, { srgb: true }),
  }));
}

// ---- Tree bark ----------------------------------------------------------------

function drawBarkAlbedo(ctx, s, rand) {
  ctx.fillStyle = '#7a5a3d';
  ctx.fillRect(0, 0, s, s);
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const x = rand() * s;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(58,40,26,0.5)' : 'rgba(158,124,88,0.4)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    let cx = x;
    for (let y = 0; y <= s; y += 16) {
      cx += (rand() - 0.5) * 7;
      ctx.lineTo(cx, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(96,132,72,0.16)';
    ctx.beginPath(); ctx.arc(rand() * s, rand() * s, 2 + rand() * 6, 0, Math.PI * 2); ctx.fill();
  }
}

export function barkMaps() {
  return cached('bark', () => ({
    map: makeTexture(128, drawBarkAlbedo, { srgb: true }),
  }));
}