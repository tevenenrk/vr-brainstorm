// ASSETY_VR – gesty: ruchy rąk, głowy i tułowia nakładane na chód, stanie i siedzenie.
//
// Jak opisać gest: klatki [czas_s, { R: dłoń, L: dłoń, cialo: {…} }]. R = ręka wiodąca (domyślnie prawa), L = druga.
//   poz  [na zewnątrz, w górę, w przód] w metrach. Początek: środek między barkami; przy ref 'glowa' środek głowy.
//   f    kierunek palców, k – kierunek kciuka (te same osie). Razem dają ustawienie dłoni.
//   lok  0 = łokieć w dół i do tyłu, 1 = łokieć w bok
//   palce  nazwa z PALCE albo [kciuk, wskazujący, środkowy, serdeczny, mały, rozstaw]; 0 = prosty, 1 = zgięty, kciuk −1 = odstawiony
//   cialo  dodatki do pozy (radiany): cY obrót klatki (+ wysuwa prawy bark), cP pochylenie, hP głowa w dół, hY, hR, aLS/aRS uniesienie barków
// oburacz [x, y, z] = druga dłoń chwyta ten sam przedmiot, tyle od chwytu ręki wiodącej (układ dłoni: y palce, z kciuk)
// petla [od, do] = gest trwa do przerwania (stopGesture) i powtarza ten odcinek. zdarzenia [[czas, nazwa]].
import * as THREE from 'three';

export const PALCE = {
  luzno: [0.15, 0.2, 0.26, 0.32, 0.38, 0], otwarta: [0, 0.02, 0.02, 0.04, 0.06, 0.25], rozcapierzona: [-0.4, 0, 0, 0, 0, 1], piesc: [0.8, 1, 1, 1, 1, 0],
  wskaz: [0.7, 0, 0.95, 1, 1, 0], kciuk: [-1, 1, 1, 1, 1, 0], chwyt: [0.65, 0.72, 0.78, 0.84, 0.9, 0], pistolet: [0.5, 0.35, 0.8, 0.85, 0.9, 0], wiktoria: [0.8, 0, 0, 1, 1, 0.9], uscisk: [0.1, 0.25, 0.3, 0.35, 0.4, 0],
};
const d = (poz, f, k, palce, lok = 0, ref = 'klatka') => ({ poz, f, k, palce, lok, ref });
const obie = (x) => ({ R: x, L: x });
const faluj = (n, dt, t0, a, b) => Array.from({ length: n }, (_, i) => [t0 + i * dt, i % 2 ? b : a]);

