import * as THREE from 'three';
import { BASE_Y, DAM, W } from './world.js';
import { FalaZniszczen, Scenario, Tsunami, DamBreak, SCORCH, ASH } from './scenarios.js';

// Meteoryty: od kilkunastometrowego kamienia po „zagładę” i deszcz meteorytów.
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const V3 = THREE.Vector3;

// r — promień bryły, krater — promień krateru, gl — głębokość, fala — zasięg zniszczeń, S — wielkość chmury, T — czas lotu
export const ROZMIARY = {
  maly: { name: 'Meteoryt mały', r: 10, krater: 34, gl: 13, fala: 190, S: 0.17, T: 2.8 },
  sredni: { name: 'Meteoryt średni', r: 24, krater: 88, gl: 30, fala: 460, S: 0.42, T: 3.6 },
  wielki: { name: 'Meteoryt wielki', r: 52, krater: 185, gl: 52, fala: 980, S: 0.95, T: 5 },
  zaglada: { name: 'Zagłada', r: 115, krater: 370, gl: 74, fala: 2300, S: 1.75, T: 8 },
};

// ---------- rysowanie wszystkich lecących meteorytów naraz (model z paczki albo prosta bryła) ----------
export class MeteorytyRys {
  constructor(lod, parent, dopasuj) {
    this.lod = lod; this.lista = new Set(); this._m = new THREE.Matrix4(); this._s = new V3();
    this.w = lod.warstwa({ model: 'meteor', rodzic: parent, dopasuj, jasnosc: 1.7, maxPelnych: 1, maxBlisko: 10, lapieCien: false });
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.13 * Math.sin(x * 5 + 1) * Math.sin(y * 4 + 2) + 0.08 * Math.sin(z * 9 + x * 6); p.setXYZ(i, x * n, y * n, z * n); } g.computeVertexNormals();
    this.prosty = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x4a3e36, emissive: 0x501800, flatShading: true }), 40); this.prosty.count = 0; this.prosty.frustumCulled = false; parent.add(this.prosty);
  }
  update() {
    const jest = this.lod.aktywne(this.w); let n = 0; this.w.zacznij();
    for (const o of this.lista) { this._m.compose(o.pos, o.q, this._s.setScalar(o.r)); if (jest) this.w.dodaj(this._m.elements, 0, 1, 1, 1); else if (n < 40) this.prosty.setMatrixAt(n++, this._m); }
    this.prosty.count = n; if (n) this.prosty.instanceMatrix.needsUpdate = true;
  }
}

