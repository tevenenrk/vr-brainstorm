import * as THREE from 'three';
import { uszum } from './reaper/szum.js';

// Szczegóły dorysowywane w locie do prostych materiałów: ziemia, woda, skóra, metal. Jedna wspólna tekstura szumu, bez dodatkowych trójkątów i poleceń rysowania.
const wstaw = (mat, u, gdzieV, gl, kolor, normalna) => {
  const stare = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => {
    if (stare) stare.call(mat, sh, r); Object.assign(sh.uniforms, uszum(u));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSz, vSn;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${gdzieV}`);
    let f = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nuniform sampler2D szum; varying vec3 vSz, vSn;\n${gl}`);
    if (kolor) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${kolor}`); if (normalna) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normalna}`); sh.fragmentShader = f;
  };
  const k = gl + kolor + normalna; mat.customProgramCacheKey = () => k; mat.needsUpdate = true; return mat;
};

// ziemia: s — ile metrów świata ma jednostka „1”; pola: nieregularne pola uprawne zamiast kratki
export function grunt(mat, { s = 1, pola = 0, moc = 1 } = {}) {
  const gl = `uniform vec3 uGr; float gH(float x){ return fract(sin(x * 127.1) * 43758.5453); }`;
  const kolor = `{ vec2 p = vSz.xz / uGr.x; vec4 n0 = texture2D(szum, p / 1450.0), n1 = texture2D(szum, p / 260.0 + 0.31), n2 = texture2D(szum, p.yx / 47.0 + 0.13), n3 = texture2D(szum, p / 11.0);
    float ziel = smoothstep(0.02, 0.14, diffuseColor.g - max(diffuseColor.r * 0.93, diffuseColor.b)), skos = 1.0 - smoothstep(0.62, 0.86, vSn.y), lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = max(mix(vec3(lum), diffuseColor.rgb, 1.16), 0.0) * 0.8;
    float d = (n1.r - 0.5) * 0.42 + (n2.b - 0.5) * 0.4 + (n3.a - 0.5) * 0.34; diffuseColor.rgb *= 1.0 + d * uGr.z; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.06, 0.66), ziel * smoothstep(0.46, 0.76, n0.r * 0.6 + n1.b * 0.4) * 0.75); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.8, 0.55), ziel * smoothstep(0.5, 0.7, n0.b * 0.45 + n2.r * 0.55) * 0.7);
    float w = texture2D(szum, vec2(vSz.y / uGr.x / 34.0 + n1.r * 0.25, 0.4)).r; diffuseColor.rgb *= 1.0 + skos * (w - 0.5) * 0.9 * uGr.z;
    ${pola ? `{ vec2 q = vSz.xz + (vec2(n0.r, n0.b) - 0.5) * 1500.0; q = vec2(q.x * 0.94 + q.y * 0.34, q.y * 0.94 - q.x * 0.34); float r = floor(q.y / 820.0), a = gH(r + 3.0), w2 = 620.0 + a * 900.0, x = q.x + a * 4000.0, c = floor(x / w2), h = gH(c * 7.3 + r * 31.7), e = min(min(fract(q.y / 820.0), 1.0 - fract(q.y / 820.0)) * 820.0, min(fract(x / w2), 1.0 - fract(x / w2)) * w2);
      vec3 k = h < 0.22 ? vec3(1.28, 1.1, 0.72) : h < 0.42 ? vec3(0.98, 0.84, 0.72) : h < 0.62 ? vec3(0.76, 1.0, 0.64) : h < 0.8 ? vec3(1.1, 1.08, 0.78) : vec3(0.84, 0.95, 0.72); float br = sin((h > 0.5 ? q.x : q.y) / 21.0) * 0.06; float m = smoothstep(0.37, 0.45, lum) * smoothstep(0.03, 0.12, diffuseColor.g - diffuseColor.b); diffuseColor.rgb *= mix(vec3(1.0), k * (1.0 + br), m * 0.85); diffuseColor.rgb *= 1.0 - 0.27 * m * smoothstep(55.0, 18.0, e + (n2.r - 0.5) * 40.0); }` : ''} }`;
  const normalna = `{ vec2 p = vSz.xz / uGr.x / 58.0; vec4 k = vec4(0.62, 0.0, 0.0, 0.3); float a = dot(texture2D(szum, p), k); vec3 g = vec3(a - dot(texture2D(szum, p + vec2(0.012, 0.0)), k), 0.0, a - dot(texture2D(szum, p + vec2(0.0, 0.012)), k)) * 4.6 * uGr.y; normal = normalize(normal + (viewMatrix * vec4(g, 0.0)).xyz); }`;
  return wstaw(mat, { uGr: { value: new THREE.Vector3(s, 1.5 * moc, 1.05 * moc) } }, 'vSz = position; vSn = normalize(normal);', gl, kolor, normalna);
}

