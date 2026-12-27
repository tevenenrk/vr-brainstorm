import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uszum } from '../reaper/szum.js';

// Wygląd ścian: atlas 4 × 8 kafli (kolumny: cały / uszkodzony, dwa zestawy po 8), odbicia nieba w szybach, spadziste dachy i balkony.
// Kafle: 0 cegła, 1 beton, 2 szkło, 3 dach, 4 sanatorium, 5 apartamenty, 6 tynk kamienicy, 7 cegła latarni,
//        8 parter sklepowy, 9 parter kamienicy, 10 blacha magazynu, 11 brama magazynu, 12 dach żwirowy, 13 płyty molo, 14 parking, 15 parter sanatorium
const T = 256;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// kol: atlas Kołobrzegu, 10 × 8 kafli (40 rodzajów): więcej fasad, parterów i dachów (kafle 16–39 opisane niżej)
export function atlasFasad(kol = false) {
  const cv = document.createElement('canvas'); cv.width = T * (kol ? 10 : 4); cv.height = T * 8;
  const c = cv.getContext('2d'), R = mulberry32(3);
  let x0 = 0, y0 = 0, dmg = false;
  const F = (kol, x, y, w, h) => { c.fillStyle = kol; c.fillRect(x0 + x, y0 + y, w, h); };
  const noise = (n, cols, s = 3) => { for (let k = 0; k < n; k++) F(cols[(R() * cols.length) | 0], R() * (T - s), R() * (T - s), s * (0.5 + R()), s * (0.5 + R())); };
  const crack = (n, w = 3) => { c.strokeStyle = 'rgba(20,16,12,0.8)'; for (let k = 0; k < n; k++) { let x = R() * T, y = R() * T; c.lineWidth = w * (0.4 + R()); c.beginPath(); c.moveTo(x0 + x, y0 + y); for (let s = 0; s < 7; s++) { x += (R() - 0.5) * 60; y += (R() - 0.3) * 50; c.lineTo(x0 + Math.min(T, Math.max(0, x)), y0 + Math.min(T, Math.max(0, y))); } c.stroke(); } };
  // odpryśnięty tynk: widać cegły albo pręty
  const ubytek = (n, pod) => { for (let k = 0; k < n; k++) { const x = R() * T, y = R() * T, r = 14 + R() * 30; c.fillStyle = pod; c.beginPath(); for (let a = 0; a < 9; a++) { const q = r * (0.6 + R() * 0.6), t = a / 9 * 6.283; c.lineTo(x0 + Math.min(T, Math.max(0, x + Math.cos(t) * q)), y0 + Math.min(T, Math.max(0, y + Math.sin(t) * q))); } c.fill(); } };
  const zacieki = (n, a = 0.1) => { for (let k = 0; k < n; k++) { const x = R() * T, w = 3 + R() * 14, h = 60 + R() * 190, g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, `rgba(50,44,36,${a})`); g.addColorStop(1, 'rgba(50,44,36,0)'); c.fillStyle = g; c.fillRect(x0 + x, y0, Math.min(w, T - x), h); } };
  // okno: rama, niebo w szybie, firanka albo ciemne wnętrze; stłuczone gdy uszkodzony kafel
  const okno = (x, y, w, h, { rama = '#eeeae0', r = 5, dz = 2, fir = R() < 0.6 } = {}) => {
    F('rgba(0,0,0,0.28)', x - r + 3, y - r + 4, w + 2 * r, h + 2 * r); F(rama, x - r, y - r, w + 2 * r, h + 2 * r);
    if (dmg) { F('#0c0d10', x, y, w, h); c.fillStyle = 'rgba(140,172,196,0.6)'; for (let k = 0; k < 4; k++) { const sx = x0 + x + R() * w, gora = R() < 0.5; c.beginPath(); c.moveTo(sx, y0 + (gora ? y : y + h)); c.lineTo(Math.min(x0 + x + w, sx + R() * w * 0.4), y0 + y + h * (0.3 + R() * 0.4)); c.lineTo(Math.max(x0 + x, sx - R() * w * 0.3), y0 + (gora ? y : y + h)); c.fill(); } }
    else {
      const g = c.createLinearGradient(0, y0 + y, 0, y0 + y + h); g.addColorStop(0, '#5d7f9e'); g.addColorStop(0.55, '#2e4256'); g.addColorStop(1, '#1e2c3a'); c.fillStyle = g; c.fillRect(x0 + x, y0 + y, w, h);
      if (fir) { F('rgba(214,214,206,0.5)', x, y, w * 0.24, h); F('rgba(214,214,206,0.5)', x + w * 0.76, y, w * 0.24, h); }
    }
    for (let k = 1; k < dz; k++) F(rama, x + w * k / dz - 2, y, 4, h);
    F('rgba(0,0,0,0.35)', x, y, w, 4); F('#b8b4a8', x - r - 2, y + h + r, w + 2 * r + 4, 5);
  };
  const cegly = (kol, fuga, w = 24, h = 12) => { F(fuga, 0, 0, T, T); for (let y = 0; y < T; y += h) for (let x = (y / h) % 2 ? -w / 2 : 0; x < T; x += w) { const a = Math.max(0, x + 1), b = Math.min(T, x + w - 1); F(kol[(R() * kol.length) | 0], a, y + 1, b - a, h - 2); } };
  const RYS = [
    () => { cegly(['#94553e', '#7e4634', '#9a5c44', '#87493a'], '#6d4236'); zacieki(5); okno(40, 62, 68, 112); okno(148, 62, 68, 112); F('#c8b8a0', 0, 238, T, 8); F('#6a3a2a', 0, 246, T, 10); if (dmg) { crack(7); noise(120, ['#3a2a20', '#5a4a3a'], 5); } },
    () => { F('#a8a69e', 0, 0, T, T); noise(500, ['#a09e95', '#b0aea6'], 3); zacieki(8, 0.13); F('#8c8a82', 126, 0, 3, T); okno(14, 66, 100, 104, { rama: '#d8d6ce', dz: 2 }); okno(142, 66, 100, 104, { rama: '#d8d6ce', dz: 2 }); F('#8a8880', 0, 238, T, 18); F('rgba(0,0,0,0.25)', 0, 0, T, 5); if (dmg) { ubytek(3, '#6e6a62'); crack(6); noise(100, ['#4a4844', '#6a6862'], 6); } },
    () => {
      if (dmg) { F('#101216', 0, 0, T, T); for (let k = 0; k < 12; k++) { c.fillStyle = `rgba(${110 + R() * 50},${145 + R() * 50},${175 + R() * 50},0.6)`; const sx = R() * T, sy = R() * T, pt = () => [x0 + Math.min(T, Math.max(0, sx + (R() - 0.5) * 110)), y0 + Math.min(T, Math.max(0, sy + (R() - 0.5) * 110))]; c.beginPath(); c.moveTo(...pt()); c.lineTo(...pt()); c.lineTo(...pt()); c.fill(); } }
      else for (let k = 0; k < 4; k++) { const g = c.createLinearGradient(0, y0, 0, y0 + T), j = R() * 22 | 0; g.addColorStop(0, `rgb(${88 + j},${126 + j},${158 + j})`); g.addColorStop(0.5, `rgb(${40 + j},${66 + j},${92 + j})`); g.addColorStop(1, `rgb(${58 + j},${90 + j},${118 + j})`); c.fillStyle = g; c.fillRect(x0 + k * 64, y0, 64, T); if (R() < 0.5) F('rgba(230,226,210,0.22)', k * 64, 20, 64, 40 + R() * 90); }
      for (let x = 0; x <= T; x += 64) F('#2a3036', Math.max(0, x - 3), 0, 6, T); F('#2a3036', 0, T - 20, T, 20); F('#3a4148', 0, T - 20, T, 4); F('#2a3036', 0, 0, T, 5);
    },
    () => { F('#6a6862', 0, 0, T, T); noise(900, ['#5e5c56', '#76746e', '#5a5852'], 2); for (let k = 0; k < 4; k++) F('rgba(40,40,38,0.35)', 0, 32 + k * 64, T, 2); if (dmg) { crack(8, 4); noise(160, ['#2a2826', '#3a3834'], 7); } },
    // sanatorium: białe pasy, loggie z cofniętymi oknami, błękitne balustrady
    () => { F('#e6e3da', 0, 0, T, T); noise(300, ['#dedbd0', '#ece9e2'], 3); zacieki(7, 0.12); F('#54606a', 14, 30, T - 28, 200); F('rgba(0,0,0,0.35)', 14, 30, T - 28, 16); okno(24, 52, 98, 170, { rama: '#f2f0ea', dz: 2 }); okno(134, 52, 98, 170, { rama: '#f2f0ea', dz: 2 }); F('#d4d1c8', 0, 236, T, 20); F('rgba(0,0,0,0.18)', 0, 232, T, 4); F('#cfccc2', 124, 0, 8, T); if (dmg) { ubytek(4, '#8f8b82'); crack(6); noise(80, ['#5a5852'], 6); } },
    // apartamenty: jasny tynk, grafitowe przeszklenia od podłogi do sufitu, drewniany panel
    () => { F('#ece8de', 0, 0, T, T); noise(260, ['#e4e0d5', '#f1eee6'], 3); for (let x = 150; x < 206; x += 9) F(['#9a7350', '#8a6545', '#a67d58'][(R() * 3) | 0], x, 22, 8, 206); okno(16, 34, 126, 194, { rama: '#3a3e42', r: 6, dz: 3 }); okno(214, 60, 30, 110, { rama: '#3a3e42', r: 4, dz: 1 }); F('#c9c5ba', 0, 240, T, 16); F('rgba(0,0,0,0.2)', 0, 236, T, 4); if (dmg) { ubytek(4, '#a08a78'); crack(6); noise(80, ['#5a5048'], 6); } },
    // tynk kamienicy (kolor daje budynek): okna z opaskami i gzymsem
    () => { F('#e9e4d8', 0, 0, T, T); noise(420, ['#dfdacd', '#f0ece2'], 3); zacieki(6, 0.1); okno(36, 58, 66, 120, { rama: '#f6f3ea', r: 9 }); okno(154, 58, 66, 120, { rama: '#f6f3ea', r: 9 }); F('#f4f0e6', 24, 36, 90, 10); F('#f4f0e6', 142, 36, 90, 10); F('#d6d0c2', 0, 240, T, 7); F('#c4bdae', 0, 247, T, 9); if (dmg) { ubytek(6, '#8f4f3a'); crack(6); noise(90, ['#5a4a3a'], 5); } },
    // latarnia: czerwona cegła ze szczeliną okienną
    () => { cegly(['#a8492f', '#96402a', '#b25538', '#8c3a28', '#a04630'], '#7a5040', 21.33, 10.67); zacieki(6, 0.14); F('#6e2e20', 108, 70, 40, 104); okno(114, 78, 28, 88, { rama: '#e8e0d0', r: 4, dz: 1, fir: false }); F('#c86a4a', 0, 0, T, 6); if (dmg) { crack(8, 4); noise(150, ['#3a2018', '#5a3428'], 7); } },
    // parter sklepowy: witryna, markiza, szyld
    () => { F('#cfc9bc', 0, 0, T, T); noise(200, ['#c6c0b2', '#d8d2c6'], 3); okno(14, 84, 146, 158, { rama: '#2e3338', r: 6, dz: 3, fir: false }); okno(180, 84, 60, 166, { rama: '#4a3a2e', r: 6, dz: 1, fir: false }); F(['#2a5a78', '#8a3030'][(R() * 2) | 0], 8, 34, T - 16, 26); for (let k = 0; k < 9; k++) F('rgba(255,250,235,0.85)', 40 + k * 20, 42, 6 + R() * 10, 10); for (let x = 8; x < T - 8; x += 24) { F('#e8e2d4', x, 62, 12, 20); F('#b84a3a', x + 12, 62, 12, 20); } if (dmg) { ubytek(3, '#8f5a44'); crack(6); noise(90, ['#4a443c'], 6); } },
    () => { F('#d8d1c2', 0, 0, T, T); noise(300, ['#cec7b7', '#e2dccf'], 3); F('#a39a88', 0, 206, T, 50); noise(60, ['#948b7a'], 5); F('#5a4030', 154, 70, 66, 186); F('#6e5040', 162, 84, 24, 70); F('#6e5040', 190, 84, 24, 70); F('#b8c8d0', 162, 60, 52, 14); okno(34, 70, 72, 112, { rama: '#f6f3ea', r: 8 }); if (dmg) { ubytek(5, '#8f4f3a'); crack(6); noise(90, ['#5a4a3a'], 5); } },
    // blacha falista
    () => { for (let x = 0; x < T; x += 16) { F('#93a2aa', x, 0, 6, T); F('#7c8b94', x + 6, 0, 5, T); F('#a5b3ba', x + 11, 0, 5, T); } zacieki(12, 0.16); for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(130,74,44,0.25)'; c.fillRect(x0 + R() * 230, y0 + R() * 120, 6 + R() * 18, 40 + R() * 90); } F('#6c7a82', 0, 124, T, 5); if (dmg) { crack(8, 5); noise(80, ['#3a4046', '#6a4a38'], 8); } },
    () => { for (let x = 0; x < T; x += 16) { F('#93a2aa', x, 0, 6, T); F('#7c8b94', x + 6, 0, 5, T); F('#a5b3ba', x + 11, 0, 5, T); } F('#3f5a74', 34, 40, 188, 216); for (let y = 48; y < T; y += 18) F('#34506a', 34, y, 188, 4); F('#d8a030', 34, 246, 188, 10); zacieki(6, 0.2); if (dmg) { crack(8, 5); noise(80, ['#3a4046'], 8); } },
    // jasny dach żwirowy z kominkiem wentylacyjnym
    () => { F('#a9a59a', 0, 0, T, T); noise(1500, ['#9c988c', '#b8b4aa', '#918d82', '#c4c0b6'], 3); F('rgba(0,0,0,0.3)', 152, 60, 46, 46); F('#c8c6be', 144, 52, 44, 44); F('#6a6862', 152, 60, 28, 28); if (dmg) { crack(8, 4); noise(160, ['#4a4844', '#5a5852'], 7); } },
    () => { F('#b4b0a4', 0, 0, T, T); noise(700, ['#aaa69a', '#beb9ae'], 3); for (let k = 0; k < 4; k++) { F('#8c887c', 0, k * 64, T, 3); F('#8c887c', (k % 2) * 64 + 64, k * 64, 3, 64); } if (dmg) { crack(8, 4); noise(140, ['#5a564e', '#4a463e'], 7); } },
    // parking: ciemne wnętrze, niska balustrada
    () => { F('#1c1e20', 0, 0, T, T); F('#33363a', 0, 60, T, 60); F('#b03a2a', 30, 108, 60, 26); F('#c8ccd0', 140, 106, 70, 28); F('#a8a69e', 0, 0, T, 34); F('#b4b2aa', 0, 150, T, 106); noise(200, ['#a5a39b', '#bcbab2'], 3); F('#a8a69e', 0, 0, 16, T); F('#8a8880', 0, 236, T, 20); zacieki(6, 0.12); if (dmg) { crack(7, 4); noise(100, ['#5a5852'], 7); } },
    () => { F('#dcd8cd', 0, 0, T, T); okno(12, 40, 232, 204, { rama: '#e8e6de', r: 6, dz: 4, fir: false }); F('#4a7c94', 0, 0, T, 26); F('rgba(255,255,255,0.8)', 60, 8, 136, 9); if (dmg) { crack(6); noise(80, ['#5a5852'], 6); } },
  ];
  if (kol) dodatkoweKafle({ RYS, F, noise, crack, ubytek, zacieki, okno, cegly, R, c, x: () => x0, y: () => y0, dmg: () => dmg });
  RYS.forEach((f, i) => { for (let k = 0; k < 2; k++) { x0 = ((i >> 3) * 2 + k) * T; y0 = (i & 7) * T; dmg = k === 1; c.save(); c.beginPath(); c.rect(x0, y0, T, T); c.clip(); f(); c.restore(); } });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Kołobrzeg. Piętra: 16 apartamenty grafitowe, 17 klinkier, 18 loggie z drewnianymi żaluzjami, 24 kamienica z łukami, 25 mur pruski, 28 blok po ociepleniu, 19 ściana szczytowa.
// Partery: 8 restauracja z czerwoną markizą, 20 smażalnia, 21 pamiątki, 22 wejście do apartamentów, 23 mieszkalny, 29 wejście do bloku, 30 recepcja, 31 kawiarnia. Dachy: 12 żwir, 26 papa, 27 taras z desek.
// Katedra: 32 gładki mur, 33–35 wysokie okno (dół, środek, ostrołukowa góra), 36–38 para blend (dół, środek, góra), 39 mur z małymi otworami i gzymsem.
function dodatkoweKafle({ RYS, F, noise, crack, ubytek, zacieki, okno, cegly, R, c, x, y, dmg }) {
  const psuj = (pod = '#8f8b82') => { if (dmg()) { ubytek(4, pod); crack(6); noise(80, ['#5a5852', '#4a443c'], 6); } };
  const napis = (t, px, kol, X = 128, Y = 47) => { c.save(); c.fillStyle = kol; c.font = `bold ${px}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x() + X, y() + Y, 226); c.restore(); };
  const tynk = (a, b, d) => { F(a, 0, 0, T, T); noise(320, [b, d], 3); }, gzyms = (k = '#c9c5ba') => { F(k, 0, 242, T, 14); F('rgba(0,0,0,0.2)', 0, 238, T, 4); };
  const witryna = (tlo, a, b, rama, drzwiZ, szyld, tekst, kolT, px) => { tynk(tlo, a, b); if (drzwiZ) { okno(76, 84, 166, 150, { rama, r: 6, dz: 3, fir: false }); okno(14, 84, 46, 168, { rama, r: 6, dz: 1, fir: false }); } else { okno(14, 84, 166, 150, { rama, r: 6, dz: 3, fir: false }); okno(196, 84, 46, 168, { rama, r: 6, dz: 1, fir: false }); } F('rgba(0,0,0,0.3)', 6, 68, T - 12, 5); F(szyld, 6, 26, T - 12, 42); napis(tekst, px, kolT); };
  // 0 gotycka cegła z ostrołukowym oknem, 1 kamieniczka nowej starówki, 2 galeria handlowa, 3 blok z lat sześćdziesiątych
  RYS[0] = () => { cegly(['#a4523a', '#934831', '#b05e44', '#8a422e'], '#8d6a58', 21.33, 10.67); const X = x() + 128, Y = y(), luk = (r, d, k) => { c.fillStyle = k; c.beginPath(); c.moveTo(X - r, Y + 236 + d); c.lineTo(X - r, Y + 96); c.quadraticCurveTo(X - r, Y + 44, X, Y + 18 - d); c.quadraticCurveTo(X + r, Y + 44, X + r, Y + 96); c.lineTo(X + r, Y + 236 + d); c.fill(); }; luk(56, 6, '#6e3626'); luk(46, 0, '#d8cdb8'); luk(39, -5, dmg() ? '#0c0d10' : '#2b3c4c'); for (const i of [-13, 13]) F('#cfc4ae', 126 + i, 62, 4, 172); for (let j = 78; j < 230; j += 30) F('#cfc4ae', 90, j, 76, 3); F('#7c3c2a', 0, 0, 18, T); F('#8f4a34', 18, 0, 5, T); zacieki(5, 0.12); if (dmg()) { crack(8, 4); noise(140, ['#3a2018', '#5a3428'], 7); } };
  RYS[1] = () => { tynk('#f4eee0', '#ebe4d4', '#fbf6ea'); for (const i of [30, 148]) { okno(i, 60, 78, 128, { rama: '#ffffff', r: 8, dz: 2 }); F('#d9d0bd', i - 14, 34, 106, 12); F('#ffffff', i - 14, 30, 106, 5); F('#b9ae98', i, 198, 78, 26); for (let k = 0; k < 6; k++) F('#5a5048', i + 4 + k * 13, 200, 4, 22); } F('#ffffff', 122, 0, 12, T); F('#ffffff', 0, 236, T, 9); F('#cdc4b0', 0, 245, T, 11); psuj('#8f5a44'); };
  RYS[2] = () => { tynk('#e2d8c4', '#d9cebb', '#ebe2d0'); for (let k = 0; k < 4; k++) F('rgba(120,104,82,0.35)', 0, k * 64, T, 2); okno(18, 30, 142, 190, { rama: '#4a4e52', r: 6, dz: 3, fir: false }); F('#a86f4a', 176, 24, 62, 200); for (let j = 24; j < 224; j += 10) F('rgba(60,34,20,0.4)', 176, j, 62, 2); gzyms('#cfc5b0'); psuj('#8f8b82'); };
  RYS[3] = () => { tynk('#e6dfcd', '#dcd4c1', '#efe9d9'); zacieki(7, 0.09); okno(24, 64, 82, 96, { rama: '#ffffff', r: 6, dz: 2 }); okno(150, 64, 82, 96, { rama: '#ffffff', r: 6, dz: 2 }); F('#b8a888', 18, 172, 94, 44); F('#b8a888', 144, 172, 94, 44); F('rgba(0,0,0,0.13)', 126, 0, 4, T); gzyms('#d0c7b3'); psuj('#8a8880'); };
  RYS[4] = () => { F('#f3f0e8', 0, 0, T, T); noise(260, ['#ebe7dd', '#faf7f0'], 3); zacieki(5, 0.08); F('#6d7a84', 14, 30, T - 28, 200); F('rgba(0,0,0,0.3)', 14, 30, T - 28, 14); okno(24, 50, 98, 172, { rama: '#fbfaf6', dz: 2 }); okno(134, 50, 98, 172, { rama: '#fbfaf6', dz: 2 }); F('#dcd8cd', 0, 236, T, 20); F('rgba(0,0,0,0.16)', 0, 232, T, 4); F('#e2ded3', 124, 0, 8, T); psuj(); };
  RYS[5] = () => { tynk('#f6f2e8', '#eeeadf', '#fcf9f2'); for (let i = 150; i < 206; i += 9) F(['#b07f52', '#9c7048', '#bd8a5c'][(R() * 3) | 0], i, 22, 8, 206); okno(16, 34, 126, 194, { rama: '#4a4e52', r: 6, dz: 3 }); okno(214, 60, 30, 110, { rama: '#4a4e52', r: 4, dz: 1 }); gzyms('#d8d4c9'); psuj('#a08a78'); };
  RYS[8] = () => { witryna('#e9e1d0', '#ded6c4', '#f1eadb', '#3a2c22', false, '#7e2a24', 'RESTAURACJA', '#f6ead0', 27); F('#f3d9a0', 20, 92, 154, 10); psuj('#8f5a44'); };
  RYS[12] = () => { F('#b9b5aa', 0, 0, T, T); noise(1700, ['#aaa69a', '#c8c4ba', '#9d998e', '#d0ccc2'], 3); if (dmg()) { crack(8, 4); noise(160, ['#4a4844', '#5a5852'], 7); } };
  RYS[14] = () => { F('#1c1e20', 0, 0, T, T); F('#2c2f33', 0, 44, T, 70); F('#b03a2a', 30, 100, 60, 34); F('#7e96a4', 38, 92, 40, 14); F('#c8ccd0', 140, 100, 74, 34); F('#8fa2ae', 150, 92, 46, 14); F('#c6c3ba', 0, 0, T, 34); F('#d2cfc6', 0, 146, T, 110); for (let i = 0; i < T; i += 16) F('rgba(0,0,0,0.14)', i, 150, 4, 80); noise(200, ['#bdbab1', '#d9d6ce'], 3); F('#c6c3ba', 0, 0, 16, T); F('#a5a299', 0, 236, T, 20); zacieki(6, 0.12); psuj('#5a5852'); };
  RYS[16] = () => { tynk('#fbfaf6', '#f1efe9', '#ffffff'); F('#4c5258', 0, 0, 92, 242); noise(60, ['#4c5258'], 1); okno(14, 26, 64, 206, { rama: '#e9e8e4', r: 5, dz: 1 }); okno(112, 48, 128, 130, { rama: '#4c5258', r: 6, dz: 2 }); F('#cfd8dc', 8, 150, 78, 82); F('rgba(255,255,255,0.35)', 8, 150, 78, 6); gzyms('#dedcd5'); psuj('#a8a49c'); };
  RYS[17] = () => { cegly(['#c08a62', '#b57e58', '#c99670', '#ad7650'], '#cdb99d', 32, 10.67); okno(30, 44, 74, 150, { rama: '#f7f5ee', r: 8, dz: 2 }); okno(152, 44, 74, 150, { rama: '#f7f5ee', r: 8, dz: 2 }); F('#f1ede2', 0, 236, T, 20); F('rgba(0,0,0,0.2)', 0, 232, T, 4); if (dmg()) { crack(7); noise(120, ['#5a4a3a', '#7a6a58'], 5); } };
  RYS[18] = () => { tynk('#efe9db', '#e6dfd0', '#f7f2e6'); F('#39404a', 10, 24, 236, 212); okno(22, 38, 134, 192, { rama: '#e8e2d4', r: 5, dz: 2 }); for (let i = 168; i < 240; i += 9) F(['#b98a58', '#a87a4a', '#c49664'][(R() * 3) | 0], i, 30, 6, 202); gzyms('#d6cfbf'); psuj('#a08a78'); };
  RYS[19] = () => { tynk('#efeadf', '#e6e1d5', '#f6f2e8'); zacieki(7, 0.09); okno(108, 74, 40, 96, { rama: '#f8f5ee', r: 6, dz: 1 }); gzyms('#dcd7cb'); psuj('#a08a78'); };
  RYS[20] = () => { witryna('#dfeaf0', '#d3e0e8', '#eaf2f6', '#f4f2ea', true, '#2c5a38', 'SMAŻALNIA RYB', '#ffffff', 26); for (let i = 6; i < T - 8; i += 24) F('#c0553f', i, 232, 12, 18); psuj('#8f9aa0'); };
  RYS[21] = () => { witryna('#f2ead6', '#e9e0ca', '#f8f2e2', '#efe9da', false, '#e0a52c', 'PAMIĄTKI', '#5a2f10', 32); for (let k = 0; k < 14; k++) F(['#d0503a', '#3a7ab0', '#e8c040', '#5aa060', '#f0f0e8'][(R() * 5) | 0], 22 + R() * 140, 160 + R() * 60, 12, 14); psuj('#8f5a44'); };
  RYS[22] = () => { tynk('#ece6d8', '#e2dbcc', '#f4efe3'); F('#8c6444', 58, 20, 140, 230); okno(74, 70, 108, 178, { rama: '#33383d', r: 6, dz: 2, fir: false }); F('#33383d', 48, 44, 160, 12); F('rgba(0,0,0,0.35)', 48, 56, 160, 6); F('#fff2c4', 118, 30, 20, 8); F('#4a4a46', 14, 206, 30, 40); F('#4f7a3a', 10, 160, 38, 50); F('#4a4a46', 212, 206, 30, 40); F('#4f7a3a', 208, 160, 38, 50); psuj('#a08a78'); };
  RYS[23] = () => { tynk('#efe9db', '#e5decf', '#f6f1e6'); okno(26, 62, 86, 112, { rama: '#f8f5ec', r: 8 }); okno(146, 62, 86, 112, { rama: '#f8f5ec', r: 8 }); F('#a89f8e', 0, 214, T, 42); psuj('#8f5a44'); };
  RYS[24] = () => { F('#f1ecdf', 0, 0, T, T); noise(300, ['#e8e2d3', '#f8f4e9'], 3); for (const i of [36, 154]) { okno(i, 66, 66, 118, { rama: '#ffffff', r: 9 }); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x() + i + 33, y() + 60, 42, Math.PI, 0); c.fill(); F('#e2dccb', i + 6, 40, 54, 14); F('#ffffff', i - 14, 188, 94, 9); } F('#ffffff', 0, 236, T, 8); F('#ddd6c6', 0, 244, T, 12); F('rgba(0,0,0,0.18)', 0, 20, T, 4); F('#ffffff', 0, 8, T, 12); if (dmg()) { ubytek(6, '#8f4f3a'); crack(6); } };
  RYS[25] = () => { tynk('#f7f1e0', '#efe8d4', '#fdf8ea'); const b = '#4a3222'; for (const i of [0, 118, T - 16]) F(b, i, 0, 18, T); for (const j of [0, 196, T - 16]) F(b, 0, j, T, 16); c.strokeStyle = b; c.lineWidth = 13; for (const [a, d, e, f] of [[20, 212, 116, 250], [252, 212, 138, 250]]) { c.beginPath(); c.moveTo(x() + a, y() + d); c.lineTo(x() + e, y() + f); c.stroke(); } okno(38, 58, 60, 100, { rama: '#6a4a34', r: 7 }); okno(158, 58, 60, 100, { rama: '#6a4a34', r: 7 }); if (dmg()) { ubytek(5, '#8f5a44'); crack(6); } };
  RYS[26] = () => { F('#76736d', 0, 0, T, T); noise(1200, ['#6c6963', '#817e78', '#625f5a'], 2); for (let k = 0; k < 4; k++) F('rgba(40,40,38,0.4)', 0, 32 + k * 64, T, 2); zacieki(4, 0.15); if (dmg()) { crack(8, 4); noise(160, ['#2a2826', '#3a3834'], 7); } };
  RYS[27] = () => { for (let j = 0; j < T; j += 16) { F(['#a57f58', '#98744f', '#b18a62'][(R() * 3) | 0], 0, j, T, 15); F('#5e4632', 0, j + 15, T, 1); } noise(160, ['#8c6a48', '#bb956c'], 3); if (dmg()) { crack(8, 4); noise(120, ['#3a2c20', '#4a3a2c'], 7); } };
  RYS[28] = () => { tynk('#f5f3ec', '#ecebe3', '#fbfaf5'); F('#e2a24a', 0, 0, 34, 242); F('#f0c987', 34, 0, 10, 242); okno(62, 66, 78, 104, { rama: '#ffffff', dz: 2 }); okno(166, 66, 72, 104, { rama: '#ffffff', dz: 2 }); gzyms('#dddbd2'); zacieki(4, 0.07); psuj('#8a8880'); };
  RYS[29] = () => { tynk('#d9d5ca', '#cfcbbf', '#e2ded4'); okno(26, 84, 74, 80, { rama: '#ffffff', r: 6 }); okno(150, 66, 72, 184, { rama: '#7a3a2a', r: 8, dz: 2, fir: false }); F('#8b8880', 134, 40, 106, 14); F('rgba(0,0,0,0.3)', 134, 54, 106, 6); F('#a39f94', 0, 214, 128, 42); psuj('#7a766c'); };
  RYS[30] = () => { tynk('#ece8de', '#e4e0d5', '#f4f0e7'); okno(12, 66, 232, 184, { rama: '#f2f0ea', r: 6, dz: 5, fir: false }); F('rgba(255,226,160,0.28)', 14, 70, 228, 60); F('#7a2f3a', 0, 18, T, 36); napis('RECEPCJA', 26, '#ffffff', 128, 37); psuj('#5a5852'); };
  RYS[31] = () => { witryna('#d9c6a6', '#cfbb99', '#e2d1b4', '#5a3a26', true, '#4a2f20', 'KAWIARNIA · LODY', '#f7e6c4', 24); F('rgba(255,214,140,0.25)', 80, 88, 160, 60); psuj('#8f5a44'); };
  // ---------- katedra: okna i blendy ciągną się przez kilka pięter ----------
  const mur = () => { cegly(['#9e4f3b', '#944734', '#a65843', '#8b4231', '#aa5f49', '#994b39'], '#97705f', 21.33, 10.67); noise(26, ['#6a3026', '#5c2a22', '#b0705a'], 9); zacieki(4, 0.1); };
  const rana = () => { if (dmg()) { crack(8, 4); noise(150, ['#3a2018', '#5a3428'], 7); } };
  const X0 = (v) => x() + v, Y0 = (v) => y() + v;
  // ostrołuk: środek mx, połowa szerokości w, od dołu d do szczytu g
  const luk = (mx, w, g, d, kol) => { const s = g + w * 1.65; c.fillStyle = kol; c.beginPath(); c.moveTo(X0(mx - w), Y0(d)); c.lineTo(X0(mx - w), Y0(s)); c.quadraticCurveTo(X0(mx - w), Y0(g + w * 0.62), X0(mx), Y0(g)); c.quadraticCurveTo(X0(mx + w), Y0(g + w * 0.62), X0(mx + w), Y0(s)); c.lineTo(X0(mx + w), Y0(d)); c.fill(); };
  const okoW = (g, d) => { luk(128, 98, g - 12, d + (d < T ? 8 : 0), '#6b3126'); luk(128, 90, g - 4, d + (d < T ? 4 : 0), '#a9604c'); luk(128, 80, g + 6, d, '#5a2a20'); luk(128, 74, g + 13, d, dmg() ? '#0c0d10' : '#33424f'); };
  // szybki w ołowiu i kamienne laski
  const szybki = (a, b) => { if (dmg()) { for (let k = 0; k < 7; k++) F('#3c5264', 60 + R() * 120, a + R() * (b - a - 20), 8 + R() * 18, 8 + R() * 16); } else for (let j = a; j < b; j += 16) for (let i = 56; i < 200; i += 16) if (R() < 0.6) F(['#3b4d5c', '#2c3945', '#465a68', '#4c4a44'][(R() * 4) | 0], i, j, 14, 14); };
  const laski = (a, b) => { for (const i of [100, 152]) { F('#8a4a3a', i, a, 8, b - a); F('#c08470', i, a, 2, b - a); } for (let j = a + 40; j < b; j += 64) F('#4a5258', 56, j, 144, 3); };
  RYS[32] = () => { mur(); rana(); };
  RYS[33] = () => { mur(); okoW(-400, 196); szybki(0, 190); laski(0, 196); F('#b8a896', 34, 192, 188, 8); F('#6b3126', 34, 200, 188, 5); rana(); };
  RYS[34] = () => { mur(); okoW(-400, T); szybki(0, T); laski(0, T); rana(); };
  RYS[35] = () => { mur(); okoW(26, T); c.save(); c.beginPath(); c.moveTo(X0(54), Y0(T)); c.lineTo(X0(54), Y0(160)); c.quadraticCurveTo(X0(56), Y0(84), X0(128), Y0(42)); c.quadraticCurveTo(X0(200), Y0(84), X0(202), Y0(160)); c.lineTo(X0(202), Y0(T)); c.clip(); szybki(44, T); laski(150, T);
    c.strokeStyle = '#a05e4c'; c.lineWidth = 7; for (const i of [78, 130, 178]) { c.beginPath(); c.moveTo(X0(i - 26), Y0(176)); c.quadraticCurveTo(X0(i - 22), Y0(142), X0(i), Y0(130)); c.quadraticCurveTo(X0(i + 22), Y0(142), X0(i + 26), Y0(176)); c.stroke(); } for (const [i, j, q] of [[98, 108, 18], [158, 108, 18], [128, 74, 15]]) { c.beginPath(); c.arc(X0(i), Y0(j), q, 0, 7); c.stroke(); } c.restore(); rana(); };
  const blenda = (g, d) => { for (const i of [70, 186]) { luk(i, 40, g - 8, d + (d < T ? 5 : 0), '#a9604c'); luk(i, 34, g, d, '#5e2c22'); c.save(); c.beginPath(); c.rect(X0(i - 28), Y0(Math.max(0, g + 34)), 62, d - Math.max(0, g + 34) - (d < T ? 6 : 0)); c.clip(); for (let j = 0; j < T; j += 10.67) for (let q = i - 34 + ((j / 10.67) & 1) * 10; q < i + 36; q += 21.33) F(['#743729', '#6a3226', '#7d3e30'][(R() * 3) | 0], q, j + 1, 20, 9); c.restore(); if (d < T) F('#b8a896', i - 40, d - 3, 80, 7); } };
  RYS[36] = () => { mur(); blenda(-400, 214); rana(); };
  RYS[37] = () => { mur(); blenda(-400, T); rana(); };
  RYS[38] = () => { mur(); blenda(34, T); rana(); };
  RYS[39] = () => { mur(); F('#6b3126', 0, 20, T, 5); for (let i = 0; i < T; i += 32) { F('#6b3126', i, 25, 16, 20); F('#a9604c', i + 16, 25, 16, 20); } F('#6b3126', 0, 45, T, 5); for (const i of [70, 186]) { luk(i, 21, 92, 204, '#a9604c'); luk(i, 14, 102, 200, '#1c1714'); } rana(); };
}

// wybór kafla z atlasu, brud w skali budynku i odbicie nieba w szybach (szyby poznajemy po niebieskawym kolorze)
// daleko: duża ściana dalekiego budynku — kafel powtarza się co pole, a kolor okien losuje się z numeru pola
export function szyby(mat, kol = false, daleko = false) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uszum({}));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSw; ${daleko ? 'attribute vec3 aTile; varying vec2 vPl; varying vec3 vKf;' : `attribute vec2 aTile;${kol ? ' attribute float aLos; varying float vLos;' : ''}`}`)
      .replace('#include <uv_vertex>', daleko ? '#include <uv_vertex>\nvPl = uv; vKf = aTile;' : `#include <uv_vertex>\nvMapUv = vMapUv * vec2(${kol ? '0.1' : '0.25'}, 0.125) + aTile;${kol ? ' vLos = aLos;' : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSw = (modelMatrix * ' + (daleko ? '' : 'instanceMatrix * ') + 'vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform sampler2D szum; varying vec3 vSw; float szk;' + (daleko ? ' varying vec2 vPl; varying vec3 vKf; float vLos;' : kol ? ' varying float vLos;' : ''))
      .replace('#include <map_fragment>', `${daleko ? `vec2 kfU = fract(vPl) * vec2(0.1, 0.125) + vKf.xy; { vec2 po = floor(vPl); vLos = vKf.z < 0.0 ? -1.0 : fract(sin(dot(po + vKf.z * 91.7, vec2(12.9898, 78.233))) * 43758.5453); if (vKf.x >= 0.0) diffuseColor *= textureGrad(map, kfU, dFdx(vPl) * vec2(0.1, 0.125), dFdy(vPl) * vec2(0.1, 0.125)); }` : '#include <map_fragment>'}
        szk = smoothstep(0.03, 0.09, diffuseColor.b - diffuseColor.r) * step(diffuseColor.r, 0.3)${kol ? ' * step(0.0, vLos)' : ''};
        diffuseColor.rgb *= 0.86 + 0.28 * texture2D(szum, vSw.xy * vec2(0.021, 0.013) + vSw.z * 0.017).r;${kol ? ' { float w = fract(vLos * 7.31 + step(0.5, fract(' + (daleko ? 'kfU' : 'vMapUv') + '.x * 10.0)) * 0.37); diffuseColor.rgb = mix(diffuseColor.rgb, w < 0.3 ? vec3(0.42, 0.40, 0.35) : w < 0.42 ? vec3(0.40, 0.27, 0.12) : diffuseColor.rgb * (0.6 + w), szk * 0.62); }' : ''}`)
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition), rf = inverseTransformDirection(reflect(-vd, normal), viewMatrix); float fr = pow(1.0 - clamp(dot(vd, normal), 0.0, 1.0), 3.0);
          vec3 nb = mix(vec3(0.5, 0.56, 0.6), vec3(0.2, 0.36, 0.62), clamp(rf.y * 1.6, 0.0, 1.0)); nb = mix(nb, vec3(0.92), smoothstep(0.42, 0.62, texture2D(szum, rf.xz / (abs(rf.y) + 0.35) * 0.09).r) * 0.55);
          outgoingLight = mix(outgoingLight, nb, szk * (0.2 + 0.62 * fr)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (daleko ? 'szyby-daleko' : kol ? 'szyby-kolobrzeg' : 'szyby-godzilla'); return mat;
}

// kawałek spadzistego dachu nad jednym polem 4 × 4 m; h: wysokość na krawędzi, w środku i na drugiej krawędzi (oś z)
export function dachGeo(h) {
  const P = [], K = [], w = 2.02, pas = [[-w, 0, 0], [0, 0, 1], [w, 0, 2]];
  const v = (x, z, wys) => { P.push(x, wys < 0 ? 0 : 1, z); K.push(wys < 0 ? 0 : wys === 0 ? 1 : wys === 1 ? 2 : 3); };
  for (let i = 0; i < 2; i++) { const [z0, , a] = pas[i], [z1, , b] = pas[i + 1]; v(-w, z0, a); v(-w, z1, b); v(w, z1, b); v(-w, z0, a); v(w, z1, b); v(w, z0, a); for (const [x, s] of [[-w + 0.03, 1], [w - 0.03, 0]]) { const q = [[z0, -1], [z1, -1], [z1, b], [z0, -1], [z1, b], [z0, a]]; if (!s) q.reverse(); for (const [z, t] of q) v(x, z, t); } }
  for (const [z, a, s] of [[-w + 0.03, 0, 1], [w - 0.03, 2, 0]]) { const q = [[w, -1], [-w, -1], [-w, a], [w, -1], [-w, a], [w, a]]; if (!s) q.reverse(); for (const [x, t] of q) v(x, z, t); }      // ścianka pod okapem
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(0.577), 3)); g.setAttribute('aH', new THREE.InstancedBufferAttribute(h.length ? h : new Float32Array(3), 3)); return g;
}
export function dachMat() {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; attribute vec3 aH; varying vec3 vD;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aK > 0.5) transformed.y = aK < 1.5 ? aH.x : aK < 2.5 ? aH.y : aH.z; vD = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nvarying vec3 vD;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 ns = normalize(cross(dFdx(vD), dFdy(vD))); if (abs(ns.x) < 0.7 && abs(ns.y) > 0.12) { float r = vD.z * 3.2, k = vD.x * 3.6, px = max(fwidth(r), fwidth(k)); float wz = (abs(fract(r) - 0.5) * 0.5 + abs(fract(k) - 0.5) * 0.28 - 0.2) * (1.0 - smoothstep(0.2, 0.7, px));
          float lu = clamp(dot(vColor, vec3(0.4)), 0.45, 1.0); diffuseColor.rgb = vec3(0.5, 0.135, 0.07) * lu * (1.0 + wz * 1.6) * (0.85 + 0.3 * fract(sin(floor(k) * 12.9 + floor(r) * 78.2) * 43758.5) * (1.0 - smoothstep(0.2, 0.7, px)) + 0.05); }
          else if (vColor.r > vColor.b * 2.6) { float t = vD.x + vD.z, px = max(fwidth(vD.y), fwidth(t)), bl = 1.0 - smoothstep(0.05, 0.16, px), rz = floor(vD.y * 5.0), ce = floor(t * 2.5 + 0.5 * mod(rz, 2.0)); // ceglany szczyt z płytkimi blendami
            float fu = max(step(0.86, fract(vD.y * 5.0)), step(0.93, fract(t * 2.5 + 0.5 * mod(rz, 2.0)))), wn = smoothstep(0.62, 0.56, abs(fract(t * 0.5) - 0.5) * 2.0);
            diffuseColor.rgb = vec3(0.37, 0.1, 0.06) * dot(vColor, vec3(0.62)) * (1.0 - 0.2 * wn) * (1.0 + bl * (0.36 * fract(sin(ce * 12.9 + rz * 78.2) * 43758.5) - 0.18)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.17, 0.12), fu * bl * 0.55); } }`);
  };
  mat.customProgramCacheKey = () => 'dach-godzilla'; return mat;
}
// balkon: płyta i biała balustrada (układ panelu fasady: x wzdłuż ściany, z na zewnątrz); na molo ta sama siatka jest barierką
export function balkonGeo() {
  const kol = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const bez = (g, zost) => { const I = [], s = g.index.array; for (const f of zost) for (let i = 0; i < 6; i++) I.push(s[f * 6 + i]); g.setIndex(I); return g; };      // tylko widoczne ściany klocka
  const pl = kol(bez(new THREE.BoxGeometry(3.7, 0.18, 1.35), [2, 3, 4]).translate(0, -1.72, 0.66), 0.78, 0.77, 0.73), pr = kol(new THREE.PlaneGeometry(3.7, 0.72).translate(0, -1.2, 1.32), 0.42, 0.56, 0.64), po = kol(bez(new THREE.BoxGeometry(3.74, 0.09, 0.09), [2, 4]).translate(0, -0.74, 1.32), 0.95, 0.95, 0.93);
  const bo = kol(new THREE.PlaneGeometry(1.3, 0.9).rotateY(Math.PI / 2).translate(1.84, -1.2, 0.66), 0.85, 0.84, 0.8);
  return mergeGeometries([pl, pr, po, bo]);
}
