import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../terrain.js';

// Dokładne modele broni do okopów (własne projekty). Uchwyt w początku układu, lufa wzdłuż −Z, góra +Y.
// Każda broń to dwie–trzy scalone siatki (metal, drewno, ruchomy zamek), więc szczegóły nie kosztują wywołań rysowania.
// Profile podawane są jako [f, y]: f = odległość do przodu (−z).
const los = mulberry32(4), TAU = Math.PI * 2;
function plotno(R, rys) { const c = document.createElement('canvas'); c.width = c.height = R; rys(c.getContext('2d'), R); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const tMetal = plotno(256, (c, R) => {
  c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, R, R);
  for (let i = 0; i < 2600; i++) { const j = 190 + los() * 65; c.fillStyle = `rgba(${j},${j},${j},0.35)`; c.fillRect(los() * R, los() * R, 1 + los() * 2, 1 + los() * 2); }
  for (let i = 0; i < 90; i++) { const j = los() < 0.6 ? 255 : 120; c.strokeStyle = `rgba(${j},${j},${j},${0.1 + los() * 0.25})`; c.lineWidth = 0.6; const x = los() * R, y = los() * R, a = los() * 6.3, l = 6 + los() * 34; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4); c.stroke(); }
});
const tDrewno = plotno(256, (c, R) => {
  c.fillStyle = '#c6b09a'; c.fillRect(0, 0, R, R);
  for (let i = 0; i < 230; i++) { const y = los() * R, j = 90 + los() * 110, a = 2 + los() * 7, f = los() * 6; c.strokeStyle = `rgba(${j},${j * 0.78},${j * 0.58},${0.12 + los() * 0.3})`; c.lineWidth = 0.6 + los() * 1.8; c.beginPath(); for (let x = -4; x <= R + 4; x += 8) c.lineTo(x, y + Math.sin((x / R) * TAU + f) * a * 0.35); c.stroke(); }
  for (let i = 0; i < 700; i++) { c.fillStyle = 'rgba(50,28,14,0.28)'; c.fillRect(los() * R, los() * R, 3 + los() * 7, 0.8); }
});
export const MAT = {
  m: new THREE.MeshPhongMaterial({ vertexColors: true, map: tMetal, specular: 0x6a7078, shininess: 46 }),
  d: new THREE.MeshPhongMaterial({ vertexColors: true, map: tDrewno, specular: 0x2a2018, shininess: 24 }),
};
export const K = { stal: [0.075, 0.08, 0.09], ciemny: [0.03, 0.032, 0.036], jasny: [0.33, 0.35, 0.38], mosiadz: [0.62, 0.42, 0.13], miedz: [0.5, 0.22, 0.1], oliwka: [0.09, 0.11, 0.05], guma: [0.022, 0.022, 0.024], czarny: [0.006, 0.006, 0.007], orzech: [0.2, 0.125, 0.078], buk: [0.3, 0.2, 0.125], bialy: [0.75, 0.75, 0.7], czerwony: [0.5, 0.05, 0.03], piasek: [0.32, 0.26, 0.15] };

// bryła zbierana z kawałków; wynik: { m: geometria metalu, d: geometria drewna }
export class Bryla {
  constructor() { this.g = { m: [], d: [] }; }
  daj(geo, kol, mat = 'm') {
    const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), u = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { c.set(kol, i * 3); const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u[i * 2] = p.getZ(i) * 5; u[i * 2 + 1] = (ax >= ay ? p.getY(i) : p.getX(i)) * 9 + (mat === 'd' ? 0.3 : 0); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); this.g[mat].push(g); return this;
  }
  // profil boczny [f, y] rozciągnięty na szerokość w, ze ściętymi krawędziami
  prof(pkt, w, kol, mat = 'm', b = 0.0025, x = 0, gladko = 0) {
    const s = new THREE.Shape(); if (gladko) { const cv = new THREE.SplineCurve([...pkt, pkt[0]].map(([a, q]) => new THREE.Vector2(a, q))); s.setFromPoints(cv.getPoints(pkt.length * gladko).slice(0, -1)); } else s.setFromPoints(pkt.map(([a, q]) => new THREE.Vector2(a, q)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0005, w - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: b > 0.004 ? 3 : 1, curveSegments: 6 });
    g.translate(0, 0, -(w - 2 * b) / 2); g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1)); if (gladko) g.computeVertexNormals(); return this.daj(g, kol, mat);
  }
  // bryła obrotowa wzdłuż lufy: [f, promień]
  tocz(pkt, x, y, kol, seg = 14, mat = 'm', sx = 1, sy = 1) { const g = new THREE.LatheGeometry(pkt.map(([f, r]) => new THREE.Vector2(Math.max(r, 1e-5), f)), seg).rotateX(-Math.PI / 2).scale(sx, sy, 1).translate(x, y, 0); return this.daj(g, kol, mat); }
  rura(r, f0, f1, x, y, kol, seg = 12) { return this.tocz([[f0, 0], [f0, r], [f1, r], [f1, 0]], x, y, kol, seg); }
  box(w, h, d, x, y, f, kol, mat = 'm', rx = 0, ry = 0, rz = 0) { return this.daj(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, -f), kol, mat); }
  // wkręt / kołek w poprzek broni
  kolek(r, w, y, f, kol, seg = 8, x = 0) { return this.daj(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2).translate(x, y, -f), kol); }
  drut(pkt, r, kol, n = 14, seg = 6, zam = false) { return this.daj(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pkt.map(([x, y, f]) => new THREE.Vector3(x, y, -f)), zam), n, r, seg, zam), kol); }
  szyna(y, f0, f1, w = 0.021, x = 0) { this.box(w * 0.75, 0.005, f1 - f0, x, y - 0.0035, (f0 + f1) / 2, K.ciemny); for (let f = f0 + 0.005; f < f1; f += 0.01) this.box(w, 0.0045, 0.0055, x, y + 0.001, f, K.ciemny); return this; }
  geo() { const o = {}; for (const k of ['m', 'd']) if (this.g[k].length) o[k] = mergeGeometries(this.g[k]); return o; }
}
const PAM = new Map();
function zestaw(klucz, fn) { let z = PAM.get(klucz); if (!z) { z = fn(); PAM.set(klucz, z); } return z; }
// uproszczona sylwetka broni leżącej daleko od gracza
const DALEKO = { rifle: [[0.045, 0.07, 0.32, 0.03, 0.09, 'stal'], [0.045, 0.06, 0.24, 0.03, 0.35, 'orzech'], [0.02, 0.02, 0.2, 0.045, 0.56, 'ciemny'], [0.04, 0.08, 0.27, 0.0, -0.2, 'orzech'], [0.025, 0.17, 0.05, -0.1, 0.13, 'stal']], sniper: [[0.045, 0.06, 0.95, 0.01, 0.12, 'buk'], [0.022, 0.022, 0.4, 0.045, 0.78, 'stal'], [0.045, 0.045, 0.3, 0.105, 0.07, 'ciemny']], launcher: [[0.09, 0.09, 0.61, 0.03, 0.25, 'oliwka'], [0.035, 0.07, 0.22, -0.01, -0.16, 'orzech'], [0.03, 0.1, 0.04, -0.06, 0, 'orzech']], pistol: [[0.028, 0.04, 0.19, 0.055, 0.07, 'stal'], [0.028, 0.1, 0.04, -0.03, -0.01, 'orzech']] };
export function zDaleka(mesh, typ, daleko) { const U = mesh.userData; if (!DALEKO[typ] || U.dal === daleko) return; U.dal = daleko; if (daleko && !U.lo) { U.lo = new THREE.Mesh(zestaw('dal_' + typ, () => { const B = new Bryla(); for (const [w, h, d, y, f, k] of DALEKO[typ]) B.box(w, h, d, 0, y, f, K[k]); return B.geo().m; }), MAT.m); mesh.add(U.lo); } for (const c of mesh.children) c.visible = c === U.lo ? daleko : !daleko; }
function siatki(geo) { const g = new THREE.Group(); for (const k of ['m', 'd']) if (geo[k]) g.add(new THREE.Mesh(geo[k], MAT[k])); return g; }
const czesc = (B) => B.geo();
// nabój: łuska i pocisk, czubkiem do przodu
export function naboj(B, x, y, f, r, l, poc = 0.4) { const L = l * (1 - poc), s = r * 0.62; B.tocz([[f - l / 2, 0], [f - l / 2, r], [f - l / 2 + r * 0.3, r], [f - l / 2 + r * 0.4, r * 0.86], [f - l / 2 + r * 0.7, r], [f - l / 2 + L * 0.8, r * 0.94], [f - l / 2 + L, s * 1.1]], x, y, K.mosiadz, 9); B.tocz([[f - l / 2 + L, s], [f - l / 2 + L + l * poc * 0.45, s * 0.92], [f + l / 2, 0]], x, y, K.miedz, 9); return B; }

