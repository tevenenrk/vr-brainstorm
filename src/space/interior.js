import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, box, C, HULL_MAT, rng, greebles, fighterAGeo, fighterBGeo } from './models.js';

// Moduł hangaru pod kadłubem krążownika (układ „wnętrza”: początek w środku podłogi hangaru, przód −Z).
// Hangar 90×22×70 m otwarty z przodu (pole siłowe), z tyłu drzwi → korytarz → centrum dowodzenia.
export const HG = { x: 45, h: 22, z0: -35, z1: 35 };
// obszary do chodzenia [x0, x1, z0, z1, wysokość]
export const RECTS = [
  [-45, 45, -34.2, 35, 22],      // hangar (pole siłowe zatrzymuje ludzi)
  [-2.5, 2.5, 33, 79, 4],        // przejście + korytarz + drzwi centrum
  [-12, 12, 77, 95, 7],          // centrum dowodzenia
];
export const BUTTON = new THREE.Vector3(0, 1.15, 91.6);
export const SPOTS = [[0, 4], [-14, 4], [14, 4], [-28, 4], [28, 4], [-7, 24], [7, 24], [-21, 24], [21, 24]];
export const PARK_Y = 2.2;

// przeszkody na podłodze (stół, pulpity, piedestał, stanowiska): [x0, x1, z0, z1]
export const OBST = [[-3.6, 3.6, 83.4, 86.6], [-12, -9.75, 79, 93], [9.75, 12, 79, 93], [-0.55, 0.55, 91.05, 92.15],
  ...[-30, -18, -6, 6, 18, 30].map((x) => [x - 3, x + 3, 32, 35])];
export function walkable(x, z, r = 0.3, obst = true) {
  let ok = false;
  for (const R of RECTS) if (x >= R[0] + r && x <= R[1] - r && z >= R[2] + r && z <= R[3] - r) { ok = true; break; }
  if (ok && obst) for (const O of OBST) if (x > O[0] - r && x < O[1] + r && z > O[2] - r && z < O[3] + r) return false;
  return ok;
}
export function heightAt(x, z) {
  let h = 0;
  for (const R of RECTS) if (x >= R[0] && x <= R[1] && z >= R[2] && z <= R[3]) h = Math.max(h, R[4]);
  return h;
}
export const roomOf = (z) => (z < 35 ? 0 : z < 77 ? 1 : 2);
// następny punkt drogi z (fx,fz) do (tx,tz) — pomieszczenia leżą w linii: hangar — korytarz — centrum
export function navTarget(fx, fz, tx, tz, out) {
  const a = roomOf(fz), b = roomOf(tz);
  if (a === 2 && b === 2) {
    // obejście stołu w centrum dowodzenia
    let cross = false;
    for (let i = 1; i < 12 && !cross; i++) { const u = i / 12, x = fx + (tx - fx) * u, z = fz + (tz - fz) * u; cross = Math.abs(x) < 4.1 && z > 82.9 && z < 87.1; }
    if (cross) { const sx = fx + tx >= 0 ? 4.7 : -4.7; return Math.abs(fx) < 4.3 ? out.set(sx, 0, fz) : out.set(sx, 0, tz); }
  }
  if (a === b) return out.set(tx, 0, tz);
  if (a === 0) return Math.abs(fx) > 1.2 || fz < 31 ? out.set(0, 0, 32) : out.set(0, 0, 37);
  if (a === 1) return b > a ? out.set(0, 0, 80) : out.set(0, 0, 32);
  return Math.abs(fx) > 1.2 || fz > 80 ? out.set(0, 0, 80) : out.set(0, 0, 74);
}
export function los(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.5);
  for (let i = 1; i < n; i++) { const t = i / n; if (!walkable(ax + dx * t, az + dz * t, 0, false)) return false; }
  return true;
}

