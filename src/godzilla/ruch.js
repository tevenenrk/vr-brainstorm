import * as THREE from 'three';

// Wspólne narzędzia ruchu olbrzymów (potwory, robot): budowa jednej siatki z kośćmi, sprężyste pozy,
// klatki kluczowe, zginanie kończyn i stopy, które naprawdę stoją na ziemi zamiast się ślizgać.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const gl = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- siatka ze skórą: wszystko w jednym poleceniu rysowania ----------
export class Siatka {
  constructor() { this.p = []; this.c = []; this.si = []; this.sw = []; this.ix = []; this.k = new THREE.Color(); }
  // w: numer kości albo [[kość, waga], …]
  pkt(x, y, z, kol, w) {
    this.p.push(x, y, z); this.k.set(kol); this.c.push(this.k.r, this.k.g, this.k.b);
    const W = typeof w === 'number' ? [[w, 1]] : w; let s = 0; for (const q of W) s += q[1];
    for (let i = 0; i < 4; i++) { this.si.push(W[i] ? W[i][0] : 0); this.sw.push(W[i] ? W[i][1] / s : 0); }
    return this.p.length / 3 - 1;
  }
  // rura z pierścieni { c: środek, u, v: osie (już pomnożone przez promień), w: wagi }; kol(kąt, nr) → kolor; ksztalt(kąt, nr) → mnożnik promienia
  rura(R, seg, kol, ksztalt = null, konce = 3) {
    const id = R.map((r, i) => { const o = []; for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, m = ksztalt ? ksztalt(a, i) : 1, cs = Math.cos(a) * m, sn = Math.sin(a) * m;
      let x = r.c.x + r.u.x * cs + r.v.x * sn, y = r.c.y + r.u.y * cs + r.v.y * sn, z = r.c.z + r.u.z * cs + r.v.z * sn;
      if (r.yMin !== undefined) y = Math.max(y, r.yMin); if (r.yMax !== undefined) y = Math.min(y, r.yMax);
      o.push(this.pkt(x, y, z, kol(a, i), r.w));
    } return o; });
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg, a = id[i][j], b = id[i][k], c = id[i + 1][k], d = id[i + 1][j]; this.ix.push(a, b, c, a, c, d); }
    const kap = (i, odw) => { const r = R[i], m = this.pkt(r.c.x, r.yMin !== undefined ? Math.max(r.c.y, r.yMin) : r.c.y, r.c.z, kol(Math.PI / 2, i), r.w); for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (odw) this.ix.push(m, id[i][k], id[i][j]); else this.ix.push(m, id[i][j], id[i][k]); } };
    if (konce & 1) kap(0, true); if (konce & 2) kap(R.length - 1, false);
  }
  stozek(a, b, r, kol, w, seg = 5, kol2 = kol) {
    const d = b.clone().sub(a).normalize(), u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); u.cross(d).normalize(); const v = d.clone().cross(u);
    const t = this.pkt(b.x, b.y, b.z, kol2, w), o = []; for (let j = 0; j < seg; j++) { const q = (j / seg) * Math.PI * 2, c = Math.cos(q) * r, s = Math.sin(q) * r; o.push(this.pkt(a.x + u.x * c + v.x * s, a.y + u.y * c + v.y * s, a.z + u.z * c + v.z * s, kol, w)); }
    for (let j = 0; j < seg; j++) this.ix.push(o[j], o[(j + 1) % seg], t);
  }
  // gotowa geometria (np. płyta grzbietowa, skrzynka) wstawiona macierzą
  dodaj(g, m, kol, w) {
    const q = V(), P = g.attributes.position, b = this.p.length / 3; for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(m); this.pkt(q.x, q.y, q.z, kol, typeof w === 'function' ? w(q) : w); }
    if (g.index) for (const i of g.index.array) this.ix.push(b + i); else for (let i = 0; i < P.count; i++) this.ix.push(b + i);
  }
  skrzynka(x, y, z, w, h, d, kol, kosc, rx = 0, ry = 0, rz = 0, zw = 1) {
    const g = new THREE.BoxGeometry(w, h, d); if (zw !== 1) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * zw); P.setZ(i, P.getZ(i) * zw); } }
    this.dodaj(g, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)), kol, kosc);
  }
  mesh(mat, szkielet) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.ix); g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, mat); m.bind(szkielet, new THREE.Matrix4()); m.frustumCulled = false; return m;
  }
}
// kości płasko pod rig-iem: macierz każdej ustawia bezpośrednio kod ruchu
export function szkielet(rig, spoczynek) {
  const kosci = spoczynek.map((m) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.copy(m); rig.add(b); return b; });
  return new THREE.Skeleton(kosci, spoczynek.map((m) => m.clone().invert()));
}

