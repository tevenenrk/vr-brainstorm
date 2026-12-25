import { metal } from '../szczegol.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sklej } from '../usprawnienia.js';

// Modele statków (własne projekty). Przód: −Z, góra: +Y. Kolory w atrybucie wierzchołków.
const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
function tint(g, col) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d, x, y, z, col) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col);
const cyl = (r0, r1, L, x, y, z, col, seg = 12) => tint(new THREE.CylinderGeometry(r0, r1, L, seg).rotateX(Math.PI / 2).translate(x, y, z), col);
// prostopadłościan zwężający się wzdłuż Z (przekrój w0×h0 przy z0, w1×h1 przy z1)
function taper(w0, h0, w1, h1, z0, z1, x, y, col, dy1 = 0) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) + 0.5, w = w0 + (w1 - w0) * t, h = h0 + (h1 - h0) * t;
    p.setXYZ(i, x + p.getX(i) * w, y + p.getY(i) * h + dy1 * t, z0 + (z1 - z0) * t);
  }
  g.computeVertexNormals();
  return tint(g, col);
}
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// „drobnica” na kadłubie: małe bloki na powierzchni prostopadłościanu
function greebles(R, n, x0, x1, y, z0, z1, col, up = 1, size = 1, skip = null) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const w = (3 + R() * 10) * size, h = (2 + R() * 6) * size, d = (3 + R() * 14) * size;
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0), cm = col.map((c) => c * (0.8 + R() * 0.3));
    if (skip && Math.hypot(x - skip[0], z - skip[1]) < skip[2]) continue;
    out.push(box(w, h, d, x, y + up * h / 2, z, cm));
  }
  return out;
}
// reaktor — słaby punkt: kopuła z pierścieniem i świecącym rdzeniem na wierzchu kadłuba
const vcyl = (r0, r1, h, x, y, z, col, seg = 16) => tint(new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), col);
function reactorParts(x, y, z, col, dk) {
  // y — podstawa kopuły; rdzeń na wysokości y + 7.5
  const ring = tint(new THREE.TorusGeometry(4.4, 0.9, 8, 20).rotateX(Math.PI / 2).translate(x, y + 6.5, z), dk);
  return [vcyl(9, 11, 3, x, y + 1.5, z, col), vcyl(6.5, 8.5, 3.5, x, y + 4.5, z, dk), ring,
    ...[0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2 + Math.PI / 4; return box(1.4, 1.6, 1.4, x + Math.cos(a) * 5.5, y + 6.6, z + Math.sin(a) * 5.5, col); })];
}
function reactorCore(x, y, z, hex) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12), new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }));
  m.position.set(x, y + 7.6, z);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.add(halo);
  return m;
}
const HULL_MAT = metal(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { pl: [1.9, 0.48], brud: 0.8 });
// poszycie krążowników: płyty wielkości domu, a w nich rzędy oświetlonych okien; wrak — ten sam program graficzny, okopcony i bez świateł
const krazownik = (okna, o = {}) => metal(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o }), { pl: [21, 5.2, 1.3], okna, blysk: 0.4 });
const KADLUB = [krazownik('1.0, 0.86, 0.6'), krazownik('1.0, 0.5, 0.3')], WRAK = krazownik('0.02, 0.012, 0.01', { color: new THREE.Color(0.35, 0.33, 0.32) });
const glowMat = (hex) => new THREE.MeshBasicMaterial({ color: hex, toneMapped: false });

