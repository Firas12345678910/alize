// Ile Rouge : la chaleur monte, l'eau des oasis la fait tomber. Certaines oasis sont des mirages, d'autres cachent des scorpions.
import * as THREE from 'three';
import { M, Model, floraModels } from '../models.js';
import { floraModels2, uni, uniMaterial, tube } from '../models_flora.js';
import { Lieu, c, skull, rib } from '../models_places.js';
import { biomeAt, U } from '../world.js';
import { rng, smooth, damp, clamp } from '../util.js';
import { NOISE, airHaze, ringOnGround, relief, trailNear, doorsOf, walkable, grid } from './desert_air.js';

const FULL = 240, POOL = 3.1, CLEAR = 7.5; // secondes pour remplir la jauge au soleil de midi, rayon du bassin, rayon sans cactus
const ROLE = { eau: 'Oasis', mirage: 'Mirage', nid: 'Oasis aux scorpions' }, TINT = { eau: '#3ec7f0', mirage: '#ffffff', nid: '#ff6b52' };

export const models = { cheche: () => { const m = new Model(), S = 0.62, R = [[0, 0, 0.4], [0.02, 0.17, 0.34], [-0.02, 0.32, 0.25]].map((q) => q.map((v) => v * S)); for (const [x, y, r] of R) m.add(M.cloth, new THREE.TorusGeometry(r, 0.13 * S, 6, 12), x, y - 0.12 * S, 0, 1.45, 0, 0.1); m.ico(M.cloth, 0.24 * S, 1, 3, 0, 0.3 * S, 0, 1, 0.7, 1, 0.1); m.add(M.cloth, tube([[0.34, -0.1, 0.1], [0.46, -0.3, 0.16], [0.4, -0.56, 0.12]].map((q) => q.map((v) => v * S)), [0.07, 0.08, 0.06], 6, { flat: 0.4 })); m.box(M.gold, 0.3, 0.035, 0.035, 0, 0.01, 0.3); return m; } };

// ---- emplacements : 7 bassins et l'oasis d'origine, les memes pour une graine donnee
let plan = null;
function layout(W) {
  if (plan && plan.v === W.version && plan.seed === W.seed) return plan.L;
  const r = rng((W.seed ^ 0x0a515) >>> 0), ok = walkable('desert'), doors = doorsOf('desert'), P = W.places.filter((p) => p.island === 'desert'), K = W.lakes.find((l) => l.island === 'desert'), L0 = W.landings.desert, home = P.find((p) => p.kind === 'oasis'), I = W.islands.find((i) => i.id === 'desert');
  const all = grid('desert', 2, 9), land = grid('desert', 6, 3).filter(([x, z]) => ok(x, z)); let C = [];
  for (const lim of [0.45, 0.7, 1, 1.4]) { C = all.filter(([x, z]) => ok(x, z) && Math.hypot(x - L0[0], z - L0[1]) > 15 && P.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + 7.5) && doors.every((e) => Math.hypot(e.x - x, e.z - z) > 12) && (!K || Math.hypot(K.x - x, K.z - z) > K.r + 9) && trailNear(x, z, POOL + 0.9) < 0.3).map(([x, z]) => { const [a, b] = relief(x, z, POOL + 0.4); return { x, z, lo: a, hi: b }; }).filter((q) => q.hi - q.lo < lim && q.lo > 0.45); if (C.length > 60) break; }
  const L = home ? [{ x: home.x, z: home.z, role: 'eau', old: 1, y: home.y }] : [], far = (q, m) => L.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > m);
  // les vraies eaux d'abord : chacune la ou le point le plus eloigne de l'eau est le mieux servi
  const wet = (o) => o.role !== 'mirage', worst = (q) => { let s = 0, m = 0; for (const [x, z] of land) { let d = Math.hypot(q.x - x, q.z - z); for (const o of L) if (wet(o)) d = Math.min(d, Math.hypot(o.x - x, o.z - z)); s += d; if (d > m) m = d; } return m + (s / land.length) * 1.5; };
  const put = (role, gap, score) => { let b = null, bs = 1e9; for (const g of [gap, gap * 0.8, gap * 0.62]) { for (const q of C) { if (!far(q, g)) continue; const v = score(q) + r() * 7; if (v < bs) { bs = v; b = q; } } if (b) break; } if (b) L.push({ ...b, role }); return !!b; };
  put('eau', 34, worst); put('eau', 34, worst); put('nid', 30, worst); put('nid', 30, (q) => Math.hypot(q.x - I.x, q.z - I.z) * 0.1); for (let i = 0; i < 3; i++) put('mirage', 26, (q) => Math.min(...L.filter((o) => o.role === 'mirage').map((o) => Math.hypot(o.x - q.x, o.z - q.z)), 60) * -0.3);
  L.forEach((o, i) => { o.i = i; if (!o.old) o.y = o.hi + 0.13; }); plan = { v: W.version, seed: W.seed, L }; return L;
}
export const spots = (W) => layout(W).filter((o) => !o.old).map((o) => [o.x, o.z, CLEAR]);

