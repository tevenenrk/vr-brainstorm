// Sterowanie dotykiem na telefonie i tablecie (Android, także iPhone) dla trybów na silniku z baza.js.
// Lewa część ekranu: gałka ruchu (pojawia się pod kciukiem). Prawa: rozglądanie się albo — gdy gra sama pilnuje przeciwnika
// (D.blok) — machnięcia. Przyciski podaje gra; te z „patrz” pozwalają też obracać widok bez odrywania palca.
// Moduł dba też o pełny ekran w poziomie, pauzę przy wyjściu z gry i rozdzielczość dobraną do telefonu.
const klam = (x, a, b) => Math.max(a, Math.min(b, x)), par = new URLSearchParams(location.search).get('dotyk');
// Gogle też mają „ekran dotykowy” (wskaźnik kontrolera), ale tam gra się w VR. Samo „pointer: coarse” nie wystarcza: część telefonów
// (np. z rysikiem) zgłasza dokładny wskaźnik. ?dotyk=1 (przycisk „Graj na telefonie”) / ?dotyk=0 wymusza wybór.
const UA = navigator.userAgent, mq = (q) => matchMedia(q).matches;
export const TELEFON = par ? par === '1' : !/OculusBrowser|Quest|Pico|Wolvic|\bVR\b/i.test(UA) && (/Android|iPhone|iPad|iPod/i.test(UA) || navigator.maxTouchPoints > 0 && (mq('(pointer: coarse)') || mq('(any-pointer: coarse)') && !mq('(any-pointer: fine)')));

const CSS = `
body.dotyk { --u: clamp(3px, 1vmin, 5.4px); touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; overscroll-behavior: none; }
body.dotyk .tylko-pc, body.dotyk #btn-vr, body.dotyk #xr-note { display: none !important; }
body.dotyk #panel, body.dotyk #menu { touch-action: pan-y; } body.dotyk #panel { max-height: calc(100dvh - 64px); max-width: min(520px, calc(100vw - 70px)); left: max(16px, env(safe-area-inset-left)); }
body.dotyk #menu { box-sizing: border-box; width: min(560px, 94vw); max-height: 94dvh; overflow-y: auto; padding: 12px; } body.dotyk #menu button { display: inline-block; box-sizing: border-box; width: calc(50% - 14px); margin: 4px; min-height: 44px; vertical-align: top; }
body.dotyk-gra #btn-modele { display: none !important; }
#dotyk { position: fixed; inset: 0; z-index: 2; display: none; touch-action: none; } body.dotyk-gra #dotyk { display: block; }
#dotyk .galka { position: absolute; width: calc(var(--u) * 30); height: calc(var(--u) * 30); margin: calc(var(--u) * -15) 0 0 calc(var(--u) * -15); border-radius: 50%; border: 2px solid rgba(255,255,255,.34); background: rgba(10,12,18,.22); box-sizing: border-box; pointer-events: none; opacity: .55; }
#dotyk .galka i { position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22% 0 0 -22%; border-radius: 50%; background: rgba(255,255,255,.5); } #dotyk .galka.bieg { border-color: #ffd860; } #dotyk .galka.on { opacity: 1; }
#dotyk .gz { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; box-sizing: border-box; border-radius: 50%; border: 2px solid rgba(255,255,255,.36); background: rgba(14,14,22,.46); color: #fff; line-height: 1.05; touch-action: none; }
#dotyk .gz b { font: 400 calc(var(--u) * 6.6) system-ui, sans-serif; pointer-events: none; } #dotyk .gz span { font: 600 max(9px, calc(var(--u) * 2.9)) system-ui, sans-serif; pointer-events: none; text-shadow: 0 1px 2px #000; }
#dotyk .gz.duzy b { font-size: calc(var(--u) * 11); } #dotyk .gz.swieci { border-color: #ffd860; background: rgba(150,104,10,.62); } #dotyk .gz.on { background: rgba(255,255,255,.36); transform: scale(.94); }
#obroc { display: none; position: fixed; left: 50%; top: 14px; transform: translateX(-50%); z-index: 6; padding: 10px 16px; border-radius: 12px; background: #ffd27a; color: #2a1c04; font: 700 16px system-ui, sans-serif; white-space: nowrap; pointer-events: none; }
@media (orientation: portrait) { body.dotyk-start #obroc { display: block; } }
body.dotyk .hud-panel { z-index: 1; } body.dotyk #hud-stan { left: max(10px, env(safe-area-inset-left)) !important; top: 8px !important; bottom: auto !important; width: 25vw !important; }
body.dotyk #hud-gora { width: 36vw !important; top: 6px !important; } body.dotyk #hud-bron { right: calc(var(--u) * 17 + env(safe-area-inset-right)) !important; top: 8px !important; bottom: auto !important; width: 21vw !important; }
body.dotyk #hud-combo { right: auto !important; left: 3vw !important; top: 27% !important; width: 17vw !important; } body.dotyk #hud-wskaz { top: auto !important; bottom: 3px !important; left: 46% !important; width: 40vw !important; } body.dotyk #hud-podsum { width: min(440px, 70vw, 118vh) !important; top: 58% !important; }
`;