// woda na makiecie: fale, odbicie nieba przy płaskim patrzeniu; czas podaje zegar strony
const CZAS = { value: 0 }; let start = 0;
export function woda(mat, { s = 1 } = {}) {
  const gl = 'uniform float czasW; uniform float uWs;';
  const kolor = `{ vec2 p = vSz.xz / uWs; float a = texture2D(szum, p / 520.0 + czasW * 0.002).r; diffuseColor.rgb *= 0.72 + a * 0.5; }`;
  const normalna = `{ vec2 p = vSz.xz / uWs; vec2 u = p / 130.0 + czasW * vec2(0.006, 0.004), v = p.yx / 47.0 - czasW * vec2(0.009, 0.006); float a = texture2D(szum, u).r + texture2D(szum, v).b * 0.6; vec3 g = vec3(a - texture2D(szum, u + vec2(0.012, 0.0)).r - texture2D(szum, v + vec2(0.0, 0.012)).b * 0.6, 0.0, a - texture2D(szum, u + vec2(0.0, 0.012)).r - texture2D(szum, v + vec2(0.012, 0.0)).b * 0.6) * 1.6; normal = normalize(normal + (viewMatrix * vec4(g, 0.0)).xyz); float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.55, 0.74), fr * 0.55); diffuseColor.a = mix(diffuseColor.a, 1.0, fr * 0.6); }`;
  wstaw(mat, { czasW: CZAS, uWs: { value: s } }, 'vSz = position; vSn = vec3(0.0, 1.0, 0.0);', gl, kolor, normalna); return mat;
}
// podpina zegar do siatki z wodą (przesuwa fale przy każdym rysowaniu)
export const plynie = (mesh) => { mesh.onBeforeRender = () => { const t = performance.now() / 1000; start ||= t; CZAS.value = t - start; }; return mesh; };

// ---------- ciała i pojazdy: wypukłości liczone z pochodnych obrazu, działa też na siatkach z kośćmi i instancjach ----------
const WYP = `vec3 wypukle(vec3 N, float h){ vec3 P = -vViewPosition, sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1) * (gl_FrontFacing ? 1.0 : -1.0); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - g); }
  vec4 trojp(vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return texture2D(szum, p.zy * s) * w.x + texture2D(szum, p.xz * s) * w.y + texture2D(szum, p.xy * s) * w.z; }`;
