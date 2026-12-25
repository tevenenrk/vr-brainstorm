import { szumTex } from '../reaper/szum.js';
import * as THREE from 'three';
import { Effects, shockRadius } from '../effects.js';

// Efekty trybu katastrof: miękkie obłoki (dym, ogień, pył, piana, iskry) rysowane jednym wywołaniem,
// lecący gruz, fale uderzeniowe i duże chmury (grzyb, słup wulkanu, chmury burzowe).
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const V3 = THREE.Vector3;

// ---------- tekstura 2×2: trzy kłęby i miękka poświata (RG: normalna, B: szum do żaru, A: krycie) ----------
function zrobAtlas(K = 128) {
  let a = 987654321; const los = () => { a = (Math.imul(a ^ (a >>> 15), 1 | a) + 0x6d2b79f5) | 0; return ((a ^ (a >>> 14)) >>> 0) / 4294967296; };
  const R = K * 2, D = new Uint8Array(R * R * 4);
  for (let f = 0; f < 4; f++) {
    const kule = [[0, 0, 0.6, 0]];
    for (let k = 0; k < 26; k++) { const an = los() * 6.283, r = Math.sqrt(los()) * 0.62; kule.push([Math.cos(an) * r, Math.sin(an) * r, 0.16 + los() * 0.2, 0.12 + (1 - r) * 0.42]); }
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
      const x = ((i + 0.5) / K) * 2 - 1, y = ((j + 0.5) / K) * 2 - 1, d = Math.hypot(x, y);
      const o = ((j + (f >> 1) * K) * R + i + (f & 1) * K) * 4;
      if (f === 3) { const s = Math.max(0, 1 - d); D[o] = D[o + 1] = 128; D[o + 2] = 255 * Math.min(1, s * 1.6); D[o + 3] = 255 * s * s * (3 - 2 * s); continue; }
      let best = -1, nx = x, ny = y, kr = 0;
      for (const [cx, cy, r, z] of kule) {
        const dx = x - cx, dy = y - cy, q = Math.hypot(dx, dy);
        if (q < r) { const h = z + Math.sqrt(r * r - q * q); if (h > best) { best = h; nx = (dx / r) * 0.6 + x * 0.55; ny = (dy / r) * 0.6 + y * 0.55; } }
        kr = Math.max(kr, 1 - q / (r * 1.22));
      }
      const kraw = Math.min(1, Math.max(0, kr * 3.4)) * Math.min(1, Math.max(0, (1 - d) * 5));
      D[o] = 128 + Math.max(-1, Math.min(1, nx)) * 127; D[o + 1] = 128 + Math.max(-1, Math.min(1, ny)) * 127;
      D[o + 2] = 255 * Math.min(1, Math.max(0, best)); D[o + 3] = 255 * kraw * kraw * (3 - 2 * kraw);
    }
  }
  const t = new THREE.DataTexture(D, R, R, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec3 iD;
uniform vec3 slonce;
varying vec2 vUv; varying vec4 vKol; varying vec2 vObr; varying vec2 vZar; varying vec3 vS; varying vec3 vG;
void main(){
  vec4 mv = modelViewMatrix * vec4(iA.xyz, 1.0);
  float sk = length(modelViewMatrix[0].xyz), r = iA.w * sk;
  vec2 c = position.xy, k;
  float co = cos(iC.x), si = sin(iC.x);
  vec3 dir = mat3(modelViewMatrix) * iD; float dl = length(dir.xy);
  if (dl > 1e-6) { vec2 o = dir.xy / dl; k = o * c.y * (r + dl) + vec2(o.y, -o.x) * c.x * r; co = 1.0; si = 0.0; }
  else k = vec2(c.x * co - c.y * si, c.x * si + c.y * co) * r;
  mv.xy += k;
  gl_Position = projectionMatrix * mv;
  // głębia liczona bliżej oka: obłok nie jest ostro ucięty przez ziemię
  vec4 b = projectionMatrix * vec4(mv.xy, min(mv.z + r * 0.75, -0.02), 1.0);
  gl_Position.z = b.z / b.w * gl_Position.w;
  float f = floor(iC.y + 0.5);
  vUv = (c * 0.485 + 0.5 + vec2(mod(f, 2.0), floor(f * 0.5))) * 0.5;
  vKol = iB; vKol.a *= smoothstep(0.03, 0.14, -mv.z);
  vObr = vec2(co, si); vZar = iC.zw;
  vS = mat3(viewMatrix) * slonce; vG = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
}`;
const FRAG = `
uniform sampler2D map, szum; uniform vec3 kSlonce; uniform vec3 kNiebo;
varying vec2 vUv; varying vec4 vKol; varying vec2 vObr; varying vec2 vZar; varying vec3 vS; varying vec3 vG;
void main(){
  vec4 t = texture2D(map, vUv);
  vec4 sz = texture2D(szum, vUv * 0.9 + vObr * 0.37 + vKol.a * 0.1); float dr = (sz.r - 0.5) * 0.8 + (sz.b - 0.5) * 0.5; t.a *= mix(1.0, smoothstep(0.08, 0.55, t.a + dr * (1.0 - t.a * 0.55)), 0.9 * (1.0 - vZar.y)); t.b = clamp(t.b + dr * 0.55, 0.0, 1.0); t.rg += (sz.gb - 0.5) * 0.22 * (1.0 - vZar.y);
  vec2 q = t.rg * 2.0 - 1.0; float brz = dot(q, q); t.a *= mix(1.0, 1.0 - smoothstep(0.3 + dr * 0.5, 1.02 + dr * 0.4, brz) * 0.94, 1.0 - vZar.y); q *= mix(0.62, 1.0, vZar.y);
  float a = t.a * vKol.a;
  if (a < 0.004) discard;
  q = vec2(q.x * vObr.x - q.y * vObr.y, q.x * vObr.y + q.y * vObr.x);
  vec3 N = vec3(q, sqrt(max(0.05, 1.0 - dot(q, q))));
  float s = max(0.0, dot(N, vS) * 0.5 + 0.5);
  vec3 c = vKol.rgb * (kNiebo * (0.62 + 0.38 * dot(N, vG)) + kSlonce * s * (0.42 + 0.62 * t.b));
  c = mix(c, vKol.rgb, vZar.y);
  float h = vZar.x * (0.35 + 1.15 * t.b);
  vec3 z = vec3(smoothstep(0.0, 0.4, h) * 1.15, smoothstep(0.22, 0.95, h) * 0.85, smoothstep(0.75, 1.5, h) * 0.7);
  c = mix(c, z, clamp(h * 1.7, 0.0, 1.0));
  vec4 o = linearToOutputTexel(vec4(c, 1.0));
  gl_FragColor = vec4(o.rgb * a, a * (1.0 - vZar.y));
}`;

const _c = new THREE.Color();
export class Obloki {
  constructor(parent, ile = 2400) {
    this.ile = ile; this.items = []; this.zrodla = []; this.n = 0;
    this.gestosc = 1;                       // automat w main.js zmniejsza, gdy gogle nie nadążają
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (nazwa, k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(ile * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nazwa, b); return b; };
    this.at = [at('iA', 4), at('iB', 4), at('iC', 4), at('iD', 3)];
    this.b = [4, 4, 4, 3].map((k) => new Float32Array(ile * k));      // bufor przed sortowaniem
    this.klucz = new Float32Array(ile); this.kosz = new Uint16Array(ile); this.licz = new Uint32Array(258);
    this.uni = { map: { value: zrobAtlas() }, szum: { value: szumTex() }, slonce: { value: new V3(0, 1, 0) }, kSlonce: { value: new THREE.Color(1, 1, 1) }, kNiebo: { value: new THREE.Color(1, 1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; g.instanceCount = 0; parent.add(this.mesh);
    const ja = this;
    this.dym = { spawn: (o) => ja.spawn(o, 0), update() {}, clear() {} };
    this.ogien = { spawn: (o) => ja.spawn(o, 1), update() {}, clear() {} };
  }
  // o: {p,v,life,s0,s1,c0,c1,g,drag,ground} jak w starej puli; dodatkowo: a (krycie), zar (żar 0–1), smuga (rozciągnięcie wzdłuż lotu), klatka
  spawn(o, dod) {
    if (this.gestosc < 1 && Math.random() > this.gestosc) return;
    if (this.items.length >= this.ile) this.items[(Math.random() * this.items.length) | 0] = this.items.pop();
    _c.set(o.c0 ?? 0xffffff); const r0 = _c.r, g0 = _c.g, b0 = _c.b; _c.set(o.c1 ?? o.c0 ?? 0xffffff);
    const kropla = (o.g || 0) > 0 && !dod;
    this.items.push({
      x: o.p.x, y: o.p.y, z: o.p.z, vx: o.v ? o.v.x : 0, vy: o.v ? o.v.y : 0, vz: o.v ? o.v.z : 0, t: 0, max: o.life, s0: o.s0, s1: o.s1 ?? o.s0,
      r0, g0, b0, r1: _c.r, g1: _c.g, b1: _c.b, drag: o.drag ?? 1, g: o.g || 0, ground: o.ground, dod: dod ? 1 : 0,
      a: o.a ?? (dod ? 1 : kropla ? 0.9 : 0.78), zar: o.zar || 0, smuga: o.smuga || 0, kl: o.klatka ?? (dod && (o.smuga || o.s0 < 3) ? 3 : (Math.random() * 3) | 0), rot: Math.random() * 6.283, w: rnd(kropla ? 0 : 0.35),
    });
  }
  update(dt) {
    const L = this.items; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const o = L[i]; o.t += dt; if (o.t >= o.max) continue;
      o.vy -= o.g * dt; const k = o.drag === 1 ? 1 : Math.pow(o.drag, dt); o.vx *= k; o.vy *= k; o.vz *= k;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rot += o.w * dt;
      if (o.ground) { const y = o.ground(o.x, o.z); if (o.y < y) { o.y = y; o.vx = o.vy = o.vz = 0; } }
      L[n++] = o;
    }
    L.length = n;
    for (let i = this.zrodla.length - 1; i >= 0; i--) if (this.zrodla[i].krok(dt) === false) this.zrodla.splice(i, 1);
  }
  // jeden obłok do narysowania w tej klatce
  daj(x, y, z, s, rot, kl, r, g, b, a, zar = 0, dod = 0, dx = 0, dy = 0, dz = 0) {
    const n = this.n; if (n >= this.ile || a <= 0.01) return; this.n++;
    const T = this.b, A = T[0], B = T[1], C = T[2], D = T[3], i = n * 4;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = s; B[i] = r; B[i + 1] = g; B[i + 2] = b; B[i + 3] = a; C[i] = rot; C[i + 1] = kl; C[i + 2] = zar; C[i + 3] = dod; D[n * 3] = dx; D[n * 3 + 1] = dy; D[n * 3 + 2] = dz;
  }
  // raz na klatkę: układa obłoki od najdalszych (kubełkowo) — oko: położenie w układzie makiety
  rysuj(oko, sila) {
    this.n = 0;
    for (const z of this.zrodla) z.rysuj(this);
    for (const o of this.items) {
      const t = o.t / o.max, e = 1 - (1 - t) * (1 - t), s = (o.s0 + (o.s1 - o.s0) * e) * (o.dod ? 1.45 * (1 - Math.max(0, (t - 0.65) / 0.35)) : 1.3);
      const u = (1 - t), a = o.a * (o.dod ? Math.min(1, u * 3) : Math.min(1, Math.max(t * 5, o.t * 6) + 0.03) * Math.min(1, u * 2.1));
      this.daj(o.x, o.y, o.z, s, o.rot, o.kl, o.r0 * u + o.r1 * t, o.g0 * u + o.g1 * t, o.b0 * u + o.b1 * t, a, o.zar * u * u, o.dod, o.vx * o.smuga, o.vy * o.smuga, o.vz * o.smuga);
    }
    const n = this.n, A = this.b[0], K = this.klucz, H = this.licz; H.fill(0);
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) { const d = Math.hypot(A[i * 4] - oko.x, A[i * 4 + 1] - oko.y, A[i * 4 + 2] - oko.z); K[i] = d; if (d < mn) mn = d; if (d > mx) mx = d; }
    const sk = 255 / Math.max(1e-6, mx - mn);
    for (let i = 0; i < n; i++) { const q = 255 - (((K[i] - mn) * sk) | 0); K[i] = q; H[q + 1]++; }
    for (let q = 1; q < 257; q++) H[q] += H[q - 1];
    for (let i = 0; i < n; i++) this.kosz[H[K[i]]++] = i;
    for (let q = 0; q < 4; q++) {
      const k = q === 3 ? 3 : 4, S = this.b[q], T = this.at[q].array;
      for (let i = 0; i < n; i++) { const a = this.kosz[i] * k, b = i * k; for (let j = 0; j < k; j++) T[b + j] = S[a + j]; }
      this.at[q].clearUpdateRanges(); this.at[q].addUpdateRange(0, n * k); if (n) this.at[q].needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    this.uni.kNiebo.value.setRGB(0.62, 0.66, 0.72).multiplyScalar(sila.niebo); this.uni.kSlonce.value.setRGB(0.92, 0.86, 0.76).multiplyScalar(sila.slonce);
  }
  clear() { this.items.length = 0; this.zrodla.length = 0; this.n = 0; this.mesh.geometry.instanceCount = 0; }
}

// ---------- lecący gruz: odłamki skał, betonu, desek ----------
export class Gruz {
  constructor(parent, world, obloki, ile = 420) {
    this.world = world; this.ob = obloki; this.ile = ile; this.items = [];
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, m = new Map();
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!m.has(k)) m.set(k, 0.68 + ((m.size * 0.618) % 1) * 0.55); const s = m.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
    this.geo = g;
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ flatShading: true }), ile);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; parent.add(this.mesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new V3(); this._p = new V3();
  }
  // o: {p,v,s,kol,zar (płonie i dymi), dym, life, plaski, onHit}
  dodaj(o) {
    if (this.items.length >= this.ile) this.items.shift();
    const s = o.s; this.items.push({ p: o.p.clone(), v: o.v.clone(), sx: s * (0.7 + Math.random() * 0.7), sy: s * (o.plaski ? 0.25 : 0.6 + Math.random() * 0.6), sz: s * (0.7 + Math.random() * 0.7), kol: new THREE.Color(o.kol ?? 0x8a8074).offsetHSL(0, 0, rnd(0.06)), os: new V3(rnd(), rnd(), rnd()).normalize(), kat: Math.random() * 6, w: 2 + Math.random() * 6, t: 0, life: o.life ?? 7, zar: o.zar || 0, dym: o.dym || 0, lezy: false, onHit: o.onHit });
  }
  wybuch(p, ile, v, s, opts = {}) {
    const dir = opts.dir;
    for (let i = 0; i < ile; i++) { const a = Math.random() * 6.283, h = Math.random(); this.dodaj({ ...opts, p: this._p.set(p.x + rnd(opts.r || 4), p.y + Math.random() * (opts.wys || 4), p.z + rnd(opts.r || 4)), v: new V3(Math.cos(a) * v * (0.3 + h * 0.7) + (dir ? dir.x * v : 0), v * (0.5 + Math.random() * 0.9), Math.sin(a) * v * (0.3 + h * 0.7) + (dir ? dir.z * v : 0)), s: s * (0.4 + Math.random() * 0.9) }); }
  }
  update(dt) {
    const L = this.items, w = this.world; let n = 0;
    for (const o of L) {
      o.t += dt; if (o.t > o.life) continue;
      if (!o.lezy) {
        o.v.y -= 32 * dt; o.p.addScaledVector(o.v, dt); o.kat += o.w * dt;
        const y = w.surfaceAt(o.p.x, o.p.z);
        if (o.p.y < y + o.sy * 0.4) {
          const morze = w.waterSurface && y > w.heightAt(o.p.x, o.p.z) + 0.5;
          if (o.onHit) { o.onHit(o); o.onHit = null; }
          if (morze) { for (let k = 0; k < 3; k++) this.ob.dym.spawn({ p: o.p, v: this._s.set(rnd(5), 14 + Math.random() * 16, rnd(5)), life: 1, s0: 2, s1: 4 + o.sx, c0: 0xf2faff, c1: 0xcfe6f2, g: 30 }); continue; }
          o.p.y = y + o.sy * 0.4;
          if (o.v.y < -14) { o.v.y *= -0.32; o.v.x *= 0.55; o.v.z *= 0.55; o.w *= 0.6; if (o.sx > 2.5) this.ob.dym.spawn({ p: o.p, v: this._s.set(0, 4, 0), life: 1.6, s0: o.sx, s1: o.sx * 3.2, c0: 0xa09584, c1: 0xc8beb0, a: 0.5 }); }
          else { o.lezy = true; }
        } else if ((o.zar || o.dym) && Math.random() < dt * 22) this.ob.spawn({ p: o.p, v: this._s.set(rnd(2), 3, rnd(2)), life: 0.9 + Math.random() * 0.9, s0: o.sx * 0.9, s1: o.sx * 2.4, c0: o.zar ? 0x4a3a32 : 0x6a625a, c1: 0x9a928a, zar: o.zar, a: 0.7 }, 0);
      }
      const zn = Math.min(1, (o.life - o.t) / 1.2);
      this._p.copy(o.p); this._p.y -= (1 - zn) * o.sy * 1.6;
      this._m.compose(this._p, this._q.setFromAxisAngle(o.os, o.kat), this._s.set(o.sx, o.sy, o.sz)); this.mesh.setMatrixAt(n, this._m);
      const zar = o.zar * Math.max(0, 1 - o.t / 5); this.mesh.setColorAt(n, zar ? _c.setRGB(o.kol.r + zar * 2.2, o.kol.g + zar * 0.75, o.kol.b + zar * 0.12) : o.kol);
      L[n++] = o;
    }
    L.length = n; this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
  }
  clear() { this.items.length = 0; this.mesh.count = 0; }
}

// ---------- fala uderzeniowa: pierścień wzbitego pyłu biegnący po ziemi i przezroczysta kopuła ----------
export const matKopuly = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 } },
  vertexShader: 'varying float vR; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * position); vR = 1.0 - abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform float a; varying float vR; void main(){ gl_FragColor = vec4(vec3(0.85,0.93,1.0) * pow(vR, 2.6) * a, 0.0); }',
});
class Fala {
  constructor(fx, p, R, o = {}) {
    this.fx = fx; this.p = p.clone(); this.R = R; this.t = 0; this.T = o.czas || 3.5; this.kol = _c.set(o.kol ?? 0xcabfae).toArray(); this.sz = o.szer ?? Math.max(6, R * 0.035);
    this.N = Math.min(72, 24 + ((R / 9) | 0)); this.f = Array.from({ length: this.N }, (_, i) => [(i / this.N) * 6.283 + rnd(0.05), Math.random() * 6, (Math.random() * 3) | 0, 0.7 + Math.random() * 0.6]);
    if (o.kopula !== false) {
      this.kop = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), matKopuly());
      this.kop.position.copy(p); this.kop.frustumCulled = false; this.kop.renderOrder = 5; fx.parent.add(this.kop);
    }
  }
  krok(dt) {
    this.t += dt; const k = this.t / this.T;
    this.r = shockRadius((this.t / this.T) * 3.5, this.R);
    if (this.kop) { this.kop.scale.set(this.r, this.r * 0.55, this.r); this.kop.material.uniforms.a.value = 0.75 * Math.max(0, 1 - k); }
    if (k >= 1.25) { this.koniec(); return false; }
    return true;
  }
  rysuj(ob) {
    const w = this.fx.terrain, k = this.t / this.T, a = 0.62 * Math.max(0, Math.min(1, (1.25 - k) * 1.8));
    for (const [an, rot, kl, s] of this.f) {
      const x = this.p.x + Math.cos(an) * this.r * 0.98, z = this.p.z + Math.sin(an) * this.r * 0.98; if (!w.inside(x, z)) continue;
      const y = w.surfaceAt(x, z), sz = this.sz * s * (0.8 + k * 1.6);
      ob.daj(x, y + sz * 0.35, z, sz, rot + this.t, kl, this.kol[0], this.kol[1], this.kol[2], a);
    }
  }
  koniec() { if (this.kop) { this.kop.parent?.remove(this.kop); this.kop.geometry.dispose(); this.kop.material.dispose(); this.kop = null; } }
}

// ---------- grzyb po wybuchu: pierścień wirujących kłębów, trzon zasysający pył, obłok przy ziemi ----------
class Grzyb {
  // S — wielkość (1 = bomba atomowa); zimny: 0..1 (1 = para wodna zamiast ognia)
  constructor(fx, p, S = 1, o = {}) {
    this.fx = fx; this.p = p.clone(); this.S = S; this.t = 0; this.life = o.life || 14 + 20 * Math.sqrt(S); this.woda = o.woda || 0; this.trzon = o.trzon ?? 1;
    const g = Math.min(1, 0.45 + S * 0.55), L = (n, f) => Array.from({ length: Math.round(n * g) }, f), kl = () => (Math.random() * 3) | 0;
    this.kap = L(84, () => ({ f: Math.random() * 6.283, th: Math.random() * 6.283, r: 0.75 + Math.random() * 0.35, kl: kl(), rot: Math.random() * 6 }));
    this.czub = L(18, () => ({ f: Math.random() * 6.283, r: Math.sqrt(Math.random()), kl: kl(), rot: Math.random() * 6 }));
    this.trz = L(40, () => ({ u: Math.random(), f: Math.random() * 6.283, kl: kl(), rot: Math.random() * 6 }));
    this.baz = L(54, (_, i) => ({ f: (i / 54) * 6.283 / g + rnd(0.1), r: 0.45 + Math.random() * 0.6, kl: kl(), rot: Math.random() * 6 }));
    this.pie = S > 0.6 ? L(30, (_, i) => ({ f: (i / 30) * 6.283, kl: kl(), rot: Math.random() * 6 })) : [];
    this.blysk = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.blysk.position.copy(p); this.blysk.renderOrder = 7; this.blysk.frustumCulled = false; fx.parent.add(this.blysk);
  }
  krok(dt) {
    const t = (this.t += dt), fl = Math.max(0, 1 - t / (0.5 + 0.7 * Math.sqrt(this.S)));
    if (this.blysk) { this.blysk.scale.setScalar(Math.sqrt(this.S) * (30 + 190 * Math.min(1, t / 0.35))); this.blysk.material.opacity = fl * fl; if (fl <= 0) this.zgas(); }
    if (t > this.life) { this.koniec(); return false; }
    return true;
  }
  rysuj(ob) {
    const { t, S, p } = this, tt = t / Math.pow(S, 0.35), k = S;            // mniejszy wybuch przebiega szybciej
    const zan = Math.min(1, (this.life - t) / (this.life * 0.35)), wzr = 1 - Math.exp(-tt / 5.2);
    const zar = Math.max(0, 1 - tt / 9), zz = zar * zar * (1 - this.woda), H = (45 + 545 * wzr) * k, br = (48 + 112 * Math.min(1, tt / 9)) * k;
    // stygnący dym jaśnieje; nad wodą jest białą parą
    const q = Math.min(1, tt / 12), w = this.woda, m = (a, b, c) => { const v = a + (b - a) * q; return v + (c - v) * w; };
    const R = m(0.2, 0.44, 0.86), G = m(0.16, 0.39, 0.9), B = m(0.14, 0.35, 0.94), A = 0.93 * zan * Math.min(1, t * 3);
    const RT = br * 0.78, rt = br * 0.56, wir = 1.15 / Math.pow(k, 0.35);
    for (const c of this.kap) {
      const th = c.th - t * wir * Math.exp(-t * 0.05), wn = 0.5 - 0.5 * Math.cos(th), r = RT + rt * c.r * Math.cos(th), f = c.f + t * 0.02;
      ob.daj(p.x + Math.cos(f) * r, p.y + H + rt * 0.78 * c.r * Math.sin(th), p.z + Math.sin(f) * r, br * 0.5 * (0.85 + 0.3 * c.r), c.rot + t * 0.1, c.kl, R, G, B, A, zz * (0.35 + 1.1 * wn));
    }
    for (const c of this.czub) ob.daj(p.x + Math.cos(c.f) * c.r * br * 0.8, p.y + H + br * (0.42 - 0.25 * c.r * c.r), p.z + Math.sin(c.f) * c.r * br * 0.8, br * 0.52, c.rot, c.kl, R * 1.08, G * 1.08, B * 1.08, A, zz * 0.55);
    if (this.trzon) for (const c of this.trz) {
      const u = (c.u + tt * 0.09) % 1, h = u * H, r = (30 + 22 * Math.min(1, tt / 6)) * k * (0.62 + 1.1 * (1 - u) ** 4 + 0.25 * u * u);
      ob.daj(p.x + Math.cos(c.f + u * 3) * r * 0.55, p.y + h, p.z + Math.sin(c.f + u * 3) * r * 0.55, r * 0.95, c.rot, c.kl, R * 0.95, G * 0.92, B * 0.88, A * this.trzon * Math.min(1, u * 8 + 0.4), zz * (0.3 + 0.75 * u));
    }
    const bd = (40 + 330 * (1 - Math.exp(-tt / 3.4))) * k, ab = 0.85 * zan * Math.max(0, 1 - tt / 24), ter = this.fx.terrain;
    for (const c of this.baz) {
      const x = p.x + Math.cos(c.f) * bd * c.r, z = p.z + Math.sin(c.f) * bd * c.r, s = (22 + 34 * Math.min(1, tt / 7)) * k * (1.25 - c.r * 0.4); if (!ter.inside(x, z)) continue;
      ob.daj(x, ter.surfaceAt(x, z) + s * 0.45, z, s, c.rot + t * 0.15, c.kl, 0.5 + w * 0.36, 0.43 + w * 0.46, 0.35 + w * 0.58, ab, zz * 0.5 * (1.1 - c.r));
    }
    // obręcz skroplonej pary wokół trzonu
    if (this.pie.length && tt > 2.2 && tt < 13) { const e = Math.min(1, (tt - 2.2) / 2) * Math.min(1, (13 - tt) / 4), r = br * (0.95 + (tt - 2) * 0.05); for (const c of this.pie) ob.daj(p.x + Math.cos(c.f) * r, p.y + H * 0.56, p.z + Math.sin(c.f) * r, 38 * k, c.rot, c.kl, 0.95, 0.97, 1, 0.2 * e); }
  }
  zgas() { if (this.blysk) { this.blysk.parent?.remove(this.blysk); this.blysk.geometry.dispose(); this.blysk.material.dispose(); this.blysk = null; } }
  koniec() { this.zgas(); }
}

// ---------- słup erupcyjny wulkanu z parasolem popiołu znoszonym przez wiatr ----------
export class SlupWulkanu {
  constructor(p, wys) { this.p = p; this.wys = wys; this.t = 0; this.sila = 0; this.cel = 1; this.stop = false; this.f = Array.from({ length: 190 }, () => ({ u: Math.random(), f: Math.random() * 6.283, r: Math.sqrt(Math.random()), kl: (Math.random() * 3) | 0, rot: Math.random() * 6, v: 0.8 + Math.random() * 0.4 })); }
  krok(dt) { this.t += dt; this.sila += (this.cel - this.sila) * Math.min(1, dt * 0.35); if (this.cel === 0 && this.sila < 0.03) return false; for (const c of this.f) { c.u += dt * 0.052 * c.v; if (c.u > 1) { c.u -= 1; c.f = Math.random() * 6.283; } } return !this.stop; }
  rysuj(ob) {
    const { p, wys } = this, front = Math.min(1, this.t / 9), S = this.sila;
    for (const c of this.f) {
      if (c.u > front) continue;
      const u = c.u; let x, y, z, s, zar = 0;
      if (u < 0.45) { const k = u / 0.45, r = 26 + 62 * k * k; x = Math.cos(c.f + k * 2.5) * r * c.r; z = Math.sin(c.f + k * 2.5) * r * c.r; y = (wys - p.y) * (1 - (1 - k) ** 1.5); s = 26 + 48 * k; zar = Math.max(0, 1 - k * 2.3) * 1.1; }
      else { const k = (u - 0.45) / 0.55, r = 88 + 340 * Math.sqrt(k); x = Math.cos(c.f) * r * (0.35 + 0.65 * c.r); z = Math.sin(c.f) * r * (0.35 + 0.65 * c.r); y = wys - p.y + 34 * (1 - k) * Math.sin(c.rot) + 30 * k; s = 74 + 46 * k; }
      const wi = u * u * 190, j = 0.21 + 0.1 * u, a = 0.95 * Math.min(1, S * 1.6) * Math.min(1, (1 - u) * 4);
      ob.daj(p.x + x + wi, p.y + y, p.z + z + wi * 0.25, s, c.rot + this.t * 0.05, c.kl, j, j * 0.95, j * 0.92, a, zar * S);
    }
  }
}

// ---------- chmury burzowe na obrzeżach makiety (środek zostaje widoczny) ----------
export class Chmury {
  constructor(ile = 46) { this.t = 0; this.sila = 0; this.cel = 1; this.blysk = 0; this.gdzie = null; this.f = Array.from({ length: ile }, (_, i) => { const a = (i / ile) * 6.283, r = 860 + rnd(110); return { x: Math.cos(a) * r, z: Math.sin(a) * r - 60, y: 500 + rnd(45), s: 105 + Math.random() * 60, kl: (Math.random() * 3) | 0, rot: Math.random() * 6 }; }); }
  krok(dt) { this.t += dt; this.sila += (this.cel - this.sila) * Math.min(1, dt * 0.5); this.blysk = Math.max(0, this.blysk - dt * 4); return !(this.cel === 0 && this.sila < 0.02); }
  rysuj(ob) { for (const c of this.f) { const j = 0.2 + (this.gdzie && this.blysk ? this.blysk * Math.max(0, 1 - Math.hypot(c.x - this.gdzie.x, c.z - this.gdzie.z) / 420) : 0); ob.daj(c.x + Math.sin(this.t * 0.07 + c.rot) * 30, c.y, c.z + Math.cos(this.t * 0.05 + c.rot) * 24, c.s, c.rot + this.t * 0.02, c.kl, j, j * 1.05, j * 1.18, 0.82 * this.sila); } }
}

// ---------- błyskawica: łamana linia z odnogami ----------
export class Piorun {
  constructor(parent) {
    this.N = 60; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.N * 18), 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe6ecff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 7; parent.add(this.mesh); this.t = 0;
  }
  uderz(a, b, gr = 2.6) {
    const P = this.mesh.geometry.attributes.position.array; let n = 0;
    const odc = (p, q, w) => { if (n >= this.N) return; const dx = w, i = n * 18; n++; const c = [p.x - dx, p.y, p.z, p.x + dx, p.y, p.z, q.x + dx, q.y, q.z, p.x - dx, p.y, p.z, q.x + dx, q.y, q.z, q.x - dx, q.y, q.z]; if (n % 2) for (let k = 0; k < 18; k += 3) { const d = c[k] - (k === 6 || k === 12 || k === 15 ? q.x : p.x); c[k] -= d; c[k + 2] += d; } P.set(c, i); };
    const lam = (p, q, il, w, od) => { let s = p.clone(); const L = p.distanceTo(q); for (let k = 1; k <= il; k++) { const e = p.clone().lerp(q, k / il); if (k < il) e.add(new V3(rnd(L * 0.07), rnd(L * 0.03), rnd(L * 0.07))); odc(s, e, w); if (od && Math.random() < 0.3) lam(e, e.clone().add(new V3(rnd(L * 0.28), -L * 0.22, rnd(L * 0.28))), 4, w * 0.5, false); s = e; } };
    lam(a, b, 16, gr, true); P.fill(0, n * 18); this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.visible = true; this.t = 0.26;
  }
  krok(dt) { if (!this.mesh.visible) return; this.t -= dt; this.mesh.material.opacity = this.t > 0.16 || (this.t < 0.1 && this.t > 0.05) ? 1 : 0.25; if (this.t <= 0) this.mesh.visible = false; }
  dispose() { this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Miękkie efekty dla makiet: te same metody co Effects, ale z nowym wyglądem
export class EfektyKatastrof extends Effects {
  constructor(parent, terrain, ile = 2400) {
    super(parent, terrain, { fire: 1, smoke: 1 });
    for (const p of [this.fire, this.smoke]) { p.mesh.parent.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    this.obloki = new Obloki(parent, ile); this.fire = this.obloki.ogien; this.smoke = this.obloki.dym;
    this.gruz = new Gruz(parent, terrain, this.obloki); this.duze = [];
  }
  dodajDuze(o) { this.obloki.zrodla.push(o); this.duze.push(o); return o; }
  nuke(p) { this.grzyb(p, 1); this.fala(p, 760, { czas: 3.5 }); }
  grzyb(p, S, o) { return this.dodajDuze(new Grzyb(this, p, S, o)); }
  fala(p, R, o) { return this.dodajDuze(new Fala(this, p, R, o)); }
  // iskry: krótkie świecące kreski
  iskry(p, ile, v, o = {}) { for (let i = 0; i < ile; i++) { const a = Math.random() * 6.283, h = Math.random(); this.fire.spawn({ p, v: new V3(Math.cos(a) * v * h, v * (0.4 + Math.random() * 0.9), Math.sin(a) * v * h), life: 0.6 + Math.random() * (o.life || 0.9), s0: o.s || 1.4, s1: 0.5, c0: o.c0 || 0xffd890, c1: 0xff3000, g: o.g ?? 38, drag: 0.6, smuga: 0.05 }); } }
  // kula ognia z żarzącym się dymem
  kulaOgnia(p, S, ile = 14) {
    for (let i = 0; i < ile; i++) { const a = Math.random() * 6.283, e = Math.random(); this.smoke.spawn({ p: new V3(p.x + rnd(S * 0.4), p.y + Math.random() * S * 0.5, p.z + rnd(S * 0.4)), v: new V3(Math.cos(a) * S * 1.5 * e, S * (0.7 + Math.random() * 1.5), Math.sin(a) * S * 1.5 * e), life: 1.6 + Math.random() * 1.8, s0: S * 0.45, s1: S * (0.9 + Math.random() * 0.6), c0: 0x3a3230, c1: 0x8a837c, zar: 1.25, a: 0.9, drag: 0.2 }); }
    this.fire.spawn({ p, life: 0.28, s0: S * 1.4, s1: S * 2.6, c0: 0xfff0c0, c1: 0x301000, klatka: 3 });
  }
  miniExplosion(p, wWodzie) {
    if (wWodzie) { this.bryzg(p, 8, 1); return; }
    this.kulaOgnia(p, 9, 7); this.iskry(p, 6, 34); this.gruz.wybuch(p, 3, 26, 1.6, { kol: 0x4a4038, life: 4 });
  }
  // słup wody
  bryzg(p, ile, S) { for (let i = 0; i < ile; i++) this.smoke.spawn({ p: new V3(p.x + rnd(6 * S), p.y, p.z + rnd(6 * S)), v: new V3(rnd(12 * S), (18 + Math.random() * 34) * Math.sqrt(S), rnd(12 * S)), life: 1.4 + Math.random() * 1.2, s0: 3 * S, s1: 8 * S, c0: 0xffffff, c1: 0xcfe4f0, g: 30, drag: 0.6, a: 0.8, ground: this.ground }); }
  update(dt) { super.update(dt); this.obloki.update(dt); this.gruz.update(dt); }
  // raz na klatkę przed rysowaniem; uklad — grupa makiety. Gdy gogle nie nadążają, nowych obłoków powstaje mniej (co najmniej 45%)
  klatka(camera, uklad, dt, xr, kier, niebo = 1, slonce = 1) {
    const g = this.obloki; if (xr) { const s = this.sredni = (this.sredni ?? 1 / 72) + (dt - (this.sredni ?? 1 / 72)) * 0.03; if (s > 1 / 62) g.gestosc = Math.max(0.45, g.gestosc - dt * 0.25); else if (s < 1 / 68) g.gestosc = Math.min(1, g.gestosc + dt * 0.08); }
    camera.getWorldPosition(this._oko ??= new V3()); uklad.worldToLocal(this._oko); g.uni.slonce.value.copy(kier); g.rysuj(this._oko, { niebo, slonce });
  }
  clear() { for (const d of this.duze) d.koniec?.(); this.duze.length = 0; super.clear(); this.obloki.clear(); this.gruz.clear(); }
}
