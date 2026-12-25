import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import D from './kolobrzeg-dane.js';
import { Siec } from './siec.js';
import { Drzewa } from './drzewa.js';
import { CW, CH, WATER_Z } from './city.js';
import { grunt, woda, plynie, plamy } from '../szczegol.js';

// Kołobrzeg: nadmorski fragment od portu i latarni po molo i Hotel Bałtyk. Obrysy budynków, ulice, ścieżki, drzewa, lampy, brzeg i falochrony
// pochodzą z OpenStreetMap; wysokości z liczby pięter, a tam, gdzie mapa jej nie zna, z rodzaju budynku. Wygląd fasad jest przybliżony.
const TX0 = -475, TX1 = 475, TZ0 = -292, TZ1 = 322;      // zasięg obrazu terenu w metrach
const POZIOM = -1.2, PLAZA0 = 246, PX1 = 390;
const lerp = (a, b, t) => a + (b - a) * t;
const brzeg = (x) => { const t = Math.max(0, Math.min(D.brzeg.length - 1.001, (x + 480) / 10)), i = Math.floor(t); return lerp(D.brzeg[i], D.brzeg[i + 1], t - i); };
// wysokość plaży: płasko przy promenadzie, łagodnie do wody i dalej w głąb
const plaza = (x, z) => { const b = brzeg(x); return z < PLAZA0 ? 0 : z < b ? lerp(0, POZIOM, ((z - PLAZA0) / (b - PLAZA0)) ** 1.3) : POZIOM - 12.8 * Math.min(1, (z - b) / 36); };
const wPoly = (p, x, z) => { let w = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) w = !w; return w; };
const kawalki = (p, fn) => { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) fn(p[j], p[j + 1], p[i], p[i + 1]); };
const ksztalt = (p) => { const s = new THREE.Shape(); for (let i = 0; i < p.length; i += 2) i ? s.lineTo(p[i], -p[i + 1]) : s.moveTo(p[i], -p[i + 1]); return s; };
const plasko = (p, y = 0) => new THREE.ShapeGeometry(ksztalt(p)).rotateX(-Math.PI / 2).translate(0, y, 0);
const kolor = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const klocek = (w, h, d, x, y, z, hex, ry = 0) => kolor(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z).toNonIndexed(), hex);
const walec = (r0, r1, h, x, y, z, hex, n = 8, os = 0) => { const g = new THREE.CylinderGeometry(r1, r0, h, n); if (os) g.rotateZ(Math.PI / 2); return kolor(g.translate(x, y, z).toNonIndexed(), hex); };

const TYNKI = [[1, 0.93, 0.78], [0.98, 0.84, 0.7], [0.86, 0.93, 0.97], [1, 0.97, 0.9], [0.95, 0.9, 0.72], [0.86, 0.92, 0.82], [0.98, 0.8, 0.72]];
const JASNE = [[1, 0.98, 0.94], [0.97, 0.97, 0.97], [1, 0.95, 0.86], [0.93, 0.95, 0.97]];

