import * as THREE from 'three';

// Miecz jako prawdziwa, sztywna rzecz: ma masę, środek ciężkości i bezwładność, a dłoń prowadzi go ograniczoną siłą. Dlatego ciężki miecz
// spóźnia się za ręką, zatrzymuje na cudzej klindze, ześlizguje się po niej do jelca i odbija po mocnej zasłonie. Nic tu nie jest odgrywane.
// Układ miecza: dłoń (chwyt) w początku, klinga wzdłuż +Y, ostrze w stronę −Z, jelec wzdłuż Z.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _g = V(), _h = V(), _q = Q(), OY = V(0, 1, 0), OZ = V(0, 0, 1);
export const H = 1 / 480;      // krok obliczeń klingi (s)

// najbliższe punkty dwóch odcinków a→b i c→d: [położenie na pierwszym, na drugim]; wynik w S
const S = { s: 0, t: 0, p: V(), q: V(), d: 0 }, d1 = V(), d2 = V(), r0 = V();
export function odcinki(a, b, c, d) {
  d1.subVectors(b, a); d2.subVectors(d, c); r0.subVectors(a, c); const A = d1.dot(d1), E = d2.dot(d2), F = d2.dot(r0), C = d1.dot(r0), B = d1.dot(d2), N = A * E - B * B;
  let s = N > 1e-9 ? klam((B * F - C * E) / N, 0, 1) : 0, t = E > 1e-9 ? (B * s + F) / E : 0; if (t < 0) { t = 0; s = A > 1e-9 ? klam(-C / A, 0, 1) : 0; } else if (t > 1) { t = 1; s = A > 1e-9 ? klam((B - C) / A, 0, 1) : 0; }
  S.s = s; S.t = t; S.p.copy(a).addScaledVector(d1, s); S.q.copy(c).addScaledVector(d2, t); S.d = S.p.distanceTo(S.q); return S;
}

