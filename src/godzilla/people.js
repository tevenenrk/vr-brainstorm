import * as THREE from 'three';
import { HALF, WATER_Z } from './city.js';

// Mieszkańcy: proste postacie (jeden InstancedMesh, chód animowany w shaderze), spacerują chodnikami,
// uciekają przed potworami, giną pod stopą, gruzem, w ogniu i od promienia.
const rnd = (a, b) => a + Math.random() * (b - a);
const NB = 6, BLOCK = 64, STREET = 20;
const LINES = [];      // osie chodników (x = const albo z = const)
for (let k = 0; k <= NB; k++) { const c = -HALF + k * (BLOCK + STREET) + STREET / 2; LINES.push(c - 8.6, c + 8.6); }
LINES.sort((a, b) => a - b);
const LIM = HALF - 2, ZMAX = Math.min(HALF - 2, WATER_Z - 50);
const OKOLICA = 340;
const SHIRTS = [0xc83a30, 0x2a5aa8, 0xe8c040, 0x3a8a4a, 0xe8e4dc, 0x7a3a8a, 0xd8742a, 0x30a0b0, 0x404448, 0xe06a90];

function personGeo() {
  // części: 0 nogi, 1 tułów i ręce, 2 głowa
  const parts = [], add = (w, h, d, x, y, z, part) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); parts.push(g); };
  add(0.15, 0.86, 0.17, -0.09, 0.43, 0, 0); add(0.15, 0.86, 0.17, 0.09, 0.43, 0, 0);
  add(0.38, 0.6, 0.22, 0, 1.15, 0, 1);
  add(0.1, 0.62, 0.12, -0.25, 1.13, 0, 1); add(0.1, 0.62, 0.12, 0.25, 1.13, 0, 1);
  add(0.2, 0.23, 0.21, 0, 1.6, 0, 2);
  const pos = [], nor = [], prt = [];
  for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); prt.push(...g.attributes.aPart.array); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(prt, 1));
  return g;
}