const mach1 = { R: d([0.40, 0.14, 0.2], [0.42, 0.9, 0.1], [-0.9, 0.42, 0], 'rozcapierzona', 0.3), cialo: { hR: 0.05 } };
const mach2 = { R: d([0.33, 0.15, 0.2], [-0.3, 0.95, 0.1], [-0.95, -0.3, 0], 'rozcapierzona', 0.3), cialo: { hR: 0.05 } };
const klas1 = obie(d([0.05, -0.16, 0.33], [-0.1, 0.62, 0.78], [0, 0.78, -0.62], 'otwarta', 0.2));
const klas2 = obie(d([0.17, -0.18, 0.31], [-0.1, 0.62, 0.78], [0.25, 0.75, -0.62], 'otwarta', 0.2));
const uscisk = (y) => ({ R: d([0.12, -0.27 + y, 0.4], [-0.15, 0.02, 1], [0, 1, 0], 'uscisk'), cialo: { cY: 0.12, cP: 0.05 } });
const wol = (p) => ({ R: d([0.24, -0.12, 0.33], [-0.2, 0.55, 0.8], [1, 0, 0.25], p), cialo: { hP: -0.04 } });
const kciuk = (y, z) => ({ R: d([0.2, y, z], [-0.35, 0.05, 0.95], [0, 1, 0], 'kciuk') });
const biodra = obie(d([0.235, -0.43, 0.02], [-0.35, -0.55, 0.75], [-0.6, 0.3, -0.7], [0.2, 0.3, 0.35, 0.4, 0.45, 0], 1));
const zalozone = {
  R: d([-0.06, -0.24, 0.19], [-0.95, 0.12, -0.12], [0.1, 1, 0.1], [0.2, 0.35, 0.4, 0.45, 0.5, 0], 0.35),
  L: d([-0.05, -0.17, 0.25], [-0.95, -0.15, -0.2], [-0.1, 1, 0.15], [0.3, 0.4, 0.45, 0.5, 0.5, 0], 0.35), cialo: { cP: 0.02 },
};
const garda = {
  R: d([0.09, -0.06, 0.24], [-0.15, 0.85, 0.45], [-0.15, 0.42, -0.85], 'piesc', 0.1),
  L: d([0.1, -0.03, 0.34], [-0.15, 0.85, 0.45], [-0.15, 0.42, -0.85], 'piesc', 0.1), cialo: { cY: -0.25, cP: 0.1, hY: 0.2 },
};
const uderzenie = { R: d([0.03, -0.02, 0.57], [0, 0, 1], [-1, 0.1, 0], 'piesc', 0.4), L: garda.L, cialo: { cY: 0.4, sY: 0.25, cP: 0.14, hY: -0.5 } };
const ramiona = { ...obie(d([0.35, -0.24, 0.24], [0.65, 0.15, 0.75], [0.8, 0.1, -0.6], 'otwarta')), cialo: { aLS: 1.1, aRS: 1.1, hR: 0.16, hP: 0.05 } };
const ROZSTAW_MIECZA = 0.115;                           // odległość dłoni na rękojeści
function miecz(poz, f, k, cialo = {}) {                 // druga dłoń niżej na rękojeści; oś „na zewnątrz” drugiej ręki jest odwrotna
  const n = new THREE.Vector3(...k).normalize(), m = ROZSTAW_MIECZA;
  return { R: d(poz, f, k, 'chwyt', 0.25), L: d([-(poz[0] - n.x * m), poz[1] - n.y * m, poz[2] - n.z * m], [-f[0] * 0.4 - 0.5, f[1], f[2]], [-k[0], k[1], k[2]], 'chwyt', 0.25), cialo };
}
const CHWYT_MIECZA = [0, 0, -ROZSTAW_MIECZA];
const gotowy = (y = -0.33) => miecz([0.03, y, 0.3], [-0.5, -0.45, 0.72], [-0.05, 0.86, 0.5], { cP: 0.06, cY: 0.1 });
const mowP = d([0.22, -0.28, 0.28], [-0.2, 0.15, 0.95], [0.4, 0.9, 0], 'luzno'), mowL = d([0.2, -0.32, 0.24], [-0.3, 0.1, 0.9], [0.2, 0.95, 0], 'luzno'), mowO = d([0.27, -0.2, 0.31], [0.05, 0.3, 0.95], [0.85, 0.5, -0.1], 'otwarta');

