import { klub } from './klub.js';
import { dziedziniec } from './dziedziniec.js';
import { Budowa } from './budowa.js';
import * as R from './rzeczy.js';

// Mapy. Każda funkcja zwraca opis: B (klocki i siatki), słońce, niebo, granice.
const { losuj } = R;
const KREM = [1.12, 1.02, 0.84], ROZ = [1.16, 0.86, 0.72], OCHRA = [1.18, 0.92, 0.6], BIEL = [1.2, 1.17, 1.1], TURK = [0.72, 0.98, 0.95], PIAS = [1.1, 0.95, 0.74], BLEK = [0.72, 0.86, 1.08];

function osada() {
  const B = new Budowa(), los = losuj(11);
  B.k(-40, -0.5, -34, 40, 0, 34, 'piach', { gest: 6, bez: ['px', 'nx', 'pz', 'nz'] });
  B.k(-12.6, 0, -9.6, 12.6, 0.035, 9.6, 'bruk', { gest: 8 });
  // ---- ratusz na środku: dwa piętra, balkony, schody w środku ----
  B.k(-7.2, 0.035, -5.2, 7.2, 0.15, 5.2, { b: 'beton', g: 'kafle' }, { gest: 8, kolG: [1.1, 1.05, 1] });
  B.sym((s) => {
    const P = 0.15, H = 3.36, D = P + H;      // poziom piętra
    const m = 'tynk', o = { kol: ROZ };
    B.sciana('x', -7.1, 7.1, -5, P, D, m, [[-0.8, 0.8, P, 2.55], [-6.2, -4.7, 1.15, 2.4], [3, 5.2, 1.15, 2.4]], 0.26, o);
    B.sciana('z', -4.87, 4.87, -7, P, D, m, [[-1, 1, P, 2.7], [-3.9, -2.4, 1.15, 2.4], [2.4, 3.9, 1.15, 2.4]], 0.26, o);
    B.sciana('x', -7.1, 7.1, -5, D, D + 3.2, 'tynk', [[-6, -4.6, D + 0.95, D + 2.3], [-0.9, 0.9, D + 0.95, D + 2.3], [3, 5.2, D + 0.95, D + 2.3]], 0.26, o);
    B.sciana('z', -4.87, 4.87, -7, D, D + 3.2, 'tynk', [[-0.7, 0.7, D, D + 2.3], [-3.7, -2.2, D + 0.95, D + 2.3], [2.2, 3.7, D + 0.95, D + 2.3]], 0.26, o);
    // strop z otworem na schody, barierka
    const st = { b: 'beton', g: 'kafle', d: 'tynk' }, so = { gest: 8, kolG: [1.1, 1.05, 1] };
    B.k(-6.87, D - 0.2, -3.5, 6.87, D, 0, st, so); B.k(-1.9, D - 0.2, -4.87, 6.87, D, -3.5, st, so); B.k(-6.87, D - 0.2, -4.87, -5.55, D, -3.5, st, so);
    B.k(-5.55, D, -3.5, -1.78, D + 0.95, -3.38, 'tynk', { kol: ROZ }); B.k(-1.9, D, -4.87, -1.78, D + 0.95, -3.5, 'tynk', { kol: ROZ });
    B.schody(-1.25, P, -4.2, -1, 0, 1.3, H, 'beton', 0.21, 0.27, { kol: [1.2, 1.12, 1] });
    // balkon od zachodu
    B.k(-9, D - 0.2, -3.2, -7.13, D, 3.2, st, so); for (const z of [-2.95, 2.95]) { B.s(-8.75, 0.035, z, 0.34, D - 0.235, 0.34, 'tynk', { kol: BIEL }); }
    B.k(-9, D, -3.2, -8.84, D + 0.95, 3.2, 'tynk', { kol: BIEL }); for (const z of [-3.12, 3.12]) B.k(-8.84, D, z - 0.08, -7.13, D + 0.95, z + 0.08, 'tynk', { kol: BIEL });
    // dach, gzyms, attyka
    B.k(-7.35, D + 3.2, -5.35, 7.35, D + 3.42, 0, { b: 'beton', g: 'beton', d: 'tynk' }, { kol: [1.25, 1.18, 1.05], gest: 5 }); B.k(-7.13, D + 3.42, -5.13, 7.13, D + 4, -4.9, 'tynk', { kol: ROZ, gest: 4 }); B.k(-7.13, D + 3.42, -4.9, -6.9, D + 4, 4.9, 'tynk', { kol: ROZ, gest: 4 });
    B.k(-7.16, 0.035, -5.17, 7.16, 0.7, -5.13, 'beton', { duch: true, kol: [0.8, 0.74, 0.68], bez: ['nx', 'px'] });
    for (const x of [-2.3, 2.1]) R.okno(B, x, 1.2, -5.13, 0, -1, 1.3, 1.35);
    R.markiza(B, 0, 2.95, -5.13, 0, -1, 3.2, 1.5, s ? [0.35, 0.8, 1.2] : [1.5, 0.4, 0.3]);
    // wnętrze: słup, lada, stoliki, skrzynie, lampa
    B.s(-3.4, P, 0, 0.45, H - 0.2, 0.45, 'tynk', { kol: BIEL }); B.k(1.6, P, -3.3, 4.6, 1.2, -2.7, { b: 'deski', g: 'stal' }, { kol: [0.9, 0.75, 0.6] }); B.s(-5.9, P, 3.9, 1.1, 1.1, 1.1, 'skrzynia'); B.s(4.7, D, -1.4, 1, 1, 1, 'skrzynia'); B.s(-3.4, D, 0.9, 1.6, 1.05, 0.5, 'deski', { kol: [0.9, 0.7, 0.55] });
    B.lampa(-3.2, P + 2.75, -1.8, [1, 0.78, 0.5], 5); B.lampa(3.2, D + 2.6, -1.6, [1, 0.8, 0.55], 4); for (const [x, y, z] of [[-3.2, P + 2.95, -1.8], [3.2, D + 2.8, -1.6]]) B.s(x, y, z, 0.3, 0.2, 0.3, 'tynk', { duch: true, mocS: 5, kol: [1.2, 0.95, 0.6], bezC: true, gest: 3 });
    B.napis(s ? 'KAWIARNIA' : 'RATUSZ', 0, 3.42, -5.15, 0, -1, 2.6, 0.5, { tlo: s ? '#24506b' : '#7c2f22' });
  });
  B.sym((s) => {
    // ---- dom z tarasem na dachu (schody na zewnątrz) ----
    const k = s ? BLEK : OCHRA, H = 3.2;
    B.k(-23, 0, -15, -14, 0.1, -6, { b: 'beton', g: 'kafle' }, { gest: 8 });
    B.sciana('x', -23, -14, -14.88, 0.1, H, 'tynk_odpadl', [[-20, -18.4, 1.1, 2.3], [-16.6, -15.2, 0.1, 2.35]], 0.24, { kol: k }); B.sciana('x', -23, -14, -6.12, 0.1, H, 'tynk_odpadl', [[-20.6, -19.2, 0.1, 2.35], [-17.4, -15.6, 1.1, 2.3]], 0.24, { kol: k });
    B.sciana('z', -14.76, -6.24, -22.88, 0.1, H, 'tynk', [[-11.4, -9.8, 1.1, 2.3]], 0.24, { kol: k }); B.sciana('z', -14.76, -6.24, -14.12, 0.1, H, 'tynk', [[-13.4, -11.8, 1.1, 2.3], [-9.6, -8.2, 0.1, 2.35]], 0.24, { kol: k });
    B.sciana('z', -14.76, -6.24, -18.6, 0.1, H, 'tynk', [[-11.2, -9.9, 0.1, 2.3]], 0.2, { kol: KREM });
    B.k(-23, H, -15, -14, H + 0.22, -6, { b: 'beton', g: 'kafle', d: 'tynk' }, { gest: 8, kol: [1.2, 1.1, 0.95], kolG: [1, 0.9, 0.8] });
    const T = H + 0.22; B.k(-23, T, -15, -14, T + 0.95, -14.8, 'tynk', { kol: k }); B.k(-14.2, T, -14.8, -14, T + 0.95, -6, 'tynk', { kol: k }); B.k(-23, T, -6.2, -14.2, T + 0.95, -6, 'tynk', { kol: k }); B.k(-23, T, -14.8, -22.8, T + 0.95, -9.2, 'tynk', { kol: k }); B.k(-23, T, -6.9, -22.8, T + 0.95, -6.2, 'tynk', { kol: k });
    B.schody(-23.75, 0, -12.55, 0, 1, 1.3, T, 'beton', 0.2, 0.27, { kol: [1.15, 1.05, 0.9] }); B.k(-24.4, 0, -7.95, -23, T, -6.4, 'tynk', { kol: k });
    for (const [x, z] of [[-21.5, -13.3], [-17.5, -13.3], [-21.5, -8.4], [-17.5, -8.4]]) R.slup(B, x, T, T + 2.5, z, 0.05, [0.9, 0.7, 0.5], 'deski'); B.plat([-22, T + 2.4, -8], [-17, T + 2.4, -8], [-17, T + 2.55, -13.8], [-22, T + 2.55, -13.8], 'worek', { kol: s ? [0.5, 1, 1.6] : [1.9, 1.5, 1], n: 6, m: 6, zwis: 0.35, dwust: true });
    R.skrzynia(B, -16, T, -8, 1); B.s(-19.6, T, -10.9, 1.7, 0.45, 0.7, 'deski', { kol: [1, 0.8, 0.6] }); B.s(-16.3, 0.1, -13.2, 1, 1, 1, 'skrzynia'); B.s(-21.8, 0.1, -13.6, 1.4, 1.9, 0.6, 'deski', { kol: [0.8, 0.6, 0.45] }); B.s(-20.6, 0.1, -9, 1.5, 0.75, 0.9, 'deski', { kol: [1.1, 0.9, 0.7] });
    B.lampa(-16.4, 2.7, -10.6, [1, 0.8, 0.52], 3.5); B.s(-16.4, 2.98, -10.6, 0.3, 0.2, 0.3, 'tynk', { duch: true, mocS: 5, kol: [1.2, 0.95, 0.6], bezC: true, gest: 3 });
    // ---- warsztat z otwartą bramą, auto w środku ----
    B.k(-23, 0, 5, -14, 0.06, 13.5, 'beton', { gest: 8 }); const Q = 3.5;
    B.sciana('x', -23, -14, 5.12, 0.06, Q, 'cegla', [[-22, -20.6, 0.06, 2.3], [-18.4, -16, 1.2, 2.4]], 0.24, { kol: [1.05, 1, 0.95] }); B.sciana('x', -23, -14, 13.38, 0.06, Q, 'cegla', [[-20.6, -19, 1.2, 2.4], [-16.4, -15, 0.06, 2.3]], 0.24, { kol: [1.05, 1, 0.95] });
    B.sciana('z', 5.24, 13.26, -22.88, 0.06, Q, 'cegla', [[7, 8.4, 1.2, 2.4]], 0.24, { kol: [1.05, 1, 0.95] }); B.sciana('z', 5.24, 13.26, -14.12, 0.06, Q, 'cegla', [[7.2, 11.6, 0.06, 2.9]], 0.24, { kol: [1.05, 1, 0.95] });
    B.k(-14.24, 2.35, 7.2, -14.18, 2.9, 11.6, 'brama', { duch: true, kol: [0.6, 0.75, 0.95] }); B.k(-23.2, Q, 4.8, -13.8, Q + 0.16, 13.7, { b: 'beton', g: 'blacha', d: 'blacha' }, { kol: [0.95, 0.9, 0.85], gest: 5 });
    B.s(-15.6, 0.06, 6, 2, 0.95, 0.8, { b: 'stal', g: 'deski' }, { kol: [0.9, 0.35, 0.3] }); B.s(-22.2, 0.06, 11.4, 0.8, 1.9, 2.4, 'stal', { kol: [0.75, 0.8, 0.9] }); for (let i = 0; i < 4; i++) R.opona(B, -21.9, 0.06 + i * 0.2, 6.2); B.s(-21.9, 0.06, 6.2, 0.6, 0.8, 0.6, 'stal', { niewid: true, bezC: true });
    B.model(s ? 'auto_rajdowe_zielone' : 'auto_rajdowe_czerwone', -18.4, 9.4, Math.PI / 2, [4.2, 0.95, 1.8], { y: 0.06, bryly: [[4.2, 0.85, 1.8, 0], [2.2, 1.35, 1.5, 0]] });
    B.lampa(-18.4, 3.1, 9.3, [1, 0.86, 0.62], 5); B.s(-18.4, 3.36, 9.3, 1.2, 0.1, 0.16, 'tynk', { duch: true, mocS: 6, kol: [1.1, 1, 0.8], bezC: true, gest: 3 }); B.napis('WARSZTAT', -13.98, 3.1, 9.4, 1, 0, 2.6, 0.45, { tlo: '#2c3a2a' });
    // ---- mur strefy startowej z trzema przejściami ----
    B.sciana('z', -27.5, 27.5, -26.4, 0, 2.7, 'tynk', [[-22.6, -19, 0, 9], [-2.4, 2.4, 0, 9], [17.4, 21.4, 0, 9]], 0.34, { kol: PIAS }); for (const [a, b] of [[-27.5, -22.6], [-19, -2.4], [2.4, 17.4], [21.4, 27.5]]) B.k(-26.65, 2.7, a, -26.15, 2.82, b, 'beton', { duch: true, kol: [1.2, 1.1, 0.95], gest: 4 });
    for (const [x, z] of [[-31.5, -18], [-31.5, -9], [-30, 0], [-31.5, 8], [-31.5, 16], [-29.5, -13], [-29.5, 12], [-31, -4.5]]) B.miejsce(s, x, z);
    B.model(s ? 'radiowoz_policja' : 'toyota_corolla', -32.6, 3.6, 0.12, [1.85, 1, 4.4], { bryly: [[1.85, 0.85, 4.4, 0], [1.6, 1.4, 2.2, 0]] });
    // ---- osłony w alejach ----
    R.worki(B, -10.6, 7.6, 3.2, 'z', 4, los); R.worki(B, -20.5, 0.2, 3, 'z', 4, los); R.skrzynia(B, -16.4, 0, -2.4, 1.15); R.skrzynia(B, -16.2, 0, -3.65, 1.15); R.skrzynia(B, -16.35, 1.15, -2.9, 0.95); R.beczka(B, -15.3, -4.6); R.beczka(B, -15.9, 4.2, [0.25, 0.42, 0.7]); R.beczka(B, -15.2, 4.35, [0.75, 0.3, 0.2]);
    R.donica(B, -12, -1, 1, 3.2, los); R.palma(B, -11.9, -12.6, 6.4, los); R.palma(B, -28.9, -7.5, 5.6, los); R.palma(B, -25, 14.8, 6.8, los);
    // ---- aleja północna: stragany, auto, brama w kamienicy ----
    R.stragan(B, -19, -18.4, 0, los, s ? [0.35, 0.8, 1.4] : [1.5, 0.35, 0.3]); R.stragan(B, -14.8, -18.6, 0, los, [1.6, 1.1, 0.3]); R.stragan(B, -9.5, -25, 0, los, [0.5, 1.1, 0.5]); B.model(s ? 'auto_rumble' : 'toyota_corolla', -14.2, -23.4, Math.PI / 2 + 0.14, [4.4, 1, 1.9], { bryly: [[4.4, 0.85, 1.9, 0], [2.2, 1.4, 1.65, 0]] });
    R.worki(B, -6.6, -18.4, 2.6, 'z', 4, los); R.skrzynia(B, -7.8, 0, -13.6, 1.1); R.skrzynia(B, -8.95, 0, -13.7, 1.1); R.skrzynia(B, -7.9, 1.1, -13.65, 0.9); R.beczka(B, -22.2, -17.2); R.beczka(B, -21.6, -17.5, [0.3, 0.45, 0.32]); B.s(-24.4, 0, -24.6, 2.2, 1.1, 1, 'beton', { kol: [1.1, 1.05, 0.95] });
    B.k(-3.4, 0, -28, -2, 3.4, -11.8, 'tynk', { kol: k }); B.k(2, 0, -28, 3.4, 3.4, -11.8, 'tynk', { kol: k });      // boki bramy
    // przejazd pod budynkiem
    // (otwory w bokach bramy robi się dwiema ścianami zamiast jednej)
  });
  // brama nad alejami: usuwamy pełne boki i stawiamy z przejściami
  B.kloc = B.kloc.filter((q) => !(Math.abs(Math.abs(q.x0 + q.x1) / 2 - 2.7) < 0.01 && q.y1 === 3.4 && Math.abs(q.z1 - q.z0) > 16));
  B.sym((s) => {
    const k = s ? BLEK : KREM; for (const x of [-3, 3]) B.sciana('z', -28, -12.4, x, 0, 3.6, 'cegla', [[-24.6, -20.8, 0, 3], [-18.6, -14.2, 0, 3]], 0.5, { kol: [1.1, 1, 0.92] });
    B.k(-3.25, 3.6, -28, 3.25, 7.4, -12.4, { b: 'tynk', g: 'beton', d: 'deski' }, { kol: k, gest: 6 }); B.k(-3.45, 7.4, -28, 3.45, 7.65, -12.2, 'beton', { kol: [1.25, 1.18, 1.05], gest: 4 }); B.k(-3.4, 3.5, -28, -3.25, 3.72, -12.4, 'beton', { duch: true, kol: [1.25, 1.18, 1.05], gest: 4 }); B.k(3.25, 3.5, -28, 3.4, 3.72, -12.4, 'beton', { duch: true, kol: [1.25, 1.18, 1.05], gest: 4 });
    for (const z of [-26.2, -22.6, -19, -15.4]) for (const n of [-1, 1]) R.okno(B, n * 3.25, 4.6, z, n, 0, 1.4, 1.6); for (const x of [-1.5, 1.5]) R.okno(B, x, 4.6, -12.4, 0, 1, 1.4, 1.6); B.sciana('x', -3.25, 3.25, -12.52, 0, 3.6, 'cegla', [[-1.1, 1.1, 0, 2.8]], 0.24, { kol: [1.1, 1, 0.92] });
    B.lampa(0, 3.2, -19.7, [1, 0.76, 0.45], 6); B.s(0, 3.42, -19.7, 0.3, 0.18, 0.3, 'tynk', { duch: true, mocS: 6, kol: [1.2, 0.95, 0.6], bezC: true, gest: 3 }); R.skrzynia(B, -1.9, 0, -26.6, 1.2); R.beczka(B, 1.9, -26.7);
    // ---- kamienice dookoła (północ i zachód; drugą połowę robi obrót) ----
    let x = -36; const kolory = s ? [BIEL, ROZ, KREM, TURK] : [KREM, TURK, BIEL, OCHRA], wys = s ? [7, 10, 7.6, 6.4] : [6.6, 7.8, 10.2, 7]; [9.6, 9.4, 7.2, 6.55].forEach((w, i) => { R.fasada(B, x, -34, x + w, -27.5 - (i % 2) * 0.35, wys[i], 0, 1, los, { kol: kolory[i], mat: i === 1 ? 'tynk_odpadl' : 'tynk' }); x += w; });
    x = 3.25; [8.2, 9, 9.3, 6.2].forEach((w, i) => { R.fasada(B, x, -34, x + w, -27.5 - ((i + 1) % 2) * 0.35, wys[3 - i] + 0.7, 0, 1, los, { kol: kolory[(i + 2) % 4], mat: i === 2 ? 'cegla' : 'tynk', bez: [] }); x += w; });
    let z = -27.6; [11, 9.4, 10.2, 12, 12.4].forEach((w, i) => { R.fasada(B, -40, z, -34 - (i % 2) * 0.3, z + w, [7.2, 9.6, 6.6, 8.6, 7][i], 1, 0, los, { kol: kolory[(i + 1) % 4], mat: i === 3 ? 'cegla' : 'tynk' }); z += w; });
    // kable i sznury z proporczykami nad ulicami
    R.kabel(B, [-14, 4.3, -13], [-7.1, 6.4, -4], 0.6); R.kabel(B, [-14, 4.1, -7], [-7.1, 6.2, 3], 0.7); R.kabel(B, [-20, 6.5, -27.4], [-19, 4.1, -15], 0.8); R.kabel(B, [-26.3, 5.6, -27.4], [-23, 4.1, -14], 0.7); R.kabel(B, [-14, 3.7, 7], [-7.2, 6, 4.6], 0.5);
    for (const [a, b] of [[[-14, 4.2, -14], [-3.2, 6.2, -14.5]], [[-12, 6.4, -27.4], [-3.2, 6.4, -18]]]) { R.kabel(B, a, b, 0.8, 0.008); const T = [[1.9, 0.4, 0.3], [2, 1.7, 0.5], [0.5, 1.2, 1.7], [2, 1.95, 1.8]]; for (let i = 1; i < 14; i++) { const t = i / 14, p = [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * t); p[1] -= 0.8 * 4 * t * (1 - t); const l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l * 0.13, dz = (b[2] - a[2]) / l * 0.13; B.siatka([p[0] - dx, p[1], p[2] - dz, p[0] + dx, p[1], p[2] + dz, p[0], p[1] - 0.32, p[2]], [0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], [0, 0, 0.3, 0, 0.15, 0.3], [0, 2, 1], 'worek', { kol: T[i % 4], dwust: true, cienki: true }); } }
  });
  return { id: 'osada', nazwa: 'Osada', B, slonce: { kier: [0.6, 0.62, 0.42], kol: [1, 0.83, 0.6], moc: 3.4 }, niebo: { gora: [0.3, 0.5, 0.85], horyzont: [0.95, 0.86, 0.74], moc: 1.2 }, obrazNieba: 'niebo_osada.webp', mgla: [0.86, 0.76, 0.62, 0.006], granice: [-33.6, -27.3, 33.6, 27.3], pow: 1 };
}

