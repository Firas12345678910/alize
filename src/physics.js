import { heightAt } from './world.js';
import { caveSDF, solidsNear } from './caves.js';
import { RES } from './flora.js';
import { SLOPE_MAX } from './size.js';
const STEP = 0.62;
export const obstacles = []; // cylindres fixes : epave, colonnes [{x, y, z, r, h}]
// > 0 : dans la roche ou la terre ; < 0 : a l'air libre
export const rock = (x, y, z) => { const h = heightAt(x, z) - y; return h <= 0 ? h : Math.min(h, caveSDF(x, y, z)); };
export const underground = (e, up = 1) => { const h = heightAt(e.x, e.z); return h > e.y + up + 0.4 && caveSDF(e.x, e.y + up, e.z) < 0.6; };
// descend depuis y0 jusqu'au sol, grottes comprises
export function floorAt(x, y0, z) {
  const h = heightAt(x, z); let y = y0; if (y >= h) { if (caveSDF(x, h - 0.12, z) >= 0) return h; y = h - 0.02; }
  for (let i = 0; i < 90; i++) { const d = rock(x, y, z); if (d >= 0) { let a = y, b = y + 0.4; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (rock(x, m, z) >= 0) a = m; else b = m; } return a; } y -= Math.max(0.12, Math.min(0.4, -d * 0.8)); }
  return y;
}
export function groundAt(b, x, z, y, r) { // sol le plus haut atteignable
  const top = y + STEP, h = heightAt(x, z); let g, on = null;
  if (h <= top) g = caveSDF(x, h - 0.12, z) >= 0 ? h : floorAt(x, h - 0.02, z);
  else { const c = caveSDF(x, top, z); g = c < 0 ? floorAt(x, top, z) : h > y + 1.4 && caveSDF(x, y + 1, z) < 1.5 ? (caveSDF(x, y + 0.9, z) < 0 ? floorAt(x, y + 0.9, z) : y) : h; }
  for (const k of b.boxes) if (k.solid && x + r * 0.7 > k.x0 && x - r * 0.7 < k.x1 && z + r * 0.7 > k.z0 && z - r * 0.7 < k.z1 && k.y1 <= y + STEP + 0.02 && k.y1 > g) { g = k.y1; on = k.p; }
  for (const p of b.ramps) { const q = b.rampY(p, x, z); if (q > g && q <= y + STEP + 0.15) { g = q; on = p; } } return [g, on];
}
const hitBox = (b, x, z, y, r, H) => { for (const k of b.boxes) if (k.solid && x + r > k.x0 && x - r < k.x1 && z + r > k.z0 && z - r < k.z1 && y + H > k.y0 && y + STEP < k.y1) return true; return false; };
const E = 0.15;
const GR = { s: 0, x: 0, z: 0 };
/** Pente du terrain en un point : s = metres par metre, (x, z) = direction de la montee. */
export function grade(x, z) { const gx = heightAt(x + 0.5, z) - heightAt(x - 0.5, z), gz = heightAt(x, z + 0.5) - heightAt(x, z - 0.5), s = Math.hypot(gx, gz); GR.s = s; GR.x = s ? gx / s : 0; GR.z = s ? gz / s : 0; return GR; }
export function moveBody(e, dx, dz, b, flora, r = 0.3, H = 1.7) {
  let bumped = false; const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); const sx = dx / n, sz = dz / n, lim = e.steep || SLOPE_MAX;
  for (let i = 0; i < n; i++) {
    dx = sx; dz = sz; // paroi trop raide : seul le mouvement le long de la courbe de niveau est garde, meme en sautant
    if (dx || dz) { const X = e.x + dx, Z = e.z + dz, h = heightAt(X, Z); if (h > e.y - 0.05 && heightAt(e.x, e.z) < e.y + 1) { const g = grade(X, Z), up = dx * g.x + dz * g.z; if (g.s > lim && up > 0 && caveSDF(X, e.y + 1, Z) > 0.4) { dx -= g.x * up; dz -= g.z * up; bumped = true; } } }
    const inB = hitBox(b, e.x, e.z, e.y, r, H); if (inB || !hitBox(b, e.x + dx, e.z, e.y, r, H)) e.x += dx; else bumped = true; if (inB || !hitBox(b, e.x, e.z + dz, e.y, r, H)) e.z += dz; else bumped = true;
    for (const f of flora.near(e.x, e.z, 7)) { const D = RES[f.t], R = f.t === 'sea' ? 4.2 * f.s : D?.solid ? D.r * f.s : 0; if (!R || e.y > f.y + (D?.ph ?? 8) * f.s || e.y + H < f.y - 0.6) continue; if (push(e, f.x, f.z, R + r)) bumped = true; }
    for (const o of obstacles) if (e.y < o.y + o.h && e.y + H > o.y && push(e, o.x, o.z, o.r + r)) bumped = true;
    for (const o of solidsNear(e.x, e.z)) if (e.y < o.y + o.h && e.y + H > o.y && push(e, o.x, o.z, o.r + r)) bumped = true;
    if (heightAt(e.x, e.z) > e.y + 0.7 && caveSDF(e.x, e.y + 1, e.z) < 4) for (const u of [0.62, H * 0.6, H - 0.12]) { // parois de grotte
      const y = e.y + u; if (heightAt(e.x, e.z) < y) continue; const pen = caveSDF(e.x, y, e.z) + r; if (pen <= 0) continue; const gx = caveSDF(e.x + E, y, e.z) - caveSDF(e.x - E, y, e.z), gz = caveSDF(e.x, y, e.z + E) - caveSDF(e.x, y, e.z - E), gy = caveSDF(e.x, y + E, e.z) - caveSDF(e.x, y - E, e.z), L = Math.hypot(gx, gy, gz) || 1; e.x -= (gx / L) * pen; e.z -= (gz / L) * pen; if (Math.hypot(gx, gz) > L * 0.5) bumped = true; }
  }
  return bumped;
}
function push(e, x, z, m) { const qx = e.x - x, qz = e.z - z, d = Math.hypot(qx, qz); if (d >= m || d < 1e-4) return false; e.x = x + (qx / d) * m; e.z = z + (qz / d) * m; return true; }
export function ceiling(b, e, r, H) { if (heightAt(e.x, e.z) > e.y + H && caveSDF(e.x, e.y + H + 0.05, e.z) >= 0) return true; for (const k of b.boxes) if (k.solid && e.x + r > k.x0 && e.x - r < k.x1 && e.z + r > k.z0 && e.z - r < k.z1 && k.y0 > e.y + H - 0.35 && k.y0 < e.y + H) return true; return false; }
// premiere roche rencontree par un rayon (renvoie max si rien)
export function rockRay(o, d, max) { let t = 0.05; while (t < max) { const k = rock(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); if (k >= 0) return t; t += Math.max(0.06, Math.min(0.8, -k * 0.55)); } return max; }
// penetration d'un point (objets au sol) : terrain, grottes, constructions
export const contactWith = (b) => (x, y, z, out) => {
  let pen = 0; const h = heightAt(x, z); if (h > y) { const c = caveSDF(x, y, z); if (c >= 0) { const gx = heightAt(x - 0.3, z) - heightAt(x + 0.3, z), gz = heightAt(x, z - 0.3) - heightAt(x, z + 0.3), L = Math.hypot(gx, 0.6, gz), t = ((h - y) * 0.6) / L; if (t <= c || c > 6) { pen = t; out.nx = gx / L; out.ny = 0.6 / L; out.nz = gz / L; } else { const ax = caveSDF(x + E, y, z) - caveSDF(x - E, y, z), ay = caveSDF(x, y + E, z) - caveSDF(x, y - E, z), az = caveSDF(x, y, z + E) - caveSDF(x, y, z - E), l = Math.hypot(ax, ay, az) || 1; pen = c; out.nx = -ax / l; out.ny = -ay / l; out.nz = -az / l; } } }
  for (const k of b.boxes) { if (!k.solid || x <= k.x0 || x >= k.x1 || y <= k.y0 || y >= k.y1 || z <= k.z0 || z >= k.z1) continue; const u = k.y1 - y, l = x - k.x0, r = k.x1 - x, f = z - k.z0, a = k.z1 - z, m = Math.min(u, l, r, f, a); if (m <= pen) continue; pen = m; out.nx = m === l ? -1 : m === r ? 1 : 0; out.ny = m === u ? 1 : 0; out.nz = m === f ? -1 : m === a ? 1 : 0; if (m === u) out.nx = out.nz = 0; }
  for (const p of b.ramps) { const q = b.rampY(p, x, z) - y; if (q > pen && q < 0.35) { pen = q; out.nx = 0; out.ny = 1; out.nz = 0; } }
  return pen;
};
