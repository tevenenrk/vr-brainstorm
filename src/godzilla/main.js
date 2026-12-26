import { CHMURY, uChmur } from '../szczegol.js';
import * as THREE from 'three';
import { CanvasPanel } from '../hud.js';
import { City, CW, CH, HALF, GR, WATER_Z } from './city.js';
import { kolobrzeg } from './kolobrzeg.js';
import { Bodies, Dust, Clusters } from './physics.js';
import { Kaiju, KAIJU_COLORS } from './kaiju.js';
import { KaijuAI } from './ai.js';
import { Fire } from './fire.js';
import { People } from './people.js';
import { KaijuAudio } from './audio.js';
import { Robot } from './robot.js';
import { Traffic } from './traffic.js';
import { nowyLod, przyciskModeli, modeleGodzilla } from '../modele.js';
import { rozgrzej } from '../usprawnienia.js';

const params = new URLSearchParams(location.search);
const rnd = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SIZES = [{ S: 35, name: 'mały (55 m)' }, { S: 60, name: 'klasyczny (95 m)' }, { S: 90, name: 'ogromny (145 m)' }];
let sizeI = 1, S = SIZES[sizeI].S;
const EYE = 1.6;
const K = { hand: 0.022, held: 0.05, body: 0.6, tail: 0.035, hero: 0.03, fist: 8 };    // energia uderzenia = K · v² (v w m/s świata)
const FOG_D = 0.0011;
// tryby: widok 'kaiju' (jesteś potworem), 'drone' (obserwator z lotu ptaka), 'human' (mieszkaniec)
const MODES = {
  free: { name: 'Swobodnie', short: 'Swobodnie', view: 'kaiju', desc: 'Jesteś potworem, miasto jest Twoje — bez przeciwnika.' },
  robot: { name: 'Walka z robotem', short: 'Robot', view: 'kaiju', desc: 'Od razu nadchodzi wielki robot-bokser. Bij, blokuj, ziej.' },
  rival: { name: 'Walka z potworem', short: 'Rywal', view: 'kaiju', desc: 'Drugi potwór (czerwony) — pazury, ogon i ognisty oddech.' },
  watch: { name: 'Obserwacja walki', short: 'Obserwuj walkę', view: 'drone', desc: 'Potwór kontra robot. Latasz kamerą i patrzysz z bliska.' },
  rampage: { name: 'Obserwacja: potwór w mieście', short: 'Obserwuj potwora', view: 'drone', desc: 'Potwór bez przeciwnika niszczy miasto, Ty patrzysz.' },
  resident: { name: 'Mieszkaniec', short: 'Mieszkaniec', view: 'human', desc: 'Jesteś człowiekiem na ulicy, potwór wychodzi z zatoki. Przeżyj.' },
  residentFight: { name: 'Mieszkaniec w czasie walki', short: 'Mieszk.: walka', view: 'human', desc: 'Potwór i robot walczą w centrum miasta, a Ty jesteś na ulicy obok. Przeżyj.' },
  hero: { name: 'Superbohater', short: 'Superbohater', view: 'hero', desc: 'Latasz (turbo), taranujesz potwora, strzelasz laserem z oczu, rzucasz czym chcesz.' },
};
const GIANT_T = 0.62;           // tempo olbrzymów (robot, potwory SI): wolniej = czuć masę
let mode = MODES[params.get('mode')] ? params.get('mode') : 'free';
const view = () => MODES[mode].view;
let VS = S;                     // skala widza (rig): potwór = S, mieszkaniec i obserwator = 1

// ---------- scena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const FOG = new THREE.Color(0xa8b4c0);
scene.background = FOG;
scene.fog = new THREE.FogExp2(FOG, FOG_D * S);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.02, 140);
camera.rotation.order = 'YXZ';
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const sky = new THREE.Mesh(new THREE.SphereGeometry(2800, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: uChmur({ top: { value: new THREE.Color(0x3f74b4) }, bot: { value: FOG }, slo: { value: new THREE.Vector3(-300, 500, 200).normalize() } }),
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w * 0.999999; }',
  fragmentShader: `${CHMURY} uniform vec3 top, bot, slo; varying vec3 vP; void main(){ vec3 d = normalize(vP); gl_FragColor = vec4(chmury(mix(bot, top, smoothstep(0.0, 0.5, d.y)), d, slo, 0.52, vec3(0.95, 0.94, 0.92), vec3(0.4, 0.46, 0.55)), 1.0);\n#include <colorspace_fragment>\n}` }));
sky.frustumCulled = false; sky.renderOrder = 6; scene.add(sky);   // niebo na końcu brył: liczone tylko tam, gdzie je widać
scene.add(new THREE.HemisphereLight(0xdde8f0, 0x6a6458, 1.6));
const sun = new THREE.DirectionalLight(0xfff0dc, 1.9); sun.position.set(-300, 500, 200); scene.add(sun);

// miejscowości do wyboru: zmyślona metropolia i nadmorski fragment Kołobrzegu z prawdziwej mapy
const MIASTA = {
  metropolia: { name: 'Metropolia', daj: () => null },
  kolobrzeg: { name: 'Kołobrzeg', daj: kolobrzeg },
};
const MIASTO_KEYS = Object.keys(MIASTA);
function ustawSlonce() { sun.position.set(...(city.miasto && city.miasto.slonce || [-300, 500, 200])); sky.material.uniforms.slo.value.copy(sun.position).normalize(); }
let miasto = MIASTA[params.get('miasto')] ? params.get('miasto') : 'metropolia';
const city = new City(scene, Number(params.get('seed')) || 7, MIASTA[miasto].daj()); ustawSlonce();
// miejsca startu w każdej miejscowości
const START0 = { potwor: [0, WATER_Z + 70], arena: [10, 40, -10, -160], kamera: [185, 75, -20], hero: [10, HALF - 150], czlowiek: [92.6, 196], czlowiekWalka: [8.6, 215], arena2: [0, 30, 0, -80], zMorza: [20, WATER_Z + 150] };
const start = () => (city.miasto ? { arena2: city.miasto.start.arena, ...city.miasto.start } : START0);
// odłamek: nierówna bryła zamiast równego klocka
const odlamek = (() => { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position, h = (x, y, z, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.3) * 43758.5453; return (v - Math.floor(v) - 0.5) * 0.42; }; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + h(x, y, z, 1), y + h(x, y, z, 2), z + h(x, y, z, 3)); } g.computeVertexNormals(); return g; })();
const frags = new Bodies(scene, city, odlamek, 1500);
const carGeo = (() => { const a = new THREE.BoxGeometry(1, 0.5, 1).translate(0, -0.2, 0), b = new THREE.BoxGeometry(0.8, 0.45, 0.5).translate(0, 0.25, 0.05); const g = new THREE.BufferGeometry(); const pos = [], nor = []; for (const x of [a, b]) { const ni = x.toNonIndexed(); pos.push(...ni.attributes.position.array); nor.push(...ni.attributes.normal.array); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; })();
const cars = new Bodies(scene, city, carGeo, 1000);
const dust = new Dust(scene, 520); dust.city = city;
const clusters = new Clusters(city);
const kaiju = new Kaiju(rig, scene);
const audio = new KaijuAudio(camera, scene);
const robot = new Robot(scene);
const fire = new Fire(scene, city, dust);
const _kier = new THREE.Vector3();
const people = new People(scene, city, 300);
const lod = nowyLod('godzilla', { budzet: 120000 });
modeleGodzilla(lod, { cars, people });
// czerwona winieta po ciosie (widoczna też w goglach)
const vignette = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 40, 128, 128, 128);
  g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(0.6, 'rgba(150,0,0,0.35)'); g.addColorStop(1, 'rgba(110,0,0,0.95)');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 9800; m.position.set(0, 0, -0.12); camera.add(m);
  return m;
})();
// zaciemnienie po śmierci mieszkańca
const blackout = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x100404, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
blackout.renderOrder = 9801; blackout.position.set(0, 0, -0.11); camera.add(blackout);
const CAR_COLS = [0xb03028, 0x2a4a8a, 0xd8d4c8, 0x1e1e22, 0x8a8a8e, 0xc8a030, 0x3a6a3a];
function spawnCars() {
  cars.clear(); traffic.clear();
  for (const c of city.carSpots) cars.spawn({ p: new THREE.Vector3(c.x, 0.8, c.z), s: [4.4, 1.6, 2.0], q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw + Math.PI / 2), color: CAR_COLS[(Math.random() * CAR_COLS.length) | 0], kind: 5, mass: 0.5, sleep: true, w: [0, 0, 0] });
}
const traffic = new Traffic(cars, city, CAR_COLS);
function spawnCars0() { spawnCars(); traffic.spawn(110); }
spawnCars0();

const stats = { hits: 0, maxE: 0, lastE: 0, lastT: 0 };
const state = { started: false, php: 100, phurtT: 0, hurt: 0, koT: 0, wonT: 0, slow: false, msg: '', msgT: 0, shake: 0, breath: 0, breathCool: 0, charging: 0, roarCool: 0, t: 0,
  rhp: 100, rdead: 0, deaths: 0, aliveT: 0, best: 0, follow: true, followPrev: null, fireT: 0, burnT: 0 };
function msg(t, d = 3) { state.msg = t; state.msgT = d; if (!state.started) state.intro = [t, d]; }
const camPos = () => camera.getWorldPosition(V());
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---------- zagrożenia w punkcie: mieszkańcy (i gracz-mieszkaniec) giną ----------
function hazard(p, r, dmg, cause) {
  const n = people.killSphere(p, r);
  if (city.wlasne && city.wlasne.powal && p.y < 14) city.wlasne.powal(p, r * 0.8, 0, 0);
  if (view() === 'human' && !state.rdead) {
    const b = camPos(); b.y -= 0.8;
    const d = Math.hypot(b.x - p.x, b.z - p.z), dy = b.y - p.y;
    if (d < r && dy < r + 2 && dy > -r - 2) residentHurt(dmg, cause);
  }
  return n;
}
people.onKill = (p) => {
  const c = camPos(), d = Math.hypot(p.x - c.x, p.z - c.z);
  if (view() !== 'kaiju' && d < 80 && Math.random() < 0.5) audio.play('scream', V().set(p.x, p.y + 1.6, p.z), 0.5, rnd(0.8, 1.35), 12, 0.25);
};

// ---------- zdarzenia zniszczeń: gruz, pył, ogień, dźwięk ----------
function distVol(p, base = 1) { return Math.min(1.2, base * 300 / (camPos().distanceTo(p) + 60)); }
city.onBreak = (id, pos, dir, speed, cause, T, prevSt) => {
  const n = cause === 'hit' ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const sz = rnd(1.0, 2.5), v = dir.clone().multiplyScalar(speed * rnd(0.4, 1)).add(V().set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).multiplyScalar(speed * 0.35 + 2));
    frags.spawn({ p: pos.clone().add(V().set(rnd(-1.5, 1.5), rnd(-1.2, 1.2), rnd(-1.5, 1.5))), v, s: [sz, sz * rnd(0.5, 1), sz * rnd(0.6, 1.1)], color: T.debris[(Math.random() * T.debris.length) | 0] });
  }
  if (Math.random() < 0.3) frags.spawn({ p: pos.clone().add(V().set(0, -CH / 2 + 0.3, 0)), v: dir.clone().multiplyScalar(speed * 0.3).add(V().set(0, 1, 0)), s: [rnd(2.6, 3.8), 0.45, rnd(2.4, 3.6)], color: 0x9a988e, w: [rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1)] });
  if (cause === 'heat') { for (let k = 0; k < 2; k++) frags.spawn({ p: pos, v: V().set(rnd(-1, 1), rnd(0.2, 1.2), rnd(-1, 1)).multiplyScalar(20), s: [0.7, 0.7, 0.7], color: 0xff8a30, kind: 2, life: rnd(1.2, 2.4) }); fire.ignite(pos, 1.1); }
  else if (Math.random() < 0.05) fire.ignite(pos, 0.8);
  if (dust.list.length < 300 && Math.random() < 0.6) dust.spawn(pos, dir.clone().multiplyScalar(speed * 0.15).add(V().set(0, -1.5, 0)), 4, rnd(9, 14), rnd(3, 5), cause === 'heat' ? 0.25 : 0.66, 0.38);
  if (pos.y < 10 && cause !== 'hit') hazard(pos, 5, 100, 'gruz');
  audio.play('crash', pos, distVol(pos, cause === 'load' ? 1.2 : 0.9), rnd(0.8, 1.2), 50, 0.05);
};
city.onPanel = (pos, n, T, dir) => {
  if (T.szyby) {
    for (let k = 0; k < 3; k++) frags.spawn({ p: pos.clone().add(V().set(rnd(-1.6, 1.6), rnd(-1.4, 1.4), rnd(-1.6, 1.6))), v: n.clone().multiplyScalar(rnd(2, 6)).addScaledVector(dir, rnd(2, 8)).add(V().set(0, rnd(0, 3), 0)), s: [rnd(0.4, 0.9), 0.06, rnd(0.4, 0.8)], color: 0xbfdcf0, kind: 1, life: rnd(2.5, 4.5) });
    audio.play('glass', pos, distVol(pos, 0.8), rnd(0.85, 1.2), 40, 0.07);
  } else {
    frags.spawn({ p: pos, v: n.clone().multiplyScalar(rnd(1, 4)).addScaledVector(dir, rnd(1, 5)), s: [rnd(1.2, 2.2), rnd(0.9, 1.6), 0.28], color: T.debris[(Math.random() * T.debris.length) | 0] });
    if (Math.random() < 0.5) audio.play('glass', pos, distVol(pos, 0.45), 0.7, 30, 0.1);
  }
};
city.onCreak = (pos) => { audio.play('creak', pos, distVol(pos, 1.1), rnd(0.7, 1.1), 60, 0.35); if (dust.list.length < 460) dust.spawn(pos, V().set(0, -1.5, 0), 2, 7, 2.5, 0.7, 0.5); };
// fala pyłu: kłęby rozchodzące się po ulicach od miejsca zawalenia
let falT = 0;
function falaPylu(p, moc, r0 = 6) {
  let n = 0; for (const d of dust.list) if (d.fala) n++;
  const ile = Math.min(90 - n, Math.round(5 + moc * 11)), a0 = Math.random() * 6.28;
  for (let k = 0; k < ile; k++) { const a = a0 + k / ile * 6.283 + rnd(-0.2, 0.2), v = rnd(9, 15) + moc * 8, o = dust.spawn(V().set(p.x + Math.cos(a) * r0, 3 + rnd(0, 3), p.z + Math.sin(a) * r0), V().set(Math.cos(a) * v, rnd(0, 1.5), Math.sin(a) * v), 7, rnd(20, 30) + moc * 8, rnd(7, 11), rnd(0.72, 0.84), 0.9, 0.3); o.fala = 0.1; }
}
// piętro zgniatane ciężarem góry: pył i okruchy strzelają na boki przez okna
clusters.onMiazga = (cl, ys, minY) => {
  if (cl.pylT > 0) return; cl.pylT = 0.13; const p = V();
  for (let q = 0; q < 3; q++) { let j = -1; for (let t = 0; t < 8 && j < 0; t++) { const i = ((Math.random() * ys.length / 2) | 0) * 2; if (ys[i + 1] < minY + 3) j = i; } if (j < 0) break; clusters.worldOf(cl, ys[j], p); const n = V().set(p.x - cl.pos.x, 0, p.z - cl.pos.z).normalize(); if (dust.list.length < 430) dust.spawn(p.clone().addScaledVector(n, 3), n.clone().multiplyScalar(rnd(9, 17)).setY(rnd(-1, 2)), 4, rnd(12, 20), rnd(3, 5), 0.8, 0.75); if (Math.random() < 0.5) frags.spawn({ p: p.clone().addScaledVector(n, 2.5), v: n.multiplyScalar(rnd(6, 16)).setY(rnd(0, 5)), s: [rnd(0.6, 1.6), rnd(0.4, 1), rnd(0.5, 1.4)], color: cl.b.T.debris[(Math.random() * cl.b.T.debris.length) | 0] }); }
  if (minY < 9 && state.t > falT) { falT = state.t + 0.5; falaPylu(cl.pos, Math.min(1, cl.nAlive / 90), 8); hazard(V().set(cl.pos.x, 2, cl.pos.z), 14, 100, 'walący się budynek'); }
};
clusters.onPeka = (cl, m) => {
  audio.play('crash', cl.pos, distVol(cl.pos, 1.2 * m), 0.55, 90, 0.1); audio.play('creak', cl.pos, distVol(cl.pos, m), 0.5, 70, 0.3);
  for (let k = 0; k < 4 && dust.list.length < 430; k++) dust.spawn(cl.pos.clone().add(V().set(rnd(-6, 6), rnd(-4, 4), rnd(-6, 6))), cl.v.clone().multiplyScalar(0.4).add(V().set(rnd(-4, 4), rnd(0, 3), rnd(-4, 4))), 5, rnd(14, 22), rnd(3, 5), 0.8, 0.75);
};
const onDetach = (b, comp, pad) => {
  const rec = city.recent.filter((r) => r.b === b && r.t < 1.5).slice(-6);
  const pivot = rec.length ? rec.reduce((a, r) => a.add(V().set(r.x, r.y, r.z)), V()).divideScalar(rec.length) : null;
  clusters.create(b, comp, pivot, pad);
  if (comp.length > 24) falaPylu(V().set(b.sx, 0, b.sz), Math.min(1, comp.length / 200), Math.min(14, Math.max(b.nx, b.nz) * 2));
  const p = V().set(city.cpos[comp[0] * 3], city.cpos[comp[0] * 3 + 1], city.cpos[comp[0] * 3 + 2]);
  audio.play('creak', p, distVol(p, 1.4), 0.6, 80, 0.2);
  audio.play('rumble', p, distVol(p, comp.length > 30 ? 1.3 : 0.7), rnd(0.8, 1.1), 80, 0.6);
};
clusters.onImpact = (p, sp, sid, cl) => {
  if (dust.list.length < 400) dust.spawn(p, V().set(rnd(-3, 3), rnd(0, 2), rnd(-3, 3)), 4, rnd(10, 18), rnd(4, 6), 0.68, 0.42);
  audio.play(sp > 9 && cl.mass > 20 ? 'rumble' : 'crash', p, distVol(p, Math.min(1.3, 0.4 + cl.mass / 60)), rnd(0.7, 1), 70, 0.12);
  if (p.y < 12) hazard(p, 6 + Math.min(8, cl.mass / 10), 100, 'walący się budynek');
  if (cl.mass > 26 && p.y < 10 && sp > 7 && state.t > falT) { falT = state.t + 0.35; falaPylu(p, Math.min(1, cl.mass / 150), 5); }
  if (cl.mass > 20 && Math.random() < 0.12) fire.ignite(p, 1);
  const d = camPos().distanceTo(p);
  if (cl.mass > 15 && d < 400) { state.shake = Math.max(state.shake, Math.min(1, cl.mass / 120) * (1 - d / 400)); for (const h of hands) pulse(h, 0.25, 30); }
};
clusters.onSettle = (cl) => {
  const p = cl.pos;
  for (let k = 0; k < Math.min(5, cl.nAlive / 6); k++) dust.spawn(p.clone().add(V().set(rnd(-15, 15), rnd(-5, 5), rnd(-15, 15))), V().set(rnd(-4, 4), 1, rnd(-4, 4)), 8, rnd(18, 28), rnd(5, 8), 0.68, 0.4);
  if (Math.random() < 0.45) fire.ignite(V().set(p.x + rnd(-8, 8), p.y, p.z + rnd(-8, 8)), 1.2);
};
frags.onLand = (i, imp) => { if (frags.s[i * 3] > 1.6 && imp > 9) { const p = frags.pos(i); if (Math.random() < 0.3) audio.play('crash', p, distVol(p, 0.25), rnd(1.2, 1.6), 25, 0.08); if (Math.random() < 0.25 && dust.list.length < 500) dust.spawn(p, V(), 2, 6, 2.5, 0.7, 0.45); } };
const thrownHit = (sys) => (i, id, sp) => {
  const dir = sys.vel(i).normalize(), E = 0.5 * Math.max(sys.mass[i], 0.4) * sp * sp * K.held;
  city.impact(id, E, dir, 'hit');
  const p = sys.pos(i); audio.play('crash', p, distVol(p, 1), 0.8, 60, 0.05); if (sys === cars) audio.play('metal', p, distVol(p, 0.8), 0.7, 40, 0.1);
  dust.spawn(p, V(), 4, 14, 4, 0.66, 0.6);
};
frags.onHit = thrownHit(frags); cars.onHit = thrownHit(cars);
cars.onLand = (i, imp) => { if (imp > 10) { const p = cars.pos(i); audio.play('metal', p, distVol(p, 0.6), rnd(0.8, 1.2), 30, 0.08); if (imp > 18) { cars.squash[i] = Math.max(0.35, cars.squash[i] - 0.25); } } };
// rozwalone budynki płoną: przy 20% i 50% zniszczeń zapalają się ogniska w ruinie
function burnBuildings() {
  for (const b of city.buildings) {
    const f = b.broken / b.n;
    if (f < 0.18 || (b.fire2 && b.fireT > 0)) continue;
    const lvl = f > 0.5 ? 2 : 1;
    if ((b.fireLvl || 0) >= lvl) continue;
    b.fireLvl = lvl; b.fire2 = lvl === 2;
    for (let k = 0; k < (lvl === 2 ? 2 : 1); k++) {
      for (let tries = 0; tries < 12; tries++) {
        const id = b.c0 + ((Math.random() * b.n) | 0);
        if (city.st[id] !== 2) continue;
        fire.ignite(V().set(city.cpos[id * 3], city.cpos[id * 3 + 1], city.cpos[id * 3 + 2]), rnd(1, 1.6));
        break;
      }
    }
  }
}

