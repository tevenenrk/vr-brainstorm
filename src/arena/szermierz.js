import * as THREE from 'three';
import { Napastnik, NAD } from './napastnik.js';
import { RUCHY } from './zbir.js';
import { noweCele, KOSTKA } from '../character/walka.js';
import { CHWYT, PALCE } from './cialo.js';
import { Klinga } from './klinga.js';
import { Miecz } from './bron-miecze.js';
import { Szermierka, Nogi, reka, liniaZaslony, V, Q, klam, wrap, rnd } from './szermierka.js';

// Przeciwnik w pojedynku. Nie zna wyniku z góry: widzi klingę gracza, z opóźnieniem ocenia, dokąd leci, i próbuje podstawić pod nią swoją.
// Uderza w miejsce, którego gracz akurat nie zasłania. Ranny słabnie: krwawi, kuleje, opuszcza zranioną rękę, gubi broń, a na końcu może się poddać.
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _q2 = Q(), OY = V(0, 1, 0), BAZA = noweCele(), sm = (u) => { u = klam(u, 0, 1); return u * u * (3 - 2 * u); };
export const NADL = V(-NAD.x, NAD.y, NAD.z), CHWYT_L = CHWYT.Lp.clone().multiply(Q().setFromAxisAngle(OY, -0.35));
// ataki: dokąd leci klinga (rad, oczami atakującego: 0 w dół, + w jego lewo), w co celuje, od jakiej umiejętności, waga
const ATAKI = [
  [0.75, ['Neck', 'LeftArm', 'Head'], 0, 3], [-0.75, ['Neck', 'RightArm', 'Head'], 0, 2.4], [0.05, ['Head'], 0, 1.6], [1.5, ['Spine1', 'LeftArm'], 0.15, 1.8], [-1.5, ['Spine1', 'RightForeArm'], 0.25, 1.8],
  [1.15, ['LeftUpLeg', 'LeftLeg'], 0.3, 1.2], [-1.15, ['RightUpLeg', 'RightLeg'], 0.4, 1.1], [2.4, ['LeftForeArm', 'Spine1'], 0.5, 0.8], [-2.4, ['RightForeArm', 'Spine1'], 0.55, 0.8], ['p', ['Spine2', 'Spine1'], 0.2, 2], ['p', ['Head', 'Neck'], 0.45, 1.2],
];
// um — umiejętność 0–1, agr — zaczepność, sp — spokój (jak długo czeka), odw — odwaga; och — co ma na sobie
export const SZERMIERZE = {
  giermek: { nazwa: 'Giermek', skin: 'cywil', hp: 80, sila: 0.8, tempo: 0.86, skala: 0.97, kolor: [1, 0.94, 0.86], kurtka: [0.16, 0.1, 0.045], wyg: { wlos: [0.34, 0.2, 0.075], cera: [1.02, 0.94, 0.88], broda: 0, kosz: [0.5, 0.46, 0.38], spod: [0.12, 0.09, 0.05], tun: [0.05, 0.1, 0.17, 1] }, miecz: 'rycerski', um: 0.12, agr: 0.55, odw: 0.35, och: { tulow: 'plotno', '*': 'plotno', glowa: 'brak', szyja: 'brak' }, op: 'Uczy się od wiosny. Szeroko się zamachuje i późno zasłania.' },
  rozbojnik: { nazwa: 'Rozbójnik', skin: 'cywil', hp: 95, sila: 0.95, tempo: 1, skala: 1.04, kolor: [0.92, 0.84, 0.78], kurtka: [0.05, 0.075, 0.035], wyg: { wlos: [0.035, 0.017, 0.009], cera: [0.86, 0.8, 0.74], broda: 0.95, kosz: [0.28, 0.16, 0.08], spod: [0.05, 0.036, 0.024], tun: [0.085, 0.1, 0.05, 2] }, miecz: 'szabla', um: 0.34, agr: 1, odw: 0.55, och: { tulow: 'przeszywanica', '*': 'plotno', glowa: 'brak', szyja: 'brak' }, op: 'Napastliwy, lubi serie cięć z biegu.' },
  zbrojny: { nazwa: 'Zbrojny', skin: 'rycerz_bez_helmu', hp: 110, sila: 1.05, tempo: 0.95, skala: 1.02, kolor: [1.35, 1.25, 1.12], miecz: 'dlugi', um: 0.5, agr: 0.75, odw: 0.7, och: { tulow: 'plyta', ramie: 'kolczuga', przedr: 'plyta', udo: 'kolczuga', gol: 'plyta', glowa: 'brak', szyja: 'plotno' }, op: 'Pancerz na piersi zatrzyma cięcie. Głowę ma odkrytą.' },
  mistrz: { nazwa: 'Mistrz fechtunku', skin: 'cywil', hp: 100, sila: 1, tempo: 1.18, skala: 1, kolor: [1, 0.95, 0.9], kurtka: [0.09, 0.008, 0.014], wyg: { wlos: [0.22, 0.21, 0.2], cera: [1.02, 0.94, 0.88], broda: 0.6, kosz: [0.55, 0.52, 0.46], spod: [0.03, 0.03, 0.034], tun: [0.2, 0.018, 0.026, 2] }, miecz: 'krzywy', um: 0.8, agr: 0.8, odw: 0.85, och: { '*': 'plotno', glowa: 'brak', szyja: 'brak' }, op: 'Czeka na Twój błąd i odpowiada, zanim wrócisz do zasłony.' },
  czarny: { nazwa: 'Czarny Rycerz', skin: 'rycerz_z_peleryna', hp: 135, sila: 1.3, tempo: 0.98, skala: 1.1, kolor: [1.25, 1.25, 1.3], miecz: 'ciezki', um: 0.72, agr: 0.95, odw: 1, och: { '*': 'plyta', szyja: 'kolczuga', ramie: 'plyta' }, op: 'Cały w płytach. Szukaj szczelin: szyja, pachy, wizura. Albo ogłusz go ciosami w hełm.' },
  upior: { nazwa: 'Upiór z lochu', skin: 'kostucha', hp: 120, sila: 1.15, tempo: 1.22, skala: 1.08, kolor: [1, 1, 1.05], miecz: 'dlugi', um: 0.95, agr: 1.1, odw: 1, och: { '*': 'przeszywanica', glowa: 'plotno', szyja: 'brak' }, op: 'Nikt nie wie, ile pojedynków stoczył. Nie popełnia dużych błędów.' },
  manekin: { nazwa: 'Manekin', skin: 'manekin', hp: 100000, sila: 1, tempo: 1, skala: 1, kolor: [1, 1, 1], miecz: 'dlugi', um: 0.4, agr: 0.4, odw: 1, och: { '*': 'brak' }, drewno: true, op: 'Drewniany partner do ćwiczeń.' },
};
export const ochrona = (R, st, szcz) => { const o = R.och[st] || R.och['*'] || 'brak'; return szcz && o === 'plyta' ? 'kolczuga' : o; };
// szczeliny zbroi: przy stawach, pod pachą, u nasady szyi i w wizurze
export const szczelina = (n, t, przod) => (n === 'Head' ? t < 0.45 && przod : n === 'Spine2' ? t > 0.8 : /Arm|Leg/.test(n) ? t < 0.13 || t > 0.9 : n === 'Neck');

