import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CanvasPanel } from '../hud.js';
import { Clay, PALETTE, H, N } from './clay.js';
import { rozgrzej } from '../usprawnienia.js';

// Plastelina VR: bryła na obrotowym talerzu, którą formujesz dłońmi (śledzenie dłoni) albo kontrolerami.
const V = () => new THREE.Vector3();
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const BG = new THREE.Color(0x30343a); scene.background = BG;
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 60);
camera.position.set(0, 1.25, 0.15);
scene.add(camera);

// ---------- pokój ----------
scene.add(new THREE.HemisphereLight(0xfff4e8, 0x5a5048, 1.4));
const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(0.8, 2.4, 0.6);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.5, far: 4 }); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.01;
scene.add(key); scene.add(key.target);
const fill = new THREE.DirectionalLight(0xc8dcff, 0.6); fill.position.set(-1.5, 1.2, 1); scene.add(fill);
const room = new THREE.Group(); scene.add(room);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6a5240, roughness: 0.9 })); floor.receiveShadow = true; room.add(floor);
const wallM = new THREE.MeshStandardMaterial({ color: 0xc8c0b4, roughness: 1 });
for (const [x, z, ry] of [[0, -3, 0], [-3, 0, Math.PI / 2], [3, 0, -Math.PI / 2], [0, 3, Math.PI]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 3).translate(0, 1.5, 0), wallM); w.position.set(x, 0, z); w.rotation.y = ry; room.add(w); }
// stół i talerz obrotowy
const stand = new THREE.Group(); stand.position.set(0, 0, -0.5); scene.add(stand);
const TABLE_H = 0.78;
const table = new THREE.Group(); stand.add(table);
const wood = new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.7 });
const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.7), wood); top.position.y = TABLE_H - 0.02; top.castShadow = top.receiveShadow = true; table.add(top);
for (const [x, z] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, TABLE_H - 0.04, 0.05), wood); l.position.set(x, (TABLE_H - 0.04) / 2, z); table.add(l); }
const turn = new THREE.Group(); turn.position.y = TABLE_H; stand.add(turn);
const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.24, 0.02, 48), new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.5 }));
plate.position.y = 0.01; plate.receiveShadow = true; plate.castShadow = true; turn.add(plate);
const rim = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.006, 8, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.4, metalness: 0.5 })); rim.position.y = 0.016; turn.add(rim);
for (let k = 0; k < 12; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.03), new THREE.MeshBasicMaterial({ color: 0x9a948a })); const a = k / 12 * Math.PI * 2; t.position.set(Math.sin(a) * 0.2, 0.0205, Math.cos(a) * 0.2); t.rotation.y = a; turn.add(t); }
const clayRoot = new THREE.Group(); clayRoot.position.y = 0.02; turn.add(clayRoot);
const clayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
const clay = new Clay(clayRoot, clayMat);
const cur = { color: 0, tool: 'push', size: 1, msg: '', msgT: 0 };
clay.shape('ball', cur.color); clay.update();
key.target.position.copy(stand.position).setY(TABLE_H);

// ---------- dźwięk: mlaskanie plasteliny ----------
const audio = (() => {
  let ctx = null, gain = null, filt = null, lvl = 0;
  const init = () => {
    if (ctx) return; ctx = new (window.AudioContext || window.webkitAudioContext)();
    const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let y = 0;
    for (let i = 0; i < n; i++) { y = y * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = y * 6 * (0.6 + 0.4 * Math.sin(i / n * Math.PI * 34)); }
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
    filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 500; filt.Q.value = 0.9;
    gain = ctx.createGain(); gain.gain.value = 0; src.connect(filt).connect(gain).connect(ctx.destination); src.start();
  };
  return {
    resume() { init(); if (ctx.state !== 'running') ctx.resume(); },
    squish(amount, dt) { if (!ctx) return; lvl += (Math.min(1, amount * 0.25) - lvl) * Math.min(1, dt * 12); gain.gain.value = lvl * 0.5; filt.frequency.value = 350 + lvl * 700; },
    click() { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.1); },
  };
})();

