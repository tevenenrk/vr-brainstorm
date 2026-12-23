import * as THREE from 'three';
import { Kaiju, KAIJU_COLORS, POZA0 } from '../godzilla/kaiju.js';
import { Odtwarzacz } from '../godzilla/ruch.js';
import { RUCHY, STOI, BOJOWA, PLYWA, ZIEJE1, ZIEJE2 } from '../godzilla/ruchy.js';
import { Scenario, SCORCH } from './scenarios.js';
import { W, coastX, lerp, smoothstep } from './world.js';

// Godzilla: płynie od morza (nad wodą widać tylko płyty na grzbiecie), wstaje na płyciźnie, idzie do wskazanego miejsca,
// depcze i przewraca domy, zieje promieniem. Wojsko próbuje go zatrzymać czołgami i samolotami. Po kilku minutach wraca do morza.
// Ciało i ruchy są te same co w trybie Godzilla (src/godzilla/kaiju.js, ruchy.js), tu tylko z własnym, powolnym „mózgiem”.
const V3 = THREE.Vector3, Y = new V3(0, 1, 0);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const S = 84;                 // skala: ok. 145 m wzrostu w metrach makiety
const POBYT = 190;            // ile sekund zostaje na lądzie
const CHOD = 15;              // m/s — olbrzym porusza się ociężale

export class Godzilla extends Scenario {
  // drugie wskazanie nie tworzy drugiego potwora, tylko kieruje pierwszego w nowe miejsce
  static wezwij(ctx, p) { const g = ctx.potwor; if (g && !g.done) { g.skieruj(p); return g; } return (ctx.potwor = new Godzilla(ctx, p)); }

