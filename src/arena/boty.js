import * as THREE from 'three';
import { dopasuj } from '../lod.js';
import { KARABIN } from '../modele.js';

// Żołnierze sterowani przez komputer w strzelance: widzenie i słuch, wybór celu, droga po mapie, osłony, serie z karabinu,
// przeładowanie, granaty, cios kolbą, animacje. Gracz jest dla nich takim samym uczestnikiem (pola: p, dr, zyje, hp, wys, v).
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = V(), _b = V(), _c = V(), _o = V(), _d = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), OY = V(0, 1, 0), J1 = V(1, 1, 1), _k = [1, 1, 1];
export const IMIONA = [['Borsuk', 'Kruk', 'Żbik', 'Wilga', 'Ryś', 'Orlik', 'Kuna', 'Sokół', 'Tur'], ['Szerszeń', 'Iskra', 'Granit', 'Piorun', 'Mgła', 'Kolec', 'Popiół', 'Żmija', 'Cierń']];
// łatwy, średni, trudny, bardzo trudny: czas reakcji, rozrzut celowania, obrażenia zadawane graczowi
export const TRUDNOSC = [{ nazwa: 'łatwy', reak: [0.75, 1.2], blad: 0.05, obr: 0.45, wzrok: 0.75 }, { nazwa: 'średni', reak: [0.45, 0.8], blad: 0.032, obr: 0.65, wzrok: 0.9 }, { nazwa: 'trudny', reak: [0.28, 0.5], blad: 0.021, obr: 0.85, wzrok: 1 }, { nazwa: 'bardzo trudny', reak: [0.18, 0.32], blad: 0.013, obr: 1, wzrok: 1.1 }];
const DL = { kolba: 0.92, kop: 1.05, traf_glowa: 0.6, traf_brzuch: 0.8, zatocz: 1.25, przeladuj: 2.2, rzut: 1.2 };
const ZGON = { zgon_tyl: 1.5, zgon_przod: 1.55, zgon_bok: 1.5, zgon_kolana: 2.0, zgon_osun: 2.6 };

