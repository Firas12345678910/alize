// Archipel procedural : relief, biomes, sentier, herbe, ciel et lumieres. Tout est regenere en place par generateWorld(graine).
import * as THREE from 'three';
import { clamp, lerp, smooth, fbm, noise, rng, damp } from './util.js';
import * as CV from './caves.js';
import { KINDS, cavePlan, growCave, coverAt, finishCaves, walkCave, buildCaves, caveDark, caveSDF, isHole, caves, CU, CAVE_GLSL, THEMES } from './caves.js';
import { WATER_GLSL } from './water.js';
import { WORLD, HALF, SLOPE_MAX } from './size.js';
import { PLACES } from './places_data.js';
import { seabed } from './relief_mer.js';

export { WORLD, HALF }; const N = WORLD;
export const ISLANDS = { main: 'Île du Naufrage', volcano: 'Île de Cendre', desert: 'Île Rouge', swamp: 'Île des Brumes', frost: 'Île Blanche' };
const IDS = Object.keys(ISLANDS), W1 = N + 1, LEN = W1 * W1;
export const W = { seed: null, islands: [], start: [0, 0], startAngle: 0, wreck: [0, 0], hill: { x: 0, z: 0, y: 22 }, ruins: [0, 0], caves: [], lava: [], ice: [], islets: [], places: [], landings: {}, lakes: [], zones: [], tries: 0 };
export const HILL = W.hill; const hyp = (a, b) => Math.sqrt(a * a + b * b); // bien plus rapide que Math.hypot
const H = new Float32Array(LEN), D = new Float32Array(LEN), F = new Float32Array(LEN), MASK = new Float32Array(LEN), BASE = new Float32Array(LEN), BIO = new Uint8Array(LEN), LAVA = new Float32Array(LEN), TRAIL = new Float32Array(LEN), ROCKY = new Float32Array(LEN), WEED = new Float32Array(LEN), DM = new Float32Array(LEN), GAP = new Float32Array(LEN), ICE = new Float32Array(LEN), ROOF = new Float32Array(LEN), NETY = new Float32Array(LEN), BLK = new Uint8Array(LEN);
const idx = (i, j) => j * W1 + i;

