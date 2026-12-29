// Trace des grottes : choix des archetypes par ile et construction de chaque reseau (galeries, salles, boucles).
import { clamp, lerp, noise } from './util.js';
import { DOOR, outBox, planD, primWall, OUT, ledgeY } from './caves.js';

export const KINDS = { // nom affiche au joueur, preference de site
  mine: { names: ['Mine abandonnée', 'Mine du Vieux Filon'] }, laby: { names: ['Labyrinthe des Murmures', 'Dédale aux Signes'], site: 'low' }, cath: { names: ['Cathédrale engloutie', 'Nef des Géants'] },
  gouffre: { names: ['Gouffre de la Spirale', 'Gouffre aux Échos'], site: 'high' }, tube: { names: ['Tunnel de lave', 'Veine du Volcan'] }, glace: { names: ['Palais de glace', 'Crevasse bleue'] },
  geode: { names: ['Géode secrète', 'Cœur de cristal'] }, lac: { names: ['Lac souterrain', 'Eaux dormantes'], site: 'low' }, crypte: { names: ['Crypte oubliée', 'Tombeau scellé'] },
  champ: { names: ['Nid de champignons', 'Jardin des Spores'], site: 'low' }, trav: { names: ['Passage du Vent', 'Faille aux Racines'], site: 'high' },
};
const POOL = { main: ['mine', 'cath', 'lac', 'trav', 'laby', 'gouffre', 'champ'], volcano: ['tube', 'gouffre', 'geode', 'mine', 'trav'], desert: ['crypte', 'laby', 'trav', 'geode', 'mine'], swamp: ['champ', 'lac', 'crypte', 'cath', 'laby'], frost1: ['glace', 'lac', 'geode'], frost2: ['gouffre', 'geode'], frost: ['glace', 'gouffre', 'lac', 'geode'] }; // Ile Blanche : frost_1 est la grotte basse du flanc, frost_2 la haute
const WEIGHT = { tube: 0.75, glace: 0.75, mine: 0.9 }; // < 1 : passe plus volontiers

/** Liste des grottes du monde : [id, indice d'ile, theme (= ile), cfg]. cfg = { kind, name, site?, s (taille), fallback? }. */
export function cavePlan(r) {
  const used = {}, out = [], names = {}, first = {}; const ids = ['main', 'volcano', 'desert', 'swamp', 'frost'], order = ids.map((_, i) => i); for (let i = 4; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const n of [1, 2]) for (const b of order) {
    const isl = ids[b]; let best = null, bs = 1e9; for (const k of POOL[isl + n] || POOL[isl]) { if (first[isl] === k || (k === 'trav' && used.trav)) continue; const s = (used[k] || 0) * 2 + r() * (WEIGHT[k] || 1); if (s < bs) { bs = s; best = k; } }
    first[isl] = best; used[best] = (used[best] || 0) + 1; const K = KINDS[best], q = names[best] === undefined ? Math.floor(r() * 2) : 1 - names[best]; names[best] = q;
    const cfg = { kind: best, name: K.names[q], site: K.site, s: 0.92 + r() * 0.2 }; cfg.fallback = { ...cfg, s: 0.78, site: undefined, fallback: undefined }; cfg.fallback.fallback = { ...cfg, s: 0.6, site: undefined }; out.push([`${isl}_${n}`, b, isl, cfg]);
  }
  return out.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
}

