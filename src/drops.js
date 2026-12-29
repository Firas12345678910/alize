// Objets au sol : petit moteur de corps rigides (impulsions sequentielles, pas fixe 1/120, sommeil).
import * as THREE from 'three';
import { heightAt } from './world.js';
import { SPECIES } from './species.js';
import { dropModel, caveMat } from './models_flora.js';

const H = 1 / 120, GR = 9.81, MAX = 150, HARD = 190, LIFE = 900, SLOP = 0.004, ITER = 7, WAIT = 0.7, REACH = 1.5;
// rebond e, frottement mu, masse volumique rho (eau = 1), resistance au roulement rr
const MAT = { wood: { e: 0.24, mu: 0.6, rho: 0.62, rr: 0.14 }, nut: { e: 0.4, mu: 0.5, rho: 0.72, rr: 0.12 }, stone: { e: 0.16, mu: 0.72, rho: 2.6, rr: 0.12 }, metal: { e: 0.2, mu: 0.45, rho: 6, rr: 0.05 }, gem: { e: 0.32, mu: 0.42, rho: 3, rr: 0.05 }, soft: { e: 0.06, mu: 0.8, rho: 0.95, rr: 0.16 }, leaf: { e: 0, mu: 0.75, rho: 0.35, rr: 0.2, air: 1 }, glass: { e: 0.3, mu: 0.4, rho: 1.6, rr: 0.05 } };
const KIND = {}; for (const [k, v] of Object.entries({ wood: 'wood plank torch spear spear_iron harpoon axe_stone pick_stone canoe resin campfire workbench chest bed garden collector wall window doorway floor stairs roof palisade foundation boat', nut: 'coconut', stone: 'stone coal copper_ore iron_ore gold_ore silver_ore sulfur stone_foundation stone_wall furnace', metal: 'iron copper gold silver axe_iron pick_iron axe_copper pick_copper machete compass lantern bomb', gem: 'quartz ruby sapphire jade amber obsidian axe_obsidian pick_obsidian amulet_jade amulet_ruby amulet_sapphire amulet_amber tooth shell', leaf: 'leaf fiber feather', glass: 'venom antidote' })) for (const id of v.split(' ')) KIND[id] = k;
const ROUND = { wood: { r: 0.107, L: 0.27 }, coconut: { r: 0.13, L: 0 }, berry: null };
const DIRS = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) DIRS.push([x, y, z]); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) DIRS.push([0, 1, 2].map((k) => (k === i ? s : 0)));
const mk = () => ({ a: null, b: null, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, nx: 0, ny: 1, nz: 0, tx: 1, ty: 0, tz: 0, ux: 0, uy: 0, uz: 1, d: 0, kn: 0, kt: 0, ku: 0, jn: 0, jt: 0, ju: 0, vt: 0, mu: 0.5, r: 0, jp: 0 });
const O = { nx: 0, ny: 1, nz: 0 }, tv = [0, 0, 0], MX = new THREE.Matrix4(), VP = new THREE.Vector3(), VQ = new THREE.Quaternion(), VS = new THREE.Vector3(), rnd = (a) => (Math.random() * 2 - 1) * a;
const mulI = (b, x, y, z) => { const I = b.I; tv[0] = I[0] * x + I[1] * y + I[2] * z; tv[1] = I[1] * x + I[3] * y + I[4] * z; tv[2] = I[2] * x + I[4] * y + I[5] * z; };
const invK = (b, rx, ry, rz, nx, ny, nz) => { const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx; mulI(b, cx, cy, cz); return b.im + cx * tv[0] + cy * tv[1] + cz * tv[2]; };
const push = (b, rx, ry, rz, jx, jy, jz) => { b.vx += jx * b.im; b.vy += jy * b.im; b.vz += jz * b.im; mulI(b, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); b.wx += tv[0]; b.wy += tv[1]; b.wz += tv[2]; };
const pushP = (b, rx, ry, rz, jx, jy, jz) => { b.px += jx * b.im; b.py += jy * b.im; b.pz += jz * b.im; mulI(b, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx); b.ax += tv[0]; b.ay += tv[1]; b.az += tv[2]; };