  constructor(ctx, p) {
    super(ctx, p); this.name = 'Godzilla';
    const w = ctx.world, g = w.group;
    this.rig = new THREE.Group(); this.rig.matrixAutoUpdate = false;
    // „światem” ciała jest makieta z ziemią na wysokości 0 pod stopami — dzięki temu działa przy każdej skali i pochyleniu stołu
    this.M = new THREE.Matrix4(); this.Mi = new THREE.Matrix4();
    this.rig.localToWorld = (v) => v.applyMatrix4(this.M); this.rig.worldToLocal = (v) => v.applyMatrix4(this.Mi);
    g.add(this.rig);
    this.k = new Kaiju(this.rig, g, { colors: { ...KAIJU_COLORS.green, skin: 0x617868, skin2: 0x4a5e50, belly: 0x8a8468 }, head: true, light: false }); this.k.rigYaw = 0;
    this.k.onStep = (b, sd) => this.krokStopy(b, sd);
    this.rig.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const z = Math.max(-120, Math.min(700, p.z)); this.pos = new V3(930, 0, z); this.gy = 0; this.yaw = Math.PI / 2; this.lean = 1.45; this.spd = 0;
    this.faza = 'plynie'; this.q = new THREE.Quaternion(); this.r = new Odtwarzacz(RUCHY); this.e = new Odtwarzacz(RUCHY); this.poza = { ...PLYWA }; this.pR = {}; this.pE = {}; this.k.celR = [null, null]; this.k.celW = [0, 0]; this.k.spr.ustaw(PLYWA); this.gestT = 16;
    this.lad = 0; this.ryk = 0; this.rykT = 1; this.oddechT = 9; this.oddech = null; this.cios = null; this.ogonT = 0; this.bladT = 0; this.zachw = 0; this.blysk = 0; this.wybuchy = [];
    this.skieruj(p, true); this.wojsko = new Wojsko(ctx, this);
    ctx.msg('Coś wielkiego płynie od morza…', '#9fe8c0'); ctx.sound('rumble', this.pos, 1.4);
  }
  skieruj(p, cicho) {
    this.cel = p.clone(); if (p.x > coastX(p.z) - 20) this.cel.set(140, 0, 260);
    if (!cicho) { if (this.lad > POBYT - 60) this.lad = POBYT - 60; if (this.faza === 'wraca') this.faza = 'idzie'; this.ctx.msg('Godzilla zmienia kierunek', '#9fe8c0'); }
    this.uCelu = false;
  }
  dangers() { return this.done || (this.faza === 'plynie' && this.pos.x > 800) ? [] : [{ x: this.pos.x, z: this.pos.z, r: 300 }]; }
  przod(o = new V3()) { return o.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  // punkt ciała (metry gracza, przód = −z) → makieta
  pkt(x, y, z) { const v = new V3(x, y, z).applyAxisAngle(Y, this.yaw).applyMatrix4(this.M); v.y += this.gy; return v; }
  macierz() {
    const f = this.przod(); this.q.setFromAxisAngle(new V3(f.z, 0, -f.x), this.lean + this.zachw * 0.12);
    this.M.compose(new V3(this.pos.x, this.pos.y, this.pos.z), this.q, new V3(S, S, S)); this.Mi.copy(this.M).invert();
    this.rig.matrix.copy(this.M); this.rig.matrix.elements[13] += this.gy; this.rig.matrixWorldNeedsUpdate = true;
  }
  krokStopy(b, sd) {
    if (this.lean > 0.3) return; const { ctx } = this, w = ctx.world, f = this.przod(), p = b.clone().applyMatrix4(this.M); p.y += this.gy; void sd;
    const x = p.x, z = p.z, gr = w.heightAt(x, z), pow = w.surfaceAt(x, z), woda = pow > gr + 3; if (!w.inside(x, z)) return;
    ctx.sound(woda ? 'splash' : 'rumble', p, 0.9); ctx.haptic(0.35, 90); this.wstrzas = 3.2;
    if (woda) { ctx.fx.bryzg(new V3(x, pow, z), 16, 1.6); ctx.water.wypchnij(x, z, 24, 3); return; }
    w.addHeight(x + f.x * 5, z + f.z * 5, 15, -3, new THREE.Color(0.24, 0.2, 0.15), 0.8);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; ctx.fx.smoke.spawn({ p: new V3(x + Math.cos(a) * 12, gr + 3, z + Math.sin(a) * 12), v: new V3(Math.cos(a) * 17, 5 + Math.random() * 6, Math.sin(a) * 17), life: 1.8 + Math.random(), s0: 4, s1: 15, c0: 0x9a8b74, c1: 0xc8beac, a: 0.6, drag: 0.25 }); }
    ctx.agents.hitRadius(x, z, 17, 'dead', 1, 0); ctx.agents.hitRadius(x, z, 30, 'dead', 0.5, 18); w.treesNear(x, z, 20, (t) => w.setTree(t, 'down', t.x - x, t.z - z));
    for (const b2 of w.buildings) if (Math.hypot(b2.x - x, b2.z - z) < 13 + Math.max(b2.w, b2.d) / 2) this.burz(b2, f);
    this.wojsko.zgniec(x, z, 20);
  }
  burz(b, dir) {
    if (!this.ctx.world.collapse(b, 'gigant', dir)) return false;
    this.ctx.fx.gruz.wybuch({ x: b.x, y: b.y + b.h * 0.55, z: b.z }, 5 + Math.min(9, b.h / 9), 24, 3, { kol: b.base.color, dir: { x: dir.x * 0.7, z: dir.z * 0.7 }, life: 6, r: b.w * 0.45, wys: b.h * 0.4 }); return true;
  }
  // wybuch bomby lub meteorytu w pobliżu: zatacza się i wpada w szał; bardzo blisko — ucieka do morza
  wybuch(p, R, moc) {
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); if (d > R || this.done) return;
    const k = moc * (1 - d / R); if (k < 0.3) return; this.zachw = Math.min(1.5, 0.4 + k * 0.5) * -1; this.blysk = 1; this.stopRuch(); this.oddech = null; this.k.setBeam(false); if (this.lean < 0.3) this.e.zacznij('zatacza', 1); this.rykT = 1.6; this.oddechT = 5;
    if (k > 1.6 && this.faza !== 'plynie') { this.lad = POBYT; this.ctx.msg('Godzilla ranna — ucieka do morza', '#9fe8c0'); } else if (k > 0.6) this.ctx.msg('Godzilla jest wściekła!', '#ff9a6a');
  }
  stopRuch() { this.r.stop(); this.cios = null; this.k.kopie = 0; }
  zaryczy() { this.stopRuch(); this.r.zacznij(Math.random() < 0.65 ? 'ryk' : 'rykNiski'); this.ryk = 3.2; this.rykT = 24 + Math.random() * 16; this.ctx.sound('ryk', this.pos, 2.2); this.ctx.haptic(0.6, 700); }

  // ---------- co robić ----------
  mysl(dt) {
    const { pos } = this, w = this.ctx.world; let cel = null, stop = 6;
    if (this.faza === 'plynie') { cel = new V3(coastX(pos.z) + 60, 0, pos.z); if (w.heightAt(pos.x + this.przod().x * 60, pos.z) > -33) { this.faza = 'wstaje'; this.wstT = 0; this.ctx.msg('GODZILLA!', '#6affa8'); this.ctx.fx.bryzg(this.pkt(0, 0.9, 0), 50, 3); } return { cel, stop }; }
    if (this.faza === 'wstaje') { this.wstT += dt; this.lean = 1.45 * (1 - smoothstep(0.4, 5.2, this.wstT)); if (Math.random() < dt * 26) this.ctx.fx.bryzg(this.pkt(rnd(0.2), 0.5 + Math.random() * 0.9, 0.1), 2, 1.2); if (this.wstT > 5.4) { this.lean = 0; this.faza = 'idzie'; this.zaryczy(); } return { cel: null, stop }; }
    this.lad += dt;
    if (this.lad > POBYT && this.faza !== 'wraca' && this.faza !== 'nurkuje') { this.faza = 'wraca'; this.oddech = null; this.k.setBeam(false); this.ctx.msg('Godzilla wraca do morza', '#9fe8c0'); }
    if (this.faza === 'wraca') { const z = Math.max(-100, Math.min(700, pos.z)); if (pos.x > coastX(pos.z) + 190) { this.faza = 'nurkuje'; this.wstT = 0; } return { cel: new V3(coastX(z) + 260, 0, z), stop }; }
    if (this.faza === 'nurkuje') { this.wstT += dt; this.lean = 1.5 * smoothstep(0, 4.5, this.wstT); if (Math.random() < dt * 14) this.ctx.fx.bryzg(this.pkt(rnd(0.2), 0.7, 0), 3, 1.6); if (pos.x > W / 2 - 40) { this.zanurz = (this.zanurz || 0) + dt; if (this.zanurz > 5) { this.done = true; } } return { cel: new V3(1400, 0, pos.z), stop }; }
    // na lądzie: najpierw wskazane miejsce, potem kolejne domy w okolicy
    if (!this.uCelu) { cel = this.cel; if (Math.hypot(cel.x - pos.x, cel.z - pos.z) < 45) this.uCelu = true; }
    if (this.uCelu) {
      this.bladT -= dt; if (!this.dom || this.dom.state !== 'ok' || this.bladT <= 0) {
        this.bladT = 26; let best = null, bs = 1e9; const f = this.przod();
        for (const b of w.buildings) { if (b.state !== 'ok') continue; const dx = b.x - pos.x, dz = b.z - pos.z, d = Math.hypot(dx, dz), q = d + Math.random() * 60 - 50 * ((dx * f.x + dz * f.z) / (d + 1)) - b.h * 0.6; if (d < 520 && q < bs) { bs = q; best = b; } }
        this.dom = best; if (!best && !this.nuda) { this.nuda = true; this.lad = Math.max(this.lad, POBYT - 14); }
      }
      cel = this.dom ? new V3(this.dom.x, 0, this.dom.z) : this.cel;
    }
    return { cel, stop: 5 };
  }

  update(dt) {
    this.t += dt; const { ctx, pos, k: K } = this, w = ctx.world, fx = ctx.fx;
    this.ryk = Math.max(0, this.ryk - dt); this.rykT -= dt; this.zachw *= Math.exp(-dt * 0.9); this.blysk = Math.max(0, this.blysk - dt * 2.2); K.setFlash(this.blysk);
    if (this.wstrzas > 0.05) { ctx.shake(this.wstrzas); this.wstrzas *= Math.exp(-dt * 6); }
    const { cel, stop } = this.mysl(dt); if (this.done) return;
    const plywa = this.faza === 'plynie' || this.faza === 'nurkuje', zajety = this.oddech || this.r.jest() || this.e.jest() || this.faza === 'wstaje' || Math.abs(this.zachw) > 0.35;
    const f = this.przod(); let chce = 0, face = this.oddech ? this.oddech.pt : this.cios ? this.cios.b : cel;
    if (face) {
      const r = wrap(Math.atan2(-(face.x - pos.x), -(face.z - pos.z)) - this.yaw), mx = (plywa ? 0.25 : this.r.jest() ? 0.12 : 0.34) * dt; if (Math.hypot(face.x - pos.x, face.z - pos.z) > 14) this.yaw += Math.max(-mx, Math.min(mx, r));
      if (cel && Math.hypot(cel.x - pos.x, cel.z - pos.z) > stop) chce = (plywa ? 30 : CHOD) * Math.max(0.25, 1 - Math.abs(r) * 0.8);
    }
    if (zajety) chce = 0;
    const st = w.slopeAt(pos.x + f.x * 25, pos.z + f.z * 25), pod = st.gx * f.x + st.gz * f.z; if (!plywa) chce *= Math.max(0.35, 1 - Math.max(0, pod) * 0.8);
    this.spd += (chce - this.spd) * Math.min(1, dt * 1.6); pos.x += f.x * this.spd * dt; pos.z += f.z * this.spd * dt;
    pos.x = Math.max(-W / 2 + 45, Math.min(plywa ? W / 2 + 120 : W / 2 - 20, pos.x)); pos.z = Math.max(-W / 2 + 45, Math.min(W / 2 - 45, pos.z));
    // wysokość: stoi na gruncie; pływając unosi się tuż pod powierzchnią
    const gr = Math.min(w.heightAt(pos.x + f.z * 14, pos.z - f.x * 14), w.heightAt(pos.x - f.z * 14, pos.z + f.x * 14)), pl = Math.min(1, this.lean / 1.2), mo = ctx.water.boundary || 0;
    const cy = lerp(gr, mo - 23 + Math.sin(this.t * 0.9) * 2 - (this.zanurz || 0) * 16, pl); this.gy = this.t < 0.1 ? cy : this.gy + (cy - this.gy) * Math.min(1, dt * 2.6);
    this.macierz();
    this.ruszaj(dt, face, plywa);
    for (const m of [K.beamOuter, K.beamCore]) m.matrixAutoUpdate = true;
    // woda: kilwater i piana wokół nóg
    const wGl = w.surfaceAt(pos.x, pos.z) - w.heightAt(pos.x, pos.z);
    if (wGl > 4) { const n = plywa ? 4 : this.spd > 2 ? 3 : 1; for (let i = 0; i < n; i++) { const u = plywa ? 0.3 + Math.random() * 1.2 : 0, q = plywa ? this.pkt(rnd(0.16), u, 0.1) : new V3(pos.x + rnd(24), 0, pos.z + rnd(24)); q.y = w.surfaceAt(q.x, q.z) + 1; if (w.inside(q.x, q.z)) fx.smoke.spawn({ p: q, v: new V3(rnd(7) - f.x * 4, 5 + Math.random() * (plywa ? 12 : 6), rnd(7) - f.z * 4), life: 1.2 + Math.random(), s0: 3, s1: 11, c0: 0xffffff, c1: 0xd6e8f2, a: 0.7, g: 9, drag: 0.4 }); } if (!plywa || this.faza === 'nurkuje' || pos.x < W / 2 - 60) { this.falT = (this.falT || 0) - dt; if (this.falT <= 0 && this.spd > 4) { this.falT = 0.5; ctx.water.wypchnij(pos.x + f.x * (plywa ? 110 : 20), pos.z + f.z * (plywa ? 110 : 20), 26, 1.6); } } }
    // ciało taranuje domy, ogon zmiata wszystko z tyłu
    if (!plywa) {
      for (const b of w.buildings) {
        if (b.state !== 'ok' && b.state !== 'burning') continue; const dx = b.x - pos.x, dz = b.z - pos.z, d = Math.hypot(dx, dz) - Math.max(b.w, b.d) / 2;
        if (d > S * 0.62) continue;
        if (d < S * 0.17 || (b.h < 30 && d < S * 0.24)) { this.burz(b, { x: dx + f.x * 30, z: dz + f.z * 30 }); continue; }
        // wysoki budynek w zasięgu rąk: zamach i uderzenie
        if (b.h > 30 && !zajety && (dx * f.x + dz * f.z) / (Math.hypot(dx, dz) + 1) > 0.4) { const pr = dx * -f.z + dz * f.x; this.uderz(b, pr > 0 ? 1 : -1); }
      }
      this.ogonT -= dt; if (this.ogonT <= 0) {
        this.ogonT = 0.15;
        for (const c of K.tailColliders(S)) { const x = c.p.x, z = c.p.z, r = c.r + 4; if (c.p.y > 40) continue; const v = c.v.length();
          for (const b of w.buildings) if ((b.state === 'ok' || b.state === 'burning') && Math.hypot(b.x - x, b.z - z) < r + Math.max(b.w, b.d) * 0.45) this.burz(b, v > 1 ? c.v : { x: b.x - x, z: b.z - z });
          w.treesNear(x, z, r + 3, (t) => w.setTree(t, 'down', c.v.x || 1, c.v.z)); ctx.agents.hitRadius(x, z, r + 3, 'dead', 0.8, 8 + v * 0.6); this.wojsko.zgniec(x, z, r + 4); }
      }
    }
    this.promien(dt);
    for (let i = this.wybuchy.length - 1; i >= 0; i--) { const e = this.wybuchy[i]; e.t -= dt; if (e.t > 0) continue; this.wybuchy.splice(i, 1); this.wybuchLinii(e.p); }
    this.gestT -= dt; if (!zajety && this.faza === 'idzie') { if (this.rykT <= 0) this.zaryczy(); else if (this.gestT <= 0) { this.gestT = 22 + Math.random() * 16; this.r.zacznij(['rozglada', 'weszy', 'ogonZiemia', 'otrzasa'][(Math.random() * 4) | 0]); } }
    this.wojsko.update(dt);
  }

  // ---------- ruchy ciała ----------
  // cios w wysoki budynek: za każdym razem inny ruch z biblioteki
  uderz(b, sd) {
    const n = this.r.losuj([['szpon', 2], ['sierp', 3], ['mlot', 2.5], ['pchniecie', 2], ['kopniak', 1.5], ['ogonBok', 1.5], ['ugryzienie', 1]]), y = Math.min(b.y + b.h * 0.7 - this.gy, S * 1.35);
    this.cios = { b, sd, bylo: false }; const a = this.r.zacznij(n, sd, { cel: new V3(b.x, Math.max(S * 0.4, y), b.z) }); this.k.kopie = a.d.czym === 'stopa' ? sd : 0;
  }
  ruszaj(dt, face, plywa) {
    const K = this.k, P = this.poza, r = this.r, L = Math.min(1, this.lean / 1.2), T = 0.62;      // T: 145 m wzrostu — ruchy jeszcze cięższe niż w walce
    const baza = plywa || L > 0.6 ? PLYWA : this.oddech ? (this.oddech.t < 2.1 ? ZIEJE1 : ZIEJE2) : this.faza === 'wstaje' ? BOJOWA : STOI; for (const k in POZA0) P[k] = baza[k]; let w = 5.5, ac = 0, bc = 0; const c = K.czas;
    P.mx += Math.sin(c * 0.4) * 0.03; P.ty += Math.sin(c * 0.33 + 1) * 0.05; P.ly += Math.sin(c * 0.6) * 0.02; P.ry += Math.sin(c * 0.5 + 2) * 0.02; P.chl += Math.sin(c * 0.7) * 0.12; P.chr += Math.sin(c * 0.6 + 1) * 0.12;
    if (r.jest()) {
      const a = r.a; if (a.d.obrot) { const O = a.d.obrot, t = r.t; let i = 0; while (i < O.length - 2 && O[i + 1][0] <= t) i++; const A = O[i], B = O[i + 1], q = lerp(A[1], B[1], smoothstep(0, 1, (t - A[0]) / (B[0] - A[0]))) * a.sd; this.yaw += q - (a.obr || 0); a.obr = q; K.swing = -a.sd * a.d.macha * Math.sin(Math.max(0, Math.min(1, (t - 0.2) / 1.1)) * Math.PI); }
      const b = { ...P }; r.poza(b, this.pR); for (const k in POZA0) P[k] = this.pR[k]; w = Math.max(5.5, Math.max(a.d.w || 0, this.pR.w) * 0.7); ac = this.pR.ac; bc = this.pR.bc; const D = a.d.drz; if (D && r.t > D[0] && r.t < D[1]) { P.gp += Math.sin(r.t * 30) * 0.03; P.gy += Math.sin(r.t * 4) * 0.12; }
      const t0 = r.t, kon = r.krok(dt * T), C = this.cios; if (a.d.ogonBum && t0 < a.d.ogonBum && r.t >= a.d.ogonBum) this.trzasnij(K.tailW[8]);
      if (C && !C.bylo && a.d.hit && r.t >= a.d.hit[0] + 0.12) { C.bylo = true; const f = this.przod(), s = a.d.czym === 'reka' || a.d.czym === 'ogon' ? 0.9 : 0; if (C.b.state === 'ok' || C.b.state === 'burning') { this.burz(C.b, f.clone().multiplyScalar(0.6).addScaledVector(new V3(-f.z, 0, f.x), -C.sd * s)); this.ctx.sound('boom', this.pos, 0.9); this.ctx.haptic(0.5, 160); this.wstrzas = 2.5; } }
      for (let i = 0; i < 2; i++) { const W = a.cel ? ((i ? 1 : -1) === a.sd ? ac : bc) : 0; K.celW[i] = W; K.celR[i] = W > 0.01 ? this.rig.worldToLocal(a.cel.clone()).applyMatrix4(new THREE.Matrix4().copy(K.MB).invert()) : null; }
      if (kon) { this.cios = null; K.kopie = 0; }
    } else { K.celR[0] = K.celR[1] = null; K.swing *= Math.exp(-dt * 3); }
    if (this.e.jest()) { this.e.poza(POZA0, this.pE); for (const k in POZA0) P[k] += this.pE[k] - POZA0[k]; w = Math.max(w, 9); this.e.krok(dt * T); }
    // głowa: patrzy na cel, a przy zianiu dokładnie celuje paszczą
    if (!plywa && L < 0.6 && !(r.jest() && !r.a.d.hit)) { const m = K.glowaW(), a = this.oddech ? this.oddech.pt : face; if (a) { const ay = this.oddech ? a.y - this.gy : m.y - Math.hypot(a.x - m.x, a.z - m.z) * 0.12; P.gp += Math.max(-0.95, Math.min(0.5, Math.atan2(ay - m.y, Math.hypot(a.x - m.x, a.z - m.z) + 20))); P.gy += Math.max(-1.1, Math.min(1.1, wrap(Math.atan2(-(a.x - m.x), -(a.z - m.z)) - this.yaw))); } }
    K.wolneNogi = L > 0.35 ? Math.min(1, (L - 0.35) * 2.5) : 0; K.machanie = plywa ? 1 : 0; const f = this.przod(); K.ogonOs = L > 0.5 ? f.clone().negate() : null; K.nogiZ = 0.05; K.nogiY = 0.05; K.dysz = this.oddech || r.jest() ? 0.4 : 0;
    K.update(dt, new V3(0, 1.6, 0), this.yaw, this.spd, null, S, 1, P, w);
  }
  trzasnij(p) { const { ctx } = this, x = p.x, z = p.z; if (!ctx.world.inside(x, z)) return; const y = ctx.world.surfaceAt(x, z); ctx.sound('boom', this.pos, 0.8); ctx.haptic(0.5, 200); this.wstrzas = 3; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; ctx.fx.smoke.spawn({ p: new V3(x + Math.cos(a) * 10, y + 3, z + Math.sin(a) * 10), v: new V3(Math.cos(a) * 22, 7 + Math.random() * 6, Math.sin(a) * 22), life: 2 + Math.random(), s0: 5, s1: 18, c0: 0x9a8b74, c1: 0xc8beac, a: 0.6, drag: 0.25 }); } ctx.agents.hitRadius(x, z, 28, 'dead', 0.9, 18); for (const b of ctx.world.buildings) if (b.state === 'ok' && Math.hypot(b.x - x, b.z - z) < 20 + b.w / 2) this.burz(b, { x: b.x - x, z: b.z - z }); }
  usta() { const v = this.k.usta(); v.y += this.gy; return v; }

  // ---------- promień ----------
  promien(dt) {
    const { ctx, k: K, pos } = this, w = ctx.world;
    if (!this.oddech) {
      K.glow = Math.max(0, K.glow - dt * 0.8); if (this.faza === 'idzie' && !this.r.jest() && this.ryk <= 0) this.oddechT -= dt;
      if (this.oddechT > 0 || this.faza !== 'idzie' || this.r.jest() || this.ryk > 0) return;
      // cel: czołgi albo skupisko domów 110–480 m przed nim
      const f = this.przod(); let best = null, bs = -1e9; const cz = this.wojsko.najblizszy(pos, 480);
      if (cz && Math.random() < 0.45) best = cz; else for (const b of w.buildings) { if (b.state !== 'ok') continue; const dx = b.x - pos.x, dz = b.z - pos.z, d = Math.hypot(dx, dz); if (d < 110 || d > 480) continue; const q = ((dx * f.x + dz * f.z) / d) * 2 + b.h / 60 + Math.random(); if (q > bs) { bs = q; best = b; } }
      if (!best) { this.oddechT = 5; return; }
      const dx = best.x - pos.x, dz = best.z - pos.z, d = Math.hypot(dx, dz), px = -dz / d, pz = dx / d, sz = 80 + Math.random() * 70, zn = Math.random() < 0.5 ? 1 : -1;
      this.oddech = { t: 0, a: [best.x - px * sz * zn, best.z - pz * sz * zn], b: [best.x + px * sz * zn, best.z + pz * sz * zn], pt: new V3(best.x, w.surfaceAt(best.x, best.z) + 6, best.z), acc: 0 };
      ctx.sound('ladowanie', pos, 1.3); return;
    }
    const O = this.oddech; O.t += dt; const LAD = 2.1, DL = 4.6;
    if (O.t < LAD) {
      const u = O.t / LAD; K.glow = u * (0.75 + 0.25 * Math.sin(O.t * 26)); const q = this.lineaPt(O, 0); O.pt.lerp(q, Math.min(1, dt * 2));
      if (Math.random() < dt * 40) { const m = this.pkt(rnd(0.12), 0.6 + u * 0.8, 0.42); ctx.fx.fire.spawn({ p: m, v: new V3(rnd(6), 14, rnd(6)), life: 0.5, s0: 3 + u * 3, s1: 1, c0: 0x9ad0ff, c1: 0x1030a0 }); } return;
    }
    if (O.t > LAD + DL) { this.oddech = null; this.oddechT = 13 + Math.random() * 11; K.setBeam(false); return; }
    if (!O.start) { O.start = true; ctx.sound('promien', this.usta(), 2); ctx.haptic(0.6, 900); ctx.flash(0.2); }
    const u = smoothstep(0, 1, (O.t - LAD) / DL), cel = this.lineaPt(O, u); O.pt.lerp(cel, Math.min(1, dt * 7));
    const m = this.usta(), e = O.pt; K.glow = 1; K.setBeam(true, m, e, S * 1.25, this.t); this.wstrzas = Math.max(this.wstrzas || 0, 1.2);
    ctx.fx.obloki.items.length < 2300 && ctx.fx.fire.spawn({ p: m, life: 0.12, s0: 8, s1: 13, c0: 0xa8d8ff, c1: 0x2050c0, klatka: 3 });
    O.acc += dt; while (O.acc > 0.07) {
      O.acc -= 0.07; const x = e.x + rnd(4), z = e.z + rnd(4), y = w.surfaceAt(x, z), p = new V3(x, y + 2, z), woda = y > w.heightAt(x, z) + 1;
      if (woda) { ctx.fx.bryzg(p, 4, 1.3); continue; }
      ctx.fx.fire.spawn({ p, life: 0.3, s0: 16, s1: 26, c0: 0xc0e4ff, c1: 0x102060, klatka: 3 }); ctx.fx.iskry(p, 3, 55, { c0: 0xd0ecff }); ctx.fx.kulaOgnia(p, 11, 2); w.paint(x, z, 17, SCORCH, 0.85);
      ctx.agents.hitRadius(x, z, 24, 'burnt', 0.9, 20); w.treesNear(x, z, 24, (t) => ctx.fire.igniteTree(t)); this.wojsko.zgniec(x, z, 26);
      if (Math.random() < 0.3) this.wybuchy.push({ t: 0.9 + Math.random() * 0.4, p: p.clone() });
      if (Math.random() < 0.12) ctx.fx.gruz.wybuch(p, 2, 40, 2.4, { kol: 0x4a4038, zar: 0.8, life: 4 });
      const L = Math.hypot(e.x - m.x, e.z - m.z), ux = (e.x - m.x) / L, uz = (e.z - m.z) / L;
      for (const b of w.buildings) { if (b.state !== 'ok' && b.state !== 'burning') continue; const l = (b.x - m.x) * ux + (b.z - m.z) * uz; if (l < 0 || l > L + 12) continue; const bok = Math.abs((b.x - m.x) * uz - (b.z - m.z) * ux); if (bok > 7 + Math.max(b.w, b.d) / 2 || m.y + (e.y - m.y) * (l / L) > b.y + b.h + 4) continue; if (Math.random() < 0.4) { this.burz(b, { x: ux, z: uz }); ctx.fx.kulaOgnia(new V3(b.x, b.y + b.h * 0.5, b.z), 20, 8); } else w.ignite(b); }
    }
  }
  lineaPt(O, u) { const x = lerp(O.a[0], O.b[0], u), z = lerp(O.a[1], O.b[1], u); return new V3(x, this.ctx.world.surfaceAt(x, z) + 3, z); }
  wybuchLinii(p) { const { ctx } = this; ctx.fx.kulaOgnia(p, 17, 7); ctx.fx.iskry(p, 7, 48); ctx.fx.gruz.wybuch(p, 3, 38, 2, { kol: 0x4a4038, life: 4 }); if (Math.random() < 0.5) ctx.sound('boom', p, 0.6); for (const b of ctx.world.buildings) if (b.state !== 'gone' && Math.hypot(b.x - p.x, b.z - p.z) < 18 + b.w / 2) ctx.world.collapse(b, 'fire'); }

  dispose() {
    this.done = true; this.k.setBeam(false); if (this.ctx.potwor === this) this.ctx.potwor = null; this.wojsko.dispose(); this.k.dispose(); this.rig.parent?.remove(this.rig);
  }
}

