import * as THREE from 'three';

// Dźwięki kosmicznej bitwy (generowane, w stylu filmowym — w kosmosie słychać wszystko).
export class SpaceAudio {
  constructor(camera, scene) {
    this.listener = new THREE.AudioListener(); camera.add(this.listener);
    const ctx = this.ctx = this.listener.context, sr = ctx.sampleRate;
    const B = (dur, fn) => { const n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), st = {}; for (let i = 0; i < n; i++) d[i] = fn(i / sr, st); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); if (m) for (let i = 0; i < n; i++) d[i] /= m; return b; };
    const lp = (cut) => { let y = 0; const a = Math.min(1, cut * 2 * Math.PI / sr); return () => (y += a * ((Math.random() * 2 - 1) - y)); };
    const sweep = (f0, f1, dur, k, harm) => B(dur, (t, s) => { const f = f0 * Math.pow(f1 / f0, t / dur); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) + harm * Math.sin(s.p * 2.01) + 0.25 * Math.sin(s.p * 3.7)) * Math.exp(-t * k) * Math.min(1, t * 400); });
    this.buffers = {
      laserA: sweep(1800, 260, 0.32, 9, 0.5),
      laserB: sweep(1300, 180, 0.36, 8, 0.3),
      turret: sweep(900, 140, 0.45, 6, 0.6),
      heavy: (() => { const n = lp(400); return B(1.2, (t, s) => { const f = 140 * Math.pow(0.4, t); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) * 0.8 + n() * 1.5) * Math.exp(-t * 3) * Math.min(1, t * 200); }); })(),
      boom: (() => { const n = lp(700), m = lp(90); return B(2.2, (t) => (n() * 1.2 * Math.exp(-t * 4) + m() * 3 * Math.exp(-t * 1.6)) * Math.min(1, t * 300)); })(),
      bigboom: (() => { const n = lp(400), m = lp(50); return B(5, (t) => (n() * 1.4 * Math.exp(-t * 1.5) + m() * 4 * Math.exp(-t * 0.6)) * Math.min(1, t * 100)); })(),
      hit: (() => { const n = lp(5000); return B(0.25, (t) => n() * 2 * Math.exp(-t * 22) + (Math.random() < 0.03 ? (Math.random() - 0.5) * 2 : 0)); })(),
      shield: B(0.5, (t, s) => { s.p = (s.p || 0) + 2 * Math.PI * (420 + Math.sin(t * 60) * 80) / sr; return Math.sin(s.p) * Math.exp(-t * 7) + (Math.random() - 0.5) * 0.3 * Math.exp(-t * 15); }),
      flyby: (() => { const n = lp(900); return B(1.4, (t, s) => { const f = 220 - 120 * t; s.p = (s.p || 0) + 2 * Math.PI * f / sr; const env = Math.exp(-((t - 0.55) ** 2) * 14); return (n() * 1.6 + Math.sin(s.p) * 0.5 + Math.sin(s.p * 2.03) * 0.3) * env; }); })(),
      engine: B(2, (t) => { const n = Math.random() - 0.5; return Math.sin(2 * Math.PI * 55 * t) * 0.4 + Math.sin(2 * Math.PI * 110.5 * t) * 0.25 + n * 0.35 + Math.sin(2 * Math.PI * 165 * t) * 0.1; }),
      torpedo: (() => { const n = lp(2500); return B(1.3, (t) => n() * Math.min(1, t * 20) * Math.exp(-t * 1.6) * 2 + Math.sin(2 * Math.PI * (300 + t * 500) * t) * 0.3 * Math.exp(-t * 2)); })(),
      lock: B(0.12, (t) => Math.sin(2 * Math.PI * 1760 * t) * (t < 0.1 ? 1 : 0)),
      locked: B(0.6, (t) => Math.sin(2 * Math.PI * 1760 * t) * 0.8),
      alarm: B(0.8, (t) => Math.sign(Math.sin(2 * Math.PI * (t < 0.4 ? 880 : 660) * t)) * 0.5 * Math.min(1, (0.8 - t) * 20)),
      warp: (() => { const n = lp(3000); return B(2.4, (t, s) => { const f = 60 + 2000 * Math.pow(t / 2.4, 3); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) * 0.6 + n() * 0.8) * Math.sin(Math.PI * t / 2.4); }); })(),
      launch: (() => { const n = lp(1200); return B(1.2, (t) => n() * 2 * Math.exp(-t * 2.5) * Math.min(1, t * 30)); })(),
      warn: B(0.34, (t) => Math.sin(2 * Math.PI * (t < 0.15 ? 1150 : 860) * t) * (t % 0.17 < 0.13 ? 1 : 0) * 0.8),
      missile: B(0.5, (t) => Math.sign(Math.sin(2 * Math.PI * 1900 * t)) * 0.35 * ((t * 12) % 1 < 0.55 ? 1 : 0)),
      flare: (() => { const n = lp(4000); return B(0.9, (t) => n() * 1.5 * Math.exp(-t * 3) + Math.sin(2 * Math.PI * 300 * t) * Math.exp(-t * 30) * 0.8); })(),
      pistol: sweep(2600, 500, 0.18, 18, 0.4),
      zap: sweep(1500, 300, 0.2, 14, 0.6),
      button: B(0.2, (t) => Math.sin(2 * Math.PI * 900 * t) * Math.exp(-t * 25) + Math.sin(2 * Math.PI * 1350 * t) * Math.exp(-t * 20) * (t > 0.08 ? 1 : 0)),
      klaxon: B(1.2, (t) => (Math.sign(Math.sin(2 * Math.PI * 420 * t)) * 0.4 + Math.sin(2 * Math.PI * 630 * t) * 0.3) * Math.min(1, t * 30) * Math.min(1, (1.2 - t) * 6) * (t < 0.55 || t > 0.65 ? 1 : 0)),
      step: (() => { const n = lp(600); return B(0.12, (t) => n() * 2 * Math.exp(-t * 50)); })(),
      // miecz świetlny
      hum: B(2, (t) => { const w = Math.sin(2 * Math.PI * 0.5 * t); return Math.sin(2 * Math.PI * 92 * t) * 0.55 + Math.sin(2 * Math.PI * 184.5 * t + w) * 0.3 + Math.sin(2 * Math.PI * 277 * t) * 0.1 + (Math.random() - 0.5) * 0.06; }),
      swing: (() => { const n = lp(1400); return B(0.45, (t, s) => { const f = 150 + 260 * Math.sin(Math.PI * t / 0.45); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) * 0.7 + Math.sin(s.p * 2.02) * 0.3 + n() * 0.8) * Math.sin(Math.PI * t / 0.45); }); })(),
      clash: (() => { const n = lp(6000); return B(0.7, (t, s) => { s.p = (s.p || 0) + 2 * Math.PI * (620 + Math.random() * 400) / sr; return (n() * 1.6 * Math.exp(-t * 9) + Math.sin(s.p) * 0.6 * Math.exp(-t * 5) + (Math.random() < 0.08 ? (Math.random() - 0.5) * 1.5 : 0) * Math.exp(-t * 6)); }); })(),
      deflect: (() => { const n = lp(5000); return B(0.3, (t, s) => { s.p = (s.p || 0) + 2 * Math.PI * (1400 - 2200 * t) / sr; return Math.sin(s.p) * Math.exp(-t * 12) + n() * Math.exp(-t * 25); }); })(),
      ignite: B(0.7, (t, s) => { const f = 60 + 220 * Math.min(1, t / 0.35); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) * 0.7 + Math.sin(s.p * 2.01) * 0.3 + (Math.random() - 0.5) * 0.4 * Math.exp(-t * 6)) * Math.min(1, t * 30) * Math.min(1, (0.7 - t) * 5); }),
      retract: B(0.45, (t, s) => { const f = 260 - 210 * (t / 0.45); s.p = (s.p || 0) + 2 * Math.PI * f / sr; return (Math.sin(s.p) * 0.7 + Math.sin(s.p * 2.01) * 0.3) * Math.min(1, t * 40) * (1 - t / 0.45); }),
      cut: (() => { const n = lp(3000); return B(0.6, (t, s) => { s.p = (s.p || 0) + 2 * Math.PI * (300 - 200 * t) / sr; return n() * 1.4 * Math.exp(-t * 6) + Math.sin(s.p) * 0.5 * Math.exp(-t * 4); }); })(),
      land: (() => { const n = lp(800); return B(1.6, (t, s) => { s.p = (s.p || 0) + 2 * Math.PI * (180 - 80 * t) / sr; return (n() * 1.2 + Math.sin(s.p) * 0.4) * Math.sin(Math.PI * t / 1.6); }); })(),
    };
    this.pool = [];
    for (let i = 0; i < 28; i++) { const a = new THREE.PositionalAudio(this.listener); a.setDistanceModel('inverse'); a.setRolloffFactor(1); scene.add(a); this.pool.push(a); }
    this.next = 0; this.last = {}; this.flat = [0, 1, 2, 3].map(() => new THREE.Audio(this.listener)); this.fi = 0; this.loops = {};
  }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume(); }
  get ok() { return this.ctx.state === 'running'; }
  play(name, pos, vol = 1, rate = 1, ref = 30, gap = 0.03) {
    if (!this.ok) return;
    const now = this.ctx.currentTime; if (now - (this.last[name] || 0) < gap) return; this.last[name] = now;
    const a = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    if (a.isPlaying) a.stop();
    a.setBuffer(this.buffers[name]); a.setRefDistance(ref); a.setVolume(vol); a.playbackRate = rate * (0.94 + Math.random() * 0.12);
    a.position.copy(pos); a.updateMatrixWorld(); a.play();
  }
  ui(name, vol = 1, rate = 1) { if (!this.ok) return; const a = this.flat[this.fi]; this.fi = (this.fi + 1) % this.flat.length; if (a.isPlaying) a.stop(); a.setBuffer(this.buffers[name]); a.setVolume(vol); a.playbackRate = rate; a.play(); }
  loop(key, name, vol, rate = 1) {
    if (!this.ok) return;
    let a = this.loops[key];
    if (!a) { a = this.loops[key] = new THREE.Audio(this.listener); a.setBuffer(this.buffers[name]); a.setLoop(true); }
    a.setVolume(vol); a.playbackRate = rate;
    if (vol > 0.001 && !a.isPlaying) a.play();
    if (vol <= 0.001 && a.isPlaying) a.pause();
  }
}
