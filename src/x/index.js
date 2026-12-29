// Branche les modules de src/x sur le jeu. Chaque module peut definir les methodes listees dans CONTRAT4.md ; celles qui manquent sont ignorees.
import * as glace from './glace.js'; import * as desert from './desert.js'; import * as volcan from './volcan.js'; import * as tribu from './tribu.js'; import * as mer from './mer.js'; import * as meteo from './meteo.js';
const MODS = { meteo: [meteo, 'Meteo'], glace: [glace, 'Glace'], desert: [desert, 'Desert'], volcan: [volcan, 'Volcan'], tribu: [tribu, 'Tribu'], mer: [mer, 'Mer'] };
export const xModel = (id) => { for (const [m] of Object.values(MODS)) if (m.models?.[id]) return m.models[id](); return null; };
export const xPortrait = (id) => { for (const [m] of Object.values(MODS)) if (m.portraits?.[id]) return m.portraits[id](); return null; };
/** Zones sans plantes [x, z, r], calculees avant la vegetation a partir du monde seul. */
export const xSpots = (W, api) => Object.values(MODS).flatMap(([m]) => m.spots?.(W, api) || []);
const MULT = ['speed', 'jump', 'gravity', 'air', 'light', 'thirst', 'hunger', 'swim'];
export class Ext {
  constructor(C) { this.C = C; C.ext = this; this.m = {}; for (const [k, [m, n]] of Object.entries(MODS)) this.m[k] = new m[n](C); this.all = Object.values(this.m); this.mod = {}; this.mods(); }
  each(f, ...a) { for (const m of this.all) m[f]?.(...a); }
  first(f, ...a) { for (const m of this.all) { const r = m[f]?.(...a); if (r) return r; } return null; }
  flat(f, ...a) { const o = []; for (const m of this.all) { const r = m[f]?.(...a); if (r?.length) o.push(...r); } return o; }
  mods() { const o = this.mod; for (const k of MULT) o[k] = 1; for (const m of this.all) { const q = m.mods?.(); if (q) for (const k in q) o[k] = (o[k] ?? 1) * q[k]; } return o; }
  // cible la plus proche sur un rayon : cylindres verticaux { x, y, z, r, h }
  ray(o, d, max) { let e = null, t = max; for (const q of this.flat('targets')) { const s = hitCyl(o, d, q, t); if (s < t) { t = s; e = q; } } return e && { e, t }; }
  save() { const o = {}; for (const [k, m] of Object.entries(this.m)) { const v = m.save?.(); if (v !== undefined) o[k] = v; } return o; }
  load(s) { for (const [k, m] of Object.entries(this.m)) m.load?.(s?.[k]); }
}
function hitCyl(o, d, q, max) { const ox = o.x - q.x, oz = o.z - q.z, a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - q.r * q.r; let t0 = 0, t1 = max; if (a > 1e-9) { const D = b * b - a * c; if (D < 0) return Infinity; const s = Math.sqrt(D); t0 = Math.max(0, (-b - s) / a); t1 = Math.min(max, (-b + s) / a); } else if (c > 0) return Infinity;
  const y0 = q.y - o.y, y1 = q.y + q.h - o.y; if (Math.abs(d.y) > 1e-9) { const u = y0 / d.y, v = y1 / d.y; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } else if (y0 > 0 || y1 < 0) return Infinity; return t0 <= t1 ? t0 : Infinity; }