// ---------- panele ----------
class Wrist extends CanvasPanel {
  constructor() { super(520, 360, 0.15); }
  // s: { title, right, lines: [[tekst, kolor]], bar: { v, label, color } | null, hints }
  draw(s) {
    const key = JSON.stringify(s); if (key === this.last) return; this.last = key;
    const c = this.ctx, W = this.canvas.width;
    this.background('rgba(120,200,255,0.7)');
    c.fillStyle = '#e8f4ff'; c.font = 'bold 32px system-ui'; c.textAlign = 'left'; c.fillText(s.title, 24, 46);
    c.textAlign = 'right'; c.font = '21px system-ui'; c.fillStyle = '#a8c8e0'; c.fillText(s.right, W - 24, 44); c.textAlign = 'left';
    c.font = '24px system-ui';
    let y = 86;
    for (const [t, col] of s.lines) { c.fillStyle = col || '#e0ecf4'; c.fillText(t, 24, y); y += 32; }
    if (s.bar) {
      c.fillStyle = '#16304a'; c.fillRect(24, y - 6, W - 48, 18);
      c.fillStyle = s.bar.color; c.fillRect(24, y - 6, (W - 48) * Math.max(0, Math.min(1, s.bar.v)), 18);
      c.fillStyle = '#c8e0f4'; c.font = '19px system-ui'; c.fillText(s.bar.label, 24, y + 36); y += 50;
    }
    c.fillStyle = '#a8bccc'; c.font = '18px system-ui';
    s.hints.forEach((h, i) => c.fillText(h, 24, y + 16 + i * 25));
    this.tex.needsUpdate = true;
  }
}
const MODE_KEYS = Object.keys(MODES);
class Menu extends CanvasPanel {
  constructor() { super(720, 756, 0.62); this.buttons = []; this.hover = -1; this.mesh.visible = false; this.mesh.material.depthTest = false; this.mesh.renderOrder = 9500; }
  hit(px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); }
  draw(o) {
    const key = JSON.stringify([o, this.hover]); if (key === this.last) return; this.last = key;
    const c = this.ctx; this.background('#6aa0c8'); this.buttons = [];
    const btn = (x, y, w, h, label, act, accent) => { const i = this.buttons.length; this.buttons.push({ x, y, w, h, act }); c.fillStyle = this.hover === i ? '#d8ecff' : accent || '#1e3044'; this.roundRect(x, y, w, h, 12); c.fill(); c.fillStyle = this.hover === i ? '#0a1a2a' : '#eef6ff'; let fs = 24; c.font = `bold ${fs}px system-ui`; while (c.measureText(label).width > w - 16 && fs > 14) { fs -= 1; c.font = `bold ${fs}px system-ui`; } c.textAlign = 'center'; c.fillText(label, x + w / 2, y + h / 2 + 8); c.textAlign = 'left'; };
    c.fillStyle = '#eef6ff'; c.font = 'bold 36px system-ui'; c.fillText('GODZILLA', 30, 52);
    c.font = '22px system-ui'; c.fillText(MODES[o.mode].name, 260, 50);
    let y = 74;
    c.font = 'bold 20px system-ui'; c.fillStyle = '#0e2234'; c.fillText('TRYB (zmiana czyści miasto):', 30, y + 16); y += 26;
    MODE_KEYS.forEach((k, i) => { btn(30 + (i % 3) * 223, y + Math.floor(i / 3) * 64, 213, 56, MODES[k].short, 'mode:' + k, k === o.mode ? '#a8542a' : '#2a3a5a'); });
    y += Math.ceil(MODE_KEYS.length / 3) * 64 + 12;
    btn(30, y, 430, 56, `Miejscowość: ${o.miasto}`, 'miasto', '#2a4a6a'); btn(480, y, 210, 56, '↻ Odbuduj', 'reset', '#2a5a3a'); y += 68;
    btn(30, y, 320, 56, `Rozmiar: ${o.size}`, 'size', '#3a3a5a'); btn(370, y, 320, 56, o.slow ? 'Zwolnione tempo: WŁ.' : 'Zwolnione tempo: wył.', 'slow', '#4a3a2a'); y += 68;
    if (o.view === 'kaiju') { btn(30, y, 320, 56, o.robot ? '🥊 Robot: zakończ' : '🥊 Robot: walcz', 'fight', '#7a2a1a'); btn(370, y, 320, 56, o.rival ? '🦖 Rywal: zakończ' : '🦖 Rywal: walcz', 'rival', '#7a2a1a'); y += 68; }
    else if (o.view === 'drone') { btn(30, y, 660, 56, o.follow ? 'Kamera śledzi akcję: WŁ.' : 'Kamera śledzi akcję: wył.', 'follow', '#3a4a6a'); y += 68; }
    btn(30, y, 660, 48, o.modele, 'modele', '#2a4a4a'); y += 58;
    btn(30, y, 320, 56, '☰ Menu główne', 'menu', '#5a2a4a'); btn(370, y, 320, 56, 'Zamknij menu', 'close'); y += 66;
    c.font = '20px system-ui'; c.fillStyle = '#eef6ff';
    const help = o.view === 'kaiju' ? ['Bij pazurami — siła z szybkości ręki. Chwyt: wyrwij / rzuć.', 'Spust: oddech · A/X: ryk · klik prawej gałki: ogon.']
      : o.view === 'drone' ? ['Lewa gałka: lot · prawa: góra/dół i obrót.', 'Chwyt: szybciej · A/X: śledzenie akcji wł./wył.']
        : o.view === 'hero' ? ['Lewa gałka: lot (gdzie patrzysz) · lewy spust: turbo · A/X: zryw.', 'Prawy spust: laser z oczu · chwyt: łap i rzucaj · bij pięściami.']
        : ['Lewa gałka: chód (chwyt = bieg) · prawa: obrót.', 'Uciekaj przed stopami, gruzem, ogniem i promieniem!'];
    help.forEach((l, i) => c.fillText(l, 30, y + i * 26));
    this.tex.needsUpdate = true;
  }
}
class Banner extends CanvasPanel {
  constructor() { super(900, 130, 0.9); this.mesh.material.depthTest = false; this.mesh.renderOrder = 9000; }
  draw(text) {
    if (this.last === text) return; this.last = text;
    const c = this.ctx; c.clearRect(0, 0, 900, 130);
    if (text) { c.fillStyle = 'rgba(8,16,24,0.55)'; this.roundRect(10, 15, 880, 100, 24); c.fill(); c.fillStyle = '#e8f4ff'; c.textAlign = 'center'; let fs = 42; c.font = `bold ${fs}px system-ui`; while (c.measureText(text).width > 840 && fs > 20) { fs -= 2; c.font = `bold ${fs}px system-ui`; } c.fillText(text, 450, 80); }
    this.tex.needsUpdate = true;
  }
}
const wrist = new Wrist(), menu = new Menu(), banner = new Banner();
rig.add(menu.mesh);
camera.add(banner.mesh); banner.mesh.position.set(0, 0.25, -1.4);
document.getElementById('hud').appendChild(wrist.canvas);

// ---------- dłonie (VR: kontrolery; komputer: wirtualne pięści) ----------
const hands = [0, 1].map((i) => {
  const c = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
  rig.add(c, grip);
  const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V().set(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff }));
  ray.scale.z = 2; ray.visible = false; c.add(ray);
  const h = { i, c, grip, ray, source: null, hand: null, side: i === 0 ? -1 : 1, local: { pos: V().set(i ? 0.22 : -0.22, 1.25, -0.3), q: new THREE.Quaternion() }, world: V(), last: V(), vel: V(), hist: [], trigger: false, squeeze: false, held: null, prev: [] };
  // ludzka dłoń (mieszkaniec, obserwator): prosta bryła na uchwycie kontrolera
  const hm = new THREE.Group(); hm.visible = false; grip.add(hm); h.handMesh = hm;
  const skinM = h.skinM = new THREE.MeshLambertMaterial({ color: 0xd8a888 });
  hm.add(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.09).translate(0, 0, 0.0), skinM));
  for (let k = 0; k < 4; k++) hm.add(new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.018, 0.06).translate(-0.027 + k * 0.018, 0, -0.07), skinM));
  hm.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.05).rotateY(i ? -0.6 : 0.6).translate(i ? -0.045 : 0.045, 0, -0.02), skinM));
  c.addEventListener('connected', (e) => { h.source = e.data; h.hand = e.data.handedness; h.side = h.hand === 'left' ? -1 : 1; if (h.hand === 'left') grip.add(wrist.mesh); });
  c.addEventListener('disconnected', () => { h.source = null; });
  c.addEventListener('selectstart', () => { audio.resume(); h.trigger = true; if (menu.mesh.visible && h.hand === 'right') { if (menu.hover >= 0) menuAction(menu.buttons[menu.hover].act); } });
  c.addEventListener('selectend', () => { h.trigger = false; });
  c.addEventListener('squeezestart', () => { audio.resume(); h.squeeze = true; if (view() === 'kaiju') grab(h); else if (view() === 'hero') heroGrab(h); });
  c.addEventListener('squeezeend', () => { h.squeeze = false; release(h); });
  return h;
});
wrist.mesh.position.set(0, 0.03, 0.1); wrist.mesh.rotation.x = -1.1;
function pulse(h, v, ms) { const a = h.source?.gamepad?.hapticActuators?.[0]; if (a) a.pulse(Math.min(1, v), ms); }
const handOf = (side) => hands.find((h) => h.side === side) || hands[side < 0 ? 0 : 1];

