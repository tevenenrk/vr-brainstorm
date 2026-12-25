import * as THREE from 'three';
import { CW, CH } from './city.js';

const G = 9.81;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color();

// ---------- odłamki, gruz, samochody (proste bryły z obrotem, lądują na gruncie/stropach) ----------
export class Bodies {
  constructor(parent, city, geo, cap, mat) {
    this.city = city; this.cap = cap;
    this.mesh = new THREE.InstancedMesh(geo, mat || new THREE.MeshLambertMaterial({ color: 0xffffff }), cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.count = 0;
    parent.add(this.mesh);
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.w = new Float32Array(cap * 3);
    this.q = new Float32Array(cap * 4); this.s = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3);
    this.state = new Int8Array(cap).fill(-1);      // -1 wolny, 0 w ruchu, 1 śpi, 2 trzymany
    this.kind = new Uint8Array(cap); this.life = new Float32Array(cap); this.mass = new Float32Array(cap); this.age = new Float32Array(cap);
    this.hi = 0; this.ring = 0; this.onLand = null; this.onHit = null; this.squash = new Float32Array(cap).fill(1);
  }
  clear() { this.state.fill(-1); this.hi = 0; this.mesh.count = 0; }
  alloc() {
    for (let k = 0; k < this.cap; k++) { const i = (this.ring + k) % this.cap; if (this.state[i] === -1) { this.ring = (i + 1) % this.cap; return i; } }
    // brak miejsca: najstarszy śpiący
    let best = -1, ba = -1;
    for (let i = 0; i < this.cap; i++) if (this.state[i] === 1 && this.age[i] > ba) { ba = this.age[i]; best = i; }
    return best;
  }
  spawn(o) {
    const i = this.alloc(); if (i < 0) return -1;
    this.p.set([o.p.x, o.p.y, o.p.z], i * 3); this.v.set(o.v ? [o.v.x, o.v.y, o.v.z] : [0, 0, 0], i * 3);
    this.w.set(o.w || [(Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6], i * 3);
    const qq = o.q || _q.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    this.q.set([qq.x, qq.y, qq.z, qq.w], i * 4);
    this.s.set(o.s, i * 3);
    _c.set(o.color ?? 0x888888); this.col.set([_c.r, _c.g, _c.b], i * 3);
    this.state[i] = o.sleep ? 1 : 0; this.kind[i] = o.kind || 0; this.life[i] = o.life ?? 1e9; this.age[i] = 0; this.squash[i] = 1;
    this.mass[i] = o.mass ?? o.s[0] * o.s[1] * o.s[2] / (CW * CH * CW);
    if (i >= this.hi) this.hi = i + 1;
    return i;
  }
  pos(i, out = new THREE.Vector3()) { return out.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); }
  vel(i, out = new THREE.Vector3()) { return out.set(this.v[i * 3], this.v[i * 3 + 1], this.v[i * 3 + 2]); }
  setVel(i, v) { this.v[i * 3] = v.x; this.v[i * 3 + 1] = v.y; this.v[i * 3 + 2] = v.z; if (this.state[i] === 1) this.state[i] = 0; }
  // pchnięcie wszystkiego w kuli (dłoń, stopa, ogon)
  push(c, r, vel, gain = 0.9) {
    let n = 0; const sp = vel.length();
    for (let i = 0; i < this.hi; i++) {
      if (this.state[i] < 0 || this.state[i] === 2) continue;
      const dx = this.p[i * 3] - c.x, dy = this.p[i * 3 + 1] - c.y, dz = this.p[i * 3 + 2] - c.z, rr = r + this.s[i * 3] * 0.5;
      if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      this.v[i * 3] = vel.x * gain + (dx / d) * sp * 0.3 + (Math.random() - 0.5) * sp * 0.15;
      this.v[i * 3 + 1] = Math.max(vel.y * gain, 0) + sp * (0.15 + Math.random() * 0.2);
      this.v[i * 3 + 2] = vel.z * gain + (dz / d) * sp * 0.3 + (Math.random() - 0.5) * sp * 0.15;
      for (let k = 0; k < 3; k++) this.w[i * 3 + k] = (Math.random() - 0.5) * 8;
      this.state[i] = 0; n++;
    }
    return n;
  }
  nearest(c, r, minSize = 0) {
    let best = -1, bd = r;
    for (let i = 0; i < this.hi; i++) {
      if (this.state[i] < 0 || this.state[i] === 2 || this.s[i * 3] < minSize) continue;
      const d = Math.hypot(this.p[i * 3] - c.x, this.p[i * 3 + 1] - c.y, this.p[i * 3 + 2] - c.z) - this.s[i * 3] * 0.4;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  update(dt) {
    const C = this.city;
    for (let i = 0; i < this.hi; i++) {
      const st = this.state[i]; if (st < 0) continue;
      this.age[i] += dt;
      if (this.life[i] < 1e8) { this.life[i] -= dt; if (this.life[i] <= 0) { this.state[i] = -1; continue; } }
      if (st !== 0) continue;
      const k3 = i * 3;
      this.v[k3 + 1] -= G * dt;
      const ox = this.p[k3], oy = this.p[k3 + 1], oz = this.p[k3 + 2];
      const vx = this.v[k3], vy = this.v[k3 + 1], vz = this.v[k3 + 2], sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const steps = Math.min(6, Math.max(1, Math.ceil(sp * dt / 2)));
      const hh = Math.max(this.s[k3 + 1], Math.min(this.s[k3], this.s[k3 + 2])) * 0.42 * this.squash[i];
      for (let s = 0; s < steps; s++) {
        const h = dt / steps;
        let nx = this.p[k3] + this.v[k3] * h, ny = this.p[k3 + 1] + this.v[k3 + 1] * h, nz = this.p[k3 + 2] + this.v[k3 + 2] * h;
        // ciężkie rzucone przedmioty uderzają w budynki
        if (this.mass[i] > 0.25 && sp > 14) {
          const id = C.staticAt(nx, ny, nz);
          if (id >= 0) {
            if (this.onHit) this.onHit(i, id, sp);
            this.v[k3] *= 0.35; this.v[k3 + 1] *= 0.35; this.v[k3 + 2] *= 0.35;
            nx = this.p[k3]; nz = this.p[k3 + 2];
          }
        } else if (C.staticAt(nx, ny, nz) >= 0 && C.staticAt(this.p[k3], ny, this.p[k3 + 2]) < 0) { this.v[k3] *= -0.25; this.v[k3 + 2] *= -0.25; nx = this.p[k3]; nz = this.p[k3 + 2]; }
        const f = C.floorAt(nx, this.p[k3 + 1] + 0.3, nz) + hh;
        if (ny < f) {
          ny = f;
          const impact = -this.v[k3 + 1];
          if (impact > 3 && this.onLand) this.onLand(i, impact);
          this.v[k3 + 1] = impact > 2 ? impact * 0.22 : 0;
          this.v[k3] *= 0.55; this.v[k3 + 2] *= 0.55;
          for (let k = 0; k < 3; k++) this.w[k3 + k] *= 0.55;
        }
        this.p[k3] = nx; this.p[k3 + 1] = ny; this.p[k3 + 2] = nz;
      }
      // obrót
      const wx = this.w[k3], wy = this.w[k3 + 1], wz = this.w[k3 + 2], wl = Math.sqrt(wx * wx + wy * wy + wz * wz);
      if (wl > 1e-3) {
        _q.setFromAxisAngle(_v.set(wx / wl, wy / wl, wz / wl), wl * dt);
        const a = new THREE.Quaternion(this.q[i * 4], this.q[i * 4 + 1], this.q[i * 4 + 2], this.q[i * 4 + 3]).premultiply(_q);
        this.q[i * 4] = a.x; this.q[i * 4 + 1] = a.y; this.q[i * 4 + 2] = a.z; this.q[i * 4 + 3] = a.w;
      }
      // uśpienie: leży i prawie się nie rusza
      const moved = Math.abs(this.p[k3] - ox) + Math.abs(this.p[k3 + 1] - oy) + Math.abs(this.p[k3 + 2] - oz);
      if (moved < 0.02 && Math.abs(this.v[k3 + 1]) < 0.5 && this.age[i] > 0.3) {
        this.state[i] = 1;
        if (this.kind[i] === 0 && this.life[i] > 1e8) C.addRubble(this.p[k3], this.p[k3 + 2], this.s[k3] * this.s[k3 + 1] * this.s[k3 + 2]);
      }
    }
  }
  render() {
    let top = 0;
    for (let i = 0; i < this.hi; i++) {
      if (this.state[i] < 0) { this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      top = i + 1;
      _q.set(this.q[i * 4], this.q[i * 4 + 1], this.q[i * 4 + 2], this.q[i * 4 + 3]);
      _s.set(this.s[i * 3], this.s[i * 3 + 1] * this.squash[i], this.s[i * 3 + 2]);
      if (this.life[i] < 0.6) _s.multiplyScalar(Math.max(0.01, this.life[i] / 0.6));
      _m.compose(_v.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]), _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, _c.setRGB(this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]));
    }
    this.hi = top; this.mesh.count = top;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  active() { let n = 0; for (let i = 0; i < this.hi; i++) if (this.state[i] >= 0) n++; return n; }
}

// ---------- pył (miękkie billboardy, jeden draw call) ----------
function puffTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  for (let k = 0; k < 16; k++) { const x = 64 + (Math.random() - 0.5) * 56, y = 64 + (Math.random() - 0.5) * 56, r = 20 + Math.random() * 26; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
  c.globalCompositeOperation = 'destination-in';
  const e = c.createRadialGradient(64, 64, 18, 64, 64, 64); e.addColorStop(0, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = e; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
export class Dust {
  constructor(scene, cap = 1600) {
    this.cap = cap; this.n = 0;
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pa', this.a); geo.setAttribute('pb', this.b); geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: puffTex() }, fogCol: { value: scene.fog.color }, fogD: { value: scene.fog.density }, invS: { value: 1 } },
      vertexShader: `uniform float fogD; uniform float invS; attribute vec4 pa; attribute vec4 pb; varying vec2 vUv; varying vec4 vC; varying float vFog; varying float vY;
        void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0); float c = cos(pb.w), s = sin(pb.w);
          vec2 o = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * pa.w; mv.xy += o * invS;     // widok jest w skali gracza
          vY = pa.y + dot(o, viewMatrix[1].xy) / length(viewMatrix[1].xyz);      // wysokość nad ziemią: kłąb zanika przy gruncie zamiast ucinać się prosto
          gl_Position = projectionMatrix * mv; vUv = uv; float d = -mv.z; vFog = 1.0 - exp(-fogD * fogD * d * d);
          vC = vec4(pb.x, 0.0, 0.0, pb.y * smoothstep(1.5, 13.0, d / invS)); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogCol; varying vec2 vUv; varying vec4 vC; varying float vFog; varying float vY;
        void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vC.a * smoothstep(-0.5, 5.0, vY); if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(vC.x) * vec3(1.0, 0.95, 0.87) * (0.76 + 0.34 * vUv.y) * (0.88 + 0.24 * t.a), fogCol, vFog), a); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    scene.add(this.mesh);
    this.list = [];
  }
  clear() { this.list.length = 0; }
  // jasność 0..1, rozmiar startowy/końcowy (m), czas życia
  // rise: wypór (m/s²) — dym unosi się wysoko, pył opada
  spawn(p, v, s0, s1, life, bright = 0.62, alpha = 0.7, rise = 0.1) {
    if (this.list.length >= this.cap) this.list.shift();
    const o = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, s0, s1, life, t: 0, br: bright, al: alpha, rot: Math.random() * 6, sp: (Math.random() - 0.5) * 0.4, rise, fala: 0 };
    this.list.push(o); return o;
  }
  update(dt) {
    const A = this.a.array, Bb = this.b.array;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]; d.t += dt;
      if (d.t >= d.life) { this.list.splice(i, 1); continue; }
      const k = Math.exp(-dt * (d.fala ? 0.42 : 0.9));
      d.vx *= k; d.vy = d.vy * k + d.rise * dt; d.vz *= k;
      // fala pyłu toczy się przy ziemi i wspina po ścianach, na które wpadnie
      if (d.fala && this.city) { d.fala -= dt; if (d.fala < 0.02) { d.fala = 0.14 + Math.random() * 0.08; if (this.city.staticAt(d.x + d.vx * 0.35, 4, d.z + d.vz * 0.35) >= 0) { const s = Math.hypot(d.vx, d.vz), l = Math.random() < 0.5 ? 1 : -1, x = d.vx; d.vx = -d.vz * 0.6 * l; d.vz = x * 0.6 * l; d.vy += s * 0.3; } } }
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rot += d.sp * dt;
    }
    for (const d of this.list) {
      const u = d.t / d.life, s = d.s0 + (d.s1 - d.s0) * (1 - (1 - u) ** 2);
      A[n * 4] = d.x; A[n * 4 + 1] = d.y; A[n * 4 + 2] = d.z; A[n * 4 + 3] = s;
      Bb[n * 4] = d.br; Bb[n * 4 + 1] = d.al * Math.min(1, u * 8) * (1 - u) ** 1.1; Bb[n * 4 + 2] = 0; Bb[n * 4 + 3] = d.rot;
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.a.needsUpdate = true; this.b.needsUpdate = true;
  }
}

// ---------- bryły, które straciły podparcie: bryła sztywna z kontaktami kulowymi ----------
const RS = 1.75;           // promień kuli kontaktowej segmentu
const CRUSH_V = 3.2, CRUSH_K = 0.55, RUCHOME = 18;      // RUCHOME: najwięcej jednocześnie spadających brył
const SAS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
export class Clusters {
  constructor(city) { this.city = city; this.list = []; this.nextId = 0; this.onImpact = null; this.onBreakOff = null; this.onSettle = null; }
  clear() { this.list.length = 0; }
  // pivot: miejsce, gdzie bryła ostatnio miała podparcie; pad: kierunek przewracania (gdy budynek traci równowagę)
  create(b, ids, pivot, pad) {
    const C = this.city, n = ids.length, com = new THREE.Vector3(), off = new Float32Array(n * 3);
    for (const id of ids) com.x += C.cpos[id * 3], com.y += C.cpos[id * 3 + 1], com.z += C.cpos[id * 3 + 2];
    com.divideScalar(n);
    ids.forEach((id, k) => { off[k * 3] = C.cpos[id * 3] - com.x; off[k * 3 + 1] = C.cpos[id * 3 + 1] - com.y; off[k * 3 + 2] = C.cpos[id * 3 + 2] - com.z; });
    const w = new THREE.Vector3();
    if (pad) w.set(pad.z, 0, -pad.x).multiplyScalar(0.16);
    else if (pivot) {      // przechył: środek ciężkości opada na stronę bez podpór
      const arm = com.clone().sub(pivot); arm.y = 0; const L = arm.length();
      if (L > 0.5) w.copy(arm.cross(new THREE.Vector3(0, -1, 0)).normalize().multiplyScalar(Math.min(0.5, 0.06 + L * 0.03)));
    }
    const cl = this.nowa(b, ids.slice(), off, com, new THREE.Quaternion(), new THREE.Vector3(0, pad ? 0 : -0.4, 0), w);
    this.place(cl); return cl;
  }
  // bryła sztywna z listy segmentów; off: położenia względem środka w osiach bryły
  nowa(b, ids, off, com, q, v, w) {
    const C = this.city, n = ids.length, e = [0, 0, 0, 0, 0, 0, 0, 0, 0], box = (CW * CW + CH * CH) / 12;
    for (let k = 0; k < n; k++) {
      const x = off[k * 3], y = off[k * 3 + 1], z = off[k * 3 + 2];
      e[0] += y * y + z * z + box; e[4] += x * x + z * z + box; e[8] += x * x + y * y + box;
      e[1] -= x * y; e[3] -= x * y; e[2] -= x * z; e[6] -= x * z; e[5] -= y * z; e[7] -= y * z;
    }
    const Iinv = new THREE.Matrix3().fromArray(e).multiplyScalar(b.T.density).invert();
    const cl = { id: this.nextId++, b, ids, alive: new Uint8Array(n).fill(1), wew: new Uint8Array(n), off, pos: com, q, v, w, mass: n * b.T.density, Iinv, sleepT: 0, asleep: false, age: 0, m: new THREE.Matrix4(), nAlive: n, bylo: n, pekT: 0.25, pylT: 0, zgiety: false, R: 0 };
    for (let k = 0; k < n; k++) cl.R = Math.max(cl.R, Math.hypot(off[k * 3], off[k * 3 + 1], off[k * 3 + 2]));
    for (const id of ids) { C.st[id] = 1; C.clusterOf[id] = cl.id; }
    this.list.push(cl); this.wnetrze(cl); return cl;
  }
  // segmenty otoczone ze wszystkich stron nie dotykają niczego — nie trzeba dla nich szukać styków
  wnetrze(cl) {
    const C = this.city, b = cl.b;
    for (let k = 0; k < cl.ids.length; k++) {
      const id = cl.ids[k], x = C.cx[id], y = C.cy[id], z = C.cz[id]; let w = 1;
      for (const [dx, dy, dz] of SAS) { const j = C.idAt(b, x + dx, y + dy, z + dz); if (j < 0 || C.st[j] !== 1 || C.clusterOf[j] !== cl.id) { w = 0; break; } }
      cl.wew[k] = w;
    }
  }
  // po ubytkach: rozłączone kawałki lecą dalej osobno; ciecie(id) → numer strony pęknięcia (opcjonalnie)
  rozdziel(cl, ciecie) {
    const C = this.city, b = cl.b, nr = this._nr || (this._nr = new Map()), czesci = []; nr.clear();
    for (let k = 0; k < cl.ids.length; k++) if (cl.alive[k]) { if (C.st[cl.ids[k]] !== 1) cl.alive[k] = 0; else nr.set(cl.ids[k], k); }
    for (const [id0, k0] of nr) {
      if (k0 < 0) continue; const cz = [k0]; nr.set(id0, -1);
      for (let i = 0; i < cz.length; i++) {
        const id = cl.ids[cz[i]], x = C.cx[id], y = C.cy[id], z = C.cz[id], s = ciecie ? ciecie(id) : 0;
        for (const [dx, dy, dz] of SAS) { const j = C.idAt(b, x + dx, y + dy, z + dz); if (j < 0) continue; const kj = nr.get(j); if (kj === undefined || kj < 0 || (ciecie && ciecie(j) !== s)) continue; nr.set(j, -1); cz.push(kj); }
      }
      czesci.push(cz);
    }
    cl.nAlive = czesci.reduce((s, c) => s + c.length, 0); cl.bylo = cl.nAlive;
    if (czesci.length < 2) { this.wnetrze(cl); return 1; }
    const r = new THREE.Vector3(), D = new THREE.Vector3(0, -1, 0); let zywe = 0;
    for (const cz of czesci) {
      if (cz.length <= 2) { for (const k of cz) { cl.alive[k] = 0; C.breakChunk(cl.ids[k], D, 4 + cl.v.length() * 0.4, 'fall'); } continue; }
      const m = cz.length, off = new Float32Array(m * 3), c = new THREE.Vector3();
      for (const k of cz) c.x += cl.off[k * 3], c.y += cl.off[k * 3 + 1], c.z += cl.off[k * 3 + 2]; c.divideScalar(m);
      cz.forEach((k, i) => { off[i * 3] = cl.off[k * 3] - c.x; off[i * 3 + 1] = cl.off[k * 3 + 1] - c.y; off[i * 3 + 2] = cl.off[k * 3 + 2] - c.z; });
      r.copy(c).applyQuaternion(cl.q);
      const v = cl.w.clone().cross(r).add(cl.v).addScaledVector(r, 0.03), w = cl.w.clone().multiplyScalar(0.8).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25));
      const n = this.nowa(b, cz.map((k) => cl.ids[k]), off, r.clone().add(cl.pos), cl.q.clone(), v, w); n.age = Math.min(cl.age, 25); n.touchT = (cl.touchT || 0) * 0.5; n.pekT = 0.45; n.zgiety = cl.zgiety; n.crushT = cl.crushT; zywe++;
    }
    cl.nAlive = 0; cl.alive.fill(0); return zywe;
  }
  // bryła pęka w poprzek najdłuższego wymiaru, w pobliżu miejsca uderzenia; linia pęknięcia jest postrzępiona
  peknij(cl, id0) {
    const C = this.city, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], K = [C.cx, C.cy, C.cz];
    for (let k = 0; k < cl.ids.length; k++) if (cl.alive[k]) for (let a = 0; a < 3; a++) { const v = K[a][cl.ids[k]]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    let os = 0, L = 0; for (let a = 0; a < 3; a++) { const d = (hi[a] - lo[a] + 1) * (0.85 + Math.random() * 0.3); if (d > L) { L = d; os = a; } }
    L = hi[os] - lo[os] + 1; if (L < 3) return false;
    let gdzie = K[os][id0] + (Math.random() < 0.5 ? 0 : 1); if (gdzie < lo[os] + L * 0.25 || gdzie > hi[os] - L * 0.2) gdzie = lo[os] + Math.round(L * (0.35 + Math.random() * 0.3));
    const p = K[os], a = K[(os + 1) % 3], b = K[(os + 2) % 3], f = 1 + Math.random() * 9, D = new THREE.Vector3(0, -1, 0);
    const strona = (id) => p[id] + Math.round(Math.sin(a[id] * 2.1 + f) * 0.7 + Math.sin(b[id] * 1.7 + f * 2) * 0.6) >= gdzie ? 1 : 0;
    // na samym pęknięciu część segmentów idzie w drobny gruz
    for (let k = 0; k < cl.ids.length; k++) if (cl.alive[k] && Math.abs(p[cl.ids[k]] - gdzie) <= 1 && Math.random() < 0.22) { cl.alive[k] = 0; C.breakChunk(cl.ids[k], D, 5 + cl.v.length() * 0.35, 'crush'); }
    if (this.onPeka) this.onPeka(cl, cl.ids.length > 40 ? 1 : 0.6);
    return this.rozdziel(cl, strona) > 1;
  }
  place(cl) {
    const C = this.city, M = _m, ry = cl.b.ry;
    cl.m.compose(cl.pos, cl.q, _s.set(1, 1, 1));
    for (let k = 0; k < cl.ids.length; k++) {
      if (!cl.alive[k]) continue;
      const id = cl.ids[k];
      if (C.st[id] === 2) { cl.alive[k] = 0; cl.nAlive--; continue; }
      M.makeTranslation(cl.off[k * 3], cl.off[k * 3 + 1], cl.off[k * 3 + 2]).multiply(ry).premultiply(cl.m);
      C.setClusterMatrix(id, M);
    }
  }
  worldOf(cl, k, out) { return out.set(cl.off[k * 3], cl.off[k * 3 + 1], cl.off[k * 3 + 2]).applyQuaternion(cl.q).add(cl.pos); }
  // uderzenie w bryłę z zewnątrz (dłoń, ogon): pęd + obrażenia
  hit(cl, k, point, vel, E, dir) {
    const C = this.city, id = cl.ids[k];
    if (cl.asleep && E > 30) { cl.asleep = false; cl.sleepT = 0; cl.touchT = 0; cl.age = Math.min(cl.age, 30); for (let j = 0; j < cl.ids.length; j++) if (cl.alive[j]) { C.st[cl.ids[j]] = 1; C.dropCol(cl.ids[j]); } }
    if (!cl.asleep) {
      const r = point.clone().sub(cl.pos), J = vel.clone().multiplyScalar(Math.min(6, E / 60));
      cl.v.addScaledVector(J, 1 / cl.mass);
      cl.w.add(r.cross(J).applyMatrix3(this.worldIinv(cl)));
    }
    C.impact(id, E, dir, 'hit');
  }
  worldIinv(cl) {
    const R = new THREE.Matrix3().setFromMatrix4(_m.makeRotationFromQuaternion(cl.q));
    return R.clone().multiply(cl.Iinv).multiply(R.transpose());
  }
  // siatka segmentów poruszających się brył (kontakty bryła–bryła): komórka 4 m
  buildHash() {
    const H = this.hash || (this.hash = new Map()); H.clear();
    const c = new THREE.Vector3();
    for (const cl of this.list) {
      cl.sasiad = false; if (cl.asleep || cl.nAlive <= 0) continue;
      // tylko bryły, które mają inną spadającą bryłę w zasięgu, i tylko ich zewnętrzne segmenty
      for (const o of this.list) if (o !== cl && !o.asleep && o.nAlive > 0 && o.pos.distanceTo(cl.pos) < o.R + cl.R + 2 * RS + 1) { cl.sasiad = true; break; }
      if (!cl.sasiad) continue;
      for (let k = 0; k < cl.ids.length; k++) {
        if (!cl.alive[k] || cl.wew[k]) continue;
        this.worldOf(cl, k, c);
        const key = (Math.floor(c.x / 4) + 512) * 1048576 + (Math.floor(c.y / 4) + 64) * 1024 + (Math.floor(c.z / 4) + 512);
        let l = H.get(key); if (!l) H.set(key, l = []);
        l.push(cl, c.x - cl.pos.x, c.y - cl.pos.y, c.z - cl.pos.z);
      }
    }
  }
  update(dt) {
    // obliczenia zajmują za dużo klatki: styki dużych brył liczone są rzadziej
    const t0 = performance.now(); this.licz(dt); this.koszt = (this.koszt || 0) * 0.85 + (performance.now() - t0) * 0.15;
  }
  licz(dt) {
    const C = this.city, SUB = Math.max(2, Math.min(4, Math.ceil(dt / 0.0095))), h = dt / SUB; this.nrKl = (this.nrKl || 0) + 1;      // w goglach (72 kl./s) 2 podkroki, przy wolniejszym obrazie więcej
    if (this.list.length > 1) this.buildHash(); else if (this.hash) this.hash.clear();
    let ruch = 0; for (const c of this.list) if (!c.asleep) ruch++;
    for (let ci = this.list.length - 1; ci >= 0; ci--) {
      const cl = this.list[ci];
      if (cl.nAlive <= 0) { this.list.splice(ci, 1); continue; }
      if (cl.asleep) continue;
      cl.age += dt;
      let contacts = 0, supp = null, udV = 0, udId = -1; cl.pekT -= dt; cl.pylT -= dt;
      const blisko = C.near(cl.pos.x, cl.pos.z, cl.R + 4, this._bl || (this._bl = []));      // stojące budynki w pobliżu: raz na klatkę dla całej bryły
      for (let s = 0; s < SUB; s++) {
        cl.v.y = Math.min(cl.v.y, 5) - G * h; const wm = cl.w.length(); if (wm > 2.4) cl.w.multiplyScalar(2.4 / wm);
        cl.pos.addScaledVector(cl.v, h);
        const wl = cl.w.length();
        if (wl > 1e-5) cl.q.premultiply(_q.setFromAxisAngle(_v.copy(cl.w).divideScalar(wl), wl * h)).normalize();
        const Iw = this.worldIinv(cl);
        const list = [], M = cl.m.compose(cl.pos, cl.q, _s.set(1, 1, 1)).elements, off = cl.off, co = Math.min(4, (cl.nAlive > 70 ? 2 : 1) + (cl.nAlive > 24 && this.koszt > 2.5 ? this.koszt > 4.5 ? 2 : 1 : 0)), reszta = (this.nrKl + s) % co;      // duże bryły: co drugi segment na zmianę
        const c = new THREE.Vector3();
        const obok = this._ob || (this._ob = []); obok.length = 0; if (cl.sasiad) for (const o of this.list) if (o !== cl && !o.asleep && o.nAlive > 0 && o.pos.distanceTo(cl.pos) < o.R + cl.R + 2 * RS + 1) obok.push(o);
        for (let k = 0; k < cl.ids.length; k++) {
          if (!cl.alive[k]) continue;
          if (C.st[cl.ids[k]] === 2) { cl.alive[k] = 0; cl.nAlive--; continue; }
          if (cl.wew[k] || (co > 1 && k % co !== reszta)) continue;
          { const x = off[k * 3], y = off[k * 3 + 1], z = off[k * 3 + 2]; c.set(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]); }
          const g = C.groundAt(c.x, c.z, c.y);
          if (c.y - RS < g) list.push(k, -1, c.x, g, c.z, 0, 1, 0, g - (c.y - RS));
          const hits = C.sphere(c, RS, this._sp || (this._sp = []), blisko);
          for (let j = 0; j < hits.length; j += 5) {
            const d = hits[j + 4];
            let nx = c.x - hits[j + 1], ny = c.y - hits[j + 2], nz = c.z - hits[j + 3];
            if (d < 1e-3) { nx = 0; ny = 1; nz = 0; } else { nx /= d; ny /= d; nz /= d; }
            list.push(k, hits[j], hits[j + 1], hits[j + 2], hits[j + 3], nx, ny, nz, RS - d);
          }
          // inne spadające bryły: kule segmentów nie przenikają się (punkt styku w połowie)
          let bl = false; for (let j = 0; j < obok.length && !bl; j++) { const o = obok[j], x = c.x - o.pos.x, y = c.y - o.pos.y, z = c.z - o.pos.z, q = o.R + RS * 1.7 + 0.5; bl = x * x + y * y + z * z < q * q; }
          if (bl) {
            const gx = Math.floor(c.x / 4), gy = Math.floor(c.y / 4), gz = Math.floor(c.z / 4);
            for (let ax = gx - 1; ax <= gx + 1; ax++) for (let ay = gy - 1; ay <= gy + 1; ay++) for (let az = gz - 1; az <= gz + 1; az++) {
              const l = this.hash.get((ax + 512) * 1048576 + (ay + 64) * 1024 + (az + 512)); if (!l) continue;
              for (let j = 0; j < l.length; j += 4) {
                const o = l[j]; if (o === cl) continue;
                const ox = o.pos.x + l[j + 1], oy = o.pos.y + l[j + 2], oz = o.pos.z + l[j + 3];
                let nx = c.x - ox, ny = c.y - oy, nz = c.z - oz; const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
                if (d >= RS * 1.7) continue;
                if (d < 1e-3) { nx = 0; ny = 1; nz = 0; } else { nx /= d; ny /= d; nz /= d; }
                list.push(k, -2, (c.x + ox) / 2, (c.y + oy) / 2, (c.z + oz) / 2, nx, ny, nz, (RS * 1.7 - d) * 0.5);
                (this._oth || (this._oth = new Map())).set(list.length - 9, o);
              }
            }
          }
        }
        const nC = list.length / 9; contacts += nC;
        if (!nC) continue;
        const r = new THREE.Vector3(), n = new THREE.Vector3(), vp = new THREE.Vector3(), tmp = new THREE.Vector3();
        let corr = 0;
        for (let j = 0; j < list.length; j += 9) {
          const k = list[j], sid = list[j + 1];
          if (!cl.alive[k]) continue;
          r.set(list[j + 2], list[j + 3], list[j + 4]).sub(cl.pos);
          n.set(list[j + 5], list[j + 6], list[j + 7]);
          vp.copy(cl.w).cross(r).add(cl.v);
          let mo = 0;
          if (sid === -2) { const o = this._oth.get(j); vp.sub(o.v); mo = o.mass; }
          if (n.y > 0.55 && sid !== -2) (supp || (supp = [])).push(k, sid);
          const vn = vp.dot(n);
          if (vn < 0) {
            // zgniatanie: to, w co bryła uderza, i jej własny segment
            if (-vn > udV) { udV = -vn; udId = cl.ids[k]; }
            if (vn < -CRUSH_V) {
              const E = 0.5 * Math.min(cl.mass, mo || 1e9, 3 + cl.mass / Math.max(1, nC)) * vn * vn * CRUSH_K;
              const dir = n.clone().negate();
              if (sid >= 0) C.impact(sid, E, dir, 'crush');
              const self = C.damageChunk(cl.ids[k], E * (sid >= 0 ? 0.55 : 0.8), n);
              if (self) { cl.alive[k] = 0; cl.nAlive--; }
              if (this.onImpact) this.onImpact(tmp.set(list[j + 2], list[j + 3], list[j + 4]), -vn, sid, cl);
            }
            const rn = tmp.copy(r).cross(n).applyMatrix3(Iw).cross(r);
            const denom = 1 / cl.mass + n.dot(rn) + (mo ? 1 / mo : 0);
            const jn = -(1.08) * vn / denom / Math.max(1, nC * 0.35);
            cl.v.addScaledVector(n, jn / cl.mass);
            cl.w.add(tmp.copy(r).cross(n).multiplyScalar(jn).applyMatrix3(Iw));
            // tarcie
            vp.copy(cl.w).cross(r).add(cl.v);
            const vt = vp.sub(n.clone().multiplyScalar(vp.dot(n)));
            const vtl = vt.length();
            if (vtl > 1e-3) {
              const jt = Math.min(0.6 * jn, vtl / denom);
              vt.divideScalar(vtl).multiplyScalar(-jt);
              cl.v.addScaledVector(vt, 1 / cl.mass);
              cl.w.add(tmp.copy(r).cross(vt).applyMatrix3(Iw));
            }
          }
          corr = Math.max(corr, list[j + 8]);
        }
        // wypchnięcie z przenikania (średni kierunek)
        if (corr > 0) {
          const avg = new THREE.Vector3();
          for (let j = 0; j < list.length; j += 9) avg.x += list[j + 5] * list[j + 8], avg.y += list[j + 6] * list[j + 8], avg.z += list[j + 7] * list[j + 8];
          if (avg.lengthSq() > 1e-8) cl.pos.addScaledVector(avg.normalize(), Math.min(corr, 0.4) * 0.35);
        }
      }
      if (this._oth) this._oth.clear();
      // ciężar: wysoka bryła oparta o grunt/ruinę miażdży swoje dolne piętro (zawalenie warstwa po warstwie, jak przy wyburzeniu)
      let crushing = false;
      if (supp) cl.crushT = 0.35; else cl.crushT = (cl.crushT || 0) - dt;
      if (cl.crushT > 0 && cl.nAlive > 20) {
        const c = _s, ys = this._ys || (this._ys = []); ys.length = 0;
        let minY = 1e9;
        for (let k = 0; k < cl.ids.length; k++) { if (!cl.alive[k]) continue; this.worldOf(cl, k, c); ys.push(k, c.y); if (c.y < minY) minY = c.y; }
        let layer = 0; for (let j = 0; j < ys.length; j += 2) if (ys[j + 1] < minY + 3) layer++;
        const ratio = cl.nAlive / Math.max(1, layer);
        if (ratio > 3) {
          crushing = true;
          const rate = Math.min(14, (ratio - 3) * 0.4) * dt, down = _v.set(0, -1, 0);
          for (let j = 0; j < ys.length; j += 2) {
            if (ys[j + 1] >= minY + 3) continue;
            const k = ys[j], id = cl.ids[k];
            if (C.damageChunk(id, C.hp[id] * rate * (0.8 + Math.random() * 0.4), down)) { cl.alive[k] = 0; cl.nAlive--; }
          }
          if (this.onMiazga) this.onMiazga(cl, ys, minY);
          if (supp) for (let j = 0; j < supp.length; j += 2) { const sid = supp[j + 1]; if (sid >= 0) C.damageChunk(sid, C.hp[sid] * rate / 3, down); }
        }
      }
      // pękanie: mocne uderzenie łamie dużą bryłę, a wysoka wieża przełamuje się już w trakcie przewracania
      if (cl.nAlive > 0 && cl.pekT <= 0 && ruch < RUCHOME) {
        let pek = false;
        if (udV > 6.5 && cl.nAlive >= 14 && Math.random() < 0.25 + cl.nAlive / 160 + (udV - 6.5) * 0.06) pek = true;
        else if (!cl.zgiety && cl.nAlive >= 50 && cl.w.length() > 0.32) { cl.zgiety = true; const d = _v.set(0, 1, 0).applyQuaternion(cl.q).y; if (d < 0.97) { pek = true; udId = -1; } }
        if (pek) { cl.pekT = 0.4; if (udId < 0) { let k = 0; while (!cl.alive[k]) k++; udId = cl.ids[k]; } if (this.peknij(cl, udId)) { ruch++; continue; } }
      }
      if (cl.nAlive > 0 && cl.nAlive < cl.bylo && (cl.spojT = (cl.spojT || 0) - dt) <= 0) { cl.spojT = 0.12; if (this.rozdziel(cl) !== 1) continue; }
      // kule kontaktowe toczyłyby się bez końca: opór toczenia i tarcie o podłoże przy kontakcie
      if (contacts > 0) { cl.w.multiplyScalar(Math.exp(-dt * 2.2)); cl.v.x *= Math.exp(-dt * 1.2); cl.v.z *= Math.exp(-dt * 1.2); cl.touchT = (cl.touchT || 0) + dt; }
      else cl.w.multiplyScalar(Math.exp(-dt * 0.15));
      this.place(cl);
      // uspokojenie: bryła leży
      if (contacts > 0 && cl.v.length() < 1.2 && cl.w.length() < 0.15 && !crushing) cl.sleepT += dt; else cl.sleepT = 0;
      if (cl.sleepT > 0.6 || (cl.touchT || 0) > (crushing ? 30 : 14) || cl.age > 50) {
        cl.asleep = true;
        const c = new THREE.Vector3();
        for (let k = 0; k < cl.ids.length; k++) if (cl.alive[k]) { C.st[cl.ids[k]] = 3; this.worldOf(cl, k, c); C.raiseCol(c.x, c.z, c.y + 1.6, cl.ids[k]); }
        if (this.onSettle) this.onSettle(cl);
      }
    }
  }
  // segmenty brył w kuli (do ciosów)
  sphere(p, r, cb) {
    const c = new THREE.Vector3();
    for (const cl of this.list) {
      if (cl.pos.distanceTo(p) > r + 200) continue;
      for (let k = 0; k < cl.ids.length; k++) {
        if (!cl.alive[k]) continue;
        this.worldOf(cl, k, c);
        if (c.distanceTo(p) < r + RS) cb(cl, k, c);
      }
    }
  }
  moving() { return this.list.filter((c) => !c.asleep).length; }
}