// ---------- wojsko: kolumna czołgów i klucze samolotów z rakietami ----------
class Wojsko {
  constructor(ctx, G) { this.ctx = ctx; this.G = G; this.cz = []; this.sam = []; this.poc = []; this.wys = false; this.lotT = 16; }
  najblizszy(p, R) { let b = null, bd = R; for (const c of this.cz) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (c.zyje && d < bd && d > 90) { bd = d; b = c; } } return b; }
  zgniec(x, z, r) { for (const c of this.cz) if (c.zyje && Math.hypot(c.x - x, c.z - z) < r) { c.zyje = false; const p = new V3(c.x, c.y + 3, c.z); this.ctx.fx.kulaOgnia(p, 13, 9); this.ctx.fx.iskry(p, 10, 45); this.ctx.fx.addSmoker(p, 22); this.ctx.sound('boom', p, 0.8); this.ctx.agents.stats.cars++; c.kat = rnd(0.5); } }
  update(dt) {
    const { ctx, G } = this, w = ctx.world, g = G.pos, naLadzie = G.faza === 'idzie' || G.faza === 'wraca';
    if (!this.wys && G.faza === 'idzie') { // dwie grupy po 4 czołgi od zachodu i północy celu
      this.wys = true; const c = G.cel; for (let i = 0; i < 8; i++) { const gr = i < 4 ? 0 : 1, x = c.x - 330 - (i % 4) * 14, z = c.z + (gr ? 190 : -110) + (i % 4) * 26; this.cz.push({ x: Math.max(-960, Math.min(960, x)), z: Math.max(-960, Math.min(960, z)), y: 0, yaw: Math.PI / 2, zyje: true, t: 3 + Math.random() * 4, kat: 0, odl: 250 + (i % 4) * 22, bok: rnd(0.5) }); } ctx.msg('Wojsko wyrusza przeciw Godzilli', '#cfe8ff');
    }
    for (const c of this.cz) {
      if (!c.zyje) { c.y = w.heightAt(c.x, c.z); continue; }
      const dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, dz) || 1, chce = Math.atan2(dx, dz); let jedz = 0;
      if (naLadzie) { if (d > c.odl + 20) jedz = 13; else if (d < c.odl - 60) jedz = -11; }
      c.yaw += Math.max(-dt, Math.min(dt, wrap(chce - c.yaw))); const nx = c.x + Math.sin(c.yaw + c.bok * 0.4) * jedz * dt, nz = c.z + Math.cos(c.yaw + c.bok * 0.4) * jedz * dt;
      const przeszk = w.surfaceAt(nx, nz) > w.heightAt(nx, nz) + 1.2 || w.slopeAt(nx, nz).s > 0.8 || w.buildings.some((b) => b.state !== 'gone' && Math.abs(b.x - nx) < b.w / 2 + 7 && Math.abs(b.z - nz) < b.d / 2 + 7);
      if (jedz && !przeszk && w.inside(nx, nz)) { c.x = nx; c.z = nz; if (Math.random() < dt * 5) ctx.fx.smoke.spawn({ p: new V3(c.x - Math.sin(c.yaw) * 9, c.y + 2, c.z - Math.cos(c.yaw) * 9), v: new V3(rnd(2), 3, rnd(2)), life: 1.5, s0: 2, s1: 7, c0: 0xa8987c, c1: 0xc8beac, a: 0.4 }); } else if (przeszk) c.bok += dt * 1.5 * (c.bok < 0 ? -1 : 1);
      c.y = w.heightAt(c.x, c.z); c.t -= dt; if (c.odrzut) c.odrzut = Math.max(0, c.odrzut - dt * 4);
      if (naLadzie && d < 430 && c.t <= 0 && Math.abs(wrap(chce - c.yaw)) < 0.25) { c.t = 3.2 + Math.random() * 3; c.odrzut = 1; const l = new V3(c.x + Math.sin(c.yaw) * 13, c.y + 8, c.z + Math.cos(c.yaw) * 13); ctx.fx.fire.spawn({ p: l, life: 0.16, s0: 5, s1: 11, c0: 0xffe0a0, c1: 0x401000, klatka: 3 }); for (let i = 0; i < 3; i++) ctx.fx.smoke.spawn({ p: l, v: new V3(Math.sin(c.yaw) * 14 + rnd(4), 4, Math.cos(c.yaw) * 14 + rnd(4)), life: 1.4, s0: 2, s1: 8, c0: 0xb8b2a8, c1: 0xd8d4ce, a: 0.5, drag: 0.2 }); this.strzel(l, 260, 0); ctx.sound('gun', l, 0.4); }
    }
    // samoloty: trójka nadlatuje co ok. 28 s, odpala rakiety, część strąca promień
    this.lotT -= dt; if (naLadzie && this.lotT <= 0 && G.lad < POBYT - 10) { this.lotT = 26 + Math.random() * 8; const a = Math.PI / 2 + rnd(0.5); for (let k = 0; k < 3; k++) { const bok = k === 0 ? 0 : k === 1 ? -1 : 1, sx = Math.sin(a), sz = Math.cos(a); this.sam.push({ x: g.x - sx * (1150 + Math.abs(bok) * 45) + sz * bok * 60, z: g.z - sz * (1150 + Math.abs(bok) * 45) - sx * bok * 60, y: g.y + G.gy + 235 + bok * 14, a, t: 0, rak: 0, f: Math.random() * 6 }); } ctx.msg('Nadlatują samoloty', '#cfe8ff'); }
    for (let i = this.sam.length - 1; i >= 0; i--) {
      const s = this.sam[i]; s.t += dt; const V = 125; s.x += Math.sin(s.a) * V * dt; s.z += Math.cos(s.a) * V * dt; const po = (g.x - s.x) * Math.sin(s.a) + (g.z - s.z) * Math.cos(s.a);
      if (s.spada) { s.vy -= 26 * dt; s.y += s.vy * dt; s.obr += dt * 3.5; if (Math.random() < dt * 30) ctx.fx.smoke.spawn({ p: new V3(s.x, s.y, s.z), life: 3, s0: 4, s1: 13, c0: 0x2a2624, c1: 0x8a847e, zar: 0.6, a: 0.5 }); const h = w.surfaceAt(s.x, s.z); if (s.y < h) { const p = new V3(s.x, h, s.z); ctx.fx.kulaOgnia(p, 20, 12); ctx.fx.gruz.wybuch(p, 8, 40, 2, { kol: 0x5a6068, zar: 0.5, life: 5 }); ctx.sound('boom', p, 1); if (w.inside(p.x, p.z)) ctx.fire.igniteNear(p.x, p.z, 18); this.sam.splice(i, 1); } continue; }
      if (po < 520 && s.rak < 2 && po > 90 && s.t > (s.nast || 0)) { s.rak++; s.nast = s.t + 0.5; this.strzel(new V3(s.x, s.y - 4, s.z), 230, 1); }
      if (po < 0) s.y += 22 * dt; if (G.oddech && G.oddech.t > 2.2 && Math.abs(po) < 330 && Math.random() < dt * 0.55) { s.spada = true; s.vy = 0; s.obr = 0; ctx.fx.kulaOgnia(new V3(s.x, s.y, s.z), 12, 8); }
      if (po < -1250) this.sam.splice(i, 1);
    }
    for (let i = this.poc.length - 1; i >= 0; i--) {
      const p = this.poc[i], c = G.pkt(p.ox, p.oy, 0.02), d = c.clone().sub(p.p), l = d.length(), kr = p.v * dt; p.t += dt;
      if (l < kr + 13 || p.t > 6) { this.poc.splice(i, 1); if (p.t <= 6) { const q = p.p.clone().addScaledVector(d, Math.max(0, l - 12) / l); ctx.fx.kulaOgnia(q, p.rak ? 11 : 7, p.rak ? 6 : 4); ctx.fx.iskry(q, 4, 30); G.blysk = Math.max(G.blysk, 0.35); if (Math.random() < 0.5) ctx.sound('boom', q, 0.3); } continue; }
      p.p.addScaledVector(d, kr / l); ctx.fx.fire.spawn({ p: p.p, v: d.multiplyScalar(60 / l), life: 0.1, s0: p.rak ? 2.4 : 1.8, s1: 1, c0: 0xffe8b0, c1: 0xff8020, smuga: 0.12 }); if (p.rak) ctx.fx.smoke.spawn({ p: p.p, life: 1.4, s0: 1.4, s1: 4.5, c0: 0xe0dcd6, c1: 0xffffff, a: 0.5 });
    }
    this.rysuj();
  }
  strzel(p, v, rak) { this.poc.push({ p: p.clone(), v, rak, t: 0, ox: rnd(0.14), oy: 0.75 + Math.random() * 0.6 }); }
  rysuj() { const R = this.ctx.wojskoRys; if (R) R.stan = this; }
  dispose() { this.cz.length = this.sam.length = this.poc.length = 0; if (this.ctx.wojskoRys) this.ctx.wojskoRys.stan = null; }
}

