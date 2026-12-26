import { CanvasPanel } from '../hud.js';
import { DISASTERS } from './lista.js';
import { MOCE } from './czlowiek.js';

export class DisasterHud extends CanvasPanel {
  constructor() { super(640, 470, 0.17); }
  draw(s) {
    const key = JSON.stringify(s);
    if (key === this.last) return;
    this.last = key;
    const c = this.ctx, W = this.canvas.width;
    this.background('rgba(255,170,90,0.7)');
    c.textAlign = 'left';
    c.fillStyle = '#ffe2c4'; c.font = 'bold 40px system-ui, sans-serif';
    c.fillText('KATASTROFY', 30, 58);
    c.textAlign = 'right'; c.font = 'bold 30px system-ui, sans-serif';
    c.fillStyle = s.paused ? '#ff8a7a' : '#cfe8ff';
    c.fillText(s.paused ? '❚❚ PAUZA' : `${s.speed}×`, W - 30, 56);
    c.textAlign = 'left';
    c.font = '28px system-ui, sans-serif'; c.fillStyle = '#d8e6da';
    c.fillText(`Mieszkańcy: ${s.alive} / ${s.total}   ·   Ofiary: ${s.dead}`, 30, 104);
    c.fillText(`Budynki: ${s.buildings}  ·  Pojazdy: ${s.cars}  ·  Drzewa: ${s.trees}`, 30, 142);
    if (s.czl) { this.mieszkaniec(s, c, W); this.tex.needsUpdate = true; return; }
    c.font = 'bold 28px system-ui, sans-serif';
    c.fillStyle = '#ffd08a';
    c.fillText(s.armed ? `▶ ${s.armed}${s.armedTarget ? ' — celuj i spust' : ''}` : 'B: wybierz katastrofę', 30, 192);
    c.font = '26px system-ui, sans-serif'; c.fillStyle = '#b8c8bc';
    c.fillText(s.active.length ? `Trwa: ${s.active.join(', ')}` : 'Spokojny dzień w miasteczku', 30, 236);
    c.font = 'bold 27px system-ui, sans-serif'; c.fillStyle = s.msgColor || '#ffe9a0';
    if (s.msg) c.fillText(s.msg, 30, 292);
    c.font = '22px system-ui, sans-serif'; c.fillStyle = '#8fa494';
    c.fillText('Spust: uruchom · B: menu · A: pauza', 30, 362);
    c.fillText('Prawa gałka ↑↓: tempo czasu · Y: odbuduj świat', 30, 394);
    c.fillText('Grip: chwyć makietę (oburącz: skala) · X: przed siebie', 30, 426);
    this.tex.needsUpdate = true;
  }
  // wybór i życie mieszkańca
  mieszkaniec(s, c, W) {
    const z = s.czl, n = (t, y, f, k) => { c.font = `${f}px system-ui, sans-serif`; c.fillStyle = k; c.fillText(t, 30, y, W - 60); };
    if (!z.gra || z.krok !== 'gra') {
      n(z.krok === 'wybor' ? '1. Wybierz katastrofę w menu' : z.krok === 'cel' ? '2. Wskaż, gdzie ma uderzyć' : '3. Wskaż, gdzie chcesz stać', 194, 'bold 30', '#ffd08a'); if (z.nazwa && z.krok !== 'wybor') n(z.nazwa, 238, 'bold 28', '#ffe2c4');
      if (s.msg) n(s.msg, 292, 'bold 27', s.msgColor || '#ffe9a0'); n('Nic się nie zacznie, dopóki sam nie uruchomisz', 362, '22', '#8fa494'); n('Spust: wybierz miejsce', 394, '22', '#8fa494'); n('Lewy Y: cofnij (na komputerze: Esc)', 426, '22', '#8fa494'); return;
    }
    n(z.nazwa, 194, 'bold 30', '#ffd08a'); n(z.stan === 'swept' ? 'Porwała Cię woda — płyń do brzegu!' : z.faza === 'spokoj' ? 'Czeka na Twój znak' : z.faza === 'trwa' ? `Trwa już ${z.czas} s — ratuj się!` : z.faza === 'ocalony' ? 'PRZEŻYŁEŚ!' : 'Tym razem się nie udało', 238, '27', z.stan === 'swept' ? '#7fd0ff' : '#e8efe9');
    if (s.msg) n(s.msg, 292, 'bold 27', s.msgColor || '#ffe9a0'); else if (z.wieczny) n('Nieśmiertelność włączona', 292, '25', '#9fe8b0');
    if (!z.xr) { n(z.faza === 'spokoj' ? 'Enter: uruchom katastrofę · O: menu' : 'Enter: jeszcze raz (po wszystkim) · O: menu', 362, '22', '#8fa494'); n('WSAD: idź (Shift: bieg) · przeciągnij: rozejrzyj się', 394, '22', '#8fa494'); n('I: nieśmiertelność · Esc: wróć do makiety', 426, '22', '#8fa494'); return; }
    n(z.faza === 'spokoj' ? 'A: uruchom katastrofę · B: menu' : 'A: jeszcze raz (po wszystkim) · B: menu', 362, '22', '#8fa494'); n('Lewa gałka: idź (wciśnij: bieg) · prawa: obrót', 394, '22', '#8fa494'); n('X: nieśmiertelność · Y: wróć do makiety', 426, '22', '#8fa494');
  }
}

