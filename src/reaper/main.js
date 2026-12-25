import { rozgrzej } from '../usprawnienia.js';
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { CanvasPanel } from '../hud.js';
import { Room, NavGrid, itemsFromXR, simulatedItems, pointInPoly } from './room.js';
import { Reaper, POSES, SWING, lerpPose, loadModel } from './reaper.js';
import { FirePortal, K_FULL } from './fire.js';
import { Afterlife, T_LIGHT } from './afterlife.js';
import { Judgement } from './judgement.js';
import { ReaperAudio } from './audio.js';
import { Pokoj, drzwiTex } from './pokoj.js';
import { MojPokoj } from './mojpokoj.js';
import { odbicia } from './kosa.js';
import { Czastki, uszum, ADD } from './szum.js';
import '../usprawnienia.js';

const STOP = 1.85;          // odległość, z której kostucha tnie
const WALK_V = 0.5;         // m/s — powolny krok
const STEP_LEN = 0.5;
const BEHIND = 6.2;         // skąd słychać pierwsze kroki (za drzwiami)
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// ---------- panel ----------
class Panel extends CanvasPanel {
  constructor() { super(720, 804, 0.46); this.buttons = []; this.hover = -1; }
  hit(px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); }
  draw(o) {
    const key = JSON.stringify([o, this.hover]);
    if (key === this.last) return;
    this.last = key;
    const c = this.ctx;
    this.background('rgba(160,30,24,0.8)');
    this.buttons = [];
    const btn = (x, y, w, h, label, act, accent) => {
      const i = this.buttons.length; this.buttons.push({ x, y, w, h, act });
      c.fillStyle = this.hover === i ? '#e8c0b0' : (accent || '#2e2224');
      this.roundRect(x, y, w, h, 12); c.fill();
      c.fillStyle = this.hover === i ? '#2a0806' : '#f2e6e0';
      let fs = 28; c.font = `bold ${fs}px system-ui, sans-serif`;
      while (c.measureText(label).width > w - 16 && fs > 12) { fs--; c.font = `bold ${fs}px system-ui, sans-serif`; }
      c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 10); c.textAlign = 'left';
    };
    c.fillStyle = '#ff6a50'; c.font = 'bold 48px Georgia, serif'; c.fillText('KOSTUCHA', 30, 64);
    c.font = '24px system-ui, sans-serif';
    o.lines.forEach(([t, col], i) => { c.fillStyle = col || '#e6d8d2'; c.fillText(t, 30, 108 + i * 34); });
    let y = 108 + o.lines.length * 34 + 10;
    btn(30, y, 660, 80, o.picking ? 'Wskaż kontrolerem miejsce drzwi…' : '▶  START', o.picking ? 'pick' : 'start', o.picking ? '#5a4a1a' : '#7a1a14'); y += 94;
    btn(30, y, 325, 60, o.scan ? 'Skan: ukryj' : 'Skan: pokaż', 'scan'); btn(365, y, 325, 60, 'Wskaż drzwi ręcznie', 'pick'); y += 72;
    btn(30, y, 325, 60, 'Zeskanuj pokój', 'capture'); btn(365, y, 325, 60, o.xr ? 'Wyjdź' : 'Widok z góry', o.xr ? 'exit' : 'top'); y += 72;
    btn(30, y, o.obroc ? 440 : 660, 60, o.moj, 'moj', '#33402e'); if (o.obroc) btn(480, y, 210, 60, 'Obróć o 180°', 'obroc', '#33402e'); y += 72;
    if (o.uklad) { btn(30, y, 325, 60, o.uklad, 'uklad', '#33402e'); btn(365, y, 325, 60, o.reczne ? 'Gotowe, zapisz' : 'Dopasuj ręcznie', 'reczne', o.reczne ? '#7a5a14' : '#33402e'); y += 72; }
    btn(30, y, 660, 56, '☰ Menu główne', 'menu', '#3a1a30'); y += 70;
    c.font = '20px system-ui, sans-serif'; c.fillStyle = '#a8908a';
    c.fillText(o.xr ? 'Spust: wybór · w trakcie sceny B/Y: przerwij' : 'Spacja: start · WASD + mysz: ruch · K: skan · M: widok z góry', 30, y + 10);
    this.tex.needsUpdate = true;
  }
}

// ---------- scena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const BG = new THREE.Color(0x07080a);
scene.background = BG;
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.02, 60);
scene.add(camera);
const hemi = new THREE.HemisphereLight(0x8c9ab8, 0x141210, 0.9);
const key = new THREE.DirectionalLight(0xc8d4ff, 1.4);
key.position.set(1, 3, 2);
scene.add(hemi, key);

const reaper = new Reaper();
scene.add(reaper.root, reaper.dym.points, reaper.smuga.mesh);
const faceLight = new THREE.PointLight(0xbfc8ff, 1.2, 2.4, 1.6);
faceLight.position.set(0, 1.95, 0.9);
scene.add(faceLight);
reaper.root.visible = false;
// chłodna noc z jednej strony, żar z drugiej — odbija się w ostrzu i okuciach
{ const env = odbicia(renderer, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fa0c4'); g.addColorStop(0.45, '#39435a'); g.addColorStop(0.55, '#15171e'); g.addColorStop(1, '#08080a'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (const [x, r, k] of [[60, 34, '#ffffff'], [150, 16, '#cfe0ff'], [205, 40, '#ff7a28']]) { const q = c.createRadialGradient(x, 46, 0, x, 46, r); q.addColorStop(0, k); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); } }); for (const m of reaper.metale) m.envMap = env; }
const audio = new ReaperAudio(camera, scene);
const fireP = new FirePortal();
const afterlife = new Afterlife(scene, camera);
const judge = new Judgement(scene, camera, renderer);
let modelState = 'ładowanie';
loadModel('./assets/reaper/reaper.glb').then((g) => {
  reaper.useModel(g);
  reaper.root.traverse((o) => { if (o.material) reaperMats.add(o.material); });
  reaperStencil = null; modelState = 'ok'; reaper.root.visible = true; const g2 = rozgrzej(renderer, scene, camera); if (state.phase === 'setup') reaper.root.visible = false; g2.then(rozgrzewka);
}).catch((e) => { console.warn('Model kostuchy niedostępny', e); modelState = 'błąd'; });

// zaciemnienie pokoju (rysowane jako pierwsze, przyciemnia obraz z kamer) i czerń po cięciu
const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: false, opacity: 0,
  blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
const dark = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8), darkMat);
dark.renderOrder = -100; dark.frustumCulled = false; camera.add(dark);
const black = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, depthTest: false, depthWrite: false }));
black.renderOrder = 10000; black.frustumCulled = false; black.visible = false; camera.add(black);

const panel = new Panel();
scene.add(panel.mesh);
document.getElementById('hud').appendChild(panel.canvas);

