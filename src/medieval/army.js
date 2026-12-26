import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MW, MD, UNIT_K } from './world.js';
import { RUN_FRAMES, IDLE, KLEK, LEZY } from './knight.js';

const G = 9.81;
const K = UNIT_K;
export const SIDES = [
  { name: 'Niebiescy', color: new THREE.Color(0.45, 0.6, 1.0), css: '#7fa6ff', home: MD / 2 - 60, dir: -1 },
  { name: 'Czerwoni', color: new THREE.Color(1.0, 0.5, 0.42), css: '#ff8a72', home: -MD / 2 + 60, dir: 1 },
];
export const TYPES = {
  sword: { name: 'Miecznicy', letter: 'M', hp: 100, dmg: 22, reach: 2.1 * K, cd: 1.0, walk: 1.6 * K, run: 3.6 * K, cols: 7, n: 21, shield: true },
  spear: { name: 'Włócznicy', letter: 'W', hp: 100, dmg: 19, reach: 3.3 * K, cd: 1.25, walk: 1.5 * K, run: 3.2 * K, cols: 7, n: 21, firstStrike: 1.4 },
  bow: { name: 'Łucznicy', letter: 'Ł', hp: 70, dmg: 8, reach: 1.7 * K, cd: 1.4, walk: 1.7 * K, run: 3.8 * K, cols: 9, n: 18, range: 95, arrow: 34, reload: [3.2, 4.6] },
  // kawaleria: szarża w pędzie ×2, włócznicy zadają jej ×2,5
  cav: { name: 'Kawaleria', letter: 'K', hp: 160, dmg: 26, reach: 2.6 * K, cd: 1.1, walk: 2.6 * K, run: 7.5 * K, cols: 6, n: 12, charge: 2.4, barding: 0.5, spx: 2.4 * K, spz: 3.6 * K, mount: true },
  // katapulty: wolne, strzelają kamieniem z daleka po stromym torze, kamień rani wszystkich wokół miejsca upadku
  cat: { name: 'Katapulty', letter: 'C', hp: 260, dmg: 0, reach: 0, cd: 2, walk: 0.8 * K, run: 1.2 * K, cols: 3, n: 3, spx: 9 * K, spz: 9 * K, siege: true, range: 270, minRange: 45, reload: [9, 12.5], stone: 85, splash: 3.6 * K, armor: 0.3 },
};
const ANTI_CAV = 2.5;           // mnożnik obrażeń włóczni przeciw koniom
export const RIDER_EYE = 0.8;   // o ile wyżej siedzi jeździec (m)
export const ARROW_V = 62;
const MAX_LOFT = 0.7;           // maks. kąt strzału łucznika (rad), gdy płaski tor zasłaniają swoi
const SP = 1.7 * K;            // odstęp w szyku
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- modele (wymiary realne × K) ----------
const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);
const tint = (g, r, gg = r, b = r) => { g = nonIdx(g); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function bodyGeo(type) {
  const P = [
    tint(new THREE.BoxGeometry(0.18, 0.85, 0.2).translate(-0.12, 0.42, 0), 0.32, 0.28, 0.24),
    tint(new THREE.BoxGeometry(0.18, 0.85, 0.2).translate(0.12, 0.42, 0), 0.32, 0.28, 0.24),
    tint(new THREE.BoxGeometry(0.5, 0.62, 0.28).translate(0, 1.15, 0), 1),
    tint(new THREE.BoxGeometry(0.13, 0.55, 0.13).translate(-0.33, 1.15, 0.02), 1),
    tint(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.6, 0), 1, 0.85, 0.72),
    tint(new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.62, 0), 0.72, 0.74, 0.78),
  ];
  if (type === 'sword') P.push(tint(new THREE.BoxGeometry(0.08, 0.7, 0.55).translate(-0.42, 1.1, 0.12), 0.62, 0.45, 0.25));
  if (type === 'cav') return horseGeo();
  if (type === 'cat') return catapultGeo();
  return mergeGeometries(P).scale(K, K, K);
}
// koń + jeździec, przód w +Z
function horseGeo() {
  const br = [0.42, 0.28, 0.17], dk = [0.2, 0.14, 0.1];
  const P = [
    tint(new THREE.BoxGeometry(0.55, 0.62, 1.7).translate(0, 1.22, 0), ...br),
    tint(new THREE.BoxGeometry(0.6, 0.42, 1.25).translate(0, 1.1, -0.05), 1),                       // czaprak w barwach
    tint(new THREE.BoxGeometry(0.3, 0.8, 0.36).rotateX(0.62).translate(0, 1.68, 0.86), ...br),       // szyja
    tint(new THREE.BoxGeometry(0.26, 0.3, 0.62).rotateX(0.35).translate(0, 1.98, 1.18), ...br),      // łeb
    tint(new THREE.BoxGeometry(0.06, 0.5, 0.12).translate(0, 1.82, 0.78), ...dk),                    // grzywa
    tint(new THREE.BoxGeometry(0.1, 0.6, 0.12).rotateX(0.45).translate(0, 1.1, -0.98), ...dk),       // ogon
    tint(new THREE.BoxGeometry(0.66, 0.22, 0.34).translate(0, 1.62, -0.05), 0.3, 0.27, 0.24),        // nogi jeźdźca
    tint(new THREE.BoxGeometry(0.46, 0.62, 0.3).translate(0, 2.02, -0.05), 1),                       // tułów
    tint(new THREE.BoxGeometry(0.13, 0.52, 0.13).translate(-0.31, 2.0, 0.0), 1),                     // lewe ramię
    tint(new THREE.BoxGeometry(0.06, 0.6, 0.45).translate(-0.4, 1.95, 0.08), 0.62, 0.45, 0.25),      // tarcza
    tint(new THREE.SphereGeometry(0.14, 8, 6).translate(0, 2.47, -0.05), 1, 0.85, 0.72),
    tint(new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 2.49, -0.05), 0.72, 0.74, 0.78),
  ];
  for (const [x, z] of [[-0.18, 0.66], [0.18, 0.66], [-0.18, -0.64], [0.18, -0.64]]) P.push(tint(new THREE.BoxGeometry(0.14, 0.95, 0.15).translate(x, 0.47, z), ...br));
  return mergeGeometries(P).scale(K, K, K);
}
// katapulta (mangonel) na kołach, przód w +Z, oś ramienia na wys. 1,25 m
function catapultGeo() {
  const wd = [0.46, 0.33, 0.2], dk = [0.3, 0.22, 0.14];
  const P = [];
  for (const x of [-0.7, 0.7]) {
    P.push(tint(new THREE.BoxGeometry(0.22, 0.24, 4.2).translate(x, 0.6, 0), ...wd));                 // podłużnice
    P.push(tint(new THREE.BoxGeometry(0.18, 1.9, 0.2).translate(x, 1.35, 0.15), ...wd));              // słupy osi
    P.push(tint(new THREE.BoxGeometry(0.16, 2.1, 0.16).rotateX(-0.55).translate(x, 1.1, 0.85), ...dk)); // zastrzały
    for (const z of [-1.4, 1.4]) P.push(tint(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 12).rotateZ(Math.PI / 2).translate(x * 1.22, 0.48, z), ...dk));
  }
  P.push(tint(new THREE.BoxGeometry(1.6, 0.2, 0.22).translate(0, 0.6, 1.9), ...wd), tint(new THREE.BoxGeometry(1.6, 0.2, 0.22).translate(0, 0.6, -1.9), ...wd));
  P.push(tint(new THREE.BoxGeometry(1.62, 0.2, 0.22).translate(0, 2.2, 0.5), ...wd));                  // poprzeczka-ogranicznik
  P.push(tint(new THREE.CylinderGeometry(0.32, 0.32, 1.2, 10).rotateZ(Math.PI / 2).translate(0, 0.62, 0.15), 0.55, 0.5, 0.42)); // zwój lin
  P.push(tint(new THREE.BoxGeometry(1.2, 0.5, 0.06).translate(0, 1.0, -2.05), 1));                    // tarcza z barwami
  return mergeGeometries(P).scale(K, K, K);
}
// broń: pivot w barku (0.33, 1.4), oś obrotu X
function weaponGeo(type) {
  let P;
  if (type === 'sword') P = [tint(new THREE.BoxGeometry(0.05, 0.05, 0.85).translate(0, 0, 0.55), 0.85, 0.87, 0.9), tint(new THREE.BoxGeometry(0.22, 0.04, 0.04).translate(0, 0, 0.12), 0.4, 0.32, 0.2)];
  else if (type === 'spear') P = [tint(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 5).rotateX(Math.PI / 2).translate(0, 0, 0.8), 0.45, 0.33, 0.2), tint(new THREE.ConeGeometry(0.05, 0.25, 5).rotateX(Math.PI / 2).translate(0, 0, 2.2), 0.85, 0.87, 0.9)];
  else if (type === 'cat') P = [tint(new THREE.BoxGeometry(0.2, 0.2, 3.1).translate(0, 0, -1.45), 0.5, 0.36, 0.22), tint(new THREE.CylinderGeometry(0.36, 0.22, 0.28, 10).translate(0, 0.12, -2.95), 0.36, 0.27, 0.17)];
  else if (type === 'cav') P = [tint(new THREE.CylinderGeometry(0.035, 0.025, 3.4, 5).rotateX(Math.PI / 2).translate(0, 0, 1.0), 0.55, 0.4, 0.25), tint(new THREE.ConeGeometry(0.05, 0.3, 5).rotateX(Math.PI / 2).translate(0, 0, 2.85), 0.85, 0.87, 0.9), tint(new THREE.CylinderGeometry(0.09, 0.03, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0, -0.05), 0.75, 0.76, 0.8)];
  else P = [tint(new THREE.TorusGeometry(0.55, 0.02, 4, 12, Math.PI * 0.9).rotateZ(Math.PI / 2 - Math.PI * 0.45).rotateY(Math.PI / 2).translate(0, 0, 0.25), 0.45, 0.32, 0.18)];
  return mergeGeometries(P).scale(K, K, K);
}

