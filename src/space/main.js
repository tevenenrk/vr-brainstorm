import * as THREE from 'three';
import { CanvasPanel } from '../hud.js';
import { metal } from '../szczegol.js';
import { Backdrop } from './backdrop.js';
import { Battle, SIDE_NAME, EL_NAME } from './battle.js';
import { fighterAGeo, fighterBGeo, FIGHTER, HULL_MAT } from './models.js';
import { SpaceAudio } from './audio.js';
import { Markers, SpeedDust, SHAPE } from './markers.js';
import { Troops } from './troops.js';
import { nowyLod, modeleKosmos } from '../modele.js';
import { BUTTON, SPOTS, walkable, BREACH, onDeck, inCommand } from './interior.js';
import { seatOf, PLAYER_SEAT } from './pods.js';
import { PackAssets, HERO_STEPS } from './packAssets.js';
import { makeSaber, setBlade, bladeEnds, segSeg2 } from './saber.js';
import { rozgrzej } from '../usprawnienia.js';

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const UP = new THREE.Vector3(0, 1, 0);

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
const back = new Backdrop(scene, SUN); back.wypal(renderer);
const battle = new Battle(scene);
const troops = new Troops(scene);
const lod = nowyLod('kosmos', { budzet: 140000 }); document.getElementById('btn-modele').style.display = 'none'; modeleKosmos(lod, { troops, scene });      // przełącza je „Modele z paczki” w menu
const audio = new SpaceAudio(camera, scene);
const markers = new Markers(scene);
const dust = new SpeedDust(scene);

const state = { mode: 'observe', side: 0, slow: false, msg: '', msgT: 0, throttle: 0.6, target: null, lockT: 0, locked: false, view: 0, chase: null, hurt: 0, shake: 0, beepT: 0,
  god: false, marks: true, squadN: 4, soldier: false, cmdOpen: false, cmdSel: -1, warnT: 0, threats: [], torpIn: [], footKills: 0, weapon: 'pistol', squadTotal: 0, pod: null, freeze: true, deep: false };
const foot = { c: null, hp: 100, hurtT: 0, cd: 0, ship: null, stepT: 0, mx: 0, my: 0, bladeK: 0, swingT: 0, swingCd: 0, prevA: V(), prevB: V(), tipSp: 0, whooshT: 0 };
function msg(t, d = 3) { state.msg = t; state.msgT = d; }
const SIDE_COL = [0xff7a5a, 0x7aff8a];

// ---------- kokpit (przestrzeń: oko pilota w (0,0,0), przód −Z) ----------
const cockpitRoot = new THREE.Group(); scene.add(cockpitRoot);
const STRUT = metal(new THREE.MeshLambertMaterial({ color: 0x3f444d }), { pl: [0.17], blysk: 0.35 }), PANEL = metal(new THREE.MeshLambertMaterial({ color: 0x2a2e36 }), { pl: [0.17], blysk: 0.35 });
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
// ekran na desce (radar, osłony, cel) — nisko, żeby nie zasłaniał widoku
class Dash extends CanvasPanel {
  constructor() { super(512, 320, 0.3); }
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
    const bar = (y, v, col, label) => { c.fillStyle = '#18222c'; c.fillRect(290, y, 200, 16); c.fillStyle = col; c.fillRect(290, y, 200 * Math.max(0, v), 16); c.fillStyle = '#c8e0f0'; c.font = '16px monospace'; c.fillText(label, 290, y - 4); };
    bar(30, s.shield, '#4aa8ff', s.god ? 'OSŁONY (NIEŚMIERT.)' : 'OSŁONY'); bar(72, s.hull, s.hull < 0.3 ? '#ff4a3a' : '#7ad06a', 'KADŁUB'); bar(114, s.thr, '#ffc04a', `CIĄG ${Math.round(s.speed)} m/s`);
    c.fillStyle = '#c8e0f0'; c.font = '17px monospace';
    c.fillText(`TORPEDY ${s.torps}  FLARY ${s.flares}`, 290, 160);
    c.fillStyle = s.locked ? '#ff5040' : '#c8e0f0'; c.fillText(s.tgt, 290, 186);
    c.fillStyle = '#c8e0f0'; c.fillText(s.tgt2, 290, 208);
    if (s.squad) { c.fillStyle = '#80ff9a'; c.fillText(s.squad, 290, 232); }
    if (s.warn) { c.fillStyle = Math.floor(performance.now() / 250) % 2 ? '#ff3020' : '#ffd040'; c.font = 'bold 20px monospace'; c.fillText(s.warn, 290, 262); }
    c.fillStyle = '#8aa0b0'; c.font = '15px monospace'; c.fillText(`ZESTRZ.: ${s.kills}`, 290, 300);
    this.tex.needsUpdate = true;
  }
}
const dash = new Dash();
cockpitRoot.add(dash.mesh); dash.mesh.position.set(0, -0.43, -0.44); dash.mesh.rotation.x = -0.9;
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

// ---------- panele: nadgarstek, komunikaty, menu, rozkazy ----------
class Wrist extends CanvasPanel {
  constructor() { super(520, 330, 0.15); }
  draw(s) {
    const key = JSON.stringify(s); if (key === this.last) return; this.last = key;
    const c = this.ctx;
    this.background('rgba(110,150,255,0.6)');
    c.fillStyle = '#e8f0ff'; c.font = 'bold 30px system-ui'; c.textAlign = 'left'; c.fillText('BITWA NA ORBICIE', 24, 46);
    c.font = '23px system-ui';
    for (const [i, t] of s.rows.entries()) { c.fillStyle = t.col; c.fillText(t.text, 24, 88 + i * 32); }
    c.fillStyle = '#a8b8d0'; c.font = '17px system-ui'; s.hints.forEach((h, i) => c.fillText(h, 24, 254 + i * 24));
    this.tex.needsUpdate = true;
  }
}
class Banner extends CanvasPanel {
  constructor() { super(900, 130, 0.9); this.mesh.material.depthTest = false; this.mesh.renderOrder = 9995; }
  draw(text, alarm) {
    const key = text + alarm; if (this.last === key) return; this.last = key;
    const c = this.ctx; c.clearRect(0, 0, 900, 130);
    if (text) { c.fillStyle = alarm ? 'rgba(80,6,6,0.75)' : 'rgba(4,10,24,0.6)'; this.roundRect(10, 15, 880, 100, 24); c.fill(); c.fillStyle = alarm ? '#ffd0c0' : '#e0ecff'; c.textAlign = 'center'; let fs = 40; c.font = `bold ${fs}px system-ui`; while (c.measureText(text).width > 840 && fs > 18) { fs -= 2; c.font = `bold ${fs}px system-ui`; } c.fillText(text, 450, 78); }
    this.tex.needsUpdate = true;
  }
}
class Menu extends CanvasPanel {
  constructor() { super(720, 1190, 0.62); this.buttons = []; this.hover = -1; this.mesh.visible = false; this.mesh.material.depthTest = false; this.mesh.renderOrder = 9996; }
  hit(px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); }
  draw(o) {
    const key = JSON.stringify([o, this.hover]); if (key === this.last) return; this.last = key;
    const c = this.ctx; this.background('#5a7ac8'); this.buttons = [];
    const btn = (x, y, w, h, label, act, accent) => { const i = this.buttons.length; this.buttons.push({ x, y, w, h, act }); c.fillStyle = this.hover === i ? '#d8e4ff' : accent || '#1a2440'; this.roundRect(x, y, w, h, 12); c.fill(); c.fillStyle = this.hover === i ? '#0a1430' : '#eef3ff'; c.font = 'bold 24px system-ui'; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 9, w - 10); c.textAlign = 'left'; };
    c.fillStyle = '#eef3ff'; c.font = 'bold 38px system-ui'; c.fillText('BITWA NA ORBICIE', 30, 56);
    let y = 80;
    btn(30, y, 320, 60, '✈ Pilotuj: Aurora', 'pilot:0', '#7a2a22'); btn(370, y, 320, 60, '✈ Pilotuj: Morok', 'pilot:1', '#2a5a2a'); y += 72;
    btn(30, y, 320, 60, '⚔ Żołnierz: Aurora', 'soldier:0', '#8a3a2a'); btn(370, y, 320, 60, '⚔ Żołnierz: Morok', 'soldier:1', '#2a6a3a'); y += 72;
    btn(30, y, 320, 60, '🪲 Desant: Aurora', 'desant:0', '#9a4a2a'); btn(370, y, 320, 60, '🪲 Desant: Morok', 'desant:1', '#2a7a4a'); y += 72;
    btn(30, y, 320, 56, `Oddział: ${o.squadN} ludzi`, 'squadN', '#3a4a2a'); btn(370, y, 320, 56, o.god ? 'Nieśmiertelność: WŁ.' : 'Nieśmiertelność: wył.', 'god', o.god ? '#8a6a1a' : '#3a3a3a'); y += 68;
    btn(30, y, 660, 56, o.mode === 'observe' ? '👁 Widz: zmień punkt widzenia' : '👁 Wyskocz — tryb widza', 'observe', '#2a3a6a'); y += 68;
    btn(30, y, 320, 56, `Krążowniki: ${o.n} na stronę`, 'cruisers', '#3a3a5a'); btn(370, y, 320, 56, o.slow ? 'Zwolnione: WŁ.' : 'Zwolnione: wył.', 'slow', '#4a3a2a'); y += 68;
    btn(30, y, 320, 56, o.marks ? 'Znaczniki: WŁ.' : 'Znaczniki: wył.', 'marks', '#2a4a5a'); btn(370, y, 320, 56, 'Wyśrodkuj kokpit', 'center', '#3a4a3a'); y += 68;
    btn(30, y, 320, 56, o.pack ? 'Modele z paczki: WŁ.' : 'Modele z paczki: wył.', 'pack', o.pack ? '#4a3a6a' : '#3a3a3a'); btn(370, y, 320, 56, `Pełne postacie: ${o.heroes}`, 'heroes', o.heroes > 4 ? '#7a4a1a' : '#4a3a6a'); y += 68;
    btn(30, y, 660, 56, o.freeze ? 'Bitwa za burtą: stoi, gdy jesteś w głębi statku' : 'Bitwa za burtą: toczy się zawsze', 'freeze', '#3a3a5a'); y += 68;
    btn(30, y, 320, 56, 'Restart bitwy', 'restart', '#5a2a2a'); btn(370, y, 320, 56, 'Zamknij menu', 'close'); y += 68;
    btn(30, y, 660, 56, '☰ Menu główne', 'menu', '#5a2a4a'); y += 78;
    c.font = '19px system-ui'; c.fillStyle = '#eef3ff';
    ['Pilot: wyciągnij ręce — kierownica. Lewa gałka: przesuw, prawa ↑↓: ciąg.', 'Prawy spust: lasery · lewy: torpeda · A: cel · klik lewej gałki: cel wzrokiem', 'X: flary; w hangarze X — lądowanie i wysiadanie (pieszo X — wsiadanie).', 'Klik prawej gałki: rozkazy dla oddziału (gałką wybierasz).', 'Pieszo: L gałka — chód, P spust — strzał, A — pistolet/miecz świetlny.', 'Desant: lecisz w kabinie łodzi, po wbiciu w burtę biegniesz z 19 żołnierzami.', 'W kabinie łodzi X — odlot do swojego hangaru.'].forEach((l, i) => c.fillText(l, 30, y + i * 27));
    this.tex.needsUpdate = true;
  }
}
// panel rozkazów: wybór wychyleniem prawej gałki
class Cmd extends CanvasPanel {
  constructor() { super(560, 420, 0.32); this.mesh.visible = false; this.mesh.material.depthTest = false; this.mesh.renderOrder = 9997; }
  draw(title, opts, sel) {
    const key = JSON.stringify([title, opts, sel]); if (key === this.last) return; this.last = key;
    const c = this.ctx; c.clearRect(0, 0, 560, 420);
    c.fillStyle = 'rgba(6,12,24,0.84)'; this.roundRect(4, 4, 552, 412, 30); c.fill();
    c.fillStyle = '#cfe0ff'; c.font = 'bold 25px system-ui'; c.textAlign = 'center'; c.fillText(title, 280, 44);
    const pos = [[280, 110], [148, 222], [412, 222], [280, 334]], arrows = ['▲', '◀', '▶', '▼'];
    opts.forEach((o, i) => { const [x, y] = pos[i]; c.fillStyle = sel === i ? '#ffd040' : '#22304e'; this.roundRect(x - 125, y - 36, 250, 72, 16); c.fill(); c.fillStyle = sel === i ? '#101010' : '#eef3ff'; c.font = 'bold 21px system-ui'; c.fillText(arrows[i] + ' ' + o, x, y + 8); });
    this.tex.needsUpdate = true;
  }
}
// pasek pieszo (VR): zdrowie, broń, oddział — nisko w polu widzenia
class FootHud extends CanvasPanel {
  constructor() { super(760, 70, 0.34); this.mesh.material.depthTest = false; this.mesh.renderOrder = 9994; this.mesh.visible = false; }
  draw(t) {
    if (t === this.last) return; this.last = t;
    const c = this.ctx; c.clearRect(0, 0, 760, 70); c.fillStyle = 'rgba(4,10,24,0.55)'; this.roundRect(4, 4, 752, 62, 18); c.fill();
    c.fillStyle = '#d8ffe0'; c.textAlign = 'center'; c.font = 'bold 30px system-ui'; c.fillText(t, 380, 46);
    this.tex.needsUpdate = true;
  }
}
const wrist = new Wrist(), banner = new Banner(), menu = new Menu(), cmd = new Cmd(), footHud = new FootHud();
camera.add(footHud.mesh); footHud.mesh.position.set(0, -0.3, -0.85); footHud.mesh.rotation.x = -0.35;
camera.add(banner.mesh); banner.mesh.position.set(0, 0.24, -1.4);
camera.add(cmd.mesh); cmd.mesh.position.set(0, -0.04, -0.6);
rig.add(menu.mesh); // leci razem z graczem — w przestrzeni sceny statek odlatywałby od menu
document.getElementById('hud').appendChild(wrist.canvas);

