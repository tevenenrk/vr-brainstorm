// Przenoszenie ruchu z ProcAnim na dowolną postać ze szkieletem humanoidalnym (Mixamo, Ready Player Me, VRoid po zmapowaniu nazw…).
// Działa na żywo, co klatkę. Uwzględnia inną pozę bazową (T / A), skalę modelu i proporcje kości.
//
//   import { createProcAnim } from './procanim.js';
//   import { createRetargeter } from './retarget.js';
//   const ch = createProcAnim({ mannequin: false });            // sam szkielet
//   const rt = createRetargeter(gltf.scene, ch);                // gltf.scene = Twoja postać
//   scene.add(ch.object3D, gltf.scene);
//   // w pętli: ch.update(dt); rt.update();
//
// Założenia: model stoi pionowo (Y w górę) i patrzy w +Z w swoim układzie (inaczej: opts.rotateY).
// Nazwy kości dopasowuje automatycznie do Mixamo („mixamorig:Hips”, „mixamorigHips”, „Hips”…);
// inne nazewnictwo: opts.names = { Hips: 'pelvis', Spine: 'spine_01', LeftArm: 'upperarm_l', … }.

import * as THREE from 'three';
import { BONE_DEF } from './procanim.js';

// ===== KONFIGURACJA =====
const CHILD = { // kość → kość wyznaczająca jej kierunek (do wyrównania pozy bazowej)
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot',
  Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head',
};
const ALIASES = { // dodatkowe popularne nazwy (po normalizacji)
  Hips: ['pelvis', 'hip', 'hips'], Spine: ['spine', 'spine01'], Spine1: ['chest', 'spine02', 'spine1'], Spine2: ['upperchest', 'spine03', 'spine2'],
  Neck: ['neck', 'neck01'], Head: ['head'],
  LeftShoulder: ['leftshoulder', 'claviclel', 'lshoulder', 'shoulderl'], LeftArm: ['leftarm', 'upperarml', 'leftupperarm', 'larm'], LeftForeArm: ['leftforearm', 'lowerarml', 'leftlowerarm', 'lforearm'], LeftHand: ['lefthand', 'handl', 'lhand'],
  RightShoulder: ['rightshoulder', 'clavicler', 'rshoulder', 'shoulderr'], RightArm: ['rightarm', 'upperarmr', 'rightupperarm', 'rarm'], RightForeArm: ['rightforearm', 'lowerarmr', 'rightlowerarm', 'rforearm'], RightHand: ['righthand', 'handr', 'rhand'],
  LeftUpLeg: ['leftupleg', 'thighl', 'leftupperleg', 'lthigh'], LeftLeg: ['leftleg', 'calfl', 'leftlowerleg', 'lshin'], LeftFoot: ['leftfoot', 'footl', 'lfoot'], LeftToeBase: ['lefttoebase', 'balll', 'lefttoes', 'ltoe'],
  RightUpLeg: ['rightupleg', 'thighr', 'rightupperleg', 'rthigh'], RightLeg: ['rightleg', 'calfr', 'rightlowerleg', 'rshin'], RightFoot: ['rightfoot', 'footr', 'rfoot'], RightToeBase: ['righttoebase', 'ballr', 'righttoes', 'rtoe'],
};
const norm = n => n.toLowerCase().replace(/^mixamorig\d*[:_]?/, '').replace(/[^a-z0-9]/g, '');

/**
 * @param {THREE.Object3D} target  korzeń postaci (np. gltf.scene) zawierający SkinnedMesh
 * @param {object} source          obiekt z createProcAnim()
 * @param {object} [opts]          { names: {NazwaMixamo: nazwaKości}, rotateY: rad, followRoot: true, fingers: false = nie ruszaj palców (np. dłoń wymodelowana w pięść) }
 */
