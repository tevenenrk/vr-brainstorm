# Maluje tekstury ścian, podłóg i rzeczy do map „Strzelanka” i „Walka” (wszystko liczone, bez zdjęć).
#   python3 narzedzia/arena-tekstury.py assets/arena
# Wynik: tex.webp (warstwy jedna pod drugą, każda S×S, wszystkie bez widocznych łączeń) i kolejność nazw w WARSTWY poniżej.
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
S = 768
R = np.random.default_rng(7)
WARSTWY = ['tynk', 'tynk_odpadl', 'cegla', 'beton', 'piach', 'bruk', 'asfalt', 'blacha', 'deski', 'skrzynia', 'dachowka', 'kafle', 'stal', 'worek', 'okno', 'drzwi', 'brama', 'okno_noc', 'witryna']
Y, X = np.mgrid[0:S, 0:S] / S
FY = np.fft.fftfreq(S)[:, None] * S; FX = np.fft.fftfreq(S)[None, :] * S

def szum(b=2.0, lo=1, hi=400, ax=1.0, ay=1.0):      # szum 1/f^(b/2), powtarzalny, średnia 0, odchylenie 1
    f = np.hypot(FX * ax, FY * ay); w = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** (b / 2 + .5), 0)
    a = np.fft.ifft2(np.fft.fft2(R.standard_normal((S, S))) * w).real; return (a - a.mean()) / a.std()
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rozmyj(a, r): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-(FX ** 2 + FY ** 2) * (r / S) ** 2 * 20)).real
def relief(h, k=1.0, kat=(-.45, -.9)):      # światło z góry i lekko z lewej na wypukłościach
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); return np.clip(1 - k * (gx * kat[0] + gy * kat[1]) * -1, .35, 1.75)
def wglebienia(h, r=6, k=1.0): return np.clip(1 - k * np.maximum(0, rozmyj(h, r) - h), .4, 1.05)
def kol(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, t): return a + (b - a) * t[..., None]
def jedn(c): return np.ones((S, S, 1)) * kol(c)
def kratka(nx, ny, przes=0.5, fuga=.03, fy=None):      # cegły/płyty: zwraca (numer losowy, odległość od krawędzi 0..)
    v = Y * ny; r = np.floor(v); u = X * nx + (r % 2) * przes; c = np.floor(u) % nx; du = np.minimum(u % 1, 1 - u % 1) / nx; dv = np.minimum(v % 1, 1 - v % 1) / ny
    los = R.random((ny + 1, nx + 1)); return los[r.astype(int) % ny, c.astype(int)], np.minimum(du, dv), (r.astype(int), c.astype(int))
def zacieki(n=14, sila=.2):      # pionowe smugi brudu
    a = np.zeros((S, S)); 
    for _ in range(n):
        x, y, l, w = R.random(), R.random(), .15 + R.random() * .5, .004 + R.random() * .012; dy = (Y - y) % 1; dx = np.abs((X - x + .5 + .004 * np.sin(Y * 40)) % 1 - .5); a += np.exp(-(dx / w) ** 2) * np.where(dy < l, (1 - dy / l) * sm(0, .02, dy), 0) * (.4 + R.random() * .6)
    return np.clip(a, 0, 1) * sila
def pekniecia(n=5, sila=1.0):
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y, a = R.random() * S, R.random() * S, R.random() * 6.28
        for _ in range(int(30 + R.random() * 60)):
            a += R.normal() * .45; nx, ny = x + np.cos(a) * 7, y + np.sin(a) * 7
            for ox in (-S, 0, S):
                for oy in (-S, 0, S): d.line([x + ox, y + oy, nx + ox, ny + oy], fill=255, width=1 + (R.random() < .2))
            x, y = nx % S, ny % S
    return np.asarray(im) / 255 * sila

def tynk():
    h = szum(1.6, 6, 380) * .5 + szum(2.6, 2, 40) * .9; c = mix(jedn('d9d3c6'), jedn('bfb7a6'), sm(-1.2, 1.8, szum(2.6, 1, 30))); p = pekniecia(4)
    return c * (relief(h, .11) * (1 - .42 * p) * (1 - zacieki(16, .14)))[..., None]
