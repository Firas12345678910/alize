// Module mer : scaphandre, pression, grandes pieces des fonds, coffres, sources de bulles, lumiere des profondeurs. Creatures dans mer_betes.js.
import * as THREE from 'three';
import { heightAt, shore, nearIsland } from '../world.js';
import { swellAt } from '../water.js';
import { riftAt } from '../relief_mer.js';
import { damp, clamp } from '../util.js';
import { EDGE, HALF } from '../size.js';
import { objets, portraits as P, grand, dessine } from './mer_modeles.js';
import { sites, loc, scapeOf } from './mer_lieux.js';
import { Betes } from './mer_betes.js';
export const models = objets, portraits = P;
export const spots = (W) => sites(W).filter((q) => q.k !== 'bulles').map((q) => [q.x, q.z, q.k === 'temple' ? 8 : q.r * 0.75]);
const PLEIN = 420, GN = 236; // 7 minutes d'air ; grille de teinte du fond (une case tous les 3 m)
const TEINTE = { cote: 0xd8c898, recif: 0xe8bca0, laminaires: 0x6f8040, roches: 0x70809c, sable: 0xe2d2a0, fumeurs: 0x3a3038, glace: 0xc4e4f8, vase: 0x6a5836, fosse: 0x34446e };
const NOMS = { recif: 'Récif corallien', laminaires: 'Forêt de laminaires', roches: 'Champ d’arches', sable: 'Plaine des carcasses', fumeurs: 'Champ de fumeurs', glace: 'Jardin de glace', vase: 'Vasière aux racines', fosse: 'La fosse' };
const BUTIN = [{ copper: 4, pearl: 2, rope: 2 }, { iron: 4, pearl: 2, resin: 2 }, { gold: 2, pearl: 3, silver: 2 }, { orichalque: 4, pearl: 2, gold: 3 }], TRESOR = { trident: 1, perle_noire: 1, orichalque: 4, gold: 4, ruby: 1, sapphire: 1 };

