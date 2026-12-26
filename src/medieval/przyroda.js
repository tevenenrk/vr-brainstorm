import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../terrain.js';

// Drzewa, krzewy, głazy, trzciny, trawa pod nogami i budowle na polu bitwy.
// Z daleka (stół) rysowane są proste wersje; dokładne tylko wokół żołnierza.
const K = 1.6, V = (x, y, z) => new THREE.Vector3(x, y, z);
const bez = (g) => (g.index ? g.toNonIndexed() : g);
// kolor wierzchołka z funkcji (x, y, z, szum) → [r, g, b]
function maluj(g, f, rng) { g = bez(g); for (const n of Object.keys(g.attributes)) if (!['position', 'normal'].includes(n)) g.deleteAttribute(n); const P = g.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i += 3) { const s = rng ? 0.88 + rng() * 0.24 : 1; for (let q = 0; q < 3; q++) { const k = f(P.getX(i + q), P.getY(i + q), P.getZ(i + q)); c[(i + q) * 3] = k[0] * s; c[(i + q) * 3 + 1] = k[1] * s; c[(i + q) * 3 + 2] = k[2] * s; } } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const pien = (r0, r1, h, n, kol, rng) => maluj(new THREE.CylinderGeometry(r1, r0, h, n, 1, true).translate(0, h / 2, 0), (x, y) => kol.map((v) => v * (0.75 + 0.35 * y / h)), rng);
// świerk: piętra gałęzi o postrzępionych, opadających brzegach
function swierk(det, rng) {
  const P = [pien(0.24, 0.1, det ? 5 : 3, det ? 7 : 4, [0.17, 0.115, 0.075], rng)], T = det ? 8 : 4, n = det ? 12 : 7;
  for (let k = 0; k < T; k++) {
    const u = k / (T - 1), y = 1.5 + u * 6.1, r = (2.15 - 1.75 * u) * (0.92 + rng() * 0.16), h = det ? 1.7 - u * 0.3 : 2.5 - u * 0.5, g = new THREE.ConeGeometry(r, h, n, det ? 2 : 1, true), p = g.attributes.position, ob = rng() * 6;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / r, a = Math.atan2(z, x), zb = 1 + (Math.round((a / 6.2832) * n) % 2 ? -0.24 : 0.12) * d; p.setXYZ(i, x * zb, p.getY(i) - d * d * (det ? 0.35 : 0.2) + (Math.round((a / 6.2832) * n) % 2 ? 0.16 : 0) * d, z * zb); }
    g.rotateY(ob).translate(0, y + h * 0.35, 0); g.computeVertexNormals(); P.push(maluj(g, (x, yy, z) => { const d = Math.min(1, Math.hypot(x, z) / Math.max(0.3, r)); return [0.035 + 0.075 * d, 0.075 + 0.125 * d + u * 0.03, 0.035 + 0.035 * d]; }, rng));
  }
  return mergeGeometries(P).scale(K, K, K);
}
// kłąb liści: pognieciona kula, jaśniejsza u góry
function klab(x, y, z, r, det, kol, rng) {
  const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; if (!m.has(k)) m.set(k, 0.8 + rng() * 0.36); const s = m.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.84, p.getZ(i) * s); }
  // normalne od środka kłębu: miękkie światło zamiast ostrych ścianek
  const n = g.attributes.normal, v = V(0, 0, 0), w = V(0, 0, 0); g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); w.fromBufferAttribute(n, i).lerp(v, 0.9).normalize(); n.setXYZ(i, w.x, w.y, w.z); }
  g.translate(x, y, z); return maluj(g, (a, b) => { const u = Math.min(1, Math.max(0, (b - y + r) / (2 * r))); return kol.map((c) => c * (0.45 + 0.8 * u)); }, rng);
}
function dab(det, rng, kol = [0.115, 0.19, 0.045], pk = [0.2, 0.15, 0.1]) {
  const P = [pien(0.36, 0.2, 3, det ? 8 : 4, pk, rng)], d = det ? 1 : 0; if (det) for (let i = 0; i < 4; i++) { const a = i * 1.6 + rng(); P.push(maluj(new THREE.CylinderGeometry(0.07, 0.15, 2.2, 5, 1, true).translate(0, 1.1, 0).rotateX(0.75).rotateY(a).translate(0, 2.3, 0), () => pk, rng)); }
  const L = det ? [[0, 5.3, 0, 1.75], [1.35, 4.3, 0.5, 1.35], [-1.25, 4.5, 0.7, 1.35], [0.3, 4.1, -1.4, 1.3], [-0.6, 4.0, 1.45, 1.15], [-0.9, 5.4, -0.8, 1.2], [0.95, 5.6, 0.75, 1.15]] : [[0, 5.2, 0, 1.9], [1.2, 4.3, 0.5, 1.5], [-1.1, 4.4, 0.7, 1.5], [0.1, 4.2, -1.2, 1.45]];
  for (const [x, y, z, r] of L) P.push(klab(x, y, z, r, d, kol, rng)); return mergeGeometries(P).scale(K, K, K);
}
function brzoza(det, rng) {
  const P = [maluj(new THREE.CylinderGeometry(0.07, 0.17, 5, det ? 7 : 4, det ? 9 : 1, true).translate(0, 2.5, 0), (x, y) => (det && Math.sin(y * 9 + x * 14) > 0.72 ? [0.09, 0.085, 0.08] : [0.62, 0.6, 0.55]), null)];
  for (const [x, y, z, r] of det ? [[0, 6.4, 0, 1.05], [0.6, 5.3, 0.3, 1.0], [-0.55, 5.0, -0.2, 1.05], [0.15, 4.2, -0.6, 0.85], [0.1, 4.0, 0.7, 0.8], [0, 7.3, 0.1, 0.65]] : [[0, 6.3, 0, 1.2], [0.4, 5, 0.2, 1.25], [-0.3, 4.4, -0.2, 1.05]]) P.push(klab(x, y, z, r, det ? 1 : 0, [0.2, 0.27, 0.065], rng));
  return mergeGeometries(P).scale(K, K, K);
}
const krzakMaly = () => klab(0, 0.42, 0, 0.92, 0, [0.105, 0.17, 0.05], mulberry32(5)).scale(K * 1.15, K, K);
const krzak = (det, rng) => (!det ? krzakMaly() : mergeGeometries([[0, 0.5, 0, 0.75], [0.65, 0.4, 0.2, 0.55], [-0.5, 0.38, 0.35, 0.55]].map(([x, y, z, r]) => klab(x, y, z, r, 1, [0.105, 0.17, 0.05], rng))).scale(K, K, K));
function glaz(det, rng) { const g = new THREE.IcosahedronGeometry(0.8, det ? 1 : 0), p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`; if (!m.has(k)) m.set(k, 0.72 + rng() * 0.5); const s = m.get(k); p.setXYZ(i, p.getX(i) * s * 1.2, Math.max(-0.35, p.getY(i) * s * 0.75), p.getZ(i) * s); } g.computeVertexNormals(); return maluj(g, (x, y) => (y > 0.32 ? [0.26, 0.28, 0.2] : [0.29, 0.28, 0.26]).map((c) => c * (0.75 + 0.3 * (y + 0.4))), rng).scale(K, K, K); }
export function zdzbla(n, h, rozrzut, dol, gora, rng, klos) {      // kępka źdźbeł: każde to jeden smukły trójkąt
  const p = [], c = [], N = []; for (let i = 0; i < n; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * rozrzut, x = Math.cos(a) * r, z = Math.sin(a) * r, k = rng() * 6.283, w = 0.018 + rng() * 0.016, hh = h * (0.6 + rng() * 0.6), le = (0.12 + rng() * 0.3) * hh, l = rng() * 6.283; p.push(x - Math.cos(k) * w, 0, z - Math.sin(k) * w, x + Math.cos(k) * w, 0, z + Math.sin(k) * w, x + Math.cos(l) * le, hh, z + Math.sin(l) * le); const s = 0.8 + rng() * 0.4; for (const q of [dol, dol, gora]) c.push(q[0] * s, q[1] * s, q[2] * s); for (let q = 0; q < 3; q++) N.push(0, 1, 0);
    if (klos) { const ex = x + Math.cos(l) * le, ez = z + Math.sin(l) * le; p.push(ex - Math.cos(k) * 0.035, hh * 0.86, ez - Math.sin(k) * 0.035, ex + Math.cos(k) * 0.035, hh * 0.86, ez + Math.sin(k) * 0.035, ex + Math.cos(l) * 0.06, hh * 1.16, ez + Math.sin(l) * 0.06); for (let q = 0; q < 3; q++) { c.push(...klos.map((v) => v * s)); N.push(0, 1, 0); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g.scale(K, K, K);
}
const wiatr = (mat, sila, czas, liscie) => { mat.onBeforeCompile = (s) => { s.uniforms.czas = czas; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float czas;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 o = vec3(instanceMatrix[3]); float w = sin(czas * 1.7 + o.x * 0.13 + o.z * 0.09) + 0.5 * sin(czas * 3.9 + o.x * 0.7 + o.z * 0.5); float u = max(0.0, position.y); transformed.x += w * u * u * ${sila.toFixed(4)}; transformed.z += w * u * u * ${(sila * 0.5).toFixed(4)}; }`);
  if (liscie) { s.uniforms.lis = { value: liscie }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform sampler2D lis;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float a = texture2D(lis, vL.xy * 0.24 + vL.z * 0.11).r, b = texture2D(lis, vL.zy * 0.24 + vL.x * 0.13).r; diffuseColor.rgb *= 0.3 + 1.4 * mix(a, b, 0.5) * (0.4 + 1.2 * max(a, b)); }'); }
  else s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  }; mat.customProgramCacheKey = () => 'wiatr' + sila + !!liscie; return mat; };