export function createRetargeter(target, source, opts = {}) {
  let skinned = null; target.traverse(o => { if (!skinned && o.isSkinnedMesh) skinned = o; });
  if (!skinned) throw new Error('retarget: w modelu nie ma SkinnedMesh');
  const skel = skinned.skeleton, byNorm = {};
  for (const b of skel.bones) byNorm[norm(b.name)] = b;
  const BI = {}; BONE_DEF.forEach(([n], i) => { BI[n] = i; });
  const map = {}, missing = [];
  for (const [n] of BONE_DEF) {
    if (n.endsWith('_End')) continue;
    let tb = null;
    if (opts.names && opts.names[n]) tb = skel.bones.find(b => b.name === opts.names[n]) || null;
    if (!tb) tb = byNorm[norm(n)] || null;
    if (!tb && ALIASES[n]) for (const a of ALIASES[n]) { if (byNorm[a]) { tb = byNorm[a]; break; } }
    if (tb) map[n] = tb; else missing.push(n);
  }
  if (!map.Hips) throw new Error('retarget: nie znaleziono kości bioder (Hips) — podaj opts.names');

  // poza bazowa celu z macierzy wiązania (skeleton.pose() psuje modele ze skalą armatury, np. 0,01 z Mixamo).
  // Zakłada, że w chwili wiązania (wczytania) korzeń modelu był w położeniu zerowym.
  const bindM = b => new THREE.Matrix4().copy(skel.boneInverses[skel.bones.indexOf(b)]).invert();
  const relQ = b => { const q = new THREE.Quaternion(); bindM(b).decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
  const relP = b => new THREE.Vector3().setFromMatrixPosition(bindM(b));
  const rootInvM = new THREE.Matrix4();
  const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.rotateY || 0);
  const SRQ = source.boneRest.Q, SRP = source.boneRest.P, SQ = source.boneWorld.Q, SP = source.boneWorld.P;
  const info = new Map();
  for (const [n, tb] of Object.entries(map)) {
    const bindQ = relQ(tb), corr = new THREE.Quaternion();
    const c = CHILD[n];
    if (c && map[c]) { // wyrównaj kierunek kości do pozy T źródła (np. poza A → T)
      const tDir = relP(map[c]).sub(relP(tb)).normalize();
      const sDir = SRP[BI[c]].clone().sub(SRP[BI[n]]).normalize().applyQuaternion(yawQ);
      corr.setFromUnitVectors(tDir, sDir);
    }
    // offset = (obrót źródła w pozie T)^-1 · (cel ustawiony w pozę T)
    const srcRest = yawQ.clone().multiply(SRQ[BI[n]]);
    info.set(tb, { n, off: srcRest.invert().multiply(corr.multiply(bindQ)) });
  }
  // ===== ASSETY_VR: DŁONIE I PALCE =====
  // Układ dłoni jak w procanim.js: Y wzdłuż palców, Z w stronę kciuka, wnętrze dłoni = +X lewej / −X prawej.
  const PALM = [0.03, 0.86];   // miejsce chwytu w układzie dłoni: odsunięcie od środka dłoni (m), część drogi od nadgarstka do nasady palców
  const JOINTS = [1.35, 1.6, 0.95], SPREAD = [0, 0.16, 0.03, -0.09, -0.2];   // rad przy pełnym zgięciu / rozstawie
  const hand = {}, fingerInfo = new Map();
  for (const [s, side, sg] of [['L', 'Left', 1], ['R', 'Right', -1]]) {
    const hb = map[side + 'Hand']; if (!hb) continue;
    const seg = (f) => [1, 2, 3].map(k => byNorm[(side + 'hand' + f + k).toLowerCase()]).filter(Boolean), F = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map(seg), H0 = relP(hb), knuck = F.slice(1).filter(x => x.length).map(x => relP(x[0]));
    const fore = map[side + 'ForeArm'], Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), foreDir = fore ? H0.clone().sub(relP(fore)).normalize() : new THREE.Vector3(sg, 0, 0);
    if (knuck.length) { for (const k of knuck) Y.add(k); Y.divideScalar(knuck.length).sub(H0).normalize(); } else Y.copy(foreDir);
    if (F[1].length && F[4].length) Z.subVectors(relP(F[1][0]), relP(F[4][0]));                 // wskazujący − mały
    else if (F[0].length && F[4].length) Z.subVectors(relP(F[0][0]), relP(F[4][0]));
    else if (F[0].length) { Z.subVectors(relP(F[0][0]), H0); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); Z.applyAxisAngle(Y, -sg * 0.35); }   // nasada kciuka leży trochę od strony wnętrza dłoni
    else { const cf = fore ? info.get(fore) : null; Z.set(0, 0, 1); if (cf) { const c = SRQ[BI[side + 'ForeArm']].clone().premultiply(yawQ).multiply(cf.off).multiply(relQ(fore).invert()); Z.applyQuaternion(c.invert()); } }
    Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
    const Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), bindQ = relQ(hb);
    info.get(hb).off = Q.clone().invert().multiply(bindQ);                                       // dłoń celu = układ dłoni źródła, niezależnie od pozy bazowej (A / T)
    hand[s] = { bone: hb, frame: bindQ.clone().invert().multiply(Q), sg, palm: knuck.length ? knuck.reduce((a, k) => a.add(k), new THREE.Vector3()).divideScalar(knuck.length).distanceTo(H0) : 0.09, hasFingers: knuck.length > 0 };
    const palmN = X.clone().multiplyScalar(sg), has = F.map(x => x.length > 0); let thumbW = null;
    if (opts.fingers !== false) F.forEach((bs, fi) => bs.forEach((b, j) => {
      const next = bs[j + 1] || b.children.find(c => c.isBone), dir = next && skel.bones.includes(next) ? relP(next).sub(relP(b)).normalize() : Y.clone(), pInv = (b.parent && skel.bones.includes(b.parent) ? relQ(b.parent) : new THREE.Quaternion()).invert();
      const axis = dir.clone().cross(palmN).normalize(), out = fi ? palmN.clone() : dir.clone().cross(Z).normalize();
      let full = null;
      if (!fi) { // kciuk: przy zgięciu 1 kolejne człony idą przez dłoń i kładą się na palcach
        const c = [[0.35, 0.65, 0.4], [0.25, 0.6, -0.45], [0, 0.2, -1]][j], w = palmN.clone().multiplyScalar(c[0]).addScaledVector(Y, c[1]).addScaledVector(Z, c[2]).normalize();
        const wq = new THREE.Quaternion().setFromUnitVectors(dir, w).multiply(relQ(b)); full = (thumbW ? thumbW.clone().invert() : pInv.clone()).multiply(wq); thumbW = wq;
      }
      // osie w układzie rodzica kości, żeby zgięcia kolejnych członów się składały
      fingerInfo.set(b, { s, sg, fi, j, full, axis: axis.applyQuaternion(pInv), out: out.applyQuaternion(pInv), bind: pInv.clone().multiply(relQ(b)),
        // model bez kompletu palców: jedna kość rusza kilkoma palcami, więc bierze najmniejsze zgięcie z grupy (wskazywanie = otwarta dłoń)
        group: fi === 0 ? [0] : [1, 2, 3, 4].filter(k => k === fi || (!has[k] && [2, 1, 3, 4].filter(m => has[m]).reduce((best, m) => Math.abs(m - k) < Math.abs(best - k) ? m : best, 9) === fi)) });
    }));
  }
  const fq = new THREE.Quaternion(), fq2 = new THREE.Quaternion();
  function fingerQ(b, f) {
    const v = source.fingers[f.s], g = f.group; let c = v[g[0]]; for (let i = 1; i < g.length; i++) if (v[g[i]] < c) c = v[g[i]];   // najmniejsze zgięcie z grupy, bez tablic tworzonych co klatkę
    fq.identity();
    if (f.fi === 0) { if (c < 0) fq.setFromAxisAngle(f.out, -c * (f.j ? 0.12 : 0.45)); else { b.quaternion.copy(f.bind).slerp(f.full, c); return; } }
    else { fq.setFromAxisAngle(f.axis, c * JOINTS[f.j]); if (f.j === 0 && v[5]) fq.premultiply(fq2.setFromAxisAngle(f.out, f.sg * SPREAD[f.fi] * v[5])); }
    b.quaternion.copy(fq).multiply(f.bind);
  }
  // ===== ASSETY_VR: DOSIĘGANIE – ręce w geście trafiają w to samo miejsce mimo innej długości ramion =====
  const segOff = (b, c) => relP(c).sub(relP(b)).applyQuaternion(relQ(b).invert());
  const armChain = ['Left', 'Right'].map((side, i) => { const a = map[side + 'Arm'], f = map[side + 'ForeArm'], h = map[side + 'Hand']; return a && f && h ? { s: i ? 'R' : 'L', a, f, h, oa: segOff(a, f), of: segOff(f, h) } : null; }).filter(Boolean);
  const srcArm = source.armLength || 0.55, headTop = byNorm.headtopend || null, headLen = map.Head && headTop ? relP(map.Head).distanceTo(relP(headTop)) : 0.18;
  const posOf = new Map(), bindOff = new Map(); for (const b of skel.bones) if (b.parent && skel.bones.includes(b.parent)) bindOff.set(b, segOff(b.parent, b));
  function posM(b) { // położenie stawu w układzie modelu, z obrotów worldQ
    if (posOf.has(b)) return posOf.get(b); let p;
    if (b === map.Hips) p = hipsPos.clone(); else { const o = bindOff.get(b), q = worldQ.get(b.parent); p = o && q ? o.clone().applyQuaternion(q).add(posM(b.parent)) : hipsPos.clone(); }
    posOf.set(b, p); return p;
  }
  const hipsPos = new THREE.Vector3(), m1 = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), E2 = new THREE.Vector3(), W2 = new THREE.Vector3(), dirN = new THREE.Vector3(), poleN = new THREE.Vector3(), rq = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  function reachArms() {
    const R = source.reach; if (!R || armChain.length < 2 || !(R.L.w > 0 || R.R.w > 0)) return;
    posOf.clear(); const pa = posM(armChain[0].a), pb = posM(armChain[1].a); m1.addVectors(pa, pb).multiplyScalar(0.5);
    const lead = R.dual && R.dual.w > 0 && R[R.dual.lead].w > 0 ? R.dual.lead : null, order = lead === 'R' ? [armChain[1], armChain[0]] : armChain; let gripP = null;
    for (const A of order) {
      const g = R[A.s]; if (!(g.w > 0)) continue;
      const S = posM(A.a), la = A.oa.length(), lb = A.of.length(), k = (la + lb) / srcArm, hd = hand[A.s];
      D.subVectors(g.p, R.mid).applyQuaternion(yawQ).multiplyScalar(k).add(m1);
      if (g.head > 0 && map.Head) { const hq = worldQ.get(map.Head), hp = v1.copy(posM(map.Head)); if (headTop) hp.lerp(posM(headTop), 0.42); if (hq) D.lerp(v2.subVectors(g.p, R.headC).applyQuaternion(yawQ).multiplyScalar(headLen / 0.185).add(hp), g.head); }
      const qa = worldQ.get(A.a), qf = worldQ.get(A.f), frame = () => rq.copy(worldQ.get(A.h)).multiply(hd.frame);
      if (gripP && lead !== A.s) D.lerp(v2.copy(gripP).sub(v1.set(hd.sg * PALM[0], hd.palm * PALM[1], 0).applyQuaternion(frame())), R.dual.w);   // druga dłoń trafia w ten sam przedmiot
      E.copy(A.oa).applyQuaternion(qa).add(S); W2.copy(A.of).applyQuaternion(qf).add(E); D.lerpVectors(W2, D, g.w);
      dirN.subVectors(D, S); const dd = Math.min(Math.max(dirN.length(), Math.abs(la - lb) + 0.02), (la + lb) * 0.998); dirN.normalize();
      poleN.subVectors(E, S); poleN.addScaledVector(dirN, -poleN.dot(dirN)); if (poleN.lengthSq() < 1e-8) poleN.set(0, -1, 0); poleN.normalize();
      const ca = Math.min(1, Math.max(-1, (la * la + dd * dd - lb * lb) / (2 * la * dd))); E2.copy(S).addScaledVector(dirN, la * ca).addScaledVector(poleN, la * Math.sqrt(1 - ca * ca)); W2.copy(S).addScaledVector(dirN, dd);
      if (lead === A.s) { const f = frame(); gripP = new THREE.Vector3(hd.sg * PALM[0], hd.palm * PALM[1], 0).add(v1.set(hd.sg * R.dual.off[0], R.dual.off[1], R.dual.off[2])).applyQuaternion(f).add(W2); }
      const fd = v2.copy(A.of).applyQuaternion(qf).normalize(); qf.premultiply(rq.setFromUnitVectors(fd, D.subVectors(W2, E2).normalize()));
      qa.premultiply(rq.setFromUnitVectors(E.sub(S).normalize(), E2.sub(S).normalize()));
      for (const b of [A.a, A.f, A.h]) { const pq = worldQ.get(b.parent); if (pq) b.quaternion.copy(pq).invert().multiply(worldQ.get(b)).normalize(); }
    }
  }
  const hips = map.Hips, hipBind = relP(hips);
  const footT = map.LeftFoot ? relP(map.LeftFoot) : null;
  const srcLegH = SRP[BI.Hips].y - SRP[BI.LeftFoot].y;
  // ASSETY_VR: postać w rozkroku ma w pozie bazowej biodra niżej niż po wyprostowaniu nóg – bez tej poprawki wchodziła w podłogę
  let lift = 0;
  if (map.LeftUpLeg && map.LeftLeg && footT) {
    const u = relP(map.LeftUpLeg), k = relP(map.LeftLeg), su = SRP[BI.LeftUpLeg], sk = SRP[BI.LeftLeg], sf = SRP[BI.LeftFoot];
    const slackT = u.distanceTo(k) + k.distanceTo(footT) - (u.y - footT.y), lenS = su.distanceTo(sk) + sk.distanceTo(sf), slackS = lenS - (su.y - sf.y);
    lift = Math.max(0, slackT - slackS * (u.y - footT.y) / (su.y - sf.y));
  }
  const scale = opts.scale ?? (footT ? (hipBind.y + lift - footT.y) / srcLegH : 1);
  // ASSETY_VR: w części plików biodra leżą 8–10 cm obok osi modelu; bez tego postać przeskakiwała po każdym obrocie w miejscu
  { const o = SRP[BI.Hips].clone().applyQuaternion(yawQ).multiplyScalar(scale); hipBind.x = o.x; hipBind.z = o.z; }
  const hipsParent = hips.parent; // zwykle węzeł Armature
  const tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), worldQ = new Map(), parentM = new THREE.Matrix4(), tmpM = new THREE.Matrix4(), parentQ = new THREE.Quaternion();
  const yawInv = yawQ.clone().invert();

  let nrKl = 0; const wezQ = (b) => { let q = worldQ.get(b); if (!q) worldQ.set(b, q = new THREE.Quaternion()); q._kl = nrKl; return q; };
  const przelicz = (b) => {
    if (!b.isBone && b !== hips) return;
    const pq = b === hips ? parentQ : worldQ.get(b.parent);
    if (!pq || b !== hips && pq._kl !== nrKl) return;
    const it = info.get(b), fg = fingerInfo.get(b); if (fg) { fingerQ(b, fg); wezQ(b).copy(pq).multiply(b.quaternion).normalize(); return; }
    if (!it) { wezQ(b).copy(pq).multiply(b.quaternion).normalize(); return; } // ASSETY_VR: kości spoza mapy (palce, peleryna) zostają bez zmian; przeliczanie ich z samych siebie narastało co klatkę i po kilkunastu sekundach rozrywało siatkę
    const wq = wezQ(b).copy(yawQ).multiply(SQ[BI[it.n]]).multiply(it.off);
    wq.normalize(); b.quaternion.copy(pq).invert().multiply(wq).normalize();
  };
  function update() {
    if (opts.followRoot !== false) { // korzeń modelu podąża za ruchem postaci źródłowej
      target.position.copy(source.rig.position); target.quaternion.copy(source.rig.quaternion).multiply(yawInv);
    }
    target.updateMatrixWorld(true);
    // układ rodzica bioder względem korzenia modelu
    parentM.copy(rootInvM.copy(target.matrixWorld).invert()).multiply(hipsParent.matrixWorld);
    hipsParent.getWorldQuaternion(parentQ); target.getWorldQuaternion(tmpQ); parentQ.premultiply(tmpQ.invert());
    // Obrót każdej kości w świecie trzymany jest w jednym, stałym kwaternionie (znacznik _kl mówi, czy policzono go w tej klatce).
    // Dawniej każda kość każdej postaci dostawała co klatkę nowy obiekt — dziesiątki kilobajtów śmieci na klatkę i przycięcia w goglach.
    nrKl++;
    hips.traverse(przelicz);
    // pozycja bioder: przesunięcie względem pozy T, przeskalowane do wzrostu postaci
    tmpP.copy(SP[0]).sub(SRP[0]).applyQuaternion(yawQ).multiplyScalar(scale).add(hipBind); tmpP.y += lift; hipsPos.copy(tmpP); reachArms();
    hips.position.copy(tmpP.applyMatrix4(tmpM.copy(parentM).invert()));
  }
  return { update, map, missing, scale, hand, PALM };
}
