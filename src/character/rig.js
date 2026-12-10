import * as THREE from 'three';

// Szkielet humanoida wielokrotnego użytku (do wykorzystania w każdym trybie).
// Poza spoczynkowa: T-poza, oś Y w górę, postać patrzy w +Z, lewa strona postaci to +X.
// Wszystkie stawy w spoczynku mają obrót zerowy — ruch to wyłącznie lokalne kwaterniony stawów
// (+ przesunięcie bioder). Nazwy stawów jak w popularnych plikach mocap (Mixamo), więc animacje
// z plików BVH/JSON przenoszą się po nazwach (zob. motion.js).
// [nazwa, rodzic, przesunięcie od rodzica w metrach (wzrost ok. 1,75 m)]
export const SKELETON = [
  ['Hips', null, [0, 0.95, 0]],
  ['Spine', 'Hips', [0, 0.1, 0]],
  ['Spine1', 'Spine', [0, 0.12, 0]],
  ['Spine2', 'Spine1', [0, 0.13, 0]],
  ['Neck', 'Spine2', [0, 0.14, 0]],
  ['Head', 'Neck', [0, 0.09, 0]],
  ['HeadTop_End', 'Head', [0, 0.19, 0]],
  ...side('Left', 1), ...side('Right', -1),
];
function side(S, s) {
  return [
    [S + 'Shoulder', 'Spine2', [0.035 * s, 0.1, -0.005]],
    [S + 'Arm', S + 'Shoulder', [0.14 * s, 0, 0]],
    [S + 'ForeArm', S + 'Arm', [0.28 * s, 0, 0]],
    [S + 'Hand', S + 'ForeArm', [0.25 * s, 0, 0]],
    [S + 'HandEnd', S + 'Hand', [0.17 * s, 0, 0]],
    [S + 'UpLeg', 'Hips', [0.09 * s, -0.055, 0]],
    [S + 'Leg', S + 'UpLeg', [0, -0.42, 0]],
    [S + 'Foot', S + 'Leg', [0, -0.4, 0]],
    [S + 'ToeBase', S + 'Foot', [0, -0.055, 0.125]],
    [S + 'Toe_End', S + 'ToeBase', [0, 0, 0.07]],
  ];
}
export const JOINT_NAMES = SKELETON.map((j) => j[0]);
export const PARENT = Object.fromEntries(SKELETON.map(([n, p]) => [n, p]));
const PARENT_OF = PARENT;
export const REST = Object.fromEntries(SKELETON.map(([n, , o]) => [n, new THREE.Vector3(...o)]));
const isEnd = (n) => n.endsWith('_End') || n.endsWith('HandEnd');

// grubości części ciała (promień kapsuły) dla odcinka staw → dziecko
const LIMB = {
  Hips: 0.085, Spine: 0.09, Spine1: 0.1, Spine2: 0.1, Neck: 0.045, Head: 0,
  Shoulder: 0.045, Arm: 0.048, ForeArm: 0.04, Hand: 0, UpLeg: 0.064, Leg: 0.05, Foot: 0, ToeBase: 0.032,
};
const limbR = (n) => LIMB[n] ?? LIMB[n.replace(/^(Left|Right)/, '')] ?? 0.03;