// Odcinki ciała, o które zaczepia klinga; z: ma staw(n, out) i skala
const CZ = [['Spine2', 'Neck', 0.15], ['Hips', 'Spine2', 0.15], ['Neck', 'Head', 0.062], ['Head', 'HeadTop_End', 0.095], ['LeftArm', 'LeftForeArm', 0.056], ['LeftForeArm', 'LeftHand', 0.045], ['RightArm', 'RightForeArm', 0.056], ['RightForeArm', 'RightHand', 0.045], ['LeftUpLeg', 'LeftLeg', 0.085], ['LeftLeg', 'LeftFoot', 0.06], ['RightUpLeg', 'RightLeg', 0.085], ['RightLeg', 'RightFoot', 0.06]];
export class Kapsuly {
  constructor() { this.K = CZ.map(([n, m, r]) => ({ n, m, r0: r, r, a: V(), b: V(), v: V(), o: V(), nowe: true })); this.wsz = this.K; }
  // bez — odcięte części; dt — do prędkości
  odswiez(staw, skala, dt, bez = null) { this.K = bez && Object.keys(bez).length ? this.wsz.filter((c) => !brakuje(bez, c.n)) : this.wsz; for (const c of this.K) { staw(c.n, c.a); staw(c.m, c.b); if (c.n === 'Head') c.a.y -= 0.0; c.r = c.r0 * skala; _a.addVectors(c.a, c.b).multiplyScalar(0.5); if (c.nowe || !(dt > 0)) c.v.set(0, 0, 0); else c.v.lerp(_b.subVectors(_a, c.o).divideScalar(dt).clampLength(0, 8), 0.6); c.o.copy(_a); c.nowe = false; } }
  srodek(n, out) { const c = this.wsz.find((x) => x.n === n) || this.wsz[1]; return out.addVectors(c.a, c.b).multiplyScalar(0.5); }
}
const brakuje = (b, n) => (b.glowa && n === 'Head') || (b.ramL && /^Left(Fore)?Arm/.test(n)) || (b.ramR && /^Right(Fore)?Arm/.test(n)) || (b.przedL && n === 'LeftForeArm') || (b.przedR && n === 'RightForeArm') || (b.udoL && /^Left(Up)?Leg/.test(n)) || (b.udoR && /^Right(Up)?Leg/.test(n)) || (b.golL && n === 'LeftLeg') || (b.golR && n === 'RightLeg');

// dokąd leci klinga K w ciągu najbliższej chwili: kiedy i gdzie przejdzie przez ciało stojące w p (promień r, wzrost h). null — nie grozi
const TR = { t: 0, p: V(), v: V(), k: V() };
export function zagrozenie(K, p, h = 1.8, r = 0.3, doT = 0.4) {
  if (!K?.trzym) return null; const w = K.w.length(), sz = K.vPkt(K.b, _a).length(); if (sz < 3.2) return null; const os = w > 1e-4 ? _b.copy(K.w).divideScalar(w) : _b.set(0, 1, 0);
  for (let t = 0.02; t <= doT; t += 0.026) { const kat = Math.min(2.7, w * t); _q.setFromAxisAngle(os, kat); for (const y of [1, 0.8, 0.55]) { _c.set(0, K.D.dl * y - K.sc, 0).applyQuaternion(K.q).applyQuaternion(_q); _d.copy(_c); _c.add(K.c).addScaledVector(K.v, Math.min(t, 0.2)); const dx = _c.x - p.x, dz = _c.z - p.z, dy = _c.y - p.y; if (dy < 0.12 || dy > h || Math.hypot(dx, dz) > r) continue; TR.t = t; TR.p.copy(_c); TR.k.set(0, 1, 0).applyQuaternion(K.q).applyQuaternion(_q); TR.v.copy(K.w).cross(_d).add(K.v); if (TR.v.lengthSq() < 4) return null; TR.v.normalize(); return TR; } }
  return null;
}

