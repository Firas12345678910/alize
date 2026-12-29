import * as THREE from 'three';
import { heightAt } from './world.js';
import { rockRay, floorAt, underground } from './physics.js';
import { caveMat } from './models_flora.js';
import { PIECES, G, RH, M } from './models.js';

const h = G / 2;
// b : boites locales [cx,cy,cz, demi-x,demi-y,demi-z]
export const DEFS = {
  foundation: { snap: 'found', b: [[0, -0.15, 0, h, 0.15, h]], hp: 14 }, stone_foundation: { snap: 'found', b: [[0, -1.5, 0, h, 1.5, h]], hp: 26 }, floor: { snap: 'floor', b: [[0, -0.1, 0, h, 0.1, h]], hp: 12 },
  wall: { snap: 'edge', b: [[0, h, 0, h, h, 0.1]], hp: 12 }, stone_wall: { snap: 'edge', b: [[0, h, 0, h, h, 0.14]], hp: 24 }, window: { snap: 'edge', b: [[0, 0.48, 0, h, 0.48, 0.1], [0, 2.25, 0, h, 0.25, 0.1], [-0.87, h, 0, 0.36, h, 0.1], [0.87, h, 0, 0.36, h, 0.1]], hp: 12 },
  doorway: { snap: 'edge', b: [[-0.9, h, 0, 0.35, h, 0.1], [0.9, h, 0, 0.35, h, 0.1], [0, 2.3, 0, 0.56, 0.2, 0.1]], door: [0, 1.02, 0, 0.55, 1.02, 0.08], hp: 14, use: 'Ouvrir ou fermer' },
  stairs: { snap: 'stairs', b: [], ramp: G, hp: 12 }, roof: { snap: 'roof', b: [], ramp: RH, hp: 10 },
  palisade: { snap: 'free', b: [[0, 0.95, 0, 1.17, 0.95, 0.16]], hp: 12 }, campfire: { snap: 'free', b: [[0, 0.12, 0, 0.45, 0.12, 0.45]], hp: 5, use: 'Cuisiner', station: 1, light: [1.0, 16, 9] }, workbench: { snap: 'free', b: [[0, 0.46, 0, 0.85, 0.46, 0.43]], hp: 10, use: 'Fabriquer', station: 1 }, furnace: { snap: 'free', b: [[0, 0.9, 0, 0.6, 0.9, 0.55]], hp: 20, use: 'Fondre', station: 1, light: [0.5, 9, 5] },
  chest: { snap: 'free', b: [[0, 0.36, 0, 0.5, 0.36, 0.32]], hp: 10, use: 'Ouvrir le coffre', store: 27 }, bag: { snap: 'free', b: [], pick: [0, 0.35, 0, 0.45, 0.4, 0.45], hp: 99, use: 'Récupérer tes affaires', store: 45 }, bed: { snap: 'free', b: [[0, 0.29, 0, 0.52, 0.29, 1.05]], hp: 8, use: 'Dormir' }, torch: { snap: 'free', b: [], pick: [0, 0.8, 0, 0.14, 0.85, 0.14], hp: 2, light: [1.6, 12, 6] },
  garden: { snap: 'free', b: [[0, 0.14, 0, 0.9, 0.14, 0.9]], hp: 8, use: 'Potager' }, collector: { snap: 'free', b: [[0, 0.4, 0, 0.45, 0.4, 0.45]], hp: 8, use: 'Boire' }, canoe: { snap: 'free', b: [[0, 0.2, 0, 0.5, 0.2, 2]], hp: 100 }, boat: { snap: 'free', b: [[0, 0.28, 0, 1.7, 0.28, 2.5]], hp: 30, use: 'Prendre la mer' },
};
const V = new THREE.Vector3(), O = new THREE.Object3D();
const cls = (t) => { const s = DEFS[t].snap; return s === 'found' || s === 'floor' ? 'cell' : s; };
const key = (c, x, y, z, r = 0) => `${c}:${Math.round(x * 4)},${Math.round(y * 2)},${Math.round(z * 4)}${c === 'edge' ? ',' + (r % 2) : ''}`;
const EDGES = [[0, h, 0], [0, -h, 0], [h, 0, 1], [-h, 0, 1]];

