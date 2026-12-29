import * as THREE from 'three';
import { JOINT_NAMES, PARENT, REST } from './rig.js';

// Ruchy walki dla szkieletu z rig.js: ciosy, kopnięcia, bloki, uniki, akrobacje i reakcje na trafienia.
// Ruch to klatki kluczowe „celów” (biodra, klatka, głowa, dłonie, stopy), a stawy liczy kinematyka odwrotna — dzięki temu
// stopy stoją na ziemi, a pięść trafia dokładnie tam, gdzie ma. Każdy kanał ma własne klatki i gładki przebieg bez przeregulowań.
//
// Układ: postać patrzy w +Z, jej lewa strona to +X, metry dla wzrostu 1,75. Kąty [pochylenie w przód, obrót w lewo, przechył].
//  h [x,y,z] biodra · hr kąty bioder · c kąty klatki · g kąty głowy (wszystkie bezwzględne, nie względem rodzica)
//  L / R [x,y,z] dłoń względem podstawy szyi (osie postaci) · Le / Re kierunek łokcia · Lt / Rt skręt pięści
//  fL / fR [x,y,z, palce w dół, obrót] kostka · kL / kR kierunek kolana · aL / aR [waga, wyprost] stopa względem goleni (kopnięcia)
//  b kierunek broni w prawej dłoni (miecz); karabin trzymany oburącz sam układa się od prawej dłoni do lewej
//  zw waga „zwinięcia”: stopy i dłonie trzymają się bioder/klatki (przewrót, salto)

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), E = new THREE.Euler(), PI = Math.PI;
const qe = (q, a) => q.setFromEuler(E.set(a[0], a[1], a[2], 'YXZ'));
export const KOSTKA = 0.075;
const LT = REST.LeftLeg.length(), LS = REST.LeftFoot.length(), LA = REST.LeftForeArm.length(), LF = REST.LeftHand.length();

// ---------- postawa ----------
export const GARDA = {
  h: [0, 0.875, -0.01], hr: [0.05, -0.5, 0], c: [0.12, -0.55, 0], g: [0.08, -0.05, 0],
  L: [0.14, -0.02, 0.34], Le: [0.5, -1, 0], Lt: 0.9, R: [-0.09, -0.04, 0.23], Re: [-0.6, -1, -0.1], Rt: 0.9,
  fL: [0.11, KOSTKA, 0.21, 0, 0.12], fR: [-0.15, KOSTKA + 0.02, -0.23, 0.16, -0.75], kL: [0.12, 0, 1], kR: [-0.55, 0, 1], aL: [0, 0], aR: [0, 0], zw: 0, b: [0, 1, 0.3],
};
const g = (z = 0) => ({ ...GARDA, h: [0, 0.875, -0.01 + z], fL: [0.11, KOSTKA, 0.21 + z, 0, 0.12], fR: [-0.15, KOSTKA + 0.02, -0.23 + z, 0.16, -0.75] });
const obrot = (o, r) => ({ ...o, hr: [o.hr[0], o.hr[1] + r, o.hr[2]], c: [o.c[0], o.c[1] + r, o.c[2]], g: [o.g[0], o.g[1] + r, o.g[2]], fL: [...o.fL.slice(0, 4), o.fL[4] + r], fR: [...o.fR.slice(0, 4), o.fR[4] + r] });

