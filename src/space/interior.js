import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, box, C, HULL_MAT, rng, greebles, fighterAGeo, fighterBGeo } from './models.js';

// Moduł pod kadłubem krążownika (układ „wnętrza”: początek w środku podłogi hangaru, przód −Z).
// Z przodu hangar 90×22×70 m otwarty polem siłowym. Za nim pokład z siecią korytarzy: kręgosłup (wzdłuż),
// trzy korytarze poprzeczne, dwa boczne, cztery pomieszczenia (koszary, magazyn, mesa, maszynownia)
// i na końcu centrum dowodzenia. Końce korytarzy poprzecznych przy burtach to miejsca, w które
// wbijają się łodzie desantowe („kleszcze”) — ich kabina staje się częścią pokładu.
export const HG = { x: 45, h: 22, z0: -35, z1: 35 };
export const CROSS = [55, 85, 115];            // korytarze poprzeczne (środki)
export const CMD_Z = 140;                      // od tego z zaczyna się centrum dowodzenia
export const DECK_Z = 35;                      // od tego z — pokład (głębiej niż hangar)
export const POD = { len: 10, w: 4, h: 3.2 };  // kabina łodzi desantowej (wbita w burtę)
// miejsca wbicia: k = 2*i + (strona < 0); drzwi łodzi w płaszczyźnie burty x = ±44
export const BREACH = [];
CROSS.forEach((z, i) => [1, -1].forEach((s) => BREACH.push({ k: BREACH.length, s, x: 44 * s, z })));
// obszary do chodzenia [x0, x1, z0, z1, wysokość, strefa (0 — pokład, k+1 — kabina łodzi k), barwa ścian]
export const RECTS = [
  [-45, 45, -35, 35, 22, 0, 1],                 // hangar
  [-2, 2, 35, 140, 4, 0, 0.95],                 // kręgosłup
  ...CROSS.map((z) => [-44, 44, z - 2, z + 2, 4, 0, 0.95]),
  [-32, -28, 53, 117, 4, 0, 0.9], [28, 32, 53, 117, 4, 0, 0.9],
  [-24, -8, 62, 78, 5, 0, 0.82], [8, 24, 62, 78, 5, 0, 0.88],          // koszary, magazyn
  [-24, -8, 92, 108, 4.5, 0, 0.9], [8, 24, 92, 108, 6, 0, 0.78],       // mesa, maszynownia
  [-17, -15, 57, 62, 3, 0, 0.9], [-8, -2, 69, 71, 3, 0, 0.9], [2, 8, 69, 71, 3, 0, 0.9], [15, 17, 78, 83, 3, 0, 0.9],
  [15, 17, 87, 92, 3, 0, 0.9], [-8, -2, 99, 101, 3, 0, 0.9], [2, 8, 99, 101, 3, 0, 0.9], [-17, -15, 108, 113, 3, 0, 0.9],
  [-12, 12, 140, 158, 7, 0, 1],                 // centrum dowodzenia
  ...BREACH.map((b) => [b.s > 0 ? 44 : -44 - POD.len, b.s > 0 ? 44 + POD.len : -44, b.z - POD.w / 2, b.z + POD.w / 2, POD.h, b.k + 1, 1]),
];
export const ROOMS = { barracks: [-16, 70], storage: [16, 70], mess: [-16, 100], engine: [16, 100] };
export const BUTTON = new THREE.Vector3(0, 1.15, 154.6);
export const SPOTS = [[0, 4], [-14, 4], [14, 4], [-28, 4], [28, 4], [-7, 24], [7, 24], [-21, 24], [21, 24]];
export const PARK_Y = 2.2;

// przeszkody na podłodze (stół, pulpity, piedestał, stanowiska, wyposażenie): [x0, x1, z0, z1]
export const OBST = [[-3.6, 3.6, 146.4, 149.6], [-12, -9.75, 142, 156], [9.75, 12, 142, 156], [-0.55, 0.55, 154.05, 155.15],
  ...[-30, -18, -6, 6, 18, 30].map((x) => [x - 3, x + 3, 32, 35]),
  [-45, 45, -36, -34.4],                                                         // pole siłowe hangaru
  [-24, -21.8, 63, 77], [-10.2, -8, 63, 68], [-10.2, -8, 72, 77],               // prycze w koszarach
  [-22, -18.5, 94, 97.5], [-13.5, -10, 94, 97.5], [-22, -18.5, 102.5, 106], [-13.5, -10, 102.5, 106],   // stoły w mesie
  [10, 13.5, 94, 97.5], [18.5, 22, 94, 97.5], [10, 13.5, 102.5, 106], [18.5, 22, 102.5, 106],           // generatory
  [10, 12.5, 64, 66.5], [20, 22.5, 73, 75.5], [12, 14, 73.5, 75.5]];            // skrzynie w magazynie