// o: { przyciski: [{ id, znak, txt, x, y, r, d(), g(), patrz, wid(), swieci(), opis() }], gra(), koniec(), jeszczeRaz(), machnij(dx, dy), puscMach() }
// x, y: odległość środka przycisku od prawej i dolnej krawędzi, r: średnica — w setnych krótszego boku ekranu
export function wlaczDotyk(S, o) {
  if (!TELEFON) return null;
  const D = S.dotyk = { x: 0, z: 0, bieg: false, blok: false }, W = S.wzrok, st = document.createElement('style'), w = document.createElement('div'), obr = document.createElement('div'), G = [], pal = new Map();
  st.textContent = CSS; document.head.append(st); document.body.classList.add('dotyk'); w.id = 'dotyk'; obr.id = 'obroc'; obr.textContent = 'Obróć telefon poziomo'; document.body.append(w, obr);
  const gal = document.createElement('div'), kul = document.createElement('i'); gal.className = 'galka'; gal.append(kul); w.append(gal); let gId = null, gx = 0, gy = 0;
  const dom = () => { gal.style.left = 'calc(var(--u) * 24 + env(safe-area-inset-left))'; gal.style.top = 'calc(100% - var(--u) * 24)'; gal.classList.remove('on', 'bieg'); kul.style.transform = ''; D.x = D.z = 0; D.bieg = false; }; dom();
  const jedn = () => klam(Math.min(innerWidth, innerHeight) / 100, 3, 5.4);
  // obrót widoku; te same liczby czyta gra jako ruch „myszy” (kierunek cięcia, szarpnięcie)
  const patrz = (dx, dy) => { const k = 0.0052 * S.czulosc * S.kamera.fov / 74 * 360 / klam(Math.min(innerWidth, innerHeight), 300, 620), mx = dx * k, my = dy * k; W.dy += mx; W.dp += my; if (!D.blok) { W.yaw -= mx; W.pitch = klam(W.pitch - my, -1.45, 1.45); } };
  const lap = (el, e) => { e.preventDefault(); e.stopPropagation(); S.audio.resume(); try { el.setPointerCapture(e.pointerId); } catch { /* palec już puszczony */ } };
  // koniec dotyku; bez = przerwany (pauza, wyjście z gry): puszcza wciśnięte, ale nie liczy się jako stuknięcie
  const pusc = (id, bez = false) => { const p = pal.get(id); if (!p) return; pal.delete(id); if (p.b) { p.b.el.classList.remove('on'); p.b.g?.(); } else if (id === gId) { gId = null; dom(); } else if (p.mach) { if (!p.poszlo && !bez) o.machnij(0, 0); o.puscMach(); } };
  const ruch = (e) => {
    const p = pal.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (e.pointerId === gId) { const R = jedn() * 15, vx = (e.clientX - gx) / R, vy = (e.clientY - gy) / R, l = Math.hypot(vx, vy), m = Math.min(1, l), q = l > 0.14 ? (m - 0.14) / 0.86 / l : 0; D.x = vx * q; D.z = vy * q; D.bieg = l > 1.3 && vy < -0.6; gal.classList.toggle('bieg', D.bieg); kul.style.transform = `translate(${vx / Math.max(1, l) * R * 0.8}px, ${vy / Math.max(1, l) * R * 0.8}px)`; return; }
    p.x = e.clientX; p.y = e.clientY; if (p.b && !p.b.patrz) return;
    if (p.mach) { p.sx += dx; p.sy += dy; const l = Math.hypot(p.sx, p.sy); if (!p.poszlo) { if (l > jedn() * 4) { p.poszlo = true; o.machnij(p.sx / l, p.sy / l); } return; } }
    patrz(dx, dy);
  };
  w.addEventListener('pointerdown', (e) => {
    lap(w, e); if (o.koniec()) { o.jeszczeRaz(); return; }
    if (e.clientX < innerWidth * 0.42) { if (gId !== null) return; gId = e.pointerId; gx = e.clientX; gy = e.clientY; gal.style.left = gx + 'px'; gal.style.top = gy + 'px'; gal.classList.add('on'); pal.set(e.pointerId, { x: gx, y: gy }); return; }
    pal.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: 0, sy: 0, mach: D.blok && !!o.machnij, poszlo: false });
  });
  w.addEventListener('pointermove', ruch); for (const n of ['pointerup', 'pointercancel']) w.addEventListener(n, (e) => pusc(e.pointerId, n !== 'pointerup'));
  // bez tego przeglądarka dokłada po dotknięciu udawane kliknięcia myszą, przybliża stronę i pokazuje menu kontekstowe
  w.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); w.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const b of [...o.przyciski, { id: 'menu', znak: '☰', txt: '', x: 9, y: null, r: 13, d: () => S.pokazMenu(true) }]) {
    const el = b.el = document.createElement('div'), z = document.createElement('b'), t = document.createElement('span'); el.className = 'gz' + (b.r > 22 ? ' duzy' : ''); el.id = 'gz-' + b.id; z.textContent = b.znak; t.textContent = b.txt; el.append(z, t); b.z = z; b.t = t; b.w = true; b.s = false; b.o = b.znak + b.txt;
    el.style.cssText = `width:calc(var(--u) * ${b.r});height:calc(var(--u) * ${b.r});right:calc(var(--u) * ${b.x - b.r / 2} + env(safe-area-inset-right));${b.y === null ? 'top:8px' : `bottom:calc(var(--u) * ${b.y - b.r / 2})`}`; w.append(el); G.push(b);
    el.addEventListener('pointerdown', (e) => { lap(el, e); if (o.koniec() && b.id !== 'menu') { o.jeszczeRaz(); return; } pal.set(e.pointerId, { x: e.clientX, y: e.clientY, b }); el.classList.add('on'); b.d(); });
    el.addEventListener('pointermove', (e) => { e.stopPropagation(); ruch(e); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => { e.stopPropagation(); pusc(e.pointerId, n !== 'pointerup'); });
  }
  const wszystko = () => { for (const id of [...pal.keys()]) pusc(id, true); };
  const pauza = () => { wszystko(); if (S.graTrwa?.() && !S.pauza) S.pokazMenu(true); };
  // ---------- pełny ekran, obrót, wygaszanie ----------
  D.pelny = async () => {
    document.body.classList.add('dotyk-start'); pionT = 0; try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* bez pełnego ekranu też działa */ }
    try { await screen.orientation?.lock?.('landscape'); } catch { /* telefon obraca się sam */ } try { D.czuwa = await navigator.wakeLock?.request('screen'); } catch { /* ekran może zgasnąć */ }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pauza(); S.audio.ctx?.suspend?.()?.catch?.(() => {}); } else S.audio.resume(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) pauza(); });
  // ---------- rozdzielczość: zaczyna ostrożnie i schodzi, gdy telefon nie nadąża ----------
  let pr = Math.min(devicePixelRatio, 1.5), n = 0, sum = 0, ost = 0, przerwa = 3, nr = 0, pionT = 0, byla = false; S.renderer.setPixelRatio(pr);
  D.klatka = () => {
    const t = performance.now(), d = (t - ost) / 1000; ost = t; const gra = !S.xr && !S.pauza && o.gra(); if (gra !== byla) { byla = gra; document.body.classList.toggle('dotyk-gra', gra); if (!gra) wszystko(); }
    if (!gra) { przerwa = 2; n = sum = 0; return; }
    if (innerHeight > innerWidth) { pionT += Math.min(d, 0.1); if (pionT > 2.5) { pionT = 0; pauza(); return; } } else pionT = 0;
    if (++nr % 5 === 0) for (const b of G) { const v = b.wid ? !!b.wid() : true, s = !!b.swieci?.(); if (v !== b.w) { b.w = v; b.el.style.display = v ? '' : 'none'; } if (s !== b.s) { b.s = s; b.el.classList.toggle('swieci', s); } if (b.opis) { const q = b.opis(), k = q[0] + q[1]; if (k !== b.o) { b.o = k; b.z.textContent = q[0]; b.t.textContent = q[1]; } } }
    if (d > 0.5) { przerwa = 2; n = sum = 0; return; } if (przerwa > 0) { przerwa -= d; return; }
    n++; sum += d; if (sum < 2) return; const sr = sum / n; n = sum = 0; if (sr > 0.023 && pr > 0.6) { pr = Math.max(0.6, pr * (sr > 0.036 ? 0.75 : 0.88)); S.renderer.setPixelRatio(pr); przerwa = 1; }
  };
  D.pr = () => pr; return D;
}