// ---------- kolizje z miastem ----------
const cool = new Map();
function hitCity(key, p, r, v, kind, mass = 1, stat = true) {
  const sp = v.length();
  if (sp < 6) return 0;
  const dir = v.clone().divideScalar(sp);
  const now = state.t;
  frags.push(p, r, v, 0.9); cars.push(p, r, v, 0.8);
  const hits = city.sphere(p, r, []), fresh = [];
  for (let j = 0; j < hits.length; j += 5) { const id = hits[j], k = key + ':' + id; if ((cool.get(k) || -1) > now) continue; cool.set(k, now + 0.25); fresh.push(id); }
  let total = 0;
  const Etot = K[kind] * sp * sp * mass;
  if (fresh.length) {
    const E = Etot / fresh.length ** 0.7;
    for (const id of fresh) city.impact(id, E, dir, 'hit');
    total = Etot;
    if (stat && kind !== 'tail' && kind !== 'body') { stats.lastE = Math.round(Etot); stats.maxE = Math.max(stats.maxE, stats.lastE); }
  }
  clusters.sphere(p, r, (cl, k, c) => { const kk = key + ':c' + cl.ids[k]; if ((cool.get(kk) || -1) > now) return; cool.set(kk, now + 0.3); clusters.hit(cl, k, c, v, Etot / 2, dir); total += Etot / 2; });
  return total;
}
// krok potwora (gracza albo SI): depcze segmenty, auta, ludzi
function stomp(pw, sd, who) {
  if (menu.mesh.visible && who === 'player') return;
  const r = 0.13 * S;
  const inWater = city.terrainAt(pw.x, pw.z) < -1.6;
  if (city.wlasne && city.wlasne.powal) city.wlasne.powal(pw, r * 1.25, 0, 0);
  const c = camPos(), d = c.distanceTo(pw);
  if (inWater) { audio.play('splash', pw, 1.2, rnd(0.7, 0.9), 80, 0.1); for (let k = 0; k < 4; k++) dust.spawn(pw.clone().add(V().set(rnd(-8, 8), 2, rnd(-8, 8))), V().set(rnd(-6, 6), rnd(6, 14), rnd(-6, 6)), 3, 12, 2.5, 0.95, 0.6); return; }
  audio.play('thud', pw, 1.4, rnd(0.85, 1.05), 120, 0.15);
  const hits = city.sphere(pw.clone().setY(r * 0.5), r, []);
  for (let j = 0; j < hits.length; j += 5) city.impact(hits[j], 170, V().set(0, -1, 0), 'hit');
  for (let i = 0; i < cars.hi; i++) { if (cars.state[i] < 0) continue; const p = cars.pos(i); if (Math.hypot(p.x - pw.x, p.z - pw.z) < r * 0.9) { cars.squash[i] = 0.3; cars.state[i] = 1; cars.p[i * 3 + 1] = 0.35; audio.play('metal', p, 0.9, 0.6, 40, 0.1); } }
  frags.push(pw, r * 1.6, V().set(0, 4, 0), 0.6); cars.push(pw, r * 1.6, V().set(0, 3, 0), 0.4);
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; dust.spawn(pw.clone().add(V().set(Math.cos(a) * r, 1.5, Math.sin(a) * r)), V().set(Math.cos(a) * 10, 1, Math.sin(a) * 10), 3, 12, 3, 0.66, 0.55); }
  hazard(pw, r * 1.1, 200, 'stopa potwora');
  if (who === 'player') { state.shake = Math.max(state.shake, 0.35); pulse(handOf(sd), 0.3, 40); }
  else state.shake = Math.max(state.shake, view() === 'human' ? Math.max(0, 1 - d / 450) * 0.9 : view() === 'drone' || view() === 'hero' ? Math.max(0, 1 - d / 400) * 0.3 : Math.max(0, 1 - d / (5 * S)) * 0.3);
}
kaiju.onStep = (base, sd) => stomp(rig.localToWorld(base.clone()), sd, 'player');
// upadek wielkiego ciała (nokaut): miażdży budynki wzdłuż kierunku upadku
function fallCrush(pos, dir, who) {
  for (let t = 0.3; t < 1.9; t += 0.3) {
    const p = pos.clone().addScaledVector(dir, t * S).setY(0.15 * S);
    const hits = city.sphere(p, 0.28 * S, []);
    for (let j = 0; j < hits.length; j += 5) city.impact(hits[j], 260, V().set(dir.x, -1, dir.z).normalize(), 'crush');
    cars.push(p, 0.3 * S, V().set(dir.x * 20, 15, dir.z * 20), 0.5);
    dust.spawn(p, V().set(rnd(-6, 6), 2, rnd(-6, 6)), 8, 26, 6, 0.66, 0.5);
    hazard(p.clone().setY(0), 0.3 * S, 200, who);
  }
  audio.play('rumble', pos, 1.4, 0.8, 150); audio.play('metal', pos, 1.3, 0.4, 150);
  const d = camPos().distanceTo(pos);
  state.shake = Math.max(state.shake, view() === 'kaiju' ? 0.8 : Math.max(0, 1 - d / 600));
}

// ---------- chwytanie i rzut ----------
function grab(h) {
  if (h.held || menu.mesh.visible || view() !== 'kaiju') return;
  const p = h.world, r = 0.13 * S;
  let i = cars.nearest(p, r);
  if (i >= 0) { h.held = { sys: cars, i }; cars.state[i] = 2; audio.play('metal', p, 0.8, 0.8, 30); pulse(h, 0.4, 40); return; }
  i = frags.nearest(p, r, 1.4);
  if (i >= 0) { h.held = { sys: frags, i }; frags.state[i] = 2; pulse(h, 0.4, 40); return; }
  const hits = city.sphere(p, r, []);
  let best = -1, bd = 1e9;
  for (let j = 0; j < hits.length; j += 5) if (hits[j + 4] < bd) { bd = hits[j + 4]; best = hits[j]; }
  if (best < 0) clusters.sphere(p, r, (cl, k, c) => { const d = c.distanceTo(p); if (d < bd) { bd = d; best = cl.ids[k]; } });
  if (best < 0 && !renderer.xr.isPresenting) {
    const o = camPos(), d = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    const hit = city.ray(o, d, 2.2 * S);
    if (hit) {
      const at = o.clone().addScaledVector(d, hit.t);
      let j = cars.nearest(at, 10);
      if (j >= 0) { h.held = { sys: cars, i: j }; cars.state[j] = 2; audio.play('metal', at, 0.8, 0.8, 30); return; }
      j = frags.nearest(at, 8, 1.4);
      if (j >= 0) { h.held = { sys: frags, i: j }; frags.state[j] = 2; return; }
      if (hit.id >= 0) best = hit.id;
    }
  }
  if (best >= 0) {
    const b = city.buildings[city.bld[best]], c = V().set(city.cpos[best * 3], city.cpos[best * 3 + 1], city.cpos[best * 3 + 2]);
    city.rip(best);
    const j = frags.spawn({ p: c, s: [CW * 0.92, CH * 0.92, CW * 0.92], color: b.T.debris[0], mass: b.T.density, q: new THREE.Quaternion() });
    if (j >= 0) { frags.state[j] = 2; h.held = { sys: frags, i: j }; }
    audio.play('crash', c, 1, 0.7, 60); for (let k = 0; k < 2; k++) dust.spawn(c, V().set(rnd(-2, 2), -2, rnd(-2, 2)), 4, 12, 4, 0.66, 0.6);
    pulse(h, 0.8, 80);
    msg('Wyrwany kawałek budynku — puść chwyt, by rzucić', 2);
  }
}
function release(h) {
  const H = h.held; if (!H) return;
  h.held = null;
  const peak = h.hist.reduce((a, v) => (v.lengthSq() > a.lengthSq() ? v : a), h.vel);
  if (view() === 'hero') { heroThrow(h, H, peak); return; }
  H.sys.setVel(H.i, peak.clone().multiplyScalar(1.15));
  H.sys.state[H.i] = 0;
  H.sys.w[H.i * 3] = rnd(-2, 2); H.sys.w[H.i * 3 + 1] = rnd(-2, 2);
  audio.play('woosh', h.world, 0.9, 0.7, 40);
}

// ---------- uczestnicy walk (wspólny interfejs: gracz, robot, potwory SI) ----------
const PLAYER_F = {
  name: 'Ty',
  head: () => camPos(), chest: () => camPos().add(V().set(0, -0.42 * S, 0)), pos: () => camPos(),
  handsW: () => hands.map((h) => ({ p: h.world, v: h.vel })),
  blockers: () => hands.map((h) => ({ p: h.world, h })),
  spheres: () => { const c = camPos(); return [{ part: 'head', p: c, r: 0.16 * S }, { part: 'chest', p: c.clone().add(V().set(0, -0.42 * S, 0)), r: 0.26 * S }]; },
  hurt: (d, dir, part) => playerHurt(d * (part === 'head' ? 1.3 : 1), dir),
  burn: (dt, f) => playerHurt(14 * dt, f, false),
  alive: () => view() === 'kaiju' && state.php > 0,
};
const ROBOT_F = {
  name: 'Robot', ref: robot,
  head: () => robot.spheres(S)[0].p, chest: () => robot.spheres(S)[1].p, pos: () => robot.root.position,
  handsW: () => robot.fists().map((f) => ({ p: f.p, v: f.v })),
  blockers: () => [],
  spheres: () => robot.spheres(S),
  hurt: (d, dir, part) => robot.hit(d, dir, part, S),
  burn: (dt, f) => { robot.hit(18 * dt, f, 'chest', S); robot.hitFlash = 0.1; },
  alive: () => robot.active && robot.alive,
};
function aiF(ai) {
  return ai.F || (ai.F = {
    name: ai.label, ref: ai,
    head: () => ai.head(), chest: () => ai.chest(), pos: () => ai.pos(),
    handsW: () => ai.handsW, blockers: () => ai.blockers(), spheres: () => ai.spheres(),
    hurt: (d, dir, part) => ai.hit(d, dir, part),
    burn: (dt, f) => { ai.hit(16 * dt, f, 'chest', true); ai.hitFlash = 0.1; },
    alive: () => ai.isAlive(),
  });
}
const AIS = {};
let ais = [];
function getAI(key) {
  if (AIS[key]) return AIS[key];
  const ai = AIS[key] = new KaijuAI(scene, city, key === 'rival' ? KAIJU_COLORS.red : KAIJU_COLORS.green, key === 'rival' ? 'RYWAL' : 'POTWÓR');
  ai.onStep = (p, sd) => stomp(p, sd, 'ai');
  // ogon trzaska o ziemię: pył i wstrząs
  ai.onTail = (p) => { audio.play('thud', p, 1.6, 0.6, 140, 0.1); audio.play('rumble', p, 0.8, 1.1, 120); for (let k = 0; k < 6; k++) dust.spawn(p.clone().add(V().set(rnd(-9, 9), 1.5, rnd(-9, 9))), V().set(rnd(-9, 9), 3, rnd(-9, 9)), 4, 14, 3, 0.66, 0.5); hazard(p.clone().setY(0), 0.16 * S, 200, 'ogon'); cars.push(p, 0.3 * S, V().set(0, 6, 0), 0.5); state.shake = Math.max(state.shake, Math.max(0, 1 - camPos().distanceTo(p) / (view() === 'kaiju' ? 6 * S : 400)) * 0.5); };
  ai.onSwing = (a) => audio.play('woosh', a.head(), 1, 0.55, 90, 0.1);
  ai.onRoar = (a) => {
    const h = a.head(); audio.play('roar', h, 1.6, key === 'rival' ? 1.15 : 0.92, 260, 0.2);
    const n = city.shatter(h, 2.4 * S, Math.random);
    if (camPos().distanceTo(h) < 3 * S) state.shake = Math.max(state.shake, 0.4);
    if (view() !== 'kaiju' && n > 30 && camPos().distanceTo(h) < 600) msg('RYK! Pękają szyby w całej okolicy', 2);
  };
  ai.onCharge = (a) => audio.play('charge', a.head(), 1.3, 1, 200, 0.2);
  ai.onLand = (a) => {
    fallCrush(a.pos().clone(), a.fallDir, 'upadający potwór');
    if (a.foe === PLAYER_F) msg(`K.O.! ${a.label} leży — zaraz się podniesie`, 4);
    else if (a.foe === HERO_F) msg('K.O.! Pokonałeś potwora — ale on zaraz wstanie', 4);
    else if (a.foe === ROBOT_F) msg('Robot znokautował potwora!', 4);
  };
  ai.onRise = (a) => { if (a.foe === PLAYER_F) msg('Rywal wstaje! Druga runda', 3); else if (a.foe === HERO_F) msg('Potwór wstaje — jeszcze nie koniec!', 3); };
  // trafiony potwór: ryk bólu, pył z miejsca trafienia, wstrząs u obserwatora
  ai.onHurt = (a, d, part, dir) => {
    const h = a.head();
    if (d > 4) audio.play('roar', h, Math.min(1.4, 0.45 + d / 25), (key === 'rival' ? 1.55 : 1.35) + Math.random() * 0.2, 220, 0.7);
    if (d > 6 && dust.list.length < 460) { const p = part === 'head' ? h : a.chest(); dust.spawn(p, dir.clone().multiplyScalar(12).add(V().set(0, 3, 0)), 4, 12 + d * 0.4, 1.6, 0.72, 0.5); }
    if (view() !== 'kaiju' && d > 10) { const dd = camPos().distanceTo(h); state.shake = Math.max(state.shake, Math.max(0, 1 - dd / 400) * 0.45); }
  };
  ai.setViewScale(VS);
  ai.rig.traverse((x) => { x.frustumCulled = false; }); ai.k.beamOuter.frustumCulled = ai.k.beamCore.frustumCulled = false;
  return ai;
}
// wszyscy żywi uczestnicy (cele oddechu)
function fighters() {
  const out = [];
  if (view() === 'kaiju') out.push(PLAYER_F);
  if (view() === 'hero') out.push(HERO_F);
  if (robot.active) out.push(ROBOT_F);
  for (const a of ais) if (a.active) out.push(aiF(a));
  return out;
}
const foesOfPlayer = () => fighters().filter((f) => f !== PLAYER_F);
// cios pięścią/pazurem w cel: blok (dłonią) albo trafienie w kulę ciała
function strike(fp, fv, T, dmg, from, reach = 0.05) {
  let dir = fv.clone().setY(0);
  if (dir.lengthSq() < 1e-4) dir = T.pos().clone().sub(from).setY(0);
  dir.normalize();
  for (const b of T.blockers()) {
    if (b.p.distanceTo(fp) < 0.17 * S) {
      audio.play('metal', fp, 1.2, 0.6, 60); sparks(fp, 4, 0xffe0a0); if (b.h) pulse(b.h, 0.9, 90);
      T.hurt(dmg * 0.12, dir, 'block'); return 'block';
    }
  }
  for (const sp of T.spheres()) {
    if (fp.distanceTo(sp.p) < sp.r + reach * S) {
      T.hurt(dmg, dir, sp.part);
      audio.play('thud', fp, 1.3, 1.3, 60, 0.05); audio.play(T === ROBOT_F ? 'metal' : 'crash', fp, 0.9, 0.6, 50, 0.05);
      sparks(fp, T === ROBOT_F ? 6 : 3, T === ROBOT_F ? 0xffb040 : 0xd8d0b0);
      return 'hit';
    }
  }
  return null;
}

