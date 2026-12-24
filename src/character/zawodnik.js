import * as THREE from 'three';
import { blendPose } from './rig.js';
import { newPose, sampleClip } from './motion.js';
import { RUCHY, noweCele, celeRuchu, mieszajCele, pozaZCelow, pozycjeStawow } from './walka.js';
import { Upadek } from './upadek.js';

// Walcząca postać: garda, ruchy z walka.js, reakcje na trafienia, upadek liczony fizyką i wstawanie.
// Ustawia pozę (this.poza) i położenie grupy (this.grupa) — szkielet i postać z takielunkiem podąża za nimi.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), OY = V(0, 1, 0), _a = V(), _b = V(), _q = new THREE.Quaternion();
const kat = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// wstawanie z pleców / z brzucha: nagrywane raz z biblioteki ruchów paczki, przy pierwszym upadku
let wstawanie = null;
export function nagrajWstawanie(createPackMotion) {
  if (wstawanie) return wstawanie;
  wstawanie = {};
  for (const [k, dz, J] of [['plecy', -1, 170], ['brzuch', 1, 190]]) {
    const pm = createPackMotion(), pa = pm.pa, licz = (s, f) => { for (let i = 0; i < s * 60; i++) { pa.update(1 / 60); if (f && f(i)) return; } };
    licz(0.4); pa.object3D.updateMatrixWorld(true); pa.push(V(0, 1.35, 0), V(0, 0, dz), J); licz(6, () => pa.state.mode === 'rest'); pa._debug.holdRest(); licz(0.4);
    const kl = [], p = newPose(); pa.getUp(); licz(6, (i) => { if (i % 2 === 0) { pm.toPose(p); kl.push({ rot: Object.fromEntries(Object.entries(p.rot).map(([n, q]) => [n, q.toArray()])), hips: p.hips.toArray() }); } return i > 40 && pa.state.mode === 'loco'; });
    const n = kl.length, rot = {}, hips = new Float32Array(n * 3); for (const j in kl[0].rot) rot[j] = new Float32Array(n * 4);
    kl.forEach((f, i) => { hips.set(f.hips, i * 3); for (const j in rot) rot[j].set(f.rot[j], i * 4); });
    wstawanie[k] = { name: 'wstawanie_' + k, fps: 30, n, duration: n / 30, rot, hips };
    pa.object3D.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }
  return wstawanie;
}