def cegla(nx=8, ny=24, a='a4583e', b='7c3b2b', f='b0a693'):
    los, d, _ = kratka(nx, ny); n = szum(1.6, 8, 380); e = sm(.0035, .0075, d + n * .0009); h = e * 2.2 + n * .25 * e + los * .5 * e + (1 - e) * szum(1, 60, 380) * .2
    c = mix(jedn(a), jedn(b), np.clip(los * 1.1 + szum(2.2, 3, 60) * .12, 0, 1)); c = mix(c, jedn('3d2a26'), sm(.9, .97, los) * .75); c = mix(c, jedn('cbb9a4'), sm(1.1, 2.2, szum(2.4, 2, 60)) * .4)
    return mix(jedn(f) * (.92 + .06 * szum(1.4, 20, 380))[..., None], c, e) * (relief(h, .2) * wglebienia(h, 5, .2))[..., None], h
def tynk_odpadl():
    t = tynk(); c, h = cegla(6, 18); m = szum(2.7, 2, 200); k = sm(.62, .7, m); brzeg = np.exp(-((m - .64) / .06) ** 2); w = (1 - k) * 3
    return mix(t, c * .86, k) * (relief(w, .3) * (1 - .25 * brzeg * k))[..., None]
def beton():
    h = szum(1.5, 10, 380) * .35 + szum(2.6, 2, 30) * .5; por = sm(2.0, 2.6, szum(.9, 40, 200)); c = mix(jedn('a9a7a0'), jedn('86847d'), sm(-1.5, 1.6, szum(2.7, 1, 40)))
    l = np.minimum(np.abs(X - .5), np.minimum(X, 1 - X)); l2 = np.minimum(Y, 1 - Y); fu = np.exp(-(np.minimum(l, l2) / .0025) ** 2); otw = np.zeros((S, S))
    for x in (.12, .38, .62, .88):
        for y in (.2, .8): otw = np.maximum(otw, 1 - sm(.009, .012, np.hypot(X - x, Y - y)))
    h = h - por * 1.2 - fu * 2 - otw * 3; return c * (relief(h, .15) * (1 - .3 * por) * (1 - .35 * fu) * (1 - .4 * otw) * (1 - zacieki(18, .26)) * (1 - .3 * pekniecia(2)))[..., None]
def piach():
    h = szum(1.7, 5, 380) * .7 + szum(2.6, 2, 30); c = mix(jedn('c2a477'), jedn('a08358'), sm(-1.6, 1.6, szum(2.5, 1, 60))); k = szum(.7, 60, 200); kam = sm(2.3, 2.7, k); c = mix(c, jedn('8d8270'), kam * .8); c = mix(c, jedn('d8c096'), sm(1, 2.4, szum(2.2, 3, 90)) * .5)
    return c * (relief(h + rozmyj(kam, 1.2) * 5, .17) * wglebienia(h + kam * 2, 5, .1))[..., None]
def bruk():
    # kamienie: komórki Woronoja na poruszonej siatce
    n = 11; pts = np.array([[(i + .5 + (j % 2) * .5 + R.uniform(-.24, .24)) / n, (j + .5 + R.uniform(-.24, .24)) / n] for j in range(n) for i in range(n)]); los = R.random(len(pts)); d1 = np.full((S, S), 9.); d2 = d1.copy(); idn = np.zeros((S, S), int)
    for k, (px, py) in enumerate(pts):
        dx = np.abs(X - px) ; dx = np.minimum(dx % 1, 1 - dx % 1); dy = np.abs(Y - py); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); idn = np.where(m, k, idn); d1 = np.where(m, d, d1)
    e = sm(.004, .022, d2 - d1 + szum(1.5, 10, 200) * .0012); L = los[idn]; n1 = szum(1.7, 6, 380); h = e * 4 + n1 * .3; c = mix(jedn('b3a68e'), jedn('887d6b'), L); c = mix(c, jedn('9a7f63'), (L > .8) * .7); c *= (.95 + .06 * n1)[..., None]
    return mix(jedn('74664e') * (.9 + .1 * szum(1, 30, 380))[..., None], c, e) * (relief(h, .17) * wglebienia(h, 7, .1))[..., None]
def asfalt():
    h = szum(.8, 60, 384); c = mix(jedn('5b5b5d'), jedn('474749'), sm(-1.5, 1.5, szum(2.6, 1, 40))); c = mix(c, jedn('8b8a86'), sm(1.6, 2.6, h) * .8); p = pekniecia(5); pl = sm(1.3, 1.7, szum(2.8, 1, 14)); c = mix(c, jedn('343437'), pl * .6)
    return c * (relief(h, .13) * (1 - .55 * p))[..., None]
