import * as THREE from 'three';
// Światło z prawdziwych lamp sali na postaciach. Wypalona mapa światła mówi tylko „ile i jakiego koloru”,
// więc postać była oświetlona płasko. Tutaj każda postać dostaje trzy najmocniejsze lampy z pomieszczenia
// (kierunek, kolor, odblask), obwódkę pod światło, kolorowe światła parkietu i reflektorów oraz przyciemnienie
// przy samej podłodze. Liczy to shader postaci; liczba świateł sceny się nie zmienia, więc nic nie jest
// kompilowane w trakcie gry.
const ILE = 3;
export function nowyBlask() {
  return {
    uni: { blP: { value: Array.from({ length: ILE }, () => new THREE.Vector3(0, 3, 0)) }, blK: { value: Array.from({ length: ILE }, () => new THREE.Vector3()) }, blGora: { value: new THREE.Vector3() }, blDol: { value: new THREE.Vector3() }, blObw: { value: new THREE.Vector3() }, blPar: { value: new THREE.Vector4(1, -99, 0.62, 1) } },
    cel: Array.from({ length: ILE }, () => ({ p: new THREE.Vector3(0, 3, 0), k: new THREE.Vector3(), w: 0 })), t: Math.random() * 0.2, nowy: true, glowna: new THREE.Vector3(0, 3, 0), wagaG: 0, gora: new THREE.Vector3(), dol: new THREE.Vector3(),
  };
}
// dopisuje się do shadera MeshStandardMaterial (wywołaj w onBeforeCompile)
export function blask(sh, B) {
  if (!sh.fragmentShader.includes('#include <opaque_fragment>') || !sh.fragmentShader.includes('roughnessFactor')) return;
  Object.assign(sh.uniforms, B.uni);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlW;').replace('#include <project_vertex>', '#include <project_vertex>\nvBlW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBlW; uniform vec3 blP[${ILE}]; uniform vec3 blK[${ILE}]; uniform vec3 blGora, blDol, blObw; uniform vec4 blPar;`).replace('#include <opaque_fragment>', `{
    vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix)), eW = normalize(cameraPosition - vBlW), alb = diffuseColor.rgb, dod = vec3(0.0);
    float gl = 1.0 - roughnessFactor, ne = clamp(dot(nW, eW), 0.0, 1.0);
    for (int i = 0; i < ${ILE}; i++) {
      vec3 l = normalize(blP[i] - vBlW); float nl = dot(nW, l), f = clamp((nl + 0.3) / 1.3, 0.0, 1.0); f *= sqrt(f);
      float sp = pow(max(dot(nW, normalize(l + eW)), 0.0), mix(14.0, 72.0, gl)) * (0.025 + 0.42 * gl * gl) * smoothstep(0.0, 0.15, nl);
      dod += blK[i] * (alb * f + sp * blPar.w);
    }
    float rim = pow(1.0 - ne, 3.0), gB = clamp(nW.y * 0.6 + 0.4, 0.0, 1.0), dB = clamp(-nW.y * 0.6 + 0.4, 0.0, 1.0);
    dod += alb * (blGora * gB + blDol * dB) + blObw * rim * (0.35 + 0.65 * gB);
    outgoingLight = outgoingLight * blPar.x + dod;
    outgoingLight *= mix(blPar.z, 1.0, smoothstep(0.0, 0.34, vBlW.y - blPar.y));
  }\n#include <opaque_fragment>`);
}
// Wybiera lampy dla postaci i płynnie przechodzi między nimi.
export class Lampy {
  // B: opis mapy (B.lampy: { x, y, z, kol, moc, zas }, B.strefy: { sala: [x0, z0, x1, z1] })
  constructor(B) {
    this.L = (B.lampy || []).map((l) => { const j = Math.max(l.kol[0], l.kol[1], l.kol[2], 1e-3); return { x: l.x, y: l.y, z: l.z, r: l.kol[0] / j, g: l.kol[1] / j, b: l.kol[2] / j, moc: (l.moc ?? 1) * j, zas: l.zas ?? 10, s: -1 }; });
    this.S = (B.strefy || []).map((s) => s.sala); for (const l of this.L) l.s = this.strefa(l.x, l.z);
    // lampy posortowane w kubełkach po strefach: postać przegląda tylko swoje pomieszczenie
    this.wS = this.S.map((_, i) => this.L.filter((l) => l.s === i)); this.poza = this.L.filter((l) => l.s < 0); this.naj = [null, null, null]; this.wag = [0, 0, 0];
  }
  strefa(x, z) { for (let i = 0; i < this.S.length; i++) { const s = this.S[i]; if (x >= s[0] && x <= s[2] && z >= s[1] && z <= s[3]) return i; } return -1; }
  _zbierz(L, x, y, z, blisko) { const N = this.naj, W = this.wag; for (const l of L) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (blisko && d2 > 12) continue; if (d2 > l.zas * l.zas * 2.2) continue; let w = l.moc / (1.5 + d2); if (dy < -0.4) w *= 0.45; for (let i = 0; i < ILE; i++) if (w > W[i]) { for (let j = ILE - 1; j > i; j--) { W[j] = W[j - 1]; N[j] = N[j - 1]; } W[i] = w; N[i] = l; break; } } }
  // p: środek postaci; wzgl: [r, g, b] — o ile lokalne światło różni się od tego przy graczu (kolor materiału); jasno: lokalna jasność z mapy światła;
  // sila: jak mocne ma być światło kierunkowe wobec rozproszonego
  ustaw(B, p, wzgl, jasno, dt, sila = 1.15, tlo = 0.62) {
    B.t -= dt; if (B.t <= 0 || B.nowy) {
      B.t = 0.22; const N = this.naj, W = this.wag; N[0] = N[1] = N[2] = null; W[0] = W[1] = W[2] = 0; const s = this.strefa(p.x, p.z); if (s >= 0) { this._zbierz(this.wS[s], p.x, p.y, p.z, false); this._zbierz(this.poza, p.x, p.y, p.z, true); } else this._zbierz(this.L, p.x, p.y, p.z, true);
      const sum = W[0] + W[1] + W[2]; for (let i = 0; i < ILE; i++) { const c = B.cel[i], l = N[i]; if (l) { c.p.set(l.x, l.y, l.z); c.k.set(l.r, l.g, l.b); c.w = W[i] / sum; } else c.w = 0; }
      B.wagaG = sum > 0 ? W[0] / sum : 0; if (N[0]) B.glowna.set(N[0].x, N[0].y, N[0].z);
    }
    const u = B.uni, a = B.nowy ? 1 : Math.min(1, dt * 5), ob = u.blObw.value; let ox = 0, oy = 0, oz = 0; B.nowy = false;
    for (let i = 0; i < ILE; i++) {
      const c = B.cel[i], P = u.blP.value[i], K = u.blK.value[i], m = c.w * sila * jasno; if (c.w > 0) P.lerp(c.p, a);
      const kx = Math.min(3, c.k.x * m / Math.max(0.12, wzgl[0])), ky = Math.min(3, c.k.y * m / Math.max(0.12, wzgl[1])), kz = Math.min(3, c.k.z * m / Math.max(0.12, wzgl[2])); K.x += (kx - K.x) * a; K.y += (ky - K.y) * a; K.z += (kz - K.z) * a;
      ox += c.k.x * c.w; oy += c.k.y * c.w; oz += c.k.z * c.w;
    }
    // światła klubu (reflektory z góry, parkiet od dołu) przychodzą już jako gotowe kolory w B.gora i B.dol
    const G = u.blGora.value, D = u.blDol.value; G.set(B.gora.x / Math.max(0.12, wzgl[0]), B.gora.y / Math.max(0.12, wzgl[1]), B.gora.z / Math.max(0.12, wzgl[2])); D.set(B.dol.x / Math.max(0.12, wzgl[0]), B.dol.y / Math.max(0.12, wzgl[1]), B.dol.z / Math.max(0.12, wzgl[2]));
    const jo = 0.3 * jasno; ob.set(ox * jo + B.gora.x * 0.5 + B.dol.x * 0.25, oy * jo + B.gora.y * 0.5 + B.dol.y * 0.25, oz * jo + B.gora.z * 0.5 + B.dol.z * 0.25); u.blPar.value.x = tlo;
  }
}
// Poświata wokół lamp i neonów: miękkie, dodawane krążki zawsze zwrócone do patrzącego (jedno wywołanie rysowania na wszystkie lampy).
export class Poswiaty {
  constructor(scena, lampy, { moc = 1, max = 96 } = {}) {
    const L = lampy.slice(0, max), g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); g.index = pl.index; g.setAttribute('position', pl.attributes.position); g.setAttribute('uv', pl.attributes.uv);
    const sr = new Float32Array(L.length * 4), ko = new Float32Array(L.length * 3); L.forEach((l, i) => { const j = Math.max(l.kol[0], l.kol[1], l.kol[2], 1e-3), m = Math.min(1, 0.35 + Math.sqrt(l.moc ?? 1) * 0.16); sr.set([l.x, l.y, l.z, 0.45 + 0.6 * m], i * 4); ko.set([l.kol[0] / j * m, l.kol[1] / j * m, l.kol[2] / j * m], i * 3); });
    g.setAttribute('sr', new THREE.InstancedBufferAttribute(sr, 4)); g.setAttribute('ko', new THREE.InstancedBufferAttribute(ko, 3)); g.instanceCount = L.length;
    this.moc = { value: moc }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { moc: this.moc }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 sr; attribute vec3 ko; uniform float moc; varying vec2 vU; varying vec3 vK;
      void main() { vec4 mv = viewMatrix * vec4(sr.xyz, 1.0); float d = -mv.z; mv.xy += position.xy * sr.w * 2.0; mv.z += min(0.15, d * 0.3);
        // z bliska poświata gaśnie, żeby nie zalewała całego widoku
        vK = ko * moc * smoothstep(0.5, 2.2, d) * (0.55 + 0.45 * smoothstep(22.0, 6.0, d)); vU = uv; gl_Position = projectionMatrix * mv; }`, fragmentShader: `varying vec2 vU; varying vec3 vK; void main() { float d = length(vU - 0.5) * 2.0, a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.7, 1.0, d)); gl_FragColor = vec4(vK * (a * 0.2 + pow(a, 6.0) * 0.14), 1.0);\n#include <colorspace_fragment>\n }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 47; this.mesh.matrixAutoUpdate = false; scena.add(this.mesh);
  }
}