// ---------- materiały okluderów / portalu ----------
const S1 = { stencilWrite: true, stencilRef: 1, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp };
const furnMat = new THREE.MeshLambertMaterial({ color: 0x3a3430 });
const wallMat = new THREE.MeshLambertMaterial({ color: 0x4a4744, side: THREE.DoubleSide, ...S1, stencilFunc: THREE.NotEqualStencilFunc });
const doorClosedMat = new THREE.MeshLambertMaterial({ map: drzwiTex(), ...S1, stencilFunc: THREE.NotEqualStencilFunc });
const trimMat = new THREE.MeshLambertMaterial({ color: 0x3a2818 });
// MR: cień kostuchy i łuna ognia na prawdziwej podłodze
const cienMat = new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false });
const lunaMat = new THREE.ShaderMaterial({ ...ADD, uniforms: uszum({ f: { value: 0 }, t: { value: 0 } }), vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D szum; uniform float f, t; varying vec2 v; void main(){ float r = length(v * vec2(1.0, 0.72)), n = texture2D(szum, vec2(v.x * 0.12, v.y * 0.1 - t * 0.21)).r; gl_FragColor = vec4(vec3(1.0, 0.32, 0.07) * f * 0.42 * exp(-r * 1.25) * smoothstep(2.6, 1.6, r) * (0.55 + 0.9 * n), 0.0); }' });
// korytarz za drzwiami: osmalone kamienne bloki, żarzące się spoiny, czerń w głębi
const tunnelMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, ...S1, stencilFunc: THREE.EqualStencilFunc, uniforms: uszum({ fire: { value: 0 }, t: { value: 0 } }),
  vertexShader: 'varying vec3 vL, vN; void main(){ vL = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D szum; uniform float fire, t; varying vec3 vL, vN;
    void main(){
      vec2 p = abs(vN.y) > 0.5 ? vL.xz : abs(vN.x) > 0.5 ? vec2(vL.z, vL.y) : vL.xy;
      vec2 b = p * vec2(1.6, 2.6); float rz = floor(b.y); b.x += mod(rz, 2.0) * 0.5; vec2 c = fract(b) - 0.5; float id = fract(sin(dot(vec2(floor(b.x), rz), vec2(12.9, 78.2))) * 43758.5);
      float n = texture2D(szum, p * 0.45).r, z = texture2D(szum, p * 1.3).a, br = max(abs(c.x) - 0.02, abs(c.y) + 0.0) + (n - 0.5) * 0.1, sp = smoothstep(0.42, 0.5, br);
      float d = clamp(-vL.z / 5.5, 0.0, 1.0), mig = 0.8 + 0.2 * texture2D(szum, vec2(t * 0.45, 0.2)).r * 2.0 - 0.2;
      vec3 k = vec3(0.10, 0.082, 0.075) * (0.45 + 0.7 * id * 0.6 + n * 0.7) * (0.7 + 0.6 * z) * (1.0 - 0.8 * sp);
      vec3 col = k * (vec3(1.9, 0.62, 0.2) * exp(vL.z * 0.62) * 5.0 * fire * mig + vec3(0.10, 0.12, 0.17)) * pow(1.0 - d, 1.3);
      float zy = smoothstep(0.55, 0.95, texture2D(szum, p * 0.22 + vec2(0.0, t * 0.012)).b) * (0.6 + 0.4 * sin(t * 1.7 + n * 12.0));
      col += vec3(1.0, 0.24, 0.03) * sp * zy * 0.9 * fire * (1.0 - d * 0.8);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const pokoj = new Pokoj(scene, { ...S1, stencilFunc: THREE.NotEqualStencilFunc });
const moj = new MojPokoj(scene, { ...S1, stencilFunc: THREE.NotEqualStencilFunc });     // model prawdziwego pokoju gracza (jeśli go wczytał)
// materiały kostuchy: za progiem widać ją tylko przez otwór drzwi
const reaperMats = new Set();
reaper.root.traverse((o) => { if (o.material) reaperMats.add(o.material); });
let reaperStencil = null;
function setReaperStencil(on) {
  if (reaperStencil === on) return;
  reaperStencil = on;
  for (const m of reaperMats) { Object.assign(m, S1); m.stencilWrite = on; m.stencilFunc = THREE.EqualStencilFunc; }
}

const roomGroup = new THREE.Group(), doorGroup = new THREE.Group(), debugGroup = new THREE.Group();
scene.add(roomGroup, doorGroup, debugGroup);
debugGroup.visible = false;
const pathLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd040, depthTest: false }));
pathLine.renderOrder = 50; pathLine.frustumCulled = false;
scene.add(pathLine);

// mgła wypływająca z drzwi
const fog = new Czastki(90, 11); scene.add(fog.points);

// ---------- stan ----------
const state = { phase: 'setup', t: 0, xr: false, ar: false, scan: false, picking: false, top: false, darkness: 0, flicker: 0, voice: '', msg: '' };
let room = null, nav = null, door = null, doorSource = 'auto', manualDoor = null;
const user = new THREE.Vector3(0, 1.65, 0);     // pozycja głowy gracza (świat)
const look = { yaw: 0, pitch: 0 };
const rp = { pos: new THREE.Vector3(), yaw: 0, path: null, wp: 1, replan: 0, stepAcc: 0, openA: 0, swingFired: false, voiced: false, voiceAt: 0 };
const smA = new THREE.Vector3(), smB = new THREE.Vector3();
let swingAt = 3.5, cutDone = false, endShown = false, lastSig = '', scanTimer = 0, items = [];
let portalK = 0, fireK = 0, closeT = -1, glared = false;

function setUserFromCamera() {
  if (renderer.xr.isPresenting) camera.getWorldPosition(user);
}
function fwd() { return new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); }