// ---------- ruchy ----------
// klatki: [czas, cele]; cios: [od, do, staw, siła] — kiedy i czym trafia; dz — przesunięcie po ruchu; obr — pełne obroty (rad)
export const RUCHY = {
  prosty_l: { nazwa: 'Lewy prosty', grupa: 'cios', T: 0.52, cios: [0.1, 0.24, 'LeftHand', 0.5], klatki: [[0, g()],
    [0.07, { h: [0, 0.865, -0.03], c: [0.12, -0.42, 0], L: [0.15, -0.05, 0.27] }],
    [0.17, { h: [0.02, 0.865, 0.07], hr: [0.08, -0.62, 0], c: [0.16, -0.95, -0.03], L: [0.0, 0.0, 0.74], Le: [0.6, -0.8, 0], Lt: 0.05, R: [-0.06, 0.0, 0.17], fR: [-0.15, 0.11, -0.2, 0.35, -0.65] }],
    [0.22, { h: [0.02, 0.865, 0.07], c: [0.16, -0.95, -0.03], L: [0.0, 0.0, 0.73], Lt: 0.05 }], [0.52, g()]] },
  prosty_p: { nazwa: 'Prawy prosty', grupa: 'cios', T: 0.74, cios: [0.16, 0.33, 'RightHand', 0.9], klatki: [[0, g()],
    [0.12, { h: [-0.03, 0.85, -0.05], hr: [0.05, -0.62, 0], c: [0.1, -0.75, 0.03], R: [-0.13, -0.05, 0.14] }],
    [0.27, { h: [0.05, 0.845, 0.11], hr: [0.12, 0.28, 0], c: [0.24, 0.55, 0.05], g: [0.1, 0.05, 0], R: [0.04, -0.01, 0.76], Re: [-0.7, -0.7, 0], Rt: 0.05, L: [0.1, 0.03, 0.2], fR: [-0.15, 0.15, -0.17, 0.75, -0.12], kR: [-0.1, 0, 1] }],
    [0.33, { h: [0.05, 0.845, 0.11], hr: [0.12, 0.3, 0], c: [0.25, 0.56, 0.05], R: [0.04, -0.02, 0.74], Rt: 0.05, L: [0.1, 0.03, 0.2] }], [0.74, g()]] },
  sierpowy: { nazwa: 'Sierpowy', grupa: 'cios', T: 0.82, cios: [0.2, 0.38, 'LeftHand', 1.0], klatki: [[0, g()],
    [0.15, { h: [0.03, 0.84, 0.03], hr: [0.08, -0.2, 0], c: [0.16, -0.05, -0.08], L: [0.27, -0.1, 0.22], Le: [1, -0.5, -0.4], Lt: 0.6 }],
    [0.3, { h: [-0.02, 0.86, 0.06], hr: [0.05, -0.95, 0], c: [0.1, -1.35, 0.07], L: [-0.02, 0.0, 0.46], Le: [0.9, 0.15, 0.25], Lt: 0.25, R: [-0.08, 0.0, 0.16], fL: [0.12, 0.13, 0.2, 0.55, -0.85], kL: [-0.6, 0, 1] }],
    [0.4, { c: [0.1, -1.5, 0.07], L: [-0.2, -0.02, 0.36], Le: [0.8, 0.1, 0.5], Lt: 0.3 }], [0.82, g()]] },
  podbrodkowy: { nazwa: 'Podbródkowy', grupa: 'cios', T: 0.86, gora: 1, cios: [0.24, 0.42, 'RightHand', 1.25], klatki: [[0, g()],
    [0.2, { h: [-0.04, 0.72, 0.0], hr: [0.15, -0.65, 0], c: [0.38, -0.75, 0.14], g: [-0.05, -0.05, 0], R: [-0.22, -0.4, 0.12], Re: [-0.6, -0.5, -1], Rt: 1.6, L: [0.12, 0.02, 0.24] }],
    [0.34, { h: [0.04, 0.93, 0.12], hr: [-0.05, 0.3, 0], c: [-0.08, 0.55, 0.02], g: [-0.12, 0.05, 0], R: [0.02, 0.14, 0.4], Re: [-0.3, -1, 0.2], Rt: 2.6, L: [0.16, -0.04, 0.2], fR: [-0.15, 0.17, -0.16, 0.9, -0.15], kR: [-0.1, 0, 1] }],
    [0.45, { h: [0.04, 0.93, 0.12], c: [-0.12, 0.65, 0.02], R: [0.05, 0.24, 0.32], Rt: 2.6 }], [0.86, g()]] },
  lokiec: { nazwa: 'Łokieć', grupa: 'cios', T: 0.8, cios: [0.18, 0.36, 'RightForeArm', 1.05], klatki: [[0, g()],
    [0.14, { h: [0, 0.85, 0.02], c: [0.12, -0.8, 0], R: [-0.16, 0.0, 0.1], Re: [-1, 0.2, -0.3] }],
    [0.3, { h: [0.04, 0.86, 0.2], hr: [0.08, 0.45, 0], c: [0.16, 0.95, 0], R: [0.1, 0.02, 0.14], Re: [-0.25, 0.25, 1], Rt: 0.2, L: [0.16, 0.02, 0.18], fL: [0.11, KOSTKA, 0.36, 0, 0.12], fR: [-0.15, 0.15, -0.14, 0.75, -0.2], kR: [-0.1, 0, 1] }],
    [0.4, { h: [0.04, 0.86, 0.2], c: [0.16, 1.15, 0], R: [0.16, 0.0, 0.1], Re: [0.1, 0.2, 1], fL: [0.11, KOSTKA, 0.36, 0, 0.12] }], [0.8, g(0.1)]], dz: 0.1 },
  kombinacja: { nazwa: 'Seria ciosów', grupa: 'cios', seria: ['prosty_l', 'prosty_p', 'sierpowy', 'podbrodkowy'], T: 0 },
  kop_przod: { nazwa: 'Kopnięcie proste', grupa: 'kop', T: 1.05, cios: [0.27, 0.45, 'RightFoot', 1.3], klatki: [[0, g()],
    [0.12, { h: [0.05, 0.87, 0.06], c: [0.14, -0.4, 0], fL: [0.11, KOSTKA, 0.21, 0, 0.35], fR: [-0.13, 0.16, -0.16, 0.7, -0.3], aR: [0, 0] }],
    [0.25, { h: [0.08, 0.91, 0.1], hr: [-0.12, -0.05, 0], c: [-0.02, -0.1, 0], fR: [-0.05, 0.62, 0.22, 0.2, 0], kR: [-0.05, 0.8, 1], aR: [1, 0.1], L: [0.2, -0.1, 0.3], R: [-0.2, -0.16, 0.18] }],
    [0.37, { h: [0.08, 0.92, 0.2], hr: [-0.38, 0.12, 0], c: [-0.26, 0.08, 0], g: [0.12, 0, 0], fR: [0.0, 1.02, 1.0, 0, 0], kR: [0, 1, 0.8], aR: [1, 0.35], L: [0.24, -0.16, 0.24], R: [-0.28, -0.26, 0.08] }],
    [0.45, { h: [0.08, 0.92, 0.2], hr: [-0.38, 0.12, 0], c: [-0.24, 0.08, 0], fR: [0.0, 1.0, 0.98, 0, 0], aR: [1, 0.35] }],
    [0.6, { h: [0.07, 0.9, 0.12], hr: [-0.12, -0.1, 0], c: [0.04, -0.2, 0], fR: [-0.06, 0.58, 0.24, 0.3, 0], kR: [-0.05, 0.7, 1], aR: [1, 0.2] }],
    [0.84, { h: [0.02, 0.86, 0.0], c: [0.14, -0.5, 0], fR: [-0.15, 0.12, -0.2, 0.3, -0.6], aR: [0, 0], kR: [-0.5, 0, 1] }], [1.05, g()]] },
  low_kick: { nazwa: 'Low kick', grupa: 'kop', T: 0.95, dol: 1, cios: [0.24, 0.42, 'RightFoot', 0.9], klatki: [[0, g()],
    [0.14, { h: [0.08, 0.84, 0.06], hr: [0.06, -0.5, 0], c: [0.12, -0.5, 0], fL: [0.13, KOSTKA, 0.23, 0, 0.8], fR: [-0.3, 0.2, -0.22, 0.7, -0.5], kR: [-0.3, 0.1, 1] }],
    [0.32, { h: [0.1, 0.84, 0.12], hr: [0, 0.85, -0.14], c: [0.1, 0.35, -0.12], fL: [0.13, 0.085, 0.23, 0.05, 1.3], fR: [0.14, 0.36, 0.84, 0, 0], kR: [0.7, 0.25, 0.7], aR: [1, 0.75], R: [-0.34, -0.36, -0.05], Re: [-1, -0.4, -0.6], L: [0.08, 0.03, 0.22] }],
    [0.42, { h: [0.1, 0.84, 0.12], hr: [0, 1.15, -0.16], c: [0.1, 0.55, -0.12], fR: [0.42, 0.38, 0.72, 0, 0], kR: [1, 0.2, 0.3], aR: [1, 0.75] }],
    [0.64, { h: [0.05, 0.86, 0.04], hr: [0.04, 0.0, 0], c: [0.12, -0.2, 0], fL: [0.12, KOSTKA, 0.22, 0, 0.5], fR: [-0.12, 0.26, -0.02, 0.5, -0.2], kR: [-0.1, 0.1, 1], aR: [0.3, 0.3] }], [0.95, g()]] },
  okrezne: { nazwa: 'Kopnięcie okrężne', grupa: 'kop', T: 1.25, gora: 1, cios: [0.36, 0.56, 'RightFoot', 1.7], klatki: [[0, g()],
    [0.16, { h: [0.06, 0.86, 0.06], hr: [0.06, -0.4, 0], c: [0.12, -0.55, 0], fL: [0.12, KOSTKA, 0.22, 0, 0.7], fR: [-0.18, 0.18, -0.16, 0.8, -0.5], kR: [-0.3, 0.2, 1] }],
    [0.31, { h: [0.09, 0.93, 0.13], hr: [0, 0.75, -0.42], c: [0.0, 0.25, -0.25], fL: [0.12, 0.1, 0.22, 0.2, 1.45], kL: [0.9, 0, 0.5], fR: [-0.42, 0.86, 0.02, 0, 0], kR: [-0.2, 0.55, 1], aR: [1, 0.5], L: [0.14, 0.0, 0.26], R: [-0.24, -0.12, 0.12] }],
    [0.45, { h: [0.1, 0.96, 0.12], hr: [0, 1.45, -0.78], c: [0.02, 0.95, -0.62], g: [0.05, 0.25, -0.15], fL: [0.12, 0.12, 0.22, 0.35, 2.1], kL: [1, 0, -0.35], fR: [0.02, 1.42, 0.82, 0, 0], kR: [0.8, 0.6, 0.4], aR: [1, 0.75], L: [0.1, 0.0, 0.24], R: [-0.42, -0.36, -0.12], Re: [-1, -0.3, -0.8] }],
    [0.55, { h: [0.1, 0.95, 0.12], hr: [0, 1.75, -0.74], c: [0.02, 1.2, -0.55], fL: [0.12, 0.12, 0.22, 0.35, 2.3], fR: [0.36, 1.34, 0.68, 0, 0], kR: [1, 0.5, 0.1], aR: [1, 0.7], R: [-0.4, -0.36, -0.16] }],
    [0.74, { h: [0.08, 0.91, 0.08], hr: [0, 0.9, -0.3], c: [0.06, 0.4, -0.18], fL: [0.12, 0.09, 0.22, 0.1, 1.4], kL: [0.8, 0, 0.6], fR: [-0.12, 0.6, 0.26, 0.3, 0], kR: [0.1, 0.4, 1], aR: [1, 0.4], R: [-0.2, -0.14, 0.14] }],
    [1.0, { h: [0.03, 0.86, 0.0], hr: [0.05, -0.3, 0], c: [0.12, -0.4, 0], fL: [0.11, KOSTKA, 0.21, 0, 0.35], kL: [0.2, 0, 1], fR: [-0.15, 0.12, -0.2, 0.3, -0.6], kR: [-0.5, 0, 1], aR: [0, 0] }], [1.25, g()]] },
  boczne: { nazwa: 'Kopnięcie boczne', grupa: 'kop', T: 1.25, cios: [0.42, 0.62, 'RightFoot', 1.7], klatki: [[0, g()],
    [0.2, { h: [0.07, 0.88, 0.08], hr: [0.04, 0.5, 0], c: [0.1, 0.3, 0], fL: [0.12, KOSTKA, 0.24, 0, 1.3], kL: [0.9, 0, 0.6], fR: [-0.14, 0.4, 0.06, 0.4, 0.2], kR: [0.1, 0.5, 1] }],
    [0.36, { h: [0.09, 0.93, 0.1], hr: [0, 1.6, -0.35], c: [0.04, 1.35, -0.25], g: [0.05, 0.25, 0], fL: [0.12, 0.085, 0.24, 0.05, 2.2], kL: [1, 0, -0.4], fR: [0.1, 0.84, 0.32, 0, 0], kR: [0.7, 0.8, 0.5], aR: [1, -0.2], L: [0.2, -0.05, 0.2], R: [-0.1, -0.16, 0.24] }],
    [0.52, { h: [0.08, 0.93, 0.16], hr: [0, 1.75, -0.95], c: [0.05, 1.55, -0.85], g: [0.05, 0.3, -0.3], fL: [0.12, 0.085, 0.24, 0.05, 2.6], kL: [0.7, 0, -0.8], fR: [0.0, 1.08, 1.05, 0, 0], kR: [0.8, 0.6, 0], aR: [1, -0.25], L: [0.22, 0.05, -0.02], R: [-0.12, -0.3, 0.22] }],
    [0.61, { h: [0.08, 0.93, 0.16], hr: [0, 1.75, -0.95], c: [0.05, 1.55, -0.85], fR: [0.0, 1.07, 1.03, 0, 0], aR: [1, -0.25] }],
    [0.78, { h: [0.08, 0.92, 0.1], hr: [0, 1.3, -0.3], c: [0.06, 1.0, -0.22], fL: [0.12, KOSTKA, 0.24, 0, 1.8], fR: [0.04, 0.72, 0.3, 0.2, 0.4], kR: [0.6, 0.6, 0.8], aR: [0.8, 0] }],
    [1.02, { h: [0.03, 0.87, 0.02], hr: [0.05, -0.2, 0], c: [0.12, -0.3, 0], fL: [0.11, KOSTKA, 0.21, 0, 0.4], kL: [0.2, 0, 1], fR: [-0.15, 0.12, -0.18, 0.3, -0.5], kR: [-0.5, 0, 1], aR: [0, 0] }], [1.25, g()]] },
  z_obrotu: { nazwa: 'Kopnięcie z obrotu', grupa: 'kop', T: 1.45, obr: -2 * PI, cios: [0.5, 0.7, 'RightFoot', 2.1], klatki: [[0, g()],
    [0.2, { h: [0.05, 0.84, 0.05], hr: [0.08, -1.3, 0], c: [0.16, -1.7, 0], g: [0.08, -1.0, 0], fL: [0.1, 0.09, 0.22, 0.1, -1.1], kL: [-0.6, 0, 0.5], fR: [-0.12, 0.14, -0.16, 0.5, -1.3], kR: [-0.9, 0, 0.2], L: [0.05, -0.08, 0.24], R: [-0.16, -0.08, 0.05] }],
    [0.42, { h: [0.08, 0.92, 0.1], hr: [0.1, -2.9, 0.05], c: [0.2, -3.2, 0], g: [0.1, -3.9, 0], fL: [0.1, 0.1, 0.22, 0.2, -2.6], kL: [-0.5, 0, -0.9], fR: [0.02, 0.66, 0.08, 0.6, -2.9], kR: [-0.1, 0.1, -1], aR: [1, 0], L: [-0.1, -0.1, -0.2], R: [0.1, -0.1, -0.16] }],
    [0.58, { h: [0.09, 0.93, 0.18], hr: [0.75, -3.35, 0.1], c: [0.85, -3.5, 0.05], g: [0.3, -5.2, 0.1], fL: [0.1, 0.1, 0.22, 0.2, -3.1], kL: [0, 0, -1], fR: [0.03, 1.12, 1.05, 0, 0], kR: [-0.2, -1, -0.3], aR: [1, -0.25], L: [-0.16, -0.12, -0.22], R: [0.18, -0.2, -0.1] }],
    [0.68, { h: [0.09, 0.93, 0.18], hr: [0.72, -3.5, 0.1], c: [0.8, -3.7, 0.05], g: [0.3, -5.6, 0.1], fL: [0.1, 0.1, 0.22, 0.2, -3.4], fR: [0.03, 1.1, 1.02, 0, 0], kR: [-0.3, -1, -0.2], aR: [1, -0.25] }],
    [0.92, { h: [0.06, 0.9, 0.08], hr: [0.15, -5.1, 0], c: [0.25, -5.3, 0], g: [0.1, -6.1, 0], fL: [0.1, 0.1, 0.22, 0.15, -5.0], kL: [0.9, 0, 0.3], fR: [-0.28, 0.42, 0.1, 0.5, -5.2], kR: [-0.6, 0.3, 0.7], aR: [0.4, 0], L: [0.2, -0.12, 0.2], R: [-0.2, -0.16, 0.12] }],
    [1.2, { ...obrot(g(), -2 * PI), h: [0.0, 0.84, -0.02] }], [1.45, obrot(g(), -2 * PI)]] },
  kolano: { nazwa: 'Kolano', grupa: 'kop', T: 0.95, cios: [0.24, 0.44, 'RightLeg', 1.2], klatki: [[0, g()],
    [0.14, { h: [0.04, 0.85, 0.05], c: [0.2, -0.4, 0], L: [0.12, 0.02, 0.44], R: [-0.08, 0.02, 0.44], fR: [-0.13, 0.16, -0.18, 0.8, -0.3] }],
    [0.33, { h: [0.07, 0.95, 0.22], hr: [-0.3, 0.3, 0], c: [-0.06, 0.15, 0], fL: [0.11, 0.13, 0.21, 0.5, 0.3], fR: [-0.04, 0.66, 0.24, 0, 0], kR: [0.05, 0.75, 1], aR: [1, 0.9], L: [0.14, -0.22, 0.3], R: [-0.1, -0.22, 0.3] }],
    [0.43, { h: [0.07, 0.95, 0.22], hr: [-0.3, 0.3, 0], c: [-0.06, 0.15, 0], fR: [-0.04, 0.66, 0.24, 0, 0], aR: [1, 0.9], L: [0.14, -0.24, 0.3], R: [-0.1, -0.24, 0.3] }],
    [0.72, { h: [0.03, 0.87, 0.04], c: [0.1, -0.35, 0], fR: [-0.14, 0.16, -0.1, 0.4, -0.5], kR: [-0.4, 0, 1], aR: [0, 0] }], [0.95, g()]] },
  z_wyskoku: { nazwa: 'Kopnięcie z wyskoku', grupa: 'kop', T: 1.35, dz: 0.75, cios: [0.5, 0.72, 'RightFoot', 2.2], klatki: [[0, g()],
    [0.22, { h: [0.02, 0.68, 0.1], hr: [0.2, -0.3, 0], c: [0.42, -0.3, 0], L: [0.3, -0.42, -0.1], Le: [0.6, -0.4, -1], R: [-0.3, -0.42, -0.12], Re: [-0.6, -0.4, -1] }],
    [0.4, { h: [0.02, 1.12, 0.36], hr: [-0.05, 0.0, 0], c: [0.05, 0, 0], L: [0.26, -0.02, 0.3], R: [-0.22, -0.1, 0.24], Le: [0.6, -0.8, 0], Re: [-0.6, -0.8, 0], fL: [0.1, 0.62, 0.42, 0.4, 0], kL: [0.1, 0.9, 1], fR: [-0.1, 0.42, 0.1, 0.9, 0], kR: [-0.1, 0.5, 1], aL: [1, 0.5], aR: [1, 0.4] }],
    [0.56, { h: [0.02, 1.28, 0.62], hr: [-0.3, 0.25, 0], c: [-0.12, 0.15, 0], g: [0.15, 0, 0], fL: [0.12, 0.82, 0.42, 0.6, 0], kL: [0.2, 0.7, 1], fR: [0.0, 1.38, 1.42, 0, 0], kR: [0, 1, 0.6], aL: [1, 0.8], aR: [1, 0.4], L: [0.3, -0.12, 0.2], R: [-0.32, -0.3, -0.02] }],
    [0.68, { h: [0.02, 1.22, 0.74], hr: [-0.28, 0.25, 0], c: [-0.1, 0.15, 0], fL: [0.12, 0.62, 0.62, 0.5, 0], fR: [0.0, 1.24, 1.5, 0, 0], aL: [0.6, 0.6], aR: [1, 0.35] }],
    [0.86, { h: [0.0, 0.92, 0.78], hr: [0.0, -0.2, 0], c: [0.2, -0.25, 0], fL: [0.11, 0.12, 0.92, 0.3, 0.12], kL: [0.12, 0, 1], fR: [-0.14, 0.34, 0.72, 0.5, -0.4], kR: [-0.3, 0.2, 1], aL: [0, 0], aR: [0.3, 0.2] }],
    [1.02, { h: [0.0, 0.76, 0.76], hr: [0.12, -0.45, 0], c: [0.32, -0.5, 0], g: [0.02, 0, 0], fL: [0.11, KOSTKA, 0.96, 0, 0.12], fR: [-0.15, KOSTKA + 0.02, 0.52, 0.16, -0.75], kR: [-0.55, 0, 1], aR: [0, 0], L: [0.2, -0.16, 0.3], R: [-0.18, -0.2, 0.2] }], [1.35, g(0.75)]] },
  podciecie: { nazwa: 'Podcięcie', grupa: 'kop', T: 1.4, obr: -2 * PI, dol: 1, cios: [0.42, 0.72, 'RightFoot', 1.4], klatki: [[0, g()],
    [0.26, { h: [0.02, 0.42, 0.02], hr: [0.25, -1.1, 0], c: [0.6, -1.3, 0], g: [0.0, -0.3, 0], fL: [0.08, 0.12, 0.16, 0.7, -0.4], kL: [0.1, 0.2, 1], fR: [-0.42, 0.09, -0.3, 0.1, -1.4], kR: [-0.6, 0.8, 0.2], L: [0.06, -0.42, 0.28], R: [-0.24, -0.5, 0.1], Re: [-1, 0, -0.4] }],
    [0.44, { h: [0.02, 0.36, 0.0], hr: [0.3, -2.7, 0], c: [0.75, -3.0, 0], g: [0.2, -2.4, 0], fL: [0.08, 0.14, 0.14, 0.9, -2.0], kL: [-0.6, 0.3, -0.6], fR: [-0.72, 0.1, 0.12, 0, 0], kR: [-0.3, 1, 0], aR: [1, 0.1], L: [-0.18, -0.42, -0.2], R: [0.08, -0.44, -0.28] }],
    [0.6, { h: [0.02, 0.36, 0.0], hr: [0.3, -4.3, 0], c: [0.7, -4.6, 0], g: [0.2, -4.6, 0], fL: [0.08, 0.14, 0.14, 0.9, -3.6], kL: [0.5, 0.3, -0.7], fR: [0.06, 0.1, 0.8, 0, 0], kR: [0, 1, 0.3], aR: [1, 0.1], L: [0.2, -0.42, -0.2], R: [0.26, -0.4, 0.06] }],
    [0.74, { h: [0.02, 0.37, 0.0], hr: [0.28, -5.5, 0], c: [0.6, -5.7, 0], g: [0.1, -6.0, 0], fL: [0.08, 0.13, 0.14, 0.8, -5.0], kL: [0.8, 0.3, 0.6], fR: [0.7, 0.1, 0.2, 0, 0], kR: [0.4, 1, 0], aR: [1, 0.1], L: [0.24, -0.34, 0.14], R: [-0.06, -0.4, 0.26] }],
    [1.0, { h: [0, 0.55, 0], hr: [0.2, -6.6, 0], c: [0.4, -6.7, 0], g: [0.05, -6.3, 0], fL: [0.11, 0.09, 0.2, 0.2, -2 * PI + 0.1], kL: [0.12, 0, 1], fR: [-0.05, 0.12, -0.2, 0.5, -2 * PI - 0.5], kR: [-0.5, 0.1, 1], aR: [0, 0] }], [1.4, obrot(g(), -2 * PI)]] },
  blok: { nazwa: 'Blok', grupa: 'obrona', T: 0.8, klatki: [[0, g()],
    [0.1, { h: [0, 0.84, -0.05], hr: [0.06, -0.4, 0], c: [0.2, -0.35, 0], g: [0.22, -0.02, 0], L: [0.1, 0.1, 0.25], Le: [0.35, -1, 0.35], Lt: 1.4, R: [-0.08, 0.1, 0.23], Re: [-0.35, -1, 0.35], Rt: 1.4 }],
    [0.5, { h: [0, 0.835, -0.06], c: [0.22, -0.35, 0], g: [0.22, -0.02, 0], L: [0.1, 0.1, 0.24], Lt: 1.4, R: [-0.08, 0.1, 0.22], Rt: 1.4 }], [0.8, g()]] },
  unik: { nazwa: 'Unik w bok', grupa: 'obrona', T: 0.85, klatki: [[0, g()],
    [0.18, { h: [0.12, 0.74, 0.02], hr: [0.1, -0.3, 0.05], c: [0.34, -0.1, -0.42], g: [0.1, 0, -0.18], L: [0.12, 0.03, 0.26], R: [-0.08, 0.02, 0.22] }],
    [0.4, { h: [0.06, 0.7, 0.03], hr: [0.12, -0.5, 0], c: [0.46, -0.6, 0.0] }],
    [0.55, { h: [-0.1, 0.77, 0.0], hr: [0.08, -0.75, -0.05], c: [0.26, -0.95, 0.36], g: [0.08, 0, 0.15] }], [0.85, g()]] },
  odchylenie: { nazwa: 'Odchylenie', grupa: 'obrona', T: 0.75, klatki: [[0, g()],
    [0.17, { h: [-0.03, 0.83, -0.12], hr: [-0.12, -0.55, 0], c: [-0.5, -0.5, 0.05], g: [0.0, 0, 0], L: [0.15, -0.14, 0.32], R: [-0.12, -0.1, 0.26], fL: [0.11, 0.085, 0.21, -0.12, 0.12] }],
    [0.34, { h: [-0.03, 0.83, -0.12], c: [-0.46, -0.5, 0.05], g: [0.0, 0, 0] }], [0.75, g()]] },
  przewrot: { nazwa: 'Przewrót w przód', grupa: 'akrobacja', T: 1.35, dz: 1.15, obrP: 2 * PI, klatki: [[0, g()],
    [0.22, { h: [0, 0.56, 0.16], hr: [0.5, -0.1, 0], c: [1.2, 0, 0], g: [1.0, 0, 0], L: [0.2, -0.36, 0.3], R: [-0.2, -0.36, 0.3], Le: [1, 0, 0], Re: [-1, 0, 0], zw: 0 }],
    [0.4, { h: [0, 0.55, 0.42], hr: [1.7, 0, 0], c: [2.7, 0, 0], g: [3.4, 0, 0], fL: [0.1, 0.42, -0.06, 0.8, 0], fR: [-0.1, 0.36, -0.12, 0.8, 0], kL: [0.1, 0, 1], kR: [-0.1, 0, 1], zw: 0.75 }],
    [0.58, { h: [0, 0.33, 0.68], hr: [3.7, 0, 0], c: [4.3, 0, 0], g: [4.7, 0, 0], zw: 1 }],
    [0.76, { h: [0, 0.2, 0.96], hr: [5.2, 0, 0], c: [5.75, 0, 0], g: [6.2, 0, 0], zw: 1 }],
    [0.92, { h: [0, 0.4, 1.1], hr: [6.2, 0, 0], c: [6.9, 0, 0], g: [6.5, 0, 0], fL: [0.11, KOSTKA, 1.34, 0, 0.1], fR: [-0.15, 0.1, 1.1, 0.4, -0.3], zw: 0.1, L: [0.24, -0.26, 0.34], R: [-0.24, -0.26, 0.34] }],
    [1.05, { h: [0, 0.6, 1.14], hr: [6.4, -0.3, 0], c: [6.75, -0.3, 0], g: [6.35, 0, 0], fL: [0.11, KOSTKA, 1.36, 0, 0.12], fR: [-0.15, KOSTKA + 0.02, 0.95, 0.16, -0.6], zw: 0 }],
    [1.35, { ...g(1.15), hr: [2 * PI + 0.05, -0.5, 0], c: [2 * PI + 0.12, -0.55, 0], g: [2 * PI + 0.08, -0.05, 0] }]] },
  salto: { nazwa: 'Salto w tył', grupa: 'akrobacja', T: 1.4, dz: -0.55, obrP: -2 * PI, klatki: [[0, g()],
    [0.26, { h: [0, 0.62, -0.06], hr: [0.25, 0, 0], c: [0.55, 0, 0], g: [0.0, 0, 0], L: [0.26, -0.44, -0.2], R: [-0.26, -0.44, -0.2], Le: [0.5, 0, -1], Re: [-0.5, 0, -1], fL: [0.12, KOSTKA, 0.1, 0, 0.1], fR: [-0.12, KOSTKA, 0.0, 0, -0.1], kR: [-0.15, 0, 1] }],
    [0.42, { h: [0, 1.02, -0.12], hr: [-0.2, 0, 0], c: [-0.35, 0, 0], g: [-0.3, 0, 0], L: [0.18, 0.44, 0.16], R: [-0.18, 0.44, 0.16], fL: [0.11, 0.16, 0.06, 0.95, 0], fR: [-0.11, 0.16, 0.0, 0.95, 0], zw: 0 }],
    [0.58, { h: [0, 1.36, -0.22], hr: [-1.7, 0, 0], c: [-1.5, 0, 0], g: [-1.5, 0, 0], fL: [0.11, 0.9, 0.3, 0.8, 0], fR: [-0.11, 0.9, 0.26, 0.8, 0], kL: [0.1, 1, 0.4], kR: [-0.1, 1, 0.4], zw: 0.9 }],
    [0.76, { h: [0, 1.38, -0.36], hr: [-4.1, 0, 0], c: [-3.8, 0, 0], g: [-3.9, 0, 0], zw: 1 }],
    [0.92, { h: [0, 1.08, -0.47], hr: [-5.7, 0, 0], c: [-5.55, 0, 0], g: [-5.7, 0, 0], fL: [0.12, 0.3, -0.36, 0.4, 0], fR: [-0.12, 0.3, -0.4, 0.4, 0], kL: [0.12, 0, 1], kR: [-0.15, 0, 1], zw: 0.35, L: [0.3, -0.1, 0.3], R: [-0.3, -0.1, 0.3], Le: [0.6, -1, 0], Re: [-0.6, -1, 0] }],
    [1.05, { h: [0, 0.7, -0.52], hr: [-2 * PI + 0.2, 0, 0], c: [-2 * PI + 0.6, 0, 0], g: [-2 * PI + 0.1, 0, 0], fL: [0.12, KOSTKA, -0.36, 0, 0.1], fR: [-0.13, KOSTKA, -0.42, 0, -0.2], zw: 0, L: [0.3, -0.3, 0.32], R: [-0.3, -0.3, 0.32] }],
    [1.4, { ...g(-0.55), hr: [-2 * PI + 0.05, -0.5, 0], c: [-2 * PI + 0.12, -0.55, 0], g: [-2 * PI + 0.08, -0.05, 0] }]] },
  // reakcje na trafienia (strona: skąd przyszedł cios) — z nich korzysta sparing i uderzenia gracza
  traf_glowa_l: { nazwa: 'Trafienie w głowę', grupa: 'reakcja', T: 0.7, klatki: [[0, g()], [0.07, { c: [0.0, -0.8, 0.12], g: [-0.12, -0.85, 0.28], h: [-0.03, 0.865, -0.05] }], [0.2, { h: [-0.05, 0.85, -0.08], c: [-0.04, -0.9, 0.16], g: [0.02, -0.6, 0.22], L: [0.2, -0.12, 0.28], R: [-0.16, -0.1, 0.16] }], [0.7, g()]] },
  traf_glowa_p: { nazwa: 'Trafienie w głowę', grupa: 'reakcja', T: 0.7, klatki: [[0, g()], [0.07, { c: [0.0, -0.2, -0.12], g: [-0.12, 0.75, -0.28], h: [0.03, 0.865, -0.05] }], [0.2, { h: [0.05, 0.85, -0.08], c: [-0.02, -0.1, -0.16], g: [0.02, 0.5, -0.2], L: [0.22, -0.1, 0.24], R: [-0.14, -0.12, 0.2] }], [0.7, g()]] },
  traf_brzuch: { nazwa: 'Trafienie w brzuch', grupa: 'reakcja', T: 0.95, dz: -0.12, klatki: [[0, g()], [0.09, { h: [0, 0.84, -0.14], hr: [0.25, -0.4, 0], c: [0.62, -0.35, 0], g: [0.35, 0, 0], L: [0.14, -0.26, 0.3], R: [-0.1, -0.28, 0.26] }],
    [0.3, { h: [0, 0.79, -0.2], hr: [0.28, -0.4, 0], c: [0.85, -0.35, 0], g: [0.55, 0, 0], L: [0.08, -0.42, 0.2], R: [-0.08, -0.44, 0.2], fR: [-0.15, KOSTKA + 0.02, -0.36, 0.16, -0.75] }], [0.95, g(-0.12)]] },
  zatocz: { nazwa: 'Zatoczenie się', grupa: 'reakcja', T: 1.25, dz: -0.55, klatki: [[0, g()], [0.1, { h: [0, 0.86, -0.14], hr: [-0.15, -0.4, 0], c: [-0.32, -0.3, 0], g: [-0.35, 0, 0], L: [0.36, -0.1, 0.24], R: [-0.34, -0.1, 0.18] }],
    [0.3, { h: [-0.03, 0.83, -0.34], hr: [-0.12, 0.1, 0.05], c: [-0.2, 0.3, 0.1], g: [0.0, 0.1, 0], fL: [0.14, 0.2, -0.16, 0.2, 0.2], fR: [-0.18, KOSTKA, -0.34, 0, -0.6], L: [0.46, -0.12, 0.08], R: [-0.42, 0.0, 0.1], Le: [0.4, -1, -0.3], Re: [-0.4, -1, -0.3] }],
    [0.46, { h: [0.03, 0.81, -0.5], c: [0.1, 0.2, -0.05], fL: [0.17, KOSTKA, -0.6, 0, 0.3], fR: [-0.17, 0.1, -0.38, 0.1, -0.6] }],
    [0.66, { h: [0.02, 0.82, -0.6], hr: [0.05, -0.2, 0], c: [0.3, -0.25, 0], g: [0.1, 0, 0], fL: [0.17, KOSTKA, -0.6, 0, 0.3], fR: [-0.18, 0.16, -0.66, 0.2, -0.7], L: [0.34, -0.22, 0.24], R: [-0.3, -0.2, 0.2] }],
    [0.84, { h: [0, 0.83, -0.58], fL: [0.15, 0.12, -0.46, 0.1, 0.2], fR: [-0.15, KOSTKA + 0.02, -0.78, 0.16, -0.75] }], [1.25, g(-0.55)]] },
  krok_przod: { nazwa: 'Krok w przód', grupa: 'krok', T: 0.42, dz: 0.28, klatki: [[0, g()], [0.13, { h: [0, 0.865, 0.1], fL: [0.11, 0.13, 0.4, -0.1, 0.12], fR: [-0.15, 0.12, -0.21, 0.4, -0.7] }], [0.2, { fL: [0.11, KOSTKA, 0.49, 0, 0.12], h: [0, 0.86, 0.2], fR: [-0.15, 0.13, -0.14, 0.45, -0.7] }], [0.32, { fL: [0.11, KOSTKA, 0.49, 0, 0.12], fR: [-0.15, 0.12, 0.0, 0.25, -0.75] }], [0.42, g(0.28)]] },
  krok_tyl: { nazwa: 'Krok w tył', grupa: 'krok', T: 0.42, dz: -0.28, klatki: [[0, g()], [0.13, { h: [0, 0.865, -0.1], fR: [-0.15, 0.13, -0.42, 0.1, -0.75], fL: [0.11, 0.09, 0.2, -0.1, 0.12] }], [0.2, { fR: [-0.15, KOSTKA + 0.02, -0.51, 0.16, -0.75], h: [0, 0.86, -0.2], fL: [0.11, 0.12, 0.1, -0.05, 0.12] }], [0.32, { fR: [-0.15, KOSTKA + 0.02, -0.51, 0.16, -0.75], fL: [0.11, 0.11, -0.04, 0, 0.12] }], [0.42, g(-0.28)]] },
};
// ---------- walka z bronią w rękach (tłum w okopach, średniowieczu, bitwie i strzelance; nagrywa je narzedzia/lod-ruchy.cjs) ----------
const zBronia = (id, G, T = RUCHY[id].T) => ({ ...RUCHY[id], grupa: 'bron', T, klatki: RUCHY[id].klatki.map(([t, p]) => { const o = { ...p }; for (const k of ['L', 'R', 'Le', 'Re', 'Lt', 'Rt', 'b']) delete o[k]; const kon = t === 0 || t === RUCHY[id].T; return [t, kon ? { ...o, ...G } : p.c ? { ...o, L: G.L, R: G.R } : o]; }) });
// karabin: prawa dłoń na chwycie, lewa pod lufą
const KB = { L: [0.02, -0.13, 0.45], Le: [0.6, -1, 0.1], Lt: 2.5, R: [-0.17, -0.25, 0.13], Re: [-0.8, -1, -0.4], Rt: 1.5, b: [0.19, 0.12, 0.32] }, kb = () => ({ ...g(), ...KB });
Object.assign(RUCHY, {
  kolba: { nazwa: 'Cios kolbą', grupa: 'bron', T: 0.92, cios: [0.24, 0.42, 'RightHand', 1.3], klatki: [[0, kb()],
    [0.17, { h: [-0.02, 0.84, -0.05], hr: [0.06, -0.75, 0], c: [0.1, -1.05, 0.05], R: [-0.3, -0.22, -0.02], L: [-0.04, 0.02, 0.36] }],
    [0.34, { h: [0.05, 0.85, 0.14], hr: [0.1, 0.35, 0], c: [0.2, 0.65, 0], g: [0.08, 0.05, 0], R: [0.05, 0.0, 0.54], Re: [-1, -0.2, 0], L: [0.27, 0.13, 0.22], Le: [1, -0.5, -0.2], fL: [0.11, KOSTKA, 0.33, 0, 0.12], fR: [-0.15, 0.15, -0.14, 0.75, -0.2], kR: [-0.1, 0, 1] }],
    [0.44, { h: [0.05, 0.85, 0.14], c: [0.22, 0.85, 0], R: [0.15, 0.02, 0.48], L: [0.3, 0.14, 0.14], fL: [0.11, KOSTKA, 0.33, 0, 0.12] }], [0.92, kb()]] },
  pchniecie: { nazwa: 'Pchnięcie bagnetem', grupa: 'bron', T: 1.0, cios: [0.26, 0.44, 'LeftHand', 1.6], klatki: [[0, kb()],
    [0.2, { h: [0, 0.83, -0.1], hr: [0.05, -0.8, 0], c: [0.08, -1.1, 0], R: [-0.24, -0.2, -0.08], L: [0.0, -0.1, 0.3] }],
    [0.36, { h: [0.02, 0.77, 0.24], hr: [0.15, -0.3, 0], c: [0.3, -0.3, 0], g: [0.02, 0, 0], R: [-0.07, -0.1, 0.4], Re: [-1, -0.6, 0], L: [0.0, -0.02, 0.78], fL: [0.12, KOSTKA, 0.52, 0, 0.1], fR: [-0.15, 0.14, -0.2, 0.7, -0.4], kR: [-0.2, 0, 1] }],
    [0.48, { h: [0.02, 0.77, 0.24], c: [0.3, -0.28, 0], R: [-0.07, -0.12, 0.38], L: [0.0, -0.05, 0.76], fL: [0.12, KOSTKA, 0.52, 0, 0.1] }],
    [0.7, { h: [0.01, 0.83, 0.06], c: [0.15, -0.6, 0], fL: [0.11, 0.12, 0.34, 0.1, 0.12] }], [1.0, kb()]] },
  kop_b: zBronia('kop_przod', KB), traf_glowa_b: zBronia('traf_glowa_l', KB), traf_brzuch_b: zBronia('traf_brzuch', KB), zatocz_b: zBronia('zatocz', KB),
  przeladuj: { nazwa: 'Przeładowanie', grupa: 'bron', T: 2.2, klatki: [[0, kb()],
    [0.3, { c: [0.2, -0.5, 0], g: [0.34, 0.1, 0], R: [-0.13, -0.24, 0.2], L: [0.03, -0.24, 0.3], Lt: 2.4, b: [0.12, 0.42, 0.9] }], [0.6, { L: [0.17, -0.5, 0.1], Le: [1, -0.4, -0.5], Lt: 1.2 }], [0.85, { L: [0.19, -0.52, 0.08], c: [0.24, -0.45, 0] }],
    [1.25, { g: [0.34, 0.1, 0], L: [0.02, -0.27, 0.31], Le: [0.6, -1, 0.1], Lt: 2.4 }], [1.4, { L: [0.01, -0.21, 0.31], R: [-0.13, -0.26, 0.2], b: [0.12, 0.4, 0.9] }], [1.7, { b: [0.3, 0.2, 0.8], c: [0.16, -0.5, 0], g: [0.14, 0, 0], L: [-0.03, -0.14, 0.3], R: [-0.14, -0.24, 0.18] }], [2.2, kb()]] },
  rzut: { nazwa: 'Rzut granatem', grupa: 'bron', T: 1.2, klatki: [[0, kb()],
    [0.35, { h: [-0.04, 0.84, -0.1], hr: [0, -0.9, 0], c: [-0.15, -1.2, 0.1], g: [0.0, -0.05, 0], R: [-0.42, 0.12, -0.2], Re: [-1, -0.2, -0.6], Rt: 0.4, L: [0.12, -0.05, 0.42], Lt: 1.5 }],
    [0.55, { h: [0.04, 0.85, 0.14], hr: [0.12, 0.2, 0], c: [0.32, 0.5, 0], R: [-0.02, 0.2, 0.56], Re: [-0.8, 0.2, 0.4], L: [0.24, -0.25, 0.2], fR: [-0.15, 0.15, -0.14, 0.75, -0.2], kR: [-0.1, 0, 1] }],
    [0.72, { h: [0.04, 0.84, 0.14], c: [0.45, 0.7, 0], R: [0.12, -0.24, 0.4] }], [1.2, kb()]] },
});
// miecz w prawej, tarcza na lewym przedramieniu
const MT = { L: [0.15, -0.12, 0.31], Le: [1, -0.7, 0.1], Lt: 1.2, R: [-0.26, -0.12, 0.2], Re: [-0.7, -1, -0.3], Rt: 1.5, b: [0.12, 0.9, 0.4] }, mt = () => ({ ...g(), ...MT });
const krokP = { fL: [0.12, KOSTKA, 0.36, 0, 0.12], fR: [-0.15, 0.15, -0.14, 0.75, -0.2], kR: [-0.1, 0, 1] };
Object.assign(RUCHY, {
  garda_m: { nazwa: 'Postawa z tarczą', grupa: 'bron', T: 1, klatki: [[0, mt()], [0.5, { h: [0.012, 0.862, 0.0], c: [0.14, -0.5, 0], R: [-0.26, -0.14, 0.2], b: [0.16, 0.9, 0.34] }], [1, mt()]] },
  ciecie_gora: { nazwa: 'Cięcie z góry', grupa: 'bron', T: 1.05, cios: [0.32, 0.5, 'RightHand', 1.5], klatki: [[0, mt()],
    [0.28, { h: [-0.02, 0.88, -0.06], hr: [0, -0.8, 0], c: [-0.16, -0.95, 0], R: [-0.16, 0.3, 0.02], Re: [-1, 0.1, 0.1], b: [0.0, 0.45, -1] }],
    [0.44, { h: [0.05, 0.82, 0.16], hr: [0.12, 0.1, 0], c: [0.32, 0.3, 0], R: [0.0, -0.06, 0.62], Re: [-0.8, -0.4, 0], b: [0.02, 0.2, 1], L: [0.24, -0.2, 0.18], ...krokP }],
    [0.55, { h: [0.05, 0.79, 0.17], c: [0.52, 0.45, 0], R: [0.06, -0.4, 0.46], b: [0.1, -0.75, 0.7], ...krokP }], [1.05, mt()]] },
  ciecie_bok: { nazwa: 'Cięcie z boku', grupa: 'bron', T: 1.0, cios: [0.28, 0.46, 'RightHand', 1.4], klatki: [[0, mt()],
    [0.24, { h: [-0.05, 0.85, -0.04], hr: [0.05, -0.9, 0], c: [0.05, -1.25, 0.05], R: [-0.46, 0.0, 0.0], Re: [-1, -0.3, -0.5], b: [-0.8, 0.35, -0.6] }],
    [0.4, { h: [0.04, 0.84, 0.12], hr: [0.1, 0.1, 0], c: [0.2, 0.25, 0], R: [-0.02, -0.08, 0.62], b: [-0.35, 0.05, 1], ...krokP }],
    [0.52, { h: [0.05, 0.84, 0.13], c: [0.22, 0.75, 0], R: [0.3, -0.14, 0.42], Re: [-0.6, -0.6, 0.6], b: [1, -0.05, 0.35], L: [0.3, -0.24, 0.1], ...krokP }], [1.0, mt()]] },
  ciecie_lewe: { nazwa: 'Cięcie od lewej', grupa: 'bron', T: 1.0, cios: [0.28, 0.46, 'RightHand', 1.4], klatki: [[0, mt()],
    [0.24, { h: [0.04, 0.84, -0.02], hr: [0.05, -0.1, 0], c: [0.12, 0.25, 0], R: [0.24, 0.02, 0.24], Re: [-0.4, -0.6, 0.8], b: [0.9, 0.35, -0.35], L: [0.26, -0.26, 0.2] }],
    [0.4, { h: [0.02, 0.84, 0.12], hr: [0.08, -0.3, 0], c: [0.2, -0.35, 0], R: [-0.02, -0.05, 0.64], b: [0.35, 0.0, 1], ...krokP }],
    [0.52, { h: [0.0, 0.84, 0.12], hr: [0.06, -0.7, 0], c: [0.14, -1.0, 0], R: [-0.44, -0.08, 0.3], Re: [-1, -0.4, 0], b: [-1, 0.05, 0.4], ...krokP }], [1.0, mt()]] },
  pchniecie_m: { nazwa: 'Pchnięcie mieczem', grupa: 'bron', T: 0.95, cios: [0.24, 0.42, 'RightHand', 1.3], klatki: [[0, mt()],
    [0.2, { h: [0, 0.83, -0.08], c: [0.1, -1.0, 0], R: [-0.28, -0.12, -0.04], b: [0.1, 0.1, 1] }],
    [0.36, { h: [0.03, 0.78, 0.22], hr: [0.14, 0.1, 0], c: [0.28, 0.4, 0], R: [0.0, -0.07, 0.74], b: [0, 0, 1], L: [0.26, -0.2, 0.16], ...krokP, fL: [0.12, KOSTKA, 0.5, 0, 0.1] }],
    [0.46, { h: [0.03, 0.78, 0.22], c: [0.28, 0.4, 0], R: [0.0, -0.08, 0.72], b: [0, 0, 1], ...krokP, fL: [0.12, KOSTKA, 0.5, 0, 0.1] }], [0.95, mt()]] },
  uderz_tarcza: { nazwa: 'Uderzenie tarczą', grupa: 'bron', T: 0.8, cios: [0.16, 0.32, 'LeftHand', 0.9], klatki: [[0, mt()], [0.12, { h: [0, 0.83, -0.06], c: [0.16, -0.2, 0], L: [0.16, -0.12, 0.2] }],
    [0.26, { h: [0.02, 0.83, 0.16], c: [0.22, -0.95, 0], L: [0.05, 0.0, 0.55], fL: [0.12, KOSTKA, 0.4, 0, 0.12] }], [0.34, { h: [0.02, 0.83, 0.16], c: [0.22, -0.95, 0], L: [0.05, 0.0, 0.53], fL: [0.12, KOSTKA, 0.4, 0, 0.12] }], [0.8, mt()]] },
  blok_m: { nazwa: 'Zasłona tarczą', grupa: 'bron', T: 0.8, klatki: [[0, mt()], [0.12, { h: [0, 0.8, -0.05], c: [0.24, -0.7, 0], g: [0.2, 0, 0], L: [0.03, 0.08, 0.34], Le: [1, -0.3, 0.2] }], [0.5, { h: [0, 0.795, -0.06], c: [0.26, -0.7, 0], g: [0.2, 0, 0], L: [0.03, 0.08, 0.32], Le: [1, -0.3, 0.2] }], [0.8, mt()]] },
  kop_m: zBronia('kop_przod', MT), traf_glowa_m: zBronia('traf_glowa_l', MT), traf_brzuch_m: zBronia('traf_brzuch', MT), zatocz_m: zBronia('zatocz', MT),
});
// ciosy lewą nogą / drugą ręką nie są osobno pisane: lustro ruchu (zamiana stron)