export class People {
  constructor(scene, city, n = 320) {
    this.city = city; this.n = n;
    const geo = personGeo();
    this.walk = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aWalk', this.walk);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec2 aWalk;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float sgn = position.x > 0.0 ? 1.0 : -1.0;
          if (aPart < 0.5) { float a = sin(aWalk.x) * min(aWalk.y, 0.75) * sgn; float ry = transformed.y - 0.86, rz = transformed.z; transformed.y = 0.86 + ry * cos(a) - rz * sin(a); transformed.z = ry * sin(a) + rz * cos(a); }
          else if (aPart < 1.5 && abs(position.x) > 0.2) { float a = mix(-sin(aWalk.x) * aWalk.y * sgn * 1.2, -2.7 + sin(aWalk.x * 2.0) * 0.3 * sgn, step(1.4, aWalk.y)); float ry = transformed.y - 1.42, rz = transformed.z; transformed.y = 1.42 + ry * cos(a) - rz * sin(a); transformed.z = ry * sin(a) + rz * cos(a); }`)
        .replace('#include <color_vertex>', `#include <color_vertex>
          #ifdef USE_INSTANCING_COLOR
            if (aPart < 0.5) vColor.xyz = vec3(0.16, 0.18, 0.24) + instanceColor.zxy * 0.12;
            else if (aPart > 1.5) vColor.xyz = vec3(0.86, 0.66, 0.52) * (0.75 + instanceColor.y * 0.25);
          #endif`);
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, c.setHex(SHIRTS[i % SHIRTS.length]).multiplyScalar(rnd(0.75, 1.05)));
    scene.add(this.mesh);
    this.P = []; this.dead = 0; this.grid = new Map();
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.reset();
  }
  reset() {
    this.P.length = 0; this.dead = 0;
    for (let i = 0; i < this.n; i++) { const p = {}; this.place(p, null); this.P.push(p); }
  }
  // nowa osoba na losowym chodniku (daleko od zagrożeń, jeśli są)
  place(p, threats) {
    if (this.city.siec) return this.placeS(p, threats);
    p.e = undefined; for (let tries = 0; tries < 20; tries++) {
      p.axis = Math.random() < 0.5 ? 0 : 1;
      const line = LINES[(Math.random() * LINES.length) | 0], along = rnd(-LIM, LIM);
      if (p.axis === 0) { p.z = line; p.x = along; } else { p.x = line; p.z = along; }
      if (p.z > ZMAX) continue;
      if (threats && threats.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r * 1.3)) continue;
      break;
    }
    p.z = Math.min(p.z, ZMAX);
    p.dir = Math.random() < 0.5 ? -1 : 1; p.st = 0; p.v = rnd(1.1, 1.6); p.ph = Math.random() * 6; p.calm = 0; p.y = 0; p.t = 0; p.yaw = 0; p.lie = 0;
  }
  // miejscowość z prawdziwej mapy: chodniki i ścieżki o dowolnym przebiegu
  // w dużej miejscowości ludzie są tam, gdzie patrzy gracz (do OKOLICA metrów) — dalej i tak byłoby ich nie widać
  placeS(p, threats, dal = 0) {
    const S = this.city.siec.pieszo, o = this._o || (this._o = {}), C = this.oko;
    for (let tries = 0; tries < 40; tries++) {
      p.e = S.losowy(); const e = S.k[p.e]; p.s = Math.random() * e.L; p.bok = e.jezdnia ? (Math.random() < 0.5 ? 1 : -1) * (e.szer / 2 + 1.1) : (Math.random() - 0.5) * e.szer * 0.8; S.punkt(p.e, p.s, p.bok, o); p.x = o.x; p.z = o.z;
      if (C && tries < 34) { const d = Math.hypot(p.x - C.x, p.z - C.z); if (d > OKOLICA || d < dal) continue; }
      if (!(threats && threats.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r * 1.3))) break;
    }
    p.dir = Math.random() < 0.5 ? -1 : 1; p.st = 0; p.v = rnd(1.1, 1.6); p.ph = Math.random() * 6; p.calm = 0; p.y = 0; p.t = 0; p.yaw = 0; p.lie = 0;
  }
  krokS(p, dt, tx, tz) {
    const S = this.city.siec.pieszo, o = this._o || (this._o = {}); let e = S.k[p.e]; const ucieka = p.st === 1;
    if (ucieka) { S.punkt(p.e, p.s, 0, o); if ((o.tx * (p.x - tx) + o.tz * (p.z - tz)) * p.dir < -6 && Math.random() < dt * 3) p.dir = -p.dir; }
    p.s += p.v * dt * p.dir;
    if (p.s < 0 || p.s > e.L) {
      const w = p.s < 0 ? e.a : e.b, nad = p.s < 0 ? -p.s : p.s - e.L, n = S.dalej(w, p.e, ucieka ? { x: tx, z: tz } : null);
      if (n < 0) { p.s = Math.max(0, Math.min(e.L, p.s)); p.dir = -p.dir; }
      else { p.e = n; e = S.k[n]; p.dir = e.a === w ? 1 : -1; p.s = p.dir > 0 ? Math.min(nad, e.L) : Math.max(0, e.L - nad); const b = Math.min(2.4, e.szer * 0.4); p.bok = e.jezdnia ? (p.bok < 0 ? -1 : 1) * (e.szer / 2 + 1.1) : Math.max(-b, Math.min(b, p.bok)); }
    }
    S.punkt(p.e, p.s, p.bok, o); const k = Math.min(1, dt * 5), nx = o.x - p.x, nz = o.z - p.z, l = Math.hypot(nx, nz), m = Math.min(l, p.v * dt * 1.7); if (l > 1e-4) { p.x += nx / l * m; p.z += nz / l * m; }
    const ty = Math.atan2(-o.tx * p.dir, -o.tz * p.dir); p.yaw += Math.atan2(Math.sin(ty - p.yaw), Math.cos(ty - p.yaw)) * k; p.y += (this.city.podloga(p.x, p.z) - p.y) * Math.min(1, dt * 8);
  }
  alive() { let n = 0; for (const p of this.P) if (p.st < 2) n++; return n; }
  // ofiary w kuli (poziomo r, pionowo do r nad gruntem)
  killSphere(c, r, vy = 0.5) {
    let n = 0;
    for (const p of this.P) {
      if (p.st >= 2) continue;
      if (Math.abs(p.x - c.x) > r || Math.abs(p.z - c.z) > r) continue;
      if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 > r * r || c.y - p.y > r * vy + 2) continue;
      this.kill(p); n++;
    }
    return n;
  }
  kill(p) { p.st = 2; p.t = 0; p.lie = Math.random() < 0.5 ? 1 : -1; this.dead++; if (this.onKill) this.onKill(p); }
  // indeks przestrzenny (komórki 16 m) — do sprawdzania gruzu
  buildGrid() {
    const G = this.grid; G.clear();
    this.P.forEach((p, i) => { if (p.st >= 2) return; const k = Math.floor(p.x / 16) * 4096 + Math.floor(p.z / 16); let l = G.get(k); if (!l) G.set(k, l = []); l.push(i); });
  }
  near(x, z, r, fn) {
    for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) {
      const l = this.grid.get(i * 4096 + j); if (!l) continue;
      for (const k of l) { const p = this.P[k]; if (p.st < 2 && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r) fn(p); }
    }
  }
  // threats: [{x, z, r}] — potwory i robot; zwraca liczbę osób w panice blisko kamery
  update(dt, threats, cam) {
    const C = this.city, W = this.walk.array;
    let panicNear = 0;
    if (C.siec && cam) { const o = this.oko || (this.oko = { x: 0, z: 0 }); o.x = cam.x; o.z = cam.z; for (let k = 0; k < 6; k++) { const p = this.P[this.kol = ((this.kol || 0) + 1) % this.n]; if (Math.hypot(p.x - cam.x, p.z - cam.z) > OKOLICA * 1.35 && p.st !== 1) this.placeS(p, threats, 150); } }
    for (let i = 0; i < this.n; i++) {
      const p = this.P[i];
      if (p.st === 2) {
        p.t += dt; W[i * 2 + 1] = 0;
        if (p.t > 30) this.place(p, threats);
        continue;
      }
      // zagrożenie: najbliższy potwór
      let tx = 0, tz = 0, td = Infinity, tr = 0;
      for (const t of threats) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d / t.r < td / (tr || 1)) { td = d; tx = t.x; tz = t.z; tr = t.r; } }
      if (td < tr) { if (p.st === 0) { p.v = rnd(4.6, 6.4); p.ph += 1; } p.st = 1; p.calm = 8; }
      else if (p.st === 1) { p.calm -= dt; if (p.calm <= 0) { p.st = 0; p.v = rnd(1.1, 1.6); } }
      if (p.e !== undefined && C.siec) { this.krokS(p, dt, tx, tz); this.anim(p, i, dt); if (p.st === 1 && cam && Math.abs(p.x - cam.x) < 40 && Math.abs(p.z - cam.z) < 40) panicNear++; continue; }
      const ax = p.axis, old = ax === 0 ? p.x : p.z;
      // uciekając: nie biegnij w stronę potwora
      if (p.st === 1) {
        const away = ax === 0 ? p.x - tx : p.z - tz;
        if (away * p.dir < -6 && Math.random() < dt * 3) p.dir = -p.dir;
      }
      let nw = old + p.dir * p.v * dt;
      // skrzyżowanie: przejście przez inną linię chodnika
      for (const L of LINES) {
        if ((old - L) * (nw - L) > 0 || old === L) continue;
        let turn = p.st === 1 ? 0 : Math.random() < 0.3 ? 1 : 0;
        if (p.st === 1) {
          // wybór kierunku najbardziej „od potwora”
          const ox = ax === 0 ? L : p.x, oz = ax === 0 ? p.z : L;
          const keep = ax === 0 ? (ox - tx) * p.dir : (oz - tz) * p.dir;
          const side = ax === 0 ? oz - tz : ox - tx;
          if (Math.abs(side) > keep + 10) turn = 1;
        }
        if (turn) {
          if (ax === 0) { p.x = L; p.axis = 1; p.dir = p.st === 1 ? Math.sign(p.z - tz) || 1 : Math.random() < 0.5 ? -1 : 1; }
          else { p.z = L; p.axis = 0; p.dir = p.st === 1 ? Math.sign(p.x - tx) || 1 : Math.random() < 0.5 ? -1 : 1; }
          nw = null;
        }
        break;
      }
      if (nw !== null) { if (ax === 0) p.x = nw; else p.z = nw; }
      const lim = p.axis === 0 ? LIM : ZMAX, lo = -LIM;
      if (p.axis === 0) { if (p.x > lim || p.x < lo) { p.x = Math.max(lo, Math.min(lim, p.x)); p.dir = -p.dir; } }
      else if (p.z > lim || p.z < lo) { p.z = Math.max(lo, Math.min(lim, p.z)); p.dir = -p.dir; }
      p.y += (C.groundAt(p.x, p.z) - p.y) * Math.min(1, dt * 6);
      p.yaw = p.axis === 0 ? (p.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : p.dir > 0 ? Math.PI : 0;
      this.anim(p, i, dt);
      if (p.st === 1 && cam && Math.abs(p.x - cam.x) < 40 && Math.abs(p.z - cam.z) < 40) panicNear++;
    }
    this.walk.needsUpdate = true;
    return panicNear;
  }
  anim(p, i, dt) { const W = this.walk.array; p.ph += dt * p.v * 3.4; W[i * 2] = p.ph; W[i * 2 + 1] = p.st === 1 ? (i % 3 === 0 ? 1.5 : 0.75) : 0.4; }
  render() {
    const m = this._m, q = this._q, e = this._e, ps = this._p, U = this.mesh.userData;
    for (let i = 0; i < this.n; i++) {
      const p = this.P[i];
      if (p.st === 2) { e.set(p.lie * Math.PI / 2, p.yaw, 0, 'YXZ'); ps.set(p.x, p.y + 0.12, p.z); }
      else { e.set(p.st === 1 ? -0.12 : 0, p.yaw, 0, 'YXZ'); ps.set(p.x, p.y + Math.abs(Math.sin(p.ph)) * (p.st === 1 ? 0.06 : 0.025), p.z); }
      q.setFromEuler(e); m.compose(ps, q, this._s); this.mesh.setMatrixAt(i, m);
      if (U.klip) { U.klip[i] = p.st === 2 ? 'stoj' : p.st === 1 ? 'biegnij' : 'idz'; U.t[i] = p.ph / 3.4 / (p.st === 1 ? 2.9 : 1.45); }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
