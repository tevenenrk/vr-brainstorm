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

  // ---------- powrót do menu głównego ----------
  // Najpierw napis (na stronie i przed oczami w goglach), dopiero potem zmiana strony: wczytywanie menu zatrzymuje obraz na chwilę
  // i bez napisu wyglądało to jak zawieszona gra. Gra przestaje w tym czasie liczyć i rysować, więc napis pojawia się od razu.
  // three.js zgłasza tu każdy utworzony obraz 3D — dzięki temu działa to we wszystkich trybach bez zmian w ich kodzie.
  const NAPIS = 'Wracam do menu głównego…', PODPIS = 'To potrwa kilka sekund', PODPIS2 = 'Gdyby gogle wyszły z VR, menu czeka w oknie przeglądarki', JESZCZE = 'Jeszcze chwilę…';
  const obrazy = [];
  try { (window.__THREE_DEVTOOLS__ ??= new EventTarget()).addEventListener('observe', (e) => { if (e.detail?.xr && e.detail.setAnimationLoop) obrazy.push(e.detail); }); } catch { /* zostaje napis na stronie */ }
  const spij = (ms) => new Promise((r) => { setTimeout(r, ms); });
  let wraca = false;

  function napisStrona() {
    const d = document.createElement('div'); d.id = 'wracam'; d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#10151c;color:#fff;font:700 34px system-ui,sans-serif;text-align:center;padding:20px;cursor:progress';
    const a = document.createElement('div'), b = document.createElement('div'); a.textContent = NAPIS; b.textContent = PODPIS; a.style.color = '#ffd27a'; b.style.cssText = 'font-size:18px;font-weight:500;opacity:.8'; d.append(a, b); document.body.append(d); return b;
  }
  // zastępuje całą grę w goglach jedną tablicą z napisem; kończy, gdy napis był już naprawdę na ekranie
  async function napisGogle(r) {
    const T = await import('three'), cv = document.createElement('canvas'); cv.width = 1024; cv.height = 400; const c = cv.getContext('2d'), tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
    const rysuj = (dol) => { c.fillStyle = '#18202a'; c.fillRect(0, 0, 1024, 400); c.strokeStyle = '#ffd27a'; c.lineWidth = 8; c.strokeRect(8, 8, 1008, 384); c.textAlign = 'center'; c.fillStyle = '#ffd27a'; c.font = 'bold 66px system-ui, sans-serif'; c.fillText(NAPIS, 512, 150, 940); c.fillStyle = '#ffffff'; c.font = '36px system-ui, sans-serif'; c.fillText(dol, 512, 235, 940); c.fillStyle = '#aab6c2'; c.font = '30px system-ui, sans-serif'; c.fillText(PODPIS2, 512, 320, 940); tx.needsUpdate = true; };
    rysuj(PODPIS);
    const sc = new T.Scene(), kam = new T.PerspectiveCamera(70, 1, 0.05, 50), tab = new T.Mesh(new T.PlaneGeometry(1.25, 0.488), new T.MeshBasicMaterial({ map: tx, toneMapped: false, depthTest: false })); sc.background = new T.Color(0x0b0f14); tab.visible = false; tab.frustumCulled = false; sc.add(tab);
    const v = new T.Vector3(), q = new T.Quaternion(); let n = 0, ok;
    const gotowe = new Promise((g) => { ok = g; });
    try { r.setRenderTarget(null); r.autoClear = true; r.localClippingEnabled = false; r.clippingPlanes = []; r.shadowMap.enabled = false; } catch { /* nic */ }
    r.setAnimationLoop(() => {
      if (++n > 1 && !tab.visible) { kam.getWorldPosition(v); kam.getWorldQuaternion(q); const f = new T.Vector3(0, 0, -1).applyQuaternion(q); f.y = Math.max(-0.35, Math.min(0.35, f.y)); tab.position.copy(v).addScaledVector(f.normalize(), 1.5); tab.lookAt(v); tab.visible = true; }
      r.render(sc, kam); if (n > 8) ok();
    });
    window.__wracam = { sc, tab }; await gotowe; return rysuj;
  }
  window.doMenu = async () => {
    if (wraca) return; wraca = true; const cel = './index.html'; let podpis = null, wGoglach = null;
    // cokolwiek pójdzie nie tak z napisem, do menu i tak wracamy
    try { podpis = napisStrona(); for (const d of dzwieki) d.suspend?.().catch?.(() => {}); } catch { /* nic */ }
    try {
      const r = obrazy.find((o) => o.xr.isPresenting);
      if (r) wGoglach = await Promise.race([napisGogle(r), spij(1500)]); else { for (const o of obrazy) o.setAnimationLoop(null); }
    } catch (e) { console.warn('napis powrotu', e); }
    await spij(wGoglach ? 350 : 200); location.href = cel;
    // strona nadal stoi: jeszcze jedna próba, tym razem po wyjściu z VR
    await spij(9000); if (zwolnione) return; if (podpis) podpis.textContent = JESZCZE; wGoglach?.(JESZCZE);
    await spij(3000); if (zwolnione) return; for (const o of obrazy) { try { await Promise.race([o.xr.getSession()?.end(), spij(800)]); } catch { /* już zamknięta */ } } location.replace(cel);
  };
  // przycisk „☰ Menu główne” na stronie idzie tą samą drogą
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a.menu-glowne'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); window.doMenu();
  });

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