// ---------- pistolet laserowy ----------
function pistolMesh(side) {
  const g = new THREE.Group(), dk = new THREE.MeshLambertMaterial({ color: 0x2a2c32 }), lt = new THREE.MeshLambertMaterial({ color: side ? 0x4a5a4a : 0xc8ccd4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.17), lt); body.position.set(0, 0.012, -0.05); g.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.12, 10).rotateX(Math.PI / 2), dk); barrel.position.set(0, 0.018, -0.18); g.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.04), dk); grip.position.set(0, -0.04, 0.01); grip.rotation.x = 0.3; g.add(grip);
  const cell = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.016, 0.06), new THREE.MeshBasicMaterial({ color: side ? 0x50ff70 : 0xff5040, toneMapped: false })); cell.position.set(0, 0.042, -0.04); g.add(cell);
  g.userData.muzzle = new THREE.Vector3(0, 0.018, -0.25);
  g.visible = false;
  return g;
}
const pistols = [pistolMesh(0), pistolMesh(1)];
const deskPistol = pistolMesh(0); camera.add(deskPistol); deskPistol.position.set(0.16, -0.15, -0.32); deskPistol.scale.setScalar(1.2);
// modele z paczki ASSETY_VR: flota w tle, meteory, pistolet, pełne postacie żołnierzy przy graczu
const pack = new PackAssets(scene, renderer);
try { const n = parseInt(localStorage.getItem('space.heroMax'), 10); if (HERO_STEPS.includes(n)) pack.heroMax = n; } catch (e) { /* bez pamięci przeglądarki */ }
pack.onAdapt = (n) => msg(n ? `Płynność: mniej pełnych postaci żołnierzy (${n})` : 'Płynność: żołnierze z paczki wyłączeni, flota zostaje', 3);
pack.load().then(() => { for (const p of [...pistols, deskPistol]) packPistol(p, pack.pistolClone()); packPistols(pack.on); }).catch((e) => console.warn('ASSETY_VR: nie wczytano modeli', e));
// pistolet z paczki w miejsce brył; ogniwo w kolorze strony zostaje na zamku
function packPistol(g, o) {
  if (!o) return;
  const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(V());
  o.rotation.y = Math.PI; o.position.set(0, -0.09 - bb.min.y + 0, -0.07); g.add(o); g.userData.pack = o;
  g.userData.muzzle0 = g.userData.muzzle.clone(); g.userData.muzzlePack = new THREE.Vector3(0, -0.09 + sz.y * 0.82, -0.07 - sz.z / 2 - 0.01);
}
function packPistols(on) {
  for (const g of [...pistols, deskPistol]) {
    if (!g.userData.pack) continue;
    for (let i = 0; i < 3; i++) g.children[i].visible = !on;
    g.userData.pack.visible = on;
    g.userData.muzzle.copy(on ? g.userData.muzzlePack : g.userData.muzzle0);
    g.children[3].visible = !on;          // ogniwo w kolorze strony tylko przy pistolecie z brył
  }
}
// ---------- miecz świetlny (druga broń pieszo) ----------
const SABER_COL = 0x3aa8ff;
const vrSaber = makeSaber(SABER_COL); vrSaber.rotation.x = 0.8; vrSaber.visible = false; setBlade(vrSaber, 0);
const deskSaber = makeSaber(SABER_COL); camera.add(deskSaber); deskSaber.visible = false; setBlade(deskSaber, 0);
// pozy miecza na komputerze: [x, y, z, rotX, rotY, rotZ]
const DESK_POSE = { idle: [0.2, -0.22, -0.42, 1.05, 0.35, 0.15], raised: [0.3, -0.05, -0.3, 1.7, -0.6, -0.4], end: [-0.15, -0.3, -0.5, -0.35, 0.9, 0.5], block: [0.05, -0.14, -0.5, 0.15, 0, 1.45] };
function pistolVis(on) {
  const r = handBy('right'), xr = renderer.xr.isPresenting, sab = state.weapon === 'saber';
  for (const [k, p] of pistols.entries()) { if (r && p.parent !== r.c) r.c.add(p); p.visible = on && xr && k === state.side && !sab; }
  if (r && vrSaber.parent !== r.c) r.c.add(vrSaber);
  vrSaber.visible = on && xr && sab;
  deskPistol.visible = on && !xr && !sab; deskSaber.visible = on && !xr && sab;
  deskPistol.children[3].material.color.setHex(state.side ? 0x50ff70 : 0xff5040);
}
function switchWeapon() {
  if (state.mode !== 'foot') return;
  state.weapon = state.weapon === 'saber' ? 'pistol' : 'saber';
  if (state.weapon === 'saber') { foot.bladeK = 0; audio.ui('ignite', 0.7); msg('Miecz świetlny — tnij przeciwników, zasłaniaj się przed strzałami', 2.5); }
  else { audio.ui('retract', 0.6); msg('Pistolet laserowy', 1.2); }
  pistolVis(true);
  const r = handBy('right'); pulse(r, 0.5, 60);
}

// ---------- kontrolery ----------
const hands = [0, 1].map((i) => {
  const c = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
  rig.add(c, grip);
  const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V().set(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff }));
  ray.scale.z = 2; ray.visible = false; c.add(ray);
  const glove = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.1), new THREE.MeshLambertMaterial({ color: 0x3a3a40 })); grip.add(glove);
  const h = { i, c, grip, ray, source: null, hand: null, trigger: false, squeeze: false, prev: [], hold: null, q0: Q(), p0: V(), flick: false };
  c.addEventListener('connected', (e) => { h.source = e.data; h.hand = e.data.handedness; if (h.hand === 'left') grip.add(wrist.mesh); if (state.mode === 'foot') pistolVis(true); });
  c.addEventListener('disconnected', () => { h.source = null; });
  c.addEventListener('selectstart', () => {
    audio.resume(); h.trigger = true;
    if (menu.mesh.visible && h.hand === 'right') { if (menu.hover >= 0) menuAction(menu.buttons[menu.hover].act); h.blockFire = true; return; }
    if (state.cmdOpen) { toggleCmd(false); h.blockFire = true; return; }
    if (h.hand === 'left' && state.mode === 'pilot') fireTorpedo();
    if (h.hand === 'right' && state.mode === 'foot') { const o = h.c.getWorldPosition(V()), d = V().set(0, 0, -1).applyQuaternion(h.c.getWorldQuaternion(Q())); if (rayButton(o, d)) h.blockFire = true; }
  });
  c.addEventListener('selectend', () => { h.trigger = false; h.blockFire = false; });
  c.addEventListener('squeezestart', () => { audio.resume(); h.squeeze = true; grabControl(h); });
  c.addEventListener('squeezeend', () => { h.squeeze = false; h.hold = null; });
  return h;
});
wrist.mesh.position.set(0, 0.03, 0.1); wrist.mesh.rotation.x = -1.1;
function pulse(h, v, ms) { const a = h?.source?.gamepad?.hapticActuators?.[0]; if (a) a.pulse(Math.min(1, v), ms); }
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
function cockpitQ(h) { return cockpitRoot.getWorldQuaternion(Q()).invert().multiply(h.c.getWorldQuaternion(Q())); }

// ---------- „kierownica”: obie ręce wyciągnięte przed siebie na wysokości barków ----------
// Kierunek, w który wskazują dłonie = gdzie leci statek, przekręcenie dłoni jak koła = przechył.
const yoke = { on: false, p: 0, y: 0, r: 0, cand: 0, told: false };
const yokeMesh = (() => {
  const g = new THREE.Group(); g.visible = false; cockpitRoot.add(g);
  const mat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 48), mat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 0.06), mat));
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.07), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); mark.position.y = 1; g.add(mark);
  return g;
})();
const curve = (x, full, dead) => { const a = Math.max(0, Math.abs(x) - dead) / (full - dead); return Math.sign(x) * Math.min(1, a) ** 1.25; };
function updateYoke(dt) {
  const L = handBy('left'), R = handBy('right');
  const ok = state.mode === 'pilot' && !menu.mesh.visible && !state.cmdOpen && L?.source && R?.source && !L.hold && !R.hold;
  let on = false;
  if (ok) {
    const inv = cockpitRoot.matrixWorld.clone().invert();
    const head = camera.getWorldPosition(V()).applyMatrix4(inv);
    const pl = handInCockpit(L), pr = handInCockpit(R);
    const reach = Math.min(head.z - pl.z, head.z - pr.z), span = pr.x - pl.x, low = Math.min(pl.y, pr.y) - head.y, lvl = Math.abs(pl.y - pr.y);
    // ręce naprawdę wyciągnięte: daleko przed głową, nie niżej niż mostek, rozstawione jak na kierownicy
    const cond = yoke.on ? reach > 0.3 && low > -0.62 && span > 0.15 && span < 1.1 && lvl < 0.5
      : reach > 0.4 && low > -0.48 && span > 0.22 && span < 1.0 && lvl < 0.4;
    yoke.cand = cond ? yoke.cand + dt : 0;
    on = cond && (yoke.on || yoke.cand > 0.25);
    if (on) {
      const d = V().set(0, 0, -1).applyQuaternion(cockpitQ(L)).add(V().set(0, 0, -1).applyQuaternion(cockpitQ(R))).normalize();
      const elev = Math.atan2(d.y, Math.hypot(d.x, d.z)), azim = Math.atan2(d.x, -d.z);
      const ax = pr.clone().sub(pl), turn = Math.atan2(ax.y, ax.x);          // >0: prawa dłoń wyżej
      const k = 1 - Math.exp(-dt * 14);
      yoke.p += (curve(elev, 0.5, 0.06) - yoke.p) * k;
      yoke.y += (curve(azim, 0.5, 0.06) - yoke.y) * k;
      yoke.r += (curve(-turn, 0.65, 0.07) - yoke.r) * k;
      const mid = pl.clone().add(pr).multiplyScalar(0.5), xA = ax.clone().normalize();
      const zA = d.clone().negate().addScaledVector(xA, d.dot(xA)).normalize(), yA = V().crossVectors(zA, xA);
      yokeMesh.position.copy(mid); yokeMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
      yokeMesh.scale.setScalar(Math.max(0.1, ax.length() / 2));
      if (!yoke.on) { pulse(L, 0.4, 40); pulse(R, 0.4, 40); if (!yoke.told) { yoke.told = true; msg('Kierownica: wskazuj dłońmi kierunek, obracaj jak kołem', 2.5); } }
    }
  } else yoke.cand = 0;
  if (!on) { yoke.p = yoke.y = yoke.r = 0; }
  yoke.on = on; yokeMesh.visible = on;
}