// ---------- port: plac z kontenerami i hala na środku, zachód słońca ----------
const RDZA = [1.5, 0.52, 0.34], GRAN = [0.32, 0.55, 1.05], ZIEL = [0.42, 0.85, 0.55], ZOLT = [1.75, 1.2, 0.36], SZAR = [1, 1.05, 1.1], TURKUS = [0.35, 0.95, 1.05];
function port() {
  const B = new Budowa(), los = losuj(23), K = (x, z, os, L, kol, y = 0, o) => R.kontener(B, x, y, z, os, L, kol, o);
  B.k(-62, -0.5, -40, 62, 0, 24.4, 'asfalt', { gest: 5, kol: [1.9, 1.8, 1.75], bez: ['px', 'nx', 'nz', 'd'] }); B.k(-62, -3, 24.4, 62, 0.28, 25.2, 'beton', { gest: 5 }); B.k(-120, -3.4, 25.2, 120, -1.7, 150, 'beton', { kol: [0.1, 0.17, 0.22], gest: 1.2, bez: ['px', 'nx', 'nz', 'pz', 'd'] });
  B.sym((s) => {
    // ---- hala: bramy z każdej strony, pomost na piętrze, wyjście z pomostu na kontenery ----
    const H = 7.2, m = 'blacha', o = { kol: [0.85, 0.98, 1.08], gest: 6 }, P = 3.2;
    B.k(-8.2, 0, -7.2, 8.2, 0.05, 0, 'beton', { gest: 8 });
    B.sciana('x', -8, 8, -7, 0.05, 1.1, 'cegla', [[-2.2, 2.2, 0, 9], [4.2, 5.8, 1.05, 9]], 0.3, { kol: [1.1, 1, 0.94] }); B.sciana('x', -8, 8, -7, 1.1, H, m, [[-2.2, 2.2, 1.1, 3.1], [4.2, 5.8, 1.1, 2.3], [-6.4, -5, P, 5.5], [2.6, 6.6, 4.3, 6]], 0.2, o);
    B.sciana('z', -6.85, 6.85, -8, 0.05, 1.1, 'cegla', [[-3, 0.2, 0, 9], [3.4, 5, 0, 9]], 0.3, { kol: [1.1, 1, 0.94] }); B.sciana('z', -6.85, 6.85, -8, 1.1, H, m, [[-3, 0.2, 1.1, 3.2], [3.4, 5, 1.1, 2.4], [-5, 5, 4.6, 6]], 0.2, o);
    for (const x of [-7.7, -2.6, 2.6, 7.7]) B.s(x, 0.05, -6.7, 0.24, H, 0.24, 'stal', { kol: [0.75, 0.8, 0.85], gest: 5 });
    B.k(-8.3, H, -7.3, 8.3, H + 0.18, -1.3, { b: 'stal', g: 'blacha', d: 'blacha' }, { kol: [0.8, 0.86, 0.9], gest: 5 }); for (const x of [-5.2, 0, 5.2]) B.k(x - 0.12, H - 0.3, -7, x + 0.12, H, 0, 'stal', { kol: [0.7, 0.75, 0.8], duch: true, gest: 4 }); B.k(-8.3, H, -1.3, -6.6, H + 0.18, 0, 'blacha', { kol: [0.8, 0.86, 0.9] }); B.k(6.6, H, -1.3, 8.3, H + 0.18, 0, 'blacha', { kol: [0.8, 0.86, 0.9] });
    const po = { b: 'stal', g: 'stal', d: 'stal' }, pk = { kol: [0.95, 0.98, 1], gest: 7 }; B.k(-7.9, P - 0.12, -6.9, 7.9, P, -4.95, po, pk); B.k(6, P - 0.12, -4.95, 7.9, P, 0, po, pk);
    B.schody(-3.2, 0.05, -0.75, 0, -1, 1.3, P - 0.05, 'stal', 0.2, 0.27, { kol: [0.9, 0.95, 1], pelne: false }); for (const [a, b, c, d] of [[-7.85, -5, -3.95, -4.95], [-2.45, -5, 6, -4.95], [6, -4.95, 6.05, 0]]) { B.k(a, P + 1, b, c, P + 1.05, d, 'stal', { duch: true, kol: ZOLT }); B.k(a, P, b, c, P + 1.05, d, 'stal', { niewid: true, bezC: true, przestrzal: true }); const pz = d - b > 1, L = pz ? d - b : c - a, n = Math.round(L / 1.3); for (let i = 0; i <= n; i++) { const u = i / n * (L - 0.05); B.s(pz ? a + 0.025 : a + 0.025 + u, P, pz ? b + 0.025 + u : b + 0.025, 0.05, 1, 0.05, 'stal', { duch: true, kol: ZOLT, gest: 3, bezC: true }); } }
    R.skrzynia(B, -6.7, 0.05, 5.9, 1.2); R.skrzynia(B, -5.5, 0.05, 6.1, 1); R.skrzynia(B, -6.6, 1.25, 5.95, 0.9); R.skrzynia(B, 4.4, P, -6.1, 0.95); B.s(0.6, 0.05, -2.6, 2.6, 1.15, 1.1, { b: 'stal', g: 'stal' }, { kol: [0.5, 0.75, 0.6] }); B.s(1.35, 1.2, -2.6, 0.8, 0.5, 0.7, 'stal', { kol: [0.7, 0.75, 0.8] }); R.paleta(B, 3.6, 0.05, -1.2, 5); R.beczka(B, 5.6, -3.9, GRAN); R.beczka(B, 6.2, -3.4, ZOLT);
    for (const x of [-4.6, 3.6]) { B.lampa(x, 6.4, -3.4, [1, 0.88, 0.66], 13, { dol: true }); B.s(x, 6.62, -3.4, 0.6, 0.2, 0.6, 'stal', { duch: true, kol: [0.4, 0.5, 0.45], gest: 3 }); B.s(x, 6.58, -3.4, 0.45, 0.04, 0.45, 'tynk', { duch: true, mocS: 10, kol: [1.1, 0.95, 0.7], bezC: true, gest: 3 }); }
    B.napis(s ? 'HALA B' : 'HALA A', 0, 4.1, -7.12, 0, -1, 3.4, 0.75, { tlo: '#1f3c56' }); B.lampa(-0.8, 3.7, -7.7, [1, 0.72, 0.4], 5);
    // ---- droga z kontenerów na pomost ----
    K(-9, -8.55, 'x', 12, s ? ZIEL : GRAN); B.k(-6.5, 2.6, -8.1, -4.9, 2.9, -7.1, 'stal', { kol: SZAR }); B.schody(-18.55, 0, -8.55, 1, 0, 1.5, 2.6, 'stal', 0.2, 0.27, { kol: [0.95, 0.98, 1] }); R.skrzynia(B, -13.6, 2.6, -8.9, 0.95);
    // ---- północne rzędy kontenerów ----
    K(-16.8, -14.2, 'x', 12, RDZA); K(-16.2, -14.2, 'x', 12, SZAR, 2.6); K(-17.5, -20.4, 'x', 12, s ? TURKUS : ZOLT); K(-7, -15.8, 'z', 6, ZIEL, 0, { otwarty: 2 }); K(-2.6, -21.4, 'x', 6, RDZA); K(-2.4, -21.4, 'x', 6, GRAN, 2.6); K(-9.9, -21.6, 'x', 6, GRAN, 0, { otwarty: 2 });
    // ---- południowe rzędy ----
    K(-12.4, 14.6, 'z', 12, s ? RDZA : TURKUS); K(-12.4, 14.6, 'z', 12, ZOLT, 2.6); K(-18.4, 13.6, 'z', 12, GRAN); K(-6, 11.4, 'x', 6, SZAR, 0, { otwarty: 2 }); K(-6.2, 18.9, 'x', 6, RDZA); K(-18.6, 21.9, 'x', 6, ZIEL, 0, { otwarty: 1 });
    // ---- mur strefy startowej ----
    K(-24.6, -15.6, 'z', 12, s ? GRAN : RDZA); K(-24.6, 0.2, 'z', 12, ZIEL); K(-24.6, 0.2, 'z', 12, s ? RDZA : GRAN, 2.6); K(-24.6, 15.8, 'z', 12, SZAR); K(-24.6, 15.2, 'z', 12, ZOLT, 2.6);
    for (const [x, z] of [[-30.8, -19], [-30.8, -12], [-30.6, -5], [-30.8, 2], [-30.8, 9], [-30.6, 16], [-28.6, -8.5], [-28.6, 8.2]]) B.miejsce(s, x, z);
    // ---- plac przed halą i drobiazgi ----
    const zap = (x, z, w, d) => { B.s(x, 0, z, w, 0.35, d, 'beton', { kol: [1.2, 1.15, 1.05] }); B.s(x, 0.35, z, w > d ? w : w * 0.5, 0.6, w > d ? d * 0.5 : d, 'beton', { kol: [1.2, 1.15, 1.05] }); B.k(x - (w > d ? w / 2 : w * 0.26), 0.62, z - (w > d ? d * 0.26 : d / 2), x + (w > d ? w / 2 : w * 0.26), 0.8, z + (w > d ? d * 0.26 : d / 2), 'tynk', { duch: true, kol: ZOLT }); };
    zap(-12.6, -2.4, 0.6, 2.8); zap(-17.2, 2.4, 0.6, 2.8); zap(-15, 5.9, 2.8, 0.6); R.worki(B, -20.2, -2.8, 3, 'z', 4, los); R.paleta(B, -11.6, 0, 3.4, 7); R.skrzynia(B, -11.8, 0, 5, 1.15); R.beczka(B, -21.6, -6.6, RDZA); R.beczka(B, -21, -7.1, GRAN); R.beczka(B, -10.1, -11.3, ZOLT); R.paleta(B, -13.2, 0, -11.2, 6); R.skrzynia(B, -21.6, 0, -11.2, 1.2); R.skrzynia(B, -3.4, 0, -12.6, 1.2); R.skrzynia(B, -2.1, 0, -12.7, 1); R.skrzynia(B, -15.4, 0, 8.6, 1.1); R.skrzynia(B, -9.4, 0, 21.8, 1.1); for (let i = 0; i < 3; i++) R.opona(B, -9.1, i * 0.2, 9); B.s(-9.1, 0, 9, 0.6, 0.6, 0.6, 'stal', { niewid: true, bezC: true });
    B.model(s ? 'auto_rajdowe_zielone' : 'auto_rumble', -28.3, -22, Math.PI / 2, [4.4, 1, 1.9], { bryly: [[4.4, 0.8, 1.9, 0]] });
    for (const [x, z, nx, nz] of [[-21.4, -9.4, 1, 0], [-15, 10.4, 0, -1], [-22, 23.4, 0, -1]]) R.latarnia(B, x, z, 6.2, nx, nz, { kol: [1, 0.7, 0.38], moc: 20 });
    // pasy na asfalcie
    for (let z = -5; z < 5.5; z += 2.5) B.k(-22.6, 0, z, -9.6, 0.008, z + 0.12, 'tynk', { duch: true, bezC: true, kol: ZOLT, gest: 3 });
    // boki placu: kontenery w trzech warstwach
    [-22, -9.6, 2.8, 15.2].forEach((z, i) => { for (let y = 0; y < (i % 2 ? 2 : 3); y++) K(-33.6, z + 3.2, 'z', 12, [RDZA, GRAN, SZAR, ZIEL, ZOLT, TURKUS][(i * 2 + y * 5 + s) % 6], y * 2.6); });
  });
  // ---- tło: magazyny od północy, nabrzeże, statek i dźwigi od południa ----
  let x = -36; [14, 12, 16, 13, 17].forEach((w, i) => { const h = [7.5, 9.5, 8, 10.4, 7.8][i], m = i % 2 ? 'cegla' : 'blacha'; B.k(x, 0, -34, x + w, h, -24.6, { b: m, g: 'blacha' }, { kol: [[0.8, 0.9, 1], [1, 0.9, 0.82], [1, 0.85, 0.65], [0.95, 0.85, 0.8], [0.7, 0.9, 0.85]][i], gest: 5, bez: ['nz', 'd'] }); for (let a = x + 2.6; a < x + w - 1.4; a += 5) { R.brama(B, a, 0, -24.6, 0, 1, 3.4, 3.4, { kol: [0.7, 0.8, 0.95] }); R.okno(B, a, 5, -24.6, 0, 1, 2.4, 1.2, { noc: i % 2 === 0 }); } x += w; }); B.napis('PORT PÓŁNOCNY', -3, 6.6, -24.6, 0, 1, 7, 1.2, { tlo: '#5a2c1c' });
  for (let i = -35; i <= 35; i += 7) B.toczony(i, 0.28, 24.8, [[0.2, 0], [0.16, 0.1], [0.14, 0.36], [0.26, 0.42], [0.24, 0.52], [0, 0.55]], 'stal', { kol: [0.35, 0.33, 0.3], seg: 9 });
  B.k(-60, 0, 24.05, 60, 5, 24.35, 'stal', { niewid: true, bezC: true, przestrzal: true }); for (let i = -36; i <= 36; i += 3) B.s(i, 0.28, 24.5, 0.06, 0.95, 0.06, 'stal', { duch: true, kol: ZOLT, gest: 3 }); for (const y of [0.75, 1.2]) B.k(-37, y, 24.47, 37, y + 0.05, 24.53, 'stal', { duch: true, kol: ZOLT, gest: 3 });
  { const z0 = 30, z1 = 46, kad = [0.55, 0.2, 0.16]; B.k(-48, -2.4, z0, 38, 3.2, z1, { b: 'blacha', g: 'stal' }, { kol: [0.24, 0.3, 0.38], gest: 2.5 }); B.k(-48, -2.4, z0 - 0.05, 38, 0.1, z0, 'blacha', { duch: true, kol: kad, gest: 2.5 }); B.plat([38, -2.4, z0], [47, -2.4, 38], [50, 4.6, 38], [38, 3.2, z0], 'blacha', { kol: [0.24, 0.3, 0.38], dwust: true }); B.plat([47, -2.4, 38], [38, -2.4, z1], [38, 3.2, z1], [50, 4.6, 38], 'blacha', { kol: [0.24, 0.3, 0.38], dwust: true });
    B.k(-46, 3.2, 32, -36, 13, 44, { b: 'tynk', g: 'beton' }, { kol: BIEL, gest: 3 }); B.k(-47, 13, 30.5, -36.5, 15.6, 45.5, { b: 'tynk', g: 'beton' }, { kol: BIEL, gest: 3 }); for (let q = 0; q < 6; q++) R.okno(B, -45.6 + q * 1.7, 13.7, 30.5, 0, -1, 1.3, 1.1, { noc: true }); for (let y = 4.4; y < 12; y += 2.6) for (let q = 0; q < 4; q++) R.okno(B, -44.6 + q * 2.4, y, 32, 0, -1, 1, 1, { noc: (q + y) % 2 > 0.7 }); B.k(-45, 15.6, 36, -41, 20, 40, 'blacha', { kol: RDZA, gest: 3 });
    const kol = [RDZA, GRAN, SZAR, ZIEL, ZOLT, TURKUS]; for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) for (let y = 0; y < 1 + (i * 7 + j * 3) % 3; y++) B.s(-27 + i * 12.6, 3.2 + y * 2.6, 33 + j * 2.7, 12, 2.55, 2.44, 'blacha', { kol: kol[(i * 5 + j * 2 + y * 3) % 6], obrT: true, gest: 2.5 }); }
  for (const dx of [-14, 17]) { const z = [1.6, 0.75, 0.25]; for (const x of [dx - 5, dx + 5]) { for (const q of [26.4, 28.6]) B.s(x, 0, q, 0.7, 19, 0.7, 'stal', { kol: z, gest: 3 }); B.k(x - 0.4, 9, 26, x + 0.4, 9.6, 29, 'stal', { kol: z, gest: 3 }); } B.k(dx - 5.4, 18.6, 26, dx + 5.4, 20, 29, 'stal', { kol: z, gest: 3 }); for (const x of [dx - 1.6, dx + 1.6]) B.k(x - 0.35, 20, 12, x + 0.35, 21.1, 52, 'stal', { kol: z, gest: 3 }); B.k(dx - 2.2, 18.2, 33, dx + 2.2, 20, 36, 'tynk', { kol: BIEL, gest: 3 }); B.s(dx, 20, 27.5, 1.2, 9, 1.2, 'stal', { kol: z, gest: 3 }); for (const q of [13, 50]) R.kabel(B, [dx, 29, 27.5], [dx, 21, q], 0.2, 0.06, [0.5, 0.3, 0.15], 6); for (const q of [-0.8, 0.8]) R.kabel(B, [dx + q, 18.2, 34.5], [dx + q, 11.4, 34.5], 0, 0.03, [0.1, 0.1, 0.1], 2); B.s(dx, 8.8, 34.5, 6, 2.55, 2.44, 'blacha', { kol: TURKUS, obrT: true, gest: 3 }); }
  return { id: 'port', nazwa: 'Port', B, slonce: { kier: [-0.82, 0.34, 0.42], kol: [1, 0.6, 0.32], moc: 3.6 }, niebo: { gora: [0.42, 0.44, 0.62], horyzont: [1, 0.72, 0.56], moc: 1.35, ziemia: [0.3, 0.3, 0.34] }, obrazNieba: 'niebo_port.webp', mgla: [0.72, 0.52, 0.45, 0.007], granice: [-32.2, -24.4, 32.2, 24], mokro: 0.45, ileBlaskow: 6, probkiY: [0.9, 2.4, 4.3], pow: 1 };
}

