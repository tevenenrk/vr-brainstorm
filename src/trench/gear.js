import * as THREE from 'three';
import { Obloki } from '../disasters/czastki.js';
import { grenadeMesh, magMesh, modelMaszynowy, lufaGeo, MAT } from './bron.js';
export { magMesh, grenadeMesh, rifleMesh, sniperMesh, launcherMesh, pistolMesh, knifeMesh, ruchBroni, zDaleka, Luski } from './bron.js';

// Broń, przedmioty (magazynki, granaty), granaty z fizyką, miniguny i efekty.
// Modele: uchwyt w początku układu, lufa wzdłuż −Z, góra +Y.
const DARK = new THREE.MeshLambertMaterial({ color: 0x1a1b1e });
const bx = (w, h, d, x, y, z, m = DARK) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

export const GUNS = {
  rifle: { name: 'Karabin', ammo: 'rifle', mag: 30, auto: true, rate: 11, dmg: [36, 48], head: 100, spread: 0.0012, recoil: 0.012, muzzle: new THREE.Vector3(0, 0.045, -0.66), well: new THREE.Vector3(0, -0.03, -0.12), fore: new THREE.Vector3(0, 0.0, -0.34), sound: 'rifle' },
  sniper: { name: 'Snajperka', ammo: 'sniper', mag: 5, auto: false, rate: 0.9, dmg: [110, 140], head: 200, spread: 0.0002, recoil: 0.07, muzzle: new THREE.Vector3(0, 0.045, -0.98), well: new THREE.Vector3(0, -0.03, -0.1), fore: new THREE.Vector3(0, 0.0, -0.42), scope: new THREE.Vector3(0, 0.105, -0.06), sound: 'sniper' },
  launcher: { name: 'Granatnik', ammo: 'gl', mag: 1, auto: false, rate: 1.2, projectile: true, speed: 48, spread: 0.004, recoil: 0.09, muzzle: new THREE.Vector3(0, 0.03, -0.56), well: new THREE.Vector3(0, 0.07, -0.02), fore: new THREE.Vector3(0, -0.04, -0.3), sound: 'gl' },
  pistol: { name: 'Pistolet', ammo: 'pistol', mag: 12, auto: false, rate: 6, dmg: [28, 38], head: 100, spread: 0.003, recoil: 0.03, muzzle: new THREE.Vector3(0, 0.065, -0.17), well: new THREE.Vector3(0, -0.085, 0.015), sound: 'pistol' },
};
export const POUCH_CAP = { primary: 4, pistol: 3, grenade: 3 };
export const AMMO_NAME = { rifle: 'karabin', sniper: 'snajperka', gl: 'granatnik', pistol: 'pistolet' };

