// Budowanie map do strzelanki i walki wręcz z prostych klocków. Ten sam plik działa w grze i w narzędziu,
// które z wyprzedzeniem liczy światło (narzedzia/arena-swiatlo.mjs) — dlatego nie używa three.js.
// Osie: x w prawo, y w górę, z do widza; wszystko w metrach.

export const WARSTWY = ['tynk', 'tynk_odpadl', 'cegla', 'beton', 'piach', 'bruk', 'asfalt', 'blacha', 'deski', 'skrzynia', 'dachowka', 'kafle', 'stal', 'worek', 'okno', 'drzwi', 'brama', 'okno_noc', 'witryna'];
// zestawy tekstur: [plik, które warstwy z niego wziąć]; mapa wybiera zestaw polem „tekstury”
export const W_KLUB = ['marmur', 'dywan', 'parkiet', 'tapeta', 'plytki', 'skora', 'boazeria', 'butelki', 'obraz', 'obraz2', 'ekran'];
export const W_ZAMEK = ['mur', 'ciosy', 'plyty', 'gont', 'belki', 'sloma', 'wrota', 'choragiew', 'choragiew2', 'okno_zam', 'plecionka'];
export const ZESTAWY = { zamek: [['tex.webp', WARSTWY, ['tynk', 'piach', 'skrzynia', 'stal', 'okno']], ['tex_zamek.webp', W_ZAMEK, W_ZAMEK]], ulica: [['tex.webp', WARSTWY, WARSTWY]], klub: [['tex.webp', WARSTWY, ['tynk', 'cegla', 'beton', 'asfalt', 'blacha', 'deski', 'skrzynia', 'stal', 'worek', 'drzwi']], ['tex_klub.webp', W_KLUB, W_KLUB]] };
export const NR = Object.fromEntries([...WARSTWY, ...W_KLUB, ...W_ZAMEK].map((n, i) => [n, i]));
const SKALA = { mur: 3.2, ciosy: 3.2, plyty: 4.4, gont: 2.3, belki: 1.5, sloma: 1.6, plecionka: 3, marmur: 3, dywan: 2.4, parkiet: 1.7, tapeta: 1.8, plytki: 1.2, skora: 1.1, boazeria: 1.3, tynk: 3, tynk_odpadl: 3.4, cegla: 2, beton: 3.2, piach: 5, bruk: 3, asfalt: 5, blacha: 2.4, deski: 1.6, dachowka: 2, kafle: 2.4, stal: 2, worek: 0.8 };      // ile metrów ma jeden kafelek; brak = obrazek na całą ściankę
export const LM = 1024;      // szerokość mapy światła
const E = 1e-3;