export class DisasterMenu extends CanvasPanel {
  constructor() { super(720, 1240, 0.21); this.buttons = []; this.hover = -1; this.mesh.visible = false; }
  hit(px, py) { return this.buttons.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h); }
  draw(o) {
    const key = JSON.stringify([o, this.hover]);
    if (key === this.last) return;
    this.last = key;
    const c = this.ctx;
    this.background('#e08a3c');
    this.buttons = [];
    c.textAlign = 'left';
    c.fillStyle = '#ffe2c4'; c.font = 'bold 44px system-ui, sans-serif';
    const z = o.czl; c.fillText(z?.krok === 'gra' ? 'JESTEŚ MIESZKAŃCEM' : z ? 'CO MA SIĘ WYDARZYĆ?' : 'WYBIERZ KATASTROFĘ', 34, 64, 650);
    const btn = (x, y, w, h, label, act, accent, sub) => {
      const i = this.buttons.length;
      this.buttons.push({ x, y, w, h, act });
      c.fillStyle = this.hover === i ? '#ffc27a' : (accent || '#33403a');
      this.roundRect(x, y, w, h, 14); c.fill();
      c.fillStyle = this.hover === i ? '#2a1606' : '#f2f2ee';
      c.textAlign = 'center';
      c.font = `bold ${sub ? 30 : 28}px system-ui, sans-serif`;
      c.fillText(label, x + w / 2, y + (sub ? 36 : h / 2 + 10), w - 12);
      if (sub) { c.font = '20px system-ui, sans-serif'; c.fillStyle = this.hover === i ? '#4a2a10' : '#b9c4bc'; c.fillText(sub, x + w / 2, y + 64); }
      c.textAlign = 'left';
    };
    if (z?.krok === 'gra') {
      let y = 100; const sz = (l, a, k, sub) => { btn(34, y, 652, 92, l, a, k, sub); y += 108; };
      c.font = '30px system-ui, sans-serif'; c.fillStyle = '#ffd08a'; c.fillText({ trwa: 'Katastrofa już trwa — ratuj się!', spokoj: 'Nic się jeszcze nie dzieje', ocalony: 'PRZEŻYŁEŚ!' }[z.faza] || 'Tym razem się nie udało', 34, y + 34, 652); y += 62;      // układ przycisków zawsze ten sam
      if (z.faza === 'trwa') sz('Zacznij od nowa', 'reset', '#7a3a1a', z.nazwa); else sz(z.faza === 'spokoj' ? '▶ Uruchom katastrofę' : '▶ Jeszcze raz', 'cz:start', '#b8432c', z.nazwa);
      sz('Zmień katastrofę', 'cz:zmien', '#5a3826', 'postać zostaje w tym samym miejscu'); sz(z.wieczny ? 'Nieśmiertelność: TAK' : 'Nieśmiertelność: NIE', 'cz:wieczny', z.wieczny ? '#1f6a48' : '#33403a', 'nic Ci się nie stanie');
      c.fillStyle = '#d8e6da'; c.font = '30px system-ui, sans-serif'; c.fillText('Tempo czasu', 34, y + 40); btn(250, y, 70, 58, '−', 'speed-'); c.fillStyle = '#fff'; c.font = 'bold 32px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(`${o.speed}×`, 375, y + 41); c.textAlign = 'left'; btn(430, y, 70, 58, '+', 'speed+'); btn(520, y, 166, 58, o.paused ? 'Wznów' : 'Pauza', 'pause'); y += 82;
      sz('Wróć do makiety', 'cz:wyjdz', '#2a4a4a', 'widok z góry na cały świat'); btn(34, y, 316, 66, '☰ Menu główne', 'menu', '#5a2a4a'); btn(370, y, 316, 66, 'Zamknij', 'close'); y += 110;
      c.font = '22px system-ui, sans-serif'; c.fillStyle = '#9fb0a4'; ['Lewa gałka — chodzenie, wciśnięta — bieg. Prawa — obrót.', 'Uciekaj na wzgórza przed wodą, z dala od domów przy wstrząsach.', 'Na komputerze: WSAD, Shift — bieg, przeciąganie — rozglądanie.'].forEach((l, i) => c.fillText(l, 34, y + i * 31, 652)); this.tex.needsUpdate = true; return;
    }
    let y = 92;
    DISASTERS.forEach((d, k) => {
      if (d.grupa) return;
      const x = 34 + (k % 2) * 336, yy = y + Math.floor(k / 2) * 92;
      btn(x, yy, 316, 80, `${d.target ? '🎯 ' : ''}${d.name}`, 'd:' + k, o.armed === k ? '#7a3a1a' : '#33403a', d.hint);
    });
    y += 4 * 92;
    const kP = DISASTERS.findIndex((d) => d.grupa === 'potwor');
    btn(34, y, 652, 80, `🎯 ${DISASTERS[kP].name}`, 'd:' + kP, o.armed === kP ? '#7a3a1a' : '#1f5a40', DISASTERS[kP].hint);
    y += 98;
    c.fillStyle = '#ffd08a'; c.font = 'bold 27px system-ui, sans-serif'; c.fillText('🎯 Meteoryt — wybierz wielkość', 34, y + 20);
    y += 34; let mx = 34;
    DISASTERS.forEach((d, k) => { if (d.grupa === 'meteor') { btn(mx, y, 124, 62, d.krotko, 'd:' + k, o.armed === k ? '#7a3a1a' : '#5a3826'); mx += 132; } });
    y += 80;
    if (z) {
      y += 14; c.fillStyle = '#ffd08a'; c.font = 'bold 27px system-ui, sans-serif'; c.fillText('Siła: powódź, wstrząsy, tsunami, bomba', 34, y + 20, 652); y += 38; MOCE.forEach(([n, v], i) => btn(34 + i * 222, y, 208, 62, n, 'moc:' + v, z.moc === v ? '#1f6a48' : '#33403a')); y += 84;
      btn(34, y, 652, 66, z.wieczny ? 'Nieśmiertelność: TAK' : 'Nieśmiertelność: NIE', 'cz:wieczny', z.wieczny ? '#1f6a48' : '#33403a'); y += 82; btn(34, y, 316, 66, '☰ Menu główne', 'menu', '#5a2a4a'); btn(370, y, 316, 66, 'Wstecz', 'close'); y += 106;
      c.font = '24px system-ui, sans-serif'; c.fillStyle = '#9fb0a4'; ['Najpierw siła, potem katastrofa — nic się jeszcze nie zacznie.', 'Potem wskażesz, gdzie uderzy i gdzie chcesz stać.', 'Uruchomisz ją dopiero, stojąc tam jako człowiek.'].forEach((l, i) => c.fillText(l, 34, y + i * 34, 652)); this.tex.needsUpdate = true; return;
    }
    btn(34, y, 652, 70, '🧍 Zostań mieszkańcem', 'czlowiek', '#1f6a48'); y += 84;
    c.fillStyle = '#d8e6da'; c.font = '30px system-ui, sans-serif';
    c.fillText('Tempo czasu', 34, y + 40);
    btn(250, y, 70, 58, '−', 'speed-');
    c.fillStyle = '#fff'; c.font = 'bold 32px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(`${o.speed}×`, 375, y + 41); c.textAlign = 'left';
    btn(430, y, 70, 58, '+', 'speed+');
    btn(520, y, 166, 58, o.paused ? 'Wznów' : 'Pauza', 'pause');
    y += 82;
    btn(34, y, 316, 66, 'Odbuduj świat', 'reset', '#5a3a2a');
    btn(370, y, 316, 66, 'Przed siebie', 'place');
    y += 80;
    btn(34, y, 652, 58, o.modele, 'modele', '#2a4a4a');
    y += 72;
    btn(34, y, 316, 66, '☰ Menu główne', 'menu', '#5a2a4a'); btn(370, y, 316, 66, 'Zamknij', 'close');
    y += 100;
    c.font = '22px system-ui, sans-serif'; c.fillStyle = '#9fb0a4';
    [
      '🎯 — wybierz, potem wskaż miejsce promieniem i naciśnij spust',
      'Pozostałe startują od razu. Katastrofy mogą się nakładać:',
      'silne trzęsienie przy tamie ją urwie, pod morzem — tsunami.',
      'A — pauza · prawa gałka ↑↓ — tempo · Y — odbuduj świat',
    ].forEach((l, i) => c.fillText(l, 34, y + i * 31));
    this.tex.needsUpdate = true;
  }
}
