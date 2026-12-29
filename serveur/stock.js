// Rangement des donnees : Firestore en ligne, simples fichiers en local. Chaque fiche est un JSON compresse.
import fs from 'node:fs/promises';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';

const pack = (o) => gzipSync(JSON.stringify(o)), unpack = (b) => JSON.parse(gunzipSync(b));

export class Fichiers {
  constructor(dir) { this.dir = dir; }
  f(c, id) { return path.join(this.dir, c, encodeURIComponent(id) + '.gz'); }
  async lire(c, id) { try { return unpack(await fs.readFile(this.f(c, id))); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  async ecrire(c, id, o) { const f = this.f(c, id), t = f + '.' + Math.random().toString(36).slice(2); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(t, pack(o)); await fs.rename(t, f); }
  async effacer(c, id) { await fs.rm(this.f(c, id), { force: true }); }
}

export class Nuage {
  static async ouvrir() { const { Firestore } = await import('@google-cloud/firestore'); const s = new Nuage(); s.db = new Firestore(); return s; }
  async lire(c, id) { const d = await this.db.collection(c).doc(id).get(); return d.exists ? unpack(d.data().z) : null; }
  async ecrire(c, id, o) { await this.db.collection(c).doc(id).set({ z: pack(o), le: new Date() }); }
  async effacer(c, id) { await this.db.collection(c).doc(id).delete(); }
}
