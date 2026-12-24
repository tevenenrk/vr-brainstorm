import * as THREE from 'three';
import { CanvasPanel } from '../hud.js';
import { MAP_SCALE, W, TOWN, VOLCANO, DAM, coastX } from './world.js';
import { DISASTERS } from './lista.js';
import { Okolica } from './okolica.js';

// Zostań mieszkańcem: wybór katastrofy (bez uruchamiania) → miejsce katastrofy → miejsce, w którym stoisz → widok oczami człowieka → Ty decydujesz, kiedy się zacznie.
// g: { scene, camera, renderer, controls, tableRoot, mapGroup, world, water, agents, ctx, ctrls, sound, sun, env, lod, table, scenariusze(), start(k, p), odbuduj(), pulse(o, i, ms), menu(v), celownik() }
const M = 0.2, SKALA = M / MAP_SCALE, R_CIALA = 1.7, V3 = () => new THREE.Vector3(), OY = new THREE.Vector3(0, 1, 0);      // 1 jednostka mapy = 20 cm, ludziki mają wtedy 1,73 m
export const MOCE = [['Słaba', 0.6], ['Zwykła', 1], ['Potężna', 1.5]];
const PRZYCZYNY = { dead: 'Nie udało się przeżyć', burnt: 'Pochłonął Cię ogień', buried: 'Zostajesz pod gruzami', flip: 'Nie udało się przeżyć', utoniecie: 'Woda okazała się silniejsza' };
const OY_BLEKIT = new THREE.Color(0x9fb7c6), CZERN = new THREE.Color(0x2a2420);

