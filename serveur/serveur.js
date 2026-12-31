// Serveur en ligne d'Alize : comptes, amis, mondes partages. Un seul processus garde les mondes ouverts en memoire et les range regulierement.
import http from 'node:http';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Fichiers, Nuage } from './stock.js';
import { Monde, propre } from './monde.js';

const PORT = +process.env.PORT || 8080, LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// FIN : heure de fermeture (secondes depuis 1970, 0 = jamais). Le serveur previent, range tout, puis refuse les connexions.
const FIN = (+process.env.FIN || 0) * 1000, clos = () => FIN > 0 && Date.now() >= FIN;
const avis = () => { const n = Math.max(1, Math.ceil((FIN - Date.now()) / 60000)); return { t: 'info', m: `Le serveur ferme dans ${n} minute${n > 1 ? 's' : ''}. Tout sera sauvegardé` }; };
const LIMITES = { joueurs: 8, mondes: 5, membres: 30, amis: 100 };
const stock = process.env.STOCK === 'firestore' ? await Nuage.ouvrir() : new Fichiers(process.env.DONNEES || './donnees');
const code = (n) => Array.from({ length: n }, () => LETTRES[randomInt(LETTRES.length)]).join(''), hache = (s) => createHash('sha256').update(s).digest('hex');
const nomPropre = (s, max = 16) => (typeof s === 'string' ? s.normalize('NFC').replace(/[^\p{L}\p{N} '_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');

const comptes = new Map(), liens = new Map(), mondes = new Map(), enCours = new Map(), parIP = new Map();
/** Une seule lecture a la fois par fiche. */
async function une(cle, f) { if (enCours.has(cle)) return enCours.get(cle); const p = f().finally(() => enCours.delete(cle)); enCours.set(cle, p); return p; }
async function compte(id) { if (typeof id !== 'string' || !/^[A-Z0-9]{12}$/.test(id)) return null; if (comptes.has(id)) return comptes.get(id); return une('c' + id, async () => { const c = await stock.lire('comptes', id); if (c) comptes.set(id, c); return c; }); }
const garde = (c) => stock.ecrire('comptes', c.id, c);
async function fiche(id) { if (typeof id !== 'string' || !/^[A-Z0-9]{10}$/.test(id)) return null; return mondes.get(id)?.fiche || stock.lire('mondes', id); }
async function monde(id) { if (mondes.has(id)) return mondes.get(id); return une('m' + id, async () => { const f = await stock.lire('mondes', id); if (!f) return null; const m = new Monde(f, await stock.lire('etats', id)); mondes.set(id, m); return m; }); }
const enLigne = (id) => liens.get(id);

/** Ce que voit un joueur de son compte. */
async function vue(c) {
  const qui = async (id) => { const a = await compte(id); if (!a) return null; const l = enLigne(id), m = l?.j?.monde; return { id, nom: a.nom, enLigne: !!l, monde: m && permis(m.fiche, c) ? { id: m.id, nom: m.fiche.nom } : null, joue: !!m }; }, sans = (L) => L.filter(Boolean);
  const L = []; for (const id of c.mondes) { const f = await fiche(id); if (!f) continue; const m = mondes.get(id); L.push({ id, nom: f.nom, aMoi: f.chef === c.id, chef: (await compte(f.chef))?.nom || '', code: f.chef === c.id ? f.code : null, ouvert: f.ouvert, jour: m?.day || f.jour || 1, lieux: f.lieux || 0, ici: m ? [...m.joueurs.values()].map((j) => j.nom) : [], membres: f.chef === c.id ? sans(await Promise.all(f.membres.filter((i) => i !== c.id).map(async (i) => ({ id: i, nom: (await compte(i))?.nom || 'Compte effacé' })))) : [] }); }
  return { t: 'compte', id: c.id, nom: c.nom, code: c.code, amis: sans(await Promise.all(c.amis.map(qui))), demandes: sans(await Promise.all(c.demandes.map(qui))).map(({ id, nom }) => ({ id, nom })), envoyees: sans(await Promise.all(c.envoyees.map(qui))).map(({ id, nom }) => ({ id, nom })), mondes: L };
}
const attente = new Set(); // plusieurs changements a la suite : un seul envoi
function montrer(...ids) { for (const id of ids) { if (!id || attente.has(id) || !enLigne(id)) continue; attente.add(id); setTimeout(async () => { attente.delete(id); const l = enLigne(id), c = await compte(id); if (l && c) l.envoi(await vue(c)); }, 60); } }
const prevenirAmis = (c) => montrer(...c.amis);
const permis = (f, c, codeDonne) => !f.exclus.includes(c.id) && (f.chef === c.id || f.membres.includes(c.id) || (f.invites || []).includes(c.id) || (codeDonne && codeDonne === f.code) || (f.ouvert && comptes.get(f.chef)?.amis.includes(c.id)));

async function rangerSac(j) { if (!j.sac) return; const s = j.sac; j.sac = null; try { await stock.ecrire('sacs', `${j.monde.id}_${j.id}`, s); } catch (e) { j.sac ??= s; console.error('sac', e.message); } }
/** Ecrit ce qui a change : l'etat du monde, sa fiche si besoin, les sacs des joueurs. */
async function ranger(m) {
  await Promise.all([...m.joueurs.values()].map(rangerSac)); if (!m.sale) return; m.sale = false; const f = m.fiche, n = Object.keys(m.did).filter((k) => k.startsWith('lieu_')).length;
  try { await stock.ecrire('etats', m.id, m.etat()); if (f.jour !== m.day || f.lieux !== n || f.change) { f.jour = m.day; f.lieux = n; delete f.change; await stock.ecrire('mondes', m.id, f); } } catch (e) { m.sale = true; console.error('rangement', m.id, e.message); }
}
async function quitter(l) { const j = l.j; if (!j) return; l.j = null; const m = j.monde; m.sortir(j); m.sale = true; await rangerSac(j); await ranger(m); if (!m.joueurs.size && mondes.get(m.id) === m && !m.sale) mondes.delete(m.id); const c = l.compte; if (c) { prevenirAmis(c); montrer(c.id, ...m.fiche.membres); } }
async function fermerMonde(id, motif) { const m = mondes.get(id); if (!m) return; for (const j of [...m.joueurs.values()]) { j.lien.envoi({ t: 'dehors', motif }); await quitter(j.lien); } mondes.delete(id); }

const NON = (m) => { throw Object.assign(new Error(m), { dit: true }); };
const FAIRE = {
  async creer(l, m) {
    const nom = nomPropre(m.nom); if (nom.length < 2) NON('Choisis un nom d’au moins 2 lettres'); const h = Date.now(), L = (parIP.get(l.ip) || []).filter((t) => h - t < 3600e3); if (L.length >= 20) NON('Trop de comptes créés depuis cette connexion. Réessaie plus tard'); L.push(h); parIP.set(l.ip, L);
    let c8; do c8 = code(8); while (await stock.lire('codes', c8)); const cle = randomBytes(24).toString('base64url'), c = { id: code(12), nom, code: c8, cle: hache(cle), amis: [], demandes: [], envoyees: [], bloques: [], mondes: [], le: h }; await stock.ecrire('codes', c8, { id: c.id }); await garde(c); comptes.set(c.id, c); l.envoi({ t: 'cle', id: c.id, cle }); await entrer(l, c); },
  async entrer(l, m) { const c = await compte(m.id), a = Buffer.from(hache(String(m.cle || ''))), b = Buffer.from(c?.cle || hache('')); if (!c || !timingSafeEqual(a, b)) return l.envoi({ t: 'inconnu' }); await entrer(l, c); },
  async renommer(l, m) { const n = nomPropre(m.nom); if (n.length < 2) NON('Choisis un nom d’au moins 2 lettres'); l.compte.nom = n; await garde(l.compte); montrer(l.compte.id); prevenirAmis(l.compte); },
  async supprimer(l) { const c = l.compte; await quitter(l); for (const id of [...c.mondes]) { const f = await fiche(id); if (f?.chef === c.id) await effacerMonde(f); else if (f) { f.membres = f.membres.filter((i) => i !== c.id); await stock.ecrire('mondes', id, f); await stock.effacer('sacs', `${id}_${c.id}`); } } for (const id of [...c.amis, ...c.demandes, ...c.envoyees]) { const a = await compte(id); if (!a) continue; for (const k of ['amis', 'demandes', 'envoyees']) a[k] = a[k].filter((i) => i !== c.id); await garde(a); montrer(id); } await stock.effacer('codes', c.code); await stock.effacer('comptes', c.id); comptes.delete(c.id); liens.delete(c.id); l.compte = null; l.envoi({ t: 'inconnu' }); },

  async ami(l, m) {
    const c = l.compte, k = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), r = k.length === 8 ? await stock.lire('codes', k) : null, a = r && (await compte(r.id)); if (!a || a.bloques.includes(c.id)) NON('Aucun joueur avec ce code'); if (a.id === c.id) NON('C’est ton propre code'); if (c.amis.includes(a.id)) NON(`${a.nom} est déjà ton ami`); if (c.amis.length >= LIMITES.amis || a.demandes.length >= LIMITES.amis) NON('Liste pleine');
    if (c.demandes.includes(a.id)) return FAIRE.repondre(l, { id: a.id, ok: true }); c.bloques = c.bloques.filter((i) => i !== a.id); if (!a.demandes.includes(c.id)) a.demandes.push(c.id); if (!c.envoyees.includes(a.id)) c.envoyees.push(a.id); await Promise.all([garde(a), garde(c)]); montrer(a.id, c.id); enLigne(a.id)?.envoi({ t: 'info', m: `${c.nom} veut devenir ton ami` }); l.envoi({ t: 'info', m: `Demande envoyée à ${a.nom}` }); },
  async repondre(l, m) { const c = l.compte, a = await compte(m.id); if (!a || !c.demandes.includes(a.id)) return; c.demandes = c.demandes.filter((i) => i !== a.id); a.envoyees = a.envoyees.filter((i) => i !== c.id); if (m.ok) { if (!c.amis.includes(a.id)) c.amis.push(a.id); if (!a.amis.includes(c.id)) a.amis.push(c.id); enLigne(a.id)?.envoi({ t: 'info', m: `${c.nom} est maintenant ton ami` }); } await Promise.all([garde(a), garde(c)]); montrer(a.id, c.id); },
  async retirer(l, m) { const c = l.compte, a = await compte(m.id); if (!a) return; for (const k of ['amis', 'envoyees', 'demandes']) { c[k] = c[k].filter((i) => i !== a.id); a[k] = a[k].filter((i) => i !== c.id); } if (m.bloquer && !c.bloques.includes(a.id)) c.bloques.push(a.id); await Promise.all([garde(a), garde(c)]); montrer(a.id, c.id); },

  async mondeCreer(l, m) {
    const c = l.compte; let aMoi = 0; for (const id of c.mondes) if ((await fiche(id))?.chef === c.id) aMoi++; if (aMoi >= LIMITES.mondes) NON(`Tu as déjà ${LIMITES.mondes} mondes. Efface-en un d’abord`); const nom = nomPropre(m.nom, 24) || `Monde de ${c.nom}`, etat = Monde.etatInitial(m.etat); if (!etat) NON('Ce monde est illisible'); let c6; do c6 = code(6); while (await stock.lire('codes', 'M' + c6));
    const f = { id: code(10), nom, chef: c.id, code: c6, ouvert: m.ouvert !== false, membres: [c.id], invites: [], exclus: [], jour: etat.day, le: Date.now() }; await stock.ecrire('codes', 'M' + c6, { id: f.id }); await stock.ecrire('etats', f.id, etat); await stock.ecrire('mondes', f.id, f); if (m.moi) await stock.ecrire('sacs', `${f.id}_${c.id}`, propre(m.moi)); c.mondes.push(f.id); await garde(c); await FAIRE.mondeEntrer(l, { id: f.id }); },
  async mondeEntrer(l, m) {
    const c = l.compte; let id = m.id, cd = null; if (m.code) { cd = String(m.code).toUpperCase().replace(/[^A-Z0-9]/g, ''); id = (await stock.lire('codes', 'M' + cd))?.id; if (!id) NON('Aucun monde avec ce code'); } const f0 = await fiche(id); if (!f0) NON('Ce monde n’existe plus'); await compte(f0.chef); if (!permis(f0, c, cd)) NON('Ce monde est privé : demande une invitation');
    const w = await monde(id); if (l.j?.monde === w && !m.moi) return; await quitter(l); const f = w.fiche; if (w.joueurs.size >= LIMITES.joueurs) NON(`Ce monde est plein (${LIMITES.joueurs} joueurs)`); if (!f.membres.includes(c.id)) { if (f.membres.length >= LIMITES.membres) NON('Ce monde a trop de membres'); f.membres.push(c.id); await stock.ecrire('mondes', id, f); } if (!c.mondes.includes(id)) { c.mondes.push(id); await garde(c); }
    if (!mondes.has(id)) mondes.set(id, w); const cleSac = `${id}_${c.id}`; if (m.moi) await stock.ecrire('sacs', cleSac, propre(m.moi)); const moi = await stock.lire('sacs', cleSac); if (l.ferme) return;
    const pris = new Set([...w.joueurs.values()].map((j) => j.teinte)); let teinte = f.membres.indexOf(c.id) % 8; while (pris.has(teinte)) teinte = (teinte + 1) % 8; const j = { id: c.id, nom: c.nom, teinte, lien: l, monde: w, p: null, dort: false };
    l.envoi({ t: 'monde', id, nom: f.nom, code: f.code, chef: f.chef, moi, teinte, etat: w.etat(), verrous: [...w.verrou], joueurs: [...w.joueurs.values()].map((q) => ({ id: q.id, nom: q.nom, teinte: q.teinte, p: q.p })) }); w.entrer(j); l.j = j; if (FIN && FIN - Date.now() < 600e3) l.envoi(avis()); prevenirAmis(c); montrer(c.id, ...f.membres); },
  async mondeQuitter(l) { await quitter(l); },
  async mondeInviter(l, m) { const c = l.compte, w = l.j?.monde, a = await compte(m.id); if (!w || !a || !c.amis.includes(a.id)) return; if (w.fiche.exclus.includes(a.id)) NON(`${a.nom} a été exclu de ce monde`); if (!w.fiche.invites.includes(a.id)) { w.fiche.invites.push(a.id); w.fiche.change = true; w.sale = true; } const q = enLigne(a.id); if (!q) NON(`${a.nom} n’est pas en ligne`); q.envoi({ t: 'invitation', de: c.nom, id: w.id, nom: w.fiche.nom }); l.envoi({ t: 'info', m: `Invitation envoyée à ${a.nom}` }); },
  async mondeRegler(l, m) { const f = await fiche(m.id); if (f?.chef !== l.compte.id) return; if (typeof m.ouvert === 'boolean') f.ouvert = m.ouvert; const n = nomPropre(m.nom, 24); if (n) f.nom = n; await stock.ecrire('mondes', f.id, f); montrer(...f.membres, ...l.compte.amis); },
  async mondeExclure(l, m) { const f = await fiche(m.id); if (f?.chef !== l.compte.id || m.qui === f.chef || typeof m.qui !== 'string') return; f.membres = f.membres.filter((i) => i !== m.qui); f.invites = f.invites.filter((i) => i !== m.qui); if (!f.exclus.includes(m.qui)) f.exclus.push(m.qui); await stock.effacer('codes', 'M' + f.code); f.code = code(6); await stock.ecrire('codes', 'M' + f.code, { id: f.id }); await stock.ecrire('mondes', f.id, f); const a = await compte(m.qui), q = enLigne(m.qui); if (q?.j?.monde.id === f.id) { q.envoi({ t: 'dehors', motif: 'Le chef de ce monde t’en a exclu' }); await quitter(q); } if (a) { a.mondes = a.mondes.filter((i) => i !== f.id); await garde(a); } montrer(m.qui, l.compte.id); },
  async mondeOublier(l, m) { const c = l.compte, f = await fiche(m.id); if (!f) return; if (l.j?.monde.id === f.id) await quitter(l); if (f.chef === c.id) return effacerMonde(f); f.membres = f.membres.filter((i) => i !== c.id); await stock.ecrire('mondes', f.id, f); await stock.effacer('sacs', `${f.id}_${c.id}`); c.mondes = c.mondes.filter((i) => i !== f.id); await garde(c); montrer(c.id, f.chef); },
  moi(l, m) { const j = l.j; if (!j) return; if (m.coffre) j.monde.action(j, { t: 'fermer', n: m.coffre.n, inv: m.coffre.inv, garde: true }); const s = propre(m.s); if (s) j.sac = s; },
  dit(l, m) { const j = l.j, h = Date.now(); if (!j || typeof m.m !== 'string' || h - (l.dernier || 0) < 700) return; const s = m.m.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 160); if (!s) return; l.dernier = h; for (const q of j.monde.joueurs.values()) if (!q.lien.compte.bloques.includes(j.id)) q.lien.envoi({ t: 'dit', id: j.id, nom: j.nom, m: s }); },
};
async function effacerMonde(f) { await fermerMonde(f.id, 'Ce monde a été effacé'); for (const i of f.membres) { const a = await compte(i); await stock.effacer('sacs', `${f.id}_${i}`); if (a) { a.mondes = a.mondes.filter((x) => x !== f.id); await garde(a); } } await stock.effacer('codes', 'M' + f.code); await stock.effacer('etats', f.id); await stock.effacer('mondes', f.id); montrer(...f.membres); }
async function entrer(l, c) { const vieux = liens.get(c.id); if (vieux && vieux !== l) { vieux.envoi({ t: 'ailleurs' }); await quitter(vieux); vieux.compte = null; vieux.ws.close(4001, 'ailleurs'); } l.compte = c; liens.set(c.id, l); l.envoi(await vue(c)); prevenirAmis(c); }

class Lien {
  constructor(ws, ip) { this.ws = ws; this.ip = ip; this.jetons = 300; this.tj = Date.now(); this.file = Promise.resolve(); this.vivant = true; }
  brut(s) { if (this.ws.readyState === 1 && this.ws.bufferedAmount < 4e6) this.ws.send(s); }
  envoi(o) { this.brut(JSON.stringify(o)); }
  recu(s) {
    const h = Date.now(); this.jetons = Math.min(300, this.jetons + (h - this.tj) * 0.12); this.tj = h; if (--this.jetons < 0) { if (this.jetons < -2000) this.ws.close(4008, 'trop'); return; }
    let m; try { m = JSON.parse(s); } catch { return; } if (!m || typeof m.t !== 'string' || (s.length > 120000 && !['mondeCreer', 'moi', 'mondeEntrer'].includes(m.t))) return; const f = Object.hasOwn(FAIRE, m.t) ? FAIRE[m.t] : null;
    if (!f) { if (this.j) try { this.j.monde.action(this.j, m); } catch (e) { console.error('action', m.t, e.message); } return; }
    if (!this.compte && !['creer', 'entrer'].includes(m.t)) return; if (this.compte && ['creer', 'entrer'].includes(m.t)) return;
    this.file = this.file.then(async () => { if (this.ferme && m.t !== 'moi') return; if (!this.compte && !['creer', 'entrer'].includes(m.t)) return; try { await f(this, m); } catch (e) { if (e.dit) this.envoi({ t: 'non', m: e.message, pour: m.t }); else { console.error(m.t, e); this.envoi({ t: 'non', m: 'Le serveur a eu un problème. Réessaie', pour: m.t }); } } });
  }
  async fin() { this.ferme = true; await this.file; await quitter(this).catch((e) => console.error(e)); if (this.compte && liens.get(this.compte.id) === this) { liens.delete(this.compte.id); prevenirAmis(this.compte); } }
}

const web = http.createServer((q, r) => { r.writeHead(q.url === '/' ? 200 : 404, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(q.url === '/' ? JSON.stringify({ jeu: 'alize', enLigne: liens.size, mondes: mondes.size, ouvert: !clos(), fermeture: FIN ? new Date(FIN).toISOString() : null }) : '{}'); });
const wss = new WebSocketServer({ server: web, maxPayload: 3e6, perMessageDeflate: { threshold: 2048 } });
wss.on('connection', (ws, q) => { const ip = String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',').pop().trim(), l = new Lien(ws, ip); ws.lien = l; if (clos()) { l.envoi({ t: 'ferme' }); return ws.close(4003, 'ferme'); } if (wss.clients.size > 900) return ws.close(1013, 'plein'); ws.on('message', (d, bin) => { if (!bin) l.recu(d.toString()); }); ws.on('pong', () => (l.vivant = true)); ws.on('error', () => {}); ws.on('close', () => l.fin()); });

let avant = Date.now(); setInterval(() => { const h = Date.now(), dt = Math.min(5, (h - avant) / 1000); avant = h; for (const m of mondes.values()) if (m.joueurs.size) m.tic(dt); }, 1000);
setInterval(() => { for (const m of mondes.values()) ranger(m).then(() => { if (!m.joueurs.size && !m.sale && mondes.get(m.id) === m) mondes.delete(m.id); }); }, +process.env.RANGER_MS || 30000);
setInterval(() => { for (const ws of wss.clients) { if (!ws.lien.vivant) { ws.terminate(); continue; } ws.lien.vivant = false; ws.ping(); } const h = Date.now(); for (const [ip, L] of parIP) if (h - L.at(-1) > 3600e3) parIP.delete(ip); }, 25000);
let annonce = Infinity, coupe = false; if (FIN) setInterval(async () => {
  const s = (FIN - Date.now()) / 1000; for (const p of [600, 60]) if (s <= p && s > 0 && annonce > p) { annonce = p; for (const l of liens.values()) l.envoi(avis()); break; }
  if (s > 0 || coupe) return; coupe = true; for (const l of liens.values()) l.envoi({ t: 'ferme' }); await new Promise((r) => setTimeout(r, 1500)); // le temps de recevoir les derniers sacs
  await Promise.all([...mondes.values()].map((m) => { m.sale = true; return ranger(m); })); for (const ws of wss.clients) ws.close(4003, 'ferme'); console.log('Serveur ferme : duree ecoulee');
}, 500);
let fini = false; async function arret() { if (fini) return; fini = true; await Promise.all([...mondes.values()].map((m) => { m.sale = true; return ranger(m); })); for (const ws of wss.clients) ws.close(1012, 'redemarrage'); await new Promise((r) => setTimeout(r, 800)); await Promise.all([...wss.clients].map((ws) => ws.lien.file)); await Promise.all([...mondes.values()].map((m) => { m.sale = true; return ranger(m); })); process.exit(0); }
process.on('SIGTERM', arret); process.on('SIGINT', arret); process.on('unhandledRejection', (e) => console.error('rejet', e));
web.listen(PORT, process.env.HOTE || undefined, () => console.log(`Alizé en ligne, port ${PORT}`));