export class Mer {
  constructor(C) {
    this.C = C; Object.assign(this, { mis: false, air: PLEIN, lest: true, eau: false, ouvert: {}, dits: {}, home: 'main', ok: null, lent: 0, tenu: 0, phare: true, tz: 0, sc: null, sombre: 0, tb: 0, tv: 0, td: 0, tl: 0, coffres: [], spots: [], fum: [], bul: [], sol: [], solP: [] });
    this.root = new THREE.Group(); C.scene.add(this.root); this.betes = new Betes(C, this);
    const l = (this.lampe = new THREE.SpotLight(0xffe6bc, 0, 40, 0.7, 0.6, 0.65)); C.scene.add(l, l.target);
    // teinte du fond : un texel tous les 3 m, alpha = fissure chaude
    this.px = new Uint8Array(GN * GN * 4); const t = (this.tex = new THREE.DataTexture(this.px, GN, GN)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.un = { uFondT: { value: t }, uLampe: { value: 0 } };
    const tm = C.env.terrain.children[0].material, base = tm.onBeforeCompile, un = this.un; tm.onBeforeCompile = (s) => { base(s); Object.assign(s.uniforms, un);
      s.fragmentShader = 'uniform sampler2D uFondT; uniform float uLampe;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vWp.y < -5.) { vec2 fq = vWp.xz; vec4 ft = texture2D(uFondT, (fq + ${(HALF + 1.5).toFixed(1)}) / ${(GN * 3).toFixed(1)}); ft.rgb *= ft.rgb; float fk = smoothstep(-5.5, -8., vWp.y), fp = h21(floor(fq*8.)), fb = vn(fq*.35), fs = smoothstep(.72, .5, normalize(vWn).y);
          vec3 fc = ft.rgb * (.55 + .32*step(.45, fp) + .55*fb); fc = mix(fc, (ft.rgb*.35 + vec3(.035,.045,.06)) * (.55 + .7*floor((fb*.5 + fp*.5)*4.)/3.), fs*.85); diffuseColor.rgb = mix(diffuseColor.rgb, fc, fk*.9);
          float fr = smoothstep(.55, .9, ft.a + (fb - .5)*.4 + (fp - .5)*.14); if (fr > 0.) { float v1 = 1. - smoothstep(.0, .13, abs(vn(fq*.85 + 7.) - .5)), v2 = 1. - smoothstep(.0, .09, abs(vn(fq*2.1) - .5)), ve = clamp(max(v1, v2*.8) + smoothstep(.93, 1.05, ft.a + (fp - .5)*.2)*.5, 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02,.012,.014), fr); totalEmissiveRadiance += mix(vec3(.22,.012,.0), mix(vec3(1.7,.16,.0), vec3(2.6,.85,.05), step(.7, ve)), floor(ve*4.+fp*.6)/4.) * fr * fk * (.8 + .2*sin(uTime*1.4 + fq.x*.4)); } }`)
        .replace('outgoingLight = waterFloor(outgoingLight, vWp, uTime)', 'outgoingLight = mix(waterFloor(outgoingLight, vWp, uTime), outgoingLight * .9, uLampe * (1. - smoothstep(9., 30., distance(cameraPosition, vWp))) * smoothstep(-4., -9., vWp.y)) + totalEmissiveRadiance * smoothstep(-4., -8., vWp.y) * .5'); }; tm.needsUpdate = true;
    // hublot : anneau de cuivre dessine en gros pixels, sous l'interface
    const c = document.createElement('canvas'), W = (c.width = 192), H = (c.height = 108), g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = Math.abs((x + 0.5) / W - 0.5) * 2, v = Math.abs((y + 0.5) / H - 0.5) * 2, d = Math.pow(u ** 3.4 + v ** 3.4, 1 / 3.4), a = Math.atan2((y - H / 2) * 1.7, x - W / 2), i = (y * W + x) * 4, n = ((x * 7 + y * 13) % 5) * 3; let q = null; if (d > 1.02) q = [18, 14, 18, 255]; else if (d > 0.93) { const li = 0.62 + 0.38 * (y < H / 2 ? 1 : 0.35), riv = Math.abs(((a / (Math.PI / 12)) % 1 + 1) % 1 - 0.5) < 0.09 && d > 0.955 && d < 0.995; q = riv ? [255 * li, 214 * li, 150 * li, 255] : [(196 + n) * li, (112 + n) * li, (58 + n) * li, 255]; } else if (d > 0.905) q = [52, 28, 24, 255]; else if (d > 0.8) q = [6, 18, 30, Math.round((d - 0.8) * 1100)]; if (!q && Math.abs(x - W * 0.2 + (y - H * 0.24) * 1.1) < 2.2 && y > H * 0.14 && y < H * 0.34) q = [220, 245, 255, 26]; if (q) im.data.set(q, i); }
    g.putImageData(im, 0, 0); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;opacity:0;transition:opacity .35s'; this.hub = c; C.ui.root?.querySelector('.hud')?.prepend(c);
    // bulles et fumee noire : deux nuages de points animes par le temps
    const pts = (sm) => { const m = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uTime: C.U.uTime, uH: { value: 360 } }, transparent: true, depthWrite: false, vertexShader: `attribute vec3 aR; uniform float uTime, uH; varying float vA; varying float vR; void main(){ float t = fract(uTime * ${sm ? '.11' : '(.16 + aR.y*.1)'} + aR.x); vec3 q = position + ${sm ? 'vec3(sin(t*5.+aR.y*6.)*.5*t + t*t*1.6, t*6.5, cos(t*4.+aR.y*9.)*.5*t)' : 'vec3(sin(t*9.+aR.y*30.)*.22*(.4+t), t*(5. + aR.z*4.), cos(t*8.+aR.z*30.)*.22*(.4+t))'}; vec4 p = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(${sm ? '(.5 + t*2.)' : '(.05 + aR.z*.1)*(1. + t)'} * projectionMatrix[1][1] * uH * .5 / -p.z, 1., 90.); vA = smoothstep(0., .08, t) * (1. - t) * smoothstep(60., 30., -p.z); vR = aR.y; }`, fragmentShader: sm ? 'varying float vA; varying float vR; void main(){ vec2 q = floor(gl_PointCoord*9.)/9. - .44; if (length(q)*2. + sin(q.x*9. + vR*20.)*.14 > .92) discard; gl_FragColor = vec4(vec3(.022,.018,.024)*(1.4 - q.y), vA*.75);\n#include <colorspace_fragment>\n}' : 'varying float vA; varying float vR; void main(){ vec2 q = floor(gl_PointCoord*6.)/6. - .417; float d = length(q)*2.; if (d > 1. || (d < .55 && q.x + q.y > -.3)) discard; gl_FragColor = vec4(.62,.92,1., vA);\n#include <colorspace_fragment>\n}' })); m.layers.set(1); m.frustumCulled = false; m.renderOrder = 3; m.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) m.material.uniforms.uH.value = t.height; }; C.scene.add(m); return m; }; this.pB = pts(false); this.pF = pts(true);
    for (const id of ['pearl', 'corail_rouge', 'orichalque', 'perle_noire', 'scaphandre', 'reservoir', 'phare_abyssal', 'amulette_perle', 'trident']) { const s = C.drops.shape(id); s.rho0 = Math.max(s.rho0, 3); } // coule au lieu de flotter
  }
  dit(k, m, plus) { const D = this.dits, n = performance.now(); if (D[k] && (!plus || n - D[k] < 6000)) return; D[k] = n; this.C.ui.msg(m, 5200); }

  // ================================================================ monde
  place() {
    const { W, env, builds } = this.C, L = (this.L = sites(W)); this.root.clear(); this.spots.length = this.coffres.length = this.fum.length = this.bul.length = this.sol.length = this.solP.length = 0;
    const far = env.terrain.children.at(-1).geometry, a = far.attributes.position; if (a.count < 64) { let ch = false; for (let i = 0; i < a.count; i++) if (a.getY(i) < -14.1 && a.getY(i) > -39) { a.setY(i, -40); ch = true; } if (ch) { a.needsUpdate = true; far.computeBoundingSphere(); } } // le plan lointain ne bouche plus la fosse
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = Math.min(HALF, i * 3 - HALF), z = Math.min(HALF, j * 3 - HALF), h = heightAt(x, z), o = (j * GN + i) * 4; if (h > -4) { this.px[o + 3] = 0; const c = TEINTE.cote; this.px[o] = c >> 16; this.px[o + 1] = (c >> 8) & 255; this.px[o + 2] = c & 255; continue; } const s = scapeOf(x, z, h), c = TEINTE[s]; this.px[o] = c >> 16; this.px[o + 1] = (c >> 8) & 255; this.px[o + 2] = c & 255; this.px[o + 3] = s === 'fumeurs' ? riftAt(x, z) * 255 : 0; } this.tex.needsUpdate = true;
    const B = [], F = []; let n = 0;
    for (const q of L) {
      if (q.k === 'bulles') { this.bul.push(q); for (let i = 0; i < 26; i++) B.push(q.x, q.y + 0.1, q.z, i / 26, Math.random(), Math.random()); continue; }
      const g = dessine(q.g.m); g.position.set(q.x, q.y, q.z); g.rotation.y = q.rot; g.updateMatrixWorld(true); g.visible = false; g.traverse((o) => (o.matrixAutoUpdate = false)); this.root.add(g); this.spots.push({ q, g });
      for (const [x, z, r, y0, y1] of q.g.sol) { const o = loc(q, x, y0, z); this.sol.push({ x: o.x, y: o.y, z: o.z, r, h: y1 - y0 }); }
      if (q.g.socle) { const [R, h, r2, h2] = q.g.socle; for (const [r, y] of [[R * 0.68, h], [r2 * 0.7, h2]]) builds.static.push({ x0: q.x - r, x1: q.x + r, y0: q.y - 1, y1: q.y + y, z0: q.z - r, z1: q.z + r, solid: true, p: { type: 'stone_foundation', fixed: true } }); }
      if (q.g.tops) for (const [x, y, z] of q.g.tops) { const o = loc(q, x, y, z); this.fum.push(o); for (let i = 0; i < 12; i++) F.push(o.x, o.y, o.z, i / 12, Math.random(), Math.random()); }
      if (q.coffre) { const id = n++, t = q.k === 'temple', c = q.coffre, m = dessine(grand('coffre').m); m.position.set(c.x, c.y, c.z); m.rotation.y = q.rot; m.visible = false; if (t) m.scale.setScalar(1.25); this.root.add(m); const o = { id: t ? 'temple' : 'e' + id, t, i: id, x: c.x, y: c.y - 0.1, z: c.z, r: 0.7, h: 1, m, use: () => this.ouvre(o) }; this.coffres.push(o); this.marque(o); }
    }
    for (const [m, A] of [[this.pB, B], [this.pF, F]]) { const k = A.length / 6, p = new Float32Array(k * 3), r = new Float32Array(k * 3); for (let i = 0; i < k; i++) for (let c = 0; c < 3; c++) { p[i * 3 + c] = A[i * 6 + c]; r[i * 3 + c] = A[i * 6 + 3 + c]; } m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.geometry.setAttribute('aR', new THREE.BufferAttribute(r, 3)); }
    this.betes.place(W); this.tv = 0; this.ok = null;
  }
  marque(o) { const v = this.ouvert[o.id]; o.n = v ? 'Coffre vide' : o.t ? 'Trésor de la fosse' : 'Coffre d’épave'; o.useName = v ? 'refermer' : 'ouvrir'; o.m.rotation.x = v ? -0.12 : 0; }
  ouvre(o) { const { G, inc, burst, ui } = this.C; if (this.ouvert[o.id]) { G.snd.play('no'); return; } this.ouvert[o.id] = 1; this.marque(o); G.snd.play('door'); burst(o.x, o.y + 0.8, o.z, 0xffd86a, 26, 2, 0.08); const B = o.t ? TRESOR : BUTIN[o.i % BUTIN.length]; for (const id in B) G.give(id, B[id]);
    if (o.t) { inc('did', 'tresor_fosse'); ui.banner('Trésor de la fosse', 'Le trident des abysses est à toi'); G.snd.play('quest'); } else if (!G.stats.did.carte_fosse) { inc('did', 'carte_fosse'); ui.msg('Une carte des profondeurs ! Le trésor de la fosse est marqué sur ta carte', 7000); } }

  // ================================================================ etat
  reset() { Object.assign(this, { mis: false, air: PLEIN, lest: true, eau: false, ouvert: {}, dits: {}, home: 'main', ok: null, lent: 0, tenu: 0, phare: true, td: 0 }); for (const e of this.betes.list) if (e.mort) e.mort = 0.01; this.betes.calme(); for (const o of this.coffres) this.marque(o); }
  save() { return { mis: this.mis, air: Math.round(this.air), lest: this.lest, home: this.home, ouvert: this.ouvert, dits: Object.keys(this.dits), betes: this.betes.save() }; }
  load(s) { this.reset(); if (!s) return; Object.assign(this, { mis: !!s.mis, air: s.air ?? PLEIN, lest: s.lest !== false, home: s.home || 'main', ouvert: s.ouvert || {} }); for (const k of s.dits || []) this.dits[k] = 1; for (const o of this.coffres) this.marque(o); this.betes.load(s.betes); }
  respawn() { this.mis = false; this.lest = true; this.air = Math.max(this.air, this.plein() / 2); this.home = nearIsland(this.C.G.player.x, this.C.G.player.z); this.ok = null; this.betes.calme(); }
  plein() { return PLEIN * (this.C.G.has('reservoir') ? 2 : 1); }
  mods() { return this.mis && !this.eau ? { speed: 0.62, jump: 0.72 } : null; }
  targets() { const p = this.C.G.player, L = this.betes.tg; this.cib ??= []; this.cib.length = 0; for (const e of L) this.cib.push(e); for (const o of this.coffres) if (Math.abs(o.x - p.x) < 6 && Math.abs(o.z - p.z) < 6) this.cib.push(o); return this.cib; }
  marks() { const D = this.C.G.stats.did, T = this.L?.find((q) => q.k === 'temple'); return T && D.carte_fosse && !D.tresor_fosse ? [[T.x, T.z, 'x', 'Trésor de la fosse']] : []; }
  gauges() { const v = this.air / this.plein(); return this.mis ? [{ id: 'scaph', n: 'Air du scaphandre', v: clamp(v), c: '#6fe0ff', low: v < 0.25 }] : []; }
  prompt(it) { return it?.id === 'scaphandre' || this.C.G.inv[this.C.G.sel]?.id === 'scaphandre' ? `Clic droit : <b>${this.mis ? 'ôter' : 'enfiler'} le scaphandre</b>` : ''; }
  use(it, s) { if (s?.id !== 'scaphandre') return false; const { G, ui } = this.C, p = G.player; if (this.mis && this.eau && p.y < -4) { ui.msg('Impossible sous l’eau : remonte d’abord'); G.snd.play('no'); return true; } this.mis = !this.mis; this.lest = true; G.snd.play('craft'); ui.msg(this.mis ? 'Scaphandre enfilé. Entre dans l’eau : tu marcheras au fond' : 'Scaphandre ôté', 4200); return true; }
  // ile interdite a pied : jamais abordee, et ce n'est pas celle d'ou l'on vient en pirogue
  barre(x, z) { const c = nearIsland(x, z); return c !== this.home && !this.C.G.stats.did['isle_' + c]; }

  // ================================================================ marche au fond
  move(dt, p, inp) {
    const { G, ui, water, burst } = this.C, gy = heightAt(p.x, p.z), depth = -gy; if (!this.mis || p.inCave || depth < 1.15 || p.y > -0.7 || p.y < gy - 0.8) { if (this.eau) { this.eau = false; p.steep = 0; p.vy = 0; this.lest = true; } return false; }
    if (!this.eau) { this.eau = true; this.tenu = 0; if (p.vy < -2) G.snd.play('splash'); p.vy = Math.max(p.vy, -2.4); this.dit('eau', 'Tu marches au fond. Maintiens Espace pour lâcher tes lests et remonter', 0); }
    const prise = !!this.betes.prise, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), l = Math.hypot(inp.f, inp.s) || 1, f = inp.f / l, s = inp.s / l; this.lent = Math.max(0, this.lent - dt);
    const sp = (this.lest ? (p.ground ? (inp.run ? 3.7 : 2.7) : 2.3) : 2) * (this.lent > 0 ? 0.4 : 1) * (prise ? 0.12 : 1), k = p.ground ? 5 : 2; let tx = (-sn * f + cs * s) * sp, tz = (-cs * f - sn * s) * sp;
    // --- courant de fond : l'ile jamais abordee reste hors d'atteinte
    if (tx || tz) { const q = Math.hypot(tx, tz), ux = tx / q, uz = tz / q; if (this.barre(p.x + ux * 5, p.z + uz * 5)) { tx = -ux * 0.9; tz = -uz * 0.9; this.dit('courant', 'Un courant de fond te repousse. Va d’abord voir cette île en pirogue', 1); if ((this.tl -= dt) < 0) { this.tl = 0.25; burst(p.x + ux * 3, p.y + 1, p.z + uz * 3, 0xbfeaff, 4, 1.2, 0.05); } } }
    p.vx = damp(p.vx, tx, k, dt); p.vz = damp(p.vz, tz, k, dt); p.steep = 1.7; const ox = p.x, oz = p.z, g0 = p.ground; this.C.move(p, p.vx * dt, p.vz * dt, 0.35, 1.8);
    if (this.barre(p.x, p.z) && !this.barre(ox, oz)) { p.x = ox; p.z = oz; p.vx = p.vz = 0; }
    // --- lests : Espace maintenu pour monter, C pour redescendre, Espace bref pour un petit saut
    if (inp.jump) { this.tenu += dt; if (p.ground && g0 && this.tenu < 0.1 && !prise) { p.vy = 3.1; p.ground = false; G.snd.play('swim', { vol: 0.3 }); } if (this.tenu > 0.55 && this.lest && !prise) { this.lest = false; G.snd.play('pop'); burst(p.x, p.y + 0.3, p.z, 0x8a8f9a, 10, 1.2, 0.1); this.dit('lest', 'Lests lâchés, tu remontes. C : reprendre du poids', 1); } } else this.tenu = 0;
    if (inp.low && !this.lest) { this.lest = true; G.snd.play('thud', { vol: 0.4 }); }
    const surf = -1.18 + swellAt(p.x, p.z, this.C.U.uTime.value); if (this.lest) p.vy = Math.max(p.vy - (p.vy > 0 ? 4.6 : 3.2) * dt, -2.6); else p.vy = damp(p.vy, p.y < surf - 0.5 ? 2.5 : (surf - p.y) * 5, 2.5, dt);
    if (p.vy > 0 && this.C.ceiling(p, 0.3, 1.9)) p.vy = 0; p.y += p.vy * dt; const g = this.C.groundAt(p.x, p.z, p.y, 0.3); p.ground = false; if (p.y <= g || (g0 && p.vy <= 0 && p.y - g < 0.45)) { if (!g0 && p.vy < -1.4) { G.snd.play('thud', { vol: 0.35 }); burst(p.x, g + 0.1, p.z, 0xd8cca0, 10, 0.9, 0.12); p.shake = Math.max(p.shake || 0, 0.12); } p.y = p.y < g - 0.4 ? g - 0.4 : damp(p.y, g, 16, dt); if (p.y < g && !g0) p.y = g; p.vy = 0; p.ground = true; } if (p.y > -1.1) p.y = -1.1;
    const R = Math.max(Math.abs(p.x), Math.abs(p.z)); if (R > EDGE) { p.x = clamp(p.x, -EDGE, EDGE); p.z = clamp(p.z, -EDGE, EDGE); ui.msg('Au-delà, le courant est trop fort'); }
    const mv = Math.hypot(p.x - ox, p.z - oz); this.pas = (this.pas || 0) + (p.ground ? mv : 0); if (this.pas > 1.5) { this.pas = 0; G.snd.play('step_sand', { vol: 0.45 }); G.snd.play('thud', { vol: 0.12 }); burst(p.x, p.y + 0.05, p.z, 0xc8bc98, 3, 0.5, 0.09); }
    p.swim = false; p.sneak = false; p.slip = 0; p.on = null; p.eh = damp(p.eh, 1.66, 10, dt); const dv = p.y + p.eh < -0.05; if (dv !== p.dive) { G.snd.play(dv ? 'dive' : 'splash', { vol: 0.6 }); water.ripple(p.x, p.z, 1.2); p.dive = dv; } return true;
  }

  // ================================================================ a chaque image
  update(dt, p) {
    const { G, ui, burst } = this.C, cap = this.plein(); if (this.mis && !G.has('scaphandre')) { this.mis = false; ui.msg('Tu n’as plus ton scaphandre'); } this.air = Math.min(this.air, cap);
    if (p.y < -0.7) for (const o of this.solP) if (p.y < o.y + o.h && p.y + 1.8 > o.y) { const x = p.x - o.x, z = p.z - o.z, d = Math.hypot(x, z), m = o.r + 0.35; if (d < m && d > 1e-4) { p.x = o.x + (x / d) * m; p.z = o.z + (z / d) * m; } }
    // --- d'ou vient le joueur : une ile n'est acquise qu'en pirogue ou a pied sec
    if (G.ride || shore(p.x, p.z) > 0 || G.god) { this.home = nearIsland(p.x, p.z); this.ok = null; } else if (this.barre(p.x, p.z)) { if (this.ok && Math.hypot(this.ok.x - p.x, this.ok.z - p.z) < 4) { p.x = this.ok.x; p.z = this.ok.z; p.vx = p.vz = 0; this.dit('courant', 'Un courant de fond te repousse. Va d’abord voir cette île en pirogue', 1); } else { this.home = nearIsland(p.x, p.z); this.ok = null; } } else (this.ok ??= { x: 0, z: 0 }).x = p.x, this.ok.z = p.z;
    const tete = p.y + p.eh, sous = tete < -0.05 && !p.inCave && heightAt(p.x, p.z) < -0.5, prof = -tete;
    if (this.mis) { const X = this.C.ext?.mod?.air ?? 1; let src = null; for (const b of this.bul) if (Math.abs(b.x - p.x) < 2.4 && Math.abs(b.z - p.z) < 2.4 && p.y - b.y < 9 && p.y > b.y - 2) src = b;
      if (!sous) this.air = Math.min(cap, this.air + (cap / 7) * dt); else if (src) { if (this.air < cap - 1) { this.air = Math.min(cap, this.air + (cap / 9) * dt); this.dit('source', 'Ces bulles remplissent ton scaphandre. Reste dans la colonne'); if ((this.tb -= dt * 3) < 0) G.snd.play('bubble', { vol: 0.5 }); } } else if (!G.god) this.air = Math.max(0, this.air - dt * (G.has('amulet_sapphire') ? 0.6 : 1) * X);
      if (sous) { p.air = this.air > 0 ? 100 : Math.max(0, p.air - dt * 3.2); const v = this.air / cap; if (this.air <= 0) { ui.msg('Plus d’air ! Espace maintenu : remonte vite'); if (p.air <= 0) { this.td -= dt; if (this.td < 0) { this.td = 0.5; G.hurt(5, 0, 0, 'scaphandre'); if (G.dead) return; } } } else if (v < 0.1) this.dit('air2', 'Presque plus d’air : lâche tes lests ou cherche des bulles', 1); else if (v < 0.25) this.dit('air1', 'Ton air baisse. Des sources de bulles jaillissent du fond'); else if (v > 0.6) { delete this.dits.air1; delete this.dits.air2; }
        if ((this.tb -= dt) < 0) { this.tb = 3.4; G.snd.play('bubble', { vol: 0.4 }); for (let i = 0; i < 3; i++) burst(p.x + Math.cos(p.yaw) * 0.45, tete + 0.25, p.z - Math.sin(p.yaw) * 0.45, 0xdff8ff, 3, 0.5, 0.05); } }
      if (this.C.keys.KeyL && !this.kl) { this.phare = !this.phare; G.snd.play('ui'); } this.kl = !!this.C.keys.KeyL; }
    if (p.y < -6.5) for (const e of this.C.life.list) if (e.t === 'shark') { if (e.ag) this.C.life.calm(e); e.st = 'idle'; e.cd = Math.max(e.cd, 1.5); } // les requins chassent en surface, pas au fond
    // --- pression
    if (sous && !this.mis && !G.has('perle_noire') && !G.god && !G.ride) { if (prof > 10.5) ui.msg(prof > 12.6 ? 'La pression t’écrase ! Remonte' : 'La pression monte : plus bas, il te faut un scaphandre'); if (prof > 12.6) { this.tp = (this.tp || 0) + dt; if (this.tp > 1.2) { this.tp = 0.5; G.hurt(3 + Math.min(9, (prof - 12.6) * 1.4), 0, 0, 'pression'); if (G.dead) return; } } else this.tp = 0; }
    // --- eau brulante au-dessus des fumeurs
    if (sous) for (const o of this.fum) if (Math.abs(o.x - p.x) < 0.9 && Math.abs(o.z - p.z) < 0.9 && p.y + 1.7 > o.y && p.y < o.y + 2.6) { this.tf = (this.tf || 0) - dt; if (this.tf <= 0) { this.tf = 0.7; G.hurt(6, 0, 0, 'fumeur'); this.dit('fumeur', 'L’eau bout au-dessus des fumeurs'); if (G.dead) return; } }
    // --- paysage courant
    if ((this.tz -= dt) < 0) { this.tz = 0.6; if (this.eau && prof > 4) { const h = heightAt(p.x, p.z), s = scapeOf(p.x, p.z, h); if (s !== this.sc && NOMS[s] && !G.stats.did['fond_' + s]) { G.stats.did['fond_' + s] = 1; ui.banner(NOMS[s], s === 'fosse' ? 'Ici, il fait nuit en plein jour' : 'Un nouveau paysage sous la mer'); G.snd.play('discover'); if (s !== 'fosse') this.C.inc('did', 'fonds'); } this.sc = s; if (s === 'fosse' && p.y < -21 && !G.stats.did.fosse) this.C.inc('did', 'fosse'); if (prof > 9) this.dit('lampe', 'L : allumer ou éteindre la lampe du casque'); } }
    this.betes.update(dt, p);
  }
  env(dt, f) {
    const { env, camera, water, G } = this.C, y = -camera.position.y, sous = water.underwater && y > 0; if ((this.tv -= dt) < 0) { this.tv = 0.3; this.solP.length = 0; for (const o of this.sol) if (Math.abs(o.x - f.x) < 9 && Math.abs(o.z - f.z) < 9) this.solP.push(o); for (const o of this.spots) o.g.visible = Math.hypot(o.q.x - f.x, o.q.z - f.z) < 50 + o.q.r; for (const o of this.coffres) o.m.visible = Math.hypot(o.x - f.x, o.z - f.z) < 40; let b = 0, s = 0; for (const q of this.bul) if (Math.hypot(q.x - f.x, q.z - f.z) < 60) b = 1; for (const q of this.fum) if (Math.hypot(q.x - f.x, q.z - f.z) < 60) s = 1; this.pB.visible = !!b; this.pF.visible = !!s; }
    // --- la lumiere du jour s'eteint en descendant
    const k = sous ? 0.17 + 0.83 * Math.exp(-Math.max(0, y - 10) / 7) : 1; env.sun.intensity *= sous ? Math.max(0.03, (k - 0.17) / 0.83) : 1; env.hemi.intensity *= k; water.uniforms.uDeep.value.setRGB(0.01 + 0.02 * (1 - k), 0.215 - 0.05 * (1 - k), 0.36 + 0.24 * (1 - k)); this.sombre = 1 - k;
    // --- lampe du casque
    const p = G.player, on = this.mis && this.eau && this.phare && sous && !G.dead && G.mode !== 'title', w = on ? clamp((y - 3) / 6 + env.night) : 0, L = this.lampe, fort = w && G.has('phare_abyssal'); L.intensity = w * (fort ? 95 : 24 + 38 * this.sombre); L.distance = fort ? 62 : 40; this.un.uLampe.value = w; if (w) { const c = Math.cos(p.pitch), dx = -Math.sin(p.yaw) * c, dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * c; L.position.set(camera.position.x + Math.cos(p.yaw) * 0.22, camera.position.y + 0.3, camera.position.z - Math.sin(p.yaw) * 0.22); L.target.position.set(camera.position.x + dx * 9, camera.position.y + dy * 9, camera.position.z + dz * 9); L.target.updateMatrixWorld(); }
    const h = this.mis && sous && G.mode !== 'title' ? 1 : 0; if (h !== this.vh) { this.vh = h; this.hub.style.opacity = h; }
  }
}
