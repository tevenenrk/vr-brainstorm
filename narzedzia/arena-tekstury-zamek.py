# Maluje tekstury zamkowego dziedzińca do trybu „Pojedynek na miecze” (wszystko liczone, bez zdjęć).
#   python3 narzedzia/arena-tekstury-zamek.py assets/arena
# Wynik: tex_zamek.webp (warstwy jedna pod drugą) i średnie barwy warstw do narzedzia/arena-swiatlo.mjs.
import sys, os, importlib.util, numpy as np
from PIL import Image
s = importlib.util.spec_from_file_location('t', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'arena-tekstury.py')); T = importlib.util.module_from_spec(s); s.loader.exec_module(T)
S, X, Y = T.S, T.X, T.Y; szum, sm, relief, wglebienia, mix, jedn, rozmyj, zacieki, pekniecia = T.szum, T.sm, T.relief, T.wglebienia, T.mix, T.jedn, T.rozmyj, T.zacieki, T.pekniecia
T.R = R = np.random.default_rng(41)
WARSTWY = ['mur', 'ciosy', 'plyty', 'gont', 'belki', 'sloma', 'wrota', 'choragiew', 'choragiew2', 'okno_zam', 'plecionka']

def warstwy_kamienia(wys, szer, fuga, chrop, a, b, c3, zapr, nier=.0016):
    # mur w rzędach o różnej wysokości; w każdym rzędzie kamienie innej długości
    hs = R.uniform(wys[0], wys[1], 60); n = int(np.argmin(np.abs(np.cumsum(hs) - 1))) + 1; hs = hs[:n] / hs[:n].sum(); y0 = np.concatenate([[0], np.cumsum(hs)]); d = np.zeros((S, S)); los = np.zeros((S, S)); los2 = np.zeros((S, S)); fal = szum(2.4, 3, 60) * nier
    yy = (Y + fal) % 1; xx0 = (X + szum(2.4, 3, 60) * nier) % 1; r = np.clip(np.searchsorted(y0, yy.ravel(), 'right') - 1, 0, n - 1).reshape(S, S)
    for i in range(n):
        m = r == i; ws = R.uniform(szer[0], szer[1], 60); k = max(2, int(np.argmin(np.abs(np.cumsum(ws) - 1))) + 1); ws = ws[:k] / ws[:k].sum(); x0 = np.concatenate([[0], np.cumsum(ws)]); u = (xx0 + R.random()) % 1; c = np.clip(np.searchsorted(x0, u.ravel(), 'right') - 1, 0, k - 1).reshape(S, S); dx = np.minimum(u - x0[c], x0[c + 1] - u); dy = np.minimum(yy - y0[i], y0[i + 1] - yy)
        ro = .012; e = np.where((dx < ro) & (dy < ro), ro - np.hypot(ro - dx, ro - dy), np.minimum(dx, dy)); d = np.where(m, e, d); l = R.random(k); l2 = R.random(k); los = np.where(m, l[c], los); los2 = np.where(m, l2[c], los2)
    n1 = szum(1.7, 5, 380); e = sm(fuga * .5, fuga * 1.6, d + n1 * .0011); h = e * 3.2 + n1 * chrop * e + los * .7 * e + (1 - e) * szum(1, 60, 380) * .15; col = mix(jedn(a), jedn(b), np.clip(los * 1.05 + szum(2.3, 3, 90) * .16, 0, 1)); col = mix(col, jedn(c3), sm(.78, .9, los2) * .6); col = col * (.94 + .05 * n1)[..., None]
    o = mix(jedn(zapr) * (.9 + .09 * szum(1.2, 25, 380))[..., None], col, e); return o * (relief(h, .19) * wglebienia(h, 6, .13))[..., None], h, e
def mur():
    c, h, e = warstwy_kamienia((.075, .14), (.1, .27), .006, .5, 'a89f8f', '7d776c', '9b8266', '8b8272'); c = mix(c, jedn('6e7452'), sm(1.2, 2.4, szum(2.5, 2, 90)) * .45); c = mix(c, jedn('c9c0ac'), sm(1.7, 2.3, szum(1.6, 10, 300)) * .4); return c * (1 - zacieki(18, .22))[..., None]