// ---------- budowa pokoju ----------
function geoFromTris(tris) {
  const a = new Float32Array(tris.length * 3);
  tris.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals();
  return g;
}
function clearGroup(g) { for (const c of [...g.children]) { g.remove(c); if (c !== fireP.group) c.traverse((o) => { if (o !== fireP.points) o.geometry?.dispose(); }); } }
function buildRoom(newItems) {
  items = newItems;
  if (!state.ar && !moj.wolne) moj.postaw({ x: 0, z: 0.1 }, { x: 0, z: -1 });      // VR i komputer; w MR swobodne ustawienie robi szukajSkanu()
  moj.ustaw(state.ar, items);
  room = new Room(moj.gotowy ? moj.items() : items, user);
  nav = new NavGrid(room, user);
  clearGroup(roomGroup); clearGroup(debugGroup);
  for (const oc of room.occluders) {
    if (!oc.tris.length) continue;
    const m = new THREE.Mesh(geoFromTris(oc.tris), oc.kind === 'wall' ? wallMat : furnMat);
    m.renderOrder = oc.kind === 'wall' ? -2 : -4; m.userData.kind = oc.kind;
    m.visible = state.ar; roomGroup.add(m);
  }
  if (room.floorPoly && room.floorPoly.length >= 3) {
    const sh = new THREE.Shape(room.floorPoly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const fm = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, room.floorY + 0.006, 0), cienMat);
    fm.receiveShadow = true; fm.renderOrder = 1; fm.userData.kind = 'floor'; roomGroup.add(fm);
  }
  // podgląd skanu
  const line = (pts, color) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false })); l.renderOrder = 40; debugGroup.add(l); };
  const loop = (poly, y, color) => line([...poly, poly[0]].map(([x, z]) => new THREE.Vector3(x, y, z)), color);
  if (room.floorPoly) loop(room.floorPoly, room.floorY + 0.01, 0x40ff80);
  for (const w of room.walls) { line([new THREE.Vector3(w.a[0], w.y0, w.a[1]), new THREE.Vector3(w.b[0], w.y0, w.b[1]), new THREE.Vector3(w.b[0], w.y1, w.b[1]), new THREE.Vector3(w.a[0], w.y1, w.a[1]), new THREE.Vector3(w.a[0], w.y0, w.a[1])], 0x5aa0ff); }
  for (const o of room.obstacles) if (o.poly.length >= 3) { loop(o.poly, o.top, 0xff9a40); loop(o.poly, room.floorY + 0.01, 0xff9a40); }
  applyMode();
  chooseDoor();
}
function chooseDoor() {
  if (manualDoor) { door = manualDoor; doorSource = 'manual'; }
  else if (room.doors.length) {
    // przy kilku drzwiach: najdalsze od gracza
    // w modelu pokoju wiadomo, co stoi pod drzwiami: zastawionymi (np. balkon za choinką) nie wejdzie
    const wolne = moj.gotowy ? room.doors.filter((d) => !room.obstacles.some((o) => [0.3, 0.6].some((k) => pointInPoly(d.c.x + d.n.x * k, d.c.z + d.n.z * k, o.poly)))) : [];
    door = (wolne.length ? wolne : room.doors).reduce((a, b) => (b.c.distanceTo(user) > a.c.distanceTo(user) ? b : a)); doorSource = 'auto';
  } else { door = room.fallbackDoor(user, fwd()); doorSource = room.walls.length ? 'wall' : 'portal'; }
  buildDoor();
}
let closedDoor = null; const galkaMat = new THREE.MeshPhongMaterial({ color: 0x9a7434, specular: 0xffe0a0, shininess: 60, ...S1, stencilFunc: THREE.NotEqualStencilFunc });
function buildDoor() {
  clearGroup(doorGroup);
  const { c, n, w, h } = door;
  const rotY = Math.atan2(n.x, n.z);
  const g = new THREE.Group();
  g.position.copy(c); g.rotation.y = rotY;
  doorGroup.add(g);
  fireP.build(door);
  const tunnel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, h + 0.45, BEHIND + 1.2).translate(0, (h + 0.45) / 2 - 0.01, -(BEHIND + 1.2) / 2), tunnelMat);
  tunnel.renderOrder = -1;
  closedDoor = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03).translate(0, h / 2, 0.012), doorClosedMat);
  closedDoor.renderOrder = -2; closedDoor.userData.kind = 'visual';
  const trim = new THREE.Group(); trim.userData.kind = 'visual';
  for (const [x, y, sx, sy] of [[-w / 2 - 0.04, h / 2, 0.08, h + 0.08], [w / 2 + 0.04, h / 2, 0.08, h + 0.08], [0, h + 0.04, w + 0.16, 0.08]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.05), trimMat); b.position.set(x, y, 0.02); trim.add(b); }
  const galka = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12).scale(1, 1, 0.75).translate(w / 2 - 0.075, h * 0.47, 0.06), galkaMat); galka.renderOrder = -2; galka.userData.kind = 'visual';
  const luna = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.4).rotateX(-Math.PI / 2).translate(0, 0.012, 1.7), lunaMat); luna.renderOrder = 3; luna.userData.kind = 'luna';
  g.add(fireP.group, tunnel, closedDoor, trim, galka, luna);
  // podgląd skanu: drzwi
  const r = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0.02));
  const dl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(r), new THREE.LineBasicMaterial({ color: 0xff3a3a, depthTest: false }));
  dl.renderOrder = 41; g.add(dl); dl.userData.kind = 'debug';
  applyMode();
  setPortal(0, 0);
}
function setPortal(k, f) {
  portalK = k; fireK = f;
  fireP.set(k, f);
  tunnelMat.uniforms.fire.value = f; lunaMat.uniforms.f.value = f;
}
// AR: okludery niewidoczne (tylko głębia), wnętrze pokoju to obraz z kamer
function applyMode() {
  const mam = moj.gotowy, vis = !state.ar && !mam;
  for (const m of [furnMat, wallMat]) m.colorWrite = false;
  for (const o of roomGroup.children) { o.visible = !vis && (!mam || o.userData.kind === 'floor'); if (o.userData.kind === 'floor') o.position.y = mam ? 0.012 : 0; }      // bez MR rysuje się umeblowany pokój, a bryły ze skanu służą tylko do wskazywania drzwi
  pokazPokoj(true); moj.pokazWidok(); cienMat.opacity = mam ? 0.32 : 0.55;
  doorGroup.traverse((o) => { if (o.userData.kind === 'visual') o.visible = vis; if (o.userData.kind === 'debug') o.visible = state.scan; if (o.userData.kind === 'luna') { o.visible = !vis; o.position.y = mam ? 0.012 : 0; } });
  debugGroup.visible = state.scan;
  pathLine.visible = state.scan;
  scene.background = state.ar ? null : BG;
}

function pokazPokoj(v) { pokoj.g.visible = v && !state.ar && !moj.gotowy; moj.g.visible = v && moj.gotowy; }

// ---------- sekwencja ----------
function resetVisuals() {
  black.visible = false; endShown = false; cutDone = false; closeT = -1; glared = false;
  afterlife.stop(); judge.stop(); rp.judgeMode = null; if (camera.far !== 60) { camera.far = 60; camera.updateProjectionMatrix(); } roomGroup.visible = doorGroup.visible = pokoj.s.visible = true; pokazPokoj(true);
  hemi.intensity = 0.9; key.intensity = 1.4; faceLight.intensity = 1.2;
  fog.czysc(); reaper.dym.czysc(); reaper.smuga.ukryj(); Object.assign(reaper, { dymi: 0, gniew: 0, wskaz: 0, przechylC: 0, zgarb: 0 }); reaper.zar.value = 0;
  reaper.pose = { ...POSES.carry }; reaper.twist = 0; reaper.head.rotation.set(0, 0, 0);
  setPortal(0, 0);
}
// Pierwsze narysowanie każdego materiału potrafi na chwilę zatrzymać obraz, więc wszystkie sceny rysują się raz zaraz po wczytaniu (gracz tego nie widzi).
function rozgrzewka() {
  if (state.phase !== 'setup') return;
  // w goglach (gdy model doczytał się dopiero po wejściu) rysujemy do małego obrazka poza ekranem
  const wXR = renderer.xr.isPresenting, stary = renderer.getRenderTarget(), pan = panel.mesh.visible, xrOn = renderer.xr.enabled; let rt = null;
  if (wXR) { rt = new THREE.WebGLRenderTarget(64, 64, { stencilBuffer: true }); rt.isXRRenderTarget = true; rt.texture.colorSpace = renderer.outputColorSpace; renderer.xr.enabled = false; renderer.setRenderTarget(rt); }
  const kul = []; scene.traverse((o) => { if (o.frustumCulled) { kul.push(o); o.frustumCulled = false; } }); const rysuj = () => renderer.render(scene, camera);
  try {
    reaper.root.visible = true; setReaperStencil(false); setPortal(0.6, 1); fireP.pek = 0.5; fireP.update(0.05, 800); spawnFog(1, 2); fog.update(0.05, 800); reaper.dymi = 1; reaper.updateSzata(0.1, 800); reaper.smuga.mesh.visible = true; rysuj();
    pokazPokoj(false); roomGroup.visible = doorGroup.visible = pokoj.s.visible = false; afterlife.group.visible = true; rysuj(); afterlife.group.visible = false; judge.pokazWszystko(true); rysuj(); judge.pokazWszystko(false);
  } catch (e) { console.warn('rozgrzewka', e.message); }
  for (const o of kul) o.frustumCulled = true; reaper.root.visible = false; fireP.pek = 0; fireP.cz.czysc(); resetVisuals(); rysuj();
  if (wXR) { renderer.xr.enabled = xrOn; renderer.setRenderTarget(stary); rt.dispose(); } panel.mesh.visible = pan;
}
function startSequence() {
  if (moj.reczne) { moj.recznie(false); przebuduj(); }
  audio.resume();
  audio.silence();
  resetVisuals();
  state.picking = false;
  chooseDoor();
  rp.pos.copy(door.c).addScaledVector(door.n, -BEHIND);
  rp.yaw = Math.atan2(door.n.x, door.n.z);
  rp.path = null; rp.stepAcc = 0; rp.voiced = false;
  reaper.root.visible = true;
  setReaperStencil(true);
  setPhase('wait');
  panel.mesh.visible = false;
}
function abort() {
  audio.silence();
  resetVisuals();
  reaper.root.visible = false;
  setPhase('setup');
  showPanel();
}
function setPhase(p) { state.phase = p; state.t = 0; }
function planPath() {
  const p = nav.path([rp.pos.x, rp.pos.z], [user.x, user.z]);
  rp.path = p; rp.wp = 1; rp.replan = 0.7;
  if (p) { pathLine.geometry.dispose(); pathLine.geometry = new THREE.BufferGeometry().setFromPoints(p.map(([x, z]) => new THREE.Vector3(x, room.floorY + 0.03, z))); }
}
function walkTo(tx, tz, dt, v = WALK_V) {
  const dx = tx - rp.pos.x, dz = tz - rp.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-3) return 0;
  const want = Math.atan2(dx, dz);
  let dy = Math.atan2(Math.sin(want - rp.yaw), Math.cos(want - rp.yaw));
  const turn = Math.max(-1.8 * dt, Math.min(1.8 * dt, dy));
  rp.yaw += turn; dy -= turn;
  const s = Math.min(d, v * dt * Math.max(0.25, Math.cos(Math.min(1.5, Math.abs(dy)))));
  rp.pos.x += (dx / d) * s; rp.pos.z += (dz / d) * s;
  rp.stepAcc += s;
  if (rp.stepAcc >= STEP_LEN) { rp.stepAcc -= STEP_LEN; audio.step(smA.set(rp.pos.x, room.floorY + 0.05, rp.pos.z), 1); if ((rp.krok = (rp.krok || 0) + 1) % 3 === 0) audio.szur(smA, 1); }
  reaper.walk += (s / STEP_LEN) * Math.PI;
  return d - s;
}
function faceUser(dt, rate = 2) {
  const want = Math.atan2(user.x - rp.pos.x, user.z - rp.pos.z);
  const dy = Math.atan2(Math.sin(want - rp.yaw), Math.cos(want - rp.yaw));
  rp.yaw += Math.max(-rate * dt, Math.min(rate * dt, dy));
}
let fogAcc = 0;
function spawnFog(dt, rate) {
  fogAcc += rate * dt; while (fogAcc >= 1) { fogAcc--; const a = (Math.random() - 0.5) * door.w * 0.9, v = 0.1 + Math.random() * 0.24, b = (Math.random() - 0.5) * 0.16; fog.dodaj({ x: door.c.x + door.u.x * a + door.n.x * 0.1, y: door.c.y + 0.06 + Math.random() * 0.2, z: door.c.z + door.u.z * a + door.n.z * 0.1, vx: door.n.x * v + door.u.x * b, vy: 0.005, vz: door.n.z * v + door.u.z * b, life: 5 + Math.random() * 4, s: 0.55, typ: 2, r: 0.30, g: 0.27, b: 0.27, a: 0.2, unos: 0.002, opor: 0.12, wzrost: 2.6, miota: 0.06 }); }
}