export class Meteoryt extends Scenario {
  constructor(ctx, p, d, o = {}) {
    super(ctx, p);
    this.d = d; this.name = o.deszcz ? 'Deszcz meteorytów' : d.name; this.r = d.r; this.cichy = !!o.deszcz; this.faza = 0;
    const az = o.az ?? Math.random() * 6.283, el = o.el ?? 0.62 + Math.random() * 0.25, D = 1050 + d.r * 7;
    this.v = new V3(Math.cos(az) * Math.cos(el), -Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(D / d.T);
    this.kier = this.v.clone().normalize(); this.pos = this.p.clone().addScaledVector(this.v, -d.T);
    this.q = new THREE.Quaternion(); this.os = new V3(rnd(), rnd(), rnd()).normalize(); this.obr = 1.6 / Math.sqrt(d.r / 10);
    ctx.meteory.lista.add(this); ctx.fx.dodajDuze(this.ogon = { krok: () => !this.koniecOgona, rysuj: (ob) => this.rysujOgon(ob) });
    if (!this.cichy) { ctx.msg(d.r > 100 ? 'ZAGŁADA NADCHODZI!' : 'Meteoryt nadlatuje!', '#ffb070'); ctx.sound('rumble', p, 0.6 + d.r / 60); }
  }
  dangers() { return this.faza === 0 ? [{ x: this.p.x, z: this.p.z, r: Math.min(700, this.d.fala * 0.8) }] : this.t < 14 && !this.cichy ? [{ x: this.p.x, z: this.p.z, r: Math.min(1100, this.d.fala * 1.1) }] : []; }
  // rozżarzona poświata i warkocz
  rysujOgon(ob) {
    if (this.faza) return; const { pos: p, kier: k, r } = this, m = Math.sin(this.t * 47) * 0.08 + 1, w = Math.min(1, this.t * 2.5);
    ob.daj(p.x + k.x * r * 0.4, p.y + k.y * r * 0.4, p.z + k.z * r * 0.4, r * 3.4 * m, 0, 3, 1, 0.62, 0.25, 0.75 * w, 0, 1);
    for (let i = 0; i < 22; i++) {
      const u = i / 21, l = r * (0.4 + u * 13), s = r * (1.75 - 1.2 * u) * (1 + 0.16 * Math.sin(this.t * 31 + i * 2.1)), c = (1 - u) ** 1.4;
      ob.daj(p.x - k.x * l + Math.sin(i * 9 + this.t * 20) * r * 0.12 * u, p.y - k.y * l, p.z - k.z * l + Math.cos(i * 7 + this.t * 17) * r * 0.12 * u, s, i + this.t * 3, i % 3, 1, 0.3 + 0.6 * c, 0.05 + 0.5 * c * c, (0.3 + 0.5 * c) * w, 0, 1, -k.x * r * 1.6, -k.y * r * 1.6, -k.z * r * 1.6);
    }
  }
  update(dt) {
    this.t += dt; const { fx } = this.ctx, d = this.d, r = this.r;
    if (this.faza === 0) {
      const ost = this.pos.clone(); this.pos.addScaledVector(this.v, dt); this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.os, this.obr * dt));
      // ślad dymu zostaje na niebie
      const ile = this.cichy ? 3 : r > 100 ? 1 : 2, w = r > 100 ? 0.62 : 1; for (let i = 0; i < ile; i++) { const q = ost.lerp(this.pos, Math.random()).addScaledVector(this.kier, -r * 2); fx.smoke.spawn({ p: q, v: new V3(rnd(r * 0.25), rnd(r * 0.2), rnd(r * 0.25)), life: this.cichy ? 1.6 : (6 + Math.random() * 4) * w, s0: r * w * (0.5 + Math.random() * 0.5), s1: r * w * (1.3 + Math.random() * 1.9), c0: 0x5a4a40, c1: 0xa8a098, zar: 0.95, a: 0.42, drag: 0.5 }); }
      if (Math.random() < 0.6) fx.fire.spawn({ p: this.pos, v: this.kier.clone().multiplyScalar(-r * 4).add(new V3(rnd(r * 2), rnd(r * 2), rnd(r * 2))), life: 0.7, s0: r * 0.16, s1: r * 0.05, c0: 0xffd890, c1: 0xff4000, smuga: 0.12 });
      const wys = this.pos.y - this.p.y, blisko = Math.max(0, 1 - wys / (d.r * 14 + 120));
      if (!this.cichy) { this.ctx.flash(0.22 * blisko * Math.min(1, r / 30)); if (r > 20) this.ctx.shake(blisko * r * 0.05); }
      if (this.t >= d.T) this.uderz();
      return;
    }
    if (this.zn && this.zn.update(dt) === false) this.zn = null;
    if (d.r > 100 && this.t < 70) { // zima po uderzeniu: pył przesłania słońce, opada popiół
      this.ctx.darken(this.t < 45 ? Math.min(0.8, this.t / 6) : Math.max(0, 0.8 - (this.t - 45) / 25)); this.popiol = (this.popiol || 0) - dt;
      if (this.popiol <= 0) { this.popiol = 1.5; this.ctx.world.paintAll(ASH, () => 0.02); }
      for (let i = 0; i < 2; i++) fx.smoke.spawn({ p: new V3(rnd(W / 2), 300 + Math.random() * 200, rnd(W / 2)), v: new V3(6, -32, rnd(3)), life: 9, s0: 1.6, s1: 1.4, c0: 0x8a8582, c1: 0x6a6562, a: 0.9, ground: fx.ground });
    }
    if (this.t > (d.r > 100 ? 72 : this.cichy ? 1 : 16)) this.done = true;
  }
  uderz() {
    const { ctx, d, p, r } = this, { world: w, fx, water, agents } = ctx; this.faza = 1; this.t = 0; this.koniecOgona = true; ctx.meteory.lista.delete(this);
    const grunt = w.heightAt(p.x, p.z), morze = w.surfaceAt(p.x, p.z) > grunt + 4, kr = morze ? 0.55 : 1; p.y = Math.max(grunt, w.surfaceAt(p.x, p.z));
    const gl = Math.min(d.gl, Math.max(6, grunt - BASE_Y - 6)) * kr;
    // wnętrze krateru znika
    for (const b of w.buildings) if (b.state !== 'gone' && Math.hypot(b.x - p.x, b.z - p.z) < d.krater * 0.95) w.usun(b);
    w.treesNear(p.x, p.z, d.krater * 1.05, (t) => w.setTree(t, 'buried')); agents.hitRadius(p.x, p.z, d.krater, 'buried');
    w.krater(p.x, p.z, d.krater * kr, gl); if (!this.cichy) w.paint(p.x, p.z, d.fala * 0.5, SCORCH, 0.4);
    if (this.cichy) {
      if (morze) { fx.bryzg(p, 14, r / 7); water.wypchnij(p.x, p.z, 22, r * 0.35); ctx.sound('splash', p, 0.6); }
      else { fx.kulaOgnia(p, r * 2, 6); fx.iskry(p, 6, 40); fx.gruz.wybuch(p, 3, 42, r * 0.28, { kol: 0x3a302a, zar: 0.8, life: 5 }); ctx.sound('boom', p, 0.25 + r / 26); }
      agents.hitRadius(p.x, p.z, r * 6, 'burnt', 0.9, 26); w.treesNear(p.x, p.z, r * 5, (t) => w.setTree(t, 'down', t.x - p.x, t.z - p.z));
      for (const b of w.buildings) if (Math.hypot(b.x - p.x, b.z - p.z) < r * 3.2 + b.w / 2) w.collapse(b, 'blast', { x: b.x - p.x, z: b.z - p.z });
      if (Math.random() < 0.6) ctx.fire.igniteNear(p.x, p.z, r * 4); ctx.shake(r * 0.25); if (r > 11) fx.fala(p, r * 11, { czas: 1.1, kopula: false }); ctx.wybuch?.(p, r * 5, r * 0.1); return;
    }
    ctx.flash(Math.min(1, 0.35 + r / 70)); ctx.sound(r > 20 ? 'nuke' : 'boom', p, 1 + r / 40); ctx.haptic(Math.min(1, 0.4 + r / 60), 250 + r * 6);
    ctx.msg(morze ? 'UDERZENIE W WODĘ!' : 'UDERZENIE!', '#ff6a5a'); ctx.resyncBed();
    fx.grzyb(p, d.S, morze ? { woda: 1, life: 12 + d.S * 8 } : { life: 14 + 22 * d.S }); fx.fala(p, Math.min(1500, d.fala), { czas: 1.6 + d.fala / 420 });
    this.zn = new FalaZniszczen(ctx, p, { R: d.fala, czas: 1.6 + d.fala / 420, spal: morze ? 0 : d.fala * 0.42, sila: 26 + r * 0.5, wstrzas: 3 + r * 0.12 });
    if (morze) {
      fx.bryzg(p, 60, 1 + r / 22); water.wypchnij(p.x, p.z, d.krater * 0.9, Math.min(60, r * 1.1));
      if (r > 15 && p.x > 420) ctx.start(new Tsunami(ctx, { od: 9.5, wys: { 24: 26, 52: 52, 115: 85 }[r] || 40, cicho: true }));
    } else {
      fx.kulaOgnia(p, 14 + r * 1.3, 22); fx.iskry(p, 40, 60 + r, { s: 1.5 + r * 0.03, life: 1.6 });
      fx.gruz.wybuch(p, Math.min(90, 24 + r), 55 + r * 0.75, 2.2 + r * 0.07, { kol: 0x3a302a, zar: 0.9, dym: 1, life: 9, r: d.krater * 0.4, wys: 10, onHit: (o) => { if (Math.random() < 0.25) ctx.fire.igniteNear(o.p.x, o.p.z, 12); } });
      if (r > 20) { // stopiona skała na dnie krateru
        const L = ctx.lava; for (let k = 0; k < L.N * L.N; k++) { const x = L.cx(k % L.N) - p.x, z = L.cx((k / L.N) | 0) - p.z, q = Math.hypot(x, z) / (d.krater * 0.42); if (q < 1) { L.D[k] = 3.5 * (1 - q * q) + 0.4; L.T[k] = 1; } } this.lawa = true;
      }
    }
    if (r > 20 && !w.damBroken && Math.hypot(p.x - DAM.x, p.z - DAM.z) < d.fala * 0.55) ctx.start(new DamBreak(ctx));
    ctx.wybuch?.(p, d.fala, r / 20);
  }
  dispose() { this.koniecOgona = true; this.ctx.meteory.lista.delete(this); if (this.d.r > 100) this.ctx.darken(0); }
}

