// Grottes : champ de distance en blocs 3D, maillage (surface nets), requetes de collision. Trace : caves_plan.js, decor : caves_decor.js, rendu : caves_draw.js.
import { clamp, lerp, smooth, rng } from './util.js';
import { WORLD, HALF } from './size.js';
import { decorate } from './caves_decor.js';

export { cavePlan, growCave, KINDS } from './caves_plan.js';
export { buildCaves, caveMaterialPatch, CAVE_GLSL, CU, THEMES } from './caves_draw.js';

export const DOOR = { r: 1.75, c: 1.3, s0: -2.4, s1: 5 }, MAXDOOR = 12; // profil en arche commun aux portes
const V = 2 / 3, B = 8, NB = Math.ceil(WORLD / (B * V)), NY = 20, Y0 = -40, SIZE = B * V, FAR = 9, B9 = B + 1;
const table = new Int16Array(NB * NB * NY); let blocks = [], heightAt = () => -10;
export const caves = []; // { id, island, theme, kind, name, prims, nodes, entrance, exits, rooms, deep, glows, props, solids, mesh }
export const doors = []; // toutes les bouches (entrees puis sorties) : { x, y, z, dx, dz, cave }
export const terrainAt = (x, z) => heightAt(x, z);
let spots = [], solids = [], cells = new Map();
export const caveSpots = () => spots;
/** Decors solides de toutes les grottes : cylindres verticaux { x, y, z, r, h, cave }. */
export const caveSolids = () => solids;
const NONE = [], cellK = (x, z) => Math.floor((x + HALF) / 8) * 512 + Math.floor((z + HALF) / 8);
/** Solides pouvant toucher un corps au point (x, z) (rayon <= 1 m) : liste partagee, sans allocation. */
export const solidsNear = (x, z) => cells.get(cellK(x, z)) || NONE;
function index() {
  solids = []; cells = new Map(); for (const c of caves) for (const s of c.solids) { s.cave = c.id; solids.push(s); const R = s.r + 1; for (let i = Math.floor((s.x - R + HALF) / 8); i <= Math.floor((s.x + R + HALF) / 8); i++) for (let j = Math.floor((s.z - R + HALF) / 8); j <= Math.floor((s.z + R + HALF) / 8); j++) { const k = i * 512 + j; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(s); } }
}

// ---------------------------------------------------------------- bruit 3D
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = h3(i, j, k), b = h3(i, j + 1, k), c = h3(i, j, k + 1), d = h3(i, j + 1, k + 1);
  const e = a + (h3(i + 1, j, k) - a) * u, f = b + (h3(i + 1, j + 1, k) - b) * u, g = c + (h3(i + 1, j, k + 1) - c) * u, h = d + (h3(i + 1, j + 1, k + 1) - d) * u;
  const p = e + (f - e) * v, q = g + (h - g) * v; return p + (q - p) * w;
}

