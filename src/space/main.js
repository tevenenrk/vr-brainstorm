import * as THREE from 'three';
import { CanvasPanel } from '../hud.js';
import { Backdrop } from './backdrop.js';
import { Battle, LASER_COL, SIDE_NAME } from './battle.js';
import { fighterAGeo, fighterBGeo, FIGHTER, HULL_MAT } from './models.js';
import { SpaceAudio } from './audio.js';

const V = () => new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));

// ---------- scena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000002);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.08, 16000);
camera.rotation.order = 'YXZ';
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const SUN = new THREE.Vector3(-0.55, 0.35, 0.75).normalize();
const sunL = new THREE.DirectionalLight(0xfff0dc, 2.6); sunL.position.copy(SUN).multiplyScalar(1000); scene.add(sunL);
scene.add(new THREE.HemisphereLight(0x6a80aa, 0x2a4a7a, 1.1));
const fill = new THREE.DirectionalLight(0x6a90d0, 0.9); fill.position.copy(SUN).multiplyScalar(-1000).add(new THREE.Vector3(0, -600, 0)); scene.add(fill);     // poświata od planety
const back = new Backdrop(scene, SUN);
const battle = new Battle(scene);
const audio = new SpaceAudio(camera, scene);

const state = { mode: 'observe', side: 0, slow: false, msg: '', msgT: 0, throttle: 0.6, target: null, lockT: 0, locked: false, view: 0, chase: null, hurt: 0, shake: 0, beepT: 0 };
function msg(t, d = 3) { state.msg = t; state.msgT = d; }

// ---------- kokpit (przestrzeń: oko pilota w (0,0,0), przód −Z) ----------
const cockpitRoot = new THREE.Group(); scene.add(cockpitRoot);
const STRUT = new THREE.MeshLambertMaterial({ color: 0x3a3e46 }), PANEL = new THREE.MeshLambertMaterial({ color: 0x24272e });
const cockpits = [0, 1].map((side) => {
  const g = new THREE.Group(); g.visible = false; cockpitRoot.add(g);
  const eye = FIGHTER[side].eye;
  const hull = new THREE.Mesh(side === 0 ? fighterAGeo(true) : fighterBGeo(true), HULL_MAT); hull.position.set(-eye[0], -eye[1], -eye[2]); g.add(hull);
  const bar = (a, b, r = 0.022) => { const A = V().fromArray(a), Bv = V().fromArray(b), L = A.distanceTo(Bv); const m = new THREE.Mesh(new THREE.BoxGeometry(r, r, L), STRUT); m.position.copy(A).lerp(Bv, 0.5); m.lookAt(Bv); g.add(m); };
  // rama owiewki
  for (const s of [-1, 1]) { bar([s * 0.42, -0.32, -0.75], [s * 0.24, 0.22, -0.82]); bar([s * 0.24, 0.22, -0.82], [s * 0.16, 0.3, 0.3]); bar([s * 0.46, -0.32, -0.75], [s * 0.48, -0.3, 0.4], 0.05); }
  bar([-0.24, 0.22, -0.82], [0.24, 0.22, -0.82]); bar([0, 0.3, -0.8], [0, 0.34, 0.3]);
  // szyba (lekko przyciemniona)
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: side === 0 ? 0x88aacc : 0x88cc99, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }));
  glass.scale.set(0.8, 0.6, 1.4); glass.position.set(0, -0.3, -0.2); g.add(glass);
  // deska rozdzielcza i konsole
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.32), PANEL); dash.position.set(0, -0.44, -0.62); dash.rotation.x = -0.25; g.add(dash);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.6), PANEL); c.position.set(s * 0.36, -0.56, -0.18); g.add(c); }
  // drążek (prawa) i przepustnica (lewa)
  const stick = new THREE.Group(); stick.position.set(0.2, -0.52, -0.3); g.add(stick);
  stick.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.18, 8).translate(0, 0.09, 0), STRUT));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.1, 10).translate(0, 0.2, 0), new THREE.MeshLambertMaterial({ color: 0x18191c })); stick.add(grip);
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false })); btn.position.set(0, 0.255, -0.01); stick.add(btn);
  const thr = new THREE.Group(); thr.position.set(-0.26, -0.5, -0.24); g.add(thr);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.24), STRUT); thr.add(rail);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.04).translate(0, 0.06, 0), new THREE.MeshLambertMaterial({ color: side === 0 ? 0xa83a2a : 0x3a8a3a })); thr.add(lever);
  return { g, stick, thr, lever, eye };
});
// ekran na desce (radar, osłony, cel)
class Dash extends CanvasPanel {
  constructor() { super(512, 320, 0.4); }
  draw(s) {
    const c = this.ctx, W = 512, H = 320;
    c.fillStyle = '#05080c'; c.fillRect(0, 0, W, H);
    // radar
    const R = 120, cx = 140, cy = 160;
    c.strokeStyle = '#1c4a3a'; c.lineWidth = 2; for (const r of [R, R * 0.66, R * 0.33]) { c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
    for (const b of s.blips) { c.fillStyle = b.col; const r = b.big ? 6 : b.target ? 4 : 2.6; c.beginPath(); c.arc(cx + b.x * R, cy + b.y * R, r, 0, 7); c.fill(); if (b.target) { c.strokeStyle = '#ffe040'; c.strokeRect(cx + b.x * R - 7, cy + b.y * R - 7, 14, 14); } }
    c.fillStyle = '#e0f0ff'; c.beginPath(); c.moveTo(cx, cy - 6); c.lineTo(cx - 4, cy + 4); c.lineTo(cx + 4, cy + 4); c.fill();
    // paski
    const bar = (y, v, col, label) => { c.fillStyle = '#18222c'; c.fillRect(290, y, 200, 18); c.fillStyle = col; c.fillRect(290, y, 200 * Math.max(0, v), 18); c.fillStyle = '#c8e0f0'; c.font = '16px monospace'; c.fillText(label, 290, y - 4); };
    bar(40, s.shield, '#4aa8ff', 'OSŁONY'); bar(88, s.hull, s.hull < 0.3 ? '#ff4a3a' : '#7ad06a', 'KADŁUB'); bar(136, s.thr, '#ffc04a', `CIĄG ${Math.round(s.speed)} m/s`);
    c.fillStyle = '#c8e0f0'; c.font = '17px monospace';
    c.fillText(`TORPEDY: ${s.torps}`, 290, 186);
    c.fillStyle = s.locked ? '#ff5040' : '#c8e0f0'; c.fillText(s.tgt, 290, 214);
    c.fillStyle = '#c8e0f0'; c.fillText(s.tgt2, 290, 238);
    c.fillStyle = '#8aa0b0'; c.fillText(`ZESTRZ.: ${s.kills}`, 290, 290);
    this.tex.needsUpdate = true;
  }
}
const dash = new Dash();
cockpitRoot.add(dash.mesh); dash.mesh.position.set(0, -0.33, -0.5); dash.mesh.rotation.x = -0.55;
dash.mesh.visible = false;

// znaczniki HUD w świecie (celownik, cel, wyprzedzenie)
function hudSprite(draw) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d'));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }));
  s.renderOrder = 9990; s.visible = false; scene.add(s); return s;
}
const reticle = hudSprite((c) => { c.strokeStyle = 'rgba(120,255,160,0.9)'; c.lineWidth = 4; c.beginPath(); c.arc(64, 64, 30, 0, 7); c.stroke(); for (const [a, b, d, e] of [[64, 4, 64, 26], [64, 102, 64, 124], [4, 64, 26, 64], [102, 64, 124, 64]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } c.fillStyle = 'rgba(120,255,160,0.9)'; c.fillRect(62, 62, 4, 4); });
const leadMark = hudSprite((c) => { c.strokeStyle = 'rgba(255,230,80,0.95)'; c.lineWidth = 5; c.beginPath(); c.moveTo(64, 24); c.lineTo(104, 64); c.lineTo(64, 104); c.lineTo(24, 64); c.closePath(); c.stroke(); });
const bracket = hudSprite((c) => { c.strokeStyle = 'rgba(255,80,60,0.95)'; c.lineWidth = 6; for (const [x, y, sx, sy] of [[8, 8, 1, 1], [120, 8, -1, 1], [8, 120, 1, -1], [120, 120, -1, -1]]) { c.beginPath(); c.moveTo(x, y + sy * 30); c.lineTo(x, y); c.lineTo(x + sx * 30, y); c.stroke(); } });
// czerwona winieta po trafieniu
const vignette = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 40, 128, 128, 128);
  g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(0.6, 'rgba(150,0,0,0.35)'); g.addColorStop(1, 'rgba(110,0,0,0.95)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 9999; m.position.set(0, 0, -0.12); camera.add(m); return m;
})();