// ---------- menu (dotykane palcem / końcówką kontrolera albo wskazane promieniem i spustem / szczypnięciem; na komputerze klikane) ----------
const TOOLS = [['push', 'Formuj'], ['smooth', 'Wygładź'], ['add', 'Dokładaj'], ['paint', 'Maluj']];
const SHAPES = [['ball', 'Kula'], ['sausage', 'Wałek'], ['cube', 'Kostka'], ['slab', 'Placek'], ['balls', 'Kulki']];
class Menu extends CanvasPanel {
  constructor() { super(760, 676, 0.4); this.buttons = []; this.hover = -1; }
  draw() {
    const k = JSON.stringify([cur.color, cur.tool, cur.size, this.hover, cur.msgT > 0 ? cur.msg : '', clay.undo.length]); if (k === this.last) return; this.last = k;
    const c = this.ctx; this.background('rgba(240,200,140,0.8)'); this.buttons = [];
    const btn = (x, y, w, h, label, act, on, fill) => { const i = this.buttons.length; this.buttons.push({ x, y, w, h, act }); c.fillStyle = fill || (this.hover === i ? '#f0dcb8' : on ? '#d8a050' : '#3a3228'); this.roundRect(x, y, w, h, 14); c.fill(); if (fill && on) { c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke(); } if (label) { c.fillStyle = on || this.hover === i ? '#1a1208' : '#f4ead8'; c.font = 'bold 28px system-ui'; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 10, w - 10); c.textAlign = 'left'; } };
    c.fillStyle = '#f4ead8'; c.font = 'bold 38px system-ui'; c.fillText('PLASTELINA', 30, 58);
    c.font = '24px system-ui'; c.fillStyle = '#d8c8a8'; c.fillText(cur.msgT > 0 ? cur.msg : 'dotknij albo wskaż i naciśnij spust', 300, 56, 430);
    TOOLS.forEach(([t, l], i) => btn(30 + i * 177, 84, 167, 64, l, 'tool:' + t, cur.tool === t));
    PALETTE.forEach((col, i) => btn(30 + i * 70, 166, 62, 62, '', 'color:' + i, cur.color === i, '#' + col.toString(16).padStart(6, '0')));
    btn(30, 246, 160, 64, 'Mniejsze', 'size:-'); c.fillStyle = '#f4ead8'; c.font = 'bold 28px system-ui'; c.textAlign = 'center'; c.fillText(`narzędzie ×${cur.size.toFixed(1)}`, 290, 288); c.textAlign = 'left';
    btn(390, 246, 160, 64, 'Większe', 'size:+'); btn(570, 246, 160, 64, `Cofnij (${clay.undo.length})`, 'undo');
    c.fillStyle = '#d8c8a8'; c.font = '22px system-ui'; c.fillText('NOWA BRYŁA (w wybranym kolorze):', 30, 344);
    SHAPES.forEach(([s, l], i) => btn(30 + i * 141, 358, 131, 60, l, 'shape:' + s));
    btn(30, 436, 160, 60, '⟲ Obróć', 'rot:+'); btn(205, 436, 160, 60, 'Obróć ⟳', 'rot:-'); btn(380, 436, 350, 60, 'Przysuń do mnie', 'here');
    btn(30, 588, 700, 60, '☰ Menu główne', 'menu');
    c.fillStyle = '#d8c8a8'; c.font = '21px system-ui';
    c.fillText('Dłonie: dotyk wgniata, szczypta (kciuk+wskazujący) chwyta i ciągnie,', 30, 532);
    c.fillText('pięść chwyta więcej. Kontrolery: końcówka formuje, chwyt ciągnie, spust = dłoń.', 30, 560);
    this.tex.needsUpdate = true;
  }
}
const menu = new Menu(); stand.add(menu.mesh);
menu.mesh.position.set(-0.5, TABLE_H + 0.26, 0.12); menu.mesh.rotation.set(-0.35, 0.65, 0, 'YXZ');
function msg(t, d = 2) { cur.msg = t; cur.msgT = d; const m = document.getElementById('msg'); if (m) { m.textContent = t; clearTimeout(msg.tm); msg.tm = setTimeout(() => { m.textContent = ''; }, d * 1000); } }
function action(a) {
  const [k, v] = a.split(':');
  audio.click();
  if (k === 'tool') { cur.tool = v; msg(TOOLS.find((t) => t[0] === v)[1]); }
  else if (k === 'color') { cur.color = +v; msg('Kolor wybrany'); }
  else if (k === 'size') cur.size = Math.max(0.5, Math.min(3, cur.size + (v === '+' ? 0.25 : -0.25)));
  else if (k === 'undo') msg(clay.restore() ? 'Cofnięto' : 'Nie ma czego cofnąć');
  else if (k === 'shape') { clay.snapshot(); clay.shape(v, cur.color); msg('Nowa bryła'); }
  else if (k === 'rot') turnVel += v === '+' ? 2.2 : -2.2;
  else if (k === 'here') placeHere();
  else if (k === 'menu') window.doMenu();
  buildDom();
}
function placeHere() {
  // talerz przed głową użytkownika, na wysokości dłoni
  const p = camera.getWorldPosition(V()), f = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize();
  stand.position.set(p.x + f.x * 0.45, 0, p.z + f.z * 0.45); stand.rotation.y = Math.atan2(-f.x, -f.z);
  const want = Math.max(0.4, p.y - 0.45);
  turn.position.y = want; table.position.y = want - TABLE_H; menu.mesh.position.y = want + 0.26;
  key.target.position.copy(stand.position).setY(want);
  msg('Przysunięto');
}

