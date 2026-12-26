import * as THREE from 'three';
import { Lod, dopasuj } from './lod.js';

// Które modele z paczki trafiają do którego trybu (skale, barwy stron). Mechanika: src/lod.js.
// Klawisz U, przycisk na stronie i przycisk w menu przełączają na stary, prosty wygląd; wybór jest pamiętany osobno dla każdego trybu.

export const KARABIN = [{ model: 'karabin', staw: 'bron' }];
const ZOLNIERZ = { model: 'zolnierz', ruch: 'zolnierz', dodatki: KARABIN, dopasuj: dopasuj(7), maxPelnych: 2, maxBlisko: 30 };
const CZOLG = { model: 'czolg', dopasuj: dopasuj(3.05, 0, 0, 0, 3.4), maxPelnych: 2, maxBlisko: 12 };

export function nowyLod(klucz, opts = {}) {
  const lod = new Lod({ klucz, ...opts });
  const b = document.createElement('button'); b.id = 'btn-modele'; b.type = 'button';
  b.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:5;padding:6px 10px;font:600 13px system-ui,sans-serif;border:0;border-radius:8px;background:rgba(30,44,54,.82);color:#dfeaf0;cursor:pointer';
  const opis = () => { b.textContent = lod.opis; }; opis();
  const zm = lod.setOn.bind(lod); lod.setOn = (v) => { zm(v); opis(); };
  b.onclick = (e) => { e.stopPropagation(); lod.przelacz(); b.blur(); };
  document.body.appendChild(b);
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyU' && !e.repeat && !e.ctrlKey && !e.metaKey) lod.przelacz(); });
  window.__lod = lod;
  return lod;
}
export const przyciskModeli = (lod) => (lod.on ? 'Modele z paczki: WŁ.' : 'Modele z paczki: wył.');

// klip i faza dla instancji i (nic nie robi, gdy źródło nie ma podpiętego modelu)
export function ustawRuch(mesh, i, klip, t) { const u = mesh.userData; if (!u.klip) return; u.klip[i] = klip; u.t[i] = t; }

