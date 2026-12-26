import * as THREE from 'three';

// Cienie całej miejscowości w jednej małej teksturze (siatka 2 m): R — do jakiej wysokości sięga w tym miejscu cień, G — przyciemnienie przy ścianach.
// Punkt jest w cieniu, gdy leży niżej niż ta wysokość, więc jeden odczyt wystarcza dla ziemi, ścian, drzew i drobiazgów.
// Po zawaleniu budynku albo drzewa cień przeliczany jest po kawałku, kilka kolumn na klatkę.
const R = 2, SKALA = 48, KROK = 24000;      // KROK: ile pól na klatkę
export class Cienie {
  constructor({ x0, z0, x1, z1, slonce }) {
    this.x0 = x0; this.z0 = z0; this.nx = Math.round((x1 - x0) / R); this.nz = Math.round((z1 - z0) / R); const n = this.nx * this.nz;
    this.wys = new Float32Array(n); this.drz = new Float32Array(n); this.kto = new Int32Array(n).fill(-1); this.E = new Float32Array(n); this.dane = new Uint8Array(n * 2);
    const l = Math.hypot(slonce[0], slonce[2]); this.sx = slonce[0] / l; this.sz = slonce[2] / l; this.spad = slonce[1] / l;
    this.tex = new THREE.DataTexture(this.dane, this.nx, this.nz, THREE.RGFormat, THREE.UnsignedByteType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1;
    this.uni = { cienT: { value: this.tex }, cienO: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) } }; this.kol = -1; this.zn = null;
  }
  idx(x, z) { const i = Math.floor((x - this.x0) / R), j = Math.floor((z - this.z0) / R); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  // wierzch stojącej części budynku nad polem siatki budynku
  wierzch(c, b, ix, iz) { for (let y = b.ny - 1; y >= 0; y--) { const id = c.idAt(b, ix, y, iz); if (id >= 0 && c.st[id] === 0) return b.y0 + (y + 1) * 3.6 + (b.dach ? 2 : 0); } return 0; }
  zbuduj(c, drzewa) {
    this.city = c; this.wys.fill(0); this.drz.fill(0); this.kto.fill(-1); const wl = new Int32Array(this.wys.length).fill(-1);
    for (const b of c.buildings) {
      const L = [], q = b.box; b.cienW = new Float32Array(b.nx * b.nz); for (let k = 0; k < b.cienW.length; k++) b.cienW[k] = this.wierzch(c, b, k % b.nx, (k / b.nx) | 0);
      for (let z = q.min.z - 1; z < q.max.z + R; z += R) for (let x = q.min.x - 1; x < q.max.x + R; x += R) {
        const k = this.idx(x, z); if (k < 0) continue; const cx = this.x0 + (k % this.nx + 0.5) * R, cz = this.z0 + (Math.floor(k / this.nx) + 0.5) * R, i = Math.floor((cx * b.ca + cz * b.sa - b.x0) / 4), j = Math.floor((cz * b.ca - cx * b.sa - b.z0) / 4);
        if (i < 0 || j < 0 || i >= b.nx || j >= b.nz) continue; const m = j * b.nx + i; if (b.cienW[m] <= this.wys[k]) continue;
        this.wys[k] = b.cienW[m]; wl[k] = b.id; L.push(k, m);
      }
      b.cienK = L;
    }
    for (const b of c.buildings) { const L = b.cienK, o = []; for (let i = 0; i < L.length; i += 2) if (wl[L[i]] === b.id) o.push(L[i], L[i + 1]); b.cienK = Int32Array.from(o); }
    if (drzewa) { this.dl = new Map(); for (let i = 0; i < drzewa.n; i++) { const h = drzewa.wys(i), r = drzewa.prom(i), L = []; for (let z = -r; z <= r; z += R) for (let x = -r; x <= r; x += R) { if (x * x + z * z > r * r) continue; const k = this.idx(drzewa.x[i] + x, drzewa.z[i] + z); if (k >= 0 && h > this.drz[k]) { this.drz[k] = h; this.kto[k] = i; L.push(k); } } this.dl.set(i, L); } }
    this.ao(0, 0, this.nx, this.nz); this.zn = null; this.start([0, 0, this.nx - 1, this.nz - 1]); while (this.kol >= 0) this.kolumny(1e9); this.tex.needsUpdate = true;
  }
  // przyciemnienie przy ścianach: ile zabudowanych pól jest dookoła
  ao(i0, j0, i1, j1) {
    const { nx, nz, wys, dane } = this;
    for (let j = Math.max(0, j0); j < Math.min(nz, j1); j++) for (let i = Math.max(0, i0); i < Math.min(nx, i1); i++) { let n = 0; for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) if (wys[b * nx + a] > 2) n++; dane[(j * nx + i) * 2 + 1] = n * 28; }
  }
  zmien(b) {
    if (!b.cienK) return; let zm = false, W = b.cienW;
    for (let k = 0; k < W.length; k++) { if (!W[k]) continue; const h = this.wierzch(this.city, b, k % b.nx, (k / b.nx) | 0); if (h !== W[k]) { W[k] = h; zm = true; } } if (!zm) return;
    let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1; const K = b.cienK;
    for (let q = 0; q < K.length; q += 2) { const k = K[q], h = W[K[q + 1]]; if (this.wys[k] === h) continue; if (h <= 2 && this.wys[k] > 2) { const i = k % this.nx, j = (k / this.nx) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } this.wys[k] = h; }
    if (i1 >= 0) this.ao(i0 - 1, j0 - 1, i1 + 2, j1 + 2); const q = b.box; this.brudne(q.min.x, q.min.z, q.max.x, q.max.z);
  }
  drzewo(i) { const L = this.dl && this.dl.get(i); if (!L) return; for (const k of L) if (this.kto[k] === i) { this.drz[k] = 0; this.kto[k] = -1; } const x = this.city ? L[0] % this.nx * R + this.x0 : 0, z = this.city ? ((L[0] / this.nx) | 0) * R + this.z0 : 0; this.brudne(x - 8, z - 8, x + 16, z + 16); }
  // prostokąt, w którym coś się zmieniło, powiększony o najdłuższy możliwy cień
  brudne(x0, z0, x1, z1) {
    const l = SKALA / this.spad, dx = -this.sx * l, dz = -this.sz * l, g = (v, a, n) => Math.max(0, Math.min(n - 1, Math.floor((v - a) / R))), o = [g(x0 + Math.min(0, dx) - 4, this.x0, this.nx), g(z0 + Math.min(0, dz) - 4, this.z0, this.nz), g(x1 + Math.max(0, dx) + 4, this.x0, this.nx), g(z1 + Math.max(0, dz) + 4, this.z0, this.nz)], q = this.zn;
    this.zn = q ? [Math.min(q[0], o[0]), Math.min(q[1], o[1]), Math.max(q[2], o[2]), Math.max(q[3], o[3])] : o;
  }
  // okno przemiatania: [od kolumny, do kolumny) w kierunku od słońca i zakres w poprzek
  start(o) { const poX = Math.abs(this.sx) >= Math.abs(this.sz), n1 = poX ? this.nx : this.nz, zn = (poX ? this.sx : this.sz) < 0 ? 1 : -1, a = poX ? o[0] : o[1], b = poX ? o[2] : o[3]; this.kol = zn > 0 ? a : n1 - 1 - b; this.kon = zn > 0 ? b + 1 : n1 - a; this.j0 = poX ? o[1] : o[0]; this.j1 = (poX ? o[3] : o[2]) + 1; }
  // przemiatanie od strony słońca: cień opada wraz z odległością, brzeg z czasem mięknie
  kolumny(ile) {
    const { nx, nz, wys, drz, E, dane, sx, sz } = this, poX = Math.abs(sx) >= Math.abs(sz), n1 = poX ? nx : nz, n2 = poX ? nz : nx, d1 = poX ? 1 : nx, d2 = poX ? nx : 1, g = poX ? sx : sz, b = (poX ? sz : sx) / Math.abs(g), sp = R * Math.hypot(1, b) * this.spad, zn = g < 0 ? 1 : -1, bi = Math.floor(b), f = b - bi;
    for (const kon = Math.min(this.kon, this.kol + Math.max(1, Math.ceil(ile / (this.j1 - this.j0)))); this.kol < kon; this.kol++) {
      const a = zn > 0 ? this.kol : n1 - 1 - this.kol, p = a - zn;
      for (let j = this.j0; j < this.j1; j++) {
        let s = 0; const q = j + bi; if (this.kol > 0 && q >= 0 && q + 1 < n2) { const u = p * d1 + q * d2; s = E[u] * (1 - f) + E[u + d2] * f - sp; if (s < 0) s = 0; }
        const k = a * d1 + j * d2; dane[k * 2] = s * 255 / SKALA; const w = wys[k] > drz[k] ? wys[k] : drz[k]; E[k] = s > w ? s : w;
      }
    }
    if (this.kol >= this.kon) this.kol = -1;
  }
  update() {
    if (this.kol < 0 && this.zn) { this.start(this.zn); this.zn = null; }
    if (this.kol >= 0) { this.kolumny(KROK); if (this.kol < 0) this.tex.needsUpdate = true; }
  }
  // dokłada cień do materiału; wPikselu: ziemia (duże trójkąty), inaczej odczyt w wierzchołku
  naMat(mat, { wPikselu = false, sciana = false, moc = 0.86 } = {}) {
    wPikselu ||= sciana;      // ściana: duża płaszczyzna pionowa, cień czytany tuż przed licem
    const st = mat.onBeforeCompile, uni = this.uni, licz = `smoothstep(0.1, 1.1, cH) * smoothstep(-0.9, 0.7, cH - cY) * ${moc.toFixed(2)}`;
    mat.onBeforeCompile = (sh, r) => {
      if (st) st.call(mat, sh, r); Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${wPikselu ? 'varying vec3 vCw;' : 'varying vec3 vCi; uniform sampler2D cienT; uniform vec4 cienO;'}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\ncw = modelMatrix * cw; ${wPikselu ? (sciana ? 'vec3 cn = inverseTransformDirection(transformedNormal, viewMatrix); vCw = cw.xyz + vec3(cn.x, 0.0, cn.z) * 1.7;' : 'vCw = cw.xyz;') : 'vec3 cn = inverseTransformDirection(transformedNormal, viewMatrix); vec4 ct = texture2D(cienT, (cw.xz + cn.xz * 1.7 - cienO.xy) * cienO.zw); vCi = vec3(ct.r * 48.0, cw.y, ct.g);'} }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${wPikselu ? 'varying vec3 vCw; uniform sampler2D cienT; uniform vec4 cienO;' : 'varying vec3 vCi;'}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ ${wPikselu ? 'vec2 cp = (vCw.xz - cienO.xy) * cienO.zw; vec4 ct = texture2D(cienT, cp); cp = abs(cp - 0.5); ct *= smoothstep(0.5, 0.485, max(cp.x, cp.y)); float cH = ct.r * 48.0, cY = max(vCw.y, 0.0), cA = ct.g' + (sciana ? ' * smoothstep(3.0, 0.0, vCw.y);' : ';') : 'float cH = vCi.x, cY = max(vCi.y, 0.0), cA = vCi.z * smoothstep(3.0, 0.0, vCi.y);'} float ci = ${licz}; reflectedLight.directDiffuse *= 1.0 - ci; reflectedLight.indirectDiffuse *= (1.0 - 0.16 * ci) * (1.0 - 0.42 * cA); }`);
    };
    const k = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => `${k}|cien${wPikselu}${sciana}${moc}`; mat.needsUpdate = true; return mat;
  }
}
