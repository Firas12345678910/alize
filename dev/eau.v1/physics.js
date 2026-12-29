import { heightAt } from './world.js';
import { RES } from './flora.js';
const STEP = 0.5;
export function groundAt(b, x, z, y, r) { // sol le plus haut atteignable
  let g = heightAt(x, z), on = null; for (const k of b.boxes) if (k.solid && x + r * 0.7 > k.x0 && x - r * 0.7 < k.x1 && z + r * 0.7 > k.z0 && z - r * 0.7 < k.z1 && k.y1 <= y + STEP + 0.02 && k.y1 > g) { g = k.y1; on = k.p; }
  for (const p of b.ramps) { const h = b.rampY(p, x, z); if (h > g && h <= y + STEP + 0.15) { g = h; on = p; } } return [g, on];
}
const hitBox = (b, x, z, y, r, H) => { for (const k of b.boxes) if (k.solid && x + r > k.x0 && x - r < k.x1 && z + r > k.z0 && z - r < k.z1 && y + H > k.y0 && y + STEP < k.y1) return true; return false; };
export function moveBody(e, dx, dz, b, flora, r = 0.3, H = 1.7) {
  let bumped = false; const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) { if (!hitBox(b, e.x + dx, e.z, e.y, r, H) || hitBox(b, e.x, e.z, e.y, r, H)) e.x += dx; else bumped = true; if (!hitBox(b, e.x, e.z + dz, e.y, r, H) || hitBox(b, e.x, e.z, e.y, r, H)) e.z += dz; else bumped = true;
    for (const f of flora.near(e.x, e.z, 7)) { const R = f.t === 'sea' ? 4.2 * f.s : RES[f.t]?.solid ? RES[f.t].r * f.s : 0; if (!R || e.y > f.y + (RES[f.t]?.ph ?? 8) * f.s) continue; const qx = e.x - f.x, qz = e.z - f.z, d = Math.hypot(qx, qz), m = R + r; if (d < m && d > 1e-4) { e.x = f.x + (qx / d) * m; e.z = f.z + (qz / d) * m; bumped = true; } } }
  return bumped;
}
export function ceiling(b, e, r, H) { for (const k of b.boxes) if (k.solid && e.x + r > k.x0 && e.x - r < k.x1 && e.z + r > k.z0 && e.z - r < k.z1 && k.y0 > e.y + H - 0.35 && k.y0 < e.y + H) return true; return false; }
