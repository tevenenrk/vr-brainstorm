import * as THREE from 'three';

// Wspólna tekstura szumów (kafelkowa): R — chmurzasty, G — odległość od krawędzi komórek (pęknięcia), B — drugi chmurzasty, A — drobne ziarno.
// Czytanie z tekstury jest dużo tańsze niż liczenie szumu w każdym pikselu, a z daleka samo się wygładza.
let tex = null;
export function szumTex() {
  if (tex) return tex; const n = 256, d = new Uint8Array(n * n * 4); let s = 9; const los = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const warstwy = (q0, ile) => Array.from({ length: ile }, (_, k) => { const q = q0 << k; return { q, v: Float32Array.from({ length: q * q }, los) }; }), A = warstwy(4, 6), B = warstwy(4, 5), C = warstwy(32, 3);
  const fbm = (L, x, y) => { let a = 0, w = 1, sm = 0; for (const { q, v } of L) { const u = x * q, t = y * q, i = u | 0, j = t | 0, f = u - i, g = t - j, fx = f * f * (3 - 2 * f), gy = g * g * (3 - 2 * g), i1 = (i + 1) % q, j1 = ((j + 1) % q) * q, j0 = (j % q) * q; a += w * ((v[j0 + i % q] * (1 - fx) + v[j0 + i1] * fx) * (1 - gy) + (v[j1 + i % q] * (1 - fx) + v[j1 + i1] * fx) * gy); sm += w; w *= 0.55; } return a / sm; };
  const K = 9, P = Array.from({ length: K * K }, () => [los(), los()]), b = (v) => Math.max(0, Math.min(255, v * 255));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, u = x * K + (fbm(A, x, y) - 0.5) * 0.9, t = y * K + (fbm(B, x, y) - 0.5) * 0.9, ci = Math.floor(u), cj = Math.floor(t); let d1 = 9, d2 = 9;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = P[((cj + q + K) % K) * K + ((ci + p + K) % K)], r = Math.hypot(ci + p + c[0] - u, cj + q + c[1] - t); if (r < d1) { d2 = d1; d1 = r; } else if (r < d2) d2 = r; }
    const k = (j * n + i) * 4; d[k] = b((fbm(A, x, y) - 0.5) * 1.75 + 0.5); d[k + 1] = b((d2 - d1) * 1.3); d[k + 2] = b((fbm(B, x, y) - 0.5) * 1.75 + 0.5); d[k + 3] = b((fbm(C, x, y) - 0.5) * 1.8 + 0.5);
  }
  tex = new THREE.DataTexture(d, n, n); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
export const U_SZUM = { szum: { value: null } };
export const uszum = (u = {}) => { U_SZUM.szum.value ??= szumTex(); return Object.assign(u, U_SZUM); };
// żar: od czerni przez czerwień i pomarańcz do bieli
export const ZAR = 'vec3 zar(float f){ f = clamp(f, 0.0, 1.0); return vec3(1.0, 0.0, 0.0) * smoothstep(0.0, 0.35, f) * 0.85 + vec3(0.25, 0.43, 0.03) * smoothstep(0.22, 0.75, f) + vec3(0.1, 0.42, 0.42) * smoothstep(0.68, 1.0, f); }';
// kolor dodany do obrazu, alfa bez zmian (w MR świeci na obrazie z kamer)
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
// światło + przysłanianie w jednym: kolor już pomnożony, alfa zasłania to, co za spodem (dym, osmalenie — także na obrazie z kamer)
export const PRZED = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