function update(dt) {
  state.t += dt;
  const ph = state.phase;
  const dUser = Math.hypot(user.x - rp.pos.x, user.z - rp.pos.z);
  let moving = false, targetDark = 0;
  if (ph === 'wait') {
    targetDark = 0.18; audio.droneLevel = Math.min(0.35, state.t * 0.1);
    if (state.t > 3.5) setPhase('steps');
  } else if (ph === 'steps') {
    targetDark = 0.3; audio.droneLevel = 0.4;
    const t = door.c.clone().addScaledVector(door.n, -0.75);
    moving = true;
    if (walkTo(t.x, t.z, dt) < 0.02) { setPhase('ignite'); audio.ignite(door.c.clone().setY(room.floorY + 1)); }
  } else if (ph === 'ignite') {
    // drzwi zapłonęły: płonący prostokąt, wnętrze wypala się w portal
    targetDark = 0.35;
    // najpierw płoną całe drzwi, potem ogień przepala je na wylot
    setPortal(K_FULL * ease(clamp01((state.t - 1.6) / 2.0)), clamp01(state.t / 0.8));
    if (state.t > 1.2) spawnFog(dt, 3);
    if (state.t > 4.8) setPhase('emerge');
  } else if (ph === 'emerge') {
    targetDark = 0.4; moving = true; spawnFog(dt, 4);
    const t = door.c.clone().addScaledVector(door.n, 0.55);
    if (walkTo(t.x, t.z, dt) < 0.02) { setPhase('walk'); planPath(); }
  } else if (ph === 'walk') {
    spawnFog(dt, 1.5);
    targetDark = 0.38 + 0.32 * clamp01(1 - (dUser - STOP) / 4);
    audio.droneLevel = 0.45 + 0.4 * clamp01(1 - (dUser - STOP) / 4);
    rp.replan -= dt;
    if (rp.replan <= 0) planPath();
    if (dUser <= STOP) setPhase('raise');
    else if (rp.path && rp.wp < rp.path.length) {
      moving = true;
      const [tx, tz] = rp.path[rp.wp];
      if (walkTo(tx, tz, dt) < 0.05) rp.wp++;
    } else if (dUser < STOP + 0.8) setPhase('raise');
    else { moving = true; walkTo(user.x, user.z, dt, WALK_V * 0.6); }    // brak ścieżki: prosto do gracza
    if (Math.random() < dt * 0.35) state.flicker = 0.12 + Math.random() * 0.1;
  } else if (ph === 'raise') {
    targetDark = 0.72; audio.droneLevel = 0.9;
    faceUser(dt, 2.2);
    if (dUser > STOP + 0.25) { moving = true; const k = (dUser - STOP) / dUser; walkTo(rp.pos.x + (user.x - rp.pos.x) * k, rp.pos.z + (user.z - rp.pos.z) * k, dt, 0.45); faceUser(dt, 2.2); }
    // staje, przechyla głowę i wskazuje gracza kościstym palcem, dopiero potem bierze zamach
    { const z = ease(clamp01((state.t - 1.75) / 1.5)), dr = z > 0.9 ? Math.sin(state.t * 31) * 0.006 : 0; reaper.pose = lerpPose(POSES.carry, POSES.windup, z); reaper.pose.py += dr; reaper.twist = -0.42 * z; reaper.wskaz = ease(clamp01(state.t / 0.9)) * (1 - ease(clamp01((state.t - 1.7) / 0.7))); reaper.przechylC = state.t < 1.9 ? 0.3 : -0.08; reaper.gniew = clamp01(state.t / 1.5); reaper.zgarb = 0.1 * z; }
    if (!rp.voiced && state.t > 0.35) {
      rp.voiced = true;
      state.voice = audio.voice(reaper.root.localToWorld(new THREE.Vector3(0, 1.8, 0.1)));
      swingAt = state.t + (state.voice === 'file' ? 3.15 : 2.6);
    }
    if (rp.voiced && state.t >= swingAt) { setPhase('swing'); audio.szur(smB.copy(rp.pos), 0.8); audio.whoosh(reaper.root.localToWorld(new THREE.Vector3(-0.6, 1.8, 0.4))); }
  } else if (ph === 'swing') {
    targetDark = 0.75;
    faceUser(dt, 3);
    const k = clamp01(state.t / 0.42), a = clamp01(state.t / 0.17);
    const neck = THREE.MathUtils.clamp(user.y - room.floorY - 0.2, 0.9, 1.85);
    const yaw = -2.3 + 3.6 * k * k;
    reaper.pose = { px: THREE.MathUtils.lerp(POSES.windup.px, SWING.px, a), py: THREE.MathUtils.lerp(POSES.windup.py, neck, a), pz: THREE.MathUtils.lerp(POSES.windup.pz, SWING.pz, a), pitch: THREE.MathUtils.lerp(POSES.windup.pitch, Math.PI / 2, a), yaw, lh: 1 };
    reaper.twist = THREE.MathUtils.clamp(yaw * 0.25, -0.5, 0.45); reaper.smuga.dodaj(reaper.root.localToWorld(reaper.scytheLocal(0.25, 1.3, 0, smA)), reaper.root.localToWorld(reaper.scytheLocal(1.0, 1.08, 0, smB)));
    // cięcie: ostrze przechodzi przez szyję gracza
    const mid = reaper.root.localToWorld(reaper.scytheLocal(0.5, 1.27, 0, new THREE.Vector3()));
    if (!cutDone && (Math.hypot(mid.x - user.x, mid.z - user.z) < 0.35 || yaw >= 0.25)) cut();
  } else if (ph === 'black') {
    if (state.t > T_LIGHT) {
      // po ciemności: tunel i światło
      const f = fwd(); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize();
      black.visible = false; pokazPokoj(false); roomGroup.visible = doorGroup.visible = pokoj.s.visible = false;
      afterlife.start(user, Math.atan2(-f.x, -f.z));
      setPhase('light');
    }
  } else if (ph === 'light') {
    const r = afterlife.update(dt, user);
    audio.padLevel = 0.05 + 0.6 * r.light + 0.4 * r.approach;
    if (r.glare > 0 && !glared) { glared = true; audio.glare(); }
    if (r.done) {
      // za blaskiem: miejsce sądu (brama do nieba z lewej, do piekła z prawej, waga przed graczem)
      afterlife.stop();
      judge.start(new THREE.Vector3(user.x, room.floorY, user.z), afterlife.yaw);
      camera.far = 220; camera.updateProjectionMatrix();
      setPhase('judge');
    }
  } else if (ph === 'judge') {
    const r = judge.update(dt, user, pointScale());
    endShown = r.canRestart;
    if (r.mode === 'choose' || r.mode === 'flash') { audio.padLevel = 0.3; audio.droneLevel = 0.25; }
    else if (r.mode === 'heaven') { audio.padLevel = 0.95; audio.droneLevel = 0; }
    else if (r.mode === 'hell') { audio.padLevel = 0; audio.droneLevel = 1; }
    if (r.mode !== rp.judgeMode) {
      if (r.mode === 'heaven') audio.glare();
      if (r.mode === 'hell') audio.ignite(user.clone());
      rp.judgeMode = r.mode;
      // w piekle kostucha stoi na skale i patrzy
      if (r.mode === 'hell') { const v = judge.root.localToWorld(new THREE.Vector3(0.6, 0, -6.4)); rp.pos.copy(v); rp.yaw = Math.atan2(user.x - v.x, user.z - v.z); reaper.root.visible = true; reaper.pose = { ...POSES.carry }; Object.assign(reaper, { twist: 0, wskaz: 0, zgarb: 0, przechylC: 0.2, gniew: 0.6 }); reaper._ost = null; }
    }
  }
  // portal gaśnie, gdy kostucha jest już w pokoju
  if (door && ['emerge', 'walk', 'raise', 'swing'].includes(ph)) {
    const inRoom = rp.pos.clone().sub(door.c).dot(door.n);
    if (closeT < 0 && inRoom > 1.4) closeT = 0;
    if (closeT >= 0) { closeT += dt; setPortal(K_FULL * (1 - ease(clamp01((closeT - 0.6) / 2.2))), Math.max(0, 1 - closeT / 2.8)); }
  }
  if (door) audio.setFirePos(door.c.clone().setY(room.floorY + door.h * 0.5));
  audio.fireLevel = ph === 'black' || ph === 'light' ? 0 : fireK;
  if (ph === 'judge') {
    const hellSide = judge.mode === 'hell';
    audio.fireLevel = hellSide ? 1 : judge.mode === 'heaven' ? 0 : 0.5;
    audio.setFirePos(hellSide ? user.clone().setY(user.y - 1) : judge.root.localToWorld(new THREE.Vector3(4.4, 1.2, -6.6)));
    hemi.intensity = 0; key.intensity = 0;
  }
  // kostucha: pozycja, widoczność przez próg
  reaper.root.position.set(rp.pos.x, room ? room.floorY : 0, rp.pos.z);
  reaper.root.rotation.y = rp.yaw; faceLight.position.set(rp.pos.x + Math.sin(rp.yaw) * 0.9, reaper.root.position.y + 1.95, rp.pos.z + Math.cos(rp.yaw) * 0.9); if (!reaper.root.visible) faceLight.intensity = 0;
  if (ph === 'judge') { setReaperStencil(false); faceLight.intensity = reaper.root.visible ? 6 : 0; reaper.dymi = 0; reaper.cien.visible = false; if (reaper.root.visible) { const c = judge.t % 14; reaper.wskaz = ease(clamp01((c - 6) / 1.5)) * (1 - ease(clamp01((c - 10.5) / 1.5))); } }
  else if (door && reaper.root.visible) {
    const depth = -(rp.pos.clone().sub(door.c).dot(door.n));        // >0 = za drzwiami
    setReaperStencil(depth > -0.35);
    const lightK = clamp01(1 - (depth - 0.3) / 3.5);
    const sa = state.ar && !moj.g.visible ? 1 : 0.55; hemi.intensity = 0.9 * sa * (0.15 + 0.85 * lightK); key.intensity = 1.4 * sa * lightK; faceLight.intensity = 1.2 * (depth > 0 ? 0.12 * lightK : clamp01(0.12 - depth)); reaper.dymi = depth < -0.5 ? 1 : 0; reaper.cien.visible = depth < -0.2;
    if (depth > -0.15 && depth < 0.4 && fireK > 0.3) reaper.zar.value = 1;      // przeszła przez ogień: brzegi szaty się żarzą
  }
  reaper.lookAt = ph === 'steps' || ph === 'wait' ? null : user;
  reaper.viewer = user;
  reaper.update(dt, moving, WALK_V);
  fog.update(dt, pointScale()); reaper.updateSzata(dt, pointScale());
  fireP.update(dt, pointScale());
  tunnelMat.uniforms.t.value = lunaMat.uniforms.t.value = fireP.time % 300;
  if (moj.g.visible) {
    // lampa w Twoim pokoju: mruga, przy krokach ledwie się tli, a gdy drzwi zapłoną — gaśnie
    const lm = ph === 'setup' ? 1 : ph === 'wait' ? (Math.sin(state.t * 17) * Math.sin(state.t * 5.1) > 0.55 ? 0.35 : 0.85) : ph === 'steps' ? (Math.sin(state.t * 23) * Math.sin(state.t * 3.7) > 0.1 ? 0.12 : 0.5) : 0;
    if (moj.update(dt, lm, fireK, door) && ph !== 'setup') audio.grzmot?.();
  }
  if (!pokoj.g.visible) pokoj.update(dt, 0, 0, 0); else {
    const mruga = ph === 'wait' ? (Math.sin(state.t * 17) * Math.sin(state.t * 5.1) > 0.55 ? 0.35 : 0.85) : ph === 'steps' ? (Math.sin(state.t * 23) * Math.sin(state.t * 3.7) > 0.1 ? 0.12 : 0.5) : 0, sam = ph === 'setup' ? 1 : mruga, wc = ['ignite', 'emerge', 'walk', 'raise', 'swing'].includes(ph);
    if (pokoj.update(dt, sam, ph === 'raise' || ph === 'swing' || (ph === 'walk' && dUser < 2.6) ? 0 : ph === 'walk' ? 0.75 : 1, wc ? clamp01(ph === 'ignite' ? state.t / 3 : 1) : 0)) audio.grzmot?.();
    if (!reaper.root.visible) { hemi.intensity = 0.42; key.intensity = 0.3; }
  }
  // tętno i ciemność
  audio.bpm = ph === 'walk' ? 64 + 80 * clamp01(1 - (dUser - STOP) / 3.5) * (dUser < 5 ? 1 : 0) : ph === 'raise' || ph === 'swing' ? 150 : ph === 'ignite' || ph === 'emerge' ? 72 : 0;
  // tło dźwiękowe sceny
  { const p = pokoj.g.visible || moj.g.visible ? 1 : 0, jm = ph === 'judge' ? judge.mode : '', w0 = ph === 'light' || ph === 'judge'; audio.w(w0 ? 'hala' : 'pokoj', w0 ? 0.5 : 0.3);
    audio.wiatrLevel = p ? (ph === 'raise' || ph === 'swing' ? 0.2 : 0.45) : ph === 'black' ? 0.25 : ph === 'light' ? 0.4 : jm === 'heaven' ? 0.3 : jm === 'choose' ? 0.25 : 0;
    audio.szeptLevel = ph === 'raise' ? 0.35 : ph === 'light' ? 0.75 * clamp01(state.t / 5) * clamp01((17 - state.t) / 3) : jm === 'hell' ? 0.35 : 0;
    audio.chorLevel = jm === 'heaven' ? 1 : ph === 'light' ? clamp01((state.t - 10) / 8) * 0.8 : jm === 'choose' ? 0.28 : 0; audio.piekloLevel = jm === 'hell' ? 1 : jm === 'choose' ? 0.3 : 0;
    if (pokoj.g.visible) audio.tykSrc.position.set(0.2, 1.95, -3.55); audio.tykLevel = pokoj.g.visible && (ph === 'setup' || ph === 'wait' || ph === 'steps') ? 1 : 0;
    if ((ph === 'walk' || ph === 'emerge' || ph === 'steps') && reaper.root.visible) { audio.oddT -= dt; if (audio.oddT <= 0) { audio.oddT = 4.4 + Math.random() * 1.8; audio.oddech(smA.set(rp.pos.x, room.floorY + 1.75, rp.pos.z), ph === 'steps' ? 0.5 : 1); } }
    if (jm === 'hell') { audio.oddT -= dt; if (audio.oddT <= 0) { audio.oddT = 4 + Math.random() * 6; if (Math.random() < 0.6) audio.lancuch(0.3); else audio.grzmot(); } } }
  audio.update(dt);
  state.flicker = Math.max(0, state.flicker - dt);
  if (ph === 'setup' || ph === 'black' || ph === 'light' || ph === 'judge') targetDark = 0;
  state.darkness += (targetDark - state.darkness) * Math.min(1, dt * 1.2);
  darkMat.opacity = Math.min(0.92, state.darkness + (state.flicker > 0 ? 0.3 : 0)); dark.visible = state.ar;
}
function pointScale() {
  if (renderer.xr.isPresenting) { const c0 = renderer.xr.getCamera().cameras[0]; if (c0) return (c0.viewport.w * c0.projectionMatrix.elements[5]) / 2; }
  return (renderer.domElement.height * camera.projectionMatrix.elements[5]) / 2;
}
function cut() {
  cutDone = true;
  audio.silence();
  audio.cut();
  black.visible = true;
  reaper.root.visible = false;
  setPortal(0, 0);
  fog.czysc(); reaper.dym.czysc(); reaper.smuga.ukryj(); reaper.dymi = 0;
  for (const o of ctrls) { pulse(o, 1, 220); }
  setPhase('black');
}