// tarcza rycerska: wygięta, zwężona u dołu, ze stalowym obrzeżem i jasnym krzyżem (kolor strony mnoży pole tarczy)
function tarcza(K) {
  const N = 6, M = 7, W = 0.3, P = [], C = [], I = [];
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const v = j / M, u = i / N * 2 - 1, w = W * (v < 0.4 ? 1 : Math.sqrt(Math.max(0.02, 1 - ((v - 0.4) / 0.6) ** 2.1))), z = u * w;
    P.push(0.07 - 0.75 * z * z + (Math.abs(u) > 0.99 || !j ? 0.012 : 0), 0.4 - v * 0.84 - (j ? 0 : 0.03 * (1 - Math.abs(u))), z);
    const brzeg = Math.abs(u) > 0.99 || j === 0 || j === M, krzyz = Math.abs(u) < 0.01 || j === 2; C.push(...(brzeg ? [0.62, 0.62, 0.62] : krzyz ? [1.5, 1.5, 1.4] : [0.78, 0.78, 0.78]));
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.scale(K, K, K); g.computeVertexNormals(); return g;
}

const PROMIEN = {}; for (const t in TYPES) PROMIEN[t] = (TYPES[t].siege ? 2.2 : TYPES[t].mount ? 1.3 : 0.75) * K;
// do karty graficznej idzie tylko używana część tablicy, a nie zawsze całe setki wolnych miejsc
const wyslij = (m, n) => { for (const a of [m.instanceMatrix, m.instanceColor]) if (a && n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };

export class Army {
  constructor(field, parent, effects) {
    this.field = field; this.parent = parent; this.fx = effects;
    this.squads = []; this.soldiers = []; this.arrows = []; this.nextId = 1;
    this.meshes = {};
    for (const t of Object.keys(TYPES)) {
      const body = new THREE.InstancedMesh(bodyGeo(t), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 600);
      const weap = new THREE.InstancedMesh(weaponGeo(t), new THREE.MeshLambertMaterial({ vertexColors: true }), 600);
      for (const m of [body, weap]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; parent.add(m); }
      this.meshes[t] = { body, weap };
    }
    this.arrowMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 4).rotateX(Math.PI / 2).scale(K, K, K), new THREE.MeshBasicMaterial({ color: 0x3a2a1a }), 1500);
    this.arrowMesh.frustumCulled = false; this.arrowMesh.count = 0;
    parent.add(this.arrowMesh);
    this.stoneMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.33 * K, 0), new THREE.MeshLambertMaterial({ color: 0x8a8378, flatShading: true }), 200);
    this.stoneMesh.frustumCulled = false; this.stoneMesh.count = 0;
    parent.add(this.stoneMesh);
    // siatka 8 m: stała liczba komórek i te same tablice co klatkę (bez śmieci w pamięci)
    this.gw = Math.ceil(MW / 8) + 4; this.gh = Math.ceil(MD / 8) + 4; this.grid = Array.from({ length: this.gw * this.gh }, () => []); this.zajete = []; this.krok = 0; this.wersja = 0;
    this.zrobChoragwie(); this.dzielnik = 2;      // co ile kroków żołnierz „myśli” (między nimi idzie dalej w tę samą stronę)
    this.onPlayerHit = null; this.onDeath = null; this.onImpact = null; this.onLaunch = null;
    this.knight = null; this.lod = 'lo';
    this.time = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color(); this._up = new THREE.Vector3(0, 1, 0); this._x = new THREE.Vector3(1, 0, 0); this._v = new THREE.Vector3();
  }

  clear() { this.squads = []; this.soldiers = []; this.arrows = []; this.time = 0; }

  // ---------- oddziały ----------
  addSquad(side, type, x, z) {
    const T = TYPES[type], S = SIDES[side];
    if (x === undefined) {
      const mine = this.squads.filter((q) => q.side === side).length;
      x = ((mine % 5) - 2) * 70 + rnd(-8, 8);
      z = S.home - S.dir * (Math.floor(mine / 5) * -28) + (type === 'bow' ? -S.dir * -24 : 0);
    }
    const sq = { id: this.nextId++, side, type, ax: x, az: z, facing: side === 0 ? Math.PI : 0, order: null, soldiers: [], routed: false, routT: 0, aiT: 0, size0: T.n };
    for (let i = 0; i < T.n; i++) {
      const col = i % T.cols, row = Math.floor(i / T.cols);
      const s = { nr: i, momentum: 0, sq, side, type, slot: [(col - (T.cols - 1) / 2) * (T.spx || SP), -row * (T.spz || SP)], x: 0, z: 0, yaw: sq.facing, hp: T.hp, state: 'alive', t: 0, cd: rnd(0, 1.5), anim: 0, target: null, look: Math.random() * 0.5, vx: 0, vz: 0, fall: new THREE.Vector3(1, 0, 0), phase: Math.random() * 6 };
      const p = this.slotPos(sq, s);
      s.x = p[0]; s.z = p[1];
      sq.soldiers.push(s); this.soldiers.push(s);
    }
    this.squads.push(sq);
    return sq;
  }

  // chorągwie: wszystkie drzewca jednym poleceniem, wszystkie płótna drugim; znaki są w jednym obrazku (5 rodzajów wojska × 2 strony)
  zrobChoragwie() {
    const T = Object.keys(TYPES), cv = document.createElement('canvas'); cv.width = 64 * T.length; cv.height = 128; const c = cv.getContext('2d'), en = window.Jezyk?.jezyk === 'en'; c.textAlign = 'center';
    SIDES.forEach((S, k) => T.forEach((t, i) => { c.fillStyle = S.css; c.fillRect(i * 64, k * 64, 64, 64); c.fillStyle = '#fff'; c.font = 'bold 44px system-ui, sans-serif'; c.fillText(en ? { sword: 'S', spear: 'P', bow: 'A', cav: 'C', cat: 'T' }[t] : TYPES[t].letter, i * 64 + 32, k * 64 + 48); }));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const ILE = 64, mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 znak;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (vMapUv + znak) * vec2(${(1 / T.length).toFixed(4)}, 0.5);`); };
    const fg = new THREE.PlaneGeometry(1.4 * K, 1.1 * K).translate(0.7 * K, 3.6 * K, 0), zn = new THREE.InstancedBufferAttribute(new Float32Array(ILE * 2), 2); fg.setAttribute('znak', zn);
    const drzewce = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06 * K, 0.06 * K, 4.2 * K, 5).translate(0, 2.1 * K, 0), new THREE.MeshLambertMaterial({ color: 0x4a3a28 }), ILE), plotno = new THREE.InstancedMesh(fg, mat, ILE);
    for (const m of [drzewce, plotno]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.parent.add(m); }
    this.chor = { drzewce, plotno, zn, T, ILE };
  }

  slotPos(sq, s) {
    const c = Math.cos(sq.facing), sn = Math.sin(sq.facing);
    // przód szyku = kierunek facing (wektor sin, cos); kolumny w poprzek
    const [ox, oz] = s.slot;
    return [sq.ax + ox * c + oz * sn, sq.az - ox * sn + oz * c];
  }

  // żywi w oddziale: lista liczona na nowo dopiero, gdy ktoś zginie albo zmieni się skład (nie zmieniać jej poza tym miejscem)
  alive(sq) { if (sq._zw !== this.wersja || sq._zs !== sq.soldiers) { sq._zw = this.wersja; sq._zs = sq.soldiers; sq._zywi = sq.soldiers.filter((s) => s.state === 'alive'); } return sq._zywi; }
  center(sq) {
    const a = this.alive(sq);
    if (!a.length) return [sq.ax, sq.az];
    let x = 0, z = 0; for (const s of a) { x += s.x; z += s.z; }
    return [x / a.length, z / a.length];
  }
  sideAlive(side) { let n = 0; for (const s of this.soldiers) if (s.side === side && s.state === 'alive') n++; return n; }

  order(sq, o) { sq.order = o; sq.routed = false; }

  // ---------- siatka przestrzenna ----------
  buildGrid() {
    for (const a of this.zajete) a.length = 0; this.zajete.length = 0;
    for (const s of this.soldiers) {
      if (s.state !== 'alive') continue;
      const a = this.grid[this.kom(s.z, MD, this.gh) * this.gw + this.kom(s.x, MW, this.gw)]; if (!a.length) this.zajete.push(a); a.push(s);
    }
  }
  kom(v, dl, n) { const i = Math.floor((v + dl / 2) / 8) + 2; return i < 0 ? 0 : i >= n ? n - 1 : i; }
  near(x, z, r, fn) {
    const i0 = this.kom(x - r, MW, this.gw), i1 = this.kom(x + r, MW, this.gw), j0 = this.kom(z - r, MD, this.gh), j1 = this.kom(z + r, MD, this.gh);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = this.grid[j * this.gw + i]; for (let k = 0; k < a.length; k++) fn(a[k]); }
  }
  friendNear(x, z, side, r) {
    let f = false;
    this.near(x, z, r, (o) => { if (!f && o.side === side && o.state === 'alive' && Math.hypot(o.x - x, o.z - z) < r) f = true; });
    return f;
  }
  nearestEnemy(s, r) {
    let best = null, bd = r * r; const x = s.x, z = s.z, i0 = this.kom(x - r, MW, this.gw), i1 = this.kom(x + r, MW, this.gw), j0 = this.kom(z - r, MD, this.gh), j1 = this.kom(z + r, MD, this.gh);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = this.grid[j * this.gw + i]; for (let k = 0; k < a.length; k++) { const o = a[k]; if (o.side === s.side) continue; const dx = o.x - x, dz = o.z - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = o; } } }
    return best;
  }

  // ---------- AI oddziałów ----------
  squadAI(sq, dt, auto) {
    const T = TYPES[sq.type], alive = this.alive(sq);
    if (!alive.length) return;
    // morale: duże straty -> ucieczka
    if (!T.siege && !sq.routed && alive.length < sq.size0 * 0.33 && this.enemyNear(sq, 25)) { sq.routed = true; sq.routT = 12; sq.order = null; this.onUcieczka?.(sq, ...this.center(sq)); }
    if (sq.routed) {
      sq.withdraw = 0;
      sq.routT -= dt;
      const S = SIDES[sq.side];
      const [cx, cz] = this.center(sq);
      sq.ax = cx; sq.az = cz + (S.home - cz > 0 ? 1 : -1) * T.run * dt * 3;
      if (sq.routT <= 0) { sq.routed = false; sq.size0 = alive.length; sq.ax = cx; sq.az = cz; }
      return;
    }
    let o = sq.order;
    // samoobrona: oddział bez rozkazu atakuje wroga, który podszedł blisko
    const idle = !o || (o.type === 'move' && (o.reached || Math.hypot(o.x - sq.ax, o.z - sq.az) < 3));
    if (idle && !auto && this.enemyNear(sq, 35)) { const t = this.nearestSquad(sq); if (t) o = sq.order = { type: 'attack', squad: t, auto: true }; }
    if (o && o.type === 'attack' && this.alive(o.squad).length === 0) o = sq.order = null;
    if (!o && auto) {
      sq.aiT -= dt;
      if (sq.aiT <= 0 || !o) {
        sq.aiT = 2;
        const t = this.nearestSquad(sq);
        o = sq.order = t ? { type: 'attack', squad: t, auto: true } : null;
      }
    }
    if (!o) return;
    let tx = sq.ax, tz = sq.az, wantFacing = sq.facing, speed = T.walk;
    if (o.type === 'move') { tx = o.x; tz = o.z; if (o.run) speed = T.run; if (o.facing !== undefined && Math.hypot(tx - sq.ax, tz - sq.az) < 2) wantFacing = o.facing; }
    else if (o.type === 'attack') {
      const [ex, ez] = this.center(o.squad);
      const d = Math.hypot(ex - sq.ax, ez - sq.az);
      if (T.range) { const near = T.minRange ? T.minRange + 15 : 30; if (d > T.range * 0.85) { tx = ex; tz = ez; } else if (d < near) { tx = sq.ax - (ex - sq.ax) / d * 20; tz = sq.az - (ez - sq.az) / d * 20; } }
      else { tx = ex; tz = ez; if (d < (T.mount ? 130 : 40) || o.run) speed = T.run; if (speed === T.run && d > 14 && d < 150 && !(this.time < sq.okrzykT)) { sq.okrzykT = this.time + 28; this.onSzarza?.(sq, sq.ax, sq.az); } }
      wantFacing = Math.atan2(ex - sq.ax, ez - sq.az);
      // jazda: po kilku sekundach zwarcia odskakuje i szarżuje ponownie
      if (T.mount) {
        if (sq.withdraw > 0) {
          sq.withdraw -= dt;
          tx = sq.ax - (ex - sq.ax) / (d || 1) * 40; tz = sq.az - (ez - sq.az) / (d || 1) * 40; speed = T.run;
          wantFacing = Math.atan2(tx - sq.ax, tz - sq.az);
        } else if (d < 12) { sq.melee = (sq.melee || 0) + dt; if (sq.melee > 7) { sq.melee = 0; sq.withdraw = 5; } }
      }
    } else if (o.type === 'follow' && o.soldier) {
      const p = o.soldier;
      tx = p.x - Math.sin(p.yaw) * 6; tz = p.z - Math.cos(p.yaw) * 6;
      if (Math.hypot(tx - sq.ax, tz - sq.az) > 12) speed = T.run;
      wantFacing = p.yaw;
    }
    const dx = tx - sq.ax, dz = tz - sq.az, d = Math.hypot(dx, dz);
    if (d > 1) {
      const step = Math.min(d, speed * dt * (this.field.water(sq.ax, sq.az) ? 0.4 : 1));
      sq.ax += (dx / d) * step; sq.az += (dz / d) * step;
      if (o.type === 'move' && d > 3) wantFacing = Math.atan2(dx, dz);
    } else if (o.type === 'move' && !o.reached) { o.reached = true; }
    sq.facing += wrap(wantFacing - sq.facing) * Math.min(1, dt * 1.5);
    sq.ax = Math.max(-MW / 2 + 5, Math.min(MW / 2 - 5, sq.ax)); sq.az = Math.max(-MD / 2 + 5, Math.min(MD / 2 - 5, sq.az));
  }
  enemyNear(sq, r) { const [x, z] = this.center(sq); let f = false; this.near(x, z, r, (o) => { if (o.side !== sq.side) f = true; }); return f; }
  nearestSquad(sq) {
    let best = null, bd = Infinity;
    const [x, z] = this.center(sq);
    for (const o of this.squads) {
      if (o.side === sq.side || !this.alive(o).length) continue;
      const [ox, oz] = this.center(o), d = Math.hypot(ox - x, oz - z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // ---------- żołnierze ----------
  soldierAI(s, dt) {
    const sq = s.sq, T = TYPES[s.type];
    s.look -= dt; s.cd -= dt; s.anim = Math.max(0, s.anim - dt * 2.5); if (s.ak && (s.ak.t += dt) >= s.ak.dl) s.ak = null;
    const o = sq.order;
    const engaged = o && o.type === 'attack' && !sq.routed;
    if (s.look <= 0) {
      s.look = 0.3 + Math.random() * 0.3;
      const r = sq.routed || sq.withdraw > 0 || T.siege ? 0 : s.type === 'bow' ? 6 : engaged ? (T.mount ? 22 : 16) : 7;
      s.target = r ? this.nearestEnemy(s, r) : null;
    }
    if (s.target && (s.target.state !== 'alive' || sq.withdraw > 0)) s.target = null;
    let gx, gz, speed = T.walk * 1.4;
    if (s.target) {
      const t = s.target, d = Math.hypot(t.x - s.x, t.z - s.z);
      s.yaw += wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.yaw) * Math.min(1, dt * 8);
      if (d > T.reach * 0.85) { gx = t.x - (t.x - s.x) / d * T.reach * 0.7; gz = t.z - (t.z - s.z) / d * T.reach * 0.7; speed = T.run; }
      else { gx = s.x; gz = s.z; }
      if (d <= T.reach && s.cd <= 0) {
        s.cd = T.cd * rnd(0.85, 1.2); s.anim = 1; this.cios(s);
        const charging = T.charge && s.momentum > 0.35, trafil = charging || Math.random() < 0.68;
        this.onCios?.(s, t, trafil, charging); if (!trafil && t.type === 'sword' && !t.ak) t.ak = { k: 'c_blok', t: 0.05, dl: 0.75 };
        if (trafil) {
          let dmg = T.dmg * rnd(0.8, 1.2);
          if (T.firstStrike && t.type !== 'spear' && d > TYPES[t.type].reach) dmg *= T.firstStrike;
          if (s.type === 'spear' && TYPES[t.type].mount) dmg *= ANTI_CAV;
          if (charging) { dmg *= T.charge; s.momentum = 0; this.charges = (this.charges || 0) + 1; }
          this.damage(t, dmg, s);
        }
      }
    } else {
      const p = this.slotPos(sq, s);
      gx = p[0]; gz = p[1];
      // łucznik, któremu swoi zasłaniają płaski tor, odsuwa się w bok
      if (s.dodge) { s.dodgeT -= dt; if (s.dodgeT <= 0) s.dodge = 0; gx += Math.cos(sq.facing) * s.dodge; gz -= Math.sin(sq.facing) * s.dodge; }
      if (sq.routed) speed = T.run;
      else if (Math.hypot(gx - s.x, gz - s.z) > (o && o.run ? 1.2 : 6)) speed = T.run;
      // łucznicy strzelają do celu oddziału
      if (s.type === 'bow' && o && o.type === 'attack' && s.cd <= 0 && !sq.routed) {
        const tgts = this.alive(o.squad);
        if (tgts.length) {
          // cel bez swoich tuż obok (nie strzela w kłębowisko)
          let t = null;
          for (let k = 0; k < 5 && !t; k++) { const c = tgts[(Math.random() * tgts.length) | 0]; if (!this.friendNear(c.x, c.z, s.side, 2.6 * K)) t = c; }
          const d = t ? Math.hypot(t.x - s.x, t.z - s.z) : Infinity;
          if (!t) s.cd = 0.5;
          else if (d < T.range) {
            if (this.szukaTor <= 0) s.cd = 0.01;      // najwyżej jedno szukanie toru na krok: salwa rozkłada się na kilka klatek zamiast zatrzymać obraz
            else if (this.szukaTor--, this.shootArrow(s, t)) { s.cd = rnd(...T.reload); s.anim = 1; }
            else { s.cd = 0.6; if (!s.dodge) { s.dodge = (Math.random() < 0.5 ? -1 : 1) * rnd(1.2, 2.6) * K; s.dodgeT = rnd(3, 6); } }
          }
        }
      }
      // katapulta: kamień w losowego żołnierza celu
      s.shotT = (s.shotT ?? 99) + dt;
      if (T.siege && o && o.type === 'attack' && s.cd <= 0) {
        let tgts = this.alive(o.squad).filter((c) => !this.friendNear(c.x, c.z, s.side, T.splash + 0.04 * Math.hypot(c.x - s.x, c.z - s.z) + 3));
        if (!tgts.length) tgts = this.soldiers.filter((c) => c.side !== s.side && c.state === 'alive' && Math.abs(wrap(Math.atan2(c.x - s.x, c.z - s.z) - s.yaw)) < 0.25 && !this.friendNear(c.x, c.z, s.side, T.splash + 0.04 * Math.hypot(c.x - s.x, c.z - s.z) + 3));
        if (!tgts.length) s.cd = 1;
        else {
          const t = tgts[(Math.random() * tgts.length) | 0];
          const d = Math.hypot(t.x - s.x, t.z - s.z);
          if (d < T.range && d > T.minRange && Math.abs(wrap(Math.atan2(t.x - s.x, t.z - s.z) - s.yaw)) < 0.25) { s.cd = rnd(...T.reload); s.shotT = 0; this.launchStone(s, t); }
          else s.cd = 0.4;
        }
      }
      if (T.siege && o && o.type === 'attack') { const [ex, ez] = this.center(o.squad); s.aimYaw = Math.atan2(ex - s.x, ez - s.z); }
      else s.aimYaw = undefined;
    }
    const dx = gx - s.x, dz = gz - s.z, d = Math.hypot(dx, dz);
    let vx = 0, vz = 0;
    if (d > 0.3) {
      const sp = Math.min(d / dt, speed * (this.field.water(s.x, s.z) ? 0.45 : 1));
      vx = (dx / d) * sp; vz = (dz / d) * sp;
      if (!s.target) s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * Math.min(1, dt * (T.siege ? 1.5 : 6));
    } else if (!s.target) s.yaw += wrap((s.aimYaw ?? sq.facing) - s.yaw) * Math.min(1, dt * (T.siege ? 1 : 3));
    // rozpychanie
    {
      let px = 0, pz = 0; const rs = PROMIEN[s.type], sx = s.x, sz = s.z, R = 2.2 * K, i0 = this.kom(sx - R, MW, this.gw), i1 = this.kom(sx + R, MW, this.gw), j0 = this.kom(sz - R, MD, this.gh), j1 = this.kom(sz + R, MD, this.gh);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = this.grid[j * this.gw + i]; for (let k = 0; k < a.length; k++) {
        const o2 = a[k], ox = sx - o2.x, oz = sz - o2.z, q = ox * ox + oz * oz, r2 = PROMIEN[o2.type], r = r2 > rs ? r2 : rs; if (q >= r * r || q < 1e-8 || o2 === s) continue;
        const dd = Math.sqrt(q), f = (r - dd) / dd * 3; px += ox * f; pz += oz * f;
      } }
      s.px = px; s.pz = pz;
    }
    vx += s.px; vz += s.pz;
    s.vx = vx; s.vz = vz;
  }
  // ruch w każdym kroku, także gdy żołnierz akurat nie „myśli”
  idzie(s, dt) {
    const T = TYPES[s.type], vx = s.vx, vz = s.vz;
    if (T.charge) s.momentum = Math.hypot(vx, vz) > T.run * 0.6 ? 1 : Math.max(0, s.momentum - dt * 1.2);
    s.x += vx * dt; s.z += vz * dt;
    s.x = Math.max(-MW / 2 + 1, Math.min(MW / 2 - 1, s.x)); s.z = Math.max(-MD / 2 + 1, Math.min(MD / 2 - 1, s.z));
    this.field.odepchnij(s);
    s.phase += Math.hypot(vx, vz) * dt * (T.mount ? 0.9 : 2);
  }

  // jak ginie: zależnie od tego, skąd i czym dostał, czy biegł i czy siedział na koniu
  smierc(t, od, rodzaj) {
    const kon = TYPES[t.type].mount, v = Math.hypot(t.vx, t.vz) / K, dx = t.x - (od?.x ?? t.x), dz = t.z - (od?.z ?? t.z), d = Math.hypot(dx, dz) || 1, kx = d > 0.01 && od ? dx / d : Math.sin(t.yaw), kz = d > 0.01 && od ? dz / d : Math.cos(t.yaw);
    const m = t.smierc = { klip: 'zgon_tyl', dyaw: 0, vx: 0, vz: 0, vy: 0, y: 0, dl: 0.9, rusza: Math.random() < 0.3, z: [t._k, t._t], n: null }, szarza = od && TYPES[od.type]?.charge && Math.hypot(od.vx, od.vz) > TYPES[od.type].run * 0.45;
    // kierunek uderzenia względem postaci: przód klatki dostał → pada w tył
    const doPrz = kx * Math.sin(t.yaw) + kz * Math.cos(t.yaw), r = Math.random(); let k;
    if (rodzaj === 'kamien' || szarza) { k = doPrz > 0.2 ? 'przod' : 'tyl'; const s = (rodzaj === 'kamien' ? rnd(1.4, 2.8) : rnd(1.4, 2.8)) * K; m.vx = kx * s; m.vz = kz * s; m.vy = (rodzaj === 'kamien' ? rnd(1.8, 3) : rnd(1.4, 2.4)) * K; m.y = 0.01; }
    else if (v > 2.2 && !kon && r < 0.75) { k = 'przod'; m.vx = t.vx * 0.55; m.vz = t.vz * 0.55; }
    else if (rodzaj === 'strzala') k = r < 0.34 ? 'kolana' : r < 0.62 ? 'osun' : r < 0.85 ? 'tyl' : 'bok';
    else k = doPrz > 0.45 ? (r < 0.6 ? 'przod' : 'kolana') : doPrz < -0.45 ? (r < 0.42 ? 'tyl' : r < 0.62 ? 'kolana' : r < 0.82 ? 'osun' : 'bok') : r < 0.75 ? 'bok' : 'kolana';
    m.klip = 'zgon_' + k; m.dl = { tyl: 1.3, przod: 1.5, bok: 1.5, kolana: 2.1, osun: 2.4 }[k] * rnd(0.9, 1.15);
    // ciało dokręca się tak, by padać w stronę, w którą pchnął je cios
    if (k === 'tyl' || k === 'przod' || k === 'bok') m.dyaw = wrap(Math.atan2(kx, kz) - (k === 'tyl' ? Math.PI : k === 'bok' ? Math.PI / 2 : 0) - t.yaw) * (k === 'przod' && v > 2.2 ? 0 : 0.8);
    if (Math.abs(m.dyaw) > 1.6) m.dyaw = Math.sign(m.dyaw) * 1.6;
    if (kon) {
      m.pedzi = v; m.konZyje = rodzaj !== 'kamien' && Math.random() < 0.42; m.kon = v > 3 ? 'zgon_bieg' : 'zgon_deba'; m.konDl = v > 3 ? 1.5 : 2; m.klip = 'zgon_' + (Math.random() < 0.5 ? 'tyl' : 'bok'); m.dl = 1.4; m.strona = Math.random() < 0.5 ? -1 : 1; m.dyaw = -m.strona * 0.5;
      m.h = { x: t.x, z: t.z, yaw: t.yaw, v: Math.max(v, 1) * K, faza: t.phase, cel: t.yaw + (Math.random() - 0.5) * 2.2, dalej: 1 }; const s = Math.min(v, 6) * K * 0.55; m.vx = Math.sin(t.yaw) * s; m.vz = Math.cos(t.yaw) * s; m.vy = 1.2 * K; m.y = 0.75 * K;
    }
  }
  umiera(s, dt) {
    const m = s.smierc; if (!m || s.t > 20) return; const F = this.field;
    if (m.y > 0) { m.vy -= G * K * 0.8 * dt; m.y += m.vy * dt; if (m.y <= 0) { m.y = 0; m.vx *= 0.35; m.vz *= 0.35; } } else { const q = Math.exp(-dt * 4); m.vx *= q; m.vz *= q; }
    if (Math.abs(m.vx) + Math.abs(m.vz) > 0.05) { s.x = Math.max(-MW / 2 + 2, Math.min(MW / 2 - 2, s.x + m.vx * dt)); s.z = Math.max(-MD / 2 + 2, Math.min(MD / 2 - 2, s.z + m.vz * dt)); m.n = null; }
    if (!m.upadl && s.t > m.dl * 0.62 && m.y <= 0) { m.upadl = true; this.onUpadek?.(s); for (let k = 0; k < (TYPES[s.type].mount ? 6 : 3); k++) this.fx.smoke.spawn({ p: new THREE.Vector3(s.x + rnd(-1, 1), F.heightAt(s.x, s.z) + 0.15, s.z + rnd(-1, 1)), v: new THREE.Vector3(rnd(-1.2, 1.2), rnd(0.2, 0.7), rnd(-1.2, 1.2)), life: rnd(0.6, 1.2), s0: 0.15, s1: rnd(0.4, 0.75), c0: 0x9a8a68, c1: 0xb8ac8c, a: 0.5, drag: 0.4 }); }
    const h = m.h; if (!h || !h.dalej) return;
    if (m.konZyje) {      // spłoszony koń bez jeźdźca ucieka z pola
      h.v += (TYPES.cav.run * 0.95 - h.v) * Math.min(1, dt * 1.5); h.yaw += wrap(h.cel - h.yaw) * Math.min(1, dt * 1.2); if (Math.random() < dt * 0.25) h.cel += rnd(-0.7, 0.7);
      if (F.heightAt(h.x + Math.sin(h.yaw) * 9, h.z + Math.cos(h.yaw) * 9) < 0.3) h.cel += 2 * dt * 3; h.x += Math.sin(h.yaw) * h.v * dt; h.z += Math.cos(h.yaw) * h.v * dt; h.faza += h.v * dt * 0.9; if (!F.inside(h.x, h.z)) h.dalej = 0;
    } else { h.v *= Math.exp(-dt * 2.6); h.x = Math.max(-MW / 2 + 3, Math.min(MW / 2 - 3, h.x + Math.sin(h.yaw) * h.v * dt)); h.z = Math.max(-MD / 2 + 3, Math.min(MD / 2 - 3, h.z + Math.cos(h.yaw) * h.v * dt)); if (h.v < 0.05) h.dalej = 0; }
  }
  // ciało kładzie się zgodnie ze zboczem; a: 0 stoi, 1 leży
  stok(x, z, a, q) {
    const F = this.field, e = 1.2, n = (this._n ??= new THREE.Vector3()).set(F.heightAt(x - e, z) - F.heightAt(x + e, z), 2 * e, F.heightAt(x, z - e) - F.heightAt(x, z + e)).normalize(); this._q3 ??= new THREE.Quaternion(); this._q4 ??= new THREE.Quaternion();
    return q.premultiply(this._q3.setFromUnitVectors(this._up, n).slerp(this._q4.identity(), 1 - a));
  }

  // rodzaj ciosu z bliska: różne cięcia, pchnięcie, uderzenie tarczą, kopnięcie (ruchy z src/character/walka.js)
  cios(s) {
    if (TYPES[s.type].mount || s.type === 'bow' && !this.modele) return; const q = Math.random();
    const k = s.type === 'sword' ? (q < 0.24 ? 'c_gora' : q < 0.44 ? 'c_bok' : q < 0.62 ? 'c_lewe' : q < 0.76 ? 'c_pchn' : q < 0.88 ? 'c_tarcza' : 'c_kop') : s.type === 'spear' ? (q < 0.82 ? 'w_atak' : 'w_kop') : q < 0.6 ? 'piesci' : 'kop';
    s.ak = { k, t: 0.12, dl: k === 'w_atak' ? 0.6 : 0.85 };
  }
  damage(t, dmg, from, rodzaj) {
    if (t.state !== 'alive') return;
    t.hp -= dmg;
    if (t.hp > 0 && !TYPES[t.type].mount && !(t.ak && t.ak.t < 0.45) && dmg > 6) t.ak = t.type === 'spear' ? { k: 'w_traf', t: 0, dl: 0.7 } : { k: dmg > 45 ? 'zatocz' : Math.random() < 0.5 ? 'traf_glowa' : 'traf_brzuch', t: 0, dl: dmg > 45 ? 1.2 : 0.65 };
    if (from && from.isPlayer && t.side !== from.side && this.onPlayerDealt) this.onPlayerDealt(t, dmg, t.hp <= 0);
    if (t.isPlayer && this.onPlayerHit) this.onPlayerHit(dmg, from);
    if (t.hp <= 0) {
      t.state = 'dead'; t.t = 0; this.wersja++; this.smierc(t, from, rodzaj);
      const dx = t.x - (from?.x ?? t.x), dz = t.z - (from?.z ?? t.z), d = Math.hypot(dx, dz) || 1;
      t.fall.set(dx / d, 0, dz / d);
for (let k = 0; k < 7; k++) this.fx.smoke.spawn({ p: new THREE.Vector3(t.x + rnd(-0.2, 0.2), this.field.heightAt(t.x, t.z) + rnd(1.6, 2.1), t.z + rnd(-0.2, 0.2)), v: new THREE.Vector3((dx / d) * rnd(0.5, 3) + rnd(-1, 1), rnd(0.5, 2.6), (dz / d) * rnd(0.5, 3) + rnd(-1, 1)), life: rnd(0.35, 0.7), s0: rnd(0.05, 0.12), s1: rnd(0.08, 0.2), c0: 0x7a1410, c1: 0x4a1410, drag: 0.7, g: 9 });
      if (this.onDeath) this.onDeath(t);
    }
  }

  // ---------- strzały ----------
  // prędkość startowa dla kąta el (rad); null gdy nie da się dorzucić prędkością ≤ vmax
  velForAngle(from, to, el, vmax) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(1, Math.hypot(dx, dz)), h = to.y - from.y;
    const den = 2 * Math.cos(el) ** 2 * (d * Math.tan(el) - h);
    if (den <= 0) return null;
    const v = Math.sqrt((G * d * d) / den);
    if (v > vmax) return null;
    const c = Math.cos(el);
    return { v: new THREE.Vector3((dx / d) * c * v, Math.sin(el) * v, (dz / d) * c * v), T: d / (v * c) };
  }
  // najniższy kąt przy pełnej sile naciągu
  lowAngle(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(1, Math.hypot(dx, dz)), h = to.y - from.y, v2 = ARROW_V * ARROW_V;
    const disc = v2 * v2 - G * (G * d * d + 2 * h * v2);
    return disc < 0 ? null : Math.atan((v2 - Math.sqrt(disc)) / (G * d));
  }
  // czy tor strzału omija swoich (próbki co ~1 m aż do celu)
  pathClear(s, from, v, T) {
    const F = this.field, n = Math.ceil(T * v.length() / (0.9 * K));
    for (let k = 1; k < n; k++) {
      const t = (k / n) * T, x = from.x + v.x * t, z = from.z + v.z * t, y = from.y + v.y * t - 0.5 * G * t * t;
      if (Math.hypot(x - from.x, z - from.z) < 0.5 * K) continue;
      if (y - F.heightAt(x, z) > 3.2 * K) continue;   // wysoko nad głowami
      let blocked = false;
      this.near(x, z, 2.4 * K, (o) => {
        if (blocked || o === s || o.side !== s.side || o.state !== 'alive') return;
        const tp = TYPES[o.type], r = (tp.siege ? 1.8 : tp.mount ? 1.25 : 0.8) * K, top = (tp.siege ? 2.6 : tp.mount ? 2.9 : 2.0) * K;
        if (Math.hypot(o.x - x, o.z - z) < r && y < F.heightAt(o.x, o.z) + top) blocked = true;
      });
      if (blocked) return false;
    }
    return true;
  }
  // strzał jak najpłaściej, ale ponad głowami swoich; false = brak czystego toru
  shootArrow(s, t) {
    const F = this.field;
    const from = new THREE.Vector3(s.x, F.heightAt(s.x, s.z) + 1.5 * K, s.z);
    let to = new THREE.Vector3(t.x, F.heightAt(t.x, t.z) + 1.0 * K, t.z);
    let el0 = this.lowAngle(from, to);
    if (el0 === null) return false;
    const first = this.velForAngle(from, to, el0 + 1e-4, ARROW_V * 1.001);
    if (first) to = new THREE.Vector3(t.x + t.vx * first.T, to.y, t.z + t.vz * first.T);
    el0 = this.lowAngle(from, to);
    if (el0 === null) return false;
    let sol = null;
    for (let el = el0 + 1e-4; el <= MAX_LOFT; el += 0.045) {
      const c = this.velForAngle(from, to, el, ARROW_V * 1.001);
      if (c && this.pathClear(s, from, c.v, c.T)) { sol = c; break; }
    }
    if (!sol) return false;
    const spread = 0.015;
    sol.v.applyAxisAngle(this._up, rnd(-spread, spread)).multiplyScalar(rnd(0.99, 1.01));
    this.fire(from, sol.v, s.side, s); this.onLuk?.(s);
    return true;
  }
  launchStone(s, t) {
    const F = this.field, T = TYPES[s.type];
    const from = new THREE.Vector3(s.x + Math.sin(s.yaw) * 0.6 * K, F.heightAt(s.x, s.z) + 3.6 * K, s.z + Math.cos(s.yaw) * 0.6 * K);
    const d = Math.hypot(t.x - s.x, t.z - s.z), err = 0.03 * d + 2;
    const to = new THREE.Vector3(t.x + rnd(-err, err), 0, t.z + rnd(-err, err));
    to.y = F.heightAt(to.x, to.z);
    const sol = this.velForAngle(from, to, 0.75, 200);
    if (!sol) return;
    this.arrows.push({ pos: from, vel: sol.v, side: s.side, shooter: s, t: 0, stuck: false, stone: true, spin: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize() });
    if (this.onLaunch) this.onLaunch(from);
  }
  stoneImpact(a) {
    const F = this.field, R = TYPES.cat.splash;
    this.near(a.pos.x, a.pos.z, R, (o) => {
      if (o.state !== 'alive') return;
      const d = Math.hypot(o.x - a.pos.x, o.z - a.pos.z);
      if (d > R) return;
      let dmg = TYPES.cat.stone * (1 - d / R * 0.7) * rnd(0.8, 1.2);
      if (TYPES[o.type].armor) dmg *= 0.6;
      this.damage(o, dmg, { x: a.pos.x, z: a.pos.z, side: a.side }, 'kamien');
    });
    for (let k = 0; k < 14; k++) this.fx.smoke.spawn({ p: a.pos.clone().add(new THREE.Vector3(rnd(-1, 1), 0.3, rnd(-1, 1))), v: new THREE.Vector3(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)), life: rnd(1.2, 2.4), s0: 0.6, s1: 2.4, c0: 0x6a5a44, c1: 0xa89a82, drag: 0.35, g: 2 });
    if (this.onImpact) this.onImpact(a.pos);
  }
  fire(from, vel, side, shooter) { this.arrows.push({ pos: from.clone(), vel: vel.clone(), side, shooter, t: 0, stuck: false }); }

  updateArrows(dt) {
    const F = this.field;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.t += dt;
      if (a.stuck) { if (a.t > 10) this.arrows.splice(i, 1); continue; }
      // lot w pod-krokach po ~0,5 m, żeby strzała nie "przeskoczyła" żołnierza
      const n = Math.max(1, Math.ceil((a.vel.length() * dt) / 0.5)), h = dt / n;
      let done = false;
      for (let k = 0; k < n && !done; k++) {
        a.vel.y -= G * h;
        a.pos.addScaledVector(a.vel, h);
        let hit = null;
        this.near(a.pos.x, a.pos.z, 1.2 * K, (s) => {
          if (hit || s === a.shooter || s.state !== 'alive' || (s.side === a.side && a.t < 0.08)) return;
          const sy = F.heightAt(s.x, s.z), m = TYPES[s.type].mount;
          const sg = TYPES[s.type].siege;
          if (Math.hypot(s.x - a.pos.x, s.z - a.pos.z) < (sg ? 1.6 : m ? 1.05 : 0.6) * K && a.pos.y > sy && a.pos.y < sy + (sg ? 2.4 : m ? 2.7 : 1.8) * K) hit = s;
        });
        if (hit && a.stone) hit = null;      // kamień rani dopiero przy upadku
        if (hit) {
          let dmg = TYPES.bow.arrow * rnd(0.8, 1.2);
          // tarcza: strzała z przodu dużo słabsza
          if (TYPES[hit.type].barding) dmg *= TYPES[hit.type].barding;
          if (TYPES[hit.type].armor) dmg *= TYPES[hit.type].armor;
          let wTarcze = false; if (TYPES[hit.type].shield) { const f = Math.sin(hit.yaw) * -a.vel.x + Math.cos(hit.yaw) * -a.vel.z; if (f > 0.3 * a.vel.length()) { dmg *= 0.25; wTarcze = true; } }
          this.onStrzala?.(a.pos, wTarcze ? 'tarcza' : 'cialo', true);
          this.damage(hit, dmg, a.shooter, 'strzala');
          this.arrows.splice(i, 1);
          done = true; break;
        }
        const g = F.heightAt(a.pos.x, a.pos.z);
        if (!F.inside(a.pos.x, a.pos.z)) { this.arrows.splice(i, 1); done = true; break; }
        if (a.pos.y <= g) {
          if (a.stone) { a.pos.y = g; this.stoneImpact(a); a.stuck = true; a.t = 0; a.pos.y = g + 0.2 * K; done = true; break; }
          a.stuck = true; a.t = 0; a.pos.y = g; done = true; this.onStrzala?.(a.pos, 'ziemia', true);
        }
      }
      if (!done && a.t > 12) this.arrows.splice(i, 1);
    }
  }

  // atak gracza: cios w stożku przed nim
  playerStrike(p, dirX, dirZ) {
    const T = TYPES[p.type];
    let hits = 0;
    const reach = (p.type === 'bow' ? 1.7 : T.reach / K) * K * 1.1;
    this.near(p.x, p.z, reach + 1, (o) => {
      if (o.side === p.side || o.state !== 'alive') return;
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz);
      if (d > reach || (dx * dirX + dz * dirZ) / (d || 1) < 0.45) return;
      let dmg = T.dmg * 1.25;
      if (p.type === 'spear' && TYPES[o.type].mount) dmg *= ANTI_CAV;
      if (T.charge && Math.hypot(p.vx, p.vz) > T.run * 0.45) dmg *= T.charge;
      this.damage(o, dmg, p); hits++;
    });
    return hits;
  }

  // trafienie bronią gracza (fizyczny kontakt w VR); power ~ prędkość zamachu
  playerHit(p, o, power = 1) {
    const T = TYPES[p.type];
    let dmg = T.dmg * (0.7 + 0.6 * power) * 1.25;
    if (p.type === 'spear' && TYPES[o.type].mount) dmg *= ANTI_CAV;
    if (T.charge && Math.hypot(p.vx, p.vz) > T.run * 0.45) dmg *= T.charge;
    this.damage(o, dmg, p);
  }

  update(dt, running) {
    this.buildGrid(); this.krok++;
    if (running) {
      this.time += dt;
      for (const sq of this.squads) this.squadAI(sq, dt, sq.auto || sq.side === 1);
      this.szukaTor = 1; const dz = this.dzielnik; let nr = 0;
      for (const s of this.soldiers) { if (s.state === 'alive' && !s.isPlayer) { s.dtA = (s.dtA || 0) + dt; if ((this.krok + nr++) % dz === 0) { this.soldierAI(s, s.dtA); s.dtA = 0; } this.idzie(s, dt); } else if (s.state === 'dead') { s.t += dt; this.umiera(s, dt); } else s.t += dt; }
      this.updateArrows(dt);
    }
    // znikanie ciał: sprawdzane raz na sekundę, listy budowane tylko gdy jest co usunąć
    if ((this.sprzT = (this.sprzT || 0) + dt) > 1) {
      this.sprzT = 0; const stary = (s) => s.state === 'dead' && s.t > 90;
      if (this.soldiers.some(stary)) { this.soldiers = this.soldiers.filter((s) => !stary(s)); for (const sq of this.squads) if (sq.soldiers.some(stary)) sq.soldiers = sq.soldiers.filter((s) => !stary(s)); }
    }
  }

  // piechota jako model rycerza: klatki animacji (dwa poziomy szczegółów) + tarcza
  useKnight(hi, lo) {
    const CAP = 1200, mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mk = (data) => data.frames.map((g) => {
      const m = new THREE.InstancedMesh(g, mat, CAP);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0;
      this.parent.add(m); return m;
    });
    const shield = new THREE.InstancedMesh(tarcza(K), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), CAP);
    shield.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shield.setColorAt(0, new THREE.Color()); shield.frustumCulled = false; shield.count = 0;
    this.parent.add(shield);
    this.knight = { sets: { hi: mk(hi), lo: mk(lo) }, hands: hi.hands, shield, buckets: new Array(hi.frames.length).fill(0), ns: 0 };
  }
  drawKnight(s, sel, i) {
    const F = this.field, kn = this.knight;
    let y = F.heightAt(s.x, s.z);
    this._q.setFromAxisAngle(this._up, s.yaw);
    this._c.setRGB(1, 1, 1).lerp(SIDES[s.side].color, 0.8).multiplyScalar(2.0);
    if (sel.has(s.sq)) this._c.lerp(new THREE.Color(1, 1, 0.55), 0.4);
    let f = IDLE;
    if (s.state === 'dead') {
      const m = s.smierc, kl = m && (m.klip === 'zgon_kolana' || m.klip === 'zgon_osun'), t0 = kl ? 0.55 : 0.05, u = Math.max(0, Math.min(1, (s.t - t0) / (kl ? 0.75 : 0.6))), a = u * u + (u >= 1 ? Math.max(0, Math.sin((s.t - t0) * 14)) * -0.05 * Math.exp(-(s.t - t0 - 0.6) * 6) : 0);
      this._v.set(s.fall.z, 0, -s.fall.x); if (kl) this._v.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)); this._q2.setFromAxisAngle(this._v, a * Math.PI / 2); this._q.premultiply(this._q2); this.stok(s.x, s.z, a, this._q);
      y += 0.12 * K * a + (m?.y || 0); f = u > 0.55 ? LEZY : kl || u > 0.15 ? KLEK : IDLE;
      this._c.multiplyScalar(1 - 0.55 * Math.min(1, s.t));
    } else if (Math.hypot(s.vx, s.vz) > 0.4 && !(s.anim > 0)) f = Math.floor((((s.phase / 8.4) % 1) + 1) % 1 * RUN_FRAMES) % RUN_FRAMES;
    this._p.set(s.x, y, s.z);
    this._m.compose(this._p, this._q, this._s);
    const mesh = kn.sets[this.lod][f], bi = kn.buckets[f]++;
    mesh.setMatrixAt(bi, this._m); mesh.setColorAt(bi, this._c);
    const side = this._c.copy(SIDES[s.side].color);
    // tarcza miecznika w lewej dłoni (w barwach strony)
    const hand = kn.hands[f];
    if (s.type === 'sword') {
      const ns = kn.ns++;
      if (s.state === 'dead') this._m.makeScale(0, 0, 0);
      else this._m.compose(this._p.clone().add(hand.l.clone().add(new THREE.Vector3(0.07 * K, 0.02 * K, 0.1 * K)).applyQuaternion(this._q)), this._q, this._s);
      kn.shield.setMatrixAt(ns, this._m); kn.shield.setColorAt(ns, side);
    }
    // broń w dłoni
    const sw = s.anim > 0 ? Math.sin(s.anim * Math.PI) : 0, wq = new THREE.Quaternion();
    let off;
    if (s.type === 'sword') { wq.setFromAxisAngle(this._x, -0.9 + sw * 1.8); off = hand.r.clone(); }
    else if (s.type === 'spear') { wq.setFromAxisAngle(this._x, 0.15); off = hand.r.clone().add(new THREE.Vector3(0, 0.05 * K, (-0.45 + sw * 0.6) * K)); }
    else { wq.setFromAxisAngle(this._up, 0.15); off = hand.l.clone().add(new THREE.Vector3(0, 0.05 * K, 0.05 * K)); }
    if (s.state === 'dead') this._m.makeScale(0, 0, 0);
    else this._m.compose(this._p.clone().add(off.applyQuaternion(this._q)), this._q.clone().multiply(wq), this._s);
    const M = this.meshes[s.type];
    M.weap.setMatrixAt(i, this._m); M.weap.setColorAt(i, this._c.set(0xffffff));
  }

  // wojsko z paczki (src/modele.js → modeleSredniowiecze): rysuje je Lod, tu tylko poza, broń i barwy
  modeleWl() { const m = this.modele; return !!m && ['miecz', 'wlocz', 'luk', 'kon', 'jezdziec'].every((k) => m.lod.aktywne(m[k])); }
  drawModel(s, sel, i, ns) {
    const mo = this.modele, T = TYPES[s.type], M = this.meshes[s.type], v = Math.hypot(s.vx, s.vz) / K, dead = s.state === 'dead', c = this._c.copy(SIDES[s.side].color);
    let y = this.field.heightAt(s.x, s.z);
    this._q.setFromAxisAngle(this._up, s.yaw);
    if (sel.has(s.sq)) c.lerp(this._zolty ??= new THREE.Color(1, 1, 0.55), 0.45);
    if (dead) return this.drawSmierc(s, i, ns, c);
    this._p.set(s.x, y, s.z); const m = this._m.compose(this._p, this._q, this._s), wm = (this._wm ??= new THREE.Matrix4()), h = (this._h ??= new THREE.Matrix4());
    const droga = s.phase / (T.mount ? 0.9 : 2) / K, idzie = !dead && v > 0.25, bieg = v > (T.mount ? 3.6 : 2.1), atak = s.anim > 0 && !dead, sw = atak ? Math.sin(s.anim * Math.PI) : 0;
    if (T.mount) {
      const klip = !idzie ? 'stoj' : bieg ? 'biegnij' : 'idz', t = droga / (bieg ? 4.6 : 1.9);
      mo.kon.dodaj(m.elements, 0, c.r, c.g, c.b, klip, t); s._k = klip; s._t = t;
      const S = mo.kon.staw('siodlo', klip, t, h).elements, B = mo.biodra;
      wm.copy(m).multiply(h.makeTranslation(S[12] - B[0] * K, S[13] - B[1] * K, S[14] - B[2] * K));
      mo.jezdziec.dodaj(wm.elements, 0, c.r, c.g, c.b, 'jazda', 0);
      if (dead) M.weap.setMatrixAt(i, wm.makeScale(0, 0, 0));
      else {
        const D = mo.jezdziec.staw('dlonP', 'jazda', 0, h).elements;
        const q = this._q.clone().multiply(this._q2.setFromAxisAngle(this._x, s.momentum > 0.35 ? 0.04 : -0.35 + sw * 0.4));
        this._v.set(D[12], D[13], D[14] + sw * 0.5 * K).applyMatrix4(wm); M.weap.setMatrixAt(i, wm.compose(this._v, q, this._s));
      }
      M.weap.setColorAt(i, c.set(0xffffff)); return ns;
    }
    const wl = s.type === 'spear', lk = s.type === 'bow', w = lk ? mo.luk : wl ? mo.wlocz : mo.miecz, pf = wl ? 'w_' : '';
    const mierzy = lk && !idzie && s.target && s.cd < 1.6;
    let klip = pf + 'stoj', t = 0;
    if (dead) klip = lk ? 'lezy' : 'w_stoj';
    else if (s.ak && v < 1.6) { klip = s.ak.k; t = Math.min(1, s.ak.t / s.ak.dl); }
    else if (atak && !(lk && idzie)) { klip = pf + 'atak'; t = lk ? 0.35 : 1 - s.anim; }
    else if (mierzy) { klip = 'atak'; t = 0.35; }
    else if (idzie) { klip = pf + (bieg ? 'biegnij' : 'idz'); t = droga / (bieg ? 2.7 : 1.45) + (s.slot[0] + s.slot[1]) * 0.37; }
    else if (s.type === 'sword' && s.target) { klip = 'garda'; t = s.phase * 0.02 + performance.now() / 1300 + s.slot[0] * 0.3; }
    w.plynnie(s, m, c.r, c.g, c.b, klip, t, 1 / 60, 0.14);
    if (wl && !dead) {
      const bojowo = atak || bieg || !!s.target;      // włócznia do przodu w walce, w szyku i marszu oparta pionowo
      const D = w.staw('dlonP', klip, t, h).elements;
      this._v.set(D[12], D[13], D[14] - (bojowo ? 0.35 * K : 0)).applyMatrix4(m);
      M.weap.setMatrixAt(i, wm.compose(this._v, this._q.clone().multiply(this._q2.setFromAxisAngle(this._x, bojowo ? -0.03 : -1.32)), this._s));
    } else M.weap.setMatrixAt(i, wm.makeScale(0, 0, 0));
    M.weap.setColorAt(i, this._c2 ??= new THREE.Color(1, 1, 1));
    if (s.type === 'sword' && !dead && this.knight && ns < 1200) {
      const D = w.staw('przedramie', klip, t, h).elements;
      this._v.set(D[12] + 0.13 * K, D[13], D[14] + 0.14 * K).applyMatrix4(m);
      this.knight.shield.setMatrixAt(ns, wm.compose(this._v, this._q, this._s)); this.knight.shield.setColorAt(ns, SIDES[s.side].color); ns++;
    }
    return ns;
  }

  // umieranie wojska z paczki: nagrane upadki (assety-vr/lod/*.ruch), płynnie z pozy, w której postać dostała
  drawSmierc(s, i, ns, c) {
    const mo = this.modele, M = this.meshes[s.type], F = this.field, m = s.smierc || (s.smierc = { klip: 'zgon_tyl', dl: 1, dyaw: 0, y: 0, z: [] }), kon = TYPES[s.type].mount, wm = (this._wm ??= new THREE.Matrix4()), h = (this._h ??= new THREE.Matrix4());
    const Z = s._zast; if (Z) {      // ciało już się nie rusza: gotowe macierze zamiast liczenia od nowa w każdej klatce
      if (Z.kon) mo.kon.dodaj(Z.kon.m, 0, Z.kon.r, Z.kon.g, Z.kon.b, Z.kon.k, 1);
      Z.w.dodaj(Z.m, 0, Z.r, Z.g, Z.b, Z.k, Z.t); M.weap.instanceMatrix.array.set(Z.bron, i * 16); M.weap.setColorAt(i, this._c2 ??= new THREE.Color(1, 1, 1));
      if (Z.tar && this.knight && ns < 1200) { this.knight.shield.instanceMatrix.array.set(Z.tar, ns * 16); this.knight.shield.setColorAt(ns, SIDES[s.side].color); ns++; }
      return ns;
    }
    let konZ = null;
    const u = Math.min(1, s.t / m.dl), po = Math.max(0, s.t - m.dl), a = u * u * (3 - 2 * u), ciemno = 1 - 0.72 * Math.min(1, Math.max(0, s.t - 0.6) / 2.5); const { r: kolR, g: kolG, b: kolB } = SIDES[s.side].color; c.multiplyScalar(ciemno);
    let tk = u; if (m.rusza && po > 0 && po < 9) tk = 1 - 0.035 * (0.5 - 0.5 * Math.cos(po * 2.6)) * (1 - po / 9);      // ranny jeszcze się porusza
    this._q.setFromAxisAngle(this._up, s.yaw + m.dyaw * Math.min(1, s.t / 0.45)); this.stok(s.x, s.z, a, this._q);
    this._p.set(s.x, F.heightAt(s.x, s.z) + (kon ? 0 : m.y), s.z); const lk = s.type === 'bow', w = kon ? mo.jezdziec : lk ? mo.luk : s.type === 'spear' ? mo.wlocz : mo.miecz;
    if (kon) {      // jeździec zlatuje na bok, koń osobno: pada albo ucieka
      const z = Math.min(1, s.t / 0.5); this._v.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).multiplyScalar(m.strona * 1.25 * K * z); this._p.add(this._v); this._p.y += m.y;
      const H = m.h; if (H && !(m.konZyje && !H.dalej)) {
        const q = (this._q5 ??= new THREE.Quaternion()).setFromAxisAngle(this._up, H.yaw), kt = Math.min(1, s.t / m.konDl); if (!m.konZyje) this.stok(H.x, H.z, kt, q); wm.compose(this._v.set(H.x, F.heightAt(H.x, H.z), H.z), q, this._s);
        const e = m.konZyje ? 1 : ciemno, B = SIDES[s.side].color; if (m.konZyje) mo.kon.dodaj(wm.elements, 0, B.r, B.g, B.b, 'biegnij', H.faza / 0.9 / K / 4.6); else { mo.kon.dodaj(wm.elements, 0, B.r * e, B.g * e, B.b * e, m.kon, kt, m.z[0], m.z[1], Math.min(1, s.t / 0.25)); if (s.t > 3.3) konZ = { m: wm.elements.slice(), r: B.r * e, g: B.g * e, b: B.b * e, k: m.kon }; }
      }
    }
    const mat = this._m.compose(this._p, this._q, this._s); w.dodaj(mat.elements, 0, c.r, c.g, c.b, m.klip, tk, kon ? 'jazda' : m.z[0], m.z[1] || 0, Math.min(1, s.t / (kon ? 0.35 : 0.2)));
    // włócznia i tarcza wypadają z rąk i zostają na ziemi
    if (s.type === 'spear' || kon) { const g = Math.min(1, s.t / 0.7), k2 = (s.slot[0] * 7.3 + s.slot[1] * 3.1) % 1.2; this._v.set(s.x + Math.cos(s.yaw + k2) * 0.7 * K, 0, s.z - Math.sin(s.yaw + k2) * 0.7 * K); this._v.y = F.heightAt(this._v.x, this._v.z) + 0.05 * K + (1 - g * g) * 1.1 * K; const q = this._q2.setFromAxisAngle(this._up, s.yaw + k2); this.stok(this._v.x, this._v.z, g, q); if (g < 1) q.multiply(this._q3.setFromAxisAngle(this._x, -1.3 * (1 - g))); M.weap.setMatrixAt(i, wm.compose(this._v, q, this._s)); }
    else M.weap.setMatrixAt(i, wm.makeScale(0, 0, 0));
    M.weap.setColorAt(i, this._c2 ??= new THREE.Color(1, 1, 1));
    let tar = null;
    if (s.type === 'sword' && this.knight && ns < 1200) {
      const g = Math.min(1, s.t / 0.6), k2 = (s.slot[0] * 5.1 + s.slot[1] * 2.3) % 1.5; this._v.set(s.x - Math.cos(s.yaw + k2) * 0.75 * K, 0, s.z + Math.sin(s.yaw + k2) * 0.75 * K); this._v.y = F.heightAt(this._v.x, this._v.z) + 0.06 * K + (1 - g * g) * 1.0 * K;
      const q = this._q2.setFromAxisAngle(this._up, s.yaw + k2 * 2); this.stok(this._v.x, this._v.z, g, q); q.multiply(this._q3.setFromAxisAngle(this._q4z ??= new THREE.Vector3(0, 0, 1), g * 1.5)); this.knight.shield.setMatrixAt(ns, wm.compose(this._v, q, this._s)); tar = wm.elements; this.knight.shield.setColorAt(ns, SIDES[s.side].color); ns++;
    }
    const H = m.h; if (s.t > 3.3 && s.t > m.dl + (m.rusza ? 9.1 : 0.1) && m.y <= 0 && !(H && H.dalej)) s._zast = { w, m: mat.elements.slice(), r: ciemno * kolR, g: ciemno * kolG, b: ciemno * kolB, k: m.klip, t: tk, bron: M.weap.instanceMatrix.array.slice(i * 16, i * 16 + 16), tar: tar && tar.slice(), kon: konZ };
    return ns;
  }

  render(selected, hidePlayer) {
    const F = this.field, counts = {};
    const sel = selected instanceof Set ? selected : new Set(selected ? [selected] : []);
    for (const t of Object.keys(TYPES)) counts[t] = 0;
    const kn = this.knight;
    if (kn) { kn.buckets.fill(0); kn.ns = 0; }
    const mod = this.modeleWl(); let nt = 0;
    if (this.modele) for (const k of ['miecz', 'wlocz', 'luk', 'kon', 'jezdziec']) this.modele[k].zacznij();
    const Q = F.cienie; Q.zacznij();
    for (const s of this.soldiers) {
      const ty = TYPES[s.type], sl = Q.sl;
      if (s.state === 'dead') {
        const m = s.smierc, a = Math.min(1, s.t / 0.8); Q.plama(s.x, s.z, 0.75 * K, 0.75 * K, 0, 0.42 * a); if (m?.h && (m.h.dalej || !m.konZyje)) Q.plama(m.h.x - sl.x * K, m.h.z - sl.y * K, 0.7 * K, 1.35 * K, m.h.yaw, 0.55);
      } else if (ty.mount) Q.plama(s.x - sl.x * 1.1 * K, s.z - sl.y * 1.1 * K, 0.75 * K, 1.35 * K, s.yaw, 0.62);
      else if (ty.siege) Q.plama(s.x - sl.x * 0.7 * K, s.z - sl.y * 0.7 * K, 1.5 * K, 2.6 * K, s.yaw, 0.6);
      else Q.stoi(s.x, s.z, 1.85 * K, 0.42 * K);
      if (hidePlayer && s.isPlayer) continue;
      const M = this.meshes[s.type], i = counts[s.type]++;
      if (i >= 600) continue;
      if (mod && !TYPES[s.type].siege) { nt = this.drawModel(s, sel, i, nt); continue; }
      if (kn && !TYPES[s.type].mount && !TYPES[s.type].siege) { this.drawKnight(s, sel, i); continue; }
      let y = F.heightAt(s.x, s.z);
      this._q.setFromAxisAngle(this._up, s.yaw);
      this._c.copy(SIDES[s.side].color);
      if (sel.has(s.sq)) this._c.lerp(new THREE.Color(1, 1, 0.6), 0.35);
      if (s.state === 'dead' && TYPES[s.type].siege) this._c.multiplyScalar(0.3);
      else if (s.state === 'dead') {
        this._v.set(s.fall.z, 0, -s.fall.x);
        const u = Math.min(1, s.t / 0.75), a = u * u; this._q2.setFromAxisAngle(this._v, a * Math.PI / 2 - (u >= 1 ? Math.max(0, Math.sin((s.t - 0.75) * 12)) * 0.08 * Math.exp(-(s.t - 0.75) * 6) : 0));
        this._q.premultiply(this._q2); this.stok(s.x, s.z, a, this._q);
        y += 0.15 * K * a;
        this._c.multiplyScalar(1 - 0.55 * u);
      } else if (!TYPES[s.type].siege) y += Math.abs(Math.sin(s.phase)) * (TYPES[s.type].mount ? 0.14 : 0.06) * K;
      this._p.set(s.x, y, s.z);
      this._m.compose(this._p, this._q, this._s);
      M.body.setMatrixAt(i, this._m); M.body.setColorAt(i, this._c);
      // broń: pivot w prawym barku, zamach wokół osi X
      const sw = s.anim > 0 ? Math.sin(s.anim * Math.PI) : 0;
      const wq = new THREE.Quaternion();
      let off;
      if (s.type === 'sword') { wq.setFromAxisAngle(this._x, -0.9 + sw * 1.8); off = new THREE.Vector3(0.33 * K, 1.35 * K, 0.05 * K); }
      else if (s.type === 'spear') { wq.setFromAxisAngle(this._x, 0.15); off = new THREE.Vector3(0.3 * K, 1.25 * K, (-0.5 + sw * 0.6) * K); }
      else if (s.type === 'cat') {
        // ramię: wyrzut w 0,3 s, potem powolne naciąganie
        const st = s.shotT ?? 99, rel = TYPES.cat.reload[0] * 0.8;
        const a = st < 0.3 ? 0.28 + (st / 0.3) * 1.7 : Math.max(0.28, 1.98 - ((st - 0.3) / rel) * 1.7);
        wq.setFromAxisAngle(this._x, a); off = new THREE.Vector3(0, 1.25 * K, 0.15 * K);
      }
      else if (s.type === 'cav') { wq.setFromAxisAngle(this._x, s.momentum > 0.35 ? 0.04 : -0.35 + sw * 0.4); off = new THREE.Vector3(0.32 * K, 2.12 * K, (-0.3 + sw * 0.7) * K); }
      else { wq.setFromAxisAngle(this._up, 0.15); off = new THREE.Vector3(-0.32 * K, 1.25 * K, 0.1 * K); }
      if (s.state === 'dead' && s.type !== 'cat') { this._m.makeScale(0, 0, 0); }
      else { const q = this._q.clone().multiply(wq); this._m.compose(this._p.clone().add(off.applyQuaternion(this._q)), q, this._s); }
      M.weap.setMatrixAt(i, this._m); M.weap.setColorAt(i, this._c.set(0xffffff));
    }
    for (const t of Object.keys(TYPES)) { const M = this.meshes[t]; M.body.count = M.weap.count = Math.min(600, counts[t]); if ((mod || (kn && !TYPES[t].mount)) && !TYPES[t].siege) M.body.count = 0; if (mod && (t === 'sword' || t === 'bow')) M.weap.count = 0; for (const m of [M.body, M.weap]) { m.visible = m.count > 0; wyslij(m, m.count); } }
    if (kn) {
      for (const lod of ['hi', 'lo']) kn.sets[lod].forEach((m, f) => { m.count = lod === this.lod ? kn.buckets[f] : 0; m.visible = m.count > 0; wyslij(m, m.count); });
      if (mod) kn.ns = nt;
      kn.shield.count = kn.ns; kn.shield.visible = kn.ns > 0; wyslij(kn.shield, kn.ns);
    }
    Q.koniec(this.wznies ?? 0.35);
    let n = 0, ns = 0;
    for (const a of this.arrows) {
      if (a.stone) {
        if (ns >= 200) continue;
        this._q.setFromAxisAngle(a.spin, a.t * 5);
        this._m.compose(a.pos, this._q, this._s);
        this.stoneMesh.setMatrixAt(ns++, this._m);
        continue;
      }
      if (n >= 1500) break;
      this._q.setFromUnitVectors(this._os ??= new THREE.Vector3(0, 0, 1), this._v.copy(a.vel).normalize());
      this._m.compose(a.pos, this._q, this._s);
      this.arrowMesh.setMatrixAt(n++, this._m);
    }
    this.arrowMesh.count = n; this.arrowMesh.visible = n > 0; wyslij(this.arrowMesh, n);
    this.stoneMesh.count = ns; this.stoneMesh.visible = ns > 0; wyslij(this.stoneMesh, ns);
    const H = this.chor; let nc = 0;
    for (const sq of this.squads) {
      if (!this.alive(sq).length || nc >= H.ILE) continue;
      const [cx, cz] = this.center(sq), k = sel.has(sq) ? 1.5 : 1;
      this._m.compose(this._p.set(cx, F.heightAt(cx, cz), cz), this._q.setFromAxisAngle(this._up, sq.facing + Math.PI / 2), this._s); H.drzewce.setMatrixAt(nc, this._m);
      this._m.scale(this._v.set(k, k, k)); H.plotno.setMatrixAt(nc, this._m); H.zn.setXY(nc, H.T.indexOf(sq.type), sq.side ? 0 : 1); nc++;
    }
    for (const m of [H.drzewce, H.plotno]) { m.count = nc; m.visible = nc > 0; wyslij(m, nc); } H.zn.needsUpdate = true;
  }
}