export class Budowa {
  constructor() { this.kloc = []; this.siatki = []; this.lampy = []; this.start = [[], []]; this.modele = []; this.napisy = []; this.neony = []; this.rzeczy = []; this.strefy = []; this.drzwi = []; this.t = (x, z) => [x, z]; this.obr = 0; }
  // to samo dwa razy: raz normalnie, raz obrócone o 180° (mapa sprawiedliwa dla obu drużyn); fn(strona)
  sym(fn) { fn(0); const t = this.t; this.obr = 1; this.t = (x, z) => { const [a, b] = t(x, z); return [-a, -b]; }; fn(1); this.t = t; this.obr = 0; }
  // klocek; mat: nazwa albo { b: boki, g: góra, d: dół, px, nx, pz, nz }; opcje: kol (barwa), duch (bez kolizji), niewid (tylko kolizja i cień), bezC (nie rzuca cienia), gest (gęstość mapy światła), skala, obrT (tekstura obrócona), mocS (świeci samo)
  k(x0, y0, z0, x1, y1, z1, mat, o = {}) {
    let [a, b] = this.t(x0, z0), [c, d] = this.t(x1, z1); if (a > c) [a, c] = [c, a]; if (b > d) [b, d] = [d, b];
    if (typeof mat === 'object' && this.obr) mat = { ...mat, px: mat.nx, nx: mat.px, pz: mat.nz, nz: mat.pz };
    const B = { x0: a, y0: Math.min(y0, y1), z0: b, x1: c, y1: Math.max(y0, y1), z1: d, mat, ...o }; this.kloc.push(B); return B;
  }
  // klocek podany środkiem podstawy
  s(x, y, z, w, h, d, mat, o) { return this.k(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, mat, o); }
  // ściana z otworami; os 'x' (biegnie wzdłuż x) albo 'z'; p: środek grubości; otwory [[od, do, y0, y1], …] we współrzędnych wzdłuż ściany
  sciana(os, a0, a1, p, y0, y1, mat, otwory = [], gr = 0.24, o = {}) {
    const g = gr / 2, daj = (u0, u1, v0, v1) => { if (u1 - u0 < E || v1 - v0 < E) return; if (os === 'x') this.k(u0, v0, p - g, u1, v1, p + g, mat, o); else this.k(p - g, v0, u0, p + g, v1, u1, mat, o); };
    let u = a0; for (const [q0, q1, w0, w1] of [...otwory].sort((a, b) => a[0] - b[0])) { daj(u, q0, y0, y1); daj(q0, q1, y0, Math.max(y0, w0)); daj(q0, q1, Math.min(y1, w1), y1); u = q1; } daj(u, a1, y0, y1);
  }
  // schody: kierunek (dx, dz) w górę, start w (x, z) na poziomie y, szerokość w
  schody(x, y, z, dx, dz, w, wys, mat = 'beton', st = 0.2, gl = 0.29, o = {}) {
    const n = Math.round(wys / st), s = wys / n; for (let i = 0; i < n; i++) { const a = i * gl, b = (i + 1) * gl, px = Math.abs(dz) * w / 2, pz = Math.abs(dx) * w / 2, y0 = o.pelne === false ? Math.max(y, y + i * s - 0.12) : y; this.k(x + dx * a - px, y0, z + dz * a - pz, x + dx * b + px, y + (i + 1) * s, z + dz * b + pz, mat, { gest: 5, stopien: true, ...o }); }
    return n * gl;
  }
  // dowolna siatka: P, N, U, I, mat, kol; zwraca indeks; dwust: widoczna z obu stron
  siatka(P, N, U, I, mat, o = {}) {
    if (this.obr) { P = P.slice(); N = N.slice(); for (let i = 0; i < P.length; i += 3) { P[i] = -P[i]; P[i + 2] = -P[i + 2]; N[i] = -N[i]; N[i + 2] = -N[i + 2]; } }
    this.siatki.push({ P, N, U, I, mat, kol: o.kol || [1, 1, 1], ...o });
  }
  // walec / bryła obrotowa: profil [[promień, y], …] wokół osi pionowej
  toczony(x, y, z, prof, mat, o = {}) {
    const seg = o.seg || 12, P = [], N = [], U = [], I = [], sk = SKALA[mat] || 1; let L = 0;
    for (let j = 0; j < prof.length; j++) {
      const [r, h] = prof[j], a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)]; let nr = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (j) L += Math.hypot(r - a[0], h - a[1]);
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); P.push(x + r * c, y + h, z + r * s); N.push(nr * c, ny, nr * s); U.push(i / seg * Math.max(1, Math.round(6.28 * Math.max(r, 0.1) / sk)), L / sk); }
      if (j) for (let i = 0; i < seg; i++) { const q = (j - 1) * (seg + 1) + i, w = q + seg + 1; I.push(q, w, q + 1, w, w + 1, q + 1); }
    }
    this.siatka(P, N, U, I, mat, o);
  }
  // czworokąt z podziałem (markizy, dachy, płachty): rogi a, b, c, d (a–b dół, d–c góra), zwis w środku
  plat(a, b, c, d, mat, o = {}) {
    const n = o.n || 4, m = o.m || 4, P = [], N = [], U = [], I = [], sk = o.skala || SKALA[mat] || 1, dl = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), W = dl(a, b) / sk, H = dl(a, d) / sk, zw = o.zwis || 0;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / m, q = [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v); q[1] -= zw * 4 * u * (1 - u) * 4 * v * (1 - v) * 0.5 + (o.fala || 0) * Math.sin(u * 19) * (1 - v); P.push(...q); U.push(u * W, v * H); N.push(0, 0, 0); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i, w = q + n + 1; I.push(q, q + 1, w, q + 1, w + 1, w); }
    normalne(P, I, N); this.siatka(P, N, U, I, mat, o);
  }
  // obrócona skrzynia (dowolny kąt wokół y) — wygląd; kolizję dodaje się osobno
  bryla(x, y, z, w, h, d, kat, mat, o = {}) {
    const P = [], N = [], U = [], I = [], c = Math.cos(kat), s = Math.sin(kat), sk = o.skala || SKALA[mat] || 0, k = o.poch || 0, kc = Math.cos(k), ks = Math.sin(k);
    for (const [n, u, v, a, b] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0], d, h], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], d, h], [[0, 1, 0], [1, 0, 0], [0, 0, -1], w, d], [[0, -1, 0], [1, 0, 0], [0, 0, 1], w, d], [[0, 0, 1], [1, 0, 0], [0, 1, 0], w, h], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], w, h]]) {
      const q = P.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 1, 2].map((i) => (n[i] + u[i] * e + v[i] * f) * [w, h, d][i] / 2), r = [p[0], p[1] * kc - p[2] * ks, p[1] * ks + p[2] * kc], m = [n[0], n[1] * kc - n[2] * ks, n[1] * ks + n[2] * kc];
        P.push(x + r[0] * c + r[2] * s, y + h / 2 + r[1], z - r[0] * s + r[2] * c); N.push(m[0] * c + m[2] * s, m[1], -m[0] * s + m[2] * c); U.push((e + 1) / 2 * (sk ? a / sk : 1), (f + 1) / 2 * (sk ? b / sk : 1));
      } I.push(q, q + 1, q + 2, q, q + 2, q + 3);
    }
    this.siatka(P, N, U, I, mat, o);
  }
  lampa(x, y, z, kol, moc, o = {}) { const [a, b] = this.t(x, z); this.lampy.push({ x: a, y, z: b, kol, moc, r: 0.12, ...o }); }
  miejsce(d, x, z, y = 0) { const [a, b] = this.t(x, z); this.start[d].push([a, y, b]); }
  // gotowy model z paczki (auto itp.): rysuje go gra, tu tylko miejsce i kolizja
  model(nazwa, x, z, kat, wym, o = {}) { const [a, b] = this.t(x, z); this.modele.push({ nazwa, x: a, y: o.y || 0, z: b, kat: kat + (this.obr ? Math.PI : 0), ...o }); const [w, h, d] = wym; for (const [u, v, q, r] of o.bryly || [[w, h, d, 0]]) { const B = this.s(x, (o.y || 0) + (r || 0), z, u, v, q, 'stal', { niewid: true }); B.auto = true; } }
  // napis na ścianie (szyld): środek, kierunek patrzenia (nx, nz)
  napis(txt, x, y, z, nx, nz, w, h, o = {}) { const [a, b] = this.t(x, z), s = this.obr ? -1 : 1; this.napisy.push({ txt, x: a, y, z: b, nx: nx * s, nz: nz * s, w, h, ...o }); }
}
export function normalne(P, I, N) {
  for (let i = 0; i < N.length; i++) N[i] = 0;
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
}