// ---------- magazynki, naboje, granat ----------
const MAGI = {
  rifle: () => { const B = new Bryla(); B.prof([[-0.03, 0], [0.03, 0], [0.031, -0.06], [0.04, -0.12], [0.056, -0.176], [-0.002, -0.19], [-0.02, -0.125], [-0.03, -0.06]], 0.025, K.stal); for (const f of [-0.014, 0.004, 0.02]) for (const s of [-1, 1]) B.prof([[f, -0.012], [f + 0.005, -0.012], [f + 0.007, -0.07], [f + 0.021, -0.165], [f + 0.016, -0.166], [f + 0.002, -0.072]], 0.0024, K.ciemny, 'm', 0.0006, s * 0.0128); B.prof([[0.06, -0.174], [0.061, -0.183], [-0.005, -0.2], [-0.006, -0.189]], 0.029, K.ciemny); B.box(0.006, 0.012, 0.004, 0, -0.03, -0.032, K.ciemny); naboj(B, 0.003, 0.003, 0.002, 0.0056, 0.05); naboj(B, -0.004, -0.004, 0.002, 0.0056, 0.05); return B; },
  sniper: () => { const B = new Bryla(); B.prof([[-0.038, 0], [0.038, 0], [0.04, -0.07], [-0.036, -0.076]], 0.024, K.stal); B.prof([[0.043, -0.066], [0.043, -0.076], [-0.04, -0.084], [-0.04, -0.073]], 0.028, K.ciemny); for (const s of [-1, 1]) B.box(0.0015, 0.05, 0.046, s * 0.0122, -0.036, 0, K.ciemny); naboj(B, 0.002, 0.003, 0.002, 0.0062, 0.068, 0.42); return B; },
  gl: () => { const B = new Bryla(); const g = (pkt, kol) => B.daj(new THREE.LatheGeometry(pkt.map(([y, r]) => new THREE.Vector2(Math.max(r, 1e-5), y)), 18), kol); g([[-0.072, 0], [-0.07, 0.008], [-0.06, 0.0165], [-0.047, 0.0195], [-0.04, 0.0195]], K.oliwka); g([[-0.04, 0.0202], [-0.036, 0.0202]], K.mosiadz); g([[-0.036, 0.0196], [-0.004, 0.0196], [-0.003, 0.0215], [0, 0.0215], [0, 0]], K.jasny); g([[-0.056, 0.0182], [-0.052, 0.0192]], K.czerwony); g([[0.0004, 0.0045], [0.0006, 0]], K.mosiadz); return B; },
  pistol: () => { const B = new Bryla(); B.prof([[-0.014, 0], [0.014, 0], [0.013, -0.108], [-0.015, -0.108]], 0.019, K.stal, 'm', 0.002); for (let i = 0; i < 5; i++) B.kolek(0.0022, 0.0196, -0.025 - i * 0.017, 0, K.czarny, 6); B.prof([[0.02, -0.108], [0.02, -0.118], [-0.018, -0.118], [-0.018, -0.108]], 0.025, K.ciemny); naboj(B, 0, 0.002, 0.001, 0.0048, 0.029, 0.42); return B; },
};
export function magMesh(type) { const g = siatki(zestaw('mag_' + type, () => czesc((MAGI[type] || MAGI.pistol)()))); g.userData.top = new THREE.Vector3(); return g; }
export function grenadeMesh() {
  const g = siatki(zestaw('granat', () => {
    const B = new Bryla(), s = new THREE.SphereGeometry(0.034, 32, 24), p = s.attributes.position, n = s.attributes.normal;
    // karby na skorupie
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), v = Math.asin(Math.max(-1, Math.min(1, y / 0.034))), k = Math.min(1, Math.abs(Math.sin(a * 4)) * 3.2) * Math.min(1, Math.abs(Math.sin(v * 5 + 0.3)) * 3), r = 0.93 + 0.07 * k; p.setXYZ(i, x * r, y * r * 1.24, z * r); } s.computeVertexNormals(); void n; B.daj(s, K.oliwka);
    const L = (pkt, kol) => B.daj(new THREE.LatheGeometry(pkt.map(([y, r]) => new THREE.Vector2(Math.max(r, 1e-5), y)), 12), kol); L([[0.038, 0.011], [0.044, 0.0125], [0.05, 0.0125], [0.052, 0.009], [0.062, 0.009], [0.064, 0]], K.stal); L([[-0.045, 0], [-0.0445, 0.006], [-0.041, 0.008]], K.ciemny);
    B.drut([[-0.004, 0.063, 0], [0.012, 0.064, 0], [0.024, 0.056, 0], [0.036, 0.03, 0], [0.0385, 0, 0], [0.033, -0.022, 0]], 0.0025, K.jasny, 16, 5); B.box(0.0035, 0.05, 0.011, 0.0385, 0.012, 0, K.jasny, 'm', 0, 0, 0.05); B.box(0.026, 0.003, 0.011, 0.01, 0.0655, 0, K.jasny); B.kolek(0.0016, 0.03, 0.057, 0, K.jasny); return czesc(B);
  }));
  const ring = new THREE.Mesh(zestaw('kolko', () => new Bryla().daj(new THREE.TorusGeometry(0.0135, 0.0014, 6, 22).rotateY(0.5).translate(-0.027, 0.05, 0.002), K.jasny).geo().m), MAT.m); g.add(ring); g.userData.ring = ring; return g;
}
function licznik(x, y, z, sk = 1) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.017), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.scale.setScalar(sk); m.position.set(x, y, z); m.rotation.y = -Math.PI / 2; let ost = null;
  m.userData.draw = (n, max) => { const k = n + '/' + max; if (k === ost) return; ost = k; const c = cv.getContext('2d'); c.fillStyle = '#0a0c08'; c.fillRect(0, 0, 64, 32); c.fillStyle = n === 0 ? '#ff5040' : n < max * 0.3 ? '#ffc040' : '#a0ff80'; c.font = 'bold 26px monospace'; c.textAlign = 'center'; c.fillText(n ?? '--', 32, 25); tex.needsUpdate = true; };
  return m;
}
// składa broń: część stała, ruchomy zamek (cofa się po strzale), magazynek w gnieździe, licznik
export function bron(typ, fn, { skok = 0, mag = null, well = null, cnt }) {
  const z = zestaw(typ, () => { const S = new Bryla(), R = new Bryla(); fn(S, R); return { s: czesc(S), r: czesc(R) }; }), g = siatki(z.s), za = siatki(z.r); g.add(za); const U = g.userData; U.zamek = za; U.skok = skok;
  if (mag) { const m = magMesh(mag); m.position.copy(well); g.add(m); U.magazyn = m; }
  if (cnt) { U.counter = licznik(...cnt); g.add(U.counter); } return g;
}
export function ruchBroni(mesh, zam, jestMag) { const U = mesh.userData; if (U.zamek) U.zamek.position.z = U.skok * zam; if (U.magazyn) U.magazyn.visible = jestMag; }
export const spust = (S, f, y) => { S.prof([[f + 0.004, y], [f - 0.003, y], [f - 0.002, y - 0.012], [f + 0.006, y - 0.024], [f + 0.009, y - 0.022], [f + 0.004, y - 0.011]], 0.007, K.jasny, 'm', 0.001); S.drut([[0, y + 0.002, f + 0.036], [0, y - 0.022, f + 0.036], [0, y - 0.031, f + 0.024], [0, y - 0.032, f - 0.006], [0, y - 0.025, f - 0.018], [0, y + 0.002, f - 0.022]], 0.0024, K.stal, 20, 5); };

