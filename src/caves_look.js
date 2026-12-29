// Couleurs et ambiance des grottes : roche de l'ile + caractere de l'archetype.
export const THEMES = { // roche par ile (a ombre, b clair, f sol, acc paillettes, rock objets)
  main: { a: 0x3b4660, b: 0x8493b0, f: 0x6b6e78, acc: 0x2fd6d8, rock: 0xb4bccb }, volcano: { a: 0x2c242e, b: 0x6e5a62, f: 0x443639, acc: 0xff6a1a, rock: 0x5b525c }, desert: { a: 0x8c3a26, b: 0xd98850, f: 0xc98a54, acc: 0xffb52e, rock: 0xc26a42 },
  swamp: { a: 0x2c3a2a, b: 0x66784a, f: 0x4d4430, acc: 0x86ff5a, rock: 0x7c8a68 }, frost: { a: 0x3f6f9e, b: 0xb6e4fb, f: 0xd3ebfa, acc: 0xa8f0ff, rock: 0xbcd6ea },
};
const GEM = { main: [0.62, 0.24, 1], volcano: [1, 0.1, 0.24], desert: [1, 0.6, 0.08], swamp: [0.3, 1, 0.5], frost: [0.25, 0.72, 1] };
const mix = (p, q, k) => { let o = 0; for (const s of [16, 8, 0]) { const a = (p >> s) & 255, b = (q >> s) & 255; o |= Math.round(a + (b - a) * k) << s; } return o; };
// glow : lumiere des lueurs, amb : fond de noir, tag : motif du shader de roche
const KIND = {
  mine: (t) => ({ a: mix(t.a, 0x2a2224, 0.35), b: mix(t.b, 0x8a7f7a, 0.45), f: 0x7d6248, acc: 0, glow: [1, 0.55, 0.2], amb: 0x241d1c, tag: 'SEAM' }),
  laby: (t) => ({ a: mix(t.a, 0x5a4028, 0.45), b: mix(t.b, 0xcaa878, 0.5), f: mix(t.f, 0xa88a60, 0.5), acc: 0, glow: [1, 0.36, 0.2], amb: 0x20160f, tag: 'STRATA' }),
  cath: (t) => ({ a: mix(t.a, 0x4a5068, 0.4), b: mix(t.b, 0xe2dcc8, 0.5), f: mix(t.f, 0x8f8f92, 0.4), acc: 0xcfe4ff, glow: [0.62, 0.78, 1], amb: 0x161c28, tag: 'DRAPE' }),
  gouffre: (t) => ({ a: mix(t.a, 0x1c2438, 0.45), b: mix(t.b, 0x8496b0, 0.6), f: mix(t.f, 0x6a727c, 0.6), acc: 0x5fd8ff, glow: [0.25, 0.8, 0.95], amb: 0x0c1a26, tag: 'STRATA' }),
  tube: () => ({ a: 0x33262c, b: 0x8a6660, f: 0x4a393b, acc: 0xff6a1a, glow: [1, 0.36, 0.08], amb: 0x26100b, tag: 'LAVA' }),
  glace: () => ({ a: 0x2f78b4, b: 0x9ad4ec, f: 0xb4d6e6, acc: 0xe6fbff, glow: [0.38, 0.78, 1], amb: 0x1c4468, tag: 'ICE' }),
  geode: (t, i) => ({ a: mix(t.a, 0x241c34, 0.55), b: mix(t.b, 0x5c4a78, 0.45), f: mix(t.f, 0x4c4460, 0.4), acc: GEM[i], glow: GEM[i], amb: 0x18121f, tag: 'GEM' }),
  lac: (t) => ({ a: mix(t.a, 0x1c4a52, 0.45), b: mix(t.b, 0x7fb0a8, 0.4), f: mix(t.f, 0xb8b090, 0.45), acc: 0x7ffbe8, glow: [0.16, 0.92, 0.82], amb: 0x0b2630, tag: 'WET' }),
  crypte: (t) => ({ a: mix(t.a, 0x5c5046, 0.5), b: mix(t.b, 0xb5a78c, 0.5), f: mix(t.f, 0x857b6c, 0.5), acc: 0, glow: [1, 0.62, 0.24], amb: 0x221a12, tag: 'BRICK' }),
  champ: (t) => ({ a: mix(t.a, 0x33203a, 0.55), b: mix(t.b, 0x765a72, 0.5), f: mix(t.f, 0x46502e, 0.6), acc: 0xff8af0, glow: [0.42, 1, 0.42], glow2: [0.95, 0.35, 0.95], amb: 0x17142a, tag: 'MOSS' }),
  trav: (t) => ({ a: mix(t.a, 0x4a5240, 0.3), b: mix(t.b, 0xb9b894, 0.3), f: mix(t.f, 0x6f8044, 0.4), acc: 0, glow: [0.95, 0.92, 0.7], amb: 0x1c2420, tag: 'MOSS' }),
};
const memo = {}, hex = (c) => (Array.isArray(c) ? ((Math.min(1, c[0]) * 255) << 16) | ((c[1] * 255) << 8) | (c[2] * 255) : c);
export const lookOf = (c) => (memo[c.kind + c.island] ??= (() => { const t = THEMES[c.island] || THEMES.main, k = KIND[c.kind](t, c.island); k.acc = hex(k.acc); k.rock = mix(t.rock, k.b, 0.45); k.key = c.kind + '_' + c.island; k.glow2 ??= k.glow; return k; })());
