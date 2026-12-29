// Monde partage : envoie ce que fait ce joueur, rejoue ce que font les autres. Hors ligne, rien ici ne s'active.
import * as THREE from 'three';
import { Lien } from './lien.js';
import { Avatar, TEINTES } from './avatar.js';
import { menus } from './menu.js';
import { damp, clamp } from '../util.js';
import { makeRig, freeRig, pose } from '../x/tribu_models.js';

const PARTAGE = /^(lieu_|eclat_|vu_|cave_)/, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), nom160 = (s) => String(s).slice(0, 160);
// champs qui dessinent une bete, envoyes seulement s'ils ne sont pas nuls
const POSE = 'ph amp gal w k eat look fear hide mx mz bury wake hang rise fade sleep swim air bodyY crouch fin flap fly glide hop howl prowl scrape slam slide sting turn oy tp tr hurt'.split(' ');
const TPOSE = 'ph amp run w k cr stun roar look tilt up hurt'.split(' '), BPOSE = 'ext pit fl hurt t'.split(' ');
const ILES_VOLCAN = (s) => (s ? s.ph * 100 + (s.ph === 2 ? s.s * 10 + s.g : 0) : -1);

export class Coop {
  constructor(C) {
    this.C = C; this.on = false; this.sourd = 0; this.joueurs = new Map(); this.compte = null; this.monde = null; this.verrous = new Map(); this.ombre = new Map(); this.did = new Set(); this.n = 0; this.marque = Date.now().toString(36); this.lien = new Lien((m) => this.recu(m)); this.menu = menus(this); this.t10 = this.t6 = this.t1 = this.t5 = this.tb = 0; this.lances = []; this.tribu = new Map(); this.lumieres = [];
    this.brancher(); addEventListener('pagehide', () => this.on && this.garder());
  }
  get G() { return this.C.G; }
  get moi() { return this.compte?.id; }
  nid() { return `${(this.moi || 'X').slice(0, 5)}.${this.marque}.${(this.n++).toString(36)}`; }
  envoi(o) { return this.lien.envoi(o); }
  /** Applique un changement venu du serveur sans le renvoyer. */
  taire(f) { this.sourd++; try { return f(); } finally { this.sourd--; } }
  get actif() { return this.on && !this.sourd; }

  // ---------- ce que fait ce joueur
  brancher() {
    const { builds, drops, canoes, life, hand, shots } = this.C, N = this, garde = (o, k, f) => { const v = o[k].bind(o); o[k] = (...a) => f(v, ...a); };
    garde(builds, 'add', (v, p, q) => { const b = v(p, q); if (N.actif) { b.nid = N.nid(); queueMicrotask(() => { if (!builds.list.includes(b)) return; N.noter(b); N.envoi({ t: 'b+', b: N.piece(b) }); }); } return b; });
    garde(builds, 'remove', (v, p) => { v(p); if (N.actif && p.nid) { N.ombre.delete(p.nid); N.envoi({ t: 'b-', n: p.nid }); } });
    garde(drops, 'body', (v, ...a) => { const b = v(...a); if (b && N.actif) { b.nid = N.nid(); b.demoi = true; (N.lot ??= (queueMicrotask(() => { const L = N.lot.filter((q) => !q.gone).map((q) => N.objet(q)); N.lot = null; for (let i = 0; i < L.length; i += 50) N.envoi({ t: 'd+', d: L.slice(i, i + 50) }); }), [])).push(b); } return b; });
    garde(drops, 'squeeze', (v) => { if (!N.on) v(); });
    drops.claim = (b) => { if (!N.on) return true; const t = performance.now(); if (!b.nid || b.mien) return true; if (t - (b.demande || -9e9) > 1500 && N.place(b)) { b.demande = t; N.envoi({ t: 'd?', n: b.nid }); } return false; };
    garde(canoes, 'add', (v, ...a) => { const b = v(...a); if (N.actif) { b.nid = N.nid(); N.envoi({ t: 'c+', c: N.bateau(b) }); } return b; });
    garde(canoes, 'remove', (v, b) => { v(b); if (N.actif && b.nid) N.envoi({ t: 'c-', n: b.nid }); });
    garde(hand, 'play', (v, k, ...a) => { const r = v(k, ...a); if (r && N.on) { N.geste = (N.geste || 0) + 1; N.gesteK = k; } return r; });
    garde(shots, 'add', (v, kind, id, d, pos, vel) => { const s = v(kind, id, d, pos, vel); if (N.actif) N.envoi({ t: 'fx', k: 'jet', id, x: r2(pos.x), y: r2(pos.y), z: r2(pos.z), a: r2(vel.x), b: r2(vel.y), c: r2(vel.z), j: kind }); return s; });
    garde(life, 'hit', (v, e, dmg, dx = 0, dz = 0) => { if (e.net && N.actif) { if (!e.dead) { e.hurt = 0.28; N.envoi({ t: 'eh', a: e.net, n: e.nid, dmg: r2(dmg), dx: r2(dx), dz: r2(dz) }); } return false; } const mort = v(e, dmg, dx, dz); if (mort && N.actif && e.nid) N.envoi({ t: 'ed', n: e.nid, dx: r2(dx), dz: r2(dz), by: N.par || null, vie: e.t === 'golem' ? { golem: { [e.cid ?? 0]: r3(life.golem[e.cid ?? 0]) } } : e.pl && life.host[e.pl] ? { host: { [e.pl]: r3(life.host[e.pl]) } } : null }); return mort; });
    garde(life, 'harm', (v, e, s, k, poison) => { if (!s.p?.net) return v(e, s, k, poison); life.hitT = life.T; N.envoi({ t: 'et', a: s.p.net, dmg: Math.max(1, Math.round(e.d.dmg * k)), dx: r2(s.dx / s.dist), dz: r2(s.dz / s.dist), by: e.t, poison: poison || 0 }); });
    life.cible = (e, p) => { if (!N.on || !N.joueurs.size) return p; let b = N.G.dead ? null : p, bd = b ? Math.hypot(p.x - e.x, p.z - e.z) : 1e9; for (const j of N.joueurs.values()) { if (!j.vu || j.dead || Math.abs(j.y - e.y) > 8) continue; const d = Math.hypot(j.x - e.x, j.z - e.z); if (d < bd - 1.5) { bd = d; b = j; } } return b || p; };
  }
  /** Vegetation neuve a chaque changement de monde. */
  flore(F) { const N = this, v = F.kill.bind(F), rv = F.revive.bind(F); F.kill = (e, dir) => { const vivant = e.alive; if (vivant) e.far = N.on && N.sourd > 0; v(e, dir); if (!vivant) return; if (N.actif) N.envoi({ t: 'f-', i: e.id, back: e.back, x: r2(e.x), z: r2(e.z), dx: dir ? r2(dir.x) : null, dz: dir ? r2(dir.z) : null }); if (N.on) e.back = 1e9; }; F.revive = (e) => { e.far = false; rv(e); }; }
  arbre(o) { if (this.actif) this.envoi({ t: 'fh', i: o.id, hp: r2(o.hp) }); }
  boum(x, y, z) { if (this.actif) this.envoi({ t: 'fx', k: 'boum', x: r2(x), y: r2(y), z: r2(z) }); }
  piece(b) { const o = { nid: b.nid, type: b.type, x: b.x, y: b.y, z: b.z, rot: b.rot }; for (const k of ['hp', 'crop', 'w', 'open', 'place', 'shard', 'inv']) if (b[k] !== undefined) o[k] = b[k]; return o; }
  objet(b, plus) { const o = { nid: b.nid, id: b.id, n: b.n, x: r3(b.x), y: r3(b.y), z: r3(b.z), v: [r2(b.vx), r2(b.vy), r2(b.vz)], q: [r3(b.qx), r3(b.qy), r3(b.qz), r3(b.qw)], w: [r2(b.wx), r2(b.wy), r2(b.wz)], ...plus }; if (b.d != null) o.d = b.d; if (b.wait > 0) o.wait = r2(b.wait); return o; }
  bateau(b) { return { nid: b.nid, x: r2(b.x), z: r2(b.z), yaw: r3(b.yaw), hp: Math.round(b.hp) }; }
  noter(b) { this.ombre.set(b.nid, { hp: b.hp, open: b.open, crop: b.crop, w: b.w }); }
  place(b) { const m = this.C.ITEMS[b.id].max; if (this.G.inv.some((s) => !s || (s.id === b.id && s.n < m))) return true; this.C.ui.msg('Ton sac est plein'); return false; }
  par8(b) { const q = this.verrous.get(b.nid); return q && q !== this.moi ? this.joueurs.get(q)?.nom || 'Un joueur' : null; } // qui fouille ce coffre
  pilote(b) { if (!b.nid) return null; for (const j of this.joueurs.values()) if (j.ride === b.nid && !j.dead) return j; return null; }

