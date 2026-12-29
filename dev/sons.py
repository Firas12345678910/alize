# Fabrique src/sfx/*.ogg + manifest.json depuis les telechargements bruts : python -I dev/sons.py <dossier brut> <dossier alize>
# Recette : nom -> liste de variantes ; variante = liste de couches (fichier, debut, fin, options) mixees.
import sys, os, json, glob, subprocess, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly
from fractions import Fraction
RAW, OUT = sys.argv[1], os.path.join(sys.argv[2], 'src', 'sfx'); SR = 48000; USED = {}
K, KR, KI = 'kenney/impact-sounds/Audio/', 'kenney/rpg-audio/Audio/', 'kenney/interface-sounds/Audio/'
CR, C2, RP, BF, WM, S1, S2, WA = 'oga/80_cc0_creature_sfx/', 'oga/80_cc0_creture_sfx_2/', 'oga/80_cc0_rpg_sfx/', 'oga/75_cc0_breaking_falling_hit_sfx/bfh1_', 'oga/100_cc0_metal_and_wood_sfx/', 'oga/100_cc0_sfx/', 'oga/100_cc0_sfx_2/sfx100v2_', 'oga/40_cc0_water_splash_slime_sfx/'
FA, SH = 'oga/fantozzis_footsteps_grasssand_stone/Fantozzi-footsteps/flac/Fantozzi-', 'oga/42_snow_and_gravel_footsteps/Corsica_S-Walking_in_Snow/Corsica_S-Walking_on_snow_covered_gravel_'
fs = lambda i: f'freesound/{i}.mp3'
cache = {}
def load(f):
    if f not in cache:
        p = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(RAW, f), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True); x = np.frombuffer(p.stdout, np.float32).astype(float)
        if len(x) < 200: raise SystemExit('illisible ' + f)
        cache[f] = x
    return cache[f]
def filt(x, hp=0, lp=0, o=2):
    if hp: x = sosfilt(butter(o, hp, 'hp', fs=SR, output='sos'), x)
    if lp: x = sosfilt(butter(o, lp, 'lp', fs=SR, output='sos'), x)
    return x
def env(x, w=.004): n = int(w * SR); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def onsets(x, gap=.25, thr=.18):  # attaques nettes, triees dans le temps
    e = env(x); t = e.max() * thr; o = []; last = -9e9; up = e > t
    for i in np.flatnonzero(up[1:] & ~up[:-1]):
        if i - last > gap * SR: o.append(i)
        last = i
    return o
def layer(f, a=0, b=None, hp=0, lp=0, rate=1, g=1, at=0, hit=None, dur=None, gap=.25, thr=.18, fi=.002, fo=.03, rev=False, norm=True):
    USED.setdefault(f, set()); x = load(f)
    if hit is not None: o = onsets(filt(x, max(hp, 60)), gap, thr); i = o[hit]; x = x[max(0, i - int(.006 * SR)):i + int(dur * SR)]
    else: x = x[int(a * SR):int(b * SR) if b else None]
    x = filt(x.copy(), hp, lp)
    if rev: x = x[::-1]
    if rate != 1: q = Fraction(rate).limit_denominator(60); x = resample_poly(x, q.denominator, q.numerator)
    n, m = int(fi * SR), int(min(fo, len(x) / SR * .6) * SR)
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    if norm: x = x / (env(x, .02).max() + 1e-9)
    return np.concatenate([np.zeros(int(at * SR)), x * g])
def mix(ls):
    n = max(map(len, ls)); y = np.zeros(n)
    for l in ls: y[:len(l)] += l
    return y
