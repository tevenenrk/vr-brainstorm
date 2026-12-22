// Język całej aplikacji: polski (źródłowy) albo angielski.
// Zwykły skrypt w <head>, ładowany przed modułami. Kod gier pisze po polsku i nic o tłumaczeniu nie wie:
// przy angielskim podmieniamy tekst dopiero w chwili wyświetlania — na stronie i przy rysowaniu na canvasie (menu VR, napisy).
// Słownik: src/jezyk-en.js (window.JEZYK_EN), "${}" oznacza wstawioną wartość. Dopisując tekst w grze, dopisz go tam.
(() => {
  const KLUCZ = 'jezyk';
  const q = new URLSearchParams(location.search).get('lang');
  let zapisany = null; try { zapisany = localStorage.getItem(KLUCZ); } catch { /* brak pamięci przeglądarki */ }
  const dobry = (x) => (x === 'pl' || x === 'en' ? x : null);
  const wybrany = dobry(q) || dobry(zapisany), jezyk = wybrany || 'pl';
  if (dobry(q)) try { localStorage.setItem(KLUCZ, q); } catch { /* nic */ }
  document.documentElement.lang = jezyk;

  // ---------- tłumaczenie jednego napisu ----------
  const EN = window.JEZYK_EN || {}, LIT = /\p{L}/u;
  const proste = new Map(), male = new Map(), wzory = [], przod = [], tyl = [], tylWz = [];
  const esc = (s) => s.replace(/[.*+?^$()[\]{}|\\/]/g, '\\$&');
  if (jezyk === 'en') {
    for (const pl in EN) {
      const en = EN[pl];
      if (pl.includes('${}')) {
        const cz = pl.trim().split('${}'), lit = cz.join('');
        if (!LIT.test(lit)) continue;
        // dwie wartości rozdzielone spacją i jednostka („${} ${} m”): druga to liczba, pierwsza może mieć kilka słów
        const re = cz.map((x, i) => (i ? (cz[i - 1] === ' ' && /^ c?m\b/.test(x) ? '([^\\p{L}]*?)' : '([\\s\\S]*?)') : '') + esc(x)).join('');
        const w = { a: cz[0], z: cz[cz.length - 1], n: lit.length, re: new RegExp('^' + re + '$', 'u'), en: en.trim().split('${}') };
        wzory.push(w);
        if (/^[\s,]/.test(pl)) tylWz.push({ ...w, re: new RegExp('^([\\s\\S]*?)' + (/^\s/.test(pl) ? '\\s+' : '') + re + '$', 'u'), en: ['', ...en.split('${}')] });
        continue;
      }
      proste.set(pl.trim(), en.trim()); male.set(pl.trim().toLowerCase(), en.trim());
      if (/\s$/.test(pl)) przod.push([pl, en]);
      if (/^[\s,]/.test(pl)) tyl.push([pl, en]);
    }
    const dl = (a, b) => b[0].length - a[0].length;
    wzory.sort((a, b) => b.n - a.n); przod.sort(dl); tyl.sort(dl);
  }
  const DZIEL = ['\n', ' · ', ' — ', ' + ', ': ', '  ', ', '];
  function licz(s, gl) {
    const r = s.trim(); if (!LIT.test(r)) return s;
    if (r !== s) { const i = s.indexOf(r); return s.slice(0, i) + licz2(r, gl, s) + s.slice(i + r.length); }
    return licz2(s, gl, s);
  }
  function licz2(s, gl, caly) {
    let e = proste.get(s); if (e !== undefined) return e;
    e = male.get(s.toLowerCase()); // ten sam wyraz inną wielkością liter
    if (e !== undefined) return s === s.toUpperCase() ? e.toUpperCase() : s === s.toLowerCase() ? e.toLowerCase() : e;
    for (const w of wzory) {
      if (!s.startsWith(w.a) || !s.endsWith(w.z)) continue;
      const m = w.re.exec(s); if (!m) continue;
      let o = w.en[0]; for (let i = 1; i < w.en.length; i++) o += (gl < 6 ? licz(m[i] ?? '', gl + 1) : m[i] ?? '') + w.en[i];
      return o;
    }
    if (gl >= 6) return s;
    for (const [p, en] of przod) if (s.startsWith(p)) return en + licz(s.slice(p.length), gl + 1);
    for (const [k, en] of tyl) if (s.endsWith(k) && s.length > k.length) return licz(s.slice(0, -k.length), gl + 1) + en;
    for (const w of tylWz) { const m = s.endsWith(w.z) && w.re.exec(s); if (m) return w.en.reduce((o, x, i) => o + licz(m[i] ?? '', gl + 1) + x); }
    for (const d of DZIEL) if (s.includes(d)) return s.split(d).map((x) => licz(x, gl + 1)).join(d);
    const naw = /^([\s\S]*\s\()([^()]*)(\)[^()]*)$/.exec(s); if (naw) return licz(naw[1].slice(0, -1), gl + 1) + '(' + licz(naw[2], gl + 1) + ')' + licz(naw[3].slice(1), gl + 1);
    const ozd = /^([^\p{L}]*)([\s\S]*?)([^\p{L}]*)$/u.exec(s); // znaki wokół napisu: „▶ …”, „+ …”
    if (ozd[2] && ozd[2] !== s) return ozd[1] + licz(ozd[2], gl + 1) + ozd[3];
    window.__brakTlum?.add(caly);
    return s;
  }
  const pamiec = new Map();
  function t(s) {
    if (jezyk === 'pl' || s === null || s === undefined) return s;
    s = String(s); let o = pamiec.get(s);
    if (o === undefined) { if (pamiec.size > 3000) pamiec.clear(); o = licz(s, 0); pamiec.set(s, o); }
    return o;
  }

  // ---------- wybór języka ----------
  function ustaw(j) {
    let ok = false; try { localStorage.setItem(KLUCZ, j); ok = localStorage.getItem(KLUCZ) === j; } catch { /* bez pamięci: przez adres */ }
    const u = new URL(location.href); u.searchParams.delete('lang'); if (!ok) u.searchParams.set('lang', j);
    if (j === jezyk) { document.getElementById('jezyk-start')?.remove(); return; }
    if (u.href === location.href) location.reload(); else location.replace(u.href);
  }
  const guzik = (tekst, j) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.jezyk = j; b.lang = j; b.textContent = tekst; b.onclick = () => ustaw(j); return b; };
  function budujWybor() {
    const st = document.createElement('style');
    st.textContent = `#jezyk-start { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; background: rgba(8, 12, 16, 0.94); }
#jezyk-start > div { text-align: center; padding: 24px; color: #eef4f0; font: 600 22px/1.4 system-ui, sans-serif; }
#jezyk-start .wyb { display: flex; gap: 20px; justify-content: center; flex-wrap: wrap; margin: 26px 0 18px; }
#jezyk-start button { font: 700 30px system-ui, sans-serif; min-width: 240px; padding: 28px 30px; border: 0; border-radius: 18px; background: #7dffb0; color: #10301c; cursor: pointer; }
#jezyk-start button + button { background: #cfe8ff; color: #102233; }
#jezyk-start button:hover, #jezyk-start button:focus-visible { outline: 4px solid #fff; }
#jezyk-start small { font: 400 15px/1.5 system-ui, sans-serif; color: #a9bab0; }
#jezyk-maly { float: right; display: flex; gap: 4px; margin: 0 0 6px 10px; }
#jezyk-maly button { font: 600 14px system-ui, sans-serif; min-width: 44px; padding: 8px 10px; border: 0; border-radius: 8px; background: rgba(255, 255, 255, 0.14); color: #dfe8e2; cursor: pointer; }
#jezyk-maly button[aria-pressed="true"] { background: #7dffb0; color: #10301c; cursor: default; }
body.in-xr #jezyk-start { display: none; }`;
    document.head.append(st);
    const panel = document.getElementById('panel');
    if (panel) {
      const d = document.createElement('div'); d.id = 'jezyk-maly';
      for (const [n, j, op] of [['PL', 'pl', 'Polski'], ['EN', 'en', 'English']]) { const b = guzik(n, j); b.title = op; b.setAttribute('aria-pressed', String(j === jezyk)); d.append(b); }
      panel.prepend(d);
    }
    if (!wybrany) {
      const d = document.createElement('div'); d.id = 'jezyk-start'; d.setAttribute('role', 'dialog');
      const w = document.createElement('div'), r = document.createElement('div'), m = document.createElement('small'); r.className = 'wyb';
      r.append(guzik('Polski', 'pl'), guzik('English', 'en'));
      m.innerHTML = 'Później zmienisz go przyciskiem PL / EN na każdej stronie.<br>You can change it later with the PL / EN button on every page.';
      w.append('Wybierz język · Choose your language', r, m); d.append(w); document.body.append(d); r.firstChild.focus();
    }
  }

  // ---------- podmiana przy wyświetlaniu (tylko angielski) ----------
  if (jezyk === 'en') {
    const miejsce = (c, x) => {
      const m = c.getTransform(); if (m.b || m.c || m.a <= 0) return 0;
      const px = m.e + m.a * x, w = c.canvas.width, al = c.textAlign, M = 14;
      return (al === 'center' ? 2 * Math.min(px, w - px) - M : al === 'right' || al === 'end' ? px - M : w - px - M) / m.a;
    };
    for (const K of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
      if (!K) continue;
      for (const f of ['fillText', 'strokeText', 'measureText']) {
        const org = K.prototype[f];
        K.prototype[f] = function (s, x, y, mw) {
          const o = this.bezTlumaczenia ? s : t(s); // napisy użytkownika: ctx.bezTlumaczenia = true
          if (f === 'measureText') return org.call(this, o);
          if (mw === undefined && o !== s && o.length > 12) mw = miejsce(this, x); // angielski bywa dłuższy: zwęź zamiast uciąć na krawędzi
          return mw > 0 ? org.call(this, o, x, y, mw) : org.call(this, o, x, y);
        };
      }
    }
    for (const f of ['alert', 'confirm', 'prompt']) { const org = window[f]; window[f] = (s, d) => (f === 'prompt' ? org.call(window, t(s), t(d)) : org.call(window, t(s))); }
    const ost = new WeakMap(), ATR = ['title', 'placeholder', 'alt', 'aria-label'];
    const tekst = (n) => {
      const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest('#jezyk-start, #jezyk-maly')) return;
      const v = n.nodeValue; if (ost.get(n) === v || !LIT.test(v)) return;
      const r = v.replace(/\s+/g, ' ').trim(), o = t(r); // w HTML łamanie wierszy nie ma znaczenia
      if (o !== r) n.nodeValue = v.slice(0, v.length - v.trimStart().length) + o + v.slice(v.trimEnd().length);
      ost.set(n, n.nodeValue);
    };
    const atr = (el) => { for (const a of ATR) { const v = el.getAttribute?.(a); if (!v) continue; const z = '__' + a; if (el[z] === v) continue; const o = t(v); el[z] = o; if (o !== v) el.setAttribute(a, o); } };
    const chodz = (n) => {
      if (n.nodeType === 3) { tekst(n); return; }
      if (n.nodeType !== 1) return;
      atr(n); const w = document.createTreeWalker(n, 5); for (let x = w.nextNode(); x; x = w.nextNode()) if (x.nodeType === 3) tekst(x); else atr(x);
    };
    new MutationObserver((l) => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach(chodz); else if (m.type === 'characterData') tekst(m.target); else atr(m.target); })
      .observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATR });
    chodz(document.documentElement);
  }
  window.Jezyk = { jezyk, t, ustaw };
  if (document.body) budujWybor(); else document.addEventListener('DOMContentLoaded', budujWybor);
})();