export class Szermierz extends Napastnik {
  constructor(scena, S, na) { super(scena, S, na, null); this.mie = new Miecz(scena, S.renderer); this.K = new Klinga(this.mie.ustaw('dlugi')); this.sz = new Szermierka(); this.nogi = new Nogi((s, d) => { if (d > 0.12) this.na('krok', d); }); this.kap = new Kapsuly(); this.odr = { x: 0, z: 0, vx: 0, vz: 0 }; this.mie.widoczny = false; this.lok = V(); this.lin = { m: V(), X: V(), e: V() }; this.kon = V(); }
  wejdz(R, p, yaw, mnoz = 1) {
    super.wejdz({ styl: 'zbir', twardy: 1, ...R }, p, yaw, mnoz, null, true); this.D = this.mie.ustaw(R.miecz); this.mie.widoczny = true; this.K.nowa(this.D); this.K.trzym = true; this.K.w0 = null; this.sz.dl = this.D.dl / R.skala; this.sz.oburacz = this.D.L2 !== null; this.sz.reset(R.um > 0.3 && this.sz.oburacz ? 'gora' : 'srodek'); this.bron = { R: { palna: false, dl: 1 }, miecz: true }; this.palceP = this.palceL = PALCE.chwyt; this.luz = 0;
    this.nogi.przod = 'L'; this.nogi.hx = this.nogi.hz = 0; this.nogi.wy = undefined; this.nogi.ustaw(this.grupa.position, yaw, R.skala); this.krew = 1; this.rany_ = 0; this.rR = 0; this.rL = 0; this.kond = 1; this.cdA = rnd(1.2, 2.2); this.plan = null; this.obr = null; this.tG = 0; this.poddany = false; this.pT = 0; this.bokT = 0; this.bokK = 1; this.odsk = 0; this.podnosi = 0; this.zwT = 0; this.odr.x = this.odr.z = this.odr.vx = this.odr.vz = 0; this.wezT = 0; this.zmG = 1.5; this.zasiegM = (0.5 + 0.74 * this.sz.dl) * R.skala + 0.1; this.kopT = 0; this.ostrz = 0; this.zmysl = 1; this.czekaK = 0; this.kap.wsz.forEach((c) => { c.nowe = true; }); this.uderzen = 0;
    this._garda(this.cele); this.update(0); this._doReki();
  }
  // miecz od razu w dłoni, bez rozbiegu
  _doReki() { const o = this.sz.cel; this._swiat(o.g, _a); _q.copy(this.grupa.quaternion).multiply(o.q); this.K.ustaw(_a, _q); }
  _swiat(p, out) { return out.copy(p).multiplyScalar(this.skala).applyQuaternion(this.grupa.quaternion).add(this.grupa.position); }
  _uklad(p, out) { return out.copy(p).sub(this.grupa.position).applyQuaternion(_q2.copy(this.grupa.quaternion).invert()).divideScalar(this.skala); }
  odloz() { return null; } dajBron() {} wezBron() {}
  zejdz() { super.zejdz(); this.mie.widoczny = false; }
  // miecz wypada z dłoni
  upusc(k = null, sila = 1) { if (!this.K.trzym) return null; this.K.pusc(); if (k) { this.K.v.addScaledVector(k, 1.2 * sila).add(_a.set(rnd(-0.5, 0.5), rnd(0.6, 1.8), rnd(-0.5, 0.5))); this.K.w.add(_a.set(rnd(-5, 5), rnd(-3, 3), rnd(-5, 5))); } this.palceP = this.palceL = PALCE.luzno; this.bron = null; this.na('upuscil', this); return this.K; }
  get uzbrojony() { return this.K.trzym && !this.bezR; }
  get slaby() { return this.R.drewno || this.hp <= 0 ? 0 : klam(Math.max((0.5 - this.hp / this.hpM) / 0.45, (0.72 - this.krew) / 0.4), 0, 1); }
  // ile siły ma w rękach (rany, zmęczenie, utrata krwi)
  get moc() { return this.R.sila * (1 - 0.6 * this.rR) * (1 - (this.D.L2 !== null ? 0.35 : 0.05) * this.rL) * (0.72 + 0.28 * this.kond) * (1 - 0.35 * this.slaby); }
  // ---------- ciało ----------
  _garda(out) {
    for (const k in BAZA) for (let i = 0; i < BAZA[k].length; i++) out[k][i] = BAZA[k][i]; const dt = this.dtK || 0, g = this.grupa, N = this.nogi, sl = this.slaby, S = this.sz, cel = S.cel, b = this._bb ??= {}; Object.assign(b, cel.b);
    // odpór: siła, z jaką klinga napiera na dłonie, przechyla cały tułów
    const o = this.odr, F = _a.copy(this.K.Fs).negate().applyQuaternion(_q.copy(g.quaternion).invert()), a = klam(this.K.trzym ? 1 : 0, 0, 1), h = Math.min(dt, 0.03); o.vx += (klam(F.x * 0.03 * a, -5, 5) - o.x * 170 - o.vx * 17) * h; o.vz += (klam(F.z * 0.03 * a, -5, 5) - o.z * 170 - o.vz * 17) * h; o.x += o.vx * h; o.z += o.vz * h;
    b.hx += o.x * 1.2; b.hz += o.z * 1.6; b.cp += o.z * 1.6; b.cr -= o.x * 1.4; b.cp += 0.2 * sl + 0.02 * Math.sin(this.czas * (3 + 3 * sl)) * (1 + 2 * (1 - this.kond)); b.hd += 0.035 * sl + 0.012 * (1 - this.kond); b.cr += this.kuleje * 0.05 * Math.sin(this.czas * 5);
    if (this.stan === 'chwieje') N.ustaw(g.position, g.rotation.y, this.skala); N.cele(out, g.position, g.rotation.y, this.skala, b, dt); const C = this.patrz; out.g[0] = klam((C ? C.p : 0) + 0.03 + 0.1 * sl, -0.5, 0.6); out.g[1] = klam((C ? C.y : 0), -0.9, 0.9); out.g[2] = -b.cr * 0.3;
    const ny = this.st.Neck ? _b.copy(this.st.Neck.p) : _b.set(0, 1.4, 0); if (this.K.trzym) { const w = _a.copy(NAD).applyQuaternion(cel.q).add(cel.g).sub(ny); out.R[0] = w.x; out.R[1] = w.y; out.R[2] = w.z; } else { out.R[0] = -0.24; out.R[1] = -0.38; out.R[2] = 0.16; }
    if (this.K.trzym && this._lewaTrzyma()) { const w = _a.copy(NADL).applyQuaternion(cel.q).add(_c.set(0, this.D.L2 / this.skala, 0).applyQuaternion(cel.q)).add(cel.g).sub(ny); out.L[0] = w.x; out.L[1] = w.y; out.L[2] = w.z; }
    else { const m = 0.02 * Math.sin(this.czas * 1.7); out.L[0] = 0.24; out.L[1] = -0.3 + m; out.L[2] = 0.04 + b.cy * -0.12; out.Le[0] = 0.9; out.Le[1] = -0.3; out.Le[2] = -0.7; if (this.rL > 0.4 || sl > 0.6) { out.L[0] = 0.12; out.L[1] = -0.37; out.L[2] = 0.16; } }
    this._lokcie(cel.g.y); out.Re[0] = this.lok.x; out.Re[1] = this.lok.y; out.Re[2] = this.lok.z; out.Rt[0] = 1.5; out.Lt[0] = 1.5;
    if (this.poddany) this._kleka(out, sm(this.pT / 1.1)); if (this.podnosi > 0) { const u = Math.sin(Math.PI * klam(1 - this.podnosi / 0.8, 0, 1)); out.h[1] -= 0.34 * u; out.c[0] += 0.6 * u; out.hr[0] += 0.3 * u; out.R[1] -= 0.3 * u; out.R[2] += 0.25 * u; }
    return out;
  }
  _lokcie(y) { const u = klam((y - 1.2) / 0.35, 0, 1); this.lok.set(-0.75 - 0.35 * u, -1 + 0.55 * u, -0.1 + 0.2 * u); }
  _lewaTrzyma() { return this.D.L2 !== null && !this.bez.ramL && !this.bez.przedL && this.rL < 0.75 && !this.puszczaL; }
  // uklęknął z rękami w górze
  _kleka(c, u) { const m = (o, L) => { for (let i = 0; i < L.length; i++) o[i] += (L[i] - o[i]) * u; }, d = Math.sin(this.czas * 9) * 0.008; m(c.h, [0, 0.5, -0.04]); m(c.hr, [0.02, 0, 0]); m(c.c, [0.16 + d, 0, 0]); m(c.g, [0.32, 0, 0]); m(c.fL, [0.14, KOSTKA, 0.3, 0, 0.05]); m(c.fR, [-0.13, 0.11, -0.38, 1.15, 0]); m(c.kL, [0.1, 0.3, 1]); m(c.kR, [-0.15, -0.6, 1]); m(c.L, [0.27, 0.1 + d, 0.2]); m(c.R, [-0.27, 0.1 - d, 0.2]); m(c.Le, [0.9, -1, 0]); m(c.Re, [-0.9, -1, 0]); m(c.Lt, [-0.9]); m(c.Rt, [-0.9]); }
  poddaj() { if (this.poddany || this.hp <= 0) return; this.poddany = true; this.pT = 0; this.plan = null; this.obr = null; this.sz.koniec(); this.puszczaL = true; if (this.K.trzym) this.upusc(_a.set(0, 0, 1).applyQuaternion(this.grupa.quaternion), 0.5); this.na('poddal', this); }
  _dosc() { super._dosc(); this.nogi.zStawow(this); this.sz.koniec(0.35); this.cdA = Math.max(this.cdA, rnd(0.25, 0.7)); this.obr = null; }
  _idz(vx, vz, dt, T) { const p0x = this.v.x, p0z = this.v.z; void p0x; void p0z; const w = (1 - 0.55 * this.kuleje) * (1 - 0.25 * this.slaby); const v = this.v, p = this.grupa.position, k = Math.min(1, dt * 8); if (this.stan !== 'garda') { v.set(0, 0, 0); this.chod = this.biegK = 0; return; } v.x += (vx * w - v.x) * k; v.z += (vz * w - v.z) * k; const x0 = p.x, z0 = p.z; T.rusz(p, v.x * dt, v.z * dt, 0.28, 1.7); T.wypchnij(p, 0.28, 1.7); const y = T.podloga(p.x, p.y, p.z, 0.15); p.y += (y - p.y) * Math.min(1, dt * 14); this.podloga = y; this.chod = this.biegK = 0; if (dt > 0) { _a.set((p.x - x0) / dt, 0, (p.z - z0) / dt); this.nogi.krok(dt, p, this.grupa.rotation.y, _a, this.skala); } }
  krok(dt, G) { this.dtK = dt; const s0 = this.stan, id = this.ruch; this.sz.krok(dt, 1); super.krok(dt, G); if (s0 === 'ruch' && this.stan === 'garda') this.nogi.zStawow(this); void id; this.kap.odswiez((n, o) => this.staw(n, o), this.skala, dt, this.bez); }
  // dokąd mięśnie prowadzą miecz w tej klatce
  celMiecza(dt) {
    const K = this.K; if (!K.trzym) return; const o = this.sz.cel, g = this.grupa; if (this.stan === 'garda' || this.stan === 'ruch') {
      // nie dalej, niż sięgają ręce
      _b.copy(o.g); if (this.st.RightArm) for (let i = 0; i < 2; i++) { _a.copy(NAD).applyQuaternion(o.q).add(_b).sub(this.st.RightArm.p); let l = _a.length(); if (l > 0.55) _b.addScaledVector(_a, (0.55 - l) / l); if (this._lewaTrzyma()) { _a.copy(NADL).add(_c.set(0, this.D.L2 / this.skala, 0)).applyQuaternion(o.q).add(_b).sub(this.st.LeftArm.p); l = _a.length(); if (l > 0.55) _b.addScaledVector(_a, (0.55 - l) / l); } }
      this._swiat(_b, _a); _q.copy(g.quaternion).multiply(o.q); K.cel(_a, _q, dt); this.sF = (this.D.L2 !== null ? 290 : 210) * this.moc; this.sT = (this.D.L2 !== null ? 36 : 22) * this.moc; this.sf = 9.5;
    } else { // ciało się chwieje albo pada: miecz idzie za dłonią
      this.staw('RightHand', _a); _q.copy(g.quaternion).multiply(o.q); if (this.stan !== 'chwieje') _q.copy(K.q); _a.sub(_c.copy(NAD).multiplyScalar(this.skala).applyQuaternion(_q)); K.cel(_a, _q, dt); this.sF = 170; this.sT = this.stan === 'chwieje' ? 14 : 3; this.sf = 8;
    }
  }
  // dłonie na rękojeści tam, gdzie miecz naprawdę jest
  _trzymaj() {
    if (!this.st.RightArm || !this.K.trzym || this.bezR) return; const K = this.K, st = this.st, rot = this.poza.rot, sk = this.skala; K.chwyt(_a); this._uklad(_a, _d); _q2.copy(this.grupa.quaternion).invert().multiply(K.q); const qm = this._qm ??= Q(); qm.copy(_q2); this._lokcie(_d.y);
    _a.copy(NAD).applyQuaternion(qm).add(_d); const br = reka(st, rot, 'Right', _a, _q.copy(qm).multiply(CHWYT.R).clone(), this.lok); if (this._lewaTrzyma() && !this.upadek.bol && this.stan !== 'spada' && this.stan !== 'lezy') { _a.set(0, this.D.L2 / sk, 0).add(NADL).applyQuaternion(qm).add(_d); reka(st, rot, 'Left', _a, _q.copy(qm).multiply(CHWYT_L).clone(), _b.set(-this.lok.x, this.lok.y, this.lok.z)); }
    // ręka krótsza niż droga do miecza: miecz podchodzi do dłoni
    this.brakR = br; if (br > 0.004) { _a.copy(NAD).applyQuaternion(qm).add(_d); _b.copy(st.RightHand.p).sub(_a).multiplyScalar(sk).applyQuaternion(this.grupa.quaternion); this.K.c.add(_b); this.K.odcinki(); }
  }
  rysuj(dt, G) { if (!this.czynny) return; this.kol ??= [1, 1, 1]; super.rysuj(dt, G); this.mie.rysuj(this.K, this.S, this.kol); }

