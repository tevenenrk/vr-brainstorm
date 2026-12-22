// ProcAnim — proceduralne animacje postaci humanoidalnej dla three.js / WebXR (Meta Quest).
// Każda klatka ruchu jest liczona na żywo: chód i bieg (także na zboczu), skok z miejsca i z rozbiegu,
// taniec, siadanie / leżenie / wstawanie, reakcja na pchnięcie z utrzymaniem równowagi i upadkiem.
//
// Użycie:
//   import { createProcAnim } from './procanim.js';
//   const ch = createProcAnim();            // manekin + szkielet Mixamo
//   scene.add(ch.object3D);
//   renderer.setAnimationLoop(() => { ch.update(clock.getDelta()); renderer.render(scene, camera); });
//   ch.setSpeed(1.4); ch.moveTo(3, 2); ch.push(punktSwiat, kierunekSwiat, 50); ch.sit(); ch.getUp();
//
// Układ: metry, sekundy, radiany. Postać patrzy w +Z, jej lewa strona to +X, góra +Y.
// Wymaga three.js (testowane z r160). Bez zależności od DOM.

import * as THREE from 'three';
import { PALCE, przygotuj, probka, pustyWynik } from './gesty.js';   // ASSETY_VR: gesty, palce i nadgarstki

// ===== KONFIGURACJA (metry, sekundy, radiany, kg) =====
const L1 = 0.45, L2 = 0.44, LEG = L1 + L2;     // udo, podudzie
const ANK = 0.08, HD = 0.04, HW = 0.095;       // wysokość kostki, biodro pod miednicą, rozstaw bioder
const FB = 0.13, HB = 0.06;                    // kostka→przodostopie, kostka→pięta
const UA = 0.29, FA = 0.26;                    // ramię, przedramię
const NEUT = 0.11;                             // rozstaw stóp w staniu (od osi)
const STAND = LEG + ANK + HD;                  // wysokość miednicy przy prostych nogach
const G = 9.81;
const ACC_UP = 3, ACC_DOWN = 5;                // m/s² przyspieszanie / hamowanie
const JT = { a: 0.32, b: 0.16, v0: 3.0, d: 0.22, e: 0.45 };   // skok z miejsca (fazy)
JT.f = 2 * JT.v0 / G; JT.total = JT.a + JT.b + JT.f + JT.d + JT.e;
const LEAP_T = 0.5, LEAP_MIN_V = 2.4, RUNUP_V = 4.4;          // skok z rozbiegu
const SLOPE_RATE = 2.5;                        // 1/s wygładzanie zmiany nachylenia
const MASS = 75, ZC = 0.98, OMEGA = Math.sqrt(G / ZC);        // odwrócone wahadło
const CP_K = 2.5, HIP_CAP = 0.05;              // regulator punktu przechwycenia, zapas strategii biodrowej
const STEP_TRIG = 0.04, MAX_STEP = 0.8, MAX_BACK = 0.6, MIN_SEP = 0.14, MAX_STEPS = 5, FALL_OUT = 0.35, FALL_SPEED = 3.2;
const PERT_W = 8, PERT_Z = 0.45;               // sprężyste odchylenie segmentu po uderzeniu
const STOOL = { z: -0.36, h: 0.46 };           // stołek za postacią (układ postaci)
const AUTO_UP = 1.6;                           // s leżenia po upadku przed wstawaniem
const SPRING_W = 22, SPRING_Z = 0.6;           // ruchy wtórne
const TURN_RATE = 1.8;                         // rad/s skręt w ruchu
const ARRIVE_DIST = 0.25;                      // m — cel moveTo osiągnięty
const SPR_KEYS = ['hY', 'hP', 'hR', 'cP', 'cR', 'aLE', 'aRE', 'aLS', 'aRS'];
const PERT_KEYS = ['sP', 'sR', 'cP', 'cR', 'cY', 'hP', 'hR', 'hY', 'aLP', 'aLR', 'aRP', 'aRR', 'rx', 'rz'];
const LAG = { aLP: 0.06, aLR: 0.06, aLY: 0.06, aLE: 0.08, aRP: 0.06, aRR: 0.06, aRY: 0.06, aRE: 0.08, hP: 0.04, hY: 0.04, hR: 0.04 };
const MOVES = ['groove', 'step', 'clap', 'twist', 'step', 'turn'];
const COLORS = { body: 0xebe7df, joint: 0xff6a1a, dark: 0x22272b, stool: 0x6d757b };

// Szkielet zgodny nazwami z Mixamo (po wczytaniu przez three.js GLTFLoader: "mixamorigHips" itd.)
export const BONE_PREFIX = 'mixamorig';
export const BONE_DEF = [
  ['Hips', null], ['Spine', 'Hips'], ['Spine1', 'Spine'], ['Spine2', 'Spine1'], ['Neck', 'Spine2'], ['Head', 'Neck'], ['HeadTop_End', 'Head'],
  ['LeftShoulder', 'Spine2'], ['LeftArm', 'LeftShoulder'], ['LeftForeArm', 'LeftArm'], ['LeftHand', 'LeftForeArm'], ['LeftHand_End', 'LeftHand'],
  ['RightShoulder', 'Spine2'], ['RightArm', 'RightShoulder'], ['RightForeArm', 'RightArm'], ['RightHand', 'RightForeArm'], ['RightHand_End', 'RightHand'],
  ['LeftUpLeg', 'Hips'], ['LeftLeg', 'LeftUpLeg'], ['LeftFoot', 'LeftLeg'], ['LeftToeBase', 'LeftFoot'], ['LeftToe_End', 'LeftToeBase'],
  ['RightUpLeg', 'Hips'], ['RightLeg', 'RightUpLeg'], ['RightFoot', 'RightLeg'], ['RightToeBase', 'RightFoot'], ['RightToe_End', 'RightToeBase'],
];

// ===== MATEMATYKA =====
const TAU = Math.PI * 2;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const herm = (p0, v0, p1, v1, T, t) => { const s = t / T, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * T * v0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * T * v1; };
const fr = x => x - Math.floor(x);
const wrapA = a => a - TAU * Math.round(a / TAU);
const rotY = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c + z * s, z: -x * s + z * c }; };
const KEYS = ['rx', 'ry', 'rz', 'pY', 'pP', 'pR', 'sY', 'sP', 'sR', 'cY', 'cP', 'cR', 'hY', 'hP', 'hR',
  'aLP', 'aLR', 'aLY', 'aLE', 'aLS', 'aRP', 'aRR', 'aRY', 'aRE', 'aRS',
  'fLx', 'fLy', 'fLz', 'fLp', 'fLw', 'gL', 'fRx', 'fRy', 'fRz', 'fRp', 'fRw', 'gR',
  'hLx', 'hLy', 'hLz', 'hLw', 'hRx', 'hRy', 'hRz', 'hRw',
  // ASSETY_VR: łokieć w bok (e), nadgarstek (t skręt: + wnętrze dłoni do tyłu, f zgięcie do wnętrza dłoni) i palce 0–5 (kciuk … mały, rozstaw)
  'eL', 'eR', 'wLt', 'wLf', 'wRt', 'wRf', 'cL0', 'cL1', 'cL2', 'cL3', 'cL4', 'cL5', 'cR0', 'cR1', 'cR2', 'cR3', 'cR4', 'cR5'];
const setFingers = (P, s, v, w = 1) => { for (let i = 0; i < 6; i++) { const k = 'c' + s + i; P[k] = lerp(P[k] ?? N0[k], v[i], w); } return P; };
function neutral() {
  return { rx: 0, ry: STAND - 0.04, rz: 0, pY: 0, pP: 0.04, pR: 0, sY: 0, sP: 0, sR: 0, cY: 0, cP: 0, cR: 0, hY: 0, hP: 0, hR: 0,
    aLP: 0, aLR: 0.12, aLY: 0, aLE: 0.3, aLS: 0, aRP: 0, aRR: 0.12, aRY: 0, aRE: 0.3, aRS: 0,
    fLx: NEUT, fLy: ANK, fLz: 0, fLp: 0, fLw: 0.08, gL: 1, fRx: -NEUT, fRy: ANK, fRz: 0, fRp: 0, fRw: -0.08, gR: 1,
    hLx: 0.2, hLy: 0.75, hLz: 0.05, hLw: 0, hRx: -0.2, hRy: 0.75, hRz: 0.05, hRw: 0,
    eL: 0, eR: 0, wLt: 0.25, wLf: 0.08, wRt: 0.25, wRf: 0.08,
    ...Object.fromEntries(['L', 'R'].flatMap(s => PALCE.luzno.map((x, i) => ['c' + s + i, x]))) };
}
const N0 = neutral();
function blend(a, b, w) { const o = {}; for (const k of KEYS) { const x = a[k] ?? N0[k], y = b[k] ?? N0[k]; o[k] = x + (y - x) * w; } return o; }
const pz = o => Object.assign(neutral(), o);
const ball = th => ({ z: FB - FB * Math.cos(th) + ANK * Math.sin(th), y: FB * Math.sin(th) + ANK * Math.cos(th) }); // kostka przy pięcie uniesionej o th

/**
 * Tworzy postać z animacją proceduralną.
 * @param {object} [opts]
 * @param {boolean} [opts.mannequin=true]  dodaj skórowany manekin (bez niego jest tylko szkielet)
 * @param {boolean} [opts.rootMotion=true] postać sama przesuwa się po scenie (false = bieżnia, jak w demie)
 * @param {boolean} [opts.stool=true]      pokaż stołek przy siadaniu
 * @param {boolean} [opts.debug=false]     linie szkieletu, środek masy, punkt przechwycenia, obrys podparcia
 * @param {object}  [opts.colors]          {body, joint, dark, stool}
 */