// ---------- oddech atomowy i ryk ----------
function breathActive() { return view() === 'kaiju' && (hands.some((h) => h.trigger) && !menu.mesh.visible || keys.has('KeyF')); }
// promień z punktu from w kierunku f: trafia pierwszy cel (uczestnik walki albo budynek)
function beamStep(Km, from, f, dt, shooter) {
  let hit = city.ray(from, f, 1200), L = hit ? hit.t : 1200, foe = null;
  for (const T of fighters()) {
    if (T === shooter || !T.alive()) continue;
    for (const sp of T.spheres()) { const w = sp.p.clone().sub(from), t = w.dot(f); if (t > 0 && w.lengthSq() - t * t < sp.r * sp.r && t < L) { L = t; foe = T; } }
  }
  const to = from.clone().addScaledVector(f, L);
  Km.setBeam(true, from, to, S, state.t);
  if (foe) { foe.burn(dt, f); if (Math.random() < dt * 20) sparks(to, 2, 0x8ac8ff); }
  else if (hit) {
    if (hit.id >= 0) {
      city.heatChunk(hit.id, 330 * dt, f);
      const near = city.sphere(to, CW * 1.3, []);
      for (let j = 0; j < near.length; j += 5) if (near[j] !== hit.id) city.heatChunk(near[j], 70 * dt, f);
    }
    clusters.sphere(to, 6, (cl, k) => city.heatChunk(cl.ids[k], 200 * dt, f));
    frags.push(to, 8, f.clone().multiplyScalar(30), 0.5); cars.push(to, 8, f.clone().multiplyScalar(40).add(V().set(0, 20, 0)), 0.5);
    if (Math.random() < dt * 30) frags.spawn({ p: to, v: V().set(rnd(-1, 1), rnd(0.3, 1.5), rnd(-1, 1)).multiplyScalar(18).addScaledVector(f, -8), s: [0.6, 0.6, 0.6], color: Math.random() < 0.5 ? 0x8ac8ff : 0xffa040, kind: 2, life: rnd(0.8, 1.8) });
    if (Math.random() < dt * 14) dust.spawn(to, V().set(rnd(-3, 3), rnd(3, 8), rnd(-3, 3)), 4, rnd(14, 24), rnd(3, 6), 0.3, 0.6);
    if (Math.random() < dt * 2.5) fire.ignite(to, 1.2);
  }
  // ludzie w miejscu trafienia i na linii promienia przy ziemi
  hazard(to, 12, 999, 'promień');
  if (view() === 'human' && !state.rdead) {
    const b = camPos(), w = b.clone().sub(from), t = Math.max(0, Math.min(L, w.dot(f)));
    if (from.clone().addScaledVector(f, t).distanceTo(b) < 6) residentHurt(999, 'promień');
  }
  return to;
}
function updateBreath(dt) {
  const want = breathActive() && state.breathCool <= 0;
  if (want) state.charging = Math.min(1, state.charging + dt / 0.6); else state.charging = Math.max(0, state.charging - dt * 2);
  kaiju.glow = Math.max(state.charging, state.breath > 0 ? 1 : 0) * (0.8 + 0.2 * Math.sin(state.t * 30));
  audio.loop('charge', 'charge', want && state.charging < 1 ? 0.4 : 0, 0.8 + state.charging);
  const firing = want && state.charging >= 1;
  if (firing) {
    state.breath = Math.min(1, state.breath + dt / 6);
    if (state.breath >= 1) { state.breathCool = 4; msg('Oddech wyczerpany — chwila na odpoczynek', 2); }
    const q = camera.getWorldQuaternion(new THREE.Quaternion()), f = V().set(0, 0, -1).applyQuaternion(q), up = V().set(0, 1, 0).applyQuaternion(q);
    const from = camPos().addScaledVector(f, 0.12 * S).addScaledVector(up, -0.07 * S);
    beamStep(kaiju, from, f, dt, PLAYER_F);
    audio.loop('beam', 'beam', 0.7, 1);
    for (const h of hands) pulse(h, 0.2, 20);
    state.shake = Math.max(state.shake, 0.15);
  } else {
    kaiju.setBeam(false);
    audio.loop('beam', 'beam', 0);
    if (!want) state.breath = Math.max(0, state.breath - dt / 5);
  }
  if (state.breathCool > 0) { state.breathCool -= dt; state.breath = Math.max(0, state.breath - dt / 4); }
}
function roar() {
  if (state.roarCool > 0 || view() !== 'kaiju') return;
  state.roarCool = 5;
  const h = camPos();
  audio.ui('roar', 1);
  const n = city.shatter(h, 2.4 * S, Math.random);
  state.shake = Math.max(state.shake, 0.4);
  for (const hh of hands) pulse(hh, 0.6, 600);
  for (const a of ais) if (a.active && a.alive && a.pos().distanceTo(h) < 4 * S) a.stun = Math.max(a.stun, 0.6);
  msg(n ? `RYK! Pękło ${n} szyb` : 'RYK!', 2);
}

// ---------- tryby ----------
function applyView() {
  const v = view();
  VS = v === 'kaiju' ? S : 1;
  rig.scale.setScalar(VS);
  scene.fog.density = FOG_D * VS; dust.mat.uniforms.fogD.value = scene.fog.density; dust.mat.uniforms.invS.value = 1 / VS;
  fire.mat.uniforms.fogD.value = scene.fog.density; fire.mat.uniforms.invS.value = 1 / VS; fire.setViewScale(VS);
  camera.near = v === 'kaiju' ? 0.02 : v === 'drone' ? 0.2 : 0.05; camera.far = v === 'kaiju' ? 140 : 3600; camera.updateProjectionMatrix();
  kaiju.setVisible(v === 'kaiju'); kaiju.inited = false;
  for (const h of hands) { h.handMesh.visible = v !== 'kaiju'; h.skinM.color.setHex(v === 'hero' ? 0xc0202a : 0xd8a888); }
  robot.setViewScale(VS); for (const a of Object.values(AIS)) a.setViewScale(VS);
  document.getElementById('cross').style.display = v === 'kaiju' || v === 'hero' ? 'block' : 'none';
  setLasers(false);
}
function lookAtWorld(target) {
  // obrót rig-u tak, by patrzeć na cel (w VR obraca całą przestrzeń gry)
  const c = camPos(), dx = target.x - c.x, dz = target.z - c.z;
  rig.rotation.y = Math.atan2(-dx, -dz); look.yaw = 0;
  look.pitch = Math.max(-1.2, Math.min(0.6, Math.atan2(target.y - c.y, Math.hypot(dx, dz))));
}
function clearWorld() {
  stopFight(); for (const a of ais) a.hide(); ais = []; robot.foe = null;
  for (const h of hands) h.held = null;
  clusters.clear(); frags.clear(); dust.clear(); fire.clear();
  if (city.brokenChunks > 0) city.reset();
  spawnCars0(); people.reset();
  audio.stopAll();
  state.php = 100; state.koT = 0; state.wonT = 0; state.hurt = 0; state.rhp = 100; state.rdead = 0; state.deaths = 0; state.aliveT = 0; state.best = 0;
  state.breath = 0; state.breathCool = 0; state.charging = 0; state.followPrev = null;
  stats.maxE = 0; stats.lastE = 0;
}
// inna miejscowość bez wychodzenia z gogli: burzy starą, stawia nową i zaczyna tryb od początku
function zmienMiasto(k) {
  if (!MIASTA[k] || k === miasto) return; miasto = k;
  stopFight(); for (const a of ais) a.hide(); ais = []; clusters.clear(); frags.clear(); dust.clear(); fire.clear();
  city.zmienMiasto(MIASTA[k].daj()); ustawSlonce(); setMode(mode); noCull(city.group); rozgrzej(renderer, scene, camera);
}
function setMode(m) {
  mode = m;
  clearWorld();
  for (const a of Object.values(AIS)) { a.foeRange = Infinity; a.maxHp = m === 'hero' ? 650 : 260; }
  applyView();
  rig.rotation.set(0, 0, 0); look.yaw = 0; look.pitch = -0.15; bodyYaw = 0; camera.position.set(0, EYE, 0);
  const v = view();
  if (v === 'kaiju') {
    rig.position.set(start().potwor[0], 0, start().potwor[1]);
    if (m === 'robot') startFight();
    else if (m === 'rival') startRival();
    else msg('Wyjdź z zatoki i wejdź do miasta', 4);
  } else if (m === 'watch') {
    const a = getAI('beast'); const A = start().arena, K0 = start().kamera; a.spawn(V().set(A[0], 0, A[1]), 0, S); ais = [a];
    robot.spawn(V().set(A[2], 0, A[3]), Math.PI, S); robot.setViewScale(VS);
    a.foe = ROBOT_F; robot.foe = aiF(a); a.focus = null;
    rig.position.set(K0[0], K0[1], K0[2]); rig.updateMatrixWorld(true);
    lookAtWorld(V().set((A[0] + A[2]) / 2, 55, (A[1] + A[3]) / 2));
    state.follow = true;
    msg('Potwór kontra robot — patrz z bliska (lewa gałka / WASD)', 4);
  } else if (m === 'rampage') {
    const a = getAI('beast'); const Z = start().zMorza; a.spawn(V().set(Z[0], 0, Z[1]), 0, S); ais = [a];
    a.foe = null; a.focus = null;
    rig.position.set(Z[0] + 100, 60, HALF - 30); rig.updateMatrixWorld(true);
    lookAtWorld(V().set(Z[0], 50, WATER_Z + 120));
    state.follow = true;
    msg('Potwór wychodzi z zatoki…', 4);
  } else if (m === 'resident') {
    const a = getAI('beast'); const C = start().czlowiek; a.spawn(V().set(C[0] - 52, 0, WATER_Z + 240), 0, S); ais = [a];
    a.foe = null; a.focus = V();
    rig.position.set(C[0], 0, C[1]); rig.updateMatrixWorld(true);
    lookAtWorld(V().set(C[0] - 52, 30, WATER_Z + 200)); look.pitch = 0.05;
    msg('Słyszysz ryk od strony zatoki… Uciekaj, kryj się, przeżyj!', 5);
  } else if (m === 'residentFight') {
    // walka olbrzymów kilka przecznic dalej: potwór kontra robot, mieszkaniec na ulicy obok
    // olbrzymy na środku alei, mieszkaniec na chodniku tej samej alei — widać walkę wzdłuż ulicy
    const a = getAI('beast'); const A = start().arena2, C = start().czlowiekWalka; a.spawn(V().set(A[0], 0, A[1]), 0, S); ais = [a];
    robot.spawn(V().set(A[2], 0, A[3]), Math.PI, S); robot.setViewScale(VS);
    a.foe = ROBOT_F; robot.foe = aiF(a); a.focus = null;
    rig.position.set(C[0], 0, C[1]); rig.updateMatrixWorld(true);
    lookAtWorld(V().set((A[0] + A[2]) / 2, 60, (A[1] + A[3]) / 2)); look.pitch = 0.15;
    msg('Potwór i robot walczą kilka przecznic stąd… Nie daj się zgnieść!', 5);
  } else if (m === 'hero') {
    const a = getAI('beast'); a.maxHp = 650; a.spawn(V().set(20, 0, WATER_Z + 150), 0, S); ais = [a];
    a.foe = HERO_F; a.focus = null; a.foeRange = 4.5 * S;
    resetHero();
    rig.position.set(start().hero[0], 55, start().hero[1]); rig.updateMatrixWorld(true);
    lookAtWorld(V().set(20, 60, WATER_Z + 150));
    msg('Jesteś superbohaterem! Potwór wychodzi z zatoki — leć i walcz', 5);
  }
  menu.last = ''; buildDomMenu(); markModeCards();
  try { history.replaceState(null, '', '?mode=' + m + (miasto === 'metropolia' ? '' : '&miasto=' + miasto) + (params.get('seed') ? '&seed=' + params.get('seed') : '')); } catch (e) { /* plik lokalny */ }
}

// ---------- menu ----------
function menuAction(act) {
  const [k, a] = act.split(':');
  if (k === 'reset') resetCity();
  else if (k === 'miasto') { menu.mesh.visible = false; zmienMiasto(a || MIASTO_KEYS[(MIASTO_KEYS.indexOf(miasto) + 1) % MIASTO_KEYS.length]); }
  else if (k === 'size') { sizeI = (sizeI + 1) % SIZES.length; setSize(); }
  else if (k === 'slow') state.slow = !state.slow;
  else if (k === 'modele') lod.przelacz();
  else if (k === 'fight') { menu.mesh.visible = false; if (robot.active && robot.foe === PLAYER_F) stopFight(); else startFight(); }
  else if (k === 'rival') { menu.mesh.visible = false; if (rivalOn()) stopRival(); else startRival(); }
  else if (k === 'follow') state.follow = !state.follow;
  else if (k === 'close') menu.mesh.visible = false;
  else if (k === 'mode') { menu.mesh.visible = false; setMode(a); }
  else if (k === 'menu') window.doMenu();
  menu.last = ''; buildDomMenu();
}
function toggleMenu() {
  menu.mesh.visible = !menu.mesh.visible;
  if (menu.mesh.visible) {
    const f = V().set(0, 0, -1).applyQuaternion(camera.quaternion); f.y = 0; f.normalize();
    menu.mesh.position.copy(camera.position).addScaledVector(f, 0.9); menu.mesh.position.y -= 0.1;
    menu.mesh.lookAt(rig.localToWorld(camera.position.clone()));
  }
}
function setSize() {
  S = SIZES[sizeI].S;
  if (view() === 'kaiju') applyView();
  kaiju.inited = false;
  if (robot.active) robot.root.scale.setScalar(S);
  for (const a of ais) { a.S = S; a.rig.scale.setScalar(S); a.k.inited = false; }
  msg(`Rozmiar: ${SIZES[sizeI].name}`, 2);
}
function resetCity() {
  clusters.clear(); frags.clear(); dust.clear(); fire.clear();
  city.reset(); spawnCars0(); people.reset();
  stats.maxE = 0; stats.lastE = 0;
  msg('Miasto odbudowane', 2);
}