// ---------- karabin ----------
export function rifleMesh() {
  const g = bron('rifle', (S, R) => {
    // komora zamkowa: boki, wytłoczenia, kołki, okno wyrzutowe
    S.prof([[-0.072, 0.004], [-0.072, 0.056], [-0.05, 0.07], [0.225, 0.07], [0.25, 0.062], [0.25, 0.014], [0.17, 0.004], [0.165, -0.026], [0.078, -0.026], [0.072, 0.002], [0.02, 0]], 0.044, K.stal, 'm', 0.004);
    S.prof([[-0.06, 0.062], [-0.045, 0.076], [0.205, 0.076], [0.215, 0.064]], 0.034, K.ciemny, 'm', 0.005); for (let f = 0.01; f < 0.19; f += 0.026) S.box(0.036, 0.004, 0.006, 0, 0.0745, f, K.stal);
    for (const s of [-1, 1]) { S.prof([[0.085, -0.02], [0.158, -0.02], [0.162, 0.018], [0.082, 0.018]], 0.003, K.ciemny, 'm', 0.001, s * 0.0225); for (const [f, y] of [[-0.05, 0.02], [0.03, 0.014], [0.19, 0.02], [0.235, 0.045]]) S.kolek(0.0042, 0.003, y, f, K.jasny, 10, s * 0.0225); }
    S.box(0.002, 0.021, 0.074, 0.0216, 0.049, 0.115, K.czarny); S.prof([[0.07, 0.038], [0.16, 0.038], [0.16, 0.034], [0.07, 0.034]], 0.004, K.stal, 'm', 0.001, 0.0235);
    S.prof([[0.0, 0.03], [0.034, 0.026], [0.036, 0.021], [0.0, 0.022]], 0.004, K.jasny, 'm', 0.001, -0.024); S.kolek(0.006, 0.006, 0.026, 0.0, K.stal, 10, -0.024);      // przełącznik ognia
    spust(S, 0.034, 0); S.prof([[0.074, -0.02], [0.068, -0.02], [0.066, -0.04], [0.071, -0.041]], 0.014, K.jasny, 'm', 0.001);
    // chwyt pistoletowy z nacięciami
    S.prof([[0.022, 0.004], [-0.022, 0.006], [-0.034, -0.03], [-0.05, -0.078], [-0.044, -0.09], [-0.012, -0.093], [-0.006, -0.082], [0.004, -0.045], [0.004, -0.02]], 0.031, K.orzech, 'd', 0.007); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S.box(0.0012, 0.003, 0.026, s * 0.0156, -0.03 - i * 0.009, -0.014 - i * 0.0032, K.czarny, 'm', 0.06); S.kolek(0.004, 0.032, -0.02, -0.012, K.jasny);
    // łoże: drewno z otworami chłodzącymi, metalowe okucia
    S.prof([[0.235, 0.062], [0.29, 0.066], [0.44, 0.06], [0.462, 0.052], [0.462, 0.016], [0.44, 0.006], [0.3, -0.004], [0.245, 0.002]], 0.05, K.orzech, 'd', 0.011); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S.prof([[0.275 + i * 0.027, 0.04], [0.288 + i * 0.027, 0.043], [0.291 + i * 0.027, 0.034], [0.278 + i * 0.027, 0.031]], 0.0015, K.czarny, 'm', 0, s * 0.025);
    S.prof([[0.228, 0.066], [0.246, 0.068], [0.246, -0.004], [0.228, 0.004]], 0.05, K.stal, 'm', 0.005); S.prof([[0.456, 0.062], [0.472, 0.058], [0.472, 0.01], [0.456, 0.004]], 0.042, K.stal, 'm', 0.006);
    // lufa, rura gazowa, muszka, urządzenie wylotowe
    S.tocz([[0.24, 0.0135], [0.47, 0.012], [0.5, 0.0095], [0.605, 0.009]], 0, 0.045, K.stal, 14); S.tocz([[0.24, 0.0085], [0.475, 0.0085], [0.5, 0.0085]], 0, 0.073, K.ciemny, 12); for (let f = 0.46; f < 0.5; f += 0.009) S.rura(0.0098, f, f + 0.0035, 0, 0.073, K.stal);
    S.prof([[0.49, 0.032], [0.53, 0.034], [0.53, 0.058], [0.52, 0.084], [0.492, 0.084]], 0.018, K.stal, 'm', 0.003); S.kolek(0.0025, 0.022, 0.04, 0.505, K.jasny); S.tocz([[0.53, 0.0035], [0.6, 0.0035]], 0, 0.028, K.ciemny, 6);
    S.prof([[0.585, 0.034], [0.612, 0.034], [0.609, 0.06], [0.588, 0.06]], 0.018, K.stal, 'm', 0.002); S.box(0.0025, 0.022, 0.003, 0, 0.07, 0.598, K.stal); for (const s of [-1, 1]) S.prof([[0.588, 0.058], [0.609, 0.058], [0.604, 0.086], [0.594, 0.086]], 0.0025, K.stal, 'm', 0.0006, s * 0.0085);
    S.tocz([[0.612, 0.009], [0.614, 0.0135], [0.624, 0.0135], [0.626, 0.0115], [0.632, 0.0115], [0.634, 0.0142], [0.655, 0.0142], [0.66, 0.0115], [0.66, 0.0052], [0.64, 0.004]], 0, 0.045, K.ciemny, 16); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; S.box(0.004, 0.003, 0.015, Math.cos(a) * 0.0138, 0.045 + Math.sin(a) * 0.0138, 0.6445, K.czarny, 'm', 0, 0, a + 1.57); }
    // kolba
    S.prof([[-0.066, 0.056], [-0.1, 0.052], [-0.2, 0.05], [-0.318, 0.048], [-0.326, 0.03], [-0.322, -0.056], [-0.306, -0.068], [-0.27, -0.06], [-0.17, -0.022], [-0.11, 0.0], [-0.066, 0.008]], 0.04, K.orzech, 'd', 0.01); S.prof([[-0.322, 0.052], [-0.336, 0.05], [-0.343, 0.0], [-0.338, -0.068], [-0.32, -0.072]], 0.043, K.guma, 'm', 0.006); for (let i = 0; i < 8; i++) S.box(0.036, 0.0016, 0.002, 0, 0.034 - i * 0.012, -0.342, K.stal);
    S.drut([[-0.012, -0.053, -0.25], [-0.012, -0.066, -0.25], [0.012, -0.066, -0.25], [0.012, -0.053, -0.25]], 0.0018, K.jasny, 12, 5); S.drut([[0.022, 0.03, 0.44], [0.034, 0.028, 0.44], [0.034, 0.028, 0.462], [0.022, 0.03, 0.462]], 0.0016, K.jasny, 12, 5); S.kolek(0.005, 0.041, 0.01, -0.2, K.jasny, 10);
    // kolimator: podstawa, obudowa, pokrętła (okienko zostaje puste)
    S.szyna(0.081, -0.02, 0.155); S.prof([[0.035, 0.083], [0.115, 0.083], [0.108, 0.091], [0.042, 0.091]], 0.027, K.ciemny, 'm', 0.002); for (const f of [0.052, 0.098]) { S.kolek(0.005, 0.035, 0.084, f, K.jasny, 6); }
    S.tocz([[0.052, 0.0215], [0.052, 0.0262], [0.06, 0.0275], [0.094, 0.0275], [0.102, 0.0262], [0.102, 0.0215], [0.052, 0.0215]], 0, 0.112, K.ciemny, 26); S.kolek(0.007, 0.012, 0.112, 0.077, K.stal, 12, 0.031); S.daj(new THREE.CylinderGeometry(0.0062, 0.0062, 0.01, 12).translate(0, 0.143, -0.077), K.stal);
    // zamek z rączką
    R.box(0.003, 0.017, 0.07, 0.0212, 0.049, 0.115, K.jasny); R.kolek(0.0035, 0.026, 0.056, 0.142, K.stal, 8, 0.033); R.daj(new THREE.SphereGeometry(0.0062, 10, 8).translate(0.046, 0.056, -0.142), K.ciemny);
  }, { skok: 0.055, mag: 'rifle', well: new THREE.Vector3(0, -0.016, -0.12), cnt: [-0.0262, 0.052, -0.12] });
  g.add(new THREE.Mesh(zestaw('szklo', () => new THREE.CircleGeometry(0.021, 24)), SZKLO)); g.children.at(-1).position.set(0, 0.112, -0.075); g.userData.sight = new THREE.Vector3(0, 0.112, -0.075); g.userData.sightR = 0.02; return g;
}
const SZKLO = new THREE.MeshBasicMaterial({ color: 0x7090c0, transparent: true, opacity: 0.09, depthWrite: false });