// ---------- krążownik strony A: „Aurora” (jasny, smukły, czerwone pasy) ----------
export function cruiserA() {
  const R = rng(11), W = C(0xc8ccd4), W2 = C(0xa8aeb8), RED = C(0xa83a2a), DK = C(0x3a3e46);
  const front = mergeGeometries([
    taper(110, 60, 26, 20, -110, -340, 0, 0, W, -6),
    taper(70, 6, 10, 4, -110, -330, 0, 32, RED),
    ...greebles(R, 40, -40, 40, 28, -120, -260, W2),
    ...greebles(R, 25, -40, 40, -28, -120, -240, W2, -1),
  ]);
  const mid = mergeGeometries([
    box(110, 60, 220, 0, 0, 0, W), box(126, 20, 200, 0, -8, 0, W2),
    box(4, 62, 220, -56, 0, 0, RED), box(4, 62, 220, 56, 0, 0, RED),
    ...greebles(R, 70, -50, 50, 30, -105, 105, W2, 1, 1, [0, 20, 16]), ...greebles(R, 40, -50, 50, -30, -105, 105, W2, -1, 1, [0, 0, 60]),
    ...reactorParts(0, 30, 20, W2, DK),
  ]);
  const rear = mergeGeometries([
    box(130, 70, 160, 0, 0, 190, W), box(40, 46, 60, 0, 52, 130, W2), box(56, 14, 30, 0, 78, 120, W),   // mostek
    cyl(20, 22, 24, -40, 0, 282, DK), cyl(20, 22, 24, 40, 0, 282, DK), cyl(26, 28, 26, 0, 0, 284, DK),
    ...greebles(R, 60, -60, 60, 35, 115, 265, W2), ...greebles(R, 30, -60, 60, -35, 115, 265, W2, -1),
  ]);
  const g = new THREE.Group();
  const parts = [front, mid, rear].map((geo) => { const m = new THREE.Mesh(geo, KADLUB[0]); g.add(m); return m; });
  // światła: okna mostka, silniki
  const lights = new THREE.Group(); g.add(lights);
  const win = glowMat(0xfff0c0);
  for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 0.5), win); m.position.set(-24 + k * 6, 80, 104.6); lights.add(m); }
  const eng = glowMat(0x7ac8ff);
  for (const [x, r] of [[-40, 18], [40, 18], [0, 24]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), eng); m.position.set(x, 0, 295.5); lights.add(m); }
  for (let k = 0; k < 40; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 0.4), win); const s = R() < 0.5 ? -1 : 1; m.position.set(s * 63.4, -10 + R() * 22, -95 + R() * 190); m.rotation.y = Math.PI / 2; lights.add(m); }
  sklej(lights); const core = reactorCore(0, 30, 20, 0x8ae0ff); lights.add(core);
  return {
    group: g, parts, lights, length: 640, core, reactor: [0, 37.6, 20], podY: -55,
    boxes: [[0, 0, -225, 70, 34, 115], [0, 2, 0, 63, 32, 110], [0, 5, 190, 65, 46, 105]],     // [cx, cy, cz, hx, hy, hz]
    turrets: [[-35, 32, -60], [35, 32, -60], [-35, 32, 60], [35, 32, 60], [0, 32, -150], [-40, -32, 40], [40, -32, 40], [-50, 37, 200], [50, 37, 200], [0, -36, 200]],
    battery: [[-25, 22, -200], [25, 22, -200]],
    engines: [[-40, 0, 300], [40, 0, 300], [0, 0, 300]],
  };
}

// ---------- krążownik strony B: „Morok” (ciemny kręgosłup z pierścieniami, rozwidlony dziób) ----------
export function cruiserB() {
  const R = rng(23), G = C(0x5e626a), G2 = C(0x464a52), RED = C(0x8a2a2a), DK = C(0x26282e);
  const front = mergeGeometries([
    box(22, 34, 190, -46, 0, -250, G), box(22, 34, 190, 46, 0, -250, G), box(110, 30, 40, 0, 0, -160, G2),
    box(6, 36, 150, -46, 0, -260, RED), box(6, 36, 150, 46, 0, -260, RED),
    cyl(30, 40, 60, 0, 0, -150, G2),
    ...greebles(R, 30, -55, 55, 15, -150, -330, G2),
  ]);
  const mid = mergeGeometries([
    cyl(40, 40, 300, 0, 0, 0, G, 16),
    ...[-90, 0, 90].map((z) => cyl(78, 78, 34, 0, 0, z, G2, 20)),
    ...[-90, 0, 90].map((z) => cyl(80, 80, 6, 0, 0, z, RED, 20)),
    box(30, 40, 120, 0, -60, 0, G2), box(34, 4, 124, 0, -78, 0, DK),                  // pylon hangaru
    ...greebles(R, 60, -30, 30, 38, -140, 140, G2, 1, 1, [0, -45, 16]), ...greebles(R, 40, -30, 30, -38, -140, 140, G2, -1, 1, [0, 0, 75]),
    ...reactorParts(0, 37, -45, G2, DK),
  ]);
  const rear = mergeGeometries([
    box(130, 86, 110, 0, 0, 200, G), box(16, 90, 70, 0, 80, 170, G2), box(40, 26, 40, 0, 128, 160, G),     // płetwa z mostkiem
    ...[[-36, -22], [36, -22], [-36, 22], [36, 22]].map(([x, y]) => cyl(18, 22, 30, x, y, 262, DK)),
    ...greebles(R, 50, -60, 60, 43, 150, 250, G2), ...greebles(R, 30, -60, 60, -43, 150, 250, G2, -1),
  ]);
  const g = new THREE.Group();
  const parts = [front, mid, rear].map((geo) => { const m = new THREE.Mesh(geo, KADLUB[1]); g.add(m); return m; });
  const lights = new THREE.Group(); g.add(lights);
  const win = glowMat(0xff8060), eng = glowMat(0xff5a3a);
  for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 0.5), win); m.position.set(-15 + k * 5, 132, 139.6); lights.add(m); }
  for (const [x, y] of [[-36, -22], [36, -22], [-36, 22], [36, 22]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(16, 18), eng); m.position.set(x, y, 277.5); lights.add(m); }
  for (let k = 0; k < 36; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.4), win); const a = R() * Math.PI * 2, z = [-90, 0, 90][(R() * 3) | 0]; m.position.set(Math.cos(a) * 78.6, Math.sin(a) * 78.6, z + (R() - 0.5) * 26); m.lookAt(0, 0, m.position.z); m.rotateY(Math.PI); lights.add(m); }
  sklej(lights); const core = reactorCore(0, 37, -45, 0xffa050); lights.add(core);
  return {
    group: g, parts, lights, length: 620, core, reactor: [0, 44.6, -45], podY: -105,
    boxes: [[0, 0, -250, 60, 20, 95], [0, 0, 0, 40, 40, 150], [0, 0, -90, 78, 78, 17], [0, 0, 0, 78, 78, 17], [0, 0, 90, 78, 78, 17], [0, 10, 200, 66, 60, 60], [0, -60, 0, 15, 20, 60]],
    turrets: [[0, 80, -90], [0, 80, 90], [0, -80, 90], [-80, 0, -90], [80, 0, -90], [-80, 0, 90], [80, 0, 90], [0, 80, 0], [-46, 19, -280], [46, 19, -280]],
    battery: [[-46, 0, -345], [46, 0, -345]],
    engines: [[-36, -22, 280], [36, -22, 280], [-36, 22, 280], [36, 22, 280]],
  };
}