// ---------- przedmioty w świecie ----------
export class Items {
  constructor(map, parent) {
    this.map = map; this.parent = parent; this.list = [];
    this.onBounce = null; this.onExplode = null;
  }
  add(kind, type, pos, vel, extra = {}) {
    const mesh = extra.mesh || (kind === 'grenade' ? grenadeMesh() : magMesh(type));
    mesh.position.copy(pos);
    this.parent.add(mesh);
    const it = { kind, type, mesh, pos: mesh.position, vel: vel ? vel.clone() : new THREE.Vector3(), held: null, rest: false, rounds: extra.rounds ?? (kind === 'mag' ? GUNS[type].mag : 0), armed: !!extra.armed, fuse: extra.fuse ?? 3.6, spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize(), age: 0, ...extra };
    if (it.kind === 'grenade' && it.armed) it.mesh.userData.ring.visible = false;
    this.list.push(it);
    return it;
  }
  remove(it) { this.parent.remove(it.mesh); const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1); }
  nearest(p, r, filter) {
    let best = null, bd = r;
    for (const it of this.list) { if (it.held || it.pull || (filter && !filter(it))) continue; const d = it.pos.distanceTo(p); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  update(dt) {
    const M = this.map, r = 0.04;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i];
      it.age += dt;
      if (it.kind === 'grenade' && it.armed) {
        it.fuse -= dt;
        if (it.fuse <= 0) { const p = it.pos.clone(); if (it.drop) it.drop(it); this.remove(it); if (this.onExplode) this.onExplode(p, it); continue; }
      }
      if (it.held || it.pull) continue;
      if (!it.armed && !it.persist && it.age > 120) { this.remove(it); continue; }
      if (it.rest) continue;
      it.vel.y -= 9.81 * dt;
      const steps = Math.max(1, Math.ceil(it.vel.length() * dt / 0.05)), h = dt / steps;
      for (let k = 0; k < steps; k++) {
        const nx = it.pos.x + it.vel.x * h, nz = it.pos.z + it.vel.z * h, ny = it.pos.y + it.vel.y * h;
        // ściany okopu: odbicie poziome
        if (M.solid(nx, ny, it.pos.z) && !M.solid(it.pos.x, ny, it.pos.z)) { it.vel.x *= -0.35; } else it.pos.x = nx;
        if (M.solid(it.pos.x, ny, nz) && !M.solid(it.pos.x, ny, it.pos.z)) { it.vel.z *= -0.35; } else it.pos.z = nz;
        const g = M.heightAt(it.pos.x, it.pos.z) + r;
        if (ny < g && it.vel.y < 0) {
          it.pos.y = g;
          if (Math.abs(it.vel.y) > 1.2 && this.onBounce) this.onBounce(it);
          it.vel.y *= -0.28; it.vel.x *= 0.55; it.vel.z *= 0.55;
          if (Math.abs(it.vel.y) < 0.4 && Math.hypot(it.vel.x, it.vel.z) < 0.15) { it.rest = true; it.vel.set(0, 0, 0); break; }
        } else it.pos.y = ny;
      }
      it.mesh.rotateOnAxis(it.spin, Math.min(1, it.vel.length()) * dt * 8);
    }
  }
}

