// Eau : la scene est rendue sans eau (couleur + profondeur), recopiee a l'ecran, puis la surface est dessinee
// par-dessus avec refraction, absorption par canal, reflets planaires, ecume. Gere aussi la vue sous l'eau.
import * as THREE from 'three';
import { U, heightAt } from './world.js';

// ---- lumiere sur le fond : absorption verticale + caustiques en mailles. A appliquer a la couleur diffuse (lineaire).
// Ne demande que `cameraPosition`, fournie par three dans tous les shaders de fragments.
export const WATER_GLSL = /* glsl */`
#ifndef WATER_FLOOR
#define WATER_FLOOR
  vec2 wfHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float wfCell(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = wfHash(i + g), r = g + .5 + .42*sin(t + 6.2831*h) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    return 1. - smoothstep(.0, .26, sqrt(b) - sqrt(a)); }
  float waterCaustic(vec3 p, float t){ vec2 q = floor((p.xz - p.y*vec2(.35,.2))*13.)/13.; q += .22*sin(q.yx*1.7 + vec2(t*.7, -t*.6)) + .09*sin(q.yx*4.3 - vec2(t*.9, t*.8));
    float a = wfCell(q*1.05 + t*.06, t*1.25), b = wfCell(q*1.7 + 7.3 - t*.05, t*1.6); return a*a*.42 + b*b*.20 + a*b*.75; }
  vec3 waterFloor(vec3 c, vec3 p, float t){
    float d = -p.y; if (d <= 0.) return c;
    float far = distance(cameraPosition, p), k = smoothstep(.02, .55, d) * mix(1., .22, smoothstep(1.2, 7., d));
    float m = far < 46. ? waterCaustic(p, t) * (1. - smoothstep(22., 46., far)) : 0.;
    c = mix(c, dot(c, vec3(.3, .55, .15)) * vec3(1.18, 1.02, .90), k * .42) * exp(-d * vec3(.060, .018, .006));
    return c * (mix(1., 1.04, k) + k * m * vec3(.62, .74, .72));
  }
#endif
`;

// ---- houle : memes ondes cote CPU et GPU. [dirx, dirz, k, w, amplitude, distance de disparition]
const WAVES = [[0.8, 0.6, 0.419, 1.15, 0.045, 130], [-0.5, 0.866, 0.74, 1.6, 0.028, 70], [0.2, -0.98, 1.337, 2.2, 0.014, 34]];
// houle de tempete : ondes longues ajoutees selon SEA.k (0..1, regle par la meteo). Crete pincee par l'harmonique c ; elle meurt sur les petits fonds, donc rien n'entre dans les terres.
const STORM = [[0.80, 0.60, 0.128, 1.12, 1.10, 420], [0.94, 0.3412, 0.215, 1.45, 0.52, 240], [0.50, 0.866, 0.37, 1.90, 0.24, 120]], SC = 0.25, SD0 = 0.9, SD1 = 8;
const f1 = (v) => v.toFixed(4);
export const SEA = { k: 0 }, SEA_DIR = [0.8, 0.6];
/** Part de la houle de tempete qui subsiste ici (0 au bord, 1 au large), selon la profondeur. */
export const seaDepth = (x, z) => { const t = Math.min(1, Math.max(0, (-heightAt(x, z) - SD0) / (SD1 - SD0))); return t * t * (3 - 2 * t); };
export function swellAt(x, z, t = U.uTime.value) {
  let y = 0; for (const [a, b, k, w, A] of WAVES) y += A * Math.sin((x * a + z * b) * k - t * w); if (SEA.k <= 0) return y; const d = seaDepth(x, z) * SEA.k; if (d <= 0) return y;
  let s = 0; for (const [a, b, k, w, A] of STORM) { const p = (x * a + z * b) * k - t * w; s += A * (Math.sin(p) - SC * Math.cos(2 * p)); } return y + s * d; }