// ---------- tryby: widz / pilot / pieszo ----------
const camW = () => camera.getWorldPosition(V());
function leaveFoot() { troops.player = null; troops.saber = null; troops.playerBlock = false; foot.c = null; pistolVis(false); audio.loop('hum', 'hum', 0); }
function setObserver(at, lookAt) {
  state.mode = 'observe'; state.chase = null; toggleCmd(false);
  if (battle.player) { const p = battle.player; p.player = false; p.strafe.x = p.strafe.y = 0; if (!p.parked) p.hp = Math.min(p.hp, 28); battle.player = null; }
  leaveFoot();
  if (state.pod) { state.pod.player = false; state.pod = null; }
  cockpits.forEach((c) => { c.g.visible = false; }); dash.mesh.visible = false;
  yokeMesh.visible = false; yoke.on = false;
  scene.attach(rig);
  rig.position.copy(at || V().set(2200, 700, 300)); rig.quaternion.identity(); rig.scale.set(1, 1, 1);
  const L = lookAt || V();
  if (!renderer.xr.isPresenting) { camera.position.set(0, 0, 0); const d = L.clone().sub(rig.position).normalize(); look.yaw = Math.atan2(-d.x, -d.z); look.pitch = Math.asin(clamp(d.y)); }
  else { const d = L.clone().sub(rig.position); rig.rotation.y = Math.atan2(-d.x, -d.z); }
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
}
const VIEWS = [
  { name: 'Panorama bitwy', p: [2300, 700, 200], t: [0, 0, 0] },
  { name: 'Przy krążowniku Aurora', p: [-520, 160, 1500], t: [0, 0, 0] },
  { name: 'Przy krążowniku Morok', p: [560, -120, -1550], t: [0, 0, 0] },
  { name: 'W środku walki', p: [120, 60, 180], t: [0, 0, -400] },
  { name: 'Hangar Aurory', hangar: 0 },
  { name: 'Hangar Moroka', hangar: 1 },
  { name: 'Za myśliwcem', chase: true },
];
function nextView() {
  state.view = (state.view + 1) % VIEWS.length;
  const v = VIEWS[state.view];
  if (v.chase) {
    const fl = battle.fighters.filter((x) => x.alive && !x.parked && !x.land), f = fl[(Math.random() * fl.length) | 0];
    if (!f) return nextView();
    setObserver(f.pos.clone(), f.pos.clone().add(f.fwd)); state.chase = f;
  } else if (v.hangar !== undefined) {
    const c = battle.cruisers.find((x) => x.side === v.hangar && !x.pieces);
    if (!c) return nextView();
    setObserver(battle.fromInt(c, V().set(-30, 14, -150)), battle.fromInt(c, V().set(0, 6, 10)));
  } else setObserver(V().fromArray(v.p), V().fromArray(v.t));
  msg(v.name, 2);
}
function ownCruiser(side) { return battle.cruisers.find((x) => x.side === side && x.alive && x.arriveT > 1.5 && !x.pieces); }
// przygotuj statek do lotu przez gracza i wsadź gracza do kokpitu
function takeSeat(f) {
  if (!f.mine) { f.mine = true; f.hp = 100; f.shield = f.maxShield = 60; f.torps = 6; f.flares = 12; }
  f.player = true; f.squad = false; f.decor = false; f.ai.mode = 'player';
  battle.player = f; state.side = f.side; state.mode = 'pilot'; state.throttle = f.parked ? 0 : 0.6;
  state.target = null; state.lockT = 0; state.locked = false; state.chase = null;
  leaveFoot();
  cockpits.forEach((c, k) => { c.g.visible = k === f.side; }); dash.mesh.visible = true;
  cockpitRoot.position.copy(f.pos); cockpitRoot.quaternion.copy(f.q); cockpitRoot.updateMatrixWorld(true);
  cockpitRoot.add(rig); rig.scale.set(1, 1, 1);
  recenter();
}
function pilot(side) {
  menu.mesh.visible = false;
  if (battle.player || state.mode === 'foot') setObserver(camW());
  // gracz zawsze zaczyna w hangarze swojego krążownika
  for (const f of battle.fighters) if (f.squad && f.side !== side) f.squad = false;
  const c = ownCruiser(side);
  let f = null;
  if (c) { let i = c.spots[0] && c.spots[0].alive ? battle.freeSpot(c, { x: 0, z: 4 }) : 0; if (i >= 0) f = battle.spawnParked(c, i); }
  if (!f) { const pose = battle.slotPose(side, 0); f = battle.spawnFighter(side, pose.p.clone().add(V().set(0, 200, side ? 400 : -400)), pose.q); f.ai.mode = 'player'; }
  takeSeat(f);
  if (f.parked) msg('Siedzisz w myśliwcu w hangarze — pchnij prawą gałkę do przodu (W), aby wystartować', 5);
  else msg(`Pilotujesz myśliwiec ${FIGHTER[side].name} — powodzenia!`, 3);
}
// tryb żołnierza: nowa bitwa, Ty i oddział w myśliwcach w hangarze
function soldierStart(side) {
  restart(true);
  state.soldier = true;
  pilot(side);
  const c = battle.player?.parked;
  if (!c) return;
  let k = 0;
  for (let i = 1; i < SPOTS.length && k < state.squadN; i++) {
    if (c.spots[i]) continue;
    const f = battle.spawnParked(c, i); f.squad = true; f.squadIdx = k++; f.hp = 80; f.shield = 60; f.ai.torp = 2;
  }
  state.squadTotal = k;
  battle.squadCmd = { mode: 'cover', target: null, cruiser: null };
  msg(`Tryb żołnierza: oddział (${k}) czeka w myśliwcach. Startuj — polecą za Tobą. Klik prawej gałki — rozkazy`, 7);
}
// tryb desantu: gracz siedzi w kabinie łodzi desantowej („kleszcza”) z 19 żołnierzami
function seatInPod(pod) {
  state.mode = 'pod'; state.pod = pod; pod.player = true; state.target = null;
  cockpits.forEach((k) => { k.g.visible = false; }); dash.mesh.visible = false; yokeMesh.visible = false; yoke.on = false;
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
  const st = seatOf(PLAYER_SEAT);
  pod.g.add(rig); rig.scale.set(1, 1, 1);
  rig.position.set(st.x, 0, st.z); rig.rotation.set(0, st.yaw, 0);
  if (renderer.xr.isPresenting) rig.position.sub(V().set(camera.position.x, 0, camera.position.z).applyAxisAngle(UP, st.yaw));
  else { camera.position.set(0, 1.25, 0); look.yaw = 0; look.pitch = -0.05; }
}
function desantStart(side) {
  restart(true);
  menu.mesh.visible = false;
  state.side = side; state.footKills = 0;
  const c = ownCruiser(side), t = battle.cruisers.find((x) => x.side !== side && x.alive);
  if (!c || !t) { msg('Brak krążowników do desantu', 2); return; }
  const pod = battle.launchPod(c, t, true);
  if (!pod) { msg('Nie udało się wystrzelić łodzi', 2); return; }
  c.podT = rnd(50, 70);
  seatInPod(pod);
  msg(`Łódź desantowa wystrzelona! Lecisz z 19 żołnierzami na krążownik ${SIDE_NAME[t.side]}`, 5);
}
// łódź, w której kabinie stoi gracz (pieszo)
function podCabinHere() {
  const c = foot.c, P = troops.player; if (!c || !P) return null;
  for (const b of BREACH) {
    const pod = c.breach[b.k];
    if (pod && pod.side === state.side && Math.abs(P.pos.z - b.z) < 2.2 && b.s * (P.pos.x - b.x) > 0.6) return pod;
  }
  return null;
}
// odlot łodzią: kabina odrywa się od burty i wraca do własnego hangaru
function evacuate(pod) {
  const c = foot.c;
  const b = BREACH[pod.k];
  for (const s of troops.list) if (s.c === c && Math.abs(s.pos.z - b.z) < 2.2 && b.s * (s.pos.x - b.x) > 0) troops.remove(s);
  leaveFoot();
  battle.undockPod(pod);
  if (!pod.home) { msg('Nie ma dokąd wracać — Twój krążownik zniszczony', 3); }
  seatInPod(pod); pod.crew.visible = false;
  audio.ui('launch', 0.8);
  msg('Odrywamy się od burty — kurs na własny hangar!', 4);
}
// wysiadanie w hangarze: gracz staje obok statku z pistoletem laserowym
function placeRig(c, x, z, yaw) {
  c.intG.add(rig); rig.scale.set(1, 1, 1);
  rig.position.set(x, 0, z); rig.rotation.set(0, yaw, 0);
  if (renderer.xr.isPresenting) rig.position.sub(V().set(camera.position.x, 0, camera.position.z).applyAxisAngle(UP, yaw));
  else { camera.position.set(0, 1.7, 0); look.yaw = 0; look.pitch = 0; }
}
function enterFoot(c, ship, at) {
  toggleCmd(false);
  if (state.pod) { state.pod.player = false; state.pod = null; }
  if (battle.player) { battle.player.player = false; battle.player.strafe.x = battle.player.strafe.y = 0; battle.player = null; }
  state.mode = 'foot'; state.target = null;
  foot.c = c; foot.ship = ship; foot.hp = 100; foot.hurtT = 0; foot.cd = 0; foot.prevA.set(0, 0, 0); foot.prevB.set(0, 0, 0); foot.bladeK = 0; foot.tipSp = 0;
  cockpits.forEach((k) => { k.g.visible = false; }); dash.mesh.visible = false; yokeMesh.visible = false; yoke.on = false;
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
  const p = ship ? ship.parkP : V().set(0, 0, 0);
  let x = p.x + (p.x > 0 ? -7 : 7), z = p.z + 1, yaw = Math.PI;
  if (!walkable(x, z, 0.4)) { x = p.x; z = p.z + 7; }
  if (at) { x = at.x; z = at.z; yaw = at.yaw; }
  placeRig(c, x, z, yaw);
  troops.player = { c, pos: V().set(x, 0, z), head: V().set(x, 1.6, z), side: state.side, alive: true, yaw };
  pistolVis(state.weapon === 'pistol');
  if (!at) msg(c.side === state.side ? 'Wysiadłeś w swoim hangarze. X przy myśliwcu — wsiadanie' : 'Hangar wroga! Centrum dowodzenia jest na końcu głównego korytarza — wciśnij czerwony przycisk', 5);
}
function tryBoard() {
  const c = foot.c, P = troops.player; if (!c || !P) return;
  let best = null, bd = 8;
  for (const f of battle.fighters) {
    if (!f.alive || f.parked !== c || f.side !== state.side || (f.squad && !f.decor)) continue;
    const d = Math.hypot(f.parkP.x - P.pos.x, f.parkP.z - P.pos.z); if (d < bd) { bd = d; best = f; }
  }
  if (!best) { msg('Podejdź bliżej do swojego myśliwca (zielony znacznik)', 2); return; }
  audio.ui('button', 0.5);
  takeSeat(best);
  msg('W kokpicie — pchnij prawą gałkę do przodu, aby wystartować', 3);
}
function footDie(text) {
  const c = foot.c;
  const at = c && !c.pieces ? battle.fromInt(c, V().set(40, 20, -220)) : camW(), lk = c ? c.pos.clone() : V();
  setObserver(at, lk);
  msg(text, 5); audio.ui('hit', 1);
}
function recenter() {
  if (state.mode !== 'pilot') return;
  if (renderer.xr.isPresenting) {
    rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0);
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    rig.quaternion.setFromAxisAngle(UP, -e.y);
    rig.position.copy(camera.position).applyQuaternion(rig.quaternion).negate();
  } else { rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.position.set(0, 0, 0); }
}

