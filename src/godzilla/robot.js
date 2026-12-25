import { metal, zeSkala } from '../szczegol.js';
import * as THREE from 'three';
import { Siatka, szkielet, os, staw, Stopy, Sprezyny, Odtwarzacz, clamp, lerp, gl, wrap, rnd } from './ruch.js';

// Wielki robot-bokser (model w metrach „gracza”, skalowany jak rig). Przód: −Z modelu.
// Jedna siatka z kośćmi (pancerz) i druga ze świecącymi częściami: wizjer, reaktor, dysze.
const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), M4 = THREE.Matrix4, Y = V(0, 1, 0), PRZOD = V(0, 0, -1);
const MIE = 0, PAS = 1, KLP = 2, GLO = 3, REK = 4, NOG = 10;           // REK: [ramię, przedramię, pięść]×2, NOG: [udo, łydka, stopa]×2
const J = { mie: V(0, 0.86, 0), pas: V(0, 0.94, 0), klp: V(0, 1.14, 0), glo: V(0, 1.56, -0.01), bark: (s) => V(s * 0.3, 1.43, 0), biodro: (s) => V(s * 0.12, 0.83, 0) };
const RAM = 0.38, PRZ = 0.37, UDO = 0.4, LYD = 0.39, KOST = V(0, 0.09, 0.02);
const ME = 0x8a96a4, M2 = 0x6f7b8a, CI = 0x3a424c, C2 = 0x272d35, PO = 0xd8742a, P2 = 0xa85218, ST = 0xb8c2cc;

