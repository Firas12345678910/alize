// Un monde partage : ce qui change dans l'archipel, et qui s'y trouve. Le relief vient du numero de monde, chaque jeu le redessine.
const MAX_DROPS = 400, MAX_BUILDS = 4000, MAX_BOATS = 40;
const mot = (s, n = 40) => typeof s === 'string' && s.length <= n && /^[\w:.-]+$/.test(s), num = (v, m = 1e6) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;

/** Recopie une valeur venue d'un joueur : nombres finis, mots simples, taille et profondeur bornees. */
export function propre(v, prof = 0, compte = { n: 0 }) {
  if (++compte.n > 60000 || prof > 6) return null;
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') return v.length <= 9000 && /^[\w:. -]*$/.test(v) ? v : '';
  if (Array.isArray(v)) return v.slice(0, 8000).map((x) => propre(x, prof + 1, compte));
  if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v).slice(0, 3000)) if (/^[\w:.-]{1,40}$/.test(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = propre(v[k], prof + 1, compte); return o; }
  return null;
}
const inventaire = (L) => (Array.isArray(L) ? L.slice(0, 45).map((s) => (s && mot(s.id) && num(s.n, 9999) && s.n > 0 ? { id: s.id, n: Math.floor(s.n), ...(num(s.d) ? { d: s.d } : {}) } : null)) : null);
const PARTAGE = /^(lieu_|eclat_|vu_|cave_)/;

export class Monde {
  constructor(fiche, etat) {
    this.fiche = fiche; this.id = fiche.id; this.joueurs = new Map(); this.verrou = new Map(); this.sale = false; this.t5 = 0;
    const e = etat || {}; this.seed = e.seed; this.day = e.day || 1; this.time = e.time ?? 0.36; this.did = e.did || {}; this.volcan = e.volcan || null; this.vie = e.vie || {};
    this.b = new Map((e.b || []).map((b) => [b.nid, b])); this.f = new Map((e.f || []).map((q) => [q[0], q])); this.d = new Map((e.d || []).map((d) => [d.nid, d])); this.c = new Map((e.c || []).map((c) => [c.nid, c]));
  }
  /** Premier etat, envoye par le createur du monde. */
  static etatInitial(q) {
    q = propre(q); if (!q || !num(q.seed, 999999) || q.seed < 1) return null; const L = (k, n) => (Array.isArray(q[k]) ? q[k].slice(0, n) : []);
    const did = {}; for (const k of Object.keys(q.did || {})) if (PARTAGE.test(k)) did[k] = 1;
    return { seed: Math.floor(q.seed), day: Math.max(1, Math.floor(q.day) || 1), time: num(q.time, 1) ? Math.abs(q.time) : 0.36, did, volcan: q.volcan || null, vie: q.vie || {}, b: L('b', MAX_BUILDS).map(Monde.piece).filter(Boolean), f: L('f', 6000).filter((a) => Array.isArray(a) && a.length === 4 && a.every((v) => num(v))), d: L('d', MAX_DROPS).map(Monde.objet).filter(Boolean), c: L('c', MAX_BOATS).map(Monde.bateau).filter(Boolean) };
  }
  static piece(b) { if (!b || !mot(b.nid) || !mot(b.type) || ![b.x, b.y, b.z, b.rot].every((v) => num(v))) return null; const o = { nid: b.nid, type: b.type, x: b.x, y: b.y, z: b.z, rot: b.rot }; for (const k of ['hp', 'crop', 'w', 'soak']) if (num(b[k])) o[k] = b[k]; for (const k of ['open', 'out']) if (typeof b[k] === 'boolean') o[k] = b[k]; for (const k of ['place', 'shard']) if (mot(b[k])) o[k] = b[k]; const inv = inventaire(b.inv); if (inv) o.inv = inv; return o; }
  static objet(d) { if (!d || !mot(d.nid) || !mot(d.id) || !num(d.n, 999) || d.n < 1 || ![d.x, d.y, d.z].every((v) => num(v))) return null; const o = { nid: d.nid, id: d.id, n: Math.floor(d.n), x: d.x, y: d.y, z: d.z, age: 0 }; if (num(d.d)) o.d = d.d; for (const k of ['v', 'q', 'w']) if (Array.isArray(d[k]) && d[k].length <= 4 && d[k].every((v) => num(v, 200))) o[k] = d[k]; if (num(d.wait, 10)) o.wait = d.wait; return o; }
  static bateau(c) { return c && mot(c.nid) && [c.x, c.z, c.yaw, c.hp].every((v) => num(v)) ? { nid: c.nid, x: c.x, z: c.z, yaw: c.yaw, hp: c.hp } : null; }