export class Klinga {
  constructor(D) { this.q = Q(); this.c = V(); this.v = V(); this.w = V(); this.P0 = V(); this.P1 = V(); this.Q0 = Q(); this.Q1 = Q(); this.Vt = V(); this.Wt = V(); this.Fs = V(); this.trzym = true; this.zwarcie = 0; this.spi = false; this.a = V(); this.b = V(); this.ga = V(); this.gb = V(); this.rana = new Map(); this.w0 = null; this.nowa(D); }
  // D: m — masa (kg), sc — środek ciężkości nad dłonią (m), I — bezwładność względem środka ciężkości, dl — długość od dłoni do sztychu, y0 — jelec
  nowa(D) {
    this.D = D; const mh = D.rece ?? 0.75, M = this.M = D.m + mh; this.sc = D.m * D.sc / M; this.It = D.I + D.m * (D.sc - this.sc) ** 2 + mh * this.sc ** 2; this.Ia = 0.0016 + mh * 0.0012; this.Mw = D.m; this.Iw = D.I; this.scT = this.sc; this.MT = M; this.ItT = this.It;
  }
  // puszczony miecz waży tylko tyle, ile sam miecz
  pusc() { const g = this.chwyt(V()), v = this.vPkt(this.pkt(this.D.sc, _a), V()); this.trzym = false; this.M = this.Mw; this.sc = this.D.sc; this.It = this.Iw; this.c.copy(g).add(_a.set(0, this.sc, 0).applyQuaternion(this.q)); this.v.copy(v); this.spi = false; this.lezy = 0; this.w0 = null; }
  wez() { const g = this.chwyt(V()); this.trzym = true; this.M = this.MT; this.sc = this.scT; this.It = this.ItT; this.ustaw(g, this.q.clone()); this.spi = false; }
  ustaw(g, q) { this.q.copy(q); this.c.set(0, this.sc, 0).applyQuaternion(q).add(g); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.P0.copy(g); this.P1.copy(g); this.Q0.copy(q); this.Q1.copy(q); this.Vt.set(0, 0, 0); this.Wt.set(0, 0, 0); this.rana.clear(); this.w0 = null; this.odcinki(); }
  // obrót całego gracza (skok gałką) o kąt a wokół (x, z): miecz jedzie razem z nim, bez zamachu
  zabierz(a, x, z) { _q.setFromAxisAngle(OY, a); for (const p of [this.c, this.P0, this.P1]) { p.x -= x; p.z -= z; p.applyQuaternion(_q); p.x += x; p.z += z; } for (const d of [this.v, this.w, this.Vt, this.Wt]) d.applyQuaternion(_q); for (const q of [this.q, this.Q0, this.Q1]) q.premultiply(_q); this.odcinki(); }
  chwyt(out) { return out.set(0, -this.sc, 0).applyQuaternion(this.q).add(this.c); }
  pkt(y, out, z = 0) { return out.set(0, y - this.sc, z).applyQuaternion(this.q).add(this.c); }
  os(out) { return out.set(0, 1, 0).applyQuaternion(this.q); }
  ostrze(out) { return out.set(0, 0, -1).applyQuaternion(this.q); }
  vPkt(p, out) { return out.copy(this.w).cross(_h.subVectors(p, this.c)).add(this.v); }
  // odcinki klingi i jelca w świecie
  odcinki() { const D = this.D; this.pkt(D.y0, this.a); this.pkt(D.dl, this.b); this.pkt(D.y0, this.ga, D.jelec); this.pkt(D.y0, this.gb, -D.jelec); }
  odwI(t, out) { this.os(_g); const ax = t.dot(_g); return out.copy(t).addScaledVector(_g, -ax).divideScalar(this.It).addScaledVector(_g, ax / this.Ia); }
  // odwrotność masy, jaką klinga stawia w punkcie p w kierunku n
  odwM(p, n) { _d.subVectors(p, this.c); _e.crossVectors(_d, n); this.odwI(_e, _f); return 1 / this.M + _f.cross(_d).dot(n); }
  impuls(p, J) { this.v.addScaledVector(J, 1 / this.M); _d.subVectors(p, this.c).cross(J); this.w.add(this.odwI(_d, _f)); }
  // nowy cel dłoni na tę klatkę
  cel(g, q, dt) {
    this.P0.copy(this.P1); this.Q0.copy(this.Q1); this.P1.copy(g); this.Q1.copy(q); if (this.Q0.dot(this.Q1) < 0) this.Q1.set(-this.Q1.x, -this.Q1.y, -this.Q1.z, -this.Q1.w); if (dt < 1e-5) return;
    this.Vt.subVectors(this.P1, this.P0).divideScalar(dt).clampLength(0, 14); _q.copy(this.Q0).invert().premultiply(this.Q1); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = Math.hypot(_q.x, _q.y, _q.z); this.Wt.set(_q.x, _q.y, _q.z).multiplyScalar(s > 1e-6 ? 2 * Math.atan2(s, _q.w) / s / dt : 0).clampLength(0, 45);
  }
  // dłoń ciągnie miecz do celu; u — część klatki (0–1), Fm, Tm — największa siła (N) i moment (N·m), f — jak żwawo (Hz)
  prowadz(h, u, Fm, Tm, f = 9) {
    const om = f * 6.2832, z = 1.8 * om; this.chwyt(_a); this.vPkt(_a, _b); _c.lerpVectors(this.P0, this.P1, u).sub(_a).multiplyScalar(om * om).addScaledVector(_b.negate().add(this.Vt), z).multiplyScalar(this.M).clampLength(0, Fm); this.Fs.lerp(_c, 0.08);
    // moment: obrót do celu; dłoń sama wyrównuje to, że ciągnie za koniec, a nie za środek
    _q.slerpQuaternions(this.Q0, this.Q1, u).multiply(_qi.copy(this.q).invert()); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = Math.hypot(_q.x, _q.y, _q.z), k = s > 1e-6 ? 2 * Math.atan2(s, _q.w) / s : 0;
    _b.set(_q.x, _q.y, _q.z).multiplyScalar(k * om * om).addScaledVector(_d.subVectors(this.Wt, this.w), z); this.os(_g); const ax = _b.dot(_g); _b.addScaledVector(_g, -ax).multiplyScalar(this.It).clampLength(0, Tm); _b.addScaledVector(_g, klam(ax * this.Ia, -Tm * 0.35, Tm * 0.35));
    this.v.addScaledVector(_c, h / this.M); this.w.add(this.odwI(_b.multiplyScalar(h), _f));
  }
  ruszaj(h) {
    const sp = this.w.length(); if (sp > 60) this.w.multiplyScalar(60 / sp); this.v.clampLength(0, 25); this.c.addScaledVector(this.v, h); if (sp > 1e-6) { const k = Math.min(sp, 60) * h; this.q.premultiply(_q.setFromAxisAngle(_a.copy(this.w).normalize(), k)).normalize(); } this.odcinki();
  }
  // wolny (upuszczony) miecz: spada i kładzie się na podłodze y
  spada(h, y) {
    if (this.spi) return 0; this.v.y -= 9.81 * h; this.ruszaj(h); let ud = 0, dot = 0; const D = this.D; for (const [l, z] of [[D.dl, 0], [D.glow, 0], [D.y0, D.jelec], [D.y0, -D.jelec], [D.dl * 0.5, 0]]) {
      const p = this.pkt(l, _p, z), g = y + 0.012 - p.y; if (g <= 0) continue; dot++; this.vPkt(p, _r); const vn = _r.y, K = this.odwM(p, OY); if (vn < 0) { const j = -(1 + (vn < -1 ? 0.32 : 0)) * vn / K; ud = Math.max(ud, -vn); this.impuls(p, _j.set(0, j, 0)); this.vPkt(p, _r).y = 0; const vt = _r.length(); if (vt > 1e-4) { const kt = this.odwM(p, _r.divideScalar(vt)), jt = Math.min(vt / kt, 0.45 * j); this.impuls(p, _j.copy(_r).multiplyScalar(-jt)); } } this.c.y += g * 0.4; }
    if (dot) { this.w.multiplyScalar(1 - 3 * h); this.v.multiplyScalar(1 - 1.5 * h); if (this.v.lengthSq() < 0.02 && this.w.lengthSq() < 0.15 && dot > 1) { this.lezy += h; if (this.lezy > 0.25) this.spi = true; } else this.lezy = 0; } return ud;
  }
}
const _qi = Q(), _p = V(), _r = V(), _j = V(), _n = V(), _u = V(), _v = V();