def trim(x, head=-34, tail=-46):
    e = env(x); m = e.max(); a = np.flatnonzero(e > m * 10 ** (head / 20))[0]; b = np.flatnonzero(e > m * 10 ** (tail / 20))[-1]; a = max(0, a - int(.004 * SR)); y = x[a:b + int(.02 * SR)].copy(); k = min(len(y) // 3, int(.012 * SR)); y[-k:] *= np.linspace(1, 0, k); f = int(.0015 * SR); y[:f] *= np.linspace(0, 1, f); return y
def kw(x):  # ponderation proche de la sensation d'intensite
    y = filt(x, hp=90); return y + .55 * filt(y, hp=1800)
def loud(x, w=.1): n = int(w * SR); y = kw(np.pad(x, (n, n))); return 10 * np.log10(np.convolve(y * y, np.ones(n) / n, 'valid').max() + 1e-12)
def limit(x, ceil=.84):
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = np.minimum(1, ceil / (abs(x) + 1e-9)); n = int(.004 * SR); return np.clip(x * uniform_filter1d(minimum_filter1d(g, 2 * n), n), -ceil, ceil)
def norm(x, target=-16):
    g = 10 ** ((target - loud(x)) / 20); g = min(g, .84 * 10 ** (9 / 20) / abs(x).max()); return limit(x * g)
def save(name, x, br):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', br, '-vbr', 'on', '-application', 'audio', '-frame_duration', '20', os.path.join(OUT, name + '.ogg')], input=x.astype(np.float32).tobytes(), capture_output=True)
    if p.returncode: raise SystemExit(name + p.stderr.decode())
def loop(ls, a, b, cf=2.5):  # raccord en fondu a puissance constante, marges .1 s de part et d'autre
    y = 0; L = int((b - a) * SR); c = int(cf * SR)
    for f, o, kwargs in ls:
        USED.setdefault(f, set()); g = kwargs.pop('g', 1); src = load(f); dc = kwargs.pop('dc', 0); x = filt(src, **kwargs, o=2)
        x = x[int(o * SR):]
        if dc: x = limit(x, np.percentile(abs(x), 99.8) * 1.3)  # rabote les clics d'enregistrement
        if len(x) < L + c:  # source plus courte : on la reboucle elle-meme
            k = int(min(1.5, len(x) / SR / 4) * SR); t = np.linspace(0, np.pi / 2, k); z = x.copy()
            while len(z) < L + c: z = np.concatenate([z[:-k], z[-k:] * np.cos(t) + x[:k] * np.sin(t), x[k:]])
            x = z
        x = x[:L + c].copy(); t = np.linspace(0, np.pi / 2, c); x[:c] = x[:c] * np.sin(t) + x[L:L + c] * np.cos(t); x = x[:L]
        y = y + g * x / (np.sqrt((kw(x) ** 2).mean()) + 1e-9)
    r = np.sqrt((kw(y) ** 2).mean()); y = y * 10 ** (-23 / 20) / r; pad = int(.1 * SR); y = np.concatenate([y[-pad:], y, y[:pad]]); return limit(y), .1, .1 + L / SR
def note(f0, d, at, g, src=fs(691805), base=0):  # kalimba transposee
    return layer(src, 0, 2.3, rate=f0 / base, g=g, at=at, fo=.5, hp=150)
def pitch(f):
    x = load(f)[int(.05 * SR):int(1.05 * SR)]; X = abs(np.fft.rfft(x * np.hanning(len(x)))); return np.fft.rfftfreq(len(x), 1 / SR)[X.argmax()]
P = layer
def recipes():
    kb = pitch(fs(691805)); print('kalimba', round(kb, 1), 'Hz'); N = lambda n: kb * 2 ** (n / 12)
    seq = lambda ns: [note(N(n), 2, t, g, base=kb) for n, t, g in ns]
    return {
    # nom : (gain, options, variantes)   options : r portee, d distance de reference, m voix max, p variation de hauteur, ui
    'step_sand': (.26, {'m': 2}, [[P(fs(725875), hit=i, dur=.25, gap=.2, thr=.12, hp=70, fo=.1)] for i in (1, 3, 5, 7, 9)]),
    'step_grass': (.33, {'m': 2}, [[P(f'{K}footstep_grass_00{i}.ogg', 0, .25), P(f'oga/different_steps_on_wood_stone_leaves_gravel_and_mud/leaves0{1 + i % 2}.ogg', 0, .3, g=.35, hp=300, rate=1 + i * .04, fo=.12)] for i in range(5)]),
    'step_wood': (.3, {'m': 2}, [[P(f'{K}footstep_wood_00{i}.ogg', g=.8), P(f'{S2}footstep_wood_0{1 + i % 4}.ogg', g=.8, hp=120, rate=1 + (i // 4) * .1)] for i in range(5)]),
    'step_stone': (.3, {'m': 2}, [[P(f'{FA}Stone{s}.flac', 0, .3, hp=60, fo=.12), P(f'{K}footstep_concrete_00{i}.ogg', g=.6)] for i, s in enumerate(('L1', 'L2', 'L3', 'R1', 'R2'))]),
    'step_snow': (.3, {'m': 2}, [[P(f'{SH}0{i}.flac', hp=90, fo=.08)] for i in (1, 2, 3, 5, 7)]),
    'step_water': (.32, {'m': 2}, [[P(fs(861369), hit=i, dur=.48, gap=.2, thr=.16, hp=90, fo=.15)] for i in (1, 2, 4, 5)]),
    'splash': (.6, {'r': 60}, [[P(WA + 'splash_08.ogg'), P(WA + 'bubble_01.ogg', g=.35, at=.12)], [P(WA + 'splash_13.ogg'), P(WA + 'bubble_03.ogg', g=.3, at=.1)], [P(WA + 'splash_04.ogg', .15), P(WA + 'splash_08.ogg', g=.6, rate=.85)]]),
    'swim': (.36, {'m': 2}, [[P(fs(576593), a, b, hp=80, fi=.08, fo=.5)] for a, b in ((27.3, 29.1), (30.7, 32.3), (36.5, 38.2), (52.1, 53.9))]),
    'dive': (.75, {'r': 60}, [[P(fs(637823), .5, 3, hp=50, fo=1.2), P(WA + 'bubble_01.ogg', g=.3, at=.35)], [P('oga/ocean_splash/cannon_miss_0.ogg', hp=60, lp=5000), P(fs(637823), .5, 2.4, hp=50, fo=1, g=.8, rate=.9), P(WA + 'bubble_02.ogg', g=.3, at=.4)]]),
    'swing': (.3, {'m': 3}, [[P(f'oga/swishes_sound_pack/swishes/swish-{i}.wav', rate=.8, hp=150), P(fs(463763), hit=j, dur=.4, gap=.4, thr=.1, g=.35, hp=300, fo=.15)] for i, j in ((1, 0), (4, 3), (5, 4), (7, 6))]),
    'chop': (.72, {'r': 60}, [[P(fs(753925), hit=i, dur=.35, gap=.4, thr=.25, hp=95, fo=.15)] for i in (0, 1, 2, 4, 5)]),
    'rock': (.9, {'r': 60}, [[P(fs(855629), hit=i, dur=.4, gap=.6, thr=.12, hp=70, fo=.15), P('oga/impact/qubodupImpact/qubodupImpactStone.flac', g=.5, rate=.86 + .06 * j, hp=60), P(RP + ('stones_04.ogg', 'stones_01.ogg')[j % 2], g=.28, at=.045, rate=.9 + .05 * j)] for j, i in enumerate((0, 1, 2, 3, 5))]),
    'tink': (.46, {}, [[P(f'{K}impactMetal_light_00{i}.ogg', g=.8), P(fs(855629), hit=i + 4, dur=.25, gap=.6, thr=.12, hp=500, g=.5)] for i in (0, 2, 3)]),
    'crack': (.75, {'r': 80, 'd': 6}, [[P(fs(494071), .38, 2.0, hp=70, fo=.4)], [P(fs(494071), .9, 2.2, hp=70, fo=.4, rate=.88), P(WM + 'wood_breaking_01.ogg', g=.8)]]),
    'treefall': (1, {'r': 110, 'd': 9, 'm': 3}, [[P(fs(139952), .7, 3.6, hp=45, fo=1.2)], [P(fs(494071), 4.2, 7, hp=40, fo=1.4), P(WM + 'wood_falling_01.ogg', g=.35, at=.15, rate=.75)]]),
    'thud': (.5, {'m': 4, 'd': 3}, [[P(f'{K}impactPlank_medium_00{i}.ogg', 0, .3, fo=.15, rate=.95), P(f'{K}impactSoft_medium_00{i}.ogg', g=.6)] for i in range(4)]),
    'pop': (.5, {'p': .08, 'm': 4}, [[P(S1 + 'plop_01.ogg', hp=150, g=.8), P(KI + 'drop_003.ogg', g=.55, rate=.8)], [P(S1 + 'plop_02.ogg', .08, hp=150), P(KI + 'drop_002.ogg', g=.45, rate=.75)], [P(S1 + 'plop_01.ogg', hp=150, rate=1.18, g=.8), P(KI + 'drop_004.ogg', g=.5, rate=.85)]]),
    'craft': (.5, {}, [[P(WM + 'wood_hammer_01.ogg'), P(WM + 'wood_hammer_02.ogg', at=.17), P(WM + 'wood_hit_04.ogg', at=.34, g=.8)], [P(WM + 'wood_hammer_02.ogg', rate=1.06), P(WM + 'wood_hammer_01.ogg', at=.16, rate=.95), P(WM + 'tools_01.ogg', at=.3, g=.5)], [P(WM + 'hammer_01.ogg', g=.7), P(WM + 'wood_hammer_01.ogg', at=.19), P(WM + 'wood_hit_01.ogg', at=.36)]]),
    'place': (.55, {}, [[P(WM + 'wood_slam_01.ogg'), P(K + 'impactWood_medium_000.ogg', g=.6)], [P(WM + 'wood_hit_05.ogg', .04), P(K + 'impactPlank_medium_001.ogg', 0, .4, g=.7)], [P(WM + 'wood_hit_04.ogg'), P(K + 'impactPlank_medium_002.ogg', 0, .4, g=.7)]]),
    'eat': (.42, {'m': 2}, [[P(fs(723609), a, b, hp=120, fo=.08)] for a, b in ((.55, 1.15), (1.95, 2.75), (3.45, 4.15))]),
    'drink': (.45, {'m': 2}, [[P(fs(772532), 2.6, 3.0, hp=110, fo=.08), P(fs(772532), 3.85, 4.2, hp=110, at=.42, fo=.08), P(WA + 'bubble_02.ogg', g=.25, at=.1)], [P(fs(772532), 3.85, 4.2, hp=110, fo=.08), P(fs(772532), 2.6, 3.0, hp=110, at=.4, fo=.08, rate=1.08), P(WA + 'bubble_02.ogg', g=.25, at=.5, rate=1.1)]]),
    'hurt': (.5, {'p': .04, 'm': 2}, [[P(fs(610998), a, a + .5, hp=90, fo=.28)] for a in (1.05, 4.85, 12.65, 19.25)]),
    'hit': (.62, {}, [[P(f'{K}impactPunch_medium_00{i}.ogg'), P(f'oga/impact/qubodupImpact/qubodupImpactMeat0{1 + i % 2}.flac', 0, .3, g=.4, hp=120, rate=1 + .08 * (i // 2), fo=.15)] for i in range(4)]),
    'ui': (.27, {'ui': 1, 'p': .02, 'm': 3}, [[P(KI + 'select_001.ogg', g=.5), P(WM + 'wood_hit_05.ogg', .04, .2, rate=1.5)], [P(KI + 'select_002.ogg', g=.5), P(WM + 'wood_hit_05.ogg', .04, .2, rate=1.4)]]),
    'no': (.26, {'ui': 1, 'p': 0, 'm': 1}, [[P(K + 'impactWood_medium_001.ogg', rate=.9), P(K + 'impactWood_medium_001.ogg', rate=.72, at=.12)]]),
    'door': (.5, {}, [[P(KR + 'creak3.ogg', g=.35), P(KR + 'doorClose_4.ogg', .07, at=.12)], [P(KR + 'creak1.ogg', g=.3), P(KR + 'doorClose_1.ogg', at=.1)], [P(KR + 'doorOpen_1.ogg', .02, .5, fo=.2), P(KR + 'creak3.ogg', at=.25, g=.3, rate=.9)]]),
    'quest': (.5, {'ui': 1, 'p': 0, 'm': 1}, [seq([(0, 0, .8), (4, .13, .8), (7, .26, .85), (12, .42, 1), (16, .44, .4)])]),
    'break': (.66, {'r': 60}, [[P(WM + 'wood_breaking_01.ogg'), P('oga/breaking_rock/rock_break_0.ogg', g=.55)], [P(WM + 'wood_breaking_02.ogg'), P(BF + 'rock_breaking_01.ogg', g=.8), P('oga/impact/qubodupImpact/qubodupImpactWood.flac', g=.6)], [P('oga/breaking_rock/rock_break_0.ogg', rate=.88), P(RP + 'stones_02.ogg', .2, g=.5, at=.05), P(BF + 'wood_breaking_03.ogg', g=.5)]]),
    'throw': (.42, {}, [[P(fs(463763), hit=i, dur=.55, gap=.4, thr=.1, hp=120, fi=.03, fo=.2)] for i in (1, 2, 5)]),
    'spear_hit': (.58, {}, [[P(KR + 'chop.ogg', .035, rate=.9), P('oga/impact/qubodupImpact/qubodupImpactMeat02.flac', 0, .3, g=.6, fo=.15)], [P(KR + 'chop.ogg', .035, rate=1.08), P('oga/impact/qubodupImpact/qubodupImpactMeat01.flac', 0, .3, g=.6, fo=.15)], [P(K + 'impactPunch_medium_002.ogg'), P(KR + 'chop.ogg', .035, g=.7)]]),
    'fish_flop': (.48, {}, [[P(fs(846430), hit=i, dur=d, gap=.05, thr=.3, hp=110, fo=.08)] for i, d in ((8, .5), (14, .42), (20, .6))]),
    'explode': (1.35, {'r': 220, 'd': 16, 'm': 3}, [[P('oga/explosions_4/explosion1_0.ogg', 0, 3.2, fo=1.8), P('oga/muffled_distant_explosion/NenadSimic - Muffled Distant Explosion.wav', 0, 2.5, g=.9, fo=1.5, hp=35)], [P('oga/chunky_explosion/Chunky Explosion.mp3', 0, 3.2, fo=1.8, hp=35), P('oga/explosions_4/explosion3.ogg', g=.6, fo=.8)]]),
    'fuse': (.36, {'p': .02, 'm': 3, 'd': 3}, [[P(fs(45650), .3, 3.6, hp=350, fi=.05, fo=.4)]]),
    'bat': (.4, {'r': 40}, [[P(f'oga/bat_screeches/flac/bat_0{i}.flac', a, b, hp=1200, rate=.85, fo=.1)] for i, a, b in ((1, .1, 1), (2, 0, .8), (3, 0, 1.3))]),
    'spider': (.5, {'r': 40}, [[P(fs(467700), a, b, hp=250, fo=.12), P(CR + c, g=.45, hp=300, rate=.8, at=.1)] for a, b, c in ((.3, 1.05, 'bug_04.ogg'), (1.1, 1.9, 'bug_03.ogg'), (2.1, 2.95, 'bug_02.ogg'))]),
    'snake': (.45, {'r': 35}, [[P(fs(553374), .3, 1.7, hp=900, fi=.1, fo=.6)], [P(fs(268580), 11.9, 13.4, hp=2500, fi=.1, fo=.7, rate=.8)], [P(fs(540162), .8, 2.3, hp=1500, fi=.08, fo=.5, rate=.85), P(fs(553374), .6, 1.6, hp=900, fi=.2, fo=.6, g=.5)]]),
    'wolf': (.62, {'r': 55, 'd': 5}, [[P('oga/dog_snarl_grunt_grumble/dog/dog-growl.flac', rate=.84, hp=60)], [P('oga/dog_snarl_grunt_grumble/dog/dog-snarl.flac', rate=.86, hp=60)], [P(fs(122183), 9.85, 10.75, rate=.88, hp=70, fo=.2)], [P('oga/dog_snarl_grunt_grumble/dog/dog-grumble.flac', rate=.8, hp=60)]]),
    'howl': (.55, {'r': 180, 'd': 26, 'm': 2, 'p': .05}, [[P('nps/nri-WolfDENA.mp3', .15, 6.8, hp=260, lp=5000, fi=.08, fo=2.2)]]),
    'boar': (.6, {'r': 45, 'd': 5}, [[P('oga/boar_0/boar_0.ogg', rate=.9, hp=70)], [P(fs(652361), hit=2, dur=.55, gap=.3, thr=.2, hp=90, rate=.85, fo=.15)], [P(fs(652361), 27.2, 27.85, hp=90, rate=.85, fo=.15)], [P(fs(421734), .75, 1.2, hp=110, rate=.8, fo=.12)]]),
    'goat': (.5, {'r': 60, 'd': 5}, [[P(fs(581240), .35, 1.15, hp=150, fo=.1)], [P(fs(677220), 0, 1.0, hp=250, fo=.25)], [P(fs(842964), 9.5, 10.6, hp=300, fo=.25)], [P(fs(842964), 13.8, 14.9, hp=300, fo=.25)]]),
    'bird': (.38, {'r': 60, 'd': 5}, [[P('nps/nri-StellerJay2.mp3', a, b, hp=900, fi=.01, fo=.08)] for a, b in ((.25, .68), (.8, 1.2), (1.4, 2.35), (2.5, 2.95))]),
    'gull': (.36, {'r': 90, 'd': 9, 'm': 2}, [[P(f'oga/solo_seagull_sound_effects/Seagull Ambient {i}.wav', hp=900, fi=.04, fo=.25)] for i in (3, 4, 5, 6)]),
    'crab': (.4, {'r': 30}, [[P(fs(770031), a, b, hp=250, fo=.08)] for a, b in ((.72, 1.4), (1.75, 2.4), (8.3, 9.1))]),
    'shark': (.75, {'r': 60, 'd': 6}, [[P(fs(371150), 1.9, 3.2, hp=45, fi=.15, fo=.5), P('oga/silent_beast_growls4/silent_beast_growl_1.mp3', .2, .92, g=.5, at=.25, hp=60, rate=.8, fo=.2)], [P(fs(371150), 5.6, 7, hp=45, fi=.15, fo=.5), P('oga/animal_or_beast_sounds/Beast or Animal/Growl 2.wav', .2, 1.6, g=.4, at=.2, hp=60, rate=.9, fo=.5)]]),
    'golem': (.8, {'r': 70, 'd': 7}, [[P(fs(846434), a, b, hp=45, fi=.03, fo=.3, rate=.85), P(BF + r, g=.6, at=.1, rate=.7), P(C2 + 'roar_05.ogg', .15, g=.45, rate=.62, hp=45, fo=.4)] for a, b, r in ((3.4, 4.5, 'rock_falling_01.ogg'), (4.8, 5.9, 'rock_falling_03.ogg'), (5.9, 7, 'rock_breaking_02.ogg'))]),
    'scorpion': (.45, {'r': 35}, [[P(fs(761559), a, b, hp=400, rate=.8, fo=.1), P(CR + c, g=.6, rate=.75, hp=250, at=.05)] for a, b, c in ((.25, .8, 'bug_04.ogg'), (.95, 1.45, 'bug_01.ogg'), (1.8, 2.5, 'bug_03.ogg'))]),
    'salamander': (.55, {'r': 45}, [[P(CR + 'monster_01.ogg', hp=120, rate=.85), P('oga/catching_fire/flame_0.ogg', g=.6, at=.1)], [P(C2 + 'monster_16.ogg', hp=120, rate=.8), P('oga/catching_fire/flame_0.ogg', g=.6, at=.05, rate=.85)], [P(CR + 'monster_02.ogg', hp=120, rate=.75), P('oga/flare_ignition/ignition.flac', .2, .9, g=.5, hp=150, fo=.3)]]),
    'wisp': (.36, {'r': 45}, [[P(fs(880767), .3, 2.3, hp=500, fi=.15, fo=1, rate=.75)], [P(fs(880767), .9, 2.9, hp=500, fi=.15, fo=1, rate=.6)]]),
    'discover': (.5, {'ui': 1, 'p': 0, 'm': 1}, [seq([(-5, 0, .8), (2, .11, .8), (7, .22, 1), (14, .36, .7)]) + [P(fs(880767), .3, 2.8, g=.22, at=.2, fo=1.4, hp=1000)]]),
    'paddle': (.42, {'m': 2}, [[P(fs(576593), a, b, hp=70, fi=.05, fo=.5), P(fs(249707), c, c + .4, g=.45, hp=70, fo=.2)] for a, b, c in ((3.3, 4.8, 16.93), (10.2, 11.7, 18.75), (20.8, 22.4, 20.62))]),
    'bubble': (.34, {'p': .1}, [[P('oga/bubble_sound_effects/bubbles-single1.wav')], [P('oga/bubble_sound_effects/bubbles-single2.wav')], [P(WA + 'bubble_01.ogg')], [P(WA + 'bubble_02.ogg')]]),
    }
LOOPS = {  # nom : (gain, options, couches, debut, fin)
    'amb_waves': (.62, {}, [(fs(702928), 18, {'hp': 60, 'dc': 1})], 0, 22),
    'amb_wind': (.6, {}, [(fs(423800), 4, {'hp': 90, 'lp': 9000, 'dc': 1}), ('oga/wind1/wind3.wav', 5, {'g': .5, 'hp': 90})], 0, 16),
    'amb_cold': (.55, {}, [(fs(638434), 0, {'hp': 80})], 0, 15),
    'amb_jungle': (.5, {}, [(fs(636071), 30, {'hp': 1100, 'dc': 1}), (fs(871475), 11, {'g': .75, 'hp': 700, 'lp': 11000, 'dc': 1})], 0, 22),
    'amb_night': (.5, {}, [(fs(648470), 5, {'hp': 1200}), ('oga/crickets_ambient_noise_loopable/crickets_1.mp3', 0, {'g': .5, 'hp': 1500})], 0, 14),
    'amb_frogs': (.36, {}, [('nps/nri-GreenTreeFrogEvergladesNP.mp3', .05, {'hp': 500}), ('nps/yell-ChorusFrogs.mp3', 10, {'g': .45, 'hp': 900})], 0, 15),
    'amb_cave': (.6, {'wet': 1}, [('oga/dripping_water_loop/atmosbasement.mp3_.flac', 0, {'hp': 500}), (fs(234554), 5, {'g': .7, 'hp': 300}), ('oga/wind_whoosh_loop/wind woosh loop.ogg', 0, {'g': .8, 'lp': 700, 'hp': 60})], 0, 18),
    'amb_under': (.75, {'dry': 1}, [(fs(504641), 2, {'hp': 45}), (fs(852478), 5, {'g': .5, 'lp': 2500})], 0, 14),
    'amb_volcano': (.75, {}, [(fs(663040), 15.5, {'hp': 38}), (fs(474850), 0, {'g': .5, 'hp': 60})], 0, 21),
    'amb_fire': (.8, {}, [(fs(813328), 2, {'hp': 110}), ('oga/fire_crackling/fire-1.wav', 0, {'g': .55, 'hp': 700})], 0, 11),
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); only = set(sys.argv[3:]); man = {'sounds': {}, 'loops': {}}; tot = 0; src = {}
    for name, (g, opt, vs) in recipes().items():
        man['sounds'][name] = {'n': len(vs), 'g': g, **opt}
        for i, ls in enumerate(vs):
            x = norm(trim(mix(ls))); save(f'{name}_{i + 1}', x, '56k'); s = os.path.getsize(os.path.join(OUT, f'{name}_{i + 1}.ogg')); tot += s
            print(f'{name}_{i + 1:<3} {len(x) / SR:5.2f}s  crete {20 * np.log10(abs(x).max()):5.1f}  niveau {loud(x):6.1f}  {s // 1024} ko')
    for name, (g, opt, ls, a, b) in LOOPS.items():
        x, la, lb = loop(ls, a, b); save(name + '_1', x, '52k'); s = os.path.getsize(os.path.join(OUT, name + '_1.ogg')); tot += s; man['loops'][name] = {'g': g, 'a': round(la, 5), 'b': round(lb, 5), **opt}
        print(f'{name} {len(x) / SR:5.2f}s crete {20 * np.log10(abs(x).max()):5.1f} {s // 1024} ko')
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1); print('TOTAL', tot // 1024, 'ko'); json.dump(sorted(USED), open(os.path.join(RAW, 'utilises.json'), 'w'), indent=1)
