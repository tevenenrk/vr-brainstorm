import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../assety-vr/biblioteka/meshopt_decoder.module.js';
import { BONE_DEF, createProcAnim } from '../../assety-vr/biblioteka/procanim/procanim.js';
import { createRetargeter } from '../../assety-vr/biblioteka/procanim/retarget.js';
import { PALCE, GESTY } from '../../assety-vr/biblioteka/procanim/gesty.js';
import { SKELETON, REST, JOINT_NAMES } from './rig.js';

// Postacie z takielunkiem (ASSETY_VR, GLB ze szkieletem Mixamo) sterowane szkieletem z rig.js.
// Każdy ruch trybu „Postać” (stanie, chód, pliki BVH/JSON/CSV) idzie: Rig → źródło dla retarget.js → model GLB.
// Ruchy z paczki (ProcAnim: taniec, siadanie, gesty…) najpierw ustawiają Rig (copyProcAnim), więc trafiają tą samą drogą.

export const BAZA = './assety-vr/gotowe/';
const myName = (n) => n.replace(/(Left|Right)Hand_End$/, '$1HandEnd');
const BI = {}; BONE_DEF.forEach(([n], i) => { BI[n] = i; });
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
// układ dłoni jak w procanim.js: Y wzdłuż palców, Z w stronę kciuka; w T-pozie z rig.js dłonie leżą wnętrzem w dół, kciuk z przodu
const HF = {
  Left: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))),
  Right: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1))),
};
const frameOf = (n) => { const m = n.match(/^(Left|Right)Hand(_End)?$/); return m ? HF[m[1]] : null; };

// pozycje i obroty stawów Rig w układzie rig.root (metry dla wzrostu 1,75)
function rigWorld(local, P, Q) {
  for (let i = 0; i < SKELETON.length; i++) {
    const n = SKELETON[i][0], p = SKELETON[i][1], b = local(n);
    if (!p) { P[n].copy(b.position); Q[n].copy(b.quaternion); continue; }
    P[n].copy(b.position).applyQuaternion(Q[p]).add(P[p]); Q[n].copy(Q[p]).multiply(b.quaternion);
  }
}
const RP = {}, RQ = {}; for (const n of JOINT_NAMES) { RP[n] = V(); RQ[n] = Q(); }
rigWorld((n) => ({ position: REST[n], quaternion: Q() }), RP, RQ);

// „źródło” w formacie createProcAnim(), czytane przez retarget.js
export function rigSource(rig) {
  const NB = BONE_DEF.length;
  const rest = { P: Array.from({ length: NB }, V), Q: Array.from({ length: NB }, Q) }, cur = { P: Array.from({ length: NB }, V), Q: Array.from({ length: NB }, Q) };
  BONE_DEF.forEach(([n], i) => { const m = myName(n), f = frameOf(n); rest.P[i].copy(RP[m]); rest.Q[i].copy(RQ[m]); if (f) rest.Q[i].multiply(f); });
  const P = {}, Qw = {}; for (const n of JOINT_NAMES) { P[n] = V(); Qw[n] = Q(); }
  const kosc = (n) => rig.bones[n], ZR = BONE_DEF.map(([n]) => ({ m: myName(n), f: frameOf(n) }));
  const src = {
    boneRest: rest, boneWorld: cur, rig: new THREE.Object3D(), armLength: REST.LeftForeArm.length() + REST.LeftHand.length(),
    fingers: { L: PALCE.luzno.slice(), R: PALCE.luzno.slice() }, reach: null,
    sync() {   // co klatkę dla każdej postaci: nazwy i układy dłoni policzone raz (ZR), bez wyrażeń regularnych i funkcji tworzonych w locie
      rigWorld(kosc, P, Qw);
      for (let i = 0; i < NB; i++) { const z = ZR[i]; cur.P[i].copy(P[z.m]); cur.Q[i].copy(Qw[z.m]); if (z.f) cur.Q[i].multiply(z.f); }
    },
  };
  src.sync();
  return src;
}