// ---------- panele: nadgarstek, komunikaty, menu ----------
class Wrist extends CanvasPanel {
  constructor() { super(520, 300, 0.15); }
  draw(s) {
    const key = JSON.stringify(s); if (key === this.last) return; this.last = key;
    const c = this.ctx, W = this.canvas.width;
    this.background('rgba(110,150,255,0.6)');
    c.fillStyle = '#e8f0ff'; c.font = 'bold 30px system-ui'; c.textAlign = 'left'; c.fillText('BITWA NA ORBICIE', 24, 46);
    c.font = '24px system-ui';
    for (const [i, t] of s.rows.entries()) { c.fillStyle = t.col; c.fillText(t.text, 24, 92 + i * 34); }
    c.fillStyle = '#a8b8d0'; c.font = '18px system-ui'; s.hints.forEach((h, i) => c.fillText(h, 24, 234 + i * 26));
    this.tex.needsUpdate = true;
  }
}
class Banner extends CanvasPanel {
  constructor() { super(900, 130, 0.9); this.mesh.material.depthTest = false; this.mesh.renderOrder = 9995; }
  draw(text) {
    if (this.last === text) return; this.last = text;
    const c = this.ctx; c.clearRect(0, 0, 900, 130);
    if (text) { c.fillStyle = 'rgba(4,10,24,0.6)'; this.roundRect(10, 15, 880, 100, 24); c.fill(); c.fillStyle = '#e0ecff'; c.textAlign = 'center'; let fs = 40; c.font = `bold ${fs}px system-ui`; while (c.measureText(text).width > 840 && fs > 20) { fs -= 2; c.font = `bold ${fs}px system-ui`; } c.fillText(text, 450, 78); }
    this.tex.needsUpdate = true;
  }
}
class Menu extends CanvasPanel {
  constructor() { super(720, 700, 0.62); this.buttons = []; this.hover = -1; this.mesh.visible = false; this.mesh.material.depthTest = false; this.mesh.renderOrder = 9996; }
  hit(px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); }
  draw(o) {
    const key = JSON.stringify([o, this.hover]); if (key === this.last) return; this.last = key;
    const c = this.ctx; this.background('#5a7ac8'); this.buttons = [];
    const btn = (x, y, w, h, label, act, accent) => { const i = this.buttons.length; this.buttons.push({ x, y, w, h, act }); c.fillStyle = this.hover === i ? '#d8e4ff' : accent || '#1a2440'; this.roundRect(x, y, w, h, 12); c.fill(); c.fillStyle = this.hover === i ? '#0a1430' : '#eef3ff'; c.font = 'bold 25px system-ui'; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 9); c.textAlign = 'left'; };
    c.fillStyle = '#eef3ff'; c.font = 'bold 38px system-ui'; c.fillText('BITWA NA ORBICIE', 30, 56);
    let y = 80;
    btn(30, y, 320, 62, '✈ Pilotuj: Aurora', 'pilot:0', '#7a2a22'); btn(370, y, 320, 62, '✈ Pilotuj: Morok', 'pilot:1', '#2a5a2a'); y += 76;
    btn(30, y, 660, 58, o.mode === 'observe' ? '👁 Widz: zmień punkt widzenia' : '👁 Wyskocz — tryb widza', 'observe', '#2a3a6a'); y += 72;
    btn(30, y, 320, 58, `Krążowniki: ${o.n} na stronę`, 'cruisers', '#3a3a5a'); btn(370, y, 320, 58, o.slow ? 'Zwolnione: WŁ.' : 'Zwolnione: wył.', 'slow', '#4a3a2a'); y += 72;
    btn(30, y, 320, 58, 'Wyśrodkuj kokpit', 'center', '#3a4a3a'); btn(370, y, 320, 58, 'Restart bitwy', 'restart', '#5a2a2a'); y += 72;
    btn(30, y, 210, 54, 'Godzilla', 'mode:godzilla.html', '#2a3448'); btn(255, y, 210, 54, 'Okopy', 'mode:trench.html', '#2a3448'); btn(480, y, 210, 54, 'Artyleria', 'mode:index.html', '#2a3448'); y += 68;
    btn(30, y, 660, 54, 'Zamknij menu', 'close'); y += 76;
    c.font = '20px system-ui'; c.fillStyle = '#eef3ff';
    ['Kokpit: wyciągnij obie ręce — kierownica (wskaż kierunek, obróć = przechył).', 'Lewa gałka — przesuw w bok/góra-dół, prawa ↑↓ — ciąg (←→ przechył).', 'Prawy spust: lasery · lewy spust: torpeda (po namierzeniu) · A: następny cel.', 'Widz: lewa gałka — lot, prawa — obrót i góra/dół, spust — szybciej, A — widok.'].forEach((l, i) => c.fillText(l, 30, y + i * 28));
    this.tex.needsUpdate = true;
  }
}
const wrist = new Wrist(), banner = new Banner(), menu = new Menu();
camera.add(banner.mesh); banner.mesh.position.set(0, 0.24, -1.4);
scene.add(menu.mesh);
document.getElementById('hud').appendChild(wrist.canvas);

