# Sons de la meteo, ajoutes a src/sfx + manifest.json : python dev/sons_meteo.py <dossier brut> <dossier alize ou atelier>
# Memes outils que dev/sons.py (sources deja telechargees pour la v2, CC0 ou domaine public). A lancer APRES sons.py, qui reecrit le manifeste.
import sys, os, json, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); sys.path += [H, os.path.join(H, '../../../dev')]
import sons as S
P, SR, fs = S.layer, S.SR, S.fs; r = np.random.default_rng(7); TH = 'nps/yell-Thunderandbirds140704.mp3'; EX = 'oga/explosions_4/explosion1_0.ogg'; BG = 'oga/25_cc0_bang_firework_sfx/'
def zap(d):  # gresillement electrique, synthetise : etincelles aleatoires de plus en plus serrees
    n = int(d * SR); x = np.zeros(n); t = np.arange(n) / SR; p = r.random(n) < 900 * (.15 + (t / d) ** 2) / SR; x[p] = r.uniform(-1, 1, p.sum()); x = S.filt(x, hp=1800, lp=11000); buzz = S.filt(np.sign(np.sin(2 * np.pi * 100 * t)) * r.normal(0, 1, n), hp=2500) * .05 * (t / d)
    y = x / abs(x).max() + buzz; f = int(.05 * SR); y[:f] *= np.linspace(0, 1, f); return y
sounds = {
    'thunder': (1.25, {'r': 60, 'd': 14, 'm': 2, 'p': .05}, [
        [P(BG + 'fw_03.ogg', 0, .5, rate=.8, g=.7, hp=200, fo=.3), P(EX, 0, 3.8, rate=.62, hp=32, fo=2.4), P(TH, 13.6, 18.2, hp=30, lp=1400, g=.9, at=.25, fi=.1, fo=1.8)],
        [P(BG + 'shot_01.ogg', rate=.6, g=.6, hp=250), P(BG + 'cannon_02.ogg', rate=.55, hp=35, g=.9), P(EX, 0, 3.8, rate=.7, hp=32, g=.7, at=.09, fo=2.2), P(TH, 24.8, 29, hp=30, lp=1400, at=.2, fi=.1, fo=1.8)]]),
    'thunder_far': (.8, {'r': 60, 'd': 14, 'm': 3, 'p': .1}, [[P(TH, 8.2, 13.4, hp=30, lp=420, fi=1, fo=2)], [P(TH, 147.5, 152.5, hp=30, lp=420, fi=.8, fo=2)]]),
    'zap': (.5, {'r': 55, 'd': 5, 'm': 2, 'p': .05}, [[('x', 1.9)]]),
}
loops = {
    'amb_rain': (.62, {}, [('nps/nri-RainDEPO.mp3', .4, {'hp': 350}), ('oga/40_cc0_water_splash_slime_sfx/loop_rain.ogg', .3, {'g': .8, 'hp': 250, 'lp': 9000})], 0, 12),
    'amb_roof': (.6, {}, [('oga/40_cc0_water_splash_slime_sfx/loop_rain.ogg', .3, {'hp': 90, 'lp': 750}), ('nps/nri-RainDEPO.mp3', .4, {'g': .3, 'hp': 200, 'lp': 1600})], 0, 11),
    'amb_gale': (.95, {}, [('oga/storm_arwen_2022/storm_arwen_2022.flac', 60, {'hp': 45}), (fs(638434), 1, {'g': .55, 'hp': 120, 'lp': 2600})], 0, 14),
    'amb_rough': (.9, {}, [('nps/nri-OceanOlympicNP.mp3', .7, {'hp': 45}), (fs(702928), 30, {'g': .6, 'hp': 60, 'dc': 1})], 0, 14),
    'amb_blow': (.6, {}, [(fs(423800), 20, {'hp': 1300, 'dc': 1}), (fs(638434), 5, {'g': .8, 'hp': 250})], 0, 12),
}
if __name__ == '__main__':
    S.RAW, S.OUT = sys.argv[1], os.path.join(sys.argv[2], 'src', 'sfx'); f = os.path.join(S.OUT, 'manifest.json'); man = json.load(open(f)); tot = 0
    for name, (g, opt, vs) in sounds.items():
        man['sounds'][name] = {'n': len(vs), 'g': g, **opt}
        for i, ls in enumerate(vs):
            x = zap(ls[0][1]) if ls[0][0] == 'x' else S.trim(S.mix(ls)); x = S.norm(x); S.save(f'{name}_{i + 1}', x, '44k'); s = os.path.getsize(os.path.join(S.OUT, f'{name}_{i + 1}.ogg')); tot += s; print(f'{name}_{i + 1} {len(x) / SR:.2f}s niveau {S.loud(x):.1f} {s // 1024} ko')
    for name, (g, opt, ls, a, b) in loops.items():
        x, la, lb = S.loop(ls, a, b); S.save(name + '_1', x, '44k'); s = os.path.getsize(os.path.join(S.OUT, name + '_1.ogg')); tot += s; man['loops'][name] = {'g': g, 'a': round(la, 5), 'b': round(lb, 5), **opt}
        i0, i1 = int(la * SR), int(lb * SR); e = np.sqrt((x ** 2).mean()); print(f'{name} {len(x) / SR:.2f}s {s // 1024} ko raccord {abs(x[i1] - x[i0]) / e:.3f} (pas max {np.abs(np.diff(x)).max() / e:.2f})')
    json.dump(man, open(f, 'w'), indent=1); print('TOTAL ajoute', tot // 1024, 'ko')