// domy we wsiach (artyleria, bitwa, flak — ten sam teren)
export function podepnijWioski(lod, terrain) {
  // zburzony dom: ta sama bryła spłaszczona i osmalona
  const kolor = (S, i, D, k) => { const mx = Math.max(S[i], S[i + 1], S[i + 2]); D[k] = D[k + 1] = D[k + 2] = mx < 0.5 ? 0.3 : 1.05; };
  for (const v of terrain.villages) {
    const [sciany, dachy] = v.meshes, w = { kolor, maxPelnych: 1, maxBlisko: 10 };
    lod.schowaj(lod.podepnij(sciany, [
      { ...w, model: 'dom_czerwony_dach', dopasuj: dopasuj(1.55) }, { ...w, model: 'dom_bajkowy', dopasuj: dopasuj(1.4) }, { ...w, model: 'kosciol', dopasuj: dopasuj([1.9 / 1.4, 1.9 / 2.4, 1.9 / 1.6]) },
    ], (i) => (v.houses[i].church ? 2 : i % 5 < 3 ? 0 : 1)), dachy);
  }
}
export function modeleArtyleria(lod, { enemies, terrain }) {
  lod.podepnij(enemies.mesh, { ...ZOLNIERZ, barwa: 0.5, jasnosc: 1.8, barwaD: 0.95, jasnoscD: 4.5 });
  lod.podepnij(enemies.tankMesh, { ...CZOLG, barwa: 0.35, jasnosc: 3.6, barwaD: 0.8, jasnoscD: 9 });
  podepnijWioski(lod, terrain);
}
export function modeleBitwa(lod, { battle, terrain }) {
  lod.podepnij(battle.inf, { ...ZOLNIERZ, odn: 0.8, moc: 2.2, barwa: 0.85, jasnosc: 3.6, barwaD: 1, jasnoscD: 6 });
  const C = () => battle.tank.instanceColor.array;
  lod.podepnij(battle.tank, [{ ...CZOLG, odn: 0.8, moc: 1.8, barwa: 0.75, jasnosc: 7, barwaD: 1, jasnoscD: 14 }, { ...CZOLG, model: 'czolg_scifi', odn: 0.8, moc: 1.8, barwa: 0.8, jasnosc: 2.2, barwaD: 1, jasnoscD: 4 }], (i) => (C()[i * 3 + 2] > C()[i * 3] ? 1 : 0));
  podepnijWioski(lod, terrain);
}
export function modeleFlak(lod, { air, terrain }) {
  const w = { barwa: 0.3, jasnosc: 1.7, jasnoscD: 4, maxPelnych: 2, maxBlisko: 14 };
  lod.podepnij(air.meshes.bomber, { ...w, model: 'bombowiec_czerwona_gwiazda', dopasuj: dopasuj(2.5, 0, 0, -6.5, 0) });
  lod.podepnij(air.meshes.fighter, { ...w, model: 'mysliwiec_brytyjski', dopasuj: dopasuj(1.95, 0, 0, -3, 0) });
  if (terrain.villages) podepnijWioski(lod, terrain);
}
export function modeleSredniowiecze(lod, { army, parent, K }) {
  const w = { rodzic: parent, dopasuj: dopasuj(K), lapieCien: false, cien: false, barwa: 0.6, jasnosc: 2.2, barwaD: 0.95, jasnoscD: 5, maxPelnych: 0, maxBlisko: 9, miejsc: 192 };
  const R = { ...w, model: 'rycerz_z_peleryna', ruch: 'rycerz_z_peleryna' };
  army.modele = {
    lod, miecz: lod.warstwa({ ...R, dodatki: [{ model: 'miecz_dwureczny', staw: 'miecz' }] }), wlocz: lod.warstwa(R), jezdziec: lod.warstwa(R),
    luk: lod.warstwa({ ...w, moc: 1.8, jasnosc: 4, jasnoscD: 8, model: 'rycerz_bez_helmu', ruch: 'rycerz_bez_helmu', dodatki: [{ model: 'luk', staw: 'luk' }] }),
    kon: lod.warstwa({ ...w, barwa: 0.35, barwaD: 0.6, jasnosc: 1.3, jasnoscD: 2.2, model: 'kon_z_siodlem', ruch: 'kon_z_siodlem' }), biodra: [0, 0.567 - 1.33, -0.288 + 0.08],   // biodra jeźdźca względem siodła (siodło 1,33 m nad ziemią)
  };
}
// bitwa kosmiczna: żołnierze na pokładach; każda strona z pistoletem albo z mieczem świetlnym (ostrze rysuje gra)
export function modeleKosmos(lod, { troops, scene }) {
  const w = { rodzic: scene, dopasuj: dopasuj(1.04, Math.PI), cien: false, ciecie: true, maxPelnych: 0, maxBlisko: 12, odn: 0.2 }, P = [{ model: 'pistolet', staw: 'bron' }];
  const A = { ...w, model: 'straznik_kosmiczny', ruch: 'straznik_kosmiczny', barwa: 0.3, barwaD: 0.6, jasnosc: 1.7, jasnoscD: 2.4 }, B = { ...w, model: 'kosmita', ruch: 'kosmita', barwa: 0.35, barwaD: 0.7, jasnosc: 2.4, jasnoscD: 3.4 };
  troops.modele = { lod, w: [[lod.warstwa({ ...A, dodatki: P }), lod.warstwa(A)], [lod.warstwa({ ...B, dodatki: P }), lod.warstwa(B)]] };
}
export function modeleOkopy(lod, { troops, scene }) {
  const w = { ...ZOLNIERZ, rodzic: scene, dopasuj: dopasuj(1.02), jasnosc: 1.9, jasnoscD: 3, maxPelnych: 3, maxBlisko: 14 };
  troops.modele = { lod, w: [
    lod.warstwa({ ...w, barwa: 0.35, barwaD: 0.8, strona: new THREE.Color(0.85, 0.72, 0.42) }),      // nasi: khaki
    lod.warstwa({ ...w, barwa: 0.8, barwaD: 1, jasnosc: 3, jasnoscD: 6, strona: new THREE.Color(0.55, 0.66, 0.85) }),         // wróg: szaroniebiescy
  ] };
}
// auta osobowe: połowa zwykłych, reszta rajdowe i radiowozy. k: liczba 0–99 stała dla danego auta
const AUTA = ['toyota_corolla', 'radiowoz_policja', 'auto_rajdowe_zielone', 'auto_rajdowe_czerwone', 'auto_rumble'];
const ktoreAuto = (k) => (k < 55 ? 0 : k < 67 ? 1 : k < 78 ? 2 : k < 89 ? 3 : 4);
// zwykłe auto przejmuje lakier z gry (szara tekstura × kolor), pozostałe mają swoje malowanie; wrak i spalone ciemnieją
const LAKIER = (S, i, D, k) => { for (let q = 0; q < 3; q++) D[k + q] = 0.12 + S[i + q] * 2.6; };
const MALOWANE = (S, i, D, k) => { const j = Math.max(S[i], S[i + 1], S[i + 2]) < 0.012 ? 0.08 : 1.05; D[k] = D[k + 1] = D[k + 2] = j; };
// ten model nie ma tekstury: szyby, opony, felgi, światła i zderzaki wynikają z miejsca na nadwoziu (x — bok, y — wysokość, z — długość)
const AUTO_GLSL = `
  { vec3 q = vNad, n = abs(normalize(vNadN)); float bok = smoothstep(0.3, 0.36, abs(q.x)), kz = (abs(q.z) - 0.29) * 4.65, ky = (q.y + 0.272) * 1.46, r = length(vec2(kz, ky)), sz = step(0.115, q.y) * step(q.y, 0.42) * step(vNadN.y, 0.78 * length(vNadN));
    float slup = step(0.6, n.x) * (step(abs(q.z - 0.02), 0.011) + step(abs(q.z - 0.235), 0.011) + step(0.405, q.z) + step(q.y, 0.135));
    if (sz > 0.5 && slup < 0.5) diffuseColor.rgb = mix(vec3(0.035, 0.045, 0.055), vec3(0.22, 0.29, 0.34), smoothstep(0.1, 0.42, q.y));
    else if (r < 0.34 && bok > 0.5) diffuseColor.rgb = r < 0.225 ? vec3(0.42) * (0.55 + 0.45 * step(0.0, cos(atan(ky, kz) * 5.0))) : vec3(0.03);
    else if (q.y < -0.33) diffuseColor.rgb = vec3(0.05);
    else if (abs(q.z) > 0.415 && q.y > -0.06 && q.y < 0.05 && abs(q.x) > 0.24) diffuseColor.rgb = q.z > 0.0 ? vec3(0.95, 0.95, 0.88) : vec3(0.62, 0.03, 0.03);
    else if (q.z > 0.44 && q.y > -0.27 && q.y < -0.12 && abs(q.x) < 0.3) diffuseColor.rgb = vec3(0.045);
  }`;