// ---------- dłonie: śledzenie dłoni i kontrolery ----------
const JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  ...['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].flatMap((f) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((s) => `${f}-${s}`))];
const BONES = [];
const chain = (names) => { for (let i = 0; i < names.length - 1; i++) BONES.push([JOINTS.indexOf(names[i]), JOINTS.indexOf(names[i + 1])]); };
chain(['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']);
for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) chain(['wrist', `${f}-metacarpal`, `${f}-phalanx-proximal`, `${f}-phalanx-intermediate`, `${f}-phalanx-distal`, `${f}-tip`]);
chain(['index-finger-phalanx-proximal', 'middle-finger-phalanx-proximal', 'ring-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal']);
const skin = new THREE.MeshStandardMaterial({ color: 0xe0b498, roughness: 0.7 });
const jointMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), skin, 2 * JOINTS.length + 8);
const boneMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), skin, 2 * BONES.length);
jointMesh.frustumCulled = boneMesh.frustumCulled = false; jointMesh.count = boneMesh.count = 0; jointMesh.castShadow = boneMesh.castShadow = true;
scene.add(jointMesh, boneMesh);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), Y = new THREE.Vector3(0, 1, 0);
const TOOL_COL = { push: 0xf0e0c8, smooth: 0x8ad0ff, add: 0x8af08a, paint: 0xffa0d0 };
const hands = [0, 1].map((i) => {
  const h = { i, hand: renderer.xr.getHand(i), ctrl: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i), source: null, side: i ? 'right' : 'left',
    prev: new Map(), pinch: false, fist: false, grab: null, trigger: false, squeeze: false, tip: V(), tipPrev: V(), btn: [] };
  scene.add(h.hand, h.ctrl, h.grip);
  // kontroler: „palec” z kulką narzędzia na końcu
  const tool = new THREE.Group(); h.grip.add(tool);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.07, 10).rotateX(Math.PI / 2).translate(0, -0.008, -0.04), skin); tool.add(stick);
  h.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf0e0c8, roughness: 0.5, transparent: true, opacity: 0.85 }));
  h.ball.position.set(0, -0.01, -0.08); tool.add(h.ball); h.tool = tool;
  tool.traverse((o) => { o.frustumCulled = false; });
  h.linia = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.7 })); h.linia.visible = false; h.linia.frustumCulled = false; h.ctrl.add(h.linia);
  h.ctrl.addEventListener('connected', (e) => { h.source = e.data; h.side = e.data.handedness; });
  h.ctrl.addEventListener('disconnected', () => { h.source = null; endGrab(h); });
  h.ctrl.addEventListener('selectstart', () => { audio.resume(); const b = celMenu(h); if (b) { action(menu.buttons[b.b].act); pulse(h, 0.5, 30); return; } h.trigger = true; });
  h.ctrl.addEventListener('selectend', () => { h.trigger = false; });
  h.ctrl.addEventListener('squeezestart', () => { audio.resume(); h.squeeze = true; });
  h.ctrl.addEventListener('squeezeend', () => { h.squeeze = false; });
  return h;
});
const isHand = (h) => !!(h.source && h.source.hand);
const jointPos = (h, name, out = V()) => { const j = h.hand.joints[name]; return j ? j.getWorldPosition(out) : null; };
const jointR = (h, name) => (h.hand.joints[name]?.jointRadius || 0.008);
function pulse(h, v, ms) { const a = h.source?.gamepad?.hapticActuators?.[0]; if (a) a.pulse(Math.min(1, v), ms); }