// ---------- klinga o klingę ----------
// Pary: klinga–klinga i jelec–klinga. Każda pamięta, po której stronie siebie były, więc nawet bardzo szybkie cięcie nie przeskoczy przez zasłonę.
export class Zderzenia {
  constructor() { this.L = [0, 1, 2].map(() => ({ n: V(), ok: false })); this.kon = 0; this.p = V(); this.n = V(); this.v = 0; this.J = 0; this.sA = 0; this.sB = 0; }
  czysc() { for (const x of this.L) x.ok = false; this.kon = 0; }
  // jeden krok; A i B to klingi. Zwraca siłę zetknięcia (m/s) albo 0
  krok(A, B, h) {
    let mx = 0, dot = false; for (let i = 0; i < 3; i++) {
      const Z = this.L[i], [a, b, c, d, R] = i === 0 ? [A.a, A.b, B.a, B.b, 0.016] : i === 1 ? [A.ga, A.gb, B.a, B.b, 0.02] : [A.a, A.b, B.ga, B.gb, 0.02]; const s = odcinki(a, b, c, d); if (s.d > 0.5) { Z.ok = false; continue; }
      const wew = s.s > 0.0005 && s.s < 0.9995 && s.t > 0.0005 && s.t < 0.9995; _n.crossVectors(d1, d2); const l = _n.length(); let gl;
      if (wew && l > 0.04 * d1.length() * d2.length()) { _n.divideScalar(l); _u.subVectors(s.q, s.p); if (Z.ok) { if (_n.dot(Z.n) < 0) _n.negate(); } else if (_n.dot(_u) < 0) _n.negate(); gl = _u.dot(_n); if (gl < -0.3) { _n.negate(); gl = -gl; } Z.n.copy(_n); Z.ok = true; if (gl >= R) continue; }
      else { if (!wew) Z.ok = false; if (s.d >= R || s.d < 1e-6) continue; _n.subVectors(s.q, s.p).divideScalar(s.d); gl = s.d; if (Z.ok) Z.n.copy(_n); }
      _p.copy(s.p).add(s.q).multiplyScalar(0.5); const sa = s.s, sb = s.t, K = A.odwM(_p, _n) + B.odwM(_p, _n); A.vPkt(_p, _r); B.vPkt(_p, _v); _r.subVectors(_v, _r); const vn = _r.dot(_n); dot = true; let j = 0;
      if (vn < 0) { j = -(1 + (vn < -1.5 ? 0.22 : 0)) * vn / K; A.impuls(_p, _j.copy(_n).multiplyScalar(-j)); B.impuls(_p, _j.copy(_n).multiplyScalar(j)); if (-vn > mx) { mx = -vn; this.p.copy(_p); this.n.copy(_n); this.sA = i === 1 ? 0 : sa; this.sB = i === 2 ? 0 : sb; } }
      // tarcie: ostrza wgryzają się w siebie, ale dalej się po sobie ślizgają
      A.vPkt(_p, _r); B.vPkt(_p, _v); _r.subVectors(_v, _r); _r.addScaledVector(_n, -_r.dot(_n)); const vt = _r.length(); if (vt > 1e-3) { _r.divideScalar(vt); const kt = A.odwM(_p, _r) + B.odwM(_p, _r), jt = Math.min(vt / kt, 0.22 * (j + 0.02)); A.impuls(_p, _j.copy(_r).multiplyScalar(jt)); B.impuls(_p, _j.copy(_r).multiplyScalar(-jt)); this.slizg = vt; }
      const g = (R - gl) * 0.35, ma = 1 / A.M, mb = 1 / B.M; A.c.addScaledVector(_n, -g * ma / (ma + mb)); B.c.addScaledVector(_n, g * mb / (ma + mb)); A.odcinki(); B.odcinki(); this.J += j;
    }
    if (dot) { this.kon += h; this.przerwa = 0; } else { this.przerwa = (this.przerwa || 0) + h; if (this.przerwa > 0.05) this.kon = 0; } return mx;
  }
}

