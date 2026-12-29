// Meteo : cycle du temps par ile, ciel, pluie / neige / sable / cendres, orage et foudre, ocean dechaine, effets sur la pirogue, les torches et les recuperateurs.
import * as THREE from 'three';
import { SEA, SEA_DIR, swellAt, seaDepth } from '../water.js';
import { RES } from '../flora.js';
import { G as GR } from '../models.js';
import { clamp, damp, lerp, rng, smooth } from '../util.js';
import { STATES, CLIMATE, LOCAL, DUR, CALM, GRACE, VIOLENT } from './meteo.data.js';
export const models = {}, spots = () => [];

const KEYS = ['cloud', 'dark', 'pre', 'wind', 'sea', 'vis', 'mist', 'bolt', 'chill'], LN = Math.log(620), val = (s, k) => (k === 'vis' ? Math.log(STATES[s].vis) : STATES[s][k]);
const vecOf = (s, o = {}) => { for (const k of KEYS) o[k] = val(s, k); const c = new THREE.Color(STATES[s].fc); o.r = c.r; o.g = c.g; o.b = c.b; return o; }, ALL = [...KEYS, 'r', 'g', 'b'];
const FALL = { // ce qui tombe : poussee du vent, chute, longueur, largeur, teinte, opacite, part affichee, flottement
  rain: { w: 6.5, y: -17, len: 0.62, wid: 0.011, c: [0.80, 0.90, 1.0], a: 0.5, n: 0.75, wob: 0 }, snow: { w: 13, y: -2.1, len: 0.05, wid: 0.05, c: [1.25, 1.3, 1.35], a: 0.95, n: 0.8, wob: 0.35 },
  sand: { w: 16, y: -0.7, len: 0.42, wid: 0.016, c: [1.25, 0.86, 0.48], a: 0.75, n: 1, wob: 0.12 }, ash: { w: 3, y: -1.1, len: 0.045, wid: 0.045, c: [0.30, 0.28, 0.31], a: 0.95, n: 0.55, wob: 0.4 } };
const N = 2600, NS = 380, CS = GR / 4, CN = 48, SEG = 64, BX = 22, BY = 15;
const V = new THREE.Vector3(), Q = new THREE.Vector3(), C1 = new THREE.Color(), C2 = new THREE.Color(), WARN = { tempete: 'Le ciel noircit et la mer grossit : une tempête arrive', orage: 'Le ciel noircit : un orage approche', blizzard: 'Le vent glacé se lève : un blizzard arrive', sable: 'L’horizon rougit : un vent de sable approche' };

const GROUND = /* glsl */`float ground(vec2 q){ ivec2 S = textureSize(uField, 0); vec2 g = clamp(q + float(S.x - 1)*.5, vec2(0.), vec2(float(S.x) - 1.01)); ivec2 i = ivec2(g); vec2 f = g - vec2(i); float b = texelFetch(uField, i + ivec2(0,1), 0).r, d = texelFetch(uField, i + ivec2(1,0), 0).r; bool lo = f.x + f.y <= 1.; float e = texelFetch(uField, lo ? i : i + ivec2(1), 0).r; return lo ? e + (d-e)*f.x + (b-e)*f.y : e + (b-e)*(1.-f.x) + (d-e)*(1.-f.y); }
  vec2 cover(vec2 q){ ivec2 i = ivec2(floor(q/${CS.toFixed(4)}) - uCovO); bool o = min(i.x, i.y) < 0 || max(i.x, i.y) >= ${CN}; vec2 c = texelFetch(uCov, clamp(i, ivec2(0), ivec2(${CN - 1})), 0).rg; return o ? vec2(-99., 0.) : c; }`;
const NOISE = /* glsl */`float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`;