// ---------- kontrolery ----------
const hands = [0, 1].map((i) => {
  const c = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
  rig.add(c, grip);
  const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V().set(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff }));
  ray.scale.z = 2; ray.visible = false; c.add(ray);
  // prosta dłoń (rękawica)
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.1), new THREE.MeshLambertMaterial({ color: 0x3a3a40 })); grip.add(glove);
  const h = { i, c, grip, ray, source: null, hand: null, trigger: false, squeeze: false, prev: [], hold: null, q0: new THREE.Quaternion(), p0: V() };
  c.addEventListener('connected', (e) => { h.source = e.data; h.hand = e.data.handedness; if (h.hand === 'left') grip.add(wrist.mesh); });
  c.addEventListener('disconnected', () => { h.source = null; });
  c.addEventListener('selectstart', () => { audio.resume(); h.trigger = true; if (menu.mesh.visible && h.hand === 'right') { if (menu.hover >= 0) menuAction(menu.buttons[menu.hover].act); h.blockFire = true; return; } if (h.hand === 'left' && state.mode === 'pilot') fireTorpedo(); });
  c.addEventListener('selectend', () => { h.trigger = false; h.blockFire = false; });
  c.addEventListener('squeezestart', () => { audio.resume(); h.squeeze = true; grabControl(h); });
  c.addEventListener('squeezeend', () => { h.squeeze = false; h.hold = null; });
  return h;
});
wrist.mesh.position.set(0, 0.03, 0.1); wrist.mesh.rotation.x = -1.1;
function pulse(h, v, ms) { const a = h.source?.gamepad?.hapticActuators?.[0]; if (a) a.pulse(Math.min(1, v), ms); }
const handBy = (name) => hands.find((h) => h.hand === name);

// fizyczny drążek i przepustnica (w przestrzeni kokpitu)
function handInCockpit(h, out = V()) { return out.copy(h.grip.getWorldPosition(V())).applyMatrix4(cockpitRoot.matrixWorld.clone().invert()); }
function grabControl(h) {
  if (state.mode !== 'pilot') return;
  const ck = cockpits[state.side], p = handInCockpit(h);
  const stickTop = V().set(0.2, -0.32, -0.3), thrPos = ck.lever.getWorldPosition(V()).applyMatrix4(cockpitRoot.matrixWorld.clone().invert());
  if (p.distanceTo(stickTop) < 0.14) { h.hold = 'stick'; h.q0.copy(cockpitQ(h)); pulse(h, 0.3, 30); }
  else if (p.distanceTo(thrPos) < 0.14) { h.hold = 'throttle'; h.p0.copy(p); h.t0 = state.throttle; pulse(h, 0.3, 30); }
}
function cockpitQ(h) { return cockpitRoot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(h.c.getWorldQuaternion(new THREE.Quaternion())); }