export const GESTY = {
  // --- powitania i odpowiedzi (kończą się same)
  pomachaj: { opis: 'Macha ręką', T: 2.6, klatki: [[0, mach1], ...faluj(8, 0.27, 0.35, mach1, mach2)] },
  zasalutuj: { opis: 'Salutuje', T: 2.2, klatki: [[0, { R: d([0.225, -0.04, 0.03], [-0.75, 0.6, 0.12], [-0.1, -0.3, -1], 'otwarta', 1, 'glowa'), cialo: { hP: -0.05, cP: -0.05 } }]] },
  kciuk: { opis: 'Pokazuje kciuk w górę', T: 2.0, klatki: [[0, kciuk(-0.17, 0.36)], [0.5, { ...kciuk(-0.12, 0.41), cialo: { hP: 0.08 } }], [0.8, kciuk(-0.14, 0.39)]] },
  wiktoria: { opis: 'Pokazuje znak zwycięstwa', T: 2.0, klatki: [[0, { R: d([0.3, 0.02, 0.27], [0.1, 1, 0.1], [-1, 0.1, 0], 'wiktoria', 0.2) }]] },
  podaj_reke: { opis: 'Wyciąga rękę do uścisku', T: 3.0, klatki: [[0, uscisk(0)], [1.2, uscisk(0)], ...faluj(6, 0.18, 1.38, uscisk(0.035), uscisk(-0.03))], zdarzenia: [[1.3, 'uscisk']] },
  przywolaj: { opis: 'Przywołuje ręką „chodź tu”', T: 2.4, klatki: [[0, wol('otwarta')], ...faluj(6, 0.3, 0.45, wol([0.2, 0.75, 0.75, 0.75, 0.75, 0]), wol('otwarta'))] },
  tak: { opis: 'Kiwa głową „tak”', T: 1.5, klatki: [[0, 0], [0.2, 0.3], [0.45, -0.08], [0.7, 0.25], [0.95, -0.04], [1.2, 0.12], [1.5, 0]].map(([t, hP]) => [t, { cialo: { hP } }]) },
  nie: { opis: 'Kręci głową „nie”', T: 1.7, klatki: [[0, 0], [0.22, 0.42], [0.55, -0.42], [0.88, 0.36], [1.2, -0.25], [1.6, 0]].map(([t, hY]) => [t, { cialo: { hY } }]) },
  wzrusz_ramionami: { opis: 'Wzrusza ramionami', T: 1.7, klatki: [[0, obie(d([0.32, -0.32, 0.22], [0.55, 0.05, 0.8], [0.9, 0.1, -0.5], 'otwarta'))], [0.4, ramiona], [1.0, ramiona], [1.5, obie(d([0.32, -0.34, 0.22], [0.55, 0, 0.8], [0.9, 0.1, -0.5], 'luzno'))]] },
  radosc: { opis: 'Cieszy się z rękami w górze', T: 2.6, klatki: [[0, { ...obie(d([0.27, 0.05, 0.16], [0, 0.95, 0.2], [-0.8, 0.1, -0.5], 'piesc', 0.5)), cialo: { cP: 0.08 } }],
    ...faluj(6, 0.36, 0.3, { ...obie(d([0.27, 0.42, 0.06], [0.1, 1, 0.05], [-0.8, 0.1, -0.5], 'piesc', 0.6)), cialo: { cP: -0.12, hP: -0.15, ry: 0.015 } }, { ...obie(d([0.29, 0.27, 0.1], [0.1, 0.95, 0.2], [-0.8, 0.1, -0.5], 'piesc', 0.6)), cialo: { cP: -0.04, hP: -0.08, ry: -0.03 } })] },
  // --- postawy (trwają do przerwania)
  klaszcz: { opis: 'Klaszcze', petla: [0.3, 0.98], klatki: [[0, klas2], [0.15, klas1], [0.3, klas2], [0.47, klas1], [0.64, klas2], [0.81, klas1], [0.98, klas2]] },
  rozmawiaj: { opis: 'Mówi i gestykuluje', petla: [0.6, 9.0], klatki: [
    [0, { R: mowP, L: mowL }], [0.6, { R: mowO, L: mowL, cialo: { hP: 0.03, hR: 0.03 } }],
    [1.5, { R: d([0.2, -0.27, 0.32], [-0.15, 0, 1], [0.7, 0.7, 0], 'otwarta'), L: mowL, cialo: { hP: 0.09 } }],
    [2.4, { ...obie(d([0.3, -0.22, 0.27], [0.25, 0.25, 0.9], [0.9, 0.35, -0.2], 'otwarta')), cialo: { hP: -0.03, cY: 0.05 } }],
    [3.6, { ...obie(d([0.17, -0.27, 0.3], [-0.25, 0.1, 0.95], [0.3, 0.95, 0], 'luzno')), cialo: { hP: 0.06, hR: -0.04 } }],
    [4.7, { R: mowP, L: mowO, cialo: { hP: 0.02, cY: -0.08, hR: 0.04 } }],
    [5.8, { R: d([0.18, -0.13, 0.27], [-0.1, 0.75, 0.6], [-0.5, 0.4, -0.7], 'wskaz'), L: mowL, cialo: { hP: 0.05 } }],
    [6.5, { R: d([0.18, -0.18, 0.31], [-0.1, 0.5, 0.85], [-0.5, 0.6, -0.5], 'wskaz'), L: mowL, cialo: { hP: 0.1 } }],
    [7.6, { ...obie(d([0.22, -0.3, 0.27], [-0.1, 0.05, 0.95], [0.4, 0.9, 0], 'luzno')), cialo: { hP: 0 } }], [9.0, { R: mowO, L: mowL, cialo: { hP: 0.03, hR: 0.03 } }]] },
  zaloz_rece: { opis: 'Stoi z założonymi rękami', petla: [0, 1], klatki: [[0, zalozone], [1, zalozone]] },
  rece_na_biodrach: { opis: 'Trzyma ręce na biodrach', petla: [0, 1], klatki: [[0, biodra], [1, biodra]] },
  mysl: { opis: 'Zastanawia się z ręką przy brodzie', petla: [0, 5], klatki: [0, 2.5, 5].map((t, i) => [t, { R: d([0.07, -0.16, 0.17], [-0.35, 0.9, -0.2], [0.25, 0.1, -0.95], [0.1, 0.45, 0.75, 0.85, 0.9, 0], 0, 'glowa'), L: d([-0.03, -0.27, 0.2], [-0.95, 0.12, 0], [0, 0.9, 0.3], 'luzno', 0.2), cialo: { hP: 0.1, hR: i === 1 ? 0.09 : 0.04, hY: i === 1 ? 0.12 : 0 } }]) },
  trzymaj: { opis: 'Trzyma przedmiot przed sobą', petla: [0, 1], klatki: [0, 1].map((t) => [t, { R: d([0.2, -0.33, 0.24], [-0.1, 0.05, 1], [0, 0.95, 0.25], 'chwyt') }]) },
  // --- kierunek podaje silnik (aimAt)
  wskaz: { opis: 'Wskazuje palcem', cel: 1, odBarku: 1, petla: [0, 1], klatki: [0, 1].map((t) => [t, { R: d([0.16, -0.05, 0.5], [0, 0, 1], [-0.7, 0.7, 0], 'wskaz') }]) },
  celuj: { opis: 'Celuje oburącz z pistoletu', cel: 1, oburacz: [-0.015, 0.0, -0.025], petla: [0, 1], klatki: [0, 1].map((t) => [t, { R: d([0.0, 0.03, 0.47], [0, 0, 1], [0, 1, 0], 'pistolet', 0.2), L: d([0.035, -0.02, 0.44], [-0.45, 0.1, 0.9], [0, 1, 0], 'chwyt', 0.2), cialo: { hR: 0.04, hP: 0.04 } }]) },
  celuj_karabin: { opis: 'Celuje z karabinu', cel: 1, oburacz: [0, 0.36, -0.01], petla: [0, 1], klatki: [0, 1].map((t) => [t, { R: d([0.1, -0.03, 0.2], [0, 0, 1], [0, 1, 0], 'pistolet', 0.7), L: d([-0.08, -0.05, 0.5], [-0.45, 0.45, 0.75], [0.75, 0.6, 0], [0, 0.4, 0.45, 0.5, 0.5, 0], 0.1), cialo: { cY: -0.3, hR: 0.12, hP: 0.08 } }]) },
  // --- walka
  garda: { opis: 'Trzyma gardę', petla: [0, 1.2], klatki: [[0, garda], [0.6, { ...garda, cialo: { ...garda.cialo, ry: -0.02 } }], [1.2, garda]] },
  cios: { opis: 'Uderza pięścią', T: 1.3, szybko: true, klatki: [[0, garda], [0.35, garda], [0.55, { ...garda, R: d([0.13, -0.09, 0.18], [-0.1, 0.75, 0.6], [-0.2, 0.5, -0.8], 'piesc', 0.1), cialo: { cY: -0.4, sY: -0.1, cP: 0.08, hY: 0.4 } }], [0.7, uderzenie], [0.8, uderzenie], [1.1, garda]], zdarzenia: [[0.7, 'trafienie']] },
  miecz_gotowy: { opis: 'Stoi z mieczem w gotowości', oburacz: CHWYT_MIECZA, petla: [0, 2], klatki: [[0, gotowy()], [1, gotowy(-0.32)], [2, gotowy()]] },
  ciecie: { opis: 'Tnie mieczem z góry', oburacz: CHWYT_MIECZA, T: 1.9, szybko: true, zdarzenia: [[0.95, 'trafienie']], klatki: [[0, gotowy()],
    [0.55, miecz([0.06, 0.3, 0.12], [-0.3, 0.85, 0.42], [0, 0.42, -0.85], { cP: -0.12, cY: -0.15, hP: 0.08 })], [0.68, miecz([0.06, 0.31, 0.11], [-0.3, 0.85, 0.42], [0, 0.42, -0.85], { cP: -0.13, cY: -0.15, hP: 0.08 })],
    [0.9, miecz([0.02, -0.12, 0.47], [-0.4, -0.35, 0.85], [0, 0.4, 0.92], { cP: 0.25, sP: 0.1, cY: 0.15, hP: -0.2, ry: -0.04 })], [1.02, miecz([0.0, -0.4, 0.36], [-0.4, -0.85, 0.35], [0, -0.45, 0.9], { cP: 0.34, sP: 0.14, cY: 0.2, hP: -0.3, ry: -0.07 })],
    [1.2, miecz([0.0, -0.41, 0.35], [-0.4, -0.85, 0.35], [0, -0.45, 0.9], { cP: 0.34, sP: 0.14, cY: 0.2, hP: -0.3, ry: -0.07 })], [1.6, gotowy()]] },
};

