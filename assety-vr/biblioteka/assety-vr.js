// ASSETY_VR – biblioteka do wczytywania modeli i ruszania postaciami w aplikacjach three.js / WebXR (Meta Quest).
// Wymaga importmapy z „three” i „three/addons/”. Dekoder kompresji jest w tym folderze, aplikacja nie musi go mieć.
//
//   import { createAssety } from './assety-vr/biblioteka/assety-vr.js';
//   const assety = await createAssety('./assety-vr/gotowe/');
//   const auto = await assety.wczytaj('radiowoz_policja');  scene.add(auto.obiekt);
//   const z = await assety.postac('zolnierz');              scene.add(z.obiekt);  z.idz();
//   // w pętli renderowania:  assety.update(dt);            // dt w sekundach
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as klonuj } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from './meshopt_decoder.module.js';
import { createProcAnim } from './procanim/procanim.js';
import { createRetargeter } from './procanim/retarget.js';
import { GESTY } from './procanim/gesty.js';

export const PREDKOSC = { stoj: 0, chod: 1.4, trucht: 2.8, bieg: 4.2, sprint: 5.5 };   // m/s

/** Gesty z procanim/gesty.js: [{ nazwa, opis, trwa: true = do przestan() }] */
export const LISTA_GESTOW = Object.entries(GESTY).map(([nazwa, g]) => ({ nazwa, opis: g.opis, trwa: !!g.petla }));
// Miejsce chwytu w modelu [x, y, z] w metrach. Dłoń obejmuje je tak, że góra modelu (+Y) idzie w stronę kciuka, a przód (+Z) wzdłuż palców.
const UCHWYT = { miecz_dwureczny: { punkt: [0, 0.25, 0] }, noz: { punkt: [0, 0.06, 0] }, pistolet: { punkt: [0, 0.04, -0.07], palce: 'pistolet' }, karabin: { punkt: [0, 0.07, -0.3], palce: 'pistolet', celuj: 'celuj_karabin' }, kombinerki: { punkt: [0, 0.06, 0] }, luk: { punkt: [-0.175, 0.85, 0], obrot: [0, Math.PI / 2, 0] } };
const STRONA = { prawa: 'R', lewa: 'L' };
const strona = (reka) => { if (!Object.hasOwn(STRONA, reka)) throw new Error(`ASSETY_VR: reka to 'prawa' albo 'lewa', nie „${reka}”`); return STRONA[reka]; };