// ---------- „kierownica”: obie ręce wyciągnięte przed siebie ----------
// Kierunek, w który wskazują dłonie = gdzie leci statek (pochylenie / odchylenie),
// przekręcenie dłoni jak koła kierownicy = przechył.
const yoke = { on: false, p: 0, y: 0, r: 0, t: 0 };
const yokeMesh = (() => {
  const g = new THREE.Group(); g.visible = false; cockpitRoot.add(g);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 48), mat));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 0.06), mat); g.add(bar);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.07), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); mark.position.y = 1; g.add(mark);
  g.userData.mat = mat; return g;
})();
const YOKE_ON = 0.3, YOKE_OFF = 0.2;                     // jak daleko przed głową muszą być dłonie (m)
const curve = (x, full, dead) => { const a = Math.max(0, Math.abs(x) - dead) / (full - dead); return Math.sign(x) * Math.min(1, a) ** 1.25; };
function updateYoke(dt) {
  const L = handBy('left'), R = handBy('right');
  const ok = state.mode === 'pilot' && !menu.mesh.visible && L?.source && R?.source && !L.hold && !R.hold;
  let on = false;
  if (ok) {
    const inv = cockpitRoot.matrixWorld.clone().invert();
    const head = camera.getWorldPosition(V()).applyMatrix4(inv);
    const pl = handInCockpit(L), pr = handInCockpit(R);
    const reach = Math.min(head.z - pl.z, head.z - pr.z), span = pr.x - pl.x;
    on = reach > (yoke.on ? YOKE_OFF : YOKE_ON) && span > 0.12 && span < 1.1;
    if (on) {
      // średni kierunek wskazywania obu kontrolerów (w układzie kokpitu)
      const d = V().set(0, 0, -1).applyQuaternion(cockpitQ(L)).add(V().set(0, 0, -1).applyQuaternion(cockpitQ(R))).normalize();
      const elev = Math.atan2(d.y, Math.hypot(d.x, d.z)), azim = Math.atan2(d.x, -d.z);
      const ax = pr.clone().sub(pl), turn = Math.atan2(ax.y, ax.x);          // >0: prawa dłoń wyżej
      const k = 1 - Math.exp(-dt * 14);
      yoke.p += (curve(elev, 0.5, 0.06) - yoke.p) * k;
      yoke.y += (curve(azim, 0.5, 0.06) - yoke.y) * k;
      yoke.r += (curve(-turn, 0.65, 0.07) - yoke.r) * k;
      // widoczne koło między dłońmi
      const mid = pl.clone().add(pr).multiplyScalar(0.5), xA = ax.clone().normalize();
      const zA = d.clone().negate().addScaledVector(xA, d.dot(xA)).normalize(), yA = V().crossVectors(zA, xA);
      yokeMesh.position.copy(mid); yokeMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
      yokeMesh.scale.setScalar(Math.max(0.1, ax.length() / 2));
      if (!yoke.on) { pulse(L, 0.4, 40); pulse(R, 0.4, 40); if (!yoke.told) { yoke.told = true; msg('Kierownica: wskazuj dłońmi kierunek, obracaj jak kołem', 2.5); } }
    }
  }
  if (!on) { yoke.p = yoke.y = yoke.r = 0; }
  yoke.on = on; yokeMesh.visible = on;
}

// ---------- tryby: widz / pilot ----------
function setObserver(at, lookAt) {
  state.mode = 'observe'; state.chase = null;
  if (battle.player) { battle.player.player = false; battle.player.hp = 28; battle.player.strafe.x = battle.player.strafe.y = 0; battle.player = null; }
  yokeMesh.visible = false; yoke.on = false;
  cockpits.forEach((c) => { c.g.visible = false; }); dash.mesh.visible = false;
  scene.attach(rig);
  rig.position.copy(at || V().set(2200, 700, 300)); rig.quaternion.identity();
  const L = lookAt || V();
  if (!renderer.xr.isPresenting) { const d = L.clone().sub(rig.position).normalize(); look.yaw = Math.atan2(-d.x, -d.z); look.pitch = Math.asin(d.y); }
  else { const d = L.clone().sub(rig.position); rig.rotation.y = Math.atan2(-d.x, -d.z); }
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
}
const VIEWS = [
  { name: 'Panorama bitwy', p: [2300, 700, 200], t: [0, 0, 0] },
  { name: 'Przy krążowniku Aurora', p: [-520, 160, 1500], t: [0, 0, 0] },
  { name: 'Przy krążowniku Morok', p: [560, -120, -1550], t: [0, 0, 0] },
  { name: 'W środku walki', p: [120, 60, 180], t: [0, 0, -400] },
  { name: 'Za myśliwcem', chase: true },
];
function nextView() {
  state.view = (state.view + 1) % VIEWS.length;
  const v = VIEWS[state.view];
  if (v.chase) {
    const f = battle.fighters[(Math.random() * battle.fighters.length) | 0];
    if (!f) return nextView();
    setObserver(f.pos.clone(), f.pos.clone().add(f.fwd)); state.chase = f;
  } else setObserver(V().fromArray(v.p), V().fromArray(v.t));
  msg(v.name, 2);
}
function pilot(side) {
  menu.mesh.visible = false;
  if (battle.player) setObserver(rig.position.clone());
  const cam = camera.getWorldPosition(V());
  // przejmij najbliższy własny myśliwiec albo wystartuj z hangaru
  let f = null, bd = 600;
  for (const x of battle.fighters) if (x.alive && x.side === side && x.ai.mode !== 'launch') { const d = x.pos.distanceTo(cam); if (d < bd) { bd = d; f = x; } }
  if (!f) { const c = battle.cruisers.find((x) => x.side === side && x.alive && x.arriveT > 1.5); if (c) f = battle.launch(c); else { const pose = battle.slotPose(side, 0); f = battle.spawnFighter(side, pose.p.clone().add(V().set(0, 200, side ? 400 : -400)), pose.q); } }
  f.player = true; f.hp = 100; f.shield = f.maxShield = 60; f.torps = 6; f.ai.mode = 'player';
  battle.player = f; state.side = side; state.mode = 'pilot'; state.throttle = 0.6; state.target = null; state.lockT = 0; state.locked = false; state.chase = null;
  cockpits.forEach((c, k) => { c.g.visible = k === side; }); dash.mesh.visible = true;
  cockpitRoot.add(rig);
  recenter();
  msg(`Pilotujesz myśliwiec ${FIGHTER[side].name} (${SIDE_NAME[side]}) — powodzenia!`, 3);
}
function recenter() {
  if (state.mode !== 'pilot') return;
  if (renderer.xr.isPresenting) {
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    rig.quaternion.setFromAxisAngle(V().set(0, 1, 0), -e.y);
    rig.position.copy(camera.position).applyQuaternion(rig.quaternion).negate();
  } else { rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.position.set(0, 0, 0); }
}

