import * as THREE from 'three';
import { wyrzuc } from '../usprawnienia.js';
import { cruiserA, cruiserB, turretGeo, fighterAGeo, fighterBGeo, FIGHTER, HULL_MAT } from './models.js';
import { buildInterior, HG, SPOTS, PARK_Y, BREACH, POD } from './interior.js';
import { buildPod } from './pods.js';

// Symulacja bitwy: krążowniki z wieżyczkami i hangarami, myśliwce z AI, lasery, torpedy, wybuchy.
const rnd = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();
const _v = V(), _w = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = V();
export const LASER_COL = [0xff3a2a, 0x40ff50];          // strona A: czerwone, strona B: zielone
export const SIDE_NAME = ['Aurora', 'Morok'];
const FV = 920, TV = 700, HV = 430;                      // prędkości: laser myśliwca, wieżyczki, baterii
const RATES = { p: 1.75, y: 0.95, r: 2.9 };
const STRAFE_V = 55;                                    // m/s przesuwu bocznego gracza

// ---------- efekty: kule ognia (billboardy), odłamki, błysk ----------
class Fx {
  constructor(scene) {
    const CAP = 900;
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pa', this.a); geo.setAttribute('pb', this.b); geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 pa; attribute vec4 pb; varying vec2 vUv; varying vec4 vB;
        void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0); float c = cos(pb.y * 6.28), s = sin(pb.y * 6.28);
          mv.xy += vec2(position.x * c - position.y * s, position.x * s + position.y * c) * pa.w; gl_Position = projectionMatrix * mv; vUv = uv; vB = pb; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vB;
        void main(){ vec2 p = vUv - 0.5; float d = length(p) * 2.0; if (d > 1.0) discard;
          float t = vB.x, ang = atan(p.y, p.x);
          float n = 0.75 + 0.25 * sin(ang * 7.0 + vB.y * 40.0) * sin(ang * 3.0 - vB.y * 17.0 + t * 6.0);
          float core = smoothstep(n, 0.0, d);
          vec3 hot = vec3(1.0, 0.95, 0.8), mid = vec3(1.0, 0.55, 0.15), cool = vec3(0.6, 0.12, 0.04);
          vec3 col = vB.z > 0.5 ? mix(vec3(0.8, 0.9, 1.0), vec3(0.3, 0.5, 1.0), t) : (t < 0.3 ? mix(hot, mid, t / 0.3) : mix(mid, cool, (t - 0.3) / 0.7));
          float a = core * (1.0 - t) * vB.w;
          gl_FragColor = vec4(col * a, 1.0); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.list = []; this.cap = CAP;
    // odłamki
    this.deb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), 500);
    this.deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.deb.setColorAt(0, new THREE.Color()); this.deb.frustumCulled = false; this.deb.count = 0; scene.add(this.deb);
    this.debs = [];
    this.light = new THREE.PointLight(0xffb060, 0, 1500, 1.4); scene.add(this.light); this.lightE = 0;
  }
  // kula ognia: size — promień (m), life — czas (s), blue — niebieski (np. silnik, tarcza)
  ball(p, size, life, vel, blue = false, alpha = 1) {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({ p: p.clone(), v: vel ? vel.clone() : V(), size, life, t: 0, seed: Math.random(), blue, alpha });
  }
  explosion(p, size, vel) {
    const v0 = vel ? vel.clone().multiplyScalar(0.3) : V();
    this.ball(p, size, 0.5 + size / 60, v0);
    for (let k = 0; k < 5 + Math.min(12, size / 4); k++) this.ball(p.clone().add(V().randomDirection().multiplyScalar(size * 0.4)), size * rnd(0.3, 0.7), rnd(0.6, 1.4) + size / 80, v0.clone().add(V().randomDirection().multiplyScalar(size * rnd(0.3, 1.2))), false, 0.8);
    for (let k = 0; k < Math.min(30, 4 + size / 2); k++) this.debris(p, v0.clone().add(V().randomDirection().multiplyScalar(rnd(20, 60) + size * 1.5)), rnd(0.4, 1.2) * Math.max(1, size / 15), rnd(2, 5));
    if (size > this.lightE * 30) { this.light.position.copy(p); this.lightE = Math.min(4, size / 20); this.light.distance = 200 + size * 20; }
  }
  spark(p, n = 3, blue = false, sc = 1) { for (let k = 0; k < n; k++) this.ball(p.clone().add(V().randomDirection().multiplyScalar(1.2 * sc)), rnd(1.5, 3.5) * sc, rnd(0.15, 0.35), V().randomDirection().multiplyScalar(rnd(10, 40) * sc), blue); }
  debris(p, v, s, life) {
    if (this.debs.length >= 500) this.debs.shift();
    this.debs.push({ p: p.clone(), v, s, life, t: 0, q: new THREE.Quaternion().random(), w: V().randomDirection().multiplyScalar(rnd(1, 6)), c: new THREE.Color().setHSL(0, 0, rnd(0.25, 0.6)) });
  }
  update(dt) {
    const A = this.a.array, B = this.b.array;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) { const f = this.list[i]; f.t += dt; if (f.t >= f.life) this.list.splice(i, 1); else f.p.addScaledVector(f.v, dt); }
    for (const f of this.list) {
      const u = f.t / f.life;
      A[n * 4] = f.p.x; A[n * 4 + 1] = f.p.y; A[n * 4 + 2] = f.p.z; A[n * 4 + 3] = f.size * (0.4 + 0.9 * Math.sqrt(u)) * 2;
      B[n * 4] = u; B[n * 4 + 1] = f.seed; B[n * 4 + 2] = f.blue ? 1 : 0; B[n * 4 + 3] = f.alpha;
      n++;
    }
    this.mesh.geometry.instanceCount = n; this.a.needsUpdate = true; this.b.needsUpdate = true;
    let k = 0;
    for (let i = this.debs.length - 1; i >= 0; i--) { const d = this.debs[i]; d.t += dt; if (d.t >= d.life) this.debs.splice(i, 1); }
    for (const d of this.debs) {
      d.p.addScaledVector(d.v, dt); d.q.premultiply(_q.setFromAxisAngle(_v.copy(d.w).normalize(), d.w.length() * dt));
      const sc = d.s * Math.min(1, (d.life - d.t) * 2);
      this.deb.setMatrixAt(k, _m.compose(d.p, d.q, _s.set(sc, sc * 0.6, sc * 1.3))); this.deb.setColorAt(k, d.c); k++;
    }
    this.deb.count = k; this.deb.instanceMatrix.needsUpdate = true; if (this.deb.instanceColor) this.deb.instanceColor.needsUpdate = true;
    this.lightE = Math.max(0, this.lightE - dt * 3); this.light.intensity = this.lightE * 5e3;
  }
}

