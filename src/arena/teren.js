import { siec } from './budowa.js';

// Kolizje, promienie (strzały, widoczność) i wyszukiwanie drogi na mapie z klocków. Bez three.js; punkty to { x, y, z }.
const PROG = 0.42;      // na taki stopień można po prostu wejść
export class Teren {
  constructor(M) {
    this.K = M.B.kloc.filter((k) => !k.duch); this.g = M.granice; this.siec = siec(this.K, 2); this.znak = new Uint32Array(this.K.length); this.nrZ = 0; this.tr = { t: 0, nx: 0, ny: 0, nz: 0, k: null };
    this.nawigacja();
  }
  // Klocek dopisany po zbudowaniu mapy (skrzydło drzwi). Siatka dróg go nie widzi — kto ma przejść, temu drzwi się otwierają.
  // Wyłącza się go, chowając pod ziemię (y0 = y1 = −30), bo kratki pamiętają tylko jego miejsce w poziomie.
  dodaj(k) { this.K.push(k); this.siec.dodaj(k, this.K.length - 1); if (this.znak.length < this.K.length) { const z = new Uint32Array(this.K.length + 32); z.set(this.znak); this.znak = z; } return k; }
  // przesuwa walec (stopy w p, promień r, wysokość h) o dx, dz ze ślizganiem się po ścianach; zwraca true, gdy coś zatrzymało
  rusz(p, dx, dz, r = 0.28, h = 1.75) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.7))); let stop = false;
    for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; if (this.wypchnij(p, r, h)) stop = true; } return stop;
  }
  wypchnij(p, r = 0.28, h = 1.75) {
    let b = false; const g = this.g, K = this.K, S = this.siec; p.x = Math.min(g[2] - r, Math.max(g[0] + r, p.x)); p.z = Math.min(g[3] - r, Math.max(g[1] + r, p.z));   // pętle po indeksach: ta funkcja chodzi tysiące razy na klatkę i nie może zostawiać śmieci
    for (let q = 0; q < 3; q++) {
      let ruch = false; for (let n = 0; n < 5; n++) { const L = S.w(p.x + RX[n] * r, p.z + RZ[n] * r); for (let j = 0; j < L.length; j++) {
        const k = K[L[j]]; if (k.y1 <= p.y + (k.stopien ? 0.95 : PROG) || k.y0 >= p.y + h) continue; const cx = Math.min(k.x1, Math.max(k.x0, p.x)), cz = Math.min(k.z1, Math.max(k.z0, p.z)), ex = p.x - cx, ez = p.z - cz, d2 = ex * ex + ez * ez; if (d2 >= r * r - 1e-9) continue;
        if (d2 > 1e-10) { const d = Math.sqrt(d2), m = (r - d) / d; p.x += ex * m; p.z += ez * m; } else { const a = p.x - k.x0, c = k.x1 - p.x, e = p.z - k.z0, f = k.z1 - p.z, m = Math.min(a, c, e, f); if (m === a) p.x = k.x0 - r; else if (m === c) p.x = k.x1 + r; else if (m === e) p.z = k.z0 - r; else p.z = k.z1 + r; } ruch = b = true;
      } } if (!ruch) break;
    } return b;
  }
  // najwyższa podłoga pod punktem, nie wyżej niż y + prog
  podloga(x, y, z, r = 0.16, prog = PROG) {
    let w = -50; const K = this.K, S = this.siec, N = r ? 5 : 1; for (let n = 0; n < N; n++) { const L = S.w(x + RX[n] * r, z + RZ[n] * r); for (let j = 0; j < L.length; j++) { const k = K[L[j]]; if (k.y1 <= y + prog && k.y1 > w && x + r > k.x0 && x - r < k.x1 && z + r > k.z0 && z - r < k.z1) w = k.y1; } } return w;
  }
  // podłoga i strop dla punktu (bez promienia), w jednym przejściu i bez śmieci: klocek, którego spód jest nad punktem, to strop;
  // pozostałe, których wierzch sięga najwyżej „prog” nad punkt, to podłoga. out = [podłoga (−50: brak), strop (50: brak)]
  pion(x, y, z, prog, out) { let d = -50, g = 50; const K = this.K, L = this.siec.w(x, z); for (let j = 0; j < L.length; j++) { const k = K[L[j]]; if (x <= k.x0 || x >= k.x1 || z <= k.z0 || z >= k.z1) continue; if (k.y0 >= y - 0.03) { if (k.y0 < g) g = k.y0; } else if (k.y1 <= y + prog && k.y1 > d) d = k.y1; } out[0] = d; out[1] = g; return out; }
  sufit(x, y, z, r = 0.16) { let w = 50; const K = this.K, S = this.siec; for (let n = 0; n < 5; n++) { const L = S.w(x + RX[n] * r, z + RZ[n] * r); for (let j = 0; j < L.length; j++) { const k = K[L[j]]; if (k.y0 >= y && k.y0 < w && x + r > k.x0 && x - r < k.x1 && z + r > k.z0 && z - r < k.z1) w = k.y0; } } return w; }
  // promień: { t, nx, ny, nz, k } albo null (obiekt wspólny — skopiuj, jeśli ma przetrwać)
  // klocki „przestrzal” (barierki) zatrzymują chodzących, ale nie kule i wzrok
  promien(o, d, max = 200) {
    // kierunek dokładnie wzdłuż osi nie zmienia kolumny siatki (tx/tz = ∞); dawniej taki promień szedł sąsiednią kolumną i przechodził przez ściany
    const R = this.siec.r, zn = ++this.nrZ, ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9), T = this.tr; let best = max, os = 0, hit = null, i = Math.floor(o.x / R), j = Math.floor(o.z / R); const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1; let tx = d.x ? ((i + (si > 0 ? 1 : 0)) * R - o.x) * ix : Infinity, tz = d.z ? ((j + (sj > 0 ? 1 : 0)) * R - o.z) * iz : Infinity; const ex = Math.abs(R * ix), ez = Math.abs(R * iz); let t = 0;
    while (t < best) {
      for (const n of this.siec.w((i + 0.5) * R, (j + 0.5) * R)) { if (this.znak[n] === zn) continue; this.znak[n] = zn; const k = this.K[n]; if (k.przestrzal) continue; let a = (k.x0 - o.x) * ix, b = (k.x1 - o.x) * ix; if (a > b) { const q = a; a = b; b = q; } let c = (k.y0 - o.y) * iy, e = (k.y1 - o.y) * iy; if (c > e) { const q = c; c = e; e = q; } let f = (k.z0 - o.z) * iz, g = (k.z1 - o.z) * iz; if (f > g) { const q = f; f = g; g = q; } const t0 = Math.max(a, c, f), t1 = Math.min(b, e, g); if (t0 > t1 || t0 <= 1e-4 || t0 >= best) continue; best = t0; hit = k; os = t0 === a ? 0 : t0 === c ? 1 : 2; }
      if (tx < tz) { t = tx; tx += ex; i += si; } else { t = tz; tz += ez; j += sj; } if (Math.abs(i) > 60 || Math.abs(j) > 60) break;
    }
    if (!hit) return null; T.t = best; T.k = hit; T.nx = os === 0 ? -Math.sign(d.x) : 0; T.ny = os === 1 ? -Math.sign(d.y) : 0; T.nz = os === 2 ? -Math.sign(d.z) : 0; return T;
  }
  widac(a, b) { const d = this._d ??= { x: 0, y: 0, z: 0 }, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 0.01) return true; d.x = dx / l; d.y = dy / l; d.z = dz / l; return !this.promien(a, d, l - 0.02); }

  // ---------- droga ----------
  nawigacja() {
    const g = this.g, R = this.R = 0.4, nx = this.nx = Math.ceil((g[2] - g[0]) / R), nz = this.nz = Math.ceil((g[3] - g[1]) / R), X = [], Y = [], Z = [], kom = this.kom = Array.from({ length: nx * nz }, () => null), RR = 0.27;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = g[0] + (i + 0.5) * R, z = g[1] + (j + 0.5) * R, L = new Set(); for (const [ox, oz] of ROGI) for (const n of this.siec.w(x + ox * RR, z + oz * RR)) { const k = this.K[n]; if (x + RR > k.x0 && x - RR < k.x1 && z + RR > k.z0 && z - RR < k.z1) L.add(k); }
      const poz = []; for (const k of L) if (x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1 && !poz.some((y) => Math.abs(y - k.y1) < 0.05)) { let ok = true; for (const q of L) if (q.y1 > k.y1 + (q.stopien ? 0.9 : 0.37) && q.y0 < k.y1 + 1.8 && !(q === k)) { ok = false; break; } if (ok) poz.push(k.y1); }
      if (poz.length) kom[j * nx + i] = poz.map((y) => { X.push(x); Y.push(y); Z.push(z); return X.length - 1; });
    }
    const n = this.n = X.length; this.X = Float32Array.from(X); this.Y = Float32Array.from(Y); this.Z = Float32Array.from(Z); const S = this.S = new Int32Array(n * 8).fill(-1), prosto = (a, i, j) => { const L = i >= 0 && j >= 0 && i < nx && j < nz ? kom[j * nx + i] : null; if (!L) return -1; let b = -1; for (const q of L) { const d = this.Y[q] - this.Y[a]; if (d < 0.46 && d > -3.4 && (b < 0 || this.Y[q] > this.Y[b])) b = q; } return b; };
    this.kosz = new Float32Array(n).fill(1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (const a of kom[j * nx + i] || []) {
      const s = [prosto(a, i + 1, j), prosto(a, i, j + 1), prosto(a, i - 1, j), prosto(a, i, j - 1)]; for (let q = 0; q < 4; q++) { const b = s[q]; if (b < 0) continue; const skok = this.Y[a] - this.Y[b] > 0.46; if (skok && !this._spad(a, b)) continue; S[a * 8 + q] = b; }
      [[1, 1, 0, 1], [-1, 1, 1, 2], [-1, -1, 2, 3], [1, -1, 3, 0]].forEach(([u, v, p, q], w) => { if (S[a * 8 + p] < 0 || S[a * 8 + q] < 0) return; const b = prosto(a, i + u, j + v); if (b >= 0 && Math.abs(this.Y[a] - this.Y[b]) < 0.46 && Math.abs(this.Y[S[a * 8 + p]] - this.Y[a]) < 0.46 && Math.abs(this.Y[S[a * 8 + q]] - this.Y[a]) < 0.46) S[a * 8 + 4 + w] = b; });
      let w = 0; for (let q = 0; q < 4; q++) if (S[a * 8 + q] < 0) w++; this.kosz[a] = 1 + w * 0.7;
    }
    // wyspy: liczy się tylko to, dokąd da się dojść z miejsc startu
    this.gz = new Float32Array(n); this.pop = new Int32Array(n); this.zn = new Uint32Array(n); this.zam = new Uint32Array(n); this.nrA = 0;
    this.dost = new Uint8Array(n);
  }
  _spad(a, b) { return this.podloga(this.X[b], this.Y[a], this.Z[b], 0.2, 0.1) <= this.Y[b] + 0.05; }
  oznaczDostepne(p) { const s = this.wezel(p.x, p.y, p.z); if (s < 0) return 0; const st = [s]; let n = 0; this.dost[s] = 1; while (st.length) { const a = st.pop(); n++; for (let q = 0; q < 8; q++) { const b = this.S[a * 8 + q]; if (b >= 0 && !this.dost[b]) { this.dost[b] = 1; st.push(b); } } } this.lista = []; for (let i = 0; i < this.n; i++) if (this.dost[i]) this.lista.push(i); return n; }
  wezel(x, y, z, zas = 4) { const i = Math.floor((x - this.g[0]) / this.R), j = Math.floor((z - this.g[1]) / this.R); let b = -1, bd = 9e9; for (let r = 0; r <= zas && b < 0; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const L = i + u >= 0 && j + v >= 0 && i + u < this.nx && j + v < this.nz ? this.kom[(j + v) * this.nx + i + u] : null; if (L) for (const q of L) { const d = Math.abs(this.Y[q] - y) * 3 + Math.hypot(this.X[q] - x, this.Z[q] - z); if (d < bd && Math.abs(this.Y[q] - y) < 1.6) { bd = d; b = q; } } } return b; }
  // Prośba o drogę z a do b; wynik (lista punktów { x, y, z } bez startu albo null) dostaje fn. Liczy się po kawałku w pracuj(),
  // żeby długa droga nie przycięła obrazu. unikaj(i) → dodatkowy koszt pola
  popros(a, b, fn, unikaj = null) { const z = { a: { ...a }, b: { ...b }, fn, unikaj }; (this.kolejka ??= []).push(z); return z; }
  pracuj(ms = 1.2) {
    const K = this.kolejka; if (!K?.length && !this.szuk) return; const kon = performance.now() + ms; do { if (!this.szuk) { const z = K?.shift(); if (!z) return; if (z.anuluj || !this._zacznij(z)) continue; } if (this._szukaj(kon)) this.szuk = null; } while (performance.now() < kon);
  }
  droga(a, b, unikaj = null) { let w = null; const st = this.szuk; this.szuk = null; if (this._zacznij({ a, b, unikaj, fn: (d) => { w = d; } })) this._szukaj(Infinity); this.szuk = st ? null : st; if (st) this.kolejka.unshift(st.z); return w; }
  _zacznij(z) {
    const s = this.wezel(z.a.x, z.a.y, z.a.z), c = this.wezel(z.b.x, z.b.y, z.b.z); if (s < 0 || c < 0) { z.fn(null); return false; } if (s === c) { z.fn([{ x: this.X[c], y: this.Y[c], z: this.Z[c] }]); return false; }
    const nr = ++this.nrA; (this._h ??= []).length = 0; (this._p ??= []).length = 0; this.gz[s] = 0; this.zn[s] = nr; this.pop[s] = -1; this._daj(s, 0); this.szuk = { z, s, c, il: 0 }; return true;
  }
  _daj(i, f) { const H = this._h, P = this._p; let k = H.length; H.push(i); P.push(f); while (k > 0) { const q = (k - 1) >> 1; if (P[q] <= f) break; H[k] = H[q]; P[k] = P[q]; k = q; } H[k] = i; P[k] = f; }
  _wez() { const H = this._h, P = this._p, r = H[0], i = H.pop(), f = P.pop(), n = H.length; if (n) { let k = 0; for (;;) { let q = k * 2 + 1; if (q >= n) break; if (q + 1 < n && P[q + 1] < P[q]) q++; if (P[q] >= f) break; H[k] = H[q]; P[k] = P[q]; k = q; } H[k] = i; P[k] = f; } return r; }
  _szukaj(kon) {      // true = skończone
    const { X, Y, Z, S, gz, pop, zn, zam, kosz, _h: H, szuk } = this, { c, z } = szuk, nr = this.nrA, un = z.unikaj; let q0 = 0; while (H.length) {
      if ((++q0 & 63) === 0 && performance.now() > kon) return false; const i = this._wez(); if (i === c) break; if (zam[i] === nr) continue; zam[i] = nr; if (++szuk.il > 16000) { z.fn(null); return true; }
      for (let q = 0; q < 8; q++) { const j = S[i * 8 + q]; if (j < 0 || zam[j] === nr) continue; const g = gz[i] + (q < 4 ? 0.4 : 0.566) * kosz[j] + (Y[i] - Y[j] > 0.46 ? 1.5 : 0) + (un ? un(j) : 0); if (zn[j] !== nr || g < gz[j]) { zn[j] = nr; gz[j] = g; pop[j] = i; this._daj(j, g + Math.hypot(X[j] - X[c], Z[j] - Z[c], (Y[j] - Y[c]) * 1.5) * 1.35); } }
    }
    if (zn[c] !== nr) { z.fn(null); return true; } const w = []; for (let i = c; i >= 0; i = pop[i]) w.push(i); w.reverse();
    // prostowanie: pomija punkty, między którymi da się iść po prostej
    const out = []; let i = 0; while (i < w.length - 1) { let j = Math.min(w.length - 1, i + 22); while (j > i + 1 && !this.prosto(w[i], w[j])) j--; out.push({ x: X[w[j]], y: Y[w[j]], z: Z[w[j]] }); i = j; } z.fn(out); return true;
  }
  // czy da się stanąć w tym miejscu (na podobnej wysokości)
  wolne(x, y, z) { const i = Math.floor((x - this.g[0]) / this.R), j = Math.floor((z - this.g[1]) / this.R); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return false; const L = this.kom[j * this.nx + i]; if (!L) return false; for (const q of L) if (Math.abs(this.Y[q] - y) < 0.6) return true; return false; }
  prosto(a, b) { const { X, Y, Z } = this, dx = X[b] - X[a], dz = Z[b] - Z[a], n = Math.ceil(Math.hypot(dx, dz) / 0.2); let y = Y[a]; for (let i = 1; i < n; i++) { const x = X[a] + dx * i / n, z = Z[a] + dz * i / n, L = this.kom[Math.floor((z - this.g[1]) / this.R) * this.nx + Math.floor((x - this.g[0]) / this.R)]; if (!L) return false; let ok = false; for (const q of L) if (Math.abs(Y[q] - y) < 0.46 && this.kosz[q] < 1.8) { y = Y[q]; ok = true; break; } if (!ok) return false; } return Math.abs(Y[b] - y) < 0.4; }
}
const ROGI = [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]], RX = ROGI.map((r) => r[0]), RZ = ROGI.map((r) => r[1]);