  // ---------- coffres et lits
  coffre(o, suite) { if (!o.nid) return suite(); this.attend = { n: o.nid, o, suite, t: performance.now() }; this.envoi({ t: 'ouvrir', n: o.nid }); }
  fermer(o) { if (o?.nid && this.on) this.envoi({ t: 'fermer', n: o.nid, inv: o.inv }); }
  dormir(on) { this.aulit = on; this.envoi({ t: 'dodo', on }); this.C.setMode(on ? 'sleep' : 'play'); }
  aube(m) { this.aulit = false; const G = this.G, p = G.player; G.day = m.day; G.time = m.time; if (G.mode !== 'sleep') return; this.C.ui.fade('La nuit passe…', () => { p.hp = Math.min(100, p.hp + 40); p.hunger = Math.max(12, p.hunger - 12); p.thirst = Math.max(12, p.thirst - 14); this.C.inc('did', 'sleep'); if (G.mode === 'sleep') G.resume(); }); }

  // ---------- entrer, sortir, garder
  perso() { const { G, shots, ext, life } = this.C, p = G.player, x = ext.save(); delete x.volcan; delete x.meteo; return { p: { x: r3(p.x), y: r3(p.y), z: r3(p.z), yaw: r3(p.yaw), pitch: r3(p.pitch), hp: r2(p.hp), hunger: r2(p.hunger), thirst: r2(p.thirst), poison: r2(p.poison || 0) }, inv: G.inv, sel: G.sel, stats: G.stats, quest: G.quest, home: G.home, grave: G.grave, dead: G.dead, fog: [...G.fog].join(''), s: shots.save(), x, seen: [...life.seen] }; }
  garder() { if (!this.on) return false; if (this.lien.etat !== 'ouvert') return false; const s = this.perso(), b = this.G.box; if (this.C.ui.cursor) return true; this.dernier = s; return this.envoi({ t: 'moi', s, ...(b?.nid ? { coffre: { n: b.nid, inv: b.inv } } : {}) }); }
  /** Prend le monde deja charge comme point de depart d'un monde partage. */
  photo() {
    const { G, W, builds, drops, canoes, flora, ext, life } = this.C; let i = 0; const id = () => 'i' + (i++).toString(36); for (const b of builds.list) b.nid = id();
    return { seed: W.seed, day: G.day, time: r3(G.time), did: Object.fromEntries(Object.keys(G.stats.did).filter((k) => PARTAGE.test(k)).map((k) => [k, 1])), volcan: ext.m.volcan.save(), vie: { golem: { ...life.golem }, host: { ...life.host } }, b: builds.list.map((b) => this.piece(b)), f: flora.dead.map((e) => [e.id, Math.round(e.back), r2(e.x), r2(e.z)]), d: drops.list.map((b) => ((b.nid = id()), this.objet(b, { v: [0, 0, 0], w: [0, 0, 0] }))), c: canoes.list.map((b) => ((b.nid = id()), this.bateau(b))) };
  }
  creer(nom, ouvert, slot, seed) { const { C } = this; let moi = null; this.taire(() => { if (slot) { const s = structuredClone(C.slots[slot]); s.dead = false; if (s.p.hp < 40) s.p.hp = 40; C.charger(s); moi = this.perso(); moi.dead = false; } else C.neuf(seed); }); this.envoi({ t: 'mondeCreer', nom, ouvert, etat: this.photo(), moi }); }
  entrer(m) {
    const { C } = this, G = this.G, moi = m.moi, e = m.etat; this.vider(); this.on = true; this.monde = { id: m.id, nom: m.nom, code: m.code, chef: m.chef }; this.teinte = m.teinte; C.saveState.slot = 0; this.verrous = new Map(m.verrous); this.ombre.clear(); this.did.clear();
    const inv = Array.from({ length: 36 }, (_, i) => { const s = moi?.inv?.[i]; return s && C.ITEMS[s.id] ? s : null; }), did = { ...(moi?.stats?.did || {}), ...e.did }, st = moi?.stats || {}, b = e.b.filter((q) => C.DEFS[q.type]);
    for (const q of b) if (q.inv) q.inv = this.cases(q);
    this.taire(() => {
      C.charger({ v: 4, seed: e.seed, p: { ...(moi?.p || {}) }, inv, sel: moi?.sel || 0, stats: { ...st, did }, quest: moi?.quest || 0, day: e.day, time: e.time, home: moi?.home || null, grave: moi?.grave || null, fog: moi?.fog || '', dead: false, b, f: e.f, d: [], s: moi?.s || [], c: [], l: { ...e.vie, seen: moi?.seen || [] }, x: { ...(moi?.x || {}), volcan: e.volcan } });
      for (const q of C.flora.dead) q.back = 1e9; for (const q of e.d) this.poser(q, true); for (const q of e.c) this.amarrer(q); });
    for (const q of C.builds.list) this.noter(q); for (const k in e.did) this.did.add(k); this.vol = ILES_VOLCAN(e.volcan); for (const j of m.joueurs) this.arrive(j); while (this.lumieres.length < 2) { const l = new THREE.PointLight(0xffa04a, 0, 18, 1.5); C.scene.add(l); this.lumieres.push(l); }
    G.applyOpt(); C.ui.hotbar(); C.setHeld(true); this.menu.jeu(true); if (moi?.dead) G.respawn(); else if (this.reprise) { this.reprise = false; C.setMode('pause'); } else G.resume(); if (!moi) { C.ui.msg('Fouille la caisse près de l’épave'); C.ui.msg('T ouvre la discussion', 5000); } this.garder();
  }
  cases(q) { const n = this.C.DEFS[q.type].store || 0; return Array.from({ length: n }, (_, i) => { const s = q.inv?.[i]; return s && this.C.ITEMS[s.id] ? s : null; }); }
  vider() { for (const j of this.joueurs.values()) j.a.finir(); this.joueurs.clear(); for (const g of this.tribu.values()) this.effacerTribu(g); this.tribu.clear(); for (const s of this.lances) this.C.scene.remove(s.m); this.lances.length = 0; for (const l of this.lumieres) { l.dispose(); this.C.scene.remove(l); } this.lumieres.length = 0; for (const e of [...this.C.life.list]) if (e.net) this.C.life.remove(e); for (const e of this.C.ext.m.mer.betes.list) e.net = null; this.attend = null; }
  /** Retour au menu. dit : raison a afficher. */
  sortir(dit) { if (!this.on) return; if (!dit) { this.garder(); this.envoi({ t: 'mondeQuitter' }); } this.on = false; this.vider(); this.monde = null; this.menu.jeu(false); this.C.liberer(); this.C.G.ride = null; this.C.setMode('title'); this.menu.ouvrir(dit); }

