// Sauvegardes locales : 3 parties, ecrites a la fois dans localStorage (immediat) et IndexedDB (solide). La plus recente gagne.
const KEY = 'alize.partie.', OLD = 'alize.save.2'; let db = null, ls = true;
export const SLOTS = [1, 2, 3], slots = { 1: null, 2: null, 3: null }; export const state = { ok: false, slot: 0, at: 0 };
const good = (s) => s && typeof s === 'object' && (s.v === 3 || s.v === 4) && Number.isFinite(s.seed) && Array.isArray(s.inv) && s.stats && s.p && Number.isFinite(s.p.x);
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export async function openSaves() {
  try { localStorage.setItem('alize.test', '1'); ls = localStorage.getItem('alize.test') === '1'; localStorage.removeItem('alize.test'); } catch { ls = false; }
  try { const r = indexedDB.open('alize', 1); r.onupgradeneeded = () => r.result.createObjectStore('parties'); db = await Promise.race([req(r), new Promise((_, no) => setTimeout(() => no(new Error('delai')), 1500))]); } catch { db = null; }
  for (const i of SLOTS) { const a = ls ? read(KEY + i) : null; let b = null; if (db) try { b = await req(db.transaction('parties').objectStore('parties').get(i)); } catch { /* illisible */ } const A = good(a) ? a : null, B = good(b) ? b : null; slots[i] = A && B ? (A.t >= B.t ? A : B) : A || B; }
  if (ls && !SLOTS.some((i) => slots[i])) { const o = read(OLD); if (o?.inv && o.stats) slots[1] = convert(o); }
  state.ok = ls || !!db; if (state.ok) navigator.storage?.persist?.().catch(() => {}); return state.ok;
}
export const latest = () => SLOTS.filter((i) => slots[i]).sort((a, b) => slots[b].t - slots[a].t)[0] || 0;
/** Ecrit une partie. Renvoie faux si rien n'a pu etre garde. */
export function writeSave(i, data) {
  data.v = data.v || 4; data.t = Date.now(); const str = JSON.stringify(data); slots[i] = JSON.parse(str); let ok = false; if (ls) try { localStorage.setItem(KEY + i, str); ok = true; } catch { /* plein */ }
  if (db) try { db.transaction('parties', 'readwrite').objectStore('parties').put(slots[i], i); ok = true; } catch { /* fermee */ } state.at = ok ? data.t : 0; state.ok = ok; return ok;
}
export function eraseSave(i) { slots[i] = null; if (ls) try { localStorage.removeItem(KEY + i); } catch { /* idem */ } if (db) try { db.transaction('parties', 'readwrite').objectStore('parties').delete(i); } catch { /* idem */ } }
export function exportSave(i) { if (!slots[i]) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(slots[i])], { type: 'application/json' })); a.download = `Alize-partie-${i}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
/** Lit un fichier de sauvegarde. Renvoie faux si ce n'en est pas un. */
export async function importSave(i, file) { try { const s = JSON.parse(await file.text()); if (!good(s)) return false; return writeSave(i, s); } catch { return false; } }
// partie de la version 2 : le monde a change ; sac, index et savoir-faire sont gardes, les constructions reviennent en caisse
function convert(o) {
  const pack = {}; for (const b of o.b || []) { if (!b.fixed && !['bag', 'boat'].includes(b.type) && !(b.type === 'chest' && !b.own)) pack[b.type] = (pack[b.type] || 0) + 1; for (const s of b.inv || []) if (s && s.d == null && s.id !== 'compass') pack[s.id] = (pack[s.id] || 0) + s.n; }
  for (const c of o.c || []) if (c) pack.canoe = (pack.canoe || 0) + 1; const did = {}; for (const [k, v] of Object.entries(o.stats.did || {})) if (!/^(isle_|cave)/.test(k)) did[k] = v; const got = { ...o.stats.got }; delete got.compass;
  return { v: 3, t: Date.now(), seed: o.seed, old: Object.entries(pack), p: { hp: 100, hunger: Math.max(50, o.p?.hunger || 0), thirst: Math.max(50, o.p?.thirst || 0), x: 0, y: 0, z: 0 }, inv: o.inv.map((s) => (s?.id === 'compass' ? null : s)), sel: 0, stats: { ...o.stats, did, got }, quest: 0, day: o.day || 1, time: 0.36 };
}
