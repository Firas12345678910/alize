// Ile Blanche : givracier, piolets, escalade des parois de glace, rafales, stalactites et coffre du sommet (voir CONTRAT4.md).
import * as THREE from 'three';
import { M, Model } from '../models.js';
import { tube, crystal, boulder } from '../models_flora.js';
import { clamp, damp, lerp, smooth, rng } from '../util.js';
import { iceAt, reachable, shore, biomeAt, trailAt } from '../world.js';
import { HALF, WORLD } from '../size.js';

const { hypot, sin, cos, atan2, min, max, abs, PI } = Math;
const MAT = {}; const mats = () => { if (MAT.steel) return MAT; const lam = (color, emissive, map = M.rock.map) => new THREE.MeshLambertMaterial({ color, emissive, map, flatShading: true });
  return Object.assign(MAT, { steel: lam(0xa6ecff, 0x12445e, M.iron.map), vein: lam(0x62dcff, 0x1c7fae), ice: lam(0xcdf4ff, 0x2a6f96), snow: lam(0xffffff, 0x35424e, M.white.map), rock: lam(0x5f6f8a, 0x000000) }); };

// ---------------------------------------------------------------- modeles
const spike = (m, mat, pts, r) => m.add(mat, tube(pts, r, 5));
/** Piolet : manche courbe garni de corde, lame dentee vers +x, marteau vers -x, pointe en bas. */
function piolet() {
  const m = new Model(), S = mats().steel; m.add(M.wood, tube([[0.02, -0.36, 0], [-0.015, -0.12, 0], [0, 0.14, 0], [0.03, 0.4, 0]], [0.042, 0.04, 0.036, 0.042], 6));
  for (const y of [-0.3, -0.25, -0.2, -0.15, -0.1]) m.cyl(M.rope, 0.053, 0.053, 0.032, 7, -0.002 - y * 0.03, y, 0); m.cyl(S, 0.05, 0.05, 0.05, 6, 0.02, -0.36, 0); m.cyl(S, 0.032, 0.006, 0.12, 5, 0.025, -0.44, 0);
  m.box(S, 0.13, 0.13, 0.1, 0.03, 0.41, 0); spike(m, S, [[0.06, 0.43, 0], [0.22, 0.43, 0], [0.36, 0.37, 0], [0.46, 0.25, 0]], [0.052, 0.045, 0.034, 0.006]); for (const [x, y] of [[0.2, 0.375], [0.28, 0.35], [0.35, 0.305]]) m.box(S, 0.035, 0.05, 0.03, x, y, 0, 0, 0, -0.5);
  m.box(S, 0.11, 0.075, 0.075, -0.07, 0.42, 0); m.box(S, 0.05, 0.12, 0.12, -0.14, 0.42, 0); m.add(M.red, new THREE.TorusGeometry(0.075, 0.014, 4, 8), 0.05, -0.33, 0.03, 0.5, 0.4, 0); return m;
}
const lump = (r = 0.24) => { const m = new Model(), T = mats(); boulder(m, T.rock, { seed: 4, r, sy: 0.75 }); const q = rng(5); for (let i = 0; i < 6; i++) { const a = i * 1.05 + q() * 0.4, e = 0.5 + q() * 0.8; crystal(m, T.vein, r * 0.24, r * (0.9 + q() * 0.6), cos(a) * r * 0.4, r * 0.2, sin(a) * r * 0.4, new THREE.Vector3(cos(a), e, sin(a)).normalize(), { sides: 5 }); } return m; };
const crampons = () => { const m = new Model(), S = mats().steel; for (const s of [-1, 1]) { m.box(S, 0.17, 0.035, 0.5, s * 0.17, 0, 0); for (const [x, z] of [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]) m.cyl(S, 0.028, 0.004, 0.14, 4, s * 0.17 + x * 0.07, -0.08, z * 0.2); for (const x of [-1, 1]) m.cyl(S, 0.026, 0.004, 0.16, 4, s * 0.17 + x * 0.05, 0, -0.31, -PI / 2, 0, 0); m.box(M.red, 0.21, 0.05, 0.07, s * 0.17, 0.09, -0.1).box(M.red, 0.21, 0.05, 0.07, s * 0.17, 0.11, 0.14); for (const x of [-1, 1]) m.box(M.red, 0.025, 0.1, 0.06, s * 0.17 + x * 0.095, 0.05, -0.1).box(M.red, 0.025, 0.12, 0.06, s * 0.17 + x * 0.095, 0.06, 0.14); } return m; };
export const models = { piolets: piolet, givracier: () => lump(), crampons };
/** Affleurement : bloc sombre au pied des falaises, cristaux bleus bien visibles. */
function outcrop() { const m = new Model(), T = mats(), q = rng(12); boulder(m, T.rock, { seed: 9, r: 0.62, y: 0.28, sy: 0.75, det: 3 }); boulder(m, T.rock, { seed: 21, r: 0.36, x: 0.55, y: 0.14, z: 0.25, det: 2 }); for (let i = 0; i < 9; i++) { const a = i * 0.698 + q() * 0.4, e = 0.45 + q() * 1.1; crystal(m, T.vein, 0.1 + q() * 0.06, 0.5 + q() * 0.45, cos(a) * 0.28, 0.4 + q() * 0.12, sin(a) * 0.28, new THREE.Vector3(cos(a), e, sin(a)).normalize(), { sides: 5 }); } crystal(m, T.vein, 0.07, 0.4, 0.62, 0.3, 0.3, new THREE.Vector3(0.4, 1, 0.2).normalize(), { sides: 5 }); return m; }
/** Stalactites en grappe, accrochees par le haut ; +z regarde vers le vide. */
function icicles() { const m = new Model(), I = mats().ice, q = rng(3); boulder(m, I, { seed: 2, r: 0.42, y: 0.05, z: -0.1, sx: 1.3, sy: 0.5, det: 2 }); for (let i = 0; i < 6; i++) { const h = i ? 0.7 + q() * 0.8 : 1.9; m.cyl(I, i ? 0.13 : 0.22, 0.008, h, 5, i ? (i - 3.2) * 0.2 : 0, -h / 2, 0.05 + q() * 0.16); } return m; }
function summitModel() { const m = new Model(), T = mats(); for (let i = 0; i < 11; i++) boulder(m, T.rock, { seed: 30 + i, r: 0.42 - i * 0.022, x: cos(i * 2.4) * (0.42 - i * 0.035), y: 0.14 + i * 0.13, z: sin(i * 2.4) * (0.42 - i * 0.035), sy: 0.6, det: 1 }); m.cyl(M.wood, 0.045, 0.055, 3.6, 6, 0, 1.8, 0);
  m.box(M.wood, 0.95, 0.42, 0.62, 1.5, 0.25, 0.2, 0, 0.5, 0).box(M.wood, 1, 0.2, 0.67, 1.5, 0.54, 0.2, 0, 0.5, 0).box(T.steel, 0.1, 0.68, 0.7, 1.26, 0.33, 0.33, 0, 0.5, 0).box(T.steel, 0.1, 0.68, 0.7, 1.74, 0.33, 0.07, 0, 0.5, 0); for (let i = 0; i < 5; i++) crystal(m, T.ice, 0.1, 0.45, 1.5 + (i - 2) * 0.27, 0.06, 0.66 - (i - 2) * 0.12, new THREE.Vector3((i - 2) * 0.25, 1, 0.6).normalize(), { sides: 5 }); return m; }

