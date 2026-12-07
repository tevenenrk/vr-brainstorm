import * as THREE from 'three';

// Miecz świetlny: rękojeść + świecące ostrze (rdzeń + poświata). Ostrze wzdłuż lokalnej osi −Z od punktu (0,0,0).
export const BLADE_LEN = 1.05;
export function makeSaber(hex, withHilt = true) {
  const g = new THREE.Group();
  if (withHilt) {
    const metal = new THREE.MeshLambertMaterial({ color: 0xb8bcc4 }), dark = new THREE.MeshLambertMaterial({ color: 0x24262c });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.24, 12).rotateX(Math.PI / 2), metal); hilt.position.z = 0.12; g.add(hilt);
    for (const z of [0.05, 0.11, 0.17]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.022, 12).rotateX(Math.PI / 2), dark); r.position.z = z; g.add(r); }
    const em = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.03, 12).rotateX(Math.PI / 2), dark); em.position.z = -0.005; g.add(em);
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: hex, toneMapped: false })); btn.position.set(0, 0.021, 0.08); g.add(btn);
  }
  const blade = new THREE.Group(); g.add(blade);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 1, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const glowMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 1.03, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.5), glowMat);
  const glow2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.06, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.5), glowMat.clone()); glow2.material.opacity = 0.18;
  blade.add(core, glow, glow2);
  const light = new THREE.PointLight(hex, 0.0, 4, 2); light.position.z = -0.5; blade.add(light);
  blade.scale.z = BLADE_LEN;
  g.userData = { blade, light, len: 0, hex };
  return g;
}
// wysuwanie / chowanie ostrza (k: 0..1)
export function setBlade(g, k) {
  const u = g.userData; u.len = k; u.blade.visible = k > 0.01; u.blade.scale.z = Math.max(0.001, k) * BLADE_LEN; u.light.intensity = k * 2.5;
}
// końce ostrza w świecie
export function bladeEnds(g, a, b) {
  g.updateWorldMatrix(true, false);
  a.set(0, 0, 0).applyMatrix4(g.matrixWorld);
  b.set(0, 0, -BLADE_LEN * Math.max(0.001, g.userData.len)).applyMatrix4(g.matrixWorld);
}
// najmniejsza odległość² między odcinkami p1-q1 i p2-q2
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
export function segSeg2(p1, q1, p2, q2, out1, out2) {
  _d1.subVectors(q1, p1); _d2.subVectors(q2, p2); _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = _d1.dot(_r);
    if (e <= 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = _d1.dot(_d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  _c1.copy(p1).addScaledVector(_d1, s); _c2.copy(p2).addScaledVector(_d2, t);
  if (out1) out1.copy(_c1); if (out2) out2.copy(_c2);
  return _c1.distanceToSquared(_c2);
}