// ---------- panel / akcje ----------
function panelLines() {
  const src = !state.ar && moj.gotowy ? 'Twój pokój (model)' : state.ar ? (items.length ? 'Skan pokoju z gogli' : 'Brak skanu pokoju — zrób go w ustawieniach przestrzeni') : state.xr ? 'Pokój zastępczy (VR)' : 'Pokój zastępczy (podgląd na komputerze)';
  const L = [[src, items.length || !state.ar ? '#e6d8d2' : '#ffb070']];
  if (moj.gotowy && !moj.naSkan) { if (state.ar) L.push([moj.tryb === 'auto' ? 'Twój pokój: skan nie pasuje, stoi swobodnie' : 'Twój pokój: ustawiony swobodnie', '#ffb070']); }
  else if (moj.gotowy) L.push(moj.pewne ? ['Twój pokój: nałożony', '#9fe0a0'] : ['Twój pokój: sprawdź kierunek — w razie czego „Obróć o 180°”', '#ffb070']);
  else if (moj.model && moj.widok !== 'wylaczony') L.push(['Twój pokój: szukam ścian w skanie…', '#ffb070']);
  if (room) {
    L.push([`Podłoga: ${room.floorPoly ? 'tak' : 'brak'} · ściany: ${room.walls.length} · meble: ${moj.gotowy ? moj.ileMebli : room.obstacles.length}`]);
    const ds = { auto: `Drzwi: znalezione w skanie${room.doors.length > 1 ? ` (${room.doors.length}, wybrane najdalsze)` : ''}`, manual: 'Drzwi: wskazane ręcznie', wall: 'Drzwi: brak w skanie — wejdzie z najdalszej ściany', portal: 'Drzwi: brak — otworzy się portal przed Tobą' }[doorSource];
    L.push([ds, doorSource === 'auto' || doorSource === 'manual' ? '#9fe0a0' : '#ffb070']);
  }
  if (modelState !== 'ok') L.push([modelState === 'błąd' ? 'Model kostuchy: błąd wczytania (zastępczy)' : 'Model kostuchy: wczytywanie…', '#ffb070']);
  if (moj.reczne) L.push(['Prawa gałka: przesuń pokój, lewa: obróć.', '#ffe08a']);
  else if (moj.gotowy && !moj.naSkan && state.xr) L.push(['Prawa gałka: chodzenie, lewa: obrót.', '#a8908a']);
  else L.push([state.voice === 'tts' ? 'Głos: syntezator przeglądarki' : 'Stań na środku pokoju i naciśnij START.', '#a8908a']);
  return L;
}
function showPanel() {
  panel.mesh.visible = renderer.xr.isPresenting;
  if (!renderer.xr.isPresenting) return;
  const p = camera.getWorldPosition(new THREE.Vector3()), f = fwd(); f.y = 0;
  if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
  f.normalize();
  panel.mesh.position.copy(p).addScaledVector(f, 0.85); panel.mesh.position.y -= 0.15;
  panel.mesh.lookAt(p.x, panel.mesh.position.y, p.z);
}
function action(a) {
  audio.resume();
  if (a === 'start') startSequence();
  else if (a === 'scan') { state.scan = !state.scan; applyMode(); }
  else if (a === 'pick') { state.picking = !state.picking; state.scan = state.scan || state.picking; applyMode(); }
  else if (a === 'capture') { const s = renderer.xr.getSession(); if (s?.initiateRoomCapture) s.initiateRoomCapture().catch?.(() => {}); else flash('Skanowanie pokoju: Ustawienia → Przestrzeń fizyczna → Ustawienia przestrzeni'); }
  else if (a === 'moj') { if (!moj.model) { if (state.xr) flash('Najpierw wczytaj plik pokoju na stronie, przed wejściem w gogle'); else document.getElementById('plik-pokoju').click(); } else { moj.nastepnyWidok(); manualDoor = null; buildRoom(items); } }
  else if (a === 'uklad') { moj.zmienTryb(); szukam = 0; moj.wolne = null; manualDoor = null; if (moj.tryb !== 'auto') postawMoj(); przebuduj(); }
  else if (a === 'reczne') { if (!moj.reczne && !moj.gotowy) postawMoj(); moj.recznie(!moj.reczne); manualDoor = null; przebuduj(); }
  else if (a === 'obroc') { moj.odwroc(); manualDoor = null; przebuduj(); }
  else if (a === 'menu') window.doMenu();
  else if (a === 'exit') renderer.xr.getSession()?.end();
  else if (a === 'top') { state.top = !state.top; }
}
// po przesunięciu modelu: nowa droga, drzwi i przeszkody
let szukam = 0;
function postawMoj() { const f = fwd(); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize(); moj.postaw(user, f, room && items.length ? room.floorY : 0); }
// MR: gdy przez 3 s nie widać ścian tego pokoju, jesteś gdzie indziej — model staje swobodnie wokół Ciebie
function szukajSkanu(dt) {
  if (!state.ar || state.phase !== 'setup' || !moj.model || moj.widok === 'wylaczony' || moj.gotowy) { szukam = 0; return; }
  szukam += dt; if (szukam > (moj.tryb === 'auto' ? 3 : 0.3)) { postawMoj(); przebuduj(); }
}
function przebuduj() { room = null; buildRoom(items); }
const nazwaMoj = () => (!moj.model ? 'Twój pokój: brak pliku' : { pelny: 'Twój pokój: pełny', przejrzysty: 'Twój pokój: przejrzysty', wylaczony: 'Twój pokój: wyłączony' }[moj.widok]);
let flashT = 0, flashMsg = '';
function flash(m) { flashMsg = m; flashT = 4; }
// wskazanie drzwi: promień w ścianę (albo w podłogę → wolnostojący portal)
const raycaster = new THREE.Raycaster();
function pickDoor(origin, dir) {
  raycaster.set(origin, dir);
  const walls = roomGroup.children.filter((m) => m.userData.kind === 'wall');
  const hit = raycaster.intersectObjects(walls, false)[0];
  const blisko = hit && moj.gotowy && room.doors.find((d) => Math.hypot(d.c.x - hit.point.x, d.c.z - hit.point.z) < d.w / 2 + 0.25);      // w modelu wskazuje się prawdziwe drzwi
  if (blisko) manualDoor = blisko;
  else if (hit) {
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); n.y = 0;
    if (n.lengthSq() < 0.1) return false;
    n.normalize();
    if (n.dot(new THREE.Vector3(user.x - hit.point.x, 0, user.z - hit.point.z)) < 0) n.negate();
    manualDoor = room.door(hit.point.x + n.x * 0.02, hit.point.z + n.z * 0.02, n);
  } else {
    if (dir.y > -0.05) return false;
    const t = (room.floorY - origin.y) / dir.y, p = origin.clone().addScaledVector(dir, t);
    manualDoor = room.door(p.x, p.z, new THREE.Vector3(user.x - p.x, 0, user.z - p.z));
  }
  state.picking = false;
  chooseDoor();
  return true;
}