  // ---------- objets venus des autres
  poser(d, dort) { const { drops } = this.C; if (!this.C.ITEMS[d.id]) return; let s; try { s = drops.shape(d.id); } catch { return; } const v = d.v || [0, 0, 0], q = d.q || [0, 0, 0, 1], l = Math.hypot(...q) || 1; const b = drops.body(s, d.n, d.x, d.y, d.z, v[0], v[1], v[2], { q: q.map((k) => k / l), w: d.w || [0, 0, 0], d: d.d, age: d.age || 0, wait: d.wait ?? 0.7, sleep: !!dort && !d.v }); if (b) b.nid = d.nid; drops.pools[d.id].dirty = true; }
  amarrer(c) { const b = this.C.canoes.add(c.x, c.z, c.yaw, c.hp); b.nid = c.nid; b.but = null; }
  arrive(j) { this.joueurs.get(j.id)?.a.finir(); const q = { net: j.id, id: j.id, nom: j.nom, teinte: j.teinte, c: TEINTES[j.teinte], x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, hp: 100, vu: false, a: new Avatar(this.C.scene, j.nom, j.teinte, (id) => this.C.itemModel(id)) }; q.a.root.visible = q.a.tag.visible = false; this.joueurs.set(j.id, q); if (j.p) this.bouge(q, j.p); }
  bouge(j, v) { const [x, y, z, yaw, pitch, held, f, ride, hp, g, gk] = v; if (![x, y, z, yaw, pitch, f].every(Number.isFinite)) return; if (!j.vu || Math.hypot(x - j.x, z - j.z) > 14) Object.assign(j, { x, y, z, yaw }); j.vu = true; j.b = { x, y, z, yaw, pitch }; Object.assign(j, { swim: !!(f & 1), dive: !!(f & 2), sneak: !!(f & 4), inCave: !!(f & 16), dead: !!(f & 32), suit: !!(f & 64), dort: !!(f & 128), ride: ride || null, hp: hp ?? 100 }); j.a.tenir(this.C.ITEMS[held] ? held : null); j.tient = held; if (j.g !== undefined && g !== j.g) j.a.agir(gk); j.g = g; }