// świat → siatka plasteliny
const toGrid = (w, out = V()) => clay.toGrid(clay.group.worldToLocal(out.copy(w)), out);
const CELL = 1 / H;
let lastTouch = -10, turnVel = 0;
const now = () => performance.now() / 1000;
function touchStart() { if (now() - lastTouch > 0.8) clay.snapshot(); lastTouch = now(); }
// operacja narzędzia w punkcie świata (kula promienia r metrów), z przejściem od poprzedniej pozycji
function toolAt(wPrev, w, r, mode) {
  const g1 = toGrid(w), g0 = toGrid(wPrev), rc = r * CELL;
  if (!clay.near(g1, rc + 2) && !clay.near(g0, rc + 2)) return 0;
  const L = g1.distanceTo(g0), steps = Math.min(8, Math.max(1, Math.ceil(L / Math.max(0.6, rc * 0.5))));
  let moved = 0;
  for (let s = 1; s <= steps; s++) {
    const g = g0.clone().lerp(g1, s / steps);
    if (mode === 'push') { const m = clay.push(g, rc); if (m > 0.01 && moved === 0) touchStart(); moved += m; }
    else if (mode === 'smooth') moved += clay.smooth(g, rc * 2) * 0.2;
    else if (mode === 'paint') moved += clay.paint(g, rc * 1.3, cur.color) * 0.02;
    else if (mode === 'add' && s === steps) { touchStart(); clay.add(g, rc * 0.8, cur.color, 1); moved += 0.3; }
  }
  return moved;
}
// chwyt: plastelina (ciągnięcie) albo krawędź talerza (obrót)
function startGrab(h, w, R) {
  const g = toGrid(w);
  if (clay.near(g, R * 0.6)) { clay.snapshot(); h.grab = { kind: 'clay', G: clay.grabStart(g, R) }; pulse(h, 0.4, 40); return; }
  const l = turn.worldToLocal(w.clone()), rr = Math.hypot(l.x, l.z);
  if (rr > 0.14 && rr < 0.3 && Math.abs(l.y) < 0.06) { h.grab = { kind: 'turn', a: Math.atan2(l.x, l.z) + turn.rotation.y }; pulse(h, 0.2, 30); }
}
function moveGrab(h, w) {
  const G = h.grab; if (!G) return 0;
  if (G.kind === 'turn') {
    const l = turn.parent.worldToLocal(w.clone()).sub(turn.position), a = Math.atan2(l.x, l.z);
    const d = Math.atan2(Math.sin(a - G.a), Math.cos(a - G.a)); turn.rotation.y += d; G.a = a; turnVel = d * 30; return 0;
  }
  const m = clay.grabMove(G.G, toGrid(w));
  if (G.G.snap) { G.G.snap = false; pulse(h, 0.8, 60); audio.click(); }
  return m;
}
function endGrab(h) { if (h.grab && h.grab.G) clay.grabEnd(h.grab.G); h.grab = null; }

