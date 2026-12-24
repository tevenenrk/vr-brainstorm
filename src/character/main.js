import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { CanvasPanel } from '../hud.js';
import { Rig, JOINT_NAMES, PARENT, blendPose } from './rig.js';
import { standPose, tPose, gaitPose, GAIT, newPose, sampleClip, bakeClip, clipToJSON, loadMotionFile, sourcePositions } from './motion.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { catalog, loadSkin, createPackMotion } from './skin.js';
import { RUCHY } from './walka.js';
import { Zawodnik, Sparing, dotknij } from './zawodnik.js';
import { obudz, graj } from './dzwiek.js';
import { PALCE } from '../../assety-vr/biblioteka/procanim/gesty.js';
import { rozgrzej } from '../usprawnienia.js';

// Tryb „Postać”: szkielet ze stawami (baza pod animacje z plików ruchu), stanie, chód proceduralny,
// odtwarzanie plików BVH / JSON / CSV, podgląd oryginalnego szkieletu z pliku i podgląd stawów.
// Walka (walka.js, upadek.js, zawodnik.js): ciosy, kopnięcia, uniki, upadki liczone fizyką, wstawanie i sparing dwóch postaci;
// w VR można uderzyć postać własną ręką, na komputerze — kliknąć.
// Na szkielet można nałożyć postać z takielunkiem (ASSETY_VR albo własny GLB): robi te same ruchy co szkielet,
// a ruchy z paczki (ProcAnim: taniec, siadanie, gesty…) przechodzą przez ten sam szkielet.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const BG = new THREE.Color(0x2a2f38); scene.background = BG; const MGLA = new THREE.Fog(0x2a2f38, 14, 40); scene.fog = MGLA;
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.02, 100);
camera.position.set(1.6, 1.55, 1.2); scene.add(camera);

// ---------- scena ----------
scene.add(new THREE.HemisphereLight(0xeef2ff, 0x40362e, 1.3));
// otoczenie dla materiałów PBR postaci (bez niego metal jest czarny)
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose(); }
const sun = new THREE.DirectionalLight(0xfff2e0, 2.4); sun.position.set(2.5, 5, 2.5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 14 }); sun.shadow.bias = -0.0005;
scene.add(sun);
const env = new THREE.Group(); scene.add(env);
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.95 }));
floor.position.y = -0.002; floor.receiveShadow = true; env.add(floor);
const grid = new THREE.GridHelper(30, 60, 0x5a6270, 0x464c56); grid.position.y = 0.0; env.add(grid);
const stage = new THREE.Group(); stage.position.set(0, 0, -2.4); scene.add(stage);
const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.35, 0.04, 64), new THREE.MeshStandardMaterial({ color: 0x5a6070, roughness: 0.6, transparent: true, opacity: 0.95 }));
disc.position.y = 0.02; disc.receiveShadow = true; stage.add(disc);
const ring = new THREE.Mesh(new THREE.RingGeometry(1.58, 1.62, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a94a8 })); ring.position.y = 0.042; stage.add(ring);
const FLOOR_Y = 0.04;
// oś przód/bok na talerzu
const actor = new THREE.Group(); actor.position.y = FLOOR_Y; stage.add(actor);
const rig = new Rig({ height: 1.75 }); actor.add(rig.root);
// znacznik kierunku pod postacią
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa040 })); arrow.position.set(0, 0.005, 0.35); actor.add(arrow);

// podgląd szkieletu z pliku (linie)
const srcGeom = new THREE.BufferGeometry(); srcGeom.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(600 * 3), 3));
const srcLines = new THREE.LineSegments(srcGeom, new THREE.LineBasicMaterial({ color: 0x40e0ff, depthTest: false, transparent: true, opacity: 0.9 }));
srcLines.renderOrder = 5; srcLines.visible = false; actor.add(srcLines);
const srcDots = new THREE.Points(srcGeom, new THREE.PointsMaterial({ color: 0x40e0ff, size: 0.03, depthTest: false })); srcDots.renderOrder = 5; srcDots.visible = false; actor.add(srcDots);

// ---------- stan ----------
const MODES = [['stand', 'Stój'], ['tpose', 'T-poza'], ['walkPlace', 'Chód w miejscu'], ['walkCircle', 'Spacer po okręgu'], ['clip', 'Plik ruchu'], ['pack', 'Ruchy z paczki'], ['walka', 'Walka'], ['sparing', 'Sparing']];
const st = { mode: 'stand', speed: 1, paused: false, t: 0, phase: 0, path: 0, clips: [], clip: null, clipT: 0, inPlace: false, showSrc: true, fade: 1, from: null, sel: null, msg: '', msgT: 0,
  skins: [], skinIdx: -1, skin: null, loading: false, packMove: 'idle', gestIdx: -1 };
