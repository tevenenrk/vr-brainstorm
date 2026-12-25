import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uszum } from '../reaper/szum.js';

// Wygląd ścian: atlas 4 × 8 kafli (kolumny: cały / uszkodzony, dwa zestawy po 8), odbicia nieba w szybach, spadziste dachy i balkony.
// Kafle: 0 cegła, 1 beton, 2 szkło, 3 dach, 4 sanatorium, 5 apartamenty, 6 tynk kamienicy, 7 cegła latarni,
//        8 parter sklepowy, 9 parter kamienicy, 10 blacha magazynu, 11 brama magazynu, 12 dach żwirowy, 13 płyty molo, 14 parking, 15 parter sanatorium
const T = 256;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function atlasFasad() {
  const cv = document.createElement('canvas'); cv.width = T * 4; cv.height = T * 8;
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
  RYS.forEach((f, i) => { for (let k = 0; k < 2; k++) { x0 = ((i >> 3) * 2 + k) * T; y0 = (i & 7) * T; dmg = k === 1; c.save(); c.beginPath(); c.rect(x0, y0, T, T); c.clip(); f(); c.restore(); } });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// wybór kafla z atlasu, brud w skali budynku i odbicie nieba w szybach (szyby poznajemy po niebieskawym kolorze)
export function szyby(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uszum({}));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTile; varying vec3 vSw;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * vec2(0.25, 0.125) + aTile;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform sampler2D szum; varying vec3 vSw; float szk;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        szk = smoothstep(0.03, 0.09, diffuseColor.b - diffuseColor.r) * step(diffuseColor.r, 0.3);
        diffuseColor.rgb *= 0.86 + 0.28 * texture2D(szum, vSw.xy * vec2(0.021, 0.013) + vSw.z * 0.017).r;`)
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition), rf = inverseTransformDirection(reflect(-vd, normal), viewMatrix); float fr = pow(1.0 - clamp(dot(vd, normal), 0.0, 1.0), 3.0);
          vec3 nb = mix(vec3(0.5, 0.56, 0.6), vec3(0.2, 0.36, 0.62), clamp(rf.y * 1.6, 0.0, 1.0)); nb = mix(nb, vec3(0.92), smoothstep(0.42, 0.62, texture2D(szum, rf.xz / (abs(rf.y) + 0.35) * 0.09).r) * 0.55);
          outgoingLight = mix(outgoingLight, nb, szk * (0.2 + 0.62 * fr)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'szyby-godzilla'; return mat;
}

// kawałek spadzistego dachu nad jednym polem 4 × 4 m; h: wysokość na krawędzi, w środku i na drugiej krawędzi (oś z)
export function dachGeo(h) {
  const P = [], K = [], w = 2.02, pas = [[-w, 0, 0], [0, 0, 1], [w, 0, 2]];
  const v = (x, z, wys) => { P.push(x, wys < 0 ? 0 : 1, z); K.push(wys < 0 ? 0 : wys === 0 ? 1 : wys === 1 ? 2 : 3); };
  for (let i = 0; i < 2; i++) { const [z0, , a] = pas[i], [z1, , b] = pas[i + 1]; v(-w, z0, a); v(-w, z1, b); v(w, z1, b); v(-w, z0, a); v(w, z1, b); v(w, z0, a); for (const [x, s] of [[-w + 0.03, 1], [w - 0.03, 0]]) { const q = [[z0, -1], [z1, -1], [z1, b], [z0, -1], [z1, b], [z0, a]]; if (!s) q.reverse(); for (const [z, t] of q) v(x, z, t); } }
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
        { vec3 ns = normalize(cross(dFdx(vD), dFdy(vD))); if (abs(ns.x) < 0.7) { float r = vD.z * 3.2, k = vD.x * 3.6, px = max(fwidth(r), fwidth(k)); float wz = (abs(fract(r) - 0.5) * 0.5 + abs(fract(k) - 0.5) * 0.28 - 0.2) * (1.0 - smoothstep(0.2, 0.7, px));
          float lu = clamp(dot(vColor, vec3(0.4)), 0.45, 1.0); diffuseColor.rgb = vec3(0.5, 0.135, 0.07) * lu * (1.0 + wz * 1.6) * (0.85 + 0.3 * fract(sin(floor(k) * 12.9 + floor(r) * 78.2) * 43758.5) * (1.0 - smoothstep(0.2, 0.7, px)) + 0.05); } }`);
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