// ---------- kanały: gładka interpolacja (PCHIP — bez przeregulowań) ----------
const KAN = Object.keys(GARDA);
const plaska = (v) => (Array.isArray(v) ? v : [v]);
const tory = new Map();
function tor(id) {
  let t = tory.get(id); if (t) return t;
  const r = RUCHY[id], out = {};
  for (const k of KAN) {
    const ks = r.klatki.filter(([, p]) => p[k] !== undefined), n = plaska(GARDA[k]).length;
    out[k] = Array.from({ length: n }, (_, d) => {
      const x = ks.map(([q]) => q), y = ks.map(([, p]) => plaska(p[k])[d]), m = new Array(x.length).fill(0);
      for (let i = 1; i < x.length - 1; i++) { const a = (y[i] - y[i - 1]) / (x[i] - x[i - 1]), b = (y[i + 1] - y[i]) / (x[i + 1] - x[i]); if (a * b > 0) { const w1 = 2 * (x[i + 1] - x[i]) + x[i] - x[i - 1], w2 = x[i + 1] - x[i] + 2 * (x[i] - x[i - 1]); m[i] = (w1 + w2) / (w1 / a + w2 / b); } }
      return { x, y, m };
    });
  }
  tory.set(id, out); return out;
}
const wart = ({ x, y, m }, t) => {
  const n = x.length; if (t <= x[0]) return y[0]; if (t >= x[n - 1]) return y[n - 1];
  let i = 1; while (x[i] < t) i++; const h = x[i] - x[i - 1], u = (t - x[i - 1]) / h, u2 = u * u, u3 = u2 * u;
  return y[i - 1] * (2 * u3 - 3 * u2 + 1) + m[i - 1] * h * (u3 - 2 * u2 + u) + y[i] * (3 * u2 - 2 * u3) + m[i] * h * (u3 - u2);
};
export function noweCele() { const o = {}; for (const k of KAN) o[k] = plaska(GARDA[k]).slice(); return o; }
export function celeRuchu(id, t, out = noweCele()) { const T = tor(id); for (const k of KAN) for (let d = 0; d < T[k].length; d++) out[k][d] = wart(T[k][d], t); return out; }
export function mieszajCele(a, b, u, out) { for (const k of KAN) for (let d = 0; d < b[k].length; d++) out[k][d] = a[k][d] + (b[k][d] - a[k][d]) * u; return out; }
// lustro lewa ↔ prawa
const LUSTRO = { L: 'R', Le: 'Re', Lt: 'Rt', fL: 'fR', kL: 'kR', aL: 'aR' }, ODBIJ = { h: [-1, 1, 1], hr: [1, -1, -1], c: [1, -1, -1], g: [1, -1, -1], L: [-1, 1, 1], Le: [-1, 1, 1], Lt: [1], fL: [-1, 1, 1, 1, -1], kL: [-1, 1, 1], aL: [1, 1], zw: [1] };
export function lustro(c, out = noweCele()) {
  for (const k in ODBIJ) { const z = ODBIJ[k], b = LUSTRO[k]; if (!b) z.forEach((s, d) => { out[k][d] = s * c[k][d]; }); else z.forEach((s, d) => { const x = c[k][d]; out[k][d] = s * c[b][d]; out[b][d] = s * x; }); }
  return out;
}