export function kolobrzeg() {
  // raster wody po stronie portu (kanał, basen, wejście do portu)
  const RX = 340, RZ = -300, RK = 5, NX = 112, NZ = 164, mokro = new Uint8Array(NX * NZ), lady = [...D.lad, ...D.lad2];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = RX + (i + 0.5) * RK, z = RZ + (j + 0.5) * RK; mokro[j * NX + i] = lady.some((p) => wPoly(p, x, z)) ? 0 : 1; }
  const wysokosc = (x, z) => {
    if (z > PLAZA0 && x < PX1) return plaza(x, z);
    const i = Math.floor((x - RX) / RK), j = Math.floor((z - RZ) / RK); if (i < 0 || j < 0 || j >= NZ) return z > PLAZA0 ? -14 : 0; if (i >= NX) return z > 240 ? -14 : 0;
    return mokro[j * NX + i] ? (z > 300 ? -13 : -8) : 0;
  };
  const siec = { pieszo: new Siec(D.pieszo), auta: new Siec(D.auta) };
  return {
    id: 'kolobrzeg', halfX: 445, siec, wysokosc,
    start: { potwor: [40, WATER_Z + 70], arena: [62, 92, 62, -58], kamera: [205, 62, 120], hero: [70, 170], czlowiek: [150, 238], czlowiekWalka: [118, 215], zMorza: [60, WATER_Z + 150] },
    generate(R) {
      const buildings = D.bud.map(([type, kat, x0, z0, nx, nz, dach, odc, h]) => {
        const H = h.length > 1 ? Array.from(h, (c) => '0123456789ABCDEFGH'.indexOf(c)) : null, ny = H ? Math.max(...H) : '0123456789ABCDEFGH'.indexOf(h);
        const b = { type, kat: kat * Math.PI / 180, x0, z0, nx, ny, nz, h: H, dach, odc, okr: type === 'latarnia' };
        if (type === 'molo') b.y0 = -2.3;
        if (type === 'kamien') { b.tint = TYNKI[(R() * TYNKI.length) | 0]; b.spad = 0.75 + R() * 0.25; } else if (type === 'beton') b.tint = TYNKI[odc % TYNKI.length]; else if (type === 'tarasy' || type === 'kurort') b.tint = JASNE[odc % JASNE.length];
        return b;
      });
      // auta na parkingach i przy krawężnikach
      const cars = D.park.map(([x, z, k]) => ({ x, z, yaw: -k * Math.PI / 180 - Math.PI / 2 })), o = {};
      siec.auta.k.forEach((e, i) => { if (e.szer < 6 || e.L < 24) return; for (let s = 11; s < e.L - 11; s += 6.5 + R() * 5) if (R() < 0.34) { const b = R() < 0.5 ? 1 : -1; siec.auta.punkt(i, s, b * (e.szer / 2 + 1.2), o); if (Math.abs(o.x) < 438 && o.z > -256) cars.push({ x: o.x, z: o.z, yaw: Math.atan2(-o.tz, o.tx) - Math.PI / 2 }); } });
      return { buildings, cars, blocks: [] };
    },
    teren(city) {
      const G = city.group, dodaj = (g, m) => { const s = new THREE.Mesh(g, m); G.add(s); return s; };
      const uv = (g) => { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) - TX0) / (TX1 - TX0); u[i * 2 + 1] = 1 - (p.getZ(i) - TZ0) / (TZ1 - TZ0); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
      const tex = new THREE.TextureLoader().load('./assets/godzilla/kolobrzeg.jpg'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      dodaj(mergeGeometries(D.lad.map((p) => uv(plasko(p)))), plamy(new THREE.MeshLambertMaterial({ map: tex }), { s: 9, moc: 0.45, blisko: 1 }));
      dodaj(new THREE.PlaneGeometry(4400, 1760).rotateX(-Math.PI / 2).translate(0, -0.05, -292 - 880), grunt(new THREE.MeshLambertMaterial({ color: 0x66784c }), { s: 0.4, pola: 1 }));
      dodaj(mergeGeometries([...D.lad2.map((p) => plasko(p)), new THREE.PlaneGeometry(1700, 528).rotateX(-Math.PI / 2).translate(-475 - 850, 0, -28), new THREE.PlaneGeometry(1300, 460).rotateX(-Math.PI / 2).translate(900 + 640, 0, -62)].map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); })), grunt(new THREE.MeshLambertMaterial({ color: 0x4f6e3a }), { s: 0.3 }));
      // plaża: pas siatki od promenady pod wodę, dalej na wschód bez obrazu
      const pas = (xs) => { const P = [], I = [], w = (b) => [229, PLAZA0, PLAZA0 + 9, lerp(PLAZA0, b, 0.55), b - 7, b, b + 12, b + 38], n = 8; xs.forEach((x, i) => { const b = brzeg(x); for (const z of w(b)) P.push(x, plaza(x, z) + (z < PLAZA0 + 1 ? 0.02 : 0), z); if (i) for (let k = 0; k < n - 1; k++) { const a = (i - 1) * n + k, c = i * n + k; I.push(a, a + 1, c, c, a + 1, c + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
      const xs = []; for (let x = TX0; x < PX1; x += 10) xs.push(x); xs.push(PX1); dodaj(uv(pas(xs)), plamy(new THREE.MeshLambertMaterial({ map: tex }), { s: 7, moc: 0.5, blisko: 1 }));
      const pd = pas([-2400, -1500, -900, -600, TX0]); dodaj(pd, plamy(new THREE.MeshLambertMaterial({ color: 0xd4c094 }), { s: 14, moc: 0.5 }));
      // morze i kanał portowy
      const mk = plasko(D.kanal[0], POZIOM), mm = new THREE.PlaneGeometry(4400, 2200).rotateX(-Math.PI / 2).translate(0, POZIOM, 232 + 1100); for (const g of [mk, mm]) g.deleteAttribute('uv');
      plynie(dodaj(mergeGeometries([mk.toNonIndexed(), mm.toNonIndexed()]), woda(new THREE.MeshLambertMaterial({ color: 0x2f6a80, transparent: true, opacity: 0.9 }), { s: 0.35 })));
      dodaj(new THREE.PlaneGeometry(4400, 2200).rotateX(-Math.PI / 2).translate(0, -14, 260 + 1100), new THREE.MeshLambertMaterial({ color: 0x4a5a48 }));
      // przybój: pas piany wzdłuż brzegu
      { const P = [], U = [], I = []; xs.forEach((x, i) => { const b = brzeg(x); P.push(x, POZIOM + 0.06, b - 1.5, x, POZIOM + 0.06, b + 9); U.push(x / 14, 0, x / 14, 1); if (i) { const a = i * 2 - 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
        const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform float t; varying vec2 u; float f(float x, float q){ float y = u.y * 1.25 - 0.12 - 0.5 * fract(t * 0.09 + q) ; float w = 0.06 * sin(x * 1.7 + q * 9.0) + 0.04 * sin(x * 4.1 - t * 0.4); float a = fract(t * 0.09 + q); return smoothstep(0.11, 0.0, abs(0.62 - a * 0.62 - u.y + w)) * smoothstep(0.0, 0.25, a) * smoothstep(1.0, 0.75, a) * (0.66 + 0.2 * sin(x * 2.3 + sin(x * 5.1 + t * 0.3)) + 0.14 * sin(x * 17.0 + 3.0 * sin(x * 6.7))); } void main(){ float a = max(f(u.x, 0.0), f(u.x + 7.3, 0.5)); if (a < 0.02) discard; gl_FragColor = vec4(vec3(0.93, 0.95, 0.95), a * 0.75); }' });
        const s = dodaj(g, m); s.renderOrder = 1; s.onBeforeRender = () => { m.uniforms.t.value = performance.now() / 1000 % 1000; }; }
      // nabrzeża i falochrony
      { const P = []; kawalki(D.kanal[0], (x0, z0, x1, z1) => { if ((z0 > 238 && z1 > 238) || (z0 < -290 && z1 < -290)) return; P.push(x0, 0.35, z0, x0, -9, z0, x1, -9, z1, x0, 0.35, z0, x1, -9, z1, x1, 0.35, z1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); dodaj(g, plamy(new THREE.MeshLambertMaterial({ color: 0x8d897e, side: THREE.DoubleSide }), { s: 8 })); }
      const fal = D.fal.map((p) => new THREE.ExtrudeGeometry(ksztalt(p), { depth: 9, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -7.4, 0)); fal.forEach((g) => g.deleteAttribute('uv')); dodaj(mergeGeometries(fal), plamy(new THREE.MeshLambertMaterial({ color: 0x9c988c }), { s: 10 }));
      { // głazy i betonowe bryły po zewnętrznej stronie falochronów
        const M = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let r = 1; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
        for (const p of D.fal) kawalki(p, (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); if (l < 9) return; for (let s = 2; s < l; s += 5) { const nx = (z1 - z0) / l, nz = -(x1 - x0) / l, o = L() * 3 + 0.5, k = 1 + L() * 1.3; M.push(m.compose(new THREE.Vector3(x0 + (x1 - x0) * s / l + nx * o, -1.2 + L() * 0.9, z0 + (z1 - z0) * s / l + nz * o), q.setFromEuler(e.set(L() * 6, L() * 6, L() * 6)), new THREE.Vector3(k * 1.3, k, k)).clone()); } });
        const g = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.1, 0), new THREE.MeshLambertMaterial({ color: 0x77736a, flatShading: true }), M.length); M.forEach((x, i) => g.setMatrixAt(i, x)); g.frustumCulled = false; G.add(g); }
      tlo(dodaj); const lodz = lodzie(G), drzewa = new Drzewa(G, D.drzewa); drobiazgi(G);
      const ozdoby = [];
      return {
        drzewa, lodzie: lodz, ozdoby,
        reset() { drzewa.reset(); lodz.reset(); for (const o of ozdoby) o.id = -1; },
        poBudowie(c) { ustawOzdoby(c, G, ozdoby); },
        powal(p, r, vx, vz) { lodz.tonie(p, r); return drzewa.powal(p.x, p.z, r, vx, vz); },
        update(dt, oko) { drzewa.update(dt, oko); lodz.update(dt); },
      };
    },
  };
}

// ---------- dalsza zabudowa miasta: proste bryły z oknami, poza zasięgiem walki ----------
function tlo(dodaj) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { c.fillStyle = '#d8d4ca'; c.fillRect(i * 64 + 10, j * 64 + 12, 44, 38); c.fillStyle = (i + j) % 2 ? '#3c4e60' : '#4c6276'; c.fillRect(i * 64 + 13, j * 64 + 15, 38, 32); c.fillStyle = '#d8d4ca'; c.fillRect(i * 64 + 30, j * 64 + 15, 3, 32); } c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, 60, 128, 4); c.fillRect(0, 124, 128, 4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const P = [], U = [], K = [], C = [0xe8dcc4, 0xd8ccb8, 0xdedad0, 0xe4cfae, 0xcfd6d6, 0xd9b9a0].map((h) => new THREE.Color(h)), DA = [0x9a4a36, 0x7a7670, 0x8a8a86].map((h) => new THREE.Color(h));
  D.tlo.forEach((b, n) => {
    const h = b[0], p = b.slice(2), k = C[n % 6], d = DA[b[1] ? 0 : 1 + n % 2]; let s = 0;
    kawalki(p, (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), u0 = s / 8, u1 = (s + Math.max(1, Math.round(l / 4)) * 4) / 8, v = Math.max(1, Math.round(h / 3.3)) / 2; s = u1 * 8; P.push(x0, 0, z0, x0, h, z0, x1, h, z1, x0, 0, z0, x1, h, z1, x1, 0, z1); U.push(u0, 0, u0, v, u1, v, u0, 0, u1, v, u1, 0); const f = 0.86 + 0.14 * Math.abs((x1 - x0) / (l || 1)); for (let i = 0; i < 6; i++) K.push(k.r * f, k.g * f, k.b * f); });
    const g = plasko(p, h).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i++) { P.push(g.getX(i), h, g.getZ(i)); U.push(0.02, 0.02); K.push(d.r, d.g, d.b); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
  dodaj(g, new THREE.MeshLambertMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide }));
}

// ---------- lampy, ławki, kosze plażowe, pale i schody mola ----------
function drobiazgi(G) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), J = new THREE.Vector3(1, 1, 1), M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const zbior = (geo, L, kol) => { const s = new THREE.InstancedMesh(geo, M, L.length); L.forEach(([x, y, z, k], i) => { s.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromEuler(e.set(0, k || 0, 0)), J)); if (kol) s.setColorAt(i, new THREE.Color(kol[i % kol.length])); }); s.frustumCulled = false; G.add(s); return s; };
  zbior(mergeGeometries([walec(0.09, 0.06, 5, 0, 2.5, 0, 0x3a4044, 4), klocek(0.9, 0.12, 0.3, 0.35, 5.02, 0, 0xd8d8d0)]), D.lampy.map(([x, z], i) => [x, 0, z, i * 1.7]));
  zbior(mergeGeometries([klocek(1.7, 0.08, 0.45, 0, 0.45, 0, 0x8a5a34), klocek(1.7, 0.4, 0.07, 0, 0.75, -0.22, 0x8a5a34), klocek(0.1, 0.45, 0.4, -0.7, 0.22, 0, 0x3a3e42), klocek(0.1, 0.45, 0.4, 0.7, 0.22, 0, 0x3a3e42)]), D.lawki.map(([x, z], i) => [x, 0, z, i * 0.9]));
  // kosze plażowe w luźnych rzędach (wiklina i pasiasty materiał), kilka parawanów
  const K = [], W = []; let r = 7; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let x = -440; x < 360; x += 7) for (let k = 0; k < 2; k++) { if (Math.abs(x + 190) < 9 || L() < 0.35) continue; const z = 256 + k * 9 + L() * 4, X = x + L() * 4; (L() < 0.75 ? K : W).push([X, plaza(X, z), z, (L() - 0.5) * 0.7]); }
  zbior(mergeGeometries([klocek(1.3, 0.62, 0.95, 0, 0.31, 0, 0xc49c5e), klocek(1.16, 0.1, 0.5, 0, 0.67, 0.2, 0xffffff), kolor(new THREE.CylinderGeometry(0.72, 0.72, 1.32, 5, 1, true, 1.9, 2.9).rotateZ(Math.PI / 2).rotateX(-0.5).translate(0, 0.95, 0.12).toNonIndexed(), 0xffffff), klocek(0.05, 0.75, 0.8, -0.64, 0.95, -0.1, 0xb48c50), klocek(0.05, 0.75, 0.8, 0.64, 0.95, -0.1, 0xb48c50)]), K, [0x9ac0e8, 0xffffff, 0xe89a8a, 0xf0dc90]);
  zbior(mergeGeometries([klocek(4, 0.95, 0.04, 0, 0.5, 0, 0xffffff), klocek(0.04, 0.95, 2.2, -2, 0.5, 1.1, 0xf4f4f4)]), W, [0x4a8ad0, 0xd05a4a, 0xe8c040, 0x5aaa6a]);
  // pale mola: zostają nawet po jego zburzeniu
  const pale = []; for (const b of D.bud) { if (b[0] !== 'molo') continue; const [, kat, x0, z0, nx, nz, , , h] = b, a = kat * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i++) { if (h.length > 1 && h[j * nx + i] === '0') continue; const lx = x0 + (i + (i % 2 ? 0.9 : 0.1)) * CW, lz = z0 + (j + 0.5) * CW; pale.push([lx * ca - lz * sa, 0, lx * sa + lz * ca]); } }
  zbior(walec(0.42, 0.42, 13, 0, -8.4, 0, 0x7a766a, 6), pale);
  // schody i brama wejściowa na molo
  const [, kat, x0, z0] = D.bud.find((b) => b[0] === 'molo' && b[5] > 40), a = kat * Math.PI / 180, lx = x0 + CW, w = (dz) => [lx * Math.cos(a) - (z0 + dz) * Math.sin(a), lx * Math.sin(a) + (z0 + dz) * Math.cos(a)], S = [];
  for (let i = 0; i < 7; i++) { const [x, z] = w(-0.35 - i * 0.55); S.push(klocek(8, 1.3 - i * 0.18, 0.6, x, (1.3 - i * 0.18) / 2, z, 0xb8b4a8, -a)); }
  const [bx, bz] = w(-5); for (const s of [-4.4, 4.4]) S.push(klocek(0.7, 5, 0.7, bx + s * Math.cos(a), 2.5, bz + s * Math.sin(a), 0xf0eee8, -a)); S.push(klocek(10, 0.9, 0.6, bx, 5, bz, 0x2a5a88, -a));
  const s = new THREE.Mesh(mergeGeometries(S), M); G.add(s);
}

