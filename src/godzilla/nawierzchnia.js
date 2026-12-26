import * as THREE from 'three';
import { uszum } from '../reaper/szum.js';

// Nawierzchnia Kołobrzegu: zamiast jednego wielkiego zdjęcia — mapa odległości od krawędzi jezdni, chodników i trawników.
// Krawędzie są ostre z każdej odległości, a bruk, asfalt, krawężnik i źdźbła rysuje karta graficzna dopiero z bliska.
const KAT = './assets/godzilla/';
export function nawierzchnia(p = 'kol') {
  const L = new THREE.TextureLoader(), wcz = (n, kolor) => { const t = L.load(KAT + n); if (kolor) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const mat = new THREE.MeshLambertMaterial({ map: wcz(p + '_podloze.jpg', true) }), u = { mMas: { value: wcz(p + '_maska.webp') }, mRod: { value: wcz(p + '_rodzaj.webp') } };
  mat.userData.tekstury = [u.mMas.value, u.mRod.value];
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uszum(u));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPo = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
      uniform sampler2D szum, mMas, mRod; varying vec2 vPo; float nH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 mk = texture2D(mMas, vMapUv).rgb * 8.0 - 4.0, ro = texture2D(mRod, vMapUv).rgb; vec2 q = vPo; vec2 zo = abs(vMapUv - 0.5) - 0.4995; float za = step(0.0, max(zo.x, zo.y)); mk = mix(mk, vec3(-4.0, -4.0, 4.0), za); ro = mix(ro, vec3(0.35, 0.0, 0.0), za); float px = max(fwidth(q.x), fwidth(q.y)), aa = max(px * 0.75, 0.05);
        float n1 = texture2D(szum, q / 74.0).r, n2 = texture2D(szum, q / 13.0 + 0.3).b, bl = 1.0 - smoothstep(0.03, 0.3, px); vec4 g = texture2D(szum, vec2(q.x * 0.9 + n2 * 0.2, q.y * 0.62)); float zr = mix(0.5, g.a, bl);
        // podłoże (plac, piasek, tłuczeń)
        vec3 k = diffuseColor.rgb * (0.7 + 0.32 * n1 + 0.28 * n2) * (0.76 + 0.48 * zr);
        // trawa i ściółka lasu, postrzępiony brzeg z bliska
        float zi = smoothstep(-aa, aa, mk.b + (g.a - 0.5) * 0.5 * bl); vec3 tr = mix(vec3(0.150, 0.235, 0.055), vec3(0.090, 0.120, 0.042), ro.r) * (0.62 + 0.76 * n2) * mix(vec3(0.86, 0.94, 0.9), vec3(1.24, 1.08, 0.82), n1);
        tr *= mix(1.0, 0.35 + 1.3 * g.a * (0.55 + 0.9 * g.g), bl); k = mix(k, tr, zi);
        // ścieżki: ziemna, płyty, ceglasta droga dla rowerów
        float sc = smoothstep(-aa, aa, mk.g), jd = smoothstep(-aa, aa, mk.r); vec3 ks = ro.g < 0.5 ? mix(vec3(0.40, 0.31, 0.18), vec3(0.50, 0.455, 0.385), smoothstep(0.1, 0.4, ro.g)) : mix(vec3(0.50, 0.455, 0.385), vec3(0.40, 0.135, 0.085), smoothstep(0.6, 0.9, ro.g));
        ks *= (0.78 + 0.28 * n2 + 0.16 * n1) * (0.84 + 0.32 * zr);
        float pl = (1.0 - smoothstep(0.02, 0.11, px)) * smoothstep(0.2, 0.4, ro.g); if (pl > 0.0) { vec2 s = q / vec2(0.5, 0.25); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 f = abs(fract(s) - 0.5); float fu = smoothstep(0.5, 0.5 - 0.035 - px * 2.0, f.x) * smoothstep(0.5, 0.5 - 0.07 - px * 4.0, f.y); ks *= mix(1.0, (0.62 + 0.38 * fu) * (0.86 + 0.26 * nH(floor(s))) * 1.1, pl); }
        k = mix(k, ks, sc);
        // jezdnia: asfalt z łatami i spękaniami, dalej pasy wtopione w obraz (z bliska rysuje je osobna siatka)
        vec3 as = vec3(0.070, 0.071, 0.076) * (0.72 + 0.56 * n1) * (0.86 + 0.28 * n2) * (0.62 + 0.76 * zr); as *= 1.0 - 0.45 * bl * (1.0 - smoothstep(0.0, 0.04, texture2D(szum, q / 19.0 + 0.6).g)); as *= mix(1.0, 0.8, smoothstep(0.9, 0.1, mk.r));
        k = mix(k, as, jd); k = mix(k, vec3(0.62), ro.b * smoothstep(0.26, 0.6, px) * (1.0 - zi * (1.0 - jd)));
        // krawężnik
        float kr = (1.0 - smoothstep(0.08, 0.35, px)) * smoothstep(-0.35, -0.05, mk.g); k = mix(k, vec3(0.44, 0.43, 0.41) * (0.8 + 0.4 * zr), kr * smoothstep(0.13 + aa, 0.13 - aa, abs(mk.r + 0.13))); k *= 1.0 - 0.55 * kr * smoothstep(0.16, 0.0, abs(mk.r - 0.07));
        diffuseColor.rgb = k; }`);
  };
  mat.customProgramCacheKey = () => 'nawierzchnia-kolobrzeg'; return mat;
}

// znaki poziome i tory: jedna siatka tuż nad ziemią; z daleka pasy zanikają (wtedy są w obrazie terenu)
// podzielone na kwadraty mapy, żeby karta dostawała tylko te widoczne; same pasy znikają z daleka
export function znakiITory(pasy, tory) {
  let P, U; const siatki = [], POLE = 300, kw = (x, z) => Math.floor(x / POLE) * 1000 + Math.floor(z / POLE), dzielo = (L, gdzie) => { const M = new Map(); for (const l of L) { const k = gdzie(l); if (!M.has(k)) M.set(k, []); M.get(k).push(l); } return M.values(); };
  const w = 64, cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const c = cv.getContext('2d'); let r = 5; const L = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  // obrazek toru: lewa połowa to tłuczeń, podkłady i szyny, prawa — biała farba
  c.fillStyle = '#6f665b'; c.fillRect(0, 0, w, 128); for (let i = 0; i < 1500; i++) { const g = 70 + L() * 80 | 0; c.fillStyle = `rgb(${g + 8},${g},${g - 10})`; c.fillRect(L() * w, L() * 128, 2, 2); }
  for (let k = 0; k < 4; k++) { c.fillStyle = '#40342a'; c.fillRect(6, k * 32 + 9, 52, 13); c.fillStyle = '#57483b'; c.fillRect(6, k * 32 + 9, 52, 4); } for (const x of [16, 46]) { c.fillStyle = '#3a3330'; c.fillRect(x - 3, 0, 7, 128); c.fillStyle = '#b9b7b2'; c.fillRect(x - 1, 0, 3, 128); }
  c.fillStyle = '#e4e2da'; c.fillRect(w, 0, w, 128); for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(120,118,112,0.35)'; c.fillRect(w + L() * w, L() * 128, 3, 3); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const czw = (a, b, d, e, u0, v0, u1, v1) => { if ((b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) < 0) { [a, b, d, e] = [b, a, e, d]; [v0, v1] = [v1, v0]; } P.push(a[0], 0.02, a[1], b[0], 0.02, b[1], d[0], 0.02, d[1], a[0], 0.02, a[1], d[0], 0.02, d[1], e[0], 0.02, e[1]); U.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0); };
  const tor = (l) => { let s = 0; const n = l.length / 2, bok = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = l[b * 2] - l[a * 2], dz = l[b * 2 + 1] - l[a * 2 + 1], d = Math.hypot(dx, dz) || 1; return [-dz / d * 1.6, dx / d * 1.6]; };
    for (let i = 1; i < n; i++) { const x0 = l[i * 2 - 2], z0 = l[i * 2 - 1], x1 = l[i * 2], z1 = l[i * 2 + 1], d = Math.hypot(x1 - x0, z1 - z0), a = bok(i - 1), b = bok(i); czw([x0 - a[0], z0 - a[1]], [x1 - b[0], z1 - b[1]], [x1 + b[0], z1 + b[1]], [x0 + a[0], z0 + a[1]], 0.01, s / 2.6, 0.49, (s + d) / 2.6); s = (s + d) % 2.6; } };
  const pas = ([x, z, k, l, s]) => { const a = k * Math.PI / 180, ux = Math.cos(a) * l / 2, uz = Math.sin(a) * l / 2, vx = -Math.sin(a) * s / 2, vz = Math.cos(a) * s / 2; czw([x - ux - vx, z - uz - vz], [x + ux - vx, z + uz - vz], [x + ux + vx, z + uz + vz], [x - ux + vx, z - uz + vz], 0.6, 0, 0.9, l / 4); };
  const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const zrob = (maly) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); { const n = new Float32Array(P.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); } g.computeBoundingBox(); g.computeBoundingSphere(); const s = new THREE.Mesh(g, m); s.renderOrder = 1; s.userData.tnij = true; s.userData.maly = maly; s.userData.co = maly ? 'pasy' : 'tory'; siatki.push(s); };
  for (const L of dzielo(tory, (l) => kw(l[0], l[1]))) { P = []; U = []; L.forEach(tor); zrob(false); } for (const L of dzielo(pasy, (l) => kw(l[0], l[1]))) { P = []; U = []; L.forEach(pas); zrob(true); }
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vZp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZp = position.xz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vZp;').replace('#include <map_fragment>', '#include <map_fragment>\nif (vMapUv.x > 0.5) { float px = max(fwidth(vZp.x), fwidth(vZp.y)); diffuseColor.a = 0.9 * (1.0 - smoothstep(0.26, 0.6, px)); }'); };
  m.customProgramCacheKey = () => 'znaki-kolobrzeg'; return { siatki, material: m };
}