// ---------- zdarzenia bitwy: dźwięki, komunikaty ----------
const camW = () => camera.getWorldPosition(V());
battle.on.laser = (p, side, owner, heavy) => {
  if (owner && owner.player) { audio.ui(side ? 'laserB' : 'laserA', 0.35, rnd(0.95, 1.05)); return; }
  const d = p.distanceTo(camW());
  if (heavy) { if (d < 2500) audio.play('heavy', p, 1, 1, 150, 0.15); return; }
  if (d < 500) audio.play(owner && owner.turrets ? 'turret' : side ? 'laserB' : 'laserA', p, 0.6, 1, 25, 0.05);
};
battle.on.boom = (p, size) => {
  const d = p.distanceTo(camW());
  if (size > 100) audio.play('bigboom', p, 1.5, 1, 800, 0.2);
  else if (d < 1800) audio.play('boom', p, Math.min(1.3, 0.4 + size / 30), size > 20 ? 0.8 : 1.1, size * 3, 0.06);
  if (state.mode === 'pilot' && d < size * 6) { state.shake = Math.max(state.shake, 0.5 * (1 - d / (size * 6))); for (const h of hands) pulse(h, 0.4, 60); }
};
battle.on.hit = (p, f) => { if (p.distanceTo(camW()) < 200) audio.play('hit', p, 0.8, 1, 10, 0.04); };
battle.on.flyby = (f, d) => audio.play('flyby', f.pos, 1.2, rnd(0.9, 1.1), 20, 0.2);
battle.on.launch = (f, c) => { if (c.pos.distanceTo(camW()) < 900) audio.play('launch', f.pos, 0.8, 1, 60, 0.3); };
battle.on.torpedo = (f) => audio.play('torpedo', f.pos, f.player ? 1 : 0.7, 1, 30, 0.1);
battle.on.playerHit = (dmg, shieldOnly, p) => {
  state.hurt = Math.min(1, state.hurt + (shieldOnly ? 0.1 : 0.35)); state.shake = Math.max(state.shake, shieldOnly ? 0.15 : 0.4);
  audio.ui(shieldOnly ? 'shield' : 'hit', shieldOnly ? 0.6 : 0.9);
  for (const h of hands) pulse(h, shieldOnly ? 0.3 : 0.9, shieldOnly ? 40 : 120);
};
battle.on.playerDead = (f, from) => {
  const at = f.pos.clone().add(V().set(40, 25, 60)), p = f.pos.clone();
  setTimeout(() => {}, 0);
  setObserver(at, p);
  msg('Zestrzelony! Menu (Y/B) → Pilotuj, by wrócić do walki', 5);
  audio.ui('bigboom', 0.8);
};
battle.on.cruiserDown = (c) => { msg(`Krążownik ${SIDE_NAME[c.side]} niszczeje!`, 4); };
battle.on.arrive = (c) => { audio.play('warp', c.pos, 1.5, 1, 600, 0.5); msg(`Posiłki: nowy krążownik ${SIDE_NAME[c.side]} wyskakuje z nadprzestrzeni`, 4); };

// ---------- cel, namierzanie, torpedy ----------
function enemiesOf(side) { return battle.fighters.filter((f) => f.alive && f.side !== side); }
function pickTarget(cycle) {
  const f = battle.player; if (!f) return;
  const list = enemiesOf(f.side).map((e) => { const d = e.pos.clone().sub(f.pos), dist = d.length(); return { e, dist, ang: Math.acos(clamp(d.normalize().dot(f.fwd))) }; }).filter((x) => x.dist < 3000).sort((a, b) => a.ang - b.ang);
  if (!list.length) { state.target = null; return; }
  if (cycle && state.target) { const i = list.findIndex((x) => x.e === state.target); state.target = list[(i + 1) % list.length].e; }
  else state.target = list[0].e;
  state.lockT = 0; state.locked = false;
}
function fireTorpedo() {
  const f = battle.player; if (!f) return;
  if (f.torps <= 0) { msg('Brak torped', 1.5); return; }
  battle.fireTorpedo(f, state.locked ? state.target : null);
  if (!state.locked) msg('Torpeda bez namiaru — leci prosto', 1.5);
}
function updateTargeting(dt) {
  const f = battle.player;
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
  if (!f) return;
  const cam = camW();
  // celownik: punkt zbieżności luf
  const conv = f.pos.clone().addScaledVector(f.fwd, 300); reticle.position.copy(conv); reticle.scale.setScalar(conv.distanceTo(cam) * 0.06); reticle.visible = true;
  if (!state.target || !state.target.alive) pickTarget(false);
  const T = state.target; if (!T) return;
  const dist = T.pos.distanceTo(f.pos);
  bracket.position.copy(T.pos); bracket.scale.setScalar(Math.max(14, T.pos.distanceTo(cam) * 0.05)); bracket.visible = true;
  bracket.material.color.setHex(state.locked ? 0xff3020 : state.lockT > 0 ? 0xffd040 : 0xffffff);
  // wyprzedzenie: gdzie celować, by laser trafił
  const lead = T.pos.clone().addScaledVector(T.vel.clone().sub(f.vel.clone().multiplyScalar(0)), dist / (920 + f.speed));
  leadMark.position.copy(lead); leadMark.scale.setScalar(Math.max(8, lead.distanceTo(cam) * 0.035)); leadMark.visible = dist < 1500;
  // namierzanie torpedy: cel blisko osi przez 1,2 s
  const ang = Math.acos(clamp(T.pos.clone().sub(f.pos).normalize().dot(f.fwd)));
  if (ang < 0.26 && dist < 1600) { state.lockT += dt; state.beepT -= dt; if (!state.locked && state.beepT <= 0) { state.beepT = 0.25; audio.ui('lock', 0.4); } if (state.lockT > 1.2 && !state.locked) { state.locked = true; audio.ui('locked', 0.5); } }
  else { state.lockT = Math.max(0, state.lockT - dt * 2); if (state.lockT === 0) state.locked = false; }
}