def blacha():      # blacha falista kontenera: 8 fal, trapezowe
    u = (X * 8) % 1; h = sm(.06, .2, u) - sm(.56, .7, u); g = np.roll(h, -1, 1) - np.roll(h, 1, 1); c = jedn('dedede') * (1 + .035 * szum(2.2, 2, 60))[..., None]; c = c * (1 - np.clip(g * 11, -.32, .5) + (h - .5) * .12)[..., None]
    r = szum(2.5, 2, 200); rdza = sm(1.9, 3.1, r + zacieki(26, 1.4)); c = mix(c, jedn('8a5a3c') * (.85 + .2 * szum(1.4, 20, 380))[..., None], rdza * .6); c = mix(c, jedn('6e6a66'), sm(1.9, 2.2, szum(1.6, 14, 380)) * .55); return c * (1 - zacieki(18, .2))[..., None]
def deski(n=6, kol1='a98258', kol2='7d5a3a', poziom=False):
    x, y = (Y, X) if poziom else (X, Y); u = x * n; i = np.floor(u).astype(int) % n; los = R.random(n); s = szum(1.8, 3, 384, ay=.09 if poziom else 1, ax=1 if poziom else .09); s2 = szum(2.0, 8, 384, ay=.05 if poziom else 1, ax=1 if poziom else .05)
    d = np.minimum(u % 1, 1 - u % 1); e = sm(.015, .045, d); st = R.random(n); dy = np.abs((y - st[i] + .5) % 1 - .5); e = np.minimum(e, sm(.0015, .004, dy)); c = mix(jedn(kol1), jedn(kol2), np.clip(.45 + s * .24 + (los[i] - .5) * .7, 0, 1)); c = mix(c, jedn('4b3422'), sm(1.2, 2.4, s2) * .6)
    gw = np.zeros((S, S)); 
    for k in range(n):
        for o in (-.03, .03):
            for q in (.25, .75): gw = np.maximum(gw, 1 - sm(.003, .0045, np.hypot(x - (k + q) / n, (y - st[k] - o + .5) % 1 - .5)))
    h = e * 3 + s2 * .35 - gw; return c * (relief(h, .16) * (.35 + .65 * e) * (1 - .6 * gw))[..., None]
def skrzynia():
    c = deski(6, 'ab8352', '86613a', True); b = .1; r = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); uk = np.abs((X - Y)) / 1.414; ram = np.maximum(1 - sm(b, b + .004, r), (1 - sm(b * .5, b * .5 + .004, uk)) * (r > b)); s = szum(1.9, 3, 384, ay=.1); D = mix(jedn('b8905f'), jedn('8a653e'), np.clip(.5 + s * .25, 0, 1))
    pion = (np.minimum(X, 1 - X) < b); s2 = szum(1.9, 3, 384, ax=.1); D = np.where(pion[..., None], mix(jedn('b48c5a'), jedn('8d683f'), np.clip(.5 + s2 * .25, 0, 1)), D); h = ram * 5; cien = np.clip(rozmyj(ram, 9) - ram, 0, 1); o = mix(c * (1 - .75 * cien)[..., None], D, ram) * relief(h, .1)[..., None]
    kr = np.exp(-((r - .002) / .004) ** 2) * .4 + np.exp(-((r - b) / .003) ** 2) * .35; o *= (1 - kr)[..., None]
    for x in (.05, .95):
        for y in (.05, .3, .7, .95): q = 1 - sm(.007, .009, np.hypot(X - x, Y - y)); o = mix(o, jedn('55504a'), q)
    return o
def dachowka(nx=9, ny=8):
    v = Y * ny; r = np.floor(v); u = X * nx; c = np.floor(u).astype(int) % nx; fu = u % 1; fv = v % 1; los = R.random((ny, nx))[r.astype(int) % ny, c]; h = np.sin(fu * np.pi) ** .7; cien = np.exp(-fv / .13) * .6 + np.exp(-(1 - fv) / .04) * .2
    k = mix(jedn('b5633f'), jedn('8d4329'), np.clip(los + szum(2.2, 4, 80) * .12, 0, 1)); k = mix(k, jedn('6f6a58'), sm(1.1, 2.3, szum(2.3, 3, 120)) * .5); return k * ((.42 + .66 * h) * (1 - cien) * (1 + .06 * szum(1.4, 30, 380)))[..., None]