export function createProcAnim(opts = {}) {
  const o = { mannequin: true, rootMotion: true, stool: true, debug: false, ...opts };
  const col = { ...COLORS, ...(opts.colors || {}) };

  // ===== STAN =====
  let mode = 'loco', act = null, rest = null, want = null, fade = null, leap = null;   // mode: loco | bal | act | rest
  let v = 0, tv = 0, ph = 0, accLean = 0, jumpT = -1, pending = false, resume = 0, time = 0, dist = 0;
  let danceOn = false, dW = 0, dStart = 0, beat = 0, bpm = 112, lastP = null, lastRaw = neutral(), danceInfo = null;
  let slope = 0, slopeT = 0, yaw = 0, groundY = 0, steer = null, turnRate = 0, wantJump = false;
  const O = { x: 0, z: 0 };
  let turnBack = false, yawHome = 0;
  const spr = {}, pert = {}; for (const k of PERT_KEYS) pert[k] = { x: 0, v: 0 };
  const listeners = [];
  const emit = (type, data) => { for (const f of listeners) try { f(type, data); } catch (e) { console.error(e); } };
  const gY = z => z * Math.tan(slope);

  // ===== GEOMETRIA NOGI =====
  const tqA = new THREE.Quaternion(), tEu = new THREE.Euler(), tvR = new THREE.Vector3();
  function hipJ(F, sg, out) { tqA.setFromEuler(tEu.set(F.pP, F.pY, F.pR, 'YXZ')); return out.set(sg * HW, -HD, 0).applyQuaternion(tqA).add(tvR.set(F.rx, F.ry, F.rz)); }
  function legAng(H, ay, az) {
    const dz = az - H.z, dy = ay - H.y, d = cl(Math.hypot(dz, dy), 0.2, LEG * 0.9995);
    const al = Math.atan2(dz, -dy), be = Math.acos(cl((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    return { h: al + be, k: Math.PI - Math.acos(cl((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) };
  }
  const fk = (H, h, k) => ({ z: H.z + L1 * Math.sin(h) + L2 * Math.sin(h - k), y: H.y - L1 * Math.cos(h) - L2 * Math.cos(h - k) });

  // ===== LOKOMOCJA (stanie → chód → bieg, także na zboczu) =====
  function gait(v) {
    const r = sm(1.6, 2.4, v), m = sm(0, 0.6, v), sp = sm(2.5, 5.5, v), wv = sm(0, 1.5, v);
    const up = cl(slope / 0.2, 0, 1.3), dn = cl(-slope / 0.2, 0, 1.3);
    const f = lerp(0.5 + 0.3 * v, 1.12 + 0.085 * v, r) * (1 + 0.07 * (up + dn));
    const duty = lerp(0.58, cl((0.35 - 0.04 * v) * f, 0.2, 0.42), r);
    const S = v / f * duty;
    return { v, r, m, sp, f, duty, S, up, dn, zLand: S * lerp(0.45, 0.46, r),
      HS: lerp(0.3, 0.1, r) * m * cl(1 - 0.7 * up + 0.4 * dn, 0.2, 1.6), TO: lerp(0.55, 0.8, r) * m * (1 + 0.15 * up), fx: lerp(lerp(NEUT, 0.1, m), 0.065, r),
      kmax: lerp(0.25 + 0.85 * wv, lerp(1.5, 2.3, sp), r) + 0.25 * up * m, sK: lerp(0.33, 0.5, r),
      hmax: lerp(0.08 + 0.4 * wv, lerp(0.75, 1.05, sp), r) + 0.3 * up * m, sH: lerp(0.72, 0.8, r),
      adMid: lerp(0.12, 0.05, r) };
  }
  function stance(Gt, u) {
    const zA = Gt.zLand - Gt.S * u, hs = Gt.HS * (1 - sm(0, 0.18, u)), hr = Gt.TO * sm(0.55, 1, u);
    let q;
    if (hr > hs) { const th = hr; q = { z: zA + FB - FB * Math.cos(th) + ANK * Math.sin(th), y: FB * Math.sin(th) + ANK * Math.cos(th), p: -th }; }
    else { const th = hs; q = { z: zA - HB + HB * Math.cos(th) - ANK * Math.sin(th), y: HB * Math.sin(th) + ANK * Math.cos(th), p: th }; }
    const c = Math.cos(slope), s = Math.sin(slope);
    return { z: q.z * c - q.y * s, y: q.z * s + q.y * c, p: q.p + slope };
  }
  const hA = new THREE.Vector3(), hB = new THREE.Vector3();
  function frameAt(Gt, ph, t, lean) {
    const { r, m, duty } = Gt, idle = 1 - sm(0, 0.35, Gt.v);
    const c1 = Math.cos(TAU * (ph - duty / 2)), c2 = Math.cos(2 * TAU * (ph - duty / 2));
    const F = { rx: lerp(0.028, 0.01, r) * m * c1 + idle * 0.014 * Math.sin(t * 0.55), rz: 0,
      ry: STAND - 0.012 - lerp(0.018, 0.03, r) * m + lerp(0.018, -0.03, r) * m * c2 + idle * 0.004 * Math.sin(t * 1.5) - 0.05 * Gt.dn * m,
      pY: -lerp(0.09, 0.1, r) * m * Math.cos(TAU * ph),
      pR: lerp(0.07, 0.05, r) * m * c1 + idle * 0.025 * Math.sin(t * 0.55),
      pP: lerp(0.04, 0.1, r) * m + lean + slope * (slope > 0 ? 0.5 : 0.3) };
    hipJ(F, 1, hA); const yo = [hA.y - F.ry]; hipJ(F, -1, hB); yo.push(hB.y - F.ry);
    const xs = [hA.x, hB.x], zs = [hA.z, hB.z];
    const bound = (i, sg, st) => { const dx = sg * Gt.fx - xs[i], dz = st.z - zs[i], q = (LEG * 0.99) ** 2 - dx * dx - dz * dz; return q > 0 ? st.y + Math.sqrt(q) - yo[i] : 9; };
    [1, -1].forEach((sg, i) => { // biodro nie wyżej niż sięga noga podporowa
      const p = fr(ph + (sg > 0 ? 0 : 0.5)); let b;
      if (p < duty) b = bound(i, sg, stance(Gt, p / duty));
      else { const s = (p - duty) / (1 - duty); b = Math.min(bound(i, sg, stance(Gt, 0)) + 0.3 * (1 - sm(0.6, 1, s)), bound(i, sg, stance(Gt, 1)) + 0.3 * sm(0, 0.4, s)); }
      F.ry = smin(F.ry, b, 0.04);
    });
    return F;
  }
  function swingTarget(Gt, sg, s, t, lean, Hn, ov) {
    const d = Gt.duty, off = sg > 0 ? 0 : 0.5, e = 0.02, kk = (1 - d) / (e * d);
    const ang = (phx, st) => { hipJ(frameAt(Gt, phx, t, lean), sg, hB); return legAng(hB, st.y, st.z); };
    const S0 = stance(Gt, 1), S1 = stance(Gt, 0);
    const a0 = ang(d - off, S0), a0m = ang(d - off - e * d, stance(Gt, 1 - e)), a1 = ang(1 - off, S1), a1p = ang(1 - off + e * d, stance(Gt, e));
    const sl = x => cl(x, -5, 5);
    const s0h = sl((a0.h - a0m.h) * kk), s0k = sl((a0.k - a0m.k) * kk), s1h = sl((a1p.h - a1.h) * kk), s1k = sl((a1p.k - a1.k) * kk);
    const hmax = Math.max(Gt.hmax, a0.h + 0.02, a1.h + 0.02), kmax = Math.max(Gt.kmax, a0.k + 0.05, a1.k + 0.05);
    let h = s < Gt.sH ? herm(a0.h, s0h, hmax, 0, Gt.sH, s) : herm(hmax, 0, a1.h, s1h, 1 - Gt.sH, s - Gt.sH);
    let k = s < Gt.sK ? herm(a0.k, s0k, kmax, 0, Gt.sK, s) : herm(kmax, 0, a1.k, s1k, 1 - Gt.sK, s - Gt.sK);
    h = lerp(lerp(a0.h, a1.h, s), h, Gt.m); k = Math.max(0.02, lerp(lerp(a0.k, a1.k, s), k, Gt.m));
    if (ov && ov.w > 0) { h = lerp(h, ov.h, ov.w); k = lerp(k, ov.k, ov.w); }
    const ad0 = S0.p - (a0.h - a0.k), ad1 = S1.p - (a1.h - a1.k);
    const ad = s < 0.45 ? herm(ad0, 0, Gt.adMid, 0, 0.45, s) : herm(Gt.adMid, 0, ad1, 0, 0.55, s - 0.45);
    const P = fk(Hn, h, k);
    return { x: sg * Gt.fx, y: P.y + 0.05 * Gt.up * Math.sin(Math.PI * s), z: P.z, p: (h - k) + lerp(lerp(ad0, ad1, s), ad, Gt.m), g: 0 };
  }
  const hN = new THREE.Vector3();
  function loco(t, ph, v, lean, lp) {
    const Gt = gait(v), F = frameAt(Gt, ph, t, lean);
    if (lp) { F.ry += lp.dy; F.pP += lp.dp; }
    const P = { ...F };
    const { r, m, sp } = Gt, idle = 1 - sm(0, 0.35, v), c2 = Math.cos(2 * TAU * (ph - Gt.duty / 2));
    P.sY = -0.8 * F.pY; P.sR = -0.6 * F.pR; P.sP = lerp(0, 0.03, r) * m + lean * 0.5;
    P.cY = -0.9 * F.pY; P.cR = -0.35 * F.pR; P.cP = idle * 0.02 * Math.sin(t * TAU / 4.2) + lerp(0, 0.02, r) * m + r * m * 0.025 * c2;
    P.hP = -(F.pP + P.sP + P.cP) * 0.85 + 0.04; P.hR = -(F.pR + P.sR + P.cR) * 0.9;
    P.hY = -(F.pY + P.sY + P.cY) * 0.9 + idle * 0.35 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 1);
    const A = lerp(0.3, 0.75 + 0.25 * sp, r) * m, bias = lerp(0.04, 0.06, r) * m, ca = Math.cos(TAU * (ph - 0.03));
    P.aLP = A * ca - bias; P.aRP = -A * ca - bias;
    const base = lerp(0.2, lerp(1.35, 1.55, sp), r) * m + 0.12 * (1 - m), ev = lerp(0.15, 0.3, r) * m;
    P.aLE = base - ev * ca; P.aRE = base + ev * ca;
    P.aLR = P.aRR = lerp(0.1, 0.14, r) * m + 0.08 * (1 - m) + 0.12 * Gt.dn * m; P.aLY = P.aRY = lerp(0, 0.32, r) * m;
    for (const s of ['L', 'R']) { setFingers(P, s, PALCE.piesc, 0.6 * r * m); P['w' + s + 't'] = 0.25 * (1 - r * m); P['w' + s + 'f'] = 0.08; P['e' + s] = 0; }   // w biegu dłonie lekko zaciśnięte
    P.aLS = r * m * 0.12 * Math.max(0, -ca); P.aRS = r * m * 0.12 * Math.max(0, ca);
    for (const sg of [1, -1]) {
      const s = sg > 0 ? 'L' : 'R', p = fr(ph + (sg > 0 ? 0 : 0.5));
      let q;
      if (p < Gt.duty) { const st = stance(Gt, p / Gt.duty); q = { x: sg * Gt.fx, y: st.y, z: st.z, p: st.p, g: 1 }; }
      else {
        hipJ(F, sg, hN); const ov = lp && lp.ws > 0 ? (sg === lp.front ? { w: lp.ws, h: 1.05, k: 0.25 } : { w: lp.ws, h: -0.5, k: 1.0 }) : null;
        q = swingTarget(Gt, sg, (p - Gt.duty) / (1 - Gt.duty), t, lean, hN, ov);
        if (lp && lp.dy < 0) q.y -= lp.dy; // ugięcie przed wybiciem i przy lądowaniu nie obniża stopy w powietrzu
      }
      P['f' + s + 'x'] = q.x; P['f' + s + 'y'] = q.y; P['f' + s + 'z'] = q.z; P['f' + s + 'p'] = q.p; P['f' + s + 'w'] = F.pY * 0.5 + 0.08 * sg; P['g' + s] = q.g;
    }
    if (lp && lp.wa > 0) { // ręce w locie: przeciwna do nogi wykrocznej w przód i w górę
      const fs = lp.front > 0 ? 'L' : 'R', os = lp.front > 0 ? 'R' : 'L';
      P['a' + os + 'P'] = lerp(P['a' + os + 'P'], -1.5, lp.wa); P['a' + os + 'E'] = lerp(P['a' + os + 'E'], 0.7, lp.wa); P['a' + os + 'R'] += 0.15 * lp.wa;
      P['a' + fs + 'P'] = lerp(P['a' + fs + 'P'], 0.6, lp.wa); P['a' + fs + 'R'] += 0.25 * lp.wa;
    }
    return P;
  }

  // ===== SKOK Z MIEJSCA =====
  function jump(t) {
    const yC = STAND - 0.33, y1 = HD + LEG * 0.995 + ball(0.7).y, V0 = JT.v0;
    let ry, rz = 0, pP = 0, sP = 0, cP = 0, arm = 0, el = 0.12, th = 0, fy = null, fz = null, g = 1, fx = NEUT;
    const t1 = JT.a, t2 = t1 + JT.b, t3 = t2 + JT.f, t4 = t3 + JT.d;
    if (t < t1) { const e = sm(0, 1, t / t1); ry = lerp(STAND - 0.015, yC, e); rz = -0.12 * e; pP = 0.5 * e; sP = 0.12 * e; cP = 0.05 * e; arm = 0.95 * e; el = lerp(0.12, 0.35, e); }
    else if (t < t2) { const u = t - t1, s = u / JT.b, e = sm(0, 1, s); ry = herm(yC, 0, y1, V0, JT.b, u); rz = lerp(-0.12, 0, e); pP = lerp(0.5, 0.06, e); sP = lerp(0.12, 0, s); cP = lerp(0.05, -0.05, s); arm = lerp(0.95, -2.5, e); el = lerp(0.35, 0.2, s); th = 0.7 * sm(0.25, 1, s); }
    else if (t < t3) {
      const u = t - t2, s = u / JT.f, bump = Math.pow(Math.sin(Math.PI * s), 1.5);
      ry = y1 + V0 * u - 0.5 * G * u * u; pP = 0.06 + 0.22 * bump + 0.08 * s; sP = 0.06 * bump; cP = -0.05 + 0.05 * s;
      arm = lerp(-2.5, -0.7, sm(0.1, 0.95, s)); el = lerp(0.2, 0.5, s); th = lerp(0.7, 0.5, s) - 0.25 * bump;
      const ext = lerp(y1 - HD - ball(0.7).y, y1 - HD - ball(0.5).y, s) - 0.33 * bump;
      fy = ry - HD - ext; fz = lerp(ball(0.7).z, ball(0.5).z, s) + 0.06 * bump; g = 0; fx = NEUT + 0.02 * bump;
    }
    else if (t < t4) { const u = t - t3, s = u / JT.d, e = sm(0, 1, s); ry = herm(y1, -V0, STAND - 0.31, 0, JT.d, u); rz = -0.1 * e; th = 0.5 * (1 - sm(0, 0.4, s)); pP = lerp(0.14, 0.45, e); sP = 0.1 * s; arm = lerp(-0.7, -0.5, s); el = 0.5; }
    else { const e = sm(0, 1, cl((t - t4) / JT.e)); ry = lerp(STAND - 0.31, STAND - 0.015, e); rz = lerp(-0.1, 0, e); pP = lerp(0.45, 0, e); sP = lerp(0.1, 0, e); arm = lerp(-0.5, 0, e); el = lerp(0.5, 0.12, e); }
    if (fy === null) { const b = ball(th); fy = b.y; fz = b.z; }
    // wymach rąk zaczyna się już w przysiadzie (ok. 0,4 s), jak w skoku z zamachem
    arm = 0.95 * sm(0, t1 - 0.04, t) - 3.45 * sm(t1 - 0.1, t2 + 0.12, t) + 1.8 * sm(t2 + 0.15, t3 - 0.05, t) + 0.2 * sm(t3, t4, t) + 0.5 * sm(t4, t4 + JT.e, t);
    const P = { rx: 0, ry, rz, pY: 0, pP, pR: 0, sY: 0, sP, sR: 0, cY: 0, cP, cR: 0, hY: 0, hR: 0, aLS: 0, aRS: 0 };
    P.hP = -(pP + sP + cP) * 0.85 + 0.05;
    P.aLP = P.aRP = arm; P.aLE = P.aRE = el; P.aLR = P.aRR = 0.12 + 0.1 * sm(0, -2.5, arm); P.aLY = P.aRY = 0;
    P.fLx = fx; P.fRx = -fx; P.fLy = P.fRy = fy; P.fLz = P.fRz = fz; P.fLp = P.fRp = -th; P.fLw = 0.08; P.fRw = -0.08; P.gL = P.gR = g;
    return P;
  }

  // ===== TANIEC =====
  const pulse = (b, w = 0.22) => { const x = fr(b), d = x > 0.5 ? x - 1 : x; return Math.exp(-((d / w) ** 2)); };
  function setFoot(P, s, q) { P['f' + s + 'x'] = q.x; P['f' + s + 'y'] = q.y; P['f' + s + 'z'] = q.z; P['f' + s + 'p'] = q.p; P['f' + s + 'w'] = q.w; P['g' + s] = q.g; }
  function finish(P, nod, yawComp) {
    P.hP += -(P.pP + P.sP + P.cP) * 0.8 + nod; P.hR += -(P.pR + P.sR + P.cR) * 0.7; P.hY += -(P.sY + P.cY + P.pY * yawComp) * 0.7;
  }
  function wCurve(b, K) { if (b <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) { if (b <= K[i][0]) return lerp(K[i - 1][1], K[i][1], sm(K[i - 1][0], K[i][0], b)); } return K[K.length - 1][1]; }
  function track(b, init, keys) { // tor stopy po krokach {t, x, z, w, d, h, touch}
    let px = init.x, pz0 = init.z, pw = init.w, pth = 0;
    for (const k of keys) {
      const d = k.d || 0.45, st = k.t - d, nth = k.touch ? 0.45 : 0;
      if (b < st) break;
      if (b < k.t) {
        const s = (b - st) / d, e = s * s * (3 - 2 * s), th = lerp(pth, nth, e) + (k.touch ? 0.15 : 0.3) * Math.sin(Math.PI * s), bp = ball(th);
        return { x: lerp(px, k.x, e), z: lerp(pz0, k.z, e) + bp.z, y: bp.y + (k.h || 0.07) * Math.sin(Math.PI * s), p: -th, w: lerp(pw, k.w ?? pw, e), g: 0, lift: 1 };
      }
      px = k.x; pz0 = k.z; pw = k.w ?? pw; pth = nth;
    }
    const bp = ball(pth); return { x: px, z: pz0 + bp.z, y: bp.y, p: -pth, w: pw, g: pth > 0 ? 0 : 1, lift: 0 };
  }
  function mGroove(b, heel = 1) {
    const P = neutral(), env = sm(0.3, 1.2, b) * (1 - sm(7.0, 7.8, b)) * heel;
    const sw = Math.cos(Math.PI * b), pu = pulse(b), pu2 = pulse(b - 0.12), pu3 = pulse(b - 0.22);
    const thL = 0.4 * env * sm(0.1, 0.9, -sw), thR = 0.4 * env * sm(0.1, 0.9, sw), bl = ball(thL), br = ball(thR);
    setFoot(P, 'L', { x: NEUT, y: bl.y, z: bl.z, p: -thL, w: 0.08, g: thL < 0.05 ? 1 : 0 });
    setFoot(P, 'R', { x: -NEUT, y: br.y, z: br.z, p: -thR, w: -0.08, g: thR < 0.05 ? 1 : 0 });
    P.rx = 0.055 * sw; P.ry = STAND - 0.04 - 0.035 * pu; P.rz = -0.01 * pu;
    P.pR = 0.075 * sw; P.pY = 0.1 * Math.sin(Math.PI * b * 0.5); P.pP = 0.05 + 0.03 * pu;
    P.sR = -0.5 * P.pR; P.cR = -0.45 * P.pR; P.sY = -0.5 * P.pY; P.cY = -0.4 * P.pY;
    P.sP = 0.02 * pu; P.cP = 0.07 * pu2 - 0.02;
    P.aLS = 0.6 * pu2 * sm(-0.2, 1, sw); P.aRS = 0.6 * pu2 * sm(-0.2, 1, -sw);
    P.aLP = -0.45 - 0.2 * sw - 0.1 * pu2; P.aRP = -0.45 + 0.2 * sw - 0.1 * pu2;
    P.aLE = P.aRE = 1.5 + 0.2 * pu2; P.aLR = P.aRR = 0.22; P.aLY = P.aRY = 0.15;
    finish(P, 0.09 * pu3, 1); P.hR += 0.05 * sw;
    return P;
  }
  const STEP_L = [{ t: 2, x: -0.12, z: 0.05, touch: 1 }, { t: 3, x: 0.27, z: 0, h: 0.09 }, { t: 6, x: -0.12, z: 0.05, touch: 1 }, { t: 7, x: NEUT, z: 0 }];
  const STEP_R = [{ t: 1, x: -0.27, z: 0, h: 0.09 }, { t: 4, x: 0.12, z: 0.05, touch: 1 }, { t: 5, x: -0.27, z: 0, h: 0.09 }, { t: 7.5, x: -NEUT, z: 0 }];
  const STEP_W = [[0, 0.5], [0.5, 0.2], [1.1, 0.88], [2.55, 0.88], [3.1, 0.12], [4.55, 0.12], [5.1, 0.88], [6.55, 0.88], [7.1, 0.2], [7.6, 0.5]];
  function mStep(b) {
    const P = neutral(), pu = pulse(b), pu2 = pulse(b - 0.12);
    const L = track(b, { x: NEUT, z: 0, w: 0.08 }, STEP_L), R = track(b, { x: -NEUT, z: 0, w: -0.08 }, STEP_R);
    setFoot(P, 'L', L); setFoot(P, 'R', R);
    const w = wCurve(b, STEP_W), lr = (0.5 - w) * 2;
    P.rx = lerp(L.x, R.x, w) * 0.9; P.rz = 0.01; P.ry = STAND - 0.065 - 0.03 * pu;
    P.pR = 0.1 * lr; P.pY = 0.1 * lr; P.pP = 0.05 + 0.02 * pu;
    P.sR = -0.5 * P.pR; P.cR = -0.5 * P.pR - 0.04 * lr; P.sY = -0.4 * P.pY; P.cY = -0.4 * P.pY;
    P.cP = 0.05 * pu2 - 0.01;
    const sn = Math.sin(Math.PI * (b - 0.15));
    P.aLP = -0.35 - 0.3 * sn; P.aRP = -0.35 + 0.3 * sn; P.aLE = P.aRE = 1.25 + 0.25 * pu2;
    P.aLR = P.aRR = 0.2; P.aLY = P.aRY = 0.1; P.aLS = 0.3 * pu2 * sm(0, 1, -lr); P.aRS = 0.3 * pu2 * sm(0, 1, lr);
    finish(P, 0.08 * pulse(b - 0.22), 1); P.hR += 0.07 * lr;
    return P;
  }
  function mClap(b) {
    const P = mGroove(b, 0.6), x = fr((b - 1) / 2) * 2, dc = Math.min(x, 2 - x), c = Math.exp(-((dc / 0.3) ** 2));
    P.aLP = P.aRP = lerp(-0.55, -1.0, c); P.aLY = P.aRY = lerp(-0.25, 0.3, c); P.aLE = P.aRE = lerp(0.9, 0.95, c); P.aLR = P.aRR = lerp(0.35, 0.0, c);
    P.aLS *= 0.5; P.aRS *= 0.5; P.cP += 0.04 * c;
    return P;
  }
  function mTwist(b) {
    const P = neutral(), tw = Math.cos(Math.PI * b) * sm(0.2, 1, b) * (1 - sm(7, 7.8, b)), dip = 0.5 - 0.5 * Math.cos(TAU * b / 8), pu = pulse(b);
    P.pY = 0.42 * tw; P.sY = -0.45 * P.pY; P.cY = -0.45 * P.pY;
    P.ry = STAND - 0.05 - 0.12 * dip - 0.02 * pu; P.pP = 0.08 + 0.2 * dip; P.sP = 0.03; P.cP = 0.02 + 0.06 * dip;
    P.rx = 0.02 * tw; P.pR = 0.04 * tw; P.sR = -0.5 * P.pR; P.cR = -0.4 * P.pR;
    for (const sg of [1, -1]) {
      const yw = 0.75 * P.pY + 0.08 * sg, th = 0.12 * Math.abs(tw), bx = sg * NEUT + FB * Math.sin(0.08 * sg), bp = ball(th);
      setFoot(P, sg > 0 ? 'L' : 'R', { x: bx - FB * Math.sin(yw), z: FB - FB * Math.cos(yw) + bp.z - FB * (1 - Math.cos(0.08)), y: bp.y, p: -th, w: yw, g: 1 });
    }
    P.aLP = -0.55 - 0.15 * tw; P.aRP = -0.55 + 0.15 * tw; P.aLE = P.aRE = 1.45; P.aLR = P.aRR = 0.25;
    P.aLY = 0.1 + 0.4 * tw; P.aRY = 0.1 - 0.4 * tw;
    finish(P, 0.06 * pulse(b - 0.2), 1);
    return P;
  }
  const TURN_TH = b => TAU * sm(4, 7, b);
  const TURN_STEPS = (() => {
    const res = []; let prev = 4;
    for (let k = 1; k <= 6; k++) { let lo = 4, hi = 7; const tg = k * TAU / 6; for (let i = 0; i < 40; i++) { const md = (lo + hi) / 2; if (TURN_TH(md) < tg) lo = md; else hi = md; } res.push({ t: hi, d: Math.min(0.42, (hi - prev) * 0.85), a: k * TAU / 6, sg: k % 2 ? 1 : -1 }); prev = hi; }
    res.push({ t: 7.5, d: 0.42, a: TAU, sg: 1 }); return res;
  })();
  const TURN_L = TURN_STEPS.filter(s => s.sg > 0).map(s => ({ t: s.t, d: s.d, x: NEUT * Math.cos(s.a), z: -NEUT * Math.sin(s.a), w: s.a + 0.08, h: 0.06 }));
  const TURN_R = TURN_STEPS.filter(s => s.sg < 0).map(s => ({ t: s.t, d: s.d, x: -NEUT * Math.cos(s.a), z: NEUT * Math.sin(s.a), w: s.a - 0.08, h: 0.06 }));
  function mTurn(b) { const k = sm(3.5, 4.3, b); if (k <= 0) return turnPrep(b); const T = turnPose(b); return k >= 1 ? T : blend(turnPrep(Math.min(b, 4.3)), T, k); }
  function turnPrep(b) {
    const P = mGroove(Math.min(b, 4), 1 - sm(2.8, 3.6, b)), wu = sm(2.6, 3.8, b);
    P.pY = lerp(P.pY, -0.3, wu); P.cY = lerp(P.cY, -0.15, wu); P.aLE = lerp(P.aLE, 1.7, wu); P.aRE = lerp(P.aRE, 1.7, wu);
    return P;
  }
  function turnPose(b) {
    const P = neutral(), th = TURN_TH(b) - 0.3 * (1 - sm(3.8, 4.8, b)), pu = pulse(b);
    const L = track(b, { x: NEUT, z: 0, w: 0.08 }, TURN_L), R = track(b, { x: -NEUT, z: 0, w: -0.08 }, TURN_R);
    for (const [F, sg] of [[L, 1], [R, -1]]) { if (!F.lift) F.w = F.w + cl(th + 0.08 * sg - F.w, -0.5, 0.5); }
    L.w = wrapA(L.w); R.w = wrapA(R.w);
    setFoot(P, 'L', L); setFoot(P, 'R', R);
    const w = L.lift ? 0.8 : R.lift ? 0.2 : 0.5;
    P.rx = lerp(L.x, R.x, w); P.rz = lerp(L.z - ball(0).z, R.z - ball(0).z, w) * 0.5;
    P.pY = wrapA(th); P.ry = STAND - 0.05 - 0.02 * pu; P.pP = 0.05; P.cY = 0.12 * sm(4, 5, b) * (1 - sm(6, 7, b));
    P.aLP = P.aRP = -0.6; P.aLE = P.aRE = 1.7; P.aLR = P.aRR = 0.3; P.aLY = P.aRY = 0.25;
    finish(P, 0.04 * pu, 0);
    return P;
  }
  const MOVE_FN = { groove: mGroove, step: mStep, clap: mClap, twist: mTwist, turn: mTurn };
  function dancePose(lb) {
    if (lb < 0) return { P: mGroove(0), move: 'groove', count: 0 };
    const p = Math.floor(lb / 8), b = lb - p * 8, cur = MOVES[p % MOVES.length], fn = MOVE_FN[cur];
    let P = fn(b);
    if (b > 7.6) P = blend(P, MOVE_FN[MOVES[(p + 1) % MOVES.length]](0), 0.5 * sm(7.6, 8, b));
    else if (b < 0.4 && p > 0) P = blend(MOVE_FN[MOVES[(p - 1) % MOVES.length]](8), P, 0.5 + 0.5 * sm(0, 0.4, b));
    return { P, move: cur, count: Math.floor(b) + 1 };
  }

  // ===== POZY POMOCNICZE (siadanie, leżenie, wstawanie) =====
  function hands(P, x, y, z, w) { P.hLx = x; P.hLy = y; P.hLz = z; P.hLw = w; P.hRx = -x; P.hRy = y; P.hRz = z; P.hRw = w; return P; }
  function feetFlat(P, z, x = NEUT) { P.fLx = x; P.fRx = -x; P.fLz = P.fRz = z; P.fLy = P.fRy = ANK; P.fLp = P.fRp = 0; P.gL = P.gR = 1; return P; }
  function feetBall(P, z, th, x = NEUT) { const b = ball(th); P.fLx = x; P.fRx = -x; P.fLz = P.fRz = z + b.z; P.fLy = P.fRy = b.y; P.fLp = P.fRp = -th; return P; }
  function feetHeel(P, z, th, x = NEUT) { P.fLx = x; P.fRx = -x; P.fLz = P.fRz = z - HB + HB * Math.cos(th) - ANK * Math.sin(th); P.fLy = P.fRy = HB * Math.sin(th) + ANK * Math.cos(th); P.fLp = P.fRp = th; return P; }
  function lookFwd(P, k = 0.7) { P.hP = -(P.pP + P.sP + P.cP) * k; return P; }
  function kneel(P, s, kz = null, dir = 1, ay = 0.16) { // kolano na ziemi, palce podwinięte
    const sg = s === 'L' ? 1 : -1; hipJ(P, sg, hA);
    const dy = Math.max(0, hA.y - 0.065), r = Math.sqrt(Math.max(0, L1 * L1 - dy * dy)), kzz = kz ?? hA.z + dir * r;
    const adz = Math.sqrt(Math.max(0, L2 * L2 - (ay - 0.065) ** 2));
    P['f' + s + 'x'] = hA.x; P['f' + s + 'y'] = ay; P['f' + s + 'z'] = kzz - adz; P['f' + s + 'p'] = -1.35; P['f' + s + 'w'] = 0.05 * sg; P['g' + s] = 0;
    return P;
  }
  function standPose(z = 0) { return pz({ ry: STAND - 0.015, rz: z, pP: 0.03, aLE: 0.15, aRE: 0.15, aLR: 0.1, aRR: 0.1, fLz: z, fRz: z, hLz: z + 0.05, hRz: z + 0.05 }); }
  function seatPose(rt) {
    const P = hands(pz({ ry: 0.565, rz: -0.33, pP: -0.03, sP: 0.03, cP: 0.07, hP: 0.02, aLP: -0.35, aRP: -0.35, aLE: 0.9, aRE: 0.9, aLR: 0.15, aRR: 0.15 }), 0.16, 0.6, -0.05, 1);
    const eL = sm(0.3, 0.8, rt), eR = sm(0.6, 1.1, rt);
    P.fLz = 0.12 * eL; P.fLy = ANK + 0.025 * Math.sin(Math.PI * eL); P.fRz = 0.12 * eR; P.fRy = ANK + 0.025 * Math.sin(Math.PI * eR);
    P.fLw = 0.15; P.fRw = -0.15;
    const br = Math.sin(TAU * rt / 4.2);
    P.cP += 0.015 * br; P.sP += 0.008 * br; P.ry += 0.002 * br;
    P.hY = 0.45 * Math.sin(rt * 0.23) * Math.sin(rt * 0.09 + 1.3) * sm(1, 2.5, rt); P.hP += 0.06 * Math.sin(rt * 0.17);
    P.pR = 0.02 * Math.sin(rt * 0.13);
    return P;
  }
  function supPose() {
    return pz({ ry: 0.125, rz: -0.55, pP: -1.56, sP: 0, cP: 0.02, hP: 0.1,
      aLP: 0.15, aRP: 0.15, aLR: 0.35, aRR: 0.35, aLE: 0.25, aRE: 0.25,
      fLx: 0.14, fLy: 0.09, fLz: 0.36, fLp: 1.25, fLw: 0.3, gL: 0, fRx: -0.14, fRy: 0.09, fRz: 0.36, fRp: 1.25, fRw: -0.3, gR: 0 });
  }
  function supRest(rt) { const P = supPose(), br = Math.sin(TAU * rt / 4.5); P.cP += 0.02 * br; P.sP += 0.01 * br; P.hY = 0.25 * Math.sin(rt * 0.21) * sm(1, 3, rt); return P; }
  function pronePose() { const P = hands(pz({ ry: 0.11, rz: 0.78, pP: 1.48, hP: -0.15, hY: 1.1 }), 0.30, 0.03, 1.12, 1); kneel(P, 'L', null, -1); kneel(P, 'R', null, -1); return P; }
  function proneRest(rt) { const P = pronePose(), br = Math.sin(TAU * rt / 4.5); P.ry += 0.004 * br; P.cP += 0.01 * br; return P; }

  // ===== SEKWENCJE (klucze liczone z geometrii, spline bez przestrzeleń) =====
  function keySeq(keys, opt = {}) {
    const n = keys.length, ts = keys.map(k => k[0]), Ps = keys.map(k => k[1]), T = ts[n - 1], tan = {};
    for (const k of KEYS) {
      const m = new Array(n).fill(0);
      for (let i = 1; i < n - 1; i++) { const a = (Ps[i][k] - Ps[i - 1][k]) / (ts[i] - ts[i - 1]), b = (Ps[i + 1][k] - Ps[i][k]) / (ts[i + 1] - ts[i]); m[i] = a * b > 0 ? 2 / (1 / a + 1 / b) : 0; }
      tan[k] = m;
    }
    return { ...opt, T, sample(t) {
      const P = {};
      for (const k of KEYS) { const tt = cl(t - (LAG[k] || 0), 0, T); let i = 0; while (i < n - 2 && tt > ts[i + 1]) i++; P[k] = herm(Ps[i][k], tan[k][i], Ps[i + 1][k], tan[k][i + 1], ts[i + 1] - ts[i], tt - ts[i]); }
      return P;
    } };
  }
  function seqSitDown() {
    const k1 = pz({ ry: 0.9, rz: -0.07, pP: 0.32, sP: 0.04, aLP: -0.45, aRP: -0.45, aLE: 0.5, aRE: 0.5, aLR: 0.15, aRR: 0.15 });
    const k2 = pz({ ry: 0.72, rz: -0.2, pP: 0.6, sP: 0.08, aLP: -0.9, aRP: -0.9, aLE: 0.5, aRE: 0.5, aLR: 0.18, aRR: 0.18 });
    const k3 = pz({ ry: 0.58, rz: -0.31, pP: 0.5, sP: 0.06, aLP: -0.7, aRP: -0.7, aLE: 0.7, aRE: 0.7, aLR: 0.2, aRR: 0.2 });
    return keySeq([[0, standPose()], [0.45, k1], [1.0, k2], [1.45, k3], [2.0, seatPose(0)]], { id: 'sit_down', label: 'siada', fix: [[0.2, 1.4]], stool: true, end: 'sit',
      extra: (t, P) => { const g = Math.sin(Math.PI * cl((t - 0.05) / 0.8)); P.hY += 0.6 * g; P.cY += 0.12 * g; } });
  }
  function seqStandUp(rt) {
    const base = { ry: 0.565, rz: -0.33 };
    const k1 = hands(pz({ ...base, pP: 0.2, sP: 0.05, aLP: -0.5, aRP: -0.5, aLE: 0.6, aRE: 0.6 }), 0.16, 0.6, -0.02, 0.3);
    const k2 = pz({ ...base, pP: 0.75, sP: 0.08, aLP: -1.0, aRP: -1.0, aLE: 0.45, aRE: 0.45, aLR: 0.15, aRR: 0.15 });
    const k3 = pz({ ry: 0.62, rz: -0.24, pP: 0.72, sP: 0.06, aLP: -0.95, aRP: -0.95, aLE: 0.4, aRE: 0.4, aLR: 0.15, aRR: 0.15 });
    const k4 = pz({ ry: 0.86, rz: -0.08, pP: 0.3, aLP: -0.4, aRP: -0.4, aLE: 0.3, aRE: 0.3 });
    return keySeq([[0, seatPose(rt)], [0.4, k1], [0.85, k2], [1.15, k3], [1.65, k4], [2.2, standPose()]], { id: 'stand_up', label: 'wstaje ze stołka', fix: [[0.95, 2.1]], hideStool: true,
      extra: (t, P) => { P.fLy += 0.025 * Math.sin(Math.PI * cl(t / 0.4)); P.fRy += 0.025 * Math.sin(Math.PI * cl((t - 0.1) / 0.4)); } });
  }
  function seqLieDown() {
    const k1 = lookFwd(pz({ ry: 0.72, rz: -0.12, pP: 0.5, sP: 0.05, aLP: -0.8, aRP: -0.8, aLE: 0.5, aRE: 0.5, aLR: 0.15, aRR: 0.15 }), 0.6);
    const k2 = lookFwd(feetBall(hands(pz({ ry: 0.42, rz: -0.24, pP: 0.5, sP: 0.1, cP: 0.05, aLE: 0.3, aRE: 0.3 }), 0.26, 0.06, -0.5, 0.6), 0, 0.3), 0.6);
    const k3 = lookFwd(feetFlat(hands(pz({ ry: 0.13, rz: -0.46, pP: -0.25, sP: 0.08, cP: 0.06 }), 0.24, 0.04, -0.8, 1), 0.02), 0.6);
    const k4 = lookFwd(feetFlat(hands(pz({ ry: 0.13, rz: -0.5, pP: -0.65, sP: 0.05, cP: 0.05 }), 0.24, 0.04, -0.86, 1), 0.16), 0.6);
    const k5 = lookFwd(feetFlat(hands(pz({ ry: 0.125, rz: -0.53, pP: -1.15, sP: 0.03, cP: 0.03, aLE: 0.9, aRE: 0.9 }), 0.26, 0.04, -0.92, 0.6), 0.3), 0.5);
    return keySeq([[0, standPose()], [0.6, k1], [1.2, k2], [1.8, k3], [2.4, k4], [3.0, k5], [3.6, supPose()]], { id: 'lie_down', label: 'kładzie się', fix: [[0.2, 1.45, 0.4]], end: 'lie' });
  }
  function seqGetUpSup() {
    const k1 = lookFwd(feetFlat(pz({ ry: 0.13, rz: -0.5, pP: -0.15, sP: 0.2, cP: 0.15, aLP: -0.9, aRP: -0.9, aLE: 0.3, aRE: 0.3 }), 0.25), 0.5);
    const k2 = lookFwd(feetFlat(hands(pz({ ry: 0.13, rz: -0.48, pP: 0.35, sP: 0.12, cP: 0.05 }), 0.30, 0.05, -0.30, 1), 0), 0.5);
    const k3 = lookFwd(feetBall(hands(pz({ ry: 0.30, rz: -0.30, pP: 0.85, sP: 0.1, aLP: -0.6, aRP: -0.6 }), 0.30, 0.05, -0.30, 0.3), 0, 0.2), 0.5);
    const k4 = lookFwd(feetFlat(pz({ ry: 0.56, rz: -0.17, pP: 0.62, sP: 0.06, aLP: -0.9, aRP: -0.9, aLE: 0.4, aRE: 0.4, aLR: 0.15, aRR: 0.15 }), 0), 0.5);
    return keySeq([[0, supPose()], [0.7, k1], [1.25, k2], [1.75, k3], [2.25, k4], [2.9, standPose()]], { id: 'get_up', label: 'wstaje z podłogi', fix: [[1.85, 2.85]] });
  }
  function seqFallF() {
    const k1 = feetBall(pz({ ry: 0.86, rz: 0.10, pP: 0.35, sP: 0.05, aLP: -1.2, aRP: -1.2, aLR: 0.3, aRR: 0.3, aLE: 0.35, aRE: 0.35, hP: -0.25 }), 0, 0.35);
    const k2 = hands(pz({ ry: 0.50, rz: 0.36, pP: 0.8, sP: 0.05, aLP: -1.3, aRP: -1.3, aLR: 0.3, aRR: 0.3, aLE: 0.3, aRE: 0.3, hP: -0.45 }), 0.25, 0.12, 1.0, 0.6);
    kneel(k2, 'L', 0.50); kneel(k2, 'R', 0.50);
    const k3 = hands(pz({ ry: 0.50, rz: 0.54, pP: 1.4, hP: -0.6 }), 0.25, 0.03, 1.06, 1); kneel(k3, 'L', 0.50); kneel(k3, 'R', 0.50);
    const k4 = hands(pz({ ry: 0.22, rz: 0.70, pP: 1.45, hP: -0.35 }), 0.28, 0.03, 1.08, 1); kneel(k4, 'L', null, -1); kneel(k4, 'R', null, -1);
    return keySeq([[0, standPose()], [0.28, k1], [0.52, k2], [0.74, k3], [1.0, k4], [1.35, pronePose()]], { id: 'fall_forward', label: 'upada do przodu', end: 'prone', auto: true });
  }
  function seqFallB() {
    const k1 = feetHeel(pz({ ry: 0.72, rz: -0.14, pP: 0.35, sP: 0.1, aLP: -1.1, aRP: -1.1, aLR: 0.3, aRR: 0.3, aLE: 0.4, aRE: 0.4, hP: 0.4 }), 0, 0.25);
    const k2 = feetFlat(hands(pz({ ry: 0.13, rz: -0.42, pP: 0.25, sP: 0.1, cP: 0.1, hP: 0.45, aLE: 0.3, aRE: 0.3 }), 0.27, 0.04, -0.62, 0.8), 0.05, 0.12);
    const k3 = hands(pz({ ry: 0.13, rz: -0.5, pP: -0.8, sP: 0.25, cP: 0.3, hP: 0.55, fLx: 0.13, fLy: 0.32, fLz: 0.2, fLp: 0.5, gL: 0, fRx: -0.13, fRy: 0.32, fRz: 0.2, fRp: 0.5, gR: 0 }), 0.27, 0.04, -0.7, 0.3);
    const k4 = supPose(); k4.aLR = k4.aRR = 0.6;
    return keySeq([[0, standPose()], [0.3, k1], [0.55, k2], [0.85, k3], [1.25, k4]], { id: 'fall_backward', label: 'upada do tyłu', end: 'lie', auto: true });
  }
  function seqGetUpPr() {
    const k1 = hands(pz({ ry: 0.13, rz: 0.76, pP: 1.2, sP: -0.25, cP: -0.2, hP: -0.25 }), 0.28, 0.03, 1.10, 1); kneel(k1, 'L', null, -1); kneel(k1, 'R', null, -1);
    const k2 = hands(pz({ ry: 0.49, rz: 0.34, pP: 1.45, hP: -0.5 }), 0.24, 0.03, 1.02, 1); kneel(k2, 'L', 0.30); kneel(k2, 'R', 0.30);
    const k3 = lookFwd(pz({ ry: 0.53, rz: 0.36, pP: 0.08, aLP: -0.25, aRP: -0.25, aLE: 0.3, aRE: 0.3 }), 0.6); kneel(k3, 'L', 0.32); kneel(k3, 'R', 0.32);
    const k4 = lookFwd(pz({ ry: 0.52, rz: 0.38, pP: 0.22, aRP: -0.2, aRE: 0.3, fLx: 0.12, fLy: ANK, fLz: 0.86, fLp: 0, gL: 1, hLx: 0.15, hLy: 0.58, hLz: 0.80, hLw: 1 }), 0.6); kneel(k4, 'R', 0.32);
    const k5 = lookFwd(pz({ ry: 0.80, rz: 0.74, pP: 0.45, sP: 0.05, aRP: -0.4, aRE: 0.4, fLx: 0.12, fLy: ANK, fLz: 0.86, fRx: -0.12, fRy: 0.17, fRz: 0.5, fRp: -0.4, gR: 0, hLx: 0.15, hLy: 0.62, hLz: 0.84, hLw: 0.5 }), 0.6);
    return keySeq([[0, pronePose()], [0.55, k1], [1.15, k2], [1.7, k3], [2.25, k4], [2.85, k5], [3.4, standPose(0.86)]], { id: 'get_up_prone', label: 'wstaje z brzucha', fix: [[2.75, 3.35]], shift: { x: 0, z: 0.86 },
      extra: (t, P) => { P.fLy += 0.25 * Math.sin(Math.PI * cl((t - 1.7) / 0.55)); } });
  }
  // ===== ASSETY_VR: KUCANIE, KLĘKANIE, PODNOSZENIE, UKŁON, KOPNIĘCIE =====
  function crouchPose(rt = 0) {
    const br = Math.sin(TAU * rt / 4.2), P = feetBall(hands(pz({ ry: 0.45, rz: -0.1, pP: 0.42, sP: 0.1, cP: 0.1 + 0.015 * br, aLR: 0.2, aRR: 0.2 }), 0.15, 0.52, 0.3, 1), 0, 0.45, 0.13);
    P.fLw = 0.2; P.fRw = -0.2; P.eL = P.eR = 0.4; P.hY = 0.25 * Math.sin(rt * 0.23) * sm(1, 3, rt); P.wLf = P.wRf = 0.35; return lookFwd(P, 0.85);
  }
  function kneelPose(rt = 0) { // prawe kolano na ziemi, lewa dłoń na lewym kolanie
    const br = Math.sin(TAU * rt / 4.2), P = pz({ ry: 0.52, rz: -0.02, pP: 0.05, sP: 0.03, cP: 0.03 + 0.015 * br, aRP: -0.05, aRE: 0.25, fLx: 0.13, fLy: ANK, fLz: 0.42, gL: 1, hLx: 0.14, hLy: 0.6, hLz: 0.33, hLw: 1, wLf: 0.3 });
    kneel(P, 'R', -0.06); P.hY = 0.2 * Math.sin(rt * 0.23) * sm(1, 3, rt); return lookFwd(P, 0.8);
  }
  const stepFoot = (P, s, z, y, p) => { P['f' + s + 'z'] = z; P['f' + s + 'y'] = y; P['f' + s + 'p'] = p; P['g' + s] = 0; return P; };
  function seqCrouch() {
    const k1 = lookFwd(feetBall(pz({ ry: 0.74, rz: -0.08, pP: 0.4, sP: 0.06, aLP: -0.55, aRP: -0.55, aLE: 0.6, aRE: 0.6 }), 0, 0.15, 0.12), 0.8);
    return keySeq([[0, standPose()], [0.4, k1], [0.95, crouchPose(0)]], { id: 'crouch', label: 'kuca', fix: [[0.15, 0.8]], end: 'crouch' });
  }
  function seqCrouchUp() {
    const k1 = lookFwd(feetBall(pz({ ry: 0.72, rz: -0.08, pP: 0.45, sP: 0.06, aLP: -0.6, aRP: -0.6, aLE: 0.5, aRE: 0.5 }), 0, 0.12, 0.12), 0.8);
    return keySeq([[0, crouchPose(0)], [0.45, k1], [1.0, standPose()]], { id: 'crouch_up', label: 'wstaje z kucek', fix: [[0.2, 0.9]] });
  }
  function seqKneel() {
    const k1 = lookFwd(stepFoot(pz({ ry: 0.85, rz: 0.04, pP: 0.14, aLP: -0.3, aRP: 0.1, aLE: 0.5, aRE: 0.4, fRx: -0.1, fRz: 0, fRy: 0.1, fRp: -0.2, gR: 0 }), 'L', 0.25, 0.17, 0.1), 0.8);
    const k2 = lookFwd(stepFoot(pz({ ry: 0.78, rz: 0.1, pP: 0.16, aLP: -0.45, aRP: 0.1, aLE: 0.6, aRE: 0.4, fLz: 0.42, fRx: -0.1 }), 'R', -0.12, 0.15, -0.65), 0.8);
    return keySeq([[0, standPose()], [0.4, k1], [0.75, k2], [1.35, kneelPose(0)]], { id: 'kneel', label: 'klęka', end: 'kneel' });
  }
  function seqKneelUp() {
    const k1 = lookFwd(stepFoot(pz({ ry: 0.72, rz: 0.17, pP: 0.35, aLP: -0.3, aRP: -0.2, aLE: 0.4, aRE: 0.4, fLz: 0.42, fRx: -0.1, hLx: 0.14, hLy: 0.62, hLz: 0.38, hLw: 0.7 }), 'R', -0.12, 0.17, -0.8), 0.8);
    const k2 = lookFwd(stepFoot(pz({ ry: 0.9, rz: 0.32, pP: 0.16, aRE: 0.35, aLE: 0.3, fLz: 0.42, fRx: -0.1 }), 'R', 0.2, 0.17, -0.25), 0.8);
    return keySeq([[0, kneelPose(0)], [0.5, k1], [1.0, k2], [1.45, standPose(0.42)]], { id: 'kneel_up', label: 'wstaje z klęku', shift: { x: 0, z: 0.42 } });
  }
  function seqPickUp() { // prawa dłoń sięga do podłogi, chwyta i podnosi
    const reachR = (P, w, y, z) => { P.hRx = -0.17; P.hRy = y; P.hRz = z; P.hRw = w; return P; };
    const k1 = lookFwd(feetBall(reachR(pz({ ry: 0.7, rz: -0.12, pP: 0.6, sP: 0.1, cP: 0.08, aLP: -0.5, aLE: 0.5, aRP: -0.8, aRE: 0.3 }), 0.5, 0.45, 0.32), 0, 0.12, 0.13), 0.35);
    const low = f => { const P = lookFwd(feetBall(reachR(pz({ ry: 0.44, rz: -0.12, pP: 0.75, sP: 0.18, cP: 0.18, hLx: 0.15, hLy: 0.5, hLz: 0.28, hLw: 1 }), 1, 0.13, 0.34), 0, 0.42, 0.14), 0.3); P.fLw = 0.2; P.fRw = -0.2; P.wRt = 1.2; return setFingers(P, 'R', PALCE[f]); };
    const k4 = setFingers(lookFwd(feetBall(reachR(pz({ ry: 0.74, rz: -0.09, pP: 0.45, sP: 0.08, aLP: -0.4, aLE: 0.4 }), 1, 0.62, 0.32), 0, 0.1, 0.12), 0.6), 'R', PALCE.chwyt);
    const k5 = setFingers(reachR(standPose(), 0.6, 0.98, 0.3), 'R', PALCE.chwyt), k6 = setFingers(standPose(), 'R', PALCE.luzno, 0.5);
    let done = false;
    return keySeq([[0, standPose()], [0.45, k1], [1.0, low('otwarta')], [1.25, low('chwyt')], [1.8, k4], [2.35, k5], [2.8, k6]], { id: 'pick_up', label: 'podnosi z podłogi', fix: [[0.2, 0.95], [1.35, 2.3]],
      extra: t => { if (t >= 1.2 && !done) { done = true; emit('gest', { id: 'podnies', nazwa: 'chwyt' }); } } });
  }
  function seqBow() {
    const k = pz({ ry: STAND - 0.03, rz: -0.12, pP: 0.62, sP: 0.16, cP: 0.14, hP: 0.12, aLP: -0.55, aRP: -0.55, aLR: 0.08, aRR: 0.08, aLE: 0.12, aRE: 0.12 });
    return keySeq([[0, standPose()], [0.75, k], [1.35, k], [2.2, standPose()]], { id: 'bow', label: 'kłania się', fix: [[0.1, 2.1, 0.3]] });
  }
  function seqKick() { // kopnięcie prawą nogą w przód
    const g = { aLP: -0.7, aRP: -0.5, aLE: 1.9, aRE: 1.9, aLR: 0.25, aRR: 0.3, fLw: 0.25 };
    const foot = (P, x, y, z, p) => { P.fRx = x; P.fRy = y; P.fRz = z; P.fRp = p; P.gR = 0; setFingers(P, 'L', PALCE.piesc); return setFingers(P, 'R', PALCE.piesc); };
    const k1 = foot(pz({ ...g, ry: STAND - 0.05, rx: 0.08, rz: 0.01, pP: 0.06, pR: 0.03 }), -0.1, 0.16, -0.12, -0.6), k2 = foot(pz({ ...g, ry: STAND - 0.05, rx: 0.1, rz: -0.02, pP: -0.08, sP: 0.12, pR: 0.05 }), -0.08, 0.6, 0.12, -0.35);
    const k3 = foot(pz({ ...g, ry: STAND - 0.04, rx: 0.1, rz: -0.06, pP: -0.3, sP: 0.18, cP: 0.14, pY: 0.2, aRP: 0.2 }), -0.05, 0.98, 0.72, 0.95);
    const k4 = foot(pz({ ...g, ry: STAND - 0.05, rx: 0.1, rz: -0.02, pP: -0.05, sP: 0.1 }), -0.08, 0.55, 0.16, -0.2), k5 = foot(pz({ ...g, ry: STAND - 0.04, rx: 0.05, aLE: 1, aRE: 1 }), -0.11, 0.12, 0.04, 0);
    let done = false;
    return keySeq([[0, standPose()], [0.32, k1], [0.6, k2], [0.78, k3], [0.86, k3], [1.1, k4], [1.45, k5], [1.8, standPose()]], { id: 'kick', label: 'kopie', extra: t => { if (t >= 0.78 && !done) { done = true; emit('gest', { id: 'kopnij', nazwa: 'trafienie' }); } } });
  }
  const WANT = { sit: () => seqSitDown(), lie: () => seqLieDown(), crouch: () => seqCrouch(), kneel: () => seqKneel(), pickup: () => seqPickUp(), bow: () => seqBow(), kick: () => seqKick() };
  function seqTurn(D) { // obrót w miejscu z krokami, głowa wyprzedza ciało
    const n = Math.max(2, Math.ceil(Math.abs(D) / (Math.PI / 3))), T0 = 0.25, Ts = 0.34, sg = Math.sign(D) || 1;
    const KL = [], KR = [], first = sg > 0 ? 'L' : 'R', other = first === 'L' ? 'R' : 'L';
    const put = (s, a, t) => (s === 'L' ? KL : KR).push(s === 'L' ? { t, d: 0.3, x: NEUT * Math.cos(a), z: -NEUT * Math.sin(a), w: a + 0.08, h: 0.05 } : { t, d: 0.3, x: -NEUT * Math.cos(a), z: NEUT * Math.sin(a), w: a - 0.08, h: 0.05 });
    for (let k = 1; k <= n; k++) put(k % 2 ? first : other, D * k / n, T0 + k * Ts);
    const lastFoot = n % 2 ? first : other; put(lastFoot === first ? other : first, D, T0 + n * Ts + 0.3);
    const T = T0 + n * Ts + 0.65, th = t => D * sm(T0, T0 + n * Ts + 0.15, t);
    return { id: 'turn', T, label: 'obraca się', yawEnd: D, sample(t) {
      const P = standPose(), L = track(t, { x: NEUT, z: 0, w: 0.08 }, KL), R = track(t, { x: -NEUT, z: 0, w: -0.08 }, KR);
      setFoot(P, 'L', L); setFoot(P, 'R', R);
      P.pY = th(t); const an = sm(0, T0 + 0.3, t) * (1 - sm(T - 0.6, T - 0.1, t)); P.hY = 0.4 * sg * an; P.cY = 0.12 * sg * an;
      const wl = cl((L.y - ANK) / 0.03), wr = cl((R.y - ANK) / 0.03);
      P.rx = 0.4 * (wl * R.x + wr * L.x); P.rz = 0.4 * (wl * R.z + wr * L.z); P.ry -= 0.02 * (wl + wr);
      return P;
    } };
  }

  // ===== RÓWNOWAGA: odwrócone wahadło + punkt przechwycenia =====
  const FOOT_PTS = [[-0.05, -0.045], [0.16, -0.045], [0.16, 0.045], [-0.05, 0.045]];
  function footRect(f, out) { const s = Math.sin(f.w), c = Math.cos(f.w); for (const [a, b] of FOOT_PTS) out.push({ x: f.x + s * a + c * b, z: f.z + c * a - s * b }); return out; }
  function hull(p) {
    p = p.slice().sort((a, b) => a.x - b.x || a.z - b.z); const cr = (q, a, b) => (a.x - q.x) * (b.z - q.z) - (a.z - q.z) * (b.x - q.x), lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  function closest(p, H) {
    let inside = true;
    for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; if ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x) < 0) { inside = false; break; } }
    if (inside) return { x: p.x, z: p.z, d: 0 };
    let best = null;
    for (let i = 0; i < H.length; i++) {
      const a = H[i], b = H[(i + 1) % H.length], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1e-9, t = cl(((p.x - a.x) * ex + (p.z - a.z) * ez) / l2);
      const q = { x: a.x + ex * t, z: a.z + ez * t }, d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d < best.d) best = { x: q.x, z: q.z, d };
    }
    return best;
  }
  const centroid = H => { let x = 0, z = 0; for (const q of H) { x += q.x; z += q.z; } return { x: x / H.length, z: z / H.length }; };
  const B = { feet: [], c: { x: 0, z: 0 }, u: { x: 0, z: 0 }, pe: { x: 0, z: 0 }, pv: { x: 0, z: 0 }, hs: { x: 0, z: 0 }, co: { x: 0, z: 0 }, dir: { x: 0, z: 1 }, xi: { x: 0, z: 0 }, hull: [],
    alarm: 0, steps: 0, calm: 0, regroups: 0, last: 1, reg: false, shift: null, info: '', fall: null };
  function startBal() {
    const P = lastRaw;
    B.feet = [{ x: P.fLx, z: P.fLz, w: P.fLw, sw: null }, { x: P.fRx, z: P.fRz, w: P.fRw, sw: null }];
    comCalc(COMv); B.c = { x: COMv.x, z: COMv.z }; B.co = { x: COMv.x - P.rx, z: COMv.z - P.rz };
    B.u = { x: 0, z: 0 }; B.pe = { ...B.c }; B.pv = { ...B.c }; B.hs = { x: 0, z: 0 }; B.alarm = 0; B.steps = 0; B.calm = 0; B.regroups = 0; B.reg = false; B.shift = null; B.fall = null; B.xi = { ...B.c }; B.info = 'ankle';
    danceOn = false; dW = 0; want = null; steer = null;
    mode = 'bal'; fade = { snap: lastRaw, t: 0, d: 0.15 };
  }
  function balTick(h) {
    const F = B.feet;
    for (const f of F) if (f.sw) { f.sw.t += h; if (f.sw.t >= f.sw.T) { f.x = f.sw.tx; f.z = f.sw.tz; f.sw = null; touchdown(); } }
    const pts = []; for (const f of F) if (!f.sw) footRect(f, pts);
    const H = hull(pts); let cen = centroid(H); B.hull = H;
    if (B.shift) cen = shiftTick(h);
    const xi = { x: B.c.x + B.u.x / OMEGA, z: B.c.z + B.u.z / OMEGA }; B.xi = xi;
    const g = 1 + CP_K / OMEGA, pd = { x: cen.x + g * (xi.x - cen.x), z: cen.z + g * (xi.z - cen.z) }, pc = closest(pd, H);
    let ex = pd.x - pc.x, ez = pd.z - pc.z; const el = Math.hypot(ex, ez); if (el > HIP_CAP) { ex *= HIP_CAP / el; ez *= HIP_CAP / el; }
    const pe = { x: pc.x + ex, z: pc.z + ez }; B.pe = pe;
    const kv = Math.min(1, h * 7); B.pv.x += (pe.x - B.pv.x) * kv; B.pv.z += (pe.z - B.pv.z) * kv; // pochylenie nadąża płynnie za punktem nacisku
    B.u.x += OMEGA * OMEGA * (B.c.x - pe.x) * h; B.u.z += OMEGA * OMEGA * (B.c.z - pe.z) * h; B.c.x += B.u.x * h; B.c.z += B.u.z * h;
    const kh = Math.min(1, h * 12); B.hs.x += (ex - B.hs.x) * kh; B.hs.z += (ez - B.hs.z) * kh;
    const ddx = xi.x - cen.x, ddz = xi.z - cen.z, dl = Math.hypot(ddx, ddz);
    if (dl > 0.02) { const kd = Math.min(1, h * 10); B.dir.x += (ddx / dl - B.dir.x) * kd; B.dir.z += (ddz / dl - B.dir.z) * kd; }
    const out = closest(xi, H).d, sp = Math.hypot(B.u.x, B.u.z);
    const at = cl(Math.max(out / 0.2, (sp - 0.15) / 1.2, el / HIP_CAP * 0.6)); B.alarm += (at - B.alarm) * Math.min(1, h * (at > B.alarm ? 8 : 2));
    const swinging = F[0].sw || F[1].sw;
    if (swinging || B.shift) B.info = B.reg || B.shift ? 'regroup' : 'step';
    else B.info = el > 0.01 ? 'hip' : 'ankle';
    if (!swinging && !B.shift) {
      if (out > STEP_TRIG && B.steps < MAX_STEPS) planStep(xi, cen);
      else { const still = out < 0.01 && sp < 0.06; B.calm = still ? B.calm + h : 0; if (B.calm > 0.45 && !regroupStep()) exitBal(); }
    }
    if (sp > FALL_SPEED || (B.steps >= MAX_STEPS && out > STEP_TRIG)) B.fall = { x: B.dir.x, z: B.dir.z };
  }
  function touchdown() {
    if (B.reg) { B.reg = false; B.calm = 0; return; }
    B.steps++;
    const pts = []; for (const f of B.feet) if (!f.sw) footRect(f, pts);
    const xi = { x: B.c.x + B.u.x / OMEGA, z: B.c.z + B.u.z / OMEGA };
    if (closest(xi, hull(pts)).d > FALL_OUT) B.fall = { x: B.dir.x, z: B.dir.z };
  }
  function planStep(xi, cen) {
    const F = B.feet, dx = xi.x - cen.x, dz = xi.z - cen.z, dl = Math.hypot(dx, dz) || 1, d = { x: dx / dl, z: dz / dl };
    let si;
    if (Math.abs(d.x) > 0.6) { const fs = d.x > 0 ? 0 : 1, lead = (F[fs].x - F[1 - fs].x) * Math.sign(d.x); si = lead > 0.35 ? 1 - fs : fs; } // krok w bok, potem dostawienie
    else { const p0 = F[0].x * d.x + F[0].z * d.z, p1 = F[1].x * d.x + F[1].z * d.z; si = Math.abs(p0 - p1) < 0.03 ? (B.last === 1 ? 0 : 1) : (p0 < p1 ? 0 : 1); }
    const sf = F[si], st = F[1 - si];
    const ps = closest(xi, hull(footRect(st, []))), sp = Math.hypot(B.u.x, B.u.z), Ts = cl(0.38 - 0.12 * sp, 0.22, 0.38), e = Math.exp(OMEGA * Ts);
    const tx = ps.x + (xi.x - ps.x) * e - d.x * 0.03, tz = ps.z + (xi.z - ps.z) * e - d.z * 0.03;
    let vx = tx - st.x, vz = tz - st.z;
    vx = si === 0 ? Math.max(vx, MIN_SEP) : Math.min(vx, -MIN_SEP);
    vz = Math.max(vz, -MAX_BACK);
    const L = Math.hypot(vx, vz); if (L > MAX_STEP) { vx *= MAX_STEP / L; vz *= MAX_STEP / L; }
    const nx = st.x + vx, nz = st.z + vz;
    sf.sw = { t: 0, T: Ts, sx: sf.x, sz: sf.z, tx: nx, tz: nz, lift: 0.05 + 0.05 * cl(Math.hypot(nx - sf.x, nz - sf.z) / 0.5), fwd: nz >= sf.z ? 1 : -1 };
    B.last = si; B.reg = false;
  }
  function regroupStep() { // najpierw przenieś ciężar na nogę podporową, dopiero potem dostaw drugą
    const [L, R] = B.feet, eL = Math.hypot(L.x - (R.x + 2 * NEUT), L.z - R.z), eR = Math.hypot(R.x - (L.x - 2 * NEUT), R.z - L.z);
    if (Math.min(eL, eR) < 0.04 || B.regroups >= 2) return false;
    const dLc = Math.hypot(L.x - B.c.x, L.z - B.c.z), dRc = Math.hypot(R.x - B.c.x, R.z - B.c.z);
    B.shift = { mi: dLc > dRc ? 0 : 1, t: 0 }; B.regroups++; B.calm = 0;
    return true;
  }
  function shiftTick(h) {
    const S = B.shift, mv = B.feet[S.mi], ot = B.feet[1 - S.mi]; S.t += h;
    const r = hull(footRect(ot, [])), c = centroid(r), xi = B.xi;
    if ((closest(xi, r).d < 0.004 && Math.hypot(xi.x - c.x, xi.z - c.z) < 0.07 && Math.hypot(B.u.x, B.u.z) < 0.15) || S.t > 1.0) {
      const sx = S.mi === 0 ? 2 * NEUT : -2 * NEUT;
      mv.sw = { t: 0, T: 0.42, sx: mv.x, sz: mv.z, tx: ot.x + sx, tz: ot.z, lift: 0.045, fwd: ot.z >= mv.z ? 1 : -1 };
      B.reg = true; B.shift = null;
    }
    return c;
  }
  function exitBal() {
    const [L, R] = B.feet; rebase((L.x + R.x) / 2, (L.z + R.z) / 2, 0);
    mode = 'loco'; v = 0; ph = 0; accLean = 0; fade = { snap: lastRaw, t: 0, d: 0.4 };
    emit('recovered', { steps: B.steps });
  }
  function balPose() {
    const P = pz({ ry: STAND - 0.02 });
    B.feet.forEach((f, i) => {
      const s = i ? 'R' : 'L'; let x = f.x, z = f.z, y = gY(z) + ANK, p = slope, g = 1;
      if (f.sw) { const u = cl(f.sw.t / f.sw.T), e = u * u * u * (u * (6 * u - 15) + 10); x = lerp(f.sw.sx, f.sw.tx, e); z = lerp(f.sw.sz, f.sw.tz, e); y = gY(z) + ANK + f.sw.lift * Math.sin(Math.PI * u); p = slope + f.sw.fwd * 0.3 * Math.sin(Math.PI * u); g = 0; }
      P['f' + s + 'x'] = x; P['f' + s + 'y'] = y; P['f' + s + 'z'] = z; P['f' + s + 'p'] = p; P['f' + s + 'w'] = f.w; P['g' + s] = g;
    });
    const a = B.alarm, hx = B.hs.x / HIP_CAP, hz = B.hs.z / HIP_CAP, lz = cl((B.c.z - B.pv.z) / ZC, -0.45, 0.45), lx = cl((B.c.x - B.pv.x) / ZC, -0.45, 0.45);
    P.rx = B.c.x - B.co.x - 0.04 * hx; P.rz = B.c.z - B.co.z - 0.05 * hz;
    P.ry = STAND - 0.02 - 0.05 * a + gY(P.rz);
    P.pP = 0.03 + lz + 0.45 * hz + slope * 0.3; P.pR = -lx; P.sP = 0.15 * hz; P.sR = -0.3 * hx;
    const dx = B.dir.x;
    P.aLR = 0.1 + 0.9 * a + 0.4 * a * Math.max(0, dx); P.aRR = 0.1 + 0.9 * a + 0.4 * a * Math.max(0, -dx);
    P.aLP = P.aRP = -0.9 * a; P.aLE = P.aRE = 0.2 + 0.5 * a;
    finish(P, 0, 1);
    return P;
  }
  function startFall(d) {
    const [L, R] = B.feet; rebase((L.x + R.x) / 2, (L.z + R.z) / 2, 0);
    const dd = Math.hypot(d.x, d.z) || 1, dx = d.x / dd, dz = d.z / dd, prone = dz >= -0.25;
    const phi = cl(prone ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz), -1.6, 1.6);
    slopeT = 0; yawHome = yaw; turnBack = true;
    emit('fall', { direction: prone ? 'forward' : 'backward' });
    startAct(prone ? seqFallF() : seqFallB(), { yaw: phi, fade: 0.2 });
  }

  // ===== SZKIELET, MANEKIN, KINEMATYKA =====
  const object3D = new THREE.Group(); object3D.name = 'ProcAnim';
  const rig = new THREE.Group(); rig.name = 'ProcAnimRig'; object3D.add(rig);
  const V = () => new THREE.Vector3(), Yax = new THREE.Vector3(0, 1, 0);
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const SIDES = [['L', 1], ['R', -1]];
  const JN = ['root', 'sb', 'cb', 'nb', 'hc', 'shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'hiL', 'hiR', 'knL', 'knR', 'anL', 'anR', 'baL', 'baR', 'toL', 'toR'];
  const J = {}; for (const n of JN) J[n] = V();
  const qp = new THREE.Quaternion(), qs = new THREE.Quaternion(), qc = new THREE.Quaternion(), qh = new THREE.Quaternion(),
    qa = new THREE.Quaternion(), qe = new THREE.Quaternion(), tq = new THREE.Quaternion();
  const QF = { L: new THREE.Quaternion(), R: new THREE.Quaternion() }, QT = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
  const AXF = { L: V(), R: V() }, LPOLE = { L: V(), R: V() };
  const eu = new THREE.Euler(), tv3 = V(), dv = V(), perp = V(), pole = V(), tgt = V(), eIK = V(), wIK = V(), tmp = V();
  const qE = (q, x, y, z) => q.setFromEuler(eu.set(x, y, z, 'YXZ'));
  const off = (out, base, q, x, y, z) => out.copy(base).add(tv3.set(x, y, z).applyQuaternion(q));
  function ik2(H, A, la, lb, pv, K, Aout) {
    dv.subVectors(A, H); const d = cl(dv.length(), 0.05, (la + lb) * 0.9995); dv.normalize();
    const ca = cl((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    perp.copy(pv).addScaledVector(dv, -pv.dot(dv)); if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1); perp.normalize();
    K.copy(H).addScaledVector(dv, la * ca).addScaledVector(perp, la * sa);
    Aout.copy(H).addScaledVector(dv, d);
  }
  function solve(P) { // kinematyka: pozycje wszystkich stawów w układzie postaci
    J.root.set(P.rx, P.ry, P.rz);
    qE(qp, P.pP, P.pY, P.pR);
    qs.copy(qp).multiply(qE(tq, P.sP, P.sY, P.sR));
    qc.copy(qs).multiply(qE(tq, P.cP, P.cY, P.cR));
    qh.copy(qc).multiply(qE(tq, P.hP, P.hY, P.hR));
    off(J.sb, J.root, qp, 0, 0.1, 0); off(J.cb, J.sb, qs, 0, 0.16, 0); off(J.nb, J.cb, qc, 0, 0.24, 0); off(J.hc, J.nb, qh, 0, 0.15, 0);
    for (const [s, sg] of SIDES) {
      const sh = J['sh' + s], el = J['el' + s], wr = J['wr' + s];
      off(sh, J.nb, qc, 0.18 * sg, -0.05 + 0.06 * (P['a' + s + 'S'] || 0), 0);
      qa.copy(qc).multiply(tq.setFromAxisAngle(AX.z, P['a' + s + 'R'] * sg)).multiply(tq.setFromAxisAngle(AX.y, -P['a' + s + 'Y'] * sg)).multiply(tq.setFromAxisAngle(AX.x, P['a' + s + 'P']));
      AXF[s].set(1, 0, 0).applyQuaternion(qa);
      off(el, sh, qa, 0, -UA, 0);
      qe.copy(qa).multiply(tq.setFromAxisAngle(AX.x, -P['a' + s + 'E']));
      off(wr, el, qe, 0, -FA, 0);
      const w = P['h' + s + 'w'] || 0;
      if (w > 0.001) { // IK ręki (dłoń na podłodze, kolanie, udzie)
        tgt.set(P['h' + s + 'x'], P['h' + s + 'y'], P['h' + s + 'z']); const ew = P['e' + s] || 0; pole.set(sg * lerp(0.6, 1, ew), lerp(-0.2, -0.05, ew), lerp(-0.75, -0.15, ew)).applyQuaternion(qc);
        ik2(sh, tgt, UA, FA, pole, eIK, wIK); el.lerp(eIK, w); wr.lerp(wIK, w);
        el.sub(sh).setLength(UA).add(sh); wr.sub(el).setLength(FA).add(el);
      }
      off(J['hi' + s], J.root, qp, HW * sg, -HD, 0);
      tgt.set(P['f' + s + 'x'], P['f' + s + 'y'], P['f' + s + 'z']);
      // kolano zawsze do przodu względem uda: biodro→kostka obrócone o 90° w płaszczyźnie strzałkowej miednicy
      pole.subVectors(tgt, J['hi' + s]).applyQuaternion(tq.copy(qp).invert()); const pl = Math.hypot(pole.y, pole.z) || 1;
      pole.set(sg * 0.15, pole.z / pl, -pole.y / pl).applyQuaternion(qp);
      LPOLE[s].copy(pole);
      ik2(J['hi' + s], tgt, L1, L2, pole, J['kn' + s], J['an' + s]);
      { // kolano nie wchodzi w podłogę
        const K = J['kn' + s], H = J['hi' + s], A = J['an' + s], kmin = gY(K.z) + 0.06;
        if (K.y < kmin && H.y - kmin < L1) {
          const r = Math.sqrt(L1 * L1 - (H.y - kmin) ** 2), hx = K.x - H.x, hz = K.z - H.z, hl = Math.hypot(hx, hz) || 1e-6;
          K.set(H.x + hx / hl * r, kmin, H.z + hz / hl * r);
          dv.subVectors(A, K).normalize(); A.copy(K).addScaledVector(dv, L2);
          const amin = gY(A.z) + 0.075;
          if (A.y < amin) { const ax = A.x - K.x, az = A.z - K.z, al = Math.hypot(ax, az) || 1e-6, ar = Math.sqrt(Math.max(0, L2 * L2 - (amin - K.y) ** 2)); A.set(K.x + ax / al * ar, amin, K.z + az / al * ar); }
        }
      }
      const fp = P['f' + s + 'p'], fw = P['f' + s + 'w'];
      qE(QF[s], -fp, fw, 0);
      off(J['ba' + s], J['an' + s], QF[s], 0, -ANK + 0.025, FB);
      const bend = cl(slope - fp, 0, 1.4) * (1 - sm(0.03, 0.08, J['ba' + s].y - gY(J['ba' + s].z))); // palce zginają się na ziemi
      qE(QT[s], -(fp + bend), fw, 0);
      off(J['to' + s], J['ba' + s], QT[s], 0, 0, 0.065);
    }
  }
  // środek masy z udziałów mas segmentów
  const COMv = V(), cvA = V(), cvB = V();
  function comCalc(out) {
    out.set(0, 0, 0); const ad = (p, m) => out.addScaledVector(p, m);
    ad(J.hc, 0.081); ad(J.root, 0.142); ad(cvA.copy(J.sb).lerp(J.cb, 0.5), 0.139); ad(cvA.copy(J.cb).lerp(J.nb, 0.5), 0.216);
    for (const [s] of SIDES) {
      ad(cvA.copy(J['sh' + s]).lerp(J['el' + s], 0.5), 0.028); ad(cvA.copy(J['el' + s]).lerp(J['wr' + s], 0.6), 0.022);
      ad(cvA.copy(J['hi' + s]).lerp(J['kn' + s], 0.43), 0.1); ad(cvA.copy(J['kn' + s]).lerp(J['an' + s], 0.43), 0.0465); ad(cvA.copy(J['an' + s]).lerp(J['ba' + s], 0.5), 0.0145);
    }
    return out;
  }
  function comFix(P, w) { // pochyl tułów tak, by środek masy był nad stopami
    const lo = Math.min(P.fLz, P.fRz) - 0.02, hi = Math.max(P.fLz, P.fRz) + 0.12;
    for (let it = 0; it < 2; it++) {
      solve(P); const c = comCalc(cvB).z, t = cl(c, lo, hi); if (Math.abs(t - c) < 0.003) return;
      const p0 = P.pP; P.pP += 0.1; solve(P); const c2 = comCalc(cvB).z; P.pP = p0;
      const d = (c2 - c) / 0.1; if (Math.abs(d) < 0.02) return;
      P.pP += cl((t - c) / d, -0.6, 0.6) * w;
    }
  }

  // --- orientacje kości z pozycji stawów (ta sama funkcja daje pozę spoczynkową T i bieżącą) ---
  const NB = BONE_DEF.length, BI = {}; BONE_DEF.forEach(([n], i) => { BI[n] = i; });
  const BP = Array.from({ length: NB }, V), BQ = Array.from({ length: NB }, () => new THREE.Quaternion());
  const RX90 = new THREE.Quaternion().setFromAxisAngle(AX.x, Math.PI / 2);
  const mB = new THREE.Matrix4(), fX = V(), fY = V(), fZ = V(), fT = V();
  function frameXY(q, xh, y) { // Y wzdłuż kości, X z podpowiedzi (oś zawiasu)
    fY.copy(y).normalize(); fX.copy(xh).addScaledVector(fY, -xh.dot(fY));
    if (fX.lengthSq() < 1e-8) fX.set(1, 0, 0).addScaledVector(fY, -fY.x);
    fX.normalize(); fZ.crossVectors(fX, fY);
    return q.setFromRotationMatrix(mB.makeBasis(fX, fY, fZ));
  }
  function frameYZ(q, y, zh) {
    fY.copy(y).normalize(); fZ.copy(zh).addScaledVector(fY, -zh.dot(fY)); fZ.normalize(); fX.crossVectors(fY, fZ);
    return q.setFromRotationMatrix(mB.makeBasis(fX, fY, fZ));
  }
  const bv1 = V(), bv2 = V(), bv3 = V();
  const handG = { L: { w: 0, q: new THREE.Quaternion() }, R: { w: 0, q: new THREE.Quaternion() } }, wr3 = { Lt: 0, Lf: 0, Rt: 0, Rf: 0 };
  function boneFrames() {
    const set = (n, p, q) => { BP[BI[n]].copy(p); BQ[BI[n]].copy(q); };
    set('Hips', J.root, qp); set('Spine', J.sb, qs); set('Spine1', J.cb, qc);
    off(bv1, J.cb, qc, 0, 0.12, 0); set('Spine2', bv1, qc);
    set('Neck', J.nb, qh); off(bv1, J.nb, qh, 0, 0.075, 0); set('Head', bv1, qh);
    off(bv1, J.hc, qh, 0, 0.11, 0); set('HeadTop_End', bv1, qh);
    for (const [s, sg] of SIDES) {
      const side = s === 'L' ? 'Left' : 'Right', i = n => BI[side + n];
      off(bv1, J.nb, qc, 0.04 * sg, -0.05, 0); BP[i('Shoulder')].copy(bv1);
      frameYZ(BQ[i('Shoulder')], bv2.subVectors(J['sh' + s], bv1), bv3.set(0, 0, 1).applyQuaternion(qc));
      const up = bv1.subVectors(J['el' + s], J['sh' + s]).normalize(), fo = bv2.subVectors(J['wr' + s], J['el' + s]).normalize();
      const hx = bv3.crossVectors(up, fo).addScaledVector(AXF[s], -0.15);
      BP[i('Arm')].copy(J['sh' + s]); frameXY(BQ[i('Arm')], hx, up);
      BP[i('ForeArm')].copy(J['el' + s]); frameXY(BQ[i('ForeArm')], hx, fo);
      // ASSETY_VR: dłoń ma własny obrót. Układ dłoni: Y wzdłuż palców, Z w stronę kciuka, wnętrze dłoni = +X lewej / −X prawej
      const qF = BQ[i('ForeArm')], qH = BQ[i('Hand')], H = handG[s];
      qH.copy(qF).multiply(tq.setFromAxisAngle(AX.y, wr3[s + 't'] * sg)).multiply(tq.setFromAxisAngle(AX.z, -wr3[s + 'f'] * sg));
      if (H.w > 0) qH.slerp(tq.copy(qc).multiply(H.q), H.w);
      tq.copy(qF).invert().multiply(qH); const tw = wrapA(2 * Math.atan2(tq.y, tq.w)); qF.multiply(tq.setFromAxisAngle(AX.y, cl(tw, -2, 2) * 0.5));   // połowę skrętu dłoni bierze przedramię
      BP[i('Hand')].copy(J['wr' + s]);
      BP[i('Hand_End')].copy(J['wr' + s]).addScaledVector(bv3.set(0, 1, 0).applyQuaternion(qH), 0.1); BQ[i('Hand_End')].copy(qH);
      const th = bv1.subVectors(J['kn' + s], J['hi' + s]).normalize();
      BP[i('UpLeg')].copy(J['hi' + s]); frameXY(BQ[i('UpLeg')], bv3.crossVectors(th, LPOLE[s]), th);
      const sh = bv2.subVectors(J['an' + s], J['kn' + s]).normalize();
      BP[i('Leg')].copy(J['kn' + s]); frameXY(BQ[i('Leg')], bv3.crossVectors(sh, LPOLE[s]), sh);
      BP[i('Foot')].copy(J['an' + s]); BQ[i('Foot')].copy(QF[s]).multiply(RX90);
      BP[i('ToeBase')].copy(J['ba' + s]); BQ[i('ToeBase')].copy(QT[s]).multiply(RX90);
      BP[i('Toe_End')].copy(J['to' + s]); BQ[i('Toe_End')].copy(QT[s]).multiply(RX90);
    }
  }
  // poza spoczynkowa T (wiązanie skóry)
  const TPOSE = pz({ ry: STAND - 0.0005, pP: 0, aLR: Math.PI / 2, aRR: Math.PI / 2, aLE: 0, aRE: 0, aLP: 0, aRP: 0, fLx: HW, fRx: -HW, fLy: ANK, fRy: ANK, fLz: 0, fRz: 0, fLw: 0, fRw: 0 });
  solve(TPOSE); boneFrames();
  const REST_P = BP.map(p => p.clone()), REST_Q = BQ.map(q => q.clone());
  const bones = BONE_DEF.map(([n]) => { const b = new THREE.Bone(); b.name = BONE_PREFIX + n; return b; });
  const qInv = new THREE.Quaternion();
  function applyBones(Pw, Qw) { // pozycje/obroty w układzie postaci → lokalne transformacje kości
    BONE_DEF.forEach(([, parent], i) => {
      const b = bones[i];
      if (parent === null) { b.position.copy(Pw[i]); b.quaternion.copy(Qw[i]); return; }
      const p = BI[parent]; qInv.copy(Qw[p]).invert();
      b.position.subVectors(Pw[i], Pw[p]).applyQuaternion(qInv); b.quaternion.copy(qInv).multiply(Qw[i]);
    });
  }
  BONE_DEF.forEach(([, parent], i) => { if (parent !== null) bones[BI[parent]].add(bones[i]); });
  applyBones(REST_P, REST_Q);
  rig.add(bones[0]);
  rig.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  // --- manekin: sztywne bryły przypięte do kości (skórowanie 1 kość = waga 1) ---
  const meshes = [];
  if (o.mannequin) {
    const parts = { body: [], joint: [], dark: [] };
    const rp = n => REST_P[BI[n]];
    const addPart = (kind, geo, mat4, bone) => {
      geo = geo.toNonIndexed(); geo.applyMatrix4(mat4); geo.deleteAttribute('uv');
      const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { si[k * 4] = BI[bone]; sw[k * 4] = 1; }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      parts[kind].push(geo);
    };
    const M = new THREE.Matrix4(), S = V(), Q = new THREE.Quaternion();
    const capsule = (a, b, r, bone) => { const len = a.distanceTo(b); Q.setFromUnitVectors(Yax, dv.subVectors(b, a).normalize()); addPart('body', new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r + 0.06), 6, 14), M.compose(tmp.copy(a).add(b).multiplyScalar(0.5), Q, S.set(1, 1, 1)), bone); };
    const ellip = (c, sx, sy, sz, bone, kind = 'body') => addPart(kind, new THREE.SphereGeometry(1, 24, 16), M.compose(c, Q.identity(), S.set(sx, sy, sz)), bone);
    const box = (c, w, h, d, bone) => addPart('body', new THREE.BoxGeometry(w, h, d), M.compose(c, Q.identity(), S.set(1, 1, 1)), bone);
    const sph = (c, r, bone, kind) => addPart(kind, new THREE.SphereGeometry(r, 12, 8), M.compose(c, Q.identity(), S.set(1, 1, 1)), bone);
    solve(TPOSE);
    ellip(J.root, 0.165, 0.11, 0.11, 'Hips');
    capsule(J.sb, J.cb, 0.1, 'Spine');
    ellip(tmp.copy(J.cb).add(V().set(0, 0.11, 0)).clone(), 0.19, 0.17, 0.12, 'Spine1');
    capsule(J.nb, J.hc, 0.045, 'Neck');
    ellip(J.hc.clone(), 0.095, 0.115, 0.105, 'Head');
    for (const sx of [0.035, -0.035]) sph(V().set(J.hc.x + sx, J.hc.y + 0.015, J.hc.z + 0.098), 0.016, 'Head', 'dark');
    sph(J.root.clone(), 0.03, 'Hips', 'joint'); sph(J.sb.clone(), 0.03, 'Spine', 'joint'); sph(J.nb.clone(), 0.03, 'Neck', 'joint');
    for (const [s] of SIDES) {
      const side = s === 'L' ? 'Left' : 'Right';
      capsule(J['sh' + s], J['el' + s], 0.045, side + 'Arm'); capsule(J['el' + s], J['wr' + s], 0.038, side + 'ForeArm');
      const hd = dv.subVectors(J['wr' + s], J['el' + s]).normalize().clone();
      addPart('body', new THREE.SphereGeometry(1, 16, 12), M.compose(tmp.copy(J['wr' + s]).addScaledVector(hd, 0.05), Q.setFromUnitVectors(Yax, hd), S.set(0.03, 0.045, 0.022)), side + 'Hand');
      capsule(J['hi' + s], J['kn' + s], 0.065, side + 'UpLeg'); capsule(J['kn' + s], J['an' + s], 0.05, side + 'Leg');
      box(V().copy(J['an' + s]).add(V().set(0, -ANK + 0.035, 0.035)), 0.09, 0.07, 0.2, side + 'Foot');
      box(V().copy(J['ba' + s]).add(V().set(0, 0, 0.032)), 0.085, 0.05, 0.065, side + 'ToeBase');
      sph(J['sh' + s].clone(), 0.03, side + 'Arm', 'joint'); sph(J['el' + s].clone(), 0.03, side + 'ForeArm', 'joint'); sph(J['wr' + s].clone(), 0.03, side + 'Hand', 'joint');
      sph(J['hi' + s].clone(), 0.03, side + 'UpLeg', 'joint'); sph(J['kn' + s].clone(), 0.03, side + 'Leg', 'joint'); sph(J['an' + s].clone(), 0.03, side + 'Foot', 'joint');
    }
    const mats = { body: new THREE.MeshStandardMaterial({ color: col.body, roughness: 0.55 }), joint: new THREE.MeshStandardMaterial({ color: col.joint, roughness: 0.4 }), dark: new THREE.MeshStandardMaterial({ color: col.dark, roughness: 0.3 }) };
    for (const kind of ['body', 'joint', 'dark']) {
      const gs = parts[kind], merged = new THREE.BufferGeometry(), total = gs.reduce((a, g) => a + g.attributes.position.count, 0);
      for (const [name, size, Arr] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]]) {
        const arr = new Arr(total * size); let ofs = 0; for (const g of gs) { arr.set(g.attributes[name].array, ofs); ofs += g.attributes[name].array.length; }
        merged.setAttribute(name, name === 'skinIndex' ? new THREE.Uint16BufferAttribute(arr, size) : new THREE.BufferAttribute(arr, size));
      }
      const mesh = new THREE.SkinnedMesh(merged, mats[kind]); mesh.name = 'ProcAnim_' + kind;
      mesh.castShadow = true; mesh.frustumCulled = false;
      rig.add(mesh); mesh.bind(skeleton); meshes.push(mesh);
    }
  }

  // --- stołek i pomoce debugowania ---
  const stool = new THREE.Mesh(new THREE.BoxGeometry(0.42, STOOL.h, 0.38).translate(0, STOOL.h / 2, 0), new THREE.MeshStandardMaterial({ color: col.stool, roughness: 0.7 }));
  stool.castShadow = stool.receiveShadow = true; stool.visible = false; stool.scale.setScalar(0.001); object3D.add(stool);
  let stoolS = 0;
  const DBG_BONES = [['root', 'sb'], ['sb', 'cb'], ['cb', 'nb'], ['nb', 'hc'], ['nb', 'shL'], ['shL', 'elL'], ['elL', 'wrL'], ['nb', 'shR'], ['shR', 'elR'], ['elR', 'wrR'],
    ['root', 'hiL'], ['hiL', 'knL'], ['knL', 'anL'], ['anL', 'baL'], ['baL', 'toL'], ['root', 'hiR'], ['hiR', 'knR'], ['knR', 'anR'], ['anR', 'baR'], ['baR', 'toR']];
  const dbg = new THREE.Group(); dbg.visible = !!o.debug; rig.add(dbg);
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DBG_BONES.length * 6), 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: col.joint, depthTest: false })); lines.renderOrder = 10; lines.frustumCulled = false; dbg.add(lines);
  const comDot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), new THREE.MeshBasicMaterial({ color: col.joint, depthTest: false }));
  const cpRing = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
  for (const m of [comDot, cpRing]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 11; dbg.add(m); }
  const supGeo = new THREE.BufferGeometry(); supGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 3), 3));
  const supLine = new THREE.Line(supGeo, new THREE.LineBasicMaterial({ color: 0x9fd0ff, depthTest: false })); supLine.renderOrder = 11; supLine.frustumCulled = false; dbg.add(supLine);

  // ===== STEROWANIE STANEM =====
  function xformP(P, dx, dz, dy) {
    if (!P) return;
    for (const [a, b] of [['rx', 'rz'], ['fLx', 'fLz'], ['fRx', 'fRz'], ['hLx', 'hLz'], ['hRx', 'hRz']]) { if (P[a] === undefined) continue; const r = rotY(P[a] - dx, P[b] - dz, -dy); P[a] = r.x; P[b] = r.z; }
    if (dy) { P.pY -= dy; P.fLw -= dy; P.fRw -= dy; }
  }
  function rebase(dx, dz, dy = 0) { // przesuń początek układu postaci (bez widocznej zmiany)
    const w = rotY(dx, dz, yaw); O.x += w.x; O.z += w.z; yaw += dy;
    xformP(lastRaw, dx, dz, dy); if (fade) xformP(fade.snap, dx, dz, dy);
    if (mode === 'bal') {
      const tr = p => { const r = rotY(p.x - dx, p.z - dz, -dy); p.x = r.x; p.z = r.z; };
      for (const f of B.feet) { tr(f); f.w -= dy; if (f.sw) { const a = { x: f.sw.sx, z: f.sw.sz }, b = { x: f.sw.tx, z: f.sw.tz }; tr(a); tr(b); f.sw.sx = a.x; f.sw.sz = a.z; f.sw.tx = b.x; f.sw.tz = b.z; } }
      tr(B.c); tr(B.pe); tr(B.pv); const u = rotY(B.u.x, B.u.z, -dy); B.u.x = u.x; B.u.z = u.z;
    }
    syncRig();
  }
  function syncRig() { rig.position.set(O.x, groundY, O.z); rig.rotation.set(0, yaw, 0); }
  function startAct(seq, opt = {}) {
    mode = 'act'; act = { seq, t: 0, yaw: opt.yaw || 0, yawDone: 0, finish: false }; fade = { snap: lastRaw, t: 0, d: opt.fade ?? 0.3 };
    if (seq.stool && o.stool) { const w = rotY(0, STOOL.z, yaw); stool.position.set(O.x + w.x, groundY, O.z + w.z); stool.rotation.y = yaw; stool.visible = true; stoolS = 1; }
    emit('action', { id: seq.id, label: seq.label });
  }
  function finishAct() {
    const S = act.seq; act = null;
    if (S.shift) rebase(S.shift.x, S.shift.z, 0);
    if (S.yawEnd) rebase(0, 0, S.yawEnd);
    if (S.hideStool) stoolS = 0;
    if (S.end) { mode = 'rest'; rest = { kind: S.end, t: 0, auto: !!S.auto }; fade = { snap: lastRaw, t: 0, d: 0.25 }; emit('rest', { kind: S.end }); return; }
    if (turnBack && S.id !== 'turn') { // po upadku i wstaniu wróć do kierunku sprzed upadku
      turnBack = false; const d = wrapA(yawHome - yaw);
      if (Math.abs(d) > 0.05) { startAct(seqTurn(d), { fade: 0.15 }); return; }
    }
    yaw = wrapA(yaw); mode = 'loco'; v = 0; ph = 0; accLean = 0; fade = { snap: lastRaw, t: 0, d: 0.35 };
    emit('stand', { after: S.id });
  }
  function startGetUp() {
    if (mode !== 'rest') return;
    const k = rest.kind;
    startAct(k === 'sit' ? seqStandUp(rest.t + 1.2) : k === 'lie' ? seqGetUpSup() : k === 'crouch' ? seqCrouchUp() : k === 'kneel' ? seqKneelUp() : seqGetUpPr(), { fade: 0.2 });
  }
  function leapStep(dt, Gt) {
    const L = leap; let lp = null, rate = Gt.f;
    if (L.st === 'wait' && v >= Math.max(LEAP_MIN_V, L.runup ? RUNUP_V * 0.9 : 0)) {
      let best = null; for (const [e, front] of [[Gt.duty, -1], [fr(Gt.duty + 0.5), 1]]) { const d = fr(e - ph); if (d >= 0.3 && (!best || d < best.d)) best = { d, front }; }
      L.st = 'prep'; L.rem = best.d; L.front = best.front;
    }
    if (L.st === 'prep') {
      L.rem -= Gt.f * dt; const w = 1 - sm(0, 0.3, L.rem); lp = { dy: -0.035 * w, dp: 0.03 * w, ws: 0, wa: 0, front: L.front };
      if (L.rem <= 0) { L.st = 'air'; L.t = 0; L.ph0 = ph; L.phEnd = L.front > 0 ? 1 : 0.5; if (L.ph0 > L.phEnd) L.ph0 -= 1; emit('takeoff', {}); }
    } else if (L.st === 'air') {
      L.t += dt; const T = LEAP_T, tt = Math.min(L.t, T), tau = tt / T; rate = 0; ph = fr(lerp(L.ph0, L.phEnd, tau));
      lp = { dy: 0.5 * G * tt * (T - tt) - 0.035 * (1 - sm(0, 0.25, tau)), dp: 0.03 + 0.06 * Math.sin(Math.PI * tau), ws: sm(0, 0.35, tau) * (1 - sm(0.7, 1, tau)), wa: sm(0, 0.25, tau) * (1 - sm(0.75, 1, tau)), front: L.front };
      if (L.t >= T) { L.st = 'land'; L.t = 0; ph = fr(L.phEnd); }
    } else if (L.st === 'land') { // amortyzacja tylko w podporze nogi lądującej
      const pl = L.front > 0 ? ph : fr(ph + 0.5), u = pl < 0.5 ? cl(pl / Gt.duty) : 1, s = Math.sin(Math.PI * u);
      lp = { dy: -0.07 * s, dp: 0.06 * s, ws: 0, wa: 0, front: L.front };
      if (u >= 1) { const r = L.runup, res = L.resume; leap = null; if (r) tv = res; emit('landed', {}); }
    }
    return { lp, rate };
  }
  function steerStep(dt) {
    if (turnRate && !steer) { // ręczny skręt (np. gałka kontrolera)
      if (v > 0.3) yaw += turnRate * dt;
      else if (!danceOn && !want && jumpT < 0 && !leap && v < 0.05 && Math.abs(turnRate) > 0.3) { startAct(seqTurn(Math.sign(turnRate) * Math.PI / 4), { fade: 0.15 }); return true; }
    }
    if (!steer) return false;
    const dx = steer.x - O.x, dz = steer.z - O.z, d = Math.hypot(dx, dz);
    if (d < ARRIVE_DIST) { steer = null; tv = 0; emit('arrived', {}); return false; }
    const err = wrapA(Math.atan2(dx, dz) - yaw);
    if (v < 0.3 && Math.abs(err) > 0.6) { tv = 0; if (v < 0.05 && jumpT < 0 && !leap) { startAct(seqTurn(err), { fade: 0.15 }); return true; } return false; }
    yaw += cl(err, -TURN_RATE * dt, TURN_RATE * dt) * (v > 0.2 ? 1 : 0);
    tv = Math.min(steer.speed, 0.35 + d * 1.2) * cl(1 - Math.abs(err) / 1.5, 0.3, 1);
    return false;
  }
  function stepLoco(dt) {
    if (steerStep(dt)) return lastRaw;
    const busy = leap && (leap.st === 'air' || leap.st === 'land');
    const hold = pending || jumpT >= 0 || danceOn || dW > 0.001 || !!want;
    if (!busy) {
      const dvel = cl((hold ? 0 : tv) - v, -ACC_DOWN * dt, ACC_UP * dt); v += dvel;
      accLean += (cl((dt > 0 ? dvel / dt : 0) * 0.045, -0.12, 0.15) - accLean) * Math.min(1, dt * 6);
    }
    if (pending && v < 0.03 && dW < 0.001) { v = 0; pending = false; jumpT = 0; emit('action', { id: 'jump', label: 'skok' }); }
    if (danceOn && v < 0.03 && jumpT < 0 && !pending && Math.abs(slope) < 0.01) { if (dW === 0) dStart = Math.ceil(beat / 2) * 2; dW = Math.min(1, dW + dt / 0.8); }
    else dW = Math.max(0, dW - dt / 0.5);
    const Gt = gait(v); let rate = Gt.f, lp = null;
    if (leap) { const r = leapStep(dt, Gt); lp = r.lp; rate = r.rate; }
    ph = fr(ph + rate * dt);
    let P = loco(time, ph, v, accLean, lp);
    danceInfo = null;
    if (dW > 0) { const D = dancePose(beat - dStart); danceInfo = D; P = blend(P, D.P, sm(0, 1, dW)); }
    if (jumpT >= 0) {
      jumpT += dt;
      const w = sm(0, 0.08, jumpT) * (1 - sm(JT.total - 0.12, JT.total, jumpT));
      P = blend(P, jump(Math.min(jumpT, JT.total)), w);
      if (jumpT >= JT.total) { jumpT = -1; tv = resume; emit('landed', {}); }
    }
    if (o.rootMotion && v > 0) { const c = Math.cos(slope) * v * dt; O.x += Math.sin(yaw) * c; O.z += Math.cos(yaw) * c; }
    dist += v * dt;
    if (want && v < 0.03 && jumpT < 0 && dW < 0.001 && !leap && Math.abs(slope) < 0.01) { const k = want; want = null; startAct(WANT[k]()); }
    return P;
  }
  function stepBal(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n && mode === 'bal' && !B.fall; i++) balTick(h);
    if (mode === 'bal' && B.fall) { const d = B.fall; B.fall = null; startFall(d); return stepAct(0); }
    return balPose();
  }
  function stepAct(dt) {
    const A = act, S = A.seq; A.t += dt; const t = Math.min(A.t, S.T);
    if (A.yaw) { const w = A.yaw * sm(0, 0.5, t); yaw += w - A.yawDone; A.yawDone = w; }
    const P = S.sample(t); if (S.extra) S.extra(t, P);
    if (S.fix) for (const [a, b, r = 0.15] of S.fix) { const w = sm(a, a + r, t) * (1 - sm(b - r, b, t)); if (w > 0) comFix(P, w); }
    if (A.t >= S.T) A.finish = true;
    return P;
  }
  function stepRest(dt) {
    rest.t += dt; const k = rest.kind;
    const P = k === 'sit' ? seatPose(rest.t + 1.2) : k === 'lie' ? supRest(rest.t) : k === 'crouch' ? crouchPose(rest.t) : k === 'kneel' ? kneelPose(rest.t) : proneRest(rest.t);
    if (rest.auto && rest.t > AUTO_UP) startGetUp();
    return P;
  }
  // ===== ASSETY_VR: WARSTWA GESTÓW (ręce, głowa, palce) =====
  let gest = null, gestOld = null, aim = null, aimStop = false, look = null, lookW = 0, lookY = 0, lookP = 0;
  const grip = { L: null, R: null }, gripW = { L: 0, R: 0 }, gripV = { L: PALCE.luzno, R: PALCE.luzno };
  const fing = { L: new Array(6).fill(0), R: new Array(6).fill(0) }, gestOut = [pustyWynik(), pustyWynik()], aimV = V(), aimQ = new THREE.Quaternion(), aimD = { y: 0, p: 0, c: 0 }, AIM_RATE = 5, gT = V(), gB = V(), gq = new THREE.Quaternion();
  const reach = { L: { w: 0, head: 0, p: V() }, R: { w: 0, head: 0, p: V() }, mid: V(), headC: J.hc, dual: { w: 0, lead: 'R', off: [0, 0, 0] } };
  const GEST_IN = 0.35, GEST_OUT = 0.4, NO_GEST = ['fall_forward', 'fall_backward', 'lie_down', 'get_up', 'get_up_prone', 'pick_up', 'kick', 'bow'];
  function startGest(g) {
    if (gest && (!gestOld || gest.w >= gestOld.w)) { gestOld = gest; gestOld.stop = true; }
    gest = { g, t: 0, w: 0, stop: false, ev: 0 }; emit('gest', { id: g.id, nazwa: 'start' });
  }
  const gestOk = () => mode === 'loco' ? jumpT < 0 && !(leap && leap.st !== 'wait') : mode === 'rest' ? rest.kind !== 'lie' && rest.kind !== 'prone' : mode === 'act' && !NO_GEST.includes(act.seq.id);
  function tickGest(G, dt) { // waga i czas; false = gest się skończył
    G.t += dt; if (G.t >= G.g.T - GEST_OUT || !gestOk()) G.stop = true;
    G.w = cl(G.w + (G.stop ? -dt / GEST_OUT : dt / GEST_IN));
    while (G.ev < G.g.zdarzenia.length && G.t >= G.g.zdarzenia[G.ev][0]) { if (!G.stop) emit('gest', { id: G.g.id, nazwa: G.g.zdarzenia[G.ev][1] }); G.ev++; }
    return !(G.stop && G.w <= 0);
  }
  function localAim(p, out) { const r = rotY(p.x - O.x, p.z - O.z, -yaw); return out.set(r.x, p.y - groundY, r.z); }
  function gestBody(P, dt) { // tułów i głowa: dodatki do pozy, przed sprężynami
    if (gestOld && !tickGest(gestOld, dt)) gestOld = null;
    if (gest && !tickGest(gest, dt)) { const id = gest.g.id; gest = null; if (aimStop) aim = null; emit('gest', { id, nazwa: 'koniec' }); }
    [gestOld, gest].forEach((G, i) => { if (!G) return; probka(G.g, G.t, gestOut[i]); const w = sm(0, 1, G.w); for (const k of G.g.kluczeCiala) P[k] = (P[k] ?? N0[k]) + gestOut[i].cialo[k] * w; });
    const aiming = aim && gest && gest.g.cel;
    if (aiming) { // tułów pomaga; cel z boku lub za plecami = obrót w miejscu
      const a = localAim(aim, aimV), y = wrapA(Math.atan2(a.x, a.z) - P.pY); const cc = cl(y, -1, 1) * 0.35; if (gest.w < 0.05) aimD.c = cc; else aimD.c += cl(cc - aimD.c, -1.2 * dt, 1.2 * dt); P.cY += aimD.c * sm(0, 1, gest.w);
      if (Math.abs(y) > 1.0 && mode === 'loco' && v < 0.05 && !want && jumpT < 0 && dW < 0.001) startAct(seqTurn(y), { fade: 0.15 });
    }
    const lk = look || (aiming ? aim : null); let ty = 0, tp = 0, on = 0;
    if (lk && gestOk() && dW < 0.5) {
      const a = localAim(lk, aimV), dx = a.x - J.hc.x, dz = a.z - J.hc.z, y = wrapA(Math.atan2(dx, dz) - (P.pY + P.sY + P.cY));
      if (Math.abs(y) < 1.9) { on = 1; ty = cl(y, -1.15, 1.15); tp = cl(-Math.atan2(a.y - J.hc.y, Math.hypot(dx, dz)), -0.7, 0.7) - (P.pP + P.sP + P.cP); }
    }
    lookW += (on - lookW) * Math.min(1, dt * 5); if (on) { const e = Math.min(1, dt * 7); lookY += (ty - lookY) * e; lookP += (tp - lookP) * e; }
    if (lookW > 0.001) { P.hY = lerp(P.hY, lookY, lookW); P.hP = lerp(P.hP, cl(lookP, -0.9, 0.9), lookW); P.hR *= 1 - 0.6 * lookW; }
  }
  function gestHands(P, dt) { // ręce: cel w układzie klatki albo głowy → IK; dłoń i palce
    reach.dual.w = 0;
    for (const s of ['L', 'R']) {
      handG[s].w = 0; reach[s].w = 0; reach[s].head = 0;
      if ((P['h' + s + 'w'] || 0) > 0.5 && P['h' + s + 'y'] < 0.1) setFingers(P, s, PALCE.otwarta);   // dłoń oparta o podłogę
    }
    [gestOld, gest].forEach((G, i) => {
      if (!G || G.w <= 0 || !G.g.rece.length) return;
      solve(P); off(reach.mid, J.nb, qc, 0, -0.05, 0); const w = sm(0, 1, G.w);
      if (G.g.oburacz && w >= reach.dual.w) { reach.dual.w = w; reach.dual.lead = G.g.wiodaca; reach.dual.off = G.g.oburacz; }
      for (const s of G.g.rece) {
        const o = gestOut[i][s], wr = J['wr' + s], sh = (s === 'L' ? 1 : -1) * 0.18, bark = G.g.odBarku; gq.copy(o.q); gT.copy(o.poz);
        if (G.g.cel && aim) { // obróć cel gestu na kierunek celowania (z barku albo ze środka klatki)
          const a = localAim(aim, aimV).sub(reach.mid).applyQuaternion(tq.copy(qc).invert()); if (bark) a.x -= sh;
          const ty = cl(Math.atan2(a.x, a.z), -1.3, 1.3), tp = cl(Math.atan2(a.y, Math.max(0.05, Math.hypot(a.x, a.z))), -1.1, 1.1);
          if (G.w < 0.05 && !gestOld) { aimD.y = ty; aimD.p = tp; } else if (s === G.g.wiodaca) { const m = AIM_RATE * dt; aimD.y += cl(ty - aimD.y, -m, m); aimD.p += cl(tp - aimD.p, -m, m); }   // cel za plecami: ręka obraca się płynnie, bez przeskoku
          a.set(Math.sin(aimD.y) * Math.cos(aimD.p), Math.sin(aimD.p), Math.cos(aimD.y) * Math.cos(aimD.p)); aimQ.setFromUnitVectors(gB.set(0, 0, 1), a);
          if (bark) gT.x -= sh; gT.applyQuaternion(aimQ); if (bark) gT.x += sh; gq.premultiply(aimQ);
        }
        gB.copy(gT).applyQuaternion(qc).add(reach.mid); if (o.glowa > 0) gB.lerp(tmp.copy(gT).applyQuaternion(qh).add(J.hc), o.glowa);
        P['h' + s + 'x'] = lerp(wr.x, gB.x, w); P['h' + s + 'y'] = lerp(wr.y, gB.y, w); P['h' + s + 'z'] = lerp(wr.z, gB.z, w);
        P['h' + s + 'w'] = Math.max(P['h' + s + 'w'] || 0, sm(0, 0.35, G.w)); P['e' + s] = lerp(P['e' + s] || 0, o.lok, w);
        const H = handG[s]; if (H.w > 0) H.q.slerp(gq, w); else H.q.copy(gq); H.w = Math.max(H.w, w);
        setFingers(P, s, o.palce, w); reach[s].w = Math.max(reach[s].w, w); reach[s].head = lerp(reach[s].head, o.glowa, w);
      }
    });
    for (const s of ['L', 'R']) {
      if (grip[s]) gripV[s] = grip[s]; gripW[s] = cl(gripW[s] + (grip[s] ? dt : -dt) / 0.2); if (gripW[s] > 0) setFingers(P, s, gripV[s], gripW[s]);
      for (const k of ['t', 'f']) wr3[s + k] = P['w' + s + k] ?? N0['w' + s + k];
      for (let i = 0; i < 6; i++) fing[s][i] = (P['c' + s + i] ?? N0['c' + s + i]) + (i > 0 && i < 5 ? 0.03 * Math.sin(time * 0.9 + i * 0.7 + (s === 'L' ? 2 : 0)) : 0);
    }
  }
  const hC = V(), comPrev = V(), comVel = V();
  function update(dt) {
    dt = cl(dt, 0, 1 / 20);
    time += dt; beat += dt * bpm / 60;
    slope += (slopeT - slope) * Math.min(1, dt * SLOPE_RATE);
    if (mode === 'act' && act.finish) finishAct();
    let P = mode === 'loco' ? stepLoco(dt) : mode === 'bal' ? stepBal(dt) : mode === 'act' ? stepAct(dt) : stepRest(dt);
    if (fade) { fade.t += dt; P = blend(fade.snap, P, sm(0, 1, fade.t / fade.d)); if (fade.t >= fade.d) fade = null; }
    if (mode === 'bal' || (mode === 'loco' && (dW > 0 || jumpT >= 0))) for (const sg of [1, -1]) { // biodro w zasięgu obu stóp
      const s = sg > 0 ? 'L' : 'R'; hipJ(P, sg, hC); const dx = P['f' + s + 'x'] - hC.x, dz = P['f' + s + 'z'] - hC.z, q = (LEG * 0.99) ** 2 - dx * dx - dz * dz;
      if (q > 0) P.ry = smin(P.ry, P['f' + s + 'y'] + Math.sqrt(q) - (hC.y - P.ry), 0.03);
    }
    lastRaw = P; P = { ...P }; gestBody(P, dt);
    for (const k of SPR_KEYS) { // ruchy wtórne
      const s = spr[k] || (spr[k] = { x: P[k], v: 0 });
      s.v = (s.v + SPRING_W * SPRING_W * dt * (P[k] - s.x)) / (1 + 2 * SPRING_Z * SPRING_W * dt + SPRING_W * SPRING_W * dt * dt);
      s.x += s.v * dt; P[k] = s.x;
    }
    for (const k of PERT_KEYS) {
      const s = pert[k]; s.v += (-PERT_W * PERT_W * s.x - 2 * PERT_Z * PERT_W * s.v) * dt; s.x = cl(s.x + s.v * dt, -0.9, 0.9);
      if ((k === 'rx' || k === 'rz') && mode === 'bal') continue; P[k] += s.x;
    }
    lastP = P;
    syncRig();
    gestHands(P, dt); solve(P); for (const s of ['L', 'R']) reach[s].p.copy(J['wr' + s]); off(reach.mid, J.nb, qc, 0, -0.05, 0);
    boneFrames(); applyBones(BP, BQ);
    comCalc(COMv); if (dt > 0) comVel.subVectors(COMv, comPrev).divideScalar(dt); comPrev.copy(COMv);
    const ss = stool.scale.x + (stoolS - stool.scale.x) * Math.min(1, dt * 8); stool.scale.setScalar(Math.max(0.001, ss)); if (stoolS === 0 && ss < 0.01) stool.visible = false;
    if (dbg.visible) drawDebug(P);
  }
  function drawDebug(P) {
    const a = lineGeo.attributes.position.array; DBG_BONES.forEach(([x, y], i) => { J[x].toArray(a, i * 6); J[y].toArray(a, i * 6 + 3); }); lineGeo.attributes.position.needsUpdate = true;
    comDot.position.set(COMv.x, gY(COMv.z) + 0.006, COMv.z);
    const xi = mode === 'bal' ? B.xi : { x: COMv.x + comVel.x / OMEGA, z: COMv.z + comVel.z / OMEGA };
    cpRing.position.set(xi.x, gY(xi.z) + 0.007, xi.z);
    let H = [];
    if (mode === 'bal') H = B.hull;
    else { const pts = []; for (const [s] of SIDES) if (P['f' + s + 'y'] < ANK + 0.03 + gY(P['f' + s + 'z'])) footRect({ x: P['f' + s + 'x'], z: P['f' + s + 'z'], w: P['f' + s + 'w'] }, pts); if (pts.length) H = hull(pts); }
    const b = supGeo.attributes.position.array; H.forEach((q, i) => { b[i * 3] = q.x; b[i * 3 + 1] = gY(q.z) + 0.008; b[i * 3 + 2] = q.z; });
    if (H.length) { b[H.length * 3] = H[0].x; b[H.length * 3 + 1] = gY(H[0].z) + 0.008; b[H.length * 3 + 2] = H[0].z; }
    supGeo.setDrawRange(0, H.length ? H.length + 1 : 0); supGeo.attributes.position.needsUpdate = true;
  }

  // ===== PCHNIĘCIE =====
  const SEGS = [['nb', 'hc', 'head', null], ['cb', 'nb', 'chest', null], ['sb', 'cb', 'core', null], ['root', 'sb', 'core', null],
    ['shL', 'elL', 'arm', 'L'], ['elL', 'wrL', 'arm', 'L'], ['shR', 'elR', 'arm', 'R'], ['elR', 'wrR', 'arm', 'R'],
    ['hiL', 'knL', 'leg', 'L'], ['knL', 'anL', 'leg', 'L'], ['anL', 'toL', 'leg', 'L'], ['hiR', 'knR', 'leg', 'R'], ['knR', 'anR', 'leg', 'R'], ['anR', 'toR', 'leg', 'R']];
  const PART_PL = { head: 'głowa', chest: 'klatka piersiowa', core: 'tułów', armL: 'lewa ręka', armR: 'prawa ręka', legL: 'lewa noga', legR: 'prawa noga' };
  function partAt(p) { // najbliższy segment ciała (układ postaci)
    let best = null, bd = 1e9;
    for (const [a, b, g, s] of SEGS) {
      const A = J[a], Bv = J[b]; dv.subVectors(Bv, A); const t = cl(tmp.subVectors(p, A).dot(dv) / (dv.lengthSq() || 1e-9)); tmp.copy(A).addScaledVector(dv, t);
      const d = tmp.distanceTo(p); if (d < bd) { bd = d; best = { g, s }; }
    }
    return best;
  }
  function pushLocal(hit, d, Ji, part) {
    const w = V(), kick = (k, x) => { pert[k].v = cl(pert[k].v + x, -5, 5); };
    const rot = (a, gain) => w.subVectors(hit, a).cross(d).multiplyScalar(Ji * gain); // (r × d)·J
    if (part.g === 'head') { rot(J.nb, 0.2); kick('hP', w.x); kick('hY', w.y); kick('hR', w.z); rot(J.sb, 0.02); kick('cP', w.x); kick('cR', w.z); }
    else if (part.g === 'chest') { rot(J.sb, 0.07); kick('cP', w.x * 0.6); kick('sP', w.x * 0.4); kick('cY', w.y); kick('cR', w.z * 0.6); kick('sR', w.z * 0.4); kick('hP', -w.x * 0.5); kick('hR', -w.z * 0.5); }
    else if (part.g === 'core') { kick('sP', -d.z * Ji * 0.012); kick('sR', d.x * Ji * 0.012); kick('hP', -d.z * Ji * 0.006); }
    else if (part.g === 'arm') { const sg = part.s === 'L' ? 1 : -1; rot(J['sh' + part.s], 0.3); kick('a' + part.s + 'P', w.x); kick('a' + part.s + 'R', sg * w.z); rot(J.sb, 0.015); kick('cY', w.y); kick('cR', w.z); }
    else kick('sR', d.x * Ji * 0.004);
    const h = Math.max(0.15, hit.y - gY(hit.z)), k = Ji * h / (MASS * ZC);
    if (mode === 'loco' && v < 0.3 && jumpT < 0 && !pending && !leap) startBal();
    if (mode === 'bal') { B.u.x += k * d.x; B.u.z += k * d.z; B.calm = 0; }
    else { pert.rx.v += k * d.x * 0.25; pert.rz.v += k * d.z * 0.25; }
    const name = PART_PL[part.g + (part.s || '')] || PART_PL[part.g];
    emit('push', { part: part.g + (part.s || ''), label: name, impulse: Ji });
    return name;
  }

  // ===== API =====
  const wq = new THREE.Quaternion();
  const api = {
    /** Dodaj do sceny. Postać porusza się wewnątrz tej grupy (root motion). */
    object3D, rig, skeleton, bones, meshes, stool,
    /** Pozycje stawów w układzie postaci (rig) — tylko do odczytu. */
    joints: J, com: COMv,
    /** Bieżące i spoczynkowe (poza T) pozycje/obroty kości w układzie postaci — używa ich retarget.js. */
    armLength: UA + FA,
    boneWorld: { P: BP, Q: BQ }, boneRest: { P: REST_P, Q: REST_Q },
    update,
    setSpeed(x) { tv = cl(x, 0, 5.5); danceOn = false; want = null; steer = null; if (mode === 'rest') startGetUp(); },
    getSpeed: () => v,
    /** Nachylenie terenu w kierunku marszu, w procentach (+ pod górę). */
    setSlope(pct) { slopeT = Math.atan(cl(pct, -25, 25) / 100); },
    dance(on = true, bpmValue) { if (bpmValue) bpm = bpmValue; if (!on) { danceOn = false; return; } tv = 0; want = null; steer = null; danceOn = true; slopeT = 0; if (mode === 'rest') startGetUp(); },
    setBpm(b) { bpm = b; }, get beat() { return beat; },
    /** Skok z miejsca; gdy postać biegnie (≥ 2 m/s) — skok z rozbiegu w biegu. */
    jump() {
      if (mode === 'rest') { startGetUp(); return; }
      if (mode !== 'loco' || jumpT >= 0 || pending || leap) return;
      if (v >= 2) { api.runningJump(false); return; }
      danceOn = false; want = null; steer = null; pending = true; resume = tv;
    },
    /** Rozbieg (do 4,4 m/s), skok w rozkroku, lądowanie i powrót do poprzedniej prędkości. */
    runningJump(runup = true) {
      if (leap || jumpT >= 0 || pending) return;
      danceOn = false; want = null; leap = { st: 'wait', runup, resume: tv };
      if (runup && tv < RUNUP_V) tv = RUNUP_V;
      if (mode === 'rest') startGetUp();
    },
    sit() { danceOn = false; leap = null; steer = null; slopeT = 0; if (mode === 'rest') { if (rest.kind === 'sit') return; startGetUp(); } tv = 0; want = 'sit'; },
    lieDown() { danceOn = false; leap = null; steer = null; slopeT = 0; if (mode === 'rest') { if (rest.kind === 'lie' || rest.kind === 'prone') return; startGetUp(); } tv = 0; want = 'lie'; },
    /** ASSETY_VR: 'crouch' | 'kneel' (trwają do getUp) albo 'pickup' | 'bow' | 'kick' (jednorazowe). Postać najpierw się zatrzyma i wstanie. */
    perform(k) { if (!Object.hasOwn(WANT, k)) throw new Error('Nie ma ruchu ' + k); danceOn = false; leap = null; steer = null; slopeT = 0; if (mode === 'rest') { if (rest.kind === k) return; startGetUp(); } tv = 0; want = k; },
    /** Gest z gesty.js. hand 'R' | 'L' = ręka wiodąca. Gesty z pętlą trwają do stopGesture(). */
    gesture(name, { hand = 'R' } = {}) { aim = null; startGest(przygotuj(name, hand)); },
    stopGesture() { if (gest) gest.stop = true; aimStop = true; },
    /** Wskazuje / celuje w punkt (układ object3D). Wołaj co klatkę, gdy cel się rusza. */
    aimAt(point, name = 'wskaz', { hand = 'R' } = {}) { if (!gest || gest.stop || gest.g.id !== name || gest.g.wiodaca !== hand) startGest(przygotuj(name, hand)); aim = (aim || V()).copy(point); aimStop = false; },
    /** Patrzy głową na punkt (układ object3D); null = przestaje. */
    lookAt(point) { look = point ? (look || V()).copy(point) : null; },
    /** Stałe ułożenie palców jednej dłoni (np. gdy trzyma przedmiot); null = automatyczne. */
    setGrip(hand, fingers) { grip[hand] = typeof fingers === 'string' ? PALCE[fingers] : fingers; },
    /** Dla retarget.js: palce 0–5 każdej dłoni i cele rąk gestu. */
    fingers: fing, reach,
    getUp() { startGetUp(); },
    /**
     * Pchnięcie. point i dir w układzie świata (np. z raycastu kontrolera), impulse w N·s.
     * Orientacyjnie: ~30 stoi, 50–80 kroki ratunkowe, >80 w bok/tył i >110 w przód upadek.
     */
    push(pointWorld, dirWorld, impulse = 50) {
      object3D.updateWorldMatrix(true, true);
      const hit = rig.worldToLocal(pointWorld.clone());
      rig.getWorldQuaternion(wq); const d = dirWorld.clone().applyQuaternion(wq.invert()).normalize();
      return pushLocal(hit, d, impulse, partAt(hit));
    },
    /** Idź do punktu (układ object3D, metry). Postać skręca, w razie potrzeby obraca się w miejscu. */
    moveTo(x, z, speed = 1.4) { if (mode === 'rest') startGetUp(); danceOn = false; want = null; steer = { x, z, speed }; },
    stop() { steer = null; tv = 0; turnRate = 0; },
    /** Skręt w ruchu (rad/s, + w lewo). W miejscu: obrót krokami o 45°. */
    setTurnRate(r) { turnRate = r; },
    turn(angle) { if (mode === 'loco' && v < 0.05) startAct(seqTurn(wrapA(angle)), { fade: 0.15 }); },
    setPosition(x, z) { O.x = x; O.z = z; syncRig(); },
    getPosition(out = new THREE.Vector3()) { return out.set(O.x, groundY, O.z); },
    setHeading(a) { yaw = a; syncRig(); }, getHeading: () => yaw,
    /** Wysokość podłoża pod postacią (np. z terenu). */
    setGroundHeight(y) { groundY = y; syncRig(); },
    setDebug(on) { dbg.visible = !!on; },
    /** Raycast w postać (manekin). Zwraca listę trafień three.js. */
    raycast(raycaster) { for (const m of meshes) m.computeBoundingSphere(); return raycaster.intersectObjects(meshes, false); },
    /** Zdarzenia: action, rest, stand, push, fall, recovered, takeoff, landed, arrived. */
    on(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
    get state() {
      const r = sm(1.6, 2.4, v);
      let kind = mode === 'loco' ? (leap ? 'running_jump' : jumpT >= 0 || pending ? 'jump' : dW > 0.5 ? 'dance' : v < 0.05 ? 'idle' : r < 0.15 ? 'walk' : r > 0.85 ? 'run' : 'walk_run') : mode;
      return { mode, kind, gesture: gest && !gest.stop ? gest.g.id : null, speed: v, targetSpeed: tv, slopePercent: Math.tan(slope) * 100, action: act ? act.seq.id : null, actionLabel: act ? act.seq.label : null,
        rest: mode === 'rest' ? rest.kind : null, balance: mode === 'bal' ? { strategy: B.info, steps: B.steps } : null,
        dance: danceInfo ? { move: danceInfo.move, count: danceInfo.count, bpm } : null, cadence: v > 0.05 ? 120 * gait(v).f : 0, distance: dist };
    },
    /** Dostęp niskopoziomowy (wypiekanie klipów, testy). */
    _debug: {
      set(q) { if ('v' in q) { v = q.v; tv = q.v; } if ('ph' in q) ph = q.ph; if ('beat' in q) beat = q.beat; if ('slope' in q) { slope = slopeT = Math.atan(q.slope / 100); } if ('dStart' in q) dStart = q.dStart; if ('dW' in q) dW = q.dW; },
      get: () => ({ v, ph, beat, dStart, dW, yaw, O: { ...O }, mode, time, leap: leap ? leap.st : null, rest: rest && mode === 'rest' ? rest.kind : null }), gait: x => gait(x), REST_P, REST_Q,
      holdRest() { if (rest) rest.auto = false; },
      restPose() { applyBones(REST_P, REST_Q); rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); object3D.updateMatrixWorld(true); },
    },
  };
  // pierwsza klatka
  update(0);
  return api;
}