// ---------- ruch ----------
function moveRig(dx, dz) {
  const h = camPos(), nx = h.x + dx, nz = h.z + dz;
  if (!city.wGranicy(nx, nz, 300, 320)) return;
  rig.position.x += dx; rig.position.z += dz;
}
// mieszkaniec: nie przechodzi przez stojące ściany
function humanMove(dx, dz) {
  const p = camPos(), y = rig.position.y + 1.0;
  const blocked = (x, z) => { for (const [ox, oz] of [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) { const id = city.staticAt(x + ox, y, z + oz); if (id >= 0 && city.buildings[city.bld[id]].T.row >= 0) return true; } return false; };
  const ok = (x, z) => city.wGranicy(x, z, 120, 320) && (z < WATER_Z - 2 || city.podloga(x, z) > -1.4) && (!city.miasto || city.podloga(x, z) > -1.4) && !blocked(x, z);
  if (ok(p.x + dx, p.z + dz)) { rig.position.x += dx; rig.position.z += dz; }
  else if (ok(p.x + dx, p.z)) rig.position.x += dx;
  else if (ok(p.x, p.z + dz)) rig.position.z += dz;
}
function droneMove(dx, dy, dz) {
  rig.position.x += dx; rig.position.z += dz;
  rig.position.y = Math.max(city.groundAt(camPos().x, camPos().z) + 1 - EYE, Math.min(900, rig.position.y + dy));
  const p = camPos();
  if (p.x < GR.x0 - 700 || p.x > GR.x1 + 700) rig.position.x -= dx; if (p.z < GR.z0 - 700 || p.z > WATER_Z + 700) rig.position.z -= dz;
}
function snapTurn(a) {
  const h0 = camPos(); rig.rotation.y += a; rig.updateMatrixWorld(true);
  const h1 = camPos(); rig.position.x += h0.x - h1.x; rig.position.z += h0.z - h1.z;
}
function camDirs3() {
  const q = camera.getWorldQuaternion(new THREE.Quaternion());
  return [V().set(0, 0, -1).applyQuaternion(q), V().set(1, 0, 0).applyQuaternion(q)];
}
function camFlatDirs() {
  const q = camera.getWorldQuaternion(new THREE.Quaternion()), f = V().set(0, 0, -1).applyQuaternion(q), r = V().set(1, 0, 0).applyQuaternion(q);
  f.y = 0; r.y = 0; f.normalize(); r.normalize();
  return [f, r];
}
let bodyYaw = 0, walkSpeed = 0, tailSwing = 0;
function pollXR(dt) {
  const v = view();
  if (v === 'hero') { heroIn.mv.set(0, 0, 0); heroIn.up = 0; heroIn.turbo = false; }
  for (const h of hands) {
    const gp = h.source?.gamepad; if (!gp) continue;
    const pr = gp.buttons.map((b) => b.pressed), down = (i) => pr[i] && !h.prev[i];
    const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
    if (h.hand === 'left' && v === 'hero') {
      if (Math.abs(ax) > 0.15 || Math.abs(ay) > 0.15) { const [f, r] = camDirs3(); heroIn.mv.copy(f.multiplyScalar(-ay).add(r.multiplyScalar(ax))); }
      heroIn.turbo = h.trigger && !menu.mesh.visible;
    } else if (h.hand === 'left') {
      if (Math.abs(ax) > 0.15 || Math.abs(ay) > 0.15) {
        const [f, r] = camFlatDirs();
        const run = hands.some((x) => x.squeeze);
        const sp = v === 'kaiju' ? 17 * slowWalk : v === 'human' ? (run ? 7 : 3.2) : (run ? 140 : 45);
        const mv = f.multiplyScalar(-ay).add(r.multiplyScalar(ax)).multiplyScalar(sp);
        walkSpeed = mv.length();
        if (v === 'kaiju') moveRig(mv.x * dt, mv.z * dt); else if (v === 'human') humanMove(mv.x * dt, mv.z * dt); else droneMove(mv.x * dt, 0, mv.z * dt);
      }
    } else {
      if (Math.abs(ax) > 0.75 && !h.flick) { h.flick = true; snapTurn(ax > 0 ? -Math.PI / 6 : Math.PI / 6); }
      if (Math.abs(ax) < 0.35) h.flick = false;
      if (v === 'drone' && Math.abs(ay) > 0.2 && Math.abs(ax) < 0.6) droneMove(0, -ay * (hands.some((x) => x.squeeze) ? 90 : 30) * dt, 0);
      if (v === 'hero' && Math.abs(ay) > 0.2 && Math.abs(ax) < 0.6) heroIn.up = -ay;
      if (down(3) && v === 'kaiju') tailSwing = 1;
    }
    if (down(5)) toggleMenu();
    if (down(4)) { if (v === 'kaiju') roar(); else if (v === 'hero') heroIn.dash = true; else if (v === 'drone') { state.follow = !state.follow; msg(state.follow ? 'Kamera śledzi akcję' : 'Kamera stoi w miejscu', 1.5); } }
    h.prev = pr;
  }
}

// ---------- komputer ----------
const keys = new Set(), look = { yaw: 0, pitch: -0.15 };
const punch = [{ t: -1, charge: 0, holding: false, dur: 0.3 }, { t: -1, charge: 0, holding: false, dur: 0.3 }];
renderer.domElement.addEventListener('click', () => { audio.resume(); if (!renderer.xr.isPresenting && document.pointerLockElement !== renderer.domElement && state.started) renderer.domElement.requestPointerLock?.(); });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === renderer.domElement) { look.yaw -= e.movementX * 0.0022; look.pitch = Math.max(-1.45, Math.min(1.2, look.pitch - e.movementY * 0.0022)); } });
renderer.domElement.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  const v = view();
  if (v === 'hero' && e.button === 2) { keys.add('Mouse2'); return; }
  if (v !== 'kaiju' && v !== 'hero') return;
  let k = e.button === 2 ? 1 : e.button === 0 ? 0 : -1; if (k < 0) return;
  if (v === 'hero') { k = hero.nextHand; hero.nextHand = 1 - k; }
  punch[k].holding = true; punch[k].charge = 0;
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 2) keys.delete('Mouse2');
  for (const P of punch) {
    if (!P.holding) continue;
    // olbrzym: wolniejszy, cięższy zamach; bohater: szybki cios
    const giant = view() === 'kaiju';
    P.holding = false; P.dur = (0.34 - 0.26 * Math.min(1, P.charge / 0.8)) * (giant ? 1.5 : 0.6); P.back = giant ? 0.45 : 0.18; P.t = 0;
    audio.play('woosh', camPos(), 0.6 + P.charge, (giant ? 0.65 : 1.2) + P.charge * 0.4, 40);
  }
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  keys.add(e.code); audio.resume(); if (e.repeat) return;
  const v = view();
  if (v === 'kaiju') {
    if (e.code === 'KeyR') roar();
    if (e.code === 'KeyT') tailSwing = 1;
    if (e.code === 'KeyE') { const h = handOf(1); if (h.held) { h.hist = [V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(110).add(V().set(0, 18, 0))]; h.vel.copy(h.hist[0]); release(h); } else grab(h); }
    if (e.code === 'KeyB') { if (robot.active && robot.foe === PLAYER_F) stopFight(); else startFight(); }
    if (e.code === 'KeyN') { if (rivalOn()) stopRival(); else startRival(); }
  }
  if (v === 'hero') {
    if (e.code === 'KeyE') { const h = handOf(1); if (h.held) { const f = camDirs3()[0]; heroThrow(h, h.held, null, f.multiplyScalar(150).add(V().set(0, 6, 0))); h.held = null; } else heroGrab(h, true); }
    if (e.code === 'KeyQ') heroIn.dash = true;
  }
  if (e.code === 'KeyG' && v === 'drone') { state.follow = !state.follow; msg(state.follow ? 'Kamera śledzi akcję' : 'Kamera stoi w miejscu', 1.5); }
  if (e.code === 'KeyM') state.slow = !state.slow;
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') { sizeI = +e.code.slice(5) - 1; setSize(); }
  if (e.code === 'Enter') resetCity();
  if (e.code === 'KeyO' || e.code === 'Escape') { const m = document.getElementById('menu'); const on = m.style.display !== 'block'; buildDomMenu(); m.style.display = on ? 'block' : 'none'; if (on) document.exitPointerLock?.(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
let slowWalk = 1;
function updateDesktop(dt) {
  camera.position.set(0, EYE, 0); camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  rig.updateMatrixWorld(true);
  const v = view();
  const [f, r] = camFlatDirs(), mv = V();
  if (keys.has('KeyW')) mv.add(f); if (keys.has('KeyS')) mv.sub(f); if (keys.has('KeyD')) mv.add(r); if (keys.has('KeyA')) mv.sub(r);
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (mv.lengthSq()) {
    mv.normalize().multiplyScalar(v === 'kaiju' ? (fast ? 28 : 16) * slowWalk : v === 'human' ? (fast ? 7 : 3.2) : (fast ? 140 : 45));
    walkSpeed = mv.length();
    if (v === 'kaiju') moveRig(mv.x * dt, mv.z * dt); else if (v === 'human') humanMove(mv.x * dt, mv.z * dt); else if (v === 'drone') droneMove(mv.x * dt, 0, mv.z * dt);
  }
  const up = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0);
  if (v === 'drone' && up) droneMove(0, up * (fast ? 90 : 30) * dt, 0);
  if (v === 'hero') {
    // lot w kierunku patrzenia (z pochyleniem), Spacja/C: w górę/w dół
    const [f3, r3] = camDirs3(), m3 = V();
    if (keys.has('KeyW')) m3.add(f3); if (keys.has('KeyS')) m3.sub(f3); if (keys.has('KeyD')) m3.add(r3); if (keys.has('KeyA')) m3.sub(r3);
    if (m3.lengthSq() > 1) m3.normalize();
    heroIn.mv.copy(m3); heroIn.up = up; heroIn.turbo = fast;
  }
  if (v !== 'kaiju' && v !== 'hero') return;
  // pięści: odpoczynek → (naciąganie) → cios; siła zależy od czasu naciągania
  for (let k = 0; k < 2; k++) {
    const P = punch[k], sd = k === 0 ? -1 : 1, h = handOf(sd);
    if (P.holding) P.charge = Math.min(1.2, P.charge + dt);
    const rest = V().set(sd * 0.24, -0.3, -0.32), tgt = V().set(sd * 0.05, -0.1, -0.86);
    let o = rest.clone();
    if (P.holding) o.z += Math.min(1, P.charge / 0.8) * 0.12;
    if (P.t >= 0) {
      P.t += dt;
      const bk = P.back || 0.3, u = P.t < P.dur ? (P.t / P.dur) ** 2 : Math.max(0, 1 - (P.t - P.dur) / bk);
      o = rest.clone().lerp(tgt, u);
      if (P.t > P.dur + bk) P.t = -1;
    }
    h.local.pos.copy(o).applyQuaternion(camera.quaternion).add(camera.position);
    h.local.q.copy(camera.quaternion);
  }
}

// ---------- pętla ----------
const clock = new THREE.Clock();
function updateHands(dt, xr) {
  for (const h of hands) {
    if (xr) { h.local.pos.copy(h.grip.position); h.local.q.copy(h.c.quaternion); }
    h.world.copy(h.local.pos).add(V().set(0, 0, -0.03).applyQuaternion(h.local.q)).applyMatrix4(rig.matrixWorld);
    const v = h.world.clone().sub(h.last).divideScalar(Math.max(dt, 1e-3));
    if (h.last.lengthSq() === 0 || v.length() > 2000) v.set(0, 0, 0);
    h.vel.lerp(v, 0.6); h.last.copy(h.world);
    h.hist.push(h.vel.clone()); if (h.hist.length > 6) h.hist.shift();
    if (h.held) {
      const { sys, i } = h.held;
      if (sys.state[i] !== 2) { h.held = null; continue; }
      const wq = rig.getWorldQuaternion(new THREE.Quaternion()).multiply(h.local.q);
      const off = V().set(0, view() === 'hero' ? 0.6 + sys.s[i * 3 + 1] * 0.3 : 0, -sys.s[i * 3 + 2] * 0.5 - (view() === 'hero' ? 0.25 : 0.02 * S)).applyQuaternion(wq);
      sys.p[i * 3] = h.world.x + off.x; sys.p[i * 3 + 1] = h.world.y + off.y; sys.p[i * 3 + 2] = h.world.z + off.z;
      sys.q.set([wq.x, wq.y, wq.z, wq.w], i * 4);
    }
  }
}
const bodyPrev = [V(), V()];

// ---------- walki ----------
const hitCool = [0, 0];
let robotPrev = V();
function startFight() {
  if (view() !== 'kaiju') return;
  const h = camPos(), f = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize();
  const p = h.clone().addScaledVector(f, 3.6 * S); p.y = 0;
  robot.spawn(p, Math.atan2(f.x, f.z), S); robot.setViewScale(VS); robotPrev.copy(p);
  robot.foe = PLAYER_F; state.php = 100; state.koT = 0; state.wonT = 0;
  msg('Robot nadchodzi! Gardę w górę — bij pięściami, blokuj dłońmi', 3.5);
  audio.play('roar', p, 0.8, 1.6, 120);
}
function stopFight() { if (robot.active) robot.hide(); robot.foe = null; state.wonT = 0; }
const rivalOn = () => ais.some((a) => a.active && a.foe === PLAYER_F);
function startRival() {
  if (view() !== 'kaiju') return;
  const h = camPos(), f = V().set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize();
  const p = h.clone().addScaledVector(f, 4.5 * S); p.y = 0;
  const a = getAI('rival'); a.spawn(p, Math.atan2(f.x, f.z), S); a.foe = PLAYER_F; a.focus = null; a.setViewScale(VS);
  if (!ais.includes(a)) ais.push(a);
  state.php = 100; state.koT = 0;
  msg('Rywal! Czerwony potwór idzie na Ciebie — pazury, ogon i ogień', 3.5);
  audio.play('roar', p.clone().setY(1.6 * S), 1.4, 1.15, 250);
}
function stopRival() { for (const a of ais) if (a.foe === PLAYER_F) a.hide(); ais = ais.filter((a) => a.active); }
function sparks(p, n, col = 0xffb040) { for (let k = 0; k < n; k++) frags.spawn({ p, v: V().set(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).multiplyScalar(rnd(10, 30)), s: [0.6, 0.6, 0.6], color: col, kind: 2, life: rnd(0.4, 0.9) }); }
function playerHurt(d, dir, knock = true) {
  if (state.php <= 0) return;
  state.php = Math.max(0, state.php - d); state.phurtT = 3; state.hurt = Math.min(1, state.hurt + (knock ? 0.3 + d / 30 : d / 10));
  if (knock && dir) { const k = Math.min(0.25, 0.04 + d / 80) * S, h = dir.clone().setY(0).normalize(); rig.position.x += h.x * k; rig.position.z += h.z * k; }
  for (const h of hands) pulse(h, knock ? 1 : 0.4, knock ? 120 + d * 6 : 30);
  if (knock) state.shake = Math.max(state.shake, 0.5);
  if (state.php <= 0) { msg('Znokautowano cię! Rewanż za chwilę…', 4); state.koT = 4; robot.przerwij(); for (const a of ais) a.przerwij(); }
}
function playerFightTick(dt) {
  if (view() !== 'kaiju') return;
  const engaged = (robot.active && robot.foe === PLAYER_F) || rivalOn();
  if (!engaged) { state.php = Math.min(100, state.php + 10 * dt); return; }
  state.phurtT -= dt; if (state.phurtT <= 0 && state.php > 0) state.php = Math.min(100, state.php + 3 * dt);
  if (state.koT > 0) {
    state.koT -= dt;
    if (state.koT <= 0) {
      state.php = 100; const head = camPos();
      if (robot.active && robot.foe === PLAYER_F) { robot.hp = Math.max(robot.hp, 90); robot.vel.addScaledVector(robot.root.position.clone().sub(head).setY(0).normalize(), 1.2 * S); }
      for (const a of ais) if (a.foe === PLAYER_F) a.vel.addScaledVector(a.pos().clone().sub(head).setY(0).normalize(), 1.2 * S);
      msg('Rewanż! Do boju', 2);
    }
  }
}
function robotUpdate(dt) {
  if (!robot.active) return;
  const T = robot.foe;
  const live = T && T.alive();
  if (!live) robot.atkT = Math.max(robot.atkT, 0.6);
  const tHead = T ? T.head() : robot.root.position.clone().add(V().set(0, 1.6 * S, -S));
  robot.update(dt * GIANT_T, S, tHead, T && live ? T.handsW() : []);
  robot.root.position.y += (city.terrainAt(robot.root.position.x, robot.root.position.z) * 0.6 - robot.root.position.y) * Math.min(1, dt * 3);
  const rp = robot.root.position, rv = rp.clone().sub(robotPrev).divideScalar(Math.max(dt * GIANT_T, 1e-3)); robotPrev.copy(rp);
  if (rv.length() < 300) robot.colliders(S).forEach((c, k) => { hitCity('rb' + k, c.p, c.r, rv, 'body', 1, false); if (rv.length() > 3) hazard(c.p.clone().setY(0), c.r, 200, 'robot'); });
  robot.fists().forEach((f, k) => { if (f.striking) hitCity('rf' + k, f.p, 0.08 * S, f.v, 'hand', 1, false); });
  if (T && live) for (const o of robot.ostrza()) {
    const res = strike(o.p, o.v, T, o.dmg, rp, o.r); if (!res) continue;
    o.ruch.trafil = true; if (res === 'block') robot.zablokowany(); else if (o.ruch.d.odrzut && T.ref && T.ref.vel) T.ref.vel.addScaledVector(T.pos().clone().sub(rp).setY(0).normalize(), o.ruch.d.odrzut * S); break;
  }
  if (!robot.alive && robot.landed && !state.wonT) state.wonT = 7;
  if (state.wonT > 0) {
    state.wonT -= dt;
    if (state.wonT <= 0) {
      state.wonT = 0;
      if (robot.foe === PLAYER_F) { robot.hide(); startFight(); }
      else if (T) {
        // nowy robot nadchodzi z daleka
        const tp = T.pos(), a = Math.random() * Math.PI * 2, p = V().set(tp.x + Math.sin(a) * 4 * S, 0, tp.z + Math.cos(a) * 4 * S);
        city.przytnij(p, 0, -46);
        robot.spawn(p, Math.atan2(p.x - tp.x, p.z - tp.z), S); robot.setViewScale(VS); robotPrev.copy(p);
        msg('Nadchodzi nowy robot!', 3);
      }
    }
  }
}
robot.onStep = (p) => {
  const hits = city.sphere(p.clone().setY(0.08 * S), 0.11 * S, []);
  for (let j = 0; j < hits.length; j += 5) city.impact(hits[j], 140, V().set(0, -1, 0), 'hit');
  cars.push(p, 0.15 * S, V().set(0, 3, 0), 0.4);
  audio.play('thud', p, 1, rnd(1.1, 1.3), 100, 0.12);
  dust.spawn(p.clone().setY(2), V().set(rnd(-4, 4), 1, rnd(-4, 4)), 3, 12, 2.5, 0.66, 0.4);
  hazard(p, 0.12 * S, 200, 'stopa robota');
  if (view() !== 'kaiju') { const d = camPos().distanceTo(p); state.shake = Math.max(state.shake, Math.max(0, 1 - d / 350) * 0.5); }
};
robot.onSwing = () => audio.play('woosh', robot.root.position.clone().setY(1.3 * S), 0.9, 0.6, 80);
robot.onStuk = (p) => { audio.play('metal', p, 1.2, 0.7, 120); sparks(p, 6, 0xffd070); };
robot.onLand = () => {
  fallCrush(robot.root.position.clone(), robot.fallDir, 'upadający robot');
  msg(robot.foe === PLAYER_F ? 'K.O.! Wygrałeś — następny robot za chwilę' : 'Potwór znokautował robota!', 4);
};
// potwór SI: świat (budynki), ciosy, ogon, oddech
const aiPrevC = new Map();
function aiWorld(ai, dt) {
  if (!ai.active) return;
  const key = ai.label;
  if (ai.alive) {
    const cs = ai.colliders(), pc = aiPrevC.get(ai);
    cs.forEach((p, k) => { const v = pc ? p.clone().sub(pc[k]).divideScalar(Math.max(dt * ai.tempo, 1e-3)) : V(); if (v.length() < 400) hitCity(key + 'b' + k, p, 0.24 * S, v, 'body', 1, false); });
    aiPrevC.set(ai, cs);
    ai.handsW.forEach((h, i) => hitCity(key + 'h' + i, h.p, 0.085 * S, h.v, 'hand', 2.5, false));
    for (const c of ai.k.tailColliders(S)) hitCity(key + c.key, c.p, c.r, c.v, 'tail', 1, false);
  }
  if (ai.firing && ai.active && ai.alive) { beamStep(ai.k, ai.beamFrom, ai.beamDir, dt, aiF(ai)); audio.ploop(key + 'beam', 'beam', ai.beamFrom, 1.2, 0.8, 220); }
  else { ai.k.setBeam(false); audio.ploop(key + 'beam', 'beam', ai.pos(), 0); }
  // walka
  const T = ai.foe;
  if (T && T.alive() && ai.alive) {
    // ręka, paszcza, stopa, bark albo ogon — zależnie od wykonywanego ruchu
    for (const o of ai.ostrza()) {
      let res = null;
      if (o.ogon) { const sp = T.spheres().find((q) => q.p.distanceTo(o.p) < q.r + o.r * S); if (sp) { res = 'hit'; T.hurt(o.dmg, o.v, sp.part); audio.play('thud', o.p, 1.4, 0.8, 80); audio.play('crash', o.p, 1, 0.7, 60); sparks(o.p, 4, 0xd8d0b0); } }
      else res = strike(o.p, o.v, T, o.dmg, ai.pos(), o.r);     // pazury sięgają dalej niż pięść
      if (!res) continue;
      o.ruch.trafil = true; if (res === 'block') ai.zablokowany();
      else if (o.ruch.d.odrzut && T.ref && T.ref.vel) T.ref.vel.addScaledVector(T.pos().clone().sub(ai.pos()).setY(0).normalize(), o.ruch.d.odrzut * S);
      break;
    }
  }
  // kopniak i paszcza niszczą też budynki
  const mv = ai.alive && ai.r.bije() ? ai.r.a : null;
  if (mv && (mv.d.czym === 'stopa' || mv.d.czym === 'glowa')) { const p = mv.d.czym === 'stopa' ? ai.k.stopaW(mv.sd) : ai.k.usta(); hitCity(key + 'x', p, 0.12 * S, ai.fwd().multiplyScalar(2.6 * S), 'hand', 2.5, false); hazard(p, 0.14 * S, 200, 'kopniak'); }
  // mieszkańcy: dłonie, ogon i cielsko przy ziemi
  for (const h of ai.handsW) if (h.p.y < 12 && h.v.length() > 10) hazard(h.p, 0.09 * S, 200, 'pazury');
  for (const c of ai.k.tailColliders(S)) if (c.v.length() > 6 && c.p.y < c.r + 4) hazard(c.p, c.r + 1, 200, 'ogon');
}
// cios gracza w przeciwnika (dłoń albo trzymany przedmiot)
function punchFoes(h, p, r, mass) {
  if (hitCool[h.i] > state.t) return;
  const vp = h.vel.length() / S;
  if (vp < 1.6) return;
  for (const T of foesOfPlayer()) {
    if (!T.alive()) continue;
    for (const sp of T.spheres()) {
      if (p.distanceTo(sp.p) > sp.r + r) continue;
      const guarded = T.ref && T.ref.guard > 0 && sp.part !== 'belly';
      const dmg = Math.min(24, 0.75 * vp * vp * mass);
      const done = T.hurt(dmg, h.vel, sp.part);
      hitCool[h.i] = state.t + 0.35;
      stats.lastE = Math.round(done); stats.maxE = Math.max(stats.maxE, stats.lastE);
      sparks(p, guarded ? 3 : 6 + Math.round(dmg / 4), T === ROBOT_F ? 0xffb040 : 0xd8d0b0);
      audio.play(T === ROBOT_F ? 'metal' : 'thud', p, Math.min(1.4, 0.5 + dmg / 20), guarded ? 0.9 : 0.6 + Math.random() * 0.2, 60, 0.05);
      if (!guarded && dmg > 10) audio.play('crash', p, 0.6, 1.4, 40, 0.1);
      pulse(h, Math.min(1, 0.4 + dmg / 25), 60 + dmg * 3);
      if (dmg > 14) state.shake = Math.max(state.shake, 0.3);
      return;
    }
  }
}
function collisions(dt) {
  const sc = S;
  for (const h of hands) {
    const E = hitCity('h' + h.i, h.world, 0.075 * sc, h.vel, 'hand');
    if (E > 0) { pulse(h, Math.min(1, 0.25 + E / 1500), 30 + Math.min(80, E / 20)); if (E > 400) state.shake = Math.max(state.shake, Math.min(0.6, E / 3000)); }
    if (h.held) { const { sys, i } = h.held; const p = sys.pos(i); hitCity('held' + h.i, p, sys.s[i * 3] * 0.55, h.vel, 'held', Math.max(0.5, sys.mass[i])); punchFoes(h, p, sys.s[i * 3] * 0.5, 1.4); }
    else punchFoes(h, h.world, 0.075 * sc, 1);
  }
  // tułów (biodra i pierś): przepychanie się przez budynki
  const head = camera.position;
  const parts = [V().set(head.x, 0.78, head.z), V().set(head.x, 1.15, head.z)];
  let resist = 0;
  parts.forEach((pl, k) => {
    const pw = pl.applyMatrix4(rig.matrixWorld), v = pw.clone().sub(bodyPrev[k]).divideScalar(Math.max(dt, 1e-3));
    if (bodyPrev[k].lengthSq() === 0 || v.length() > 400) v.set(0, 0, 0);
    bodyPrev[k].copy(pw);
    const n = city.sphere(pw, 0.24 * sc, []).length / 5; resist += n;
    hitCity('b' + k, pw, 0.24 * sc, v, 'body');
  });
  slowWalk = resist > 3 ? 0.45 : 1;
  for (const c of kaiju.tailColliders(sc)) {
    hitCity(c.key, c.p, c.r, c.v, 'tail');
    if (tailSwing > 0 && c.v.length() > 0.8 * S && hitCool[2] < state.t) {
      for (const T of foesOfPlayer()) { const sp = T.alive() && T.spheres().find((s) => s.p.distanceTo(c.p) < s.r + c.r); if (sp) { T.hurt(12, c.v, sp.part); hitCool[2] = state.t + 0.8; audio.play('thud', c.p, 1.3, 0.8, 80); sparks(c.p, 4); break; } }
    }
  }
}
// odpychanie ciał (potwory, robot, gracz) — nie przenikają się
function separate() {
  const B = [];
  if (view() === 'kaiju') B.push({ p: camPos(), fixed: true });
  if (robot.active) B.push({ p: robot.root.position });
  for (const a of ais) if (a.active && a.alive) B.push({ p: a.rig.position });
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = Math.hypot(dx, dz), m = 0.46 * S;
    if (d >= m || d < 1e-3) continue;
    const push = m - d, nx = dx / d, nz = dz / d;
    if (a.fixed) { b.p.x += nx * push; b.p.z += nz * push; }
    else if (b.fixed) { a.p.x -= nx * push; a.p.z -= nz * push; }
    else { a.p.x -= nx * push / 2; a.p.z -= nz * push / 2; b.p.x += nx * push / 2; b.p.z += nz * push / 2; }
  }
}


