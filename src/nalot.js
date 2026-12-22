import * as THREE from 'three';
import { dopasuj } from './modele.js';

// Nalot własnego lotnictwa w trybie artylerii: klucz trzech samolotów przelatuje nad celem i zrzuca bomby.
const G = 9.81, V = 150, WYS = 210;
export class Nalot {
  constructor(lod, parent, terrain) {
    this.terrain = terrain; this.parent = parent; this.samoloty = []; this.bomby = []; this.cd = 0; this.PRZERWA = 25;
    this.onImpact = null; this.onStart = null; this.lod = lod;
    this.w = lod.warstwa({ model: 'mysliwiec_brytyjski', rodzic: parent, dopasuj: dopasuj(3, 0, 0, -4.6, 0), jasnosc: 1.35, maxPelnych: 3 });
    // prosty kształt na czas wczytywania i przy wyłączonych modelach
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 18, -3, 0, -16, 3, 0, -16, -19, 0, 0, 19, 0, 0, 0, 0, 9, 0, 0, -10, 0, 8, -17, 0, 0, -17], 3)); g.computeVertexNormals();
    this.prosty = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x8a8468, side: THREE.DoubleSide, flatShading: true }), 6); this.prosty.frustumCulled = false; this.prosty.count = 0; this.prosty.castShadow = true; parent.add(this.prosty);
    this.bombMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.3, 4, 2, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2a2a28 }), 40); this.bombMesh.frustumCulled = false; this.bombMesh.count = 0; parent.add(this.bombMesh);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1); this._e = new THREE.Euler();
  }
  wyczysc() { this.samoloty = []; this.bomby = []; this.cd = 0; }
  // cel w układzie mapy; lot od wioski w stronę wroga (−Z)
  start(cel) {
    if (this.cd > 0) return false;
    this.cd = this.PRZERWA;
    for (let k = 0; k < 3; k++) { const bok = k === 0 ? 0 : k === 1 ? -1 : 1; this.samoloty.push({ x: cel.x + bok * 52, y: this.terrain.surfaceAt(cel.x, cel.z) + WYS + bok * 6, z: cel.z + 1500 + Math.abs(bok) * 45, cz: cel.z, zrzut: 0, wob: Math.random() * 6, t: 0 }); }
    this.onStart?.(); return true;
  }
  update(dt) {
    this.cd = Math.max(0, this.cd - dt); const m = this._m, w = this.w; let n = 0;
    const T = Math.sqrt(2 * WYS / G);
    w.zacznij();
    for (const s of this.samoloty) {
      s.t += dt; s.z -= V * dt; const po = s.cz - s.z; if (po > 200) s.y += Math.min(60, (po - 200) * 0.12) * dt;
      // 4 bomby tak, żeby spadały wokół celu
      while (s.zrzut < 4 && s.z - s.cz < V * T + 55 - s.zrzut * 36) { this.bomby.push({ p: new THREE.Vector3(s.x + (Math.random() - 0.5) * 10, s.y - 4, s.z), v: new THREE.Vector3(0, 0, -V) }); s.zrzut++; }
      this._e.set(po > 200 ? -0.12 : 0, Math.PI, Math.sin(s.t * 0.9 + s.wob) * 0.07); m.compose(new THREE.Vector3(s.x, s.y + Math.sin(s.t * 0.7 + s.wob) * 2, s.z), this._q.setFromEuler(this._e), this._s);
      if (n < 6) this.prosty.setMatrixAt(n++, m);
      w.dodaj(m.elements, 0, 1, 1, 1);
    }
    this.samoloty = this.samoloty.filter((s) => s.z > -2300);
    this.prosty.count = this.lod.aktywne(w) ? 0 : n; this.prosty.instanceMatrix.needsUpdate = true;
    for (let i = this.bomby.length - 1; i >= 0; i--) {
      const b = this.bomby[i]; b.v.y -= G * dt; b.p.addScaledVector(b.v, dt);
      if (b.p.y <= this.terrain.surfaceAt(b.p.x, b.p.z)) { b.p.y = this.terrain.surfaceAt(b.p.x, b.p.z); this.bomby.splice(i, 1); this.onImpact?.(b.p); }
    }
    this.bombMesh.count = Math.min(40, this.bomby.length);
    for (let i = 0; i < this.bombMesh.count; i++) { const b = this.bomby[i]; this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.v.clone().normalize()); this.bombMesh.setMatrixAt(i, m.compose(b.p, this._q, this._s)); }
    this.bombMesh.instanceMatrix.needsUpdate = true;
  }
}