// ---------- geometria kończyn ----------
const _x = V(), _y = V(), _z = V(), _d = V(), _p = V();
// macierz kości: początek w a, oś Y ku b, oś Z możliwie blisko „ref”; L0 — długość spoczynkowa (rozciąganie)
export function os(m, a, b, ref, L0 = 0) {
  _y.copy(b).sub(a); const L = Math.max(1e-5, _y.length()); _y.divideScalar(L); _z.copy(ref).addScaledVector(_y, -ref.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(_y.y, -_y.x, 0.01).addScaledVector(_y, -_z.dot(_y)); _z.normalize(); _x.crossVectors(_y, _z);
  const s = L0 ? L / L0 : 1; return m.set(_x.x, _y.x * s, _z.x, a.x, _x.y, _y.y * s, _z.y, a.y, _x.z, _y.z * s, _z.z, a.z, 0, 0, 0, 1);
}
// zgięcie dwóch odcinków: zwraca staw środkowy; c zostaje przysunięte, gdy jest poza zasięgiem
export function staw(out, a, c, L1, L2, pole, napiecie = 0.995) {
  _d.copy(c).sub(a); let D = _d.length(); const mx = (L1 + L2) * napiecie, mn = Math.abs(L1 - L2) + 0.02; if (D < 1e-5) { _d.set(0, -1, 0); D = 1; } _d.divideScalar(D);
  if (D > mx || D < mn) { D = clamp(D, mn, mx); c.copy(a).addScaledVector(_d, D); }
  const x = (D * D + L1 * L1 - L2 * L2) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)); _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1); _p.normalize();
  return out.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
}

