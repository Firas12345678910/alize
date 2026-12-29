// Personnage des autres joueurs : naufrage en chapeau de paille, anime a partir de ses deplacements.
import * as THREE from 'three';
import { M } from '../models.js';
import { caveMat } from '../models_flora.js';
import { damp } from '../util.js';
export const TEINTES = ['#ff6b52', '#3ec7f0', '#a8ee4b', '#ffd34d', '#c98bff', '#ff9ae0', '#f3f0e6', '#4fd6a8'];
const geos = {}, geo = (w, h, d) => (geos[[w, h, d]] ??= new THREE.BoxGeometry(w, h, d)), mats = {};
const mat = (c) => (mats[c] ??= caveMat(new THREE.MeshLambertMaterial({ color: c, map: M.pale.map })));
const bloc = (p, c, w, h, d, x, y, z) => { const m = new THREE.Mesh(geo(w, h, d), typeof c === 'string' ? mat(c) : c); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.layers.set(1); p.add(m); return m; };
const pivot = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function etiquette(nom, teinte) { const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = "44px 'Jersey 10', sans-serif"; c.width = Math.ceil(g.measureText(nom).width) + 28; c.height = 56; g.font = "44px 'Jersey 10', sans-serif"; g.fillStyle = '#071f2acc'; g.fillRect(0, 0, c.width, 56); g.fillStyle = teinte; g.fillRect(0, 50, c.width, 6); g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(nom, 14, 26); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, fog: false, transparent: true })); s.scale.set((0.34 * c.width) / 56, 0.34, 1); s.renderOrder = 950; s.layers.set(1); return s; }