export class Drops {
  constructor({ scene, contact, itemMesh, waterY = 0, wet = (x, z) => heightAt(x, z) < 0.25, obstacles = null }) {
    Object.assign(this, { scene, contact, itemMesh, waterY, wet, obstacles, list: [], onThud: null, t: 0, acc: 0, chk: 0 });
    this.shapes = {}; this.pools = {}; this.C = Array.from({ length: 900 }, mk); this.n = 0; this.awake = []; this.sparks();
  }
  // reflet discret sur les objets proches, pour les retrouver dans l'herbe haute
  sparks() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(NS), 1)); g.setDrawRange(0, 0);
    const u = { uTime: { value: 0 }, uH: { value: 360 } }, m = (this.spark = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: GLINT, fragmentShader: 'varying float vK; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.; if (q.x * q.y > .035 || max(q.x, q.y) > vK) discard; gl_FragColor = vec4(1., 1., .88, .95);\n#include <colorspace_fragment>\n}' }))); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 4; m.visible = false;
    m.onBeforeRender = (r) => { const t = r.getRenderTarget(); u.uH.value = t ? t.height : r.getDrawingBufferSize(V2).y; }; this.st = 0; this.scene.add(m);
  }
  glint(dt, p) {
    const m = this.spark; m.material.uniforms.uTime.value = this.t; if ((this.st -= dt) > 0) return; this.st = 0.15; let n = 0; const P = m.geometry.attributes.position, K = m.geometry.attributes.aP;
    if (p) for (const b of this.list) { if (n >= NS) break; if (b.suck || b.wait > 0 || Math.abs(b.x - p.x) > 13 || Math.abs(b.z - p.z) > 13 || Math.abs(b.y - p.y) > 8) continue; P.setXYZ(n, b.x, b.y + Math.min(0.42, b.s.rad * 0.5 + 0.22), b.z); K.setX(n++, (b.x * 7.13 + b.z * 3.71) % 1); }
    m.visible = n > 0; m.geometry.setDrawRange(0, n); P.needsUpdate = K.needsUpdate = true;
  }
  // ---- formes : points de contact dans le repere du corps, arrondi rho
  shape(id) {
    if (this.shapes[id]) return this.shapes[id];
    let parts, k = 1; const m = dropModel(id);
    if (m) parts = m.bake().map(({ mat, geo }) => ({ mat, geo }));
    else { let o = this.itemMesh(id); if (o.bake) o = o.group(false); o.updateMatrixWorld(true); parts = []; o.traverse((q) => { if (q.isMesh && q.geometry && q.visible) parts.push({ mat: q.material, geo: q.geometry.clone().applyMatrix4(q.matrixWorld), own: 1 }); }); const f = id.startsWith('fish_') && SPECIES[id.slice(5)]; const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); } const s = box.getSize(VS), big = Math.max(s.x, s.y, s.z) || 1; k = f ? Math.min(1.3, Math.max(0.3, f.len)) / big : (/^(axe|pick|spear|machete)/.test(id) ? 0.75 : 0.42) * Math.min(1.3, big) / big; }
    const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); } const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k), s = box.getSize(new THREE.Vector3()).multiplyScalar(k * 0.5), mat = KIND[id] || 'soft', mt = MAT[mat], R = ROUND[id], hx = Math.max(0.02, s.x), hy = Math.max(0.012, s.y), hz = Math.max(0.012, s.z), pts = [];
    let rho = 0, im, ix, iy, iz, cr, hl; const vol = 8 * hx * hy * hz * 0.6, ms = Math.max(0.05, Math.min(9, vol * mt.rho * 1000));
    if (R) { rho = R.r; if (R.L) for (const x of [-R.L, 0, R.L]) pts.push([x, 0, 0]); else pts.push([0, 0, 0]); const L = R.L * 2 + rho; ix = 0.5 * ms * rho * rho; iy = iz = R.L ? ms * ((L * L) / 12 + (rho * rho) / 4) : 0.4 * ms * rho * rho; if (!R.L) ix = iy; cr = rho; hl = R.L; }
    else { for (const d of DIRS) { let best = -1e9, bx = 0, by = 0, bz = 0; for (const p of parts) { const q = p.geo.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i) * k - c.x, y = q.getY(i) * k - c.y, z = q.getZ(i) * k - c.z, v = (d[0] * x) / hx + (d[1] * y) / hy + (d[2] * z) / hz; if (v > best) { best = v; bx = x; by = y; bz = z; } } } if (!pts.some((p) => Math.hypot(p[0] - bx, p[1] - by, p[2] - bz) < 0.018)) pts.push([bx, by, bz]); }
      const mn = Math.min(hx, hy, hz), md = hx + hy + hz - mn - Math.max(hx, hy, hz); if (mn < md * 0.35) for (const w of [-1, 1]) pts.push(hy === mn ? [0, hy * w, 0] : hz === mn ? [0, 0, hz * w] : [hx * w, 0, 0]); // plaque : le milieu touche aussi
      const f = ms / 3; ix = f * (hy * hy + hz * hz); iy = f * (hx * hx + hz * hz); iz = f * (hx * hx + hy * hy); const mx = Math.max(hx, hy, hz); cr = Math.max(0.03, Math.min(mx, Math.cbrt(hx * hy * hz) * 0.85)); hl = hx === mx ? Math.max(0, hx - cr) * 0.9 : 0; const lo = ms * 0.0006; ix = Math.max(ix, lo); iy = Math.max(iy, lo); iz = Math.max(iz, lo); }
    im = 1 / ms; const P = new Float64Array(pts.flat()), rad = Math.max(...pts.map((p) => Math.hypot(...p))) + rho, fr = Math.max(0.035, rho || Math.min(hx, hy, hz));
    const fl = R ? [...pts.flat()] : [-hx * 0.75, 0, 0, hx * 0.75, 0, 0, 0, 0, -hz * 0.75, 0, 0, hz * 0.75], normal = hy <= hx && hy <= hz ? 1 : hz <= hx ? 2 : 0;
    return (this.shapes[id] = { ...mt, mt, rho0: mt.rho, id, parts, k, c, P, np: pts.length, rho, im, i: [1 / ix, 1 / iy, 1 / iz], cr, hl, rad, mat, fl: new Float64Array(fl), fr, hx, hy, hz, thin: normal, pair: mat !== 'leaf', fish: id.startsWith('fish_') && id !== 'fish_cooked' });
  }
  pool(id) { let p = this.pools[id]; if (!p) { p = this.pools[id] = { id, s: this.shape(id), list: [], cap: 0, meshes: [], dirty: true }; } return p; }
  grow(p, n) { for (const m of p.meshes) { this.scene.remove(m); m.dispose(); } p.cap = Math.max(16, n * 2); p.meshes = p.s.parts.map(({ mat, geo }) => { const m = new THREE.InstancedMesh(geo, caveMat(mat), p.cap); m.castShadow = p.id !== 'fiber'; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); return m; }); }
  // ---- apparition : petits nombres = objets separes, 8 corps au plus par lot
  spawn(id, n = 1, pos, vel = null, o = {}) {
    if (n < 1) return; const k = o.d != null ? n : Math.min(n, 8), s = this.shape(id); let left = n;
    for (let i = 0; i < k; i++) { const q = Math.round(left / (k - i)); left -= q; const a = i * 2.4 + Math.random(), sp = k > 1 ? s.cr * 0.9 + 0.06 * Math.sqrt(i) : 0, j = k > 1 ? 1 : 0.25; this.body(s, q, pos.x + Math.cos(a) * sp, pos.y + (k > 1 ? i * 0.05 : 0), pos.z + Math.sin(a) * sp, (vel?.x || 0) + Math.cos(a) * j * (0.5 + Math.random()), (vel?.y || 0) + Math.random() * j, (vel?.z || 0) + Math.sin(a) * j * (0.5 + Math.random()), o); }
    if (this.list.length > MAX) this.squeeze();
  }
  // lot de Flora : garde l'orientation (q) et la rotation (w) du troncon
  spawnLot(l) { this.spawn(l.id, l.n, l, { x: l.vx || 0, y: l.vy || 0, z: l.vz || 0 }, l); }
  body(s, n, x, y, z, vx, vy, vz, o) {
    const b = { id: s.id, n, d: o.d, s, x, y, z, vx, vy, vz, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, I: new Float64Array(6), R: new Float64Array(9), im: s.im, px: 0, py: 0, pz: 0, ax: 0, ay: 0, az: 0, ox: x, oy: y, oz: z, oqx: 0, oqy: 0, oqz: 0, oqw: 1, hx: 0, hy: 1, hz: 0, age: o.age || 0, wait: o.wait ?? WAIT, still: 0, up: 0, sleep: !!o.sleep, suck: 0, no: false, onB: false, thud: 0, wetf: 0, hitN: 0, flop: s.fish && !o.sleep ? 5 : 0, near: null, nt: 0, scale: 1 + Math.min(0.45, Math.log2(n) * 0.13) };
    if (o.q) { [b.qx, b.qy, b.qz, b.qw] = o.q; } else { VQ.set(rnd(1), rnd(1), rnd(1), rnd(1)).normalize(); if (s.id === 'wood') VQ.setFromAxisAngle(VS.set(0, 1, 0), Math.random() * 6.28); b.qx = VQ.x; b.qy = VQ.y; b.qz = VQ.z; b.qw = VQ.w; }
    b.oqx = b.qx; b.oqy = b.qy; b.oqz = b.qz; b.oqw = b.qw; if (o.w) { b.wx = o.w[0]; b.wy = o.w[1]; b.wz = o.w[2]; } else if (!o.sleep) { const w = s.id === 'wood' ? 1.6 : 5; b.wx = rnd(w); b.wy = rnd(w); b.wz = rnd(w); }
    for (let i = 0; i < 8 && !o.sleep; i++) { const p = this.contact(b.x, b.y, b.z, O); if (!(p > 0)) break; const e = p + 0.03; b.x += O.nx * e; b.y += O.ny * e; b.z += O.nz * e; } b.ox = b.x; b.oy = b.y; b.oz = b.z;
    this.frame(b); this.list.push(b); const p = this.pool(s.id); p.list.push(b); p.dirty = true; return b;
  }
  drop(b) { const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1); const p = this.pools[b.id]; p.list.splice(p.list.indexOf(b), 1); p.dirty = true; b.gone = true; this.wake(b.x, b.y, b.z, 1.1); }
  wake(x, y, z, r) { for (const b of this.list) if (b.sleep && Math.abs(b.x - x) < r && Math.abs(b.z - z) < r && Math.abs(b.y - y) < r + 0.5) { b.sleep = false; b.still = 0; } }
  clear() { this.list.length = 0; for (const p of Object.values(this.pools)) { p.list.length = 0; p.dirty = true; } this.draw(1); }
  dispose() { this.clear(); for (const p of Object.values(this.pools)) for (const m of p.meshes) { this.scene.remove(m); m.dispose(); } this.pools = {}; this.scene.remove(this.spark); this.spark.geometry.dispose(); this.spark.material.dispose(); }
  // trop de corps : les plus vieux se regroupent avec un voisin identique
  squeeze() {
    for (let g = 0; this.list.length > MAX && g < 60; g++) { let a = null, best = null, bd = 1e9; for (const q of this.list) { if (q.d != null || q.suck) continue; let m = null, md = 144; for (const w of this.list) { if (w === q || w.id !== q.id || w.d != null || w.suck) continue; const d = (w.x - q.x) ** 2 + (w.y - q.y) ** 2 + (w.z - q.z) ** 2; if (d < md) { md = d; m = w; } } if (m && md - q.age * 0.2 < bd) { bd = md - q.age * 0.2; a = q; best = m; } if (m && md < 9 && q.age > 5) break; }
      if (!a) break; best.n += a.n; best.age = Math.min(a.age, best.age); best.scale = 1 + Math.min(0.45, Math.log2(best.n) * 0.13); this.pools[best.id].dirty = true; this.drop(a); }
    while (this.list.length > HARD) { let o = this.list[0]; for (const b of this.list) if (b.age > o.age) o = b; this.drop(o); }
  }
  toJSON() { const r = (v) => Math.round(v * 1000) / 1000; return this.list.map((b) => [b.id, b.n, r(b.x), r(b.y), r(b.z), r(b.qx), r(b.qy), r(b.qz), r(b.qw), b.d ?? null, Math.round(b.age)]); }
  load(L) { this.clear(); for (const [id, n, x, y, z, a, b, c, d, dur, age] of L || []) { let s; try { s = this.shape(id); } catch { continue; } const l = Math.hypot(a, b, c, d) || 1; this.body(s, n, x, y, z, 0, 0, 0, { q: [a / l, b / l, c / l, d / l], w: [0, 0, 0], d: dur ?? undefined, age, wait: 0.7, sleep: !(y < this.waterY + 0.3 && this.wet(x, z)) }); } this.draw(1); }

  // ---- boucle
  update(dt, player, take) {
    this.t += dt; const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; if (!b) continue; b.age += dt; if (b.age > LIFE) { this.drop(b); continue; } if (b.thud > 0) b.thud -= dt; if (b.wait > 0) b.wait -= dt;
      if (!player) { if (b.suck) this.unsuck(b); continue; } const dx = player.x - b.x, dz = player.z - b.z, dy = player.y + 0.8 - b.y, q = dx * dx + dz * dz;
      if (b.suck) { b.suck += dt / 0.2; if (b.suck >= 1) { const left = take ? take(b.id, b.n, b.d) : 0; if (left > 0) { b.n = left; b.scale = 1 + Math.min(0.45, Math.log2(left) * 0.13); this.unsuck(b); b.no = true; b.wait = 0.5; } else this.drop(b); } else this.pools[b.id].dirty = true; continue; }
      if (b.no) { if (q > 6.2 || (b.no = b.no === true ? 5 : b.no - dt) <= 0) b.no = false; continue; }
      if (b.wait <= 0 && q < REACH * REACH && dy > -1.5 && dy < 1.9 && (!this.claim || this.claim(b))) { b.suck = 1e-6; b.sleep = true; b.mx = b.x; b.my = b.y; b.mz = b.z; } }
    this.pl = player; this.glint(dt, player);
    // objets endormis dont le support a disparu (mur casse...)
    for (let k = 0; k < 4 && L.length; k++) { const b = L[this.chk++ % L.length]; if (b.sleep && !b.suck && !b.onB && !this.rests(b)) { b.sleep = false; b.still = 0; } }
    const A = this.awake; A.length = 0; for (const b of L) if (!b.sleep) A.push(b); if (A.length) { this.acc = Math.min(this.acc + dt, H * 7); while (this.acc >= H) { this.acc -= H; this.step(A); } } this.draw(this.acc / H);
  }
  unsuck(b) { b.suck = 0; b.x = b.ox = b.mx; b.y = b.oy = b.my; b.z = b.oz = b.mz; b.sleep = false; b.still = 0; this.pools[b.id].dirty = true; }
  rests(b) { const { P, np, rho } = b.s, R = b.R; for (let i = 0; i < np; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (this.contact(b.x + R[0] * x + R[1] * y + R[2] * z, b.y + R[3] * x + R[4] * y + R[5] * z - rho - 0.04, b.z + R[6] * x + R[7] * y + R[8] * z, O) > 0) return true; } return false; }
  frame(b) { // rotation et inertie inverse dans le monde
    const { qx: x, qy: y, qz: z, qw: w, R, I } = b, i = b.s.i; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
    I[0] = R[0] * R[0] * i[0] + R[1] * R[1] * i[1] + R[2] * R[2] * i[2]; I[1] = R[0] * R[3] * i[0] + R[1] * R[4] * i[1] + R[2] * R[5] * i[2]; I[2] = R[0] * R[6] * i[0] + R[1] * R[7] * i[1] + R[2] * R[8] * i[2]; I[3] = R[3] * R[3] * i[0] + R[4] * R[4] * i[1] + R[5] * R[5] * i[2]; I[4] = R[3] * R[6] * i[0] + R[4] * R[7] * i[1] + R[5] * R[8] * i[2]; I[5] = R[6] * R[6] * i[0] + R[7] * R[7] * i[1] + R[8] * R[8] * i[2];
  }
  add(a, b, rx, ry, rz, d, nx, ny, nz) {
    if (this.n >= this.C.length) return null; const c = this.C[this.n++]; c.a = a; c.b = b; c.rx = rx; c.ry = ry; c.rz = rz; c.d = d; c.nx = nx; c.ny = ny; c.nz = nz; c.jn = c.jt = c.ju = c.jp = 0; if (Math.abs(nx) < 0.7) { const l = Math.hypot(nz, ny); c.tx = 0; c.ty = nz / l; c.tz = -ny / l; } else { const l = Math.hypot(nx, nz) || 1; c.tx = -nz / l; c.ty = 0; c.tz = nx / l; }
    c.ux = ny * c.tz - nz * c.ty; c.uy = nz * c.tx - nx * c.tz; c.uz = nx * c.ty - ny * c.tx; return c;
  }
  ready(c) { const { a, b } = c; c.kn = invK(a, c.rx, c.ry, c.rz, c.nx, c.ny, c.nz); c.kt = invK(a, c.rx, c.ry, c.rz, c.tx, c.ty, c.tz); c.ku = invK(a, c.rx, c.ry, c.rz, c.ux, c.uy, c.uz); if (b) { c.kn += invK(b, c.sx, c.sy, c.sz, c.nx, c.ny, c.nz); c.kt += invK(b, c.sx, c.sy, c.sz, c.tx, c.ty, c.tz); c.ku += invK(b, c.sx, c.sy, c.sz, c.ux, c.uy, c.uz); } c.kn = 1 / c.kn; c.kt = 1 / c.kt; c.ku = 1 / c.ku; this.rel(c); const v = c.vx * c.nx + c.vy * c.ny + c.vz * c.nz; c.v0 = v; c.vt = v < -0.45 ? -c.e * v : 0; }
  rel(c) { const { a, b } = c; c.vx = a.vx + a.wy * c.rz - a.wz * c.ry; c.vy = a.vy + a.wz * c.rx - a.wx * c.rz; c.vz = a.vz + a.wx * c.ry - a.wy * c.rx; if (b) { c.vx -= b.vx + b.wy * c.sz - b.wz * c.sy; c.vy -= b.vy + b.wz * c.sx - b.wx * c.sz; c.vz -= b.vz + b.wx * c.sy - b.wy * c.sx; } }
  ground(b) { // points de contact contre le decor
    const s = b.s, { P, np, rho } = s, R = b.R, N = this.n;
    for (let i = 0; i < np; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], rx = R[0] * x + R[1] * y + R[2] * z, ry = R[3] * x + R[4] * y + R[5] * z, rz = R[6] * x + R[7] * y + R[8] * z;
      if (!rho) { const d = this.contact(b.x + rx, b.y + ry, b.z + rz, O); if (d > 0) { const c = this.add(b, null, rx, ry, rz, d, O.nx, O.ny, O.nz); if (!c) return; } continue; }
      let hx = b.hx, hy = b.hy, hz = b.hz, d = this.contact(b.x + rx - hx * rho, b.y + ry - hy * rho, b.z + rz - hz * rho, O);
      if (d > 0 && O.nx * hx + O.ny * hy + O.nz * hz < 0.996) { hx = O.nx; hy = O.ny; hz = O.nz; const e = this.contact(b.x + rx - hx * rho, b.y + ry - hy * rho, b.z + rz - hz * rho, O); if (e > 0) { b.hx = hx; b.hy = hy; b.hz = hz; d = e; } }
      if (d > 0 && !this.add(b, null, rx - O.nx * rho, ry - O.ny * rho, rz - O.nz * rho, d, O.nx, O.ny, O.nz)) return;
      if (d <= 0 && hy < 0.98) { d = this.contact(b.x + rx, b.y + ry - rho, b.z + rz, O); if (d > 0) { b.hx = O.nx; b.hy = O.ny; b.hz = O.nz; this.add(b, null, rx - O.nx * rho, ry - O.ny * rho, rz - O.nz * rho, d, O.nx, O.ny, O.nz); } else if (!i) { b.hx = b.hz = 0; b.hy = 1; } }
      const v = Math.hypot(b.vx, b.vy, b.vz); if (v > 0.6 && (b.vx * b.hx + b.vy * b.hy + b.vz * b.hz) / v > -0.8) { const k = rho / v, e = this.contact(b.x + rx + b.vx * k, b.y + ry + b.vy * k, b.z + rz + b.vz * k, O); if (e > 0 && O.nx * b.vx + O.ny * b.vy + O.nz * b.vz < 0) this.add(b, null, rx - O.nx * rho, ry - O.ny * rho, rz - O.nz * rho, Math.min(e, rho), O.nx, O.ny, O.nz); } }
    if (this.obstacles) { if ((b.nt -= H) <= 0) { b.nt = 0.25; b.near = this.obstacles(b.x, b.y, b.z); } if (b.near) for (const o of b.near) { const dx = b.x - o.x, dz = b.z - o.z, q = Math.hypot(dx, dz) || 1e-4, d = o.r + s.cr - q; if (d > 0 && b.y < o.y + o.h && b.y > o.y - 0.5) this.add(b, null, (-dx / q) * s.cr, 0, (-dz / q) * s.cr, Math.min(d, 0.1), dx / q, 0, dz / q); } }
    let hit = 0; for (let i = N; i < this.n; i++) { const c = this.C[i]; c.mu = s.mu; c.e = s.e; this.ready(c); if (-c.v0 > hit) { hit = -c.v0; b.tx = b.x + c.rx; b.ty = b.y + c.ry; b.tz = b.z + c.rz; } }
    if (hit > 0.9 && b.thud <= 0 && this.onThud) { b.thud = 0.14; this.onThud(hit, b.tx, b.ty, b.tz, s.mat); } b.hitN = this.n - N;
  }
  pair(a, b) { // capsules (axe x) ou spheres
    const s = a.s, t = b.s, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, m = s.cr + s.hl + t.cr + t.hl; if (dx * dx + dy * dy + dz * dz > m * m) return;
    const A = a.R, B = b.R, ax = A[0], ay = A[3], az = A[6], bx = B[0], by = B[3], bz = B[6], k = ax * bx + ay * by + az * bz, da = dx * ax + dy * ay + dz * az, db = dx * bx + dy * by + dz * bz, den = 1 - k * k; let u, v; const cl = (q, h) => (q < -h ? -h : q > h ? h : q);
    if (den < 0.02) { const sg = k < 0 ? -1 : 1, lo = Math.max(-s.hl, -da - t.hl), hi = Math.min(s.hl, -da + t.hl); u = lo <= hi ? (lo + hi) / 2 : -da > 0 ? s.hl : -s.hl; v = cl((u + da) * sg, t.hl); } else { u = cl((k * db - da) / den, s.hl); v = cl(db + u * k, t.hl); u = cl(v * k - da, s.hl); }
    let nx = dx + ax * u - bx * v, ny = dy + ay * u - by * v, nz = dz + az * u - bz * v, l = Math.hypot(nx, ny, nz); const d = s.cr + t.cr - l; if (d <= 0) return; if (l < 1e-5) { nx = 0; ny = 1; nz = 0; l = 1; } nx /= l; ny /= l; nz /= l;
    if (b.sleep) { const vn = a.vx * nx + a.vy * ny + a.vz * nz; if (vn < -0.35 || (d > 0.03 && !a.still)) { b.sleep = false; b.still = 0; b.ord = 1e9; } }
    const c = this.add(a, b.sleep ? null : b, ax * u - nx * s.cr, ay * u - ny * s.cr, az * u - nz * s.cr, d, nx, ny, nz); if (!c) return; c.sx = bx * v + nx * t.cr; c.sy = by * v + ny * t.cr; c.sz = bz * v + nz * t.cr; c.mu = Math.min(s.mu, t.mu) * 0.8; c.e = Math.min(s.e, t.e); this.ready(c); a.onB = b.onB = true;
    if (-c.v0 > 1.1 && a.thud <= 0 && this.onThud) { a.thud = b.thud = 0.14; this.onThud(-c.v0, a.x, a.y, a.z, s.mat); }
  }
  forces(b) {
    const s = b.s, R = b.R; b.vy -= GR * H; let wet = 0;
    if (b.y < this.waterY + s.rad && this.wet(b.x, b.z)) { const F = s.fl, n = F.length / 3, t = this.t, lift = Math.min(3.2, 1 / s.rho0) * GR * H / n; for (let i = 0; i < F.length; i += 3) { const x = F[i], y = F[i + 1], z = F[i + 2], rx = R[0] * x + R[1] * y + R[2] * z, ry = R[3] * x + R[4] * y + R[5] * z, rz = R[6] * x + R[7] * y + R[8] * z, X = b.x + rx, Z = b.z + rz, wy = this.waterY + 0.035 * Math.sin(t * 1.5 + X * 0.9 + Z * 0.3) + 0.025 * Math.sin(t * 1.13 + Z * 1.1), q = Math.min(1, Math.max(0, (wy - b.y - ry + s.fr) / (2 * s.fr))); if (!q) continue; wet += q / n; const v = b.vy + b.wz * rx - b.wx * rz; push(b, rx, ry, rz, 0, (lift * q - v * q * 3.2 * H / n) / b.im, 0); }
      if (wet) { const k = Math.exp(-(s.rho0 > 1.2 ? 2.6 : 1.5) * wet * H), w = Math.exp(-3 * wet * H); b.vx *= k; b.vy *= k; b.vz *= k; b.wx *= w; b.wy *= w; b.wz *= w; if (b.wetf < 0.2 && b.vy < -2 && this.onSplash) this.onSplash(b.x, b.z, -b.vy); } } b.wetf = wet;
    if (s.mt.air && wet < 0.3) { // feuille : trainee forte a plat, poussee vers le bord d'attaque -> elle plane et oscille
      const i = s.thin, nx = R[i], ny = R[3 + i], nz = R[6 + i], vn = b.vx * nx + b.vy * ny + b.vz * nz, k = Math.min(0.5, Math.abs(vn) * 3.4 * H), tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz, tl = Math.hypot(tx, ty, tz) || 1, a = Math.min(1, tl) * 0.035 / tl; push(b, tx * a, ty * a, tz * a, (-vn * k * nx) / b.im, (-vn * k * ny) / b.im, (-vn * k * nz) / b.im); const q = Math.exp(-0.35 * H), w = Math.exp(-2.6 * H); b.vx *= q; b.vy *= q; b.vz *= q; b.wx *= w; b.wy *= w; b.wz *= w; }
    if (b.flop > 0) { b.flop -= H; if (b.hitN && !wet && Math.random() < H * 3.2) { b.vy += 1.1 + Math.random() * 0.9; b.vx += rnd(0.5); b.vz += rnd(0.5); b.wx += rnd(7); b.wy += rnd(5); b.wz += rnd(7); b.still = 0; if (this.onFlop) this.onFlop(b.x, b.y, b.z); } }
    const w2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz; if (w2 > 900) { const k = 30 / Math.sqrt(w2); b.wx *= k; b.wy *= k; b.wz *= k; }
  }
  step(A) {
    const C = this.C, L = this.list; this.n = 0; for (let i = 0; i < A.length; i++) A[i].ord = i;
    for (const b of A) { if (b.gone) continue; b.ox = b.x; b.oy = b.y; b.oz = b.z; b.oqx = b.qx; b.oqy = b.qy; b.oqz = b.qz; b.oqw = b.qw; b.px = b.py = b.pz = b.ax = b.ay = b.az = 0; b.onB = false; this.frame(b); this.forces(b); }
    for (const b of A) if (!b.gone) this.ground(b);
    for (let i = 0; i < A.length; i++) { const a = A[i]; if (!a.s.pair || a.gone) continue; for (let j = 0; j < L.length; j++) { const b = L[j]; if (b === a || !b.s.pair || b.suck) continue; const dx = a.x - b.x; if (dx > 0.9 || dx < -0.9) continue; const dz = a.z - b.z; if (dz > 0.9 || dz < -0.9) continue; if (!b.sleep && b.ord < i) continue; this.pair(a, b); } }
    const n = this.n;
    for (let it = 0; it < ITER; it++) for (let i = 0; i < n; i++) { const c = C[i], { a, b } = c; this.rel(c);
      let j = (c.vt - (c.vx * c.nx + c.vy * c.ny + c.vz * c.nz)) * c.kn, o = c.jn; c.jn = Math.max(0, o + j); j = c.jn - o; if (j) { push(a, c.rx, c.ry, c.rz, j * c.nx, j * c.ny, j * c.nz); if (b) push(b, c.sx, c.sy, c.sz, -j * c.nx, -j * c.ny, -j * c.nz); this.rel(c); }
      const m = c.mu * c.jn; let p = -(c.vx * c.tx + c.vy * c.ty + c.vz * c.tz) * c.kt + c.jt, q = -(c.vx * c.ux + c.vy * c.uy + c.vz * c.uz) * c.ku + c.ju; const l = Math.hypot(p, q); if (l > m) { p *= m / l; q *= m / l; } const dp = p - c.jt, dq = q - c.ju; c.jt = p; c.ju = q; const jx = dp * c.tx + dq * c.ux, jy = dp * c.ty + dq * c.uy, jz = dp * c.tz + dq * c.uz; push(a, c.rx, c.ry, c.rz, jx, jy, jz); if (b) push(b, c.sx, c.sy, c.sz, -jx, -jy, -jz); }
    // resistance au roulement : l'herbe et le sable freinent d'autant plus que ca roule vite
    for (let i = 0; i < n; i++) { const c = C[i], b = c.a, w = Math.hypot(b.wx, b.wy, b.wz); if (w < 1e-4 || !c.jn) continue; mulI(b, b.wx / w, b.wy / w, b.wz / w); const k = Math.max(0, 1 - (c.jn * b.s.rr * (1 + 1.1 * w * (b.s.rho || b.s.cr)) * (b.s.rho || b.s.cr) * Math.hypot(tv[0], tv[1], tv[2])) / w); b.wx *= k; b.wy *= k; b.wz *= k; }
    // correction de position separee de la vitesse : pas d'energie ajoutee
    for (let it = 0; it < 3; it++) for (let i = 0; i < n; i++) { const c = C[i], { a, b } = c; let s = c.d - SLOP - ((a.px + a.ay * c.rz - a.az * c.ry) * c.nx + (a.py + a.az * c.rx - a.ax * c.rz) * c.ny + (a.pz + a.ax * c.ry - a.ay * c.rx) * c.nz); if (b) s += (b.px + b.ay * c.sz - b.az * c.sy) * c.nx + (b.py + b.az * c.sx - b.ax * c.sz) * c.ny + (b.pz + b.ax * c.sy - b.ay * c.sx) * c.nz; const o = c.jp; c.jp = Math.max(0, o + Math.min(0.05, s) * 0.25 * c.kn); const j = c.jp - o; if (!j) continue; pushP(a, c.rx, c.ry, c.rz, j * c.nx, j * c.ny, j * c.nz); if (b) pushP(b, c.sx, c.sy, c.sz, -j * c.nx, -j * c.ny, -j * c.nz); }
    for (const b of A) { if (b.gone) continue; const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz, w2 = b.wx * b.wx + b.wy * b.wy + b.wz * b.wz, r = b.s.rad, e = v2 + w2 * r * r;
      if (b.hitN || b.onB) { if (e < 0.05) { b.vx *= 0.97; b.vy *= 0.97; b.vz *= 0.97; b.wx *= 0.95; b.wy *= 0.95; b.wz *= 0.95; } b.up += H; b.still = e < (b.up > 6 ? 0.03 : 0.008) && b.flop <= 0 ? b.still + H : 0; } else { b.still = 0; if (b.wetf > 0.2) b.up = 0; }
      b.x += b.vx * H + b.px; b.y += b.vy * H + b.py; b.z += b.vz * H + b.pz; const wx = b.wx * H + b.ax, wy = b.wy * H + b.ay, wz = b.wz * H + b.az, { qx: x, qy: y, qz: z, qw: w } = b; b.qx += 0.5 * (wx * w + wy * z - wz * y); b.qy += 0.5 * (wy * w + wz * x - wx * z); b.qz += 0.5 * (wz * w + wx * y - wy * x); b.qw -= 0.5 * (wx * x + wy * y + wz * z); const l = 1 / Math.hypot(b.qx, b.qy, b.qz, b.qw); b.qx *= l; b.qy *= l; b.qz *= l; b.qw *= l;
      if (b.still > 0.35) { b.sleep = true; b.up = 0; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.ox = b.x; b.oy = b.y; b.oz = b.z; b.oqx = b.qx; b.oqy = b.qy; b.oqz = b.qz; b.oqw = b.qw; this.frame(b); this.pools[b.id].dirty = true; } if (b.y < -60) this.drop(b); }
    if (this.awake.some(gone)) { let k = 0; for (const b of A) if (!b.sleep && !b.gone) A[k++] = b; A.length = k; }
  }
  // ---- affichage, interpole entre deux pas
  draw(f) {
    for (const id in this.pools) { const p = this.pools[id]; let live = p.dirty; if (!live) for (const b of p.list) if (!b.sleep) { live = true; break; } if (!live) continue; p.dirty = false; const n = p.list.length, s = p.s; if (n > p.cap) this.grow(p, n); if (!p.cap) continue;
      for (let i = 0; i < n; i++) { const b = p.list[i], u = b.sleep ? 1 : f; let k = s.k * b.scale; if (b.age > LIFE - 2) k *= Math.max(0.01, (LIFE - b.age) / 2); VP.set(b.ox + (b.x - b.ox) * u, b.oy + (b.y - b.oy) * u, b.oz + (b.z - b.oz) * u); const g = b.qx * b.oqx + b.qy * b.oqy + b.qz * b.oqz + b.qw * b.oqw < 0 ? -1 : 1; VQ.set(b.oqx * g + (b.qx - b.oqx * g) * u, b.oqy * g + (b.qy - b.oqy * g) * u, b.oqz * g + (b.qz - b.oqz * g) * u, b.oqw * g + (b.qw - b.oqw * g) * u).normalize();
        if (b.suck && this.pl) { const t = Math.min(1, b.suck), e = t * t; VP.x += (this.pl.x - VP.x) * e; VP.y += (this.pl.y + 0.95 - VP.y) * e + Math.sin(t * 3.14) * 0.12; VP.z += (this.pl.z - VP.z) * e; k *= 1 - e * 0.65; }
        MX.compose(VP, VQ, VS.set(k, k, k)); if (s.c.x || s.c.y || s.c.z) { const e = MX.elements, x = s.c.x / s.k, y = s.c.y / s.k, z = s.c.z / s.k; e[12] -= e[0] * x + e[4] * y + e[8] * z; e[13] -= e[1] * x + e[5] * y + e[9] * z; e[14] -= e[2] * x + e[6] * y + e[10] * z; } for (const m of p.meshes) MX.toArray(m.instanceMatrix.array, i * 16); }
      for (const m of p.meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } }
  }
}
const NS = 96, V2 = new THREE.Vector2(), GLINT = `attribute float aP; uniform float uTime, uH; varying float vK; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); float d = -p.z, t = fract(uTime * .42 + abs(aP)); vK = smoothstep(0., .09, t) * smoothstep(.24, .09, t) * smoothstep(13., 9., d); gl_Position = projectionMatrix * p; gl_PointSize = clamp(.3 * projectionMatrix[1][1] * uH * .5 / d, 5., 40.); if (vK < .05) gl_Position = vec4(2., 2., 2., 1.); }`;
const gone = (b) => b.sleep || b.gone;