// ---------------------------------------------------------------- primitives : axe en plan + sol en pente + profil ; une salle = axe nul (ou nef : axe court et grand rayon)
// profils : arche (c, k), 'rect' (salle hu x hv ou couloir, voute rise), 'fis' (faille qui se resserre de tp), kb : parois galbees sous c, lob : contour festonne, fn : relief du sol
const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - (h * h) / (4 * k) : Math.min(a, b); };
export const OUT = { l: 0, f: 0, t: 0 };
const lobe = (p, dx, dz) => { const a = Math.atan2(dz, dx), q = p.lob; return 1 + q[0] * (0.65 * Math.sin(a * q[1] + q[2]) + 0.35 * Math.sin(a * (q[1] + 2) + q[2] * 2.7)); };
export function primWall(p, x, y, z) { // distance aux parois (sans le sol) ; remplit OUT
  const vx = p.bx - p.ax, vz = p.bz - p.az, u = p.L > 0 ? ((x - p.ax) * vx + (z - p.az) * vz) / (p.L * p.L) : 0, t = clamp(u), dx = x - p.ax - vx * t, dz = z - p.az - vz * t, l = Math.sqrt(dx * dx + dz * dz);
  // la pente continue au-dela d'un raccord sans palier
  const s = clamp(u * p.L, p.f0 ? 0 : -2.6, p.f1 ? p.L : p.L + 2.6); let f = p.f0 && s <= p.f0 ? p.ay : p.f1 && s >= p.L - p.f1 ? p.by : !p.L ? p.ay : lerp(p.ay, p.by, (s - p.f0) / (p.L - p.f0 - p.f1)); if (p.fn) f += p.fn(x - p.ax, z - p.az);
  const h = y - f; OUT.l = l; OUT.f = f; OUT.t = t;
  if (p.prof === 'rect') { if (p.L) return Math.max(l - p.r, h - p.H + p.rise * Math.min(1, (l / p.r) ** 2)); const u = Math.abs(dx * p.ca + dz * p.sa) - p.hu, v = Math.abs(dz * p.ca - dx * p.sa); return Math.max(u, v - p.hv, h - p.H + p.rise * Math.min(1, (v / p.hv) ** 2)); }
  if (p.prof === 'fis') return Math.max((l - p.r * (1 - p.tp * Math.pow(clamp(h / p.H), 1.5))) * 0.94, h - p.H);
  const r = p.lob ? p.r * lobe(p, dx, dz) : p.r, q = h > p.c ? (h - p.c) * p.k : p.kb && h < p.c ? (p.c - h) * p.kb : 0; if (!q) return l - r;
  const m = Math.sqrt(l * l + q * q), k = h > p.c ? p.k : p.kb; return k > 1 && m > 0.01 ? (m - r) / Math.max(1, Math.sqrt(l * l + q * q * k * k) / m) : m - r;
}
/** Vrai si (x, z) est a plus de m du rectangle englobant de la primitive : rejet rapide. */
export const outBox = (p, x, z, m) => { m += p.rm; return (x < p.ax - m && x < p.bx - m) || (x > p.ax + m && x > p.bx + m) || (z < p.az - m && z < p.bz - m) || (z > p.az + m && z > p.bz + m); };
/** Distance horizontale au contour d'une primitive (0 = paroi). */
export function planD(p, x, z) {
  if (p.prof === 'rect' && !p.L) { const dx = x - p.ax, dz = z - p.az, u = Math.abs(dx * p.ca + dz * p.sa) - p.hu, v = Math.abs(dz * p.ca - dx * p.sa) - p.hv; return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v); }
  const vx = p.bx - p.ax, vz = p.bz - p.az, t = p.L > 0 ? clamp(((x - p.ax) * vx + (z - p.az) * vz) / (p.L * p.L)) : 0; return Math.hypot(x - p.ax - vx * t, z - p.az - vz * t) - p.r * (p.lob ? 1 + p.lob[0] * 0.8 : 1);
}
const TAU = Math.PI * 2;
function solidD(q, p, x, y, z, h) { // roche laissee dans une salle : < 0 dedans
  const dx = x - q.x, dz = z - q.z;
  if (q.t === 'col') return Math.sqrt(dx * dx + dz * dz) - q.r * (0.75 + q.fl * Math.pow(Math.abs(clamp(h / q.H) - 0.45) * 1.6, 2.4));
  if (q.t === 'sq') { const u = Math.abs(dx * q.ca + dz * q.sa), v = Math.abs(dz * q.ca - dx * q.sa); return Math.max(u, v) - q.r * (h < 0.5 || h > q.H - 0.8 ? 1.3 : 1); }
  if (q.t === 'box') { const u = Math.abs(dx * q.ca + dz * q.sa) - q.hu, v = Math.abs(dz * q.ca - dx * q.sa) - q.hv; return Math.max(u, v, y - q.y1); }
  const l = Math.sqrt(dx * dx + dz * dz), a = (((Math.atan2(dz, dx) - q.a0) * q.dir) % TAU + TAU) % TAU; // corniche en spirale
  if (a <= q.T) return Math.max(q.r - l, (y - ledgeY(q, a)) * 0.92, -a * l); return Math.max(q.r - l, (y - q.y0) * 0.92, (TAU - a) * l);
}
export const ledgeY = (q, a) => q.y0 - q.drop * clamp((a - q.fl0) / (q.T - q.fl0 - 0.1));
function evalSDF(list, x, y, z) {
  let d = 1e3, n = -1, nf = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i]; if (outBox(p, x, z, 7)) continue; let e = primWall(p, x, y, z); const h = y - OUT.f; if (e > 3.2 || -h > 3.2) { d = Math.min(d, Math.max(e, -h)); continue; }
    const w = p.amp * smooth(2.4, 7, p.d0 + OUT.t * p.L);
    if (w > 0 && e < 1.6 && (e > -1.6 || h < 1.2 || p.sol)) { if (n < 0) { n = noise3(x * 0.42 + 91, y * 0.5 + 37, z * 0.42 + 11) * 0.68 + noise3(x * 1.05, y * 1.1 + 70, z * 1.05) * 0.32; nf = noise3(x * 0.55, 3.5, z * 0.55) - 0.5; } e += (n - 0.5) * w * 2 * smooth(0.1, 1.4, h); }
    e = -smin(-e, h + nf * Math.min(0.34, w * 0.5), p.prof === 'rect' ? 0.12 : 0.35);
    if (p.sol) for (const q of p.sol) { const s = solidD(q, p, x, y, z, h); if (s < 4) e = Math.max(e, -s + (n < 0 ? 0 : (n - 0.5) * (q.t ==='ledge' ? 0.3 : Math.min(0.7, w * 1.6)))); }
    d = d > 100 ? e : smin(d, e, p.prof === 'rect' ? 0.15 : 0.7);
  }
  return d;
}

