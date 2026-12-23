import * as THREE from 'three';

// Dźwięki bitwy z prawdziwych nagrań (assets/medieval/dzwieki — 0 A.D., Wildfire Games, CC BY-SA 3.0).
// Wszystkie nagrania leżą w jednym pliku; json mówi, gdzie które się zaczyna. Każdy dźwięk ma swoje miejsce na mapie,
// a im dalej, tym jest cichszy i bardziej stłumiony. Gdzie trwa walka, tam narasta zgiełk.
const URL_ = './assets/medieval/dzwieki/bitwa';
const MAX = 26;
// grupa: [głośność, najkrótszy odstęp między dwoma takimi dźwiękami (s), zasięg ×]
const G = {
  miecz: [0.8, 0.05, 1.2], tarczaM: [0.7, 0.05, 1.1], tarczaD: [0.85, 0.05, 1], zamach: [0.6, 0.09, 0.7], pchniecie: [0.6, 0.09, 0.7], cialo: [0.8, 0.07, 0.6],
  zgon: [0.85, 0.12, 1.4], jek: [0.6, 0.15, 1], okrzyk: [0.7, 0.35, 1.5], luk: [0.55, 0.05, 0.7], swist: [0.7, 0.12, 0.5], grot: [0.5, 0.06, 0.6], strzala: [0.7, 0.06, 0.9],
  kon: [0.8, 0.5, 1.8], konZgon: [0.9, 0.3, 1.8], parsk: [0.5, 1, 0.8], katapulta: [1, 0.1, 2.2], skrzyp: [0.5, 1.2, 1], kamien: [1.3, 0.08, 3], rog: [0.7, 2, 6], szarza: [1.2, 1.2, 3],
};
const los = (a) => a[(Math.random() * a.length) | 0];