// ruchy z paczki ASSETY_VR (ProcAnim liczony na żywo, w miejscu)
const pm = createPackMotion(); pm.object3D.visible = false; actor.add(pm.object3D);
const PACK_MOVES = [
  ['idle', 'Stój', (pa) => { pa.stopGesture(); pa.setSpeed(0); }], ['walk', 'Idź', (pa) => pa.setSpeed(1.4)], ['run', 'Biegnij', (pa) => pa.setSpeed(4.2)],
  ['dance', 'Tańcz', (pa) => pa.dance(true)], ['jump', 'Skocz', (pa) => pa.jump()], ['sit', 'Usiądź', (pa) => pa.sit()], ['lie', 'Połóż się', (pa) => pa.lieDown()],
  ['crouch', 'Kucnij', (pa) => pa.perform('crouch')], ['kneel', 'Klęknij', (pa) => pa.perform('kneel')], ['pickup', 'Podnieś', (pa) => pa.perform('pickup')],
  ['bow', 'Ukłoń się', (pa) => pa.perform('bow')], ['kick', 'Kopnij', (pa) => pa.perform('kick')], ['gest', 'Gest ▶', null],
];
const pose = newPose(), tmpPose = newPose();
let fromPose = rig.capture();
// ---------- walka ----------
const naZdarzenie = (co, x) => { if (co === 'swist') graj('swist', x.cios[3]); else if (co === 'upadek') graj('upadek'); };
const z1 = new Zawodnik(actor, { packMotion: createPackMotion, podloga: FLOOR_Y, na: naZdarzenie });
// przeciwnik powstaje dopiero przy pierwszym sparingu
let z2 = null, rig2 = null, skin2 = null, skin2Idx = -1, sparing = null, tok2 = 0; const actor2 = new THREE.Group(); actor2.visible = false; stage.add(actor2);
const naTrafienie = (w, o) => { graj(w === 'blok' ? 'blok' : 'cios', o.sila); };
function szykujSparing() {
  if (!z2) { rig2 = new Rig({ height: 1.75, body: 0x8a5a4a, joint: 0x3a9aff }); rig2.root.traverse((o) => { o.frustumCulled = false; }); actor2.add(rig2.root); z2 = new Zawodnik(actor2, { packMotion: createPackMotion, podloga: FLOOR_Y, na: naZdarzenie }); sparing = new Sparing(z1, z2, naTrafienie); rig2.setJointsVisible(rig.jointsVisible); }
  sparing.reset(); actor2.visible = true; setSkin2(skin2Idx >= 0 ? skin2Idx : st.skinIdx < 0 ? -1 : (st.skinIdx + 1) % st.skins.length);
}
async function setSkin2(i) {
  const n = st.skins.length; i = i < -1 ? n - 1 : i >= n ? -1 : i; if (i === skin2Idx && (skin2 || i < 0)) return; skin2Idx = i; const tok = ++tok2; if (skin2) { skin2.dispose(); skin2 = null; }
  rig2.setBodyVisible(i < 0); rig2.setJointsVisible(i < 0 && rig.jointsVisible); refresh(); if (i < 0) return;
  try { const s = await loadSkin(st.skins[i].src, rig2); if (tok !== tok2) { s.dispose(); return; } skin2 = s; actor2.add(s.holder); s.holder.traverse((o) => { o.frustumCulled = false; }); } catch (e) { if (tok === tok2) { console.error(e); skin2Idx = -1; rig2.setBodyVisible(true); } }
}
const UPADKI = [['tyl', 'Do tyłu'], ['przod', 'Do przodu'], ['bok', 'Na bok'], ['potkniecie', 'Podcięte nogi'], ['wybuch', 'Wybuch']];
const grupaRuchow = (g) => Object.entries(RUCHY).filter(([, r]) => r.grupa === g).map(([id, r]) => [id, r.nazwa]);
const CIOSY = grupaRuchow('cios'), KOPY = grupaRuchow('kop'), OBRONA = [...grupaRuchow('obrona'), ...grupaRuchow('akrobacja')];
function walka(id) {
  obudz(); if (st.mode !== 'walka' && st.mode !== 'sparing') setMode('walka');
  if (id.startsWith('pad-')) { z1.upadnij(id.slice(4)); msg('Upadek: ' + UPADKI.find((u) => u[0] === id.slice(4))[1]); return; }
  z1.zagraj(id); msg(RUCHY[id].nazwa);
}
// uderzenie przez użytkownika: ręka w VR albo kliknięcie; p i kier w układzie sceny (świat)
const _p = V(), _k = V(), _qs = new THREE.Quaternion();
function uderz(p, kier, sila) {
  if (st.mode !== 'walka' && st.mode !== 'sparing') return false;
  stage.worldToLocal(_p.copy(p)); _k.copy(kier).applyQuaternion(_qs.copy(stage.quaternion).invert()).normalize();
  for (const z of z2 && st.mode === 'sparing' ? [z1, z2] : [z1]) { const n = dotknij(z, _p, 0.08); if (!n) continue; const w = z.traf({ punkt: _p, kier: _k, sila, staw: n, gora: _k.y > 0.5 ? 1 : 0, dol: /Leg|Foot/.test(n) ? 1 : 0 }); graj(w === 'blok' ? 'blok' : 'cios', sila); return true; }
  return false;
}
function msg(s) { st.msg = s; st.msgT = 3; const el = document.getElementById('msg'); if (el) { el.textContent = s; clearTimeout(msg.h); msg.h = setTimeout(() => { el.textContent = ''; }, 3000); } }
function setMode(m) {
  if (m === 'clip' && !st.clips.length) { msg('Najpierw wczytaj plik ruchu (BVH, JSON albo CSV)'); return; }
  fromPose = rig.capture(); st.fade = 0; st.mode = m;
  pm.object3D.visible = m === 'pack';
  if (m !== 'sparing') actor2.visible = false;
  if (m !== 'walkCircle') { actor.position.y = FLOOR_Y; actor.rotation.x = actor.rotation.z = 0; actor.position.x = 0; actor.position.z = 0; actor.rotation.y = 0; }
  if (m === 'clip' && !st.clip) st.clip = st.clips[st.clips.length - 1];
  if (m === 'clip') st.clipT = 0;
  if (m === 'walka') { obudz(); z1.reset(); } else if (m === 'sparing') { obudz(); szykujSparing(); st.fade = 1; }
  if (m !== 'stand' && m !== 'tpose') menu.karta = m === 'pack' ? 'paczka' : m === 'walka' || m === 'sparing' ? 'walka' : menu.karta;
  buildDom(); msg(MODES.find((x) => x[0] === m)[1]);
}
function action(a) {
  const [k, v] = a.split(':');
  if (k === 'mode') setMode(v);
  else if (k === 'pause') { st.paused = !st.paused; msg(st.paused ? 'Pauza' : 'Odtwarzanie'); }
  else if (k === 'speed') { st.speed = Math.max(0.1, Math.min(3, st.speed * (v === '+' ? 1.25 : 0.8))); msg(`Tempo ×${st.speed.toFixed(2)}`); }
  else if (k === 'joints') { rig.setJointsVisible(!rig.jointsVisible); rig2?.setJointsVisible(rig.jointsVisible); }
  else if (k === 'body') { const o = rig.bodyMat.opacity < 1 ? 1 : 0.35; rig.setBodyOpacity(o); st.skin?.setOpacity(o); }
  else if (k === 'src') { st.showSrc = !st.showSrc; }
  else if (k === 'inplace') { st.inPlace = !st.inPlace; msg(st.inPlace ? 'Ruch w miejscu' : 'Ruch z przesunięciem'); }
  else if (k === 'nextclip') { if (st.clips.length) { st.clip = st.clips[(st.clips.indexOf(st.clip) + 1) % st.clips.length]; setMode('clip'); msg(st.clip.name); } else msg('Brak wczytanych plików'); }
  else if (k === 'export') exportWalk();
  else if (k === 'load') document.getElementById('file')?.click();
  else if (k === 'recenter') recenter();
  else if (k === 'skin') { if (v === 'load') document.getElementById('fileglb')?.click(); else if (v === 'none') setSkin(-1); else setSkin(st.skinIdx + (v === '-' ? -1 : 1)); }
  else if (k === 'pack') packMove(v);
  else if (k === 'walka') walka(v);
  else if (k === 'karta') menu.karta = v;
  else if (k === 'skin2') { if (z2) setSkin2(skin2Idx + (v === '-' ? -1 : 1)); }
  else if (k === 'menu') window.doMenu();
  buildDom(); menu.dirty = true;
}

