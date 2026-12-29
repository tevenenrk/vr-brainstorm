// Dźwięki walki liczone w przeglądarce: świst, uderzenie, upadek, tłuczone szkło, drewno, metal.
// Wszystko idzie przez wspólny tor: kompresor (głośne ciosy nie przesterowują) i krótki pogłos sali.
// graj(co, siła, strona): strona −1…1 przesuwa dźwięk w lewo albo w prawo (pominięta = środek).
let ctx = null, szum = null, ZW = 1, wy = null, mokro = null, cel = null, glosy = 0;
const MAX_GLOSOW = 44, los = (a, b) => a + Math.random() * (b - a);
// zwolnione tempo: 1 = normalnie, 0.4 = dźwięki niższe i dłuższe
export const zwolnij = (k) => { ZW = k; };
// ile pogłosu (0 = sucho, 1 = duża sala); zmieniaj przy przejściu między pomieszczeniami
export const poglos = (k) => { if (mokro) mokro.gain.setTargetAtTime(0.34 * Math.max(0, Math.min(1, k)), ctx.currentTime, 0.3); };
// odpowiedź sali: kilka wczesnych odbić od ścian i krótki, ciemniejący ogon
function odpowiedz(dl) {
  const n = Math.floor(ctx.sampleRate * dl), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / n; lp += (0.75 - 0.6 * t) * ((Math.random() * 2 - 1) - lp); d[i] = lp * (1 - t) ** 2.6; }
    for (const [ms, g] of [[11, 0.5], [19, -0.4], [31, 0.32], [47, -0.24], [68, 0.16]]) { const i = Math.floor(ctx.sampleRate * (ms + k * 3) / 1000); if (i < n) d[i] += g; }
  }
  return b;
}
export function obudz() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume();
    if (!szum) { szum = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = szum.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (!wy) {
      const k = ctx.createDynamicsCompressor(); k.threshold.value = -14; k.knee.value = 10; k.ratio.value = 5; k.attack.value = 0.002; k.release.value = 0.16; k.connect(ctx.destination);
      wy = ctx.createGain(); wy.gain.value = 0.95; wy.connect(k);
      const sp = ctx.createConvolver(); sp.buffer = odpowiedz(0.85); mokro = ctx.createGain(); mokro.gain.value = 0.2; wy.connect(sp); sp.connect(mokro); mokro.connect(k);
      cel = wy;
    }
  } catch { /* bez dźwięku */ }
}
const koniec = (zr, ost) => { glosy++; zr.onended = () => { glosy--; try { ost.disconnect(); } catch { /* już odłączony */ } }; };
function wiatr(f0, f1, T, gl, q = 1, typ = 'bandpass', at = 0.01, op = 0) {
  if (glosy > MAX_GLOSOW) return; f0 *= ZW; f1 *= ZW; T /= ZW; at /= ZW; op /= ZW;
  const t = ctx.currentTime + op, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = szum; f.type = typ; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + T);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gl), t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + T); s.connect(f).connect(g).connect(cel); koniec(s, g); s.loop = true; s.start(t, Math.random() * 0.5); s.stop(t + T + 0.02);
}
function ton(f0, f1, T, gl, op = 0, typ = 'sine') {
  if (glosy > MAX_GLOSOW) return; f0 *= ZW; f1 *= ZW; T /= ZW; op /= ZW;
  const t = ctx.currentTime + op, o = ctx.createOscillator(), g = ctx.createGain(); o.type = typ; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + T); g.gain.setValueAtTime(Math.max(0.0002, gl), t); g.gain.exponentialRampToValueAtTime(0.0001, t + T); o.connect(g).connect(cel); koniec(o, g); o.start(t); o.stop(t + T + 0.02);
}
// cichy szum pomieszczenia (wentylacja, brzęczenie neonów): poziom 0…1, barwa 0 = głucho, 1 = jasno
let szm = null;
export function szmer(poziom, barwa = 0.4) {
  if (!ctx || !wy || ctx.state !== 'running') return;
  if (!szm) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), og = ctx.createGain(); s.buffer = szum; s.loop = true; f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 0.4; g.gain.value = 0; o.type = 'sawtooth'; o.frequency.value = 100; og.gain.value = 0; const of = ctx.createBiquadFilter(); of.type = 'bandpass'; of.frequency.value = 400; of.Q.value = 1.5; s.connect(f).connect(g).connect(ctx.destination); o.connect(of).connect(og).connect(ctx.destination); s.start(); o.start(); szm = { f, g, og }; }
  const t = ctx.currentTime; szm.g.gain.setTargetAtTime(0.05 * poziom, t, 0.6); szm.f.frequency.setTargetAtTime(160 + 900 * barwa, t, 0.6); szm.og.gain.setTargetAtTime(0.0035 * poziom * barwa, t, 0.6);
}
// graj(co, siła, strona, odmiana): odmiana zmienia barwę (np. podłoże pod butem: 0 marmur, 1 beton, 2 kafle, 3 dywan)
export function graj(co, sila = 1, strona = 0, odm = 0) {
  if (!ctx || ctx.state !== 'running' || !wy) return; const s = Math.min(1.6, sila); if (s < 0.012) return;
  // dźwięk z boku: jeden panner na całe zdarzenie
  cel = wy; let pan = null; if (strona && ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, strona)); pan.connect(wy); cel = pan; setTimeout(() => { try { pan.disconnect(); } catch { /* */ } }, 2600 / ZW); }
  const r = los(0.9, 1.12);      // żadne dwa uderzenia nie brzmią identycznie
  if (co === 'swist') { wiatr((500 + 300 / s) * r, 1500 * r, 0.16 + 0.06 * s, 0.05 + 0.05 * s, 1.2, 'bandpass', 0.07); if (s > 0.9) wiatr(240 * r, 620 * r, 0.2, 0.035 * s, 0.7, 'bandpass', 0.09); }
  else if (co === 'cios') {
    // trzask skóry, tępe uderzenie w ciało i — przy mocnym ciosie — niski pomruk, który czuć w brzuchu
    wiatr(2600 * r, 300, 0.07, 0.36 * s, 0.7, 'lowpass', 0.002); ton(175 * r, 58, 0.13, 0.42 * s); wiatr(5200, 2400, 0.018, 0.16 * s, 0.8, 'highpass', 0.001);
    if (s > 0.75) { ton(92 * r, 36, 0.22, 0.34 * (s - 0.4)); wiatr(520, 110, 0.16, 0.2 * (s - 0.5), 0.6, 'lowpass', 0.004, 0.012); }
  }
  else if (co === 'blok') { wiatr(1500 * r, 500, 0.05, 0.25 * s, 1, 'bandpass', 0.002); ton(240 * r, 110, 0.06, 0.2 * s); wiatr(700, 260, 0.07, 0.12 * s, 0.8, 'lowpass', 0.003, 0.008); }
  // rzeczy: tłuczone szkło, łamane drewno, brzęk metalu, wbite ostrze
  else if (co === 'szklo') {
    wiatr(5200, 2600, 0.16, 0.4 * s, 0.8, 'highpass', 0.002); wiatr(8000, 5000, 0.4, 0.1 * s, 3, 'bandpass', 0.05);
    for (let i = 0; i < 4; i++) ton(2100 + Math.random() * 3800, 1800 + Math.random() * 2500, 0.08 + Math.random() * 0.28, 0.06 * s);
    for (let i = 0; i < 3; i++) ton(2600 + Math.random() * 4200, 2200 + Math.random() * 3000, 0.05 + Math.random() * 0.12, 0.034 * s, 0.07 + Math.random() * 0.32);   // odłamki sypią się na podłogę
  }
  else if (co === 'drewno') { wiatr(1900 * r, 260, 0.1, 0.5 * s, 1.4, 'bandpass', 0.002); ton(320 * r, 120, 0.09, 0.25 * s); wiatr(3200, 900, 0.06, 0.25 * s, 2, 'bandpass', 0.03); wiatr(2400 * r, 700, 0.04, 0.16 * s, 2.5, 'bandpass', 0.002, 0.05 + Math.random() * 0.04); ton(150 * r, 70, 0.12, 0.14 * s, 0.01); }
  else if (co === 'metal') { const f = 700 + Math.random() * 500; for (const [k, g] of [[1, 0.09], [2.76, 0.07], [5.4, 0.045], [8.9, 0.02], [11.3, 0.012]]) ton(f * k, f * k * 0.985, 0.18 + 0.4 / k, g * s); wiatr(4000, 1500, 0.04, 0.2 * s, 0.8, 'highpass', 0.001); ton(f * 0.5, f * 0.49, 0.22, 0.035 * s); }
  // drzwi otwarte kopnięciem: tąpnięcie skrzydła, trzask drewna i brzęk okuć; zamek: suchy szczęk i krótkie skrzypnięcie zawiasu
  else if (co === 'drzwi') { ton(120 * r, 44, 0.2, 0.5 * s); wiatr(1500 * r, 200, 0.12, 0.5 * s, 1.1, 'bandpass', 0.002); wiatr(3400, 1100, 0.05, 0.22 * s, 2, 'bandpass', 0.002, 0.02); ton(1900 * r, 1850 * r, 0.12, 0.03 * s, 0.03); wiatr(700, 180, 0.2, 0.2 * s, 0.7, 'lowpass', 0.004, 0.16); ton(96 * r, 50, 0.12, 0.2 * s, 0.17); }
  else if (co === 'zamek') { wiatr(4200, 2200, 0.02, 0.3 * s, 2, 'bandpass', 0.001); ton(1400 * r, 900, 0.03, 0.1 * s); wiatr(3600, 1800, 0.025, 0.24 * s, 2, 'bandpass', 0.001, 0.09); ton(520 * r, 760 * r, 0.3, 0.03 * s, 0.16, 'sawtooth'); }
  else if (co === 'stuk') { wiatr(900 * r, 220, 0.06, 0.25 * s, 1, 'bandpass', 0.002); ton(210 * r, 90, 0.07, 0.16 * s); }
  else if (co === 'ostrze') { wiatr(3400 * r, 700, 0.09, 0.3 * s, 1.2, 'bandpass', 0.003); ton(130 * r, 60, 0.1, 0.25 * s); wiatr(6500, 3800, 0.05, 0.07 * s, 4, 'bandpass', 0.002); }
  else if (co === 'gaz') { wiatr(3000, 1200, 1.3, 0.35, 0.5, 'highpass', 0.02); wiatr(900, 300, 0.9, 0.12, 0.6, 'bandpass', 0.05); }
  else if (co === 'wolno') { ton(420, 70, 0.5, 0.22); wiatr(1600, 160, 0.6, 0.2, 0.8, 'lowpass', 0.05); ton(60, 34, 0.7, 0.2, 0.05); } else if (co === 'szybko') { ton(80, 380, 0.35, 0.16); wiatr(200, 1800, 0.35, 0.14, 0.8, 'lowpass', 0.2); }
  // ciało pada na podłogę: głuche uderzenie, szelest ubrania i słabsze odbicie chwilę później
  // krok: stuk obcasa i szurnięcie podeszwy, zależnie od podłogi
  else if (co === 'krok') {
    if (odm === 3) { wiatr(520 * r, 150, 0.075, 0.1 * s, 0.7, 'lowpass', 0.005); ton(85 * r, 48, 0.06, 0.05 * s); }
    else { const j = odm === 2 ? 1.35 : odm === 1 ? 0.7 : 1; wiatr(1700 * r * j, 420 * j, 0.04, 0.12 * s, 1.2, 'bandpass', 0.0015); ton(150 * r * j, 68, 0.05, 0.07 * s); if (odm !== 1) wiatr(4200 * j, 1700, 0.012, 0.035 * s, 0.9, 'highpass', 0.001); wiatr(900 * j, 300, 0.09, 0.03 * s, 0.8, 'bandpass', 0.02, 0.03); }
  }
  // nokaut: głuche tąpnięcie, które zostaje w brzuchu, i krótki trzask
  else if (co === 'ko') { ton(120, 30, 0.5, 0.55 * Math.min(1.2, s)); ton(62, 26, 0.7, 0.4 * Math.min(1.2, s), 0.02); wiatr(2600, 200, 0.12, 0.3 * s, 0.7, 'lowpass', 0.002); wiatr(700, 80, 0.5, 0.16 * s, 0.6, 'lowpass', 0.01, 0.04); }
  else if (co === 'kosc') { wiatr(2800 * r, 900, 0.03, 0.3 * s, 2.2, 'bandpass', 0.001); wiatr(1500 * r, 500, 0.045, 0.22 * s, 3, 'bandpass', 0.001, 0.022); ton(240 * r, 90, 0.05, 0.14 * s, 0.01, 'triangle'); }
  // oberwałeś: tępy cios i krótki, stłumiony pisk w uszach
  else if (co === 'bol') { ton(110 * r, 42, 0.26, 0.5 * s); wiatr(900, 140, 0.18, 0.3 * s, 0.6, 'lowpass', 0.003); ton(3300, 3150, 0.5, 0.018 * s, 0.03); }
  else if (co === 'serce') { ton(64, 38, 0.13, 0.42 * s); ton(58, 34, 0.16, 0.3 * s, 0.17); }
  else if (co === 'combo') { const f = 520 * Math.min(2.2, 0.8 + s * 0.5); ton(f, f * 1.01, 0.09, 0.06, 0, 'triangle'); ton(f * 1.5, f * 1.5, 0.14, 0.045, 0.05, 'triangle'); }
  // sala wyczyszczona: trzy jasne dźwięki w górę
  else if (co === 'czysto') { for (const [i, n] of [0, 7, 12, 19].entries()) { const f = 392 * 2 ** (n / 12); ton(f, f, 0.5 - i * 0.05, 0.07, i * 0.09, 'triangle'); ton(f * 2, f * 2, 0.3, 0.02, i * 0.09); } wiatr(6000, 9000, 0.5, 0.02, 0.6, 'highpass', 0.2, 0.2); }
  else if (co === 'chwyt') { wiatr(1400 * r, 500, 0.035, 0.1 * s, 1, 'bandpass', 0.002); ton(190 * r, 110, 0.035, 0.05 * s); }
  // wejście szefa: niski, rosnący pomruk
  else if (co === 'szef') { ton(46, 92, 1.1, 0.3, 0, 'sawtooth'); ton(69, 138, 1.1, 0.16, 0, 'sawtooth'); wiatr(200, 1400, 1.1, 0.12, 0.7, 'lowpass', 0.8); ton(55, 30, 0.8, 0.45, 1.05); }
  else if (co === 'upadek') { const u = Math.min(1, 0.35 + 0.65 * s); ton(95 * r, 38, 0.24, 0.6 * u); wiatr(700, 120, 0.2, 0.3 * u, 0.6, 'lowpass', 0.004); ton(70 * r, 34, 0.16, 0.2 * u, 0.1); wiatr(1800, 500, 0.09, 0.06 * u, 0.8, 'bandpass', 0.01, 0.03); }
  cel = wy;
}
