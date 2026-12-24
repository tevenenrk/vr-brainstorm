import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HULL_MAT } from './models.js';
import { POD } from './interior.js';

// kształty wspólne dla wszystkich łodzi (kolejne łodzie nie zajmują dodatkowej pamięci)
const GEO = {
  lampy: new THREE.BoxGeometry(0.25, 0.06, 9).translate(0, 3.1, -5), drzwi: new THREE.PlaneGeometry(3.9, 3.15).translate(0, 1.575, -9.9), lampka: new THREE.BoxGeometry(1.2, 0.12, 0.04).translate(0, 2.6, -9.86),
  dziob: new THREE.CircleGeometry(2.32, 14).rotateY(Math.PI).translate(0, 1.6, -10.1), plomien: new THREE.ConeGeometry(1.5, 7, 12, 1, true).rotateX(Math.PI / 2).translate(0, 1.6, 8),
};

// Łódź desantowa („kleszcz”): pancerny walec z odnóżami, które wgryzają się w burtę krążownika.
// Układ łodzi: początek w środku podłogi przy tylnej ścianie kabiny, przód (drzwi) w stronę −Z.
// Kabina: x ±1.95, y 0..3.15, z −10..0 — po wbiciu pokrywa się z „kabiną k” w siatce pokładu.
const col = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const LOOKS = [
  { hull: 0xb8bcc4, hull2: 0x8a9098, acc: 0xa83a2a, leg: 0x50545c, glow: 0x7ac8ff, cab: 0x8a9098, cab2: 0x5a6068, seat: 0x3a5a7a, lamp: 0xffe0b0, armor: 0xe8c890, saber: 0x9ab8e8, helm: 0xf2f2f2, visor: 0xff5040, legs: 0xaab0b8 },
  { hull: 0x50545c, hull2: 0x3a3e46, acc: 0x3a7a3a, leg: 0x2a2c32, glow: 0xff5a3a, cab: 0x4a4e56, cab2: 0x2e3238, seat: 0x5a3a2a, lamp: 0xff9a6a, armor: 0x6a5a3a, saber: 0x6a3a3a, helm: 0x23262b, visor: 0x50ff70, legs: 0x2a2d33 },
];
const cache = {};
// kadłub z zewnątrz (Lambert)
function exteriorGeo(side) {
  const L = LOOKS[side], H = col(L.hull), H2 = col(L.hull2), A = col(L.acc), G = col(L.leg);
  const parts = [];
  // walce bez denek tam, gdzie w środku jest kabina (denka byłoby widać od środka)
  const cylZ = (r0, r1, len, z, c, seg = 14, open = false) => paint(new THREE.CylinderGeometry(r1, r0, len, seg, 1, open).rotateX(Math.PI / 2).translate(0, 1.6, z), c);
  parts.push(cylZ(2.75, 2.75, 9.6, -3.2, H, 14, true));         // korpus (z −8 .. 1.6)
  parts.push(cylZ(2.3, 2.75, 2.1, -9.05, H2, 14, true));        // kołnierz wchodzący w burtę
  parts.push(cylZ(2.95, 2.95, 0.7, -7.6, A, 14, true));         // pierścienie
  parts.push(cylZ(2.95, 2.95, 0.5, -1.0, A, 14, true));
  // czołowe obrzeże między pierścieniem a korpusem
  parts.push(paint(new THREE.RingGeometry(2.75, 2.95, 14).rotateY(Math.PI).translate(0, 1.6, -7.95), A));
  parts.push(cylZ(2.7, 2.2, 1.6, 2.4, H2));                     // tył
  parts.push(cylZ(1.6, 2.1, 1.4, 3.8, G));                      // dysza
  // grzbiet i płetwy
  parts.push(paint(new THREE.BoxGeometry(1.2, 0.8, 7).translate(0, 4.6, -2.5), H2));
  for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.3, 1.6, 2.4).translate(s * 2.9, 1.6, 1.8), H2));
  // odnóża kleszcza: 6 sztuk, wygięte do przodu, końce opierają się o burtę (z = −8.1)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6, cx = Math.cos(a), cy = Math.sin(a);
    const P0 = new THREE.Vector3(cx * 2.6, 1.6 + cy * 2.6, -3), P1 = new THREE.Vector3(cx * 5.2, 1.6 + cy * 5.2, -5.2), P2 = new THREE.Vector3(cx * 4.4, 1.6 + cy * 4.4, -8.1);
    for (const [p, q, r] of [[P0, P1, 0.5], [P1, P2, 0.38]]) {
      const len = p.distanceTo(q), g = new THREE.CylinderGeometry(r * 0.8, r, len, 6).translate(0, len / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())));
      parts.push(paint(g.translate(p.x, p.y, p.z), G));
    }
    parts.push(paint(new THREE.ConeGeometry(0.45, 0.9, 6).rotateX(-Math.PI / 2).translate(P2.x, P2.y, P2.z - 0.2), A));
  }
  const g = mergeGeometries(parts.map((p) => { if (!p.attributes.normal) p.computeVertexNormals(); return p; }));
  return g;
}
// kabina od środka (bez cieniowania)
function cabinGeo(side) {
  const L = LOOKS[side], C1 = col(L.cab), C2 = col(L.cab2), S = col(L.seat), D = col(0x15171b);
  const X = 1.95, Y = 3.15, parts = [];
  // płaszczyzna od środka: zwrócona do wnętrza
  const quad = (w, h, m, c) => paint(new THREE.PlaneGeometry(w, h).applyMatrix4(m), c);
  const M = (rx, ry, x, y, z) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z);
  parts.push(quad(2 * X, 10, M(-Math.PI / 2, 0, 0, 0.01, -5), C2));                // podłoga
  parts.push(quad(2 * X, 10, M(Math.PI / 2, 0, 0, Y, -5), C2));                    // sufit
  parts.push(quad(10, Y, M(0, Math.PI / 2, -X, Y / 2, -5), C1));                   // lewa ściana
  parts.push(quad(10, Y, M(0, -Math.PI / 2, X, Y / 2, -5), C1));                   // prawa
  parts.push(quad(2 * X, Y, M(0, Math.PI, 0, Y / 2, -0.02), C2));                  // tył
  // żebra wzmacniające i ławki wzdłuż burt
  for (let z = -9; z <= -1; z += 2) { parts.push(paint(new THREE.BoxGeometry(0.12, Y, 0.25).translate(-X + 0.06, Y / 2, z), D), paint(new THREE.BoxGeometry(0.12, Y, 0.25).translate(X - 0.06, Y / 2, z), D), paint(new THREE.BoxGeometry(2 * X, 0.12, 0.25).translate(0, Y - 0.06, z), D)); }
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.BoxGeometry(0.55, 0.45, 9.2).translate(s * (X - 0.3), 0.225, -5), S));
    parts.push(paint(new THREE.BoxGeometry(0.1, 0.9, 9.2).translate(s * (X - 0.08), 1.0, -5), S));
    // uchwyty pod sufitem
    parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 9.4, 5).rotateX(Math.PI / 2).translate(s * 0.9, Y - 0.35, -5), D));
  }
  // rama drzwi
  parts.push(paint(new THREE.BoxGeometry(2 * X, 0.3, 0.3).translate(0, Y - 0.15, -9.85), D));
  for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.3, Y, 0.3).translate(s * (X - 0.15), Y / 2, -9.85), D));
  return mergeGeometries(parts.map((p) => { if (p.attributes.normal) p.deleteAttribute('normal'); return p; }));
}
// siedzący żołnierze (widoczni w czasie lotu); skip — wolne miejsce dla gracza
function crewGeo(side, skip) {
  const L = LOOKS[side], parts = [];
  for (let i = 0; i < 20; i++) {
    if (i === skip) continue;
    const s = i < 10 ? -1 : 1, z = -9.1 + (i % 10) * 0.9, x = s * (1.95 - 0.55);
    const saber = i % 3 === 1;
    const B = (w, h, d, px, py, pz, c) => parts.push(paint(new THREE.BoxGeometry(w, h, d).translate(x + s * px, py, z + pz), col(c)));
    B(0.26, 0.6, 0.44, 0, 0.95 + 0.17, 0, saber ? L.saber : L.armor);            // tułów (bokiem do osi kabiny)
    parts.push(paint(new THREE.SphereGeometry(0.15, 8, 6).translate(x, 1.62 + 0.02, z), col(L.helm)));
    B(0.06, 0.06, 0.22, -0.13, 1.64, 0, L.visor);
    B(0.5, 0.16, 0.16, -0.22, 0.5, -0.11, L.legs); B(0.5, 0.16, 0.16, -0.22, 0.5, 0.11, L.legs);   // uda
    B(0.16, 0.5, 0.16, -0.45, 0.25, -0.11, L.legs); B(0.16, 0.5, 0.16, -0.45, 0.25, 0.11, L.legs); // łydki
    B(0.4, 0.1, 0.1, -0.2, 1.05, 0.25, L.armor);
  }
  return mergeGeometries(parts.map((p) => { if (p.attributes.normal) p.deleteAttribute('normal'); return p; }));
}
// miejsce gracza w kabinie (siedzi przodem do osi kabiny)
export function seatOf(i) { const s = i < 10 ? -1 : 1; return { x: s * (1.95 - 0.55), z: -9.1 + (i % 10) * 0.9, yaw: s < 0 ? -Math.PI / 2 : Math.PI / 2 }; }
export const PLAYER_SEAT = 5;

