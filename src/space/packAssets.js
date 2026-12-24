import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAssety } from '../../assety-vr/biblioteka/assety-vr.js';

// Modele z paczki ASSETY_VR w bitwie kosmicznej — tylko tam, gdzie nie obciążają gry:
//  • flota w tle (niszczyciel Aurory, krążownik Moroka, transportowiec) i pas meteorów — modele nieruchome, ok. 30 tys. trójkątów każdy;
//  • pistolet w dłoni gracza;
//  • „bohaterowie”: kilku żołnierzy najbliżej gracza (pieszo) dostaje pełną postać z ruchem ProcAnim
//    (Aurora — strażnik kosmiczny, Morok — kosmita). Reszta zostaje lekkimi bryłami z instancji.
// Wszystko wczytuje się raz, na starcie (tekstury od razu trafiają do karty graficznej), żeby nie było przycięć w trakcie walki.
const V = () => new THREE.Vector3();
export const HERO_MODEL = ['straznik_kosmiczny', 'kosmita'];
export const HERO_STEPS = [0, 1, 2, 3, 4, 6, 8];   // wybór w menu: ile pełnych postaci naraz (obie strony razem)
const HERO_IN = 11, HERO_OUT = 15;            // m: od tej odległości żołnierz zmienia się w pełną postać / wraca do brył
const FLEET = [
  // [model, pozycja, obrót Y, prędkość dryfu (m/s, wzdłuż X)]
  ['niszczyciel_kosmiczny', [-700, 260, 2150], Math.PI, 2.5],
  ['statek_kosmiczny_1', [650, -120, 1850], Math.PI + 0.25, -3],
  ['statek_kosmiczny_2', [700, -260, -2250], 0, -2],
];
export class PackAssets {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.ready = false; this.on = true; this.heroMax = 3; this.growing = null;
    this.group = new THREE.Group(); this.group.name = 'assety-vr'; scene.add(this.group);
    this.ships = []; this.meteors = null; this.pistol = null; this.pool = [[], []]; this.heroes = []; this.recover = [];
    this.t = 0; this.frameN = 0; this.stats = { heroMs: 0 }; this.slowT = 0; this.dtAvg = 1 / 72; this.onAdapt = null;
  }
  async load() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    const A = this.A = await createAssety('./assety-vr/gotowe/');
    const lit = (o, k = 0.6) => o.traverse((m) => { if (!m.isMesh) return; m.frustumCulled = !m.isSkinnedMesh; for (const mt of [].concat(m.material)) if (mt.isMeshStandardMaterial && !mt.envMap) { mt.envMap = this.env; mt.envMapIntensity = k; mt.needsUpdate = true; } });
    // flota w tle
    for (const [n, p, ry, v] of FLEET) {
      const w = await A.wczytaj(n); lit(w.obiekt, 0.45);
      w.obiekt.position.set(...p); w.obiekt.rotation.y = ry; this.group.add(w.obiekt);
      this.ships.push({ o: w.obiekt, p0: V().set(...p), v, ph: Math.random() * 6 });
    }
    // pas meteorów: jedna siatka, 10 kopii (instancje)
    const met = await A.wczytaj('meteor'); let mm = null; met.obiekt.traverse((o) => { if (o.isMesh && !mm) mm = o; });
    if (mm) {
      const N = 10; mm.updateWorldMatrix(true, false);
      const geo = mm.geometry.clone().applyMatrix4(mm.matrixWorld), mat = mm.material; mat.envMap = this.env; mat.envMapIntensity = 0.3;
      const im = new THREE.InstancedMesh(geo, mat, N); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.metData = Array.from({ length: N }, (_, i) => {
        const p = V();
        for (let k = 0; k < 20; k++) {         // z dala od floty w tle
          const a = (i / N) * Math.PI * 2 + Math.random() * 0.5, r = 1700 + Math.random() * 900;
          p.set(Math.cos(a) * r, (Math.random() - 0.5) * 700, Math.sin(a) * r * 0.8);
          if (FLEET.every(([, f]) => p.distanceTo(V().set(...f)) > 450)) break;
        }
        return { p, s: 18 + Math.random() * 70, ax: V().randomDirection(), w: (Math.random() - 0.5) * 0.08, q: new THREE.Quaternion().random() };
      });
      this.meteors = im; this.group.add(im);
    }
    // pistolet (gracz) i bohaterowie (pula postaci na stronę)
    this.pistol = (await A.wczytaj('pistolet')).obiekt; lit(this.pistol, 0.8);
    await this.grow();
    // tekstury do karty graficznej od razu (bez przycięcia przy pierwszym pokazaniu)
    const seen = new Set();
    this.scene.traverse((o) => { if (!o.isMesh) return; for (const mt of [].concat(o.material)) for (const v of Object.values(mt)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); this.renderer.initTexture(v); } });
    for (const side of [0, 1]) for (const h of this.pool[side]) h.z.obiekt.traverse((o) => { if (!o.isMesh) return; for (const mt of [].concat(o.material)) for (const v of Object.values(mt)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); this.renderer.initTexture(v); } });
    this.ready = true;
    this.setOn(this.on);
  }
  async makeHero(side) {
    const z = await this.A.postac(HERO_MODEL[side], { wMiejscu: true, stolek: false });
    z.obiekt.traverse((o) => { if (!o.isMesh) return; o.castShadow = false; for (const mt of [].concat(o.material)) if (mt.isMeshStandardMaterial && !mt.envMap) { mt.envMap = this.env; mt.envMapIntensity = 0.7; mt.needsUpdate = true; } });
    await z.wezDoReki('pistolet');
    z.obiekt.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) if (mt.isMeshStandardMaterial && !mt.envMap) { mt.envMap = this.env; mt.envMapIntensity = 0.8; } });
    return { side, z, s: null, dead: false, aiming: false, dirty: false, acc: 0 };
  }
  // pula: po tyle postaci na stronę, ile wynosi limit (tworzone raz, potem używane ponownie)
  async grow() {
    while (this.growing) await this.growing;
    const need = (side) => this.heroMax - this.pool[side].length - this.heroes.filter((h) => h.side === side).length - this.recover.filter((h) => h.side === side).length;
    this.growing = (async () => { for (const side of [0, 1]) for (let k = need(side); k > 0; k--) this.pool[side].push(await this.makeHero(side)); })();
    try { await this.growing; } finally { this.growing = null; }
  }
  // limit pełnych postaci naraz (menu); nadmiar od razu wraca do brył
  async setHeroMax(n) {
    this.heroMax = Math.max(0, n | 0); this.slowT = 0;
    while (this.heroes.length > this.heroMax) this.release(this.heroes[this.heroes.length - 1]);
    if (this.ready) await this.grow();
  }
  setOn(on) {
    this.on = on; this.group.visible = on;
    if (!on) this.releaseAll();
  }
  pistolClone() { return this.pistol ? this.pistol.clone() : null; }
  releaseAll() { for (const h of this.heroes.slice()) this.release(h); }
  release(h) {
    if (h.s) h.s.hero = null;
    h.s = null; h.z.obiekt.removeFromParent();
    if (h.aiming) { h.z.przestan(); h.aiming = false; }
    if (h.dead) { h.dead = false; h.dirty = true; h.recT = 0; h.z.wstan(); this.recover.push(h); }
    else this.pool[h.side].push(h);
    this.heroes.splice(this.heroes.indexOf(h), 1);
  }
  // Samo-ograniczanie: jeśli z bohaterami klatki trwają wyraźnie za długo (gogle nie nadążają), mniej bohaterów.
  // frameDt: rzeczywisty czas klatki, target: czas klatki ekranu (1/72 s w goglach).
  adapt(frameDt, target) {
    this.dtAvg += (frameDt - this.dtAvg) * 0.05;
    if (!this.heroes.length || this.heroMax <= 0) { this.slowT = 0; return; }
    this.slowT = this.dtAvg > target * 1.3 ? this.slowT + frameDt : 0;
    if (this.slowT > 2.5) {
      this.setHeroMax(this.heroMax - 1);
      if (this.onAdapt) this.onAdapt(this.heroMax);
    }
  }
  // troops: system żołnierzy; P: gracz pieszo ({ c, pos }) albo null
  update(dt, troops, P) {
    this.t += dt;
    if (!this.ready || !this.on) return;
    for (const sh of this.ships) { sh.o.position.set(sh.p0.x + sh.v * this.t, sh.p0.y + Math.sin(this.t * 0.05 + sh.ph) * 6, sh.p0.z); sh.o.rotation.z = Math.sin(this.t * 0.04 + sh.ph) * 0.02; }
    if (this.meteors) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V();
      this.metData.forEach((d, i) => { d.q.multiply(q.setFromAxisAngle(d.ax, d.w * dt)); this.meteors.setMatrixAt(i, m.compose(d.p, d.q, s.setScalar(d.s))); });
      this.meteors.instanceMatrix.needsUpdate = true;
    }
    const t0 = performance.now();
    this.updateHeroes(dt, troops, P);
    // postacie po upadku wstają w tle, zanim wrócą do puli (jedna na klatkę)
    const r = this.recover[0];
    if (r) { r.z.update(0.05); r.recT += 0.05; const st = r.z.stan; if (st.mode === 'rest') r.z.wstan(); if (st.mode === 'loco' && r.recT > 1.5) { r.dirty = false; this.recover.shift(); this.pool[r.side].push(r); } }
    this.stats.heroMs = this.stats.heroMs * 0.9 + (performance.now() - t0) * 0.1;
  }
  updateHeroes(dt, troops, P) {
    if (!P || !troops) { this.releaseAll(); return; }
    const alive = new Set(troops.list);
    const d2 = (s) => (s.pos.x - P.pos.x) ** 2 + (s.pos.z - P.pos.z) ** 2;
    // zwolnij: za daleko, inny statek, żołnierz zniknął, przecięty mieczem, martwy od dawna
    for (const h of this.heroes.slice()) {
      const s = h.s;
      if (!alive.has(s) || s.c !== P.c || s.cut || s.ak && s.alive && troops.wl?.() || d2(s) > HERO_OUT * HERO_OUT || (!s.alive && s.deadT > 12)) this.release(h);
    }
    // przydziel wolne postacie najbliższym żywym żołnierzom z bronią
    const cand = [];
    for (const s of troops.list) if (s.alive && !s.hero && s.c === P.c && !s.sb && !s.ak && s.role !== 'duelist' && !s.cut) { const d = d2(s); if (d < HERO_IN * HERO_IN) cand.push([d, s]); }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, s] of cand) {
      if (this.heroes.length >= this.heroMax) { // limit: zwolnij martwego, jeśli upadek już było widać
        const dead = this.heroes.find((x) => x.dead && x.s.deadT > 4);
        if (!dead) break;
        this.release(dead);
      }
      const h = this.pool[s.side].pop();
      if (!h) continue;
      h.s = s; s.hero = h; h.dead = false; this.heroes.push(h);
      s.c.intG.add(h.z.obiekt);
      h.z.obiekt.position.copy(s.pos); h.z.obiekt.rotation.set(0, s.yaw + Math.PI, 0);
    }
    const aim = V(), hit = V(), dir = V();
    for (const h of this.heroes) {
      const s = h.s, z = h.z;
      z.obiekt.position.copy(s.pos); z.obiekt.rotation.y = s.yaw + Math.PI;        // postacie z paczki patrzą w +Z, żołnierze w −Z
      if (s.alive) {
        z.predkosc(Math.min(4, s.spd || 0));
        const T = s.tgt && s.tgt.pos && (s.tgt.alive !== false) && s.alert ? s.tgt : null;
        if (T) { s.c.intG.localToWorld(aim.copy(T.pos).setY((T.pos.y || 0) + 1.25)); z.celuj(aim); h.aiming = true; }
        else if (h.aiming) { z.przestan(); h.aiming = false; }
      } else if (!h.dead) {
        // trafiony: pchnięcie w pierś, upadek liczony przez ProcAnim
        h.dead = true; if (h.aiming) { z.przestan(); h.aiming = false; }
        z.obiekt.updateWorldMatrix(true, false);
        z.obiekt.localToWorld(hit.set(0, 1.25, 0.05));
        dir.set(0, 0.1, -1).transformDirection(z.obiekt.matrixWorld);
        z.stoj(); z.pchnij(hit, dir, 170);
      }
      if (h.dead) z.procanim._debug.holdRest();
      // ruch ciała liczony co drugą klatkę (na zmianę), położenie i obrót — co klatkę
      h.acc += dt;
      if (((this.frameN + this.heroes.indexOf(h)) & 1) === 0 || h.acc > 0.05) { z.update(Math.min(0.05, h.acc)); h.acc = 0; }
    }
    this.frameN++;
  }
}
