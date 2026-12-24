// Robi lekkie wersje modeli z paczki ASSETY_VR do oglądania z daleka (assety-vr/lod/<nazwa>.lod).
//   node narzedzia/lod-buduj.mjs <folder gotowe z paczki> <folder wyjściowy> [nazwa…]
// Wymaga (poza repozytorium): npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
// Plik .lod: uint32 długość nagłówka, nagłówek JSON, dalej bufory: siatki (int16/int8) i dwie tekstury WebP.
//   poziom 1: ok. 5000 trójkątów i tekstura 1024, poziom 2: ok. 1000 i tekstura 256, poziom 3: ok. 250, same kolory.
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import { przemaluj, siatkaTrojkatow, normalne } from './lod-tekstura.mjs';
const req = createRequire(path.join(process.env.LODTOOL || process.cwd(), 'x.js'));
const imp = async (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await imp('@gltf-transform/core'), { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptSimplifier } = await imp('meshoptimizer');
const sharp = req('sharp');
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const S = MeshoptSimplifier; S.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const D = { t1: 5000, t2: 1000, t3: 260, tex: 1024 };
export const MODELE = {
  czolg: { ...D, t3: 420 }, czolg_scifi: { ...D, t3: 380 }, karabin: { t1: 1500, t2: 300, t3: 60, tex: 512 },
  miecz_dwureczny: { t1: 900, t2: 220, t3: 50, tex: 512 }, luk: { t1: 900, t2: 420, t3: 140, tex: 256 },
  mysliwiec_brytyjski: D, meteor: { ...D, t1: 2600, t2: 700, t3: 200, tex: 512 }, bombowiec_czerwona_gwiazda: { ...D, t2: 1400, t3: 340 },
  dom_czerwony_dach: { ...D, t1: 4000, t3: 220 }, dom_bajkowy: { ...D }, kosciol: { ...D },
  blok_ceglany: { ...D, t1: 3000, t2: 700, t3: 320 }, blok_z_balkonami: { ...D }, biurowiec: { ...D, t1: 1800, t2: 500, t3: 140 },
  radiowoz_policja: { ...D, t1: 4500, t3: 130 }, auto_rajdowe_zielone: { ...D, t1: 4500, t3: 130 }, auto_rajdowe_czerwone: { ...D, t1: 4500, t3: 130 }, auto_rumble: { ...D, t1: 4500, t3: 130 }, toyota_corolla: { ...D, t1: 4500, t3: 130 },
  straznik_kosmiczny: { t1: 3800, t2: 900, t3: 260, tex: 1024 }, kosmita: { t1: 3800, t2: 900, t3: 260, tex: 1024 }, pistolet: { t1: 900, t2: 220, t3: 60, tex: 512 },
  zolnierz: { t1: 3800, t2: 900, t3: 260, tex: 1024 }, cywil: { t1: 3500, t2: 800, t3: 220, tex: 1024 },
  rycerz_z_peleryna: { t1: 3800, t2: 900, t3: 260, tex: 1024 }, rycerz_bez_helmu: { t1: 4000, t2: 900, t3: 240, tex: 1024 }, kon_z_siodlem: { t1: 4500, t2: 1100, t3: 340, tex: 1024 },
};
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };

async function czytaj(plik) {
  const doc = await io.read(plik), P = [], N = [], U = [], J = [], W = [], I = []; let mat = null, skin = null;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const m = node.getWorldMatrix(); if (node.getSkin()) skin = node.getSkin();
    for (const pr of mesh.listPrimitives()) {
      const base = P.length / 3, p = pr.getAttribute('POSITION'), n = pr.getAttribute('NORMAL'), u = pr.getAttribute('TEXCOORD_0'), j = pr.getAttribute('JOINTS_0'), w = pr.getAttribute('WEIGHTS_0'), e = [];
      mat ??= pr.getMaterial();
      // siatka ze szkieletem zostaje w układzie wiązania (przesuwają ją macierze kości)
      const M = skin ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : m;
      for (let i = 0; i < p.getCount(); i++) {
        p.getElement(i, e); P.push(M[0] * e[0] + M[4] * e[1] + M[8] * e[2] + M[12], M[1] * e[0] + M[5] * e[1] + M[9] * e[2] + M[13], M[2] * e[0] + M[6] * e[1] + M[10] * e[2] + M[14]);
        n.getElement(i, e); const x = M[0] * e[0] + M[4] * e[1] + M[8] * e[2], y = M[1] * e[0] + M[5] * e[1] + M[9] * e[2], z = M[2] * e[0] + M[6] * e[1] + M[10] * e[2], l = Math.hypot(x, y, z) || 1; N.push(x / l, y / l, z / l);
        if (u) { u.getElement(i, e); U.push(e[0], e[1]); } else U.push(0, 0);
        if (j) { j.getElement(i, e); J.push(...e.slice(0, 4)); w.getElement(i, e); W.push(...e.slice(0, 4)); }
      }
      const ix = pr.getIndices(); if (ix) for (let i = 0; i < ix.getCount(); i++) I.push(base + ix.getScalar(i)); else for (let i = 0; i < p.getCount(); i++) I.push(base + i);
    }
  }
  const tex = mat?.getBaseColorTexture()?.getImage(), f = mat?.getBaseColorFactor() || [1, 1, 1, 1];
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), J: J.length ? new Uint16Array(J) : null, W: J.length ? new Float32Array(W) : null, I: new Uint32Array(I), tex, f };
}
// wierzchołki o tym samym położeniu → jeden (przedstawiciel)
function sklej(P, I) {
  const map = new Map(), rep = new Uint32Array(P.length / 3);
  for (let i = 0; i < rep.length; i++) { const k = `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`; if (!map.has(k)) map.set(k, i); rep[i] = map.get(k); }
  const out = []; for (let t = 0; t < I.length; t += 3) { const a = rep[I[t]], b = rep[I[t + 1]], c = rep[I[t + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return new Uint32Array(out);
}
function upakuj(m, idx) {        // zostają tylko używane wierzchołki
  const re = new Map(), I = new Uint32Array(idx.length); const src = [];
  idx.forEach((v, i) => { if (!re.has(v)) { re.set(v, src.length); src.push(v); } I[i] = re.get(v); });
  return { I, src };
}
async function kolory(m, L, plaskie) {   // kolor obszaru wokół każdego wierzchołka/ściany z pełnej tekstury
  let px = null, w = 0, h = 0, ch = 3;
  if (m.tex) { const r = await sharp(m.tex).removeAlpha().raw().toBuffer({ resolveWithObject: true }); px = r.data; w = r.info.width; h = r.info.height; ch = r.info.channels; }
  const nT = L.I.length / 3, K = plaskie ? nT : L.src.length, acc = new Float64Array(K * 4), C = new Float32Array(K * 3), Q = new Float32Array(K * 3);
  for (let k = 0; k < K; k++) {
    if (plaskie) { for (let a = 0; a < 3; a++) { const v = L.src[L.I[k * 3 + a]]; for (let q = 0; q < 3; q++) C[k * 3 + q] += m.P[v * 3 + q] / 3; } const A = L.src[L.I[k * 3]] * 3, B = L.src[L.I[k * 3 + 1]] * 3, D = L.src[L.I[k * 3 + 2]] * 3, P = m.P;
      const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[D] - P[A], vy = P[D + 1] - P[A + 1], vz = P[D + 2] - P[A + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; Q.set([x / l, y / l, z / l], k * 3);
    } else { const v = L.src[k]; C.set(m.P.subarray(v * 3, v * 3 + 3), k * 3); Q.set(m.N.subarray(v * 3, v * 3 + 3), k * 3); }
  }
  let sz = 0; for (let i = 0; i < m.P.length; i++) sz = Math.max(sz, Math.abs(m.P[i]));
  // odległość punktu od trójkąta (dla ścian) — przybliżona rzutem na płaszczyznę + środek
  const tri = (k, p) => { const d = Math.abs((p[0] - C[k * 3]) * Q[k * 3] + (p[1] - C[k * 3 + 1]) * Q[k * 3 + 1] + (p[2] - C[k * 3 + 2]) * Q[k * 3 + 2]);
    let out = 0; for (let a = 0; a < 3; a++) { const A = L.src[L.I[k * 3 + a]] * 3, B = L.src[L.I[k * 3 + (a + 1) % 3]] * 3, P = m.P, ex = P[B] - P[A], ey = P[B + 1] - P[A + 1], ez = P[B + 2] - P[A + 2], nx = ey * Q[k * 3 + 2] - ez * Q[k * 3 + 1], ny = ez * Q[k * 3] - ex * Q[k * 3 + 2], nz = ex * Q[k * 3 + 1] - ey * Q[k * 3], l = Math.hypot(nx, ny, nz) || 1; out = Math.max(out, ((p[0] - P[A]) * nx + (p[1] - P[A + 1]) * ny + (p[2] - P[A + 2]) * nz) / l); } return d * 1.5 + out; };
  for (let t = 0; t < m.I.length; t += 3) {
    const a = m.I[t], b = m.I[t + 1], c = m.I[t + 2], p = [0, 1, 2].map((q) => (m.P[a * 3 + q] + m.P[b * 3 + q] + m.P[c * 3 + q]) / 3), n = [0, 1, 2].map((q) => (m.N[a * 3 + q] + m.N[b * 3 + q] + m.N[c * 3 + q]) / 3);
    const e1 = [0, 1, 2].map((q) => m.P[b * 3 + q] - m.P[a * 3 + q]), e2 = [0, 1, 2].map((q) => m.P[c * 3 + q] - m.P[a * 3 + q]);
    const ar = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) + 1e-12;
    let r = 0, g = 0, bl = 0;
    if (px) for (const [x, y, z] of [[0.34, 0.33, 0.33], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) { const u = m.U[a * 2] * x + m.U[b * 2] * y + m.U[c * 2] * z, v = m.U[a * 2 + 1] * x + m.U[b * 2 + 1] * y + m.U[c * 2 + 1] * z; const ix = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w))), iy = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h))), o = (iy * w + ix) * ch; r += lin(px[o]) / 4; g += lin(px[o + 1]) / 4; bl += lin(px[o + 2]) / 4; }
    else { r = g = bl = 1; }
    let best = -1, bd = 1e9; for (let k = 0; k < K; k++) { const dot = n[0] * Q[k * 3] + n[1] * Q[k * 3 + 1] + n[2] * Q[k * 3 + 2]; if (plaskie && dot < -0.2) continue; const d = (plaskie ? tri(k, p) : Math.hypot(p[0] - C[k * 3], p[1] - C[k * 3 + 1], p[2] - C[k * 3 + 2])) + (1 - dot) * sz * 0.12; if (d < bd) { bd = d; best = k; } }
    if (best >= 0) { acc[best * 4] += r * ar; acc[best * 4 + 1] += g * ar; acc[best * 4 + 2] += bl * ar; acc[best * 4 + 3] += ar; }
  }
  const col = new Float32Array(K * 3), avg = [0, 0, 0, 0]; for (let i = 0; i < acc.length; i++) avg[i % 4] += acc[i];
  for (let k = 0; k < K; k++) for (let q = 0; q < 3; q++) col[k * 3 + q] = (acc[k * 4 + 3] > 0 ? acc[k * 4 + q] / acc[k * 4 + 3] : avg[q] / avg[3]) * m.f[q];
  return { col, Q };
}
const gotowe = process.argv[2], wy = process.argv[3], lista = process.argv.length > 4 ? process.argv.slice(4) : Object.keys(MODELE);
const kat = JSON.parse(fs.readFileSync(path.join(gotowe, 'katalog.json'))), gdzie = new Map(kat.modele.map((m) => [m.nazwa, m.plik]));
fs.mkdirSync(wy, { recursive: true });
for (const nazwa of lista) {
  const c = MODELE[nazwa], m = await czytaj(path.join(gotowe, gdzie.get(nazwa))), bufs = []; let off = 0;
  const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, r = [off, a.length]; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return r; };
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < m.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.P[i]); hi[i % 3] = Math.max(hi[i % 3], m.P[i]); }
  const head = { nazwa, lo, hi, kosci: !!m.J, pelne: m.I.length / 3, plik: gdzie.get(nazwa), poziomy: [] };
  const zapisz = (L, extra, nrm, col, uv) => {
    const n = L.src.length, p = new Uint16Array(n * 3), nn = new Int8Array(n * 4), lev = { v: n, t: L.I.length / 3, ...extra };
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { p[i * 3 + q] = Math.round((m.P[L.src[i] * 3 + q] - lo[q]) / (hi[q] - lo[q] || 1) * 65535); nn[i * 4 + q] = Math.round(nrm[i * 3 + q] * 127); }
    lev.P = put(p); lev.N = put(nn); lev.I = put(new Uint16Array(L.I));
    if (uv) { const u = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i++) { const x = uv[i]; u[i] = Math.round(Math.min(1, Math.max(0, x)) * 65535); } lev.U = put(u); }
    if (col) { const k = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) k[i * 4 + q] = Math.round(Math.sqrt(Math.min(1, col[i * 3 + q])) * 255); lev.C = put(k); }     // √ — dokładniejsze ciemne barwy
    if (m.J) { const j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); L.src.forEach((s, i) => { const o = [0, 1, 2, 3].map((q) => [m.W[s * 4 + q], m.J[s * 4 + q]]).sort((a, b) => b[0] - a[0]); const su = o.reduce((a, b) => a + b[0], 0) || 1; let left = 255; o.forEach(([ww, jj], q) => { const x = Math.min(left, Math.round(ww / su * 255)); w[i * 4 + q] = x; left -= x; j[i * 4 + q] = jj; }); w[i * 4] += left; }); lev.J = put(j); lev.W = put(w); }
    head.poziomy.push(lev);
  };
  const skl = sklej(m.P, m.I), kat2 = m.J ? 80 : 42, szukaj = siatkaTrojkatow(m); let W = 1, H = 1, px = null;
  if (m.tex) { const r = await sharp(m.tex).removeAlpha().raw().toBuffer({ resolveWithObject: true }); px = r.data; W = r.info.width; H = r.info.height; }
  const uv = (v, q) => m.U[v * 2 + q], pr = (t, b1, b2) => { if (!px) return m.f.slice(0, 3).map((x) => Math.round((x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255)); const a = m.I[t * 3], b = m.I[t * 3 + 1], d = m.I[t * 3 + 2], b0 = 1 - b1 - b2, u = uv(a, 0) * b0 + uv(b, 0) * b1 + uv(d, 0) * b2, v = uv(a, 1) * b0 + uv(b, 1) * b1 + uv(d, 1) * b2, x = Math.min(W - 1, Math.floor((u - Math.floor(u)) * W)), y = Math.min(H - 1, Math.floor((v - Math.floor(v)) * H)), o = (y * W + x) * 3; return [px[o], px[o + 1], px[o + 2]]; };
  const zw = upakuj(m, skl), zP = new Float32Array(zw.src.length * 3); zw.src.forEach((v, i) => zP.set(m.P.subarray(v * 3, v * 3 + 3), i * 3));   // bez nieużywanych wierzchołków, inaczej upraszczanie się blokuje
  const uprosc = (t) => S.simplify(zw.I, zP, 3, Math.min(zw.I.length, t * 3), 1)[0].map((i) => zw.src[i]);
  for (const [t, R] of [[c.t1, c.tex], [c.t2, c.tex >= 1024 ? 256 : 128]]) {
    const w = przemaluj(m, uprosc(t), R > 512 ? R : R * 2, kat2, pr, szukaj), Z = R > 512 ? R : R * 2, b = await sharp(Buffer.from(w.rgb), { raw: { width: Z, height: Z, channels: 3 } }).resize(R, R).webp({ quality: 80 }).toBuffer();
    zapisz({ I: w.I, src: w.src }, { tex: put(new Uint8Array(b)), wysp: w.wysp }, w.nr, null, w.uv);
  }
  { // najdalszy: kolor ściany/wierzchołka to średnia tekstury z jego okolicy
    let r = uprosc(c.t3); if (r.length > c.t3 * 3 * 1.6) r = S.simplifySloppy(zw.I, zP, 3, null, c.t3 * 3, 1)[0].map((i) => zw.src[i]);
    const L = upakuj(m, r), flat = !m.J, { col, Q } = await kolory(m, L, flat);
    if (flat) { const src = [], I = new Uint32Array(L.I.length), cc = new Float32Array(L.I.length * 3), nn = new Float32Array(L.I.length * 3); L.I.forEach((v, i) => { src.push(L.src[v]); I[i] = i; const f = Math.floor(i / 3); cc.set(col.subarray(f * 3, f * 3 + 3), i * 3); nn.set(Q.subarray(f * 3, f * 3 + 3), i * 3); }); zapisz({ I, src }, {}, nn, cc, null); }
    else { const { N } = normalne(m.P, r, 180), nn = new Float32Array(L.src.length * 3); L.I.forEach((v, i) => nn.set(N.subarray(i * 3, i * 3 + 3), v * 3)); zapisz(L, {}, nn, col, null); }
  }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
  const len = Buffer.alloc(4); len.writeUInt32LE(h.length); fs.writeFileSync(path.join(wy, nazwa + '.lod'), Buffer.concat([len, h, ...bufs]));
  console.log(nazwa.padEnd(32), head.pelne, '→', head.poziomy.map((l) => `${l.t}t/${l.v}w${l.wysp ? '/' + l.wysp : ''}`).join('  '), `${Math.round((off + h.length) / 1024)} KB`);
}
