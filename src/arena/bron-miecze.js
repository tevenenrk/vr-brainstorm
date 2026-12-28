import * as THREE from 'three';

// Miecze do trybu „Pojedynek na miecze”: prawdziwe wymiary i masy, z których liczy się ich ruch, wygląd stali i to, co ostrze robi z ciałem.
const klam = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = klam((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// m — masa (kg), sc — środek ciężkości nad chwytem (m), I — bezwładność (kg·m²), dl — od chwytu do sztychu, y0 — jelec, jelec — pół długości jelca,
// glow — koniec głowicy, L2 — miejsce drugiej dłoni, obu — ostrze z obu stron, sz/gr — szerokość i grubość klingi, luk — wygięcie, zb — zbrocze
export const MIECZE = {
  dlugi: { nazwa: 'Miecz długi', m: 1.4, sc: 0.075, I: 0.112, dl: 0.98, y0: 0.075, jelec: 0.115, glow: -0.235, L2: -0.15, obu: true, sz: 0.05, gr: 0.0065, luk: 0, zb: 0.55, oplot: [0.16, 0.05, 0.035], glowica: 'dysk' },
  rycerski: { nazwa: 'Miecz jednoręczny', m: 1.1, sc: 0.095, I: 0.066, dl: 0.84, y0: 0.06, jelec: 0.095, glow: -0.095, L2: null, obu: true, sz: 0.052, gr: 0.006, luk: 0, zb: 0.62, oplot: [0.09, 0.06, 0.04], glowica: 'orzech' },
  szabla: { nazwa: 'Szabla', m: 0.95, sc: 0.13, I: 0.058, dl: 0.87, y0: 0.06, jelec: 0.07, glow: -0.08, L2: null, obu: false, sz: 0.034, gr: 0.0065, luk: 0.085, zb: 0.7, oplot: [0.05, 0.05, 0.055], glowica: 'kaptur', kablak: true },
  krzywy: { nazwa: 'Miecz zakrzywiony, oburęczny', m: 1.15, sc: 0.12, I: 0.074, dl: 0.82, y0: 0.085, jelec: 0.036, glow: -0.19, L2: -0.125, obu: false, sz: 0.03, gr: 0.0068, luk: 0.022, zb: 0, oplot: [0.05, 0.055, 0.075], glowica: 'kaptur', tsuba: true },
  ciezki: { nazwa: 'Wielki miecz', m: 2.1, sc: 0.13, I: 0.24, dl: 1.16, y0: 0.095, jelec: 0.15, glow: -0.3, L2: -0.2, obu: true, sz: 0.056, gr: 0.0075, luk: 0, zb: 0.4, oplot: [0.05, 0.045, 0.045], glowica: 'dysk' },
};
// ---------- wygląd ----------
class Siatka { constructor() { this.p = []; this.k = []; this.u = []; this.i = []; }
  // pierścienie punktów połączone ścianami; ostre krawędzie, więc każda ścianka ma własne wierzchołki
  loft(R, kol, zamknij = true) { const n = R[0].length; for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) { const a = R[j][i], b = R[j][(i + 1) % n], c = R[j + 1][(i + 1) % n], d = R[j + 1][i], s = this.p.length / 3, kk = typeof kol === 'function' ? kol(j, i) : kol; for (const q of [a, b, c, d]) { this.p.push(...q); this.k.push(...kk); } this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); } if (zamknij) for (const [L, od] of [[R[0], 1], [R[R.length - 1], 0]]) { const s = this.p.length / 3, kk = typeof kol === 'function' ? kol(0, 0) : kol; for (const q of L) { this.p.push(...q); this.k.push(...kk); } for (let i = 1; i + 1 < n; i++) this.i.push(s, od ? s + i + 1 : s + i, od ? s + i : s + i + 1); } return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.k, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; } }
