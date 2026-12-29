// Fabrique de modeles : tout est construit en code, fusionne par materiau.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, clamp } from './util.js';
import { U } from './world.js';

export const G = 2.5, RH = 1.7;
export let M = {};
const swayPatch = (mat, amt, cards) => { mat.onBeforeCompile = (s) => {
  s.uniforms.uTime = U.uTime;
  s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x*.6 + instanceMatrix[3].z*.4;
    #else
      float ph = 0.;
    #endif
    float sw = max(position.y,0.)*${amt.toFixed(4)}; transformed.x += (sin(uTime*1.3+ph)+.4*sin(uTime*3.1+ph*2.+position.z*2.))*sw; transformed.z += cos(uTime*1.1+ph+position.x)*sw*.6;`);
  if (cards) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
}; mat.customProgramCacheKey = () => 'sway' + amt + cards; return mat; };

export function initMaterials(T) {
  const lam = (o) => new THREE.MeshLambertMaterial(o), tint = (c, map = T.grain) => lam({ color: c, map });
  const card = (map, amt) => swayPatch(lam({ map, alphaTest: 0.5, side: THREE.DoubleSide }), amt, true);
  Object.assign(M, {
    plank: lam({ map: T.plank }), bark: lam({ map: T.bark }), palm: swayPatch(lam({ map: T.palm }), 0.006, false), thatch: lam({ map: T.thatch, side: THREE.DoubleSide }), brick: lam({ map: T.brick }),
    rock: lam({ map: T.rock, color: 0xb4bccb, flatShading: true }), darkrock: lam({ map: T.rock, color: 0x98a2b6, flatShading: true }), ore: tint(0xe0803c), stone: lam({ map: T.rock, color: 0xa9b1be, flatShading: true }),
    iron: tint(0xc4e2f4), flint: lam({ map: T.rock, color: 0x838b98, flatShading: true }), dark: tint(0x3a2a22), rope: tint(0xd9bd7e), wood: tint(0xa8713f), pale: tint(0xe6bd84), white: tint(0xfff6e4), red: tint(0xe5484d), crab: tint(0xf0603a), crabD: tint(0xb03a2a), night: tint(0x4b4fa8), nightD: tint(0x2f2f6e),
    cooked: tint(0xc26a2e), meat: tint(0xe0626a), hide: tint(0x9a6238), boar: tint(0x6d4a34), boarD: tint(0x43302a), black: tint(0x18161c), coco: tint(0x7a4c28), cloth: tint(0x2fb6b0, T.weave), sail: tint(0xfff0cc, T.weave), pink: tint(0xff7f96),
    berry: tint(0xe0325e), green: tint(0x6cc63a), soil: tint(0x5c3a24), water: lam({ color: 0x49cfe8, emissive: 0x0b4a5c }), ember: new THREE.MeshBasicMaterial({ color: 0xff8a2a }), glow: new THREE.MeshBasicMaterial({ color: 0xffd76a }), eye: new THREE.MeshBasicMaterial({ color: 0xfff27a }), gold: tint(0xffc63d),
    frond: card(T.frond, 0.012), leaf: card(T.leaf, 0.012), bush: card(T.bush, 0.03), bushB: card(T.berry, 0.03), fiber: card(T.fiber, 0.1), fern: card(T.fern, 0.08), flowerA: card(T.flowerA, 0.1), flowerB: card(T.flowerB, 0.1),
    gull: new THREE.MeshBasicMaterial({ map: T.gull, alphaTest: 0.5, side: THREE.DoubleSide }),
  });
  M.sail.side = THREE.DoubleSide;
}

export class Model {
  constructor() { this.parts = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geo = geo.index ? geo.toNonIndexed() : geo; const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z); geo.applyMatrix4(m);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(geo); return this;
  }
  box(mat, w, h, d, x, y, z, rx, ry, rz, turn = false) { // uv a densite constante : 1 texture = 1,25 m
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) { const [a, b] = dims[i >> 2]; let u = uv.getX(i) * a * 0.8, v = uv.getY(i) * b * 0.8; if (turn) [u, v] = [v, u]; uv.setXY(i, u, v); }
    return this.add(mat, g, x, y, z, rx, ry, rz);
  }
  cyl(mat, rt, rb, h, seg, x, y, z, rx, ry, rz) { const g = new THREE.CylinderGeometry(rt, rb, h, seg), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(rb * 5)), uv.getY(i) * h * 0.8); return this.add(mat, g, x, y, z, rx, ry, rz); }
  ico(mat, r, det, seed, x, y, z, sx = 1, sy = 1, sz = 1, amp = 0.45) {
    const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, v = new THREE.Vector3(), uv = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 - amp / 2 + amp * noise(v.x * 1.9 + seed * 3.1 + 9, v.y * 1.9 + v.z * 2.3 + seed + 9); p.setXYZ(i, v.x * r * sx * n, v.y * r * sy * n, v.z * r * sz * n); uv.push((v.x + v.z) * r * 0.8, v.y * r * 0.8); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return this.add(mat, g, x, y, z);
  }
  bake() { if (!this.baked) this.baked = [...this.parts].map(([mat, gs]) => ({ mat, geo: gs.length > 1 ? mergeGeometries(gs) : gs[0] })); return this.baked; }
  group(shadow = true) { const g = new THREE.Group(); for (const { mat, geo } of this.bake()) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; g.add(m); } return g; }
}
const quadCross = (mat, w, h, n = 2) => { const m = new Model(); for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h); m.add(mat, g, 0, h / 2, 0, 0, (i * Math.PI) / n, 0); } for (const gs of m.parts.values()) for (const g of gs) { const a = g.attributes.normal; for (let i = 0; i < a.count; i++) a.setXYZ(i, 0, 1, 0); } return m; };

function palm(seed, H) {
  const m = new Model(), r = rng(seed), lean = 0.9 + r() * 1.7, seg = 9, sides = 7, pos = [], uv = [], at = (t) => [lean * t * t, H * t, Math.sin(t * 2) * 0.25 * lean];
  const P = (i, s) => { const t = i / seg, a = (s / sides) * 6.2832, R = 0.27 * (1 - t * 0.5) + (i === 0 ? 0.13 : 0), c = at(t); return [c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R]; };
  for (let i = 0; i < seg; i++) for (let s = 0; s < sides; s++) { const a = P(i, s), b = P(i, s + 1), c = P(i + 1, s), d = P(i + 1, s + 1); pos.push(...a, ...c, ...b, ...b, ...c, ...d); const u0 = (s * 2) / sides, u1 = ((s + 1) * 2) / sides, v0 = (i / seg) * H * 0.75, v1 = ((i + 1) / seg) * H * 0.75; uv.push(u0, v0, u0, v1, u1, v0, u1, v0, u0, v1, u1, v1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); m.add(M.palm, g);
  const top = at(1), n = 13;
  for (let f = 0; f < n; f++) {
    const len = 2.5 + r() * 0.7, up = f % 3 === 0 ? 0.95 : f % 3 === 1 ? 0.5 : 0.1, W = 0.62, k = 6, fp = [], fu = [], fn = [];
    const q = (i) => { const t = i / k; return [t * len * (1 - 0.16 * t), up * len * t * 0.75 - t * t * (1.15 + up * 0.75) * len * 0.62]; };
    for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const a = q(i), b = q(i + 1), v = (e) => (e ? (s < 0 ? 0 : 1) : 0.5), P4 = (o, e) => [o[0], o[1] - e * 0.3, e * s * W]; const A = P4(a, 0), B = P4(b, 0), C = P4(a, 1), D = P4(b, 1); fp.push(...A, ...B, ...C, ...C, ...B, ...D); const u0 = i / k, u1 = (i + 1) / k; fu.push(u0, .5, u1, .5, u0, v(1), u0, v(1), u1, .5, u1, v(1)); for (let z = 0; z < 6; z++) fn.push(0.35, 0.9, s * 0.25); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
    m.add(M.frond, fg, top[0], top[1] - 0.05, top[2], 0, (f / n) * 6.283 * 2.0 + r() * 0.3, 0);
  }
  for (let i = 0; i < 4; i++) m.ico(M.coco, 0.17, 1, i, top[0] + Math.cos(i * 1.6) * 0.27, top[1] - 0.25, top[2] + Math.sin(i * 1.6) * 0.27, 1, 1.15, 1, 0.1);
  return m;
}
function cards(m, mat, n, size, cx, cy, cz, rx, ry, rz, seed) {
  const r = rng(seed), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996; d.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)); const s = size * (0.8 + r() * 0.4), g = new THREE.PlaneGeometry(s, s); g.rotateZ(r() * 0.6 - 0.3); g.rotateX(-d.y * 0.8 + r() * 0.4 - 0.2); g.rotateY(Math.atan2(d.x, d.z)); const k = 0.62 + r() * 0.2, nn = g.attributes.normal; g.translate(cx + d.x * rx * k, cy + d.y * ry * k, cz + d.z * rz * k); for (let v = 0; v < 4; v++) nn.setXYZ(v, d.x * 0.7, d.y * 0.7 + 0.45, d.z * 0.7); m.add(mat, g); }
}
function tree(seed, H) {
  const m = new Model(), r = rng(seed); m.cyl(M.bark, 0.2, 0.42, H, 7, 0, H / 2, 0); for (let i = 0; i < 4; i++) m.cyl(M.bark, 0.05, 0.17, 1, 5, Math.cos(i * 1.6) * 0.38, 0.25, Math.sin(i * 1.6) * 0.38, Math.sin(i * 1.6) * 0.8, 0, -Math.cos(i * 1.6) * -0.8);
  cards(m, M.leaf, 34, 2.3, 0, H + 0.6, 0, 2.3, 1.5, 2.3, seed);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); m.cyl(M.bark, 0.07, 0.13, 2, 5, Math.cos(a) * 0.7, H * 0.72, Math.sin(a) * 0.7, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); cards(m, M.leaf, 13, 1.7, Math.cos(a) * 1.9, H * 0.86, Math.sin(a) * 1.9, 1.2, 0.9, 1.2, seed + i); }
  return m;
}
const bush = (mat, seed) => { const m = new Model(); cards(m, mat, 15, 1.0, 0, 0.42, 0, 0.75, 0.55, 0.75, seed); return m; };
const rock = (mat, seed, sy) => { const m = new Model(); m.ico(mat, 0.95, 2, seed, 0, 0.45 * sy, 0, 1.05, sy, 0.95, 0.8); m.ico(mat, 0.5, 1, seed + 4, 0.75, 0.18, 0.35, 1, 0.9, 1, 0.7); return m; };
const oreRock = (seed) => { const m = rock(M.darkrock, seed, 1.1), r = rng(seed); for (let i = 0; i < 11; i++) { const a = r() * 6.28, y = r() * 0.9; m.box(M.ore, 0.24, 0.2, 0.24, Math.cos(a) * 0.86 * (1 - y * 0.35), 0.2 + y * 0.85, Math.sin(a) * 0.82 * (1 - y * 0.35), r(), r() * 3, r()); } return m; };

export function floraModels() {
  return { palm: [palm(1, 5.4), palm(2, 6.4), palm(3, 4.6)], tree: [tree(11, 4.4), tree(12, 5.2)], bush: [bush(M.bush, 3), bush(M.bush, 4)], berry: [bush(M.bushB, 3)], rock: [rock(M.rock, 1, 1), rock(M.rock, 7, 1.35)], ore: [oreRock(3), oreRock(8)],
    fiber: [quadCross(M.fiber, 1.1, 0.95, 3)], fern: [quadCross(M.fern, 1.3, 0.8, 3)], flowerA: [quadCross(M.flowerA, 0.7, 0.72)], flowerB: [quadCross(M.flowerB, 0.7, 0.72)],
    stick: [new Model().cyl(M.bark, 0.035, 0.05, 0.9, 5, 0, 0.06, 0, 0, 0.3, 1.57).cyl(M.bark, 0.02, 0.03, 0.35, 4, 0.12, 0.08, 0.13, 1.2, 0, 1.2)], pebble: [new Model().ico(M.stone, 0.17, 1, 2, 0, 0.09, 0, 1.2, 0.75, 1).ico(M.stone, 0.11, 1, 5, 0.22, 0.06, 0.08, 1, 0.8, 1)],
    coco: [new Model().ico(M.coco, 0.17, 1, 1, 0, 0.14, 0, 1, 1.1, 1, 0.08)], stump: [new Model().cyl(M.bark, 0.28, 0.36, 0.35, 8, 0, 0.17, 0).cyl(M.pale, 0.24, 0.24, 0.02, 8, 0, 0.355, 0)],
    sea: [seaStack(1), seaStack(2), seaStack(3)] };
}
function seaStack(s) { const m = new Model(); m.ico(M.darkrock, 5, 3, s, 0, 1, 0, 1, 1.25, 0.8, 1.15); m.ico(M.darkrock, 3.2, 3, s + 5, 4.4, 0, 1, 1.1, 1, 1, 1.1); m.ico(M.darkrock, 2, 2, s + 9, -4.6, -0.2, 1.4, 1.2, 0.8, 1, 1); cards(m, M.bush, 9, 1.6, 0.4, 5.3 - s * 0.15, 0, 1.8, 0.5, 1.4, s); return m; }

// ---------- pieces de construction (origine : centre bas, sauf sols dont le dessus est y=0)
const post = (m, x, z, h, y0 = 0, w = 0.2) => m.box(M.bark, w, h, w, x, y0 + h / 2, z);
export const PIECES = {
  foundation() { const m = new Model(); m.box(M.plank, G, 0.16, G, 0, -0.08, 0); m.box(M.wood, G, 0.2, 0.14, 0, -0.25, G / 2 - 0.12).box(M.wood, G, 0.2, 0.14, 0, -0.25, -G / 2 + 0.12); for (const x of [-1, 1]) for (const z of [-1, 1]) m.cyl(M.palm, 0.14, 0.16, 3.4, 6, x * (G / 2 - 0.22), -1.85, z * (G / 2 - 0.22)); return m; },
  stone_foundation() { const m = new Model(); m.box(M.brick, G, 3, G, 0, -1.5, 0); return m; },
  floor() { const m = new Model(); m.box(M.plank, G, 0.14, G, 0, -0.07, 0); for (const z of [-0.8, 0, 0.8]) m.box(M.bark, G, 0.12, 0.12, 0, -0.19, z); return m; },
  wall() { const m = new Model(); m.box(M.plank, G - 0.1, G - 0.05, 0.12, 0, G / 2, 0); post(m, -G / 2 + 0.05, 0, G); post(m, G / 2 - 0.05, 0, G); m.box(M.bark, G, 0.14, 0.18, 0, G - 0.08, 0).box(M.bark, G, 0.12, 0.17, 0, 0.07, 0); return m; },
  window() { const m = new Model(), w = G - 0.1; m.box(M.plank, w, 0.95, 0.12, 0, 0.475, 0).box(M.plank, w, 0.5, 0.12, 0, G - 0.25, 0).box(M.plank, 0.7, 1.1, 0.12, -0.85, 1.45, 0).box(M.plank, 0.7, 1.1, 0.12, 0.85, 1.45, 0).box(M.wood, 1.2, 0.09, 0.26, 0, 0.96, 0).box(M.wood, 1.2, 0.09, 0.2, 0, 2.0, 0).box(M.wood, 0.07, 1.05, 0.07, 0, 1.47, 0).box(M.wood, 1, 0.07, 0.07, 0, 1.47, 0); post(m, -G / 2 + 0.05, 0, G); post(m, G / 2 - 0.05, 0, G); m.box(M.bark, G, 0.14, 0.18, 0, G - 0.08, 0); return m; },
  doorway() { const m = new Model(); m.box(M.plank, 0.65, G, 0.12, -0.87, G / 2, 0).box(M.plank, 0.65, G, 0.12, 0.87, G / 2, 0).box(M.plank, 1.2, 0.42, 0.12, 0, G - 0.21, 0).box(M.wood, 0.09, 2.1, 0.2, -0.56, 1.05, 0).box(M.wood, 0.09, 2.1, 0.2, 0.56, 1.05, 0).box(M.wood, 1.2, 0.09, 0.2, 0, 2.08, 0); post(m, -G / 2 + 0.05, 0, G); post(m, G / 2 - 0.05, 0, G); m.box(M.bark, G, 0.14, 0.18, 0, G - 0.08, 0); return m; },
  doorleaf() { const m = new Model(); m.box(M.plank, 1.02, 2.0, 0.08, 0.51, 1.02, 0, 0, 0, 0, true).box(M.wood, 0.95, 0.12, 0.12, 0.51, 0.45, 0).box(M.wood, 0.95, 0.12, 0.12, 0.51, 1.6, 0).box(M.iron, 0.07, 0.16, 0.18, 0.9, 1.0, 0); return m; },
  stone_wall() { const m = new Model(); m.box(M.brick, G, G, 0.26, 0, G / 2, 0).box(M.stone, G + 0.02, 0.14, 0.32, 0, G - 0.07, 0); return m; },
  stairs() { const m = new Model(); for (let i = 0; i < 8; i++) m.box(M.plank, G - 0.5, 0.1, 0.36, 0, ((i + 1) / 8) * G - 0.05, G / 2 - (i + 0.5) * (G / 8)); const L = Math.hypot(G, G); for (const x of [-1, 1]) m.box(M.bark, 0.14, 0.24, L, x * (G / 2 - 0.22), G / 2 - 0.12, 0, Math.PI / 4); return m; },
  roof() { const m = new Model(), L = Math.hypot(G, RH) + 0.2, a = Math.atan2(RH, G); m.box(M.thatch, G + 0.02, 0.2, L, 0, RH / 2 + 0.12, 0, a); for (const x of [-0.9, 0, 0.9]) m.box(M.bark, 0.1, 0.12, L - 0.1, x, RH / 2 - 0.02, 0, a); m.box(M.wood, G, 0.12, 0.12, 0, 0.05, G / 2 - 0.05); return m; },
  gable() { const g = new THREE.BufferGeometry(); const t = [[0, 0, G / 2], [0, 0, -G / 2], [0, RH, -G / 2]]; g.setAttribute('position', new THREE.Float32BufferAttribute([...t[0], ...t[1], ...t[2]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 2, 1.4], 2)); g.computeVertexNormals(); const m = new Model(); m.add(M.thatch, g); return m; },
  roofback() { return new Model().box(M.thatch, G, RH + 0.1, 0.08, 0, RH / 2 + 0.05, -G / 2 + 0.05).box(M.wood, 0.1, RH, 0.12, 0, RH / 2, -G / 2 + 0.1); },
  palisade() { const m = new Model(); for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.33, h = 1.65 + (i % 2) * 0.2; m.cyl(M.palm, 0.15, 0.16, h, 6, x, h / 2 - 0.2, 0).cyl(M.pale, 0, 0.15, 0.32, 6, x, h - 0.04, 0); } m.box(M.rope, 2.35, 0.09, 0.36, 0, 1.2, 0).box(M.rope, 2.35, 0.09, 0.36, 0, 0.45, 0); return m; },
  campfire() { const m = new Model(); for (let i = 0; i < 9; i++) m.ico(M.stone, 0.17, 1, i, Math.cos(i * 0.698) * 0.55, 0.08, Math.sin(i * 0.698) * 0.55); for (let i = 0; i < 4; i++) m.cyl(M.bark, 0.06, 0.08, 0.8, 5, Math.cos(i * 1.57) * 0.16, 0.24, Math.sin(i * 1.57) * 0.16, Math.sin(i * 1.57) * 0.8, 0, Math.cos(i * 1.57) * 0.8); m.box(M.ember, 0.34, 0.1, 0.34, 0, 0.07, 0, 0, 0.6, 0); return m; },
  workbench() { const m = new Model(); m.box(M.plank, 1.7, 0.14, 0.85, 0, 0.85, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(M.bark, 0.14, 0.8, 0.14, x * 0.72, 0.4, z * 0.32); m.box(M.wood, 1.4, 0.08, 0.6, 0, 0.25, 0).box(M.dark, 0.06, 0.06, 0.5, -0.4, 0.97, 0.05, 0, 0.5, 0).box(M.stone, 0.26, 0.13, 0.13, -0.5, 1.0, -0.14, 0, 0.5, 0).box(M.iron, 0.5, 0.02, 0.13, 0.35, 0.94, 0.12, 0, -0.3, 0).box(M.wood, 0.14, 0.05, 0.14, 0.66, 0.95, 0.2, 0, -0.3, 0).box(M.pale, 0.3, 0.1, 0.2, 0.4, 0.97, -0.2); return m; },
  furnace() { const m = new Model(); m.box(M.brick, 1.2, 1.15, 1.1, 0, 0.575, 0).box(M.brick, 0.85, 0.35, 0.8, 0, 1.3, 0).box(M.brick, 0.45, 0.7, 0.45, 0, 1.7, -0.1).box(M.black, 0.56, 0.46, 0.06, 0, 0.42, 0.54).box(M.ember, 0.46, 0.18, 0.05, 0, 0.3, 0.56).box(M.stone, 0.74, 0.12, 0.2, 0, 0.72, 0.54); return m; },
  chest() { const m = new Model(); m.box(M.plank, 1.0, 0.48, 0.62, 0, 0.26, 0).box(M.wood, 1.04, 0.22, 0.66, 0, 0.6, 0).box(M.dark, 0.09, 0.72, 0.7, -0.34, 0.36, 0).box(M.dark, 0.09, 0.72, 0.7, 0.34, 0.36, 0).box(M.gold, 0.16, 0.18, 0.06, 0, 0.5, 0.34); return m; },
  bag() { const m = new Model(); m.ico(M.cloth, 0.38, 1, 2, 0, 0.3, 0, 1.1, 0.9, 1, 0.3).box(M.rope, 0.3, 0.12, 0.3, 0, 0.62, 0); return m; },
  bed() { const m = new Model(); m.box(M.wood, 1.05, 0.16, 2.1, 0, 0.3, 0).box(M.sail, 0.95, 0.16, 1.95, 0, 0.44, 0).box(M.cloth, 1.0, 0.1, 1.25, 0, 0.52, 0.32).box(M.white, 0.7, 0.14, 0.38, 0, 0.58, -0.72).box(M.plank, 1.1, 0.7, 0.12, 0, 0.5, -1.02); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(M.bark, 0.12, 0.4, 0.12, x * 0.46, 0.2, z * 0.95); return m; },
  torch() { const m = new Model(); m.cyl(M.bark, 0.05, 0.06, 1.5, 5, 0, 0.7, 0).cyl(M.rope, 0.1, 0.07, 0.25, 6, 0, 1.45, 0).box(M.ember, 0.13, 0.08, 0.13, 0, 1.6, 0); return m; },
  garden() { const m = new Model(); m.box(M.soil, 1.55, 0.3, 1.55, 0, 0.12, 0); for (const s of [-1, 1]) m.box(M.wood, 1.8, 0.4, 0.12, 0, 0.15, s * 0.84).box(M.wood, 0.12, 0.4, 1.6, s * 0.84, 0.15, 0); for (const x of [-0.45, 0, 0.45]) m.box(M.dark, 0.12, 0.05, 1.4, x, 0.28, 0); return m; },
  crop() { const m = new Model(); for (const [x, z] of [[-0.42, -0.42], [0.42, -0.4], [-0.4, 0.42], [0.42, 0.4]]) cards(m, M.bushB, 5, 0.6, x, 0.5, z, 0.25, 0.25, 0.25, 3); return m; },
  collector() { const m = new Model(); m.cyl(M.plank, 0.42, 0.36, 0.75, 9, 0, 0.38, 0).cyl(M.iron, 0.44, 0.44, 0.06, 9, 0, 0.62, 0).cyl(M.iron, 0.4, 0.4, 0.06, 9, 0, 0.2, 0); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; m.cyl(M.bark, 0.04, 0.05, 1.7, 5, Math.cos(a) * 0.75, 0.85, Math.sin(a) * 0.75); } m.add(M.sail, new THREE.CylinderGeometry(1.05, 0.12, 0.5, 4, 1, true).scale(1, 1, 1), 0, 1.45, 0, 0, 0, 0); return m; },
  boat() { const m = new Model(); for (let i = 0; i < 7; i++) m.cyl(M.palm, 0.26, 0.26, 5.2 - Math.abs(i - 3) * 0.35, 7, (i - 3) * 0.48, 0.2, 0, 1.5708); for (const z of [-1.7, 0, 1.7]) m.box(M.rope, 3.4, 0.1, 0.18, 0, 0.47, z); m.box(M.plank, 2.9, 0.08, 3.2, 0, 0.52, 0.4).cyl(M.bark, 0.08, 0.12, 4.6, 6, 0, 2.7, -0.5).box(M.wood, 2.7, 0.1, 0.1, 0, 4.7, -0.45).box(M.wood, 2.7, 0.1, 0.1, 0, 1.9, -0.45).box(M.sail, 2.5, 2.75, 0.05, 0, 3.3, -0.4, 0.06).box(M.cloth, 2.5, 0.5, 0.07, 0, 3.4, -0.4, 0.06).box(M.wood, 0.8, 0.55, 0.6, 0.8, 0.8, 1.4).box(M.wood, 0.1, 0.1, 2.2, -0.5, 0.75, 2.6, 0.25); return m; },
};

// ---------- objets tenus / icones (centre sur l'origine, environ 1 unite)
const handle = (m, mat = M.wood) => m.cyl(mat, 0.05, 0.06, 1.15, 6, 0, 0, 0);
const axe = (h) => { const m = handle(new Model()); m.box(h, 0.36, 0.24, 0.12, 0.17, 0.42, 0).box(h, 0.12, 0.42, 0.07, 0.38, 0.4, 0).box(M.rope, 0.135, 0.13, 0.135, 0, 0.27, 0); return m; };
const pick = (h) => { const m = handle(new Model()); m.box(h, 0.4, 0.15, 0.14, -0.2, 0.46, 0, 0, 0, 0.28).box(h, 0.4, 0.15, 0.14, 0.2, 0.46, 0, 0, 0, -0.28).box(h, 0.16, 0.09, 0.09, -0.44, 0.37, 0, 0, 0, 0.6).box(h, 0.16, 0.09, 0.09, 0.44, 0.37, 0, 0, 0, -0.6).box(M.rope, 0.135, 0.13, 0.135, 0, 0.32, 0); return m; };
export const ITEMS3D = {
  wood: () => new Model().cyl(M.bark, 0.16, 0.16, 0.95, 7, 0, 0.12, 0, 0, 0, 1.4).cyl(M.pale, 0.13, 0.13, 0.97, 7, 0, 0.12, 0, 0, 0, 1.4).cyl(M.bark, 0.15, 0.15, 0.9, 7, 0.02, -0.16, 0.14, 0, 0.3, 1.6).cyl(M.pale, 0.12, 0.12, 0.92, 7, 0.02, -0.16, 0.14, 0, 0.3, 1.6),
  stone: () => new Model().ico(M.stone, 0.4, 1, 2, 0, 0, 0, 1.15, 0.85, 1), fiber: () => new Model().add(M.fiber, new THREE.PlaneGeometry(0.95, 0.95)),
  leaf: () => new Model().add(M.frond, new THREE.PlaneGeometry(1.2, 0.6), 0, 0, 0, 0, 0, 0.7), coconut: () => new Model().ico(M.coco, 0.38, 2, 1, 0, 0, 0, 1, 1.05, 1, 0.08).box(M.dark, 0.07, 0.07, 0.05, -0.1, 0.12, 0.36).box(M.dark, 0.07, 0.07, 0.05, 0.1, 0.12, 0.36).box(M.dark, 0.07, 0.07, 0.05, 0, -0.03, 0.38),
  berry: () => new Model().ico(M.berry, 0.2, 1, 1, -0.17, -0.08, 0, 1, 1, 1, 0.05).ico(M.berry, 0.2, 1, 1, 0.17, -0.1, 0.05, 1, 1, 1, 0.05).ico(M.berry, 0.18, 1, 1, 0, -0.27, 0.14, 1, 1, 1, 0.05).box(M.green, 0.4, 0.06, 0.2, 0, 0.16, 0, 0.3, 0, 0.3).box(M.wood, 0.05, 0.28, 0.05, 0.02, 0.2, 0),
  crabmeat: () => new Model().box(M.crab, 0.55, 0.28, 0.26, -0.05, 0, 0, 0, 0, 0.4).box(M.white, 0.2, 0.2, 0.2, -0.33, -0.15, 0, 0, 0, 0.4).box(M.crab, 0.16, 0.34, 0.2, 0.28, 0.22, 0, 0, 0, -0.3).box(M.crabD, 0.14, 0.2, 0.18, 0.12, 0.28, 0, 0, 0, 0.6),
  crab_cooked: () => new Model().box(M.cooked, 0.62, 0.3, 0.3, 0, 0, 0, 0, 0, 0.4).box(M.white, 0.22, 0.2, 0.22, -0.33, -0.14, 0, 0, 0, 0.4).box(M.gold, 0.4, 0.06, 0.32, 0.03, 0.12, 0, 0, 0, 0.4),
  meat: () => new Model().box(M.meat, 0.6, 0.44, 0.22, 0.06, 0.04, 0, 0, 0, 0.3).box(M.white, 0.64, 0.12, 0.24, 0.12, -0.18, 0, 0, 0, 0.3).box(M.pink, 0.2, 0.2, 0.24, -0.02, 0.08, 0.01, 0, 0, 0.3),
  steak: () => new Model().box(M.cooked, 0.62, 0.44, 0.22, 0.06, 0.04, 0, 0, 0, 0.3).box(M.hide, 0.64, 0.12, 0.24, 0.12, -0.18, 0, 0, 0, 0.3).box(M.dark, 0.5, 0.05, 0.24, 0.03, 0.14, 0, 0, 0, 0.6).box(M.dark, 0.5, 0.05, 0.24, 0.1, -0.02, 0, 0, 0, 0.6),
  iron_ore: () => { const m = new Model().ico(M.darkrock, 0.4, 1, 3, 0, 0, 0, 1.1, 0.9, 1); for (let i = 0; i < 7; i++) m.box(M.ore, 0.15, 0.13, 0.12, Math.cos(i * 2.4) * 0.25, Math.sin(i * 2.4) * 0.22, 0.28, 0, i, i); return m; },
  iron: () => new Model().box(M.iron, 0.8, 0.22, 0.36, 0, -0.12, 0).box(M.iron, 0.68, 0.12, 0.28, 0, 0.04, 0).box(M.white, 0.6, 0.03, 0.2, 0, 0.11, 0),
  rope: () => { const m = new Model(); for (let i = 0; i < 3; i++) m.add(M.rope, new THREE.TorusGeometry(0.3 - i * 0.02, 0.075, 5, 14), 0, 0, i * 0.13 - 0.13); return m.box(M.wood, 0.12, 0.34, 0.45, 0.3, 0, 0); },
  plank: () => new Model().box(M.plank, 1.0, 0.13, 0.3, 0, 0.12, 0, 0, 0.2, 0.25).box(M.plank, 1.0, 0.13, 0.3, 0, -0.1, 0.06, 0, -0.1, 0.25), hide: () => new Model().box(M.hide, 0.62, 0.7, 0.08).box(M.boar, 0.2, 0.2, 0.08, -0.36, 0.3, 0).box(M.boar, 0.2, 0.2, 0.08, 0.36, 0.3, 0).box(M.boar, 0.2, 0.2, 0.08, -0.36, -0.3, 0).box(M.boar, 0.2, 0.2, 0.08, 0.36, -0.3, 0),
  compass: () => new Model().cyl(M.gold, 0.42, 0.42, 0.14, 14, 0, 0, 0, 1.57).cyl(M.white, 0.33, 0.33, 0.16, 14, 0, 0, 0, 1.57).box(M.red, 0.09, 0.28, 0.04, 0.07, 0.1, 0.1, 0, 0, -0.6).box(M.night, 0.09, 0.28, 0.04, -0.08, -0.12, 0.1, 0, 0, -0.6).box(M.gold, 0.14, 0.14, 0.1, 0, 0.47, 0),
  axe_stone: () => axe(M.flint), pick_stone: () => pick(M.flint), axe_iron: () => axe(M.iron), pick_iron: () => pick(M.iron),
  spear: () => new Model().cyl(M.wood, 0.04, 0.045, 1.5, 6, 0, -0.15, 0).cyl(M.stone, 0, 0.11, 0.36, 4, 0, 0.75, 0).box(M.rope, 0.12, 0.16, 0.12, 0, 0.56, 0),
  machete: () => new Model().box(M.dark, 0.1, 0.34, 0.09, 0, -0.42, 0).box(M.gold, 0.26, 0.06, 0.12, 0, -0.23, 0).box(M.iron, 0.16, 0.78, 0.04, 0.01, 0.18, 0).box(M.iron, 0.11, 0.18, 0.04, 0.04, 0.62, 0, 0, 0, -0.3).box(M.white, 0.03, 0.74, 0.05, 0.08, 0.18, 0),
};
export const creatureModels = () => ({
  crab: (big) => { const a = big ? M.night : M.crab, b = big ? M.nightD : M.crabD; return { body: new Model().box(a, 0.62, 0.24, 0.44, 0, 0.28, 0).box(a, 0.46, 0.1, 0.32, 0, 0.44, 0).box(b, 0.66, 0.08, 0.36, 0, 0.18, 0).box(M.white, 0.08, 0.17, 0.08, -0.12, 0.53, 0.18).box(M.white, 0.08, 0.17, 0.08, 0.12, 0.53, 0.18).box(big ? M.eye : M.black, 0.09, 0.08, 0.09, -0.12, 0.6, 0.19).box(big ? M.eye : M.black, 0.09, 0.08, 0.09, 0.12, 0.6, 0.19),
    claw: new Model().box(b, 0.12, 0.1, 0.3, 0, 0, 0.12).box(a, 0.26, 0.2, 0.24, 0, 0.04, 0.34).box(a, 0.09, 0.14, 0.2, -0.08, 0.05, 0.52).box(a, 0.09, 0.14, 0.2, 0.08, 0.05, 0.52), legs: (() => { const m = new Model(); for (let i = 0; i < 3; i++) m.box(b, 0.34, 0.07, 0.07, 0.42, 0.24, (i - 1) * 0.16, 0, 0, 0.4).box(b, 0.07, 0.28, 0.07, 0.58, 0.14, (i - 1) * 0.18, 0, 0, 0.25); return m; })() }; },
  boar: () => ({ body: new Model().box(M.boar, 0.62, 0.62, 1.15, 0, 0.72, -0.05).box(M.boarD, 0.16, 0.18, 1.0, 0, 1.08, -0.05).box(M.boar, 0.5, 0.5, 0.42, 0, 0.72, 0.68).box(M.hide, 0.28, 0.26, 0.28, 0, 0.6, 0.98).box(M.pink, 0.24, 0.18, 0.04, 0, 0.6, 1.13).box(M.white, 0.06, 0.2, 0.06, -0.18, 0.62, 1.03, 0.3).box(M.white, 0.06, 0.2, 0.06, 0.18, 0.62, 1.03, 0.3).box(M.boarD, 0.14, 0.2, 0.08, -0.22, 1.0, 0.6).box(M.boarD, 0.14, 0.2, 0.08, 0.22, 1.0, 0.6).box(M.black, 0.05, 0.07, 0.06, -0.25, 0.8, 0.84).box(M.black, 0.05, 0.07, 0.06, 0.25, 0.8, 0.84).box(M.boarD, 0.06, 0.3, 0.06, 0, 0.8, -0.66, 0.5), leg: new Model().box(M.boarD, 0.17, 0.45, 0.17, 0, -0.2, 0) }),
});
export function wreckModel() { // epave du naufrage, point de depart
  const m = new Model(), r = rng(8);
  m.box(M.wood, 0.3, 0.35, 8.5, 0, 0.2, 0);
  for (let i = 0; i < 8; i++) { const z = -3.6 + i, s = 1 - Math.abs(i - 3) * 0.1; for (const d of [-1, 1]) { if (d > 0 && i % 3 === 1) continue; m.box(M.bark, 0.16, 1.5 * s, 0.2, d * 1.1 * s, 0.75, z, 0, 0, -d * 0.55).box(M.bark, 0.16, 1.1 * s, 0.2, d * 1.65 * s, 1.75 * s, z, 0, 0, -d * 0.12); } }
  for (let k = 0; k < 4; k++) m.box(M.plank, 0.09, 0.4, 5.4 - k * 0.8, -(0.75 + k * 0.33), 0.45 + k * 0.44, -0.8 + r() * 0.8, 0, 0, 0.5 - k * 0.14); for (let k = 0; k < 3; k++) m.box(M.plank, 0.09, 0.4, 2.8 - k * 0.5, 0.75 + k * 0.33, 0.45 + k * 0.44, -2.2, 0, 0, -0.5 + k * 0.14);
  m.cyl(M.bark, 0.1, 0.15, 5.5, 6, 0.9, 1.9, 1.3, 0.25, 0, -0.85).box(M.sail, 1.5, 1.7, 0.05, 2.1, 1.7, 1.8, 0.3, 0.2, -0.75); return m;
}
export function ruinModel() {
  const m = new Model(); m.cyl(M.brick, 4.4, 4.7, 0.5, 10, 0, 0.05, 0).cyl(M.brick, 2.2, 2.4, 0.35, 8, 0, 0.45, 0);
  for (let i = 0; i < 7; i++) { const a = i * 0.9, h = [3.2, 1.3, 3.2, 2.4, 0.9, 3.2, 1.9][i]; m.box(M.brick, 0.65, h, 0.65, Math.cos(a) * 3.7, 0.3 + h / 2, Math.sin(a) * 3.7, 0, -a, 0); if (h > 3) m.box(M.stone, 0.9, 0.25, 0.9, Math.cos(a) * 3.7, 0.4 + h, Math.sin(a) * 3.7, 0, -a, 0); } return m;
}
