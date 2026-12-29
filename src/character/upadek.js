import * as THREE from 'three';
import { JOINT_NAMES, PARENT, REST } from './rig.js';

// Upadek liczony fizyką: ciało to punkty w stawach połączone ograniczeniami (Verlet). Uderzenie popycha trafione miejsce,
// napięte mięśnie przez chwilę trzymają postawę i podpierają się rękami, potem ciało wiotczeje i układa się na ziemi.
// Układ współrzędnych: ten sam co szkielet postaci (podłoga y = 0).
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export const N = ['bL', 'bR', 'br', 'rL', 'rR', 'szyja', 'glowa', 'lL', 'lR', 'dL', 'dR', 'kL', 'kR', 'sL', 'sR', 'pL', 'pR'];
export const I = {}; N.forEach((n, i) => { I[n] = i; });
const STAW = { bL: 'LeftUpLeg', bR: 'RightUpLeg', br: 'Spine1', rL: 'LeftArm', rR: 'RightArm', szyja: 'Neck', lL: 'LeftForeArm', lR: 'RightForeArm', dL: 'LeftHand', dR: 'RightHand', kL: 'LeftLeg', kR: 'RightLeg', sL: 'LeftFoot', sR: 'RightFoot', pL: 'LeftToeBase', pR: 'RightToeBase' };
export const MASA = [6, 6, 9, 7, 7, 4, 5, 2.2, 2.2, 1.4, 1.4, 5, 5, 2.4, 2.4, 0.7, 0.7];
export const PROM = [0.105, 0.105, 0.1, 0.085, 0.085, 0.075, 0.1, 0.045, 0.045, 0.045, 0.045, 0.065, 0.065, 0.065, 0.065, 0.03, 0.03];
const GLOWA = V(0, 0.09, 0.01);
// położenia w T-pozie → długości
const T0 = {}; { const w = {}; for (const n of JOINT_NAMES) { const p = PARENT[n]; w[n] = REST[n].clone(); if (p) w[n].add(w[p]); } for (const n of N) T0[n] = n === 'glowa' ? w.Head.clone().add(GLOWA) : w[STAW[n]].clone(); }
const dl = (a, b) => T0[a].distanceTo(T0[b]);
export const WIEZY = [];
const W2 = (a, b, mn = 1, mx = 1, s = 1) => { const d = dl(a, b); WIEZY.push([I[a], I[b], d * mn, d * mx, s]); };
const WM = (a, b, mn) => WIEZY.push([I[a], I[b], mn, 9, 0.8]);
W2('bL', 'bR'); W2('rL', 'rR'); W2('szyja', 'rL'); W2('szyja', 'rR'); W2('br', 'bL'); W2('br', 'bR'); W2('br', 'rL', 0.94, 1.03); W2('br', 'rR', 0.94, 1.03); W2('br', 'szyja', 0.97, 1.01);
W2('glowa', 'szyja'); W2('glowa', 'rL', 0.78, 1.14, 0.6); W2('glowa', 'rR', 0.78, 1.14, 0.6); W2('glowa', 'br', 0.86, 1.02, 0.6);
W2('bL', 'rL', 0.8, 1.02, 0.5); W2('bR', 'rR', 0.8, 1.02, 0.5); W2('bL', 'rR', 0.8, 1.02, 0.5); W2('bR', 'rL', 0.8, 1.02, 0.5); W2('szyja', 'bL', 0.82, 1.01, 0.5); W2('szyja', 'bR', 0.82, 1.01, 0.5);
for (const S of ['L', 'R']) {
  W2('r' + S, 'l' + S); W2('l' + S, 'd' + S); WM('r' + S, 'd' + S, 0.14); W2('b' + S, 'k' + S); W2('k' + S, 's' + S); WM('b' + S, 's' + S, 0.3); W2('s' + S, 'p' + S); W2('k' + S, 'p' + S, 0.9, 1.06, 0.7);
  WM('l' + S, 'br', 0.19); WM('d' + S, 'br', 0.17); WM('k' + S, 'szyja', 0.3); WM('k' + S, 'br', 0.24); WM('d' + S, 'glowa', 0.13);
}
WM('kL', 'kR', 0.13); WM('sL', 'sR', 0.12); WM('dL', 'dR', 0.09); WM('kL', 'bR', 0.3); WM('kR', 'bL', 0.3);
// odruch: ręce do podparcia, lekko ugięte nogi — względem bioder (dół) i klatki (góra)
export const ODRUCH = { lL: [0.4, 0.05, 0.12], lR: [-0.4, 0.05, 0.12], dL: [0.44, -0.06, 0.36], dR: [-0.44, -0.06, 0.36], kL: [0.13, -0.42, 0.16], kR: [-0.13, -0.42, 0.16], sL: [0.14, -0.8, 0.0], sR: [-0.14, -0.8, 0.0] };
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4(), _q = Q(), _x = V(), _y = V(), _z = V();
const klatka = (q, gora, bok) => { _y.copy(gora).normalize(); _x.copy(bok).addScaledVector(_y, -bok.dot(_y)).normalize(); _z.crossVectors(_x, _y); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

// indeksy punktów i nazwy stawów obu stron policzone raz (poza() chodzi dla każdej postaci co klatkę: bez sklejania napisów i tablic w locie)
const BOKI = ['L', 'R'].map((S) => { const D = S === 'L' ? 'Left' : 'Right', o = { s: S === 'L' ? 1 : -1, ka: 'a' + S, kl: 'l' + S }; for (const k of ['r', 'l', 'd', 'b', 'k', 's', 'p']) o['i' + k] = I[k + S]; for (const k of ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']) o[k] = D + k; return o; });
const KONIEC = JOINT_NAMES.map((n) => /End$/.test(n));
export class Upadek {
  constructor() { this.x = N.map(() => V()); this.o = N.map(() => V()); this.qB = Q(); this.qK = Q(); this.bieg = {}; for (const k of ['aL', 'aR', 'lL', 'lR']) this.bieg[k] = V(); this.t = 0; this.cisza = 0; this.spokoj = false; }
  // st: pozycjeStawow(...) teraz, stPrzed: chwilę wcześniej (dt) — z nich prędkość początkowa
  start(st, stPrzed, dt) {
    N.forEach((n, i) => { if (n === 'glowa') { this.x[i].copy(GLOWA).applyQuaternion(st.Head.q).add(st.Head.p); this.o[i].copy(this.x[i]); if (stPrzed) this.o[i].copy(GLOWA).applyQuaternion(stPrzed.Head.q).add(stPrzed.Head.p); } else { this.x[i].copy(st[STAW[n]].p); this.o[i].copy(stPrzed ? stPrzed[STAW[n]].p : this.x[i]); } });
    if (stPrzed) for (let i = 0; i < N.length; i++) { _a.subVectors(this.x[i], this.o[i]).multiplyScalar(1 / 120 / dt).clampLength(0, 0.06); this.o[i].copy(this.x[i]).sub(_a); }
    this.t = 0; this.cisza = 0; this.spokoj = false; this.reszta = 0; this.ton = 1;
    for (const S of ['L', 'R']) { this.bieg['a' + S].set(0, 0, 1); this.bieg['l' + S].set(0, 0, 1); }
    this.osie();
  }
  // popchnięcie: punkt, kierunek z siłą (N·s), promień działania
  pchnij(p, J, prom = 0.32) {
    let s = 0; const w = this.x.map((x) => { const k = Math.max(0, 1 - x.distanceTo(p) / prom); s += k; return k; });
    if (s < 0.05) { let b = 0; this.x.forEach((x, i) => { if (x.distanceTo(p) < this.x[b].distanceTo(p)) b = i; }); w[b] = 1; s = 1; }
    w.forEach((k, i) => { if (k) this.o[i].addScaledVector(J, -k / s / (MASA[i] + 6) / 120); });
    this.cisza = 0; this.spokoj = false;
  }
  // nadaje całemu ciału prędkość (m/s) — odrzut po mocnym kopnięciu, wybuch
  odrzuc(v, obrot = 0) { const c = this.x[I.br]; this.x.forEach((x, i) => { _a.copy(v); if (obrot) { _a.x += obrot * (x.y - c.y) * 0; _a.addScaledVector(_b.set(-(x.z - c.z), 0, x.x - c.x), obrot); } this.o[i].addScaledVector(_a, -1 / 120); }); }
  osie() { const x = this.x; klatka(this.qB, _a.copy(x[I.br]).sub(_b.addVectors(x[I.bL], x[I.bR]).multiplyScalar(0.5)), _c.subVectors(x[I.bL], x[I.bR])); klatka(this.qK, _a.subVectors(x[I.szyja], x[I.br]), _c.subVectors(x[I.rL], x[I.rR])); }
  krok(dt) {
    this.reszta = Math.min(0.05, this.reszta + dt);
    while (this.reszta >= 1 / 120) { this.reszta -= 1 / 120; this._krok(1 / 120); }
  }
  _krok(h) {
    const { x, o } = this; this.t += h; let mx = 0;
    // napięcie mięśni: najpierw trzyma nogi, po ~0,9 s ciało jest wiotkie
    const ton = Math.max(0.02, Math.exp(-this.t * 1.7)) * this.ton;
    for (let i = 0; i < x.length; i++) {
      _a.subVectors(x[i], o[i]); const v = _a.length(); if (i < 7) mx = Math.max(mx, v / h); _a.multiplyScalar(x[i].y <= PROM[i] + 0.004 ? 0.985 : 0.9985); if (v > 0.1) _a.multiplyScalar(0.1 / v);
      o[i].copy(x[i]); x[i].add(_a); x[i].y -= 9.81 * h * h;
    }
    this.osie(); _b.addVectors(x[I.bL], x[I.bR]).multiplyScalar(0.5); _c.copy(x[I.szyja]);
    for (const n in ODRUCH) { const i = I[n], gora = n[0] === 'l' || n[0] === 'd'; _a.fromArray(ODRUCH[n]).applyQuaternion(gora ? this.qK : this.qB).add(gora ? _c : _b).sub(x[i]); const k = Math.min(0.2, (gora ? 7 : 9) * ton * h); x[i].addScaledVector(_a, k); o[i].addScaledVector(_a, k * 0.55); }
    // sztywny kark trzyma głowę
    { const i = I.glowa; _a.set(0, 0.19, 0.03).applyQuaternion(this.qK).add(_c).sub(x[i]); const k = 0.03 + 0.1 * ton; x[i].addScaledVector(_a, k); o[i].addScaledVector(_a, k * 0.7); }
    for (let it = 0; it < 7; it++) {
      for (const [a, b, mn, mxd, s] of WIEZY) {
        _a.subVectors(x[b], x[a]); const d = _a.length() || 1e-6, c = d < mn ? mn : d > mxd ? mxd : d; if (c === d) continue;
        const wa = 1 / MASA[a], wb = 1 / MASA[b], k = s * (d - c) / d / (wa + wb); x[a].addScaledVector(_a, k * wa); x[b].addScaledVector(_a, -k * wb);
      }
      // kolana zginają się tylko do tyłu
      _z.set(0, 0, 1).applyQuaternion(this.qB);
      for (const S of ['L', 'R']) { const kn = x[I['k' + S]]; _a.addVectors(x[I['b' + S]], x[I['s' + S]]).multiplyScalar(0.5); _d.subVectors(kn, _a); const g = _d.dot(_z); if (g < 0.004) { const k = (0.004 - g) * 0.5; kn.addScaledVector(_z, k); x[I['s' + S]].addScaledVector(_z, -k * 0.8); } }
      for (let i = 0; i < x.length; i++) if (x[i].y < PROM[i]) x[i].y = PROM[i];
    }
    // tarcie o ziemię (stopy trzymają mocniej, dopóki nogi są napięte)
    for (let i = 0; i < x.length; i++) if (x[i].y <= PROM[i] + 0.002) { const f = i >= 13 ? 0.55 + 0.35 * ton : i < 7 ? 0.22 : 0.3; o[i].x += (x[i].x - o[i].x) * f; o[i].z += (x[i].z - o[i].z) * f; if (o[i].y > x[i].y) o[i].y = x[i].y + (o[i].y - x[i].y) * 0.12; }
    this.cisza = mx < 0.22 ? this.cisza + h : 0; if ((this.cisza > 0.4 && this.t > 0.8) || this.t > 4.5) this.spokoj = true;
  }
  naPlecach() { return _a.set(0, 0, 1).applyQuaternion(this.qK).y > 0; }
  // punkty → poza szkieletu
  poza(out) {
    this.osie(); const x = this.x, W = Upadek.W, bio = _b.addVectors(x[I.bL], x[I.bR]).multiplyScalar(0.5);
    W.Hips.copy(this.qB); W.Spine2.copy(this.qK); W.Spine.copy(W.Hips).slerp(W.Spine2, 0.33); W.Spine1.copy(W.Hips).slerp(W.Spine2, 0.68);
    out.hips.set(0, 0.055, 0).applyQuaternion(W.Hips).add(bio);
    klatka(W.Head, _a.subVectors(x[I.glowa], x[I.szyja]), _c.subVectors(x[I.rL], x[I.rR])); W.Neck.copy(W.Spine2).slerp(W.Head, 0.5);
    for (let nb = 0; nb < 2; nb++) {
      const Bk = BOKI[nb], s = Bk.s;
      W[Bk.Shoulder].copy(W.Spine2);
      // ręka: płaszczyzna zgięcia łokcia, przy prostej ręce pamięta poprzednią
      const A = x[Bk.ir], B = x[Bk.il], C = x[Bk.id]; _x.subVectors(B, A).normalize(); _d.subVectors(C, B).normalize(); const bg = this.bieg[Bk.ka];
      _a.copy(_d).addScaledVector(_x, -_d.dot(_x)); const zg = _a.length(); if (zg > 0.12) bg.lerp(_a.multiplyScalar(1 / zg), 0.35).normalize();
      _z.copy(bg).addScaledVector(_x, -bg.dot(_x)); if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1).applyQuaternion(W.Spine2).addScaledVector(_x, -_z.dot(_x)); _z.normalize();
      _x.multiplyScalar(s); _y.crossVectors(_z, _x).normalize(); W[Bk.Arm].setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
      _x.copy(_d).multiplyScalar(s); _z.crossVectors(_x, _y).normalize(); _y.crossVectors(_z, _x); W[Bk.ForeArm].setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); W[Bk.Hand].copy(W[Bk.ForeArm]);
      // noga
      const H = x[Bk.ib], K = x[Bk.ik], F = x[Bk.is], T = x[Bk.ip], bn = this.bieg[Bk.kl];
      _y.subVectors(H, K).normalize(); _d.subVectors(K, F).normalize(); _a.copy(_d).addScaledVector(_y, -_d.dot(_y)); const zn = _a.length();
      _z.set(0, 0, 1).applyQuaternion(W.Hips); if (zn > 0.14) _z.lerp(_a.multiplyScalar(1 / zn), 0.7); bn.lerp(_z, 0.4).normalize();
      _z.copy(bn).addScaledVector(_y, -bn.dot(_y)); if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1).applyQuaternion(W.Hips); _z.normalize(); _x.crossVectors(_y, _z).normalize(); W[Bk.UpLeg].setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
      _y.copy(_d); _z.crossVectors(_x, _y).normalize(); _x.crossVectors(_y, _z); W[Bk.Leg].setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
      _z.subVectors(T, F).normalize(); _y.crossVectors(_z, _x).normalize(); _x.crossVectors(_y, _z); W[Bk.Foot].setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), -0.414)); W[Bk.ToeBase].copy(W[Bk.Foot]);
    }
    for (let i = 0; i < JOINT_NAMES.length; i++) { const n = JOINT_NAMES[i], p = PARENT[n]; if (KONIEC[i]) out.rot[n].identity(); else out.rot[n].copy(p ? _q.copy(W[p]).invert().multiply(W[n]) : W[n]); }
    return out;
  }
}
Upadek.W = {}; for (const n of JOINT_NAMES) Upadek.W[n] = Q();