// ---------- minigun na stanowisku ----------
export class Minigun {
  // styl: 'minigun' (okopy) albo 'ckm' (bunkry na plaży: jedna lufa, wolniejszy ogień)
  constructor(pos, parent, styl = 'minigun') {
    this.pivot = pos.clone(); this.styl = styl; this.tempo = styl === 'ckm' ? 17 : 42; this.nazwa = styl === 'ckm' ? 'Ciężki karabin maszynowy' : 'Minigun';
    this.root = new THREE.Group(); this.root.position.copy(pos); parent.add(this.root);
    this.handles = [new THREE.Vector3(-0.12, -0.06, 0.48), new THREE.Vector3(0.12, -0.06, 0.48)];
    const M = modelMaszynowy(styl, this.handles);
    this.root.add(M.trojnog); this.yawG = new THREE.Group(); this.root.add(this.yawG);
    this.pitchG = new THREE.Group(); this.yawG.add(this.pitchG);
    const P = this.pitchG; P.add(M.korpus);
    this.barrels = new THREE.Group(); this.barrels.position.set(0, 0, -0.12); P.add(this.barrels); this.barrels.add(M.lufy);
    this.barrelMat = new THREE.MeshPhongMaterial({ color: 0x4a4d52, specular: 0x6a7078, shininess: 50, emissive: 0x000000, map: MAT.m.map });
    this.barrels.add(new THREE.Mesh(lufaGeo(styl), this.barrelMat));
    // wskaźnik temperatury
    this.heatBar = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.016), new THREE.MeshBasicMaterial({ color: 0x40ff60, toneMapped: false }));
    this.heatBar.position.set(0, 0.078, 0.2); this.heatBar.rotation.x = -Math.PI / 2 + 0.3; P.add(this.heatBar);
    const bg = bx(0.13, 0.002, 0.024, 0, 0.075, 0.2, DARK); bg.rotation.x = 0.3; P.add(bg);
    this.muzzleLocal = new THREE.Vector3(0, 0, -0.75);
    this.yaw = 0; this.pitch = 0; this.spin = 0; this.heat = 0; this.over = false; this.acc = 0; this.firing = false;
    this.users = new Set();
  }
  handleWorld(i, out = new THREE.Vector3()) { this.pitchG.updateWorldMatrix(true, false); return out.copy(this.handles[i]).applyMatrix4(this.pitchG.matrixWorld); }
  muzzleWorld(out = new THREE.Vector3()) { this.pitchG.updateWorldMatrix(true, false); return out.copy(this.muzzleLocal).applyMatrix4(this.pitchG.matrixWorld); }
  dirWorld(out = new THREE.Vector3()) { this.pitchG.updateWorldMatrix(true, false); return out.set(0, 0, -1).transformDirection(this.pitchG.matrixWorld); }
  // ręce na uchwytach → kierunek
  aimFromHands(mid, dt) {
    const d = this.pivot.clone().sub(mid);
    const yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) - Math.atan2(0.06, 0.48);
    this.aim(yaw, pitch, dt);
  }
  aim(yaw, pitch, dt) {
    yaw = Math.max(-1.3, Math.min(1.3, yaw)); pitch = Math.max(-0.35, Math.min(0.45, pitch));
    const k = Math.min(1, dt * 18);
    this.yaw += (yaw - this.yaw) * k; this.pitch += (pitch - this.pitch) * k;
    this.yawG.rotation.y = this.yaw; this.pitchG.rotation.x = this.pitch;
  }
  // zwraca liczbę strzałów w tej klatce
  update(dt, trigger) {
    const want = trigger && !this.over;
    this.spin = Math.max(0, Math.min(1, this.spin + (want ? dt / (this.styl === 'ckm' ? 0.06 : 0.35) : -dt / (this.styl === 'ckm' ? 0.3 : 1.2))));
    if (this.styl === 'minigun') this.barrels.rotation.z += this.spin * dt * 45; else { this.cof = this.firing ? Math.random() * 0.012 : 0; this.pitchG.position.z = this.cof; }
    let shots = 0;
    this.firing = want && this.spin > 0.85;
    if (this.firing) {
      this.acc += dt * this.tempo;
      shots = Math.floor(this.acc); this.acc -= shots;
      this.heat += shots / (this.tempo * (this.styl === 'ckm' ? 11 : 7));         // ~7 s (ckm: 11 s) ciągłego ognia do przegrzania
      if (this.heat >= 1) { this.heat = 1; this.over = true; this.justOver = true; }
    } else { this.acc = 0; this.heat = Math.max(0, this.heat - dt / (this.over ? 6.5 : 9)); }
    if (this.over && this.heat < 0.3) { this.over = false; this.justCool = true; }
    const h = this.heat;
    this.barrelMat.emissive.setRGB(Math.max(0, h - 0.35) * 1.6, Math.max(0, h - 0.6) * 0.5, 0);
    this.heatBar.scale.x = Math.max(0.02, h); this.heatBar.position.x = -0.06 * (1 - h);
    this.heatBar.material.color.setRGB(this.over ? 1 : Math.min(1, h * 1.6), this.over ? 0.15 : 1 - h * 0.8, 0.2);
    return shots;
  }
}