// ---------- pliki ruchu ----------
async function addFile(name, text) {
  try {
    const c = await loadMotionFile(name, text);
    st.clips.push(c); st.clip = c; setMode('clip');
    msg(`Wczytano „${c.name}”: ${c.n} klatek, ${c.fps.toFixed(0)} kl/s, ${c.duration.toFixed(1)} s, stawy dopasowane: ${c.mapped}/${c.total}`);
  } catch (e) { console.error(e); msg('Błąd pliku: ' + e.message); }
}
function exportWalk() {
  const c = bakeClip('chod_proceduralny', 1 / GAIT.freq, 30, (t) => gaitPose(t * GAIT.freq, 1, newPose()));
  const blob = new Blob([JSON.stringify(clipToJSON(c))], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'chod_proceduralny.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); msg('Zapisano przykładowy plik JSON (chód)');
}
window.addEventListener('dragover', (e) => { e.preventDefault(); });
window.addEventListener('drop', async (e) => { e.preventDefault(); for (const f of e.dataTransfer.files) await dropped(f); });
async function dropped(f) { if (/\.(glb|gltf)$/i.test(f.name)) await addSkinFile(f.name, await f.arrayBuffer()); else await addFile(f.name, await f.text()); }

// ---------- postacie z takielunkiem ----------
// st.skins: [{ id, label, src }] — src: nazwa z katalogu ASSETY_VR albo { name, buffer } (plik użytkownika)
let loadTok = 0;
async function setSkin(i) {
  const n = st.skins.length; if (!n && i >= 0) { msg('Brak postaci — wczytaj plik GLB'); return; }
  i = i < -1 ? n - 1 : i >= n ? -1 : i;                       // −1 = sam szkielet ze stawami
  if (st.skin) { st.skin.dispose(); st.skin = null; }
  st.skinIdx = i; const tok = ++loadTok;
  if (i < 0) { st.loading = false; rig.setBodyVisible(true); msg('Szkielet ze stawami'); refresh(); return; }
  const it = st.skins[i]; st.loading = true; msg(`Wczytuję: ${it.label}…`); refresh();
  try {
    const s = await loadSkin(it.src, rig);
    if (tok !== loadTok) { s.dispose(); return; }             // w międzyczasie wybrano inną postać
    st.skin = s; actor.add(s.holder); s.holder.traverse((o) => { o.frustumCulled = false; });
    rig.setBodyVisible(false); if (rig.jointsVisible) rig.setJointsVisible(false);
    if (rig.bodyMat.opacity < 1) s.setOpacity(rig.bodyMat.opacity);
    pm.object3D.scale.setScalar(s.rt.scale * pm.k);
    msg(`${s.name}: ${s.tris} trójkątów` + (s.missing.length ? `, brak kości: ${s.missing.slice(0, 4).join(', ')}` : ''));
  } catch (e) { if (tok !== loadTok) return; console.error(e); msg('Nie udało się wczytać postaci: ' + e.message); st.skinIdx = -1; rig.setBodyVisible(true); }
  finally { if (tok === loadTok) { st.loading = false; refresh(); } }
}
async function addSkinFile(name, buffer) {
  const lb = name.replace(/\.glb$/i, ''); st.skins.push({ id: 'plik:' + name, label: lb, short: lb.slice(0, 22), src: { name, buffer }, own: true });
  await setSkin(st.skins.length - 1);
}
function refresh() { buildDom(); menu.dirty = true; }
// ruch z paczki: przełącza tryb i wydaje polecenie ProcAnim
function packMove(id) {
  if (st.mode !== 'pack') setMode('pack');
  const mv = PACK_MOVES.find((m) => m[0] === id); if (!mv) return;
  const pa = pm.pa;
  if (id === 'gest') {
    st.gestIdx = (st.gestIdx + 1) % pm.gesty.length; const g = pm.gesty[st.gestIdx];
    pa.gesture(g.nazwa); msg(`Gest: ${g.opis}`);
  } else { if (id !== 'jump') pa.stopGesture(); mv[2](pa); msg(mv[1]); }
  st.packMove = id;
}

// ---------- animacja ----------
function computePose(dt) {
  const adv = st.paused ? 0 : dt * st.speed;
  st.t += adv;
  if (st.mode === 'stand') standPose(st.t, pose);
  else if (st.mode === 'tpose') tPose(pose);
  else if (st.mode === 'walkPlace' || st.mode === 'walkCircle') {
    st.phase += adv * GAIT.freq; gaitPose(st.phase, 1, pose);
    if (st.mode === 'walkCircle') {
      const R = 1.6; st.path += adv * GAIT.stride * GAIT.freq / R;
      actor.position.set(Math.cos(st.path) * R, FLOOR_Y, -Math.sin(st.path) * R);
      actor.rotation.y = st.path + Math.PI;          // styczna (idzie przeciwnie do wskazówek zegara, patrząc z góry)
    }
  } else if (st.mode === 'clip' && st.clip) {
    st.clipT += adv; sampleClip(st.clip, st.clipT, pose);
    if (st.inPlace) { pose.hips.x = 0; pose.hips.z = 0; }
  } else if (st.mode === 'pack') {
    pm.pa.update(adv); pm.toPose(pose);
  } else if (st.mode === 'walka' || st.mode === 'sparing') {
    // stały krok, żeby trafienia i fizyka działały tak samo przy każdej liczbie klatek
    st.zapas = Math.min(0.1, (st.zapas || 0) + adv); while (st.zapas >= 1 / 90) { st.zapas -= 1 / 90; if (st.mode === 'sparing') { sparing.update(1 / 90); z2.update(1 / 90); } z1.update(1 / 90); }
    if (st.mode === 'walka') z1.naTalerz(1.6, adv);
    rig.apply(z1.poza); for (const n in z1.poza.rot) pose.rot[n].copy(z1.poza.rot[n]); pose.hips.copy(z1.poza.hips);
    if (st.mode === 'sparing') { rig2.apply(z2.poza); if (skin2) { const f = z2.stoi ? PALCE.piesc : null; skin2.update(f, f); } }
  }
  if (st.fade < 1) { st.fade = Math.min(1, st.fade + dt / 0.35); blendPose(fromPose, pose, st.fade * st.fade * (3 - 2 * st.fade), tmpPose); rig.apply(tmpPose); }
  else rig.apply(pose);
  // postać z takielunkiem robi to samo co szkielet (w ruchach z paczki także palce i dosięganie rąk)
  if (st.skin) {
    const P = st.mode === 'pack', piesc = (st.mode === 'walka' || st.mode === 'sparing') && z1.stoi ? PALCE.piesc : null;
    st.skin.update(P ? pm.pa.fingers.L : piesc, P ? pm.pa.fingers.R : piesc, P && st.fade >= 1 ? pm.pa.reach : null, P ? pm.pa.armLength : null);
  }
  // szkielet z pliku
  const sp = st.mode === 'clip' && st.clip && st.showSrc ? sourcePositions(st.clip, st.clipT) : null;
  srcLines.visible = srcDots.visible = !!sp;
  if (sp) {
    const J = st.clip.src.joints, a = srcGeom.attributes.position.array; let n = 0;
    for (let k = 0; k < J.length && n < 598; k++) {
      const p = J[k].parent; if (p < 0 || !sp[p] || !sp[k]) continue;
      const P = sp[p], C = sp[k];
      const ox = st.inPlace ? sp[0].x : 0, oz = st.inPlace ? sp[0].z : 0;
      a.set([P.x - ox, P.y, P.z - oz, C.x - ox, C.y, C.z - oz], n * 3); n += 2;
    }
    srcGeom.setDrawRange(0, n); srcGeom.attributes.position.needsUpdate = true;
    srcLines.position.x = 0.9;  // obok postaci, żeby się nie nakładały
    srcDots.position.x = 0.9;
  }
}

// ---------- menu VR ----------
const KARTY = [['walka', 'Walka'], ['ruch', 'Ruch'], ['paczka', 'Taniec i gesty'], ['widok', 'Widok']];
class Menu extends CanvasPanel {
  constructor() { super(860, 900, 0.72); this.buttons = []; this.dirty = true; this.hover = -1; this.karta = 'walka'; }
  draw() {
    const key = [this.karta, st.mode, st.paused, st.skinIdx, skin2Idx, st.loading, st.packMove, st.gestIdx, st.speed, rig.jointsVisible, rig.bodyMat.opacity, st.showSrc, st.inPlace, st.clip && st.clip.name, this.hover, st.msgT > 0 ? st.msg : '', sparing ? sparing.wynik.join() : ''].join('|');
    if (key === this.last) return; this.last = key;
    const c = this.ctx; this.background('rgba(255,170,80,0.8)'); this.buttons = [];
    const btn = (x, y, w, h, label, act, on, kol) => {
      const i = this.buttons.length; this.buttons.push({ x, y, w, h, act });
      c.fillStyle = on ? '#e8a050' : i === this.hover ? '#6a5a48' : kol || '#3c342c'; this.roundRect(x, y, w, h, 14); c.fill();
      c.fillStyle = on ? '#1a1208' : '#f4ead8'; c.font = 'bold 25px system-ui'; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 9, w - 12); c.textAlign = 'left';
    };
    const siatka = (l, y, n, on, kol) => { const w = (800 - (n - 1) * 12) / n; l.forEach(([a, t], i) => btn(30 + (i % n) * (w + 12), y + Math.floor(i / n) * 66, w, 56, t, a, on?.(a), kol)); return y + Math.ceil(l.length / n) * 66; };
    const tyt = (t, y) => { c.fillStyle = '#ffe0b8'; c.font = 'bold 24px system-ui'; c.fillText(t, 30, y + 20); return y + 32; };
    btn(30, 24, 250, 60, '☰ Menu główne', 'menu', false, '#5a2a4a'); btn(300, 24, 110, 60, '◀', 'skin:-'); btn(720, 24, 110, 60, '▶', 'skin:+');
    c.fillStyle = '#f4ead8'; c.font = 'bold 26px system-ui'; c.textAlign = 'center'; c.fillText(st.loading ? 'wczytuję…' : skinLabel(), 565, 64, 290); c.textAlign = 'left';
    KARTY.forEach(([id, l], i) => btn(30 + i * 203, 100, 191, 62, l, 'karta:' + id, this.karta === id)); let y = 178;
    if (this.karta === 'walka') {
      const W = (l) => l.map(([id, t]) => ['walka:' + id, t]);
      y = tyt('Ciosy', y); y = siatka(W(CIOSY), y, 3); y = tyt('Kopnięcia', y); y = siatka(W(KOPY), y, 4); y = tyt('Obrona i akrobacje', y); y = siatka(W(OBRONA), y, 5); y = tyt('Upadki (fizyka)', y); y = siatka(W(UPADKI.map(([a, b]) => ['pad-' + a, b])), y, 5, null, '#5a2a22');
      y += 6; btn(30, y, 300, 60, 'Sparing', 'mode:sparing', st.mode === 'sparing', '#2a4a6a'); if (st.mode === 'sparing') { btn(345, y, 60, 60, '◀', 'skin2:-'); btn(770, y, 60, 60, '▶', 'skin2:+'); c.fillStyle = '#f4ead8'; c.font = '24px system-ui'; c.textAlign = 'center'; c.fillText(skin2Idx < 0 ? 'Szkielet ze stawami' : st.skins[skin2Idx].short, 587, y + 27, 350); c.fillText(`Nokauty: ${sparing.wynik[0]} : ${sparing.wynik[1]}`, 587, y + 55, 350); c.textAlign = 'left'; } y += 84;
      c.fillStyle = '#d8c8b0'; c.font = '22px system-ui'; c.fillText('Uderz postać własną ręką — im szybciej, tym mocniej.', 30, y, 800);
    } else if (this.karta === 'ruch') {
      y = siatka([['mode:stand', 'Stój'], ['mode:tpose', 'T-poza'], ['mode:walkPlace', 'Chód w miejscu'], ['mode:walkCircle', 'Spacer po okręgu'], ['nextclip', 'Plik ruchu'], ['inplace', 'Ruch w miejscu']], y, 2, (a) => a === 'mode:' + st.mode || a === 'nextclip' && st.mode === 'clip' || a === 'inplace' && st.inPlace);
      y += 40; c.fillStyle = '#d8c8b0'; c.font = '22px system-ui'; c.fillText(st.clip ? `Plik: ${st.clip.name.slice(0, 40)} (${st.clips.length})` : 'Pliki ruchu wczytasz na komputerze (przeciągnij na stronę)', 30, y, 800);
    } else if (this.karta === 'paczka') {
      y = siatka(PACK_MOVES.map(([id, l]) => ['pack:' + id, l]), y, 3, (a) => st.mode === 'pack' && a === 'pack:' + st.packMove);
      if (st.mode === 'pack' && st.packMove === 'gest' && st.gestIdx >= 0) { c.fillStyle = '#d8c8b0'; c.font = '24px system-ui'; c.fillText('Gest: ' + pm.gesty[st.gestIdx].opis, 30, y + 36, 800); }
    } else {
      y = siatka([['joints', 'Stawy'], ['body', 'Ciało przezr.'], ['src', 'Szkielet pliku'], ['skin:none', 'Sam szkielet'], ['recenter', 'Przed Tobą']], y, 2, (a) => a === 'joints' && rig.jointsVisible || a === 'body' && rig.bodyMat.opacity < 1 || a === 'src' && st.showSrc || a === 'skin:none' && st.skinIdx < 0);
    }
    // tempo — zawsze na dole
    btn(30, 814, 150, 60, st.paused ? '▶' : '❚❚', 'pause'); btn(200, 814, 90, 60, '−', 'speed:-'); btn(420, 814, 90, 60, '+', 'speed:+'); c.fillStyle = '#f4ead8'; c.font = 'bold 26px system-ui'; c.textAlign = 'center'; c.fillText(`×${st.speed.toFixed(2)}`, 355, 853); c.textAlign = 'left';
    if (st.msgT > 0 && !st.msg.startsWith('Gest:')) { c.fillStyle = '#ffcf8a'; c.font = '22px system-ui'; c.fillText(st.msg, 530, 852, 300); }
    this.tex.needsUpdate = true;
  }
  hit(x, y) { return this.buttons.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
}
const SHORT = { zolnierz: 'Żołnierz', manekin: 'Manekin', cywil: 'Cywil', kosmita: 'Kosmita', straznik_kosmiczny: 'Strażnik', rycerz_z_peleryna: 'Rycerz z peleryną', rycerz_bez_helmu: 'Rycerz', kostucha: 'Kostucha', upior: 'Upiór' };
function skinLabel() { return st.skinIdx < 0 ? 'Szkielet ze stawami' : st.skins[st.skinIdx].short || st.skins[st.skinIdx].label; }
const menu = new Menu(); menu.mesh.position.set(-1.05, 1.3, -1.3); menu.mesh.rotation.y = 0.55; scene.add(menu.mesh);

// ---------- VR: kontrolery i dłonie ----------
const ray = new THREE.Raycaster();
const ctrls = [0, 1].map((i) => {
  const c = renderer.xr.getController(i), g = renderer.xr.getControllerGrip(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffc080 }));
  line.scale.z = 2; c.add(line); scene.add(c); scene.add(g);
  g.add(new XRControllerModelFactory().createControllerModel(g));
  const h = { c, g, line, source: null };
  c.addEventListener('connected', (e) => { h.source = e.data; line.visible = true; });
  c.addEventListener('disconnected', () => { h.source = null; });
  c.addEventListener('selectstart', () => { const b = pointMenu(h); if (b >= 0) action(menu.buttons[b].act); });
  return h;
});
const tmpM = new THREE.Matrix4(), _v = V();
function pointMenu(h) {
  tmpM.identity().extractRotation(h.c.matrixWorld);
  ray.ray.origin.setFromMatrixPosition(h.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
  const hit = ray.intersectObject(menu.mesh, false)[0];
  h.line.scale.z = hit ? hit.distance : 2;
  if (!hit) return -1;
  return menu.hit(hit.uv.x * menu.canvas.width, (1 - hit.uv.y) * menu.canvas.height);
}
function xrTick(dt) {
  let hov = -1;
  for (const h of ctrls) {
    if (!h.source) continue;
    const b = pointMenu(h); if (b >= 0) hov = b;
    // ręka uderza w postać: liczy się prędkość kontrolera / dłoni
    { const p = h.g.getWorldPosition(h.poz ||= V()), v = h.pop ? _v.subVectors(p, h.pop).multiplyScalar(1 / Math.max(dt, 0.004)) : _v.set(0, 0, 0); (h.pop ||= V()).copy(p); h.cd = Math.max(0, (h.cd || 0) - dt); const s = v.length(); if (s > 1.3 && s < 14 && !h.cd && uderz(p, v, Math.min(2.2, 0.25 + s / 2.6))) { h.cd = 0.4; h.source.gamepad?.hapticActuators?.[0]?.pulse?.(Math.min(1, s / 4), 60); } }
    const gp = h.source.gamepad; if (!gp || gp.axes.length < 4) continue;
    const ax = gp.axes[2], ay = gp.axes[3];
    if (h.source.handedness === 'right') {
      if (Math.abs(ax) > 0.2) stage.rotation.y += ax * dt * 1.5;
      if (Math.abs(ay) > 0.2) { const d = V(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize(); stage.position.addScaledVector(d, -ay * dt * 1.5); }
    } else if (Math.abs(ay) > 0.5) { st.speed = Math.max(0.1, Math.min(3, st.speed * Math.exp(-ay * dt))); }
  }
  if (hov !== menu.hover) { menu.hover = hov; }
}
// postać 2,4 m przed użytkownikiem, przodem do niego
function recenter() {
  const p = V(), d = V(0, 0, -1);
  if (renderer.xr.isPresenting) { const xc = renderer.xr.getCamera(); xc.getWorldPosition(p); d.applyQuaternion(xc.quaternion); }
  else { p.set(0, 1.6, 0); }
  d.y = 0; if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
  stage.position.set(p.x + d.x * 2.4, 0, p.z + d.z * 2.4); stage.rotation.y = Math.atan2(-d.x, -d.z);
  const m = p.clone().addScaledVector(d, 1.2).add(V(-d.z, 0, d.x).multiplyScalar(-0.95)); menu.mesh.position.set(m.x, 1.3, m.z);
  menu.mesh.lookAt(p.x, 1.3, p.z);
}

// ---------- komputer ----------
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.0, -2.4); controls.enableDamping = true; controls.update();
const mouse = new THREE.Vector2();
const selMat = new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x40e0ff, emissiveIntensity: 0.6 });
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || renderer.xr.isPresenting) return;
  mouse.set(e.clientX / window.innerWidth * 2 - 1, -e.clientY / window.innerHeight * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const mh = ray.intersectObject(menu.mesh, false)[0];
  if (mh) { const b = menu.hit(mh.uv.x * menu.canvas.width, (1 - mh.uv.y) * menu.canvas.height); if (b >= 0) action(menu.buttons[b].act); return; }
  if (st.mode === 'walka' || st.mode === 'sparing') { const h = ray.intersectObjects(rig2 && st.mode === 'sparing' ? [...rig.bodyMeshes, ...rig2.bodyMeshes] : rig.bodyMeshes, false)[0]; if (h) uderz(h.point, ray.ray.direction, e.shiftKey ? 1.9 : 0.95); return; }
  const hit = ray.intersectObjects(rig.jointsVisible ? rig.jointMeshes : rig.bodyMeshes, false)[0];
  select(hit ? hit.object.userData.joint : null);
});
function select(name) {
  if (st.sel) for (const m of rig.jointMeshes) if (m.userData.joint === st.sel) m.material = rig.jointMat;
  st.sel = name;
  if (name) for (const m of rig.jointMeshes) if (m.userData.joint === name) m.material = selMat;
}
function infoTick() {
  const el = document.getElementById('info'); if (!el) return;
  if (!st.sel) { el.textContent = ''; return; }
  const b = rig.bones[st.sel], e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ'), d = (v) => (v * 180 / Math.PI).toFixed(0).padStart(4);
  el.textContent = `${st.sel}  (rodzic: ${PARENT[st.sel] || '—'})\nobrót lokalny XYZ [°]: ${d(e.x)} ${d(e.y)} ${d(e.z)}`;
}
window.addEventListener('keydown', (e) => {
  const k = { Digit1: 'mode:stand', Digit2: 'mode:tpose', Digit3: 'mode:walkPlace', Digit4: 'mode:walkCircle', Digit5: 'nextclip', Space: 'pause', KeyJ: 'joints', KeyB: 'body', KeyS: 'src', KeyM: 'inplace', Equal: 'speed:+', Minus: 'speed:-', KeyO: 'load', BracketLeft: 'skin:-', BracketRight: 'skin:+', KeyG: 'pack:gest', Digit6: 'pack:dance', KeyN: 'skin:none', Digit7: 'mode:walka', Digit8: 'mode:sparing', KeyQ: 'walka:prosty_l', KeyW: 'walka:prosty_p', KeyE: 'walka:sierpowy', KeyR: 'walka:podbrodkowy', KeyT: 'walka:kombinacja', KeyY: 'walka:kop_przod', KeyU: 'walka:okrezne', KeyI: 'walka:z_obrotu', KeyP: 'walka:z_wyskoku', KeyH: 'walka:pad-tyl', KeyK: 'walka:pad-wybuch', KeyL: 'walka:salto' }[e.code];
  if (k) { action(k); if (e.code === 'Space') e.preventDefault(); }
  if (e.code === 'Period' && st.paused && st.mode === 'clip' && st.clip) { st.clipT += 1 / st.clip.fps; }
  if (e.code === 'Comma' && st.paused && st.mode === 'clip' && st.clip) { st.clipT -= 1 / st.clip.fps; }
});