// ---------- menu ----------
function menuAction(act) {
  const [k, a] = act.split(':');
  if (k === 'pilot') pilot(+a);
  else if (k === 'observe') { if (state.mode === 'pilot') { const p = battle.player.pos.clone(); setObserver(p.clone().add(V().set(30, 15, 40)), p); msg('Tryb widza', 2); } else nextView(); menu.mesh.visible = false; }
  else if (k === 'cruisers') { battle.nCruisers = battle.nCruisers === 1 ? 2 : 1; restart(); }
  else if (k === 'slow') state.slow = !state.slow;
  else if (k === 'center') { recenter(); menu.mesh.visible = false; }
  else if (k === 'restart') restart();
  else if (k === 'close') menu.mesh.visible = false;
  else if (k === 'mode') location.href = a;
  menu.last = '';
}
function restart() { setObserver(); battle.reset(battle.nCruisers); state.view = 0; menu.mesh.visible = false; msg('Nowa bitwa!', 2); }
function toggleMenu() {
  menu.mesh.visible = !menu.mesh.visible;
  if (menu.mesh.visible) {
    const h = camW(), f = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    menu.mesh.position.copy(h).addScaledVector(f, 0.85); menu.mesh.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion()));
  }
}

// ---------- wejście VR ----------
function pollXR(dt) {
  const f = battle.player;
  let pitch = 0, roll = 0, yaw = 0; const strafe = { x: 0, y: 0 };
  updateYoke(dt);
  if (yoke.on) { pitch += yoke.p; yaw += yoke.y; roll += yoke.r; }
  for (const h of hands) {
    const gp = h.source?.gamepad; if (!gp) continue;
    const pr = gp.buttons.map((b) => b.pressed), down = (i) => pr[i] && !h.prev[i];
    const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0, dz = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    if (state.mode === 'pilot' && f) {
      // prawa gałka: przód/tył — szybciej/wolniej (←/→ — dodatkowy przechył); lewa gałka: przesuw w bok i góra/dół
      if (h.hand === 'right') { state.throttle = clamp(state.throttle - dz(ay) * dt * 0.9, 0, 1); roll += dz(ax) * 0.8; if (down(4)) pickTarget(true); }
      else { strafe.x = dz(ax); strafe.y = -dz(ay); }
      // fizyczne sterowanie
      if (h.hold === 'stick') { const rel = h.q0.clone().invert().multiply(cockpitQ(h)), e = new THREE.Euler().setFromQuaternion(rel, 'XYZ'); pitch += clamp(e.x / 0.45); roll += clamp(-e.z / 0.45); yaw += clamp(-e.y / 0.5); }
      if (h.hold === 'throttle') { const p = handInCockpit(h); state.throttle = clamp(h.t0 + (h.p0.z - p.z) / 0.2, 0, 1); }
    } else {
      // widz: lot
      const boost = h.trigger && !h.blockFire ? 6 : 1;
      if (h.hand === 'left' && (Math.abs(ax) > 0.12 || Math.abs(ay) > 0.12)) {
        const q = camera.getWorldQuaternion(new THREE.Quaternion());
        const v = V().set(ax, 0, ay).applyQuaternion(q).multiplyScalar(70 * boost * dt);
        rig.position.add(v); state.chase = null;
      }
      if (h.hand === 'right') {
        if (Math.abs(ax) > 0.75 && !h.flick) { h.flick = true; rig.rotateY(ax > 0 ? -Math.PI / 6 : Math.PI / 6); }
        if (Math.abs(ax) < 0.35) h.flick = false;
        if (Math.abs(ay) > 0.2) rig.position.y -= ay * 50 * dt * (handBy('left')?.trigger ? 6 : 1);
        if (down(4)) nextView();
      }
    }
    if (down(5)) toggleMenu();
    h.prev = pr;
  }
  if (state.mode === 'pilot' && f) {
    f.ctrl.p = clamp(pitch); f.ctrl.r = clamp(roll); f.ctrl.y = clamp(yaw); f.throttle = state.throttle; f.strafe.x = strafe.x; f.strafe.y = strafe.y;
    const r = handBy('right'); f.fire = !!(r && r.trigger && !r.blockFire && !menu.mesh.visible);
  }
}