export class Avatar {
  constructor(scene, nom, teinte, objet) {
    this.scene = scene; this.objet = objet; this.c = TEINTES[teinte] || TEINTES[0]; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; const B = (this.corps = pivot(this.root, 0, 0.86, 0)), peau = '#e0a878', short = '#4a6078', paille = '#e6c878';
    this.torse = pivot(B, 0, 0, 0); bloc(this.torse, this.c, 0.46, 0.56, 0.26, 0, 0.3, 0); bloc(this.torse, short, 0.47, 0.16, 0.27, 0, -0.02, 0); this.tete = pivot(this.torse, 0, 0.6, 0); bloc(this.tete, peau, 0.34, 0.34, 0.34, 0, 0.18, 0); bloc(this.tete, '#5a3a24', 0.37, 0.13, 0.37, 0, 0.31, 0.01); for (const x of [-0.08, 0.08]) bloc(this.tete, '#1c1a20', 0.05, 0.07, 0.02, x, 0.19, -0.175); this.chapeau = pivot(this.tete, 0, 0.38, 0); bloc(this.chapeau, paille, 0.62, 0.05, 0.62, 0, 0, 0); bloc(this.chapeau, paille, 0.36, 0.17, 0.36, 0, 0.1, 0); bloc(this.chapeau, this.c, 0.375, 0.06, 0.375, 0, 0.05, 0);
    this.casque = pivot(this.tete, 0, 0.2, 0); bloc(this.casque, '#c98d4f', 0.52, 0.5, 0.52, 0, 0, 0); bloc(this.casque, '#9adbe8', 0.3, 0.24, 0.04, 0, 0, -0.26); this.casque.visible = false;
    const bras = (x) => { const e = pivot(this.torse, x, 0.52, 0), a = pivot(e, 0, -0.3, 0); bloc(e, this.c, 0.16, 0.3, 0.18, 0, -0.13, 0); bloc(a, peau, 0.14, 0.3, 0.15, 0, -0.13, 0); return [e, a]; }, jambe = (x) => { const e = pivot(B, x, -0.06, 0), a = pivot(e, 0, -0.38, 0); bloc(e, short, 0.2, 0.4, 0.22, 0, -0.19, 0); bloc(a, peau, 0.17, 0.42, 0.18, 0, -0.2, 0); return [e, a]; };
    this.bd = bras(0.31); this.bg = bras(-0.31); this.jd = jambe(0.12); this.jg = jambe(-0.12); this.main = pivot(this.bd[1], 0, -0.3, -0.04); this.tag = etiquette(nom, this.c); scene.add(this.root, this.tag); this.ph = this.v = this.act = this.nage = this.assis = this.bas = this.lit = 0; this.tenu = null; this.kind = 'punch';
  }
  tenir(id) { if (this.tenu === id) return; this.tenu = id; this.main.clear(); if (!id) return; let m; try { m = this.objet(id); } catch { return; } m.scale.multiplyScalar(0.62); m.traverse((q) => q.layers.set(1)); m.rotation.x = -Math.PI / 2; this.main.add(m); }
  agir(k) { this.act = 1; this.kind = k; }
  /** s : etat du joueur (x, y, z, yaw, pitch, drapeaux) ; cam : camera locale */
  maj(dt, s, cam) {
    const d = Math.hypot(cam.x - s.x, cam.y - s.y, cam.z - s.z), vis = !s.dead && d < 230; this.root.visible = vis; this.tag.visible = !s.dead && d < 75; if (this.tag.visible) { const k = Math.max(1, d / 11); this.tag.scale.y = 0.34 * k; this.tag.scale.x = (this.tag.scale.y * this.tag.material.map.image.width) / 56; this.tag.position.set(s.x, s.y + (this.lit > 0.5 ? 1 : 2.12) - 0.4 * this.bas + 0.17 * (k - 1), s.z); } if (!vis) return;
    const D = (k, v, r = 9) => (this[k] = damp(this[k], v, r, dt)), sp = Math.hypot(s.vx, s.vz), mr = Math.min(1, sp / 4), T = performance.now() / 1000; D('v', s.swim || s.ride ? 0 : mr); D('nage', s.swim ? 1 : 0, 6); D('assis', s.ride ? 1 : 0); D('bas', s.sneak ? 1 : 0); D('lit', s.dort ? 1 : 0, 5); this.act = Math.max(0, this.act - dt * 3); this.ph += dt * (s.swim ? 4.5 : 2.5 + sp * 1.55); this.casque.visible = !!s.suit; this.chapeau.visible = !s.suit;
    const S = Math.sin(this.ph), a = this.v, n = this.nage, u = this.assis, b = this.bas; this.root.position.set(s.x, s.y + this.lit * 0.25 - u * 0.42 + n * 0.45, s.z); this.root.rotation.set(-n * (s.dive ? 1.35 + s.pitch * 0.6 : 0.75 + 0.45 * mr) - this.lit * 1.5, s.yaw, 0); this.corps.position.y = 0.86 - b * 0.2 + Math.abs(S) * 0.04 * a; this.torse.rotation.x = -0.05 - a * 0.1 - b * 0.4; this.tete.rotation.x = Math.max(-0.8, Math.min(0.9, s.pitch)) * (1 - n * 0.6) + b * 0.35 + n * 0.55;
    const j = ([h, g], f) => { h.rotation.x = f * 0.75 * a + u * 1.45 + b * 0.75 + n * f * 0.4; g.rotation.x = -Math.max(0, -f) * 0.9 * a - u * 1.2 - b * 1.3 - n * 0.25; }; j(this.jg, S); j(this.jd, -S);
    const k = Math.sin(this.act * Math.PI), cr = n * (Math.sin(this.ph * 0.8) * 1.1 + 1.7); this.bg[0].rotation.set(-S * 0.6 * a + cr, 0, -0.08 - n * 0.3); this.bg[1].rotation.x = 0.2 + a * 0.4; const tient = this.tenu ? 0.45 : 0; this.bd[0].rotation.set(S * 0.6 * a * (1 - tient) + tient + cr * (this.tenu ? 0.5 : 1) + (this.kind === 'thrust' || this.kind === 'throw' ? k * 1.1 : k * 1.7) + (s.ride && sp > 0.5 ? 0.5 + Math.sin(T * 5) * 0.4 : 0), 0, 0.08 + n * 0.3); this.bd[1].rotation.x = 0.35 + tient * 0.6 - k * 0.3; if (!a && !n) this.torse.rotation.z = Math.sin(T * 1.6) * 0.012;
  }
  finir() { this.scene.remove(this.root, this.tag); this.tag.material.map.dispose(); this.tag.material.dispose(); }
}