export class Dzwieki {
  constructor(camera) {
    this.listener = new THREE.AudioListener(); camera.add(this.listener);
    const c = this.ctx = this.listener.context, m = this.bus = c.createGain(), k = c.createDynamicsCompressor();
    k.threshold.value = -16; k.knee.value = 14; k.ratio.value = 5; k.attack.value = 0.004; k.release.value = 0.2; m.connect(k); const w = c.createGain(); w.gain.value = 1.75; k.connect(w); w.connect(this.listener.getInput());
    this.graja = []; this.ost = {}; this.blisko = false; this.cam = new THREE.Vector3(); this._v = new THREE.Vector3(); this.ile = {};
    this.zar = [0, 1, 2].map((i) => ({ p: new THREE.Vector3(), moc: 0, petla: i === 1 ? 'P_zgielk2' : 'P_zgielk', rate: [1, 0.94, 1.05][i] })); this.marsz = Array.from({ length: 4 }, () => ({ sq: null, typ: '', g: 0 }));
    Promise.all([fetch(URL_ + '.json').then((r) => r.json()), fetch(URL_ + '.ogg').then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b))]).then(([j, b]) => { this.spis = j; this.buf = b; }).catch((e) => console.warn('Brak dźwięków bitwy', e));
  }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume(); }
  get gotowe() { return !!this.buf && this.ctx.state === 'running'; }

  // bliski (widok żołnierza 1:1) i stołowy (makieta) różnią się zasięgiem i głośnością
  _lancuch(d, zas) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), p = c.createPanner(); f.type = 'lowpass'; f.Q.value = 0.3; f.connect(g); g.connect(p); p.connect(this.bus);
    p.distanceModel = 'inverse'; p.panningModel = this.blisko && d < 10 ? 'HRTF' : 'equalpower'; p.refDistance = this.blisko ? 4 * zas : 0.55; p.rolloffFactor = 1.1; f.frequency.value = this._tlum(d); return { f, g, p };
  }
  _tlum(d) { return this.blisko ? 650 + 17000 * Math.exp(-d / 38) : 2600 + 14000 * Math.exp(-d / 1.6); }
  _gdzie(p, v) { if (p.positionX) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; } else p.setPosition(v.x, v.y, v.z); }

  // jednorazowy dźwięk; w: punkt w świecie
  play(grupa, w, glos = 1, rate = 1) {
    const o = G[grupa]; if (!this.gotowe || !o) return; const c = this.ctx, t = c.currentTime; if (t - (this.ost[grupa] ?? -9) < o[1]) return;
    const d = w.distanceTo(this.cam), ref = this.blisko ? 4 * o[2] : 0.55, v = o[0] * glos * (this.blisko ? 1 : 0.42), slych = v * ref / (ref + 1.1 * Math.max(0, d - ref)); if (slych < 0.018) return;
    if (this.graja.length >= MAX) { let q = null; for (const g of this.graja) if (!q || g.slych < q.slych) q = g; if (q.slych >= slych) return; try { q.s.stop(); } catch { /* już skończył */ } this.graja.splice(this.graja.indexOf(q), 1); }
    this.ost[grupa] = t; this.ile[grupa] = (this.ile[grupa] || 0) + 1; const [od, dl] = los(this.spis[grupa]), s = c.createBufferSource(); s.buffer = this.buf; s.playbackRate.value = rate * (0.93 + Math.random() * 0.14);
    const l = this._lancuch(d, o[2]); s.connect(l.f); l.g.gain.value = v * (0.85 + Math.random() * 0.3); this._gdzie(l.p, w); s.start(t + (this.blisko ? Math.min(0.8, d / 340) : 0), od, dl); const e = { s, slych }; this.graja.push(e);
    s.onended = () => { const i = this.graja.indexOf(e); if (i >= 0) this.graja.splice(i, 1); l.p.disconnect(); };
  }
  _petla(nazwa, zas, rate = 1) { const [od, dl] = this.spis[nazwa][0], s = this.ctx.createBufferSource(), l = this._lancuch(0, zas); s.buffer = this.buf; s.loop = true; s.loopStart = od; s.loopEnd = od + dl; s.playbackRate.value = rate; s.connect(l.f); l.g.gain.value = 0; s.start(0, od + Math.random() * dl * 0.9); return { s, ...l, zas }; }
  _ustaw(l, w, moc) { const t = this.ctx.currentTime, d = w.distanceTo(this.cam); l.g.gain.setTargetAtTime(moc, t, 0.25); l.f.frequency.setTargetAtTime(this._tlum(d * 0.8), t, 0.2); l.p.refDistance = this.blisko ? 4 * l.zas : 0.55; this._gdzie(l.p, w); }
  _koniec(l) { try { l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); l.s.stop(this.ctx.currentTime + 0.8); l.s.onended = () => l.p.disconnect(); } catch { /* nic */ } }

  // walka w punkcie mapy (m): podgrzewa najbliższe ognisko zgiełku
  walka(x, y, z, ile = 0.05) {
    let b = null, bd = 45, s = this.zar[0]; for (const o of this.zar) { const d = Math.hypot(o.p.x - x, o.p.z - z); if (o.moc > 0.02 && d < bd) { b = o; bd = d; } if (o.moc < s.moc) s = o; }
    if (!b) { if (s.moc > 0.12) return; b = s; b.moc = 0; b.p.set(x, y, z); } b.p.lerp(this._v.set(x, y, z), 0.08); b.moc = Math.min(1.25, b.moc + ile);
  }

  // co klatkę: tła (zgiełk, marsz, tętent, wiatr); m: { army, field, swiat(p), gra, speed, avatar, K }
  update(dt, m) {
    this.blisko = m.avatar; m.kamera.getWorldPosition(this.cam); if (!this.gotowe) return; const cicho = m.gra ? 1 : 0, st = this.blisko ? 1 : 0.5;
    if (!this.wiatr) { const [od, dl] = this.spis.P_wiatr[0], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf; s.loop = true; s.loopStart = od; s.loopEnd = od + dl; g.gain.value = 0; s.connect(g); g.connect(this.bus); s.start(0, od); this.wiatr = g; }
    this.wiatr.gain.setTargetAtTime(this.blisko ? 0.55 : 0.16, this.ctx.currentTime, 0.6);
    for (const o of this.zar) {
      o.moc *= Math.exp(-dt * 0.55 * (cicho ? Math.max(0.6, m.speed) : 3)); if (o.moc > 0.03 && !o.l) o.l = this._petla(o.petla, 4.5, o.rate); if (!o.l) continue;
      if (o.moc < 0.01) { this._koniec(o.l); o.l = null; continue; } this._ustaw(o.l, m.swiat(this._v.copy(o.p)), Math.min(1, o.moc) * 0.95 * st * cicho);
    }
    // kto maszeruje najbliżej: do 4 oddziałów naraz
    const kand = []; if (cicho) for (const sq of m.army.squads) {
      let n = 0, v = 0, x = 0, z = 0; for (const s of sq.soldiers) if (s.state === 'alive') { n++; if (n <= 8) { v += Math.hypot(s.vx, s.vz); x += s.x; z += s.z; } } if (!n) continue; const k = Math.min(8, n); v /= k * m.K; if (v < 0.5) continue; x /= k; z /= k;
      const w = m.swiat(new THREE.Vector3(x, m.field.heightAt(x, z) + 1, z)), typ = sq.type === 'cav' ? 'P_tetent' : v > 2.3 ? 'P_bieg' : 'P_marsz'; if (sq.type === 'cat') { if (Math.random() < dt * 0.7) this.play('skrzyp', w); continue; }
      kand.push({ sq, w, typ, d: w.distanceTo(this.cam), g: Math.min(1, 0.35 + n / 26) * (typ === 'P_tetent' ? (v > 4 ? 1.1 : 0.5) : 0.8), rate: typ === 'P_tetent' ? THREE.MathUtils.clamp(v / 6, 0.72, 1.08) : typ === 'P_bieg' ? 1.02 : 0.96 });
    }
    kand.sort((a, b) => a.d - b.d); kand.length = Math.min(4, kand.length);
    for (const e of this.marsz) { const k = e.l && kand.find((q) => q.sq === e.sq && q.typ === e.typ); if (k) { this._ustaw(e.l, k.w, k.g * st); e.l.s.playbackRate.setTargetAtTime(k.rate, this.ctx.currentTime, 0.3); k.ma = true; } else if (e.l) { this._koniec(e.l); e.l = null; e.sq = null; } }
    for (const k of kand) if (!k.ma) { const e = this.marsz.find((q) => !q.l); if (!e) break; e.sq = k.sq; e.typ = k.typ; e.l = this._petla(k.typ, k.typ === 'P_tetent' ? 3 : 1.6, k.rate); this._ustaw(e.l, k.w, k.g * st); }
  }
}