// ---------- deszcz meteorytów ----------
export class DeszczMeteorytow extends Scenario {
  constructor(ctx, p) { super(ctx, p); this.name = 'Deszcz meteorytów'; this.az = Math.random() * 6.283; this.ile = 0; this.nast = 0.2; ctx.msg('DESZCZ METEORYTÓW!', '#ffb070'); ctx.sound('rumble', p, 1); }
  dangers() { return this.t < 32 ? [{ x: this.p.x, z: this.p.z, r: 620 }] : []; }
  update(dt) {
    this.t += dt; this.nast -= dt;
    while (this.nast <= 0 && this.t < 30) {
      const g = Math.sin((this.t / 30) * Math.PI); this.nast += 0.3 + Math.random() * 0.75 * (1.4 - g); this.ile++;
      const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * 430, x = this.p.x + Math.cos(a) * q, z = this.p.z + Math.sin(a) * q; if (!this.ctx.world.inside(x, z)) continue;
      const r = 3.5 + Math.random() ** 2.5 * 13;
      this.ctx.start(new Meteoryt(this.ctx, new V3(x, this.ctx.world.surfaceAt(x, z), z), { name: this.name, r, krater: Math.max(14, r * 2.9), gl: 3 + r * 0.9, fala: r * 11, S: 0.1, T: 1.7 + Math.random() * 0.5 }, { deszcz: true, az: this.az + rnd(0.12), el: 0.8 + rnd(0.08) }));
    }
    if (this.t > 33) this.done = true;
  }
}
