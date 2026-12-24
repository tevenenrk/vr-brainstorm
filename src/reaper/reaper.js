import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { zrobKose, Smuga } from './kosa.js';
import { uszum, Czastki, PRZED } from './szum.js';

// Kostucha: czarna szata z kapturem, czaszka, kościste dłonie, kosa.
// Oś przodu: +Z. Kosa obraca się wokół dłoni (pivot) — pozy: niesienie, zamach, cięcie.
const ROBE = new THREE.MeshStandardMaterial({ color: 0x0d0d11, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
const ROBE_IN = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.BackSide });
const BONE = new THREE.MeshStandardMaterial({ color: 0xd8cfb6, roughness: 0.75 });
const HOLE = new THREE.MeshBasicMaterial({ color: 0x000000 });
const EYE = new THREE.MeshBasicMaterial({ color: 0xff3b1c, toneMapped: false });
const Y = new THREE.Vector3(0, 1, 0);

export const POSES = {
  carry: { px: -0.3, py: 1.02, pz: 0.16, pitch: 0.1, yaw: -Math.PI / 2, lh: 0 },
  windup: { px: -0.42, py: 1.78, pz: 0.08, pitch: Math.PI / 2 - 0.5, yaw: -2.3, lh: 1 },
};
export const SWING = { px: -0.1, pz: 0.4 };
export const MODEL_SCALE = 1.15;       // model 1,7 m → ok. 1,95 m
export function loadModel(url) { return new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej)); }
const GRIP2 = 0.3;                     // druga dłoń na drzewcu (m od pivotu)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
// obrót kości tak, by kierunek (kość → childWorld) wskazywał desiredWorld; k = ułamek obrotu
function aimBone(bone, childWorld, desiredWorld, k = 1, maxAng = Math.PI) {
  bone.getWorldPosition(_a);
  const from = _b.subVectors(childWorld, _a).normalize(), to = _c.subVectors(desiredWorld, _a).normalize();
  _q.setFromUnitVectors(from, to);
  const ang = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
  const f = Math.min(k, ang > 1e-5 ? maxAng / ang : 1);
  if (f < 1) _q.slerp(_q3.identity(), 1 - f);
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(_q);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q2));
  bone.updateMatrixWorld(true);
}
// IK dwóch kości (ramię–przedramię) z biegunem łokcia
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3(), _E = new THREE.Vector3();
function solveArm(upper, lower, hand, target, pole) {
  const A = upper.getWorldPosition(_A), B = lower.getWorldPosition(_B), C = hand.getWorldPosition(_C), l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = _D.subVectors(target, A), dist = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3); d.normalize();
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pd = _P.subVectors(pole, A); pd.addScaledVector(d, -pd.dot(d)); if (pd.lengthSq() < 1e-6) pd.set(0, -1, 0); pd.normalize();
  aimBone(upper, B, _E.copy(A).addScaledVector(d, x).addScaledVector(pd, h)); aimBone(lower, hand.getWorldPosition(_C), _E.copy(A).addScaledVector(d, dist));
}
export const lerpPose = (a, b, t) => { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; };

function robeGeo() {
  const prof = [[0.48, 0.02], [0.44, 0.25], [0.38, 0.6], [0.32, 1.0], [0.28, 1.28], [0.31, 1.44], [0.27, 1.55], [0.16, 1.63], [0.07, 1.67]].map(([r, y]) => new THREE.Vector2(r, y));
  const seg = 30, g = new THREE.LatheGeometry(prof, seg);
  const a = g.attributes.position, np = prof.length;
  const jag = Array.from({ length: seg }, () => [Math.random() * 0.16, 1 + Math.random() * 0.08]);
  for (let s = 0; s <= seg; s++) {
    const i = s * np, [dy, dr] = jag[s % seg];
    a.setY(i, a.getY(i) + dy); a.setX(i, a.getX(i) * dr); a.setZ(i, a.getZ(i) * dr);
    a.setY(i + 1, a.getY(i + 1) + dy * 0.4);
  }
  g.scale(1, 1, 0.82);
  g.computeVertexNormals();
  return g;
}
function handGeo() {
  const parts = [new THREE.BoxGeometry(0.06, 0.085, 0.032).translate(0, 0.04, 0)];
  for (let k = 0; k < 4; k++) parts.push(new THREE.BoxGeometry(0.011, 0.07, 0.012).rotateX(0.9).translate(-0.022 + k * 0.015, 0.1, 0.022));
  parts.push(new THREE.BoxGeometry(0.012, 0.05, 0.012).rotateZ(0.6).translate(0.04, 0.05, 0.01));
  return parts;
}