// ---------- ścianki do narysowania + miejsce każdej na mapie światła ----------
// kierunki: normalna n, wektory u (w prawo) i v (w górę) widziane z zewnątrz
const KIER = [['px', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['nx', [-1, 0, 0], [0, 0, 1], [0, 1, 0]], ['g', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['d', [0, -1, 0], [1, 0, 0], [0, 0, 1]], ['pz', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['nz', [0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
export function scianki(B, gestosc = 7) {
  const K = B.kloc.filter((k) => !k.niewid), S = [], siat = siec(K, 4);
  const wSrodku = (x, y, z, ja) => { const L = siat.w(x, z); for (const q of L) { const k = K[q]; if (k !== ja && x > k.x0 - E && x < k.x1 + E && y > k.y0 - E && y < k.y1 + E && z > k.z0 - E && z < k.z1 + E) return true; } return false; };
  for (const k of K) for (const [nz, n, u, v] of KIER) {
    if (nz === 'd' && k.y0 < 0.01 || k.bez?.includes(nz)) continue;
    const w = [k.x1 - k.x0, k.y1 - k.y0, k.z1 - k.z0], c = [(k.x0 + k.x1) / 2, (k.y0 + k.y1) / 2, (k.z0 + k.z1) / 2], W = Math.abs(u[0]) * w[0] + Math.abs(u[1]) * w[1] + Math.abs(u[2]) * w[2], H = Math.abs(v[0]) * w[0] + Math.abs(v[1]) * w[1] + Math.abs(v[2]) * w[2], G = Math.abs(n[0]) * w[0] + Math.abs(n[1]) * w[1] + Math.abs(n[2]) * w[2];
    const o = [0, 1, 2].map((i) => c[i] + n[i] * G / 2 - u[i] * W / 2 - v[i] * H / 2);      // lewy dolny róg
    // ścianka całkiem zasłonięta innym klockiem jest niepotrzebna; częściowo zasłonięta kurczy się do odkrytej części
    const nu = Math.max(2, Math.min(60, Math.ceil(W / 0.25))), nv = Math.max(2, Math.min(60, Math.ceil(H / 0.25))); let u0 = 9e9, u1 = -1, v0 = 9e9, v1 = -1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = (i + 0.5) / nu * W, b = (j + 0.5) / nv * H, x = o[0] + u[0] * a + v[0] * b + n[0] * 0.004, y = o[1] + u[1] * a + v[1] * b + n[1] * 0.004, z = o[2] + u[2] * a + v[2] * b + n[2] * 0.004; if (!wSrodku(x, y, z, k)) { u0 = Math.min(u0, i); u1 = Math.max(u1, i + 1); v0 = Math.min(v0, j); v1 = Math.max(v1, j + 1); } }
    if (u1 < 0) continue;
    u0 = Math.max(0, u0 - 1); v0 = Math.max(0, v0 - 1); u1 = Math.min(nu, u1 + 1); v1 = Math.min(nv, v1 + 1);
    const a0 = u0 / nu * W, a1 = u1 / nu * W, b0 = v0 / nv * H, b1 = v1 / nv * H, m = typeof k.mat === 'string' ? k.mat : k.mat[nz] || (nz !== 'g' && nz !== 'd' ? k.mat.b : null) || k.mat.b, sk = k.skala || SKALA[m];
    const f = { n, u, v, o: [0, 1, 2].map((i) => o[i] + u[i] * a0 + v[i] * b0), W: a1 - a0, H: b1 - b0, mat: m, kol: nz === 'g' && k.kolG || k.kolS?.[nz] || k.kol || [1, 1, 1], k, gest: k.gest || gestosc, sw: k.mocS || 0 };
    // uv tekstury: położenie w świecie (łączenia sąsiednich klocków się zgadzają) albo cały obrazek na ściankę
    if (sk) { const p = f.o, U = u[0] * p[0] + u[1] * p[1] + u[2] * p[2], Vv = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; f.uv = [U / sk, Vv / sk, (U + f.W) / sk, (Vv + f.H) / sk]; if (nz === 'g' || nz === 'd' ? k.obrT : k.obrB) f.obrT = true; if (k.lok) { f.uv[2] -= f.uv[0]; f.uv[3] -= f.uv[1]; f.uv[0] = f.uv[1] = 0; } }
    else f.uv = [a0 / W, b0 / H, a1 / W, b1 / H];
    S.push(f);
  }
  // pakowanie prostokątów na półki
  for (const f of S) { f.lw = Math.min(LM - 4, Math.max(2, Math.ceil(f.W * f.gest) + 1)); f.lh = Math.min(LM - 4, Math.max(2, Math.ceil(f.H * f.gest) + 1)); }
  const L = [...S].sort((a, b) => b.lh - a.lh || b.lw - a.lw); let y = 1; const polki = [];
  for (const f of L) { let p = polki.find((q) => q.x + f.lw + 2 <= LM && q.h >= f.lh && q.h <= f.lh * 1.35 + 2); if (!p) { p = { x: 1, y, h: f.lh }; y += f.lh + 2; polki.push(p); } f.lx = p.x; f.ly = p.y; p.x += f.lw + 2; }
  return { S, wys: Math.ceil((y + 1) / 4) * 4 };
}
// podział na kratki w poziomie: szybkie pytanie „jakie klocki są w pobliżu”
export function siec(K, r = 2) {
  const m = new Map(), kl = (i, j) => i * 4096 + j, pusta = []; K.forEach((k, n) => { for (let i = Math.floor(k.x0 / r - 0.01); i <= Math.floor(k.x1 / r + 0.01); i++) for (let j = Math.floor(k.z0 / r - 0.01); j <= Math.floor(k.z1 / r + 0.01); j++) { const q = kl(i, j); let L = m.get(q); if (!L) m.set(q, L = []); L.push(n); } });
  // dodaj: klocek dopisany później (drzwi) trafia do tych samych kratek pod numerem n
  return { r, w: (x, z) => m.get(kl(Math.floor(x / r), Math.floor(z / r))) || pusta, dodaj(k, n) { for (let i = Math.floor(k.x0 / r - 0.01); i <= Math.floor(k.x1 / r + 0.01); i++) for (let j = Math.floor(k.z0 / r - 0.01); j <= Math.floor(k.z1 / r + 0.01); j++) { const q = kl(i, j); let L = m.get(q); if (!L) m.set(q, L = []); L.push(n); } } };
}
export function suma(B) { let h = 7; const d = (v) => { h = Math.imul(h ^ Math.round(v * 1000), 16777619) >>> 0; }; for (const k of B.kloc) { d(k.x0); d(k.y0); d(k.z0); d(k.x1); d(k.y1); d(k.z1); d(k.gest || 0); d(k.niewid ? 1 : 0); } for (const s of B.siatki) { d(s.P.length); d(s.P[0]); d(s.P[1]); } return h; }
