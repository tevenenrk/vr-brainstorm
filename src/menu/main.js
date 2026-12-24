import { TRYBY } from './tryby.js';

// Menu główne. Na stronie: siatka kart (działa też palcem i promieniem w przeglądarce gogli).
// W VR: te same karty na łuku przed Tobą. Część 3D wczytuje się dopiero po wejściu w VR, żeby menu było lekkie.
const $ = (id) => document.getElementById(id);
$('tryby').innerHTML = TRYBY.map((t) => `<a href="./${t.strona}"><img src="./assets/menu/${t.id}.jpg" alt="" loading="lazy" width="480" height="270"><div><b>${t.nazwa}</b><span>${t.opis}</span></div></a>`).join('');

async function startVR() {
  try {
    const sesja = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    const { pokaz } = await import('./sala.js');
    await pokaz(sesja, $('app'));
    document.body.classList.add('in-xr');
    sesja.addEventListener('end', () => document.body.classList.remove('in-xr'));
  } catch (e) { console.error(e); $('xr-note').textContent = 'Nie udało się uruchomić VR: ' + e.message; }
}
(async () => {
  const b = $('btn-vr'), n = $('xr-note'); b.onclick = startVR;
  if (!navigator.xr) { n.textContent = window.isSecureContext ? 'Ta przeglądarka nie obsługuje VR — tryby działają też na komputerze.' : 'VR wymaga adresu zaczynającego się od https://'; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  b.disabled = !ok; if (!ok) n.textContent = 'Brak gogli VR — tryby działają też na komputerze.';
})();