export function buildPod(side, player = false) {
  const key = side + (player ? 'p' : '');
  if (!cache[side]) cache[side] = { ext: exteriorGeo(side), cab: cabinGeo(side), crew: crewGeo(side, -1) };
  if (player && !cache[key]) cache[key] = { crew: crewGeo(side, PLAYER_SEAT) };
  const L = LOOKS[side], g = new THREE.Group();
  g.add(new THREE.Mesh(cache[side].ext, HULL_MAT));
  g.add(new THREE.Mesh(cache[side].cab, new THREE.MeshBasicMaterial({ vertexColors: true })));
  const crew = new THREE.Mesh((player ? cache[key] : cache[side]).crew, new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(crew);
  // lampy: pasy pod sufitem (bursztyn w locie, zielone przy otwarciu drzwi)
  const lamp = new THREE.MeshBasicMaterial({ color: L.lamp, toneMapped: false });
  const lamps = new THREE.Mesh(GEO.lampy, lamp); g.add(lamps);
  // drzwi (zamknięte w czasie lotu)
  const door = new THREE.Mesh(GEO.drzwi, new THREE.MeshBasicMaterial({ color: side ? 0x3a3e46 : 0x6a7078 }));
  const dl = new THREE.Mesh(GEO.lampka, lamp); door.add(dl); g.add(door);
  // pancerna pokrywa dziobu od zewnątrz (znika razem z drzwiami po wbiciu)
  door.add(new THREE.Mesh(GEO.dziob, new THREE.MeshLambertMaterial({ color: side ? 0x3a3e46 : 0x8a9098 })));
  // płomień silnika
  const flame = new THREE.Mesh(GEO.plomien, new THREE.MeshBasicMaterial({ color: L.glow, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  g.add(flame);
  return { g, crew, door, lamp, flame, base: new THREE.Color(L.lamp) };
}
export { POD };