export class Zawodnik {
  constructor(grupa, opts = {}) {
    this.grupa = grupa; this.poza = newPose(); this.cele = noweCele(); this.tmp = noweCele(); this.z = noweCele(); this.pozaZ = newPose(); this.pozaT = newPose();
    this.packMotion = opts.packMotion; this.podloga = opts.podloga ?? 0; this.upadek = new Upadek(); this.st = {}; this.stP = {}; this.na = opts.na || (() => {}); this.reset();
  }
  reset() { this.stan = 'garda'; this.ruch = null; this.kolejka = []; this.t = 0; this.czas = Math.random() * 9; this.przej = 1; this.zdrowie = 1; this.wstawaj = true; this.lezy = 0; this.mieszP = 1; celeRuchu('blok', 0, this.cele); this._stawy(0); }
  get wolny() { return this.stan === 'garda' && !this.kolejka.length; }
  get stoi() { return this.stan === 'garda' || this.stan === 'ruch'; }
  zagraj(id) {
    const r = RUCHY[id]; if (!r) return; if (r.seria) { r.seria.forEach((x) => this.zagraj(x)); return; }
    if (this.stan === 'garda') this._start(id); else if (this.stan === 'ruch' && this.kolejka.length < 4) this.kolejka.push(id);
  }
  _start(id, szybko = 0.06) { mieszajCele(this.cele, this.cele, 0, this.z); this.przej = 0; this.przejT = szybko; this.stan = 'ruch'; this.ruch = id; this.t = 0; this.trafil = false; this.swist = false; }
  // koniec ruchu: przesunięcie i obrót przechodzą na całą postać
  _koniec() {
    const r = RUCHY[this.ruch]; if (r.dz) { this.grupa.position.addScaledVector(_a.set(0, 0, 1).applyQuaternion(this.grupa.quaternion), r.dz); }
    const c = this.cele, z = r.dz || 0; c.h[2] -= z; c.fL[2] -= z; c.fR[2] -= z;
    if (r.obr) { for (const k of ['hr', 'c', 'g']) c[k][1] -= r.obr; c.fL[4] -= r.obr; c.fR[4] -= r.obr; }
    if (r.obrP) for (const k of ['hr', 'c', 'g']) c[k][0] -= r.obrP;
    this.stan = 'garda'; this.ruch = null; this.t = 0; mieszajCele(c, c, 0, this.z); this.przej = 0; this.przejT = 0.12;
    if (this.kolejka.length) this._start(this.kolejka.shift());
  }
  _garda(out) {
    celeRuchu('blok', 0, out); const t = this.czas, s = Math.sin(t * 9.2), w = Math.sin(t * 1.7), o = Math.sin(t * 2.6);
    out.h[1] += 0.009 * s - 0.004; out.h[0] += 0.018 * w; out.h[2] += 0.014 * Math.sin(t * 2.3); out.c[0] += 0.015 * o; out.c[1] += 0.04 * w; out.L[1] += 0.012 * Math.sin(t * 3.1); out.L[2] += 0.015 * w; out.R[1] += 0.01 * Math.sin(t * 2.9 + 1); return out;
  }
  // trafienie: punkt i kierunek w układzie rodzica grupy, siła ~0,5 (lewy prosty) … 2,2 (kopnięcie z obrotu)
  traf({ punkt, kier, sila, staw = 'Spine2', gora = 0, dol = 0 }) {
    const L = this.grupa.worldToLocal(this.grupa.parent.localToWorld(_b.copy(punkt))).clone(), k = kier.clone().applyQuaternion(_q.copy(this.grupa.quaternion).invert()).normalize();
    if (!this.stoi) { if (this.stan === 'lezy' || this.stan === 'spada') { this.upadek.pchnij(L, k.multiplyScalar(sila * 60)); this.stan = 'spada'; } return 'lezy'; }
    const blok = this.ruch === 'blok' && this.t < 0.62 && k.z < 0; if (blok) sila *= 0.3;
    this.zdrowie -= sila * 0.2; const glowa = /Head|Neck/.test(staw), noga = /Leg|Foot/.test(staw);
    if (this.zdrowie <= 0 || sila > 1.55 || dol && sila > 1.2) { this.przewroc(L, k, sila, { gora, noga: noga && dol }); return 'pada'; }
    this.kolejka.length = 0;
    const id = blok ? null : sila > 1.15 ? 'zatocz' : glowa ? (k.x > 0 ? 'traf_glowa_p' : 'traf_glowa_l') : noga ? null : 'traf_brzuch';
    if (id) this._start(id, 0.03); return blok ? 'blok' : 'stoi';
  }
  // upadek fizyczny; L, k w układzie postaci
  przewroc(L, k, sila = 1.6, { gora = 0, noga = 0, odrzut = null } = {}) {
    const u = this.upadek; u.start(this.st, this.dtP > 0 ? this.stP : null, this.dtP || 1 / 60); u.ton = 1;
    if (noga) { // podcięcie: nogi uciekają w kierunku ciosu, tułów zostaje
      for (const s of [L, L]) { u.pchnij(s, k.clone().multiplyScalar(70 * sila), 0.5); } u.odrzuc(V(-k.x * 0.7, 0.9, -k.z * 0.7)); u.ton = 0.35;
    } else {
      const J = k.clone().setY(k.y * 0.4 + (gora ? 0.5 : 0.1)).multiplyScalar(48 * sila); u.pchnij(L, J, 0.34);
      u.odrzuc(k.clone().setY(0).multiplyScalar(0.55 * sila).setY(gora ? 1.1 * sila : 0.35 * sila), (Math.random() - 0.5) * 0.8);
    }
    if (odrzut) u.odrzuc(odrzut, (Math.random() - 0.5) * 3);
    this.stan = 'spada'; this.ruch = null; this.kolejka.length = 0; this.lezy = 0; this.grzmot = false;
  }
  // losowy sposób przewrócenia się na żądanie
  upadnij(jak = 'tyl') {
    if (!this.stoi) return; const p = (n) => this.st[n].p.clone();
    if (jak === 'tyl') this.przewroc(p('Spine2'), V(0.1, 0.05, -1), 1.7); else if (jak === 'przod') this.przewroc(p('Spine2'), V(0.1, 0, 1), 1.7); else if (jak === 'bok') this.przewroc(p('Head'), V(Math.random() < 0.5 ? 1 : -1, 0, -0.2), 1.9);
    else if (jak === 'potkniecie') this.przewroc(p('LeftFoot').setY(0.25), V(0, 0, -1), 1.5, { noga: 1 }); else if (jak === 'wybuch') { const a = Math.random() * 6.28; this.przewroc(p('Hips'), V(Math.sin(a), 0.6, Math.cos(a)), 1.6, { odrzut: V(Math.sin(a) * 1.5, 3.0, Math.cos(a) * 1.5) }); }
  }
  wstan() { if (this.stan === 'lezy') this._wstan(); }
  _wstan() {
    const kl = nagrajWstawanie(this.packMotion)[this.upadek.naPlecach() ? 'plecy' : 'brzuch']; this.klip = kl; this.stan = 'wstaje'; this.t = 0; this.mieszP = 0; blendPose(this.poza, this.poza, 0, this.pozaZ);
    // ustaw postać tak, by nagranie zaczynało się tam, gdzie leży ciało (kierunek biodra → głowa)
    sampleClip(kl, 0, this.pozaT, false); const a = pozycjeStawow(this.pozaT, this._s0 ||= {}), s = this.st;
    const k1 = Math.atan2(s.Neck.p.x - s.Hips.p.x, s.Neck.p.z - s.Hips.p.z), k0 = Math.atan2(a.Neck.p.x - a.Hips.p.x, a.Neck.p.z - a.Hips.p.z), d = kat(k1 - k0);
    this._przestaw(s.Hips.p, a.Hips.p, d);
  }
  // przenosi układ postaci (obrót o d) bez ruchu ciała: punkt b w nowym układzie leży tam, gdzie a w starym; pozaZ przeliczana
  _przestaw(a, b, d) {
    const g = this.grupa, p = a.clone().applyQuaternion(g.quaternion).add(g.position); g.quaternion.multiply(_q.setFromAxisAngle(OY, d)); g.position.copy(p).sub(b.clone().applyQuaternion(g.quaternion)); g.position.y = this.podloga;
    const z = this.pozaZ, inv = new THREE.Quaternion().setFromAxisAngle(OY, -d), dy = z.hips.y; z.hips.sub(a).applyQuaternion(inv).add(b); z.hips.y = dy; z.rot.Hips.premultiply(inv);
  }
  _stawy(dt) { const s = this.stP; this.stP = this.st; this.st = s; pozycjeStawow(this.poza, this.st); this.dtP = this.stP.Hips ? dt : 0; }
  update(dt) {
    this.czas += dt; this.t += dt;
    if (this.stan === 'garda' || this.stan === 'ruch') {
      if (this.stan === 'ruch' && this.t >= RUCHY[this.ruch].T) this._koniec();
      const c = this.stan === 'ruch' ? celeRuchu(this.ruch, this.t, this.tmp) : this._garda(this.tmp);
      if (this.przej < 1) { this.przej = Math.min(1, this.przej + dt / this.przejT); const u = this.przej; mieszajCele(this.z, c, u * u * (3 - 2 * u), this.cele); } else mieszajCele(c, c, 0, this.cele);
      pozaZCelow(this.cele, this.poza); this.zdrowie = Math.min(1, this.zdrowie + dt * 0.03);
      if (this.stan === 'ruch') { const r = RUCHY[this.ruch]; if (r.cios && !this.swist && this.t > r.cios[0] - 0.05) { this.swist = true; this.na('swist', r); } }
    } else if (this.stan === 'spada' || this.stan === 'lezy') {
      const u = this.upadek; u.krok(dt); u.poza(this.poza);
      if (!this.grzmot && this.st.Hips && this.st.Hips.p.y < 0.24) { this.grzmot = true; this.na('upadek', this); }
      if (u.spokoj) { if (this.stan === 'spada') { this.stan = 'lezy'; this.lezy = 0; } this.lezy += dt; if (this.wstawaj && this.lezy > 0.9) this._wstan(); }
    } else if (this.stan === 'wstaje') {
      sampleClip(this.klip, this.t * 1.15, this.poza, false);
      if (this.t * 1.15 >= this.klip.duration) { // stoi: przejście do gardy
        blendPose(this.poza, this.poza, 0, this.pozaZ); this.mieszP = 0; const s = pozycjeStawow(this.poza, this._s0); _a.set(0, 0, 1).applyQuaternion(s.Hips.q); this._przestaw(s.Hips.p.clone(), V(0, s.Hips.p.y, -0.01), Math.atan2(_a.x, _a.z) + 0.3);
        this.stan = 'garda'; this.zdrowie = 1; this.przej = 1; this.t = 0; pozaZCelow(this._garda(this.tmp), this.poza); mieszajCele(this.tmp, this.tmp, 0, this.cele); this.na('wstal', this);
      }
    }
    if (this.mieszP < 1) { this.mieszP = Math.min(1, this.mieszP + dt / 0.5); const u = this.mieszP; blendPose(this.pozaZ, this.poza, u * u * (3 - 2 * u), this.pozaT); blendPose(this.pozaT, this.pozaT, 0, this.poza); }
    this._stawy(dt);
  }
  // wraca w stronę środka talerza płynnie, i tylko gdy stoi (leżące ciało zostaje tam, gdzie upadło)
  naTalerz(R, dt) { const p = this.grupa.position, r = Math.hypot(p.x, p.z); if (r > R && this.stoi) { const k = Math.max(R, r - 1.4 * dt) / r; p.x *= k; p.z *= k; } }
  // położenie stawu w układzie rodzica grupy
  staw(n, out = V()) { return out.copy(this.st[n].p).applyQuaternion(this.grupa.quaternion).add(this.grupa.position); }
  predkosc(n, out = V()) { if (!(this.dtP > 0)) return out.set(0, 0, 0); return out.subVectors(this.st[n].p, this.stP[n].p).multiplyScalar(1 / this.dtP).applyQuaternion(this.grupa.quaternion); }
}
export const CIALO = [['Head', 0.17, 0.09], ['Neck', 0.13, 0], ['Spine2', 0.2, 0.05], ['Spine1', 0.18, 0], ['Hips', 0.19, 0], ['LeftArm', 0.11, 0], ['RightArm', 0.11, 0], ['LeftUpLeg', 0.14, 0], ['RightUpLeg', 0.14, 0], ['LeftLeg', 0.12, 0], ['RightLeg', 0.12, 0], ['LeftFoot', 0.12, 0], ['RightFoot', 0.12, 0]];
// najbliższa część ciała od punktu (układ rodzica); null, gdy za daleko
export function dotknij(z, p, r) { let b = null, bd = 0; for (const [n, pr, dy] of CIALO) { z.staw(n, _a); _a.y += dy; const d = pr + r - _a.distanceTo(p); if (d > bd) { bd = d; b = n; } } return b; }