// ---------------------------------------------------------------- champ echantillonne
const bi = (x) => Math.floor((x + HALF) / SIZE), by = (y) => Math.floor((y - Y0) / SIZE);
export function caveSDF(x, y, z) {
  const gx = (x + HALF) / V, gy = (y - Y0) / V, gz = (z + HALF) / V; if (gx < 0 || gy < 0 || gz < 0) return FAR;
  const ix = gx | 0, iy = gy | 0, iz = gz | 0, X = ix >> 3, Y = iy >> 3, Z = iz >> 3; if (X >= NB || Y >= NY || Z >= NB) return FAR;
  const b = table[(Y * NB + Z) * NB + X]; if (b < 0) return FAR;
  const A = blocks[b], u = gx - ix, v = gy - iy, w = gz - iz, o = ((iy & 7) * B9 + (iz & 7)) * B9 + (ix & 7), q = o + B9, r = o + B9 * B9, s = r + B9;
  const a = A[o] + (A[o + 1] - A[o]) * u, c = A[q] + (A[q + 1] - A[q]) * u, e = A[r] + (A[r + 1] - A[r]) * u, f = A[s] + (A[s + 1] - A[s]) * u, g = a + (c - a) * w; return g + (e + (f - e) * w - g) * v;
}
export function caveNormal(x, y, z, o = {}) { const e = 0.3; o.x = caveSDF(x - e, y, z) - caveSDF(x + e, y, z); o.y = caveSDF(x, y - e, z) - caveSDF(x, y + e, z); o.z = caveSDF(x, y, z - e) - caveSDF(x, y, z + e); const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; } // vers l'air
/** Trou dans le terrain : la surface du sol est dans l'air d'une grotte. */
export function isHole(x, z) { for (const e of doors) { const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz < 42) return caveSDF(x, heightAt(x, z), z) < -0.07; } return false; }
/** Sol de grotte sous un corps dont les pieds sont a y, ou null si (x,y,z) n'est pas dans une grotte. */
export function caveFloor(x, y, z) {
  let q = y + 1; if (caveSDF(x, q, z) >= 0) { q = y + 0.55; if (caveSDF(x, q, z) >= 0) { q = y + 1.5; if (caveSDF(x, q, z) >= 0) return null; } }
  for (let i = 0; i < 60; i++) { const d = caveSDF(x, q, z); if (d >= -0.004) { let a = q, b = q + 0.3; for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (caveSDF(x, m, z) >= 0) a = m; else b = m; } return b; } q -= Math.max(0.05, Math.min(1.2, -d * 0.75)); } return q;
}
/** Vrai si le point est sous la terre, dans une galerie. */
export const inCave = (x, y, z) => caveSDF(x, y, z) < 0 && y < heightAt(x, z) - 0.05;
/** Sol pour un corps (pieds a y) : terrain, ou galerie s'il est dessous ou dans l'entree. */
export function groundY(x, y, z) { const h = heightAt(x, z); if (y < h - 0.7 || isHole(x, z)) { const f = caveFloor(x, y, z); if (f !== null) return f; } return h; }