// ---------- kutry i statek wycieczkowy przy nabrzeżu ----------
function lodzie(G) {
  const M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), L = [];
  const kadlub = (l, w, h, hex) => { const g = new THREE.BoxGeometry(w, h, l, 2, 2, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getZ(i) / (l / 2), y = p.getY(i) / h + 0.5, f = (u > 0 ? 1 - u ** 3 * 0.92 : 1 - u * u * 0.25) * (0.55 + 0.45 * y); p.setX(i, p.getX(i) * f); p.setY(i, p.getY(i) + (u > 0.2 ? (u - 0.2) ** 2 * h * 0.7 * y : 0)); } g.computeVertexNormals(); return kolor(g.toNonIndexed(), hex); };
  const kuter = (hex) => mergeGeometries([kadlub(17, 5, 3, hex), klocek(3.4, 2.8, 4, 0, 2.9, -3.6, 0xf2f0e8), klocek(3.5, 0.9, 4.1, 0, 3.4, -3.6, 0x2c3c4a), klocek(3.8, 0.2, 4.5, 0, 4.4, -3.6, 0xd8d4c8), walec(0.12, 0.08, 8, 0, 5.4, 1.5, 0xd8b050, 5), klocek(0.12, 0.12, 6, 0, 6.6, 4, 0xd8b050), klocek(2.6, 0.9, 2.4, 0, 1.8, 2.4, 0x7a6a4a)]);
  // statek wycieczkowy stylizowany na dawny żaglowiec
  const zaglowiec = () => { const g = [kadlub(34, 9, 5.5, 0x5a3420), klocek(8.2, 3.4, 7, 0, 4.4, -12.6, 0x6e4228), klocek(8.3, 0.5, 7.2, 0, 6.2, -12.6, 0xc89a40), klocek(7.4, 1.1, 0.3, 0, 4.6, -16.2, 0xf0d890), klocek(8.4, 0.4, 24, 0, 2.9, -1, 0x8a6440)]; for (const [z, h] of [[-9, 17], [1, 21], [10, 17]]) { g.push(walec(0.3, 0.16, h, 0, 2.5 + h / 2, z, 0x6a4a30, 6)); for (const [y, w] of [[0.5, 9.5], [0.78, 7]]) { g.push(walec(0.12, 0.12, w, 0, 2.5 + h * y, z, 0x5a3c26, 5, 1)); g.push(kolor(new THREE.PlaneGeometry(w * 0.92, h * 0.23, 4, 1).translate(0, 2.5 + h * (y - 0.12), z + 0.25).toNonIndexed(), 0xece4d0)); } } const b = kolor(new THREE.CylinderGeometry(0.1, 0.22, 9, 5).rotateX(1.15).translate(0, 5.4, 19).toNonIndexed(), 0x6a4a30); g.push(b); return mergeGeometries(g); };
  const stan = [[zaglowiec(), 374.5, 150, 0.0, 6], [kuter(0x2a5a88), 372, 98, 0.02, 3.2], [kuter(0xa83a2a), 373.5, 74, 0.02, 3.2], [kuter(0x2a6a4a), 377.5, 20, -0.1, 3.2], [kuter(0x2a5a88), 428, 96, 3.1, 3.2], [kuter(0xd8d8d0), 432, 60, 3.14, 3.2], [kuter(0xa86a2a), 443, -110, 3.05, 3.2]];
  for (const [g, x, z, ry, r] of stan) { const s = new THREE.Mesh(g, M); s.position.set(x, POZIOM + 0.9, z); s.rotation.y = ry; G.add(s); L.push({ s, x, z, ry, r, t: 0, ton: 0, k: Math.random() < 0.5 ? 1 : -1 }); }
  let zegar = 0;
  return {
    L, reset() { for (const l of L) l.ton = 0; },
    tonie(p, r) { for (const l of L) if (!l.ton && Math.hypot(p.x - l.x, p.z - l.z) < r + l.r) l.ton = 0.001; },
    update(dt) { zegar += dt; for (const l of L) { if (l.ton) l.ton = Math.min(1, l.ton + dt * 0.16); const u = l.ton * l.ton; l.s.position.y = POZIOM + 0.9 + Math.sin(zegar * 0.9 + l.x) * 0.12 * (1 - l.ton) - u * 6; l.s.rotation.set(Math.sin(zegar * 0.7 + l.z) * 0.012 + u * 0.35, l.ry, Math.sin(zegar * 0.8 + l.x) * 0.02 + u * 1.1 * l.k); } },
  };
}

