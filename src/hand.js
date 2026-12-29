// Main du joueur : scene separee dessinee par-dessus le monde. Camera a l'origine, regard vers -z.
// Chaine epaule -> coude -> poignet (pivots invisibles) resolue par cinematique inverse ; le bras (3 boites) est rigide.
// Une pose = 13 canaux. Les gestes sont des images cles en espace camera, reliees par des courbes de Hermite
// qui partent toujours de la pose ET de la vitesse courantes : tout est interruptible sans coupure.
import * as THREE from 'three';

const D = Math.PI / 180, L1 = 0.55, L2 = 0.62, SH = [0.4, -0.55, 0.12], N = 13;
// canaux : 0-2 poing, 3 allonge, 4 coude ecarte, 5 roulis de l'avant-bras, 6 angle avant-bras/manche, 7 torsion du manche, 8-10 epaule, 11 glissement le long du manche, 12 libre
const R_ = 3, SW = 4, ROLL = 5, COCK = 6, TW = 7, SX = 8, SLIDE = 11;
// le buste part d'abord, puis le bras, puis le poignet : facteur de vitesse a l'impact par canal
const WHIP = [0.95, 0.95, 0.95, 0.95, 0.9, 1.3, 1.45, 1.3, 0.6, 0.6, 0.6, 1, 1];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const FWD = new THREE.Vector3(0, 0, -1), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), QX = new THREE.Vector3(1, 0, 0), QY = new THREE.Vector3(0, 1, 0), QZ = new THREE.Vector3(0, 0, 1);

// Cinematique inverse a deux os : remplit elbow, et q = rotation minimale de -z vers l'avant-bras
function solve(p, elbow, grip, q) {
  const sx = SH[0] + p[SX], sy = SH[1] + p[SX + 1], sz = SH[2] + p[SX + 2], r = clamp(p[R_], 0.2, L1 + L2 - 0.004);
  va.set(p[0] - sx, p[1] - sy, p[2] - sz).normalize(); grip.set(sx, sy, sz).addScaledVector(va, r);
  const ca = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1), sa = Math.sqrt(1 - ca * ca);
  q.setFromUnitVectors(FWD, va); vb.set(Math.sin(p[SW]), -Math.cos(p[SW]), 0).applyQuaternion(q);
  elbow.set(sx, sy, sz).addScaledVector(va, L1 * ca).addScaledVector(vb, L1 * sa);
  va.copy(grip).sub(elbow).normalize(); q.setFromUnitVectors(FWD, va);
}
// Ecrit une pose : g poing, sw coude (deg), u direction du manche (ou roulis en deg), e direction voulue du tranchant, tw torsion, s decalage d'epaule
const E0 = new THREE.Vector3(), G0 = new THREE.Vector3();
function P(g, sw, u, o = {}) {
  const p = new Float64Array(N), s = o.s || [0, 0, 0]; p[0] = g[0]; p[1] = g[1]; p[2] = g[2]; p[SW] = sw * D; p[SX] = s[0]; p[SX + 1] = s[1]; p[SX + 2] = s[2]; p[SLIDE] = o.slide || 0; p[TW] = (o.tw || 0) * D;
  p[R_] = Math.hypot(g[0] - SH[0] - s[0], g[1] - SH[1] - s[1], g[2] - SH[2] - s[2]);
  if (Array.isArray(u)) { solve(p, E0, G0, q0); vc.set(...u).normalize().applyQuaternion(q0.invert()); p[COCK] = Math.acos(clamp(-vc.z, -1, 1)); p[ROLL] = Math.atan2(-vc.x, vc.y);
    // meme manche, poing retourne : (roulis + 180, -angle). On garde l'ecriture la plus proche de o.near
    const n = (o.near ?? -20) * D, near = (a) => a - Math.round((a - n) / (2 * Math.PI)) * 2 * Math.PI, a = near(p[ROLL]), b = near(p[ROLL] + Math.PI); if (Math.abs(b - n) < Math.abs(a - n) - 1e-6) { p[ROLL] = b; p[COCK] *= -1; } else p[ROLL] = a;
    if (o.e) { q1.setFromAxisAngle(QZ, p[ROLL]).multiply(q2.setFromAxisAngle(QX, p[COCK] - Math.PI / 2)); vc.set(...o.e).applyQuaternion(q0).applyQuaternion(q1.invert()); p[TW] = clamp(Math.atan2(-vc.x, -vc.z), -1.05, 1.05); } } else { p[ROLL] = u * D; p[COCK] = (o.cock ?? 90) * D; }
  return p;
}

