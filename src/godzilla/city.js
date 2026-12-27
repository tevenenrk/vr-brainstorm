import { grunt, woda, plynie, plamy } from '../szczegol.js';
import { wybierz } from './kwartaly.js';
import { atlasFasad, szyby, dachGeo, dachMat, balkonGeo } from './fasady.js';
import * as THREE from 'three';
import { wyrzuc } from '../usprawnienia.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Miasto z budynków złożonych z segmentów (jedno piętro × 4 m × 4 m).
// Każdy segment ma strop, słupy i (na zewnątrz) płyty fasady. Uszkodzenia:
//  - uderzenie przekazuje energię w głąb konstrukcji (więcej w kierunku ciosu), segmenty pękają albo się kruszą,
//  - fasady (szyby, okładzina) pękają przy słabszych ciosach,
//  - po każdej zmianie liczona jest ścieżka podparcia do gruntu (wspornik ma ograniczony zasięg) — co traci podparcie, odpada jako bryła,
//  - liczone jest obciążenie słupów; przeciążone i nadwyrężone segmenty po chwili się łamią (postępujące zawalenie).
export const CW = 4, CH = 3.6, SLAB = 0.45;
const NB = 6, BLOCK = 64, STREET = 20;
export const HALF = (NB * BLOCK + (NB + 1) * STREET) / 2;
export const WATER_Z = HALF + 46;
export const GR = { x0: -HALF, x1: HALF, z0: -HALF, z1: HALF };      // granice miasta (zależą od miejscowości)
const RG = 4;                         // pole siatki gruzu
let RNX = 0, RNZ = 0, RX0 = 0, RZ0 = 0;
const SEK = 150;                      // bok kwartału rysowania (patrz kwartaly.js)
const HB = 64;                       // komórka siatki budynków