// ---------- zdarzenia bitwy: dźwięki, komunikaty ----------
battle.on.laser = (p, side, owner, heavy) => {
  if (owner && owner.player) { audio.ui(side ? 'laserB' : 'laserA', 0.3, rnd(0.95, 1.05)); return; }
  const d = p.distanceTo(camW());
  if (heavy) { if (d < 2500) audio.play('heavy', p, 1, 1, 150, 0.15); return; }
  if (d < 500) audio.play(owner && owner.turrets ? 'turret' : side ? 'laserB' : 'laserA', p, 0.6, 1, 25, 0.05);
};
battle.on.boom = (p, size) => {
  const d = p.distanceTo(camW());
  if (size > 100) audio.play('bigboom', p, 1.5, 1, 800, 0.2);
  else if (d < 1800) audio.play('boom', p, Math.min(1.3, 0.4 + size / 30), size > 20 ? 0.8 : 1.1, size * 3, 0.06);
  if (state.mode !== 'observe' && d < size * 6) { state.shake = Math.max(state.shake, 0.5 * (1 - d / (size * 6))); for (const h of hands) pulse(h, 0.4, 60); }
};
battle.on.hit = (p) => { if (p.distanceTo(camW()) < 200) audio.play('hit', p, 0.8, 1, 10, 0.04); };
battle.on.flyby = (f) => audio.play('flyby', f.pos, 1.2, rnd(0.9, 1.1), 20, 0.2);
battle.on.launch = (f, c) => { if (c.pos.distanceTo(camW()) < 900) audio.play('launch', f.pos, 0.8, 1, 60, 0.3); };
battle.on.takeoff = (f, c) => {
  // gracz odlatuje z abordowanego krążownika — oddział wraca do myśliwców i leci za nim
  if (f.player && battle.squadCmd.mode === 'board' && battle.squadCmd.cruiser === c) { battle.squadCmd = { mode: 'cover', target: null, cruiser: null }; msg('Oddział: wracamy do maszyn, osłaniamy Cię!', 3); }
  if (f.pos.distanceTo(camW()) < 300) audio.play('launch', f.pos, f.player ? 1.2 : 0.7, 1.1, 30, 0.1); };
battle.on.landing = (f) => { if (f.pos.distanceTo(camW()) < 300) audio.play('land', f.pos, 1, 1, 30, 0.1); };
battle.on.torpedo = (f, target) => { audio.play('torpedo', f.pos, f.player ? 1 : 0.7, 1, 30, 0.1); if (target && target === battle.player) { audio.ui('missile', 0.6); msg('TORPEDA LECI W CIEBIE! X — flary', 2.5); } };
battle.on.flares = (f) => { audio.ui('flare', 0.8); msg('Flary!', 1); };
battle.on.playerHit = (dmg, shieldOnly) => {
  state.hurt = Math.min(1, state.hurt + (shieldOnly ? 0.1 : 0.35)); state.shake = Math.max(state.shake, shieldOnly ? 0.15 : 0.4);
  audio.ui(shieldOnly ? 'shield' : 'hit', shieldOnly ? 0.6 : 0.9);
  for (const h of hands) pulse(h, shieldOnly ? 0.3 : 0.9, shieldOnly ? 40 : 120);
};
battle.on.playerDead = (f) => {
  setObserver(f.pos.clone().add(V().set(40, 25, 60)), f.pos.clone());
  msg(state.soldier ? 'Zestrzelony! Oddział walczy dalej. Menu (Y/B) → Pilotuj, by wrócić' : 'Zestrzelony! Menu (Y/B) → Pilotuj, by wrócić do walki', 5);
  audio.ui('bigboom', 0.8);
};
battle.on.cruiserDown = (c, why) => {
  const n = SIDE_NAME[c.side];
  msg(why === 'reactor' ? `Reaktor trafiony — krążownik ${n} eksploduje!` : why === 'self' ? `Autodestrukcja — krążownik ${n} wylatuje w powietrze!` : `Krążownik ${n} niszczeje!`, 4);
};
battle.on.coreHit = (c, by) => { if (by && by.player) { msg('TRAFIENIE W SAM RDZEŃ REAKTORA!', 4); audio.ui('locked', 0.7); } };
battle.on.element = (e) => { if (e === state.target) msg(`Zniszczono: ${EL_NAME[e.kind]}`, 2); };
battle.on.arrive = (c) => { audio.play('warp', c.pos, 1.5, 1, 600, 0.5); msg(`Posiłki: nowy krążownik ${SIDE_NAME[c.side]} wyskakuje z nadprzestrzeni`, 4); };
battle.on.added = (c) => troops.populate(c);
battle.on.podRoom = () => troops.list.length < 230;
battle.on.podLaunch = (pod) => {
  if (pod.g.position.distanceTo(camW()) < 900) audio.play('launch', pod.pos, 1, 0.75, 60, 0.3);
  if (!pod.player && (state.mode === 'observe' || state.mode === 'pilot')) msg(`${SIDE_NAME[pod.side]} wystrzeliwuje łódź desantową w krążownik ${SIDE_NAME[pod.to.side]}!`, 3);
};
battle.on.podRam = (pod) => { if (pod.player) { msg('Taran! Trzymaj się!', 2); audio.ui('warn', 0.6); } };
battle.on.podHit = (pod) => { if (pod === state.pod) { state.shake = Math.max(state.shake, 0.3); state.hurt = Math.min(1, state.hurt + 0.1); audio.ui('hit', 0.5); for (const h of hands) pulse(h, 0.5, 60); } };
battle.on.podLost = (pod) => {
  if (pod === state.pod) { state.pod = null; setObserver(pod.center.clone().add(V().set(60, 30, 80)), pod.center.clone()); msg('Łódź desantowa zestrzelona! Menu → Desant, żeby spróbować jeszcze raz', 5); audio.ui('bigboom', 0.8); }
  else if (state.mode !== 'foot' && pod.center.distanceTo(camW()) < 1500) msg(`Łódź desantowa ${SIDE_NAME[pod.side]} zestrzelona`, 2);
};
battle.on.podDocked = (pod, t) => {
  troops.spawnAssault(t, pod.side, pod.k, pod.player ? 19 : 20);
  if (pod === state.pod) {
    // gracz wstaje z ławki w kabinie wbitej w burtę
    const st = seatOf(PLAYER_SEAT), w = pod.g.localToWorld(V().set(st.x, 0, st.z)), p = battle.toInt(t, w), b = BREACH[pod.k];
    state.pod = null; pod.player = false;
    enterFoot(t, null, { x: p.x, z: p.z, yaw: b.s * Math.PI / 2 });
    state.shake = 0.8; for (const h of hands) pulse(h, 1, 200);
    msg('Kleszcz wbił się w burtę! Biegnij z oddziałem korytarzami do centrum dowodzenia (żółty znacznik)', 6);
  } else if (foot.c === t) msg(t.side === state.side ? 'Wróg wbił łódź desantową w naszą burtę! Desant w korytarzach!' : 'Nasza łódź desantowa przebiła burtę — posiłki!', 4);
};
battle.on.podHome = (pod, home) => {
  if (pod !== state.pod) return;
  state.pod = null;
  enterFoot(home, null, { x: 0, z: 2, yaw: Math.PI });
  msg('Wróciłeś łodzią do własnego hangaru. X przy myśliwcu — wsiadanie', 5);
};
battle.on.reset = () => troops.clear();
battle.on.removed = (c) => troops.clearCruiser(c);
battle.on.selfDestruct = (c) => { audio.ui('klaxon', 0.8); troops.alarm(c, state.side); for (const h of hands) pulse(h, 0.8, 200); };
battle.on.blast = (c) => {
  if (foot.c === c) { if (state.god) { footDie('Krążownik wybuchł — nieśmiertelność wyrzuciła Cię w kosmos'); } else footDie('Zginąłeś razem z krążownikiem — trzeba było szybciej uciekać!'); }
  troops.clearCruiser(c);
};
battle.on.landed = (f, c) => {
  if (f.player) {
    enterFoot(c, f);
    // lądujesz u wroga przy rozkazie osłony — oddział leci za Tobą do tego samego hangaru
    if (c.side !== state.side && state.squadTotal && !(battle.squadCmd.mode === 'board' && battle.squadCmd.cruiser === c)) {
      const n = squadAlive();
      if (n) { battle.squadCmd = { mode: 'board', target: null, cruiser: c }; msg(`Hangar wroga! Oddział (${n}) leci za Tobą — zielone znaczniki`, 4); }
      else msg('Hangar wroga! Nie masz już oddziału — jesteś sam', 4);
    }
    return;
  }
  if (f.squad) {
    const s = troops.spawnSquad(c, f, f.side, f.squadIdx || 0); f.trooper = s; f.boarded = true;
    const n = troops.list.filter((x) => x.role === 'squad' && x.alive && x.c === c).length;
    msg(foot.c === c ? `Oddział wylądował — ${n} ${n === 1 ? 'żołnierz idzie' : 'żołnierzy idzie'} do Ciebie` : `Oddział w hangarze wroga: ${n}. Wyląduj tam też (X)`, 3);
  }
};
battle.on.reboard = (f) => { const s = f.trooper; if (s && s.alive) { troops.remove(s); f.trooper = null; } else { f.decor = true; f.squad = false; } };
// żołnierze
troops.on.shot = (c, p, side, owner) => {
  if (owner === 'player') { audio.ui('pistol', 0.45, rnd(0.95, 1.05)); return; }
  const w = battle.fromInt(c, p); if (w.distanceTo(camW()) < 150) audio.play('zap', w, 0.6, rnd(0.9, 1.15), 6, 0.03);
};
troops.on.hit = (c, p) => battle.fx.spark(battle.fromInt(c, p), 3, false, 0.08);
troops.on.impact = (c, p, side) => { if (Math.random() < 0.5) battle.fx.ball(battle.fromInt(c, p), 0.25, 0.15, null, side === 0 ? false : true, 0.8); };
troops.on.kill = (s, b) => {
  if (b && b.owner === 'player') state.footKills++;
  if (s.role === 'squad') { const n = squadAlive(); msg(n ? `Oddział: straciliśmy żołnierza! Zostało ${n}/${state.squadTotal}` : 'Oddział rozbity — nikt nie przeżył', 3); }
  if (s.role === 'duelist' && foot.c === s.c) msg('Szermierz pokonany!', 2.5);
};
const tw = (c, p) => battle.fromInt(c, p);
troops.on.deflect = (c, p, owner) => {
  const w = tw(c, p); battle.fx.spark(w, 4, owner === 'player', 0.07);
  if (w.distanceTo(camW()) < 60) audio.play('deflect', w, 0.9, rnd(0.9, 1.15), 4, 0.02);
  if (owner === 'player') pulse(handBy('right'), 0.6, 40);
};
troops.on.clash = (c, p, parry) => {
  const w = tw(c, p); battle.fx.spark(w, parry ? 8 : 5, true, 0.08); battle.fx.spark(w, 4, false, 0.08);
  audio.play('clash', w, parry ? 1.2 : 0.9, rnd(0.9, 1.1), 5, 0.05);
  if (foot.c === c) pulse(handBy('right'), parry ? 1 : 0.8, parry ? 160 : 90);
  if (parry && foot.c === c) msg('Parada! Teraz tnij!', 1.2);
};
troops.on.cut = (c, p) => { const w = tw(c, p); battle.fx.spark(w, 7, false, 0.09); audio.play('cut', w, 1, rnd(0.9, 1.1), 5, 0.03); };
troops.on.cios = (c, p, k) => { const w = tw(c, p); if (w.distanceTo(camW()) < 40) audio.play('hit', w, k === 'prosty' ? 0.7 : 1, rnd(0.6, 0.8), 4, 0.05); };
troops.on.ignite = (c, p, s) => { const w = tw(c, V().set(p.x, 1.2, p.z)); if (w.distanceTo(camW()) < 40) audio.play('ignite', w, 1, 0.85, 6, 0.1); if (foot.c === c && s && s.role === 'duelist') msg('Szermierz zapalił miecz świetlny!', 2); };
troops.on.swing = (c, p) => { const w = tw(c, V().set(p.x, 1.3, p.z)); if (w.distanceTo(camW()) < 40) audio.play('swing', w, 1, 0.85, 5, 0.05); };
troops.on.playerHit = (dmg, b, kind) => {
  if (kind === 'saber') { battle.fx.spark(camW().addScaledVector(V().set(0, -0.4, -0.5).applyQuaternion(camera.getWorldQuaternion(Q())), 1), 4, false, 0.06); audio.ui('cut', 0.8); }
  state.hurt = Math.min(1, state.hurt + (state.god ? 0.08 : 0.3)); for (const h of hands) pulse(h, 0.7, 80);
  audio.ui('hit', 0.7);
  if (state.god) return;
  foot.hp -= dmg; foot.hurtT = 4;
  if (foot.hp <= 0) footDie('Zostałeś trafiony na pokładzie wroga. Menu → Żołnierz / Pilotuj');
};