// ---------- komputer ----------
const keys = new Set(), look = { yaw: 0, pitch: 0 }, mouse = { x: 0, y: 0, down: false };
renderer.domElement.addEventListener('click', () => { audio.resume(); if (!renderer.xr.isPresenting && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.(); });
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (state.mode === 'pilot') { mouse.x = clamp(mouse.x + e.movementX * 0.004); mouse.y = clamp(mouse.y + e.movementY * 0.004); }
  else { look.yaw -= e.movementX * 0.0022; look.pitch = clamp(look.pitch - e.movementY * 0.0022, -1.5, 1.5); }
});
renderer.domElement.addEventListener('mousedown', (e) => { if (document.pointerLockElement !== renderer.domElement) return; if (e.button === 0) mouse.down = true; if (e.button === 2 && state.mode === 'pilot') fireTorpedo(); });
document.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  keys.add(e.code); audio.resume(); if (e.repeat) return;
  if (e.code === 'Digit1') pilot(0);
  if (e.code === 'Digit2') pilot(1);
  if (e.code === 'KeyX' && state.mode === 'pilot') menuAction('observe');
  if (e.code === 'KeyV') nextView();
  if (e.code === 'KeyT' || e.code === 'Tab') { e.preventDefault(); pickTarget(true); }
  if (e.code === 'KeyM') state.slow = !state.slow;
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyO' || e.code === 'Escape') { const m = document.getElementById('menu'); m.style.display = m.style.display === 'block' ? 'none' : 'block'; }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
function updateDesktop(dt) {
  const f = battle.player;
  if (state.mode === 'pilot' && f) {
    camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
    // mysz = wychylenie drążka (wraca powoli do środka)
    f.ctrl.p = clamp(-mouse.y * 1.2); f.ctrl.y = clamp(mouse.x * 0.8); f.ctrl.r = clamp(mouse.x * 0.7 + (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0));
    mouse.x *= Math.exp(-dt * 1.5); mouse.y *= Math.exp(-dt * 1.5);
    if (keys.has('KeyW')) state.throttle = clamp(state.throttle + dt * 0.6, 0, 1);
    if (keys.has('KeyS')) state.throttle = clamp(state.throttle - dt * 0.6, 0, 1);
    f.throttle = state.throttle; f.fire = mouse.down || keys.has('Space');
    f.strafe.x = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0); f.strafe.y = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const sh = state.shake; camera.rotation.set((Math.random() - 0.5) * sh * 0.02, (Math.random() - 0.5) * sh * 0.02, 0);
    document.getElementById('cross').style.display = 'none';
  } else {
    camera.position.set(0, 0, 0);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    const sp = (keys.has('ShiftLeft') ? 500 : 80) * dt, q = camera.getWorldQuaternion(new THREE.Quaternion()), mv = V();
    if (keys.has('KeyW')) mv.z -= 1; if (keys.has('KeyS')) mv.z += 1; if (keys.has('KeyA')) mv.x -= 1; if (keys.has('KeyD')) mv.x += 1;
    if (mv.lengthSq()) { rig.position.add(mv.normalize().applyQuaternion(q).multiplyScalar(sp)); state.chase = null; }
    if (keys.has('KeyE')) rig.position.y += sp; if (keys.has('KeyQ')) rig.position.y -= sp;
    document.getElementById('cross').style.display = 'block';
  }
}

