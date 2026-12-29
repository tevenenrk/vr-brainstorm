import * as THREE from 'three';
import { mapa } from './mapy.js';
import { scianki, suma, LM, ZESTAWY } from './budowa.js';
import { Teren } from './teren.js';

// Wczytuje mapę: klocki z policzonym wcześniej światłem (jedna siatka), rzeczy o dowolnym kształcie (druga siatka), niebo, szyldy.
// Wszystkie tekstury zestawu leżą w jednej wielowarstwowej, więc cała mapa to dwa polecenia rysowania na oko.
const S = 768, BAZA = './assets/arena/';
const texP = {};
function tekstury(renderer, zestaw) {
  return texP[zestaw] ??= (async () => {
    const Z = ZESTAWY[zestaw], nr = {}, n = Z.reduce((q, z) => q + z[2].length, 0), d = new Uint8Array(S * S * 4 * n), cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true }); let i = 0;
    for (const [plik, sa, chce] of Z) { const caly = await createImageBitmap(await (await fetch(BAZA + plik)).blob()); for (const w of chce) { c.drawImage(caly, 0, sa.indexOf(w) * S, S, S, 0, 0, S, S); const src = new Uint32Array(c.getImageData(0, 0, S, S).data.buffer), dst = new Uint32Array(d.buffer, i * S * S * 4, S * S); for (let y = 0; y < S; y++) dst.set(src.subarray(y * S, y * S + S), (S - 1 - y) * S); nr[w] = i++; await null; } caly.close(); }
    const t = new THREE.DataArrayTexture(d, S, S, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 6; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.source.dataReady = false; };
    renderer.initTexture(t); return { t, nr, n };
  })();
}
const VERT = `attribute vec2 uvL; attribute vec3 kol; attribute float war; attribute vec3 sw; varying vec2 vUv; varying vec2 vL; varying vec3 vK; varying float vW; varying vec3 vP; varying vec3 vN; varying vec3 vS;
#include <common>
#include <fog_pars_vertex>
void main() { vUv = uv; vL = uvL; vK = kol; vW = war; vS = sw; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FRAG = `precision highp float; precision highp sampler2DArray; uniform sampler2DArray tex; uniform sampler2D lm; uniform float zakres; varying vec2 vUv; varying vec2 vL; varying vec3 vK; varying float vW; varying vec3 vP; varying vec3 vN; varying vec3 vS;
#ifdef BLASK
uniform vec4 lamP[BLASK]; uniform vec3 lamK[BLASK]; uniform float mokro;
#ifdef POLYSK
uniform float polysk[POLYSK]; uniform vec4 strS[STREFY]; uniform int strZ[STREFY * 2];
#endif
#endif
#include <common>
#include <fog_pars_fragment>
void main() {
  vec4 t = texture(tex, vec3(vUv, floor(vW + 0.5)));
  #ifdef SIATKA
  vec3 L = vS;
  #else
  vec3 L = pow(texture2D(lm, vL).rgb, vec3(2.2)) * zakres;
  #endif
  vec3 c = t.rgb * vK * L;
  #ifdef BLASK
  // odblaski lamp i neonów na mokrej ziemi
  if (vN.y > 0.9) { vec3 E = normalize(cameraPosition - vP); float ka = 1.0 - smoothstep(0.02, 0.35, t.g), pl = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(vP.x * 0.9 + sin(vP.z * 0.7) * 1.7) * sin(vP.z * 1.1 + 1.0)); float m = mokro * (0.25 + 0.75 * pl) * (0.45 + 0.55 * ka);
  #ifdef POLYSK
  pl = 0.8; m = polysk[int(vW + 0.5)];
  #endif
  vec3 r = vec3(0.0); float f = 0.06 + 0.94 * pow(1.0 - max(E.y, 0.0), 4.0);
    #ifdef POLYSK
    // Lampy są pogrupowane salami: piksel podłogi najpierw znajduje swoją salę (kilka prostokątów), a potem liczy tylko jej lampy.
    // Dawniej każdy piksel sprawdzał prostokąt każdej z 40 lamp. Odblask poniżej progu widoczności (hy < 0.975) pomija potęgowanie.
    if (m > 0.01) for (int z = 0; z < STREFY; z++) { if (vP.x < strS[z].x || vP.z < strS[z].y || vP.x > strS[z].z || vP.z > strS[z].w) continue;
      for (int i = strZ[z * 2]; i < strZ[z * 2 + 1]; i++) { vec3 D = lamP[i].xyz - vP; float d2 = dot(D, D); vec3 hv = D * inversesqrt(d2) + E; float hy = hv.y * inversesqrt(dot(hv, hv)); if (hy < 0.975) continue; r += lamK[i] * pow(hy, 348.0) * lamP[i].w / (1.0 + d2 * 0.02); } }
    #else
    for (int i = 0; i < BLASK; i++) { vec3 D = lamP[i].xyz - vP; float d2 = dot(D, D); vec3 l = D / sqrt(d2), h = normalize(l + E); vec3 hh = vec3(h.x, h.y, h.z); float s = pow(max(hh.y, 0.0), mix(60.0, 420.0, pl)); r += lamK[i] * s * lamP[i].w / (1.0 + d2 * 0.02); }
    #endif
    #ifdef POLYSK
    c += r * m * f * min(vec3(1.0), 0.35 + L * 2.0); }
    #else
    c = c * mix(1.0, 0.62, m) + r * m * f * min(vec3(1.0), 0.35 + L * 2.0); }
    #endif
  #endif
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
function material(tex, lm, zakres, def = {}, uni = {}) { return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: def, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tex: { value: tex }, lm: { value: lm }, zakres: { value: zakres }, ...uni } }); }

