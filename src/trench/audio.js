import * as THREE from 'three';

// Dźwięki generowane proceduralnie (bez plików).
export class TrenchAudio {
  constructor(camera, scene) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    const ctx = this.listener.context;
    this.ctx = ctx;
    const B = (dur, fn) => { const sr = ctx.sampleRate, n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); const st = {}; for (let i = 0; i < n; i++) d[i] = fn(i / sr, st); return b; };
    const noiseLP = (cut) => { let lp = 0; const a = Math.min(1, cut * 2 * Math.PI / ctx.sampleRate); return () => (lp += a * ((Math.random() * 2 - 1) - lp)); };
    const shot = (dur, cut, thump, decay, crack) => { const n1 = noiseLP(cut), n2 = noiseLP(cut * 0.35); return B(dur, (t) => Math.tanh(((n1() * 2.2 + n2() * 1.5) * Math.exp(-t * decay) * Math.min(1, t * 2000) + Math.sin(2 * Math.PI * thump * t) * Math.exp(-t * 18) * 0.8 + (t < 0.006 ? (Math.random() * 2 - 1) * crack : 0)) * 1.6) * 0.85); };
    this.buffers = {
      rifle: shot(0.55, 4200, 95, 11, 1.0),
      pistol: shot(0.4, 3600, 130, 14, 0.8),
      far: shot(1.2, 1300, 60, 4.5, 0.2),
      sniper: shot(1.6, 5000, 70, 3.2, 1.0),
      gl: (() => { const n = noiseLP(500); return B(0.6, (t) => Math.tanh((Math.sin(2 * Math.PI * (90 - t * 60) * t) * Math.exp(-t * 9) * 1.4 + n() * 2 * Math.exp(-t * 14)) * 1.5) * 0.8); })(),
      bolt: B(0.45, (t) => { const k = (u) => (u > 0 && u < 0.008 ? (Math.random() * 2 - 1) : 0) + (u > 0 ? Math.sin(2 * Math.PI * 1100 * u) * Math.exp(-u * 120) * 0.5 : 0); return k(t) * 0.8 + k(t - 0.18) + k(t - 0.3) * 0.6; }),
      boom: shot(2.4, 900, 42, 2.0, 0.6),
      thunder: shot(4, 350, 30, 1.1, 0),
      click: B(0.05, (t) => (t < 0.004 ? (Math.random() * 2 - 1) : 0) + Math.sin(2 * Math.PI * 2400 * t) * Math.exp(-t * 300) * 0.6),
      magout: B(0.18, (t) => (t < 0.005 ? (Math.random() * 2 - 1) * 0.8 : 0) + Math.sin(2 * Math.PI * 900 * t) * Math.exp(-t * 60) * 0.4 + Math.sin(2 * Math.PI * 1800 * (t - 0.06)) * (t > 0.06 ? Math.exp(-(t - 0.06) * 120) : 0) * 0.3),
      magin: B(0.22, (t) => { const k = (u) => (u > 0 && u < 0.006 ? (Math.random() * 2 - 1) : 0) + (u > 0 ? Math.sin(2 * Math.PI * 1400 * u) * Math.exp(-u * 160) * 0.5 : 0); return k(t) * 0.8 + k(t - 0.11); }),
      pin: B(0.25, (t) => Math.sin(2 * Math.PI * (3000 - t * 4000) * t) * Math.exp(-t * 18) * 0.35 + (t < 0.01 ? (Math.random() * 2 - 1) * 0.6 : 0)),
      whiz: (() => { const n = noiseLP(5000); return B(0.35, (t) => n() * 2 * Math.sin(Math.PI * Math.min(1, t / 0.35)) ** 2 * (1 + Math.sin(2 * Math.PI * (900 - t * 1500) * t) * 0.6)); })(),
      snap: (() => { const n = noiseLP(7000); return B(0.12, (t) => n() * 3 * Math.exp(-t * 60) + (t < 0.003 ? (Math.random() * 2 - 1) : 0)); })(),
      dirt: (() => { const n = noiseLP(1800); return B(0.3, (t) => n() * 2.2 * Math.exp(-t * 18)); })(),
      flesh: (() => { const n = noiseLP(900); return B(0.25, (t) => n() * 2.5 * Math.exp(-t * 25) + Math.sin(2 * Math.PI * 110 * t) * Math.exp(-t * 30) * 0.6); })(),
      hurt: B(0.5, (t) => Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 9) + Math.sin(2 * Math.PI * 70 * (t - 0.2)) * (t > 0.2 ? Math.exp(-(t - 0.2) * 12) : 0) * 0.7),
      clang: B(0.35, (t) => (Math.sin(2 * Math.PI * 1250 * t) * 0.5 + Math.sin(2 * Math.PI * 1870 * t) * 0.35 + (Math.random() - 0.5) * 0.3 * Math.exp(-t * 60)) * Math.exp(-t * 12)),
      stab: (() => { const n = noiseLP(1200); return B(0.3, (t) => n() * 2 * Math.exp(-t * 14) + Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 20) * 0.5); })(),
      hitmark: B(0.09, (t) => (Math.sin(2 * Math.PI * 3100 * t) * 0.5 + Math.sin(2 * Math.PI * 4650 * t) * 0.3 + Math.sin(2 * Math.PI * 6900 * t) * 0.15) * Math.exp(-t * 70) + (t < 0.004 ? (Math.random() - 0.5) * 0.9 : 0)),
      hitkill: B(0.22, (t) => { const a = (u) => (u > 0 ? (Math.sin(2 * Math.PI * 2600 * u) * 0.5 + Math.sin(2 * Math.PI * 3900 * u) * 0.3) * Math.exp(-u * 45) : 0); return a(t) + a(t - 0.075) * 0.9; }),
      // gwizdek oficera (początek fali)
      whistle: B(1.6, (t) => { const env = Math.min(1, t * 20) * (t < 0.55 ? 1 : t < 0.7 ? 0 : t < 1.5 ? 1 : 0) * 0.5; const f = 2950 + Math.sin(2 * Math.PI * 38 * t) * 120; return Math.sin(2 * Math.PI * f * t) * env * (0.8 + 0.2 * Math.random()); }),
      // minigun: ~45 strzałów/s, pętla
      minigun: (() => { const n = noiseLP(3000); return B(1, (t) => { const ph = (t * 45) % 1; return Math.tanh((n() * 2.4 * Math.exp(-ph * 9) + Math.sin(2 * Math.PI * 85 * t) * 0.3 + Math.sin(2 * Math.PI * 270 * t) * 0.15) * 1.6) * 0.8; }); })(),
      spin: B(1, (t) => (Math.sin(2 * Math.PI * 180 * t) * 0.2 + Math.sin(2 * Math.PI * 361 * t) * 0.12 + (Math.random() - 0.5) * 0.08)),
      steam: (() => { const n = noiseLP(6000); return B(2.2, (t) => n() * 1.5 * Math.min(1, t * 8) * Math.exp(-t * 1.2)); })(),
      wind: (() => { const n = noiseLP(400), m = noiseLP(1.2); return B(6, (t) => n() * 1.8 * (0.6 + m() * 6) * Math.min(1, t, 6 - t)); })(),
      // świst nadlatującego pocisku artyleryjskiego (opadający ton, narasta)
      incoming: B(1.7, (t, st) => { const f = 1250 - 650 * (t / 1.7); st.ph = (st.ph || 0) + 2 * Math.PI * f / ctx.sampleRate; return (Math.sin(st.ph) * 0.7 + (Math.random() - 0.5) * 0.15) * (t / 1.7) ** 1.6 * 0.6; }),
      // krótki sygnał radiowy
      radio: B(0.5, (t) => { const on = (t < 0.12) || (t > 0.2 && t < 0.32); return on ? (Math.sin(2 * Math.PI * 1050 * t) * 0.35 + (Math.random() - 0.5) * 0.08) : (Math.random() - 0.5) * 0.06 * Math.exp(-(t - 0.32) * 10); }),
      woosh: (() => { const n = noiseLP(2500); return B(0.35, (t) => n() * 2 * Math.sin(Math.PI * t / 0.35)); })(),
      ckm: (() => { const n = noiseLP(2600), m = noiseLP(700); return B(1, (t) => { const ph = (t * 13) % 1; return Math.tanh((n() * 2.6 * Math.exp(-ph * 7) + m() * 2.4 * Math.exp(-ph * 3.5) + Math.sin(2 * Math.PI * 78 * t) * 0.35 * Math.exp(-ph * 4)) * 1.7) * 0.85; }); })(),
      // łódź: terkot silnika wysokoprężnego i szum wody
      silnik: (() => { const n = noiseLP(500), w = noiseLP(1500); return B(2, (t) => { const ph = (t * 21) % 1; return (Math.sin(2 * Math.PI * 42 * t) * 0.4 + Math.sin(2 * Math.PI * 84 * t + 1) * 0.22 + n() * 2.2 * Math.exp(-ph * 5)) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 3 * t)) * 0.6 + w() * 0.35; }); })(),
      rampa: (() => { const n = noiseLP(2500); return B(1.3, (t) => { const k = (u) => (u > 0 ? (Math.sin(2 * Math.PI * 310 * u) * 0.5 + Math.sin(2 * Math.PI * 523 * u) * 0.35 + Math.sin(2 * Math.PI * 95 * u) * 0.8) * Math.exp(-u * 9) + n() * 1.4 * Math.exp(-u * 16) : 0); return Math.tanh(k(t) * 1.3 + k(t - 0.16) * 0.5) * 0.8; }); })(),
      plusk: (() => { const n = noiseLP(1700), m = noiseLP(500); return B(1.6, (t) => (n() * 1.3 * Math.exp(-t * 4) + m() * 2.4 * Math.exp(-t * 2.2)) * Math.min(1, t * 60)); })(),
      morze: (() => { const n = noiseLP(900), m = noiseLP(260); return B(10, (t) => { const f = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 5), g = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 10 + 1.3); return (n() * (0.25 + f * f * 0.9) + m() * (0.5 + g)) * 0.9 * Math.min(1, t * 2, (10 - t) * 2); }); })(),
      heart: B(1, (t) => { const k = (u) => (u > 0 ? Math.sin(2 * Math.PI * 50 * u) * Math.exp(-u * 22) : 0); return k(t) + k(t - 0.22) * 0.7; }),
    };
    this.pool = [];
    for (let i = 0; i < 20; i++) {
      const a = new THREE.PositionalAudio(this.listener);
      a.setRefDistance(2); a.setRolloffFactor(1.1); a.setDistanceModel('inverse');
      scene.add(a); this.pool.push(a);
    }
    this.next = 0;
    this.flat = Array.from({ length: 6 }, () => new THREE.Audio(this.listener)); this.fi = 0;
    this.loops = {};
  }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume(); }
  get ok() { return this.ctx.state === 'running'; }
  play(name, pos, vol = 1, rate = 1, ref = 2) {
    if (!this.ok) return;
    const a = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
    if (a.isPlaying) a.stop();
    a.setBuffer(this.buffers[name]); a.setVolume(vol); a.setRefDistance(ref); a.playbackRate = rate * (0.94 + Math.random() * 0.12);
    a.position.copy(pos); a.updateMatrixWorld(); this._ustawPanner(a, pos); a.play();
  }
  // three przesuwa źródło tylko wtedy, gdy już gra — bez tego początek każdego strzału brzmiał z miejsca poprzedniego dźwięku z tej samej puli
  _ustawPanner(a, pos) { const pn = a.panner, t = a.context.currentTime; if (!pn) return; if (pn.positionX) { pn.positionX.cancelScheduledValues(t); pn.positionX.setValueAtTime(pos.x, t); pn.positionY.cancelScheduledValues(t); pn.positionY.setValueAtTime(pos.y, t); pn.positionZ.cancelScheduledValues(t); pn.positionZ.setValueAtTime(pos.z, t); } else pn.setPosition(pos.x, pos.y, pos.z); }
  // krzyki rannych z nagrań (assets/okopy — 0 A.D., Wildfire Games, CC BY-SA 3.0); wczytywane dopiero po starcie gry
  wczytajGlosy() { if (this.glosy) return; this.glosy = {}; const U = './assets/okopy/glosy'; Promise.all([fetch(U + '.json').then((r) => r.json()), fetch(U + '.ogg').then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b))]).then(([spis, buf]) => { this.glosy = { spis, buf }; }).catch((e) => console.warn('Brak nagrań głosów', e)); }
  glos(grupa, pos, vol = 1, rate = 1) {
    const L = this.glosy?.spis?.[grupa]; if (!this.ok || !L) return; const [od, dl] = L[(Math.random() * L.length) | 0], a = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length; if (a.isPlaying) a.stop();
    a.setBuffer(this.glosy.buf); a.offset = od; a.duration = dl; a.setVolume(vol); a.setRefDistance(4); a.playbackRate = rate * (0.92 + Math.random() * 0.16); a.position.copy(pos); a.updateMatrixWorld(); this._ustawPanner(a, pos); a.play(); a.offset = 0; a.duration = undefined;
  }
  usunPetle(przed) { for (const k of Object.keys(this.loops)) if (k.startsWith(przed)) { const a = this.loops[k]; if (a.isPlaying) a.stop(); a.removeFromParent(); a.disconnect?.(); delete this.loops[k]; } }
  // bez przestrzeni (w głowie gracza)
  ui(name, vol = 1, rate = 1) {
    if (!this.ok) return;
    const a = this.flat[this.fi]; this.fi = (this.fi + 1) % this.flat.length;
    if (a.isPlaying) a.stop();
    a.setBuffer(this.buffers[name]); a.setVolume(vol); a.playbackRate = rate; a.play();
  }
  // pętle (minigun, wiatr, serce)
  loop(key, name, obj, vol, ref = 3) {
    if (!this.ok) return;
    let a = this.loops[key];
    if (!a) { a = this.loops[key] = obj ? new THREE.PositionalAudio(this.listener) : new THREE.Audio(this.listener); if (obj) { a.setRefDistance(ref); obj.add(a); } a.setBuffer(this.buffers[name]); a.setLoop(true); }
    a.setVolume(vol);
    if (vol > 0.001 && !a.isPlaying) a.play();
    if (vol <= 0.001 && a.isPlaying) a.pause();
  }
}