// ---------- zaułek: nocna ulica po deszczu, neony (tryb „Walka”) ----------
function zaulek() {
  const B = new Budowa(), los = losuj(37); const neon = (txt, x, y, z, nx, nz, w, h, kol, moc = 6) => { const j = Math.max(...kol), hx = '#' + kol.map((v) => Math.round(70 + 185 * v / j).toString(16).padStart(2, '0')).join(''); B.napis(txt, x, y, z, nx, nz, w, h, { neon: true, pismo: hx, tlo: '#0b0910' }); B.lampa(x + nx * 0.7, y, z + nz * 0.7, kol, moc, { zas: 15 }); B.neony.push({ x: x + nx * 0.3, y, z: z + nz * 0.3, kol: kol.map((v) => v * 1.4), blask: w * 0.5 }); }, pas = (x0, y0, z0, x1, y1, z1, kol, m = 2.6) => B.k(x0, y0, z0, x1, y1, z1, 'tynk', { duch: true, bezC: true, mocS: m, kol, gest: 3 });
  const ROZA = [1, 0.16, 0.5], CYJAN = [0.15, 0.8, 1], FIOL = [0.6, 0.25, 1], POM = [1, 0.5, 0.14], ZLE = [0.3, 1, 0.45];
  B.k(-40, -0.5, -5, 40, 0, 5, 'asfalt', { gest: 8, kol: [1.5, 1.5, 1.6], bez: ['px', 'nx', 'pz', 'nz', 'd'] }); for (const s of [-1, 1]) { B.k(-40, -0.5, s * 5, 40, 0.14, s * 8.4, 'kafle', { gest: 8, kol: [0.8, 0.8, 0.82], bez: ['px', 'nx', 'd'] }); B.k(-40, -0.5, s * 4.86, 40, 0.15, s * 5, 'beton', { gest: 5 }); }
  for (let x = -20; x < 20; x += 4) B.k(x, 0, -0.07, x + 2, 0.006, 0.07, 'tynk', { duch: true, bezC: true, kol: BIEL, gest: 3 }); for (let i = 0; i < 8; i++) B.k(10.6, 0, -4.4 + i * 1.15, 13.4, 0.006, -3.8 + i * 1.15, 'tynk', { duch: true, bezC: true, kol: [1, 0.98, 0.92], gest: 4 });
  // pierzeja północna i południowa
  const kol = [[0.8, 0.7, 0.66], [0.62, 0.7, 0.8], [0.85, 0.78, 0.66], [0.7, 0.62, 0.68], [0.72, 0.78, 0.74], [0.82, 0.72, 0.6]]; for (const s of [-1, 1]) { let x = -30; [10, 9, 11, 8.5, 11.5, 10].forEach((w, i) => { const h = [9, 12.6, 10, 15.6, 9.6, 12.4][(i + (s > 0 ? 3 : 0)) % 6], z = s * (8.4 + (i % 2) * 0.12); if (s < 0) R.fasada(B, x, -20, x + w, z, h, 0, 1, los, { kol: kol[i], mat: ['cegla', 'tynk', 'cegla', 'tynk_odpadl', 'tynk', 'cegla'][i], noc: true, parter: false }); else R.fasada(B, x, z, x + w, 20, h, 0, -1, los, { kol: kol[5 - i], mat: ['tynk', 'cegla', 'tynk_odpadl', 'cegla', 'tynk', 'cegla'][i], noc: true, parter: false }); x += w; }); }
  // partery: sklepy ze świecącymi witrynami, bramy, drzwi
  const sklep = (x, s, w, kolS, ciep = [1, 0.85, 0.6]) => { const z = s * 8.4, n = -s; B.k(x - w / 2, 0.14, z + n * 0.0, x + w / 2, 3.1, z + n * 0.22, 'beton', { kol: [0.5, 0.5, 0.55] }); const ok = Math.max(1, Math.round((w - 1.4) / 1.8)), kr = (w - 1.5) / ok; for (let i = 0; i < ok; i++) { const a = x - w / 2 + 0.15 + (i + 0.5) * kr; R.naScianie(B, a, 0.75, z + n * 0.22, 0, n, kr - 0.18, 1.85, 'witryna', { mocS: 1.25, rama: 'stal', kol: ciep }); } R.naScianie(B, x + w / 2 - 0.75, 0.14, z + n * 0.22, 0, n, 1.05, 2.35, 'drzwi', { rama: 'stal', kol: kolS.map((v) => 0.4 + v * 0.8) }); B.lampa(x, 1.7, z + n * 1.1, ciep, 3.2, { zas: 9 }); };
  sklep(-15.2, -1, 7.6, ROZA); neon('RAMEN', -15.2, 3.62, -8.18, 0, 1, 3.6, 0.85, ROZA); sklep(-4.6, -1, 8.2, CYJAN, [0.75, 0.9, 1]); neon('SALON GIER', -4.6, 3.62, -8.18, 0, 1, 4.6, 0.85, CYJAN); sklep(6, -1, 7, POM); neon('BAR 24H', 6, 3.62, -8.18, 0, 1, 3.4, 0.85, POM); R.brama(B, 14.6, 0.14, -8.4, 0, 1, 4, 3, { kol: [0.5, 0.6, 0.75] }); neon('HOTEL', 19.6, 5.4, -8.2, 0, 1, 3, 0.9, FIOL, 5);
  sklep(-11, 1, 8.4, ZLE, [0.85, 1, 0.8]); neon('APTEKA', -11, 3.62, 8.18, 0, -1, 3.2, 0.85, ZLE); sklep(1.6, 1, 7.6, POM); neon('PIEKARNIA', 1.6, 3.62, 8.18, 0, -1, 4, 0.85, POM, 5); sklep(12.4, 1, 8, ROZA, [1, 0.6, 0.8]); neon('KARAOKE', 12.4, 3.62, 8.18, 0, -1, 4, 0.85, ROZA); R.brama(B, -19.2, 0.14, 8.4, 0, -1, 3.6, 2.8, { kol: [0.8, 0.5, 0.4] });
  for (const [x, s, c] of [[-15.2, -1, ROZA], [6, -1, POM], [1.6, 1, POM]]) R.markiza(B, x, 3.12, s * 8.18, 0, -s, 6.4, 1.3, c.map((v) => 0.25 + v * 1.1));
  // pionowe szyldy świecące
  for (const [x, s, k, h] of [[-9.6, -1, FIOL, 3.4], [1.1, -1, ROZA, 4], [10.6, -1, CYJAN, 3], [-5.3, 1, CYJAN, 3.8], [6.9, 1, FIOL, 3.2], [18, 1, POM, 3.6]]) { const z = s * 7.75; B.k(x - 0.14, 4.7, z - 0.42, x + 0.14, 4.7 + h, z + 0.42, 'stal', { duch: true, kol: [0.25, 0.25, 0.3], gest: 3 }); for (const e of [-1, 1]) { pas(x + e * 0.15 - 0.015, 4.8, z - 0.34, x + e * 0.15 + 0.015, 4.6 + h, z - 0.28, k); pas(x + e * 0.15 - 0.015, 4.8, z + 0.28, x + e * 0.15 + 0.015, 4.6 + h, z + 0.34, k); for (let y = 5.2; y < 4.4 + h; y += 0.7) pas(x + e * 0.15 - 0.015, y, z - 0.16, x + e * 0.15 + 0.015, y + 0.4, z + 0.16, k, 2); } B.lampa(x, 4.8 + h / 2, z - s * 0.8, k, 5, { zas: 13 }); B.neony.push({ x, y: 4.8 + h / 2, z, kol: k.map((v) => v * 1.3), blask: 1.6 }); }
  // koniec ulicy: klub „Smok” na wschodzie, brama i ogrodzenie na zachodzie
  B.k(21.6, 0, -8.4, 34, 9, 8.4, { b: 'cegla', g: 'beton' }, { kol: [0.5, 0.42, 0.5], gest: 6, bez: ['d', 'px'] }); B.k(20.4, 0, -3.4, 21.6, 0.16, 3.4, 'beton', { kol: [0.8, 0.8, 0.85], stopien: true }); B.k(20.9, 0.16, -2.6, 21.6, 0.32, 2.6, 'beton', { kol: [0.8, 0.8, 0.85], stopien: true }); R.naScianie(B, 21.6, 0.32, -0.72, -1, 0, 1.4, 2.6, 'drzwi', { rama: 'stal', kol: [1.2, 0.35, 0.3] }); R.naScianie(B, 21.6, 0.32, 0.72, -1, 0, 1.4, 2.6, 'drzwi', { rama: 'stal', kol: [1.2, 0.35, 0.3] }); neon('KLUB SMOK', 21.55, 4.2, 0, -1, 0, 6.4, 1.3, [1, 0.12, 0.1], 11); for (const s of [-1, 1]) { pas(21.52, 0.3, s * 2 - 0.05, 21.58, 3.4, s * 2 + 0.05, ROZA); pas(21.52, 0.5, s * 6 - 0.06, 21.58, 6.5, s * 6 + 0.06, FIOL, 2.6); B.toczony(20.7, 0, s * 3, [[0.42, 0], [0.42, 0.12], [0.3, 0.2], [0.34, 0.7], [0.44, 0.9], [0.2, 0.95]], 'beton', { kol: [0.8, 0.78, 0.72] }); B.s(20.7, 0, s * 3, 0.8, 0.95, 0.8, 'beton', { niewid: true, bezC: true }); R.krzak(B, 20.7, 0.95, s * 3, 0.5, los); } pas(21.52, 3.35, -2, 21.58, 3.45, 2, ROZA);
  B.k(-22.6, 0, -8.4, -22.3, 1.1, 8.4, 'cegla', { kol: [0.8, 0.7, 0.66] }); B.k(-22.6, 1.1, -8.4, -22.3, 6, 8.4, 'stal', { niewid: true, bezC: true }); for (let z = -8.2; z <= 8.2; z += 0.27) B.s(-22.45, 1.1, z, 0.03, 1.7, 0.03, 'stal', { duch: true, kol: [0.2, 0.22, 0.24], gest: 2, bezC: true }); for (const y of [1.3, 2.7]) B.k(-22.48, y, -8.4, -22.42, y + 0.05, 8.4, 'stal', { duch: true, kol: [0.2, 0.22, 0.24], gest: 3 });
  B.k(-60, -0.5, -30, -40, 0, 30, 'asfalt', { gest: 2 }); for (const [x, z, w, h, d] of [[-52, -16, 14, 22, 16], [-54, 8, 12, 30, 14], [-66, -4, 12, 38, 12], [44, -24, 14, 26, 14], [48, 20, 16, 34, 14], [46, 0, 10, 20, 12]]) { B.s(x, 0, z, w, h, d, { b: 'tynk', g: 'beton' }, { kol: [0.45, 0.48, 0.6], gest: 1.5 }); const e = x < 0 ? 1 : -1; for (let y = 3; y < h - 2; y += 3) for (let q = -d / 2 + 1.5; q < d / 2 - 1; q += 2.4) if (los() < 0.5) R.naScianie(B, x + e * w / 2, y, z + q, e, 0, 1.4, 1.5, 'okno_noc', { mocS: 1.5, gest: 2 }); }
  // rzeczy na ulicy
  B.model('auto_rumble', -17.6, 3.7, Math.PI / 2, [4.5, 1.1, 2], { bryly: [[4.5, 0.85, 2, 0], [2.2, 1.2, 1.7, 0]] }); B.model('toyota_corolla', 15.4, -3.7, -Math.PI / 2, [4.6, 1.1, 2], { bryly: [[4.6, 0.95, 2, 0], [2.4, 1.5, 1.7, 0]] }); B.model('auto_rajdowe_czerwone', 5.6, 3.8, Math.PI / 2 + 0.04, [4.4, 1, 2], { bryly: [[4.4, 0.85, 2, 0], [2.2, 1.24, 1.7, 0]] });
  const kosz = (x, z, k) => { B.s(x, 0.14, z, 1.9, 1.15, 0.95, 'stal', { kol: k }); B.s(x, 1.29, z, 1.96, 0.1, 1.02, 'stal', { kol: k.map((v) => v * 0.7) }); }; kosz(-9.8, -7.4, [0.35, 0.6, 0.42]); kosz(17.8, 7.5, [0.35, 0.45, 0.65]); R.skrzynia(B, -20.4, 0.14, -7.3, 1); R.skrzynia(B, -21.5, 0.14, -7.2, 1.1); R.skrzynia(B, -20.9, 1.14, -7.3, 0.8); R.beczka(B, 10.4, -7.5, [0.5, 0.25, 0.18], 0.14); R.beczka(B, 11, -7.1, [0.25, 0.35, 0.5], 0.14); R.paleta(B, -5, 0.14, 7.5, 4);
  for (const [x, s] of [[-13, 1], [-1.5, -1], [9.5, 1], [-20, -1], [18.6, -1]]) R.latarnia(B, x, s * 5.5, 5.4, 0, -s, { kol: [1, 0.78, 0.5], moc: 26 });
  B.s(-2.6, 0.14, -7.5, 1.1, 1.9, 0.8, 'stal', { kol: [0.9, 0.2, 0.18] }); R.naScianie(B, -2.6, 0.5, -7.1, 0, 1, 0.9, 1.3, 'witryna', { mocS: 2, kol: [0.7, 1, 1.1], rama: 'stal', gr: 0.02 }); B.lampa(-2.6, 1.2, -6.6, CYJAN, 1.6, { zas: 7 });
  R.kabel(B, [-14, 7.5, -8.4], [-11, 7.8, 8.4], 1); R.kabel(B, [2, 8, -8.4], [4, 7.4, 8.4], 1.1); R.kabel(B, [13, 8.2, -8.4], [11, 8, 8.4], 0.9);
  // lampiony nad ulicą
  for (const [x, k] of [[-8, [1, 0.3, 0.12]], [0, [1, 0.42, 0.14]], [8, [1, 0.3, 0.12]]]) { R.kabel(B, [x, 6.2, -8.4], [x, 6.2, 8.4], 0.9, 0.012); for (const z of [-5, -2.5, 0, 2.5, 5]) { const y = 6.2 - 0.9 * (1 - (z / 8.4) ** 2) - 0.42; B.toczony(x, y, z, [[0.09, 0], [0.2, 0.08], [0.24, 0.2], [0.2, 0.32], [0.09, 0.4], [0, 0.4]], 'tynk', { kol: k.map((v) => v * 2.6), mocS: 0.9, seg: 10, cienki: true }); } B.lampa(x, 5, 0, k, 8, { zas: 13 }); B.neony.push({ x, y: 5.1, z: 0, kol: k, blask: 1.2 }); }
  // granice areny; miejsca, z których wychodzą przeciwnicy
  for (const s of [-1, 1]) B.k(-23, 3.1, s * 8.4, 22, 9, s * 8.7, 'stal', { niewid: true, bezC: true }); B.miejsce(0, -19, 0); for (const [x, z] of [[-21, -3.5], [-21, 3], [19.6, -1.2], [19.6, 1.2], [14.6, -7.6], [-19.2, 7.4], [19.4, 6.4], [19.4, -6.6], [-12.2, -7.3], [-1.2, -7.4], [8.7, -7.3], [-7.6, 7.3], [4.6, 7.3], [15.6, 7.3]]) B.miejsce(1, x, z);
  return { id: 'zaulek', nazwa: 'Zaułek', B, slonce: { kier: [0.5, 0.6, -0.62], kol: [0.5, 0.62, 1], moc: 0.16 }, niebo: { gora: [0.05, 0.06, 0.13], horyzont: [0.2, 0.14, 0.27], moc: 1.1 }, obrazNieba: 'niebo_noc.webp', mgla: [0.09, 0.07, 0.13, 0.012], granice: [-22.2, -8.2, 21.4, 8.2], mokro: 1, ileBlaskow: 12, probkiY: [0.9, 1.8, 3.2], gestosc: 7, pow: 1 };
}

export const MAPY = { osada, port, zaulek, klub, dziedziniec };
export const mapa = (id) => MAPY[id]();
