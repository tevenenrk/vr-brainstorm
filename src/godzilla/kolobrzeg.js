import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import D from './kolobrzeg-dane.js';
import { Siec } from './siec.js';
import { Drzewa } from './drzewa.js';
import { CW, CH, WATER_Z } from './city.js';
import { grunt, woda, plynie, plamy } from '../szczegol.js';
import S from './kolobrzeg-szczegoly.js';
import { nawierzchnia, znakiITory } from './nawierzchnia.js';
import { Cienie } from './cienie.js';
import { wyposazenie } from './kol-rekwizyty.js';

// Kołobrzeg: od portu, latarni i mola przez dworzec, Wyspę Solną i starówkę z katedrą po ulicę Budowlaną. Obrysy budynków, ulice, ścieżki, drzewa, lampy, brzeg i falochrony
// pochodzą z OpenStreetMap; wysokości z liczby pięter, a tam, gdzie mapa jej nie zna, z rodzaju budynku. Wygląd fasad jest przybliżony.
const SLONCE = [-430, 440, 170];
const TX0 = -475, TX1 = 475, TZ0 = -292, TZ1 = 322;      // zasięg obrazu terenu w metrach
const POZIOM = -1.2, PLAZA0 = 246, PX1 = 390;
const lerp = (a, b, t) => a + (b - a) * t;
const brzeg = (x) => { const t = Math.max(0, Math.min(D.brzeg.length - 1.001, (x + 480) / 10)), i = Math.floor(t); return lerp(D.brzeg[i], D.brzeg[i + 1], t - i); };
// wysokość plaży: płasko przy promenadzie, łagodnie do wody i dalej w głąb
const plaza = (x, z) => { const b = brzeg(x); return z < PLAZA0 ? 0 : z < b ? lerp(0, POZIOM, ((z - PLAZA0) / (b - PLAZA0)) ** 1.3) : POZIOM - 12.8 * Math.min(1, (z - b) / 36); };
// drugi obraz terenu: miasto na południe i wschód od pierwszego
const UX0 = -1340, UX1 = 420, UZ0 = -1440, UZ1 = 250;
const kawalki = (p, fn) => { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) fn(p[j], p[j + 1], p[i], p[i + 1]); };
const ksztalt = (p) => { const s = new THREE.Shape(); for (let i = 0; i < p.length; i += 2) i ? s.lineTo(p[i], -p[i + 1]) : s.moveTo(p[i], -p[i + 1]); return s; };
const plasko = (p, y = 0) => new THREE.ShapeGeometry(ksztalt(p)).rotateX(-Math.PI / 2).translate(0, y, 0);
const kolor = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const klocek = (w, h, d, x, y, z, hex, ry = 0) => kolor(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z).toNonIndexed(), hex);
const walec = (r0, r1, h, x, y, z, hex, n = 8, os = 0) => { const g = new THREE.CylinderGeometry(r1, r0, h, n); if (os) g.rotateZ(Math.PI / 2); return kolor(g.translate(x, y, z).toNonIndexed(), hex); };

const TYNKI = [[1, 0.93, 0.78], [0.98, 0.84, 0.7], [0.86, 0.93, 0.97], [1, 0.97, 0.9], [0.95, 0.9, 0.72], [0.86, 0.92, 0.82], [0.98, 0.8, 0.72]];
const JASNE = [[1, 0.98, 0.94], [0.99, 0.99, 0.99], [1, 0.95, 0.86], [0.95, 0.97, 1]];
// wygląd fasad: numery kafli z atlasu (opis w fasady.js); budynek dostaje jeden z zestawów swojego rodzaju
const FASADY = {
  tarasy: [{ p: [5], d: [8, 21, 22, 31], s: 19 }, { p: [16], d: [22, 23, 31, 23], s: 19 }, { p: [17], d: [20, 22, 21, 23] }, { p: [18], d: [31, 22, 23, 20], s: 19 }, { p: [16, 5], d: [23, 22, 8, 23], s: 19 }],
  kurort: [{ p: [4], d: [15, 30, 15, 31] }, { p: [4], d: [30, 15, 15], s: 19 }],
  kamien: [{ p: [6], d: [9, 23, 8] }, { p: [24], d: [9, 31, 23, 20] }, { p: [25], d: [20, 9, 21, 31] }],
  beton: [{ p: [6], d: [23, 29, 23] }, { p: [28], d: [29, 23, 23], s: 19 }, { p: [24], d: [23, 9, 23] }],
  blok: [{ p: [28], d: [29, 23, 23] }, { p: [3], d: [29, 23, 23] }, { p: [28], d: [23, 29, 23], s: 19 }],
  gotyk: [{ p: [0], d: [0] }], galeria: [{ p: [2], d: [31, 2, 21, 2] }], most: [{ p: [13], d: [13] }], sklep: [{ p: [22, 5], d: [20, 21, 31, 8] }, { p: [5], d: [21, 8, 20, 31] }, { p: [22, 5], d: [31, 20, 21, 21] }],
};

// katedra: który kafel ściany gdzie (x, y, z — pole budynku, f — ściana); dach wieży i korpusu wprost z danych mapy
const SPAD = { 'kat-nawa': 1.11, 'kat-chor': 1.55 }, OKNO = (y) => (y === 0 ? 32 : y === 1 ? 33 : y < 4 ? 34 : 35);
const KATEDRA = {
  'kat-wieza': (x, y, z, f) => (f === 4 ? 26 : f === 0 && (z === 3 || z === 4) && y < 7 ? 32 : y === 2 || y === 7 ? 36 : y === 5 || y === 10 ? 38 : y === 6 || y === 11 ? 39 : y < 2 ? 32 : 37),
  'kat-nawa': (x, y, z, f) => (f === 4 ? 26 : (f > 1 ? x % 2 === 0 : z === 1 || z === 9) ? OKNO(y) : 32),
  'kat-chor': (x, y, z, f) => (f === 4 ? 26 : OKNO(y)), 'kat-apsa': (x, y, z, f) => (f === 4 ? 26 : f < 2 ? (z === 1 || z === 2 ? OKNO(y) : 32) : x === 1 ? OKNO(y) : 32),
};