function sample(A, x, z) { // meme diagonale que les triangles
  const fx = clamp(x + HALF, 0, N - 0.001), fz = clamp(z + HALF, 0, N - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = idx(i, j);
  const a = A[o], b = A[o + W1], c = A[o + W1 + 1], d = A[o + 1];
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
}
export const heightAt = (x, z) => sample(H, x, z);
export const grassAt = (x, z) => sample(MASK, x, z);
export const shore = (x, z) => sample(D, x, z);
export const iceAt = (x, z) => sample(ICE, x, z); // > 0.5 : glace (lac gele, glacier)
/** Coeur de sentier (terrasse) sous ce point. */
export const onTrail = (x, z) => NETY[cellOf(x, z)] > -999;
export const lavaAt = (x, z) => sample(LAVA, x, z); // > 0.5 : lave a vif
export const trailAt = (x, z) => sample(TRAIL, x, z);
export const weedAt = (x, z) => sample(WEED, x, z); // herbiers sous-marins
export function slopeAt(x, z) { return Math.hypot(heightAt(x + 0.6, z) - heightAt(x - 0.6, z), heightAt(x, z + 0.6) - heightAt(x, z - 0.6)) / 1.2; }
const cellOf = (x, z) => idx(Math.round(clamp(x + HALF, 0, N)), Math.round(clamp(z + HALF, 0, N)));
/** Ile la plus proche, meme en pleine mer. */
export const nearIsland = (x, z) => IDS[BIO[cellOf(x, z)]];
export function biomeAt(x, z) { return shore(x, z) < -25 ? 'sea' : nearIsland(x, z); }

// ================================================================ generation
const sminP = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }; // union douce de champs > 0 dedans
function coast(r, kind) { // forme de cote d'une ile : 6 familles, positif a l'interieur ; renvoie (echelle) => champ
  const a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), k = 3 + Math.floor(r() * 3), ph = r() * 6.283, a2 = a + 1.9 + r() * 2.4, R = 76 + r() * 8;
  const f = [
    (x, z) => R + 4 - hyp(x, z),
    (x, z) => { const c = R + 9 - hyp(x, z), b = hyp(x - ca * R * 0.92, z - sa * R * 0.92) - 41; return Math.min(c, b); }, // croissant
    (x, z) => { const u = x * ca + z * sa, v = -x * sa + z * ca; return (1 - hyp(u / 97, v / 62)) * 72; }, // allongee
    (x, z) => { let m = 42 - hyp(x, z); for (let i = 0; i < 3; i++) { const t = a + i * 2.094 + Math.sin(ph + i) * 0.3; m = sminP(m, 40 + 5 * Math.sin(ph * 3 + i * 2) - hyp(x - Math.cos(t) * 47, z - Math.sin(t) * 47), 22); } return m; }, // trefle
    (x, z) => { const u = x * ca + z * sa, v = -x * sa + z * ca; return sminP(sminP(55 - hyp(u + 36, v - 9), 43 - hyp(u - 47, v + 13), 16), 20 - hyp(u - 4, v * 0.8), 14); }, // deux corps
    (x, z) => { const t = Math.atan2(z, x); return R - 4 + 15 * Math.cos(k * t + ph) - hyp(x, z); }, // etoile
  ][kind];
  const bx = Math.cos(a2) * R * 1.02, bz = Math.sin(a2) * R * 1.02, br = 17 + r() * 13; return (s) => (x, z) => Math.min(f(x / s, z / s), (hyp(x / s - bx, z / s - bz) - br) * 0.9) * s; // une anse de plus
}
function eikonal() { // F (champ implicite) -> D : vraie distance signee a la cote
  const INF = 1e4; D.fill(INF);
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const o = idx(i, j), f = F[o], s = f > 0; if (F[o + 1] > 0 !== s || F[o - 1] > 0 !== s || F[o + W1] > 0 !== s || F[o - W1] > 0 !== s) { const g = hyp(F[o + 1] - F[o - 1], F[o + W1] - F[o - W1]) / 2; D[o] = Math.min(1.3, Math.abs(f) / Math.max(g, 0.2)); } }
  const relax = (o, i, j) => { const a = Math.min(i > 0 ? D[o - 1] : INF, i < N ? D[o + 1] : INF), b = Math.min(j > 0 ? D[o - W1] : INF, j < N ? D[o + W1] : INF), t = Math.abs(a - b) >= 1 ? Math.min(a, b) + 1 : (a + b + Math.sqrt(2 - (a - b) * (a - b))) / 2; if (t < D[o]) D[o] = t; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) relax(idx(i, j), i, j); for (let j = 0; j <= N; j++) for (let i = N; i >= 0; i--) relax(idx(i, j), i, j);
  for (let j = N; j >= 0; j--) for (let i = 0; i <= N; i++) relax(idx(i, j), i, j); for (let j = N; j >= 0; j--) for (let i = N; i >= 0; i--) relax(idx(i, j), i, j);
  for (let k = 0; k < LEN; k++) if (F[k] <= 0) D[k] = -D[k];
}
const MONT = [[41.8, 10.2], [37.2, 1.1], [33.9, 10.6], [29.2, 1.1], [25.9, 10.6], [21.2, 1.1], [18, 10.8], [13.8, 1.1], [9.6, 8.4], [7.2, 0.7], [3.4, 7.4]]; // montagne de l'Ile Blanche, du pied vers le sommet : [rayon interieur, montee], falaise puis corniche
const TIER = [[6, 6.5, 5.5], [6.5, 8, 6], [7, 7.5, 6.5], [6, 6.5, 5], [6, 8, 6]]; // hauteur des falaises, par ile et par etage
const EL = [new Float32Array(LEN), new Float32Array(LEN), new Float32Array(LEN)]; // champ signe de chaque etage : > 0 sur le plateau
const cliff = (E, k) => { const e = E[k]; if (e < -6) return 0; if (e > 6) return 1; const g = hyp(E[k + 1] - E[k - 1], E[k + W1] - E[k - W1]) / 2; return smooth(-1.15, 1.15, e / clamp(g, 0.35, 2.5)); }; // paroi large d'environ 2.3 m, toujours franche
function attempt(seed, tryN) {
  const r = rng((seed ^ Math.imul(tryN, 0x9e3779b1)) >>> 0), o = Array.from({ length: 8 }, () => Math.floor(r() * 9000) - 4500), nz = (x, z, f, k, n = 3) => fbm(x * f + o[k], z * f + o[7 - k], n);
  // ---- cotes : une famille de forme differente par ile
  const kinds = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; } if (![0, 5].includes(kinds[4])) { const j = kinds.indexOf(r() < 0.5 ? 0 : 5); [kinds[4], kinds[j]] = [kinds[j], kinds[4]]; } // l'Ile Blanche porte la grande montagne : cote compacte
  const isl = IDS.map((id, q) => {
    const mk = coast(r, kinds[q]), goal = q === 4 ? 95 + r() * 5 : q ? 74 + r() * 8 : 77 + r() * 6, far0 = q === 4 ? 150 : 118, O = q * 613, I = { id, q, x: 0, z: 0, r: 0 }; let f = mk(0.95); I.f = (x, z) => { const X = x + O, Z = z - O, wx = x + (nz(X, Z, 0.02, 0) - 0.5) * 34, wz = z + (nz(X, Z, 0.02, 1) - 0.5) * 34; return f(wx, wz) + (nz(X, Z, 0.055, 2) - 0.5) * 15; };
    const rays = (n, st) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * 6.2832; let m = 0; for (let d = far0; d > 20 && !m; d -= st) if (I.f(Math.cos(a) * d, Math.sin(a) * d) > 0) m = d; return m; }); { const m = rays(32, 3).reduce((a, b) => a + b, 0) / 32; f = mk(0.95 * clamp(goal / m, 0.8, q === 4 ? 1.75 : 1.4)); } const R = rays(64, 2), wide = R.map((_, i) => Math.max(...[-2, -1, 0, 1, 2].map((s) => R[(i + s + 64) % 64])));
    I.r = R.reduce((a, b) => a + b, 0) / 64; I.m = Math.max(...R) + 2; I.t = wide.map((_, i) => [-3, -2, -1, 0, 1, 2, 3].reduce((m, s) => m + wide[(i + s + 64) % 64] / 7, 0)); I.reach = (a) => Math.max(...[-6, -4, -2, 0, 2, 4, 6].map((s) => wide[(((Math.floor((a / 6.2832) * 64) + s) % 64) + 64) % 64]));
    I.gap = (x, z) => { const t = ((Math.atan2(z - I.z, x - I.x) / 6.28319 + 1) % 1) * 64 - 0.5, i = Math.floor(t), a = I.t[(i + 64) % 64], b = I.t[(i + 1) % 64]; return hyp(x - I.x, z - I.z) - (a + (b - a) * (t - i)); }; return I;
  });
  { let done = false; for (let g = 0; g < 14 && !done; g++) { done = true; for (const I of isl) I.x = I.z = 0; const at = [1, 2, 3, 4]; for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [at[i], at[j]] = [at[j], at[i]]; }
    for (let i = 0; i < 4; i++) { const I = isl[at[i]]; let ok = false; for (let k = 0; k < 60 && !ok; k++) { const big = I.q === 4, a = 0.785 + i * 1.5708 + (r() - 0.5) * (big ? 0.5 : 0.75), lo = isl[0].reach(a) + I.reach(a + Math.PI) + 46, lim = (HALF - (big ? 28 : 38) - I.m) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); if (lo > lim) continue; const d = lo + r() * Math.min(34, lim - lo); I.x = Math.round(Math.cos(a) * d); I.z = Math.round(Math.sin(a) * d); ok = isl.every((J) => J === I || !J.x || hyp(J.x - I.x, J.z - I.z) > J.m + I.m + 44); } if (!ok) { done = false; break; } } } if (!done) return 'iles mal placees'; }
  // ---- ilots et hauts-fonds
  const span = (HALF - 40) * 2, room = (x, z, g1, g2) => { let m = 1e9, n = 1e9; for (const I of isl) { const d = I.gap(x, z); if (d < m) { n = m; m = d; } else if (d < n) n = d; } return m > g1 && n > g2; }; // une seule ile peut etre proche, sinon l'eau profonde disparait
  const islets = [], banks = []; for (let k = 0; k < 700 && islets.length < 7; k++) { const x = (r() - 0.5) * span, z = (r() - 0.5) * span, R = 6 + r() * 6; if (!room(x, z, R * 1.4 + 22, R * 1.4 + 44) || islets.some((q) => hyp(q.x - x, q.z - z) < q.r + R + 52)) continue; let b = 0; for (const I of isl) if (I.gap(x, z) < isl[b].gap(x, z)) b = I.q; islets.push({ x, z, r: R, b, h: 1.9 + r() * 2.6 }); }
  for (let k = 0; k < 700 && banks.length < 11; k++) { const x = (r() - 0.5) * span, z = (r() - 0.5) * span, R = 9 + r() * 8; if (!room(x, z, R * 1.4 + 24, R * 1.4 + 30) || banks.some((q) => hyp(q.x - x, q.z - z) < (q.r + R) * 1.4 + 5) || islets.some((q) => hyp(q.x - x, q.z - z) < q.r * 1.4 + R * 1.2 + 24)) continue; banks.push({ x, z, r: R, h: 1.5 + r() * 1.8, rock: r() }); }
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = i - HALF, z = j - HALF, k = idx(i, j); let f = -60, b = 0, m = 1e9, n = 1e9; for (let q = 0; q < 5; q++) { const g = isl[q].gap(x, z); if (g < m) { n = m; m = g; b = q; } else if (g < n) n = g; }
    if (m < 26) f = isl[b].f(x - isl[b].x, z - isl[b].z); else for (const q of islets) { const d = hyp(x - q.x, z - q.z); if (d < q.r * 2) f = Math.max(f, q.r * (0.8 + noise(x * 0.22 + o[1], z * 0.22) * 0.5) - d); if (d < q.r * 2.4) b = q.b; } F[k] = f; BIO[k] = b; GAP[k] = m; DM[k] = n;
  }
  eikonal();
  // ---- reperes de chaque ile : plage d'accostage, sommet, plateaux, promontoire, lac
  const dist = (p, x, z) => hyp(p.x - x, p.z - z), lakes = [], feats = [[], [], [], [], []], zones = []; const zone = (q, kind, x, z, R) => zones.push({ island: IDS[q], kind, x, z, r: R });
  for (const I of isl) {
    const q = I.q, sp = (I.sp = []), X4 = (I.ext = q === 4 ? 152 : 124); for (let z = I.z - X4; z <= I.z + X4; z += 4) for (let x = I.x - X4; x <= I.x + X4; x += 4) { if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) continue; const k = cellOf(x, z); if (BIO[k] === q && D[k] > 5 && GAP[k] < 20) sp.push([x, z, D[k]]); }
    const pick = (ok, score, jit = 8) => { let b = null, bs = -1e9; for (const s of sp) { if (!ok(s[0], s[1], s[2])) continue; const v = score(s[0], s[1], s[2]) + r() * jit; if (v > bs) { bs = v; b = { x: s[0], z: s[1], d: s[2] }; } } return b; };
    let bl = null, bs = -1e9; const ba = q ? Math.atan2(-I.z, -I.x) : r() * 6.28; for (let k = 0; k < 90; k++) { const a = ba + (r() - 0.5) * (q ? 1.7 : 6.28), ca = Math.cos(a), sa = Math.sin(a); let d = I.m + 14; while (d > 20 && sample(D, I.x + ca * d, I.z + sa * d) < 9) d -= 0.5; const x = I.x + ca * d, z = I.z + sa * d, gx = sample(D, x - 2, z) - sample(D, x + 2, z), gz = sample(D, x, z - 2) - sample(D, x, z + 2), al = (gx * ca + gz * sa) / (hyp(gx, gz) || 1), v = al * 3 + (sample(D, x + ca * 34, z + sa * 34) < -14 ? 1 : 0) + r(); if (d > 20 && v > bs) { bs = v; bl = { x, z, a }; } }
    if (!bl) return 'pas de plage : ' + I.id; const L = (I.L = bl);
    const S = (I.S = q === 4 ? pick((x, z, d) => d > 50 && dist(L, x, z) > 66, (x, z, d) => Math.min(d, 62) + Math.min(dist(L, x, z), 100) * 0.2, 6) : pick((x, z, d) => d > 31 && dist(L, x, z) > 46, (x, z, d) => Math.min(d, 44) + Math.min(dist(L, x, z), 80) * 0.25, 12)); if (!S) return 'terres trop etroites : ' + I.id;
    const add = (l, x, z, R, x2 = x, z2 = z, co = 3.5) => { const f = { l, x, z, R, x2, z2, co }; feats[q].push(f); return f; }, off = (d) => { const a = r() * 6.28; return [S.x + Math.cos(a) * d, S.z + Math.sin(a) * d]; }; const lim = S.d - 5;
    const RS = [32, 30, 30, 23, Math.min(S.d - 5, 50)][q], far = (p, m) => (x, z) => !p || dist(p, x, z) > m; I.RS = RS;
    if (q !== 1 && q !== 4) { const [x, z] = off(7); add(0, x, z, Math.min(RS + r() * 3, lim)); } if (q === 0 || q === 2) { const [x, z] = off(5); add(1, x, z, Math.min(20 + r() * 2, lim - 6)); add(2, S.x, S.z, 11.5); } if (q === 3) add(1, S.x, S.z, 12);
    // second plateau
    let RP = [15, 19, 21, 13, 16][q] + r() * 3, P = null; for (let t = 0; t < 4 && !P; t++) { if (t) RP -= 1.6; P = pick((x, z, d) => d > 13 - t && dist(S, x, z) > (q === 2 ? 48 : RS + RP + 7 - t * 2) && dist(S, x, z) < (q === 2 ? 62 : 999) && dist(L, x, z) > RP + 18 - t * 2, (x, z, d) => Math.min(d, 24) * 0.8, 14); } if (P) { P.r = RP; add(0, P.x, P.z, RP, P.x, P.z, 4); if (q === 4) add(1, P.x, P.z, 12.5, P.x, P.z, 7); } else if (q) return 'pas de plateau : ' + I.id; I.P = P;
    // promontoire : falaise sur la mer
    let RB = 17 + r() * 3, B = null; for (let t = 0; t < 5 && !B && q !== 3 && q !== 2; t++) { if (t) RB -= 1.4; B = pick((x, z, d) => d > 10 && d < 17 + t && dist(S, x, z) > RS + RB + 3 - t * 3 && far(P, RP + RB + 4 - t)(x, z) && dist(L, x, z) > RB + 24 - t * 2, (x, z) => dist(L, x, z) * 0.05, 10); } if (B) { B.r = RB; add(1, B.x, B.z, RB); } else if (q === 1 || q === 4) return 'pas de promontoire : ' + I.id; I.B = B;
    // lac
    let RL = [8, 0, 9, 14, 13][q] + r() * 2; if (q !== 1) { let K = null; for (let t = 0; t < 4 && !K; t++) { if (t) RL -= q === 3 || q === 4 ? 1.8 : 0.8; K = pick((x, z, d) => d > RL + 9 - t && dist(S, x, z) > RS + RL + 6 - t * 2 && far(P, RP + RL + 5 - t)(x, z) && far(B, RB + RL + 5 - t)(x, z) && dist(L, x, z) > RL + 22 - t, (x, z, d) => Math.min(d, 30) * 0.4, 9); } if (K) { I.K = K; K.r = RL; K.q = q; K.dep = q === 3 ? 1.3 : 1.7; lakes.push(K); zone(q, q === 2 ? 'oasis' : q === 4 ? 'lac_gele' : q === 3 ? 'lagune' : 'etang', K.x, K.z, RL); } else if (q === 2) return 'pas d oasis'; }
    zone(q, ['mont', 'cone', 'mesa', 'butte', 'montagne'][q], S.x, S.z, RS); if (P) zone(q, ['plateau', 'foret_calcinee', 'plateau', 'tertre', 'foret'][q], P.x, P.z, RP); if (B) zone(q, 'promontoire', B.x, B.z, RB); I.pick = pick;
  }
  const [ma, vo, de, sw, fr] = isl, hx = ma.S.x, hz = ma.S.z;
  // canyon rouge : couloir sinueux entre les deux plateaux ; buttes isolees
  const can = { x: lerp(de.S.x, de.P.x, 0.52), z: lerp(de.S.z, de.P.z, 0.52), a: Math.atan2(de.P.z - de.S.z, de.P.x - de.S.x), p: r() * 6 }; can.c = Math.cos(can.a); can.s = Math.sin(can.a); feats[2][0].R += 5; zone(2, 'canyon', can.x, can.z, 14);
  const mesas = []; for (let n = 0; n < 5; n++) { const R = 4 + r() * 3.5, m = de.pick((x, z, d) => d > R + 7 && dist(de.S, x, z) > 40 + R && dist(de.P, x, z) > de.P.r + R + 6 && dist(de.K, x, z) > de.K.r + R + 6 && dist(de.L, x, z) > 26 + R && mesas.every((p) => dist(p, x, z) > p.r + R + 7), () => 0, 5); if (!m) break; m.r = R; m.h = TIER[2][1]; mesas.push(m); feats[2].push({ l: 1, x: m.x, z: m.z, R, x2: m.x, z2: m.z, co: 4 }); }
  // glacier : langue de glace qui descend du pic, front en falaise
  let gl = fr.pick((x, z, d) => d > 9 && d < 16 && dist(fr.S, x, z) > fr.RS + 26 && dist(fr.L, x, z) > 34 && dist(fr.B, x, z) > fr.B.r + 14 && dist(fr.P, x, z) > fr.P.r + 14 && (!fr.K || dist(fr.K, x, z) > fr.K.r + 16), (x, z) => -dist(fr.S, x, z) * 0.1, 8); if (gl) { const u = (fr.RS + 13) / dist(fr.S, gl.x, gl.z); gl = { x: lerp(fr.S.x, gl.x, u), z: lerp(fr.S.z, gl.z, u), x2: gl.x, z2: gl.z, l: 0, R: 9, co: 2.5, ice: 1 }; feats[4].push(gl); zone(4, 'glacier', (gl.x + gl.x2) / 2, (gl.z + gl.z2) / 2, 18); }
  const peaks = []; for (let n = 0; n < 9; n++) { const R = 3.5 + r() * 3, m = fr.pick((x, z, d) => d > R + 5 && dist(fr.S, x, z) > fr.RS + 5 + R && dist(fr.L, x, z) > 24 + R && (!fr.K || dist(fr.K, x, z) > fr.K.r + R + 3) && dist(fr.P, x, z) > fr.P.r + R + 3 && dist(fr.B, x, z) > fr.B.r + R + 3 && peaks.every((p) => dist(p, x, z) > p.r + R + 6), () => 0, 5); if (!m) break; peaks.push({ x: m.x, z: m.z, r: R, h: R * (1.6 + r() * 0.5), p: r() * 6, n: 5 + Math.floor(r() * 3) }); }
  // grande montagne : quatre falaises de glace en anneau, coupees de corniches, puis une pyramide ; les faces des voies restent franches, les autres se dechirent en couloirs
  const mt = (W.mont = { x: fr.S.x, z: fr.S.z, r: fr.RS, y: 0, faces: [] }), mR = fr.RS - 4.5, mk = 0.96 + r() * 0.1, mp = [r() * 6.28, r() * 6.28, r() * 6.28], mh = MONT.map((v) => v[1] * mk), mTop = mh.reduce((a, b) => a + b, 0);
  { const okFace = (a) => { for (const d of [6, 11]) { const x = mt.x + Math.cos(a) * (fr.RS + d), z = mt.z + Math.sin(a) * (fr.RS + d); if (sample(D, x, z) < 6 || dist(fr.P, x, z) < fr.P.r + 9 || dist(fr.B, x, z) < fr.B.r + 9 || (fr.K && dist(fr.K, x, z) < fr.K.r + 6) || (gl && hyp(gl.x - x, gl.z - z) < 17) || peaks.some((p) => dist(p, x, z) < p.r + 5)) return false; } return true; };
    for (let k = 0; k < 300 && mt.faces.length < 2; k++) { const a = r() * 6.283; if (okFace(a) && mt.faces.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > (k < 200 ? 1.5 : 1.1))) mt.faces.push(a); } if (mt.faces.length < 2) return 'pas de face a grimper'; }
  const faceK = (a, u, v) => { let w = 1; for (const f of mt.faces) w *= smooth(u, v, Math.abs(Math.atan2(Math.sin(a - f), Math.cos(a - f)))); return w; };
  const montT = (x, z) => { const dx = x - mt.x, dz = z - mt.z, r0 = hyp(dx, dz), a = Math.atan2(dz, dx), ca = 0.4 + 0.6 * faceK(a, 0.35, 0.8), m = 0.9 + 0.045 * Math.sin(2 * a + mp[0]) + 0.035 * Math.sin(3 * a + mp[1]) + 0.02 * Math.sin(5 * a + mp[2]); return ((r0 / m + (nz(x, z, 0.07, 4) - 0.5) * 8 * ca * smooth(3, 13, r0) + (noise(x * 0.42 + o[1], z * 0.42) - 0.5) * 1.8 * ca * smooth(4, 10, r0)) * 45) / mR; }; // 45 au pied, 0 au sommet
  const montH = (x, z) => { const t = montT(x, z); if (t >= 45) return 0; let h = 0; for (let i = 0; i < MONT.length; i++) { const a = i ? MONT[i - 1][0] : 45, b = MONT[i][0]; if (t >= a) break; h += mh[i] * clamp((a - t) / (a - b)); } const an = Math.atan2(z - mt.z, x - mt.x); h += (4 * Math.sin(an + mp[0]) + 2.6 * Math.sin(2 * an + mp[1])) * faceK(an, 0.3, 0.9) * smooth(45, 36, t) * smooth(6, 20, t); let w = smooth(0.42, 0.62, nz(x, z, 0.035, 3, 2)) * 0.62; w *= faceK(an, 0.3, 0.6) * smooth(45, 40, t); return lerp(h, mTop * clamp((45 - t) / 41.6), w) + w * (noise(x * 0.3, z * 0.3 + o[2]) - 0.5) * 3; };
  // volcan : cone raide, coulees loin de la plage et des plateaux
  const rimR = 11.5, volTop = 24 + r() * 4, flows = [], angOf = (p) => Math.atan2(p.z - vo.S.z, p.x - vo.S.x), dA = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); for (let k = 0; k < 400 && flows.length < 4; k++) { const a = r() * 6.28; if (dA(a, angOf(vo.L)) < 0.75 || dA(a, angOf(vo.P)) < 0.62 || dA(a, angOf(vo.B)) < 0.5 || flows.some((f) => dA(a, f.a) < 0.55)) continue; const n = flows.length; flows.push({ a, p: r() * 6, w: n ? 1.1 : 1.8, end: n ? 38 + r() * 16 : 140 }); } if (!flows.length) return 'pas de coulee'; zone(1, 'champ_de_lave', vo.S.x + Math.cos(flows[0].a) * 46, vo.S.z + Math.sin(flows[0].a) * 46, 20);
  zone(2, 'dunes', de.L.x, de.L.z, 34);
  LAVA.fill(0); TRAIL.fill(0); ROCKY.fill(0); ICE.fill(0); W.lava.length = 0; for (const E of EL) E.fill(-99);
  // ---- etages : champs signes
  for (const I of isl) { const q = I.q, F2 = feats[q], x0 = Math.max(1, I.x - I.ext + HALF), x1 = Math.min(N - 1, I.x + I.ext + HALF), z0 = Math.max(1, I.z - I.ext + HALF), z1 = Math.min(N - 1, I.z + I.ext + HALF);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const k = idx(i, j), d = D[k]; if (d < 0.5 || BIO[k] !== q || GAP[k] > 20) continue; const x = i - HALF, z = j - HALF; let any = false; for (const f of F2) if (hyp(x - f.x, z - f.z) < f.R + 14 || f.ice) { any = true; break; } if (!any) continue;
      const wa = (nz(x, z, 0.04, 5, 2) - 0.5) * 13 + (noise(x * 0.17 + o[1], z * 0.17) - 0.5) * 3, wb = (nz(x, z, 0.045, 6, 2) - 0.5) * 11 + (noise(x * 0.2, z * 0.2 + o[2]) - 0.5) * 2.5, keep = Math.min(hyp(x - I.L.x, z - I.L.z) - 19, I.K ? hyp(x - I.K.x, z - I.K.z) - I.K.r - 5 : 99);
      for (const f of F2) { let dx = x - f.x, dz = z - f.z; const vx = f.x2 - f.x, vz = f.z2 - f.z, l2 = vx * vx + vz * vz; let R = f.R; if (l2) { const t = clamp((dx * vx + dz * vz) / l2); dx -= vx * t; dz -= vz * t; R += (1 - t) * 3; } const s = Math.min(1, f.R / 14); let e = Math.min(R - hyp(dx, dz) + (f.l === 1 ? wb : f.l === 2 ? (wa + wb) * 0.35 : wa) * s, d - f.co + wb * 0.12, keep); if (f.ice && e > 0) ICE[k] = Math.max(ICE[k], smooth(0.5, 2.5, e)); if (e > EL[f.l][k]) EL[f.l][k] = e; }
      if (q === 2) { const u = (x - can.x) * can.c + (z - can.z) * can.s, v = -(x - can.x) * can.s + (z - can.z) * can.c, c = Math.abs(u + Math.sin(v * 0.13 + can.p) * 4 * smooth(0, 20, Math.abs(v))) - 5.2 + wb * 0.12; EL[0][k] = Math.min(EL[0][k], c); if (EL[1][k] > -20) EL[1][k] = Math.min(EL[1][k], c - 2); }
    } }
  const soft = [
    (x, z, d) => Math.min(d, 13) * 0.075 + smooth(11, 26, d) * (1.1 + 2.6 * nz(x, z, 0.022, 4)) + smooth(16, 40, d) * (noise(x * 0.09 + o[2], z * 0.09) - 0.5) * 0.9,
    (x, z, d, k) => { // volcan : cone, cratere, coulees
      const dx = x - vo.S.x, dz = z - vo.S.z, q0 = hyp(dx, dz), t = Math.atan2(dz, dx), q = q0 + (nz(x, z, 0.09, 5) - 0.5) * 4.5, run = rimR + (volTop - 5) / 1.72; let h = Math.min(d, 9) * 0.085 + smooth(5, 22, d) * (0.6 + 1.5 * nz(x, z, 0.035, 4)), ap = 5.5 * smooth(run + 15, run - 2, q), cone = volTop - 1.72 * Math.max(0, q - rimR); if (q < run + 8) { const rid = Math.abs(noise(t * 3.2 + o[3], q * 0.05 + 4) - 0.5) * 2; cone -= rid * 1.8 * smooth(rimR, rimR + 5, q); }
      h += sminP(ap, cone, 3); const fl = volTop - 6.2, base = h; if (q < rimR) h = lerp(fl, base, smooth(5, rimR - 0.3, q)); if (q0 < 8) LAVA[k] = Math.max(LAVA[k], smooth(6.2, 5.2, q)); if (EL[0][k] > -3 || EL[1][k] > -3) return h;
      for (const f of flows) { const off = Math.sin(q0 * 0.16 + f.p) * 2.6 * smooth(6, 20, q0), da = Math.atan2(Math.sin(t - f.a), Math.cos(t - f.a)), l = Math.abs(da * q0 - off); if (Math.abs(da) > 1.1 || q0 < 3) continue; const fade = smooth(f.end + 1, f.end - 4, q0); if (!fade) continue; const w = f.w * (0.85 + noise(q0 * 0.5, f.p) * 0.7 + smooth(30, 70, q0) * 0.7); if (q0 < rimR + 3) h = lerp(h, Math.min(h, fl + 1.5 + Math.max(0, q0 - 5) * 0.12), smooth(3.4, 1.4, l) * fade);
        const cr = smooth(13, 5, l + (noise(x * 0.2, z * 0.2) - 0.5) * 7) * fade * smooth(run - 2, run + 6, q0); ROCKY[k] = Math.max(ROCKY[k], cr); h += cr * (noise(x * 0.55, z * 0.55) - 0.35) * 0.9; h += (smooth(w + 2.6, w + 0.9, l) * 0.55 - smooth(w + 0.7, w - 0.4, l) * 0.8) * fade * smooth(rimR - 2, rimR + 4, q0); LAVA[k] = Math.max(LAVA[k], smooth(w + 0.5, w - 0.5, l) * fade * smooth(1, 4, d)); }
      return h;
    },
    (x, z, d) => { const w = nz(x, z, 0.05, 2) * 7, c = Math.sin(x * 0.13 + z * 0.08 + w); return Math.min(d, 8) * 0.085 + smooth(6, 18, d) * (0.5 + 1.5 * nz(x, z, 0.035, 4)) + smooth(8, 20, d) * (c > -0.3 ? (c + 0.3) * 1.8 : 0); }, // dunes
    (x, z, d) => { const n = nz(x, z, 0.06, 4) - 0.5, p = noise(x * 0.2 + 9, z * 0.2) - 0.5, h = Math.min(d, 7) * 0.075 - 0.18 + n * 4.2 + p * 0.8 + smooth(12, 30, d) * 0.3 + smooth(0.1, 0.34, n) * 1.4; return d > 5 ? Math.max(h, -0.62 + n * 0.5) : lerp(Math.min(d, 7) * 0.09, h, smooth(1, 5, d)); }, // marais
    (x, z, d) => { let h = Math.min(d, 9) * 0.09 + smooth(5, 20, d) * (0.9 + 2.6 * nz(x, z, 0.032, 4)); const q0 = hyp(x - fr.S.x, z - fr.S.z); if (q0 < fr.RS + 5) h = lerp(3, h, smooth(fr.RS - 14, fr.RS + 5, q0)) + montH(x, z);
      for (const q of peaks) { const px = x - q.x, pz = z - q.z, d2 = hyp(px, pz); if (d2 > q.r * 1.1) continue; const e = 1 - (d2 * (1 + 0.2 * Math.abs(Math.sin(Math.atan2(pz, px) * q.n * 0.5 + q.p)))) / q.r; if (e > 0) h += q.h * e; } return h; },
  ];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = i - HALF, z = j - HALF, k = idx(i, j), d = D[k], b = BIO[k]; let h;
    if (d < 0) {
      const q = -d, s2 = DM[k]; if (q > 105 && banks.every((p) => Math.abs(x - p.x) > p.r * 2 || Math.abs(z - p.z) > p.r * 2)) h = -(8.6 + 2 + 4.5 * nz(x, z, 0.02, 4, 2) + Math.min(4.4, 1.3)); else {
        const lag = smooth(0.46, 0.7, nz(x, z, 0.018, 3, 2)) * smooth(48, 80, s2), w = 11 + 26 * lag; h = -(Math.min(q, w) * 0.115 + smooth(0, 11, q) * 0.75 + smooth(w, w + 12, q) * 7.2 + smooth(w + 8, w + 60, q) * (2 + 4.5 * nz(x, z, 0.02, 4, 2)));
        if (lag > 0.05) h += lag * smooth(6, 14, q) * smooth(w, w - 8, q) * 0.5; h += smooth(4, 14, q) * smooth(105, 70, q) * (nz(x, z, 0.09, 5, 2) - 0.5) * 1.1;
        const rk = q > 5 ? smooth(0.62, 0.72, nz(x, z, 0.085, 6)) * smooth(105, 80, q) : 0; if (rk > 0) { ROCKY[k] = rk; const h0 = h; h += rk * (0.35 + Math.min(1.7, -h * 0.22)) * (0.5 + noise(x * 0.6, z * 0.6)); h = Math.min(h, h0 < -6.4 ? -6.4 : -0.6); }
        for (const p of banks) { const e0 = hyp(x - p.x, z - p.z) / p.r; if (e0 > 2) continue; const e = e0 + (noise(x * 0.13, z * 0.13) - 0.5) * 0.5; if (e < 1.7) { const t = smooth(1.6, 0.5, e); h = Math.max(h, lerp(-14, -p.h + (noise(x * 0.3, z * 0.3) - 0.5) * 0.7, t)); if (p.rock > 0.5) ROCKY[k] = Math.max(ROCKY[k], smooth(0.45, 0.6, noise(x * 0.24, z * 0.24)) * t); } }
      } h = Math.min(h, -7.6 * smooth(14, 5, (s2 - GAP[k]) / 2)); // chenal profond a mi-chemin de deux iles
    } else if (GAP[k] >= 22) { const q = islets.find((p) => hyp(x - p.x, z - p.z) < p.r * 2.2); h = Math.min(d, 5) * 0.12 + (q ? smooth(2, q.r * 0.9, d) * q.h * (0.7 + noise(x * 0.3, z * 0.3) * 0.6) : 0); } else {
      h = soft[b](x, z, d, k); const K = isl[b].K; if (K) { const e = hyp(x - K.x, z - K.z) + (noise(x * 0.14 + o[3], z * 0.14) - 0.5) * 5; if (e < K.r + 20) { h = lerp(h, Math.min(h, 1.25), smooth(K.r + 20, K.r + 5, e)); const t = smooth(K.r + 6, K.r - 2.5, e); if (b === 4) { h = lerp(h, 0.3, smooth(K.r + 5, K.r, e)); ICE[k] = Math.max(ICE[k], smooth(K.r + 0.6, K.r - 0.6, e)); } else h = lerp(h, -K.dep, t); } }
      if (EL[0][k] > -6 || EL[1][k] > -6 || EL[2][k] > -6) { const T = TIER[b], c = cliff(EL[0], k), c1 = cliff(EL[1], k), c2 = cliff(EL[2], k), m = Math.max(c, c1); if (b === 3 && m > 0) h = lerp(h, Math.max(h, 0.8), m); h += c * T[0] + c1 * T[1] + c2 * T[2] + m * (noise(x * 0.13, z * 0.13 + o[6]) - 0.5) * 0.9; }
    } if (h < 0) h = Math.min(h, seabed(h, x, z, D[k], o, BIO[k]), -0.02); const ed = HALF - Math.max(Math.abs(x), Math.abs(z)); if (ed < 16) h = lerp(-14, h, smooth(1, 16, ed)); H[k] = h;
  }
  Object.assign(W.hill, { x: hx, z: hz, y: heightAt(hx, hz) });
  if (!pickStart(r, ma.L)) return 'pas de plage de depart'; ma.L = { x: W.start[0], z: W.start[1], a: W.startAngle };
  for (const I of isl) { const sea = flood(cellOf(I.L.x, I.L.z), (n) => H[n] > -6); if (isl.some((Q) => Q !== I && sea[cellOf(Q.L.x, Q.L.z)])) return 'eau trop peu profonde autour de ' + I.id; } // tot, avant le travail couteux
  // ---- grottes : les portes sculptent le relief
  const list = [], env = { D: (x, z) => sample(D, x, z), H: heightAt }, plan = cavePlan(r); ROOF.fill(-1e3);
  for (const [id, b, theme, cfg0] of plan) {
    const q = isl[b]; let c = null;
    if (b === 4) { // au flanc de la montagne : la grotte haute d'abord (gouffre ou geode), puis la basse ; portes au pied d'une falaise, sur une corniche, une par face
      if (list.some((g) => g.island === 'frost')) continue; const H0 = H.slice(), R0 = ROOF.slice(), cfgOf = (nid) => { const o = []; for (let g = plan.find((v) => v[0] === nid)[3]; o.length < 3; g = g.fallback) o.push(g); return o; };
      const flank = (nid, lvOf, f, cf, n) => { for (let k = 0; k < n; k++) { const cfg = cf[Math.floor(k / 40) % cf.length], lv = lvOf(cfg, k), a = f + (r() - 0.5) * 0.36; let d = fr.RS + 4; while (d > 5 && montT(mt.x + Math.cos(a) * d, mt.z + Math.sin(a) * d) > MONT[lv][0] + 0.4) d -= 0.25; const x = mt.x + Math.cos(a) * d, z = mt.z + Math.sin(a) * d, y = heightAt(x, z), t = Math.atan2(heightAt(x, z + 4) - heightAt(x, z - 4), heightAt(x + 4, z) - heightAt(x - 4, z)) + (r() - 0.5) * 0.3, dx = Math.cos(t), dz = Math.sin(t); if (dx * Math.cos(a) + dz * Math.sin(a) > -0.75 || heightAt(x + dx * 4, z + dz * 4) < y + 5) continue;
        const g = growCave(nid, ISL(b), theme, cfg, { x, y, z, dx, dz }, { ...env, tight: 1 }, r, list); if (g) { sculpt(g, o[4]); return g; } } return null; };
      let up = null, lo = null; for (let g = 0; g < 5 && !lo; g++) { if (g) { H.set(H0); ROOF.set(R0); } up = flank('frost_2', (q, k) => (q.kind === 'gouffre' && k < 200 ? 5 : 3), mt.faces[1], cfgOf('frost_2'), 400); if (!up) continue; const alt = up.kind === 'geode' ? 'gouffre' : 'geode'; list.push(up); lo = flank('frost_1', () => 1, mt.faces[0], [...cfgOf('frost_1'), { kind: alt, name: KINDS[alt].names[plan.some((v) => v[3].name === KINDS[alt].names[0]) ? 1 : 0], s: 0.6 }], 320); list.pop(); }
      if (!lo) return 'grotte impossible : frost'; list.push(lo, up); continue;
    }
    const cfgs = []; for (let g = cfg0; g && cfgs.length < 3; g = g.fallback) cfgs.push(g); for (const cfg of cfgs) for (let k = 0; k < 700 && !c; k++) {
      const s = q.sp[Math.floor(r() * q.sp.length)], x = s[0] + (r() - 0.5) * 4, z = s[1] + (r() - 0.5) * 4, d = sample(D, x, z), pref = k < 350 ? cfg.site : null; if (d < 8 || d > (k < 450 ? 34 : 60) || pref === 'coast' && d > 20 || !b && d < 12) continue; const h = heightAt(x, z); if (h > (b === 1 ? 11 : 15) || pref === 'low' && h > 5 || pref === 'high' && h < 5.5 || !pref && k < 350 && h > 8) continue;
      if (dist(q.L, x, z) < (b ? 20 : 24) || dist(q.S, x, z) < 14 || q.K && dist(q.K, x, z) < q.K.r + 8 || sample(LAVA, x, z) > 0.02) continue;
      // cap : vers le haut de la pente et vers l'interieur
      let gx = heightAt(x + 4, z) - heightAt(x - 4, z), gz = heightAt(x, z + 4) - heightAt(x, z - 4); const sx = sample(D, x + 4, z) - sample(D, x - 4, z), sz = sample(D, x, z + 4) - sample(D, x, z - 4), w = b ? 0.3 : 0.08; gx += sx * w; gz += sz * w; let a = Math.atan2(gz, gx) + (r() - 0.5) * 0.7; const dx = Math.cos(a), dz = Math.sin(a);
      const y = Math.max(h, 0.85); if ([2, 4, 6, 8].some((s) => { const v = heightAt(x - dx * s, z - dz * s); return v < 0.3 || Math.abs(v - y) > 2.4; }) || sample(D, x - dx * 7, z - dz * 7) < 2.5) continue; if (b === 1 && [0, 4, 8].some((s) => sample(LAVA, x - dx * s, z - dz * s) > 0)) continue;
      if (k < 450 && heightAt(x + dx * 5, z + dz * 5) < h + 2.5) continue; // de preference au pied d'une paroi
      if (list.some((p) => doorsOf(p).some((e) => hyp(e.x - x, e.z - z) < 34))) continue;
      const g = { ...env, D: (X, Z) => sample(D, X, Z) - (b === 1 && sample(LAVA, X, Z) > 0.1 && hyp(X - vo.S.x, Z - vo.S.z) < rimR + 1 ? 9 : 0) - (hyp(X - q.L.x, Z - q.L.z) < 16 || q.K && hyp(X - q.K.x, Z - q.K.z) < q.K.r + 3 ? 99 : 0) }; c = growCave(id, ISL(b), theme, cfg, { x, y, z, dx, dz }, g, r, list);
      if (c && c.prims.some((p) => hyp(p.ax - q.L.x, p.az - q.L.z) < 16 || q.K && hyp(p.bx - q.K.x, p.bz - q.K.z) < q.K.r + p.r + 2)) c = null;
      if (c && k < 600 && [q.P, q.B].some((t) => t && c.prims.some((p) => { const X = p.bx - p.ax, Z = p.bz - p.az, u = clamp(((t.x - p.ax) * X + (t.z - p.az) * Z) / (X * X + Z * Z || 1), 0, 1); return hyp(p.ax + X * u - t.x, p.az + Z * u - t.z) < p.r + 8; }))) c = null; // laisse la place du lieu haut
    }
    if (!c) return 'grotte impossible : ' + id; list.push(c); sculpt(c, o[4]);
  }
  // ---- lieux : un replat chacun
  W.places = []; W.landings = {}; NETY.fill(-1e3); ND.fill(99); BLK.fill(0); const jobs = [];
  for (const I of isl) {
    const q = I.q, mine = [], L = I.L; W.landings[I.id] = [L.x, L.z]; const own = list.filter((c) => c.island === I.id), doors = own.flatMap(doorsOf);
    const rank = (d) => (d[0] === 'oasis' ? 0.5 : ['summit', 'high', 'coast', 'far', 'inland'].indexOf(d[2])), order = PLACES[I.id].slice().sort((a, b) => rank(a) - rank(b)), highs = (q === 4 ? [I.B] : [I.P, I.B]).filter(Boolean); if (!q && I.B) highs.reverse();
    const relief = (x, z, R) => { let lo = 1e9, hi = -1e9; for (let a = 0; a < 12; a++) for (const m of [1, 0.55]) { const X = x + Math.cos(a * 0.5236) * R * m, Z = z + Math.sin(a * 0.5236) * R * m, h = heightAt(X, Z); if (sample(LAVA, X, Z) > 0.05 || sample(ROOF, X, Z) > h - 0.4) return 99; if (h < lo) lo = h; if (h > hi) hi = h; } return lo < (q === 3 ? -0.8 : 0.15) ? 90 : hi - lo; };
    for (const [key, name, site, R] of order) { let p = null; const free = (x, z, m) => mine.every((v) => hyp(v.x - x, v.z - z) > v.r + R + m) && doors.every((e) => hyp(e.x - x, e.z - z) > R + 9 && hyp(e.x - e.dx * 8 - x, e.z - e.dz * 8 - z) > R + 6);
      if (site === 'summit') { if (q === 1) { for (let k = 0; k < 40 && !p; k++) { const a = r() * 6.28; if (flows.every((f) => dA(a, f.a) > 0.75)) p = { x: vo.S.x + Math.cos(a) * (rimR + 1.5), z: vo.S.z + Math.sin(a) * (rimR + 1.5) }; } if (!p) return 'pas d autel'; p.y = heightAt(p.x, p.z); } else { const s = q === 4 ? I.P : I.S; p = { x: s.x, z: s.z, y: heightAt(s.x, s.z) }; } }
      const top = !p && (site === 'high' || key === 'phare') ? highs.pop() : null;
      const low = (x, z) => { const k = cellOf(x, z); return EL[0][k] < -R - 2 && EL[1][k] < -R - 2; };
      for (const m of [22, 14, 7, 3]) { if (p) break; p = I.pick((x, z, d) => { if (d < R + (m > 3 ? 3 : 1.5) || (q === 4 && dist(I.S, x, z) < I.RS + R + 5) || !free(x, z, m) || hyp(x - L.x, z - L.z) < R + 17) return false; if (top) { if (dist(top, x, z) > top.r) return false; } else { if (m > 3 && !low(x, z)) return false; if (q === 4 && ICE[cellOf(x, z)] > 0.1) return false; if (site === 'coast' && d > R + 13 || site === 'inland' && m > 7 && d < R + 11) return false; if (key === 'oasis' && (dist(I.K, x, z) > I.K.r + R + (m > 7 ? 9 : 14) || dist(I.K, x, z) < I.K.r + R + 1)) return false; } return relief(x, z, R + 0.5) < (top ? 2.6 : m > 14 ? 1.7 : m > 7 ? 2.4 : m > 3 ? 3.4 : 5); },
        (x, z, d) => (top ? (key === 'phare' ? -d * 0.4 : -dist(top, x, z) * 0.4) : site === 'far' ? hyp(x - L.x, z - L.z) * 0.35 : 0) + Math.min(50, ...mine.map((v) => hyp(v.x - x, v.z - z))) * 0.25, 5); if (p) { let s = 0; for (let a = 0; a < 8; a++) s += heightAt(p.x + Math.cos(a * 0.785) * R * 0.6, p.z + Math.sin(a * 0.785) * R * 0.6) / 8; p.y = Math.max(0.85, s); } }
      if (!p) return `pas de place : ${I.id} ${key}`; disc(p.x, p.z, R + 0.9, (k) => { p.y = Math.max(p.y, ROOF[k] - 0.3); }); const P = { id: I.id + '_' + key, island: I.id, kind: key, name, x: p.x, y: p.y, z: p.z, yaw: 0, r: R }; mine.push(P); terrace(P.x, P.z, P.y, R + 1.4); disc(P.x, P.z, R + 4, (k, d) => { if (d < R + 1.6) BLK[k] = 1; else BLK[k] ||= 2; }); jobs.push({ q, x: P.x, z: P.z, y: P.y, r: R, P, first: site === 'summit' });
    }
    W.places.push(...PLACES[I.id].map((d) => mine.find((m) => m.kind === d[0]))); if (q === 4) for (const c of own) { const e = c.entrance; let x = e.x - e.dx * 5, z = e.z - e.dz * 5; for (let k = 0; k < 160 && montT(x, z) < 45; k++) { x -= e.dx * 0.5; z -= e.dz * 0.5; } x -= e.dx * 3.6; z -= e.dz * 3.6; const y = clamp(heightAt(x, z), 0.9, 5); c.foot = [x, z]; terrace(x, z, y, 3); jobs.push({ q, x, z, y, r: 2.4, a: Math.atan2(-e.dz, -e.dx) }); disc(x, z, 3, (k) => { BLK[k] ||= 2; }); } // sentier jusqu'au pied de chaque voie
    for (const e of doors) { if (q !== 4) jobs.push({ q, x: e.x - e.dx * 4.5, z: e.z - e.dz * 4.5, y: e.y + 0.06, r: 2.4, a: Math.atan2(-e.dz, -e.dx) }); disc(e.x - e.dx * 2, e.z - e.dz * 2, 5.5, (k) => { BLK[k] = 1; }); disc(e.x - e.dx * 4.5, e.z - e.dz * 4.5, 7, (k) => { BLK[k] ||= 2; }); }
  }
  { const y = heightAt(mt.x, mt.z); terrace(mt.x, mt.z, y, 3.2); mt.y = y; disc(mt.x, mt.z, fr.RS + 6, (k) => { if (montT((k % W1) - HALF, Math.floor(k / W1) - HALF) < 45.5) BLK[k] = 1; }); } // aucun sentier sur la montagne
  // ---- sentiers : un reseau par ile, qui part de la plage
  for (const I of isl) { const L = I.L; terrace(L.x, L.z, clamp(heightAt(L.x, L.z), 0.65, 1.3), 4); disc(L.x, L.z, 2.6, (k) => { NETY[k] = H[k]; }); joinNet(L.x, L.z, heightAt(L.x, L.z)); guide(I, jobs.filter((j) => j.q === I.q)); const J = jobs.filter((j) => j.q === I.q).sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0) || dist(L, a.x, a.z) - dist(L, b.x, b.z)); for (const j of J) if (![0, 1, 2, 3].some((k) => trail(j, k))) return `sentier impossible (${W.why}) : ${j.P ? j.P.id : 'grotte ' + I.id}`; }
  relax(); const shut = block(); if (shut) return shut;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) grassMask(i, j, o, list, de.K);
  // ---- bilan
  for (const f of flows) { const n = 5; for (let i = 0; i < n; i++) { const q = rimR + 3 + (i / n) * (Math.min(60, f.end) - rimR - 4), a = f.a + (Math.sin(q * 0.16 + f.p) * 2.6 * smooth(6, 20, q)) / q; W.lava.push({ x: vo.S.x + Math.cos(a) * q, z: vo.S.z + Math.sin(a) * q }); } } W.lava.unshift({ x: vo.S.x, z: vo.S.z }); for (const q of W.lava) q.y = heightAt(q.x, q.z);
  W.ice = []; for (let k = 0; k < 4000 && W.ice.length < 90; k++) { const s = fr.sp[Math.floor(r() * fr.sp.length)], x = s[0] + (r() - 0.5) * 4, z = s[1] + (r() - 0.5) * 4, h = heightAt(x, z), kc = cellOf(x, z); if (h < 0.4 || D[kc] < 3 || hyp(x - mt.x, z - mt.z) < fr.RS + 7 || TRAIL[kc] > 0 || trailNear(x, z, 2.6) || slopeAt(x, z) > 1.6 || W.places.some((p) => hyp(p.x - x, p.z - z) < p.r + 2) || W.ice.some((q) => hyp(q.x - x, q.z - z) < 3) || list.some((c) => doorsOf(c).some((e) => hyp(x - e.x, z - e.z) < 8))) continue; const big = peaks.some((p) => Math.abs(hyp(p.x - x, p.z - z) - p.r * 0.9) < 2.4) || (ICE[kc] > 0.2 && h > 3); if (!big && r() > 0.2) continue; W.ice.push({ x, y: h, z, h: big ? 1.6 + r() * 2.6 : 0.8 + r() * 1.2, a: r() * 6.28, t: 0.12 + r() * 0.3 }); }
  W.seed = seed; W.shape = kinds[0]; W.islands = isl.map(({ id, x, z, r: R }) => ({ id, name: ISLANDS[id], x, z, r: R })); W.ruins = [hx, hz]; W.islets = islets; W.banks = banks; W.mesas = mesas; W.peaks = peaks; W.lakes = lakes.map(({ x, z, r: R, q }) => ({ x, z, r: R, island: IDS[q] })); W.zones = zones; W.craterY = volTop - 5;
  W.caves = list.map((c) => ({ id: c.id, island: c.island, theme: c.theme, kind: c.kind, name: c.name, entrance: c.entrance, exits: doorsOf(c).slice(1), rooms: c.rooms.map(({ x, y, z, r: R, kind }) => ({ x, y, z, r: R, kind })), deep: { x: c.deep.x, y: c.deep.y, z: c.deep.z, r: c.deep.r } })); const bad = surface(list); if (bad.length && !W.debug) return bad.join(' ; '); paintWalls(); finishCaves(list, heightAt, seed); return null;
}
const ISL = (b) => IDS[b];
function pickStart(r, L) { // plage large, plate, tournee vers le large
  let best = null, bs = -1e9; const [hx, hz] = [W.hill.x, W.hill.z];
  for (let k = 0; k < 720; k++) {
    const a = (k / 720) * 6.2832, ca = Math.cos(a), sa = Math.sin(a); let d = 118; while (d > 25 && sample(D, ca * d, sa * d) < 10.8) d -= 0.5; if (d <= 25) continue; const x = ca * d, z = sa * d; if (Math.hypot(x - hx, z - hz) < 40 || sample(EL[0], x, z) > -9 || sample(EL[1], x, z) > -9 || sample(H, x, z) > 1.5) continue;
    const gx = sample(D, x + 2, z) - sample(D, x - 2, z), gz = sample(D, x, z + 2) - sample(D, x, z - 2), al = -(gx * ca + gz * sa) / (Math.hypot(gx, gz) || 1); if (al < 0.88) continue; let sand = 0, n = 0; for (let i = -4; i <= 4; i++) for (let j = -2; j <= 5; j++) { const h = heightAt(x + ca * j * 2 - sa * i * 3, z + sa * j * 2 + ca * i * 3); n++; if (h > 0.05 && h < 1.6) sand++; } const wx = x + ca * 7 - sa * 6, wz = z + sa * 7 + ca * 6, wh = heightAt(wx, wz); if (wh < 0 || wh > 0.75) continue;
    let sc = (sand / n) * 6 - Math.min(40, hyp(x - L.x, z - L.z)) * 0.08 + al * 3 + r() * 2.2; if (sample(D, x + ca * 34, z + sa * 34) > -10) sc -= 3; if (sc > bs) { bs = sc; best = [x, z, a, wx, wz, sand / n]; }
  }
  if (!best || best[5] < 0.7) return false; W.start = [best[0], best[1]]; W.startAngle = best[2]; W.wreck = [best[3], best[4]]; return true;
}
const doorsOf = (c) => c.doors || [c.entrance];
// ancienne version de caves.js : ni carve ni caveBounds
const boundsOf = CV.caveBounds || ((c) => { const b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (const p of c.prims) { const m = p.r + 10; b.x0 = Math.min(b.x0, p.ax - m, p.bx - m); b.x1 = Math.max(b.x1, p.ax + m, p.bx + m); b.z0 = Math.min(b.z0, p.az - m, p.bz - m); b.z1 = Math.max(b.z1, p.az + m, p.bz + m); } return b; });
const carveAt = CV.carve || ((c, x, z, h, d, nz) => {
  const m = coverAt(c, x, z, nz), e = c.entrance, s = (x - e.x) * e.dx + (z - e.z) * e.dz, l = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx); if (d > 1.5 && m > h) h = lerp(h, m, smooth(1.5, 5, d));
  if (s < 0.5) return lerp(h, e.y + 0.06, smooth(4.5, 0, Math.hypot(Math.max(0, l - 2.7), Math.max(0, -s - 5.5)))); return s < 2.6 && l < 2.3 ? Math.max(h, e.y + 5.2 * smooth(0.35, 1.7, s)) : h;
});
function sculpt(c, on) { // releve la terre au-dessus des galeries, aplanit les seuils
  const b = boundsOf(c); for (let j = Math.max(0, Math.floor(b.z0 + HALF)); j <= Math.min(N, b.z1 + HALF); j++) for (let i = Math.max(0, Math.floor(b.x0 + HALF)); i <= Math.min(N, b.x1 + HALF); i++) {
    const x = i - HALF, z = j - HALF, k = idx(i, j), nz = noise(x * 0.33 + on, z * 0.33); H[k] = carveAt(c, x, z, H[k], D[k], nz); if (!CV.planD || c.prims.some((p) => !CV.outBox(p, x, z, 1.8) && CV.planD(p, x, z) < 1.7)) ROOF[k] = Math.max(ROOF[k], coverAt(c, x, z, nz)); // au-dela, le talus peut etre entame par un sentier
    for (const e of doorsOf(c)) { const s = (x - e.x) * e.dx + (z - e.z) * e.dz, l = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx); if (s >= 0.5 && s < 1.7 && l < 2.3) H[k] = Math.min(H[k], e.y + 0.6 + 5.2 * smooth(0.35, 1.7, s)); } // falaise abrupte : garde l'ouverture
    if (LAVA[k] > 0) for (const e of doorsOf(c)) { const s = (x - e.x) * e.dx + (z - e.z) * e.dz, l = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx); if (s < 2 && s > -8 && l < 5) LAVA[k] = 0; }
  }
}
// ================================================================ replats et sentiers
const NX = new Float32Array(LEN), NZ = new Float32Array(LEN), ND = new Float32Array(LEN), NH = new Float32Array(LEN); // abords du reseau : point d'axe le plus proche, distance, hauteur
const joinNet = (x, z, y) => disc(x, z, 6, (k, d) => { if (d < ND[k]) { ND[k] = d; NX[k] = x; NZ[k] = z; NH[k] = y; } });
const disc = (x, z, R, f) => { for (let j = Math.max(0, Math.ceil(z - R + HALF)); j <= Math.min(N, z + R + HALF); j++) for (let i = Math.max(0, Math.ceil(x - R + HALF)); i <= Math.min(N, x + R + HALF); i++) { const d = hyp(i - HALF - x, j - HALF - z); if (d <= R) f(idx(i, j), d); } };
const trailNear = (x, z, R) => { let t = false; disc(x, z, R, (k) => { if (NETY[k] > -999) t = true; }); return t; };
const bank = (d, dh) => { const a = Math.abs(dh); return 1 - smooth(0, a < 1 ? 2 : clamp(a / 2.2, 1, 2.6), d); }; // talus : doux si le raccord est bas, paroi franche sinon
function terrace(x, z, y, R) { disc(x, z, R + 3, (k, d) => { const dh = y - H[k]; let h = H[k] + dh * (d <= R ? 1 : bank(d - R, dh)); if (h < H[k]) h = Math.min(H[k], Math.max(h, ROOF[k] - 0.5)); H[k] = h; }); }
const GN = 152, GU = new Float32Array((GN * 2 + 1) ** 2), GT = new Float32Array(GU.length), GW = GN * 2 + 1; let gx0 = 0, gz0 = 0; // relief adouci sur lequel on cherche les traces, fenetre d'une ile
function guide(I, jobs) {
  gx0 = clamp(Math.round(I.x) - GN + HALF, 0, N - GW + 1); gz0 = clamp(Math.round(I.z) - GN + HALF, 0, N - GW + 1); const B = 4; for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) GU[j * GW + i] = Math.max(-3, H[idx(i + gx0, j + gz0)]);
  for (let p = 0; p < 2; p++) { for (let j = 0; j < GW; j++) { let s = 0; for (let i = -B; i < GW; i++) { s += GU[j * GW + Math.min(GW - 1, i + B)]; if (i >= 0) { GT[j * GW + i] = s / (B * 2 + 1); s -= GU[j * GW + Math.max(0, i - B)]; } else if (i > -B) s += 0; else s += 0; } } for (let i = 0; i < GW; i++) { let s = 0; for (let j = -B; j < GW; j++) { s += GT[Math.min(GW - 1, j + B) * GW + i]; if (j >= 0) { GU[j * GW + i] = s / (B * 2 + 1); s -= GT[Math.max(0, j - B) * GW + i]; } } } }
  for (const q of jobs) disc(q.x, q.z, q.r + 5, (k, d) => { const g = gOf(k); if (g >= 0) GU[g] = lerp(GU[g], q.y, smooth(q.r + 5, q.r, d)); });
}
const gOf = (k) => { const i = (k % W1) - gx0, j = Math.floor(k / W1) - gz0; return i < 0 || j < 0 || i >= GW || j >= GW ? -1 : j * GW + i; };
const DIR16 = [[2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-2, -1], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [2, -1]], DLEN = DIR16.map(([a, b]) => hyp(a, b) * 2), SN = GN + 1, sg = new Float32Array(SN * SN * 16), sf = new Int32Array(sg.length), sl = new Float32Array(sg.length), sd1 = new Uint8Array(sg.length);
function trail(job, pass) { const pen = [70, 200, 600, 900][pass], tight = [0.45, 0.4, 0.33, 0.27][pass], [er, ek] = [[7, 0.86], [6, 0.8], [5.5, 0.7], [5.5, 0.55]][pass], top = 1.5 + pass * 0.45; // recherche (case de 2 m, cap) du lieu jusqu'au reseau existant ; virages larges, pente limitee ; puis profil et terrassement
  sg.fill(1e9); sd1.fill(0); const heap = [], cost = []; const push = (k, c) => { let i = heap.length; heap.push(k); cost.push(c); while (i) { const p = (i - 1) >> 1; if (cost[p] <= c) break; heap[i] = heap[p]; cost[i] = cost[p]; i = p; } heap[i] = k; cost[i] = c; };
  const pop = () => { const k = heap[0], lk = heap.pop(), lc = cost.pop(), m = heap.length; if (m) { let i = 0; for (;;) { let q = i * 2 + 1; if (q >= m) break; if (q + 1 < m && cost[q + 1] < cost[q]) q++; if (cost[q] >= lc) break; heap[i] = heap[q]; cost[i] = cost[q]; i = q; } heap[i] = lk; cost[i] = lc; } return k; };
  const ox = gx0 - HALF, oz = gz0 - HALF, si = Math.round((job.x - ox) / 2), sj = Math.round((job.z - oz) / 2), own = (x, z) => hyp(x - job.x, z - job.z), cell = (x, z) => idx(x + HALF, z + HALF);
  for (let t = 0; t < 16; t++) { if (job.a !== undefined) { const b = Math.atan2(DIR16[t][1], DIR16[t][0]) - job.a; if (Math.cos(b) < 0.72) continue; } const s = (sj * SN + si) * 16 + t; sg[s] = 0; sf[s] = -1; sl[s] = 0; push(s, 0); }
  let end = -1; while (heap.length) {
    const s = pop(); if (sd1[s]) continue; sd1[s] = 1; const t = s & 15, c0 = s >> 4, i = c0 % SN, j = (c0 / SN) | 0, x = i * 2 + ox, z = j * 2 + oz, kc = cell(x, z); if (ND[kc] < 9) { if (own(x, z) > job.r && Math.abs(NH[kc] - job.y) < tight * Math.max(0, sl[s] * 0.96 - job.r - 6 + ND[kc])) { if (ND[kc] < 4.2) { end = s; break; } } else if (own(x, z) > job.r + 5 || ND[kc] < 2.7) continue; }
    const g0 = GU[j * 2 * GW + i * 2]; for (let u = -2; u <= 2; u++) {
      const T = (t + u + 16) & 15, [a, b] = DIR16[T], I = i + a, J = j + b; if (I < 1 || J < 1 || I >= SN - 1 || J >= SN - 1) continue; const n = (J * SN + I) * 16 + T; if (sd1[n]) continue; const X = I * 2 + ox, Z = J * 2 + oz, mx = i + I + ox, mz = j + J + oz, kn = cell(X, Z), km = cell(mx, mz); const od = own(X, Z), om = own(mx, mz);
      if ((BLK[kn] && od > job.r + 4.6) || (BLK[km] && om > job.r + 4.6)) continue; if (od < job.r + er && od - own(x, z) < ek * DLEN[T]) continue;
      if (ND[kn] < 6 && od > job.r + 5 && ND[kn] > ND[kc] - 0.6 * DLEN[T] && ND[kc] < 90) continue; const g1 = GU[(j + J) * GW + i + I], g2 = GU[J * 2 * GW + I * 2], L = DLEN[T], gr = Math.max(Math.abs(g1 - g0), Math.abs(g2 - g1)) / (L / 2); if (gr > top || g2 < -1.6) continue; if (LAVA[kn] > 0.02 || LAVA[km] > 0.02 || LAVA[cell(X + 2, Z)] > 0.1 || LAVA[cell(X - 2, Z)] > 0.1 || LAVA[cell(X, Z + 2)] > 0.1 || LAVA[cell(X, Z - 2)] > 0.1) continue; if (od > job.r + 2 && (ROOF[kn] > Math.min(g2, H[kn]) - 0.3 || ROOF[km] > Math.min(g1, H[km]) - 0.3)) continue;
      const wet = Math.max(0, 0.5 - H[kn]), sh = Math.max(0, 7 - D[kn]); const c = sg[s] + L * (1 + (gr / 0.3) ** 2 * 0.9 + Math.max(0, gr - 0.4) * pen + wet * 3 + sh * 0.35 + Math.abs(g2 - H[kn]) * 0.55 + noise((X + 700) * 0.09, Z * 0.09) * 1.1) + (u ? (u * u === 1 ? 0.7 : 3.2) : 0); if (c < sg[n]) { sg[n] = c; sf[n] = s; sl[n] = sl[s] + L; push(n, c); }
    } }
  if (end < 0) { W.why = 'aucun trace'; return false; }
  let P = []; for (let s = end; s >= 0; s = sf[s]) { const c = s >> 4; P.push([(c % SN) * 2 + ox, ((c / SN) | 0) * 2 + oz]); } P.reverse(); P[0] = [job.x, job.z]; const ke = cell(...P.at(-1)); if (ND[ke] < 0.8 && P.length > 1) P.pop(); P.push([NX[ke], NZ[ke]]);
  for (let q = 0; q < 2; q++) { const o = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const [x, z] = P[i], [X, Z] = P[i + 1]; o.push([x * 0.75 + X * 0.25, z * 0.75 + Z * 0.25], [x * 0.25 + X * 0.75, z * 0.25 + Z * 0.75]); } o.push(P.at(-1)); P = o; }
  { const o = [P[0]]; let left = 1; for (let i = 1; i < P.length; i++) { let [x, z] = o.length && i === 1 ? P[0] : P[i - 1]; const [X, Z] = P[i], l = hyp(X - x, Z - z); let s = left; while (s <= l) { o.push([x + ((X - x) * s) / l, z + ((Z - z) * s) / l]); s += 1; } left = s - l; } o.push(P.at(-1)); P = o; } // un point par metre
  const n = P.length, G = 0.5, y = new Float32Array(n), len = new Float32Array(n); for (let i = 1; i < n; i++) len[i] = len[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); let a0 = 0; while (a0 < n - 1 && own(...P[a0 + 1]) <= job.r + 2.6) a0++; let b0 = n - 1; const nk = (p) => cell(Math.round(p[0]), Math.round(p[1])); while (b0 > a0 + 1 && ND[nk(P[b0 - 1])] < 2.7) b0--; const yEnd = NH[nk(P[b0])];
  if (Math.abs(job.y - yEnd) > G * (len[b0] - len[a0]) + 0.05) { W.why = 'trop court'; return false; } const LA = len[a0], LB = len[b0]; for (let i = 0; i < n; i++) { const [x, z] = P[i]; if (i <= a0) y[i] = job.y; else if (i >= b0) y[i] = ND[nk(P[i])] < 9 ? NH[nk(P[i])] : yEnd; else { y[i] = Math.max(heightAt(x, z), 0.55); } }
  for (let q = 0; q < 2; q++) { const v = y.slice(); for (let i = a0 + 1; i < b0; i++) { let s = 0; for (let t = -6; t <= 6; t++) s += v[clamp(i + t, a0, b0)]; y[i] = s / 13; } } // le vrai relief, etale le long du trace : a plat le sentier colle au sol
  for (let i = a0 + 1; i < b0; i++) { { y[i] = clamp(y[i], Math.max(job.y - G * (len[i] - LA), yEnd - G * (LB - len[i])), Math.min(job.y + G * (len[i] - LA), yEnd + G * (LB - len[i]))); } }
  for (let q = 0; q < 40; q++) { let v = y[a0]; for (let i = a0 + 1; i < b0; i++) { const w = (v + y[i] * 1.5 + y[i + 1]) / 3.5; v = y[i]; y[i] = w; } } // lisse, puis borne la pente exactement (moyenne des deux enveloppes)
  const lo = y.slice(), hi = y.slice(); for (let i = a0 + 1; i <= b0; i++) { const m = G * (len[i] - len[i - 1]); lo[i] = Math.min(lo[i], lo[i - 1] + m); hi[i] = Math.max(hi[i], hi[i - 1] - m); } for (let i = b0 - 1; i >= a0; i--) { const m = G * (len[i + 1] - len[i]); lo[i] = Math.min(lo[i], lo[i + 1] + m); hi[i] = Math.max(hi[i], hi[i + 1] - m); } for (let i = a0; i <= b0; i++) y[i] = (lo[i] + hi[i]) / 2;
  const near = new Map(); for (let i = 0; i < n; i++) disc(P[i][0], P[i][1], 4.8, (k, d) => { const v = near.get(k); if (!v || d < v[0]) near.set(k, [d, i]); });
  for (const [k, [, i]] of near) { // terrassement : hauteur projetee sur le troncon le plus proche
    if (NETY[k] > -999) continue; const x = (k % W1) - HALF, z = Math.floor(k / W1) - HALF; if (BLK[k] === 1 && own(x, z) > job.r + 1) continue; if (own(x, z) < job.r + 1.4) continue; const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, s = (x - P[i][0]) * tx + (z - P[i][1]) * tz, d = Math.abs((x - P[i][0]) * tz - (z - P[i][1]) * tx), dd = Math.max(d, i === 0 || i === n - 1 ? hyp(x - P[i][0], z - P[i][1]) : 0), yy = y[i] + clamp(s, -1, 1) * (y[Math.min(n - 1, i + 1)] - y[Math.max(0, i - 1)]) / 2;
    const dh = yy - H[k], half = 2.1 + 1.3 * smooth(job.r + 6, job.r + 2.5, own(x, z)); let h = H[k] + dh * (dd <= half ? 1 : bank(dd - half, dh)); if (h < H[k]) h = Math.min(H[k], Math.max(h, ROOF[k] - 0.5)); H[k] = h; TRAIL[k] = Math.max(TRAIL[k], smooth(1.95, 1.05, dd + (noise(x * 0.5, z * 0.5) - 0.3) * 0.5) * smooth(4, 8, D[k])); if (dd <= 1.9) near.get(k)[2] = h;
  }
  for (const [k, v] of near) if (v[2] !== undefined) NETY[k] = v[2]; { // raccord : on lisse le carrefour pour effacer toute marche entre les deux sentiers
    const [ex, ez] = P[n - 1], C = []; disc(ex, ez, 8, (k, d) => { if (NETY[k] > -999) C.push([k, BLK[k] || own((k % W1) - HALF, Math.floor(k / W1) - HALF) < job.r + 2.8 ? 0 : smooth(8, 6, d)]); }); for (let q = 0; q < 26; q++) for (const [k, w] of C) { let s = 0, m = 0; for (const d of DD) if (NETY[k + d] > -999) { s += NETY[k + d]; m++; } if (m) NETY[k] += (s / m - NETY[k]) * w * 0.9; } for (const [k] of C) H[k] = NETY[k]; }
  for (let i = a0; i < n; i++) { const k = nk(P[i]); if (own(...P[i]) > job.r + 6) joinNet(P[i][0], P[i][1], NETY[k] > -999 ? NETY[k] : y[i]); }
  if (job.P) { const p = P[Math.min(n - 1, a0 + 2)]; job.P.yaw = Math.atan2(-(p[0] - job.x), -(p[1] - job.z)); } return true;
}
function grassMask(i, j, o, list, oasis) {
  const x = i - HALF, z = j - HALF, k = idx(i, j), h = H[k], b = BIO[k]; let m = 0, wd = 0;
  if (h > 0.25) {
    const sl = i && j && i < N && j < N ? Math.hypot(H[k + 1] - H[k - 1], H[k + W1] - H[k - W1]) / 2 : 0, fl = smooth(0.85, 0.5, sl), p = fbm(x * 0.06 + 7 + o[5], z * 0.06 + 3, 3);
    if (b === 0) m = smooth(1.02, 1.5, h + (noise(x * 0.4, z * 0.4) - 0.5) * 0.5) * fl * smooth(W.hill.y - 1.5, W.hill.y - 5, h) * smooth(0.27, 0.36, p);
    else if (b === 1) m = smooth(1.3, 2, h) * fl * smooth(15, 10, h) * (1 - ROCKY[k]) * smooth(0.56, 0.66, p) * 0.6; else if (b === 2) m = smooth(0.9, 1.4, h) * fl * smooth(5, 3, h) * smooth(0.52, 0.62, p) * 0.65, m = Math.max(m, smooth(0.15, 0.4, h) * fl * smooth(oasis.r + 11, oasis.r + 5, hyp(x - oasis.x, z - oasis.z) + p * 6));
    else if (b === 3) m = smooth(0.22, 0.42, h + (noise(x * 0.4, z * 0.4) - 0.5) * 0.3) * fl * smooth(0.25, 0.36, p); else m = smooth(1.2, 1.8, h) * fl * smooth(13, 9, h) * (1 - ICE[k]) * smooth(0.52, 0.62, p) * 0.6;
    m *= 1 - TRAIL[k]; for (const c of list) for (const e of doorsOf(c)) { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < 9) { const s = dx * e.dx + dz * e.dz, l = Math.abs(dx * e.dz - dz * e.dx); if (s < 3.2) m *= smooth(2.2, 4.2, Math.max(l, -s - 3)); } } m *= 1 - smooth(0, 0.2, LAVA[k]);
  } else if (h < -0.9) wd = smooth(0.54, 0.62, fbm(x * 0.05 + o[6], z * 0.05 + 9, 3)) * smooth(-0.9, -1.5, h) * smooth(-9.5, -6.5, h) * (1 - ROCKY[k]) * (b === 1 ? 0.3 : 1);
  BASE[k] = MASK[k] = m; WEED[k] = wd;
}
/** Regenere tout le monde. Reessaie en interne jusqu'a un monde valide. */
export function generateWorld(seed = 1) {
  seed = seed >>> 0; let list = []; W.fails = []; for (let t = 0; t < (W.maxT || 80); t++) { const e = attempt(seed, t); list = e ? [e] : caveIssues(); W.tries = t + 1; if (!list.length || W.debug) break; W.fails.push(list.join(' ; ')); }
  W.seed = seed; W.issues = list; W.version = (W.version || 0) + 1; uploadField(); return W;
}
const FQ = new Int32Array(LEN), DD = [1, -1, W1, -W1], D8 = [1, W1 + 1, W1, W1 - 1, -1, -W1 - 1, -W1, -W1 + 1];
const steep = (k, m) => hyp(H[k + 1] - H[k - 1], H[k + W1] - H[k - W1]) / 2 > m;
/** Cases atteignables a pied depuis (x,z), huit directions : aucune montee ou la pente du pas depasse SLOPE_MAX ; strict : ni la pente du terrain sous le marcheur. skip(k) interdit des cases. */
export function reachable(x, z, strict = true, skip = null, prev = null, lim = SLOPE_MAX) {
  const seen = new Uint8Array(LEN), k0 = cellOf(x, z); let a = 0, b = 0; FQ[b++] = k0; seen[k0] = 1;
  while (a < b) { const k = FQ[a++], i = k % W1, j = (k / W1) | 0; if (i < 2 || j < 2 || i > N - 2 || j > N - 2) continue; const h = H[k]; for (let t = 0; t < 8; t++) { const n = k + D8[t]; if (seen[n]) continue; const g = H[n]; if (g < -0.4 || LAVA[n] > 0.4) continue; const up = g - h, L = t & 1 ? 1.4142 : 1; if (up > lim * L || (up > 0.04 && strict && (steep(k, lim) || steep(n, lim))) || (skip && skip(n))) continue; seen[n] = 1; if (prev) prev[n] = k; FQ[b++] = n; } } return seen;
}
function flood(k0, ok) { let a = 0, b = 0; const seen = new Uint8Array(LEN); FQ[b++] = k0; seen[k0] = 1; while (a < b) { const k = FQ[a++], i = k % W1; for (let t = 0; t < 4; t++) { const n = k + DD[t]; if (n < 0 || n >= LEN || seen[n] || Math.abs((n % W1) - i) > 1 || !ok(n, k)) continue; seen[n] = 1; FQ[b++] = n; } } return seen; }
/** Efface les marches restees dans les sentiers (raccords, abords des portes) : les cases voisines du reseau finissent a moins de 0.6 m l'une de l'autre. */
function relax() {
  const L = []; for (let k = 0; k < LEN; k++) if (NETY[k] > -999) L.push(k); const own = (k) => BLK[k] === 1 ? 0.12 : 0.5;
  for (let q = 0; q < 60; q++) { let n = 0; for (const k of L) for (const d of [1, W1]) { const m = k + d; if (!(NETY[m] > -999)) continue; const e = H[m] - H[k]; if (Math.abs(e) < 0.6) continue; n++; const x = (Math.abs(e) - 0.5) * Math.sign(e), a = own(k), b = own(m), t = a + b; H[k] = Math.max(H[k] + (x * a) / t, Math.min(H[k], ROOF[k] - 0.5)); H[m] = Math.max(H[m] - (x * b) / t, Math.min(H[m], ROOF[m] - 0.5)); } if (!n) break; }
  for (const k of L) NETY[k] = H[k];
}
/** Sans les sentiers, aucune hauteur ne doit etre accessible : un rocher ferme chaque rampe involontaire (butte de grotte contre une falaise...). */
const NEAR = new Uint8Array(LEN), PREV = new Int32Array(LEN);
function block() {
  NEAR.fill(0); for (let k = 0; k < LEN; k++) if (NETY[k] > -999) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) NEAR[k + j * W1 + i] = 1;
  for (const id of IDS) { const [lx, lz] = W.landings[id]; for (const [kind, , site] of PLACES[id]) if (site === 'summit' || site === 'high') { const p = W.places.find((q) => q.id === id + '_' + kind); if (!p) continue;
    for (let t = 0; ; t++) {
      const v = reachable(lx, lz, true, (k) => NEAR[k] && hyp((k % W1) - HALF - lx, Math.floor(k / W1) - HALF - lz) > 6, PREV); let hit = -1; disc(p.x, p.z, p.r, (k) => { if (v[k]) hit = k; }); if (hit < 0) break; if (t > 14) return 'hauteur accessible hors sentier : ' + p.id;
      let best = -1, bs = -1, k0 = cellOf(lx, lz); for (let k = hit; k !== k0; k = PREV[k]) { if (H[k] < 1.5 || H[k] > p.y - 0.4 || BLK[k] || H[k] < p.y * 0.3) continue; let near = false; disc((k % W1) - HALF, Math.floor(k / W1) - HALF, 4.5, (q) => { if (NETY[q] > -999 || BLK[q] === 1) near = true; }); if (near) continue; const g = hyp(H[k + 2] - H[k - 2], H[k + 2 * W1] - H[k - 2 * W1]) + noise(k * 0.37, 3) * 0.2; if (g > bs) { bs = g; best = k; } }
      if (best < 0) return 'hauteur accessible hors sentier : ' + p.id; const x = (best % W1) - HALF, z = Math.floor(best / W1) - HALF, top = Math.min(H[best] + 3.4, p.y + 1.6); disc(x, z, 4.6, (k, d) => { const e = d + (noise(k % W1 * 0.6, Math.floor(k / W1) * 0.6) - 0.5) * 1.3; H[k] = Math.max(H[k], lerp(H[k], top + noise(k % W1 * 0.8, 7) * 0.7, smooth(3.7, 2.2, e))); });
    } } } return null;
}
/** Problemes du monde courant (liste vide = valide). */
export const issues = () => surface(caves).concat(caveIssues());
// ---- voies d'escalade
export const CLIMB_MAX = 14; // montee la plus longue entre deux replats
/** Meilleure voie en ligne droite du pied (case de pied) jusqu'au point (x,z), cap de sortie a : [{x,y,z}] du bas vers le haut, plus longue montee sans replat. */
function voie(x, z, a0, spread, foot) {
  let best = null; for (let q = 0; q <= 14; q++) { const a = a0 + (q & 1 ? 1 : -1) * Math.ceil(q / 2) * (spread / 7), ca = Math.cos(a), sa = Math.sin(a), P = []; let end = -1; for (let i = 0; i < 160; i++) { const X = x + ca * i * 0.5, Z = z + sa * i * 0.5; P.push([X, heightAt(X, Z), Z]); if (i > 8 && foot[cellOf(X, Z)] && slopeAt(X, Z) < 0.7) { end = i; break; } } if (end < 0) continue; P.reverse();
    let y0 = P[0][1], max = 0, flat = 0, low = P[0][1], dip = 0; for (let i = 1; i < P.length; i++) { const h = P[i][1]; if (Math.abs(h - P[i - 1][1]) < 0.42 && slopeAt(P[i][0], P[i][2]) < 0.9) flat += 0.5; else flat = 0; if (flat >= 1.5) { y0 = h; } max = Math.max(max, h - y0); low = Math.max(low, h); dip = Math.max(dip, low - h); }
    if (dip > 1.6) continue; if (!best || max < best.max - 0.3) best = { max, points: P }; }
  return best;
}
/** Chaque grotte du flanc : hors d'atteinte a pied, mais une paroi de glace y mene ; meme question pour le sommet. Remplit W.climbs et W.mont.path. */
function voies(list, s) {
  const out = [], v = reachable(...W.landings.frost, true, null, null, SLOPE_MAX * 1.1); W.climbs = [];
  for (const c of list) { if (c.island !== 'frost') continue; const e = c.entrance, x = e.x - e.dx * 3.5, z = e.z - e.dz * 3.5; let foot = false; disc(x, z, 2.5, (k) => { if (v[k]) foot = true; }); if (foot) { out.push('grotte du flanc joignable a pied : ' + c.id); continue; } const b = voie(x, z, Math.atan2(-e.dz, -e.dx), 0.7, s); if (!b) out.push('pas de voie d escalade : ' + c.id); else if (b.max > CLIMB_MAX) out.push(`voie sans replat : ${c.id} (${b.max.toFixed(0)})`); else W.climbs.push({ cave: c.id, y: e.y, max: b.max, points: b.points.filter((_, i) => i % 2 === 0 || i === b.points.length - 1) }); }
  const M = W.mont; if (v[cellOf(M.x, M.z)]) out.push('sommet joignable a pied'); const c2 = list.filter((c) => c.island === 'frost')[1], b = voie(M.x, M.z, c2 ? Math.atan2(c2.entrance.z - M.z, c2.entrance.x - M.x) : 0, 3.1, s); if (!b || b.max > CLIMB_MAX + 1.5) out.push(`sommet sans voie (${b ? b.max.toFixed(0) : '-'})`); else { M.path = b.points; M.max = b.max; }
  return out;
}
/** Glace claire sur les parois des voies : couloirs de 5 m, avec un peu de debordement irregulier. */
function paintWalls() { for (const P of [...W.climbs.map((c) => c.points), W.mont.path]) for (const [x, , z] of P) disc(x, z, 4.2, (k, d) => { const X = k % W1, Z = Math.floor(k / W1), e = d + (noise(X * 0.35, Z * 0.35) - 0.5) * 2.6; if (e > 3.4 || LAVA[k]) return; if (steep(k, 0.95)) ICE[k] = 1; }); }
/** Problemes de surface : iles, eau, lieux et portes accessibles, hauteurs sans raccourci. */
function surface(list) {
  const out = [], land = new Uint8Array(LEN);
  const at = (x, z) => cellOf(x, z);
  for (let k = 0; k < LEN; k++) land[k] = H[k] > 0 ? 1 : 0;
  for (let i = 0; i <= N; i++) for (const k of [idx(i, 5), idx(i, N - 5), idx(5, i), idx(N - 5, i)]) if (land[k]) { out.push('terre au bord du monde'); i = N; break; }
  for (let a = 0; a < 5; a++) { const I = W.islands[a]; const k0 = at(...W.landings[I.id]); if (H[k0] < -0.9) { out.push('centre noye : ' + I.id); continue; } const s = flood(k0, (n) => H[n] > -6); for (let b = 0; b < 5; b++) if (b !== a && s[at(...W.landings[W.islands[b].id])]) out.push(`eau trop peu profonde entre ${I.id} et ${W.islands[b].id}`); }
  const [sx, sz] = W.start, sh = heightAt(sx, sz); if (sh < 0.3 || sh > 1.6 || slopeAt(sx, sz) > 0.25) out.push('depart mauvais'); if (heightAt(...W.wreck) < -0.1) out.push('epave noyee');
  const [rx, rz] = W.ruins; for (let a = 0; a < 6.28; a += 0.4) if (Math.abs(heightAt(rx + Math.cos(a) * 5.5, rz + Math.sin(a) * 5.5) - heightAt(rx, rz)) > 0.4) { out.push('ruines trop pentues'); break; }
  const s = new Uint8Array(LEN); for (const id of IDS) { const v = reachable(...W.landings[id], true, null, null, SLOPE_MAX * 0.86); for (let k = 0; k < LEN; k++) if (v[k]) s[k] = 1; }
  if (W.places.length !== 30) out.push('lieux manquants'); for (const p of W.places) { if (!s[at(p.x, p.z)]) out.push('lieu inaccessible : ' + p.id); for (let a = 0; a < 6.28; a += 0.4) if (Math.abs(heightAt(p.x + Math.cos(a) * p.r, p.z + Math.sin(a) * p.r) - p.y) > 0.35) { out.push('replat bossele : ' + p.id); break; } }
  out.push(...voies(list, s)); for (const c of list) { if (c.island === 'frost') continue; const e = c.entrance; if (!s[at(e.x - e.dx * 4, e.z - e.dz * 4)]) out.push('entree inaccessible : ' + c.id); }
  return out;
}
/** Second avis : walkCave refuse les marches de 0.4 m, le joueur en monte de 0.62 (physics.js). Meme parcours, marche de 0.52. */
function walkSteep(c) {
  const e = c.entrance, S = 0.45, x0 = e.x - e.dx * 4, z0 = e.z - e.dz * 4, exits = doorsOf(c).slice(1), seen = new Set(), got = new Set(), out = new Set(), key = (i, j, y) => (Math.round(y / 1.5) + 40) * 4e6 + (i + 1000) * 2000 + j + 1000, Q = [[0, 0, heightAt(x0, z0)]]; seen.add(key(0, 0, Q[0][2]));
  for (let n = 0; n < Q.length && n < 60000; n++) { const [i, j, y] = Q[n]; for (let t = 0; t < 4; t++) {
    const I = i + (t === 0) - (t === 1), J = j + (t === 2) - (t === 3), x = x0 + I * S, z = z0 + J * S, h = heightAt(x, z); if (hyp(x - e.x, z - e.z) > 9 && y >= h - 1 && !exits.some((d) => hyp(d.x - x, d.z - z) < 6)) continue; const g = CV.groundY(x, y, z), k = key(I, J, g); if (seen.has(k) || Math.abs(g - y) > 0.52) continue;
    if (g < h - 0.3 && (caveSDF(x, g + 0.95, z) > -0.3 || caveSDF(x, g + 1.75, z) > -0.12)) continue; let hit = false; for (const s of CV.solidsNear(x, z)) if (g < s.y + s.h && g + 1.7 > s.y && hyp(s.x - x, s.z - z) < s.r + 0.33) { hit = true; break; } if (hit) continue; seen.add(k); Q.push([I, J, g]);
    for (const r of c.rooms) if (hyp(x - r.x, z - r.z) < Math.max(1, r.r * 0.6) && Math.abs(g - r.y) < 1.4) got.add(r); for (const d of exits) if ((x - d.x) * d.dx + (z - d.z) * d.dz < -2 && hyp(x - d.x, z - d.z) < 6) out.add(d);
  } } return { ok: got.has(c.deep), rooms: got.size, exits: out.size };
}
/** Problemes des grottes, une fois maillees. */
function caveIssues() {
  const out = [];
  for (const c of caves) {
    const e = c.entrance, fx = e.x - e.dx * 4, fz = e.z - e.dz * 4;
    let hole = 0; for (let q = 0.1; q < 1.8; q += 0.1) if (isHole(e.x + e.dx * q, e.z + e.dz * q)) hole++; if (hole < 3 || isHole(fx, fz)) out.push('porte bouchee : ' + c.id); let w = walkCave(c); if (!w.ok || w.rooms < c.rooms.length || (c.exits && w.exits < c.exits.length)) w = walkSteep(c); if (!w.ok) out.push('salle profonde hors d atteinte : ' + c.id); else if (w.rooms < c.rooms.length) out.push(`salles hors d atteinte : ${c.id} ${w.rooms}/${c.rooms.length}`); if (c.exits && w.exits < c.exits.length) out.push('sortie hors d atteinte : ' + c.id);
    const { pos } = c.mesh; let wet = 0, bare = 0; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (doorsOf(c).some((e) => (x - e.x) * e.dx + (z - e.z) * e.dz < 2.6 && Math.hypot(x - e.x, z - e.z) < 7)) continue; const h = heightAt(x, z); if (h < 0.32 || sample(D, x, z) < 1.5) wet++; if (y > h - 0.5) bare++; } if (wet) out.push(`sous la mer : ${c.id} (${wet})`); if (bare) out.push(`perce le relief : ${c.id} (${bare})`);
  }
  return out;
}
/** Genere le monde de cette graine puis liste ses problemes. */
export function verify(seed) { if (seed !== undefined) generateWorld(seed); return issues(); }