def ciosy():
    c, h, e = warstwy_kamienia((.155, .175), (.22, .36), .0035, .22, 'c2b8a4', 'a1977f', 'b49e7e', '857c6b', .0007); return c * (1 - zacieki(16, .2))[..., None] * (1 - .3 * pekniecia(2))[..., None]
def plyty():
    c, h, e = warstwy_kamienia((.1, .19), (.12, .3), .008, .42, '9c927f', '766f61', '8a7356', '6a5b43', .0026); z = sm(.9, 2.2, szum(2.6, 2, 60)); c = mix(c, jedn('8c7755') * (.9 + .1 * szum(1.2, 25, 380))[..., None], z * .55); c = mix(c, jedn('65703f'), (1 - e) * sm(.2, 1.6, szum(2.4, 2, 50)) * .7); return c
def gont(nx=11, ny=7):
    v = Y * ny; r = np.floor(v).astype(int) % ny; u = X * nx + (r % 2) * .5 + R.uniform(-.2, .2, ny)[r]; c = np.floor(u).astype(int) % nx; fu, fv = u % 1, v % 1; los = R.random((ny, nx))[r, c]; dol = R.uniform(-.08, .08, (ny, nx))[r, c]; s1 = szum(1.8, 4, 384, ay=.1); b = np.minimum(fu, 1 - fu); e = sm(.015, .05, b); cien = np.exp(-np.clip(fv + dol * .0, 0, 1) / .09) * .62; k = mix(jedn('8a7458'), jedn('5c4a39'), np.clip(los + s1 * .16, 0, 1)); k = mix(k, jedn('7f8a5c'), sm(1.1, 2.3, szum(2.3, 3, 100)) * .5); k = mix(k, jedn('9a9489'), sm(.7, .95, los) * .35)
    return k * ((.45 + .55 * e) * (1 - cien) * (1 - .14 * sm(.9, 1, fv)) * relief(s1 * .3 + e * 2, .14))[..., None]
def belki(): return T.deski(5, '8c6a47', '5d432c') * np.array([.94, .92, .9])
def sloma():
    im = Image.new('L', (S, S), 0); d = T.ImageDraw.Draw(im); w = Image.new('L', (S, S), 0); dw = T.ImageDraw.Draw(w)
    for i in range(5200):
        x, y, a, l = R.random() * S, R.random() * S, R.normal() * .75 + (1.57 if R.random() < .35 else 0), 24 + R.random() * 60; f = int(60 + 190 * i / 5200); q = int(R.random() * 255)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S): p = [x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l]; d.line(p, fill=f, width=2); dw.line(p, fill=q, width=2)
    h = np.asarray(im) / 255.; q = np.asarray(w) / 255.; c = mix(jedn('d9b765'), jedn('a07c3a'), q); return c * ((.32 + .75 * h) * relief(h * 4, .12))[..., None]
def wrota():
    c = T.deski(7, '7a5838', '4e3521'); okuc = np.zeros((S, S)); z = np.zeros((S, S))
    for y in (.14, .5, .86): okuc = np.maximum(okuc, 1 - sm(.028, .031, np.abs(Y - y)))
    for y in (.14, .5, .86):
        for x in np.arange(.05, 1, .1): z = np.maximum(z, 1 - sm(.008, .012, np.hypot(X - x, Y - y)))
    for x in np.arange(.0714, 1, .1429):
        for y in (.26, .38, .62, .74): z = np.maximum(z, 1 - sm(.007, .010, np.hypot(X - x, Y - y)))
    zel = jedn('4b4845') * (.9 + .12 * szum(1.6, 10, 380))[..., None]; zel = mix(zel, jedn('6e4630'), sm(1, 2.2, szum(2.2, 4, 200)) * .6); m = np.maximum(okuc, z); cien = np.clip(rozmyj(m, 6) - m, 0, 1); r = np.minimum(np.minimum(X, 1 - X), Y); o = mix(c * (1 - .7 * cien)[..., None], zel, m) * relief(okuc * 3 + rozmyj(z, 2) * 7, .1)[..., None]; return o * (1 - .5 * np.exp(-(r / .012) ** 2))[..., None]