// ---- prises en main : fraction de la hauteur ou le poing serre, echelle, rotation propre (tranchant vers les phalanges)
const HOLD = {
  axe: { f: 0.17, k: 0.72, ry: 90 }, pick: { f: 0.17, k: 0.72, ry: 90 }, machete: { f: 0.13, k: 0.72, ry: 90 }, spear: { f: 0.35, k: 0.72, ry: 45 }, torch: { f: 0.33, k: 0.8, ry: 0 }, paddle: { f: 0.42, k: 0.8, ry: 0 },
  food: { k: 0.42 }, item: { k: 0.42 }, build: { k: 0.42 }, lantern: { k: 0.42, hang: 1 }, none: { k: 1 },
};
// ---- poses de repos [normal, course]
const REST = {
  none: [P([0.45, -0.37, -0.84], 34, -28), P([0.43, -0.42, -0.76], 42, -14)],
  axe: [P([0.46, -0.37, -0.84], 42, [-0.1, 0.86, -0.42]), P([0.47, -0.5, -0.78], 48, [-0.42, 0.6, -0.68])],
  pick: [P([0.46, -0.38, -0.84], 42, [-0.12, 0.88, -0.38]), P([0.47, -0.51, -0.78], 48, [-0.42, 0.6, -0.68])],
  machete: [P([0.46, -0.38, -0.83], 42, [-0.22, 0.78, -0.56]), P([0.48, -0.47, -0.76], 48, -30, { cock: 10 })],
  spear: [P([0.42, -0.37, -0.8], 66, [-0.14, 0.3, -0.94], { near: -95 }), P([0.44, -0.42, -0.72], 66, [-0.24, 0.52, -0.82], { near: -95 })],
  torch: [P([0.47, -0.41, -0.86], 40, [-0.06, 0.94, -0.3]), P([0.5, -0.5, -0.8], 45, [-0.14, 0.9, -0.42])],
  paddle: [P([0.44, -0.44, -0.82], 45, [-0.72, 0.62, -0.3]), P([0.44, -0.44, -0.82], 45, [-0.72, 0.62, -0.3])],
  lantern: [P([0.34, -0.1, -0.88], 80, -8, { s: [0.16, 0.34, 0.06] }), P([0.36, -0.17, -0.86], 80, -8, { s: [0.16, 0.3, 0.06] })],
  item: [P([0.43, -0.46, -0.86], 24, -78), P([0.44, -0.5, -0.82], 28, -78)],
};
REST.food = REST.build = REST.item;
const isTool = (k) => k === 'axe' || k === 'pick' || k === 'machete' || k === 'spear' || k === 'torch';
const DOWN = { tool: P([0.56, -1.02, -0.66], 35, [0.05, -0.05, -1]), bare: P([0.54, -1.08, -0.62], 30, -60) };
const DOWNOF = (k) => (isTool(k) || k === 'paddle' ? DOWN.tool : DOWN.bare);

// ---- gestes. Cle : [t, pose|'rest', type]. type 0 = tangente douce, 1 = arret, >1 = arrivee rapide (multiple de la vitesse moyenne)
// hit = instant de l'impact, lock = duree avant de pouvoir enchainer, back = pose d'arme (sert au rebond)
const GRAB = (a, b, c, d) => [
  [0.08, P([0.4, -0.36, -0.84], 44, a[0], { cock: a[1], s: [0, 0, -0.04] }), 0], [0.2, P([0.14, -0.4, -1.12], 50, b[0], { cock: b[1], s: [-0.07, -0.08, -0.26] }), 1],
  [0.27, P([0.15, -0.38, -1.07], 48, c[0], { cock: c[1], s: [-0.07, -0.06, -0.24] }), 0], [0.4, P([0.36, -0.46, -0.84], 38, d[0], { cock: d[1], s: [-0.02, 0, -0.08] }), 0], [0.6, 'rest', 1]];