// ================================================================ textures de champ
export const U = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uField: { value: null }, uCave: { value: 0 }, uCaveSky: { value: 1 }, uMist: { value: 0 } };
const half = new Uint16Array(LEN * 4), field = new THREE.DataTexture(half, W1, W1, THREE.RGBAFormat, THREE.HalfFloatType), toHalf = THREE.DataUtils.toHalfFloat; field.magFilter = field.minFilter = THREE.LinearFilter; U.uField.value = field; CU.uField = U.uField;
function uploadField() { // r hauteur, g herbe (ou herbier sous l'eau), b trou de grotte, a biome / 8
  const bio = [0, 1, 2, 3, 4].map((b) => toHalf(b / 8)); for (let k = 0; k < LEN; k++) { half[k * 4] = toHalf(H[k]); const g = Math.max(MASK[k], WEED[k]); half[k * 4 + 1] = g > 0 ? toHalf(g) : 0; half[k * 4 + 2] = 0; half[k * 4 + 3] = bio[BIO[k]]; }
  for (const e of caves.flatMap(doorsOf)) { for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const x = Math.round(e.x) + i, z = Math.round(e.z) + j; if (isHole(x, z)) half[idx(x + HALF, z + HALF) * 4 + 2] = 15360; } } field.needsUpdate = true;
}
export function clearGrass(spots) { // [x, z, rayon]
  MASK.set(BASE); for (const [x, z, r] of spots) for (let j = Math.ceil(z - r + HALF); j <= z + r + HALF; j++) for (let i = Math.ceil(x - r + HALF); i <= x + r + HALF; i++) if (i >= 0 && j >= 0 && i <= N && j <= N) MASK[idx(i, j)] = 0;
  for (let k = 0; k < LEN; k++) { const g = MASK[k] || WEED[k]; half[k * 4 + 1] = g > 0 ? toHalf(g) : 0; } field.needsUpdate = true;
}