def _chor(tlo, znak, bort, wzor):
    # własny, wymyślony herb: tkanina z fałdami, bordiura i znak
    x, y = X - .5, Y - .5; f = np.sin(X * 14 + np.sin(Y * 5) * .8) * (.35 + .65 * Y); r = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); c = jedn(tlo); c = mix(c, jedn(bort), ((r > .035) & (r < .062)) * 1.); m = wzor(x, y); obw = np.clip(rozmyj(m, 5) * 2.2, 0, 1) * (1 - m); c = mix(c * (1 - .35 * obw)[..., None], jedn(znak), m); tk = np.sin(X * np.pi * 2 * 128) * np.sin(Y * np.pi * 2 * 128); br = sm(.4, 2, szum(2.5, 2, 60)); return c * ((.86 + .2 * f) * (1 + .05 * tk) * (1 - .2 * br))[..., None]
def wieza(x, y):
    y = y + .02; m = (np.abs(x) < .13) & (y > -.12) & (y < .24); m |= (np.abs(x) < .18) & (y > -.2) & (y < -.1); m |= (y > -.27) & (y <= -.19) & (np.abs(np.abs(x) - .075) > .032) & (np.abs(x) < .18); m |= (np.abs(x) < .2) & (y >= .22) & (y < .27); m &= ~((np.abs(x) < .045) & (y > .1) & (y < .24)); m &= ~((x ** 2 + (y - .1) ** 2) < .045 ** 2); return m * 1.
def slonce(x, y):
    a = np.arctan2(y, x); r = np.hypot(x, y); m = r < .115; m |= (r > .14) & (r < .2 + .09 * np.maximum(0, np.cos(a * 8)) ** 1.0) & (np.cos(a * 8) > .25); return m * 1.
def choragiew(): return _chor('7c1a1c', 'd9b45a', 'd9b45a', wieza)
def choragiew2(): return _chor('1f3c5e', 'e0c878', 'd8d2c0', slonce)
def okno_zam():      # gomółkowe szybki w ołowiu, kamienne obramienie z łukiem
    r = np.hypot((X - .5) / .36, np.minimum(Y - .42, 0) / .36); w = (np.abs(X - .5) < .36) & (Y < .94) & (r < 1); u, v = (X + Y * .8) * 9, (X - Y * .8) * 9; d = np.minimum(np.minimum(u % 1, 1 - u % 1), np.minimum(v % 1, 1 - v % 1)); l = R.random((64, 64))[np.floor(u).astype(int) % 64, np.floor(v).astype(int) % 64]; g = mix(jedn('2c3a44'), jedn('8b8f78'), np.clip(l * .7 + (1 - Y) * .25, 0, 1)); g = mix(g, jedn('26241f'), 1 - sm(.05, .09, d)); g = np.where((np.abs(X - .5) < .012)[..., None], jedn('26241f'), g); k = ciosy() * .95; m = rozmyj(w * 1., 3); br = np.exp(-((m - .5) / .3) ** 2) * (~w); return np.where(w[..., None], g * (.65 + .35 * sm(0, .1, .36 - np.abs(X - .5)))[..., None], k * (1 - .35 * br)[..., None])
def plecionka():      # szachulec: jasny tynk z gliny
    h = szum(1.8, 5, 380) * .6 + szum(2.6, 2, 40); c = mix(jedn('d8c8a4'), jedn('b9a47c'), sm(-1.4, 1.8, szum(2.5, 1, 50))); return c * (relief(h, .13) * (1 - .4 * pekniecia(6)) * (1 - zacieki(18, .2)))[..., None]

F = {n: globals()[n] for n in WARSTWY}
if __name__ == '__main__':
    L = [np.clip(F[n](), 0, 1) for n in WARSTWY]; print('\n'.join('  [' + ', '.join(f'{float(v):.3f}' for v in (a ** 2.2).mean((0, 1))) + f'],      // {n}' for n, a in zip(WARSTWY, L))); im = Image.fromarray((np.concatenate(L) * 255 + .5).astype(np.uint8)); im.save(sys.argv[1] + '/tex_zamek.webp', quality=84, method=5); print(im.size)
