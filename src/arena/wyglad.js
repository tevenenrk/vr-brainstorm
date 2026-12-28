import * as THREE from 'three';
// Różny wygląd ludzi z tego samego modelu: cera, włosy, zarost, kominiarka, koszula, krawat i spodnie malowane w shaderze
// (bez dodatkowych tekstur i brył), a czapki i okulary to zwykłe rzeczy z mapy — po mocnym ciosie w głowę spadają na podłogę.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), los = Math.random, wyb = (L) => L[los() * L.length | 0], rnd = (a, b) => a + los() * (b - a);
const _m = new THREE.Matrix4(), _p = V(), _s = V(), _q = new THREE.Quaternion(), GLOWA = V(0.003, 1.6, 0);
export const noweKolory = () => ({ wCera: { value: V(1, 1, 1) }, wWlos: { value: V(1, 1, 1) }, wKosz: { value: V() }, wSpod: { value: V() }, wKraw: { value: V() }, wG: { value: new THREE.Vector4(0, 0, 0, -1) }, wTun: { value: new THREE.Vector4(0, 0, 0, 0) } });
const skopiuj = (a, b) => { for (const k in b) a[k].value.copy(b[k].value); };
// t — kolor z obrazka skóry; vBP — miejsce na ciele w pozie spoczynkowej (metry, przód +Z)
const MALUJ = `#include <map_fragment>
if (wG.w >= 0.0) {
  vec3 t = sampledDiffuseColor.rgb; float jas = max(t.r, max(t.g, t.b)), gora = step(1.47, vBP.y), sk = smoothstep(0.10, 0.30, t.r) * step(t.b * 1.25, t.r), przod = smoothstep(0.02, 0.05, vBP.z);
  float wl = gora * (1.0 - sk) * smoothstep(1.60, 1.612, vBP.y + (1.0 - przod) * 0.07), n = szR(vBP * vec3(420.0, 150.0, 420.0));
  vec3 cera = t * mix(vec3(1.0), wCera, sk), lysa = vec3(0.72, 0.40, 0.29) * wCera * (0.80 + 0.14 * n);
  t = mix(cera, mix(wWlos * (0.55 + 0.6 * n + jas * 3.0), lysa, wG.y), wl);
  float ust = length((vBP.xy - vec2(0.003, 1.5265)) * vec2(1.0, 3.6)), bok = abs(vBP.x - 0.003), gr = 1.545 - 0.05 * smoothstep(0.02, 0.045, bok) + 0.075 * smoothstep(0.05, 0.075, bok) + (n - 0.5) * 0.01;
  float br = gora * sk * smoothstep(1.474, 1.49, vBP.y + (vBP.z - 0.06) * 0.4) * (1.0 - smoothstep(gr - 0.012, gr + 0.006, vBP.y)) * smoothstep(-0.01, 0.025, vBP.z) * smoothstep(0.022, 0.028, ust + step(vBP.z, 0.05));
  t = mix(t, wWlos * (0.5 + 0.7 * n) + 0.004, br * clamp(wG.x * (0.55 + 0.6 * n), 0.0, 0.92));
  float oczy = (1.0 - smoothstep(0.012, 0.016, abs(vBP.y - 1.5985))) * (1.0 - smoothstep(0.050, 0.056, abs(vBP.x - 0.003))) * step(0.03, vBP.z);
  t = mix(t, vec3(0.012, 0.012, 0.014) * (0.6 + 0.9 * n) + wKraw * 0.12, wG.z * gora * step(1.488, vBP.y) * (1.0 - oczy));
  float kosz = (1.0 - smoothstep(0.011, 0.02, jas)) * step(0.9, vBP.y) * step(vBP.y, 1.5) * step(0.0, vBP.z) * (1.0 - smoothstep(0.10, 0.13, abs(vBP.x)));
  t = mix(t, wKosz * (0.86 + 0.2 * n), kosz); t = mix(t, wKraw, kosz * wG.w * (1.0 - smoothstep(0.011 + (1.44 - vBP.y) * 0.05, 0.014 + (1.44 - vBP.y) * 0.05, abs(vBP.x - 0.003))) * step(0.5, wG.w));
  t += wSpod * (0.8 + 0.4 * n) * (1.0 - step(0.872, vBP.y)) * step(0.13, vBP.y) * step(abs(vBP.x), 0.33) * (1.0 - smoothstep(0.05, 0.12, jas));
  // strój średniowieczny: tunika albo pikowana przeszywanica, pas z klamrą, nogawice i wysokie buty; fałdy zostają z mapy nierówności
  if (wTun.w > 0.5) {
    float kad = step(0.70 + 0.02 * sin(vBP.x * 30.0), vBP.y), gl = step(1.505, vBP.y); vec3 tun = wTun.rgb * (0.78 + 0.3 * n + min(jas, 0.2) * 1.2); float but = 1.0 - smoothstep(0.40, 0.405, vBP.y + 0.012 * n);
    if (wTun.w > 1.5) { float ramie = step(0.23, abs(vBP.x)), os = mix(atan(vBP.x, vBP.z) * 4.4, vBP.x * 15.0, ramie), pas = abs(fract(os) - 0.5) * 2.0; tun *= 0.72 + 0.34 * smoothstep(0.0, 0.4, 1.0 - pas) + 0.1 * smoothstep(0.0, 0.2, pas); tun *= 1.0 - 0.45 * smoothstep(0.86, 0.98, pas); float guz = length(vec2(vBP.x - 0.003, (fract(vBP.y * 11.0) - 0.5) / 11.0)); tun = mix(tun, vec3(0.2, 0.15, 0.08), (1.0 - ramie) * step(0.0, vBP.z) * step(vBP.y, 1.44) * step(0.99, vBP.y) * (1.0 - smoothstep(0.007, 0.010, guz))); }
    else { float sznur = abs(abs(vBP.x - 0.003) - 0.018 * abs(fract(vBP.y * 14.0) * 2.0 - 1.0)); tun = mix(tun, wTun.rgb * 0.25, step(0.0, vBP.z) * step(1.25, vBP.y) * step(vBP.y, 1.46) * (1.0 - smoothstep(0.0025, 0.0045, sznur))); }
    float pk = step(0.945, vBP.y) * step(vBP.y, 0.99) * step(abs(vBP.x), 0.22); vec3 skora = vec3(0.075, 0.036, 0.016) * (0.7 + 0.6 * n); tun = mix(tun, skora, pk); tun = mix(tun, vec3(0.42, 0.33, 0.16), pk * step(0.0, vBP.z) * step(abs(vBP.x - 0.003), 0.024) * step(0.008, abs(vBP.x - 0.003)));
    vec3 nog = wSpod * (0.75 + 0.5 * n); nog = mix(nog, vec3(0.055, 0.028, 0.013) * (0.6 + 0.7 * n) * (0.75 + 0.25 * step(0.03, abs(fract(vBP.y * 9.0) - 0.5))), but); vec3 ubr = mix(nog, tun, kad); float skora2 = sk * max(gl, step(0.62, abs(vBP.x))); t = mix(ubr, t, max(gl, skora2));
  }
  diffuseColor.rgb = diffuse * t;
}`;
export const dopisz = (sh, W) => { Object.assign(sh.uniforms, W); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 wCera, wWlos, wKosz, wSpod, wKraw; uniform vec4 wG, wTun;').replace('#include <map_fragment>', MALUJ).replace(/(uniform vec3 wCera[^\n]*\n)([\s\S]*?float szR\(vec3 p\)[^\n]*)/, '$1$2'); };

const CERA = [[1, 1, 1], [1.02, 0.94, 0.88], [0.86, 0.8, 0.74], [0.72, 0.62, 0.55], [0.42, 0.34, 0.28], [0.26, 0.2, 0.17]], WLOS = [[0.012, 0.009, 0.008], [0.035, 0.017, 0.009], [0.09, 0.045, 0.018], [0.34, 0.2, 0.075], [0.2, 0.055, 0.016], [0.22, 0.21, 0.2]];
const KURTKI = [[0.13, 0.012, 0.016], [0.02, 0.05, 0.12], [0.03, 0.055, 0.02], [0.1, 0.055, 0.02], [0.075, 0.075, 0.08], [0.012, 0.06, 0.06], [0.15, 0.09, 0.01]], SPODNIE = [[0.015, 0.03, 0.075], [0.03, 0.05, 0.1], [0.09, 0.07, 0.04], [0.03, 0.03, 0.032], [0.045, 0.05, 0.03]], KOSZ = [[0.55, 0.55, 0.53], [0.02, 0.02, 0.022], [0.3, 0.3, 0.32], [0.28, 0.04, 0.03], [0.04, 0.12, 0.22], [0.35, 0.27, 0.1]];
const CZAPKI = [[0.5, 0.05, 0.04], [0.04, 0.08, 0.25], [0.05, 0.05, 0.055], [0.12, 0.2, 0.08], [0.6, 0.58, 0.52], [0.55, 0.25, 0.03]];
// losuje wygląd dla przeciwnika danego rodzaju; zwraca listę rzeczy do założenia na głowę
export function losujWyglad(z, kto) {
  const W = z.wyg, u = (k, a) => W[k].value.set(...a), g = W.wG.value, na = [], i = los() * CERA.length | 0, r = los(); u('wCera', CERA[i]); const w = i > 3 ? WLOS[los() < 0.85 ? 0 : 5] : wyb(WLOS); u('wWlos', w); u('wKraw', [0, 0, 0]); u('wSpod', [0, 0, 0]); u('wKosz', [0.002, 0.002, 0.002]); g.set(los() < 0.45 ? rnd(0.35, 1) : 0, los() < 0.12 ? 1 : 0, 0, 0); let kurtka = null;
  if (kto === 'oprych') { kurtka = wyb(KURTKI); u('wSpod', wyb(SPODNIE)); u('wKosz', wyb(KOSZ)); if (r < 0.26) na.push(['czapka', wyb(CZAPKI)]); else if (r < 0.5) na.push(['zimowa', wyb(CZAPKI)]); else if (r < 0.66) { g.z = 1; u('wKraw', los() < 0.5 ? [0, 0, 0] : [0.5, 0.05, 0.05]); } if (g.z < 1 && los() < 0.14) na.push(['okulary', [1, 1, 1]]); }
  else if (kto === 'osilek') { kurtka = wyb([[0.06, 0.05, 0.035], [0.1, 0.1, 0.105], [0.11, 0.03, 0.02]]); g.y = los() < 0.7 ? 1 : 0; g.x = los() < 0.75 ? rnd(0.7, 1) : 0; u('wKosz', wyb(KOSZ)); u('wSpod', wyb(SPODNIE)); }
  else if (kto === 'ochroniarz') { u('wKosz', [0.62, 0.62, 0.62]); g.w = 1; u('wKraw', wyb([[0.012, 0.012, 0.014], [0.012, 0.012, 0.014], [0.2, 0.012, 0.015], [0.02, 0.03, 0.1]])); g.x *= 0.6; if (los() < 0.6) na.push(['okulary', [1, 1, 1]]); }
  else if (kto === 'miecznik') { g.z = los() < 0.65 ? 1 : 0; u('wKraw', [0.05, 0.12, 0.35]); u('wKosz', [0.03, 0.035, 0.05]); }
  else if (kto === 'baron') { u('wCera', CERA[1]); u('wWlos', WLOS[5]); g.set(0.9, 0, 0, 1); u('wKosz', [0.03, 0.025, 0.03]); u('wKraw', [0.55, 0.36, 0.08]); }
  else g.w = -1; if (kurtka) z.kurtka.value.set(...kurtka); return na;
}
// ---------- rzeczy noszone na głowie ----------
export class Stroj {
  constructor(rz) { this.rz = rz; }
  podepnij(z, rany) { z.wyg = noweKolory(); const f = z.dodSh; z.dodSh = (sh) => { f(sh); dopisz(sh, z.wyg); }; z.naGlowie = []; void rany; }
  ubierz(z, kto) { this.zdejmij(z); if (z.skora !== 'cywil') { z.wyg.wG.value.w = -1; return; } for (const [typ, kol] of losujWyglad(z, kto)) { const e = this.rz.nowa(typ, { kol }); if (e) { this.rz.wez(e, z); e.skl = z.skala; z.naGlowie.push(e); } } }
  zdejmij(z) { for (const e of z.naGlowie) if (e.stan === 'reka' && e.kto === z) this.rz.usun(e); z.naGlowie.length = 0; }
  // spada: k — kierunek ciosu, v — prędkość głowy
  strac(z, k, moc = 1) { for (const e of z.naGlowie) if (e.stan === 'reka' && e.kto === z) this.rz.pusc(e, V(k.x, 0, k.z).multiplyScalar(1.4 + moc * 1.3).add(_p.set(rnd(-0.5, 0.5), rnd(1.2, 2.4), rnd(-0.5, 0.5))), V(rnd(-9, 9), rnd(-7, 7), rnd(-9, 9)), null, 0); z.naGlowie.length = 0; }
  // jedzie za kością głowy, tuż po ułożeniu postaci
  jedz(z) {
    if (!z.naGlowie.length) return; if (!z.czynny) { this.zdejmij(z); return; } const M = z.rany?.M; if (!M) return; const i = z.rany.D.nr.Head, b = M.skeleton.bones[i]; b.updateWorldMatrix(true, false); _m.multiplyMatrices(b.matrixWorld, M.skeleton.boneInverses[i]); _m.decompose(_p, _q, _s); _p.copy(GLOWA).applyMatrix4(_m);
    for (const e of z.naGlowie) if (e.stan === 'reka' && e.kto === z) { e.q.copy(_q); e.p.copy(e.R.sr).multiplyScalar(e.skl).applyQuaternion(_q).add(_p); e.zm = true; }
  }
}
export { skopiuj };