export function nearest(c, x, y, z) { let best = 1e9, o = { d: 0, p: null, l: 0, t: 0, f: 0 }; for (const p of c.prims) { const e = Math.max(primWall(p, x, y, z), OUT.f - y - 0.3); if (e < best) { best = e; o.d = p.d0 + OUT.t * p.L; o.p = p; o.l = OUT.l; o.t = OUT.t; o.f = OUT.f; } } o.e = best; return o; }
export const skyOf = (d) => { const t = smooth(19, 0.5, d); return t * t; };
const near3 = (c, x, y, z) => { const m = c.mesh.mid, R = c.mesh.rad + 3; return (x - m[0]) ** 2 + (y - m[1]) ** 2 + (z - m[2]) ** 2 < R * R; };
/** Obscurite 0..1 au point donne (0 dehors). */
export function caveDark(x, y, z) { if (y > heightAt(x, z) - 0.8 || caveSDF(x, y, z) > 0.6) return 0; let b = null; for (const c of caves) { if (!near3(c, x, y, z)) continue; const n = nearest(c, x, y, z); if (!b || n.e < b.e) b = n; } return b ? 1 - skyOf(b.d) : 0; }
/** Grotte { id, kind, name... } contenant ce point, ou null. */
export function caveAt(x, y, z) { if (caveSDF(x, y, z) > 0.5) return null; for (const c of caves) if (near3(c, x, y, z) && nearest(c, x, y, z).e < 1.2) return c; return null; }

// ---------------------------------------------------------------- relief au-dessus des grottes
/** Hauteur minimale du terrain au-dessus des galeries (relief souleve), -1e3 si rien. */
export function coverAt(c, x, z, nz) {
  let m = -1e3;
  for (const p of c.prims) {
    if (outBox(p, x, z, 9.5)) continue; const over = planD(p, x, z) - 1; if (over > 8) continue; primWall(p, x, 0, z); const R = p.rm; let t = OUT.f + p.H + 1.9 - (over > 0 ? over * (0.55 + nz * 0.9) + over * over * (c.tight ? 0.7 : 0.05) : -nz * 1.5 - Math.min(1, -over / (R + 1)) * 1.1), low = 0.75 - Math.max(0, over - 1.2) * 0.35;
    if (p.door) { const e = p.door, s = (x - e.x) * e.dx + (z - e.z) * e.dz; t = e.y + (t - e.y) * smooth(0.35, 1.7, s) - (s < 0.4 ? (c.tight ? 1e3 : 9) : 0); if (s < 0.4) low = -1e3; }
    m = Math.max(m, t, low);
  }
  return m;
}
/** Nouvelle hauteur du terrain en (x, z) pour cette grotte : terre relevee au-dessus, seuils aplanis. h : hauteur brute, d : distance a la cote. */
export function carve(c, x, z, h, d, nz) {
  const m = coverAt(c, x, z, nz); if (d > 1.5 && m > h) h = lerp(h, m, smooth(1.5, 5, d));
  for (const e of c.doors) { const s = (x - e.x) * e.dx + (z - e.z) * e.dz, l = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx); if (s < 0.5) { if (s > -11 && l < 8) h = lerp(h, e.y + 0.06, smooth(c.tight ? 2.8 : 4.5, 0, Math.hypot(Math.max(0, l - 2.7), Math.max(0, -s - (c.tight ? 4.3 : 5.5))))); } else if (s < 2.6 && l < 2.3) h = Math.max(h, e.y + 5.2 * smooth(0.35, 1.7, s)); }
  return h;
}
/** Emprise en plan { x0, x1, z0, z1 } a parcourir pour carve(). */
export function caveBounds(c) { const b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (const p of c.prims) { const m = p.rm + 10; b.x0 = Math.min(b.x0, p.ax - m, p.bx - m); b.x1 = Math.max(b.x1, p.ax + m, p.bx + m); b.z0 = Math.min(b.z0, p.az - m, p.bz - m); b.z1 = Math.max(b.z1, p.az + m, p.bz + m); } return b; }

