# Maluje dodatkowe tekstury wnętrza klubu (tryb „Jeden na wszystkich”); pomocnicze pędzle bierze z arena-tekstury.py.
#   python3 narzedzia/klub-tekstury.py assets/arena   → tex_klub.webp (warstwy jedna pod drugą) i średnie kolory do arena-swiatlo.mjs
import sys, importlib.util, pathlib, numpy as np
from PIL import Image
sp = importlib.util.spec_from_file_location('at', pathlib.Path(__file__).with_name('arena-tekstury.py')); at = importlib.util.module_from_spec(sp); sp.loader.exec_module(at)
S, X, Y, szum, sm, relief, wglebienia, mix, jedn, rozmyj, deski = at.S, at.X, at.Y, at.szum, at.sm, at.relief, at.wglebienia, at.mix, at.jedn, at.rozmyj, at.deski
R = np.random.default_rng(21); at.R = R
NOWE = ['marmur', 'dywan', 'parkiet', 'tapeta', 'plytki', 'skora', 'boazeria', 'butelki', 'obraz', 'obraz2', 'ekran']
def marmur():      # czarny marmur w płytach 1,5 m ze złotymi żyłkami
    c = mix(jedn('2b2b31'), jedn('141418'), sm(-1.4, 1.6, szum(2.7, 1, 60)))
    for k, (kol_, w, s) in enumerate((('8d8a86', .02, .55), ('b79a5a', .012, .75), ('5a5a60', .05, .4))):
        f = szum(2.9, 1, 30); g = np.abs(f + .25 * szum(2.0, 6, 120) - .3 * k); z = np.exp(-(g / (w * 3)) ** 2) * sm(-.6, .9, szum(2.6, 1, 10)); c = mix(c, jedn(kol_), z * s)
    d = np.minimum(np.minimum(X * 2 % 1, 1 - X * 2 % 1), np.minimum(Y * 2 % 1, 1 - Y * 2 % 1)) / 2; return c * (.45 + .55 * sm(.0008, .0022, d))[..., None]
def dywan():      # ciemnoczerwony dywan z geometrycznym wzorem
    u, v = X * 4, Y * 4; a = np.abs((u % 1) - .5); b = np.abs((v % 1) - .5); r = a + b; w = np.zeros((S, S))
    for q, g in ((.46, .018), (.36, .01), (.18, .02)): w = np.maximum(w, 1 - sm(g, g + .008, np.abs(r - q)))
    w = np.maximum(w, 1 - sm(.05, .06, r)); w = np.maximum(w, 1 - sm(.05, .06, 1 - r)); wl = szum(.6, 60, 384); c = mix(jedn('6a1420'), jedn('4b0d18'), sm(-1.5, 1.5, szum(2.4, 2, 50))); c = mix(c, jedn('b58a45'), w * .8); return c * (1 + .1 * wl)[..., None] * (1 - .06 * (np.sin(Y * np.pi * 2 * 128) > 0))[..., None]
def parkiet():      # jodełka
    n = 8; u, v = X * n, Y * n; o = np.zeros((S, S, 3)); L = 4; ix, iy = np.floor(u).astype(int), np.floor(v).astype(int); k = (ix - iy) % (2 * L); poz = k < L
    dl = np.where(poz, (k + u % 1), ((iy - ix - 1) % (2 * L) + v % 1)) / L; sz = np.where(poz, v % 1, u % 1); nr = np.where(poz, iy * 31 + ((ix - k) % n) * 7, ix * 17 + ((iy - (iy - ix - 1) % (2 * L)) % n) * 13) % 97; los = R.random(97)[nr]
    s1, s2 = szum(1.8, 3, 384, ay=.1), szum(1.8, 3, 384, ax=.1); s = np.where(poz, s2, s1); c = mix(jedn('8c5a34'), jedn('5a3720'), np.clip(.45 + s * .2 + (los - .5) * .8, 0, 1)); d = np.minimum(np.minimum(sz, 1 - sz), np.minimum(dl, 1 - dl) * L); e = sm(.012, .04, d); return c * ((.4 + .6 * e) * relief(e * 2 + s * .25, .12))[..., None]
