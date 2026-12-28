// Liczy z wyprzedzeniem światło map „Strzelanki” i „Walki”: słońce, niebo, lampy, cienie i światło odbite od ścian.
//   LODTOOL=<folder z zainstalowanym sharp> node narzedzia/arena-swiatlo.mjs assets/arena <mapa> [liczba promieni]
// Wynik: <mapa>.webp (mapa światła dla klocków) i <mapa>.bin (światło w wierzchołkach siatek i siatka próbek dla postaci).
import { Worker, isMainThread, workerData, parentPort } from 'worker_threads';
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs'; import os from 'os'; import { fileURLToPath } from 'url';
import { mapa } from '../src/arena/mapy.js';
import { scianki, siec, suma, LM, NR } from '../src/arena/budowa.js';
const ALB = [[0.624, 0.58, 0.492], [0.509, 0.446, 0.374], [0.273, 0.119, 0.078], [0.313, 0.304, 0.274], [0.445, 0.3, 0.14], [0.259, 0.209, 0.141], [0.084, 0.084, 0.088], [0.678, 0.677, 0.676], [0.272, 0.144, 0.058], [0.32, 0.174, 0.062], [0.246, 0.06, 0.022], [0.339, 0.238, 0.168], [0.225, 0.235, 0.253], [0.356, 0.259, 0.119], [0.198, 0.246, 0.221], [0.15, 0.073, 0.033], [0.484, 0.492, 0.489], [0.349, 0.319, 0.222], [0.4, 0.272, 0.16],
  [0.017, 0.016, 0.019], [0.141, 0.028, 0.013], [0.153, 0.055, 0.017], [0.305, 0.271, 0.221], [0.674, 0.693, 0.663], [0.21, 0.19, 0.181], [0.118, 0.038, 0.012], [0.523, 0.323, 0.155], [0.149, 0.076, 0.025], [0.319, 0.245, 0.179], [0.022, 0.072, 0.057],
  [0.244, 0.213, 0.164], [0.38, 0.329, 0.239], [0.208, 0.173, 0.119], [0.16, 0.11, 0.062], [0.152, 0.076, 0.029], [0.227, 0.149, 0.036], [0.097, 0.049, 0.023], [0.23, 0.086, 0.022], [0.117, 0.118, 0.115], [0.168, 0.158, 0.119], [0.593, 0.483, 0.293]];
export const ZAKRES = 6;      // największa jasność zapisana na mapie
const D = workerData || { dir: process.argv[2], id: process.argv[3], N: +(process.argv[4] || 64) };
const M = mapa(D.id), B = M.B, { S, wys } = scianki(B, M.gestosc || 7);

