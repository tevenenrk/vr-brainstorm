import * as THREE from 'three';
import { Rig, REST, SKELETON } from '../character/rig.js';
import { newPose } from '../character/motion.js';
import { loadSkin } from '../character/skin.js';
import { noweCele, pozaZCelow, pozycjeStawow, GARDA, KOSTKA } from '../character/walka.js';
import { PALCE } from '../../assety-vr/biblioteka/procanim/gesty.js';

// Własne ciało gracza widziane jego oczami: tułów i nogi pod głową, ręce tam, gdzie kontrolery albo broń.
// Głowa jest schowana. Szkielet liczy walka.js (te same cele co ruchy postaci), a model to postać z paczki.
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ZASIEG = (REST.LeftForeArm.length() + REST.LeftHand.length()) * 0.97; const _a = V(), _b = V(), _c = V(), _q = Q(), _i = Q(), OY = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4();
const PAR = Object.fromEntries(SKELETON.map(([n, p]) => [n, p]));
// od bioder do szyi w spoczynku
const KREG = ['Spine', 'Spine1', 'Spine2', 'Neck'].reduce((s, n) => s + REST[n].y, 0);
export { PALCE };
export class Cialo {
  constructor(scena) {
    this.g = new THREE.Group(); this.g.name = 'cialo'; scena.add(this.g); this.rig = new Rig({ showJoints: false, shadows: false }); this.rig.setBodyVisible(false); this.rig.setJointsVisible(false); this.g.add(this.rig.root);
    this.poza = newPose(); this.cele = noweCele(); this.st = {}; this.yaw = 0; this.faza = 0; this.v = V(); this.skin = null; this.kop = null; this.chod = 0; this.mat = [];
  }
  async wczytaj(nazwa = 'zolnierz', kolor = null) {
    const tok = this.tok = {}, s = await loadSkin(nazwa, this.rig); if (tok !== this.tok) { s.dispose(); return; } this.skin?.dispose(); this.skin = s; this.g.add(s.holder); this.glowy = []; this.mat = [];
    s.holder.traverse((o) => { o.frustumCulled = false; if (o.isBone && /Head$/.test(o.name)) this.glowy.push(o); if (o.isMesh) { o.castShadow = o.receiveShadow = false; for (const m of [].concat(o.material)) { if (!this.mat.includes(m)) { this.mat.push(m); if (m.metalness !== undefined) { m.metalness = 0; m.roughness = 0.9; } if (kolor) m.color.setRGB(...kolor); if (this.dodSh && m.isMeshStandardMaterial) { m.onBeforeCompile = (sh) => this.dodSh(sh); m.customProgramCacheKey = () => 'cialo+'; } } } } });
  }
  // oko: położenie oczu w świecie; stopy: y podłogi; patrz: kierunek patrzenia (yaw); rece: { L: { p, q, palce }, R: … } — położenie nadgarstka i obrót dłoni w świecie (q może być null)
  update({ oko, stopy, patrz, v, wPowietrzu, rece, dt, tulow = null, pochyl = 0, kop = null, cofnij = 0.16, dociagnij = 0, lokiec = 0.55 }) {
    const cel = tulow ?? patrz, d = wrap(cel - this.yaw), stoi = v.lengthSq() < 0.04; if (Math.abs(d) > 0.75) this.yaw += d - Math.sign(d) * 0.75; this.yaw += wrap(cel - this.yaw) * Math.min(1, dt * (stoi ? 2.5 : 8)); const g = this.g;
    g.rotation.set(0, this.yaw + Math.PI, 0); const f = _a.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); const wys = oko.y - stopy, c = this.cele, kuc = Math.min(1, Math.max(0, (1.5 - wys) / 0.6));
    // oczy są ok. 16 cm nad szyją i 13 cm przed nią
    const cof = cofnij + 0.05 * kuc + pochyl * 0.1; g.position.set(oko.x - f.x * cof, stopy, oko.z - f.z * cof); g.updateMatrixWorld(true);
    const lean = 0.04 + kuc * 0.42 + pochyl, szyja = wys - 0.17; for (const k in c) { const z = GARDA[k]; if (z === undefined) continue; if (Array.isArray(z)) for (let i = 0; i < z.length; i++) c[k][i] = z[i]; else c[k][0] = z; }
    c.hr[0] = lean * 0.4; c.hr[1] = c.hr[2] = 0; c.c[0] = lean; c.c[1] = 0; c.c[2] = 0; c.g[0] = c.g[1] = c.g[2] = 0; c.zw[0] = 0;
    // biodra tak, żeby szyja wypadła pod oczami
    const cs = Math.cos(lean * 0.75), sn = Math.sin(lean * 0.75); c.h[0] = 0; c.h[1] = Math.min(0.96, szyja - KREG * cs); c.h[2] = -KREG * sn; if (c.h[1] < 0.3) c.h[1] = 0.3;
    // chód: stopy krążą w stronę ruchu
    const lv = _b.copy(v).applyAxisAngle(OY, -(this.yaw + Math.PI)), sp = Math.hypot(lv.x, lv.z); this.chod += (Math.min(1, sp / 0.8) - this.chod) * Math.min(1, dt * 9); const L = Math.min(0.95, 0.35 + sp * 0.13), ux = sp > 0.05 ? lv.x / sp : 0, uz = sp > 0.05 ? lv.z / sp : 1; this.faza += dt * Math.PI * sp / L; const w = this.chod;
    for (const [n, s, ph] of [['fL', 1, 0], ['fR', -1, Math.PI]]) {
      const a = this.faza + ph, kr = Math.cos(a) * L / 2 * w, up = Math.max(0, -Math.sin(a)) * (0.07 + 0.045 * Math.min(4, sp)) * w, F = c[n]; F[0] = s * 0.115 + ux * kr; F[1] = KOSTKA + up; F[2] = (s > 0 ? 0.07 : -0.1) * (1 - w * 0.6) + uz * kr + c.h[2] * 0.4 - 0.02; F[3] = up * 2.2; F[4] = s * 0.16 + (s < 0 ? -0.12 : 0) * (1 - w);
      if (kuc > 0.3) { F[2] += (s > 0 ? 0.16 : -0.24) * kuc; if (s < 0) { F[3] = 0.9 * kuc; F[1] += 0.06 * kuc; } } if (wPowietrzu) { F[1] += 0.16; F[2] += s * 0.12; F[3] = 0.5; }
    }
    c.kL[0] = 0.12; c.kR[0] = -0.15; if (kop) kop(c);
    // na komputerze ciało przysuwa się, gdy ręka nie dosięga broni (barki z poprzedniej klatki)
    const dc = this.dc ??= V(); let nx = 0, ny = 0, nz = 0; if (dociagnij && this.st.LeftArm) for (const [s, n] of [['R', 'RightArm'], ['L', 'LeftArm']]) { const h = rece?.[s]; if (!h) continue; _b.copy(this.st[n].p).applyQuaternion(g.quaternion).add(g.position); _b.add(_c.set(nx, ny, nz)); _c.copy(h.p).sub(_b); const l = _c.length(), e = Math.min(dociagnij, l - ZASIEG); if (e > 0) { nx += _c.x / l * e; ny += _c.y / l * e; nz += _c.z / l * e; } }
    dc.lerp(_c.set(nx, ny, nz), Math.min(1, dt * 14)); g.position.x += dc.x; g.position.z += dc.z; g.updateMatrixWorld(true);
    // dłonie: ze świata do układu szyi postaci
    const sz = this.szyja ??= V(); sz.set(0, c.h[1] + KREG * cs, 0);
    for (const s of ['L', 'R']) { const h = rece?.[s], t = c[s]; if (!h) { t[0] = (s === 'L' ? 1 : -1) * 0.2; t[1] = -0.52; t[2] = 0.12 + Math.cos(this.faza + (s === 'L' ? Math.PI : 0)) * 0.12 * w; c[s + 'e'][2] = -1; continue; } _b.copy(h.p); g.worldToLocal(_b).sub(sz); t[0] = _b.x; t[1] = _b.y; t[2] = _b.z; c[s + 'e'][0] = (s === 'L' ? 1 : -1) * lokiec; c[s + 'e'][1] = -1; c[s + 'e'][2] = -0.15; }
    const P = pozaZCelow(c, this.poza); pozycjeStawow(P, this.st);
    // obrót dłoni dokładnie jak kontroler / chwyt broni
    for (const s of ['L', 'R']) { const h = rece?.[s]; if (!h?.q) continue; const n = s === 'L' ? 'LeftHand' : 'RightHand'; _q.copy(g.quaternion).invert().multiply(h.q); P.rot[n].copy(_i.copy(this.st[PAR[n]].q).invert()).multiply(_q); }
    this.rig.apply(P); if (this.skin) { this.skin.update(rece?.L?.palce || PALCE.luzno, rece?.R?.palce || PALCE.luzno); for (const b of this.glowy) b.scale.setScalar(0.001); }
  }
  set widoczne(v) { this.g.visible = v; }
}
// obroty dłoni względem trzymanej rzeczy (układ broni: −Z lufa, +Y góra); osie dłoni jak w T-pozie: lewa X palce, prawa −X palce, −Y wnętrze, +Z kciuk
const baza = (x, y, z) => Q().setFromRotationMatrix(_m.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
export const CHWYT = {
  R: baza([0, 0, 1], [1, 0, 0], [0, 1, 0]).multiply(Q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35)),
  L: (() => { const s = Math.SQRT1_2; return baza([s, 0, -s], [0, -1, 0], [-s, 0, -s]); })(),
  Lp: baza([0, 0, -1], [-1, 0, 0], [0, 1, 0]),      // druga dłoń na chwycie pistoletu
};

