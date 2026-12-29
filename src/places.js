// Lieux a explorer : pose les modeles de models_places.js sur W.places, avec collisions, coffre, lumiere, feux et brumes.
import * as THREE from 'three';
import { lieu, LIEUX } from './models_places.js';
import { uni } from './models_flora.js';
import { rng } from './util.js';

const { sin, cos, PI, hypot } = Math;
const uF = { uT: { value: 0 }, uN: { value: 0 }, uS: { value: 360 }, uFog: { value: new THREE.Vector2(70, 560) } };
// un seul nuage de points par lieu : halo, flamme, fumee, brume, etincelles ; alpha premultiplie pour melanger lueur et fumee
const fxMat = new THREE.ShaderMaterial({ uniforms: uF, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `attribute vec4 aA; attribute vec3 aC; attribute float aE; uniform float uT, uN, uS; uniform vec2 uFog; varying vec4 vC; varying float vK;
  void main() { float k = aA.x, s = aA.y, e = aA.z, f = aA.w, t; vec3 p = position; float al = 1., z = s; vec3 c = aC;
    if (k < .5) { al = (.07 + .6 * uN) * (.85 + .15 * sin(uT * 7. + f * 40.) * sin(uT * 3.1 + f * 9.)); }
    else if (k < 1.5) { t = fract(uT * 1.15 + f); p.xz += vec2(sin(f * 57. + uT * 3.), cos(f * 91. + uT * 2.6)) * e * .24 * (1. - t); p.y += t * e; z = s * (1.25 - t); al = smoothstep(1., .55, t); c = mix(mix(c, vec3(1., .95, .7), .55), c * vec3(1., .55, .5), t); }
    else if (k < 2.5) { t = fract(uT * .09 + f); p += vec3(sin(f * 40.) * .3 + t * t * e * .25, t * e, cos(f * 31.) * .3 + t * e * .08); z = s * (.6 + t * 2.4); al = .55 * smoothstep(0., .12, t) * smoothstep(1., .35, t); c *= mix(1., .35, uN); }
    else if (k < 3.5) { float a = f * 6.283 + uT * .05, r = e * sqrt(fract(f * 7.31)); p += vec3(cos(a) * r, sin(uT * .3 + f * 20.) * .15, sin(a) * r); al = .1; c *= mix(.95, .32, uN); }
    else { t = fract(uT * .11 + f * 3.7); float a = f * 97. + uT * .35; p += vec3(cos(a) * e * fract(f * 13.7), (t - .35) * e * .9, sin(a * 1.13) * e * fract(f * 5.3)); al = smoothstep(0., .2, t) * smoothstep(1., .7, t) * (.55 + .45 * sin(uT * 4. + f * 60.)) * (.6 + .4 * uN); }
    vec4 m = modelViewMatrix * vec4(p, 1.); float d = -m.z; al *= 1. - smoothstep(uFog.x, uFog.y, d); if (k > 1.5 && k < 3.5) al *= smoothstep(.8, 4., d); if (k < .5) al *= smoothstep(.3, 2., d);
    gl_Position = projectionMatrix * m; gl_PointSize = max(z * uS * projectionMatrix[1][1] * .5 / max(d, .1), k > 3.5 ? 1.5 : 0.); vC = vec4(c, al); vK = k; }`,
  fragmentShader: `varying vec4 vC; varying float vK; void main() { vec2 q = gl_PointCoord; if (vK > .5) q = (floor(q * 8.) + .5) / 8.; float r = length(q - .5) * 2., a = vC.a; vec3 c = pow(vC.rgb, vec3(.4545));
    if (vK < .5) { a *= pow(max(0., 1. - r), 2.2); gl_FragColor = vec4(c * a, 0.); } else if (vK < 1.5) { if (r > .95) discard; gl_FragColor = vec4(c * a, a * .6); } else if (vK < 3.5) { if (r > 1.) discard; a *= vK > 2.5 ? (1. - r) * (1. - r) * 3. : 1.; gl_FragColor = vec4(c * a, a); } else gl_FragColor = vec4(c * a * 1.4, 0.); }` });

function nuage(m, seed) { if (m._fx) return m._fx; const P = [], A = [], C = [], q = rng(seed), c = new THREE.Color(); let R = 0;
  for (const [k, x, y, z, col, s, e, n] of m.fx) { c.set(col); for (let i = 0; i < n; i++) { P.push(x, y, z); A.push(k, s, e, (i + q()) / n); C.push(c.r, c.g, c.b); } R = Math.max(R, hypot(x, y, z) + s + e); }
  if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R); return (m._fx = g); }
