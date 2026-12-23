import * as THREE from 'three';
import { Kaiju, POZA0 } from './kaiju.js';
import { Odtwarzacz, clamp, lerp, gl, wrap, rnd } from './ruch.js';
import { RUCHY, STOI, BOJOWA, GARDA, SZARZA, RANNA, ZIEJE1, ZIEJE2 } from './ruchy.js';
import { CW, CH, HALF, WATER_Z } from './city.js';

// Potwór sterowany przez SI: ten sam model co gracz (z głową), własny rig w skali potwora.
// Tryby mózgu: niszczenie miasta (depcze niskie domy, okłada wysokie, kopie, zieje, ryczy, węszy, wali ogonem)
// albo walka z przeciwnikiem (this.foe: gracz, robot, bohater) — podejście, wiele ciosów, garda, uniki, szarża, oddech.
// Ruchy opisuje biblioteka ruchy.js, a ciało (kroki, ciężar, oddech, ogon) dokłada kaiju.js.
const V = () => new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const EYE = 1.6;

export class KaijuAI {
  constructor(scene, city, colors, label) {
    this.city = city; this.label = label;
    this.rig = new THREE.Group(); scene.add(this.rig);
    this.k = new Kaiju(this.rig, scene, { colors, head: true, light: false });
    this.k.onStep = (base, sd) => { if (this.onStep && this.active && this.mode !== 'ko') this.onStep(this.rig.localToWorld(base.clone()), sd, this); };
    this.headL = V().set(0, EYE, 0);
    this.handsW = [0, 1].map(() => ({ p: V(), v: V(), prev: V(), ok: false }));
    this.r = new Odtwarzacz(RUCHY); this.e = new Odtwarzacz(RUCHY);        // ruch główny i nakładana na niego reakcja na cios
    this.poza = { ...POZA0 }; this.pR = {}; this.pE = {}; this.k.celR = [null, null]; this.k.celW = [0, 0];
    // pasek życia
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 40;
    this.barCv = cv; this.barTex = new THREE.CanvasTexture(cv);
    this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.barTex, toneMapped: false, fog: false, depthTest: false }));
    this.bar.renderOrder = 20; this.bar.position.y = 2.05; this.rig.add(this.bar);
    this.maxHp = 260; this.S = 60; this.yaw = 0; this.active = false; this.rig.visible = false; this.showBar = true;
    this.foe = null; this.focus = null; this.autoRise = true;
    this.tempo = 0.62;                 // olbrzymy poruszają się wolniej niż człowiek — czuć masę (filmowo)
    this.foeRange = Infinity;          // dalej niż to: przeciwnik ignorowany, potwór niszczy miasto
    this.dziki = colors && colors.skin === 0x5c3a30;       // czerwony: niższy, szybszy, częściej gryzie i szarżuje
    this.onStep = null; this.onRoar = null; this.onLand = null; this.onSwing = null; this.onCharge = null; this.onRise = null; this.onHurt = null; this.onTail = null;
    this.reset();
  }
  reset() {
    this.hp = this.maxHp; this.alive = true; this.mode = 'go'; this.r.stop(); this.e.stop(); this.stun = 0; this.stunImm = 0; this.guard = 0; this.atkT = 1.5;
    this.vel = V(); this.spd = 0; this.breath = null; this.firing = false; this.roar = 0; this.szarza = null; this.combo = 0; this.unikT = 0; this.pali = 0;
    this.roarT = rnd(5, 9); this.breathT = rnd(9, 15); this.tailT = rnd(6, 10); this.szT = rnd(6, 11); this.nudaT = rnd(3, 6); this.koT = 0; this.landed = false; this.rising = false; this.kroki = 0; this.byloFoe = false;
    this.bTarget = null; this.smashT = 0; this.hitFlash = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.lastBar = -1; this.speed = 0;
    this.rig.quaternion.identity(); this.k.glow = 0; this.k.swing = 0; this.k.wolneNogi = 0; this.k.zmeczenie = this.k.dysz = 0; this.k.ogonOs = null; this.k.spr.ustaw(STOI);
  }
  setViewScale(vs) { this.bar.scale.set(0.3 / vs, 0.047 / vs, 1); }
  spawn(pos, yaw, S) {
    this.S = S; this.rig.position.copy(pos); this.rig.scale.setScalar(S); this.yaw = yaw;
    this.reset(); this.active = true; this.rig.visible = true; this.k.inited = false;
    for (const h of this.handsW) h.ok = false;
    this.k.update(1e-3, this.headL, this.yaw, 0, null, S, 1, STOI, 9);
    this.drawBar(true);
  }
  hide() { this.active = false; this.rig.visible = false; this.k.setBeam(false); this.firing = false; }
  fwd(out = V()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  pos() { return this.rig.position; }
  head() { return this.k.glowaW(); }
  chest() { return this.k.klatkaW(); }
  isAlive() { return this.active && this.alive; }
  spheres() { const S = this.S; return [{ part: 'head', p: this.k.glowaW(), r: 0.17 * S }, { part: 'chest', p: this.k.klatkaW(), r: 0.27 * S }, { part: 'belly', p: this.k.brzuchW(), r: 0.27 * S }]; }
  blockers() { return this.guard > 0 ? this.handsW.map((h) => ({ p: h.p })) : []; }
  get punch() { return this.r.jest() && this.r.a.d.hit ? this.r.a : null; }
  przerwij() { this.r.stop(); this.szarza = null; this.combo = 0; this.k.kopie = 0; this.endBreath(); }
  // części ciała, które właśnie uderzają (dla pętli gry): punkt, prędkość, zasięg, siła
  ostrza() {
    const a = this.r.a; if (!a || a.trafil || !this.r.bije()) return []; const d = a.d, S = this.S, f = this.fwd(), o = (p, v, r) => ({ p, v, r, dmg: a.dmg, ruch: a });
    if (d.czym === 'reka') { const h = this.handsW[a.sd > 0 ? 1 : 0]; return [o(h.p, h.v, 0.1)]; }
    if (d.czym === 'obie') return this.handsW.map((h) => o(h.p, h.v, 0.1));
    if (d.czym === 'glowa') return [o(this.k.usta(), f.multiplyScalar(S), 0.14)];
    if (d.czym === 'stopa') return [o(this.k.stopaW(a.sd), f.multiplyScalar(S), 0.14)];
    if (d.czym === 'cialo') return [o(this.k.klatkaW().addScaledVector(f, 0.15 * S), f.clone().multiplyScalar(S), 0.3)];
    return this.k.tailColliders(S).filter((c) => c.v.length() > 0.7 * S).map((c) => ({ ...o(c.p, c.v, c.r / S), ogon: true }));
  }
  zablokowany() { const a = this.r.a; if (a) { a.trafil = true; this.r.t = Math.max(this.r.t, a.d.hit[1]); } this.stun = 0.25; this.szarza = null; }
  // trafienie przez przeciwnika
  hit(dmg, dir, part, zar = false) {
    if (!this.alive || !this.active) return 0;
    let d = dmg * (part === 'head' ? 1.2 : 1); const gard = this.guard > 0 && part !== 'belly'; if (gard) d *= 0.3;
    this.hp = Math.max(0, this.hp - d);
    const k = Math.min(1, d / 20), h = dir.clone().setY(0); if (h.lengthSq() < 1e-6) h.copy(this.fwd()).negate(); h.normalize();
    if (zar) { this.pali = 0.35; this.vel.addScaledVector(h, 0.004 * this.S); } else {
      this.vel.addScaledVector(h, (0.12 + k * 0.45) * this.S); this.hitFlash = 0.25;
      // reakcja zależy od miejsca, siły i strony ciosu; stopy same dostawiają kroki, gdy ciało leci do tyłu
      const f = this.fwd(), bok = h.x * -f.z + h.z * f.x, sd = bok > 0 ? -1 : 1, duzy = d > 14 && this.stunImm <= 0;
      if (!gard && (duzy || !this.e.jest() || this.e.t > 0.3)) this.e.zacznij(duzy ? 'zatacza' : part === 'head' ? 'trafGlowa' : part === 'belly' ? 'trafBrzuch' : 'trafKlatka', sd, { sila: clamp(0.35 + d / 16, 0.4, 1.15) });
      if (d > 9 && this.stunImm <= 0) { this.stun = Math.max(this.stun, 0.2 + k * 0.5); this.stunImm = 1.8; this.szarza = null; if (this.r.jest() && !this.r.bije() && Math.random() < 0.6) { this.r.stop(); this.k.kopie = 0; } if (this.breath && Math.random() < 0.5) this.endBreath(); }
      else if (this.guard <= 0 && !this.r.jest() && !this.szarza) { const q = Math.random(); if (q < 0.4) this.guard = rnd(0.6, 1.1); else if (q < 0.65) this.unik(); }       // seria ciosów: zasłania się albo uchyla
    }
    if (this.onHurt) this.onHurt(this, d, part, h);
    if (this.hp <= 0) { this.przerwij(); this.alive = false; this.mode = 'ko'; this.koT = 0; this.landed = false; this.rising = false; this.fallDir = h; this.e.stop(); this.k.swing = 0; this.y0 = undefined; }
    this.drawBar();
    return d;
  }
  endBreath() { if (this.breath) { this.breath = null; this.breathT = rnd(10, 18); } this.firing = false; }
  unik() {
    if (this.unikT > 0 || this.r.jest()) return; this.unikT = rnd(1.6, 3); const q = Math.random(), sd = Math.random() < 0.5 ? -1 : 1, n = q < 0.45 ? 'unikBok' : q < 0.75 ? 'odskok' : 'schyla';
    this.r.zacznij(n, sd); const f = this.fwd(); if (n === 'unikBok') this.vel.addScaledVector(V().set(-f.z, 0, f.x), sd * 0.85 * this.S); else if (n === 'odskok') this.vel.addScaledVector(f, -0.95 * this.S);
  }

  // ---------- decyzje ----------
  pickBuilding() {
    const B = this.city.buildings, p = this.rig.position, f = this.fwd(), out = [];
    for (const b of B) {
      if (b.broken > b.n * 0.42) continue;
      const cx = b.x0 + b.nx * CW / 2, cz = b.z0 + b.nz * CW / 2, d = Math.hypot(cx - p.x, cz - p.z);
      let sc = d + rnd(0, 70) - 45 * ((cx - p.x) * f.x + (cz - p.z) * f.z) / (d + 1);
      if (this.focus) sc += 0.9 * Math.hypot(cx - this.focus.x, cz - this.focus.z);
      if (this.prevB === b) sc += 400;
      out.push([sc, b]);
    }
    out.sort((a, b) => a[0] - b[0]);
    const pick = out[(Math.random() * Math.min(4, out.length)) | 0];
    this.prevB = this.bTarget; this.bTarget = pick ? pick[1] : null; this.smashT = 0;
  }
  boxPoint(b, from, y) { return V().set(clamp(from.x, b.x0, b.x0 + b.nx * CW), y, clamp(from.z, b.z0, b.z0 + b.nz * CW)); }
  // wysokość stojącej części budynku nad punktem
  topAt(b) { let top = 0; for (let id = b.c0 + b.n - 1; id >= b.c0; id -= 7) if (this.city.st[id] === 0) { top = (this.city.cy[id] + 1) * CH; break; } return top; }
  atak(n, cel, sd = Math.random() < 0.5 ? -1 : 1) { const d = RUCHY[n]; this.guard = 0; const a = this.r.zacznij(n, sd, { cel: cel ? cel.clone() : null, dmg: d.dmg * rnd(0.85, 1.15), yaw0: this.yaw }); if (d.czym === 'ogon') this.tailT = rnd(6, 11); this.k.kopie = d.czym === 'stopa' ? sd : 0; return a; }
  gest(n, sd) { const a = this.r.zacznij(n, sd); if (n === 'tupie') this.k.kopie = a.sd; return a; }
  startBreath(aim, dur) { this.breath = { t: 0, charge: 1.15, dur, aim, sweep: rnd(-1, 1), aimPt: aim() }; if (this.onCharge) this.onCharge(this); }
  startSpin() { this.atak('ogon', null); }
  zaryczy(n = Math.random() < 0.55 ? 'ryk' : this.dziki && Math.random() < 0.5 ? 'bijePiers' : 'rykNiski') { this.gest(n); this.roarT = rnd(16, 27); }

  update(dtReal) {
    if (!this.active) return;
    const dt = dtReal * this.tempo * (this.dziki ? 1.1 : 1), S = this.S, K = this.k, pos = this.rig.position;
    this.hitFlash = Math.max(0, this.hitFlash - dtReal); K.setFlash(this.hitFlash / 0.25);
    if (this.mode === 'ko') { this.updateKO(dt); return; }
    for (const k of ['stun', 'guard', 'unikT', 'pali']) this[k] = Math.max(0, this[k] - dt);
    for (const k of ['stunImm', 'roarT', 'breathT', 'tailT', 'atkT', 'szT', 'nudaT']) this[k] -= dt;
    const malo = clamp(1 - this.hp / (this.maxHp * 0.4), 0, 1); K.zmeczenie = malo; K.dysz = lerp(K.dysz, Math.max(malo * 0.8, this.r.jest() || this.szarza ? 0.5 : 0), Math.min(1, dt * 0.6));
    let foe = this.foe && this.foe.alive() ? this.foe : null;
    if (!foe && this.byloFoe && this.foe && !this.breath) { this.byloFoe = false; if (!this.szarza) { this.r.stop(); K.kopie = 0; this.gest('triumf'); } }      // przeciwnik padł
    if (foe) this.byloFoe = true;
    if (foe && this.foeRange < Infinity) { const fp = foe.pos(); if (Math.hypot(fp.x - pos.x, fp.z - pos.z) > this.foeRange) foe = null; }
    this.engaged = !!foe;
    let goal = null, stop = 0, face = null, want = 0; const busy = this.r.jest() || this.breath || this.szarza;
    if (foe) {
      const fh = foe.head(), dist = Math.hypot(fh.x - pos.x, fh.z - pos.z) / S, ch = foe.chest ? foe.chest() : fh, maly = foe.name === 'Bohater';
      goal = fh; face = fh; stop = 0.62 * S;
      if (!busy && this.stun <= 0) {
        if (dist < 1.15 && this.atkT <= 0) {
          const L = [['szpon', 3], ['sierp', 2.2], ['podbrodek', 1.3], ['mlot', 1.4], ['pchniecie', 1], ['ugryzienie', this.dziki ? 2.4 : 1.3], ['kopniak', maly ? 0.3 : 1.4]]; if (this.tailT <= 0) L.push(['ogon', 1.6], ['ogonBok', 1.6]);
          this.atak(this.r.losuj(L), Math.random() < 0.55 ? fh : ch); this.atkT = rnd(0.5, 1.4); this.combo = Math.random() < (this.dziki ? 0.5 : 0.35) ? 1 + (Math.random() * 2 | 0) : 0;
        } else if (dist > 1.7 && dist < 5 && this.szT <= 0) { this.szarza = { t: 0 }; this.szT = rnd(11, 19); }
        else if (dist > 1.6 && dist < 9 && this.breathT <= 0) this.startBreath(() => (foe.chest ? foe.chest() : foe.head()), rnd(2, 3));
        else if (this.roarT <= 0 && dist > 1.4) this.zaryczy();
        else if (dist > 1.8 && this.nudaT <= 0) { this.nudaT = rnd(7, 12); this.gest(['ogonZiemia', 'tupie', 'bijePiers', 'otrzasa'][Math.random() * 4 | 0]); }
      }
      // dłoń przeciwnika szybko leci w stronę głowy: garda albo unik
      const hd = this.head(); if (this.guard <= 0 && !busy && this.stun <= 0) for (const h of foe.handsW()) if (h.p.distanceTo(hd) < 0.95 * S && h.v.length() / S > 2.2 && Math.random() < 0.35) { if (Math.random() < 0.6) this.guard = rnd(0.5, 0.9); else this.unik(); break; }
      if (dist < 1.3 && !busy && Math.random() < dt * 0.35) this.strafe = -this.strafe;
    } else {
      // niszczenie miasta
      if (!this.bTarget || this.bTarget.broken > this.bTarget.n * 0.55 || this.smashT > 16) this.pickBuilding();
      const b = this.bTarget;
      if (b) {
        const top = this.topAt(b), cx = b.x0 + b.nx * CW / 2, cz = b.z0 + b.nz * CW / 2;
        if (top < 0.42 * S) {
          // niski dom: wejść na niego (depcze stopami i taranuje ciałem), czasem kopnąć albo przydepnąć
          goal = V().set(cx, 0, cz); stop = 0; face = goal; const d = Math.hypot(cx - pos.x, cz - pos.z);
          if (d < 0.12 * S) this.smashT += dt * 6;
          this.smashT += dt * 0.3;
          if (!busy && this.atkT <= 0 && d < 0.75 * S && d > 0.3 * S && Math.random() < dt * 1.2) { if (Math.random() < 0.6) this.atak('kopniak', V().set(cx, top * 0.6, cz)); else this.gest('tupie'); this.atkT = rnd(1.5, 3); }
          if (top <= 0) this.bTarget = null;
        } else {
          const ch = this.chest(), pt = this.boxPoint(b, ch, Math.max(0.45 * S, Math.min(top - 2, 1.3 * S))), d = Math.hypot(pt.x - pos.x, pt.z - pos.z);
          goal = pt; face = pt; stop = 0.46 * S;
          if (d < 0.68 * S) {
            this.smashT += dt;
            if (!busy && this.atkT <= 0) {
              const L = [['szpon', 3], ['sierp', 2.6], ['mlot', 2.2], ['pchniecie', 1.6], ['podbrodek', 1], ['kopniak', 1.4], ['ugryzienie', 0.7]]; if (this.tailT <= 0) L.push(['ogon', 2], ['ogonBok', 2]);
              pt.x += rnd(-4, 4); pt.y += rnd(-6, 6); pt.z += rnd(-4, 4); this.atak(this.r.losuj(L), pt); this.atkT = rnd(0.3, 1.0); this.combo = Math.random() < 0.35 ? 1 : 0;
            }
          }
        }
      }
      if (!busy) {
        if (this.roarT <= 0) this.zaryczy();
        else if (this.nudaT <= 0) { this.nudaT = rnd(9, 17); this.gest(['rozglada', 'weszy', 'otrzasa', 'ogonZiemia', 'rozglada'][Math.random() * 5 | 0]); }
        else if (this.breathT <= 0) {
          // oddech w budynek przed sobą (80–400 m)
          const f = this.fwd(); let best = null, bs = -1;
          for (const bb of this.city.buildings) {
            if (bb.broken > bb.n * 0.5) continue;
            const cx = bb.x0 + bb.nx * CW / 2, cz = bb.z0 + bb.nz * CW / 2, dx = cx - pos.x, dz = cz - pos.z, d = Math.hypot(dx, dz);
            if (d < 80 || d > 420) continue;
            const s = (dx * f.x + dz * f.z) / d + bb.ny * 0.02 + Math.random() * 0.3; if (s > bs) { bs = s; best = bb; }
          }
          if (best) { const c = V().set(best.x0 + best.nx * CW / 2, best.ny * CH * 0.55, best.z0 + best.nz * CW / 2); this.startBreath(() => c, rnd(2.5, 4)); }
          else this.breathT = 5;
        }
      }
    }
    // ---------- ruch ----------
    const R = this.r.a, dal = goal ? Math.hypot(goal.x - pos.x, goal.z - pos.z) : 0;
    if (goal) { if (dal > stop + 0.05 * S) want = (foe ? (dal / S > 1.5 ? 0.38 : 0.28) : 0.3) * (this.dziki ? 1.12 : 1) * S; else if (foe && dal < stop - 0.12 * S) want = -0.16 * S; }
    if (this.szarza) {
      // szarża barkiem: pochyla się, rozpędza i uderza całym ciężarem
      const s = this.szarza; s.t += dt; want = 0.98 * S * gl((s.t - 0.25) / 0.9);
      if (foe && dal < 0.75 * S) { this.szarza = null; this.atak('bark', null, 1); this.vel.addScaledVector(this.fwd(), 0.5 * S); this.spd *= 0.3; } else if (s.t > 3.2 || !foe || (goal && s.t > 0.6 && Math.abs(wrap(Math.atan2(-(goal.x - pos.x), -(goal.z - pos.z)) - this.yaw)) > 1.1)) { this.szarza = null; this.atkT = 0.8; }
    }
    if (R && R.d.obrot) {
      const O = R.d.obrot, t = this.r.t; let i = 0; while (i < O.length - 2 && O[i + 1][0] <= t) i++; const A = O[i], B = O[i + 1], q = lerp(A[1], B[1], gl((t - A[0]) / (B[0] - A[0]))) * R.sd;
      this.yaw += q - (R.obr || 0); R.obr = q; K.swing = -R.sd * R.d.macha * Math.sin(clamp((t - 0.2) / 1.1, 0, 1) * Math.PI); want = 0;
    } else {
      K.swing *= Math.exp(-dt * 5);
      if (face && this.stun <= 0) { const dy = wrap(Math.atan2(-(face.x - pos.x), -(face.z - pos.z)) - this.yaw), mx = (this.szarza ? 0.7 : R && R.d.hit && this.r.t > R.d.hit[0] ? 0.4 : 1.25) * dt; this.obr = lerp(this.obr || 0, clamp(dy, -mx, mx), Math.min(1, dt * 6)); this.yaw += this.obr; if (Math.abs(dy) > 0.9) want *= 0.2; }
    }
    if (this.stun > 0 || this.breath) want = 0; else if (R) want *= R.d.hit && this.r.t < R.d.hit[0] ? 0.4 : R.d.hit ? 0.2 : 0;
    this.spd += (want - this.spd) * Math.min(1, dt * (this.szarza ? 3 : 1.9));
    const f = this.fwd(), side = V().set(-f.z, 0, f.x), mv = f.clone().multiplyScalar(this.spd);
    if (foe && dal < 1.3 * S && !busy && this.stun <= 0) mv.addScaledVector(side, 0.13 * S * this.strafe);
    pos.addScaledVector(mv, dt).addScaledVector(this.vel, dt); this.vel.multiplyScalar(Math.exp(-dt * 3));
    pos.x = clamp(pos.x, -HALF - 150, HALF + 150); pos.z = clamp(pos.z, -HALF - 150, WATER_Z + 280);
    pos.y += (this.city.terrainAt(pos.x, pos.z) * 0.6 - pos.y) * Math.min(1, dt * 3);
    this.speed = mv.length() + this.vel.length();
    // ---------- przebieg ruchu ----------
    if (R) {
      const t0 = this.r.t; const kon = this.r.krok(dt), t = this.r.t;
      if (R.start) { if (this.onSwing) this.onSwing(this); if (foe && R.cel) { const fh = foe.head(), d = Math.hypot(fh.x - pos.x, fh.z - pos.z) / S; R.cel.copy(R.d.czym === 'reka' ? fh : foe.chest ? foe.chest() : fh).lerp(R.cel, 0.4); if (R.d.pchnij && d > 0.6) this.vel.addScaledVector(this.fwd(), Math.min(1.4, (d - 0.5) * 2.2) * R.d.pchnij * 2 * S); } }
      if (R.d.ryk && t0 < R.d.ryk && t >= R.d.ryk && this.onRoar) this.onRoar(this);
      if (R.d.ogonBum && t0 < R.d.ogonBum && t >= R.d.ogonBum && this.onTail) this.onTail(K.tailW[7].clone(), this);
      if (kon) { K.kopie = 0; if (this.combo > 0 && R.d.hit && foe && this.stun <= 0 && dal < 1.2 * S) { this.combo--; this.atak(this.r.losuj([['szpon', 3], ['sierp', 2], ['podbrodek', 1.5], ['ugryzienie', 1], ['kopniak', 1]]), foe.head(), -R.sd); } }
    }
    this.e.krok(dt); this.roar = this.r.jest('ryk', 'rykNiski', 'triumf', 'bijePiers') ? 1 : 0;
    // ---------- oddech ----------
    if (this.breath) {
      const B = this.breath; B.t += dt; K.glow = Math.min(1, B.t / B.charge) * (0.8 + 0.2 * Math.sin(B.t * 30));
      B.aimPt.lerp(B.aim(), Math.min(1, dt * 2.5)); face = B.aimPt;
      this.yaw += clamp(wrap(Math.atan2(-(face.x - pos.x), -(face.z - pos.z)) - this.yaw), -dt * 0.9, dt * 0.9);
      if (B.t > B.charge) {
        this.firing = true; const fw = this.fwd(); this.beamFrom = K.usta().addScaledVector(fw, 0.04 * S);
        const sw = V().set(-fw.z, 0, fw.x).multiplyScalar(Math.sin((B.t - B.charge) * 1.6) * 0.04 * B.aimPt.distanceTo(this.beamFrom) * B.sweep);
        this.beamDir = B.aimPt.clone().add(sw).sub(this.beamFrom).normalize();
      }
      if (B.t > B.charge + B.dur) this.endBreath();
    } else { this.firing = false; K.glow = Math.max(0, K.glow - dt * 2); }
    this.zlozPoze(dt, foe, face);
    this.animate(dt);
  }
  // składa pozę: postawa → ruch z biblioteki → reakcja na cios → spojrzenie na cel
  zlozPoze(dt, foe, face) {
    const K = this.k, P = this.poza, r = this.r; let baza = foe ? BOJOWA : STOI, w = 9;
    if (this.szarza) { baza = SZARZA; w = 11; } else if (this.breath) { baza = this.breath.t < this.breath.charge ? ZIEJE1 : ZIEJE2; w = 10; } else if (this.guard > 0) { baza = GARDA; w = 14; }
    for (const k in POZA0) P[k] = baza[k]; const zm = K.zmeczenie; if (zm > 0 && !this.szarza) for (const k in RANNA) P[k] += RANNA[k] * zm;
    // żywe stanie: powolne przenoszenie ciężaru i drobne ruchy rąk
    const c = K.czas, zy = foe ? 1.5 : 1; if (!this.szarza) { P.mx += Math.sin(c * 0.55) * 0.035; P.ty += Math.sin(c * 0.47 + 1) * 0.05 * zy; P.tr += Math.sin(c * 0.55) * 0.03; P.ly += Math.sin(c * 0.8) * 0.02 * zy; P.ry += Math.sin(c * 0.73 + 2) * 0.02 * zy; P.lz += Math.sin(c * 0.61) * 0.02 * zy; P.chl += Math.sin(c * 0.9) * 0.12; P.chr += Math.sin(c * 0.77 + 1) * 0.12; }
    let patrz = 1, ac = 0, bc = 0;
    if (r.jest()) {
      const b = { ...P }; r.poza(b, this.pR); for (const k in POZA0) P[k] = this.pR[k]; w = Math.max(r.a.d.w || 9, this.pR.w); ac = this.pR.ac; bc = this.pR.bc; if (!r.a.d.hit) patrz = 0; else if (r.a.d.czym === 'ogon') patrz = 0.3;
      const D = r.a.d.drz; if (D && r.t > D[0] && r.t < D[1]) { P.gp += Math.sin(r.t * 38) * 0.035; P.gy += Math.sin(r.t * 5) * 0.12; P.sz += Math.sin(r.t * 44) * 0.06; }
    }
    if (this.e.jest()) { this.e.poza(POZA0, this.pE); const s = this.e.a.sila; for (const k in POZA0) P[k] += (this.pE[k] - POZA0[k]) * s * (r.jest() ? 0.7 : 1); w = Math.max(w, this.e.a.d.w || 12); patrz *= 0.35; }
    if (this.pali > 0 && !this.breath) { const u = Math.min(1, this.pali * 4), O = RUCHY.oslona.kl[1][1]; for (const [k, v] of [['tp', O.tp], ['kuc', O.kuc], ['gp', O.gp], ['gy', O.gy], ['rx', O.ax], ['ry', O.ay], ['rz', O.az], ['lx', O.bx], ['ly', O.by], ['lz', O.bz]]) P[k] = lerp(P[k], v, u * 0.85); w = Math.max(w, 12); }
    // spojrzenie
    if (face) { const hd = this.head(), g = Math.atan2(face.y - hd.y, Math.hypot(face.x - hd.x, face.z - hd.z) + 0.2 * this.S), y = wrap(Math.atan2(-(face.x - hd.x), -(face.z - hd.z)) - this.yaw); P.gp += clamp(g, -0.75, 0.75) * patrz; P.gy += clamp(y, -1.1, 1.1) * patrz; }
    // dociąganie dłoni do celu ciosu
    const a = r.a; for (let i = 0; i < 2; i++) { const dz = a && a.cel ? (i ? 1 : -1) === a.sd ? ac : bc : 0; K.celW[i] = dz; K.celR[i] = null; if (dz > 0.01) { const m = this._mb || (this._mb = new THREE.Matrix4()); const c2 = a.cel.clone(); if (a.d.czym === 'obie') c2.add(V().set(-this.fwd().z, 0, this.fwd().x).multiplyScalar((i ? 1 : -1) * 0.06 * this.S)); K.celR[i] = this.rig.worldToLocal(c2).applyMatrix4(m.copy(K.MB).invert()); } }
    this.w = w;
  }
  animate(dt) {
    const K = this.k; K.update(dt, this.headL, this.yaw, this.speed, null, this.S, 1, this.poza, this.w || 9);
    for (let i = 0; i < 2; i++) {
      const h = this.handsW[i]; h.p.copy(K.dlonW(i ? 1 : -1));
      if (h.ok) h.v.copy(h.p).sub(h.prev).divideScalar(Math.max(dt, 1e-3)); else h.v.set(0, 0, 0);
      if (h.v.length() > 3000) h.v.set(0, 0, 0);
      h.prev.copy(h.p); h.ok = true;
    }
    this.drawBar();
  }
  // nokaut: chwieje się, uginają się kolana, przewraca się w stronę ciosu, dyszy na ziemi, potem podpiera się i wstaje
  updateKO(dt) {
    this.koT += dt; this.firing = false; const K = this.k, P = this.poza, t = this.koT; K.setBeam(false); K.glow = 0; K.swing *= Math.exp(-dt * 3); K.celR[0] = K.celR[1] = null; for (const k in POZA0) P[k] = POZA0[k];
    const f = this.fwd(), przod = f.dot(this.fallDir), ax = V().set(this.fallDir.z, 0, -this.fallDir.x).normalize(), CH1 = 1.15, UP = 1.35;
    if (!this.rising) {
      const u = clamp((t - CH1) / UP, 0, 1), k = u * u * (1.35 - 0.35 * u); let kat = k * Math.PI / 2 * 0.96; if (t > CH1 + UP) { const o = t - CH1 - UP; kat -= Math.exp(-o * 3.2) * Math.abs(Math.sin(o * 6)) * 0.07; }
      K.wolneNogi = clamp((u - 0.12) * 2.2, 0, 1); K.nogiY = lerp(0.02, przod > 0.3 ? 0.0 : 0.1, u); K.nogiZ = lerp(0, przod < -0.3 ? -0.12 : 0.06, u); K.machanie = 0;
      this.rig.quaternion.setFromAxisAngle(ax, kat); this.y0 = this.y0 ?? this.rig.position.y; this.rig.position.y = this.y0 + Math.sin(kat) * 0.17 * this.S; K.ogonOs = u > 0.3 ? V().set(-this.fallDir.x * 0.25 + f.x * -0.95, 0.02, -this.fallDir.z * 0.25 + f.z * -0.95).normalize() : null;
      const s = clamp(t / 0.5, 0, 1), z = t < CH1 ? 1 : 0, lez = clamp((u - 0.5) * 2, 0, 1), od = Math.sin(t * 2.2) * 0.05 * lez;
      P.kuc = lerp(0.6 * s, 0.15, lez); P.tp = lerp(0.35 * s * (przod < 0 ? 0.3 : 1) + Math.sin(t * 5) * 0.12 * z, przod > 0 ? -0.12 : 0.12, lez) + od * 0.5; P.tr = Math.sin(t * 3.6) * 0.22 * z; P.gp = lerp(-0.6 * s, przod > 0 ? 0.35 : -0.1, lez); P.gy = lerp(Math.sin(t * 4) * 0.35 * z, 0.5, lez); P.gr = 0.3 * lez; P.sz = 0.5 + od;
      P.lx = P.rx = lerp(0.36, 0.5, lez); P.ly = lerp(lerp(1.0, 1.35, u), 1.2, lez); P.ry = lerp(1.0, 1.05, lez); P.lz = P.rz = lerp(-0.2 - u * 0.3, przod > 0 ? -0.1 : 0.12, lez); P.chl = P.chr = 0.5;
      if (u >= 1 && !this.landed) { this.landed = true; K.spr.v.sz = 4; K.spr.v.gp = 3; if (this.onLand) this.onLand(this); }
      if (this.autoRise && t > 7.5) { this.rising = true; this.riseT = 0; }
      this.w = u > 0 && u < 1 ? 7 : 9;
    } else {
      this.riseT += dt; const D = 3.4, r = this.riseT / D, u = gl((r - 0.12) / 0.62), kat = (1 - u) * Math.PI / 2 * 0.96;
      this.rig.quaternion.setFromAxisAngle(ax, kat); this.rig.position.y = this.y0 + Math.sin(kat) * 0.17 * this.S; K.wolneNogi = clamp(1 - (r - 0.4) * 3.2, 0, 1); K.nogiZ = lerp(K.nogiZ, -0.05, Math.min(1, dt * 2)); K.nogiY = lerp(K.nogiY, 0.12, Math.min(1, dt * 2)); if (u > 0.6) K.ogonOs = null;
      const pd = Math.sin(clamp(r / 0.8, 0, 1) * Math.PI); P.kuc = 0.85 * pd; P.tp = 0.75 * pd * (przod < 0 ? 1 : -0.1) + 0.1; P.gp = r < 0.5 ? -0.2 : -0.5 * (1 - r) * 2; P.sz = 0.5; P.lx = P.rx = lerp(0.4, 0.24, r); P.ly = P.ry = lerp(0.75, 1.05, r); P.lz = P.rz = przod < 0 ? lerp(0.25, -0.3, r) : lerp(-0.5, -0.26, r); this.w = 8;
      if (this.riseT >= D) {
        this.rig.quaternion.identity(); this.rig.position.y = this.y0; this.y0 = undefined; K.wolneNogi = 0; K.ogonOs = null; this.mode = 'go'; this.alive = true; this.hp = Math.round(this.maxHp * 0.75); this.rising = false;
        this.gest('otrzasa'); this.roarT = 2.2; if (this.onRise) this.onRise(this);
      }
    }
    this.speed = 0; this.animate(dt);
  }
  drawBar(force) {
    this.bar.visible = this.showBar;
    const v = Math.round(this.hp);
    if (v === this.lastBar && !force) return; this.lastBar = v;
    const c = this.barCv.getContext('2d');
    c.clearRect(0, 0, 256, 40); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, 256, 40);
    c.fillStyle = v > this.maxHp * 0.3 ? '#e85a3a' : '#ff2a1a'; c.fillRect(4, 4, 248 * v / this.maxHp, 32);
    c.fillStyle = '#fff'; c.font = 'bold 22px system-ui'; c.textAlign = 'center'; c.fillText(this.alive ? `${this.label} ${v}` : 'K.O.!', 128, 28);
    this.barTex.needsUpdate = true;
  }
  // kule ciała (taranowanie budynków)
  colliders() { return [this.k.brzuchW(), this.k.klatkaW()]; }
}