// ---- trójkąty i drzewo (BVH) ----
const T = []; const nr = [];      // nr: [rodzaj, indeks, trójkąt w siatce]
S.forEach((f, i) => { if (f.k.bezC) return; const p = (a, b) => [0, 1, 2].map((k) => f.o[k] + f.u[k] * a + f.v[k] * b), A = p(0, 0), C = p(f.W, 0), E = p(f.W, f.H), G = p(0, f.H); T.push([A, C, E], [A, E, G]); nr.push([0, i, 0], [0, i, 1]); });
B.siatki.forEach((s, i) => { if (s.cienki) return; for (let t = 0; t < s.I.length; t += 3) { T.push([0, 1, 2].map((k) => { const q = s.I[t + k] * 3; return [s.P[q], s.P[q + 1], s.P[q + 2]]; })); nr.push([1, i, t]); } });
for (const k of B.kloc) if (k.auto) for (const [n, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [0, 1]) { const lo = [k.x0, k.y0, k.z0], hi = [k.x1, k.y1, k.z1], p = (a, b) => { const q = []; q[n] = s ? hi[n] : lo[n]; q[u] = a ? hi[u] : lo[u]; q[v] = b ? hi[v] : lo[v]; return q; }; T.push([p(0, 0), p(1, 0), p(1, 1)], [p(0, 0), p(1, 1), p(0, 1)]); nr.push([2, 0, 0], [2, 0, 0]); }
const nT = T.length, V0 = new Float32Array(nT * 3), E1 = new Float32Array(nT * 3), E2 = new Float32Array(nT * 3), por = new Uint32Array(nT).map((_, i) => i);
const lo = new Float32Array(nT * 3), hi = new Float32Array(nT * 3), sr = new Float32Array(nT * 3);
T.forEach((t, i) => { for (let k = 0; k < 3; k++) { V0[i * 3 + k] = t[0][k]; E1[i * 3 + k] = t[1][k] - t[0][k]; E2[i * 3 + k] = t[2][k] - t[0][k]; lo[i * 3 + k] = Math.min(t[0][k], t[1][k], t[2][k]); hi[i * 3 + k] = Math.max(t[0][k], t[1][k], t[2][k]); sr[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; } });
const wz = new Float32Array(nT * 4 * 6), info = new Int32Array(nT * 4 * 2); let nw = 0;
function drzewo(a, b) {
  const w = nw++, q = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9], c = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) { const t = por[i] * 3 + k; q[k] = Math.min(q[k], lo[t]); q[k + 3] = Math.max(q[k + 3], hi[t]); c[k] = Math.min(c[k], sr[t]); c[k + 3] = Math.max(c[k + 3], sr[t]); } wz.set(q, w * 6);
  if (b - a <= 4) { info[w * 2] = -(a + 1); info[w * 2 + 1] = b - a; return w; }
  // podział według kosztu powierzchni (12 koszyków)
  let naj = 9e18, os0 = 0, pr = 0; const K = 12; for (let os = 0; os < 3; os++) { const L = c[os + 3] - c[os]; if (L < 1e-6) continue; const n = new Int32Array(K), bx = Array.from({ length: K }, () => [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]); for (let i = a; i < b; i++) { const t = por[i] * 3, j = Math.min(K - 1, ((sr[t + os] - c[os]) / L * K) | 0); n[j]++; for (let k = 0; k < 3; k++) { bx[j][k] = Math.min(bx[j][k], lo[t + k]); bx[j][k + 3] = Math.max(bx[j][k + 3], hi[t + k]); } }
    const pol = (z) => { const x = z[3] - z[0], y = z[4] - z[1], u = z[5] - z[2]; return x < 0 ? 0 : x * y + y * u + u * x; }, su = (z, y) => { for (let k = 0; k < 3; k++) { z[k] = Math.min(z[k], y[k]); z[k + 3] = Math.max(z[k + 3], y[k + 3]); } }; const P = []; let z = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9], m = 0; for (let j = 0; j < K - 1; j++) { su(z, bx[j]); m += n[j]; P[j] = pol(z) * m; } z = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; m = 0; for (let j = K - 1; j > 0; j--) { su(z, bx[j]); m += n[j]; const k = P[j - 1] + pol(z) * m; if (k < naj) { naj = k; os0 = os; pr = c[os] + L * j / K; } } }
  let i = a, j = b - 1; while (i <= j) { if (sr[por[i] * 3 + os0] < pr) i++; else { const t = por[i]; por[i] = por[j]; por[j--] = t; } } if (i === a || i === b) { i = (a + b) >> 1; por.subarray(a, b).sort((x, y) => sr[x * 3 + os0] - sr[y * 3 + os0]); }
  drzewo(a, i); info[w * 2] = drzewo(i, b); info[w * 2 + 1] = 0; return w;
}
drzewo(0, nT);
const stos = new Int32Array(96), H = { t: 0, tr: 0, u: 0, v: 0 };
function promien(ox, oy, oz, dx, dy, dz, tmax, dowolny) {
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); let sp = 0, w = 0, best = tmax, hit = -1;
  for (;;) {
    const o = w * 6, ax = (wz[o] - ox) * ix, bx = (wz[o + 3] - ox) * ix, ay = (wz[o + 1] - oy) * iy, by = (wz[o + 4] - oy) * iy, az = (wz[o + 2] - oz) * iz, bz = (wz[o + 5] - oz) * iz; const t0 = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz), 0), t1 = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz), best);
    if (t0 <= t1) {
      const n = info[w * 2]; if (n >= 0) { stos[sp++] = n; w++; continue; }
      const a = -n - 1, b = a + info[w * 2 + 1]; for (let i = a; i < b; i++) { const t = por[i], q = t * 3, ex = E1[q], ey = E1[q + 1], ez = E1[q + 2], fx = E2[q], fy = E2[q + 1], fz = E2[q + 2], px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (det > -1e-10 && det < 1e-10) continue; const inv = 1 / det, tx = ox - V0[q], ty = oy - V0[q + 1], tz = oz - V0[q + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const d = (fx * qx + fy * qy + fz * qz) * inv; if (d > 1e-4 && d < best) { best = d; hit = t; if (dowolny) return true; H.u = u; H.v = v; } }
    }
    if (!sp) break; w = stos[--sp];
  }
  if (dowolny) return false; if (hit < 0) return false; H.t = best; H.tr = hit; return true;
}
// ---- punkty do policzenia ----
const nLM = LM * wys; let nV = 0; const vOd = B.siatki.map((s) => { const a = nV; nV += s.P.length / 3; return a; }); const nP = nLM + nV;
const bity = isMainThread ? { dir: new SharedArrayBuffer(nP * 12), odb: new SharedArrayBuffer(nP * 12), odb2: new SharedArrayBuffer(nP * 12), stan: new SharedArrayBuffer(nP), licz: new SharedArrayBuffer(8) } : D.bity;
const dir = new Float32Array(bity.dir), odb = new Float32Array(bity.odb), odb2 = new Float32Array(bity.odb2), stan = new Uint8Array(bity.stan), licznik = new Int32Array(bity.licz);
let z = 1; const rnd = () => { z = Math.imul(z ^ z >>> 15, 0x2c1b3c6d); z = Math.imul(z ^ z >>> 12, 0x297a2d39); z ^= z >>> 15; return (z >>> 0) / 4294967296; };
{ const [a, b, c] = M.slonce ? M.slonce.kier : [0, 1, 0], l = Math.hypot(a, b, c); M.sl = [a / l, b / l, c / l]; }
const wkl = siec(B.kloc, 2), wBryle = (x, y, z0) => { for (const i of wkl.w(x, z0)) { const k = B.kloc[i]; if (!k.duch && !k.niewid && x > k.x0 + 1e-3 && x < k.x1 - 1e-3 && y > k.y0 + 1e-3 && y < k.y1 - 1e-3 && z0 > k.z0 + 1e-3 && z0 < k.z1 - 1e-3) return true; } return false; };
function niebo(dx, dy, dz, o) { const N = M.niebo, t = Math.max(0, dy) ** 0.45, z0 = dy < 0 ? (N.ziemia || N.horyzont) : null; for (let k = 0; k < 3; k++) o[k] = (z0 ? z0[k] * 0.4 : N.horyzont[k] * (1 - t) + N.gora[k] * t) * N.moc; if (N.poswiata) { const a = Math.max(0, dx * M.sl[0] + dz * M.sl[2]) * (1 - t); for (let k = 0; k < 3; k++) o[k] += N.poswiata[k] * a * a; } }
// światło prosto ze słońca i lamp
function wprost(x, y, z0, nx, ny, nz, o, dwu) {
  o[0] = o[1] = o[2] = 0;
  if (M.slonce) { let c = nx * M.sl[0] + ny * M.sl[1] + nz * M.sl[2]; if (dwu) c = Math.abs(c) * 0.75 + 0.2; if (c > 0) { let w = 0; const n = 6; for (let i = 0; i < n; i++) { const r = 0.011, a = M.sl[0] + (rnd() - 0.5) * r * 2, b = M.sl[1] + (rnd() - 0.5) * r * 2, d = M.sl[2] + (rnd() - 0.5) * r * 2; if (!promien(x, y, z0, a, b, d, 200, true)) w++; } w *= c * M.slonce.moc / n; for (let k = 0; k < 3; k++) o[k] += M.slonce.kol[k] * w; } }
  for (const l of B.lampy) { const R = l.r; let dx = l.x - x, dy = l.y - y, dz = l.z - z0; const d2 = dx * dx + dy * dy + dz * dz; if (d2 > (l.zas || 16) ** 2) continue; const d = Math.sqrt(d2); let c = (dx * nx + dy * ny + dz * nz) / d; if (dwu) c = Math.abs(c) * 0.7 + 0.25; if (c <= 0) continue; if (l.dol) c *= Math.max(0, dy / d) ** 0.7; if (l.kier) c *= Math.max(0, -(dx * l.kier[0] + dy * l.kier[1] + dz * l.kier[2]) / d) ** (l.wask || 1); let w = 0; for (let i = 0; i < 4; i++) { const a = dx + (rnd() - 0.5) * R * 2, b = dy + (rnd() - 0.5) * R * 2, e = dz + (rnd() - 0.5) * R * 2; if (!promien(x, y, z0, a, b, e, 0.985, true)) w += 0.25; } w *= c * l.moc / (d2 + 0.25) * Math.max(0, 1 - (d / (l.zas || 16)) ** 4); for (let k = 0; k < 3; k++) o[k] += l.kol[k] * w; }
}
const _n = [0, 0, 0];
// ile światła przychodzi z danego kierunku (niebo albo odbite od tego, w co trafił promień)
function radiancja(x, y, z0, dx, dy, dz, zr, o) {
  if (!promien(x, y, z0, dx, dy, dz, 200, false)) { niebo(dx, dy, dz, o); return; }
  const [r, i, t] = nr[H.tr]; if (r === 2) { o[0] = o[1] = o[2] = 0.05; return; } let q, a, kol, sw = 0;
  if (r === 0) { const f = S[i]; if (dx * f.n[0] + dy * f.n[1] + dz * f.n[2] > 0) { o[0] = o[1] = o[2] = 0; return; } const u = t ? H.u : H.u + H.v, v = t ? H.u + H.v : H.v; q = (f.ly + Math.round(v * (f.lh - 1))) * LM + f.lx + Math.round(u * (f.lw - 1)); a = ALB[NR[f.mat]]; kol = f.kol; sw = f.sw; } else { const s = B.siatki[i]; q = nLM + vOd[i] + s.I[t]; a = ALB[NR[s.mat]]; kol = s.kol; sw = s.mocS || 0; }
  for (let k = 0; k < 3; k++) o[k] = Math.min(0.9, a[k] * kol[k]) * (dir[q * 3 + k] + (zr ? zr[q * 3 + k] : 0) + sw);
}
const _r = [0, 0, 0];
function zbierz(x, y, z0, nx, ny, nz, n, zr, o) {
  o[0] = o[1] = o[2] = 0; const tx = Math.abs(ny) > 0.9 ? 1 : 0, ty = tx ? 0 : 1; let ux = ty * nz, uy = -tx * nz, uz = tx * ny - ty * nx; const l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, k1 = Math.round(Math.sqrt(n)), k2 = Math.round(n / k1);
  for (let i = 0; i < k1; i++) for (let j = 0; j < k2; j++) { const r2 = (i + rnd()) / k1, r = Math.sqrt(r2), f = (j + rnd()) / k2 * 6.28318, a = r * Math.cos(f), b = r * Math.sin(f), c = Math.sqrt(1 - r2); radiancja(x, y, z0, ux * a + vx * b + nx * c, uy * a + vy * b + ny * c, uz * a + vz * b + nz * c, zr, _r); o[0] += Math.min(_r[0], 6); o[1] += Math.min(_r[1], 6); o[2] += Math.min(_r[2], 6); }
  const m = 1 / (k1 * k2); o[0] *= m; o[1] *= m; o[2] *= m;
}
function kazdy(etap, i) {      // i: ścianka albo siatka
  const o = [0, 0, 0], cel = etap === 0 ? dir : etap === 1 ? odb : odb2, N = etap === 1 ? 16 : D.N; z = (i + 1) * 7919 + etap * 104729;
  const licz = (q, x, y, z0, nx, ny, nz, dwu) => { if (etap === 0) wprost(x, y, z0, nx, ny, nz, o, dwu); else zbierz(x, y, z0, nx, ny, nz, N, etap === 2 ? odb : null, o); cel[q * 3] = o[0]; cel[q * 3 + 1] = o[1]; cel[q * 3 + 2] = o[2]; stan[q] = 1; };
  if (i < S.length) { const f = S[i]; for (let b = 0; b < f.lh; b++) for (let a = 0; a < f.lw; a++) { const q = (f.ly + b) * LM + f.lx + a, u = Math.min(f.W - Math.min(0.012, f.W * 0.2), Math.max(Math.min(0.012, f.W * 0.2), a / (f.lw - 1) * f.W)), v = Math.min(f.H - Math.min(0.012, f.H * 0.2), Math.max(Math.min(0.012, f.H * 0.2), b / (f.lh - 1) * f.H)), p = [0, 1, 2].map((k) => f.o[k] + f.u[k] * u + f.v[k] * v + f.n[k] * 0.006); if (etap === 0 ? wBryle(...p) : stan[q] === 2) { stan[q] = 2; continue; } licz(q, ...p, ...f.n); } } else { const n = i - S.length, s = B.siatki[n]; for (let v = 0; v < s.P.length / 3; v++) { const k = v * 3, e = 0.02; licz(nLM + vOd[n] + v, s.P[k] + s.N[k] * e, s.P[k + 1] + s.N[k + 1] * e + (s.lisc ? 0.03 : 0), s.P[k + 2] + s.N[k + 2] * e, s.N[k], s.N[k + 1], s.N[k + 2], s.lisc || s.dwust); } }
}
const ileZadan = S.length + B.siatki.length;
function etapy(e) { for (;;) { const i = Atomics.add(licznik, 0, 6); if (i >= ileZadan) break; for (let j = i; j < Math.min(ileZadan, i + 6); j++) kazdy(e, j); } }
// wygładza światło odbite w obrębie jednej ścianki i zapełnia punkty schowane w innych klockach
function wygladz(A) { const t = new Float32Array(LM * 3 * 1100); for (const f of S) for (let r = 0; r < 2; r++) { for (let b = 0; b < f.lh; b++) for (let a = 0; a < f.lw; a++) { let s = 0; const c = [0, 0, 0]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const u = a + x, v = b + y; if (u < 0 || v < 0 || u >= f.lw || v >= f.lh) continue; const q = (f.ly + v) * LM + f.lx + u; if (stan[q] !== 1) continue; const w = (x ? 1 : 2) * (y ? 1 : 2); s += w; for (let k = 0; k < 3; k++) c[k] += A[q * 3 + k] * w; } for (let k = 0; k < 3; k++) t[(b * f.lw + a) * 3 + k] = s ? c[k] / s : 0; } for (let b = 0; b < f.lh; b++) for (let a = 0; a < f.lw; a++) { const q = ((f.ly + b) * LM + f.lx + a) * 3, p = (b * f.lw + a) * 3; A[q] = t[p]; A[q + 1] = t[p + 1]; A[q + 2] = t[p + 2]; } } }

