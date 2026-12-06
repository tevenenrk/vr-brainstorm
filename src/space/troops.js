import * as THREE from 'three';
import { walkable, los, navTarget, heightAt } from './interior.js';

// Żołnierze na pokładach krążowników (układ wnętrza danego krążownika: podłoga y = 0, przód −Z).
// Role: crew — chodzą po hangarze, guard — pilnują korytarza i centrum dowodzenia, squad — Twój oddział.
const V = () => new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const CAP = 150, BCAP = 140;
const LOOK = [
  { armor: 0xdcdfe4, legs: 0xaab0b8, helm: 0xf2f2f2, visor: 0xff5040, squad: 0xb8e6b0 },
  { armor: 0x3c4048, legs: 0x2a2d33, helm: 0x23262b, visor: 0x50ff70, squad: 0x6a8a5a },
];
const BOLT_COL = [0xff3a2a, 0x40ff50];
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1);
const _a = V(), _b = V(), _c = V(), _col = new THREE.Color();

function limb(a, b, r) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const g = new THREE.BoxGeometry(r, r, L);
  g.applyMatrix4(new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}
// najmniejsza odległość² odcinka a→b od punktu c
function segDist2(a, b, c) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L2 = abx * abx + aby * aby + abz * abz;
  let t = L2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a.x + abx * t - c.x, y = a.y + aby * t - c.y, z = a.z + abz * t - c.z;
  return x * x + y * y + z * z;
}

