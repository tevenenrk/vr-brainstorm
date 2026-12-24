import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Wspólne przyspieszenia dla wszystkich trybów (wystarczy zaimportować).

// Położenie słuchacza i dźwięków trójwymiarowych: three.js przelicza je przy każdym odświeżeniu sceny (nawet 2–3 razy na klatkę).
// Tu najwyżej co 40 ms; przejścia i tak są wygładzane, więc różnicy nie słychać.
for (const K of [THREE.AudioListener, THREE.PositionalAudio]) {
  const stare = K.prototype.updateMatrixWorld, zwykle = THREE.Object3D.prototype.updateMatrixWorld;
  K.prototype.updateMatrixWorld = function (f) { const t = performance.now(); if (this._ostatnio !== undefined && t - this._ostatnio < 40 && t >= this._ostatnio) { zwykle.call(this, f); return; } this._ostatnio = t; stare.call(this, f); };
}

// Karta graficzna uczy się rysować każdy rodzaj materiału przy pierwszym użyciu i wtedy obraz potrafi przyciąć.
// Tu dzieje się to z wyprzedzeniem, także dla rzeczy jeszcze ukrytych.
export function rozgrzej(renderer, scena, kamera) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) { try { renderer.compile(scena, kamera); } catch (e) { console.warn('rozgrzewka', e.message); } return Promise.resolve(); }
  try { return Promise.resolve(renderer.compileAsync(scena, kamera)).catch(() => {}); } catch (e) { console.warn('rozgrzewka', e.message); return Promise.resolve(); }
}

// Skleja nieruchome względem siebie części (bezpośrednie dzieci grupy, bez tekstur) w jedną siatkę z kolorami w wierzchołkach.
// Dziesiątki drobnych klocków to dziesiątki osobnych poleceń rysowania dla każdego oka — po sklejeniu jest jedno.
const wspolne = new Map();
export function sklej(grupa) {
  const paczki = new Map(), c = new THREE.Color();
  for (const m of [...grupa.children]) {
    const t = m.material; if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.children.length || !m.visible || Array.isArray(t) || !(t.isMeshLambertMaterial || t.isMeshBasicMaterial)) continue;
    if (t.map || t.transparent || t.stencilWrite || (t.emissive && t.emissive.getHex()) || Object.keys(m.userData).length) continue;
    m.updateMatrix(); if (m.matrix.determinant() < 0) continue;
    const k = [t.type, t.side, t.toneMapped, t.fog, m.castShadow, m.receiveShadow, m.renderOrder].join(); let p = paczki.get(k); if (!p) paczki.set(k, p = []); p.push(m);
  }
  for (const [k, L] of paczki) {
    if (L.length < 2) continue;
    const geo = L.map((m) => {
      let g = m.geometry; const plaski = m.material.flatShading; g = plaski && g.index ? g.toNonIndexed() : g.clone(); if (plaski) g.computeVertexNormals();
      const kol = m.material.vertexColors ? g.attributes.color : null, n = g.attributes.position.count, C = new Float32Array(n * 3); c.copy(m.material.color);
      for (let i = 0; i < n; i++) { C[i * 3] = c.r * (kol ? kol.getX(i) : 1); C[i * 3 + 1] = c.g * (kol ? kol.getY(i) : 1); C[i * 3 + 2] = c.b * (kol ? kol.getZ(i) : 1); }
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.morphAttributes = {};
      if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
      return g.applyMatrix4(m.matrix);
    });
    const razem = mergeGeometries(geo); if (!razem) continue;
    const w = L[0], t = w.material; let mat = wspolne.get(k);
    if (!mat) wspolne.set(k, mat = new (t.isMeshBasicMaterial ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ vertexColors: true, side: t.side, toneMapped: t.toneMapped, fog: t.fog }));
    const s = new THREE.Mesh(razem, mat); s.castShadow = w.castShadow; s.receiveShadow = w.receiveShadow; s.renderOrder = w.renderOrder;
    for (const m of L) { grupa.remove(m); m.geometry.dispose(); } for (const g of geo) g.dispose();
    grupa.add(s);
  }
  return grupa;
}

// Usuwa obiekt ze sceny i zwalnia jego kształty z pamięci karty (samo scene.remove ich nie zwalnia).
// Kształt używany jeszcze gdzie indziej three.js wczyta sobie ponownie.
export function wyrzuc(o) {
  o.removeFromParent();
  o.traverse((m) => { m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); });
}