// ---------- pozy ----------
// kanały: kuc (przysiad), m* miednica, t* tułów, g* głowa, sz szczęka, og/op ogon, l*/r* dłonie (x na zewnątrz), chl/chr palce, k* wykop
// w klatkach kluczowych: a* — ręka działająca, b* — druga; znaki dla strony prawej (sd = 1), dla lewej są odbijane
const LUSTRO = new Set(['mx', 'my', 'mr', 'ty', 'tr', 'gy', 'gr', 'og']);
export function klatki(K, t, baza, sd, out) {
  let i = 0; while (i < K.length - 1 && K[i + 1][0] <= t) i++;
  const A = K[i][1], B = (K[i + 1] || K[i])[1], t0 = K[i][0], t1 = (K[i + 1] || K[i])[0], u = t1 > t0 ? gl((t - t0) / (t1 - t0)) : 1;
  for (const k in baza) out[k] = baza[k];
  out.ac = out.bc = out.w = 0;       // dociąganie dłoni do celu, sprężystość
  const wart = (P, k, d) => (P[k] === undefined ? d : P[k]);
  const klucze = new Set([...Object.keys(A), ...Object.keys(B)]);
  for (const k of klucze) {
    let f = k, zn = 1; if (LUSTRO.has(k)) zn = sd;
    else if (k.length === 2 && (k[0] === 'a' || k[0] === 'b') && 'xyz'.includes(k[1])) f = ((k[0] === 'a') === (sd > 0) ? 'r' : 'l') + k[1];
    else if (k === 'cha' || k === 'chb') f = 'ch' + ((k === 'cha') === (sd > 0) ? 'r' : 'l');
    const d = baza[f] ?? 0; out[f] = lerp(A[k] === undefined ? d : A[k] * zn, B[k] === undefined ? d : wart(B, k, 0) * zn, u);
  }
  return out;
}
// każda wartość goni cel jak na sprężynie: ruch ma rozpęd i lekko „przelatuje” poza cel
export class Sprezyny {
  constructor(baza) { this.x = { ...baza }; this.v = {}; for (const k in baza) this.v[k] = 0; }
  ustaw(P) { for (const k in this.x) { this.x[k] = P[k] ?? this.x[k]; this.v[k] = 0; } }
  krok(dt, cel, w = 9, tlum = 0.78) {
    const n = Math.max(1, Math.ceil(dt * w / 0.35)), h = dt / n; for (const k in this.x) { let x = this.x[k], v = this.v[k]; const c = cel[k] ?? 0; for (let i = 0; i < n; i++) { v += ((c - x) * w * w - 2 * tlum * w * v) * h; x += v * h; } this.x[k] = x; this.v[k] = v; }
    return this.x;
  }
}
// odtwarzacz ruchów z biblioteki: { dl, kl: klatki, hit: [od, do], czym, dmg, … }
export class Odtwarzacz {
  constructor(lib) { this.lib = lib; this.a = null; this.t = 0; this.ost = []; }
  zacznij(n, sd = Math.random() < 0.5 ? -1 : 1, dane = {}) { const d = this.lib[n]; if (!d) return null; this.t = 0; this.a = { n, d, sd, trafil: false, dl: d.dl, ...dane }; if (d.hit) { this.ost.push(n); if (this.ost.length > 2) this.ost.shift(); } return this.a; }
  stop() { this.a = null; }
  jest(...n) { return !!this.a && (n.length === 0 || n.includes(this.a.n)); }
  // true, gdy właśnie trwa część uderzająca
  bije() { const a = this.a; return !!a && !!a.d.hit && this.t >= a.d.hit[0] && this.t <= a.d.hit[1]; }
  krok(dt) { if (!this.a) return false; const p = this.t; this.t += dt; const a = this.a; a.start = a.d.hit ? p < a.d.hit[0] && this.t >= a.d.hit[0] : false; if (this.t >= a.dl) { this.a = null; return true; } return false; }
  poza(baza, out) { return klatki(this.a.d.kl, this.t, baza, this.a.sd, out); }
  losuj(L) { const q = L.filter((x) => !this.ost.includes(x[0])), M = q.length ? q : L; let s = 0; for (const x of M) s += x[1]; let r = Math.random() * s; for (const x of M) { r -= x[1]; if (r <= 0) return x[0]; } return M[0][0]; }
}