function build(o, seed, heightAt) { // vegetation et berge d'une oasis, un seul maillage ; renvoie aussi les troncs
  const m = new Lieu(), q = rng(seed), P = floraModels().palm, F = floraModels2(), palms = [], g = (x, z) => heightAt(o.x + x, o.z + z) - o.y, wob = (a, i) => (Math.sin(a * 3 + seed) * 0.07 + Math.sin(a * 5 + seed * 2) * 0.05) * (i ? 1 : 0.6);
  const up = (h) => h - o.y; m.add(c('grain', 0xb87a48), ringOnGround(o.x, o.z, [[POOL * 0.62, (h) => up(h) - 0.05], [POOL * 0.96, (h) => Math.max(up(h) + 0.02, -0.12)], [POOL * 1.1, () => 0.1]], 22, wob)); m.add(c('snow', 0x8fbf4a), ringOnGround(o.x, o.z, [[POOL * 1.1, () => 0.1], [POOL * 1.32, (h) => Math.max(0.05, up(h) + 0.08)], [POOL * 1.72, (h) => up(h) - 0.08]], 22, wob));
  const n = 4 + (q() * 2 | 0), a0 = q() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 5 + q() * 0.6, R = POOL * 1.5 + q() * 1.5, x = Math.cos(a) * R, z = Math.sin(a) * R, s = 0.85 + q() * 0.4; m.put(P[(q() * 3) | 0], x, g(x, z) - 0.15, z, q() * 6.28, s); palms.push([o.x + x, o.z + z, heightAt(o.x + x, o.z + z), s]); }
  for (let i = 0; i < 9; i++) { const a = q() * 6.28, R = POOL * (1.02 + q() * 0.2); m.put(F.reed[0], Math.cos(a) * R, 0, Math.sin(a) * R, q() * 3, 0.7 + q() * 0.4); } for (let i = 0; i < 12; i++) { const a = q() * 6.28, R = POOL * (1.35 + q() * 0.75), x = Math.cos(a) * R, z = Math.sin(a) * R; m.put(i % 3 ? floraModels().fern[0] : F.agave[i % 2], x, g(x, z) - 0.04, z, q() * 3, 0.7 + q() * 0.5); }
  for (let i = 0; i < 4; i++) { const a = q() * 6.28, R = POOL * 1.2; m.rock(c('rock', 0xd98a58), Math.cos(a) * R, 0.1, Math.sin(a) * R, 0.28 + q() * 0.28, i + 1, { det: 1 }); }
  if (o.role === 'nid') { const a = a0 + 5.6, x = Math.cos(a) * 5.2, z = Math.sin(a) * 5.2; skull(m, x, g(x, z) - 0.1, z, 0.8, a); for (let i = 0; i < 3; i++) { const b = new Lieu(); rib(b, c('bone'), 0, 0, 0.75 - i * 0.12, 0.55, 0.05); const X = x + Math.cos(a + 1.2) * (0.9 + i * 0.45), Z = z + Math.sin(a + 1.2) * (0.9 + i * 0.45); m.put(b, X, g(X, Z) - 0.1, Z, a, 1); } }
  return { model: m, palms };
}
/** Copie de la matiere des plantes, qui tremble puis se defait en gros pixels. */
function mirageMat(vis) { const b = uniMaterial().mat, m = b.clone(); m.onBeforeCompile = (s) => { b.onBeforeCompile(s); s.uniforms.uVis = vis; s.vertexShader = 'varying vec3 vWm; uniform float uVis;\n' + s.vertexShader.replace('#include <project_vertex>', 'vWm = (modelMatrix*vec4(transformed, 1.)).xyz; { float w = .05 + .5*(1. - uVis); transformed.x += sin(uTime*4.6 + vWm.y*2.7)*w; transformed.z += sin(uTime*3.7 + vWm.y*3.4 + 1.)*w*.7; transformed.y += sin(uTime*2.3)*.04 + (1. - uVis)*vWm.y*.12; }\n#include <project_vertex>'); s.fragmentShader = 'varying vec3 vWm; uniform float uVis;\n' + NOISE + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (h2(floor(vec2(vWm.x + vWm.z*.7, vWm.y)*7.)) > uVis) discard;'); }; m.customProgramCacheKey = () => 'uniMirage'; return m; }
function waterMat(vis) { const m = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.86 }); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uVis = vis; s.vertexShader = 'varying vec3 vQ; varying float vE; attribute float aE;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vQ = (modelMatrix*vec4(position, 1.)).xyz; vE = aE;');
  s.fragmentShader = 'varying vec3 vQ; varying float vE; uniform float uTime, uVis;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `vec2 q = floor(vQ.xz*9.)/9.; if (h2(q*3.1) > uVis) discard; float w = n2(q*1.5 + vec2(uTime*.35, uTime*.2)), w2 = n2(q*3.3 - uTime*.45), e = vE + (w2 - .5)*.16;
    vec3 k = mix(G(vec3(.05,.52,.62)), G(vec3(.24,.80,.80)), floor((e*.75 + w*.4)*4.)/4.); k = mix(k, G(vec3(.62,.97,.92)), step(.60, w*.55 + w2*.45)); k = mix(k, G(vec3(.93,1.,.96)), step(.93, e + .03*sin(uTime*1.6))); diffuseColor.rgb = k;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb*.12;'); }; m.customProgramCacheKey = () => 'bassin'; return m; }