// ---------- cel, namierzanie, torpedy, zagrożenia ----------
const targetName = (T) => (T.cruiser ? `${EL_NAME[T.kind]} (${SIDE_NAME[T.side]})` : FIGHTER[T.side].name);
function pickTarget(cycle) {
  const f = battle.player; if (!f) return;
  const list = battle.enemies(f.side).filter((e) => !e.inside).map((e) => { const d = e.pos.clone().sub(f.pos), dist = d.length(); return { e, dist, ang: Math.acos(clamp(d.normalize().dot(f.fwd))) }; }).filter((x) => x.dist < 3000).sort((a, b) => a.ang - b.ang);
  if (!list.length) { state.target = null; return; }
  if (cycle && state.target) { const i = list.findIndex((x) => x.e === state.target); state.target = list[(i + 1) % list.length].e; }
  else state.target = list[0].e;
  state.lockT = 0; state.locked = false;
}
// cel tam, gdzie patrzysz (klik lewej gałki): myśliwiec albo element krążownika
function gazeSelect() {
  const f = battle.player; if (!f) return;
  const cam = camW(), dir = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(Q()));
  let best = null, ba = 0.14;
  for (const e of battle.enemies(f.side)) { const v = e.pos.clone().sub(cam), d = v.length(); if (d > 4000 || e.inside) continue; const a = Math.acos(clamp(v.normalize().dot(dir))); if (a < ba) { ba = a; best = e; } }
  for (const c of battle.cruisers) {
    if (!c.alive || c.side === f.side || c.arriveT < 1.5) continue;
    for (const e of c.els) { if (!e.alive) continue; const v = e.world.clone().sub(cam); if (v.length() > 3500) continue; const a = Math.acos(clamp(v.normalize().dot(dir))) * 1.25; if (a < ba) { ba = a; best = e; } }
  }
  if (best) { state.target = best; state.lockT = 0; state.locked = false; audio.ui('lock', 0.5); msg(`Cel: ${targetName(best)}`, 1.5); }
  else msg('Brak wroga tam, gdzie patrzysz', 1.2);
}
function fireTorpedo() {
  const f = battle.player; if (!f || f.parked || f.land) return;
  if (f.torps <= 0 && !state.god) { msg('Brak torped', 1.5); return; }
  const T = state.target;
  battle.fireTorpedo(f, state.locked && T ? (T.cruiser ? { cruiser: T.cruiser, point: T.world, el: T } : T) : null);
  if (!state.locked) msg('Torpeda bez namiaru — leci prosto', 1.5);
}
function updateTargeting(dt) {
  const f = battle.player;
  for (const s of [reticle, leadMark, bracket]) s.visible = false;
  if (!f || f.parked || f.land) return;
  const cam = camW();
  const conv = f.pos.clone().addScaledVector(f.fwd, 300); reticle.position.copy(conv); reticle.scale.setScalar(conv.distanceTo(cam) * 0.06); reticle.visible = true;
  if (!battle.validTarget(state.target)) { state.target = null; pickTarget(false); }
  const T = state.target; if (!T) return;
  const dist = T.pos.distanceTo(f.pos);
  bracket.position.copy(T.pos); bracket.scale.setScalar(Math.max(T.cruiser ? 18 : 14, T.pos.distanceTo(cam) * 0.05)); bracket.visible = true;
  bracket.material.color.setHex(state.locked ? 0xff3020 : state.lockT > 0 ? 0xffd040 : 0xffffff);
  const lead = T.pos.clone().addScaledVector(T.vel, dist / (920 + f.speed));
  leadMark.position.copy(lead); leadMark.scale.setScalar(Math.max(8, lead.distanceTo(cam) * 0.035)); leadMark.visible = dist < 1500 && !T.cruiser;
  const ang = Math.acos(clamp(T.pos.clone().sub(f.pos).normalize().dot(f.fwd)));
  if (ang < 0.26 && dist < 1600) { state.lockT += dt; state.beepT -= dt; if (!state.locked && state.beepT <= 0) { state.beepT = 0.25; audio.ui('lock', 0.4); } if (state.lockT > 1.2 && !state.locked) { state.locked = true; audio.ui('locked', 0.5); } }
  else { state.lockT = Math.max(0, state.lockT - dt * 2); if (state.lockT === 0) state.locked = false; }
}
// kto do mnie celuje, jakie torpedy na mnie lecą
function updateThreats(dt) {
  const f = battle.player; state.threats = []; state.torpIn = [];
  state.warnT -= dt;
  if (!f || f.parked || f.land) return;
  const v = V();
  for (const e of battle.fighters) {
    if (!e.alive || e.side === f.side || e.parked || e.ai.target !== f) continue;
    const d = e.pos.distanceTo(f.pos);
    if (d < 1200 && e.fwd.dot(v.copy(f.pos).sub(e.pos).normalize()) > 0.95) state.threats.push(e);
  }
  for (const T of battle.torps) if (T.target === f) state.torpIn.push(T);
  // komunikat na wysokości oczu (ekran w kokpicie jest nisko)
  state.thrMsgT = (state.thrMsgT || 0) - dt;
  if (state.torpIn.length > (state.torpN || 0)) msg('TORPEDA W TWOJĄ STRONĘ — FLARY (X)!', 2);
  else if (state.threats.length && !state.hadThreat && state.thrMsgT <= 0) { msg('Wróg Cię namierza!', 1.5); state.thrMsgT = 6; }
  state.torpN = state.torpIn.length; state.hadThreat = state.threats.length > 0;
  if (state.torpIn.length) { if (state.warnT <= 0) { state.warnT = 0.5; audio.ui('missile', 0.5); for (const h of hands) pulse(h, 0.25, 30); } }
  else if (state.threats.length && state.warnT <= 0) { state.warnT = 0.9; audio.ui('warn', 0.35); }
}

// ---------- rozkazy dla oddziału ----------
const CMD_PILOT = ['Atakujcie mój cel', 'Osłaniajcie mnie', 'Abordaż krążownika', 'Zamknij'];
const CMD_FOOT = ['Do ataku!', 'Za mną', 'Czekajcie tutaj', 'Zamknij'];
function toggleCmd(v = !state.cmdOpen) {
  if (v && state.mode !== 'pilot' && state.mode !== 'foot') v = false;
  state.cmdOpen = v; state.cmdSel = -1; cmd.mesh.visible = v && renderer.xr.isPresenting;
  if (v) { cmd.last = ''; audio.ui('button', 0.3); }
}
function cmdStick(ax, ay) {
  const L = Math.hypot(ax, ay);
  if (L > 0.7) state.cmdSel = Math.abs(ay) > Math.abs(ax) ? (ay < 0 ? 0 : 3) : (ax < 0 ? 1 : 2);
  else if (L < 0.3 && state.cmdSel >= 0) { const i = state.cmdSel; toggleCmd(false); if (i < 3) command(i); }
}
function command(i) {
  audio.ui('button', 0.5);
  if (state.mode === 'foot') {
    troops.squadMode = i === 2 ? 'hold' : 'follow';
    msg(i === 0 ? 'Oddział: ognia!' : i === 1 ? 'Oddział: za mną!' : 'Oddział: czekamy tutaj', 2);
    return;
  }
  const f = battle.player;
  if (i === 0) {
    const T = state.target;
    if (!battle.validTarget(T)) { msg('Najpierw zaznacz cel — klik lewej gałki, patrząc na wroga', 3); return; }
    battle.squadCmd = { mode: 'attack', target: T, cruiser: null }; msg(`Oddział: atakujemy — ${targetName(T)}`, 3);
  } else if (i === 1) { battle.squadCmd = { mode: 'cover', target: null, cruiser: null }; msg('Oddział: osłaniamy Cię!', 2.5); }
  else {
    const T = state.target, from = f ? f.pos : camW();
    let c = T && T.cruiser && T.cruiser.alive ? T.cruiser : null;
    if (!c) { let bd = Infinity; for (const x of battle.cruisers) if (x.alive && x.side !== state.side && x.arriveT > 1.5) { const d = x.pos.distanceTo(from); if (d < bd) { bd = d; c = x; } } }
    if (!c) { msg('Brak krążownika wroga do abordażu', 2); return; }
    battle.squadCmd = { mode: 'board', target: null, cruiser: c };
    msg(`Oddział: abordaż krążownika ${SIDE_NAME[c.side]} — lecimy do hangaru! Leć za nami i wyląduj (X)`, 4);
  }
}
// ilu z oddziału żyje: pilot w myśliwcu albo żołnierz, który z niego wysiadł
function squadAlive() {
  let n = 0;
  for (const f of battle.fighters) if (f.alive && f.squad && !(f.trooper && !f.trooper.alive)) n++;
  for (const s of troops.list) if (s.role === 'squad' && s.alive && !(s.ship && s.ship.alive && s.ship.squad)) n++;
  return n;
}
function squadInfo() {
  if (!state.squadTotal) return '';
  const n = squadAlive(), sq = battle.fighters.filter((f) => f.alive && f.squad);
  const fly = sq.filter((f) => !f.parked && !f.land).length, onFoot = troops.list.filter((s) => s.role === 'squad' && s.alive).length;
  const here = foot.c ? troops.list.filter((s) => s.role === 'squad' && s.alive && s.c === foot.c).length : 0;
  const m = state.mode === 'foot' ? (troops.squadMode === 'hold' ? 'CZEKAJĄ' : 'ZA MNĄ') : battle.squadCmd.mode === 'attack' ? 'ATAK' : battle.squadCmd.mode === 'board' ? 'ABORDAŻ' : 'OSŁONA';
  return `ODDZIAŁ ${n}/${state.squadTotal} · ✈${fly} 🚶${onFoot}${state.mode === 'foot' ? ` (tu ${here})` : ''} · ${m}`;
}

// ---------- menu ----------
function menuAction(act) {
  const [k, a] = act.split(':');
  if (k === 'pilot') pilot(+a);
  else if (k === 'soldier') { menu.mesh.visible = false; soldierStart(+a); }
  else if (k === 'desant') desantStart(+a);
  else if (k === 'freeze') { state.freeze = !state.freeze; msg(state.freeze ? 'Bitwa za burtą stoi, gdy jesteś w głębi krążownika (płynniej)' : 'Bitwa za burtą toczy się zawsze', 3); }
  else if (k === 'squadN') state.squadN = (state.squadN + 2) % 10;
  else if (k === 'god') { state.god = battle.god = !state.god; msg(state.god ? 'Nieśmiertelność włączona — ćwicz bez obaw' : 'Nieśmiertelność wyłączona', 2.5); }
  else if (k === 'marks') state.marks = !state.marks;
  else if (k === 'heroes') {
    const i = HERO_STEPS.indexOf(pack.heroMax), n = HERO_STEPS[(i + 1) % HERO_STEPS.length];
    try { localStorage.setItem('space.heroMax', String(n)); } catch (e) { /* bez pamięci przeglądarki */ }
    if (n > pack.heroMax && pack.ready) msg(`Przygotowuję postacie… (${n})`, 2);
    pack.setHeroMax(n).then(() => { msg(n ? `Pełne postacie żołnierzy przy Tobie: ${n}${n > 4 ? ' — w goglach może zwolnić' : ''}` : 'Pełne postacie wyłączone — wszyscy żołnierze to lekkie bryły', 3); menu.last = ''; });
  }
  else if (k === 'pack') { pack.setOn(!pack.on); packPistols(pack.on); if (lod.on !== pack.on) lod.setOn(pack.on); msg(pack.on ? 'Modele z paczki: flota w tle, meteory, pistolet, żołnierze przy Tobie' : 'Modele z paczki wyłączone (najlżejsza grafika)', 3); }
  else if (k === 'observe') { if (state.mode !== 'observe') { const p = battle.player ? battle.player.pos.clone() : camW(); setObserver(p.clone().add(V().set(30, 15, 40)), p); msg('Tryb widza', 2); } else nextView(); menu.mesh.visible = false; }
  else if (k === 'cruisers') { battle.nCruisers = battle.nCruisers === 1 ? 2 : 1; restart(); }
  else if (k === 'slow') state.slow = !state.slow;
  else if (k === 'center') { recenter(); menu.mesh.visible = false; }
  else if (k === 'restart') restart();
  else if (k === 'close') menu.mesh.visible = false;
  else if (k === 'menu') window.doMenu();
  menu.last = '';
}
function restart(silent) { setObserver(); battle.reset(battle.nCruisers); state.view = 0; state.soldier = false; menu.mesh.visible = false; if (!silent) msg('Nowa bitwa!', 2); }
function toggleMenu() {
  menu.mesh.visible = !menu.mesh.visible;
  if (menu.mesh.visible) {
    menu.mesh.position.copy(camera.position).addScaledVector(V().set(0, 0, -1).applyQuaternion(camera.quaternion), 0.85); menu.mesh.quaternion.copy(camera.quaternion);
  }
}
// X: flary / lądowanie i wysiadanie / wsiadanie
function actionX() {
  if (state.mode === 'foot') { const pod = podCabinHere(); if (pod) return evacuate(pod); return tryBoard(); }
  const f = battle.player; if (!f || f.land) return;
  if (f.parked) { enterFoot(f.parked, f); return; }
  const c = battle.hangarAt(f.pos, 0);
  if (c) { battle.land(f, c); msg(c.side === state.side ? 'Lądowanie w swoim hangarze…' : 'Lądowanie w hangarze wroga…', 2); return; }
  if (!battle.dropFlares(f)) msg('Brak flar', 1.2);
}

