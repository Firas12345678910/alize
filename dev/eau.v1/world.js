import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { clamp, lerp, smooth, fbm, noise, rng } from './util.js';
import { WATER_GLSL } from '../../src/water.js';
export const biomeAt = (x, z) => (shore(x, z) < -25 ? 'sea' : globalThis.__biome || 'main');

export const WORLD = 256, N = 256;
export const HILL = { x: -26, z: -30 };
const H = new Float32Array((N + 1) * (N + 1)), MASK = new Float32Array(H.length), BASE = new Float32Array(H.length);
const ISLETS = [[104, -58, 13, 4.5], [-104, 66, 12, 3.6], [62, 108, 11, 3.2], [-60, -112, 10, 3.8]];

export function shore(x, z) { // distance en metres a l'interieur de la cote
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  return 66 + 40 * fbm(Math.cos(a) * 1.25 + 5.3, Math.sin(a) * 1.25 + 2.1, 3) - r;
}
function rawHeight(x, z) {
  const d = shore(x, z);
  let h;
  if (d < 0) h = Math.max(-9, d * 0.11 - smooth(0, 12, -d) * 0.8);
  else { h = Math.min(d, 13) * 0.075 + smooth(11, 26, d) * (1.1 + 2.6 * fbm(x * 0.022 + 40, z * 0.022, 3)); h += smooth(16, 40, d) * (noise(x * 0.09, z * 0.09) - 0.5) * 0.9; }
  const hd = Math.hypot(x - HILL.x, z - HILL.z) + (fbm(x * 0.05, z * 0.05 + 80, 3) - 0.5) * 20;
  const k = smooth(40, 5, hd);
  h += k * k * 21 + smooth(0.12, 0.5, k) * smooth(1, 0.72, k) * (fbm(x * 0.13, z * 0.13, 3) - 0.35) * 7;
  h = lerp(h, 22, smooth(15, 6.5, Math.hypot(x - HILL.x, z - HILL.z))); // plateau des ruines
  for (const [ix, iz, ir, ih] of ISLETS) { const q = Math.hypot(x - ix, z - iz) / ir; if (q < 1.8) h = Math.max(h, ih * (1 - q * q) * (0.85 + noise(x * 0.3, z * 0.3) * 0.3)); }
  return h;
}
const idx = (i, j) => j * (N + 1) + i;
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[idx(i, j)] = rawHeight(i - N / 2, j - N / 2);

function sample(A, x, z) { // meme diagonale que PlaneGeometry
  const fx = clamp(x + N / 2, 0, N - 0.001), fz = clamp(z + N / 2, 0, N - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = idx(i, j);
  const a = A[o], b = A[o + N + 1], c = A[o + N + 2], d = A[o + 1];
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
}
export const heightAt = (x, z) => sample(H, x, z);
export const grassAt = (x, z) => sample(MASK, x, z);
export function slopeAt(x, z) { return Math.hypot(heightAt(x + 0.6, z) - heightAt(x - 0.6, z), heightAt(x, z + 0.6) - heightAt(x, z - 0.6)) / 1.2; }
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
  const x = i - N / 2, z = j - N / 2, h = H[idx(i, j)];
  let m = smooth(1.02, 1.5, h + (noise(x * 0.4, z * 0.4) - 0.5) * 0.5) * smooth(0.85, 0.5, slopeAt(x, z)) * smooth(17, 13, h);
  m *= smooth(0.27, 0.36, fbm(x * 0.06 + 7, z * 0.06 + 3, 3)); BASE[idx(i, j)] = MASK[idx(i, j)] = m;
}

export const U = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uField: { value: null } };
const half = new Uint16Array(H.length * 4);
const field = new THREE.DataTexture(half, N + 1, N + 1, THREE.RGBAFormat, THREE.HalfFloatType);
field.magFilter = field.minFilter = THREE.LinearFilter;
function uploadField() { for (let k = 0; k < H.length; k++) { half[k * 4] = THREE.DataUtils.toHalfFloat(H[k]); half[k * 4 + 1] = THREE.DataUtils.toHalfFloat(MASK[k]); half[k * 4 + 3] = 15360; } field.needsUpdate = true; }
uploadField(); U.uField.value = field;
export function clearGrass(spots) { // [x, z, rayon]
  MASK.set(BASE);
  for (const [x, z, r] of spots) for (let j = Math.ceil(z - r + N / 2); j <= z + r + N / 2; j++) for (let i = Math.ceil(x - r + N / 2); i <= x + r + N / 2; i++) if (i >= 0 && j >= 0 && i <= N && j <= N) MASK[idx(i, j)] = 0;
  uploadField();
}