def kafle(n=4):
    i, j = np.floor(X * n).astype(int), np.floor(Y * n).astype(int); d = np.minimum(np.minimum(X * n % 1, 1 - X * n % 1), np.minimum(Y * n % 1, 1 - Y * n % 1)) / n; e = sm(.0025, .005, d); los = R.random((n, n))[j, i]; c = np.where(((i + j) % 2 == 0)[..., None], jedn('b9ad98'), jedn('8c5a42')); c = c * (.9 + .16 * los + .03 * szum(1.8, 5, 300))[..., None]
    b = sm(.4, 2, szum(2.6, 2, 60)); c = mix(c, jedn('6b6152'), b * .35); return mix(jedn('5d564b'), c, e) * (relief(e * 2 + szum(1.6, 20, 380) * .1, .12) * (1 - .35 * pekniecia(4)))[..., None]
def stal():      # blacha ryflowana / płyta stalowa z nitami
    u, v = X * 14, Y * 14; a = ((np.floor(u) + np.floor(v)) % 2) * 2 - 1; x, y = u % 1 - .5, v % 1 - .5; p, q = (x + a * y) * .707, (x - a * y) * .707; h = 1 - sm(.07, .12, np.hypot(p * .32, q)); h *= (np.abs(p) < .34); c = mix(jedn('8f9296'), jedn('70747a'), sm(-1.4, 1.4, szum(2.4, 2, 90))); c = mix(c, jedn('6d4a34'), sm(1.5, 2.4, szum(2.4, 3, 200)) * .8)
    return c * (relief(rozmyj(h, 1) * 5, .18) * (1 + .12 * h))[..., None]
def worek():
    u, v = np.sin(X * np.pi * 2 * 96), np.sin(Y * np.pi * 2 * 96); h = u * .5 * (np.sin(Y * np.pi * 96 * 2 + 1) > 0) + v * .5; c = mix(jedn('b09a70'), jedn('8d7850'), sm(-1.5, 1.5, szum(2.3, 2, 60))); return c * (1 + .13 * h + .05 * szum(1.2, 40, 384))[..., None]
def ramka(b, r0=None): r = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); return r
def okno(noc=False):
    # okiennice z żaluzjami po bokach, szyby w środku
    dr = deski(2, 'c9c4b6', 'a9a494'); o = dr.copy(); sx0, sx1 = .27, .73; szyba = (X > sx0) & (X < sx1) & (Y > .06) & (Y < .94); odb = np.clip((1 - Y) * .55 + .1 * np.sin((X + Y * .6) * 9) + .05 * szum(2.6, 1, 8), 0, 1); g = mix(jedn('1d2730'), jedn('6f8796'), odb)
    if noc: g = mix(jedn('ffd68a'), jedn('d08a3a'), np.clip(np.hypot(X - .5, Y - .4) * 1.7, 0, 1)); fir = .8 + .2 * np.sin(X * 150) * sm(.1, .5, Y); g *= fir[..., None]
    o = np.where(szyba[..., None], g, o); k = np.minimum(np.abs(X - .5), np.minimum(np.abs(X - sx0), np.abs(X - sx1))); ky = np.minimum(np.abs(Y - .06), np.minimum(np.abs(Y - .94), np.minimum(np.abs(Y - .36), np.abs(Y - .66)))); listwa = ((k < .017) | (ky < .013)) & (X > sx0 - .017) & (X < sx1 + .017); o = np.where(listwa[..., None], jedn('d6d0c0') * (.92 + .04 * szum(1.6, 20, 380))[..., None], o)
    bok = (X < sx0 - .02) | (X > sx1 + .02); xx = np.where(X < .5, X / (sx0 - .02), (1 - X) / (sx0 - .02)); w = (xx > .12) & (xx < .88) & (Y > .08) & (Y < .92) & ~((Y > .48) & (Y < .52)); f = (Y * 30) % 1; z = jedn('7d9a92') * (.62 + .5 * f - .5 * sm(.86, 1, f))[..., None]; rama = jedn('86a49b') * (.95 + .05 * szum(1.7, 10, 380))[..., None]; z = np.where(w[..., None], z, rama); z = mix(z, jedn('b5a888'), sm(1.5, 2.1, szum(1.8, 12, 380)) * .7); o = np.where(bok[..., None], z, o)
    cien = np.exp(-(Y / .02) ** 2) * .5; h = listwa * 3. + bok * 2.; return o * (relief(h, .07) * (1 - cien))[..., None]