// ---------------------------------------------------------------- lieux calcules du monde seul
let memo = { v: -1, L: [] };
function outcrops(W, heightAt) { // au pied des falaises, a portee de marche, dispersees autour de la montagne
  if (memo.v === W.version) return memo.L; const L = [], T = W.mont; memo = { v: W.version, L }; if (!T) return L; const v = reachable(...W.landings.frost), r = rng((W.seed ^ 0x61ace) >>> 0), at = (x, z) => v[Math.round(z + HALF) * (WORLD + 1) + Math.round(x + HALF)];
  for (const wide of [7, 13]) for (let k = 0; k < 1600 && L.length < 14; k++) { const a = r() * 6.283; let d = T.r + 16; while (d > 20 && heightAt(T.x + cos(a) * d, T.z + sin(a) * d) < 6.5) d -= 0.5; d += 3.2 + r() * wide; const x = T.x + cos(a) * d, z = T.z + sin(a) * d, h = heightAt(x, z); if (!at(x, z) || h < 0.8 || h > 6 || shore(x, z) < 4 || iceAt(x, z) > 0.3) continue;
    let ok = true; for (let i = 0; i < 6 && ok; i++) if (abs(heightAt(x + cos(i) * 0.9, z + sin(i) * 0.9) - h) > 0.55) ok = false; if (!ok || L.some((q) => hypot(q.x - x, q.z - z) < 9) || W.places.some((p) => hypot(p.x - x, p.z - z) < p.r + 3) || W.climbs.some((c) => hypot(c.points[0][0] - x, c.points[0][2] - z) < 3.4) || W.ice.some((p) => hypot(p.x - x, p.z - z) < 1.8)) continue; L.push({ x, y: h, z, a: r() * 6.28, s: 0.85 + r() * 0.4 }); }
  return L;
}
/** Defiles : sentier serre entre deux talus, ou un seul arbre suffirait a boucher le passage. */
function narrows(heightAt) { const S = [], steep = (x, z) => hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) > 1.9; for (let z = -HALF + 6; z < HALF - 6; z += 2) for (let x = -HALF + 6; x < HALF - 6; x += 2) if (trailAt(x, z) > 0.4 && (steep(x + 3, z) || steep(x - 3, z) || steep(x, z + 3) || steep(x, z - 3))) S.push([x, z, 2.4]); return S; }
export function spots(W, { heightAt }) { const S = outcrops(W, heightAt).map((q) => [q.x, q.z, 1.9]); S.push(...narrows(heightAt)); for (const k in W.landings) S.push([W.landings[k][0], W.landings[k][1], 3.6]); if (!W.mont) return S; for (const P of [...W.climbs.map((c) => c.points), W.mont.path]) for (let i = 0; i < P.length; i += 3) S.push([P[i][0], P[i][2], 4.2]); for (const c of W.climbs) { const e = W.caves.find((k) => k.id === c.cave).entrance; S.push([e.x - e.dx * 3, e.z - e.dz * 3, 5]); } S.push([W.mont.x, W.mont.z, 5]); return S; }

