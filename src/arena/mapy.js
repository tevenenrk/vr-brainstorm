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
    B.sciana('z', -27.5, 27.5, -26.4, 0, 2.7, 'tynk_odpadl', [[-22.6, -19, 0, 9], [-2.4, 2.4, 0, 9], [17.4, 21.4, 0, 9]], 0.34, { kol: PIAS }); for (const [a, b] of [[-27.5, -22.6], [-19, -2.4], [2.4, 17.4], [21.4, 27.5]]) B.k(-26.65, 2.7, a, -26.15, 2.82, b, 'beton', { duch: true, kol: [1.2, 1.1, 0.95], gest: 4 });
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

export const MAPY = { osada };
export const mapa = (id) => MAPY[id]();
