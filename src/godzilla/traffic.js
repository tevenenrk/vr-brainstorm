import * as THREE from 'three';
import { HALF } from './city.js';

// Ruch uliczny: część aut jeździ pasami ulic (prawostronnie), skręca na skrzyżowaniach, trzyma odstęp,
// a przed potworem ucieka szybciej. Jadące auto jest „uśpione” w fizyce — pozycję ustawia kierowca.
// Gdy coś je pchnie, zgniecie albo chwyci, kierowca znika i auto staje się zwykłym gruzem.
const NB = 6, BLOCK = 64, STREET = 20;
const LINES = []; for (let k = 0; k <= NB; k++) LINES.push(-HALF + k * (BLOCK + STREET) + STREET / 2);
const LANE = 2.8, EDGE = LINES[NB];
const rnd = (a, b) => a + Math.random() * (b - a);
const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);

export class Traffic {
  constructor(cars, city, colors) {
    this.cars = cars; this.city = city; this.colors = colors; this.list = [];
    this.stopAt = null;          // punkt, przed którym auta stają (mieszkaniec na jezdni)
  }
  clear() { this.list.length = 0; }
  // d: { ax: 0 → jedzie wzdłuż z (x = linia), 1 → wzdłuż x; c: linia ulicy; dir: ±1; s: pozycja wzdłuż }
  lanePos(d) { const off = d.dir * LANE * (d.ax === 0 ? -1 : 1); const o = (this._pas ??= { x: 0.5, z: 0.5 }); if (d.ax === 0) { o.x = d.c + off; o.z = d.s; } else { o.x = d.s; o.z = d.c + off; } return o; }
  spawn(n) {
    this.clear(); if (this.city.siec) return this.spawnS(n);
    for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
      const d = { ax: Math.random() < 0.5 ? 0 : 1, c: LINES[(Math.random() * LINES.length) | 0], dir: Math.random() < 0.5 ? -1 : 1, s: rnd(-EDGE + 12, EDGE - 12), v: 0, want: rnd(8, 13), blockT: 0, yaw: 0 };
      if (LINES.some((l) => Math.abs(l - d.s) < 12)) continue;
      if (this.list.some((o) => o.ax === d.ax && o.c === d.c && o.dir === d.dir && Math.abs(o.s - d.s) < 16)) continue;
      const { x, z } = this.lanePos(d);
      d.yaw = this.yawOf(d); d.vx = x; d.vz = z;
      d.i = this.cars.spawn({ p: new THREE.Vector3(x, 0.8, z), s: [4.4, 1.6, 2.0], q: _q.setFromAxisAngle(_y, d.yaw).clone(), color: this.colors[(Math.random() * this.colors.length) | 0], kind: 5, mass: 0.5, sleep: true, w: [0, 0, 0] });
      if (d.i < 0) break;
      d.v = d.want; this.list.push(d); k++;
    }
  }
  yawOf(d) { const dx = d.ax === 1 ? d.dir : 0, dz = d.ax === 0 ? d.dir : 0; return Math.atan2(-dz, dx); }
  // skręt na skrzyżowaniu (linia l na drugiej osi); inward: wymuszony skręt w głąb miasta
  turn(d, l, flee) {
    const nax = 1 - d.ax, ns = d.c, ndir = (() => {
      if (Math.abs(ns) >= EDGE - 1) return ns > 0 ? -1 : 1;
      if (flee) { const { x, z } = this.lanePos(d), away = nax === 1 ? x - flee.x : z - flee.z; return away >= 0 ? 1 : -1; }
      return Math.random() < 0.5 ? -1 : 1;
    })();
    d.ax = nax; d.c = l; d.dir = ndir; d.s = ns + ndir * (LANE + 0.5);
  }
  // ---------- miejscowość z prawdziwej mapy: jezdnie o dowolnym przebiegu ----------
  spawnS(n) {
    const S = this.city.siec.auta, o = {};
    for (let k = 0, tries = 0; k < Math.min(n, S.razem / 45) && tries < n * 6; tries++) {
      const e = S.losowy(), E = S.k[e]; if (E.L < 12) continue;
      const d = { e, s: rnd(3, E.L - 3), dir: Math.random() < 0.5 ? -1 : 1, v: 0, want: rnd(6, 10), blockT: 0 };
      if (this.list.some((q) => q.e === e && q.dir === d.dir && Math.abs(q.s - d.s) < 12)) continue;
      S.punkt(e, d.s, d.dir * E.szer * 0.24, o); d.vx = o.x; d.vz = o.z; d.yaw = Math.atan2(-o.tz * d.dir, o.tx * d.dir);
      d.i = this.cars.spawn({ p: new THREE.Vector3(o.x, 0.8, o.z), s: [4.4, 1.6, 2.0], q: _q.setFromAxisAngle(_y, d.yaw).clone(), color: this.colors[(Math.random() * this.colors.length) | 0], kind: 5, mass: 0.5, sleep: true, w: [0, 0, 0] });
      if (d.i < 0) break; d.v = d.want; this.list.push(d); k++;
    }
  }
  updateS(dt, threats, oko) {
    const L0 = this.list;
    // auta, które zostały daleko od gracza, wracają na ulice w jego okolicy
    if (oko && L0.length) { const S = this.city.siec.auta, d = L0[this.nr = ((this.nr || 0) + 1) % L0.length]; if (Math.hypot(d.vx - oko.x, d.vz - oko.z) > 620) for (let t = 0; t < 12; t++) { const e = S.losowy(), E = S.k[e], q = this._o || (this._o = {}); if (E.L < 12) continue; const s = rnd(3, E.L - 3), dir = Math.random() < 0.5 ? -1 : 1; S.punkt(e, s, dir * E.szer * 0.24, q); const r = Math.hypot(q.x - oko.x, q.z - oko.z); if (r < 180 || r > 480 || L0.some((p) => Math.hypot(p.vx - q.x, p.vz - q.z) < 14)) continue; d.e = e; d.s = s; d.dir = dir; d.vx = q.x; d.vz = q.z; d.yaw = Math.atan2(-q.tz * dir, q.tx * dir); d.v = d.want; d.blockT = 0; break; } }
    const S = this.city.siec.auta, C = this.cars, L = this.list, o = this._o || (this._o = {}), q = this._o2 || (this._o2 = {});
    for (let k = L.length - 1; k >= 0; k--) { const d = L[k]; if (C.state[d.i] !== 1 || C.squash[d.i] < 0.99) L.splice(k, 1); }
    for (const d of L) {
      let E = S.k[d.e], flee = null, fd = 1e9;
      for (const t of threats) { const dd = Math.hypot(t.x - d.vx, t.z - d.vz); if (dd < t.r * 1.3 && dd < fd) { fd = dd; flee = t; } }
      let want = flee ? 19 : d.want; const przod = d.dir > 0 ? E.L - d.s : d.s; if (!flee && przod < 9) want = Math.min(want, 5.5);
      S.punkt(d.e, d.s, 0, o); const fx = o.tx * d.dir, fz = o.tz * d.dir;
      if (flee && ((flee.x - d.vx) * fx + (flee.z - d.vz) * fz) > 0 && fd < flee.r && Math.random() < dt * 1.5) { d.dir = -d.dir; d.v = 0; }
      // auto z przodu (na tym samym albo następnym odcinku), gruz, pieszy gracz
      for (const p of L) { if (p === d) continue; const dx = p.vx - d.vx, dz = p.vz - d.vz, w = dx * fx + dz * fz; if (w > 0 && w < 15 && Math.abs(dx * fz - dz * fx) < 1.6 && Math.cos(p.yaw - d.yaw) > 0) want = Math.min(want, Math.max(0, (w - 6.5) * 1.2)); }
      const nx = d.vx + fx * 4.5, nz = d.vz + fz * 4.5; if (this.city.groundAt(nx, nz) > 1 || this.city.staticAt(nx, 1, nz) >= 0) { want = 0; d.blockT += dt; } else d.blockT = 0;
      if (this.stopAt && Math.hypot(this.stopAt.x - nx, this.stopAt.z - nz) < 5) want = 0;
      d.v += Math.max(-14 * dt, Math.min(5 * dt, want - d.v)); d.s += d.v * dt * d.dir;
      if (d.s < 0 || d.s > E.L) { const w = d.s < 0 ? E.a : E.b, nad = d.s < 0 ? -d.s : d.s - E.L, n = S.dalej(w, d.e, flee); if (n === d.e || n < 0) { d.dir = -d.dir; d.s = Math.max(0, Math.min(E.L, d.s)); } else { d.e = n; E = S.k[n]; d.dir = E.a === w ? 1 : -1; d.s = d.dir > 0 ? Math.min(nad, E.L) : Math.max(0, E.L - nad); } }
      if (d.blockT > 2.5) { d.dir = -d.dir; d.blockT = 0; d.v = 0; }
      S.punkt(d.e, d.s, d.dir * E.szer * 0.24, q); const k = Math.min(1, dt * 5); d.vx += (q.x - d.vx) * k; d.vz += (q.z - d.vz) * k;
      const ty = Math.atan2(-q.tz * d.dir, q.tx * d.dir); d.yaw += Math.atan2(Math.sin(ty - d.yaw), Math.cos(ty - d.yaw)) * Math.min(1, dt * 4.5);
      const i = d.i; C.p[i * 3] = d.vx; C.p[i * 3 + 1] = 0.8; C.p[i * 3 + 2] = d.vz; _q.setFromAxisAngle(_y, d.yaw); C.q[i * 4] = _q.x; C.q[i * 4 + 1] = _q.y; C.q[i * 4 + 2] = _q.z; C.q[i * 4 + 3] = _q.w;
    }
  }
  update(dt, threats, oko) {
    if (this.city.siec) return this.updateS(dt, threats, oko);
    const C = this.cars, L = this.list;
    // kolejność na pasach: auto przed sobą
    const lanes = new Map();
    for (let k = L.length - 1; k >= 0; k--) {
      const d = L[k];
      if (C.state[d.i] !== 1 || C.squash[d.i] < 0.99) { L.splice(k, 1); continue; }
      const key = d.ax * 10000 + d.c * 10 + d.dir; let l = lanes.get(key); if (!l) lanes.set(key, l = []); l.push(d);
    }
    for (const l of lanes.values()) { l.sort((a, b) => (a.s - b.s) * a.dir); for (let k = 0; k < l.length; k++) l[k].ahead = l[k + 1] || null; }
    for (const d of L) {
      const { x, z } = this.lanePos(d);
      // zagrożenie: ucieczka (szybciej, skręt od potwora)
      let flee = null, fd = 1e9;
      for (const t of threats) { const dd = Math.hypot(t.x - x, t.z - z); if (dd < t.r * 1.3 && dd < fd) { fd = dd; flee = t; } }
      let want = flee ? 22 : d.want;
      if (flee) { const tow = d.ax === 0 ? (flee.z - z) * d.dir : (flee.x - x) * d.dir; if (tow > 0 && fd < flee.r) want = 4; }      // jedzie w stronę potwora: hamuje, skręci na najbliższym skrzyżowaniu
      if (d.ahead) { const gap = (d.ahead.s - d.s) * d.dir - 6.5; want = Math.min(want, Math.max(0, gap * 1.2)); }
      // gruz, bryły albo stojący budynek na pasie
      const nx = x + (d.ax === 1 ? d.dir * 4 : 0), nz = z + (d.ax === 0 ? d.dir * 4 : 0);
      if (this.city.groundAt(nx, nz) > 1 || this.city.staticAt(nx, 1, nz) >= 0) { want = 0; d.blockT += dt; } else d.blockT = 0;
      if (this.stopAt && Math.hypot(this.stopAt.x - nx, this.stopAt.z - nz) < 5) want = 0;
      d.v += Math.max(-14 * dt, Math.min(5 * dt, want - d.v));
      const s0 = d.s;
      d.s += d.v * dt * d.dir;
      // przejazd przez skrzyżowanie: czasem skręt, na końcu miasta zawsze
      for (const l of LINES) {
        if ((s0 - l) * d.dir < 0 && (d.s - l) * d.dir >= 0) {
          const end = Math.abs(l) >= EDGE - 1;
          if (end || Math.random() < (flee ? 0.7 : 0.3)) { this.turn(d, l, flee); break; }
        }
      }
      if (d.blockT > 2.5) { d.dir = -d.dir; d.blockT = 0; d.v = 0; }      // zawraca
      const { x: px, z: pz } = this.lanePos(d);
      const k = Math.min(1, dt * 5);
      d.vx += (px - d.vx) * k; d.vz += (pz - d.vz) * k;
      const ty = this.yawOf(d); d.yaw += Math.atan2(Math.sin(ty - d.yaw), Math.cos(ty - d.yaw)) * Math.min(1, dt * 4);
      const i = d.i;
      C.p[i * 3] = d.vx; C.p[i * 3 + 1] = 0.8; C.p[i * 3 + 2] = d.vz;
      _q.setFromAxisAngle(_y, d.yaw); C.q[i * 4] = _q.x; C.q[i * 4 + 1] = _q.y; C.q[i * 4 + 2] = _q.z; C.q[i * 4 + 3] = _q.w;
    }
  }
  moving() { return this.list.filter((d) => d.v > 1).length; }
}