// ---------- cele → stawy ----------
const W = {}; for (const n of JOINT_NAMES) W[n] = Q();
const P = {}; for (const n of JOINT_NAMES) P[n] = V();
const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = Q(), _q2 = Q(), _t = V(), _k = V(), _z2 = V(), OX = V(1, 0, 0);
const baza = (q, x, y, z) => q.setFromRotationMatrix(_m.makeBasis(x, y, z));
// staw środkowy łańcucha dwóch kości; cel przycinany do zasięgu
function dwie(H, T, la, lb, bieg, out) {
  _d.subVectors(T, H); let L = _d.length(); const mx = (la + lb) * 0.9985, mn = Math.abs(la - lb) + 0.03;
  if (L > mx) { T.copy(H).addScaledVector(_d, mx / L); L = mx; } else if (L < mn) { if (L < 1e-4) _d.set(0, -1, 0), L = 1; T.copy(H).addScaledVector(_d, mn / L); L = mn; }
  _d.subVectors(T, H).normalize(); _c.copy(bieg).addScaledVector(_d, -bieg.dot(_d)); if (_c.lengthSq() < 1e-5) _c.set(0, 0.01, 1).addScaledVector(_d, -_d.z); _c.normalize();
  const a = (la * la - lb * lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, la * la - a * a));
  return out.copy(H).addScaledVector(_d, a).addScaledVector(_c, h);
}
const ciag = (n) => P[n].copy(REST[n]).applyQuaternion(W[PARENT[n]]).add(P[PARENT[n]]);
const ZW_ST = [[0.1, -0.5, 0.36], [-0.1, -0.46, 0.33]], ZW_DL = [[0.13, -0.42, 0.36], [-0.13, -0.42, 0.36]];   // skulone: kostki względem bioder, dłonie względem klatki
// nazwy stawów obu stron i lista kręgosłupa policzone raz: ta funkcja chodzi dla każdej postaci co klatkę i nie może sklejać napisów ani tworzyć tablic
const _q3 = Q(), KREG = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], KONIEC = JOINT_NAMES.map((n) => /End$/.test(n));
const BOKI = ['Left', 'Right'].map((S) => { const l = S === 'Left' ? 'L' : 'R', o = { s: S === 'Left' ? 1 : -1, l, le: l + 'e', lt: l + 't', fl: 'f' + l, kl: 'k' + l, al: 'a' + l }; for (const k of ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']) o[k] = S + k; return o; });
export function pozaZCelow(c, out) {
  P.Hips.fromArray(c.h); qe(W.Hips, c.hr); qe(W.Spine2, c.c);
  W.Spine.copy(W.Hips).slerp(W.Spine2, 0.33); W.Spine1.copy(W.Hips).slerp(W.Spine2, 0.68);
  qe(W.Head, c.g); W.Neck.copy(W.Spine2).slerp(W.Head, 0.5);
  for (let i = 0; i < KREG.length; i++) ciag(KREG[i]);
  const zw = c.zw[0];
  for (let nb = 0; nb < 2; nb++) {
    const Bk = BOKI[nb], s = Bk.s, l = Bk.l;
    // ręka: bark wysuwa się za daleko wyciągniętą dłonią
    _t.fromArray(c[l]).add(P.Neck); if (zw > 0) { _a.fromArray(ZW_DL[s > 0 ? 0 : 1]).applyQuaternion(W.Spine2).add(P.Neck); _t.lerp(_a, zw); }
    W[Bk.Shoulder].copy(W.Spine2); ciag(Bk.Shoulder); ciag(Bk.Arm);
    const wys = THREE.MathUtils.clamp((_t.distanceTo(P[Bk.Arm]) - 0.36) / 0.2, 0, 1), gora = THREE.MathUtils.clamp((_t.y - P[Bk.Arm].y) / 0.4, 0, 1);
    W[Bk.Shoulder].multiply(_q.setFromEuler(E.set(0, -0.32 * s * wys, 0.3 * s * gora))); ciag(Bk.Arm);
    _k.fromArray(c[Bk.le]); if (zw > 0) _k.lerp(_a.set(0.8 * s, -0.4, 0).applyQuaternion(W.Spine2), zw);
    dwie(P[Bk.Arm], _t, LA, LF, _k, P[Bk.ForeArm]); P[Bk.Hand].copy(_t);
    _x.subVectors(P[Bk.ForeArm], P[Bk.Arm]).normalize(); _z2.subVectors(P[Bk.Hand], P[Bk.ForeArm]).normalize();
    _z.copy(_c).negate(); _z.addScaledVector(_x, -_z.dot(_x)).normalize(); _x.multiplyScalar(s); _y.crossVectors(_z, _x); baza(W[Bk.Arm], _x, _y, _z);
    _x.copy(_z2).multiplyScalar(s); _z.crossVectors(_x, _y).normalize(); _b.crossVectors(_z, _x); baza(W[Bk.ForeArm], _x, _b, _z);
    // skręt pięści względem świata: 0 = grzbietem do góry, π/2 = kciukiem do góry, π = wnętrzem do siebie; po połowie przedramię i nadgarstek
    _x.copy(_z2); _y.set(0, 1 - Math.abs(_x.y), -_x.y); _y.addScaledVector(_x, -_y.dot(_x)).normalize(); _a.crossVectors(_x, _y).multiplyScalar(s); // _a: kierunek „kciuka” przy skręcie 0
    const lt = c[Bk.lt][0]; _y.multiplyScalar(Math.cos(lt)).addScaledVector(_a, -Math.sin(lt));
    let tw = Math.atan2(_y.dot(_z), _y.dot(_b)) * (1 - zw); tw = THREE.MathUtils.clamp(tw, -1.9, 1.9);
    W[Bk.ForeArm].multiply(_q.setFromAxisAngle(OX, tw * 0.5)); W[Bk.Hand].copy(W[Bk.ForeArm]).multiply(_q.setFromAxisAngle(OX, tw * 0.5));
    // noga
    ciag(Bk.UpLeg); const f = c[Bk.fl]; _t.set(f[0], f[1], f[2]); if (zw > 0) { _a.fromArray(ZW_ST[s > 0 ? 0 : 1]).applyQuaternion(W.Hips).add(P.Hips); _t.lerp(_a, zw); }
    _k.fromArray(c[Bk.kl]); if (zw > 0) _k.lerp(_a.set(0.1 * s, 0.2, 1).applyQuaternion(W.Hips), zw);
    dwie(P[Bk.UpLeg], _t, LT, LS, _k, P[Bk.Leg]); P[Bk.Foot].copy(_t);
    _y.subVectors(P[Bk.UpLeg], P[Bk.Leg]).normalize(); _z.copy(_c).addScaledVector(_y, -_c.dot(_y)).normalize(); _x.crossVectors(_y, _z); baza(W[Bk.UpLeg], _x, _y, _z);
    _y.subVectors(P[Bk.Leg], P[Bk.Foot]).normalize(); _z.crossVectors(_x, _y).normalize(); _b.crossVectors(_y, _z); baza(W[Bk.Leg], _b, _y, _z);
    const aa = c[Bk.al], aw = aa[0], ap = aa[1], w = Math.min(1, Math.max(aw, zw));
    _q.setFromEuler(E.set(f[3], f[4], 0, 'YXZ')); _q2.copy(W[Bk.Leg]).multiply(_q3.setFromAxisAngle(OX, zw > 0 ? 0.5 : ap)); W[Bk.Foot].copy(_q).slerp(_q2, w);
    // palce zostają na ziemi, gdy pięta się unosi
    const pieta = (1 - w) * Math.max(0, Math.min(1, f[3])) * (f[1] < 0.24 ? 1 : 0); W[Bk.ToeBase].copy(W[Bk.Foot]).multiply(_q.setFromAxisAngle(OX, -pieta * 0.85));
  }
  for (let i = 0; i < JOINT_NAMES.length; i++) { const n = JOINT_NAMES[i], p = PARENT[n]; if (KONIEC[i]) out.rot[n].identity(); else out.rot[n].copy(p ? _q.copy(W[p]).invert().multiply(W[n]) : W[n]); }
  out.hips.copy(P.Hips); return out;
}
// pozycje stawów w układzie postaci z dowolnej pozy (do trafień i upadków)
export function pozycjeStawow(pose, out) {
  for (const n of JOINT_NAMES) { const p = PARENT[n], o = out[n] || (out[n] = { p: V(), q: Q() }); if (!p) { o.p.copy(pose.hips); o.q.copy(pose.rot[n]); } else { o.p.copy(REST[n]).applyQuaternion(out[p].q).add(out[p].p); o.q.copy(out[p].q).multiply(pose.rot[n]); } }
  return out;
}