// ---------- XR ----------
const factory = new XRControllerModelFactory();
const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
function pulse(o, i, ms) { const a = o?.source?.gamepad?.hapticActuators?.[0]; if (a && a.pulse) a.pulse(i, ms).catch?.(() => {}); }
const ctrls = [0, 1].map((i) => {
  const c = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
  grip.add(factory.createControllerModel(grip));
  scene.add(c, grip);
  const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  ray.scale.z = 2; ray.visible = false; c.add(ray);
  const o = { c, grip, ray, source: null, hand: null, prev: [] };
  c.addEventListener('connected', (e) => { o.source = e.data; o.hand = e.data.handedness; });
  c.addEventListener('disconnected', () => { o.source = null; });
  c.addEventListener('selectstart', () => onTrigger(o));
  return o;
});
function ctrlRay(o) {
  const p = o.c.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(0, 0, -1).applyQuaternion(o.c.getWorldQuaternion(new THREE.Quaternion()));
  return [p, d];
}
function onTrigger(o) {
  audio.resume();
  if (state.phase === 'judge') {
    if (endShown) startSequence();
    else if (judge.click(o.hand === 'left' ? -1 : 1)) { pulse(o, 0.6, 40); audio.clink(o.hand === 'left'); }
    return;
  }
  if (state.phase === 'black' || state.phase === 'light') return;
  if (state.phase !== 'setup') return;
  const [p, d] = ctrlRay(o);
  raycaster.set(p, d);
  if (panel.mesh.visible) {
    const hit = raycaster.intersectObject(panel.mesh, false)[0];
    if (hit) { const i = panel.hit(hit.uv.x * panel.canvas.width, (1 - hit.uv.y) * panel.canvas.height); if (i >= 0) { const a = panel.buttons[i].act; if (!(a === 'pick' && state.picking)) action(a); } return; }
  }
  if (state.picking) pickDoor(p, d);
}
let ruszany = false;
function pollXR(dt) {
  // przed startem: ręczne dosunięcie modelu do prawdziwych ścian albo (model stoi swobodnie) chodzenie gałką
  const chodze = moj.gotowy && !moj.naSkan && !moj.reczne;
  if (moj.gotowy && state.phase === 'setup' && (moj.reczne || chodze)) {
    let ile = 0; const osie = (o) => [2, 3].map((i) => { const v = o.source?.gamepad?.axes[i] || 0; return Math.abs(v) > 0.25 ? v : 0; });
    for (const o of ctrls) { const [x, y] = osie(o); if (!x && !y) continue; if (o.hand === 'left') { if (x) { ile = 1; moj.popraw(0, 0, (chodze ? x * 1.4 : -x * 0.12) * dt, user); } } else { ile = 1; const f = fwd(); f.y = 0; f.normalize(); const v = (chodze ? -1.4 : 0.22) * dt; moj.popraw((-f.z * x - f.x * y) * v, (f.x * x - f.z * y) * v, 0, user); } }
    if (ruszany && !ile) { moj.zapiszPoprawke(); manualDoor = null; przebuduj(); } ruszany = !!ile;
  }
  for (const o of ctrls) {
    const gp = o.source?.gamepad;
    o.ray.visible = !!o.source && (state.phase === 'setup');
    if (!gp) continue;
    const pr = gp.buttons.map((b) => b.pressed), down = (i) => pr[i] && !o.prev[i];
    if (down(5) && state.phase !== 'setup') abort();
    o.prev = pr;
    if (o.ray.visible && panel.mesh.visible) {
      const [p, d] = ctrlRay(o); raycaster.set(p, d);
      const hit = raycaster.intersectObject(panel.mesh, false)[0];
      o.ray.scale.z = hit ? hit.distance : 2;
      if (hit && (o.hand === 'right' || !ctrls.some((x) => x.hand === 'right' && x.source))) panel.hover = panel.hit(hit.uv.x * panel.canvas.width, (1 - hit.uv.y) * panel.canvas.height);
    }
  }
}
async function startXR(mode) {
  try {
    audio.resume();
    const ar = mode === 'immersive-ar';
    const session = await navigator.xr.requestSession(mode, { optionalFeatures: ['local-floor', 'hand-tracking', ...(ar ? ['plane-detection', 'mesh-detection'] : [])] });
    session.addEventListener('end', () => { state.xr = state.ar = false; document.body.classList.remove('in-xr'); abort(); manualDoor = null; moj.nowaSesja(); buildRoom(simulatedItems()); resetDesktop(); });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    state.xr = true; state.ar = ar; lastSig = ''; scanTimer = 0; manualDoor = null; moj.nowaSesja();
    abort();
    if (!ar) buildRoom(simulatedItems());
    else { buildRoom([]); }
    xrFrames = 0;
  } catch (err) { console.error(err); alert('Nie udało się uruchomić sesji XR: ' + err.message); }
}
let xrFrames = 0;
// odczyt skanu co sekundę (tylko przed startem, potem pokój jest zamrożony)
function readScan(frame, dt) {
  if (!state.ar || state.phase !== 'setup' || !frame) return;
  scanTimer -= dt;
  if (scanTimer > 0) return;
  scanTimer = 1;
  const ref = renderer.xr.getReferenceSpace();
  const it = itemsFromXR(frame, ref);
  const sig = it.map((x) => x.label + x.pts.length + x.pts[0].x.toFixed(1)).join('|');
  if (sig !== lastSig) { lastSig = sig; buildRoom(it); }
}