// Cząstki: języki ognia (0), iskry (1), dym (2), światełka (3). Jedno polecenie rysowania na cały zbiór.
export class Czastki {
  constructor(N, kolejnosc = 22) {
    this.N = N; this.i = 0; this.P = Array.from({ length: N }, () => ({ life: 0 })); const g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.dat = new Float32Array(N * 4); this.kol = new Float32Array(N * 4);
    for (const [k, a, n] of [['position', this.pos, 3], ['dat', this.dat, 4], ['kol', this.kol, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
    this.uni = uszum({ scale: { value: 800 }, moc: { value: 1 } });
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uni, ...PRZED,
      vertexShader: 'attribute vec4 dat, kol; uniform float scale; varying vec4 vD, vK; void main(){ vD = dat; vK = kol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(600.0, dat.x * scale / max(0.08, -mv.z)); gl_Position = projectionMatrix * mv; if (dat.w > 1.5) vK.a *= smoothstep(0.15, 0.7, -mv.z); }',
      fragmentShader: `uniform sampler2D szum; uniform float moc; varying vec4 vD, vK; ${ZAR}
        void main(){
          vec2 q = gl_PointCoord - 0.5; q.y = -q.y; float wiek = vD.y, s = vD.z, typ = vD.w;
          if (typ < 0.5) {
            float h = q.y + 0.46; if (h <= 0.0) discard; float fala = (texture2D(szum, vec2(s * 3.0 + h * 0.16, s * 7.0 - wiek * 0.42)).b - 0.5) * h * 0.55; float x = abs(q.x + fala), sz = 0.29 * sqrt(clamp(h / 0.2, 0.0, 1.0)) * pow(max(0.0, 1.0 - h), 0.8); float k = 1.0 - x / max(0.001, sz); if (k <= 0.0) discard;
            float n = texture2D(szum, vec2((q.x + fala) * 0.55 + s * 7.0, q.y * 0.26 + s * 3.0 - wiek * 0.34)).r, m = texture2D(szum, vec2(q.x * 1.3 + s, q.y * 0.6 - wiek * 0.7)).a;
            float f = smoothstep(wiek * 0.75, wiek * 0.75 + 0.5, k * (0.15 + 1.25 * n + 0.3 * m) * (1.15 - h * 0.45)) * smoothstep(0.0, 0.14, wiek) * smoothstep(0.0, 0.16, h);
            gl_FragColor = vec4(zar(f * (0.9 - wiek * 0.5)) * vK.rgb * f * vK.a * moc * 0.8, 0.0);
          } else if (typ < 1.5 || typ > 2.5) { float r = length(q) * 2.0, a = max(0.0, 1.0 - r); gl_FragColor = vec4(vK.rgb * (a * a + smoothstep(0.75, 1.0, a)) * vK.a * moc, 0.0); }
          else { float r = length(q) * 2.0; if (r >= 1.0) discard; float n = texture2D(szum, q * 0.42 + vec2(s * 5.0, s * 9.0 + wiek * 0.12)).b, a = smoothstep(0.0, 0.75, (1.0 - r) * (0.4 + 1.2 * n)) * vK.a; gl_FragColor = vec4(vK.rgb * a, a); }
        }` })); this.points.frustumCulled = false; this.points.renderOrder = kolejnosc;
  }
  // o: { x,y,z, vx,vy,vz, life, s, typ, r,g,b,a, unos (przyspieszenie w górę), opor, wzrost (dym) }
  dodaj(o) { const p = this.P[this.i]; this.i = (this.i + 1) % this.N; Object.assign(p, { vx: 0, vy: 0, vz: 0, typ: 0, r: 1, g: 1, b: 1, a: 1, unos: 0.8, opor: 0, wzrost: 1, miota: 0.8, z0: Math.random() }, o); p.max = p.life; return p; }
  czysc() { for (const p of this.P) p.life = 0; this.points.geometry.setDrawRange(0, 0); }
  update(dt, scale) {
    this.uni.scale.value = scale; let i = 0; const { pos, dat, kol } = this;
    for (const p of this.P) {
      if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue; const t = 1 - p.life / p.max; p.vy += p.unos * dt; p.vx += (Math.random() - 0.5) * p.miota * dt * 2; p.vz += (Math.random() - 0.5) * p.miota * dt * 2; if (p.opor) { const k = Math.exp(-p.opor * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const a = i * 3, b = i * 4; pos[a] = p.x; pos[a + 1] = p.typ === 0 ? p.y + p.s * 0.62 * (0.75 + 0.6 * t) : p.y; pos[a + 2] = p.z; dat[b] = p.typ === 2 ? p.s * (1 + t * p.wzrost) : p.typ === 0 ? p.s * 1.7 * (0.75 + 0.6 * t) : p.s; dat[b + 1] = t; dat[b + 2] = p.z0; dat[b + 3] = p.typ;
      kol[b] = p.r; kol[b + 1] = p.g; kol[b + 2] = p.b; kol[b + 3] = p.a * (p.typ === 0 ? 1 : p.typ === 1 ? (1 - t) * (0.7 + 0.3 * Math.sin(p.life * 31 + p.z0 * 40)) : Math.sin(Math.PI * Math.min(1, Math.sqrt(t))) ); i++;
    }
    const g = this.points.geometry; g.setDrawRange(0, i); this.points.visible = i > 0; if (!i) return; for (const [k, n] of [['position', 3], ['dat', 4], ['kol', 4]]) { const A = g.attributes[k]; A.clearUpdateRanges(); A.addUpdateRange(0, i * n); A.needsUpdate = true; }
  }
}
