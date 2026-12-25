import { skora, zeSkala } from '../szczegol.js';
import * as THREE from 'three';
import { Siatka, szkielet, os, staw, Stopy, Sprezyny, clamp, lerp, wrap } from './ruch.js';

// Ciało potwora: jedna siatka ze skórą i kośćmi (3 polecenia rysowania zamiast kilkudziesięciu).
// Układ ciała: metry gracza, x w prawo, y w górę, −z do przodu; rig jest przeskalowany do rozmiaru potwora.
export const KAIJU_COLORS = {
  green: { skin: 0x4a5c4e, skin2: 0x3a4a3e, belly: 0x6a6650, plate: 0xbab4a4, glow: [0.1, 0.45, 1.2], beam: 0x3a8cff, core: 0xdff0ff, eye: 0xffd040 },
  red: { skin: 0x5c3a30, skin2: 0x3e2620, belly: 0x80664e, plate: 0xd8b890, glow: [1.3, 0.35, 0.05], beam: 0xff6a1a, core: 0xfff0c8, eye: 0xff3a20 },
};
const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), M4 = THREE.Matrix4, Y = V(0, 1, 0), PRZOD = V(0, 0, -1);
const CLAW = 0xf0e8d0, PASZCZA = 0x7a2c2a;
// kości
const MIE = 0, KRZ = 1, KLP = 2, SZY = 3, GLO = 4, SZC = 5, NOG = 6, REK = 12, OGN = 20, TN = 12;      // NOG: [udo, łydka, stopa]×2, REK: [ramię, przedramię, dłoń, palce]×2
const J = { mie: V(0, 0.74, 0.12), krz: V(0, 0.86, 0.11), klp: V(0, 1.06, 0.115), szy: V(0, 1.34, 0.165), glo: V(0, 1.53, 0.09), szc: V(0, 1.548, 0.0), bark: (s) => V(s * 0.2, 1.27, 0.07), biodro: (s) => V(s * 0.135, 0.74, 0.12) };
const UDO = 0.35, LYD = 0.36, RAM = 0.31, PRZ = 0.31, SEG = 0.145, KOST = V(0, 0.1, 0.045);      // KOST: kostka względem środka stopy

function plateShape(s) {
  const sh = new THREE.Shape(), pts = [[0, 0], [0.35, 0.25], [0.22, 0.32], [0.5, 0.62], [0.28, 0.6], [0.3, 0.95], [0, 0.7], [-0.3, 0.95], [-0.28, 0.6], [-0.5, 0.62], [-0.22, 0.32], [-0.35, 0.25]];
  sh.moveTo(0, 0); for (const [x, y] of pts.slice(1)) sh.lineTo(x * s, y * s); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007);
}
// pozycja spoczynkowa kości (układ ciała)
function spoczynek() {
  const T = (v) => new M4().makeTranslation(v.x, v.y, v.z), R = [T(J.mie), T(J.krz), T(J.klp), T(J.szy), T(J.glo), T(J.szc)];
  for (const s of [-1, 1]) { const h = J.biodro(s), f = V(s * 0.17, 0, -0.06), a = f.clone().add(KOST), k = staw(V(), h, a, UDO, LYD, V(s * 0.12, 0, -1)); R.push(os(new M4(), h, k, PRZOD), os(new M4(), k, a, PRZOD), T(f)); }
  for (const s of [-1, 1]) { const b = J.bark(s), l = V(s * 0.27, 1.27 - RAM * 0.975, 0.07), w = V(s * 0.27, l.y - PRZ, 0.07); R.push(os(new M4(), b, l, PRZOD), os(new M4(), l, w, PRZOD), T(w), T(w.clone().add(V(0, -0.075, -0.01)))); }
  for (let k = 0; k < TN; k++) R.push(os(new M4(), V(0, 0.66, 0.27 + k * SEG), V(0, 0.66, 0.27 + (k + 1) * SEG), Y));
  return R;
}
const promOg = (k) => 0.175 * Math.pow(Math.max(0, 1 - k / TN), 0.85) + 0.012;