const POZA = { kuc: 0.1, mx: 0, mz: 0, mp: 0, my: 0, mr: 0, tp: 0.04, ty: 0, tr: 0, gp: 0, gy: 0, gr: 0, lx: 0.3, ly: 0.86, lz: -0.16, rx: 0.3, ry: 0.86, rz: -0.16, kn: 0, kx: 0.13, ky: 0.1, kz: 0, dy: 0 };
const BOKS = { ...POZA, kuc: 0.24, tp: 0.16, ty: -0.22, my: -0.12, gp: -0.06, lx: 0.12, ly: 1.44, lz: -0.42, rx: 0.12, ry: 1.46, rz: -0.28 };
const GARDA = { ...BOKS, kuc: 0.34, tp: 0.26, ty: 0, my: 0, gp: -0.2, lx: 0.07, ly: 1.56, lz: -0.3, rx: 0.07, ry: 1.52, rz: -0.31 };
const ZRYW = { ...BOKS, kuc: 0.3, tp: 0.5, ty: -0.5, lx: 0.12, ly: 1.3, lz: -0.46, rx: 0.36, ry: 1.2, rz: 0.12, dy: 1 };
export const RUCHY_ROBOTA = {
  prosty: { dl: 0.72, hit: [0.22, 0.42], dmg: 8, seria: 0.55, pchnij: 0.35, kl: [[0, {}], [0.2, { ty: -0.3, ax: 0.14, ay: 1.44, az: -0.16, tp: 0.12, w: 16 }], [0.36, { ty: 0.42, my: 0.16, tp: 0.26, mz: 0.08, ax: 0.02, ay: 1.46, az: -0.78, ac: 1, w: 30 }], [0.72, {}]] },
  krzyzowy: { dl: 0.95, hit: [0.34, 0.56], dmg: 11, pchnij: 0.5, kl: [[0, {}], [0.3, { ty: -0.6, my: -0.22, kuc: 0.32, ax: 0.2, ay: 1.4, az: 0.02, w: 14 }], [0.48, { ty: 0.75, my: 0.32, tp: 0.34, mz: 0.13, ax: -0.02, ay: 1.44, az: -0.82, ac: 1, w: 28 }], [0.6, { ty: 0.75, my: 0.32, tp: 0.34, mz: 0.13, ax: 0, ay: 1.4, az: -0.72 }], [0.95, {}]] },
  sierp: { dl: 1.05, hit: [0.34, 0.62], dmg: 12, pchnij: 0.35, kl: [[0, {}], [0.32, { ty: -0.75, my: -0.25, ax: 0.42, ay: 1.4, az: -0.02, kuc: 0.32, w: 14 }], [0.5, { ty: 0.4, my: 0.2, ax: 0.22, ay: 1.48, az: -0.62, ac: 0.7, tp: 0.2, w: 26 }], [0.64, { ty: 0.9, my: 0.35, ax: -0.28, ay: 1.46, az: -0.42, tp: 0.2, w: 20 }], [1.05, {}]] },
  podbrodkowy: { dl: 1.1, hit: [0.4, 0.62], dmg: 14, pchnij: 0.35, kl: [[0, {}], [0.36, { kuc: 0.7, ty: -0.5, my: -0.2, tp: 0.32, ax: 0.22, ay: 0.95, az: -0.12, w: 14 }], [0.54, { kuc: 0, ty: 0.5, my: 0.25, tp: -0.06, mz: 0.1, ax: 0.03, ay: 1.62, az: -0.52, ac: 0.8, w: 28 }], [0.72, { kuc: 0, ty: 0.55, tp: -0.16, ax: 0.02, ay: 1.9, az: -0.3 }], [1.1, {}]] },
  korpus: { dl: 0.95, hit: [0.32, 0.54], dmg: 9, nisko: true, pchnij: 0.4, kl: [[0, {}], [0.28, { kuc: 0.75, ty: -0.45, tr: 0.2, tp: 0.4, ax: 0.2, ay: 1.05, az: -0.05, w: 15 }], [0.46, { kuc: 0.7, ty: 0.55, my: 0.2, tp: 0.46, mz: 0.12, ax: 0, ay: 1.02, az: -0.74, ac: 1, w: 27 }], [0.95, {}]] },
  mlot: { dl: 1.45, hit: [0.62, 0.86], dmg: 17, obie: true, pchnij: 0.35, kl: [[0, {}], [0.55, { tp: -0.28, kuc: 0, gp: 0.15, ax: 0.08, ay: 2.02, az: 0.02, bx: 0.08, by: 2.02, bz: 0.02, w: 12 }], [0.76, { tp: 0.6, kuc: 0.4, mz: 0.12, ax: 0.05, ay: 1.1, az: -0.7, bx: 0.05, by: 1.1, bz: -0.7, ac: 0.6, bc: 0.6, w: 28 }], [0.98, { tp: 0.6, kuc: 0.45, mz: 0.12, ax: 0.06, ay: 0.85, az: -0.6, bx: 0.06, by: 0.85, bz: -0.6 }], [1.45, {}]] },
  kopniak: { dl: 1.3, hit: [0.48, 0.72], dmg: 14, stopa: true, odrzut: 0.8, kl: [[0, {}], [0.38, { kn: 1, kx: 0.1, ky: 0.5, kz: -0.12, mx: -0.08, tp: -0.04, ax: 0.2, ay: 1.3, az: -0.26 }], [0.56, { kn: 1, kx: 0.05, ky: 0.82, kz: -0.72, mx: -0.08, mp: -0.24, tp: -0.2, mz: 0.06, ax: 0.42, ay: 1.05, az: 0.1, bx: 0.16, by: 1.45, bz: -0.34, w: 27 }], [0.74, { kn: 1, kx: 0.07, ky: 0.7, kz: -0.6, mx: -0.08, mp: -0.16 }], [1.0, { kn: 1, kx: 0.12, ky: 0.02, kz: -0.26, kuc: 0.32, tp: 0.24 }], [1.1, { kuc: 0.34 }], [1.3, {}]] },
  kolano: { dl: 1.05, hit: [0.36, 0.6], dmg: 11, stopa: true, kl: [[0, {}], [0.26, { ax: 0.16, ay: 1.5, az: -0.6, bx: 0.16, by: 1.5, bz: -0.6, tp: 0.2 }], [0.46, { kn: 1, kx: 0.08, ky: 0.62, kz: -0.34, mz: 0.14, mp: -0.1, tp: 0.05, ax: 0.14, ay: 1.12, az: -0.34, bx: 0.14, by: 1.12, bz: -0.34, w: 26 }], [0.62, { kn: 1, kx: 0.08, ky: 0.55, kz: -0.32, mz: 0.1 }], [0.84, { kn: 1, kx: 0.12, ky: 0.02, kz: -0.14 }], [1.05, {}]] },
  // --- gesty
  piesci: { dl: 1.7, stuk: [0.42, 0.82], kl: [[0, {}], [0.28, { ax: 0.34, ay: 1.28, az: -0.4, bx: 0.34, by: 1.28, bz: -0.4, ty: 0, tp: 0 }], [0.42, { ax: 0.07, ay: 1.28, az: -0.42, bx: 0.07, by: 1.28, bz: -0.42, ty: 0, tp: 0.05, w: 30 }], [0.64, { ax: 0.34, ay: 1.28, az: -0.4, bx: 0.34, by: 1.28, bz: -0.4, ty: 0, tp: 0 }], [0.82, { ax: 0.07, ay: 1.28, az: -0.42, bx: 0.07, by: 1.28, bz: -0.42, ty: 0, tp: 0.05, w: 30 }], [1.1, { ax: 0.07, ay: 1.28, az: -0.42, bx: 0.07, by: 1.28, bz: -0.42, ty: 0, gr: 0.25 }], [1.7, {}]] },
  wabi: { dl: 2.0, kl: [[0, {}], [0.4, { ax: 0.1, ay: 1.3, az: -0.7, bx: 0.34, by: 0.95, bz: -0.05, ty: 0.3, kuc: 0.05, tp: -0.05 }], [0.65, { ax: 0.12, ay: 1.45, az: -0.42, bx: 0.34, by: 0.95, bz: -0.05, ty: 0.2, tp: -0.05 }], [0.9, { ax: 0.1, ay: 1.3, az: -0.7, bx: 0.34, by: 0.95, bz: -0.05, ty: 0.3, tp: -0.05 }], [1.15, { ax: 0.12, ay: 1.45, az: -0.42, bx: 0.34, by: 0.95, bz: -0.05, ty: 0.2, tp: -0.05, gr: 0.2 }], [2.0, {}]] },
  barki: { dl: 2.0, kl: [[0, {}], [0.4, { gr: 0.4, tr: 0.12, ax: 0.32, ay: 1.0, az: 0.05, bx: 0.32, by: 0.9, bz: -0.1 }], [0.95, { gr: -0.4, tr: -0.12, bx: 0.32, by: 1.0, bz: 0.05, ax: 0.32, ay: 0.9, az: -0.1 }], [1.4, { gp: 0.15, tp: -0.08, ax: 0.36, ay: 0.95, az: 0.08, bx: 0.36, by: 0.95, bz: 0.08 }], [2.0, {}]] },
  triumf: { dl: 3.4, kl: [[0, {}], [0.5, { kuc: 0.4, tp: 0.3, ax: 0.2, ay: 1.0, az: -0.3, bx: 0.2, by: 1.0, bz: -0.3 }], [0.85, { kuc: 0, tp: -0.14, gp: 0.45, ax: 0.26, ay: 2.12, az: -0.05, bx: 0.26, by: 2.12, bz: -0.05, w: 12 }], [1.5, { kuc: 0, tp: -0.14, gp: 0.45, ax: 0.26, ay: 1.8, az: -0.1, bx: 0.26, by: 2.12, bz: -0.05, ty: 0.35 }], [2.1, { kuc: 0, tp: -0.14, gp: 0.45, ax: 0.26, ay: 2.12, az: -0.05, bx: 0.26, by: 1.8, bz: -0.1, ty: -0.35 }], [2.7, { kuc: 0, tp: -0.1, gp: 0.4, ax: 0.26, ay: 2.1, az: -0.05, bx: 0.26, by: 2.1, bz: -0.05 }], [3.4, {}]] },
  // --- uniki
  zejscie: { dl: 0.85, kl: [[0, {}], [0.18, { kuc: 0.72, tr: -0.5, mx: 0.1, tp: 0.3, w: 18 }], [0.42, { kuc: 0.6, tr: -0.3, mx: 0.12, ty: -0.3, w: 14 }], [0.85, {}]] },
  schyla: { dl: 0.9, kl: [[0, {}], [0.18, { kuc: 1, tp: 0.55, gp: 0.05, w: 18 }], [0.5, { kuc: 0.95, tp: 0.5 }], [0.9, {}]] },
  odskok: { dl: 0.9, kl: [[0, {}], [0.16, { tp: -0.24, mz: -0.1, kuc: 0.36, dy: 0.7, w: 16 }], [0.5, { kuc: 0.36, tp: 0.1 }], [0.9, {}]] },
  // --- reakcje
  trafGlowa: { dl: 0.9, w: 24, kl: [[0, {}], [0.09, { gy: 0.85, gr: 0.4, ty: 0.45, tp: -0.1 }], [0.35, { gy: 0.45, gr: 0.25, ty: 0.3, tp: 0.1, w: 12 }], [0.9, {}]] },
  trafKlatka: { dl: 0.9, w: 24, kl: [[0, {}], [0.11, { tp: -0.4, mz: -0.12, gp: -0.25, ax: 0.4, ay: 1.3, az: -0.4, bx: 0.4, by: 1.3, bz: -0.4 }], [0.4, { tp: 0.2, kuc: 0.3, w: 12 }], [0.9, {}]] },
  trafBrzuch: { dl: 1.1, w: 22, kl: [[0, {}], [0.13, { tp: 0.7, mz: -0.15, kuc: 0.45, gp: -0.4, ax: 0.08, ay: 1.05, az: -0.24, bx: 0.08, by: 1.05, bz: -0.24 }], [0.55, { tp: 0.55, kuc: 0.4, ax: 0.08, ay: 1.05, az: -0.24, bx: 0.08, by: 1.05, bz: -0.24, w: 10 }], [1.1, {}]] },
  zatacza: { dl: 1.6, w: 15, kl: [[0, {}], [0.15, { tp: -0.45, tr: 0.25, gp: 0.4, gy: 0.4, ax: 0.5, ay: 1.6, az: -0.1, bx: 0.46, by: 1.2, bz: -0.1 }], [0.6, { tp: 0.3, tr: -0.25, kuc: 0.5, gp: -0.35, gy: -0.3, ax: 0.36, ay: 0.9, bx: 0.4, by: 1.1 }], [1.1, { tp: 0.35, tr: 0.1, kuc: 0.4, gp: -0.3 }], [1.6, {}]] },
};