const discGeo = (() => { let g = null; return () => { if (g) return g; g = new THREE.CircleGeometry(POOL * 1.08, 20).rotateX(-Math.PI / 2); const p = g.attributes.position, e = new Float32Array(p.count); for (let i = 0; i < p.count; i++) e[i] = Math.hypot(p.getX(i), p.getZ(i)) / (POOL * 1.08); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); return g; }; })();
const BIRDS = 5;

export class Desert {
  constructor(C) {
    this.C = C; this.heat = 0; this.L = []; this.root = new THREE.Group(); C.scene.add(this.root); this.haze = airHaze(C.scene); this.raw = 3; this.shade = false; this.sT = 0; this.beat = 1; this.msgT = 0; this.sip = 0; this.gz = [{ id: 'chaleur', n: 'Chaleur', v: 0, c: '#ff8a3a', low: false }]; this.none = []; this.mod = { thirst: 1, speed: 1 }; this.Tg = []; this.S = {};
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.2, 0.62, 0.02, 0.05, 0, 0, 0.16, -0.62, 0.02, 0.05, 0, 0, -0.2], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3));
    this.birds = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: U.uTime, uL: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'uniform float uT; varying float vA; void main(){ vec3 p = position; float f = instanceMatrix[3].y; p.y += abs(p.x)*sin(uT*9. + f*7.)*.55; vA = abs(p.x); gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(p, 1.); }', fragmentShader: 'varying float vA; uniform vec3 uL; void main(){ gl_FragColor = vec4(mix(vec3(.16,.12,.14), vec3(.92,.88,.80), step(.40, vA))*uL, 1.); }' }), 40); this.birds.frustumCulled = false; this.birds.layers.set(1); this.birds.count = 0; C.scene.add(this.birds); this.O = new THREE.Object3D(); this.O.rotation.order = 'YXZ';
    const d = (this.fx = document.createElement('div')); d.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 42%,#ff8a2a55 70%,#d9430fd0 100%)'; C.ui.root.querySelector('.hud').prepend(d);
  }
  // ---- monde
  place() {
    const { W, heightAt, obstacles } = this.C; this.root.traverse((o) => { if (o.isMesh && o.geometry !== discGeo()) o.geometry.dispose(); }); for (const o of this.L) if (o.role === 'mirage') { o.mm.dispose(); o.wm.dispose(); } this.root.clear(); this.wm ??= waterMat({ value: 1 });
    this.L = layout(W).map((q) => ({ ...q, known: 0, left: -1, bug: [], vis: { value: 1 }, gone: 0, palms: [] })); this.lake = W.lakes.find((l) => l.island === 'desert'); this.isle = W.islands.find((i) => i.id === 'desert');
    for (const o of this.L) { if (o.old) { const e = this.C.places?.list.find((l) => l.id === 'desert_oasis'), w = e || o, y = e?.yaw || 0; o.px = w.x - 0.6 * Math.cos(y) + 1.4 * Math.sin(y); o.pz = w.z + 0.6 * Math.sin(y) + 1.4 * Math.cos(y); o.y = (w.y ?? o.y) + 0.07; continue; }
      o.px = o.x; o.pz = o.z; const mir = o.role === 'mirage', { model, palms } = build(o, W.seed * 7 + o.i, heightAt), g = new THREE.Group(); o.palms = palms; if (mir) { o.mm = mirageMat(o.vis); o.wm = waterMat(o.vis); }
      for (const b of uni(model)) { const k = new THREE.Mesh(b.geo, mir ? o.mm : b.mat); if (!mir) { k.castShadow = true; if (b.depth) k.customDepthMaterial = b.depth; } k.receiveShadow = true; o.mesh = k; g.add(k); } const w = new THREE.Mesh(discGeo(), mir ? o.wm : this.wm); w.renderOrder = 1; w.receiveShadow = true; g.add(w); g.position.set(o.x, o.y, o.z); g.updateMatrixWorld(true); this.root.add(g); o.g = g;
      if (!mir) for (const [x, z, y, s] of palms) obstacles.push({ x, y: y - 1, z, r: 0.3 * s, h: 6 }); }
  }
  reset() { this.heat = 0; this.beat = 1; for (const o of this.L) { o.known = 0; o.left = -1; o.bug.length = 0; o.gone = 0; o.sprung = 0; o.vis.value = 1; } this.S = {}; this.w60 = this.w85 = 0; }
  save() { return { h: +this.heat.toFixed(3), s: this.S, o: this.L.map((o) => [o.role, o.known, o.left, Math.round(o.x), Math.round(o.z)]) }; }
  load(s) { if (!s) return; this.heat = s.h || 0; this.S = s.s || {}; (s.o || []).forEach(([role, k, left, x, z], i) => { const o = this.L[i]; if (o && o.role === role && Math.hypot(o.x - x, o.z - z) < 3) { o.known = k; o.left = left; } }); }
  respawn() { this.heat = 0; this.w60 = this.w85 = 0; for (const o of this.L) o.bug.length = 0; }
  // ---- eau et ombre
  water(p) { // 2 : eau douce, 1 : mer
    for (const o of this.L) if (o.role !== 'mirage' && Math.abs(p.y - o.y) < 2 && Math.hypot(p.x - o.px, p.z - o.pz) < POOL * (o.old ? 1.1 : 1)) return 2; const h = this.C.heightAt(p.x, p.z); if (h > -0.3 || p.y > 0.2) return 0; const K = this.lake; return K && Math.hypot(p.x - K.x, p.z - K.z) < K.r + 6 ? 2 : 1; }
  inShade(p) { const s = this.C.env.sunDir, H = this.C.heightAt, y = p.y + 1.5; if (s.y < 0.05) return true; for (let t = 1; t < 46; t += t < 12 ? 0.8 : 2) if (H(p.x + s.x * t, p.z + s.z * t) > y + s.y * t) return true; const o = this.O.position.set(p.x, y, p.z), d = this.C.env.sunDir, b = this.C.builds.ray(o, d, 14); if (b) return true;
    const can = (x, z, y0, h, r) => { const k = Math.max(0, y0 + h - y) / s.y; return Math.hypot(x - s.x * k - p.x, z - s.z * k - p.z) < r; }; for (const e of this.C.flora.near(p.x, p.z, 9)) if (e.alive !== false && (e.t === 'palm' || e.t === 'tree' || e.t === 'hoodoo') && can(e.x, e.z, e.y, e.t === 'hoodoo' ? 1.5 : 4.4 * (e.s || 1), e.t === 'hoodoo' ? 1.1 : 2.1)) return true; for (const q of this.L) if (q.role !== 'mirage') for (const [x, z, h, S] of q.palms) if (Math.abs(x - p.x) < 9 && Math.abs(z - p.z) < 9 && can(x, z, h, 5 * S, 2.2)) return true; return false; }
  /** Variation de la jauge par seconde, et limite basse atteinte en se rafraichissant. */
  rate(p) { if (this.at !== 'desert' || this.C.G.ride) return [-1 / 45, 0]; const w = this.water(p); if (w === 2) return [-1 / 9, 0]; if (w === 1) return [this.heat > 0.4 ? -1 / 30 : 0, 0.4]; if (p.inCave) return [-1 / 60, 0]; const sun = smooth(0.03, 0.72, this.C.env.sunDir.y) * clamp(this.raw / 2.6); if (sun < 0.12) return [-1 / 100, 0]; if (this.shade) return [this.heat > 0.3 ? -1 / 260 : sun / FULL / 6, 0]; return [(sun / FULL) * (p.run ? 1.35 : 1) * (this.C.G.has('cheche') ? 0.62 : 1), 0]; }
  update(dt, p) {
    const { C } = this, G = C.G; this.at = biomeAt(p.x, p.z); this.sip -= dt; const on = this.at === 'desert', near = Math.hypot(p.x - this.isle.x, p.z - this.isle.z) < 230; if (near) this.oases(dt, p, on); else this.birds.count = 0; this.root.visible = near || Math.hypot(p.x - this.isle.x, p.z - this.isle.z) < 330;
    if (!on && this.heat <= 0) { this.show(0); return; } if (G.mode !== 'play') return; if ((this.sT -= dt) < 0) { this.sT = 0.35; this.shade = on && this.inShade(p); }
    const [v, lo] = this.rate(p), h0 = this.heat; this.v = v; this.heat = clamp(v < 0 ? Math.max(Math.min(h0, lo), h0 + v * dt) : h0 + v * dt); const h = this.heat;
    if (on && !G.ride && C.zone === 'desert' && !this.S.hi) { this.S.hi = 1; C.ui.msg('Ici, la chaleur tue. L’ombre la freine, l’eau d’une oasis la chasse', 8000); }
    if (h > 0.6 && v > 0 && !this.w60) { this.w60 = 1; C.ui.msg('Ta tête tourne. Cherche une oasis', 5000); } if (h > 0.85 && v > 0 && !this.w85) { this.w85 = 1; C.ui.msg('Tu vas t’effondrer ! De l’eau, vite', 6000); } if (h < 0.5) this.w60 = 0; if (h < 0.75) this.w85 = 0;
    if (h > 0.6 && v > 0) { const T = 1.25 - (h - 0.6) * 1.6, b0 = this.beat; this.beat -= dt; if (b0 > 0.2 && this.beat <= 0.2 || this.beat <= 0) { G.snd.play('thud', { vol: 0.5 + h * 0.8, rate: this.beat <= 0 ? 0.5 : 0.62 }); if (this.beat <= 0) this.beat = T; } } // battement double
    if (v < -0.05 && h0 > 0.5 && h <= 0.5) C.ui.msg('Ah, l’eau fraîche. La chaleur retombe'); this.show(h); if (h >= 1 && !G.god && !G.dead) { G.hurt(1e4, 0, 0, 'chaleur'); this.heat = 0; this.show(0); }
  }
  show(h) { const o = Math.round(clamp((h - 0.35) / 0.65) * (0.8 + (h > 0.85 ? 0.2 * Math.sin(U.uTime.value * 5) : 0)) * 50) / 50; if (this.o !== o) { this.o = o; this.fx.style.opacity = o; } }
  env(dt, f) { const e = this.C.env, k0 = e.air.desert; this.raw = e.cave > 0.3 ? this.raw : e.sun.intensity; const day = smooth(0.05, 0.6, e.sunDir.y) * (1 - e.cave), k = k0 * day, h = this.C.G.mode === 'title' ? 0 : this.heat; this.haze.set('desert', k * (0.35 + h * 1.25)); this.haze.look(this.C.camera); if (k < 0.02) return; e.sun.intensity *= 1 + 0.35 * k * h; const s = e.sky.material.uniforms; (this.hc ??= new THREE.Color(0xffedc0)); s.uHor.value.lerp(this.hc, k * h * 0.55); s.uSunC.value.multiplyScalar(1 + k * h * 0.9); this.C.scene.fog.color.copy(s.uHor.value); this.C.scene.fog.far *= 1 - 0.25 * k * h; }
  // ---- comportement des oasis
  learn(o, msg, ms = 6000) { if (o.known) return; o.known = 1; this.C.inc('did', 'oasis_' + (o.role === 'nid' ? 'nid' : o.role)); this.C.G.snd.play('discover'); if (msg) this.C.ui.msg(msg, ms); }
  oases(dt, p, on) {
    const { C } = this, G = C.G, sun = smooth(0.0, 0.25, C.env.sunDir.y), t = U.uTime.value; let n = 0; this.birds.material.uniforms.uL.value.setScalar(0.25 + 0.75 * sun); this.Tg.length = 0;
    for (const o of this.L) { const d = Math.hypot(p.x - o.px, p.z - o.pz), lvl = Math.abs(p.y - o.y) < 5;
      if (o.g && (o.k = (o.k || 0) - dt) < 0) { o.k = 0.3; if (o.mesh && o.role !== 'mirage') o.mesh.castShadow = d < 60; }
      if (o.role === 'mirage') { if (!o.gone && d < 8.2 && lvl && sun > 0.1) { o.gone = 1; G.snd.play('wisp', { x: o.x, y: o.y + 1, z: o.z, vol: 0.9, rate: 0.7 }); for (let i = 0; i < 3; i++) C.burst(o.x + (i - 1) * 2, o.y + 1 + i, o.z, 0xffe2a8, 10, 1.6, 0.09); this.learn(o, C.G.stats.did.oasis_mirage ? 'Encore un mirage' : 'Un mirage ! Ses palmiers n’avaient pas d’ombre'); } if (o.gone && d > 48) o.gone = 0;
        const w = o.gone ? 0 : sun * (0.82 + 0.18 * smooth(9, 22, d)); o.vis.value = damp(o.vis.value, w, o.gone ? 2.6 : 1.2, dt); o.g.visible = o.vis.value > 0.02; continue; }
      if (d < 14) this.Tg.push((o.tg ??= { x: o.px, y: o.y - 0.5, z: o.pz, r: POOL * 0.95, h: 0.55, n: '', useName: 'boire', use: () => this.drink(o) }));
      if (o.role === 'nid') { this.nest(o, d, lvl, p); if (o.left !== 0) continue; } else if (d < 9 && lvl) this.learn(o, C.G.stats.did.oasis_eau ? 'Une vraie oasis. Elle est notée sur ta carte' : 'Une vraie oasis ! Entre dans l’eau, ou bois au clic droit');
      if (d < 170 && sun > 0.2) for (let i = 0; i < BIRDS && n < 40; i++) { const a = t * (0.5 + i * 0.06) * (i % 2 ? 1 : -1) + i * 1.9 + o.i, R = 3.4 + i * 1.1, B = this.O; B.position.set(o.px + Math.cos(a) * R, o.y + 8.2 + i * 0.7 + Math.sin(a * 2 + i) * 0.5, o.pz + Math.sin(a) * R); B.rotation.set(0, -a + (i % 2 ? Math.PI : 0), i % 2 ? 0.35 : -0.35); B.scale.setScalar(1.8); B.updateMatrix(); this.birds.setMatrixAt(n++, B.matrix); } }
    if (this.birds.count !== n) this.birds.count = n; if (n) this.birds.instanceMatrix.needsUpdate = true;
  }
  drink(o) { const G = this.C.G, p = G.player; if (this.sip > 0) return; this.sip = 0.8; p.thirst = Math.min(100, p.thirst + 30); this.heat = Math.max(0, this.heat - 0.2); G.snd.play('drink'); this.C.hand.play?.('drink'); this.C.inc('did', 'oasis_bu'); }
  nest(o, d, lvl, p) { // scorpions enfouis autour du bassin
    const { C } = this, G = C.G, life = C.life; if (o.left < 0) o.left = G.day > 2 ? 4 : 3; for (let i = o.bug.length - 1; i >= 0; i--) { const e = o.bug[i]; if (e.dead) { o.bug.splice(i, 1); o.left = Math.max(0, o.left - 1); if (!o.left) { C.ui.msg('Le nid est vide : les oiseaux reviennent boire', 5000); C.inc('did', 'oasis_calme'); } } else if (!life.list.includes(e)) o.bug.splice(i, 1); }
    if (!o.left || G.dead) return; if (d < 30 && d > 8 && !o.bug.length) o.sprung = 0; if (d < 30 && !o.sprung && o.bug.length < o.left) { for (let i = 0; i < o.left && o.bug.length < o.left; i++) { if (o.bug.some((e) => e.slot === i)) continue; const a = o.i + (i / o.left) * 6.28 + 0.5; for (let k = 0; k < 14; k++) { const R = POOL * 1.45 + (k % 5) * 0.4, x = o.x + Math.cos(a + k * 0.13) * R, z = o.z + Math.sin(a + k * 0.13) * R; if (o.palms.some(([X, Z]) => Math.hypot(X - x, Z - z) < 0.9)) continue; const e = life.spawn('scorpion', x, z); e.nest = 1; e.slot = i; o.bug.push(e); break; } } }
    if (!o.sprung && o.bug.length && d < 5.6 && lvl) { o.sprung = 1; G.player.shake = Math.max(G.player.shake || 0, 0.35); this.learn(o, C.G.stats.did.oasis_nid ? 'Encore un nid de scorpions !' : 'Des scorpions sous le sable ! Aucun oiseau ne survolait cette eau'); o.bug.forEach((e, i) => { if (e.st !== 'bury') return; life.engage(e, true); e.ag = true; e.st = 'rise'; e.tm = 0.7 + i * 0.55; e.fy = e.hd = Math.atan2(p.x - e.x, p.z - e.z); C.burst(e.x, e.y + 0.2, e.z, 0xe0a86a, 16, 3, 0.12); G.snd.play('scorpion', { x: e.x, y: e.y, z: e.z }); }); }
  }
  mods() { const h = this.heat, m = this.mod; m.thirst = this.at === 'desert' ? 1 + h * 0.8 : 1; m.speed = h > 0.85 ? 0.92 : 1; return m; }
  targets() { return this.Tg; }
  gauges() { const g = this.gz[0]; if ((this.at !== 'desert' || this.C.G.ride) && this.heat < 0.01) return this.none; g.v = this.heat; g.low = this.heat > 0.8; g.c = this.heat > 0.8 ? '#ff4a2a' : this.heat > 0.5 ? '#ff7a2e' : '#ffb347'; return this.gz; }
  marks() { return this.L.filter((o) => o.known && !o.old).map((o) => [o.x, o.z, 'x', o.role === 'nid' && o.left === 0 ? 'Oasis' : ROLE[o.role], TINT[o.role === 'nid' && o.left === 0 ? 'eau' : o.role]]); }
}