// ---------- superbohater ----------
const hero = { vel: V(), hp: 100, koT: 0, tumble: 0, ramCool: 0, dashCool: 0, hurtT: 0, laser: 1, laserCool: 0, laserAcc: 0, nextHand: 1, thrown: [], speed: 0, lasering: false };
const heroIn = { mv: V(), up: 0, turbo: false, dash: false };
function resetHero() { Object.assign(hero, { hp: 100, koT: 0, tumble: 0, ramCool: 0, dashCool: 0, hurtT: 0, laser: 1, laserCool: 0, laserAcc: 0, speed: 0 }); hero.vel.set(0, 0, 0); hero.thrown.length = 0; }
const heroBody = () => camPos().add(V().set(0, -0.6, 0));
const HERO_F = {
  name: 'Bohater',
  head: () => camPos(), chest: () => heroBody(), pos: () => camPos(),
  handsW: () => hands.map((h) => ({ p: h.world, v: h.vel })),
  blockers: () => [],
  spheres: () => [{ part: 'head', p: camPos(), r: 1.3 }, { part: 'chest', p: heroBody(), r: 1.7 }],
  hurt: (d, dir, part) => heroHurt(d * (part === 'head' ? 1.2 : 1), dir),
  burn: (dt, f) => { heroHurt(24 * dt, f, false); hero.vel.addScaledVector(f, 60 * dt); },
  alive: () => view() === 'hero' && hero.hp > 0 && hero.koT <= 0,
};
// cios olbrzyma: bohater odlatuje na kilkadziesiąt metrów (i przebija się przez budynki)
function heroHurt(d, dir, knock = true) {
  if (hero.koT > 0 || view() !== 'hero') return;
  hero.hp = Math.max(0, hero.hp - d * 0.85); hero.hurtT = 3;
  state.hurt = Math.min(1, state.hurt + (knock ? 0.35 + d / 30 : d / 12));
  if (knock) {
    const h = (dir ? dir.clone() : V().set(0, 0, 1)).setY(0); if (h.lengthSq() < 1e-6) h.set(0, 0, 1); h.normalize();
    hero.vel.copy(h).multiplyScalar(42 + d * 3.2).add(V().set(0, 12 + d * 0.9, 0));
    hero.tumble = 1.1; state.shake = Math.max(state.shake, 0.8);
    const c = camPos(); audio.play('thud', c, 1.4, 0.9, 30, 0.05); audio.play('crash', c, 1, 0.8, 30, 0.05); audio.play('woosh', c, 1.2, 0.5, 30, 0.05);
    for (const hh of hands) pulse(hh, 1, 250);
    msg(d > 12 ? 'Potężny cios — lecisz!' : 'Oberwałeś!', 1.2);
  } else for (const hh of hands) pulse(hh, 0.3, 30);
  if (hero.hp <= 0) { hero.koT = 5; hero.tumble = 0; msg('Nokaut! Spadasz… wracasz do walki za chwilę', 4); setLasers(false); }
}
// lasery z oczu: dwie czerwone wiązki zbiegające się w punkcie trafienia
const laserMeshes = (() => {
  // stożek: cienki przy oku, szerszy przy celu (z bliska nie zasłania widoku)
  const g = new THREE.CylinderGeometry(1, 0.06, 1, 8, 1, true).translate(0, 0.5, 0);
  const out = [];
  for (let k = 0; k < 2; k++) for (const [col, op, r] of [[0xff2010, 0.6, 0.35], [0xfff0e0, 0.95, 0.1]]) {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    m.userData.r = r; m.userData.eye = k; m.visible = false; m.frustumCulled = false; scene.add(m); out.push(m);
  }
  return out;
})();
const laserLight = new THREE.PointLight(0xff3020, 0, 60, 1.5); scene.add(laserLight);
function setLasers(on) { for (const m of laserMeshes) m.visible = on; laserLight.intensity = on ? 900 : 0; if (!on) audio.loop('laser', 'laser', 0); }
function heroLaser(dt) {
  const want = view() === 'hero' && hero.koT <= 0 && !menu.mesh.visible && (keys.has('KeyF') || keys.has('Mouse2') || hands.some((h) => h.hand === 'right' && h.trigger));
  hero.lasering = want && hero.laserCool <= 0;
  if (!hero.lasering) {
    setLasers(false);
    if (hero.laserCool > 0) hero.laserCool -= dt; else hero.laser = Math.min(1, hero.laser + dt / 5);
    return;
  }
  hero.laser -= dt / 7;
  if (hero.laser <= 0) { hero.laser = 0; hero.laserCool = 2.5; msg('Oczy przegrzane — chwila przerwy', 1.5); setLasers(false); return; }
  const q = camera.getWorldQuaternion(new THREE.Quaternion()), f = V().set(0, 0, -1).applyQuaternion(q), r = V().set(1, 0, 0).applyQuaternion(q), up = V().set(0, 1, 0).applyQuaternion(q);
  const c = camPos();
  const hit = city.ray(c, f, 1500);
  let L = hit ? hit.t : 1500, foe = null, part = 'chest';
  for (const a of ais) {
    if (!a.isAlive()) continue;
    for (const sp of a.spheres()) { const w = sp.p.clone().sub(c), t = w.dot(f); if (t > 0 && w.lengthSq() - t * t < sp.r * sp.r && t < L) { L = Math.max(1, t - Math.sqrt(Math.max(0, sp.r * sp.r - (w.lengthSq() - t * t)))); foe = a; part = sp.part; } }
  }
  const to = c.clone().addScaledVector(f, L);
  for (const m of laserMeshes) {
    const e = c.clone().addScaledVector(r, m.userData.eye ? 0.032 : -0.032).addScaledVector(up, -0.03).addScaledVector(f, 0.4);
    const d = to.clone().sub(e), len = d.length(), fl = 1 + Math.sin(state.t * 70 + m.userData.eye) * 0.15;
    m.position.copy(e); m.quaternion.setFromUnitVectors(V().set(0, 1, 0), d.divideScalar(len));
    const rr = m.userData.r * fl * Math.min(1, 0.15 + len / 120); m.scale.set(rr, len, rr); m.visible = true;
  }
  laserLight.position.copy(to).addScaledVector(f, -2); laserLight.intensity = 900;
  audio.loop('laser', 'laser', 0.45, 1);
  if (foe) {
    hero.laserAcc += 15 * dt;
    if (hero.laserAcc >= 6) { hero.laserAcc -= 6; foe.hit(6, f, part); }
    if (Math.random() < dt * 25) sparks(to, 2, 0xff6030);
  } else if (hit) {
    if (hit.id >= 0) {
      city.heatChunk(hit.id, 260 * dt, f);
      const near = city.sphere(to, CW * 0.9, []);
      for (let j = 0; j < near.length; j += 5) if (near[j] !== hit.id) city.heatChunk(near[j], 50 * dt, f);
    }
    clusters.sphere(to, 3, (cl, k) => city.heatChunk(cl.ids[k], 150 * dt, f));
    cars.push(to, 3, f.clone().multiplyScalar(20).add(V().set(0, 12, 0)), 0.5);
    if (Math.random() < dt * 25) sparks(to, 1, 0xff7040);
    if (Math.random() < dt * 6 && dust.list.length < 420) dust.spawn(to, V().set(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)), 2, rnd(6, 10), rnd(1.5, 3), 0.3, 0.5);
    if (Math.random() < dt * 1.5) fire.ignite(to, 1);
  }
  hazard(to, 2.5, 999, 'laser');
  for (const h of hands) pulse(h, 0.08, 15);
}
// chwyt: auto, gruz albo wyrwany kawałek budynku — każdy ciężar
function heroGrab(h, desk = false) {
  if (h.held || menu.mesh.visible || view() !== 'hero' || hero.koT > 0) return;
  let p = h.world, rr = 3.5;
  if (desk) {
    const o = camPos(), d = camDirs3()[0], hit = city.ray(o, d, 14);
    p = o.clone().addScaledVector(d, hit ? hit.t : 6); rr = 6;
  }
  let i = cars.nearest(p, rr);
  if (i >= 0) { h.held = { sys: cars, i }; cars.state[i] = 2; audio.play('metal', p, 0.8, 0.9, 20); pulse(h, 0.5, 50); return; }
  i = frags.nearest(p, rr, 0.6);
  if (i >= 0) { h.held = { sys: frags, i }; frags.state[i] = 2; pulse(h, 0.5, 50); return; }
  const hits = city.sphere(p, desk ? 3 : 1.4, []);
  let best = -1, bd = 1e9;
  for (let j = 0; j < hits.length; j += 5) if (hits[j + 4] < bd) { bd = hits[j + 4]; best = hits[j]; }
  if (best < 0) clusters.sphere(p, desk ? 3 : 1.4, (cl, k, c) => { const d = c.distanceTo(p); if (d < bd) { bd = d; best = cl.ids[k]; } });
  if (best < 0) return;
  const b = city.buildings[city.bld[best]], c = V().set(city.cpos[best * 3], city.cpos[best * 3 + 1], city.cpos[best * 3 + 2]);
  city.rip(best);
  const j = frags.spawn({ p: c, s: [CW * 0.92, CH * 0.92, CW * 0.92], color: b.T.debris[0], mass: b.T.density, q: new THREE.Quaternion() });
  if (j >= 0) { frags.state[j] = 2; h.held = { sys: frags, i: j }; }
  audio.play('crash', c, 1, 0.8, 40); for (let k = 0; k < 2; k++) dust.spawn(c, V().set(rnd(-2, 2), -2, rnd(-2, 2)), 3, 9, 3, 0.66, 0.6);
  pulse(h, 0.9, 90);
  msg('Wyrwany kawałek budynku — rzuć nim (puść chwyt w zamachu)', 2);
}
// rzut: prędkość ręki × 16 (min. 70 m/s przy zamachu) + prędkość lotu
function heroThrow(h, H, peak, forced) {
  let v;
  if (forced) v = forced;
  else {
    v = peak.clone().sub(hero.vel).multiplyScalar(16);
    if (v.length() > 20) v.setLength(Math.max(70, Math.min(260, v.length())));
    v.add(hero.vel);
  }
  H.sys.setVel(H.i, v); H.sys.state[H.i] = 0;
  H.sys.w[H.i * 3] = rnd(-3, 3); H.sys.w[H.i * 3 + 1] = rnd(-3, 3); H.sys.w[H.i * 3 + 2] = rnd(-3, 3);
  if (v.length() > 30) { hero.thrown.push({ sys: H.sys, i: H.i, t: 0 }); audio.play('woosh', h.world, 1.2, 0.6, 30); pulse(h, 0.6, 60); }
}
function heroThrownTick(dt) {
  for (let k = hero.thrown.length - 1; k >= 0; k--) {
    const T = hero.thrown[k]; T.t += dt;
    const { sys, i } = T;
    if (T.t > 8 || sys.state[i] !== 0) { hero.thrown.splice(k, 1); continue; }
    const v = sys.vel(i), sp = v.length(); if (sp < 15) continue;
    const p = sys.pos(i), sz = sys.s[i * 3] * 0.5;
    let done = false;
    for (const a of ais) {
      if (!a.isAlive()) continue;
      for (const s2 of a.spheres()) {
        if (p.distanceTo(s2.p) > s2.r + sz) continue;
        const dmg = Math.min(45, 5 + sp * 0.18 * (0.6 + Math.max(0.4, sys.mass[i])));
        a.hit(dmg, v, s2.part);
        sys.setVel(i, v.multiplyScalar(-0.15).add(V().set(0, 5, 0)));
        audio.play(sys === cars ? 'metal' : 'crash', p, 1.4, 0.7, 120, 0.05); audio.play('thud', p, 1.3, 0.8, 120, 0.05);
        sparks(p, 6, sys === cars ? 0xffb040 : 0xd8d0b0);
        stats.lastE = Math.round(dmg); stats.maxE = Math.max(stats.maxE, stats.lastE);
        msg(`Trafienie! −${Math.round(dmg)}`, 1);
        done = true; break;
      }
      if (done) break;
    }
    if (done) hero.thrown.splice(k, 1);
  }
}
const heroHitCool = [0, 0];
function heroTick(dt) {
  if (view() !== 'hero') { audio.loop('wind', 'wind', 0); return; }
  const live = state.started || renderer.xr.isPresenting;
  hero.ramCool -= dt; hero.dashCool -= dt; hero.hurtT -= dt;
  if (hero.hurtT <= 0 && hero.koT <= 0) hero.hp = Math.min(100, hero.hp + 5 * dt);
  const V0 = hero.vel;
  if (hero.koT > 0) {
    hero.koT -= dt; V0.y -= 22 * dt; V0.x *= Math.exp(-dt * 0.8); V0.z *= Math.exp(-dt * 0.8);
    if (hero.koT <= 0) { hero.hp = 100; msg('Wracasz do walki!', 2); V0.set(0, 20, 0); }
  } else if (hero.tumble > 0) {
    hero.tumble -= dt; V0.multiplyScalar(Math.exp(-dt * 0.9)); V0.y -= 10 * dt;
  } else if (live) {
    const max = heroIn.turbo ? 170 : 45;
    const want = heroIn.mv.clone().multiplyScalar(max).add(V().set(0, heroIn.up * (heroIn.turbo ? 70 : 28), 0));
    V0.lerp(want, 1 - Math.exp(-dt * (heroIn.turbo ? 1.3 : 2.6)));
    if (heroIn.dash && hero.dashCool <= 0) { V0.addScaledVector(camDirs3()[0], 110); hero.dashCool = 0.9; audio.play('woosh', camPos(), 1.3, 0.5, 30); }
  }
  heroIn.dash = false;
  // ruch z kolizjami: szybki lot przebija budynki, wolny zatrzymuje się na ścianie
  const sp = V0.length(); hero.speed = sp;
  const off = camPos().sub(rig.position).add(V().set(0, -0.6, 0));
  const steps = Math.min(10, Math.max(1, Math.ceil(sp * dt / 1.5))), h = dt / steps;
  for (let k = 0; k < steps; k++) {
    const b = rig.position.clone().add(off), n = b.clone().addScaledVector(V0, h);
    if (city.staticAt(n.x, n.y, n.z) >= 0 || city.staticAt(n.x, n.y + 0.8, n.z) >= 0) {
      if (sp > 26) {
        hitCity('hero', n, 2, V0, 'hero', 1, false);
        V0.multiplyScalar(0.9); state.shake = Math.max(state.shake, 0.35); pulse(hands[0], 0.5, 40); pulse(hands[1], 0.5, 40);
      } else {
        const bx = city.staticAt(n.x, n.y, b.z) >= 0, bz = city.staticAt(b.x, n.y, n.z) >= 0, by = city.staticAt(b.x, n.y, b.z) >= 0;
        if (bx) V0.x = 0; if (bz) V0.z = 0; if (by) V0.y = 0; if (!bx && !bz && !by) V0.set(0, 0, 0);
      }
    }
    rig.position.addScaledVector(V0, h);
  }
  // grunt: lądowanie (szybkie — krater)
  const c = camPos(), g = city.groundAt(c.x, c.z);
  if (rig.position.y < g) {
    if (V0.y < -30) {
      const p = V().set(c.x, g, c.z);
      hitCity('heroLand', p.clone().setY(g + 1.5), 5, V0, 'hero', 2, false);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; dust.spawn(p.clone().add(V().set(Math.cos(a) * 3, 1, Math.sin(a) * 3)), V().set(Math.cos(a) * 12, 2, Math.sin(a) * 12), 2, 9, 2, 0.66, 0.55); }
      cars.push(p, 8, V().set(0, 14, 0), 0.5); frags.push(p, 8, V().set(0, 10, 0), 0.5);
      hazard(p, 5, 999, 'lądowanie bohatera');
      audio.play('thud', p, 1.3, 1.1, 30); state.shake = Math.max(state.shake, 0.6);
    }
    rig.position.y = g; if (V0.y < 0) V0.y = 0; V0.x *= Math.exp(-dt * 3); V0.z *= Math.exp(-dt * 3);
  }
  rig.position.x = Math.max(GR.x0 - 700, Math.min(GR.x1 + 700, rig.position.x)); rig.position.z = Math.max(GR.z0 - 700, Math.min(WATER_Z + 700, rig.position.z)); rig.position.y = Math.min(900, rig.position.y);
  rig.updateMatrixWorld(true);
  // potwór: taranowanie (obrażenia z prędkości), nie da się przez niego przelecieć
  const body = heroBody();
  for (const a of ais) {
    if (!a.isAlive()) continue;
    for (const s2 of a.spheres()) {
      const d = body.distanceTo(s2.p), R = s2.r + 1.4;
      if (d >= R || d < 1e-3) continue;
      const n = body.clone().sub(s2.p).divideScalar(d), vn = -V0.dot(n);
      if (vn > 22 && hero.ramCool <= 0) {
        const dmg = Math.min(42, 5 + vn * 0.22);
        a.hit(dmg, V0.clone(), s2.part);
        V0.copy(n).multiplyScalar(vn * 0.35 + 10).add(V().set(0, 6, 0)); hero.tumble = 0.35; hero.ramCool = 0.6;
        audio.play('thud', body, 1.5, 0.7, 60, 0.02); audio.play('crash', body, 1.2, 0.6, 60, 0.02);
        sparks(body, 8, 0xd8d0b0); state.shake = Math.max(state.shake, 0.9);
        for (const hh of hands) pulse(hh, 1, 160);
        stats.lastE = Math.round(dmg); stats.maxE = Math.max(stats.maxE, stats.lastE);
        msg(`Taran! −${Math.round(dmg)}`, 1.2);
      } else if (vn > 0) V0.addScaledVector(n, vn);
      rig.position.addScaledVector(n, R - d);
    }
  }
  // pięści: siła z szybkości dłoni (i lotu); budynki pękają od jednego ciosu
  if (!menu.mesh.visible && hero.koT <= 0) for (const hh of hands) {
    const hv = hh.vel.length();
    if (hv > 4) hitCity('hh' + hh.i, hh.world, 0.4, hh.vel, 'fist', 1, false);
    if (hv < 3.5 || heroHitCool[hh.i] > state.t) continue;
    const reach = renderer.xr.isPresenting ? 0.7 : 4;
    let done = false;
    for (const a of ais) {
      if (!a.isAlive()) continue;
      for (const s2 of a.spheres()) {
        if (hh.world.distanceTo(s2.p) > s2.r + reach) continue;
        const dmg = Math.min(32, 0.42 * hv * hv * (renderer.xr.isPresenting ? 1 : 1.6));
        a.hit(dmg, hh.vel.clone().lengthSq() > 1 ? hh.vel.clone() : camDirs3()[0], s2.part);
        heroHitCool[hh.i] = state.t + 0.35;
        audio.play('thud', hh.world, Math.min(1.4, 0.5 + dmg / 20), 0.9, 60, 0.03); if (dmg > 12) audio.play('crash', hh.world, 0.8, 1.2, 60, 0.05);
        sparks(hh.world, 4 + Math.round(dmg / 5), 0xd8d0b0); pulse(hh, Math.min(1, 0.4 + dmg / 25), 60 + dmg * 3);
        if (dmg > 14) state.shake = Math.max(state.shake, 0.35);
        stats.lastE = Math.round(dmg); stats.maxE = Math.max(stats.maxE, stats.lastE);
        done = true; break;
      }
      if (done) break;
    }
  }
  heroLaser(dt);
  heroThrownTick(dt);
  audio.loop('wind', 'wind', Math.min(0.6, Math.max(0, sp - 8) / 160), 0.7 + Math.min(1, sp / 170) * 0.8);
}