// wieżyczka (podstawa + lufy) — instancje
export function turretGeo() {
  const DK = C(0x50545c), DK2 = C(0x2e3036);
  return mergeGeometries([cyl(6, 7, 4, 0, 0, 0, DK, 10).rotateX(Math.PI / 2), box(9, 5, 9, 0, 4, 0, DK), box(1.4, 1.4, 12, -2, 5, -8, DK2), box(1.4, 1.4, 12, 2, 5, -8, DK2)]);
}

// ---------- myśliwce ----------
// A „Jaskółka”: jasny kadłub, skrzydła skośne do przodu, działka na końcach skrzydeł
export function fighterAGeo(noCanopy) {
  const W = C(0xe0e2e6), RED = C(0xb03a2a), DK = C(0x2a2c32), G2 = C(0x9aa0a8);
  const wing = (s) => { const g = new THREE.BoxGeometry(5.2, 0.25, 2.2); g.translate(s * 2.6, 0, 0); g.rotateY(s * -0.32); g.translate(0, 0, 1.4); return tint(g, W); };
  return mergeGeometries([
    taper(1.6, 1.3, 0.35, 0.3, 1.5, -5.8, 0, 0, W), box(1.8, 1.4, 3.2, 0, 0, 3, W), ...(noCanopy ? [] : [box(0.9, 0.55, 1.6, 0, 0.75, -0.8, DK)]),
    wing(-1), wing(1), box(4.4, 0.27, 0.5, 0, 0, 1.6, RED),
    cyl(0.18, 0.18, 3.4, -5.3, 0, -0.6, G2, 6), cyl(0.18, 0.18, 3.4, 5.3, 0, -0.6, G2, 6),
    cyl(0.55, 0.6, 2.6, -1.3, 0, 4.2, G2, 8), cyl(0.55, 0.6, 2.6, 1.3, 0, 4.2, G2, 8),
    box(0.15, 1.4, 1.6, 0, 1.0, 3.8, RED),
  ]);
}
// B „Kosa”: ciemna delta z płetwą, działka pod nosem
export function fighterBGeo(noCanopy) {
  const G = C(0x5a5e66), DK = C(0x24262c), GR = C(0x3a7a3a);
  const sh = new THREE.Shape(); sh.moveTo(0, -5.5); sh.lineTo(5, 3); sh.lineTo(3.6, 4); sh.lineTo(0, 3); sh.lineTo(-3.6, 4); sh.lineTo(-5, 3); sh.closePath();
  const delta = tint(new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.18, 0), G);
  return mergeGeometries([
    delta, taper(1.4, 1.3, 0.4, 0.4, 3.6, -5.8, 0, 0.2, G), ...(noCanopy ? [] : [box(0.8, 0.5, 1.8, 0, 0.8, -1.2, DK)]),
    box(0.25, 2.2, 3, 0, 1.4, 2.6, G), box(0.3, 0.3, 2.4, 0, 2.4, 3, GR),
    cyl(0.16, 0.16, 2.2, -0.8, -0.55, -4.4, DK, 6), cyl(0.16, 0.16, 2.2, 0.8, -0.55, -4.4, DK, 6),
    cyl(0.5, 0.55, 1.4, 0, 0.2, 4, DK, 8), cyl(0.38, 0.42, 1.2, -1.2, 0.15, 3.8, DK, 8), cyl(0.38, 0.42, 1.2, 1.2, 0.15, 3.8, DK, 8),
    box(3.2, 0.37, 0.3, 0, 0.2, 2.8, GR),
  ]);
}
export const FIGHTER = [
  { name: 'Jaskółka', guns: [[-5.3, 0, -2.4], [5.3, 0, -2.4]], engines: [[-1.3, 0, 5.6], [1.3, 0, 5.6]], glow: 0x8ad0ff, eye: [0, 0.95, -0.9] },
  { name: 'Kosa', guns: [[-0.8, -0.55, -5.6], [0.8, -0.55, -5.6]], engines: [[0, 0.2, 4.8], [-1.2, 0.15, 4.5], [1.2, 0.15, 4.5]], glow: 0xff7050, eye: [0, 1.0, -1.3] },
];
export { HULL_MAT, WRAK, glowMat, tint, box, cyl, vcyl, taper, C, rng, greebles };