const CLIPS = {
  // hache : diagonale droite -> gauche
  chop: { hit: 0.29, lock: 0.56, keys: [
    [0.2, P([0.51, -0.02, -0.62], 58, [0.36, 0.88, 0.12], { s: [0.05, 0.03, 0.06] }), 1],
    [0.29, P([0.31, -0.23, -0.86], 78, [-0.2, 0.52, -0.82], { s: [-0.05, 0.02, -0.1] }), 2.3],
    [0.39, P([-0.14, -0.54, -0.74], 66, -88, { cock: 10, s: [-0.09, -0.02, -0.08] }), 0], [0.47, P([-0.13, -0.58, -0.7], 62, -90, { cock: 6, s: [-0.08, -0.03, -0.05] }), 0], [0.84, 'rest', 1]] },
  // pioche : de haut en bas
  mine: { hit: 0.32, lock: 0.6, keys: [
    [0.22, P([0.42, 0.06, -0.62], 44, [0.02, 0.9, 0.42], { s: [0.03, 0.05, 0.06], e: [-0.1, 0.35, -0.9] }), 1],
    [0.32, P([0.2, -0.24, -0.93], 52, [-0.12, 0.78, -0.61], { s: [-0.04, 0, -0.1], e: [-0.1, -0.6, -0.8] }), 2.3],
    [0.42, P([0.2, -0.56, -0.8], 44, -14, { cock: -18, s: [-0.06, -0.06, -0.08] }), 0], [0.5, P([0.21, -0.59, -0.78], 44, -14, { cock: -22, s: [-0.05, -0.06, -0.05] }), 0], [0.9, 'rest', 1]] },
  // machette : coup droit puis revers
  slashA: { hit: 0.18, lock: 0.38, keys: [
    [0.11, P([0.54, -0.14, -0.64], 64, [0.36, 0.92, -0.05], { s: [0.05, 0.02, 0.05] }), 1],
    [0.18, P([0.24, -0.32, -0.86], 84, [-0.28, 0.42, -0.86], { s: [-0.04, 0.02, -0.08] }), 2.1],
    [0.27, P([-0.16, -0.42, -0.72], 72, [-0.93, 0.2, -0.3], { s: [-0.08, 0, -0.08] }), 0], [0.35, P([-0.19, -0.42, -0.68], 66, [-0.95, 0.28, -0.1], { s: [-0.08, 0, -0.06] }), 0], [0.68, 'rest', 1]] },
  slashB: { hit: 0.17, lock: 0.4, keys: [
    [0.09, P([-0.16, -0.3, -0.66], 40, [-0.74, 0.66, 0.0], { near: 90, s: [-0.08, 0, -0.04] }), 1],
    [0.17, P([0.28, -0.32, -0.86], -20, [-0.42, 0.34, -0.84], { near: 100, s: [0, 0.02, -0.08] }), 2.1],
    [0.27, P([0.64, -0.3, -0.7], 10, [0.6, 0.5, -0.62], { near: 80, s: [0.05, 0.02, 0] }), 0], [0.35, P([0.65, -0.32, -0.68], 16, [0.62, 0.56, -0.54], { near: 80, s: [0.05, 0.02, 0] }), 0], [0.68, 'rest', 1]] },
  // lance : estoc, l'epaule recule puis part avec le coup
  thrust: { hit: 0.23, lock: 0.52, keys: [
    [0.15, P([0.47, -0.36, -0.54], 70, [-0.22, 0.22, -0.95], { near: -95, s: [0.07, 0, 0.14] }), 1],
    [0.23, P([0.24, -0.37, -1.02], 76, [-0.17, 0.34, -0.92], { s: [-0.09, 0.05, -0.26] }), 2],
    [0.3, P([0.22, -0.35, -1.1], 78, [-0.16, 0.32, -0.93], { s: [-0.1, 0.05, -0.3] }), 1], [0.7, 'rest', 1]] },
  // lancer : la main part d'au-dessus de l'epaule, le coude passe devant, puis le poignet fouette
  throw: { hit: 0.17, lock: 0.75, release: 1, keys: [
    [0.09, P([0.47, 0.17, -0.66], 34, [-0.2, 0.1, -0.97], { near: 0, s: [-0.02, 0.06, -0.1], slide: 0.2 }), 0],
    [0.17, P([0.24, 0.0, -1.06], 40, [-0.12, 0.03, -0.99], { near: 0, s: [-0.1, 0.07, -0.26], slide: 0.2 }), 1.7],
    [0.29, P([-0.02, -0.42, -0.98], 48, 38, { cock: -40, s: [-0.13, 0, -0.26] }), 0], [0.4, P([-0.02, -0.58, -0.84], 44, 34, { cock: -20, s: [-0.12, -0.03, -0.18] }), 0], [0.85, 'rest', 1]] },
  // poing : direct avec rotation, paume vers le bas a l'impact
  punch: { hit: 0.18, lock: 0.42, keys: [
    [0.1, P([0.44, -0.4, -0.58], 46, -18, { s: [0.06, 0, 0.1] }), 1],
    [0.18, P([0.13, -0.18, -1.03], 52, 62, { s: [-0.1, 0.05, -0.24] }), 2],
    [0.225, P([0.1, -0.16, -1.09], 52, 72, { s: [-0.11, 0.05, -0.28] }), 1], [0.55, 'rest', 1]] },
  // ramasser : la main descend, serre, remonte
  grab: { hit: 0.2, lock: 0.38, keys: GRAB([10, 90], [54, 90], [30, 90], [-16, 90]) },
  grabTool: { hit: 0.2, lock: 0.38, keys: GRAB([-40, 34], [-86, 40], [-74, 38], [-30, 34]) },
  grabItem: { hit: 0.2, lock: 0.38, keys: GRAB([-74, 90], [-52, 90], [-64, 90], [-76, 90]) },
  // poser : on avance l'objet, on l'abaisse, on lache
  place: { hit: 0.24, lock: 0.42, release: 1, keys: [
    [0.13, P([0.26, -0.33, -1.02], 40, -70, { s: [-0.05, 0.02, -0.16] }), 0],
    [0.24, P([0.18, -0.46, -1.12], 40, -48, { s: [-0.07, -0.04, -0.26] }), 1],
    [0.31, P([0.19, -0.45, -1.08], 42, -20, { s: [-0.07, -0.04, -0.24] }), 0], [0.52, DOWN.bare, 1], [0.86, 'rest', 1]] },
  // manger : a la bouche, trois bouchees, puis on abaisse
  eat: { hit: 0.36, lock: 1.15, bites: [0.36, 0.62, 0.88], keys: [
    [0.28, P([0.15, -0.4, -0.6], 56, -72), 1], [0.36, P([0.11, -0.33, -0.53], 60, -60), 1], [0.5, P([0.15, -0.4, -0.6], 56, -72), 1], [0.62, P([0.11, -0.33, -0.53], 60, -60), 1], [0.76, P([0.15, -0.4, -0.6], 56, -72), 1], [0.88, P([0.11, -0.31, -0.52], 60, -58), 1],
    [1.18, DOWN.bare, 1], [1.5, 'rest', 1]] },
  drink: { hit: 0.42, lock: 1.2, keys: [
    [0.3, P([0.13, -0.5, -0.66], 56, -70), 0], [0.42, P([0.1, -0.44, -0.6], 62, -52), 1], [0.55, P([0.1, -0.42, -0.58], 64, -46), 1], [0.67, P([0.1, -0.435, -0.59], 64, -46), 1], [0.8, P([0.1, -0.41, -0.58], 66, -42), 1], [0.92, P([0.1, -0.43, -0.59], 64, -44), 1], [1.2, P([0.36, -0.5, -0.74], 36, -74), 0], [1.45, 'rest', 1]] },
  // pagaie : attaque devant, traction, sortie de l'eau, retour
  paddle: { hit: 0.32, lock: 0.6, keys: [
    [0.19, P([0.47, -0.32, -1.0], 46, [-0.5, 0.78, 0.38], { s: [-0.05, 0.04, -0.2] }), 0],
    [0.32, P([0.48, -0.47, -1.02], 44, [-0.32, 0.88, 0.34], { s: [-0.05, 0, -0.22] }), 0],
    [0.6, P([0.56, -0.48, -0.62], 52, [-0.3, 0.86, -0.42], { s: [0.06, 0, 0.08] }), 0],
    [0.73, P([0.57, -0.36, -0.62], 60, [-0.62, 0.6, -0.5], { s: [0.06, 0.02, 0.08] }), 0], [1.1, 'rest', 1]] },
  paddleL: { hit: 0.32, lock: 0.6, keys: [ // meme coup, pale a gauche : la main croise devant
    [0.19, P([0.2, -0.24, -1.0], 40, [0.46, 0.82, 0.34], { s: [-0.12, 0.06, -0.24] }), 0],
    [0.32, P([0.14, -0.36, -1.02], 44, [0.36, 0.88, 0.3], { s: [-0.14, 0.02, -0.26] }), 0],
    [0.6, P([0.18, -0.4, -0.72], 56, [0.4, 0.84, -0.36], { s: [-0.06, 0, -0.02] }), 0],
    [0.73, P([0.26, -0.32, -0.74], 56, [0.2, 0.9, -0.4], { s: [-0.04, 0.02, -0.02] }), 0], [1.1, 'rest', 1]] },
  // jet court d'un objet (bombe) : par-dessus l'epaule, la paume suit
  toss: { hit: 0.24, lock: 0.5, release: 1, keys: [
    [0.14, P([0.46, -0.06, -0.62], 30, -96, { s: [0.05, 0.04, 0.08] }), 1], [0.24, P([0.24, -0.08, -1.04], 44, -40, { s: [-0.08, 0.06, -0.24] }), 1.8],
    [0.35, P([0.08, -0.42, -0.96], 48, 20, { s: [-0.1, 0, -0.24] }), 0], [0.56, DOWN.bare, 1], [0.88, 'rest', 1]] },
};
const LEAD = 0.012; // l'appelant agit a l'image suivante : on annonce l'impact un rien plus tot
const SAME = { slash: ['slashA', 'slashB'] };
// lancer arme : du repos a la pleine charge (parametre 0..1)
const COCKED = P([0.52, 0.13, -0.54], 30, [-0.2, 0.06, -0.97], { near: 0, s: [0.07, 0.05, 0.12], slide: 0.2 }), HALF = P([0.52, -0.1, -0.64], 36, [-0.2, 0.18, -0.96], { near: -40, s: [0.03, 0.02, 0.04], slide: 0.12 });
// brasse : allonge, ecart, rappel sous la poitrine
const SWIM = [[0, P([0.2, -0.25, -1.1], 40, 70, { cock: 26, s: [-0.06, 0.03, -0.2] })], [0.3, P([0.3, -0.24, -1.12], 50, 88, { cock: 26, s: [-0.04, 0.03, -0.22] })], [0.52, P([0.6, -0.36, -0.86], 66, 72, { cock: 30, s: [0, 0, -0.1] })], [0.72, P([0.4, -0.6, -0.62], 52, 12, { cock: 36 })], [0.86, P([0.26, -0.5, -0.78], 30, 24, { cock: 30, s: [-0.03, 0, -0.08] })]];