// ---------- karabin wyborowy ----------
export function sniperMesh() {
  const g = bron('sniper', (S, R) => {
    // jednolite drewniane łoże z chwytem i kolbą
    S.prof([[0.59, 0.036], [0.6, 0.026], [0.585, 0.008], [0.4, -0.002], [0.24, -0.008], [0.16, -0.014], [0.05, -0.01], [0.02, -0.018], [-0.012, -0.06], [-0.03, -0.096], [-0.062, -0.094], [-0.066, -0.06], [-0.09, -0.028], [-0.13, -0.026], [-0.3, -0.066], [-0.335, -0.07], [-0.34, 0.05], [-0.3, 0.056], [-0.15, 0.048], [-0.075, 0.03], [-0.045, 0.042], [0.2, 0.046], [0.4, 0.04]], 0.046, K.buk, 'd', 0.012);
    S.prof([[-0.13, 0.044], [-0.15, 0.064], [-0.27, 0.068], [-0.29, 0.05]], 0.034, K.buk, 'd', 0.01); S.kolek(0.008, 0.048, 0.03, -0.2, K.stal, 14); S.prof([[-0.338, 0.054], [-0.354, 0.05], [-0.36, -0.01], [-0.355, -0.072], [-0.336, -0.076]], 0.048, K.guma, 'm', 0.007); for (let i = 0; i < 7; i++) S.box(0.04, 0.0016, 0.002, 0, 0.034 - i * 0.015, -0.3585, K.stal);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) S.box(0.0012, 0.0022, 0.024, s * 0.0232, -0.026 - i * 0.008, -0.022 - i * 0.004, K.czarny, 'm', 0.3);
    // komora, lufa z pogrubieniem, hamulec
    S.tocz([[-0.05, 0.012], [-0.045, 0.018], [0.18, 0.018], [0.2, 0.0165]], 0, 0.052, K.stal, 18); S.box(0.014, 0.012, 0.075, 0.0125, 0.063, 0.055, K.czarny); S.tocz([[0.19, 0.0165], [0.26, 0.0145], [0.34, 0.0118], [0.9, 0.0098]], 0, 0.045, K.stal, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; S.box(0.0025, 0.0025, 0.4, Math.cos(a) * 0.0108, 0.045 + Math.sin(a) * 0.0108, 0.6, K.czarny, 'm', 0, 0, a); }
    S.tocz([[0.9, 0.0098], [0.902, 0.0165], [0.975, 0.0165], [0.98, 0.014], [0.98, 0.0055], [0.95, 0.004]], 0, 0.045, K.ciemny, 16); for (const f of [0.918, 0.938, 0.958]) for (const s of [-1, 1]) S.box(0.004, 0.014, 0.009, s * 0.0155, 0.045, f, K.czarny);
    S.prof([[0.02, -0.012], [0.165, -0.016], [0.165, -0.02], [0.02, -0.017]], 0.026, K.stal, 'm', 0.001); spust(S, 0.02, -0.014); S.kolek(0.0055, 0.02, 0.066, -0.05, K.ciemny);
    // dwójnóg złożony pod łożem
    S.box(0.03, 0.012, 0.03, 0, 0.0, 0.555, K.ciemny); for (const s of [-1, 1]) { S.tocz([[0.31, 0.0045], [0.45, 0.0045], [0.452, 0.006], [0.555, 0.006]], s * 0.016, -0.009, K.stal, 8); S.tocz([[0.3, 0.007], [0.312, 0.007]], s * 0.016, -0.009, K.guma, 8); } S.drut([[-0.01, -0.062, -0.27], [-0.01, -0.076, -0.27], [0.01, -0.076, -0.27], [0.01, -0.062, -0.27]], 0.0018, K.jasny, 12, 5);
    // luneta: obiektyw, tubus, pokrętła, obejmy, okular
    const y = 0.105; S.szyna(0.074, -0.04, 0.17, 0.02); S.tocz([[-0.086, 0.0205], [-0.086, 0.0245], [-0.075, 0.026], [-0.045, 0.026], [-0.03, 0.0178], [0.12, 0.0165], [0.15, 0.0178], [0.175, 0.0275], [0.232, 0.0285], [0.232, 0.025]], 0, y, K.ciemny, 24); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; S.box(0.0025, 0.0018, 0.02, Math.cos(a) * 0.0262, y + Math.sin(a) * 0.0262, -0.06, K.stal, 'm', 0, 0, a); }
    S.box(0.026, 0.026, 0.028, 0, y, 0.055, K.ciemny); S.daj(new THREE.CylinderGeometry(0.0105, 0.0105, 0.018, 16).translate(0, y + 0.025, -0.055), K.stal); S.kolek(0.0105, 0.018, y, 0.055, K.stal, 16, 0.024); S.kolek(0.0105, 0.012, y, 0.055, K.stal, 16, -0.021); S.daj(new THREE.CylinderGeometry(0.0108, 0.0108, 0.002, 16).translate(0, y + 0.03, -0.055), K.bialy);
    for (const f of [0.0, 0.11]) { S.tocz([[f - 0.009, 0.0165], [f - 0.009, 0.0205], [f + 0.009, 0.0205], [f + 0.009, 0.0165]], 0, y, K.stal, 20); S.box(0.018, 0.018, 0.018, 0, 0.082, f, K.stal); for (const s of [-1, 1]) { S.box(0.006, 0.008, 0.016, s * 0.022, y, f, K.stal); S.daj(new THREE.CylinderGeometry(0.002, 0.002, 0.0095, 6).translate(s * 0.022, y, -f), K.jasny); } }
    // zamek z kulką
    R.tocz([[-0.075, 0.0], [-0.074, 0.009], [-0.05, 0.0105], [0.09, 0.0105]], 0, 0.053, K.jasny, 14); R.drut([[0.01, 0.054, -0.028], [0.03, 0.045, -0.03], [0.048, 0.026, -0.036]], 0.0042, K.jasny, 8, 8); R.daj(new THREE.SphereGeometry(0.0098, 14, 10).translate(0.052, 0.021, 0.037), K.ciemny);
  }, { skok: 0.075, mag: 'sniper', well: new THREE.Vector3(0, -0.014, -0.1), cnt: [-0.0238, 0.022, -0.17] });
  const lens = new THREE.Mesh(zestaw('okular', () => new THREE.CircleGeometry(0.021, 28)), new THREE.MeshBasicMaterial({ color: 0x223040 })); lens.position.set(0, 0.105, 0.0868); g.add(lens);
  const front = new THREE.Mesh(zestaw('obiektyw', () => new THREE.CircleGeometry(0.0255, 24)), OBIEKTYW); front.position.set(0, 0.105, -0.229); front.rotation.y = Math.PI; g.add(front); g.userData.lens = lens; return g;
}
const OBIEKTYW = new THREE.MeshPhongMaterial({ color: 0x20304a, specular: 0xb0a0ff, shininess: 90 });