function spoczynek() {
  const T = (v) => new M4().makeTranslation(v.x, v.y, v.z), R = [T(J.mie), T(J.pas), T(J.klp), T(J.glo)];
  for (const s of [-1, 1]) { const b = J.bark(s), l = V(b.x, b.y - RAM, 0), w = V(b.x, l.y - PRZ, 0); R.push(os(new M4(), b, l, PRZOD), os(new M4(), l, w, PRZOD), T(w)); }
  for (const s of [-1, 1]) { const h = J.biodro(s), f = V(s * 0.14, 0, 0), a = f.clone().add(KOST), k = V(s * 0.13, h.y - 0.37, -0.03); R.push(os(new M4(), h, k, PRZOD, 0), os(new M4(), k, a, PRZOD, 0), T(f)); }
  return R;
}
function zbuduj() {
  const s = new Siatka(), g = new Siatka(), R = spoczynek(), W = (o, r, h, x, y, z, kol, k, rx = 0, rz = 0, n = 10) => o.dodaj(new THREE.CylinderGeometry(r, r, h, n), new M4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1)), kol, k), P2I = Math.PI / 2;
  // miednica i pas
  s.skrzynka(0, 0.87, 0, 0.3, 0.13, 0.21, CI, MIE); s.skrzynka(0, 0.8, -0.03, 0.12, 0.12, 0.2, ME, MIE); s.skrzynka(0, 0.92, 0, 0.24, 0.06, 0.18, C2, MIE); for (const d of [-1, 1]) { s.skrzynka(d * 0.17, 0.9, 0, 0.08, 0.13, 0.19, ME, MIE, 0, 0, d * 0.2); s.skrzynka(d * 0.17, 0.9, -0.1, 0.05, 0.05, 0.02, PO, MIE); }
  W(s, 0.095, 0.16, 0, 1.0, 0, C2, PAS); for (let k = 0; k < 3; k++) W(s, 0.115, 0.022, 0, 0.95 + k * 0.045, 0, M2, PAS, 0, 0, 12); for (const d of [-1, 1]) W(s, 0.018, 0.2, d * 0.1, 1.03, -0.07, ST, PAS, 0.2, d * 0.15, 6);
  // klatka: pancerz z ukośnymi płytami, kratki, plecak z dyszami
  s.skrzynka(0, 1.18, 0, 0.32, 0.16, 0.22, ME, KLP, 0, 0, 0, 1.2); s.skrzynka(0, 1.36, 0.01, 0.46, 0.24, 0.27, ME, KLP, 0, 0, 0, 0.94); for (const d of [-1, 1]) { s.skrzynka(d * 0.115, 1.38, -0.14, 0.19, 0.17, 0.05, PO, KLP, -0.16, d * -0.2); s.skrzynka(d * 0.115, 1.245, -0.125, 0.16, 0.07, 0.04, M2, KLP, 0.25, d * -0.2); for (let k = 0; k < 3; k++) s.skrzynka(d * 0.17, 1.2 + k * 0.022, -0.128, 0.07, 0.009, 0.02, C2, KLP); s.skrzynka(d * 0.1, 1.38, 0.17, 0.13, 0.24, 0.1, CI, KLP); W(s, 0.05, 0.1, d * 0.1, 1.23, 0.19, C2, KLP, 0.35, 0, 10); W(g, 0.038, 0.012, d * 0.1, 1.185, 0.205, 0x4fb8ff, KLP, 0.35, 0, 10); }
  s.skrzynka(0, 1.505, 0, 0.22, 0.06, 0.18, CI, KLP); W(s, 0.066, 0.03, 0, 1.27, -0.14, C2, KLP, P2I, 0, 14); W(g, 0.047, 0.034, 0, 1.27, -0.143, 0x60d0ff, KLP, P2I, 0, 14);
  // głowa
  W(s, 0.05, 0.08, 0, 1.55, 0, C2, GLO); s.skrzynka(0, 1.645, -0.005, 0.17, 0.15, 0.19, ME, GLO, 0, 0, 0, 0.85); s.skrzynka(0, 1.59, -0.07, 0.13, 0.06, 0.09, M2, GLO, 0.2); s.skrzynka(0, 1.72, 0.0, 0.05, 0.05, 0.2, PO, GLO, -0.1); s.skrzynka(0, 1.69, -0.09, 0.18, 0.025, 0.05, PO, GLO, 0.2); for (const d of [-1, 1]) { s.skrzynka(d * 0.095, 1.64, 0.01, 0.03, 0.09, 0.1, CI, GLO); W(s, 0.006, 0.13, d * 0.1, 1.73, 0.03, ST, GLO, 0.25, 0, 5); } g.skrzynka(0, 1.655, -0.099, 0.14, 0.028, 0.02, 0xff3020, GLO);
  for (const d of [-1, 1]) {
    const n = REK + (d > 0 ? 3 : 0), b = J.bark(d);
    s.dodaj(new THREE.SphereGeometry(0.085, 10, 7), T3(b.x, b.y, 0), CI, n); s.skrzynka(b.x + d * 0.03, b.y + 0.06, 0, 0.17, 0.1, 0.22, ME, n, 0, 0, d * -0.22, 0.8); s.skrzynka(b.x + d * 0.085, b.y + 0.03, 0, 0.03, 0.1, 0.16, PO, n, 0, 0, d * -0.1); s.skrzynka(b.x, b.y - 0.19, 0, 0.1, 0.24, 0.11, ME, n); W(s, 0.016, 0.24, b.x - d * 0.02, b.y - 0.2, 0.07, ST, n, 0, 0, 6);
    const l = b.y - RAM; W(s, 0.056, 0.13, b.x, l, 0, C2, n + 1, 0, P2I, 12); s.skrzynka(b.x, l - 0.18, 0, 0.13, 0.25, 0.14, CI, n + 1, 0, 0, 0, 0.8); s.skrzynka(b.x + d * 0.06, l - 0.18, 0, 0.03, 0.22, 0.12, ME, n + 1); s.skrzynka(b.x + d * 0.078, l - 0.13, 0, 0.012, 0.1, 0.05, PO, n + 1); W(s, 0.06, 0.03, b.x, l - 0.33, 0, ST, n + 1, 0, 0, 12);
    const w = l - PRZ; s.skrzynka(b.x, w - 0.045, 0, 0.12, 0.13, 0.145, PO, n + 2, 0, 0, 0, 0.92); for (let k = 0; k < 4; k++) s.skrzynka(b.x - d * 0.045, w - 0.115, -0.05 + k * 0.034, 0.05, 0.05, 0.028, P2, n + 2); s.skrzynka(b.x - d * 0.02, w - 0.05, -0.085, 0.05, 0.08, 0.035, P2, n + 2); s.skrzynka(b.x, w - 0.125, 0, 0.09, 0.02, 0.13, CI, n + 2);
    const q = NOG + (d > 0 ? 3 : 0), h = V().setFromMatrixPosition(R[q]), k2 = V().setFromMatrixPosition(R[q + 1]);
    s.dodaj(new THREE.SphereGeometry(0.075, 10, 7), T3(h.x, h.y, 0), C2, q); s.skrzynka(h.x + d * 0.005, h.y - 0.19, -0.012, 0.135, 0.26, 0.15, ME, q, 0.05, 0, 0, 1.12); s.skrzynka(h.x + d * 0.075, h.y - 0.18, -0.01, 0.02, 0.18, 0.1, M2, q); W(s, 0.018, 0.26, h.x, h.y - 0.2, 0.085, ST, q, 0.05, 0, 6);
    W(s, 0.06, 0.14, k2.x, k2.y, k2.z, C2, q + 1, 0, P2I, 12); s.skrzynka(k2.x, k2.y + 0.01, k2.z - 0.07, 0.11, 0.12, 0.05, PO, q + 1, -0.1); s.skrzynka(k2.x, k2.y - 0.19, k2.z + 0.03, 0.14, 0.28, 0.16, CI, q + 1, -0.08, 0, 0, 0.82); s.skrzynka(k2.x, k2.y - 0.2, k2.z - 0.05, 0.1, 0.24, 0.04, ME, q + 1, -0.05); W(s, 0.02, 0.2, k2.x, k2.y - 0.14, k2.z + 0.12, ST, q + 1, -0.12, 0, 6);
    const f = d * 0.14; W(s, 0.045, 0.12, f, 0.095, 0.02, C2, q + 2, 0, P2I, 10); s.skrzynka(f, 0.045, -0.02, 0.17, 0.09, 0.26, CI, q + 2, 0, 0, 0, 0.8); s.skrzynka(f, 0.035, -0.17, 0.15, 0.065, 0.08, PO, q + 2, 0.25); s.skrzynka(f, 0.03, 0.12, 0.13, 0.06, 0.07, M2, q + 2);
  }
  return { s, g, R };
}
const T3 = (x, y, z) => new M4().makeTranslation(x, y, z);
const _a = V(), _b = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new M4(), OBR = new M4().makeRotationX(Math.PI);

