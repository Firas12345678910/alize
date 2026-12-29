// Rendu des grottes : lumiere souterraine commune, roche par archetype, modeles de decor, effets.
import * as THREE from 'three';
import { smooth, rng } from './util.js';
import { Model, M } from './models.js';
import { WORLD, HALF } from './size.js';
import { THEMES, lookOf } from './caves_look.js';
import { caves, doors, MAXDOOR, caveSDF, terrainAt } from './caves.js';

export { THEMES };
// ---------------------------------------------------------------- ambiance GLSL commune
export const CU = { uEnt: { value: Array.from({ length: MAXDOOR_() }, () => new THREE.Vector4()) }, uEntD: { value: Array.from({ length: MAXDOOR_() }, () => new THREE.Vector2()) }, uField: { value: null }, uGlP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uGlC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };
function MAXDOOR_() { return 12; } // = MAXDOOR (constante locale : import circulaire)
export const CAVE_GLSL = /* glsl */`
  uniform vec4 uEnt[12]; uniform vec2 uEntD[12]; uniform sampler2D uField;
  float terrH(vec2 p){ vec2 q = clamp(p + ${HALF}., vec2(0.), vec2(${WORLD - 1}.999)); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
    float b = texelFetch(uField, i + ivec2(0,1), 0).r, d = texelFetch(uField, i + ivec2(1,0), 0).r;
    float a = texelFetch(uField, i, 0).r, c = texelFetch(uField, i + ivec2(1,1), 0).r; return f.x + f.y <= 1. ? a + (d-a)*f.x + (b-a)*f.y : c + (b-c)*(1.-f.x) + (d-c)*(1.-f.y); }
  float door(vec3 p){ float d = 9.; for (int i = 0; i < 12; i++) { vec3 q = p - uEnt[i].xyz; if (uEnt[i].w < .5 || dot(q,q) > 60.) continue; float s = dot(q.xz, uEntD[i]), l = abs(q.x*uEntD[i].y - q.z*uEntD[i].x);
    if (s < -2.4 || s > 5.) continue; float e = (q.y > 1.3 ? length(vec2(l, q.y - 1.3)) : l) - 1.75; float k = max(.35 - abs(-e - q.y), 0.); d = min(d, -(min(-e, q.y) - k*k/1.4)); } return d; }
`; // profil de porte : DOOR (caves.js)
const LIGHTS = (sky, sun) => THREE.ShaderChunk.lights_fragment_begin
  .replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ${sun};`)
  .replace(/irradiance \+= getHemisphereLightIrradiance\( hemisphereLights\[ i \], geometryNormal \);/, `irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * ${sky};`);
/** Assombrit sous terre un materiau eclaire (Lambert, Standard...) ; sans effet a l'air libre. S'ajoute a un onBeforeCompile deja present. */
export function caveMaterialPatch(mat) {
  if (mat.userData.cavePatch) return mat; mat.userData.cavePatch = true; const old = mat.onBeforeCompile, ok = mat.customProgramCacheKey; if (!mat.isMeshLambertMaterial && !mat.isMeshPhongMaterial && !mat.isMeshStandardMaterial) return mat;
  mat.onBeforeCompile = function (s, r) {
    old?.call(this, s, r); Object.assign(s.uniforms, CU);
    s.vertexShader = 'varying vec3 vCvP;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 cvp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        cvp = instanceMatrix * cvp;
      #endif
      vCvP = (modelMatrix * cvp).xyz; }`);
    s.fragmentShader = 'varying vec3 vCvP; uniform vec4 uGlP[6]; uniform vec3 uGlC[6];\n' + (s.fragmentShader.includes('uniform sampler2D uField') ? CAVE_GLSL.replace('uniform sampler2D uField;', '') : CAVE_GLSL) + s.fragmentShader
      .replace('#include <lights_fragment_begin>', `float cvS = 1.; { float cov = terrH(vCvP.xz) - vCvP.y; if (cov > .5) { float m = 99.; for (int i = 0; i < 12; i++) if (uEnt[i].w > .5) m = min(m, distance(vCvP, uEnt[i].xyz)); float k = smoothstep(17., 1., m); cvS = mix(1., k*k, smoothstep(.5, 1.5, cov)); } }\n` + LIGHTS('cvS', 'smoothstep(.1, .5, cvS)'))
      .replace('#include <opaque_fragment>', `if (cvS < .98) { vec3 gl = vec3(.014,.016,.02); for (int i = 0; i < 6; i++) if (uGlP[i].w > 0.) { float a = max(0., 1. - distance(vCvP, uGlP[i].xyz)/uGlP[i].w); gl += uGlC[i]*a*a*.7; } outgoingLight += diffuseColor.rgb * gl * (1. - cvS); }\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = function () { return 'cave|' + (ok ? ok.call(this) : '') + (old && old !== THREE.Material.prototype.onBeforeCompile ? old.toString().length : ''); };
  return mat;
}

// ---------------------------------------------------------------- roche
const CF = /* glsl */`
  { vec3 n = normalize(cross(dFdx(vWp), dFdy(vWp))); float up = n.y; vec3 an = abs(n); float far = smoothstep(7., 34., distance(cameraPosition, vWp)), dk = 1. - vSky;
    vec2 q = an.y > .62 ? vWp.xz : an.x > an.z ? vWp.zy : vWp.xy;
    float px = mix(ch(floor(q*8.)), .5, far*.8), pm = ch(floor(q*2.5) + 7.), big = cn(q*.55), st = cn(vec2(vWp.y*1.9 + cn(vWp.xz*.35)*2.6, (vWp.x + vWp.z)*.1));
    vec3 c = mix(uA, uB, floor((st*.55 + px*.28 + big*.25)*4.6)/3.8); vec3 em = vec3(0.); float fk = step(.5, smoothstep(.60, .86, up + (pm - .5)*.22));
    vec3 fl = uF * (.72 + .42*step(.5, px)*.6 + big*.34 + step(.86, pm)*.12);
    #ifdef STRATA
      c = mix(c, uA*.62, step(.60, cn(vec2(vWp.y*3.1, 4.))) * .55); c = mix(c, uB*1.18, step(.70, cn(vec2(vWp.y*2.3 + 9., 1.))) * .6);
    #endif
    #ifdef SEAM
      float sm = abs(cn(vec2(vWp.y*.55 + (vWp.x - vWp.z)*.12, 3.) + cn(q*.4)*.5) - .5); c = mix(c, vec3(.05,.05,.07) + .05*px, step(sm, .055)*.9); c *= .86 + .14*step(.12, fract(q.y*1.6 + big));
    #endif
    #ifdef DRAPE
      float dr = cn(vec2((vWp.x + vWp.z)*1.5 + cn(vWp.xz*.3)*3., vWp.y*.16)); c = mix(uA, uB, floor((dr*.75 + big*.25 + px*.16)*5.)/4.4); c *= .82 + .3*smoothstep(.3,.7,dr);
    #endif
    #ifdef ICE
      float ic = cn(q*.5 + cn(q*.23)*2.), cr = min(abs(cn(q*.42 + 5.) - .5), abs(cn(q*.9 + 40.) - .5)*1.6); c = mix(uA, uB, floor((ic*.8 + px*.12 + .08)*6.)/5.5); c = mix(c, vec3(.94,.99,1.), step(cr, .016 + .01*px)*.85);
      float fr = pow(1. - abs(dot(n, normalize(cameraPosition - vWp))), 2.); em += mix(uA*.16, uB*.3, fr) * dk * (.6 + .5*ic); fl = mix(uF, uB, .35 + .3*step(.6, big)) * (.86 + .16*px);
    #endif
    #ifdef BRICK
      { vec2 b = an.y > .62 ? vWp.xz*vec2(.92) : q*vec2(.86,1.75); float row = floor(b.y); b.x += an.y > .62 ? 0. : .5*mod(row,2.); vec2 id = vec2(floor(b.x), row), f = fract(b), g = min(f, 1.-f)/vec2(.92,1.75); float j = step(min(g.x, g.y), .03), tn = ch(id + 3.); c = mix(uA, uB, floor((tn*.7 + px*.2 + big*.25)*5.)/4.4); c = mix(c, uA*.4, j); c = mix(c, uA*.7, step(.93, tn)*.6); fl = uF*(.7 + .3*tn + .1*px)*(1. - .5*j); fl = mix(fl, uA*.8, step(.72, cn(q*.7 + 9.))*.45); }
    #endif
    #ifdef MOSS
      float ms = cn(q*.9 + 12.)*.65 + px*.2 + .25*max(up,-.2); c = mix(c, uF*(.7 + .5*px), step(.60, ms)); em += uAcc * step(.992, ch(floor(q*9.) + 5.)) * dk * .5 * (.6 + .4*sin(uTime*1.3 + pm*40.));
    #endif
    #ifdef GEM
      float ve = abs(cn(q*.8 + 3.) - .5); c = mix(c, uAcc*.3 + .06*px, step(ve, .03)*step(.45, cn(q*.6 + 60.))); float gs = step(.984, ch(floor(q*7.) + 31.)); c = mix(c, uAcc, gs); em += uAcc * (gs*(.35 + .35*sin(uTime*1.1 + px*60.))) * dk;
    #endif
    #ifdef WET
      c *= mix(.62, 1., smoothstep(uWy + .1, uWy + .9, vWp.y + big*.5)); vec2 w = vWp.xz*1.1 + vWp.y*.7; float t = uTime*.5, ca = abs(cn(w + vec2(t, 0.)) + cn(w*1.3 - vec2(0., t*1.2)) - 1.); float hw = exp(-max(0., vWp.y - uWy)*.42); em += uAcc * smoothstep(.16, .0, ca) * hw * .24 * dk * (.35 + dot(vGl, vec3(.5))); fl = mix(fl, uF*1.2, step(.6, px)*.3);
    #endif
    c = mix(c, fl, fk); c *= mix(.72, 1., smoothstep(-.9, .4, up)); diffuseColor.rgb = c;
    #ifdef LAVA
      float wv = abs(cn(q*.62 + 3.) - .5) + abs(cn(q*1.7) - .5)*.35, v = step(wv, .055)*(.6 + .4*sin(uTime*1.3 + big*9.))*smoothstep(.72,.9,up); diffuseColor.rgb = mix(c, c*.45, step(wv, .11)*step(.7,up)); em += mix(uAcc, vec3(1.,.72,.22), step(wv,.026)) * v * 1.5 * dk; diffuseColor.rgb *= .86 + .2*step(.5, fract(vWp.y*2.2 + big*.8))*step(up, .5);
    #elif !defined(ICE) && !defined(BRICK) && !defined(GEM)
      em += uAcc * step(.988, ch(floor(q*11.) + 31.)) * smoothstep(.5, .75, cn(q*.33 + 20.)) * dk * (.5 + .5*sin(uTime*1.7 + pm*40.)) * .8;
    #endif
    totalEmissiveRadiance += em;
  }`;
const CN = 'float ch(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); } float cn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ch(i),ch(i+vec2(1,0)),f.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),f.x),f.y); }\n';
function rockMaterial(t, uTime) {
  const C = (h) => ({ value: new THREE.Color(h) }), u = { uA: C(t.a), uB: C(t.b), uF: C(t.f), uAcc: C(t.acc), uAmb: C(t.amb), uWy: { value: -99 }, uDoorP: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uTime }, m = new THREE.MeshLambertMaterial({ flatShading: true }); m.defines = { [t.tag]: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, CU, u); s.vertexShader = 'attribute float aSky; attribute vec3 aGlow; varying float vSky; varying vec3 vGl; varying vec3 vWp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position; vSky = aSky; vGl = aGlow;');
    s.fragmentShader = 'varying float vSky; varying vec3 vGl; varying vec3 vWp; uniform vec3 uA,uB,uF,uAcc,uAmb; uniform float uTime,uWy; uniform vec4 uDoorP[2];\n' + CAVE_GLSL + CN + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vSky > .3) { vec4 D = distance(vWp.xz, uDoorP[1].xy) < distance(vWp.xz, uDoorP[0].xy) ? uDoorP[1] : uDoorP[0]; if (vWp.y > terrH(vWp.xz) + (dot(vWp.xz - D.xy, D.zw) > .1 ? .1 : -.015)) discard; }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + CF)
      .replace('#include <lights_fragment_begin>', LIGHTS('vSky', 'smoothstep(.02, .3, vSky)'))
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * (vGl*.5 + uAmb * .42 * (1. - vSky));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'grotte' + t.tag; m.userData.u = u; return m;
}

// ---------------------------------------------------------------- petites textures et effets
function tex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; }
const GLYPH = [
  (g) => { g.beginPath(); for (let a = 0; a < 15; a += 0.15) { const R = 1 + a * 0.87; g.lineTo(16 + Math.cos(a) * R, 16 + Math.sin(a) * R); } g.stroke(); },
  (g) => { g.beginPath(); g.ellipse(16, 20, 5, 6, 0, 0, 7); g.fill(); [[8, 13], [12, 6], [17, 5], [22, 8], [26, 17]].forEach(([x, y]) => { g.beginPath(); g.moveTo(16, 20); g.lineTo(x, y); g.stroke(); }); },
  (g) => { g.beginPath(); g.arc(16, 16, 6, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.moveTo(16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9); g.lineTo(16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14); g.stroke(); } g.fillRect(15, 15, 3, 3); },
];
const FXV = 'varying vec2 vUv; varying vec3 vP;\n', INST = `vUv = uv; vec4 P = vec4(position,1.);
  #ifdef USE_INSTANCING
    P = instanceMatrix * P;
  #endif
  vec4 w = modelMatrix * P; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;`;
const fxMat = (frag, u, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FXV + 'void main(){ ' + INST + ' }', fragmentShader: FXV + 'uniform float uTime; uniform vec3 uC;\n' + CN + 'void main(){ ' + frag + '\n#include <colorspace_fragment>\n}', transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });

export function buildCaves(scene, T, U) {
  CU.uField = U.uField; const root = new THREE.Group(); scene.add(root); const mats = {}, own = [], O = new THREE.Object3D(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), FW = new THREE.Vector3(0, 0, 1), nv = new THREE.Vector3(); O.rotation.order = 'YXZ';
  const lam = (o) => caveMaterialPatch(new THREE.MeshLambertMaterial(o)), memo = {}, get = (k, f) => (memo[k] ??= f()), hx = (c) => new THREE.Color(...c), W1 = new THREE.Color(1, 1, 1);
  const wood = caveMaterialPatch(M.plank.clone()), iron = lam({ map: T.grain, color: 0x8a8f9c }), dark = lam({ map: T.grain, color: 0x4a382e }), bone = lam({ map: T.grain, color: 0xe8dcc0 }), rope = lam({ map: T.grain, color: 0xc9a968 }), wax = lam({ map: T.grain, color: 0xf0e2c0, emissive: 0xc07a30, emissiveIntensity: 0.4 }), coal = lam({ map: T.rock, color: 0x3a3a46, flatShading: true }), clay = lam({ map: T.grain, color: 0xb0683c }), root2 = lam({ map: T.grain, color: 0x5d6b34 }), leaf = lam({ map: T.grain, color: 0x6fae3e }), snow = lam({ map: T.grain, color: 0xf2fbff, emissive: 0x9fd8ff, emissiveIntensity: 0.12 }), cloth = [0xe5533d, 0xf2c14e, 0x3d9bd1].map((c) => lam({ map: T.weave, color: c, side: THREE.DoubleSide }));
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb648 }), flame2 = new THREE.MeshBasicMaterial({ color: 0xff7a22 }), fern = lam({ map: T.fern, alphaTest: 0.5, side: THREE.DoubleSide }); for (const m of [wood, iron, dark]) m.userData.keep = true;
  const stone = (L) => get('s' + L.key, () => lam({ map: T.rock, color: L.rock, flatShading: true })), glowM = (L, c = L.glow, k = '') => get('g' + L.key + k, () => lam({ map: T.rock, color: hx(c).lerp(W1, 0.28), emissive: hx(c).lerp(W1, 0.06), emissiveIntensity: k ? 0.36 : 0.52, flatShading: true })), lampM = (L) => get('l' + L.key, () => new THREE.MeshBasicMaterial({ color: hx(L.glow).lerp(W1, 0.35) })), ice = () => get('ice', () => lam({ map: T.rock, color: 0xc9f1ff, emissive: 0x4fb4ec, emissiveIntensity: 0.3, flatShading: true }));
  const glyphM = [0, 1, 2].map((i) => new THREE.MeshBasicMaterial({ map: tex(32, 32, (g) => { g.lineWidth = 2.6; g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#ff6a3c'; GLYPH[i](g); }), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  const webM = lam({ map: tex(48, 48, (g) => { g.strokeStyle = '#dfe4ea'; g.lineWidth = 1; for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2; g.beginPath(); g.moveTo(24, 24); g.lineTo(24 + Math.cos(a) * 24, 24 + Math.sin(a) * 24); g.stroke(); } for (const R of [6, 11, 16, 21]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i * 0.785 + 0.2; g.lineTo(24 + Math.cos(a) * R, 24 + Math.sin(a) * R); } g.stroke(); } }), alphaTest: 0.35, side: THREE.DoubleSide });
  const fx = (k, c, frag, o) => get('fx' + k + c, () => fxMat(frag, { uTime: U.uTime, uC: { value: hx(c) } }, o));
  const F = {
    beam: (c) => fx('beam', c, 'float a = pow(vUv.y, .7)*.5 + .12; a *= .55 + .45*cn(vec2(vUv.x*14., vUv.y*2. - uTime*.12)); vec3 v = normalize(cameraPosition - vP); a *= smoothstep(1.2, 5., distance(cameraPosition, vP)) * (1. - abs(v.y)*.6); gl_FragColor = vec4(mix(uC, vec3(1.), .35), a*.36);', { blending: THREE.AdditiveBlending }),
    water: (c) => fx('water', c, 'vec2 p = floor(vP.xz*9.)/9.; float t = uTime, r = cn(p*1.6 + vec2(t*.25, t*.1)) + cn(p*2.7 - vec2(t*.2, -t*.17)); float sp = step(1.42, r) + .5*step(1.3, r); float ed = smoothstep(.0, 1., r*.5); vec3 v = normalize(cameraPosition - vP); float f = pow(1. - max(v.y, 0.), 3.); gl_FragColor = vec4(mix(uC*vec3(.05,.13,.2), uC*vec3(.2,.3,.36), ed) + sp*.22*(uC + .4) + f*uC*.2, .66 + .28*f);'),
    lava: (c) => fx('lava', c, 'vec2 p = floor(vP.xz*8.)/8.; float t = uTime*.12, n = cn(p*1.3 + t) * .6 + cn(p*2.9 - t*1.4)*.4, k = abs(n - .5); vec3 col = mix(vec3(1.,.85,.35), vec3(1.,.32,.04), smoothstep(.0,.09,k)); col = mix(col, vec3(.32,.05,.03), step(.13, k)); gl_FragColor = vec4(col*(.92 + .12*sin(uTime*1.7 + n*20.)), 1.);', { transparent: false, depthWrite: true }),
    fall: (c) => fx('fall', c, 'float s = cn(vec2(floor(vUv.x*14.), vUv.y*7. + uTime*2.6 + ch(vec2(floor(vUv.x*14.), 2.))*9.)); float a = smoothstep(.38,.75,s)*smoothstep(0.,.2,vUv.x)*smoothstep(1.,.8,vUv.x); gl_FragColor = vec4(mix(uC, vec3(1.), .55)*(.5 + .4*s), a*.75);'),
    ice: (c) => fx('icep', c, 'vec2 p = vP.xz; float k = min(abs(cn(p*.55) - .5), abs(cn(p*1.1 + 30.) - .5)*1.5), px = ch(floor(p*8.)); vec3 v = normalize(cameraPosition - vP); float f = pow(1. - max(v.y, 0.), 2.); vec3 col = mix(vec3(.12,.36,.6), vec3(.45,.8,.98), cn(p*.35)*.7 + px*.08 + f*.5); col = mix(col, vec3(.95), step(k, .012)); gl_FragColor = vec4(col*.78, .86);'),
  };
  // ---------------------------------------------------------------- modeles : [construction(look), pose(objet, entree)]
  const nrm = (o, e, ax = UP) => { o.quaternion.setFromUnitVectors(ax, nv.set(e.nx, e.ny, e.nz).normalize()); if (e.s) o.scale.setScalar(e.s); }, std = (o, e) => { o.rotation.y = e.a || 0; if (e.p) o.rotation.x = e.p; o.scale.setScalar(e.s ?? 1); }, spin = (o, e) => { o.rotation.y = e.a; o.rotation.x = e.p || 0; };
  const cone = (seg = 6) => { const g = new THREE.ConeGeometry(1, 1, seg, 1); g.translate(0, 0.5, 0); return g; }, cr1 = (m, mat, h, w, x, z, rx, rz, seg = 6) => { const g = new THREE.CylinderGeometry(w * 0.85, w, h * 0.74, seg), t = new THREE.ConeGeometry(w * 0.85, h * 0.26, seg); g.translate(0, h * 0.37, 0); t.translate(0, h * 0.87, 0); return m.add(mat, g, x, 0, z, rx, 0, rz).add(mat, t, x, 0, z, rx, 0, rz); };
  const shroom = (L, c, k, v) => { const cap = glowM(L, c, k), stem = get('stem', () => lam({ map: T.grain, color: 0xe9dcc6 })), m = new Model().cyl(stem, 0.13, 0.24, 2.1, 7, 0, 1.02, 0); return v ? m.cyl(cap, 0.12, 1.15, 0.6, 9, 0, 2.35, 0).cyl(stem, 0.95, 0.5, 0.14, 9, 0, 2.02, 0).cyl(cap, 0.03, 0.12, 0.3, 7, 0, 2.78, 0).cyl(stem, 0.06, 0.1, 0.9, 6, 0.55, 0.42, 0.2, 0, 0, -0.2).cyl(cap, 0.05, 0.42, 0.28, 8, 0.64, 0.98, 0.2) : m.ico(cap, 1, 1, 3, 0, 2.2, 0, 1.15, 0.55, 1.15, 0.18).cyl(stem, 1, 0.6, 0.12, 9, 0, 2.0, 0).cyl(stem, 0.07, 0.1, 1.1, 6, -0.55, 0.5, 0.25, 0, 0, 0.18).ico(cap, 0.42, 1, 5, -0.65, 1.1, 0.25, 1.1, 0.6, 1.1, 0.18); };
  const tuft = (L, c, k) => { const cap = glowM(L, c, k), stem = get('stem', () => lam({ map: T.grain, color: 0xe9dcc6 })), m = new Model(); [[0, 0, 0.42, 0.2], [0.28, 0.1, 0.26, 0.15], [-0.2, 0.2, 0.2, 0.12], [0.05, -0.26, 0.3, 0.13], [-0.25, -0.12, 0.14, 0.09]].forEach(([x, z, h, w]) => m.cyl(stem, 0.03, 0.045, h, 5, x, h / 2, z).cyl(cap, 0.03, w, w * 0.75, 7, x, h + w * 0.2, z)); return m; };
  const DECO = {
    frames: [() => new Model().box(wood, 0.24, 2.6, 0.24, -1.42, 1.3, 0, 0, 0, -0.05, true).box(wood, 0.24, 2.6, 0.24, 1.42, 1.3, 0, 0, 0, 0.05, true).box(wood, 3.3, 0.28, 0.3, 0, 2.62, 0).box(wood, 0.14, 0.75, 0.16, -1.12, 2.25, 0, 0, 0, -0.8, true).box(wood, 0.14, 0.75, 0.16, 1.12, 2.25, 0, 0, 0, 0.8, true), (o, q) => { o.rotation.y = q.a; o.scale.x = q.w; }],
    ties: [() => new Model().box(wood, 1.25, 0.08, 0.2, 0, 0, 0), spin], rails: [() => new Model().box(iron, 0.07, 0.1, 1, -0.42, 0, 0).box(iron, 0.07, 0.1, 1, 0.42, 0, 0), (o, q) => { spin(o, q); o.scale.z = q.L + 0.05; }],
    lamps: [(L) => new Model().box(dark, 0.2, 0.05, 0.2, 0, 0.16, 0).box(dark, 0.18, 0.05, 0.18, 0, -0.14, 0).box(dark, 0.03, 0.45, 0.03, 0, 0.38, 0).box(lampM(L), 0.13, 0.24, 0.13, 0, 0, 0), () => {}],
    carts: [(L) => { const w = new Model().box(iron, 0.95, 0.08, 1.35, 0, 0.32, 0).box(iron, 0.08, 0.6, 1.35, -0.48, 0.62, 0, 0, 0, 0.12).box(iron, 0.08, 0.6, 1.35, 0.48, 0.62, 0, 0, 0, -0.12).box(iron, 0.95, 0.6, 0.08, 0, 0.62, -0.66).box(iron, 0.95, 0.6, 0.08, 0, 0.62, 0.66).ico(stone(L), 0.36, 1, 4, -0.12, 0.72, 0.2).ico(coal, 0.32, 1, 7, 0.14, 0.74, -0.28); for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) w.cyl(dark, 0.17, 0.17, 0.09, 10, x, 0.14, z, 0, 0, Math.PI / 2); return w; }, spin],
    crates: [() => new Model().box(wood, 0.8, 0.8, 0.8, 0, 0.4, 0).box(dark, 0.86, 0.1, 0.86, 0, 0.12, 0).box(dark, 0.86, 0.1, 0.86, 0, 0.7, 0), std], barrels: [() => new Model().cyl(wood, 0.3, 0.3, 0.95, 9, 0, 0.47, 0).cyl(wood, 0.36, 0.36, 0.45, 9, 0, 0.47, 0).cyl(iron, 0.375, 0.375, 0.06, 9, 0, 0.3, 0).cyl(iron, 0.375, 0.375, 0.06, 9, 0, 0.66, 0), std],
    heaps: [(L) => new Model().ico(stone(L), 0.5, 1, 2, 0, 0.08, 0, 1.2, 0.7, 1).ico(coal, 0.34, 1, 5, 0.45, 0.06, 0.2, 1, 0.8, 1).ico(coal, 0.26, 1, 9, -0.35, 0.05, 0.38), std], picks: [() => new Model().box(wood, 0.07, 1.1, 0.07, 0, 0.5, 0, 0, 0, 0.35, true).box(iron, 0.7, 0.09, 0.09, -0.19, 1.02, 0, 0, 0, 0.35), std],
    posts: [() => new Model().box(wood, 0.3, 4.9, 0.3, 0, 2.4, 0, 0, 0, 0, true).box(wood, 1.9, 0.12, 2.5, 0.75, 3.3, 0).box(wood, 0.16, 1.2, 0.16, 0.4, 2.75, 0, 0, 0, -0.8, true).box(wood, 0.12, 0.12, 2.5, 0, 4.3, 0).box(wood, 0.12, 0.12, 2.4, 0, 1.5, 0, 0.7, 0, 0), std],
    oreveins: [(L) => new Model().ico(coal, 0.5, 1, 3, 0, 0, 0, 1.5, 0.35, 0.9).ico(lamM(0xd08a4a), 0.16, 0, 5, 0.3, 0.12, 0.1).ico(lamM(0xd08a4a), 0.12, 0, 8, -0.25, 0.14, -0.15).ico(lamM(0xd08a4a), 0.1, 0, 2, 0.02, 0.17, 0.26), nrm],
    bones: [() => new Model().ico(bone, 0.17, 1, 2, 0, 0.13, 0, 1, 0.9, 1.15, 0.15).box(dark, 0.07, 0.06, 0.04, -0.06, 0.15, 0.17).box(dark, 0.07, 0.06, 0.04, 0.06, 0.15, 0.17).cyl(bone, 0.035, 0.035, 0.6, 5, 0.38, 0.05, 0.1, 1.57, 0.6, 0).cyl(bone, 0.035, 0.035, 0.5, 5, -0.3, 0.05, 0.25, 1.57, -0.9, 0).cyl(bone, 0.03, 0.03, 0.4, 5, 0.1, 0.06, -0.35, 1.57, 1.8, 0), std],
    cairns: [(L) => new Model().ico(stone(L), 0.26, 1, 2, 0, 0.12, 0, 1.2, 0.6, 1).ico(stone(L), 0.19, 1, 6, 0.02, 0.36, 0, 1.2, 0.6, 1).ico(stone(L), 0.12, 1, 4, 0, 0.54, 0.02, 1.1, 0.7, 1), std], cairnbig: [(L) => new Model().ico(stone(L), 0.5, 1, 2, 0, 0.22, 0, 1.2, 0.6, 1).ico(stone(L), 0.37, 1, 6, 0.04, 0.66, 0, 1.2, 0.6, 1).ico(stone(L), 0.26, 1, 4, 0, 1.02, 0.02, 1.1, 0.7, 1).ico(stone(L), 0.15, 1, 8, 0.02, 1.28, 0), std],
    candles: [() => new Model().cyl(wax, 0.07, 0.09, 0.42, 6, 0, 0.2, 0).cyl(wax, 0.06, 0.08, 0.26, 6, 0.17, 0.12, 0.06).cyl(wax, 0.06, 0.08, 0.17, 6, -0.1, 0.08, 0.14).add(flame, cone(5).scale(0.045, 0.16, 0.045), 0, 0.42, 0).add(flame, cone(5).scale(0.04, 0.14, 0.04), 0.17, 0.26, 0.06).add(flame, cone(5).scale(0.04, 0.13, 0.04), -0.1, 0.17, 0.14), std],
    totems: [(L) => new Model().box(wood, 0.55, 2, 0.5, 0, 1, 0, 0, 0, 0, true).box(dark, 0.62, 0.12, 0.56, 0, 0.7, 0).box(dark, 0.62, 0.12, 0.56, 0, 1.4, 0).box(lampM(L), 0.1, 0.1, 0.05, -0.13, 1.72, 0.26).box(lampM(L), 0.1, 0.1, 0.05, 0.13, 1.72, 0.26).box(dark, 0.3, 0.08, 0.05, 0, 1.52, 0.26).box(wood, 0.5, 0.14, 0.16, -0.45, 1.95, 0, 0, 0, 0.5).box(wood, 0.5, 0.14, 0.16, 0.45, 1.95, 0, 0, 0, -0.5), std],
    crystals: [(L) => { const g = glowM(L), m = new Model(); cr1(m, g, 1.05, 0.16, 0, 0, 0.1, 0.12); cr1(m, g, 0.72, 0.12, 0.17, 0.05, 0.1, -0.5); cr1(m, g, 0.6, 0.1, -0.14, 0.08, 0.45, 0.45); return m.ico(stone(L), 0.3, 1, 5, 0, 0, 0, 1.2, 0.5, 1.2); }, std],
    stalag: [(L) => new Model().add(stone(L), cone(7).scale(0.4, 1.9, 0.4)).add(stone(L), cone(6).scale(0.22, 0.8, 0.22), 0.36, 0, 0.15).add(stone(L), cone(6).scale(0.18, 0.5, 0.18), -0.3, 0, 0.25), std], rubble: [(L) => new Model().ico(stone(L), 0.38, 1, 2, 0, 0.12, 0, 1.2, 0.8, 1).ico(stone(L), 0.22, 1, 6, 0.45, 0.07, 0.15).ico(stone(L), 0.16, 1, 9, -0.3, 0.05, 0.36), std],
    stakes: [() => new Model().box(wood, 0.12, 1.15, 0.12, 0, 0.5, 0, 0, 0, 0, true).cyl(rope, 0.085, 0.085, 0.12, 6, 0, 0.86, 0), std], ropes: [() => new Model().box(rope, 0.05, 0.05, 1, 0, 0, 0), (o, q) => { spin(o, q); o.scale.z = q.L; }],
    vines: [() => { const m = new Model().cyl(root2, 0.03, 0.05, 1, 5, 0, -0.5, 0); for (let i = 0; i < 7; i++) m.box(leaf, 0.26, 0.012, 0.13, Math.cos(i * 2.4) * 0.13, -0.12 - i * 0.13, Math.sin(i * 2.4) * 0.13, 0, -i * 2.4, -0.5); return m; }, (o, e) => { o.rotation.y = e.a; o.scale.set(e.s, e.L, e.s); }],
    crusts: [(L) => new Model().ico(stone(L), 0.42, 1, 3, 0, 0.06, 0, 1.3, 0.6, 1).ico(stone(L), 0.26, 1, 7, 0.42, 0.04, 0.12), std], embers: [(L) => new Model().ico(stone(L), 0.42, 1, 3, 0, 0.1, 0, 1.2, 0.7, 1.1).ico(glowM(L), 0.31, 1, 8, 0.05, 0.22, 0.05, 1.1, 0.7, 1), std],
    basalt: [(L) => { const m = new Model(); [[0, 0, 2.3], [0.42, 0.1, 1.7], [-0.24, 0.36, 1.25], [0.14, -0.42, 1.9], [-0.42, -0.1, 0.8], [0.32, 0.5, 0.6]].forEach(([x, z, h]) => m.cyl(stone(L), 0.24, 0.24, h, 6, x, h / 2 - 0.1, z)); return m; }, std],
    shards: [() => { const m = new Model(), i = ice(); cr1(m, i, 1.35, 0.17, 0, 0, 0.08, 0.1, 5); cr1(m, i, 0.95, 0.14, 0.2, 0.06, 0.1, -0.42, 5); cr1(m, i, 0.8, 0.12, -0.18, 0.08, 0.4, 0.4, 5); cr1(m, i, 0.6, 0.1, 0.02, -0.18, -0.5, 0.05, 5); return m.ico(snow, 0.36, 1, 5, 0, 0, 0, 1.2, 0.4, 1.2); }, std], snow: [() => new Model().ico(snow, 0.7, 1, 4, 0, 0, 0, 1.3, 0.32, 1.1, 0.2), std],
    icecols: [() => { const m = new Model(), i = ice(); return m.cyl(i, 0.62, 1.25, 0.5, 8, 0, 0.25, 0).cyl(i, 1.35, 0.62, 0.5, 8, 0, 0.75, 0); }, (o, e) => { o.rotation.y = e.a; o.scale.set(e.s, e.H, e.s); }],
    gems: [(L) => { const m = new Model(), g = glowM(L), g2 = gemM(L); cr1(m, g2, 1, 0.17, 0, 0, 0.12, 0.1); cr1(m, g2, 0.72, 0.13, 0.17, 0.08, 0.2, -0.42); cr1(m, g, 0.6, 0.1, -0.15, 0.06, 0.36, 0.42); cr1(m, g2, 0.5, 0.1, 0, -0.17, -0.45, 0); return m; }, nrm], bigems: [(L) => { const m = new Model(), g = glowM(L), g2 = gemM(L); cr1(m, g2, 1.9, 0.27, 0, 0, 0.35, 0.05); cr1(m, g, 1.3, 0.2, 0.3, 0.05, 0.3, -0.4); cr1(m, g2, 1.1, 0.19, -0.28, 0.02, 0.35, 0.42); cr1(m, g, 0.8, 0.14, 0.05, 0.25, 0.8, 0); return m.ico(stone(L), 0.45, 1, 5, 0, 0, -0.05, 1.3, 0.45, 1.1); }, std],
    lilies: [(L) => new Model().cyl(leaf, 0.34, 0.34, 0.03, 8, 0, 0, 0).cyl(leaf, 0.22, 0.22, 0.03, 7, 0.45, 0, 0.2).add(glowM(L), cone(6).scale(0.12, 0.2, 0.12), 0, 0.02, 0).ico(glowM(L), 0.07, 0, 2, 0.45, 0.07, 0.2), std], pebbles: [(L) => new Model().ico(stone(L), 0.2, 1, 2, 0, 0.03, 0, 1.2, 0.5, 1).ico(stone(L), 0.14, 1, 5, 0.3, 0.02, 0.1, 1.1, 0.5, 1).ico(glowM(L), 0.07, 0, 7, -0.2, 0.05, 0.16), std],
    boats: [() => { const m = new Model().box(wood, 0.9, 0.08, 2.4, 0, 0.12, 0); for (const s of [-1, 1]) m.box(wood, 0.08, 0.5, 2.5, s * 0.52, 0.34, 0, 0, 0, -s * 0.28).box(wood, 0.08, 0.45, 0.75, s * 0.26, 0.36, 1.45, 0, -s * 0.72, 0).box(wood, 0.08, 0.45, 0.75, s * 0.26, 0.36, -1.45, 0, s * 0.72, 0); return m.box(wood, 1, 0.06, 0.24, 0, 0.42, 0.35).box(wood, 0.07, 0.05, 1.9, 0.35, 0.56, 0.1, 0.12, 0.3, 0).box(dark, 0.7, 0.03, 0.5, 0, 0.18, -0.5); }, std],
    steps: [(L) => new Model().box(get('step' + L.key, () => lam({ map: T.grain, color: L.f })), 1, 1, 1, 0, 0, 0), (o, e) => { o.rotation.y = e.a; o.position.y -= 0.03; o.scale.set(e.w * 1.98, 0.3, e.L * 1.04); }],
    sconces: [() => new Model().box(iron, 0.14, 0.3, 0.05, 0, -0.05, 0).box(iron, 0.05, 0.05, 0.24, 0, -0.08, 0.12).cyl(dark, 0.09, 0.05, 0.2, 6, 0, 0, 0.22).add(flame2, cone(6).scale(0.09, 0.32, 0.09), 0, 0.1, 0.22).add(flame, cone(5).scale(0.05, 0.2, 0.05), 0, 0.1, 0.22), std],
    braziers: [(L) => new Model().cyl(slab(L), 0.18, 0.3, 0.8, 6, 0, 0.4, 0).cyl(iron, 0.42, 0.2, 0.28, 8, 0, 0.94, 0).cyl(dark, 0.36, 0.36, 0.05, 8, 0, 1.07, 0).add(flame2, cone(5).scale(0.17, 0.78, 0.17), 0, 1.06, 0).add(flame2, cone(5).scale(0.12, 0.5, 0.12), 0.16, 1.06, 0.06).add(flame2, cone(5).scale(0.12, 0.42, 0.12), -0.13, 1.06, 0.11).add(flame, cone(5).scale(0.09, 0.4, 0.09), 0.03, 1.07, 0.15).add(flame, cone(5).scale(0.09, 0.36, 0.09), 0, 1.07, -0.15), std],
    tombs: [(L) => new Model().box(slab(L), 1.15, 0.75, 2.2, 0, 0.37, 0).box(slab(L), 1.35, 0.16, 2.4, 0, 0.08, 0).box(stone(L), 1.3, 0.18, 2.36, 0.08, 0.84, 0.05, 0, 0.06, 0).box(stone(L), 0.5, 0.16, 1.5, 0.08, 1, 0.05, 0, 0.06, 0).ico(stone(L), 0.22, 1, 3, 0.05, 1.02, -0.78, 1, 0.7, 1, 0.1).box(goldM(), 1.17, 0.07, 2.22, 0, 0.6, 0), std],
    statues: [(L) => new Model().box(slab(L), 0.95, 0.4, 0.95, 0, 0.2, 0).box(stone(L), 0.6, 1.1, 0.42, 0, 0.95, 0).box(stone(L), 0.78, 0.3, 0.46, 0, 1.45, 0).box(stone(L), 0.36, 0.42, 0.36, 0, 1.82, 0).box(stone(L), 0.44, 0.1, 0.42, 0, 2.05, 0).box(lampM(L), 0.07, 0.05, 0.03, -0.08, 1.85, 0.18).box(lampM(L), 0.07, 0.05, 0.03, 0.08, 1.85, 0.18).box(goldM(), 0.1, 0.9, 0.06, 0, 1.05, 0.3).box(stone(L), 0.16, 0.6, 0.3, -0.36, 1.1, 0.12, -0.5, 0, 0).box(stone(L), 0.16, 0.6, 0.3, 0.36, 1.1, 0.12, -0.5, 0, 0), std],
    urns: [() => new Model().cyl(clay, 0.24, 0.13, 0.32, 8, 0, 0.16, 0).cyl(clay, 0.12, 0.24, 0.2, 8, 0, 0.42, 0).cyl(clay, 0.16, 0.12, 0.1, 8, 0, 0.56, 0).cyl(goldM(), 0.245, 0.245, 0.04, 8, 0, 0.31, 0), std],
    shroomA: [(L) => shroom(L, L.glow, 'A', 0), std], shroomB: [(L) => shroom(L, L.glow2, 'B', 1), std], tuftA: [(L) => tuft(L, L.glow, 'A'), std], tuftB: [(L) => tuft(L, L.glow2, 'B'), std],
    shelfA: [(L) => new Model().cyl(glowM(L, L.glow, 'A'), 0.5, 0.36, 0.1, 9, 0, 0.1, 0, 1.45, 0, 0).cyl(glowM(L, L.glow, 'A'), 0.34, 0.24, 0.08, 8, 0.3, 0.1, 0.42, 1.45, 0, 0), nrm], shelfB: [(L) => new Model().cyl(glowM(L, L.glow2, 'B'), 0.5, 0.36, 0.1, 9, 0, 0.1, 0, 1.45, 0, 0).cyl(glowM(L, L.glow2, 'B'), 0.34, 0.24, 0.08, 8, 0.3, 0.1, 0.42, 1.45, 0, 0), nrm],
    threads: [(L) => { const m = new Model(); for (let i = 0; i < 4; i++) m.box(stone(L), 0.02, 1 - i * 0.17, 0.02, Math.cos(i * 2) * 0.14, -(1 - i * 0.17) / 2, Math.sin(i * 2) * 0.14).ico(glowM(L, i & 1 ? L.glow : L.glow2, i & 1 ? 'A' : 'B'), 0.05, 0, i, Math.cos(i * 2) * 0.14, -1 + i * 0.17, Math.sin(i * 2) * 0.14, 1, 0.5, 1); return m; }, (o, e) => { o.rotation.y = e.a; o.scale.set(1, e.L, 1); }],
    ferns: [() => { const m = new Model(); for (let i = 0; i < 3; i++) m.add(fern, new THREE.PlaneGeometry(1.1, 0.95), 0, 0.42, 0, 0, i * 1.05, 0); return m; }, std],
    flags: [() => { const m = new Model().box(rope, 3.2, 0.025, 0.025, 0, 0, 0); for (let i = 0; i < 7; i++) m.add(cloth[i % 3], new THREE.PlaneGeometry(0.26, 0.34), -1.35 + i * 0.45, -0.19, 0, 0.25 * Math.sin(i * 2), 0, 0); return m; }, std],
  };
  function lamM(c) { return get('lam' + c, () => lam({ map: T.grain, color: c })); } function goldM() { return lamM(0xe0a93a); } function slab(L) { return get('slab' + L.key, () => lam({ map: T.rock, color: L.b })); } function gemM(L) { return get('gem' + L.key, () => lam({ map: T.rock, color: hx(L.glow).lerp(W1, 0.1), emissive: hx(L.glow), emissiveIntensity: 0.3, flatShading: true })); }

  const clear = () => { for (const g of api.groups) g.G.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); root.clear(); for (const g of own) g.dispose(); own.length = 0; };
  const inst = (parent, geo, mat, list, fn) => { if (!list?.length) return null; own.push(geo); const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { O.position.set(e.x, e.y, e.z); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); fn(O, e); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.computeBoundingSphere(); m.receiveShadow = false; parent.add(m); return m; };
  const deco = (parent, k, L, list) => { if (!list?.length) return; const [mk, pose] = DECO[k]; for (const { mat, geo } of mk(L).bake()) inst(parent, geo, mat, list, pose); };
  const disc = () => { const g = new THREE.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2); return g; };
  const moteG = (c, r) => { const q = c.motes, p = [], h = []; for (let i = 0; i < q.n * 6 && h.length < q.n; i++) { const R = c.rooms[Math.floor(r() * c.rooms.length)], a = r() * 6.28, d = Math.sqrt(r()) * R.r, x = R.x + Math.cos(a) * d, z = R.z + Math.sin(a) * d, y = R.y + 0.4 + r() * Math.min(7, R.prim.H - 1); if (caveSDF(x, y, z) > -0.5) continue; p.push(x, y, z); h.push(r()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); g.computeBoundingSphere(); return g; };
  const moteM = (q) => new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uC: { value: hx(q.col) }, uV: { value: q.v }, uS: { value: q.s } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aH; uniform float uTime,uV,uS; varying float vA; void main(){ float t = fract(aH*7.3 + uTime*abs(uV)*.35), s = sign(uV); vec3 p = position; p.y += (t - .5)*2.4*s; p.x += sin(uTime*.5 + aH*40.)*.35; p.z += cos(uTime*.4 + aH*70.)*.35; vA = sin(t*3.1416)*(.55 + .45*sin(uTime*2. + aH*90.)); vec4 m = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = clamp(uS*360./max(.5,-m.z), 1., 5.); }', fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC, vA*.8); }' });

  /** Bouche de la grotte : des blocs de roche, puis ce qui annonce l'archetype. */
  function portal(G, c, e, L, r, first) {
    const k = c.kind, a = Math.atan2(e.dx, e.dz), X = (s, l) => e.x + e.dx * s - e.dz * l, Z = (s, l) => e.z + e.dz * s + e.dx * l, m = new Model(), at = (s, l, y, R, q, mt = stone(L)) => m.ico(mt, R, 1, q, X(s, l), y, Z(s, l), 1.1, 0.95, 1.1), E = {}, add = (t, s, l, sc = 1, o = {}) => { const x = X(s, l), z = Z(s, l); (E[t] ??= []).push({ x, y: terrainAt(x, z) - 0.03, z, a: r() * 6.28, s: sc, ...o }); };
    const big = k === 'mine' ? 0.62 : k === 'crypte' ? 0.45 : 1.05, mt = k === 'glace' ? ice() : stone(L); for (const sd of [-1, 1]) { at(0.5, sd * (2.55 + big * 0.25), e.y + 0.3, big + r() * 0.25, 2 + sd); at(1.2, sd * (2.65 + big * 0.2), e.y + 1.6, big * 0.95 + r() * 0.25, 9 + sd, mt); at(-0.9 - r(), sd * (2.9 + r() * 0.6), e.y + 0.05, 0.42 + r() * 0.3, 5 + sd); if (k !== 'mine' && k !== 'crypte') at(1.75, sd * (1.7 + r() * 0.3), e.y + 3.25, 0.95 + r() * 0.25, 14 + sd, mt); } if (k !== 'mine' && k !== 'crypte') at(1.95, 0.2, e.y + 3.95, 1.05, 21, mt);
    const po = new Model(); let any = false; const up = () => { any = true; return po; };
    if (k === 'mine') up().box(wood, 0.36, 3.2, 0.36, -1.85, 1.5, 0, 0, 0, -0.04, true).box(wood, 0.36, 3.2, 0.36, 1.85, 1.5, 0, 0, 0, 0.04, true).box(wood, 4.7, 0.4, 0.44, 0, 3.12, 0).box(wood, 4.2, 0.16, 1.1, 0, 3.4, 0.1).box(wood, 0.18, 1, 0.2, -1.45, 2.65, 0, 0, 0, -0.8, true).box(wood, 0.18, 1, 0.2, 1.45, 2.65, 0, 0, 0, 0.8, true).box(dark, 0.22, 0.05, 0.22, 1.2, 2.72, -0.16).box(dark, 0.2, 0.05, 0.2, 1.2, 2.4, -0.16).box(lampM(L), 0.14, 0.26, 0.14, 1.2, 2.56, -0.16);
    if (k === 'crypte') { const s = slab(L); up().box(s, 0.8, 3.5, 0.8, -2.2, 1.6, 0).box(s, 0.8, 3.5, 0.8, 2.2, 1.6, 0).box(s, 1.05, 0.35, 1.05, -2.2, 0.1, 0).box(s, 1.05, 0.35, 1.05, 2.2, 0.1, 0).box(s, 5.6, 0.6, 1, 0, 3.6, 0).box(s, 4.4, 0.45, 0.9, 0, 4.1, 0.05).box(s, 2.8, 0.4, 0.8, 0, 4.5, 0.1).ico(lampM(L), 0.24, 1, 3, 0, 3.62, -0.5, 1, 0.55, 0.5, 0.1).box(goldM(), 1.3, 0.07, 0.06, 0, 3.28, -0.5); for (const q of [-1, 1]) add('braziers', -2.2, q * 2.5, 1); add('statues', -1, 3.6, 1, { a: a + Math.PI }); add('statues', -1, -3.6, 1, { a: a + Math.PI }); }
    if (k === 'cath') { for (const q of [-1, 1]) up().box(stone(L), 0.9, 5.4, 0.8, q * 1.95, 2.2, 0.1, 0, 0, q * 0.36).box(stone(L), 0.6, 2.8, 0.6, q * 3.2, 1.1, -0.2, 0, 0.3, q * 0.1); for (const q of [-1, 1]) add('candles', -1.2, q * 2.2, 1.2); }
    if (k === 'laby') { for (const q of [-1, 1]) { up().box(stone(L), 0.8, 2.9, 0.5, q * 2.75, 1.2, -1.6, 0, q * 0.25, q * 0.08); (E.glyphs ??= []).push({ x: X(-1.88, q * -2.72), y: e.y + 1.7, z: Z(-1.88, q * -2.72), nx: -e.dx, ny: 0, nz: -e.dz, s: 0.75, v: q > 0 ? 0 : 2 }); } add('bones', -2.4, 2.1, 0.9); }
    if (k === 'gouffre') { let p = null; for (const q of [-5, -3.6, -2.2]) for (const sd of [2.3]) { add('stakes', q, sd); const s = E.stakes.at(-1); s.a = 0; if (p) (E.ropes ??= []).push({ x: (p.x + s.x) / 2, y: (p.y + s.y) / 2 + 0.88, z: (p.z + s.z) / 2, a: Math.atan2(s.x - p.x, s.z - p.z), p: -Math.asin((s.y - p.y) / Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z)), L: Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) }); p = s; } add('crystals', -0.6, -2.4, 0.9); add('cairnbig', -3, -2.6, 0.8); }
    if (k === 'tube') { for (const [s, l, q] of [[-0.6, 2.6, 1], [-0.6, -2.6, 1.1], [0.4, 3.1, 1.4], [0.4, -3.1, 1.3]]) add('basalt', s, l, q); add('embers', -1.4, 2.2, 0.8); add('embers', -1.2, -2.3, 0.7); }
    if (k === 'glace') { for (const [s, l, q] of [[-0.8, 2.4, 1.5], [-0.6, -2.5, 1.7], [0.2, 3.2, 1.9], [-1.8, -3, 1]]) add('shards', s, l, q); E.icicles = []; for (let i = 0; i < 9; i++) E.icicles.push({ x: X(0.7, -1.6 + i * 0.4), y: e.y + 3.15 - Math.abs(i - 4) * 0.12, z: Z(0.7, -1.6 + i * 0.4), L: 0.35 + r() * 0.65, w: 0.09 }); }
    if (k === 'geode') for (const [s, l, q] of [[-0.8, 2.3, 0.8], [-0.7, -2.4, 0.95], [-1.7, 2.8, 0.5], [0.1, -3, 1.1]]) add('bigems', s, l, q, { a: a + Math.PI });
    if (k === 'lac') { for (const l of [2.4, -2.5, 3.1]) add('ferns', -1 - r(), l, 1.2); add('crystals', -0.7, -2.3, 0.7); add('lilies', -1.6, 2.2, 1); }
    if (k === 'champ') { for (const [t, s, l, q] of [['shroomA', -1, 2.7, 0.75], ['shroomB', -1.1, -2.8, 0.85], ['tuftA', -2, -2.3, 1.1], ['tuftB', -1.9, 2.2, 1.2], ['shroomA', 0.6, -3.4, 1.05]]) add(t, s, l, q); }
    if (k === 'trav') { (E.flags ??= []).push({ x: X(-0.4, 0), y: e.y + 3.1, z: Z(-0.4, 0), a, s: 1.25 }); for (const l of [2.4, -2.4, 3]) add('ferns', -0.8 - r(), l, 1.1); add('cairnbig', -2.6, first ? 2.6 : -2.6, 0.85); }
    if (k !== 'crypte' && k !== 'mine') { const w = ['lac', 'trav', 'champ', 'cath', 'gouffre'].includes(k); if (w) { E.vines = []; for (let i = 0; i < 6; i++) { const l = -1.5 + i * 0.6; E.vines.push({ x: X(0.75, l), y: e.y + 3.25 - Math.abs(l) * 0.22, z: Z(0.75, l), L: 0.35 + r() * 0.75, a: r() * 6, s: 0.8 }); } } }
    for (const { mat, geo } of m.bake()) { own.push(geo); G.add(new THREE.Mesh(geo, mat)); } if (any) { const g = po.group(); g.position.set(e.x + e.dx * 0.15, e.y, e.z + e.dz * 0.15); g.rotation.y = a; for (const q of g.children) { own.push(q.geometry); } G.add(g); }
    for (const t in E) if (t === 'glyphs') glyphs(G, E[t]); else if (t === 'icicles') inst(G, cone(5), ice(), E[t], (o, q) => { o.rotation.z = Math.PI; o.scale.set(q.w, q.L, q.w); }); else deco(G, t, L, E[t]);
  }
  const glyphs = (G, l) => { for (let v = 0; v < 3; v++) inst(G, new THREE.PlaneGeometry(1, 1), glyphM[v], l.filter((e) => e.v === v), (o, e) => nrm(o, e, FW)); };

  const api = { root, groups: [] };
  api.rebuild = () => {
    clear(); api.groups = []; for (let i = 0; i < MAXDOOR; i++) { const e = doors[i]; if (e) { CU.uEnt.value[i].set(e.x, e.y, e.z, 1); CU.uEntD.value[i].set(e.dx, e.dz); } else CU.uEnt.value[i].set(0, 0, 0, 0); }
    for (const c of caves) {
      const L = lookOf(c), G = new THREE.Group(), I = new THREE.Group(), mm = c.mesh, g = new THREE.BufferGeometry(), mat = (mats[c.id + L.key] ??= rockMaterial(L, U.uTime)), P = c.props, e = c.entrance, r = rng(Math.round(e.x * 97 + e.z * 13) >>> 0); own.push(g);
      g.setAttribute('position', new THREE.BufferAttribute(mm.pos, 3)); g.setAttribute('aSky', new THREE.BufferAttribute(mm.sky, 1)); g.setAttribute('aGlow', new THREE.BufferAttribute(mm.glow, 3)); g.setAttribute('normal', new THREE.BufferAttribute(mm.nor, 3)); g.setIndex(new THREE.BufferAttribute(mm.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...mm.mid), mm.rad + 0.5);
      const u = mat.userData.u; u.uWy.value = c.water ? c.water[0].y : -99; [0, 1].forEach((i) => { const d = c.doors[i] || e; u.uDoorP.value[i].set(d.x, d.z, d.dx, d.dz); }); const rock = new THREE.Mesh(g, mat); rock.receiveShadow = true; G.add(rock);
      for (const k in DECO) if (P[k]) deco(I, k, L, P[k]); if (P.glyphs) glyphs(I, P.glyphs); const flat = (o, q) => { o.scale.set(q.R, 1, q.R); };
      inst(I, cone(), c.kind === 'glace' ? ice() : stone(L), P.spikes, (o, q) => { o.rotation.y = q.a; o.rotation.z = Math.PI; o.scale.set(q.w, q.L, q.w); }); inst(I, new THREE.BoxGeometry(0.025, 1, 0.025).translate(0, 0.5, 0), dark, P.lamps?.filter((l) => l.hang), (o, q) => { o.position.y += 0.15; o.scale.y = q.hang; });
      { const w = new THREE.PlaneGeometry(1.8, 1.8); inst(I, w, webM, P.webs, std); }
      if (P.beams) { const b = new THREE.CylinderGeometry(0.4, 1, 1, 12, 1, true); b.translate(0, 0.5, 0); inst(I, b, F.beam(L.glow), P.beams, (o, q) => { o.rotation.y = q.a; o.scale.set(q.s, q.H, q.s); }).renderOrder = 6; }
      if (P.water) inst(I, disc(), F.water(L.glow), P.water, flat).renderOrder = 4; if (P.pools) inst(I, disc(), F.water(L.glow), P.pools, flat).renderOrder = 4; if (P.magma) inst(I, disc(), F.lava(L.glow), P.magma, flat); if (P.icepond) inst(I, disc(), F.ice(L.glow), P.icepond, flat).renderOrder = 4;
      if (P.falls) { const f = new Model().add(webM, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)).add(webM, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), 0, 0, 0, 0, 1.2, 0).bake()[0].geo; inst(I, f, F.fall(L.glow), P.falls, (o, q) => { o.rotation.y = q.a; o.scale.set(q.s, q.H, q.s); }).renderOrder = 5; }
      if (c.motes) { const pg = moteG(c, r), pm = moteM(c.motes); own.push(pg, pm); const pt = new THREE.Points(pg, pm); pt.renderOrder = 7; I.add(pt); }
      c.doors.forEach((d, i) => portal(G, c, d, L, r, !i)); G.add(I); G.traverse((o) => { if (o.isMesh || o.isPoints) { o.matrixAutoUpdate = false; o.updateMatrix(); } }); root.add(G); api.groups.push({ G, I, g, c });
    }
  };
  const near = []; // lueurs les plus proches, pour les objets poses en grotte
  api.update = (cam) => {
    const p = cam.position; near.length = 0; for (const g of api.groups) { const m = g.c.mesh; let d = 1e9; for (const e of g.c.doors) d = Math.min(d, Math.hypot(p.x - e.x, p.z - e.z)); const under = p.y < terrainAt(p.x, p.z) + 0.3, inn = under && Math.hypot(p.x - m.mid[0], p.z - m.mid[2]) < m.rad + 4, full = inn || d < 26; g.G.visible = under ? inn || d < 30 : d < 130; g.I.visible = full; g.g.setDrawRange(0, full ? Infinity : m.near); if (inn || d < 14) for (const q of g.c.glows) { const k = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (k < 26) near.push({ q, k, s: k - q.r * q.i * 0.35 }); } }
    near.sort((a, b) => a.s - b.s); for (let i = 0; i < 6; i++) { const n = near[i]; if (!n) { CU.uGlP.value[i].w = 0; continue; } const f = smooth(26, 18, n.k) * n.q.i; CU.uGlP.value[i].set(n.q.x, n.q.y, n.q.z, n.q.r); CU.uGlC.value[i].set(n.q.c[0] * f, n.q.c[1] * f, n.q.c[2] * f); }
  };
  return api;
}