// ---------- stopy ----------
// Stopa stoi w miejscu w świecie, dopóki ciało nie przesunie się tak daleko, że trzeba zrobić krok.
// Działa tak samo dla chodu, cofania, kroków w bok, obrotu w miejscu i zataczania się po ciosie.
export class Stopy {
  constructor() { this.f = [-1, 1].map((sd) => ({ sd, p: V(), od: V(), poz: V(), yaw: 0, yawOd: 0, lot: false, t: 0, d: 1, h: 0, pit: 0, wolna: false })); this.faza = 0; this.v = V(); this.sr = V(); this.ok = false; this.idzie = false; this.naZiemi = null; this.dlug = 1; this.udar = 0; this.kulawa = 0; }
  dom(f, S, sr, yaw, roz, prz, o) { const c = Math.cos(yaw), s = Math.sin(yaw); return o.set(sr.x + (c * f.sd * roz - s * prz) * S, 0, sr.z + (-s * f.sd * roz - c * prz) * S); }
  krok(dt, S, sr, yaw, roz = 0.17, prz = 0.06) {
    const T = this._t || (this._t = V()), D = this._d || (this._d = V());
    if (!this.ok || Math.hypot(sr.x - this.sr.x, sr.z - this.sr.z) > 0.8 * S) { this.ok = true; this.sr.copy(sr); this.v.set(0, 0, 0); for (const f of this.f) { this.dom(f, S, sr, yaw, roz, prz, f.p); f.poz.copy(f.p); f.yaw = yaw; f.lot = false; f.h = f.pit = 0; } }
    const q = 1 - Math.exp(-dt * 7), id = Math.max(dt, 1e-3); this.v.x += ((sr.x - this.sr.x) / id - this.v.x) * q; this.v.z += ((sr.z - this.sr.z) / id - this.v.z) * q; this.sr.copy(sr); this.udar *= Math.exp(-dt * 5);
    const vs = this.vs = Math.hypot(this.v.x, this.v.z) / S, idzie = vs > 0.04, Ls = clamp(0.2 + 0.6 * vs, 0.2, 0.62) * this.dlug, Ts = idzie ? clamp(Ls / vs, 0.3, 2.6) : 1; this.Ts = Ts;
    let pierwsza = null;
    if (idzie && !this.idzie) { let g = -1e9; for (const f of this.f) { const l = -((f.p.x - sr.x) * this.v.x + (f.p.z - sr.z) * this.v.z); if (l > g) { g = l; pierwsza = f; } } this.faza = pierwsza.sd < 0 ? 0 : 0.5; }
    this.idzie = idzie; const pf = this.faza; if (idzie) this.faza = (this.faza + dt / (2 * Ts)) % 1;
    for (const f of this.f) {
      const inna = this.f[f.sd < 0 ? 1 : 0], o = f.sd < 0 ? 0 : 0.5; this.dom(f, S, sr, yaw, roz, prz, D);
      if (f.wolna) { f.p.copy(D); f.od.copy(D); f.poz.copy(D); f.yaw = yaw; f.lot = true; f.t = 0.75; f.d = 0.5; f.h = 0; f.pit = 0; continue; }
      const err = Math.hypot(f.p.x - D.x, f.p.z - D.z) / S; if (err > 1.3 && !f.lot) f.p.copy(D);
      if (!f.lot) {
        const a = (pf - o + 1) % 1, b = (this.faza - o + 1) % 1; let st = f === pierwsza || (idzie && b < a); if (!idzie && !inna.lot && (err > 0.085 || Math.abs(wrap(yaw - f.yaw)) > 0.45)) st = true; if ((err > 0.44 && !inna.lot) || err > 0.66) st = true;
        if (st) { f.lot = true; f.t = 0; f.d = idzie ? clamp(0.78 * Ts, 0.26, 1.15) : 0.5; if (this.kulawa === f.sd) f.d *= 0.65; f.od.copy(f.p); f.yawOd = f.yaw; }
      }
      if (f.lot) {
        f.t += dt / f.d; const u = Math.min(1, f.t), zost = (1 - u) * f.d + (idzie ? Math.max(0, 2 * Ts - f.d) / 2 : 0); T.set(this.v.x * zost, 0, this.v.z * zost); const l = T.length() / S; if (l > 0.5) T.multiplyScalar(0.5 / l); T.add(D);
        const e = gl(u), hh = idzie ? clamp(0.07 + vs * 0.16, 0.07, 0.17) : 0.06; f.poz.lerpVectors(f.od, T, e); f.h = Math.sin(Math.PI * Math.pow(u, 0.85)) * hh * (this.kulawa === f.sd ? 0.5 : 1);
        f.pit = u < 0.4 ? -0.55 * Math.sin((u / 0.4) * Math.PI) * clamp(vs * 4, 0.2, 1) : 0.3 * Math.sin(((u - 0.4) / 0.6) * Math.PI) * clamp(vs * 4, 0.2, 1); f.yaw = f.yawOd + wrap(yaw - f.yawOd) * e;
        if (u >= 1) { f.lot = false; f.h = f.pit = 0; f.p.copy(f.poz); this.udar = Math.min(1, 0.45 + vs * 1.2); if (this.naZiemi) this.naZiemi(f); }
      } else f.poz.copy(f.p);
    }
  }
}