export class Rig {
  // opts: { height (m), body (kolor), joints (kolor stawów), showJoints, shadows }
  constructor(opts = {}) {
    const o = { height: 1.75, body: 0xd8c8b0, joint: 0xff7a2a, showJoints: true, shadows: true, ...opts };
    this.root = new THREE.Group(); this.root.name = 'rig';
    this.scale = o.height / 1.75; this.root.scale.setScalar(this.scale);
    this.bones = {}; this.jointMeshes = []; this.bodyMeshes = [];
    const bodyM = new THREE.MeshStandardMaterial({ color: o.body, roughness: 0.55, metalness: 0.05 });
    const jointM = new THREE.MeshStandardMaterial({ color: o.joint, roughness: 0.35, emissive: o.joint, emissiveIntensity: 0.25 });
    this.bodyMat = bodyM; this.jointMat = jointM;
    for (const [n, p, off] of SKELETON) {
      const b = new THREE.Group(); b.name = n; b.position.set(...off);
      (p ? this.bones[p] : this.root).add(b); this.bones[n] = b;
    }
    const add = (parent, mesh, joint) => { mesh.castShadow = o.shadows; mesh.receiveShadow = o.shadows; parent.add(mesh); (joint ? this.jointMeshes : this.bodyMeshes).push(mesh); mesh.userData.joint = parent.name; return mesh; };
    // segmenty ciała: kapsuła od stawu do każdego dziecka (dziecko-koniec też)
    for (const [n, p] of SKELETON) {
      if (!p) continue;
      const r = limbR(p), off = REST[n], L = off.length();
      if (r <= 0 || L < 1e-3) continue;
      if (p === 'Spine2' && /Shoulder/.test(n)) continue;          // barki rysujemy osobno
      if (p === 'Hips' && /UpLeg/.test(n)) continue;
      const g = new THREE.CapsuleGeometry(r, Math.max(0.001, L - r * 1.6), 6, 14);
      g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), off.clone().normalize()));
      add(this.bones[p], new THREE.Mesh(g, bodyM));
    }
    // miednica, klatka, barki, głowa, dłonie, stopy
    add(this.bones.Hips, new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(0.15, 0.1, 0.1).translate(0, -0.02, 0), bodyM));
    add(this.bones.Spine2, new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14).scale(0.17, 0.14, 0.11).translate(0, 0.06, 0.005), bodyM));
    for (const s of [1, -1]) {
      const S = s > 0 ? 'Left' : 'Right';
      const sh = new THREE.CapsuleGeometry(0.045, 0.12, 6, 12).rotateZ(Math.PI / 2).translate(0.07 * s, 0.0, 0);
      add(this.bones[S + 'Shoulder'], new THREE.Mesh(sh, bodyM));
      add(this.bones[S + 'Hand'], new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.09).translate(0.085 * s, 0, 0.0), bodyM));
      const th = new THREE.CapsuleGeometry(0.014, 0.05, 4, 8).rotateZ(Math.PI / 2).rotateY(-0.7 * s).translate(0.03 * s, 0, 0.05);
      add(this.bones[S + 'Hand'], new THREE.Mesh(th, bodyM));
      add(this.bones[S + 'Foot'], new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.17).translate(0, -0.035, 0.045), bodyM));
      add(this.bones[S + 'ToeBase'], new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.08).translate(0, -0.0175 * 0 - 0.0, 0.035), bodyM));
    }
    add(this.bones.Head, new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18).scale(0.085, 0.11, 0.1).translate(0, 0.08, 0.01), bodyM));
    // „nos”, żeby było widać, gdzie patrzy
    add(this.bones.Head, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 10).rotateX(Math.PI / 2).translate(0, 0.07, 0.115), bodyM));
    // stawy
    const js = new THREE.SphereGeometry(1, 14, 10);
    for (const [n, p] of SKELETON) {
      if (isEnd(n) || n === 'Hips') continue;
      const p2 = PARENT_OF[n], r = Math.max(0.03, Math.min(0.075, Math.max(limbR(n), p2 ? limbR(p2) : 0) * 1.12));
      add(this.bones[n], new THREE.Mesh(js, jointM), true).scale.setScalar(r);
    }
    this.setJointsVisible(o.showJoints);
    this.reset();
  }
  setJointsVisible(v) { for (const m of this.jointMeshes) m.visible = v; this.jointsVisible = v; }
  setBodyVisible(v) { for (const m of this.bodyMeshes) m.visible = v; }
  setBodyOpacity(a) { this.bodyMat.transparent = a < 1; this.bodyMat.opacity = a; this.bodyMat.depthWrite = a >= 1; }
  // poza spoczynkowa (T-poza)
  reset() { for (const n of JOINT_NAMES) { this.bones[n].quaternion.identity(); this.bones[n].position.copy(REST[n]); } }
  // pose: { rot: { nazwa: Quaternion }, hips: Vector3 (opcjonalnie, w metrach dla wzrostu 1,75) }
  apply(pose) {
    for (const n in pose.rot) { const b = this.bones[n]; if (b) b.quaternion.copy(pose.rot[n]); }
    if (pose.hips) this.bones.Hips.position.copy(pose.hips);
  }
  // obecna poza (kopie) — do płynnego przejścia między ruchami
  capture() {
    const rot = {}; for (const n of JOINT_NAMES) rot[n] = this.bones[n].quaternion.clone();
    return { rot, hips: this.bones.Hips.position.clone() };
  }
  worldPos(n, out = new THREE.Vector3()) { return this.bones[n].getWorldPosition(out); }
}

// mieszanie dwóch póz (t = 0 → a, 1 → b)
export function blendPose(a, b, t, out = { rot: {}, hips: new THREE.Vector3() }) {
  for (const n of JOINT_NAMES) {
    const qa = a.rot[n], qb = b.rot[n];
    if (!qa && !qb) continue;
    (out.rot[n] ||= new THREE.Quaternion()).copy(qa || IDQ).slerp(qb || IDQ, t);
  }
  out.hips.copy(a.hips || REST.Hips).lerp(b.hips || REST.Hips, t);
  return out;
}
const IDQ = new THREE.Quaternion();