// ---------- pętla ----------
const clock = new THREE.Clock();
let hudT = 0, t = 0;
function frame() {
  const dtR = Math.min(0.05, clock.getDelta()), dt = dtR * (state.slow ? 0.3 : 1);
  t += dtR;
  const xr = renderer.xr.isPresenting;
  if (xr) pollXR(dtR); else updateDesktop(dtR);
  battle.update(dt, camW());
  const f = battle.player;
  // kokpit podąża za myśliwcem gracza
  if (state.mode === 'pilot' && f) {
    const ck = cockpits[state.side];
    cockpitRoot.quaternion.copy(f.q);
    cockpitRoot.position.copy(V().fromArray(ck.eye).applyQuaternion(f.q).add(f.pos));
    // wychylenie drążka i dźwigni
    ck.stick.rotation.set(-f.ctrl.p * 0.35, 0, -f.ctrl.r * 0.35);
    ck.lever.position.z = 0.09 - state.throttle * 0.18;
    audio.loop('engine', 'engine', 0.25 + f.speed / 600, 0.7 + f.speed / 400);
    audio.loop('alarm', 'alarm', f.hp < 30 ? 0.35 : 0);
  } else { audio.loop('engine', 'engine', 0); audio.loop('alarm', 'alarm', 0); }
  // widz za myśliwcem
  if (state.mode === 'observe' && state.chase) {
    const c = state.chase;
    if (!c.alive) { state.chase = null; msg('Śledzony myśliwiec zniszczony', 2); }
    else {
      const want = c.pos.clone().addScaledVector(c.fwd, -32).add(V().set(0, 7, 0).applyQuaternion(c.q));
      rig.position.lerp(want, Math.min(1, dtR * 5));
      if (xr) rig.quaternion.slerp(c.q, Math.min(1, dtR * 2.5));
      else { const d = c.pos.clone().sub(camW()).normalize(); look.yaw = Math.atan2(-d.x, -d.z); look.pitch = Math.asin(clamp(d.y)); }
    }
  }
  cockpitRoot.updateMatrixWorld(true);
  updateTargeting(dtR);
  battle.render(state.mode === 'pilot');
  back.update(camW(), dtR);
  // HUD
  state.hurt = Math.max(0, state.hurt - dtR * 0.9); state.shake = Math.max(0, state.shake - dtR * 1.5);
  vignette.material.opacity = Math.min(0.9, state.hurt + (f && f.hp < 30 ? 0.2 + 0.1 * Math.sin(t * 6) : 0));
  if (state.msgT > 0) state.msgT -= dtR;
  hudT -= dtR;
  if (hudT <= 0) { hudT = 0.1; updateHud(xr); }
  updateMenuHover();
  renderer.render(scene, camera);
}
function updateHud(xr) {
  const f = battle.player;
  const cr = (s) => battle.cruisers.filter((c) => c.side === s);
  const crTxt = (s) => cr(s).map((c) => (c.alive ? (c.arriveT < 1.5 ? 'skok…' : `${Math.round(c.hp / c.maxHp * 100)}%`) : 'zniszczony')).join(' · ');
  const n = (s) => battle.fighters.filter((x) => x.alive && x.side === s).length;
  wrist.draw({ rows: [
    { text: `Aurora: ${n(0)} myśl. · krążownik ${crTxt(0)}`, col: '#ffb0a0' },
    { text: `Morok: ${n(1)} myśl. · krążownik ${crTxt(1)}`, col: '#a8f0b0' },
    { text: `Zestrzelenia: A ${battle.kills[0]} · M ${battle.kills[1]}`, col: '#e8f0ff' },
    { text: state.mode === 'pilot' && f ? `Ty: kadłub ${Math.round(f.hp)} · osłony ${Math.round(f.shield)}` : 'Tryb widza', col: '#ffe8a0' },
  ], hints: xr ? (state.mode === 'pilot' ? ['Ręce przed siebie = kierownica · L gałka: przesuw', 'P gałka ↑↓: ciąg · P spust: lasery · L: torpeda'] : ['Lewa gałka: lot · prawa: obrót, góra/dół', 'Spust: szybciej · A: punkt widzenia · Y/B: menu'])
    : (state.mode === 'pilot' ? ['Mysz: drążek · A/D przechył · W/S ciąg · strzałki przesuw', 'LPM/spacja lasery · PPM torpeda · T cel · X wyjdź'] : ['WASD/QE lot (Shift szybko) · V widok', '1 / 2: pilotuj Aurorę / Moroka · O menu']) });
  banner.mesh.visible = xr; banner.draw(state.msgT > 0 ? state.msg : '');
  const dm = document.getElementById('msg'); dm.textContent = state.msgT > 0 ? state.msg : '';
  menu.draw({ mode: state.mode, n: battle.nCruisers, slow: state.slow });
  if (f) {
    // radar: płaszczyzna myśliwca, zasięg 2500 m
    const inv = f.q.clone().invert(), blips = [];
    for (const x of battle.fighters) { if (x === f || !x.alive) continue; const d = x.pos.clone().sub(f.pos).applyQuaternion(inv); if (d.length() > 2500) continue; blips.push({ x: d.x / 2500, y: d.z / 2500, col: x.side === f.side ? '#4ab0ff' : '#ff5a4a', target: x === state.target }); }
    for (const c of battle.cruisers) { if (!c.alive) continue; const d = c.pos.clone().sub(f.pos).applyQuaternion(inv); const L = d.length(); const k = Math.min(1, 2500 / Math.max(L, 1)); blips.push({ x: d.x / 2500 * (L > 2500 ? k : 1), y: d.z / 2500 * (L > 2500 ? k : 1), col: c.side === f.side ? '#8ad0ff' : '#ff8a6a', big: true }); }
    const T = state.target;
    dash.draw({ blips, shield: f.shield / f.maxShield, hull: f.hp / 100, thr: state.throttle, speed: f.speed, torps: f.torps, locked: state.locked,
      tgt: T ? `CEL: ${FIGHTER[T.side].name} ${Math.round(T.pos.distanceTo(f.pos))} m` : 'CEL: brak', tgt2: T ? (state.locked ? 'NAMIERZONY — TORPEDA!' : state.lockT > 0 ? 'namierzanie…' : 'trzymaj cel na osi') : '', kills: battle.kills[f.side] });
  }
}
function updateMenuHover() {
  const r = handBy('right');
  for (const h of hands) h.ray.visible = menu.mesh.visible && h === r;
  if (!menu.mesh.visible || !r) { menu.hover = -1; return; }
  const rc = new THREE.Raycaster(r.c.getWorldPosition(V()), V().set(0, 0, -1).applyQuaternion(r.c.getWorldQuaternion(new THREE.Quaternion())));
  const hit = rc.intersectObject(menu.mesh, false)[0];
  menu.hover = hit ? menu.hit(hit.uv.x * menu.canvas.width, (1 - hit.uv.y) * menu.canvas.height) : -1;
}
renderer.setAnimationLoop(frame);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// start
battle.reset(1);
setObserver();
msg('Bitwa na orbicie — obserwuj albo wskocz do myśliwca', 4);

async function startXR() {
  try {
    audio.resume();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => { document.body.classList.remove('in-xr'); camera.position.set(0, 0, 0); });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    setTimeout(recenter, 600);
  } catch (err) { console.error(err); alert('Nie udało się uruchomić VR: ' + err.message); }
}
(async () => {
  const b = document.getElementById('btn-vr'), note = document.getElementById('xr-note');
  b.onclick = startXR;
  document.getElementById('btn-start').onclick = () => { audio.resume(); document.getElementById('panel').style.display = 'none'; renderer.domElement.requestPointerLock?.(); };
  document.querySelectorAll('#menu [data-act]').forEach((el) => { el.onclick = () => { menuAction(el.dataset.act); document.getElementById('menu').style.display = 'none'; }; });
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — gra na komputerze.' : 'WebXR wymaga HTTPS.'; b.disabled = true; return; }
  const vr = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  b.disabled = !vr; if (!vr) note.textContent = 'Brak gogli VR — gra na komputerze (mysz + klawiatura).';
})();

window.__space = { yoke, updateYoke, hands, battle, state, pilot, setObserver, nextView, camera, rig, scene, THREE, look, keys, mouse, frame, pickTarget, fireTorpedo, cockpitRoot };
