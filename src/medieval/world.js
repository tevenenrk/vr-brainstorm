import * as THREE from 'three';
import { mulberry32 } from '../terrain.js';
import { wypieczTeren, wypieczCienie, materialTerenu, materialWody, niebo } from './grunt.js';
import { Cienie } from './cienie.js';
import { Przyroda, budowle } from './przyroda.js';

// Pole bitwy 480 × 640 m (skala 1:400 -> 1,2 × 1,6 m na stole)
export const MW = 480, MD = 640;
export const MAP_SCALE = 1 / 400;
export const UNIT_K = 1.6;          // ludziki i drzewa przesadzone 1,6× (żeby były widoczne na stole)
export const BASE_Y = -14;
const RX = 150, RZ = 200, DX = MW / RX;

function noise(seed) {
  const rng = mulberry32(seed), v = new Float32Array(65536);
  for (let i = 0; i < v.length; i++) v[i] = rng() * 2 - 1;
  const at = (i, j) => v[((j & 255) << 8) | (i & 255)];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}
const fbm = (n, x, y, o) => { let a = 1, f = 1, s = 0, t = 0; for (let k = 0; k < o; k++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2.1; } return s / t; };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const POND = { x: 140, z: -60, r: 38 };
export const SLONCE = new THREE.Vector2(0.45, 0.35);      // o ile metrów w poziomie przesuwa się cień na metr wysokości (słońce stoi po stronie +x, +z)
const roadX = (z) => -60 + 45 * Math.sin(z / 110);

// potok: ze stawu na wschód, za krawędź mapy
export const potokZ = (x) => POND.z + 6 + 14 * Math.sin((x - POND.x) / 26) + 5 * Math.sin(x / 9);
// pola uprawne przy bokach mapy: środek, pół szerokości, pół długości, kąt, rodzaj (0 zboże, 1 zaorane, 2 zielone)
export const POLA = [[196, 118, 34, 40, 0.12, 0], [150, 172, 26, 24, 0.1, 1], [-206, -128, 26, 44, -0.08, 1], [-168, -172, 24, 26, -0.1, 0], [205, -232, 26, 34, 0.05, 2], [-208, 196, 24, 40, 0.06, 2]];
export const ZAGRODY = [[118, 118, 0.5], [104, 142, 2.2], [128, 146, -1.2], [-186, -66, 1.1], [-206, -56, -0.4], [-172, -84, 2.6]];      // chaty: x, z, obrót
export const WIEZA = [-172, 58], MLYN = [208, 62];
const wPolu = (x, z, zapas = 0) => { for (let i = 0; i < POLA.length; i++) { const [cx, cz, a, b, k] = POLA[i], c = Math.cos(k), s = Math.sin(k), u = (x - cx) * c - (z - cz) * s, v = (x - cx) * s + (z - cz) * c; if (Math.abs(u) < a + zapas && Math.abs(v) < b + zapas) return i; } return -1; };

export class Field {
  constructor(seed = 3) {
    this.n1 = noise(seed); this.n2 = noise(seed + 1); this.n3 = noise(seed + 2);
    this.NX = RX + 1; this.NZ = RZ + 1;
    // place pod budynkami są wyrównane
    this.place = [...ZAGRODY.map(([x, z]) => [x, z, 9]), [...WIEZA, 10], [...MLYN, 9]].map(([x, z, r]) => [x, z, r, this.surowy(x, z)]);
    this.przeszkody = [...ZAGRODY.map(([x, z]) => [x, z, 7.5]), [...WIEZA, 8.5], [...MLYN, 6]];
    this.h = new Float32Array(this.NX * this.NZ);
    for (let j = 0; j < this.NZ; j++) for (let i = 0; i < this.NX; i++) this.h[j * this.NX + i] = this.gen(-MW / 2 + i * DX, -MD / 2 + j * DX);
    this.group = new THREE.Group();
    this.build();
    this.przyroda = new Przyroda(this, { roadX, wPolu, potokZ, POND, POLA });
    this.cienie = new Cienie(this.tDane, MW, MD, SLONCE); this.group.add(this.cienie.siatka);
    this.budowle = budowle(this, { ZAGRODY, WIEZA, MLYN, POLA, roadX }); this.group.add(this.budowle.grupa);
  }