export class Czlowiek {
  constructor(g) {
    Object.assign(this, g); this.krok = null; this.faza = 'spokoj'; this.plan = { k: null, p: null, moc: 1 }; this.stoi = null; this.czas = 0; this.wieczny = false; this.gracz = null; this.saved = null; this.look = { yaw: 0, pitch: 0 }; this.y = null; this.ruch = V3(); this.kl = new Set(); this.bieg = false;
    this.okolica = new Okolica(this.world, this.scene);
    // znaczniki na makiecie: gdzie uderzy i gdzie staniesz
    const mat = (c, o = 0.95) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.cel = new THREE.Group(); this.cel.add(new THREE.Mesh(new THREE.RingGeometry(30, 38, 48).rotateX(-Math.PI / 2), mat(0xff6a4a)), new THREE.Mesh(new THREE.RingGeometry(6, 12, 32).rotateX(-Math.PI / 2), mat(0xff6a4a)), new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 170, 6).translate(0, 85, 0), mat(0xff6a4a, 0.45)));
    this.ja = new THREE.Group(); this.matJa = mat(0x6dffb0); this.ja.add(new THREE.Mesh(new THREE.RingGeometry(11, 15, 40).rotateX(-Math.PI / 2), this.matJa), new THREE.Mesh(new THREE.CapsuleGeometry(3.4, 9, 4, 10).translate(0, 9, 0), this.matJa), new THREE.Mesh(new THREE.SphereGeometry(3.6, 12, 8).translate(0, 22, 0), this.matJa), new THREE.Mesh(new THREE.ConeGeometry(6, 13, 4).rotateX(Math.PI).translate(0, 42, 0), this.matJa));
    for (const o of [this.cel, this.ja]) { o.visible = false; o.traverse((m) => { m.frustumCulled = false; m.renderOrder = 6; }); this.world.group.add(o); }
    // zasłona na oczach: ściemnienie przy przejściu, trafienie, woda
    this.zaslona = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.zaslona.renderOrder = 997; this.zaslona.visible = false; this.camera.add(this.zaslona); this.czern = 0; this.bol = 0; this.mokro = 0;
    // tablica stojąca przed graczem
    this.tab = new CanvasPanel(760, 430, 1.25); this.tab.mesh.visible = false; this.tab.mesh.renderOrder = 996; this.tab.mesh.material.depthTest = false; this.tab.mesh.material.fog = false; this.scene.add(this.tab.mesh); this.tabKl = '';
    this.zegarTab = 0;
  }
  get gra() { return this.krok === 'gra'; }
  get planuje() { return !!this.krok && !this.gra; }
  get nazwa() { return this.plan.k === null ? '' : DISASTERS[this.plan.k].name; }

  // ---------- planowanie na makiecie ----------
  zacznij() { if (this.krok) return; if (this.scenariusze().length) this.odbuduj(); this.krok = 'wybor'; this.faza = 'spokoj'; this.plan.p = null; this.menu(true); this.ctx.msg('Wybierz katastrofę — jeszcze się nie zacznie', '#9fe8b0'); }
  wybierz(k) {
    const wGrze = this.gracz !== null, d = DISASTERS[k]; this.plan.k = k; this.menu(false);
    if (d.target) { this.krok = 'cel'; this.ctx.msg(`${d.name}: ${d.hint}`, '#ffd08a'); this.tabKl = ''; } else { this.plan.p = null; this.krok = wGrze ? 'gra' : 'miejsce'; }
    if (!wGrze && !d.target) this.ctx.msg('Teraz wskaż, gdzie chcesz stać', '#9fe8b0'); if (wGrze && !d.target) this.pokazTab();
  }
  // spust / klik w ziemię; zwraca true, gdy tryb człowieka zajął się wskazaniem
  wskaz(aim) {
    if (!this.krok) return false;
    if (this.krok === 'wybor') { this.menu(true); return true; }
    if (this.krok === 'cel') { if (!aim) return true; this.plan.p = aim.local.clone(); if (this.gracz) { this.krok = 'gra'; this.pokazTab(); } else { this.krok = 'miejsce'; this.ctx.msg('Teraz wskaż, gdzie chcesz stać', '#9fe8b0'); } return true; }
    if (this.krok === 'miejsce') { if (!aim) return true; const z = this.zleMiejsce(aim.local.x, aim.local.z); if (z) { this.ctx.msg(z, '#ff8a7a'); return true; } this.wejdz(aim.local.x, aim.local.z); return true; }
    if (this.gra) { if (this.wTablice()) this.glowny(); return true; }
    return true;
  }
  cofnij() {
    if (this.krok === 'miejsce') { this.krok = DISASTERS[this.plan.k].target ? 'cel' : 'wybor'; if (this.krok === 'wybor') this.menu(true); }
    else if (this.krok === 'cel') { this.krok = 'wybor'; this.menu(true); }
    else if (this.krok === 'wybor') { if (this.gracz) { this.krok = 'gra'; this.menu(false); } else this.koniec(); }
  }
  koniec() { if (this.gracz) this.wyjdz(); this.krok = null; this.cel.visible = this.ja.visible = false; this.menu(false); }
  zleMiejsce(x, z) {
    const w = this.world; if (Math.abs(x) > W / 2 - 12 || Math.abs(z) > W / 2 - 12) return 'Za blisko krawędzi świata'; if (this.water.depthAt(x, z) > 1.2) return 'Tu jest za głęboko — wybierz ląd';
    for (const b of w.buildings) if (b.state !== 'gone' && b.state !== 'ruin' && this.wBudynku(b, x, z, 0.4)) return 'Tu stoi budynek — wybierz miejsce obok'; if (w.slopeAt(x, z).s > 1.5) return 'Tu jest zbyt stromo'; return null;
  }
  wBudynku(b, x, z, zapas) { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < b.w / 2 + zapas && Math.abs(lz) < b.d / 2 + zapas; }
  // skąd nadejdzie: tam gracz patrzy na początku
  skad(x, z) { const p = this.plan.p, k = DISASTERS[this.plan.k].key; if (k === 'godzilla' || k === 'tsunami') return { x: coastX(z) + 200, z }; if (p && Math.hypot(p.x - x, p.z - z) > 6) return p; if (k === 'volcano') return VOLCANO; if (k === 'dam' || k === 'flood') return DAM; return { x: TOWN.cx, z: TOWN.cz }; }

  // ---------- wejście w postać ----------
  wejdz(x, z) {
    const { tableRoot: T, camera: C } = this, xr = this.renderer.xr.isPresenting; this.saved = { pos: T.position.clone(), quat: T.quaternion.clone(), scale: T.scale.x, cam: C.position.clone(), rot: C.quaternion.clone(), target: this.controls.target.clone(), bg: this.scene.background, fog: this.scene.fog, near: C.near, far: C.far, fov: C.fov, env: this.env.visible };
    if (this.table.active) for (const o of this.ctrls) this.table.release(o.grip);
    this.krok = 'gra'; this.faza = 'spokoj'; this.cel.visible = this.ja.visible = false; this.stoi = { x, z }; this.okolica.pokaz(true); this.env.visible = false; this.scene.background = null; this.scene.fog = new THREE.Fog(OY_BLEKIT.clone(), 70, 620);
    C.near = 0.06; C.far = 1300; if (!xr) C.fov = 72; C.updateProjectionMatrix(); this.lod.pelneWl = false; for (const a of this.sound.pool) a.setRefDistance(14);
    if (!xr) { C.position.set(0, 1.64, 0); this.look.yaw = this.look.pitch = 0; C.rotation.set(0, 0, 0, 'YXZ'); C.updateMatrixWorld(true); }
    T.scale.setScalar(SKALA); this.ustaw(x, z, this.skad(x, z)); this.nowyGracz(x, z); this.czern = 1; this.ctx.msg(''); document.body.classList.add('w-postaci'); this.pokazTab(); this.wczytajCialo();
  }
  // makieta (teraz naturalnej wielkości) przesuwa się tak, że punkt x, z jest pod głową, a kierunek „ku” przed oczami
  ustaw(x, z, ku = null) {
    const T = this.tableRoot, C = this.camera, gl = C.getWorldPosition(V3()), f = V3().set(0, 0, -1).applyQuaternion(C.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    if (ku) { const a = Math.atan2(f.x, f.z), b = Math.atan2(ku.x - x, ku.z - z); T.rotation.set(0, a - b, 0); }
    this.y = this.world.heightAt(x, z); T.updateMatrixWorld(true); const p = V3().set(x, this.y, z).applyMatrix4(this.mapGroup.matrixWorld); T.position.x += gl.x - p.x; T.position.z += gl.z - p.z; T.position.y -= p.y; T.updateMatrixWorld(true);
  }
  nowyGracz(x, z) {
    const A = this.agents; A.people = A.people.filter((p) => !p.gracz); this.gracz = { gracz: true, mode: 'gracz', x, z, state: 'alive', t: 0, yaw: 0, phase: 0, speed: 0, panic: 0, color: new THREE.Color(1, 1, 1), wieczny: this.wieczny }; A.people.push(this.gracz); this.czas = 0; this.lodow = 0; this.syr = 0;
  }
  wyjdz() {
    const { tableRoot: T, camera: C, saved: s } = this; if (!s) return; document.body.classList.remove('w-postaci'); T.position.copy(s.pos); T.quaternion.copy(s.quat); T.scale.setScalar(s.scale); C.near = s.near; C.far = s.far; C.fov = s.fov; C.updateProjectionMatrix();
    if (!this.renderer.xr.isPresenting) { C.position.copy(s.cam); C.quaternion.copy(s.rot); this.controls.target.copy(s.target); this.controls.update(); }
    this.scene.background = s.bg; this.scene.fog = s.fog; this.env.visible = s.env; this.okolica.pokaz(false); this.lod.pelneWl = true; for (const a of this.sound.pool) a.setRefDistance(0.6); if (this.cialo) this.cialo.widoczne = false;
    this.agents.people = this.agents.people.filter((p) => !p.gracz); this.gracz = null; this.saved = null; this.tab.mesh.visible = false; this.zaslona.visible = false; this.czern = this.bol = this.mokro = 0;
  }
  async wczytajCialo() {
    if (this.cialo) { this.cialo.widoczne = true; return; } if (this.ladujeCialo) return; this.ladujeCialo = true;
    try { const { Cialo } = await import('../arena/cialo.js'), c = new Cialo(this.scene); c.widoczne = false; await c.wczytaj('cywil'); this.cialo = c; c.widoczne = !!this.gracz; } catch (e) { console.warn('Ciało gracza', e.message); }
  }

  // ---------- akcje w postaci ----------
  // A / Enter: zależnie od chwili — uruchom katastrofę albo zacznij od nowa
  glowny() {
    if (!this.gra) return;
    if (this.faza === 'spokoj') { this.faza = 'trwa'; this.czas = 0; this.lodow = 0; this.ctx.moc = DISASTERS[this.plan.k].moc ? this.plan.moc : 1; this.start(this.plan.k, this.plan.p); this.ctx.moc = 1; this.syr = 0.4; this.tab.mesh.visible = false; for (const o of this.ctrls) this.pulse(o, 0.8, 150); }
    else if (this.faza === 'koniec' || this.faza === 'ocalony') this.odNowa();
    else this.ctx.msg('Katastrofa już trwa — ratuj się!', '#ffd08a');
  }
  odNowa() { const { x, z } = this.stoi; this.czern = 1.2; this.zaslona.visible = true; this.odbuduj(); this.faza = 'spokoj'; this.ustaw(x, z, this.skad(x, z)); this.nowyGracz(x, z); this.bol = this.mokro = 0; this.pokazTab(); }
  zmien() { if (this.faza !== 'spokoj') this.odNowa(); this.krok = 'wybor'; this.tab.mesh.visible = false; this.menu(true); }
  niesmiertelnosc() { this.wieczny = !this.wieczny; if (this.gracz) this.gracz.wieczny = this.wieczny; this.ctx.msg(this.wieczny ? 'Nic Ci się nie stanie' : 'Teraz wszystko może Ci zaszkodzić', '#9fe8b0'); }
  pokazTab() {
    const C = this.camera, p = C.getWorldPosition(V3()), f = V3().set(0, 0, -1).applyQuaternion(C.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize(); const m = this.tab.mesh; m.position.copy(p).addScaledVector(f, 2.1); m.position.y = p.y - 0.12; m.rotation.set(0, Math.atan2(-f.x, -f.z), 0); m.visible = true; this.tabGdzie = this.gracz && { x: this.gracz.x, z: this.gracz.z }; this.rysujTab();
  }
  rysujTab() {
    const kl = `${this.faza}${this.plan.k}${this.gracz?.state}${this.czas | 0}`; if (kl === this.tabKl) return; this.tabKl = kl; const c = this.tab.ctx, S = 380, zle = this.faza === 'koniec', ok = this.faza === 'ocalony'; this.tab.background(zle ? 'rgba(255,90,70,0.9)' : ok ? 'rgba(110,255,170,0.9)' : 'rgba(255,190,110,0.9)'); c.textAlign = 'center';
    const n = (t, y, f, k) => { c.font = `${f}px system-ui, sans-serif`; c.fillStyle = k; c.fillText(t, S, y, 700); };
    if (zle || ok) { n(ok ? 'PRZEŻYŁEŚ!' : PRZYCZYNY[this.gracz.state] || PRZYCZYNY.dead, 80, 'bold 52', ok ? '#9dffc4' : '#ff9a86'); n(this.nazwa, 145, '34', '#ffe2c4'); n(ok ? `Trwało to ${this.czas | 0} s` : `Wytrzymałeś ${this.czas | 0} s`, 200, '34', '#e8efe9'); }
    else { n(this.nazwa, 78, 'bold 52', '#ffd08a'); n('Czeka na Twój znak', 132, '34', '#e8efe9'); n('Rozejrzyj się i idź, gdzie chcesz', 184, '30', '#b9c8bd'); }
    c.fillStyle = ok || zle ? '#2f6f52' : '#b8432c'; this.tab.roundRect(110, 232, 540, 92, 20); c.fill(); const xr = this.renderer.xr.isPresenting; n(ok || zle ? (xr ? 'A: jeszcze raz' : 'Enter: jeszcze raz') : xr ? 'A: uruchom katastrofę' : 'Enter: uruchom katastrofę', 292, 'bold 38', '#fff'); n(xr ? 'B: menu · lewy Y: wróć do makiety' : 'O: menu · Esc: wróć do makiety', 380, '27', '#9fb0a4'); c.textAlign = 'left'; this.tab.tex.needsUpdate = true;
  }
  wTablice() { if (!this.tab.mesh.visible) return false; const r = this.celownik(); return !!r && r.intersectObject(this.tab.mesh, false).length > 0; }

  // ---------- ruch ----------
  idz(mx, mz, dt, bieg) {
    const g = this.gracz; if (!g || this.faza === 'koniec' && !this.wieczny) return; const f = V3().set(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize(); const r = V3().set(-f.z, 0, f.x), plyn = g.state === 'swept', s = this.world.slopeAt(g.x, g.z).s;
    const v = (plyn ? 1.1 : (bieg ? 5.6 : 2.9) * (g.wody > 1 ? 0.55 : 1) / (1 + s * 0.9)) * dt; this.ruch.addScaledVector(f, mz * v).addScaledVector(r, mx * v);
  }
  obrot(a) { const T = this.tableRoot, h = this.camera.getWorldPosition(V3()), d = T.position.clone().sub(h); d.applyAxisAngle(OY, a); T.position.x = h.x + d.x; T.position.z = h.z + d.z; T.rotation.y += a; T.updateMatrixWorld(true); }
  klawiatura(dt) {
    const k = this.kl, mx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0), mz = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0); this.camera.rotation.set(this.look.pitch, this.look.yaw, 0, 'YXZ'); this.camera.position.set(0, 1.64, 0); this.camera.updateMatrixWorld(true); if (mx || mz) { const l = Math.hypot(mx, mz); this.idz(mx / l, mz / l, dt, k.has('shift')); }
  }

  // co klatkę, przed rysowaniem; sdt: czas świata
  update(dt, sdt, ciemno, blysk) {
    if (this.planuje && !this.gracz) this.znaczniki(); else { this.ja.visible = false; this.cel.visible = !!this.gracz && this.krok === 'cel' && !!this.celTeraz(); }
    if (!this.gracz) return; const g = this.gracz, C = this.camera, T = this.tableRoot, w = this.world, xr = this.renderer.xr.isPresenting; if (!xr) this.klawiatura(dt);
    if (g.wieczny && g.oberwal) { this.bol = 1; g.oberwal = null; }
    T.position.x -= this.ruch.x; T.position.z -= this.ruch.z; const szedl = this.ruch.length() / Math.max(dt, 1e-3); this.ruch.set(0, 0, 0);
    // porywa woda
    if (g.state === 'swept' && g.prad && sdt > 0) { const q = V3().set(g.prad.u, 0, g.prad.v).multiplyScalar(M * 0.75 * sdt).applyAxisAngle(OY, T.rotation.y); const l = q.length(), mx = 9 * dt; if (l > mx) q.multiplyScalar(mx / l); T.position.sub(q); }
    T.updateMatrixWorld(true); const gl = C.getWorldPosition(this._gl ??= V3()), h = (this._h ??= V3()).copy(gl).applyMatrix4((this._i ??= new THREE.Matrix4()).copy(this.mapGroup.matrixWorld).invert()); let x = h.x, z = h.z; const gr = W / 2 - 14; x = Math.max(-gr, Math.min(gr, x)); z = Math.max(-gr, Math.min(gr, z));
    // ściany domów
    for (const b of w.buildings) {
      if (b.state !== 'ok' && b.state !== 'burning') continue; const zas = Math.max(b.w, b.d) * 0.75 + R_CIALA; if (Math.abs(x - b.x) > zas || Math.abs(z - b.z) > zas) continue; const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z; let lx = dx * c - dz * s, lz = dx * s + dz * c; const px = b.w / 2 + R_CIALA - Math.abs(lx), pz = b.d / 2 + R_CIALA - Math.abs(lz); if (px <= 0 || pz <= 0) continue; if (px < pz) lx += Math.sign(lx || 1) * px; else lz += Math.sign(lz || 1) * pz; x = b.x + lx * c + lz * s; z = b.z - lx * s + lz * c;
    }
    if (x !== h.x || z !== h.z) { const p = V3().set(x, h.y, z).applyMatrix4(this.mapGroup.matrixWorld); T.position.x += gl.x - p.x; T.position.z += gl.z - p.z; }
    const v = Math.min(szedl, 7); g.vx = (x - g.x) / Math.max(dt, 1e-3) * M; g.vz = (z - g.z) / Math.max(dt, 1e-3) * M; g.x = x; g.z = z;
    // stopy na ziemi, a w głębokiej wodzie głowa nad falą
    let y = w.heightAt(x, z); const lv = this.water.levelAt(x, z); if (lv !== null && lv !== undefined) y = Math.max(y, lv - 6.3 + (g.state === 'swept' ? Math.sin(this.czas * 2.6) * 0.35 : 0)); this.y += (y - this.y) * Math.min(1, dt * (y > this.y ? 12 : 9)); T.updateMatrixWorld(true); T.position.y -= V3().set(x, this.y, z).applyMatrix4(this.mapGroup.matrixWorld).y; T.updateMatrixWorld(true);
    // przebieg katastrofy
    if (this.faza === 'trwa') {
      this.czas += sdt; if (this.syr > 0 && this.czas < 26) { this.syr -= sdt; if (this.syr <= 0) { this.syr = 7.6; this.sound.play('syrena', V3().set(TOWN.cx, 60, TOWN.cz).applyMatrix4(this.mapGroup.matrixWorld), 0.7); } }
      if (g.state !== 'alive' && g.state !== 'swept') { this.faza = 'koniec'; this.bol = 1; for (const o of this.ctrls) this.pulse(o, 1, 500); this.zegarTab = 1.6; }
      else { const L = this.scenariusze(); this.lodow = L.length ? 0 : this.lodow + sdt; if (this.czas > 8 && this.lodow > 4 && g.state === 'alive') { this.faza = 'ocalony'; this.zegarTab = 0.1; } }
    } else if (this.faza === 'spokoj' && g.state !== 'alive' && g.state !== 'swept') this.odNowa();      // np. wszedł do morza przed startem
    if (this.zegarTab > 0) { this.zegarTab -= dt; if (this.zegarTab <= 0) this.pokazTab(); }
    if (this.tab.mesh.visible) { this.rysujTab(); if (this.faza === 'spokoj' && this.tabGdzie && Math.hypot(g.x - this.tabGdzie.x, g.z - this.tabGdzie.z) > 22) this.tab.mesh.visible = false; }
    // zasłona
    this.czern = Math.max(0, this.czern - dt * 1.6); this.bol = this.faza === 'koniec' ? Math.max(0.55, this.bol - dt * 0.5) : Math.max(0, this.bol - dt * 1.4); this.mokro += ((g.state === 'swept' ? 0.34 : 0) - this.mokro) * Math.min(1, dt * 3); const Z = this.zaslona.material, a = Math.max(Math.min(1, this.czern), this.bol * 0.62, this.mokro); this.zaslona.visible = a > 0.01; Z.opacity = a; if (this.czern > 0.05) Z.color.setHex(0); else if (this.bol > 0.02) Z.color.setHex(this.faza === 'koniec' ? 0x160503 : 0x7a0e06); else Z.color.setHex(0x1b4a5e);
    // niebo, mgła, dalekie okolice
    this.okolica.update(gl, x, z, ciemno, sdt, this.water.boundary || 0, blysk); this.scene.fog.color.copy(OY_BLEKIT).lerp(CZERN, ciemno * 0.92); this.scene.fog.far = 620 - 330 * ciemno;
    this.cialoKrok(dt, gl, v, xr);
  }
  cialoKrok(dt, gl, v, xr) {
    const c = this.cialo; if (!c || !c.g.visible) return; const f = (this._f ??= V3()).set(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(this._q ??= new THREE.Quaternion())), patrz = Math.atan2(-f.x, -f.z), V = (this._v ??= V3()).set(this.gracz.vx, 0, this.gracz.vz).applyAxisAngle(OY, this.tableRoot.rotation.y); if (V.length() > 7) V.setLength(7); this.vS = (this.vS || V3()).lerp(V, Math.min(1, dt * 10));
    let rece = null; if (xr) { rece = {}; for (const o of this.ctrls) if (o.source && o.hand) { const s = o.hand === 'left' ? 'L' : 'R', q = o.grip.getWorldQuaternion(new THREE.Quaternion()); rece[s] = { p: o.grip.localToWorld(new THREE.Vector3(0, 0, 0.055)), q: q.multiply(OBROT[s]) }; } }
    c.update({ oko: gl, stopy: 0, patrz, v: this.vS, wPowietrzu: this.gracz.state === 'swept', rece, dt, tulow: xr ? null : patrz, cofnij: xr ? 0.15 : 0.12 }); void v;
  }
  celTeraz() { const a = this.celownik(true); if (a) { this.cel.position.copy(a.local); this.cel.position.y += 2; this.cel.scale.setScalar(0.4); } return a; }
  znaczniki() {
    const p = this.plan.p, a = this.krok === 'cel' || this.krok === 'miejsce' ? this.celownik(true) : null, t = performance.now() / 1000; this.cel.visible = this.krok === 'cel' ? !!a : !!p; if (this.krok === 'cel' && a) this.cel.position.copy(a.local); else if (p) this.cel.position.copy(p); this.cel.position.y += 3; this.cel.rotation.y = t * 0.6; const sk = 1 / Math.max(0.7, this.tableRoot.scale.x); this.cel.scale.setScalar((1 + 0.05 * Math.sin(t * 5)) * 1.3 * sk); this.ja.scale.setScalar(2.6 * sk);
    this.ja.visible = this.krok === 'miejsce' && !!a; if (this.ja.visible) { this.ja.position.copy(a.local); this.ja.position.y += 1.5; this.ja.rotation.y = t; this.matJa.color.setHex(this.zleMiejsce(a.local.x, a.local.z) ? 0xff5a4a : 0x6dffb0); }
  }
  // opis dla tabliczki w dłoni
  stan() { return this.krok ? { krok: this.krok, gra: !!this.gracz, faza: this.faza, nazwa: this.nazwa, czas: this.czas | 0, stan: this.gracz?.state, wieczny: this.wieczny, xr: this.renderer.xr.isPresenting } : null; }
}
// dłoń postaci względem kontrolera (jak w trybie walki: kciuk do góry, palce do przodu)
const baza = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
const OBROT = { L: baza([0, 0, -1], [-1, 0, 0], [0, 1, 0]), R: baza([0, 0, 1], [1, 0, 0], [0, 1, 0]) };
