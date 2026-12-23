import * as THREE from 'three';

// Ciało potwora w układzie rig-u (metry gracza; rig jest przeskalowany do rozmiaru potwora).
// Układ ciała: x w prawo, y w górę, −z do przodu.
const CLAW = new THREE.MeshLambertMaterial({ color: 0xf0e8d0, emissive: 0x2a2620 });
let SKIN, SKIN2, BELLY;     // ustawiane per egzemplarz w konstruktorze (kolory potwora)
export const KAIJU_COLORS = {
  green: { skin: 0x4a5c4e, skin2: 0x3a4a3e, belly: 0x6a6650, plate: 0xbab4a4, glow: [0.1, 0.45, 1.2], beam: 0x3a8cff, core: 0xdff0ff, eye: 0xffd040 },
  red: { skin: 0x5c3a30, skin2: 0x3e2620, belly: 0x80664e, plate: 0xd8b890, glow: [1.3, 0.35, 0.05], beam: 0xff6a1a, core: 0xfff0c8, eye: 0xff3a20 },
};

function plateShape(s) {
  const sh = new THREE.Shape();
  const pts = [[0, 0], [0.35, 0.25], [0.22, 0.32], [0.5, 0.62], [0.28, 0.6], [0.3, 0.95], [0, 0.7], [-0.3, 0.95], [-0.28, 0.6], [-0.5, 0.62], [-0.22, 0.32], [-0.35, 0.25]];
  sh.moveTo(pts[0][0] * s, pts[0][1] * s); for (const [x, y] of pts.slice(1)) sh.lineTo(x * s, y * s); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006);
}
function bumpy(geo, amp, seed = 1) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 61 + seed) * Math.sin(y * 47 + seed * 2) * Math.sin(z * 53 + seed * 3); p.setXYZ(i, x * (1 + n * amp), y, z * (1 + n * amp)); }
  geo.computeVertexNormals(); return geo;
}
function clawHand(side) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(bumpy(new THREE.BoxGeometry(0.085, 0.05, 0.1, 3, 2, 3), 0.15, side + 3), SKIN); palm.position.set(0, 0, 0.0); g.add(palm);
  for (let k = 0; k < 4; k++) {
    const x = -0.03 + k * 0.02, f = new THREE.Group(); f.position.set(x, 0, -0.05); f.rotation.x = 0.35; g.add(f);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.045, 6).rotateX(Math.PI / 2).translate(0, 0, -0.022), SKIN2); f.add(seg);
    const cl = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.035, 5).rotateX(-Math.PI / 2 - 0.5).translate(0, -0.006, -0.058), CLAW); f.add(cl);
  }
  const th = new THREE.Group(); th.position.set(-side * 0.045, -0.005, -0.01); th.rotation.set(0.3, side * 0.7, 0); g.add(th);
  th.add(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.04, 6).rotateX(Math.PI / 2).translate(0, 0, -0.02), SKIN2));
  th.add(new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.05), CLAW));
  return g;
}

