// Dźwięki trybu katastrof liczone w przeglądarce (bez plików): dudnienie, walący się dom, ryk, ładowanie i promień Godzilli.
export function dodajDzwieki(sound) {
  const ctx = sound.listener.context, sr = ctx.sampleRate, B = sound.buffers;
  const zrob = (dl, f) => { const n = (sr * dl) | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), s = {}; let mx = 1e-6; for (let i = 0; i < n; i++) { d[i] = f(i / sr, s); mx = Math.max(mx, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] *= 0.92 / mx; return b; };
  const dolny = (hz) => { let y = 0; const a = 1 - Math.exp((-2 * Math.PI * hz) / sr); return (x) => (y += a * (x - y)); };
  const szum = () => Math.random() * 2 - 1;
  B.rumble = sound.makeBoom(ctx, 5, 160, 18, 0.45);
  // walący się budynek: głuchy łomot, sypiący się gruz, pojedyncze uderzenia bloków
  { const a = dolny(220), b = dolny(1500), c = dolny(420), T = Array.from({ length: 26 }, () => [0.15 + Math.random() * 2.4, 0.3 + Math.random() * 0.7, 60 + Math.random() * 130]);
    B.zawal = zrob(3.6, (t) => { const o = Math.min(1, t * 5) * Math.exp(-t * 0.95); let s = a(szum()) * 5 * o + b(szum()) * (Math.random() < 0.3 ? 1.5 : 0.35) * Math.min(1, t * 2) * Math.exp(-t * 1.1) + c(szum()) * 1.4 * o; for (const [t0, g, f] of T) if (t > t0 && t < t0 + 0.3) { const q = t - t0; s += Math.sin(6.283 * f * q) * Math.exp(-q * 22) * g * 0.7; } return Math.tanh(s * 0.9); }); }
  // ryk: metaliczny początek, opadający ton z chrypką, na końcu gardłowy pomruk
  { const g = dolny(1300), h = dolny(260);
    B.ryk = zrob(3.4, (t, s) => { const f = t < 0.45 ? 210 + 330 * (t / 0.45) : 540 - 400 * Math.min(1, (t - 0.45) / 2.1) ** 0.7; s.p = (s.p || 0) + (f * (1 + 0.012 * Math.sin(t * 190))) / sr; s.q = (s.q || 0) + (f * 0.503) / sr; const pila = (x) => 2 * (x - Math.floor(x + 0.5)), o = Math.min(1, t * 9) * Math.min(1, (3.4 - t) * 0.9), chr = 0.72 + 0.28 * Math.sin(6.283 * (31 + 9 * Math.sin(t * 3)) * t); return Math.tanh((g(pila(s.p) * 0.8 + pila(s.q) * 0.9 + pila(s.p * 1.51) * 0.35 + szum() * 0.55) * 1.7 + h(szum()) * 2.4 * Math.min(1, t)) * chr) * o; }); }
  // syrena alarmowa: powoli wznosi się i opada, z pogłosem od domów
  { const e = new Float32Array((sr * 0.31) | 0); let k = 0; B.syrena = zrob(8, (t, s) => { const w = 0.5 - 0.5 * Math.cos((6.283 * t) / 8), f = 205 + 245 * Math.min(1, w * 1.35); s.p = (s.p || 0) + f / sr; const x = (Math.sin(6.283 * s.p) + 0.42 * Math.sin(12.566 * s.p) + 0.24 * Math.sin(18.85 * s.p) + 0.1 * Math.sin(31.4 * s.p)) * Math.min(1, t * 1.2) * Math.min(1, (8 - t) * 0.8), y = x + 0.42 * e[k]; e[k] = y; k = (k + 1) % e.length; return y; }); }
  // ładowanie promienia i sam promień
  B.ladowanie = zrob(2.1, (t, s) => { s.p = (s.p || 0) + (70 + 620 * (t / 2.1) ** 2) / sr; return (Math.sin(6.283 * s.p) * 0.6 + Math.sin(6.283 * s.p * 2.01) * 0.3 + szum() * 0.08) * (t / 2.1) ** 1.3 * Math.min(1, (2.1 - t) * 20) * (0.8 + 0.2 * Math.sin(t * 110)); });
  { const g = dolny(2600), h = dolny(180); B.promien = zrob(4.7, (t, s) => { s.p = (s.p || 0) + (118 + 6 * Math.sin(t * 37)) / sr; const pila = 2 * (s.p - Math.floor(s.p + 0.5)); return Math.tanh(g(szum()) * 1.1 + pila * 0.5 + h(szum()) * 3.5 + Math.sin(6.283 * s.p * 7) * 0.16) * Math.min(1, t * 14) * Math.min(1, (4.7 - t) * 3); }); }
}