const krag = (n, rx, rz, y, ox = 0, oz = 0) => Array.from({ length: n }, (_, i) => { const a = -i / n * 6.28319; return [ox + Math.cos(a) * rx, y, oz + Math.sin(a) * rz]; });
// wygięcie klingi do tyłu (w stronę grzbietu, +Z)
const luk = (D, y) => { if (!D.luk) return 0; const u = klam((y - D.y0) / (D.dl - D.y0), 0, 1); return D.luk * (u * u * 1.15 - 0.15 * u); };
export function geometria(D) {
  const st = new Siatka(), r = new Siatka(), S = [], N = 26, stal = [0.82, 0.84, 0.88], ost = [0.97, 0.98, 1], zbr = [0.55, 0.57, 0.62];
  if (D.obu) { for (let j = 0; j <= N; j++) { const u = j / N, y = D.y0 + (D.dl - D.y0) * u, w = D.sz / 2 * (1 - 0.42 * u) * (u > 0.93 ? Math.sqrt(Math.max(0, 1 - ((u - 0.93) / 0.07) ** 1.6)) * 0.98 + 0.02 : 1), t = D.gr / 2 * (1 - 0.45 * u) * (u > 0.97 ? 0.4 : 1), f = u < D.zb ? 1 : 0; S.push([[0, y, -w], [t * 0.95, y, -w * 0.42], [t * (f ? 0.45 : 1.15), y, 0], [t * 0.95, y, w * 0.42], [0, y, w], [-t * 0.95, y, w * 0.42], [-t * (f ? 0.45 : 1.15), y, 0], [-t * 0.95, y, -w * 0.42]]); }
    st.loft(S, (j, i) => (i === 0 || i === 3 || i === 4 || i === 7 ? ost : j / N < D.zb ? zbr : stal)); }
  else { for (let j = 0; j <= N; j++) { const u = j / N, y = D.y0 + (D.dl - D.y0) * u, w = D.sz * (1 - 0.3 * u), t = D.gr / 2 * (1 - 0.35 * u), z = luk(D, y), k = u > 0.9 ? (u - 0.9) / 0.1 : 0, a = -w * 0.55 + w * k * k * 1.02, b = w * 0.45; S.push([[0, y, z + a], [t * 0.9, y, z + mix(a, b, 0.42)], [t, y, z + b - t], [0, y, z + b], [-t, y, z + b - t], [-t * 0.9, y, z + mix(a, b, 0.42)]]); } st.loft(S, (j, i) => (i === 0 || i === 5 ? ost : stal)); }
  const cie = D.tsuba ? [0.1, 0.09, 0.08] : D.kablak ? [0.72, 0.55, 0.26] : [0.5, 0.5, 0.52];
  if (D.tsuba) st.loft([krag(20, 0.036, 0.04, D.y0 - 0.006), krag(20, 0.039, 0.043, D.y0 - 0.003), krag(20, 0.039, 0.043, D.y0 + 0.001), krag(20, 0.036, 0.04, D.y0 + 0.004)], cie);
  else { const J = []; for (let i = -8; i <= 8; i++) { const u = i / 8, a = Math.abs(u), g = 0.0062 + 0.0035 * (a > 0.86 ? 1 : a * 0.3) + 0.004 * (a < 0.18 ? 1 : 0), dy = D.y0 - 0.008 + a * a * 0.012 * (D.kablak ? 0 : 1); J.push(Array.from({ length: 8 }, (_, k) => { const q = -k / 8 * 6.283 + 0.39; return [Math.cos(q) * g * (a < 0.18 ? 1.5 : 1), dy + Math.sin(q) * g, u * D.jelec]; }).reverse()); } st.loft(J, cie); }
  if (D.kablak) { const J = []; for (let i = 0; i <= 12; i++) { const u = i / 12, a = u * 1.5708, z = -D.jelec * Math.cos(a * 0.98) * (1 - 0.0 * u) - 0.004, y = D.y0 - 0.01 - (D.y0 - 0.01 - D.glow - 0.008) * Math.sin(a); J.push(Array.from({ length: 6 }, (_, k) => { const q = k / 6 * 6.283; return [Math.cos(q) * 0.0075, y + Math.sin(q) * 0.0035 * Math.cos(a), z + Math.sin(q) * 0.0035 * Math.sin(a)]; })); } st.loft(J, cie); }
  const yg = D.glow + (D.glowica === 'dysk' ? 0.048 : D.glowica === 'orzech' ? 0.034 : 0.014), RR = [], M = 22; for (let j = 0; j <= M; j++) { const u = j / M, y = yg + (D.y0 - 0.012 - yg) * u, g = 1 + 0.12 * Math.sin(u * 3.1416) + (j % 2 ? 0.05 : -0.05); RR.push(krag(10, 0.0115 * g, 0.0165 * g, y)); } r.loft(RR, (j, i) => (D.tsuba && (j + i) % 4 === 0 ? [0.6, 0.58, 0.5] : [D.oplot[0] * (0.8 + 0.4 * (j % 2)), D.oplot[1] * (0.8 + 0.4 * (j % 2)), D.oplot[2] * (0.8 + 0.4 * (j % 2))]));
  if (D.glowica === 'dysk') { const c = D.glow + 0.026; const J = []; for (const [x, q] of [[-0.0135, 0.55], [-0.0125, 0.8], [-0.006, 1], [0.006, 1], [0.0125, 0.8], [0.0135, 0.55]]) J.push(Array.from({ length: 18 }, (_, k) => { const a = k / 18 * 6.283; return [x, c + Math.sin(a) * 0.026 * q, Math.cos(a) * 0.026 * q]; }).reverse()); st.loft(J, cie); }
  else if (D.glowica === 'orzech') { const c = D.glow + 0.017, J = []; for (let j = 0; j <= 7; j++) { const a = -1.5 + j / 7 * 3.0; J.push(krag(12, Math.cos(a) * 0.017 + 0.001, Math.cos(a) * 0.028 + 0.001, c + Math.sin(a) * 0.017)); } st.loft(J, cie); }
  else st.loft([krag(12, 0.01, 0.014, D.glow), krag(12, 0.0135, 0.019, D.glow + 0.003), krag(12, 0.0135, 0.019, yg + 0.004)], cie);
  return { stal: st.geo(), rek: r.geo() };
}
const mix = (a, b, t) => a + (b - a) * t;
// otoczenie odbijające się w stali: jasne niebo, ciemna ziemia, ciepłe słońce
let odb = null; export function odbicie(renderer, obraz = null) { if (odb) return odb; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#5f7ba6'); g.addColorStop(0.42, '#d9b48c'); g.addColorStop(0.5, '#4a3c30'); g.addColorStop(1, '#17120e'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); if (obraz) { try { c.drawImage(obraz, 0, 0, 256, 64); } catch { /* bez obrazu nieba */ } } const w = c.createRadialGradient(60, 44, 1, 60, 44, 26); w.addColorStop(0, '#fff4d8'); w.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = w; c.fillRect(20, 10, 90, 70); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(20,14,10,${0.35 + 0.3 * ((i * 7) % 5) / 5})`; c.fillRect(i * 29, 50 - (i * 13) % 17, 17, 30); } const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; const P = new THREE.PMREMGenerator(renderer); odb = P.fromEquirectangular(t).texture; P.dispose(); t.dispose(); return odb; }
const GEO = {};
export class Miecz {
  constructor(scena, renderer) {
    this.g = new THREE.Group(); this.g.name = 'miecz'; scena.add(this.g); this.kr = { value: new THREE.Vector3(0, 0, 0) }; this.env = odbicie(renderer); const w = new THREE.BufferGeometry();
    this.mS = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.27, envMap: this.env, envMapIntensity: 1 }); this.mR = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 });
    // krew na klindze: od — do (m od chwytu) i ile
    this.mS.onBeforeCompile = (sh) => { sh.uniforms.kr = this.kr; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kr; varying vec3 vK; float zal = 0.0;\nfloat hK(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }\nfloat nK(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hK(i), hK(i + vec2(1, 0)), f.x), mix(hK(i + vec2(0, 1)), hK(i + vec2(1, 1)), f.x), f.y); }').replace('#include <color_fragment>', '#include <color_fragment>\nif (kr.z > 0.01) { float n = nK(vec2(vK.z * 160.0 + vK.x * 60.0, vK.y * 34.0)) * 0.6 + nK(vK.zy * vec2(420.0, 110.0)) * 0.4; float w = smoothstep(kr.x - 0.08, kr.x + 0.06, vK.y) * (1.0 - smoothstep(kr.y - 0.03, kr.y + 0.07, vK.y)); zal = smoothstep(0.62, 0.74, n * 0.75 + w * kr.z * 0.55) * w; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.006, 0.008), zal * 0.95); }').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - 0.95 * zal;'); };
    this.stal = new THREE.Mesh(w, this.mS); this.rek = new THREE.Mesh(w, this.mR); this.stal.frustumCulled = this.rek.frustumCulled = false; this.g.add(this.stal, this.rek); this.typ = null;
  }
  ustaw(typ) { if (this.typ === typ) return this.D; this.typ = typ; const D = this.D = MIECZE[typ], G = GEO[typ] ??= geometria(D); this.stal.geometry = G.stal; this.rek.geometry = G.rek; this.czysc(); return D; }
  krew(od, dok, ile) { const k = this.kr.value; if (k.z < 0.02) k.set(od, dok, 0); k.x = Math.min(k.x, od); k.y = Math.max(k.y, dok); k.z = Math.min(1, k.z + ile); }
  czysc() { this.kr.value.set(0, 0, 0); }
  // światło w miejscu, w którym jest miecz
  rysuj(K, S, kol, u = 0) { K.chwyt(this.g.position); this.g.quaternion.copy(K.q); S.swiatloWzgl(this.g.position.x, this.g.position.y + 0.2, this.g.position.z, kol); this.mS.color.setRGB(kol[0], kol[1], kol[2]); this.mR.color.setRGB(kol[0], kol[1], kol[2]); const g = S.swG || [0.6, 0.6, 0.6, 0]; this.mS.envMapIntensity = klam(((g[0] + g[1] + g[2]) / 3 + g[3] * 0.5) * 1.25, 0.12, 1.5) * (kol[0] + kol[1] + kol[2]) / 3; void u; }
  set widoczny(v) { this.g.visible = v; }
}

