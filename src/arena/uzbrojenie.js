import * as THREE from 'three';
import { rifleMesh, sniperMesh, pistolMesh, grenadeMesh, bron, spust, naboj, K } from '../trench/bron.js';

// Uzbrojenie strzelanki. Układ jak w okopach: chwyt w początku układu, lufa wzdłuż −Z, góra +Y.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// obr: obrażenia w tułów (życie = 100), glowa: mnożnik, od/do: metry, na których obrażenia maleją do „min”
export const BRON = {
  karabin: { nazwa: 'Karabin', mesh: rifleMesh, mag: 30, auto: true, tempo: 10.5, obr: 26, glowa: 2, od: 28, do: 60, min: 0.7, rozrzut: 0.0016, biodro: 0.017, odrzut: 0.0095, bok: 0.004, przel: 2.0, wylot: V(0, 0.045, -0.66), loze: V(0, 0.0, -0.31), gniazdo: V(0, -0.03, -0.12), cel: V(0, 0.112, -0.077), zoom: 0.72, dzwiek: 'rifle', ruch: 0.95 },
  pm: { nazwa: 'Pistolet maszynowy', mesh: pmMesh, mag: 34, auto: true, tempo: 14.5, obr: 19, glowa: 1.7, od: 14, do: 34, min: 0.55, rozrzut: 0.004, biodro: 0.012, odrzut: 0.0065, bok: 0.004, przel: 1.6, wylot: V(0, 0.05, -0.41), loze: V(0, -0.03, -0.25), gniazdo: V(0, -0.03, -0.1), cel: V(0, 0.108, -0.06), zoom: 0.8, dzwiek: 'pistol', ton: 1.25, ruch: 1.06 },
  strzelba: { nazwa: 'Strzelba', mesh: strzelbaMesh, mag: 7, auto: false, tempo: 1.35, obr: 14, srut: 9, glowa: 1.4, od: 8, do: 22, min: 0.2, rozrzut: 0.032, biodro: 0.014, odrzut: 0.045, bok: 0.008, przel: 2.4, pompka: true, wylot: V(0, 0.05, -0.68), loze: V(0, -0.002, -0.34), gniazdo: V(0, 0.0, -0.14), cel: V(0, 0.094, -0.1), zoom: 0.85, dzwiek: 'sniper', ton: 1.35, ruch: 1 },
  snajperka: { nazwa: 'Snajperka', mesh: sniperMesh, mag: 5, auto: false, tempo: 0.95, obr: 92, glowa: 2.5, od: 200, do: 300, min: 1, rozrzut: 0.0002, biodro: 0.05, odrzut: 0.06, bok: 0.01, przel: 2.6, wylot: V(0, 0.045, -0.98), loze: V(0, -0.002, -0.33), gniazdo: V(0, -0.03, -0.1), cel: V(0, 0.105, -0.06), luneta: V(0, 0.105, -0.06), zoom: 0.25, dzwiek: 'sniper', ruch: 0.9 },
  pistolet: { nazwa: 'Pistolet', mesh: pistolMesh, mag: 13, auto: false, tempo: 6.5, obr: 32, glowa: 1.9, od: 16, do: 36, min: 0.55, rozrzut: 0.003, biodro: 0.009, odrzut: 0.018, bok: 0.004, przel: 1.3, wylot: V(0, 0.065, -0.17), loze: V(-0.012, -0.045, 0.012), gniazdo: V(0, -0.085, 0.015), cel: V(0, 0.082, -0.1), zoom: 0.85, dzwiek: 'pistol', ruch: 1.08, krotka: true },
};
export const GLOWNE = ['karabin', 'pm', 'strzelba', 'snajperka'];
export { grenadeMesh };

