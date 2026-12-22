// Nowa tekstura dla uproszczonej bryły: ściany łączone w płaskie wyspy, a każdy piksel dostaje kolor z najbliższego miejsca pełnego modelu.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// normalne narożników: ostre krawędzie zostają ostre
export function normalne(P, I, katMax) {
  const nT = I.length / 3, F = [], przy = new Map(), c0 = Math.cos(katMax * Math.PI / 180), v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  for (let t = 0; t < nT; t++) { const c = cross(sub(v(I[t * 3 + 1]), v(I[t * 3])), sub(v(I[t * 3 + 2]), v(I[t * 3]))); F.push({ c, n: norm(c) }); for (let k = 0; k < 3; k++) { const i = I[t * 3 + k]; if (!przy.has(i)) przy.set(i, []); przy.get(i).push(t); } }
  const N = new Float32Array(I.length * 3);
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) { const s = [0, 0, 0]; for (const u of przy.get(I[t * 3 + k])) if (dot(F[t].n, F[u].n) >= c0) for (let q = 0; q < 3; q++) s[q] += F[u].c[q]; N.set(norm(s), (t * 3 + k) * 3); }
  return { N, F };
}
function wyspy(P, I, F) {
  const nT = I.length / 3, kraw = new Map(), key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a), wys = new Int32Array(nT).fill(-1), out = [];
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) { const e = key(I[t * 3 + k], I[t * 3 + (k + 1) % 3]); if (!kraw.has(e)) kraw.set(e, []); kraw.get(e).push(t); }
  const kol = Array.from({ length: nT }, (_, t) => t).sort((a, b) => len(F[b].c) - len(F[a].c));
  for (const s of kol) { if (wys[s] >= 0) continue; const id = out.length, lista = [s], n0 = F[s].n; wys[s] = id; let sr = [...F[s].c];
    for (let h = 0; h < lista.length; h++) { const t = lista[h]; for (let k = 0; k < 3; k++) for (const u of kraw.get(key(I[t * 3 + k], I[t * 3 + (k + 1) % 3]))) { if (wys[u] >= 0 || dot(F[u].n, n0) < 0.5 || dot(F[u].n, norm(sr)) < 0.6) continue; wys[u] = id; lista.push(u); for (let q = 0; q < 3; q++) sr[q] += F[u].c[q]; } }
    out.push({ t: lista, n: norm(sr) }); }
  return out;
}
const ODS = 2;
function uloz(w, R) {              // półki od najwyższej wyspy; największa skala, która się mieści
  w.sort((a, b) => b.h - a.h);
  const proba = (s, zapisz) => { let x = ODS, y = ODS, hh = 0; for (const c of w) { const W = Math.ceil(c.w * s) + ODS * 2, H = Math.ceil(c.h * s) + ODS * 2; if (W > R - ODS) return false; if (x + W > R) { x = ODS; y += hh; hh = 0; } if (y + H > R) return false; if (zapisz) { c.x = x + ODS; c.y = y + ODS; } x += W; hh = Math.max(hh, H); } return true; };
  let lo = 0, hi = R / Math.max(...w.map((c) => c.w)); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (proba(m)) lo = m; else hi = m; } proba(lo, true); return lo;
}
export function siatkaTrojkatow(m) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.P[i]); hi[i % 3] = Math.max(hi[i % 3], m.P[i]); }
  const c = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 110, D = [0, 1, 2].map((q) => Math.floor((hi[q] - lo[q]) / c) + 1), kom = new Map(), nT = m.I.length / 3, N = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) { const V = [0, 1, 2].map((k) => { const i = m.I[t * 3 + k] * 3; return [m.P[i], m.P[i + 1], m.P[i + 2]]; }); N.set(norm(cross(sub(V[1], V[0]), sub(V[2], V[0]))), t * 3);
    const a = [0, 1, 2].map((q) => Math.floor((Math.min(V[0][q], V[1][q], V[2][q]) - lo[q]) / c)), b = [0, 1, 2].map((q) => Math.floor((Math.max(V[0][q], V[1][q], V[2][q]) - lo[q]) / c));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = (x * D[1] + y) * D[2] + z; let l = kom.get(k); if (!l) kom.set(k, l = []); l.push(t); } }
  const P = m.P, I = m.I, wid = new Int32Array(nT).fill(-1); let nr = 0;
  // najbliższy punkt pełnego modelu o podobnym zwrocie ściany → [trójkąt, waga b, waga c]
  return (p, n) => { nr++; const g = [0, 1, 2].map((q) => Math.min(D[q] - 1, Math.max(0, Math.floor((p[q] - lo[q]) / c)))); let bd = Infinity, br = null, bd2 = Infinity, br2 = null;
    for (let r = 0; r < 24; r++) { if (r > 0 && bd < ((r - 1) * c) ** 2) break; if (r > 6 && br) break; if (r > 12 && br2) break;
      for (let x = g[0] - r; x <= g[0] + r; x++) { if (x < 0 || x >= D[0]) continue; for (let y = g[1] - r; y <= g[1] + r; y++) { if (y < 0 || y >= D[1]) continue; const br0 = Math.abs(x - g[0]) === r || Math.abs(y - g[1]) === r; for (let z = g[2] - r; z <= g[2] + r; z += br0 || r === 0 ? 1 : 2 * r) { if (z < 0 || z >= D[2]) continue; const l = kom.get((x * D[1] + y) * D[2] + z); if (!l) continue;
        for (const t of l) { if (wid[t] === nr) continue; wid[t] = nr; const zg = N[t * 3] * n[0] + N[t * 3 + 1] * n[1] + N[t * 3 + 2] * n[2], [d, v, w] = doTrojkata(p, P, I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3); if (zg > 0.35) { if (d < bd) { bd = d; br = [t, v, w]; } } else if (d < bd2) { bd2 = d; br2 = [t, v, w]; } } } } } }
    return br || br2; };
}
function doTrojkata(p, P, a, b, c) {
  const abx = P[b] - P[a], aby = P[b + 1] - P[a + 1], abz = P[b + 2] - P[a + 2], acx = P[c] - P[a], acy = P[c + 1] - P[a + 1], acz = P[c + 2] - P[a + 2], apx = p[0] - P[a], apy = p[1] - P[a + 1], apz = p[2] - P[a + 2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v, w;
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz, cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  if (d1 <= 0 && d2 <= 0) { v = 0; w = 0; } else if (d3 >= 0 && d4 <= d3) { v = 1; w = 0; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); w = 0; } else if (d6 >= 0 && d5 <= d6) { v = 0; w = 1; } else if (vb <= 0 && d2 >= 0 && d6 <= 0) { v = 0; w = d2 / (d2 - d6); }
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); v = 1 - w; } else { const q = 1 / (va + vb + vc || 1e-20); v = vb * q; w = vc * q; }
  const x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w; return [x * x + y * y + z * z, v, w];
}
// zwraca { naroza: [{v, uv, n}], I, rgb (RxR) }
export function przemaluj(m, I, R, kat, px, szukaj) {
  const P = m.P, { N, F } = normalne(P, I, kat), W = wyspy(P, I, F), nar = new Float32Array(I.length * 2), rgb = new Uint8Array(R * R * 3), zaj = new Uint8Array(R * R);
  for (const c of W) { const up = Math.abs(c.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const U = norm(cross(up, c.n)), Vv = cross(c.n, U); c.U = U; c.V = Vv; let a = 1e9, b = 1e9, A = -1e9, B = -1e9; c.p = c.t.map((t) => [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3, q = [P[i], P[i + 1], P[i + 2]], x = dot(q, U), y = dot(q, Vv); a = Math.min(a, x); b = Math.min(b, y); A = Math.max(A, x); B = Math.max(B, y); return [x, y]; })); c.a = a; c.b = b; c.w = A - a + 1e-6; c.h = B - b + 1e-6; }
  const s = uloz(W, R);
  for (const c of W) c.t.forEach((t, j) => { const T = c.p[j].map(([x, y]) => [c.x + (x - c.a) * s, c.y + (y - c.b) * s]); for (let k = 0; k < 3; k++) { nar[(t * 3 + k) * 2] = T[k][0] / R; nar[(t * 3 + k) * 2 + 1] = T[k][1] / R; }
    const x0 = Math.max(0, Math.floor(Math.min(T[0][0], T[1][0], T[2][0]) - 1)), x1 = Math.min(R - 1, Math.ceil(Math.max(T[0][0], T[1][0], T[2][0]) + 1)), y0 = Math.max(0, Math.floor(Math.min(T[0][1], T[1][1], T[2][1]) - 1)), y1 = Math.min(R - 1, Math.ceil(Math.max(T[0][1], T[1][1], T[2][1]) + 1));
    const de = (T[1][1] - T[2][1]) * (T[0][0] - T[2][0]) + (T[2][0] - T[1][0]) * (T[0][1] - T[2][1]); if (Math.abs(de) < 1e-9) return; const V = [0, 1, 2].map((k) => I[t * 3 + k] * 3), tol = -0.02 - 0.7 / Math.max(1, Math.sqrt(Math.abs(de)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let l0 = ((T[1][1] - T[2][1]) * (x + 0.5 - T[2][0]) + (T[2][0] - T[1][0]) * (y + 0.5 - T[2][1])) / de, l1 = ((T[2][1] - T[0][1]) * (x + 0.5 - T[2][0]) + (T[0][0] - T[2][0]) * (y + 0.5 - T[2][1])) / de, l2 = 1 - l0 - l1; const o = y * R + x, w = l0 >= 0 && l1 >= 0 && l2 >= 0; if ((!w && (Math.min(l0, l1, l2) < tol || zaj[o])) || zaj[o] === 2) continue;
      const p = [0, 1, 2].map((q) => P[V[0] + q] * l0 + P[V[1] + q] * l1 + P[V[2] + q] * l2), r = szukaj(p, F[t].n); if (!r) continue; const K = px(...r); rgb[o * 3] = K[0]; rgb[o * 3 + 1] = K[1]; rgb[o * 3 + 2] = K[2]; zaj[o] = w ? 2 : 1; } });
  // poszerzenie brzegów wysp, żeby pomniejszona tekstura nie łapała tła
  let zmiana = true; for (let r = 0; r < 24 && zmiana; r++) { zmiana = false; const z2 = zaj.slice(); for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const o = y * R + x; if (zaj[o]) continue; let n = 0, a = 0, b = 0, c = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= R || Y >= R) continue; const q = Y * R + X; if (!zaj[q]) continue; n++; a += rgb[q * 3]; b += rgb[q * 3 + 1]; c += rgb[q * 3 + 2]; } if (n) { rgb[o * 3] = a / n; rgb[o * 3 + 1] = b / n; rgb[o * 3 + 2] = c / n; z2[o] = 1; zmiana = true; } } zaj.set(z2); }
  // wspólne wierzchołki: ten sam punkt, ta sama tekstura, ta sama normalna
  const map = new Map(), src = [], uv = [], nr = [], J = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) { const k = `${I[i]},${Math.round(nar[i * 2] * 8192)},${Math.round(nar[i * 2 + 1] * 8192)},${Math.round(N[i * 3] * 20)},${Math.round(N[i * 3 + 1] * 20)},${Math.round(N[i * 3 + 2] * 20)}`; let q = map.get(k); if (q === undefined) { q = src.length; map.set(k, q); src.push(I[i]); uv.push(nar[i * 2], nar[i * 2 + 1]); nr.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } J[i] = q; }
  return { src, uv: new Float32Array(uv), nr: new Float32Array(nr), I: J, rgb, wysp: W.length };
}