  // ---------- głowa ----------
  mysl(dt, G) {
    const g = this.grupa, p = g.position, T = this.S.teren, C = G.cel, dx = C.p.x - p.x, dz = C.p.z - p.z, d = this.odl = Math.hypot(dx, dz) || 0.01, S = this.sz, R = this.R, um = klam(R.um * (G.trud?.um ?? 1), 0, 1); this.um = um; g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); const doG = Math.atan2(dx, dz);
    this.patrz = { y: klam(wrap(doG - g.rotation.y), -1, 1), p: Math.atan2(p.y + 1.6 * this.skala - (C.oko?.y ?? 1.6), Math.max(0.6, d)) }; if (this.hp <= 0) { this._idz(0, 0, dt, T); return; }
    this.kond = Math.min(1, this.kond + dt * (S.a ? 0.012 : 0.055)); S.oddech = 1 + 1.6 * (1 - this.kond) + this.slaby; S.drz = this.rR * 0.6 + this.slaby * 0.4; this.cdA -= dt; this.bokT -= dt; this.zmG -= dt; this.odsk -= dt; this.kopT -= dt; this.wezT -= dt; if (this.podnosi > 0) { this.podnosi -= dt; if (this.podnosi < 0.4 && !this.K.trzym) { this.K.wez(); this.bron = { R: { palna: false, dl: 1 } }; this.palceP = this.palceL = PALCE.chwyt; this.sz.reset('dol'); this.sz.ustawGarde('srodek', 0.6); this.na('podniosl', this); } }
    if (this.stan === 'garda') { const q = S.faza === 'cios' ? 2.2 : S.faza === 'zamach' ? 5 : 6.5; g.rotation.set(0, g.rotation.y + klam(wrap(doG - g.rotation.y), -q * dt, q * dt), 0); }
    if (this.poddany) { this.pT += dt; this._idz(0, 0, dt, T); return; } if (this.stan !== 'garda') { this.plan = null; this.obr = null; if (S.a && S.a.typ !== 'zaslona') S.koniec(0.4); this._idz(0, 0, dt, T); return; }
    const ux = dx / d, uz = dz / d; let vx = 0, vz = 0; const ku = (v) => { vx += ux * v; vz += uz * v; }, bok = (v) => { vx += uz * v; vz -= ux * v; };
    if (!this.uzbrojony) { this._bezBroni(dt, G, d, ku, bok); this._idz(vx, vz, dt, T); return; }
    // ---- obrona: czy klinga gracza leci w moją stronę? Decyzja dopiero po czasie reakcji
    const cw = G.cwicz, zg = G.miecz && C.zyje !== false && cw !== 'stoi' ? zagrozenie(G.miecz, p, 1.85 * this.skala, 0.3 * this.skala + 0.04, 0.42) : null; // zamach widać: klinga cofnięta za ręce zapowiada cios i skraca reakcję
    if (G.miecz && d < 3 && G.miecz.os(_a).x * -ux - _a.z * uz < 0.15 && (G.miecz.w.lengthSq() > 4 || this.ostrz > 0)) this.ostrz = 0.32; else this.ostrz = (this.ostrz || 0) - dt; if (zg) { if (this.tG <= 0) { const sz = cw === 'broni' ? 0.96 : (0.4 + 0.58 * um + (this.ostrz > 0 ? 0.08 : 0)) * (S.faza === 'cios' ? 0.12 : S.faza === 'zamach' ? 0.35 + 0.4 * um : S.faza === 'po' ? 0.6 : 1) * (0.5 + 0.5 * this.kond) * (this.zmysl ?? 1); this.brn = Math.random() < sz; this.blad = (1 - um) * 0.14 + 0.02; this.bl = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]; this.reakcja = Math.max(0.03, (cw === 'broni' ? 0.08 : 0.21 - 0.15 * um) * rnd(0.8, 1.25) * (this.ostrz > 0 ? 1 - 0.55 * um : 1)); } this.tG += dt; this.tGo = 0.12; } else if ((this.tGo -= dt) <= 0) this.tG = 0;
    if (zg && this.brn && this.tG > this.reakcja) {
      const cel = this._uklad(zg.p, _e), nz = _q2.copy(g.quaternion).invert(), v = _c.copy(zg.v).applyQuaternion(nz), k = _d.copy(zg.k).applyQuaternion(nz); cel.x += this.bl[0] * this.blad; cel.y += this.bl[1] * this.blad; const naS = this.K.os(_a).applyQuaternion(nz); // miecz widziany z mojej strony
      // pchnięcie albo zapas odległości: zejście z linii; w pozostałych przypadkach zasłona
      if (!this.obr) this.obr = { typ: zg.t > 0.1 && (d > 1.75 && Math.random() < 0.3 + 0.3 * um || cel.y < 0.62 && Math.random() < 0.7) && cw !== 'broni' ? 'unik' : 'zaslona', t: 0 };
      if (this.obr.typ === 'unik') { this.odsk = 0.32; } const L = liniaZaslony(cel, v, k, naS, this.lin); L.m.x += this.bl[2] * this.blad * 0.8; L.m.normalize(); S.zaslon(L.X, L.m, L.e, { T: klam(0.16 - 0.08 * um, 0.075, 0.16) / R.tempo, trwa: 0.32 }); this.plan = null;
    } else if (!zg && this.obr) { this.obr.t += dt; if (this.obr.t > 0.3) this.obr = null; }
    // ---- własny atak
    const pl = this.plan; if (pl) { const f = S.faza; if (!f) { this.plan = null; } else {
      this._cel(pl.staw, G, _e, f === 'zamach' || f === 'cios' ? S.doUderzenia : 0); if (f === 'zamach' || f === 'cios' && S.doUderzenia > 0.05) S.celuj(_e, f === 'zamach' ? Math.min(1, dt * 14) : Math.min(1, dt * 7));
      if (f !== 'po') { const br = d - (pl.kat === 'p' ? this.zasiegM + 0.16 : this.zasiegM) + (/Leg/.test(pl.staw) ? 0.1 : 0), t = Math.max(0.1, S.doUderzenia), cz = f === 'zamach' ? klam((S.a.t / S.a.tz - 0.25) / 0.4, 0, 1) : 1; ku(klam(br / t, -1.1, 2.9) * cz); if (!pl.szedl && br > 0.2 && cz > 0) { pl.szedl = true; if (pl.kat !== 'p') this.nogi.przod = pl.kat > 0 ? 'R' : 'L'; } }
      // zwód: w ostatniej chwili zamach zmienia się w cięcie z innej strony
      if (pl.zwod && f === 'zamach' && S.a.t > S.a.tz * 0.82) { const n = pl.zwod; pl.zwod = null; this._zacznij(n, G, 0.6); }
    } } else if (this.odsk > 0) ku(-2.3);
    else if (!S.a || S.a.typ === 'zaslona' && !zg) {
      // po udanej zasłonie: natychmiastowa odpowiedź
      if (this.odpT > 0) { this.odpT -= dt; if (this.odpT <= 0 && cw !== 'broni' && d < this.zasiegM + 0.75) { const A = this._wybierz(G, d, 0.8); if (A) this._zacznij(A, G, 0.62); } }
      else this._chodz(dt, G, d, ku, bok, um);
    }
    // zwarcie klinga w klingę: przepycha się, a po chwili odskakuje albo kopie
    if (G.zwarcie > 0.22 && d < 1.7) { ku(d > 0.95 ? 0.7 : 0); if (G.zwarcie > 0.55 && this.kopT <= 0) { this.kopT = rnd(2.5, 5); if (um > 0.25 && d < 1.45 && Math.random() < 0.6 && cw !== 'broni') { this.plan = null; this.zagraj('kop_przod'); this.kopie = true; } else { this.odsk = 0.34; S.koniec(0.25); this.plan = null; } } }
    // za ciasno na miecz: kopie albo odskakuje
    else if (d < 1.12 && cw !== 'stoi' && !G.spokoj && this.kopT <= 0 && this.kuleje < 0.4 && S.faza !== 'cios' && Math.random() < dt * (0.7 + 1.6 * um)) { this.kopT = rnd(3, 6); this.plan = null; if (cw !== 'broni' && Math.random() < 0.45 + 0.35 * um) { S.koniec(0.2); this.zagraj(d < 0.86 ? 'kolano' : 'kop_przod'); this.kopie = true; } else { this.odsk = 0.34; S.koniec(0.25); } }
    if (d < 0.98) ku(-3.4 * klam((0.98 - d) / 0.24, 0, 1)); const vl = Math.hypot(vx, vz), mx = 3; if (vl > mx) { vx *= mx / vl; vz *= mx / vl; } this._idz(vx, vz, dt, T);
  }
  // trzymanie odległości, krążenie, zmiany gardy i decyzja o ataku
  _chodz(dt, G, d, ku, bok, um) {
    const S = this.sz, R = this.R, cw = G.cwicz, C = G.cel, mia = this.miara = Math.max(this.zasiegM + 0.62, (G.zasieg || 1.4) + 0.5) + 0.12 * Math.sin(this.czas * 0.7); if (d > 5) { ku(2.1); } else ku(klam((d - mia) * 2.4, -1.7, 1.5)); if (this.bokT <= 0) { this.bokT = rnd(0.9, 2.8); this.bokK = Math.random() < 0.42 ? 0 : Math.random() < 0.5 ? 1 : -1; } if (d < 4) bok(this.bokK * (0.4 + 0.25 * R.tempo) * (1 - 0.6 * this.slaby)); if (this.nogi.przod === 'R' && !S.a && this.nogi.S.L.t >= 1 && this.nogi.S.R.t >= 1 && Math.random() < dt * 1.5) this.nogi.przod = 'L';
    if (cw === 'stoi') { return; } if (this.zmG <= 0 && !S.a) { this.zmG = rnd(1.6, 4.5) / (0.6 + um); const L = !S.oburacz ? ['srodek', 'gora', 'srodek', 'dol'] : um < 0.3 ? ['srodek', 'gora'] : ['srodek', 'gora', 'wol', 'lewa', 'dol', 'ogon']; S.ustawGarde(L[Math.random() * L.length | 0], rnd(0.35, 0.55)); }
    if (cw === 'broni' || C.zyje === false || G.spokoj) return; if (this.cdA > 0 || d > mia + 0.7) return;
    // okazja: gracz właśnie chybił albo opuścił miecz
    const A = this._wybierz(G, d, um); if (!A) { this.cdA = 0.2; return; } const uf = G.miecz ? G.miecz.vPkt(G.miecz.b, _a).length() : 0; if (uf > 7 && Math.random() < 0.6) { this.cdA = 0.12; return; }
    this._zacznij(A, G, cw === 'atakuje' ? 1.7 : 1); if (um > 0.42 && A.kat !== 'p' && Math.random() < (um - 0.3) * 0.6 && !cw) this.plan.zwod = this._wybierz(G, d, um, -Math.sign(A.kat || 1)); this.ser = Math.random() < 0.25 + 0.4 * um ? 1 + (Math.random() * (1 + 2 * um) | 0) : 0; if (cw) this.ser = 0;
  }
  // wybór cięcia: im lepszy szermierz, tym częściej bije tam, gdzie klinga gracza nie zasłania
  _wybierz(G, d, um, strona = 0) {
    let s = 0; const L = this._L ??= []; L.length = 0; for (const A of ATAKI) { if (A[2] > this.R.um + 0.05 || strona && (A[0] === 'p' || Math.sign(A[0]) !== strona)) continue; const st = A[1][Math.random() * A[1].length | 0]; let w = A[3]; if (this.D.L2 === null && A[0] === 'p') w *= 1.3; if (G.miecz) { this._cel(st, G, _e, 0); this._swiat(_e, _a); const r = A[0] === 'p' ? _b.set(0, 0, -0.3) : _b.set(-Math.sin(A[0]), Math.cos(A[0]), -0.6).multiplyScalar(0.3); r.applyQuaternion(this.grupa.quaternion).add(_a); const o = odl(r, G.miecz.a, G.miecz.b); w *= 1 + um * 4 * (klam((o - 0.12) / 0.45, 0, 1) - 0.5) * 1.6; } if (w <= 0.05) w = 0.05; L.push([w, A[0], st]); s += w; }
    s *= Math.random(); for (const x of L) { s -= x[0]; if (s <= 0) return { kat: x[1], staw: x[2] }; } return null;
  }
  _zacznij(A, G, szyb = 1) {
    const S = this.sz, um = this.um, k = szyb / this.R.tempo * (1 + 0.3 * (1 - this.kond) + 0.25 * this.slaby) * (G.trud?.zamach ?? 1), ci = Math.sqrt(this.D.I / 0.112) * 0.5 + 0.5; this._cel(A.staw, G, _e, 0.4); this.kond = Math.max(0, this.kond - 0.075 * ci); this.plan = { kat: A.kat, staw: A.staw, szedl: false };
    const a = A.kat === 'p' ? S.pchnij(_e, { tz: (0.4 - 0.16 * um) * k, tc: 0.2 / Math.sqrt(this.R.tempo), tp: 0.34 }) : S.tnij(A.kat + rnd(-0.18, 0.18), _e, { tz: (0.52 - 0.2 * um) * k * ci, tc: (0.29 - 0.03 * um) * ci / Math.sqrt(this.R.tempo), tp: 0.4 - 0.1 * um, sila: 0.9 }); a.dalej = null; this.cdA = rnd(0.7, 1.9) * (1.35 - 0.55 * this.R.agr) * (1.25 - 0.4 * um) * (G.trud?.przerwa ?? 1); this.uderzen++; this.na('zamach', a); return a;
  }
  // punkt na ciele gracza w moim układzie, z poprawką na to, gdzie oboje będziemy w chwili trafienia
  _cel(staw, G, out, t) { G.punkt(staw, _a); _a.addScaledVector(G.cel.v, t * 0.6).addScaledVector(this.v, -t); return this._uklad(_a, out); }
  // zderzenie kling; v — siła (m/s), moja — czy to moje cięcie zostało zatrzymane, zas — moja zasłona
  zderzenie(v, G) {
    const S = this.sz, a = S.a; if (!a) return; if (a.typ === 'zaslona') { if (v > 2.5) { a.t = Math.min(a.t, a.T + 0.05); this.kond = Math.max(0, this.kond - v * 0.004); if (!(this.odpT > 0)) this.odpT = Math.random() < 0.2 + 0.7 * this.um ? rnd(0.09, 0.2) + (1 - this.um) * 0.16 : 0; } return; }
    if (S.faza === 'cios' || S.faza === 'po') { if (v < 2) return; this._uklad(this.K.chwyt(_a), _b); _q.copy(this.grupa.quaternion).invert().multiply(this.K.q); const n = S.odbij(_b, _q, 0.1), um = this.um; const s0 = this.plan?.kat; this.plan = null; if (n && this.ser > 0) { this.ser--; n.dalej = () => { if (this.stan !== 'garda' || this.odl > this.zasiegM + 0.6) return S.koniec(); const A = this._wybierz(G, this.odl, um, typeof s0 === 'number' && s0 ? -Math.sign(s0) : 0) || this._wybierz(G, this.odl, um); if (A) this._zacznij(A, G, 0.72); else S.koniec(); }; } else if (Math.random() < 0.5) this.odsk = 0.25; }
  }
  // klinga ugrzęzła w ciele albo doszła celu
  dosiegl() { const S = this.sz; if (S.faza === 'cios' && S.a.typ === 'pchniecie') { S.a.t = S.a.tz + S.a.tc; } }
  _bezBroni(dt, G, d, ku, bok) {
    const K = this.K, p = this.grupa.position, C = G.cel, m = Math.hypot(K.c.x - p.x, K.c.z - p.z), mg = Math.hypot(K.c.x - C.p.x, K.c.z - C.p.z); if (this.podnosi > 0) return; const zle = this.bezR || this.rR > 0.85 || this.slaby > 0.75; if (zle || this.wezT < -7) { if (d < 3.2 || zle) this.poddaj(); return; }
    if (K.spi && m < 0.75) { this.podnosi = 0.8; return; } if (mg < 0.9 && d < 2.2) { ku(-1.6); bok(this.bokK * 0.6); if (this.wezT < -2.5 && Math.random() < dt * (1.1 - this.R.odw)) this.poddaj(); } else { const ex = (K.c.x - p.x) / (m || 1), ez = (K.c.z - p.z) / (m || 1), ux = (C.p.x - p.x) / d, uz = (C.p.z - p.z) / d; ku((ex * ux + ez * uz) * 2.2); bok((ex * uz - ez * ux) * 2.2); }
  }
}
const odl = (p, a, b) => { _c.subVectors(b, a); const t = klam(_d.subVectors(p, a).dot(_c) / (_c.lengthSq() || 1), 0, 1); return _d.copy(a).addScaledVector(_c, t).distanceTo(p); };
void RUCHY;
