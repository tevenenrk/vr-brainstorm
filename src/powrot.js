// Powrót do menu głównego i sprzątanie pamięci — zwykły skrypt w <head> każdego trybu (po jezyk.js).
// Każdy tryb to osobna strona: przejście przez menu główne zwalnia całą pamięć poprzedniego trybu.
(() => {
  // Math.hypot w przeglądarce jest wolny i przy każdym wywołaniu zostawia śmieci w pamięci; gry liczą nim odległości tysiące razy na klatkę
  const hyp = Math.hypot; Math.hypot = function (a, b, c) { return arguments.length === 2 ? Math.sqrt(a * a + b * b) : arguments.length === 3 ? Math.sqrt(a * a + b * b + c * c) : hyp.apply(Math, arguments); };

  const plotna = new Set(), dzwieki = new Set();
  // zapamiętaj konteksty 3D i dźwięku, żeby przy wyjściu od razu oddać pamięć karty graficznej
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { const c = gc.call(this, t, ...a); if (c && /^webgl/.test(t)) plotna.add(c); return c; };
  for (const n of ['AudioContext', 'webkitAudioContext']) {
    const O = window[n]; if (!O) continue;
    window[n] = class extends O { constructor(...a) { super(...a); dzwieki.add(this); } };
  }
  let zwolnione = false;
  window.addEventListener('pagehide', () => {
    zwolnione = true;
    for (const c of plotna) { try { c.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* już zwolniony */ } }
    for (const d of dzwieki) { try { d.close(); } catch { /* już zamknięty */ } }
    plotna.clear(); dzwieki.clear();
  });
  // „wstecz” w przeglądarce potrafi wyjąć stronę z pamięci podręcznej — bez 3D, więc wczytujemy ją od nowa
  window.addEventListener('pageshow', (e) => { if (e.persisted && zwolnione) location.reload(); });

  const st = document.createElement('style');
  st.textContent = '.menu-glowne { display: inline-block; margin: 0 0 10px; padding: 9px 14px; border-radius: 10px; background: #ffd27a; color: #2a1c04 !important; font: 700 15px system-ui, sans-serif; text-decoration: none; cursor: pointer; } .menu-glowne:hover { background: #ffe2a8; }';
  document.head.append(st);

  window.doMenu = () => { location.href = './index.html'; };

  // Przejście między stronami w goglach: jeśli przeglądarka na to pozwala, tryb od razu startuje w VR (bez zdejmowania gogli
  // i klikania „Wejdź w VR”). Gdy nie pozwala, zostaje zwykły przycisk.
  const xr = navigator.xr; if (!xr) return;
  const klucz = 'xr-rodzaj', czytaj = () => { try { return sessionStorage.getItem(klucz); } catch { return null; } };
  const rs = xr.requestSession && xr.requestSession.bind(xr);
  if (rs) {
    try {
      xr.requestSession = async (m, o) => { const s = await rs(m, o); try { sessionStorage.setItem(klucz, m); } catch { /* nic */ } return s; };
    } catch { /* obiekt tylko do odczytu */ }
  }
  xr.addEventListener?.('sessiongranted', () => {
    const woli = document.documentElement.dataset.xr || (czytaj() === 'immersive-ar' ? 'ar' : 'vr');
    let proby = 0;
    const klik = () => {
      if (document.body?.classList.contains('in-xr')) return;
      const b = document.getElementById('btn-' + woli) || document.getElementById('btn-vr');
      if (b && !b.disabled && b.onclick) b.click(); else if (proby++ < 100) setTimeout(klik, 100);
    };
    klik();
  });
})();
