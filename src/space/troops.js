import * as THREE from 'three';
import { walkable, los, navTarget, heightAt, inCommand, randomDeckPoint, BUTTON, BREACH } from './interior.js';
import { makeSaber, setBlade, BLADE_LEN, segSeg2 } from './saber.js';

// Żołnierze na pokładach krążowników (układ wnętrza danego krążownika: podłoga y = 0, przód −Z).
// Role: crew — chodzą po hangarze i pomieszczeniach, guard — pilnują korytarzy i centrum dowodzenia, squad — Twój oddział,
// assault — desant z łodzi („kleszcza”): przebija się korytarzami do centrum dowodzenia,
// duelist — szermierz z mieczem świetlnym przy przycisku autodestrukcji (odbija strzały, tnie z bliska).
// Każdy żołnierz z polem sb walczy mieczem świetlnym zamiast pistoletu.
const V = () => new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const CAP = 300, BCAP = 220;
const LOOK = [
  { armor: 0xdcdfe4, legs: 0xaab0b8, helm: 0xf2f2f2, visor: 0xff5040, squad: 0xb8e6b0, assault: 0xe8c890, saber: 0x9ab8e8 },
  { armor: 0x3c4048, legs: 0x2a2d33, helm: 0x23262b, visor: 0x50ff70, squad: 0x6a8a5a, assault: 0x6a5a3a, saber: 0x6a3a3a },
];
const DUEL = { armor: 0x2a1416, legs: 0x1a0c0e, helm: 0x140808, visor: 0xff2a10 };
const BOLT_COL = [0xff3a2a, 0x40ff50];
const TINT = [[0xb8c4d8, 0x90e080, 0xe8b860], [0x9ab08c, 0x60d060, 0xd09050]], CIECIA = ['c_gora', 'c_bok', 'c_lewe'];
const DUEL_COL = 0xff2a14;
const SABER_COL = [0x4aa8ff, 0xff7a1a];
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, -1);
const ZGON = ['zgon_tyl', 'zgon_przod', 'zgon_bok', 'zgon_kolana', 'zgon_osun'];
const WRECZ = { prosty: 0.52, lokiec: 0.8, kop: 1.05, okrezne: 1.25 }, TRAF = { traf_glowa: 0.6, traf_brzuch: 0.8, zatocz: 1.25 };      // ruchy „na raz” i ile trwają (s)
const POSE = { guard: [-0.25, 0.8, -0.55], block: [-0.92, 0.3, -0.25], raised: [0.35, 0.75, 0.55], end: [-0.55, -0.35, -0.75], stag: [0.25, 0.9, 0.4] };
for (const k in POSE) POSE[k] = new THREE.Vector3(...POSE[k]).normalize();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _col = new THREE.Color(), _m3 = new THREE.Matrix4(), _m4 = new THREE.Matrix4(), _wq = new THREE.Quaternion();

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
    this.saber = null;            // miecz gracza w układzie wnętrza: { A, B, r, assist, fwd } — odbija strzały
    this.playerBlock = false;     // komputer: gracz trzyma gardę (PPM)
    this.duelBlades = [0, 1].map(() => { const g = makeSaber(DUEL_COL); g.visible = false; scene.add(g); return g; });
    const mk = (geo, n, mat) => { const m = new THREE.InstancedMesh(geo, mat || new THREE.MeshLambertMaterial({ color: 0xffffff }), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    const mergeArms = () => { const a = limb([0.23, 1.38, 0], [0.13, 1.22, -0.26], 0.1), b = limb([-0.23, 1.38, 0], [0.04, 1.27, -0.5], 0.1); const g = new THREE.BufferGeometry(); const pa = [...a.toNonIndexed().attributes.position.array, ...b.toNonIndexed().attributes.position.array]; g.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); g.computeVertexNormals(); return g; };
    this.mTorso = mk(new THREE.BoxGeometry(0.44, 0.6, 0.26), CAP);
    this.mHead = mk(new THREE.SphereGeometry(0.15, 10, 8), CAP);
    this.mVisor = mk(new THREE.BoxGeometry(0.22, 0.06, 0.06), CAP, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    this.mLeg = mk(new THREE.BoxGeometry(0.16, 0.84, 0.18).translate(0, -0.42, 0), CAP * 2);
    this.mArm = mk(mergeArms(), CAP);
    this.mGun = mk(new THREE.BoxGeometry(0.07, 0.11, 0.6), CAP, new THREE.MeshLambertMaterial({ color: 0x1c1d22 }));
    // miecze zwykłych żołnierzy: rdzeń + poświata (instancje)
    this.mBlade = mk(new THREE.CylinderGeometry(0.017, 0.017, 1, 6, 1).translate(0, 0.5, 0), CAP, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    this.mGlow = mk(new THREE.CylinderGeometry(0.05, 0.04, 1.04, 8, 1, true).translate(0, 0.5, 0), CAP, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.mBolt = mk(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), BCAP, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.P = {
      torso: new THREE.Matrix4().makeTranslation(0, 1.17, 0), head: new THREE.Matrix4().makeTranslation(0, 1.62, 0),
      visor: new THREE.Matrix4().makeTranslation(0, 1.63, -0.13), gun: new THREE.Matrix4().makeTranslation(0.1, 1.28, -0.38),
    };
  }
  emit(n, ...a) { const f = this.on[n]; if (f) f(...a); }
  spawn(c, side, role, pos, yaw = 0, saber = role === 'duelist') {
    if (this.list.length >= CAP) return null;
    const hp = role === 'squad' ? 120 : role === 'duelist' ? 100 : role === 'assault' ? 55 : 40;
    const s = { c, side, role, pos: pos.clone().setY(0), yaw, hp, maxHp: hp, alive: true, deadT: 0, fall: 0, phase: Math.random() * 6, spd: 0, cut: null, cutCd: 0, clashCd: 0,
      sb: saber ? { k: 0, lit: false, st: 'guard', t: 0, cd: 1, blockT: 0, A: V(), B: V(), A0: V(), B0: V(), dir: POSE.guard.clone(), hit: false } : null,
      cd: rnd(0.5, 1.5), alert: false, alertT: 0, seen: null, goal: null, idle: rnd(0, 3), post: pos.clone().setY(0), postYaw: yaw, strafe: 1, strafeT: 0, scanT: Math.random() * 0.3, tgt: null, idx: (this.nr = (this.nr || 0) + 1) % 100, wob: Math.random() * 100, ship: null, room: null };
    this.list.push(s);
    return s;
  }
  hangarPoint() { for (let k = 0; k < 20; k++) { const p = V().set(rnd(-38, 38), 0, rnd(-28, 30)); if (walkable(p.x, p.z, 0.5)) return p; } return V(); }
  populate(c) {
    for (let k = 0; k < 8; k++) this.spawn(c, c.side, 'crew', this.hangarPoint(), rnd(-3, 3));
    // posterunki: kręgosłup, skrzyżowania, korytarze boczne, wejście i środek centrum dowodzenia
    for (const [x, z, y] of [[0, 45, 0], [1, 57, 0], [-29, 56, 1.2], [29, 56, -1.2], [-1, 86, 0], [-29, 86, 1.6], [29, 86, -1.6], [1, 113, 0], [-29, 114, 1.6], [29, 114, -1.6], [0, 136, 0],
      [-8, 144, 0.6], [8, 144, -0.6], [-6, 155, 0.3], [6, 155, -0.3]]) this.spawn(c, c.side, 'guard', V().set(x, 0, z), y);
    // strażnicy z mieczami
    for (const [x, z, y] of [[-1.2, 100, 0], [1.2, 70, 0], [-4, 141.5, 0.3]]) this.spawn(c, c.side, 'guard', V().set(x, 0, z), y, true);
    for (const room of ['barracks', 'barracks', 'storage', 'mess', 'mess', 'engine', 'engine']) { const [x, z] = randomDeckPoint(room); const s = this.spawn(c, c.side, 'crew', V().set(x, 0, z), rnd(-3, 3)); if (s) s.room = room; }
    this.spawn(c, c.side, 'duelist', V().set(1.9, 0, BUTTON.z - 1.4), 0.25);
  }
  // desant: 20 żołnierzy wybiega z kabiny łodzi wbitej w burtę k (część z mieczami)
  spawnAssault(c, side, k, n = 20, sabers = 7) {
    const b = BREACH[k], out = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 2), x = b.x + b.s * (1.2 + (row % 10) * 0.85), z = b.z + (i % 2 ? 0.8 : -0.8);
      const s = this.spawn(c, side, 'assault', V().set(x, 0, z), b.s > 0 ? -Math.PI / 2 : Math.PI / 2, i % 3 === 1 && sabers-- > 0);
      if (!s) break;
      s.alert = true; s.alertT = 1e9; s.cd = rnd(0.2, 1.2); s.idle = i * 0.12; s.pod = k;
      s.goal = V().set(rnd(-8, 8), 0, rnd(BUTTON.z - 12, BUTTON.z - 2));
      out.push(s);
    }
    // obrońcy dostają meldunek o wtargnięciu
    for (const o of this.list) if (o.c === c && o.alive && o.side === c.side && o.role === 'guard' && !o.sb && Math.random() < 0.5) { o.alert = true; o.alertT = 30; o.seen = V().set(b.x - b.s * 3, 0, b.z); }
    this.emit('breach', c, k);
    return out;
  }
  attackers(c) { let n = 0; for (const s of this.list) if (s.c === c && s.alive && s.side !== c.side) n++; return n; }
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
    if (c.side !== playerSide) for (const [x, z] of [[-4, BUTTON.z + 1.4], [4, BUTTON.z + 1.4], [0, BUTTON.z - 1.6], [-9, BUTTON.z - 3.6]]) { const s = this.spawn(c, c.side, 'guard', V().set(x, 0, z), Math.PI); if (s) { s.alert = true; s.alertT = 40; if (this.player) s.seen = this.player.pos.clone(); } }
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
    else if (!s.sb && !s.ak && !s.hero && dmg >= 10) { const k = Math.random() < 0.4 ? 'traf_glowa' : 'traf_brzuch'; s.ak = { k, t: 0, dl: TRAF[k] }; }
  }
  // walka wręcz: cios pięścią, łokciem albo kopniak; trafia dopiero, gdy ręka albo noga dolatuje
  wrecz(s, T) {
    const q = Math.random(), k = q < 0.35 ? 'prosty' : q < 0.55 ? 'lokiec' : q < 0.82 ? 'kop' : 'okrezne'; s.cd = rnd(0.9, 1.5); s.ak = { k, t: 0, dl: WRECZ[k], cel: T };
  }
  akcjaKrok(s, dt) {
    const a = s.ak; a.t += dt; const T = a.cel;
    if (T) {
      this.faceTo(s, T.pos.x, T.pos.z, dt, 6);
      if (a.t > a.dl * 0.36) {
        a.cel = null;
        if (T0(T) && Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z) < 1.7) {
          this.emit('cios', s.c, _a.set(T.pos.x, 1.25, T.pos.z).clone(), a.k);
          if (T.player) this.emit('playerHit', a.k === 'prosty' ? 8 : 13, null, 'cios');
          else { this.damage(T, a.k === 'prosty' ? 14 : 22, { owner: s }); if (T.alive && !T.sb) T.ak = { k: a.k === 'okrezne' || a.k === 'kop' ? 'zatocz' : 'traf_glowa', t: 0, dl: a.k === 'okrezne' || a.k === 'kop' ? 1.25 : 0.6, cx: Math.sin(s.yaw) * -0.44, cz: Math.cos(s.yaw) * -0.44 }; }
        }
      }
    }
    if (a.k === 'zatocz' && a.cx !== undefined) { const x = s.pos.x + a.cx * dt, z = s.pos.z + a.cz * dt; if (walkable(x, z, 0.3, true, s.c)) { s.pos.x = x; s.pos.z = z; } }
    if (a.t >= a.dl) s.ak = null;
  }
  // cięcie mieczem: żołnierz pada przecięty na pół
  cutDown(s, h, sgn, by) {
    if (!s.alive) return;
    s.alive = false; s.hp = 0; s.deadT = 0; s.fall = 0; s.cut = { h: Math.max(0.75, Math.min(1.45, h)), t: 0, sgn: sgn || 1 };
    this.emit('kill', s, by || null);
  }
  // pocisk odbity od miecza: leci w strzelca (albo w bok)
  deflect(b, at, side, owner, aimShooter = true) {
    const sh = b.owner, P = this.player;
    let aim = null;
    if (aimShooter) {
      if (sh === 'player' && P) aim = _d.copy(P.head).setY(P.head.y - 0.35);
      else if (sh && sh.pos && sh.alive) aim = _d.set(sh.pos.x, 1.2, sh.pos.z);
    }
    const dir = aim ? aim.clone().sub(at).normalize().add(V().randomDirection().multiplyScalar(0.03)).normalize()
      : b.v.clone().normalize().negate().add(V().randomDirection().multiplyScalar(0.5)).normalize();
    if (!aim && dir.y < -0.2) dir.y = -dir.y * 0.3;
    b.p.copy(at); b.prev.copy(at); b.v.copy(dir).multiplyScalar(Math.max(42, b.v.length() * 1.15));
    b.side = side; b.owner = owner; b.life = 2.5; b.dmg = owner === 'player' ? 40 : Math.max(b.dmg, 20);
    this.emit('deflect', b.c, at, owner);
  }
  // gracz trafia mieczem żołnierza; szermierz może sparować
  saberStrike(s, at, sgn) {
    if (!s.alive || s.cutCd > 0) return 'none';
    const sb = s.sb;
    if (sb && sb.k > 0.5 && sb.st !== 'stagger' && sb.st !== 'swing' && this.player) {
      const P = this.player, off = Math.abs(Math.atan2(Math.sin(Math.atan2(-(P.pos.x - s.pos.x), -(P.pos.z - s.pos.z)) - s.yaw), Math.cos(Math.atan2(-(P.pos.x - s.pos.x), -(P.pos.z - s.pos.z)) - s.yaw)));
      if (off < 1.3 && Math.random() < (s.role === 'duelist' ? 0.6 : 0.3)) { s.cutCd = 0.35; sb.st = 'guard'; sb.blockT = 0.35; sb.cd = Math.min(sb.cd, 0.25); this.emit('clash', s.c, at, false); return 'block'; }
    }
    this.cutDown(s, at.y, sgn, { owner: 'player' }); this.emit('cut', s.c, at, s);
    return 'cut';
  }
  // ostrze gracza zderzyło się z ostrzem szermierza
  bladeClash(s, at) {
    if (s.clashCd > 0 || !s.sb) return;
    s.clashCd = 0.25; const sb = s.sb;
    if (sb.st === 'swing') { sb.st = 'stagger'; sb.t = 0; this.emit('clash', s.c, at, true); }
    else { if (sb.st === 'windup') { sb.st = 'guard'; sb.cd = 0.5; } this.emit('clash', s.c, at, false); }
  }
  // najbliższy widoczny wróg (żołnierz albo gracz) w tym samym krążowniku
  findTarget(s) {
    const range = s.sb ? (s.alert ? 26 : 16) : s.role === 'squad' ? 40 : s.alert ? 48 : 24;
    let best = null, bd = range;
    for (const o of this.list) {
      if (!o.alive || o.c !== s.c || o.side === s.side) continue;
      const dx = o.pos.x - s.pos.x, dz = o.pos.z - s.pos.z;
      if (Math.abs(dx) > bd || Math.abs(dz) > bd) continue;
      const d = Math.hypot(dx, dz);
      if (d < bd && los(s.pos.x, s.pos.z, o.pos.x, o.pos.z, s.c)) { bd = d; best = o; }
    }
    const P = this.player;
    if (P && P.alive && P.c === s.c && P.side !== s.side) {
      const d = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
      if (d < bd && los(s.pos.x, s.pos.z, P.pos.x, P.pos.z, s.c)) best = { pos: P.pos, head: P.head, player: true };
    }
    return best;
  }
  move(s, to, speed, dt) {
    const n = navTarget(s.pos.x, s.pos.z, to.x, to.z, _a, s.c);
    const dx = n.x - s.pos.x, dz = n.z - s.pos.z, L = Math.hypot(dx, dz);
    if (L < 0.25) { s.spd = 0; return true; }
    const st = Math.min(L, speed * dt), nx = s.pos.x + dx / L * st, nz = s.pos.z + dz / L * st;
    const c = s.c;
    if (walkable(nx, nz, 0.3, true, c)) { s.pos.x = nx; s.pos.z = nz; } else if (walkable(nx, s.pos.z, 0.3, true, c)) s.pos.x = nx; else if (walkable(s.pos.x, nz, 0.3, true, c)) s.pos.z = nz;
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
      if (!s.alive) { s.deadT += dt; if (s.cut) { s.cut.t += dt; if (s.cut.t > 0.45) s.fall = Math.min(Math.PI / 2, s.fall + dt * 3); } else s.fall = Math.min(Math.PI / 2, s.fall + dt * 4.5); continue; }
      s.cd -= dt; s.alertT -= dt; s.scanT -= dt; s.cutCd -= dt; s.clashCd -= dt;
      if (s.role === 'assault') { s.alert = true; s.alertT = 1e9; }
      if (s.sb) { this.saberAI(s, dt, P); s.phase += s.spd * dt * 3.2; continue; }
      if (s.alertT <= 0) s.alert = false;
      if (s.scanT <= 0) { s.scanT = 0.25; s.tgt = this.findTarget(s); if (s.tgt) { s.alert = true; s.alertT = Math.max(s.alertT, 10); s.seen = s.tgt.pos.clone(); for (const o of this.list) if (o.alive && !o.alert && o.c === s.c && o.side === s.side && o.role !== 'squad' && Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < 20) { o.alert = true; o.alertT = 10; o.seen = s.seen.clone(); } } }
      const T = s.tgt && (T0(s.tgt)) ? s.tgt : null;
      s.spd = 0; if (s.ak) { this.akcjaKrok(s, dt); continue; }
      const withP = P && P.alive && P.c === s.c && P.side === s.side;
      if (T) {
        const d = Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z), sq = s.role === 'squad';
        if (sq && withP && this.squadMode === 'follow' && Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) > 12) this.move(s, P.pos, 3.6, dt);
        else if (d < 4.5 && this.modele && s.idx % 5 < 3 && !T.sb) { if (d > 1.25) this.move(s, T.pos, 3.6, dt); else if (s.cd <= 0) { this.faceTo(s, T.pos.x, T.pos.z, dt, 9); this.wrecz(s, T); continue; } }
        else if (d > (sq ? 15 : 18) && !(sq && this.squadMode === 'hold')) this.move(s, T.pos, 3.2, dt);
        else if (d < (sq ? 4 : 7)) this.move(s, _b.set(s.pos.x + (s.pos.x - T.pos.x) / d * 3, 0, s.pos.z + (s.pos.z - T.pos.z) / d * 3), 2.4, dt);
        else {
          s.strafeT -= dt; if (s.strafeT <= 0) { s.strafe = Math.random() < 0.5 ? -1 : 1; s.strafeT = rnd(0.8, 2); }
          this.move(s, _b.set(s.pos.x - (T.pos.z - s.pos.z) / d * 2 * s.strafe, 0, s.pos.z + (T.pos.x - s.pos.x) / d * 2 * s.strafe), 1.6, dt);
        }
        const off = this.faceTo(s, T.pos.x, T.pos.z, dt, 7);
        if (s.cd <= 0 && off < 0.25 && !(d < 1.8 && this.modele && s.idx % 5 < 3 && !T.sb)) {
          s.cd = sq ? rnd(0.4, 0.8) : rnd(0.8, 1.5);
          const fwd = _c.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
          const from = V().set(s.pos.x, 1.28, s.pos.z).addScaledVector(fwd, 0.7);
          const aim = T.player ? _b.copy(T.head).setY(T.head.y - 0.35) : _b.set(T.pos.x, 1.2, T.pos.z);
          const dir = aim.sub(from).normalize().add(V().randomDirection().multiplyScalar(sq ? 0.025 : 0.05)).normalize();
          this.fire(s.c, from, dir, s.side, sq ? 20 : 10, s);
        }
      } else this.roam(s, dt, P, withP);
      s.phase += s.spd * dt * 3.2;
    }
    this.reinforce(dt);
    // rozpychanie
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.c !== a.c) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (dx > 0.75 || dx < -0.75 || dz > 0.75 || dz < -0.75) continue;
        if (d > 0.01 && d < 0.75) { const k = (0.75 - d) / d * 0.5; if (walkable(a.pos.x - dx * k, a.pos.z - dz * k, 0.3, true, a.c)) { a.pos.x -= dx * k; a.pos.z -= dz * k; } if (walkable(b.pos.x + dx * k, b.pos.z + dz * k, 0.3, true, b.c)) { b.pos.x += dx * k; b.pos.z += dz * k; } }
      }
      if (P && P.c === a.c) { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 0.01 && d < 0.8) { const k = (0.8 - d) / d; if (walkable(a.pos.x + dx * k, a.pos.z + dz * k, 0.3, true, a.c)) { a.pos.x += dx * k; a.pos.z += dz * k; } } }
    }
    this.list = this.list.filter((s) => s.alive || s.deadT < 25);
    // pociski
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt; b.prev.copy(b.p); b.p.addScaledVector(b.v, dt);
      let hit = b.life <= 0;
      if (!hit && (b.p.y < 0.02 || b.p.y > heightAt(b.p.x, b.p.z) - 0.02 || !walkable(b.p.x, b.p.z, 0, b.p.y < 1.0, b.c))) { hit = true; this.emit('impact', b.c, b.p, b.side); }
      // miecz gracza: odbija wrogie strzały
      const SB = this.saber;
      if (!hit && SB && P && P.alive && P.c === b.c && b.side !== P.side) {
        let def = segSeg2(b.prev, b.p, SB.A, SB.B, _c, _b) < SB.r * SB.r;
        if (!def && SB.assist && b.roll === undefined && segDist2(b.prev, b.p, P.head) < 1.4 * 1.4 && b.v.dot(SB.fwd) < -0.3 * b.v.length()) { b.roll = Math.random(); def = b.roll < 0.85; if (def) _b.copy(P.head).addScaledVector(SB.fwd, 0.6).setY(P.head.y - 0.3); }
        if (def) { this.deflect(b, _b.clone(), P.side, 'player', SB.assist || Math.random() < 0.7); continue; }
      }
      let deflected = false;
      if (!hit) for (const s of this.list) {
        if (!s.alive || s.c !== b.c || s.side === b.side || s === b.owner) continue;
        const ox = s.pos.x - b.p.x, oz = s.pos.z - b.p.z;
        if (ox > 4 || ox < -4 || oz > 4 || oz < -4) continue;
        const head = segDist2(b.prev, b.p, _a.set(s.pos.x, 1.62, s.pos.z)) < 0.19 * 0.19;
        if (head || segDist2(b.prev, b.p, _a.set(s.pos.x, 1.12, s.pos.z)) < 0.34 * 0.34 || segDist2(b.prev, b.p, _a.set(s.pos.x, 0.55, s.pos.z)) < 0.22 * 0.22) {
          const sb = s.sb;
          if (sb && sb.k > 0.5 && sb.st !== 'stagger' && b.v.x * -Math.sin(s.yaw) + b.v.z * -Math.cos(s.yaw) < 0 && Math.random() < (s.role === 'duelist' ? 0.9 : 0.65)) {
            this.deflect(b, _a.set(s.pos.x, 1.2, s.pos.z).add(_c.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)).multiplyScalar(0.55)).clone(), s.side, s); deflected = true; break;
          }
          this.damage(s, b.dmg * (head ? 2 : 1), b); this.emit('hit', b.c, b.p, s); hit = true; break;
        }
      }
      if (deflected) continue;
      if (!hit && P && P.alive && P.c === b.c && b.side !== P.side && b.owner !== 'player') {
        if (segDist2(b.prev, b.p, P.head) < 0.22 * 0.22 || segDist2(b.prev, b.p, _a.copy(P.head).setY(P.head.y - 0.5)) < 0.3 * 0.3) { hit = true; this.emit('playerHit', b.dmg * 0.8, b); }
      }
      if (hit) this.bolts.splice(i, 1);
    }
  }
  // zachowanie poza walką (zależne od roli)
  roam(s, dt, P, withP) {
    if (s.role === 'squad') {
      if (withP && this.squadMode === 'follow') {
        const d = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
        if (d > 3.2) this.move(s, P.pos, d > 8 ? 3.8 : 2.4, dt);
        this.faceTo(s, d > 3.2 ? P.pos.x : s.pos.x + Math.sin(-P.yaw) * 5, d > 3.2 ? P.pos.z : s.pos.z - Math.cos(P.yaw) * 5, dt, 4);
      }
    } else if (s.role === 'assault') {
      // desant: biegiem korytarzami do centrum dowodzenia, tam rozgląda się po kątach
      if (s.idle > 0) { s.idle -= dt; return; }
      if (!s.goal) s.goal = V().set(rnd(-8, 8), 0, rnd(BUTTON.z - 12, BUTTON.z - 2));
      const far = s.pos.z < BUTTON.z - 16 || Math.abs(s.pos.x) > 14;
      if (this.move(s, s.goal, far ? 3.6 : 1.8, dt)) { s.goal = null; s.idle = rnd(1, 3); }
      else this.faceTo(s, _a.x, _a.z, dt, 5);
    } else if (s.alert && s.seen) {
      if (this.move(s, s.seen, 3, dt)) s.alert = false;
      this.faceTo(s, _a.x, _a.z, dt, 5);
    } else if (s.role === 'crew') {
      if (s.idle > 0) s.idle -= dt;
      else {
        if (!s.goal) { if (s.room) { const [x, z] = randomDeckPoint(s.room); s.goal = V().set(x, 0, z); } else s.goal = this.hangarPoint(); }
        if (this.move(s, s.goal, 1.4, dt)) { s.goal = null; s.idle = rnd(1.5, 5); }
        else this.faceTo(s, _a.x, _a.z, dt, 3);
      }
    } else {
      // strażnik: wraca na posterunek
      if (Math.hypot(s.post.x - s.pos.x, s.post.z - s.pos.z) > 0.4) { this.move(s, s.post, s.sb ? 2.4 : 1.6, dt); this.faceTo(s, _a.x, _a.z, dt, 3); }
      else { let d = s.postYaw - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * Math.min(1, dt * 2); }
    }
  }
  // posiłki: dopóki desant jest na pokładzie, z koszar i mesy wybiegają obrońcy
  reinforce(dt) {
    this.reinfT = (this.reinfT || 0) - dt;
    if (this.reinfT > 0) return;
    this.reinfT = 5;
    const cnt = new Map();
    for (const s of this.list) {
      if (!s.alive) continue;
      let e = cnt.get(s.c); if (!e) cnt.set(s.c, (e = { att: 0, def: 0, at: null }));
      if (s.side !== s.c.side) { e.att++; if (!e.at || Math.random() < 0.3) e.at = s.pos; } else if (s.role !== 'crew') e.def++;
    }
    for (const [c, e] of cnt) {
      if (!e.att || c.alive === false || e.def >= e.att + 8 || this.list.length > CAP - 20) continue;
      for (let i = 0; i < 3; i++) {
        const [x, z] = randomDeckPoint(Math.random() < 0.5 ? 'barracks' : 'mess');
        const s = this.spawn(c, c.side, 'guard', V().set(x, 0, z), 0, Math.random() < 0.25);
        if (s) { s.alert = true; s.alertT = 60; s.seen = e.at.clone(); s.post.copy(e.at); }
      }
    }
  }
  // żołnierz z mieczem świetlnym (szermierz przy przycisku albo zwykły żołnierz): zapala miecz, podchodzi i tnie
  saberAI(s, dt, P) {
    const sb = s.sb; sb.cd -= dt; sb.t += dt; sb.blockT -= dt;
    sb.A0.copy(sb.A); sb.B0.copy(sb.B);
    let T = null, d = 1e9;
    if (s.role === 'duelist') {
      if (P && P.alive && P.c === s.c && P.side !== s.side) {
        const dp = Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z);
        if ((s.alert || dp < 16 || inCommand(P.pos.z)) && (dp < 3 || los(s.pos.x, s.pos.z, P.pos.x, P.pos.z, s.c))) { T = { pos: P.pos, head: P.head, player: true }; d = dp; }
      }
      if (!T) for (const o of this.list) {
        if (!o.alive || o.c !== s.c || o.side === s.side) continue;
        const dd = Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z);
        if (dd < 16 && dd < d && los(s.pos.x, s.pos.z, o.pos.x, o.pos.z, s.c)) { T = o; d = dd; }
      }
    } else {
      if (s.alertT <= 0) s.alert = false;
      if (s.scanT <= 0) { s.scanT = 0.3; s.tgt = this.findTarget(s); }
      if (s.tgt && T0(s.tgt)) { T = s.tgt; d = Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z); } else s.tgt = null;
    }
    if (T) { s.alert = true; s.alertT = Math.max(s.alertT, 6); }
    const want = !!T || s.alert;
    sb.k = Math.max(0, Math.min(1, sb.k + dt * (want ? 3 : -1.5)));
    if (want && !sb.lit) { sb.lit = true; this.emit('ignite', s.c, s.pos, s); }
    if (!want) sb.lit = false;
    let pose = POSE.guard;
    if (!T) {
      sb.st = 'guard';
      if (s.role !== 'duelist') this.roam(s, dt, P, false);
      else if (Math.hypot(s.post.x - s.pos.x, s.post.z - s.pos.z) > 0.4) { this.move(s, s.post, 2.4, dt); this.faceTo(s, _a.x, _a.z, dt, 4); }
      else { let a = s.postYaw - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); s.yaw += a * Math.min(1, dt * 2); }
    } else {
      const off = this.faceTo(s, T.pos.x, T.pos.z, dt, sb.st === 'swing' ? 3 : 8);
      if (sb.st === 'stagger') { pose = POSE.stag; if (sb.t > 0.85) { sb.st = 'guard'; sb.cd = 0.5; } }
      else if (sb.st === 'windup') {
        pose = _d.copy(POSE.guard).lerp(POSE.raised, Math.min(1, sb.t / 0.35)).normalize();
        if (d > 1.6) this.move(s, T.pos, 1.5, dt);
        if (sb.t > 0.5) { sb.st = 'swing'; sb.t = 0; sb.hit = false; this.emit('swing', s.c, s.pos); }
      } else if (sb.st === 'swing') {
        const u = Math.min(1, sb.t / 0.22), e = u * u * (3 - 2 * u);
        pose = _d.copy(POSE.raised).lerp(POSE.end, e).normalize();
        if (!sb.hit && sb.t > 0.13) {
          sb.hit = true;
          if (d < 2.5 && off < 0.7) {
            if (T.player) {
              if (this.playerBlock && Math.random() < 0.85) { sb.st = 'stagger'; sb.t = 0; this.emit('clash', s.c, _a.copy(sb.B).lerp(sb.A, 0.4), true); }
              else this.emit('playerHit', s.role === 'duelist' ? 35 : 28, null, 'saber');
            } else if (T.sb && T.sb.k > 0.5 && T.sb.st !== 'swing' && T.sb.st !== 'stagger' && Math.random() < (T.role === 'duelist' ? 0.7 : 0.4)) {
              // przeciwnik z mieczem zasłonił się — odbity zamach
              T.sb.blockT = 0.35; sb.st = 'stagger'; sb.t = 0; this.emit('clash', s.c, _a.copy(sb.B).lerp(sb.A, 0.4), true);
            } else { this.cutDown(T, 1.1, 1, s); this.emit('cut', s.c, _a.set(T.pos.x, 1.1, T.pos.z), T); }
          }
        }
        if (sb.st === 'swing' && sb.t > 0.32) { sb.st = 'guard'; sb.t = 0; sb.cd = rnd(0.6, 1.4); }
      } else {
        if (sb.blockT > 0) pose = POSE.block;
        if (d > 1.7) this.move(s, T.pos, d > 5 ? 4.2 : 3.2, dt);
        else if (d < 1.1) this.move(s, _b.set(s.pos.x + (s.pos.x - T.pos.x) / d, 0, s.pos.z + (s.pos.z - T.pos.z) / d), 2, dt);
        if (d < 2.3 && sb.cd <= 0 && off < 0.5) { sb.st = 'windup'; sb.t = 0; s.nrC = (Math.random() * 3) | 0; }
      }
    }
    // ostrze w układzie wnętrza
    if (sb.st === 'swing') sb.dir.copy(pose); else sb.dir.lerp(pose, Math.min(1, dt * 12)).normalize();
    if (sb.mA && this.wl()) { sb.A.copy(sb.mA); sb.B.copy(sb.mB); return; }
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), hx = 0.22, hz = -0.32;
    sb.A.set(s.pos.x + hx * cy + hz * sy, sb.st === 'windup' ? 1.3 : 1.15, s.pos.z - hx * sy + hz * cy);
    const dx = sb.dir.x * cy + sb.dir.z * sy, dz = -sb.dir.x * sy + sb.dir.z * cy;
    sb.B.set(sb.A.x + dx * BLADE_LEN * sb.k, sb.A.y + sb.dir.y * BLADE_LEN * sb.k, sb.A.z + dz * BLADE_LEN * sb.k);
  }
  wl() { const m = this.modele; return !!m && m.w.every((p) => p.every((w) => m.lod.aktywne(w))); }
  // postać z paczki: ruch wybrany ze stanu żołnierza; miecz trzyma się dłoni
  drawModel(s, M, dt) {
    const sb = s.sb, w = this.modele.w[s.side][sb ? 1 : 0], c = _col.setHex(s.role === 'duelist' ? 0xb02018 : TINT[s.side][s.role === 'squad' ? 1 : s.role === 'assault' ? 2 : 0]);
    if (s.cut) {      // górna połowa odpada w bok, dolna osuwa się chwilę później
      const u = Math.min(1, s.cut.t * 2.2), h = Math.round(s.cut.h * 20) / 20, k = s._k || 'stoj', t = s._t || 0;
      _m4.copy(M).multiply(_m2.makeRotationX(s.fall)); w.dodajCiety(_m4, c.r, c.g, c.b, k, t, 2, h);
      _m4.makeTranslation(s.cut.sgn * 0.35 * u, h - (h - 0.18) * u * u, 0.15 * u).multiply(_m2.makeRotationZ(s.cut.sgn * u * 1.45)).multiply(_m2.makeTranslation(0, -h, 0)); w.dodajCiety(_m4.premultiply(M), c.r, c.g, c.b, k, t, 1, h);
      return;
    }
    let k = 'stoj', t = 0, czas = 0.16;
    if (!s.alive) { k = ZGON[(s.wob | 0) % 5]; t = Math.min(1, s.deadT / 1.7); czas = 0.1; }
    else if (sb && sb.k > 0.05) {
      const cy = CIECIA[(s.nrC || 0) % 3];
      if (sb.st === 'stagger') { k = 's_traf'; t = Math.min(0.8, sb.t / 1.1); czas = 0.08; }
      else if (sb.st === 'windup') { k = cy; t = Math.min(1, sb.t / 0.5) * 0.3; czas = 0.12; }
      else if (sb.st === 'swing') { k = cy; t = 0.3 + Math.min(1, sb.t / 0.32) * 0.35; }
      else if (sb.blockT > 0) { k = 'c_blok'; t = 0.5; czas = 0.07; }
      else if (s.spd > 1) { k = 's_biegnij'; t = s.phase / (3.2 * 2.6); } else { k = 'garda'; t = s.phase / 8 + performance.now() / 1400 + s.wob; czas = 0.22; }
    } else if (s.ak) { k = s.ak.k; t = Math.min(1, s.ak.t / s.ak.dl); czas = 0.09; }
    else if (s.alert && s.tgt && !sb) { if (s.spd > 0.3) { k = s.spd > 2.2 ? 'c_biegnij_0' : 'c_idz_0'; t = s.phase / (3.2 * (s.spd > 2.2 ? 2.6 : 1.5)); } else { k = 'celuj'; t = 0.5; } }
    else if (s.spd > 0.2) { const b = s.spd > 2.1; k = b ? (sb ? 's_biegnij' : 'biegnij') : 'idz'; t = s.phase / (3.2 * (b ? 2.6 : 1.5)); }
    w.plynnie(s, M, c.r, c.g, c.b, k, t, dt, czas);
    if (sb && s.alive && sb.k > 0.01) { w.stawPlynny('ostrze', s, _a, _b); const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw); sb.mA = (sb.mA || V()).set(s.pos.x + _a.x * cy + _a.z * sy, _a.y, s.pos.z - _a.x * sy + _a.z * cy); sb.mB = (sb.mB || V()).set(_b.x * cy + _b.z * sy, _b.y, -_b.x * sy + _b.z * cy).multiplyScalar(BLADE_LEN * sb.k).add(sb.mA); }
  }
  render(camWorld, dt = 1 / 72) {
    const mo = this.wl() ? this.modele : null; if (this.modele) for (const p of this.modele.w) for (const w of p) w.zacznij();
    const near = new Map();
    let n = 0, nl = 0, nb = 0;
    for (const s of this.list) {
      const c = s.c;
      if (!near.has(c)) near.set(c, c.g.visible && c.intG.getWorldPosition(_a).distanceTo(camWorld) < 800);
      if (!near.get(c) || n >= CAP || s.hero) continue;       // s.hero: pełna postać z paczki ASSETY_VR (packAssets.js)
      if (mo) { _e.set(0, s.yaw, 0); _q.setFromEuler(_e); this.drawModel(s, _m.compose(s.pos, _q, _s).premultiply(c.intG.matrixWorld), dt); continue; }
      const lk = s.role === 'duelist' ? DUEL : LOOK[s.side];
      const body = s.role === 'squad' ? lk.squad : s.sb && s.role !== 'duelist' ? lk.saber : s.role === 'assault' ? lk.assault : lk.armor;
      _e.set(s.fall, s.yaw, 0); _q.setFromEuler(_e);
      _m.compose(s.pos, _q, _s).premultiply(c.intG.matrixWorld);
      // przecięty: górna połowa odpada w bok i spada na podłogę
      let U = _m;
      if (s.cut) {
        const u = Math.min(1, s.cut.t * 2.2), h = s.cut.h;
        _e.set(0, s.yaw, 0); _q.setFromEuler(_e); _m3.compose(s.pos, _q, _s).premultiply(c.intG.matrixWorld);
        _m4.makeTranslation(s.cut.sgn * 0.35 * u, h - (h - 0.25) * u * u, 0.15 * u).multiply(_m2.makeRotationZ(s.cut.sgn * u * 1.45)).multiply(_m2.makeTranslation(0, -h, 0));
        U = _m3.multiply(_m4);
      }
      this.mTorso.setMatrixAt(n, _m2.multiplyMatrices(U, this.P.torso)); this.mTorso.setColorAt(n, _col.setHex(body));
      this.mArm.setMatrixAt(n, U); this.mArm.setColorAt(n, _col);
      this.mHead.setMatrixAt(n, _m2.multiplyMatrices(U, this.P.head)); this.mHead.setColorAt(n, _col.setHex(lk.helm));
      this.mVisor.setMatrixAt(n, _m2.multiplyMatrices(U, this.P.visor)); this.mVisor.setColorAt(n, _col.setHex(s.alive ? lk.visor : 0x222222));
      if (s.sb) this.mGun.setMatrixAt(n, _m2.makeScale(0, 0, 0)); else this.mGun.setMatrixAt(n, _m2.multiplyMatrices(U, this.P.gun)); this.mGun.setColorAt(n, _col.setHex(0xffffff));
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
    // miecze zwykłych żołnierzy
    let nbl = 0;
    for (const s of this.list) {
      if (!s.alive || !s.sb || s.role === 'duelist' || s.sb.k < 0.01 || !near.get(s.c) || nbl >= CAP) continue;
      const sb = s.sb, len = sb.A.distanceTo(sb.B);
      s.c.intG.getWorldQuaternion(_wq);
      _q.setFromUnitVectors(UP, _b.copy(sb.B).sub(sb.A).normalize()).premultiply(_wq);
      _m.compose(_c.copy(sb.A).applyMatrix4(s.c.intG.matrixWorld), _q, _d.set(1, len, 1));
      this.mBlade.setMatrixAt(nbl, _m); this.mGlow.setMatrixAt(nbl, _m); this.mGlow.setColorAt(nbl, _col.setHex(SABER_COL[s.side])); this.mBlade.setColorAt(nbl++, _col.setHex(0xffffff));
    }
    for (const m of [this.mBlade, this.mGlow]) { m.count = nbl; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    // miecze szermierzy (dwa najbliższe)
    let k = 0;
    const ds = this.list.filter((s) => s.role === 'duelist' && s.alive && s.sb.k > 0.01 && near.get(s.c)).sort((a, b) => a.c.intG.getWorldPosition(_a).distanceToSquared(camWorld) - b.c.intG.getWorldPosition(_b).distanceToSquared(camWorld));
    for (const s of ds) {
      if (k >= this.duelBlades.length) break;
      const g = this.duelBlades[k++], sb = s.sb;
      g.visible = true; g.position.copy(sb.A).applyMatrix4(s.c.intG.matrixWorld);
      s.c.intG.getWorldQuaternion(_wq);
      g.quaternion.setFromUnitVectors(FWD, _b.copy(sb.B).sub(sb.A).normalize()).premultiply(_wq);
      setBlade(g, sb.k);
    }
    for (; k < this.duelBlades.length; k++) this.duelBlades[k].visible = false;
  }
}
// cel wciąż ważny?
function T0(t) { return t.player ? true : t.alive; }