// ---------- siatka 1 m: wysokość sufitu (0 = ściana) i strefa ----------
const GX0 = -56, GZ0 = -36, NX = 112, NZ = 198;
const GH = new Float32Array(NX * NZ), GZ = new Uint8Array(NX * NZ), GT = new Float32Array(NX * NZ);
for (const R of RECTS) for (let j = Math.max(0, R[2] - GZ0); j < Math.min(NZ, R[3] - GZ0); j++) for (let i = Math.max(0, R[0] - GX0); i < Math.min(NX, R[1] - GX0); i++) {
  const id = i + NX * j;
  if (R[5]) { if (!GH[id]) { GH[id] = R[4]; GZ[id] = R[5]; GT[id] = R[6]; } }
  else if (R[4] > GH[id] || GZ[id]) { GH[id] = R[4]; GZ[id] = 0; GT[id] = R[6]; }
}
const cellOf = (x, z) => { const i = Math.floor(x - GX0), j = Math.floor(z - GZ0); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : i + NX * j; };
// czy punkt jest na pokładzie; c — krążownik (kabiny łodzi liczą się tylko, gdy łódź jest wbita)
function open(x, z, c) {
  const id = cellOf(x, z); if (id < 0 || !GH[id]) return false;
  const k = GZ[id]; return !k || !!(c && c.breach && c.breach[k - 1]) || c === true;
}
export function walkable(x, z, r = 0.3, obst = true, c = null) {
  if (!open(x, z, c)) return false;
  if (r > 0) { const d = r * 0.7; if (!open(x + r, z, c) || !open(x - r, z, c) || !open(x, z + r, c) || !open(x, z - r, c) || !open(x + d, z + d, c) || !open(x - d, z + d, c) || !open(x + d, z - d, c) || !open(x - d, z - d, c)) return false; }
  if (obst) for (const O of OBST) if (x > O[0] - r && x < O[1] + r && z > O[2] - r && z < O[3] + r) return false;
  return true;
}
export function heightAt(x, z) { const id = cellOf(x, z); return id < 0 ? 0 : GH[id]; }
export const inCommand = (z) => z > CMD_Z;
export const onDeck = (z) => z > DECK_Z;
// linia widzenia / przejścia (obst — czy liczyć meble; do strzałów nie)
export function los(ax, az, bx, bz, c = null, r = 0, obst = false) {
  const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.5);
  for (let i = 1; i < n; i++) { const t = i / n; if (!walkable(ax + dx * t, az + dz * t, r, obst, c)) return false; }
  return true;
}