export function kolobrzeg() {
  // raster wody: port, kanał i Parsęta
  const RX = -1420, RZ = -1560, RK = 5, NX = 464, NZ = 416, mokro = new Uint8Array(NX * NZ).fill(1), prz = [];
  for (const p of [...D.lad, ...D.lad2]) for (let j = 0; j < NZ; j++) {
    const z = RZ + (j + 0.5) * RK; prz.length = 0; for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) if ((p[i + 1] > z) !== (p[k + 1] > z)) prz.push((p[k] - p[i]) * (z - p[i + 1]) / (p[k + 1] - p[i + 1]) + p[i]);
    prz.sort((a, b) => a - b); for (let q = 0; q + 1 < prz.length; q += 2) for (let i = Math.max(0, Math.ceil((prz[q] - RX) / RK - 0.5)); i < NX && RX + (i + 0.5) * RK < prz[q + 1]; i++) mokro[j * NX + i] = 0;
  }
  const wysokosc = (x, z) => {
    if (z > PLAZA0 && x < PX1) return plaza(x, z); if (z > 230 && x < 340) return 0;      // pas przy promenadzie
    const i = Math.floor((x - RX) / RK), j = Math.floor((z - RZ) / RK); if (i < 0 || j < 0 || j >= NZ) return z > PLAZA0 ? -14 : 0; if (i >= NX) return z > 240 ? -14 : 0;
    return mokro[j * NX + i] ? (z > 300 ? -13 : z < -430 && x < 330 ? -3.4 : -8) : 0;      // Parsęta jest płytka
  };
  const siec = { pieszo: new Siec(D.pieszo), auta: new Siec(D.auta) };
  // ścieżka tuż przy nabrzeżu: pole rastra należy do lądu (poza mostami i molem), żeby nikt nie szedł po wodzie
  { const kladki = D.bud.filter((b) => b[0] === 'most' || b[0] === 'molo').map(([, k, x0, z0, nx, nz]) => [Math.cos(k * Math.PI / 180), Math.sin(k * Math.PI / 180), x0 - 1, z0 - 1, x0 + nx * CW + 1, z0 + nz * CW + 1]), o = {}, P = siec.pieszo;
    for (let e = 0; e < P.k.length; e++) for (let q = 0; q <= P.k[e].L; q++) { P.punkt(e, q, 0, o); const n = Math.floor((o.z - RZ) / RK) * NX + Math.floor((o.x - RX) / RK); if (o.z > 230 || !mokro[n] || kladki.some(([c, d, x0, z0, x1, z1]) => { const x = o.x * c + o.z * d, z = o.z * c - o.x * d; return x > x0 && x < x1 && z > z0 && z < z1; })) continue; mokro[n] = 0; } }
  return {
    id: 'kolobrzeg', granice: { x0: -1310, x1: 445, z0: -1420, z1: 262 }, obszar: D.obszar, siec, wysokosc, slonce: SLONCE,
    start: { potwor: [40, WATER_Z + 70], arena: [62, 92, 62, -58], kamera: [205, 62, 120], hero: [70, 170], czlowiek: [150, 238], czlowiekWalka: [118, 215], zMorza: [60, WATER_Z + 150] },
    generate(R) {
      const buildings = D.bud.map(([type, kat, x0, z0, nx, nz, dach, odc, h, styl]) => {
        const H = h.length > 1 ? Array.from(h, (c) => '0123456789ABCDEFGH'.indexOf(c)) : null, ny = H ? Math.max(...H) : '0123456789ABCDEFGH'.indexOf(h);
        const b = { type, kat: kat * Math.PI / 180, x0, z0, nx, ny, nz, h: H, dach, odc, okr: type === 'latarnia' };
        if (type === 'molo') b.y0 = -2.3; if (type === 'most') b.y0 = -CH; b.styl = styl; if (type === 'gotyk') { b.szczyt = [0.95, 0.4, 0.27]; b.odc = 0; b.spad = SPAD[styl] || 1.1; if (styl === 'kat-nawa' || styl === 'kat-chor') b.osX = true; }
        if (type === 'kamien') { b.tint = TYNKI[(R() * TYNKI.length) | 0]; b.spad = 0.75 + R() * 0.25; } else if (type === 'beton' || type === 'blok') b.tint = TYNKI[odc % TYNKI.length]; else if (type === 'tarasy' || type === 'kurort') b.tint = JASNE[odc % JASNE.length];
        const F = FASADY[type]; if (F) { const w = type === 'kamien' ? (z0 > 110 && x0 > 200 ? 2 - (odc % 3 === 1) : odc % 2) : (odc + (type === 'tarasy' ? Math.abs(Math.round(x0 + z0)) : 0)) % F.length; b.fas = { t: type === 'blok' || type === 'beton' || (type === 'sklep' && odc % 2) ? 26 : 12, tar: type === 'tarasy' || type === 'kurort' ? 27 : undefined, dl: type === 'sklep' ? 1 : 2, ...F[w] }; if (styl === 'starowka') { Object.assign(b.fas, [{ p: [1], d: [9, 21, 31] }, { p: [24], d: [20, 9, 31] }, { p: [1], d: [22, 31, 9] }, { p: [6], d: [9, 8, 21] }, { p: [25], d: [31, 21, 9] }][(odc + Math.abs(Math.round(x0 / 5))) % 5]); b.spad = 0.95; } if (styl === 'ratusz') b.fas.t = 26; if (KATEDRA[styl]) b.fas = { ...b.fas, t: 26, fn: KATEDRA[styl] }; if (styl === 'cerkiew') { Object.assign(b.fas, { p: [24], d: [24] }); b.tint = [1, 0.96, 0.86]; } if (styl === 'reduta') Object.assign(b.fas, { p: [7], d: [7] }); if (styl === 'dworzec') { Object.assign(b.fas, { p: [24], d: [23, 22, 23], s: undefined, t: 26 }); b.tint = [1, 0.95, 0.86]; } if (type === 'most') b.fas.t = odc ? 13 : 26; if (b.fas.p[0] === 25 || b.fas.p[0] === 17 || type === 'gotyk') b.tint = undefined; }
        return b;
      });
      // auta na parkingach i przy krawężnikach
      const cars = D.park.map(([x, z, k]) => ({ x, z, yaw: -k * Math.PI / 180 - Math.PI / 2 })), o = {};
      siec.auta.k.forEach((e, i) => { if (e.szer < 6 || e.L < 24) return; for (let s = 11; s < e.L - 11; s += 6.5 + R() * 5) if (R() < 0.34) { const b = R() < 0.5 ? 1 : -1; siec.auta.punkt(i, s, b * (e.szer / 2 + 1.2), o); if (o.x < 438) cars.push({ x: o.x, z: o.z, yaw: Math.atan2(-o.tz, o.tx) - Math.PI / 2 }); } });
      for (let i = cars.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [cars[i], cars[j]] = [cars[j], cars[i]]; } cars.length = Math.min(cars.length, 640);
      return { buildings, cars, blocks: [] };
    },
    teren(city) {
      const G = city.group, dodaj = (g, m) => { const s = new THREE.Mesh(g, m); G.add(s); return s; };
      const uv = (g, a = TX0, b = TX1, c = TZ0, d = TZ1) => { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) - a) / (b - a); u[i * 2 + 1] = 1 - (p.getZ(i) - c) / (d - c); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
      const cien = new Cienie({ x0: -1360, z0: -1460, x1: 480, z1: 500, slonce: SLONCE }), zC = (m, o) => cien.naMat(m, o), nw = zC(nawierzchnia(), { wPikselu: true }), nw2 = zC(nawierzchnia('kol2'), { wPikselu: true });
      dodaj(mergeGeometries(D.lad.map((p) => uv(plasko(p)))), nw).renderOrder = 5; dodaj(mergeGeometries(D.lad2.map((p) => uv(plasko(p, -0.02), UX0, UX1, UZ0, UZ1))), nw2).renderOrder = 5; /* ziemia po budynkach: karta nie liczy tego, co zasłonięte */ const znaki = znakiITory(S.pasy, S.tory); zC(znaki.material, { wPikselu: true }); for (const s of znaki.siatki) G.add(s);
      // Plac Ratuszowy: ciemniejsze pasy kostki i kręgi wokół fontanny
      { const g = [...S.plyty.map((p) => plasko(p, 0.02)), ...[[3.4, 3.9], [5.6, 6.3]].map(([a, b]) => new THREE.RingGeometry(a, b, 32).rotateX(-Math.PI / 2).translate(-1122, 0.02, -959))]; for (const x of g) x.deleteAttribute('uv'); const s = dodaj(mergeGeometries(g), zC(new THREE.MeshLambertMaterial({ color: 0x5e5048, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { wPikselu: true })); s.renderOrder = 1; s.userData.tnij = true; }
      // plaża: pas siatki od promenady pod wodę, dalej na wschód bez obrazu
      const pas = (xs) => { const P = [], I = [], w = (b) => [229, PLAZA0, PLAZA0 + 9, lerp(PLAZA0, b, 0.55), b - 7, b, b + 12, b + 38], n = 8; xs.forEach((x, i) => { const b = brzeg(x); for (const z of w(b)) P.push(x, plaza(x, z) + (z < PLAZA0 + 1 ? 0.02 : 0), z); if (i) for (let k = 0; k < n - 1; k++) { const a = (i - 1) * n + k, c = i * n + k; I.push(a, a + 1, c, c, a + 1, c + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
      const xs = []; for (let x = TX0; x < PX1; x += 10) xs.push(x); xs.push(PX1); dodaj(uv(pas(xs)), nw).renderOrder = 5;
      const pd = pas([-2400, -1500, -900, -600, TX0]); dodaj(pd, plamy(new THREE.MeshLambertMaterial({ color: 0xd4c094 }), { s: 14, moc: 0.5 }));
      // morze i kanał portowy
      const mm = new THREE.PlaneGeometry(4400, 4940).rotateX(-Math.PI / 2).translate(0, POZIOM, -38); mm.deleteAttribute('uv');
      plynie(dodaj(mm, woda(new THREE.MeshLambertMaterial({ color: 0x2f6a80, transparent: true, opacity: 0.9 }), { s: 0.35 })));
      dodaj(new THREE.PlaneGeometry(4400, 4940).rotateX(-Math.PI / 2).translate(0, -14, -38), new THREE.MeshLambertMaterial({ color: 0x4a5a48 }));
      // przybój: pas piany wzdłuż brzegu
      { const P = [], U = [], I = []; xs.forEach((x, i) => { const b = brzeg(x); P.push(x, POZIOM + 0.06, b - 1.5, x, POZIOM + 0.06, b + 58); U.push(x / 14, 0, x / 14, 1); if (i) { const a = i * 2 - 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
        const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform float t; varying vec2 u; float f(float x, float q){ float uy = u.y * 5.67; if (uy > 1.0) return 0.0; float w = 0.06 * sin(x * 1.7 + q * 9.0) + 0.04 * sin(x * 4.1 - t * 0.4); float a = fract(t * 0.09 + q); return smoothstep(0.11, 0.0, abs(0.62 - a * 0.62 - uy + w)) * smoothstep(0.0, 0.25, a) * smoothstep(1.0, 0.75, a) * (0.66 + 0.2 * sin(x * 2.3 + sin(x * 5.1 + t * 0.3)) + 0.14 * sin(x * 17.0 + 3.0 * sin(x * 6.7))); } void main(){ float a = max(f(u.x, 0.0), f(u.x + 7.3, 0.5)); float pl = 0.42 * pow(1.0 - u.y, 1.6) * smoothstep(0.0, 0.03, u.y), fa = 0.12 * smoothstep(0.55, 0.9, sin(u.y * 34.0 - t * 0.5 + 0.8 * sin(u.x * 1.3))) * (1.0 - u.y); vec3 k = mix(vec3(0.42, 0.62, 0.6) + fa, vec3(0.93, 0.95, 0.95), a); gl_FragColor = vec4(k, max(a * 0.75, pl)); }' });
        const s = dodaj(g, m); s.renderOrder = 1; s.onBeforeRender = () => { m.uniforms.t.value = performance.now() / 1000 % 1000; }; }
      // nabrzeża i falochrony
      { const P = []; kawalki(D.kanal[0], (x0, z0, x1, z1) => { if ((z0 > 238 && z1 > 238) || (z0 < -290 && z1 < -290)) return; P.push(x0, 0.35, z0, x0, -9, z0, x1, -9, z1, x0, 0.35, z0, x1, -9, z1, x1, 0.35, z1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); dodaj(g, plamy(new THREE.MeshLambertMaterial({ color: 0x8d897e, side: THREE.DoubleSide }), { s: 8 })); }
      // brzegi Parsęty i dalszych basenów portowych: z góry trawa, niżej umocniona skarpa
      { const P = [], K = [], c = new THREE.Color(); for (const r of D.rzeka) for (let i = 2; i < r.length; i += 2) { const [x0, z0, x1, z1] = [r[i - 2], r[i - 1], r[i], r[i + 1]]; if ((z0 > -290 && z1 > -290) || (z0 < -1610 && z1 < -1610) || (x0 > 890 && x1 > 890) || (x0 < -1490 && x1 < -1490)) continue; const port = z0 > -430 || x0 > 330, k = port ? 0x8d897e : 0x5c6a3c, d = port ? 0x7b776c : 0x54503c; for (const [a, y0, y1, h] of [[0, 0.02, -0.7, k], [1, -0.7, -6, d]]) { P.push(x0, y0, z0, x0, y1, z0, x1, y1, z1, x0, y0, z0, x1, y1, z1, x1, y0, z1); c.set(h); for (let q = 0; q < 6; q++) K.push(c.r, c.g, c.b); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); dodaj(g, plamy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { s: 8 })); }
      const fal = D.fal.map((p) => new THREE.ExtrudeGeometry(ksztalt(p), { depth: 9, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -7.4, 0)); fal.forEach((g) => g.deleteAttribute('uv')); dodaj(mergeGeometries(fal), zC(plamy(new THREE.MeshLambertMaterial({ color: 0xaaa69a }), { s: 10 })));
      { // głazy i betonowe bryły po zewnętrznej stronie falochronów
        const M = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let r = 1; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
        for (const p of D.fal) kawalki(p, (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); if (l < 9) return; for (let s = 2; s < l; s += 5) { const nx = (z1 - z0) / l, nz = -(x1 - x0) / l, o = L() * 3 + 0.5, k = 1 + L() * 1.3; M.push(m.compose(new THREE.Vector3(x0 + (x1 - x0) * s / l + nx * o, -1.2 + L() * 0.9, z0 + (z1 - z0) * s / l + nz * o), q.setFromEuler(e.set(L() * 6, L() * 6, L() * 6)), new THREE.Vector3(k * 1.3, k, k)).clone()); } });
        const g = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.1, 0), new THREE.MeshLambertMaterial({ color: 0x77736a, flatShading: true }), M.length); M.forEach((x, i) => g.setMatrixAt(i, x)); g.frustumCulled = false; G.add(g); }
      tlo(dodaj); pale(G); const drzewa = new Drzewa(G, D.drzewa, zC), rek = wyposazenie(G, cien, { plaza, wolne: miejsca(wysokosc) }), ozdoby = []; drzewa.naPada = (i) => cien.drzewo(i); let zegar = 0; const zPasami = znaki.siatki.filter((s) => s.userData.maly);
      return {
        drzewa, rek, cien, ozdoby, detale,
        reset() { drzewa.reset(); rek.reset(); for (const o of ozdoby) o.id = -1; },
        poBudowie(c) { ustawOzdoby(c, G, ozdoby, zC); cien.zbuduj(c, drzewa); },
        // łodzie w pobliżu toną, drzewa i rekwizyty się przewracają
        powal(p, r, vx, vz) { for (const l of rek.lodzie) if (!l.ton && Math.hypot(p.x - l.x, p.z - l.z) < r + l.rr) l.ton = 0.001; return drzewa.powal(p.x, p.z, r, vx, vz) + rek.powal(p.x, p.z, r, vx, vz); },
        update(dt, oko, wzrok, kier) {
          if (wzrok) for (const s of zPasami) s.visible = s.geometry.boundingBox.distanceToPoint(wzrok) < 330;
          zegar += dt; for (const l of rek.lodzie) { if (l.ton) l.ton = Math.min(1, l.ton + dt * 0.16); const u = l.ton * l.ton, k = l.lekka ? 5 : l.rr < 2 ? 2.2 : 1; l.dy = Math.sin(zegar * 0.9 + l.x) * 0.12 * (1 - l.ton) - u * 7; l.rx = Math.sin(zegar * 0.7 + l.z) * 0.012 * k + u * 0.35; l.rz = Math.sin(zegar * 0.8 + l.x) * 0.02 * k + u * 1.1 * l.bok; rek.zapisz(l); }
          drzewa.update(dt, oko, wzrok, kier); rek.update(dt, wzrok); cien.update();
        },
      };
    },
  };
}

// ---------- dalsza zabudowa miasta: proste bryły z oknami, poza zasięgiem walki ----------
function tlo(dodaj) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { c.fillStyle = '#d8d4ca'; c.fillRect(i * 64 + 10, j * 64 + 12, 44, 38); c.fillStyle = (i + j) % 2 ? '#3c4e60' : '#4c6276'; c.fillRect(i * 64 + 13, j * 64 + 15, 38, 32); c.fillStyle = '#d8d4ca'; c.fillRect(i * 64 + 30, j * 64 + 15, 3, 32); } c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, 60, 128, 4); c.fillRect(0, 124, 128, 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide }), kw = new Map(); D.tlo.forEach((b) => { const k = b[3] > -300 ? 0 : 1; if (!kw.has(k)) kw.set(k, []); kw.get(k).push(b); });
  const C = [0xe8dcc4, 0xd8ccb8, 0xdedad0, 0xe4cfae, 0xcfd6d6, 0xd9b9a0].map((h) => new THREE.Color(h)), DA = [0x9a4a36, 0x7a7670, 0x8a8a86].map((h) => new THREE.Color(h));
  for (const lista of kw.values()) { const P = [], U = [], K = []; lista.forEach((b, n) => {
    const h = b[0], p = b.slice(2), k = C[n % 6], d = DA[b[1] ? 0 : 1 + n % 2]; let s = 0;
    kawalki(p, (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), u0 = s / 8, u1 = (s + Math.max(1, Math.round(l / 4)) * 4) / 8, v = Math.max(1, Math.round(h / 3.3)) / 2; s = u1 * 8; P.push(x0, 0, z0, x0, h, z0, x1, h, z1, x0, 0, z0, x1, h, z1, x1, 0, z1); U.push(u0, 0, u0, v, u1, v, u0, 0, u1, v, u1, 0); const f = 0.86 + 0.14 * Math.abs((x1 - x0) / (l || 1)); for (let i = 0; i < 6; i++) K.push(k.r * f, k.g * f, k.b * f); });
    const g = plasko(p, h).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i++) { P.push(g.getX(i), h, g.getZ(i)); U.push(0.02, 0.02); K.push(d.r, d.g, d.b); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
  dodaj(g, mat).userData.tnij = true; }
}

// wolne miejsca na rekwizyty: suchy ląd, poza budynkami i jezdniami
function miejsca(wysokosc) {
  const x0 = -1340, z0 = -1450, nx = 1820, nz = 1750, M = new Uint8Array(nx * nz), zn = (x, z) => { const i = Math.floor(x - x0), j = Math.floor(z - z0); if (i >= 0 && j >= 0 && i < nx && j < nz) M[j * nx + i] = 1; }, o = {};
  for (const [, kat, bx, bz, a, b, , , h] of D.bud) { const k = kat * Math.PI / 180, ca = Math.cos(k), sa = Math.sin(k); for (let j = 0; j < b * 4; j += 0.7) for (let i = 0; i < a * 4; i += 0.7) { if (h.length > 1 && h[(j >> 2) * a + (i >> 2)] === '0') continue; const x = bx + i, z = bz + j; zn(x * ca - z * sa, x * sa + z * ca); } }
  const S = new Siec(D.auta); S.k.forEach((e, i) => { for (let s = 0; s <= e.L; s += 0.8) for (let b = -e.szer / 2 - 0.5; b <= e.szer / 2 + 0.5; b += 0.8) { S.punkt(i, s, b, o); zn(o.x, o.z); } });
  for (const [x, z] of D.drzewa) zn(x, z);
  const w = (x, z, r) => { for (let b = -r; b <= r; b += Math.max(0.5, r / 2)) for (let a = -r; a <= r; a += Math.max(0.5, r / 2)) { const i = Math.floor(x + a - x0), j = Math.floor(z + b - z0); if (i < 0 || j < 0 || i >= nx || j >= nz || M[j * nx + i] || wysokosc(x + a, z + b) < -0.3) return false; } return true; };
  w.woda = (x, z) => wysokosc(x, z) < -3; return w;
}
function pale(G) {
  const L = [], m = new THREE.Matrix4(); for (const b of D.bud) { if (b[0] !== 'molo' && b[0] !== 'most') continue; const [, kat, x0, z0, nx, nz, , , h] = b, a = kat * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i++) { if (h.length > 1 && h[j * nx + i] === '0') continue; const lx = x0 + (i + (i % 2 ? 0.9 : 0.1)) * CW, lz = z0 + (j + 0.5) * CW; L.push([lx * ca - lz * sa, lx * sa + lz * ca]); } }
  const s = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 13, 6, 1, true), new THREE.MeshLambertMaterial({ color: 0x8a867a }), L.length); L.forEach(([x, z], i) => s.setMatrixAt(i, m.makeTranslation(x, -8.4, z))); s.frustumCulled = false; G.add(s);
}

// ---------- detale przy ścianach i na dachach: attyki, kominy, klimatyzatory, markizy, lampy mola ----------
const KD = {}; const kd = (h) => KD[h] || (KD[h] = new THREE.Color(h)), RY = [Math.PI / 2, -Math.PI / 2, 0, Math.PI], MARKIZY = [0xb8322a, 0x2a5f8e, 0xe0a52c, 0x3a7a4a, 0xf0ead8, 0x7a3a5a];
function detale(c, b, ix, iy, iz, f, id, p, D) {
  const los = (k) => { const v = Math.sin((ix * 127.1 + iz * 311.7 + iy * 74.7 + b.id * 19.3) * 0.37 + k * 12.9) * 43758.5453; return v - Math.floor(v); }, E = new THREE.Euler(), Q = new THREE.Quaternion();
  // ściana g: u — wzdłuż ściany, y, w — na zewnątrz od lica
  const sc = (g, u, y, w, sx, sy, sz, hex, rx = 0, q = 0) => { const r = RY[g], co = Math.cos(r), si = Math.sin(r), od = CW / 2 + w; D.push({ q, k: kd(hex), m: new THREE.Matrix4().compose(new THREE.Vector3(u * co + od * si, y, -u * si + od * co), Q.setFromEuler(E.set(rx, r, 0, 'YXZ')), new THREE.Vector3(sx, sy, sz)) }); };
  // na dachu: x, z względem środka pola, h — wysokość klocka stojącego na poziomie y
  const na = (x, y, z, sx, h, sz, hex, ry = 0, pochyl = 0) => D.push({ k: kd(hex), m: new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), Q.setFromEuler(E.set(-Math.PI / 2 + pochyl, ry, 0, 'YXZ')), new THREE.Vector3(sx, sz, h)) });
  const T = b.type, G = CH / 2, obok = (g) => c.idAt(b, ix + (g === 0) - (g === 1), iy, iz + (g === 2) - (g === 3)) >= 0;
  if (f < 4) {
    if (KATEDRA[b.styl]) { murKatedry(b, ix, iy, iz, f, obok, sc); return; }
    if (b.styl === 'ratusz') { murRatusza(b, ix, iy, iz, f, obok, sc); return; }
    if (iy !== 0 || !b.fas) return; const k = c.kafel(b, id, f);
    if ((k === 8 || k === 20 || k === 21 || k === 31) && los(f) < 0.72) sc(f, 0, 0.62, 0.6, 3.75, 0.07, 1.3, MARKIZY[(b.odc + (k & 3)) % 6], 0.3);
    else if (k === 22 || k === 29 || k === 30) sc(f, k === 29 ? 0.9 : 0, 1.05, 0.65, k === 30 ? 4 : 2.6, 0.16, 1.4, 0xd8d4c8);
    return;
  }
  if (KATEDRA[b.styl]) return;
  if (b.styl === 'ratusz' || b.styl === 'reduta') { blanki(b, iy, obok, sc, na, G); return; }
  if (T === 'latarnia' || T === 'most' || (T === 'gotyk' && b.dach)) return;
  if (T === 'molo') {
    for (let g = 0; g < 4; g++) { if (obok(g) || !(g < 2 ? iz % 5 === 2 : ix % 4 === 1 && b.nx > 4)) continue; sc(g, 0, G + 2.1, -0.35, 0.12, 4.2, 0.12, 0xe8e6de); sc(g, 0, G + 4.25, -0.35, 0.42, 0.34, 0.42, 0xf6eccb); }
    if (b.nz > 40 && ix === 1 && iz % 6 === 5) { na(0, G, 0, 0.5, 0.45, 2, DR); } return;
  }
  if (b.dach && b.styl === 'starowka' && los(5) < 0.62) { const w = b.nx >= b.nz, sp = (b.spad || 0.8); if ((w ? b.nz : b.nx) > 2) for (const g of w ? [2, 3] : [0, 1]) if (!obok(g)) { sc(g, 0, G + 1.35 * sp + 0.75, -1.5, 1.7, 1.6, 1.9, 0xe8dcc4); sc(g, 0, G + 1.35 * sp + 0.85, -0.54, 1.05, 1.05, 0.06, 0x34465a); sc(g, 0, G + 1.35 * sp + 0.85, -0.52, 0.07, 1.1, 0.06, 0xf4f0e6); sc(g, 0, G + 1.35 * sp + 1.65, -1.5, 1.95, 0.14, 2.05, 0xc0603e, 0.1); } }
  if (b.dach) { const w = b.nx >= b.nz, n = w ? b.nz : b.nx, k = w ? iz : ix, h = Math.min(k + 0.5, n - k - 0.5) * CW * (b.spad || 0.8); if (los(1) < 0.13) { na(los(2) * 2 - 1, G + h - 0.6, los(3) - 0.5, 0.75, 2.1, 0.75, 0x94503a, 0); na(los(2) * 2 - 1, G + h + 1.5, los(3) - 0.5, 0.9, 0.14, 0.9, 0xc8c0b0, 0); } return; }
  const tar = b.fas && b.fas.tar !== undefined && iy < b.ny - 1, mag = T === 'magazyn', jasna = b.fas && b.fas.p[0] === 16 ? 0x6a7076 : mag ? 0x8a979e : 0xe2ded3; let wolne = 0;
  for (let g = 0; g < 4; g++) { if (obok(g)) { wolne++; continue; } if (tar) { sc(g, 0, G + 0.5, 0, 4.02, 0.95, 0.07, 0xa9c0c8, 0, 1); if (los(g + 4) < 0.4) sc(g, los(g) * 2 - 1, G + 0.35, -0.7, 1.3, 0.7, 0.5, los(g + 7) < 0.5 ? 0x46682c : 0x5a7a34); } else sc(g, 0, G + (mag ? 0.12 : T === 'parking' ? 0.5 : 0.24), -0.1, 4.26, mag ? 0.34 : T === 'parking' ? 1.05 : 0.56, 0.28, jasna, 0, 1); }
  const r = los(9); if (tar || T === 'parking') return;
  if (wolne === 4 && r < 0.05 && !mag) { na(0, G, 0, 3.2, 2.5, 3.2, 0xd8d3c6); na(0, G + 2.5, 0, 3.5, 0.16, 3.5, 0x77736b); }
  else if (r < 0.14) { na(los(2) - 0.5, G, los(3) - 0.5, 1.7, 1.05, 1.1, 0xb9bdbf, 0); na(los(2) - 0.5, G + 1.05, los(3) - 0.5, 0.8, 0.08, 0.8, 0x3a3e42, 0); }
  else if (r < 0.26) na(los(2) * 2 - 1, G, los(3) * 2 - 1, 0.42, 1.1, 0.42, 0x9aa0a2);
  else if (r < 0.31) na(0, G + 0.02, 0, 1.5, 0.35, 1.5, 0x9cc0d4);
  else if (b.odc === 2 && !mag && r > 0.55) na(0, G + 0.35, 0, 3.4, 0.08, 1.7, 0x1c2c4e, 0, 0.35);
}
const DR = 0x9a6a3e;

// ratusz i reduta: blanki na krawędzi dachu, na narożnikach wieżyczki
const CEG = 0x96483a, CEJ = 0xa85a48, PIA = 0xd8ccb4;
function blanki(b, iy, obok, sc, na, G) {
  const w = b.styl === 'ratusz' && iy > 2, niskie = b.styl === 'reduta', o = [0, 1, 2, 3].map(obok);
  for (let g = 0; g < 4; g++) if (!o[g]) { sc(g, 0, G + 0.4, -0.12, 4.3, 0.8, 0.5, CEG, 0, 1); if (niskie) continue; sc(g, 0, G - 0.12, 0.12, 4.3, 0.22, 0.3, PIA, 0, 1); for (const u of w ? [-1.5, -0.5, 0.5, 1.5] : [-1.35, 0, 1.35]) { sc(g, u, G + 1.25, -0.12, w ? 0.55 : 0.78, 0.95, 0.46, CEJ, 0, 1); sc(g, u, G + 1.78, -0.12, w ? 0.65 : 0.9, 0.12, 0.58, PIA, 0, 1); } }
  if (niskie) return; for (const [g, h, x, z] of [[0, 2, 1, 1], [0, 3, 1, -1], [1, 2, -1, 1], [1, 3, -1, -1]]) if (!o[g] && !o[h]) for (const r of [0, Math.PI / 4]) { na(x * 1.9, G - 0.6, z * 1.9, 0.95, 3.6, 0.95, CEG, r); na(x * 1.9, G + 3, z * 1.9, 1.2, 0.25, 1.2, PIA, r); na(x * 1.9, G + 3.25, z * 1.9, 0.7, 0.8, 0.7, 0x5a6a62, r); }
}
// ściany katedry: przypory między oknami, lizeny i gzymsy wieży, cokół
function murKatedry(b, ix, iy, iz, f, obok, sc) {
  const G = CH / 2, C1 = 0x96503e, C2 = 0x9e5744, KA = 0xb0a290, s = f === 0 || f === 3 ? -1 : 1, nr = f < 2 ? iz : ix, przyp = (u, sz, gl) => { sc(f, u, 0, gl / 2, sz, CH, gl, C1); if (iy === 1) sc(f, u, G + 0.05, gl / 2 - 0.1, sz + 0.1, 0.14, gl + 0.1, KA, 0.45); };
  if (iy === 0) sc(f, 0, -G + 0.45, 0.12, 4.05, 0.9, 0.3, 0x84463a, 0, 1);
  if (b.styl === 'kat-wieza') {
    for (const u of [nr === 0 || (f < 2 && (nr === 3 || nr === 5)) ? -1.72 : 0, nr === (f < 2 ? 7 : 2) ? 1.72 : 0]) if (u) sc(f, u * s, 0, 0.3, 0.7, CH, 0.62, C2);
    if (iy === 1 || iy === 6 || iy === 11) sc(f, 0, G - 0.2, 0.2, 4.1, 0.34, 0.46, iy === 11 ? C2 : KA, 0, 1); return;
  }
  if (iy === 4) sc(f, 0, G - 0.2, 0.18, 4.1, 0.4, 0.44, C2, 0, 1);
  if (b.styl === 'kat-nawa') { if (f > 1 && iy < 4) { if (ix % 2) przyp(0, 1.15, iy < 2 ? 1.6 : 1); if (iy === 3 && ix % 2) sc(f, 0, G + 0.3, 0.5, 1.2, 0.16, 1.5, KA, 0.7); if (ix === 0) przyp(-1.6 * s, 0.9, iy < 2 ? 1.6 : 1); } return; }
  if (b.styl === 'kat-apsa' && (f < 2 ? iz === 0 || iz === 3 : ix === 0)) return;
  if (iy < 4) { przyp(-1.85 * s, 0.85, iy < 2 ? 1.5 : 0.9); if (iy === 3) sc(f, -1.85 * s, G + 0.3, 0.45, 0.9, 0.16, 1.35, KA, 0.7); }
}
// ściany ratusza: przypory na narożnikach, gzymsy z piaskowca, ostrołukowe wejście u stóp wieży
function murRatusza(b, ix, iy, iz, f, obok, sc) {
  const G = CH / 2, L = f < 2 ? [2, 3] : [0, 1], wieza = ix === 5 && iz === 3;
  for (const h of L) if (!obok(h)) { const s = (h % 2 ? -1 : 1) * (f === 0 || f === 3 ? -1 : 1); sc(f, s * 1.82, 0, 0.12, 0.62, CH, 0.34, CEG, 0, 1); }
  if (iy === 0) sc(f, 0, -G + 0.3, 0.1, 4.05, 0.6, 0.24, 0x8d8578, 0, 1); if (iy === 1 || (iy > 2 && !(iy % 2))) sc(f, 0, G - 0.1, 0.08, 4.05, 0.2, 0.2, PIA, 0, 1);
  if (iy === 0 && wieza && f === 3) { sc(f, 0, -0.35, 0.16, 2.5, 2.9, 0.3, PIA); sc(f, 0, 1.15, 0.16, 1.75, 1.75, 0.28, PIA, 0); sc(f, 0, -0.45, 0.24, 1.9, 2.6, 0.24, 0x4a2c1c); sc(f, 0, -0.45, 0.3, 0.06, 2.6, 0.2, 0x2a180e); sc(f, 0, -G + 0.12, 1.1, 4.2, 0.24, 1.9, 0xb8b0a0); sc(f, 0, -G + 0.34, 0.7, 3.4, 0.24, 1.1, 0xc4bcac); }
}

// ---------- ozdoby przyczepione do konkretnych segmentów: laterna, korona fortu, napis hotelu ----------
let napisTex = null;
function ustawOzdoby(c, G, O, zC) {
  const wstaw = (klucz, id, lok, zrob) => { let o = O.find((q) => q.klucz === klucz); if (!o) { o = { klucz, mesh: zrob() }; o.mesh.matrixAutoUpdate = false; G.add(o.mesh); O.push(o); } o.id = id; o.lok = lok; o.st0 = 0; o.mesh.visible = true; o.mesh.matrix.multiplyMatrices(c.chunkMatrix(id, new THREE.Matrix4()), lok); };
  const M = O.mat || (O.mat = zC(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const lat = c.buildings.find((b) => b.type === 'latarnia');
  if (lat) {
    wstaw('laterna', c.idAt(lat, 1, lat.ny - 1, 1), T(CW / 2, CH / 2, CW / 2), () => {
      const g = [walec(4.1, 5, 0.9, 0, -0.1, 0, 0xc8bca8, 20), walec(5, 5, 0.25, 0, 0.45, 0, 0xe4ded0, 20), walec(2.7, 2.7, 2.3, 0, 1.7, 0, 0xa84a32, 12), walec(3.2, 3.2, 0.25, 0, 2.95, 0, 0xe4ded0, 16), walec(1.9, 1.9, 2.4, 0, 4.2, 0, 0x7fa8c0, 10), walec(2.15, 0.25, 1.5, 0, 6.1, 0, 0x3a4a44, 12), walec(0.06, 0.04, 2.2, 0, 7.8, 0, 0x3a4044, 4)];
      for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; g.push(klocek(0.08, 1.1, 0.08, Math.cos(a) * 4.8, 1.1, Math.sin(a) * 4.8, 0xf0f0ea)); } g.push(kolor(new THREE.TorusGeometry(4.8, 0.06, 4, 20).rotateX(Math.PI / 2).translate(0, 1.65, 0).toNonIndexed(), 0xf0f0ea));
      return new THREE.Mesh(mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; })), M);
    });
    for (let k = 0; k < 4; k++) { const ix = k % 2 ? 3 : 0, iz = k > 1 ? 3 : 0, id = c.idAt(lat, ix, 1, iz); if (id < 0) continue;
      wstaw('fort' + k, id, T((ix ? -1.5 : 1.5) * CW, CH / 2 + 0.05, (iz ? -1.5 : 1.5) * CW), () => { const a = [Math.PI, -Math.PI / 2, Math.PI / 2, 0][k], g = [kolor(new THREE.RingGeometry(3.6, 8.2, 8, 1, 0, Math.PI / 2).rotateX(Math.PI / 2).rotateY(-a).toNonIndexed(), 0xb4aa98), kolor(new THREE.CylinderGeometry(8.2, 8.2, 1.2, 8, 1, true, Math.PI / 2, -Math.PI / 2).rotateY(-a).translate(0, 0.4, 0).toNonIndexed(), 0x74382a)]; return new THREE.Mesh(mergeGeometries(g), M); }); }
  }
  // dworzec: tablica z nazwą stacji nad wejściem od strony miasta
  const dw = c.buildings.filter((b) => b.styl === 'dworzec').sort((a, b) => b.n - a.n)[0];
  if (dw) { const lx = dw.nx >= dw.nz, z = -1, ix = lx ? dw.nx >> 1 : z < 0 ? 0 : dw.nx - 1, iz = lx ? 0 : dw.nz >> 1; let id = -1; for (let k = 0; k < (lx ? dw.nz : dw.nx) && id < 0; k++) id = lx ? c.idAt(dw, ix, dw.ny - 1, iz + k) : c.idAt(dw, ix + k, dw.ny - 1, iz);
    if (id >= 0) wstaw('stacja', id, (lx ? new THREE.Matrix4().makeRotationY(Math.PI) : new THREE.Matrix4().makeRotationY(-Math.PI / 2)).setPosition(lx ? 0 : -CW / 2 - 0.1, CH / 2 + 1.5, lx ? -CW / 2 - 0.1 : 0), () => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#17447e'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#ffffff'; x.font = 'bold 92px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('KOŁOBRZEG', 512, 97); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(18, 2.25), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide })); }); }
  // katedra: trzy czterospadowe dachy wieży, smukła iglica pośrodku, portal i wielkie okno od zachodu
  const wie = c.buildings.find((b) => b.styl === 'kat-wieza');
  if (wie) {
    const bez = (L) => new THREE.Mesh(mergeGeometries(L.map((g) => { for (const n of ['uv', 'normal']) g.deleteAttribute(n); g.computeVertexNormals(); return g; })), M), gora = wie.ny - 1;
    // dach czterospadowy: połowa boków a (x) i b (z), wysokość h, kalenica wzdłuż dłuższego boku
    const cztero = (a, b, h, hex, y = 0) => { const k = Math.max(0, a - b), l = Math.max(0, b - a), A = [-a, y, b], B = [a, y, b], C = [a, y, -b], E = [-a, y, -b], P = [-k, y + h, l], Q = [k, y + h, l], R = [k, y + h, -l], S4 = [-k, y + h, -l], t = []; for (const [p, q, r, s] of [[A, B, Q, P], [B, C, R, Q], [C, E, S4, R], [E, A, P, S4]]) t.push(...p, ...q, ...r, ...p, ...r, ...s); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); return kolor(g, hex); };
    [[1, 12, 0], [3, 8, CW / 2], [6, 12, 0]].forEach(([iz, sz, dz], i) => { const id = c.idAt(wie, 1, gora, iz); if (id >= 0) wstaw('dachW' + i, id, T(0, CH / 2, dz), () => { const L = [klocek(12.7, 0.3, sz + 0.5, 0, 0.12, 0, 0x7a3a2c), cztero(6.45, sz / 2 + 0.3, 6.2, 0xa4553c, 0.25)]; if (i !== 1) L.push(walec(0.07, 0.04, 1.8, 0, 7.2, 0, 0xc8a040, 5), kolor(new THREE.IcosahedronGeometry(0.28, 1).translate(0, 6.6, 0), 0xc8a040)); return bez(L); }); });
    const sr = c.idAt(wie, 1, gora, 4); if (sr >= 0) wstaw('iglica', sr, T(0, CH / 2, -CW / 2), () => { const L = [klocek(4, 4.6, 4, 0, 5, 0, 0x8a4636), klocek(4.5, 0.3, 4.5, 0, 7.4, 0, 0xa89a88), cztero(2.35, 2.35, 13, 0x4f7a6a, 7.5), walec(0.09, 0.05, 2.6, 0, 21.4, 0, 0xc8a040, 5), klocek(1.1, 0.12, 0.12, 0, 21.9, 0, 0xc8a040)]; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; L.push(klocek(0.75, 2, 0.1, -0.75, 5.6, 2.02, 0x2a1c16).rotateY(a), klocek(0.75, 2, 0.1, 0.75, 5.6, 2.02, 0x2a1c16).rotateY(a)); } return bez(L); });
    const ost = (w, h, z, hex, y = 0) => { const s = new THREE.Shape(), k = Math.max(0.1, h - w * 0.95); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, k); s.quadraticCurveTo(w / 2, k + w * 0.55, 0, h); s.quadraticCurveTo(-w / 2, k + w * 0.55, -w / 2, k); return kolor(new THREE.ShapeGeometry(s, 8).translate(0, y, z).toNonIndexed(), hex); }, zach = new THREE.Matrix4().makeRotationY(Math.PI / 2);
    // wieloboczne zamknięcie prezbiterium: dwie skośne ściany z oknami i namiotowy dach
    const aps = c.buildings.find((b) => b.styl === 'kat-apsa');
    if (aps) {
      for (const [kat, iz] of [[1.25 * Math.PI, 0], [-0.25 * Math.PI, 3]]) { const id = c.idAt(aps, 1, 2, iz); if (id >= 0) wstaw('apsyda' + iz, id, new THREE.Matrix4().makeRotationY(kat).setPosition(-CW, -2.5 * CH, 0), () => { const L = [klocek(5.7, 18, 0.24, 0, 9, 0, 0x9c523f), klocek(5.8, 0.9, 0.4, 0, 0.45, 0.06, 0x84463a), klocek(5.8, 0.4, 0.5, 0, 17.7, 0.1, 0x9e5744)]; [[3.05, 14, 0xb06a54, 3.7], [2.6, 13.6, 0x5a2a20, 3.85], [2.35, 13.2, 0x34434f, 4]].forEach(([w, h, hex, y], i) => L.push(ost(w, h, 0.14 + i * 0.02, hex, y))); for (const x of [-0.4, 0.4]) L.push(klocek(0.12, 10.6, 0.06, x, 9.3, 0.21, 0xa05e4c)); for (let y = 5; y < 15; y += 1) L.push(klocek(2.3, 0.05, 0.04, 0, y, 0.2, 0x4a5258)); L.push(klocek(3.3, 0.24, 0.4, 0, 3.75, 0.2, 0xb0a290)); for (const x of [-2.83, 2.83]) L.push(klocek(0.85, 7.2, 1.5, x, 3.6, 0.6, 0x96503e), klocek(0.85, 7.2, 0.9, x, 10.8, 0.35, 0x96503e), klocek(0.95, 0.16, 1.5, x, 14.5, 0.35, 0xb0a290)); return bez(L); }); }
      const da = c.idAt(aps, 1, aps.ny - 1, 1); if (da >= 0) wstaw('apsydaD', da, T(CW / 2, CH / 2, CW / 2), () => { const h = 2 * CW * SPAD['kat-chor'], O = [[0, -8.2], [-4.1, -8.2], [-8.2, -4.1], [-8.2, 4.1], [-4.1, 8.2], [0, 8.2]], t = []; for (let i = 0; i < 5; i++) t.push(0, h, 0, O[i][0], 0, O[i][1], O[i + 1][0], 0, O[i + 1][1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); return bez([kolor(g, 0x9a533c), walec(0.09, 0.05, 2.4, 0, h + 1, 0, 0xc8a040, 5), klocek(0.1, 0.1, 0.9, 0, h + 1.5, 0, 0xc8a040)]); });
    }
    const po = c.idAt(wie, 2, 0, 3), ok = c.idAt(wie, 2, 4, 3);
    if (po >= 0) wstaw('portal', po, zach.clone().setPosition(CW / 2, -CH / 2, CW / 2), () => { const g = new THREE.Shape(); g.moveTo(-3.7, 0); g.lineTo(3.7, 0); g.lineTo(3.7, 5.4); g.lineTo(0, 9.2); g.lineTo(-3.7, 5.4); const L = [kolor(new THREE.ExtrudeGeometry(g, { depth: 0.75, bevelEnabled: false }), 0xa05844)]; [[5.4, 6.7, 0xb06a54], [4.8, 6.2, 0x6a3024], [4.2, 5.7, 0xb06a54], [3.6, 5.2, 0x5a281e], [3.1, 4.8, 0x4c3420]].forEach(([w, h, k], i) => L.push(ost(w, h, 0.78 + i * 0.03, k))); L.push(klocek(0.09, 4, 0.05, 0, 2, 0.93, 0x241509), klocek(3.1, 0.12, 0.05, 0, 3, 0.93, 0x6a4a2c)); for (const x of [-0.75, 0.75]) for (const y of [0.9, 2.1]) L.push(klocek(1.05, 0.9, 0.04, x, y, 0.93, 0x6e4c2c)); for (let i = 0; i < 3; i++) L.push(klocek(6.4 - i * 0.7, 0.16, 2.4 - i * 0.55, 0, 0.08 + i * 0.16, 1.7 - i * 0.28, 0xb0a698)); for (const s of [1, -1]) L.push(klocek(0.25, 5.35, 0.3, 0, 0, 0, 0xa89a88).rotateZ(s * 0.772).translate(s * 1.86, 7.4, 0.75)); return bez(L); });
    if (ok >= 0) wstaw('oknoZ', ok, zach.clone().setPosition(CW / 2, -CH / 2 - 3.4, CW / 2), () => { const L = [[5.8, 14, 0x6a3024], [5.3, 13.6, 0xb06a54], [4.6, 13, 0x4a221a], [4.2, 12.6, 0x34434f]].map(([w, h, k], i) => ost(w, h, 0.06 + i * 0.03, k)); for (const x of [-1.05, 0, 1.05]) L.push(klocek(0.17, 9.6, 0.1, x, 4.8, 0.2, 0xa05e4c)); for (let y = 1.6; y < 9; y += 1.6) L.push(klocek(4.1, 0.07, 0.06, 0, y, 0.18, 0x4a5258)); for (const [x, y, q] of [[-0.95, 9.3, 0.72], [0.95, 9.3, 0.72], [0, 10.75, 0.66]]) L.push(kolor(new THREE.TorusGeometry(q, 0.1, 4, 14).translate(x, y, 0.2).toNonIndexed(), 0xa05e4c)); L.push(klocek(5.9, 0.35, 0.5, 0, 0, 0.2, 0xa89a88)); return bez(L); });
  }
  const rat = c.buildings.find((b) => b.styl === 'ratusz' && b.ny > 5);
  if (rat) {
    wstaw('ratusz', c.idAt(rat, 5, rat.ny - 1, 3), T(0, CH / 2, 0), () => { const g = [klocek(4.9, 0.35, 4.9, 0, -0.35, 0, 0xd8ccb4), walec(0.09, 0.05, 6, 0, 3, 0, 0xd8dade, 5), klocek(1.9, 0.62, 0.04, 1, 5.4, 0, 0xf6f4ee), klocek(1.9, 0.62, 0.04, 1, 4.78, 0, 0xd02a34)]; return new THREE.Mesh(mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; })), M); });
    // tarcze zegara na czterech ścianach wieży
    wstaw('zegar', c.idAt(rat, 5, rat.ny - 1, 3), T(0, 0.1, 0), () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), kr = (r, h) => { x.fillStyle = h; x.beginPath(); x.arc(128, 128, r, 0, 7); x.fill(); }; kr(126, '#3a2a20'); kr(118, '#c8a450'); kr(108, '#f4ecd8');
      x.translate(128, 128); for (let i = 0; i < 12; i++) { x.fillStyle = '#22201c'; x.fillRect(-(i % 3 ? 4 : 7), -100, i % 3 ? 8 : 14, i % 3 ? 18 : 28); x.rotate(Math.PI / 6); } for (const [a, l, w] of [[5.24, 58, 13], [1.05, 88, 9]]) { x.save(); x.rotate(a); x.fillRect(-w / 2, -l, w, l + 14); x.restore(); } x.beginPath(); x.arc(0, 0, 12, 0, 7); x.fill();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(mergeGeometries([0, 1, 2, 3].map((k) => new THREE.CircleGeometry(1.35, 24).translate(0, 0, CW / 2 + 0.16).rotateY(k * Math.PI / 2))), new THREE.MeshLambertMaterial({ map: t })); });
    // okrągła wieżyczka na północno-zachodnim narożniku
    const nr = c.idAt(rat, 0, 2, rat.nz - 1); if (nr >= 0) wstaw('wiezyczka', nr, T(-CW / 2, 0, CW / 2), () => new THREE.Mesh(mergeGeometries([walec(1.25, 1.25, 10.8, 0, -3.6, 0, 0x96483a, 12), walec(1.45, 1.45, 0.3, 0, 1.9, 0, 0xd8ccb4, 12), walec(1.4, 1.4, 1.6, 0, 2.8, 0, 0xa85a48, 12), walec(1.6, 0.04, 2.8, 0, 5, 0, 0x5a6a62, 12)].map((x) => { x.deleteAttribute('uv'); return x; })), M));
  }
  // cerkiew: kopułka z krzyżem na kalenicy
  const cer = c.buildings.find((b) => b.styl === 'cerkiew');
  if (cer) { const lx = cer.nx >= cer.nz, n = lx ? cer.nz : cer.nx, ix = lx ? 1 : cer.nx >> 1, iz = lx ? cer.nz >> 1 : 1, id = c.idAt(cer, ix, cer.ny - 1, iz), k = n % 2 ? 0 : -CW / 2;
    if (id >= 0) wstaw('cerkiew', id, T(lx ? 0 : k, CH / 2 + n * CW / 2 * cer.spad - 0.8, lx ? k : 0), () => new THREE.Mesh(mergeGeometries([walec(1.1, 1.1, 2.4, 0, 0.8, 0, 0xf0e8d4, 8), walec(1.15, 1.5, 0.6, 0, 2.3, 0, 0x4a6a8a, 10), walec(1.5, 0.75, 1, 0, 3.1, 0, 0x4a6a8a, 10), walec(0.75, 0.06, 1, 0, 4.1, 0, 0x4a6a8a, 10), klocek(0.1, 1.6, 0.1, 0, 5.2, 0, 0xc8a040), klocek(0.7, 0.1, 0.1, 0, 5.5, 0, 0xc8a040)].map((x) => { x.deleteAttribute('uv'); return x; })), M)); }
  // Hotel Bałtyk: napis na krawędzi dachu od strony morza
  const bal = c.buildings.filter((b) => b.type === 'kurort' && b.ny === 9 && b.sx > -440 && b.sz > 0).sort((a, b) => b.n - a.n)[0];
  if (bal) {
    const wz = bal.nx >= bal.nz, ix = wz ? bal.nx >> 1 : bal.nx - 1, iz = wz ? bal.nz - 1 : bal.nz >> 1, id = c.idAt(bal, ix, bal.ny - 1, iz);
    if (id >= 0) wstaw('napis', id, T(0, CH / 2 + 1.9, CW / 2 - 0.4), () => {
      if (!napisTex) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const x = cv.getContext('2d'); x.font = 'bold 84px Georgia, serif'; x.textAlign = 'center'; x.fillStyle = '#1c4a86'; x.fillText('BAŁTYK', 256, 78); napisTex = new THREE.CanvasTexture(cv); napisTex.colorSpace = THREE.SRGBColorSpace; }
      return new THREE.Mesh(new THREE.PlaneGeometry(20, 3.75), new THREE.MeshBasicMaterial({ map: napisTex, alphaTest: 0.4, side: THREE.DoubleSide }));
    });
  }
}