def tapeta():      # ciemna tapeta z ornamentem
    def orn(x, y):
        x = (x % 1) - .5; y = (y % 1) - .5; r = np.hypot(x * 1.25, y); f = np.arctan2(y, x); p = .3 + .1 * np.cos(4 * f) + .05 * np.cos(8 * f); q = 1 - sm(.0, .02, np.abs(r - p) - .012); q = np.maximum(q, 1 - sm(0, .02, np.abs(r - p * .55) - .01)); q = np.maximum(q, 1 - sm(.05, .07, r)); return np.maximum(q, (1 - sm(.0, .02, np.abs(np.abs(x) - .02 - .1 * np.sin(np.abs(y) * 9)) - .008)) * (np.abs(y) > .3))
    w = np.maximum(orn(X * 3, Y * 2), orn(X * 3 + .5, Y * 2 + .5)); c = mix(jedn('8f8a86'), jedn('76716e'), sm(-1.5, 1.5, szum(2.2, 2, 80))); c = mix(c, jedn('d8c79a'), w * .75); return c * (relief(w * 2 + szum(.8, 60, 384) * .1, .1))[..., None]
def plytki():      # białe płytki kuchenne 15 × 15 cm
    n = 8; i, j = np.floor(X * n).astype(int), np.floor(Y * n).astype(int); d = np.minimum(np.minimum(X * n % 1, 1 - X * n % 1), np.minimum(Y * n % 1, 1 - Y * n % 1)) / n; e = sm(.002, .0045, d); los = R.random((n, n))[j, i]; c = mix(jedn('e6e8e4'), jedn('cfd4d0'), los * .8 + .12 * szum(2.4, 1, 30)); c = mix(c, jedn('8a7d5c'), sm(1.5, 3, szum(2.4, 2, 120)) * .4)
    return mix(jedn('77786f'), c, e) * (relief(e * 2.4, .16))[..., None]
def skora():      # pikowana skóra z guzikami
    n = 5; u, v = X * n, Y * n; a, b = (u + v) % 1, (u - v) % 1; d = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); h = np.sqrt(np.clip(d * 2, 0, 1)); c = mix(jedn('b9b2ae'), jedn('8f8885'), sm(-1.5, 1.5, szum(1.4, 40, 384))); g = np.hypot(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); o = c * (relief(rozmyj(h, 2) * 30, .13) * (.45 + .55 * h) * (1 + .03 * szum(1, 80, 384)))[..., None]; return mix(o, jedn('6b6360'), 1 - sm(.05, .07, g))
def boazeria():      # ciemne drewniane płyciny
    c = deski(3, '7a4a2c', '55311d'); n = 2; x, y = X * n % 1, Y; r = np.minimum(np.minimum(x, 1 - x) / n, np.minimum(y, 1 - y)); h = sm(.045, .06, r) - sm(.075, .1, r) * .7; s = szum(1.8, 3, 384, ay=.08); c = mix(jedn('74472b'), jedn('4d2c1a'), np.clip(.45 + s * .22, 0, 1)); return c * (relief(h * 9, .16) * (1 - .4 * np.exp(-((r - .05) / .008) ** 2)))[..., None]