// ---------- mieszkaniec ----------
function residentHurt(d, cause) {
  if (state.rdead || view() !== 'human') return;
  state.rhp -= d; state.hurt = Math.min(1, state.hurt + 0.3 + d / 60); state.rhurtT = 3;
  for (const h of hands) pulse(h, 1, 100 + Math.min(300, d * 3));
  if (state.rhp <= 0) {
    state.rhp = 0; state.rdead = 4.5; state.deaths++;
    state.best = Math.max(state.best, state.aliveT);
    msg(`Zginąłeś (${cause}). Przetrwałeś ${fmtT(state.aliveT)}`, 4.5);
    audio.play('scream', camPos(), 1, 0.9, 20);
  }
}
function threats() {
  const out = [];
  if (view() === 'kaiju') { const c = camPos(); out.push({ x: c.x, z: c.z, r: 2.6 * S }); }
  if (view() === 'hero' && hero.speed > 30 && camPos().y < 40) { const c = camPos(); out.push({ x: c.x, z: c.z, r: 60 }); }
  if (robot.active) out.push({ x: robot.root.position.x, z: robot.root.position.z, r: 2.4 * S });
  for (const a of ais) if (a.active) out.push({ x: a.pos().x, z: a.pos().z, r: 2.8 * S });
  return out;
}
function respawnResident() {
  // bezpieczne miejsce: chodnik daleko od potwora
  const T = threats(), p = {};
  people.place(p, T.map((t) => ({ ...t, r: Math.max(t.r, 300) })));
  rig.position.set(p.x, city.podloga(p.x, p.z), p.z); rig.updateMatrixWorld(true);
  const a = ais[0]; if (a) lookAtWorld(a.head());
  state.rhp = 100; state.aliveT = 0; state.hurt = 0;
  msg('Nowe życie — inny mieszkaniec, inna ulica', 3);
}
function residentTick(dt) {
  if (view() !== 'human') return;
  const a = ais[0];
  if (a && a.focus) a.focus.copy(camPos());
  if (state.rdead > 0) { state.rdead -= dt; if (state.rdead <= 0) { state.rdead = 0; respawnResident(); } return; }
  state.aliveT += dt;
  state.rhurtT = (state.rhurtT || 0) - dt; if (state.rhurtT <= 0) state.rhp = Math.min(100, state.rhp + 6 * dt);
  const b = camPos(); b.y -= 0.8;
  // ogień parzy
  const nf = fire.nearest(b);
  if (nf.e && nf.d < 3.5 + nf.e.str) residentHurt(30 * dt, 'ogień');
  // potwór: cielsko
  if (a && a.active) for (const c of a.colliders()) if (Math.hypot(c.x - b.x, c.z - b.z) < 0.25 * S && b.y < c.y + 0.3 * S) residentHurt(999, 'zmiażdżony przez potwora');
}
// lecący gruz i auta: zabijają ludzi, ranią mieszkańca
function debrisHazards() {
  people.buildGrid();
  const human = view() === 'human' && !state.rdead, b = human ? camPos().setY(camPos().y - 0.8) : null;
  for (const sys of [frags, cars]) {
    for (let i = 0; i < sys.hi; i++) {
      if (sys.state[i] !== 0 || sys.kind[i] === 1 || sys.kind[i] === 2) continue;
      const k = i * 3, vx = sys.v[k], vy = sys.v[k + 1], vz = sys.v[k + 2], sp2 = vx * vx + vy * vy + vz * vz;
      if (sp2 < 64) continue;
      const x = sys.p[k], y = sys.p[k + 1], z = sys.p[k + 2], s = sys.s[k], r = s * 0.6 + 0.4;
      if (y > 30) continue;
      people.near(x, z, r, (p) => { if (Math.abs(p.y + 0.9 - y) < s * 0.5 + 1) people.kill(p); });
      if (human && Math.abs(b.x - x) < r && Math.abs(b.z - z) < r && Math.abs(b.y - y) < s * 0.5 + 1) residentHurt(Math.min(150, 10 + s * Math.sqrt(sp2) * 2.5), 'gruz');
    }
  }
}