export class Meteo {
  constructor(C) {
    this.C = C; this.hold = false; this.push = 1; this.V = vecOf('beau'); this.A = vecOf('beau'); this.B = vecOf('beau'); this.MU = { uWet: { value: 0 }, uGale: { value: 0 }, uWindD: { value: new THREE.Vector2(0.8, 0.6) }, uSkyM: { value: new THREE.Color() } };
    this.kind = 'rain'; this.pa = 0; this.wet = this.rain = this.snow = this.wind = this.sea = this.chill = 0; this.shelter = 0; this.flash = 0; this.wx = 0.8; this.wz = 0.6; this.scroll = 0; this.next = 12; this.th = []; this.imp = null; this.boltT = 9; this.sndT = 0; this.covT = 0; this.slowT = 0; this.sparkT = 0; this.eauB = null; this.said = {};
    const sc = C.water.scene, U = C.U;
    // couverture : pour chaque metre carre autour du joueur, hauteur du toit construit (ou -99)
    this.cov = new Float32Array(CN * CN * 2).fill(-99); this.covTex = new THREE.DataTexture(this.cov, CN, CN, THREE.RGFormat, THREE.FloatType); this.covTex.needsUpdate = true; this.covO = new THREE.Vector2(1e6, 0);
    this.PU = { uField: U.uField, uTime: U.uTime, uCov: { value: this.covTex }, uCovO: { value: this.covO }, uC: { value: new THREE.Vector3() }, uShift: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, -1, 0) }, uP: { value: new THREE.Vector4() }, uCol: { value: new THREE.Color() }, uA: { value: 0 }, uAmt: { value: 0 } };
    const r = rng(77), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = r(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'Pluie', uniforms: this.PU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `precision highp sampler2D; attribute vec4 aR; uniform sampler2D uField, uCov; uniform vec2 uCovO; uniform vec3 uC, uShift, uDir; uniform vec4 uP; uniform float uTime, uAmt; varying float vA;
      ${GROUND}
      void main(){ const vec3 S = vec3(${BX.toFixed(1)}, ${BY.toFixed(1)}, ${BX.toFixed(1)}); vec3 p = aR.xyz*S + uShift*(.85 + .05*floor(aR.w*6.)); p.xz += sin(uTime*1.7 + aR.w*50. + aR.yx*9.)*uP.z; p = uC + mod(p - uC + S*.5, S) - S*.5;
        vec3 e = p - cameraPosition; float d = length(e); vA = step(fract(aR.w*7.31), uAmt)*smoothstep(.5, 1.1, d)*(1. - .5*smoothstep(5., 12., d));
        if (p.y < cover(p.xz).x || p.y < max(ground(p.xz), 0.) - .05 || vA < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 sd = normalize(cross(uDir, e) + vec3(1e-4, 0., 0.)), up = uP.w > .5 ? normalize(cross(sd, e)) : -uDir; float w = max(uP.y, .0042*d); // au moins un pixel
        p += sd*position.x*w + up*position.y*max(uP.x, w); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 uCol; uniform float uA; varying float vA; void main(){ gl_FragColor = vec4(uCol, uA*vA);\n #include <colorspace_fragment>\n }' }));
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(NS * 3); for (let i = 0; i < sp.length; i++) sp[i] = r(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.splash = new THREE.Points(sg, new THREE.ShaderMaterial({ name: 'Eclaboussures', uniforms: this.PU, transparent: true, depthWrite: false, vertexShader: `precision highp sampler2D; uniform sampler2D uField, uCov; uniform vec2 uCovO; uniform vec3 uC; uniform float uTime, uAmt; varying float vA; ${NOISE} ${GROUND}
      void main(){ float t = uTime*(2.6 + position.z) + position.z*40., c = floor(t), k = t - c; vec2 q = vec2(h21(position.xy*91. + c*.73), h21(position.yx*57. + c*1.19))*18.; q = uC.xz + mod(q - uC.xz + 9., 18.) - 9.; vec2 cv = cover(q); float g = ground(q), y = cv.x > g ? cv.x : g; vA = step(position.x, uAmt)*step(k, .42)*step(cv.y, .5)*(1. - k*1.6);
        if (vA < .01 || (g < .03 && cv.x < g)) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
        vec4 v = viewMatrix*vec4(q.x + (position.z - .5)*k*.3, y + .03 + k*(.5 - k)*1.5, q.y, 1.); gl_Position = projectionMatrix*v; gl_PointSize = clamp(9./max(1., -v.z), 1., 4.); }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol*1.15, vA*.8);\n #include <colorspace_fragment>\n }' }));
    // eclair : rubans orientes vers la camera ; sert aussi aux petits arcs qui annoncent l'impact
    this.bp = new Float32Array(SEG * 12); const bg = new THREE.BufferGeometry(), bi = []; for (let i = 0; i < SEG; i++) bi.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); bg.setAttribute('position', new THREE.BufferAttribute(this.bp, 3)); bg.setIndex(bi);
    this.bolt = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xdfe6ff, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false }));
    for (const [m, o] of [[this.drops, 7], [this.splash, 6], [this.bolt, 8]]) { m.frustumCulled = false; m.renderOrder = o; m.visible = false; sc.add(m); }
    this.light = new THREE.PointLight(0x9fc4ff, 0, 26, 1.4); C.scene.add(this.light);
    // couche de nuages : dome dessine juste apres le ciel, avant le relief
    this.SU = { uK: { value: 0 }, uLit: { value: new THREE.Color() }, uDrk: { value: new THREE.Color() }, uO: { value: new THREE.Vector2() }, uFl: { value: 0 }, uFd: { value: new THREE.Vector3(0, 1, 0) }, uSunD: { value: C.env.sunDir } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.ShaderMaterial({ name: 'Nuages', uniforms: this.SU, side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.); }', fragmentShader: `uniform float uK, uFl; uniform vec3 uLit, uDrk, uFd, uSunD; uniform vec2 uO; varying vec3 vD; ${NOISE}
      float fb(vec2 p){ return vn(p)*.5 + vn(p*2.1 + 7.)*.27 + vn(p*4.3 + 3.)*.15 + vn(p*9.1)*.08; }
      void main(){ vec3 d = normalize(vD); if (d.y < .012) discard; vec2 q = d.xz/(d.y + .13)*1.25 + uO; q = floor(q*26.)/26.; float n = fb(q), m = fb(q + uSunD.xz*.22 + .02), th = mix(.86, .12, uK), a = smoothstep(th, th + .10, n)*smoothstep(.012, .13, d.y); if (a < .02) discard;
        float b = clamp((n - th)*1.5 + (m - n)*1.4, 0., 1.); b = floor(b*6.)/6.; vec3 c = mix(uLit, uDrk, b*(.55 + .45*uK)); float near = pow(max(dot(d, uFd), 0.), 5.); c += vec3(.62,.66,.95)*uFl*(.10 + near*1.1)*(.5 + n); gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }` })); this.dome.frustumCulled = false; this.dome.renderOrder = -8.5; this.dome.visible = false; C.scene.add(this.dome);
    this.patch(); this.reset();
  }
  // sol mouille et herbe couchee : on complete les materiaux du terrain et de l'herbe avant leur premiere compilation
  patch() {
    const { env, builds } = this.C, MU = this.MU, wrap = (m, id, f) => { const o = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { o.call(m, s, r); Object.assign(s.uniforms, MU); f(s); }; m.customProgramCacheKey = () => 'meteo-' + id; m.needsUpdate = true; };
    wrap(env.chunks[0].m.material, 'sol', (s) => { s.fragmentShader = 'uniform float uWet; uniform vec3 uSkyM;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `if (uWet > .01 && vWp.y > .02) { outgoingLight *= 1. - .38*uWet; vec2 pq = floor(vWp.xz*7.)/7.; float pud = step(1.02 - .36*uWet, vn(pq*.42 + 3.)*.75 + vn(pq*1.3)*.25)*step(.975, normalize(vWn).y); outgoingLight = mix(outgoingLight, uSkyM*.75, pud*.5); }\n#include <opaque_fragment>`); });
    wrap(env.grass.material, 'herbe', (s) => { s.vertexShader = 'uniform float uGale, uWet; uniform vec2 uWindD;\n' + s.vertexShader.replace('vec2 away = q - uCenter;', `if (!sea) { bend = bend*(1. + uGale*.8) + uWindD*uGale*(.62 + .38*sin(uTime*7. - dot(q, uWindD)*1.1 + aOff.z*3.)); hh *= 1. - .14*uWet - .22*uGale; }\n vec2 away = q - uCenter;`); });
    // les torches eteintes par la pluie ne comptent plus parmi les lumieres
    const up = builds.update.bind(builds); this.off = 0; builds.update = (dt, t, f) => { if (!this.off) return up(dt, t, f); const L = builds.list; builds.list = L.filter((b) => !b.out); up(dt, t, f); builds.list = L; for (const q of builds.flames) q.m.visible = !q.p.out; };
  }
  place() { this.covO.set(1e6, 0); this.eauB = null; }
  reset() { this.r = rng((this.C.W.seed || 1) * 31 + 17); this.n = 0; this.age = 0; this.q = []; this.said = {}; this.state = 'beau'; this.isle = this.C.G.player && this.C.W.seed ? this.C.env.biome : 'main'; this.left = 250 + this.rnd() * 60; this.T = 1; this.t = 1; vecOf('beau', this.V); vecOf('beau', this.A); vecOf('beau', this.B); this.kind = 'rain'; this.pa = this.wetV = this.flash = this.shelter = 0; this.th.length = 0; this.imp = null; this.bolt.visible = false; this.strike1 = null; this.eauB = null; this.isleT = 0; this.out(); this.expose(); }
  out() { this.off = this.C.builds.list.filter((b) => b.out).length; }
  rnd() { this.n++; return this.r(); }
  save() { const f = (v) => +v.toFixed(3), P = (o) => ALL.map((k) => f(o[k])); return { s: this.state, l: f(this.left), a: Math.round(this.age), q: this.q, n: this.n, i: this.isle, T: f(this.T), t: f(this.t), A: P(this.A), V: P(this.V), k: this.kind, w: f(this.wetV) }; }
  load(s) { this.reset(); if (!s || !STATES[s.s]) return; const G = (o, a) => ALL.forEach((k, i) => { if (Number.isFinite(a?.[i])) o[k] = a[i]; }); this.n = 0; this.r = rng((this.C.W.seed || 1) * 31 + 17); for (let i = 0; i < Math.min(s.n || 0, 1e5); i++) this.rnd(); Object.assign(this, { state: s.s, left: s.l, age: s.a, q: s.q || [], isle: s.i || 'main', T: s.T || 1, t: s.t || 0, kind: s.k || 'rain', wetV: s.w || 0 }); vecOf(s.s, this.B); G(this.A, s.A); G(this.V, s.V); this.pa = this.V.pre; this.out(); this.expose(); }

  // ---- cycle
  go(s, dur, T) { Object.assign(this.A, this.V); vecOf(s, this.B); this.state = s; this.left = dur; this.T = T; this.t = 0; }
  span([a, b]) { return a + (b - a) * this.rnd(); }
  advance() {
    const T = 34 + this.rnd() * 22; if (this.q.length) { const [s, d] = this.q.shift(); return this.go(s, d, s === 'tempete' || s === 'blizzard' || s === 'sable' ? 30 : T); }
    const cl = CLIMATE[this.isle] || CLIMATE.main; if (this.state !== 'beau') return this.go('beau', this.age < 700 ? 130 + this.rnd() * 60 : this.span(CALM) * cl.clear, T);
    const L = Object.entries(cl).filter(([k]) => k !== 'clear' && (this.age >= GRACE || !VIOLENT.includes(k))); let w = this.rnd() * L.reduce((a, [, v]) => a + v, 0), s = L[0][0]; for (const [k, v] of L) { s = k; if ((w -= v) <= 0) break; }
    const d = this.span(DUR[s]); if (!VIOLENT.includes(s)) return this.go(s, d, T);
    if (s === 'orage') { this.q.push([s, d], ['nuageux', 45]); this.go('nuageux', 65, 45); } else { this.q.push([s, d], [s === 'blizzard' ? 'neige' : 'nuageux', 55]); this.go('avis', this.span(DUR.avis), 50); } this.warn(s);
  }
  warn(s) { const C = this.C; if (C.G.mode === 'play' && !(C.env.cave > 0.5) && !this.mute) C.ui.msg(WARN[s], 6000); }
  /** Impose un etat (tests, autres modules). o.smooth : transition douce en secondes ; o.dur : duree. */
  force(s, o = {}) { if (!STATES[s]) return false; this.q = []; this.go(s, o.dur ?? 180, o.smooth || 0.001); if (!o.smooth) { this.t = this.T; vecOf(s, this.V); this.kind = STATES[s].k; this.pa = this.V.pre; this.wetV = STATES[s].k === 'rain' ? clamp(this.V.pre * 1.2) : 0; } this.expose(); return true; }
  step(dt) { // avance le temps qu'il fait, sans affichage : sert aussi au test de repartition
    this.age += dt; this.left -= dt; if (this.left <= 0 && !this.hold) this.advance();
    const isl = this.C.env.biome; if (isl !== this.isle) { this.isleT += dt; if (this.isleT > 6) { this.isle = isl; this.isleT = 0; const m = LOCAL[isl] || LOCAL.main, n = m[this.state]; this.q = this.q.map(([s, d]) => [m[s] || s, d]); if (n) this.go(n, this.left, 30); } } else this.isleT = 0;
    if (this.t < this.T) { this.t = Math.min(this.T, this.t + dt); const k = this.t / this.T, u = k * k * (3 - 2 * k); for (const x of ALL) this.V[x] = lerp(this.A[x], this.B[x], u); }
    const k = STATES[this.state].k, want = this.V.pre > 0.02 && this.B.pre > 0 && k !== this.kind ? 0 : this.V.pre; this.pa += clamp(want - this.pa, -dt * 0.25, dt * 0.25); if (this.pa < 0.02 && k !== this.kind) this.kind = k;
    const r = this.kind === 'rain' ? this.pa : 0; this.wetV = clamp(this.wetV + (r > 0.05 ? r * dt / 22 : -dt / 75)); }
  expose() { const V = this.V, p = this.push; this.rain = this.kind === 'rain' ? this.pa * p : 0; this.snow = this.kind === 'snow' ? this.pa * p : 0; this.wind = V.wind; this.sea = V.sea; this.wet = this.wetV; this.chill = V.chill; SEA.k = this.C.G?.mode === 'title' ? 0 : V.sea < 0.005 ? 0 : V.sea; }

  // ---- couverture
  cover(p) {
    const O = this.covO, b = this.C.builds, ox = Math.floor(p.x / CS) - CN / 2, oz = Math.floor(p.z / CS) - CN / 2; if (this.covT > 0 && Math.abs(ox - O.x) < 4 && Math.abs(oz - O.y) < 4 && b.boxes === this.covB) return; this.covT = 1.5; this.covB = b.boxes; O.set(ox, oz); const A = this.cov; A.fill(-99); for (let i = 1; i < A.length; i += 2) A[i] = 0;
    const put = (x0, x1, z0, z1, f) => { const i0 = Math.max(0, Math.ceil(x0 / CS - ox - 0.52)), i1 = Math.min(CN - 1, Math.floor(x1 / CS - ox - 0.48)), j0 = Math.max(0, Math.ceil(z0 / CS - oz - 0.52)), j1 = Math.min(CN - 1, Math.floor(z1 / CS - oz - 0.48)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = typeof f === 'number' ? f : b.rampY(f, (ox + i + 0.5) * CS, (oz + j + 0.5) * CS) - 0.15, k = (j * CN + i) * 2; if (y > A[k]) { A[k] = y; A[k + 1] = f === y ? 0 : 1; } } };
    for (const k of b.boxes) if (k.solid && Math.min(k.x1 - k.x0, k.z1 - k.z0) >= 0.8) put(k.x0, k.x1, k.z0, k.z1, k.y1); for (const q of b.ramps) put(q.x - GR / 2, q.x + GR / 2, q.z - GR / 2, q.z + GR / 2, q);
    this.covTex.needsUpdate = true;
  }
  coverAt(x, z) { const i = Math.floor(x / CS) - this.covO.x, j = Math.floor(z / CS) - this.covO.y; return i < 0 || j < 0 || i >= CN || j >= CN ? -99 : this.cov[(j * CN + i) * 2]; }
  /** Vrai si un toit, un plancher ou la roche protege ce point du ciel. */
  covered(x, y, z) { const C = this.C; if (C.heightAt(x, z) > y + 1.2) return true; const b = C.builds; for (const k of b.boxes) if (k.solid && k.y0 > y + 0.4 && x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1) return true; for (const q of b.ramps) if (b.rampY(q, x, z) > y + 0.8) return true; return false; }

  // ---- jeu
  update(dt, p) {
    const C = this.C, G = C.G; this.step(dt); this.expose(); this.covT -= dt; this.cover(p);
    const roof = this.covered(p.x, p.y, p.z), out = !roof && !p.dive; this.roofed = roof; this.shelter = damp(this.shelter, roof ? 1 : 0, 3, dt);
    if (this.rain > 0.1 && out && !G.dead && !G.god && p.thirst < 70) p.thirst = Math.min(70, p.thirst + this.rain * 0.42 * dt);
    if (this.chill > 0.3 && out && C.zone === 'frost' && !G.ride && !G.god && C.shore(p.x, p.z) > 4 && !G.has('cloak') && !G.fireNear(p.x, p.z)) p.cold = Math.min(60, (p.cold || 0) + this.chill * 0.9 * dt);
    if ((this.slowT -= dt) < 0) { this.slowT = 1; this.slow(1); }
    this.storm(dt, p); this.boats(dt, p);
    if (this.sea > 0.05) for (const e of C.fish.list) { const y = swellAt(e.x, e.z) - 0.4; if (e.y > y) e.y = y; } // les poissons restent sous la vague
  }
  slow(dt) { // une fois par seconde : recuperateurs et torches
    let off = 0; const R = this.rain; for (const b of this.C.builds.list) {
      if (b.type === 'collector') { if (R > 0.05 && (b.w ?? 1) < 5 && !this.covered(b.x, b.y + 0.8, b.z)) b.w = Math.min(5, (b.w ?? 1) + R * dt / 9); }
      else if (b.type === 'torch') { const wet = R > 0.05 && !this.covered(b.x, b.y + 1, b.z); if (!wet && !b.soak) continue; b.soak = clamp((b.soak || 0) + (wet ? R / 28 : -1 / 20) * dt); if (b.soak >= 1 && !b.out) { b.out = true; this.C.G.snd.play('zap', { x: b.x, y: b.y + 1.5, z: b.z, vol: 0.15, rate: 0.6 }); if (!this.said.torch) { this.said.torch = 1; this.C.ui.msg('La pluie éteint tes torches à découvert'); } } else if (b.soak < 0.15 && b.out) { b.out = false; } if (b.out) off++; } }
    if (this.off && !off) for (const q of this.C.builds.flames) q.m.visible = true; this.off = off; }

  // ---- pirogue dans la houle
  boats(dt, p) {
    const C = this.C, G = C.G, S = this.sea; for (const b of C.canoes.list) { const near = Math.hypot(b.x - p.x, b.z - p.z) < 90; if (!near) continue; const k = S > 0.02 ? seaDepth(b.x, b.z) * S : 0, on = G.ride === b, m = b.m; if (k <= 0 && !b.tp && !b.tr) continue;
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), e = 1.3, h = (x, z) => swellAt(x, z), pt = Math.atan2(h(b.x + fx * e, b.z + fz * e) - h(b.x - fx * e, b.z - fz * e), 2 * e), rl = Math.atan2(h(b.x - fz * 0.8, b.z + fx * 0.8) - h(b.x + fz * 0.8, b.z - fx * 0.8), 1.6);
      const op = b.tp || 0; b.tp = damp(op, k > 0 ? pt : 0, 9, dt); b.tr = damp(b.tr || 0, k > 0 ? rl * 1.15 : 0, 6, dt); if (k <= 0 && Math.abs(b.tp) + Math.abs(b.tr) < 1e-3) b.tp = b.tr = 0;
      m.rotation.order = 'YXZ'; m.rotation.x += b.tp; m.rotation.z += b.tr; m.position.y = Math.max(h(b.x, b.z), C.heightAt(b.x, b.z) + 0.08);
      if (k <= 0.05) continue; const w = (on ? 1 : 0.35) * k * dt; b.kx += this.wx * 2.1 * w; b.kz += this.wz * 2.1 * w; if (!on) continue;
      const side = Math.abs(fx * SEA_DIR[1] - fz * SEA_DIR[0]); b.w += (SEA_DIR[0] * -fz + SEA_DIR[1] * fx) * 0 + Math.sin(C.U.uTime.value * 0.9 + b.x * 0.1) * 0.22 * k * dt;
      if (op < -0.04 && b.tp >= -0.04 && k > 0.35 && b.v > 1.5) { C.burst(b.x + fx * 1.9, b.y + 0.25, b.z + fz * 1.9, 0xe6f6ff, 14, 2.4, 0.07); G.snd.play('splash', { x: b.x, y: 0, z: b.z, vol: 0.5 * k }); }
      const eau = b.eau || 0; b.eau = clamp(eau + (side > 0.8 && k > 0.4 ? 0.05 * k : -0.045) * dt); if (side > 0.8 && k > 0.4) { b.sp = (b.sp || 0) - dt; if (b.sp < 0) { b.sp = 1.3; C.burst(b.x, b.y + 0.4, b.z, 0xdff2ff, 9, 1.7, 0.06); G.snd.play('splash', { x: b.x, y: 0, z: b.z, vol: 0.4 }); } }
      if (b.eau > 0.3 && !this.said.eau) { this.said.eau = 1; C.ui.msg('La pirogue embarque de l’eau ! Présente la proue aux vagues', 6000); } if (b.eau < 0.05) this.said.eau = 0;
      b.v *= Math.exp(-dt * 0.22 * b.eau); if (b.eau >= 1 && !G.god) { b.hp -= 2.4 * dt; if (b.hp < 40 && !this.said.hp) { this.said.hp = 1; C.ui.msg('La coque cède ! Rejoins la terre'); } if (b.hp <= 0) { G.bumpBoat(0, 0); C.ui.msg('Nage : le courant te porte vers la côte', 6000); } } }
    const r = G.ride; if (r && this.sea < 0.05 && r.eau) r.eau = Math.max(0, r.eau - dt * 0.08); }
  gauges() { const b = this.C.G.ride; return b && b.eau > 0.03 ? [{ id: 'eau_pirogue', n: 'Eau à bord', v: b.eau, c: '#4ab8ff', low: b.eau > 0.7 }] : []; }
  mods() { const s = this.pa > 0.6 && (this.kind === 'snow' || this.kind === 'sand') && !this.roofed ? this.V.wind : 0; return s > 0.8 ? { speed: 0.9 } : null; }

  // ---- orage
  storm(dt, p) {
    const C = this.C, G = C.G; for (let i = this.th.length - 1; i >= 0; i--) { const q = this.th[i]; if ((q.t -= dt) > 0) continue; this.th.splice(i, 1); const cave = C.env.cave || 0; G.snd.play(q.n, { x: p.x + q.x * 9, y: p.y + 4, z: p.z + q.z * 9, vol: q.v * (1 - 0.7 * cave) }); if (q.v > 1 && cave < 0.5) p.shake = Math.max(p.shake || 0, 0.25); }
    const im = this.imp; if (im) return this.charge(dt, p, im);
    if (this.V.bolt < 0.01 || this.push < 0.5) return; if ((this.next -= dt) > 0) return; this.next = Math.max(7, (0.55 + Math.random() * 0.9) / this.V.bolt); if (Math.random() < 0.27 && !(C.env.cave > 0.3) && !p.dive && this.aim(p)) return;
    const a = Math.random() * 6.283, d = 110 + Math.random() ** 1.5 * 620, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; this.fire(x, Math.max(0, C.heightAt(x, z)), z); }
  // point d'impact : les hauteurs et les arbres attirent la foudre
  aim(p) {
    const C = this.C; let best = null, bs = -1e9; const atSea = C.shore(p.x, p.z) < 0, add = (x, z, y, s, tree) => { const d = Math.hypot(x - p.x, z - p.z); if (d < (C.G.ride ? 8 : 5) || d > 42 || Math.abs(x) > 340 || Math.abs(z) > 340) return; s += y * 0.7 + Math.random() * 6; if (s > bs) { bs = s; best = { x, y, z, tree, t: 2.8, z0: 0 }; } };
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, d = 7 + Math.random() * 32, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, h = C.heightAt(x, z); if (h > 0 || atSea) add(x, z, Math.max(h, 0), 0); }
    for (const e of C.flora.near(p.x, p.z, 32)) if (RES[e.t]?.fall && !e.cave) add(e.x, e.z, e.y, 5, e);
    if (!C.G.ride && !this.roofed && best && p.y > best.y - 1 && p.y > 6 && Math.random() < 0.6) best = { x: p.x + 1.5, y: p.y, z: p.z, t: 3, z0: 0 }; // expose sur une crete
    if (!best) return false; this.imp = best; return true; }
  strikeAt(x, z, t = 2.8) { this.imp = { x, y: Math.max(0, this.C.heightAt(x, z)), z, t, z0: 0 }; } // pour les tests
  charge(dt, p, im) {
    const C = this.C, G = C.G; im.T ??= im.t; if (!im.z0) { im.z0 = 1; G.snd.play('zap', { x: im.x, y: im.y + 1, z: im.z, vol: 1.6 }); if (!this.said.zap && Math.hypot(im.x - p.x, im.z - p.z) < 26) { this.said.zap = 1; C.ui.msg('Ça grésille ! Éloigne-toi des étincelles', 5000); } }
    im.t -= dt; const k = 1 - im.t / im.T; if (im.z0 === 1 && im.t < 1.3) { im.z0 = 2; G.snd.play('zap', { x: im.x, y: im.y + 1, z: im.z, vol: 2, rate: 1.2 }); }
    if ((this.sparkT -= dt) < 0) { this.sparkT = 0.09; this.arcs(im, k); C.burst(im.x + (Math.random() - 0.5) * 2, im.y + 0.2, im.z + (Math.random() - 0.5) * 2, 0xaed4ff, 2 + Math.round(k * 4), 1.5 + k * 2, 0.05); }
    this.light.position.set(im.x, im.y + 1.2, im.z); this.light.intensity = (10 + 60 * k) * (0.6 + 0.4 * Math.random());
    if (im.t > 0) return; this.imp = null; this.fire(im.x, im.y, im.z, true); C.burst(im.x, im.y + 0.3, im.z, 0xfff6d8, 26, 5, 0.12); C.burst(im.x, im.y + 0.2, im.z, 0x3a3540, 16, 3, 0.14); const e = im.tree; if (e?.alive) { const a = Math.random() * 6.283; C.flora.kill(e, { x: Math.cos(a), z: Math.sin(a) }); G.snd.play('crack', C.at(e)); C.burst(e.x, e.y + 3, e.z, 0xff9a3a, 18, 3, 0.1); }
    const dx = p.x - im.x, dz = p.z - im.z, d = Math.hypot(dx, dz); p.shake = Math.max(p.shake || 0, clamp(1 - d * 0.02)); if (d < 5 && !this.roofed && !p.dive && Math.abs(p.y - im.y) < 7 && !G.god) { if (G.ride) G.ride.hp -= 15; G.hurt(55 * (1.05 - d / 6), dx / (d || 1), dz / (d || 1), 'foudre'); } }
  seg(i, x0, y0, z0, x1, y1, z1, w0, w1) { const c = this.C.camera.position, P = this.bp, o = i * 12; V.set(x1 - x0, y1 - y0, z1 - z0); Q.set(x0 - c.x, y0 - c.y, z0 - c.z); V.cross(Q).normalize(); P[o] = x0 - V.x * w0; P[o + 1] = y0 - V.y * w0; P[o + 2] = z0 - V.z * w0; P[o + 3] = x0 + V.x * w0; P[o + 4] = y0 + V.y * w0; P[o + 5] = z0 + V.z * w0; P[o + 6] = x1 - V.x * w1; P[o + 7] = y1 - V.y * w1; P[o + 8] = z1 - V.z * w1; P[o + 9] = x1 + V.x * w1; P[o + 10] = y1 + V.y * w1; P[o + 11] = z1 + V.z * w1; }
  show(n, t) { const g = this.bolt.geometry; g.setDrawRange(0, n * 6); g.attributes.position.needsUpdate = true; this.bolt.visible = true; this.bolt.material.opacity = 1; this.boltT = 0; this.boltL = t; }
  arcs(im, k) { let n = 0; const R = Math.random, w = Math.max(0.012, this.C.camera.position.distanceTo(V.set(im.x, im.y, im.z)) * 0.002); for (let a = 0; a < 7; a++) { let x = im.x + (R() - 0.5) * 2.4, z = im.z + (R() - 0.5) * 2.4, y = im.y + 0.03; for (let s = 0; s < 4; s++) { const nx = x + (R() - 0.5) * 0.7, ny = y + (0.12 + R() * 0.4) * (0.5 + k), nz = z + (R() - 0.5) * 0.7; this.seg(n++, x, y, z, nx, ny, nz, w, w * 0.7); x = nx; y = ny; z = nz; } } this.show(n, 0.07); }
  fire(x, y, z, hit) {
    const C = this.C, cam = C.camera.position, d = Math.hypot(x - cam.x, z - cam.z), R = Math.random, H = 135 + R() * 40, K = 15, w = Math.max(0.07, d * 0.0034); let n = 0, px = x + (R() - 0.5) * 70, py = y + H, pz = z + (R() - 0.5) * 70; const sx = px, sz = pz;
    for (let i = 1; i <= K; i++) { const k = i / K, j = (1 - k) * 15 + (i < K ? 1.2 : 0), nx = lerp(sx, x, k) + (R() - 0.5) * j, nz = lerp(sz, z, k) + (R() - 0.5) * j, ny = y + H * (1 - k) ** 1.8; this.seg(n++, px, py, pz, nx, ny, nz, w, w); if (i > 2 && i < K - 2 && R() < 0.5 && n < SEG - 12) { let bx = nx, by = ny, bz = nz; const ax = (R() - 0.5) * 17, az = (R() - 0.5) * 17, m = 3 + ((R() * 4) | 0); for (let q = 0; q < m; q++) { const cx = bx + ax * (0.5 + R()) * 0.7, cy = by - 4 - R() * 7, cz = bz + az * (0.5 + R()) * 0.7; if (cy < y + 3) break; this.seg(n++, bx, by, bz, cx, cy, cz, w * 0.55 * (1 - q / m) + w * 0.12, w * 0.55 * (1 - (q + 1) / m) + w * 0.08); bx = cx; by = cy; bz = cz; } } px = nx; py = ny; pz = nz; }
    this.show(n, 0.34); this.strike1 = { t: 0, a: clamp(1.15 - d / 700, 0.35, 1), two: R() < 0.6 }; this.SU.uFd.value.set(x - cam.x, 260, z - cam.z).normalize(); this.light.position.set(x, y + 3, z); this.hit = hit;
    const l = d || 1, dirx = (x - cam.x) / l, dirz = (z - cam.z) / l; this.th.push({ t: d / 340, x: dirx, z: dirz, n: d < 230 ? 'thunder' : 'thunder_far', v: hit ? 1.5 : clamp(1.25 - d / 900, 0.35, 1.1) }); }

  // ---- ciel, brume, lumiere, affichage. Appele juste apres env.update, donc tout est repart de zero a chaque image.
  env(dt, f) {
    const C = this.C, G = C.G, env = C.env, V1 = this.V, title = G.mode === 'title', sky = env.sky.material.uniforms, top = sky.uTop.value, hor = sky.uHor.value, W = C.water; this.push = clamp(this.push + (this.hold ? -dt : dt) * 0.4); const on = title ? 0 : this.push, air = 1 - smooth(0.05, 0.6, env.cave || 0), t = C.U.uTime.value;
    if (title) { SEA.k = 0; } const wa = Math.atan2(0.6, 0.8) + Math.sin(t * 0.021) * 0.35 + Math.sin(t * 0.0073 + 2) * 0.3; this.wx = Math.cos(wa); this.wz = Math.sin(wa); this.scroll += dt * (0.006 + V1.wind * 0.034);
    // flash : une montee franche mais moderee, une replique au plus
    let fl = 0; const s1 = this.strike1; if (s1) { s1.t += dt; const o = G.opt.flash, amp = o === undefined || o === true ? 1 : clamp(+o || 0); fl = Math.exp(-s1.t / 0.1) * s1.a; if (s1.two && s1.t > 0.2 && amp > 0.5) fl += Math.exp(-(s1.t - 0.2) / 0.13) * 0.6 * s1.a; fl *= amp; if (s1.t > 1.2) this.strike1 = null; } this.flash = fl * (title ? 0 : 1);
    const b = this.bolt; if (b.visible) { this.boltT += dt; const u = this.boltT; b.material.opacity = this.boltL < 0.1 ? 0.9 : u < 0.13 ? 1 : u < 0.2 ? 0.25 : clamp(1.6 - (u - 0.2) * 9); if (u > this.boltL || title) b.visible = false; }
    if (!this.imp) this.light.intensity = this.hit && s1 ? 420 * Math.exp(-s1.t / 0.09) : 0;
    const cl = V1.cloud * on, dk = V1.dark * on, ln = lerp(LN, V1.vis, on), day = 1 - env.night, fk = clamp((LN - ln) / (LN - Math.log(42))), lit = lerp(0.075, 1, day * day * (3 - 2 * day)); let near = C.scene.fog.near;
    const lum = hor.r * 0.3 + hor.g * 0.5 + hor.b * 0.2, gl = lum * (1 - 0.62 * dk); const nb = 1 - day; C1.setRGB(gl * (0.88 - 0.2 * nb), gl * (0.98 - 0.04 * nb), gl * (1 + 0.35 * nb)); C2.setRGB(V1.r * lit * (1 - 0.25 * nb), V1.g * lit, V1.b * lit * (1 + 0.35 * nb)).multiplyScalar(1 - 0.12 * dk); const kc = Math.min(1, cl * 1.15);
    if (cl > 0.01 || fk > 0.02) {
      top.lerp(C1, kc * 0.9).multiplyScalar(1 - 0.32 * dk * kc); hor.lerp(C1, kc * 0.85).lerp(C2, clamp(fk * 1.6 - 0.25)); top.lerp(C2, clamp(fk * 1.9 - 0.75)); sky.uHaze.value = lerp(sky.uHaze.value, 1, Math.min(1, kc + fk));
      C.scene.fog.color.lerp(hor, air); if (!W.underwater) { const far = Math.exp(ln); C.scene.fog.far = lerp(C.scene.fog.far, Math.min(C.scene.fog.far, far), air); C.scene.fog.near = near = lerp(near, Math.min(near, far * 0.045 + (far > 120 ? (far - 120) * 0.12 : 0)), air); }
      env.sun.intensity *= 1 - 0.86 * kc * air; env.hemi.intensity *= lerp(1, 1.12 - 0.42 * dk, kc * air); env.hemi.color.lerp(C1.multiplyScalar(1 / Math.max(0.05, gl) * lerp(0.35, 0.85, day)), kc * 0.6 * air); C.U.uMist.value = Math.max(C.U.uMist.value, V1.mist * on * air);
      C1.setRGB(gl * 0.95, gl, gl * 1.05); for (let i = 0; i < 4; i++) env.clouds[i].material.color.lerp(C1, kc * 0.95); }
    const puff = 1 - smooth(0.3, 0.75, Math.max(kc, fk)); if (puff !== this.puff) { this.puff = puff; for (const m of env.clouds) { const s = (m.userData.s0 ??= m.scale.x); m.scale.set(s * (0.3 + 0.7 * puff), s * puff + 1e-3, 1); m.visible = puff > 0.02; } } // les petits nuages blancs se fondent dans la couche
    if (fl > 0.003) { const o = fl * air; hor.r += 0.20 * o; hor.g += 0.22 * o; hor.b += 0.32 * o; C.scene.fog.color.r += 0.13 * o; C.scene.fog.color.g += 0.15 * o; C.scene.fog.color.b += 0.22 * o; env.hemi.intensity += 1.9 * o; }
    // dome de nuages
    const dome = this.dome; dome.visible = cl > 0.03; if (dome.visible) { const S = this.SU; S.uK.value = cl; S.uO.value.set(-this.scroll * 0.8, -this.scroll * 0.6); const g2 = lum * lerp(1.18, 0.5, dk); S.uLit.value.setRGB(g2 * (0.97 - 0.2 * nb), g2, g2 * (1.04 + 0.3 * nb)).lerp(C2, clamp(fk * 1.7 - 0.6)); S.uDrk.value.setRGB(gl * 0.50, gl * 0.60, gl * 0.66).lerp(C2, clamp(fk * 1.7 - 0.6)); S.uFl.value = fl; }
    this.MU.uSkyM.value.copy(hor); this.MU.uWet.value = title ? 0 : this.wetV; this.MU.uGale.value = title ? 0 : smooth(0.3, 1, V1.wind) * this.push; this.MU.uWindD.value.set(this.wx, this.wz);
    // particules : meme boite repliee autour de la camera ; le decalage est cumule ici pour que le vent puisse changer
    const F = FALL[this.kind], amt = this.pa * on, P = this.PU, cam = C.camera.position, vx = this.wx * F.w * V1.wind, vz = this.wz * F.w * V1.wind, sh = P.uShift.value; sh.x = (sh.x + vx * dt) % (BX * 20); sh.y = (sh.y + F.y * dt) % (BY * 20); sh.z = (sh.z + vz * dt) % (BX * 20);
    const vis = amt > 0.015 && !W.underwater; this.drops.visible = vis; this.splash.visible = vis && this.kind === 'rain'; W.rain = this.kind === 'rain' ? amt : 0; W.fog = smooth(0, 0.3, fk) * air;
    if (vis) { P.uC.value.copy(cam); P.uDir.value.set(vx, F.y, vz).normalize(); const gust = this.kind === 'snow' ? smooth(0.5, 1, V1.wind) : 0; P.uP.value.set(F.len + gust * 0.24, F.wid * (1 - 0.35 * gust), F.wob, F.wob && F.len < 0.1 && !gust ? 1 : 0); P.uAmt.value = amt * (this.kind === 'snow' ? 0.45 + 0.55 * gust : F.n); P.uA.value = F.a; const u = Math.max(0.10, lum * 0.8 + 0.05) + fl * 0.6; P.uCol.value.setRGB(F.c[0] * u, F.c[1] * u, F.c[2] * u); }
    const rd = G.ride; if (rd && !title && (rd.tp || rd.tr) && G.mode !== 'win') { C.camera.rotation.x += rd.tp * 0.45; C.camera.rotation.z += rd.tr * 0.45; C.camera.position.y = Math.max(C.camera.position.y, swellAt(cam.x, cam.z) + 0.5); }
    this.sound(f, title, air);
  }
  sound(f, title, air) { const S = this.C.G.snd, now = performance.now(); if (now - this.sndT < 100) return; this.sndT = now; if (!S.c || !S.loop) return; const C = this.C, m = C.G.mode, calm = title ? 0 : m === 'pause' || m === 'inv' || m === 'book' ? 0.5 : 1, a = 0.12 + 0.88 * air, r = this.rain, sl = this.shelter, w = smooth(0.4, 1, this.wind), D = C.shore(f.x, f.z), blow = this.kind === 'snow' || this.kind === 'sand' ? this.pa * this.push : 0;
    S.storm = title ? 0 : Math.max(r, w, blow) * air; S.loop('amb_rain', Math.sqrt(r) * (1 - 0.86 * sl) * air * calm); S.loop('amb_roof', Math.sqrt(r) * sl * (0.25 + 0.75 * air) * calm); S.loop('amb_gale', w * (1 - 0.55 * sl) * (1 - 0.35 * blow) * a * calm); S.loop('amb_rough', smooth(0.2, 1, this.sea) * clamp(1.1 - Math.max(0, D) / 75) * (1 - 0.5 * sl) * a * calm); S.loop('amb_blow', blow * smooth(0.3, 0.9, this.wind) * (1 - 0.7 * sl) * a * calm); }
}