// ---------- komputer ----------
const keys = new Set();
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.resume(); drag = { x: e.clientX, y: e.clientY, moved: false };
  if (state.phase === 'judge' && !endShown && (e.button === 0 || e.button === 2)) { if (judge.click(e.button === 0 ? -1 : 1)) audio.clink(e.button === 0); }
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  look.yaw -= dx * 0.004; look.pitch = THREE.MathUtils.clamp(look.pitch - dy * 0.004, -1.4, 1.4);
  drag.x = e.clientX; drag.y = e.clientY;
});
window.addEventListener('pointerup', (e) => {
  if (drag && !drag.moved && state.picking && e.target === renderer.domElement) {
    const m = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(m, camera); pickDoor(raycaster.ray.origin.clone(), raycaster.ray.direction.clone());
  }
  drag = null;
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(); keys.add(k);
  if (k === ' ') { e.preventDefault(); audio.resume(); if (state.phase === 'setup' || (state.phase === 'judge' && endShown)) startSequence(); }
  if (k === 'escape' || k === 'b') abort();
  if (state.phase === 'judge' && !endShown && (k === 'arrowleft' || k === 'arrowright')) { if (judge.click(k === 'arrowleft' ? -1 : 1)) audio.clink(k === 'arrowleft'); }
  if (k === 'k') action('scan');
  if (k === 'm') action('top');
  if (k === 'p') action('pick');
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
const pxOf = (e) => [e.offsetX * (panel.canvas.width / panel.canvas.clientWidth), e.offsetY * (panel.canvas.height / panel.canvas.clientHeight)];
panel.canvas.addEventListener('pointermove', (e) => { const [x, y] = pxOf(e); panel.hover = panel.hit(x, y); });
panel.canvas.addEventListener('pointerleave', () => { panel.hover = -1; });
panel.canvas.addEventListener('click', (e) => { const [x, y] = pxOf(e); const i = panel.hit(x, y); if (i >= 0) action(panel.buttons[i].act); });
function resetDesktop() { user.set(0, 1.65, 0.2); look.yaw = 0.1; look.pitch = -0.05; }
function desktopCamera(dt) {
  const mx = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), mz = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0);
  if ((mx || mz) && state.phase !== 'black') {
    const f = new THREE.Vector3(-Math.sin(look.yaw), 0, -Math.cos(look.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    user.addScaledVector(f, mz * 1.4 * dt).addScaledVector(r, mx * 1.4 * dt);
  }
  if (state.top) {
    const c = room?.floorPoly ? room.center : [0, 0];
    camera.position.set(c[0], 7.5, c[1] + 0.01); camera.lookAt(c[0], 0, c[1]);
  } else {
    camera.position.copy(user); camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  }
}
const userMark = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 16), new THREE.MeshBasicMaterial({ color: 0x40a0ff }));
scene.add(userMark);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
(async () => {
  const vrBtn = document.getElementById('btn-vr'), arBtn = document.getElementById('btn-ar'), note = document.getElementById('xr-note');
  const mojBtn = document.getElementById('btn-moj'), wejdz = (w, tryb) => { if (moj.model) { moj.recznie(false); moj.ustawWidok(w); } startXR(tryb); };
  vrBtn.onclick = () => wejdz('wylaczony', 'immersive-vr'); arBtn.onclick = () => wejdz('wylaczony', 'immersive-ar');
  // bez pliku najpierw wybór pliku; gogle bez MR (i komputer) pokazują model bez dopasowania
  mojBtn.onclick = () => { if (!moj.model) document.getElementById('plik-pokoju').click(); else if (!arBtn.disabled) wejdz('pelny', 'immersive-ar'); else if (!vrBtn.disabled) wejdz('pelny', 'immersive-vr'); else { moj.ustawWidok('pelny'); buildRoom(items); } };
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — podgląd na komputerze.' : 'WebXR wymaga HTTPS.'; vrBtn.disabled = arBtn.disabled = true; return; }
  const [vr, ar] = await Promise.all([navigator.xr.isSessionSupported('immersive-vr').catch(() => false), navigator.xr.isSessionSupported('immersive-ar').catch(() => false)]);
  vrBtn.disabled = !vr; arBtn.disabled = !ar;
  note.textContent = !vr && !ar ? 'Brak gogli — podgląd na komputerze w pokoju zastępczym.' : '';
})();

