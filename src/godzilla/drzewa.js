import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uszum } from '../reaper/szum.js';

// Drzewa parku i nadmorskiego lasu: jedna siatka na gatunek; przewracają się pod stopą, gruzem i podmuchem.
// dane: [[x, z, rodzaj (0 liściaste, 1 sosna)], …]
const kolor = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function kula(r, x, y, z, sy, d, k) {
  const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const f = 1 + 0.2 * Math.sin(q.x * 3.1 + q.y * 4.7 + k) * Math.sin(q.z * 3.7 + k * 2); p.setXYZ(i, q.x * f, q.y * f * sy, q.z * f); }
  // normalne od środka: miękkie światło mimo małej liczby trójkątów
  const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); q.y = q.y / sy + r * 0.25; q.normalize(); n.setXYZ(i, q.x, q.y, q.z); }
  g.deleteAttribute('uv'); return g.translate(x, y, z);
}
// blisko: pień z konarami i kilka gęstszych kęp; daleko: dwie proste kępy (z tej odległości nie widać różnicy)
function geoDrzewa(rodz, blisko) {
  const pien = (h, r) => { const g = new THREE.CylinderGeometry(r * 0.45, r, h, blisko ? 6 : 3, 1, true).translate(0, h / 2, 0).toNonIndexed(); g.deleteAttribute('uv'); return kolor(g, rodz ? 0.42 : 0.3, rodz ? 0.26 : 0.24, rodz ? 0.17 : 0.18); };
  const konar = (h, a, l, kat) => { const g = new THREE.CylinderGeometry(0.05, 0.15, l, 3, 1, true).translate(0, l / 2, 0).rotateZ(kat).rotateY(a).translate(0, h, 0).toNonIndexed(); g.deleteAttribute('uv'); return kolor(g, rodz ? 0.38 : 0.27, rodz ? 0.24 : 0.22, 0.17); };
  const L = (g, s) => kolor(g, ...(rodz ? [0.13 * s, 0.24 * s, 0.12 * s] : [0.2 * s, 0.33 * s, 0.1 * s]));
  if (blisko === 0) return L(new THREE.OctahedronGeometry(1, 0).scale(rodz ? 2.6 : 3.3, rodz ? 2.1 : 3.4, rodz ? 2.6 : 3.3).translate(0, rodz ? 9.6 : 6, 0), 0.92);
  if (blisko === null) return mergeGeometries(rodz ? [pien(10.5, 0.34), L(kula(2.9, 0.1, 10, 0, 0.62, 0, 1), 0.92)] : [pien(5.5, 0.4), L(kula(3.5, 0, 6.6, 0, 0.95, 0, 2), 0.92)]);
  if (!blisko) return mergeGeometries(rodz ? [pien(10.5, 0.34), L(kula(2.7, 0.2, 10.4, 0, 0.62, 0, 1), 0.98), L(kula(2, 0.2, 8.9, -0.2, 0.5, 0, 4), 0.86)] : [pien(5.5, 0.4), L(kula(3.3, -0.2, 7.2, -0.1, 0.95, 0, 2), 0.98), L(kula(2.6, 0.5, 5.5, 0.4, 0.8, 0, 5), 0.86)]);
  return mergeGeometries(rodz
    ? [pien(10.8, 0.34), konar(8, 0.6, 1.9, 1), konar(8.6, 3, 1.9, 0.9), konar(7.6, 4.6, 1.6, 1.15), L(kula(2.4, 0.2, 10.8, 0, 0.55, 1, 1), 1), L(kula(1.8, -1.3, 9.2, 0.8, 0.46, 1, 4), 0.85), L(kula(1.7, 1.4, 9.5, -0.9, 0.46, 1, 7), 0.92)]
    : [pien(5.8, 0.4), konar(3.6, 0.5, 2.6, 0.8), konar(4, 2.6, 2.4, 0.7), konar(3.4, 4.4, 2.4, 0.9), L(kula(2.7, 0, 7.8, 0, 0.95, 1, 2), 1.02), L(kula(2.2, 1.9, 6.1, 0.9, 0.85, 1, 5), 0.88), L(kula(2.1, -1.7, 6.3, 1, 0.85, 1, 8), 0.94), L(kula(2, -0.1, 5.7, -1.9, 0.8, 1, 11), 0.86)]);
}
function mat() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uszum({}));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vLn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position + vec3(instanceMatrix[3].x * 0.37, 0.0, instanceMatrix[3].z * 0.41); vLn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform sampler2D szum; varying vec3 vL, vLn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 w = abs(vLn) + 0.001; w /= w.x + w.y + w.z; float a = texture2D(szum, vL.zy * 0.21).r * w.x + texture2D(szum, vL.xz * 0.21).r * w.y + texture2D(szum, vL.xy * 0.21).r * w.z, b = texture2D(szum, vL.xy * 0.63 + vL.z * 0.3).g;
          float ziel = step(diffuseColor.r, diffuseColor.g); if (ziel > 0.5) { if (a + b * 0.35 < 0.36 + 0.5 * pow(1.0 - abs(normalize(vNormal).z), 3.0) * 0.5) discard; diffuseColor.rgb *= 0.35 + 1.5 * a * (0.6 + 0.8 * b); } }`);
  };
  m.customProgramCacheKey = () => 'drzewa-godzilla'; return m;
}
// gęste liście z bliska: płatki z obrazkiem gałązki dookoła korony, tylko przy najbliższych drzewach
const BLISKO = 44;
function liscieTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); let r = 11; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let k = 0; k < 95; k++) { const a = L() * 6.283, d = Math.sqrt(L()) * 54, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, j = 120 + L() * 135 | 0; c.fillStyle = `rgb(${j},${j},${j})`; c.save(); c.translate(x, y); c.rotate(L() * 6.283); c.beginPath(); c.ellipse(0, 0, 9 + L() * 4, 4 + L() * 2, 0, 0, 7); c.fill(); c.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function geoLisci(rodz) {
  const K = rodz ? [[0.2, 10.6, 0, 2.6, 0.6], [-0.9, 8.9, 0.7, 2, 0.5], [1.2, 9.2, -0.8, 1.8, 0.5]] : [[0, 7.4, 0, 3.2, 1], [1.7, 5.7, 0.8, 2.4, 0.9], [-1.5, 5.9, -1.1, 2.3, 0.9]], P = [], N = [], U = [], C = []; let r = 5; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), kol = rodz ? [0.2, 0.36, 0.17] : [0.32, 0.52, 0.15];
  for (const [x, y, z, R, sy] of K) for (let i = 0; i < 26; i++) {
    n.set(L() - 0.5, L() - 0.42, L() - 0.5).normalize(); q.set(x + n.x * R * 0.96, y + n.y * R * 0.96 * sy, z + n.z * R * 0.96);
    a.set(L() - 0.5, L() - 0.5, L() - 0.5).normalize(); b.crossVectors(n, a).normalize(); a.crossVectors(b, n).addScaledVector(n, (L() - 0.5) * 1.1).normalize(); const s = 0.95 + L() * 0.6, j = 0.7 + 0.45 * (n.y * 0.5 + 0.5);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(q.x + a.x * u * s + b.x * v * s, q.y + a.y * u * s + b.y * v * s, q.z + a.z * u * s + b.z * v * s); N.push(n.x, n.y + 0.25, n.z); U.push(u / 2 + 0.5, v / 2 + 0.5); C.push(kol[0] * j, kol[1] * j, kol[2] * j); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _o = new THREE.Vector3(), _k = new THREE.Quaternion();
const PION = new THREE.Vector3(0, 1, 0), HB = 16, GESTE = 36, PROG = 60, DAL = 170, BDAL = 380;      // BDAL: dalej sama bryłka bez pnia
export class Drzewa {
  constructor(grupa, dane, naMat = (m) => m) {
    const n = dane.length; this.n = n; this.x = new Float32Array(n); this.z = new Float32Array(n); this.sk = new Float32Array(n); this.sy = new Float32Array(n); this.ob = new Float32Array(n);
    this.kat = new Float32Array(n); this.pr = new Float32Array(n); this.dx = new Float32Array(n); this.dz = new Float32Array(n); this.st = new Uint8Array(n); this.r = new Uint8Array(n); this.pada = [];
    this.mac = new Float32Array(n * 16); this.kol = new Float32Array(n * 3); this.siatka = new Map(); const ile = [0, 0], M = naMat(mat()), c = new THREE.Color(); this.naPada = null;
    dane.forEach((d) => ile[d[2]]++);
    const zbior = (g, m, ile) => { const s = new THREE.InstancedMesh(g, m, Math.max(1, ile)); s.count = 0; s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.setColorAt(0, c); s.instanceColor.setUsage(THREE.DynamicDrawUsage); s.frustumCulled = false; grupa.add(s); return s; };
    this.msh = [0, 1].map((k) => zbior(geoDrzewa(k, false), M, ile[k])); this.dal = [0, 1].map((k) => zbior(geoDrzewa(k, null), M, ile[k])); this.bdal = [0, 1].map((k) => { const g = geoDrzewa(k, 0); g.deleteAttribute('uv'); return zbior(g, M, ile[k]); }); this.bli = [0, 1].map((k) => zbior(geoDrzewa(k, true), M, Math.min(GESTE, ile[k])));
    dane.forEach((d, i) => {
      const h = (a) => { const v = Math.sin(d[0] * 12.9898 * a + d[1] * 78.233) * 43758.5453; return v - Math.floor(v); };
      this.x[i] = d[0]; this.z[i] = d[1]; this.r[i] = d[2]; const w = 0.82 + h(1) * 0.58, q = 0.88 + h(6) * 0.3; this.sk[i] = w * q; this.sy[i] = w / Math.sqrt(q); this.ob[i] = h(2) * 6.283;
      this.kol[i * 3] = 0.72 + h(3) * 0.62; this.kol[i * 3 + 1] = 0.82 + h(4) * 0.36; this.kol[i * 3 + 2] = 0.7 + h(5) * 0.45;
      const k = Math.floor(d[0] / HB) * 4096 + Math.floor(d[1] / HB); let l = this.siatka.get(k); if (!l) this.siatka.set(k, l = []); l.push(i);
    });
    const ML = naMat(new THREE.MeshLambertMaterial({ map: liscieTex(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.lis = [0, 1].map((k) => { const m = zbior(geoLisci(k), ML, BLISKO); m.visible = false; return m; }); this.lisT = 0; this.gx = 1e9; this.gz = 0;
    this.reset();
  }
  wys(i) { return (this.r[i] ? 11 : 9.2) * this.sy[i]; }
  prom(i) { return (this.r[i] ? 2 : 3) * this.sk[i]; }
  // podział na bliskie i dalekie: przeliczany, gdy patrzący się przesunie albo drzewo się przewraca
  podziel(x, z) {
    this.gx = x; this.gz = z; const n = [0, 0], g = [0, 0], w = [0, 0], v = [0, 0], { mac, kol } = this, K = this.kier, ky = K ? K.y * (6 - (this.gy || 6)) : 0;
    for (let i = 0; i < this.n; i++) {
      const t = this.r[i], dx = this.x[i] - x, dz = this.z[i] - z, d2 = dx * dx + dz * dz; if (K && d2 > 1600) { const l = Math.sqrt(d2 + ((this.gy || 6) - 6) ** 2); if (dx * K.x + dz * K.z + ky < l * 0.12 - 8) continue; }      // za plecami patrzącego
      const b = d2 < PROG * PROG && g[t] < this.bli[t].instanceMatrix.count, da = !b && d2 > DAL * DAL, bd = da && d2 > BDAL * BDAL, M = b ? this.bli[t] : bd ? this.bdal[t] : da ? this.dal[t] : this.msh[t], k = b ? g[t]++ : bd ? v[t]++ : da ? w[t]++ : n[t]++, A = M.instanceMatrix.array, C = M.instanceColor.array;
      for (let q = 0; q < 16; q++) A[k * 16 + q] = mac[i * 16 + q]; C[k * 3] = kol[i * 3]; C[k * 3 + 1] = kol[i * 3 + 1]; C[k * 3 + 2] = kol[i * 3 + 2];
    }
    for (const [L, q] of [[this.msh, n], [this.bli, g], [this.dal, w], [this.bdal, v]]) L.forEach((M, t) => { M.count = q[t]; M.visible = q[t] > 0; for (const [a, e] of [[M.instanceMatrix, 16], [M.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, q[t] * e); a.needsUpdate = true; } });
  }
  // liście przy najbliższych drzewach (oko: położenie gracza albo null, gdy patrzy z wysoka)
  liscie(oko) {
    const L = this._l || (this._l = []); L.length = 0;
    if (oko && oko.y < 45) for (let a = Math.floor((oko.x - 60) / HB); a <= Math.floor((oko.x + 60) / HB); a++) for (let b = Math.floor((oko.z - 60) / HB); b <= Math.floor((oko.z + 60) / HB); b++) { const l = this.siatka.get(a * 4096 + b); if (l) for (const i of l) { const d = Math.hypot(this.x[i] - oko.x, this.z[i] - oko.z, oko.y - 5); if (d < 60) L.push([d, i]); } }
    L.sort((a, b) => a[0] - b[0]); const n = [0, 0], c = this._c || (this._c = new THREE.Color());
    for (let k = 0; k < Math.min(BLISKO, L.length); k++) { const i = L[k][1], t = this.r[i], M = this.lis[t]; M.setMatrixAt(n[t], _m.fromArray(this.mac, i * 16)); M.setColorAt(n[t]++, c.fromArray(this.kol, i * 3)); }
    this.lis.forEach((M, t) => { M.count = n[t]; M.visible = n[t] > 0; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; });
  }
  reset() { this.st.fill(0); this.kat.fill(0); this.pr.fill(0); this.pada.length = 0; for (let i = 0; i < this.n; i++) this.zapisz(i); this.podziel(this.gx, this.gz); }
  zapisz(i) {
    _k.setFromAxisAngle(PION, this.ob[i]); if (this.kat[i]) _q.setFromAxisAngle(_o.set(this.dz[i], 0, -this.dx[i]), this.kat[i]).multiply(_k); else _q.copy(_k);
    const s = this.sk[i]; _m.compose(_p.set(this.x[i], this.st[i] ? 0.15 : -0.1, this.z[i]), _q, _s.set(s, this.sy[i], s)).toArray(this.mac, i * 16);
  }
  // przewraca drzewa w promieniu; vx, vz: skąd idzie pęd (może być 0)
  powal(px, pz, r, vx = 0, vz = 0) {
    let ile = 0;
    for (let a = Math.floor((px - r) / HB); a <= Math.floor((px + r) / HB); a++) for (let b = Math.floor((pz - r) / HB); b <= Math.floor((pz + r) / HB); b++) {
      const l = this.siatka.get(a * 4096 + b); if (!l) continue;
      for (const i of l) {
        if (this.st[i]) continue; const dx = this.x[i] - px, dz = this.z[i] - pz, d = Math.hypot(dx, dz); if (d > r) continue;
        const ux = dx / (d || 1) + vx, uz = dz / (d || 1) + vz, u = Math.hypot(ux, uz) || 1; this.dx[i] = ux / u; this.dz[i] = uz / u; this.st[i] = 1; this.pr[i] = 0.5 + 1.2 * (1 - d / r); this.pada.push(i); if (this.naPada) this.naPada(i); ile++;
      }
    }
    return ile;
  }
  // oko: skąd widać liście (null u potwora), wzrok: skąd patrzy gracz
  update(dt, oko, wzrok = oko, kier = null) {
    // przy obrocie głowy o kilkanaście stopni wybór drzew liczony jest od nowa, z zapasem poza polem widzenia
    let obr = false; if (kier) { if (!this.kier) { this.kier = kier.clone(); obr = true; } else if (this.kier.dot(kier) < 0.97) { this.kier.copy(kier); obr = true; } } else if (this.kier) { this.kier = null; obr = true; } if (wzrok) this.gy = wzrok.y;
    const ruch = this.pada.length > 0; if (wzrok && (obr || Math.hypot(wzrok.x - this.gx, wzrok.z - this.gz) > 9)) { this.gx = wzrok.x; this.gz = wzrok.z; if (!ruch) this.podziel(this.gx, this.gz); }
    this.lisT -= dt; if (this.lisT <= 0 || (this.pada.length && this.lis[0].visible)) { this.lisT = 0.35; this.liscie(oko); }
    if (!ruch) return;
    for (let k = this.pada.length - 1; k >= 0; k--) {
      const i = this.pada[k]; this.pr[i] += Math.sin(this.kat[i] + 0.12) * 1.5 * dt; this.kat[i] += this.pr[i] * dt;
      if (this.kat[i] > 1.47) { this.kat[i] = 1.47; if (this.pr[i] > 0.5) this.pr[i] *= -0.22; else { this.pada.splice(k, 1); this.st[i] = 2; } }
      this.zapisz(i);
    }
    this.podziel(this.gx, this.gz);
  }
}