// ---------- tekstury ----------
const texCache = {};
function canvasTex(key, draw, rep = true) {
  if (texCache[key]) return texCache[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4;
  return (texCache[key] = t);
}
const PAL = [
  { floor: '#7a8088', line: '#9aa2ac', wall: '#b9bec6', seam: '#8d939c', ceil: '#4a4f57', light: 0xe4eeff, acc: '#b03a2a', hull: 0xb8bcc4, hull2: 0x9aa0aa, accent: 0xa83a2a, con: 0x2c3038 },
  { floor: '#34373d', line: '#4a4e56', wall: '#4e525a', seam: '#383b42', ceil: '#24262b', light: 0xffd6b0, acc: '#3a8a3a', hull: 0x50545c, hull2: 0x3e4249, accent: 0x3a7a3a, con: 0x1c1e22 },
];
function floorTex(side) {
  const P = PAL[side];
  return canvasTex('floor' + side, (c) => {
    c.fillStyle = P.floor; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; c.fillRect(Math.random() * 256, Math.random() * 256, 6, 6); }
    c.strokeStyle = P.line; c.lineWidth = 4; c.strokeRect(2, 2, 252, 252);
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(128, 0); c.lineTo(128, 256); c.moveTo(0, 128); c.lineTo(256, 128); c.stroke();
    c.fillStyle = P.line; for (const [x, y] of [[20, 20], [236, 20], [20, 236], [236, 236]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
  });
}
function wallTex(side) {
  const P = PAL[side];
  return canvasTex('wall' + side, (c) => {
    c.fillStyle = P.wall; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = P.seam; c.lineWidth = 5; c.strokeRect(2, 2, 252, 252);
    c.lineWidth = 2; c.strokeRect(24, 24, 208, 90); c.strokeRect(24, 140, 98, 92); c.strokeRect(134, 140, 98, 92);
    c.fillStyle = P.acc; c.fillRect(0, 120, 256, 8);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(30, 30, 196, 20);
  });
}
function ceilTex(side) {
  const P = PAL[side];
  return canvasTex('ceil' + side, (c) => {
    c.fillStyle = P.ceil; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 6; c.strokeRect(3, 3, 250, 250);
    c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 2; for (let k = 32; k < 256; k += 64) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.stroke(); }
  });
}
function signTex(side) {
  return canvasTex('sign' + side, (c) => {
    c.fillStyle = '#0a1018'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = side ? '#ff9a50' : '#8ad8ff'; c.font = 'bold 30px system-ui'; c.textAlign = 'center';
    c.fillText('CENTRUM', 128, 60); c.fillText('DOWODZENIA', 128, 96);
    c.strokeStyle = c.fillStyle; c.lineWidth = 3; c.beginPath(); c.moveTo(128, 120); c.lineTo(128, 220); c.moveTo(98, 190); c.lineTo(128, 220); c.lineTo(158, 190); c.stroke();
  }, false);
}
function screenTex(side) {
  return canvasTex('screen' + side, (c) => {
    c.fillStyle = '#04080c'; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = side ? '#ff8a40' : '#5ad0ff'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(128, 128, 100, 36, 0, 0, 7); c.stroke();
    c.strokeRect(70, 110, 120, 36); c.beginPath(); c.arc(128, 128, 8, 0, 7); c.stroke();
    c.font = '18px monospace'; c.fillStyle = c.strokeStyle; c.fillText('REAKTOR: OK', 20, 30); c.fillText('OSŁONY: 87%', 20, 236);
  }, false);
}

// prostokąt w przestrzeni: początek o, kierunki u (szerokość) i v (wysokość); UV w metrach / 4
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function rect(o, u, v, w, h, uvs = 4) {
  const p = [o.clone(), o.clone().addScaledVector(u, w), o.clone().addScaledVector(u, w).addScaledVector(v, h), o.clone().addScaledVector(v, h)];
  const n = _a.crossVectors(u, v).normalize();
  const g = new THREE.BufferGeometry();
  const idx = [0, 1, 2, 0, 2, 3], pos = [], nor = [], uv = [], U = [[0, 0], [w, 0], [w, h], [0, h]];
  for (const i of idx) { pos.push(p[i].x, p[i].y, p[i].z); nor.push(n.x, n.y, n.z); uv.push(U[i][0] / uvs, U[i][1] / uvs); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// ściana pionowa od (x0,z0) do (x1,z1), front w stronę punktu (ix, iz)
function wall(x0, z0, x1, z1, y0, y1, ix, iz) {
  let a = V3(x0, y0, z0), b = V3(x1, y0, z1);
  const u = b.clone().sub(a).normalize(), n = _b.crossVectors(u, V3(0, 1, 0));
  if (n.x * (ix - x0) + n.z * (iz - z0) < 0) { [a, b] = [b, a]; }
  const uu = b.clone().sub(a), L = uu.length();
  return rect(a, uu.normalize(), V3(0, 1, 0), L, y1 - y0);
}
const floorQ = (x0, x1, z0, z1, y) => rect(V3(x0, y, z1), V3(1, 0, 0), V3(0, 0, -1), x1 - x0, z1 - z0);
const ceilQ = (x0, x1, z0, z1, y) => rect(V3(x0, y, z0), V3(1, 0, 0), V3(0, 0, 1), x1 - x0, z1 - z0);
// prostopadłościan z zakresów
const slab = (x0, x1, y0, y1, z0, z1, col) => box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, col);
const solid = (x0, x1, y0, y1, z0, z1) => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];

const decorGeo = [null, null];

export function buildInterior(side) {
  const P = PAL[side], g = new THREE.Group();
  const H = C(P.hull), H2 = C(P.hull2), ACC = C(P.accent), DK = C(0x2a2c32);
  const R = rng(77 + side);
  // ---------- kadłub modułu (z zewnątrz) ----------
  const shellG = mergeGeometries([
    // hangar
    slab(-48, 48, -3, 0, -35, 38, H), slab(-48, 48, 22, 25, -35, 38, H),
    slab(-48, -45, 0, 22, -35, 38, H), slab(45, 48, 0, 22, -35, 38, H),
    slab(-45, -2.5, 0, 22, 35, 38, H2), slab(2.5, 45, 0, 22, 35, 38, H2), slab(-2.5, 2.5, 4, 22, 35, 38, H2),
    // obramowanie wlotu
    slab(-49, 49, -4, -1, -37, -35, ACC), slab(-49, 49, 23, 26, -37, -35, ACC), slab(-49, -46, -1, 23, -37, -35, ACC), slab(46, 49, -1, 23, -37, -35, ACC),
    // korytarz
    slab(-4.5, 4.5, -2, 0, 38, 75, H2), slab(-4.5, 4.5, 4, 6, 38, 75, H2), slab(-4.5, -2.5, 0, 4, 38, 75, H2), slab(2.5, 4.5, 0, 4, 38, 75, H2),
    // centrum dowodzenia
    slab(-14, 14, -2, 0, 75, 97, H), slab(-14, 14, 7, 9, 75, 97, H), slab(-14, -12, 0, 7, 75, 97, H), slab(12, 14, 0, 7, 75, 97, H),
    slab(-12, -2.5, 0, 7, 75, 77, H), slab(2.5, 12, 0, 7, 75, 77, H), slab(-2.5, 2.5, 4, 7, 75, 77, H), slab(-12, 12, 0, 7, 95, 97, H),
    // drobnica na spodzie i bokach
    ...greebles(R, 26, -44, 44, -3, -30, 34, H2, -1, 0.5),
    ...greebles(R, 10, -12, 12, -2, 78, 95, H2, -1, 0.4),
  ]);
  const shell = new THREE.Mesh(shellG, HULL_MAT); g.add(shell);
  // kolizje (świat kosmiczny): ściany hangaru + korytarz i centrum jako bryły
  const boxes = [
    solid(-48, 48, -3, 0, -35, 38), solid(-48, 48, 22, 25, -35, 38), solid(-48, -45, 0, 22, -35, 38), solid(45, 48, 0, 22, -35, 38),
    solid(-45, 45, 0, 22, 35, 38), solid(-4.5, 4.5, -2, 6, 38, 75), solid(-14, 14, -2, 9, 75, 97),
  ];
  // ---------- wnętrze (bez cieniowania — oświetlenie „wypalone” w kolorach) ----------
  const basic = (map, tint = 0xffffff) => new THREE.MeshBasicMaterial({ map, color: tint });
  const floor = new THREE.Mesh(mergeGeometries([floorQ(-45, 45, -35, 35, 0.01), floorQ(-2.5, 2.5, 35, 77, 0.01), floorQ(-12, 12, 77, 95, 0.01)]), basic(floorTex(side)));
  const ceil = new THREE.Mesh(mergeGeometries([ceilQ(-45, 45, -35, 35, 21.98), ceilQ(-2.5, 2.5, 35, 77, 3.98), ceilQ(-12, 12, 77, 95, 6.98)]), basic(ceilTex(side)));
  const walls = new THREE.Mesh(mergeGeometries([
    wall(-44.98, -35, -44.98, 35, 0, 22, 0, 0), wall(44.98, -35, 44.98, 35, 0, 22, 0, 0),
    wall(-45, 34.98, -2.5, 34.98, 0, 22, 0, 0), wall(2.5, 34.98, 45, 34.98, 0, 22, 0, 0), wall(-2.5, 34.98, 2.5, 34.98, 4, 22, 0, 0),
    wall(-2.48, 35, -2.48, 77, 0, 4, 0, 50), wall(2.48, 35, 2.48, 77, 0, 4, 0, 50),
    wall(-11.98, 77, -11.98, 95, 0, 7, 0, 85), wall(11.98, 77, 11.98, 95, 0, 7, 0, 85), wall(-12, 94.98, 12, 94.98, 0, 7, 0, 85),
    wall(-12, 77.02, -2.5, 77.02, 0, 7, 0, 85), wall(2.5, 77.02, 12, 77.02, 0, 7, 0, 85), wall(-2.5, 77.02, 2.5, 77.02, 4, 7, 0, 85),
  ]), basic(wallTex(side), side ? 0xb8b8b8 : 0xd8d8d8));
  g.add(floor, ceil, walls);
  // światła (pasy) — materiał wspólny, w czasie alarmu robi się czerwony
  const lightMat = new THREE.MeshBasicMaterial({ color: P.light, toneMapped: false });
  const lg = [];
  for (const x of [-32, -16, 0, 16, 32]) lg.push(box(1.4, 0.3, 64, x, 21.8, 0, [1, 1, 1]));
  for (const x of [-44.7, 44.7]) lg.push(box(0.3, 0.6, 66, x, 9, 0, [1, 1, 1]));
  lg.push(box(0.6, 0.12, 40, 0, 3.9, 56, [1, 1, 1]));
  for (const z of [80, 86, 92]) lg.push(box(18, 0.15, 0.6, 0, 6.9, z, [1, 1, 1]));
  lg.push(box(5.2, 0.3, 0.3, 0, 4.2, 34.9, [1, 1, 1]), box(5.2, 0.3, 0.3, 0, 4.2, 77.1, [1, 1, 1]));     // nad drzwiami
  const lights = new THREE.Mesh(mergeGeometries(lg), lightMat); g.add(lights);
  // oznaczenia lądowisk
  const padMat = new THREE.MeshBasicMaterial({ color: side ? 0x5a8a4a : 0xd8b040, toneMapped: false });
  const pads = new THREE.Mesh(mergeGeometries(SPOTS.map(([x, z]) => new THREE.RingGeometry(5.6, 6.1, 32).rotateX(-Math.PI / 2).translate(x, 0.03, z))), padMat); g.add(pads);
  // skrzynie, beczki, konsole (kolory wierzchołków, bez światła)
  const props = [];
  for (let k = 0; k < 14; k++) { const s = 1.2 + R() * 1.4, x = (R() < 0.5 ? -1 : 1) * (38 + R() * 5), z = -30 + R() * 62; props.push(box(s, s, s, x, s / 2, z, C(side ? 0x4a4a3a : 0x8a7a5a).map((c) => c * (0.7 + R() * 0.4)))); }
  for (let k = 0; k < 6; k++) props.push(box(6, 3, 2, -30 + k * 12, 1.5, 33, C(P.con)));                // stanowiska przy tylnej ścianie
  // centrum dowodzenia: pulpity wokół ścian, stół, piedestał z przyciskiem
  for (const x of [-10.6, 10.6]) for (const z of [81, 86, 91]) props.push(box(1.6, 1.0, 3.6, x, 0.5, z, C(P.con)), box(0.3, 0.9, 3.4, x + (x < 0 ? -0.6 : 0.6), 1.45, z, C(0x111318)));
  props.push(box(7, 0.9, 3, 0, 0.45, 85, C(P.con)), box(7.2, 0.1, 3.2, 0, 0.95, 85, C(0x0a0c10)));
  props.push(tint(new THREE.CylinderGeometry(0.35, 0.5, 1.05, 12).translate(BUTTON.x, 0.52, BUTTON.z), C(0x30333a)));
  const propMesh = new THREE.Mesh(mergeGeometries(props), new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(propMesh);
  // ekrany i napis
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.2), new THREE.MeshBasicMaterial({ map: screenTex(side), toneMapped: false }));
  scr.position.set(0, 3.8, 94.9); scr.rotation.y = Math.PI; g.add(scr);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: signTex(side), toneMapped: false }));
  sign.position.set(0, 7.5, 34.9); sign.rotation.y = Math.PI; g.add(sign);
  // hologram krążownika nad stołem
  const holo = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 1), new THREE.MeshBasicMaterial({ color: side ? 0xff9a50 : 0x6ad8ff, wireframe: true, transparent: true, opacity: 0.6, toneMapped: false }));
  holo.position.set(0, 1.9, 85); g.add(holo);
  // czerwony przycisk autodestrukcji
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 16), new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false }));
  button.position.copy(BUTTON); g.add(button);
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), new THREE.MeshBasicMaterial({ color: 0xffe040, toneMapped: false }));
  cover.position.set(BUTTON.x, BUTTON.y - 0.05, BUTTON.z); g.add(cover);
  // pole siłowe
  const ff = new THREE.Mesh(new THREE.PlaneGeometry(90, 22), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, col: { value: new THREE.Color(side ? 0x60ff90 : 0x60b0ff) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform vec3 col; varying vec2 vUv;
      void main(){ vec2 p = vUv * vec2(90.0, 22.0);
        float scan = pow(0.5 + 0.5 * sin(p.y * 2.2 - t * 3.0), 12.0) * 0.5;
        float hex = abs(sin(p.x * 1.3 + sin(p.y * 1.1 + t) * 0.6) * sin(p.y * 1.5 - t * 0.7));
        float edge = smoothstep(0.08, 0.0, min(min(vUv.x, 1.0 - vUv.x) * 4.0, min(vUv.y, 1.0 - vUv.y)));
        float a = 0.05 + 0.06 * smoothstep(0.85, 1.0, hex) + scan * 0.25 + edge * 0.5;
        gl_FragColor = vec4(col * a, 1.0); }`,
  }));
  ff.position.set(0, 11, -35); g.add(ff);
  // dwa zaparkowane myśliwce dla ozdoby
  if (!decorGeo[side]) decorGeo[side] = side ? fighterBGeo() : fighterAGeo();
  for (const x of [-37, 37]) { const m = new THREE.Mesh(decorGeo[side], HULL_MAT); m.position.set(x, PARK_Y, 28); g.add(m); }
  return { group: g, shell, boxes, ff, lightMat, baseLight: new THREE.Color(P.light), button, holo };
}