const MIN = -35, ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const wide = (o) => o.R * (o.lob ? 1 + o.lob[0] * 0.8 : 1);
class Net {
  constructor(site, env, r, others) { Object.assign(this, { env, r, others, prims: [], rooms: [], nodes: [], doors: [], links: [], amp: 0.4, base: {} }); this.e = this.door(site); }
  door(s) {
    const D = { x: s.x, y: s.y, z: s.z, dx: s.dx, dz: s.dz }, a = Math.atan2(s.dz, s.dx); this.doors.push(D);
    this.prims.push({ ax: s.x + s.dx * DOOR.s0, az: s.z + s.dz * DOOR.s0, ay: s.y, bx: s.x + s.dx * DOOR.s1, bz: s.z + s.dz * DOOR.s1, by: s.y, L: DOOR.s1 - DOOR.s0, r: DOOR.r, rm: DOOR.r, c: DOOR.c, k: 1, H: 3.05, f0: 0, f1: 0, d0: DOOR.s0, amp: 0.5, door: D });
    const n = { x: s.x + s.dx * DOOR.s1, z: s.z + s.dz * DOOR.s1, y: s.y, d: DOOR.s1, a, R: 0, chain: [this.prims.at(-1)] }; this.nodes.push(n); return n;
  }
  save() { return [this.prims.length, this.rooms.length, this.nodes.length]; }
  back(s) { this.prims.length = s[0]; this.rooms.length = s[1]; this.nodes.length = s[2]; }
  pts(p) { // points de controle : [x, z, sol, rayon]
    const o = []; if (p.prof === 'rect' && !p.L) { const n = 2; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const u = (i / n) * p.hu, v = (j / n) * p.hv; o.push([p.ax + u * p.ca - v * p.sa, p.az + u * p.sa + v * p.ca, p.ay, 0]); } return o; }
    const n = Math.max(1, Math.ceil(p.L / 1.6)); for (let i = 0; i <= (p.L ? n : 0); i++) { const t = p.L ? i / n : 0, x = lerp(p.ax, p.bx, t), z = lerp(p.az, p.bz, t); primWall(p, x, 0, z); o.push([x, z, OUT.f, p.r * (p.lob ? 1 + p.lob[0] * 0.8 : 1)]); } return o;
  }
  allow(d) { return d < 13 ? 6 : d < 24 ? 2.8 : 1.1; }
  fits(p, skip) {
    const { env } = this, P = this.pts(p), edge = Math.max(0.7, p.c / p.H);
    for (const [x, z, f, R] of P) {
      const n = R > 4 ? 8 : 4; for (let k = 0; k <= n; k++) { const a = (k / n) * 6.2832, o = k === n ? 0 : R + 1, X = x + Math.cos(a) * o, Z = z + Math.sin(a) * o; if (env.D(X, Z) < 5) return false; const h = env.H(X, Z), H = o > 4 ? p.H * edge : p.H, over = f + H + 2 - h; if (over > this.allow(p.d0) || (h < 0.45 && over > -0.5 && p.d0 > 24)) return false; } if (env.tight && p.d0 > 12) for (let k = 0; k < 8; k++) { const a = k * 0.7854 + 0.3, o = R + 3.6; if (f + p.H - 3.2 > env.H(x + Math.cos(a) * o, z + Math.sin(a) * o)) return false; } // flanc raide : le talus ne doit pas combler la falaise voisine
      for (const e of this.doors) if (e !== p.door) { const s = (x - e.x) * e.dx + (z - e.z) * e.dz, l = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx); if (s < 3 + R && s > -13 - R && l < 6 + R && !(skip && skip.has(this.prims.find((q) => q.door === e)))) return false; }
      for (const q of this.prims) { if (q === p || skip?.has(q)) continue; primWall(q, x, 0, z); if (f > OUT.f + q.H + 1.8 || f + p.H < OUT.f - 1.8) continue; if (planD(q, x, z) - R < 1.35) return false; }
      for (const o of this.others) for (const q of o.prims) if (!outBox(q, x, z, R + 11.5) && planD(q, x, z) - R < 11) { if (!env.tight) return false; primWall(q, x, 0, z); if (f < OUT.f + q.H + 4 && f + p.H > OUT.f - 4) return false; } // dans la montagne, deux grottes peuvent s'etager
    }
    return true;
  }
  seg(a, b, o, f0 = 0, f1 = 0) {
    const O = { r: 1.75, c: 1.3, ...this.base, ...o }, r = O.r, H = O.H ?? O.c + r; const p = { ax: a.x, az: a.z, ay: a.y, bx: b.x, bz: b.z, by: b.y, L: Math.hypot(b.x - a.x, b.z - a.z), r, rm: r, c: O.c, H, k: r / Math.max(0.5, H - O.c), f0, f1, d0: a.d, amp: O.amp ?? this.amp }; if (O.prof) { p.prof = O.prof; p.tp = O.tp ?? 0.7; p.rise = O.rise ?? 0; } return p;
  }
  /** Galerie sinueuse depuis un noeud. o : L [min,max], a (cap impose), turn, wig, dy (pente voulue), dig (couverture a atteindre), toR (rayon de la salle au bout), then(noeud) -> bool. */
  gal(from, o) {
    const { r } = this, tries = o.tries ?? 14;
    for (let k = 0; k < tries; k++) {
      const s = this.save(), toR = o.toR || 0, f0 = o.f0 ?? Math.max(1.2, (from.Rm ?? from.R ?? 0) + 0.2), f1 = o.f1 ?? Math.max(1.1, toR + 0.2), Lm = o.L[0] + r() * (o.L[1] - o.L[0]), n = Math.max(1, Math.round(Lm / (o.wig === 0 ? 8 : 4.5))), st = Lm / n, wig = o.wig ?? 0.25, kap = (r() - 0.5) * 2 * wig;
      let a = (o.a ?? from.a) + (r() - 0.5) * 2 * ((o.turn ?? 0.4) + k * 0.05), cur = from, ok = true; const chain = [];
      for (let i = 0; i < n && ok; i++) {
        const l = st + (i ? 0 : f0) + (i === n - 1 ? f1 : 0), cov = this.env.H(cur.x, cur.z) - cur.y, sl = clamp((o.dig && cov < o.dig ? -(o.max ?? 0.46) : o.dy ?? -0.1) * (0.85 + r() * 0.3), -(o.max ?? 0.48), 0.42);
        const b = { x: cur.x + Math.cos(a) * l, z: cur.z + Math.sin(a) * l, y: Math.max(MIN, cur.y + sl * st), d: cur.d + l, a, R: 0 }, p = this.seg(cur, b, o, i ? 0 : f0, i === n - 1 ? f1 : 0), skip = new Set(chain.slice(-2)); if (i === 0) for (const q of this.prims) if (q.node === from || (q.ax === from.x && q.az === from.z) || (q.bx === from.x && q.bz === from.z)) skip.add(q); if (i === 0) for (const q of from.chain || []) skip.add(q); if (i === 1 && from.R) for (const q of this.prims) if (q.room && q.ax === from.x && q.az === from.z) skip.add(q); if (o.skip) for (const q of o.skip) skip.add(q);
        if (!this.fits(p, skip)) { ok = false; break; } this.prims.push(p); chain.push(p); cur = b; a += kap + (r() - 0.5) * wig * 0.6;
      }
      if (ok) { cur.chain = chain; cur.from = from; if (o.dig && o.must && this.env.H(cur.x, cur.z) - cur.y < o.dig - 3) ok = false; } if (ok) { this.nodes.push(cur); if (!o.then || o.then(cur)) { this.links.push([from, cur]); return cur; } } this.back(s);
    }
    return null;
  }
  /** Salle centree sur un noeud. o : R, H, c, kind, lob, fn, prof, hu, hv, a, sol, amp, L (nef : longueur dans l'axe a). */
  room(n, o) {
    const R = o.R ?? Math.hypot(o.hu, o.hv), c = o.c ?? 1.2, H = o.H, a = o.a ?? n.a, bx = n.x + (o.L ? Math.cos(a) * o.L : 0), bz = n.z + (o.L ? Math.sin(a) * o.L : 0);
    const p = { ax: n.x, az: n.z, ay: n.y, bx, bz, by: n.y, L: o.L || 0, r: R, rm: R * (o.lob ? 1 + o.lob[0] : 1), c, H, k: R / (H - c), f0: 0, f1: 0, d0: n.d, amp: o.amp ?? this.amp * 1.4, room: o.kind || 'salle', node: n, hu: o.hu, hv: o.hv, ca: Math.cos(a), sa: Math.sin(a) };
    for (const k of ['lob', 'fn', 'prof', 'rise', 'kb', 'sol', 'tp']) if (o[k] !== undefined) p[k] = o[k]; if (p.prof) p.rise ??= 0;
    const skip = new Set((n.chain || []).slice(-2)); if (o.skip) for (const q of o.skip) skip.add(q); if (!this.fits(p, skip)) return null;
    this.prims.push(p); n.R = o.prof === 'rect' ? Math.min(o.hu, o.hv) : R; n.Rm = o.prof === 'rect' ? o.hu : wide(o); n.prim = p; if (!o.silent) { const m = { x: (n.x + bx) / 2, y: n.y, z: (n.z + bz) / 2, r: n.R, kind: p.room, d: n.d, prim: p }; this.rooms.push(m); n.room = m; } return p;
  }
  /** Galerie puis salle, en une fois. */
  hall(from, o, q) { return this.gal(from, { ...o, toR: q.R ? wide(q) : q.hu, then: (n) => { n.a = o.keep ? n.a : n.a; return !!this.room(n, q) && (!o.then || o.then(n)); } }); }
  /** Relie deux noeuds existants (boucle) par une courbe. */
  link(a, b, o = {}) {
    const { r } = this, dx = b.x - a.x, dz = b.z - a.z, D = Math.hypot(dx, dz), ra = (a.Rm ?? a.R) || 1.1, rb = (b.Rm ?? b.R) || 1.1; if (D < ra + rb + 1.5) return false;
    for (const bow of o.bows || [0, 1.5, -1.5, 3, -3]) {
      const s = this.save(), B = bow * (0.85 + r() * 0.3), n = Math.max(1, Math.round(Math.hypot(D, B * 1.5) / 5)), P = []; for (let i = 0; i <= n; i++) { const t = i / n, w = 4 * t * (1 - t) * B; P.push({ x: a.x + dx * t - (dz / D) * w, z: a.z + dz * t + (dx / D) * w }); }
      let Ls = 0, len = P.slice(1).map((q, i) => { const l = Math.hypot(q.x - P[i].x, q.z - P[i].z); Ls += l; return l; }), run = Ls - ra - rb, ok = Math.abs(b.y - a.y) / run <= (o.max ?? 0.5), u = 0, prev = { ...a }; const own = [];
      for (let i = 0; i < n && ok; i++) {
        u += len[i]; const y = i === n - 1 ? b.y : a.y + (b.y - a.y) * clamp((u - ra) / run), q = { x: P[i + 1].x, z: P[i + 1].z, y, d: prev.d + len[i] }, p = this.seg(prev, q, o, i ? 0 : Math.min(ra, len[0] * 0.8), i === n - 1 ? Math.min(rb, len[i] * 0.8) : 0), skip = new Set(own.slice(-2));
        for (const w of this.prims) { const at = (e) => w.node === e || (w.ax === e.x && w.az === e.z) || (w.bx === e.x && w.bz === e.z); if ((w.room && (at(a) || at(b))) || (i < 1 + (a.R > 5) && at(a)) || (i > n - 2 - (b.R > 5) && at(b))) skip.add(w); } if (o.skip) for (const w of o.skip) skip.add(w);
        if (!this.fits(p, skip)) { ok = false; break; } this.prims.push(p); own.push(p); prev = q;
      }
      if (ok) { this.links.push([a, b]); return own; } this.back(s);
    }
    return false;
  }
  cols(p, list) { p.sol = [...(p.sol || []), ...list]; }
  /** Place libre pour un pilier : hors des galeries. */
  free(x, z, y, m) { return this.prims.every((q) => { if (q.room || !q.L) return true; primWall(q, x, y, z); return Math.abs(OUT.f - y) > 5 || OUT.l > q.r * 0.6 + m; }); }
}
const near = (r, a, b) => a + r() * (b - a);
const lob = (r, a) => [a * (0.7 + r() * 0.6), 2 + Math.floor(r() * 3), r() * 6.28];
const pillars = (g, p, r, n, d, R0, R1) => { const L = []; let a0 = r() * 6.28; for (let i = 0; i < n * 5 && L.length < n; i++) { const a = a0 + i * 2.4, q = p.r * (d + (r() - 0.5) * 0.24), x = p.ax + Math.cos(a) * q, z = p.az + Math.sin(a) * q, R = near(r, R0, R1); if (g.free(x, z, p.ay, R + 0.9) && L.every((k) => Math.hypot(k.x - x, k.z - z) > k.r + R + 2)) L.push({ t: 'col', x, z, r: R, H: p.H, fl: near(r, 1.2, 1.9) }); } g.cols(p, L); };