// ---------- bitwa ----------
const _h = V(), _prev = V(), ZERO = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const EL_NAME = { turret: 'wieżyczka', battery: 'bateria główna', reactor: 'REAKTOR' };
export class Battle {
  constructor(scene) {
    this.scene = scene;
    this.fx = new Fx(scene);
    this.cruisers = []; this.fighters = []; this.lasers = []; this.torps = []; this.flares = []; this.pods = [];
    this.hidden = false;      // gracz głęboko w krążowniku: reszta bitwy niewidoczna
    this.kills = [0, 0]; this.lost = [0, 0]; this.cruisersDown = [0, 0];
    this.player = null; this.time = 0; this.nCruisers = 1; this.god = false;
    this.squadCmd = { mode: 'cover', target: null, cruiser: null };
    this.on = {};     // zdarzenia: laser, boom, playerHit, playerDead, cruiserDown, arrive, launch, flyby, added, landed, reboard, blast, coreHit, element…
    // myśliwce: instancje
    this.fMesh = [fighterAGeo(), fighterBGeo()].map((g) => { const m = new THREE.InstancedMesh(g, HULL_MAT, 70); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
    this.glow = [0, 1].map((s) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: FIGHTER[s].glow, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 220); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
    // lasery: rdzeń + poświata
    const lg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2);
    this.lCore = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 700);
    this.lGlow = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 700);
    for (const m of [this.lCore, this.lGlow]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; scene.add(m); }
    // wieżyczki
    this.tMesh = new THREE.InstancedMesh(turretGeo(), HULL_MAT, 80); this.tMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.tMesh.frustumCulled = false; this.tMesh.count = 0; scene.add(this.tMesh);
    // torpedy
    this.tpMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false }), 60);
    this.tpMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.tpMesh.frustumCulled = false; this.tpMesh.count = 0; scene.add(this.tpMesh);
  }
  emit(name, ...a) { const f = this.on[name]; if (f) return f(...a); }
  // ---------- krążowniki ----------
  slotPose(side, k) {
    const z = side === 0 ? 1150 : -1150, x = (side === 0 ? -150 : 150) + (k ? (side === 0 ? 420 : -420) : 0), y = (side === 0 ? 40 : -40) + (k ? 160 : 0);
    return { p: V().set(x, y, z), q: new THREE.Quaternion().setFromAxisAngle(V().set(0, 1, 0), side === 0 ? 0 : Math.PI) };
  }
  addCruiser(side, k, arrive) {
    const M = side === 0 ? cruiserA() : cruiserB();
    const I = buildInterior(side);
    I.group.position.set(0, M.podY, 0); M.group.add(I.group); M.parts.push(I.shell);
    for (const b of I.boxes) M.boxes.push([b[0], b[1] + M.podY, b[2], b[3], b[4], b[5]]);
    const pose = this.slotPose(side, k);
    const c = { side, slot: k, M, g: M.group, pos: pose.p, q: pose.q, hp: 18000, maxHp: 18000, alive: true, dying: 0, launchT: rnd(0.5, 2), batT: rnd(2, 4), arriveT: arrive ? 0 : 99, inv: new THREE.Matrix4(),
      int: I, intG: I.group, intInv: new THREE.Matrix4(), selfT: null, spots: SPOTS.map(() => null),
      breach: BREACH.map(() => null), podT: rnd(18, 34) };
    const el = (kind, local, hp, extra) => Object.assign({ kind, cruiser: c, side, local: V().fromArray(local), hp, maxHp: hp, alive: true, world: V(), vel: ZERO }, extra);
    c.turrets = M.turrets.map((t) => el('turret', t, 200, { cd: rnd(0, 2), yaw: 0, up: t[1] >= 0 ? 1 : -1 }));
    c.batteries = M.battery.map((b) => el('battery', b, 1400));
    c.reactor = el('reactor', M.reactor, 900);
    c.els = [...c.turrets, ...c.batteries, c.reactor];
    for (const e of c.els) e.pos = e.world;
    c.g.position.copy(c.pos); c.g.quaternion.copy(c.q);
    this.scene.add(c.g);
    this.cruisers.push(c);
    if (arrive) { c.arriveT = 0; this.emit('arrive', c); }
    this.updateCruiserMatrix(c);
    this.emit('added', c);
    return c;
  }
  updateCruiserMatrix(c) {
    c.g.updateMatrixWorld(true); c.inv.copy(c.g.matrixWorld).invert(); c.intInv.copy(c.intG.matrixWorld).invert();
    for (const e of c.els) e.world.copy(e.local).applyMatrix4(c.g.matrixWorld);
  }
  toInt(c, p, out = V()) { return out.copy(p).applyMatrix4(c.intInv); }
  fromInt(c, p, out = V()) { return out.copy(p).applyMatrix4(c.intG.matrixWorld); }
  // krążownik, w którego hangarze jest punkt p (ext — strefa przed wlotem)
  hangarAt(p, ext = 0) {
    for (const c of this.cruisers) {
      if (c.arriveT < 1.5 || c.pieces || c.pos.distanceTo(p) > 520) continue;
      const q = this.toInt(c, p, _s);
      if (Math.abs(q.x) < HG.x && q.y > 0 && q.y < HG.h && q.z < HG.z1 && q.z > HG.z0 - ext) return c;
    }
    return null;
  }
  reset(nCruisers = this.nCruisers) {
    this.nCruisers = nCruisers;
    for (const c of this.cruisers) { wyrzuc(c.g); for (const p of c.pieces || []) wyrzuc(p.m); }
    for (const p of this.pods) p.g.removeFromParent();
    this.emit('reset');
    this.pods = []; this.hidden = false;
    this.cruisers = []; this.fighters = []; this.lasers = []; this.torps = []; this.flares = []; this.player = null;
    this.kills = [0, 0]; this.lost = [0, 0]; this.cruisersDown = [0, 0]; this.squadCmd = { mode: 'cover', target: null, cruiser: null };
    for (let k = 0; k < nCruisers; k++) for (const s of [0, 1]) this.addCruiser(s, k, false);
    // na start kilka myśliwców już w powietrzu
    for (const s of [0, 1]) for (let k = 0; k < 6; k++) {
      const c = this.cruisers.find((x) => x.side === s);
      const f = this.spawnFighter(s, c.pos.clone().add(V().set(rnd(-300, 300), rnd(-200, 200), (s === 0 ? -1 : 1) * rnd(300, 700))), c.q.clone());
      f.ai.t = 5;
    }
  }
  inBox(c, p, margin = 0) {
    _v.copy(p).applyMatrix4(c.inv);
    for (const b of c.M.boxes) if (Math.abs(_v.x - b[0]) < b[3] + margin && Math.abs(_v.y - b[1]) < b[4] + margin && Math.abs(_v.z - b[2]) < b[5] + margin) return true;
    return false;
  }
  // najbliższy punkt kadłuba (świat) i odległość
  closestHull(c, p, out) {
    _v.copy(p).applyMatrix4(c.inv);
    let bd = Infinity;
    for (const b of c.M.boxes) {
      _w.set(Math.max(b[0] - b[3], Math.min(_v.x, b[0] + b[3])), Math.max(b[1] - b[4], Math.min(_v.y, b[1] + b[4])), Math.max(b[2] - b[5], Math.min(_v.z, b[2] + b[5])));
      const d = _w.distanceTo(_v);
      if (d < bd) { bd = d; out.copy(_w); }
    }
    out.applyMatrix4(c.g.matrixWorld);
    return bd;
  }
  // ---------- myśliwce ----------
  spawnFighter(side, pos, q, player = false) {
    const f = { side, pos: pos.clone(), q: q.clone(), speed: 120, throttle: 0.7, ctrl: { p: 0, y: 0, r: 0 }, hp: player ? 100 : 28, shield: player ? 60 : 0, maxShield: 60, shieldT: 0,
      cd: 0, gun: 0, alive: true, player, vel: V(), fwd: V().set(0, 0, -1).applyQuaternion(q), ai: { mode: 'launch', t: 0, target: null, retarget: 0, role: Math.random() < 0.3 ? 'bomber' : 'fighter', torp: 1 },
      fire: false, torps: player ? 6 : 0, flares: 12, strafe: { x: 0, y: 0 }, slide: V(), parked: null, land: null, inside: null, lift: 0, squad: false };
    this.fighters.push(f);
    return f;
  }
  // myśliwiec stojący na lądowisku i hangaru
  spawnParked(c, i, side = c.side) {
    const f = this.spawnFighter(side, V(), c.q);
    f.parked = c; f.spot = i; c.spots[i] = f; f.parkP = V().set(SPOTS[i][0], PARK_Y, SPOTS[i][1]);
    this.fromInt(c, f.parkP, f.pos); f.speed = 0; f.throttle = 0; f.ai.mode = 'parked';
    return f;
  }
  freeSpot(c, p) {
    let bi = -1, bd = Infinity;
    c.spots.forEach((o, i) => {
      if (o && o.alive && (o.parked === c || (o.land && o.land.c === c))) return;
      c.spots[i] = null;
      const d = Math.hypot(SPOTS[i][0] - p.x, SPOTS[i][1] - p.z); if (d < bd) { bd = d; bi = i; }
    });
    return bi;
  }
  takeoff(f) {
    const c = f.parked; if (!c) return;
    if (f.spot != null && f.spot >= 0 && c.spots[f.spot] === f) c.spots[f.spot] = null;
    f.parked = null; f.spot = null; f.speed = 6; f.lift = 1.2; f.ai.mode = 'launch'; f.ai.t = 0; f.q.copy(c.q);
    this.emit('takeoff', f, c);
  }
  // lądowanie w hangarze c (sztuczna grawitacja ściąga statek na lądowisko)
  land(f, c) {
    const p = this.toInt(c, f.pos, V());
    p.x = clamp(p.x, -40, 40); p.y = clamp(p.y, PARK_Y, 19); p.z = clamp(p.z, -34, 30);
    const i = this.freeSpot(c, p);
    const to = i >= 0 ? V().set(SPOTS[i][0], PARK_Y, SPOTS[i][1]) : V().set(clamp(p.x, -36, 36), PARK_Y, clamp(p.z, -20, 14));
    if (i >= 0) c.spots[i] = f;
    f.land = { c, from: p, to, q0: f.q.clone(), t: 0, spot: i, T: 1.4 + p.distanceTo(to) / 25 };
    f.speed = 0; f.fire = false; f.strafe.x = f.strafe.y = 0;
    this.emit('landing', f, c);
  }
  updateLanding(f, dt) {
    const L = f.land, c = L.c;
    L.t += dt; const u = Math.min(1, L.t / L.T), e = u * u * (3 - 2 * u);
    _h.lerpVectors(L.from, L.to, e); this.fromInt(c, _h, f.pos);
    f.q.slerpQuaternions(L.q0, c.q, Math.min(1, u * 1.6));
    f.vel.set(0, 0, 0); f.speed = 0; f.fwd.set(0, 0, -1).applyQuaternion(f.q);
    if (u >= 1) { f.land = null; f.parked = c; f.spot = L.spot; f.parkP = L.to.clone(); f.ai.mode = 'parked'; this.emit('landed', f, c); }
  }
  launch(c) {
    const f = this.spawnFighter(c.side, this.fromInt(c, _h.set(rnd(-24, 24), rnd(7, 12), -6)), c.q);
    f.speed = 90; f.ai.mode = 'launch'; f.ai.t = 0;
    this.emit('launch', f, c);
    return f;
  }
  enemies(side) { return this.fighters.filter((f) => f.alive && f.side !== side && !f.parked && !f.land); }
  fireLaser(p, dir, side, dmg, speed, owner, heavy = false) {
    if (this.lasers.length > 650) return;
    this.lasers.push({ p: p.clone(), prev: p.clone(), v: dir.clone().multiplyScalar(speed), side, dmg, life: heavy ? 6 : 1.6, owner, heavy, len: heavy ? 40 : 16, r: heavy ? 2.2 : 0.35 });
    this.emit('laser', p, side, owner, heavy);
  }
  fighterFire(f) {
    if (f.cd > 0) return;
    f.cd = f.player ? 0.065 : 0.16;               // gracz: szybsza seria (dwa działa na zmianę ≈ 15 strz./s)
    const G = FIGHTER[f.side].guns[f.gun]; f.gun = 1 - f.gun;
    const p = V().fromArray(G).applyQuaternion(f.q).add(f.pos);
    const d = V().set(0, 0, -1).applyQuaternion(f.q);
    // zbieżność luf ~300 m przed nosem
    const conv = f.pos.clone().addScaledVector(d, 300);
    const dir = conv.sub(p).normalize();
    if (!f.player) dir.add(V().randomDirection().multiplyScalar(0.012)).normalize();
    dir.addScaledVector(f.vel, 1 / FV).normalize();
    this.fireLaser(p.addScaledVector(d, 2), dir, f.side, 9, FV + f.speed, f);
  }
  fireTorpedo(f, target) {
    if (f.torps <= 0 && f.player && !this.god) return false;
    if (f.player && !this.god) f.torps--;
    const d = V().set(0, 0, -1).applyQuaternion(f.q);
    this.torps.push({ p: f.pos.clone().addScaledVector(d, 8).add(V().set(0, -1.5, 0).applyQuaternion(f.q)), v: d.clone().multiplyScalar(f.speed + 60), side: f.side, target, life: 8, owner: f, age: 0 });
    this.emit('torpedo', f, target);
    return true;
  }
  // flary: wabiki dla torped lecących w myśliwiec
  dropFlares(f) {
    if (!this.god) { if (f.flares <= 0) return false; f.flares--; }
    const back = f.fwd.clone().negate(), made = [];
    for (let k = 0; k < 6; k++) {
      const F = { pos: f.pos.clone().addScaledVector(back, 6), vel: f.vel.clone().multiplyScalar(0.45).addScaledVector(back, 25).add(V().randomDirection().multiplyScalar(rnd(20, 50))), life: rnd(2.6, 3.6), alive: true, flare: true };
      this.flares.push(F); made.push(F);
    }
    for (const T of this.torps) if (T.target === f && T.p.distanceTo(f.pos) < 2200 && Math.random() < 0.88) T.target = made[(Math.random() * made.length) | 0];
    this.emit('flares', f);
    return true;
  }
  damageFighter(f, dmg, from, p) {
    if (!f.alive) return;
    if (f.player || f.squad) {
      f.shieldT = 3;
      if (f.player && this.god) { this.fx.spark(p || f.pos, 2, true); this.emit('playerHit', dmg, true, p); return; }
      const s = Math.min(f.shield, dmg); f.shield -= s; dmg -= s;
      if (s > 0) this.fx.spark(p || f.pos, 2, true);
      f.hp -= dmg;
      if (f.player) this.emit('playerHit', dmg + s, s > 0 && dmg <= 0, p);
    } else f.hp -= dmg;
    if (f.hp <= 0) this.killFighter(f, from);
  }
  killFighter(f, from) {
    if (!f.alive) return;
    f.alive = false;
    if (f.parked && f.spot != null && f.spot >= 0 && f.parked.spots[f.spot] === f) f.parked.spots[f.spot] = null;
    this.fx.explosion(f.pos, 14, f.vel);
    this.lost[f.side]++;
    if (from && from.side !== undefined && from.side !== f.side) this.kills[from.side]++;
    this.emit('boom', f.pos, 14, f);
    if (f.player) { this.player = null; this.emit('playerDead', f, from); }
  }
  damageCruiser(c, dmg, p) {
    if (!c.alive) return;
    c.hp -= dmg;
    for (const e of c.els) {
      if (!e.alive) continue;
      const r = e.kind === 'turret' ? 12 : e.kind === 'battery' ? 18 : 10;
      if (e.world.distanceTo(p) < r) { e.hp -= dmg * 1.5; if (e.hp <= 0) this.killElement(e); }
    }
    if (c.hp <= 0) this.destroyCruiser(c, 'hull');
  }
  killElement(e) {
    if (!e.alive) return;
    e.alive = false; e.hp = 0;
    const s = e.kind === 'reactor' ? 60 : e.kind === 'battery' ? 30 : 16;
    this.fx.explosion(e.world, s); this.emit('boom', e.world, s);
    this.emit('element', e);
    if (e.kind === 'reactor') { e.cruiser.M.core.visible = false; this.destroyCruiser(e.cruiser, 'reactor'); }
  }
  // trafienie w sam środek rdzenia reaktora — krążownik wylatuje w powietrze
  coreHit(c, by) { this.emit('coreHit', c, by); this.killElement(c.reactor); }
  destroyCruiser(c, why) {
    if (!c.alive) return;
    c.alive = false; c.hp = 0; c.dying = 0; c.why = why; c.selfT = null;
    this.cruisersDown[c.side]++;
    if (why === 'reactor' || why === 'self') {
      const p = why === 'reactor' ? c.reactor.world : c.pos;
      this.fx.explosion(p, 120); this.fx.ball(p, 200, 1.2, null, true, 0.8); this.emit('boom', p, 120);
      c.dying = 2.5;
    }
    this.emit('cruiserDown', c, why);
  }
  selfDestruct(c, t = 60) { if (!c.alive || c.selfT != null) return false; c.selfT = t; this.emit('selfDestruct', c); return true; }
  // ---------- AI myśliwca ----------
  // pościg za myśliwcem T (z wyprzedzeniem); torpeda tylko w gracza
  dogfight(f, T, dt, o) {
    const A = f.ai, d = T.pos.distanceTo(f.pos), lead = T.pos.clone().addScaledVector(T.vel, d / FV);
    o.desired = lead.sub(f.pos).normalize();
    o.throttle = d > 600 ? 1 : d < 160 ? 0.4 : 0.75;
    const al = f.fwd.dot(o.desired);
    o.fire = al > 0.995 - Math.min(0.01, 8 / Math.max(d, 1)) && d < 1000;
    if (T.player && A.torp > 0 && d > 350 && d < 1100 && al > 0.97 && Math.random() < dt * 0.3) { A.torp--; this.fireTorpedo(f, T); }
    if (d < 55) { A.mode = 'breakoff'; A.t = 2; A.dir = V().randomDirection(); }
  }
  // nalot na element krążownika (wieżyczka, bateria, reaktor)
  attackRun(f, el, dt, o) {
    const A = f.ai, tp = el.world, d = tp.distanceTo(f.pos);
    o.desired = tp.clone().sub(f.pos).normalize();
    o.throttle = d > 700 ? 1 : 0.7;
    const al = f.fwd.dot(o.desired);
    o.fire = al > 0.985 && d < 1100;
    if (A.torp > 0 && d < 900 && d > 300 && al > 0.97 && Math.random() < dt) { A.torp--; this.fireTorpedo(f, { cruiser: el.cruiser, point: tp.clone(), el }); }
    if (d < 230) { A.mode = 'breakoff'; A.t = 0; A.dir = f.pos.clone().sub(el.cruiser.pos).normalize().add(V().randomDirection().multiplyScalar(0.5)).normalize(); }
  }
  // granice pola, omijanie kadłubów, sterowanie
  finish(f, o, skipC) {
    let desired = o.desired || f.pos.clone().negate().normalize(), throttle = o.throttle, fire = o.fire;
    if (f.pos.length() > 4200) desired = f.pos.clone().negate().normalize();
    if (!f.inside) for (const c of this.cruisers) {
      if (c === skipC || c.pieces || c.arriveT < 1.5 || c.pos.distanceTo(f.pos) > 700) continue;
      const hp = V(), d = this.closestHull(c, f.pos.clone().addScaledVector(f.fwd, Math.min(200, f.speed * 1.2)), hp);
      if (d < 70) { desired = f.pos.clone().sub(hp).normalize().add(f.fwd.clone().multiplyScalar(0.3)).normalize(); throttle = 1; fire = false; }
    }
    this.steer(f, desired);
    f.throttle = throttle; f.fire = fire;
  }
  validTarget(T) { return T && T.alive && (!T.cruiser || T.cruiser.alive) && !T.parked && !T.land && !T.inside; }
  ai(f, dt) {
    const A = f.ai, fwd = f.fwd;
    A.t += dt; A.retarget -= dt;
    if (A.mode === 'launch') { f.ctrl.p = 0; f.ctrl.y = 0; f.ctrl.r = 0; f.throttle = 0.8; if (A.t > 1.6) A.mode = 'fight'; return; }
    if (f.inside && A.mode !== 'breakoff') { A.mode = 'breakoff'; A.t = 0; A.dir = V().set(0, 0, -1).applyQuaternion(f.inside.q); }
    // wybór celu
    if (!this.validTarget(A.target) || A.retarget <= 0) {
      A.retarget = rnd(1.2, 2.5);
      const ec = this.cruisers.filter((c) => c.side !== f.side && c.alive && c.arriveT > 1.5);
      const pickEl = (c) => { const ts = c.els.filter((e) => e.alive && e.kind !== 'reactor'); return ts.length ? ts[(Math.random() * ts.length) | 0] : null; };
      if (A.role === 'bomber' && ec.length) A.target = pickEl(ec[(Math.random() * ec.length) | 0]);
      else {
        let best = null, bs = Infinity;
        for (const e of this.fighters) {
          if (!e.alive || e.side === f.side || e.parked || e.land || e.inside) continue;
          const d = e.pos.distanceTo(f.pos); if (d > 3000) continue;
          const sc = d * (1.6 - 0.6 * _v.copy(e.pos).sub(f.pos).normalize().dot(fwd)) * (e.player ? 0.8 : 1);
          if (sc < bs) { bs = sc; best = e; }
        }
        A.target = best || (ec.length ? pickEl(ec[0]) : null);
      }
    }
    // unik: wróg siedzi na ogonie
    if (A.mode !== 'evade' && A.mode !== 'breakoff') for (const e of this.fighters) {
      if (!e.alive || e.side === f.side || e.parked) continue;
      const d = e.pos.distanceTo(f.pos);
      if (d < 450 && _v.copy(e.pos).sub(f.pos).normalize().dot(fwd) < -0.6 && e.fwd.dot(_v) < -0.8 && Math.random() < dt * 0.8) { A.mode = 'evade'; A.t = 0; A.dir = V().randomDirection(); A.dir.addScaledVector(fwd, -A.dir.dot(fwd)).normalize(); break; }
    }
    const o = { desired: null, throttle: 0.85, fire: false };
    if (A.mode === 'evade') { o.desired = A.dir.clone().addScaledVector(fwd, 0.3); o.throttle = 1; if (A.t > rnd(1.2, 2.4)) A.mode = 'fight'; }
    else if (A.mode === 'breakoff') { o.desired = A.dir.clone(); o.throttle = 1; if (A.t > 3.5 && !f.inside) A.mode = 'fight'; }
    else if (A.target) { if (A.target.cruiser) this.attackRun(f, A.target, dt, o); else this.dogfight(f, A.target, dt, o); }
    this.finish(f, o);
  }
  // ---------- AI oddziału gracza ----------
  squadAI(f, dt) {
    const A = f.ai, P = this.player, cmd = this.squadCmd;
    const flying = P && !P.parked && !P.land;
    if (f.parked) {
      A.t += dt;
      // po abordażu czekają na pokładzie, dopóki trwa rozkaz abordażu tego krążownika
      if (f.boarded) { if (!flying || (cmd.mode === 'board' && cmd.cruiser === f.parked)) return; f.boarded = false; this.emit('reboard', f); A.wait = rnd(0.8, 2.2); }
      if (cmd.mode === 'board' && cmd.cruiser === f.parked) return;
      if (f.decor) return;
      // startują za graczem albo na rozkaz abordażu innego krążownika (nawet gdy gracz już wysiadł)
      if (flying || (cmd.mode === 'board' && cmd.cruiser && cmd.cruiser.alive && cmd.cruiser !== f.parked)) { A.wait = (A.wait ?? rnd(0.4, 2.4)) - dt; if (A.wait <= 0) { A.wait = undefined; this.takeoff(f); } }
      return;
    }
    if (A.mode === 'launch') { A.t += dt; f.ctrl.p = f.ctrl.y = f.ctrl.r = 0; f.throttle = 0.8; if (A.t > 2.2 && !f.inside) { A.mode = 'fight'; A.t = 0; } return; }
    const bc = cmd.cruiser;
    if (cmd.mode === 'board' && bc && bc.alive && bc.arriveT > 1.5) { A.t += dt; return this.boardRun(f, bc); }
    if (!P) return this.ai(f, dt);                      // gracz pieszo albo zestrzelony — walczą samodzielnie
    A.t += dt;
    const o = { desired: null, throttle: 0.9, fire: false };
    if (A.mode === 'breakoff') { o.desired = A.dir.clone(); o.throttle = 1; if (A.t > 3) A.mode = 'fight'; }
    else {
      let T = null;
      if (cmd.mode === 'attack' && this.validTarget(cmd.target)) T = cmd.target;
      if (!T && flying) {
        let bs = 900;
        for (const e of this.fighters) { if (!e.alive || e.side === f.side || e.parked || e.land || e.inside) continue; const d = e.pos.distanceTo(P.pos), sc = e.ai.target === P ? d * 0.45 : d; if (sc < bs) { bs = sc; T = e; } }
      }
      if (T && T.cruiser) this.attackRun(f, T, dt, o);
      else if (T) this.dogfight(f, T, dt, o);
      else {
        // szyk przy graczu
        const k = f.squadIdx || 0, sd = k % 2 ? 1 : -1, row = (k >> 1) + 1;
        const right = _h.set(1, 0, 0).applyQuaternion(P.q);
        const slot = P.pos.clone().addScaledVector(right, sd * 24 * row).addScaledVector(P.fwd, -20 * row);
        const d = slot.distanceTo(f.pos);
        if (d > 350) { o.desired = slot.clone().sub(f.pos).normalize(); o.throttle = 1; }
        else { o.desired = slot.clone().addScaledVector(P.fwd, 120).sub(f.pos).normalize(); o.throttle = clamp(P.throttle + slot.clone().sub(f.pos).dot(P.fwd) * 0.01, 0, 1); }
      }
    }
    this.finish(f, o);
  }
  // abordaż: podejście przed wlot hangaru wroga, wlot, lądowanie
  boardRun(f, c) {
    const A = f.ai, k = f.squadIdx || 0, xo = ((k % 5) - 2) * 12;
    if (A.bc !== c) { A.bc = c; A.bstage = 0; }
    if (f.inside === c) { this.land(f, c); A.bc = null; return; }
    const o = { desired: null, throttle: 1, fire: false };
    if (A.bstage === 0) {
      const ent = this.fromInt(c, V().set(xo, 10, -340)), d = f.pos.distanceTo(ent);
      o.desired = ent.clone().sub(f.pos).normalize();
      o.throttle = clamp((d - 140) / 380, 0.15, 1);                 // pełny ciąg, hamuje dopiero przed wlotem
      if (d < 110 && f.speed < 110) A.bstage = 1;
      this.finish(f, o);
    } else {
      const inP = this.fromInt(c, V().set(xo, 9, 0)), d = f.pos.distanceTo(inP);
      o.desired = inP.clone().sub(f.pos).normalize(); o.throttle = 0.12;
      const al = f.fwd.dot(o.desired);
      if (d > 700 || (d < 220 && al < 0.85)) A.bstage = 0;            // źle ustawiony — nowe podejście
      this.finish(f, o, al > 0.9 ? c : null);
    }
  }
  // „przechył i ściągnięcie”: cel ustawiany nad głową, potem ster wysokości
  steer(f, desired) {
    const d = desired.clone().applyQuaternion(_q.copy(f.q).invert());
    const ang = Math.acos(Math.max(-1, Math.min(1, -d.z)));
    let roll = Math.atan2(d.x, d.y) / (Math.PI / 3);
    roll *= Math.min(1, ang / 0.25);
    f.ctrl.r = Math.max(-1, Math.min(1, roll));
    f.ctrl.p = Math.max(-1, Math.min(1, Math.atan2(d.y, -d.z) * 2.5));
    f.ctrl.y = Math.max(-1, Math.min(1, d.x * 3));
  }
  fly(f, dt) {
    const c = f.ctrl, fast = f.player || f.squad;
    _e.set(c.p * RATES.p * dt, -c.y * RATES.y * (f.player ? 1.5 : 1) * dt, -c.r * RATES.r * dt, 'XYZ');
    f.q.multiply(_q.setFromEuler(_e)).normalize();
    const want = f.inside && fast ? f.throttle * 45 : fast ? 40 + f.throttle * 240 : 70 + f.throttle * 160, acc = fast ? 110 : 70;
    f.speed += Math.max(-acc * dt, Math.min(acc * dt, want - f.speed));
    f.fwd.set(0, 0, -1).applyQuaternion(f.q);
    f.vel.copy(f.fwd).multiplyScalar(f.speed);
    // przesuw boczny / pionowy (silniczki manewrowe, tylko gracz)
    const k = 1 - Math.exp(-dt * 4);
    f.slide.x += (f.strafe.x * STRAFE_V - f.slide.x) * k; f.slide.y += (f.strafe.y * STRAFE_V - f.slide.y) * k;
    if (f.slide.x || f.slide.y) f.vel.add(_s.set(f.slide.x, f.slide.y, 0).applyQuaternion(f.q));
    f.pos.addScaledVector(f.vel, dt);
  }
  regen(f, dt) { if (f.shieldT > 0) f.shieldT -= dt; else f.shield = Math.min(f.maxShield, f.shield + 8 * dt); }
  // ---------- krok symulacji ----------
  // ---------- łodzie desantowe ----------
  freeBreach(t) {
    const busy = new Set(this.pods.filter((p) => p.alive && p.to === t && !p.docked).map((p) => p.k));
    const ks = BREACH.map((b, k) => k).filter((k) => !t.breach[k] && !busy.has(k));
    return ks.length ? ks[(Math.random() * ks.length) | 0] : -1;
  }
  // wystrzel łódź z hangaru krążownika c w krążownik t
  launchPod(c, t, player = false) {
    const k = this.freeBreach(t); if (k < 0) return null;
    const P = buildPod(c.side, player);
    const pod = { side: c.side, from: c, to: t, k, player, alive: true, docked: false, hp: 320, stage: 'launch', t: 0, speed: 25,
      pos: this.fromInt(c, V().set(rnd(-14, 14), rnd(6, 10), 8)), q: c.q.clone(), vel: V(), center: V(), ...P };
    this.scene.add(pod.g); pod.g.position.copy(pod.pos); pod.g.quaternion.copy(pod.q);
    this.pods.push(pod);
    this.emit('podLaunch', pod);
    return pod;
  }
  // punkt łodzi (środek podłogi przy tylnej ścianie) w układzie wnętrza celu, odsunięty o d od burty
  podSpot(pod, d, out = V()) { const b = BREACH[pod.k]; return out.set(b.x + b.s * (POD.len + d), 0, b.z); }
  podQ(pod, out = new THREE.Quaternion()) { const t = pod.to; t.intG.getWorldQuaternion(out); return out.multiply(_q.setFromAxisAngle(V().set(0, 1, 0), BREACH[pod.k].s * Math.PI / 2)); }
  destroyPod(pod, by) {
    if (!pod.alive) return;
    pod.alive = false;
    const p = pod.center.clone();
    this.fx.explosion(p, 18, pod.vel); this.emit('boom', p, 18);
    pod.g.removeFromParent();
    this.emit('podLost', pod, by);
  }
  // łódź z graczem odrywa się od burty i wraca do własnego hangaru
  undockPod(pod) {
    if (!pod.docked) return;
    const t = pod.to, b = BREACH[pod.k];
    t.breach[pod.k] = null; t.int.breaches[pod.k].plate.visible = true; t.int.breaches[pod.k].hatch.visible = true;
    pod.g.getWorldPosition(pod.pos); pod.g.getWorldQuaternion(pod.q);
    this.scene.attach(pod.g);
    pod.docked = false; pod.stage = 'back'; pod.t = 0; pod.speed = 4; pod.door.visible = true; pod.flame.visible = true; pod.lamp.color.copy(pod.base);
    pod.home = this.cruisers.find((x) => x.side === pod.side && x.alive && x.arriveT > 1.5) || null;
    this.fx.spark(this.fromInt(t, V().set(b.x + b.s * 2, 1.6, b.z)), 8);
  }
  updatePods(dt) {
    const fwd = V(), want = V(), tmpQ = new THREE.Quaternion(), M = new THREE.Matrix4(), up = V();
    for (const pod of this.pods) {
      if (!pod.alive) continue;
      pod.t += dt;
      if (pod.docked) {
        pod.g.getWorldPosition(pod.center); pod.vel.set(0, 0, 0);
        pod.lamp.color.setRGB(0.3, 1, 0.4);
        continue;
      }
      const t = pod.to;
      // cel zniszczony w locie: szukamy innego, a jak nie ma — wracamy
      if (pod.stage !== 'back' && pod.stage !== 'enter' && (!t.alive || t.pieces)) {
        const nt = this.cruisers.find((x) => x.side !== pod.side && x.alive && x.arriveT > 1.5);
        const k = nt ? this.freeBreach(nt) : -1;
        if (nt && k >= 0) { pod.to = nt; pod.k = k; pod.stage = 'cruise'; }
        else { pod.stage = 'back'; pod.home = this.cruisers.find((x) => x.side === pod.side && x.alive && x.arriveT > 1.5) || null; }
      }
      _prev.copy(pod.pos);
      fwd.set(0, 0, -1).applyQuaternion(pod.q);
      if (pod.stage === 'launch') {
        pod.speed = Math.min(150, pod.speed + 60 * dt); pod.pos.addScaledVector(fwd, pod.speed * dt);
        if (pod.t > 2.6) { pod.stage = 'cruise'; pod.t = 0; }
      } else if (pod.stage === 'cruise' || pod.stage === 'back') {
        // lot do punktu 140 m od burty celu (albo do wlotu własnego hangaru)
        const home = pod.home;
        if (pod.stage === 'back' && !home) { this.destroyPod(pod, null); continue; }
        const goal = pod.stage === 'cruise' ? this.fromInt(t, this.podSpot(pod, 140)) : this.fromInt(home, V().set(0, 9, -160));
        want.copy(goal).sub(pod.pos); const dist = want.length(); want.normalize();
        // omijanie kadłubów
        const ahead = V().copy(pod.pos).addScaledVector(fwd, 90);
        for (const c of this.cruisers) if (!c.pieces && c.pos.distanceTo(pod.pos) < 800 && this.inBox(c, ahead, 25)) { const hp = V(); this.closestHull(c, ahead, hp); want.addScaledVector(ahead.sub(hp).normalize(), 2).normalize(); }
        if (pod.stage === 'back' && pod.t < 2) want.copy(fwd).lerp(V().set(BREACH[pod.k].s, 0, 0).applyQuaternion(t.q), 0.8).normalize();
        M.lookAt(ZERO, want, up.set(0, 1, 0).applyQuaternion(pod.q)); tmpQ.setFromRotationMatrix(M);
        pod.q.rotateTowards(tmpQ, (pod.stage === 'back' && pod.t < 2 ? 0.6 : 1.3) * dt);
        pod.speed = Math.min(dist < 400 ? Math.max(40, dist * 0.45) : 170, pod.speed + 50 * dt);
        pod.pos.addScaledVector(fwd.set(0, 0, -1).applyQuaternion(pod.q), pod.speed * dt);
        if (dist < 45) {
          if (pod.stage === 'cruise') { pod.stage = 'align'; pod.t = 0; pod.p0 = pod.pos.clone(); pod.q0 = pod.q.clone(); }
          else { pod.stage = 'enter'; pod.t = 0; pod.p0 = pod.pos.clone(); pod.q0 = pod.q.clone(); }
        }
      } else if (pod.stage === 'align') {
        // ustawienie dziobem do burty
        const u = Math.min(1, pod.t / 2), e = u * u * (3 - 2 * u);
        pod.pos.lerpVectors(pod.p0, this.fromInt(t, this.podSpot(pod, 140)), e); pod.q.slerpQuaternions(pod.q0, this.podQ(pod, tmpQ), e);
        if (u >= 1) { pod.stage = 'ram'; pod.t = 0; this.emit('podRam', pod); }
      } else if (pod.stage === 'ram') {
        // taran: coraz szybciej w burtę
        const u = Math.min(1, pod.t / 1.7), e = u * u;
        pod.pos.lerpVectors(this.fromInt(t, this.podSpot(pod, 140)), this.fromInt(t, this.podSpot(pod, 0)), e); this.podQ(pod, pod.q);
        if (u >= 1) this.dockPod(pod);
      } else if (pod.stage === 'enter') {
        // wlot do własnego hangaru i lądowanie
        const home = pod.home;
        if (!home || !home.alive) { pod.stage = 'back'; pod.home = this.cruisers.find((x) => x.side === pod.side && x.alive && x.arriveT > 1.5) || null; continue; }
        const u = Math.min(1, pod.t / 4.5), e = u * u * (3 - 2 * u);
        pod.pos.lerpVectors(pod.p0, this.fromInt(home, V().set(0, 1.4, -4)), e); pod.q.slerpQuaternions(pod.q0, home.q, Math.min(1, u * 1.5));
        if (u >= 1) { pod.alive = false; pod.g.removeFromParent(); this.emit('podHome', pod, home); continue; }
      }
      if (!pod.docked) {
        pod.vel.copy(pod.pos).sub(_prev).divideScalar(Math.max(dt, 1e-4));
        pod.g.position.copy(pod.pos); pod.g.quaternion.copy(pod.q);
        pod.center.set(0, 1.6, -4).applyQuaternion(pod.q).add(pod.pos);
        pod.flame.scale.set(1, 1, 0.6 + Math.min(1, pod.speed / 150) * 0.6 + Math.random() * 0.15);
        if (Math.random() < dt * 20) this.fx.ball(V().set(0, 1.6, 5).applyQuaternion(pod.q).add(pod.pos), 1.4, 0.4, null, pod.side === 0, 0.6);
      }
    }
    this.pods = this.pods.filter((p) => p.alive);
  }
  dockPod(pod) {
    const t = pod.to, b = BREACH[pod.k];
    pod.docked = true; pod.stage = 'docked'; pod.speed = 0;
    t.intG.add(pod.g); pod.g.position.copy(this.podSpot(pod, 0)); pod.g.rotation.set(0, b.s * Math.PI / 2, 0); pod.g.updateMatrixWorld(true);
    t.breach[pod.k] = pod; t.int.breaches[pod.k].plate.visible = false; t.int.breaches[pod.k].hatch.visible = false;
    pod.door.visible = false; pod.crew.visible = false; pod.flame.visible = false;
    const p = this.fromInt(t, V().set(b.x + b.s * 2, 1.6, b.z));
    this.fx.explosion(p, 10); this.fx.spark(p, 10); this.emit('boom', p, 14);
    if (t.alive) this.damageCruiser(t, 60, p);
    this.emit('podDocked', pod, t);
  }
  // gracz głęboko w krążowniku: bitwa na zewnątrz stoi (zamrożona), lecące pociski znikają
  setHidden(on) {
    if (this.hidden === on) return;
    this.hidden = on;
    for (const p of this.pods) if (!p.docked) p.g.visible = !on;
    for (const m of [this.lCore, this.lGlow, this.tpMesh, this.fx.deb]) m.visible = !on;
  }
  // w czasie pauzy biegną tylko odliczanie autodestrukcji i efekty
  updatePaused(dt) {
    this.time += dt;
    for (const c of [...this.cruisers]) if (c.alive && c.selfT != null) { c.selfT -= dt; if (c.selfT <= 0) this.destroyCruiser(c, 'self'); }
    this.fx.update(dt);
  }
  update(dt, camPos) {
    this.time += dt;
    // krążowniki: przylot, hangar, wieżyczki, baterie, zagłada
    for (const c of [...this.cruisers]) {
      if (c.arriveT < 1.5) {
        c.arriveT += dt;
        const u = Math.min(1, c.arriveT / 1.2), fwd = V().set(0, 0, -1).applyQuaternion(c.q), pose = this.slotPose(c.side, c.slot);
        c.pos.copy(pose.p).addScaledVector(fwd, -((1 - u) ** 3) * 9000);
        c.g.position.copy(c.pos); c.g.scale.set(1, 1, 1 + (1 - u) * 14);
        if (u >= 1 && !c.flashed) { c.flashed = true; c.g.scale.set(1, 1, 1); this.fx.ball(c.pos.clone().addScaledVector(fwd, 300), 220, 0.9, null, true); }
        this.updateCruiserMatrix(c);
        continue;
      }
      if (!c.alive) { this.cruiserDying(c, dt); continue; }
      if (c.selfT != null) { c.selfT -= dt; if (c.selfT <= 0) { this.destroyCruiser(c, 'self'); continue; } }
      c.launchT -= dt;
      const cap = 12 + 6 * (this.nCruisers - 1), own = this.fighters.filter((f) => f.alive && f.side === c.side && !f.player && !f.squad && !f.parked).length;
      if (c.launchT <= 0) { c.launchT = rnd(1.6, 2.8); if (own < cap) this.launch(c); }
      c.podT -= dt;
      if (c.podT <= 0) {
        c.podT = rnd(45, 75);
        const foes = this.cruisers.filter((x) => x.side !== c.side && x.alive && x.arriveT > 1.5), t = foes[(Math.random() * foes.length) | 0];
        const flying = this.pods.filter((p) => p.alive && p.from === c && !p.docked).length, docked = t ? t.breach.filter(Boolean).length : 9;
        if (t && flying < 1 && docked < 4 && this.emit('podRoom') !== false) this.launchPod(c, t);
      }
      for (const t of c.turrets) {
        if (!t.alive) continue;
        t.cd -= dt; if (t.cd > 0) continue;
        let best = null, bd = 1500;
        for (const e of this.fighters) { if (!e.alive || e.side === c.side || e.parked || e.land || e.inside) continue; const d = e.pos.distanceTo(t.world); if (d < bd) { bd = d; best = e; } }
        for (const p of this.pods) { if (!p.alive || p.docked || p.side === c.side || p.stage === 'enter') continue; const d = p.center.distanceTo(t.world) * 0.8; if (d < bd) { bd = d; best = p; } }
        if (!best) { t.cd = 0.5; continue; }
        // nie strzelamy w siebie: cel musi być po „zewnętrznej” stronie wieżyczki
        const lead = (best.center || best.pos).clone().addScaledVector(best.vel, bd / TV), dir = lead.sub(t.world).normalize();
        const up = V().set(0, t.up, 0).applyQuaternion(c.q);
        if (dir.dot(up) < -0.05) { t.cd = 0.3; continue; }
        const lq = c.q.clone().invert(), ld = dir.clone().applyQuaternion(lq);
        t.yaw = Math.atan2(-ld.x, -ld.z);
        t.cd = rnd(0.45, 0.8);
        dir.add(V().randomDirection().multiplyScalar(0.025)).normalize();
        this.fireLaser(t.world.clone().addScaledVector(dir, 10), dir, c.side, best.player ? 7 : 12, TV, c);
      }
      // główne baterie: ciężkie pociski w krążownik wroga
      c.batT -= dt;
      const enemy = this.cruisers.find((x) => x.side !== c.side && x.alive && x.arriveT > 1.5);
      if (c.batT <= 0 && enemy) {
        c.batT = rnd(1.8, 3);
        for (const b of c.batteries) {
          if (!b.alive) continue;
          const bx = enemy.M.boxes[(Math.random() * 3) | 0];
          const tgt = V().set(bx[0] + rnd(-bx[3], bx[3]), bx[1] + rnd(-bx[4], bx[4]), bx[2] + rnd(-bx[5], bx[5])).applyMatrix4(enemy.g.matrixWorld);
          this.fireLaser(b.world, tgt.sub(b.world).normalize(), c.side, 34, HV, c, true);
        }
      }
    }
    // myśliwce
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (f.land) { this.updateLanding(f, dt); continue; }
      if (f.parked) {
        const c = f.parked;
        this.fromInt(c, f.parkP, f.pos); f.q.copy(c.q); f.vel.set(0, 0, 0); f.speed = 0; f.fwd.set(0, 0, -1).applyQuaternion(f.q); f.fire = false; f.inside = c;
        if (f.player) this.regen(f, dt); else if (f.squad) this.squadAI(f, dt);
        continue;
      }
      f.fwd.set(0, 0, -1).applyQuaternion(f.q);
      f.inside = this.hangarAt(f.pos, 0);
      if (!f.player) { if (f.squad) { this.squadAI(f, dt); this.regen(f, dt); } else this.ai(f, dt); }
      else this.regen(f, dt);
      if (f.land || f.parked) continue;
      _prev.copy(f.pos);
      this.fly(f, dt);
      if (f.lift > 0) { f.lift -= dt; f.pos.addScaledVector(_h.set(0, 1, 0).applyQuaternion(f.q), 5 * dt); }
      f.cd -= dt;
      if (f.fire) this.fighterFire(f);
      // w hangarze: miękkie ściany zamiast zderzeń; poza nim zderzenie z kadłubem
      const hc = this.hangarAt(f.pos, 14);
      if (hc) {
        const p = this.toInt(hc, f.pos, _h);
        if (p.z > HG.z0) {
          const ox = p.x, oy = p.y, oz = p.z;
          p.x = clamp(p.x, -40, 40); p.y = clamp(p.y, PARK_Y, 19.5); p.z = Math.min(p.z, 30);
          if (ox !== p.x || oy !== p.y || oz !== p.z) { this.fromInt(hc, p, f.pos); if (f.player) f.speed = Math.min(f.speed, 12); }
        }
      } else for (const c of this.cruisers) if (c.arriveT > 1.5 && !c.pieces && c.pos.distanceTo(f.pos) < 480 && this.inBox(c, f.pos, 2)) {
        if (f.player && this.god) {
          const hp = V(); this.closestHull(c, _prev, hp); const away = _prev.clone().sub(hp).normalize();
          f.pos.copy(_prev).addScaledVector(away, 3); f.speed = 15;
          f.q.setFromRotationMatrix(_m.lookAt(V(), away.add(f.fwd.clone().multiplyScalar(0.5)).normalize(), V().set(0, 1, 0).applyQuaternion(f.q)));
          this.emit('playerHit', 0, true, f.pos); break;
        }
        this.killFighter(f, null); if (c.alive) this.damageCruiser(c, 20, f.pos); break;
      }
      // przelot obok kamery
      if (camPos && !f.player && f.alive) { const d = f.pos.distanceTo(camPos); if (d < 45 && !f.passed) { f.passed = true; this.emit('flyby', f, d); } else if (d > 120) f.passed = false; }
    }
    this.fighters = this.fighters.filter((f) => f.alive);
    this.updatePods(dt);
    // lasery
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const L = this.lasers[i];
      L.life -= dt; L.prev.copy(L.p); L.p.addScaledVector(L.v, dt);
      let hit = L.life <= 0;
      if (!hit) for (const f of this.fighters) {
        if (!f.alive || f.side === L.side || f === L.owner || f.parked || f.land) continue;
        const r = f.player ? 5.5 : 6.5;
        if (segSphere(L.prev, L.p, f.pos, r + L.r)) { this.damageFighter(f, L.heavy ? 70 : L.dmg, L.owner, L.p); this.fx.spark(L.p, 3); this.emit('hit', L.p, f); hit = true; break; }
      }
      if (!hit) for (const pod of this.pods) {
        if (!pod.alive || pod.docked || pod.side === L.side) continue;
        if (segSphere(L.prev, L.p, pod.center, 4 + L.r)) {
          this.fx.spark(L.p, 3); hit = true;
          if (!(pod.player && this.god)) { pod.hp -= L.heavy ? 120 : L.dmg; if (pod.hp <= 0) this.destroyPod(pod, L.owner); }
          if (pod.player) this.emit('podHit', pod);
          break;
        }
      }
      if (!hit) for (const c of this.cruisers) {
        if (c.side === L.side || c.arriveT < 1.5 || c.pieces || c.pos.distanceTo(L.p) > 480) continue;
        if (c.alive && !L.heavy && c.reactor.alive && segSphere(L.prev, L.p, c.reactor.world, 2.6 + L.r)) { this.fx.spark(L.p, 6, true); this.coreHit(c, L.owner); hit = true; break; }
        if (this.inBox(c, L.p, L.r)) { if (c.alive) this.damageCruiser(c, L.heavy ? L.dmg : 6, L.p); this.fx.spark(L.p, L.heavy ? 6 : 2); if (L.heavy) { this.fx.explosion(L.p, 22); this.emit('boom', L.p, 22); } hit = true; break; }
      }
      if (hit) this.lasers.splice(i, 1);
    }
    // flary
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const F = this.flares[i];
      F.life -= dt; F.pos.addScaledVector(F.vel, dt); F.vel.multiplyScalar(Math.exp(-0.5 * dt));
      if (Math.random() < 0.9) this.fx.ball(F.pos, rnd(1.8, 2.8), 0.3, null, false, 0.95);
      if (F.life <= 0) { F.alive = false; this.flares.splice(i, 1); }
    }
    // torpedy: samonaprowadzanie
    for (let i = this.torps.length - 1; i >= 0; i--) {
      const T = this.torps[i]; T.life -= dt; T.age += dt;
      const Tg = T.target, tgtP = Tg ? (Tg.point ? Tg.point : Tg.alive ? Tg.pos : null) : null;
      if (tgtP && T.age > 0.25) {
        const want = tgtP.clone().sub(T.p).normalize(), cur = T.v.clone().normalize(), ang = Math.acos(Math.max(-1, Math.min(1, cur.dot(want))));
        const turn = Math.min(1, (2.6 * dt) / Math.max(ang, 1e-4));
        const sp = Math.min(420, T.v.length() + 140 * dt);
        T.v.copy(cur.lerp(want, turn).normalize().multiplyScalar(sp));
      }
      T.p.addScaledVector(T.v, dt);
      if (Math.random() < 0.8) this.fx.ball(T.p, 1.6, 0.35, null, true, 0.6);
      let boom = T.life <= 0;
      if (!boom && Tg && Tg.flare && Tg.pos.distanceTo(T.p) < 9) boom = true;
      for (const f of this.fighters) if (!boom && f.alive && f.side !== T.side && !f.parked && !f.land && f.pos.distanceTo(T.p) < 11) boom = true;
      for (const c of this.cruisers) if (!boom && c.side !== T.side && c.arriveT > 1.5 && !c.pieces && c.pos.distanceTo(T.p) < 480 && this.inBox(c, T.p, 1)) { boom = true; if (c.alive) this.damageCruiser(c, 260, T.p); }
      if (boom) {
        this.torps.splice(i, 1);
        this.fx.explosion(T.p, 26); this.emit('boom', T.p, 26);
        for (const c of this.cruisers) if (c.alive && c.side !== T.side && c.reactor.alive && c.reactor.world.distanceTo(T.p) < 13) this.coreHit(c, T.owner);
        for (const f of this.fighters) if (f.alive && f.side !== T.side && !f.parked && !f.land) { const d = f.pos.distanceTo(T.p); if (d < 30) this.damageFighter(f, 130 * (1 - d / 30), T.owner, T.p); }
      }
    }
    this.fx.update(dt);
  }
  cruiserDying(c, dt) {
    c.dying += dt;
    if (!c.pieces) {
      // seria wybuchów wzdłuż kadłuba, potem pęknięcie na części
      if (Math.random() < dt * 9) { const b = c.M.boxes[(Math.random() * 3) | 0], p = V().set(b[0] + rnd(-b[3], b[3]), b[1] + rnd(-b[4], b[4]), b[2] + rnd(-b[5], b[5])).applyMatrix4(c.g.matrixWorld); const s = rnd(20, 50); this.fx.explosion(p, s); this.emit('boom', p, s); }
      if (c.dying > 4.5) {
        // wszystko, co jest w hangarze, ginie razem z krążownikiem
        for (const f of this.fighters) if (f.alive && (f.parked === c || (f.land && f.land.c === c) || f.inside === c)) {
          if (f.player && this.god) { f.parked = null; f.land = null; f.inside = null; f.pos.copy(c.pos).add(V().set(0, 300, 0)); f.speed = 60; continue; }
          this.killFighter(f, null);
        }
        this.emit('blast', c);
        this.fx.explosion(c.pos, 260); this.fx.ball(c.pos, 420, 1.6, null, true, 0.7); this.emit('boom', c.pos, 260);
        c.pieces = c.M.parts.map((m, k) => {
          const wp = V(), wq = new THREE.Quaternion(); m.getWorldPosition(wp); m.getWorldQuaternion(wq);
          this.scene.attach(m);
          m.material = m.material.clone(); m.material.color = new THREE.Color(0.35, 0.33, 0.32);
          const dir = V().set(0, k === 3 ? -1 : 0, k === 3 ? 0 : k - 1).applyQuaternion(c.q).add(V().randomDirection().multiplyScalar(0.4));
          return { m, v: dir.multiplyScalar(rnd(8, 20)), w: V().randomDirection().multiplyScalar(rnd(0.02, 0.07)) };
        });
        c.g.visible = false;
        for (const t of c.els) t.alive = false;
      }
      return;
    }
    for (const p of c.pieces) { p.m.position.addScaledVector(p.v, dt); p.m.quaternion.premultiply(_q.setFromAxisAngle(_v.copy(p.w).normalize(), p.w.length() * dt)); if (Math.random() < dt * 1.5) { const q = p.m.position.clone().add(V().randomDirection().multiplyScalar(80)); this.fx.explosion(q, rnd(8, 20)); } }
    if (c.dying > 32) {
      for (const p of c.pieces) wyrzuc(p.m);
      wyrzuc(c.g); this.cruisers.splice(this.cruisers.indexOf(c), 1);
      for (const p of this.pods) if (p.docked && p.to === c) { p.alive = false; p.g.removeFromParent(); }
      this.pods = this.pods.filter((p) => p.alive);
      this.emit('removed', c);
      this.addCruiser(c.side, c.slot, true);       // posiłki: nowy krążownik wyskakuje z nadprzestrzeni
    }
  }
  render(hidePlayer) {
    const cnt = [0, 0], gcnt = [0, 0];
    for (const f of this.fighters) {
      if (!f.alive || (hidePlayer && f.player)) continue;
      const s = f.side;
      this.fMesh[s].setMatrixAt(cnt[s]++, _m.compose(f.pos, f.q, _s.set(1, 1, 1)));
      const gl = f.parked ? 0.2 : 0.45 + f.throttle * 0.5 + Math.random() * 0.1;
      for (const e of FIGHTER[s].engines) { _v.fromArray(e).applyQuaternion(f.q).add(f.pos); this.glow[s].setMatrixAt(gcnt[s]++, _m.compose(_v, f.q, _s.set(0.55 * gl, 0.55 * gl, 1.8 * gl))); }
    }
    for (const s of [0, 1]) { this.fMesh[s].count = cnt[s]; this.fMesh[s].instanceMatrix.needsUpdate = true; this.glow[s].count = gcnt[s]; this.glow[s].instanceMatrix.needsUpdate = true; }
    let k = 0; const col = new THREE.Color();
    for (const L of this.lasers) {
      if (k >= 700) break;
      _q.setFromUnitVectors(_v.set(0, 0, 1), _w.copy(L.v).normalize());
      this.lCore.setMatrixAt(k, _m.compose(L.p, _q, _s.set(L.r, L.r, L.len)));
      this.lGlow.setMatrixAt(k, _m.compose(L.p, _q, _s.set(L.r * 3.2, L.r * 3.2, L.len * 1.1)));
      col.setHex(LASER_COL[L.side]);
      this.lGlow.setColorAt(k, col); this.lCore.setColorAt(k, col.clone().lerp(new THREE.Color(1, 1, 1), 0.55));
      k++;
    }
    for (const m of [this.lCore, this.lGlow]) { m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    let t = 0;
    for (const c of this.cruisers) {
      if (!c.g.visible) continue;
      // pulsujący rdzeń reaktora, pole siłowe, alarm
      c.M.core.scale.setScalar(1 + 0.12 * Math.sin(this.time * 6 + c.slot));
      c.int.ff.material.uniforms.t.value = this.time;
      c.int.holo.rotation.y = this.time * 0.4;
      if (c.selfT != null) c.int.lightMat.color.setRGB(1, 0.12 + 0.1 * Math.sin(this.time * 8), 0.06); else c.int.lightMat.color.copy(c.int.baseLight);
      for (const T of c.turrets) {
        if (t >= 80) break;
        _q.copy(c.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(T.up < 0 ? Math.PI : 0, T.up < 0 ? -T.yaw : T.yaw, 0)));
        this.tMesh.setMatrixAt(t++, _m.compose(T.world, _q, _s.setScalar(T.alive ? 1 : 0.6)));
      }
    }
    this.tMesh.count = t; this.tMesh.instanceMatrix.needsUpdate = true;
    let n = 0;
    for (const T of this.torps) this.tpMesh.setMatrixAt(n++, _m.compose(T.p, _q.identity(), _s.set(1, 1, 1)));
    this.tpMesh.count = n; this.tpMesh.instanceMatrix.needsUpdate = true;
  }
}
// odcinek a→b przecina kulę (c, r)?
function segSphere(a, b, c, r) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L2 = abx * abx + aby * aby + abz * abz;
  let t = L2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a.x + abx * t - c.x, y = a.y + aby * t - c.y, z = a.z + abz * t - c.z;
  return x * x + y * y + z * z < r * r;
}