// ---------- nawigacja: graf węzłów, najkrótsze drogi liczone raz ----------
const NODES = [
  [0, 31], [-30, 25], [30, 25], [-30, -20], [30, -20], [0, 0],                                   // hangar
  [0, 37], [0, 55], [0, 70], [0, 85], [0, 100], [0, 115], [0, 130], [0, 138],                    // kręgosłup
  ...CROSS.flatMap((z) => [[-42, z], [-30, z], [-16, z], [16, z], [30, z], [42, z]]),
  [-30, 70], [30, 70], [-30, 100], [30, 100],                                                    // boczne
  [-16, 59.5], [-5, 70], [5, 70], [16, 80.5], [16, 89.5], [-5, 100], [5, 100], [-16, 110.5],     // drzwi
  [-16, 70], [16, 70], [-16, 100], [16, 100], [-12.5, 66], [-12.5, 74], [20, 66],                // pomieszczenia
  [0, 143], [-7, 145], [7, 145], [-7, 152], [7, 152],                                            // centrum
  ...BREACH.map((b) => [b.x + b.s * 5, b.z]),                                                    // kabiny łodzi
];
const NN = NODES.length, NEXT = new Int16Array(NN * NN).fill(-1);
{
  const D = new Float32Array(NN * NN).fill(Infinity);
  for (let a = 0; a < NN; a++) { D[a * NN + a] = 0; NEXT[a * NN + a] = a; }
  for (let a = 0; a < NN; a++) for (let b = a + 1; b < NN; b++) {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b], d = Math.hypot(bx - ax, bz - az);
    if (d < 60 && los(ax, az, bx, bz, true, 0.35, true)) { D[a * NN + b] = D[b * NN + a] = d; NEXT[a * NN + b] = b; NEXT[b * NN + a] = a; }
  }
  for (let k = 0; k < NN; k++) for (let a = 0; a < NN; a++) { const dak = D[a * NN + k]; if (dak === Infinity) continue; for (let b = 0; b < NN; b++) { const v = dak + D[k * NN + b]; if (v < D[a * NN + b]) { D[a * NN + b] = v; NEXT[a * NN + b] = NEXT[a * NN + k]; } } }
}
// najbliższy widoczny węzeł dla komórki (liczony leniwie)
const NODE_AT = new Int16Array(NX * NZ).fill(-2);
function nodeAt(id) {
  if (NODE_AT[id] !== -2) return NODE_AT[id];
  const x = GX0 + (id % NX) + 0.5, z = GZ0 + Math.floor(id / NX) + 0.5;
  const ord = NODES.map((n, k) => [Math.hypot(n[0] - x, n[1] - z), k]).sort((a, b) => a[0] - b[0]);
  let best = ord[0][1];
  for (const [, k] of ord.slice(0, 14)) if (los(x, z, NODES[k][0], NODES[k][1], true, 0, true)) { best = k; break; }
  return (NODE_AT[id] = best);
}
// następny punkt drogi z (fx,fz) do (tx,tz)
export function navTarget(fx, fz, tx, tz, out, c = null) {
  if (los(fx, fz, tx, tz, c, 0.25, true)) return out.set(tx, 0, tz);
  const ia = cellOf(fx, fz), ib = cellOf(tx, tz);
  const a = ia >= 0 && GH[ia] ? nodeAt(ia) : -1, b = ib >= 0 && GH[ib] ? nodeAt(ib) : -1;
  if (a < 0 || b < 0) return out.set(tx, 0, tz);
  // idziemy do najdalszego węzła drogi, który już widać
  let cur = a;
  for (let n = 0; n < 4 && cur !== b; n++) { const nx = NEXT[cur * NN + b]; if (nx < 0 || !los(fx, fz, NODES[nx][0], NODES[nx][1], c, 0.25, true)) break; cur = nx; }
  if (Math.hypot(NODES[cur][0] - fx, NODES[cur][1] - fz) < 0.8) { if (cur === b) return out.set(tx, 0, tz); cur = NEXT[cur * NN + b]; if (cur < 0) return out.set(tx, 0, tz); }
  return out.set(NODES[cur][0], 0, NODES[cur][1]);
}
export function randomDeckPoint(room) {
  if (room && ROOMS[room]) { const [x, z] = ROOMS[room]; for (let k = 0; k < 20; k++) { const p = [x + (Math.random() - 0.5) * 12, z + (Math.random() - 0.5) * 12]; if (walkable(p[0], p[1], 0.5)) return p; } return [x, z]; }
  for (let k = 0; k < 40; k++) { const x = -40 + Math.random() * 80, z = 40 + Math.random() * 115; if (walkable(x, z, 0.5)) return [x, z]; }
  return [0, 60];
}