// ================================================================ GLSL
const GLSL = /* glsl */`
  vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  vec2 fuv(vec2 p){ return (p + ${HALF}.5) / ${WORLD + 1}.; }
  int biome(vec4 f){ return int(floor(f.a*8. + .5)); }
  uniform float uMist;
  float mist(vec3 p, float t){ return uMist * smoothstep(5., 42., distance(cameraPosition, p)) * (1. - smoothstep(.4, 3.4, p.y)) * (.45 + .6*vn(p.xz*.07 + vec2(t*.09, t*.04))); }
  float gust(vec2 p, float t){ return smoothstep(.52,.85, vn(p*vec2(.10,.05) + vec2(-t*.55, t*.12))); }
  vec3 grassBase(vec2 p, int b){ float n = vn(p*.09); if (b == 3) return mix(L(vec3(.16,.33,.14)), L(vec3(.30,.38,.12)), n); if (b == 1) return mix(L(vec3(.20,.15,.15)), L(vec3(.34,.20,.14)), n); if (b == 2) return mix(L(vec3(.62,.44,.20)), L(vec3(.70,.54,.24)), n); if (b == 4) return mix(L(vec3(.45,.62,.70)), L(vec3(.58,.74,.78)), n); return mix(L(vec3(.22,.66,.13)), L(vec3(.38,.76,.12)), n); }
  vec3 grassTip(vec2 p, int b){ float n = vn(p*.09); if (b == 3) return mix(L(vec3(.42,.60,.22)), L(vec3(.66,.66,.26)), n); if (b == 1) return mix(L(vec3(.62,.30,.16)), L(vec3(.44,.36,.34)), n); if (b == 2) return mix(L(vec3(.95,.80,.42)), L(vec3(.88,.70,.32)), n); if (b == 4) return mix(L(vec3(.86,.95,1.)), L(vec3(.95,1.,1.)), n); return mix(L(vec3(.50,.93,.20)), L(vec3(.72,.98,.25)), n); }
`;
const GROUND = /* glsl */`
  { vec3 nW = normalize(vWn); float up = nW.y; vec2 q = vWp.xz; float dist = distance(cameraPosition, vWp), far = smoothstep(10., 70., dist);
    vec2 qs = up < .62 ? (abs(nW.x) > abs(nW.z) ? vWp.zy : vWp.xy) + 300. : q;
    float px = mix(h21(floor(qs*9.)), .5, far*.75), pm = mix(h21(floor(qs*3.)), .5, smoothstep(90.,220.,dist)*.8), big = vn(q*.25);
    vec4 f = texture2D(uField, fuv(q)); int b = biome(f); if (vWp.y < -4.5) b = 0; float wet = smoothstep(.42, .1, vWp.y + pm*.12), deep = smoothstep(-.3, -3., vWp.y);
    float strata = vn(vec2(vWp.y*1.7 + big*2., q.x*.12 + q.y*.12)), steep = smoothstep(.86, .70, up + (pm-.5)*.08);
    float trail = step(.45, vM.y + (px-.5)*.45); vec3 sand, dirt, rock, c; float rockK = steep; bool lawn = true;
    vec3 deepSand = mix(L(vec3(.80,.78,.55)), L(vec3(.70,.74,.58)), smoothstep(-4.,-11.,vWp.y)) * (.90 + .16*step(.5, px) + big*.10);
    if (b == 0) {
      sand = mix(L(vec3(.90,.76,.50)), L(vec3(1.,.92,.68)), step(.45, px)*.5 + big*.5); sand = mix(sand, L(vec3(.72,.58,.38)), wet);
      dirt = mix(L(vec3(.55,.40,.22)), L(vec3(.68,.52,.30)), step(.5,px)*.6 + big*.4); rock = mix(L(vec3(.27,.30,.37)), L(vec3(.60,.63,.68)), floor((strata*.6+px*.4)*4.)/3.);
      rockK = max(rockK, smoothstep(uTop - 5., uTop - 1.5, vWp.y + big*3.)); c = mix(sand, dirt, smoothstep(1.0,1.5, vWp.y + pm*.3)); c = mix(c, rock, step(.5, rockK));
      vec3 way = mix(L(vec3(.62,.47,.28)), L(vec3(.80,.65,.42)), step(.42,px)*.55 + big*.4); way = mix(way, L(vec3(.50,.48,.45)), step(.90, pm)*.8); c = mix(c, way, trail);
    } else if (b == 1) {
      lawn = false; sand = mix(L(vec3(.17,.16,.20)), L(vec3(.31,.29,.34)), step(.45, px)*.5 + big*.5); sand = mix(sand, L(vec3(.10,.10,.14)), wet);
      dirt = mix(L(vec3(.24,.20,.22)), L(vec3(.39,.32,.33)), step(.5,px)*.5 + big*.6); dirt = mix(dirt, L(vec3(.50,.27,.20)), smoothstep(.55,.8, vn(q*.13 + 40.))*.6);
      rock = mix(L(vec3(.12,.10,.14)), L(vec3(.37,.32,.36)), floor((strata*.5 + px*.5)*4.)/3.); rock = mix(rock, L(vec3(.44,.21,.15)), step(.62, vn(vec2(vWp.y*.9, q.x*.05)))*.45);
      c = mix(sand, dirt, smoothstep(.8,1.4, vWp.y + pm*.3)); c = mix(c, rock, step(.5, steep));
      float cr = vn(q*1.15 + vec2(sin(uTime*.05)*2., uTime*.10)), cr2 = vn(q*3.1 - uTime*.12), hot = vM.x, plate = smoothstep(.40,.56, cr*.7 + cr2*.3);
      float crust = step(.5, vM.z + (pm-.5)*.5) * step(0., vWp.y); c = mix(c, mix(L(vec3(.07,.06,.09)), L(vec3(.19,.16,.20)), step(.5, px*.6 + cr*.5)), crust); c = mix(c, vec3(.75,.12,.01), crust*step(.80, vn(q*.8 + 9.))*step(.62, px)*.8);
      c = mix(c, mix(L(vec3(.44,.36,.35)), L(vec3(.62,.52,.48)), step(.42,px)*.6 + big*.4), trail);
      c = mix(c, L(vec3(.07,.05,.07)), smoothstep(.02,.4,hot)); float la = step(.5, hot + (px-.5)*.25);
      vec3 lv = mix(vec3(1.,.62,.10), vec3(.95,.16,.02), smoothstep(.30,.50, cr*.7 + cr2*.3)); lava = lv * la * (1. - plate*.94) * 1.5 + vec3(.9,.18,.03)*smoothstep(.0,.5,hot)*(1.-la)*.35;
    } else if (b == 2) {
      lawn = false; sand = mix(L(vec3(.88,.55,.30)), L(vec3(1.,.73,.45)), step(.45, px)*.45 + big*.55); sand = mix(sand, L(vec3(.64,.36,.21)), wet);
      float rip = sin((q.x*.8 + q.y*.45 + vn(q*.18)*7.)*2.6); dirt = mix(L(vec3(.83,.45,.24)), L(vec3(.97,.64,.37)), step(.0, rip + (px-.5)*1.4)*.4*(1.-far*.6) + big*.45);
      float y = vWp.y*1.15 + vn(q*.09)*1.4; float k = h21(vec2(floor(y), 3.)); rock = mix(L(vec3(.66,.23,.14)), L(vec3(.90,.47,.25)), k); rock = mix(rock, L(vec3(.98,.76,.52)), step(.80, k)); rock *= .80 + .3*step(.45, px) + .12*step(.75, fract(y));
      c = mix(sand, dirt, smoothstep(.7,1.5, vWp.y + pm*.4)); c = mix(c, rock, step(.42, steep)); c = mix(c, mix(L(vec3(.97,.78,.55)), L(vec3(1.,.90,.70)), step(.42,px)*.6 + big*.4), trail);
    } else if (b == 3) {
      sand = mix(L(vec3(.44,.39,.26)), L(vec3(.60,.54,.36)), step(.45, px)*.4 + big*.6); dirt = mix(L(vec3(.27,.22,.15)), L(vec3(.42,.35,.21)), step(.5,px)*.5 + big*.5);
      rock = mix(L(vec3(.26,.31,.25)), L(vec3(.50,.55,.42)), floor((strata*.6+px*.4)*4.)/3.); rock = mix(rock, L(vec3(.34,.48,.18)), step(.55, vn(qs*.7))*.7);
      c = mix(sand, dirt, smoothstep(.15,.6, vWp.y + pm*.3)); c = mix(c, L(vec3(.20,.19,.12)), smoothstep(.12,-.35, vWp.y)*.85); c = mix(c, rock, step(.5, steep)); c = mix(c, mix(L(vec3(.50,.41,.27)), L(vec3(.68,.58,.40)), step(.42,px)*.6 + big*.4), trail);
    } else {
      lawn = false; sand = mix(L(vec3(.60,.68,.76)), L(vec3(.78,.85,.91)), step(.45, px)*.5 + big*.5); sand = mix(sand, L(vec3(.42,.50,.60)), wet);
      dirt = mix(L(vec3(.80,.89,.98)), vec3(1.), step(.4,px)*.35 + smoothstep(.2,.8,big)*.55); dirt = mix(dirt, L(vec3(.66,.82,.96)), smoothstep(.55,.75, vn(q*.11 + 70.))*.55);
      rock = mix(L(vec3(.24,.31,.43)), L(vec3(.55,.66,.79)), floor((vn(vec2(qs.x*.35 + qs.y*.2, qs.y*1.1))*.65 + px*.35)*4.)/3.); rock = mix(rock, L(vec3(.88,.95,1.)), step(.60, vn(vec2(qs.x*.22, qs.y*.7) + 11.) + (pm-.5)*.25)*.9);
      if (vM.x > .3 && up < .74) { // paroi des voies : cascade de glace claire, cannelures verticales, prises (trous de piolet sombres, bord blanc)
        float fl = vn(vec2(qs.x*1.7, qs.y*.16)), k = floor((fl*.7 + px*.3)*4.)/3.; vec3 wall = mix(L(vec3(.50,.87,1.)), L(vec3(.95,1.,1.)), k); vec2 g = vec2(qs.x/.95, qs.y/.8), id = floor(g), w = fract(g) - .5; w.x += (h21(id) - .5)*.5; w.y += (h21(id + 7.) - .5)*.4;
        float dent = step(.38, h21(id + 3.)) * (1.-far); vec2 aw = abs(floor(w*9.)/9.); wall = mix(wall, vec3(1.), dent*step(aw.x, .24)*step(aw.y, .20)); wall = mix(wall, L(vec3(.10,.38,.62)), dent*step(aw.x, .13)*step(aw.y, .10)); rock = mix(rock, wall, step(.5, vM.x + (px-.5)*.35)); }
      c = mix(sand, dirt, smoothstep(.55,1.1, vWp.y + pm*.4)); c = mix(c, rock, step(.55, steep));
      float cra = abs(vn(q*.55) - .5) + abs(vn(q*1.7 + 30.) - .5)*.3; vec3 icy = mix(L(vec3(.36,.68,.88)), L(vec3(.62,.88,.97)), step(.45, px)*.25 + big*.75); icy = mix(icy, vec3(.92,.98,1.), step(cra, .035)); c = mix(c, icy, step(.5, vM.x + (px-.5)*.3) * step(.74, up));
      c = mix(c, mix(L(vec3(.50,.52,.58)), L(vec3(.70,.72,.76)), step(.42,px)*.6 + big*.4), trail);
      c += vec3(.35) * step(.985, h21(floor(q*9.) + floor(cameraPosition.xz*.7))) * (1.-far) * step(.8, up);
    }
    vec3 bed = mix(deepSand, mix(L(vec3(.24,.30,.34)), L(vec3(.55,.58,.52)), floor((strata*.5 + px*.5)*4.)/3.), step(.45, max(vM.z, steep) + (pm-.5)*.3));
    bed = mix(bed, L(vec3(.62,.40,.44)), step(.86, pm)*step(.5, vM.z)*step(-7., vWp.y)*.7); bed = mix(bed, mix(L(vec3(.13,.34,.20)), L(vec3(.30,.50,.22)), step(.5,px)), step(.42, vM.w + (pm-.5)*.5)*.85);
    if (b != 3 || vWp.y < -.9) c = mix(c, bed, max(deep, step(.45, vM.z)*step(vWp.y, -.45)));
    if (lawn) { float g = step(.32, f.g + (px-.5)*.35) * step(0., vWp.y); vec3 gc = mix(grassBase(q,b), grassTip(q,b), .28 + .42*far + (px-.5)*.45 + gust(q,uTime)*.18*far); c = mix(c, gc, g); }
    diffuseColor.rgb = c; }`;