function handTick(h, dt) {
  if (!h.source) { h.tool.visible = false; return 0; }
  let moved = 0;
  if (isHand(h)) {
    h.tool.visible = false;
    const J = h.hand.joints; if (!J['index-finger-tip']) return 0;
    const th = jointPos(h, 'thumb-tip'), it = jointPos(h, 'index-finger-tip'), pd = th.distanceTo(it);
    const palm = jointPos(h, 'middle-finger-phalanx-proximal'), mc = jointPos(h, 'middle-finger-metacarpal');
    let curl = 0; for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) curl += jointPos(h, f + '-tip').distanceTo(mc); curl /= 4;
    // pięść / szczypta
    if (!h.fist && curl < 0.05 && !h.pinch) { h.fist = true; startGrab(h, palm, 9); }
    else if (h.fist && curl > 0.07) { h.fist = false; endGrab(h); }
    if (!h.fist) {
      if (!h.pinch && pd < 0.018) { h.pinch = true; startGrab(h, th.clone().lerp(it, 0.5), 5.5); }
      else if (h.pinch && pd > 0.035) { h.pinch = false; endGrab(h); }
    }
    if (h.grab) moved += moveGrab(h, h.fist ? palm : th.clone().lerp(it, 0.5));
    // dotyk: stawy palców i środek dłoni wypierają plastelinę
    const skip = h.fist ? null : h.pinch ? /^(thumb-(tip|phalanx-distal)|index-finger-(tip|phalanx-distal))$/ : null;
    if (!h.fist && !h.grab) {
      for (const name of JOINTS) {
        if (name === 'wrist' || name.endsWith('metacarpal') || (skip && skip.test(name))) continue;
        if (cur.tool !== 'push' && name !== 'index-finger-tip') continue;
        const p = jointPos(h, name), r = jointR(h, name) * (name.endsWith('tip') ? 1.1 : 1.15) * (cur.tool === 'push' ? 1 : cur.size);
        const pp = h.prev.get(name) || p; moved += toolAt(pp, p, r, cur.tool); h.prev.set(name, p.clone());
      }
      // środek dłoni
      if (cur.tool === 'push') for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
        const p = jointPos(h, f + '-metacarpal').lerp(jointPos(h, f + '-phalanx-proximal'), 0.6), k = 'palm' + f, pp = h.prev.get(k) || p;
        moved += toolAt(pp, p, 0.013, 'push'); h.prev.set(k, p.clone());
      }
    }
    h.tip.copy(it);
  } else {
    // kontroler: końcówka-palec, spust = szeroka dłoń, chwyt = ciągnięcie, A/X = wybrana operacja mocniej (kulka)
    h.tool.visible = true;
    const r = (h.trigger ? 0.024 : 0.009) * cur.size;
    h.ball.scale.setScalar(r); h.ball.material.color.setHex(TOOL_COL[cur.tool]);
    h.ball.getWorldPosition(h.tip);
    if (h.squeeze && !h.grab) startGrab(h, h.tip, 6 * Math.max(1, cur.size));
    if (!h.squeeze && h.grab) endGrab(h);
    if (h.grab) moved += moveGrab(h, h.tip);
    else moved += toolAt(h.tipPrev.lengthSq() ? h.tipPrev : h.tip, h.tip, r, cur.tool);
    h.tipPrev.copy(h.tip);
    const gp = h.source.gamepad;
    if (gp) {
      const pr = gp.buttons.map((b) => b.pressed), down = (k) => pr[k] && !h.btn[k];
      const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
      if (h.side === 'right') { if (Math.abs(ax) > 0.2) turn.rotation.y -= ax * dt * 2.2; if (Math.abs(ay) > 0.3) { const d = -ay * dt * 0.3; turn.position.y = Math.max(0.3, Math.min(1.8, turn.position.y + d)); table.position.y = turn.position.y - TABLE_H; menu.mesh.position.y = turn.position.y + 0.26; } }
      else if (Math.abs(ay) > 0.5 && !h.flick) { h.flick = true; action(ay < 0 ? 'size:+' : 'size:-'); } else if (Math.abs(ay) < 0.3) h.flick = false;
      if (down(4)) action('undo');
      if (down(5)) { const i = TOOLS.findIndex((t) => t[0] === cur.tool); action('tool:' + TOOLS[(i + 1) % TOOLS.length][0]); }
      h.btn = pr;
    }
    if (moved > 0.02) pulse(h, Math.min(0.6, 0.08 + moved * 0.05), 20);
  }
  return moved;
}
// dłonie z kulek i walców (śledzenie dłoni)
function renderHands() {
  let nj = 0, nb = 0;
  for (const h of hands) {
    if (!isHand(h) || !h.hand.joints['wrist']) continue;
    const P = JOINTS.map((n) => jointPos(h, n));
    JOINTS.forEach((n, k) => { if (!P[k]) return; const r = jointR(h, n); jointMesh.setMatrixAt(nj++, _m.compose(P[k], _q.identity(), _s.set(r, r, r))); });
    for (const [a, b] of BONES) {
      if (!P[a] || !P[b]) continue;
      const d = P[b].clone().sub(P[a]), L = d.length(), r = Math.min(jointR(h, JOINTS[a]), jointR(h, JOINTS[b])) * 0.95;
      boneMesh.setMatrixAt(nb++, _m.compose(P[a].clone().addScaledVector(d, 0.5), _q.setFromUnitVectors(Y, d.divideScalar(L || 1)), _s.set(r, L, r)));
    }
    // dłoń (śródręcze): kilka większych kulek
    for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) { const p = jointPos(h, f + '-metacarpal').lerp(jointPos(h, f + '-phalanx-proximal'), 0.55); jointMesh.setMatrixAt(nj++, _m.compose(p, _q.identity(), _s.set(0.013, 0.011, 0.013))); }
  }
  jointMesh.count = nj; boneMesh.count = nb; jointMesh.instanceMatrix.needsUpdate = true; boneMesh.instanceMatrix.needsUpdate = true;
}
// dotyk menu palcem / końcówką
const pokeArm = new Map(), _rc = new THREE.Raycaster();
// wskazywanie z odległości: przycisk trafiony promieniem dłoni, o ile dłoń nie jest akurat przy plastelinie ani przy samym menu
function celMenu(h) {
  if (!h.source || h.grab || h.tip.distanceTo(turn.getWorldPosition(_s)) < 0.24) return null;
  _rc.ray.origin.setFromMatrixPosition(h.ctrl.matrixWorld); _rc.ray.direction.set(0, 0, -1).transformDirection(h.ctrl.matrixWorld);
  const t = _rc.intersectObject(menu.mesh, false)[0]; if (!t || t.distance > 3) return null; const p = menu.mesh.worldToLocal(_s.copy(h.tip)); if (Math.abs(p.z) < 0.05 && Math.abs(p.x) < 0.25 && Math.abs(p.y) < 0.25) return null;
  const b = menu.hit(t.uv.x * menu.canvas.width, (1 - t.uv.y) * menu.canvas.height); return b < 0 ? null : { b, d: t.distance };
}
function pokeMenu() {
  let hov = -1;
  for (const h of hands) {
    h.linia.visible = false; if (!h.source) continue;
    const cel = celMenu(h); if (cel) { hov = cel.b; h.linia.visible = true; h.linia.scale.z = cel.d; }
    const p = menu.mesh.worldToLocal(h.tip.clone()), W = menu.mesh.geometry.parameters.width, Hh = menu.mesh.geometry.parameters.height;
    if (Math.abs(p.x) > W / 2 || Math.abs(p.y) > Hh / 2 || p.z > 0.05 || p.z < -0.04) { pokeArm.set(h, true); continue; }
    const px = (p.x / W + 0.5) * menu.canvas.width, py = (0.5 - p.y / Hh) * menu.canvas.height, b = menu.hit(px, py);
    if (b >= 0) hov = b;
    if (p.z > 0.02) pokeArm.set(h, true);
    else if (p.z < 0.008 && pokeArm.get(h) !== false && b >= 0) { pokeArm.set(h, false); action(menu.buttons[b].act); pulse(h, 0.5, 30); }
  }
  menu.hover = hov;
}
Menu.prototype.hit = function (px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); };

