import * as THREE from 'three';
import { rng, clamp } from './util.js';
import { heightAt, grassAt, slopeAt, shore, HILL } from './world.js';
import { floraModels } from './models.js';

// hp, rayon de collision, zone visee (rayon, hauteur), gains, repousse en secondes
export const RES = {
  palm: { n: 'Palmier', hp: 10, r: 0.32, pr: 0.5, ph: 4, tool: 'axe', drop: { wood: 5, leaf: 3, coconut: 2 }, back: 900, solid: 1, fall: 1, fx: 0x9a6b42 },
  tree: { n: 'Arbre', hp: 13, r: 0.42, pr: 0.6, ph: 4, tool: 'axe', drop: { wood: 8, fiber: 1 }, back: 1000, solid: 1, fall: 1, fx: 0x9a6b42 },
  rock: { n: 'Rocher', hp: 10, r: 0.85, pr: 1.0, ph: 1.1, tool: 'pick', need: 'pick', drop: { stone: 6 }, back: 900, solid: 1, fx: 0x9aa3b2 },
  ore: { n: 'Minerai de fer', hp: 14, r: 0.85, pr: 1.0, ph: 1.1, tool: 'pick', need: 'pick', drop: { iron_ore: 4, stone: 2 }, back: 800, solid: 1, fx: 0xe0803c },
  berry: { n: 'Buisson à baies', pick: 1, pr: 0.75, ph: 0.8, drop: { berry: 4 }, back: 300, fx: 0xe0325e }, fiber: { n: 'Hautes herbes', pick: 1, pr: 0.5, ph: 0.8, drop: { fiber: 3 }, back: 260, fx: 0xd6d860 },
  stick: { n: 'Branche', pick: 1, pr: 0.45, ph: 0.2, drop: { wood: 1 }, back: 300, fx: 0x9a6b42 }, pebble: { n: 'Pierres', pick: 1, pr: 0.4, ph: 0.2, drop: { stone: 1 }, back: 300, fx: 0x9aa3b2 }, coco: { n: 'Noix de coco', pick: 1, pr: 0.4, ph: 0.3, drop: { coconut: 1 }, back: 400, fx: 0x7a4c28 },
};
const CELL = 8;
export class Flora {
  constructor(scene, avoid) {
    this.scene = scene; this.list = []; this.grid = new Map(); this.dead = []; this.falling = []; this.models = floraModels();
    const r = rng(4242), placed = [];
    const free = (x, z, d) => { for (const p of placed) if (Math.abs(p[0] - x) < d + p[2] && Math.abs(p[1] - z) < d + p[2] && Math.hypot(p[0] - x, p[1] - z) < d + p[2]) return false; return true; };
    for (const a of avoid) placed.push(a);
    const scatter = (t, count, ok, gap, scale = [0.85, 1.2], put = true) => { let tries = count * 60, c = 0; while (c < count && tries-- > 0) { const x = (r() * 2 - 1) * 110, z = (r() * 2 - 1) * 110; if (shore(x, z) < -1.5) continue; const h = heightAt(x, z); if (!ok(x, z, h, r) || !free(x, z, gap)) continue; if (put) placed.push([x, z, gap * 0.5]); this.add(t, x, h, z, r() * 6.283, scale[0] + r() * (scale[1] - scale[0]), Math.floor(r() * this.models[t].length)); c++; } };
    const hill = (x, z) => Math.hypot(x - HILL.x, z - HILL.z), wood = (x, z) => Math.sin(x * 0.045 + 1.3) + Math.cos(z * 0.052 + x * 0.018);
    scatter('palm', 105, (x, z, h, q) => h > 0.75 && h < 4.6 && slopeAt(x, z) < 0.4 && (h < 1.7 || q() < 0.28), 2.6);
    scatter('tree', 78, (x, z, h) => h > 2 && h < 12 && grassAt(x, z) > 0.4 && slopeAt(x, z) < 0.55 && wood(x, z) > 0.45, 3);
    scatter('ore', 24, (x, z, h) => h > 4 && h < 19 && hill(x, z) < 40 && hill(x, z) > 7, 2.6, [0.8, 1.15]);
    scatter('rock', 62, (x, z, h) => h > 0.5 && h < 17 && slopeAt(x, z) < 0.8, 2.4, [0.6, 1.5]);
    scatter('berry', 38, (x, z, h) => h > 1.8 && grassAt(x, z) > 0.5, 2); scatter('bush', 95, (x, z, h) => h > 1.2 && h < 12 && grassAt(x, z) > 0.4 && wood(x, z) > -0.4, 1.4, [0.8, 1.7]);
    scatter('fiber', 120, (x, z, h) => h > 1.1 && h < 12 && grassAt(x, z) > 0.15, 0.7, [0.9, 1.3]); scatter('stick', 95, (x, z, h) => h > 0.4 && h < 10 && slopeAt(x, z) < 0.5, 0.6); scatter('pebble', 95, (x, z, h) => h > 0.25 && h < 16 && slopeAt(x, z) < 0.6, 0.6, [0.9, 1.4]); scatter('coco', 34, (x, z, h) => h > 0.5 && h < 2.4, 0.6);
    scatter('fern', 260, (x, z, h) => h > 1.5 && h < 13 && grassAt(x, z) > 0.4 && wood(x, z) > 0.1, 0.2, [0.7, 1.4], false); scatter('flowerA', 170, (x, z, h) => h > 1.4 && grassAt(x, z) > 0.6 && wood(x, z) < 0.3, 0.2, [0.8, 1.2], false); scatter('flowerB', 170, (x, z, h) => h > 1.4 && grassAt(x, z) > 0.6 && wood(x + 30, z) < 0.2, 0.2, [0.8, 1.2], false);
    // un peu de ressources garanties autour du point de depart
    const [sx, sz] = avoid[0]; let c = 0; for (let i = 0; i < 400 && c < 22; i++) { const a = r() * 6.28, d = 4.5 + r() * 13, x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d, h = heightAt(x, z); if (h < 0.35 || !free(x, z, 0.6)) continue; placed.push([x, z, 0.3]); this.add(['stick', 'pebble', 'stick', 'pebble', 'coco'][c % 5], x, h, z, r() * 6.28, 1.15, 0); c++; }
    // grands rochers en mer
    for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283 + r() * 0.25; let d = 60; while (shore(Math.cos(a) * d, Math.sin(a) * d) > -(9 + (i % 4) * 7)) d += 1; const s = 0.55 + r() * 0.75; this.add('sea', Math.cos(a) * d, -1, Math.sin(a) * d, r() * 6.28, s, i % 3); }
    this.build();
  }
  add(t, x, y, z, rot, s, v) { const d = RES[t], e = { t, x, y, z, rot, s, v, hp: d?.hp || 0, alive: true, shake: 0, id: this.list.length }; this.list.push(e); if (d || t === 'sea') { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(e); } }
  build() {
    this.pools = {}; const by = {}; for (const e of this.list) (by[e.t + e.v] ??= []).push(e);
    const noShadow = new Set(['fern', 'flowerA', 'flowerB', 'fiber', 'stick', 'pebble', 'sea']), col = new THREE.Color();
    for (const [k, es] of Object.entries(by)) { const { t, v } = es[0]; this.pools[k] = this.models[t][v].bake().map(({ mat, geo }) => { const m = new THREE.InstancedMesh(geo, mat, es.length); m.castShadow = !noShadow.has(t); m.receiveShadow = true; m.frustumCulled = false; if (noShadow.has(t) && t !== 'sea') m.layers.set(1); es.forEach((e, i) => { e.i = i; const q = 0.86 + ((e.id * 0.618) % 1) * 0.24; m.setColorAt(i, col.setRGB(q, q * (0.98 + ((e.id * 0.31) % 1) * 0.04), q)); }); this.scene.add(m); return m; }); for (const e of es) this.sync(e); }
  }
  sync(e, tilt = 0) { const o = Flora.o; o.position.set(e.x, e.y - 0.04, e.z); o.rotation.set(tilt, e.rot, tilt * 0.6); o.scale.setScalar(e.alive ? e.s : 0); o.updateMatrix(); for (const m of this.pools[e.t + e.v]) { m.setMatrixAt(e.i, o.matrix); m.instanceMatrix.needsUpdate = true; } }
  *near(x, z, d) { for (let i = Math.floor((x - d) / CELL); i <= Math.floor((x + d) / CELL); i++) for (let j = Math.floor((z - d) / CELL); j <= Math.floor((z + d) / CELL); j++) { const c = this.grid.get(`${i},${j}`); if (c) for (const e of c) if (e.alive) yield e; } }
  pickRay(o, d, max) { let best = null, bt = max; for (const e of this.near(o.x, o.z, max + 1)) { const R = RES[e.t]; if (!R) continue; const pr = R.pr * e.s, top = e.y + R.ph * e.s; // rayon contre cylindre vertical
      const ox = o.x - e.x, oz = o.z - e.z, a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - pr * pr; let t0 = 0, t1 = max; if (a > 1e-6) { const D = b * b - a * c; if (D < 0) continue; const q = Math.sqrt(D); t0 = (-b - q) / a; t1 = (-b + q) / a; } else if (c > 0) continue;
      let y0 = (e.y - 0.1 - o.y) / (d.y || 1e-6), y1 = (top - o.y) / (d.y || 1e-6); if (y0 > y1) [y0, y1] = [y1, y0]; const s = Math.max(t0, y0, 0), f = Math.min(t1, y1); if (s <= f && s < bt) { bt = s; best = e; } } return best && { e: best, t: bt }; }
  kill(e, dir) { e.alive = false; e.back = RES[e.t].back; this.dead.push(e); this.sync(e); if (RES[e.t].fall && dir) { const g = this.models[e.t][e.v].group(); g.position.set(e.x, e.y, e.z); g.scale.setScalar(e.s); const p = new THREE.Group(); p.position.copy(g.position); g.position.set(0, 0, 0); g.rotation.y = e.rot; p.add(g); this.scene.add(p); this.falling.push({ p, t: 0, ax: new THREE.Vector3(dir.z, 0, -dir.x).normalize() }); } }
  revive(e) { e.alive = true; e.hp = RES[e.t].hp || 0; this.sync(e); }
  update(dt, px, pz, blocked, onLand) {
    for (const e of this.list) if (e.shake > 0) { e.shake = Math.max(0, e.shake - dt * 3); if (e.alive) this.sync(e, Math.sin(e.shake * 26) * e.shake * 0.05); }
    for (let i = this.dead.length - 1; i >= 0; i--) { const e = this.dead[i]; e.back -= dt; if (e.back <= 0 && Math.hypot(e.x - px, e.z - pz) > 18 && !blocked(e.x, e.z)) { this.dead.splice(i, 1); this.revive(e); } }
    for (let i = this.falling.length - 1; i >= 0; i--) { const f = this.falling[i]; const o = f.t; f.t += dt; const a = Math.min(1.5, 1.5 * Math.pow(clamp(f.t / 1.35), 2.6)); f.p.setRotationFromAxisAngle(f.ax, a); if (o < 1.35 && f.t >= 1.35) onLand(f.p, f.ax); if (f.t > 1.9) f.p.scale.setScalar(Math.max(0.01, 1 - (f.t - 1.9) * 2.5)); if (f.t > 2.3) { this.scene.remove(f.p); this.falling.splice(i, 1); } }
  }
}
Flora.o = new THREE.Object3D();
