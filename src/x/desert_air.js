// Outils communs a l'Ile Rouge et a l'Ile de Cendre : air qui tremble, bouffees de particules, reglages du sol.
import * as THREE from 'three';
import { heightAt, shore, biomeAt, trailAt, lavaAt, W, U, reachable } from '../world.js';
import { SLOPE_MAX, HALF, WORLD } from '../size.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const NOISE = /* glsl */`
  float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h2(i), h2(i + vec2(1.,0.)), f.x), mix(h2(i + vec2(0.,1.)), h2(i + 1.), f.x), f.y); }
  vec3 G(vec3 c){ return pow(max(c, vec3(.0001)), vec3(2.2)); }
`;
/** Brume de la scene pour les matieres maison. */
export const FOG = { uFogC: { value: new THREE.Color() }, uFogR: { value: new THREE.Vector2(70, 560) } };
export const syncFog = (scene) => { const f = scene.fog; if (!f) return; FOG.uFogC.value.copy(f.color); FOG.uFogR.value.set(f.near, f.far); };

// ---- air brulant : l'image deja dessinee est recopiee puis ondule autour de l'horizon. Un seul appel, invisible au repos.
let haze = null;
export function airHaze(scene) {
  if (haze) return haze; const u = { uTex: { value: null }, uRes: { value: new THREE.Vector2(2, 2) }, uT: U.uTime, uK: { value: 0 }, uH: { value: 0 }, uRoll: { value: 0 } };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D uTex; uniform vec2 uRes; uniform float uT, uK, uH; void main(){ vec2 p = gl_FragCoord.xy; float y = p.y/uRes.y*2. - 1. - uH, b = exp(-y*y*(y > 0. ? 16. : 9.)) * uK;
      vec2 o = vec2(sin(p.y*.21 + uT*5.2) + .6*sin(p.y*.093 - uT*3.1 + p.x*.02), .7*sin(p.x*.11 + p.y*.17 - uT*6.3)) * b; gl_FragColor = texture2D(uTex, clamp((p + floor(o*2.4 + .5)), vec2(.5), uRes - .5)/uRes); }` }));
  m.frustumCulled = false; m.renderOrder = 900; m.layers.set(1); m.visible = false; scene.add(m); let tex = null; const want = {}; const cur = new THREE.Vector4();
  m.onBeforeRender = (r) => { const t = r.getRenderTarget(), w = t ? t.width : 0, h = t ? t.height : 0; if (!w) return; r.getCurrentViewport(cur); if (!tex || tex.image.width !== w || tex.image.height !== h) { tex?.dispose(); tex = new THREE.FramebufferTexture(w, h); tex.type = t.texture.type; tex.format = THREE.RGBAFormat; tex.minFilter = tex.magFilter = THREE.NearestFilter; u.uTex.value = tex; u.uRes.value.set(w, h); } r.copyFramebufferToTexture(tex); };
  return (haze = { set(id, k) { want[id] = k; let a = 0; for (const q in want) a = Math.max(a, want[q]); u.uK.value = a; m.visible = a > 0.03; }, look(cam) { const e = cam.matrixWorld.elements, dy = -e[9], l = Math.hypot(e[8], e[10]) || 1e-3; u.uH.value = clamp((-dy / l) * cam.projectionMatrix.elements[5], -3, 3); } });
}

