import * as THREE from 'three';
import { Kaiju } from './kaiju.js';
import { CW, CH, HALF, WATER_Z } from './city.js';

// Potwór sterowany przez SI: ten sam model co gracz (z głową), własny rig w skali potwora.
// Tryby mózgu: 'rampage' (niszczy miasto: depcze niskie domy, okłada pazurami wysokie, zieje, ryczy, zamiata ogonem)
// albo walka z przeciwnikiem (this.foe: gracz, robot) — podejście, ciosy, garda, obrót z ogonem, oddech.
const V = () => new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const EYE = 1.6;
const _m = new THREE.Matrix4();

export class KaijuAI {
  constructor(scene, city, colors, label) {
    this.city = city; this.label = label;
    this.rig = new THREE.Group(); scene.add(this.rig);
    this.k = new Kaiju(this.rig, scene, { colors, head: true, light: false });
    this.k.onStep = (base, sd) => { if (this.onStep && this.active) this.onStep(this.rig.localToWorld(base.clone()), sd, this); };
    this.headL = V().set(0, EYE, 0);
    this.handsL = [-1, 1].map((sd) => ({ sd, pos: V().set(sd * 0.2, 1.2, -0.3), q: new THREE.Quaternion() }));
    this.handsW = [0, 1].map(() => ({ p: V(), v: V(), prev: V(), ok: false }));
    // pasek życia
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 40;
    this.barCv = cv; this.barTex = new THREE.CanvasTexture(cv);
    this.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.barTex, toneMapped: false, fog: false, depthTest: false }));
    this.bar.renderOrder = 20; this.bar.position.y = 2.05; this.rig.add(this.bar);
    this.maxHp = 260; this.S = 60; this.yaw = 0; this.active = false; this.rig.visible = false; this.showBar = true;
    this.foe = null; this.focus = null; this.autoRise = true;
    this.tempo = 0.62;                 // olbrzymy poruszają się wolniej niż człowiek — czuć masę (filmowo)
    this.foeRange = Infinity;          // dalej niż to: przeciwnik ignorowany, potwór niszczy miasto
    this.onStep = null; this.onRoar = null; this.onLand = null; this.onSwing = null; this.onCharge = null; this.onRise = null; this.onHurt = null;
    this.reset();
  }
  reset() {
    this.hp = this.maxHp; this.alive = true; this.mode = 'go'; this.punch = null; this.stun = 0; this.guard = 0; this.atkT = 1.5;
    this.vel = V(); this.spd = 0; this.tilt = 0; this.lean = 0; this.tiltDir = V().set(0, 0, 1); this.spin = null; this.breath = null; this.firing = false; this.roar = 0;
    this.roarT = rnd(5, 9); this.breathT = rnd(9, 15); this.tailT = rnd(6, 10); this.koT = 0; this.landed = false; this.rising = false;
    this.bTarget = null; this.smashT = 0; this.hitFlash = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.lastBar = -1; this.speed = 0;
    this.rig.quaternion.identity(); this.k.glow = 0; this.k.jawOpen = 0; this.k.headPitch = 0; this.k.swing = 0;
  }
  setViewScale(vs) { this.bar.scale.set(0.3 / vs, 0.047 / vs, 1); }
  spawn(pos, yaw, S) {
    this.S = S; this.rig.position.copy(pos); this.rig.scale.setScalar(S); this.yaw = yaw;
    this.reset(); this.active = true; this.rig.visible = true; this.k.inited = false;
    for (const h of this.handsW) h.ok = false;
    this.drawBar(true);
  }
  hide() { this.active = false; this.rig.visible = false; this.k.setBeam(false); this.firing = false; }
  fwd(out = V()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  bodyPt(x, y, z) { return V().set(x, y, z).applyAxisAngle(Y, this.yaw); }
  world(l) { return this.rig.localToWorld(l.clone()); }
  pos() { return this.rig.position; }
  head() { this.rig.updateMatrixWorld(); return this.world(this.bodyPt(0, EYE, -0.1)); }
  chest() { this.rig.updateMatrixWorld(); return this.world(this.bodyPt(0, 1.12, 0.04)); }
  isAlive() { return this.active && this.alive; }
  spheres() {
    this.rig.updateMatrixWorld();
    const S = this.S;
    return [['head', this.bodyPt(0, 1.62, -0.12), 0.16], ['chest', this.bodyPt(0, 1.12, 0.04), 0.27], ['belly', this.bodyPt(0, 0.8, 0.08), 0.25]]
      .map(([part, l, r]) => ({ part, p: this.world(l), r: r * S }));
  }
  blockers() { return this.guard > 0 ? this.handsW.map((h) => ({ p: h.p })) : []; }
  // trafienie przez przeciwnika
  hit(dmg, dir, part) {
    if (!this.alive || !this.active) return 0;
    let d = dmg * (part === 'head' ? 1.2 : 1);
    if (this.guard > 0 && part !== 'belly') d *= 0.3;
    this.hp = Math.max(0, this.hp - d);
    const k = Math.min(1, d / 20), h = dir.clone().setY(0); if (h.lengthSq() < 1e-6) h.copy(this.fwd()).negate(); h.normalize();
    this.vel.addScaledVector(h, (0.12 + k * 0.4) * this.S);
    // widoczna reakcja: odchylenie od ciosu, głowa odskakuje, skóra błyska, ryk bólu
    this.tiltDir.lerp(h, this.tilt > 0.05 ? 0.5 : 1).normalize();
    this.tilt = Math.min(0.7, this.tilt + 0.15 + k * 0.45);
    if (this.k.head) { this.k.headPitch += part === 'head' ? 0.45 : 0.2; this.k.jawOpen = 1; }
    this.hitFlash = 0.25;
    if (this.onHurt) this.onHurt(this, d, part, h);
    if (d > 9 && this.stunImm <= 0) { this.stun = Math.max(this.stun, 0.15 + k * 0.35); this.stunImm = 1.6; if (Math.random() < 0.5) this.punch = null; if (this.breath && Math.random() < 0.5) this.endBreath(); }
    else if (this.guard <= 0 && !this.punch && Math.random() < 0.5) this.guard = rnd(0.5, 0.9);     // seria ciosów: zasłania się
    if (this.hp <= 0) {
      this.alive = false; this.mode = 'ko'; this.koT = 0; this.landed = false; this.rising = false;
      this.fallDir = h; this.punch = null; this.spin = null; this.endBreath(); this.k.swing = 0;
    }
    this.drawBar();
    return d;
  }
  endBreath() { if (this.breath) { this.breath = null; this.breathT = rnd(10, 18); } this.firing = false; this.k.glow = 0; }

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
  boxPoint(b, from, y) {
    const x = Math.max(b.x0, Math.min(from.x, b.x0 + b.nx * CW)), z = Math.max(b.z0, Math.min(from.z, b.z0 + b.nz * CW));
    return V().set(x, y, z);
  }
  // wysokość stojącej części budynku nad punktem
  topAt(b) { let top = 0; for (let id = b.c0 + b.n - 1; id >= b.c0; id -= 7) if (this.city.st[id] === 0) { top = (this.city.cy[id] + 1) * CH; break; } return top; }
  startPunch(target, sd) {
    const i = sd < 0 ? 0 : 1;
    this.punch = { i, sd, phase: 'wind', t: 0, target: target.clone(), done: false, dmg: rnd(9, 14) };
    this.guard = 0;
  }
  startBreath(aim, dur) {
    this.breath = { t: 0, charge: 0.9, dur, aim, sweep: rnd(-1, 1), aimPt: aim() };
    if (this.onCharge) this.onCharge(this);
  }
  startSpin() { this.spin = { t: 0, dur: 1.35, dir: Math.random() < 0.5 ? -1 : 1, hit: false }; this.tailT = rnd(7, 12); this.punch = null; }

  update(dtReal) {
    if (!this.active) return;
    const dt = dtReal * this.tempo;
    const S = this.S, K = this.k, pos = this.rig.position;
    this.hitFlash = Math.max(0, this.hitFlash - dtReal);
    K.setFlash(this.hitFlash / 0.25);
    if (this.mode === 'ko') { this.updateKO(dt); return; }
    this.stun = Math.max(0, this.stun - dt); this.stunImm = (this.stunImm || 0) - dt; this.guard = Math.max(0, this.guard - dt); this.tilt = Math.max(0, this.tilt - dt * 1.2);
    this.lean += (this.tilt - this.lean) * Math.min(1, dtReal * (this.tilt > this.lean ? 14 : 3));
    if (this.lean > 0.002) this.rig.quaternion.setFromAxisAngle(V().set(this.tiltDir.z, 0, -this.tiltDir.x), this.lean * 0.42); else this.rig.quaternion.identity();
    this.roarT -= dt; this.breathT -= dt; this.tailT -= dt; this.atkT -= dt;
    let foe = this.foe && this.foe.alive() ? this.foe : null;
    if (foe && this.foeRange < Infinity) { const fp = foe.pos(); if (Math.hypot(fp.x - pos.x, fp.z - pos.z) > this.foeRange) foe = null; }
    this.engaged = !!foe;
    let goal = null, stop = 0, face = null, want = 0;
    const busy = this.punch || this.spin || this.breath || this.roar > 0;
    if (foe) {
      const fh = foe.head(), dist = Math.hypot(fh.x - pos.x, fh.z - pos.z) / S;
      goal = fh; face = fh; stop = 0.56 * S;
      if (!busy && this.stun <= 0) {
        if (dist < 1.1 && this.atkT <= 0) { const ch = foe.chest ? foe.chest() : fh; this.startPunch(Math.random() < 0.55 ? fh : ch, Math.random() < 0.5 ? -1 : 1); this.atkT = rnd(0.6, 1.4); if (Math.random() < 0.35) this.combo = true; }
        else if (dist < 1.15 && this.tailT <= 0 && Math.random() < dt * 0.6) this.startSpin();
        else if (dist > 1.6 && dist < 9 && this.breathT <= 0) this.startBreath(() => (foe.chest ? foe.chest() : foe.head()), rnd(2, 3));
        else if (this.roarT <= 0 && dist > 1.4) { this.roar = 2.4; this.roarT = rnd(18, 28); if (this.onRoar) this.onRoar(this); }
      }
      // garda: dłoń przeciwnika szybko leci w stronę głowy
      const hd = this.head();
      for (const h of foe.handsW()) if (h.p.distanceTo(hd) < 0.9 * S && h.v.length() / S > 2.2 && this.guard <= 0 && !this.punch && !this.spin && this.stun <= 0 && Math.random() < 0.35) this.guard = rnd(0.4, 0.8);
      if (dist < 0.9 && !this.punch && !this.spin && Math.random() < dt * 0.3) this.strafe = -this.strafe;
    } else {
      // niszczenie miasta
      if (!this.bTarget || this.bTarget.broken > this.bTarget.n * 0.55 || this.smashT > 16) this.pickBuilding();
      const b = this.bTarget;
      if (b) {
        const top = this.topAt(b), cx = b.x0 + b.nx * CW / 2, cz = b.z0 + b.nz * CW / 2;
        if (top < 0.42 * S) {
          // niski dom: wejść na niego (depcze stopami i taranuje ciałem)
          goal = V().set(cx, 0, cz); stop = 0; face = goal;
          if (Math.hypot(cx - pos.x, cz - pos.z) < 0.12 * S) this.smashT += dt * 6;
          this.smashT += dt * 0.3;
          if (top <= 0) this.bTarget = null;
        } else {
          const ch = pos.clone().add(this.bodyPt(0, 1.1, 0).multiplyScalar(S));
          const pt = this.boxPoint(b, ch, Math.max(0.45 * S, Math.min(top - 2, 1.3 * S)));
          const d = Math.hypot(pt.x - pos.x, pt.z - pos.z);
          goal = pt; face = pt; stop = 0.44 * S;
          if (d < 0.62 * S) {
            this.smashT += dt;
            if (!busy && this.atkT <= 0) {
              if (this.tailT <= 0 && Math.random() < 0.25) this.startSpin();
              else { pt.x += rnd(-4, 4); pt.y += rnd(-6, 6); pt.z += rnd(-4, 4); this.startPunch(pt, Math.random() < 0.5 ? -1 : 1); this.atkT = rnd(0.45, 1.0); }
            }
          }
        }
      }
      if (!busy) {
        if (this.roarT <= 0) { this.roar = 2.6; this.roarT = rnd(14, 24); if (this.onRoar) this.onRoar(this); }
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
    if (goal) {
      const dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz);
      if (d > stop + 0.05 * S) want = (foe ? (d / S > 1.4 ? 0.36 : 0.3) : 0.3) * S;
      else if (foe && d < stop - 0.14 * S) want = -0.14 * S;
    }
    if (this.spin) {
      const s = this.spin; s.t += dt; const u = s.t / s.dur;
      this.yaw += s.dir * Math.PI * 2 * dt / s.dur * Math.sin(Math.min(1, u) * Math.PI) * 1.57;
      K.swing = s.dir * 1.3 * Math.sin(Math.min(1, u) * Math.PI);
      want = 0;
      if (u >= 1) { this.spin = null; K.swing = 0; }
    } else if (face) {
      const yt = Math.atan2(-(face.x - pos.x), -(face.z - pos.z)), dy = wrap(yt - this.yaw);
      this.yaw += Math.max(-dt * 1.4, Math.min(dt * 1.4, dy));
      if (Math.abs(dy) > 0.9) want *= 0.2;
    }
    if (this.stun > 0) want *= 0.2;
    if (this.punch && this.punch.phase !== 'back') want *= 0.4;
    if (this.breath || this.roar > 0) want = 0;
    this.spd += (want - this.spd) * Math.min(1, dt * 2.2);
    const f = this.fwd(), side = V().set(-f.z, 0, f.x);
    const mv = f.multiplyScalar(this.spd);
    if (foe && goal && Math.hypot(goal.x - pos.x, goal.z - pos.z) < 0.95 * S && !this.spin && !this.breath) mv.addScaledVector(side, 0.1 * S * this.strafe);
    pos.addScaledVector(mv, dt).addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-dt * 3));
    pos.x = Math.max(-HALF - 150, Math.min(HALF + 150, pos.x)); pos.z = Math.max(-HALF - 150, Math.min(WATER_Z + 280, pos.z));
    pos.y += (this.city.terrainAt(pos.x, pos.z) * 0.6 - pos.y) * Math.min(1, dt * 3);
    this.speed = mv.length() + this.vel.length();
    // ---------- ryk, oddech ----------
    if (this.roar > 0) this.roar -= dt;
    if (this.breath) {
      const B = this.breath; B.t += dt;
      K.glow = Math.min(1, B.t / B.charge) * (0.8 + 0.2 * Math.sin(B.t * 30));
      const a = B.aim(); B.aimPt.lerp(a, Math.min(1, dt * 2.5));
      face = B.aimPt;
      const yt = Math.atan2(-(face.x - pos.x), -(face.z - pos.z)); this.yaw += Math.max(-dt * 0.9, Math.min(dt * 0.9, wrap(yt - this.yaw)));
      if (B.t > B.charge) {
        this.firing = true;
        this.rig.updateMatrixWorld();
        const hf = this.head(), fw = this.fwd();
        this.beamFrom = hf.addScaledVector(fw, 0.2 * S).add(V().set(0, -0.02 * S, 0));
        const sw = V().set(-fw.z, 0, fw.x).multiplyScalar(Math.sin((B.t - B.charge) * 1.6) * 0.04 * B.aimPt.distanceTo(this.beamFrom) * B.sweep);
        this.beamDir = B.aimPt.clone().add(sw).sub(this.beamFrom).normalize();
      }
      if (B.t > B.charge + B.dur) this.endBreath();
    } else { this.firing = false; K.glow = Math.max(0, K.glow - dt * 2); }
    // głowa i żuchwa
    const hd = this.head();
    let pitch = 0;
    if (face) pitch = Math.atan2(face.y - hd.y, Math.hypot(face.x - hd.x, face.z - hd.z) + 1);
    if (this.roar > 0) pitch = 0.45 + Math.sin(this.roar * 9) * 0.05;
    K.headPitch += (Math.max(-0.7, Math.min(0.6, pitch)) - K.headPitch) * Math.min(1, dt * 4);
    K.jawOpen += ((this.roar > 0 || this.breath ? 1 : this.punch ? 0.3 : 0.05) - K.jawOpen) * Math.min(1, dt * 6);
    this.poseHands(dt);
    this.animate(dt);
  }
  poseHands(dt) {
    const P = this.punch;
    if (P) {
      P.t += dt;
      const dur = { wind: 0.3, strike: 0.2, back: 0.34 }[P.phase];
      if (P.t > dur) {
        P.t = 0;
        if (P.phase === 'wind') {
          P.phase = 'strike'; if (this.onSwing) this.onSwing(this);
          // doskok: z dystansu cios zaczyna się wypadem do przodu
          if (this.foe) { const fh = this.foe.head(), d = Math.hypot(fh.x - this.rig.position.x, fh.z - this.rig.position.z) / this.S; if (d > 0.62) this.vel.addScaledVector(this.fwd(), Math.min(1.4, (d - 0.5) * 2.2) * this.S); P.target.copy(fh).lerp(P.target, 0.5); }
        }
        else if (P.phase === 'strike') P.phase = 'back';
        else { this.punch = null; if (this.combo) { this.combo = false; if (this.foe && this.foe.alive()) this.startPunch(this.foe.head(), -P.sd); } }
      }
    }
    const walkSw = Math.sin(this.k.walkT * Math.PI) * Math.min(1, this.speed / this.S * 3) * 0.06;
    this.rig.updateMatrixWorld();
    for (let i = 0; i < 2; i++) {
      const sd = i === 0 ? -1 : 1, H = this.handsL[i];
      const guardL = this.guard > 0 ? this.bodyPt(sd * 0.09, 1.5, -0.24) : this.breath ? this.bodyPt(sd * 0.26, 1.08, -0.2) : this.bodyPt(sd * 0.2, 1.2 + sd * walkSw * 0.3, -0.3 - sd * walkSw);
      let tgt = guardL, q = null;
      const sh = this.bodyPt(sd * 0.21, 1.31, 0.03);
      if (P && P.i === i) {
        let hitL = this.rig.worldToLocal(P.target.clone());
        const d = hitL.clone().sub(sh); if (d.length() > 0.74) d.setLength(0.74); hitL = sh.clone().add(d);
        const windL = this.bodyPt(sd * 0.32, 1.42, 0.04);
        const u = Math.min(1, P.t / ({ wind: 0.3, strike: 0.2, back: 0.34 }[P.phase]));
        if (P.phase === 'wind') tgt = guardL.clone().lerp(windL, u * (2 - u));
        else if (P.phase === 'strike') { tgt = windL.clone().lerp(hitL, u * u); q = new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(sh, hitL, Y)); }
        else tgt = hitL.clone().lerp(guardL, u);
      }
      if (P && P.i === i && P.phase === 'strike') H.pos.copy(tgt); else H.pos.lerp(tgt, Math.min(1, dt * 12));
      if (!q) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.guard > 0 ? 0.5 : -0.45, this.yaw + sd * 0.15, 0, 'YXZ'));
      H.q.slerp(q, Math.min(1, dt * 14));
    }
  }
  animate(dt) {
    this.k.update(dt, this.headL, this.yaw, this.speed, this.handsL, this.S);
    this.rig.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const h = this.handsW[i];
      this.k.hands[i].getWorldPosition(h.p);
      if (h.ok) h.v.copy(h.p).sub(h.prev).divideScalar(Math.max(dt, 1e-3)); else h.v.set(0, 0, 0);
      if (h.v.length() > 3000) h.v.set(0, 0, 0);
      h.prev.copy(h.p); h.ok = true;
    }
    this.drawBar();
  }
  updateKO(dt) {
    this.koT += dt; this.firing = false; this.k.setBeam(false); this.k.glow = 0;
    const ax = V().set(this.fallDir.z, 0, -this.fallDir.x).normalize();
    if (!this.rising) {
      const f = Math.min(1, (this.koT / 1.5) ** 2);
      this.rig.quaternion.setFromAxisAngle(ax, f * Math.PI / 2 * 0.9);
      if (f >= 1 && !this.landed) { this.landed = true; if (this.onLand) this.onLand(this); }
      if (this.autoRise && this.koT > 7) { this.rising = true; this.riseT = 0; }
    } else {
      this.riseT += dt; const f = 1 - Math.min(1, this.riseT / 2);
      this.rig.quaternion.setFromAxisAngle(ax, f * f * Math.PI / 2 * 0.9);
      if (this.riseT >= 2) {
        this.rig.quaternion.identity(); this.mode = 'go'; this.alive = true; this.hp = Math.round(this.maxHp * 0.75); this.rising = false;
        this.roar = 2.4; this.roarT = rnd(18, 28); if (this.onRoar) this.onRoar(this); if (this.onRise) this.onRise(this);
      }
    }
    this.k.jawOpen += (0.5 - this.k.jawOpen) * Math.min(1, dt * 3);
    this.speed = 0;
    this.poseHands(dt);
    this.animate(dt);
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
  colliders() {
    const p = this.rig.position, S = this.S, c = this.bodyPt(0, 0, -0.04).multiplyScalar(S);
    return [V().set(p.x + c.x, p.y + 0.78 * S, p.z + c.z), V().set(p.x + c.x, p.y + 1.15 * S, p.z + c.z)];
  }
}