export class Troops {
  constructor(scene) {
    this.list = []; this.bolts = []; this.on = {};
    this.player = null;           // { c, pos (stopy), head, side, alive } — gracz pieszo
    this.squadMode = 'follow';    // follow | hold
    const mk = (geo, n, mat) => { const m = new THREE.InstancedMesh(geo, mat || new THREE.MeshLambertMaterial({ color: 0xffffff }), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    const mergeArms = () => { const a = limb([0.23, 1.38, 0], [0.13, 1.22, -0.26], 0.1), b = limb([-0.23, 1.38, 0], [0.04, 1.27, -0.5], 0.1); const g = new THREE.BufferGeometry(); const pa = [...a.toNonIndexed().attributes.position.array, ...b.toNonIndexed().attributes.position.array]; g.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); g.computeVertexNormals(); return g; };
    this.mTorso = mk(new THREE.BoxGeometry(0.44, 0.6, 0.26), CAP);
    this.mHead = mk(new THREE.SphereGeometry(0.15, 10, 8), CAP);
    this.mVisor = mk(new THREE.BoxGeometry(0.22, 0.06, 0.06), CAP, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    this.mLeg = mk(new THREE.BoxGeometry(0.16, 0.84, 0.18).translate(0, -0.42, 0), CAP * 2);
    this.mArm = mk(mergeArms(), CAP);
    this.mGun = mk(new THREE.BoxGeometry(0.07, 0.11, 0.6), CAP, new THREE.MeshLambertMaterial({ color: 0x1c1d22 }));
    this.mBolt = mk(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), BCAP, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.P = {
      torso: new THREE.Matrix4().makeTranslation(0, 1.17, 0), head: new THREE.Matrix4().makeTranslation(0, 1.62, 0),
      visor: new THREE.Matrix4().makeTranslation(0, 1.63, -0.13), gun: new THREE.Matrix4().makeTranslation(0.1, 1.28, -0.38),
    };
  }
  emit(n, ...a) { const f = this.on[n]; if (f) f(...a); }
  spawn(c, side, role, pos, yaw = 0) {
    if (this.list.length >= CAP) return null;
    const s = { c, side, role, pos: pos.clone().setY(0), yaw, hp: role === 'squad' ? 120 : 40, maxHp: role === 'squad' ? 120 : 40, alive: true, deadT: 0, fall: 0, phase: Math.random() * 6, spd: 0,
      cd: rnd(0.5, 1.5), alert: false, alertT: 0, seen: null, goal: null, idle: rnd(0, 3), post: pos.clone().setY(0), postYaw: yaw, strafe: 1, strafeT: 0, scanT: Math.random() * 0.3, tgt: null, idx: 0, ship: null };
    this.list.push(s);
    return s;
  }
  hangarPoint() { for (let k = 0; k < 20; k++) { const p = V().set(rnd(-38, 38), 0, rnd(-28, 30)); if (walkable(p.x, p.z, 0.5)) return p; } return V(); }
  populate(c) {
    for (let k = 0; k < 8; k++) this.spawn(c, c.side, 'crew', this.hangarPoint(), rnd(-3, 3));
    for (const [x, z, y] of [[0, 50, 0], [0, 66, 0], [-8, 82, 0.6], [8, 82, -0.6], [-6, 92, 0.3], [6, 92, -0.3]]) this.spawn(c, c.side, 'guard', V().set(x, 0, z), y);
  }
  spawnSquad(c, ship, side, idx) {
    const p = ship.parkP.clone().add(V().set(ship.parkP.x > 0 ? -7 : 7, 0, 2));
    if (!walkable(p.x, p.z, 0.4)) p.set(ship.parkP.x, 0, ship.parkP.z + 7);
    const s = this.spawn(c, side, 'squad', p, 0);
    if (s) { s.ship = ship; s.idx = idx; }
    return s;
  }
  remove(s) { const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); }
  clearCruiser(c) { this.list = this.list.filter((s) => s.c !== c); this.bolts = this.bolts.filter((b) => b.c !== c); }
  clear() { this.list = []; this.bolts = []; }
  // alarm: wszyscy wrodzy żołnierze w krążowniku ruszają na gracza, z centrum wychodzą posiłki
  alarm(c, playerSide) {
    for (const s of this.list) if (s.c === c && s.alive && s.side !== playerSide) { s.alert = true; s.alertT = 40; if (this.player && this.player.c === c) s.seen = this.player.pos.clone(); }
    if (c.side !== playerSide) for (const [x, z] of [[-4, 93], [4, 93], [0, 90], [-9, 88]]) { const s = this.spawn(c, c.side, 'guard', V().set(x, 0, z), Math.PI); if (s) { s.alert = true; s.alertT = 40; if (this.player) s.seen = this.player.pos.clone(); } }
  }
  fire(c, p, dir, side, dmg, owner, speed = 42) {
    if (this.bolts.length >= BCAP) this.bolts.shift();
    this.bolts.push({ c, p: p.clone(), prev: p.clone(), v: dir.clone().multiplyScalar(speed), side, dmg, owner, life: 2.5 });
    this.emit('shot', c, p, side, owner);
  }
  damage(s, dmg, b) {
    if (!s.alive) return;
    s.hp -= dmg; s.alert = true; s.alertT = 12;
    if (b && b.owner === 'player' && this.player) s.seen = this.player.pos.clone();
    else if (b && b.owner && b.owner.pos) s.seen = b.owner.pos.clone();
    if (s.hp <= 0) { s.alive = false; s.deadT = 0; s.fall = 0; this.emit('kill', s, b); }
  }
  // najbliższy widoczny wróg (żołnierz albo gracz) w tym samym krążowniku
  findTarget(s) {
    const range = s.role === 'squad' ? 40 : s.alert ? 48 : 24;
    let best = null, bd = range;
    for (const o of this.list) {
      if (!o.alive || o.c !== s.c || o.side === s.side) continue;
      const d = Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z);
      if (d < bd && los(s.pos.x, s.pos.z, o.pos.x, o.pos.z)) { bd = d; best = o; }
    }
    const P = this.player;
    if (P && P.alive && P.c === s.c && P.side !== s.side) {
      const d = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
      if (d < bd && los(s.pos.x, s.pos.z, P.pos.x, P.pos.z)) best = { pos: P.pos, head: P.head, player: true };
    }
    return best;
  }
  move(s, to, speed, dt) {
    const n = navTarget(s.pos.x, s.pos.z, to.x, to.z, _a);
    const dx = n.x - s.pos.x, dz = n.z - s.pos.z, L = Math.hypot(dx, dz);
    if (L < 0.25) { s.spd = 0; return true; }
    const st = Math.min(L, speed * dt), nx = s.pos.x + dx / L * st, nz = s.pos.z + dz / L * st;
    if (walkable(nx, nz)) { s.pos.x = nx; s.pos.z = nz; } else if (walkable(nx, s.pos.z)) s.pos.x = nx; else if (walkable(s.pos.x, nz)) s.pos.z = nz;
    s.spd = speed;
    return false;
  }
  faceTo(s, x, z, dt, rate = 6) {
    const want = Math.atan2(-(x - s.pos.x), -(z - s.pos.z));
    let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    s.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
    return Math.abs(d);
  }
  update(dt) {
    const P = this.player;
    for (const s of this.list) {
      if (!s.alive) { s.deadT += dt; s.fall = Math.min(Math.PI / 2, s.fall + dt * 4.5); continue; }
      s.cd -= dt; s.alertT -= dt; s.scanT -= dt;
      if (s.alertT <= 0) s.alert = false;
      if (s.scanT <= 0) { s.scanT = 0.25; s.tgt = this.findTarget(s); if (s.tgt) { s.alert = true; s.alertT = Math.max(s.alertT, 10); s.seen = s.tgt.pos.clone(); for (const o of this.list) if (o.alive && !o.alert && o.c === s.c && o.side === s.side && o.role !== 'squad' && Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < 20) { o.alert = true; o.alertT = 10; o.seen = s.seen.clone(); } } }
      const T = s.tgt && (T0(s.tgt)) ? s.tgt : null;
      s.spd = 0;
      const withP = P && P.alive && P.c === s.c && P.side === s.side;
      if (T) {
        const d = Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z), sq = s.role === 'squad';
        if (sq && withP && this.squadMode === 'follow' && Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) > 12) this.move(s, P.pos, 3.6, dt);
        else if (d > (sq ? 15 : 18) && !(sq && this.squadMode === 'hold')) this.move(s, T.pos, 3.2, dt);
        else if (d < (sq ? 4 : 7)) this.move(s, _b.set(s.pos.x + (s.pos.x - T.pos.x) / d * 3, 0, s.pos.z + (s.pos.z - T.pos.z) / d * 3), 2.4, dt);
        else {
          s.strafeT -= dt; if (s.strafeT <= 0) { s.strafe = Math.random() < 0.5 ? -1 : 1; s.strafeT = rnd(0.8, 2); }
          this.move(s, _b.set(s.pos.x - (T.pos.z - s.pos.z) / d * 2 * s.strafe, 0, s.pos.z + (T.pos.x - s.pos.x) / d * 2 * s.strafe), 1.6, dt);
        }
        const off = this.faceTo(s, T.pos.x, T.pos.z, dt, 7);
        if (s.cd <= 0 && off < 0.25) {
          s.cd = sq ? rnd(0.4, 0.8) : rnd(0.8, 1.5);
          const fwd = _c.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
          const from = V().set(s.pos.x, 1.28, s.pos.z).addScaledVector(fwd, 0.7);
          const aim = T.player ? _b.copy(T.head).setY(T.head.y - 0.35) : _b.set(T.pos.x, 1.2, T.pos.z);
          const dir = aim.sub(from).normalize().add(V().randomDirection().multiplyScalar(sq ? 0.025 : 0.05)).normalize();
          this.fire(s.c, from, dir, s.side, sq ? 20 : 10, s);
        }
      } else if (s.role === 'squad') {
        if (withP && this.squadMode === 'follow') {
          const d = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
          if (d > 3.2) this.move(s, P.pos, d > 8 ? 3.8 : 2.4, dt);
          this.faceTo(s, d > 3.2 ? P.pos.x : s.pos.x + Math.sin(-P.yaw) * 5, d > 3.2 ? P.pos.z : s.pos.z - Math.cos(P.yaw) * 5, dt, 4);
        }
      } else if (s.alert && s.seen) {
        if (this.move(s, s.seen, 3, dt)) s.alert = false;
        this.faceTo(s, _a.x, _a.z, dt, 5);
      } else if (s.role === 'crew') {
        if (s.idle > 0) s.idle -= dt;
        else {
          if (!s.goal) s.goal = this.hangarPoint();
          if (this.move(s, s.goal, 1.4, dt)) { s.goal = null; s.idle = rnd(1.5, 5); }
          else this.faceTo(s, _a.x, _a.z, dt, 3);
        }
      } else {
        // strażnik: wraca na posterunek
        if (Math.hypot(s.post.x - s.pos.x, s.post.z - s.pos.z) > 0.4) { this.move(s, s.post, 1.6, dt); this.faceTo(s, _a.x, _a.z, dt, 3); }
        else { let d = s.postYaw - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * Math.min(1, dt * 2); }
      }
      s.phase += s.spd * dt * 3.2;
    }
    // rozpychanie
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.c !== a.c) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 0.75) { const k = (0.75 - d) / d * 0.5; if (walkable(a.pos.x - dx * k, a.pos.z - dz * k)) { a.pos.x -= dx * k; a.pos.z -= dz * k; } if (walkable(b.pos.x + dx * k, b.pos.z + dz * k)) { b.pos.x += dx * k; b.pos.z += dz * k; } }
      }
      if (P && P.c === a.c) { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 0.01 && d < 0.8) { const k = (0.8 - d) / d; if (walkable(a.pos.x + dx * k, a.pos.z + dz * k)) { a.pos.x += dx * k; a.pos.z += dz * k; } } }
    }
    this.list = this.list.filter((s) => s.alive || s.deadT < 25);
    // pociski
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt; b.prev.copy(b.p); b.p.addScaledVector(b.v, dt);
      let hit = b.life <= 0;
      if (!hit && (b.p.y < 0.02 || b.p.y > heightAt(b.p.x, b.p.z) - 0.02 || !walkable(b.p.x, b.p.z, 0))) { hit = true; this.emit('impact', b.c, b.p, b.side); }
      if (!hit) for (const s of this.list) {
        if (!s.alive || s.c !== b.c || s.side === b.side || s === b.owner) continue;
        const head = segDist2(b.prev, b.p, _a.set(s.pos.x, 1.62, s.pos.z)) < 0.19 * 0.19;
        if (head || segDist2(b.prev, b.p, _a.set(s.pos.x, 1.12, s.pos.z)) < 0.34 * 0.34 || segDist2(b.prev, b.p, _a.set(s.pos.x, 0.55, s.pos.z)) < 0.22 * 0.22) {
          this.damage(s, b.dmg * (head ? 2 : 1), b); this.emit('hit', b.c, b.p, s); hit = true; break;
        }
      }
      if (!hit && P && P.alive && P.c === b.c && b.side !== P.side && b.owner !== 'player') {
        if (segDist2(b.prev, b.p, P.head) < 0.22 * 0.22 || segDist2(b.prev, b.p, _a.copy(P.head).setY(P.head.y - 0.5)) < 0.3 * 0.3) { hit = true; this.emit('playerHit', b.dmg * 0.8, b); }
      }
      if (hit) this.bolts.splice(i, 1);
    }
  }
  render(camWorld) {
    const near = new Map();
    let n = 0, nl = 0, nb = 0;
    for (const s of this.list) {
      const c = s.c;
      if (!near.has(c)) near.set(c, c.g.visible && c.intG.getWorldPosition(_a).distanceTo(camWorld) < 800);
      if (!near.get(c) || n >= CAP) continue;
      const lk = LOOK[s.side];
      _e.set(s.fall, s.yaw, 0); _q.setFromEuler(_e);
      _m.compose(s.pos, _q, _s).premultiply(c.intG.matrixWorld);
      this.mTorso.setMatrixAt(n, _m2.multiplyMatrices(_m, this.P.torso)); this.mTorso.setColorAt(n, _col.setHex(s.role === 'squad' ? lk.squad : lk.armor));
      this.mArm.setMatrixAt(n, _m); this.mArm.setColorAt(n, _col);
      this.mHead.setMatrixAt(n, _m2.multiplyMatrices(_m, this.P.head)); this.mHead.setColorAt(n, _col.setHex(lk.helm));
      this.mVisor.setMatrixAt(n, _m2.multiplyMatrices(_m, this.P.visor)); this.mVisor.setColorAt(n, _col.setHex(s.alive ? lk.visor : 0x222222));
      this.mGun.setMatrixAt(n, _m2.multiplyMatrices(_m, this.P.gun)); this.mGun.setColorAt(n, _col.setHex(0xffffff));
      const sw = s.alive ? Math.sin(s.phase) * Math.min(0.6, s.spd * 0.2) : 0;
      for (const k of [-1, 1]) { _m2.makeRotationX(sw * k).setPosition(k * 0.11, 0.86, 0); this.mLeg.setMatrixAt(nl, _m2.premultiply(_m)); this.mLeg.setColorAt(nl++, _col.setHex(lk.legs)); }
      n++;
    }
    for (const m of [this.mTorso, this.mArm, this.mHead, this.mVisor, this.mGun]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    this.mLeg.count = nl; this.mLeg.instanceMatrix.needsUpdate = true; this.mLeg.instanceColor.needsUpdate = true;
    for (const b of this.bolts) {
      if (!near.get(b.c) && !(b.c.g.visible && b.c.intG.getWorldPosition(_a).distanceTo(camWorld) < 800)) continue;
      _q.setFromUnitVectors(_a.set(0, 0, 1), _b.copy(b.v).normalize());
      _m.compose(b.p, _q, _c.set(0.035, 0.035, 0.8)).premultiply(b.c.intG.matrixWorld);
      this.mBolt.setMatrixAt(nb, _m); this.mBolt.setColorAt(nb++, _col.setHex(BOLT_COL[b.side]));
    }
    this.mBolt.count = nb; this.mBolt.instanceMatrix.needsUpdate = true; this.mBolt.instanceColor.needsUpdate = true;
  }
}
// cel wciąż ważny?
function T0(t) { return t.player ? true : t.alive; }
