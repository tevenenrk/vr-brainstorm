// Generatory dźwięków kostuchy. Liczą się w osobnym wątku (Worker), więc obraz przy wczytywaniu się nie zatrzymuje.
const rnd = (a, b) => a + Math.random() * (b - a);

function buffer(ctx, dur, fn) {
  const sr = ctx.sampleRate, n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const st = {};
  for (let i = 0; i < n; i++) d[i] = fn(i / sr, st, i);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < n; i++) d[i] *= 0.95 / peak;
  return b;
}
// pętla bez słyszalnego szwu: koniec nakłada się łagodnie na początek
function petla(ctx, L, fn, z = 0.6) {
  const sr = ctx.sampleRate, n = Math.floor(sr * L), m = Math.floor(sr * z), t = new Float32Array(n + m), st = {}; for (let i = 0; i < n + m; i++) t[i] = fn(i / sr, st, i);
  const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let peak = 1e-6; for (let i = 0; i < n; i++) { const k = i < m ? i / m : 1; d[i] = i < m ? t[i] * Math.sqrt(k) + t[n + i] * Math.sqrt(1 - k) : t[i]; peak = Math.max(peak, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] *= 0.95 / peak; return b;
}
// filtr pasmowy (rezonans) liczony próbka po próbce
function pasmo(s, k, x, f, q, sr) { const o = s[k] ??= [0, 0], g = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(0.24, f / sr))); o[0] += g * o[1]; const h = x - o[0] - q * o[1]; o[1] += g * h; return o[1]; }
const szumB = () => Math.random() * 2 - 1;
// chrapliwy oddech: wdech i dłuższy wydech
function oddechBuf(ctx) { const sr = ctx.sampleRate; return buffer(ctx, 3.4, (t, s) => { const w = t < 1.25 ? Math.sin(Math.PI * t / 1.25) ** 1.4 : t > 1.5 ? Math.sin(Math.PI * Math.min(1, (t - 1.5) / 1.9)) ** 0.8 * Math.exp(-(t - 1.5) * 0.9) * 1.5 : 0, wd = t < 1.25, n = szumB(); const ch = 0.72 + 0.28 * Math.sign(Math.sin(2 * Math.PI * (wd ? 31 : 23) * t + 3 * Math.sin(t * 9))) * (wd ? 0.4 : 1); return (pasmo(s, 'a', n, wd ? 900 + t * 500 : 620 - (t - 1.5) * 90, 0.22, sr) + 0.55 * pasmo(s, 'b', n, wd ? 2300 : 1500, 0.25, sr) + 0.5 * pasmo(s, 'c', n, 210, 0.3, sr)) * w * ch; }); }
// szepty: kilka głosów, sylaby z szumu przepuszczonego przez ruchome „usta”
function szeptyBuf(ctx) { const sr = ctx.sampleRate, L = 9, G = Array.from({ length: 5 }, () => { const S = []; let t = rnd(0, 0.6); while (t < L + 1) { const d = rnd(0.08, 0.26); S.push([t, d, rnd(500, 1000), rnd(1300, 2600), rnd(0.3, 1), Math.random() < 0.3 ? 1 : 0]); t += d + (Math.random() < 0.2 ? rnd(0.3, 0.9) : rnd(0.01, 0.07)); } return { S, i: 0 }; }); return petla(ctx, L, (t, s) => { let v = 0; for (let g = 0; g < 5; g++) { const o = G[g]; while (o.i < o.S.length - 1 && t > o.S[o.i][0] + o.S[o.i][1]) o.i++; const [t0, d, f1, f2, a, sy] = o.S[o.i], u = (t - t0) / d, e = u > 0 && u < 1 ? Math.sin(Math.PI * u) * a : 0, n = szumB() * (e + 0.0001); v += pasmo(s, g + 'a', n, f1, 0.16, sr) * (sy ? 0.2 : 1) + pasmo(s, g + 'b', n, f2, 0.14, sr) * 0.8 + pasmo(s, g + 'c', n, sy ? 5200 : 3500, 0.4, sr) * (sy ? 1.1 : 0.25); } return v; }); }
function grzmotBuf(ctx) { const sr = ctx.sampleRate, U = Array.from({ length: 11 }, () => [rnd(0, 2.6), rnd(0.3, 1), rnd(2, 6)]); return buffer(ctx, 6.5, (t, s) => { const n = szumB(); let e = 0; for (const [t0, a, k] of U) if (t > t0) e += a * Math.exp(-(t - t0) * k) * Math.min(1, (t - t0) * 40); const f = 60 + 380 * Math.exp(-t * 1.3); return Math.tanh((pasmo(s, 'a', n, f, 0.5, sr) * e * 2.4 + pasmo(s, 'b', n, 45, 0.4, sr) * Math.exp(-t * 0.55) * 1.6 * Math.min(1, t * 4)) * 1.6) * Math.min(1, (6.5 - t)); }); }
function wiatrBuf(ctx) { const sr = ctx.sampleRate; return petla(ctx, 10, (t, s) => { const n = szumB(), g = 0.55 + 0.45 * Math.sin(t * 0.63 * 2) * Math.sin(t * 0.41 + 1); return (pasmo(s, 'a', n, 260 + 190 * g, 0.18, sr) + 0.35 * pasmo(s, 'b', n, 620 + 330 * g + 60 * Math.sin(t * 5), 0.05, sr)) * (0.35 + g * 0.8); }, 1); }
function tykBuf(ctx) { return buffer(ctx, 2, (t, s) => { const c = (q, f) => (q > 0 && q < 0.09 ? (Math.sin(2 * Math.PI * f * q) * Math.exp(-q * 90) + Math.sin(2 * Math.PI * f * 2.7 * q) * Math.exp(-q * 160) * 0.7 + szumB() * Math.exp(-q * 600) * 0.6) : 0); return c(t - 0.01, 1150) + 0.8 * c(t - 1.01, 870); }); }
// stal sunąca po podłodze
function szurBuf(ctx) { const sr = ctx.sampleRate, fr = [1210, 1890, 2740, 3910, 5230]; return buffer(ctx, 1.5, (t, s) => { const e = Math.sin(Math.PI * Math.min(1, t / 1.4)) ** 0.7, gr = 0.4 + 0.6 * Math.abs(Math.sin(t * 61 + 5 * Math.sin(t * 7))), n = szumB() * e * gr; let v = 0; fr.forEach((f, k) => { v += pasmo(s, k, n, f * (1 + 0.012 * Math.sin(t * 9 + k)), 0.02, sr) / (1 + k * 0.5); }); return v + pasmo(s, 'x', n, 420, 0.5, sr) * 0.5; }); }
function lancBuf(ctx) { const H = Array.from({ length: 26 }, () => [rnd(0, 1.1) ** 1.3, rnd(1700, 5200), rnd(0.2, 1), rnd(22, 60)]); return buffer(ctx, 1.6, (t) => { let v = 0; for (const [t0, f, a, k] of H) { const q = t - t0; if (q > 0 && q < 0.25) v += a * Math.exp(-q * k) * (Math.sin(2 * Math.PI * f * q) + 0.6 * Math.sin(2 * Math.PI * f * 1.51 * q) + 0.4 * Math.sin(2 * Math.PI * f * 2.63 * q)); } return v; }); }
// chór: wiele lekko rozstrojonych głosów śpiewających „a”, akord zmienia się powoli
function chorBuf(ctx) { const sr = ctx.sampleRate, L = 16, AK = [[130.8, 196, 261.6, 329.6, 392, 523.3], [110, 164.8, 261.6, 329.6, 440, 523.3], [87.3, 174.6, 261.6, 349.2, 440, 523.3], [98, 196, 246.9, 293.7, 392, 587.3]], F = AK.flatMap((a, k) => a.flatMap((f, j) => [0, 1].map((q) => ({ k, f: f * (1 + rnd(-0.004, 0.004)), a: 1 / (1 + j * 0.25), w: rnd(4.6, 5.8), p: rnd(0, 6), ph: rnd(0, 1) })))); return petla(ctx, L, (t, s) => { let v = 0; for (const o of F) { const u = ((t - o.k * 4 + L) % L), e = u < 5.4 ? Math.sin(Math.PI * u / 5.4) ** 0.7 : 0; if (e < 0.002) continue; o.ph += o.f * (1 + 0.004 * Math.sin(o.w * t + o.p)) / sr; o.ph -= Math.floor(o.ph); const x = o.ph * 2 - 1; v += (x - x * x * x) * e * o.a; } const n = v + szumB() * 0.05 * Math.abs(v); return pasmo(s, 'a', n, 760, 0.14, sr) + 0.7 * pasmo(s, 'b', n, 1180, 0.12, sr) + 0.28 * pasmo(s, 'c', n, 2800, 0.1, sr) + n * 0.05; }, 1); }
// piekło: niski ryk ziemi i odległe jęki
function piekloBuf(ctx) { const sr = ctx.sampleRate, L = 12, J = Array.from({ length: 7 }, (_, i) => ({ t0: i * 1.7 + rnd(0, 0.8), d: rnd(1.4, 2.6), f: rnd(150, 330), a: rnd(0.4, 1), k: rnd(-0.35, 0.15), ph: 0 })); return petla(ctx, L, (t, s) => { const n = szumB(); let j = 0; for (const o of J) { const u = (t - o.t0) / o.d; if (u <= 0 || u >= 1) continue; o.ph += o.f * (1 + o.k * u + 0.025 * Math.sin(t * 34) + 0.05 * Math.sin(u * 7)) / sr; const x = 2 * (o.ph % 1) - 1; j += (x + n * 0.35) * Math.sin(Math.PI * u) ** 1.2 * o.a; } return Math.tanh((pasmo(s, 'a', n, 62 + 18 * Math.sin(t * 1.05), 0.25, sr) * 1.9 + pasmo(s, 'b', n, 150, 0.4, sr) * 0.5)) * 0.8 + (pasmo(s, 'c', j, 640, 0.1, sr) + pasmo(s, 'd', j, 1050, 0.12, sr) * 0.6) * 0.2; }, 1); }
// pogłos: pomieszczenie albo ogromna przestrzeń
function poglos(ctx, L, jas) { const sr = ctx.sampleRate, n = Math.floor(sr * L), b = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, k = jas * (1 - t * 0.75); lp += k * (szumB() - lp); d[i] = lp * Math.pow(1 - t, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); } } return b; }
// ciężki krok: tąpnięcie + szur stopy po podłodze
function stepBuf(ctx, v) {
  const f0 = 52 + v * 9, scrapeT = 0.05 + v * 0.02;
  return buffer(ctx, 0.75, (t, s) => {
    s.lp = (s.lp || 0) + 0.08 * ((Math.random() * 2 - 1) - (s.lp || 0));
    s.bp = (s.bp || 0) + 0.35 * ((Math.random() * 2 - 1) - (s.bp || 0));
    const thump = Math.sin(2 * Math.PI * f0 * t * (1 - t * 0.6)) * Math.exp(-t * 16) * Math.min(1, t * 900);
    const knock = s.lp * 4 * Math.exp(-t * 30);
    const ts = t - scrapeT, scrape = ts > 0 ? (s.bp - s.lp) * 0.35 * Math.exp(-ts * 7) * Math.min(1, ts * 40) : 0;
    return Math.tanh((thump * 1.1 + knock + scrape) * 1.3);
  });
}
function creakBuf(ctx) {
  return buffer(ctx, 2.4, (t, s) => {
    s.ph = (s.ph || 0) + (95 + 70 * Math.sin(t * 2.3) + 40 * Math.sin(t * 7.1) + 25 * Math.sin(t * 13)) / ctx.sampleRate;
    const saw = 2 * (s.ph % 1) - 1;
    const stick = 0.55 + 0.45 * Math.sin(t * 31 + Math.sin(t * 5) * 3);
    s.lp = (s.lp || 0) + 0.18 * (saw * stick - (s.lp || 0));
    const env = Math.min(1, t * 6) * Math.min(1, (2.4 - t) * 2.5);
    const bump = t > 2.1 ? Math.sin(2 * Math.PI * 60 * (t - 2.1)) * Math.exp(-(t - 2.1) * 18) * 1.4 : 0;
    return (s.lp * env + bump) * 0.9;
  });
}
function heartBuf(ctx) {
  const beat = (t) => (t > 0 ? Math.sin(2 * Math.PI * 48 * t) * Math.exp(-t * 22) * Math.min(1, t * 300) : 0);
  return buffer(ctx, 0.6, (t) => Math.tanh((beat(t) + 0.75 * beat(t - 0.22)) * 1.8));
}
function droneBuf(ctx) {
  const L = 6;   // pętla bez szwu: częstotliwości całkowite w okresie L
  return buffer(ctx, L, (t, s) => {
    s.lp = (s.lp || 0) + 0.004 * ((Math.random() * 2 - 1) - (s.lp || 0));
    const w = (f) => Math.sin(2 * Math.PI * (Math.round(f * L) / L) * t);
    const pulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * (1 / L) * 2 * t);
    return (w(36.7) * 0.5 + w(37.3) * 0.5 + w(55) * 0.25 + w(73.4) * 0.12 + s.lp * 6) * pulse;
  });
}
function whooshBuf(ctx) {
  return buffer(ctx, 0.5, (t, s) => {
    const k = Math.min(0.45, 0.02 + t * 1.4);
    s.lp = (s.lp || 0) + k * ((Math.random() * 2 - 1) - (s.lp || 0));
    s.lp2 = (s.lp2 || 0) + k * 0.6 * (s.lp - (s.lp2 || 0));
    const env = Math.pow(Math.min(1, t / 0.32), 3) * Math.exp(-Math.max(0, t - 0.32) * 25);
    return (s.lp - s.lp2) * env * 3;
  });
}
function slashBuf(ctx) {
  const fr = [1730, 2410, 3320, 4580, 5900];
  return buffer(ctx, 1.4, (t, s) => {
    s.lp = (s.lp || 0) + 0.6 * ((Math.random() * 2 - 1) - (s.lp || 0));
    let ring = 0; fr.forEach((f, k) => { ring += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t * (5 + k * 2)) / (k + 1); });
    const hit = s.lp * Math.exp(-t * 40);
    const thud = Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 14);
    return Math.tanh((ring * 0.9 + hit * 1.2 + thud * 0.8) * 1.4);
  });
}