function updateHud(xr) {
  const st = city.stats(), v = view();
  const victims = `Ofiary: ${people.dead}`;
  let s;
  if (v === 'kaiju') {
    const foe = robot.active && robot.foe === PLAYER_F ? `Robot: ${Math.round(robot.hp)}` : rivalOn() ? `Rywal: ${Math.round(ais.find((a) => a.foe === PLAYER_F).hp)}` : null;
    s = { title: 'GODZILLA', right: SIZES[sizeI].name,
      lines: [[`Zniszczenia: ${(st.pct * 100).toFixed(1)}% · budynki ${st.down}/${st.total}`], [`${victims} · pożary: ${fire.count}`],
        foe ? [`Ty: ${Math.round(state.php)}  ·  ${foe}  ·  cios: ${stats.lastE}`, state.php < 30 ? '#ff7a6a' : '#9fe8b0'] : [`Ostatni cios: ${stats.lastE} · najmocniejszy: ${stats.maxE}`]],
      bar: { v: state.breathCool > 0 ? state.breathCool / 4 : 1 - state.breath, color: state.breathCool > 0 ? '#ff7a5a' : '#6ab8ff', label: state.breathCool > 0 ? 'Oddech: stygnie…' : 'Oddech atomowy (spust / F)' },
      hints: xr ? ['Y/B: menu · A/X: ryk · chwyt: wyrwij / rzuć', 'klik prawej gałki: zamach ogonem'] : ['LPM/PPM (przytrzymaj = mocniej) · F oddech · R ryk', 'E chwyć/rzuć · T ogon · B robot · N rywal · O menu'] };
  } else if (v === 'drone') {
    const a = ais[0];
    s = { title: 'OBSERWATOR', right: MODES[mode].short,
      lines: [[a ? `${a.label}: ${a.alive ? Math.round(a.hp) : 'K.O.'}` + (robot.active ? `  ·  Robot: ${robot.alive ? Math.round(robot.hp) : 'K.O.'}` : '') : '—', '#ffd8a0'],
        [`Zniszczenia: ${(st.pct * 100).toFixed(1)}% · budynki ${st.down}/${st.total}`], [`${victims} · pożary: ${fire.count}`], [state.follow ? 'Kamera śledzi akcję' : 'Kamera stoi', '#a8d8ff']],
      bar: null, hints: xr ? ['lewa gałka: lot · prawa: wysokość / obrót', 'chwyt: szybciej · A/X: śledzenie · Y/B: menu'] : ['WASD lot · Spacja/C góra/dół · Shift szybciej', 'G śledzenie · M zwolnij · O menu'] };
  } else if (v === 'hero') {
    const a = ais[0], d = a ? Math.round(camPos().distanceTo(a.head())) : 0;
    s = { title: 'SUPERBOHATER', right: heroIn.turbo && hero.speed > 60 ? `TURBO ${Math.round(hero.speed * 3.6)} km/h` : `${Math.round(hero.speed * 3.6)} km/h`,
      lines: [[a ? `${a.label}: ${a.alive ? Math.round(a.hp) : 'K.O.'} · ${d} m` + (a.engaged ? ' · walczy z Tobą' : ' · niszczy miasto') : '—', '#ffd8a0'],
        [hero.koT > 0 ? 'Nokaut…' : `Ty: ${Math.round(hero.hp)} · ostatni cios: ${stats.lastE}`, hero.hp < 30 ? '#ff7a6a' : '#9fe8b0'], [`Zniszczenia ${(st.pct * 100).toFixed(1)}% · ${victims}`]],
      bar: { v: hero.laserCool > 0 ? 1 - hero.laserCool / 2.5 : hero.laser, color: hero.laserCool > 0 ? '#ff7a5a' : '#ff4a3a', label: hero.laserCool > 0 ? 'Laser: oczy stygną…' : 'Laser z oczu (prawy spust / PPM, F)' },
      hints: xr ? ['lewa gałka: lot · lewy spust: turbo · A/X: zryw', 'chwyt: łap i rzucaj · bij pięściami · Y/B: menu'] : ['WASD lot · Spacja/C góra/dół · Shift turbo · Q zryw', 'LPM cios · PPM/F laser · E chwyć/rzuć · O menu'] };
  } else {
    let d = 1e9; for (const g of [...ais.filter((a) => a.active).map((a) => a.pos()), ...(robot.active ? [robot.root.position] : [])]) d = Math.min(d, Math.hypot(g.x - camPos().x, g.z - camPos().z));
    d = d < 1e8 ? Math.round(d) : 0;
    s = { title: 'MIESZKANIEC', right: state.deaths ? `zginąłeś ${state.deaths}×` : '',
      lines: [[state.rdead ? 'Nie żyjesz…' : `Przetrwałeś: ${fmtT(state.aliveT)}` + (state.best ? ` (rekord ${fmtT(Math.max(state.best, state.aliveT))})` : ''), state.rdead ? '#ff7a6a' : '#e0ecf4'],
        [`${robot.active ? 'Najbliższy olbrzym' : 'Potwór'}: ${d} m`, d < 150 ? '#ff7a6a' : d < 350 ? '#ffd08a' : '#9fe8b0'], [`${victims} · zniszczenia ${(st.pct * 100).toFixed(1)}%`]],
      bar: { v: state.rhp / 100, color: state.rhp < 35 ? '#ff5a4a' : '#7ad88a', label: 'Zdrowie' },
      hints: xr ? ['lewa gałka: chód · chwyt: bieg · prawa: obrót', 'Y/B: menu'] : ['WASD chód · Shift bieg · mysz: rozglądanie', 'M zwolnij · O menu'] };
  }
  wrist.draw(s);
  const dm = document.getElementById('msg'); dm.textContent = state.msgT > 0 && state.started ? state.msg : '';
  banner.mesh.visible = xr; banner.draw(state.msgT > 0 ? state.msg : '');
  menu.draw({ mode, miasto: MIASTA[miasto].name, view: v, size: SIZES[sizeI].name, slow: state.slow, robot: robot.active && robot.foe === PLAYER_F, rival: rivalOn(), follow: state.follow, modele: przyciskModeli(lod) });
}
function updateMenuHover() {
  const r = hands.find((h) => h.hand === 'right' && h.source);
  for (const h of hands) h.ray.visible = menu.mesh.visible && h === r;
  if (!menu.mesh.visible || !r) { menu.hover = -1; return; }
  const rc = new THREE.Raycaster(r.c.getWorldPosition(V()), V().set(0, 0, -1).applyQuaternion(r.c.getWorldQuaternion(new THREE.Quaternion())));
  menu.mesh.updateWorldMatrix(true, false);
  const hit = rc.intersectObject(menu.mesh, false)[0];
  menu.hover = hit ? menu.hit(hit.uv.x * menu.canvas.width, (1 - hit.uv.y) * menu.canvas.height) : -1;
}
// środek akcji dla śledzącej kamery
function actionCenter() {
  const a = ais[0]; if (!a || !a.active) return null;
  const p = a.pos().clone();
  if (robot.active) p.lerp(robot.root.position, 0.5);
  return p;
}
let tailDir = 1;
function step(dtReal) {
  const xr = renderer.xr.isPresenting, v = view();
  const dt = dtReal * (state.slow ? 0.3 : 1);
  state.t += dt;
  walkSpeed = 0;
  const live = state.started || xr;
  if (xr) pollXR(dtReal); else updateDesktop(dtReal);
  const hp = camPos();
  if (v === 'kaiju') rig.position.y += (city.terrainAt(hp.x, hp.z) * 0.6 - rig.position.y) * Math.min(1, dtReal * 3);
  else if (v === 'human') rig.position.y += (city.podloga(hp.x, hp.z) - rig.position.y) * Math.min(1, dtReal * 8);
  else if (v === 'hero') { /* lot bohatera: heroTick */ }
  else if (state.follow && live) {
    const c = actionCenter();
    if (c && state.followPrev) { rig.position.x += c.x - state.followPrev.x; rig.position.z += c.z - state.followPrev.z; }
    state.followPrev = c;
  } else state.followPrev = null;
  rig.updateMatrixWorld(true);
  updateHands(dtReal, xr);
  heroTick(dtReal);
  if (v === 'kaiju') {
    const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'), dy = wrap(e.y - bodyYaw);
    if (Math.abs(dy) > 0.6) bodyYaw += dy - Math.sign(dy) * 0.6;
    bodyYaw += wrap(e.y - bodyYaw) * Math.min(1, dtReal * 0.9);
    if (tailSwing > 0) { tailSwing = Math.max(0, tailSwing - dtReal * 1.4); if (tailSwing === 0) tailDir = -tailDir; }
    kaiju.swing = Math.sin((1 - tailSwing) * Math.PI) * 1.5 * tailDir * (tailSwing > 0 ? 1 : 0);
    const bodyScale = xr ? Math.max(0.6, Math.min(1.2, camera.position.y / EYE)) : 1;
    kaiju.update(dtReal, camera.position, bodyYaw, walkSpeed, [handOf(-1).local, handOf(1).local], S, bodyScale);     // lewa dłoń do lewego barku, prawa do prawego
    if (!menu.mesh.visible) collisions(dtReal);
    updateBreath(dtReal);
    state.roarCool = Math.max(0, state.roarCool - dtReal);
  }
  if (live) {
    for (const a of ais) { a.update(dt); aiWorld(a, dt); }
    robotUpdate(dt);
    separate();
    playerFightTick(dt);
    residentTick(dtReal);
    const thr = threats();
    const panic = people.update(dt, thr, hp);
    traffic.stopAt = v === 'human' ? camPos() : null;
    traffic.update(dt, thr, hp);
    debrisHazards();
    if (v !== 'kaiju') audio.loop('crowd', 'crowd', Math.min(0.55, panic * 0.04), 1);
    state.burnT -= dt; if (state.burnT <= 0) { state.burnT = 0.5; burnBuildings(); for (const e of fire.em) people.killSphere(e, 2 + e.str); }
  }
  people.render();
  const fd = fire.update(dt, hp);
  audio.loop('fire', 'fire', Math.max(0, 1 - fd / (v === 'kaiju' ? 2 * S : 70)) * 0.5, 1);
  state.hurt = Math.max(0, state.hurt - dtReal * 0.8);
  const kaijuLow = v === 'kaiju' && ((robot.active && robot.foe === PLAYER_F) || rivalOn()) && state.php < 30;
  vignette.material.opacity = Math.min(0.9, state.hurt + (kaijuLow || (v === 'human' && state.rhp < 35) || (v === 'hero' && hero.hp < 30) ? 0.25 + 0.1 * Math.sin(state.t * 6) : 0));
  blackout.material.opacity = state.rdead > 0 ? Math.min(0.85, (4.5 - state.rdead) * 0.8) : v === 'hero' && hero.koT > 0 ? Math.min(0.55, hero.koT * 0.2) : 0;
  clusters.update(dt);
  frags.update(dt); cars.update(dt); dust.update(dt);
  city.update(dt, onDetach, hp); if (city.wlasne && city.wlasne.update) city.wlasne.update(dt, v === 'kaiju' ? null : hp, hp, camera.getWorldDirection(_kier));
  frags.render(); cars.render();
  for (const [k, t] of cool) if (t < state.t - 1) cool.delete(k);
  if (state.msgT > 0) state.msgT -= dtReal;
  if (state.shake > 0) { state.shake = Math.max(0, state.shake - dtReal * 1.5); if (!xr) { camera.rotation.z = (Math.random() - 0.5) * state.shake * 0.03; camera.rotation.x += (Math.random() - 0.5) * state.shake * 0.02; } }
  sky.position.copy(hp);
  updateMenuHover();
  updateHud(xr);
}
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  step(dt);
  lod.update(renderer, camera);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
rozgrzej(renderer, scene, camera);
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });

// ---------- menu HTML (komputer) i menu główne ----------
function buildDomMenu() {
  const m = document.getElementById('menu'); if (!m) return;
  const v = view();
  const b = (act, label, cls = '') => `<button data-act="${act}" class="${cls}">${label}</button>`;
  m.innerHTML = `<h2>${MODES[mode].name}</h2><div class="grid">${MODE_KEYS.map((k) => b('mode:' + k, MODES[k].short, k === mode ? 'cur' : 'alt')).join('')}</div>`
    + `<div class="grid g2">${MIASTO_KEYS.map((k) => b('miasto:' + k, MIASTA[k].name, k === miasto ? 'cur' : 'alt')).join('')}</div>`
    + b('reset', 'Odbuduj miasto (Enter)') + b('size', `Rozmiar potwora: ${SIZES[sizeI].name}`) + b('slow', state.slow ? 'Zwolnione tempo: wł. (M)' : 'Zwolnione tempo: wył. (M)')
    + (v === 'kaiju' ? b('fight', robot.active && robot.foe === PLAYER_F ? 'Robot: zakończ walkę (B)' : 'Walka z robotem (B)') + b('rival', rivalOn() ? 'Rywal: zakończ walkę (N)' : 'Walka z rywalem (N)') : '')
    + (v === 'drone' ? b('follow', state.follow ? 'Śledzenie akcji: wł. (G)' : 'Śledzenie akcji: wył. (G)') : '')
    + b('menu', '☰ Menu główne', 'warn') + b('close', 'Zamknij (O)', 'alt');
  m.querySelectorAll('[data-act]').forEach((el) => { el.onclick = () => { const act = el.dataset.act; menuAction(act); if (act !== 'size' && act !== 'slow' && act !== 'follow') m.style.display = 'none'; else buildDomMenu(); if (act !== 'menu' && !renderer.xr.isPresenting) renderer.domElement.requestPointerLock?.(); }; });
}
function markModeCards() {
  document.querySelectorAll('#modes [data-mode]').forEach((el) => el.classList.toggle('cur', el.dataset.mode === mode));
  document.querySelectorAll('#miasta [data-miasto]').forEach((el) => el.classList.toggle('cur', el.dataset.miasto === miasto));
  const d = document.getElementById('mode-desc'); if (d) d.textContent = MODES[mode].desc;
}
function begin() {
  audio.resume(); state.started = true; state.played = true;
  document.getElementById('panel').style.display = 'none'; document.getElementById('hud').style.display = '';
  if (state.intro) { msg(state.intro[0], state.intro[1] + 1); state.intro = null; }
}
async function startXR() {
  try {
    audio.resume();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    session.addEventListener('end', () => { document.body.classList.remove('in-xr'); camera.position.set(0, EYE, 0); });
    await renderer.xr.setSession(session);
    document.body.classList.add('in-xr');
    noCull(scene); noCull(wrist.mesh);
    begin();
  } catch (err) { console.error(err); alert('Nie udało się uruchomić VR: ' + err.message); }
}
document.getElementById('hud').style.display = 'none';
(async () => {
  const b = document.getElementById('btn-vr'), note = document.getElementById('xr-note');
  b.onclick = startXR;
  document.getElementById('btn-start').onclick = () => { begin(); renderer.domElement.requestPointerLock?.(); };
  // wybór trybu w menu głównym: świeża strona — przełączenie na miejscu; po grze — przeładowanie (czysta pamięć)
  document.querySelectorAll('#modes [data-mode]').forEach((el) => {
    el.onclick = () => { const m = el.dataset.mode; if (state.played) location.href = location.pathname + '?mode=' + m + (miasto === 'metropolia' ? '' : '&miasto=' + miasto); else if (m !== mode) setMode(m); };
  });
  document.querySelectorAll('#miasta [data-miasto]').forEach((el) => {
    el.onclick = () => { const k = el.dataset.miasto; if (state.played) location.href = location.pathname + '?mode=' + mode + (k === 'metropolia' ? '' : '&miasto=' + k); else zmienMiasto(k); };
  });
  buildDomMenu(); markModeCards();
  if (!navigator.xr) { note.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — gra na komputerze.' : 'WebXR wymaga HTTPS.'; b.disabled = true; return; }
  const vr = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  b.disabled = !vr; if (!vr) note.textContent = 'Brak gogli VR — gra na komputerze (mysz + klawiatura).';
})();

// start
rig.scale.setScalar(S);
setMode(mode);
// WebXR liczy wspólny frustum obu oczu z pozycji oczu w świecie: przy rig-u przeskalowanym do rozmiaru potwora
// jego bliska płaszczyzna wypada kilka metrów (gracza) przed oczami i odcinała własne ciało, dłonie i menu.
// Obiekty sceny nie są więc odrzucane frustumem (to i tak głównie wielkie siatki instancji).
function noCull(o) { o.traverse((x) => { if (!x.userData.tnij) x.frustumCulled = false; }); }
noCull(scene); noCull(wrist.mesh);
for (const a of Object.values(AIS)) noCull(a.rig);

window.__gz = { onDetach, zmienMiasto, lod, renderer, menu, hero, heroIn, HERO_F, traffic, heroGrab, heroThrow, robot, startFight, stopFight, startRival, stopRival, getAI, get ais() { return ais; }, setMode, get mode() { return mode; }, get VS() { return VS; }, people, fire, PLAYER_F, ROBOT_F, aiF, city, frags, cars, dust, clusters, kaiju, rig, camera, scene, THREE, hands, look, keys, punch, state, stats, step, roar, resetCity, hitCity, stomp, grab, release, setSize, begin, get S() { return S; } };