// ---------- granatnik ----------
export function launcherMesh() {
  return bron('launcher', (S, R) => {
    S.tocz([[-0.055, 0.047], [0.02, 0.0475], [0.025, 0.045], [0.525, 0.045], [0.528, 0.0495], [0.56, 0.0505], [0.562, 0.047], [0.56, 0.0405], [-0.055, 0.0405], [-0.055, 0.047]], 0, 0.03, K.oliwka, 28); for (const f of [0.1, 0.225, 0.41]) S.tocz([[f, 0.045], [f, 0.0485], [f + 0.012, 0.0485], [f + 0.012, 0.045]], 0, 0.03, K.stal, 26);
    // osłona cieplna z otworami, napisy, spoiny
    S.tocz([[0.24, 0.047], [0.4, 0.047]], 0, 0.03, K.ciemny, 26); for (let i = 0; i < 6; i++) for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + i * 0.35; S.box(0.0012, 0.013, 0.013, Math.cos(a) * 0.0472, 0.03 + Math.sin(a) * 0.0472, 0.254 + i * 0.027, K.czarny, 'm', 0, 0, a); } S.box(0.0012, 0.014, 0.05, -0.0452, 0.03, 0.18, K.piasek); S.box(0.0014, 0.0025, 0.042, -0.0454, 0.032, 0.18, K.czarny); S.box(0.0014, 0.0025, 0.03, -0.0454, 0.026, 0.186, K.czarny);
    // chwyty, skrzynka spustowa, kolba
    S.prof([[-0.04, -0.012], [0.085, -0.012], [0.08, -0.03], [-0.035, -0.03]], 0.034, K.stal, 'm', 0.004); S.prof([[0.02, -0.024], [-0.022, -0.024], [-0.05, -0.1], [-0.044, -0.112], [-0.012, -0.114], [-0.006, -0.1], [0.004, -0.05]], 0.033, K.orzech, 'd', 0.008); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S.box(0.0012, 0.003, 0.026, s * 0.0166, -0.048 - i * 0.009, -0.016 - i * 0.0036, K.czarny); spust(S, 0.036, -0.027);
    S.prof([[0.325, -0.01], [0.275, -0.01], [0.278, -0.035], [0.272, -0.088], [0.282, -0.098], [0.314, -0.098], [0.322, -0.086], [0.316, -0.035]], 0.033, K.orzech, 'd', 0.009); S.prof([[0.335, -0.002], [0.265, -0.002], [0.268, -0.018], [0.33, -0.018]], 0.036, K.stal, 'm', 0.003); S.kolek(0.0045, 0.036, -0.022, 0.3, K.jasny);
    S.prof([[-0.05, 0.02], [-0.05, -0.018], [-0.12, -0.03], [-0.255, -0.062], [-0.27, -0.06], [-0.27, 0.03], [-0.25, 0.034], [-0.12, 0.024]], 0.036, K.orzech, 'd', 0.01); S.prof([[-0.268, 0.036], [-0.284, 0.034], [-0.289, -0.01], [-0.285, -0.062], [-0.266, -0.068]], 0.041, K.guma, 'm', 0.006); S.kolek(0.0055, 0.038, -0.004, -0.15, K.jasny, 10);
    // celownik ramkowy z podziałką i muszka
    for (const s of [-1, 1]) S.box(0.003, 0.052, 0.004, s * 0.014, 0.1, 0.12, K.stal); S.box(0.031, 0.003, 0.004, 0, 0.126, 0.12, K.stal); S.box(0.034, 0.008, 0.02, 0, 0.076, 0.12, K.stal); for (let i = 0; i < 4; i++) S.box(0.007, 0.0012, 0.0045, -0.0105, 0.088 + i * 0.009, 0.12, K.bialy); S.prof([[0.44, 0.072], [0.465, 0.072], [0.46, 0.08], [0.445, 0.08]], 0.012, K.stal, 'm', 0.001); S.box(0.0025, 0.018, 0.003, 0, 0.088, 0.452, K.bialy);
    S.drut([[0.05, 0.03, 0.5], [0.062, 0.02, 0.5], [0.062, 0.02, 0.52], [0.05, 0.03, 0.52]], 0.0018, K.jasny, 12, 5); S.box(0.02, 0.02, 0.05, 0.047, 0.05, 0.0, K.stal); S.kolek(0.006, 0.02, 0.05, 0.02, K.jasny, 10, 0.055);
    // zamek z tyłu lufy
    R.tocz([[-0.075, 0], [-0.074, 0.03], [-0.066, 0.046], [-0.056, 0.0475], [-0.054, 0.0405]], 0, 0.03, K.stal, 26); R.drut([[0.02, 0.062, -0.07], [0.04, 0.08, -0.074], [0.058, 0.084, -0.066]], 0.0045, K.jasny, 8, 8);
  }, { skok: 0.0, cnt: [-0.0506, 0.03, -0.09] });
}

