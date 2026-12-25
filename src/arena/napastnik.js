import * as THREE from 'three';
import { Zbir, RUCHY } from './zbir.js';
import { celeRuchu, noweCele } from '../character/walka.js';
import { CHWYT, PALCE } from './cialo.js';


// Przeciwnik w trybie „Jeden na wszystkich”: Zbir, który umie trzymać broń z mapy — bić nią, celować i strzelać, gubić ją i podnosić nową.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), klam = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
export const NAD = V(0.012, -0.045, 0.065);       // nadgarstek względem chwytu trzymanej rzeczy
// kto przychodzi do klubu; kurtka: kolor czarnego ubrania
export const LUDZIE = {
  oprych: { nazwa: 'Oprych', skin: 'cywil', styl: 'zbir', hp: 52, sila: 0.8, tempo: 1, twardy: 1, skala: 1, kolor: [1, 0.96, 0.92], kurtka: [0.13, 0.012, 0.016] },
  osilek: { nazwa: 'Osiłek', skin: 'cywil', styl: 'bokser', hp: 135, sila: 1.2, tempo: 0.85, twardy: 2.1, skala: 1.15, kolor: [1, 0.92, 0.86], kurtka: [0.06, 0.05, 0.035] },
  ochroniarz: { nazwa: 'Ochroniarz', skin: 'cywil', styl: 'kopacz', hp: 74, sila: 0.95, tempo: 1.05, twardy: 1.2, skala: 1.03, kolor: [1, 1, 1] },
  miecznik: { nazwa: 'Miecznik', skin: 'cywil', styl: 'kopacz', hp: 88, sila: 1, tempo: 1.25, twardy: 1.3, skala: 1, kolor: [1, 0.95, 0.9], kurtka: [0.02, 0.05, 0.12] },
  najemnik: { nazwa: 'Najemnik', skin: 'zolnierz', styl: 'bokser', hp: 95, sila: 1, tempo: 1.05, twardy: 1.4, skala: 1.02, kolor: [1, 1, 1] },
  baron: { nazwa: 'Baron', skin: 'cywil', styl: 'szef', hp: 420, sila: 1.2, tempo: 1.2, twardy: 2.7, skala: 1.1, kolor: [1, 0.96, 0.92], kurtka: [0.62, 0.58, 0.5], szef: true, zapas: ['pistolet', 'katana', 'siekiera'] },
};
const CB = { dluga: [[['ciecie_bok'], 0.7, 1.6, 3], [['ciecie_gora'], 0.8, 1.65, 3], [['ciecie_lewe'], 0.7, 1.6, 2], [['ciecie_bok', 'ciecie_lewe'], 0.7, 1.55, 2], [['kop_m'], 0.8, 1.4, 1]], krotka: [[['ciecie_bok'], 0.6, 1.25, 3], [['pchniecie_m'], 0.7, 1.4, 3], [['ciecie_gora'], 0.6, 1.3, 2], [['ciecie_lewe', 'pchniecie_m'], 0.6, 1.2, 1.5]] };
const SERIE = { pistolet: { n: 2, co: 0.36, rozrzut: 0.03 }, pm: { n: 7, co: 0.085, rozrzut: 0.05 }, strzelba: { n: 1, co: 0.8, rozrzut: 0.075, srut: 7 } };
const LUZ = { L: [0.23, -0.52, 0.03], R: [-0.23, -0.52, 0.04], Le: [0.4, -0.3, -1], Re: [-0.4, -0.3, -1], c: [0.03, -0.05, 0], hr: [0, -0.05, 0], g: [0.02, 0, 0] };
export class Napastnik extends Zbir {
  constructor(scena, S, na, rz) { super(scena, S, na); this.rz = rz; this.mt = noweCele(); this.bb = V(0.12, 0.9, 0.4); this.bron = null; this.cel01 = 0; this.luz = 0; this.qB = new THREE.Quaternion(); }
  wejdz(R, p, yaw, mnoz, typ = null, czujny = true) { super.wejdz(R, p, yaw, mnoz); this.odloz(); this.czujny = czujny; this.luz = czujny ? 0 : 1; this.cel01 = 0; this.celT = 0; this.seria = 0; this.cdS = rnd(0.3, 1.2); this.cdP = rnd(0.5, 2); this.oslep = 0; this.trzymany = false; this.pocisk = 0; this.zapasy = (R.zapas || []).slice(); if (typ) this.dajBron(typ); }
  zejdz() { super.zejdz(); this.odloz(); this.trzymany = false; }
  dajBron(typ) { const e = this.rz.nowa(typ); if (e) this.wezBron(e); }
  wezBron(e) { this.odloz(); this.rz.wez(e, this); this.bron = e; const R = e.R; this.palceP = R.palna ? PALCE.pistolet : PALCE.chwyt; if (R.palna) { this.ciosy = null; this.zasieg = 0; } else { this.ciosy = R.dl > 0.4 || R.duze ? CB.dluga : CB.krotka; this.zasieg = 1.02 + Math.min(0.45, R.dl * 0.42); } }
  // oddaje broń (rozbrojenie); zwraca rzecz albo null
  odloz() { const e = this.bron; this.bron = null; this.palceP = this.palceL = null; this.ciosy = null; this.zasieg = 0; this.cel01 = 0; this.seria = 0; this.celT = 0; this.celuje = false; if (e && e.kto === this && e.stan === 'reka') { this.rz.pusc(e, V(), V(), null, 0); } return e; }
  upusc(k, sila = 1) { const e = this.bron; if (!e) return null; this.odloz(); this.rz.pusc(e, _a.copy(k).multiplyScalar(-1.2 - Math.random()).add(_b.set(rnd(-1, 1), 2.2 + Math.random() * 1.4, rnd(-1, 1))), _c.set(rnd(-9, 9), rnd(-5, 5), rnd(-9, 9)), null, 0); void sila; return e; }
  get strzelec() { return !!this.bron?.R.palna && this.bron.am > 0; }
  // punkt na trzymanej broni (0 = dłoń, 1 = koniec)
  naBroni(u, out = V()) { const e = this.bron; return this.rz.punkt(e, e.R.dl * u, out); }
  _garda(out) {
    super._garda(out); const e = this.bron; if (e && this.luz < 1) {
      if (e.R.palna) { const w = this.cel01, dl = e.typ !== 'pistolet', T = dl ? { R: [-0.13, -0.16, 0.2], L: [0.03, -0.09, 0.5], Re: [-1, -0.9, -0.2], Le: [0.7, -1, 0.1], c: [0.1, -0.62, 0] } : { R: [-0.03, -0.06, 0.58], L: [0.05, -0.1, 0.52], Re: [-0.7, -1, 0], Le: [0.7, -1, 0], c: [0.08, -0.12, 0] }, N = { R: [-0.2, -0.36, 0.26], L: dl ? [0.02, -0.34, 0.42] : [0.14, -0.32, 0.26], Re: [-0.9, -1, -0.3], Le: [0.8, -1, 0], c: [0.12, -0.35, 0] }; for (const k in T) for (let i = 0; i < 3; i++) out[k][i] = N[k][i] + (T[k][i] - N[k][i]) * w; out.Rt[0] = 1.55; out.Lt[0] = dl ? 2.5 : 1.6; }
      else { celeRuchu('garda_m', this.czas % 1, this.mt); const m = this.mt; for (const k of ['R', 'Re', 'Rt', 'L', 'Le', 'Lt', 'b']) for (let i = 0; i < m[k].length; i++) out[k][i] = m[k][i]; if (e.R.duze) { out.R[1] += 0.1; out.L[0] = 0.05; out.L[2] = 0.36; } }
    }
    const l = this.luz; if (l > 0.01) { for (const k in LUZ) for (let i = 0; i < 3; i++) out[k][i] += (LUZ[k][i] - out[k][i]) * l; out.h[1] += 0.035 * l; out.kR[0] *= 1 - l; out.fR[4] *= 1 - 0.6 * l; if (e && !e.R.palna) { out.b[0] += (-0.1 - out.b[0]) * l; out.b[1] += (-0.7 - out.b[1]) * l; out.b[2] += (0.7 - out.b[2]) * l; } }
    return out;
  }
  zbudz() { if (this.czujny) return; this.czujny = true; this.cd = rnd(0.4, 1.3); this.cdS = rnd(0.5, 1.4); }
  mysl(dt, G) {
    if (this.trzymany) return; const p = this.grupa.position, C = G.cel, T = this.S.teren; this.luz += ((this.czujny ? 0 : 1) - this.luz) * Math.min(1, dt * 7); this.oslep = Math.max(0, this.oslep - dt);
    if (!this.czujny) { this.odl = Math.hypot(C.p.x - p.x, C.p.z - p.z); this._idz(0, 0, dt, T); return; } if (this.oslep > 0 && this.stan === 'garda') { this.zeton = false; this.cel01 *= 0.9; this.celT = 0; this._idz(Math.sin(this.czas * 2) * 0.5, Math.cos(this.czas * 1.3) * 0.5, dt, T); return; }
    // bez broni: bierze coś, co leży pod ręką, albo (szef) sięga po następną sztukę
    this.cdP -= dt; if (!this.bron && this.stan === 'garda' && this.cdP <= 0 && C.zyje) { this.cdP = 0.7; if (this.zapasy.length) { this.dajBron(this.zapasy.shift()); G.dobyl?.(this); } else { const e = G.podNoge(this); if (e) { this.wezBron(e); this.cdP = 4; G.dobyl?.(this); } } }
    // rzuca tym, co ma, gdy gracz jest dalej
    if (this.bron && !this.strzelec && this.stan === 'garda' && this.cdP <= 0 && C.zyje) { this.cdP = rnd(0.8, 1.6); const d = Math.hypot(C.p.x - p.x, C.p.z - p.z); if (d > 2.4 && d < 7 && !this.R.szef && (this.bron.R.palna || Math.random() < (this.bron.R.kruche ? 0.3 : 0.12)) && this._widzi(C, T)) { this.zagraj('rzut'); this.rzuca = true; } }
    if (this.rzuca) { if (this.stan !== 'ruch' || this.ruch !== 'rzut' || !this.bron) this.rzuca = false; else if (this.t > 0.5) { this.rzuca = false; const e = this.bron; this.odloz(); G.rzut(this, e); } }
    if (this.strzelec) this._strzelec(dt, G, C, T, p); else { this.cel01 = Math.max(0, this.cel01 - dt * 4); super.mysl(dt, G); }
  }
  _widzi(C, T) { const p = this.grupa.position; return T.widac(_a.set(p.x, p.y + 1.4, p.z), _b.set(C.oko.x, C.oko.y - 0.15, C.oko.z)); }
  _strzelec(dt, G, C, T, p) {
    const e = this.bron, D = SERIE[e.typ], g = this.grupa, dx = C.p.x - p.x, dz = C.p.z - p.z, d = Math.hypot(dx, dz) || 0.01; this.odl = d; this.cd -= dt; this.cdS -= dt; this.nW = (this.nW || 0) - dt; if (this.nW <= 0) { this.nW = 0.18; this.widze = this._widzi(C, T); }
    if (!this.stoi) { this.celT = 0; this.seria = 0; this.cel01 = 0; this.celuje = false; this._idz(0, 0, dt, T); return; }
    // blisko: uderza ręką, w której trzyma broń, albo kopie
    if (d < 1.35 && this.cd <= 0 && this.stan === 'garda' && C.zyje && this.widze) { this.zagrajSerie(Math.random() < 0.5 ? ['kop_przod'] : ['sierpowy']); this.cd = rnd(1.1, 2) / G.trud.tempo; this.celT = 0; }
    if (this.stan === 'garda' || !/zatocz|traf/.test(this.ruch || '')) { const kat = this.chod > 0.3 && this.biegK > 0.4 && !this.celuje ? Math.atan2(this.v.x, this.v.z) : Math.atan2(dx, dz) + (e.typ === 'pistolet' ? 0 : 0.1); g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); g.rotation.x = g.rotation.z = 0; g.rotation.y += wrap(kat - g.rotation.y) * Math.min(1, dt * 8); }
    let wx = 0, wz = 0, sz = 0; const moze = this.stan === 'garda' && this.widze && C.zyje && d < 12;
    if (this.celuje) { // celuje: błysk na lufie ostrzega, potem seria
      if (!moze) { this.celuje = false; this.celT = 0; } else { this.celT += dt; if (this.celT > G.trud.celuj) { this.seria -= dt; if (this.seria <= 0) { if (this.strz-- > 0 && e.am > 0) { e.am--; this.seria = D.co; G.strzal(this, D); } else { this.celuje = false; this.celT = 0; this.cdS = rnd(1.1, 2.3) / G.trud.tempo; this.bok = Math.random() < 0.5 ? -1 : 1; } } } }
    } else if (moze && this.cdS <= 0 && G.zetonS(this)) { this.celuje = true; this.celT = 0; this.strz = D.n; this.seria = 0; }
    if (!this.celuje && this.stan === 'garda') { if (!this.widze || d > 8.5) { [wx, wz] = this._kier(dx, dz, d, dt, T, C); sz = 3.2; } else if (d < 2.6) { wx = -dx / d; wz = -dz / d; sz = 1.9; } else { const b = this.bok || 1; wx = -dz / d * b; wz = dx / d * b; sz = 0.9; if (Math.random() < dt * 0.4) this.bok = -b; } }
    this.cel01 += ((this.celuje || moze && d < 6 ? 1 : 0) - this.cel01) * Math.min(1, dt * 9); for (const o of G.zbiry) { if (o === this || !o.czynny || !o.stoi) continue; const ex = p.x - o.grupa.position.x, ez = p.z - o.grupa.position.z, l = Math.hypot(ex, ez) || 0.01; if (l < 0.95) { p.x += ex / l * (0.95 - l) * Math.min(1, dt * 5); p.z += ez / l * (0.95 - l) * Math.min(1, dt * 5); } }
    this._idz(wx * sz, wz * sz, dt, T);
  }
  get zamachS() { return this.celuje ? klam(this.celT / 0.4, 0, 1) : 0; }
  // ustawia broń w dłoni i dłoń na broni — tuż przed rysowaniem
  _trzymaj(dt, G) {
    const e = this.bron; if (!e || !this.st.RightHand) return; const g = this.grupa, R = e.R, r = this.ruch && RUCHY[this.ruch];
    if (R.palna) { const w = this.cel01, k = _x.set(0.05, -0.75, 0.75); if (w > 0.01 && G) { this.staw('RightHand', _a); _b.copy(G.cel.oko).setY(G.cel.oko.y - 0.22).sub(_a).normalize().applyQuaternion(_q.copy(g.quaternion).invert()); k.lerp(_b, w); } k.normalize(); _z.copy(k).negate(); _y.set(0, 1, 0).addScaledVector(k, -k.y).normalize(); _x.crossVectors(_y, _z).normalize(); _q2.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
    else { const b = r?.grupa === 'bron' || this.stan === 'garda' ? _a.fromArray(this.cele.b) : _a.set(0.12, 0.9, 0.4); if (this.ruch === 'rzut') _a.set(0, 1, this.t < 0.4 ? -0.8 : 0.9); this.bb.lerp(b.normalize(), Math.min(1, dt * 26)); _y.copy(this.bb).normalize(); const p = Math.abs(_y.z); _b.set(this.ruch === 'ciecie_bok' ? p : this.ruch === 'ciecie_lewe' ? -p : 0, /bok|lewe/.test(this.ruch || '') ? 0 : -p, 1 - p + 0.05); _z.copy(_b).addScaledVector(_y, -_b.dot(_y)).normalize().negate(); _x.crossVectors(_y, _z).normalize(); _q2.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
    this.qB.copy(_q2); _q.copy(g.quaternion).multiply(_q2); this.staw('RightHand', _a).sub(_b.copy(NAD).applyQuaternion(_q)); this.rz.chwyt(e, _a, _q);
    if (this.stoi) { const n = this.poza.rot.RightHand; n.copy(_q.copy(this.st.RightForeArm.q).invert()).multiply(_q2).multiply(CHWYT.R); }
  }
  rysuj(dt, G) { if (!this.czynny) return; this._trzymaj(dt, G); super.rysuj(dt); }
}

