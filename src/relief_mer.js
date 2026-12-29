// Relief des fonds marins, applique case par case pendant generateWorld (avant sentiers et grottes).
// h : hauteur calculee (negative en mer), d : distance signee a la cote (negative en mer), o : 8 decalages de bruit tires de la graine, isle : indice de l'ile la plus proche. Renvoie la nouvelle hauteur.
// Regles : rien ne bouge a moins de 22 m d'une cote ni sur les hauts-fonds ; world.js garde min(ancien, nouveau) : on creuse donc autour des reliefs ; aucun ne monte au-dessus de TOP (chenaux et surface restent libres).
import { lerp, smooth, noise } from './util.js';
import { HALF } from './size.js';
export const TOP = -7.9, ABYSS = -21; // en dessous d'ABYSS : la fosse
let O = [0, 0, 0, 0, 0, 0, 0, 0]; // decalages du monde courant, gardes pour scapeAt
const rift = (v, w) => (v < w ? smooth(w, w * 0.2, v) : 0), n1 = (x, z) => noise(x * 0.014 + O[5], z * 0.014 + O[2]), n2 = (x, z) => noise(x * 0.017 + O[1] + 31, z * 0.017 + O[6]);
export function seabed(h, x, z, d, o, isle) {
  const q = -d; O = o; if (q < 22 || h > -7.5) return h; const h0 = h, a = smooth(22, 38, q) * smooth(-7.5, -10.5, h); if (a <= 0) return h; let v = 0;
  if (isle === 1 && q < 105) { // coulees figees, cones et fissures
    const w = smooth(105, 85, q), c = Math.abs(noise(x * 0.045 + o[3], z * 0.045 + o[4]) - 0.5); v = (smooth(0.56, 0.76, noise(x * 0.085 + o[6], z * 0.085)) * 4.6 - rift(c, 0.075) * 4.2 + noise(x * 0.4, z * 0.4) * 0.7 - 3.2) * w;
  } else if (isle === 4 && q < 105) { // gradins de glace et blocs
    const w = smooth(105, 85, q), t = h / 2.4, f = Math.floor(t); v = ((f + smooth(0.3, 0.7, t - f)) * 2.4 - h + smooth(0.6, 0.68, noise(x * 0.12 + o[2], z * 0.12)) * 3.4 - 2.8) * w;
  } else if (isle === 3 && q < 90) { // vasiere creusee de chenaux
    const w = smooth(90, 70, q); v = ((Math.max(h, -9.6) - h) * 0.85 - rift(Math.abs(noise(x * 0.034 + o[7], z * 0.034 + o[0]) - 0.5), 0.07) * 3 + (noise(x * 0.16, z * 0.16) - 0.5) * 0.7) * w;
  } else {
    const n = n1(x, z), r = smooth(0.53, 0.63, n), s = smooth(0.46, 0.36, n);
    if (r > 0) v += r * smooth(0.5, 0.7, noise(x * 0.1 + o[4], z * 0.1 + o[1]) * 0.7 + noise(x * 0.27, z * 0.27) * 0.3) * 6.4 - r * 4.2; // buttes et aiguilles
    if (s > 0) v += s * (1 - Math.abs(noise(x * 0.085 + o[3], z * 0.085) - 0.5) * 5) * 1.9 - s * 1.5; // eperons du recif, bosses des laminaires
    if (r < 1 && s < 1) v += Math.sin(x * 0.31 + z * 0.17 + n * 40) * 0.22 * (1 - r) * (1 - s); // rides de sable
  }
  v -= rift(Math.abs(noise(x * 0.021 + o[1], z * 0.021 + o[3]) - 0.5), 0.05) * 4 * smooth(75, 45, q); // canyons qui descendent du plateau
  h += v * a; if (h > TOP) h = h0 > TOP ? Math.min(h, h0) : TOP + Math.min(0, h0 - TOP) * 0.02;
  const ed = HALF - Math.max(Math.abs(x), Math.abs(z)); if (q > 34 && ed > 18) { // fosses : ruban sinueux loin de toute cote
    const t = Math.abs(noise(x * 0.0085 + o[0], z * 0.0085 + o[3]) + (noise(x * 0.034 + o[2], z * 0.034) - 0.5) * 0.09 - 0.5); if (t < 0.12) { const T = smooth(0.12, 0.035, t) * smooth(34, 52, q) * smooth(18, 46, ed) * smooth(-7.8, -9.5, h0); if (T > 0) h = lerp(h, -33.5 + (noise(x * 0.045 + o[5], z * 0.045) - 0.5) * 8 + noise(x * 0.3, z * 0.3) * 0.8, T); } }
  return h < -38 ? -38 : h;
}
/** Paysage sous-marin en un point : 'cote' (pres du bord), 'recif', 'laminaires', 'roches', 'sable', 'fumeurs', 'glace', 'vase' ou 'fosse'. */
export function scapeAt(x, z, h, d, isle) {
  const q = -d; if (h < ABYSS) return 'fosse'; if (q < 9) return 'cote'; if (isle === 1 && q < 95) return 'fumeurs'; if (isle === 4 && q < 95) return 'glace'; if (isle === 3 && q < 80) return 'vase';
  const n = n1(x, z); if (n > 0.57) return 'roches'; if (n < 0.43 && h > -13.5 || q < 24) return n2(x, z) > 0.5 ? 'recif' : 'laminaires'; return 'sable';
}
/** Fissure chaude au large du volcan, 0..1 (meme bruit que le relief). */
export const riftAt = (x, z) => rift(Math.abs(noise(x * 0.045 + O[3], z * 0.045 + O[4]) - 0.5), 0.07);