// ---------- wejście VR ----------
function pollXR(dt) {
  const f = battle.player;
  let pitch = 0, roll = 0, yaw = 0; const strafe = { x: 0, y: 0 };
  if (state.mode === 'pilot') { updateYoke(dt); if (yoke.on) { pitch += yoke.p; yaw += yoke.y; roll += yoke.r; } } else { yoke.on = false; yokeMesh.visible = false; }
  foot.mx = foot.my = 0;
  for (const h of hands) {
    const gp = h.source?.gamepad; if (!gp) continue;
    const pr = gp.buttons.map((b) => b.pressed), down = (i) => pr[i] && !h.prev[i];
    const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0, dz = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    if (down(5)) toggleMenu();
    if (h.hand === 'right' && down(3)) toggleCmd();
    if (state.cmdOpen && h.hand === 'right') { cmdStick(ax, ay); h.prev = pr; continue; }
    if (state.mode === 'pilot' && f) {
      if (h.hand === 'right') { state.throttle = clamp(state.throttle - dz(ay) * dt * 0.9, 0, 1); roll += dz(ax) * 0.8; if (down(4)) pickTarget(true); }
      else { strafe.x = dz(ax); strafe.y = -dz(ay); if (down(4)) actionX(); if (down(3)) gazeSelect(); }
      if (h.hold === 'stick') { const rel = h.q0.clone().invert().multiply(cockpitQ(h)), e = new THREE.Euler().setFromQuaternion(rel, 'XYZ'); pitch += clamp(e.x / 0.45); roll += clamp(-e.z / 0.45); yaw += clamp(-e.y / 0.5); }
      if (h.hold === 'throttle') { const p = handInCockpit(h); state.throttle = clamp(h.t0 + (h.p0.z - p.z) / 0.2, 0, 1); }
    } else if (state.mode === 'pod') {
      if (h.hand === 'right') { if (Math.abs(ax) > 0.75 && !h.flick) { h.flick = true; rig.rotation.y += ax > 0 ? -Math.PI / 6 : Math.PI / 6; } if (Math.abs(ax) < 0.35) h.flick = false; }
    } else if (state.mode === 'foot') {
      if (h.hand === 'left') { foot.mx = dz(ax); foot.my = dz(ay); if (down(4)) actionX(); }
      else {
        if (Math.abs(ax) > 0.75 && !h.flick) { h.flick = true; snapTurn(ax > 0 ? -Math.PI / 6 : Math.PI / 6); }
        if (Math.abs(ax) < 0.35) h.flick = false;
        if (down(4)) switchWeapon();
        if (h.trigger && !h.blockFire && !menu.mesh.visible && state.weapon === 'pistol') { const p = pistols[state.side]; firePistol(p.localToWorld(p.userData.muzzle.clone()), V().set(0, 0, -1).applyQuaternion(h.c.getWorldQuaternion(Q()))); }
      }
    } else {
      // widz: lot
      const boost = h.trigger && !h.blockFire ? 6 : 1;
      if (h.hand === 'left' && (Math.abs(ax) > 0.12 || Math.abs(ay) > 0.12)) {
        const q = camera.getWorldQuaternion(Q());
        rig.position.add(V().set(ax, 0, ay).applyQuaternion(q).multiplyScalar(70 * boost * dt)); state.chase = null;
      }
      if (h.hand === 'right') {
        if (Math.abs(ax) > 0.75 && !h.flick) { h.flick = true; rig.rotateY(ax > 0 ? -Math.PI / 6 : Math.PI / 6); }
        if (Math.abs(ax) < 0.35) h.flick = false;
        if (Math.abs(ay) > 0.2) rig.position.y -= ay * 50 * dt * (handBy('left')?.trigger ? 6 : 1);
        if (down(4)) nextView();
      }
    }
    h.prev = pr;
  }
  if (state.mode === 'pilot' && f) {
    f.ctrl.p = clamp(pitch); f.ctrl.r = clamp(roll); f.ctrl.y = clamp(yaw); f.throttle = state.throttle; f.strafe.x = strafe.x; f.strafe.y = strafe.y;
    const r = handBy('right'); f.fire = !!(r && r.trigger && !r.blockFire && !menu.mesh.visible && !f.parked);
  }
}
function snapTurn(a) {
  const head = camera.getWorldPosition(V()); rig.parent.worldToLocal(head);
  rig.rotation.y += a;
  const off = rig.position.clone().sub(head); off.y = 0; off.applyAxisAngle(UP, a);
  rig.position.set(head.x + off.x, rig.position.y, head.z + off.z);
}

// ---------- pieszo ----------
function firePistol(origin, dir) {
  const c = foot.c; if (!c || foot.cd > 0) return;
  foot.cd = 0.2;
  const iq = c.q.clone().invert();
  troops.fire(c, battle.toInt(c, origin), dir.clone().applyQuaternion(iq), state.side, 25, 'player', 70);
}
function pressButton(c) {
  if (c.side === state.side) { msg('To Twój krążownik — autodestrukcja zablokowana', 2); audio.ui('button', 0.4); return; }
  if (c.selfT != null) return;
  if (battle.selfDestruct(c, 60)) { audio.ui('button', 0.8); msg('AUTODESTRUKCJA URUCHOMIONA — masz minutę! Uciekaj do myśliwca!', 5); }
}
function rayButton(o, d) {
  const c = foot.c; if (!c) return false;
  const bw = battle.fromInt(c, BUTTON), v = bw.clone().sub(o), t = v.dot(d);
  if (t > 0 && t < 4 && v.addScaledVector(d, -t).length() < 0.3) { pressButton(c); return true; }
  return false;
}
function updateFoot(dt, xr) {
  const c = foot.c, P = troops.player; if (!c || !P) return;
  foot.cd -= dt;
  const iq = c.q.clone().invert();
  const head = battle.toInt(c, camW());
  const fwd = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(Q())).applyQuaternion(iq); fwd.y = 0; fwd.normalize();
  P.head.copy(head); P.pos.set(head.x, 0, head.z); P.yaw = Math.atan2(-fwd.x, -fwd.z); P.side = state.side; P.alive = true;
  // chód
  let mx = foot.mx, my = foot.my;
  if (!xr) { mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0); my = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0); }
  if (mx || my) {
    const sp = (keys.has('ShiftLeft') ? 5.5 : 3.4) * dt, right = V().set(-fwd.z, 0, fwd.x);
    const mv = fwd.clone().multiplyScalar(-my).addScaledVector(right, mx); if (mv.length() > 1) mv.normalize(); mv.multiplyScalar(sp);
    let dx = mv.x, dz = mv.z;
    if (!walkable(head.x + dx, head.z + dz, 0.3, true, c)) { if (walkable(head.x + dx, head.z, 0.3, true, c)) dz = 0; else if (walkable(head.x, head.z + dz, 0.3, true, c)) dx = 0; else dx = dz = 0; }
    rig.position.x += dx; rig.position.z += dz;
    foot.stepT -= dt; if (foot.stepT <= 0 && (dx || dz)) { foot.stepT = 0.42; audio.ui('step', 0.25, rnd(0.85, 1.15)); }
  }
  if (foot.hurtT > 0) foot.hurtT -= dt; else foot.hp = Math.min(100, foot.hp + 12 * dt);
  // przycisk: dotknięcie dłonią
  if (xr && c.side !== state.side && c.selfT == null) { const bw = battle.fromInt(c, BUTTON); for (const h of hands) if (h.source && h.grip.getWorldPosition(V()).distanceTo(bw) < 0.2) { pressButton(c); pulse(h, 0.8, 80); } }
  // komputer: strzał
  if (!xr && mouse.down && state.weapon === 'pistol' && document.pointerLockElement === renderer.domElement) firePistol(deskPistol.localToWorld(deskPistol.userData.muzzle.clone()), V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(Q())));
  updateSaber(dt, xr, c, fwd);
}
// miecz: wysuwanie ostrza, odbijanie strzałów (w troops.update), cięcie, zderzenia ostrzy
const _sA = V(), _sB = V(), _p1 = V(), _p2 = V(), _bA = V(), _bB = V();
function updateSaber(dt, xr, c, fwd) {
  const on = state.weapon === 'saber';
  foot.bladeK = clamp(foot.bladeK + dt * (on ? 5 : -6), 0, 1);
  const g = xr ? vrSaber : deskSaber;
  setBlade(vrSaber, foot.bladeK); setBlade(deskSaber, foot.bladeK);
  foot.swingT -= dt; foot.swingCd -= dt; foot.whooshT -= dt;
  if (!xr) {
    // komputer: zamach LPM, garda PPM
    let P;
    if (foot.swingT > 0) { const u = 1 - foot.swingT / 0.32, e = u * u * (3 - 2 * u); P = DESK_POSE.raised.map((v, i) => v + (DESK_POSE.end[i] - v) * e); }
    else P = mouse.right ? DESK_POSE.block : DESK_POSE.idle;
    const k = foot.swingT > 0 ? 1 : Math.min(1, dt * 14);
    deskSaber.position.lerp(V().set(P[0], P[1], P[2]), k);
    deskSaber.rotation.set(deskSaber.rotation.x + (P[3] - deskSaber.rotation.x) * k, deskSaber.rotation.y + (P[4] - deskSaber.rotation.y) * k, deskSaber.rotation.z + (P[5] - deskSaber.rotation.z) * k);
  }
  if (!on || foot.bladeK < 0.5) { troops.saber = null; troops.playerBlock = false; audio.loop('hum', 'hum', 0); return; }
  bladeEnds(g, _sA, _sB);
  const A = battle.toInt(c, _sA), B = battle.toInt(c, _sB);
  const sp = foot.prevB.lengthSq() ? B.distanceTo(foot.prevB) / Math.max(dt, 1e-3) : 0;
  foot.tipSp += (sp - foot.tipSp) * Math.min(1, dt * 20);
  troops.saber = { A, B, r: xr ? 0.1 : 0.13, assist: !xr, fwd: fwd.clone() };
  troops.playerBlock = !xr && (mouse.right || foot.swingT > 0);
  audio.loop('hum', 'hum', 0.12 + Math.min(0.3, foot.tipSp * 0.04), 1 + Math.min(0.35, foot.tipSp * 0.03));
  if (xr && foot.tipSp > 5 && foot.whooshT <= 0) { foot.whooshT = 0.35; audio.ui('swing', Math.min(0.8, 0.3 + foot.tipSp * 0.04), rnd(0.9, 1.15)); }
  const fast = xr ? foot.tipSp > 1.6 : foot.swingT > 0;
  const pA = foot.prevA.lengthSq() ? foot.prevA : A, pB = foot.prevB.lengthSq() ? foot.prevB : B;
  const P = troops.player, R = handBy('right');
  for (const s of troops.list) {
    if (!s.alive || s.c !== c || s.side === state.side) continue;
    if (Math.abs(s.pos.x - P.pos.x) > 3.5 || Math.abs(s.pos.z - P.pos.z) > 3.5) continue;
    // ostrze w ostrze (szermierz)
    if (s.sb && s.sb.k > 0.5 && segSeg2(A, B, s.sb.A, s.sb.B, _p1) < (xr ? 0.12 : 0.16) ** 2) { troops.bladeClash(s, _p1.clone()); continue; }
    if (!fast) continue;
    // cięcie: ostrze (także położenia pośrednie przy szybkim zamachu) przecina ciało
    let hitAt = null;
    for (const u of [0.34, 0.67, 1]) {
      _bA.lerpVectors(pA, A, u); _bB.lerpVectors(pB, B, u);
      if (segSeg2(_bA, _bB, _p2.set(s.pos.x, 0.35, s.pos.z), V().set(s.pos.x, 1.78, s.pos.z), _p1) < 0.27 * 0.27) { hitAt = _p1.clone(); break; }
    }
    // komputer: zamach trafia wszystko tuż przed Tobą
    if (!hitAt && !xr) { const dx = s.pos.x - P.pos.x, dz = s.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 2.1 && (dx * fwd.x + dz * fwd.z) / d > 0.55) hitAt = V().set(s.pos.x, 1.1, s.pos.z); }
    if (hitAt) {
      const sgn = (B.x - pB.x) * fwd.z - (B.z - pB.z) * fwd.x > 0 ? -1 : 1;
      const r = troops.saberStrike(s, hitAt, sgn);
      if (r === 'cut') pulse(R, 1, 70); else if (r === 'block') pulse(R, 0.9, 120);
    }
  }
  foot.prevA.copy(A); foot.prevB.copy(B);
}