const fade = (F) => `(1.-smoothstep(${f1(F * 0.4)},${f1(F)},d))`, ph = ([a, b, k, w]) => `(dot(q,vec2(${f1(a)},${f1(b)}))*${f1(k)} - t*${f1(w)})`;
const SWELL = /* glsl */`
  float swell(vec2 q, float t, float d){ float y = 0.; ${WAVES.map((W) => `y += ${f1(W[4])}*${fade(W[5])}*sin${ph(W)};`).join(' ')} return y; }
  vec2 swellSlope(vec2 q, float t, float d){ vec2 s = vec2(0.); ${WAVES.map((W) => `s += vec2(${f1(W[0] * W[2] * W[4])},${f1(W[1] * W[2] * W[4])})*${fade(W[5])}*cos${ph(W)};`).join(' ')} return s; }
  float seaK(float gh){ return uSea*smoothstep(${f1(SD0)}, ${f1(SD1)}, -gh); }
  float storm(vec2 q, float t, float d){ float y = 0., p; ${STORM.map((W) => `p = ${ph(W)}; y += ${f1(W[4])}*${fade(W[5])}*(sin(p) - ${f1(SC)}*cos(2.*p));`).join(' ')} return y; }
  vec2 stormSlope(vec2 q, float t, float d){ vec2 s = vec2(0.); float p; ${STORM.map((W) => `p = ${ph(W)}; s += vec2(${f1(W[0] * W[2] * W[4])},${f1(W[1] * W[2] * W[4])})*${fade(W[5])}*(cos(p) + ${f1(2 * SC)}*sin(2.*p));`).join(' ')} return s; }
`;
// hauteur du sol, avec les memes triangles que le maillage du terrain (grille de 1 m)
const FLOOR = /* glsl */`
  float ground(vec2 q){ ivec2 S = textureSize(uField, 0); vec2 g = q + float(S.x - 1)*.5; if (min(g.x, g.y) < 0. || max(g.x, g.y) >= float(S.x - 1)) return -30.;
    ivec2 i = ivec2(g); vec2 f = fract(g); float b = texelFetch(uField, i + ivec2(0,1), 0).r, d = texelFetch(uField, i + ivec2(1,0), 0).r;
    if (f.x + f.y <= 1.) { float a = texelFetch(uField, i, 0).r; return a + (d-a)*f.x + (b-a)*f.y; } float c = texelFetch(uField, i + ivec2(1), 0).r; return c + (b-c)*(1.-f.x) + (d-c)*(1.-f.y); }
`;

const COMMON = /* glsl */`
  precision highp float; precision highp sampler2D;
  uniform sampler2D tScene, tDepth, tRefl, uField;
  uniform mat4 uReflM;
  uniform vec3 uLight, uSunC, uSunD, uFog, uX, uY, uF, uDeep;
  uniform vec2 uRes, uNF, uFogR;
  uniform float uTime, uSub, uCamD, uSea, uRain;
  uniform vec4 uRip[8];
  vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  vec3 nd(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.), du = 30.*f*f*(f*(f-2.)+1.);
    float a = h21(i), b = h21(i+vec2(1,0)), c = h21(i+vec2(0,1)), d = h21(i+vec2(1,1)), k = a-b-c+d;
    return vec3(a + (b-a)*u.x + (c-a)*u.y + k*u.x*u.y, du*(vec2(b-a, c-a) + k*u.yx)); }
  float linZ(float d){ return uNF.x*uNF.y / (uNF.y - d*(uNF.y - uNF.x)); }
  vec3 rayAt(vec2 uv){ return uF + (uv.x*2.-1.)*uX + (uv.y*2.-1.)*uY; }
  float sceneZ(vec2 uv){ return linZ(texture2D(tDepth, uv).r); }
  ${FLOOR}
  vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }
  float foamWeb(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8., b = 8.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + h22(i + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return 1. - smoothstep(0., .30, sqrt(b) - sqrt(a)); }
  ${SWELL}
  // ronds de pluie : une goutte par case, qui retombe ailleurs a chaque cycle ; renvoie pente + eclat
  vec3 rings(vec2 p, float t){ vec2 i = floor(p), f = p - i; float h = h21(i + 3.7); if (h > uRain*1.15) return vec3(0.); float c = t*1.7 + h*9., k = fract(c); vec2 e = f - .28 - .44*h22(i + floor(c)*7.31); float d = length(e) + 1e-4, w = exp(-pow((d - k*.30)*24., 2.))*(1. - k); return vec3(e/d*w, w); }
  // brouillard sous-marin : v = direction de regard, d = distance dans l'eau
  vec3 veil(vec3 v){ float u = v.y*.5 + .5; return uDeep * mix(.42, 1.75, smoothstep(.1, 1., u)) * (1. + .55*pow(max(dot(v, uSunD), 0.), 6.)) * uLight; }
  vec3 under(vec3 c, float d, vec3 v){ return mix(veil(v), c * exp(-d*vec3(.080,.020,.006)), exp(-pow(d/14., 1.3))); }
  // rayons : bruit projete depuis la surface le long du soleil
  float shafts(vec3 dir, float dmax){ float s = 0.; vec2 sl = uSunD.xz/max(uSunD.y, .35);
    for (int i = 0; i < 13; i++) { float d = (float(i) + .5)/13.*min(dmax, 20.); vec3 p = cameraPosition + dir*d; if (p.y > 0.) break; vec2 e = p.xz - sl*p.y; float n = vn(e*.62 + uTime*.10)*.62 + vn(e*1.7 - uTime*.16)*.38; s += smoothstep(.50, .72, n)*exp(p.y*.10 - d*.075); }
    return s/13.; }
  vec3 shaftLight(vec3 v, float d){ return uSunC*vec3(.11,.30,.30)*shafts(v, d)*smoothstep(-.7, .5, v.y)*(.45 + 1.3*pow(max(dot(v, uSunD), 0.), 3.)); }
`;