// ---------- pistolet ----------
export function pistolMesh() {
  return bron('pistol', (S, R) => {
    S.prof([[-0.026, 0.038], [0.152, 0.038], [0.154, 0.024], [0.075, 0.021], [0.07, 0.012], [0.02, 0.01], [0.008, -0.03], [-0.002, -0.086], [-0.044, -0.082], [-0.034, -0.03], [-0.028, 0.01], [-0.038, 0.026]], 0.0265, K.stal, 'm', 0.003);
    for (const s of [-1, 1]) { S.prof([[0.006, 0.006], [-0.022, 0.006], [-0.028, -0.03], [-0.038, -0.076], [-0.006, -0.079], [0.002, -0.032]], 0.0055, K.orzech, 'd', 0.002, s * 0.0152); for (let i = 0; i < 7; i++) S.box(0.001, 0.0016, 0.022, s * 0.0182, -0.008 - i * 0.0088, -0.011 - i * 0.0017, K.czarny, 'm', 0.18); S.kolek(0.0032, 0.002, 0.0, -0.01, K.jasny, 10, s * 0.0182); S.kolek(0.0032, 0.002, -0.068, -0.021, K.jasny, 10, s * 0.0182); }
    spust(S, 0.032, 0.014); S.prof([[0.012, 0.034], [-0.01, 0.032], [-0.01, 0.027], [0.012, 0.028]], 0.004, K.jasny, 'm', 0.001, -0.0145); S.tocz([[0.05, 0.0062], [0.165, 0.0062], [0.17, 0.0055], [0.17, 0.0036], [0.155, 0.0034]], 0, 0.061, K.jasny, 14); S.tocz([[0.08, 0.0042], [0.16, 0.0042], [0.162, 0]], 0, 0.046, K.stal, 10);
    S.prof([[-0.028, 0.044], [-0.04, 0.062], [-0.036, 0.068], [-0.03, 0.064], [-0.018, 0.046]], 0.007, K.jasny, 'm', 0.001);
    // suwadło
    R.prof([[-0.026, 0.0395], [0.16, 0.0395], [0.164, 0.045], [0.164, 0.068], [0.156, 0.076], [-0.022, 0.077], [-0.028, 0.07]], 0.0285, K.stal, 'm', 0.004); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) R.box(0.0012, 0.025, 0.0022, s * 0.0143, 0.058, -0.02 + i * 0.0046, K.czarny, 'm', -0.15); R.box(0.0135, 0.003, 0.036, 0.0085, 0.0755, 0.07, K.czarny); R.box(0.001, 0.0155, 0.034, 0.0143, 0.066, 0.07, K.czarny); R.kolek(0.0064, 0.001, 0.061, 0.164, K.czarny);
    R.box(0.0035, 0.0065, 0.008, 0, 0.08, 0.15, K.stal); R.box(0.0022, 0.0022, 0.001, 0, 0.0812, 0.1458, K.bialy); for (const s of [-1, 1]) { R.box(0.0065, 0.0072, 0.008, s * 0.0058, 0.0802, -0.012, K.stal); R.box(0.002, 0.002, 0.001, s * 0.0055, 0.0815, -0.0162, K.bialy); }
  }, { skok: 0.036, mag: 'pistol', well: new THREE.Vector3(0, 0.02, 0.015), cnt: [-0.0149, 0.058, -0.075, 0.62] });
}