// ===== PRÓBKOWANIE (używa procanim.js) =====
const ANTY = new Set(['pY', 'sY', 'cY', 'hY', 'pR', 'sR', 'cR', 'hR']);           // zmieniają znak, gdy gest robi lewa ręka
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M4 = new THREE.Matrix4();
/** Ustawienie dłoni z kierunku palców i kciuka: Y = palce, Z = kciuk. */
export function ramkaDloni(q, f, k) { Y.copy(f).normalize(); Z.copy(k).addScaledVector(Y, -k.dot(Y)).normalize(); X.crossVectors(Y, Z); return q.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); }
/** Przygotowuje gest dla ręki wiodącej ('R' albo 'L'). */
export function przygotuj(nazwa, wiodaca = 'R') {
  const g = Object.hasOwn(GESTY, nazwa) ? GESTY[nazwa] : null; if (!g) throw new Error(`Nie ma gestu „${nazwa}”. Są: ${Object.keys(GESTY).join(', ')}`);
  const lustro = wiodaca === 'L', strona = { R: lustro ? 'L' : 'R', L: lustro ? 'R' : 'L' };
  const klatki = g.klatki.map(([t, o]) => {
    const w = { t, cialo: {} };
    for (const r of ['R', 'L']) {
      if (!o[r]) continue; const s = strona[r], sg = s === 'L' ? 1 : -1, h = o[r], v = (a) => new THREE.Vector3(sg * a[0], a[1], a[2]);
      w[s] = { poz: v(h.poz), q: ramkaDloni(new THREE.Quaternion(), v(h.f), v(h.k)), palce: Array.isArray(h.palce) ? h.palce : PALCE[h.palce], lok: h.lok, glowa: h.ref === 'glowa' ? 1 : 0 };
    }
    for (const [k, x] of Object.entries(o.cialo || {})) { const kl = !lustro ? k : k === 'aLS' ? 'aRS' : k === 'aRS' ? 'aLS' : k; w.cialo[kl] = lustro && ANTY.has(k) ? -x : x; }
    return w;
  });
  return { id: nazwa, opis: g.opis, T: g.petla ? Infinity : g.T, petla: g.petla, cel: !!g.cel, odBarku: !!g.odBarku, oburacz: g.oburacz || null, szybko: !!g.szybko, zdarzenia: g.zdarzenia || [], klatki, rece: ['L', 'R'].filter((s) => klatki.some((k) => k[s])), wiodaca, kluczeCiala: [...new Set(klatki.flatMap((k) => Object.keys(k.cialo)))] };
}
/** Wartości gestu w chwili t → wynik.L / wynik.R { poz, q, palce, lok, glowa }, wynik.cialo. */
export function probka(g, t, wynik) {
  if (g.petla && t > g.petla[1]) t = g.petla[0] + (t - g.petla[0]) % (g.petla[1] - g.petla[0]);
  const K = g.klatki; let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++;
  const a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))), e = g.szybko && b.t - a.t < 0.25 ? u : u * u * (3 - 2 * u);
  for (const s of g.rece) {
    const p = a[s] || b[s], n = b[s] || a[s], w = wynik[s]; w.poz.lerpVectors(p.poz, n.poz, e); w.q.slerpQuaternions(p.q, n.q, e);
    for (let j = 0; j < 6; j++) w.palce[j] = p.palce[j] + (n.palce[j] - p.palce[j]) * e;
    w.lok = p.lok + (n.lok - p.lok) * e; w.glowa = p.glowa + (n.glowa - p.glowa) * e;
  }
  for (const k of g.kluczeCiala) wynik.cialo[k] = (a.cialo[k] || 0) + ((b.cialo[k] || 0) - (a.cialo[k] || 0)) * e;
}
export const pustyWynik = () => { const r = () => ({ poz: new THREE.Vector3(), q: new THREE.Quaternion(), palce: new Array(6).fill(0), lok: 0, glowa: 0 }); return { L: r(), R: r(), cialo: {} }; };