if (!isMainThread) { parentPort.on('message', (e) => { etapy(e); parentPort.postMessage(e); }); } else {
  const t0 = Date.now(), pr = Array.from({ length: os.cpus().length }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { ...D, bity } }));
  for (const e of [0, 1, 2]) { licznik[0] = 0; await Promise.all(pr.map((w) => new Promise((r, x) => { w.once('message', r); w.once('error', x); w.postMessage(e); }))); if (e === 1) wygladz(odb); console.log(D.id, 'etap', e, ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }
  pr.forEach((w) => w.terminate()); wygladz(odb2);
  // złożenie: wprost + odbite; punkty niewidoczne biorą światło z sąsiadów
  const R = new Float32Array(nP * 3); for (let i = 0; i < nP * 3; i++) R[i] = dir[i] + odb2[i]; for (const f of S) { if (f.sw) for (let b = 0; b < f.lh; b++) for (let a = 0; a < f.lw; a++) R.fill(Math.min(ZAKRES, f.sw), ((f.ly + b) * LM + f.lx + a) * 3, ((f.ly + b) * LM + f.lx + a) * 3 + 3); }
  for (const f of S) for (let r = 0; r < 12; r++) { let zm = false; const nowe = []; for (let b = 0; b < f.lh; b++) for (let a = 0; a < f.lw; a++) { const q = (f.ly + b) * LM + f.lx + a; if (stan[q] !== 2) continue; let s = 0; const c = [0, 0, 0]; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = a + x, v = b + y; if (u < 0 || v < 0 || u >= f.lw || v >= f.lh) continue; const p = (f.ly + v) * LM + f.lx + u; if (stan[p] === 1) { s++; for (let k = 0; k < 3; k++) c[k] += R[p * 3 + k]; } } if (s) nowe.push([q, c.map((v) => v / s)]); } for (const [q, c] of nowe) { R.set(c, q * 3); stan[q] = 1; zm = true; } if (!zm) break; }
  const kod = (v) => Math.max(0, Math.min(255, Math.round((Math.max(0, v) / ZAKRES) ** (1 / 2.2) * 255))), im = new Uint8Array(nLM * 3); for (const f of S) for (let b = -1; b <= f.lh; b++) for (let a = -1; a <= f.lw; a++) { const q = ((f.ly + Math.min(f.lh - 1, Math.max(0, b))) * LM + f.lx + Math.min(f.lw - 1, Math.max(0, a))) * 3, p = ((f.ly + b) * LM + f.lx + a) * 3; for (let k = 0; k < 3; k++) im[p + k] = kod(R[q + k]); }
  const vs = new Uint8Array(nV * 3); for (let i = 0; i < nV * 3; i++) vs[i] = kod(R[nLM * 3 + i]);
  // próbki dla postaci: światło rozproszone (rgb) i czy świeci słońce (a)
  const G = M.granice, kr = 1.5, Y = M.probkiY || [0.9, 2.4, 4.3], nx = Math.ceil((G[2] - G[0]) / kr) + 1, nz = Math.ceil((G[3] - G[1]) / kr) + 1, pb = new Uint8Array(nx * nz * Y.length * 4), ok = new Uint8Array(nx * nz * Y.length); z = 5;
  Y.forEach((y, l) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = (l * nz + j) * nx + i, x = G[0] + i * kr, w = G[1] + j * kr; if (wBryle(x, y, w)) continue; ok[q] = 1; const c = [0, 0, 0], o = [0, 0, 0]; const n = 72; for (let k = 0; k < n; k++) { const u = 1 - 2 * (k + rnd()) / n, f = k * 2.399963 + rnd() * 0.5, s = Math.sqrt(1 - u * u); radiancja(x, y, w, s * Math.cos(f), u, s * Math.sin(f), odb, o); for (let e = 0; e < 3; e++) c[e] += Math.min(o[e], 6) / n; } let sl = 0; if (M.slonce) for (let k = 0; k < 8; k++) if (!promien(x + (rnd() - 0.5) * 0.6, y + (rnd() - 0.5) * 0.8, w + (rnd() - 0.5) * 0.6, ...M.sl, 200, true)) sl += 1 / 8;
    const L = [0, 0, 0]; for (const la of B.lampy) { const dx = la.x - x, dy = la.y - y, dz = la.z - w, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); if (d > (la.zas || 16) || promien(x, y, w, dx, dy, dz, 0.97, true)) continue; const m = la.moc / (d2 + 0.6) * 0.42 * (la.dol ? Math.max(0, dy / d) ** 0.7 : 1); for (let e = 0; e < 3; e++) L[e] += la.kol[e] * m; } for (let e = 0; e < 3; e++) pb[q * 4 + e] = kod(c[e] + L[e]); pb[q * 4 + 3] = Math.round(sl * 255); } });
  for (let r = 0; r < 4; r++) { const st = ok.slice(); for (let l = 0; l < Y.length; l++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = (l * nz + j) * nx + i; if (st[q]) continue; let s = 0; const c = [0, 0, 0, 0]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const p = (l * nz + v) * nx + u; if (st[p]) { s++; for (let e = 0; e < 4; e++) c[e] += pb[p * 4 + e]; } } if (s) { for (let e = 0; e < 4; e++) pb[q * 4 + e] = c[e] / s; ok[q] = 1; } } }
  const h = Buffer.from(JSON.stringify({ suma: suma(B), wys, zakres: ZAKRES, nV, probki: { nx, nz, kr, x0: G[0], z0: G[1], Y } })), n = Buffer.alloc(4); n.writeUInt32LE(h.length); fs.writeFileSync(path.join(D.dir, D.id + '.bin'), Buffer.concat([n, h, vs, pb]));
  const sharp = createRequire(path.join(process.env.LODTOOL || process.cwd(), 'x.js'))('sharp'); await sharp(im, { raw: { width: LM, height: wys, channels: 3 } }).webp({ quality: 90, smartSubsample: true }).toFile(path.join(D.dir, D.id + '.webp'));
  console.log(D.id, 'gotowe', LM + '×' + wys, 'trójkątów', nT, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
}
