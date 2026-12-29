// Ou se trouvent les grandes pieces des fonds : epaves, arches, fumeurs, sanctuaire, terriers, sources de bulles. Tout vient de la graine et du relief.
import { heightAt, shore, nearIsland } from '../world.js';
import { scapeAt } from '../relief_mer.js';
import { rng } from '../util.js';
import { EDGE } from '../size.js';
import { grand } from './mer_modeles.js';
export const ILE = { main: 0, volcano: 1, desert: 2, swamp: 3, frost: 4 };
export const scapeOf = (x, z, h = heightAt(x, z)) => scapeAt(x, z, h, shore(x, z), ILE[nearIsland(x, z)]);
const RAYON = { epave: 8, temple: 9, carcasse: 6, arche: 5.5, aiguille: 3.5, fumeur: 2.6, bloc: 3.4, racines: 3.6, terrier: 2, bulles: 1.4 };
let S = null;
export function sites(W) {
  if (S && S.seed === W.seed) return S.L; const r = rng((W.seed ^ 0x51ea) >>> 0), by = {}, L = [], M = W.islands[0], E = EDGE - 16;
  for (let z = -E; z <= E; z += 7) for (let x = -E; x <= E; x += 7) { const X = x + (r() - 0.5) * 5, Z = z + (r() - 0.5) * 5, d = shore(X, Z), k = r(); if (d > -24) continue; const h = heightAt(X, Z); if (h > -8) continue; let sl = 0; for (let i = 0; i < 6; i++) sl = Math.max(sl, Math.abs(heightAt(X + Math.cos(i * 1.047) * 5, Z + Math.sin(i * 1.047) * 5) - h)); (by[scapeOf(X, Z, h)] ??= []).push({ x: X, z: Z, h, d, sl, k }); }
  const put = (k, zones, n, gap, note) => { const C = zones.flatMap((q) => by[q] || []).map((c) => ({ c, s: note(c) })).filter((q) => q.s < 1e6).sort((a, b) => a.s - b.s); let i = 0; for (const { c } of C) { if (i >= n) break; if (L.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < (q.k === k ? gap : RAYON[q.k] + RAYON[k] + 1.5))) continue; let y = c.h; const R = RAYON[k] * 0.55; if (k !== 'bulles') for (let a = 0; a < 6; a++) y = Math.min(y, heightAt(c.x + Math.cos(a) * R, c.z + Math.sin(a) * R)); y = Math.max(y, c.h - 0.9); L.push({ k, v: 1 + (i % 2), x: c.x, y, z: c.z, rot: r() * 6.283, r: RAYON[k], sc: zones[0] }); i++; } return i; };
  const dm = (c) => Math.hypot(c.x - M.x, c.z - M.z);
  put('temple', ['fosse'], 1, 99, (c) => (c.h > -27 ? 1e7 : c.sl * 25 + dm(c) * 0.12 + c.h));
  put('epave', ['sable', 'roches', 'recif', 'laminaires'], 3, 95, (c) => c.sl * 22 + dm(c) * 0.1 + c.k * 14); put('epave', ['fosse'], 1, 60, (c) => c.sl * 25 + c.k * 20);
  put('carcasse', ['sable'], 5, 45, (c) => c.sl * 14 + c.k * 20); put('carcasse', ['fosse'], 2, 45, (c) => c.sl * 14 + c.k * 20);
  put('arche', ['roches'], 12, 15, (c) => c.sl * 6 + c.k * 20); put('aiguille', ['roches'], 12, 11, (c) => c.k * 20); put('aiguille', ['fosse'], 6, 20, (c) => c.k * 20);
  put('fumeur', ['fumeurs'], 12, 11, (c) => c.sl * 5 + c.k * 20); put('fumeur', ['fosse'], 6, 24, (c) => c.sl * 5 + c.k * 20); put('bloc', ['glace'], 13, 10, (c) => c.sl * 4 + c.k * 20); put('racines', ['vase'], 13, 9, (c) => c.sl * 4 + c.k * 20);
  put('terrier', ['recif', 'roches', 'sable', 'laminaires'], 14, 22, (c) => c.sl * 8 + c.k * 20);
  const near = (x, z) => (c) => { const d = Math.hypot(c.x - x, c.z - z); return d < 11 || d > 34 ? 1e7 : d + c.sl * 3; }; // de l'air naturel pres des grands lieux, puis partout
  for (const q of L.filter((q) => q.k === 'temple' || q.k === 'epave')) put('bulles', ['fosse', 'sable', 'roches', 'recif', 'laminaires', 'fumeurs', 'glace', 'vase'], 1, 0, near(q.x, q.z));
  put('bulles', ['fosse'], 6, 38, (c) => c.k * 20 + c.sl); for (const z of ['recif', 'laminaires', 'roches', 'sable', 'fumeurs', 'glace', 'vase']) put('bulles', [z], 3, 40, (c) => c.k * 20 + c.sl * 3);
  for (const q of L) if (q.k !== 'bulles') { const g = grand(q.k, q.k === 'temple' ? 1 : q.v); q.g = g; if (g.coffre) q.coffre = loc(q, ...g.coffre); }
  S = { seed: W.seed, L }; return L;
}
export const loc = (q, x, y, z) => { const c = Math.cos(q.rot), s = Math.sin(q.rot); return { x: q.x + c * x + s * z, y: q.y + y, z: q.z - s * x + c * z }; };
