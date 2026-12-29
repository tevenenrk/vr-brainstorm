// Muzyka do walki liczona w przeglądarce: perkusja, bas i krótkie akordy w pętli ośmiu taktów. Dwie warstwy: spokojna i bojowa.
const TEMPO = 104, KROK = 60 / TEMPO / 4, TAKTY = 8, N = TAKTY * 16;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
async function warstwa(sr, bojowa) {
  const dl = N * KROK, c = new OfflineAudioContext(2, Math.ceil(dl * sr), sr), out = c.createGain(); out.gain.value = 0.8; out.connect(c.destination);
  const szum = c.createBuffer(1, sr, sr), d = szum.getChannelData(0); let z = 9; for (let i = 0; i < sr; i++) { z = (z * 16807) % 2147483647; d[i] = z / 1073741823 - 1; }
  const obw = (t, a, g, l) => { const q = c.createGain(); q.gain.setValueAtTime(0.0001, t); q.gain.linearRampToValueAtTime(g, t + a); q.gain.exponentialRampToValueAtTime(0.0001, t + l); return q; };
  const nuta = (typ, f, t, l, g, fil, q = 1, pan = 0) => { const o = c.createOscillator(), e = obw(t, 0.006, g, l), w = c.createBiquadFilter(), p = c.createStereoPanner(); o.type = typ; o.frequency.value = f; w.type = 'lowpass'; w.Q.value = q; w.frequency.setValueAtTime(fil, t); w.frequency.exponentialRampToValueAtTime(Math.max(80, fil * 0.25), t + l); p.pan.value = pan; o.connect(w).connect(e).connect(p).connect(out); o.start(t); o.stop(Math.min(dl, t + l + 0.02)); };
  const stopa = (t, g) => { const o = c.createOscillator(), e = obw(t, 0.002, g, 0.28); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); o.connect(e).connect(out); o.start(t); o.stop(Math.min(dl, t + 0.3)); };
  const sz = (t, l, g, typ, f, pan = 0) => { const s = c.createBufferSource(), w = c.createBiquadFilter(), e = obw(t, 0.001, g, l), p = c.createStereoPanner(); s.buffer = szum; w.type = typ; w.frequency.value = f; p.pan.value = pan; s.connect(w).connect(e).connect(p).connect(out); s.start(t, (t * 7) % 0.6, l + 0.02); };
  const BAS = [40, 40, 43, 38, 40, 40, 45, 47], RYF = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = i * KROK, k = i % 16, m = (i / 16) | 0, b = BAS[m];
    // warstwa szefa (dokładana do bojowej): stopa na każdą ćwierćnutę, niski bas szesnastkami i narastający, niepokojący akord
    if (bojowa === 2) {
      if (k === 4 || k === 12) stopa(t, 0.6); if (k % 2 === 0 || m % 2 && k > 11) nuta('sawtooth', hz(b - 12 + (k % 8 === 6 ? 3 : 0)), t, 0.11, 0.2, 520 + 60 * (k % 8), 8); if (k % 4 === 2) sz(t, 0.07, 0.11, 'highpass', 9500, 0.4);
      if (k === 0) for (const [j, q] of [0, 1, 7].entries()) nuta('sawtooth', hz(b + 24 + q), t, KROK * 16, 0.022 + 0.004 * (m % 4), 900 + 300 * (m % 4), 2, j * 0.6 - 0.6); if (m % 4 === 3 && k >= 8) sz(t, 0.09, 0.05 + 0.02 * (k - 8), 'bandpass', 1400 + k * 180, -0.3); continue;
    }
    if (!bojowa) { if (RYF[k]) nuta('sawtooth', hz(b - (k === 13 ? 0 : 12)), t, 0.24, 0.26, 620, 6); if (k % 4 === 2) sz(t, 0.05, 0.05, 'highpass', 7000, 0.3); if (k === 0) for (const [j, q] of [0, 7, 12, 15].entries()) nuta('triangle', hz(b + 12 + q), t, KROK * 15, 0.045, 1200, 1, j * 0.4 - 0.6); if (k === 0) stopa(t, 0.4); }
    else {
      if (k === 0 || k === 8 || k === 10 || (m % 2 && k === 14)) stopa(t, 0.7); if (k === 4 || k === 12) { sz(t, 0.19, 0.4, 'bandpass', 1900); sz(t, 0.09, 0.2, 'highpass', 4500); nuta('triangle', 190, t, 0.1, 0.28, 900); } sz(t, k % 4 === 2 ? 0.11 : 0.035, k % 2 ? 0.05 : 0.09, 'highpass', 8200, k % 2 ? 0.35 : -0.2);
      if ([0, 3, 6, 11].includes(k)) for (const [j, q] of [12, 19, 24].entries()) nuta('square', hz(b + q), t, 0.13, 0.055, 2100, 4, j * 0.5 - 0.5); if (m % 4 === 3 && k > 11) sz(t, 0.1, 0.25, 'bandpass', 900 + k * 90);
      const MEL = [0, -1, 3, -1, 5, -1, 7, 5, -1, 3, -1, 5, 0, -1, -2, -1]; if (m > 3 && MEL[k] !== -1) nuta('sawtooth', hz(64 + MEL[k]), t, 0.2, 0.05, 2600, 3, 0.25);
    }
  }
  return c.startRendering();
}
export class Muzyka {
  // szef: true — dodatkowa, trzecia warstwa na walkę z szefem (ustaw(3))
  constructor({ szef = false } = {}) { this.wl = true; this.napiecie = 0; this.szef = szef; }
  async start(ctx) {
    if (this.ctx || this.robi) return; this.robi = true; let a, b, c3; try { [a, b, c3] = await Promise.all([warstwa(ctx.sampleRate, false), warstwa(ctx.sampleRate, true), this.szef ? warstwa(ctx.sampleRate, 2) : null]); } catch (e) { this.robi = false; return; } this.ctx = ctx; const fil = this.fil = ctx.createBiquadFilter(); fil.type = 'lowpass'; fil.frequency.value = 18000; fil.Q.value = 0.7; fil.connect(ctx.destination); this.g = [a, b, c3].filter(Boolean).map((buf) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g).connect(fil); s.start(ctx.currentTime + 0.1); (this.zr ??= []).push(s); return g; }); this.ustaw(this.napiecie);
  }
  // zwolnione tempo: muzyka zwalnia i obniża się razem z obrazem
  tempo(k) { for (const s of this.zr || []) s.playbackRate.setTargetAtTime(k, this.ctx.currentTime, 0.12); }
  // 0 = stoisz przy głośnikach, 1 = muzyka dochodzi zza ścian (zostaje sam dudniący bas)
  stlum(k) { if (!this.fil || Math.abs(k - (this._st ?? -1)) < 0.02) return; this._st = k; this.fil.frequency.setTargetAtTime(240 + 17800 * (1 - k) ** 3, this.ctx.currentTime, 0.3); }
  // 0: cisza, 1: spokojnie, 2: walka, 3: walka z szefem
  ustaw(n) { this.napiecie = n; if (!this.g) return; const t = this.ctx.currentTime, w = this.wl ? 1 : 0; this.g[0].gain.setTargetAtTime(n ? 0.3 * w : 0, t, 0.4); this.g[1].gain.setTargetAtTime(n > 1 ? 0.26 * w : 0, t, 0.25); if (this.g[2]) this.g[2].gain.setTargetAtTime(n > 2 ? 0.25 * w : 0, t, 0.5); }
}