// ================================================================ un trace par archetype : renvoie le noeud de la salle finale, ou null
const LAY = {
  mine(g, r, s) { // galeries droites a angles vifs, chantiers aveugles, grande taille etayee, niveau inferieur
    g.amp = 0.16; g.base = { c: 1.35, r: 1.75 }; const sd = r() < 0.5 ? 1 : -1, W = { wig: 0, turn: 0.08 }, sharp = near(r, 1.1, 1.5);
    const A = g.gal(g.e, { ...W, turn: 0.3, L: [7 * s, 13 * s], dig: 7 }); if (!A) return null; const B = g.hall(A, { ...W, a: A.a + sd * sharp * (r() < 0.75 ? 1 : 0.2), L: [6, 12 * s], dig: 9 }, { R: near(r, 3.2, 4), H: 4.2, c: 1.6, kind: 'salle' }); if (!B) return null;
    const big = { R: near(r, 6.2, 8) * Math.min(1, s), H: near(r, 7.5, 10) * Math.min(1, s), c: 3.6, lob: lob(r, 0.14), kind: 'taille' }, end = { R: near(r, 4.6, 6), H: 5.6, c: 1.8, lob: lob(r, 0.1), kind: 'deep' }, first = r() < 0.5;
    const C = g.hall(B, { ...W, a: B.a - sd * near(r, 0.2, 1.4), L: [7 * s, 14 * s], dy: -0.3, dig: big.H + 3 }, big); if (!C) return null; const D = g.hall(C, { ...W, a: C.a + (first ? sd : -sd) * near(r, 0.5, 1.3), L: [9 * s, 16 * s], dy: -0.38 }, end); if (!D) return null;
    let k = 0; for (const f of [B, C, A, D, C]) { if (k >= 2 + Math.floor(s * 2)) break; const t = g.hall({ ...f, chain: f.chain }, { ...W, a: f.a + (r() < 0.5 ? 1 : -1) * near(r, 1.1, 1.7), L: [4, 10 * s], dy: near(r, -0.25, 0.15), r: 1.6, tries: 8 }, { R: near(r, 2.3, 3), H: 3.4, kind: 'chantier' }); if (t) { k++; if (r() < 0.75) for (const q of g.nodes) if (q.R && q !== t && q !== f && Math.hypot(q.x - t.x, q.z - t.z) < 22 && Math.abs(q.y - t.y) < 6 && g.link(t, q, { r: 1.55, bows: [0] })) break; } }
    if (!k) return null; g.path = [A, B, C, D]; return D;
  },
  laby(g, r, s) { // quadrillage tordu de boyaux bas, plein de boucles et de culs-de-sac
    g.amp = 0.26; g.base = { r: 1.42, c: 1.25, H: 2.75 }; const S = g.gal(g.e, { L: [13, 21], dig: 6.5, wig: 0.35, r: 1.6, must: 1 }); if (!S) return null;
    const sp = near(r, 7.2, 8.4), m = Math.round(3.6 * s + r()), w = s > 0.8 ? 2 : 1, ca = Math.cos(S.a), sa = Math.sin(S.a), skew = (r() - 0.5) * 0.5, C = new Map(), key = (i, j) => i * 10 + j;
    const pr = (q) => { const p = { ax: q.x, az: q.z, ay: q.y, bx: q.x, bz: q.z, by: q.y, L: 0, r: 2, rm: 2, H: 3, c: 1, k: 1, f0: 0, f1: 0, d0: 30 }; return g.fits(p, new Set(S.chain.slice(-1))); };
    for (let i = 0; i < m; i++) for (let j = -w; j <= w; j++) { const u = (i + 1) * sp + (r() - 0.5) * 2.2, v = j * sp + skew * i * sp * 0.4 + (r() - 0.5) * 2.2, q = { x: S.x + ca * u - sa * v, z: S.z + sa * u + ca * v, y: S.y - 0.6 - noise(i * 0.7 + S.x, j * 0.7 + S.z) * 3, d: 0, a: S.a, R: 0, i, j, deg: 0 }; if (pr(q)) C.set(key(i, j), q); }
    const st = C.get(key(0, 0)); if (!st || C.size < 7) return null; const cn = (a, b) => { const o = g.link(a, b, { bows: [near(r, -1.3, 1.3), 0] }); if (o) { a.deg++; b.deg++; } return o; }; if (!cn(S, st)) return null; st.d = S.d + sp; st.on = 1;
    const DI = [[1, 0], [-1, 0], [0, 1], [0, -1]], stack = [st]; while (stack.length) { const a = stack.at(-1), o = DI.map(([x, y]) => C.get(key(a.i + x, a.j + y))).filter((b) => b && !b.on && Math.abs(b.j) <= w); if (!o.length) { stack.pop(); continue; } const b = o[Math.floor(r() * o.length)]; b.d = a.d + sp; if (cn(a, b)) { b.on = 1; b.up = a; stack.push(b); g.nodes.push(b); } else C.delete(key(b.i, b.j)); }
    const on = [...C.values()].filter((q) => q.on); if (on.length < 7) return null; for (const a of on) for (const [x, y] of [[1, 0], [0, 1]]) { const b = C.get(key(a.i + x, a.j + y)); if (b?.on && b.up !== a && a.up !== b && r() < 0.42) cn(a, b); }
    on.sort((a, b) => b.d - a.d); const big = (n, o) => g.room(n, { ...o, skip: g.prims.filter((p) => !p.room && (Math.hypot(p.ax - n.x, p.az - n.z) < 5.2 || Math.hypot(p.bx - n.x, p.bz - n.z) < 5.2)) }); let D = null; for (const n of on) if ((n.i > 1 || Math.abs(n.j) > 1) && big(n, { R: near(r, 3.6, 4.2), H: 4.6, c: 1.4, lob: lob(r, 0.1), kind: 'deep' })) { D = n; break; } if (!D) return null;
    let k = 0; for (const n of on) if (n !== D && k < 4 && (n.deg > 2 || r() < 0.3) && big(n, { R: near(r, 2.3, 2.9), H: 3.5, kind: 'carrefour' })) k++; g.junctions = on; return D;
  },
  cath(g, r, s) { // boyau bas, puis une seule nef immense a piliers, chapelles laterales, choeur
    g.amp = 0.45; const R = near(r, 7.4, 9.2) * Math.min(1, s), H = near(r, 12, 15) * Math.min(1, s), L = near(r, 11, 18) * s, sd = r() < 0.5 ? 1 : -1, sm = r() < 0.5;
    let N = null, M = null, D = null; const nave = (n) => { N = n; M = g.room(n, { R, H, c: 3.5, L, kind: 'nef', amp: 0.6, a: n.a }); if (!M) return false; const E = { x: M.bx, y: n.y, z: M.bz, d: n.d + L, a: n.a, R, chain: [M], prim: M }; const Q = near(r, 4.6, 6); D = g.gal(E, { L: [3, 5], toR: Q, r: 2.6, c: 2, H: 5.2, turn: 0.25, dy: 0.05, wig: 0, skip: [M], then: (q) => !!g.room(q, { R: Q, H: 7.5 * Math.min(1, s), c: 2, lob: lob(r, 0.12), kind: 'deep' }) }); return !!D; };
    const A = g.gal(g.e, { L: [16, 24], dig: H * 0.75, wig: 0.35, r: 1.6, turn: 0.5 }); if (!A) return null; const B = sm ? g.hall(A, { L: [6, 10], dig: H + 2.5, wig: 0.3, r: 1.5 }, { R: 3, H: 3.8, kind: 'narthex' }) : A; if (!B) return null;
    if (!g.gal(B, { L: [7, 15], dig: H + 2.5, wig: 0.35, r: 1.55, toR: R, then: nave, tries: 10 })) return null;
    const ca = Math.cos(N.a), sa = Math.sin(N.a), P = [], v = R * near(r, 0.46, 0.56), n = Math.max(2, Math.round(L / near(r, 5, 6.4))); for (let i = 0; i <= n; i++) for (const k of [-1, 1]) { const u = (i / n) * (L + 1) - 0.5, w = v + (r() - 0.5) * 0.8, x = N.x + ca * u - sa * w * k, z = N.z + sa * u + ca * w * k; if (r() < 0.1) continue; P.push({ t: 'col', x, z, r: near(r, 0.75, 1.25), H, fl: near(r, 1.5, 2.3) }); }
    let k = 0; for (let i = 0; i < 6 && k < 2 + 2 * s; i++) { const e = i % 2 ? sd : -sd, u = L * (0.12 + r() * 0.76), E = { x: N.x + ca * u, z: N.z + sa * u, y: N.y, d: N.d + u, a: N.a, R, chain: [M] }; if (g.hall(E, { a: N.a + e * 1.571, turn: 0.15, L: [2.4, 4.5], r: 1.5, dy: 0.1, wig: 0, skip: [M], tries: 5 }, { R: near(r, 2.5, 3.4), H: near(r, 3.6, 5), c: 1.5, kind: 'chapelle' })) k++; }
    if (!k) return null; g.cols(M, P.filter((p) => g.free(p.x, p.z, N.y, p.r + 0.9))); return D;
  },
  gouffre(g, r, s) { // puits geant, corniche en spirale jusqu'au fond, alcoves en chemin
    g.amp = 0.4; const R = near(r, 7.8, 9.6) * Math.min(1, 0.4 + s * 0.6), w = near(r, 3.1, 3.5), drop = Math.min(near(r, 11, 16) * Math.min(1, s), 0.4 * (R - w / 2) * 4.95), dir = r() < 0.5 ? 1 : -1, T = Math.min(5.75, Math.max(4.7, drop / (0.38 * (R - w / 2)) + 0.7)), Rl = R - w / 2; let S = null, q = null;
    const A = g.gal(g.e, { L: [7, 14], dig: 8, wig: 0.3, turn: 0.4, f1: w / 2 + 0.9, then: (n) => {
      const a = n.a, C = { x: n.x + Math.cos(a) * Rl, z: n.z + Math.sin(a) * Rl, y: n.y - drop, d: n.d + 8, a, R, chain: n.chain }; const f = 0.55 + w / 2 / Rl; q = { t: 'ledge', x: C.x, z: C.z, r: R - w, a0: a + Math.PI - dir * f * 0.6, dir, T, drop, y0: n.y, fl0: f }; S = C; return !!g.room(C, { R, H: drop + near(r, 5, 6.5), c: drop + 1.5, kind: 'puits', sol: [q], amp: 0.34, skip: n.chain }); } }); if (!A) return null;
    const on = (t) => { const a = q.a0 + dir * T * t; return { x: q.x + Math.cos(a) * (R - 0.5), z: q.z + Math.sin(a) * (R - 0.5), y: ledgeY(q, T * t), a, d: S.d + T * t * Rl, R: 0, chain: [S.prim] }; };
    let D = null; for (let k = 0; k < 10 && !D; k++) { const a = q.a0 + dir * T * near(r, 0.08, 0.5), Q = near(r, 4.4, 5.8); D = g.hall(S, { a, turn: 0.05, L: [3, 8], r: 1.8, dy: -0.15, skip: [S.prim, ...A.chain.slice(-1)], tries: 2 }, { R: Q, H: 5.6, c: 1.6, lob: lob(r, 0.12), kind: 'deep' }); } if (!D) return null;
    let k = 0; for (const t of [near(r, 0.3, 0.42), near(r, 0.6, 0.74), near(r, 0.45, 0.55)]) if (k < 1 + s) { const n = on(t); if (g.hall(n, { a: n.a, turn: 0.2, f0: 0.9, L: [2.2, 5], r: 1.4, dy: 0, wig: 0, skip: [S.prim], tries: 6 }, { R: near(r, 2.4, 3.3), H: 3.6, kind: 'alcove' })) k++; } if (!k) return null; g.pit = { ...q, w, Rl, bottom: S.y, R }; return D;
  },
  tube(g, r, s) { // tunnel large et bas, sinueux, qui se dedouble autour d'une ile de roche, chambre magmatique
    g.amp = 0.3; const w = near(r, 2.5, 3.1); g.base = { r: w, c: 0.6, H: near(r, 3.9, 4.6) }; const A = g.gal(g.e, { L: [11, 18], dig: 7.5, wig: 0.4, turn: 0.4, r: 2, H: 3.4 }); if (!A) return null;
    const F = g.hall(A, { L: [7, 12], dig: 8, wig: 0.4, dy: -0.25 }, { R: near(r, 4, 4.8), H: 5, c: 1, kind: 'fourche' }); if (!F) return null; let J = null, D = null; const Q = near(r, 7, 8.6) * Math.min(1, s);
    for (let k = 0; k < 12 && !D; k++) { const sv = g.save(), l0 = g.links.length, a = F.a + (r() - 0.5) * (1 + k * 0.1), L = near(r, 19, 26) * Math.max(0.8, s), n = { x: F.x + Math.cos(a) * L, z: F.z + Math.sin(a) * L, y: Math.max(MIN, F.y - L * near(r, 0.08, 0.22)), d: F.d + L, a, R: 0, chain: [] }; if (!g.room(n, { R: 4, H: 5, c: 1, kind: 'confluent' })) continue; g.nodes.push(n); const b = near(r, 6, 8.5); if (g.link(F, n, { bows: [b, b + 1.5] }) && g.link(F, n, { bows: [-b, -b - 1.5], r: w * near(r, 0.7, 1) })) D = g.hall(n, { L: [5, 11], dig: 11, wig: 0.35, dy: -0.25, tries: 8 }, { R: Q, H: 7.5 * Math.min(1, s + 0.1), c: 1.5, lob: lob(r, 0.08), kind: 'deep' }); if (D) J = n; else { g.back(sv); g.links.length = l0; } }
    if (!D) return null; g.hall(J, { a: J.a + (r() < 0.5 ? 1.4 : -1.4), L: [6, 14], wig: 0.4, r: 1.9, dy: 0.1 }, { R: 3, H: 3.8, kind: 'poche' }); g.magma = r() < 0.5 ? 'centre' : 'bord'; return D;
  },
  glace(g, r, s) { // galeries lisses, crevasse vertigineuse, lac gele, dome
    g.amp = 0.3; g.base = { r: near(r, 1.8, 2.2), c: 1.5 }; const A = g.gal(g.e, { L: [8, 15], dig: 9, wig: 0.35 }); if (!A) return null; const L = near(r, 11, 17) * s, H = near(r, 9, 12) * Math.min(1, s); let C = null, E = null;
    if (!g.gal(A, { L: [4, 9], dig: H + 1, wig: 0.3, toR: 2.6, then: (n) => { C = g.room(n, { R: near(r, 2.6, 3.2), H, L, prof: 'fis', tp: 0.75, kind: 'crevasse', amp: 0.5, a: n.a }); E = C && { x: C.bx, z: C.bz, y: n.y, d: n.d + L, a: n.a, R: 2.6, chain: [C], S: n }; return !!C; } })) return null;
    const sd = r() < 0.5 ? 1 : -1, K = g.hall(E, { a: E.a + sd * near(r, 0.4, 1), L: [4, 9], dy: -0.2, skip: [C] }, { R: near(r, 5.4, 7) * Math.min(1, s), H: 5.4, c: 1.4, lob: lob(r, 0.12), amp: 0.32, kind: 'lac gele' }); if (!K) return null;
    const D = g.hall(K, { a: K.a - sd * near(r, 0.1, 0.9), L: [6, 12], dy: -0.3 }, { R: near(r, 5.8, 7.4) * Math.min(1, s), H: 8 * Math.min(1, s + 0.05), c: 2, kb: 0.4, lob: lob(r, 0.08), kind: 'deep' }); if (!D) return null;
    g.link(E, D, { bows: [-sd * 5, -sd * 8, -sd * 3], skip: [C] }); g.hall(E.S, { a: E.a - sd * near(r, 1.2, 1.7), L: [4, 8], dy: 0.1, skip: [C] }, { R: near(r, 2.6, 3.4), H: 4, kind: 'niche' }); g.pond = K; return D;
  },
  geode(g, r, s) { // faille etroite et haute, puis bulles tapissees de cristaux
    g.amp = 0.3; g.base = { prof: 'fis', r: 1.55, H: near(r, 4.6, 6.2), tp: 0.72, c: 1.3 }; const A = g.gal(g.e, { prof: null, r: 1.7, H: 3.2, L: [8, 14], dig: 9, wig: 0.4, turn: 0.4 }); if (!A) return null; const R = near(r, 6.2, 8) * Math.min(1, s), geo = (q, kind) => ({ R: q, H: q * 1.62, c: q * 0.62, kb: 0.85, lob: lob(r, 0.05), amp: 0.28, kind });
    const n = 1 + Math.floor(r() * 2.4); let cur = A; for (let i = 0; i < n; i++) { const b = g.hall(cur, { L: [5, 10], dig: 10, wig: 0.6, turn: 0.9, dy: -0.25 }, geo(near(r, 2.7, 3.6), 'bulle')); if (b) cur = b; } if (cur === A) return null;
    const D = g.hall(cur, { L: [6, 12], dig: R * 1.62 + 2.5, wig: 0.5, turn: 0.8, dy: -0.35, r: 1.45 }, geo(R, 'deep')); if (!D) return null; let k = 0; for (let i = 0; i < 5 && k < 1 + 2 * s; i++) if (g.hall(i % 2 ? cur : D, { a: D.a + near(r, -2.2, 2.2), L: [2.5, 6], r: 1.4, H: 3.4, dy: 0.05, wig: 0.2, tries: 5 }, geo(near(r, 2.5, 3.6), 'bulle'))) k++; return D;
  },
  lac(g, r, s) { // descente vers une vaste salle basse noyee d'eau claire, ilots, seconde vasque
    g.amp = 0.42; g.base = { r: 1.85 }; const R = near(r, 9.5, 12.5) * Math.min(1.05, s), H = near(r, 6, 7.4), sd = r() < 0.5 ? 1 : -1; const A = g.gal(g.e, { L: [12, 20], dig: 8, wig: 0.4 }); if (!A) return null; let K = null, K2 = null, W = [];
    const basin = (n, q, isl) => { const ph = r() * 50, I = []; for (let i = 0; i < isl; i++) { const a = r() * 6.28, d = near(r, 0.2, 0.6) * q; I.push([Math.cos(a) * d, Math.sin(a) * d, near(r, 1.3, 2.4)]); } return (x, z) => { const d = Math.hypot(x, z) + (noise(x * 0.35 + ph, z * 0.35) - 0.5) * 3; let k = clamp((q * 0.8 - d) / 2.2); for (const i of I) k = Math.min(k, clamp((Math.hypot(x - i[0], z - i[1]) - i[2]) / 1.4)); return -0.55 * k * k * (3 - 2 * k); }; };
    const ok = g.gal(A, { L: [5, 11], dig: H + 2.5, wig: 0.35, toR: R * 1.14, tries: 12, then: (n) => { K = n; if (!g.room(n, { R, H, c: 1, lob: lob(r, 0.16), kind: 'lac', amp: 0.6, fn: basin(n, R, 3) })) return false; W = [n]; const a = n.a + sd * near(r, 0.7, 1.5), q = near(r, 5.5, 7.5) * Math.min(1, s); K2 = g.hall(n, { a, L: [1.5, 3], r: 3, c: 1.6, H: 4.4, dy: 0, wig: 0, turn: 0.2, tries: 6 }, { R: q, skip: [n.prim], H: 5.2, c: 1, lob: lob(r, 0.14), kind: 'vasque', amp: 0.55, fn: basin(n, q, 1) }); return !!K2; } }); if (!ok) return null; W.push(K2);
    const D = g.hall(r() < 0.6 ? K2 : K, { a: K.a - sd * near(r, -0.3, 0.6), L: [4, 9], dy: 0.12, turn: 0.4 }, { R: near(r, 4.4, 5.6), H: 5.4, c: 1.4, lob: lob(r, 0.1), kind: 'deep' }); if (!D) return null; for (const f of [K, K2]) if (r() < 0.8) g.hall(f, { a: f.a + near(r, -2, 2), L: [3, 6], dy: 0.15, tries: 6 }, { R: near(r, 2.6, 3.4), H: 3.8, kind: 'grotte' });
    pillars(g, K.prim, r, 4, 0.62, 0.6, 1); g.water = W.map((n) => ({ x: n.x, y: n.y - 0.2, z: n.z, R: n.prim.rm * 1.05 })); return D;
  },
  crypte(g, r, s) { // couloirs tailles au carre, escaliers, salle a colonnes, chapelles funeraires, tombeau
    g.amp = 0.05; g.base = { prof: 'rect', r: 1.45, H: 3, c: 1.3, rise: 0.7 }; const W = { wig: 0, turn: 0, tries: 3 }, sd = r() < 0.5 ? 1 : -1, q = Math.PI / 2, land = (n) => ({ prof: 'rect', hu: 1.75, hv: 1.75, H: 3.4, silent: true, kind: 'palier', a: n.a, amp: 0.05 }); g.stairs = [];
    const stair = (f, a, L, dig, big) => { const n = g.gal(f, { ...W, a, L, dig, dy: -0.35, max: 0.52, toR: big ? big.hu : 1.7, then: (n) => !!g.room(n, big ? { prof: 'rect', a, amp: 0.05, ...big } : land(n)) }); return n; };
    const A = stair(g.e, g.e.a, [8, 13], 9); if (!A) return null; const h1 = r() < 0.5, B = h1 ? stair(A, A.a + sd * q, [4, 9], 10) : A; if (!B) return null;
    const hu = near(r, 5.5, 8.5) * Math.min(1, s), hv = near(r, 4.4, 6) * Math.min(1, s + 0.1), H = near(r, 5, 6.6); const N = stair(B, B.a + (h1 && r() < 0.6 ? -sd * q : 0), [5, 11], H + 3, { hu, hv, H, rise: near(r, 0.8, 2), kind: 'hypostyle' }); if (!N) return null; const ca = Math.cos(N.a), sa = Math.sin(N.a), at = (u, v, a, R) => ({ x: N.x + ca * u - sa * v, z: N.z + sa * u + ca * v, y: N.y, d: N.d + Math.abs(u), a, R, chain: [N.prim] });
    const t = r() < 0.6 ? 0 : sd, Q = near(r, 4.2, 5.2), D = g.gal(at(0, 0, 0, t ? hv : hu), { ...W, a: N.a + t * q, L: [4, 10], dy: -0.3, max: 0.5, skip: [N.prim], toR: Q, then: (n) => !!g.room(n, { prof: 'rect', a: n.a, hu: Q, hv: Q * near(r, 0.85, 1.1), H: near(r, 5, 6), rise: 1.6, kind: 'deep', amp: 0.05 }) }); if (!D) return null;
    let k = 0; for (const u of [-0.62, 0.62, 0]) for (const e of [sd, -sd]) if (k < 2 + 3 * s && !(t === e && u === 0)) { const n = at(u * hu, 0, 0, hv), c = g.gal(n, { ...W, a: N.a + e * q, L: [1.3, 3.4], dy: 0, skip: [N.prim], r: 1.3, H: 2.7, toR: 2.1, tries: 2, then: (n) => !!g.room(n, { prof: 'rect', a: n.a, hu: 2.1, hv: near(r, 1.9, 2.5), H: 3.3, rise: 0.5, kind: 'caveau', amp: 0.05 }) }); if (c) k++; } if (k < 1) return null;
    const P = [], nu = Math.max(2, Math.round((hu * 2) / 3.6)), v = hv * 0.52; for (let i = 0; i < nu; i++) for (const e of [-1, 1]) { const u = ((i + 0.5) / nu - 0.5) * 2 * hu * 0.94, x = N.x + ca * u - sa * v * e, z = N.z + sa * u + ca * v * e; if (g.free(x, z, N.y, 0.95)) P.push({ t: 'sq', x, z, r: 0.48, H, ca, sa }); } g.cols(N.prim, P); return D;
  },
  champ(g, r, s) { // grappe de bulles rondes collees les unes aux autres
    g.amp = 0.4; g.base = { r: 1.75, c: 1.2 }; const n = Math.round(near(r, 6, 9) * s), blob = (q, kind) => ({ R: q, H: q * near(r, 1.05, 1.3) + 0.6, c: 1.4, kb: 0.35, lob: lob(r, 0.13), kind }); const A = g.gal(g.e, { L: [8, 14], dig: 7, wig: 0.4 }); if (!A) return null; const F = g.hall(A, { L: [3, 7], dig: 8, dy: -0.3 }, blob(near(r, 3.4, 4.4), 'bulle')); if (!F) return null;
    const B = [F]; for (let i = 0; i < n * 5 && B.length < n; i++) { const f = B[Math.max(0, B.length - 1 - Math.floor(r() * r() * B.length))], q = near(r, 2.8, 5.2), b = g.hall(f, { a: f.a + near(r, -1.7, 1.7), L: [1.6, 3.6], dy: near(r, -0.4, 0.15), wig: 0.1, tries: 3 }, blob(q, 'bulle')); if (b) B.push(b); } if (B.length < Math.max(3, n * 0.55)) return null;
    let D = null; for (const f of [...B].sort((a, b) => b.d - a.d)) if ((D = g.hall(f, { L: [2, 6], dy: -0.3, turn: 1.2, dig: 9 }, blob(near(r, 5.4, 6.8) * Math.min(1, s), 'deep')))) break; if (!D) return null; B.push(D);
    let k = 0; for (const a of B) for (const b of B) if (a.d < b.d && k < 3 && a !== b.from && b !== a.from && !g.links.some((l) => l.includes(a) && l.includes(b)) && Math.hypot(a.x - b.x, a.z - b.z) < a.R + b.R + 7 && g.link(a, b, { r: 1.5, bows: [0, 1.5, -1.5] })) k++; return D;
  },
  trav(g, r, s) { // faille haute qui traverse la colline : deux bouches
    g.amp = 0.45; g.base = { prof: 'fis', r: 1.9, H: near(r, 5.2, 7), tp: 0.62, c: 1.3 }; const { env, e } = g, E = g.doors[0]; let F = null; const sv = g.save();
    for (let k = 0; k < 90 && !F; k++) {
      const a = e.a + near(r, -1.25, 1.25), d = near(r, 38, 74) * s, x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d, D = env.D(x, z); if (D < 6 || D > 46) continue; const h = env.H(x, z); if (h < 0.4) continue; let gx = env.H(x + 4, z) - env.H(x - 4, z), gz = env.H(x, z + 4) - env.H(x, z - 4); gx -= Math.cos(a) * 1.5; gz -= Math.sin(a) * 1.5; const t = Math.atan2(gz, gx) + (r() - 0.5) * 0.5, dx = Math.cos(t), dz = Math.sin(t); if (dx * -Math.cos(a) + dz * -Math.sin(a) < 0.35) continue;
      const y = Math.max(h, 0.85); if ([2, 4, 6, 8].some((q) => { const v = env.H(x - dx * q, z - dz * q); return v < 0.3 || Math.abs(v - y) > 2.2; }) || env.D(x - dx * 7, z - dz * 7) < 2.5 || g.others.some((o) => o.prims.some((q) => planD(q, x, z) < 14))) continue;
      F = g.door({ x, y, z, dx, dz }); let M = null, D2 = null; const m = Math.atan2(F.z - e.z, F.x - e.x), P0 = { prof: null, r: 1.75, H: 3.2 }, n1 = g.gal(e, { ...P0, L: [6, 10], dig: 9, wig: 0.2, a: e.a + ang(m - e.a) * 0.5, turn: 0.2, tries: 5 }), n2 = n1 && g.gal(F, { ...P0, L: [6, 10], dig: 9, wig: 0.2, a: F.a + ang(m + Math.PI - F.a) * 0.5, turn: 0.2, tries: 5 });
      if (n2) { const sp = Math.hypot(n2.x - n1.x, n2.z - n1.z); for (let q = 0; q < 8 && !D2 && sp > 15; q++) { const w = g.save(), l0 = g.links.length, Hm = near(r, 7, 10) * Math.min(1, s), u = near(r, 0.38, 0.62), v = near(r, -0.25, 0.25) * sp, ca = (n2.x - n1.x) / sp, sa = (n2.z - n1.z) / sp, R = Math.min(near(r, 4.6, 6.4) * Math.min(1, s), sp * 0.27), c = { x: n1.x + ca * sp * u - sa * v, z: n1.z + sa * sp * u + ca * v, y: (n1.y * (1 - u) + n2.y * u) - near(r, 0.4, 2), d: Math.min(n1.d, n2.d) + sp * 0.5, a: m, R: 0, chain: [] }; c.y = Math.min(c.y, Math.max(env.H(c.x, c.z) - Hm - 1.2, Math.min(n1.y, n2.y) - 4)); if (g.room(c, { R, H: Hm, c: 3, lob: lob(r, 0.16), kind: 'puits de vent' })) { g.nodes.push(c); if (g.link(n1, c) && g.link(n2, c)) D2 = g.hall(c, { a: m + (r() < 0.5 ? 1.57 : -1.57), turn: 0.6, L: [4, 9], r: 1.7, H: 4.4, dy: -0.25, wig: 0.3 }, { R: near(r, 4.2, 5.2), H: 5.4, c: 1.5, lob: lob(r, 0.1), kind: 'deep' }); } if (D2) M = c; else { g.back(w); g.links.length = l0; } } }
      if (D2) { g.mid = M; return D2; } g.back(sv); g.doors.length = 1; g.links.length = 0; F = null;
    } return null;
  },
};

/** Trace une grotte. site : { x, y, z, dx, dz } porte ; env : { D(x,z) distance a la cote, H(x,z) terrain brut } ; others : grottes deja posees. Renvoie null si rien ne rentre. */
export function growCave(id, island, theme, cfg, site, env, r, others) {
  const g = new Net(site, env, r, others), n = LAY[cfg.kind](g, r, cfg.s ?? 1); if (!n) return null; const deep = g.rooms.find((q) => q.kind === 'deep'), [entrance, ...exits] = g.doors; if (!deep) return null;
  const extra = {}; for (const k of ['path', 'junctions', 'pit', 'magma', 'pond', 'water', 'mid']) if (g[k]) extra[k] = g[k];
  return { id, island, theme, kind: cfg.kind, name: cfg.name || KINDS[cfg.kind].names[0], prims: g.prims, nodes: g.nodes, rooms: g.rooms, deep, entrance, exits, doors: g.doors, tight: env.tight, maxD: Math.max(...g.prims.map((p) => p.d0 + p.L)), ...extra };
}