function zbuduj(C, glowa) {
  const s = new Siatka(), R = spoczynek(), pl = new Siatka(), b = (x, y, z) => Math.sin(x * 61 + 1.3) * Math.sin(y * 47 + 2.1) * Math.sin(z * 53 + 0.7), X = (r) => V(r, 0, 0), Z = (r) => V(0, 0, r);
  const mix = (a, c, u) => new THREE.Color(a).lerp(new THREE.Color(c), u).getHex(), lat = (i, j) => { const q = Math.sin(i * 12.9898 + j * 78.233) * 43758.5; return q - Math.floor(q); };
  // --- tułów i szyja
  const wyz = (y) => { const W = [[0.62, [[MIE, 1]]], [0.8, [[MIE, 0.6], [KRZ, 0.4]]], [0.95, [[KRZ, 0.75], [KLP, 0.25]]], [1.1, [[KLP, 0.8], [KRZ, 0.2]]], [1.28, [[KLP, 1]]], [1.38, [[KLP, 0.4], [SZY, 0.6]]], [1.47, [[SZY, 0.85], [GLO, 0.15]]], [1.56, [[SZY, 0.3], [GLO, 0.7]]], [1.64, [[GLO, 1]]]]; let i = 0; while (i < W.length - 1 && W[i + 1][0] < y) i++; const A = W[i], B = W[Math.min(i + 1, W.length - 1)], u = clamp((y - A[0]) / Math.max(1e-6, B[0] - A[0]), 0, 1), o = {}; for (const [k, w] of A[1]) o[k] = (o[k] || 0) + w * (1 - u); for (const [k, w] of B[1]) o[k] = (o[k] || 0) + w * u; return Object.entries(o).filter((q) => q[1] > 0.01).map(([k, w]) => [+k, w]).slice(0, 4); };
  let P = [[0.47, 0.14, 0.09, 0.08], [0.53, 0.135, 0.18, 0.165], [0.61, 0.125, 0.25, 0.235], [0.7, 0.115, 0.275, 0.262], [0.79, 0.105, 0.272, 0.262], [0.88, 0.1, 0.255, 0.25], [0.97, 0.105, 0.236, 0.23], [1.06, 0.115, 0.222, 0.21], [1.15, 0.13, 0.213, 0.19], [1.23, 0.145, 0.198, 0.168], [1.3, 0.158, 0.17, 0.145]];
  P = P.concat(glowa ? [[1.37, 0.165, 0.138, 0.13], [1.44, 0.158, 0.118, 0.122], [1.5, 0.138, 0.107, 0.116], [1.56, 0.105, 0.1, 0.11], [1.62, 0.07, 0.092, 0.1]] : [[1.35, 0.195, 0.13, 0.1], [1.38, 0.215, 0.075, 0.055]]);
  if (!glowa) P = P.map(([y, z, rx, rz]) => [y, z + 0.055, rx * (y < 1.1 ? 0.84 : 0.95), rz * (y < 1.1 ? 0.76 : 0.92)]);      // gracz: smuklejszy brzuch, żeby patrząc w dół widział nogi i stopy
  const N = 20;
  s.rura(P.map(([y, z, rx, rz]) => ({ c: V(0, y, z), u: X(rx), v: Z(rz), w: wyz(y) })), N, (a, i) => {
    const f = Math.max(0, -Math.sin(a)); if (f > 0.72 && i > 0) return i % 2 ? C.belly : mix(C.belly, C.skin2, 0.28); return Math.sin(a) > 0.55 ? mix(C.skin2, C.skin, lat(i, Math.round(a * 9)) * 0.4) : mix(C.skin, C.skin2, lat(i, Math.round(a * 9)) * 0.55);
  }, (a, i) => { const f = -Math.sin(a), br = i >= 2 && i <= 8 ? (i % 2 ? 1.012 : 0.985) : 1; return (1 + b(Math.cos(a), P[i][0], Math.sin(a)) * 0.05) * (f > 0.72 ? br : 1) * (Math.abs(Math.cos(a)) > 0.8 && i >= 7 && i <= 9 ? 1.06 : 1); });
  // --- nogi
  for (const sd of [-1, 1]) {
    const n = NOG + (sd > 0 ? 3 : 0), ph = V().setFromMatrixPosition(R[n]), pk = V().setFromMatrixPosition(R[n + 1]), pa = V().setFromMatrixPosition(R[n + 2]).add(KOST), G = [];
    const os2 = (p, d, r, rz, w) => { const u = V(1, 0, 0).addScaledVector(d, -d.x).normalize(), v = V().crossVectors(u, d).multiplyScalar(-1).normalize(); G.push({ c: p, u: u.multiplyScalar(r), v: v.multiplyScalar(-rz), w }); };
    const d1 = pk.clone().sub(ph).normalize(), d2 = pa.clone().sub(pk).normalize(), dm = d1.clone().add(d2).normalize();
    os2(ph.clone().addScaledVector(d1, -0.07), d1, 0.115, 0.13, [[n, 0.55], [MIE, 0.45]]); os2(ph.clone().addScaledVector(d1, 0.05), d1, 0.152, 0.175, [[n, 0.85], [MIE, 0.15]]); os2(ph.clone().addScaledVector(d1, 0.17), d1, 0.148, 0.165, [[n, 1]]); os2(ph.clone().addScaledVector(d1, 0.27), d1, 0.125, 0.135, [[n, 0.9], [n + 1, 0.1]]);
    os2(pk.clone(), dm, 0.112, 0.122, [[n, 0.5], [n + 1, 0.5]]); os2(pk.clone().addScaledVector(d2, 0.09), d2, 0.108, 0.125, [[n, 0.1], [n + 1, 0.9]]); os2(pk.clone().addScaledVector(d2, 0.2), d2, 0.094, 0.105, [[n + 1, 1]]); os2(pk.clone().addScaledVector(d2, 0.31), d2, 0.088, 0.094, [[n + 1, 0.75], [n + 2, 0.25]]); os2(pa.clone().add(V(0, -0.05, -0.005)), d2, 0.096, 0.108, [[n + 2, 1]]);
    s.rura(G, 12, (a, i) => mix(C.skin, C.skin2, lat(i + 30 + sd, Math.round(a * 7)) * 0.5 + (i > 6 ? 0.3 : 0)), (a, i) => 1 + b(Math.cos(a) * 2, i, Math.sin(a) * 2) * 0.06);
    // stopa: masywny klin z trzema palcami i pazurami
    const F = V().setFromMatrixPosition(R[n + 2]), kos = [[0.12, 0.045, 0.05, 0.045], [0.06, 0.06, 0.092, 0.06], [-0.02, 0.06, 0.108, 0.06], [-0.09, 0.046, 0.118, 0.046], [-0.135, 0.034, 0.108, 0.034]];
    s.rura(kos.map(([z, y, rx, ry]) => ({ c: V(F.x, y, F.z + z), u: X(-rx), v: V(0, ry, 0), w: n + 2, yMin: 0.002 })), 10, (a, i) => mix(C.skin2, C.skin, lat(i, sd + a) * 0.25));
    for (let k = -1; k <= 1; k++) { const x = F.x + k * 0.07; s.stozek(V(x, 0.034, F.z - 0.09), V(x * 1 + k * 0.012, 0.022, F.z - 0.205), 0.036, C.skin2, n + 2, 7); s.stozek(V(x + k * 0.008, 0.03, F.z - 0.165), V(x + k * 0.018, 0.006, F.z - 0.25), 0.019, CLAW, n + 2, 5, 0xfffaf0); }
    s.stozek(V(F.x, 0.03, F.z + 0.1), V(F.x, 0.012, F.z + 0.17), 0.02, CLAW, n + 2, 5);
  }
  // --- ręce i dłonie
  for (const sd of [-1, 1]) {
    const n = REK + (sd > 0 ? 4 : 0), pb = V().setFromMatrixPosition(R[n]), pl2 = V().setFromMatrixPosition(R[n + 1]), pw = V().setFromMatrixPosition(R[n + 2]), G = [], r = (p, rx, rz, w) => G.push({ c: p, u: X(-rx), v: Z(rz), w });
    r(pb.clone().add(V(-sd * 0.03, 0.045, 0)), 0.07, 0.085, [[KLP, 0.8], [n, 0.2]]); r(pb.clone().add(V(sd * 0.012, -0.01, 0)), 0.095, 0.1, [[KLP, 0.4], [n, 0.6]]); r(pb.clone().lerp(pl2, 0.3), 0.08, 0.088, [[n, 0.95], [KLP, 0.05]]); r(pb.clone().lerp(pl2, 0.65), 0.067, 0.074, [[n, 1]]); r(pb.clone().lerp(pl2, 0.9), 0.06, 0.066, [[n, 0.75], [n + 1, 0.25]]);
    r(pl2.clone().lerp(pw, 0.05), 0.061, 0.068, [[n, 0.35], [n + 1, 0.65]]); r(pl2.clone().lerp(pw, 0.3), 0.066, 0.068, [[n + 1, 1]]); r(pl2.clone().lerp(pw, 0.65), 0.055, 0.056, [[n + 1, 1]]); r(pl2.clone().lerp(pw, 0.93), 0.045, 0.048, [[n + 1, 0.7], [n + 2, 0.3]]); r(pw.clone().add(V(0, -0.03, 0)), 0.036, 0.055, [[n + 2, 1]]); r(pw.clone().add(V(0, -0.075, -0.005)), 0.03, 0.06, [[n + 2, 1]]);
    s.rura(G, 11, (a, i) => mix(C.skin, C.skin2, lat(i + 60 + sd, Math.round(a * 7)) * 0.5 + (i > 8 ? 0.35 : 0)), (a, i) => 1 + b(Math.cos(a) * 2, i + 3, Math.sin(a) * 2) * 0.06);
    // palce: w spoczynku w dół, zginają się do wnętrza dłoni (−x·sd)
    for (let k = 0; k < 4; k++) { const z = -0.048 + k * 0.03, a = V(pw.x, pw.y - 0.07, z + pw.z), m = V(pw.x + sd * 0.006, pw.y - 0.125, z * 1.25 + pw.z), e = V(pw.x - sd * 0.022, pw.y - 0.185, z * 1.3 + pw.z); s.stozek(a, m.clone().add(V(0, -0.02, 0)), 0.018, C.skin2, n + 3, 6); s.stozek(m, e, 0.0125, CLAW, n + 3, 5, 0xfffaf0); }
    const ka = V(pw.x - sd * 0.01, pw.y - 0.035, pw.z - 0.055); s.stozek(ka, ka.clone().add(V(-sd * 0.02, -0.045, -0.035)), 0.017, C.skin2, n + 2, 6); s.stozek(ka.clone().add(V(-sd * 0.014, -0.03, -0.024)), ka.clone().add(V(-sd * 0.045, -0.08, -0.05)), 0.011, CLAW, n + 2, 5, 0xfffaf0);
  }
  // --- ogon
  const O = []; for (let k = -1; k <= TN * 2; k++) { const q = k / 2, z = 0.27 + q * SEG, i = clamp(Math.floor(q), 0, TN - 1), fr = q - Math.floor(q), w = k <= 0 ? [[MIE, k < 0 ? 0.85 : 0.5], [OGN, k < 0 ? 0.15 : 0.5]] : fr < 0.25 ? [[OGN + clamp(i - 1, 0, TN - 1), 0.5], [OGN + i, 0.5]] : [[OGN + i, 1]], r = k < 0 ? 0.185 : promOg(q); O.push({ c: V(0, 0.66 + (k < 0 ? 0.01 : 0), k < 0 ? 0.2 : z), u: X(-r), v: V(0, r * 1.05, 0), w }); }
  s.rura(O, 12, (a, i) => (Math.sin(a) < -0.6 ? mix(C.belly, C.skin2, i % 2 ? 0.25 : 0.5) : mix(C.skin, C.skin2, lat(i + 90, Math.round(a * 7)) * 0.5 + (Math.sin(a) > 0.6 ? 0.35 : 0))), (a, i) => 1 + b(Math.cos(a) * 2, i, Math.sin(a) * 2) * 0.05 + (i % 2 ? 0.02 : 0));
  // --- płyty grzbietowe: duży rząd środkowy i dwa boczne, od karku po ogon
  const grz = (y, z, kat, r, w, bok = 0) => pl.dodaj(plateShape(r), new M4().compose(V(bok, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(kat, Math.PI / 2, 0, 'XYZ')), V(1, 1, 1)), C.plate, w);
  const tyl = (y) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < y) i++; const u = clamp((y - P[i][0]) / (P[i + 1][0] - P[i][0]), 0, 1); return lerp(P[i][1] + P[i][3], P[i + 1][1] + P[i + 1][3], u); };
  const ys = glowa ? [1.52, 1.44, 1.35, 1.25, 1.14, 1.02, 0.9, 0.78] : [1.27, 1.18, 1.08, 0.98, 0.88, 0.78], rr = glowa ? [0.09, 0.13, 0.18, 0.23, 0.25, 0.24, 0.21, 0.18] : [0.16, 0.22, 0.25, 0.24, 0.21, 0.18];
  ys.forEach((y, k) => { const z = tyl(y) - 0.02, kt = 1.15 - (y - 0.7) * 0.25; grz(y, z, kt, rr[k], wyz(y)); for (const sd of [-1, 1]) if (rr[k] > 0.15) grz(y - 0.045, z - 0.035, kt, rr[k] * 0.42, wyz(y - 0.04), sd * 0.085); });
  for (let k = 0; k < TN * 2 - 5; k++) { const q = k / 2 + 0.2, r = 0.17 * (1 - q / TN) + 0.02; grz(0.66 + promOg(q) - 0.012, 0.27 + q * SEG, 0.25, r * (k % 2 ? 0.7 : 1), OGN + Math.floor(q)); }
  // --- głowa
  if (glowa) {
    const cz = [[0.135, 1.585, 0.06, 0.06], [0.09, 1.6, 0.1, 0.09], [0.03, 1.612, 0.121, 0.1], [-0.04, 1.612, 0.122, 0.1], [-0.1, 1.602, 0.105, 0.088], [-0.155, 1.588, 0.084, 0.07], [-0.21, 1.582, 0.076, 0.062], [-0.265, 1.578, 0.072, 0.058], [-0.31, 1.572, 0.06, 0.047], [-0.335, 1.565, 0.036, 0.028]];
    s.rura(cz.map(([z, y, rx, ry]) => ({ c: V(0, y, z), u: X(-rx), v: V(0, ry, 0), w: z > 0.08 ? [[GLO, 0.8], [SZY, 0.2]] : GLO, yMin: z < 0.0 ? 1.55 : undefined })), 14, (a, i) => (Math.sin(a) < -0.5 && i > 3 ? PASZCZA : mix(C.skin, C.skin2, lat(i + 120, Math.round(a * 5)) * 0.45 + (Math.sin(a) > 0.8 ? 0.3 : 0))), (a, i) => 1 + b(Math.cos(a) * 1.5, i, Math.sin(a) * 1.5) * 0.05);
    const zu = [[0.02, 1.53, 0.09, 0.05], [-0.06, 1.522, 0.094, 0.048], [-0.13, 1.522, 0.08, 0.042], [-0.2, 1.524, 0.07, 0.036], [-0.26, 1.527, 0.062, 0.032], [-0.305, 1.532, 0.042, 0.022]];
    s.rura(zu.map(([z, y, rx, ry]) => ({ c: V(0, y, z), u: X(-rx), v: V(0, ry, 0), w: SZC, yMax: 1.54 })), 12, (a, i) => (Math.sin(a) > 0.4 && i > 0 ? PASZCZA : mix(C.skin2, C.belly, Math.sin(a) < -0.7 ? 0.5 : 0.1)));
    for (const sd of [-1, 1]) {
      // łuk brwiowy, nozdrza, policzki, zęby
      s.stozek(V(sd * 0.035, 1.665, -0.15), V(sd * 0.115, 1.69, 0.045), 0.03, C.skin2, GLO, 6); s.stozek(V(sd * 0.095, 1.655, -0.03), V(sd * 0.06, 1.635, -0.2), 0.026, C.skin2, GLO, 6); s.stozek(V(sd * 0.03, 1.6, -0.3), V(sd * 0.036, 1.632, -0.285), 0.016, C.skin2, GLO, 5); s.stozek(V(sd * 0.1, 1.57, -0.01), V(sd * 0.135, 1.6, 0.1), 0.035, C.skin2, GLO, 5);
      for (let k = 0; k < 7; k++) { const z = -0.1 - k * 0.032, x = lerp(0.078, 0.045, k / 6), h = k === 5 ? 0.036 : 0.022 + (k % 2) * 0.006; s.stozek(V(sd * x, 1.555, z), V(sd * x * 0.98, 1.555 - h, z), 0.009, CLAW, GLO, 4, 0xffffff); if (k < 6) s.stozek(V(sd * x * 0.9, 1.535, z - 0.012), V(sd * x * 0.92, 1.535 + h * 0.85, z - 0.012), 0.0085, CLAW, SZC, 4, 0xffffff); }
    }
  }
  return { s, pl, R };
}