const polysk = (mat, gl) => { const st = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { st.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0\n{ vec3 hv = normalize(directionalLights[0].direction + normalize(vViewPosition)); float bl = max(dot(normal, hv), 0.0), brz = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0); ${gl} }\n#endif\n#include <opaque_fragment>`); }; const k = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => k + gl; return mat; };

// łuskowata skóra; s — wielkość łuski, w — wysokość wypukłości w jednostkach świata (mnożona przez skalę ciała „ska”)
export function skora(mat, { s = 0.27, w = 0.007, ska = { value: 1 } } = {}) {
  mat.flatShading = false;
  wstaw(mat, { uSk: { value: new THREE.Vector2(1 / s, w) }, uSka: ska }, 'vSz = position; vSn = normal;', `uniform vec2 uSk; uniform float uSka; float hSk;\n${WYP}`,
    `{ vec3 nn = normalize(vSn + 1e-4); vec4 a = trojp(vSz, nn, uSk.x), b = trojp(vSz + 0.37, nn, uSk.x * 2.7), c = trojp(vSz, nn, uSk.x * 0.22); float l = smoothstep(0.0, 0.42, a.g), m = smoothstep(0.0, 0.5, b.g); hSk = l * 0.75 + m * 0.3 + c.r * 0.6; diffuseColor.rgb *= (0.66 + 0.42 * l) * (0.86 + 0.2 * m) * (0.72 + 0.56 * c.r); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.02, 0.8), smoothstep(0.5, 0.75, c.b)); }`,
    `normal = wypukle(normal, hSk * uSk.y * uSka);`);
  return polysk(mat, 'outgoingLight += directionalLights[0].color * (pow(bl, 26.0) * 0.1 * hSk + brz * 0.05) * (0.3 + diffuseColor.rgb);');
}
// malowany metal: płyty z rowkami, zadrapania, połysk; pl — wielkości płyt (od największych), okna — światła w kadłubie
export function metal(mat, { pl = [0.09], blysk = 0.5, okna = 0, brud = 1, ska = { value: 1 } } = {}) {
  const warstwa = (L, i) => `{ vec2 q = uv / ${L.toFixed(4)}; float px = max(fwidth(q.x), fwidth(q.y)) + 1e-5; q.y += 0.3 * sin(floor(q.y * 0.5) * 2.4); float r = floor(q.y), wid = 1.0 - smoothstep(0.05, 0.22, px); if (wid > 0.0) { float sz = 1.1 + 3.6 * mH(r + ${i}.7), x = q.x / sz + mH(r * 3.1 + ${i}.0) * 7.0, id = floor(x) + r * 57.0; vec2 f = vec2(fract(x) * sz, fract(q.y)); float e = min(min(f.x, sz - f.x), min(f.y, 1.0 - f.y)), k = smoothstep(0.006, 0.018 + px * 1.2, e); diffuseColor.rgb *= mix(1.0, (0.8 + 0.34 * mH(id * 1.7 + ${i}.0)) * mix(${i ? '0.74' : '0.55'}, 1.0, k), wid * ${i ? '0.75' : '1.0'}); hM += k * wid * ${(L * 0.02).toFixed(5)}; } }`;
  wstaw(mat, { uSka: ska }, 'vSz = position; vSn = normal;', `uniform float uSka; float hM, zM, oM; float mH(float x){ return fract(sin(x * 91.7) * 43758.5453); }\n${WYP}`,
    `{ hM = 0.0; oM = 0.0; vec3 nn = abs(normalize(vSn + 1e-4)); vec2 uv = nn.x > nn.y && nn.x > nn.z ? vSz.zy : nn.y > nn.z ? vSz.zx : vSz.xy; ${pl.map(warstwa).join('\n')}
      vec4 g = texture2D(szum, uv / ${(pl[0] * 6).toFixed(4)}), g2 = texture2D(szum, uv * vec2(1.0, 0.16) / ${(pl[pl.length - 1] * 2.2).toFixed(4)}); zM = g2.a; diffuseColor.rgb *= 1.0 + ((g.r - 0.5) * 0.5 + (g2.a - 0.5) * 0.34) * ${brud.toFixed(2)};
      ${okna ? `if (nn.y < 0.5) { vec2 w = uv / vec2(3.4, 7.0); float px = max(fwidth(w.x), fwidth(w.y)), r = floor(w.y); vec2 f = fract(w); float gr = step(0.58, texture2D(szum, vec2(floor(w.x) * 0.021 + r * 0.37, r * 0.113)).r) * step(0.35, mH(floor(w.x) * 1.31 + r * 17.0)); float o = smoothstep(0.24, 0.3, f.x) * smoothstep(0.76, 0.7, f.x) * smoothstep(0.42, 0.46, f.y) * smoothstep(0.62, 0.58, f.y); oM = gr * mix(o, 0.09, smoothstep(0.15, 0.6, px)); }` : ''} }`,
    `normal = wypukle(normal, hM * uSka);`);
  return polysk(mat, `outgoingLight += directionalLights[0].color * (pow(bl, 34.0) * ${(blysk * 0.9).toFixed(2)} * (0.35 + zM) + brz * 0.06) * (0.35 + diffuseColor.rgb);${okna ? ` outgoingLight = mix(outgoingLight, vec3(${okna}), oM);` : ''}`);
}
// chmury na kopule nieba: k — kolor nieba, d — kierunek patrzenia, sl — kierunek słońca, il — ile chmur (0..1)
export const CHMURY = `uniform sampler2D szum; uniform float czasN; vec3 chmury(vec3 k, vec3 d, vec3 sl, float il, vec3 jas, vec3 cie){ if (d.y < 0.015) return k; vec2 p = d.xz / (d.y + 0.16) * 0.16 + czasN * vec2(0.0011, 0.0006); float a = texture2D(szum, p).r * 0.62 + texture2D(szum, p * 2.7 + 0.2).b * 0.27 + texture2D(szum, p * 7.0).r * 0.13, g = smoothstep(1.0 - il, 1.36 - il, a); vec2 q = p + normalize(sl.xz + 1e-4) * 0.018; float b = texture2D(szum, q).r * 0.62 + texture2D(szum, q * 2.7 + 0.2).b * 0.27 + texture2D(szum, p * 7.0).r * 0.13; float l = clamp(0.62 + (a - b) * 3.2 - g * 0.3, 0.0, 1.0); vec3 c = mix(cie, jas, l); return mix(k, c, g * smoothstep(0.015, 0.2, d.y) * 0.92) + jas * pow(max(dot(d, normalize(sl)), 0.0), 40.0) * (1.0 - g * 0.7) * 0.22; }`;
export const uChmur = (u) => Object.assign(uszum(u), { czasN: CZAS });
// zwykła powierzchnia (asfalt, beton, piasek, gruz): plamy i ziarno, s — wielkość plam w metrach
// blisko: źdźbła trawy i ziarno bruku widoczne dopiero przy patrzeniu z wysokości człowieka (jednostka = metr)
export const plamy = (mat, { s = 30, moc = 1, blisko = 0 } = {}) => wstaw(mat, { uPl: { value: new THREE.Vector2(1 / s, moc) } }, 'vSz = position; vSn = normal;', 'uniform vec2 uPl;', `{ vec2 p = vSz.xz * uPl.x; float a = texture2D(szum, p).r, b = texture2D(szum, p * 5.3 + 0.2).b, c = texture2D(szum, p * 31.0).a, r = 1.0 - smoothstep(0.0, 0.05, texture2D(szum, p * 2.1 + 0.6).g); diffuseColor.rgb *= 1.0 + ((a - 0.5) * 0.5 + (b - 0.5) * 0.35 + (c - 0.5) * 0.3 - r * 0.2) * uPl.y; ${blisko ? `float px = max(fwidth(vSz.x), fwidth(vSz.z)), f = 1.0 - smoothstep(0.03, 0.3, px); if (f > 0.0) { float zl = smoothstep(0.02, 0.12, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)); vec2 q = vSz.xz; float g1 = texture2D(szum, q * 0.31).g, g2 = texture2D(szum, vec2(q.x * 1.7 + g1 * 0.2, q.y * 1.1)).a, g3 = texture2D(szum, q * 0.083 + 0.4).r; diffuseColor.rgb *= 1.0 + f * mix((g2 - 0.5) * 0.42 + (g3 - 0.5) * 0.3, (g2 - 0.5) * 1.5 + (g1 - 0.45) * 0.9 + (g3 - 0.5) * 0.5, zl); }` : ''} }`, '');
// wysokość rowków w skali świata: siatka podaje swoją skalę tuż przed rysowaniem
export const zeSkala = (mesh, ska) => { mesh.onBeforeRender = () => { ska.value = mesh.matrixWorld.getMaxScaleOnAxis(); }; return mesh; };