// ---------- komputer: mysz ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, TABLE_H + 0.1, -0.5); controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.minDistance = 0.25; controls.maxDistance = 2.5; controls.enableDamping = true; controls.update();
const mouse = { down: false, x: 0, y: 0, moved: true, grab: null, turn: null, last: 0 };
const ray = new THREE.Raycaster();
function mouseRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  return ray.ray;
}
// promień myszy → punkt powierzchni plasteliny (świat) albo null
function clayHit(rr) {
  const o = toGrid(rr.origin), d = toGrid(rr.origin.clone().add(rr.direction)).sub(o).normalize();
  const t = clay.ray(o, d); if (t < 0) return null;
  return clay.group.localToWorld(clay.toLocal(o.clone().addScaledVector(d, t)));
}
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || renderer.xr.isPresenting) return;
  audio.resume();
  const rr = mouseRay(e);
  // menu 3D
  const mh = ray.intersectObject(menu.mesh, false)[0];
  if (mh) { const b = menu.hit(mh.uv.x * menu.canvas.width, (1 - mh.uv.y) * menu.canvas.height); if (b >= 0) action(menu.buttons[b].act); return; }
  const hit = clayHit(rr);
  mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true;
  if (hit && (e.shiftKey || e.ctrlKey)) { clay.snapshot(); mouse.grab = { G: clay.grabStart(toGrid(hit), 6 * cur.size), depth: hit.distanceTo(rr.origin) }; }
  else if (!hit) mouse.turn = e.clientX;
  else touchStart();
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!mouse.down) return;
  if (Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) > 1) mouse.moved = true;
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.turn !== null) { turn.rotation.y += (e.clientX - mouse.turn) * 0.01; mouse.turn = e.clientX; }
  if (mouse.grab) {
    const rr = mouseRay(e), w = rr.origin.clone().addScaledVector(rr.direction, mouse.grab.depth);
    cur.lastMoved = clay.grabMove(mouse.grab.G, toGrid(w));
  }
});
renderer.domElement.addEventListener('pointerup', () => { mouse.down = false; if (mouse.grab) clay.grabEnd(mouse.grab.G); mouse.grab = null; mouse.turn = null; });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
function desktopTick() {
  if (!mouse.down || mouse.grab || mouse.turn !== null) return 0;
  const t = now(); if (!mouse.moved && t - mouse.last < 0.12) return 0;
  mouse.moved = false; mouse.last = t;
  const rr = mouseRay({ clientX: mouse.x, clientY: mouse.y }), hit = clayHit(rr);
  if (!hit) return 0;
  const r = 0.012 * cur.size, p = hit.clone().addScaledVector(rr.direction, cur.tool === 'push' ? r * 0.45 : 0);
  return toolAt(p, p, r, cur.tool);
}
window.addEventListener('keydown', (e) => {
  audio.resume();
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { action('undo'); e.preventDefault(); return; }
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); if (n >= 1 && n <= PALETTE.length) action('color:' + (n - 1)); if (n === 0) action('color:9'); }
  if (e.code === 'KeyT') { const i = TOOLS.findIndex((t) => t[0] === cur.tool); action('tool:' + TOOLS[(i + 1) % TOOLS.length][0]); }
  if (e.code === 'BracketRight' || e.code === 'Equal') action('size:+');
  if (e.code === 'BracketLeft' || e.code === 'Minus') action('size:-');
  if (e.code === 'KeyQ') turn.rotation.y += 0.3; if (e.code === 'KeyE') turn.rotation.y -= 0.3;
  if (e.code === 'KeyN') action('shape:ball');
});