// ================================================================ scene
const CH = 64, NC = N / CH, PV = CH + 1;
function chunkIndex(step) { // grille + jupe qui cache les raccords entre niveaux de detail
  const a = [], v = (i, j) => j * PV + i, sk = PV * PV; for (let j = 0; j < CH; j += step) for (let i = 0; i < CH; i += step) { const A = v(i, j), Bq = v(i, j + step), C = v(i + step, j + step), Dq = v(i + step, j); a.push(A, Bq, Dq, Bq, C, Dq); }
  for (let i = 0; i < CH; i += step) { const e = [[v(i, 0), v(i + step, 0), 0], [v(i + step, CH), v(i, CH), 1], [v(0, i + step), v(0, i), 2], [v(CH, i), v(CH, i + step), 3]]; for (const [p, q, s] of e) { const o = sk + s * PV, rev = s === 1 || s === 2, P = o + (rev ? i + step : i), Q = o + (rev ? i : i + step); a.push(p, q, P, q, Q, P); } }
  return new THREE.BufferAttribute(new Uint16Array(a), 1);
}
export function buildWorld(scene, T) {
  if (W.seed === null) generateWorld(1);
  // ---- terrain en morceaux
  const uTop = { value: 22 }, head = 'varying vec3 vWp; varying vec3 vWn; varying vec4 vM;\n', HOLE = '\n if (door(vWp) < -.16) discard;', tm = new THREE.MeshLambertMaterial({ shadowSide: THREE.DoubleSide });
  tm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, CU, { uTop }); s.vertexShader = head + 'attribute vec4 aM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position; vWn = normal; vM = aM;');
    s.fragmentShader = head + 'uniform float uTime, uTop; vec3 lava = vec3(0.);\n' + CAVE_GLSL + GLSL + WATER_GLSL + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + HOLE).replace('#include <color_fragment>', GROUND)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += lava;').replace('#include <opaque_fragment>', 'if (vWp.y < 0.) outgoingLight = waterFloor(outgoingLight, vWp, uTime);\n#include <opaque_fragment>').replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mist(vWp, uTime));');
  };
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); dm.onBeforeCompile = (s) => { Object.assign(s.uniforms, CU); s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position;'); s.fragmentShader = 'varying vec3 vWp;\n' + CAVE_GLSL + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + HOLE); };
  const terrain = new THREE.Group(), chunks = [], lods = [1, 2, 4, 8].map(chunkIndex); terrain.matrixAutoUpdate = false; scene.add(terrain);
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) { const g = new THREE.BufferGeometry(), n = PV * PV + 4 * PV; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); g.setIndex(lods[0]); g.boundingSphere = new THREE.Sphere(); const m = new THREE.Mesh(g, tm); m.customDepthMaterial = dm; m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; terrain.add(m); chunks.push({ m, g, ci, cj, x: ci * CH - HALF + CH / 2, z: cj * CH - HALF + CH / 2, lod: 0, sea: false, door: false }); }
  const fillChunk = (c) => {
    const P = c.g.attributes.position.array, Q = c.g.attributes.normal.array, A = c.g.attributes.aM.array; let lo = 1e9, hi = -1e9, o = 0; const put = (i, j, dy) => { const I = c.ci * CH + i, J = c.cj * CH + j, k = idx(I, J), h = H[k]; P[o * 3] = I - HALF; P[o * 3 + 1] = h - dy; P[o * 3 + 2] = J - HALF; const nx = H[I ? k - 1 : k] - H[I < N ? k + 1 : k], nz = H[J ? k - W1 : k] - H[J < N ? k + W1 : k], l = 127 / Math.sqrt(nx * nx + nz * nz + 4); Q[o * 4] = nx * l; Q[o * 4 + 1] = 2 * l; Q[o * 4 + 2] = nz * l; A[o * 4] = (LAVA[k] || ICE[k]) * 255; A[o * 4 + 1] = TRAIL[k] * 255; A[o * 4 + 2] = ROCKY[k] * 255; A[o * 4 + 3] = WEED[k] * 255; o++; if (h < lo) lo = h; if (h > hi) hi = h; };
    for (let j = 0; j < PV; j++) for (let i = 0; i < PV; i++) put(i, j, 0); for (let i = 0; i < PV; i++) put(i, 0, 2.5); for (let i = 0; i < PV; i++) put(i, CH, 2.5); for (let i = 0; i < PV; i++) put(0, i, 2.5); for (let i = 0; i < PV; i++) put(CH, i, 2.5);
    for (const k of ['position', 'normal', 'aM']) c.g.attributes[k].needsUpdate = true; lo -= 2.5; c.g.boundingSphere.center.set(c.x, (lo + hi) / 2, c.z); c.g.boundingSphere.radius = Math.hypot(CH / 1.414, (hi - lo) / 2) + 0.5; c.sea = hi < -0.4; c.abyss = hi < -5; c.m.castShadow = !c.sea; c.door = caves.some((g) => doorsOf(g).some((e) => Math.abs(e.x - c.x) < CH / 2 + 6 && Math.abs(e.z - c.z) < CH / 2 + 6));
  };
  { const v = [], q = (x0, z0, x1, z1) => v.push(x0, -14, z0, x0, -14, z1, x1, -14, z0, x0, -14, z1, x1, -14, z1, x1, -14, z0), R = 900; q(-R, -R, R, -HALF); q(-R, HALF, R, R); q(-R, -HALF, -HALF, HALF); q(HALF, -HALF, R, HALF); const n0 = v.length; q(-HALF, -HALF, HALF, HALF); for (let i = n0 + 1; i < v.length; i += 3) v[i] = -15.3; const g = new THREE.BufferGeometry(), n = v.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); const m = new THREE.Mesh(g, tm); m.matrixAutoUpdate = false; terrain.add(m); } // fond marin au-dela du monde

  // ---- herbe : une seule grille qui suit la camera, hauteur lue dans la texture du terrain ; sous l'eau elle devient herbier
  const MAXB = 120000, SPAN = 58, g = new THREE.InstancedBufferGeometry(), r = rng(99);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, -.36, .55, 0, .36, .55, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(15).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const off = new Float32Array(MAXB * 4); for (let i = 0; i < off.length; i++) off[i] = r(); g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = 80000;
  const gm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 aOff; uniform float uTime; uniform vec2 uCenter; uniform sampler2D uField; varying float vT; varying vec2 vQ; varying float vR; varying float vG; varying float vY; flat varying int vB;\n' + GLSL + s.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      const float S = ${SPAN.toFixed(1)};
      vec2 q = uCenter + mod(aOff.xy*S - uCenter + S*.5, S) - S*.5;
      vec4 f = texture2D(uField, fuv(q)); float dc = distance(q, uCenter); int b = biome(f); bool sea = f.r < -.2;
      float hh = (.26 + .42*aOff.z*aOff.z + .16*vn(q*.3)) * smoothstep(.25,.7,f.g) * (1. - smoothstep(S*.36, S*.5, dc + aOff.w*4.));
      if (sea) hh *= step(aOff.w, .45) * (1.5 + aOff.z) * smoothstep(-.6, -1.8, f.r), hh = min(hh, -f.r*.7); else if (b == 3) hh *= 1. + 1.1*smoothstep(.75,.25,f.r)*step(.55,aOff.z); else if (b != 0) hh = hh * 1.5 * step(aOff.w, .22);
      float a = aOff.w * 6.283 * (sea ? 2.2 : 1.); vec2 dir = vec2(cos(a), sin(a));
      float w = (.075 + .05*aOff.z + dc*.0035) * step(.03, hh);
      float gs = sea ? 0. : gust(q, uTime), y = position.y;
      vec2 bend = vec2(.16 + .55*gs + .1*sin(uTime*2.3 + q.x*.7 + aOff.z*5.), .1*sin(uTime*1.7 + q.y*.8)) + dir.yx*.25;
      if (sea) bend = vec2(sin(uTime*.9 + q.x*.5 + q.y*.3), cos(uTime*.7 + q.y*.6))*.38 + dir.yx*.2;
      vec2 away = q - uCenter; float push = smoothstep(.95, .1, dc) * (sea ? 0. : 1.); bend += normalize(away + 1e-4) * push * 1.4;
      vec3 transformed = vec3(q.x, f.r - .03, q.y);
      transformed.xz += dir * position.x * w + bend * y*y * hh;
      transformed.y += y * hh * (1. - .45*push);
      vT = y; vQ = q; vR = aOff.z; vG = gs; vB = sea ? 9 : b; vY = transformed.y;`);
    s.fragmentShader = 'varying float vT; varying vec2 vQ; varying float vR; varying float vG; varying float vY; flat varying int vB; uniform float uTime;\n' + GLSL + WATER_GLSL + s.fragmentShader
      .replace('#include <color_fragment>', 'float gk = clamp(vT*.95 + (vR-.5)*.35 + vG*.22*vT, 0., 1.15); diffuseColor.rgb = vB == 9 ? mix(L(vec3(.10,.27,.16)), L(vec3(.44,.62,.24)), gk) : mix(grassBase(vQ,vB), grassTip(vQ,vB), gk);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <opaque_fragment>', 'if (vB == 9) outgoingLight = waterFloor(outgoingLight, vec3(vQ.x, vY, vQ.y), uTime);\n#include <opaque_fragment>').replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mist(vec3(vQ.x, vY, vQ.y), uTime));');
  };
  const grass = new THREE.Mesh(g, gm); grass.frustumCulled = false; grass.receiveShadow = true; grass.layers.set(1); scene.add(grass);

  // ---- ciel
  const SU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uHaze: { value: 0 }, uTime: U.uTime };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: SU,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.); }',
    fragmentShader: GLSL + `varying vec3 vD; uniform vec3 uTop,uHor,uSunC,uSun; uniform float uNight,uTime,uHaze;
      void main(){ vec3 d = normalize(vD); float h = clamp(d.y,0.,1.);
        vec3 c = mix(uHor, uTop, pow(h + .0001, .52 + uHaze*.6)); float s = max(dot(d, uSun), 0.);
        c += uSunC * (pow(s, 9.)*.09 + pow(s, 60.)*.25) * (1.-uNight); c = mix(c, uSunC*1.6, step(.9988, s)*(1.-uNight)*(1.-uHaze*.7));
        float m = max(dot(d, -uSun), 0.); c += vec3(.12,.18,.3)*pow(m,90.)*uNight;
        vec2 q = vec2(atan(d.z,d.x)*110., d.y*120.); float st = h21(floor(q)); c += vec3(step(.991, st)) * uNight * (1.-uHaze) * smoothstep(.04,.3,h) * (.45+.45*sin(uTime*2.+st*900.));
        c = mix(c, vec3(.85,.92,1.), step(.9991, m)*uNight);
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const clouds = [], cr = rng(5), tint = new THREE.Color(1, 1, 1), cmats = T.clouds.map((t) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, fog: false, depthWrite: false }));
  for (let i = 0; i < 17; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), cmats[i % 4]); const s = 90 + cr() * 150; m.scale.set(s, s, 1); m.userData = { a: (i / 17) * 6.283 + cr() * 0.3, y: 46 + cr() * 120 + s * 0.12, d: 560 }; m.renderOrder = -9; m.frustumCulled = false; scene.add(m); clouds.push(m); }

  // ---- panache du volcan, lueur du cratere, pics de glace
  const plume = [], pm = T.clouds.slice(0, 2).map((t) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, color: 0x4a4048 })), pTint = new THREE.Color(); for (let i = 0; i < 13; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.62), pm[i % 2]); m.userData.k = i / 13; m.userData.s = i % 3 ? 1 : -1; scene.add(m); plume.push(m); }
  const crater = new THREE.PointLight(0xff5a1c, 0, 34, 1.4); scene.add(crater);
  const iceM = new THREE.MeshLambertMaterial({ map: T.rock, color: 0xa9def8, emissive: 0x16405e, flatShading: true }); let ice = null; const iceG = (() => { const c = new THREE.ConeGeometry(0.3, 1, 5, 2), p = c.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.1) p.setXYZ(i, p.getX(i) * 1.45, -0.18, p.getZ(i) * 1.45); c.translate(0, 0.42, 0); return c; })(), O = new THREE.Object3D(); O.rotation.order = 'YXZ';

  // ---- particules d'ambiance : neige, cendres, lucioles
  const PN = 700, pg = new THREE.BufferGeometry(), pp = new Float32Array(PN * 3); for (let i = 0; i < pp.length; i++) pp[i] = r(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const PU = { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector3() }, uL: { value: new THREE.Color(1, 1, 1) } };
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: PU, vertexShader: `uniform float uTime; uniform vec3 uC, uK; varying vec4 vC; void main(){ vec3 r = position; float id = fract(r.x*37.7 + r.z*11.3), t = uTime; const float S = 26.; vec3 p; vec4 c = vec4(0.); float sz = 2.;
      if (uK.x >= uK.y && uK.x >= uK.z) { p = r*S + vec3(t*1.1 + sin(t*.8+r.y*20.)*.5, -t*(1.5+id*.8), t*.5); c = vec4(1.,1.,1., step(id, uK.x)); sz = id > .7 ? 3. : 2.; }
      else if (uK.y >= uK.z) { p = r*S + vec3(t*.7 + sin(t+r.y*30.)*.4, t*(id < .35 ? 1. : -.5), sin(t*.7+r.x*20.)*.6); c = id < .35 ? vec4(1.,.45,.12, 1.) : vec4(.20,.18,.20, 1.); c.a = step(fract(id*7.), uK.y*.6); }
      else { p = r*S + vec3(sin(t*.5+r.y*30.)*1.4, sin(t*.7+r.x*30.)*.5, cos(t*.4+r.z*30.)*1.4); c = vec4(.75,1.,.35, step(id, uK.z*.8)*step(0., sin(t*1.7+id*90.))); sz = 2.; }
      vec3 q = uC + mod(p - uC + S*.5, S) - S*.5; if (c.a < .5) q.y = -900.; vC = c; vec4 v = viewMatrix*vec4(q, 1.); gl_Position = projectionMatrix*v; gl_PointSize = max(1., sz*7./max(1.5,-v.z)); }`,
    fragmentShader: 'uniform vec3 uL; varying vec4 vC; void main(){ if (vC.a < .5) discard; gl_FragColor = vec4(vC.g > .9 && vC.r < .9 || vC.r > .9 && vC.b < .5 ? vC.rgb : vC.rgb*uL, 1.);\n#include <colorspace_fragment>\n}' })); dust.frustumCulled = false; dust.layers.set(1); scene.add(dust);

  // ---- lumieres
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -46; sc.right = sc.top = 46; sc.near = 1; sc.far = 220; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi); scene.fog = new THREE.Fog(0xffffff, 70, 560);
  const cv = buildCaves(scene, T, U);

  const C = (h) => new THREE.Color(h), K = {
    day: { top: C(0x0f4acb), hor: C(0x8fd8ff), sun: C(0xfff1d0), amb: C(0xbfe0ff), gnd: C(0x9fb86a), i: 3.1, a: 1.75, w: C(0xffffff), cl: C(0xffffff) },
    dusk: { top: C(0x33479e), hor: C(0xffa766), sun: C(0xff9a55), amb: C(0xd6a0b8), gnd: C(0x8a6a58), i: 2.1, a: 1.35, w: C(0xe0a890), cl: C(0xffc0a0) },
    night: { top: C(0x070f33), hor: C(0x1d3d70), sun: C(0x86a8ff), amb: C(0x4a68b8), gnd: C(0x24324f), i: 0.9, a: 1.1, w: C(0x2c4678), cl: C(0x33466f) } };
  // brume par ile : couleur d'horizon, force de la teinte, debut et fin de brume, soleil, voile du ciel, rebond du sol
  const AIR = { main: null, volcano: { h: C(0xb98a7c), t: C(0x5a4a66), k: 0.62, n: 24, f: 300, s: 0.8, z: 0.55, g: C(0x5a4a4a) }, desert: { h: C(0xffd9a0), t: C(0x3a78c8), k: 0.55, n: 45, f: 420, s: 1.08, z: 0.15, g: C(0xd08a56) }, swamp: { h: C(0x9fb8a0), t: C(0x6f94a0), k: 0.8, n: 6, f: 165, s: 0.62, z: 0.85, g: C(0x5f6a44) }, frost: { h: C(0xdcefff), t: C(0x6fa6dc), k: 0.62, n: 28, f: 320, s: 0.9, z: 0.4, g: C(0xc2dcf0) } };
  const air = { main: 0, volcano: 0, desert: 0, swamp: 0, frost: 0 }, mixK = (a, b, t, k, o) => o.copy(a[k]).lerp(b[k], t), sd = new THREE.Vector3(), snap = new THREE.Vector3(), tmp = new THREE.Color(), lum = new THREE.Color();
  const env = { night: 0, cave: 0, sun, hemi, grass, terrain, sky, clouds, caves: cv, sunDir: sd, lightDir: new THREE.Vector3(0, 1, 0), fogColor: scene.fog.color, waterTint: new THREE.Color(1, 1, 1), air, biome: 'main', chunks };
  env.rebuild = () => {
    for (const c of chunks) fillChunk(c); uTop.value = W.hill.y; cv.rebuild(); const v = W.lava[0]; crater.position.set(v.x, W.craterY + 3, v.z); if (ice) { scene.remove(ice); ice.dispose(); }
    ice = new THREE.InstancedMesh(iceG, iceM, W.ice.length); W.ice.forEach((q, i) => { O.position.set(q.x, q.y - 0.1, q.z); O.rotation.set(q.t, q.a, 0); O.scale.set(q.h * 0.9, q.h, q.h * 0.9); O.updateMatrix(); ice.setMatrixAt(i, O.matrix); }); ice.castShadow = ice.receiveShadow = true; ice.computeBoundingSphere(); scene.add(ice); env.snap = true;
  };
  env.update = (dt, time, cam, focus) => { // time : 0..1, 0.25 = lever, 0.75 = coucher
    U.uTime.value += dt; U.uCenter.value.set(focus.x, focus.z); const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (const c of chunks) { const d = Math.max(Math.abs(c.x - cx), Math.abs(c.z - cz)) - CH / 2, vis = !c.abyss || d < 130; if (c.m.visible !== vis) c.m.visible = vis; if (!vis) continue; const l = c.sea ? (d < 40 ? 0 : d < 90 ? 1 : d < 170 ? 2 : 3) : d < 40 || (c.door && d < 70) ? 0 : d < 200 ? 1 : 2; if (l !== c.lod) { c.lod = l; c.g.setIndex(lods[l]); } }
    // biome et grotte au point de vue
    const s0 = shore(focus.x, focus.z), bi = nearIsland(focus.x, focus.z), k = env.snap ? 1 : 1 - Math.exp(-dt * 0.9); for (const id in air) air[id] = lerp(air[id], id === bi ? smooth(-42, 2, s0) : 0, k); env.biome = bi;
    const dark = caveDark(focus.x, focus.y + 1.2, focus.z); env.cave = env.snap ? dark : damp(env.cave, dark, 4, dt); env.snap = false; U.uCave.value = env.cave; U.uCaveSky.value = 1 - env.cave;
    const ang = (time - 0.25) * Math.PI * 2; sd.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.42).normalize();
    const e = sd.y; let A, Bk, t; if (e > 0.12) { A = K.dusk; Bk = K.day; t = smooth(0.12, 0.42, e); } else { A = K.night; Bk = K.dusk; t = smooth(-0.2, 0.1, e); }
    env.night = 1 - smooth(-0.16, 0.06, e); SU.uNight.value = env.night; SU.uSun.value.copy(sd); mixK(A, Bk, t, 'top', SU.uTop.value); mixK(A, Bk, t, 'hor', SU.uHor.value); mixK(A, Bk, t, 'sun', SU.uSunC.value);
    mixK(A, Bk, t, 'sun', sun.color); mixK(A, Bk, t, 'amb', hemi.color); mixK(A, Bk, t, 'gnd', hemi.groundColor); hemi.intensity = lerp(A.a, Bk.a, t); mixK(A, Bk, t, 'w', lum);
    const moon = e < -0.03; sun.intensity = lerp(A.i, Bk.i, t) * smooth(0.0, 0.1, Math.abs(e + 0.03)); let near = 70, fr = 560, haze = 0; const day = 1 - env.night;
    for (const id in AIR) { const q = AIR[id], w = air[id]; if (!q || w < 0.003) continue; tmp.copy(q.h).multiply(lum); SU.uHor.value.lerp(tmp, w * q.k); tmp.copy(q.t).multiply(lum); SU.uTop.value.lerp(tmp, w * q.k * (0.35 + 0.5 * day)); tmp.copy(q.g).multiply(lum); hemi.groundColor.lerp(tmp, w * 0.8); near = lerp(near, q.n, w); fr = lerp(fr, q.f, w); haze += w * q.z; sun.intensity *= lerp(1, q.s, w); }
    SU.uHaze.value = haze; U.uMist.value = air.swamp * 0.8; scene.fog.near = near; scene.fog.far = fr; scene.fog.color.copy(SU.uHor.value); env.waterTint.copy(lum);
    const deep = smooth(0.55, 1, env.cave); hemi.intensity *= 1 - deep * 0.93; sun.intensity *= 1 - smooth(0.7, 1, env.cave); // au fond, plus rien ne vient du ciel
    snap.set(Math.round(focus.x / 2) * 2, Math.round(focus.y / 2) * 2, Math.round(focus.z / 2) * 2); sun.target.position.copy(snap); sun.position.copy(sd).multiplyScalar(moon ? -110 : 110); if (sun.position.y < 22) sun.position.y = 22; env.lightDir.copy(sun.position).normalize(); sun.position.add(snap);
    mixK(A, Bk, t, 'cl', tint); tint.lerp(scene.fog.color, haze * 0.55); for (const m of cmats) m.color.copy(tint); for (const m of clouds) { const u = m.userData; u.a += dt * 0.0016; m.position.set(cx + Math.cos(u.a) * u.d, u.y, cz + Math.sin(u.a) * u.d); m.rotation.y = -u.a - Math.PI / 2; }
    const v = W.lava[0], tt = U.uTime.value, ry = Math.atan2(cx - v.x, cz - v.z), dv = Math.hypot(cx - v.x, cz - v.z); pTint.setRGB(0.10, 0.08, 0.10).multiply(lum); for (const m of pm) m.color.copy(pTint).lerp(scene.fog.color, 0.12);
    for (const m of plume) { const q = (m.userData.k + tt * 0.011) % 1, s = 5 + q * 30; m.position.set(v.x + q * q * 34 + Math.sin(q * 9 + m.userData.k * 20) * 2.5, W.craterY + 2 + q * 62, v.z + q * q * 13); m.scale.set(s * m.userData.s * smooth(1, 0.8, q), s * smooth(1, 0.8, q), 1); m.rotation.y = ry; m.visible = m.scale.y > 0.2; } for (const m of pm) m.side = THREE.DoubleSide;
    crater.intensity = dv < 110 ? 90 * (0.9 + 0.1 * Math.sin(tt * 3.1)) * smooth(110, 85, dv) : 0;
    const out = 1 - smooth(0.05, 0.4, env.cave); PU.uC.value.set(cx, cy, cz); PU.uK.value.set(air.frost * out, air.volcano * out, air.swamp * out * env.night); PU.uL.value.copy(lum); dust.visible = Math.max(PU.uK.value.x, PU.uK.value.y, PU.uK.value.z) > 0.02; cv.update(cam);
  };
  env.rebuild(); return env;
}
export { caveSDF, isHole, THEMES };