// faisceau du phare : deux nappes croisees qui s'effacent au loin
function faisceau() { const p = [], c = [], L = 46; for (const e of [1, -1]) for (const f of [0, 1]) { const q = (d, w) => (f ? [0, w, e * d] : [w, 0, e * d]), A = q(0.8, -0.35), B = q(0.8, 0.35), C = q(L, 4.5), D = q(L, -4.5); p.push(...A, ...B, ...C, ...A, ...C, ...D); for (const v of [0.5, 0.5, 0, 0.5, 0, 0]) c.push(v, v * 0.92, v * 0.65); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.rotation.order = 'YXZ'; m.rotation.x = 0.05; return m; }

export class Places {
  constructor(scene, W, { heightAt }) {
    this.scene = scene; this.root = new THREE.Group(); this.list = []; this.spots = []; this.vis = []; this.lights = []; this.t = 0; this.k = 0; scene.add(this.root);
    this.lamp = new THREE.PointLight(0xffa040, 0, 17, 1.5); this.root.add(this.lamp);
    for (const w of W.places || []) {
      const e = { id: w.id, kind: w.kind, name: w.name, island: w.island, x: w.x, y: w.y, z: w.z, chest: null, solids: [], boxes: [] }; this.list.push(e); this.spots.push([w.x, w.z, w.kind === 'ruines' ? w.r : w.r * 0.8]); if (!LIEUX[w.kind]) continue;
      // les boites de collision suivent les axes du monde : un lieu qui en contient tourne par quarts de tour
      const m = lieu(w.kind), q = Math.round(w.yaw / (PI / 2)), yaw = m.square ? (q * PI) / 2 : w.yaw, C = m.square ? Math.round(cos(yaw)) : cos(yaw), S = m.square ? Math.round(sin(yaw)) : sin(yaw), X = (x, z) => w.x + x * C + z * S, Z = (x, z) => w.z - x * S + z * C, Y = w.y ?? heightAt(w.x, w.z); this.spots[this.spots.length - 1][2] = w.r * m.bare; e.yaw = yaw;
      for (const [x, z, r, h, y = 0] of m.solids) e.solids.push({ x: X(x, z), y: Y + y - (y > 0.3 ? 0 : 0.8), z: Z(x, z), r, h: h + (y > 0.3 ? 0 : 0.8) });
      for (const [a, b, y0, y1, c, d] of m.boxes) { const x = [X(a, c), X(b, d)], z = [Z(a, c), Z(b, d)]; e.boxes.push({ x0: Math.min(...x), x1: Math.max(...x), y0: Y + y0, y1: Y + y1, z0: Math.min(...z), z1: Math.max(...z) }); }
      if (m.chest) { const [x, y, z, r] = m.chest; e.chest = { x: X(x, z), y: Y + y, z: Z(x, z), rot: r + yaw }; }
      const g = new THREE.Group(); g.position.set(w.x, Y, w.z); g.rotation.y = yaw; const ms = uni(m).map((b) => { const o = new THREE.Mesh(b.geo, b.mat); o.castShadow = o.receiveShadow = true; if (b.depth) o.customDepthMaterial = b.depth; g.add(o); return o; }), n = nuage(m, w.kind.length * 7); let fx = null;
      if (n) { fx = new THREE.Points(n, fxMat); fx.onBeforeRender = (rd) => { const t = rd.getRenderTarget(); uF.uS.value = t ? t.height : rd.domElement.height; }; fx.layers.set(1); fx.renderOrder = 3; g.add(fx); } let beam = null; if (m.beam) { beam = faisceau(); beam.position.set(...m.beam); beam.layers.set(1); beam.renderOrder = 4; g.add(beam); }
      for (const [x, y, z, col, I] of m.lights) this.lights.push({ x: X(x, z), y: Y + y, z: Z(x, z), col: new THREE.Color(col), I }); g.updateMatrixWorld(true); this.root.add(g); this.vis.push({ g, ms, fx, beam, x: w.x, z: w.z, r: w.r });
    }
  }
  // place vide autour du lieu le plus proche, pour l'affichage ou les gardiens
  near(x, z) { let b = null, d = 1e9; for (const e of this.list) { const q = hypot(e.x - x, e.z - z); if (q < d) { d = q; b = e; } } return b && { place: b, d }; }
  update(dt, p, night = 0) {
    this.t += dt; uF.uT.value = this.t % 1000; uF.uN.value = night; const f = this.scene.fog; if (f?.far) uF.uFog.value.set(f.near, f.far);
    if ((this.k -= dt) < 0) { this.k = 0.2; const lim = Math.min(380, (f?.far || 380) + 8); for (const v of this.vis) { const d = hypot(v.x - p.x, v.z - p.z) - v.r; v.g.visible = d < lim; if (v.fx) v.fx.visible = d < 130; const sh = d < 48; for (const o of v.ms) o.castShadow = sh; if (v.beam) v.beam.visible = night > 0.05; }
      let b = null, bd = 34; for (const l of this.lights) { const d = hypot(l.x - p.x, (l.y - p.y) * 1.5, l.z - p.z); if (d < bd) { bd = d; b = l; } } if (b) { this.lamp.position.set(b.x, b.y, b.z); this.lamp.color.copy(b.col); } this.cur = b; this.dim = b ? Math.min(1, (34 - bd) / 8) : 0; }
    this.lamp.intensity = this.cur ? this.cur.I * this.dim * (0.35 + 0.65 * night) * (0.88 + 0.12 * sin(this.t * 9) * sin(this.t * 5.3)) : 0; for (const v of this.vis) if (v.beam) { v.beam.rotation.y = this.t * 0.45; v.beam.material.opacity = night * 0.55; }
  }
  dispose() { for (const v of this.vis) if (v.beam) { v.beam.geometry.dispose(); v.beam.material.dispose(); } this.scene.remove(this.root); this.lamp.dispose(); this.list = []; this.vis = []; this.lights = []; this.spots = []; }
}