export class Robot {
  constructor(scene) {
    this.root = new THREE.Group(); scene.add(this.root); const Z = zbuduj(); this.R = Z.R; this.Ri = Z.R.map((m) => m.clone().invert()); this.skel = szkielet(this.root, Z.R); this.B = this.skel.bones; this.C = this.B.map(() => new M4());
    const ska = { value: 1 }; this.mat = metal(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), { pl: [0.085, 0.026], ska }); this.swiatlo = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }); this.root.add(zeSkala(Z.s.mesh(this.mat, this.skel), ska), Z.g.mesh(this.swiatlo, this.skel));
    // płomień dysz przy zrywie
    this.plomien = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 8, 1, true).rotateX(Math.PI).translate(0, -0.2, 0), new THREE.MeshBasicMaterial({ color: 0x70c8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.plomien2 = this.plomien.clone(); for (const [p, x] of [[this.plomien, -0.1], [this.plomien2, 0.1]]) { p.position.set(x, 0.04, 0.215); p.rotation.x = 0.6; p.visible = false; p.frustumCulled = false; this.B[KLP].add(p); }
    this.arms = [-1, 1].map((sd) => ({ sd, cur: V(), prev: V(), vel: V() })); this.r = new Odtwarzacz(RUCHY_ROBOTA); this.e = new Odtwarzacz(RUCHY_ROBOTA); this.spr = new Sprezyny(POZA); this.poza = { ...POZA }; this.pR = {}; this.pE = {};
    this.stopy = new Stopy(); this.stopy.dlug = 0.9; this.stopy.naZiemi = (f) => { if (this.onStep && this.mode !== 'ko') this.onStep(V(f.p.x, this.root.position.y, f.p.z)); };
    // pasek życia nad głową
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 40; this.barCv = cv; this.barTex = new THREE.CanvasTexture(cv);
    this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.barTex, toneMapped: false, fog: false })); this.bar.scale.set(0.24, 0.038, 1); this.root.add(this.bar); this.bar.position.y = 2.02;
    this.root.visible = false; this.yaw = 0; this.S = 60; this.czas = 0; this.reset(); this.onStep = null; this.onSwing = null; this.onLand = null; this.onStuk = null;
  }
  reset() {
    this.hp = 150; this.maxHp = 150; this.mode = 'approach'; this.alive = true; this.stun = 0; this.stunImm = 0; this.guard = 0; this.atkT = 2; this.r.stop(); this.e.stop(); this.kopie = 0; this.koT = 0; this.landed = false; this.spd = 0; this.zryw = null; this.zrT = rnd(5, 9); this.gestT = rnd(4, 8); this.unikT = 0; this.combo = 0; this.byloFoe = false; this.wolne = 0;
    this.vel = V(); this.lastBar = -1; this.root.quaternion.setFromAxisAngle(Y, this.yaw || 0); this.hitFlash = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.spr.ustaw(POZA); this.y0 = undefined;
  }
  spawn(pos, yaw, S) { this.root.position.copy(pos); this.yaw = yaw; this.S = S; this.root.scale.setScalar(S); this.bar.scale.set(0.24 / S, 0.038 / S, 1); /* sprite liczy rozmiar w układzie widoku (skala gracza) */ this.root.visible = true; this.reset(); this.active = true; this.stopy.ok = false; this.r.zacznij('piesci'); this.uloz(1e-3, S); for (const a of this.arms) a.vel.set(0, 0, 0); }
  hide() { this.root.visible = false; this.active = false; this.przerwij(); }
  przerwij() { this.r.stop(); this.zryw = null; this.combo = 0; this.kopie = 0; }
  setViewScale(vs) { this.bar.scale.set(0.24 / vs, 0.038 / vs, 1); }
  get punch() { return this.r.jest() && this.r.a.d.hit ? this.r.a : null; }
  pkt(k, x, y, z) { return this.root.localToWorld(V(x, y, z).applyMatrix4(this.Ri[k]).applyMatrix4(this.C[k])); }
  // punkty trafień (świat): głowa, pierś, brzuch
  spheres(S) { return [{ part: 'head', p: this.pkt(GLO, 0, 1.64, 0), r: 0.13 * S }, { part: 'chest', p: this.pkt(KLP, 0, 1.34, 0), r: 0.24 * S }, { part: 'belly', p: this.pkt(MIE, 0, 0.98, 0), r: 0.2 * S }]; }
  fists() { const a = this.r.a, b = this.r.bije(); return this.arms.map((x) => ({ p: x.cur.clone(), v: x.vel, striking: b && !a.d.stopa && (a.d.obie || a.sd === x.sd) })); }
  ostrza() { const a = this.r.a; if (!a || a.trafil || !this.r.bije()) return []; if (a.d.stopa) return [{ p: this.pkt(NOG + (a.sd > 0 ? 5 : 2), a.sd * 0.14, 0.06, -0.14), v: this.przod().multiplyScalar(this.S), r: 0.13, dmg: a.d.dmg, ruch: a }]; return this.fists().filter((f) => f.striking).map((f) => ({ p: f.p, v: f.v, r: 0.05, dmg: a.d.dmg, ruch: a })); }
  zablokowany() { const a = this.r.a; if (a) { a.trafil = true; this.r.t = Math.max(this.r.t, a.d.hit[1]); } this.stun = 0.25; this.combo = 0; }
  przod(o = V()) { return o.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  reakcja(n, sd, sila) { this.e.zacznij(n, sd, { sila }); }
  zagraj(n, sd, cel) { const a = this.r.zacznij(n, sd, { cel: cel ? cel.clone() : null }); this.kopie = a.d.stopa ? a.sd : 0; return a.dl; }
  // trafienie przez gracza; dmg 0..; dir — kierunek ciosu (świat)
  hit(dmg, dir, part, S) {
    if (!this.alive) return 0;
    let d = dmg * (part === 'head' ? 1.5 : 1); const gard = this.guard > 0 && part !== 'belly'; if (gard) d *= 0.25;
    this.hp = Math.max(0, this.hp - d); this.hitFlash = 0.2; const k = Math.min(1, d / 20), h = dir.clone().setY(0); if (h.lengthSq() < 1e-6) h.copy(this.przod()).negate(); h.normalize(); this.vel.addScaledVector(h, (d > 1 ? 0.25 : 0) * S + k * 0.9 * S);
    if (d > 1.5) { const f = this.przod(), bok = h.x * -f.z + h.z * f.x, sd = bok > 0 ? -1 : 1, duzy = d > 13 && this.stunImm <= 0; if (!gard && (duzy || !this.e.jest() || this.e.t > 0.3)) this.reakcja(duzy ? 'zatacza' : part === 'head' ? 'trafGlowa' : part === 'belly' ? 'trafBrzuch' : 'trafKlatka', sd, clamp(0.35 + d / 16, 0.4, 1.1)); }
    if (d > 9 && this.stunImm <= 0) { this.stun = Math.max(this.stun, 0.2 + k * 0.45); this.stunImm = 1.5; this.zryw = null; if (!this.r.bije() && Math.random() < 0.6) this.przerwij(); }
    if (this.hp <= 0) { this.przerwij(); this.e.stop(); this.alive = false; this.mode = 'ko'; this.koT = 0; this.landed = false; this.fallDir = h; }
    return d;
  }
  // AI i animacja. playerHead/handsW — świat; S — skala; zdarzenia przez callbacki
  update(dt, S, playerHead, handsW) {
    if (!this.active) return; this.S = S; const R = this.root, pos = R.position, zywy = this.foe === undefined || !this.foe || this.foe.alive === undefined ? true : this.foe.alive();
    this.hitFlash = Math.max(0, this.hitFlash - dt); this.swiatlo.color.setScalar(this.hitFlash > 0 ? 1.9 : this.alive ? 1 : 0.14 + (Math.random() < 0.08 ? 0.7 : 0)); this.mat.emissive.setScalar(this.hitFlash > 0 ? 0.12 : 0);
    if (this.mode === 'ko') { this.nokaut(dt, S); return; }
    const to = V(playerHead.x - pos.x, 0, playerHead.z - pos.z), dist = to.length() / S, r = this.r;
    for (const k of ['stun', 'guard', 'unikT']) this[k] = Math.max(0, this[k] - dt); for (const k of ['stunImm', 'atkT', 'zrT', 'gestT']) this[k] -= dt;
    if (zywy) this.byloFoe = true; else if (this.byloFoe) { this.byloFoe = false; this.przerwij(); this.zagraj('triumf'); }
    const zajety = r.jest() || this.zryw;
    // obrót do gracza — płynny, wolniejszy w trakcie ciosu
    const dy = wrap(Math.atan2(-to.x, -to.z) - this.yaw), mx = (r.bije() ? 0.5 : 1.7) * dt; this.obr = lerp(this.obr || 0, clamp(dy, -mx, mx), Math.min(1, dt * 7)); if (this.stun <= 0) this.yaw += this.obr;
    // garda albo unik, gdy dłoń gracza szybko się zbliża
    if (!zajety && this.guard <= 0 && this.stun <= 0) for (const h of handsW) { if (h.p.distanceTo(_a.set(pos.x, playerHead.y, pos.z)) / S < 1.1 && h.v.length() / S > 2.2 && Math.random() < 0.5) { if (Math.random() < 0.55 || this.unikT > 0) this.guard = rnd(0.5, 0.9); else { this.unikT = rnd(1.4, 2.6); const q = Math.random(), sd = Math.random() < 0.5 ? -1 : 1, f = this.przod(); if (q < 0.5) { this.zagraj('zejscie', sd); this.vel.addScaledVector(V(-f.z, 0, f.x), sd * 0.5 * S); } else if (q < 0.75) this.zagraj('schyla'); else { this.zagraj('odskok'); this.vel.addScaledVector(f, -1.2 * S); } } break; } }
    // ataki
    if (!r.jest() && !this.zryw && this.stun <= 0 && zywy) {
      if (dist < 0.98 && this.atkT <= 0) { this.guard = 0; const n = r.losuj([['prosty', 3], ['krzyzowy', 2.2], ['sierp', 2], ['podbrodkowy', 1.4], ['korpus', 1.6], ['mlot', 1], ['kopniak', 1.3], ['kolano', dist < 0.7 ? 1.4 : 0.1]]); this.zagraj(n, n === 'prosty' ? -1 : Math.random() < 0.5 ? -1 : 1, playerHead); this.combo = Math.random() < 0.45 ? 1 + (Math.random() * 2 | 0) : 0; this.atkT = rnd(0.7, 1.7); }
      else if (dist > 1.5 && dist < 4.5 && this.zrT <= 0) { this.zryw = { t: 0 }; this.zrT = rnd(9, 15); if (this.onSwing) this.onSwing(); }
      else if (dist > 1.4 && this.gestT <= 0) { this.gestT = rnd(8, 14); this.zagraj(['piesci', 'wabi', 'barki'][Math.random() * 3 | 0]); }
    }
    // ruch: podejście, krążenie, zryw na dyszach
    const fwd = to.clone().normalize(), side = V(-fwd.z, 0, fwd.x), mv = V(); let chce = 0;
    if (this.stun <= 0) { if (dist > 0.8) chce = dist > 1.3 ? 0.46 : 0.3; else if (dist < 0.52) chce = -0.3; }
    if (this.zryw) { const z = this.zryw; z.t += dt; chce = 1.9 * gl((z.t - 0.25) / 0.4); if (dist < 0.98) { this.zryw = null; this.spd *= 0.35; this.zagraj('krzyzowy', 1, playerHead); r.t = 0.2; } else if (z.t > 2.2) this.zryw = null; }
    if (r.jest()) chce *= r.a.d.hit ? (r.t < r.a.d.hit[0] ? 0.5 : 0.15) : 0;
    this.spd += (chce - this.spd) * Math.min(1, dt * (this.zryw ? 5 : 2.6)); mv.addScaledVector(fwd, this.spd * S); if (dist < 1.2 && !zajety && this.stun <= 0) mv.addScaledVector(side, 0.17 * this.strafe * S); if (Math.random() < dt * 0.35) this.strafe = -this.strafe;
    pos.addScaledVector(mv, dt).addScaledVector(this.vel, dt); this.vel.multiplyScalar(Math.exp(-dt * 3)); this.speed = mv.length() + this.vel.length();
    if (r.jest()) {
      const a = r.a, t0 = r.t, kon = r.krok(dt); if (a.start) { if (a.cel) a.cel.copy(playerHead).add(V(0, a.d.nisko ? -0.42 * S : a.n === 'podbrodkowy' ? -0.08 * S : -0.03 * S, 0)); if (a.d.pchnij && dist > 0.6) this.vel.addScaledVector(fwd, Math.min(1.3, (dist - 0.5) * 2.4) * a.d.pchnij * 2 * S); if (this.onSwing) this.onSwing(a); }
      if (a.d.stuk) for (const q of a.d.stuk) if (t0 < q && r.t >= q && this.onStuk) this.onStuk(this.arms[0].cur.clone().lerp(this.arms[1].cur, 0.5));
      if (kon) { this.kopie = 0; if (a.d.hit && this.combo > 0 && dist < 1.05 && this.stun <= 0 && zywy) { this.combo--; this.zagraj(r.losuj([['krzyzowy', 2], ['sierp', 2], ['korpus', 1.5], ['podbrodkowy', 1.5], ['prosty', 1]]), -a.sd, playerHead); r.t = 0.08; } }
    }
    this.e.krok(dt); this.zlozPoze(playerHead, dist); this.uloz(dt, S); this.drawBar();
  }
  zlozPoze(cel, dist) {
    const P = this.poza, r = this.r; let b = dist < 3.2 ? BOKS : POZA, w = 11; if (this.zryw) { b = ZRYW; w = 14; } else if (this.guard > 0) { b = GARDA; w = 16; } for (const k in POZA) P[k] = b[k];
    // bokserskie „tańczenie”: kołysanie tułowia i pięści
    const c = this.czas; if (b === BOKS) { P.mx += Math.sin(c * 1.5) * 0.045; P.tr += Math.sin(c * 1.5) * 0.09; P.kuc += Math.abs(Math.sin(c * 1.5)) * 0.06; P.ly += Math.sin(c * 2.2) * 0.025; P.ry += Math.sin(c * 2.2 + 1.4) * 0.025; P.lz += Math.sin(c * 1.8) * 0.03; } const zm = clamp(1 - this.hp / 60, 0, 1); P.tp += 0.14 * zm; P.gr += 0.16 * zm; P.ry -= 0.12 * zm;
    let patrz = 1; this.ac = this.bc = 0; if (r.jest()) { const q = { ...P }; r.poza(q, this.pR); for (const k in POZA) P[k] = this.pR[k]; w = Math.max(r.a.d.w || 11, this.pR.w); this.ac = this.pR.ac; this.bc = this.pR.bc; if (r.a.n === 'triumf' || r.a.n === 'barki') patrz = 0; }
    if (this.e.jest()) { this.e.poza(POZA, this.pE); const s = this.e.a.sila * (r.jest() ? 0.7 : 1); for (const k in POZA) P[k] += (this.pE[k] - POZA[k]) * s; w = Math.max(w, this.e.a.d.w); patrz *= 0.3; }
    if (cel && patrz) { const h = this.pkt(GLO, 0, 1.64, 0); P.gp += clamp(Math.atan2(cel.y - h.y, Math.hypot(cel.x - h.x, cel.z - h.z) + 0.2 * this.S), -0.6, 0.6) * patrz; P.gy += clamp(wrap(Math.atan2(-(cel.x - h.x), -(cel.z - h.z)) - this.yaw), -1, 1) * patrz; }
    this.w = w;
  }
  // rozwiązanie ciała: stopy w świecie, biodra, tułów, ręce
  uloz(dt, S) {
    const C = this.C, R = this.root; this.czas += dt; if (this.mode !== 'ko') R.quaternion.setFromAxisAngle(Y, this.yaw); R.updateMatrixWorld(true);
    const p = this.spr.krok(dt, this.poza, this.w || 11, 0.86), F = this.stopy, wolne = this.wolne; for (const f of F.f) f.wolna = wolne > 0.5 || (p.kn > 0.12 && this.kopie === f.sd); F.krok(dt, S, R.position, this.yaw, 0.17, 0.02);
    const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), loc = F.f.map((f) => { const dx = (f.poz.x - R.position.x) / S, dz = (f.poz.z - R.position.z) / S; return { x: cs * dx - sn * dz, z: sn * dx + cs * dz, y: f.h, yaw: wrap(f.yaw - this.yaw), pit: f.pit, lot: f.lot }; });
    const chod = clamp(F.vs / 0.25, 0, 1) * (1 - wolne), q = 1 - Math.exp(-dt * 7), waga = (loc[0].lot ? 0.2 : 1) - (loc[1].lot ? 0.2 : 1); this.bok = lerp(this.bok || 0, -waga * 0.06 * chod + (loc[0].x + loc[1].x) * 0.25, q); this.skr = lerp(this.skr || 0, clamp((loc[0].z - loc[1].z) * 0.5, -0.35, 0.35), q); this.srZ = lerp(this.srZ || 0, clamp((loc[0].z + loc[1].z) / 2 + 0.02, -0.25, 0.25), q); this.ugi = lerp(this.ugi || 0, F.udar, 1 - Math.exp(-dt * 13));
    const px = p.mx + this.bok, pz = -p.mz + this.srZ * 0.4, my = p.my + this.skr * 0.7, mr = p.mr + this.bok * 0.5; let py = J.mie.y - p.kuc * 0.24 - this.ugi * 0.03; for (const [i, l] of loc.entries()) if (!l.lot && wolne < 0.5) { const hx = Math.hypot(l.x - px - (i ? 0.12 : -0.12), l.z + 0.02 - pz); py = Math.min(py, 0.12 + Math.sqrt(Math.max(0.09, 0.78 * 0.78 - hx * hx))); }
    const E = (m, rod, jr, j, x, y, z) => { _m.compose(jr ? _a.copy(j).sub(jr) : j, _q.setFromEuler(_e.set(x, y, z, 'YXZ')), _b.set(1, 1, 1)); if (rod) m.multiplyMatrices(rod, _m); else m.copy(_m); };
    const ty = p.ty - this.skr * 1.1 * chod, tp = p.tp + this.ugi * 0.05 + chod * 0.04 + this.spd * 0.04, tr = p.tr - mr; E(C[MIE], null, null, V(px, py, pz), -p.mp, my, mr); E(C[PAS], C[MIE], J.mie, J.pas, -tp * 0.4, ty * 0.4, tr * 0.4); E(C[KLP], C[PAS], J.pas, J.klp, -tp * 0.6, ty * 0.6, tr * 0.6); E(C[GLO], C[KLP], J.klp, J.glo, clamp(p.gp + tp + p.mp, -0.9, 1), clamp(p.gy - ty - my, -1.2, 1.2), p.gr - (tr + mr) * 0.8);
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, n = NOG + i * 3, l = loc[i], kop = this.kopie === sd ? clamp(p.kn, 0, 1) : 0, wl = Math.max(wolne, kop), h = J.biodro(sd).applyMatrix4(this.Ri[MIE]).applyMatrix4(C[MIE]); let fx = l.x, fy = l.y, fz = l.z, pit = l.pit, fy2 = l.yaw - sd * 0.12;
      if (wl > 0) { const o = kop > 0 ? _b.set(sd * p.kx, p.ky, p.kz) : _b.set(sd * 0.17, 0.03, 0); fx = lerp(fx, o.x, wl); fy = lerp(fy, o.y, wl); fz = lerp(fz, o.z, wl); pit = lerp(pit, kop > 0 ? clamp(p.ky, 0, 0.7) : -0.5, wl); }
      const fm = new M4().compose(V(fx, fy, fz), _q.setFromEuler(_e.set(pit, fy2, 0, 'YXZ')), V(1, 1, 1)), a = KOST.clone().applyMatrix4(fm), a0 = a.clone(), k = staw(V(), h, a, UDO, LYD, V(sd * 0.1 - Math.sin(fy2 + my) * 0.6, 0.02, -1)); fm.elements[12] += a.x - a0.x; fm.elements[13] += a.y - a0.y; fm.elements[14] += a.z - a0.z; C[n + 2].copy(fm); const ref = V(-Math.sin(fy2), 0.15, -Math.cos(fy2)); os(C[n], h, k, ref); os(C[n + 1], k, a, ref);
    }
    const A = this.r.a;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, n = REK + i * 3, m = i ? 'r' : 'l', b = J.bark(sd).applyMatrix4(this.Ri[KLP]).applyMatrix4(C[KLP]), d0 = V(sd * p[m + 'x'], p[m + 'y'] - this.ugi * 0.03, p[m + 'z'] + (loc[1 - i].z - loc[i].z) * 0.3 * chod), d = d0.clone().applyMatrix4(_m.multiplyMatrices(C[KLP], this.Ri[KLP])).lerp(d0, 0.55), w = A && A.cel ? (sd === A.sd ? this.ac : this.bc) : 0;
      if (w > 0.01) { const c = R.worldToLocal(A.cel.clone()); if (A.d.obie) c.x += sd * 0.07; d.lerp(c, Math.min(1, w)); }
      const l = staw(V(), b, d, RAM, PRZ, V(sd * 0.8, -0.8, 0.35)), wew = V(-sd, 0, 0).applyAxisAngle(Y, ty + my), ref = V().crossVectors(_a.copy(d).sub(l), wew).multiplyScalar(sd); if (ref.lengthSq() < 1e-5) ref.copy(PRZOD); ref.normalize(); os(C[n], b, l, ref); os(C[n + 1], l, d, ref); os(C[n + 2], d, _a.copy(d).multiplyScalar(2).sub(l), ref.addScaledVector(wew, 0.7)).multiply(OBR);
      const a = this.arms[i]; a.prev.copy(a.cur); a.cur.copy(R.localToWorld(d.clone())); a.vel.copy(a.cur).sub(a.prev).divideScalar(Math.max(dt, 1e-3)); if (a.vel.length() > 60 * S) a.vel.set(0, 0, 0);
    }
    for (let k = 0; k < C.length; k++) { this.B[k].matrix.copy(C[k]); this.B[k].matrixWorldNeedsUpdate = true; }
    const pl = clamp(p.dy, 0, 1.2) * (0.8 + 0.3 * Math.sin(this.czas * 70)); this.plomien.visible = this.plomien2.visible = pl > 0.05; if (pl > 0.05) for (const o of [this.plomien, this.plomien2]) o.scale.set(0.8 + pl * 0.3, pl, 0.8 + pl * 0.3);
  }
  // nokaut: iskrzy, chwieje się, klęka i wali się jak kłoda
  nokaut(dt, S) {
    this.koT += dt; const t = this.koT, P = this.poza, f = this.przod(), przod = f.dot(this.fallDir), T1 = 1.25, T2 = 1.15, u = clamp((t - T1) / T2, 0, 1); this.y0 = this.y0 ?? this.root.position.y; this.vel.multiplyScalar(Math.exp(-dt * 3)); this.root.position.addScaledVector(this.vel, dt);
    for (const k in POZA) P[k] = POZA[k]; const s = clamp(t / 0.35, 0, 1), z = 1 - u; P.kuc = 0.95 * s * z + 0.1 * u; P.tp = (0.25 * s + Math.sin(t * 7) * 0.05) * z; P.tr = Math.sin(t * 3.8) * 0.16 * z; P.gp = -0.55 * s * z; P.gr = 0.4 * s; P.gy = Math.sin(t * 9) * 0.2 * z; P.lx = P.rx = lerp(0.34, 0.5, u); P.ly = lerp(0.8, 1.25, u); P.ry = lerp(0.8, 1.0, u); P.lz = P.rz = lerp(-0.1, przod > 0 ? -0.05 : 0.08, u); this.w = 9;
    let kat = u * u * (1.3 - 0.3 * u) * Math.PI / 2 * 0.97; if (u >= 1) { const o = t - T1 - T2; kat -= Math.exp(-o * 4) * Math.abs(Math.sin(o * 8)) * 0.06; } this.wolne = clamp((u - 0.15) * 2.5, 0, 1);
    this.root.quaternion.setFromAxisAngle(V(this.fallDir.z, 0, -this.fallDir.x).normalize(), kat).multiply(_q.setFromAxisAngle(Y, this.yaw)); this.root.position.y = this.y0 + Math.sin(kat) * 0.14 * S;
    if (u >= 1 && !this.landed) { this.landed = true; if (this.onLand) this.onLand(); } this.speed = 0; this.uloz(dt, S); this.drawBar();
  }
  drawBar() {
    const v = Math.round(this.hp);
    if (v === this.lastBar) return; this.lastBar = v;
    const c = this.barCv.getContext('2d');
    c.clearRect(0, 0, 256, 40); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, 256, 40);
    c.fillStyle = v > this.maxHp * 0.3 ? '#ff9a3a' : '#ff3a2a'; c.fillRect(4, 4, 248 * v / this.maxHp, 32);
    c.fillStyle = '#fff'; c.font = 'bold 22px system-ui'; c.textAlign = 'center'; c.fillText(this.alive ? `ROBOT ${v}` : 'K.O.!', 128, 28);
    this.barTex.needsUpdate = true;
  }
  // ciało robota taranuje budynki
  colliders(S) { const p = this.root.position; return [{ p: V(p.x, 0.75 * S, p.z), r: 0.22 * S }, { p: V(p.x, 1.25 * S, p.z), r: 0.24 * S }]; }
}