// kafelek liści: jasne i ciemne listki (średnia jasność 0,5)
function kafLisci() {
  const R = 256, c = document.createElement('canvas'); c.width = c.height = R; const x = c.getContext('2d'), los = mulberry32(77); x.fillStyle = '#3c3c3c'; x.fillRect(0, 0, R, R);
  for (let i = 0; i < 1500; i++) { const px = los() * R, py = los() * R, a = los() * 6.3, l = 5 + los() * 6, j = 60 + (i / 1500) * 150 * (0.6 + los() * 0.5); for (const dx of [-R, 0, R]) for (const dy of [-R, 0, R]) { if (px + dx < -12 || px + dx > R + 12 || py + dy < -12 || py + dy > R + 12) continue; x.fillStyle = `rgb(${j},${j},${j})`; x.beginPath(); x.ellipse(px + dx, py + dy, l, l * 0.42, a, 0, 6.3); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const wyslij = (s) => { if (s.count) for (const a of [s.instanceMatrix, s.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, s.count * a.itemSize); a.needsUpdate = true; } };
const ZASIEG = 30, KROK_T = 1.05;      // trawa: promień wokół oka i gęstość (m mapy)
export class Przyroda {
  constructor(field, o) {
    this.f = field; this.o = o; this.czas = { value: 0 }; this.stan = ''; this.tT = 0; const rng = mulberry32(9), r2 = mulberry32(21), G = field.group;
    const L = { swierk: [], dab: [], brzoza: [], krzak: [], glaz: [] }, pol = field, dod = (k, x, z, s, sy = 1, wpust = 0.2) => L[k].push([x, pol.heightAt(x, z) - wpust * s, z, s, rng() * 6.283, sy, rng()]);
    const wolne = (x, z) => !pol.water(x, z) && Math.abs(x - o.roadX(z)) > 7 && o.wPolu(x, z, 2) < 0 && !pol.przyZabudowie(x, z, 3);
    for (let z = -316; z < 316; z += 5) for (let x = -236; x < 236; x += 5) {
      const px = x + (rng() - 0.5) * 4.4, pz = z + (rng() - 0.5) * 4.4; if (!wolne(px, pz)) continue; const las = pol.forest(px, pz), h = pol.heightAt(px, pz), nad = h < 2.2;
      if (las ? rng() < 0.23 : rng() < 0.0035) { const t = rng(), mix = pol.n2(px / 60 + 4, pz / 60); dod(mix > 0.05 ? (t < 0.78 ? 'swierk' : 'dab') : mix > -0.35 ? (t < 0.6 ? 'dab' : t < 0.82 ? 'brzoza' : 'swierk') : t < 0.6 ? 'brzoza' : 'dab', px, pz, 0.72 + rng() * 0.55, 0.9 + rng() * 0.25); }
      const brzegLasu = !las && (pol.forest(px + 9, pz) || pol.forest(px - 9, pz) || pol.forest(px, pz + 9) || pol.forest(px, pz - 9));
      if (rng() < (brzegLasu ? 0.16 : las ? 0.05 : nad ? 0.05 : 0.004)) dod('krzak', px + 1.3, pz - 1, 0.6 + rng() * 0.8);
      const st = Math.abs(pol.heightAt(px + 3, pz) - pol.heightAt(px - 3, pz)) + Math.abs(pol.heightAt(px, pz + 3) - pol.heightAt(px, pz - 3)); if (rng() < (st > 2.6 ? 0.2 : st > 1.8 ? 0.05 : 0.004)) { dod('glaz', px - 1.5, pz + 1.2, 0.35 + rng() * rng() * 1.3, 0.8 + rng() * 0.5, 0.3); if (rng() < 0.5) dod('glaz', px - 0.2, pz + 2.1, 0.25 + rng() * 0.3, 1, 0.25); }
    }
    for (const [cx, cz, a, b, k] of o.POLA) { const c = Math.cos(k), s = Math.sin(k); for (const [u, v, n] of [[1, 0, b], [-1, 0, b], [0, 1, a], [0, -1, a]]) for (let t = -n; t < n; t += 3.6) { if (rng() < 0.42) continue; const p = u ? u * (a + 1.6) : t, q = v ? v * (b + 1.6) : t, x = cx + p * c + q * s, z = cz - p * s + q * c; if (Math.abs(x) > 237 || Math.abs(z) > 317 || pol.water(x, z)) continue; if (rng() < 0.12) dod(rng() < 0.5 ? 'dab' : 'brzoza', x, z, 0.6 + rng() * 0.4); else dod('krzak', x, z, 0.6 + rng() * 0.55); } }      // żywopłoty
    const B = { swierk: [swierk, 1], dab: [dab, 1], brzoza: [brzoza, 1], krzak: [krzak, 1], glaz: [glaz, 0] }, mat = new THREE.MeshLambertMaterial({ vertexColors: true }), matL = wiatr(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.0011, this.czas, kafLisci()), c = new THREE.Color(); this.R = [];
    for (const [k, [bud, lisc]] of Object.entries(B)) {
      const l = L[k], n = l.length, M = new Float32Array(n * 16), C = new Float32Array(n * 3), m = new THREE.Matrix4(), q = new THREE.Quaternion(); l.forEach((t, i) => { m.compose(V(t[0], t[1], t[2]), q.setFromEuler(new THREE.Euler((t[6] - 0.5) * 0.1, t[4], (t[6] * 7 % 1 - 0.5) * 0.1)), V(t[3], t[3] * t[5], t[3])).toArray(M, i * 16); c.setRGB(1, 1, 1).offsetHSL(0, 0, 0); const j = 0.8 + t[6] * 0.42, cie = (t[6] * 13) % 1; c.setRGB(j * (0.92 + cie * 0.22), j, j * (1.04 - cie * 0.16)).toArray(C, i * 3); });
      const mk = (det, cap) => { const g = bud(det, mulberry32(5)), s = new THREE.InstancedMesh(g, det && lisc ? matL : mat, cap); s.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); s.frustumCulled = false; s.count = 0; s.name = k + det; G.add(s); return s; }; this.R.push({ k, l, n, M, C, lo: mk(0, n), hi: mk(1, Math.min(n, 150)), R: k === 'glaz' || k === 'krzak' ? 38 : 58 });
    }
    // trawa, zboże, trzciny
    const mt = wiatr(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.09, this.czas), mk = (g, cap) => { const s = new THREE.InstancedMesh(g, mt, cap); s.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.frustumCulled = false; s.count = 0; G.add(s); return s; };
    this.trawa = mk(zdzbla(13, 0.34, 0.4, [0.1, 0.15, 0.035], [0.27, 0.33, 0.1], r2), 3400); this.zboze = mk(zdzbla(9, 0.95, 0.36, [0.3, 0.24, 0.07], [0.62, 0.47, 0.16], r2, [0.66, 0.5, 0.18]), 2000);
    const tr = []; for (let i = 0; i < 1500 && tr.length < 420; i++) { const naP = i % 3 === 0, a = r2() * 6.283, x = naP ? o.POND.x + r2() * 98 : o.POND.x + Math.cos(a) * o.POND.r * (0.75 + r2() * 0.5), z = naP ? o.potokZ(x) + (r2() < 0.5 ? -1 : 1) * (2.2 + r2() * 4) : o.POND.z + Math.sin(a) * o.POND.r * (0.75 + r2() * 0.5), h = pol.heightAt(x, z); if (h > -0.55 && h < 0.45 && pol.n3(x / 9, z / 9) > -0.15) tr.push([x, h, z]); }
    const mTr = wiatr(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.02, this.czas), t = new THREE.InstancedMesh(zdzbla(10, 1.7, 0.42, [0.11, 0.15, 0.04], [0.32, 0.33, 0.13], r2, [0.2, 0.11, 0.05]), mTr, tr.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(); tr.forEach(([x, y, z], i) => t.setMatrixAt(i, m.compose(V(x, y - 0.1, z), q.setFromAxisAngle(V(0, 1, 0), i), V(1, 0.7 + (i * 0.37) % 0.7, 1)))); t.computeBoundingSphere(); G.add(t);
    this.rozdziel(null); this.stol = new THREE.Mesh(this.sklejona(), mat); this.stol.name = 'przyrodaStol'; G.add(this.stol); this.zasieg = ZASIEG;
  }
  // Na stół: wszystkie drzewa, krzewy i głazy w jednej nieruchomej siatce (jedno polecenie rysowania, kolory i normalne w bajtach)
  sklejona() {
    let ile = 0; const L = this.R.map((r) => { const g = r.lo.geometry, co = r.k === 'krzak' ? 2 : 1; ile += Math.ceil(r.n / co) * g.attributes.position.count; return { r, g, co }; });
    const P = new Float32Array(ile * 3), N = new Int8Array(ile * 4), C = new Uint8Array(ile * 4), m = new THREE.Matrix4(), v = V(0, 0, 0); let o = 0; const b = (x) => Math.min(255, Math.round(Math.max(0, x) * 255));
    for (const { r, g, co } of L) { const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < r.n; i += co) { m.fromArray(r.M, i * 16); for (let k = 0; k < p.count; k++, o++) { v.fromBufferAttribute(p, k).applyMatrix4(m).toArray(P, o * 3); v.fromBufferAttribute(n, k).transformDirection(m); N[o * 4] = v.x * 127; N[o * 4 + 1] = v.y * 127; N[o * 4 + 2] = v.z * 127; C[o * 4] = b(c.getX(k) * r.C[i * 3]); C[o * 4 + 1] = b(c.getY(k) * r.C[i * 3 + 1]); C[o * 4 + 2] = b(c.getZ(k) * r.C[i * 3 + 2]); C[o * 4 + 3] = 255; } } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); q.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); return q;
  }
  // pojedyncze drzewa były potrzebne do namalowania cieni; na stole zastępuje je sklejona siatka
  gotowaMapa() { this.pokaz(true); }
  pokaz(stol) { this.stol.visible = stol; for (const r of this.R) { r.lo.visible = !stol && r.lo.count > 0; r.hi.visible = !stol && r.hi.count > 0; } this.trawa.visible = !stol; this.zboze.visible = !stol; }
  // które drzewa rysować dokładnie, które prosto
  rozdziel(oko, tylko = -1) {
    for (const r of tylko < 0 ? this.R : [this.R[tylko]]) { let a = 0, b = 0; const R2 = (r.R * (this.promien ?? 1)) ** 2; for (let i = 0; i < r.n; i++) { const o = i * 16, dx = oko ? r.M[o + 12] - oko.x : 1e9, dz = oko ? r.M[o + 14] - oko.z : 0, hi = dx * dx + dz * dz < R2 && b < r.hi.instanceMatrix.count, s = hi ? r.hi : r.lo, n = hi ? b++ : a++, T = s.instanceMatrix.array, C = s.instanceColor.array; for (let k = 0; k < 16; k++) T[n * 16 + k] = r.M[o + k]; for (let k = 0; k < 3; k++) C[n * 3 + k] = r.C[i * 3 + k]; }
      r.lo.count = a; r.hi.count = b; r.lo.visible = a > 0; r.hi.visible = b > 0; wyslij(r.lo); wyslij(r.hi); }
  }
  // trawa dookoła oka powstaje po kawałku przez kilkanaście klatek (całość naraz przycinała obraz co parę kroków);
  // do karty graficznej trafia dopiero gotowa, więc nic nie miga. Zwraca true, gdy skończone.
  siejTrawe(st, wiersze) {
    const oko = st.oko, ZASIEG = st.z, f = this.f, o = this.o, T = this.trawa, Z = this.zboze, A = T.instanceMatrix.array, B = Z.instanceMatrix.array, CA = T.instanceColor.array, CB = Z.instanceColor.array; let n = st.n, z2 = st.z2; const k = KROK_T, i0 = Math.floor((oko.x - ZASIEG) / k), i1 = Math.ceil((oko.x + ZASIEG) / k), j0 = Math.floor((oko.z - ZASIEG) / k), j1 = Math.ceil((oko.z + ZASIEG) / k);
    const od = j0 + st.w, doJ = Math.min(j1, od + wiersze - 1);
    for (let j = od; j <= doJ; j++) for (let i = i0; i <= i1; i++) {
      let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); const r1 = ((h ^ (h >>> 16)) >>> 0) / 4294967296; h = Math.imul(h ^ 0x5bd1e995, 1540483477); const r2 = ((h ^ (h >>> 15)) >>> 0) / 4294967296, r3 = (r1 * 57.31) % 1, x = (i + r1) * k, z = (j + r2) * k, d = Math.hypot(x - oko.x, z - oko.z); if (d > ZASIEG || !f.inside(x, z)) continue; const zan = Math.min(1, (ZASIEG - d) / 9); if (r3 > 0.35 + zan * 0.65) continue;
      const y = f.heightAt(x, z); if (y < 0.55 || Math.abs(x - o.roadX(z)) < 3.6 + r1 * 1.6) continue; const p = o.wPolu(x, z), zb = p >= 0 && o.POLA[p][5] === 0; if (p >= 0 && !zb && o.POLA[p][5] === 1) continue; if (f.przyZabudowie(x, z, -1)) continue; const las = p < 0 && f.forest(x, z); if (las && r2 > 0.3) continue;
      const g = f.n1(x / 23, z / 23), s = zan * (zb ? 0.85 + r2 * 0.35 : (0.55 + r2 * 0.75) * (1 + g * 0.5)), a = r1 * 40, c = Math.cos(a) * s, q = Math.sin(a) * s, S = zb ? B : A, C = zb ? CB : CA, e = zb ? z2 : n; if (e >= (zb ? 2000 : 3400)) continue; if (zb) z2++; else n++;
      S.set([c, 0, -q, 0, 0, s, 0, 0, q, 0, c, 0, x, y - 0.04, z, 1], e * 16); const w = 0.8 + r3 * 0.4, su = zb ? 0 : Math.max(0, g) * 0.7; C[e * 3] = w * (1 + su * 0.6); C[e * 3 + 1] = w; C[e * 3 + 2] = w * (1 - su * 0.2);
    }
    st.n = n; st.z2 = z2; st.w += wiersze; if (doJ < j1) return false;
    T.count = n; Z.count = z2; wyslij(T); wyslij(Z); return true;
  }
  update(oko, blisko, dt, czas) {
    this.czas.value = czas; if (!blisko) { if (this.stan !== 'stol') { this.stan = 'stol'; this.trawa.count = this.zboze.count = 0; this.pokaz(true); } return; }
    if (this.stan !== 'bok') { this.stan = 'bok'; this.pokaz(false); this.pT = null; this.pD = null; this.sieje = null; this.dzieli = -1; }
    if (this.sieje) { if (this.siejTrawe(this.sieje, 5)) this.sieje = null; }
    else if (this.dzieli >= 0) { this.rozdziel(this.pD, this.dzieli); if (++this.dzieli >= this.R.length) this.dzieli = -1; }
    else if (!this.pT || Math.hypot(oko.x - this.pT.x, oko.z - this.pT.z) > 3.2) { this.pT = oko.clone(); this.sieje = { oko: this.pT, w: 0, n: 0, z2: 0, z: this.zasieg }; }
    else if (!this.pD || Math.hypot(oko.x - this.pD.x, oko.z - this.pD.z) > 9) { this.pD = oko.clone(); this.dzieli = 0; }
  }
}