// ---------- komputer ----------
const keys = new Set(), look = { yaw: 0, pitch: 0 }, mouse = { x: 0, y: 0, down: false, right: false };
renderer.domElement.addEventListener('click', () => { audio.resume(); if (!renderer.xr.isPresenting && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.(); });
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (state.mode === 'pilot') { mouse.x = clamp(mouse.x + e.movementX * 0.004); mouse.y = clamp(mouse.y + e.movementY * 0.004); }
  else { look.yaw -= e.movementX * 0.0022; look.pitch = clamp(look.pitch - e.movementY * 0.0022, -1.5, 1.5); }
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (e.button === 0) { mouse.down = true; if (state.mode === 'foot' && state.weapon === 'saber' && foot.swingCd <= 0) { foot.swingT = 0.32; foot.swingCd = 0.42; audio.ui('swing', 0.6, rnd(0.9, 1.1)); } }
  if (e.button === 2) mouse.right = true;
  if (e.button === 1 && state.mode === 'pilot') gazeSelect();
  if (e.button === 2 && state.mode === 'pilot') fireTorpedo();
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.right = false; });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  keys.add(e.code); audio.resume(); if (e.repeat) return;
  if (e.code === 'Digit1') pilot(0);
  if (e.code === 'Digit2') pilot(1);
  if (e.code === 'Digit3') soldierStart(0);
  if (e.code === 'Digit4') soldierStart(1);
  if (e.code === 'Digit8') desantStart(0);
  if (e.code === 'Digit9') desantStart(1);
  if (e.code === 'KeyP') menuAction('freeze');
  if (e.code === 'Digit5') command(0);
  if (e.code === 'Digit6') command(1);
  if (e.code === 'Digit7') command(state.mode === 'foot' ? 2 : 2);
  if (e.code === 'KeyX') actionX();
  if (e.code === 'KeyF' && state.mode === 'pilot' && battle.player && !battle.player.parked) { if (!battle.dropFlares(battle.player)) msg('Brak flar', 1.2); }
  if (e.code === 'KeyZ' && state.mode === 'pilot') gazeSelect();
  if (e.code === 'KeyE' && state.mode === 'foot') { const P = troops.player; if (P && P.pos.distanceTo(BUTTON.clone().setY(0)) < 2.6) pressButton(foot.c); else rayButton(camW(), V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(Q()))); }
  if (e.code === 'KeyQ' && state.mode === 'foot') switchWeapon();
  if (e.code === 'KeyK') menuAction('god');
  if (e.code === 'KeyL') menuAction('pack');
  if (e.code === 'KeyH') menuAction('heroes');
  if (e.code === 'KeyB') menuAction('observe');
  if (e.code === 'KeyV' && state.mode === 'observe') nextView();
  if ((e.code === 'KeyT' || e.code === 'Tab') && state.mode === 'pilot') { e.preventDefault(); pickTarget(true); }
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
    f.throttle = state.throttle; f.fire = (mouse.down || keys.has('Space')) && !f.parked;
    f.strafe.x = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0); f.strafe.y = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const sh = state.shake + (f.speed > 180 ? (f.speed - 180) / 2000 : 0); camera.rotation.set((Math.random() - 0.5) * sh * 0.02, (Math.random() - 0.5) * sh * 0.02, 0);
    document.getElementById('cross').style.display = 'none';
  } else if (state.mode === 'pod') {
    camera.position.set((Math.random() - 0.5) * state.shake * 0.04, 1.25 + (Math.random() - 0.5) * state.shake * 0.04, 0);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    document.getElementById('cross').style.display = 'none';
  } else if (state.mode === 'foot') {
    camera.position.set(0, 1.7, 0);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    document.getElementById('cross').style.display = 'block';
  } else {
    camera.position.set(0, 0, 0);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    const sp = (keys.has('ShiftLeft') ? 500 : 80) * dt, q = camera.getWorldQuaternion(Q()), mv = V();
    if (keys.has('KeyW')) mv.z -= 1; if (keys.has('KeyS')) mv.z += 1; if (keys.has('KeyA')) mv.x -= 1; if (keys.has('KeyD')) mv.x += 1;
    if (mv.lengthSq()) { rig.position.add(mv.normalize().applyQuaternion(q).multiplyScalar(sp)); state.chase = null; }
    if (keys.has('KeyE')) rig.position.y += sp; if (keys.has('KeyQ')) rig.position.y -= sp;
    document.getElementById('cross').style.display = 'block';
  }
}

// ---------- znaczniki ----------
function updateMarkers() {
  markers.begin();
  if (!state.marks) { markers.end(); return; }
  const cam = camW(), f = battle.player, side = state.mode === 'observe' ? null : state.side, pul = 0.6 + 0.4 * Math.sin(t * 14);
  if (state.mode !== 'foot') {
    for (const e of battle.fighters) {
      if (!e.alive || e === f || e.parked || e.land) continue;
      const d = e.pos.distanceTo(cam); if (d < 30 || d > 5000) continue;
      if (side === null) markers.add(e.pos, SIDE_COL[e.side], SHAPE.ally, 0.01, 0.6);
      else if (e.side === side) markers.add(e.pos, e.squad ? 0x60ff90 : 0x5ab0ff, e.squad ? SHAPE.squad : SHAPE.ally, e.squad ? 0.016 : 0.011, 0.75);
      else { const thr = state.threats.includes(e); markers.add(e.pos, thr ? 0xff2a1a : 0xff6a40, thr ? SHAPE.threat : SHAPE.enemy, thr ? 0.026 : 0.016, thr ? pul : 0.85); }
    }
    for (const T of state.torpIn) markers.add(T.p, 0xff3020, SHAPE.torp, 0.032, pul);
    // łodzie desantowe w locie
    for (const p of battle.pods) if (!p.docked && p !== state.pod && p.g.visible) markers.add(p.center, side === null ? SIDE_COL[p.side] : p.side === side ? 0x5ab0ff : 0xff6a40, SHAPE.ship, 0.02, 0.9);
    // krążowniki: pasek kadłuba nad statkiem, paski elementów z bliska
    for (const c of battle.cruisers) {
      if (!c.alive || c.arriveT < 1.5) continue;
      const d = c.pos.distanceTo(cam), col = SIDE_COL[c.side];
      markers.add(V().set(0, c.side ? 175 : 125, 0).applyQuaternion(c.q).add(c.pos), col, SHAPE.bar, 0.02, 0.95, c.hp / c.maxHp);
      const tgtC = state.target && state.target.cruiser === c;
      if (d < 1400 || tgtC) for (const e of c.els) {
        if (!e.alive) continue;
        const up = V().set(0, e.kind === 'turret' ? 11 * e.up : 13, 0).applyQuaternion(c.q).add(e.world);
        const re = e.kind === 'reactor';
        markers.add(up, re ? 0xffd040 : col, SHAPE.bar, re ? 0.013 : 0.008, 0.9, e.hp / e.maxHp);
        if (re && side !== null && c.side !== side) markers.add(e.world, 0xffd040, SHAPE.goal, 0.022, 0.55 + 0.3 * Math.sin(t * 5));
      }
      if (c.selfT != null) markers.add(c.pos, 0xff3020, SHAPE.ship, 0.12, pul);
      // oddział, który wysiadł w tym krążowniku: znacznik przy wlocie hangaru
      if (troops.list.some((s) => s.c === c && s.role === 'squad' && s.alive)) markers.add(battle.fromInt(c, V().set(0, 9, -30)), 0x60ff90, SHAPE.squad, 0.028, 0.95);
    }
  } else if (foot.c) {
    const c = foot.c;
    if (c.side !== state.side && c.alive && c.selfT == null) markers.add(battle.fromInt(c, BUTTON.clone().setY(2.3)), 0xffd040, SHAPE.goal, 0.035, 0.85);
    if (foot.ship && foot.ship.alive && foot.ship.parked === c) markers.add(foot.ship.pos.clone().add(V().set(0, 3.2, 0).applyQuaternion(c.q)), 0x60ff90, SHAPE.squad, 0.03, 0.85);
    for (const s of troops.list) {
      if (s.c !== c || !s.alive) continue;
      if (s.side !== state.side && s.alert) markers.add(battle.fromInt(c, V().set(s.pos.x, 2.15, s.pos.z)), 0xff4030, SHAPE.enemy, 0.016, 0.75);
      else if (s.role === 'squad') markers.add(battle.fromInt(c, V().set(s.pos.x, 2.2, s.pos.z)), 0x60ff90, SHAPE.squad, 0.022, 0.95);
      else if (s.role === 'assault' && s.side === state.side) markers.add(battle.fromInt(c, V().set(s.pos.x, 2.15, s.pos.z)), 0x5ab0ff, SHAPE.ally, 0.012, 0.7);
      if (s.role === 'duelist' && s.side !== state.side) markers.add(battle.fromInt(c, V().set(s.pos.x, 2.3, s.pos.z)), 0xff3020, SHAPE.threat, 0.024, s.alert ? pul : 0.8);
    }
    // nasze łodzie wbite w burtę — droga ucieczki (X w kabinie)
    for (const b of BREACH) { const pod = c.breach[b.k]; if (pod && pod.side === state.side) markers.add(battle.fromInt(c, V().set(b.x + b.s * 5, 2.6, b.z)), 0x60ff90, SHAPE.ship, 0.026, c.selfT != null ? pul : 0.8); }
    // myśliwce oddziału w drodze (widać przez ściany)
    for (const e of battle.fighters) if (e.alive && e.squad && !e.parked) markers.add(e.pos, 0x60ff90, SHAPE.squad, 0.02, 0.9);
  }
  markers.end();
}