def witryna():      # oświetlone wnętrze sklepu za szybą: półki, towar, lampy
    o = mix(jedn('f2d9ac'), jedn('9a6a40'), np.clip(np.hypot((X - .5) * .8, Y - .12) * 1.25, 0, 1)); Rw = np.random.default_rng(3); pal = ['c8503c', '3f7f8c', 'd9a63a', '5e8a4a', 'e8dcc0', '7a4a78', '3a5a94', 'b8743a']
    for k, y in enumerate((.34, .54, .74)):
        x = .05
        while x < .93:
            w = Rw.uniform(.022, .06); h = Rw.uniform(.06, .135); m = (X > x) & (X < x + w) & (Y < y) & (Y > y - h); f = (X - x) / w; c = jedn(pal[Rw.integers(8)]) * (1.1 - 1.1 * np.abs(f - .38))[..., None]; e = (Y > y - h * .62) & (Y < y - h * .3); c = np.where(e[..., None], mix(c, jedn('f4ecd8'), np.full((S, S), .6)), c); o = np.where(m[..., None], c, o); x += w + Rw.uniform(.004, .03) + (.08 if Rw.random() < .12 else 0)
        o = np.where(((Y >= y) & (Y < y + .016))[..., None], jedn('6d4a30'), o); o *= (1 - .45 * np.exp(-((Y - y - .016) / .03) ** 2) * (Y >= y + .016))[..., None]
    o = np.where((Y > .84)[..., None], jedn('70482c') * (1.1 - .5 * (Y - .84) / .16)[..., None], o)
    for x in (.2, .5, .8): d = np.hypot(X - x, (Y - .1) * 1.1); o = mix(o, jedn('fff6de'), np.exp(-(d / .06) ** 2)); o = np.where(((np.abs(X - x) < .003) & (Y < .07))[..., None], jedn('3a2c22'), o)
    ref = np.clip(1 - np.abs(X + Y * .5 - .62) / .1, 0, 1) * .1 + np.clip(1 - np.abs(X + Y * .5 - .95) / .05, 0, 1) * .07; o = mix(o, jedn('dfe8f0'), ref); r = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); return np.where((r < .022)[..., None], jedn('2c2a2c'), o)
def drzwi():
    c = deski(5, '7e5636', '5b3a22'); o = c.copy()
    for y0, y1 in ((.06, .42), (.5, .94)):
        for x0, x1 in ((.1, .46), (.54, .9)): r = np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y)); b = (np.abs(r - .02) < .02); o *= (1 - .42 * np.exp(-((r) / .006) ** 2) + .22 * np.exp(-((r - .035) / .006) ** 2))[..., None]
    r = np.minimum(np.minimum(X, 1 - X), Y); o = np.where((r < .035)[..., None], jedn('8f8674') * (.95 + .05 * szum(1.6, 10, 380))[..., None], o); o *= (1 - .55 * np.exp(-((r - .037) / .006) ** 2))[..., None]; kl = np.hypot(X - .87, (Y - .47)); o = mix(o, jedn('c9a24a'), 1 - sm(.016, .02, kl)); o *= (1 - .25 * sm(.85, 1, Y))[..., None]; return o
def brama():
    f = (Y * 18) % 1; c = jedn('cfd2d2') * (.72 + .34 * np.sin(f * np.pi) - .5 * np.exp(-((f - .97) / .04) ** 2))[..., None]; c = mix(c, jedn('774527'), sm(1.5, 2.3, szum(2.3, 2, 200) + sm(.7, 1, Y) * .9) * .8); c *= (1 - zacieki(14, .25))[..., None]; r = np.minimum(X, 1 - X); return np.where((r < .03)[..., None], jedn('77797a'), c) * (1 - .4 * np.exp(-((r - .034) / .008) ** 2))[..., None]

F = {'tynk': tynk, 'tynk_odpadl': tynk_odpadl, 'cegla': lambda: cegla()[0], 'beton': beton, 'piach': piach, 'bruk': bruk, 'asfalt': asfalt, 'blacha': blacha, 'deski': deski, 'skrzynia': skrzynia, 'dachowka': dachowka, 'kafle': kafle, 'stal': stal, 'worek': worek, 'okno': okno, 'drzwi': drzwi, 'brama': brama, 'okno_noc': lambda: okno(True), 'witryna': witryna}
if __name__ == '__main__':
    L = [np.clip(F[n](), 0, 1) for n in WARSTWY]; print({n: [round(float(v), 3) for v in (a ** 2.2).mean((0, 1))] for n, a in zip(WARSTWY, L)}); out = np.concatenate(L); im = Image.fromarray((out * 255 + .5).astype(np.uint8)); im.save(sys.argv[1] + '/tex.webp', quality=86, method=5); print(im.size)