const O = new THREE.Object3D(), V = new THREE.Vector3(), G2 = { x: 0, z: 0, s: 0 }; O.rotation.order = 'YXZ';
const GRIP = 1; // hauteur des mains au-dessus des pieds
export class Glace {
  constructor(C) {
    this.C = C; this.blocks = []; this.stal = []; this.on = false; this.man = null; this.sta = 100; this.side = 1; this.brace = 0; this.gust = { t: 20, k: 0 }; this.hint = 0; this.a = { x: 0, z: 0 }; this.g = { x: 0, z: 1, s: 3 }; this.sway = 0; this.tw = { x: 0, y: 0, z: 0, r: 0.28, h: 0.56, n: '', mat: 'rock', fx: 0xd8f6ff, hit: () => this.plant() }; this.list = []; this.root = new THREE.Group(); C.scene.add(this.root); this.wearAcc = 0; this.tick = 0;
    // mains : deux bras et deux piolets, dessines dans la scene de la main
    this.duo = new THREE.Group(); this.arms = [-1, 1].map((s) => { const g = new THREE.Group(), arm = new Model().box(M.cloth, 0.2, 0.2, 0.55, 0, 0, 0.46).box(M.pale, 0.17, 0.17, 0.34, 0, 0, 0.05).box(M.pale, 0.06, 0.09, 0.13, s * -0.1, 0.05, 0).group(false), pick = piolet().group(false), h = new THREE.Group(); arm.rotation.set(0.95, s * 0.28, 0); pick.rotation.y = PI / 2; pick.position.y = 0.2; h.add(pick); h.scale.setScalar(0.92); g.add(arm, h); this.duo.add(g); return { g, h, s, y: 0, t: 1, from: 0, idle: 0 }; }); this.duo.visible = false; C.hand.scene.add(this.duo);
    // rafales : une seule maille de traits de neige
    const n = 90; this.streak = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, fog: false }), n); this.streak.frustumCulled = false; this.streak.visible = false; this.streak.layers.set(1); this.sq = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random(), 0.6 + Math.random()]); C.scene.add(this.streak);
  }
  get F() { return this.C.heightAt; }
  // ---------------------------------------------------------------- monde
  place() {
    const { C } = this, W = C.W, T = W.mont; this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); this.root.clear(); this.blocks = []; this.stal = []; this.on = false; this.man = null; this.top = null; if (!T) return;
    for (const q of outcrops(W, this.F)) { const b = { ...q, r: 0.75, h: 1.15, n: 'Givracier', hp: 30, max: 30, mat: 'rock', fx: 0x7fe4ff, back: 0, sh: 0 }; b.solid = { x: b.x, y: b.y - 0.5, z: b.z, r: 0.62 * b.s, h: 1.3 }; C.obstacles.push(b.solid); b.hit = () => this.mine(b); this.blocks.push(b); }
    this.im = this.instances((this.mOut ??= outcrop()), this.blocks.length); this.dirty = true;
    const r = rng((W.seed ^ 0x57a1) >>> 0); for (const P of [...W.climbs.map((c) => c.points), T.path]) { let last = -99; for (let i = 6; i < P.length - 3; i++) { const [x, y, z] = P[i]; if (y - last < 9 || this.wide(x, z).s < 1.6 || iceAt(x, z) < 0.5) continue; const nx = P[min(P.length - 1, i + 6)]; if (nx[1] - y > 3.2) continue; const g = this.wide(x, z), o = (r() - 0.5) * 2.4, X = x - g.z * o, Z = z + g.x * o; if (W.caves.some((c) => hypot(c.entrance.x - X, c.entrance.z - Z) < 6) || this.stal.some((s) => hypot(s.x0 - X, s.z0 - Z) < 5)) continue; this.stal.push({ x0: X, z0: Z, y0: this.F(X, Z), a: atan2(-g.x, -g.z), k: 0, t: 0, x: X, z: Z, y: 0, vy: 0, back: 0, s: 0.85 + r() * 0.35 }); last = y; } }
    this.is = this.instances((this.mStal ??= icicles()), this.stal.length); this.dirtyS = true;
    this.top = { x: T.x, y: T.y, z: T.z }; const g = (this.mTop ??= summitModel()).group(true); g.position.set(T.x, T.y - 0.05, T.z); this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.72, 5, 1), M.red.clone()); this.flag.material.side = THREE.DoubleSide; this.flag.geometry.translate(0.66, 0, 0); this.flag.position.y = 3.2; g.add(this.flag); this.root.add(g); this.sum = g; C.obstacles.push({ x: T.x, y: T.y - 1, z: T.z, r: 0.42, h: 3 }, { x: T.x + 1.5, y: T.y - 1, z: T.z + 0.2, r: 0.5, h: 1.7 });
    this.chest = { x: T.x + 1.5, y: T.y, z: T.z + 0.2, r: 0.7, h: 0.85, n: 'Coffre du sommet', useName: 'ouvrir', use: () => this.open() };
  }
  instances(m, n) { const L = m.bake().map(({ mat, geo }) => { const i = new THREE.InstancedMesh(geo, mat, max(1, n)); i.count = n; i.castShadow = i.receiveShadow = true; this.root.add(i); return i; }); return L; }
  draw() {
    if (this.dirty) { this.dirty = false; this.blocks.forEach((b, i) => { const up = b.hp > 0, k = up ? b.s * (1 + b.sh * 0.06) : 0; O.position.set(b.x + (up ? sin(b.sh * 40) * b.sh * 0.05 : 0), b.y - 0.08, b.z); O.rotation.set(0, b.a, 0); O.scale.setScalar(k); O.updateMatrix(); for (const m of this.im) m.setMatrixAt(i, O.matrix); }); for (const m of this.im) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
    if (this.dirtyS) { this.dirtyS = false; this.stal.forEach((s, i) => { const j = s.k === 1 ? 0.05 : 0; O.position.set((s.k === 2 ? s.x : s.x0) + sin(s.t * 71) * j, s.k === 2 ? s.y : s.y0 + 0.2, (s.k === 2 ? s.z : s.z0) + cos(s.t * 63) * j); O.rotation.set(0, s.a, s.k === 1 ? sin(s.t * 47) * 0.05 : 0); O.scale.setScalar(s.k === 3 ? 0 : s.s); O.updateMatrix(); for (const m of this.is) m.setMatrixAt(i, O.matrix); }); for (const m of this.is) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
  }
  reset() { this.on = false; this.man = null; this.C.hand.rig.visible = true; this.duo.visible = false; for (const b of this.blocks) { b.hp = b.max; b.back = 0; b.solid.h = 1.3; } for (const s of this.stal) { s.k = 0; s.back = 0; } this.dirty = this.dirtyS = true; this.gust = { t: 20, k: 0 }; this.re = false; }
  save() { return { b: this.blocks.map((b) => Math.round(b.back)), c: this.on ? 1 : 0 }; }
  load(s) { if (!s) return; (s.b || []).forEach((t, i) => { const b = this.blocks[i]; if (b && t > 0) { b.back = t; b.hp = 0; b.solid.h = -9; } }); this.dirty = true; this.re = !!s.c; }
  respawn() { this.off(); }

  // ---------------------------------------------------------------- givracier et sommet
  mine(b) {
    const { G, ui } = this.C, id = G.inv[G.sel]?.id || ''; if (b.hp <= 0) return; if (!/^pick_|^piolets$/.test(id)) { G.snd.play('tink', b); ui.msg('Il te faut une pioche'); return; }
    b.hp -= { pick_stone: 7.5, piolets: 7.5, pick_copper: 10, pick_iron: 15, pick_obsidian: 30 }[id] || 7.5; b.sh = 1; this.dirty = true; G.snd.play('rock', b); if (b.hp > 0) return;
    b.back = 420; b.solid.h = -9; G.snd.play('break', b); this.C.burst(b.x, b.y + 0.6, b.z, 0x7fe4ff, 22, 3.2, 0.12); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28; this.C.spawn('givracier', 1, { x: b.x, y: b.y + 0.8, z: b.z }, { x: cos(a) * 1.6, y: 2.6, z: sin(a) * 1.6 }); }
  }
  open() {
    const { C } = this, { G, ui } = C; if (G.stats.did.sommet) { ui.msg('Le coffre du sommet est vide. La vue, elle, reste'); return; } C.inc('did', 'sommet'); G.snd.play('door', this.chest); G.snd.play('discover'); for (const [id, n] of [['crampons', 1], ['sapphire', 4], ['gold', 3]]) G.give(id, n);
    const S = Math.round(Math.sqrt(G.fog.length)), T = C.W.mont; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (hypot((i + 0.5) * 16 - HALF - T.x, (j + 0.5) * 16 - HALF - T.z) < 380) G.fog[j * S + i] = 1; G.fogV = (G.fogV || 0) + 1; ui.banner('Sommet de l’Île Blanche', 'D’ici, tout l’archipel se dessine sur ta carte'); C.burst(T.x, T.y + 3, T.z, 0xe5484d, 26, 3, 0.12); G.save(true);
  }

  // ---------------------------------------------------------------- geometrie de la paroi
  /** Pente lissee : direction de la montee et valeur. */
  wide(x, z, o = G2, e = 0.9) { const F = this.F, gx = F(x + e, z) - F(x - e, z), gz = F(x, z + e) - F(x, z - e), s = hypot(gx, gz) || 1e-6; o.x = gx / s; o.z = gz / s; o.s = s / (2 * e); return o; }
  /** Fait glisser le point d'accroche jusqu'a la hauteur H ; renvoie l'ecart restant. */
  snap(a, H) { const F = this.F, t = { x: 0, z: 0, s: 0 }; let d = 0; for (let i = 0; i < 12; i++) { d = H - F(a.x, a.z); if (abs(d) < 0.02) break; this.wide(a.x, a.z, t, 0.6); const st = clamp(d / max(t.s, 0.9), -0.3, 0.3); a.x += t.x * st; a.z += t.z * st; } return H - F(a.x, a.z); }
  /** Position du corps, un peu en retrait de la paroi. */
  body(y, o) { const { a, g } = this, F = this.F; let d = 0.45; while (d < 1.5 && F(a.x - g.x * d, a.z - g.z * d) > y + 0.02) d += 0.1; o.x = a.x - g.x * d; o.z = a.z - g.z * d; o.y = d >= 1.5 ? max(y, F(o.x, o.z)) : y; return o; }
  /** Replat accessible au-dessus de la paroi, a moins de reach metres au-dessus des pieds. */
  ledge(x, y, z, reach) { const { g } = this, F = this.F, t = { x: 0, z: 0, s: 0 }; for (let d = 0.5; d < 2.7; d += 0.15) { const X = x + g.x * d, Z = z + g.z * d, h = F(X, Z); if (h > y + reach) return null; if (h < y - 0.1) continue; const n = F(X + g.x * 0.7, Z + g.z * 0.7); if (this.wide(X, Z, t, 0.5).s < 0.95 && abs(n - h) < 0.6 && this.C.caveSDF(X, h - 0.1, Z) > -0.05) return { x: X + g.x * 0.25, z: Z + g.z * 0.25, y: F(X + g.x * 0.25, Z + g.z * 0.25) }; } return null; }
  /** En chute, ou en train de glisser le long de la paroi. */
  loose(p) { return (!p.ground && p.vy < -2) || this.wide(p.x, p.z).s > 1.4; }
  held() { const { G } = this.C; return G.inv[G.sel]?.id === 'piolets'; }
  frost(x, z) { return shore(x, z) > 0 && biomeAt(x, z) === 'frost'; }

  // ---------------------------------------------------------------- viseur : la paroi devient une cible quand on tient les piolets
  targets() {
    const L = this.list, { C } = this, { G } = C, p = G.player; L.length = 0; const T = C.W.mont; if (!T || G.mode === 'title') return L; if (hypot(p.x - T.x, p.z - T.z) < T.r + 40) { for (const b of this.blocks) if (b.hp > 0 && hypot(b.x - p.x, b.z - p.z) < 8) L.push(b); if (this.chest && hypot(p.x - T.x, p.z - T.z) < 6) L.push(this.chest); }
    if (!this.held() || p.swim || p.inCave || G.ride || this.man || this.inT) return L; this.inT = true; const e = C.eye, d = C.dir, w = this.tw, put = (t, n) => { w.x = e.x + d.x * t; w.y = e.y + d.y * t - 0.28; w.z = e.z + d.z * t; w.n = n; L.push(w); };
    if (this.on) put(1.1, 'Clic : <b>replanter</b>'); else { const falling = this.loose(p), t = C.rockRay(e, d, falling ? 3.8 : 3), X = e.x + d.x * t, Y = e.y + d.y * t, Z = e.z + d.z * t, lip = this.lip(p, d); this.want = null;
      if (lip) { this.want = lip; put(min(t, 1.6), 'Clic : <b>descendre la paroi</b>'); } else if (t < (falling ? 3.7 : 2.9) && abs(this.F(X, Z) - Y) < 1.2 && C.caveSDF(X, Y, Z) > 0.3 && this.wide(X, Z).s > 1.15 && this.F(X + G2.x * 0.6, Z + G2.z * 0.6) > p.y + 1) { const ok = this.frost(X, Z); this.want = { x: X, z: Z, up: 1, no: !ok }; put(max(0.3, t - 0.3), ok ? 'Paroi. Clic : <b>planter</b>' : 'Paroi'); } }
    this.inT = false; return L;
  }
  /** Bord de falaise sous les yeux du joueur : de quoi commencer une descente. */
  lip(p, d) { if (!p.ground || d.y > -0.3) return null; const l = hypot(d.x, d.z) || 1, x = d.x / l, z = d.z / l, F = this.F; if (l < 0.02) return null; for (let q = 0.4; q < 2.1; q += 0.2) { const X = p.x + x * q, Z = p.z + z * q; if (F(X, Z) < p.y - 1.3 && F(X + x * 1.2, Z + z * 1.2) < p.y - 2.4) { this.wide(X, Z); return G2.s > 1.3 && this.frost(X, Z) ? { x: X, z: Z } : null; } } return null; }
  plant() { // coup de piolet dans la paroi
    const { C } = this, { G, ui } = C, p = G.player, s = G.inv[G.sel]; if (this.on) { const q = this.gust; this.brace = max(1.7, q.k === 1 ? q.t + 1.5 : q.k ? q.t + 0.2 : 0); this.swing(true); if (s) s.d = max(s.d, 2); return; }
    const w = this.want; if (!w) return; if (w.no) { ui.msg('Tes piolets ne mordent que la glace de l’Île Blanche'); return; } if (p.sta < 8) { ui.msg('Tu es à bout de souffle'); return; } if (w.up) this.catch(w.x, w.z); else this.lower(w);
  }
  catch(x, z) { // accroche depuis le sol ou en pleine chute
    const p = this.C.G.player, a = this.a; a.x = x; a.z = z; this.wide(x, z, this.g); const y = max(p.y, this.F(p.x, p.z)) + (p.ground ? 0.25 : 0); if (abs(this.snap(a, y + GRIP)) > 0.4) return false; this.wide(a.x, a.z, this.g); if (this.g.s < 1.1) return false;
    const fall = max(0, -p.vy - 6); this.start(p, y); this.sta = max(4, this.sta - fall * 4); if (fall > 1) p.shake = 0.8; return true;
  }
  start(p, y) { const { C } = this; this.on = true; this.y = y; this.sta = p.sta; this.slide = 0; this.boost = 0; this.slip = 0; this.jump = true; this.acc = 0; this.wearAcc = 0; p.vx = p.vy = p.vz = 0; p.slip = 0; p.ground = false; for (const h of this.arms) { h.y = y + 1.75 + h.s * 0.18; h.t = 0; h.from = -0.5; } this.swing(true); if (!C.G.stats.did.grimpe) { C.inc('did', 'grimpe'); C.ui.msg('Avance pour monter, recule pour descendre, Espace : élan, C : lâcher', 7000); C.ui.msg('La glace claire tient le mieux. Ton souffle revient sur les corniches', 7000); } }
  lower(w) { // passe par-dessus le bord, dos au vide
    const p = this.C.G.player, a = this.a; a.x = w.x; a.z = w.z; this.wide(a.x, a.z, this.g); const y = p.y - 2; if (abs(this.snap(a, y + GRIP)) > 0.4) return; this.wide(a.x, a.z, this.g); const o = this.body(y, {}); const yaw = atan2(-this.g.x, -this.g.z); this.man = { t: 0, T: 0.8, x: p.x, y: p.y, z: p.z, X: o.x, Y: o.y, Z: o.z, down: 1, yaw: p.yaw, dyaw: atan2(sin(yaw - p.yaw), cos(yaw - p.yaw)) }; this.sta = p.sta; this.C.G.snd.play('step_snow');
  }
  off(ground) { if (!this.on && !this.man) return; this.on = false; this.man = null; const p = this.C.G.player; p.ground = !!ground; p.vy = 0; p.px = p.x; p.pz = p.z; }
  /** Fait alterner les deux mains : la plus basse va se replanter plus haut. */
  swing(quiet) { const { C } = this, { G } = C, p = G.player; this.side = -this.side; const h = this.arms[this.side < 0 ? 0 : 1]; h.from = this.handY(h); h.y = this.y + 1.85; h.t = 0; h.snd = !quiet || 1; const s = G.inv[G.sel]; if (s?.id === 'piolets' && !quiet) { this.wearAcc += 0.34; if (this.wearAcc >= 1) { this.wearAcc -= 1; s.d = max(1, s.d - 1); if (s.d === 25) C.ui.msg('Tes piolets s’émoussent'); C.ui.hotbar(); } } this.sway += this.side * 0.6; p.shake = max(p.shake || 0, 0.1); }
  handY(h) { return clamp((h.y - this.C.G.player.y - 1.62) * 0.75 - 0.2, -0.75, 0.28); }

  // ---------------------------------------------------------------- deplacement
  move(dt, p, inp) {
    const { C } = this, { G, ui } = C; if (this.re) { this.re = false; if (this.held()) { this.wide(p.x, p.z); const g = { ...G2 }; this.catch(p.x + g.x * 0.5, p.z + g.z * 0.5); } } if (this.man) return this.hoist(dt, p); if (!this.on) return false; if (G.dead || G.ride) { this.off(); return false; }
    if (!this.held()) { const i = G.inv.slice(0, 9).findIndex((s) => s?.id === 'piolets'); if (i < 0) { this.off(); return false; } G.sel = i; ui.hotbar(); C.setHeld(); }
    const { a, g } = this, F = this.F; this.wide(a.x, a.z, g); const ice = iceAt(a.x, a.z) > 0.4, k = (ice ? 1 : 1.75) * (G.has('crampons') ? 0.55 : 1) * (G.has('amulet_amber') ? 0.7 : 1);
    if (!ice && !G.stats.did.roche_nue) { G.stats.did.roche_nue = 1; ui.msg('Hors de la glace claire, tu t’épuises presque deux fois plus vite'); }
    // elan, saut, lacher
    const jump = inp.jump && !this.jump; this.jump = inp.jump; if (inp.low && !this.slide) { this.off(); p.vx = -g.x * 1.2; p.vz = -g.z * 1.2; return false; }
    if (jump && !this.slide) { const l = this.ledge(p.x, p.y, p.z, 2.6); if (l) return this.top2(p, l); if (inp.f < 0) { this.off(); p.vx = -g.x * 4.5; p.vz = -g.z * 4.5; p.vy = 4; G.snd.play('swing'); return false; } if (this.sta > 16) { this.boost = 0.36; this.sta -= 13; this.swing(); G.snd.play('swing', { vol: 0.6 }); } }
    // vitesse le long de la paroi
    let up = inp.f > 0 ? 1.55 : inp.f < 0 ? -2 : 0, side = inp.s * 1.3, cost = !inp.on ? 0 : up > 0 ? 5.2 : up < 0 ? 2.4 : inp.s ? 4 : 1.6; if (up && side) { up *= 0.8; side *= 0.8; } if (this.boost > 0) { this.boost -= dt; up = 4.4; } if (this.slip > 0) { this.slip -= dt; up = -3; side = 0; }
    if (this.slide) { this.slide += dt; up = -min(7, 1.5 + this.slide * 4.5); side = 0; cost = 0; if ((this.scr = (this.scr || 0) - dt) < 0) { this.scr = 0.09; G.snd.play('tink', { vol: 0.5, rate: 0.7 }); C.burst(a.x - g.x * 0.2, p.y + 1.7, a.z - g.z * 0.2, 0xe8fbff, 3, 1.4, 0.06); } }
    if (!G.god) this.sta = clamp(this.sta - cost * k * dt, 0, 100); p.sta = this.sta;
    if (this.sta <= 0 && !this.slide) { this.slide = 0.01; ui.msg('À bout de souffle, tu glisses !'); G.snd.play('hurt', { vol: 0.5 }); } else if (this.sta < 26 && !this.low) { this.low = true; ui.msg('Tes bras tremblent : trouve un replat !'); } if (this.sta > 40) this.low = false;
    if (this.slide > 1.1) { this.off(); p.vx = -g.x * 1.5; p.vz = -g.z * 1.5; p.vy = -4; return false; }
    // cote : reste sur la paroi, refuse de contourner vers un trou
    const ox = a.x, oz = a.z, oy = this.y; let y = this.y + up * dt; a.x -= g.z * side * dt; a.z += g.x * side * dt; const r = this.snap(a, y + GRIP);
    if (up > 0 || this.boost > 0) { const l = this.ledge(p.x, p.y, p.z, 1.5); if (l) return this.top2(p, l); } if (abs(r) > 0.35 || !this.frost(a.x, a.z)) { a.x = ox; a.z = oz; y = oy; this.snap(a, y + GRIP); } this.y = y; this.wide(a.x, a.z, g);
    const o = this.body(y, V), q = 1 - Math.exp(-16 * dt), mx = o.x - p.x, mz = o.z - p.z, far = hypot(mx, mz) > 1.5; p.x += far ? mx : mx * q; p.z += far ? mz : mz * q; p.y = damp(p.y, o.y, 24, dt); { const h = F(p.x, p.z); if (h > p.y + 0.05) p.y = h; }
    Object.assign(p, { vx: 0, vy: 0, vz: 0, ground: false, swim: false, dive: false, sneak: false, inCave: false, air: 100, slip: 0, on: null }); p.eh = damp(p.eh, 1.62, 10, dt);
    // pied de la paroi
    if (up < 0) { const h = F(p.x, p.z), out = F(p.x - g.x * 0.5, p.z - g.z * 0.5); if (h >= p.y - 0.06 && h - out < 0.5) { p.y = h; this.off(true); G.snd.play('step_snow'); return true; } }
    // cadence des piolets
    this.acc += abs(y - oy) + abs(side) * dt * 0.8; if (this.acc > (this.slide ? 9 : 0.66) && !this.slide) { this.acc = 0; this.swing(); } return true;
  }
  top2(p, l) { this.on = true; this.man = { t: 0, T: 0.62, x: p.x, y: p.y, z: p.z, X: l.x, Y: l.y, Z: l.z }; this.C.G.snd.play('swing', { vol: 0.35 }); return this.hoist(0, p); }
  hoist(dt, p) { const m = this.man, { G } = this.C; m.t = min(1, m.t + dt / m.T); const t = m.t, h = m.down ? smooth(0, 0.6, t) : smooth(0.35, 1, t), v = m.down ? smooth(0.35, 1, t) : smooth(0, 0.7, t); p.x = lerp(m.x, m.X, h); p.z = lerp(m.z, m.Z, h); p.y = lerp(m.y, m.Y, v) + (m.down ? 0 : sin(t * PI) * 0.12); if (m.down) p.yaw = m.yaw + m.dyaw * smooth(0, 0.8, t); else p.eh = 1.62 - sin(t * PI) * 0.5; Object.assign(p, { vx: 0, vy: 0, vz: 0, ground: false, slip: 0, inCave: false }); p.sta = this.sta; if (G.dead) { this.off(); return false; }
    if (t >= 1) { this.man = null; if (m.down) { this.start(p, p.y); this.sta = min(this.sta, 100); } else { this.on = true; this.off(true); p.y = this.F(p.x, p.z); p.eh = 1.62; G.snd.play('step_snow'); this.C.burst(p.x, p.y + 0.1, p.z, 0xffffff, 6, 1.2, 0.07); } } return true; }

  // ---------------------------------------------------------------- vie de la montagne
  update(dt, p) {
    const { C } = this, { G, ui } = C, T = C.W.mont; if (!T) return; const D = hypot(p.x - T.x, p.z - T.z), near = D < T.r + 75; for (const m of this.im) m.visible = near; for (const m of this.is) m.visible = near; this.sum.visible = D < 260; if (this.flag) { this.flag.visible = !!G.stats.did.sommet; }
    // rattrapage : en pleine chute, le coup compte des le clic, pas a l'impact
    const act = C.hand.action === 'mine' && C.hand.t < 0.2; if (act && !this.act && !this.on && !this.man && this.loose(p) && this.want?.up && !this.want.no && this.held() && p.sta >= 8) this.catch(this.want.x, this.want.z); this.act = act;
    this.brace = max(0, this.brace - dt); this.tick -= dt; for (const b of this.blocks) { if (b.sh > 0) { b.sh = max(0, b.sh - dt * 4); this.dirty = true; } if (b.back > 0 && (b.back -= dt) <= 0) { if (hypot(b.x - p.x, b.z - p.z) < 18) b.back = 5; else { b.hp = b.max; b.solid.h = 1.3; this.dirty = true; } } }
    if (this.tick < 0) { this.tick = 0.5; if (near) this.slow(p, D, T); }
    if (near) { this.windy(dt, p, D, T); this.fallers(dt, p); if (this.flag.visible) { const P = this.flag.geometry.attributes.position, t = C.U.uTime.value; for (let i = 0; i < P.count; i++) P.setZ(i, sin(t * 5 - P.getX(i) * 4) * 0.12 * P.getX(i)); P.needsUpdate = true; } } else this.streak.visible = false; this.draw(); this.pose(dt, p);
  }
  slow(p, D, T) { // messages et bêtes, deux fois par seconde
    const { C } = this, { G, ui } = C, S = G.stats.did; if (!S.mur && p.ground && !G.has('piolets')) for (const c of C.W.climbs) if (hypot(c.points[0][0] - p.x, c.points[0][2] - p.z) < 11 && abs(c.points[0][1] - p.y) < 4) { S.mur = 1; ui.msg('Trop raide à mains nues. Le givracier bleu, au pied des falaises, donne des piolets', 8000); }
    if (!S.givre && this.blocks.some((b) => b.hp > 0 && hypot(b.x - p.x, b.z - p.z) < 9)) { S.givre = 1; ui.msg('Du givracier ! À la pioche, puis à l’établi : 4 pour une paire de piolets', 7000); }
    if (p.inCave) for (const c of C.W.caves) if (c.island === 'frost' && !S['flanc_' + c.id] && hypot(c.entrance.x - p.x, c.entrance.z - p.z) < 14 && abs(c.entrance.y - p.y) < 8) { S['flanc_' + c.id] = 1; C.inc('did', 'grotte_flanc'); }
    for (const e of [...C.life.list]) if (e.t !== 'goat' && !e.cave && e.y > 8 && hypot(e.x - T.x, e.z - T.z) < T.r + 4 && !C.underground(e)) C.life.remove(e);
  }
  windy(dt, p, D, T) { // rafales : annonce, puis coup de vent
    const { C } = this, { G, ui } = C, q = this.gust, high = D < T.r + 3 && p.y > 9 && !p.inCave && !G.ride && !G.dead; if (!high && !q.k) { q.t = max(q.t, 9); this.streak.visible = false; return; } q.t -= dt;
    if (!q.k && q.t < 0) { if (this.man) return; q.k = 1; q.t = 1.9; q.dir = Math.random() < 0.5 ? -1 : 1; this.wide(p.x, p.z); q.x = -G2.z * q.dir; q.z = G2.x * q.dir; ui.msg(this.on ? 'Rafale ! Clic gauche : plante tes piolets' : 'Rafale ! Accroupis-toi (C)', 2600); q.s = 0; }
    else if (q.k === 1 && q.t < 0) { q.k = 2; q.t = 1.3; q.done = false; } else if (q.k === 2 && q.t < 0) { q.k = 0; q.t = 20 + Math.random() * 16; }
    if (q.k && (q.s -= dt) < 0) { q.s = q.k === 2 ? 0.22 : 0.4; G.snd.play('swing', { rate: q.k === 2 ? 0.45 : 0.3, vol: q.k === 2 ? 1.6 : 0.8 }); }
    const F = q.k === 2 ? 1 : q.k ? 0.35 : 0; if (F && high) { if (q.k === 2 && this.on && !this.man && !this.slide) { if (this.brace <= 0 && !q.done && !G.god) { q.done = true; this.slip = 0.45; this.sta = max(3, this.sta - 14); p.shake = 0.7; G.snd.play('tink'); ui.msg('Le vent t’arrache à la paroi !'); } this.sway += q.dir * dt * 3; } else if (q.k === 2 && !this.on && p.ground && !p.sneak) { C.move(p, q.x * 2.3 * dt, q.z * 2.3 * dt, 0.3, 1.7); this.sway += q.dir * dt * 2.4; } p.shake = max(p.shake || 0, F * 0.16); }
    const s = this.streak, t = C.U.uTime.value; s.visible = !!q.k && high; if (s.visible) { const c = C.camera.position, a = atan2(q.x, q.z), sp = q.k === 2 ? 26 : 11; this.sq.forEach((r, i) => { const u = (((r[0] * 24 + t * sp * r[3]) % 24) + 24) % 24 - 12, w = (r[1] - 0.5) * 18; O.position.set(c.x + q.x * u - q.z * w, c.y + (r[2] - 0.45) * 9 - u * 0.08, c.z + q.z * u + q.x * w); O.rotation.set(0.08, a, 0); O.scale.set(0.02, 0.02, q.k === 2 ? 1.5 : 0.5); O.updateMatrix(); s.setMatrixAt(i, O.matrix); }); s.instanceMatrix.needsUpdate = true; }
  }
  fallers(dt, p) { // stalactites : craquement, une seconde pour s'ecarter, chute le long de la paroi
    const { C } = this, { G, ui } = C; for (const s of this.stal) {
      if (s.k === 0) { const d = s.y0 - p.y; if (this.on && !this.man && d > 2.6 && d < 9.5) { const l = abs((p.x - s.x0) * this.g.z - (p.z - s.z0) * this.g.x); if (l < 2 && hypot(p.x - s.x0, p.z - s.z0) < 7) { s.k = 1; s.t = 0; G.snd.play('crack', { x: s.x0, y: s.y0, z: s.z0, vol: 1.3, rate: 1.5 }); C.burst(s.x0, s.y0, s.z0, 0xffffff, 8, 1, 0.07); if (!G.stats.did.stalactite) { G.stats.did.stalactite = 1; ui.msg('Une stalactite craque au-dessus de toi : écarte-toi sur le côté !', 4500); } } } }
      else if (s.k === 1) { s.t += dt; this.dirtyS = true; if (s.t > 0.65 && !s.c2) { s.c2 = 1; G.snd.play('tink', { x: s.x0, y: s.y0, z: s.z0, vol: 1.4 }); } if (s.t > 1.35) { s.k = 2; s.c2 = 0; s.x = s.x0; s.z = s.z0; s.y = s.y0 + 0.2; s.vy = 0; G.snd.play('crack', { x: s.x, y: s.y, z: s.z, rate: 1.9 }); } }
      else if (s.k === 2) { s.vy += 14 * dt; const dy = s.vy * dt; s.y -= dy; s.t += dt; this.wide(s.x, s.z); let n = 0; while (this.F(s.x, s.z) > s.y - 0.1 && n++ < 4) { s.x -= G2.x * 0.18; s.z -= G2.z * 0.18; } this.dirtyS = true; const low = s.y - 1.4, hit = hypot(s.x - p.x, s.z - p.z) < 0.95 && low < p.y + 1.7 && s.y > p.y + 0.3; if (hit) { G.hurt(G.god ? 0 : 14, 0, 0, 'stalactite'); if (this.on && !G.god) { this.slip = 0.3; this.sta = max(3, this.sta - 10); } p.shake = 0.9; } if (hit || n > 3 || s.y < s.y0 - 26) { s.k = 3; s.back = 160; G.snd.play('break', { x: s.x, y: s.y, z: s.z }); C.burst(s.x, s.y, s.z, 0xcdf4ff, 26, 3.4, 0.13); } }
      else if ((s.back -= dt) <= 0 && hypot(s.x0 - p.x, s.z0 - p.z) > 16) { s.k = 0; s.t = 0; this.dirtyS = true; }
    }
  }
  // ---------------------------------------------------------------- mains et camera
  pose(dt, p) {
    const { C } = this, { G } = C, H = C.hand, climb = this.on, held = this.held() && H.id === 'piolets' && !G.ride; H.rig.visible = !climb; this.duo.visible = climb || held; if (!this.duo.visible) return; const t = C.U.uTime.value, wob = this.sta < 26 && climb ? 0.012 : 0;
    for (const h of this.arms) { const b = h.g; if (!climb) { b.visible = h.s < 0; const run = p.ground ? hypot(p.vx, p.vz) : 0; b.position.set(-0.47 + sin(t * 5) * 0.006 * run, -0.5 + sin(t * 1.6) * 0.008 + abs(sin(t * 6)) * 0.006 * run, -0.86); b.rotation.set(0, 0, 0); h.h.rotation.set(-0.25, 0.35, 0.3); continue; }
      b.visible = true; const y = this.handY(h); if (h.t < 1) { h.t = min(1, h.t + dt / 0.3); const q = h.t, up = smooth(0, 0.55, q), st = smooth(0.55, 0.92, q); b.position.set(h.s * (0.34 - 0.03 * st), lerp(h.from, y + 0.16, up) - 0.16 * st, -0.66 - 0.24 * st + 0.1 * sin(up * PI)); h.h.rotation.set(0.75 * up * (1 - st) - 0.32 * st, h.s * 0.1, 0); if (h.snd && q > 0.8) { h.snd = 0; const g = this.g, a = this.a; G.snd.play('tink', { vol: 0.8, rate: 0.8 + Math.random() * 0.3 }); G.snd.play('rock', { vol: 0.28, rate: 1.7 }); const X = a.x - g.x * 0.15 - g.z * h.s * 0.35, Z = a.z - g.z * 0.15 + g.x * h.s * 0.35; C.burst(X, this.y + 1.75, Z, 0xdaf7ff, 6, 1.5, 0.055); } } else { b.position.set(h.s * 0.31 + sin(t * 31 + h.s) * wob, y + sin(t * 27) * wob, -0.9); h.h.rotation.set(-0.32, h.s * 0.1, 0); } }
  }
  env(dt) { const { C } = this; this.sway = damp(this.sway, 0, 5, dt); if (!this.on && abs(this.sway) < 0.01) return; if (C.G.mode === 'title') return; const c = C.camera, s = clamp(this.sway, -2, 2), g = this.g; c.rotation.z += s * 0.035; c.position.x -= g.z * s * 0.03; c.position.z += g.x * s * 0.03; c.position.y -= abs(s) * 0.018; c.updateMatrixWorld(); }
  gauges() { return this.on ? [{ id: 'souffle', n: 'Souffle', v: clamp(this.sta / 100), c: '#ffd34d', low: this.sta < 26 }] : []; }
  marks() { const { G, W } = this.C, L = []; if (G.stats.did.mur || G.stats.did.grimpe) for (const c of W.climbs || []) if (!G.stats.did['flanc_' + c.cave]) L.push([c.points[0][0], c.points[0][2], 'x', 'Voie de glace']); return L; }
}