// podpięcie zdarzeń bitwy
export function podepnijBitwe(dz, { army, field, swiat, gracz }) {
  const v = new THREE.Vector3(), w = (s, h = 2) => swiat(v.set(s.x, field.heightAt(s.x, s.z) + h, s.z)), kon = (s) => s.type === 'cav';
  army.onCios = (s, t, trafil, sila) => {
    dz.walka(s.x, field.heightAt(s.x, s.z) + 2, s.z, 0.09); const r = Math.random(), p = w(t), tarcza = t.type === 'sword' || kon(t);
    if (!trafil) { dz.play(r < 0.62 ? 'miecz' : r < 0.8 && tarcza ? 'tarczaM' : s.type === 'sword' ? 'zamach' : 'pchniecie', p); return; }
    if (tarcza && r < 0.45) dz.play(r < 0.26 ? 'tarczaD' : 'tarczaM', p); else if (r < 0.62) dz.play('miecz', p); else dz.play('cialo', p);
    if (sila) { dz.play('tarczaD', p, 1.3, 0.8); if (Math.random() < 0.4) dz.play('kon', w(s)); } else if (Math.random() < 0.14) dz.play('jek', p);
  };
  army.onDeath = (t) => { if (t.type === 'cat') { dz.play('kamien', w(t), 0.6, 1.2); return; } const r = Math.random(); dz.walka(t.x, field.heightAt(t.x, t.z) + 2, t.z, 0.03); if (kon(t) && r < 0.8) dz.play('konZgon', w(t)); if (r < 0.75) dz.play('zgon', w(t)); else dz.play('jek', w(t)); t.dzwUpadek = false; };
  army.onUpadek = (t) => { dz.play('cialo', w(t, 0.3), 0.8, 0.8); if (t.type !== 'bow') dz.play('tarczaM', w(t, 0.3), 0.35, 0.9); };
  army.onLuk = (s) => dz.play('luk', w(s));
  army.onStrzala = (p, co, v0) => { const q = swiat(v.copy(p)); dz.play(co === 'ziemia' ? 'grot' : co === 'tarcza' ? 'strzala' : 'cialo', q, co === 'ziemia' ? 0.8 : 0.7); if (v0 && gracz() && q.distanceTo(dz.cam) < 7) dz.play('swist', q); };
  army.onSzarza = (sq, x, z) => { const p = swiat(v.set(x, field.heightAt(x, z) + 2, z)); dz.play('szarza', p, sq.type === 'cav' ? 0.8 : 1); if (sq.type === 'cav') dz.play('kon', p); };
  army.onUcieczka = (sq, x, z) => dz.play('okrzyk', swiat(v.set(x, field.heightAt(x, z) + 2, z)), 1.2, 1.1);
  army.onImpact = (p) => dz.play('kamien', swiat(v.copy(p)));
  army.onLaunch = (p) => dz.play('katapulta', swiat(v.copy(p)));
}
