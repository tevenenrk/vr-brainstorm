// Gotowe elementy map: okna, drzwi, fasady, skrzynie, beczki, worki z piaskiem, palmy, stragany, latarnie, kable.
// Każda funkcja dostaje budowę B (budowa.js) i sama dokłada kolizję tam, gdzie trzeba.
export function losuj(z) { let s = z | 0; return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const SCIANA = (nx, nz) => (nx > 0 ? 'px' : nx < 0 ? 'nx' : nz > 0 ? 'pz' : 'nz');
// płaski element na ścianie (okno, drzwi, brama): środek dołu (x, y, z) na powierzchni ściany, (nx, nz) kierunek na zewnątrz
export function naScianie(B, x, y, z, nx, nz, w, h, co, o = {}) {
  const g = o.gr ?? 0.07, a = Math.abs(nx) ? [Math.min(0, nx * g), Math.max(0, nx * g), -w / 2, w / 2] : [-w / 2, w / 2, Math.min(0, nz * g), Math.max(0, nz * g)];
  B.k(x + a[0], y, z + a[2], x + a[1], y + h, z + a[3], { b: o.rama || 'tynk', [SCIANA(nx, nz)]: co }, { duch: true, kol: [1, 1, 1], gest: 6, ...o });
}
export function okno(B, x, y, z, nx, nz, w = 1.5, h = 1.5, o = {}) {
  naScianie(B, x, y, z, nx, nz, w, h, o.noc ? 'okno_noc' : 'okno', { mocS: o.noc ? 1.6 : 0, ...o });
  const q = 0.1, L = w * 0.56; B.k(x - (nz ? L / 2 : 0) + (nx < 0 ? -q - 0.07 : 0), y - 0.08, z - (nx ? L / 2 : 0) + (nz < 0 ? -q - 0.07 : 0), x + (nz ? L / 2 : 0) + (nx > 0 ? q + 0.07 : 0), y, z + (nx ? L / 2 : 0) + (nz > 0 ? q + 0.07 : 0), 'beton', { duch: true, gest: 4, kol: [1.2, 1.15, 1.05] });
}
export const drzwi = (B, x, y, z, nx, nz, o = {}) => { naScianie(B, x, y, z, nx, nz, o.w || 1.15, o.h || 2.25, 'drzwi', { rama: 'beton', ...o }); };
export const brama = (B, x, y, z, nx, nz, w = 3, h = 2.8, o = {}) => naScianie(B, x, y, z, nx, nz, w, h, 'brama', { rama: 'beton', ...o });
// cała kamienica w tle: bryła, cokół, gzyms, okna i drzwi na jednej ścianie frontowej
export function fasada(B, x0, z0, x1, z1, H, nx, nz, los, o = {}) {
  const kol = o.kol || [1, 1, 1], mat = o.mat || 'tynk'; B.k(x0, 0, z0, x1, H, z1, { b: mat, g: o.dach || 'beton' }, { kol, gest: 5, bez: ['d', ...(o.bez || [])] });
  const os = nz ? 'x' : 'z', a0 = nz ? x0 : z0, a1 = nz ? x1 : z1, f = nz > 0 ? z1 : nz < 0 ? z0 : nx > 0 ? x1 : x0, L = a1 - a0, p = (a, y, w, h, gr, m, q) => (os === 'x' ? B.k(a - w / 2, y, f + (nz < 0 ? -gr : 0), a + w / 2, y + h, f + (nz > 0 ? gr : 0), m, q) : B.k(f + (nx < 0 ? -gr : 0), y, a - w / 2, f + (nx > 0 ? gr : 0), y + h, a + w / 2, m, q));
  p((a0 + a1) / 2, 0, L, 0.55, 0.06, 'beton', { duch: true, kol: o.cokol || [0.9, 0.86, 0.8] }); p((a0 + a1) / 2, H - 0.28, L, 0.28, 0.16, 'beton', { duch: true, kol: [1.25, 1.18, 1.05], gest: 4 }); if (H > 5) p((a0 + a1) / 2, 3.15, L, 0.16, 0.08, 'beton', { duch: true, kol: [1.2, 1.14, 1.02], gest: 4 });
  const n = Math.max(1, Math.floor(L / 2.9)), kr = L / n, wst = os === 'x' ? (a, y, fn, ...r) => fn(B, a, y, f, 0, nz, ...r) : (a, y, fn, ...r) => fn(B, f, y, a, nx, 0, ...r);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + 0.5) * kr, r = los();
    if (o.parter !== false) { if (r < 0.3) wst(a, 0, drzwi, { kol: [[1, 1, 1], [0.6, 0.9, 1.3], [0.7, 1.2, 0.8]][(los() * 3) | 0] }); else if (r < 0.48 && kr > 2.6) wst(a, 0, brama, Math.min(2.5, kr - 0.5), 2.5, { kol: [[1, 1, 1], [0.5, 0.7, 0.9], [0.95, 0.6, 0.45]][(los() * 3) | 0] }); else wst(a, 1.15, okno, 1.45, 1.45, { noc: o.noc && los() < 0.4 }); }
    for (let y = 4.05; y + 1.7 < H; y += 3) { if (los() < 0.86) wst(a, y, okno, 1.45, 1.5, { noc: o.noc && los() < 0.45 }); if (los() < 0.16) p(a + 1.02, y - 0.3, 0.75, 0.5, 0.34, 'stal', { duch: true, kol: [2.4, 2.4, 2.3] }); }
  }
}
export function skrzynia(B, x, y, z, s = 1, o = {}) { return B.s(x, y, z, s, s, s, 'skrzynia', { kol: o.kol, ...o }); }
export function beczka(B, x, z, kol = [0.75, 0.3, 0.2], y = 0) {
  const r = 0.29, h = 0.88; B.toczony(x, y, z, [[0, h - 0.02], [r * 0.93, h - 0.02], [r, h], [r, h * 0.68], [r * 1.045, h * 0.66], [r, h * 0.63], [r, h * 0.36], [r * 1.045, h * 0.34], [r, h * 0.31], [r, 0]].reverse(), 'blacha', { kol, seg: 14 }); B.s(x, y, z, r * 1.9, h, r * 1.9, 'stal', { niewid: true, bezC: true });
}
export function opona(B, x, y, z) { B.toczony(x, y, z, [[0.17, 0.02], [0.3, 0], [0.33, 0.05], [0.33, 0.15], [0.3, 0.2], [0.17, 0.18], [0.16, 0.1]], 'asfalt', { kol: [0.55, 0.55, 0.55], seg: 14, dwust: true }); }
// worek z piaskiem: poduszkowata bryła
function worek(B, x, y, z, w, h, d, kat, kol) {
  const P = [], N = [], U = [], I = [], a = 8, b = 5, c = Math.cos(kat), s = Math.sin(kat), sg = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const f = i / a * Math.PI * 2, g = (j / b - 0.5) * Math.PI, X = sg(Math.cos(g), 0.45) * sg(Math.cos(f), 0.5), Y = sg(Math.sin(g), 0.8), Z = sg(Math.cos(g), 0.45) * sg(Math.sin(f), 0.5), nx = Math.cos(g) * Math.cos(f), ny = Math.sin(g) * 1.6, nz = Math.cos(g) * Math.sin(f), l = Math.hypot(nx, ny, nz); P.push(x + (X * w * c + Z * d * s) / 2, y + h / 2 + Y * h / 2, z + (-X * w * s + Z * d * c) / 2); N.push((nx * c + nz * s) / l, ny / l, (-nx * s + nz * c) / l); U.push(i / a * 1.6, j / b * 0.5); }
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = j * (a + 1) + i, e = q + a + 1; I.push(q, e, q + 1, e, e + 1, q + 1); } B.siatka(P, N, U, I, 'worek', { kol });
}
// mur z worków wzdłuż osi ('x' albo 'z'), środek (x, z)
export function worki(B, x, z, L, os = 'x', rz = 3, los = Math.random) {
  const w = 0.62, h = 0.24, n = Math.round(L / w); for (let r = 0; r < rz; r++) { const m = n - (r % 2); for (let i = 0; i < m; i++) { const a = (i - (m - 1) / 2) * w + (los() - 0.5) * 0.05, j = 0.85 + los() * 0.3; worek(B, x + (os === 'x' ? a : (los() - 0.5) * 0.05), r * h * 0.93, z + (os === 'x' ? (los() - 0.5) * 0.05 : a), w * 1.06, h * 1.1, 0.42, (os === 'x' ? 0 : Math.PI / 2) + (los() - 0.5) * 0.18, [1.15 * j, 1.1 * j, 1 * j]); } }
  B.s(x, 0, z, os === 'x' ? L : 0.4, rz * h, os === 'x' ? 0.4 : L, 'worek', { niewid: true, bezC: true });
}
export function palma(B, x, z, H = 6, los = Math.random, y = 0) {
  const P = [], N = [], U = [], I = [], n = 9, seg = 8, k = los() * 6.3, wyg = 0.5 + los() * 0.6, sr = (t) => [x + Math.cos(k) * wyg * t * t, y + H * t, z + Math.sin(k) * wyg * t * t];
  for (let j = 0; j <= n * 2; j++) { const t = j / (n * 2), c = sr(t), r = (0.2 - 0.09 * t) * (1 + (j % 2 ? 0.14 : 0)); for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832; P.push(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r); N.push(Math.cos(a), 0, Math.sin(a)); U.push(i / seg, t * 4); } if (j) for (let i = 0; i < seg; i++) { const q = (j - 1) * (seg + 1) + i, w = q + seg + 1; I.push(q, w, q + 1, w, w + 1, q + 1); } }
  B.siatka(P, N, U, I, 'worek', { kol: [0.75, 0.62, 0.5] }); B.s(x, y, z, 0.34, 2.4, 0.34, 'stal', { niewid: true, bezC: true });
  const g = sr(1), Lp = [], Ln = [], Lu = [], Li = [], lisci = 13;
  for (let q = 0; q < lisci; q++) {
    const a = q / lisci * 6.2832 + los() * 0.4, up = 0.25 + los() * 0.75, L = 2 + los() * 0.8, ca = Math.cos(a), sa = Math.sin(a), m = 7;
    for (const st of [-1, 1]) { const b0 = Lp.length / 3; for (let j = 0; j <= m; j++) { const t = j / m, d = L * t, h = up * d - 0.52 * d * d * (0.6 + up * 0.25), w = 0.36 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) ** 0.7 * (1 - t * 0.35), rr = d * 0.93; for (const e of [0, 1]) { Lp.push(g[0] + ca * rr - sa * st * w * e, g[1] + h - w * e * 0.55, g[2] + sa * rr + ca * st * w * e); Ln.push(-sa * st * 0.4 + ca * 0.2, 0.85, ca * st * 0.4 + sa * 0.2); Lu.push(t * 3, e * 0.4); } if (j) { const o = b0 + (j - 1) * 2; Li.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } }
  }
  B.siatka(Lp, Ln, Lu, Li, 'worek', { kol: [0.42, 0.95, 0.42], dwust: true, lisc: true });
}
// krzak: kilka poszarpanych kul
export function krzak(B, x, y, z, r = 0.5, los = Math.random) {
  for (let q = 0; q < 3; q++) { const P = [], N = [], U = [], I = [], a = 8, b = 5, R = r * (0.6 + los() * 0.5), cx = x + (los() - 0.5) * r, cz = z + (los() - 0.5) * r; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const f = i / a * 6.2832, g = (j / b - 0.5) * Math.PI, k = i === a ? 0 : i, e = R * (0.8 + 0.35 * Math.abs(Math.sin(k * 2.7 + j * 1.9 + q))); P.push(cx + Math.cos(g) * Math.cos(f) * e, y + R * 0.7 + Math.sin(g) * e * 0.9, cz + Math.cos(g) * Math.sin(f) * e); N.push(Math.cos(g) * Math.cos(f), Math.sin(g), Math.cos(g) * Math.sin(f)); U.push(i / a * 3, j / b * 2); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const o = j * (a + 1) + i, w = o + a + 1; I.push(o, w, o + 1, w, w + 1, o + 1); } B.siatka(P, N, U, I, 'worek', { kol: [0.4 + los() * 0.15, 0.85, 0.35], lisc: true }); }
}
// rurka / kabel między punktami, ze zwisem
export function kabel(B, a, b, zwis = 0.5, r = 0.014, kol = [0.1, 0.1, 0.1], n = 10) {
  const P = [], N = [], U = [], I = [], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l;
  for (let j = 0; j <= n; j++) { const t = j / n, x = a[0] + dx * t, y = a[1] + (b[1] - a[1]) * t - zwis * 4 * t * (1 - t), z = a[2] + dz * t; for (let i = 0; i < 3; i++) { const q = i * 2.0944, c = Math.cos(q), s = Math.sin(q); P.push(x + px * c * r, y + s * r, z + pz * c * r); N.push(px * c, s, pz * c); U.push(0, 0); } if (j) for (let i = 0; i < 3; i++) { const o = (j - 1) * 3, i2 = (i + 1) % 3; I.push(o + i, o + 3 + i, o + i2, o + 3 + i, o + 3 + i2, o + i2); } }
  B.siatka(P, N, U, I, 'stal', { kol, dwust: true, cienki: true });
}
export function slup(B, x, y0, y1, z, r = 0.045, kol = [0.5, 0.5, 0.5], mat = 'stal') { B.toczony(x, y0, z, [[r, 0], [r, y1 - y0], [0, y1 - y0]], mat, { kol, seg: 7 }); }
// markiza w pasy: przy ścianie na wysokości y, wysunięta o g
export function markiza(B, x, y, z, nx, nz, w, g = 1.6, kol = [1.5, 0.35, 0.3], op = 0.55) {
  const n = Math.max(3, Math.round(w / 0.45)); for (let i = 0; i < n; i++) { const a = -w / 2 + i * w / n, b = a + w / n, k = i % 2 ? [2, 1.95, 1.8] : kol, q = (u, d, h) => [x + (nz ? u * nz : 0) + nx * d, y + h, z + (nx ? -u * nx : 0) + nz * d]; B.plat(q(a, g, -op), q(b, g, -op), q(b, 0, 0), q(a, 0, 0), 'worek', { kol: k, n: 1, m: 3, dwust: true, zwis: 0 }); B.plat(q(a, g, -op - 0.22), q(b, g, -op - 0.22), q(b, g, -op), q(a, g, -op), 'worek', { kol: k, n: 1, m: 1, dwust: true }); }
}
// stragan: słupki, daszek, lada i towar
export function stragan(B, x, z, obr, los, kol = [1.5, 0.35, 0.3]) {      // obr: 0 → dłuższy bok wzdłuż x
  const w = obr ? 1.5 : 2.8, d = obr ? 2.8 : 1.5; for (const a of [-1, 1]) for (const b of [-1, 1]) slup(B, x + a * (w / 2 - 0.05), 0, 2.45, z + b * (d / 2 - 0.05), 0.035, [0.9, 0.7, 0.45], 'deski');
  const n = 6; for (let i = 0; i < n; i++) { const k = i % 2 ? [2, 1.95, 1.8] : kol; for (const s of [-1, 1]) { const u0 = -(obr ? d : w) / 2 - 0.15 + i * ((obr ? d : w) + 0.3) / n, u1 = u0 + ((obr ? d : w) + 0.3) / n, e = (obr ? w : d) / 2 + 0.25, q = (u, v, y) => (obr ? [x + v, y, z - u] : [x + u, y, z + v]); if (s > 0) B.plat(q(u0, e, 2.28), q(u1, e, 2.28), q(u1, 0, 2.8), q(u0, 0, 2.8), 'worek', { kol: k, n: 1, m: 2, dwust: true }); else B.plat(q(u1, -e, 2.28), q(u0, -e, 2.28), q(u0, 0, 2.8), q(u1, 0, 2.8), 'worek', { kol: k, n: 1, m: 2, dwust: true }); } }
  B.s(x, 0, z, w - 0.1, 0.86, d - 0.1, 'deski', { kol: [1.1, 1, 0.9], obrT: !!obr });
  const T = [[1.9, 0.5, 0.2], [0.9, 1.1, 0.25], [1.8, 1.3, 0.3], [1.2, 0.35, 0.3], [0.5, 0.95, 0.35]]; for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.62, px = obr ? x : x + a, pz = obr ? z + a : z; B.s(px, 0.86, pz, 0.54, 0.16, 0.54, 'deski', { duch: true, kol: [1.3, 1.2, 1], gest: 5 }); const c = T[(los() * 5) | 0]; for (let j = 0; j < 9; j++) { const r = 0.085; B.toczony(px + ((j % 3) - 1) * 0.15 + (los() - 0.5) * 0.04, 0.95 + los() * 0.03, pz + (((j / 3) | 0) - 1) * 0.15, [[0, 0], [r * 0.8, r * 0.4], [r, r], [r * 0.7, r * 1.7], [0, r * 2]], 'worek', { kol: c, seg: 6 }); } }
}
export function latarnia(B, x, z, H = 4.2, nx = 1, nz = 0, swiatlo = null) {
  B.toczony(x, 0, z, [[0.13, 0], [0.13, 0.35], [0.075, 0.45], [0.055, H - 0.1], [0.05, H], [0, H]], 'stal', { kol: [0.32, 0.36, 0.36], seg: 8 }); B.s(x, 0, z, 0.2, 2.5, 0.2, 'stal', { niewid: true, bezC: true });
  kabel(B, [x, H - 0.05, z], [x + nx * 0.9, H + 0.05, z + nz * 0.9], -0.12, 0.03, [0.32, 0.36, 0.36], 5); B.s(x + nx * 0.95, H - 0.06, z + nz * 0.95, nx ? 0.5 : 0.2, 0.09, nz ? 0.5 : 0.2, 'stal', { duch: true, kol: [0.5, 0.55, 0.55], gest: 3 });
  if (swiatlo) { B.s(x + nx * 0.95, H - 0.09, z + nz * 0.95, nx ? 0.42 : 0.14, 0.03, nz ? 0.42 : 0.14, 'tynk', { duch: true, mocS: 9, kol: swiatlo.kol, bezC: true }); B.lampa(x + nx * 0.95, H - 0.16, z + nz * 0.95, swiatlo.kol, swiatlo.moc, { dol: true }); }
}
export function donica(B, x, z, w, d, los) { B.s(x, 0, z, w, 0.55, d, { b: 'beton', g: 'piach' }, { kol: [1.25, 1.18, 1.05], kolG: [0.6, 0.5, 0.45] }); const n = Math.max(1, Math.round(Math.max(w, d) / 0.8)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n - 0.5; krzak(B, x + (w > d ? a * w : 0), 0.5, z + (w > d ? 0 : a * d), 0.42, los); } }
// kontener: blacha falista z ramą, drzwi na jednym końcu; os 'x' albo 'z' (dłuższy bok), dlugosc 6 albo 12
export function kontener(B, x, y, z, os, L, kol, o = {}) {
  const w = 2.44, h = 2.6, X = os === 'x' ? L : w, Z = os === 'x' ? w : L, r = 0.09, c = kol.map((v) => v * 0.75);
  if (!o.otwarty) B.s(x, y, z, X - 0.06, h - 0.04, Z - 0.06, { b: 'blacha', g: 'blacha' }, { kol, obrT: os === 'x', ...o });
  else { const g = 0.05, m = { b: 'blacha' }; if (os === 'x') { for (const s of [-1, 1]) B.s(x, y, z + s * (w / 2 - 0.05), X - 0.06, h - 0.04, g, m, { kol }); if (o.otwarty === 1) B.s(x - L / 2 + 0.06, y, z, g, h - 0.04, w - 0.15, m, { kol }); } else { for (const s of [-1, 1]) B.s(x + s * (w / 2 - 0.05), y, z, g, h - 0.04, Z - 0.06, m, { kol }); if (o.otwarty === 1) B.s(x, y, z - L / 2 + 0.06, w - 0.15, h - 0.04, g, m, { kol }); }
    B.s(x, y + h - 0.1, z, X - 0.04, 0.06, Z - 0.04, 'blacha', { kol, obrT: os === 'x' }); B.s(x, y, z, X - 0.04, 0.07, Z - 0.04, 'deski', { kol: [0.8, 0.75, 0.7] }); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.s(x + a * (X / 2 - r / 2), y, z + b * (Z / 2 - r / 2), r, h, r, 'stal', { kol: c.map((v) => v * 1.6), duch: true, gest: 4, bezC: true });
  for (const yy of [0, h - r]) for (const b of [-1, 1]) { B.s(x, y + yy, z + b * (Z / 2 - r / 2), X - r * 2, r, r, 'stal', { kol: c.map((v) => v * 1.6), duch: true, gest: 4, bezC: true }); if (!(o.otwarty && yy === 0)) B.s(x + b * (X / 2 - r / 2), y + yy, z, r, r, Z - r * 2, 'stal', { kol: c.map((v) => v * 1.6), duch: true, gest: 4, bezC: true }); }
}
export function paleta(B, x, y, z, n = 1) { for (let i = 0; i < n; i++) { const q = y + i * 0.15; for (const a of [-0.5, 0, 0.5]) B.s(x + a, q, z, 0.1, 0.1, 0.9, 'deski', { duch: true, gest: 3 }); B.s(x, q + 0.1, z, 1.2, 0.035, 1, 'deski', { duch: i < n - 1, kol: [1.15, 1.05, 0.95], gest: 5 }); } B.s(x, y, z, 1.2, n * 0.15 - 0.02, 1, 'deski', { niewid: true, bezC: true }); }