// ---------- tekstury ----------
const texCache = {};
function canvasTex(key, draw, rep = true) {
  if (texCache[key]) return texCache[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4;
  return (texCache[key] = t);
}
const PAL = [
  { floor: '#7a8088', line: '#9aa2ac', wall: '#b9bec6', seam: '#8d939c', ceil: '#4a4f57', light: 0xe4eeff, acc: '#b03a2a', hull: 0xb8bcc4, hull2: 0x9aa0aa, accent: 0xa83a2a, con: 0x2c3038 },
  { floor: '#34373d', line: '#4a4e56', wall: '#4e525a', seam: '#383b42', ceil: '#24262b', light: 0xffd6b0, acc: '#3a8a3a', hull: 0x50545c, hull2: 0x3e4249, accent: 0x3a7a3a, con: 0x1c1e22 },
];
function floorTex(side) {
  const P = PAL[side];
  return canvasTex('floor' + side, (c) => {
    c.fillStyle = P.floor; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; c.fillRect(Math.random() * 256, Math.random() * 256, 6, 6); }
    c.strokeStyle = P.line; c.lineWidth = 4; c.strokeRect(2, 2, 252, 252);
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(128, 0); c.lineTo(128, 256); c.moveTo(0, 128); c.lineTo(256, 128); c.stroke();
    c.fillStyle = P.line; for (const [x, y] of [[20, 20], [236, 20], [20, 236], [236, 236]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
  });
}
function wallTex(side) {
  const P = PAL[side];
  return canvasTex('wall' + side, (c) => {
    c.fillStyle = P.wall; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = P.seam; c.lineWidth = 5; c.strokeRect(2, 2, 252, 252);
    c.lineWidth = 2; c.strokeRect(24, 24, 208, 90); c.strokeRect(24, 140, 98, 92); c.strokeRect(134, 140, 98, 92);
    c.fillStyle = P.acc; c.fillRect(0, 120, 256, 8);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(30, 30, 196, 20);
  });
}
function ceilTex(side) {
  const P = PAL[side];
  return canvasTex('ceil' + side, (c) => {
    c.fillStyle = P.ceil; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 6; c.strokeRect(3, 3, 250, 250);
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 2; for (let k = 32; k < 256; k += 64) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.stroke(); }
  });
}
function signTex(side) {
  return canvasTex('sign' + side, (c) => {
    c.fillStyle = '#0a1018'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = side ? '#ff9a50' : '#8ad8ff'; c.font = 'bold 30px system-ui'; c.textAlign = 'center';
    c.fillText('CENTRUM', 128, 60); c.fillText('DOWODZENIA', 128, 96);
    c.strokeStyle = c.fillStyle; c.lineWidth = 3; c.beginPath(); c.moveTo(128, 120); c.lineTo(128, 220); c.moveTo(98, 190); c.lineTo(128, 220); c.lineTo(158, 190); c.stroke();
  }, false);
}
function screenTex(side) {
  return canvasTex('screen' + side, (c) => {
    c.fillStyle = '#04080c'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = side ? '#ff8a40' : '#5ad0ff'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(128, 128, 100, 36, 0, 0, 7); c.stroke();
    c.strokeRect(70, 110, 120, 36); c.beginPath(); c.arc(128, 128, 8, 0, 7); c.stroke();
    c.font = '18px monospace'; c.fillStyle = c.strokeStyle; c.fillText('REAKTOR: OK', 20, 30); c.fillText('OSŁONY: 87%', 20, 236);
  }, false);
}

const decorGeo = [null, null];

// ---------- budowa siatki trójkątów z siatki pokładu ----------
const slab = (x0, x1, y0, y1, z0, z1, col) => box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, col);
const solid = (x0, x1, y0, y1, z0, z1) => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
class Acc {
  constructor() { this.p = []; this.uv = []; this.c = []; }
  quad(v, uv, col) {      // v: 4 wierzchołki [x,y,z] przeciwnie do wskazówek patrząc od frontu
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...v[i]); this.uv.push(...uv[i]); this.c.push(col.r, col.g, col.b); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
// ściana od (ax,az) do (bx,bz), front w kierunku (nx,nz); UV w metrach / 4
function wallQ(A, ax, az, bx, bz, y0, y1, nx, nz, col) {
  if (-(bz - az) * nx + (bx - ax) * nz < 0) { [ax, az, bx, bz] = [bx, bz, ax, az]; }
  const ua = (ax + az) / 4, ub = ua + Math.hypot(bx - ax, bz - az) / 4 * Math.sign((bx + bz) - (ax + az) || 1);
  A.quad([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [[ua, y0 / 4], [ub, y0 / 4], [ub, y1 / 4], [ua, y1 / 4]], col);
}
// prostokąty pokrywające komórki o tym samym kluczu (zachłannie)
function greedy(keyOf, emit) {
  const used = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const id = i + NX * j, k = keyOf(id); if (k == null || used[id]) continue;
    let i1 = i + 1; while (i1 < NX && !used[i1 + NX * j] && keyOf(i1 + NX * j) === k) i1++;
    let j1 = j + 1;
    for (; j1 < NZ; j1++) { let ok = true; for (let q = i; q < i1 && ok; q++) ok = !used[q + NX * j1] && keyOf(q + NX * j1) === k; if (!ok) break; }
    for (let jj = j; jj < j1; jj++) for (let q = i; q < i1; q++) used[q + NX * jj] = 1;
    emit(GX0 + i, GX0 + i1, GZ0 + j, GZ0 + j1, id);
  }
}
// odcinki ścian: [oś, płaszczyzna, znak normalnej, y0, y1, kubełek (−1 zwykła, k — zaślepka łodzi k), barwa] → lista początków
function wallSegments() {
  const M = new Map();
  const add = (ax, pl, sg, y0, y1, bk, t, at) => { const key = `${ax}|${pl}|${sg}|${y0}|${y1}|${bk}|${t}`; let L = M.get(key); if (!L) M.set(key, (L = [])); L.push(at); };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const id = i + NX * j, hA = GH[id]; if (!hA || GZ[id]) continue;
    const t = GT[id];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + dx, jj = j + dz, nb = ii < 0 || jj < 0 || ii >= NX || jj >= NZ ? -1 : ii + NX * jj;
      const hB = nb < 0 ? 0 : GH[nb], zB = nb < 0 ? 0 : GZ[nb];
      const ax = dx ? 'x' : 'z', pl = dx ? GX0 + i + (dx > 0 ? 1 : 0) : GZ0 + j + (dz > 0 ? 1 : 0), sg = -(dx || dz), at = dx ? GZ0 + j : GX0 + i;
      if (dz < 0 && pl === HG.z0) continue;                 // otwarty wlot hangaru
      if (zB) { add(ax, pl, sg, 0, Math.min(POD.h, hA), zB - 1, t, at); if (hA > POD.h) add(ax, pl, sg, POD.h, hA, -1, t, at); }
      else if (hB < hA) add(ax, pl, sg, hB, hA, -1, t, at);
    }
  }
  return M;
}

