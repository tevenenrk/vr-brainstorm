// Krótkie dźwięki walki liczone w przeglądarce: świst, uderzenie, upadek na podłogę.
let ctx = null, szum = null, ZW = 1;
// zwolnione tempo: 1 = normalnie, 0.4 = dźwięki niższe i dłuższe
export const zwolnij = (k) => { ZW = k; };
export function obudz() { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); if (!szum) { szum = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = szum.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch { /* bez dźwięku */ } }
function wiatr(f0, f1, T, gl, q = 1, typ = 'bandpass', at = 0.01) {
  f0 *= ZW; f1 *= ZW; T /= ZW; at /= ZW;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = szum; f.type = typ; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + T);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gl, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + T); s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.5, T + 0.02);
}
function ton(f0, f1, T, gl) { f0 *= ZW; f1 *= ZW; T /= ZW; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + T); g.gain.setValueAtTime(gl, t); g.gain.exponentialRampToValueAtTime(0.0001, t + T); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + T + 0.02); }
export function graj(co, sila = 1) {
  if (!ctx || ctx.state !== 'running') return; const s = Math.min(1.6, sila);
  if (co === 'swist') wiatr(500 + 300 / s, 1500, 0.16 + 0.06 * s, 0.05 + 0.05 * s, 1.2, 'bandpass', 0.07);
  else if (co === 'cios') { wiatr(2400, 300, 0.07, 0.35 * s, 0.7, 'lowpass', 0.002); ton(170, 60, 0.12, 0.4 * s); }
  else if (co === 'blok') { wiatr(1500, 500, 0.05, 0.25 * s, 1, 'bandpass', 0.002); ton(240, 110, 0.06, 0.2 * s); }
  // rzeczy: tłuczone szkło, łamane drewno, brzęk metalu, wbite ostrze
  else if (co === 'szklo') { wiatr(5200, 2600, 0.16, 0.4 * s, 0.8, 'highpass', 0.002); for (let i = 0; i < 6; i++) ton(2100 + Math.random() * 3800, 1800 + Math.random() * 2500, 0.08 + Math.random() * 0.28, 0.05 * s); wiatr(8000, 5000, 0.4, 0.1 * s, 3, 'bandpass', 0.05); }
  else if (co === 'drewno') { wiatr(1900, 260, 0.1, 0.5 * s, 1.4, 'bandpass', 0.002); ton(320, 120, 0.09, 0.25 * s); wiatr(3200, 900, 0.06, 0.25 * s, 2, 'bandpass', 0.03); }
  else if (co === 'metal') { const f = 700 + Math.random() * 500; for (const [k, g] of [[1, 0.09], [2.76, 0.07], [5.4, 0.045], [8.9, 0.02]]) ton(f * k, f * k * 0.985, 0.18 + 0.4 / k, g * s); wiatr(4000, 1500, 0.04, 0.2 * s, 0.8, 'highpass', 0.001); }
  else if (co === 'stuk') { wiatr(900, 220, 0.06, 0.25 * s, 1, 'bandpass', 0.002); ton(210, 90, 0.07, 0.16 * s); }
  else if (co === 'ostrze') { wiatr(3400, 700, 0.09, 0.3 * s, 1.2, 'bandpass', 0.003); ton(130, 60, 0.1, 0.25 * s); }
  else if (co === 'gaz') { wiatr(3000, 1200, 1.3, 0.35, 0.5, 'highpass', 0.02); }
  else if (co === 'wolno') { ton(420, 70, 0.5, 0.22); wiatr(1600, 160, 0.6, 0.2, 0.8, 'lowpass', 0.05); } else if (co === 'szybko') { ton(80, 380, 0.35, 0.16); wiatr(200, 1800, 0.35, 0.14, 0.8, 'lowpass', 0.2); }
  else if (co === 'upadek') { ton(95, 38, 0.24, 0.6); wiatr(700, 120, 0.2, 0.3, 0.6, 'lowpass', 0.004); }
}