  recu(m) {
    const { C } = this, { ui, builds, drops, canoes, life, ext, burst } = C, G = this.G; const F = C.flora, qui = this.joueurs.get(m.de);
    switch (m.t) {
      case 'ferme': if (this.on) { if (ui.cursor) ui.dropCursor(); this.garder(); } return;
      case '_etat': if (m.e === 'clos') { this.compte = null; this.retour = null; if (this.on) return this.sortir('Le serveur vient de fermer. Ton monde est sauvegardé'); return this.menu.maj(); } if (this.on && (m.e === 'coupe' || m.e === 'ailleurs')) this.coupure(m.e); this.menu.maj(); return;
      case 'sanscompte': this.compte = null; this.menu.maj(m); return;
      case 'compte': this.compte = m; if (this.retour) { const id = this.retour; this.retour = null; this.reprise = true; this.envoi({ t: 'mondeEntrer', id, moi: this.dernier || undefined }); } this.menu.maj(); return;
      case 'non': if (this.reprise && m.pour === 'mondeEntrer') { this.reprise = false; this.on = true; this.sortir(m.m); return; } this.menu.non(m); if (this.on) ui.msg(m.m); return;
      case 'info': this.on ? ui.msg(m.m) : this.menu.info(m.m); return;
      case 'invitation': this.menu.invitation(m); return;
      case 'monde': return this.entrer(m);
      case 'dehors': return this.sortir(m.motif);
    }
    if (!this.on) return;
    switch (m.t) {
      case 'j+': this.arrive(m); this.menu.dit(null, `${m.nom} arrive dans le monde`); break;
      case 'j-': { const j = this.joueurs.get(m.id); if (!j) break; j.a.finir(); this.joueurs.delete(m.id); this.menu.dit(null, `${j.nom} est parti`); for (const e of [...life.list]) if (e.net === m.id) life.remove(e); break; }
      case 'p': if (qui) this.bouge(qui, m.v); break;
      case 'h': { if (G.day !== m.day) G.day = m.day; const d = m.time - G.time; if (Math.abs(d) > 0.0015) G.time = m.time; break; }
      case 'aube': this.aube(m); break;
      case 'dodo': this.dort = m; ui.sommeil?.(); break;
      case 'dit': this.menu.dit(this.joueurs.get(m.id) || { nom: m.nom, c: TEINTES[this.teinte] }, m.m); break;
      case 'did': this.did.add(m.k); if (!G.stats.did[m.k]) { G.stats.did[m.k] = 1; if (/^(lieu_|eclat_)/.test(m.k)) { ui.msg(m.k[0] === 'l' ? `${m.nom} a découvert un lieu : ${C.PLACE_NAME[m.k.slice(5)] || ''}` : `${m.nom} a trouvé un éclat de boussole`, 6000); C.questCheck(); } } break;
      case 'b+': if (C.DEFS[m.b.type]) { if (m.b.inv) m.b.inv = this.cases(m.b); this.taire(() => builds.add(m.b)); this.noter(m.b); if (this.pres(m.b, 40)) { burst(m.b.x, m.b.y + 0.2, m.b.z, 0xe6cf9a, 10, 2); G.snd.play('place', C.at(m.b)); } } break;
      case 'b-': { const b = builds.list.find((q) => q.nid === m.n); if (!b) break; if (G.box === b) { G.box = null; ui.dropCursor(); G.resume(); ui.msg('Ce coffre vient d’être détruit'); } this.ombre.delete(m.n); this.taire(() => builds.remove(b)); drops.wake(b.x, b.y, b.z, 5); if (this.pres(b, 45)) { burst(b.x, b.y + 0.8, b.z, 0xc98d4f, 14, 3, 0.12); G.snd.play('break', C.at(b)); } break; }
      case 'b=': { const b = builds.list.find((q) => q.nid === m.n); if (!b) break; const o = b.open, hp = b.hp; Object.assign(b, m.v); this.noter(b); if (o !== b.open) { builds.refresh(); G.snd.play('door', C.at(b)); } else if (m.v.crop !== undefined) builds.refresh(); else if (b.hp < hp && this.pres(b, 40)) G.snd.play('chop', C.at(b)); break; }
      case 'v': { m.id ? this.verrous.set(m.n, m.id) : this.verrous.delete(m.n); if (m.inv) { const b = builds.list.find((q) => q.nid === m.n); if (b) { b.inv = m.inv; b.inv = this.cases(b); } } break; }
      case 'coffre': { const a = this.attend; if (!a || a.n !== m.n) { if (!m.non) this.envoi({ t: 'fermer', n: m.n }); break; } this.attend = null; if (m.non) { ui.msg(m.non === 'disparu' ? 'Ce coffre n’est plus là' : `${m.non} fouille déjà ici`); break; } a.o.inv = m.inv; a.o.inv = this.cases(a.o); if (G.mode !== 'play' || G.dead) this.fermer(a.o); else a.suite(); break; }
      case 'f-': { const e = F.list[m.i]; if (e?.alive) { this.taire(() => F.kill(e, m.dx !== null ? { x: m.dx, z: m.dz } : undefined)); if (this.pres(e, 60) && m.dx !== null) G.snd.play('crack', C.at(e)); } break; }
      case 'f+': for (const i of m.i) { const e = F.list[i], k = F.dead.indexOf(e); if (k >= 0) { F.dead.splice(k, 1); F.revive(e); } } break;
      case 'fh': { const e = F.list[m.i]; if (e?.alive) { e.hp = Math.min(e.hp, m.hp); e.shake = 1; e.sdx = 1; e.sdz = 0; if (qui) G.snd.play(C.RES[e.t].tool === 'pick' ? 'rock' : 'chop', C.at(e)); burst(e.x, e.y + 0.9, e.z, C.RES[e.t].fx, 5, 1.8); } break; }
      case 'd+': this.taire(() => { for (const d of m.d) this.poser(d); }); break;
      case 'd-': for (const n of m.n) { const b = drops.list.find((q) => q.nid === n); if (b && !b.mien) drops.drop(b); } break;
      case 'd!': { const b = drops.list.find((q) => q.nid === m.n); if (b) { b.mien = true; (this.miens ??= new Set()).add(b); if (!G.dead) { b.suck = 1e-6; b.sleep = true; b.mx = b.x; b.my = b.y; b.mz = b.z; } } break; }
      case 'd=': { const b = drops.list.find((q) => q.nid === m.n); if (!b || b.suck) break; b.x = b.ox = m.x; b.y = b.oy = m.y; b.z = b.oz = m.z; if (m.q) { [b.qx, b.qy, b.qz, b.qw] = m.q; [b.oqx, b.oqy, b.oqz, b.oqw] = m.q; } b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; drops.frame(b); b.sleep = true; b.pose = true; drops.pools[b.id].dirty = true; break; }
      case 'c+': this.taire(() => this.amarrer(m.c)); break;
      case 'c-': { const b = canoes.list.find((q) => q.nid === m.n); if (b && b !== G.ride) this.taire(() => canoes.remove(b)); break; }
      case 'c=': { const b = canoes.list.find((q) => q.nid === m.n); if (b && b !== G.ride) { b.but = m; b.hp = m.hp; b.v = 0; } break; }
      case 'volcan': { const n = ILES_VOLCAN(m.s), v = ext.m.volcan; if (n > ILES_VOLCAN(v.save())) { const on = v.on, avant = v.ph, h = v.fx.lu.uH.value; v.load(m.s); v.on = on; v.fx.lu.uH.value = h; if (on && this.pres(v.src, 300)) ui.msg(v.ph === 3 && avant < 3 ? 'Le volcan s’apaise, grâce à ton équipe' : v.ph === 2 && avant < 2 ? 'Éruption !' : 'Un coéquipier fait tomber la pression', 5000); } this.vol = Math.max(this.vol, n); break; }
      case 'meteo': if (m.de < this.moi && m.s.i === ext.m.meteo.isle && (m.s.s !== ext.m.meteo.state || Math.abs(m.s.l - ext.m.meteo.left) > 8)) ext.m.meteo.load(m.s); break;
      case 'e': if (qui) this.betes(m, qui); break;
      case 'eh': this.touche(m); break;
      case 'ed': this.mort(m); break;
      case 'et': { const s = C.SPECIES[m.by]; G.hurt(clamp(m.dmg, 0, 60), clamp(m.dx, -1, 1), clamp(m.dz, -1, 1), s?.n || 'Un animal', m.poison ? { poison: m.poison } : undefined); break; }
      case 'fx': if (m.k === 'boum') { if (!this.pres(m, 90)) break; G.snd.play('explode', C.at(m)); burst(m.x, m.y, m.z, 0xffb02e, 40, 7, 0.2); burst(m.x, m.y, m.z, 0x3a3f4a, 40, 5, 0.26); drops.wake(m.x, m.y, m.z, 8); const p = G.player; p.shake = Math.max(p.shake || 0, clamp(1.1 - Math.hypot(p.x - m.x, p.z - m.z) * 0.07)); } else if (m.k === 'jet' && C.ITEMS[m.id] && this.lances.length < 12) { const w = C.gear.mesh(m.id); C.scene.add(w); this.lances.push({ m: w, x: m.x, y: m.y, z: m.z, vx: m.a, vy: m.b, vz: m.c, t: m.j === 'bomb' ? 2.6 : 5 }); } break;
    }
  }
  pres(o, R) { const p = this.G.player; return Math.hypot(o.x - p.x, o.z - p.z) < R; }
  coupure(e) { if (e === 'ailleurs') { this.on = true; this.sortir('Ton compte vient d’être ouvert dans une autre fenêtre'); return; } if (!this.retour) { this.retour = this.monde.id; const G = this.G; if (!G.box && !this.C.ui.cursor) this.dernier = this.perso(); G.box = null; this.C.liberer(); this.C.setMode('coupe'); } }