// ---------- efekty ----------
export class Fx {
  constructor(parent) {
    // miękkie obłoki dymu, pyłu, wody i ognia (wspólne z trybem katastrof)
    const o = this.obloki = new Obloki(parent, 1300); this.fire = o.ogien; this.smoke = o.dym; o.uni.slonce.value.set(-0.5, 1, -0.7).normalize();
    const flashTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.3, 'rgba(255,200,90,0.8)'); g.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
    this.flashes = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); s.visible = false; s.userData.t = 0; parent.add(s); return s; });
    this.fi = 0;
  }
  flash(p, size = 0.25) { const s = this.flashes[this.fi = (this.fi + 1) % this.flashes.length]; s.position.copy(p); s.scale.setScalar(size * (0.8 + Math.random() * 0.4)); s.material.rotation = Math.random() * 6; s.visible = true; s.userData.t = 0.05; }
  dirt(p, n = 6) { for (let k = 0; k < n; k++) this.smoke.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 2), life: 0.5 + Math.random() * 0.6, s0: 0.04, s1: 0.18, c0: 0x6a5840, c1: 0x9a8a70, drag: 0.3, g: 6 }); }
  blood(p) { for (let k = 0; k < 6; k++) this.smoke.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5), life: 0.35 + Math.random() * 0.3, s0: 0.03, s1: 0.1, c0: 0x8a1010, c1: 0x4a0808, drag: 0.4, g: 5 }); }
  sparks(p) { for (let k = 0; k < 5; k++) this.fire.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4), life: 0.15 + Math.random() * 0.15, s0: 0.012, s1: 0.004, c0: 0xffe0a0, c1: 0xff6000, drag: 0.5, g: 9 }); }
  steam(p) { this.smoke.spawn({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3), life: 1.2 + Math.random(), s0: 0.04, s1: 0.25, c0: 0xe8e8e8, c1: 0xb8b8b8, drag: 0.6 }); }
  explosion(p, S = 1) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z), L = () => Math.random() - 0.5, q = p.clone().add(V(0, 0.2, 0));
    for (let k = 0; k < 12; k++) this.fire.spawn({ p: q, v: V(L() * 7 * S, 1 + Math.random() * 5 * S, L() * 7 * S), life: 0.18 + Math.random() * 0.22 * S, s0: 0.35 * S, s1: 1.1 * S, c0: 0xffe8b0, c1: 0x902800, drag: 0.05 });
    for (let k = 0; k < 9; k++) this.fire.spawn({ p: q, v: V(L() * 26 * S, 6 + Math.random() * 13 * S, L() * 26 * S), life: 0.3 + Math.random() * 0.35, s0: 0.05 * S, s1: 0.02, c0: 0xffd890, c1: 0xff5000, drag: 0.3, g: 9, smuga: 0.03 });
    // słup wyrzuconej ziemi i rozpełzający się dym
    for (let k = 0; k < 20; k++) { const a = Math.random() * 6.283, r = Math.random(); this.smoke.spawn({ p: q, v: V(Math.cos(a) * r * 2.4 * S, (3 + Math.random() * 8) * Math.sqrt(S) * (1.15 - r * 0.7), Math.sin(a) * r * 2.4 * S), life: 0.9 + Math.random() * 1.1 * S, s0: 0.22 * S, s1: 0.95 * S, c0: 0x2e2620, c1: 0x6a5e50, drag: 0.35, g: 4.5, a: 0.95 }); }
    for (let k = 0; k < 14; k++) this.smoke.spawn({ p: q, v: V(L() * 5 * S, 0.6 + Math.random() * 2 * S, L() * 5 * S), life: 1.8 + Math.random() * 2.2 * S, s0: 0.4 * S, s1: 2.1 * S, c0: 0x3a3430, c1: 0x8a837a, drag: 0.3, a: 0.6 });
    for (let k = 0; k < 14 * S; k++) this.smoke.spawn({ p: q, v: V(L() * 9 * S, 3 + Math.random() * 7 * S, L() * 9 * S), life: 1 + Math.random() * S, s0: 0.06 * S, s1: 0.1 * S, c0: 0x3a2c1e, c1: 0x4a3a28, drag: 0.9, g: 9.8, smuga: 0.02 });
  }
  update(dt) {
    this.obloki.update(dt);
    for (const s of this.flashes) if (s.visible) { s.userData.t -= dt; if (s.userData.t <= 0) s.visible = false; }
  }
}