  surowy(x, z) {
    let h = 4 + fbm(this.n1, x / 160 + 4, z / 160, 4) * 14 + fbm(this.n2, x / 40, z / 40, 2) * 1.2;
    h += 10 * Math.exp(-(((x + 150) / 70) ** 2 + ((z - 40) / 90) ** 2));   // wzgórze
    h += 7 * Math.exp(-(((x - 160) / 60) ** 2 + ((z + 210) / 70) ** 2));
    // skarpy i garby: ostrzejsze załamania zboczy tam, gdzie teren się wznosi
    const g = fbm(this.n3, x / 55 + 9, z / 55, 3), str = sm(6, 13, h); h += str * (1 - Math.abs(g) * 3.2) * 1.5;
    return h;
  }
  gen(x, z) {
    let h = this.surowy(x, z);
    for (const [px, pz, r, ph] of this.place) { const d = Math.hypot(x - px, z - pz); if (d < r * 1.9) h += (ph - h) * (1 - sm(r * 0.85, r * 1.9, d)); }
    if (h < 1.4) h = 1.4 - 0.35 * (1 - Math.exp(-(1.4 - h)));       // bez przypadkowych kałuż
    // staw o nierównym brzegu i potok
    const kat = Math.atan2(z - POND.z, x - POND.x), R = POND.r * (1 + 0.1 * Math.sin(kat * 3 + 1) + 0.06 * Math.sin(kat * 5)), dp = Math.hypot(x - POND.x, z - POND.z) / R;
    h = h * sm(0.6, 1.35, dp) + (-2.8) * (1 - sm(0.6, 1.35, dp));
    if (x > POND.x) { const dd = Math.abs(z - potokZ(x)); if (dd < 26) { const k = 1 - sm(2.2, 9 + 7 * sm(3, 9, h), dd); h = Math.min(h, h * (1 - k) + (-0.75) * k); } }
    // droga wcina się w teren: koleiny i nasyp po bokach
    const dr = Math.abs(x - roadX(z)); if (dr < 9) h -= 0.45 * (1 - sm(2.6, 5.5, dr)) - 0.18 * Math.exp(-((dr - 6) ** 2) / 2);
    return h + this.n3(x / 7, z / 7) * 0.22 * sm(0.8, 2.5, h);
  }
  forest(x, z) { return fbm(this.n2, x / 120 + 7, z / 120 - 3, 3) > 0.4 && Math.abs(z) < 240 && wPolu(x, z, 4) < 0 && !this.przyZabudowie(x, z, 14); }
  przyZabudowie(x, z, r) { for (const [px, pz, pr] of this.przeszkody) if (Math.hypot(x - px, z - pz) < pr + r) return true; return false; }