// ---------- pętla ----------
resetDesktop();
buildRoom(simulatedItems());
const clock = new THREE.Clock();
function frame(dt, xrFrame) {
  const xr = renderer.xr.isPresenting;
  if (xr) { xrFrames++; setUserFromCamera(); pollXR(dt); readScan(xrFrame, dt); szukajSkanu(dt); if (xrFrames === 5 && state.phase === 'setup') showPanel(); }
  else { desktopCamera(dt); panel.mesh.visible = false; }
  update(dt);
  userMark.visible = !xr && state.top; userMark.position.set(user.x, (room?.floorY || 0) + 0.03, user.z);
  if (flashT > 0) flashT -= dt;
  panel.draw({ lines: flashT > 0 ? [...panelLines(), [flashMsg, '#ffe08a']] : panelLines(), scan: state.scan, picking: state.picking, xr, moj: nazwaMoj(), obroc: state.ar && moj.naSkan && moj.gotowy, uklad: state.ar && moj.model && moj.widok !== 'wylaczony' ? (moj.tryb === 'auto' ? 'Ustawienie: na skan' : 'Ustawienie: swobodnie') : '', reczne: moj.reczne });
}
renderer.setAnimationLoop((time, xrFrame) => {
  const dt = Math.min(0.05, clock.getDelta());
  frame(dt, xrFrame);
  renderer.render(scene, camera);
});
// ---------- własny pokój z pliku ----------
{
  const plik = document.getElementById('plik-pokoju'), opis = document.getElementById('opis-pokoju'), usun = document.getElementById('usun-pokoj');
  const gotowe = () => { usun.hidden = !moj.model; opis.textContent = moj.model ? 'Pokój wczytany. Kliknij „Twój pokój”: na miejscu nałoży się na prawdziwe ściany, gdzie indziej stanie wokół Ciebie.' : 'Nie wczytano pokoju. Plik zostaje tylko w tej przeglądarce.'; };
  const poZmianie = () => { gotowe(); if (state.phase === 'setup') { manualDoor = null; buildRoom(items); rozgrzej(renderer, scene, camera); } };
  plik.onchange = async () => { const f = plik.files[0]; plik.value = ''; if (!f) return; opis.textContent = 'Wczytuję pokój…'; try { await moj.wczytajPlik(f); poZmianie(); } catch (e) { console.warn('pokój', e); opis.textContent = 'Nie udało się wczytać: wybierz plik salon_na_skan.glb.'; usun.hidden = !moj.model; } };
  usun.onclick = async () => { await moj.zapomnij(); poZmianie(); };
  gotowe(); moj.wczytajZapisany().then((jest) => { if (jest) poZmianie(); }).catch((e) => console.warn('pokój', e));
}
window.__reaper = { moj, get door() { return door; }, get room() { return room; }, get nav() { return nav; }, przebuduj, ctrls, panel, rozgrzewka, pokoj, audio, judge, afterlife, fireP, get modelState() { return modelState; }, state, rp, reaper, user, look, startSequence, abort, action, frame, update, buildRoom, simulatedItems, camera, renderer, scene, THREE, get room() { return room; }, get nav() { return nav; }, get door() { return door; }, audio };