export function buildInterior(side) {
  const P = PAL[side], g = new THREE.Group();
  const H = C(P.hull), H2 = C(P.hull2), ACC = C(P.accent);
  const R = rng(77 + side);
  // ---------- kadłub modułu (z zewnątrz) ----------
  const sh = [
    // hangar
    slab(-48, 48, -3, 0, -35, 36, H), slab(-48, 48, 22, 25, -35, 36, H),
    slab(-48, -45, 0, 22, -35, 36, H), slab(45, 48, 0, 22, -35, 36, H),
    slab(-45, -2, 0, 22, 35, 36, H2), slab(2, 45, 0, 22, 35, 36, H2), slab(-2, 2, 4, 22, 35, 36, H2),
    // obramowanie wlotu
    slab(-49, 49, -4, -1, -37, -35, ACC), slab(-49, 49, 23, 26, -37, -35, ACC), slab(-49, -46, -1, 23, -37, -35, ACC), slab(46, 49, -1, 23, -37, -35, ACC),
    // pokład: spód, wierzch, tył, pylon do kadłuba
    slab(-46, 46, -2, 0, 35, 160, H), slab(-46, 46, 7, 9, 36, 160, H), slab(-44, 44, 0, 7, 158, 160, H2),
    slab(-10, 10, 9, 30, 70, 130, H2), slab(-18, 18, 9, 12, 60, 140, H2),
    ...greebles(R, 26, -44, 44, -3, -30, 34, H2, -1, 0.5),
    ...greebles(R, 40, -44, 44, -2, 40, 156, H2, -1, 0.5),
    ...greebles(R, 24, -42, 42, 9, 40, 156, H2, 1, 0.4),
  ];
  // burty pokładu z otworami na łodzie (zakryte włazami, dopóki nic się nie wbije)
  for (const s of [1, -1]) {
    const x0 = s > 0 ? 44 : -46, x1 = x0 + 2;
    let z = 36;
    for (const zc of CROSS) { sh.push(slab(x0, x1, -2, 9, z, zc - 2, H2), slab(x0, x1, POD.h, 9, zc - 2, zc + 2, H2)); z = zc + 2; }
    sh.push(slab(x0, x1, -2, 9, z, 160, H2));
    // pasy ostrzegawcze wokół włazów
    for (const zc of CROSS) sh.push(slab(x0 + s * 0.3, x1 + s * 0.3, -1, POD.h + 1, zc - 3, zc - 2, ACC), slab(x0 + s * 0.3, x1 + s * 0.3, -1, POD.h + 1, zc + 2, zc + 3, ACC), slab(x0 + s * 0.3, x1 + s * 0.3, POD.h, POD.h + 1, zc - 2, zc + 2, ACC));
  }
  const shell = new THREE.Mesh(mergeGeometries(sh), HULL_MAT); g.add(shell);
  // kolizje (świat kosmiczny)
  const boxes = [
    solid(-48, 48, -3, 0, -35, 36), solid(-48, 48, 22, 25, -35, 36), solid(-48, -45, 0, 22, -35, 36), solid(45, 48, 0, 22, -35, 36),
    solid(-45, 45, 0, 22, 35, 37), solid(-46, 46, -2, 9, 35, 160), solid(-18, 18, 9, 30, 60, 140),
  ];
  // ---------- wnętrze (bez cieniowania — oświetlenie „wypalone” w kolorach) ----------
  const tex = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, vertexColors: true, ...extra });
  const shade = (t, k = 1) => { const c = new THREE.Color().setScalar(t * k); return c; };
  // podłoga i sufity
  const FA = new Acc(), CA = new Acc();
  greedy((id) => (GH[id] && !GZ[id] ? GT[id] : null), (x0, x1, z0, z1, id) => {
    const c = shade(GT[id]);
    FA.quad([[x0, 0.01, z1], [x1, 0.01, z1], [x1, 0.01, z0], [x0, 0.01, z0]], [[x0 / 4, -z1 / 4], [x1 / 4, -z1 / 4], [x1 / 4, -z0 / 4], [x0 / 4, -z0 / 4]], c);
  });
  greedy((id) => (GH[id] && !GZ[id] ? GH[id] * 10 + GT[id] : null), (x0, x1, z0, z1, id) => {
    const y = GH[id] - 0.02, c = shade(GT[id]);
    CA.quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [[x0 / 4, z0 / 4], [x1 / 4, z0 / 4], [x1 / 4, z1 / 4], [x0 / 4, z1 / 4]], c);
  });
  const wmul = side ? 0.72 : 0.85;
  const floor = new THREE.Mesh(FA.geo(), tex(floorTex(side))), ceil = new THREE.Mesh(CA.geo(), tex(ceilTex(side)));
  // ściany (z podziałem: zwykłe + zaślepki w miejscach wbicia łodzi)
  const WA = new Acc(), PA = BREACH.map(() => new Acc());
  for (const [key, L] of wallSegments()) {
    const [ax, pl0, sg0, y0s, y1s, bks, ts] = key.split('|'), pl = +pl0, sg = +sg0, y0 = +y0s, y1 = +y1s, bk = +bks;
    L.sort((a, b) => a - b);
    const c = bk < 0 ? shade(+ts, wmul) : shade(1, 0.9), A = bk < 0 ? WA : PA[bk], off = pl + sg * 0.02;
    for (let n = 0; n < L.length;) {
      let m = n + 1; while (m < L.length && L[m] === L[m - 1] + 1) m++;
      const a = L[n], b = L[m - 1] + 1;
      if (ax === 'x') wallQ(A, off, a, off, b, y0, y1, sg, 0, c); else wallQ(A, a, off, b, off, y0, y1, 0, sg, c);
      n = m;
    }
  }
  const walls = new THREE.Mesh(WA.geo(), tex(wallTex(side)));
  g.add(floor, ceil, walls);
  // zaślepki + włazy na zewnątrz — znikają, gdy w to miejsce wbije się łódź
  const plateMat = tex(wallTex(side), { color: side ? 0x9a6a50 : 0xd09a80 });
  const breaches = BREACH.map((b, k) => {
    const plate = new THREE.Mesh(PA[k].geo(), plateMat);
    const x0 = b.s > 0 ? 44 : -46;
    const hatch = new THREE.Mesh(mergeGeometries([slab(x0, x0 + 2, 0, POD.h, b.z - 2, b.z + 2, H2), slab(x0 + b.s * 0.2, x0 + 2 + b.s * 0.2, 0.4, POD.h - 0.4, b.z - 1.6, b.z + 1.6, ACC)]), HULL_MAT);
    g.add(plate, hatch);
    return { plate, hatch };
  });
  // światła (pasy) — materiał wspólny, w czasie alarmu robi się czerwony
  const lightMat = new THREE.MeshBasicMaterial({ color: P.light, toneMapped: false });
  const W1 = [1, 1, 1], lg = [];
  for (const x of [-32, -16, 0, 16, 32]) lg.push(box(1.4, 0.3, 64, x, 21.8, 0, W1));
  for (const x of [-44.7, 44.7]) lg.push(box(0.3, 0.6, 66, x, 9, 0, W1));
  lg.push(box(0.6, 0.12, 103, 0, 3.92, 88, W1));                                                           // kręgosłup
  for (const z of CROSS) lg.push(box(84, 0.12, 0.5, 0, 3.92, z, W1));
  for (const x of [-30, 30]) lg.push(box(0.5, 0.12, 62, x, 3.92, 85, W1));
  for (const [x, z, h] of [[-16, 70, 5], [16, 70, 5], [-16, 100, 4.5], [16, 100, 6]]) for (const d of [-4, 4]) lg.push(box(12, 0.12, 0.5, x, h - 0.08, z + d, W1));
  for (const z of [143, 149, 155]) lg.push(box(18, 0.15, 0.6, 0, 6.9, z, W1));
  lg.push(box(4.2, 0.3, 0.3, 0, 4.2, 34.9, W1), box(4.2, 0.3, 0.3, 0, 4.2, 140.1, W1));
  // lampki ostrzegawcze przy zaślepkach
  for (const b of BREACH) lg.push(box(0.15, 0.15, 4, b.x - b.s * 0.05, POD.h + 0.25, b.z, W1));
  const lights = new THREE.Mesh(mergeGeometries(lg), lightMat); g.add(lights);
  // oznaczenia lądowisk
  const padMat = new THREE.MeshBasicMaterial({ color: side ? 0x5a8a4a : 0xd8b040, toneMapped: false });
  const pads = new THREE.Mesh(mergeGeometries(SPOTS.map(([x, z]) => new THREE.RingGeometry(5.6, 6.1, 32).rotateX(-Math.PI / 2).translate(x, 0.03, z))), padMat); g.add(pads);
  // wyposażenie (kolory wierzchołków, bez światła)
  const props = [], CON = C(P.con), DK = C(0x111318);
  for (let k = 0; k < 14; k++) { const s = 1.2 + R() * 1.4, x = (R() < 0.5 ? -1 : 1) * (38 + R() * 5), z = -30 + R() * 62; props.push(box(s, s, s, x, s / 2, z, C(side ? 0x4a4a3a : 0x8a7a5a).map((c) => c * (0.7 + R() * 0.4)))); }
  for (let k = 0; k < 6; k++) props.push(box(6, 3, 2, -30 + k * 12, 1.5, 33, CON));                // stanowiska przy tylnej ścianie hangaru
  // koszary: prycze trzypiętrowe
  const BED = C(side ? 0x5a3a2a : 0x3a5a7a), FR = C(side ? 0x2a2a2e : 0x6a7078);
  const bunk = (x0, x1, z0, z1) => { for (const y of [0.45, 1.35, 2.25]) props.push(slab(x0, x1, y, y + 0.12, z0, z1, FR), slab(x0 + 0.1, x1 - 0.1, y + 0.12, y + 0.3, z0 + 0.1, z1 - 0.1, BED)); props.push(slab(x0, x1, 0, 2.6, z0, z0 + 0.12, FR), slab(x0, x1, 0, 2.6, z1 - 0.12, z1, FR)); };
  for (let z = 63; z < 77; z += 2) bunk(-24, -21.8, z, z + 1.9);
  for (const z of [63, 65, 72, 74]) bunk(-10.2, -8, z, z + 1.9);
  // magazyn: skrzynie
  const CR = C(side ? 0x4a4a3a : 0x8a7a5a);
  for (const [x0, x1, z0, z1] of [[10, 12.5, 64, 66.5], [20, 22.5, 73, 75.5], [12, 14, 73.5, 75.5]]) for (let y = 0, h = 1.2; y < 3; y += h) props.push(slab(x0 + R() * 0.2, x1 - R() * 0.2, y, y + h - 0.05, z0 + R() * 0.2, z1 - R() * 0.2, CR.map((c) => c * (0.7 + R() * 0.4))));
  for (let k = 0; k < 10; k++) { const s = 0.7 + R() * 0.6, x = (R() < 0.5 ? 9 + R() : 23 - R()), z = 63 + R() * 14; if (!(z > 68 && z < 72 && x < 12)) props.push(box(s, s, s, x, s / 2, z, CR.map((c) => c * (0.6 + R() * 0.4)))); }
  // mesa: stoły i ławy
  for (const [x0, x1, z0, z1] of [[-22, -18.5, 94, 97.5], [-13.5, -10, 94, 97.5], [-22, -18.5, 102.5, 106], [-13.5, -10, 102.5, 106]]) {
    props.push(slab(x0 + 0.6, x1 - 0.6, 0.7, 0.8, z0 + 0.6, z1 - 0.6, C(0x8a8e96)), slab((x0 + x1) / 2 - 0.2, (x0 + x1) / 2 + 0.2, 0, 0.7, (z0 + z1) / 2 - 0.2, (z0 + z1) / 2 + 0.2, DK));
    props.push(slab(x0, x0 + 0.4, 0, 0.45, z0 + 0.6, z1 - 0.6, FR), slab(x1 - 0.4, x1, 0, 0.45, z0 + 0.6, z1 - 0.6, FR));
  }
  props.push(slab(-24, -21, 0, 1.1, 92.5, 107.5, CON), slab(-24, -23.5, 1.1, 2.4, 92.5, 107.5, DK));        // lada wydawcza
  // maszynownia: generatory
  for (const [x0, x1, z0, z1] of [[10, 13.5, 94, 97.5], [18.5, 22, 94, 97.5], [10, 13.5, 102.5, 106], [18.5, 22, 102.5, 106]]) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    props.push(tint(new THREE.CylinderGeometry(1.5, 1.7, 4.6, 14).translate(cx, 2.3, cz), C(side ? 0x3a3c42 : 0x7a808a)));
    props.push(slab(x0, x1, 0, 0.3, z0, z1, DK), slab(cx - 0.2, cx + 0.2, 4.6, 6, cz - 0.2, cz + 0.2, DK));
  }
  // centrum dowodzenia: pulpity wokół ścian, stół, piedestał z przyciskiem
  for (const x of [-10.6, 10.6]) for (const z of [144, 149, 154]) props.push(box(1.6, 1.0, 3.6, x, 0.5, z, CON), box(0.3, 0.9, 3.4, x + (x < 0 ? -0.6 : 0.6), 1.45, z, DK));
  props.push(box(7, 0.9, 3, 0, 0.45, 148, CON), box(7.2, 0.1, 3.2, 0, 0.95, 148, C(0x0a0c10)));
  props.push(tint(new THREE.CylinderGeometry(0.35, 0.5, 1.05, 12).translate(BUTTON.x, 0.52, BUTTON.z), C(0x30333a)));
  // rury pod sufitem korytarzy
  for (const z of CROSS) for (const d of [-1.5, 1.5]) props.push(tint(new THREE.CylinderGeometry(0.12, 0.12, 80, 6).rotateZ(Math.PI / 2).translate(0, 3.6, z + d), C(side ? 0x5a4a3a : 0x8a7a6a)));
  for (const d of [-1.6, 1.6]) props.push(tint(new THREE.CylinderGeometry(0.1, 0.1, 100, 6).rotateX(Math.PI / 2).translate(d, 3.65, 88), C(side ? 0x4a3a3a : 0x7a6a6a)));
  const propMesh = new THREE.Mesh(mergeGeometries(props.map((q) => (q.index ? q.toNonIndexed() : q)).map((q) => { for (const a of Object.keys(q.attributes)) if (!['position', 'color', 'normal'].includes(a)) q.deleteAttribute(a); if (!q.attributes.normal) q.computeVertexNormals(); return q; })), new THREE.MeshBasicMaterial({ vertexColors: true }));
  g.add(propMesh);
  // świecące rdzenie generatorów
  const glowMat = new THREE.MeshBasicMaterial({ color: side ? 0xff8a40 : 0x6ad8ff, toneMapped: false });
  const glow = new THREE.Mesh(mergeGeometries([[11.75, 95.75], [20.25, 95.75], [11.75, 104.25], [20.25, 104.25]].flatMap(([x, z]) => [1.2, 3.2].map((y) => new THREE.CylinderGeometry(1.75, 1.75, 0.25, 14).translate(x, y, z)))), glowMat);
  g.add(glow);
  // ekrany i napisy
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.2), new THREE.MeshBasicMaterial({ map: screenTex(side), toneMapped: false }));
  scr.position.set(0, 3.8, 157.9); scr.rotation.y = Math.PI; g.add(scr);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: signTex(side), toneMapped: false }));
  sign.position.set(0, 7.5, 34.9); sign.rotation.y = Math.PI; g.add(sign);
  // strzałki do centrum dowodzenia na podłodze kręgosłupa
  const arrowMat = new THREE.MeshBasicMaterial({ color: side ? 0xff9a50 : 0x8ad8ff, toneMapped: false, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const arr = [];
  for (let z = 40; z < 138; z += 6) { if (CROSS.some((c) => Math.abs(c - z) < 3)) continue; const s = new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0, 0.7), new THREE.Vector2(0.6, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0, 0.35), new THREE.Vector2(-0.3, 0)]); arr.push(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.025, z)); }
  g.add(new THREE.Mesh(mergeGeometries(arr), arrowMat));
  // hologram krążownika nad stołem
  const holo = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 1), new THREE.MeshBasicMaterial({ color: side ? 0xff9a50 : 0x6ad8ff, wireframe: true, transparent: true, opacity: 0.6, toneMapped: false }));
  holo.position.set(0, 1.9, 148); g.add(holo);
  // czerwony przycisk autodestrukcji
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 16), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }));
  button.position.copy(BUTTON); g.add(button);
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), new THREE.MeshBasicMaterial({ color: 0xffe040, toneMapped: false }));
  cover.position.set(BUTTON.x, BUTTON.y - 0.05, BUTTON.z); g.add(cover);
  // pole siłowe
  const ff = new THREE.Mesh(new THREE.PlaneGeometry(90, 22), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, col: { value: new THREE.Color(side ? 0x60ff90 : 0x60b0ff) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform vec3 col; varying vec2 vUv;
      void main(){ vec2 p = vUv * vec2(90.0, 22.0);
        float scan = pow(0.5 + 0.5 * sin(p.y * 2.2 - t * 3.0), 12.0) * 0.5;
        float hex = abs(sin(p.x * 1.3 + sin(p.y * 1.1 + t) * 0.6) * sin(p.y * 1.5 - t * 0.7));
        float edge = smoothstep(0.08, 0.0, min(min(vUv.x, 1.0 - vUv.x) * 4.0, min(vUv.y, 1.0 - vUv.y)));
        float a = 0.05 + 0.06 * smoothstep(0.85, 1.0, hex) + scan * 0.25 + edge * 0.5;
        gl_FragColor = vec4(col * a, 1.0); }`,
  }));
  ff.position.set(0, 11, -35); g.add(ff);
  // dwa zaparkowane myśliwce dla ozdoby
  if (!decorGeo[side]) decorGeo[side] = side ? fighterBGeo() : fighterAGeo();
  for (const x of [-37, 37]) { const m = new THREE.Mesh(decorGeo[side], HULL_MAT); m.position.set(x, PARK_Y, 28); g.add(m); }
  return { group: g, shell, boxes, ff, lightMat, baseLight: new THREE.Color(P.light), button, holo, breaches };
}
