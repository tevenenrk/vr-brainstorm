import * as THREE from 'three';
import { W, RES, TOWN, coastX, smoothstep } from './world.js';

// Wygląd świata z wysokości człowieka: ulice z krawężnikami i pasami, ziarno ziemi, trawa pod nogami, niebo i teren za krawędzią makiety.
const NMAPY = 2048;

// ulice, chodniki, pasy i przejścia malowane raz na jednej mapie całego świata (przezroczyste tam, gdzie nie ma drogi)
function mapaUlic(world, sx = 0, sz = 0, bok = W) {
  const cv = document.createElement('canvas'); cv.width = cv.height = NMAPY; const c = cv.getContext('2d'), k = NMAPY / bok; c.setTransform(k, 0, 0, k, NMAPY / 2 - sx * k, NMAPY / 2 - sz * k); c.lineCap = 'round'; c.lineJoin = 'round';
  const linie = (r) => { const L = []; let l = []; for (const s of r.samples) { if (s.chan) { if (l.length > 1) L.push(l); l = []; } else l.push(s); } if (l.length > 1) L.push(l); return L; };
  const rys = (r, w, kol, kreski = [], dx = 0) => { c.strokeStyle = kol; c.lineWidth = w; c.setLineDash(kreski); for (const l of linie(r)) { c.beginPath(); l.forEach((s, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = s.x - (b.z - a.z) / d * dx, z = s.z + (b.x - a.x) / d * dx; if (i) c.lineTo(x, z); else c.moveTo(x, z); }); c.stroke(); } };
  const miasto = world.roads.filter((r) => r.town), wies = world.roads.filter((r) => !r.town);
  for (const r of wies) { rys(r, 19, 'rgba(120,104,80,0.45)'); rys(r, 16, 'rgba(104,92,74,0.75)'); }
  for (const r of miasto) rys(r, 23, '#8f8d87'); for (const r of miasto) rys(r, 22, '#a9a69e');
  // płyty chodnika
  c.lineCap = 'butt'; for (const r of miasto) for (const s of [-8.8, 8.8]) rys(r, 4.2, 'rgba(70,68,64,0.22)', [0.35, 3.2], s); c.lineCap = 'round';
  for (const r of miasto) rys(r, 13.8, '#d0cdc4'); for (const r of [...wies, ...miasto]) rys(r, 13, '#3b3c40');
  c.lineCap = 'butt';
  for (const r of [...wies, ...miasto]) rys(r, 0.95, '#f2eedc', [6, 7]); for (const r of wies) for (const s of [-5.7, 5.7]) rys(r, 0.7, '#dedac8', [], s);
  // skrzyżowania: czysty asfalt i przejścia dla pieszych
  for (const x of TOWN.xs) for (const z of TOWN.zs) { c.setLineDash([]); c.fillStyle = '#3b3c40'; c.fillRect(x - 6.4, z - 6.4, 12.8, 12.8); c.fillStyle = '#e4e1d6'; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx * 60, nz = z + dz * 60; if (nx < TOWN.xs[0] || nx > TOWN.xs.at(-1) || nz < TOWN.zs[0] || nz > TOWN.zs.at(-1)) continue; for (let q = -5; q <= 5; q += 2) { if (dx) c.fillRect(x + dx * 8.6 - 1.7, z + q - 0.62, 3.8, 1.24); else c.fillRect(x + q - 0.62, z + dz * 8.6 - 1.7, 1.24, 3.8); } } }
  // park: alejki
  if (world.park) { const { x0, x1, z0, z1 } = world.park; c.strokeStyle = '#b8a888'; c.lineWidth = 5; c.beginPath(); c.moveTo(x0, z0); c.lineTo(x1, z1); c.moveTo(x1, z0); c.lineTo(x0, z1); c.stroke(); c.beginPath(); c.arc((x0 + x1) / 2, (z0 + z1) / 2, 14, 0, 7); c.fillStyle = '#b8a888'; c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}
