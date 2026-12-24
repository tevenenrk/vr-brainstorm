import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Oszczędne rysowanie: jedna geometria trzyma kilka wersji (dokładną, lżejsze i uproszczoną do cieni), a przed rysowaniem
// wybierany jest zakres trójkątów. Cienie rysują całą scenę drugi raz, więc uproszczony kształt w cieniu daje najwięcej.

// skleja wersje w jedną geometrię (same położenia — materiał ma płaskie cieniowanie); zwraca ją z listą zakresów
export function geoWersje(wersje) {
  const poz = [], idx = [], zakresy = [];
  for (const w of wersje) {
    const s = new THREE.BufferGeometry(); s.setAttribute('position', w.attributes.position); if (w.index) s.setIndex(w.index);
    const g = mergeVertices(s, 1e-3), b = poz.length / 3, od = idx.length;
    for (const v of g.attributes.position.array) poz.push(v); for (const i of g.index.array) idx.push(i + b); zakresy.push([od, idx.length - od]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setIndex(idx); g.userData.zakresy = zakresy; g.setDrawRange(...zakresy[0]); return g;
}
const zlacz = (l) => { const p = [], i = []; for (const g of l) { const b = p.length / 3; for (const v of g.attributes.position.array) p.push(v); const n = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const k of n) i.push(k + b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); return g; };
const stozek = (r, h, n, y) => new THREE.ConeGeometry(r, h, n, 1, true).translate(0, y, 0), pien = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 3, 1, true).translate(0, h / 2, 0);

// wersje: [z bliska, zwykła, z daleka, cień]
const skala = (k, l) => l.map((g) => g.scale(k, k, k));
export const iglak = (dokladny, k = 1) => geoWersje([dokladny, ...skala(k, [zlacz([stozek(7, 15, 5, 11), stozek(5, 11, 5, 18), pien(1, 1.4, 5)]), zlacz([stozek(7.2, 15, 4, 11), stozek(5, 11, 4, 18)]), stozek(6.6, 20, 4, 13.5)])]);
export const lisciaste = (dokladny, k = 1) => geoWersje([dokladny, ...skala(k, [zlacz([new THREE.IcosahedronGeometry(7.5, 0).translate(0, 12, 0), pien(1.1, 1.5, 6)]), new THREE.IcosahedronGeometry(7.6, 0).translate(0, 12, 0), new THREE.OctahedronGeometry(8, 0).translate(0, 12, 0)])]);

const _s = new THREE.Vector3(), _k = new THREE.Vector3();
// progi: odległości (w jednostkach modelu), od których wchodzi kolejna wersja; ostatni zakres geometrii to cień
export function zWersjami(mesh, progi = [700, 1900]) {
  let klatka = -1, wer = 0;
  mesh.onBeforeRender = (r, sc, kam, g) => {
    const f = r.info.render.frame; // oboje oczu dostaje tę samą wersję
    if (f !== klatka) {
      klatka = f; if (!mesh.boundingSphere) mesh.computeBoundingSphere(); const sk = mesh.matrixWorld.getMaxScaleOnAxis();
      _s.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld); _k.setFromMatrixPosition(kam.matrixWorld); const d = _s.distanceTo(_k) / sk - mesh.boundingSphere.radius * 0.8;
      let w = 0; while (w < progi.length && d > progi[w] * (wer > w ? 0.94 : 1.06)) w++; wer = w;
    }
    const z = g.userData.zakresy; g.setDrawRange(z[wer][0], z[wer][1]);
  };
  cienZ(mesh, mesh.geometry.userData.zakresy.length - 1); return mesh;
}
function cienZ(mesh, nr) {
  mesh.onBeforeShadow = (r, o, k, kc, g) => { const z = g.userData.zakresy[nr]; g.setDrawRange(z[0], z[1]); };
  mesh.onAfterShadow = (r, o, k, kc, g) => { const z = g.userData.zakresy[0]; g.setDrawRange(z[0], z[1]); };
}
// teren na siatce (nx × nz pól): w cieniu co drugi wierzchołek
export function cienTerenu(mesh, nx, nz) {
  const g = mesh.geometry, a = g.index.array, n = a.length, w = nx + 1, d = [];
  for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i += 2) { const p = j * w + i, q = p + 2, r = p + 2 * w, s = r + 2; d.push(p, r, q, q, r, s); }
  const o = new Uint32Array(n + d.length); o.set(a); o.set(d, n); g.setIndex(new THREE.BufferAttribute(o, 1)); g.userData.zakresy = [[0, n], [n, d.length]]; g.setDrawRange(0, n); cienZ(mesh, 1);
}
// podział listy drzew na kępy (osobne siatki): dalsze rysują się lżej, a niewidoczne wcale
export function kepy(lista, klucz) { const m = new Map(); for (const t of lista) { const k = klucz(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); } return [...m.values()]; }