// poza spoczynkowa (wszystkie kanały); biblioteka ruchów jest w ruchy.js
export const POZA0 = { kuc: 0.1, mx: 0, mz: 0, mp: 0, my: 0, mr: 0, tp: 0.08, ty: 0, tr: 0, gp: 0, gy: 0, gr: 0, sz: 0.04, og: 0, op: 0, lx: 0.21, ly: 1.05, lz: -0.24, rx: 0.21, ry: 1.05, rz: -0.24, chl: 0.3, chr: 0.3, kn: 0, kx: 0.15, ky: 0.1, kz: 0 };
const _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new M4(), _m2 = new M4();

export class Kaiju {
  // opts: { colors: KAIJU_COLORS.x, head: true — głowa (dla potworów SI; gracz ma w tym miejscu oczy) }
  constructor(rig, scene, opts = {}) {
    this.rig = rig; this.scene = scene; const C = this.colors = { ...KAIJU_COLORS.green, ...(opts.colors || {}) };
    this.gl = !!opts.head; const Z = zbuduj(C, this.gl); this.R = Z.R; this.Ri = Z.R.map((m) => m.clone().invert());
    this.skel = szkielet(rig, Z.R); this.B = this.skel.bones;
    const ska = { value: 1 }; this.skinMat = skora(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { ska }); this.plateMat = skora(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000, side: THREE.DoubleSide }), { s: 0.2, w: 0.004, ska });
    this.cialo = Z.s.mesh(this.skinMat, this.skel); this.plyty = Z.pl.mesh(this.plateMat, this.skel); zeSkala(this.cialo, ska); zeSkala(this.plyty, ska); rig.add(this.cialo, this.plyty); this.flash = 0; this.siatki = [this.cialo, this.plyty];
    if (this.gl) { const o = new Siatka(); for (const sd of [-1, 1]) o.dodaj(new THREE.SphereGeometry(0.017, 8, 6), new M4().compose(V(sd * 0.099, 1.638, -0.095), new THREE.Quaternion(), V(0.75, 0.8, 1.25)), 0xffffff, GLO); this.oczy = o.mesh(new THREE.MeshBasicMaterial({ color: C.eye, toneMapped: false }), this.skel); rig.add(this.oczy); this.siatki.push(this.oczy); }
    this.TN = TN; this.segLen = SEG; this.tailW = []; this.tailP = []; this.tailVel = []; for (let k = 0; k < TN; k++) { this.tailW.push(V()); this.tailP.push(V()); this.tailVel.push(V()); }
    this.stopy = new Stopy(); this.stopy.naZiemi = (f) => { if (this.onStep) this.onStep(this.rig.worldToLocal(_a.set(f.p.x, this.gruntY, f.p.z)).clone(), f.sd); };
    this.spr = new Sprezyny(POZA0); this.dl = [-1, 1].map(() => ({ pos: V(), q: new THREE.Quaternion() })); this.hands = [REK + 2, REK + 6].map((i) => this.B[i]); this.MB = new M4(); this.C = this.B.map(() => new M4());       // C: macierze kości w układzie ciała
    // ziejący promień
    const bg = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0), bm = (c, o) => { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); m.visible = false; scene.add(m); return m; };
    this.beamOuter = bm(C.beam, 0.55); this.beamCore = bm(C.core, 0.95);
    // światło promienia tylko u gracza (każde światło punktowe kosztuje na goglach)
    if (opts.light !== false) { this.beamLight = new THREE.PointLight(C.beam, 0, 400, 1.2); scene.add(this.beamLight); } else this.beamLight = { intensity: 0, position: V() };
    this.yaw = 0; this.czas = Math.random() * 10; this.onStep = null; this.glow = 0; this.inited = false; this.bodyScale = 1; this.visible = true; this.swing = 0; this.zmeczenie = 0; this.gruntY = 0; this.dysz = 0;
  }
  // błysk skóry po trafieniu (0..1)
  setFlash(v) { v = clamp(v, 0, 1); if (Math.abs(v - this.flash) < 0.01) return; this.flash = v; this.skinMat.emissive.setRGB(0.4 * v, 0.05 * v, 0.02 * v); }
  setVisible(v) { this.visible = v; for (const m of this.siatki) m.visible = v; if (!v) this.setBeam(false); }
  // punkt ciała z pozycji spoczynkowej (metry ciała) przeniesiony przez kość → układ rig-u / świat
  pkt(kosc, x, y, z, o = V()) { return o.set(x, y, z).applyMatrix4(this.Ri[kosc]).applyMatrix4(this.B[kosc].matrix); }
  swiat(kosc, x, y, z) { return this.rig.localToWorld(this.pkt(kosc, x, y, z)); }
  glowaW() { return this.swiat(GLO, 0, 1.6, -0.06); }
  usta() { return this.swiat(GLO, 0, 1.55, -0.3); }
  klatkaW() { return this.swiat(KLP, 0, 1.12, 0.06); }
  brzuchW() { return this.swiat(MIE, 0, 0.8, 0.06); }
  stopaW(sd) { return this.swiat(NOG + (sd > 0 ? 5 : 2), sd * 0.17, 0.06, -0.12); }
  dlonW(sd) { return this.swiat(REK + (sd > 0 ? 6 : 2), sd * 0.27, 0.6, 0.06); }

  // head: pozycja głowy w rig-u; yaw: kierunek tułowia; handsL: dłonie w układzie rig-u (gracz) albo null (z pozy)
  // poza: docelowe wartości kanałów POZA0; w: szybkość sprężyn; bodyScale: wysokość ciała gracza
  update(dt, head, yaw, speed, handsL, S, bodyScale = 1, poza = null, w = 9) {
    const G = this.gl, C = this.C, bs = this.bodyScale += (bodyScale - this.bodyScale) * Math.min(1, dt * 2); this.yaw = yaw; this.czas += dt; dt = Math.max(dt, 1e-4);
    const MB = this.MB.compose(_a.set(head.x, 0, head.z), _q.setFromAxisAngle(Y, yaw), _b.set(bs, bs, bs)), wy = this.rigYaw ?? this.rig.rotation.y, yawW = yaw + wy;
    // --- stopy w świecie
    const F = this.stopy, sr = this.rig.localToWorld(V(head.x, 0, head.z)); this.gruntY = sr.y; if (!this.inited) F.ok = false;
    const p = this.spr.krok(dt, poza || POZA0, w, 0.76), wolne = this.wolneNogi || 0; F.f[0].wolna = wolne > 0.5 || (p.kn > 0.12 && this.kopie === -1); F.f[1].wolna = wolne > 0.5 || (p.kn > 0.12 && this.kopie === 1); F.kulawa = this.zmeczenie > 0.6 ? 1 : 0; F.krok(dt, S * bs, sr, yawW, 0.17, G ? 0.06 : 0.17);
    // stopy w układzie ciała
    const cs = Math.cos(yawW), sn = Math.sin(yawW), loc = F.f.map((f) => { const dx = (f.poz.x - sr.x) / (S * bs), dz = (f.poz.z - sr.z) / (S * bs); return { x: cs * dx - sn * dz, z: sn * dx + cs * dz, y: f.h, yaw: wrap(f.yaw - yawW), pit: f.pit, lot: f.lot }; });
    // --- chód: ciężar przechodzi na stojącą nogę, biodra i barki skręcają się przeciwnie, ciało przysiada przy lądowaniu stopy
    const chod = clamp((F.vs || 0) / 0.2, 0, 1) * (1 - wolne), waga = (loc[0].lot ? 0.25 : 1) - (loc[1].lot ? 0.25 : 1), wsp = G ? 1 : 0.45, q = 1 - Math.exp(-dt * 5);
    this.bok = lerp(this.bok || 0, -waga * 0.085 * (0.35 + 0.65 * chod) + (loc[0].x + loc[1].x) * 0.25, q); this.skr = lerp(this.skr || 0, clamp((loc[0].z - loc[1].z) * 0.6, -0.4, 0.4), q); this.srZ = lerp(this.srZ || 0, clamp((loc[0].z + loc[1].z) / 2 + (G ? 0.06 : 0.17), -0.25, 0.25), q);
    const roz = Math.max(0, Math.hypot(loc[0].x - loc[1].x, loc[0].z - loc[1].z) - 0.34), udar = F.udar; this.ugi = lerp(this.ugi || 0, udar, 1 - Math.exp(-dt * 11));
    const odd = Math.sin(this.czas * (1.15 + this.dysz * 1.6)), oddA = 0.014 + this.dysz * 0.02;
    // --- miednica, kręgosłup, klatka
    const my = (p.my + this.skr * 0.75) * wsp, mr = (p.mr + this.bok * 0.55) * wsp, mp = p.mp; let py = J.mie.y - p.kuc * 0.24 - roz * 0.12 - this.ugi * 0.03 * wsp + odd * 0.004;
    const px = (p.mx + this.bok) * wsp, pz = J.mie.z - p.mz + this.srZ * 0.35 * wsp;
    for (const l of loc) if (!l.lot && wolne < 0.5) { const hx = Math.hypot(l.x - px - (l === loc[0] ? -0.135 : 0.135), l.z + 0.045 - pz); py = Math.min(py, 0.1 + Math.sqrt(Math.max(0.09, 0.705 * 0.705 - hx * hx))); }
    const E = (m, rod, jr, j, x, y, z, sk = 1) => { _e.set(x, y, z, 'YXZ'); _m.compose(jr ? _a.copy(j).sub(jr) : j, _q.setFromEuler(_e), _b.set(sk, 1 + (sk - 1) * 0.3, sk)); if (rod) m.multiplyMatrices(rod, _m); else m.copy(_m); };
    E(C[MIE], null, null, _c.set(px, py, pz), -mp - chod * 0.03, my, mr);
    const ty = (p.ty - this.skr * 1.25 * chod) * (G ? 1 : 0.4) , tp = p.tp + this.ugi * 0.07 * wsp + chod * 0.05, tr = p.tr - mr * 1.2;
    E(C[KRZ], C[MIE], J.mie, J.krz, -tp * 0.45, ty * 0.45, tr * 0.45); E(C[KLP], C[KRZ], J.krz, J.klp, -tp * 0.55 + odd * oddA * 0.4, ty * 0.55, tr * 0.55, 1 + odd * oddA);
    // --- szyja i głowa patrzą niezależnie od kołysania tułowia
    const gyw = clamp(p.gy - ty - my, -1.35, 1.35), gpw = clamp(p.gp + tp + mp + chod * 0.03 - this.ugi * 0.05, -1.2, 1.35), grw = p.gr - (tr + mr) * 0.8;
    E(C[SZY], C[KLP], J.klp, J.szy, gpw * 0.45, gyw * 0.45, grw * 0.4); E(C[GLO], C[SZY], J.szy, J.glo, gpw * 0.55, gyw * 0.55, grw * 0.6); E(C[SZC], C[GLO], J.glo, J.szc, -clamp(p.sz, 0, 1.15) * 0.62, 0, 0);
    // --- nogi
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, n = NOG + i * 3, l = loc[i], kop = this.kopie === sd ? clamp(p.kn, 0, 1) : 0, wl = Math.max(wolne, kop), h = _a.copy(J.biodro(sd)).applyMatrix4(this.Ri[MIE]).applyMatrix4(C[MIE]).clone();
      let fx = l.x, fy = l.y, fz = l.z, pit = l.pit, fyw = l.yaw;
      if (wl > 0) { const o = kop > 0 ? _b.set(sd * p.kx, p.ky, p.kz) : _b.set(sd * 0.16, this.nogiY ?? 0.03, (this.nogiZ ?? 0.02) + (this.machanie ? Math.sin(this.czas * 2.4 + i * Math.PI) * 0.13 * this.machanie : 0)); fx = lerp(fx, o.x, wl); fy = lerp(fy, o.y, wl); fz = lerp(fz, o.z, wl); pit = lerp(pit, kop > 0 ? clamp(p.ky * 1.3, 0, 0.7) : -0.6 * wolne, wl); fyw = lerp(fyw, sd * -0.12, wl); }
      fyw += -sd * 0.14; const fm = _m2.compose(_b.set(fx, fy, fz), _q.setFromEuler(_e.set(pit, fyw, 0, 'YXZ')), _c.set(1, 1, 1)), a = KOST.clone().applyMatrix4(fm), a0 = a.clone(), k = staw(V(), h, a, UDO, LYD, V(sd * 0.14 - Math.sin(fyw + my) * 0.6, 0.05, -1));
      fm.elements[12] += a.x - a0.x; fm.elements[13] += a.y - a0.y; fm.elements[14] += a.z - a0.z; C[n + 2].copy(fm); const ref = V(-Math.sin(fyw), 0.2, -Math.cos(fyw)); os(C[n], h, k, ref, UDO); os(C[n + 1], k, a, ref, LYD);
    }
    // --- ręce: bark idzie za klatką, łokieć na zewnątrz i w dół, dłoń przedłuża przedramię
    const MBi = this._mbi || (this._mbi = new M4()); MBi.copy(MB).invert(); const rek = [];
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, n = REK + i * 4, b = J.bark(sd).applyMatrix4(this.Ri[KLP]).applyMatrix4(C[KLP]); let d, hq = null;
      if (handsL) { const h = handsL[i]; d = V(0, 0, 0.1).applyQuaternion(h.q).add(h.pos).applyMatrix4(MBi); hq = h.q; }
      else { const m = i ? 'r' : 'l', kol = Math.sin(this.czas * 0.9 + i * 1.7) * 0.012 + odd * 0.006, wz = loc[1 - i].z - loc[i].z; d = V(sd * p[m + 'x'], p[m + 'y'] + kol - this.ugi * 0.03, p[m + 'z'] + wz * 0.28 * chod); const cel = this.celR && this.celR[i]; if (cel) d.lerp(cel, clamp(this.celW[i], 0, 1)); if (this.zTulowiem !== false && !cel) d.applyMatrix4(_m.multiplyMatrices(C[KLP], this.Ri[KLP])).lerp(V(sd * p[m + 'x'], p[m + 'y'] + kol, p[m + 'z']), 0.5); }
      const dist = d.distanceTo(b), roz2 = handsL ? Math.max(1, dist / (RAM + PRZ)) : 1, l = staw(V(), b, d, RAM * roz2, PRZ * roz2, V(sd * 0.75, -0.75, 0.45));
      const wew = V(-sd, 0, 0).applyAxisAngle(Y, ty + my), osR = V().crossVectors(_a.copy(d).sub(l), wew).multiplyScalar(sd); if (osR.lengthSq() < 1e-5) osR.copy(PRZOD);
      os(C[n], b, l, osR, RAM); os(C[n + 1], l, d, osR, PRZ); rek.push([n, d, l, hq, i ? p.chr : p.chl, sd, osR.normalize().addScaledVector(wew, 0.8)]);
    }
    for (let k = 0; k < REK; k++) this.B[k].matrix.multiplyMatrices(MB, C[k]);
    for (const [n, d, l, hq, ch, sd, ref] of rek) {
      this.B[n].matrix.multiplyMatrices(MB, C[n]); this.B[n + 1].matrix.multiplyMatrices(MB, C[n + 1]);
      if (hq) _m2.compose(_a.copy(d).applyMatrix4(MB), _q.copy(hq).multiply(DLON[sd > 0 ? 1 : 0]), _b.set(1.1, 1.1, 1.1)); else { os(_m2, d, _a.copy(d).multiplyScalar(2).sub(l).add(V(0, -0.06, -0.04)), ref); _m2.multiply(OBR[sd > 0 ? 1 : 0]); _m2.premultiply(MB); }
      this.B[n + 2].matrix.copy(_m2); this.B[n + 3].matrix.copy(_m2).multiply(_m.makeTranslation(0, -0.075, -0.01)).multiply(_dlonZ.makeRotationZ(-sd * lerp(-0.25, 1.35, clamp(ch, 0, 1))));
    }
    this.ogon(dt, MB, S, yawW, p); for (const b of this.B) b.matrixWorldNeedsUpdate = true;
    const g = this.colors.glow; this.plateMat.emissive.setRGB(g[0] * this.glow, g[1] * this.glow, g[2] * this.glow); this.inited = true;
  }
  // ogon: łańcuch w świecie z bezwładnością; biodra nadają mu falę, która biegnie ku końcówce
  ogon(dt, MB, S, yawW, p) {
    const rl = _a.set(0, 0.66, 0.27).applyMatrix4(this.Ri[MIE]).applyMatrix4(this.C[MIE]).applyMatrix4(MB), root = this.rig.localToWorld(rl.clone()), segW = SEG * S, y0 = this.gruntY, W = this.tailW, chod = clamp((this.stopy.vs || 0) / 0.2, 0, 1), kr = p.my + this.skr * 0.75 + this.bok * 1.2;
    const kier = (a, o) => o.set(Math.sin(yawW + a), 0, Math.cos(yawW + a)), D = this._od || (this._od = V()), leb = this.wolneNogi > 0.5;
    if (!this.inited) for (let k = 0; k < TN; k++) { W[k].copy(root).addScaledVector(kier(0, D), segW * (k + 1)); W[k].y = Math.max(y0 + 0.05 * S, root.y - (k + 1) * segW * 0.35); }
    let prev = root; const sw = this.swing + p.og, plask = p.op;
    for (let k = 0; k < TN; k++) {
      const u = (k + 1) / TN, P = W[k], old = this.tailP[k].copy(P), fala = Math.sin(this.czas * 0.95 - u * 3.4) * (0.2 + 0.1 * chod) + Math.sin(this.stopy.faza * Math.PI * 2 - u * 3) * 0.28 * chod;
      kier(-kr * (1 - u) * 1.1 + (fala + sw) * (0.25 + u * 1.1), D); const pr = promOg(k + 1), min = y0 + pr * S * 0.95, spad = leb ? 0 : plask !== 0 ? -0.3 + plask * (1.2 - u * 0.5) : k < 5 ? -0.42 : -0.12 + Math.max(0, u - 0.72) * (0.9 + 0.35 * Math.sin(this.czas * 0.7));
      D.y = spad; D.normalize(); D.multiplyScalar(segW).add(prev); if (D.y < min) D.y = min;
      if (leb && this.ogonOs) D.copy(prev).addScaledVector(this.ogonOs, segW).addScaledVector(kier(Math.PI / 2, _c), Math.sin(this.czas * 1.6 - u * 4) * segW * 0.4 * u);
      P.lerp(D, 1 - Math.exp(-dt * (7.5 - k * 0.34))); D.copy(P).sub(prev); if (D.lengthSq() < 1e-9) D.set(0, 0, 1); D.setLength(segW); P.copy(prev).add(D); if (!leb && P.y < min) P.y = min;
      this.tailVel[k].copy(P).sub(old).divideScalar(Math.max(dt, 1e-3)); if (this.tailVel[k].length() > 12 * S) this.tailVel[k].set(0, 0, 0);
      os(this.B[OGN + k].matrix, this.rig.worldToLocal(_a.copy(prev)).clone(), this.rig.worldToLocal(_b.copy(P)).clone(), Y, SEG); prev = P;
    }
  }
  // kule kolizyjne (świat): ogon
  tailColliders(S) { const out = []; for (let k = 2; k < TN; k++) out.push({ p: this.tailW[k], r: (0.12 * (1 - k / TN) + 0.04) * S, v: this.tailVel[k], kind: 'tail', key: 'tail' + k }); return out; }
  setBeam(on, from, to, S, t) {
    this.beamOn = on; this.beamOuter.visible = this.beamCore.visible = on; this.beamLight.intensity = on ? 3e4 : 0; if (!on) return;
    const d = to.clone().sub(from), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), fl = 1 + Math.sin(t * 60) * 0.12 + Math.sin(t * 23) * 0.08;
    for (const [m, r] of [[this.beamOuter, 0.035 * S * fl], [this.beamCore, 0.014 * S * fl]]) { m.position.copy(from); m.quaternion.copy(q); m.scale.set(r, L, r); }
    this.beamLight.position.copy(to).addScaledVector(d, -6);
  }
  dispose() { for (const m of [...this.siatki, this.beamOuter, this.beamCore]) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); } this.skel.dispose(); }
}
// dłoń: w spoczynku wisi palcami w dół. Gracz: palce do przodu (−z kontrolera), grzbiet dłoni w górę; SI: palce wzdłuż przedramienia, wnętrze do środka
const _dlonZ = new M4();
const DLON = [-1, 1].map((sd) => new THREE.Quaternion().setFromRotationMatrix(new M4().makeBasis(V(0, sd, 0), V(0, 0, 1), V(sd, 0, 0))));
const OBR = [-1, 1].map(() => new M4().makeRotationX(Math.PI));