// ---------------------------------------------------------------- remplissage des blocs et maillage
export function finishCaves(list, hAt, seed) {
  heightAt = hAt; caves.length = 0; caves.push(...list); for (const c of caves) c.solids = []; doors.length = 0; for (const c of caves) doors.push(c.doors[0]); for (const c of caves) doors.push(...c.doors.slice(1)); doors.length = Math.min(doors.length, MAXDOOR);
  table.fill(-1); blocks = []; spots = []; const per = new Map(), R = SIZE * 0.87;
  for (const c of caves) for (const p of c.prims) {
    const m = p.rm + 2.2, x0 = Math.max(0, bi(Math.min(p.ax, p.bx) - m)), x1 = Math.min(NB - 1, bi(Math.max(p.ax, p.bx) + m)), z0 = Math.max(0, bi(Math.min(p.az, p.bz) - m)), z1 = Math.min(NB - 1, bi(Math.max(p.az, p.bz) + m)), y0 = Math.max(0, by(Math.min(p.ay, p.by) - 1.8)), y1 = Math.min(NY - 1, by(Math.max(p.ay, p.by) + p.H + 2));
    for (let Y = y0; Y <= y1; Y++) for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) { const x = (X + 0.5) * SIZE - HALF, y = (Y + 0.5) * SIZE + Y0, z = (Z + 0.5) * SIZE - HALF, e = Math.max(primWall(p, x, y, z), OUT.f - y); if (e > R + 1.9) continue; const k = (Y * NB + Z) * NB + X, kc = k * 16 + caves.indexOf(c); let l = per.get(kc); if (!l) per.set(kc, (l = { X, Y, Z, k, c, list: [] })); l.list.push(p); }
  }
  for (const b of per.values()) { const A = new Float32Array(B9 * B9 * B9); let o = 0; for (let j = 0; j < B9; j++) for (let k = 0; k < B9; k++) for (let i = 0; i < B9; i++) A[o++] = Math.min(evalSDF(b.list, (b.X * B + i) * V - HALF, (b.Y * B + j) * V + Y0, (b.Z * B + k) * V - HALF), 6); b.A = A; const o2 = table[b.k]; if (o2 < 0) { table[b.k] = blocks.length; blocks.push(A); } else { const Q = blocks[o2]; blocks[o2] = A.map((v, i) => Math.min(v, Q[i])); } } // deux grottes etagees peuvent partager un bloc
  const by2 = new Map(caves.map((c) => [c, []])); for (const b of per.values()) by2.get(b.c).push(b);
  for (const c of caves) {
    let s = seed >>> 0; for (const q of c.id) s = (Math.imul(s, 31) + q.charCodeAt(0)) >>> 0; c.glows = []; c.props = {}; c.solids = []; decorate(c, rng(s + Math.round(c.entrance.x * 10)));
    index(); let w = walkCave(c); if (c.solids.length && (!w.ok || w.rooms < c.rooms.length || w.exits < c.exits.length)) { c.stripped = c.solids.length; for (const s of c.solids) if (s.of) for (const k in c.props) if (Array.isArray(c.props[k])) c.props[k] = c.props[k].filter((e) => e !== s.of); c.solids = c.solids.filter((s) => s.keep); index(); w = walkCave(c); } c.trail = w.trail; // passages a laisser libres
    mesh(c, by2.get(c)); pick(c, rng(s ^ 0x5bd1e995));
  }
}
const E12 = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]; // coins : bit0 x, bit1 z, bit2 y
function mesh(c, bl) {
  const pos = [], idx = [], ids = new Map(), key = (i, j, k) => (j * 1200 + k) * 1200 + i, v = new Float32Array(8), O = [0, 1, B9, B9 + 1, B9 * B9, B9 * B9 + 1, B9 * B9 + B9, B9 * B9 + B9 + 1];
  for (const b of bl) { const A = b.A; for (let j = 0; j < B; j++) for (let k = 0; k < B; k++) for (let i = 0; i < B; i++) {
    const o = (j * B9 + k) * B9 + i; let m = 0; for (let q = 0; q < 8; q++) if ((v[q] = A[o + O[q]]) < 0) m |= 1 << q; if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, d] of E12) if ((v[a] < 0) !== (v[d] < 0)) { const t = v[a] / (v[a] - v[d]); x += (a & 1) + ((d & 1) - (a & 1)) * t; z += ((a >> 1) & 1) + (((d >> 1) & 1) - ((a >> 1) & 1)) * t; y += (a >> 2) + ((d >> 2) - (a >> 2)) * t; n++; }
    ids.set(key(b.X * B + i, b.Y * B + j, b.Z * B + k), pos.length / 3); pos.push((b.X * B + i + x / n) * V - HALF, (b.Y * B + j + y / n) * V + Y0, (b.Z * B + k + z / n) * V - HALF);
  } }
  const quad = (a, b2, d, f, flip) => { if (a === undefined || b2 === undefined || d === undefined || f === undefined) return; flip ? idx.push(a, b2, d, b2, f, d) : idx.push(a, d, b2, b2, d, f); };
  for (const b of bl) { const A = b.A; for (let j = 0; j < B; j++) for (let k = 0; k < B; k++) for (let i = 0; i < B; i++) {
    const o = (j * B9 + k) * B9 + i, s = A[o] < 0, I = b.X * B + i, J = b.Y * B + j, K = b.Z * B + k, g = (x, y, z) => ids.get(key(x, y, z));
    if (s !== A[o + 1] < 0) quad(g(I, J - 1, K - 1), g(I, J, K - 1), g(I, J - 1, K), g(I, J, K), !s);
    if (s !== A[o + B9 * B9] < 0) quad(g(I - 1, J, K - 1), g(I - 1, J, K), g(I, J, K - 1), g(I, J, K), !s);
    if (s !== A[o + B9] < 0) quad(g(I - 1, J - 1, K), g(I, J - 1, K), g(I - 1, J, K), g(I, J, K), !s);
  } }
  const n = pos.length / 3, sky = new Float32Array(n), glow = new Float32Array(n * 3), nor = new Float32Array(n * 3), dist = new Float32Array(n), N = {}; let r2 = 0; const mid = [0, 0, 0]; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) mid[a] += pos[i * 3 + a] / n;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = nearest(c, x, y, z); dist[i] = q.d; sky[i] = skyOf(q.d); caveNormal(x, y, z, N); nor[i * 3] = N.x; nor[i * 3 + 1] = N.y; nor[i * 3 + 2] = N.z; r2 = Math.max(r2, (x - mid[0]) ** 2 + (y - mid[1]) ** 2 + (z - mid[2]) ** 2);
    for (const g of c.glows) { const dx = g.x - x, dy = g.y - y, dz = g.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > g.r * g.r || Math.abs(g.d - q.d) > g.r * 1.6) continue; const d = Math.sqrt(d2), f = (1 - d / g.r) ** 2 * (0.3 + 0.7 * Math.max(0, (dx * N.x + dy * N.y + dz * N.z) / (d + 0.01))) * g.i; glow[i * 3] += g.c[0] * f; glow[i * 3 + 1] += g.c[1] * f; glow[i * 3 + 2] += g.c[2] * f; }
  }
  // triangles proches des portes d'abord : seuls dessines tant que le joueur est loin
  const T = idx.length / 3, I2 = new Uint32Array(idx.length); let a = 0; for (const pass of [0, 1]) { for (let t = 0; t < T; t++) { const q = Math.min(dist[idx[t * 3]], dist[idx[t * 3 + 1]], dist[idx[t * 3 + 2]]) < 17 ? 0 : 1; if (q === pass) for (let k = 0; k < 3; k++) I2[a++] = idx[t * 3 + k]; } if (!pass) c.near = a; }
  c.mesh = { pos: new Float32Array(pos), idx: I2, sky, glow, nor, dist, mid, rad: Math.sqrt(r2), near: c.near };
}
function pick(c, r) { // points de pose bien espaces, tires des sommets du maillage
  const tr = new Map(); for (const t of c.trail) { const q = Math.floor(t[0] / 2) * 2048 + Math.floor(t[2] / 2); if (!tr.has(q)) tr.set(q, []); tr.get(q).push(t); }
  const G = { crypte: 4.4, cath: 4, geode: 4, laby: 3.8 }[c.kind] || 3.4, { pos, nor, dist } = c.mesh, n = pos.length / 3, order = new Uint32Array(n), cell = new Map(), k = (x, y, z) => ((y + 40) * 1024 + z + 512) * 1024 + x + 512; for (let i = 0; i < n; i++) order[i] = i; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
  for (const i of order) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2], d = dist[i]; if (d < 7) continue; const kind = ny > 0.8 ? 'floor' : ny < -0.65 ? 'ceil' : Math.abs(ny) < 0.6 ? 'wall' : null; if (!kind) continue;
    const X = Math.floor(x / G), Y = Math.floor(y / G), Z = Math.floor(z / G); let ok = true; for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) for (let e = -1; e < 2 && ok; e++) for (const s of cell.get(k(X + a, Y + b, Z + e)) || NONE) if ((s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2 < G * G * 0.92) { ok = false; break; } if (!ok) continue;
    const q = nearest(c, x, y + 0.5, z), room = q.p.room; if (kind === 'wall') { let f = q.f; if (room) { f = caveFloor(x + nx * 0.6, y - 0.6, z + nz * 0.6); if (f === null) continue; } if (y - f < 0.5 || y - f > 1.9) continue; } if (kind === 'floor' && !room && (q.p.r < 1.6 || q.l < q.p.r * 0.5)) continue; if (kind === 'floor' && room && (q.l < 1.2 || !dry(c, x, z, y))) continue;
    if (kind !== 'ceil' && solidsNear(x, z).some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.75 && y > s.y - 1 && y < s.y + s.h + 0.5)) continue; if (kind === 'floor' && (c.keep || NONE).some((s) => Math.hypot(s[0] - x, s[1] - z) < s[2] && Math.abs(s[3] - y) < 3)) continue;
    if (kind !== 'ceil') { const m = kind === 'floor' ? 2.4 : 1.2; let hit = false; for (let a = -1; a < 2 && !hit; a++) for (let b = -1; b < 2 && !hit; b++) for (const t of tr.get((Math.floor(x / 2) + a) * 2048 + Math.floor(z / 2) + b) || NONE) if ((t[0] - x) ** 2 + (t[2] - z) ** 2 < m && Math.abs(t[1] - y) < 2.2) { hit = true; break; } if (hit) continue; }
    const s = { x, y, z, nx, ny, nz, cave: c.id, island: c.island, depth: clamp(d / c.maxD), kind, room: room || null }, kk = k(X, Y, Z); if (!cell.has(kk)) cell.set(kk, []); cell.get(kk).push(s); spots.push(s);
  }
}
const dry = (c, x, z, y) => !(c.props.water || NONE).some((w) => Math.hypot(w.x - x, w.z - z) < w.R && y < w.y + 0.05 && y > w.y - 1);