// ---------- pasek narzędzi HTML ----------
function buildDom() {
  const el = document.getElementById('tools'); if (!el) return;
  const b = (a, l, on, st = '') => `<button data-a="${a}" class="${on ? 'on' : ''}" style="${st}">${l}</button>`;
  el.innerHTML = `<div class="row">${TOOLS.map(([t, l]) => b('tool:' + t, l, cur.tool === t)).join('')}</div>`
    + `<div class="row">${PALETTE.map((c, i) => b('color:' + i, '', cur.color === i, `background:#${c.toString(16).padStart(6, '0')};width:30px;height:30px;padding:0`)).join('')}</div>`
    + `<div class="row">${b('size:-', '−')}<span>narzędzie ×${cur.size.toFixed(2)}</span>${b('size:+', '+')}${b('undo', `Cofnij (${clay.undo.length})`)}</div>`
    + `<div class="row">${SHAPES.map(([s, l]) => b('shape:' + s, l)).join('')}</div>`;
  el.querySelectorAll('[data-a]').forEach((x) => { x.onclick = () => action(x.dataset.a); });
}

// ---------- pętla ----------
const clock = new THREE.Clock();
let squish = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (cur.msgT > 0) cur.msgT -= dt;
  let moved = 0;
  if (renderer.xr.isPresenting) { for (const h of hands) moved += handTick(h, dt); pokeMenu(); renderHands(); }
  else { controls.update(); moved += desktopTick() + (cur.lastMoved || 0); cur.lastMoved = 0; }
  if (Math.abs(turnVel) > 0.01 && !hands.some((h) => h.grab && h.grab.kind === 'turn')) { turn.rotation.y += turnVel * dt; turnVel *= Math.exp(-dt * 2.5); } else if (Math.abs(turnVel) <= 0.01) turnVel = 0;
  squish = moved; audio.squish(moved, dt);
  clay.update(renderer.xr.isPresenting ? 40 : 1e9);
  menu.draw();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
