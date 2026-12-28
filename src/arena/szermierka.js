import * as THREE from 'three';
import { KOSTKA, GARDA } from '../character/walka.js';

// Sztuka szermiercza: dokąd dłonie chcą w danej chwili zaprowadzić miecz i jak pracuje przy tym całe ciało. Cięcie nie jest nagraną
// animacją, tylko łukiem liczonym do konkretnego punktu na ciele przeciwnika, pod dowolnym kątem: najpierw ruszają biodra, za nimi barki,
// ręce i na końcu klinga. Samą klingę prowadzi potem fizyka (klinga.js), więc cel i to, co naprawdę się stanie, to dwie różne rzeczy.
// Układ postaci: przód +Z, lewa strona +X, metry dla wzrostu 1,75 m.
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), klam = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
const _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _q = Q(), _m = new THREE.Matrix4(), sm = (u) => { u = klam(u, 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, t) => a + (b - a) * t;
const BC = V(0, 1.34, 0.05);       // środek, wokół którego krążą ręce (mostek)
// obrót miecza z kierunku klingi i kierunku ostrza
export function obrotMiecza(d, e, out) { _y.copy(d).normalize(); _z.copy(e).negate(); _z.addScaledVector(_y, -_z.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0).addScaledVector(_y, -_y.x); _z.normalize(); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
// postawa: chwyt, obrót miecza i ułożenie ciała: cy/cp/cr klatka (skręt w lewo, pochylenie, przechył), hy biodra, hx/hz/hd przesunięcie bioder, zw — obniżenie
const CIALO0 = () => ({ cy: 0, cp: 0.08, cr: 0, hy: 0, hx: 0, hz: 0, hd: 0 });
export const nowaPoza = () => ({ g: V(), q: Q(), b: CIALO0() });
const kopiuj = (a, o) => { o.g.copy(a.g); o.q.copy(a.q); Object.assign(o.b, a.b); return o; };
const mieszaj = (a, b, u, o) => { o.g.lerpVectors(a.g, b.g, u); o.q.slerpQuaternions(a.q, b.q, u); for (const k in a.b) o.b[k] = mix(a.b[k], b.b[k], u); return o; };
const P = (g, d, e, b = {}) => ({ g: V(...g), q: obrotMiecza(V(...d), V(...e), Q()), b: { ...CIALO0(), ...b } });
// gardy; b — skręt klatki względem ustawienia nóg
export const GARDY = {
  srodek: P([-0.06, 1.04, 0.33], [0.08, 0.5, 0.86], [0, -0.86, 0.5], { cy: -0.12 }),
  gora: P([-0.21, 1.41, 0.13], [-0.16, 0.86, -0.42], [0.1, 0.42, 0.86], { cy: -0.38, cp: 0.04 }),
  lewa: P([0.17, 1.36, 0.16], [0.22, 0.84, -0.44], [-0.1, 0.44, 0.86], { cy: 0.34, cp: 0.05 }),
  wol: P([-0.22, 1.56, 0.17], [0.16, -0.12, 0.98], [0.25, 0.95, 0.1], { cy: -0.42, cp: 0.1 }),
  dol: P([0.0, 0.88, 0.32], [0.06, -0.4, 0.9], [0, -0.9, -0.4], { cy: 0.02, cp: 0.14, hd: 0.03 }),
  ogon: P([-0.24, 0.96, 0.02], [-0.3, -0.3, -0.85], [-0.2, -0.9, 0.3], { cy: -0.62, cp: 0.12, hd: 0.03 }),
};
// garda gracza na komputerze: wyżej i lekko w poprzek, żeby było widać dłonie i klingę
GARDY.gracz = P([-0.1, 1.27, 0.46], [0.36, 0.72, 0.59], [0.3, -0.69, 0.66], { cy: -0.12 });
GARDY.gracz1 = P([-0.17, 1.27, 0.46], [0.3, 0.74, 0.6], [0.3, -0.67, 0.68], { cy: 0.24, cp: 0.06 });
GARDY.srodek1 = P([-0.17, 1.08, 0.3], [0.1, 0.48, 0.87], [0, -0.87, 0.48], { cy: 0.3, cp: 0.06 });
GARDY.gora1 = P([-0.26, 1.46, 0.16], [0.05, 0.92, -0.2], [0, 0.2, 0.95], { cy: 0.02, cp: 0.04 });
GARDY.dol1 = P([-0.24, 0.92, 0.26], [0.12, -0.35, 0.92], [0, -0.92, -0.35], { cy: 0.25, cp: 0.12 });

export class Szermierka {
  // D: dane miecza (dl — od chwytu do sztychu), oburacz
  constructor() { this.cel = nowaPoza(); this.z = nowaPoza(); this.tmp = nowaPoza(); this.t2 = nowaPoza(); this.garda = 'srodek'; this.a = null; this.czas = Math.random() * 20; this.dl = 0.98; this.oburacz = true; this.drz = 0; this.oddech = 1; this.p = 1; this.pT = 0.3; kopiuj(GARDY.srodek, this.cel); }
  reset(g = 'srodek') { this.garda = g; this.a = null; this.p = 1; kopiuj(this._g(g), this.cel); }
  _g(n) { return !this.oburacz && GARDY[n + '1'] || GARDY[n]; }
  get wolny() { return !this.a; }
  // faza ciosu: zamach | ciecie | po | null
  get faza() { const a = this.a; return a && (a.typ === 'ciecie' || a.typ === 'pchniecie') ? a.t < a.tz ? 'zamach' : a.t < a.tz + a.tc ? 'cios' : 'po' : null; }
  get doUderzenia() { const a = this.a; return a && a.tz !== undefined ? a.tz + a.tc * a.ui - a.t : 9; }
  _start(a) { kopiuj(this.cel, this.z); a.t = 0; this.a = a; return a; }
  ustawGarde(n, T = 0.32) { if (this.garda === n && !this.a) return; this.garda = n; if (this.a) return; kopiuj(this.cel, this.z); this.p = 0; this.pT = T; }
  // cięcie: kat — dokąd leci klinga widziana oczami walczącego (0 = w dół, π/2 = w jego lewo, −π/2 = w prawo, π = w górę); T — punkt trafienia
  tnij(kat, T, { tz = 0.34, tc = 0.27, tp = 0.36, trzymaj = false, sila = 1 } = {}) { const a = this._start({ typ: 'ciecie', kat, T: V().copy(T), tz, tc, tp, trzymaj, sila, ui: 0.68, d: V(), f: V() }); this._plan(a); return a; }
  // nowy punkt trafienia w trakcie zamachu (przeciwnik się ruszył)
  celuj(T, ile = 1) { const a = this.a; if (!a?.T || this.faza === 'po') return; a.T.lerp(T, ile); if (a.typ === 'ciecie') this._plan(a); else this._planP(a); }
  _plan(a) {
    const f = a.f.copy(a.T).sub(BC), D0 = f.length(); f.normalize(); a.d.set(Math.sin(a.kat), -Math.cos(a.kat), 0); a.d.addScaledVector(f, -a.d.dot(f)).normalize(); const s = 0.74 * this.dl, mx = this.oburacz ? 0.5 : 0.6, r = klam(D0 - s * 0.985, 0.27, mx), D = klam(D0, Math.abs(r - s) + 0.02, r + s - 0.002);
    a.r = r; a.gam = Math.acos(klam((r * r + D * D - s * s) / (2 * r * D), -1, 1)); a.del = Math.asin(klam(r * Math.sin(a.gam) / s, -1, 1)); a.brak = D0 - (mx + s);
  }
  // ułożenie miecza i ciała w punkcie p cięcia (0 — zamach, pi — trafienie, 1 — koniec)
  _tor(a, p, out) {
    const pi = 0.62, w = p < pi ? p / pi : (p - pi) / (1 - pi), dol = -a.d.y, bok = a.d.x, b0 = -2.25 - 0.25 * a.sila, g0 = -1.2, bb = p < pi ? mix(b0, -a.del, Math.pow(w, 1.12)) : mix(-a.del, 1.0, w), gg = p < pi ? mix(g0, a.gam, Math.pow(w, 0.86)) : mix(a.gam, a.gam + 0.55, w), r = p < pi ? mix(0.33, a.r, sm(w)) : mix(a.r, a.r * 0.8, w);
    out.g.copy(BC).addScaledVector(a.f, r * Math.cos(gg)).addScaledVector(a.d, r * Math.sin(gg)); _a.copy(a.f).multiplyScalar(Math.cos(bb)).addScaledVector(a.d, Math.sin(bb)); _b.copy(a.f).multiplyScalar(-Math.sin(bb)).addScaledVector(a.d, Math.cos(bb));
    // klinga omija własną głowę: przy zamachu znad głowy schodzi na zewnątrz
    if (_a.z < 0.1) { const k = klam((0.1 - _a.z) * 0.5, 0, 0.4); _a.x += (bok > 0.05 ? -1 : bok < -0.05 ? 1 : -1) * k * 0.6; out.g.z += k * 0.12; } obrotMiecza(_a, _b, out.q);
    // biodra wyprzedzają barki, barki wyprzedzają dłonie
    const hp = klam(p + 0.16, 0, 1), cp = klam(p + 0.06, 0, 1), b = out.b; b.hy = mix(-0.3, 0.42, sm(hp)) * bok; b.cy = mix(-0.75, 0.62, sm(cp)) * bok; b.cp = 0.02 + mix(-0.12, 0.26, sm(cp)) * (0.4 + 0.6 * Math.max(0, dol)) + (dol < -0.2 ? mix(0.22, -0.02, sm(cp)) : 0); b.cr = mix(0.1, -0.1, sm(cp)) * bok; b.hx = mix(-0.05, 0.04, sm(hp)) * bok; b.hz = mix(-0.07, 0.1, sm(hp)); b.hd = mix(0.02, 0.06, sm(hp)) + (a.T.y < 0.9 ? 0.1 * sm(p * 1.4) : 0); return out;
  }
  pchnij(T, { tz = 0.24, tc = 0.2, tp = 0.34, trzymaj = false } = {}) { const a = this._start({ typ: 'pchniecie', T: V().copy(T), tz, tc, tp, trzymaj, ui: 0.85, A: nowaPoza(), B: nowaPoza() }); this._planP(a); return a; }
  _planP(a) {
    const wys = a.T.y > 1.38, s = _a.set(this.oburacz ? -0.1 : -0.2, wys ? 1.44 : 1.1, 0.1), f = _b.copy(a.T).sub(s).normalize(), L = a.T.distanceTo(s), r = klam(L - this.dl * 0.86, 0.12, this.oburacz ? 0.52 : 0.62); a.brak = L - (this.oburacz ? 0.52 : 0.62) - this.dl; _c.set(0.35, wys ? 0.9 : -0.9, 0);
    a.A.g.copy(s).addScaledVector(f, 0.05).add(_x.set(-0.07, wys ? 0.05 : -0.07, -0.04)); obrotMiecza(f, _c, a.A.q); a.B.g.copy(s).addScaledVector(f, r).lerp(_x.set(0, a.T.y > 1.3 ? 1.38 : 1.22, 0).addScaledVector(f, r), 0.35); obrotMiecza(_x.copy(a.T).addScaledVector(f, 0.12).sub(a.B.g), _c, a.B.q);
    Object.assign(a.A.b, { cy: -0.55, cp: 0.05, cr: 0, hy: -0.35, hx: 0, hz: -0.08, hd: 0.03 }); Object.assign(a.B.b, { cy: this.oburacz ? 0.12 : 0.6, cp: 0.24, cr: 0, hy: 0.12, hx: 0, hz: 0.18, hd: 0.09 });
  }
  // zasłona: klinga staje w poprzek toru cudzego cięcia. X — gdzie ma się z nim zderzyć, m — kierunek klingi, e — skąd nadchodzi cios
  zaslon(X, m, e, { T = 0.13, trwa = 0.5 } = {}) {
    let a = this.a; if (a?.typ !== 'zaslona') a = this._start({ typ: 'zaslona', B: nowaPoza() }); else if (a.t > a.T) { kopiuj(this.cel, this.z); a.t = 0; } a.T = T; a.trwa = trwa; const B = a.B; B.g.copy(X).addScaledVector(m, -0.3 * this.dl); B.g.x = klam(B.g.x, -0.42, 0.38); B.g.y = klam(B.g.y, 0.72, 1.74); B.g.z = klam(B.g.z, 0.24, 0.5);
    obrotMiecza(_a.copy(m), _b.copy(e), B.q); Object.assign(B.b, { cy: klam(B.g.x * 1.1, -0.45, 0.45), cp: B.g.y > 1.4 ? -0.02 : 0.12, cr: 0, hy: 0, hx: -klam(X.x, -0.3, 0.3) * 0.16, hz: -0.07, hd: B.g.y > 1.45 ? 0.08 : B.g.y < 0.9 ? 0.05 : 0.03 }); return a;
  }
  // miecz trafił w coś twardego: dłonie przestają go pchać i wracają do postawy
  odbij(p, q, T = 0.16) { const a = this.a; if (!a || a.typ === 'zaslona') return; const n = this._start({ typ: 'odbity', T, B: nowaPoza() }); n.B.g.copy(p); n.B.q.copy(q); Object.assign(n.B.b, this.cel.b); n.B.b.hz -= 0.05; return n; }
  // poprowadzenie miecza w dowolne ułożenie (przeciąganie broni z rany, poddanie się)
  prowadz(g, d, e, b, T = 0.3, trwa = 9) { const a = this._start({ typ: 'wolny', T, trwa, B: nowaPoza() }); a.B.g.copy(g); obrotMiecza(d, e, a.B.q); Object.assign(a.B.b, b); return a; }
  koniec(T = 0.3) { if (!this.a) return; this.a = null; kopiuj(this.cel, this.z); this.p = 0; this.pT = T; }
  zwolnij() { if (this.a) this.a.trzymaj = false; }
  krok(dt, tempo = 1) {
    this.czas += dt; const o = this.cel; dt *= tempo; const a = this.a; if (!a) {
      const G = this._g(this.garda); if (this.p < 1) { this.p = Math.min(1, this.p + dt / this.pT); mieszaj(this.z, G, sm(this.p), o); } else kopiuj(G, o);
      const t = this.czas, k = this.oddech; o.g.x += 0.012 * k * Math.sin(t * 1.13 + 1); o.g.y += 0.011 * k * Math.sin(t * 1.9); o.g.z += 0.014 * k * Math.sin(t * 1.47 + 2); o.b.cp += 0.018 * k * Math.sin(t * 1.9 + 0.4); o.b.cy += 0.035 * k * Math.sin(t * 0.9); o.b.hx += 0.016 * k * Math.sin(t * 1.05); o.b.hd += 0.007 * k * Math.sin(t * 2.1); _a.set(Math.sin(t * 1.31), Math.sin(t * 0.83 + 2) * 0.7, Math.sin(t * 1.77)).multiplyScalar(0.035 * k + this.drz * 0.05); o.q.premultiply(_q.setFromAxisAngle(_b.copy(_a).normalize(), _a.length())); return o;
    }
    a.t += dt; const t = a.t; if (a.typ === 'ciecie' || a.typ === 'pchniecie') {
      const ci = a.typ === 'ciecie'; if (t < a.tz || a.trzymaj) { if (a.trzymaj) a.t = Math.min(t, a.tz); const u = sm(a.t / a.tz); if (ci) this._tor(a, 0, this.tmp); else kopiuj(a.A, this.tmp); mieszaj(this.z, this.tmp, u, o); // dłonie idą do zamachu łukiem, a nie na skróty przez ciało
        o.g.z += Math.sin(u * Math.PI) * 0.07; }
      else if (t < a.tz + a.tc) { const u = (t - a.tz) / a.tc; if (ci) this._tor(a, 1.55 * u * u - 0.55 * u * u * u * u, o); else mieszaj(a.A, a.B, u * u * (2.4 - 1.4 * u), o); }
      else { if (ci) this._tor(a, 1, o); else kopiuj(a.B, o); if (a.dalej) { const f = a.dalej; this.a = null; f(); return o; } const u = (t - a.tz - a.tc) / a.tp; if (u > (ci ? 0.12 : 0.05)) { this.koniec(a.tp); } }
      return o;
    }
    if (a.typ === 'zaslona') { mieszaj(this.z, a.B, sm(t / a.T), o); if (t > a.T + a.trwa) this.koniec(0.28); return o; }
    if (a.typ === 'odbity') { mieszaj(this.z, a.B, sm(t / 0.05), o); if (t > a.T) { if (a.dalej) { const f = a.dalej; this.a = null; f(); return o; } this.koniec(0.26); } return o; }
    mieszaj(this.z, a.B, sm(t / a.T), o); if (t > a.T + a.trwa) this.koniec(0.35); return o;
  }
}
// gdzie i jak ustawić klingę na drodze cudzego cięcia (układ postaci). p — przewidziany punkt trafienia, v — kierunek ruchu cudzej klingi, k — jej kierunek, teraz — obecny kierunek mojej
export function liniaZaslony(p, v, k, teraz, out) {
  const m = out.m, X = out.X; m.crossVectors(v, k); if (m.lengthSq() < 0.05) m.set(0, 1, 0).addScaledVector(v, -v.y); m.normalize(); const nisko = p.y < 0.85; if (m.dot(teraz) * 0.7 + m.y * (nisko ? -1.4 : 1) + (Math.abs(m.y) < 0.4 ? m.x * 0.5 : 0) < 0) m.negate(); m.z += 0.3; m.normalize();
  X.copy(p).addScaledVector(v, -0.2); X.z = Math.max(X.z, 0.34) + 0.08; out.e.copy(v).negate(); return out;
}

// ---------- nogi ----------
// Stopa stojąca na ziemi nie rusza się z miejsca: postać robi krok dopiero wtedy, gdy ciało odejdzie od stóp. Położenia trzymane są w świecie.
const ST = { L: { L: [0.12, 0.25, 0.12], R: [-0.15, -0.25, -0.8] }, R: { R: [-0.12, 0.25, -0.12], L: [0.15, -0.25, 0.8] } };
export class Nogi {
  constructor(na = null) { this.S = { L: { x: 0, z: 0, a: 0, t: 1, T: 0.25 }, R: { x: 0, z: 0, a: 0, t: 1, T: 0.25 } }; this.przod = 'L'; this.na = na; this.ost = 'R'; this.szer = 1; this.bio = 0; this.hx = 0; this.stab = 1; }
  // cel stopy w świecie
  _cel(s, p, yaw, sk, v, wyp, o) { const q = ST[this.przod][s], z = q[1] * this.szer * (v ? klam(1.1 - Math.hypot(v.x, v.z) * 0.12, 0.6, 1) : 1), x = q[0], c = Math.cos(yaw), n = Math.sin(yaw); o.x = p.x + (x * c + z * n) * sk + v.x * wyp; o.z = p.z + (-x * n + z * c) * sk + v.z * wyp; o.a = yaw + q[2]; return o; }
  ustaw(p, yaw, sk) { for (const s of ['L', 'R']) { this._cel(s, p, yaw, sk, { x: 0, z: 0 }, 0, this.S[s]); this.S[s].t = 1; } }
  // stopy z ciała, które przed chwilą liczyła fizyka
  zStawow(z) { for (const [s, n] of [['L', 'LeftFoot'], ['R', 'RightFoot']]) { const f = this.S[s]; z.staw(n, _a); f.x = _a.x; f.z = _a.z; f.t = 1; f.a = z.grupa.rotation.y + ST[this.przod][s][2]; } }
  krok(dt, p, yaw, v, sk) {
    const sp = Math.hypot(v.x, v.z), L = this.S.L, R = this.S.R, o = this._o ??= {}; for (const s of ['L', 'R']) { const f = this.S[s]; if (f.t >= 1) continue; const u0 = f.t; f.t = Math.min(1, f.t + dt / f.T); if (f.t < 0.75) { this._cel(s, p, yaw, sk, v, (1 - f.t) * f.T + 0.3 * f.T + 0.04, o); const k = Math.min(1, dt * 14); f.bx += (o.x - f.bx) * k; f.bz += (o.z - f.bz) * k; f.ba += wrap(o.a - f.ba) * k; } const e = sm(f.t); f.x = f.ax + (f.bx - f.ax) * e; f.z = f.az + (f.bz - f.az) * e; f.a = f.aa + wrap(f.ba - f.aa) * e; if (f.t >= 1 && u0 < 1) this.na?.(s, Math.hypot(f.bx - f.ax, f.bz - f.az), f); }
    const wol = (f) => f.t >= 1 || sp > 1.7 && f.t > 0.72; if (L.t >= 1 && wol(R) || R.t >= 1 && wol(L)) {
      let w = null, wd = 0; const T = klam(0.3 - sp * 0.05, 0.17, 0.3); for (const s of ['L', 'R']) { const f = this.S[s]; if (f.t < 1) continue; this._cel(s, p, yaw, sk, v, T * 0.6 + 0.04, o); const ex = o.x - f.x, ez = o.z - f.z, e = Math.hypot(ex, ez) + Math.max(0, Math.abs(wrap(o.a - f.a)) - 0.35) * 0.35 + (s !== this.ost && sp > 0.5 ? 0.05 : 0), pr = sp > 0.25 ? 0.09 : 0.13; if (e > pr && e > wd) { wd = e; w = s; } }
      if (w) { const f = this.S[w]; if (wd > 1.1) { this.ustaw(p, yaw, sk); } else { this._cel(w, p, yaw, sk, v, T * 1.3 + 0.04, o); f.t = 0; f.T = T; f.ax = f.x; f.az = f.z; f.aa = f.a; f.bx = o.x; f.bz = o.z; f.ba = o.a; f.dl = Math.hypot(o.x - f.x, o.z - f.z); this.ost = w; } }
    }
  }
  // stopy i biodra do celów kinematyki; b — ułożenie ciała z Szermierki
  cele(out, p, yaw, sk, b, dt) {
    const c = Math.cos(yaw), n = Math.sin(yaw); let hx = 0, hz = 0, wy = 0.9 - b.hd, sw = 0; for (const s of ['L', 'R']) { const f = this.S[s], F = out['f' + s], dx = (f.x - p.x) / sk, dz = (f.z - p.z) / sk; F[0] = dx * c - dz * n; F[2] = dx * n + dz * c; const u = f.t, up = u < 1 ? Math.sin(Math.PI * Math.pow(u, 0.85)) : 0, tyl = this.przod !== s ? 1 : 0; F[1] = KOSTKA + up * (0.045 + 0.13 * Math.min(0.7, f.dl || 0)) + 0.018 * tyl * (1 - up); F[3] = (u < 1 ? Math.sin(Math.PI * Math.min(1, u * 1.6)) * 0.45 * (u < 0.62 ? 1 : 0) - (u > 0.5 ? 0.22 * Math.sin(Math.PI * (u - 0.5) * 2) : 0) : 0) + 0.15 * tyl * (1 - up); F[4] = klam(wrap(f.a - yaw), -1.3, 1.3); const w = u < 1 ? 0.25 + 0.25 * Math.abs(1 - 2 * u) : 1; hx += F[0] * w; hz += F[2] * w; sw += w; const K = out['k' + s]; K[0] = Math.sin(F[4]) * 0.9 + (s === 'L' ? 0.1 : -0.1); K[1] = 0; K[2] = Math.max(0.35, Math.cos(F[4])); }
    hx = klam(hx / sw * 0.55, -0.14, 0.14); hz = klam(hz / sw * 0.5, -0.16, 0.16); const k = Math.min(1, dt * 9); this.hx += (hx - this.hx) * k; this.hz = (this.hz || 0) + (hz - (this.hz || 0)) * k; out.h[0] = this.hx + b.hx; out.h[2] = this.hz + b.hz - 0.01;
    for (const s of ['L', 'R']) { const F = out['f' + s], ex = out.h[0] + (s === 'L' ? 0.09 : -0.09) - F[0], ez = out.h[2] - F[2], l = 0.79 * 0.79 - ex * ex - ez * ez; wy = Math.min(wy, F[1] + Math.sqrt(Math.max(0.09, l)) + 0.05); } this.wy = this.wy === undefined || Math.abs(this.wy - wy) > 0.35 ? wy : this.wy + (wy - this.wy) * Math.min(1, dt * 16); out.h[1] = Math.min(this.wy, wy + 0.015); const st = this.przod === 'L' ? -1 : 1; this.st = (this.st ?? st) + (st - (this.st ?? st)) * Math.min(1, dt * 7); out.hr[0] = 0.05 + b.cp * 0.35; out.hr[1] = this.st * 0.34 + b.hy; out.hr[2] = 0; out.c[0] = b.cp; out.c[1] = this.st * 0.16 + b.cy; out.c[2] = b.cr;
  }
}

// ---------- ręce ----------
// Dłonie leżą dokładnie na rękojeści: barki i łokcie liczone na nowo z miejsca, w którym miecz naprawdę jest. Zwraca, ile zabrakło do chwytu (m, układ postaci)
const LA = 0.28, LF = 0.25, _u = V(), _v = V(), _w = V(), _n = V(), _qa = Q(), _qf = Q(), _ip = Q();
export function reka(st, rot, S, cel, qd, lok, waga = 1) {
  const s = S === 'Left' ? 1 : -1, B = st[S + 'Arm'].p, d = _u.copy(cel).sub(B); let l = d.length(), brak = 0; if (l > LA + LF - 0.004) { brak = l - (LA + LF - 0.004); l = LA + LF - 0.004; } if (l < 0.09) l = 0.09; d.normalize(); const a = (LA * LA - LF * LF + l * l) / (2 * l), h = Math.sqrt(Math.max(0, LA * LA - a * a)); _v.copy(lok).addScaledVector(d, -lok.dot(d)); if (_v.lengthSq() < 1e-5) _v.set(0, -1, 0).addScaledVector(d, d.y); _v.normalize();
  const L = _w.copy(B).addScaledVector(d, a).addScaledVector(_v, h), D = _n.copy(B).addScaledVector(d, l); // łokieć i dłoń
  _x.subVectors(L, B).normalize(); _z.copy(_v).negate(); _z.addScaledVector(_x, -_z.dot(_x)); if (_z.lengthSq() < 1e-6) _z.set(0, 1, 0).addScaledVector(_x, -_x.y); _z.normalize(); _x.multiplyScalar(s); _y.crossVectors(_z, _x); _qa.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); _a.subVectors(D, L).normalize(); _x.copy(_a).multiplyScalar(s); _z.crossVectors(_x, _y).normalize(); _b.crossVectors(_z, _x); _qf.setFromRotationMatrix(_m.makeBasis(_x, _b, _z));
  // skręt dłoni: połowę bierze na siebie przedramię
  _q.copy(_qf).invert().multiply(qd); const tw = wrap(2 * Math.atan2(_q.x, _q.w)); _qf.multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), klam(tw * 0.6, -1.6, 1.6)));
  const pa = st[S + 'Shoulder'].q; if (waga < 1) { _qa.slerp(st[S + 'Arm'].q, 1 - waga); } rot[S + 'Arm'].copy(_ip.copy(pa).invert()).multiply(_qa); rot[S + 'ForeArm'].copy(_ip.copy(_qa).invert()).multiply(_qf); rot[S + 'Hand'].copy(_ip.copy(_qf).invert()).multiply(qd); st[S + 'Arm'].q.copy(_qa); st[S + 'ForeArm'].p.copy(L); st[S + 'ForeArm'].q.copy(_qf); st[S + 'Hand'].p.copy(D); st[S + 'Hand'].q.copy(qd); return brak;
}
void GARDA;
