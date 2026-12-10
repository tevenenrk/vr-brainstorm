import * as THREE from 'three';
import { JOINT_NAMES, PARENT, REST } from './rig.js';

// Ruch postaci: chód i oddychanie proceduralne, pliki ruchu (BVH, JSON z obrotami albo pozycjami stawów, CSV z pozycjami)
// przeniesione na szkielet z rig.js, odtwarzanie klipów i zapis do JSON.
// Klip (wewnętrznie): { name, fps, n (klatki), duration, rot: { staw: Float32Array(n*4) }, hips: Float32Array(n*3) | null,
//   src: { joints, frames } | null — oryginalny szkielet z pliku do podglądu }.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const E = new THREE.Euler();
const qe = (x, y, z, o = 'XYZ') => Q().setFromEuler(E.set(x, y, z, o));
const TAU = Math.PI * 2;
const wrap = (x) => x - Math.floor(x);
const bump = (q, c, w) => { let d = Math.abs(wrap(q - c)); d = Math.min(d, 1 - d); return Math.exp(-(d / w) * (d / w)); };

// ---------- ruch proceduralny ----------
// Kąty dodatnie wokół X: udo/goleń/stopa do tyłu, palce w dół. Ramię: najpierw opuszczenie (Z), potem wymach (X).
function armQ(S, down, swing, out) {
  const s = S === 'Left' ? 1 : -1;
  return out.copy(qe(swing, 0, 0)).multiply(qe(0, 0, -down * s));
}
export function standPose(t, out = newPose()) {
  const br = Math.sin(t * TAU * 0.25), sway = Math.sin(t * TAU * 0.11);
  for (const n of JOINT_NAMES) out.rot[n].identity();
  out.hips.set(0.012 * sway, 0.948 + 0.002 * br, 0);
  out.rot.Hips.copy(qe(0, 0, -0.012 * sway));
  out.rot.Spine.copy(qe(-0.012 * br, 0, 0.008 * sway));
  out.rot.Spine1.copy(qe(-0.01 * br, 0, 0.006 * sway));
  out.rot.Neck.copy(qe(0.03 + 0.008 * br, 0.04 * Math.sin(t * 0.37), 0));
  out.rot.Head.copy(qe(-0.02, 0.06 * Math.sin(t * 0.23 + 1), 0));
  for (const S of ['Left', 'Right']) {
    const s = S === 'Left' ? 1 : -1;
    armQ(S, 1.36 - 0.01 * br, 0.03, out.rot[S + 'Arm']);
    out.rot[S + 'ForeArm'].copy(qe(0, -0.18 * s, 0));
    out.rot[S + 'Hand'].copy(qe(0, 0, -0.1 * s));
    out.rot[S + 'Shoulder'].copy(qe(0, 0, -0.03 * s * br));
    out.rot[S + 'UpLeg'].copy(qe(0, 0, 0.02 * s - 0.012 * sway));
    out.rot[S + 'Foot'].copy(qe(0, 0, -0.02 * s + 0.012 * sway));
  }
  return out;
}
export function tPose(out = newPose()) { for (const n of JOINT_NAMES) out.rot[n].identity(); out.hips.copy(REST.Hips); return out; }

