import * as THREE from 'three';
import { uszum } from './reaper/szum.js';

// Szczegóły dorysowywane w locie do prostych materiałów: ziemia, woda, skóra, metal. Jedna wspólna tekstura szumu, bez dodatkowych trójkątów i poleceń rysowania.
const wstaw = (mat, u, gdzieV, gl, kolor, normalna) => {
  const stare = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => {
    if (stare) stare.call(mat, sh, r); Object.assign(sh.uniforms, uszum(u));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSz, vSn;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${gdzieV}`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D szum; varying vec3 vSz, vSn;\n${gl}`);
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
  const normalna = `{ vec2 p = vSz.xz / uGr.x; float a = texture2D(szum, p / 90.0).r, b = texture2D(szum, p / 90.0 + vec2(0.012, 0.0)).r, c = texture2D(szum, p / 90.0 + vec2(0.0, 0.012)).r, a2 = texture2D(szum, p / 19.0).b, b2 = texture2D(szum, p / 19.0 + vec2(0.012, 0.0)).b, c2 = texture2D(szum, p / 19.0 + vec2(0.0, 0.012)).b; vec3 g = vec3((a - b) * 2.6 + (a2 - b2) * 1.7, 0.0, (a - c) * 2.6 + (a2 - c2) * 1.7) * uGr.y; normal = normalize(normal + (viewMatrix * vec4(g, 0.0)).xyz); }`;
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
