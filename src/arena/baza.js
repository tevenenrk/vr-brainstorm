import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { CanvasPanel } from '../hud.js';
import { TrenchAudio } from '../trench/audio.js';
import { nowyLod } from '../modele.js';
import { rozgrzej } from '../usprawnienia.js';
import { wczytajSwiat } from './swiat.js';
import { dopasuj } from '../lod.js';

// Wspólny silnik trybów na mapach z klocków („Strzelanka”, „Walka”): scena, światło postaci, poruszanie się gracza (VR i komputer),
// kontrolery, panele na ekranie i w goglach, menu, wejście do VR. Zasady gry są w strzelanka.js i walka.js.
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), OY = V(0, 1, 0);
export const OKO = 1.62, OKO_K = 1.02;

export class Silnik {
  constructor({ klucz, budzet = 170000, ekspozycja = 0.62 }) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(innerWidth, innerHeight); r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor'); r.xr.setFoveation(1); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = ekspozycja; document.getElementById('app').appendChild(r.domElement);
    this.scena = new THREE.Scene(); const k = this.kamera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.03, 420); k.rotation.order = 'YXZ'; this.rig = new THREE.Group(); this.rig.add(k); this.scena.add(this.rig);
    this.niebo = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 2); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scena.add(this.niebo, this.sun, this.sun.target);
    this.audio = new TrenchAudio(k, this.scena); this.lod = nowyLod(klucz, { budzet });
    // gracz: p — stopy, oko — wysokość oczu nad stopami
    this.P = { p: V(), wy: 0, vy: 0, grunt: true, kuc: 0, chceKuc: false, v: V(), zyje: true, hp: 100, oko: V(), patrz: V(0, 0, -1), yaw: 0, glowaY: OKO, bieg: false, gracz: true };
    this.wzrok = { yaw: 0, pitch: 0, dy: 0, dp: 0 }; this.klaw = new Set(); this.mysz = [false, false, false]; this.czulosc = 1; this.xr = false; this.pauza = false; this.czas = 0; this.podniesienie = 0; this.predkosc = { idz: 3.1, bieg: 5.6 }; this.mozeRuszac = () => this.P.zyje; this.on = {}; this.wstrzas = 0;
    this._rece(); this._panele(); this._wejscie(); addEventListener('resize', () => { k.aspect = innerWidth / innerHeight; k.updateProjectionMatrix(); r.setSize(innerWidth, innerHeight); });
  }
  // ---------- mapa ----------
  async mapa(id) {
    const n = this.nrMapy = (this.nrMapy || 0) + 1, s = await wczytajSwiat(id, this.renderer, this.scena); if (n !== this.nrMapy) { s.usun(); return null; }
    this.swiat?.usun(); this.swiat = s; this.teren = s.teren; this.modeleMapy = {}; for (const m of s.B.modele) { const w = (this._auta ??= {})[m.nazwa] ??= this.lod.warstwa({ model: m.nazwa, rodzic: this.scena, dopasuj: dopasuj(1), cien: false, maxPelnych: 0, maxBlisko: 2, prog: [900, 260, 60], kolor: (K, i, C, k) => { C[k] = K[i]; C[k + 1] = K[i + 1]; C[k + 2] = K[i + 2]; } }); (this.modeleMapy[m.nazwa] ??= { w, L: [] }).L.push({ M: new THREE.Matrix4().compose(V(m.x, m.y, m.z), new THREE.Quaternion().setFromAxisAngle(OY, m.kat), V(1, 1, 1)), s: s.swiatlo(m.x, 1.2, m.z).slice() }); }
    this.kolSl = new THREE.Color(...(s.M.slonce?.kol || [0.6, 0.7, 1])); this.mocSl = s.M.slonce?.moc || 0; rozgrzej(this.renderer, this.scena, this.kamera); return s;
  }
  // jasność rzeczy w punkcie względem świateł sceny (te świecą jak w miejscu gracza): mnożniki r, g, b
  // jasność dymu i pyłu według światła wokół gracza
  dym() { const g = this.swG || [0.5, 0.5, 0.5, 0], j = klam(0.38 + 0.6 * ((g[0] + g[1] + g[2]) / 3 + this.mocSl * g[3] * 0.5), 0.4, 1.05), o = this._dym ??= { niebo: 1, slonce: 1 }; o.niebo = o.slonce = j; return o; }
  swiatloWzgl(x, y, z, out) { const s = this.swiat.swiatlo(x, y, z, this._sw ??= [0, 0, 0, 0]), g = this.swG || [1, 1, 1, 0], m = this.mocSl * 0.42; for (let k = 0; k < 3; k++) { const c = k === 0 ? this.kolSl.r : k === 1 ? this.kolSl.g : this.kolSl.b; out[k] = klam((s[k] + s[3] * c * m) / Math.max(0.02, g[k] + g[3] * c * m), 0.04, 9); } return out; }
  // ---------- ręce ----------
  _rece() {
    const f = new XRControllerModelFactory(), ray = new THREE.BufferGeometry().setFromPoints([V(), V(0, 0, -1)]), R = this.renderer;
    this.rece = [0, 1].map((i) => {
      const c = R.xr.getController(i), g = R.xr.getControllerGrip(i), model = f.createControllerModel(g); g.add(model); this.rig.add(c, g); const l = new THREE.Line(ray, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, toneMapped: false })); l.scale.z = 2; l.visible = false; c.add(l);
      const h = { i, c, g, l, model, strona: null, zr: null, spust: false, chwyt: false, prev: [], p: V(), q: new THREE.Quaternion(), qg: new THREE.Quaternion(), v: V(), ost: V(), hist: [] };
      c.addEventListener('connected', (e) => { h.zr = e.data; h.strona = e.data.handedness; this._przypnij(); }); c.addEventListener('disconnected', () => { h.zr = null; if (h.spust) { h.spust = false; if (h.blok) h.blok = false; else this.on.spust?.(h, false); } if (h.chwyt) { h.chwyt = false; this.on.chwyt?.(h, false); } });
      c.addEventListener('selectstart', () => { this.audio.resume(); if (this.menu.mesh.visible) { if (this.menu.wsk >= 0 && h === this.menu.reka) this.akcja(this.menu.L[this.menu.wsk].act); h.blok = true; return; } h.spust = true; this.on.spust?.(h, true); });
      c.addEventListener('selectend', () => { h.spust = false; if (h.blok) h.blok = false; else this.on.spust?.(h, false); });
      c.addEventListener('squeezestart', () => { h.chwyt = true; this.on.chwyt?.(h, true); }); c.addEventListener('squeezeend', () => { h.chwyt = false; this.on.chwyt?.(h, false); });
      return h;
    });
  }
  reka(s) { return this.rece.find((h) => h.strona === s && h.zr); }
  drgnij(h, m, ms) { h?.zr?.gamepad?.hapticActuators?.[0]?.pulse?.(m, ms); }
  // ---------- panele: w VR siatki przed oczami / na nadgarstku, na komputerze te same obrazki na stronie ----------
  panel(nazwa, w, h, szer, { css, poz, reka = false, tlo = true } = {}) {
    const p = new CanvasPanel(w, h, szer); p.nazwa = nazwa; p.mesh.material.toneMapped = false; p.mesh.material.fog = false; p.mesh.material.transparent = true; p.mesh.renderOrder = 9800; p.mesh.material.depthTest = reka; p.mesh.material.depthWrite = false; p.naReke = reka; p.poz = poz; p.klucz = null; p.wid = true; p.tlo = tlo;
    p.canvas.style.cssText = `position:fixed;pointer-events:none;${css}`; p.canvas.className = 'hud-panel'; p.canvas.id = 'hud-' + nazwa; document.body.appendChild(p.canvas); if (!reka) { p.mesh.position.set(...poz); p.mesh.lookAt(0, poz[1] * 0.2, 0); this.kamera.add(p.mesh); } p.mesh.visible = false; this.P_.push(p);
    // rysuje tylko, gdy zmieniła się treść
    p.pokaz = (klucz, rys) => { if (klucz === p.klucz) return; p.klucz = klucz; p.ctx.clearRect(0, 0, w, h); if (klucz !== '') rys(p.ctx, w, h); p.tex.needsUpdate = true; }; return p;
  }
  _przypnij() { const h = this.rece.find((x) => x.strona === (this.lewa ? 'right' : 'left')); if (h) this.P_.filter((p) => p.naReke).forEach((p) => { h.g.add(p.mesh); const z = this.lewa ? 1 : -1; p.mesh.position.set(p.poz[0] + z * (0.045 + p.mesh.geometry.parameters.width / 2), p.poz[1] + 0.03, p.poz[2]); p.mesh.rotation.set(-1.0, 0, 0); }); }
  _panele() {
    this.P_ = []; const kam = this.kamera;
    this.pMsg = this.panel('msg', 1024, 150, 1.0, { css: 'left:50%;top:21%;transform:translateX(-50%);width:min(760px,80vw)', poz: [0, 0.2, -1.5], tlo: false });
    // znacznik trafienia, czerwona mgiełka, kierunek obrażeń, zaciemnienie
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); this.znT = new THREE.CanvasTexture(cv); const nad = (geo, o, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...o })); m.renderOrder = z; m.visible = false; kam.add(m); return m; };
    this.znak = nad(new THREE.PlaneGeometry(0.075, 0.075), { map: this.znT }, 9900); this.znak.position.z = -1.4; this.znakT = 0; this.znakRys = (kol) => { c.clearRect(0, 0, 64, 64); c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.6)'; for (const q of [0, 1]) { c.beginPath(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(32 + x * 9, 32 + y * 9); c.lineTo(32 + x * 24, 32 + y * 24); } c.stroke(); c.strokeStyle = kol; c.lineWidth = 3; void q; } this.znT.needsUpdate = true; };
    const win = document.createElement('canvas'); win.width = win.height = 128; const w = win.getContext('2d'), gr = w.createRadialGradient(64, 64, 26, 64, 64, 64); gr.addColorStop(0, 'rgba(190,10,0,0)'); gr.addColorStop(0.55, 'rgba(170,8,0,.28)'); gr.addColorStop(1, 'rgba(120,0,0,.95)'); w.fillStyle = gr; w.fillRect(0, 0, 128, 128);
    this.winieta = nad(new THREE.PlaneGeometry(4.2, 3.2), { map: new THREE.CanvasTexture(win), opacity: 0 }, 9700); this.winieta.position.z = -0.8; this.ciemno = nad(new THREE.SphereGeometry(0.2, 12, 8), { color: 0x050507, side: THREE.BackSide, opacity: 0 }, 9750);
    const luk = new THREE.RingGeometry(0.2, 0.235, 20, 1, Math.PI / 2 - 0.35, 0.7); this.luki = Array.from({ length: 4 }, () => { const m = nad(luk, { color: 0xff3020, opacity: 0 }, 9890); m.position.z = -1; m.userData = { t: 0, z: V() }; return m; }); this.lk = 0; this.bol = 0; this.czern = 0;
    // menu w goglach
    const M = this.menu = new CanvasPanel(640, 760, 0.72); M.mesh.material.toneMapped = false; M.mesh.material.fog = false; M.mesh.material.depthTest = false; M.mesh.renderOrder = 9950; M.mesh.visible = false; this.scena.add(M.mesh); M.L = []; M.wsk = -1; this.tytul = 'Menu';
  }
  komunikat(t, kol = '#ffe8b0', dl = 2.6, duzy = false) { this.msgT = dl; this.pMsg.pokaz(t + kol, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${duzy ? 74 : 50}px system-ui, sans-serif`; c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = 'rgba(10,10,14,.75)'; c.strokeText(t, w / 2, h / 2, w - 30); c.fillStyle = kol; c.fillText(t, w / 2, h / 2, w - 30); }); }
  trafienie(rodzaj) { this.znakRys(rodzaj === 'zabity' ? '#ff4030' : rodzaj === 'glowa' ? '#ffd040' : '#ffffff'); this.znakT = rodzaj === 'zabity' ? 0.32 : 0.14; this.audio.ui(rodzaj === 'zabity' ? 'hitkill' : 'hitmark', rodzaj === 'zabity' ? 0.9 : 0.6); }
  boli(ile, skad) { this.bol = Math.min(1, this.bol + 0.25 + ile / 70); if (skad) { const m = this.luki[this.lk = (this.lk + 1) % this.luki.length]; m.userData.t = 1.1; m.userData.z.copy(skad); } for (const h of this.rece) this.drgnij(h, 0.8, 90); if (this.dotyk) navigator.vibrate?.(45); this.audio.ui('hurt', 0.55); }
  // ---------- menu ----------
  pokazMenu(v = !this.menu.mesh.visible) {
    const M = this.menu; if (!this.xr) { const m = document.getElementById('menu'); m.style.display = v ? 'block' : 'none'; if (v) document.exitPointerLock?.(); this.pauza = v; return; }
    M.mesh.visible = v; this.pauza = v; if (v) { const f = _a.set(0, 0, -1).applyQuaternion(this.kamera.getWorldQuaternion(_q)).setY(0).normalize(); M.mesh.position.copy(this.kamera.getWorldPosition(_b)).addScaledVector(f, 1.15); M.mesh.position.y -= 0.08; M.mesh.lookAt(_b.x, M.mesh.position.y, _b.z); this.rysujMenu(); }
  }
  rysujMenu() { const M = this.menu, L = M.L = this.pozycjeMenu?.() || [], c = M.ctx, W = 640, h = Math.min(74, 660 / L.length); M.background('rgba(255,220,150,.5)'); c.fillStyle = '#ffe8b0'; c.font = 'bold 40px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.tytul, W / 2, 48); L.forEach((b, i) => { const y = b.y = 88 + i * h; b.h = h - 8; c.fillStyle = i === M.wsk ? '#f0c860' : b.act.startsWith('=') ? '#4a5a48' : '#cbb98a'; M.roundRect(40, y, W - 80, h - 8, 12); c.fill(); c.fillStyle = i === M.wsk ? '#201808' : b.act.startsWith('=') ? '#f4f0dc' : '#22180a'; c.font = `600 ${Math.min(30, h * 0.42)}px system-ui`; c.fillText(b.txt, W / 2, y + (h - 8) / 2 + 1, W - 110); }); M.tex.needsUpdate = true; }
  _wskaznik() {
    const M = this.menu, h = M.reka = this.reka(this.lewa ? 'left' : 'right') || this.rece.find((x) => x.zr); for (const x of this.rece) x.l.visible = M.mesh.visible && x === h; if (!M.mesh.visible || !h) return; const rc = this._rc ??= new THREE.Raycaster(); rc.set(h.p, _a.set(0, 0, -1).applyQuaternion(h.q)); const t = rc.intersectObject(M.mesh, false)[0]; let w = -1; if (t) { const x = t.uv.x * 640, y = (1 - t.uv.y) * 760; w = M.L.findIndex((b) => x > 40 && x < 600 && y > b.y && y < b.y + b.h); } if (w !== M.wsk) { M.wsk = w; if (w >= 0) this.drgnij(h, 0.15, 12); this.rysujMenu(); }
  }
  akcja(a) { this.audio.resume(); if (a === 'menu') { window.doMenu?.(); return; } this.on.akcja?.(a.replace(/^=/, '')); if (this.menu.mesh.visible) this.rysujMenu(); }
  // ---------- komputer ----------
  _wejscie() {
    const el = this.renderer.domElement, W = this.wzrok;
    el.addEventListener('click', () => { this.audio.resume(); if (!this.xr && !this.dotyk && document.pointerLockElement !== el && !this.bezMyszy?.()) el.requestPointerLock?.()?.catch?.(() => {}); }); const zl = () => document.pointerLockElement === el || this.testMysz;
    document.addEventListener('mousemove', (e) => { if (!zl()) return; const k = 0.0021 * this.czulosc * this.kamera.fov / 74; const mx = klam(e.movementX, -400, 400), my = klam(e.movementY, -400, 400); W.yaw -= mx * k; W.pitch = klam(W.pitch - my * k, -1.45, 1.45); W.dy += mx * k; W.dp += my * k; });
    el.addEventListener('mousedown', (e) => { if (!zl()) return; this.mysz[e.button] = true; this.on.mysz?.(e.button, true); }); addEventListener('mouseup', (e) => { if (this.mysz[e.button]) { this.mysz[e.button] = false; this.on.mysz?.(e.button, false); } }); el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', (e) => { if (zl()) this.on.kolko?.(Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', (e) => { if (e.ctrlKey && !/Control/.test(e.code) || e.metaKey) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.klaw.add(e.code); this.audio.resume(); if (e.code === 'KeyO' || e.code === 'Escape') { this.pokazMenu(document.getElementById('menu').style.display !== 'block'); return; } if (e.code === 'Space') this.skocz(); if (e.code === 'KeyC') this.P.chceKuc = !this.P.chceKuc; this.on.klawisz?.(e.code); });
    addEventListener('keyup', (e) => this.klaw.delete(e.code)); addEventListener('blur', () => { this.klaw.clear(); for (let b = 0; b < this.mysz.length; b++) if (this.mysz[b]) { this.mysz[b] = false; this.on.mysz?.(b, false); } });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !this.xr && this.graTrwa?.() && document.getElementById('menu').style.display !== 'block') this.pokazMenu(true); });
  }
  skocz() { const P = this.P; if (!P.zyje || !P.grunt || this.pauza) return; if (P.chceKuc) { P.chceKuc = false; return; } P.vy = 4.7; P.grunt = false; this.on.skok?.(); }
  // ustawia gracza stopami w punkcie, twarzą w kierunku yaw
  postaw(p, yaw) { const P = this.P; P.p.copy(p); P.wy = p.y; P.vy = 0; P.grunt = true; P.chceKuc = false; this.wzrok.yaw = yaw; this.wzrok.pitch = 0; if (this.xr) { const h = this.kamera; h.updateWorldMatrix(true, false); const f = _a.set(0, 0, -1).applyQuaternion(h.getWorldQuaternion(_q)); this.rig.rotation.y += wrap(yaw - Math.atan2(-f.x, -f.z)); this.rig.updateMatrixWorld(true); const g = h.getWorldPosition(_a); this.rig.position.x += p.x - g.x; this.rig.position.z += p.z - g.z; } this.rig.position.y = p.y; }
  obroc(a) { const h = this.kamera.getWorldPosition(_a).clone(); this.rig.rotation.y += a; this.rig.updateMatrixWorld(true); const g = this.kamera.getWorldPosition(_a); this.rig.position.x += h.x - g.x; this.rig.position.z += h.z - g.z; }
  // ---------- co klatkę ----------
  ruch(dt) {
    const P = this.P, T = this.teren, xr = this.xr = this.renderer.xr.isPresenting; let mx = 0, mz = 0, bieg = false; if (!T) return;
    if (xr) {
      this.kamera.updateWorldMatrix(true, false); const f = _a.set(0, 0, -1).applyQuaternion(this.kamera.getWorldQuaternion(_q)); P.yaw = Math.atan2(-f.x, -f.z);
      for (const h of this.rece) {
        const gp = h.zr?.gamepad; if (!gp) continue; const pr = gp.buttons.map((b) => b.pressed), nac = (i) => pr[i] && !h.prev[i], ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
        if ((h.strona === 'left') !== !!this.lewa) { const m = Math.hypot(ax, ay); if (m > 0.15) { mx = ax; mz = ay; } if (nac(3)) this.biegVR = !this.biegVR; if (m < 0.4 || ay > -0.2) this.biegVR = false; bieg = !!this.biegVR; }
        else { if (this.plynnyObrot) { if (Math.abs(ax) > 0.2) this.obroc(-ax * 2.4 * dt); } else { if (Math.abs(ax) > 0.7 && !h.pstryk) { h.pstryk = true; this.obroc(ax > 0 ? -Math.PI / 6 : Math.PI / 6); } if (Math.abs(ax) < 0.35) h.pstryk = false; } if (Math.abs(ay) > 0.75 && !h.gd && Math.abs(ax) < 0.6) { h.gd = true; if (ay < 0) this.skocz(); else P.chceKuc = !P.chceKuc; } if (Math.abs(ay) < 0.4) h.gd = false; }
        for (const i of [4, 5, 3]) if (nac(i)) this.on.przycisk?.(h, i); h.prev = pr;
      }
    } else { const K = this.klaw; mx = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0); mz = (K.has('KeyS') ? 1 : 0) - (K.has('KeyW') ? 1 : 0); const D = this.dotyk; if (D) { mx += D.x; mz += D.z; } const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } bieg = K.has('ShiftLeft') && mz < 0 || !!D?.bieg; P.yaw = this.wzrok.yaw; }
    if (!this.mozeRuszac() || this.pauza) mx = mz = 0; if (bieg && P.chceKuc) P.chceKuc = false; P.bieg = bieg && Math.hypot(mx, mz) > 0.4; const sp = (P.bieg ? this.predkosc.bieg : this.predkosc.idz) * (P.kuc > 0.5 ? 0.5 : 1) * (this.mnoznikRuchu ?? 1), cs = Math.cos(P.yaw), sn = Math.sin(P.yaw), wx = (mx * cs + mz * sn) * sp, wz = (-mx * sn + mz * cs) * sp, ac = Math.min(1, dt * (P.grunt ? 12 : 3)); P.v.x += (wx - P.v.x) * ac; P.v.z += (wz - P.v.z) * ac;
    let fx = 0, fz = 0; if (xr) { const g = this.kamera.getWorldPosition(_a); fx = g.x - P.p.x; fz = g.z - P.p.z; if (Math.hypot(fx, fz) > 1.5) { fx = fz = 0; } }
    const x0 = P.p.x, z0 = P.p.z, wysC = Math.max(0.9, P.glowaY + 0.1); if (T.rusz(P.p, P.v.x * dt + fx, P.v.z * dt + fz, 0.27, wysC)) { if (dt > 0) { P.v.x = P.v.x * 0.5 + (P.p.x - x0 - fx) / dt * 0.5; P.v.z = P.v.z * 0.5 + (P.p.z - z0 - fz) / dt * 0.5; } }
    // podłoga, schody, skok, spadanie
    const pod = T.podloga(P.p.x, P.p.y, P.p.z, 0.18); if (P.grunt) { if (pod > P.p.y - 0.45) P.p.y = pod; else { P.grunt = false; P.vy = 0; } } if (!P.grunt) { P.vy -= 12.5 * dt; P.p.y += P.vy * dt; if (P.vy > 0 && T.sufit(P.p.x, P.p.y + 1, P.p.z) < P.p.y + P.glowaY + 0.16) P.vy = 0; const d = T.podloga(P.p.x, P.p.y - P.vy * dt, P.p.z, 0.18, 0.05); if (P.p.y <= d && P.vy <= 0) { this.on.ladowanie?.(-P.vy); P.p.y = d; P.grunt = true; P.vy = 0; } if (P.p.y < -8) P.p.y = 0; }
    P.wy += (P.p.y - P.wy) * Math.min(1, dt * (P.grunt ? 14 : 40)); if (P.chceKuc === false && P.kuc > 0.3 && T.sufit(P.p.x, P.p.y + 0.9, P.p.z, 0.2) < P.p.y + 1.7) P.kucMusi = true; else P.kucMusi = false; P.kuc += ((P.chceKuc || P.kucMusi ? 1 : 0) - P.kuc) * Math.min(1, dt * 9);
    if (xr) { const g = this.kamera.getWorldPosition(_a); this.rig.position.x += P.p.x - g.x + (g.x - P.p.x === 0 ? 0 : 0); this.rig.position.z += P.p.z - g.z; this.rig.position.y = P.wy + this.podniesienie - P.kuc * (OKO - OKO_K); }
    else { this.rig.rotation.y = 0; this.rig.position.set(P.p.x, P.wy, P.p.z); const sh = Math.hypot(P.v.x, P.v.z); P.krok = (P.krok || 0) + sh * dt; const b = P.grunt ? Math.min(1, sh / 4) : 0; this.kamera.position.set(Math.cos(P.krok * 2.1) * 0.012 * b, OKO + (OKO_K - OKO) * P.kuc + Math.abs(Math.sin(P.krok * 2.1)) * 0.03 * b - 0.015 * b, 0); this.kamera.rotation.set(this.wzrok.pitch, this.wzrok.yaw, this.wstrzas > 0 ? (Math.random() - 0.5) * this.wstrzas * 0.05 : 0); }
    if (P.zyje && P.grunt) { P.droga = (P.droga || 0) + Math.hypot(P.v.x, P.v.z) * dt; if (P.droga > (P.bieg ? 2.3 : 1.7)) { P.droga = 0; this.on.krok?.(P.bieg); } }
    this.rig.updateMatrixWorld(true); this.kamera.getWorldPosition(P.oko); _q.setFromRotationMatrix(this.kamera.matrixWorld); P.patrz.set(0, 0, -1).applyQuaternion(_q); P.glowaY = P.oko.y - P.wy; this.wstrzas = Math.max(0, this.wstrzas - dt);
    for (const h of this.rece) { h.g.getWorldPosition(h.p); h.c.getWorldQuaternion(h.q); h.g.getWorldQuaternion(h.qg); h.v.lerp(_a.copy(h.p).sub(h.ost).divideScalar(Math.max(dt, 1e-3)), 0.55); h.ost.copy(h.p); h.hist.push(h.v.clone()); if (h.hist.length > 7) h.hist.shift(); }
  }
  // światła sceny jak w miejscu gracza, panele, menu, rysowanie
  rysuj(dt) {
    const P = this.P, S = this.swiat; if (S) { const s = S.swiatlo(P.oko.x, P.p.y + 1.1, P.oko.z, this._sg ??= [0, 0, 0, 0]), g = this.swG ??= s.slice(), k = Math.min(1, dt * 7); for (let i = 0; i < 4; i++) g[i] += (s[i] - g[i]) * k; const j = Math.PI; this.niebo.color.setRGB(g[0], g[1], g[2]); this.niebo.groundColor.setRGB(g[0] * 0.62, g[1] * 0.56, g[2] * 0.48); this.niebo.intensity = j * 1.12; this.sun.color.copy(this.kolSl); this.sun.intensity = Math.max(0.12 * (g[0] + g[1] + g[2]) / 3, this.mocSl * g[3]) * j; this.sun.position.copy(S.slonce).multiplyScalar(50).add(P.oko); this.sun.target.position.copy(P.oko); this.sun.target.updateMatrixWorld(); for (const o of Object.values(this.modeleMapy)) { o.w.zacznij(); for (const m of o.L) { this.swiatloWzgl(m.M.elements[12], 1.2, m.M.elements[14], _kol); o.w.dodaj(m.M.elements, 0, _kol[0], _kol[1], _kol[2]); } } }
    this.czas += dt; this.znakT -= dt; this.znak.visible = this.znakT > 0; this.bol = Math.max(0, this.bol - dt * 1.4); const nis = P.zyje && P.hp < 35 ? 0.3 + 0.15 * Math.sin(this.czas * 6) : 0, o = Math.min(0.95, this.bol + nis); this.winieta.material.opacity = o; this.winieta.visible = o > 0.01; const cz = this.czernCel?.() ?? 0; this.czern += (cz - this.czern) * Math.min(1, dt * 4); this.ciemno.material.opacity = this.czern; this.ciemno.visible = this.czern > 0.01; this.audio.loop('heart', 'heart', null, P.zyje && P.hp < 35 ? 0.55 : 0);
    for (const m of this.luki) { const u = m.userData; u.t -= dt; m.visible = u.t > 0; if (u.t > 0) { const a = Math.atan2(-(u.z.x - P.oko.x), -(u.z.z - P.oko.z)) - Math.atan2(-P.patrz.x, -P.patrz.z); m.rotation.z = a; m.material.opacity = Math.min(0.85, u.t * 1.6); } }
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) this.pMsg.pokaz('', () => {}); }
    for (const p of this.P_) { p.mesh.visible = this.xr && p.wid && p.klucz !== '' && p.klucz !== null; p.canvas.style.display = !this.xr && p.wid ? 'block' : 'none'; } if (this.xr) this._wskaznik(); else for (const h of this.rece) h.l.visible = false;
    this.lod.update(this.renderer, this.kamera); this.renderer.render(this.scena, this.kamera);
  }
  // mapa się jeszcze wczytuje: w goglach tablica z napisem zamiast czarnego obrazu
  rysujCzekanie() {
    if (!this.renderer.xr.isPresenting) { this.scena.visible = false; this.renderer.render(this.scena, this.kamera); this.scena.visible = true; return; }
    const napis = this.bladWczytania ? 'Nie udało się wczytać. Wracam do menu…' : 'Wczytuję…'; let C = this._czeka;
    if (!C) { const p = new CanvasPanel(900, 220, 1.1), sc = new THREE.Scene(), kam = new THREE.PerspectiveCamera(70, 1, 0.05, 50); sc.background = new THREE.Color(0x0b0f14); p.mesh.visible = false; sc.add(p.mesh); C = this._czeka = { p, sc, kam, n: 0, napis: '' }; }
    if (C.napis !== napis) { C.napis = napis; const c = C.p.ctx; C.p.background('rgba(255,220,150,.6)'); c.fillStyle = '#ffd27a'; c.font = 'bold 54px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(napis, 450, 110, 840); C.p.tex.needsUpdate = true; }
    if (++C.n > 2 && !C.p.mesh.visible) { const v = C.kam.getWorldPosition(new THREE.Vector3()), f = new THREE.Vector3(0, 0, -1).applyQuaternion(C.kam.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(); C.p.mesh.position.copy(v).addScaledVector(f, 1.5); C.p.mesh.lookAt(v); C.p.mesh.visible = true; }
    this.renderer.render(C.sc, C.kam);
  }
  bladMapy() { this.bladWczytania = true; if (this.renderer.xr.isPresenting) setTimeout(() => window.doMenu?.(), 3000); }
  // ---------- strona ----------
  uruchom(klatka) {
    const zeg = new THREE.Clock(); let bl = 0; this.renderer.setAnimationLoop(() => { const dt = Math.min(0.05, zeg.getDelta()); try { klatka(dt); } catch (e) { if (bl++ < 5) console.error(e); } });   // jeden wyjątek nie może zatrzymać całej gry
    const b = document.getElementById('btn-vr'), u = document.getElementById('xr-note'); document.querySelectorAll('[data-act]').forEach((e) => { e.onclick = () => { this.akcja(e.dataset.act); e.blur(); if (e.closest('#menu') && !e.dataset.wybor) this.pokazMenu(false); }; });
    b.onclick = async () => {
      try {
        this.audio.resume(); const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); s.addEventListener('end', () => { document.body.classList.remove('in-xr'); this.menu.mesh.visible = false; this.pauza = false; this.wzrok.yaw = this.P.yaw; this.rig.rotation.y = 0; this.podniesienie = 0; this.on.koniecVR?.(); });
        await this.renderer.xr.setSession(s); document.body.classList.add('in-xr'); this.pokazDom(false);
        // wejście w VR w trakcie wczytywania (np. prosto z menu głównego): ustawienie gracza i menu czekają, aż mapa będzie gotowa
        const gotow = () => { if (!this.renderer.xr.isPresenting) return; if (this.wczytuje?.()) { setTimeout(gotow, 120); return; } const y = this.kamera.position.y; this.podniesienie = y < 1.4 && y > 0.2 ? OKO - y : 0; this.postaw(this.P.p.clone(), this.wzrok.yaw); this.on.wVR?.(); }; setTimeout(gotow, 900);
      } catch (e) { console.error(e); alert('Nie udało się uruchomić VR: ' + e.message); }
    };
    if (!navigator.xr) { u.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje WebXR — gra na komputerze.' : 'WebXR wymaga HTTPS.'; b.disabled = true; return; }
    navigator.xr.isSessionSupported('immersive-vr').catch(() => false).then((v) => { b.disabled = !v; if (!v) u.textContent = 'Brak gogli VR — gra na komputerze (mysz + klawiatura).'; });
  }
  pokazDom(v) { document.getElementById('panel').style.display = v ? '' : 'none'; if (!v) document.getElementById('menu').style.display = 'none'; }
}
const _kol = [1, 1, 1]; void _c;
