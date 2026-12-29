import * as THREE from 'three';
import { rng, noise, clamp, lerp } from './util.js';

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function canvasTex(cv, alpha = false) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = alpha ? THREE.NearestFilter : THREE.NearestMipmapNearestFilter; t.generateMipmaps = !alpha;
  return t;
}
function paint(w, h, fn, seed = 1) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), im = g.createImageData(w, h), r = rng(seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y, r), i = (y * w + x) * 4; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3] ?? 255; }
  g.putImageData(im, 0, 0); return cv;
}
const step = (v, n) => Math.floor(clamp(v, 0, 0.999) * n) / (n - 1);

export function makeTextures() {
  const T = {};
  // planches : 4 lames horizontales, joints sombres et clous
  T.plank = canvasTex(paint(32, 32, (x, y, r) => {
    const row = y >> 3, j = (x + row * 13) % 32, e = y % 8;
    let c = mixc(hex(0xa8713f), hex(0xd49a5c), step(noise(x * 0.18 + row * 9, y * 1.4) * 0.8 + r() * 0.2, 4));
    c = mixc(c, hex(0x8a5a33), [0, 0.25, 0.1, 0.35][row]);
    if (e === 7 || j === 0) c = hex(0x5a371f); else if (e === 0) c = mixc(c, [255, 225, 170], 0.25);
    if ((j === 2 || j === 30) && e === 3) c = hex(0x3d2616);
    return c;
  }, 3));
  T.bark = canvasTex(paint(32, 32, (x, y, r) => {
    const n = noise(x * 0.7, y * 0.16) * 0.75 + r() * 0.25;
    return mixc(hex(0x4d3222), hex(0x9a6b42), step(n, 4));
  }, 5));
  // tronc de palmier : anneaux d'ecailles comme sur l'image de reference
  T.palm = canvasTex(paint(32, 32, (x, y, r) => {
    const row = y >> 3, e = y % 8, k = (x + (row & 1) * 4) % 8;
    let c = mixc(hex(0x7c5434), hex(0xc39058), step(1 - e / 9 + r() * 0.18 - (k === 0 ? 0.35 : 0), 5));
    if (e === 7) c = hex(0x4a2f1c); if (e === 0 && k > 1) c = hex(0xddae74);
    return c;
  }, 7));
  T.thatch = canvasTex(paint(32, 32, (x, y, r) => {
    const e = (y + Math.floor(noise(x * 0.8, 3) * 5)) % 11, n = noise(x * 1.1, y * 0.12);
    let c = mixc(hex(0xa87f34), hex(0xf0ca68), step(n * 0.7 + r() * 0.2 + (1 - e / 11) * 0.2, 5));
    if (e === 10) c = hex(0x72501f); return c;
  }, 9));
  T.brick = canvasTex(paint(32, 32, (x, y, r) => {
    const row = y >> 3, bx = (x + (row & 1) * 8) % 16, id = Math.floor((x + (row & 1) * 8) / 16) % 2 + row * 3;
    if (y % 8 === 7 || bx === 0) return hex(0x3f4654);
    let c = mixc(hex(0x6f7a8c), hex(0xa7b3c0), step(noise(id * 7.7, row) * 0.7 + r() * 0.3, 4));
    if (y % 8 === 0) c = mixc(c, [225, 235, 240], 0.35); return c;
  }, 11));
  T.rock = canvasTex(paint(32, 32, (x, y, r) => {
    const n = noise(x * 0.25, y * 0.25) * 0.65 + r() * 0.35;
    return mixc(hex(0x9aa0ad), [255, 255, 255], step(n, 4));
  }, 13));
  T.grain = canvasTex(paint(16, 16, (x, y, r) => { const v = 205 + step(r(), 4) * 50; return [v, v, v]; }, 15));
  T.weave = canvasTex(paint(16, 16, (x, y, r) => { const v = ((x >> 1) + (y >> 1)) & 1 ? 252 : 236; return [v - r() * 10, v - r() * 10, v - r() * 10]; }, 16));

  // palme : nervure centrale + folioles
  { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d'), r = rng(21);
    for (let i = 1; i < 63; i += 1) {
      const len = Math.sin(Math.min(1, (i + 7) / 62) * Math.PI * 0.94) * 14 + 1.5;
      if (i % 4 === 3) continue;
      for (const s of [-1, 1]) for (let k = 0; k < len; k++) {
        const x = Math.round(i + k * 0.55), y = 16 + s * k; if (x > 63) break;
        const sh = clamp(k / 15 + r() * 0.3 - (i % 4 === 2 ? 0.3 : 0));
        const c = mixc(hex(0x237a2c), hex(0x9be84a), step(sh, 5));
        g.fillStyle = `rgb(${c.map(Math.round)})`; g.fillRect(x, y - (s < 0 ? 1 : 0), 1, 1);
      }
    }
    g.fillStyle = '#c8d860'; g.fillRect(0, 15, 60, 2); T.frond = canvasTex(cv, true); }

  // touffes de feuilles
  const leafCard = (seed, dark, light, berry) => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d'), r = rng(seed);
    for (let i = 0; i < 80; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 13, x = Math.round(16 + Math.cos(a) * d), y = Math.round(16 + Math.sin(a) * d);
      const c = mixc(hex(dark), hex(light), step(clamp(0.8 - y / 36 + r() * 0.35 - 0.05 + i / 400), 5)); g.fillStyle = `rgb(${c.map(Math.round)})`;
      g.fillRect(x - 2, y, 4, 2); g.fillRect(x - 1, y - 1, 3, 4); }
    if (berry) for (let i = 0; i < 9; i++) { const x = 6 + r() * 19 | 0, y = 7 + r() * 18 | 0; g.fillStyle = '#b3123f'; g.fillRect(x, y, 3, 3); g.fillStyle = '#ff6d8a'; g.fillRect(x, y, 1, 1); }
    return canvasTex(cv, true); };
  T.leaf = leafCard(31, 0x1e6b2e, 0x7fd63f); T.bush = leafCard(33, 0x1f7a34, 0x8ee04a); T.berry = leafCard(33, 0x1f7a34, 0x8ee04a, true);
  // plantes en croix
  const plant = (fn) => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; fn(cv.getContext('2d')); return canvasTex(cv, true); };
  const stalks = (g, n, cols, h, seed, spread = 11) => { const r = rng(seed); for (let i = 0; i < n; i++) { const s = (r() * 2 - 1) * spread, H = h * (0.6 + r() * 0.4); for (let k = 0; k < H; k++) { const t = k / H; g.fillStyle = cols[Math.min(cols.length - 1, Math.floor(t * cols.length))]; g.fillRect(Math.round(16 + s * t * t + s * 0.15), 31 - k, t < 0.7 ? 2 : 1, 1); } } };
  T.fiber = plant((g) => stalks(g, 17, ['#4f8a2c', '#8fb93b', '#d6d860', '#f4eb9a'], 29, 41));
  T.fern = plant((g) => stalks(g, 15, ['#1c6b36', '#2c9142', '#58bf4c'], 22, 43, 15));
  const flower = (a, b) => plant((g) => { stalks(g, 5, ['#2c8a34', '#57bd40'], 20, a.length * 7 + 3, 8); const r = rng(b.length + a.charCodeAt(2)); for (let i = 0; i < 4; i++) { const x = 6 + i * 6, y = 8 + r() * 7 | 0; g.fillStyle = a; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = b; g.fillRect(x, y, 1, 1); g.fillStyle = '#46a83a'; g.fillRect(x, y + 3, 1, 28 - y); } });
  T.flowerA = flower('#ff5a7d', '#ffe36b'); T.flowerB = flower('#fff6e8', '#ffb92e');
  // flamme, 4 images
  { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 24; const g = cv.getContext('2d');
    for (let f = 0; f < 4; f++) for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) {
      const t = (23 - y) / 24, w = (1 - t) * 7 * (0.75 + 0.25 * Math.sin(t * 5)) + Math.sin(t * 9 + f * 1.57) * 1.4, cx = 7.5 + Math.sin(t * 6 + f * 1.57) * 1.8 * t, d = Math.abs(x - cx) / Math.max(w, 0.1);
      if (w > 0.4 && d < 1) { g.fillStyle = d + t * 0.6 < 0.45 ? '#fff6b8' : d + t * 0.5 < 0.8 ? '#ffc93d' : '#ff7a2b'; g.fillRect(f * 16 + x, y, 1, 1); } }
    T.flame = canvasTex(cv, true); }
  T.clouds = [51, 52, 53, 54].map(cloud); T.gull = gull();
  return T;
}
// nuage type cumulus : boules eclairees par le haut, base bleutee
function cloud(seed) {
  const W = 128, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), r = rng(seed), balls = [];
  const peaks = 2 + (seed % 2);
  for (let p = 0; p < peaks; p++) { const px = 28 + (72 * (p + 0.5)) / peaks + (r() - 0.5) * 14, hgt = 18 + r() * 24; for (let i = 0; i < 15; i++) { const t = r(); balls.push([px + (r() - 0.5) * 46 * (1 - t * 0.8), 52 - t * hgt, 5 + (1 - t) * 6 + r() * 3]); } }
  for (let i = 0; i < 10; i++) balls.push([14 + r() * 100, 53 + r() * 2, 3 + r() * 4]);
  const im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = -1, li = 0;
    for (const [bx, by, br] of balls) { const dx = (x - bx) / br, dy = (y - by) / br, d = dx * dx + dy * dy + (noise(x * 0.35, y * 0.35 + seed) - 0.5) * 0.7; if (d < 1) { const z = Math.sqrt(1 - Math.max(0, d)) * br + by * 0.12; if (z > best) { best = z; li = -dy * 0.62 - dx * 0.38 + Math.sqrt(1 - Math.max(0, d)) * 0.45; } } }
    if (best < 0) continue;
    li += (40 - y) * 0.012; const c = li > 0.42 ? [255, 255, 255] : li > 0.1 ? [226, 240, 255] : li > -0.2 ? [170, 208, 246] : [118, 170, 230];
    const i = (y * W + x) * 4; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return canvasTex(cv, true);
}
function gull() { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 8; const g = cv.getContext('2d'); g.fillStyle = '#fff'; [[0, 2, 3], [3, 1, 4], [7, 2, 3], [10, 3, 2], [12, 4, 4], [16, 3, 0]].forEach(([x, y, w]) => { g.fillRect(x, y, w, 2); }); return canvasTex(cv, true); }
