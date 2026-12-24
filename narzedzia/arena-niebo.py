# Maluje niebo z chmurami do map strzelanki i walki: python3 narzedzia/arena-niebo.py assets/arena
import sys, numpy as np
from PIL import Image
W, H = 2048, 512; Y, X = np.mgrid[0:H, 0:W]; az = (X + .5) / W * 2 * np.pi - np.pi; el = (1 - (Y + .5) / H) * np.pi / 2
N = 1024; FX = np.fft.fftfreq(N)[None] * N; FY = np.fft.fftfreq(N)[:, None] * N
def szum(R, b, lo, hi): f = np.hypot(FX, FY); w = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** (b / 2 + .5), 0); a = np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * w).real; return (a - a.mean()) / a.std()
def probka(a, x, y): x = (x * N) % N; y = (y * N) % N; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; q = lambda p, r: a[r % N, p % N]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mx = lambda a, b, t: a + (b - a) * t[..., None]; K = lambda *c: np.ones((H, W, 1)) * np.array(c, float)
def chmury(R, kier, prog, gest, skala, rozc=1.0):      # chmury na płaskiej warstwie nad głową, oświetlone od słońca
    a = szum(R, 2.6, 2, 400); r = 1 / np.maximum(np.sin(el), .045); x, y = np.cos(az) * r * np.cos(el) * skala, np.sin(az) * r * np.cos(el) * skala; d = sm(prog, prog + gest, probka(a, x, y)); s = kier[[0, 2]] / np.hypot(kier[0], kier[2]); cien = sum(sm(prog, prog + gest, probka(a, x + s[0] * .012 * k, y + s[1] * .012 * k)) for k in (1, 2, 3, 4)) / 4
    return d * sm(.02, .14, el), 1 - cien * .75 * rozc
def zapisz(c, n): c = np.clip(c / 1.6, 0, 1) ** (1 / 2.2); Image.fromarray((c * 255 + .5 + np.random.default_rng(1).uniform(-.5, .5, c.shape)).clip(0, 255).astype(np.uint8)).save(f'{sys.argv[1]}/{n}.webp', quality=88, method=5)
def kat(k): k = np.array(k, float) / np.linalg.norm(k); return k, np.cos(el) * np.cos(az) * k[0] + np.sin(el) * k[1] + np.cos(el) * np.sin(az) * k[2]
t = np.sin(el) ** .5
k, c = kat([.6, .62, .42]); n = mx(K(1.02, .9, .76), K(.17, .36, .78), t); n = n + K(1, .8, .55) * (np.clip(c, 0, 1) ** 8 * .25)[..., None]; d, j = chmury(np.random.default_rng(3), k, .55, 1.5, .11); n = mx(n, K(1.35, 1.25, 1.12) * j[..., None] + K(.42, .46, .56) * (1 - j)[..., None], d * .85); zapisz(n, 'niebo_osada')
k, c = kat([-.82, .3, .42]); n = mx(K(1.25, .6, .28), K(.2, .26, .5), t ** .8); n = mx(n, K(.42, .32, .42), sm(-.2, -1, c) * (1 - t)); n = n + K(1.5, .75, .25) * (np.clip(c, 0, 1) ** 10 * .8)[..., None]; d, j = chmury(np.random.default_rng(8), k, .05, 1.7, .1); j = np.clip(j + np.clip(c, 0, 1) ** 3 * .5, 0, 1.4); n = mx(n, K(1.5, .8, .45) * (j * (.55 + .45 * np.clip(c, 0, 1)))[..., None] + K(.2, .18, .27) * (1 - np.clip(j, 0, 1))[..., None], d * .92); zapisz(n, 'niebo_port')
k, c = kat([.5, .6, -.62]); n = mx(K(.2, .1, .16), K(.012, .02, .055), t ** .7); R = np.random.default_rng(5); g = R.random((H, W)); gw = (g > .9991) * R.random((H, W)) ** 2 * sm(.12, .4, el); n = n + gw[..., None] * K(1.2, 1.25, 1.5); ks = np.exp(-(np.arccos(np.clip(c, -1, 1)) / .024) ** 8); n = n * (1 - ks)[..., None] + K(1.5, 1.45, 1.3) * ks[..., None] + K(.3, .34, .5) * (np.clip(c, 0, 1) ** 60 * .4)[..., None]; d, j = chmury(np.random.default_rng(12), k, .3, 1.8, .1); n = mx(n, K(.19, .12, .17) * (.5 + .5 * (1 - t))[..., None] + K(.16, .18, .26) * (j * np.clip(c, 0, 1) ** 6)[..., None], d * .85); zapisz(n, 'niebo_noc')