export class Kaiju {
  // opts: { colors: KAIJU_COLORS.x, head: true — głowa (dla potworów SI; gracz ma w tym miejscu oczy) }
  constructor(rig, scene, opts = {}) {
    this.rig = rig; this.scene = scene;
    const C = this.colors = { ...KAIJU_COLORS.green, ...(opts.colors || {}) };
    SKIN = new THREE.MeshLambertMaterial({ color: C.skin, flatShading: true });
    SKIN2 = new THREE.MeshLambertMaterial({ color: C.skin2, flatShading: true });
    BELLY = new THREE.MeshLambertMaterial({ color: C.belly, flatShading: true });
    this.skinMats = [SKIN, SKIN2, BELLY]; this.flash = 0;
    this.body = new THREE.Group(); rig.add(this.body);
    const B = this.body;
    // tułów wysunięty pod oczy — patrząc w dół widać pierś, brzuch, nogi i stopy
    const chest = new THREE.Group(); chest.position.set(0, 0.96, 0.1); chest.rotation.x = 0.24; B.add(chest);       // szczyt tułowia odchylony do tyłu, pod okiem jest opadająca pierś
    const torso = new THREE.Mesh(bumpy(new THREE.CylinderGeometry(0.13, 0.25, 0.68, 12, 4), 0.06, 2), SKIN); chest.add(torso);
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.175, 0.6, 10, 1, false, -1.0, 2.0), BELLY); belly.position.set(0, -0.02, -0.005); belly.rotation.y = Math.PI; belly.scale.set(1.05, 1, 1.16); chest.add(belly);
    for (let k = 0; k < 5; k++) { const y = -0.22 + k * 0.11, r = 0.17 - k * 0.012; const rb = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 4, 12, 1.6).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 0.8), BELLY); rb.position.set(0, y, 0.005); rb.scale.set(1.05, 1, 1.16); chest.add(rb); }
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.26, 10), SKIN); neck.position.set(0, 1.38, 0.22); neck.rotation.x = -0.3; B.add(neck);
    for (const sd of [-1, 1]) { const sh = new THREE.Mesh(bumpy(new THREE.SphereGeometry(0.085, 10, 7), 0.08, sd + 13), SKIN); sh.position.set(sd * 0.19, 1.24, 0.1); sh.scale.set(1, 0.9, 1.1); B.add(sh); }
    const hips = new THREE.Mesh(bumpy(new THREE.SphereGeometry(0.25, 12, 8), 0.06, 4), SKIN); hips.position.set(0, 0.72, 0.12); hips.scale.set(1.08, 0.8, 1); B.add(hips);
    // nogi
    this.legs = [-1, 1].map((sd) => {
      const thigh = new THREE.Mesh(bumpy(new THREE.CylinderGeometry(0.12, 0.16, 0.4, 10), 0.06, sd + 5), SKIN); B.add(thigh);
      const shin = new THREE.Mesh(bumpy(new THREE.CylinderGeometry(0.1, 0.125, 0.4, 10), 0.05, sd + 7), SKIN); B.add(shin);
      const foot = new THREE.Group(); B.add(foot);
      foot.add(new THREE.Mesh(bumpy(new THREE.BoxGeometry(0.22, 0.09, 0.3, 2, 1, 2), 0.1, sd), SKIN2).translateY(0.045));
      for (let k = 0; k < 3; k++) foot.add(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 5).rotateX(-Math.PI / 2).translate(-0.065 + k * 0.065, 0.025, -0.18), CLAW));
      return { sd, thigh, shin, foot, phase: sd > 0 ? Math.PI : 0, plant: new THREE.Vector3(), down: true };
    });
    // płyty grzbietowe (świecą przy ziejeniu)
    this.plateMat = new THREE.MeshLambertMaterial({ color: C.plate, emissive: 0x000000, flatShading: true });
    for (let k = 0; k < 9; k++) {
      const s = 0.2 - Math.abs(k - 3) * 0.02 - Math.max(0, k - 4) * 0.012, pl = new THREE.Mesh(plateShape(s), this.plateMat);
      pl.position.set(0, 1.42 - k * 0.09, 0.3 + k * 0.02 + Math.max(0, k - 4) * 0.02);
      pl.rotation.set(-0.9 + k * 0.05, Math.PI / 2, 0); pl.rotateX(0); B.add(pl);
    }
    // ogon: łańcuch węzłów w świecie (bezwładność przy skrętach i krokach)
    this.TN = 11;
    this.tailMeshes = []; this.tailW = []; this.tailP = [];
    for (let k = 0; k < this.TN; k++) {
      const r0 = 0.15 * (1 - k / this.TN) + 0.02, r1 = 0.15 * (1 - (k + 1) / this.TN) + 0.02;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 9).translate(0, 0.5, 0), SKIN); rig.add(m); this.tailMeshes.push(m);
      if (k % 2 === 0 && k < this.TN - 1) { const pl = new THREE.Mesh(plateShape(0.09 * (1 - k / this.TN) + 0.03), this.plateMat); m.add(pl); pl.position.set(0, 0.5, 0); pl.userData.tail = true; m.userData.plate = pl; }
      this.tailW.push(new THREE.Vector3()); this.tailP.push(new THREE.Vector3());
    }
    this.segLen = 0.15;
    // ramiona i dłonie
    this.arms = [-1, 1].map((sd) => {
      const up = new THREE.Mesh(bumpy(new THREE.CylinderGeometry(0.055, 0.07, 1, 10).translate(0, 0.5, 0), 0.08, sd + 9), SKIN);
      const lo = new THREE.Mesh(bumpy(new THREE.CylinderGeometry(0.045, 0.058, 1, 10).translate(0, 0.5, 0), 0.08, sd + 11), SKIN);
      const el = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), SKIN2);
      rig.add(up, lo, el); return { up, lo, el };
    });
    this.hands = [-1, 1].map((sd) => { const h = clawHand(sd); h.scale.setScalar(1.55); rig.add(h); return h; });
    // głowa (tylko potwory SI): czaszka, pysk, żuchwa, oczy, zęby
    if (opts.head) {
      const H = this.head = new THREE.Group(); H.position.set(0, 1.5, 0.08); B.add(H);
      const skull = new THREE.Mesh(bumpy(new THREE.SphereGeometry(0.13, 12, 8), 0.07, 21), SKIN); skull.scale.set(1, 0.85, 1.15); skull.position.set(0, 0.1, -0.02); H.add(skull);
      const snout = new THREE.Mesh(bumpy(new THREE.BoxGeometry(0.15, 0.09, 0.2, 2, 1, 2), 0.08, 22), SKIN); snout.position.set(0, 0.08, -0.17); H.add(snout);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.07), SKIN2); brow.position.set(0, 0.15, -0.1); brow.rotation.x = 0.25; H.add(brow);
      this.jaw = new THREE.Group(); this.jaw.position.set(0, 0.03, -0.04); H.add(this.jaw);
      const jm = new THREE.Mesh(bumpy(new THREE.BoxGeometry(0.13, 0.05, 0.2, 2, 1, 2), 0.08, 23), SKIN2); jm.position.set(0, -0.02, -0.11); this.jaw.add(jm);
      const toothM = CLAW;
      for (let k = 0; k < 6; k++) { const x = (k % 3 - 1) * 0.04, z = -0.15 - (k > 2 ? 0.05 : 0); const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.03, 4), toothM); t1.position.set(x, 0.02, z); t1.rotation.x = Math.PI; H.add(t1); const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.025, 4), toothM); t2.position.set(x, 0.01, z + 0.06); this.jaw.add(t2); }
      const eyeM = new THREE.MeshBasicMaterial({ color: C.eye, toneMapped: false });
      for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeM); e.position.set(sd * 0.07, 0.13, -0.12); H.add(e); }
      // płyty na karku
      for (let k = 0; k < 3; k++) { const pl = new THREE.Mesh(plateShape(0.1 + k * 0.03), this.plateMat); pl.position.set(0, 0.16 - k * 0.06, 0.1 + k * 0.04); pl.rotation.set(-0.9, Math.PI / 2, 0); H.add(pl); }
      this.headPitch = 0; this.jawOpen = 0;
    }
    // ziejący promień
    const bg = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
    this.beamOuter = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: C.beam, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    this.beamCore = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: C.core, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    this.beamOuter.visible = this.beamCore.visible = false; scene.add(this.beamOuter, this.beamCore);
    // światło promienia tylko u gracza (każde światło punktowe kosztuje na goglach)
    if (opts.light !== false) { this.beamLight = new THREE.PointLight(C.beam, 0, 400, 1.2); scene.add(this.beamLight); }
    else this.beamLight = { intensity: 0, position: new THREE.Vector3() };
    this.cadence = 1;
    this.yaw = 0; this.walkT = 0; this.onStep = null; this.glow = 0; this.inited = false; this.bodyScale = 1; this.visible = true;
  }
  // błysk skóry po trafieniu (0..1)
  setFlash(v) {
    v = Math.max(0, Math.min(1, v)); if (Math.abs(v - this.flash) < 0.01) return; this.flash = v;
    for (const m of this.skinMats) m.emissive.setRGB(0.4 * v, 0.05 * v, 0.02 * v);
  }
  setVisible(v) {
    this.visible = v;
    this.body.visible = v; for (const m of this.tailMeshes) m.visible = v; for (const a of this.arms) a.up.visible = a.lo.visible = a.el.visible = v; for (const h of this.hands) h.visible = v;
    if (!v) this.setBeam(false);
  }
  // head: pozycja głowy w rig-u; yaw: kierunek tułowia; speed: prędkość chodu (m/s świata)
  // bodyScale: wysokość ciała dopasowana do wysokości głowy (gracz siedzący / stojący)
  update(dt, head, yaw, speed, handsL, S, bodyScale = 1) {
    const B = this.body;
    this.yaw = yaw;
    this.bodyScale += (bodyScale - this.bodyScale) * Math.min(1, dt * 2);
    B.position.set(head.x, 0, head.z); B.rotation.y = yaw; B.scale.setScalar(this.bodyScale);
    if (this.head) { this.head.rotation.x = this.headPitch; this.jaw.rotation.x = this.jawOpen * 0.55; }
    B.updateMatrix();
    // nogi: krok, gdy idzie (pozycje stóp w rig-u)
    const moving = speed > 0.5;
    this.walkT += dt * (moving ? 1.6 + speed / S * 3 : 0) * this.cadence;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const L of this.legs) {
      const ph = this.walkT * Math.PI + L.phase, sw = moving ? Math.sin(ph) : 0, lift = moving ? Math.max(0, Math.cos(ph)) * 0.09 : 0;
      const base = new THREE.Vector3(head.x, 0, head.z).addScaledVector(right, L.sd * 0.17 * this.bodyScale).addScaledVector(fwd, (0.08 + sw * 0.2) * this.bodyScale);
      base.y = lift;
      const down = lift < 0.005;
      if (down && !L.down && this.onStep) this.onStep(base.clone(), L.sd);
      L.down = down;
      L.foot.position.copy(base).applyMatrix4(B.matrix.clone().invert()); L.foot.rotation.y = 0;
      const hip = new THREE.Vector3(L.sd * 0.14, 0.76, 0.12), ankle = L.foot.position.clone().add(new THREE.Vector3(0, 0.07, 0.03));
      const knee = hip.clone().lerp(ankle, 0.5).add(new THREE.Vector3(0, 0.02, -0.12));
      const seg = (m, a, b) => { m.position.copy(a).lerp(b, 0.5); m.scale.set(1, a.distanceTo(b) / 0.4, 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); };
      seg(L.thigh, hip, knee); seg(L.shin, knee, ankle);
      L.world = this.rig.localToWorld(base.clone());
    }
    // ogon (świat): węzeł 0 przyczepiony z tyłu bioder, dalej łańcuch z bezwładnością i kołysaniem
    const rootL = new THREE.Vector3(0, 0.64, 0.34).applyMatrix4(B.matrix), root = this.rig.localToWorld(rootL.clone());
    const back = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + (this.rigYaw ?? this.rig.rotation.y));
    const segW = this.segLen * S;
    if (!this.inited) { for (let k = 0; k < this.TN; k++) { this.tailW[k].copy(root).addScaledVector(back, segW * k); this.tailW[k].y = Math.max(0.5 * S * 0.1, root.y - k * segW * 0.12); this.tailP[k].copy(this.tailW[k]); } this.inited = true; }
    const sway = Math.sin(performance.now() * 0.0012) * 0.25 + (this.swing || 0);
    this.tailVel = this.tailVel || this.tailW.map(() => new THREE.Vector3());
    let prev = root;
    for (let k = 0; k < this.TN; k++) {
      const p = this.tailW[k], old = this.tailP[k].copy(p);
      // cel: przedłużenie poprzedniego segmentu ku tyłowi, opadające ku ziemi
      const dirK = back.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sway * (k / this.TN));
      const want = prev.clone().addScaledVector(dirK, segW); want.y = Math.max(prev.y - segW * 0.25, 0.03 * S);
      p.lerp(want, Math.min(1, dt * (5.5 - k * 0.32)));
      const d = p.clone().sub(prev); d.setLength(segW); p.copy(prev).add(d);
      if (p.y < 0.025 * S) p.y = 0.025 * S;
      this.tailVel[k].copy(p).sub(old).divideScalar(Math.max(dt, 1e-3));
      const m = this.tailMeshes[k], a = this.rig.worldToLocal(prev.clone()), b = this.rig.worldToLocal(p.clone());
      m.position.copy(a); m.scale.set(1, a.distanceTo(b), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      if (m.userData.plate) m.userData.plate.scale.set(1, 1 / Math.max(0.01, m.scale.y), 1);
      prev = p;
    }
    // ramiona: od barku do nadgarstka
    for (let i = 0; i < 2; i++) {
      const sd = i === 0 ? -1 : 1, sh = new THREE.Vector3(sd * 0.21, 1.31, 0.03).applyMatrix4(B.matrix);
      const h = handsL[i];
      const wr = h.pos.clone().add(new THREE.Vector3(0, 0, 0.06).applyQuaternion(h.q));
      // łokieć: dwa odcinki po 0,3 m, staw odchylony w dół i na zewnątrz
      const A = this.arms[i], d = sh.distanceTo(wr), L1 = 0.3, mid = sh.clone().lerp(wr, 0.5);
      const bend = Math.sqrt(Math.max(0, L1 * L1 - (d / 2) ** 2));
      const axis = wr.clone().sub(sh).normalize(), pole = new THREE.Vector3(sd * 0.5, -1, 0.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      pole.sub(axis.clone().multiplyScalar(pole.dot(axis))).normalize();
      const elbow = mid.addScaledVector(pole, bend);
      const seg = (m, a, b) => { m.position.copy(a); m.scale.set(1, a.distanceTo(b), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); };
      seg(A.up, sh, elbow); seg(A.lo, elbow, wr); A.el.position.copy(elbow);
      this.hands[i].position.copy(h.pos); this.hands[i].quaternion.copy(h.q);
    }
    const g = this.colors.glow; this.plateMat.emissive.setRGB(g[0] * this.glow, g[1] * this.glow, g[2] * this.glow);
  }
  // kule kolizyjne (świat): ogon
  tailColliders(S) {
    const out = [];
    for (let k = 2; k < this.TN; k++) out.push({ p: this.tailW[k], r: (0.12 * (1 - k / this.TN) + 0.04) * S, v: this.tailVel ? this.tailVel[k] : new THREE.Vector3(), kind: 'tail', key: 'tail' + k });
    return out;
  }
  setBeam(on, from, to, S, t) {
    this.beamOn = on;
    this.beamOuter.visible = this.beamCore.visible = on; this.beamLight.intensity = on ? 3e4 : 0;
    if (!on) return;
    const d = to.clone().sub(from), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const fl = 1 + Math.sin(t * 60) * 0.12 + Math.sin(t * 23) * 0.08;
    for (const [m, r] of [[this.beamOuter, 0.035 * S * fl], [this.beamCore, 0.014 * S * fl]]) { m.position.copy(from); m.quaternion.copy(q); m.scale.set(r, L, r); }
    this.beamLight.position.copy(to).addScaledVector(d, -6);
  }
}
