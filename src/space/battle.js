import * as THREE from 'three';
import { cruiserA, cruiserB, turretGeo, fighterAGeo, fighterBGeo, FIGHTER, HULL_MAT } from './models.js';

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
  spark(p, n = 3, blue = false) { for (let k = 0; k < n; k++) this.ball(p.clone().add(V().randomDirection().multiplyScalar(1.2)), rnd(1.5, 3.5), rnd(0.15, 0.35), V().randomDirection().multiplyScalar(rnd(10, 40)), blue); }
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
export class Battle {
  constructor(scene) {
    this.scene = scene;
    this.fx = new Fx(scene);
    this.cruisers = []; this.fighters = []; this.lasers = []; this.torps = [];
    this.kills = [0, 0]; this.lost = [0, 0]; this.cruisersDown = [0, 0];
    this.player = null; this.time = 0; this.nCruisers = 1;
    this.on = {};     // zdarzenia: laser, boom, playerHit, playerDead, cruiserDown, arrive, launch, flyby
    // myśliwce: instancje
    this.fMesh = [fighterAGeo(), fighterBGeo()].map((g) => { const m = new THREE.InstancedMesh(g, HULL_MAT, 60); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
    this.glow = [0, 1].map((s) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: FIGHTER[s].glow, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 200); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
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
  emit(name, ...a) { const f = this.on[name]; if (f) f(...a); }
  // ---------- krążowniki ----------
  slotPose(side, k) {
    const z = side === 0 ? 1150 : -1150, x = (side === 0 ? -150 : 150) + (k ? (side === 0 ? 420 : -420) : 0), y = (side === 0 ? 40 : -40) + (k ? 160 : 0);
    return { p: V().set(x, y, z), q: new THREE.Quaternion().setFromAxisAngle(V().set(0, 1, 0), side === 0 ? 0 : Math.PI) };
  }
  addCruiser(side, k, arrive) {
    const M = side === 0 ? cruiserA() : cruiserB();
    const pose = this.slotPose(side, k);
    const c = { side, slot: k, M, g: M.group, pos: pose.p, q: pose.q, hp: 5200, maxHp: 5200, alive: true, dying: 0, launchT: rnd(0.5, 2), batT: rnd(2, 4), arriveT: arrive ? 0 : 99, inv: new THREE.Matrix4(),
      turrets: M.turrets.map((t) => ({ local: V().fromArray(t), hp: 70, cd: rnd(0, 2), yaw: 0, alive: true, world: V(), up: t[1] >= 0 ? 1 : -1 })) };
    c.g.position.copy(c.pos); c.g.quaternion.copy(c.q);
    this.scene.add(c.g);
    this.cruisers.push(c);
    if (arrive) { c.arriveT = 0; this.emit('arrive', c); }
    this.updateCruiserMatrix(c);
    return c;
  }
  updateCruiserMatrix(c) {
    c.g.updateMatrixWorld(true); c.inv.copy(c.g.matrixWorld).invert();
    for (const t of c.turrets) t.world.copy(t.local).applyMatrix4(c.g.matrixWorld);
  }
  reset(nCruisers = this.nCruisers) {
    this.nCruisers = nCruisers;
    for (const c of this.cruisers) { this.scene.remove(c.g); for (const p of c.pieces || []) this.scene.remove(p.m); }
    this.cruisers = []; this.fighters = []; this.lasers = []; this.torps = []; this.player = null;
    this.kills = [0, 0]; this.lost = [0, 0]; this.cruisersDown = [0, 0];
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
      cd: 0, gun: 0, alive: true, player, vel: V(), fwd: V(), ai: { mode: 'launch', t: 0, target: null, retarget: 0, role: Math.random() < 0.3 ? 'bomber' : 'fighter', torp: 1 }, fire: false, torps: player ? 6 : 0, strafe: { x: 0, y: 0 }, slide: V() };
    this.fighters.push(f);
    return f;
  }
  launch(c) {
    const H = c.M.hangar, p = V().fromArray(H.p).applyMatrix4(c.g.matrixWorld);
    const d = V().fromArray(H.dir).normalize().applyQuaternion(c.q);
    const q = new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(V(), d, V().set(0, 1, 0).applyQuaternion(c.q))); // −Z wzdłuż d
    const f = this.spawnFighter(c.side, p, q);
    f.speed = 90; f.ai.mode = 'launch'; f.ai.t = 0;
    this.emit('launch', f, c);
    return f;
  }
  enemies(side) { return this.fighters.filter((f) => f.alive && f.side !== side); }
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
    if (f.torps <= 0 && f.player) return false;
    if (f.player) f.torps--;
    const d = V().set(0, 0, -1).applyQuaternion(f.q);
    this.torps.push({ p: f.pos.clone().addScaledVector(d, 8).add(V().set(0, -1.5, 0).applyQuaternion(f.q)), v: d.clone().multiplyScalar(f.speed + 60), side: f.side, target, life: 8, owner: f, age: 0 });
    this.emit('torpedo', f);
    return true;
  }
  damageFighter(f, dmg, from, p) {
    if (!f.alive) return;
    if (f.player) {
      f.shieldT = 3;
      const s = Math.min(f.shield, dmg); f.shield -= s; dmg -= s;
      if (s > 0) this.fx.spark(p || f.pos, 2, true);
      f.hp -= dmg;
      this.emit('playerHit', dmg + s, s > 0 && dmg <= 0, p);
    } else f.hp -= dmg;
    if (f.hp <= 0) this.killFighter(f, from);
  }
  killFighter(f, from) {
    f.alive = false;
    this.fx.explosion(f.pos, 14, f.vel);
    this.lost[f.side]++;
    if (from && from.side !== undefined && from.side !== f.side) this.kills[from.side]++;
    this.emit('boom', f.pos, 14, f);
    if (f.player) { this.emit('playerDead', f, from); this.player = null; }
  }
  damageCruiser(c, dmg, p) {
    if (!c.alive) return;
    c.hp -= dmg;
    // wieżyczki w pobliżu trafienia
    for (const t of c.turrets) if (t.alive && t.world.distanceTo(p) < 12) { t.hp -= dmg * 1.5; if (t.hp <= 0) { t.alive = false; this.fx.explosion(t.world, 16); this.emit('boom', t.world, 16); } }
    if (c.hp <= 0) { c.alive = false; c.dying = 0; this.cruisersDown[c.side]++; this.emit('cruiserDown', c); }
  }
  // ---------- AI myśliwca ----------
  ai(f, dt) {
    const A = f.ai, fwd = f.fwd;
    A.t += dt; A.retarget -= dt;
    let desired = null, throttle = 0.85, fire = false;
    if (A.mode === 'launch') { f.ctrl.p = 0; f.ctrl.y = 0; f.ctrl.r = 0; f.throttle = 0.8; if (A.t > 1.6) A.mode = 'fight'; return; }
    // wybór celu
    const tgtAlive = A.target && (A.target.cruiser ? A.target.cruiser.alive && A.target.turret.alive : A.target.alive);
    if (!tgtAlive || A.retarget <= 0) {
      A.retarget = rnd(1.2, 2.5);
      const ec = this.cruisers.filter((c) => c.side !== f.side && c.alive && c.arriveT > 1.5);
      if (A.role === 'bomber' && ec.length) {
        const c = ec[(Math.random() * ec.length) | 0], ts = c.turrets.filter((t) => t.alive);
        A.target = { cruiser: c, turret: ts.length ? ts[(Math.random() * ts.length) | 0] : { world: c.pos, alive: true } };
      } else {
        let best = null, bs = Infinity;
        for (const e of this.fighters) {
          if (!e.alive || e.side === f.side) continue;
          const d = e.pos.distanceTo(f.pos); if (d > 3000) continue;
          const sc = d * (1.6 - 0.6 * _v.copy(e.pos).sub(f.pos).normalize().dot(fwd)) * (e.player ? 0.8 : 1);
          if (sc < bs) { bs = sc; best = e; }
        }
        A.target = best || (ec.length ? { cruiser: ec[0], turret: ec[0].turrets.find((t) => t.alive) || { world: ec[0].pos, alive: true } } : null);
      }
    }
    // unik: wróg siedzi na ogonie
    if (A.mode !== 'evade') for (const e of this.fighters) {
      if (!e.alive || e.side === f.side) continue;
      const d = e.pos.distanceTo(f.pos);
      if (d < 450 && _v.copy(e.pos).sub(f.pos).normalize().dot(fwd) < -0.6 && e.fwd.dot(_v) < -0.8 && Math.random() < dt * 0.8) { A.mode = 'evade'; A.t = 0; A.dir = V().randomDirection(); A.dir.addScaledVector(fwd, -A.dir.dot(fwd)).normalize(); break; }
    }
    if (A.mode === 'evade') { desired = A.dir.clone().addScaledVector(fwd, 0.3); throttle = 1; if (A.t > rnd(1.2, 2.4)) A.mode = 'fight'; }
    else if (A.mode === 'breakoff') { desired = A.dir.clone(); throttle = 1; if (A.t > 3.5) A.mode = 'fight'; }
    else if (A.target) {
      const T = A.target;
      if (T.cruiser) {
        const tp = T.turret.world, d = tp.distanceTo(f.pos);
        desired = tp.clone().sub(f.pos).normalize();
        throttle = d > 700 ? 1 : 0.7;
        if (fwd.dot(desired) > 0.985 && d < 1100) fire = true;
        if (A.torp > 0 && d < 900 && d > 300 && fwd.dot(desired) > 0.97 && Math.random() < dt) { A.torp--; this.fireTorpedo(f, { cruiser: T.cruiser, point: tp.clone() }); }
        if (d < 230) { A.mode = 'breakoff'; A.t = 0; A.dir = f.pos.clone().sub(T.cruiser.pos).normalize().add(V().randomDirection().multiplyScalar(0.5)).normalize(); }
      } else {
        const d = T.pos.distanceTo(f.pos), lead = T.pos.clone().addScaledVector(T.vel, d / FV);
        desired = lead.sub(f.pos).normalize();
        throttle = d > 600 ? 1 : d < 160 ? 0.4 : 0.75;
        if (fwd.dot(desired) > 0.995 - Math.min(0.01, 8 / Math.max(d, 1)) && d < 1000) fire = true;
        if (d < 55) { A.mode = 'breakoff'; A.t = 2; A.dir = V().randomDirection(); }
      }
    } else desired = f.pos.clone().negate().normalize();
    // granice pola bitwy
    if (f.pos.length() > 4200) desired = f.pos.clone().negate().normalize();
    // omijanie kadłubów krążowników
    for (const c of this.cruisers) {
      if (c.pos.distanceTo(f.pos) > 700) continue;
      const hp = V(), d = this.closestHull(c, f.pos.clone().addScaledVector(fwd, Math.min(200, f.speed * 1.2)), hp);
      if (d < 70) { const away = f.pos.clone().sub(hp).normalize(); desired = away.add(fwd.clone().multiplyScalar(0.3)).normalize(); throttle = 1; fire = false; }
    }
    this.steer(f, desired);
    f.throttle = throttle; f.fire = fire;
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
    const c = f.ctrl;
    _e.set(c.p * RATES.p * dt, -c.y * RATES.y * (f.player ? 1.5 : 1) * dt, -c.r * RATES.r * dt, 'XYZ');
    f.q.multiply(_q.setFromEuler(_e)).normalize();
    const want = 70 + f.throttle * 160;
    f.speed += Math.max(-70 * dt, Math.min(70 * dt, want - f.speed));
    f.fwd.set(0, 0, -1).applyQuaternion(f.q);
    f.vel.copy(f.fwd).multiplyScalar(f.speed);
    // przesuw boczny / pionowy (silniczki manewrowe, tylko gracz)
    const k = 1 - Math.exp(-dt * 4);
    f.slide.x += (f.strafe.x * STRAFE_V - f.slide.x) * k; f.slide.y += (f.strafe.y * STRAFE_V - f.slide.y) * k;
    if (f.slide.x || f.slide.y) f.vel.add(_s.set(f.slide.x, f.slide.y, 0).applyQuaternion(f.q));
    f.pos.addScaledVector(f.vel, dt);
  }
  // ---------- krok symulacji ----------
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
      c.launchT -= dt;
      const cap = 12 + 6 * (this.nCruisers - 1), own = this.fighters.filter((f) => f.alive && f.side === c.side && !f.player).length;
      if (c.launchT <= 0) { c.launchT = rnd(1.6, 2.8); if (own < cap) this.launch(c); }
      for (const t of c.turrets) {
        if (!t.alive) continue;
        t.cd -= dt; if (t.cd > 0) continue;
        let best = null, bd = 1500;
        for (const e of this.fighters) { if (!e.alive || e.side === c.side) continue; const d = e.pos.distanceTo(t.world); if (d < bd) { bd = d; best = e; } }
        if (!best) { t.cd = 0.5; continue; }
        // nie strzelamy w siebie: cel musi być po „zewnętrznej” stronie wieżyczki
        const lead = best.pos.clone().addScaledVector(best.vel, bd / TV), dir = lead.sub(t.world).normalize();
        const up = V().set(0, t.up, 0).applyQuaternion(c.q);
        if (dir.dot(up) < -0.05) { t.cd = 0.3; continue; }
        t.yaw = Math.atan2(-dir.clone().applyQuaternion(c.q.clone().invert()).x, -dir.clone().applyQuaternion(c.q.clone().invert()).z);
        t.cd = rnd(0.45, 0.8);
        dir.add(V().randomDirection().multiplyScalar(0.025)).normalize();
        this.fireLaser(t.world.clone().addScaledVector(dir, 10), dir, c.side, best.player ? 7 : 12, TV, c);
      }
      // główne baterie: ciężkie pociski w krążownik wroga
      c.batT -= dt;
      const enemy = this.cruisers.find((x) => x.side !== c.side && x.alive && x.arriveT > 1.5);
      if (c.batT <= 0 && enemy) {
        c.batT = rnd(1.8, 3);
        for (const b of c.M.battery) {
          const p = V().fromArray(b).applyMatrix4(c.g.matrixWorld), bx = enemy.M.boxes[(Math.random() * enemy.M.boxes.length) | 0];
          const tgt = V().set(bx[0] + rnd(-bx[3], bx[3]), bx[1] + rnd(-bx[4], bx[4]), bx[2] + rnd(-bx[5], bx[5])).applyMatrix4(enemy.g.matrixWorld);
          this.fireLaser(p, tgt.sub(p).normalize(), c.side, 34, HV, c, true);
        }
      }
    }
    // myśliwce
    for (const f of this.fighters) {
      if (!f.alive) continue;
      f.fwd.set(0, 0, -1).applyQuaternion(f.q);
      if (!f.player) this.ai(f, dt);
      else if (f.shieldT > 0) f.shieldT -= dt; else f.shield = Math.min(f.maxShield, f.shield + 8 * dt);
      this.fly(f, dt);
      f.cd -= dt;
      if (f.fire) this.fighterFire(f);
      // zderzenie z kadłubem
      for (const c of this.cruisers) if (c.arriveT > 1.5 && c.pos.distanceTo(f.pos) < 450 && this.inBox(c, f.pos, 2)) { this.killFighter(f, null); if (c.alive) this.damageCruiser(c, 20, f.pos); break; }
      // przelot obok kamery
      if (camPos && !f.player && f.alive) { const d = f.pos.distanceTo(camPos); if (d < 45 && !f.passed) { f.passed = true; this.emit('flyby', f, d); } else if (d > 120) f.passed = false; }
    }
    this.fighters = this.fighters.filter((f) => f.alive);
    // lasery
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const L = this.lasers[i];
      L.life -= dt; L.prev.copy(L.p); L.p.addScaledVector(L.v, dt);
      let hit = L.life <= 0;
      if (!hit) for (const f of this.fighters) {
        if (!f.alive || f.side === L.side || f === L.owner) continue;
        const r = f.player ? 5.5 : 6.5;
        if (segSphere(L.prev, L.p, f.pos, r + L.r)) { this.damageFighter(f, L.heavy ? 70 : L.dmg, L.owner, L.p); this.fx.spark(L.p, 3); this.emit('hit', L.p, f); hit = true; break; }
      }
      if (!hit) for (const c of this.cruisers) {
        if (c.side === L.side || c.arriveT < 1.5 || c.pos.distanceTo(L.p) > 480) continue;
        if (this.inBox(c, L.p, L.r)) { if (c.alive) this.damageCruiser(c, L.heavy ? L.dmg : 6, L.p); this.fx.spark(L.p, L.heavy ? 6 : 2); if (L.heavy) { this.fx.explosion(L.p, 22); this.emit('boom', L.p, 22); } hit = true; break; }
      }
      if (hit) this.lasers.splice(i, 1);
    }
    // torpedy: samonaprowadzanie
    for (let i = this.torps.length - 1; i >= 0; i--) {
      const T = this.torps[i]; T.life -= dt; T.age += dt;
      const tgtP = T.target ? (T.target.cruiser ? T.target.point : T.target.alive ? T.target.pos : null) : null;
      if (tgtP && T.age > 0.25) {
        const want = tgtP.clone().sub(T.p).normalize(), cur = T.v.clone().normalize(), ang = Math.acos(Math.max(-1, Math.min(1, cur.dot(want))));
        const turn = Math.min(1, (2.6 * dt) / Math.max(ang, 1e-4));
        const sp = Math.min(420, T.v.length() + 140 * dt);
        T.v.copy(cur.lerp(want, turn).normalize().multiplyScalar(sp));
      }
      T.p.addScaledVector(T.v, dt);
      if (Math.random() < 0.8) this.fx.ball(T.p, 1.6, 0.35, null, true, 0.6);
      let boom = T.life <= 0;
      for (const f of this.fighters) if (!boom && f.alive && f.side !== T.side && f.pos.distanceTo(T.p) < 11) boom = true;
      for (const c of this.cruisers) if (!boom && c.side !== T.side && c.arriveT > 1.5 && c.pos.distanceTo(T.p) < 480 && this.inBox(c, T.p, 1)) { boom = true; if (c.alive) this.damageCruiser(c, 260, T.p); }
      if (boom) {
        this.torps.splice(i, 1);
        this.fx.explosion(T.p, 26); this.emit('boom', T.p, 26);
        for (const f of this.fighters) if (f.alive && f.side !== T.side) { const d = f.pos.distanceTo(T.p); if (d < 30) this.damageFighter(f, 160 * (1 - d / 30), T.owner, T.p); }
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
        this.fx.explosion(c.pos, 260); this.fx.ball(c.pos, 420, 1.6, null, true, 0.7); this.emit('boom', c.pos, 260);
        c.pieces = c.M.parts.map((m, k) => {
          const wp = V(), wq = new THREE.Quaternion(); m.getWorldPosition(wp); m.getWorldQuaternion(wq);
          this.scene.attach(m);
          m.material = m.material.clone(); m.material.color = new THREE.Color(0.35, 0.33, 0.32);
          const dir = V().set(0, 0, k - 1).applyQuaternion(c.q).add(V().randomDirection().multiplyScalar(0.4));
          return { m, v: dir.multiplyScalar(rnd(8, 20)), w: V().randomDirection().multiplyScalar(rnd(0.02, 0.07)) };
        });
        c.g.visible = false;
        for (const t of c.turrets) t.alive = false;
      }
      return;
    }
    for (const p of c.pieces) { p.m.position.addScaledVector(p.v, dt); p.m.quaternion.premultiply(_q.setFromAxisAngle(_v.copy(p.w).normalize(), p.w.length() * dt)); if (Math.random() < dt * 1.5) { const q = p.m.position.clone().add(V().randomDirection().multiplyScalar(80)); this.fx.explosion(q, rnd(8, 20)); } }
    if (c.dying > 32) {
      for (const p of c.pieces) this.scene.remove(p.m);
      this.scene.remove(c.g); this.cruisers.splice(this.cruisers.indexOf(c), 1);
      this.addCruiser(c.side, c.slot, true);       // posiłki: nowy krążownik wyskakuje z nadprzestrzeni
    }
  }
  render(hidePlayer) {
    const cnt = [0, 0], gcnt = [0, 0];
    for (const f of this.fighters) {
      if (!f.alive || (hidePlayer && f.player)) continue;
      const s = f.side;
      this.fMesh[s].setMatrixAt(cnt[s]++, _m.compose(f.pos, f.q, _s.set(1, 1, 1)));
      const gl = 0.45 + f.throttle * 0.5 + Math.random() * 0.1;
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