// ---------- budowle: chaty, wiatrak, ruina wieży, płoty, stogi ----------
export function budowle(f, { ZAGRODY, WIEZA, MLYN, POLA, roadX }) {
  const rng = mulberry32(33), P = [], daj = (g, kol, x, y, z, ob = 0) => { P.push(maluj(g, (a, b) => kol, rng).scale(K, K, K).rotateY(ob).translate(x, y, z)); }, box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), DR = [0.17, 0.115, 0.07], TY = [0.56, 0.5, 0.39], ST = [0.34, 0.26, 0.12], KA = [0.33, 0.315, 0.29];
  // dwuspadowy dach (strzecha) z okapem
  const dach = (w, h, d, y) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.lineTo(w / 2 - 0.28, -0.1); s.lineTo(0, h - 0.34); s.lineTo(-w / 2 + 0.28, -0.1); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, y, -d / 2); };
  ZAGRODY.forEach(([x, z, ob], i) => {
    const y = f.heightAt(x, z) - 0.15, w = 4.2 + (i % 3) * 0.5, d = 5.6 + (i % 2) * 1.4, h = 2.25, r = 2.5; const D = (g, k) => daj(g, k, x, y, z, ob);
    D(box(w + 0.25, 0.4, d + 0.25, 0, 0, 0), KA); D(box(w, h, d, 0, 0.3, 0), TY); const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, r - 0.3); D(new THREE.ExtrudeGeometry(s, { depth: d - 0.04, bevelEnabled: false }).translate(0, h + 0.3, -d / 2 + 0.02), TY); D(dach(w + 1.3, r, d + 1, h + 0.12), ST);
    for (const sx of [-1, 1]) { for (let k = -2; k <= 2; k++) D(box(0.12, h, 0.17, sx * w / 2, 0.3, k * (d / 4 - 0.04)), DR); for (const hy of [0.32, 1.3, h + 0.14]) D(box(0.13, 0.15, d, sx * w / 2, hy, 0), DR); }
    for (const sz of [-1, 1]) { for (const kx of [-0.5, -0.17, 0.17, 0.5]) D(box(0.16, h, 0.12, kx * w, 0.3, sz * d / 2), DR); for (const hy of [0.32, h + 0.14]) D(box(w, 0.15, 0.13, 0, hy, sz * d / 2), DR); D(box(0.13, r - 0.5, 0.1, 0, h + 0.3, sz * d / 2), DR); }
    D(box(0.95, 1.8, 0.1, 0.55, 0.35, d / 2 + 0.03), [0.12, 0.075, 0.045]); for (const sx of [-1, 1]) D(box(0.08, 0.62, 0.7, sx * (w / 2 + 0.02), 1.25, 0.9), [0.05, 0.045, 0.04]); D(box(0.7, 1.7, 0.7, -0.7, h + 1.3, -d / 4), KA);
    const nx = x + Math.cos(ob) * 6.2, nz = z - Math.sin(ob) * 6.2; if (i % 2) daj(new THREE.SphereGeometry(1.25, 9, 6, 0, 6.2832, 0, 1.7).scale(1, 1.25, 1).translate(0, 0.2, 0), [0.46, 0.35, 0.13], nx, f.heightAt(nx, nz), nz); else for (let k = 0; k < 5; k++) daj(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 6).rotateZ(1.5708).translate(0, 0.16 + (k > 2 ? 0.28 : 0), (k % 3) * 0.33 + (k > 2 ? 0.16 : 0)), [0.22, 0.15, 0.09], nx, f.heightAt(nx, nz), nz, ob);
  });
  // ruina wieży na wzgórzu
  { const [x, z] = WIEZA, y = f.heightAt(x, z) - 0.4, n = 18; for (let r = 0; r < 14; r++) for (let i = 0; i < n; i++) { const a = ((i + (r % 2) * 0.5) / n) * 6.2832, top = 7 + 5.5 * Math.sin(a * 1 + 0.6) + 1.5 * Math.sin(a * 5); if (r > top || (r < 3 && i < 2) || (r > 5 && r < 8 && i % 6 === 3)) continue; const s = 0.86 + rng() * 0.12; daj(box(1.12 * s + 0.12, 0.53, 0.62, 0, r * 0.55, 0).rotateY(rng() * 0.05).translate(0, 0, 3).rotateY(a), KA.map((c) => c * (0.8 + rng() * 0.4)), x, y, z); } for (let i = 0; i < 26; i++) { const a = rng() * 6.283, d = (3.6 + rng() * 3.4) * K, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; daj(new THREE.BoxGeometry(0.4 + rng() * 0.6, 0.35 + rng() * 0.3, 0.4 + rng() * 0.4).rotateX(rng()).rotateY(rng() * 6), KA.map((c) => c * (0.75 + rng() * 0.4)), px, f.heightAt(px, pz) + 0.1, pz); } }
  // wiatrak kozłowy
  const [mx, mz] = MLYN, my = f.heightAt(mx, mz) - 0.1, mo = 2.3; { const D = (g, k) => daj(g, k, mx, my, mz, mo); for (const s of [-1, 1]) { D(box(0.3, 0.3, 4, 0, 0.1, 0).rotateY(s * 0.785), DR); D(box(0.2, 2.7, 0.2, 0, 0, 0).rotateX(s * 0.55).translate(0, 0, -s * 1.35), DR); D(box(0.2, 2.7, 0.2, 0, 0, 0).rotateZ(s * 0.55).translate(s * 1.35, 0, 0), DR); } D(box(0.55, 2.8, 0.55, 0, 0, 0), DR); D(box(3, 4, 3.6, 0, 2.4, 0), [0.27, 0.19, 0.115]); for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) { D(box(0.05, 4, 0.06, k * 0.34, 2.4, s * 1.82), DR); D(box(0.06, 4, 0.05, s * 1.52, 2.4, k * 0.4), DR); } D(dach(3.7, 1.9, 4.2, 6.35), [0.21, 0.155, 0.095]); D(box(0.8, 1.6, 0.1, 0, 2.5, -1.85), [0.08, 0.055, 0.04]); D(box(0.7, 0.12, 3.6, 0, 0, 0).rotateX(0.72).translate(0, 1.2, -3), DR); }
  // płoty wzdłuż pól i zagród (z przerwami)
  const plot = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3.4)), ob = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { if (rng() < 0.16) continue; const t = i / n, t2 = (i + 1) / n, ax = x0 + (x1 - x0) * t, az = z0 + (z1 - z0) * t, bx = x0 + (x1 - x0) * t2, bz = z0 + (z1 - z0) * t2, ya = f.heightAt(ax, az), yb = f.heightAt(bx, bz); if (ya < 0.4 || Math.abs(ax - roadX(az)) < 7) continue; daj(box(0.11, 1.15, 0.11, 0, -0.15, 0).rotateZ((rng() - 0.5) * 0.12), [0.23, 0.17, 0.11], ax, ya, az, ob); const nach = Math.atan2(yb - ya, L / n); for (const h of [0.45, 0.85]) daj(new THREE.BoxGeometry(L / n / K, 0.08, 0.055).translate(L / n / K / 2, 0, 0).rotateZ(nach).translate(0, h, 0.07), [0.27, 0.2, 0.13], ax, ya, az, ob); } };
  for (const [cx, cz, a, b, k, t] of POLA) { if (t === 2) continue; const c = Math.cos(k), s = Math.sin(k), W = (u, v) => [Math.max(-236, Math.min(236, cx + u * c + v * s)), Math.max(-316, Math.min(316, cz - u * s + v * c))], w = cx > 0 ? -1 : 1; plot(...W(w * (a + 3), -b), ...W(w * (a + 3), b)); }
  plot(94, 128, 96, 156); plot(96, 156, 122, 160); plot(-196, -94, -160, -100); plot(-160, -100, -158, -76);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), G = new THREE.Group(), kaw = new Map(); let troj = 0;
  // w dwóch połówkach mapy: tam, gdzie nikt nie patrzy, nic się nie rysuje
  for (const g of P) { const p = g.attributes.position, k = p.getX(0) < 0 ? 0 : 1; if (!kaw.has(k)) kaw.set(k, []); kaw.get(k).push(g); troj += p.count / 3; }
  for (const L of kaw.values()) { G.add(new THREE.Mesh(mergeGeometries(L), mat)); }
  const S = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, D = (q, k) => S.push(maluj(q, () => k, rng).rotateZ(a).scale(K, K, K)); D(box(0.16, 5, 0.12, 0, 0, 0), DR); D(box(0.85, 3.7, 0.03, 0.5, 1.15, 0), [0.5, 0.46, 0.38]); for (let k = 0; k < 8; k++) D(box(0.95, 0.05, 0.07, 0.5, 1.15 + k * 0.52, 0), DR); }
  const sm = new THREE.Mesh(mergeGeometries(S), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), os = new THREE.Group(); sm.userData.rusza = true; os.add(sm); os.position.set(mx + Math.sin(mo) * 2.05 * K, my + 5.4 * K, mz + Math.cos(mo) * 2.05 * K); os.rotation.y = mo; G.add(os);
  return { grupa: G, trojkaty: troj, update(dt) { sm.rotation.z -= dt * 0.55; } };
}