// chód: faza p (0..1, jeden pełny cykl = 2 kroki); k — „energia” (0,6 spacer … 1,4 szybki marsz)
export const GAIT = { stride: 1.42, freq: 0.92 };
export function gaitPose(p, k = 1, out = newPose()) {
  for (const n of JOINT_NAMES) out.rot[n].identity();
  const A = 0.42 * k, s2 = Math.sin(TAU * p);
  out.hips.set(-0.022 * Math.cos(TAU * p), 0.93 + 0.018 * Math.cos(2 * TAU * p) - 0.012 * (k - 1), 0);
  const twist = -0.09 * k * s2;
  out.rot.Hips.copy(qe(0.04 * k, twist, 0.03 * Math.cos(TAU * p)));
  out.rot.Spine.copy(qe(0.01, -twist * 0.4, -0.015 * Math.cos(TAU * p)));
  out.rot.Spine1.copy(qe(0.0, -twist * 0.4, -0.01 * Math.cos(TAU * p)));
  out.rot.Spine2.copy(qe(-0.02, -twist * 0.5, 0));
  out.rot.Neck.copy(qe(-0.02, twist * 0.3, 0));
  out.rot.Head.copy(qe(-0.02 - 0.01 * Math.cos(2 * TAU * p), twist * 0.2, 0));
  for (const S of ['Left', 'Right']) {
    const s = S === 'Left' ? 1 : -1, q = wrap(p + (S === 'Left' ? 0 : 0.5));
    const thigh = -A * Math.sin(TAU * q) - 0.06;
    const knee = 0.05 + 0.22 * k * bump(q, 0.36, 0.1) + 1.05 * k * bump(q, 0.95, 0.13);
    const foot = -(thigh + knee + 0.04 * k) - 0.18 * bump(q, 0.27, 0.05) + 0.42 * k * bump(q, 0.76, 0.06) - 0.2 * bump(q, 0.05, 0.1);
    out.rot[S + 'UpLeg'].copy(qe(thigh, 0, 0.012 * s));
    out.rot[S + 'Leg'].copy(qe(knee, 0, 0));
    out.rot[S + 'Foot'].copy(qe(foot, 0, -0.012 * s));
    out.rot[S + 'ToeBase'].copy(qe(-0.5 * k * bump(q, 0.74, 0.07), 0, 0));
    // ręce w przeciwfazie do nóg
    const swing = 0.32 * k * Math.sin(TAU * q) + 0.04;
    armQ(S, 1.33, swing, out.rot[S + 'Arm']);
    out.rot[S + 'ForeArm'].copy(qe(0, -s * (0.28 + 0.25 * k * Math.max(0, -Math.sin(TAU * q))), 0));
    out.rot[S + 'Hand'].copy(qe(0, 0, -0.12 * s));
  }
  return out;
}
export function newPose() { const rot = {}; for (const n of JOINT_NAMES) rot[n] = Q(); return { rot, hips: REST.Hips.clone() }; }

// ---------- klipy ----------
export function sampleClip(clip, t, out = newPose(), loop = true) {
  const n = clip.n; let f = t * clip.fps;
  f = loop ? ((f % n) + n) % n : Math.max(0, Math.min(n - 1, f));
  const a = Math.floor(f), b = loop ? (a + 1) % n : Math.min(n - 1, a + 1), u = f - a;
  const qa = Q(), qb = Q();
  for (const name of JOINT_NAMES) {
    const tr = clip.rot[name];
    if (!tr) { out.rot[name].identity(); continue; }
    qa.fromArray(tr, a * 4); qb.fromArray(tr, b * 4); out.rot[name].copy(qa).slerp(qb, u);
  }
  if (clip.hips) {
    const h = clip.hips;
    out.hips.set(h[a * 3] + (h[b * 3] - h[a * 3]) * u, h[a * 3 + 1] + (h[b * 3 + 1] - h[a * 3 + 1]) * u, h[a * 3 + 2] + (h[b * 3 + 2] - h[a * 3 + 2]) * u);
    // pętla: bez skoku pozycji przy powrocie do początku
    if (loop && b === 0) out.hips.set(h[a * 3], h[a * 3 + 1], h[a * 3 + 2]);
  } else out.hips.copy(REST.Hips);
  return out;
}
// klip z funkcji pozy (np. chód proceduralny) — do zapisu jako przykładowy plik
export function bakeClip(name, duration, fps, poseAt) {
  const n = Math.max(2, Math.round(duration * fps)), rot = {}, hips = new Float32Array(n * 3);
  for (const j of JOINT_NAMES) rot[j] = new Float32Array(n * 4);
  for (let f = 0; f < n; f++) {
    const p = poseAt(f / fps);
    for (const j of JOINT_NAMES) p.rot[j].toArray(rot[j], f * 4);
    p.hips.toArray(hips, f * 3);
  }
  return { name, fps, n, duration: n / fps, rot, hips, src: null };
}
export function clipToJSON(clip) {
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const used = JOINT_NAMES.filter((j) => clip.rot[j]);
  const frames = [];
  for (let f = 0; f < clip.n; f++) {
    frames.push({ hips: clip.hips ? [0, 1, 2].map((i) => r4(clip.hips[f * 3 + i])) : undefined, rot: used.map((j) => [0, 1, 2, 3].map((i) => r4(clip.rot[j][f * 4 + i]))) });
  }
  return { format: 'vr-brainstorm-motion', version: 1, name: clip.name, fps: clip.fps, rotation: 'quat', space: 'rig', joints: used, frames };
}