const VERT = /* glsl */`
  precision highp sampler2D; uniform float uTime, uSea; uniform sampler2D uField; varying vec3 vW; varying vec4 vR; uniform mat4 uReflM;
  ${SWELL} ${FLOOR}
  void main(){ vec3 w = vec3(position.x + cameraPosition.x, 0., position.z + cameraPosition.z); vR = uReflM * vec4(w, 1.);
    float d = length(position.xz); w.y = swell(w.xz, uTime, d); if (uSea > 0.) w.y += seaK(ground(w.xz))*storm(w.xz, uTime, d); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;

const SURFACE = /* glsl */`
  ${COMMON}
  varying vec3 vW; varying vec4 vR;
  void main(){
    vec2 q = vW.xz; float gh = ground(q); if (gh > .3) discard;
    vec3 E = cameraPosition - vW; float dist = length(E); vec3 V = E/dist; float t = uTime, col0 = vW.y - gh, col = max(col0, 0.);
    vec2 uv = gl_FragCoord.xy/uRes; float zw = 1./gl_FragCoord.w; bool above = gl_FrontFacing;

    // --- pentes : houle + quatre echelles de rides, eteintes avec la distance pour ne pas scintiller
    float foot = dist/uRes.y*1.6/max(abs(V.y), .06);
    vec2 s = swellSlope(q, t, dist); float sk = uSea > 0. ? seaK(gh) : 0.; if (sk > 0.) s += stormSlope(q, t, dist)*sk;
    vec3 a = nd(q*mat2(.8,.6,-.6,.8)*vec2(.42,.60) + vec2(t*.22, t*.13));
    vec3 b = nd(q*1.15 + s*2. - vec2(t*.34, -t*.27)); vec3 c1 = nd(q*mat2(.6,-.8,.8,.6)*2.7 + a.yz*.35 + vec2(-t*.55, t*.62)); vec3 c2 = nd(q*6.1 + b.yz*.3 + vec2(t*.9, -t*.8));
    s += a.yz*mat2(.8,-.6,.6,.8)*.050 + b.yz*.060*(1.-smoothstep(.25,.9,foot)) + c1.yz*mat2(.6,.8,-.8,.6)*.050*(1.-smoothstep(.1,.36,foot)) + c2.yz*.030*(1.-smoothstep(.04,.16,foot));
    float ring = 0.;
    for (int i = 0; i < 8; i++) { vec4 r = uRip[i]; float age = t - r.z; if (r.w <= 0. || age > 3.5) continue; vec2 e = q - r.xy; float d = length(e) + 1e-4, k = d - age*1.35, w = exp(-k*k*9.)*exp(-age*1.25)*r.w*smoothstep(3.5,2.5,age); s += e/d*cos(k*13.)*w*.55; ring = max(ring, w*step(.75, cos(k*13.))); }
    s *= 1. + .7*uSea; float drop = 0.; if (uRain > 0. && dist < 26.) { vec3 r1 = rings(q*2.3, t), r2 = rings(q*mat2(.8,.6,-.6,.8)*3.6 + 5., t + .4); float k = 1. - smoothstep(9., 26., dist); s += (r1.xy + r2.xy)*.62*k; drop = max(r1.z, r2.z)*k; }
    s *= smoothstep(-.02, .45, col) * .85 + .15;
    vec3 N = normalize(vec3(-s.x, 1., -s.y));

    // --- refraction : on lit la scene decalee, en refusant ce qui est devant ou hors de l'eau
    float z0 = sceneZ(uv), L0 = max(z0 - zw, 0.)*dist/zw;
    vec2 off = (viewMatrix*vec4(-s.x, 0., -s.y, 0.)).xy * vec2(uRes.y/uRes.x, 1.) * min(L0, 3.5)/(dist + min(L0, 3.5)) * (above ? .30 : .55);
    if (!above) off = (viewMatrix*vec4(-s.x, 0., -s.y, 0.)).xy * vec2(uRes.y/uRes.x, 1.)*.22;
    vec2 uv2 = clamp(uv + off, vec2(.002), vec2(.998)); float z2 = sceneZ(uv2); vec3 P2 = cameraPosition + rayAt(uv2)*z2;
    if (z2 < zw || (above && P2.y > vW.y + .01)) { uv2 = uv; z2 = z0; }
    vec3 sc = texture2D(tScene, uv2).rgb, outc;

    if (above) {
      float len = max(z2 - zw, 0.)*dist/zw; vec2 S = vec2(textureSize(uField, 0))*.5; float rim = max(abs(q.x), abs(q.y)); len += smoothstep(S.x - 40., S.x - 4., rim)*60.;
      // --- absorption par canal, puis lumiere diffusee par l'eau
      vec3 T = exp(-len*vec3(.175, .040, .026)); float veilK = 1. - exp(-len*.088);
      vec3 body = mix(L(vec3(.22,.90,.84)), L(vec3(.09,.70,.86)), smoothstep(.3, 2.6, col)); body = mix(body, L(vec3(.03,.35,.72)), smoothstep(1.8, 8., col + (a.x-.5)*1.6));
      body = mix(body, vec3(.050,.135,.150) + vec3(.03,.10,.09)*clamp(vW.y*.7, 0., 1.), min(.8, uSea*1.7)); // mer de tempete : plombee, verte dans les cretes
      vec3 c = sc*T + body*uLight*.86*veilK;
      // --- reflet : planaire, etire par les rides ; Fresnel adouci par la rugosite de la surface
      vec2 ruv = vR.xy/vR.w + vec2(s.x, s.y)*mix(.42, .16, smoothstep(5., 60., dist)); vec3 R = texture2D(tRefl, clamp(ruv, .002, .998)).rgb; R = mix(R, uFog*.92, smoothstep(.12, .45, uSea));
      float cs = clamp(dot(N, V), 0., 1.), rough = mix(.05, .16, smoothstep(4., 90., dist));
      float F = .02 + .98*pow(1. - cs, 5.*exp(-2.69*rough))/(1. + 22.7*pow(rough, 1.5)); F *= smoothstep(-.01, .22, col0)*.7 + .3;
      c = mix(c, R, F);
      // --- eclats du soleil, en paillettes carrees
      vec2 px = floor(q*(dist < 5. ? 20. : dist < 12. ? 10. : dist < 30. ? 5. : 2.5)); vec3 Hh = normalize(V + uSunD); float nh = max(dot(normalize(N + vec3(h21(px)-.5, 0., h21(px+9.7)-.5)*.10), Hh), 0.);
      float sp = pow(nh, 900.)*.9 + pow(nh, 110.)*.045; c += uSunC*sp*(.12 + .88*step(.55, h21(px + floor(t*6.))))*mix(.42, .6, smoothstep(3., 25., dist));
      // --- ecume : lisere de rivage, vagues qui montent, contour des objets
      float px2 = dist < 7. ? 16. : dist < 20. ? 9. : 6.; vec2 cell = floor(q*px2)/px2; float n = vn(cell*1.3 + 3.), n2 = vn(cell*3.7 + vec2(t*.22, -t*.17)), lace = vn(cell*2.1 - vec2(t*.10, t*.13));
      // dentelle : mailles d'ecume qui s'ouvrent en s'eloignant du bord
      vec2 lq = cell*1.9 + .35*sin(cell.yx*2.3 + vec2(t*.35, -t*.3)) + vec2(t*.05, -t*.04); float web = max(foamWeb(lq), foamWeb(lq*2.1 + 5.)*.72);
      float edge = .006 + .010*n + .004*sin(t*.9 + n*6.), wash = (.07 + .08*n + .04*sin(t*.55 + n*4.))*(1. + 1.3*uSea);
      float foam = step(col, edge*.30); foam = max(foam, step(1. - .80*(1. - smoothstep(0., wash, col))*(.40 + .60*n2), web)*step(col, wash)*.86);
      float cb = col/(1. + 2.2*uSea), ph = fract(cb*1.15 + n*.55 + t*(.13 + .10*uSea)), crest = smoothstep(.66, .95, ph)*step(ph, .985)*(1.-smoothstep(.55, 1.25, cb))*smoothstep(.04,.2,col);
      if (crest > .03) foam = max(foam, step(1. - .52*crest*(.28 + n2), max(web, lace))*.9);
      float side = 1. - smoothstep(.10, .30 + .14*sin(t*1.7 + n*9.), L0); foam = max(foam, step(.42, side*(.55 + .7*n2))*step(L0*V.y + .07, col)); // objet, pas le fond
      foam = max(foam, step(.55, ring*(.7 + .9*n2))*.75);
      foam = max(foam, step(.42, drop)*.55); foam *= 1.-smoothstep(60., 170., dist);
      if (sk > .02) { // moutons sur les cretes et trainees d'ecume couchees par le vent
        float hi = vW.y/(2.15*uSea + .05), lee = dot(s, vec2(.8,.6)); vec2 wq = vec2(dot(cell, vec2(.8,.6)), dot(cell, vec2(-.6,.8))); float pt = vn(wq*vec2(.16,.10) + vec2(-t*.16, 3.)), cap = smoothstep(.52, 1.05, hi + (pt-.5)*1.5 - lee*.6)*sk;
        float br = max(web*mix(.86, 1., smoothstep(5., 22., dist)), lace*mix(.5, .9, smoothstep(5., 22., dist))), far2 = smoothstep(35., 110., dist), wf = mix(step(1. - mix(.34, .60, smoothstep(5., 22., dist))*cap*(.5 + pt), br), step(.55, cap*(.55 + .7*vn(wq*vec2(.9,.35)))), far2)*step(.05, cap); float st = step(.76 - .10*uSea, vn(wq*vec2(.35, 2.3) + vec2(-t*.5, 9.)))*smoothstep(.45,.7,pt)*(1.-far2)*sk*.34;
        foam = max(foam, max(wf*(.92 - .5*far2), st)*(1.-smoothstep(110., 300., dist))); }
      c = mix(c, uLight*vec3(.84,.92,.94), foam*.92);
      outc = mix(c, uFog, smoothstep(uFogR.x, uFogR.y, dist));
    } else {
      // --- vue de dessous : fenetre de Snell, reflexion totale au-dela
      vec3 I = -V, Nd = normalize(vec3(-s.x*2.2, 1., -s.y*2.2)); float ci = clamp(dot(I, Nd), 0., 1.), k = 1. - 1.77*(1. - ci*ci);
      float F = k <= 0. ? 1. : .02 + .98*pow(1. - sqrt(k), 5.); F = mix(F, 1., smoothstep(.12, .0, k));
      vec2 ruv = vR.xy/vR.w + vec2(s.x, s.y)*.20; vec3 R = texture2D(tRefl, clamp(ruv, .002, .998)).rgb; vec3 m = vec3(I.x, -I.y, I.z);
      R = mix(under(R, max(uCamD*.5, col)/max(abs(I.y), .12)*.8, m), veil(m)*1.15, .35);
      vec3 sky = sc*vec3(.80,.97,1.)*1.06 + uSunC*.25*pow(max(dot(normalize(I + vec3(s.x,0.,s.y)*1.6), uSunD), 0.), 48.);
      sky = mix(sky, uFog, smoothstep(.90, .68, ci)*.55); vec3 c = mix(sky, R, F); c += uLight*vec3(.10,.22,.22)*smoothstep(.10,.0,abs(k-.05))*.6;
      float n2 = vn(floor(q*7.)/7.*3.7 + vec2(t*.22, -t*.17)), side = 1.-smoothstep(.08,.3,L0); c = mix(c, uLight*vec3(.8,.95,.95), max(step(.62, side*(.5+.7*n2)), step(col, .06 + .05*n2))*.8);
      outc = under(c, dist, I) + shaftLight(I, dist);
    }
    gl_FragColor = vec4(outc, 1.);
    #include <colorspace_fragment>
  }`;

const COPY = /* glsl */`
  ${COMMON}
  varying vec2 vUv;
  void main(){
    float dz = texture2D(tDepth, vUv).r; vec3 c = texture2D(tScene, vUv).rgb; gl_FragDepth = dz;
    if (uSub > .5) {
      vec3 r = rayAt(vUv), N = cameraPosition + r*uNF.x*1.01; float sy = swell(N.xz, uTime, 0.); if (uSea > 0.) sy += seaK(ground(N.xz))*storm(N.xz, uTime, 0.); float e = sy - N.y;
      if (e > 0.) { float rl = length(r), d = min(linZ(dz)*rl, 200.); vec3 v = r/rl; c = under(c, d, v) + shaftLight(v, d); }
      float men = smoothstep(.006, .0, abs(e)); c = mix(c, uLight*vec3(.25,.55,.60), men*.75);
    }
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;

const NMOTE = 340, MBOX = 13;
const MOTES_V = /* glsl */`
  uniform float uTime, uSub; uniform vec2 uRes; attribute float aR; varying float vA;
  void main(){ vec3 p = position*${MBOX.toFixed(1)} + vec3(sin(uTime*.21 + aR*40.)*.5, uTime*(.03 + .05*aR), cos(uTime*.17 + aR*70.)*.5);
    p = cameraPosition + mod(p - cameraPosition, ${MBOX.toFixed(1)}) - ${(MBOX / 2).toFixed(2)}; vec4 v = viewMatrix*vec4(p, 1.); float d = -v.z;
    vA = (1. - smoothstep(3., 6.3, d))*smoothstep(.3, .9, d)*step(p.y, -.05)*(.35 + .65*aR); gl_Position = projectionMatrix*v; gl_PointSize = d < 1.6 && aR > .6 ? 2. : 1.; }`;

export function buildWater(scene) {
  const rt = (w, h, f) => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: f, magFilter: f, generateMipmaps: false }); return r; };
  const main = rt(2, 2, THREE.NearestFilter), refl = rt(2, 2, THREE.LinearFilter);
  main.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); main.depthTexture.minFilter = main.depthTexture.magFilter = THREE.NearestFilter;
  const v3 = () => ({ value: new THREE.Vector3() }), col = () => ({ value: new THREE.Color() });
  const S = { tScene: { value: main.texture }, tDepth: { value: main.depthTexture }, tRefl: { value: refl.texture }, uField: U.uField, uTime: U.uTime, uReflM: { value: new THREE.Matrix4() },
    uLight: col(), uSunC: col(), uSunD: v3(), uFog: col(), uX: v3(), uY: v3(), uF: v3(), uDeep: { value: new THREE.Color(0.010, 0.215, 0.36) }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uSub: { value: 0 }, uCamD: { value: 0 }, uSea: { value: 0 }, uRain: { value: 0 }, uFogR: { value: new THREE.Vector2(170, 620) },
    uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) } };

  // disque centre sur la camera, serre au pied du joueur, large a l'horizon
  const RINGS = 74, SEG = 72, R = 900, pos = [0, 0, 0], index = [], q = Math.log(R / 0.35 + 1) / RINGS;
  for (let i = 1; i <= RINGS; i++) for (let s = 0; s < SEG; s++) { const r = 0.35 * (Math.exp(i * q) - 1), a = ((s + (i & 1) * 0.5) / SEG) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let s = 0; s < SEG; s++) index.push(0, 1 + ((s + 1) % SEG), 1 + s);
  for (let i = 1; i < RINGS; i++) for (let s = 0; s < SEG; s++) { const n = (s + 1) % SEG, a = 1 + (i - 1) * SEG, b = a + SEG; if (i & 1) index.push(a + s, a + n, b + n, a + s, b + n, b + s); else index.push(a + s, a + n, b + s, a + n, b + n, b + s); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'Eau', uniforms: S, vertexShader: VERT, fragmentShader: SURFACE, side: THREE.DoubleSide })); mesh.frustumCulled = false;

  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const copy = new THREE.Mesh(tri, new THREE.ShaderMaterial({ name: 'EauCopie', uniforms: S, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: COPY, depthFunc: THREE.AlwaysDepth })); copy.frustumCulled = false; copy.renderOrder = -5;

  const mp = new Float32Array(NMOTE * 3), mr = new Float32Array(NMOTE); for (let i = 0; i < NMOTE; i++) { mr[i] = Math.random(); for (let k = 0; k < 3; k++) mp[i * 3 + k] = Math.random(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aR', new THREE.BufferAttribute(mr, 1));
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({ name: 'EauParticules', uniforms: S, vertexShader: MOTES_V, fragmentShader: 'uniform vec3 uLight; varying float vA; void main(){ if (vA < .02) discard; gl_FragColor = vec4(uLight*vec3(.35,.75,.72), vA*.55);\n #include <colorspace_fragment>\n }', transparent: true, depthWrite: false })); motes.frustumCulled = false; motes.renderOrder = 5;
  const sc = new THREE.Scene(); sc.matrixWorldAutoUpdate = false; sc.add(copy, mesh, motes);

  const water = { mesh, scene: sc, target: main, reflection: refl, uniforms: S, underwater: false, disabled: false, visible: true, swellAt, seaDepth, SEA, rain: 0, fog: 0 }; // rain : ronds de pluie, fog : 1 = la mer suit la brume de la scene (0..1)

  // ondes a la surface (pas du joueur, lance, poisson) : x, z, force 0..1
  let rip = 0; water.ripple = (x, z, k = 0.6) => { S.uRip.value[rip++ & 7].set(x, z, U.uTime.value, k); };
  const size = new THREE.Vector2();
  water.resize = (w, h) => { w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h)); if (S.uRes.value.x === w && S.uRes.value.y === h) return; S.uRes.value.set(w, h); main.setSize(w, h); refl.setSize(Math.ceil(w / 1.5), Math.ceil(h / 1.5)); };
  water.dispose = () => { main.dispose(); refl.dispose(); geo.dispose(); tri.dispose(); mg.dispose(); mesh.material.dispose(); copy.material.dispose(); motes.material.dispose(); };

  // ---- question au GPU : la surface a-t-elle ete visible ? Sinon on economise le rendu du reflet.
  let query = null, asked = false, seen = true;
  mesh.onBeforeRender = (r) => { const gl = r.getContext(); query ??= gl.createQuery(); if (asked && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { seen = !!gl.getQueryParameter(query, gl.QUERY_RESULT); asked = false; } mesh.userData.q = !asked; if (!asked) gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query); };
  mesh.onAfterRender = (r) => { if (mesh.userData.q) { const gl = r.getContext(); gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); asked = true; } };

  // ---- camera miroir par rapport a y = 0, avec plan de coupe oblique (Lengyel)
  const mc = new THREE.PerspectiveCamera(), rot = new THREE.Matrix4(), look = new THREE.Vector3(), plane = new THREE.Plane(), n = new THREE.Vector3(), o = new THREE.Vector3(), clip = new THREE.Vector4(), c4 = new THREE.Vector4();
  mc.matrixWorldAutoUpdate = true;
  function mirror(camera, up) {
    const e = camera.matrixWorld.elements; mc.position.set(e[12], -e[13], e[14]); rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot); look.set(e[12] + look.x, -(e[13] + look.y), e[14] + look.z); mc.up.set(0, 1, 0).applyMatrix4(rot); mc.up.y *= -1; mc.lookAt(look); mc.near = camera.near; mc.far = camera.far; mc.updateMatrixWorld(); mc.projectionMatrix.copy(camera.projectionMatrix);
    S.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(n.set(0, up, 0), o.set(0, -0.06 * up, 0)).applyMatrix4(mc.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = mc.projectionMatrix.elements; c4.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(c4)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
  }

  const sd = new THREE.Vector3(), tmp = new THREE.Color(), cc = new THREE.Color();
  water.renderFrame = (renderer, scene, camera, env, dt) => {
    renderer.getDrawingBufferSize(size); water.resize(size.x, size.y);
    camera.updateMatrixWorld(); const m = camera.matrixWorld.elements, cx = m[12], cy = m[13], cz = m[14], ty = 1 / camera.projectionMatrix.elements[5], tx = 1 / camera.projectionMatrix.elements[0];
    // --- lumiere : eclairement horizontal, comme un Lambert blanc de three
    const { sun, hemi } = env; sd.copy(sun.position).sub(sun.target.position).normalize();
    S.uLight.value.copy(sun.color).multiplyScalar(sun.intensity * Math.max(0.12, sd.y) / Math.PI).add(tmp.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI)).multiplyScalar(1 - 0.35 * (env.night || 0));
    S.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); if (env.sunDir) { sd.copy(env.sunDir); if (sd.y < -0.03) sd.negate(); } S.uSunD.value.copy(sd);
    S.uSea.value = SEA.k; S.uRain.value = water.rain; const fk = scene.fog ? water.fog : 0; S.uFogR.value.set(170 + ((scene.fog?.near ?? 0) - 170) * fk, 620 + ((scene.fog?.far ?? 0) - 620) * fk);
    S.uFog.value.copy(scene.fog ? scene.fog.color : hemi.color); S.uNF.value.set(camera.near, camera.far);
    S.uX.value.set(m[0], m[1], m[2]).multiplyScalar(tx); S.uY.value.set(m[4], m[5], m[6]).multiplyScalar(ty); S.uF.value.set(-m[8], -m[9], -m[10]);
    // --- la camera touche-t-elle l'eau ? jamais en grotte ni sous un terrain emerge
    const sy = swellAt(cx, cz), g = heightAt(cx, cz), can = !water.disabled && !(env.cave > 0.05) && g < 0.3 && cy > g - 0.6, reach = camera.near * 1.6;
    water.underwater = can && cy < sy; S.uSub.value = can && cy - reach < sy ? 1 : 0; S.uCamD.value = Math.max(0, sy - g); motes.visible = water.underwater; mesh.visible = water.visible;

    // 1. le monde sans eau
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    // 2. le monde en miroir (sans la couche 1 : herbe, poissons), si l'eau est a l'ecran
    const down = S.uF.value.y - Math.abs(S.uX.value.y) - Math.abs(S.uY.value.y) < 0.02, wants = water.visible && seen && (water.underwater || (down && SEA.k < 0.46)) && !(env.cave > 0.6);
    if (wants) { mirror(camera, water.underwater ? -1 : 1); renderer.getClearColor(cc); const ca = renderer.getClearAlpha(); renderer.setClearColor(S.uFog.value, 1); const a = renderer.shadowMap.autoUpdate, u = scene.matrixWorldAutoUpdate; renderer.shadowMap.autoUpdate = false; scene.matrixWorldAutoUpdate = false; renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, mc); renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = a; scene.matrixWorldAutoUpdate = u; }
    // 3. recopie (couleur + profondeur), surface, particules
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(sc, camera);
  };
  return water;
}