  etat() { return { seed: this.seed, day: this.day, time: this.time, did: this.did, volcan: this.volcan, vie: this.vie, b: [...this.b.values()], f: [...this.f.values()], d: [...this.d.values()], c: [...this.c.values()] }; }
  tous(m, sauf) { const s = JSON.stringify(m); for (const j of this.joueurs.values()) if (j !== sauf) j.lien.brut(s); }
  proches(m, de, R = 170) { const s = JSON.stringify(m), a = de.p; for (const j of this.joueurs.values()) if (j !== de && j.p && a && Math.hypot(j.p[0] - a[0], j.p[2] - a[2]) < R) j.lien.brut(s); }

  entrer(j) { this.joueurs.set(j.id, j); this.tous({ t: 'j+', id: j.id, nom: j.nom, teinte: j.teinte }, j); }
  sortir(j) { if (this.joueurs.get(j.id) !== j) return; this.joueurs.delete(j.id); for (const [n, id] of this.verrou) if (id === j.id) { this.verrou.delete(n); this.tous({ t: 'v', n, id: null, inv: this.b.get(n)?.inv }); } this.tous({ t: 'j-', id: j.id }); this.dormir(); }

  /** Une action d'un joueur sur le monde. */
  action(j, m) {
    const relais = (extra) => this.tous({ ...m, ...extra, de: j.id }, j); let q, b;
    switch (m.t) {
      case 'p': if (Array.isArray(m.v) && m.v.length <= 24 && m.v.every((v) => v === null || num(v) || mot(v, 40))) { j.p = m.v; this.tous({ t: 'p', de: j.id, v: m.v }, j); } return;
      // betes : relayees aux joueurs proches, sans etre gardees
      case 'e': case 'ed': case 'fx': q = propre(m); q.de = j.id; this.proches(q, j); if (m.t === 'ed' && q.vie) { for (const g of ['golem', 'host']) for (const [k, v] of Object.entries(q.vie[g] || {})) if (num(v)) (this.vie[g] ??= {})[k] = v; this.sale = true; } return;
      case 'eh': case 'et': { const a = this.joueurs.get(m.a); if (a && a !== j) { q = propre(m); q.de = j.id; a.lien.envoi(q); } return; }
      case 'b+': b = Monde.piece(m.b); if (!b || this.b.has(b.nid) || this.b.size >= MAX_BUILDS) return; this.b.set(b.nid, b); this.tous({ t: 'b+', b, de: j.id }, j); break;
      case 'b-': b = this.b.get(m.n); if (!b) return; this.b.delete(m.n); this.verrou.delete(m.n); relais(); break;
      case 'b=': { b = this.b.get(m.n); if (!b || !m.v) return; const v = {}; for (const k of ['hp', 'crop', 'w', 'soak']) if (num(m.v[k])) v[k] = m.v[k]; for (const k of ['open', 'out']) if (typeof m.v[k] === 'boolean') v[k] = m.v[k]; Object.assign(b, v); this.tous({ t: 'b=', n: m.n, v, de: j.id }, j); break; }
      case 'ouvrir': b = this.b.get(m.n); if (!b) return j.lien.envoi({ t: 'coffre', n: m.n, non: 'disparu' }); q = this.verrou.get(m.n); if (q && q !== j.id) return j.lien.envoi({ t: 'coffre', n: m.n, non: this.joueurs.get(q)?.nom || 'Quelqu’un' }); this.verrou.set(m.n, j.id); j.lien.envoi({ t: 'coffre', n: m.n, inv: b.inv || [] }); this.tous({ t: 'v', n: m.n, id: j.id }, j); return;
      case 'fermer': b = this.b.get(m.n); if (!b || this.verrou.get(m.n) !== j.id) return; q = inventaire(m.inv); if (q) b.inv = q; if (!m.garde) { this.verrou.delete(m.n); this.tous({ t: 'v', n: m.n, id: null, inv: b.inv }, j); } break;
      case 'f-': if (!num(m.i) || ![m.back, m.x, m.z].every((v) => num(v)) || this.f.has(m.i)) return; this.f.set(m.i, [m.i, m.back, m.x, m.z]); this.tous({ t: 'f-', i: m.i, back: m.back, dx: num(m.dx) ? m.dx : null, dz: num(m.dz) ? m.dz : null, de: j.id }, j); break;
      case 'fh': if (num(m.i) && num(m.hp)) this.proches({ t: 'fh', i: m.i, hp: m.hp, de: j.id }, j); return;
      case 'd+': { const L = (Array.isArray(m.d) ? m.d : []).slice(0, 60).map(Monde.objet).filter((d) => d && !this.d.has(d.nid)); if (!L.length) return; for (const d of L) { this.d.set(d.nid, d); } this.tous({ t: 'd+', d: L, de: j.id }, j); const trop = []; while (this.d.size > MAX_DROPS) { const k = this.d.keys().next().value; this.d.delete(k); trop.push(k); } if (trop.length) this.tous({ t: 'd-', n: trop }); break; }
      case 'd=': q = this.d.get(m.n); if (!q || ![m.x, m.y, m.z].every((v) => num(v))) return; q.x = m.x; q.y = m.y; q.z = m.z; delete q.v; delete q.w; if (Array.isArray(m.q) && m.q.length === 4 && m.q.every((v) => num(v, 2))) q.q = m.q; this.tous({ t: 'd=', n: m.n, x: q.x, y: q.y, z: q.z, q: q.q, de: j.id }, j); break;
      case 'd?': q = this.d.get(m.n); if (!q) return j.lien.envoi({ t: 'd-', n: [m.n] }); this.d.delete(m.n); j.lien.envoi({ t: 'd!', n: m.n }); this.tous({ t: 'd-', n: [m.n], de: j.id }, j); break;
      case 'c+': q = Monde.bateau(m.c); if (!q || this.c.has(q.nid) || this.c.size >= MAX_BOATS) return; this.c.set(q.nid, q); this.tous({ t: 'c+', c: q, de: j.id }, j); break;
      case 'c=': q = this.c.get(m.n); if (!q) return; for (const k of ['x', 'z', 'yaw', 'hp']) if (num(m[k])) q[k] = m[k]; this.tous({ t: 'c=', ...q, n: m.n, de: j.id }, j); break;
      case 'c-': if (!this.c.delete(m.n)) return; relais(); break;
      case 'did': if (!mot(m.k) || !PARTAGE.test(m.k) || this.did[m.k]) return; this.did[m.k] = 1; this.tous({ t: 'did', k: m.k, nom: j.nom }, j); break;
      case 'volcan': q = propre(m.s); if (!q) return; this.volcan = q; this.tous({ t: 'volcan', s: q, de: j.id }, j); break;
      case 'meteo': q = propre(m.s); if (q) this.tous({ t: 'meteo', s: q, de: j.id }, j); return;
      case 'dodo': j.dort = !!m.on; this.dormir(); return;
      default: return;
    }
    this.sale = true;
  }
  /** La nuit ne passe que si tout le monde dort. */
  dormir() { const L = [...this.joueurs.values()], n = L.filter((j) => j.dort).length; if (!L.length) return; if (n < L.length) { this.tous({ t: 'dodo', n, sur: L.length }); return; } if (this.time > 0.5) this.day++; this.time = 0.27; this.pousse(150); for (const j of L) j.dort = false; this.sale = true; this.tous({ t: 'aube', day: this.day, time: this.time }); }
  pousse(dt) { for (const b of this.b.values()) { if (b.type === 'garden' && b.crop > 0 && b.crop < 1) b.crop = Math.min(1, b.crop + dt / 200); if (b.type === 'collector') b.w = Math.min(5, (b.w ?? 1) + dt / 60); } }
  /** Une fois par seconde, seulement si quelqu'un joue. */
  tic(dt) {
    const o = this.time, nuit = o < 0.23 || o > 0.77; this.time += (dt / 720) * (nuit ? 1.7 : 1); if (this.time >= 1) this.time -= 1; if (o < 0.25 && this.time >= 0.25) this.day++;
    this.pousse(dt); const vieux = []; for (const d of this.d.values()) if ((d.age += dt) > 900) vieux.push(d.nid); for (const n of vieux) this.d.delete(n); if (vieux.length) this.tous({ t: 'd-', n: vieux });
    const re = []; for (const q of this.f.values()) { q[1] -= dt; if (q[1] > 0) continue; if ([...this.joueurs.values()].some((j) => j.p && Math.hypot(j.p[0] - q[2], j.p[2] - q[3]) < 18) || [...this.b.values()].some((b) => Math.hypot(b.x - q[2], b.z - q[3]) < 3)) { q[1] = 5; continue; } re.push(q[0]); } for (const i of re) this.f.delete(i); if (re.length) this.tous({ t: 'f+', i: re });
    if ((this.t5 += dt) >= 5) { this.t5 = 0; this.tous({ t: 'h', day: this.day, time: +this.time.toFixed(5) }); this.sale = true; }
  }
}