export class Builds {
  constructor(scene, flame) {
    this.scene = scene; this.static = []; flame.repeat.set(0.25, 1); this.flameMat = new THREE.SpriteMaterial({ map: flame, alphaTest: 0.5, fog: false }); this.list = []; this.keys = new Map(); this.boxes = []; this.ramps = []; this.nextId = 1; this.pools = {}; this.models = {};
    for (const [t, f] of Object.entries(PIECES)) this.models[t] = f();
    this.okMat = new THREE.MeshBasicMaterial({ color: 0xb6ff5a, transparent: true, opacity: 0.5, depthWrite: true }); this.noMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.5, depthWrite: true }); this.ghosts = {};
    this.lights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffa04a, 0, 14, 1.6); scene.add(l); return l; }); this.flames = [];
    this.onChange = () => {};
  }
  ang(p) { return DEFS[p.type].snap === 'free' ? p.rot : p.rot * Math.PI / 2; }
  boxesOf(p) { const D = DEFS[p.type], a = this.ang(p), c = Math.cos(a), s = Math.sin(a), out = []; const L = [...D.b]; if (D.door && !p.open) L.push(D.door); if (D.pick) L.push(D.pick); for (const b of L) { const x = p.x + b[0] * c + b[2] * s, z = p.z - b[0] * s + b[2] * c, hx = Math.abs(b[3] * c) + Math.abs(b[5] * s), hz = Math.abs(b[3] * s) + Math.abs(b[5] * c); out.push({ x0: x - hx, x1: x + hx, y0: p.y + b[1] - b[4], y1: p.y + b[1] + b[4], z0: z - hz, z1: z + hz, p, solid: b !== D.pick }); } return out; }
  local(p, x, z) { const a = this.ang(p), dx = x - p.x, dz = z - p.z, c = Math.cos(a), s = Math.sin(a); return [dx * c - dz * s, dx * s + dz * c]; }
  rampY(p, x, z) { const [lx, lz] = this.local(p, x, z); if (Math.abs(lx) > h || Math.abs(lz) > h) return -1e9; return p.y + ((h - lz) / G) * DEFS[p.type].ramp + (p.type === 'roof' ? 0.22 : 0); }
  add(p, quiet) { p.id = this.nextId++; p.hp ??= DEFS[p.type].hp; if (DEFS[p.type].store && !p.inv) p.inv = Array(DEFS[p.type].store).fill(null); this.list.push(p); if (!quiet) this.refresh(); return p; }
  remove(p) { this.list.splice(this.list.indexOf(p), 1); this.refresh(); }
  // pieces qui ne tiennent plus apres une destruction
  unsupported() {
    const L = this.list.filter((p) => DEFS[p.type].snap !== 'free'), K = new Map(), ok = new Set(); for (const p of L) K.set(key(cls(p.type), p.x, p.y, p.z, p.rot), p);
    const has = (c, x, y, z, r) => { const q = K.get(key(c, x, y, z, r)); return q && ok.has(q); }; let grow = true; for (const p of L) if (DEFS[p.type].snap === 'found') ok.add(p);
    while (grow) { grow = false; for (const p of L) { if (ok.has(p)) continue; const s = DEFS[p.type].snap; let y = false;
      if (s === 'edge') { const [ax, az] = p.rot % 2 ? [h, 0] : [0, h]; y = has('cell', p.x + ax, p.y, p.z + az) || has('cell', p.x - ax, p.y, p.z - az) || has('edge', p.x, p.y - G, p.z, p.rot); }
      else if (s === 'stairs') y = has('cell', p.x, p.y, p.z);
      else { for (const [ex, ez, r] of EDGES) y ||= has('edge', p.x + ex, p.y - G, p.z + ez, r) || has(cls(p.type), p.x + ex * 2, p.y, p.z + ez * 2); if (s === 'roof') y ||= has('cell', p.x, p.y, p.z); }
      if (y) { ok.add(p); grow = true; } } }
    return L.filter((p) => !ok.has(p));
  }
  refresh() {
    this.keys.clear(); this.boxes = [...this.static]; this.ramps = []; const by = {}, put = (t, x, y, z, a, sx = 1) => (by[t] ??= []).push([x, y, z, a, sx]);
    for (const p of this.list) { this.keys.set(key(cls(p.type), p.x, p.y, p.z, p.rot), p); this.boxes.push(...this.boxesOf(p)); if (DEFS[p.type].ramp) this.ramps.push(p); }
    for (const p of this.list) { const a = this.ang(p); put(p.type, p.x, p.y, p.z, a);
      if (p.type === 'doorway') { const c = Math.cos(a), s = Math.sin(a), ox = -0.51; put('doorleaf', p.x + ox * c, p.y, p.z - ox * s, a + (p.open ? 1.5 : 0)); }
      if (p.type === 'garden' && p.crop) put('crop', p.x, p.y, p.z, a, 0.35 + 0.65 * Math.min(1, p.crop));
      if (p.type === 'roof' && !this.keys.has(key('roof', p.x - G * Math.sin(a), p.y, p.z - G * Math.cos(a)))) put('roofback', p.x, p.y, p.z, a);
      if (p.type === 'roof') for (const sx of [-1, 1]) { const nx = p.x + sx * G * Math.cos(a), nz = p.z - sx * G * Math.sin(a), q = this.keys.get(key('roof', nx, p.y, nz)); if (!q || q.rot % 4 !== p.rot % 4) put('gable', p.x + sx * (h - 0.03) * Math.cos(a), p.y, p.z - sx * (h - 0.03) * Math.sin(a), a); } }
    for (const [t, m] of Object.entries(this.models)) { const L = by[t] || []; let pool = this.pools[t]; if (!pool && !L.length) continue;
      if (!pool || pool.cap < L.length) { if (pool) for (const im of pool.ms) { this.scene.remove(im); im.dispose(); } const cap = Math.max(16, L.length * 2); pool = this.pools[t] = { cap, ms: m.bake().map(({ mat, geo }) => { const im = new THREE.InstancedMesh(geo, caveMat(mat), cap); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); return im; }) }; }
      L.forEach(([x, y, z, a, s], i) => { O.position.set(x, y, z); O.rotation.set(0, a, 0); O.scale.set(1, s, 1); O.updateMatrix(); for (const im of pool.ms) im.setMatrixAt(i, O.matrix); }); for (const im of pool.ms) { im.count = L.length; im.instanceMatrix.needsUpdate = true; } }
    for (const f of this.flames) this.scene.remove(f.m); this.flames = this.list.filter((p) => DEFS[p.type].light && p.type !== 'furnace').map((p) => { const big = p.type === 'campfire', m = new THREE.Sprite(this.flameMat); m.center.set(0.5, 0); m.scale.set(big ? 0.75 : 0.32, big ? 1.1 : 0.45, 1); m.position.set(p.x, p.y + (big ? 0.12 : 1.55), p.z); this.scene.add(m); return { m, p }; });
    this.onChange();
  }
  update(dt, t, focus) {
    this.flameMat.map.offset.x = Math.floor((t * 9) % 4) / 4; const L = this.list.filter((p) => DEFS[p.type].light).sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z));
    this.lights.forEach((l, i) => { const p = L[i]; if (!p) { l.intensity = 0; return; } const [y, dist, I] = DEFS[p.type].light; l.position.set(p.x, p.y + y, p.z); l.distance = dist; l.intensity = I * 2.2 * (0.9 + 0.1 * Math.sin(t * 13 + i * 2) + 0.06 * Math.sin(t * 29)); });
  }
  ray(o, d, max) { let best = null, bt = max; for (const b of this.boxes) { const t = rayBox(o, d, b); if (t !== null && t < bt) { bt = t; best = b.p; } } for (const p of this.ramps) for (let t = 0.3; t < bt; t += 0.12) { const y = o.y + d.y * t, r = this.rampY(p, o.x + d.x * t, o.z + d.z * t); if (r > -1e8 && Math.abs(y - r) < 0.17) { bt = t; best = p; break; } } return best && { p: best, t: bt }; }
  // ---- ou poser la piece ?
  aim(type, o, d, rot, res, body) {
    const D = DEFS[type]; let c = null, ok = true, why = '';
    const T = rockRay(o, d, 6.5), under = underground(body);
    if (type === 'canoe') { // toujours a flot, droit devant, a bonne distance du corps
      const l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l, x = o.x + fx * 3.3, z = o.z + fz * 3.3, g = heightAt(x, z); c = { type, x, y: Math.max(g, 0), z, rot: Math.atan2(-fx, -fz) + rot * Math.PI / 4 };
      if (under || Math.min(g, heightAt(x + fx * 1.5, z + fz * 1.5)) > 0 || g > 0.25) { ok = false; why = 'Pose-la sur l’eau'; }
      for (const e of res.near(x, z, 3)) if (res.solid(e) && Math.hypot(e.x - x, e.z - z) < res.rad(e) + 1) { ok = false; why = 'Un obstacle gêne'; }
    } else if (D.snap === 'free') {
      const hit = this.ray(o, d, T), t = hit ? hit.t - 0.02 : T; if (t >= 6.4) return null; const x = o.x + d.x * t, z = o.z + d.z * t; let y = floorAt(x, o.y + d.y * t + 0.5, z); for (const b of this.boxes) if (b.solid && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 < o.y + d.y * t + 0.35 && b.y1 > y && ['found', 'floor'].includes(DEFS[b.p.type].snap)) y = b.y1;
      c = { type, x, y, z, rot: Math.round((Math.atan2(o.x - x, o.z - z) + rot * Math.PI / 4) / (Math.PI / 12)) * (Math.PI / 12) };
      if (type === 'canoe') { const g = heightAt(x, z); c.y = Math.max(g, 0); if (g > 0.35) { ok = false; why = 'Pose-la sur l’eau'; } } else if (type === 'boat') { const g = heightAt(x, z); c.y = Math.max(g, -0.15); if (g > 0.75 || g < -2.2) { ok = false; why = 'Pose-le au bord de l’eau'; } } else if (y < -0.05 && !under) { ok = false; why = 'Trop près de l’eau'; }
      for (const b of this.boxesOf(c)) for (const q of this.boxes) if (q.solid && b.x0 < q.x1 - 0.03 && b.x1 > q.x0 + 0.03 && b.z0 < q.z1 - 0.03 && b.z1 > q.z0 + 0.03 && b.y0 + 0.06 < q.y1 && b.y1 > q.y0) { ok = false; why = 'Pas assez de place'; }
      for (const e of res.near(x, z, 3)) if (res.solid(e) && Math.abs(e.y - y) < 2.5 && Math.hypot(e.x - x, e.z - z) < res.rad(e) + 0.5) { ok = false; why = 'Un obstacle gêne'; }
    } else if (D.snap === 'found') {
      const t = Math.min(T, 5), x = Math.round((o.x + d.x * t) / G) * G, z = Math.round((o.z + d.z * t) / G) * G; let hi = -99, lo = 99; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const y = heightAt(x + i * h, z + j * h); hi = Math.max(hi, y); lo = Math.min(lo, y); }
      let y = Math.max(hi, 0.25) + 0.22; for (const [ex, ez] of EDGES) { const n = this.list.find((p) => DEFS[p.type].snap === 'found' && Math.abs(p.x - x - ex * 2) < 0.1 && Math.abs(p.z - z - ez * 2) < 0.1); if (n && n.y > hi + 0.02 && n.y - lo < 3.3) { y = n.y; break; } }
      c = { type, x, y, z, rot: 0 }; if (under) { ok = false; why = 'Impossible sous terre'; } if (y - lo > 3.3) { ok = false; why = 'Terrain trop en pente'; } if (lo < -1.6) { ok = false; why = 'Eau trop profonde'; } if (this.list.some((p) => DEFS[p.type].snap === 'found' && Math.abs(p.x - x) < 0.1 && Math.abs(p.z - z) < 0.1)) { ok = false; why = 'Déjà occupé'; }
      if (this.list.some((p) => (p.place || p.shard) && Math.abs(p.x - x) < h + 0.9 && Math.abs(p.z - z) < h + 0.9 && Math.abs(p.y - y) < 4)) { ok = false; why = 'Un coffre gêne'; } for (const q of this.static) if (q.solid && q.x0 < x + h && q.x1 > x - h && q.z0 < z + h && q.z1 > z - h && q.y1 > y - 0.2 && q.y0 < y + 2.5) { ok = false; why = 'Un vestige gêne'; }
      for (const e of res.near(x, z, 3)) if (res.solid(e) && Math.abs(e.x - x) < h + res.rad(e) * 0.7 && Math.abs(e.z - z) < h + res.rad(e) * 0.7) { ok = false; why = 'Dégage d’abord : ' + res.name(e).toLowerCase(); }
    } else {
      const cand = [], push = (x, y, z, r) => { if (Math.hypot(x - o.x, z - o.z) < 7) cand.push([x, y, z, r]); }, near = this.list.filter((p) => Math.hypot(p.x - o.x, p.z - o.z) < 9);
      for (const p of near) { const s = DEFS[p.type].snap, cell = s === 'found' || s === 'floor';
        if (D.snap === 'edge') { if (cell) for (const [ex, ez, r] of EDGES) push(p.x + ex, p.y, p.z + ez, r); else if (s === 'edge') push(p.x, p.y + G, p.z, p.rot % 2); }
        else if (D.snap === 'stairs') { if (cell) push(p.x, p.y, p.z, rot % 4); }
        else { if (s === 'edge') { const [ax, az] = p.rot % 2 ? [h, 0] : [0, h]; push(p.x + ax, p.y + G, p.z + az, rot % 4); push(p.x - ax, p.y + G, p.z - az, rot % 4); } if (s === D.snap) for (const [ex, ez] of EDGES) push(p.x + ex * 2, p.y, p.z + ez * 2, rot % 4); if (D.snap === 'roof' && s === 'floor') push(p.x, p.y, p.z, rot % 4); } }
      let bs = 1.5; for (const [x, y, z, r] of cand) { if (this.keys.has(key(cls(type), x, y, z, r))) continue; const cy = D.snap === 'edge' ? y + h : D.snap === 'stairs' ? y + 0.8 : y; V.set(x - o.x, cy - o.y, z - o.z); const t = V.dot(d); if (t < 0.2) continue; const len = V.length(); const off = Math.sqrt(Math.max(0, len * len - t * t)), sc = off + len * 0.09; if (sc < bs + 0.6) { bs = sc - 0.6; c = { type, x, y, z, rot: r }; } }
      if (!c) return { none: D.snap === 'edge' ? 'Vise le bord d’un plancher' : D.snap === 'stairs' ? 'Vise un plancher' : 'Vise le haut d’un mur' };
    }
    if (ok && D.snap !== 'roof') for (const b of this.boxesOf(c)) if (b.solid && body.x + 0.28 > b.x0 && body.x - 0.28 < b.x1 && body.z + 0.28 > b.z0 && body.z - 0.28 < b.z1 && body.y + 1.7 > b.y0 && body.y + 0.55 < b.y1) { ok = false; why = 'Recule un peu'; }
    c.ok = ok; c.why = why; return c;
  }
  ghost(c) { if (this.g) this.g.visible = false; if (!c || c.none) return; const g = (this.ghosts[c.type] ??= (() => { const g = this.models[c.type].group(false); this.scene.add(g); return g; })()); this.g = g; g.visible = true; g.position.set(c.x, c.y, c.z); g.rotation.y = DEFS[c.type].snap === 'free' ? c.rot : c.rot * Math.PI / 2; g.scale.setScalar(1.004); for (const m of g.children) m.material = c.ok ? this.okMat : this.noMat; }
  spots() { return this.list.filter((p) => ['found'].includes(DEFS[p.type].snap) || ['campfire', 'workbench', 'furnace', 'bed', 'garden', 'collector', 'chest'].includes(p.type)).map((p) => [p.x, p.z, DEFS[p.type].snap === 'found' ? 1.55 : 0.9]); }
}
export function rayBox(o, d, b) { let t0 = 0, t1 = 1e9; for (const [k, a, c] of [['x', b.x0, b.x1], ['y', b.y0, b.y1], ['z', b.z0, b.z1]]) { const v = d[k]; if (Math.abs(v) < 1e-7) { if (o[k] < a || o[k] > c) return null; continue; } let p = (a - o[k]) / v, q = (c - o[k]) / v; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return null; } return t0; }
