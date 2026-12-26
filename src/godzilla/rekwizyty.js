import * as THREE from 'three';

// Rekwizyty: setki drobnych rzeczy (lampy, ławki, wagony, łodzie…) sklejone w kilka siatek po kwadratach mapy, więc rysują się kilkoma poleceniami.
// Położenie każdej rzeczy karta graficzna czyta z małej tekstury — dzięki temu każda może się osobno przewrócić, zgnieść albo kołysać na wodzie.
const HB = 16, ZNIKA = 230;
export class Wzor {      // prosty model z klocków; kolor z „farba” zostaje podmieniony barwą egzemplarza
  constructor(f) { this.p = []; this.n = []; this.k = []; this.f = []; this.c = new THREE.Color(); f(this); }
  troj(a, b, c, hex, farba = 0) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; this.c.set(hex); for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(x, y, z); this.k.push(this.c.r, this.c.g, this.c.b); this.f.push(farba); } return this; }
  czw(a, b, c, d, hex, farba = 0, dwie = false) { this.troj(a, b, c, hex, farba).troj(a, c, d, hex, farba); if (dwie) this.czw(d, c, b, a, hex, farba); return this; }
  // klocek: środek podstawy w (x, y, z); spod: czy rysować dolną ścianę; ry — obrót, rx — pochylenie
  kl(w, h, d, x, y, z, hex, { farba = 0, spod = false, ry = 0, rz = 0, rx = 0 } = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), v = (a, b, c) => { const q = new THREE.Vector3(a * w / 2, b * h, c * d / 2).applyMatrix4(m); return [q.x, q.y, q.z]; };
    const S = [[[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]]; if (spod) S.push([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]);
    for (const s of S) this.czw(...s.map((q) => v(...q)), hex, farba); return this;
  }
  // walec albo stożek o n bokach
  wal(r0, r1, h, x, y, z, hex, n = 6, { farba = 0, gora = true } = {}) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, A = [x + Math.sin(a) * r0, y, z + Math.cos(a) * r0], B = [x + Math.sin(b) * r0, y, z + Math.cos(b) * r0], C = [x + Math.sin(b) * r1, y + h, z + Math.cos(b) * r1], E = [x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1]; if (r1 < 0.01) this.troj(A, B, C, hex, farba); else if (r0 < 0.01) this.troj(A, C, E, hex, farba); else this.czw(A, B, C, E, hex, farba); if (gora && r1 >= 0.01) this.troj([x, y + h, z], E, C, hex, farba); } return this;
  }
  // kadłub łodzi: l — długość, w — szerokość, h — wysokość burty, dziób w stronę +z
  kadlub(l, w, h, hex, poklad, { farba = 0, ostry = 1 } = {}) {
    const n = 7, P = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, f = u > 0 ? 1 - u ** 2.6 * ostry : 1 - u * u * 0.22, y = u > 0 ? u * u * h * 0.42 : 0; P.push([u * l / 2, f * w / 2, f * w * 0.32, h + y]); }
    for (let i = 0; i < n; i++) { const [z0, g0, d0, y0] = P[i], [z1, g1, d1, y1] = P[i + 1]; for (const s of [1, -1]) { const q = [[s * d0, 0, z0], [s * d1, 0, z1], [s * g1, y1, z1], [s * g0, y0, z0]]; if (s > 0) q.reverse(); this.czw(...q, hex, farba); } this.czw([g0, y0 - 0.12, z0], [-g0, y0 - 0.12, z0], [-g1, y1 - 0.12, z1], [g1, y1 - 0.12, z1], poklad); }
    const [z, g, d, y] = P[0]; return this.czw([-d, 0, z], [-g, y, z], [g, y, z], [d, 0, z], hex, farba);
  }
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler();
export class Rekwizyty {
  constructor(G, naMat) { this.G = G; this.naMat = naMat; this.L = []; this.siatka = new Map(); this.pada = []; }
  // os: 'x' albo 'z' — dłuższy bok; taka rzecz przewraca się tylko na bok, nigdy na sztorc
  // r — promień, w którym rzecz się przewraca; tryb: 'pada' (przewraca się), 'gniecie' (zgniatana), 'plywa' (kołysze się i tonie), 'stoi'
  dodaj(wzor, x, y, z, ry = 0, { r = 0.6, kol = null, sk = 1, tryb = 'pada', tempo = 1, os = 0 } = {}) {
    const i = this.L.length, o = { i, os, w: wzor, x, y, z, ry, r, kol, sk, tryb, tempo, st: 0, kat: 0, pr: 0, dx: 0, dz: 0, bok: i % 2 ? 1 : -1 }; this.L.push(o);
    if (tryb === 'pada' || tryb === 'gniecie') for (let a = Math.floor((x - r) / HB); a <= Math.floor((x + r) / HB); a++) for (let b = Math.floor((z - r) / HB); b <= Math.floor((z + r) / HB); b++) { const k = a * 4096 + b; let l = this.siatka.get(k); if (!l) this.siatka.set(k, l = []); l.push(o); }
    return o;
  }
  gotowe(pole = 320) {
    const N = this.L.length, H = Math.ceil(N / 128); this.d = new Float32Array(256 * H * 4); this.tex = new THREE.DataTexture(this.d, 256, H, THREE.RGBAFormat, THREE.FloatType);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), u = { stanT: { value: this.tex } }; mat.userData.tekstury = [this.tex];
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aId; uniform highp sampler2D stanT; vec3 obrQ(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }')
        .replace('#include <beginnormal_vertex>', 'int rI = int(aId + 0.5); ivec2 rP = ivec2((rI % 128) * 2, rI / 128); vec4 rQ = texelFetch(stanT, rP, 0), rB = texelFetch(stanT, rP + ivec2(1, 0), 0); vec3 objectNormal = obrQ(rQ, normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = rB.xyz + obrQ(rQ, position * vec3(1.0, rB.w, 1.0));');
    };
    mat.customProgramCacheKey = () => 'rekwizyty'; this.naMat(mat);
    // drobiazgi (do 2,6 m, bez własnej barwy) idą do osobnych siatek, które znikają z daleka — tam miałyby po parę punktów obrazu
    const wlk = new Map(), rozm = (o) => { let m = wlk.get(o.w); if (m === undefined) { m = 0; for (let j = 0; j < o.w.p.length; j += 3) m = Math.max(m, Math.hypot(o.w.p[j], o.w.p[j + 1], o.w.p[j + 2])); wlk.set(o.w, m); } m *= o.sk; return m < 2.6 && o.kol === null ? 'm' : m < 9 ? 's' : 'd'; };      // m: drobiazgi, s: latarnie, znaki, ławki, d: duże
    const S = new Map(); for (const o of this.L) { const k = o.tryb === 'plywa' ? 'woda' + (o.z < -340) : `${rozm(o)}${Math.floor(o.x / pole)},${Math.floor(o.z / pole)}`; if (!S.has(k)) S.set(k, []); S.get(k).push(o); }
    this.msh = [...S].map(([kl, l]) => {
      let n = 0; for (const o of l) n += o.w.p.length / 3; const P = new Float32Array(n * 3), A = new Int8Array(n * 3), K = new Uint8Array(n * 3), I = new Float32Array(n), kc = new THREE.Color(); let v = 0; const B = new THREE.Box3();
      for (const o of l) {
        const { p, n: nn, k, f } = o.w, c = Math.cos(o.ry), s = Math.sin(o.ry); if (o.kol !== null) kc.set(o.kol); let mx = 0, wy = 0; for (let j = 1; j < p.length; j += 3) wy = Math.max(wy, p[j]); o.bx = 0; o.bz = 0; for (let j = 0; j < p.length; j += 3) if (p[j + 1] <= wy * 0.35) { o.bx = Math.max(o.bx, Math.abs(p[j]) * o.sk); o.bz = Math.max(o.bz, Math.abs(p[j + 2]) * o.sk); }
        for (let j = 0; j < p.length; j += 3, v++) { const x = p[j] * o.sk, y = p[j + 1] * o.sk, z = p[j + 2] * o.sk; P[v * 3] = x * c + z * s; P[v * 3 + 1] = y; P[v * 3 + 2] = z * c - x * s; A[v * 3] = (nn[j] * c + nn[j + 2] * s) * 127; A[v * 3 + 1] = nn[j + 1] * 127; A[v * 3 + 2] = (nn[j + 2] * c - nn[j] * s) * 127; const t = f[j / 3] && o.kol !== null; K[v * 3] = Math.sqrt(t ? kc.r * k[j] : k[j]) * 255; K[v * 3 + 1] = Math.sqrt(t ? kc.g * k[j + 1] : k[j + 1]) * 255; K[v * 3 + 2] = Math.sqrt(t ? kc.b * k[j + 2] : k[j + 2]) * 255; I[v] = o.i; mx = Math.max(mx, Math.hypot(x, y, z)); }
        o.mx = mx; B.expandByPoint(_v.set(o.x - mx, o.y - 2, o.z - mx)); B.expandByPoint(_v.set(o.x + mx, o.y + mx, o.z + mx));
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(K, 3, true)); g.setAttribute('aId', new THREE.BufferAttribute(I, 1)); g.boundingBox = B; g.boundingSphere = B.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.userData.tnij = true; m.userData.zas = kl[0] === 'm' ? ZNIKA : kl[0] === 's' ? 430 : 0; m.userData.co = 'rekwizyty ' + kl[0]; this.G.add(m); for (const o of l) o.w = null; return m;
    });
    // barwy zapisane pierwiastkiem (więcej odcieni w cieniach) — karta podnosi je do kwadratu
    const st = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { st.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor *= vColor;'); };
    this.reset(); return this;
  }
  zapisz(o) {
    const d = this.d, k = o.i * 8; let y = o.y, sy = 1;
    if (o.tryb === 'plywa') { _q.setFromEuler(_e.set(o.rx || 0, 0, o.rz || 0)); y += o.dy || 0; }
    else if (o.tryb === 'gniecie' && o.st) { _q.identity(); sy = 1 - 0.82 * o.kat; }
    else if (o.kat) { _q.setFromAxisAngle(_v.set(o.dz, 0, -o.dx), o.kat); y += 0.06 + Math.sin(Math.min(o.kat, 1.57)) * o.pol; }
    else _q.identity();
    d[k] = _q.x; d[k + 1] = _q.y; d[k + 2] = _q.z; d[k + 3] = _q.w; d[k + 4] = o.x; d[k + 5] = y; d[k + 6] = o.z; d[k + 7] = sy; this.zm = true;
  }
  reset() { this.pada.length = 0; for (const o of this.L) { o.st = 0; o.kat = 0; o.pr = 0; o.ton = 0; this.zapisz(o); } }
  powal(px, pz, r, vx = 0, vz = 0) {
    let ile = 0;
    for (let a = Math.floor((px - r) / HB); a <= Math.floor((px + r) / HB); a++) for (let b = Math.floor((pz - r) / HB); b <= Math.floor((pz + r) / HB); b++) { const l = this.siatka.get(a * 4096 + b); if (!l) continue;
      for (const o of l) { if (o.st) continue; const dx = o.x - px, dz = o.z - pz, d = Math.hypot(dx, dz); if (d > r + o.r) continue; const ux = dx / (d || 1) + vx, uz = dz / (d || 1) + vz, u = Math.hypot(ux, uz) || 1; o.dx = ux / u; o.dz = uz / u; { const c = Math.cos(o.ry), s = Math.sin(o.ry); let lx = o.dx * c - o.dz * s, lz = o.dx * s + o.dz * c; if (o.os === 'z') { lx = lx < 0 ? -1 : 1; lz = 0; } else if (o.os === 'x') { lz = lz < 0 ? -1 : 1; lx = 0; } o.dx = lx * c + lz * s; o.dz = lz * c - lx * s; o.pol = Math.abs(lx) * o.bx + Math.abs(lz) * o.bz; } o.st = 1; o.pr = 0.7 + 1.5 * Math.max(0, 1 - d / (r + o.r)); this.pada.push(o); ile++; } }
    return ile;
  }
  update(dt, wzrok) {
    if (wzrok) for (const m of this.msh) if (m.userData.zas) m.visible = m.geometry.boundingBox.distanceToPoint(wzrok) < m.userData.zas;
    for (let k = this.pada.length - 1; k >= 0; k--) {
      const o = this.pada[k], kres = o.tryb === 'gniecie' ? 1 : 1.5; o.pr += (o.tryb === 'gniecie' ? 14 : Math.sin(o.kat + 0.12) * 14 / Math.max(2.5, o.mx) * o.tempo) * dt; o.kat += o.pr * dt;
      if (o.kat >= kres) { o.kat = kres; if (o.tryb !== 'gniecie' && o.pr > 0.8) o.pr *= -0.2; else { this.pada.splice(k, 1); o.st = 2; } } this.zapisz(o);
    }
    if (this.zm) { this.zm = false; this.tex.needsUpdate = true; }
  }
}