export function knifeMesh() {
  return siatki(zestaw('noz', () => {
    const B = new Bryla();
    B.prof([[0.052, -0.013], [0.19, -0.0125], [0.212, -0.006], [0.222, 0.004], [0.2, 0.0125], [0.17, 0.0155], [0.052, 0.0155]], 0.0048, [0.42, 0.44, 0.47], 'm', 0.002); for (const s of [-1, 1]) { B.box(0.0006, 0.004, 0.11, s * 0.0024, 0.0065, 0.12, K.stal); B.prof([[0.056, -0.0125], [0.188, -0.0122], [0.186, -0.0085], [0.056, -0.0085]], 0.0004, K.bialy, 'm', 0, s * 0.0023); } for (let i = 0; i < 7; i++) B.prof([[0.06 + i * 0.008, 0.0155], [0.066 + i * 0.008, 0.0155], [0.063 + i * 0.008, 0.011]], 0.0052, K.czarny, 'm', 0);
    B.prof([[0.04, -0.03], [0.05, -0.027], [0.051, 0.026], [0.041, 0.029], [0.038, 0.02], [0.038, -0.02]], 0.014, K.stal, 'm', 0.003); const T = []; for (let i = 0; i <= 18; i++) T.push([-0.066 + i * 0.0058, 0.0128 + (i % 2 ? 0.0012 : -0.0006) + Math.sin((i / 18) * Math.PI) * 0.002]); B.tocz(T, 0, 0, K.orzech, 14, 'd', 0.82, 1.12); B.tocz([[-0.08, 0], [-0.079, 0.01], [-0.074, 0.0155], [-0.066, 0.0145]], 0, 0, K.stal, 14, 'm', 0.9, 1.1); return czesc(B);
  }));
}

