import * as THREE from 'three';
import { Upadek, N, I, MASA, PROM, WIEZY, ODRUCH } from '../character/upadek.js';
import { JOINT_NAMES, PARENT } from '../character/rig.js';

// Ciało przeciwnika liczone fizyką także wtedy, gdy stoi. Uderzenie nadaje pęd trafionemu miejscu; mięśnie (sprężyny z tłumieniem)
// ciągną ciało z powrotem do postawy, a nogi robią kroki tam, gdzie trzeba podeprzeć lecący tułów. Gdy pęd jest za duży albo mięśnie
// za słabe, to samo ciało po prostu się przewraca — nie ma tu żadnych nagranych reakcji.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const H = 1 / 120, G = 9.81, OM = 3.36, _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = Q(), _q2 = Q(), _q3 = Q(), _g = V(), OYY = V(0, 1, 0), _w = { x: 0, y: 0, z: 0 }, _pn = [0, 0];
const LUZ = 0.012; // o tyle broń może się ruszać w ranie bez ciągnięcia ciała (m)
const GLOWA = V(0, 0.09, 0.01), STAW = { bL: 'LeftUpLeg', bR: 'RightUpLeg', br: 'Spine1', rL: 'LeftArm', rR: 'RightArm', szyja: 'Neck', lL: 'LeftForeArm', lR: 'RightForeArm', dL: 'LeftHand', dR: 'RightHand', kL: 'LeftLeg', kR: 'RightLeg', sL: 'LeftFoot', sR: 'RightFoot', pL: 'LeftToeBase', pR: 'RightToeBase' };
const NR = N.length, bL = I.bL, bR = I.bR, SZ = I.szyja, GL = I.glowa, BR = I.br;
// mięśnie: [punkt, względem którego punktu, sprężystość, tłumienie]
const MIESNIE = [['br', null, 170, 17], ['szyja', null, 125, 15], ['rL', null, 125, 15], ['rR', null, 125, 15], ['glowa', 'szyja', 170, 12], ['lL', 'szyja', 105, 9], ['lR', 'szyja', 105, 9], ['dL', 'szyja', 120, 10], ['dR', 'szyja', 120, 10]].map(([n, o, k, t]) => [I[n], o ? I[o] : -1, k, t]);
const SCIANY = [BR, SZ, GL, bL, bR, I.dL, I.dR, I.kL, I.kR, I.sL, I.sR];
// stałe do pętli liczonych 120 razy na sekundę dla każdej postaci: żadnych tablic ani napisów tworzonych w locie (śmieci = przycięcia)
const KONIEC = JOINT_NAMES.map((n) => /End$/.test(n)), LR = ['L', 'R'], BIOD = [I.bL, I.bR], KOL = [I.kL, I.kR], STOP = [I.sL, I.sR], PALC = [I.pL, I.pR], IS = { L: I.sL, R: I.sR };
const ODR = Object.keys(ODRUCH).map((n) => ({ i: I[n], gora: n[0] === 'l' || n[0] === 'd', v: ODRUCH[n] }));
// odcinki ciała, za które można złapać albo w które wbija się ostrze: [punkt, punkt, promień, czy to tułów]
const ODC = [['szyja', 'br', 0.15, 1], ['br', 'bL', 0.13, 1], ['br', 'bR', 0.13, 1], ['bL', 'bR', 0.13, 1], ['szyja', 'rL', 0.09, 1], ['szyja', 'rR', 0.09, 1], ['szyja', 'glowa', 0.1, 1], ['rL', 'lL', 0.06], ['lL', 'dL', 0.05], ['rR', 'lR', 0.06], ['lR', 'dR', 0.05], ['bL', 'kL', 0.09], ['kL', 'sL', 0.065], ['bR', 'kR', 0.09], ['kR', 'sR', 0.065]].map(([a, b, r, t]) => [I[a], I[b], r, t || 0]);
// co znika razem z odciętą częścią
const BRAK = { glowa: [], przedL: ['dL'], przedR: ['dR'], ramL: ['lL', 'dL'], ramR: ['lR', 'dR'], golL: ['sL', 'pL'], golR: ['sR', 'pR'], udoL: ['kL', 'sL', 'pL'], udoR: ['kR', 'sR', 'pR'] };

