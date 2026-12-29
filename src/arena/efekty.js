import * as THREE from 'three';
import { Fx, Luski } from '../trench/gear.js';
// Efekty strzelaniny: smugi pocisków, ślady po kulach, łuski, dym, granaty (z odbijaniem od ścian mapy).
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = V(), _s = V(), _d = V(), OZ = V(0, 0, 1), OY = V(0, 1, 0);
export class Efekty extends Fx {
  constructor(scena, audio) {
    super(scena); this.scena = scena; this.audio = audio; this.obloki.uni.slonce.value.set(0.6, 0.62, 0.42).normalize(); this.teren = null; const mapa = { surfaceAt: (x, z) => (this.teren ? this.teren.podloga(x, this.wysG ?? 2, z, 0) : 0) }; this.luski = new Luski(scena, mapa, 60);
    // smugi: cienkie świecące pręciki lecące wzdłuż toru
    this.sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), 90); this.sm.frustumCulled = false; this.sm.count = 0; scena.add(this.sm); this.S = [];
    // ślady po kulach
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 8 + (i * 37 % 15); c.fillStyle = 'rgba(190,180,165,.22)'; c.beginPath(); c.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 3 + (i * 13 % 6), 0, 7); c.fill(); } const g = c.createRadialGradient(32, 32, 1, 32, 32, 15); g.addColorStop(0, 'rgba(8,7,6,1)'); g.addColorStop(0.45, 'rgba(20,18,16,.95)'); g.addColorStop(1, 'rgba(60,55,50,0)'); c.fillStyle = g; c.beginPath(); c.arc(32, 32, 15, 0, 7); c.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.sl = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 160); this.sl.frustumCulled = false; this.sl.count = 0; this.nS = 0; scena.add(this.sl);
    // plamy krwi / osmalenia na ziemi
    const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const k = c2.getContext('2d'), g2 = k.createRadialGradient(64, 64, 6, 64, 64, 62); g2.addColorStop(0, 'rgba(12,10,8,.95)'); g2.addColorStop(0.5, 'rgba(20,16,12,.6)'); g2.addColorStop(1, 'rgba(30,24,18,0)'); k.fillStyle = g2; k.fillRect(0, 0, 128, 128); this.os = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 12); this.os.frustumCulled = false; this.os.count = 0; this.nO = 0; scena.add(this.os);
    this.G = []; this.wybuch = null;
  }
  // wybuch granatu: błysk, iskry, piaskowy słup pyłu i dym (jaśniejszy niż w błotnistych okopach)
  explosion(p, S = 1) {
    const L = () => Math.random() - 0.5, q = p.clone().add(V(0, 0.15, 0)); this.flash(q, 3.4 * S);
    for (let k = 0; k < 14; k++) this.fire.spawn({ p: q, v: V(L() * 9 * S, 0.6 + Math.random() * 5 * S, L() * 9 * S), life: 0.16 + Math.random() * 0.2, s0: 0.4 * S, s1: 1.2 * S, c0: 0xfff0c0, c1: 0xb04000, drag: 0.04 });
    for (let k = 0; k < 14; k++) this.fire.spawn({ p: q, v: V(L() * 28 * S, 4 + Math.random() * 14 * S, L() * 28 * S), life: 0.3 + Math.random() * 0.4, s0: 0.045 * S, s1: 0.015, c0: 0xffe0a0, c1: 0xff6000, drag: 0.3, g: 9, smuga: 0.03 });
    for (let k = 0; k < 18; k++) { const a = Math.random() * 6.283, r = Math.random(); this.smoke.spawn({ p: q, v: V(Math.cos(a) * r * 3 * S, (2 + Math.random() * 6) * (1.15 - r * 0.7), Math.sin(a) * r * 3 * S), life: 0.8 + Math.random() * 1.1, s0: 0.25 * S, s1: 1.1 * S, c0: 0x9a7c54, c1: 0xc4ab84, drag: 0.25, g: 3.5, a: 0.8 }); }
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; this.smoke.spawn({ p: q, v: V(Math.cos(a) * 6 * S, 0.3 + Math.random() * 0.6, Math.sin(a) * 6 * S), life: 1.1 + Math.random() * 1.2, s0: 0.3 * S, s1: 1.7 * S, c0: 0xb0946a, c1: 0xcbb692, drag: 0.08, a: 0.45 }); }
    for (let k = 0; k < 8; k++) this.smoke.spawn({ p: q, v: V(L() * 3, 0.8 + Math.random() * 1.6, L() * 3), life: 1.8 + Math.random() * 1.6, s0: 0.4 * S, s1: 2 * S, c0: 0x5a524a, c1: 0x9a9288, drag: 0.25, a: 0.45 });
  }
  smuga(a, b, wlasna = false) { if (this.S.length >= 90) this.S.shift(); const l = a.distanceTo(b); if (l < 2) return; this.S.push({ a: a.clone(), b: b.clone(), l, t: 0, dl: Math.min(5, l * 0.6), g: wlasna ? 0.007 : 0.011 }); }
  slad(p, n) { const i = this.nS++ % 160; _q.setFromUnitVectors(OZ, n); this.sl.setMatrixAt(i, _m.compose(_p.copy(p).addScaledVector(n, 0.004 + (i % 7) * 0.0006), _q.multiply(_q2.setFromAxisAngle(OZ, Math.random() * 6.28)), _s.setScalar(0.7 + Math.random() * 0.6))); this.sl.count = Math.min(160, this.nS); this.sl.instanceMatrix.needsUpdate = true; }
  // kula trafiła w mapę; mat: z czego jest klocek
  uderzenie(p, n, mat) {
    this.slad(p, n); const met = /stal|blacha|brama/.test(mat), dr = /deski|skrzynia|drzwi/.test(mat), pi = /piach|worek/.test(mat); if (met) { this.sparks(_p.copy(p).addScaledVector(n, 0.02)); if (Math.random() < 0.6) this.audio.play('clang', p, 0.22, 1.3 + Math.random() * 0.7, 2); } else this.audio.play(pi ? 'dirt' : 'snap', p, 0.3, dr ? 0.6 : 1, 2);
    const c0 = pi ? 0xb89868 : dr ? 0x6a4a2a : met ? 0x707070 : 0xc8bca8; for (let k = 0; k < (met ? 1 : 4); k++) this.smoke.spawn({ p, v: V(n.x * 1.6 + (Math.random() - 0.5) * 1.1, n.y * 1.6 + Math.random() * 0.9, n.z * 1.6 + (Math.random() - 0.5) * 1.1), life: 0.35 + Math.random() * 0.45, s0: 0.03, s1: 0.2, c0, c1: c0, drag: 0.12, g: 1.5, a: 0.6 });
  }
  granat(mesh, p, v, dane) { mesh.position.copy(p); mesh.visible = true; this.scena.add(mesh); this.G.push({ mesh, p: p.clone(), v: v.clone(), t: dane.zapalnik ?? 2.6, os: V(Math.random(), Math.random(), Math.random()).normalize(), ...dane }); }
  update(dt, wys) {
    this.wysG = wys; super.update(dt); this.luski.update(dt); let n = 0;
    let kon = false; for (const s of this.S) { s.t += dt * 260; const u1 = Math.min(s.l, s.t), u0 = Math.max(0, s.t - s.dl); if (u0 >= s.l) { s.kon = true; kon = true; continue; } const L = Math.max(0.05, u1 - u0); _d.copy(s.b).sub(s.a).divideScalar(s.l); _p.copy(s.a).addScaledVector(_d, (u0 + u1) / 2); this.sm.setMatrixAt(n++, _m.compose(_p, _q.setFromUnitVectors(OZ, _d), _s.set(s.g, s.g, L))); } if (kon) this.S = this.S.filter((s) => !s.kon); this.sm.count = n; if (n) this.sm.instanceMatrix.needsUpdate = true;
    for (let i = this.G.length - 1; i >= 0; i--) {
      const g = this.G[i]; g.t -= dt; if (g.t <= 0) { this.scena.remove(g.mesh); this.G.splice(i, 1); this.explosion(g.p, 1.15); this.audio.play('boom', g.p, 1.3, 1.1, 9); const y = this.teren.podloga(g.p.x, g.p.y + 0.2, g.p.z, 0), k = this.nO++ % 12; if (g.p.y - y < 0.8) { this.os.setMatrixAt(k, _m.compose(_p.set(g.p.x, y + 0.012 + k * 0.0005, g.p.z), _q.setFromAxisAngle(OY, Math.random() * 6), _s.setScalar(2.4 + Math.random()))); this.os.count = Math.min(12, this.nO); this.os.instanceMatrix.needsUpdate = true; } this.wybuch?.(g); continue; }
      if (g.lezy) continue; let zost = dt; g.v.y -= 9.81 * dt; for (let k = 0; k < 3 && zost > 1e-4; k++) { const sp = g.v.length(); if (sp < 1e-3) break; _d.copy(g.v).divideScalar(sp); const h = this.teren.promien(g.p, _d, sp * zost + 0.05); if (!h) { g.p.addScaledVector(g.v, zost); break; } const t = Math.max(0, h.t - 0.05); g.p.addScaledVector(_d, t); zost -= t / sp; const vn = g.v.x * h.nx + g.v.y * h.ny + g.v.z * h.nz; g.v.x -= 1.45 * vn * h.nx; g.v.y -= 1.45 * vn * h.ny; g.v.z -= 1.45 * vn * h.nz; g.v.multiplyScalar(0.72); if (Math.abs(vn) > 1.2) this.audio.play('click', g.p, 0.4, 0.6, 2); if (h.ny > 0.5 && g.v.lengthSq() < 0.25) { g.lezy = true; break; } }
      g.mesh.position.copy(g.p); g.mesh.rotateOnAxis(g.os, dt * Math.min(14, g.v.length() * 3));
    }
  }
  czysc() { for (const g of this.G) this.scena.remove(g.mesh); this.G.length = this.S.length = 0; this.sl.count = this.nS = 0; this.os.count = this.nO = 0; this.luski.clear(); this.obloki.clear(); }
}
const _q2 = new THREE.Quaternion();