// ---------- klinga o ciało ----------
// cel: { K: [{ n: staw, a, b, r, v }], uderz(info) → jak głęboko ostrze może wejść (m), pcha(info) }
// info: część ciała, punkt, kierunek, prędkość, energia, ustawienie ostrza (1 = idealnie krawędzią), pchnięcie czy cięcie
const INF = { cz: null, p: V(), n: V(), v: V(), vn: 0, sp: 0, u: 0, me: 0, E: 0, kraw: 0, osiowo: 0, pch: false, J: 0, K: null };
export function naCialo(K, cel, h) {
  const D = K.D; for (let i = 0; i < cel.K.length; i++) {
    const C = cel.K[i], s = odcinki(K.a, K.b, C.a, C.b), d = s.d - C.r; let st = K.rana.get(C); if (d > 0.03) { if (st) { if (st.g > 0) cel.wyszla?.(C, st, K); K.rana.delete(C); } continue; } if (K.w0 && K.w0.cel === cel) continue;
    if (d > 0) continue; if (s.d < 1e-5) continue; _n.subVectors(s.p, s.q).divideScalar(s.d); _p.copy(s.p); const u = s.s; K.vPkt(_p, _r).sub(C.v); const vn = -_r.dot(_n), sp = _r.length();
    if (!st || !st.kon && vn > 1.5 || st.kon && vn > 4 && st.t > 0.15) {
      if (!st) K.rana.set(C, st = { g: 0, t: 0, kon: true, dl: 0 }); st.kon = true; st.t = 0; const os = K.os(_u), ax = _r.dot(os), me = 1 / K.odwM(_p, _n); INF.cz = C; INF.p.copy(_p).addScaledVector(_n, d > -C.r * 0.8 ? -d : 0); INF.n.copy(_n); INF.v.copy(_r); INF.vn = vn; INF.sp = sp; INF.u = u; INF.me = me; INF.osiowo = ax; INF.K = K; INF.pch = u > 0.93 && ax > 0.7 && ax > sp * 0.72 && -os.dot(_n) > 0.3;
      _v.copy(_r).addScaledVector(os, -ax); const vp = _v.length(), kr = vp > 0.05 ? K.ostrze(_j).dot(_v) / vp : 0; INF.kraw = D.obu ? Math.abs(kr) : kr; INF.E = INF.pch ? 0.5 * (D.m + (K.trzym ? 2.4 : 0)) * Math.min(ax * ax, 90) : 0.5 * me * vn * vn + 0.1 * me * ax * ax; const g = cel.uderz(INF); if (K.w0) continue; st.g = Math.max(st.g, g);
      // ile rozpędu zabrało ciało
      if (vn > 0) { const zost = g >= C.r * 1.9 ? klam(1 - INF.zab, 0, 0.9) : 0, j = (1 - zost + (g > 0 ? 0 : 0.12)) * vn * me; K.impuls(_p, _j.copy(_n).multiplyScalar(j)); INF.J = j; cel.pcha(INF, j); } continue;
    }
    st.t += h; const gl = -d - st.g; if (gl > 0 || st.g > 0 && st.t > 0.03 && vn > 0) { if (vn > 0) { const j = vn / K.odwM(_p, _n) * (gl > 0 ? 1 : 0.25); K.impuls(_p, _j.copy(_n).multiplyScalar(j)); if (gl > 0) { INF.cz = C; INF.p.copy(_p); INF.n.copy(_n); cel.pcha(INF, j, true); } } if (gl > 0) { K.c.addScaledVector(_n, Math.min(gl, 0.02) * 0.4); K.odcinki(); } }
    // przeciąganie ostrzem po ciele też tnie
    const os = K.os(_u); st.dl += Math.abs(_r.dot(os)) * h; if (st.dl > 0.16) { st.dl = 0; cel.slizg?.(C, _p, _n, K); }
  }
}
// klinga tkwi w ranie: E — miejsce wejścia (świat), vE — jego prędkość. Wzdłuż rany hamuje ją tarcie, w bok trzyma ciało.
// Zwraca głębokość (m, od sztychu); w W.F siła, z jaką klinga ciągnie ciało, w W.bok — wychylenie w bok
export const W = { F: V(), bok: 0, y: 0, P: V() };
export function wRanie(K, h, E, vE, Ft) {
  const os = K.os(_u), g0 = K.chwyt(_a), y = klam(_b.subVectors(E, g0).dot(os), K.D.y0, K.D.dl + 0.1); K.pkt(y, _p); _r.subVectors(E, _p); W.bok = _r.addScaledVector(os, -_r.dot(os)).length(); W.y = y; W.P.copy(_p); K.vPkt(_p, _v).sub(vE); const ax = _v.dot(os); _v.addScaledVector(os, -ax);
  _r.multiplyScalar(5200).addScaledVector(_v, -46).clampLength(0, 520); W.F.copy(_r).negate(); K.impuls(_p, _j.copy(_r).multiplyScalar(h)); const g = K.D.dl - y, m = 1 / K.odwM(_p, os), jt = Math.min(Math.abs(ax) * m, (ax > 0 ? Ft + 130 : Ft) * h); K.impuls(_p, _j.copy(os).multiplyScalar(-Math.sign(ax) * jt)); W.F.addScaledVector(os, Math.sign(ax) * jt / h); return g;
}
// klinga o mur, słup i podłogę; raz na klatkę. Zwraca siłę uderzenia (m/s), miejsce w out.p, kierunek w out.n
export function oMur(K, T, out) {
  const g = K.chwyt(_a), os = K.os(_u), L = K.D.dl, h = T.promien(g, os, L); if (!h) return 0; const q = (L - h.t) * Math.abs(os.x * h.nx + os.y * h.ny + os.z * h.nz) + 0.004; _n.set(h.nx, h.ny, h.nz); K.pkt(L * 0.96, _p); K.vPkt(_p, _r); const vn = -_r.dot(_n); if (vn > 0) K.impuls(_p, _j.copy(_n).multiplyScalar(vn * 1.2 / K.odwM(_p, _n))); const w = K.odwM(_p, _n); K.c.addScaledVector(_n, Math.min(q, 0.12) * 0.25 / K.M / w); _j.crossVectors(_d.subVectors(_p, K.c), _n); K.odwI(_j, _f).multiplyScalar(Math.min(q, 0.12) * 0.5 / w); const kt = _f.length(); if (kt > 1e-6) K.q.premultiply(_q.setFromAxisAngle(_f.divideScalar(kt), kt)).normalize(); K.odcinki(); out.p.copy(g).addScaledVector(os, h.t); out.n.copy(_n); out.mat = h.k?.mat; return Math.max(0, vn);
}
void OZ;
