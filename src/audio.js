// Sons enregistres (domaine public / CC0, voir CREDITS-SONS.md) + musique generative (marimba synthetisee).
// Les fichiers de src/sfx sont produits par dev/sons.py ; ils sont integres en base64, donc aucun fetch.
import MANIFEST from './sfx/manifest.json';
const FILES = import.meta.glob('./sfx/*.ogg', { eager: true, query: '?inline', import: 'default' });

export const SOUNDS = MANIFEST.sounds, LOOPS = MANIFEST.loops;
const ALIAS = { step: 'step_grass', sand: 'step_sand', plank: 'step_wood', fall: 'treefall' }; // noms de la v1
const MAX = 30, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const FIRST = /^(step_|ui|swing|chop|rock|pop|hit|hurt|no_|craft|place|amb_)/; // decodes en premier

const bytes = (uri) => { const s = atob(uri.slice(uri.indexOf(',') + 1)), n = s.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i); return a.buffer; };

export class Sound {
  constructor() {
    this.vol = 0.7; this.music = 0.5; this.next = 0; this.buf = {}; this.failed = []; this.voices = []; this.last = {}; this.when = {}; this.amb = {}; this.fires = []; this.want = {};
    this.tick = 0; this.far = 6; this.L = { x: 0, y: 0, z: 0, yaw: 0 }; this.cave = 0; this.under = false; this.ready = new Promise((r) => (this.done = r));
  }

  // A appeler depuis un geste du joueur. ctx : contexte fourni par les tests (OfflineAudioContext)
  start(ctx) {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume?.()?.catch?.(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!ctx && !AC) return;
    let C; try { C = this.c = ctx || new AC(); } catch { return; }
    const gain = (v, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.comp = C.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.18; this.comp.connect(C.destination);
    this.out = gain(this.vol, this.comp);
    this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.haut = Math.min(20000, C.sampleRate / 2); this.lp.frequency.value = this.haut; this.lp.Q.value = 0.3; this.lp.connect(this.out);
    this.fx = gain(0.8, this.lp); this.world = gain(1, this.lp); // effets / ambiances, etouffes ensemble sous l'eau
    this.fx.channelCount = 2; this.fx.channelCountMode = 'explicit'; const sp = C.createChannelSplitter(2), mg = C.createChannelMerger(2), xl = gain(0.3), xr = gain(0.3); this.fx.connect(sp); sp.connect(xl, 0); sp.connect(xr, 1); xl.connect(mg, 0, 1); xr.connect(mg, 0, 0); mg.connect(this.lp); // un peu de chaque cote dans l'autre oreille
    this.rev = C.createConvolver(); this.rev.normalize = true; this.wet = gain(0, this.lp); this.rev.connect(this.wet); this.send = gain(1); this.wetOn = false;
    this.mus = gain(this.music * 0.35, this.out); const dl = C.createDelay(1), fb = gain(0.35); dl.delayTime.value = 0.42; this.mus.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(this.out);
    if (!ctx) { addEventListener('visibilitychange', () => { if (document.hidden) C.suspend?.()?.catch?.(() => {}); else C.resume?.()?.catch?.(() => {}); }); C.resume?.()?.catch?.(() => {}); }
    this.load();
  }

  // Impulsion de grotte : premiers echos puis queue diffuse de plus en plus sourde
  impulse(d) {
    const C = this.c, r = C.sampleRate, n = (r * d) | 0, b = C.createBuffer(2, n, r);
    for (let k = 0; k < 2; k++) { const a = b.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, f = 0.55 * (1 - t) * (1 - t) + 0.05; y += ((Math.random() * 2 - 1) - y) * f; a[i] = y * Math.pow(1 - t, 3.2) * (i < r * 0.012 ? 0 : 1); } for (const [t, g] of [[0.017, 0.5], [0.029, 0.4], [0.043, 0.3], [0.067, 0.22]]) a[((t + k * 0.004) * r) | 0] += g; }
    return b;
  }