def butelki():      # podświetlony regał baru: cztery półki butelek
    o = mix(jedn('ffd9a0'), jedn('8a4a24'), np.clip(np.abs(((Y * 4) % 1) - .15) * 1.25, 0, 1)); pal = ['2f6a3a', 'a8601c', 'd8c890', '5a1a1a', '274a78', '8a3a10', 'c8a040', '3a2a18', '74a8a0']; Q = np.random.default_rng(9)
    for k in range(4):
        y1 = (k + 1) / 4 - .02; x = .012
        while x < .975:
            w = Q.uniform(.02, .034); h = Q.uniform(.13, .185); xc = x + w / 2; t = (y1 - Y) / h; pr = np.where(t < .62, w / 2, np.where(t < .76, w / 2 * (1 - (t - .62) / .14 * .66), w / 2 * .34)); m = (np.abs(X - xc) < pr) & (t > 0) & (t < 1); f = (X - xc) / np.maximum(pr, 1e-4); kol_ = pal[Q.integers(len(pal))]; c = jedn(kol_) * (1.45 - .9 * np.abs(f + .25))[..., None]; et = (t > .18) & (t < .46); c = np.where(et[..., None], jedn(['e8e0c8', '1a1a1a', 'b02020', 'e0c060'][Q.integers(4)]) * (1 - .45 * np.abs(f))[..., None], c); c = np.where((t > .9)[..., None], jedn('c0a050'), c); o = np.where(m[..., None], c, o); x += w + Q.uniform(.004, .02)
        o = np.where(((Y >= y1) & (Y < y1 + .02))[..., None], jedn('4a2a16') * 1.1, o)
    r = np.minimum(X, 1 - X); return np.where((r < .008)[..., None], jedn('4a2a16'), o)
def rama(o, kol_='a8843c'):
    r = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); h = np.sin(np.clip(r / .06, 0, 1) * np.pi); return np.where((r < .06)[..., None], jedn(kol_) * (relief(h * 14, .15))[..., None], o * sm(.06, .075, r)[..., None])
def obraz():      # miasto nocą nad wodą
    o = mix(jedn('1a1030'), jedn('d0603a'), sm(.0, .62, Y)); Q = np.random.default_rng(4); x = 0
    while x < 1: w = Q.uniform(.04, .1); h = Q.uniform(.1, .38); m = (X > x) & (X < x + w) & (Y > .62 - h) & (Y < .62); okn = ((X * 60 % 1) > .45) & ((Y * 60 % 1) > .5) & ((np.floor(X * 60) * 7 + np.floor(Y * 60) * 3) % 5 < 2); o = np.where(m[..., None], np.where(okn[..., None], jedn('ffd070'), jedn('140e22')), o); x += w
    od = o[::-1][np.clip((np.arange(S) + int(S * .24)), 0, S - 1)]; f = sm(.62, .625, Y); o = mix(o, od * .55, f); return rama(o * (1 + .07 * szum(1.4, 20, 300))[..., None])
def obraz2():      # abstrakcja: plamy i kreski
    o = jedn('d8cfc0') * 1.0
    for k, c in enumerate(('b02a24', '1d2a44', 'd8a030', '202020', '3a7a78')): o = mix(o, jedn(c), sm(.75 + .12 * k, .8 + .12 * k, szum(3.2, 1, 12) + .25 * szum(1.8, 8, 200)))
    return rama(o * (1 + .09 * szum(1.2, 30, 300))[..., None], '2a2624')
def ekran():      # monitory ochrony: dziewięć podglądów
    o = np.zeros((S, S, 3)); u, v = X * 3, Y * 3; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u % 1, v % 1; L = R.random((3, 3))[j, i]; g = .25 + .4 * (b > .5 + .15 * L) * (.6 + .4 * np.sin((a - .5) / np.maximum(b - .3, .1) * 9 + L * 9)) + .2 * (np.abs(a - .3 - .4 * L) < .06) * (b > .35) * (b < .85); o = np.stack([g * .55, g * .95, g * .85], -1); o *= (.85 + .15 * np.sin(Y * np.pi * 2 * 140))[..., None]; r = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); return np.where((r < .045)[..., None], jedn('101014'), o)
if __name__ == '__main__':
    L = [np.clip(globals()[n](), 0, 1) for n in NOWE]; print({n: [round(float(v), 3) for v in (a ** 2.2).mean((0, 1))] for n, a in zip(NOWE, L)})
    Image.fromarray((np.concatenate(L) * 255 + .5).astype(np.uint8)).save(sys.argv[1] + '/tex_klub.webp', quality=82, method=5)
    if len(sys.argv) > 2: o = Image.new('RGB', (1500, 600)); [o.paste(Image.fromarray((a * 255).astype(np.uint8)).resize((298, 298) if 0 else (248, 248)), ((k % 6) * 250, k // 6 * 250)) for k, a in enumerate(L)]; o.save(sys.argv[2])