// ---------- broń maszynowa na stanowisku: 'minigun' (sześć luf) albo 'ckm' (jedna lufa w osłonie) ----------
export function modelMaszynowy(styl, handles) {
  const o = zestaw('mg_' + styl, () => {
    const T = new Bryla(), P = new Bryla(), L = new Bryla(), TR = (B, a, b, r, kol) => { const A = V(...a), C = V(...b), l = A.distanceTo(C), g = new THREE.CylinderGeometry(r, r, l, 9).translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), C.clone().sub(A).normalize())).translate(A.x, A.y, A.z); B.daj(g, kol); }, V = (x, y, z) => new THREE.Vector3(x, y, z);
    // trójnóg: teleskopowe nogi, stopy, zaciski
    for (const a of [0.0, 2.1, 4.2]) { const s = Math.sin(a), c = Math.cos(a); TR(T, [s * 0.03, -0.06, c * 0.03], [s * 0.2, -0.27, c * 0.2], 0.019, K.oliwka); TR(T, [s * 0.18, -0.245, c * 0.18], [s * 0.32, -0.42, c * 0.32], 0.0125, K.stal); T.daj(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10).translate(s * 0.2, -0.27, c * 0.2), K.ciemny); T.daj(new THREE.CylinderGeometry(0.035, 0.04, 0.012, 12).translate(s * 0.32, -0.42, c * 0.32), K.stal); T.daj(new THREE.BoxGeometry(0.012, 0.05, 0.03).rotateY(a).translate(s * 0.055, -0.075, c * 0.055), K.stal); }
    T.daj(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 16).translate(0, -0.075, 0), K.oliwka); T.daj(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 20).translate(0, -0.05, 0), K.stal); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; T.daj(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 6).translate(Math.sin(a) * 0.052, -0.041, Math.cos(a) * 0.052), K.jasny); }
    for (const s of [-1, 1]) T.box(0.012, 0.13, 0.06, s * 0.092, 0.0, 0.0, K.stal);
    const naj = styl === 'minigun';
    if (naj) {
      P.prof([[-0.19, 0.062], [0.05, 0.07], [0.12, 0.05], [0.12, -0.05], [0.05, -0.07], [-0.19, -0.062]], 0.155, K.ciemny, 'm', 0.012); P.tocz([[0.11, 0.075], [0.15, 0.078], [0.19, 0.07], [0.2, 0.03]], 0, 0, K.stal, 26); P.tocz([[-0.14, 0], [-0.135, 0.034], [0.02, 0.036], [0.03, 0]], 0.045, 0.09, K.stal, 18); for (let i = 0; i < 7; i++) P.tocz([[-0.12 + i * 0.018, 0.034], [-0.118 + i * 0.018, 0.041], [-0.112 + i * 0.018, 0.041], [-0.11 + i * 0.018, 0.034]], 0.045, 0.09, K.ciemny, 16); P.drut([[0.045, 0.09, -0.135], [0.03, 0.08, -0.2], [-0.02, 0.06, -0.22], [-0.05, 0.02, -0.19]], 0.006, K.guma, 14, 7);
      L.tocz([[0.02, 0.018], [0.66, 0.018]], 0, 0, K.stal, 10); for (const [f, d, r] of [[0.02, 0.05, 0.062], [0.24, 0.018, 0.057], [0.52, 0.022, 0.06], [0.585, 0.012, 0.055]]) { L.tocz([[f, 0.012], [f, r], [f + d, r], [f + d, 0.012]], 0, 0, K.ciemny, 24); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; L.tocz([[f - 0.002, 0], [f - 0.002, 0.005], [f + d + 0.002, 0.005], [f + d + 0.002, 0]], Math.cos(a) * 0.043, Math.sin(a) * 0.043, K.jasny, 6); } }
    } else {
      P.prof([[-0.2, 0.05], [0.13, 0.055], [0.15, 0.035], [0.15, -0.045], [0.02, -0.06], [-0.2, -0.05]], 0.085, K.ciemny, 'm', 0.006); P.prof([[-0.18, 0.05], [0.09, 0.055], [0.08, 0.075], [-0.16, 0.072]], 0.074, K.stal, 'm', 0.006); for (let i = 0; i < 5; i++) P.box(0.05, 0.003, 0.012, 0, 0.0745, -0.13 + i * 0.04, K.ciemny); for (const s of [-1, 1]) { for (const [f, y] of [[-0.17, 0.02], [-0.17, -0.03], [-0.04, -0.035], [0.1, 0.02], [0.12, -0.03]]) P.kolek(0.006, 0.004, y, f, K.jasny, 8, s * 0.0435); P.prof([[-0.12, 0.03], [0.05, 0.03], [0.05, 0.004], [-0.12, 0.004]], 0.003, K.stal, 'm', 0.001, s * 0.043); }
      P.prof([[-0.08, 0.02], [-0.055, 0.02], [-0.055, 0.012], [-0.08, 0.012]], 0.05, K.jasny, 'm', 0.002, 0.062);
      // osłona lufy z podłużnymi otworami
      P.tocz([[0.14, 0.036], [0.17, 0.033], [0.6, 0.031], [0.61, 0.025]], 0, 0, K.stal, 20); for (let k = 0; k < 8; k++) for (let i = 0; i < 6; i++) { const a = (k / 8) * TAU; P.box(0.0025, 0.0095, 0.046, Math.cos(a) * 0.0318, Math.sin(a) * 0.0318, 0.21 + i * 0.066, K.czarny, 'm', 0, 0, a); }
      P.prof([[0.55, 0.03], [0.575, 0.03], [0.568, 0.078], [0.558, 0.078]], 0.006, K.stal, 'm', 0.001); P.prof([[-0.12, 0.074], [-0.09, 0.074], [-0.1, 0.105], [-0.108, 0.105]], 0.022, K.stal, 'm', 0.002);
    }
    // skrzynka z amunicją: zamki, napis, taśma z nabojami do komory
    P.prof([[-0.19, 0.015], [0.03, 0.015], [0.03, -0.13], [-0.19, -0.13]], 0.14, K.oliwka, 'm', 0.008, -0.175); P.prof([[-0.195, 0.028], [0.035, 0.028], [0.035, 0.012], [-0.195, 0.012]], 0.147, K.oliwka, 'm', 0.004, -0.175); P.drut([[-0.175, 0.028, -0.13], [-0.175, 0.05, -0.12], [-0.175, 0.05, -0.04], [-0.175, 0.028, -0.03]], 0.004, K.stal, 14, 6); P.box(0.03, 0.045, 0.004, -0.175, -0.01, 0.034, K.stal); P.box(0.0015, 0.018, 0.1, -0.246, -0.05, -0.08, K.piasek); P.box(0.002, 0.004, 0.08, -0.2465, -0.05, -0.08, K.czarny);
    for (let i = 0; i < 9; i++) { const u = i / 8, x = -0.17 + u * 0.12, y = 0.028 + Math.sin(u * Math.PI) * 0.042 - u * 0.005; naboj(P, x, y, -0.03, 0.0066, 0.075); P.box(0.012, 0.0025, 0.014, x, y + 0.0055, -0.045, K.stal); }
    // uchwyty z tyłu
    for (const h of handles) { P.daj(new THREE.LatheGeometry([[-0.062, 0], [-0.06, 0.013], [-0.03, 0.0165], [0.02, 0.015], [0.055, 0.0165], [0.06, 0.012], [0.062, 0]].map(([y, r]) => V2(Math.max(r, 1e-5), y)), 14).translate(h.x, h.y, h.z), K.orzech, 'd'); for (const dy of [0.066, -0.066]) P.box(0.026, 0.008, 0.026, h.x, h.y + dy, -h.z, K.stal); TR(P, [h.x, h.y + 0.066, h.z], [Math.sign(h.x) * (naj ? 0.05 : 0.03), 0.03, 0.18], 0.008, K.stal); TR(P, [h.x, h.y - 0.066, h.z], [Math.sign(h.x) * (naj ? 0.05 : 0.03), -0.035, 0.18], 0.008, K.stal); P.box(0.02, 0.014, 0.03, h.x * 0.72, h.y + 0.05, -h.z + 0.012, K.czerwony); }
    TR(P, [handles[0].x, handles[0].y + 0.066, handles[0].z], [handles[1].x, handles[1].y + 0.066, handles[1].z], 0.006, K.stal);
    return { T: czesc(T), P: czesc(P), L: naj ? czesc(L) : {} };
  });
  return { trojnog: siatki(o.T), korpus: siatki(o.P), lufy: siatki(o.L) };
}
const V2 = (x, y) => new THREE.Vector2(x, y);
// lufa z rozjaśnieniem od gorąca (osobny materiał na każde stanowisko)
export function lufaGeo(styl) { return zestaw('lufa_' + styl, () => { const B = new Bryla(); if (styl === 'minigun') for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; B.tocz([[0.03, 0.0115], [0.36, 0.0105], [0.62, 0.0095], [0.625, 0.008], [0.625, 0.0045], [0.6, 0.003]], Math.cos(a) * 0.043, Math.sin(a) * 0.043, [0.5, 0.52, 0.55], 10); } else B.tocz([[0.1, 0.014], [0.6, 0.0125], [0.602, 0.019], [0.64, 0.023], [0.645, 0.016], [0.63, 0.006]], 0, 0, [0.5, 0.52, 0.55], 14); return B.geo().m; }); }

// ---------- łuski wyrzucane z broni ----------
export class Luski {
  constructor(parent, map, ile = 90) {
    this.map = map; this.L = []; this.ile = ile; const B = new Bryla(); B.tocz([[-0.018, 0], [-0.018, 0.0056], [-0.016, 0.0056], [-0.0155, 0.0046], [-0.014, 0.0056], [0.01, 0.0052], [0.014, 0.0036], [0.018, 0.0036]], 0, 0, K.mosiadz, 8);
    this.mesh = new THREE.InstancedMesh(B.geo().m, MAT.m, ile); this.mesh.frustumCulled = false; this.mesh.count = 0; parent.add(this.mesh); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
  }
  rzuc(p, v, sk = 1) { if (this.L.length >= this.ile) this.L.shift(); this.L.push({ p: p.clone(), v: v.clone(), t: 0, sk, a: Math.random() * 6, w: 12 + Math.random() * 16, os: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize(), lezy: false }); }
  update(dt) {
    let n = 0; for (const o of this.L) { o.t += dt; if (o.t > 14) continue; if (!o.lezy) { o.v.y -= 9.81 * dt; o.p.addScaledVector(o.v, dt); o.a += o.w * dt; const y = this.map.surfaceAt(o.p.x, o.p.z) + 0.008; if (o.p.y < y) { o.p.y = y; if (o.v.y < -1.2) { o.v.y *= -0.3; o.v.x *= 0.5; o.v.z *= 0.5; } else { o.lezy = true; o.os.set(0, 1, 0); } } } this._m.compose(o.p, this._q.setFromAxisAngle(o.os, o.a), this._s.setScalar(o.sk)); this.mesh.setMatrixAt(n, this._m); this.L[n++] = o; }
    this.L.length = n; this.mesh.count = n; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.L.length = 0; this.mesh.count = 0; }
}