// ---------- panel HTML ----------
function buildDom() {
  const el = document.getElementById('tools'); if (!el) return;
  const b = (a, l, on) => `<button data-a="${a}" class="${on ? 'on' : ''}">${l}</button>`;
  el.innerHTML = `<div class="row">${MODES.filter((m) => m[0] !== 'pack' && m[0] !== 'sparing').map(([m, l]) => b(m === 'clip' ? 'nextclip' : 'mode:' + m, l, st.mode === m)).join('')}</div>`
    + `<div class="row">${b('pause', st.paused ? '▶ Graj' : '❚❚ Pauza')}${b('speed:-', '−')}<span>tempo ×${st.speed.toFixed(2)}</span>${b('speed:+', '+')}</div>`
    + `<div class="row">${b('joints', 'Stawy', rig.jointsVisible)}${b('body', 'Ciało przezroczyste', rig.bodyMat.opacity < 1)}${b('src', 'Szkielet z pliku', st.showSrc)}${b('inplace', 'Ruch w miejscu', st.inPlace)}</div>`
    + `<div class="row">${b('load', 'Wczytaj plik ruchu…')}${b('export', 'Zapisz przykład JSON')}</div>`
    + `<div class="row"><b>Postać:</b>${b('skin:none', 'Szkielet', st.skinIdx < 0)}${st.skins.map((x, i) => `<button data-s="${i}" class="${i === st.skinIdx ? 'on' : ''}" title="${x.label}">${x.thumb ? `<img src="${x.thumb}" alt="">` : ''}${x.short}</button>`).join('')}${b('skin:load', 'Wczytaj własny GLB…')}</div>`
    + (st.loading ? '<div class="row"><span>Wczytuję postać…</span></div>' : '')
    + `<div class="row"><b>Ruchy z paczki:</b>${PACK_MOVES.map(([id, l]) => b('pack:' + id, l, st.mode === 'pack' && st.packMove === id)).join('')}</div>`
    + `<div class="row"><b>Ciosy:</b>${CIOSY.map(([id, l]) => b('walka:' + id, l)).join('')}</div>`
    + `<div class="row"><b>Kopnięcia:</b>${KOPY.map(([id, l]) => b('walka:' + id, l)).join('')}</div>`
    + `<div class="row"><b>Obrona i akrobacje:</b>${OBRONA.map(([id, l]) => b('walka:' + id, l)).join('')}</div>`
    + `<div class="row"><b>Upadki (fizyka):</b>${UPADKI.map(([id, l]) => b('walka:pad-' + id, l)).join('')}</div>`
    + `<div class="row"><b>Dwie postacie:</b>${b('mode:sparing', 'Sparing', st.mode === 'sparing')}${st.mode === 'sparing' ? b('skin2:-', '◀ przeciwnik') + b('skin2:+', 'przeciwnik ▶') : ''}<span>Kliknij postać, żeby ją uderzyć (Shift: mocno)</span></div>`
    + (st.mode === 'pack' && st.gestIdx >= 0 && st.packMove === 'gest' ? `<div class="row"><span>Gest ${st.gestIdx + 1}/${pm.gesty.length}: ${pm.gesty[st.gestIdx].opis}</span></div>` : '')
    + (st.mode === 'clip' && st.clip ? `<div class="row"><input id="scrub" type="range" min="0" max="${st.clip.duration}" step="0.001" value="0" style="flex:1"></div><div class="row"><span id="cliplabel"></span></div>` : '');
  el.querySelectorAll('[data-a]').forEach((x) => { x.onclick = () => action(x.dataset.a); });
  el.querySelectorAll('[data-s]').forEach((x) => { x.onclick = () => setSkin(+x.dataset.s); });
  const sc = document.getElementById('scrub');
  if (sc) sc.oninput = () => { st.clipT = +sc.value; st.paused = true; };
}
function scrubTick() {
  const sc = document.getElementById('scrub'), lb = document.getElementById('cliplabel');
  if (!sc || !st.clip) return;
  const t = ((st.clipT % st.clip.duration) + st.clip.duration) % st.clip.duration;
  if (document.activeElement !== sc) sc.value = t;
  if (lb) lb.textContent = `${st.clip.name} — ${t.toFixed(2)} / ${st.clip.duration.toFixed(2)} s, klatka ${Math.floor(t * st.clip.fps) + 1}/${st.clip.n}`;
}