// Rysowanie czołgów i samolotów: modele z paczki, a przy wyłączonych — proste kształty
export class WojskoRys {
  constructor(lod, parent, dopasuj, czolgGeo) {
    this.lod = lod; this.stan = null; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new V3(); this._s = new V3(1, 1, 1);
    this.wc = lod.warstwa({ model: 'czolg', rodzic: parent, dopasuj: dopasuj(2.9, 0, 0, 0, 0), jasnosc: 3, maxPelnych: 1, maxBlisko: 8 });
    this.ws = lod.warstwa({ model: 'mysliwiec_brytyjski', rodzic: parent, dopasuj: dopasuj(2.6, 0, 0, -4, 0), jasnosc: 1.35, maxPelnych: 1, maxBlisko: 3 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 18, -3, 0, -16, 3, 0, -16, -19, 0, 0, 19, 0, 0, 0, 0, 9, 0, 0, -10, 0, 8, -17, 0, 0, -17], 3)); g.computeVertexNormals();
    this.ps = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0x8a8468, side: THREE.DoubleSide, flatShading: true }), 12); this.pc = new THREE.InstancedMesh(czolgGeo, new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true }), 12);
    for (const m of [this.ps, this.pc]) { m.count = 0; m.frustumCulled = false; m.castShadow = true; parent.add(m); }
  }
  update() {
    const jc = this.lod.aktywne(this.wc), js = this.lod.aktywne(this.ws); this.wc.zacznij(); this.ws.zacznij(); let a = 0, b = 0;
    if (this.stan) {
      const w = this.stan.ctx.world;
      for (const c of this.stan.cz) { const s = w.slopeAt(c.x, c.z), gl = s.gx * Math.sin(c.yaw) + s.gz * Math.cos(c.yaw); this._e.set(-Math.atan(gl) - (c.odrzut || 0) * 0.05, c.yaw, c.kat); this._m.compose(this._p.set(c.x, c.y, c.z), this._q.setFromEuler(this._e), this._s); const j = c.zyje ? 1 : 0.05; if (jc) this.wc.dodaj(this._m.elements, 0, j, j, j); else if (a < 12) { this.pc.setColorAt(a, new THREE.Color(j, j, j)); this.pc.setMatrixAt(a++, this._m); } }
      for (const s of this.stan.sam) { this._e.set(s.spada ? 0.5 : -0.02, s.a, s.spada ? s.obr : Math.sin(s.t + s.f) * 0.09); this._m.compose(this._p.set(s.x, s.y, s.z), this._q.setFromEuler(this._e), this._s); if (js) this.ws.dodaj(this._m.elements, 0, 1, 1, 1); else if (b < 12) this.ps.setMatrixAt(b++, this._m); }
    }
    this.pc.count = a; this.ps.count = b; if (a) { this.pc.instanceMatrix.needsUpdate = true; if (this.pc.instanceColor) this.pc.instanceColor.needsUpdate = true; } if (b) this.ps.instanceMatrix.needsUpdate = true;
  }
}