// ---------- ozdoby przyczepione do konkretnych segmentów: laterna, korona fortu, napis hotelu ----------
let napisTex = null;
function ustawOzdoby(c, G, O) {
  const wstaw = (klucz, id, lok, zrob) => { let o = O.find((q) => q.klucz === klucz); if (!o) { o = { klucz, mesh: zrob() }; o.mesh.matrixAutoUpdate = false; G.add(o.mesh); O.push(o); } o.id = id; o.lok = lok; o.st0 = 0; o.mesh.visible = true; o.mesh.matrix.multiplyMatrices(c.chunkMatrix(id, new THREE.Matrix4()), lok); };
  const M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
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
  // Hotel Bałtyk: napis na krawędzi dachu od strony morza
  const bal = c.buildings.filter((b) => b.type === 'kurort' && b.ny === 9).sort((a, b) => b.n - a.n)[0];
  if (bal) {
    const wz = bal.nx >= bal.nz, ix = wz ? bal.nx >> 1 : bal.nx - 1, iz = wz ? bal.nz - 1 : bal.nz >> 1, id = c.idAt(bal, ix, bal.ny - 1, iz);
    if (id >= 0) wstaw('napis', id, T(0, CH / 2 + 1.9, CW / 2 - 0.4), () => {
      if (!napisTex) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const x = cv.getContext('2d'); x.font = 'bold 84px Georgia, serif'; x.textAlign = 'center'; x.fillStyle = '#1c4a86'; x.fillText('BAŁTYK', 256, 78); napisTex = new THREE.CanvasTexture(cv); napisTex.colorSpace = THREE.SRGBColorSpace; }
      return new THREE.Mesh(new THREE.PlaneGeometry(20, 3.75), new THREE.MeshBasicMaterial({ map: napisTex, alphaTest: 0.4, side: THREE.DoubleSide }));
    });
  }
}