export class Bezwlad extends Upadek {
  constructor() {
    super(); const T = () => N.map(() => V()); this.c = T(); this.xp = T(); this.xi = T(); this.m = MASA.slice(); this.dno = new Float32Array(NR); this.strop = new Float32Array(NR).fill(99); this.pw = T(); this.pwOk = false; this.slab = new Float32Array(NR); this.brak = new Uint8Array(NR);
    this.stopa = { L: { p: V(), a: V(), b: V(), t: 1, T: 0.2 }, R: { p: V(), a: V(), b: V(), t: 1, T: 0.2 } }; this.dq = {}; for (const n of JOINT_NAMES) this.dq[n] = Q(); this.biegC = {}; for (const k in this.bieg) this.biegC[k] = V(0, 0, 1); this.tmp = { rot: {}, hips: V() }; for (const n of JOINT_NAMES) this.tmp.rot[n] = Q();
    this.nogi = false; this.waga = 0; this.bol = null; this.trzym = false; this.martwy = false; this.gasnie = 0; this.uderzyl = null; this.vb = V(); this.bio = V(); this.srodek = V(); this.wych = 0; this.krokow = 0; this.ug = 0; this.tU = 0; this.maxTon = 1; this.noga = { L: 0, R: 0 }; this.kl = 0; this.haki = []; this.nWsp = 0; this.poz = { zg: 0, bok: 0, gl: 0, glB: 0 };
  }
  // nowe życie: całe ciało, zdrowe mięśnie
  calosc() { this.brak.fill(0); this.m = MASA.slice(); this.martwy = false; this.gasnie = 0; this.maxTon = 1; this.slab.fill(0); this.noga.L = this.noga.R = 0; this.bol = null; this.trzym = false; this.nogi = false; this.haki.length = 0; }
  utnij(co) { for (const n of BRAK[co] || []) { this.brak[I[n]] = 1; this.m[I[n]] = 0.05; } if (/gol|udo/.test(co)) this.noga[co.slice(-1)] = 1; }
  // st: stawy w tej chwili, stP: chwilę wcześniej; v: prędkość całej postaci (jej układ, m/s); stoi: nogi trzymają
  start(st, stP, dt, v = null, stoi = true) {
    super.start(st, stP, dt); if (v) for (const o of this.o) o.addScaledVector(v, -H); this.x.forEach((x, i) => this.xp[i].copy(x)); this.dno.fill(0); this.strop.fill(99); this.pwOk = false; this.nogi = stoi; this.waga = 1; this.tU = 0; this.kl = 0; this.ton = this.maxTon; this.bol = null; this.slab.fill(0); this.krokow = 0; this.wych = 0; this.ug = 0; this.uderzyl = null;
    for (const S of ['L', 'R']) { const f = this.stopa[S]; f.t = 1; f.p.copy(this.x[I['s' + S]]); } this.celuj(st); for (const k in this.bieg) this.bieg[k].copy(this.biegC[k]);
  }
  // postawa, do której wracają mięśnie (stawy z animacji). Zapamiętuje też, czym różni się od pozy odtworzonej z punktów (skręt dłoni itp.)
  celuj(st) {
    N.forEach((n, i) => { if (i === GL) this.c[i].copy(GLOWA).applyQuaternion(st.Head.q).add(st.Head.p); else this.c[i].copy(st[STAW[n]].p); });
    const x = this.x, b = this.bieg; this.x = this.c; this.bieg = this.biegC; super.poza(this.tmp); this.x = x; this.bieg = b; for (const n of JOINT_NAMES) this.dq[n].copy(Upadek.W[n]).invert().multiply(st[n].q); this.osie();
  }
  // pęd J (N·s) w punkcie p rozłożony na części ciała wokół niego
  pchnij(p, J, prom = 0.3) {
    let s = 0; const w = this._w ??= new Float32Array(NR); for (let i = 0; i < NR; i++) { const k = this.brak[i] ? 0 : Math.max(0, 1 - this.x[i].distanceTo(p) / prom); w[i] = k; s += k * this.m[i]; }
    if (s < 1.2) { let b = -1, bd = 9; for (let i = 0; i < NR; i++) if (!this.brak[i]) { const d = this.x[i].distanceTo(p); w[i] = 0; if (d < bd) { bd = d; b = i; } } if (b < 0) return; w[b] = 1; s = this.m[b]; }
    s = Math.max(s, 5); for (let i = 0; i < NR; i++) if (w[i]) { _a.copy(J).multiplyScalar(w[i] / s).clampLength(0, 9); this.o[i].addScaledVector(_a, -H); this.slab[i] = Math.min(1, this.slab[i] + w[i] * 0.85); } this.cisza = 0; this.spokoj = false; this.tU = Math.min(this.tU, 1.2); this.kl = 0;
  }
  // Hak: miejsce ciała prowadzone z zewnątrz — dłonią, która je trzyma, albo tkwiącą w nim bronią. Siła jest ograniczona, więc ciało idzie
  // za dłonią z całym swoim ciężarem, a nie przykleja się do niej. p: punkt (układ postaci), F: siła w bok (N);
  // broń w ciele: os — kierunek wchodzenia, g — jak głęboko tkwi (m), Ft — opór przy wyjmowaniu tą samą drogą. Rana to kanał w ciele (kan):
  // im mocniej broń naciska na jego ścianki (N) albo stoi do niego krzywo (kat), tym większe tarcie (mi), więc pod kątem klinuje się i ciągnie ciało.
  // prosto: wyjmowana dokładnie tą samą drogą (komputer). cof (0–1): dłoń cofa się mniej więcej tam, skąd przyszła (gogle). tnie: ostrze pociągnięte w bok mocniej niż F przecina ciało i przesuwa się w nim (ciete — długość cięcia); tępa broń (bez tnie) trzyma, aż się ją wyszarpnie
  zaczep(p, { F = 900, Fg = 900, os = null, Ft = 0, g = 0, gMax = 0.4, mi = 0, tnie = false, r = null } = {}) {
    let w = null, wd = 1e9, wt = 0; for (const O of ODC) { const A = this.x[O[0]], B = this.x[O[1]]; if (this.brak[O[0]] || this.brak[O[1]] || r && !r(O[0], O[1])) continue; _a.subVectors(B, A); const t = klam(_b.subVectors(p, A).dot(_a) / (_a.lengthSq() || 1), 0, 1), d = _b.copy(A).addScaledVector(_a, t).distanceTo(p) - O[2]; if (d < wd) { wd = d; w = O; wt = t; } } if (!w) return null;
    this.osie(); const k = { a: w[0], b: w[1], t: wt, off: V(), T: V(), cel: V(), F, Fg, os: os ? os.clone() : null, Ft, Ftt: Ft, g, gMax, mi, tnie, tul: !!w[3], pr: w[2], N: 0, kat: 0, kan: V(), ciete: 0, cieK: V(), prz: 0, lp: 0, lv: V(), blad: 0, sc: 1, cof: 0, d: wd, sw: V(), osw: V() }; this._naHaku(k, _c); if (w[3] && !os) k.off.subVectors(p, _c).clampLength(0, w[2]).applyQuaternion(_q.copy(this.qK).invert()); if (os) k.kan.copy(os).applyQuaternion(this._rama(k, _q3).invert()); this._naHaku(k, k.T); k.cel.copy(k.T); this.haki.push(k); return k;
  }
  // układ części ciała, w której jest rana: tułów albo odcinek kończyny; kanal — kierunek rany w tej chwili
  _rama(k, out) { if (k.tul) return out.copy(this.qK); return out.setFromUnitVectors(OYY, _g.subVectors(this.x[k.a], this.x[k.b]).normalize()); }
  kanal(k, out) { return out.copy(k.kan).applyQuaternion(this._rama(k, _q3)); }
  // jak daleko od środka kończyny albo tułowia przesunęło się ostrze (1 = wyszło bokiem)
  naBrzegu(k) { this._naHaku(k, _a); _b.subVectors(this.x[k.b], this.x[k.a]); const t = klam(_c.subVectors(_a, this.x[k.a]).dot(_b) / (_b.lengthSq() || 1), 0, 1); return _c.addScaledVector(_b, -t).length() / k.pr; }
  odczep(k) { const i = this.haki.indexOf(k); if (i >= 0) this.haki.splice(i, 1); }
  _naHaku(k, out) { return out.lerpVectors(this.x[k.a], this.x[k.b], k.t).add(_f.copy(k.off).applyQuaternion(this.qK)); }
  _hakuj(k, h2) {
    const wa = (1 - k.t) / this.m[k.a], wb = k.t / this.m[k.b], W = (1 - k.t) * wa + k.t * wb; this._naHaku(k, _a).negate().add(k.T); const mx = k.F * k.sc * h2; _d.set(0, 0, 0);
    if (k.os) { const par = _a.dot(k.os), n = klam(k.lp + par / W, -k.Ftt * k.sc * h2, (k.g >= k.gMax ? Math.max(this.nogi ? 1500 : 0, k.F) : Math.max(k.Ftt, 380)) * k.sc * h2), d = n - k.lp; k.lp = n; k.par = par - d * W; _d.copy(k.os).multiplyScalar(d); _a.addScaledVector(k.os, -par); const l = _a.length(); _a.multiplyScalar(l > LUZ ? 1 - LUZ / l : 0); }
    _e.copy(k.lv).addScaledVector(_a, 0.8 / W).clampLength(0, mx); const g = k.Fg * k.sc * h2; if (_e.y > g) _e.y = g; _d.add(_e).sub(k.lv); k.lv.copy(_e); this.x[k.a].addScaledVector(_d, wa); this.x[k.b].addScaledVector(_d, wb);
  }
  // przed krokiem: tarcie w ranie z tego, jak mocno i jak krzywo broń naciskała na nią przed chwilą
  _tarcie(k, h) {
    _a.copy(k.lv).divideScalar(h * h * k.sc); if (!this.nogi) _a.y -= klam(_a.y, 0, 750); k.N += (_a.length() - k.N) * 0.12; // sam ciężar wiszącego ciała nie klinuje broni
    const c = klam(this.kanal(k, _a).dot(k.os), -1, 1); k.kat = Math.acos(c); if (k.kat > 0.8) { _a.lerp(k.os, Math.min(1, h * 5)).normalize(); k.kan.copy(_a).applyQuaternion(this._rama(k, _q3).invert()); } // przekręcona za mocno poszerza ranę
    k.Ftt = k.prosto ? 45 : k.tnie ? (k.Ft * (0.4 + 0.6 * Math.min(1, k.g / 0.1)) + k.mi * k.N + 800 * Math.max(0, Math.sin(Math.min(k.kat, 1.57)) - 0.34)) * (1 - 0.8 * k.cof) : k.Ft; if (k.tnie && !this.nogi) k.Ftt = Math.min(k.Ftt, Math.max(480, k.Ft)); // z bezwładnego ciała broń da się wyciągnąć także wtedy, gdy obwisło na niej krzywo
  }
  // ostrze ciągnięte w bok mocniej, niż ciało nadąża: tnie i przesuwa się w ciele
  _tnij(k, h) { this._naHaku(k, _a).negate().add(k.T); _a.addScaledVector(k.os, -_a.dot(k.os)); const l = _a.length(); if (l < LUZ + 0.05) return; const s = Math.min(l - LUZ - 0.05, 7 * h * Math.sqrt(k.sc)); _a.multiplyScalar(s / l); k.cieK.copy(_a).normalize(); k.ciete += s; k.off.add(_a.applyQuaternion(_q3.copy(this.qK).invert())); }
  // obraca układ postaci o kąt a, nie ruszając ciała (postawa, do której dążą mięśnie, obraca się więc względem ciała)
  obroc(a) { _q.setFromAxisAngle(_a.set(0, 1, 0), -a); for (const L of [this.x, this.o, this.xp]) for (const p of L) p.applyQuaternion(_q); for (const S of ['L', 'R']) { const f = this.stopa[S]; f.p.applyQuaternion(_q); f.a.applyQuaternion(_q); f.b.applyQuaternion(_q); } for (const k in this.bieg) this.bieg[k].applyQuaternion(_q); for (const k of this.haki) { k.T.applyQuaternion(_q); k.cel.applyQuaternion(_q); if (k.os && !k.tul) k.kan.applyQuaternion(_q); } this.osie(); }
  // trzymany za tułów staje z powrotem na nogi, gdy biodra są dość wysoko
  podnies() { if (this.nogi || this.martwy || this.noga.L > 0.95 || this.noga.R > 0.95 || this.brak[I.sL] || this.brak[I.sR]) return false; const x = this.x, y = (x[bL].y + x[bR].y) / 2 - (this.dno[bL] + this.dno[bR]) / 2; if (y < 0.6 || x[SZ].y - x[BR].y < 0.16) return false; for (const S of ['L', 'R']) { const f = this.stopa[S], q = x[I['s' + S]]; f.p.set(q.x, this.dno[I['s' + S]] + PROM[13], q.z); f.t = 1; } this.nogi = true; this.ton = klam(this.ton, 0.45, this.maxTon); this.tU = 0; this.waga = 1; this.krokow = 0; return true; }
  odrzuc(v, obrot = 0) { const c = this.x[BR]; for (let i = 0; i < NR; i++) { _a.copy(v); if (obrot) _a.addScaledVector(_b.set(-(this.x[i].z - c.z), 0, this.x[i].x - c.x), obrot); this.o[i].addScaledVector(_a, -H); } this.cisza = 0; this.spokoj = false; this.kl = 0; }
  // broń, która utkwiła, trzyma ciało: nie odlatuje od niej z całym pędem ciosu
  hamuj(u) { for (let i = 0; i < NR; i++) this.o[i].lerp(this.x[i], u); }
  // nogi przestają trzymać
  pusc(ton = 0.5) { if (!this.nogi) { this.ton = Math.min(this.ton, ton); return; } this.nogi = false; this.ton = Math.min(this.ton, ton); this.tU = 0; this.t = Math.min(this.t, 0.3); this.cisza = 0; }
  przesun(x, y, z) { for (const L of [this.x, this.o, this.xp]) for (const p of L) { p.x += x; p.y += y; p.z += z; } for (const S of ['L', 'R']) { const f = this.stopa[S]; for (const p of [f.p, f.a, f.b]) { p.x += x; p.y += y; p.z += z; } } for (const k of this.haki) for (const p of [k.T, k.cel]) { p.x += x; p.y += y; p.z += z; } }
  krok(dt) { this.reszta = Math.min(0.06, this.reszta + dt); while (this.reszta >= H) { for (const k of this.haki) k.T.lerp(k.cel, 1 / Math.max(1, Math.floor(this.reszta / H))); this.reszta -= H; for (let i = 0; i < NR; i++) this.xp[i].copy(this.x[i]); this._krok(H); } if (!this.nogi) this.waga = Math.max(0, this.waga - dt * 2.6); }
  _krok(h) {
    const { x, o, m, dno, brak, strop } = this; this.t += h; this.tU += h; this.kl += h; let mx = 0; const gh = G * h * h;
    if (this.martwy) this.ton = Math.max(0, this.ton - h * this.gasnie); else if (this.nogi) this.ton = Math.min(this.maxTon, this.ton + h * 1.25); for (let i = 0; i < NR; i++) this.slab[i] = Math.max(0, this.slab[i] - h * 1.5); if (!this.martwy) for (let s = 0; s < 2; s++) { const S = LR[s]; this.noga[S] = Math.max(brak[STOP[s]] ? 1 : 0, this.noga[S] - h * 0.7); }
    for (let i = 0; i < NR; i++) { _a.subVectors(x[i], o[i]); const v = _a.length(); if (i < 7) mx = Math.max(mx, v / h); _a.multiplyScalar(x[i].y <= dno[i] + PROM[i] + 0.004 ? 0.985 : 0.9985); if (v > 0.1) _a.multiplyScalar(0.1 / v); o[i].copy(x[i]); x[i].add(_a); x[i].y -= gh; }
    this.osie(); if (this.nogi) this._stoj(h); else this._lec(h);
    const nogi = this.nogi, st = this.stopa, haki = this.haki; for (const k of haki) { if (k.os) this._tarcie(k, h); k.lp = 0; k.lv.set(0, 0, 0); } if (!nogi && haki.some((k) => k.os)) this.hamuj(2.5 * h); // bezwładne ciało na broni nie huśta się jak wahadło
    for (let it = 0; it < 7; it++) {
      for (let j = 0; j < WIEZY.length; j++) { const W = WIEZY[j], a = W[0], b = W[1], mn = W[2], mxd = W[3]; const A = x[a], B = x[b], ex = B.x - A.x, ey = B.y - A.y, ez = B.z - A.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6, c = d < mn ? mn : d > mxd ? mxd : d; if (c === d || (brak[a] || brak[b]) && mxd === 9) continue; const wa = 1 / m[a], wb = 1 / m[b], k = W[4] * (d - c) / d / (wa + wb), ka = k * wa, kb = k * wb; A.x += ex * ka; A.y += ey * ka; A.z += ez * ka; B.x -= ex * kb; B.y -= ey * kb; B.z -= ez * kb; }
      for (const k of haki) this._hakuj(k, h * h);
      _c.set(0, 0, 1).applyQuaternion(this.qB); for (let s = 0; s < 2; s++) { const kn = x[KOL[s]], sp = x[STOP[s]]; _a.addVectors(x[BIOD[s]], sp).multiplyScalar(0.5); const g = _d.subVectors(kn, _a).dot(_c); if (g < 0.004) { const k = (0.004 - g) * 0.5; kn.addScaledVector(_c, k); sp.addScaledVector(_c, -k * 0.8); } }
      if (nogi) { if (!brak[I.sL]) x[I.sL].copy(st.L.p); if (!brak[I.sR]) x[I.sR].copy(st.R.p); }
      for (let i = 0; i < NR; i++) if (!brak[i]) { if (x[i].y > strop[i] - PROM[i]) x[i].y = strop[i] - PROM[i]; if (x[i].y < dno[i] + PROM[i]) x[i].y = dno[i] + PROM[i]; }
    }
    // ostrze: czego tarcie nie utrzymało, to się wysunęło (albo weszło głębiej); lina się nie naciąga, jeśli ciało nie nadąża za dłonią
    for (const k of haki) { if (k.os) { const e = k.par, s = e < -0.004 ? e + 0.004 : e > 0.004 ? e - 0.004 : 0; if (s) { const z = Math.min(s, k.gMax - k.g); k.g += z; k.prz -= z; k.T.addScaledVector(k.os, -z); k.cel.addScaledVector(k.os, -z); } if (k.tnie) this._tnij(k, h); } this._naHaku(k, _a).sub(k.T); k.blad = k.os ? _a.addScaledVector(k.os, -_a.dot(k.os)).length() : _a.length(); }
    if (haki.length) { this.kl = 0; this.cisza = 0; this.spokoj = false; }
    if (nogi) { o[I.sL].copy(x[I.sL]); o[I.sR].copy(x[I.sR]); }
    const tn = this.nogi ? 1 : this._ton(); for (let i = 0; i < NR; i++) if (!brak[i] && x[i].y <= dno[i] + PROM[i] + 0.002) { const f = i >= 13 ? 0.45 + 0.4 * tn : i < 7 ? 0.16 : 0.24; o[i].x += (x[i].x - o[i].x) * f; o[i].z += (x[i].z - o[i].z) * f; if (o[i].y > x[i].y) o[i].y = x[i].y + (o[i].y - x[i].y) * 0.14; else o[i].y = x[i].y; }   // podłoga, która podniosła część ciała, nie nadaje jej prędkości w górę
    this.cisza = mx < 0.2 ? this.cisza + h : 0; if (!this.nogi && (this.cisza > 0.4 && this.kl > 0.8 || this.kl > 5)) this.spokoj = true;
  }
  _ton() { return Math.max(0.015, Math.exp(-this.tU * 1.7)) * this.ton; }
  // lecące i leżące ciało: resztka napięcia, ręce szukają podparcia
  _lec(h) {
    const { x, o, brak } = this, ton = this._ton(); _b.addVectors(x[bL], x[bR]).multiplyScalar(0.5); _c.copy(x[SZ]);
    for (let j = 0; j < ODR.length; j++) { const i = ODR[j].i; if (brak[i]) continue; const gora = ODR[j].gora; _a.fromArray(ODR[j].v).applyQuaternion(gora ? this.qK : this.qB).add(gora ? _c : _b).sub(x[i]); const k = Math.min(0.2, (gora ? 7 : 9) * ton * h); x[i].addScaledVector(_a, k); o[i].addScaledVector(_a, k * 0.55); }
    _a.set(0, 0.19, 0.03).applyQuaternion(this.qK).add(_c).sub(x[GL]); const k = 0.02 + 0.1 * ton; x[GL].addScaledVector(_a, k); o[GL].addScaledVector(_a, k * 0.7);
  }
  // stoi: podparcie bioder, kroki ratujące równowagę, mięśnie tułowia i rąk
  _stoj(h) {
    const { x, o, c, brak, stopa, noga } = this, h2 = h * h, ton = this.ton, bio = this.bio.addVectors(x[bL], x[bR]).multiplyScalar(0.5), cb = _b.addVectors(c[bL], c[bR]).multiplyScalar(0.5), vb = this.vb; vb.set(0, 0, 0).add(x[bL]).sub(o[bL]).add(x[bR]).sub(o[bR]).add(x[BR]).sub(o[BR]); vb.multiplyScalar(1 / 3 / h);
    const L = stopa.L, R = stopa.R, mid = this.srodek;
    if (this.trzym) { L.p.copy(c[I.sL]); L.t = 1; R.p.copy(c[I.sR]); R.t = 1; mid.copy(cb); this.wych = 0; }
    else {
      for (let n = 0; n < 2; n++) { const S = LR[n], f = stopa[S]; if (f.t < 1) { f.t = Math.min(1, f.t + h / f.T); const u = f.t, e = u * u * (3 - 2 * u); f.p.lerpVectors(f.a, f.b, e); f.p.y += Math.sin(Math.PI * u) * 0.09; if (u >= 1) { this.krokow++; this.stanal = S; } } else { const g = this.dno[STOP[n]] + c[STOP[n]].y; f.p.y += (Math.max(g, PROM[13]) - f.p.y) * 0.2; } }
      const wL = (R.t < 1 && !R.lekko ? 0.7 : L.t < 1 && !L.lekko ? 0.3 : 0.5) + (noga.R - noga.L) * 0.18, w = klam(wL, 0.08, 0.92); mid.set(0, 0, 0).addScaledVector(L.t < 1 && !L.lekko ? L.b : L.p, w).addScaledVector(R.t < 1 && !R.lekko ? R.b : R.p, 1 - w); mid.x += cb.x - (c[I.sL].x + c[I.sR].x) / 2; mid.z += cb.z - (c[I.sL].z + c[I.sR].z) / 2;
      const ux = bio.x + vb.x / OM - mid.x, uz = bio.z + vb.z / OM - mid.z, od = this.wych = Math.hypot(ux, uz), zas = Math.hypot(bio.x - mid.x, bio.z - mid.z); const ciag = this.haki.length > 0; if (ciag) for (const k of this.haki) if ((k.a >= 11 || k.b >= 11 && k.t > 0.5) && !k.os) if (k.blad > 0.07 || k.T.y - this.dno[k.b] > 0.62) { this.pusc(0.6); return this._lec(h); } // pociągnięty za nogę traci równowagę
      const trz = ciag && this.haki.some((k) => !k.os && k.a < 11 && k.blad < 0.35); // ręka, która go trzyma, podpiera go też w równowadze
      if (od > (trz ? 2.6 : ciag ? 1.7 : 1.15) || zas > (trz ? 1.05 : ciag ? 0.8 : 0.62) || bio.y - this.dno[bL] < (trz ? 0.36 : 0.5) || ton < 0.2 || noga.L > 0.95 && noga.R > 0.95 || (noga.L > 0.99 || noga.R > 0.99) && od > 0.3) { this.pusc(Math.min(0.75, ton + 0.15)); return this._lec(h); }
      if (L.t >= 1 && R.t >= 1) {
        const dx = ux / (od || 1), dz = uz / (od || 1), bok = _d.set(1, 0, 0).applyQuaternion(this.qB).setY(0).normalize(), lat = dx * bok.x + dz * bok.z; let S = null, cel = _e;
        let lekko = false; if (od > (this.ton > 0.9 ? 0.16 : 0.12)) { // podstawia nogę: na bok tę bliższą kierunkowi lotu, w przód i w tył tę, która została z tyłu ruchu
          if (Math.abs(lat) > 0.75 && this.stanal !== (lat > 0 ? 'L' : 'R')) S = lat > 0 ? 'L' : 'R'; else { const a = (L.p.x - bio.x) * dx + (L.p.z - bio.z) * dz, b = (R.p.x - bio.x) * dx + (R.p.z - bio.z) * dz; S = a < b ? 'L' : 'R'; } if (noga[S] < 0.5 && noga[S === 'L' ? 'R' : 'L'] > 0.7) S = S === 'L' ? 'R' : 'L';
          const f = stopa[S], s = S === 'L' ? 1 : -1; f.T = klam(0.25 - od * 0.17, 0.13, 0.24) * (ciag ? 0.8 : 1); const wyp = klam(0.02 + od * 0.2, 0, 0.2); cel.set(bio.x + vb.x * (f.T + 0.12) + dx * wyp + bok.x * s * 0.12, 0, bio.z + vb.z * (f.T + 0.12) + dz * wyp + bok.z * s * 0.12); _f.set(cel.x - bio.x, 0, cel.z - bio.z).clampLength(0, 0.62); cel.x = bio.x + _f.x; cel.z = bio.z + _f.z;
        } else if (ton > 0.6 && Math.hypot(vb.x, vb.z) < 0.4) { let w = 0.085; for (let n = 0; n < 2; n++) { const q = LR[n], f = stopa[q], t = c[STOP[n]], ex = bio.x + t.x - cb.x, ez = bio.z + t.z - cb.z, d = Math.hypot(ex - f.p.x, ez - f.p.z); if (d > w) { w = d; S = q; cel.set(ex, 0, ez); f.T = 0.2; lekko = true; } } }
        this.spokojneNogi = !S; if (S) { const f = stopa[S]; f.t = 0; f.lekko = lekko; f.a.copy(f.p); f.b.set(cel.x, this.dno[IS[S]] + Math.max(PROM[13], c[IS[S]].y), cel.z); }
      } else this.spokojneNogi = false;
    }
    // biodra
    const zas = Math.hypot(bio.x - mid.x, bio.z - mid.z), podp = ton * klam(1.35 - zas * 1.3, 0, 1), leci = L.t < 1 && !L.lekko || R.t < 1 && !R.lekko, ug = this.ug += (Math.min(0.3, 0.1 * klam(this.wych * 1.6, 0, 1) + 0.24 * Math.max(noga.L, noga.R) + 0.1 * (1 - ton)) - this.ug) * 0.08, ciagn = this.haki.length ? 0.4 : 1, kb = this.trzym ? 160 : (leci ? 14 : 44) * ciagn, tb = this.trzym ? 20 : ciagn * ((leci ? 5.5 : 12) + Math.min(9, Math.max(0, this.krokow - 3) * 2.2)), dn = (this.dno[I.sL] + this.dno[I.sR]) / 2, yb = cb.y + dn - ug;
    const cg = ciagn < 1 ? 70 : 0, lx = cg * klam(x[SZ].x - bio.x - c[SZ].x + cb.x, -0.4, 0.4), lz = cg * klam(x[SZ].z - bio.z - c[SZ].z + cb.z, -0.4, 0.4); // biodra idą pod ciągnięty tułów
    const ax = (kb * (mid.x - bio.x) - tb * vb.x + lx) * ton * h2, az = (kb * (mid.z - bio.z) - tb * vb.z + lz) * ton * h2, vy = vb.y, ay = klam(240 * (yb - bio.y) - 24 * vy, -30, 60) * podp * h2; x[bL].x += ax; x[bL].y += ay; x[bL].z += az; x[bR].x += ax; x[bR].y += ay; x[bR].z += az; const unos = G * h2 * podp; for (let i = 0; i < NR; i++) if (i !== I.sL && i !== I.sR) x[i].y += unos;
    // skręt bioder wraca do postawy
    for (let n = 0; n < 2; n++) { const i = BIOD[n]; _a.subVectors(c[i], cb).add(bio).sub(x[i]); x[i].addScaledVector(_a, Math.min(0.1, 160 * h2 * ton)); }
    // tułów, głowa, ręce
    const strach = this.trzym ? 0 : klam((this.wych - 0.1) * 2.6, 0, 1) * ton, bx = this.wych > 0.01 ? (bio.x + vb.x / OM - mid.x) / this.wych : 0, bz = this.wych > 0.01 ? (bio.z + vb.z / OM - mid.z) / this.wych : 0; const bol = this.bol; if (bol) { bol.t -= h; if (bol.t <= 0) this.bol = null; }
    for (let j = 0; j < MIESNIE.length; j++) {
      const M = MIESNIE[j], i = M[0]; if (brak[i]) continue; const r = M[1], s = ton * (1 - 0.85 * this.slab[i]); if (r < 0) _a.subVectors(c[i], cb).add(bio); else _a.subVectors(c[i], c[r]).add(x[r]); let k = M[2], t = M[3];
      if (j > 4 && strach > 0) { const b = i === I.lL || i === I.dL ? 1 : -1, d = i === I.dL || i === I.dR ? 1 : 0.5; _d.set(b, 0, 0).applyQuaternion(this.qK); _a.addScaledVector(_d, 0.24 * strach * d); _a.y += 0.12 * strach * d; _a.x -= bx * 0.2 * strach * d; _a.z -= bz * 0.2 * strach * d; }
      if (bol && bol.t > 0 && i === bol.r) { _d.copy(bol.lok).applyQuaternion(this.qK).add(x[bol.i]); _a.lerp(_d, Math.min(1, bol.t * 3) * 0.9); k = 170; }
      const vx = (x[i].x - o[i].x) / h, vyy = (x[i].y - o[i].y) / h, vz = (x[i].z - o[i].z) / h; x[i].x += klam(k * (_a.x - x[i].x) - t * (vx - vb.x), -70, 70) * s * h2; x[i].y += klam(k * (_a.y - x[i].y) - t * (vyy - vb.y), -70, 70) * s * h2; x[i].z += klam(k * (_a.z - x[i].z) - t * (vz - vb.z), -70, 70) * s * h2;
    }
    for (let n = 0; n < 2; n++) { const S = LR[n], b = BIOD[n], k = KOL[n], s = STOP[n], p = PALC[n]; if (!brak[k] && !brak[s]) { _a.addVectors(c[b], c[s]).multiplyScalar(-0.5).add(c[k]).addScaledVector(_d.addVectors(x[b], x[s]), 0.5).sub(x[k]); x[k].addScaledVector(_a, 0.05 * ton); o[k].addScaledVector(_a, 0.03 * ton); } if (!brak[p]) { _a.subVectors(c[p], c[s]).add(stopa[S].p).sub(x[p]); x[p].addScaledVector(_a, 0.4); o[p].addScaledVector(_a, 0.4); } }
  }
  // ręka łapie się za zranione miejsce; i: punkt ciała, r: która dłoń ('L' | 'R')
  zlapSie(i, r, t = 1.1) { if (this.brak[I['d' + r]]) return; this.bol = { i, r: I['d' + r], t, lok: V(r === 'L' ? 0.04 : -0.04, i === GL ? 0 : -0.02, 0.13) }; }
  // kilka wybuchów czy kopniaków naraz nie może wystrzelić ciała pod sufit ani przez ścianę: limit prędkości całego ciała (w bok 7,5 m/s, w górę 3,2 m/s)
  _ogranicz() {
    const { x, o, m } = this; let M = 0; _a.set(0, 0, 0); for (let i = 0; i < NR; i++) if (!this.brak[i]) { M += m[i]; _a.addScaledVector(x[i], m[i]).addScaledVector(o[i], -m[i]); }
    _a.divideScalar(M * H); const h = Math.hypot(_a.x, _a.z), k = h > 7.5 ? 1 - 7.5 / h : 0, dy = Math.max(0, _a.y - 3.2); if (!k && !dy) return;
    for (let i = 0; i < NR; i++) { o[i].x += _a.x * k * H; o[i].y += dy * H; o[i].z += _a.z * k * H; }
  }
  // ciało nie wchodzi w kogoś, kto stoi w punkcie c (układ postaci) i zajmuje walec o promieniu r
  odsun(c, r) { let m = 0; for (let i = 0; i < 7; i++) { const x = this.x[i], dx = x.x - c.x, dz = x.z - c.z, d = Math.hypot(dx, dz), q = r + PROM[i] - d; if (q <= 0 || x.y > c.y + 1.75 || x.y < c.y) continue; const s = Math.min(q, 0.05) / (d || 1); for (const L of [this.x, this.o, this.xp]) { L[i].x += dx * s; L[i].z += dz * s; } m = Math.max(m, q); } return m; }
  // zderzenia ze ścianami i wysokość podłogi pod każdą częścią ciała; raz na klatkę. Zwraca siłę uderzenia o ścianę (m/s)
  swiat(T, g, sk, dt = 1 / 72) {
    this._ogranicz();
    let moc = 0; const q = g.quaternion, qi = _q.copy(q).invert(), { x, o, dno } = this;
    // Podłoga pod częścią ciała to tylko to, na czym ta część już prawie leży (stopy stojącego biorą jeszcze zwykły stopień). Dawniej
    // każdy blat do 35 cm nad ręką czy biodrem stawał się podłogą i jednym szarpnięciem wyrzucał całe ciało w górę — aż przez sufit.
    // Gdy podłoga jednak „urośnie” (ciało wsunęło się bokiem na próg), podnosi je powoli; spód klocka nad głową jest stropem.
    const strop = this.strop, gy = g.position.y, wz = 1.2 * dt / sk;
    for (let i = 0; i < NR; i++) {
      _a.copy(x[i]).multiplyScalar(sk).applyQuaternion(q).add(g.position); const st = this.nogi && i >= 13; T.pion(_a.x, _a.y, _a.z, st ? 0.35 : 0.14, _pn);
      let d = _pn[0] < -40 ? 0 : (_pn[0] - gy) / sk; if (!st && d > dno[i] + 0.02 && x[i].y < d + PROM[i] - 0.02) d = Math.min(d, Math.max(dno[i], x[i].y - PROM[i]) + wz);
      dno[i] = d; strop[i] = _pn[1] > 40 ? 99 : (_pn[1] - gy) / sk;
    }
    // Ściany. Szybka część ciała najpierw sprawdza tor od poprzedniej klatki (cienką ścianę dało się dawniej przelecieć w jedną klatkę
    // i ciało lądowało w sąsiedniej sali albo poza budynkiem), potem zwykłe wypchnięcie — razem z brzegiem mapy, który kiedyś przepadał.
    const pw = this.pw, ciag = this.pwOk; this.pwOk = true;
    for (let n = 0; n < SCIANY.length; n++) {
      const i = SCIANY[n], p0 = pw[i]; if (this.brak[i] || this.nogi && (i === I.sL || i === I.sR)) { p0.x = NaN; continue; } _a.copy(x[i]).multiplyScalar(sk).applyQuaternion(q).add(g.position);
      if (ciag && p0.x === p0.x) { const d2 = _a.distanceToSquared(p0); if (d2 > 0.0009 && d2 < 1.5 && !T.widac(p0, _a)) { _c.subVectors(p0, _a).applyQuaternion(qi).divideScalar(sk); x[i].add(_c); this.xp[i].add(_c); o[i].copy(x[i]); const vn = Math.min(9, Math.sqrt(d2) / Math.max(dt, 1e-3)); if (i < 7 && vn > moc) { moc = vn; this.uderzyl = i; } _a.copy(p0); } }
      p0.copy(_a); _w.x = _a.x; _w.z = _a.z; _w.y = _a.y - 0.42; T.wypchnij(_w, PROM[i] + 0.01, 0.44); _b.set(_w.x - _a.x, 0, _w.z - _a.z); const l = _b.length(); if (l < 1e-4 || l > 0.6) continue; p0.x = _w.x; p0.z = _w.z;
      _c.copy(_b).divideScalar(l).applyQuaternion(qi); _d.subVectors(x[i], o[i]); const vn = -_d.dot(_c) / H; x[i].addScaledVector(_c, l / sk); this.xp[i].addScaledVector(_c, l / sk); if (vn > 0) { o[i].copy(x[i]).sub(_d.addScaledVector(_c, vn * H * 1.15).multiplyScalar(0.8)); if (i < 7 && vn > moc) { moc = vn; this.uderzyl = i; } } else o[i].copy(x[i]).sub(_d);
    }
    return moc;
  }
  poza(out) {
    const u = this.reszta / H, X = this.x; for (let i = 0; i < NR; i++) this.xi[i].lerpVectors(this.xp[i], X[i], u); this.x = this.xi; super.poza(out); this.x = X; const W = Upadek.W;
    if (this.waga > 0) { for (const n of JOINT_NAMES) { if (this.waga < 1) W[n].multiply(_q2.identity().slerp(this.dq[n], this.waga)); else W[n].multiply(this.dq[n]); } for (let i = 0; i < JOINT_NAMES.length; i++) { const n = JOINT_NAMES[i], p = PARENT[n]; if (KONIEC[i]) out.rot[n].identity(); else out.rot[n].copy(p ? _q.copy(W[p]).invert().multiply(W[n]) : W[n]); } }
    this.osie(); return out;
  }
}