const malujAuto = (mat, s, w) => {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNs = { value: s }; sh.uniforms.uNw = { value: w }; const dlX = w.x > w.z, o = (v) => (dlX ? `${v}.zyx` : v);
    sh.vertexShader = 'uniform vec3 uNs, uNw; varying vec3 vNad, vNadN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 nd = (position - uNs) / uNw; vNad = ${o('nd')}; vNadN = ${o('normal')};`);
    sh.fragmentShader = 'varying vec3 vNad, vNadN;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + AUTO_GLSL);
  };
  mat.customProgramCacheKey = () => 'auto' + (w.x > w.z);
};
const autaDo = (auto) => AUTA.map((model, n) => ({ ...auto, model, kolor: n ? MALOWANE : LAKIER, maluj: n ? null : malujAuto }));
export function modeleKatastrofy(lod, { world, agents }) {
  const auto = { maxPelnych: 0, maxBlisko: 6, dopasuj: dopasuj(2.85) };
  lod.podepnij(agents.cMesh, autaDo(auto), (i) => ktoreAuto(agents.cMesh.userData.klip[i] || 0));
  lod.podepnij(agents.pMesh, { model: 'cywil', ruch: 'cywil', dopasuj: dopasuj(5.05), barwa: 0.3, jasnosc: 2.2, barwaD: 0.8, jasnoscD: 5, maxPelnych: 0, maxBlisko: 10 });
  // budynki: źródłem jest sześcian 1×1×1 rozciągnięty do wymiarów domu, więc model też sprowadzamy do jednostkowej bryły
  const B = world.buildings, wsp = { barwa: 0.18, jasnosc: 1.15, maxPelnych: 1, maxBlisko: 14, prog: [460, 110, 18] };
  const M = [
    { ...wsp, model: 'dom_czerwony_dach', dopasuj: dopasuj([1.05 / 13.4, 1.6 / 8, 1.05 / 13.7]) }, { ...wsp, model: 'dom_bajkowy', dopasuj: dopasuj([1.05 / 13.9, 1.75 / 10, 1.05 / 10.1]) },
    { ...wsp, model: 'biurowiec', dopasuj: dopasuj([1 / 9.6, 1 / 24, 1 / 11.7]) }, { ...wsp, model: 'blok_z_balkonami', dopasuj: dopasuj([0.86 / 10.5, 1.3 / 20, 0.92 / 10.8]) },
    { ...wsp, model: 'blok_ceglany', dopasuj: dopasuj([0.7 / 6.7, 1.45 / 20, 0.92 / 8.5]) }, { ...wsp, model: 'kosciol', dopasuj: dopasuj([1.05 / 12.6, 2.4 / 18, 1.15 / 19.8], Math.PI, 0, 0, -0.06) },
  ];
  const typ = (i) => { const b = B[i]; if (!b) return -1; if (b.kind === 'church') return b.h > 40 ? -1 : 5; if (b.kind === 'hotel') return 3; if (b.kind === 'house') return i % 3 === 0 ? 1 : 0; if (b.kind === 'barn' || b.h < 12) return 0; return b.h >= 40 ? 2 : i % 2 ? 3 : 4; };
  lod.schowaj(lod.podepnij(world.bodyMesh, M, typ), world.roofMesh);
  agents.modeleWl = () => lod.on;
}
export function modeleGodzilla(lod, { cars, people }) {
  const auto = { maxPelnych: 1, maxBlisko: 8, cien: false, dopasuj: new THREE.Matrix4().makeScale(1 / 4.6, 1 / 1.5, 1 / 2.1).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).setPosition(0, -0.5, 0) };
  lod.podepnij(cars.mesh, autaDo(auto), (i) => ktoreAuto((i * 37) % 100));
  lod.podepnij(people.mesh, { model: 'cywil', ruch: 'cywil', cien: false, dopasuj: dopasuj(1, Math.PI), barwa: 0.3, jasnosc: 2.1, barwaD: 0.8, jasnoscD: 4, maxPelnych: 2, maxBlisko: 24 });
}
export { THREE, dopasuj };