rozgrzej(renderer, scene, camera);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// ---------- start ----------
let arMode = false;
async function startXR(ar) {
  try {
    audio.resume();
    const session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    arMode = ar;
    room.visible = !ar; table.visible = !ar; scene.background = ar ? null : BG;
    session.addEventListener('end', () => { document.body.classList.remove('in-xr'); room.visible = true; table.visible = true; scene.background = BG; stand.position.set(0, 0, -0.5); stand.rotation.y = 0; turn.position.y = TABLE_H; table.position.y = 0; menu.mesh.position.y = TABLE_H + 0.26; });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    if (ar) setTimeout(placeHere, 400);
  } catch (err) { console.error(err); alert('Nie udało się uruchomić VR: ' + err.message); }
}
(async () => {
  const bvr = document.getElementById('btn-vr'), bar = document.getElementById('btn-ar'), note = document.getElementById('xr-note');
  bvr.onclick = () => startXR(false); bar.onclick = () => startXR(true);
  document.getElementById('btn-start').onclick = () => { audio.resume(); document.getElementById('panel').classList.add('small'); };
  buildDom();
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — formuj myszą.' : 'WebXR wymaga HTTPS.'; bvr.disabled = bar.disabled = true; return; }
  const vr = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false), ar = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  bvr.disabled = !vr; bar.disabled = !ar; if (!vr) note.textContent = 'Brak gogli VR — formuj myszą.';
})();
scene.traverse((o) => { o.frustumCulled = false; });
window.__clay = { clay, cur, action, scene, camera, turn, controls, toolAt, toGrid, hands, THREE, N, H };