// ---------------------------------------------------------------- marcheur d'essai : de la porte a la salle profonde, decors solides compris
/** { ok, rooms, exits, steps, low } ; avec trace = true, ajoute way : points de passage de l'entree au fond. */
export function walkCave(c, trace = false, goal = null) {
  const e = c.entrance, S = 0.45, x0 = e.x - e.dx * 4, z0 = e.z - e.dz * 4, seen = new Map(), k = (i, j, y) => (Math.round(y / 1.5) + 40) * 4e6 + (i + 1000) * 2000 + j + 1000; let q = [[0, 0, heightAt(x0, z0), null]], steps = 0, low = 1e9, hit = null; const got = new Set(), out = new Set(), ends = []; seen.set(k(0, 0, q[0][2]), 1); goal ??= c.deep;
  const free = (x, y, z) => { for (const s of solidsNear(x, z)) if (y < s.y + s.h && y + 1.7 > s.y && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + 0.33) ** 2) return false; return true; };
  while (q.length && steps < 120000) { const nq = []; for (const o of q) { const [i, j, y] = o; steps++; for (let t = 0; t < 4; t++) { const I = i + (t === 0) - (t === 1), J = j + (t === 2) - (t === 3), x = x0 + I * S, z = z0 + J * S; if (Math.hypot(x - e.x, z - e.z) > 9 && !(y < heightAt(x, z) - 1) && !c.exits.some((d) => Math.hypot(d.x - x, d.z - z) < 6)) continue; const g = groundY(x, y, z), kk = k(I, J, g); if (seen.has(kk) || Math.abs(g - y) > S * 0.7 + 0.08) continue; if (g < heightAt(x, z) - 0.3) { if (caveSDF(x, g + 0.95, z) > -0.3 || caveSDF(x, g + 1.75, z) > -0.12) continue; } if (!free(x, g, z)) continue; seen.set(kk, 1); const w = [I, J, g, o]; nq.push(w); low = Math.min(low, g); for (const r of c.rooms) if (Math.hypot(x - r.x, z - r.z) < Math.max(1, r.r * 0.6) && Math.abs(g - r.y) < 1.4) { if (!got.has(r)) { got.add(r); ends.push(w); } if (r === goal && (!hit || Math.hypot(x - r.x, z - r.z) < 0.4)) hit = w; } for (const d of c.exits) if ((x - d.x) * d.dx + (z - d.z) * d.dz < -2 && Math.hypot(x - d.x, z - d.z) < 6) { if (!out.has(d)) { out.add(d); ends.push(w); } if (d === goal && !hit) hit = w; } } } q = nq; }
  const R = { ok: got.has(c.deep), rooms: got.size, exits: out.size, steps, low, trail: [] }, seenW = new Set(); if (hit) ends.push(hit); for (let w of ends) for (let n = 0; w && !seenW.has(w); w = w[3], n++) { seenW.add(w); if (n % 2 === 0) R.trail.push([x0 + w[0] * S, w[2], z0 + w[1] * S]); } if (trace && hit) { R.way = []; for (let w = hit; w; w = w[3]) R.way.push([x0 + w[0] * S, w[2], z0 + w[1] * S]); R.way.reverse(); } return R;
}