// ---------- sparing dwóch postaci ----------
export class Sparing {
  constructor(a, b, na) { this.z = [a, b]; this.na = na; this.cd = [0.8, 1.6]; this.wynik = [0, 0]; }
  reset(srodekZ = 0) { this.z.forEach((z, i) => { z.reset(); z.grupa.position.set(i ? 0.75 : -0.75, z.podloga, srodekZ); z.grupa.rotation.set(0, i ? -Math.PI / 2 : Math.PI / 2, 0); }); this.cd = [0.8, 1.4]; this.wynik = [0, 0]; }
  update(dt) {
    this.z.forEach((z, i) => {
      const o = this.z[1 - i], dx = o.grupa.position.x - z.grupa.position.x, dz = o.grupa.position.z - z.grupa.position.z, d = Math.hypot(dx, dz);
      // obrót do przeciwnika (nie w trakcie ciosu)
      if (z.stan === 'garda' || z.stan === 'ruch' && /krok|blok/.test(z.ruch)) { z.grupa.rotation.setFromQuaternion(z.grupa.quaternion, 'YXZ'); z.grupa.rotation.x = z.grupa.rotation.z = 0; z.grupa.rotation.y += kat(Math.atan2(dx, dz) - z.grupa.rotation.y) * Math.min(1, dt * 5); }
      this.cd[i] -= dt; if (!z.wolny) return;
      // obrona: czasem zdąży zareagować na nadchodzący cios
      if (o.stan === 'ruch' && RUCHY[o.ruch].cios && !o.unikany && o.t < RUCHY[o.ruch].cios[0] && d < 1.7) { o.unikany = true; const r = Math.random(); if (r < 0.28) { z.zagraj('blok'); return; } if (r < 0.4) { z.zagraj(RUCHY[o.ruch].gora ? 'odchylenie' : 'unik'); return; } }
      if (this.cd[i] > 0) return;
      if (!o.stoi) { if (d < 1.5) z.zagraj('krok_tyl'); this.cd[i] = 0.5 + Math.random() * 0.5; return; }
      if (d > 1.45) { z.zagraj(d > 1.75 && d < 2.3 && Math.random() < 0.2 ? 'z_wyskoku' : 'krok_przod'); this.cd[i] = 0.08; return; }
      if (d < 0.8) { z.zagraj(Math.random() < 0.5 ? 'krok_tyl' : Math.random() < 0.5 ? 'lokiec' : 'kolano'); this.cd[i] = 0.4; return; }
      const blisko = d < 1.12, los = Math.random(), wyb = blisko ? (los < 0.24 ? ['prosty_l'] : los < 0.42 ? ['prosty_l', 'prosty_p'] : los < 0.56 ? ['sierpowy'] : los < 0.66 ? ['podbrodkowy'] : los < 0.76 ? ['low_kick'] : los < 0.84 ? ['prosty_l', 'sierpowy', 'low_kick'] : los < 0.92 ? ['lokiec'] : ['kolano'])
        : los < 0.24 ? ['kop_przod'] : los < 0.44 ? ['okrezne'] : los < 0.56 ? ['boczne'] : los < 0.64 ? ['z_obrotu'] : los < 0.72 ? ['podciecie'] : los < 0.9 ? ['krok_przod', 'prosty_l', 'prosty_p'] : ['low_kick'];
      wyb.forEach((x) => z.zagraj(x)); this.cd[i] = 0.35 + Math.random() * 1.1;
    });
    // prawdziwe trafienia: pięść / stopa dotyka ciała przeciwnika
    this.z.forEach((z, i) => {
      if (z.stan !== 'ruch') { z.unikany = false; return; } const r = RUCHY[z.ruch]; if (z.t < dt * 1.5) z.unikany = false; if (!r.cios || z.trafil || z.t < r.cios[0] || z.t > r.cios[1]) return;
      const o = this.z[1 - i], p = z.staw(r.cios[2]); if (r.cios[2] === 'LeftHand' || r.cios[2] === 'RightHand') p.add(_b.set(0, 0, 0.08).applyQuaternion(z.grupa.quaternion));
      const n = dotknij(o, p, 0.09); if (!n) return; z.trafil = true;
      const kier = V(0, 0, 1).applyQuaternion(z.grupa.quaternion).multiplyScalar(1.4).add(z.predkosc(r.cios[2]).multiplyScalar(0.18)); const w = o.traf({ punkt: p, kier, sila: r.cios[3] * (0.8 + Math.random() * 0.35), staw: n, gora: r.gora, dol: r.dol });
      if (w === 'pada') this.wynik[i]++; this.na?.(w, { punkt: p, sila: r.cios[3], kto: i });
    });
    // nie przenikają się
    const [a, b] = this.z; if (a.stoi && b.stoi) { _a.subVectors(b.grupa.position, a.grupa.position).setY(0); const d = _a.length() || 1; if (d < 0.68) { const k = (0.68 - d) * 0.5 / d; a.grupa.position.addScaledVector(_a, -k); b.grupa.position.addScaledVector(_a, k); } }
    // nie schodzą z talerza
    for (const z of this.z) z.naTalerz(1.6, dt);
  }
}