// ---------- nazwy stawów z różnych programów ----------
const ALIAS = {
  Hips: ['hips', 'pelvis', 'hip', 'root', 'bip01pelvis'],
  Spine: ['spine', 'lowerback', 'abdomen', 'spine01', 'torso', 'bip01spine'],
  Spine1: ['spine1', 'chest', 'spine02', 'bip01spine1'],
  Spine2: ['spine2', 'upperchest', 'chest2', 'spine03', 'thorax', 'bip01spine2'],
  Neck: ['neck', 'neck01', 'bip01neck', 'lowerneck'],
  Head: ['head', 'bip01head'],
  HeadTop_End: ['headtopend', 'headend', 'headtop', 'headsite'],
};
for (const [S, l] of [['Left', 'l'], ['Right', 'r']]) {
  const A = (n, list) => { ALIAS[S + n] = list.map((x) => x.replace(/#/g, l).replace(/\$/g, S.toLowerCase())); };
  A('Shoulder', ['$shoulder', '#collar', '#clavicle', '$collar', 'clavicle#', '$clavicle', 'bip01#clavicle', '#shoulder']);
  A('Arm', ['$arm', '#shldr', '$upperarm', '#upperarm', 'upperarm#', '#humerus', 'bip01#upperarm', '#shoulderjoint', '$shoulderjoint']);
  A('ForeArm', ['$forearm', '#forearm', '$lowerarm', '#lowerarm', 'lowerarm#', '#radius', '#elbow', '$elbow', 'bip01#forearm']);
  A('Hand', ['$hand', '#hand', 'hand#', '#wrist', '$wrist', 'bip01#hand']);
  A('HandEnd', ['$handend', '#handend', '$handsite', '$handindex1', '$handmiddle1', '#fingers', '$fingers']);
  A('UpLeg', ['$upleg', '#thigh', '$upperleg', '#upperleg', 'thigh#', '#femur', '#hip', '$hip', 'bip01#thigh', '#hipjoint2']);
  A('Leg', ['$leg', '#shin', '$lowerleg', '#lowerleg', 'calf#', '#tibia', '#knee', '$knee', 'bip01#calf']);
  A('Foot', ['$foot', '#foot', 'foot#', '#ankle', '$ankle', 'bip01#foot']);
  A('ToeBase', ['$toebase', '#toe', '$toe', 'ball#', '#toes', '$toes', '#toebase', 'bip01#toe0']);
  A('Toe_End', ['$toeend', '#toeend', '$toebaseend', '$toesite', '#toesite']);
}
const norm = (s) => String(s).toLowerCase().replace(/^.*[:|]/, '').replace(/mixamorig/g, '').replace(/[^a-z0-9]/g, '');
const ALIAS_MAP = new Map();
for (const j of JOINT_NAMES) { ALIAS_MAP.set(norm(j), j); for (const a of ALIAS[j] || []) if (!ALIAS_MAP.has(a)) ALIAS_MAP.set(a, j); }
export function mapName(s) { return ALIAS_MAP.get(norm(s)) || null; }

// ---------- przeniesienie ruchu: obroty globalne źródła → nasze lokalne ----------
// Zakłada, że w pozie spoczynkowej źródło i nasz szkielet mają kości skierowane tak samo (T-poza, Y w górę, przód +Z).
function globalsToLocals(G, out) {
  const glob = {}, inv = Q();
  for (const n of JOINT_NAMES) {
    const p = PARENT[n], gp = p ? glob[p] : IDQ;
    const g = G[n] || gp;
    glob[n] = g;
    out[n].copy(inv.copy(gp).invert()).multiply(g);
  }
}
const IDQ = Q();

// ---------- BVH ----------
export function parseBVH(text, name = 'bvh') {
  const tok = text.split(/\s+/).filter(Boolean); let i = 0;
  const joints = [], stack = [];
  const next = () => tok[i++];
  if (next().toUpperCase() !== 'HIERARCHY') throw new Error('To nie jest plik BVH (brak HIERARCHY)');
  let nch = 0;
  while (i < tok.length) {
    const t = next(), T = t.toUpperCase();
    if (T === 'ROOT' || T === 'JOINT') {
      const j = { name: next(), parent: stack.length ? stack[stack.length - 1] : -1, offset: [0, 0, 0], channels: [], ch0: 0, end: false };
      joints.push(j); stack.push(joints.length - 1);
    } else if (T === 'END') {
      next(); const p = stack[stack.length - 1];
      const j = { name: joints[p].name + '_End', parent: p, offset: [0, 0, 0], channels: [], ch0: 0, end: true };
      joints.push(j); stack.push(joints.length - 1);
    } else if (T === 'OFFSET') { joints[stack[stack.length - 1]].offset = [+next(), +next(), +next()]; }
    else if (T === 'CHANNELS') {
      const j = joints[stack[stack.length - 1]], c = +next(); j.ch0 = nch;
      for (let k = 0; k < c; k++) j.channels.push(next().toLowerCase()); nch += c;
    } else if (T === '}') stack.pop();
    else if (T === 'MOTION') break;
  }
  while (i < tok.length && !/^frames:?$/i.test(tok[i])) i++;
  i++; const nf = parseInt(tok[i++], 10);
  while (i < tok.length && !/^time:?$/i.test(tok[i])) i++;
  i++; const ft = parseFloat(tok[i++]) || 1 / 30;
  const data = new Float32Array(nf * nch);
  for (let k = 0; k < nf * nch && i < tok.length; k++) data[k] = parseFloat(tok[i++]);
  // lokalne obroty i pozycje źródła na klatkę
  const srcFrames = [];
  const qx = Q(), ax = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) };
  for (let f = 0; f < nf; f++) {
    const loc = [], pos = [];
    for (const j of joints) {
      const q = Q(), p = V(...j.offset);
      j.channels.forEach((c, k) => {
        const v = data[f * nch + j.ch0 + k];
        if (c.endsWith('rotation')) q.multiply(qx.setFromAxisAngle(ax[c[0]], v * Math.PI / 180));
        else if (c.endsWith('position')) p[c[0]] = v;
      });
      loc.push(q); pos.push(p);
    }
    srcFrames.push({ loc, pos });
  }
  return retargetRotations(name, 1 / ft, joints.map((j) => ({ name: j.name, parent: j.parent, offset: j.offset })), srcFrames);
}

// źródło z obrotami lokalnymi (BVH, JSON w przestrzeni „source”) → klip
function retargetRotations(name, fps, joints, frames) {
  const map = joints.map((j) => mapName(j.name));
  const mine = {}; map.forEach((m, k) => { if (m && mine[m] === undefined) mine[m] = k; });
  if (mine.Hips === undefined) { const r = joints.findIndex((j) => j.parent < 0); if (r >= 0) mine.Hips = r; }
  // skala: długość nogi źródła do naszej
  const segLen = (a, b) => { let L = 0, k = mine[b]; if (k === undefined || mine[a] === undefined) return 0; while (k !== undefined && k >= 0 && k !== mine[a]) { L += Math.hypot(...joints[k].offset); k = joints[k].parent; } return k === mine[a] ? L : 0; };
  const leg = segLen('LeftUpLeg', 'LeftFoot') || segLen('RightUpLeg', 'RightFoot');
  const ours = REST.LeftLeg.length() + REST.LeftFoot.length();
  const scale = leg > 1e-6 ? ours / leg : 0.01;
  const n = frames.length, rot = {}, hips = new Float32Array(n * 3);
  for (const j of JOINT_NAMES) if (mine[j] !== undefined) rot[j] = new Float32Array(n * 4);
  // potrzebne też rodzicom zmapowanych stawów
  for (const j of JOINT_NAMES) { if (!rot[j] && JOINT_NAMES.some((c) => PARENT[c] === j && mine[c] !== undefined)) rot[j] = new Float32Array(n * 4); }
  const G = joints.map(() => Q()), P = joints.map(() => V());
  const Gm = {}, loc = {}; for (const j of JOINT_NAMES) loc[j] = Q();
  let x0 = 0, z0 = 0;
  for (let f = 0; f < n; f++) {
    const fr = frames[f];
    joints.forEach((j, k) => {
      if (j.parent < 0) { G[k].copy(fr.loc[k]); P[k].copy(fr.pos[k]); }
      else { G[k].copy(G[j.parent]).multiply(fr.loc[k]); P[k].copy(fr.pos[k]).applyQuaternion(G[j.parent]).add(P[j.parent]); }
    });
    for (const j of JOINT_NAMES) Gm[j] = mine[j] !== undefined ? G[mine[j]] : null;
    for (const j of JOINT_NAMES) if (!Gm[j]) delete Gm[j];
    globalsToLocals(Gm, loc);
    for (const j in rot) loc[j].toArray(rot[j], f * 4);
    const hp = P[mine.Hips] || V();
    if (f === 0) { x0 = hp.x; z0 = hp.z; }
    hips[f * 3] = (hp.x - x0) * scale; hips[f * 3 + 1] = hp.y * scale; hips[f * 3 + 2] = (hp.z - z0) * scale;
  }
  // wysokość: jeśli źródło ma biodra w zerze (pozycja względna), podnosimy do naszej
  let minY = Infinity; for (let f = 0; f < n; f++) minY = Math.min(minY, hips[f * 3 + 1]);
  if (minY < 0.3) for (let f = 0; f < n; f++) hips[f * 3 + 1] += REST.Hips.y;
  const src = { joints, frames, scale, x0, z0 };
  return { name, fps, n, duration: n / fps, rot, hips, src, mapped: joints.filter((j, k) => !j.name.endsWith('_End') && map[k]).length, total: joints.filter((j) => !j.name.endsWith('_End')).length };
}
// globalne pozycje stawów źródła w klatce (do podglądu oryginalnego szkieletu)
export function sourcePositions(clip, t) {
  const s = clip.src; if (!s) return null;
  const f = Math.floor(((t * clip.fps) % clip.n + clip.n) % clip.n);
  if (s.positions) return s.positions[f];
  const fr = s.frames[f], G = [], P = [];
  s.joints.forEach((j, k) => {
    if (j.parent < 0) { G[k] = fr.loc[k].clone(); P[k] = fr.pos[k].clone(); }
    else { G[k] = G[j.parent].clone().multiply(fr.loc[k]); P[k] = fr.pos[k].clone().applyQuaternion(G[j.parent]).add(P[j.parent]); }
  });
  return P.map((p) => V((p.x - s.x0) * s.scale, p.y * s.scale + (clip.liftY || 0), (p.z - s.z0) * s.scale));
}
export function sourceBones(clip) { const s = clip.src; return s ? s.joints.map((j) => j.parent) : null; }

// ---------- pozycje stawów (symulacje, mocap z kamer) → obroty ----------
// frames: [{ staw: Vector3 }] w dowolnej skali; upAxis 'y' albo 'z'.
const PRIMARY = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End' };
for (const S of ['Left', 'Right']) Object.assign(PRIMARY, { [S + 'Shoulder']: S + 'Arm', [S + 'Arm']: S + 'ForeArm', [S + 'ForeArm']: S + 'Hand', [S + 'Hand']: S + 'HandEnd', [S + 'UpLeg']: S + 'Leg', [S + 'Leg']: S + 'Foot', [S + 'Foot']: S + 'ToeBase', [S + 'ToeBase']: S + 'Toe_End' });
function restDir(a, b) { // kierunek spoczynkowy od stawu a do potomka b (suma przesunięć)
  const v = V(); let k = b; while (k && k !== a) { v.add(REST[k]); k = PARENT[k]; } return k === a ? v.normalize() : null;
}
function frameQuat(up, side) { // baza: x = bok (lewo), y = góra
  const y = up.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize(), z = V().crossVectors(x, y);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
export function fromPositions(name, fps, framesIn, opts = {}) {
  // nazwy → nasze
  const frames = framesIn.map((fr) => { const o = {}; for (const k in fr) { const m = mapName(k); if (m && !o[m]) o[m] = fr[k].clone(); } return o; });
  // w danych z pozycjami „shoulder” to zwykle staw ramienny (u nas Arm), a nie obojczyk
  for (const S of ['Left', 'Right']) if (frames[0][S + 'Shoulder'] && !frames[0][S + 'Arm']) for (const fr of frames) { fr[S + 'Arm'] = fr[S + 'Shoulder']; delete fr[S + 'Shoulder']; }
  const f0 = frames[0];
  if (!f0.Hips && f0.LeftUpLeg && f0.RightUpLeg) for (const fr of frames) fr.Hips = fr.LeftUpLeg.clone().lerp(fr.RightUpLeg, 0.5);
  if (!f0.Hips) throw new Error('W pliku brak bioder (Hips/pelvis) — nie wiem, gdzie jest postać');
  // oś pionowa: zgadujemy, jeśli nie podano
  let up = opts.up;
  if (!up) {
    const top = f0.Head || f0.Neck || f0.Spine2 || f0.Spine, bot = f0.LeftFoot || f0.RightFoot || f0.LeftLeg;
    if (top && bot) { const d = top.clone().sub(bot); up = Math.abs(d.z) > Math.abs(d.y) && Math.abs(d.z) > Math.abs(d.x) ? 'z' : 'y'; } else up = 'y';
  }
  if (up === 'z') for (const fr of frames) for (const k in fr) { const p = fr[k]; p.set(p.x, p.z, -p.y); }
  // skala z długości nogi
  const legOf = (fr) => (fr.LeftUpLeg && fr.LeftLeg && fr.LeftFoot) ? fr.LeftUpLeg.distanceTo(fr.LeftLeg) + fr.LeftLeg.distanceTo(fr.LeftFoot) : 0;
  const leg = legOf(f0) || (f0.Head && (f0.LeftFoot || f0.RightFoot) ? f0.Head.distanceTo(f0.LeftFoot || f0.RightFoot) / 1.95 : 0);
  const scale = opts.scale || (leg > 1e-6 ? (REST.LeftLeg.length() + REST.LeftFoot.length()) / leg : 1);
  // przód: ustawiamy tak, by w 1. klatce postać patrzyła w +Z (bok lewy = +X)
  const n = frames.length, rot = {}, hips = new Float32Array(n * 3);
  for (const j of JOINT_NAMES) rot[j] = new Float32Array(n * 4);
  const G = {}, loc = {}; for (const j of JOINT_NAMES) loc[j] = Q();
  const x0 = f0.Hips.x, z0 = f0.Hips.z;
  let minFoot = Infinity;
  for (const fr of frames) for (const k of ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']) if (fr[k]) minFoot = Math.min(minFoot, fr[k].y);
  const footRest = REST.Hips.y + REST.LeftUpLeg.y + REST.LeftLeg.y + REST.LeftFoot.y;   // wysokość kostki w spoczynku
  const lift = isFinite(minFoot) ? footRest - minFoot * scale : 0;
  const pos = [];
  for (let f = 0; f < n; f++) {
    const fr = frames[f];
    for (const j in G) delete G[j];
    // biodra i klatka: pełna baza (góra + bok)
    const sideH = fr.LeftUpLeg && fr.RightUpLeg ? fr.LeftUpLeg.clone().sub(fr.RightUpLeg) : null;
    const upJ = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].find((k) => fr[k]);
    const upH = upJ ? fr[upJ].clone().sub(fr.Hips) : null;
    // spoczynkowy kierunek „w górę” od bioder do tego stawu (może nie być pionowy) — poprawka
    G.Hips = sideH && upH ? frameQuat(upH, sideH).multiply(Q().setFromUnitVectors(V(0, 1, 0), restDir('Hips', upJ)).invert()) : Q();
    for (const j of JOINT_NAMES) {
      if (j === 'Hips') continue;
      const p = PARENT[j]; const gp = G[p] || Q();
      let c = PRIMARY[j]; while (c && !fr[c]) c = PRIMARY[c];
      let g = gp.clone();
      if (j === 'Spine2' && fr.LeftArm && fr.RightArm && fr.Neck && fr.Spine2) g = frameQuat(fr.Neck.clone().sub(fr.Spine2), fr.LeftArm.clone().sub(fr.RightArm));
      else if (c && fr[j] && fr[c]) {
        const rd = restDir(j, c);
        if (rd) { const cur = rd.clone().applyQuaternion(gp), want = fr[c].clone().sub(fr[j]).normalize(); g = Q().setFromUnitVectors(cur, want).multiply(gp); }
      }
      G[j] = g;
    }
    globalsToLocals(G, loc);
    for (const j of JOINT_NAMES) loc[j].toArray(rot[j], f * 4);
    hips[f * 3] = (fr.Hips.x - x0) * scale; hips[f * 3 + 1] = fr.Hips.y * scale + lift; hips[f * 3 + 2] = (fr.Hips.z - z0) * scale;
    pos.push(Object.keys(frames[0]).map((k) => fr[k] ? V((fr[k].x - x0) * scale, fr[k].y * scale + lift, (fr[k].z - z0) * scale) : V()));
  }
  // podgląd: punkty bez hierarchii, kości według naszego szkieletu
  const keys = Object.keys(frames[0]);
  const joints = keys.map((k) => ({ name: k, parent: PARENT[k] ? keys.indexOf(nearestParent(k, keys)) : -1 }));
  return { name, fps, n, duration: n / fps, rot, hips, src: { joints, positions: pos }, mapped: keys.length, total: Object.keys(framesIn[0]).length, up };
}
function nearestParent(k, keys) { let p = PARENT[k]; while (p && !keys.includes(p)) p = PARENT[p]; return p; }

// ---------- JSON / CSV ----------
// Obsługiwane:
//  A) { format:'vr-brainstorm-motion', fps, joints:[...], rotation:'quat'|'euler', order:'XYZ', frames:[{ hips:[x,y,z], rot:[[...], ...] }] }
//  B) { fps, frames:[{ hips:[x,y,z], Hips:[...], LeftArm:[...], ... }] } — obroty lokalne (kwaternion xyzw albo Euler w stopniach)
//  C) { fps, positions:[{ Hips:[x,y,z], LeftKnee:[x,y,z], ... }] } albo { fps, joints:[...], positions:[[x,y,z, x,y,z, ...], ...] } — pozycje stawów
export function parseMotionJSON(obj, name = 'json') {
  const fps = +obj.fps || (obj.dt ? 1 / obj.dt : 30), nm = obj.name || name;
  if (obj.positions) {
    const frames = obj.positions.map((fr) => {
      const o = {};
      if (Array.isArray(fr)) obj.joints.forEach((j, k) => { o[j] = V(fr[k * 3], fr[k * 3 + 1], fr[k * 3 + 2]); });
      else for (const k in fr) o[k] = V(...fr[k]);
      return o;
    });
    return fromPositions(nm, fps, frames, { up: obj.up || obj.upAxis, scale: obj.scale });
  }
  if (!Array.isArray(obj.frames) || !obj.frames.length) throw new Error('Brak klatek (frames) w pliku JSON');
  const euler = /euler|deg/i.test(obj.rotation || ''), order = obj.order || 'XYZ', rad = /rad/i.test(obj.rotation || '') ? 1 : Math.PI / 180;
  const toQ = (a) => a.length === 4 ? Q().fromArray(a) : qe(a[0] * rad, a[1] * rad, a[2] * rad, order);
  const n = obj.frames.length, rot = {}, hips = new Float32Array(n * 3);
  let hasHips = false;
  obj.frames.forEach((fr, f) => {
    const set = (jn, val) => { const m = mapName(jn); if (!m || !val) return; (rot[m] ||= new Float32Array(n * 4).fill(0)); toQ(val).normalize().toArray(rot[m], f * 4); };
    if (Array.isArray(fr.rot)) obj.joints.forEach((j, k) => set(j, fr.rot[k]));
    else for (const k in fr) if (k !== 'hips' && k !== 't' && k !== 'time' && k !== 'rot') set(k, fr[k]);
    if (fr.rot && !Array.isArray(fr.rot)) for (const k in fr.rot) set(k, fr.rot[k]);
    const h = fr.hips || fr.root;
    if (h) { hasHips = true; hips[f * 3] = h[0]; hips[f * 3 + 1] = h[1]; hips[f * 3 + 2] = h[2]; }
    else { hips[f * 3 + 1] = REST.Hips.y; }
  });
  // brakujące klatki kwaternionów (same zera) → tożsamość
  for (const j in rot) { const a = rot[j]; for (let f = 0; f < n; f++) if (!a[f * 4] && !a[f * 4 + 1] && !a[f * 4 + 2] && !a[f * 4 + 3]) a[f * 4 + 3] = 1; }
  return { name: nm, fps, n, duration: n / fps, rot, hips, src: null, hasHips, mapped: Object.keys(rot).length, total: Object.keys(rot).length };
}
// CSV: nagłówek z kolumnami „Staw_x, Staw_y, Staw_z” (albo „Staw.x” / „Staw x”), opcjonalnie „time”/„t”
export function parseCSV(text, name = 'csv', fps = 30) {
  const lines = text.trim().split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const head = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ''));
  const cols = {}; let tcol = -1;
  head.forEach((h, k) => {
    if (/^(t|time|czas|timestamp)$/i.test(h)) { tcol = k; return; }
    const m = h.match(/^(.*?)[\s._:-]*\(?([xyzXYZ])\)?$/); if (!m || !m[1]) return;
    (cols[m[1]] ||= {})[m[2].toLowerCase()] = k;
  });
  const frames = [], times = [];
  for (let i = 1; i < lines.length; i++) {
    const v = lines[i].split(sep).map(Number), o = {};
    for (const j in cols) { const c = cols[j]; if (c.x !== undefined && c.y !== undefined && c.z !== undefined) o[j] = V(v[c.x], v[c.y], v[c.z]); }
    frames.push(o); if (tcol >= 0) times.push(v[tcol]);
  }
  if (times.length > 2 && times[1] > times[0]) fps = (times.length - 1) / (times[times.length - 1] - times[0]);
  return fromPositions(name, fps, frames);
}
export async function loadMotionFile(name, text) {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'bvh' || /^\s*HIERARCHY/.test(text)) return parseBVH(text, name);
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt' && !/^\s*[{[]/.test(text)) return parseCSV(text, name);
  return parseMotionJSON(JSON.parse(text), name);
}