  heightAt(x, z) {
    let fx = (x + MW / 2) / DX, fz = (z + MD / 2) / DX;
    fx = Math.min(RX - 1e-4, Math.max(0, fx)); fz = Math.min(RZ - 1e-4, Math.max(0, fz));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, H = this.h, n = this.NX;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  surfaceAt(x, z) { return Math.max(this.heightAt(x, z), 0); }
  inside(x, z) { return Math.abs(x) < MW / 2 && Math.abs(z) < MD / 2; }
  water(x, z) { return this.heightAt(x, z) < 0.2; }

  raycast(o, d) {
    let t0 = 0, t1 = 1e6;
    for (const [oo, dd, lo, hi] of [[o.x, d.x, -MW / 2, MW / 2], [o.y, d.y, BASE_Y, 200], [o.z, d.z, -MD / 2, MD / 2]]) {
      if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return null; continue; }
      let a = (lo - oo) / dd, b = (hi - oo) / dd; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (t1 < t0) return null;
    let prev = t0;
    for (let t = t0; t <= t1 + 1; t += 1) {
      const tt = Math.min(t, t1);
      if (o.y + d.y * tt <= this.surfaceAt(o.x + d.x * tt, o.z + d.z * tt)) {
        let a = prev, b = tt;
        for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.surfaceAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        const x = o.x + d.x * b, z = o.z + d.z * b;
        return new THREE.Vector3(x, this.surfaceAt(x, z), z);
      }
      prev = tt;
      if (tt >= t1) break;
    }
    return null;
  }

  build() {
    const NX = this.NX, NZ = this.NZ, H = this.h;
    // normalne liczone z całej siatki, a sama siatka pocięta na kawałki (poza widokiem nie są rysowane)
    const nor = (i, j) => { const l = H[j * NX + Math.max(0, i - 1)], r = H[j * NX + Math.min(NX - 1, i + 1)], u = H[Math.max(0, j - 1) * NX + i], d = H[Math.min(NZ - 1, j + 1) * NX + i], x = l - r, y = 2 * DX, z = u - d, q = 1 / Math.hypot(x, y, z); return [x * q, y * q, z * q]; };
    // Na stole: cała ziemia jednym poleceniem, co drugi punkt siatki (4 razy mniej trójkątów; rzeźbę i cienie niesie malowany obrazek).
    // Widok żołnierza i mocne powiększenie: kawałki, blisko pełna siatka, dalej ta sama uproszczona. Fartuch na brzegach kawałków zakrywa szpary.
    this.grunt = materialTerenu(); this.kawalki = []; const KX = 3, KZ = 4, sx = RX / KX, sz = RZ / KZ, FARTUCH = 2.5;
    const nx2 = RX / 2 + 1, nz2 = RZ / 2 + 1, siatka = (nx, nz, krok, i0, j0, fart) => {
      const bok = fart ? 2 * (nx + nz) : 0, n = nx * nz + bok, pos = new Float32Array(n * 3), no = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
      const pkt = (i, j, nizej) => { const I = i0 + i * krok, J = j0 + j * krok; pos.set([-MW / 2 + I * DX, H[J * NX + I] - nizej, -MD / 2 + J * DX], o * 3); no.set(nor(I, J), o * 3); uv[o * 2] = I / RX; uv[o * 2 + 1] = J / RZ; return o++; };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) pkt(i, j, 0);
      const brzeg = []; if (fart) { const L = (m, f) => { const l = []; for (let q = 0; q < m; q++) { const [i, j] = f(q); l.push([j * nx + i, pkt(i, j, FARTUCH)]); } brzeg.push(l); }; L(nx, (q) => [q, nz - 1]); L(nx, (q) => [nx - 1 - q, 0]); L(nz, (q) => [nx - 1, nz - 1 - q]); L(nz, (q) => [0, q]); }
      const spis = (skok) => { const q = []; for (let j = 0; j + skok < nz; j += skok) for (let i = 0; i + skok < nx; i += skok) { const p = j * nx + i, r = p + skok, s = p + skok * nx, t = s + skok; q.push(p, s, r, r, s, t); } for (const l of brzeg) for (let k = 0; k + skok < l.length; k += skok) { const [p, p2] = l[k], [r, r2] = l[k + skok]; q.push(p, p2, r, r, p2, r2); } return new THREE.BufferAttribute(new Uint16Array(q), 1); };
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return { g, spis };
    };
    { const { g, spis } = siatka(nx2, nz2, 2, 0, 0, false); g.setIndex(spis(1)); this.ziemia = new THREE.Mesh(g, this.grunt); this.group.add(this.ziemia); }
    for (let kz = 0; kz < KZ; kz++) for (let kx = 0; kx < KX; kx++) {
      const { g, spis } = siatka(sx + 1, sz + 1, 1, kx * sx, kz * sz, true), gd = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) gd.setAttribute(k, g.attributes[k]); g.setIndex(spis(1)); gd.setIndex(spis(2));
      const m = new THREE.Mesh(g, this.grunt); m.visible = false; this.group.add(m); this.kawalki.push({ m, g, gd, x: -MW / 2 + (kx + 0.5) * sx * DX, z: -MD / 2 + (kz + 0.5) * sz * DX, a: sx * DX / 2, b: sz * DX / 2 });
    }
    // mapa pomocnicza dla karty graficznej: wysokość, las, pole, odległość od drogi
    const D = new Uint16Array(NX * NZ * 4), hf = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = -MW / 2 + i * DX, z = -MD / 2 + j * DX, k = (j * NX + i) * 4; D[k] = hf(H[j * NX + i]); D[k + 1] = hf(Math.min(1, Math.max(0, (fbm(this.n2, x / 120 + 7, z / 120 - 3, 3) - 0.34) * 9)) * (this.forest(x, z) || Math.abs(z) < 236 ? 1 : 0) * (wPolu(x, z, 3) < 0 && !this.przyZabudowie(x, z, 12) ? 1 : 0)); D[k + 2] = hf(this.przyZabudowie(x, z, 3) ? 1 : 0); D[k + 3] = hf(0); }
    this.tDane = new THREE.DataTexture(D, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); this.tDane.minFilter = this.tDane.magFilter = THREE.LinearFilter; this.tDane.needsUpdate = true;
    // woda: jedna płaska siatka nad stawem i potokiem; głębokość bierze z mapy wysokości
    this.woda = materialWody(this.tDane, MW, MD); const x0 = POND.x - POND.r * 1.35, z0 = POND.z - POND.r * 1.35, x1 = MW / 2, z1 = POND.z + POND.r * 1.35;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), this.woda); w.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); this.woda.uniforms.srodek.value.set((x0 + x1) / 2, (z0 + z1) / 2); w.renderOrder = 1; this.group.add(w);
    this.group.add(this.brzegi(nor));
    const slab = new THREE.Mesh(new THREE.BoxGeometry(MW + 14, 6, MD + 14), new THREE.MeshLambertMaterial({ color: 0x2b3036 }));
    slab.position.y = BASE_Y - 3; this.group.add(slab);
    this.glowMaterial = new THREE.MeshBasicMaterial({ color: 0xffc860, toneMapped: false });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(MW + 16, 1.2, MD + 16), this.glowMaterial);
    rim.position.y = BASE_Y - 6.6; this.group.add(rim);
    this.okolica = this.zrobOkolice(); this.okolica.visible = false; this.group.add(this.okolica);
  }
  // przekrój ziemi na brzegach makiety: darń, glina, kamienie, skała
  brzegi() {
    const pos = [], col = [], idx = [], W = [[0, 0.2, 0.26, 0.1], [0.5, 0.2, 0.15, 0.09], [1.6, 0.3, 0.21, 0.13], [4.5, 0.42, 0.29, 0.17], [8, 0.34, 0.27, 0.2], [99, 0.2, 0.19, 0.19]], N = this.NX, n3 = this.n3;
    const pas = (pkt, nx, nz) => { const od = pos.length / 3; pkt.forEach(([x, z, h], i) => { for (const [g, r, gg, b] of W) { const f = 1 + 0.25 * n3(i * 0.45 + nx * 9, g * 1.7 + nz * 5), y = g === 99 ? BASE_Y : Math.max(BASE_Y + 0.5, h - g * (1 + 0.25 * n3(i * 0.17, g))); pos.push(x + nx * 0.02, y, z + nz * 0.02); col.push(r * f, gg * f, b * f); } }); for (let i = 0; i < pkt.length - 1; i++) for (let k = 0; k < W.length - 1; k++) { const a = od + i * W.length + k, b = a + W.length; idx.push(a, a + 1, b, b, a + 1, b + 1); } };
    const P = (i, j) => [-MW / 2 + i * DX, -MD / 2 + j * DX, this.h[j * N + i]], A = (n, f) => Array.from({ length: n }, (_, k) => f(k));
    pas(A(this.NX, (i) => P(i, RZ)), 0, 1); pas(A(this.NX, (i) => P(RX - i, 0)), 0, -1); pas(A(this.NZ, (j) => P(RX, RZ - j)), 1, 0); pas(A(this.NZ, (j) => P(0, j)), -1, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  // widok żołnierza: wzgórza, pola i lasy za krawędzią mapy aż po horyzont
  zrobOkolice() {
    const katy = []; for (let i = 0; i < 128; i++) katy.push((i / 128) * 6.28318); for (const s of [1, -1]) for (const t of [1, -1]) katy.push((Math.atan2(t * MD, s * MW) + 6.28318) % 6.28318); katy.sort((a, b) => a - b);
    const R = [0, 7, 20, 45, 90, 160, 260, 400, 600, 850], pos = [], col = [], idx = [], c = new THREE.Color(), t = new THREE.Color(), M = katy.length;
    for (const a of katy) {
      const co = Math.cos(a), si = Math.sin(a), rb = Math.min(MW / 2 / Math.abs(co || 1e-9), MD / 2 / Math.abs(si || 1e-9)), bx = co * rb, bz = si * rb, h0 = this.heightAt(bx, bz);
      for (const r of R) {
        const x = co * (rb + r), z = si * (rb + r), k = sm(0, 110, r), las = fbm(this.n2, x / 130 + 3, z / 130 + 8, 3) > 0.12 && r > 30, wz = 6 + fbm(this.n1, x / 210, z / 210, 3) * 26 + sm(200, 850, r) * 55 * (0.6 + 0.6 * this.n1(a * 2.2 + 5, 3));
        pos.push(x, h0 * (1 - k) + wz * k + (las ? 9 : 0) + (r > 0 ? this.n3(x / 14, z / 14) * (las ? 3 : 0.6) : 0), z);
        if (las) c.setRGB(0.07, 0.13, 0.05); else { const p = this.n3(Math.floor(x / 70) + 0.5, Math.floor(z / 60) + 0.5); c.setRGB(0.17, 0.25, 0.075); if (p > 0.35) c.lerp(t.setRGB(0.42, 0.34, 0.13), 0.7); else if (p < -0.45) c.lerp(t.setRGB(0.2, 0.14, 0.08), 0.6); } c.multiplyScalar(1 + this.n2(x / 11, z / 11) * 0.16); col.push(c.r, c.g, c.b);
      }
    }
    const n = R.length; for (let i = 0; i < M; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = ((i + 1) % M) * n + k; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const G = new THREE.Group(), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; G.add(m); this.kopula = niebo(); this.kopula.userData.rusza = true; G.add(this.kopula); return G;
  }
  // malowanie ziemi na karcie graficznej (raz, przy starcie) — bez obciążania procesora gogli
  wypiecz(renderer) {
    const cienie = wypieczCienie(renderer, this.tDane, { MW, MD, slonce: SLONCE, siatki: [...this.przyroda.R.filter((r) => r.k !== 'krzak').map((r) => r.lo), ...this.budowle.grupa.children.filter((m) => m.isMesh)] });
    this.grunt.map = wypieczTeren(renderer, this.tDane, { MW, MD, POLA, POND }, cienie); cienie.dispose(); this.grunt.needsUpdate = true; this.kopula.wypiecz(renderer); this.przyroda.gotowaMapa();
  }
  // co klatkę; oko: położenie kamery na mapie, blisko: widok 1:1 (trawa pod nogami, dokładne drzewa)
  // gesto: makieta mocno powiększona — ziemia w kawałkach, dokładna w pobliżu oka
  update(oko, blisko, dt, gesto = blisko) {
    this.ziemia.visible = !gesto;
    for (const k of this.kawalki) { k.m.visible = gesto; if (!gesto) continue; const dx = Math.max(0, Math.abs(oko.x - k.x) - k.a), dz = Math.max(0, Math.abs(oko.z - k.z) - k.b), g = dx * dx + dz * dz < (k.m.geometry === k.g ? 4900 : 3600) ? k.g : k.gd; if (k.m.geometry !== g) k.m.geometry = g; }
    this.czas = (this.czas || 0) + dt; this.woda.uniforms.t.value = this.czas; this.okolica.visible = blisko; if (blisko) this.kopula.position.copy(oko); this.przyroda.update(oko, blisko, dt, this.czas); this.budowle.update(dt);
  }
  odepchnij(s) { const P = this.przeszkody; for (let i = 0; i < P.length; i++) { const x = P[i][0], z = P[i][1], r = P[i][2]; const dx = s.x - x, dz = s.z - z; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; const d = Math.hypot(dx, dz) || 1; if (d < r) { s.x = x + (dx / d) * r; s.z = z + (dz / d) * r; } } }
}