// ---------- co ostrze robi z ciałem ----------
// strefa: wsp — ile centymetrów wejścia daje dżul energii cięcia, r — grubość (m), hp — ile zabiera przecięcie na wylot, krw — jak szybko z niej krwawi
export const STREFY = {
  glowa: { wsp: 0.0011, r: 0.18, hp: 210, krw: 0.05 }, szyja: { wsp: 0.0021, r: 0.12, hp: 330, krw: 0.3 }, tulow: { wsp: 0.0013, r: 0.26, hp: 200, krw: 0.055 }, ramie: { wsp: 0.0026, r: 0.11, hp: 52, krw: 0.045 }, przedr: { wsp: 0.003, r: 0.085, hp: 40, krw: 0.035 }, udo: { wsp: 0.0018, r: 0.16, hp: 62, krw: 0.07 }, gol: { wsp: 0.0025, r: 0.11, hp: 42, krw: 0.035 },
};
export const strefa = (n) => (n === 'Head' ? 'glowa' : n === 'Neck' ? 'szyja' : /ForeArm|Hand/.test(n) ? 'przedr' : /Arm/.test(n) ? 'ramie' : /UpLeg/.test(n) ? 'udo' : /Leg|Foot/.test(n) ? 'gol' : 'tulow');
// ubranie i zbroja: ile energii (J) zabiera cięciu (c) i pchnięciu (p)
export const OCHRONA = { brak: { c: 2, p: 1 }, plotno: { c: 7, p: 2 }, przeszywanica: { c: 20, p: 6 }, kolczuga: { c: 62, p: 13 }, plyta: { c: 400, p: 400 } };
// I: zderzenie z klinga.js, och: nazwa ochrony, t: miejsce wzdłuż części ciała (0–1), szcz: czy to szczelina zbroi
export function skutek(I, och, tepy = false) {
  const st = strefa(I.cz.n), Z = STREFY[st], O = OCHRONA[och] || OCHRONA.brak; let g = 0, typ = 'tepe', E = I.E;
  if (!tepy) { if (I.pch) { const e = I.E - O.p; if (e > 0 && (st !== 'glowa' || e > 9)) { g = Math.min(0.03 + e * 0.0065 * (st === 'glowa' ? 0.55 : 1), Z.r * 1.15); typ = 'pchniecie'; } } else { const kr = sm(0.4, 0.92, I.kraw), e = (I.E - O.c) * kr; if (e > 1.5) { g = Math.min(e * Z.wsp + 0.006, Z.r); typ = 'ciecie'; if (st === 'tulow') g = Math.min(g, 0.17); } } }
  const rel = klam(g / Z.r, 0, 1), tep = Math.min(26, Math.max(0, E - (typ === 'tepe' ? 4 : 12)) * 0.14 * (st === 'glowa' ? 2.2 : 1) * (och === 'plyta' ? 0.42 : och === 'kolczuga' ? 0.75 : 1) * (typ === 'tepe' ? 1 : 0.4)) * (tepy ? 0.25 : 1);
  return { st, typ, g, rel, hp: rel * Z.hp * (typ === 'pchniecie' ? 0.62 : 1) + tep, krw: rel * Z.krw * (typ === 'pchniecie' ? 1.2 : 1), sila: klam((typ === 'tepe' ? 0.1 : 0.3) + rel * 1.0 + E / 150, 0.12, 1.6), odciete: typ === 'ciecie' && rel > 0.93, E };
}