// ---------- ProcAnim z paczki → Rig ----------
export function createPackMotion() {
  const pa = createProcAnim({ mannequin: false, stool: true, rootMotion: false });
  const RPa = pa._debug.REST_P, RQa = pa._debug.REST_Q;
  const legPa = RPa[BI.Hips].y - RPa[BI.LeftFoot].y, legMe = RP.Hips.y - RP.LeftFoot.y, k = legMe / legPa;
  const W = {}; for (const n of JOINT_NAMES) W[n] = Q();
  const tq = Q(), inv = Q(), rq = Q(), hp = V();
  // poza z ProcAnim → lokalne obroty Rig (różnica względem T-pozy, ta sama dla obu szkieletów)
  function toPose(out) {
    pa.rig.updateMatrix(); rq.copy(pa.rig.quaternion);
    for (const n of JOINT_NAMES) {
      const i = BI[n] ?? BI[n.replace('HandEnd', 'Hand_End')];
      if (i === undefined) { W[n].copy(W[parentOf(n)] || rq); continue; }
      W[n].copy(rq).multiply(pa.boneWorld.Q[i]).multiply(inv.copy(RQa[i]).invert());
    }
    for (const [n, p] of SKELETON) out.rot[n].copy(p ? tq.copy(W[p]).invert().multiply(W[n]) : W[n]);
    hp.copy(pa.boneWorld.P[0]).sub(RPa[0]).applyQuaternion(rq).multiplyScalar(k);
    out.hips.copy(REST.Hips).add(hp);
    return out;
  }
  const gesty = Object.entries(GESTY).filter(([, g]) => !g.cel && !g.oburacz).map(([n, g]) => ({ nazwa: n, opis: g.opis }));
  return { pa, toPose, gesty, object3D: pa.object3D, k };
}
const PARENT_OF = Object.fromEntries(SKELETON.map(([n, p]) => [n, p]));
const parentOf = (n) => PARENT_OF[n];

// ---------- wczytywanie modeli ----------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let katalog = null;
export async function catalog() {
  if (katalog) return katalog;
  try { const r = await fetch(BAZA + 'katalog.json'); katalog = (await r.json()).modele.filter((m) => m.szkielet === 'humanoid'); }
  catch (e) { console.warn(e); katalog = []; }
  return katalog;
}

// Ściąga plik postaci do pamięci przeglądarki, żeby późniejsze loadSkin nie czekało na sieć.
export const uprzedz = async (nazwa) => { const i = (await catalog()).find((m) => m.nazwa === nazwa); if (i) await (await fetch(BAZA + i.plik)).arrayBuffer(); };

// Postać GLB podpięta pod Rig. src: nazwa z katalogu albo { name, buffer } (plik użytkownika).
export async function loadSkin(src, rig, opts = {}) {
  let gltf, info = null, name;
  if (typeof src === 'string') {
    info = (await catalog()).find((m) => m.nazwa === src); if (!info) throw new Error(`Nie ma postaci „${src}”`);
    gltf = await loader.loadAsync(BAZA + info.plik); name = info.opis;
  } else {
    gltf = await new Promise((res, rej) => loader.parse(src.buffer, '', res, rej)); name = src.name.replace(/\.glb$/i, '');
  }
  const model = gltf.scene;
  let skinned = 0, tris = 0; const mats = new Set();
  model.traverse((o) => {
    if (o.isSkinnedMesh) skinned++;
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      for (const m of [].concat(o.material)) { mats.add(m); m.userData.op = m.opacity; m.userData.tr = m.transparent; }
    }
  });
  if (!skinned) throw new Error('W pliku nie ma postaci ze szkieletem (SkinnedMesh)');
  // model z innym przodem / skalą (plik użytkownika): postać ma stać na podłodze i mieć ok. 1,7 m
  const source = rigSource(rig), arm0 = source.armLength;
  const fingers = info ? info.palce !== 'zacisniete' : true;
  const rt = createRetargeter(model, source, { followRoot: false, fingers });
  const holder = new THREE.Group(); holder.name = 'skin:' + name; holder.add(model);
  const skin = {
    name, info, holder, model, rt, source, tris: Math.round(tris), missing: rt.missing.filter((n) => !/End$|ToeBase/.test(n)),
    anims: gltf.animations.map((a) => a.name),
    update(fingersL, fingersR, reach, armLength) {
      source.sync();
      if (fingersL) source.fingers.L = fingersL; else source.fingers.L = PALCE.luzno;
      if (fingersR) source.fingers.R = fingersR; else source.fingers.R = PALCE.luzno;
      source.reach = reach || null; source.armLength = armLength || arm0;
      rt.update();
    },
    setOpacity(a) { for (const m of mats) { m.transparent = a < 1 ? true : m.userData.tr; m.opacity = a < 1 ? a * m.userData.op : m.userData.op; m.depthWrite = a >= 1; m.needsUpdate = true; } },
    dispose() {
      holder.removeFromParent();
      model.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); } });
    },
  };
  skin.update();
  return skin;
}