function ziarno() {
  const n = 256, d = new Uint8Array(n * n * 4), S = [4, 8, 16, 32, 64, 128].map((q) => ({ q, v: Float32Array.from({ length: q * q }, () => Math.random()) }));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 0, s = 0, w = 1; for (const { q, v } of S) { const x = i / n * q, y = j / n * q, x0 = x | 0, y0 = y | 0, u = x - x0, t = y - y0, g = (a1, b1) => v[(b1 % q) * q + (a1 % q)]; a += w * ((g(x0, y0) * (1 - u) + g(x0 + 1, y0) * u) * (1 - t) + (g(x0, y0 + 1) * (1 - u) + g(x0 + 1, y0 + 1) * u) * t); s += w; w *= 0.8; } const k = (j * n + i) * 4; d[k] = d[k + 1] = d[k + 2] = Math.max(0, Math.min(255, 128 + (a / s - 0.5) * 520)); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------- drzewa z bliska: pień z gałęziami i korona z kępek liści albo igieł ----------
function liscieTex() {
  const n = 512, cv = document.createElement('canvas'); cv.width = n * 2; cv.height = n; const c = cv.getContext('2d'); c.clearRect(0, 0, n * 2, n); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // lewa połowa: kępka liści
  for (let i = 0; i < 620; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 205, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, l = 150 + r() * 105 - d * 0.12; c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = `rgb(${l * (0.86 + r() * 0.2)},${l},${l * (0.72 + r() * 0.2)})`; c.beginPath(); c.moveTo(-19, 0); c.quadraticCurveTo(0, -12, 21, 0); c.quadraticCurveTo(0, 12, -19, 0); c.fill(); c.restore(); }
  // prawa połowa: gałąź z igłami, nasada na dole
  c.lineCap = 'round'; const gal = (x, y, a, d, g) => { const ex = x + Math.sin(a) * d, ey = y - Math.cos(a) * d; c.strokeStyle = 'rgb(120,100,84)'; c.lineWidth = g; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); for (let t = 0.04; t < 1; t += 5 / d) for (const q of [-1, 1]) { const l = 145 + r() * 105, k = a + q * (0.75 + r() * 0.35), m = 26 * (1.1 - t * 0.5), px = x + (ex - x) * t, py = y + (ey - y) * t; c.strokeStyle = `rgb(${l * 0.84},${l},${l * 0.86})`; c.lineWidth = 3.4; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.sin(k) * m, py - Math.cos(k) * m); c.stroke(); } };
  for (let k = 0; k < 7; k++) for (const q of [-1, 1]) gal(n + 256, 490 - k * 58, q * (0.95 - k * 0.05), 215 - k * 24, 5); gal(n + 256, 505, 0, 480, 9);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function drzewoGeo(rodzaj) {
  const P = [], N = [], U = [], C = [], I = []; let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), v = () => new THREE.Vector3(), PIEN = rodzaj === 'conifer' ? [1.35, 0.5, 0.7] : [0.95, 0.46, 0.8];
  const rura = (a, b, ra, rb, n = 6) => { const d = v().subVectors(b, a).normalize(), x = v().set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), y = v().crossVectors(d, x), o = P.length / 3; for (let i = 0; i <= n; i++) { const k = (i / n) * 6.283, q = v().addScaledVector(x, Math.cos(k)).addScaledVector(y, Math.sin(k)); for (const [p, R] of [[a, ra], [b, rb]]) { P.push(p.x + q.x * R, p.y + q.y * R, p.z + q.z * R); N.push(q.x, q.y, q.z); U.push(-1, -1); const j = 0.75 + r() * 0.4; C.push(PIEN[0] * j, PIEN[1] * j, PIEN[2] * j); } } for (let i = 0; i < n; i++) { const e = o + i * 2; I.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); } };
  // płat: środek (albo nasada) p, osie a — w bok, b — w górę tekstury; nor — kierunek światła
  const plat = (p, a, b, nor, u0, od, j) => { const o = P.length / 3; for (const [x, y] of [[-1, od], [1, od], [1, 1], [-1, 1]]) { P.push(p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y); N.push(nor.x, nor.y, nor.z); U.push(u0 + (x + 1) * 0.25, (y - od) / (1 - od)); C.push(j, j, j); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  if (rodzaj === 'decid') {
    rura(v().set(0, 0, 0), v().set(0.2, 6.5, 0.1), 1.05, 0.72, 8); const K = [[0, 12.6, 0, 4.6], [3.4, 10.4, 1, 3.5], [-3, 10.8, 1.8, 3.6], [0.6, 10.2, -3.5, 3.5], [-1.6, 15.2, -1, 3.1], [2, 14.4, 1.8, 3]];
    for (const [x, y, z, R] of K) { rura(v().set(0.2, 5.8, 0.1), v().set(x * 0.8, y - 0.6, z * 0.8), 0.42, 0.14, 5); for (let i = 0; i < 26; i++) { const a = i * 2.39996, t = 1 - ((i + 0.5) / 26) * 1.82, q = Math.sqrt(1 - t * t), n = v().set(Math.cos(a) * q, t, Math.sin(a) * q), p = v().set(x, y, z).addScaledVector(n, R * (0.68 + r() * 0.2)), k = v().set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), A = v().crossVectors(n.clone().addScaledVector(k, 0.55).normalize(), k).normalize().multiplyScalar(2.05), B = v().crossVectors(n, A).normalize().addScaledVector(k, 0.25).normalize().multiplyScalar(2.05), nn = v().set(p.x * 0.09, (p.y - 10.6) * 0.12, p.z * 0.09).addScaledVector(n, 0.7).normalize(); nn.y += 0.25; nn.normalize(); plat(p, A, B, nn, 0, -1, 0.78 + 0.5 * Math.max(0, Math.min(1, (p.y - 7) / 10))); } }
  } else if (rodzaj === 'conifer') {
    rura(v().set(0, 0, 0), v().set(0, 19.5, 0), 0.95, 0.1, 7); const T = 11; for (let t = 0; t < T; t++) { const y = 3.2 + t * 1.5, L = 6.3 * (1 - t / (T + 0.6)), n = Math.max(4, 8 - (t >> 1)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + t * 0.9 + r() * 0.3, d = v().set(Math.cos(a), -0.3 - r() * 0.15 + t * 0.025, Math.sin(a)), bok = v().set(-Math.sin(a), (r() - 0.5) * 0.5, Math.cos(a)).multiplyScalar(Math.min(2.5, 0.7 + L * 0.42)), nn = v().set(Math.cos(a) * 0.65, 0.8, Math.sin(a) * 0.65).normalize(); plat(v().set(0, y, 0), bok, d.multiplyScalar(L * (0.9 + r() * 0.2)), nn, 0.5, 0, 0.72 + 0.5 * (t / T)); } } plat(v().set(0, 17.6, 0), v().set(0.9, 0, 0), v().set(0, 3.2, 0), v().set(0, 1, 0), 0.5, 0, 1.15); plat(v().set(0, 17.6, 0), v().set(0, 0, 0.9), v().set(0, 3.2, 0), v().set(0, 1, 0), 0.5, 0, 1.15);
  } else {
    let a = v().set(0, 0, 0); for (let i = 1; i <= 6; i++) { const b = v().set(Math.sin(i * 0.3) * 0.7, i * 2.35, 0); rura(a, b, 0.8 - i * 0.05, 0.72 - i * 0.05, 7); a = b; } for (let i = 0; i < 11; i++) { const k = i * 2.39996, w = 0.5 + (i % 3) * 0.22; let p = a.clone(), nach = w; for (let q = 0; q < 4; q++) { const d = v().set(Math.cos(k) * Math.cos(nach), Math.sin(nach), Math.sin(k) * Math.cos(nach)).multiplyScalar(2.3), sz = [0.75, 1.5, 1.3, 0.8][q], e = [1.5, 1.3, 0.8, 0.1][q], o = P.length / 3, nn = v().set(d.x * -Math.sin(nach) * 0.2, 1, d.z * -Math.sin(nach) * 0.2).normalize(); for (const [pt, sr] of [[p, sz], [p.clone().add(d), e]]) for (const t of [-1, 0, 1]) { P.push(pt.x - Math.sin(k) * sr * t, pt.y - Math.abs(t) * 0.35 * sr, pt.z + Math.cos(k) * sr * t); N.push(nn.x - Math.sin(k) * t * 0.4, nn.y, nn.z + Math.cos(k) * t * 0.4); U.push(-1, -1); const j = t ? 0.85 : 1.3; C.push(j, j, j); } I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); p = p.clone().add(d); nach -= 0.42; } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const JAKIE = { conifer: 34, decid: 30, palm: 12 };
class DrzewaBlisko {
  constructor(world) {
    this.world = world; this.t = 0; this.wyb = new Set(); this.siatki = {}; const map = liscieTex(), uni = { czas: { value: 0 } }; this.uni = uni;
    // uv < 0 oznacza lite części (pień, liście palmy) bez tekstury
    const popraw = (m) => { m.onBeforeCompile = (sh) => { sh.uniforms.czas = uni.czas; sh.vertexShader = 'uniform float czas;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fz = instanceMatrix[3].x * 0.21 + czas * 1.3; float gn = position.y * position.y * 0.0011; transformed.x += (sin(fz) + sin(fz * 2.3 + position.z) * 0.4) * gn; transformed.z += cos(fz * 0.8 + position.x * 0.3) * gn * 0.7;'); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'if (vMapUv.x > -0.5) diffuseColor *= texture2D(map, vMapUv);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; return m; };
    const mat = popraw(new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide })), cien = popraw(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide }));
    for (const k in JAKIE) { const m = new THREE.InstancedMesh(drzewoGeo(k), mat, JAKIE[k]); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(JAKIE[k] * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = cien; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = 'drzewo:' + k; world.group.add(m); this.siatki[k] = m; }
    this.wstaw = (t, m, col) => { const s = this.siatki[t.kind]; s.setMatrixAt(t.nrB, m); s.setColorAt(t.nrB, col); s.instanceMatrix.needsUpdate = s.instanceColor.needsUpdate = true; };
  }
  update(x, z, dt) {
    this.uni.czas.value += dt; this.t -= dt; if (this.t > 0) return; this.t = 0.35; const R = 190, kand = (this.kand ??= { conifer: [], decid: [], palm: [] }); for (const k in kand) kand[k].length = 0;
    for (const t of this.world.trees) { if (!kand[t.kind]) continue; const dx = t.x - x, dz = t.z - z; if (dx > R || dx < -R || dz > R || dz < -R) continue; t.odB = dx * dx + dz * dz - (t.zbliska ? 500 : 0); if (t.odB < R * R) kand[t.kind].push(t); }
    const nowe = (this.nowe ??= new Set()); nowe.clear(); for (const k in kand) { kand[k].sort((a, b) => a.odB - b.odB); for (let i = 0; i < Math.min(JAKIE[k], kand[k].length); i++) nowe.add(kand[k][i]); }
    for (const t of this.wyb) if (!nowe.has(t)) { this.wyb.delete(t); t.zbliska = null; this.siatki[t.kind].setMatrixAt(t.nrB, ZERO); this.siatki[t.kind].instanceMatrix.needsUpdate = true; this.world.placeTree(t); }
    for (const t of nowe) if (!this.wyb.has(t)) { const s = this.siatki[t.kind], zaj = s.userData.zaj ??= new Set(); zaj.clear(); for (const q of this.wyb) if (q.kind === t.kind) zaj.add(q.nrB); let n = 0; while (zaj.has(n)) n++; t.nrB = n; s.count = Math.max(s.count, n + 1); this.wyb.add(t); t.zbliska = this.wstaw; this.world.placeTree(t); }
  }
  schowaj() { for (const t of this.wyb) { t.zbliska = null; this.world.placeTree(t); } this.wyb.clear(); for (const k in this.siatki) this.siatki[k].count = 0; this.t = 0; }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class Okolica {
  constructor(world, scene) {
    this.world = world; this.u = { uUlice: { value: mapaUlic(world) }, uZiarno: { value: ziarno() }, uBlisko: { value: 0 }, uMiasto: { value: null }, uGdzie: { value: new THREE.Vector4(0, 0, 1, 0) } }; this.u.uMiasto.value = this.u.uUlice.value; const g = world.mesh.geometry, mat = world.mesh.material, U = this.u;
    // ile zostało z pierwotnego koloru (przypalenie, śnieg, popiół) — tak samo zmienia się wtedy ulica
    g.setAttribute('kolor0', new THREE.BufferAttribute(world.baseCol, 3));
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); sh.vertexShader = 'attribute vec3 kolor0; varying vec3 vK0; varying vec2 vMp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK0 = kolor0; vMp = position.xz;');
      sh.fragmentShader = 'uniform sampler2D uUlice, uZiarno, uMiasto; uniform vec4 uGdzie; uniform float uBlisko; varying vec3 vK0; varying vec2 vMp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
        vec4 ul = texture2D(uUlice, vMp / ${W.toFixed(1)} + 0.5); vec2 um = (vMp - uGdzie.xy) / uGdzie.z + 0.5; vec4 mi = texture2D(uMiasto, um); vec2 kr = abs(um - 0.5); ul = mix(ul, mi, uGdzie.w * step(max(kr.x, kr.y), 0.497)); vec3 st = clamp(vColor / max(vK0, vec3(0.03)), 0.0, 3.0); vec3 ziem = vColor; { vec4 g0 = texture2D(uZiarno, vMp / 1450.0), g1 = texture2D(uZiarno, vMp / 260.0 + 0.31), g2 = texture2D(uZiarno, vMp.yx / 61.0 + 0.13); float lz = dot(ziem, vec3(0.3, 0.59, 0.11)), zi = smoothstep(0.02, 0.14, ziem.g - max(ziem.r * 0.93, ziem.b)); ziem = max(mix(vec3(lz), ziem, 1.14), 0.0) * mix(0.93, 0.82, zi); ziem *= 1.0 + (g1.r - 0.5) * 0.7 + (g2.r - 0.5) * 0.55; ziem = mix(ziem, ziem * vec3(1.26, 1.05, 0.7), zi * smoothstep(0.48, 0.62, g0.r * 0.6 + g1.r * 0.4)); ziem = mix(ziem, ziem * vec3(0.64, 0.82, 0.58), zi * smoothstep(0.51, 0.62, g0.r * 0.3 + g2.r * 0.7) * 0.75); }
        if (uBlisko > 0.5) {
          float a = texture2D(uZiarno, vMp / 11.0).r, b = texture2D(uZiarno, vMp / 67.0 + 0.37).r, c = texture2D(uZiarno, vMp / 3.1 + 0.11).r; float ziel = smoothstep(0.02, 0.16, vColor.g - max(vColor.r * 0.92, vColor.b));
          ziem *= mix(0.9 + (a - 0.5) * 0.34 + (b - 0.5) * 0.4, 0.82 + (a - 0.5) * 0.6 + (b - 0.5) * 0.62 + (c - 0.5) * 0.5, ziel); ziem = mix(ziem, ziem * vec3(1.18, 1.0, 0.7), ziel * smoothstep(0.45, 0.8, b) * 0.6);
          ul.rgb *= 0.88 + (a - 0.5) * 0.2 + (c - 0.5) * 0.22 + (b - 0.5) * 0.24;
        }
        diffuseColor.rgb *= mix(ziem, ul.rgb * st, ul.a);`);
    };
    mat.needsUpdate = true;
    // niebo: ciemnieje razem z katastrofą
    const S = 'float hs(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }';
    this.un = { ciemno: { value: 0 }, czas: { value: 0 }, blysk: { value: 0 } };
    this.niebo = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.un, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 v; uniform float ciemno, czas, blysk; ${S} void main(){ vec3 d = normalize(v); float y = max(0.0, d.y); vec3 k = mix(vec3(0.52, 0.66, 0.77), vec3(0.11, 0.27, 0.55), pow(y, 0.55)); vec2 q = d.xz / (y + 0.16) * 1.1 + czas * 0.004; float n = ns(q) * 0.5 + ns(q * 2.1 + 3.0) * 0.27 + ns(q * 4.6) * 0.15 + ns(q * 10.0) * 0.08, pr = mix(0.5, 0.12, ciemno), c = smoothstep(pr, pr + 0.26, n) * smoothstep(-0.02, 0.14, d.y);
        k = mix(k, mix(vec3(0.6, 0.64, 0.7), vec3(0.98, 0.97, 0.94), smoothstep(0.5, 0.85, n)), c * 0.85); float s = max(0.0, dot(d, normalize(vec3(0.45, 1.0, 0.35)))); k += vec3(1.0, 0.9, 0.7) * (pow(s, 900.0) * 2.0 + pow(s, 24.0) * 0.16) * (1.0 - ciemno);
        vec3 b = mix(vec3(0.17, 0.145, 0.125), vec3(0.055, 0.05, 0.05), pow(y, 0.4)) * (0.75 + n * 0.6); k = mix(k, b, ciemno * 0.94) + blysk * 0.8; gl_FragColor = vec4(k, 1.0);
        #include <colorspace_fragment>
      }` })); this.niebo.frustumCulled = false; this.niebo.renderOrder = -10; this.niebo.visible = false; scene.add(this.niebo);
    this.grupa = null; this.trawa = null; this.kraj = [];
  }
  // wzgórza i morze za krawędzią makiety — powstają przy pierwszym wejściu w postać
  zbuduj() {
    if (this.grupa) return; { const x0 = TOWN.xs[0], x1 = TOWN.xs.at(-1), z0 = TOWN.zs[0], z1 = TOWN.zs.at(-1), b = Math.max(x1 - x0, z1 - z0) + 60, sx = (x0 + x1) / 2, sz = (z0 + z1) / 2; this.u.uMiasto.value = mapaUlic(this.world, sx, sz, b); this.u.uGdzie.value.set(sx, sz, b, 1); }      // miasto: ta sama mapa, tylko dużo ostrzejsza
    const w = this.world, G = this.grupa = new THREE.Group(), P = [], C = [], I = [], R = [0, 25, 70, 150, 280, 460, 720, 1100, 1700, 2600], n = R.length, brz = [], H = W / 2, kr = 40; let nr = 0;
    for (let i = -H; i < H; i += kr) brz.push([i, -H]); for (let i = -H; i < H; i += kr) brz.push([H, i]); for (let i = H; i > -H; i -= kr) brz.push([i, H]); for (let i = H; i > -H; i -= kr) brz.push([-H, i]);
    for (const [bx, bz] of brz) {
      const l = Math.hypot(bx, bz), ex = bx / l, ez = bz / l, h0 = w.heightAt(bx, bz), k0 = (Math.round((bz + H) / W * RES) * (RES + 1) + Math.round((bx + H) / W * RES)) * 3, B = w.baseCol; nr++;
      for (const r of R) {
        const x = bx + ex * r, z = bz + ez * r, morze = x > coastX(THREE.MathUtils.clamp(z, -H, H)) - 60, f = w.n1(x / 420, z / 420) * 60 + w.n2(x / 170, z / 170) * 22, wz = morze ? -30 : 28 + Math.max(-20, f) + smoothstep(500, 2600, r) * (z < 200 ? 260 : 120) * (0.7 + 0.5 * w.n3(x / 600, z / 600)), q = smoothstep(0, 280, r);
        P.push(x, h0 * (1 - q) + wz * q, z); const las = w.n4(x / 90, z / 90) > -0.05, m = smoothstep(0, 160, r), c2 = morze ? [0.42, 0.4, 0.3] : las ? [0.17, 0.29, 0.13] : [0.36, 0.5, 0.2]; for (let a = 0; a < 3; a++) C.push(B[k0 + a] * (1 - m) + c2[a] * m);
      }
    }
    for (let i = 0; i < nr; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = ((i + 1) % nr) * n + k; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; G.add(m);
    // morze aż po horyzont (z wycięciem na makietę, gdzie woda jest liczona naprawdę)
    const s = new THREE.Shape([[H, -3600], [3600, -3600], [3600, 3600], [H, 3600]].map((p) => new THREE.Vector2(...p))); this.morze = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x2f7894, shininess: 70, specular: 0x9fc8e8, side: THREE.DoubleSide })); G.add(this.morze);
    this.zasianie(); this.drzewa = new DrzewaBlisko(w); w.group.add(G);
  }
  zasianie() {
    const N = 1500, T = [], K = []; for (let k = 0; k < 7; k++) { const a = k * 2.4, r = 0.25 + (k % 3) * 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.75 + (k * 0.37 % 1) * 0.6, dx = Math.cos(a * 1.7) * 0.09, dz = Math.sin(a * 1.7) * 0.09; T.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.cos(a) * 0.35, h, z + Math.sin(a) * 0.35); const q = T.slice(-9); T.push(q[3], q[4], q[5], q[0], q[1], q[2], q[6], q[7], q[8]); for (let e = 0; e < 2; e++) K.push(0.62, 0.62, 0.55, 0.62, 0.62, 0.55, 1.25, 1.2, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    const t = this.trawa = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }), N); t.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); t.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.frustumCulled = false; t.receiveShadow = true; t.count = 0; this.world.group.add(t); this.sieje = null; this.pT = null;
  }
  // trawa dookoła nóg, po kilka rzędów na klatkę
  sianie(x, z) {
    const w = this.world, t = this.trawa, Z = 46, k = 2.35; if (!this.sieje) { if (this.pT && Math.hypot(x - this.pT.x, z - this.pT.z) < 6 && !(this.brudna > 1)) return; this.brudna = 0; this.pT = { x, z }; this.sieje = { j: Math.floor((z - Z) / k), n: 0 }; }
    const S = this.sieje, o = this.pT, A = t.instanceMatrix.array, C = t.instanceColor.array, B = w.mesh.geometry.attributes.color.array, j1 = Math.ceil((o.z + Z) / k); for (let q = 0; q < 4 && S.j <= j1; q++, S.j++) for (let i = Math.floor((o.x - Z) / k); i * k < o.x + Z; i++) {
      const s0 = Math.sin(i * 127.1 + S.j * 311.7) * 43758.5453, r1 = s0 - Math.floor(s0), s1 = Math.sin(i * 269.5 + S.j * 183.3) * 43758.5453, r2 = s1 - Math.floor(s1), px = (i + r1) * k, pz = (S.j + r2) * k, d = Math.hypot(px - o.x, pz - o.z); if (d > Z || S.n >= 1500 || !w.inside(px, pz)) continue;
      const kk = Math.round((pz + W / 2) / W * RES) * (RES + 1) + Math.round((px + W / 2) / W * RES), r = B[kk * 3], g = B[kk * 3 + 1], b = B[kk * 3 + 2]; if (g < r * 0.98 + 0.03 || g < b + 0.05 || w.roadDist[kk] < 12 || w.townMask(px, pz) > 0.55) continue; const y = w.heightAt(px, pz); if (y < 0.8) continue;
      const s = (0.7 + r1 * 0.9) * Math.min(1, (Z - d) / 14), a = r2 * 40, c = Math.cos(a) * s, q2 = Math.sin(a) * s, e = S.n++; A.set([c, 0, -q2, 0, 0, s, 0, 0, q2, 0, c, 0, px, y - 0.05, pz, 1], e * 16); const f = 0.85 + r2 * 0.5; C[e * 3] = r * f * 1.05; C[e * 3 + 1] = g * f; C[e * 3 + 2] = b * f * 0.9;
    }
    if (S.j > j1) { this.sieje = null; t.count = S.n; if (S.n) for (const a of [t.instanceMatrix, t.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, S.n * a.itemSize); a.needsUpdate = true; } }
  }
  pokaz(v) { if (v) this.zbuduj(); this.u.uBlisko.value = v ? 1 : 0; this.niebo.visible = v; if (this.grupa) this.grupa.visible = v; if (this.trawa) { this.trawa.visible = v; this.pT = null; } if (!v) this.drzewa?.schowaj(); for (const m of this.world.krawedz) m.visible = !v; }
  update(oko, x, z, ciemno, dt, poziomMorza, blysk) { this.niebo.position.copy(oko); this.un.ciemno.value = ciemno; this.un.czas.value += dt; this.un.blysk.value = blysk; this.brudna = (this.brudna || 0) + dt * 0.25; this.morze.position.y = poziomMorza - 0.3; this.sianie(x, z); this.drzewa.update(x, z, dt); }
}