// ---- bouffees : points rendus en gros pixels, alpha premultiplie (0 : lueur, 1 : fumee opaque)
export class Puffs {
  constructor(scene, n = 240) {
    this.n = n; this.i = 0; this.live = 0; this.a = Array.from({ length: n }, () => ({ l: 0, L: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 1, k: 0, r: 0, gn: 0, b: 0, o: 1 }));
    const g = new THREE.BufferGeometry(); this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.S = new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('aC', this.C); g.setAttribute('aS', this.S);
    const u = { uS: { value: 360 }, ...FOG }; this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aC; attribute vec2 aS; uniform float uS; uniform vec2 uFogR; varying vec4 vC; varying float vK, vF; void main(){ vec4 m = modelViewMatrix*vec4(position, 1.); float d = -m.z; gl_Position = projectionMatrix*m; gl_PointSize = min(130., max(1., aS.x*uS*projectionMatrix[1][1]*.5/max(d, .1))); vC = aC; vC.a *= mix(smoothstep(.4, 2.2, d), smoothstep(.6, 6., d), aS.y); vK = aS.y; vF = smoothstep(uFogR.x, uFogR.y*1.3, d); }',
      fragmentShader: 'uniform vec3 uFogC; varying vec4 vC; varying float vK, vF; void main(){ vec2 q = (floor(gl_PointCoord*7.) + .5)/7. - .5; float r = length(q)*2.; if (r > 1.) discard; vec3 c = vC.rgb*(vK > .5 ? .72 + .5*(.5 - q.y) : 1.6 - r); c = mix(c, uFogC, vF*vK); float a = vC.a*(1. - vF*(1. - vK)); gl_FragColor = vec4(c*a, a*vK); }' }));
    this.m.onBeforeRender = (rd) => { const t = rd.getRenderTarget(); u.uS.value = t ? t.height : rd.domElement.height; }; this.m.frustumCulled = false; this.m.layers.set(1); this.m.renderOrder = 6; this.m.visible = false; this.c = new THREE.Color(); scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, life, size, grow, color, smoke, alpha = 1, grav = 0) { const q = this.a[this.i = (this.i + 1) % this.n]; this.c.set(color); q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.l = q.L = life; q.s = size; q.k = grow; q.r = this.c.r; q.gn = this.c.g; q.b = this.c.b; q.o = alpha; q.sm = smoke; q.g = grav; }
  update(dt) { let n = 0; const P = this.P.array, C = this.C.array, S = this.S.array; for (const q of this.a) { if (q.l <= 0) continue; q.l -= dt; if (q.l <= 0) continue; q.vy -= q.g * dt; const k = 1 - Math.min(0.9, dt * 0.7); q.vx *= k; q.vz *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const t = 1 - q.l / q.L; P[n * 3] = q.x; P[n * 3 + 1] = q.y; P[n * 3 + 2] = q.z; C[n * 4] = q.r; C[n * 4 + 1] = q.gn; C[n * 4 + 2] = q.b; C[n * 4 + 3] = q.o * Math.min(1, t * 9) * Math.min(1, (1 - t) * 2.4); S[n * 2] = q.s * (1 + q.k * t); S[n * 2 + 1] = q.sm; n++; }
    this.m.visible = n > 0; this.m.geometry.setDrawRange(0, n); if (n) { this.P.needsUpdate = this.C.needsUpdate = this.S.needsUpdate = true; } this.live = n; }
  clear() { for (const q of this.a) q.l = 0; this.m.visible = false; }
}

// ---- sol : choix de replats accessibles a pied depuis la plage de l'ile
const W1 = WORLD + 1;
export function relief(x, z, r) { let lo = 1e9, hi = -1e9; for (let i = 0; i < 10; i++) for (const m of [1, 0.55]) { const h = heightAt(x + Math.cos(i * 0.628) * r * m, z + Math.sin(i * 0.628) * r * m); if (h < lo) lo = h; if (h > hi) hi = h; } const h = heightAt(x, z); return [Math.min(lo, h), Math.max(hi, h)]; }
export const trailNear = (x, z, r) => { let m = trailAt(x, z); for (let i = 0; i < 12; i++) for (const k of [1, 0.5]) m = Math.max(m, trailAt(x + Math.cos(i * 0.5236) * r * k, z + Math.sin(i * 0.5236) * r * k)); return m; };
export const lavaNear = (x, z, r) => { let m = lavaAt(x, z); for (let i = 0; i < 12; i++) for (const k of [1, 0.5]) m = Math.max(m, lavaAt(x + Math.cos(i * 0.5236) * r * k, z + Math.sin(i * 0.5236) * r * k)); return m; };
export const doorsOf = (isl) => W.caves.filter((c) => c.island === isl).flatMap((c) => [c.entrance, ...(c.exits || [])]);
/** Cases de l'ile atteignables a pied : (x, z) => bool */
export function walkable(isl) { const m = reachable(...W.landings[isl], true, null, null, SLOPE_MAX * 0.86); return (x, z) => !!m[Math.round(z + HALF) * W1 + Math.round(x + HALF)]; }
/** Grille de points d'une ile : [x, z, distance au rivage] */
export function grid(isl, st, min) { const I = W.islands.find((i) => i.id === isl), L = []; for (let z = I.z - 122; z <= I.z + 122; z += st) for (let x = I.x - 122; x <= I.x + 122; x += st) { const d = shore(x, z); if (d > min && biomeAt(x, z) === isl) L.push([x, z, d]); } return L; }
/** Couronne posee sur le sol. rows : [rayon, (sol) => hauteur], du centre vers l'exterieur. */
export function ringOnGround(x, z, rows, seg, wob) { const pos = [], uv = [], n = rows.length, at = (i, s) => { const a = (s % seg) / seg * 6.28319, r = rows[i][0] * (1 + wob(a, i)), X = Math.cos(a) * r, Z = Math.sin(a) * r; return [X, rows[i][1](heightAt(x + X, z + Z), a), Z]; };
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const A = at(i, s), B = at(i, s + 1), C = at(i + 1, s), D = at(i + 1, s + 1); for (const p of [A, B, C, B, D, C]) { pos.push(...p); uv.push(p[0] * 0.8, p[2] * 0.8); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }
