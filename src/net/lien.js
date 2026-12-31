// Connexion au serveur : compte garde dans ce navigateur, envois, reconnexion.
import { SERVEUR } from './config.js';
// un seul compte meme si l'adresse du serveur change ; les essais sur ce PC ont le leur
const CLE = 'alize.compte' + (/localhost|127\.0/.test(SERVEUR) ? '.essai' : ''), lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; } };
export class Lien {
  constructor(recu) { this.recu = recu; this.etat = 'ferme'; this.essais = 0; this.voulu = false; this.memoire = lire(); }
  get possible() { return !!SERVEUR; }
  get secours() { return this.memoire ? `${this.memoire.id}.${this.memoire.cle}` : ''; }
  garder(m) { this.memoire = m; try { m ? localStorage.setItem(CLE, JSON.stringify(m)) : localStorage.removeItem(CLE); } catch { /* fenetre privee : le compte dure le temps de la page */ } }
  ouvrir() {
    this.voulu = true; clearTimeout(this.t); if (this.ws && this.ws.readyState < 2) return; this.dire('connexion'); let ws; try { ws = this.ws = new WebSocket(SERVEUR); } catch { return this.rate(); }
    ws.onopen = () => { if (ws !== this.ws) return; this.essais = 0; this.dire('ouvert'); if (this.memoire) this.envoi({ t: 'entrer', ...this.memoire }); else this.recu({ t: 'sanscompte' }); };
    ws.onmessage = (e) => { if (ws !== this.ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'cle') return this.garder({ id: m.id, cle: m.cle }); if (m.t === 'inconnu') { this.garder(null); m = { t: 'sanscompte', perdu: true }; } this.recu(m); };
    ws.onclose = (e) => { if (ws !== this.ws) return; this.ws = null; if (e.code === 4001) { this.voulu = false; this.dire('ailleurs'); return; } if (e.code === 4003) { this.voulu = false; this.dire('clos'); return; } this.rate(e.code === 1012 ? 3000 : 0); };
  }
  rate(min = 0) { if (!this.voulu) return this.dire('ferme'); this.essais++; this.dire('coupe'); this.t = setTimeout(() => this.ouvrir(), Math.max(min, Math.min(15000, 500 * 1.8 ** this.essais))); }
  fermer() { this.voulu = false; clearTimeout(this.t); const w = this.ws; this.ws = null; w?.close(); this.dire('ferme'); }
  dire(e) { this.etat = e; this.recu({ t: '_etat', e }); }
  envoi(o) { if (this.ws?.readyState !== 1) return false; this.ws.send(JSON.stringify(o)); return true; }
}