export class Reaper {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const robe = new THREE.Mesh(robeGeo(), ROBE);
    robe.castShadow = true;
    this.robe = robe;
    this.body.add(robe);
    // kaptur + czaszka (obraca się, patrząc na gracza)
    this.head = new THREE.Group();
    this.head.position.set(0, 1.64, 0);
    this.body.add(this.head);
    const gap = 1.25;
    const hoodG = new THREE.SphereGeometry(0.2, 22, 14, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0, Math.PI * 0.8);
    const hood = new THREE.Mesh(hoodG, ROBE);
    hood.scale.set(1, 1.15, 1.2); hood.position.set(0, 0.17, -0.01);
    const hoodIn = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 10), ROBE_IN);
    hoodIn.scale.set(1, 1.12, 1.15); hoodIn.position.copy(hood.position);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 10).rotateX(-2.2).translate(0, 0.27, -0.2), ROBE);
    this.head.add(hood, hoodIn, peak);
    const skull = new THREE.Group();
    skull.position.set(0, 0.14, 0.055);
    const cran = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), BONE); cran.scale.set(0.9, 1.04, 1.02);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.08).translate(0, -0.082, 0.032), BONE);
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.07).translate(0, -0.03, 0.04), BONE);
    skull.add(cran, jaw, cheek);
    for (const s of [-1, 1]) {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8), HOLE); sock.position.set(s * 0.036, 0.008, 0.077); sock.scale.set(1, 0.85, 0.6);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), EYE); eye.position.set(s * 0.036, 0.006, 0.093);
      skull.add(sock, eye);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.03, 3).rotateX(Math.PI).translate(0, -0.035, 0.093), HOLE);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.004, 0.01).translate(0, -0.072, 0.079), HOLE);
    for (let k = -2; k <= 2; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.012, 0.006), HOLE); t.position.set(k * 0.013, -0.072, 0.08); skull.add(t); }
    skull.add(nose, mouth);
    this.head.add(skull);
    this.eyes = EYE;
    // rękawy i dłonie (dzieci root, liczone co klatkę)
    const sleeveG = new THREE.CylinderGeometry(0.11, 0.07, 1, 12, 1, true).translate(0, 0.5, 0);
    this.sleeves = [new THREE.Mesh(sleeveG, ROBE), new THREE.Mesh(sleeveG, ROBE)];
    this.hands = [0, 1].map(() => { const g = new THREE.Group(); for (const p of handGeo()) g.add(new THREE.Mesh(p, BONE)); return g; });
    this.root.add(...this.sleeves, ...this.hands);
    // kosa
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    const k = zrobKose(); this.pivot.add(k.g); this.blade = k.ostrze; this.metale = k.metale; this.smuga = new Smuga();
    for (const m of this.sleeves) m.castShadow = true;
    // czarny dym ciągnący się za szatą i cień pod stopami
    this.dym = new Czastki(150, 12); this.dymAcc = 0; this.dymi = 0; this.zar = { value: 0 }; this.czas = { value: 0 }; this.ped = { value: new THREE.Vector3() };
    this.cien = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2).translate(0, 0.012, 0), new THREE.ShaderMaterial({ ...PRZED, vertexShader: 'varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; void main(){ float r = length(v) * 2.0; gl_FragColor = vec4(0.0, 0.0, 0.0, 0.62 * pow(max(0.0, 1.0 - r), 1.6)); }' })); this.cien.renderOrder = 2; this.root.add(this.cien);
    // stan animacji
    this.pose = { ...POSES.carry };
    this.walk = 0; this.twist = 0; this.lookAt = null; this.breath = 0;
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
  }

  // punkt na kosie (lokalny) w układzie root
  scytheLocal(x, y, z, out) { return out.set(x, y, z).applyQuaternion(this.pivot.quaternion).add(this.pivot.position); }
  bladeTipWorld(out = new THREE.Vector3()) { this.scytheLocal(0.95, 1.2, 0, out); return this.root.localToWorld(out); }

  // podmiana na model GLB (szkielet Mixamo); wszystkie ruchy są liczone tutaj, bez gotowych nagrań
  useModel(gltf) {
    const m = gltf.scene;
    m.scale.setScalar(MODEL_SCALE);
    this.root.updateMatrixWorld(true); const kop = this.root.matrixWorld.clone().invert();
    this.root.add(m);
    this.model = m;
    this.body.visible = false;
    for (const o of [...this.sleeves, ...this.hands]) o.visible = false;
    const B = {}, uni = uszum({ czas: this.czas, zarS: this.zar, ped: this.ped });
    m.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = true; const mt = o.material; mt.side = THREE.DoubleSide; mt.shadowSide = THREE.DoubleSide;
        // szata: dół faluje i zostaje w tyle za ruchem, wnętrze kaptura i rękawów jest czarne, a brzegi po przejściu przez ogień się żarzą
        mt.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, uni);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float czas; uniform vec3 ped; varying vec3 vSp;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
            { vSp = position; float dol = smoothstep(0.95, 0.05, position.y) * smoothstep(0.02, 0.16, length(position.xz)); vec2 q = position.xz * 7.0; float f = sin(czas * 1.7 + position.y * 6.0 + q.x) * 0.6 + sin(czas * 2.9 - position.y * 9.0 + q.y * 1.3) * 0.4; transformed += objectNormal * f * 0.016 * dol; transformed -= ped * dol * dol * (0.75 + 0.25 * f); }`);
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D szum; uniform float czas, zarS; varying vec3 vSp;').replace('#include <opaque_fragment>', `if (!gl_FrontFacing) outgoingLight *= 0.10;
            if (zarS > 0.003) { float n = texture2D(szum, vec2(atan(vSp.z, vSp.x) * 0.5, vSp.y * 1.4)).r, k = texture2D(szum, vSp.xy * 1.7 + vSp.z).g, pr = zarS * (1.15 - vSp.y * 1.15); outgoingLight += vec3(1.0, 0.24, 0.03) * smoothstep(0.66, 1.0, n * 0.72 + pr * 0.55) * (0.25 + 1.6 * (1.0 - smoothstep(0.0, 0.22, k))) * (0.7 + 0.3 * sin(czas * 5.0 + n * 20.0)); }
            #include <opaque_fragment>`);
        }; mt.customProgramCacheKey = () => 'kostucha'; mt.needsUpdate = true;
      }
      if (o.isBone || o.name === 'headfront') B[o.name.replace('mixamorig', '')] = o;
    });
    this.B = B;
    this.root.updateMatrixWorld(true);
    // świecące oczy (żar) w oczodołach: zasłania je pokój, ale nie własna twarz (oczodoły są głębokie)
    const glow = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.1, 'rgba(255,190,90,1)'); g.addColorStop(0.26, 'rgba(255,90,20,0.55)'); g.addColorStop(0.55, 'rgba(255,40,0,0.14)'); g.addColorStop(1, 'rgba(255,30,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    this.eyeSprites = [];
    for (const sx of [-1, 1]) {
      const w = m.localToWorld(new THREE.Vector3(sx * 0.036 + 0.002, 1.503, 0.15));
      const e = new THREE.Group(); e.position.copy(B.Head.worldToLocal(w)); e.position.z += 0.02; B.Head.add(e);
      const mt = new THREE.SpriteMaterial({ map: glow, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true });
      mt.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '{ vec4 bl = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.13, 0.0)); gl_Position.z = bl.z / bl.w * gl_Position.w; }\n#include <logdepthbuf_vertex>'); };
      const sp = new THREE.Sprite(mt); sp.renderOrder = 30; e.add(sp); this.eyeSprites.push(sp); sp.userData.s = sx;
    }
    this.popraw(m);
    // poza spoczynkowa kości i ułożenie stóp
    this.spocz = Object.values(B).filter((o) => o.isBone).map((o) => [o, o.quaternion.clone()]);
    this.nogi = ['Left', 'Right'].map((n) => { const f = B[n + 'Foot'], p = f.getWorldPosition(new THREE.Vector3()).applyMatrix4(kop), q = f.getWorldQuaternion(new THREE.Quaternion()).premultiply(this.root.getWorldQuaternion(new THREE.Quaternion()).invert()); return { u: B[n + 'UpLeg'], l: B[n + 'Leg'], f, p, q }; });
    this.ww = 0; this.vz = 0;
  }
  // Luźna szata była w modelu przyklejona na sztywno do dłoni i przy zamachu sterczała jak deska.
  // Tkanina dalej od ręki idzie więc z tułowiem, a rękaw przy ręce — z ręką.
  popraw(m) {
    const B = this.B, v = new THREE.Vector3(), q = new THREE.Vector3(), S = (a, b) => [B[a].getWorldPosition(new THREE.Vector3()), B[b].getWorldPosition(new THREE.Vector3())], odc = (p, [a, b]) => { const d = q.subVectors(b, a), t = THREE.MathUtils.clamp(((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / d.lengthSq(), 0, 1); return Math.hypot(p.x - a.x - d.x * t, p.y - a.y - d.y * t, p.z - a.z - d.z * t); };
    m.traverse((o) => {
      if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position, SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight, K = o.skeleton.bones, nr = (n) => K.indexOf(B[n]), hip = nr('Hips'), pas = nr('Spine'), pie = nr('Spine2');
      const str = K.map((b) => { let x = b; while (x && x !== m) { if (x === B.LeftArm) return 0; if (x === B.RightArm) return 1; x = x.parent; } return -1; }), kon = [0, 1].map((k) => { const s = k ? 'Right' : 'Left'; return [S(s + 'Arm', s + 'ForeArm'), S(s + 'ForeArm', s + 'Hand'), S(s + 'Hand', s + 'HandMiddle3')]; });
      const nog = new Map(); for (const s of ['Left', 'Right']) { const g = S(s + 'Leg', s + 'Foot'), st = S(s + 'Foot', s + 'Toe_End'), gol = nr(s + 'Leg'); for (const [n, f] of [['UpLeg', 0], ['Leg', 0], ['Foot', 1], ['ToeBase', 1], ['Toe_End', 1]]) nog.set(nr(s + n), { g: n === 'UpLeg' ? S(s + 'UpLeg', s + 'Leg') : g, s: st, gol, stopa: f }); for (const n of s === 'Left' ? ['Bone_013', 'Bone_012'] : ['Bone_008', 'Bone_007']) nog.set(nr(n), { g, s: st, gol, stopa: 0 }); }
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); let zab = 0; const y = v.y / MODEL_SCALE;
        for (let j = 0; j < 4; j++) { const b = SI.getComponent(i, j), w = SW.getComponent(i, j), s = str[b]; if (s < 0 || !w) continue; const [g, p, d] = kon[s], od = Math.min(odc(v, g), odc(v, p), odc(v, d)), k = THREE.MathUtils.smoothstep(od, 0.075, 0.19); zab += w * k; SW.setComponent(i, j, w * (1 - k)); }
        // tkanina przyklejona do stóp idzie z goleniem, a dalej od nogi — częściowo z biodrami
        for (let j = 0; j < 4; j++) { const b = SI.getComponent(i, j), w = SW.getComponent(i, j), q2 = nog.get(b); if (!q2 || !w) continue; const od = Math.min(odc(v, q2.g), odc(v, q2.s)), k = THREE.MathUtils.smoothstep(od, 0.06, 0.13); if (q2.stopa) SI.setComponent(i, j, k > 0.5 ? q2.gol : b); else { const u = w * THREE.MathUtils.smoothstep(od, 0.08, 0.2) * 0.55; zab += u; SW.setComponent(i, j, w - u); } }
        if (zab < 0.004) continue; const cel = y < 0.95 ? hip : y < 1.12 ? pas : pie; let slot = -1, mn = 9; for (let j = 0; j < 4; j++) { if (SI.getComponent(i, j) === cel) { slot = j; break; } const w = SW.getComponent(i, j); if (w < mn) { mn = w; slot = j; } }
        if (SI.getComponent(i, slot) === cel) SW.setComponent(i, slot, SW.getComponent(i, slot) + zab); else { SI.setComponent(i, slot, cel); SW.setComponent(i, slot, zab); } let sum = 0; for (let j = 0; j < 4; j++) sum += SW.getComponent(i, j); for (let j = 0; j < 4; j++) SW.setComponent(i, j, SW.getComponent(i, j) / sum);
      }
      SI.needsUpdate = SW.needsUpdate = true;
    });
  }
  // obrót kości wokół osi podanej w układzie postaci
  obroc(b, ax, ay, az, kat) { if (Math.abs(kat) < 1e-4 || !b) return; _d.set(ax, ay, az).applyQuaternion(this.root.quaternion); _q.setFromAxisAngle(_d, kat); b.getWorldQuaternion(_q2).premultiply(_q); b.parent.getWorldQuaternion(_q3).invert(); b.quaternion.copy(_q3.multiply(_q2)); b.updateMatrixWorld(true); }
  updateModel(dt, moving) {
    const B = this.B, T = this._t ??= Array.from({ length: 6 }, () => new THREE.Vector3()), br = this.breath;
    this.ww += ((moving ? 1 : 0) - this.ww) * Math.min(1, dt * 3.2); const ww = this.ww;
    for (const [o, q] of this.spocz) o.quaternion.copy(q);
    // chód: stopy stoją w miejscu na podłodze, a ciało przechodzi nad nimi; lewa noga lekko powłóczy
    const cyk = this.walk / (Math.PI * 2), KROK = 1, FS = 0.6, fala = Math.sin(this.walk), odd = Math.sin(br * 1.25);
    this.model.position.set(fala * 0.03 * ww, (-0.022 - 0.014 * Math.cos(this.walk * 2)) * ww - 0.01 + odd * 0.004, 0);
    this.root.updateMatrixWorld(true);
    this.obroc(B.Hips, 0, 1, 0, -Math.cos(this.walk) * 0.1 * ww);
    this.obroc(B.Spine, 1, 0, 0, 0.07 + 0.06 * ww + (this.zgarb || 0)); this.obroc(B.Spine1, 0, 1, 0, this.twist + Math.cos(this.walk) * 0.15 * ww); this.obroc(B.Spine2, 1, 0, 0, 0.05 + odd * 0.022); this.obroc(B.Spine2, 0, 0, 1, -fala * 0.035 * ww);
    this.nogi.forEach((n, k) => {
      let c = cyk + k * 0.5; c -= Math.floor(c); let z, y = 0, p = 0; const zas = KROK * FS;
      if (c < FS) { const t = c / FS; z = zas * (0.5 - t); p = t < 0.12 ? -0.28 * (1 - t / 0.12) : t > 0.72 ? ((t - 0.72) / 0.28) ** 2 * 0.42 : 0; y = p > 0 ? p * 0.13 : -p * 0.02; }
      else { const t = (c - FS) / (1 - FS), e = t * t * (3 - 2 * t); z = zas * (e - 0.5); y = Math.sin(Math.PI * t) * (k ? 0.085 : 0.05) + (1 - t) ** 3 * 0.055; p = 0.42 * (1 - e) ** 2 - 0.28 * e * e; }
      const cel = this.root.localToWorld(T[0].set(n.p.x * (0.9 + 0.1 * (1 - ww)), n.p.y + y * ww, n.p.z + (z - 0.06) * ww + (k ? -0.05 : 0.06) * (1 - ww))), bieg = this.root.localToWorld(T[1].set(n.p.x * 1.3, 0.7, 2));
      solveArm(n.u, n.l, n.f, cel, bieg);
      _q.copy(this.root.quaternion); _q2.setFromAxisAngle(_d.set(1, 0, 0), p * ww); _q.multiply(_q2).multiply(n.q); n.f.parent.getWorldQuaternion(_q3).invert(); n.f.quaternion.copy(_q3.multiply(_q)); n.f.updateMatrixWorld(true);
    });
    // głowa: patrzy na gracza, z drobnym drganiem i przechyłem
    if (this.lookAt) aimBone(B.Head, B.headfront.getWorldPosition(T[0]), this.lookAt, 0.85, 0.95); else this.obroc(B.Head, 1, 0, 0, 0.25);
    this.przechyl = (this.przechyl || 0) + ((this.przechylC || 0) - (this.przechyl || 0)) * Math.min(1, dt * 1.8); this.obroc(B.Head, 0, 0, 1, this.przechyl + Math.sin(br * 0.63) * 0.03);
    // ręce: prawa na kosie, lewa zwisa, wskazuje gracza albo też chwyta drzewce
    const pr = this.root.localToWorld(T[1].set(-0.6, 0.9, -0.35)), pl = this.root.localToWorld(T[2].set(0.6, 0.9, -0.35)), piv = this.root.localToWorld(T[0].copy(this.pivot.position));
    solveArm(B.RightArm, B.RightForeArm, B.RightHand, piv, pr);
    const lh = this.pose.lh, ws = (this.wskaz || 0) * (1 - lh);
    if (ws < 0.99 && lh < 0.99) { this.obroc(B.LeftArm, 1, 0, 0, (Math.cos(this.walk) * 0.16 * ww + 0.02) * (1 - ws) * (1 - lh)); this.obroc(B.LeftForeArm, 1, 0, 0, (-0.24 + odd * 0.03) * (1 - ws) * (1 - lh)); }
    if (ws > 0.01 && this.lookAt) { const b = B.LeftArm.getWorldPosition(T[3]), c = T[4].copy(this.lookAt); c.y -= 0.12; c.sub(b).normalize().multiplyScalar(0.56).add(b); c.y += Math.sin(br * 2.1) * 0.012; const cur = B.LeftHand.getWorldPosition(T[5]).lerp(c, ws); solveArm(B.LeftArm, B.LeftForeArm, B.LeftHand, cur, pl); }
    if (lh > 0.01) { const grip = this.root.localToWorld(this.scytheLocal(0, GRIP2, 0, T[3])), cur = B.LeftHand.getWorldPosition(T[4]); solveArm(B.LeftArm, B.LeftForeArm, B.LeftHand, cur.lerp(grip, lh), pl); }
    // palce: prawa dłoń zaciśnięta na drzewcu; lewa luźna, wskazująca albo zaciśnięta
    for (const [st, z] of [['Right', 0.95], ['Left', Math.max(lh * 0.95, 0.22 * (1 - ws))]]) for (const p of ['Middle', 'Pinky']) for (let k = 1; k <= 3; k++) { const b = B[`${st}Hand${p}${k}`]; if (b) { _q.setFromAxisAngle(_d.set(1, 0, 0), (p === 'Pinky' && st === 'Left' ? Math.max(z, ws * 0.8) : z) * (k === 1 ? 0.8 : 0.95)); b.quaternion.multiply(_q); } }
    // żar w oczach: przygasa, gdy głowa się odwraca
    const fl = 0.86 + 0.14 * Math.sin(br * 23) * Math.sin(br * 7.3); let pat = 1, bok = 0;
    if (this.viewer) { const hp = B.Head.getWorldPosition(T[0]), hf = B.headfront.getWorldPosition(T[1]).sub(hp).normalize(), v = T[2].copy(this.viewer).sub(hp).normalize(); pat = hf.dot(v); bok = hf.z * v.x - hf.x * v.z; }
    for (const s of this.eyeSprites) { const o = THREE.MathUtils.smoothstep(pat - Math.max(0, -bok * s.userData.s) * 0.55, 0.18, 0.5) * (this.oczy ?? 1); s.scale.setScalar(0.062 * fl * (1 + 0.35 * (this.gniew || 0))); s.material.opacity = o; s.visible = o > 0.01; }
  }
  // dym przy szacie i opóźnienie tkaniny; dym: 0–1, tylko gdy kostucha jest już w pokoju
  updateSzata(dt, skala) {
    const p = this.root.position, L = this._ost ??= p.clone(), v = this._w.subVectors(p, L); L.copy(p); v.y = 0; const pr = dt > 0 ? v.length() / dt : 0;
    if (pr > 0.01 && pr < 3) v.transformDirection(this._m.copy(this.root.matrixWorld).invert()).multiplyScalar(pr * 0.09); else v.set(0, 0, 0); this.ped.value.lerp(v, Math.min(1, dt * 4));
    this.czas.value = this.breath % 600; this.zar.value = Math.max(0, this.zar.value - dt * 0.085);
    for (const m of this.metale) m.envMapIntensity = 0.9; this.blade.material.emissiveIntensity += ((this.gniew || 0) * (1.5 + 0.5 * Math.sin(this.breath * 9)) - this.blade.material.emissiveIntensity) * Math.min(1, dt * 3);
    if (this.dymi > 0.01 && this.root.visible) { this.dymAcc += dt * 30 * this.dymi; while (this.dymAcc >= 1) { this.dymAcc--; const a = Math.random() * 6.283, r = 0.1 + Math.random() * 0.3, wys = Math.random() < 0.72 ? 0.05 + Math.random() * 0.22 : 0.3 + Math.random() * 1.2; this.dym.dodaj({ x: p.x + Math.cos(a) * r, y: p.y + wys, z: p.z + Math.sin(a) * r, vx: Math.cos(a) * 0.12, vy: 0.02 + Math.random() * 0.05, vz: Math.sin(a) * 0.12, life: 1.6 + Math.random() * 2, s: 0.26 + Math.random() * 0.2, typ: 2, r: 0.012, g: 0.012, b: 0.018, a: 0.19, unos: 0.015, opor: 0.5, wzrost: 1.6, miota: 0.25 }); } }
    this.dym.update(dt, skala);
  }

  update(dt, moving, speed = 0.5) {
    this.breath += dt;
    if (this.model) {
      const p = this.pose;
      this.pivot.position.set(p.px, p.py, p.pz);
      this.pivot.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
      this.pivot.updateMatrix();
      this.root.updateMatrixWorld(true); this.updateModel(dt, moving);
      return;
    }
    const bob = moving ? Math.abs(Math.sin(this.walk)) * 0.035 : Math.sin(this.breath * 1.3) * 0.006;
    const sway = moving ? Math.sin(this.walk) * 0.035 : 0;
    this.body.position.y = bob;
    this.body.rotation.set(0, this.twist, sway, 'YXZ');
    this.robe.rotation.x = moving ? Math.sin(this.walk * 2) * 0.02 : 0;
    // głowa patrzy na cel (lokalnie)
    if (this.lookAt) {
      const t = this.root.worldToLocal(this._v.copy(this.lookAt));
      const hx = 0, hy = 1.64 + bob + 0.15, hz = 0;
      const yaw = THREE.MathUtils.clamp(Math.atan2(t.x - hx, t.z - hz) - this.twist, -1.1, 1.1);
      const pitch = THREE.MathUtils.clamp(Math.atan2(-(t.y - hy), Math.hypot(t.x - hx, t.z - hz)), -0.6, 0.7);
      this.head.rotation.x += (pitch - this.head.rotation.x) * Math.min(1, dt * 4);
      this.head.rotation.y += (yaw - this.head.rotation.y) * Math.min(1, dt * 4);
      this.head.rotation.order = 'YXZ';
    }
    // kosa
    const p = this.pose;
    const carryBob = p.lh < 0.5 ? bob : 0;
    this.pivot.position.set(p.px, p.py + carryBob, p.pz);
    this.pivot.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    this.pivot.updateMatrix();
    // ręce: prawa trzyma kosę w pivocie, lewa wisi albo chwyta drzewce
    const c = Math.cos(this.twist), sn = Math.sin(this.twist);
    const sh = (x) => new THREE.Vector3(x * c, 1.5 + bob, -x * sn);
    const right = this.pivot.position.clone();
    const hang = new THREE.Vector3(0.27 * c + 0.06 * sn, 0.9 + bob, -0.27 * sn + 0.06 * c);
    const grip = this.scytheLocal(0, GRIP2, 0, new THREE.Vector3());
    const left = hang.lerp(grip, p.lh);
    this.limb(0, sh(-0.24), right);
    this.limb(1, sh(0.24), left);
  }
  limb(k, from, to) {
    const d = this._w.subVectors(to, from), L = Math.max(0.22, d.length());
    const sl = this.sleeves[k];
    sl.position.copy(from);
    sl.quaternion.setFromUnitVectors(Y, d.clone().normalize());
    sl.scale.set(1, L - 0.04, 1);
    const h = this.hands[k];
    h.position.copy(from).addScaledVector(d.clone().normalize(), L - 0.07);
    h.quaternion.copy(sl.quaternion);
  }
}