export async function wczytajSwiat(id, renderer, scena) {
  const M = mapa(id), B = M.B, [{ t: tex, nr: NR, n: nTex }, buf, bl] = await Promise.all([tekstury(renderer, M.tekstury || 'ulica'), fetch(BAZA + id + '.bin').then((r) => r.arrayBuffer()), fetch(BAZA + id + '.webp').then((r) => r.blob())]);
  const nh = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, nh))), vs = new Uint8Array(buf, 4 + nh, h.nV * 3), pb = new Uint8Array(buf, 4 + nh + h.nV * 3); if (h.suma !== suma(B)) console.warn('Światło mapy nieaktualne — uruchom narzedzia/arena-swiatlo.mjs', id);
  const lm = new THREE.Texture(await createImageBitmap(bl, { colorSpaceConversion: 'none' })); lm.flipY = false; lm.generateMipmaps = false; lm.minFilter = lm.magFilter = THREE.LinearFilter; lm.needsUpdate = true;
  const grupa = new THREE.Group(); grupa.name = 'mapa:' + id; scena.add(grupa); const geo = [];
  // ---- klocki ----
  const { S: F, wys } = scianki(B, M.gestosc || 7), n = F.length, P = new Float32Array(n * 12), N = new Int8Array(n * 12), U = new Float32Array(n * 8), L = new Float32Array(n * 8), K = new Float32Array(n * 12), W = new Uint8Array(n * 4), I = new Uint32Array(n * 6);
  F.forEach((f, i) => { const [u0, v0, u1, v1] = f.uv, uv = f.obrT ? [[v0, u0], [v0, u1], [v1, u1], [v1, u0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], q) => { const k = i * 4 + q; for (let e = 0; e < 3; e++) { P[k * 3 + e] = f.o[e] + f.u[e] * f.W * a + f.v[e] * f.H * b; N[k * 3 + e] = f.n[e] * 127; K[k * 3 + e] = f.kol[e]; } U[k * 2] = uv[q][0]; U[k * 2 + 1] = uv[q][1]; L[k * 2] = (f.lx + 0.5 + a * (f.lw - 1)) / LM; L[k * 2 + 1] = (f.ly + 0.5 + b * (f.lh - 1)) / wys; W[k] = NR[f.mat]; }); I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); });
  // odblaski na mokrym (mapy nocne)
  const uni = {}, def = {}; if (M.mokro) { let la = [...B.neony, ...B.lampy].slice(0, M.ileBlaskow || 8); const sale = new Map(); if (M.polysk) { for (const l of la) { const k = (l.sala || [-99, -99, 99, 99]).join(); if (!sale.has(k)) sale.set(k, []); sale.get(k).push(l); } la = [...sale.values()].flat(); } def.BLASK = la.length; uni.lamP = { value: la.map((l) => new THREE.Vector4(l.x, l.y, l.z, l.blask ?? 1)) }; uni.lamK = { value: la.map((l) => new THREE.Vector3(...l.kol)) }; uni.mokro = { value: M.mokro }; if (M.polysk) { def.POLYSK = nTex; const p = new Float32Array(nTex); for (const k in M.polysk) if (NR[k] !== undefined) p[NR[k]] = M.polysk[k]; uni.polysk = { value: p }; const G = [...sale.values()], zak = []; let n0 = 0; for (const g of G) { zak.push(n0, n0 + g.length); n0 += g.length; } def.STREFY = G.length; uni.strS = { value: G.map((g) => new THREE.Vector4(...(g[0].sala || [-99, -99, 99, 99]))) }; uni.strZ = { value: zak }; } }
  const mk = (p, nor, u, kol, w, ix, extra, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('kol', new THREE.BufferAttribute(kol, 3)); g.setAttribute('war', new THREE.BufferAttribute(w, 1)); for (const [a, b] of extra) g.setAttribute(a, b); g.setIndex(new THREE.BufferAttribute(ix, 1)); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; grupa.add(m); geo.push(g, mat); return m; };
  const klocki = mk(P, N, U, K, W, I, [['uvL', new THREE.BufferAttribute(L, 2)]], material(tex, lm, h.zakres, def, uni));
  // ---- rzeczy: światło w wierzchołkach; obustronne mają dołożone odwrócone trójkąty ----
  let nv = 0, ni = 0; for (const s of B.siatki) { nv += s.P.length / 3; ni += s.I.length * (s.dwust ? 2 : 1); }
  const p2 = new Float32Array(nv * 3), n2 = new Int8Array(nv * 3), u2 = new Float32Array(nv * 2), k2 = new Float32Array(nv * 3), w2 = new Uint8Array(nv), s2 = new Float32Array(nv * 3), i2 = new Uint32Array(ni); let a = 0, b = 0;
  for (const s of B.siatki) { const m = s.P.length / 3; p2.set(s.P, a * 3); for (let i = 0; i < m * 3; i++) n2[a * 3 + i] = s.N[i] * 127; u2.set(s.U, a * 2); for (let i = 0; i < m; i++) { k2.set(s.kol, (a + i) * 3); w2[a + i] = NR[s.mat]; for (let e = 0; e < 3; e++) s2[(a + i) * 3 + e] = s.mocS || (vs[(a + i) * 3 + e] / 255) ** 2.2 * h.zakres; } for (let i = 0; i < s.I.length; i++) i2[b++] = s.I[i] + a; if (s.dwust) for (let i = 0; i < s.I.length; i += 3) { i2[b++] = s.I[i] + a; i2[b++] = s.I[i + 2] + a; i2[b++] = s.I[i + 1] + a; } a += m; }
  const rzeczy = mk(p2, n2, u2, k2, w2, i2, [['sw', new THREE.BufferAttribute(s2, 3)]], material(tex, lm, h.zakres, { SIATKA: 1 }));
  // ---- niebo ----
  const sl = M.slonce ? new THREE.Vector3(...M.slonce.kier).normalize() : new THREE.Vector3(0.3, 0.6, 0.2).normalize();
  const nieboT = M.obrazNieba ? await new THREE.TextureLoader().loadAsync(BAZA + M.obrazNieba) : null; if (nieboT) { nieboT.colorSpace = THREE.SRGBColorSpace; nieboT.wrapS = THREE.RepeatWrapping; nieboT.generateMipmaps = false; nieboT.minFilter = THREE.LinearFilter; }
  const nm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, defines: nieboT ? { OBRAZ: 1 } : {}, uniforms: { g: { value: new THREE.Color(...M.niebo.gora) }, h: { value: new THREE.Color(...M.niebo.horyzont) }, s: { value: sl }, sk: { value: new THREE.Color(...(M.slonce?.kol || [0, 0, 0])) }, obr: { value: nieboT } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 g, h, s, sk; uniform sampler2D obr;
#include <common>
void main() { vec3 d = normalize(vD); float t = pow(max(d.y, 0.0), 0.45); vec3 c = mix(h, g, t); float a = max(dot(d, s), 0.0); c += sk * (pow(a, 900.0) * 14.0 + pow(a, 24.0) * 0.35 + pow(a, 5.0) * 0.12);
#ifdef OBRAZ
vec4 o = texture2D(obr, vec2(atan(d.z, d.x) / 6.28318 + 0.5, asin(clamp(d.y, 0.0, 1.0)) / 1.5708)); c = o.rgb * 1.6 + sk * (pow(a, 1400.0) * 14.0 + pow(a, 24.0) * 0.25);
#endif
gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const niebo = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), nm); niebo.frustumCulled = false; niebo.renderOrder = 50; grupa.add(niebo); geo.push(niebo.geometry, nm);
  const [mr, mg, mb, mz] = M.mgla; scena.fog = new THREE.FogExp2(new THREE.Color().setRGB(mr, mg, mb, THREE.SRGBColorSpace), mz); scena.background = null;
  if (B.napisy.length) { const m = szyldy(B.napisy); grupa.add(m); geo.push(m.geometry, m.material, m.material.map); }
  // ---- światło w dowolnym punkcie (dla postaci i broni): [r, g, b, słońce 0–1] ----
  const q = h.probki, dek = new Float32Array(256); for (let i = 0; i < 256; i++) dek[i] = (i / 255) ** 2.2 * h.zakres;
  const swiatlo = (x, y, z, out = [0, 0, 0, 0]) => { let l = 0; while (l < q.Y.length - 1 && y + 0.9 > (q.Y[l] + q.Y[l + 1]) / 2) l++; const fx = Math.min(q.nx - 1.001, Math.max(0, (x - q.x0) / q.kr)), fz = Math.min(q.nz - 1.001, Math.max(0, (z - q.z0) / q.kr)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; out[0] = out[1] = out[2] = out[3] = 0; for (let c = 0; c < 2; c++) for (let d = 0; d < 2; d++) { const w = (c ? u : 1 - u) * (d ? v : 1 - v), o = ((l * q.nz + j + d) * q.nx + i + c) * 4; for (let e = 0; e < 3; e++) out[e] += dek[pb[o + e]] * w; out[3] += pb[o + 3] / 255 * w; } return out; };
  const teren = new Teren(M); for (const d of [0, 1]) for (const p of B.start[d]) teren.oznaczDostepne({ x: p[0], y: p[1], z: p[2] });
  return { M, B, grupa, teren, swiatlo, slonce: sl, klocki, rzeczy, usun() { grupa.removeFromParent(); for (const g of geo) g?.dispose?.(); lm.dispose(); nieboT?.dispose(); } };
}
// szyldy: jeden obrazek z wszystkimi napisami
function szyldy(L) {
  const W = 512, H = 96, cv = document.createElement('canvas'); cv.width = W; cv.height = H * L.length; const c = cv.getContext('2d'), P = [], U = [], I = [], K = []; const rys = () => { c.textAlign = 'center'; c.textBaseline = 'middle'; L.forEach((s, i) => { c.save(); c.beginPath(); c.rect(0, i * H, W, H); c.clip(); c.fillStyle = s.tlo || '#333'; c.fillRect(0, i * H, W, H); if (!s.neon) { c.strokeStyle = 'rgba(255,240,210,.75)'; c.lineWidth = 5; c.strokeRect(9, i * H + 9, W - 18, H - 18); } c.fillStyle = s.pismo || '#f6e9cc'; c.font = `bold ${s.neon ? 60 : 58}px ${s.neon ? 'system-ui, sans-serif' : 'Georgia, serif'}`; if (s.neon) { c.shadowColor = s.pismo; c.shadowBlur = 16; c.fillText(s.txt, W / 2, i * H + H / 2 + 3, W - 40); c.shadowBlur = 5; c.lineWidth = 3; c.strokeStyle = s.pismo; c.strokeText(s.txt, W / 2, i * H + H / 2 + 3, W - 40); c.shadowBlur = 0; c.fillStyle = '#fff4ee'; c.globalAlpha = 0.45; } c.fillText(s.txt, W / 2, i * H + H / 2 + 3, W - 40); c.restore(); }); }; rys();
  L.forEach((s, i) => { const ux = s.nz, uz = -s.nx, q = i * 4, g = 0.03; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(s.x + s.nx * g + ux * a * s.w / 2, s.y + b * s.h / 2, s.z + s.nz * g + uz * a * s.w / 2); U.push((a + 1) / 2, 1 - (i + (1 - b) / 2) / L.length); K.push(...(s.neon ? [2, 2, 2] : [s.jas ?? 1.1, (s.jas ?? 1.1) * 0.96, (s.jas ?? 1.1) * 0.88])); } I.push(q, q + 1, q + 2, q, q + 2, q + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true }));
}
