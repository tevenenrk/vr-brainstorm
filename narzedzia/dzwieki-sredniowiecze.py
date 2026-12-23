#!/usr/bin/env python3
"""Składa assets/medieval/dzwieki/bitwa.ogg + bitwa.json z nagrań gry 0 A.D. (Wildfire Games, CC BY-SA 3.0).
Użycie: python3 -I narzedzia/dzwieki-sredniowiecze.py <katalog audio z 0 A.D.> assets/medieval/dzwieki
Jeden plik dźwiękowy = jedno pobranie; json mówi, gdzie w nim leży które nagranie (początek i długość w sekundach)."""
import subprocess, sys, glob, json
import numpy as np
R, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
SR = 48000
rng = np.random.default_rng(7)

def wczytaj(f):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', R + f + '.ogg', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(np.float64)
    assert len(x) > 100, f
    return x
def pasmo(x, lo=0, hi=0):                      # łagodny filtr w dziedzinie częstotliwości
    S = np.fft.rfft(x, len(x) + 2048); f = np.fft.rfftfreq(len(x) + 2048, 1 / SR)
    if lo: S *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: S *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(S)[:len(x)]
def utnij(x, prog=0.02, przed=0.004, ogon=0.05, maks=9):
    a = np.nonzero(np.abs(x) > np.abs(x).max() * prog)[0]
    i, j = max(0, a[0] - int(przed * SR)), min(len(x), a[-1] + int(ogon * SR), a[0] + int(maks * SR)); x = x[i:j].copy()
    n = min(len(x) // 2, int(0.03 * SR)); x[-n:] *= np.linspace(1, 0, n); m = min(64, len(x) // 4); x[:m] *= np.linspace(0, 1, m); return x
def poziom(x, cel):                            # wyrównanie głośności (najgłośniejsze 50 ms) z miękkim ograniczeniem szczytów
    w = int(0.05 * SR); e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same').max()); x = x * cel / max(e, 1e-6)
    return np.tanh(x * 1.05) / 1.05 * 0.97
def tempo(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
# pogłos otwartego pola: kilka odległych odbić i krótki szum
ir = rng.standard_normal(int(0.9 * SR)) * np.exp(-np.arange(int(0.9 * SR)) / SR * 6.5) * 0.02; ir = pasmo(ir, 200, 3500)
for t, a in ((0.031, .25), (0.057, .18), (0.093, .14), (0.171, .09)): ir[int(t * SR)] += a
def poglos(x, ile):
    n = len(x) + len(ir); return np.concatenate([x, np.zeros(len(ir))]) + ile * np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:n]

L = lambda wz: [f[len(R):-4] for f in sorted(glob.glob(R + wz + '.ogg'))]
MIECZ = ['attack/weapon/swordhit_' + n for n in '10 10a 11 12 12b 13b 14a 15a 16 16a 17a 18 18a 19'.split()]
TARM = ['attack/impact/shield_metal_%02d' % n for n in (1, 3, 4, 5, 6, 7, 8, 12, 13)]
TARD = ['attack/impact/shield_wood_%02d' % n for n in (1, 3, 5, 6, 9, 11, 13, 14)]
ZGON = ['actor/human/death/male_death_%02d' % n for n in (3, 10, 11, 12, 19, 20, 21, 22, 23, 26, 27, 33, 34, 35, 36, 37, 39)] + ['actor/human/death/death_%d' % n for n in (11, 13, 14, 15, 17, 18)]
JEK = ['actor/human/death/male_death_%02d' % n for n in (2, 5, 6, 15, 18, 28, 30, 32)]
GLOS = L('voice/*/civ/civ_male_attack*') + ['voice/latin/civ/civ_male_fight_1', 'voice/latin/civ/civ_male_go_out_against_1', 'voice/latin/civ/civ_male_march_1']
CIOS = ['attack/weapon/sword_attack_%02d' % n for n in range(1, 16)]; WLO = ['attack/weapon/spear_attack_%02d' % n for n in range(1, 16)]
KON = ['actor/fauna/animal/horse_attack1', 'actor/fauna/animal/horse_attack3', 'actor/fauna/animal/horse_select1']
KONZ = ['actor/fauna/death/death_horse_11', 'actor/fauna/death/death_horse_12', 'actor/fauna/death/death_horse_13']
TETENT = ['actor/mounted/movement/mstep11%d' % n for n in range(4)]
KROK = ['actor/human/movement/hstep_dirt_MN_11', 'actor/human/movement/hstep_dirt_MN_12']; BIEG = ['actor/human/movement/hstep_run_dirt_MN_11']

pula = {}
def z(f):
    if f not in pula: pula[f] = utnij(wczytaj(f))
    return pula[f]
def norm(f, cel): return poziom(z(f), cel)
wybor = lambda l: l[int(rng.integers(len(l)))]

def petla(sek, wpisy, ile_poglosu=0.5):        # miks zapętlony bez szwu: wszystko, co wystaje za koniec, wraca na początek
    n = int(sek * SR); b = np.zeros(n)
    for t, f, g, k, hi in wpisy:
        x = tempo(norm(f, 0.25), k); x = pasmo(x, 60, hi) if hi else x; i = (int(t * SR) + np.arange(len(x))) % n; np.add.at(b, i, x * g)
    p = np.fft.irfft(np.fft.rfft(b) * np.fft.rfft(ir[:n], n), n); return b + p * ile_poglosu
def zgielk(sek, gest, glosy):
    W = []
    for _ in range(int(sek * gest)):
        d = rng.uniform(0.15, 1) ** 1.3; hi = 1800 + 9000 * (1 - d); g = 1.1 - d * 0.85; r = rng.random()
        f = wybor(MIECZ) if r < .42 else wybor(TARM) if r < .6 else wybor(TARD) if r < .76 else wybor(CIOS) if r < .9 else wybor(WLO); W.append((rng.uniform(0, sek), f, g * (0.7 if r < .6 else 1), rng.uniform(.88, 1.12), hi))
    for _ in range(int(sek * glosy)):
        d = rng.uniform(0.3, 1); W.append((rng.uniform(0, sek), wybor(ZGON + JEK + GLOS + GLOS), 1.0 - d * 0.7, rng.uniform(.86, 1.1), 1500 + 5000 * (1 - d)))
    return petla(sek, W, 0.8)
def krzyk_tlumu(sek, ludzi):                   # wielu ludzi krzyczy naraz: narastanie, szczyt i opadanie
    b = np.zeros(int((sek + 2) * SR))
    for _ in range(ludzi):
        t = rng.beta(1.6, 3.2) * sek; x = tempo(norm(wybor(GLOS + ZGON[:12]), 0.25), rng.uniform(.8, 1.08)); x = pasmo(x, 120, rng.uniform(2200, 7000)); i = int(t * SR); m = min(len(x), len(b) - i); b[i:i + m] += x[:m] * rng.uniform(.3, 1)
    return utnij(poglos(b, 0.9), 0.01, ogon=0.2, maks=sek + 1.5)
def marsz(sek, zr, ludzi, takt, brzek):
    W = []; 
    for _ in range(ludzi):
        f = wybor(zr); t = rng.uniform(0, sek); 
        while t < sek * 1.999: W.append((t % sek, f, rng.uniform(.4, 1), rng.uniform(.9, 1.1), rng.uniform(2500, 9000))); t += len(z(f)) / SR
    for _ in range(int(sek * brzek)): W.append((rng.uniform(0, sek), wybor(TARM), rng.uniform(.03, .11), rng.uniform(1.1, 1.5), 7000))
    return petla(sek, W, 0.25)

KLIPY = {}
def dodaj(grupa, lista, cel, **k): KLIPY[grupa] = [poziom(pasmo(utnij(wczytaj(f), k.get('prog', .02), ogon=k.get('ogon', .05), maks=k.get('maks', 9)), k.get('lo', 40), 0), cel) for f in lista]
dodaj('miecz', MIECZ[:12], .2); dodaj('tarczaM', TARM[:7], .2); dodaj('tarczaD', TARD[:7], .22)
dodaj('zamach', CIOS[:9:2], .16, lo=90); dodaj('pchniecie', WLO[:9:2], .16, lo=80)
KLIPY['cialo'] = [poziom(np.pad(a, (0, max(0, len(b) - len(a)))) * 1.4 + np.pad(b, (0, max(0, len(a) - len(b)))), .24) for a, b in ((poziom(utnij(wczytaj('attack/impact/fleshstab_0%d' % (i % 3 + 1))), .2), poziom(utnij(wczytaj('attack/impact/arrow_0%d' % (i + 1)), maks=.35), .13)) for i in range(5))]
dodaj('zgon', ZGON[:20], .22, lo=90); dodaj('jek', JEK, .2, lo=90); dodaj('okrzyk', GLOS[:8], .2, lo=120)
dodaj('luk', ['attack/weapon/bow_attack_%02d' % n for n in (1, 3, 4, 7, 8)], .16, prog=.05, lo=70)
dodaj('swist', ['attack/weapon/arrowfly_0%d' % n for n in (4, 6, 7)], .12, lo=220)
dodaj('grot', ['attack/impact/arrow_dirt_0%d' % n for n in (1, 3, 5, 6, 7)], .15); dodaj('strzala', ['attack/impact/arrow_wood_%02d' % n for n in (1, 5, 9, 13)], .18)
dodaj('kon', KON, .2, lo=80); dodaj('konZgon', KONZ, .22, lo=80); dodaj('parsk', ['actor/fauna/animal/horse_idle2', 'actor/fauna/animal/horse_idle3'], .14, lo=80)
dodaj('katapulta', ['attack/siege/onager_shooting_11'], .24); dodaj('skrzyp', ['attack/siege/onager_moving_11'], .12); dodaj('kamien', ['attack/impact/siegeprojectilehit_0%d' % n for n in (1, 2, 3, 4)], .3, maks=2.4)
dodaj('rog', ['interface/alarm/alarmalert%d' % n for n in (0, 1)], .2)
KLIPY['szarza'] = [poziom(krzyk_tlumu(3.6, 70), .2), poziom(krzyk_tlumu(3.0, 48), .2)]
KLIPY['P_zgielk'] = [poziom(zgielk(17, 11, 3.2), .17)]; KLIPY['P_zgielk2'] = [poziom(zgielk(13, 5, 1.6), .15)]
KLIPY['P_marsz'] = [poziom(marsz(5.2, KROK, 14, 0, 9), .13)]; KLIPY['P_bieg'] = [poziom(marsz(4.1, BIEG, 16, 0, 16), .16)]; KLIPY['P_tetent'] = [poziom(marsz(4.7, TETENT, 12, 0, 6), .2)]
w = wczytaj('ambient/weather/wind_11')[30 * SR:44 * SR]; p = wczytaj('ambient/dayscape/day_temperate_12')[4 * SR:18 * SR]; w = w / np.sqrt((w * w).mean()) * .05 + p / np.sqrt((p * p).mean()) * .012; n = 2 * SR; q = np.linspace(0, 1, n); w[:n] = w[:n] * np.sqrt(q) + w[-n:] * np.sqrt(1 - q); KLIPY['P_wiatr'] = [w[:-n]]

czesci, spis, t = [], {}, 0
for g, l in KLIPY.items():
    spis[g] = []
    for x in l:
        petl = g.startswith('P_'); pad = int(0.04 * SR)
        if petl: x = np.concatenate([x[-pad:], x, x[:pad]])        # zapas na brzegach pętli: kompresja nie zrobi trzasku na łączeniu
        spis[g].append([round((t + (pad if petl else 0)) / SR, 5), round((len(x) - (2 * pad if petl else 0)) / SR, 5)]); czesci += [x, np.zeros(pad)]; t += len(x) + pad
wyn = np.concatenate(czesci).astype(np.float32); print('sekund', len(wyn) / SR, 'szczyt', np.abs(wyn).max(), {g: len(l) for g, l in KLIPY.items()})
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '72k', OUT + 'bitwa.ogg'], input=np.clip(wyn, -1, 1).tobytes(), check=True)
json.dump(spis, open(OUT + 'bitwa.json', 'w'), separators=(',', ':'))