/** @param {string} baza  adres folderu „gotowe” (z katalog.json), zakończony „/” */
export async function createAssety(baza = './gotowe/') {
  if (!baza.endsWith('/')) baza += '/';
  const odp = await fetch(baza + 'katalog.json'); if (!odp.ok) throw new Error(`ASSETY_VR: brak ${baza}katalog.json (HTTP ${odp.status})`);
  const katalog = await odp.json(), poNazwie = new Map(katalog.modele.map((m) => [m.nazwa, m]));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), pamiec = new Map(), zywe = new Set();

  function info(nazwa) { const m = poNazwie.get(nazwa); if (!m) throw new Error(`ASSETY_VR: nie ma modelu „${nazwa}”. Podobne: ${znajdz(nazwa.split('_')[0]).map((x) => x.nazwa).join(', ') || 'brak'}`); return m; }
  /** Szuka po nazwie, opisie i kategorii (bez polskich znaków też działa). */
  function znajdz(tekst = '', kategoria = null) {
    const slowa = bezOgonkow(tekst).split(/\s+/).filter(Boolean);
    return katalog.modele.filter((m) => (!kategoria || m.kategoria === kategoria) && slowa.every((s) => bezOgonkow(`${m.nazwa} ${m.opis} ${m.kategoria}`).includes(s)));
  }
  function plik(nazwa) {      // jeden plik czytany raz; kolejne sztuki dzielą geometrię i tekstury
    const m = info(nazwa); if (!pamiec.has(nazwa)) { const p = loader.loadAsync(baza + m.plik); p.catch(() => pamiec.delete(nazwa)); pamiec.set(nazwa, p); } return pamiec.get(nazwa);
  }
  async function scena(nazwa) { const g = await plik(nazwa), s = klonuj(g.scene); s.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; }); return { g, s }; }

  /** Model nieruchomy albo z własną animacją z pliku: { obiekt, info, animacje, graj(nazwa), zatrzymaj(), usun() } */
  async function wczytaj(nazwa) {
    const { g, s } = await scena(nazwa), obiekt = new THREE.Group(); obiekt.name = nazwa; obiekt.add(s);
    const mixer = g.animations.length ? new THREE.AnimationMixer(s) : null; let teraz = null;
    const w = { obiekt, info: info(nazwa), animacje: g.animations.map((a) => a.name),
      graj(n = w.animacje[0], petla = true) { const c = g.animations.find((a) => a.name === n); if (!c) throw new Error(`${nazwa}: nie ma animacji „${n}”. Są: ${w.animacje.join(', ') || 'żadne'}`);
        const a = mixer.clipAction(c); a.setLoop(petla ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; if (teraz && teraz !== a) teraz.fadeOut(0.25); a.reset().fadeIn(0.25).play(); teraz = a; return a; },
      zatrzymaj() { teraz?.fadeOut(0.25); teraz = null; }, update(dt) { mixer?.update(dt); }, usun() { zywe.delete(w); mixer?.stopAllAction(); obiekt.removeFromParent(); } };
    if (mixer) zywe.add(w); return w;
  }

  /** Postać ze szkieletem człowieka, ruch liczony na żywo przez ProcAnim. Położenie startowe: postac.obiekt.position / rotation. */
  async function postac(nazwa, opcje = {}) {
    if (info(nazwa).szkielet !== 'humanoid') throw new Error(`ASSETY_VR: „${nazwa}” nie ma szkieletu człowieka. Użyj wczytaj() i graj().`);
    const { s } = await scena(nazwa), obiekt = new THREE.Group(); obiekt.name = nazwa;
    const ruch = createProcAnim({ mannequin: false, stool: opcje.stolek !== false, rootMotion: opcje.wMiejscu !== true });
    const cel = createRetargeter(s, ruch, { fingers: info(nazwa).palce !== 'zacisniete' }); obiekt.add(ruch.object3D, s);
    const lokalny = new THREE.Vector3(), doLokalnego = (punkt) => { obiekt.updateWorldMatrix(true, false); return obiekt.worldToLocal(lokalny.copy(punkt)); };
    const wReku = { R: null, L: null };
    async function wezDoReki(co, { reka = 'prawa', uchwyt } = {}) {      // co = nazwa modelu albo obiekt three.js
      const s = strona(reka), h = cel.hand[s]; if (!h) throw new Error(`ASSETY_VR: ${nazwa} nie ma dłoni (${reka})`);
      const nazwaCo = typeof co === 'string' ? co : co.name, o = typeof co === 'string' ? (await wczytaj(co)).obiekt : co, u = { ...UCHWYT[nazwaCo], ...uchwyt }; pusc(reka);
      const gniazdo = new THREE.Group(), sk = obiekt.getWorldScale(new THREE.Vector3()).x / h.bone.getWorldScale(new THREE.Vector3()).x, zn = s === 'L' ? 1 : -1;
      gniazdo.quaternion.copy(h.frame); gniazdo.scale.setScalar(sk); gniazdo.position.set(zn * cel.PALM[0], h.palm * cel.PALM[1], 0).multiplyScalar(sk).applyQuaternion(h.frame); h.bone.add(gniazdo);
      const obrot = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
      if (u.obrot) obrot.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...u.obrot)));
      o.quaternion.copy(obrot); o.position.set(...(u.punkt || [0, 0, 0])).multiplyScalar(-1).multiply(o.scale).applyQuaternion(obrot); gniazdo.add(o); ruch.setGrip(s, u.palce || 'chwyt'); wReku[s] = { o, gniazdo, celuj: u.celuj }; return o;
    }
    function pusc(reka = 'prawa', { doSceny = null } = {}) {              // doSceny: obiekt zostaje w tym samym miejscu świata; bez tego znika
      const s = strona(reka), w = wReku[s]; if (!w) return null; if (doSceny) doSceny.attach(w.o); else w.o.removeFromParent(); w.gniazdo.removeFromParent(); wReku[s] = null; ruch.setGrip(s, null); return w.o;
    }
    const p = { obiekt, info: info(nazwa), procanim: ruch, brakKosci: cel.missing,
      stoj() { ruch.stop(); ruch.setSpeed(0); }, idz() { ruch.setSpeed(PREDKOSC.chod); }, truchtaj() { ruch.setSpeed(PREDKOSC.trucht); }, biegnij() { ruch.setSpeed(PREDKOSC.bieg); }, predkosc(ms) { ruch.setSpeed(ms); },
      skret(radNaS) { ruch.setTurnRate(radNaS); }, obroc(rad) { ruch.turn(rad); },
      idzDo(punkt, ms = PREDKOSC.chod) { doLokalnego(punkt); ruch.moveTo(lokalny.x, lokalny.z, ms); },   // punkt w układzie świata
      tancz(wlacz = true, bpm) { ruch.dance(wlacz, bpm); }, skocz() { ruch.jump(); }, skoczZRozbiegu() { ruch.runningJump(); },
      usiadz() { ruch.sit(); }, polozSie() { ruch.lieDown(); }, wstan() { ruch.getUp(); },
      kucnij() { ruch.perform('crouch'); }, kleknij() { ruch.perform('kneel'); },                // do wstan() albo idz()
      podnies() { ruch.perform('pickup'); }, uklon() { ruch.perform('bow'); }, kopnij() { ruch.perform('kick'); },
      gest(nazwaGestu, { reka = 'prawa' } = {}) { ruch.gesture(nazwaGestu, { hand: strona(reka) }); }, przestan() { ruch.stopGesture(); },   // nazwy: LISTA_GESTOW
      wskaz(punkt, { reka = 'prawa' } = {}) { ruch.aimAt(doLokalnego(punkt), 'wskaz', { hand: strona(reka) }); }, celuj(punkt, { reka = 'prawa' } = {}) { ruch.aimAt(doLokalnego(punkt), wReku[strona(reka)]?.celuj || 'celuj', { hand: strona(reka) }); },   // punkt świata; ruchomy cel = wołaj co klatkę
      patrzNa(punkt) { ruch.lookAt(punkt ? doLokalnego(punkt) : null); },                        // null = przestaje patrzeć
      palce(reka, uklad) { ruch.setGrip(strona(reka), uklad); }, wezDoReki, pusc,                // uklad: nazwa z PALCE, 6 liczb albo null
      pchnij(punkt, kierunek, sila = 60) { return ruch.push(punkt, kierunek, sila); },          // ok. 30 chwieje, 60 robi krok, 120 przewraca (N·s)
      pozycja(v = new THREE.Vector3()) { return ruch.rig.getWorldPosition(v); }, naZdarzenie(f) { return ruch.on(f); }, get stan() { return ruch.state; },
      update(dt) { ruch.update(dt); cel.update(); }, usun() { zywe.delete(p); obiekt.removeFromParent(); } };
    p.update(0); zywe.add(p); return p;
  }
  return { katalog, info, znajdz, wczytaj, postac, update(dt) { const d = Math.min(dt, 0.05); for (const x of zywe) x.update(d); },
    /** Zwalnia pamięć karty graficznej po modelu, gdy żadna jego sztuka nie jest już w scenie. */
    async zwolnij(nazwa) { const p = pamiec.get(nazwa); if (!p) return; pamiec.delete(nazwa); (await p).scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of Object.values(o.material)) if (k?.isTexture) k.dispose(); o.material.dispose(); }); } };
}
function bezOgonkow(t) { return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('ł', 'l'); }