  // ---------- betes : chacun fait vivre celles qu'il a vues naitre, les autres recoivent leur image
  envoyerBetes() {
    const { life, ext } = this.C, p = this.G.player, L = [], T = [], B = []; let proche = false; for (const j of this.joueurs.values()) if (j.vu && Math.hypot(j.x - p.x, j.z - p.z) < 165) proche = true; if (!proche) return; const t = performance.now();
    for (const e of [...life.list]) { if (e.net) continue; e.nid ??= this.nid(); const c = life.cible(e, p); if (c.net && Math.hypot(e.x - p.x, e.z - p.z) > 62 && Math.hypot(c.x - e.x, c.z - e.z) < 50) { this.envoi({ t: 'eh', a: c.net, don: { n: e.nid, t: e.t, x: r2(e.x), y: r2(e.y), z: r2(e.z), hp: r2(e.hp), cid: e.cid ?? null, rad: e.rad ?? null, pl: e.pl || null } }); life.remove(e); continue; }
      const f = {}; for (const k of POSE) { const v = e[k]; if (v === true) f[k] = 1; else if (typeof v === 'number' && Math.abs(v) > 0.004) f[k] = r2(v); } const q = [r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), Math.round(e.hp)], s = q.join() + (f.amp || 0) + (f.w || 0) + (f.k || 0) + (f.hurt || 0); if (s === e.ns && t - e.nt < 1000) { L.push([e.nid]); continue; } e.ns = s; e.nt = t; L.push([e.nid, e.t, q, f, e.gnd ? 1 : 0, e.cid ?? null, e.pl || null, e.cave ? 1 : 0]); }
    for (const s of ext.m.tribu.souls) if (s.R && !['camp', 'hide', 'dead', 'dying', 'net'].includes(s.st)) { const f = {}; for (const k of TPOSE) if (Math.abs(s[k]) > 0.004) f[k] = r2(s[k]); T.push([s.i, s.id, [r2(s.x), r2(s.y), r2(s.z), r2(s.yaw), Math.round(s.hp)], f]); }
    for (const e of ext.m.mer.betes.list) if (e.pres && !e.net && e.st !== 'repos' && !e.mort) B.push([e.i, [r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), Math.round(e.hp)], e.st, BPOSE.map((k) => r2(+e[k] || 0))]);
    this.envoi({ t: 'e', l: L, ...(T.length || this.eT ? { s: T } : {}), ...(B.length ? { b: B } : {}) }); this.eT = T.length;
  }
  betes(m, j) {
    const { life, ext } = this.C, t = performance.now(), loin = (this.idx ??= new Map()); loin.clear(); for (const e of life.list) if (e.net === j.id) loin.set(e.nid, e); const vus = new Set();
    for (const [n, id, q, f, gnd, cid, pl, cave] of m.l || []) { vus.add(n); let e = loin.get(n); if (!q) { if (e) e.nvu = t; continue; } if (!e) { if (!this.C.SPECIES[id] || id === undefined || life.dying.some((d) => d.nid === n)) continue; if (life.list.some((d) => d.nid === n)) continue; try { e = life.spawn(id, q[0], q[2], q[1]); } catch { continue; } e.net = j.id; e.nid = n; e.yaw = q[3]; e.nb = {}; } e.nvu = t; e.cid = cid ?? undefined; e.pl = pl || undefined; e.cave = !!cave; e.gnd = !!gnd; e.hp = q[4]; e.nq = q; e.nf = f; e.at = -1; }
    for (const [n, e] of loin) if (!vus.has(n)) life.remove(e);
    if (m.s) { const ici = new Set(); for (const [i, id, q, f] of m.s) { const s = ext.m.tribu.souls[i], cle = j.id + i; ici.add(cle); if (!s || s.id !== id) continue; let g = this.tribu.get(cle); if (!g) { g = { i, j: j.id, id, R: makeRig(id), n: s.n, r: s.r, h: s.h, max: s.max, fx: s.fx, mat: 'flesh', foe: 1, x: q[0], y: q[1], z: q[2], yaw: q[3], sd: s.sd, hurt: 0 }; for (const k of TPOSE) g[k] ??= 0; g.hit = (dmg, dx, dz) => { g.hurt = 0.28; this.envoi({ t: 'eh', a: g.j, i, k: 'tribu', dmg: r2(dmg), dx: r2(dx), dz: r2(dz) }); }; ext.m.tribu.root.add(g.R.root); this.tribu.set(cle, g); } g.q = q; g.f = f; g.hp = q[4]; g.t = t; this.ranger(s); } for (const [k, g] of this.tribu) if (g.j === j.id && !ici.has(k)) { this.effacerTribu(g); this.tribu.delete(k); } }
    for (const [i, q, st, v] of m.b || []) { const e = ext.m.mer.betes.list[i]; if (!e || e.mort || (e.st !== 'repos' && !e.net && this.moi < j.id)) continue; if (!e.net && ext.m.mer.betes.prise === e) continue; e.net = j.id; e.nvu = t; e.nq = q; e.hp = q[4]; e.st = st; if (e.k === 'pieuvre') ext.m.mer.betes.montre(e, true); BPOSE.forEach((k, n) => (e[k] = v[n])); }
  }
  /** L'habitant n° i est en chasse chez un autre joueur : il ne peut pas etre aussi dans mon buisson. */
  ranger(s, jours = 0.02) { if (s.st !== 'hide' && s.st !== 'camp' && s.st !== 'dead') return; if (s.R) { freeRig(s.R); s.R = null; } if (s.bush) { s.bush.in = null; s.bush = null; } s.st = 'dead'; s.back = Math.max(s.back || 0, this.C.ext.m.tribu.now() + jours); }
  effacerTribu(g) { if (g.R) freeRig(g.R); g.R = null; }
  touche(m) { // un joueur frappe une bete que je fais vivre
    const { life, ext, hitLife } = this.C, dmg = clamp(+m.dmg || 0, 0, 200), d = { x: +m.dx || 0, y: 0, z: +m.dz || 0 }; if (m.don) { const q = m.don; if (!this.C.SPECIES[q.t] || life.list.some((e) => e.nid === q.n && !e.net)) return; const vieux = life.list.find((e) => e.nid === q.n); if (vieux) life.remove(vieux); const e = life.spawn(q.t, q.x, q.z, q.y); e.nid = q.n; e.hp = q.hp; if (q.cid !== null) e.cid = q.cid; if (q.rad) e.rad = q.rad; if (q.pl) e.pl = q.pl; return; }
    this.par = m.de; try { if (m.k === 'tribu') { const s = ext.m.tribu.souls[m.i]; if (s?.R && s.st !== 'dying') s.hit(dmg, d.x, d.z); } else if (m.k === 'mer') { const e = ext.m.mer.betes.list[m.i]; if (e && !e.net) e.hit(dmg, d.x, d.z); } else { const e = life.list.find((q) => q.nid === m.n && !q.net); if (e) hitLife(e, dmg, d); } } finally { this.par = null; }
  }
  /** Une bete de la tribu ou de la mer meurt chez moi ; le butin et l'index vont a celui qui a porte le coup. */
  tue(k, i, jours) { if (this.on) this.envoi({ t: 'ed', k, i, by: this.par || null, j: jours }); return this.par; }
  mort(m) {
    const { life, ext, caught, SPECIES, G } = this.C, moi = m.by === this.moi;
    if (m.k === 'tribu') { const cle = m.de + m.i, g = this.tribu.get(cle), s = ext.m.tribu.souls[m.i]; if (s) this.ranger(s, clamp(+m.j || 1, 0, 4)); if (g) { this.C.burst(g.x, g.y + 0.6, g.z, 0xfff2d0, 16, 2.6); this.effacerTribu(g); this.tribu.delete(cle); } if (moi && s) caught(s.id); return; }
    if (m.k === 'mer') { const B = ext.m.mer.betes, e = B.list[m.i]; if (!e) return; e.net = null; e.st = 'repos'; e.mort = 420; e.root.visible = false; this.C.burst(e.x, e.y + e.h * 0.5, e.z, e.fx, 22, 2.4, 0.1); B.trie(); if (moi) { caught(e.k); for (const [id, a, b, c] of e.sp.drops) if (Math.random() <= c) G.give(id, a + Math.floor(Math.random() * (b - a + 1))); } return; }
    if (m.vie) { Object.assign(life.golem, m.vie.golem || {}); Object.assign(life.host, m.vie.host || {}); } const e = life.list.find((q) => q.nid === m.n); if (!e) return; const pl = e.pl; e.pl = undefined; this.taire(() => life.hit(e, 1e9, +m.dx || 0, +m.dz || 0)); e.pl = pl; if (moi && SPECIES[e.t]) caught(e.t);
  }

  // ---------- chaque image
  update(dt) {
    if (!this.on) return; const { C } = this, G = this.G, p = G.player, { life, builds, drops, canoes, ext, camera, scene } = C, t = performance.now(); this.menu.cadre?.(dt);
    if (this.attend && t - this.attend.t > 3000) this.attend = null;
    // les autres joueurs
    const feux = []; for (const j of this.joueurs.values()) { if (!j.vu) continue; const b = j.b, x0 = j.x, z0 = j.z, k = 1 - Math.exp(-dt * 11); j.x += (b.x - j.x) * k; j.y += (b.y - j.y) * k; j.z += (b.z - j.z) * k; j.yaw += wrap(b.yaw - j.yaw) * k; j.pitch = damp(j.pitch, b.pitch, 11, dt); const i = 1 / Math.max(dt, 1e-3); j.vx = damp(j.vx, (j.x - x0) * i, 8, dt); j.vz = damp(j.vz, (j.z - z0) * i, 8, dt); j.a.maj(dt, j, camera.position); if (!j.dead && !j.dive && (j.tient === 'torch' || j.tient === 'lantern')) feux.push(j); }
    feux.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); this.lumieres.forEach((l, i) => { const j = feux[i]; l.intensity = j ? 22 * (0.12 + 0.88 * Math.max(G.night, C.env.cave || 0)) : 0; if (j) l.position.set(j.x - Math.sin(j.yaw) * 0.5, j.y + 1.7, j.z - Math.cos(j.yaw) * 0.5); });
    // betes des autres
    for (const e of [...life.list]) { if (!e.net) continue; if (t - e.nvu > 4000) { life.remove(e); continue; } if (!e.nq) continue; const k = 1 - Math.exp(-dt * 10), [x, y, z, yaw] = e.nq; if (Math.hypot(x - e.x, z - e.z) > 9) { e.x = x; e.y = y; e.z = z; } e.x += (x - e.x) * k; e.y += (y - e.y) * k; e.z += (z - e.z) * k; e.yaw += wrap(yaw - e.yaw) * k; const w0 = e.w; for (const c of POSE) { if (c === 'tp' || c === 'tr') continue; const v = e.nf[c] ?? 0; if (e[c] === undefined && !v) continue; if (c === 'ph') { let d = v - (e.ph || 0); d -= Math.round(d / 64) * 64; e.ph = Math.abs(d) > 4 ? v : e.ph + d * k; } else if (c === 'hurt') { e.hurt = Math.max(v > 0.2 ? v : 0, e.hurt - dt); } else e[c] = (+e[c] || 0) + (v - (+e[c] || 0)) * k; } if (w0 < 0.45 && e.w >= 0.45) life.cry(e, 0.9); const D = Math.hypot(e.x - p.x, e.z - p.z); if (D < 20 && !life.seen.has(e.t) && !(e.bury > 0.5) && !G.dead && (-Math.sin(p.yaw) * (e.x - p.x) - Math.cos(p.yaw) * (e.z - p.z)) / D > 0.72) { life.seen.add(e.t); life.onSee?.(e.t); } life.place(e, dt); }
    for (const g of this.tribu.values()) { const k = 1 - Math.exp(-dt * 10); g.x += (g.q[0] - g.x) * k; g.y += (g.q[1] - g.y) * k; g.z += (g.q[2] - g.z) * k; g.yaw += wrap(g.q[3] - g.yaw) * k; g.hurt = Math.max(0, g.hurt - dt); for (const c of TPOSE) { const v = g.f[c] || 0; if (c === 'ph') { let d = v - g.ph; d -= Math.round(d / 64) * 64; g.ph += d * k; } else if (c !== 'hurt') g[c] += (v - g[c]) * k; } if (t - g.t > 4000) { this.effacerTribu(g); this.tribu.delete(g.j + g.i); continue; } const R = g.R, h = g.hurt / 0.28; pose(R, g, ext.m.tribu.T); R.root.position.set(g.x, g.y, g.z); R.root.rotation.set(0, g.yaw, 0); R.mat.emissive.setRGB(0.6 * h, 0.07 * h, 0.05 * h); }
    for (const e of ext.m.mer.betes.list) if (e.net) { if (t - e.nvu > 1500) { e.net = null; ext.m.mer.betes.go(e, 'fuite'); if (e.k !== 'pieuvre') ext.m.mer.betes.go(e, 'repos'); continue; } const k = 1 - Math.exp(-dt * 10); e.x += (e.nq[0] - e.x) * k; e.y += (e.nq[1] - e.y) * k; e.z += (e.nq[2] - e.z) * k; e.yaw += wrap(e.nq[3] - e.yaw) * k; }
    for (let i = this.lances.length - 1; i >= 0; i--) { const s = this.lances[i]; s.t -= dt; if (!s.fin) { const sp = Math.hypot(s.vx, s.vy, s.vz) || 1, d = { x: s.vx / sp, y: s.vy / sp, z: s.vz / sp }, l = C.rockRay(s, d, sp * dt + 0.05); if (l < sp * dt) { s.fin = true; s.x += d.x * l; s.y += d.y * l; s.z += d.z * l; s.t = Math.min(s.t, 2.5); } else { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vy -= 9.8 * dt; s.m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, new THREE.Vector3(d.x, d.y, d.z)); } } s.m.position.set(s.x, s.y, s.z); if (s.t <= 0) { scene.remove(s.m); this.lances.splice(i, 1); } }
    for (const b of canoes.list) if (b.but && b !== G.ride) { const k = 1 - Math.exp(-dt * 8), c = b.but; b.x += (c.x - b.x) * k; b.z += (c.z - b.z) * k; b.yaw += wrap(c.yaw - b.yaw) * k; b.v = b.w = b.kx = b.kz = 0; if (Math.hypot(c.x - b.x, c.z - b.z) < 0.01) b.but = null; }
    // objets accordes par le serveur : dans le sac, ou reposes si le sac est plein
    if (this.miens) for (const b of this.miens) { if (b.gone) this.miens.delete(b); else if (!b.suck) { this.miens.delete(b); b.mien = false; b.nid = this.nid(); b.demoi = true; b.pose = false; this.envoi({ t: 'd+', d: [this.objet(b)] }); } }
    if (this.lien.etat !== 'ouvert' || !this.compte) return;
    if ((this.t10 -= dt) < 0) { this.t10 = 0.1; const f = (p.swim ? 1 : 0) | (p.dive ? 2 : 0) | (p.sneak ? 4 : 0) | (p.ground ? 8 : 0) | (p.inCave ? 16 : 0) | (G.dead ? 32 : 0) | (ext.m.mer.mis ? 64 : 0) | (G.mode === 'sleep' ? 128 : 0), v = [r2(p.x), r2(p.y), r2(p.z), r2(wrap(p.yaw)), r2(p.pitch), G.inv[G.sel]?.id || null, f, G.ride?.nid || null, Math.round(p.hp), this.geste || 0, this.gesteK || null], s = v.join(); if (s !== this.pv || t - this.pt > 2000) { this.pv = s; this.pt = t; this.envoi({ t: 'p', v }); }
      const r = G.ride; if (r?.nid) { this.quai = r; if ((this.rb = !this.rb)) this.envoi({ t: 'c=', n: r.nid, ...this.bateau(r) }); } else if (this.quai) { if (canoes.list.includes(this.quai)) this.envoi({ t: 'c=', n: this.quai.nid, ...this.bateau(this.quai) }); this.quai = null; } }
    if ((this.t6 -= dt) < 0) { this.t6 = 0.15; this.envoyerBetes(); }
    if ((this.tb -= dt) < 0) { this.tb = 0.2; for (const b of builds.list) { const o = this.ombre.get(b.nid); if (!o) continue; const v = {}; if (b.hp < o.hp) v.hp = b.hp; if (b.open !== o.open) v.open = !!b.open; if ((b.crop || 0) < (o.crop || 0) - 0.05 || (b.crop > 0 && !o.crop)) v.crop = b.crop; if ((b.w ?? 1) < (o.w ?? 1) - 0.5) v.w = b.w; o.hp = b.hp; o.open = b.open; o.crop = b.crop; o.w = b.w; for (const _ in v) { this.envoi({ t: 'b=', n: b.nid, v }); break; } }
      for (const b of drops.list) if (b.demoi && b.sleep && !b.suck && !b.mien && (!b.pose || Math.hypot(b.x - b.pose[0], b.y - b.pose[1], b.z - b.pose[2]) > 0.03)) { b.pose = [b.x, b.y, b.z]; this.envoi({ t: 'd=', n: b.nid, x: r3(b.x), y: r3(b.y), z: r3(b.z), q: [r3(b.qx), r3(b.qy), r3(b.qz), r3(b.qw)] }); } }
    if ((this.t1 -= dt) < 0) { this.t1 = 1; if (this.aulit && G.mode !== 'sleep') { this.aulit = false; this.envoi({ t: 'dodo', on: false }); } for (const k in G.stats.did) if (PARTAGE.test(k) && !this.did.has(k)) { this.did.add(k); this.envoi({ t: 'did', k }); } const s = ext.m.volcan.save(), n = ILES_VOLCAN(s); if (n > this.vol) { this.vol = n; this.envoi({ t: 'volcan', s }); } }
    if ((this.t5 -= dt) < 0) { this.t5 = 12; this.envoi({ t: 'meteo', s: ext.m.meteo.save() }); }
  }
  cibles() { return this.on ? [...this.tribu.values()] : null; }
  reperes() { const L = []; for (const j of this.joueurs.values()) if (j.vu && !j.dead) L.push([j.x, j.z, 'x', nom160(j.nom), j.c]); return L; }
}