const SOFT = { flesh: 1, chair: 1, leaf: 1, plant: 1, water: 1, air: 1 }, HARD = { stone: 1, rock: 1, roche: 1, ore: 1, metal: 1, iron: 1 };

class Spring { constructor(k, z) { this.k = k; this.c = 2 * z * Math.sqrt(k); this.x = 0; this.v = 0; } step(to, h) { this.v += (this.k * (to - this.x) - this.c * this.v) * h; this.x += this.v * h; } }

export class Hand {
  constructor({ M, Model }) {
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 10);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.position.set(-1, 3, 2); this.hemi = new THREE.HemisphereLight(0xffffff, 0x889966, 1.5);
    this.glow = new THREE.PointLight(0xff9a45, 0, 4, 1.6); this.rig = new THREE.Group(); this.arm = new THREE.Group(); this.wrist = new THREE.Group(); this.hold = new THREE.Group(); this.flame = new THREE.Object3D();
    this.scene.add(this.sun, this.hemi, this.glow, this.rig, this.flame); this.rig.add(this.arm); this.arm.add(this.wrist); this.wrist.add(this.hold);
    // bras d'origine, inchange
    this.mesh = new Model().box(M.cloth, 0.2, 0.2, 0.5, 0, 0, 0.42).box(M.pale, 0.17, 0.17, 0.32, 0, 0, 0.04).box(M.pale, 0.06, 0.09, 0.13, -0.1, 0.05, 0).group(false); this.arm.add(this.mesh);
    this.flame.visible = false; this.id = undefined; this.kind = 'none'; this.obj = null; this.next = null; this.info = new WeakMap(); this.itemPos = new THREE.Vector3(); this.itemK = 1; this.tipL = new THREE.Vector3();
    this.p = new Float64Array(N); this.v = new Float64Array(N); this.rest = new Float64Array(N); this.start = new Float64Array(N); this.v0 = new Float64Array(N); this.old = new Float64Array(N); this.out = new Float64Array(N); this.tmpA = new Float64Array(N); this.tmpB = new Float64Array(N); this.bounce = new Float64Array(N); this.mid = new Float64Array(N);
    this.clip = null; this.t = 0; this.lock = 0; this.action = null; this.queued = null; this.side = 0; this.slashT = 9; this.run = 0; this.crouch = 0; this.walk = 0; this.stride = 0; this.phase = null; this.swimW = 0; this.swimT = 0; this.ch = 0; this.time = 0; this.bite = 1; this.shake = 0; this.shT = 0; this.air = false; this.vy = 0; this.lastYaw = null; this.lastPitch = 0; this.aw = 0;
    this.sy = new Spring(150, 0.62); this.sp = new Spring(150, 0.62); this.sr = new Spring(110, 0.5); this.tl = new Spring(210, 0.42); this.tp = new Spring(210, 0.42); this.jy = new Spring(130, 0.55); this.pa = new Spring(38, 0.12); this.pb = new Spring(38, 0.12);
    this.elbow = new THREE.Vector3(); this.grip = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.lastGrip = new THREE.Vector3();
    this.react = { hit: 0, lock: 0, keys: [], reaction: true }; this.p.set(REST.none[0]);
  }
  get busy() { return this.lock > 0 || !!this.queued; }

  // ---- objet tenu
  set(id, group = null, kind = 'none') {
    if (!group) { id = null; kind = 'none'; } if (id === 'paddle') kind = 'paddle'; if (kind === 'blade') kind = 'machete'; if (!HOLD[kind]) kind = 'item';
    const cur = this.next || this; if (cur.id === id && cur.kind === kind && (this.next ? cur.obj === group : true)) return;
    if (this.id === undefined) { this.next = { id, obj: group, kind }; this.swap(); this.p.set(DOWNOF(this.kind)); this.v.fill(0); this.begin(this.up()); return; }
    if (this.id === id && this.kind === kind) { this.next = null; if (this.action === 'unequip') this.begin(this.up()); return; }
    this.next = { id, obj: group, kind }; if (this.clip?.release && this.action === 'throw' && this.done && this.t < this.clip.hit + 0.1) { this.empty(); if (!this.next) return; }
    if (this.action === 'unequip' || (this.clip?.release && this.action !== 'unequip') || this.clip?.bites || this.action === 'drink') return; // l'echange attend la fin du geste
    this.stow();
  }
  up() { return { name: 'equip', hit: 0.2, lock: 0, keys: [[0.34, 'rest', 1]] }; }
  stow() { const far = clamp((this.p[1] + 1.02) / 0.6, 0.15, 1); this.begin({ name: 'unequip', hit: 0, lock: 0, keys: [[0.17 * far + 0.02, DOWNOF(this.kind), 1.5]], down: true }); }
  swap() { // objet hors champ : on change le modele
    const n = this.next; this.next = null; if (n) { if (this.obj) this.hold.remove(this.obj); this.id = n.id; this.obj = n.obj; this.kind = n.kind; if (this.obj) { this.hold.add(this.obj); this.fit(); } }
    this.hold.visible = true; this.bite = 1; this.p.set(DOWNOF(this.kind)); this.v.fill(0); this.pa.x = this.pa.v = this.pb.x = this.pb.v = 0;
  }
  fit() { // place l'objet dans la paume
    const h = HOLD[this.kind], o = this.obj; let b = this.info.get(o); if (!b) { o.updateMatrixWorld(true); const par = o.parent; par.remove(o); b = new THREE.Box3().setFromObject(o); par.add(o); this.info.set(o, b); }
    const H = this.hold, len = b.max.y - b.min.y; H.scale.setScalar(h.k); H.quaternion.identity(); H.position.set(0, 0, 0); this.gripY = 0;
    if (h.f != null) { this.gripY = b.min.y + len * h.f; H.rotation.set(0, h.ry * D, 0); this.tipL.set(0, b.max.y * 0.96, 0); if (this.kind === 'axe') this.tipL.set(0.38, 0.4, 0); if (this.kind === 'pick') this.tipL.set(0.5, 0.33, 0); if (this.kind === 'machete') this.tipL.set(0.06, b.max.y - 0.25, 0); if (this.kind === 'paddle') this.tipL.set(0, b.min.y + 0.2, 0); return; }
    if (h.hang) { this.tipL.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2); this.gripY = b.max.y - 0.03; return; }
    // objet pose dans la paume tournee vers le haut, droit dans la pose de repos
    const wd = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), big = Math.max(wd, len), flat = len < 0.62 * wd, tilt = len < 0.3 * wd ? 0.55 : 0; let k = h.k * Math.min(1, 1.1 / big); if (flat && big * k < 0.5) k *= 1.25; H.scale.setScalar(k); // les objets plats remontent au-dessus du pouce et se tournent vers l'oeil
    solve(REST[this.kind][0], E0, G0, q0); q0.multiply(q1.setFromAxisAngle(QZ, REST[this.kind][0][ROLL])).invert(); H.quaternion.copy(q0).multiply(q1.setFromAxisAngle(QX, tilt)).multiply(q1.setFromAxisAngle(QY, 0.45));
    vb.set(0, 1, 0).applyQuaternion(q0); va.copy(this.tipL.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2)).multiplyScalar(-k).applyQuaternion(H.quaternion).addScaledVector(vb, k * (len * Math.cos(tilt) + (b.max.z - b.min.z) * Math.sin(tilt)) * 0.5 + (flat ? 0.035 : 0));
    H.position.set(-0.062, 0, -0.04).add(va); this.itemPos.copy(H.position); this.itemK = k;
  }

  // ---- gestes
  play(action, side = 1) { // side : cote de la pagaie, 1 droite, -1 gauche
    if (action === 'charge') return 0; if (action === 'slash') { this.side = this.slashT < 0.75 ? 1 - this.side : 0; } let c = CLIPS[SAME[action] ? SAME[action][this.side] : action === 'grab' && this.kind !== 'none' ? (HOLD[this.kind].f ? 'grabTool' : 'grabItem') : action === 'paddle' && side < 0 ? 'paddleL' : action]; if (!c) return 0;
    if (action === 'equip') { if (!this.next) { this.p.set(DOWNOF(this.kind)); this.v.fill(0); this.begin(this.up()); } return 0.2; } if (action === 'unequip') { this.stow(); return 0.15; }
    if (this.queued) return this.queued.wait + c.hit; // echange en cours : le geste suit
    if (this.action === action && !this.clip?.reaction && this.t < (this.clip?.hit ?? 0)) { if (action === 'slash') this.side = 1 - this.side; return Math.max(0.001, this.clip.hit - this.t - LEAD); } // deja en route vers l'impact
    if (this.action === 'unequip' && this.clip) { const w = this.clip.keys[0][0] - this.t; this.queued = { action, wait: Math.max(0, w) }; return this.queued.wait + c.hit; }
    if (this.next) { this.stow(); const w = this.clip.keys[0][0]; this.queued = { action, wait: w }; return w + c.hit; }
    if (action === 'throw' && this.ch < 0.55) c = this.lob ??= { ...c, hit: c.hit + 0.13, lock: c.lock + 0.13, keys: [[0.13, HALF, 0], ...c.keys.map((k) => [k[0] + 0.13, k[1], k[2]])] };
    if (action === 'slash') this.slashT = 0; this.begin(c, action); this.lock = c.lock; return c.hit - LEAD;
  }
  begin(c, action = c.name) {
    this.clip = c; this.action = action; this.t = 0; this.start.set(this.p); this.v0.set(this.v); this.done = 0; this.ch = 0;
    // vitesse initiale bornee, pour garder l'elan sans depasser
    const T = c.keys[0][0], s = Math.hypot(this.v0[0], this.v0[1], this.v0[2]) * T, m = s > 0.55 ? 0.55 / s : 1; for (let i = 0; i < N; i++) { this.v0[i] *= m; if (i >= SW && i <= TW) this.v0[i] = clamp(this.v0[i] * T, -2.2, 2.2) / T; }
    if (c.name === 'equip') for (let i = 0; i < N; i++) this.v0[i] = ((this.rest[i] - this.start[i]) / T) * 1.9;
    // roulis : on prend le chemin le plus court
    const k = c.keys[0][1], to = k === 'rest' ? this.rest[ROLL] : k[ROLL]; while (this.start[ROLL] - to > Math.PI) this.start[ROLL] -= 2 * Math.PI; while (this.start[ROLL] - to < -Math.PI) this.start[ROLL] += 2 * Math.PI;
  }
  hit(material = 'wood') {
    const c = this.clip, a = this.action; if (!c || c.reaction || !c.lock || c.release || c.bites || this.t > c.hit + 0.12 || this.t < c.hit - 0.05) { this.jy.v -= 0.25; return; }
    if (a === 'grab' || a === 'place' || a === 'paddle' || a === 'drink' || a === 'toss') return; const hard = HARD[material], soft = SOFT[material]; if (material === 'air') return;
    const top = c.keys[0][1], at = c.keys[1][1], foll = c.keys[2][1], r = this.react, M = this.mid, B = this.bounce, poke = a === 'thrust' || a === 'punch';
    const L = c.lock - this.t, end = Math.max(0.42, L + 0.24);
    if (soft) { for (let i = 0; i < N; i++) { M[i] = at[i] + (foll[i] - at[i]) * (poke ? 0.8 : 0.72); this.v[i] *= 0.5; } r.keys = [[0.1, M, 0], [0.17, M, 1], [end + 0.06, 'rest', 1]]; this.shake = 0.35; }
    else if (hard) { const k = poke ? 0.3 : 0.36; for (let i = 0; i < N; i++) { M[i] = at[i] + (top[i] - at[i]) * k; B[i] = at[i] + (top[i] - at[i]) * k * 0.72; this.v[i] *= -0.22; } r.keys = [[0.075, M, 1], [0.17, B, 0], [end, 'rest', 1]]; this.shake = 1; }
    else { for (let i = 0; i < N; i++) { M[i] = at[i]; B[i] = at[i] + (top[i] - at[i]) * 0.1; this.v[i] = 0; } // le fer accroche puis se degage vers soi
      M[COCK] -= 0.03; B[2] += 0.05; B[R_] = Math.hypot(B[0] - SH[0] - B[SX], B[1] - SH[1] - B[SX + 1], B[2] - SH[2] - B[SX + 2]); B[COCK] += 0.1; r.keys = [[0.03, M, 1], [0.085, M, 1], [0.17, B, 0], [end, 'rest', 1]]; this.shake = 0.7; }
    this.shT = 0; const lock = this.lock; this.begin(r, a); this.lock = lock;
  }

  // ---- evaluation des courbes
  key(i) { return i < 0 ? this.start : this.clip.keys[i][1] === 'rest' ? this.rest : this.clip.keys[i][1]; }
  tangent(i, ch) {
    const K = this.clip.keys; if (i < 0) return this.v0[ch]; const type = K[i][2]; if (type === 1 || i === K.length - 1 && type === 0) return 0;
    const a = this.key(i - 1)[ch], b = this.key(i)[ch], ta = i ? K[i - 1][0] : 0; if (type > 1) return ((b - a) / (K[i][0] - ta)) * type * WHIP[ch];
    return (this.key(i + 1)[ch] - a) / (K[i + 1][0] - ta);
  }
  sample(out) {
    const K = this.clip.keys, t = this.t; let i = 0; while (i < K.length - 1 && t > K[i][0]) i++; const t0 = i ? K[i - 1][0] : 0, T = K[i][0] - t0, s = clamp((t - t0) / T, 0, 1), s2 = s * s, s3 = s2 * s, A = this.key(i - 1), B = this.key(i);
    for (let c = 0; c < N; c++) out[c] = (2 * s3 - 3 * s2 + 1) * A[c] + (s3 - 2 * s2 + s) * T * this.tangent(i - 1, c) + (3 * s2 - 2 * s3) * B[c] + (s3 - s2) * T * this.tangent(i, c);
  }
  swimPose(out, t) { const n = SWIM.length; let i = 0; while (i < n - 1 && t >= SWIM[i + 1][0]) i++; const at = (j) => SWIM[(j + n) % n][0] + (j >= n ? 1 : j < 0 ? -1 : 0), P1 = SWIM[i][1], P2 = SWIM[(i + 1) % n][1], P0 = SWIM[(i + n - 1) % n][1], P3 = SWIM[(i + 2) % n][1], t1 = at(i), t2 = at(i + 1), T = t2 - t1, s = (t - t1) / T, s2 = s * s, s3 = s2 * s, m1 = T / (t2 - at(i - 1)), m2 = T / (at(i + 2) - t1);
    for (let c = 0; c < N; c++) out[c] = (2 * s3 - 3 * s2 + 1) * P1[c] + (s3 - 2 * s2 + s) * m1 * (P2[c] - P0[c]) + (3 * s2 - 2 * s3) * P2[c] + (s3 - s2) * m2 * (P3[c] - P1[c]); }

  update(dt, st) {
    if (!(dt > 0)) { this.apply(st, 0); return; } this.time += dt; const T = this.time, on = st.ground !== false, wet = !!(st.swim || st.dive), sp = st.speed || 0;
    // poids lents
    this.lock = Math.max(0, this.lock - dt); this.slashT += dt; this.run = damp(this.run, st.sprint && on && !wet && sp > 4 ? 1 : 0, 7, dt); this.crouch = damp(this.crouch, st.sneak ? 1 : 0, 9, dt); this.walk = damp(this.walk, on && !wet && this.kind !== 'paddle' ? Math.min(1, sp / 4.2) : 0, 8, dt); this.swimW = damp(this.swimW, wet && sp > 0.5 && this.kind !== 'paddle' ? 1 : 0, 5, dt);
    if (this.phase === null) this.phase = st.phase || 0; let dp = (st.phase || 0) - this.phase; this.phase = st.phase || 0; if (Math.abs(dp) > 2) dp = 0; this.stride += dp * Hand.STEP; if (this.stride > 6283.18530718) this.stride -= 6283.18530718;
    // pose de repos vivante
    const R = this.rest, r = REST[this.kind], r0 = r[0], r1 = r[1], w = this.run, cr = this.crouch; for (let i = 0; i < N; i++) R[i] = r0[i] + (r1[i] - r0[i]) * w;
    if (this.swimW > 0.001) { this.swimT = (this.swimT + dt / (1.75 - 0.35 * Math.min(1, sp / 4))) % 1; const S = this.tmpA, k = this.swimW * (this.kind === 'spear' ? 0.5 : isTool(this.kind) ? 0.8 : 1); this.swimPose(S, this.swimT); for (let i = 0; i < N; i++) R[i] += (S[i] - R[i]) * (i === ROLL || i === COCK ? (this.kind === 'none' ? k : 0) : k); if (isTool(this.kind) && this.kind !== 'spear') { R[ROLL] += (-1.45 - R[ROLL]) * k; R[COCK] += (0.55 - R[COCK]) * k; } } else this.swimT = 0;
    R[0] -= 0.035 * cr; R[1] -= 0.03 * cr; R[2] += 0.05 * cr; if (isTool(this.kind)) R[COCK] -= 0.16 * cr;
    R[R_] = Math.hypot(R[0] - SH[0] - R[SX], R[1] - SH[1] - R[SX + 1], R[2] - SH[2] - R[SX + 2]);
    // lancer arme
    const want = this.clip ? 0 : clamp(st.charge || 0, 0, 1); this.ch = damp(this.ch, want, 16, dt);
    this.old.set(this.p);
    if (this.clip) {
      this.t += dt; const c = this.clip, endT = c.keys[c.keys.length - 1][0]; if (this.queued) this.queued.wait -= dt;
      if (c.release && !this.done && this.t >= c.hit) { this.done = 1; this.hold.visible = false; this.empty(); }
      if (c.bites) while (this.done < c.bites.length && this.t >= c.bites[this.done]) this.done++;
      if (c.keys.length > 2 && !this.hold.visible && this.next && this.p[1] < -0.95) { this.changed(); }
      if (this.t >= endT) {
        if (c.down) { this.swap(); this.old.set(this.p); const q = this.queued; this.queued = null; this.clip = null; if (q) this.play(q.action); else this.begin(this.up()); }
        else { this.clip = null; this.action = null; this.p.set(R); if (this.next || !this.hold.visible) this.stow(); }
      } else { this.sample(this.p); if ((this.action === 'place' || this.action === 'eat' || this.action === 'toss') && this.p[1] < -1.0 && this.t > c.hit) this.changed(); }
    } else this.p.set(R);
    if (this.ch > 0.0005 && !this.clip) { const c = this.ch, a = (1 - c) * (1 - c), b = 2 * c * (1 - c), d = c * c; let ro = R[ROLL]; while (ro - COCKED[ROLL] > Math.PI) ro -= 2 * Math.PI; while (ro - COCKED[ROLL] < -Math.PI) ro += 2 * Math.PI; for (let i = 0; i < N; i++) this.p[i] = a * (i === ROLL ? ro : R[i]) + b * HALF[i] + d * COCKED[i]; }
    for (let i = 0; i < N; i++) this.v[i] = (this.p[i] - this.old[i]) / dt; if (Math.abs(this.v[ROLL]) > 60) this.v[ROLL] = 0;
    // inertie : la main traine quand la vue tourne, l'outil un peu plus
    if (this.lastYaw === null) { this.lastYaw = st.yaw || 0; this.lastPitch = st.pitch || 0; } let dy = (st.yaw || 0) - this.lastYaw, dx = (st.pitch || 0) - this.lastPitch; this.lastYaw = st.yaw || 0; this.lastPitch = st.pitch || 0; dy -= Math.round(dy / 6.283185307) * 6.283185307; if (Math.abs(dy) > 1.2) dy = 0; const wy = clamp(dy / dt, -9, 9), wx = clamp(dx / dt, -7, 7);
    if (this.air && on) this.jy.v -= Math.min(1.5, Math.max(0, -this.vy) * 0.13); this.air = !on; if (!on) this.vy = st.vy || 0; const jt = on || wet ? 0 : clamp(-(st.vy || 0) * 0.011, -0.05, 0.075);
    for (let h = dt; h > 0; h -= 1 / 120) { const s = Math.min(h, 1 / 120); this.sy.step(-wy * 0.022, s); this.sp.step(-wx * 0.021, s); this.sr.step(-wy * 0.016, s); this.tl.step(-wy * 0.026, s); this.tp.step(-wx * 0.024, s); this.jy.step(jt, s); const ax = (this.grip.x - this.lastGrip.x) / dt; this.pa.step(clamp(wy * 0.1 - ax * 0.35 + Math.sin(this.stride) * 0.12 * this.walk, -0.8, 0.8), s); this.pb.step(clamp(-wx * 0.1 + Math.cos(this.stride * 2) * 0.07 * this.walk, -0.7, 0.7), s); }
    this.lastGrip.copy(this.grip); this.shT += dt; this.shake *= Math.exp(-dt * 13); this.aw = damp(this.aw, this.clip && this.lock > 0 ? 1 : 0, 10, dt); this.apply(st, dt);
  }
  empty() { // l'objet a quitte la main et rien ne le remplace
    const n = this.next; if (!n || n.obj || !this.obj) return; this.hold.remove(this.obj); this.obj = null; this.id = n.id; this.kind = n.kind; this.next = null; this.hold.visible = true;
  }
  changed() { if (this.hold.visible && !this.next) return; const y = this.p, keep = this.tmpB; keep.set(y); const v = this.mid; v.set(this.v); if (this.next) this.swap(); this.hold.visible = true; this.bite = 1; this.done = 9; this.p.set(keep); this.v.set(v); }

  // ---- pose -> scene
  apply(st, dt) {
    const p = this.p, T = this.time, w = this.walk * (1 - 0.65 * this.aw), run = this.run, s = this.stride, A = this.arm, still = 1 - 0.7 * this.walk, X = this.rig;
    const br = Math.sin(T * 1.55), br2 = Math.sin(T * 0.83 + 1.3), br3 = Math.sin(T * 2.21 + 0.4), swim = this.swimW ? 0.3 : 1;
    // balancement en huit : un aller-retour lateral pour deux appuis
    const amp = w * (1 + 0.9 * run) * (1 - 0.35 * this.crouch), bx = Math.sin(s) * 0.025 * amp + Math.sin(s * 0.5 + 0.7) * 0.003 * amp, by = -(Math.cos(2 * s + 0.35) * 0.5 + 0.5) * 0.03 * amp - Math.sin(s) * 0.004 * amp, bz = Math.sin(s + 0.5) * 0.03 * amp * run;
    const tr = sm(0.8, 1, this.ch) * 0.005, ph = Math.exp(-this.shT * 16) * this.shake;
    X.position.set(bx + br2 * 0.003 * still + Math.sin(T * 47) * tr, by + br * 0.0055 * still * swim + this.jy.x - 0.012 * this.crouch, bz); // rotation autour du coude au repos
    X.rotation.set(this.sp.x + br * 0.006 * still - Math.cos(2 * s) * 0.012 * amp + this.jy.x * 0.7, this.sy.x + Math.sin(s) * 0.012 * amp + br3 * 0.0025 * still, this.sr.x * 0.5 - Math.sin(s + 0.4) * 0.018 * amp + br2 * 0.005 * still);
    va.set(0.42, -0.62, -0.25); X.position.add(va); va.applyEuler(X.rotation); X.position.sub(va);
    // cadrage : les ecrans etroits rapprochent la main du centre
    X.position.x -= (1 - sm(1.2, 1.7, this.camera.aspect)) * 0.07;
    solve(p, this.elbow, this.grip, this.q); A.position.copy(this.grip); A.quaternion.copy(this.q).multiply(q1.setFromAxisAngle(QZ, p[ROLL] + Math.sin(s) * 0.025 * amp));
    const H = this.hold, k = HOLD[this.kind], W = this.wrist; if (!this.obj) { this.flame.visible = false; this.glow.intensity = 0; return; }
    if (k.f != null) { // manche serre par le poing
      const vib = Math.sin(this.shT * 95) * 0.06 * ph; W.position.set(0, 0, -0.03); W.quaternion.setFromAxisAngle(QX, p[COCK] - Math.PI / 2 + this.tp.x * 0.8 + vib + Math.sin(T * 39 + 1) * tr * 2 + Math.cos(2 * s) * 0.014 * amp).multiply(q1.setFromAxisAngle(QZ, this.tl.x * 0.8 + vib * 0.3)).multiply(q1.setFromAxisAngle(QY, p[TW]));
      H.position.set(0, -(this.gripY + p[SLIDE]) * H.scale.x, 0);
    } else if (k.hang) { // anse dans le poing : pend toujours a la verticale, avec ballant
      W.position.set(0, -0.05, -0.08); q0.copy(A.quaternion); q1.setFromEuler(X.rotation); q0.premultiply(q1).invert(); W.quaternion.copy(q0).multiply(q1.setFromAxisAngle(QX, this.pb.x)).multiply(q1.setFromAxisAngle(QZ, this.pa.x)); H.position.set(0, -this.gripY * H.scale.x, 0);
    } else { W.position.set(0, 0, 0); W.quaternion.setFromAxisAngle(QX, this.tp.x * 0.35); if (this.clip?.bites && dt) { const to = this.done >= 3 ? 0.001 : 1 - this.done * 0.2; this.bite = damp(this.bite, to, 30, dt); if (this.done === 3 && this.bite < 0.05) H.visible = false; } H.scale.setScalar(this.itemK * this.bite); H.position.copy(this.itemPos); if (this.bite < 1) { H.position.x += 0.062; H.position.z += 0.04; H.position.multiplyScalar(this.bite); H.position.x -= 0.062; H.position.z -= 0.04; } }
    const lit = (this.kind === 'torch' || this.kind === 'lantern') && H.visible; this.flame.visible = lit; if (lit) { this.rig.updateMatrixWorld(true); this.flame.position.copy(this.tipL).applyMatrix4(H.matrixWorld); this.glow.position.copy(this.flame.position); this.glow.position.y += 0.1; this.glow.intensity = (this.kind === 'torch' ? 4 : 2.2) * (0.9 + 0.1 * Math.sin(T * 17)); } else this.glow.intensity = 0;
  }
  setLight(sun, sunI, sky, ground, hemiI) { this.sun.color.copy(sun); this.sun.intensity = sunI * 0.95; this.hemi.color.copy(sky); this.hemi.groundColor.copy(ground); this.hemi.intensity = hemiI + (this.flame.visible ? 0.9 : 0); }
  flamePos(out) { return out.copy(this.flame.position); }
  tip(out) { this.rig.updateMatrixWorld(true); return this.obj ? out.copy(this.tipL).applyMatrix4(this.hold.matrixWorld) : out.set(0, 0, -0.12).applyMatrix4(this.arm.matrixWorld); }
}
Hand.STEP = 1.75; // radians de balancement par metre (un appui tous les 1,8 m, comme la camera et les pas)
