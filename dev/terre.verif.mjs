// node dev/terre.verif.mjs [premiere] [nombre] : verifie des graines sans navigateur
import * as w from '../src/world.js'; import { caves, caveSpots, caveSDF } from '../src/caves.js';
const a = +(process.argv[2] || 1), n = +(process.argv[3] || 30); let bad = 0, tot = 0, max = 0; const shapes = {};
for (let s = a; s < a + n; s++) {
  const t = performance.now(); w.generateWorld(s); const d = performance.now() - t; tot += d; max = Math.max(max, d); const e = w.issues(); if (e.length) bad++; shapes[w.W.shape] = (shapes[w.W.shape] || 0) + 1;
  console.log(s, 'forme', w.W.shape, 'essais', w.W.tries, Math.round(d) + ' ms', caves.map((c) => `${c.id}:${c.rooms.length}s/${Math.round(c.maxD)}m/${(c.mesh.idx.length / 3000).toFixed(1)}k`).join(' '), 'points', caveSpots().length, w.W.tries > 1 ? '(echec: ' + w.W.lastFail + ')' : '', e.join(' ; '));
}
console.log('invalides', bad, '/', n, ' moyenne', Math.round(tot / n), 'ms  max', Math.round(max), 'ms', JSON.stringify(shapes));
let k = 0; const c = caves[0].deep, t = performance.now(); for (let i = 0; i < 1e6; i++) k += caveSDF(c.x + (i % 100) * 0.05, c.y + 1, c.z); console.log('caveSDF', ((performance.now() - t) * 1).toFixed(0), 'ns/appel', k > 1e9);