const GLSL = /* glsl */`
  vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  vec2 fuv(vec2 p){ return (p + 128.5) / 257.; }
  float gust(vec2 p, float t){ return smoothstep(.52,.85, vn(p*vec2(.10,.05) + vec2(-t*.55, t*.12))); }
  vec3 grassBase(vec2 p){ return mix(L(vec3(.22,.66,.13)), L(vec3(.38,.76,.12)), vn(p*.09)); }
  vec3 grassTip(vec2 p){ return mix(L(vec3(.50,.93,.20)), L(vec3(.72,.98,.25)), vn(p*.09)); }
`;

export function buildWorld(scene, T) {
  // ---- terrain
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, H[k]); geo.computeVertexNormals();
  const tm = new THREE.MeshLambertMaterial();
  tm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position; vWn = normal;');
    s.fragmentShader = 'varying vec3 vWp; varying vec3 vWn; uniform sampler2D uField; uniform float uTime;\n' + (globalThis.__v1 ? '' : WATER_GLSL) + GLSL + s.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      { vec2 q = vWp.xz; float far = smoothstep(10., 70., distance(cameraPosition, vWp));
        float px = mix(h21(floor(q*9.)), .5, far*.75), pm = h21(floor(q*3.));
        float big = vn(q*.25);
        vec3 sand = mix(L(vec3(.90,.76,.50)), L(vec3(1.,.92,.68)), step(.45, px)*.5 + big*.5);
        sand = mix(sand, L(vec3(.72,.58,.38)), smoothstep(.42, .1, vWp.y + pm*.12));
        sand = mix(sand, L(vec3(.80,.78,.55)), smoothstep(-.3,-3.,vWp.y));
        vec3 dirt = mix(L(vec3(.55,.40,.22)), L(vec3(.68,.52,.30)), step(.5,px)*.6 + big*.4);
        float strata = vn(vec2(vWp.y*1.7 + big*2., q.x*.12+q.y*.12));
        vec3 rock = mix(L(vec3(.27,.30,.37)), L(vec3(.60,.63,.68)), floor((strata*.6+px*.4)*4.)/3.);
        vec4 f = texture2D(uField, fuv(q)); float up = normalize(vWn).y;
        vec3 c = mix(sand, dirt, smoothstep(1.0,1.5, vWp.y + pm*.3));
        c = mix(c, rock, step(.5, smoothstep(.86,.70, up + (pm-.5)*.08) + smoothstep(13.,17.,vWp.y + big*3.)));
        float g = step(.32, f.g + (px-.5)*.35);
        vec3 gc = mix(grassBase(q), grassTip(q), .28 + .42*far + (px-.5)*.45 + gust(q,uTime)*.18*far);
        diffuseColor.rgb = ${globalThis.__v1 ? 'mix(c, gc, g)' : 'waterFloor(mix(c, gc, g), vWp, uTime)'};
      }`);
  };
  const terrain = new THREE.Mesh(geo, tm); terrain.receiveShadow = true; scene.add(terrain);

  // ---- herbe : une seule grille qui suit la camera, hauteur lue dans la texture du terrain
  const MAXB = 120000, SPAN = 58, g = new THREE.InstancedBufferGeometry(), r = rng(99);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, -.36, .55, 0, .36, .55, 0, 0, 1, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(15).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const off = new Float32Array(MAXB * 4); for (let i = 0; i < off.length; i++) off[i] = r();
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = 80000;
  const gm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 aOff; uniform float uTime; uniform vec2 uCenter; uniform sampler2D uField; varying float vT; varying vec2 vQ; varying float vR; varying float vG;\n' + GLSL + s.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      const float S = ${SPAN.toFixed(1)};
      vec2 q = uCenter + mod(aOff.xy*S - uCenter + S*.5, S) - S*.5;
      vec4 f = texture2D(uField, fuv(q)); float dc = distance(q, uCenter);
      float hh = (.26 + .42*aOff.z*aOff.z + .16*vn(q*.3)) * smoothstep(.25,.7,f.g) * (1. - smoothstep(S*.36, S*.5, dc + aOff.w*4.));
      float a = aOff.w * 6.283; vec2 dir = vec2(cos(a), sin(a));
      float w = (.075 + .05*aOff.z + dc*.0035) * step(.03, hh);
      float gs = gust(q, uTime), y = position.y;
      vec2 bend = vec2(.16 + .55*gs + .1*sin(uTime*2.3 + q.x*.7 + aOff.z*5.), .1*sin(uTime*1.7 + q.y*.8)) + dir.yx*.25;
      vec2 away = q - uCenter; float push = smoothstep(.95, .1, dc); bend += normalize(away + 1e-4) * push * 1.4;
      vec3 transformed = vec3(q.x, f.r - .03, q.y);
      transformed.xz += dir * position.x * w + bend * y*y * hh;
      transformed.y += y * hh * (1. - .45*push);
      vT = y; vQ = q; vR = aOff.z; vG = gs;`);
    s.fragmentShader = 'varying float vT; varying vec2 vQ; varying float vR; varying float vG;\n' + GLSL + s.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(grassBase(vQ), grassTip(vQ), clamp(vT*.95 + (vR-.5)*.35 + vG*.22*vT, 0., 1.15));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  const grass = new THREE.Mesh(g, gm); grass.frustumCulled = false; grass.receiveShadow = true; grass.layers.set(1); scene.add(grass);

  // ---- ciel
  const SU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uTime: U.uTime };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: SU,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.); }',
    fragmentShader: GLSL + `varying vec3 vD; uniform vec3 uTop,uHor,uSunC,uSun; uniform float uNight,uTime;
      void main(){ vec3 d = normalize(vD); float h = clamp(d.y,0.,1.);
        vec3 c = mix(uHor, uTop, pow(h + .0001, .52)); float s = max(dot(d, uSun), 0.);
        c += uSunC * (pow(s, 9.)*.09 + pow(s, 60.)*.25) * (1.-uNight); c = mix(c, uSunC*1.6, step(.9988, s)*(1.-uNight));
        float m = max(dot(d, -uSun), 0.); c += vec3(.12,.18,.3)*pow(m,90.)*uNight;
        vec2 q = vec2(atan(d.z,d.x)*110., d.y*120.); float st = h21(floor(q)); c += vec3(step(.991, st)) * uNight * smoothstep(.04,.3,h) * (.45+.45*sin(uTime*2.+st*900.));
        c = mix(c, vec3(.85,.92,1.), step(.9991, m)*uNight);
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const clouds = [], cr = rng(5), tint = new THREE.Color(1, 1, 1);
  const cmats = T.clouds.map((t) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, fog: false, depthWrite: false }));
  for (let i = 0; i < 17; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), cmats[i % 4]); const s = 90 + cr() * 150; m.scale.set(s, s, 1); m.userData = { a: (i / 17) * 6.283 + cr() * 0.3, y: 46 + cr() * 120 + s * 0.12, d: 560 }; m.renderOrder = -9; m.frustumCulled = false; scene.add(m); clouds.push(m); }

  // ---- eau (reflets reels de l'ile, sans l'herbe)
  const water = new Reflector(new THREE.PlaneGeometry(1400, 1400), { textureWidth: 480, textureHeight: 270, clipBias: 0.02, multisample: 0, shader: {
    name: 'Ocean', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uField: { value: null }, uFog: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color() } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW; void main(){ vP = textureMatrix*vec4(position,1.); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: GLSL + /* glsl */`uniform sampler2D tDiffuse, uField; uniform float uTime; uniform vec3 uFog,uSun,uLight; varying vec4 vP; varying vec3 vW;
      void main(){ vec2 q = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        float inside = step(max(abs(q.x),abs(q.y)), 127.); float depth = mix(9., -texture2D(uField, fuv(q)).r, inside);
        float t = uTime, lod = smoothstep(15.,140.,dist);
        float a = vn(q*.55 + vec2(t*.35, t*.2)), b = vn(q*1.6 - vec2(t*.5, -t*.3));
        vec2 rip = vec2(a-.5, b-.5) * mix(1.,.35,lod);
        vec3 R = texture2D(tDiffuse, vP.xy/vP.w + rip*vec2(.035,.055)).rgb;
        vec3 c = mix(L(vec3(.42,.93,.84)), L(vec3(.10,.72,.84)), smoothstep(.1,2.0,depth)); c = mix(c, L(vec3(.05,.40,.76)), smoothstep(1.6,7.5,depth + (a-.5)*1.5));
        c *= uLight; c *= 1. + (step(.62, a*.6+b*.4)*.16 - .04)*(1.-lod);
        float fr = .10 + .62*pow(1.-max(V.y,0.), 3.5); c = mix(c, R, clamp(fr,0.,.72));
        vec2 cell = floor(q*3.)/3.; float n = vn(cell*.9);
        float ph = fract((depth*2.1 + n*1.1)*.5 + t*.16);
        float foam = step(depth, .10 + .10*sin(t*.9 + n*5.) + n*.12);
        foam = max(foam, step(.86, ph) * step(depth, 1.15) * step(.38, vn(cell*2.2 + t*.1)) * (1.-smoothstep(.5,1.2,depth)*.6));
        c = mix(c, uLight*vec3(.95,1.,1.), foam*.9);
        vec3 Hh = normalize(V + uSun); float sp = pow(max(dot(normalize(vec3(rip.x*.55,1.,rip.y*.55)), Hh), 0.), 260.); c += uLight*step(.35, sp)*step(.5,h21(floor(q*2.5)+floor(t*5.)))*.8;
        float al = max(mix(.35,.97, smoothstep(.0,2.6,depth)), foam*.95); al = max(al, fr);
        c = mix(c, uFog, smoothstep(170.,620.,dist)); al = max(al, smoothstep(60.,200.,dist));
        gl_FragColor = vec4(c, al);
        #include <colorspace_fragment>
      }` } });
  water.rotation.x = -Math.PI / 2; water.material.transparent = true; water.material.depthWrite = false;
  water.material.uniforms.uTime = U.uTime; water.material.uniforms.uField = U.uField; scene.add(water);

  // ---- lumieres
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -46; sc.right = sc.top = 46; sc.near = 1; sc.far = 220; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  scene.fog = new THREE.Fog(0xffffff, 70, 560);

  const C = (h) => new THREE.Color(h), K = {
    day: { top: C(0x0f4acb), hor: C(0x8fd8ff), sun: C(0xfff1d0), amb: C(0xbfe0ff), gnd: C(0x9fb86a), i: 3.1, a: 1.75, w: C(0xffffff), cl: C(0xffffff) },
    dusk: { top: C(0x33479e), hor: C(0xffa766), sun: C(0xff9a55), amb: C(0xd6a0b8), gnd: C(0x8a6a58), i: 2.1, a: 1.35, w: C(0xe0a890), cl: C(0xffc0a0) },
    night: { top: C(0x070f33), hor: C(0x1d3d70), sun: C(0x86a8ff), amb: C(0x4a68b8), gnd: C(0x24324f), i: 0.9, a: 1.1, w: C(0x2c4678), cl: C(0x33466f) } };
  const mixK = (a, b, t, k, o) => o.copy(a[k]).lerp(b[k], t), sd = new THREE.Vector3(), W = water.material.uniforms, snap = new THREE.Vector3();
  const env = { night: 0, sun, hemi, grass, terrain, water, sky, sunDir: sd };
  env.update = (dt, time, cam, focus) => { // time : 0..1, 0.25 = lever, 0.75 = coucher
    U.uTime.value += dt; U.uCenter.value.set(focus.x, focus.z);
    const ang = (time - 0.25) * Math.PI * 2; sd.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.42).normalize();
    const e = sd.y; let A, B, t; if (e > 0.12) { A = K.dusk; B = K.day; t = smooth(0.12, 0.42, e); } else { A = K.night; B = K.dusk; t = smooth(-0.2, 0.1, e); }
    env.night = 1 - smooth(-0.16, 0.06, e); SU.uNight.value = env.night; SU.uSun.value.copy(sd);
    mixK(A, B, t, 'top', SU.uTop.value); mixK(A, B, t, 'hor', SU.uHor.value); mixK(A, B, t, 'sun', SU.uSunC.value);
    mixK(A, B, t, 'sun', sun.color); mixK(A, B, t, 'amb', hemi.color); mixK(A, B, t, 'gnd', hemi.groundColor); hemi.intensity = lerp(A.a, B.a, t);
    const moon = e < -0.03; sun.intensity = lerp(A.i, B.i, t) * smooth(0.0, 0.1, Math.abs(e + 0.03));
    snap.set(Math.round(focus.x / 2) * 2, Math.round(focus.y / 2) * 2, Math.round(focus.z / 2) * 2);
    sun.target.position.copy(snap); sun.position.copy(sd).multiplyScalar(moon ? -110 : 110); if (sun.position.y < 22) sun.position.y = 22; sun.position.add(snap);
    scene.fog.color.copy(SU.uHor.value); W.uFog.value.copy(SU.uHor.value); W.uSun.value.copy(sd).multiplyScalar(moon ? -1 : 1); mixK(A, B, t, 'w', W.uLight.value);
    mixK(A, B, t, 'cl', tint); for (const m of cmats) m.color.copy(tint);
    for (const m of clouds) { const u = m.userData; u.a += dt * 0.0016; m.position.set(cam.position.x + Math.cos(u.a) * u.d, u.y, cam.position.z + Math.sin(u.a) * u.d); m.rotation.y = -u.a - Math.PI / 2; }
  };
  return env;
}