  // Decodage par petits lots : jamais plus d'un fichier converti d'affilee sur le fil principal
  async load() {
    const list = Object.keys(FILES).map((p) => ({ p, k: p.slice(p.lastIndexOf('/') + 1, -4) })).sort((a, b) => FIRST.test(b.k) - FIRST.test(a.k)); let i = 0;
    const one = async () => { while (i < list.length) { const { p, k } = list[i++]; try { const raw = bytes(FILES[p]); this.buf[k] = await new Promise((ok, no) => { const q = this.c.decodeAudioData(raw, ok, no); q?.catch?.(no); }); } catch { this.failed.push(k); } await new Promise((r) => setTimeout(r)); } };
    await Promise.all([one(), one(), one()]); this.rev.buffer = this.impulse(1.5); this.done(this);
  }

  set(v, m) { this.vol = v; this.music = m; if (this.c) { this.out.gain.value = v; this.mus.gain.value = m * 0.35; } }

  // Position et regard du joueur (avant = -sin yaw, -cos yaw)
  listener(x, y, z, yaw) {
    const L = this.L; L.x = x; L.y = y; L.z = z; L.yaw = yaw; if (!this.c) return; const l = this.c.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }

  panner(x, y, z, ref) {
    const p = this.c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3; p.maxDistance = 400;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); return p;
  }

  // o : {x,y,z} position (sinon son du joueur), vol, rate. Renvoie {stop()} ou null ; ne leve jamais d'erreur.
  play(name, o) {
    if (!this.c || this.c.state === 'closed') return null; name = ALIAS[name] || name; const S = SOUNDS[name]; if (!S) return null;
    try {
      const C = this.c, t = C.currentTime, pos = o != null && Number.isFinite(o.x) && Number.isFinite(o.z), L = this.L, y = pos && Number.isFinite(o.y) ? o.y : L.y; let vol = S.g * clamp(o?.vol ?? 1, 0, 3); if (!(vol > 0.0005)) return null;
      let d = 0; const range = S.r || 45; if (pos) { d = Math.hypot(o.x - L.x, y - L.y, o.z - L.z); if (d > range) return null; vol *= clamp((range - d) / (range * 0.25)); }
      if (t - (this.when[name] ?? -9) < 0.028 && t > 0) return null; // meme son deux fois dans la meme image
      let k = (Math.random() * S.n) | 0; if (S.n > 1 && k === this.last[name]) k = (k + 1 + ((Math.random() * (S.n - 1)) | 0)) % S.n; const b = this.buf[name + '_' + (k + 1)]; if (!b) return null; this.last[name] = k; this.when[name] = t;
      let same = 0, old = null; for (const v of this.voices) if (v.name === name && !v.end) { same++; old ||= v; } if (same >= (S.m || 4)) this.cut(old); else if (this.voices.length >= MAX) this.cut(this.voices.find((v) => !v.end) || this.voices[0]);
      const s = C.createBufferSource(); s.buffer = b; s.playbackRate.value = clamp((o?.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (S.p ?? 0.06)), 0.25, 4);
      const g = C.createGain(); g.gain.value = vol * (S.p === 0 ? 1 : 0.9 + Math.random() * 0.2); let e = s, pan = null, f = null;
      if (d > 6) { f = C.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.2; f.frequency.value = Math.max(700, Math.min(19000, this.haut) * Math.exp(-(d - 6) / (range * 0.42))); e.connect(f); e = f; }
      e.connect(g); e = g; if (pos) { pan = this.panner(o.x, y, o.z, S.d || 4); g.connect(pan); e = pan; }
      e.connect(S.ui ? this.out : this.fx); if (!S.ui) e.connect(this.send);
      const v = { name, s, g, end: false }; this.voices.push(v); s.onended = () => { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); v.end = true; for (const q of [s, f, g, pan]) q?.disconnect(); }; s.start(t); return { stop: () => this.cut(v) };
    } catch { return null; }
  }
  cut(v) { if (!v || v.end) return; v.end = true; const t = this.c.currentTime; try { v.g.gain.setTargetAtTime(0, t, 0.012); v.s.stop(t + 0.07); } catch { /* deja fini */ } }

  // Une boucle joue deux fois, decalee et ouverte en stereo ; elle n'existe que tant qu'on l'entend
  loop(key, v, tau = 0.7) {
    const A = LOOPS[key]; if (!A) return; const t = this.c.currentTime; let a = this.amb[key];
    if (!a) { const b = this.buf[key + '_1']; if (v < 0.004 || !b) return; const C = this.c, g = C.createGain(); g.gain.value = 0; g.connect(A.dry ? this.out : this.world); if (A.wet) g.connect(this.send); const len = A.b - A.a, at = Math.random() * len, src = [-0.75, 0.75].map((p, i) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = A.a; s.loopEnd = A.b; let e = s; if (C.createStereoPanner) { e = C.createStereoPanner(); e.pan.value = p; s.connect(e); } e.connect(g); s.start(t, A.a + ((at + i * len * 0.43) % len)); return s; }); a = this.amb[key] = { g, src, v: 0, idle: 0 }; }
    if (Math.abs(v - a.v) > 0.003 || (v === 0 && a.v !== 0)) { a.v = v; a.g.gain.setTargetAtTime(v * A.g, t, tau); }
    if (v < 0.004) { if ((a.idle += 0.1) > 6 * tau + 1) { for (const s of a.src) { s.stop(); s.disconnect(); } a.g.disconnect(); delete this.amb[key]; } } else a.idle = 0;
  }

  // Les 3 feux les plus proches ont chacun leur crepitement, place dans l'espace
  hearth(list, on) {
    const A = LOOPS.amb_fire, b = this.buf.amb_fire_1; if (!A || !b) return; const L = this.L, C = this.c, t = C.currentTime, R = 22, near = [];
    if (on && list) for (const q of list) { const d = Math.hypot(q.x - L.x, q.y - L.y, q.z - L.z); if (d < R) near.push({ q, d }); } if (near.length > 3) { near.sort((a, b) => a.d - b.d); near.length = 3; }
    for (const { q, d } of near) { let f = this.fires.find((f) => Math.abs(f.x - q.x) + Math.abs(f.y - q.y) + Math.abs(f.z - q.z) < 0.6); if (!f) { const s = C.createBufferSource(), g = C.createGain(), p = this.panner(q.x, q.y + 0.4, q.z, 1.8); s.buffer = b; s.loop = true; s.loopStart = A.a; s.loopEnd = A.b; s.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = 0; s.connect(g); g.connect(p); p.connect(this.fx); p.connect(this.send); s.start(t, A.a + Math.random() * (A.b - A.a)); this.fires.push((f = { x: q.x, y: q.y, z: q.z, s, g, p })); } f.seen = this.tick; f.g.gain.setTargetAtTime(A.g * clamp((R - d) / 6), t, 0.25); }
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; if (f.seen === this.tick) continue; this.fires.splice(i, 1); f.g.gain.setTargetAtTime(0, t, 0.12); f.s.stop(t + 0.8); f.s.onended = () => { f.s.disconnect(); f.g.disconnect(); f.p.disconnect(); }; }
  }

  update(dt, e, shoreD, alt) {
    if (!this.c) return; if (typeof e !== 'object' || !e) e = { night: +e || 0, shoreD: shoreD ?? 20, alt: alt ?? 2 }; // ancien appel (dt, nuit, rivage, altitude)
    this.score(dt, clamp(e.night || 0)); this.acc = (this.acc || 0) + dt; if (this.acc < 0.1) return; const step = this.acc; this.acc = 0; this.tick++;
    const t = this.c.currentTime, night = clamp(e.night || 0), day = 1 - night, D = e.shoreD ?? 20, h = Math.max(0, e.alt ?? 2), cave = clamp(+e.cave || 0), air = 1 - cave, under = !!e.under, biome = e.biome || 'main', calm = e.mode === 'pause' || e.mode === 'inv' ? 0.55 : 1;
    const land = clamp((D + 2) / 12), near = D < 0 ? clamp(1 + D / 260, 0.45) : clamp(1 - D / 70), is = (b) => (biome === b ? 1 : 0), w = this.want, dry = under ? 0.35 : 1;
    w.amb_waves = (0.07 + 0.93 * near * near) * clamp(1.15 - h / 40, 0.12) * air * dry;
    w.amb_wind = (0.14 + Math.min(0.5, h * 0.016) + is('desert') * 0.3 + is('sea') * 0.22) * (1 - is('frost')) * air * dry * (0.8 + 0.2 * Math.sin(t * 0.23));
    w.amb_cold = is('frost') * clamp(0.35 + land * 0.5 + h * 0.01) * air * dry;
    w.amb_jungle = clamp((day - 0.25) * 1.6) * land * (is('main') + is('swamp') * 0.45) * air * dry * (1 - 0.85 * (this.storm || 0));
    w.amb_night = clamp((night - 0.35) * 2) * land * (is('main') + is('swamp') * 0.7 + is('desert') * 0.55 + is('volcano') * 0.12) * air * dry;
    w.amb_frogs = is('swamp') * land * (0.3 + 0.7 * night) * air * dry;
    w.amb_volcano = is('volcano') * clamp(0.3 + land * 0.7) * (1 - cave * 0.6) * dry;
    w.amb_cave = cave * (under ? 0.3 : 1); w.amb_under = under ? 1 : 0;
    for (const k in w) this.loop(k, w[k] * calm, k === 'amb_under' ? 0.12 : 0.7);
    this.hearth(e.fires, !under);
    if (under !== this.under) { this.under = under; this.lp.frequency.setTargetAtTime(under ? 480 : this.haut, t, under ? 0.05 : 0.12); }
    if (Math.abs(cave - this.cave) > 0.01) { this.cave = cave; const on = cave > 0.03; if (on !== this.wetOn) { this.wetOn = on; if (on) this.send.connect(this.rev); else this.send.disconnect(); } this.wet.gain.setTargetAtTime(cave * 0.6, t, 0.3); }
    // Cris lointains : mouettes le jour pres du rivage, loups la nuit sur l'ile Blanche
    this.far -= step; if (this.far < 0) { this.far = 9 + Math.random() * 18; if (!under && cave < 0.2 && calm === 1) { const a = Math.random() * 6.283, L = this.L, at = (r, y) => ({ x: L.x + Math.cos(a) * r, y: L.y + y, z: L.z + Math.sin(a) * r }); if (night > 0.6 && is('frost')) this.play('howl', at(55 + Math.random() * 40, 5)); else if (day > 0.5 && !is('frost') && D < 60) this.play('gull', at(18 + Math.random() * 22, 14)); } }
  }

  tone(f, d, { type = 'sine', g = 0.2, to, at = 0, out } = {}) { if (!this.c) return; const C = this.c, t = C.currentTime + at, o = C.createOscillator(), v = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(v).connect(out || this.out); o.start(t); o.stop(t + d + 0.02); }
  // Musique : marimba generative, gamme pentatonique (mineure la nuit)
  score(dt, night) {
    this.next -= dt; if (this.next >= 0 || !(this.music > 0)) return; const S = night > 0.5 ? [220, 261.6, 293.7, 329.6, 392, 440] : [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3]; this.k = Math.max(0, Math.min(S.length - 1, (this.k ?? 2) + ((Math.random() * 5) | 0) - 2)); const f = S[this.k];
    const marimba = (q, at, g) => { this.tone(q, 0.9, { g, at, out: this.mus }); this.tone(q * 4, 0.12, { g: g * 0.3, at, out: this.mus }); }; marimba(f, 0, 0.3); if (Math.random() < 0.4) marimba(S[(this.k + 2) % S.length], 0.21, 0.2); if (Math.random() < 0.25) this.tone(S[0] / 2, 2.4, { g: 0.18, type: 'triangle', out: this.mus }); this.next = [0.42, 0.42, 0.84, 0.84, 1.68, 3.4][(Math.random() * 6) | 0];
  }
}