const kolimator = (S, f, y) => {      // okienko celownika: podstawa, obudowa, pokrętło
  S.prof([[f - 0.036, y - 0.029], [f + 0.036, y - 0.029], [f + 0.03, y - 0.021], [f - 0.03, y - 0.021]], 0.026, K.ciemny, 'm', 0.002);
  S.tocz([[f - 0.025, 0.02], [f - 0.025, 0.0245], [f - 0.017, 0.026], [f + 0.017, 0.026], [f + 0.025, 0.0245], [f + 0.025, 0.02], [f - 0.025, 0.02]], 0, y, K.ciemny, 24); S.kolek(0.006, 0.011, y, f, K.stal, 12, 0.029);
};
function pmMesh() {
  const g = bron('pm', (S, R) => {
    S.prof([[-0.07, 0.01], [-0.075, 0.062], [-0.06, 0.074], [0.27, 0.074], [0.285, 0.06], [0.285, 0.03], [0.16, 0.022], [0.15, -0.03], [0.055, -0.03], [0.05, 0.0], [0.02, 0.0]], 0.042, K.ciemny, 'm', 0.005);
    for (const s of [-1, 1]) { S.prof([[0.17, 0.034], [0.275, 0.038], [0.275, 0.062], [0.17, 0.062]], 0.004, K.stal, 'm', 0.001, s * 0.0215); for (let i = 0; i < 5; i++) S.prof([[0.182 + i * 0.018, 0.042], [0.192 + i * 0.018, 0.042], [0.19 + i * 0.018, 0.055], [0.18 + i * 0.018, 0.055]], 0.002, K.czarny, 'm', 0, s * 0.0238); for (const [f, y] of [[-0.05, 0.025], [0.035, 0.012], [0.13, 0.03]]) S.kolek(0.004, 0.003, y, f, K.jasny, 9, s * 0.0215); }
    S.box(0.002, 0.018, 0.055, 0.0208, 0.052, 0.09, K.czarny); spust(S, 0.034, 0);
    S.prof([[0.02, 0.002], [-0.022, 0.004], [-0.034, -0.03], [-0.048, -0.08], [-0.042, -0.092], [-0.01, -0.094], [-0.004, -0.08], [0.004, -0.04], [0.004, -0.02]], 0.03, K.guma, 'm', 0.007); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S.box(0.0012, 0.003, 0.025, s * 0.0152, -0.03 - i * 0.009, -0.013 - i * 0.003, K.stal, 'm', 0.06);
    // chwyt przedni, lufa, tłumik płomienia
    S.prof([[0.225, 0.034], [0.262, 0.034], [0.258, -0.03], [0.252, -0.068], [0.232, -0.068], [0.23, -0.03]], 0.028, K.guma, 'm', 0.006); for (let i = 0; i < 5; i++) S.box(0.0285, 0.002, 0.02, 0, -0.01 - i * 0.011, 0.244, K.stal);
    S.tocz([[0.28, 0.0125], [0.33, 0.0115], [0.34, 0.0095], [0.36, 0.0095]], 0, 0.05, K.stal, 14); S.tocz([[0.352, 0.009], [0.354, 0.015], [0.405, 0.015], [0.41, 0.0125], [0.41, 0.0052], [0.39, 0.004]], 0, 0.05, K.ciemny, 16); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; S.box(0.004, 0.003, 0.03, Math.cos(a) * 0.0148, 0.05 + Math.sin(a) * 0.0148, 0.38, K.czarny, 'm', 0, 0, a + 1.57); }
    // składana kolba z rurek
    for (const s of [-1, 1]) S.drut([[s * 0.017, 0.05, -0.07], [s * 0.017, 0.049, -0.16], [s * 0.016, 0.044, -0.25]], 0.005, K.stal, 10, 7); S.prof([[-0.243, 0.066], [-0.262, 0.064], [-0.268, 0.0], [-0.262, -0.05], [-0.246, -0.05], [-0.25, 0.0]], 0.036, K.guma, 'm', 0.006);
    S.szyna(0.079, -0.05, 0.27); kolimator(S, 0.06, 0.108);
    S.prof([[0.262, 0.078], [0.27, 0.078], [0.268, 0.096], [0.264, 0.096]], 0.003, K.stal, 'm', 0.0005);
    // długi prosty magazynek jest częścią bryły stałej tylko w gnieździe — reszta to osobny magazynek
    S.prof([[0.062, -0.026], [0.142, -0.026], [0.14, -0.046], [0.066, -0.046]], 0.036, K.ciemny, 'm', 0.003);
    R.box(0.003, 0.014, 0.052, 0.0205, 0.052, 0.09, K.jasny); R.kolek(0.0034, 0.02, 0.062, 0.2, K.stal, 8, -0.028);
  }, { skok: 0.04, mag: 'rifle', well: V(0, -0.02, -0.1), cnt: [-0.0245, 0.05, -0.1] });
  g.userData.sight = V(0, 0.108, -0.06); g.userData.sightR = 0.02; g.userData.magazyn.scale.set(1, 0.95, 0.72); return g;
}
function strzelbaMesh() {
  const g = bron('strzelba', (S, R) => {
    S.prof([[-0.075, 0.0], [-0.08, 0.05], [-0.055, 0.074], [0.2, 0.076], [0.205, 0.02], [0.18, 0.002], [0.02, 0.0]], 0.044, K.ciemny, 'm', 0.006); for (const s of [-1, 1]) for (const [f, y] of [[-0.04, 0.02], [0.06, 0.012], [0.17, 0.02]]) S.kolek(0.0045, 0.003, y, f, K.jasny, 9, s * 0.0222);
    S.box(0.002, 0.02, 0.072, 0.0222, 0.045, 0.115, K.czarny); S.prof([[0.07, 0.003], [0.17, 0.003], [0.165, -0.004], [0.075, -0.004]], 0.022, K.czarny, 'm', 0.001); spust(S, 0.034, 0);
    // lufa, rura na naboje, obejma, muszka, osłona z otworami
    S.tocz([[0.2, 0.0145], [0.24, 0.013], [0.67, 0.0125], [0.68, 0.0125], [0.68, 0.0095], [0.64, 0.009]], 0, 0.05, K.stal, 18); S.tocz([[0.2, 0.0125], [0.6, 0.0125], [0.606, 0.0145], [0.625, 0.0145], [0.63, 0.01], [0.632, 0]], 0, 0.021, K.stal, 16); S.prof([[0.585, 0.008], [0.603, 0.008], [0.603, 0.066], [0.585, 0.066]], 0.018, K.ciemny, 'm', 0.003);
    S.prof([[0.21, 0.066], [0.5, 0.066], [0.5, 0.07], [0.21, 0.07]], 0.03, K.ciemny, 'm', 0.001); for (let i = 0; i < 9; i++) S.box(0.014, 0.002, 0.018, 0, 0.0715, 0.235 + i * 0.03, K.czarny); S.daj(new THREE.SphereGeometry(0.0028, 8, 6).translate(0, 0.066, -0.665), K.mosiadz); S.box(0.003, 0.006, 0.01, 0, 0.063, 0.662, K.stal);
    // drewniana kolba z chwytem i gumową stopką
    S.prof([[-0.07, 0.058], [-0.12, 0.044], [-0.2, 0.036], [-0.345, 0.032], [-0.352, 0.012], [-0.35, -0.082], [-0.335, -0.094], [-0.28, -0.082], [-0.17, -0.052], [-0.095, -0.05], [-0.055, -0.076], [-0.03, -0.072], [-0.024, -0.04], [0.004, -0.004], [-0.04, 0.002]], 0.04, K.orzech, 'd', 0.012); S.prof([[-0.35, 0.034], [-0.366, 0.03], [-0.372, -0.03], [-0.366, -0.092], [-0.35, -0.096]], 0.042, K.guma, 'm', 0.006);
    // zapasowe naboje na boku komory
    for (let i = 0; i < 4; i++) { const f = 0.0 + i * 0.024; S.daj(new THREE.CylinderGeometry(0.0095, 0.0095, 0.05, 12).translate(-0.031, 0.04, -f), [0.5, 0.05, 0.03]); S.daj(new THREE.CylinderGeometry(0.0099, 0.0099, 0.012, 12).translate(-0.031, 0.014, -f), K.mosiadz); } S.box(0.004, 0.02, 0.1, -0.0245, 0.036, 0.036, K.czarny);
    S.szyna(0.081, -0.03, 0.16); kolimator(S, 0.1, 0.11);
    // ruchome czółenko
    R.tocz([[0.3, 0.02], [0.305, 0.0245], [0.44, 0.0245], [0.448, 0.021]], 0, 0.022, K.orzech, 16, 'd', 1, 0.95); for (let i = 0; i < 8; i++) R.tocz([[0.316 + i * 0.015, 0.0248], [0.318 + i * 0.015, 0.0258], [0.323 + i * 0.015, 0.0258], [0.325 + i * 0.015, 0.0248]], 0, 0.022, K.orzech, 16, 'd', 1, 0.95);
    naboj(R, 0.0215, 0.045, 0.115, 0.0085, 0.05, 0.05);
  }, { skok: 0.1, cnt: [-0.0232, 0.058, -0.13] });
  g.userData.sight = V(0, 0.11, -0.1); g.userData.sightR = 0.02; return g;
}
BRON.strzelba.cel.y = 0.11;