// ogień: szum z niskim rykiem + trzaski (pętla)
function fireBuf(ctx) {
  const L = 4, sr = ctx.sampleRate;
  const cr = Array.from({ length: 70 }, () => [Math.random() * L, 0.2 + Math.random() * 0.8, 2000 + Math.random() * 4000]);
  return buffer(ctx, L, (t, s) => {
    s.lp = (s.lp || 0) + 0.05 * ((Math.random() * 2 - 1) - (s.lp || 0));
    s.lp2 = (s.lp2 || 0) + 0.01 * (s.lp - (s.lp2 || 0));
    let c = 0;
    for (const [t0, a, f] of cr) { const d = t - t0; if (d > 0 && d < 0.03) c += a * Math.sin(2 * Math.PI * f * d) * Math.exp(-d * 160) * (Math.random() * 0.6 + 0.7); }
    const roar = s.lp * 1.6 + s.lp2 * 6 * (0.8 + 0.2 * Math.sin(2 * Math.PI * t / L * 3));
    return roar * 0.6 + c * 0.9;
  });
}
function igniteBuf(ctx) {
  return buffer(ctx, 1.8, (t, s) => {
    const k = Math.min(0.5, 0.01 + t * 0.9);
    s.lp = (s.lp || 0) + k * ((Math.random() * 2 - 1) - (s.lp || 0));
    const env = Math.min(1, t / 0.35) * Math.exp(-Math.max(0, t - 0.35) * 2.2);
    const thump = Math.sin(2 * Math.PI * 45 * t) * Math.exp(-t * 5) * Math.min(1, t * 60);
    return s.lp * env * 2 + thump * 0.8;
  });
}
// eteryczny akord (pętla bez szwu) i dzwon blasku
function padBuf(ctx) {
  const L = 8, fr = [110, 164.81, 220, 277.18, 329.63, 440, 554.37, 659.25];
  return buffer(ctx, L, (t) => {
    let v = 0;
    fr.forEach((f, k) => { const ff = Math.round(f * L) / L, df = Math.round((f * 1.004) * L) / L; v += (Math.sin(2 * Math.PI * ff * t) + Math.sin(2 * Math.PI * df * t)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * (k % 3 + 1) * t / L)) / (k + 2); });
    return v;
  });
}
function chimeBuf(ctx) {
  const fr = [880, 1318.5, 1760, 2217, 2637, 3520];
  return buffer(ctx, 6, (t, s) => {
    s.lp = (s.lp || 0) + 0.02 * ((Math.random() * 2 - 1) - (s.lp || 0));
    let v = 0; fr.forEach((f, k) => { v += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t * (0.5 + k * 0.25)) / (k + 1); });
    return v * Math.min(1, t * 30) + s.lp * 4 * Math.exp(-t * 0.8);
  });
}

function clinkBuf(ctx) {
  const fr = [2093, 3136, 4186, 5274];
  return buffer(ctx, 0.9, (t) => { let v = 0; fr.forEach((f, k) => { v += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t * (4 + k * 3)) / (k + 1); }); return v * Math.min(1, t * 400); });
}


const GEN = { oddechBuf, szeptyBuf, grzmotBuf, wiatrBuf, tykBuf, szurBuf, lancBuf, chorBuf, piekloBuf, poglos, stepBuf, creakBuf, heartBuf, droneBuf, whooshBuf, slashBuf, fireBuf, igniteBuf, padBuf, chimeBuf, clinkBuf };
export function zrob(nazwa, sr, arg = []) { const ctx = { sampleRate: sr, createBuffer: (k, n) => { const D = Array.from({ length: k }, () => new Float32Array(n)); return { D, getChannelData: (i) => D[i] }; } }; return GEN[nazwa](ctx, ...arg).D; }
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { const { id, nazwa, sr, arg } = e.data; const D = zrob(nazwa, sr, arg); self.postMessage({ id, D }, D.map((d) => d.buffer)); };
