import * as THREE from 'three';
import { Zbir, RUCHY } from './zbir.js';
import { celeRuchu, noweCele, mieszajCele, pozaZCelow, pozycjeStawow } from '../character/walka.js';
import { newPose } from '../character/motion.js';
import { I } from '../character/upadek.js';
import { Bezwlad } from './bezwlad.js';
import { CHWYT, PALCE } from './cialo.js';


// Przeciwnik w trybie „Jeden na wszystkich”: Zbir, który umie trzymać broń z mapy — bić nią, celować i strzelać, gubić ją i podnosić nową.
// Trafiony nie odgrywa gotowej animacji: przechodzi w stan „chwieje”, w którym całe ciało liczy fizyka (bezwlad.js).
const PKT = { Head: 'glowa', Neck: 'szyja', Spine2: 'szyja', Spine1: 'br', Spine: 'br', Hips: 'br', LeftArm: 'rL', RightArm: 'rR', LeftForeArm: 'lL', RightForeArm: 'lR', LeftHand: 'dL', RightHand: 'dR', LeftUpLeg: 'bL', RightUpLeg: 'bR', LeftLeg: 'kL', RightLeg: 'kR', LeftFoot: 'sL', RightFoot: 'sR' };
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
  constructor(scena, S, na, rz) { super(scena, S, na); this.upadek = new Bezwlad(); this.stC = {}; this.pozaC = newPose(); this.celC = noweCele(); this.bez = {}; this.kuleje = 0; this.krwawi = 0; this.lezyT = 14; this.rz = rz; this.mt = noweCele(); this.bb = V(0.12, 0.9, 0.4); this.bron = null; this.cel01 = 0; this.luz = 0; this.qB = new THREE.Quaternion(); this.pz = { c: [0, 0, 0], g: [0, 0, 0], h: 0, rece: 0, brz: 0, rL: 0, rR: 0, t: 0 }; }
  wejdz(R, p, yaw, mnoz, typ = null, czujny = true) { this.przedWejsciem?.(); super.wejdz(R, p, yaw, mnoz); this.upadek.calosc(); this.pedy = 0; this.pedT = -1; this.bez = {}; this.kuleje = this.krwawi = 0; this.ustap = false; this.odloz(); this.czujny = czujny; this.luz = czujny ? 0 : 1; this.cel01 = 0; this.celT = 0; this.seria = 0; this.cdS = rnd(0.3, 1.2); this.cdP = rnd(0.5, 2); this.oslep = 0; this.trzymany = false; this.odst = 0.72; this.pocisk = 0; this.waha = 0; this.idzie = null; this.barwaG = null; this.krzyk = 0; this.pz.t = 0; this.stop = 0; this.kopia = 0; this.zapasy = (R.zapas || []).slice(); if (typ) this.dajBron(typ); else this.cdP = rnd(0.05, 0.6); }
  zejdz() { super.zejdz(); this.odloz(); this.trzymany = false; }
  get stoi() { return this.stan === 'garda' || this.stan === 'ruch' || this.stan === 'chwieje'; }
  // chwilę po mocnym trafieniu: nie obroni się i nie oddaje
  get oszolom() { return this.stan === 'chwieje' && this.ogl > 0.15; }
  // od tej chwili ciało liczy fizyka, z prędkością, jaką miało; stoi: nogi dalej próbują utrzymać równowagę
  _fizyka(stoi = true) {
    const u = this.upadek; if (this.stan === 'chwieje' && u.nogi) { if (!stoi) { u.pusc(0.6); this._pada(); } return; } if (this.stan === 'spada' || this.stan === 'lezy') { u.spokoj = false; this.stan = 'spada'; return; }
    const v = _x.copy(this.v).applyQuaternion(_q.copy(this.grupa.quaternion).invert()).divideScalar(this.skala); u.start(this.st, this.dtP > 0 ? this.stP : null, this.dtP || 1 / 60, v, stoi && this.stan !== 'wstaje'); this.v.set(0, 0, 0); this.kolejka.length = 0; this.ruch = null; this.rzuca = false; this.mieszP = 1; this.t = 0; this.ogl = 0; this.zaslona = false;
    if (u.nogi) this.stan = 'chwieje'; else this._pada();
  }
  _pada() { this.t = 0; this.stan = 'spada'; this.ruch = null; this.lezy = 0; this.grzmot = false; }
  // popchnięcie bez obrażeń (odebranie broni, odbity cios, podmuch): k — kierunek w świecie
  zatocz(k, moc = 1) { if (!this.stoi) return; this._fizyka(true); const u = this.upadek, d = _y.copy(k).setY(0).normalize().applyQuaternion(_q.copy(this.grupa.quaternion).invert()).clone(); u.odrzuc(d.clone().multiplyScalar(0.55 * moc)); u.pchnij(this.st.Spine2.p, d.multiplyScalar(26 * moc), 0.35); u.ton = Math.min(u.ton, 0.62); this.ogl = Math.max(this.ogl, 0.55 + 0.3 * moc); this.zeton = false; }
  // miejsce ciała prowadzone z zewnątrz (dłoń gracza, wbite ostrze); p i os w świecie. Położenie dłoni co klatkę wpisuje się do hak.sw, kierunek ostrza do hak.osw
  zaczep(p, o = {}, os = null) { if (!this.czynny || !this.st.Hips) return null; this._fizyka(true); const q = _q.copy(this.grupa.quaternion).invert(), L = p.clone().sub(this.grupa.position).applyQuaternion(q).divideScalar(this.skala), k = this.upadek.zaczep(L, { ...o, os: os ? os.clone().applyQuaternion(q) : null }); if (!k) return null; this.miejsce(k, k.sw); if (os) k.osw.copy(os); if (this.stan === 'lezy') this.stan = 'spada'; return k; }
  // kierunek rany w świecie: tą drogą broń wychodzi bez szarpania
  kanal(k, out = V()) { return this.upadek.kanal(k, out).applyQuaternion(this.grupa.quaternion); }
  odczep(k) { this.upadek.odczep(k); this.ogl = Math.max(this.ogl, 0.35); }
  miejsce(k, out = V()) { return this.upadek._naHaku(k, out).multiplyScalar(this.skala).applyQuaternion(this.grupa.quaternion).add(this.grupa.position); }
  _celeHakow() { const g = this.grupa, q = _q.copy(g.quaternion).invert(); for (const k of this.upadek.haki) { k.cel.copy(k.sw).sub(g.position).applyQuaternion(q).divideScalar(this.skala); if (k.os) k.os.copy(k.osw).applyQuaternion(q); } }
  // odwraca się w stronę yaw bez szarpania ciała: nogi same przestawiają się za postawą
  obroc(yaw, ile) { const g = this.grupa, a = klam(wrap(yaw - g.rotation.y), -ile, ile); if (Math.abs(a) < 1e-4) return; g.rotation.set(0, g.rotation.y + a, 0); this.upadek.obroc(a); }
  // ból: dokąd ciągną mięśnie po trafieniu — zgięcie po ciosie w brzuch, odchylona głowa, bezwładna ręka. Sam ruch dalej liczy fizyka
  _bol(staw, k, sila) {
    const z = this.pz, f = Math.min(1.5, sila), przod = k.z < 0.2; if (z.t <= 0) { z.c.fill(0); z.g.fill(0); z.h = z.rece = z.brz = z.rL = z.rR = 0; } z.t = Math.max(z.t, 0.45 + 0.6 * f); const d = (o, i, v, m) => { o[i] = klam(o[i] + v, -m, m); };
    if (/Head|Neck/.test(staw)) { d(z.g, 0, (przod ? -0.55 : 0.5) * f, 0.8); d(z.g, 1, k.x * 0.9 * f, 0.9); d(z.g, 2, -k.x * 0.35 * f, 0.5); d(z.c, 0, (przod ? -0.24 : 0.22) * f, 0.4); d(z.c, 1, k.x * 0.4 * f, 0.6); z.rece = Math.max(z.rece, klam(f * 0.75 - 0.2, 0, 0.9)); }
    else if (/Arm|Hand/.test(staw)) { z[staw[0] === 'L' ? 'rL' : 'rR'] = Math.min(1, f); d(z.c, 1, k.x * 0.3 * f, 0.5); d(z.c, 2, (staw[0] === 'L' ? -0.16 : 0.16) * f, 0.3); d(z.g, 0, 0.2 * f, 0.5); }
    else if (/Leg|Foot/.test(staw)) { z.h = Math.min(0.14, z.h + 0.09 * f); d(z.c, 0, 0.3 * f, 0.5); d(z.c, 2, (staw[0] === 'L' ? -0.14 : 0.14) * f, 0.3); d(z.g, 0, 0.2 * f, 0.5); z.rece = Math.max(z.rece, 0.35 * f); }
    else if (przod) { const b = staw === 'Spine2' ? 0.55 : 1; d(z.c, 0, 0.62 * f * b, 0.95); d(z.g, 0, 0.42 * f * b, 0.7); d(z.c, 1, k.x * 0.5 * f, 0.6); z.h = Math.min(0.17, z.h + 0.1 * f * b); z.brz = Math.min(1, z.brz + 0.8 * f * b); }
    else { d(z.c, 0, -0.42 * f, 0.55); d(z.g, 0, -0.45 * f, 0.7); d(z.c, 1, k.x * 0.4 * f, 0.6); z.rece = Math.max(z.rece, 0.6 * f); }
  }
  _bolPoza(c, dt) {
    const z = this.pz; if (z.t <= 0) return; z.t -= dt; const w = klam(z.t / 0.4, 0, 1), dl = (o, x, y, zz, u) => { if (u <= 0) return; o[0] += (x - o[0]) * u; o[1] += (y - o[1]) * u; o[2] += (zz - o[2]) * u; };
    for (let i = 0; i < 3; i++) { c.c[i] += z.c[i] * w; c.g[i] += (z.g[i] + z.c[i] * 0.5) * w; } c.hr[0] += z.c[0] * 0.4 * w; c.h[1] -= z.h * w; c.h[2] -= Math.max(0, z.c[0]) * 0.12 * w;
    dl(c.L, 0.24, -0.4, 0.14, z.rece * w); dl(c.R, -0.24, -0.4, 0.14, z.rece * w); dl(c.L, 0.05, -0.36, 0.2, z.brz * w); dl(c.R, -0.07, -0.4, 0.19, this.bron ? 0 : z.brz * w); dl(c.L, 0.24, -0.5, 0.02, z.rL * w); dl(c.R, -0.24, -0.5, 0.02, z.rR * w);
  }
  // trafienie: J — pęd (N·s) nadany w punkcie; reszta (kroki, zgięcie, upadek) wynika z ruchu ciała
  traf({ punkt, kier, sila, staw = 'Spine2', gora = 0, dol = 0, J = null, kula = false, srut = 0 }) {
    const u = this.upadek, L = this.grupa.worldToLocal(punkt.clone()), k = kier.clone().applyQuaternion(_q.copy(this.grupa.quaternion).invert()).normalize(), glowa = /Head|Neck/.test(staw), noga = /Leg|Foot/.test(staw), stal = this.stoi; if (gora) k.setY(Math.max(k.y, 0.55)).normalize(); J ??= sila * 44;
    const blok = !kula && (this.ruch === 'blok' && this.t < 0.62 || this.stan === 'chwieje' && this.zaslona && this.ogl > 0) && k.z < 0 && !noga; if (blok) { sila *= 0.3; J *= 0.45; }
    const jest = this.stan === 'chwieje'; this._fizyka(true); const mj = srut ? 0.3 : J > 60 ? 60 / J * 0.75 + 0.1 : 0.85; u.pchnij(L, k.clone().multiplyScalar(J * mj), glowa ? 0.2 : noga ? 0.26 : 0.34); if (!noga) u.odrzuc(_a.copy(k).multiplyScalar(J * (1 - mj) / 74)); if (!glowa && !noga) for (let i = 0; i < 7; i++) u.slab[i] = Math.min(1, u.slab[i] + sila * 0.4); const pedy = this.pedy = (this.czas - (this.pedT ?? -1) < 0.12 ? this.pedy : 0) + J; this.pedT = this.czas; // kilka trafień naraz (śrut) sumuje się
    if (!stal) { if (this.stan === 'spada') this.lezy = 0; return 'lezy'; }
    if (this.hp <= 0) { if (pedy > 100) { u.pusc(0.35); this._pada(); } return 'lezy'; } if (!blok && sila > 0.2) this._bol(staw, k, sila); if (!jest) this.zaslona = blok; this.zdrowie -= sila * 0.2; this.ogl = Math.max(this.ogl, blok ? 0.18 : 0.28 + 0.42 * Math.min(1.6, sila)); u.ton = Math.min(u.ton, blok ? 0.9 : klam(1.02 - sila * (glowa ? 0.5 : 0.36), 0.25, 1));
    if (noga) { const s = staw[0] === 'L' ? 'L' : 'R'; u.noga[s] = Math.min(0.94, u.noga[s] + sila * (dol ? 0.75 : 0.5)); if (kula) this.kuleje = Math.min(1, this.kuleje + 0.5); }
    if (!blok && !glowa && !noga && sila > 0.35 && !this.trzymany) { const i = I[PKT[staw]] ?? I.br, lewa = L.x > 0; if (i !== I.dL && i !== I.dR) u.zlapSie(i, this.bron || i === I.rR || i === I.lR ? 'L' : i === I.rL || i === I.lL ? 'R' : lewa ? 'L' : 'R', 0.5 + sila * 0.6); }
    if (this.trzymany && !(pedy > 130)) return blok ? 'blok' : 'stoi';
    if (this.zdrowie <= 0 || sila > 1.55 || dol && sila > 1.2 || pedy > 100) { // nogi nie utrzymają
      if (dol && noga) { u.odrzuc(_a.set(-k.x * 0.5, 0.7, -k.z * 0.5)); u.pchnij(L, k.clone().multiplyScalar(J), 0.5); } else u.odrzuc(_a.set(k.x, 0, k.z).multiplyScalar(0.5 * Math.min(sila, 2.4)).setY((gora ? 0.9 : 0.25) * Math.min(sila, 2.2)), rnd(-0.5, 0.5));
      u.pusc(dol ? 0.4 : 0.55); this._pada(); return 'pada';
    }
    return blok ? 'blok' : 'stoi';
  }
  // rzut całym człowiekiem i mocne podcięcia z zewnątrz
  przewroc(L, k, sila = 1.6, { gora = 0, odrzut = null } = {}) { this._fizyka(false); const u = this.upadek; u.pchnij(L, k.clone().setY(k.y * 0.4 + (gora ? 0.4 : 0.1)).multiplyScalar(40 * sila), 0.34); if (odrzut) u.odrzuc(odrzut, rnd(-1.5, 1.5)); this._pada(); }
  // koniec walki dla tego przeciwnika: od razu wiotczeje, leci albo jeszcze chwilę trzyma się na nogach
  kona({ glowa = false, sila = 1, k = null, wyrwany = false } = {}) {
    const u = this.upadek; this._fizyka(true); u.martwy = true; u.maxTon = 1; this.ogl = 9; if (glowa || wyrwany) { u.gasnie = 6; u.pusc(glowa ? 0.12 : 0.3); } else if (sila > 1.25 || this.stan !== 'chwieje') { u.gasnie = 1; u.pusc(0.4); } else { u.ton = Math.min(u.ton, rnd(0.55, 0.85)); u.gasnie = rnd(0.35, 0.9); }
    if (k && sila > 1.25) u.odrzuc(_a.copy(k).setY(0).applyQuaternion(_q.copy(this.grupa.quaternion).invert()).multiplyScalar(0.35 * Math.min(3, sila)).setY(0.3)); if (!u.nogi && this.stan === 'chwieje') this._pada(); this.kolejka.length = 0;
  }
  utrac(co) { const u = this.upadek; u.utnij(co); this.bez[co] = true; if (/ramR|przedR/.test(co)) this.palceP = null; if (/gol|udo/.test(co)) u.pusc(0.5); if (co === 'glowa') u.pusc(0.1); if (this.stan === 'chwieje' && !u.nogi) this._pada(); }
  get bezR() { return !!(this.bez.ramR || this.bez.przedR); }
  zagraj(id) { const n = RUCHY[id]?.cios?.[2]; if (n && (this.bezR && /Right(Hand|Fore|Arm)/.test(n) || (this.bez.ramL || this.bez.przedL) && /Left(Hand|Fore|Arm)/.test(n))) id = 'kop_przod'; super.zagraj(id); }
  update(dt) {
    if (this.stan !== 'chwieje' && this.stan !== 'spada' && this.stan !== 'lezy') { super.update(dt); return; } this.czas += dt; this.t += dt; const u = this.upadek, g = this.grupa, sk = this.skala, T = this.S.teren, hak = u.haki.length;
    if (hak) { this.pada = Math.min(this.pada, 1); u.spokoj = false; if (this.stan === 'lezy') this.stan = 'spada'; if (this.hp > 0 && this.trzymany && !u.nogi && this.t > 0.7 && u.podnies()) { this.stan = 'chwieje'; this.ogl = 0.3; this.t = 0; } }
    if (this.hp > 0 && this.stan === 'lezy' || !u.spokoj || u.nogi) {
      if (u.nogi) { // postawa, do której dążą mięśnie
        const c = this.celC; if (this.zaslona && this.ogl > 0) celeRuchu('blok', 0.3, c); else this._garda(c); if (this.trzymany) { const w = Math.sin(this.czas * 9) * 0.03; c.L[0] = 0.07 + w; c.L[1] = 0.0; c.L[2] = 0.17; c.R[0] = -0.06 + w; c.R[1] = 0.02; c.R[2] = 0.16; c.c[0] = -0.16 + w; c.c[1] = w * 3; c.g[0] = -0.3; c.g[1] = w * 4; } else this.chod *= Math.max(0, 1 - dt * 8); this._bolPoza(c, dt);
        mieszajCele(c, c, 0, this.cele); pozaZCelow(c, this.pozaC); pozycjeStawow(this.pozaC, this.stC); u.celuj(this.stC);
      }
      const moc = u.swiat(T, g, sk, dt); if (moc > 2.2) this.na('sciana', moc); if (hak) { this._celeHakow(); const P = this.S.P; u.odsun(_a.copy(P.p).sub(g.position).applyQuaternion(_q.copy(g.quaternion).invert()).divideScalar(sk), 0.15); } u.krok(dt);
      if (u.nogi) { // układ postaci idzie za biodrami, a ściany zatrzymują całe ciało
        const c = u.c, x = u.x, dx = (x[0].x + x[1].x - c[0].x - c[1].x) / 2, dz = (x[0].z + x[1].z - c[0].z - c[1].z) / 2; { g.position.add(_a.set(dx, 0, dz).multiplyScalar(sk).applyQuaternion(g.quaternion)); u.przesun(-dx, 0, -dz); T.wypchnij(g.position, 0.24, 1.5); }
        const y = T.podloga(g.position.x, g.position.y, g.position.z, 0.15), d = y - g.position.y; if (y > -40 && Math.abs(d) > 1e-4) { const q = d * Math.min(1, dt * 14); g.position.y += q; u.przesun(0, -q / sk, 0); this.podloga = y; }
        this.ogl -= dt; if (this.ogl <= 0 && !hak && !this.trzymany && this.hp > 0 && u.ton > 0.86 && u.spokojneNogi && Math.hypot(u.vb.x, u.vb.z) < 0.35) this._dosc(); 
      } else if (this.stan === 'chwieje') this._pada();
      else { const y = (u.dno[0] + u.dno[1]) / 2; if (Math.abs(y) > 0.01 && !(this.hp <= 0 && this.pada > this.lezyT)) { g.position.y += y * sk; this.podloga = g.position.y; u.przesun(0, -y, 0); for (let i = 0; i < u.dno.length; i++) u.dno[i] -= y; } }
      u.poza(this.stan === 'garda' ? this.pozaC : this.poza); this.ruszal = true;
    }
    if (this.stan === 'garda') { this._stawy(dt); return; }
    if (this.stan !== 'chwieje') { if (!this.grzmot && this.st.Hips && this.st.Hips.p.y < 0.26) { this.grzmot = true; this.na('upadek', this); } if (u.spokoj) { if (this.stan === 'spada') { this.stan = 'lezy'; this.lezy = 0; } this.lezy += dt; if (this.wstawaj && this.hp > 0 && this.lezy > 0.7 && !hak) this._wstan(); } }
    this._stawy(dt);
  }
  // odzyskał równowagę: poza z fizyki przechodzi płynnie w gardę
  _dosc() { this.upadek.poza(this.pozaZ); this.mieszP = 0; this.stan = 'garda'; this.ruch = null; this.t = 0; this.przej = 1; this.zaslona = false; mieszajCele(this.celC, this.celC, 0, this.cele); this.poza.hips.copy(this.pozaZ.hips); for (const n in this.pozaZ.rot) this.poza.rot[n].copy(this.pozaZ.rot[n]); this.cd = Math.max(this.cd, 0.15); }
  _idz(vx, vz, dt, T) { const w = (1 - 0.5 * this.kuleje) * (1 - 0.3 * this.slaby); super._idz(vx * w, vz * w, dt, T); }
  dajBron(typ) { if (this.bezR) return; const e = this.rz.nowa(typ); if (e) this.wezBron(e); }
  wezBron(e) { if (this.bezR) return; this.odloz(); this.rz.wez(e, this); this.bron = e; const R = e.R; this.palceP = R.palna ? PALCE.pistolet : PALCE.chwyt; if (R.palna) { this.ciosy = null; this.zasieg = 0; } else { this.ciosy = R.dl > 0.4 || R.duze ? CB.dluga : CB.krotka; this.zasieg = 1.02 + Math.min(0.45, R.dl * 0.42); } }
  // oddaje broń (rozbrojenie); zwraca rzecz albo null
  odloz() { const e = this.bron; this.bron = null; this.palceP = this.palceL = null; this.ciosy = null; this.zasieg = 0; this.cel01 = 0; this.seria = 0; this.celT = 0; this.celuje = false; if (e && e.kto === this && e.stan === 'reka') { this.rz.pusc(e, V(), V(), null, 0); } return e; }
  upusc(k, sila = 1) { const e = this.bron; if (!e) return null; this.odloz(); this.rz.pusc(e, _a.copy(k).multiplyScalar(-1.2 - Math.random()).add(_b.set(rnd(-1, 1), 2.2 + Math.random() * 1.4, rnd(-1, 1))), _c.set(rnd(-9, 9), rnd(-5, 5), rnd(-9, 9)), null, 0); void sila; return e; }
  get strzelec() { return !!this.bron?.R.palna && this.bron.am > 0; }
  // punkt na trzymanej broni (0 = dłoń, 1 = koniec)
  naBroni(u, out = V()) { const e = this.bron; return this.rz.punkt(e, e.R.dl * u, out); }
  // ranny: przygarbiony, ręce niżej, jedna dłoń przy boku, ciężko oddycha
  get slaby() { return this.R.szef || this.hp <= 0 ? 0 : klam((0.55 - this.hp / this.hpM) / 0.4, 0, 1); }
  _garda(out) {
    super._garda(out); const sl = this.slaby * (1 - this.luz); if (sl > 0.01) { const o = Math.sin(this.czas * 5.2) * 0.02; out.c[0] += (0.24 + o) * sl; out.c[2] += 0.07 * sl; out.g[0] += (0.1 - o) * sl; out.h[1] -= (0.045 - o * 0.3) * sl; out.R[1] -= 0.09 * sl; const u = sl * 0.85; out.L[0] += (0.1 - out.L[0]) * u; out.L[1] += (-0.36 - out.L[1]) * u; out.L[2] += (0.16 - out.L[2]) * u; } const e = this.bron; if (e && this.luz < 1) {
      if (e.R.palna) { const w = this.cel01, dl = e.typ !== 'pistolet', T = dl ? { R: [-0.13, -0.16, 0.2], L: [0.03, -0.09, 0.5], Re: [-1, -0.9, -0.2], Le: [0.7, -1, 0.1], c: [0.1, -0.62, 0] } : { R: [-0.03, -0.06, 0.58], L: [0.05, -0.1, 0.52], Re: [-0.7, -1, 0], Le: [0.7, -1, 0], c: [0.08, -0.12, 0] }, N = { R: [-0.2, -0.36, 0.26], L: dl ? [0.02, -0.34, 0.42] : [0.14, -0.32, 0.26], Re: [-0.9, -1, -0.3], Le: [0.8, -1, 0], c: [0.12, -0.35, 0] }; for (const k in T) for (let i = 0; i < 3; i++) out[k][i] = N[k][i] + (T[k][i] - N[k][i]) * w; out.Rt[0] = 1.55; out.Lt[0] = dl ? 2.5 : 1.6; }
      else { celeRuchu('garda_m', this.czas % 1, this.mt); const m = this.mt; for (const k of ['R', 'Re', 'Rt', 'L', 'Le', 'Lt', 'b']) for (let i = 0; i < m[k].length; i++) out[k][i] = m[k][i]; if (e.R.duze) { out.R[1] += 0.1; out.L[0] = 0.05; out.L[2] = 0.36; } }
    }
    const l = this.luz; if (l > 0.01) { for (const k in LUZ) for (let i = 0; i < 3; i++) out[k][i] += (LUZ[k][i] - out[k][i]) * l; out.h[1] += 0.035 * l; out.kR[0] *= 1 - l; out.fR[4] *= 1 - 0.6 * l; if (e && !e.R.palna) { out.b[0] += (-0.1 - out.b[0]) * l; out.b[1] += (-0.7 - out.b[1]) * l; out.b[2] += (0.7 - out.b[2]) * l; } }
    return out;
  }
  // cios doszedł: ręka na chwilę zatrzymuje się na celu, zamiast przez niego przelecieć
  krok(dt, G) { if (this.stop > 0) { this.stop -= dt; if (this.stan === 'ruch') { const p = this.pada; super.krok(dt * 0.12, G); this.pada = p; return; } }
    // cios ręką: szybkie wyrzucenie i natychmiastowe cofnięcie pięści, zamiast zatrzymania na wyprostowanym ramieniu
    const r = this.stan === 'ruch' && RUCHY[this.ruch]; if (r && r.cios && r.grupa !== 'kop') { const [a, b] = r.cios, t = this.t; if (t >= a - 0.05 && t < a + (b - a) * 0.5) dt *= 1.2; else if (t >= a + (b - a) * 0.6 && t < b + 0.12) dt *= this.trafil ? 1.45 : 1.8; }
    super.krok(dt, G); }
  zbudz() { if (this.czujny) return; this.czujny = true; this.cd = rnd(0.4, 1.3); this.cdS = rnd(0.5, 1.4); }
  mysl(dt, G) {
    if (this.trzymany || this.upadek.haki.length) { this.zeton = this.celuje = false; return; } const p = this.grupa.position, C = G.cel, T = this.S.teren; this.luz += ((this.czujny ? 0 : 1) - this.luz) * Math.min(1, dt * 7); this.oslep = Math.max(0, this.oslep - dt);
    // dopiero co wyszedł z drzwi: idzie prosto do sali i dopiero tam zaczyna walczyć (inaczej utknąłby we wnęce, idąc na gracza po skosie)
    if (this.wyjscie) { const w = this.wyjscie, ex = w.x - p.x, ez = w.z - p.z, l = Math.hypot(ex, ez); w.t -= dt; if (l < 0.3 || w.t <= 0 || !this.stoi || this.stan !== 'garda') this.wyjscie = null; else { this.odl = Math.hypot(C.p.x - p.x, C.p.z - p.z); const g = this.grupa; g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); g.rotation.x = g.rotation.z = 0; g.rotation.y += wrap(Math.atan2(ex, ez) - g.rotation.y) * Math.min(1, dt * 8); this.zeton = false; this._idz(ex / l * 2.4, ez / l * 2.4, dt, T); return; } }
    if (!this.czujny) { this.odl = Math.hypot(C.p.x - p.x, C.p.z - p.z); this._idz(0, 0, dt, T); return; } if (this.oslep > 0 && this.stan === 'garda') { this.zeton = false; this.cd -= dt; if (this.cd <= 0) { this.cd = rnd(0.7, 1.4); this.grupa.rotation.y += rnd(-1, 1); this.zagrajSerie(this.bron && !this.bron.R.palna ? ['ciecie_bok'] : [Math.random() < 0.5 ? 'sierpowy' : 'prosty_p']); } /* macha na oślep, także po swoich */ this.cel01 *= 0.9; this.celT = 0; this._idz(Math.sin(this.czas * 2) * 0.5, Math.cos(this.czas * 1.3) * 0.5, dt, T); return; }
    // zawahał się, bo kolega obok właśnie padł: cofa się, patrząc na gracza
    if (this.waha > 0) { this.waha -= dt; if (this.stan === 'garda' && C.zyje && !this.celuje) { const dx = C.p.x - p.x, dz = C.p.z - p.z, d = this.odl = Math.hypot(dx, dz) || 0.01, g = this.grupa; this.zeton = false; this.idzie = null; g.rotation.set(0, g.rotation.y + wrap(Math.atan2(dx, dz) - g.rotation.y) * Math.min(1, dt * 7), 0); const s = d < 4.5 ? 1.7 : 0; this._idz(-dx / d * s, -dz / d * s, dt, T); return; } }
    if (this.idzie && this._poBron(dt, G, C, T, p)) return;
    // bez broni: bierze coś, co leży pod ręką, albo (szef) sięga po następną sztukę
    this.cdP -= dt; if (!this.bron && !this.bezR && this.stan === 'garda' && this.cdP <= 0 && C.zyje) { this.cdP = 0.45; if (this.zapasy.length) { this.dajBron(this.zapasy.shift()); G.dobyl?.(this); } else { const e = G.podNoge(this), r = !e && (!this.zeton || this.odl > 2.3) && Math.random() < 0.6 && G.szukaj?.(this); if (r) this.idzie = { e: r, t: 4.5, p: V(r.p.x, p.y, r.p.z) }; if (e) { this.wezBron(e); this.cdP = 4; G.dobyl?.(this); } } }
    // rzuca tym, co ma, gdy gracz jest dalej
    if (this.bron && !this.strzelec && this.stan === 'garda' && this.cdP <= 0 && C.zyje) { this.cdP = rnd(0.8, 1.6); const d = Math.hypot(C.p.x - p.x, C.p.z - p.z); if (d > 2.4 && d < 7 && !this.R.szef && (this.bron.R.palna || Math.random() < (this.bron.R.kruche ? 0.3 : 0.12)) && this._widzi(C, T)) { this.zagraj('rzut'); this.rzuca = true; } }
    if (this.rzuca) { if (this.stan !== 'ruch' || this.ruch !== 'rzut' || !this.bron) this.rzuca = false; else if (this.t > 0.5) { this.rzuca = false; const e = this.bron; this.odloz(); G.rzut(this, e); } }
    if (this.strzelec) { this.zeton = false; this._strzelec(dt, G, C, T, p); } else { if (this.celuje) { this.celuje = false; this.celT = 0; } this.cel01 = Math.max(0, this.cel01 - dt * 4); super.mysl(dt, G); }
  }
  // biegnie po broń leżącą kilka kroków dalej; rezygnuje, gdy ktoś ją zabrał, trwa to za długo albo gracz stoi obok
  _poBron(dt, G, C, T, p) {
    const o = this.idzie, r = o.e, dx = o.p.x - p.x, dz = o.p.z - p.z, d = Math.hypot(dx, dz) || 0.01, dg = this.odl = Math.hypot(C.p.x - p.x, C.p.z - p.z); o.t -= dt; if (this.bron || this.bezR || !this.stoi || r.stan !== 'spi' || o.t <= 0 || dg < 1.5 || !C.zyje) { this.idzie = null; this.cdP = rnd(1, 2.5); return false; } if (this.stan !== 'garda') return false;
    this.zeton = false; if (d < 0.95) { this.idzie = null; this.wezBron(r); this.cdP = 3; this.cd = rnd(0.3, 0.8); G.dobyl?.(this); return false; } const [x, z] = this._kier(dx, dz, d, dt, T, o), g = this.grupa; g.rotation.set(0, g.rotation.y + wrap(Math.atan2(x, z) - g.rotation.y) * Math.min(1, dt * 9), 0); this._idz(x * 3.7, z * 3.7, dt, T); return true;
  }
  // kolega na linii strzału; za plecami zakładnika czeka i szuka lepszego kąta, ale nie bez końca
  _zasloniety(G, C) { const a = this.staw('RightHand', _a), kx = C.oko.x - a.x, kz = C.oko.z - a.z, l = Math.hypot(kx, kz) || 1; for (const o of G.zbiry) { if (o === this || !o.zyje) continue; const x = o.grupa.position.x - a.x, z = o.grupa.position.z - a.z, t = (x * kx + z * kz) / l; if (t > 0.2 && t < l - 0.3 && Math.abs(x * kz - z * kx) / l < 0.34 && Math.abs(o.grupa.position.y - this.grupa.position.y) < 1.2) { this.czeka = (this.czeka || 0) + 0.18; const lim = this.R.szef ? 0.4 : this.limC ??= rnd(1.6, 3.6); if (this.czeka < (o.trzymany ? lim : lim * 0.8)) return true; } } return false; }
  _widzi(C, T) { const p = this.grupa.position; return T.widac(_a.set(p.x, p.y + 1.4, p.z), _b.set(C.oko.x, C.oko.y - 0.15, C.oko.z)); }
  _strzelec(dt, G, C, T, p) {
    const e = this.bron, D = SERIE[e.typ], g = this.grupa, dx = C.p.x - p.x, dz = C.p.z - p.z, d = Math.hypot(dx, dz) || 0.01; this.odl = d; this.cd -= dt; this.cdS -= dt; this.nW = (this.nW || 0) - dt; if (this.nW <= 0) { this.nW = 0.18; this.widze = this._widzi(C, T); this.zasl = this.widze && !!this.st.RightHand && this._zasloniety(G, C); }
    if (!this.stoi) { this.celT = 0; this.seria = 0; this.cel01 = 0; this.celuje = false; this._idz(0, 0, dt, T); return; }
    // blisko: uderza ręką, w której trzyma broń, albo kopie
    if (d < 1.35 && this.cd <= 0 && this.stan === 'garda' && C.zyje && this.widze) { this.zagrajSerie(Math.random() < 0.5 ? ['kop_przod'] : ['sierpowy']); this.cd = rnd(1.1, 2) / G.trud.tempo; this.celT = 0; }
    if (this.stan === 'garda' || !/zatocz|traf/.test(this.ruch || '')) { const kat = this.chod > 0.3 && this.biegK > 0.4 && !this.celuje ? Math.atan2(this.v.x, this.v.z) : Math.atan2(dx, dz) + (e.typ === 'pistolet' ? 0 : 0.1); g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); g.rotation.x = g.rotation.z = 0; g.rotation.y += wrap(kat - g.rotation.y) * Math.min(1, dt * 8); }
    let wx = 0, wz = 0, sz = 0; const moze = this.stan === 'garda' && this.widze && C.zyje && d < 12;
    if (this.celuje) { // celuje: błysk na lufie ostrzega, potem seria
      if (!moze) { this.celuje = false; this.celT = 0; } else { if (!this.zasl || this.celT < G.trud.celuj * 0.8) this.celT += dt; if (this.celT > G.trud.celuj && !(this.zasl && this.strz === D.n)) { this.seria -= dt; if (this.seria <= 0) { if (this.strz-- > 0 && e.am > 0) { e.am--; this.seria = D.co; this.czeka = Math.max(0, (this.czeka || 0) - 0.6); G.strzal(this, D); } else { this.celuje = false; this.celT = 0; this.cdS = rnd(1.1, 2.3) / G.trud.tempo; this.bok = Math.random() < 0.5 ? -1 : 1; } } } }
    } else if (moze && !this.zasl && this.cdS <= 0 && G.zetonS(this)) { this.celuje = true; this.celT = 0; this.strz = D.n; this.seria = 0; }
    if (!this.celuje && this.stan === 'garda') { if (!this.widze || d > 8.5) { [wx, wz] = this._kier(dx, dz, d, dt, T, C); sz = 3.2; } else if (d < 2.6) { wx = -dx / d; wz = -dz / d; sz = 1.9; } else { const b = this.bok || 1; wx = -dz / d * b; wz = dx / d * b; sz = this.zasl ? 2 : 0.9; if (Math.random() < dt * 0.4 && !this.zasl) this.bok = -b; } }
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
  // ciało, które już znieruchomiało, zostaje takie, jakie było — nie trzeba go liczyć od nowa
  rysuj(dt, G) { this.sztywny = false; if (!this.czynny) return; if (this.hp <= 0 && this.stan === 'lezy' && !this.ruszal && this.jas <= 0) { this.sztywny = this.pada < this.lezyT; return; } this.ruszal = false; this._trzymaj(dt, G); super.rysuj(dt); }
}