// row/row0/top: kafle fasady, parteru i dachu w atlasie; balk: balkony od strony morza i ulicy; szyby: pękają od ryku
export const TYPES = {
  brick: { name: 'kamienica', hp: 45, span: 1, panelHp: 16, row: 0, row0: 9, color: [0.78, 0.66, 0.58], debris: [0x8a4a36, 0xa08a74, 0x6e4c3c, 0xb09a84], density: 1.0 },
  concrete: { name: 'biurowiec', hp: 95, span: 2, panelHp: 26, row: 1, row0: 8, color: [0.72, 0.71, 0.68], debris: [0x9a9a92, 0x84847c, 0xb0aea4, 0x6a6a64], density: 1.2 },
  glass: { name: 'wieżowiec', hp: 140, span: 3, panelHp: 5, row: 2, szyby: true, color: [0.62, 0.64, 0.68], debris: [0x8e9298, 0x6a7686, 0x9aa8b8, 0x5a6066], density: 1.1 },
  // Kołobrzeg
  kurort: { name: 'sanatorium', hp: 85, span: 2, panelHp: 22, row: 4, row0: 15, top: 12, balk: 1, color: [0.8, 0.79, 0.76], debris: [0xc8c6be, 0xa8a69e, 0xb8c4cc, 0x8a8880], density: 1.15 },
  tarasy: { name: 'apartamenty', hp: 80, span: 2, panelHp: 18, row: 5, row0: 8, top: 12, balk: 1, color: [0.82, 0.8, 0.76], debris: [0xd8d4ca, 0xb0aca2, 0x8a7a66, 0x9a9a94], density: 1.1 },
  kamien: { name: 'dom portowy', hp: 45, span: 1, panelHp: 15, row: 6, row0: 9, color: [0.8, 0.7, 0.6], debris: [0xa8503a, 0xc8b49a, 0x8a4a36, 0xd8ccb8], density: 1.0 },
  blok: { name: 'wieżowiec mieszkalny', hp: 110, span: 2, panelHp: 26, row: 1, row0: 8, top: 12, balk: 1, color: [0.74, 0.73, 0.7], debris: [0x9a9a92, 0x84847c, 0xb0aea4, 0x6a6a64], density: 1.2 },
  beton: { name: 'budynek', hp: 70, span: 2, panelHp: 20, row: 6, row0: 8, top: 12, color: [0.76, 0.74, 0.7], debris: [0xb8b2a4, 0x9a968c, 0x84807a], density: 1.1 },
  sklep: { name: 'pawilon', hp: 38, span: 2, panelHp: 7, row: 2, row0: 8, top: 12, szyby: true, color: [0.7, 0.7, 0.7], debris: [0xb0b4b8, 0x8a8e92, 0xc0b8a8], density: 0.8 },
  magazyn: { name: 'magazyn portowy', hp: 42, span: 3, panelHp: 10, row: 10, row0: 11, top: 10, color: [0.6, 0.62, 0.62], debris: [0x7a8a92, 0x9aa4a8, 0x8a5a44], density: 0.7 },
  gotyk: { name: 'gotycka cegła', hp: 85, span: 1, panelHp: 26, row: 0, color: [0.72, 0.42, 0.32], debris: [0x9a4a34, 0x84402c, 0xb0644a, 0x6e3626], density: 1.2 },
  galeria: { name: 'galeria handlowa', hp: 80, span: 2, panelHp: 10, row: 2, top: 12, szyby: true, color: [0.76, 0.74, 0.7], debris: [0xd8d0c0, 0x9ab0bc, 0xb0a898], density: 1.0 },
  most: { name: 'most', hp: 90, span: 1, panelHp: 40, row: -1, top: 13, color: [1.05, 1.03, 0.98], debris: [0xa8a498, 0x8a867a, 0xc0bcb0], density: 1.2 },
  parking: { name: 'parking', hp: 95, span: 2, panelHp: 24, row: 14, top: 13, color: [0.72, 0.71, 0.69], debris: [0x9a9a92, 0x84847c, 0xb0aea4], density: 1.2 },
  molo: { name: 'molo', hp: 70, span: 1, panelHp: 40, row: -1, top: 13, color: [1.15, 1.12, 1.05], debris: [0xa8a498, 0x8a867a, 0xc0bcb0], density: 1.1 },
  latarnia: { name: 'latarnia morska', hp: 75, span: 1, panelHp: 30, row: 7, top: 13, color: [0.72, 0.42, 0.32], debris: [0x9a4a34, 0x84402c, 0xb0644a, 0x6e3626], density: 1.1 },
};
const TYPE_LIST = Object.keys(TYPES);
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
const BIEL = [1, 1, 1], BARIERKA = new THREE.Matrix4().makeTranslation(0, CH - 0.15, -0.13).scale(new THREE.Vector3(1, 1, 0.1)), ODWROT = new THREE.Matrix4().makeRotationX(Math.PI), zakres = (z, i) => { if (i < z[0]) z[0] = i; if (i > z[1]) z[1] = i; };
const W_DOL = new THREE.Vector3(0, -1, 0), DALEKO = new THREE.Vector3(0, 1e6, 0);
const NB6 = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class City {
  // miasto: null = zmyślona metropolia z kwartałów, albo opis miejscowości (patrz kolobrzeg.js)
  constructor(scene, seed = 7, miasto = null) {
    this.scene = scene; this.seed = seed; this.miasto = miasto;
    this.onBreak = null; this.onPanel = null; this.onCreak = null; this.onFail = null;
    this.zaloz();
  }
  zaloz() {
    const m = this.miasto;
    Object.assign(GR, m ? m.granice : { x0: -HALF, x1: HALF, z0: -HALF, z1: HALF });
    RNX = Math.ceil((GR.x1 - GR.x0 + 100) / RG); RNZ = Math.ceil((GR.z1 - GR.z0 + 100) / RG); RX0 = (GR.x0 + GR.x1 - RNX * RG) / 2; RZ0 = (GR.z0 + GR.z1 - RNZ * RG) / 2;
    this.siec = m ? m.siec : null; this.wlasne = null;
    // atlas ścian i materiały osobne dla każdego miasta; w miejscowości z mapy materiały dostają cienie budynków
    if (this.atlas) this.atlas.dispose(); this.atlas = atlasFasad(!!m); this.kol = m ? 0.1 : 0.25; this._dm = this._bam = this._pm0 = this._fm0 = this._dem = this._dal = null;
    this.group = new THREE.Group(); this.scene.add(this.group);
    if (m) this.wlasne = m.teren(this); else this.buildGround();
    this.zC = this.wlasne && this.wlasne.cien ? (x) => this.wlasne.cien.naMat(x) : (x) => x;
    this.build();
  }
  // przejazd do innej miejscowości: stara znika razem z pamięcią karty graficznej
  zmienMiasto(miasto) {
    this.miasto = miasto; this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) for (const k of [].concat(o.material)) { if (k.map && k.map !== this.atlas) k.map.dispose(); for (const t of k.userData.tekstury || []) t.dispose(); k.dispose(); } });
    if (this.wlasne && this.wlasne.cien) this.wlasne.cien.tex.dispose();
    this.zaloz();
  }

  // ---------- generowanie ----------
  generate(R) {
    const out = [], cars = [], blocks = [];
    for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
      const bx = -HALF + STREET + i * (BLOCK + STREET), bz = -HALF + STREET + j * (BLOCK + STREET);
      blocks.push([bx, bz, i, j]);
      if (i === 2 && j === 3) continue;                          // park
      const d = Math.hypot(bx + BLOCK / 2, bz + BLOCK / 2);
      const M = 14, base = 4;                                    // 14 segmentów w kwartale (chodnik 4 m)
      const sx = R() < 0.5 ? 7 : 6 + ((R() * 3) | 0), sz = R() < 0.5 ? 7 : 6 + ((R() * 3) | 0);
      const lots = [[0, 0, sx, sz], [sx, 0, M - sx, sz], [0, sz, sx, M - sz], [sx, sz, M - sx, M - sz]];
      // śródmieście: czasem jeden wielki wieżowiec na pół kwartału
      if (d < 90 && R() < 0.5) { lots.length = 0; lots.push([0, 0, M, 7], [0, 7, 7, 7], [7, 7, 7, 7]); }
      for (const [lx, lz, lw, ld] of lots) {
        if (d > 200 && R() < 0.22) continue;                     // podwórko / parking
        let type, ny;
        const r = R();
        if (d < 95) { if (r < 0.55) { type = 'glass'; ny = 14 + ((R() * 13) | 0); } else { type = 'concrete'; ny = 8 + ((R() * 7) | 0); } }
        else if (d < 175) { if (r < 0.6) { type = 'concrete'; ny = 5 + ((R() * 7) | 0); } else { type = 'brick'; ny = 3 + ((R() * 4) | 0); } }
        else { if (r < 0.72) { type = 'brick'; ny = 2 + ((R() * 4) | 0); } else { type = 'concrete'; ny = 4 + ((R() * 4) | 0); } }
        const [lo, hi] = type === 'glass' ? [5, 6] : type === 'concrete' ? [4, 5] : [3, 4];
        const pick = () => lo + ((R() * (hi - lo + 1)) | 0);
        const nx = Math.max(3, Math.min(pick(), lw - 1)), nz = Math.max(3, Math.min(pick(), ld - 1));
        const ox = lx + Math.floor((lw - nx) / 2), oz = lz + Math.floor((ld - nz) / 2);
        out.push({ type, x0: bx + base / 2 + ox * CW, z0: bz + base / 2 + oz * CW, nx, ny, nz });
      }
    }
    // budżet segmentów (wydajność gogli)
    // budżet: proporcjonalnie niższe budynki, gdy segmentów za dużo
    const total = out.reduce((s, b) => s + b.nx * b.ny * b.nz, 0), f = Math.min(1, 12500 / total);
    if (f < 1) for (const b of out) b.ny = Math.max(2, Math.round(b.ny * f));
    this.genTotal = total;
    // samochody na krawężnikach
    const streets = [];
    for (let k = 0; k <= NB; k++) { const c = -HALF + k * (BLOCK + STREET) + STREET / 2; streets.push(c); }
    for (const c of streets) for (let t = -HALF + 6; t < HALF - 6; t += 9 + R() * 7) {
      if (streets.some((s) => Math.abs(s - t) < 13)) continue;
      for (const side of [-1, 1]) if (R() < 0.42) {
        cars.push({ x: c + side * 6.2, z: t, yaw: Math.PI / 2 * (R() < 0.5 ? 0 : 2) });
        cars.push({ x: t, z: c + side * 6.2, yaw: Math.PI / 2 });
      }
    }
    return { buildings: out, cars, blocks };
  }

  build() {
    const R = mulberry32(this.seed);
    const g = this.miasto ? this.miasto.generate(R) : this.generate(R);
    this.carSpots = g.cars; this.blocks = g.blocks;
    if (this.miasto) { for (const b of g.buildings) { const a = b.kat || 0, x = b.x0 + b.nx * CW / 2, z = b.z0 + b.nz * CW / 2; b.kw = Math.floor((x * Math.cos(a) - z * Math.sin(a)) / SEK) * 1000 + Math.floor((x * Math.sin(a) + z * Math.cos(a)) / SEK); } g.buildings.sort((a, b) => a.kw - b.kw); }
    const B = this.buildings = g.buildings.map((b, id) => ({ ...b, id, kat: b.kat || 0, T: TYPES[b.type], broken: 0, dirty: true, needSupport: false, loadDirty: true, osX: b.osX ?? b.nx >= b.nz }));
    let N = 0, M = 0, nD = 0, nB = 0; this.sek = []; let kw = null;
    for (const b of B) {
      // kwartał: ciągły zakres segmentów, paneli, dachów i balkonów z własnymi siatkami (niewidoczne i dalekie nie obciążają karty)
      if (!kw || b.kw !== kw.kw) this.sek.push(kw = { kw: b.kw, b: [], c0: N, p0: M, d0: nD, q0: nB, box: new THREE.Box3(), frameSet: new Set(), frameDirty: true, akt: 0, blisko: true, zmiana: true });
      b.sek = kw; kw.b.push(b);
      // siatka budynku obrócona o kat (radiany, w płaszczyźnie x–z); brakujące pola mają w mapie −1
      b.ca = Math.cos(b.kat); b.sa = Math.sin(b.kat); b.y0 ||= 0;
      b.c0 = N; b.map = new Int32Array(b.nx * b.ny * b.nz).fill(-1);
      for (let iy = 0; iy < b.ny; iy++) for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) if (!b.h || b.h[iz * b.nx + ix] > iy) b.map[(iy * b.nz + iz) * b.nx + ix] = N++;
      b.n = N - b.c0; b.cap = 1.7 * b.ny + 4; b.p0 = M;
      const lx = b.x0 + b.nx * CW / 2, lz = b.z0 + b.nz * CW / 2; b.sx = lx * b.ca - lz * b.sa; b.sz = lx * b.sa + lz * b.ca;
      for (let iy = 0; iy < b.ny; iy++) for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) {
        if (this.idAt(b, ix, iy, iz) < 0) continue;
        for (let f = 0; f < 5; f++) if (this.panelTu(b, ix, iy, iz, f)) { M++; if (f === 4) { if (b.dach) nD++; } else if (this.balkonTu(b, ix, iy, iz, f)) nB++; }
      }
      b.p1 = M; kw.c1 = N; kw.p1 = M; kw.d1 = nD; kw.q1 = nB;
    }
    this.nD = nD; this.nB = nB;
    this.N = N; this.M = M;
    this.bld = new Int32Array(N); this.cx = new Int16Array(N); this.cy = new Int16Array(N); this.cz = new Int16Array(N);
    this.st = new Uint8Array(N);              // 0 stoi, 1 w spadającej bryle, 2 zniszczony, 3 bryła leży
    this.hp = new Float32Array(N); this.dmg = new Float32Array(N); this.heat = new Float32Array(N); this.load = new Float32Array(N);
    this.clusterOf = new Int32Array(N).fill(-1);
    this.restCell = new Int32Array(N).fill(-1); this.restH = new Float32Array(N); this.restCells = new Map();      // leżące bryły: wysokość w komórce gruzu
    this.cpos = new Float32Array(N * 3); this.cmat = new Float32Array(N * 16);
    this.panelOf = new Int32Array(N * 5).fill(-1);
    this.pChunk = new Int32Array(M); this.pFace = new Uint8Array(M); this.pDmg = new Float32Array(M); this.pSt = new Uint8Array(M); this.pDach = new Int32Array(M).fill(-1); this.pBal = new Int32Array(M).fill(-1); this.dachH = new Float32Array(nD * 3); this.pLok = new Map();
    let p = 0, iD = 0, iB = 0; const DT = this.det = []; this.pD0 = new Int32Array(M); this.pDn = new Uint8Array(M); const detale = this.wlasne && this.wlasne.detale;
    for (const b of B) {
      b.ry = new THREE.Matrix4().makeRotationY(-b.kat);
      for (let iy = 0; iy < b.ny; iy++) for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) {
        const id = this.idAt(b, ix, iy, iz); if (id < 0) continue;
        this.bld[id] = b.id; this.cx[id] = ix; this.cy[id] = iy; this.cz[id] = iz;
        this.hp[id] = b.T.hp * (iy === 0 ? 1.25 : 1) * (0.85 + R() * 0.3);
        const lx = b.x0 + (ix + 0.5) * CW, lz = b.z0 + (iz + 0.5) * CW;
        this.cpos[id * 3] = lx * b.ca - lz * b.sa; this.cpos[id * 3 + 1] = b.y0 + (iy + 0.5) * CH; this.cpos[id * 3 + 2] = lx * b.sa + lz * b.ca;
        for (let f = 0; f < 5; f++) if (this.panelTu(b, ix, iy, iz, f)) {
          this.panelOf[id * 5 + f] = p; this.pChunk[p] = id; this.pFace[p] = f;
          if (f === 4 && b.dach) {
            // dwuspadowy dach wzdłuż dłuższego boku: wysokość na obu krawędziach i w środku pola
            const wzdX = b.osX, n = wzdX ? b.nz : b.nx, k = wzdX ? iz : ix, w = (t) => Math.min(t, n - t) * CW * (b.spad || 0.8);
            this.dachH.set([w(k), w(k + 0.5), w(k + 1)], iD * 3); this.pDach[p] = iD++;
          } else if (f < 4 && this.balkonTu(b, ix, iy, iz, f)) this.pBal[p] = iB++;
          if (b.okr && f < 4) this.pLok.set(p, this.lukPanel(b, ix, iy, iz, f));
          if (detale) { this.pD0[p] = DT.length; detale(this, b, ix, iy, iz, f, id, p, DT); this.pDn[p] = DT.length - this.pD0[p]; }
          p++;
        }
      }
    }
    // siatka budynków
    this.hash = new Map();
    for (const b of B) {
      const hx = b.nx * CW / 2, hz = b.nz * CW / 2, ex = Math.abs(b.ca) * hx + Math.abs(b.sa) * hz, ez = Math.abs(b.sa) * hx + Math.abs(b.ca) * hz;
      b.box = new THREE.Box3(new THREE.Vector3(b.sx - ex, b.y0, b.sz - ez), new THREE.Vector3(b.sx + ex, b.y0 + b.ny * CH, b.sz + ez));
      b.sek.box.union(b.box);
      for (let i = Math.floor(b.box.min.x / HB); i <= Math.floor(b.box.max.x / HB); i++) for (let j = Math.floor(b.box.min.z / HB); j <= Math.floor(b.box.max.z / HB); j++) {
        const k = i * 1000 + j; if (!this.hash.has(k)) this.hash.set(k, []); this.hash.get(k).push(b);
      }
    }
    this.failing = []; this.recent = [];
    this.totalChunks = N; this.brokenChunks = 0;
    this.buildMeshes();
    this.rubbleInit();
    for (const b of B) this.refresh(b);
    if (this.wlasne && this.wlasne.poBudowie) this.wlasne.poBudowie(this);
    if (this.miasto) { for (const s of this.sek) s.blisko = false; this.wsp = null; wybierz(this, DALEKO, 0, 1e9); }
    this.flush();
  }
  // od razu właściwe wersje kwartałów (po skoku w inne miejsce)
  dopasuj(oko) { if (!this.miasto) return; wybierz(this, oko, 0, 1e9); this.flush(); }
  // materiał dalekich budynków: te same okna, ale powtarzane na dużej ścianie
  matDal() { return this._dal ||= this.wlasne.cien.naMat(szyby(new THREE.MeshLambertMaterial({ map: this.atlas, vertexColors: true }), true, true), { sciana: true }); }
  reset() {
    if (this.wsp) { wyrzuc(this.wsp.mesh); this.wsp.g.dispose(); this.wsp = null; }
    for (const m of [this.rubbleMesh, ...this.sek.flatMap((s) => [...s.msh, s.dal])]) if (m) { wyrzuc(m); m.geometry.dispose(); }
    if (this.wlasne && this.wlasne.reset) this.wlasne.reset();
    this.build();
  }
  panelTu(b, ix, iy, iz, f) {
    const n = FACES[f]; if (this.idAt(b, ix + n[0], iy + n[1], iz + n[2]) >= 0) return false;
    return f === 4 || b.T.row >= 0 || this.balkonTu(b, ix, iy, iz, f);      // molo: z boku tylko barierka, bez ściany
  }
  // balkony na piętrach: dłuższe boki budynku, co drugie pole bez balkonu na skraju
  balkonTu(b, ix, iy, iz, f) {
    if (b.type === 'most') return b.nx >= b.nz ? f === 2 || f === 3 : f < 2;      // poręcz wzdłuż mostu
    if (b.type === 'molo') {      // barierka tylko na zewnętrznym brzegu, nie przy schodach ani na styku części mola
      if (b.nz > 40 && f === 3) return false;
      const n = FACES[f], lx = b.x0 + (ix + 0.5 + n[0] * 0.95) * CW, lz = b.z0 + (iz + 0.5 + n[2] * 0.95) * CW, x = lx * b.ca - lz * b.sa, z = lx * b.sa + lz * b.ca;
      return !this.buildings.some((q) => { if (q === b || q.type !== 'molo') return false; const c = Math.cos(q.kat), s = Math.sin(q.kat), i = Math.floor((x * c + z * s - q.x0) / CW), j = Math.floor((z * c - x * s - q.z0) / CW); return i >= 0 && j >= 0 && i < q.nx && j < q.nz && (!q.h || q.h[j * q.nx + i] > 0); });
    }
    if (!b.T.balk || iy === 0 || b.bezBalk) return false;
    const dlugi = b.nx >= b.nz ? f > 1 : f < 2; return dlugi && (b.type === 'kurort' || (ix * 3 + iz * 5 + iy * (b.odc % 2)) % 3 !== 0);
  }
  // budynek okrągły (latarnia): pole kwadratu przeniesione na okrąg, panel staje się cięciwą
  lukPanel(b, ix, iy, iz, f) {
    const nzw = (i, j) => this.idAt(b, i, iy, j) >= 0; let x0 = ix, x1 = ix, z0 = iz, z1 = iz;
    while (nzw(x0 - 1, iz)) x0--; while (nzw(x1 + 1, iz)) x1++; while (nzw(ix, z0 - 1)) z0--; while (nzw(ix, z1 + 1)) z1++;
    const a = Math.max(x1 - x0, z1 - z0) + 1, A = a * CW / 2, sx = (x0 + x1 + 1) / 2, sz = (z0 + z1 + 1) / 2, na = (i, j) => { const x = (i - sx) * CW / A, z = (j - sz) * CW / A; return [x * Math.sqrt(1 - z * z / 2) * A, z * Math.sqrt(1 - x * x / 2) * A]; };
    const [p0, p1] = f === 0 ? [na(ix + 1, iz + 1), na(ix + 1, iz)] : f === 1 ? [na(ix, iz), na(ix, iz + 1)] : f === 2 ? [na(ix, iz + 1), na(ix + 1, iz + 1)] : [na(ix + 1, iz), na(ix, iz)];
    const dx = (p1[0] - p0[0]) / CW, dz = (p1[1] - p0[1]) / CW, L = Math.hypot(dx, dz), ox = (sx - ix - 0.5) * CW, oz = (sz - iz - 0.5) * CW;
    return new THREE.Matrix4().makeBasis(new THREE.Vector3(dx, 0, dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dz / L, 0, dx / L)).setPosition(ox + (p0[0] + p1[0]) / 2, 0, oz + (p0[1] + p1[1]) / 2);
  }
  // środek pudła budynku, punkt na jego brzegu najbliżej „from”
  punktNa(b, from, y) {
    const lx = Math.max(b.x0, Math.min(b.x0 + b.nx * CW, from.x * b.ca + from.z * b.sa)), lz = Math.max(b.z0, Math.min(b.z0 + b.nz * CW, from.z * b.ca - from.x * b.sa));
    return new THREE.Vector3(lx * b.ca - lz * b.sa, y, lx * b.sa + lz * b.ca);
  }
  // kierunek świata → osie budynku
  lok(b, d) { const o = this._lok || (this._lok = { x: 0, y: 0, z: 0 }); o.x = d.x * b.ca + d.z * b.sa; o.y = d.y; o.z = d.z * b.ca - d.x * b.sa; return o; }
  swiat(b, x, y, z) { return new THREE.Vector3(x * b.ca - z * b.sa, y, x * b.sa + z * b.ca); }

  // ---------- siatki ----------
  buildMeshes() {
    // szkielet segmentu: strop + dwa słupy (widoczny tylko, gdy segment jest odsłonięty)
    const slab = new THREE.BoxGeometry(CW - 0.06, SLAB, CW - 0.06).translate(0, -CH / 2 + SLAB / 2, 0);
    const colA = new THREE.BoxGeometry(0.5, CH - SLAB, 0.5).translate(-CW / 2 + 0.3, SLAB / 2, -CW / 2 + 0.3);
    const colB = new THREE.BoxGeometry(0.5, CH - SLAB, 0.5).translate(CW / 2 - 0.3, SLAB / 2, CW / 2 - 0.3);
    const wall = new THREE.BoxGeometry(0.18, CH - SLAB - 0.9, CW * 0.45).translate(0.4, SLAB / 2 - 0.45, -0.6);    // ścianka działowa
    const geo = mergeGeometries([slab, colA, colB, wall]);
    const zak = (m) => { m.zakres = [Infinity, -1]; return m; }, wsp = (g) => { const k = new THREE.BufferGeometry(); k.index = g.index; for (const n in g.attributes) k.setAttribute(n, g.attributes[n]); return k; };
    this._fm0 ||= this.zC(new THREE.MeshLambertMaterial({ color: 0xffffff })); this._pm0 ||= this.zC(szyby(new THREE.MeshLambertMaterial({ map: this.atlas }), !!this.miasto)); this._dm ||= this.zC(dachMat()); this._bam ||= this.zC(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    // attyki, kominy, klimatyzatory, markizy: klocki przyczepione do paneli (tylna ściana klocka, ta przy budynku, jest pominięta)
    // długie listwy (attyki, balustrady) nie mają końców ani spodu — ich nie widać, a jest ich najwięcej
    const gd = !this.det.length ? null : [0, 1].map((q) => { const g = new THREE.BoxGeometry(1, 1, 1), I = [...g.index.array]; g.setIndex(q ? [...I.slice(12, 18), ...I.slice(24, 36)] : I.slice(0, 30)); g.deleteAttribute('uv'); return g; });
    if (gd) this._dem ||= this.zC(new THREE.MeshLambertMaterial());
    const plyta = new THREE.PlaneGeometry(CW, CH); this._bg ||= balkonGeo(); let los = null;
    // los okna (firanki, światło w środku); budynki bez mieszkań (magazyny, molo, latarnia) mają −1, czyli zwykłe szyby
    if (this.miasto) { los = this.los = new Float32Array(this.M); for (let k = 0; k < this.panelOf.length; k++) { const i = this.panelOf[k]; if (i < 0) continue; const v = Math.sin(i * 12.9898) * 43758.5453; los[i] = this.buildings[this.bld[(k / 5) | 0]].fas?.fn === undefined && this.buildings[this.bld[(k / 5) | 0]].fas ? v - Math.floor(v) : -1; } }
    for (const s of this.sek) {
      s.kula = s.box.getBoundingSphere(new THREE.Sphere()); s.kula.radius += 6; s.msh = []; s.dal = null; s.akt = 0; s.blisko = true;
      const nowa = (g, mat, n, ro) => { const m = zak(new THREE.InstancedMesh(g, mat, Math.max(1, n))); m.count = n; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.boundingSphere = s.kula; m.frustumCulled = !!this.miasto; m.userData.tnij = !!this.miasto; m.renderOrder = ro; m.matrixAutoUpdate = false; m.visible = n > 0; this.group.add(m); s.msh.push(m); return m; };
      s.fr = nowa(wsp(geo), this._fm0, s.c1 - s.c0, 0); s.fr.count = 0;
      // płyty fasad i dachów
      const g = wsp(plyta), n = s.p1 - s.p0; s.tile = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', s.tile); if (los) g.setAttribute('aLos', new THREE.InstancedBufferAttribute(los.slice(s.p0, s.p1), 1));
      s.pan = nowa(g, this._pm0, n, -1);
      // spadziste dachy i balkony (każdy przy swoim panelu)
      s.dach = nowa(dachGeo(this.dachH.slice(s.d0 * 3, s.d1 * 3)), this._dm, s.d1 - s.d0, 0); s.bal = nowa(wsp(this._bg), this._bam, s.q1 - s.q0, 0); s.det = null;
      if (gd) { const L = []; for (let p = s.p0; p < s.p1; p++) for (let i = this.pD0[p], k = i + this.pDn[p]; i < k; i++) L.push(this.det[i]); const n = [0, 0]; for (const d of L) { d.q = d.q ? 1 : 0; d.i = n[d.q]++; } s.det = [0, 1].map((q) => nowa(wsp(gd[q]), this._dem, n[q], 0)); for (const d of L) s.det[d.q].setColorAt(d.i, d.k); }
    }
    this.dachLok = [new THREE.Matrix4().makeTranslation(0, CH / 2, 0), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, CH / 2, 0)];
    this.panelLocal = FACES.map((n, f) => {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(n[0] * (CW / 2 + 0.03), n[1] * (CH / 2 + 0.02), n[2] * (CW / 2 + 0.03));
      if (f === 0) q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      if (f === 1) q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
      if (f === 3) q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
      if (f === 4) { q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); s.set(1, CW / CH, 1); }
      return m.compose(pos, q, s);
    });
  }
  // teren gry: w metropolii prostokąt, w miejscowości z mapy wielokąt; zapas — ile metrów wolno wyjść poza brzeg, morze — ile za linię wody
  poza(x, z) {
    const O = this.miasto && this.miasto.obszar, w = this._pz || (this._pz = { d: 0, x: 0, z: 0 }); if (!O) { w.x = Math.max(GR.x0, Math.min(GR.x1, x)); w.z = Math.max(GR.z0, z); w.d = Math.max(Math.abs(x - w.x), Math.abs(z - w.z)); return w; }
    let we = false, bd = 1e18; for (let i = 0, j = O.length - 2; i < O.length; j = i, i += 2) {
      const ax = O[j], az = O[j + 1], bx = O[i], bz = O[i + 1]; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) we = !we;
      const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), qx = ax + ex * t, qz = az + ez * t, d = (x - qx) ** 2 + (z - qz) ** 2; if (d < bd) { bd = d; w.x = qx; w.z = qz; }
    }
    w.d = we ? 0 : Math.sqrt(bd); return w;
  }
  wGranicy(x, z, zapas, morze) { return z <= WATER_Z + morze && this.poza(x, z).d <= zapas; }
  przytnij(p, zapas, morze) {
    p.z = Math.min(p.z, WATER_Z + morze); if (!(this.miasto && this.miasto.obszar)) { p.x = Math.max(GR.x0 - zapas, Math.min(GR.x1 + zapas, p.x)); p.z = Math.max(GR.z0 - zapas, p.z); return p; }
    const w = this.poza(p.x, p.z); if (w.d > zapas) { const k = zapas / w.d; p.x = w.x + (p.x - w.x) * k; p.z = w.z + (p.z - w.z) * k; } return p;
  }
  // macierz segmentu (stojący: przesunięcie; w bryle: zapisana przez fizykę)
  chunkMatrix(id, out) {
    if (this.st[id] === 0) return out.copy(this.buildings[this.bld[id]].ry).setPosition(this.cpos[id * 3], this.cpos[id * 3 + 1], this.cpos[id * 3 + 2]);
    return out.fromArray(this.cmat, id * 16);
  }
  setClusterMatrix(id, m) {
    m.toArray(this.cmat, id * 16);
    this.cpos[id * 3] = m.elements[12]; this.cpos[id * 3 + 1] = m.elements[13]; this.cpos[id * 3 + 2] = m.elements[14];
    for (let f = 0; f < 5; f++) { const p = this.panelOf[id * 5 + f]; if (p >= 0 && this.pSt[p] < 2) this.writePanel(p); }
    // spadająca bryła: jej kwartał rysowany jest dokładnie, a kula do przycinania obejmuje także to, co odleciało
    const s = this.buildings[this.bld[id]].sek, k = s.kula, x = m.elements[12] - k.center.x, y = m.elements[13] - k.center.y, z = m.elements[14] - k.center.z, d = Math.sqrt(x * x + y * y + z * z) + 5; if (d > k.radius) k.radius = d;
    s.frameDirty = true; s.akt = 5;
  }
  writePanel(p) {
    const id = this.pChunk[p], m = this._pm || (this._pm = new THREE.Matrix4()), cm = this._cm || (this._cm = new THREE.Matrix4());
    const b = this.buildings[this.bld[id]], s = b.sek, T = b.T, f = this.pFace[p], znikl = this.pSt[p] === 2 || this.st[id] === 2;
    if (!znikl) this.chunkMatrix(id, cm);
    const d = this.pDach[p], r = Math.min(1, this.dmg[id] / this.hp[id]), h = this.heat[id], t = f === 4 && d < 0 ? BIEL : d >= 0 && b.szczyt || b.tint || BIEL;
    const c = this._col || (this._col = new THREE.Color());
    c.setRGB((1 - 0.4 * r) * t[0] + h * 2.2, (1 - 0.42 * r) * t[1] + h * 0.7, (1 - 0.45 * r) * t[2] + h * 0.1);
    if (d >= 0) {
      if (znikl) m.makeScale(0, 0, 0); else m.multiplyMatrices(cm, this.dachLok[b.osX ? 0 : 1]);
      s.dach.setMatrixAt(d - s.d0, m); s.dach.setColorAt(d - s.d0, c); zakres(s.dach.zakres, d - s.d0); m.makeScale(0, 0, 0);
    } else if (znikl) m.makeScale(0, 0, 0);
    else m.multiplyMatrices(cm, this.pLok.size && this.pLok.get(p) || this.panelLocal[f]);
    const q = this.pBal[p];
    if (q >= 0) { if (T.row < 0 && !znikl) m.multiply(BARIERKA); s.bal.setMatrixAt(q - s.q0, m); s.bal.setColorAt(q - s.q0, c); zakres(s.bal.zakres, q - s.q0); if (T.row < 0) m.makeScale(0, 0, 0); }
    s.pan.setMatrixAt(p - s.p0, m); s.pan.setColorAt(p - s.p0, c);
    for (let i = this.pD0[p], k = i + this.pDn[p]; i < k; i++) { const d = this.det[i], M = s.det[d.q]; if (znikl) m.makeScale(0, 0, 0); else m.multiplyMatrices(cm, d.m); M.setMatrixAt(d.i, m); zakres(M.zakres, d.i); }
    const row = b.fas ? this.kafel(b, id, f) : f === 4 ? T.top ?? 3 : this.cy[id] === 0 && T.row0 !== undefined ? T.row0 : Math.max(0, T.row);
    s.tile.setXY(p - s.p0, ((row >> 3) * 2 + (this.pSt[p] === 1 || this.dmg[id] > this.hp[id] * 0.55 ? 1 : 0)) * this.kol, 1 - ((row & 7) + 1) * 0.125);
    zakres(s.pan.zakres, p - s.p0); s.zmiana = true;
  }
  // kafel ściany w miejscowości z mapy: wygląd wybrany dla budynku (p — piętra, d — partery, s — ściana szczytowa, t — dach, tar — taras na niższym stopniu)
  kafel(b, id, f) {
    const F = b.fas, x = this.cx[id], z = this.cz[id], y = this.cy[id];
    if (F.fn) return F.fn(x, y, z, f);
    if (f === 4) return F.tar !== undefined && y < b.ny - 1 ? F.tar : F.t;
    const k = f < 2 ? z : x, dl = b.nx >= b.nz ? f > 1 : f < 2;
    if (y === 0) return F.d[(Math.floor(k / (F.dl || 2)) + f * 2 + b.odc) % F.d.length];
    if (!dl && F.s !== undefined && (k * 2 + b.odc) % 3 !== 1) return F.s;
    return F.p[(k + b.odc) % F.p.length];
  }
  // czy szkielet segmentu jest widoczny (odsłonięty)
  exposed(id) {
    const s = this.st[id];
    if (s === 2) return false;
    if (s !== 0) return true;
    const b = this.buildings[this.bld[id]], ix = this.cx[id], iy = this.cy[id], iz = this.cz[id];
    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz] = NB6[f], jx = ix + dx, jy = iy + dy, jz = iz + dz;
      if (jy < 0) continue;
      const j = this.idAt(b, jx, jy, jz);
      if (j < 0) { const p = this.panelOf[id * 5 + f]; if (p < 0 || this.pSt[p] === 2) return true; continue; }
      if (this.st[j] !== 0) return true;
    }
    return false;
  }
  refresh(b) {
    for (let id = b.c0; id < b.c0 + b.n; id++) { if (this.exposed(id)) b.sek.frameSet.add(id); else b.sek.frameSet.delete(id); }
    for (let p = b.p0; p < b.p1; p++) this.writePanel(p);
    b.sek.frameDirty = true; b.dirty = false; if (this.wlasne && this.wlasne.cien) this.wlasne.cien.zmien(b);
  }
  // zapis do GPU: szkielety (zwarta lista) i zakres zmienionych fasad
  flush() {
    const m = this._fm || (this._fm = new THREE.Matrix4()), c = this._fc || (this._fc = new THREE.Color());
    for (const s of this.sek) {
      if (!s.blisko) continue;      // daleki kwartał: dokładne siatki poczekają, aż będą potrzebne
      if (s.frameDirty) {
        let n = 0; s.frameDirty = false;
        for (const id of s.frameSet) {
          this.chunkMatrix(id, m); const T = this.buildings[this.bld[id]].T; if (T.row < 0) m.multiply(ODWROT);      // molo: płyta na wierzchu, słupy pod spodem
          s.fr.setMatrixAt(n, m);
          const r = Math.min(1, this.dmg[id] / this.hp[id]), h = this.heat[id];
          c.setRGB(T.color[0] * 0.62 * (1 - 0.5 * r) + h * 2.4, T.color[1] * 0.62 * (1 - 0.5 * r) + h * 0.8, T.color[2] * 0.62 * (1 - 0.52 * r) + h * 0.15);     // wnętrze ciemniejsze od fasady
          s.fr.setColorAt(n++, c);
        }
        s.fr.count = n; s.fr.visible = n > 0; if (n) for (const [a, k] of [[s.fr.instanceMatrix, 16], [s.fr.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
      }
      for (const M of s.msh) {
        const [a, z] = M.zakres; if (z < 0) continue; M.zakres[0] = Infinity; M.zakres[1] = -1;
        for (const [q, k] of [[M.instanceMatrix, 16], [M.instanceColor, 3], [M === s.pan ? s.tile : null, 2]]) if (q) { q.clearUpdateRanges(); q.addUpdateRange(a * k, (z - a + 1) * k); q.needsUpdate = true; }
      }
    }
    if (this.wlasne && this.wlasne.ozdoby) for (const o of this.wlasne.ozdoby) if (o.id >= 0) { const zyje = this.st[o.id] !== 2; o.mesh.visible = zyje; if (zyje && this.st[o.id] !== o.st0 || this.st[o.id] === 1) o.mesh.matrix.multiplyMatrices(this.chunkMatrix(o.id, this._om || (this._om = new THREE.Matrix4())), o.lok); }
  }

  // ---------- grunt, ulice, woda ----------
  buildGround() {
    const S = 2048, ext = HALF + 30, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'), k = S / (ext * 2), X = (x) => (x + ext) * k;
    c.fillStyle = '#4a4a48'; c.fillRect(0, 0, S, S);
    // kwartały: chodnik + trawa/beton
    for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
      const bx = -HALF + STREET + i * (BLOCK + STREET), bz = -HALF + STREET + j * (BLOCK + STREET);
      c.fillStyle = '#9a968c'; c.fillRect(X(bx), X(bz), BLOCK * k, BLOCK * k);
      c.fillStyle = i === 2 && j === 3 ? '#4a6e36' : '#8a867c'; c.fillRect(X(bx + 3), X(bz + 3), (BLOCK - 6) * k, (BLOCK - 6) * k);
      if (i === 2 && j === 3) { c.fillStyle = '#c8bca0'; c.fillRect(X(bx + 30), X(bz + 3), 4 * k, (BLOCK - 6) * k); c.fillRect(X(bx + 3), X(bz + 30), (BLOCK - 6) * k, 4 * k); c.fillStyle = '#5a8aa8'; c.beginPath(); c.arc(X(bx + 32), X(bz + 32), 6 * k, 0, 7); c.fill(); }
    }
    // linie na jezdniach
    c.strokeStyle = '#d8d0a0'; c.lineWidth = Math.max(1, 0.25 * k); c.setLineDash([3 * k, 3 * k]);
    for (let n = 0; n <= NB; n++) { const s = -HALF + n * (BLOCK + STREET) + STREET / 2; c.beginPath(); c.moveTo(X(s), 0); c.lineTo(X(s), S); c.stroke(); c.beginPath(); c.moveTo(0, X(s)); c.lineTo(S, X(s)); c.stroke(); }
    c.setLineDash([]);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const city = new THREE.Mesh(new THREE.PlaneGeometry(ext * 2, ext * 2).rotateX(-Math.PI / 2), plamy(new THREE.MeshLambertMaterial({ map: tex }), { s: 60, blisko: 1 }));
    this.group.add(city);
    // okolica: trawa, plaża i zatoka od południa
    const far = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(0, -1.6, 0), grunt(new THREE.MeshLambertMaterial({ color: 0x5f7a42 }), { s: 0.4 }));
    this.group.add(far);
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(4000, 34).rotateX(-Math.PI / 2).translate(0, -0.8, WATER_Z - 10), plamy(new THREE.MeshLambertMaterial({ color: 0xc8b88a }), { s: 40, moc: 0.6 }));
    this.group.add(beach);
    const water = plynie(new THREE.Mesh(new THREE.PlaneGeometry(4000, 2000).rotateX(-Math.PI / 2).translate(0, -1.2, WATER_Z + 1000), woda(new THREE.MeshLambertMaterial({ color: 0x2a6284, transparent: true, opacity: 0.9 }), { s: 0.35 })));
    this.group.add(water);
    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2000).rotateX(-Math.PI / 2).translate(0, -14, WATER_Z + 1000), new THREE.MeshLambertMaterial({ color: 0x3a4a3a }));
    this.group.add(seabed);
  }
  terrainAt(x, z) { return this.miasto ? this.miasto.wysokosc(x, z) : z > WATER_Z ? -14 * Math.min(1, (z - WATER_Z) / 30) : 0; }

  // ---------- gruz (mapa wysokości) ----------
  rubbleInit() {
    this.rubVis = new Float32Array(RNX * RNZ); this.colH = new Float32Array(RNX * RNZ);
    const g = new THREE.PlaneGeometry(RNX * RG, RNZ * RG, RNX, RNZ).rotateX(-Math.PI / 2);
    const mat = this.zC(plamy(new THREE.MeshLambertMaterial({ color: 0x8e887c, flatShading: true }), { s: 14, moc: 1.3 }));
    this.rubbleMesh = new THREE.Mesh(g, mat); this.rubbleMesh.frustumCulled = false;
    this.group.add(this.rubbleMesh); g.index.setUsage(THREE.DynamicDrawUsage); g.attributes.position.setUsage(THREE.DynamicDrawUsage); { const P = g.attributes.position.array; for (let k = 1; k < P.length; k += 3) P[k] = -2.6; }
    this.rubPole = new Uint8Array(RNX * RNZ); this.rubZm = new Set(); this.rubN = this.rubN0 = 0; this.rubbleT = 0; this.updateRubbleMesh();
  }
  rIdx(x, z) { const i = Math.floor((x - RX0) / RG), j = Math.floor((z - RZ0) / RG); return i < 0 || j < 0 || i >= RNX || j >= RNZ ? -1 : j * RNX + i; }
  addRubble(x, z, vol) {
    const k = this.rIdx(x, z); if (k < 0) return;
    this.rubVis[k] = Math.min(9, this.rubVis[k] + vol / (RG * RG) * 0.6);
    this.colH[k] = Math.max(this.colH[k], this.rubVis[k]);
    this.rubZm.add(k); this.rubbleDirty = true;
  }
  raiseCol(x, z, h, id = -1) {
    const k = this.rIdx(x, z); if (k < 0) return;
    this.colH[k] = Math.max(this.colH[k], h);
    if (id >= 0) { this.restCell[id] = k; this.restH[id] = h; let l = this.restCells.get(k); if (!l) this.restCells.set(k, l = []); l.push(id); }
  }
  // leżący segment zniknął: komórka opada do gruzu i pozostałych leżących segmentów (inaczej gruz wisiałby w powietrzu)
  dropCol(id) {
    const k = this.restCell[id]; if (k < 0) return;
    this.restCell[id] = -1;
    const l = this.restCells.get(k); let h = this.rubVis[k];
    if (l) { for (let i = l.length - 1; i >= 0; i--) { const j = l[i]; if (this.st[j] !== 3 || this.restCell[j] !== k) l.splice(i, 1); else h = Math.max(h, this.restH[j]); } if (!l.length) this.restCells.delete(k); }
    this.colH[k] = h;
  }
  // y (opcjonalnie): leżąca wyżej bryła nie jest podłogą dla czegoś, co jest pod nią
  groundAt(x, z, y = 1e9) { const k = this.rIdx(x, z), t = this.terrainAt(x, z); if (k < 0) return t; const h = this.colH[k]; return h <= 0 && t < 0 ? t : Math.max(t, h > y + 1.5 ? this.rubVis[k] : h); }
  // po czym się chodzi: grunt, gruz albo pokład stojącego mola
  podloga(x, z) {
    let f = this.groundAt(x, z);
    if (this.miasto) for (const b of this.near(x, z, 0, this._np || (this._np = []))) { if (b.T.row >= 0) continue; const id = this.idAt(b, Math.floor((x * b.ca + z * b.sa - b.x0) / CW), 0, Math.floor((z * b.ca - x * b.sa - b.z0) / CW)); if (id >= 0 && this.st[id] === 0) f = Math.max(f, b.y0 + CH); }
    return f;
  }
  // przeliczane są tylko narożniki pól, na które coś spadło; do rysowania dochodzą pola, na których leży gruz
  updateRubbleMesh() {
    const g = this.rubbleMesh.geometry, pos = g.attributes.position, P = pos.array, V = this.rubVis, W = RNX + 1; let lo = 1e9, hi = -1;
    for (const k of this.rubZm) {
      const ci = k % RNX, cj = (k - ci) / RNX;
      for (let j = cj; j <= cj + 1; j++) for (let i = ci; i <= ci + 1; i++) {
        let h = 0, n = 0;
        for (let b = j - 1; b <= j; b++) for (let a = i - 1; a <= i; a++) if (a >= 0 && b >= 0 && a < RNX && b < RNZ) { h += V[b * RNX + a]; n++; }
        const v = h / n, w = j * W + i; if (v <= 0.05) continue;
        P[w * 3 + 1] = v - 0.25 + Math.sin(i * 12.9 + j * 78.2) * 0.25 * Math.min(1, v); if (w < lo) lo = w; if (w > hi) hi = w;
        for (let b = j - 1; b <= j; b++) for (let a = i - 1; a <= i; a++) if (a >= 0 && b >= 0 && a < RNX && b < RNZ && !this.rubPole[b * RNX + a]) {
          this.rubPole[b * RNX + a] = 1; const q = b * W + a, I = g.index.array; let m = this.rubN;
          I[m++] = q; I[m++] = q + W; I[m++] = q + 1; I[m++] = q + W; I[m++] = q + W + 1; I[m++] = q + 1; this.rubN = m;
        }
      }
    }
    if (hi >= 0) { pos.addUpdateRange(lo * 3, (hi - lo + 1) * 3); pos.needsUpdate = true; if (this.rubN > this.rubN0) { g.index.addUpdateRange(this.rubN0, this.rubN - this.rubN0); g.index.needsUpdate = true; this.rubN0 = this.rubN; } }
    g.setDrawRange(0, this.rubN); this.rubbleMesh.visible = this.rubN > 0; this.rubZm.clear(); this.rubbleDirty = false;
  }

  // ---------- zapytania przestrzenne ----------
  near(x, z, r, out = []) {
    out.length = 0;
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (let i = Math.floor((x - r) / HB); i <= Math.floor((x + r) / HB); i++) for (let j = Math.floor((z - r) / HB); j <= Math.floor((z + r) / HB); j++) {
      const l = this.hash.get(i * 1000 + j); if (!l) continue;
      for (const b of l) if (!seen.has(b) && x + r > b.box.min.x && x - r < b.box.max.x && z + r > b.box.min.z && z - r < b.box.max.z) { seen.add(b); out.push(b); }
    }
    return out;
  }
  idAt(b, ix, iy, iz) { return ix < 0 || iy < 0 || iz < 0 || ix >= b.nx || iy >= b.ny || iz >= b.nz ? -1 : b.map[(iy * b.nz + iz) * b.nx + ix]; }
  // stojący segment w punkcie
  staticAt(x, y, z) {
    if (y < 0 && !this.miasto) return -1;
    for (const b of this.near(x, z, 0, this._na || (this._na = []))) {
      const id = this.idAt(b, Math.floor((x * b.ca + z * b.sa - b.x0) / CW), Math.floor((y - b.y0) / CH), Math.floor((z * b.ca - x * b.sa - b.z0) / CW));
      if (id >= 0 && this.st[id] === 0) return id;
    }
    return -1;
  }
  // podłoga pod punktem: grunt/gruz albo strop stojącego segmentu
  floorAt(x, y, z) {
    let f = this.groundAt(x, z, y);
    for (const b of this.near(x, z, 0, this._na || (this._na = []))) {
      const ix = Math.floor((x * b.ca + z * b.sa - b.x0) / CW), iz = Math.floor((z * b.ca - x * b.sa - b.z0) / CW);
      // gruz leży na wierzchu segmentu, który ma pod sobą (nie wspina się po piętrach)
      for (let iy = Math.min(b.ny - 1, Math.floor((y + 1.3 - b.y0) / CH) - 1); iy >= 0; iy--) {
        const id = this.idAt(b, ix, iy, iz);
        if (id >= 0 && this.st[id] === 0) { f = Math.max(f, b.y0 + (iy + 1) * CH); break; }
      }
    }
    return f;
  }
  // stojące segmenty przecinające kulę
  sphere(p, r, out = [], blisko = null) {
    out.length = 0;
    for (const b of blisko || this.near(p.x, p.z, r, this._ns || (this._ns = []))) {
      if (blisko) { const B = b.box; if (p.x + r < B.min.x || p.x - r > B.max.x || p.z + r < B.min.z || p.z - r > B.max.z || p.y - r > B.max.y) continue; }
      const px = p.x * b.ca + p.z * b.sa, pz = p.z * b.ca - p.x * b.sa, py = p.y - b.y0;
      const ix0 = Math.max(0, Math.floor((px - r - b.x0) / CW)), ix1 = Math.min(b.nx - 1, Math.floor((px + r - b.x0) / CW));
      const iz0 = Math.max(0, Math.floor((pz - r - b.z0) / CW)), iz1 = Math.min(b.nz - 1, Math.floor((pz + r - b.z0) / CW));
      const iy0 = Math.max(0, Math.floor((py - r) / CH)), iy1 = Math.min(b.ny - 1, Math.floor((py + r) / CH));
      for (let iy = iy0; iy <= iy1; iy++) for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const id = b.map[(iy * b.nz + iz) * b.nx + ix];
        if (id < 0 || this.st[id] !== 0) continue;
        const x0 = b.x0 + ix * CW, z0 = b.z0 + iz * CW, y0 = iy * CH;
        const qx = Math.max(x0, Math.min(px, x0 + CW)), qy = Math.max(y0, Math.min(py, y0 + CH)), qz = Math.max(z0, Math.min(pz, z0 + CW));
        const d2 = (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
        if (d2 < r * r) out.push(id, qx * b.ca - qz * b.sa, qy + b.y0, qx * b.sa + qz * b.ca, Math.sqrt(d2));
      }
    }
    return out;     // płaska lista: id, punkt styku (x, y, z), odległość
  }
  // promień → pierwszy stojący segment (krok 1 m)
  ray(o, d, max) {
    for (let t = 0; t < max; t += 1) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < this.groundAt(x, z)) return { t, id: -1 };
      const id = this.staticAt(x, y, z);
      if (id >= 0) return { t, id };
    }
    return null;
  }

  // ---------- zniszczenia ----------
  // uderzenie energią E w segment id, kierunek dir (znormalizowany); energia rozchodzi się po sąsiadach
  impact(id, E, dir, cause = 'hit') {
    const q = [id, E], seen = this._seenI || (this._seenI = new Set()); seen.clear();
    let broke = 0;
    while (q.length) {
      const e = q.pop(), c = q.pop();
      if (seen.has(c)) continue; seen.add(c);
      const s = this.st[c]; if (s === 2) continue;
      const b = this.buildings[this.bld[c]];
      this.hitPanels(c, e, dir);
      const remain = this.hp[c] - this.dmg[c];
      let left;
      if (e >= remain) {
        const over = e - remain;
        this.breakChunk(c, dir, Math.min(32, 4 + Math.sqrt(over) * 1.5), cause);
        broke++; left = (e - remain) * 0.8;
      } else {
        this.dmg[c] += e; left = e * 0.32;
        if (s === 0) { b.dirty = true; b.loadDirty = true; }
      }
      if (left < 4) continue;
      // przekazanie sąsiadom: więcej w kierunku ciosu
      const ix = this.cx[c], iy = this.cy[c], iz = this.cz[c], cl = this.clusterOf[c];
      let sw = 0; const nb = [], D = this.lok(b, dir);
      for (const [dx, dy, dz] of NB6) {
        const j = this.idAt(b, ix + dx, iy + dy, iz + dz);
        if (j < 0 || seen.has(j) || this.st[j] === 2 || (this.st[j] === 0) !== (s === 0) || (s !== 0 && this.clusterOf[j] !== cl)) continue;
        const w = 0.22 + 0.78 * Math.max(0, dx * D.x + dy * D.y + dz * D.z);
        nb.push(j, w); sw += w;
      }
      for (let k = 0; k < nb.length; k += 2) q.push(nb[k], left * nb[k + 1] / Math.max(sw, 1));
    }
    return broke;
  }
  hitPanels(c, e, dir) {
    const D = this.lok(this.buildings[this.bld[c]], dir);
    for (let f = 0; f < 5; f++) {
      const p = this.panelOf[c * 5 + f]; if (p < 0 || this.pSt[p] === 2) continue;
      const n = FACES[f], facing = Math.max(0, -(n[0] * D.x + n[1] * D.y + n[2] * D.z));
      const T = this.buildings[this.bld[c]].T;
      this.pDmg[p] += e * (0.25 + 1.4 * facing);
      if (this.pDmg[p] >= T.panelHp) this.breakPanel(p, dir);
      else if (this.pDmg[p] >= T.panelHp * 0.35 && this.pSt[p] === 0) { this.pSt[p] = 1; this.writePanel(p); }
      else this.writePanel(p);
    }
  }
  breakPanel(p, dir, quiet) {
    if (this.pSt[p] === 2) return;
    this.pSt[p] = 2;
    const c = this.pChunk[p], b = this.buildings[this.bld[c]];
    this.writePanel(p);
    if (this.st[c] === 0) { b.dirty = true; }
    else b.sek.frameDirty = true;
    if (this.onPanel && !quiet) {
      const m = this.chunkMatrix(c, this._bm || (this._bm = new THREE.Matrix4())).multiply(this.pLok.get(p) || this.panelLocal[this.pFace[p]]);
      const pos = new THREE.Vector3().setFromMatrixPosition(m), n = new THREE.Vector3(0, 0, 1).transformDirection(m);
      this.onPanel(pos, n, b.T, dir);
    }
  }
  breakChunk(id, dir, speed = 6, cause = 'hit') {
    const s = this.st[id]; if (s === 2) return;
    this.st[id] = 2; this.dmg[id] = this.hp[id];
    if (s === 3) this.dropCol(id);
    const b = this.buildings[this.bld[id]];
    b.broken++; this.brokenChunks++;
    if (s === 0) { b.needSupport = true; b.loadDirty = true; }
    b.dirty = true;
    for (let f = 0; f < 5; f++) { const p = this.panelOf[id * 5 + f]; if (p >= 0 && this.pSt[p] < 2) { this.pSt[p] = 2; this.writePanel(p); } }
    b.sek.frameSet.delete(id); b.sek.frameDirty = true; b.sek.akt = 5;
    const pos = new THREE.Vector3(this.cpos[id * 3], this.cpos[id * 3 + 1], this.cpos[id * 3 + 2]);
    if (s === 0) { this.recent.push({ b, x: pos.x, y: pos.y, z: pos.z, t: 0 }); if (this.recent.length > 60) this.recent.shift(); }
    if (cause !== 'hit' && cause !== 'heat' && pos.y < 16) this.addRubble(pos.x + (Math.random() - 0.5) * 5, pos.z + (Math.random() - 0.5) * 5, 7);      // zmiażdżony segment zostawia zwał gruzu
    if (this.onBreak) this.onBreak(id, pos, dir, speed, cause, b.T, s);
  }
  // wyrwanie segmentu (chwyt): znika bez gruzu, fizyka tworzy z niego bryłę w dłoni
  rip(id) {
    const s = this.st[id]; if (s === 2) return false;
    const b = this.buildings[this.bld[id]];
    this.st[id] = 2; b.broken++; this.brokenChunks++; b.dirty = true;
    if (s === 3) this.dropCol(id);
    if (s === 0) { b.needSupport = true; b.loadDirty = true; }
    for (let f = 0; f < 5; f++) { const p = this.panelOf[id * 5 + f]; if (p >= 0 && this.pSt[p] < 2) { this.pSt[p] = 2; this.writePanel(p); } }
    b.sek.frameSet.delete(id); b.sek.frameDirty = true; b.sek.akt = 5;
    return true;
  }
  damageChunk(id, e, dir) { if (this.st[id] === 2) return false; this.dmg[id] += e; if (this.dmg[id] >= this.hp[id]) { this.breakChunk(id, dir || new THREE.Vector3(0, -1, 0), 4, 'crush'); return true; } if (this.st[id] === 0) { const b = this.buildings[this.bld[id]]; b.dirty = true; b.loadDirty = true; } else this.buildings[this.bld[id]].sek.frameDirty = true; return false; }
  heatChunk(id, e, dir) {
    if (this.st[id] === 2) return;
    this.heat[id] = Math.min(1, this.heat[id] + e / this.hp[id] * 0.9);
    const b = this.buildings[this.bld[id]];
    if (this.dmg[id] + e >= this.hp[id]) {
      this.breakChunk(id, dir, 22, 'heat');
      // wybuch rozgrzanego segmentu: energia rozchodzi się po sąsiadach
      const ix = this.cx[id], iy = this.cy[id], iz = this.cz[id];
      for (const [dx, dy, dz] of NB6) { const j = this.idAt(b, ix + dx, iy + dy, iz + dz); if (j >= 0 && this.st[j] !== 2) { this.heat[j] = Math.min(1, this.heat[j] + 0.35); this.impact(j, 28, this.swiat(b, dx, dy, dz), 'heat'); } }
    } else { this.dmg[id] += e; this.hitPanels(id, e * 0.6, dir); b.dirty = true; b.loadDirty = true; }
  }
  // fala dźwiękowa (ryk): pękają szyby w zasięgu
  shatter(c, R, rnd) {
    let n = 0;
    for (let p = 0; p < this.M; p++) {
      if (this.pSt[p] === 2) continue;
      const id = this.pChunk[p]; if (this.st[id] === 2) continue;
      const dx = this.cpos[id * 3] - c.x, dz = this.cpos[id * 3 + 2] - c.z, dy = this.cpos[id * 3 + 1] - c.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > R) continue;
      const b = this.buildings[this.bld[id]], T = b.T, f = FACES[this.pFace[p]];
      const facing = Math.max(0.15, -(f[0] * (dx * b.ca + dz * b.sa) + f[2] * (dz * b.ca - dx * b.sa)) / Math.max(1, Math.hypot(dx, dz)));
      const k = (1 - d / R) * facing;
      if (T.szyby ? rnd() < k * 1.4 : rnd() < k * 0.35) {
        if (T.szyby || rnd() < 0.3) { this.breakPanel(p, new THREE.Vector3(dx, 0, dz).normalize(), n > 120); n++; }
        else if (this.pSt[p] === 0) { this.pSt[p] = 1; this.writePanel(p); }
        b.dirty = true;
      }
    }
    return n;
  }

  // ---------- statyka: podparcie i obciążenia ----------
  // zwraca listę brył (tablice id), które straciły podparcie
  solveSupport(b) {
    const n = b.n, dist = this._dist && this._dist.length >= n ? this._dist : (this._dist = new Int16Array(Math.max(n, 4096)));
    dist.fill(999, 0, n);
    const span = b.T.span, buckets = []; for (let k = 0; k <= span; k++) buckets.push([]);
    for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) { const id = b.map[iz * b.nx + ix]; if (id >= 0 && this.st[id] === 0) { dist[id - b.c0] = 0; buckets[0].push(id); } }
    for (let d = 0; d <= span; d++) {
      const Q = buckets[d];
      for (let qi = 0; qi < Q.length; qi++) {
        const u = Q[qi]; if (dist[u - b.c0] !== d) continue;
        const ix = this.cx[u], iy = this.cy[u], iz = this.cz[u];
        for (let f = 0; f < 6; f++) {
          const [dx, dy, dz] = NB6[f], v = this.idAt(b, ix + dx, iy + dy, iz + dz);
          if (v < 0 || this.st[v] !== 0) continue;
          const cost = dy === 1 ? 0 : dy === -1 ? 2 : 1, nd = d + cost;
          if (nd <= span && nd < dist[v - b.c0]) { dist[v - b.c0] = nd; buckets[nd].push(v); }
        }
      }
    }
    const comps = [], mark = this._mark && this._mark.length >= n ? this._mark : (this._mark = new Uint8Array(Math.max(n, 4096)));
    mark.fill(0, 0, n);
    for (let id = b.c0; id < b.c0 + n; id++) {
      if (this.st[id] !== 0 || dist[id - b.c0] <= span || mark[id - b.c0]) continue;
      const comp = [id]; mark[id - b.c0] = 1;
      for (let k = 0; k < comp.length; k++) {
        const u = comp[k], ix = this.cx[u], iy = this.cy[u], iz = this.cz[u];
        for (const [dx, dy, dz] of NB6) { const v = this.idAt(b, ix + dx, iy + dy, iz + dz); if (v >= 0 && this.st[v] === 0 && dist[v - b.c0] > span && !mark[v - b.c0]) { mark[v - b.c0] = 1; comp.push(v); } }
      }
      comps.push(comp);
    }
    return comps;
  }
  computeLoads(b) {
    const n = b.n, extra = this._extra && this._extra.length >= n ? this._extra : (this._extra = new Float32Array(Math.max(n, 4096)));
    extra.fill(0, 0, n);
    // ciężar nad brakującymi segmentami przechodzi na sąsiadów na tym samym poziomie
    for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) {
      let run = 0;
      for (let iy = b.ny - 1; iy >= 0; iy--) {
        const id = b.map[(iy * b.nz + iz) * b.nx + ix];
        if (id >= 0 && this.st[id] === 0) run += 1;
        else if (run > 0) {
          const nbs = [];
          for (const [dx, , dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) { const j = this.idAt(b, ix + dx, iy, iz + dz); if (j >= 0 && this.st[j] === 0) nbs.push(j); }
          for (const j of nbs) extra[j - b.c0] += run / nbs.length;
          run = 0;
        }
      }
    }
    for (let iz = 0; iz < b.nz; iz++) for (let ix = 0; ix < b.nx; ix++) {
      let run = 0;
      for (let iy = b.ny - 1; iy >= 0; iy--) {
        const id = b.map[(iy * b.nz + iz) * b.nx + ix];
        if (id >= 0 && this.st[id] === 0) { run += extra[id - b.c0]; this.load[id] = run; run += 1; } else run = 0;
      }
    }
    if (b.broken) this.rownowaga(b);
    b.loadDirty = false;
  }
  // równowaga: gdy podpory zostały z jednej strony, ciężar góry dociska ich skraj, a poza podstawą budynek się przewraca.
  // Długie budynki liczone są odcinkami po kilka pól (przewracają się na bok). Wynik: b.pada = { ids, kx, kz } albo null
  rownowaga(b) {
    b.pada = null; if (b.ny < 3) return;
    const dlX = b.nx >= b.nz, dl = dlX ? b.nx : b.nz, sz = dlX ? b.nz : b.nx, zwarty = dl <= Math.max(7, sz + 3), krok = zwarty ? dl : 5;
    for (let s0 = 0; s0 < dl; s0 += krok) {
      const s1 = Math.min(dl, s0 + krok); let W = 0, mx = 0, mz = 0;
      for (let iy = b.ny - 1; iy >= 0; iy--) {
        let n = 0, cx = 0, cz = 0, wx = 0, wz = 0; const P = this._pp || (this._pp = []); P.length = 0;
        for (let i = s0; i < s1; i++) for (let j = 0; j < sz; j++) { const x = dlX ? i : j, z = dlX ? j : i, id = b.map[(iy * b.nz + z) * b.nx + x]; if (id >= 0 && this.st[id] === 0) { n++; cx += x; cz += z; P.push(id, x, z); } }
        if (W > 3 && n) {
          const ax = cx / n, az = cz / n, ex = zwarty || !dlX ? mx / W - ax : 0, ez = zwarty || dlX ? mz / W - az : 0, e = Math.hypot(ex, ez); let I = 0, naj = 0;
          for (let k = 0; k < P.length; k += 3) { const d = e > 1e-3 ? ((P[k + 1] - ax) * ex + (P[k + 2] - az) * ez) / e : 0; I += d * d + 0.08; if (d > naj) naj = d; }
          if (e > naj + 0.42 && W > 6) {
            const ids = []; for (let jy = iy + 1; jy < b.ny; jy++) for (let i = s0; i < s1; i++) for (let j = 0; j < sz; j++) { const x = dlX ? i : j, z = dlX ? j : i, id = b.map[(jy * b.nz + z) * b.nx + x]; if (id >= 0 && this.st[id] === 0) ids.push(id); }
            b.pada = { ids, kx: ex / e, kz: ez / e }; return;
          }
          if (e > 0.12) for (let k = 0; k < P.length; k += 3) { const d = ((P[k + 1] - ax) * ex + (P[k + 2] - az) * ez) / e, q = (W / n + W * e * d / I) * 0.92; if (q > this.load[P[k]]) this.load[P[k]] = q; }
        }
        W += n; mx += cx; mz += cz;
      }
    }
  }
  capacity(id) { const b = this.buildings[this.bld[id]]; return b.cap * Math.max(0, 1 - this.dmg[id] / this.hp[id]) ** 1.4; }

  update(dt, onDetach, oko) {
    if (this.miasto && oko) wybierz(this, oko, dt);
    for (const r of this.recent) r.t += dt;
    while (this.recent.length && this.recent[0].t > 2.5) this.recent.shift();
    let solved = 0;
    for (const b of this.buildings) {
      if (b.needSupport && solved < 6) {
        solved++; b.needSupport = false;
        const comps = this.solveSupport(b);
        for (const comp of comps) {
          if (comp.length <= 2) { for (const id of comp) this.breakChunk(id, new THREE.Vector3(0, -1, 0), 3, 'fall'); }
          else if (onDetach) onDetach(b, comp);
        }
        b.loadDirty = true;
      }
      if (b.loadDirty) {
        this.computeLoads(b);
        if (b.pada && onDetach) { const u = b.pada; b.pada = null; const k = this.swiat(b, u.kx, 0, u.kz); b.needSupport = true; onDetach(b, u.ids, k); if (this.onCreak) this.onCreak(new THREE.Vector3(b.sx, b.y0 + 4, b.sz), b); b.dirty = true; }
        for (let id = b.c0; id < b.c0 + b.n; id++) {
          if (this.st[id] !== 0) continue;
          // przeciążone, ale jeszcze stoi: pęka tynk i szyby
          if (b.broken && this.load[id] > this.capacity(id) * 0.72 && Math.random() < 0.2) for (let f = 0; f < 4; f++) { const p = this.panelOf[id * 5 + f]; if (p >= 0 && this.pSt[p] < 2) { if (this.pSt[p] === 0) { this.pSt[p] = 1; this.writePanel(p); } else if (Math.random() < 0.3) this.breakPanel(p, W_DOL); } }
          if (this.load[id] <= this.capacity(id) || this.failing.some((f) => f.id === id)) continue;
          this.failing.push({ id, t: 0.15 + Math.random() * 0.7 });
          if (this.onCreak) this.onCreak(new THREE.Vector3(this.cpos[id * 3], this.cpos[id * 3 + 1], this.cpos[id * 3 + 2]), b);
        }
      }
      if (b.dirty) this.refresh(b);
    }
    for (let i = this.failing.length - 1; i >= 0; i--) {
      const f = this.failing[i]; f.t -= dt;
      if (f.t > 0) continue;
      this.failing.splice(i, 1);
      if (this.st[f.id] !== 0) continue;
      const b = this.buildings[this.bld[f.id]];
      if (b.loadDirty) this.computeLoads(b);
      if (this.load[f.id] <= this.capacity(f.id)) continue;
      // zgniecenie: segment pęka, sąsiedzi dostają wstrząs
      this.breakChunk(f.id, new THREE.Vector3((Math.random() - 0.5) * 0.4, -1, (Math.random() - 0.5) * 0.4).normalize(), 3, 'load');
      if (this.onFail) this.onFail(f.id);
      const ix = this.cx[f.id], iy = this.cy[f.id], iz = this.cz[f.id];
      for (const [dx, dy, dz] of NB6) { const j = this.idAt(b, ix + dx, iy + dy, iz + dz); if (j >= 0 && this.st[j] === 0) this.impact(j, this.hp[j] * 0.18, this.swiat(b, dx, dy, dz), 'load'); }
    }
    this.rubbleT -= dt;
    if (this.rubbleDirty && this.rubbleT <= 0) { this.updateRubbleMesh(); this.rubbleT = 0.3; }
    this.flush();
  }
  stats() {
    let down = 0; for (const b of this.buildings) if (b.broken > b.n * 0.6) down++;
    return { down, total: this.buildings.length, pct: this.brokenChunks / this.totalChunks };
  }
}
export { TYPE_LIST };