// ---------- pętla ----------
const clock = new THREE.Clock();
let hudT = 0, t = 0, lastSpeed = 0;
function frame() {
  const dtR = Math.min(0.05, clock.getDelta()), dt = dtR * (state.slow ? 0.3 : 1);
  t += dtR;
  const xr = renderer.xr.isPresenting;
  if (xr) pollXR(dtR); else updateDesktop(dtR);
  if (state.mode === 'foot') updateFoot(dtR, xr);
  // gracz w głębi krążownika (za hangarem): bitwa na zewnątrz może stać — mniej obliczeń, statek nie zginie pod nogami
  const P0 = troops.player;
  state.deep = state.freeze && state.mode === 'foot' && !!foot.c && foot.c.alive && !!P0 && onDeck(P0.pos.z);
  battle.setHidden(state.deep);
  if (state.deep) battle.updatePaused(dt); else battle.update(dt, camW());
  troops.update(dt);
  pack.update(dt, troops, state.mode === 'foot' ? troops.player : null);
  pack.adapt(dtR, xr ? 1 / 72 : 1 / 50);
  if (state.mode === 'pod') audio.loop('engine', 'engine', state.pod && !state.pod.docked ? 0.35 : 0.1, 0.45);
  const f = battle.player;
  if (state.mode === 'pilot' && f) {
    // start z hangaru: ciąg do przodu
    if (f.parked && state.throttle > 0.3) { battle.takeoff(f); msg('Start!', 1.5); }
    const ck = cockpits[state.side];
    cockpitRoot.quaternion.copy(f.q);
    cockpitRoot.position.copy(V().fromArray(ck.eye).applyQuaternion(f.q).add(f.pos));
    ck.stick.rotation.set(-f.ctrl.p * 0.35, 0, -f.ctrl.r * 0.35);
    ck.lever.position.z = 0.09 - state.throttle * 0.18;
    audio.loop('engine', 'engine', f.parked ? 0.12 : 0.25 + f.speed / 500, 0.6 + f.speed / 380);
    audio.loop('alarm', 'alarm', f.hp < 30 && !state.god ? 0.35 : 0);
    // czucie przyspieszenia: lekkie drgania kontrolerów
    const acc = (f.speed - lastSpeed) / Math.max(dtR, 1e-3); lastSpeed = f.speed;
    if (acc > 40 && Math.random() < 0.3) for (const h of hands) pulse(h, 0.06 + acc / 2000, 20);
  } else { if (state.mode !== 'pod') audio.loop('engine', 'engine', 0); audio.loop('alarm', 'alarm', 0); lastSpeed = 0; }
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
  updateThreats(dtR);
  battle.render(state.mode === 'pilot');
  troops.render(camW(), dt); lod.update(renderer, camera);
  back.update(camW(), dtR);
  dust.update(camW(), f ? f.vel : V(), state.mode === 'pilot' && !!f && !f.parked && !f.land && !f.inside);
  updateMarkers();
  // autodestrukcja: odliczanie
  let alarm = false;
  for (const c of battle.cruisers) if (c.selfT != null) {
    const m = Math.floor(c.selfT / 60), s = Math.floor(c.selfT % 60), mine = foot.c === c || (f && (f.parked === c || f.inside === c));
    state.msg = mine ? `AUTODESTRUKCJA ${m}:${String(s).padStart(2, '0')} — uciekaj z krążownika!` : `Krążownik ${SIDE_NAME[c.side]} wybuchnie za ${m}:${String(s).padStart(2, '0')}`;
    state.msgT = 0.3; alarm = mine;
    if (mine) audio.loop('klaxon', 'klaxon', 0.25); 
  }
  if (!alarm) audio.loop('klaxon', 'klaxon', 0);
  // HUD
  state.hurt = Math.max(0, state.hurt - dtR * 0.9); state.shake = Math.max(0, state.shake - dtR * 1.5);
  const lowHp = (f && f.hp < 30 && !state.god) || (state.mode === 'foot' && foot.hp < 35);
  vignette.material.opacity = Math.min(0.9, state.hurt + (lowHp ? 0.2 + 0.1 * Math.sin(t * 6) : 0));
  if (state.msgT > 0) state.msgT -= dtR;
  hudT -= dtR;
  if (hudT <= 0) { hudT = 0.1; updateHud(xr, alarm); }
  if (state.cmdOpen) cmd.draw('ROZKAZY DLA ODDZIAŁU', state.mode === 'foot' ? CMD_FOOT : CMD_PILOT, state.cmdSel);
  updateMenuHover();
  renderer.render(scene, camera);
}
function updateHud(xr, alarm) {
  const f = battle.player;
  const cr = (s) => battle.cruisers.filter((c) => c.side === s);
  const crTxt = (s) => cr(s).map((c) => (c.alive ? (c.arriveT < 1.5 ? 'skok…' : `${Math.round(c.hp / c.maxHp * 100)}%`) : 'zniszczony')).join(' · ');
  const n = (s) => battle.fighters.filter((x) => x.alive && x.side === s && !x.parked).length;
  const me = state.mode === 'pilot' && f ? `Ty: kadłub ${Math.round(f.hp)} · osłony ${Math.round(f.shield)}${state.god ? ' · NIEŚM.' : ''}`
    : state.mode === 'foot' ? `Pieszo: zdrowie ${Math.round(foot.hp)}${state.god ? ' · NIEŚM.' : ''} · trafienia ${state.footKills}${state.deep ? ' · bitwa za burtą stoi' : ''}`
    : state.mode === 'pod' ? `W łodzi desantowej: pancerz ${state.pod ? Math.max(0, Math.round(state.pod.hp / 3.2)) : 0}%${state.god ? ' · NIEŚM.' : ''}` : 'Tryb widza';
  const flying = battle.pods.filter((p) => !p.docked).length, docked = battle.pods.filter((p) => p.docked).length;
  const desant = foot.c ? (() => { let a = 0, d = 0; for (const s of troops.list) if (s.alive && s.c === foot.c && s.role !== 'crew') { if (s.side === state.side) a++; else d++; } return `Na pokładzie: nasi ${a} · wrogowie ${d}`; })() : `Łodzie desantowe: w locie ${flying} · wbite ${docked}`;
  const hints = xr
    ? state.mode === 'pilot' ? (f && f.parked ? ['Prawa gałka ↑: START · X: wysiądź', 'Klik prawej gałki: rozkazy dla oddziału'] : ['Ręce przed siebie = kierownica · X: flary', 'Klik L gałki: cel wzrokiem · klik P: rozkazy'])
      : state.mode === 'foot' ? ['L gałka: chód · P spust: strzał · A: pistolet/miecz', 'X: wsiądź / odlot łodzią · dotknij czerwonego przycisku'] : state.mode === 'pod' ? ['Siedzisz w łodzi desantowej — czekaj na taran', 'Y/B: menu'] : ['Lewa gałka: lot · prawa: obrót, góra/dół', 'Spust: szybciej · A: punkt widzenia · Y/B: menu']
    : state.mode === 'pilot' ? ['Mysz: drążek · W/S ciąg · strzałki przesuw · F flary', 'LPM lasery · PPM torpeda · Z cel · X ląd./wysiądź · 5/6/7 rozkazy']
      : state.mode === 'foot' ? ['WASD chód · LPM strzał/cięcie · PPM garda · Q broń', 'E przycisk · X wsiądź/odlot łodzią · P pauza bitwy w głębi · B widz'] : state.mode === 'pod' ? ['Mysz: rozglądanie · czekaj na taran', '8/9 nowy desant · B widz · O menu'] : ['WASD/QE lot (Shift szybko) · V widok', '1/2 pilot · 3/4 żołnierz · 8/9 desant · O menu'];
  wrist.draw({ rows: [
    { text: `Aurora: ${n(0)} myśl. · krążownik ${crTxt(0)}`, col: '#ffb0a0' },
    { text: `Morok: ${n(1)} myśl. · krążownik ${crTxt(1)}`, col: '#a8f0b0' },
    { text: `Zestrzelenia: A ${battle.kills[0]} · M ${battle.kills[1]}`, col: '#e8f0ff' },
    { text: me, col: '#ffe8a0' },
    { text: squadInfo() || desant, col: '#90ffa8' },
  ], hints });
  banner.mesh.visible = xr; banner.draw(state.msgT > 0 ? state.msg : '', alarm);
  footHud.mesh.visible = xr && state.mode === 'foot';
  if (footHud.mesh.visible) footHud.draw(`❤ ${Math.round(foot.hp)}${state.god ? ' ∞' : ''} · ${state.weapon === 'saber' ? 'MIECZ' : 'PISTOLET'} (A) · ${squadInfo() || desant}`);
  const dm = document.getElementById('msg'); dm.textContent = state.msgT > 0 ? state.msg : ''; dm.style.color = alarm ? '#ff7060' : '';
  menu.draw({ mode: state.mode, n: battle.nCruisers, slow: state.slow, squadN: state.squadN, god: state.god, marks: state.marks, freeze: state.freeze, pack: pack.on, heroes: pack.heroMax });
  if (f && state.mode === 'pilot') {
    const inv = f.q.clone().invert(), blips = [];
    for (const x of battle.fighters) { if (x === f || !x.alive || x.parked) continue; const d = x.pos.clone().sub(f.pos).applyQuaternion(inv); if (d.length() > 2500) continue; blips.push({ x: d.x / 2500, y: d.z / 2500, col: x.side === f.side ? (x.squad ? '#60ff90' : '#4ab0ff') : '#ff5a4a', target: x === state.target }); }
    for (const c of battle.cruisers) { if (!c.alive) continue; const d = c.pos.clone().sub(f.pos).applyQuaternion(inv); const L = d.length(); const k = L > 2500 ? 2500 / L : 1; blips.push({ x: d.x / 2500 * k, y: d.z / 2500 * k, col: c.side === f.side ? '#8ad0ff' : '#ff8a6a', big: true }); }
    const T = state.target;
    const warn = state.torpIn.length ? 'TORPEDA! FLARY (X)' : state.threats.length ? `NAMIERZA CIĘ: ${state.threats.length}` : '';
    dash.draw({ blips, shield: f.shield / f.maxShield, hull: f.hp / 100, thr: state.throttle, speed: f.speed, torps: state.god ? '∞' : f.torps, flares: state.god ? '∞' : f.flares, locked: state.locked, god: state.god,
      tgt: T ? `CEL: ${targetName(T)} ${Math.round(T.pos.distanceTo(f.pos))} m` : 'CEL: brak', tgt2: T ? (state.locked ? 'NAMIERZONY — TORPEDA!' : state.lockT > 0 ? 'namierzanie…' : 'trzymaj cel na osi') : f.parked ? 'W HANGARZE — START: CIĄG ↑' : '',
      kills: battle.kills[f.side], warn, squad: squadInfo() });
  }
}
function updateMenuHover() {
  const r = handBy('right');
  for (const h of hands) h.ray.visible = (menu.mesh.visible && h === r) || (state.mode === 'foot' && h === r && !!foot.c && foot.c.side !== state.side && troops.player && inCommand(troops.player.pos.z));
  if (!menu.mesh.visible || !r) { menu.hover = -1; return; }
  const rc = new THREE.Raycaster(r.c.getWorldPosition(V()), V().set(0, 0, -1).applyQuaternion(r.c.getWorldQuaternion(Q())));
  menu.mesh.updateWorldMatrix(true, false); // statek przesunął się w tej klatce — bez tego promień mierzyłby w miejsce z poprzedniej
  const hit = rc.intersectObject(menu.mesh, false)[0];
  menu.hover = hit ? menu.hit(hit.uv.x * menu.canvas.width, (1 - hit.uv.y) * menu.canvas.height) : -1;
}
renderer.setAnimationLoop(frame);
rozgrzej(renderer, scene, camera);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// start
battle.reset(1);
setObserver();
msg('Bitwa na orbicie — obserwuj albo wskocz do myśliwca', 4);

async function startXR() {
  try {
    audio.resume();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => { document.body.classList.remove('in-xr'); camera.position.set(0, 0, 0); pistolVis(state.mode === 'foot'); });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    setTimeout(() => { recenter(); if (state.mode === 'foot') pistolVis(true); }, 600);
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

window.__space = { pack, renderer, desantStart, evacuate, podCabinHere, battle, troops, state, foot, cmd, toggleCmd, dash, switchWeapon, squadInfo, squadAlive, deskSaber, pilot, soldierStart, enterFoot, tryBoard, actionX, command, gazeSelect, pressButton, setObserver, nextView, camera, rig, scene, THREE, look, keys, mouse, frame, pickTarget, fireTorpedo, cockpitRoot, yoke, updateYoke, hands, markers };
