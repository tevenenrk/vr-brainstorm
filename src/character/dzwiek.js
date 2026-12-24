// Krótkie dźwięki walki liczone w przeglądarce: świst, uderzenie, upadek na podłogę.
let ctx = null, szum = null;
export function obudz() { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); if (!szum) { szum = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = szum.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch { /* bez dźwięku */ } }
function wiatr(f0, f1, T, gl, q = 1, typ = 'bandpass', at = 0.01) {
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = szum; f.type = typ; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + T);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gl, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + T); s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.5, T + 0.02);
}
function ton(f0, f1, T, gl) { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + T); g.gain.setValueAtTime(gl, t); g.gain.exponentialRampToValueAtTime(0.0001, t + T); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + T + 0.02); }
export function graj(co, sila = 1) {
  if (!ctx || ctx.state !== 'running') return; const s = Math.min(1.6, sila);
  if (co === 'swist') wiatr(500 + 300 / s, 1500, 0.16 + 0.06 * s, 0.05 + 0.05 * s, 1.2, 'bandpass', 0.07);
  else if (co === 'cios') { wiatr(2400, 300, 0.07, 0.35 * s, 0.7, 'lowpass', 0.002); ton(170, 60, 0.12, 0.4 * s); }
  else if (co === 'blok') { wiatr(1500, 500, 0.05, 0.25 * s, 1, 'bandpass', 0.002); ton(240, 110, 0.06, 0.2 * s); }
  else if (co === 'upadek') { ton(95, 38, 0.24, 0.6); wiatr(700, 120, 0.2, 0.3, 0.6, 'lowpass', 0.004); }
}
