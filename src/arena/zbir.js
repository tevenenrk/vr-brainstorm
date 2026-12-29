import * as THREE from 'three';
import { Rig } from '../character/rig.js';
import { loadSkin, createPackMotion } from '../character/skin.js';
import { Zawodnik, dotknij } from '../character/zawodnik.js';
import { RUCHY, KOSTKA } from '../character/walka.js';
import { PALCE } from '../../assety-vr/biblioteka/procanim/gesty.js';

// Przeciwnik w trybie „Walka”: Zawodnik (ciosy, trafienia, upadki) z chodzeniem po mapie, podejmowaniem decyzji i wyglądem z paczki.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = V(), _b = V(), _q = new THREE.Quaternion(), _k = [1, 1, 1], OY = V(0, 1, 0);
export { dotknij, RUCHY };
// zasięg i dobór ciosów: [ruch albo seria, najbliżej, najdalej, waga]
const CIOSY = {
  zbir: [[['prosty_l'], 0.7, 1.25, 3], [['prosty_l', 'prosty_p'], 0.7, 1.25, 3], [['sierpowy'], 0.6, 1.15, 2], [['low_kick'], 0.7, 1.25, 1.5], [['kop_przod'], 1, 1.5, 2]],
  bokser: [[['prosty_l', 'prosty_p'], 0.7, 1.25, 3], [['prosty_l', 'prosty_p', 'sierpowy'], 0.6, 1.2, 3], [['podbrodkowy'], 0.5, 1.05, 2], [['sierpowy', 'prosty_p'], 0.6, 1.15, 2]],
  kopacz: [[['okrezne'], 0.9, 1.45, 3], [['kop_przod'], 1, 1.5, 3], [['boczne'], 1, 1.5, 2], [['z_wyskoku'], 1.7, 2.4, 3], [['prosty_l', 'low_kick'], 0.7, 1.2, 2], [['podciecie'], 0.8, 1.25, 1]],
  szef: [[['prosty_l', 'prosty_p', 'sierpowy'], 0.6, 1.3, 3], [['z_obrotu'], 1, 1.55, 2], [['z_wyskoku'], 1.7, 2.5, 3], [['podbrodkowy'], 0.5, 1.1, 2], [['okrezne', 'prosty_p'], 0.8, 1.4, 2], [['kolano'], 0.4, 0.85, 3], [['podciecie', 'podbrodkowy'], 0.8, 1.3, 1]],
};
export const RODZAJE = {
  zbir: { nazwa: 'Zbir', skin: 'cywil', styl: 'zbir', hp: 60, sila: 0.8, tempo: 0.9, twardy: 1, skala: 1, kolor: [1, 1, 1], kurtka: [0.13, 0.012, 0.016] }, zbirek: { nazwa: 'Opryszek', skin: 'cywil', styl: 'zbir', hp: 48, sila: 0.7, tempo: 1, twardy: 0.9, skala: 0.96, kolor: [1, 0.95, 0.9], kurtka: [0.02, 0.05, 0.12] },
  najemnik: { nazwa: 'Najemnik', skin: 'zolnierz', styl: 'bokser', hp: 85, sila: 0.95, tempo: 1, twardy: 1.2, skala: 1.02, kolor: [1, 1, 1] }, straznik: { nazwa: 'Ochroniarz', skin: 'straznik_kosmiczny', styl: 'kopacz', hp: 95, sila: 1, tempo: 1.05, twardy: 1.4, skala: 1.04, kolor: [1, 1, 1] },
  rycerz: { nazwa: 'Żelazny Książę', skin: 'rycerz_z_peleryna', styl: 'szef', hp: 230, sila: 1.15, tempo: 1, twardy: 2.6, skala: 1.12, kolor: [1, 1, 1], szef: true }, smok: { nazwa: 'Smok', skin: 'kostucha', styl: 'szef', hp: 340, sila: 1.35, tempo: 1.15, twardy: 3.2, skala: 1.18, kolor: [1.2, 0.85, 0.8], szef: true },
};
const tekst = {};      // wspólne obrazki skóry dla tej samej postaci (druga kopia nie zajmuje pamięci)
export class Zbir extends Zawodnik {
  constructor(scena, S, na) {
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; scena.add(g); super(g, { packMotion: createPackMotion, na: (co, x) => na(co, x, this) }); this.S = S; this.rig = new Rig({ showJoints: false, shadows: false }); this.rig.setBodyVisible(false); this.rig.setJointsVisible(false); g.add(this.rig.root); g.visible = false; this.czynny = false; this.kurtka = { value: new THREE.Vector3() }; this.v = V(); this.vl = V(); this.faza = Math.random() * 6; this.chod = 0; this.biegK = 0; this.skala = 1; this.mat = []; this.skin = null;
  }
  async ubierz(nazwa) {
    if (this.skin?.klucz === nazwa) return; const tok = this.tok = {}, s = await loadSkin(nazwa, this.rig); if (tok !== this.tok) { s.dispose(); return; } this.zdejmij(); s.klucz = nazwa; this.skin = s; this.mat = []; const T = tekst[nazwa] ??= { n: 0, L: {} }; T.n++;
    s.holder.traverse((o) => { o.frustumCulled = false; if (!o.isMesh) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, os = bb.max.y - bb.min.y > bb.max.z - bb.min.z ? 'y' : 'z', kW = { value: new THREE.Vector2(bb.min[os], bb.max[os] - bb.min[os]) }; o.castShadow = o.receiveShadow = false; for (const m of [].concat(o.material)) { if (this.mat.includes(m)) continue; this.mat.push(m); if (m.metalness !== undefined) { m.metalness = Math.min(m.metalness, 0.15); m.roughness = 0.75; } m.onBeforeCompile = (sh) => { sh.uniforms.kurtka = this.kurtka; sh.uniforms.kW = kW; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 kW; varying float vKW;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvKW = (position.${os} - kW.x) / kW.y;`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kurtka; varying float vKW;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb += kurtka * diffuse * smoothstep(0.51, 0.53, vKW) * (1.0 - smoothstep(0.85, 0.87, vKW)) * (1.0 - smoothstep(0.03, 0.12, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));'); this.dodSh?.(sh); }; m.customProgramCacheKey = () => 'kurtka' + os + (this.dodSh ? 'r' : ''); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) { if (!m[k]) continue; const w = T.L[k + this.mat.length]; if (w && w !== m[k]) { m[k].dispose(); m[k] = w; } else T.L[k + this.mat.length] = m[k]; } } }); this.poUbraniu?.(s, nazwa); this.grupa.add(s.holder);
    // obrazki idą na kartę graficzną po jednym, zanim postać się pokaże — wejście nowego przeciwnika nie zacina gry
    const R = this.S?.renderer; if (R) for (const m of [...this.mat]) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) { const t = m[k]; if (!t || t.userData.gotowy) continue; t.userData.gotowy = true; R.initTexture(t); await new Promise((r) => setTimeout(r, 30)); if (tok !== this.tok) return; }
  }
  zdejmij() { const s = this.skin; if (!s) return; this.skin = null; const T = tekst[s.klucz]; if (--T.n > 0) { for (const m of this.mat) for (const k of Object.keys(m)) if (m[k]?.isTexture) m[k] = null; } else delete tekst[s.klucz]; s.dispose(); }
  wejdz(R, p, yaw, mnoz = 1) { this.R = R; this.kurtka.value.set(...(R.kurtka || [0, 0, 0])); this.skala = R.skala; this.grupa.scale.setScalar(R.skala); this.reset(); this.grupa.position.set(p[0], p[1], p[2]); this.podloga = p[1]; this.grupa.rotation.set(0, yaw, 0); this.hp = this.hpM = R.hp * mnoz; this.czynny = true; this.grupa.visible = true; this.cd = rnd(0.6, 1.6); this.zeton = false; this.kat = rnd(-3, 3); this.v.set(0, 0, 0); this.droga = null; this.nz = 0; this.pada = 0; this.jas = 0; this.combo = 0; this.wstawaj = true; }
  zejdz() { this.czynny = false; this.grupa.visible = false; this.zeton = false; }
  get zyje() { return this.czynny && this.hp > 0; }
  // postawa z chodem: nogi krążą w stronę ruchu, przy biegu ręce pracują
  _garda(out) {
    super._garda(out); const w = this.chod; if (w < 0.01) return out; const lv = this.vl, sp = Math.hypot(lv.x, lv.z) || 0.01, ux = lv.x / sp, uz = lv.z / sp, L = Math.min(1.5, 0.42 + sp * 0.24), b = this.biegK, f = this.faza;
    for (const [n, s, ph] of [['fL', 1, 0], ['fR', -1, Math.PI]]) { const a = f + ph, kr = Math.cos(a) * L / 2, up = Math.max(0, -Math.sin(a)), F = out[n], wl = w; F[0] += (s * 0.1 + ux * kr - F[0]) * wl; F[1] += (KOSTKA + up * (0.07 + 0.2 * b) - F[1]) * wl; F[2] += ((s > 0 ? 0.1 : -0.12) * (1 - b) + uz * kr - 0.04 - F[2]) * wl; F[3] += (up * (0.3 + 0.9 * b) - F[3]) * wl; F[4] *= 1 - 0.8 * b * wl; }
    out.h[1] += (Math.abs(Math.sin(f)) * 0.045 * (0.4 + b) - 0.03 * b) * w; out.c[0] += (0.04 * uz + 0.18 * b) * w; out.hr[1] *= 1 - 0.75 * b * w; out.c[1] = out.c[1] * (1 - 0.8 * b * w) + Math.cos(f) * 0.28 * b * w; out.kL[0] *= 1 - b; out.kR[0] *= 1 - b * w;
    if (b > 0.05) { const r = Math.cos(f) * 0.24, q = b * w; out.L[0] += (0.2 - out.L[0]) * q; out.L[1] += (-0.26 - out.L[1]) * q; out.L[2] += (0.16 - r - out.L[2]) * q; out.R[0] += (-0.2 - out.R[0]) * q; out.R[1] += (-0.26 - out.R[1]) * q; out.R[2] += (0.16 + r - out.R[2]) * q; }
    return out;
  }
  staw(n, out = V()) { return out.copy(this.st[n].p).multiplyScalar(this.skala).applyQuaternion(this.grupa.quaternion).add(this.grupa.position); }
  _przestaw(a, b, d) { const s = this.skala, g = this.grupa, x = _a.copy(a).multiplyScalar(s).applyQuaternion(g.quaternion).add(g.position).clone(); super._przestaw(a, b, d); x.sub(b.clone().multiplyScalar(s).applyQuaternion(g.quaternion)); g.position.x = x.x; g.position.z = x.z; }
  zagrajSerie(L) { for (const x of L) this.zagraj(x); }
  // decyzje i ruch; gra: { cel: {p, v, zyje, atak}, zbiry, trud, zeton(e) }
  mysl(dt, G) {
    const g = this.grupa, p = g.position, T = this.S.teren, C = G.cel, dx = C.p.x - p.x, dz = C.p.z - p.z, d = Math.hypot(dx, dz) || 0.01, r = this.ruch && RUCHY[this.ruch], wCios = this.stan === 'ruch' && r?.cios; this.odl = d;
    // obrót do gracza (przed samym ciosem już nie)
    if (this.stan === 'garda' || this.stan === 'ruch' && (!wCios || this.t < r.cios[0] * 0.75) && !/zatocz|traf/.test(this.ruch || '')) { const cel = this.chod > 0.3 && this.biegK > 0.4 ? Math.atan2(this.v.x, this.v.z) : Math.atan2(dx, dz); g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); g.rotation.x = g.rotation.z = 0; g.rotation.y += wrap(cel - g.rotation.y) * Math.min(1, dt * (wCios ? 3 : 7)); }
    let wx = 0, wz = 0, cel = 0; this.cd -= dt;
    if (this.stan === 'garda' && C.zyje) {
      // obrona
      if (C.atak && !this.widzial && d < 1.9) { this.widzial = true; if (Math.random() < G.trud.obrona * (this.R.szef ? 1.5 : 1)) { this.zagraj(Math.random() < 0.65 ? 'blok' : Math.random() < 0.5 ? 'odchylenie' : 'unik'); return this._idz(0, 0, dt, T); } } if (!C.atak) this.widzial = false;
      if (!this.zeton) this.zeton = G.zeton(this);
      if (this.zeton) { const zas = this.zasieg || (this.R.styl === 'kopacz' ? 1.35 : 1.12); if (d > zas) { cel = d > 3 ? 3.6 : 1.9; [wx, wz] = this._kier(dx, dz, d, dt, T, C); } else if (d < 0.72) { cel = 1.4; wx = -dx / d; wz = -dz / d; }
        if (this.cd <= 0 && T.widac(_a.set(p.x, p.y + 1.2, p.z), _b.set(C.p.x, C.p.y + 1.2, C.p.z))) { const L = (this.ciosy || CIOSY[this.R.styl]).filter((c) => d > c[1] && d < c[2]); if (L.length) { let s = L.reduce((q, c) => q + c[3], 0) * Math.random(), w = L[0]; for (const c of L) { s -= c[3]; if (s <= 0) { w = c; break; } } this.zagrajSerie(w[0]); this.cd = rnd(0.7, 1.7) / G.trud.tempo / this.R.tempo; this.oddaj = true; cel = 0; } } }
      else { // krąży w bezpiecznej odległości
        this.kat += dt * 0.35 * (this.nrK % 2 ? 1 : -1); const R = 2.7 + (this.nrK || 0) * 0.35, kx = C.p.x + Math.sin(this.kat) * R - p.x, kz = C.p.z + Math.cos(this.kat) * R - p.z, l = Math.hypot(kx, kz); if (l > 0.35) { cel = d > 5 ? 3.6 : 1.25; if (d > 5) [wx, wz] = this._kier(dx, dz, d, dt, T, C); else { wx = kx / l; wz = kz / l; } } }
    } else if (wCios && this.t < r.cios[0] && !r.dz) { const zas = r.grupa === 'kop' ? 1.2 : r.grupa === 'bron' && this.zasieg ? this.zasieg - 0.15 : 0.92; if (d > zas) { cel = 2.4; wx = dx / d; wz = dz / d; } }
    if (this.oddaj && this.stan === 'garda' && !this.kolejka.length) { this.oddaj = false; if (Math.random() < 0.6) this.zeton = false; } if (!this.stoi) this.zeton = false;
    if (this.stoi) for (const o of G.zbiry) { if (o === this || !o.czynny || !o.stoi) continue; const ex = p.x - o.grupa.position.x, ez = p.z - o.grupa.position.z, l = Math.hypot(ex, ez) || 0.01; const od = this.odst || 1.05; if (l < od) { p.x += ex / l * (od - l) * Math.min(1, dt * 5); p.z += ez / l * (od - l) * Math.min(1, dt * 5); } }
    if (this.stoi && d < 0.62) { p.x -= dx / d * (0.62 - d) * 0.5; p.z -= dz / d * (0.62 - d) * 0.5; } this._idz(wx * cel, wz * cel, dt, T);
  }
  // kierunek do gracza: prosto albo drogą omijającą przeszkody
  _kier(dx, dz, d, dt, T, C) {
    const p = this.grupa.position; this.nz -= dt;
    // idzie, a stoi w miejscu (niski mebel, barierka, róg): szuka drogi naokoło i na chwilę odchodzi w bok
    const zx = p.x - (this.zx ?? p.x), zz = p.z - (this.zz ?? p.z); this.zx = p.x; this.zz = p.z; this.utk = Math.max(0, (this.utk || 0) + (dt > 0 && Math.hypot(zx, zz) < dt * 0.5 ? dt : -dt * 2)); this.objazd = Math.max(0, (this.objazd || 0) - dt); this.krokB = Math.max(0, (this.krokB || 0) - dt);
    if (this.utk > 0.45) { this.utk = 0; if (this.objazd > 0) { this.krokB = 0.35; this.bokZ = Math.random() * 6.28; } this.objazd = 2.5; this.prosto = false; this.nz = Math.min(this.nz, 0.1); }
    if (this.nz <= 0) { this.nz = 0.5; this.prosto = this.objazd <= 0 && Math.abs(C.p.y - p.y) < 0.5 && T.widac(_a.set(p.x, p.y + 0.6, p.z), _b.set(C.p.x, C.p.y + 0.6, C.p.z)) && T.widac(_a.set(p.x, p.y + 0.27, p.z), _b.set(C.p.x, C.p.y + 0.27, C.p.z)); if (!this.prosto && !this.pyt) { this.pyt = true; T.popros(p, C.p, (L) => { this.pyt = false; this.droga = L; }); } }
    if (this.krokB > 0) return [Math.sin(this.bokZ), Math.cos(this.bokZ)];
    if (!this.prosto && this.droga?.length) { const q = this.droga[0], ex = q.x - p.x, ez = q.z - p.z, l = Math.hypot(ex, ez); if (l < 0.4) this.droga.shift(); else return [ex / l, ez / l]; } return [dx / d, dz / d];
  }
  _idz(vx, vz, dt, T) {
    const v = this.v, p = this.grupa.position, k = Math.min(1, dt * 9); if (!this.stoi) { v.set(0, 0, 0); } else { v.x += (vx - v.x) * k; v.z += (vz - v.z) * k; T.rusz(p, v.x * dt, v.z * dt, 0.28, 1.7); T.wypchnij(p, 0.28, 1.7); const y = T.podloga(p.x, p.y, p.z, 0.15); p.y += (y - p.y) * Math.min(1, dt * 14); this.podloga = y; }
    const sp = Math.hypot(v.x, v.z), wn = this.stan === 'garda' ? klam(sp / 0.7, 0, 1) : 0; this.chod += (wn - this.chod) * Math.min(1, dt * 10); this.biegK += (klam((sp - 2.1) / 1.2, 0, 1) - this.biegK) * Math.min(1, dt * 6); this.vl.set(v.x, 0, v.z).applyQuaternion(_q.copy(this.grupa.quaternion).invert()).divideScalar(this.skala); this.faza += dt * Math.PI * sp / Math.min(1.5, 0.42 + sp * 0.24);
  }
  krok(dt, G) {
    if (!this.czynny) return; const r = this.ruch && RUCHY[this.ruch]; this.zamach = this.stan === 'ruch' && r?.cios && this.t < r.cios[0] ? klam(this.t / r.cios[0], 0, 1) : 0;
    // zamach trwa dłużej niż sam cios — gracz ma szansę zareagować
    const tm = this.zamach ? G.trud.zamach : 1; this.update(dt * tm); const g = this.grupa;
    if (!this.stoi && this.st.Hips) { const h = this.staw('Hips', _a), x = h.x, z = h.z; h.y = g.position.y + 0.1; if (G.teren.wypchnij(h, 0.2, 0.5)) { g.position.x += h.x - x; g.position.z += h.z - z; } }
    if (this.hp <= 0) { this.pada += dt; const zw = this.lezyT || 3.2; if (this.pada > zw) g.position.y -= dt * 0.35; if (this.pada > zw + 1.8) this.zejdz(); }
  }
  rysuj(dt) {
    if (!this.czynny) return; this.rig.apply(this.poza); const s = this.skin; if (s) { const f = this.stoi ? PALCE.piesc : PALCE.luzno; s.update(this.palceL || f, this.palceP || f); } const h = this.st.Hips ? this.staw('Hips', _b) : this.grupa.position; this.S.swiatloWzgl(h.x, h.y + 0.3, h.z, _k); { const W = this.wzgl ??= [1, 1, 1, 0.5], sw = this.S._sw; W[0] = _k[0]; W[1] = _k[1]; W[2] = _k[2]; W[3] = sw ? Math.max(sw[0], sw[1], sw[2]) + sw[3] * 0.3 : 0.5; } this.jas = Math.max(0, this.jas - dt * 7); const K = this.R.kolor, j = 1 + this.jas * 1.6; for (const m of this.mat) m.color.setRGB(_k[0] * K[0] * j, _k[1] * K[1] * j, _k[2] * K[2] * j);
  }
}
void OY;