// ---------- pętla ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (st.msgT > 0) st.msgT -= dt;
  if (renderer.xr.isPresenting) xrTick(dt); else controls.update();
  computePose(dt);
  infoTick(); scrubTick(); menu.draw();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
rozgrzej(renderer, scene, camera);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// ---------- start ----------
async function startXR(ar) {
  try {
    const session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    env.visible = !ar; scene.background = ar ? null : BG; scene.fog = ar ? null : MGLA; disc.material.opacity = ar ? 0.35 : 0.95;
    session.addEventListener('end', () => { document.body.classList.remove('in-xr'); env.visible = true; scene.background = BG; scene.fog = MGLA; disc.material.opacity = 0.95; });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    setTimeout(recenter, 400);
  } catch (err) { console.error(err); alert('Nie udało się uruchomić VR: ' + err.message); }
}
(async () => {
  const bvr = document.getElementById('btn-vr'), bar = document.getElementById('btn-ar'), note = document.getElementById('xr-note');
  bvr.onclick = () => startXR(false); bar.onclick = () => startXR(true);
  document.getElementById('btn-start').onclick = () => document.getElementById('panel').classList.add('small');
  const fi = document.getElementById('file');
  if (fi) fi.onchange = async () => { for (const f of fi.files) await dropped(f); fi.value = ''; };
  const fg = document.getElementById('fileglb');
  if (fg) fg.onchange = async () => { for (const f of fg.files) await dropped(f); fg.value = ''; };
  for (const m of await catalog()) st.skins.push({ id: m.nazwa, label: m.opis, short: SHORT[m.nazwa] || m.nazwa, src: m.nazwa, thumb: './assety-vr/gotowe/' + m.miniatura });
  buildDom(); menu.dirty = true;
  // ?motion=ścieżka — wczytaj plik z serwera, ?mode=stand|tpose|walkPlace|walkCircle
  const q = new URLSearchParams(location.search);
  if (q.get('mode') && MODES.some((m) => m[0] === q.get('mode'))) setMode(q.get('mode'));
  if (q.get('postac')) { const i = st.skins.findIndex((x) => x.id === q.get('postac')); if (i >= 0) await setSkin(i); }
  if (q.get('ruch')) packMove(q.get('ruch'));
  if (q.get('motion')) { try { const r = await fetch(q.get('motion')); await addFile(q.get('motion').split('/').pop(), await r.text()); } catch (e) { msg('Nie udało się pobrać pliku ruchu'); } }
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — podgląd na komputerze.' : 'WebXR wymaga HTTPS.'; bvr.disabled = bar.disabled = true; return; }
  const vr = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false), ar = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  bvr.disabled = !vr; bar.disabled = !ar; if (!vr) note.textContent = 'Brak gogli VR — podgląd na komputerze.';
})();
scene.traverse((o) => { o.frustumCulled = false; });
window.__char = { z1, get z2() { return z2; }, get sparing() { return sparing; }, get skin2() { return skin2; }, uderz, computePose, menu,  renderer, menuMesh: menu.mesh, rig, st, action, setMode, addFile, addSkinFile, setSkin, packMove, pm, scene, camera, controls, stage, actor, THREE, JOINT_NAMES, pose };