export class Boty {
  // o: { silnik, efekty, uczestnicy, strzal(bot, o, d), obraz… }
  constructor(S, efekty, barwy) {
    this.S = S; this.fx = efekty; this.L = []; this.trupy = []; this.wszyscy = []; this.pamiec = [[], []]; this.tr = 1; this.aktywne = true; this.on = {}; this.barwy = barwy;
    const w = { model: 'zolnierz', ruch: 'zolnierz', dodatki: KARABIN, rodzic: S.scena, dopasuj: dopasuj(1.02), cien: false, maxPelnych: 3, maxBlisko: 8, prog: [330, 150, 60], kolor: (K, i, C, k) => { C[k] = K[i]; C[k + 1] = K[i + 1]; C[k + 2] = K[i + 2]; } }; this.w = S.lod.warstwa(w);
    // plamki cienia pod nogami
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.5, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    this.cien = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 40); this.cien.frustumCulled = false; this.cien.renderOrder = 1; S.scena.add(this.cien);
  }
  nowy(dr, nazwa, i) { const b = { id: this.L.length + 1, dr, nazwa, p: V(), wys: 1.7, v: V(), yaw: 0, tul: 0, pion: 0, zyje: false, hp: 100, zab: 0, smierci: 0, odr: 0, styl: i % 3, granaty: 1, kuc: 0, faza: 0, ...this._czyste() }; this.L.push(b); return b; }
  _czyste() { return { cel: null, widzi: false, tWidz: 0, tw: Math.random() * 0.2, ostP: null, ostT: 99, droga: null, id_: 0, stoi: 0, tk: 0, takt: 'stoj', bok: 1, mag: 30, cd: 0, seria: 0, przerwa: 0, ak: null, reak: 0.5, ex: 0, ey: 0, prosba: null, alarm: 0, chodzi: 0, ochrona: 1.2, chceKuc: false }; }
  odrodz(b, p, yaw) { Object.assign(b, this._czyste()); b.p.set(p[0], p[1], p[2]); b.v.set(0, 0, 0); b.yaw = b.tul = yaw; b.pion = 0; b.hp = 100; b.zyje = true; b.granaty = Math.random() < 0.6 ? 1 : 0; b.kuc = 0; b._an = undefined; }
  oko(e, out) { return e.gracz ? out.copy(e.oko) : out.set(e.p.x, e.p.y + 1.56 - e.kuc * 0.56, e.p.z); }
  srodek(e, out) { return e.gracz ? out.copy(e.oko).setY(e.p.y + (e.oko.y - e.p.y) * 0.74) : out.set(e.p.x, e.p.y + 1.18 - e.kuc * 0.42, e.p.z); }
  // promień w postać: { t, czesc } albo null
  trafi(e, o, d, max) {
    const y0 = e.p.y, H = e.gracz ? e.oko.y - y0 + 0.02 : 1.6 - e.kuc * 0.56, hx = e.gracz ? e.oko.x : e.p.x + Math.sin(e.yaw) * 0.06, hz = e.gracz ? e.oko.z : e.p.z + Math.cos(e.yaw) * 0.06; let t = kula(o, d, hx, y0 + H, hz, 0.135); if (t !== null && t < max) return { t, czesc: 'glowa' };
    t = kapsula(o, d, hx * 0.5 + e.p.x * 0.5, y0 + H * 0.52, y0 + H - 0.26, hz * 0.5 + e.p.z * 0.5, 0.235); if (t !== null && t < max) return { t, czesc: 'tulow' }; t = kapsula(o, d, e.p.x, y0 + 0.12, y0 + H * 0.5, e.p.z, 0.19); return t !== null && t < max ? { t, czesc: 'nogi' } : null;
  }
  // pierwszy trafiony przeciwnik na linii strzału (swoich kule omijają)
  naLinii(kto, o, d, max) { let w = null; for (const e of this.wszyscy) { if (!e.zyje || e.dr === kto.dr) continue; const dx = e.p.x - o.x, dz = e.p.z - o.z, q = dx * d.x + dz * d.z, h2 = d.x * d.x + d.z * d.z; if (h2 > 0.01) { const u = q / h2; if (u < -1 || (dx - d.x * u) ** 2 + (dz - d.z * u) ** 2 > 0.7) continue; } const t = this.trafi(e, o, d, max); if (t && (!w || t.t < w.t)) w = { ...t, e }; } return w; }
  zauwaz(dr, p) { const M = this.pamiec[dr]; M.push({ p: { x: p.x, y: p.y, z: p.z }, t: this.S.czas }); if (M.length > 8) M.shift(); }
  // hałas: strzał słychać w promieniu r; wrodzy obracają się w tę stronę
  halas(kto, r) { for (const b of this.L) if (b.zyje && b.dr !== kto.dr && !b.widzi && b.p.distanceToSquared(kto.p) < r * r && Math.random() < 0.35) { b.ostP = { x: kto.p.x, y: kto.p.y, z: kto.p.z }; b.ostT = 0; b.alarm = Math.max(b.alarm, 0.5); } }
  akcja(b, klip, dane = {}) { b.ak = { klip, t: 0, dl: DL[klip], ...dane }; }
  zran(b, ile, kto, czesc, kier) {
    if (!b.zyje || b.ochrona > 0) return false; b.hp -= ile; if (kto) { b.alarm = 1; b.ostP = { x: kto.p.x, y: kto.p.y, z: kto.p.z }; b.ostT = 0; }
    if (b.hp <= 0) { this.umrzyj(b, kier, czesc); return true; } if ((ile > 30 && Math.random() < 0.5) || czesc === 'cios') { if (!b.ak || b.ak.klip === 'przeladuj') this.akcja(b, czesc === 'glowa' ? 'traf_glowa' : czesc === 'cios' ? 'zatocz' : 'traf_brzuch'); } return false;
  }
  umrzyj(b, kier, czesc) {
    b.zyje = false; b.smierci++; b.odr = 3.2; if (b.prosba) b.prosba.anuluj = true; let klip = 'zgon_kolana'; if (kier) { const a = wrap(Math.atan2(kier.x, kier.z) - b.tul), c = Math.cos(a); klip = Math.abs(c) < 0.5 ? 'zgon_bok' : c < 0 ? (czesc === 'glowa' ? 'zgon_osun' : Math.random() < 0.7 ? 'zgon_tyl' : 'zgon_kolana') : 'zgon_przod'; }
    this.trupy.push({ p: b.p.clone(), yaw: b.tul, klip, dl: ZGON[klip], t: 0, k0: b._k || 'stoj', t0: b._t || 0, dr: b.dr, vy: 0 }); if (this.trupy.length > 12) this.trupy.shift();
  }
  // ---------- myślenie ----------
  update(dt, wrogowieGracza = true) {
    const T = this.S.teren, D = TRUDNOSC[this.tr]; if (!T) return; T.pracuj(1.3); this.wszyscy = wrogowieGracza ? [...this.L, this.S.P] : this.L;
    for (const b of this.L) { if (!b.zyje) { b.odr -= dt; continue; } b.ochrona -= dt; b.cd -= dt; b.ostT += dt; b.alarm = Math.max(0, b.alarm - dt * 0.4); if (b.ak) { const a = b.ak; a.t += dt; this._akcja(b, a, D); if (a.t >= a.dl) b.ak = null; } if (!this.aktywne) { b.v.set(0, 0, 0); continue; } this._patrz(b, dt, D); this._decyduj(b, dt, D); this._idz(b, dt); this._celuj(b, dt, D); }
    for (const t of this.trupy) t.t += dt; while (this.trupy.length && this.trupy[0].t > 11) this.trupy.shift();
  }
  _patrz(b, dt, D) {
    b.tw -= dt; if (b.widzi) b.tWidz += dt; if (b.tw > 0) return; b.tw = rnd(0.13, 0.24); const T = this.S.teren, o = this.oko(b, _o); let naj = null, ns = 9e9; const fx = Math.sin(b.tul), fz = Math.cos(b.tul);
    for (const e of this.wszyscy) { if (!e.zyje || e.dr === b.dr || e.ochrona > 0.6) continue; const c = this.srodek(e, _a), dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz); if (d > 68) continue; const kat = (dx * fx + dz * fz) / (d || 1), blisko = d < 3.5 || b.alarm > 0.4 && d < 45; if (kat < 0.35 && !blisko) continue; if (e.gracz && !blisko && e !== b.cel && Math.random() > D.wzrok * (d > 30 ? 0.55 : 0.9)) continue; if (!T.widac(o, c) && !T.widac(o, this.oko(e, _b))) continue; let s = d * (1.3 - kat * 0.3); if (e === b.cel) s *= 0.6; if (s < ns) { ns = s; naj = e; } }
    if (naj) { if (naj !== b.cel || !b.widzi) { if (naj !== b.cel || b.ostT > 1.5) { b.tWidz = 0; b.reak = rnd(...D.reak) * (b.alarm > 0.5 ? 0.6 : 1); b.ex = rnd(-1, 1); b.ey = rnd(-0.6, 0.6); } b.cel = naj; b.tk = 0; } b.widzi = true; b.ostP = { x: naj.p.x, y: naj.p.y, z: naj.p.z }; b.ostT = 0; if (Math.random() < 0.3) this.zauwaz(b.dr, naj.p); } else b.widzi = false; if (b.cel && !b.cel.zyje) { b.cel = null; b.widzi = false; b.ostP = null; }
  }
  _droga(b, cel, unikaj) { if (b.prosba) return; b.prosba = this.S.teren.popros(b.p, cel, (d) => { b.prosba = null; if (!b.zyje) return; b.droga = d; b.id_ = 0; b.stoi = 0; if (!d) b.tk = rnd(0.3, 0.8); }, unikaj); }
  // cel marszu: ostatnio widziani wrogowie, a jak ich nie ma — losowe miejsce, chętniej po stronie przeciwnika
  _cel(b) {
    const M = this.pamiec[b.dr].filter((m) => this.S.czas - m.t < 14); if (b.ostP && b.ostT < 9) return b.ostP; if (M.length && Math.random() < 0.65) { const m = M[(Math.random() * M.length) | 0].p, q = this.S.teren.wezel(m.x + rnd(-6, 6), m.y, m.z + rnd(-6, 6), 8); if (q >= 0 && this.S.teren.dost[q]) return this._w(q); return m; }
    const T = this.S.teren, L = T.lista; let naj = null, ns = -9e9; for (let i = 0; i < 7; i++) { const q = L[(Math.random() * L.length) | 0], d = Math.hypot(T.X[q] - b.p.x, T.Z[q] - b.p.z); let s = Math.random() * 14 - Math.abs(d - 24) - Math.hypot(T.X[q], T.Z[q]) * 0.35 + (T.Y[q] > 2.5 ? 6 : 0); for (const o of this.L) if (o !== b && o.zyje && o.dr === b.dr && o.droga?.length) { const k = o.droga[o.droga.length - 1]; s -= Math.max(0, 9 - Math.hypot(k.x - T.X[q], k.z - T.Z[q])); } if (s > ns) { ns = s; naj = q; } } return this._w(naj);
  }
  _w(q) { const T = this.S.teren; return { x: T.X[q], y: T.Y[q], z: T.Z[q] }; }
  // miejsce niedaleko, którego wróg nie widzi
  _oslona(b, e) { const T = this.S.teren, o = this.oko(e, _b); let naj = null, ns = 9e9; for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, r = rnd(2, 11), q = T.wezel(b.p.x + Math.cos(a) * r, b.p.y, b.p.z + Math.sin(a) * r, 2); if (q < 0 || !T.dost[q]) continue; _a.set(T.X[q], T.Y[q] + 1.1, T.Z[q]); if (T.widac(o, _a)) continue; const s = r + (T.kosz[q] > 1 ? -1.5 : 0); if (s < ns) { ns = s; naj = q; } } return naj === null ? null : this._w(naj); }
  _decyduj(b, dt, D) {
    b.tk -= dt; const e = b.widzi ? b.cel : null; if (b.mag <= 0 && !b.ak) { this.akcja(b, 'przeladuj'); if (e) { const o = this._oslona(b, e); if (o) { b.takt = 'oslona'; b.droga = null; this._droga(b, o); b.tk = 2.4; } } }
    if (e) {
      const d = Math.hypot(e.p.x - b.p.x, e.p.z - b.p.z); if (d < 1.55 && Math.abs(e.p.y - b.p.y) < 0.8 && !b.ak) { this.akcja(b, Math.random() < 0.7 ? 'kolba' : 'kop', { cel: e }); }
      if (b.takt === 'oslona' && b.tk > 0) return; if (b.hp < 38 && !b.uciekl && Math.random() < 0.02) { const o = this._oslona(b, e); b.uciekl = true; if (o) { b.takt = 'oslona'; b.droga = null; this._droga(b, o); b.tk = 3; return; } }
      if (b.tk <= 0) {
        b.droga = null; const blisko = b.styl === 1 ? 7 : b.styl === 2 ? 20 : 12, r = Math.random(); b.chceKuc = false; b.bok = Math.random() < 0.5 ? -1 : 1; if (d > blisko * 2 && r < 0.5) { b.takt = 'naprzod'; b.tk = rnd(0.9, 1.8); } else if (d < blisko * 0.45 && r < 0.4) { b.takt = 'cofa'; b.tk = rnd(0.6, 1.1); } else if (r < 0.76 || d < 9) { b.takt = 'bok'; b.tk = rnd(0.5, 1.4); } else { b.takt = 'stoj'; b.chceKuc = d > 10 && Math.random() < 0.6; b.tk = rnd(0.9, 2); }
      }
    } else {
      b.chceKuc = false; b.uciekl = false; if (b.takt !== 'idz' && !(b.takt === 'oslona' && b.droga)) { b.takt = 'idz'; b.droga = null; b.tk = b.ostT < 2 ? rnd(0.2, 0.9) : 0; }
      if (b.cel && b.ostP && b.granaty > 0 && !b.ak && b.ostT > 0.8 && b.ostT < 3.5) { const d = Math.hypot(b.ostP.x - b.p.x, b.ostP.z - b.p.z); if (d > 9 && d < 24 && Math.random() < dt * 0.55) { b.granaty--; b.tul = Math.atan2(b.ostP.x - b.p.x, b.ostP.z - b.p.z); this.akcja(b, 'rzut', { cel: b.ostP }); b.droga = null; b.tk = 1.2; } }
      if (!b.droga && !b.prosba && b.tk <= 0) this._droga(b, this._cel(b)); if (b.mag < 12 && b.ostT > 2.5 && !b.ak) this.akcja(b, 'przeladuj');
    }
  }
  _akcja(b, a, D) {
    const u = a.t / a.dl; if (a.klip === 'przeladuj') { if (u >= 0.95) b.mag = 30; if (!a.zw && u > 0.25) { a.zw = 1; this.S.audio.play('magout', b.p, 0.5, 1, 1.5); } }
    if (a.klip === 'rzut' && !a.zr && u > 0.5) { a.zr = 1; const o = _a.set(b.p.x + Math.sin(b.tul) * 0.4, b.p.y + 1.75, b.p.z + Math.cos(b.tul) * 0.4), c = a.cel, dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), t = 0.6 + d * 0.035; this.on.granat?.(b, o.clone(), V(dx / t * 0.8, (c.y + 0.2 - o.y) / t + 4.9 * t, dz / t * 0.8)); }
    if ((a.klip === 'kolba' || a.klip === 'kop') && !a.zr && u > 0.42) { a.zr = 1; const e = a.cel; if (e?.zyje && Math.hypot(e.p.x - b.p.x, e.p.z - b.p.z) < 1.9 && Math.abs(e.p.y - b.p.y) < 1) this.on.cios?.(b, e, a.klip === 'kolba' ? 55 : 35); }
  }
  // ---------- ruch ----------
  _idz(b, dt) {
    const T = this.S.teren; let vx = 0, vz = 0, sp = 0; const stoi = b.ak && b.ak.klip !== 'przeladuj' || b.takt === 'stoj';
    if (!stoi && (b.takt === 'idz' || b.takt === 'oslona')) {
      const D = b.droga; if (D && b.id_ < D.length) { let c = D[b.id_], dx = c.x - b.p.x, dz = c.z - b.p.z, l = Math.hypot(dx, dz); while (l < 0.35 && b.id_ < D.length - 1) { c = D[++b.id_]; dx = c.x - b.p.x; dz = c.z - b.p.z; l = Math.hypot(dx, dz); } if (l < 0.35) { b.droga = null; b.tk = b.takt === 'oslona' ? b.tk : rnd(0.1, 1.1); if (b.takt === 'oslona') b.chceKuc = true; if (b.ostT > 0.6) b.ostP = null; } else { const czuj = b.widzi || b.ostT < 2.5 && b.takt === 'idz'; sp = czuj ? 2.5 : 4.5; vx = dx / l; vz = dz / l; } }
    } else if (!stoi && b.cel) { const dx = b.cel.p.x - b.p.x, dz = b.cel.p.z - b.p.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l; if (b.takt === 'bok') { vx = -fz * b.bok + fx * 0.15; vz = fx * b.bok + fz * 0.15; sp = 2.6; } else if (b.takt === 'naprzod') { vx = fx + -fz * b.bok * 0.35; vz = fz + fx * b.bok * 0.35; sp = 3.3; } else { vx = -fx; vz = -fz; sp = 2; } const q = Math.hypot(vx, vz); vx /= q; vz /= q; if (!T.wolne(b.p.x + vx * 0.75, b.p.y, b.p.z + vz * 0.75)) { b.bok *= -1; b.tk = Math.min(b.tk, 0.35); if (b.takt !== 'bok') b.takt = 'bok'; sp = 0; } }
    if (b.kuc > 0.4) sp *= 0.3; for (const o of this.wszyscy) { if (o === b || !o.zyje) continue; const dx = b.p.x - o.p.x, dz = b.p.z - o.p.z, d2 = dx * dx + dz * dz; if (d2 < 0.72 && d2 > 1e-4 && Math.abs(o.p.y - b.p.y) < 1) { const d = Math.sqrt(d2), k = (0.85 - d) * 1.6; vx += dx / d * k; vz += dz / d * k; if (sp < 0.8) sp = 0.8; } }
    const ac = Math.min(1, dt * 9); b.v.x += (vx * sp - b.v.x) * ac; b.v.z += (vz * sp - b.v.z) * ac; const x = b.p.x, z = b.p.z; if (b.v.x * b.v.x + b.v.z * b.v.z > 1e-4) T.rusz(b.p, b.v.x * dt, b.v.z * dt, 0.26, 1.7 - b.kuc * 0.5); const pr = Math.hypot(b.p.x - x, b.p.z - z) / Math.max(dt, 1e-4); b.sp = (b.sp || 0) + (pr - (b.sp || 0)) * Math.min(1, dt * 12);
    const y = T.podloga(b.p.x, b.p.y, b.p.z, 0.14); if (y < b.p.y - 0.5) { b.vy = (b.vy || 0) - 12 * dt; b.p.y = Math.max(y, b.p.y + b.vy * dt); } else { b.vy = 0; b.p.y += (y - b.p.y) * Math.min(1, dt * 13); } b.kuc += ((b.chceKuc ? 1 : 0) - b.kuc) * Math.min(1, dt * 8);
    if (sp > 1 && pr < sp * 0.25) { b.stoi += dt; if (b.stoi > 0.7) { b.stoi = 0; b.droga = null; b.tk = 0; b.bok *= -1; if (b.takt === 'oslona') b.takt = 'idz'; } } else b.stoi = Math.max(0, b.stoi - dt); b.faza += b.sp * dt; if (b.sp > 3.5 && b.faza - (b.fk || 0) > 1.35) { b.fk = b.faza; const g = this.S.P; if (b.p.distanceToSquared(g.p) < 200) this.S.audio.play('dirt', b.p, 0.3, 0.8, 1.6); }
  }
  _celuj(b, dt, D) {
    const e = b.cel, o = this.oko(b, _o); let ty = b.tul, tp = 0, sz = 7;
    if (b.widzi && e) { const c = this.srodek(e, _a), d = Math.max(1, c.distanceTo(o)), ruch = Math.min(1, Math.hypot(e.v.x, e.v.z) / 5), s = D.blad * (0.45 + 1.7 * Math.exp(-b.tWidz * 1.1)) * (1 + ruch * 0.9 + Math.min(1, b.sp / 3) * 0.5) * (b.kuc > 0.5 ? 0.75 : 1); b.ex += (rnd(-1.6, 1.6) - b.ex) * Math.min(1, dt * 3); b.ey += (rnd(-1.1, 1.1) - b.ey) * Math.min(1, dt * 3); ty = Math.atan2(c.x - o.x, c.z - o.z) + b.ex * s; tp = Math.asin(klam((c.y - o.y) / d, -1, 1)) + b.ey * s; sz = 11; }
    else if (b.ostP && b.ostT < 3.5) { ty = Math.atan2(b.ostP.x - b.p.x, b.ostP.z - b.p.z); sz = 6; } else if (b.sp > 0.4) ty = Math.atan2(b.v.x, b.v.z); else { b.rozgl = (b.rozgl || 0) - dt; if (b.rozgl <= 0) { b.rozgl = rnd(0.8, 2); b.rozC = b.tul + rnd(-1.4, 1.4); } ty = b.rozC ?? b.tul; sz = 3; }
    if (b.ak && b.ak.klip === 'rzut') ty = b.tul; const dy = wrap(ty - b.tul); b.tul += klam(dy * Math.min(1, dt * sz), -7 * dt, 7 * dt); b.pion += (tp - b.pion) * Math.min(1, dt * 10);
    b.przerwa -= dt; if (!b.widzi || b.ak || b.mag <= 0 || b.tWidz < b.reak || Math.abs(dy) > 0.13 || b.cd > 0) return; if (b.seria <= 0) { if (b.przerwa > 0) return; const d = e.p.distanceTo(b.p); b.seria = d < 9 ? 5 + (Math.random() * 5 | 0) : d < 25 ? 3 + (Math.random() * 3 | 0) : 1 + (Math.random() * 3 | 0); }
    b.seria--; b.mag--; b.cd = 0.105; if (b.seria <= 0) b.przerwa = rnd(0.22, 0.75); b.kop = 1; const r = 0.006 + D.blad * 0.18, a = b.tul + rnd(-r, r), q = b.pion + rnd(-r, r), cq = Math.cos(q); _d.set(Math.sin(a) * cq, Math.sin(q), Math.cos(a) * cq); this.on.strzal?.(b, o.clone(), _d.clone(), this.wylot(b, _b).clone());
  }
  wylot(b, out) { const s = Math.sin(b.tul), c = Math.cos(b.tul), cp = Math.cos(b.pion); return out.set(b.p.x + s * 0.92 * cp - c * 0.1, b.p.y + 1.42 - b.kuc * 0.5 + Math.sin(b.pion) * 0.9, b.p.z + c * 0.92 * cp + s * 0.1); }
  // ---------- rysowanie ----------
  rysuj(dt) {
    const w = this.w, S = this.S; w.zacznij(); let n = 0; const G = S.P.oko;
    const cien = (x, y, z, r) => { if (n < 40) this.cien.setMatrixAt(n++, _m.compose(_a.set(x, y + 0.015, z), _q.identity(), _b.set(r, 1, r))); };
    for (const t of this.trupy) { const y = S.teren.podloga(t.p.x, t.p.y, t.p.z, 0.1); if (t.p.y > y) { t.vy -= 12 * dt; t.p.y = Math.max(y, t.p.y + t.vy * dt); } const zn = t.t > 9.5 ? -(t.t - 9.5) * 0.3 : 0; S.swiatloWzgl(t.p.x, t.p.y + 0.6, t.p.z, _k); const B = this.barwy[t.dr], u = Math.min(1, t.t / t.dl); w.dodaj(_m.compose(_a.set(t.p.x, t.p.y + zn, t.p.z), _q.setFromAxisAngle(OY, t.yaw), J1).elements, 0, _k[0] * B[0] * 0.8, _k[1] * B[1] * 0.8, _k[2] * B[2] * 0.8, t.klip, u, t.k0, t.t0, Math.min(1, t.t / 0.18)); cien(t.p.x, t.p.y, t.p.z, 1.5); }
    for (const b of this.L) {
      if (!b.zyje) continue; let klip = 'stoj', t = 0, yaw = b.tul; const broniw = b.widzi || b.ostT < 2.5; b.kop = Math.max(0, (b.kop || 0) - dt * 12);
      if (b.ak && !(b.ak.klip === 'przeladuj' && b.sp > 0.5)) { klip = b.ak.klip; t = Math.min(1, b.ak.t / b.ak.dl); }
      else if (b.sp > 0.45) {
        const kr = Math.atan2(b.v.x, b.v.z), bieg = b.sp > 2.9; if (broniw) { let d = wrap(b.tul - kr), wst = false; if (Math.abs(d) > 1.75) { d = wrap(d + Math.PI); wst = true; } yaw = wst ? kr + Math.PI : kr; const i = klam(Math.round(d / 0.7854), -2, 2), P = `c_${bieg ? 'biegnij' : 'idz'}_`; klip = P + ['p90', 'p45', '0', 'l45', 'l90'][i + 2]; const dl = bieg ? 2.6 : 1.55; t = b.faza / dl * (wst ? -1 : 1); if (b.wst !== wst) b.wst = wst; } else { klip = bieg ? 'biegnij' : 'idz'; t = b.faza / (bieg ? 2.7 : 1.45); yaw = kr; }
      } else if (b.kuc > 0.15) { klip = 'klek'; t = b.kuc; } else if (broniw) { klip = 'celuj'; t = klam(0.5 + b.pion * 0.9 + b.kop * 0.015, 0, 1); }
      b.rys = b.rys === undefined ? yaw : b.rys + wrap(yaw - b.rys) * Math.min(1, dt * 14); S.swiatloWzgl(b.p.x, b.p.y + 1, b.p.z, _k); const B = this.barwy[b.dr], bl = b.ochrona > 0 ? 1.35 : 1; w.plynnie(b, _m.compose(_c.copy(b.p), _q.setFromAxisAngle(OY, b.rys), J1), _k[0] * B[0] * bl, _k[1] * B[1] * bl, _k[2] * B[2] * bl, klip, t, dt); if (b.p.distanceToSquared(G) < 1600) cien(b.p.x, b.p.y, b.p.z, 1.05);
    }
    this.cien.count = n; if (n) this.cien.instanceMatrix.needsUpdate = true;
  }
  czysc() { this.L.length = 0; this.trupy.length = 0; this.pamiec = [[], []]; if (this.S.teren) this.S.teren.kolejka = []; }
}
function kula(o, d, x, y, z, r) { const ax = o.x - x, ay = o.y - y, az = o.z - z, b = ax * d.x + ay * d.y + az * d.z, c = ax * ax + ay * ay + az * az - r * r, q = b * b - c; if (q < 0) return null; const t = -b - Math.sqrt(q); return t > 0 ? t : null; }
// pionowa kapsuła od y0 do y1
function kapsula(o, d, x, y0, y1, z, r) { const ax = o.x - x, az = o.z - z, A = d.x * d.x + d.z * d.z; if (A > 1e-6) { const b = ax * d.x + az * d.z, c = ax * ax + az * az - r * r, q = b * b - A * c; if (q >= 0) { const t = (-b - Math.sqrt(q)) / A; if (t > 0) { const y = o.y + d.y * t; if (y >= y0 && y <= y1) return t; } } else return null; } const a = kula(o, d, x, y0, z, r), b = kula(o, d, x, y1, z, r); return a === null ? b : b === null ? a : Math.min(a, b); }
