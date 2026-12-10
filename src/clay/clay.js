import * as THREE from 'three';

// Plastelina jako pole gęstości na siatce punktów (N³, krok H metrów). Powierzchnia (gęstość 0,5) jest
// wyciągana metodą „surface nets” w kawałkach 8³ komórek — po zmianie przeliczane są tylko brudne kawałki.
// Operacje w układzie siatki (jednostka = komórka):
//  - push: kula narzędzia (palec, dłoń) wypiera plastelinę; wyparta masa ląduje tuż za brzegiem kuli (wał wokół wgniecenia),
//  - grab: chwyt zabiera grudkę, między miejscem chwytu a dłonią rozciąga się szyjka, która cienieje i pęka,
//  - smooth, add, paint — wygładzanie, dokładanie, malowanie.
export const N = 80, H = 0.005, CS = 8, NC = Math.ceil((N - 1) / CS);
export const PALETTE = [0xd8402c, 0xf08a24, 0xf2cf3a, 0x58a845, 0x2f74c8, 0x8a4cc0, 0xf0ece0, 0x8a5634, 0xf08cb4, 0x2a2a2e];
const PAL = PALETTE.map((c) => new THREE.Color(c).convertSRGBToLinear());
const ISO = 0.5;
const ix = (i, j, k) => i + N * (j + N * k);
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

export class Clay {
  constructor(parent, material) {
    this.D = new Float32Array(N * N * N); this.C = new Uint8Array(N * N * N);
    this.tmpD = new Float32Array(N * N * N); this.tmpC = new Uint8Array(N * N * N);
    this.group = new THREE.Group(); parent.add(this.group);
    this.mat = material;
    this.chunks = new Array(NC * NC * NC).fill(null);
    this.dirty = new Uint8Array(NC * NC * NC);
    this.undo = [];
  }
  // lokalne metry (względem środka podstawy) ↔ siatka
  toGrid(p, out = new THREE.Vector3()) { return out.set(p.x / H + N / 2, p.y / H + 1, p.z / H + N / 2); }
  toLocal(g, out = new THREE.Vector3()) { return out.set((g.x - N / 2) * H, (g.y - 1) * H, (g.z - N / 2) * H); }

  // ---------- kształty ----------
  clear() { this.D.fill(0); this.markAll(); }
  sdfFill(f, color) {
    const D = this.D, C = this.C;
    for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const s = f(i, j, k); if (s >= 1.5) continue;           // s: odległość ze znakiem (komórki), <0 wewnątrz
      const v = Math.min(1, Math.max(0, 0.5 - s * 0.5)), id = ix(i, j, k);
      if (v > D[id]) { D[id] = v; if (v > 0.3) C[id] = color; }
    }
    this.markAll();
  }
  shape(kind, color) {
    this.D.fill(0);
    const c = N / 2;
    if (kind === 'ball') { const r = 15, cy = r + 2; this.sdfFill((i, j, k) => Math.hypot(i - c, j - cy, k - c) - r, color); }
    else if (kind === 'sausage') { const r = 7, L = 22, cy = r + 2; this.sdfFill((i, j, k) => { const x = Math.max(-L, Math.min(L, i - c)); return Math.hypot(i - c - x, j - cy, k - c) - r; }, color); }
    else if (kind === 'cube') { const a = 12, rr = 2, cy = a + 2; this.sdfFill((i, j, k) => { const qx = Math.abs(i - c) - a + rr, qy = Math.abs(j - cy) - a + rr, qz = Math.abs(k - c) - a + rr; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr; }, color); }
    else if (kind === 'slab') { const a = 22, t = 3, cy = t + 2; this.sdfFill((i, j, k) => Math.max(Math.hypot(i - c, k - c) - a, Math.abs(j - cy) - t), color); }
    else if (kind === 'balls') {
      // kilka kulek w różnych kolorach do łączenia
      const B = [[-14, 6, -6, 0], [0, 7, -10, 2], [14, 6, -6, 4], [-8, 5, 10, 3], [9, 6, 10, 5]];
      for (const [x, r, z, col] of B) this.sdfFill((i, j, k) => Math.hypot(i - c - x, j - r - 2, k - c - z) - r, col);
    }
  }

  // ---------- próbkowanie ----------
  sample(x, y, z, D = this.D) {
    if (x < 0 || y < 0 || z < 0 || x > N - 1.001 || y > N - 1.001 || z > N - 1.001) return 0;
    const i = x | 0, j = y | 0, k = z | 0, fx = x - i, fy = y - j, fz = z - k, a = ix(i, j, k);
    const c00 = D[a] * (1 - fx) + D[a + 1] * fx, c10 = D[a + N] * (1 - fx) + D[a + N + 1] * fx;
    const c01 = D[a + N * N] * (1 - fx) + D[a + N * N + 1] * fx, c11 = D[a + N * N + N] * (1 - fx) + D[a + N * N + N + 1] * fx;
    return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz;
  }
  // promień w układzie siatki → pierwsza powierzchnia (t w komórkach) albo -1
  ray(o, d, maxT = 3 * N) {
    let t = 0;
    // wejście w sześcian siatki
    for (const ax of ['x', 'y', 'z']) {
      if (Math.abs(d[ax]) < 1e-9) continue;
      const t0 = (0 - o[ax]) / d[ax], t1 = (N - 1 - o[ax]) / d[ax];
      t = Math.max(t, Math.min(t0, t1));
    }
    let prev = 0;
    for (; t < maxT; t += 0.5) {
      const v = this.sample(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (v >= ISO) return t - 0.5 * (v - ISO) / Math.max(1e-4, v - prev);
      prev = v;
    }
    return -1;
  }
  // czy w okolicy jest plastelina (szybki test przed operacją)
  near(c, r) {
    const R = r + 1.5;
    for (const [dx, dy, dz] of [[0, 0, 0], [R, 0, 0], [-R, 0, 0], [0, R, 0], [0, -R, 0], [0, 0, R], [0, 0, -R]]) if (this.sample(c.x + dx, c.y + dy, c.z + dz) > 0.02) return true;
    return false;
  }

  // ---------- operacje ----------
  box(c, R) {
    return [Math.max(1, Math.floor(c.x - R)), Math.min(N - 2, Math.ceil(c.x + R)), Math.max(1, Math.floor(c.y - R)), Math.min(N - 2, Math.ceil(c.y + R)), Math.max(1, Math.floor(c.z - R)), Math.min(N - 2, Math.ceil(c.z + R))];
  }
  splat(x, y, z, m, col) {
    if (x < 1 || y < 1 || z < 1 || x > N - 2.001 || y > N - 2.001 || z > N - 2.001) return;
    const i = x | 0, j = y | 0, k = z | 0, fx = x - i, fy = y - j, fz = z - k, D = this.D;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, e = c >> 2, w = (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (e ? fz : 1 - fz);
      const id = ix(i + a, j + b, k + e);
      if (D[id] < 0.3) this.C[id] = col;
      D[id] += w * m;
    }
  }
  // kula narzędzia wypiera plastelinę; zwraca wypartą masę
  push(c, r, strength = 1) {
    const D = this.D, C = this.C, b = this.box(c, r + 1.2);
    let moved = 0;
    for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
      const dx = i - c.x, dy = j - c.y, dz = k - c.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist >= r + 1) continue;
      const s = Math.min(1, Math.max(0, (dist - r) * 0.5 + 0.5)), id = ix(i, j, k), d = D[id];
      if (d <= s) continue;
      const ex = (d - s) * strength; D[id] = d - ex; moved += ex;
      let nx = dx, ny = dy, nz = dz; if (dist < 1e-3) { nx = 0; ny = 1; nz = 0; } else { nx /= dist; ny /= dist; nz /= dist; }
      const o = r + 1.6;
      this.splat(c.x + nx * o, c.y + ny * o, c.z + nz * o, ex, C[id]);
    }
    if (moved > 0) this.overflow(c, r + 5);
    this.markBox(this.box(c, r + 6));
    return moved;
  }
  // nadmiar ponad 1 przesuwa się dalej od środka (wał wokół wgniecenia)
  overflow(c, R) {
    const D = this.D, C = this.C, b = this.box(c, R);
    for (let it = 0; it < 3; it++) {
      let any = false;
      for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
        const id = ix(i, j, k); if (D[id] <= 1) continue;
        const over = D[id] - 1; D[id] = 1; any = true;
        let dx = i - c.x, dy = j - c.y, dz = k - c.z; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
        this.splat(i + dx * 1.2, j + dy * 1.2, k + dz * 1.2, over, C[id]);
      }
      if (!any) break;
    }
    for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) { const id = ix(i, j, k); if (D[id] > 1) D[id] = 1; }
  }
  // ---------- chwytanie i wyciąganie ----------
  // Chwyt zabiera grudkę wokół punktu g (waga (1-d²/R²)²) i trzyma ją w dłoni; pomiędzy miejscem chwytu
  // a dłonią rozciąga się szyjka o objętości odebranej grudce — im dłuższa, tym cieńsza, aż pęknie.
  // Każda klatka jest liczona od stanu z chwili chwytu, więc nie ma narastającego rozmycia.
  // Mały, osobny kawałek (spójna bryła mieszcząca się w ~1,8 R) jest podnoszony w całości, bez szyjki.
  grabStart(g, R) {
    const D = this.D, C = this.C, base = D.slice(), baseC = C.slice();
    // środek zabieranej grudki lekko w głąb (chwyt przy powierzchni bierze więcej materiału)
    const sm = (x, y, z) => this.sample(x, y, z);
    const nrm = new THREE.Vector3(sm(g.x - 1, g.y, g.z) - sm(g.x + 1, g.y, g.z), sm(g.x, g.y - 1, g.z) - sm(g.x, g.y + 1, g.z), sm(g.x, g.y, g.z - 1) - sm(g.x, g.y, g.z + 1));
    const c = g.clone(); if (nrm.lengthSq() > 1e-6 && sm(g.x, g.y, g.z) < 0.95) c.addScaledVector(nrm.normalize(), -0.35 * R);
    const held = [], g0 = c.clone();
    let M = 0, col = C[ix(Math.round(g.x), Math.round(g.y), Math.round(g.z))], bestD = 0;
    // czy to mały osobny kawałek?
    const cap = Math.round(4.19 * Math.pow(R * 1.8, 3)), seen = new Set(), q = [];
    const s0 = this.seed(g, R);
    let whole = false;
    if (s0 >= 0) {
      q.push(s0); seen.add(s0);
      for (let h = 0; h < q.length && q.length <= cap; h++) {
        const id = q[h];
        for (const o of [1, -1, N, -N, N * N, -N * N]) { const n = id + o; if (n >= 0 && n < D.length && !seen.has(n) && D[n] >= ISO) { seen.add(n); q.push(n); } }
      }
      whole = q.length <= cap;
    }
    if (whole) {
      const ring = new Set(q);
      for (const id of q) for (const o of [1, -1, N, -N, N * N, -N * N]) { const n = id + o; if (D[n] > 0) ring.add(n); }
      for (const id of ring) {
        const i = id % N, j = ((id / N) | 0) % N, k = (id / (N * N)) | 0, m = D[id];
        held.push(i - g.x, j - g.y, k - g.z, m, C[id]); M += m; base[id] = 0;
        if (m > bestD) { bestD = m; col = C[id]; }
      }
    } else {
      const b = this.box(c, R);
      for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
        const d2 = ((i - c.x) ** 2 + (j - c.y) ** 2 + (k - c.z) ** 2) / (R * R); if (d2 >= 1) continue;
        const id = ix(i, j, k), w = (1 - d2) * (1 - d2), m = D[id] * w; if (m < 0.01) continue;
        held.push(i - c.x, j - c.y, k - c.z, m, C[id]); M += m; base[id] = D[id] - m;
      }
    }
    const G = { g0, off: c.clone().sub(g), g: g.clone(), R, held, M, col, whole, broken: whole || M < 1, base, baseC, last: null, sc: 1 };
    this.grabMove(G, g.clone());
    return G;
  }
  // pierwsza komórka z plasteliną najbliżej punktu (start wypełniania)
  seed(g, R) {
    let best = -1, bd = 1e9; const b = this.box(g, Math.min(R, 4));
    for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
      const id = ix(i, j, k); if (this.D[id] < ISO) continue;
      const d = (i - g.x) ** 2 + (j - g.y) ** 2 + (k - g.z) ** 2; if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  grabMove(G, g) {
    const D = this.D, C = this.C, base = G.base, baseC = G.baseC, R = G.R;
    const moved = g.distanceTo(G.g); G.g.copy(g);
    g = g.clone().add(G.off);                                       // środek grudki względem dłoni
    const L = g.distanceTo(G.g0);
    // szyjka: objętość z grudki, środek cieńszy; pęka, gdy zbyt cienka
    let rb = 0, sc = 1;
    if (!G.broken && L > 0.8) {
      rb = Math.min(0.42 * R, Math.sqrt(0.6 * G.M / (Math.PI * L)));
      const thin = 1 - 0.3 * Math.min(1, L / (2 * R));
      if (rb * thin < 0.6) {
        // pęknięcie: przy bryle zostaje krótki kikut
        G.broken = true; G.snap = true;
        const ax = g.clone().sub(G.g0).normalize(), e = G.g0.clone().addScaledVector(ax, Math.min(3, L * 0.2)), r0 = Math.max(1, rb * 1.3);
        const b = this.box(G.g0, 3 + r0 + 1);
        for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
          const px = i - G.g0.x, py = j - G.g0.y, pz = k - G.g0.z, ex = e.x - G.g0.x, ey = e.y - G.g0.y, ez = e.z - G.g0.z;
          const t = Math.max(0, Math.min(1, (px * ex + py * ey + pz * ez) / Math.max(1e-6, ex * ex + ey * ey + ez * ez)));
          const d = Math.hypot(px - ex * t, py - ey * t, pz - ez * t), v = Math.min(1, Math.max(0, 0.5 - (d - r0 * (1 - 0.5 * t)) * 0.5));
          const id = ix(i, j, k); if (v > base[id]) { if (base[id] < 0.3) baseC[id] = G.col; base[id] = v; }
        }
        rb = 0;
      }
      else sc = Math.cbrt(Math.max(0.35, 1 - 0.75 * Math.PI * rb * rb * L / G.M));
    }
    if (G.broken && !G.whole) sc = Math.min(G.sc, 0.95);
    G.sc = sc;
    // przywróć poprzedni ślad z bazy
    if (G.last) { const b = G.last; for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) { const id = ix(i, j, k); D[id] = base[id]; C[id] = baseC[id]; } this.markBox(b); }
    else { D.set(base); C.set(baseC); }
    const ext = G.whole ? R * 1.8 + 2 : R + 2;
    const lo = new THREE.Vector3().copy(G.g0).min(g).subScalar(ext), hi = new THREE.Vector3().copy(G.g0).max(g).addScalar(ext);
    const nb = [Math.max(1, Math.floor(lo.x)), Math.min(N - 2, Math.ceil(hi.x)), Math.max(1, Math.floor(lo.y)), Math.min(N - 2, Math.ceil(hi.y)), Math.max(1, Math.floor(lo.z)), Math.min(N - 2, Math.ceil(hi.z))];
    if (G.whole) { // cały kawałek: bierzemy pełny ślad
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let p = 0; p < G.held.length; p += 5) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], G.held[p + a]); mx[a] = Math.max(mx[a], G.held[p + a]); }
      const gx = [g.x, g.y, g.z], gz = [G.g0.x, G.g0.y, G.g0.z];
      for (let a = 0; a < 3; a++) { nb[a * 2] = Math.max(1, Math.floor(Math.min(gx[a], gz[a]) + mn[a] - 2)); nb[a * 2 + 1] = Math.min(N - 2, Math.ceil(Math.max(gx[a], gz[a]) + mx[a] + 2)); }
    }
    // grudka w dłoni
    const H5 = G.held;
    for (let p = 0; p < H5.length; p += 5) this.splat(g.x + H5[p] * sc, g.y + H5[p + 1] * sc, g.z + H5[p + 2] * sc, H5[p + 3], H5[p + 4]);
    // szyjka od miejsca chwytu do dłoni
    if (rb > 0) {
      const ax = g.clone().sub(G.g0), L2 = Math.max(1e-6, ax.lengthSq()), thinK = 0.3 * Math.min(1, L / (2 * R));
      const b = this.box(new THREE.Vector3().addVectors(G.g0, g).multiplyScalar(0.5), L / 2 + rb + 2);
      for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
        const px = i - G.g0.x, py = j - G.g0.y, pz = k - G.g0.z;
        const t = Math.max(0, Math.min(1, (px * ax.x + py * ax.y + pz * ax.z) / L2));
        const d = Math.hypot(px - ax.x * t, py - ax.y * t, pz - ax.z * t), ds = t * L, de = (1 - t) * L;
        // stożkowe przejście w bryłę i w grudkę (bez dziury po chwycie)
        const fl = Math.max(0, 1 - ds / (0.9 * R)) ** 2 * Math.max(0, 0.5 * R - rb) + Math.max(0, 1 - de / (0.7 * R)) ** 2 * Math.max(0, 0.4 * R * sc - rb);
        const r = rb * (1 - thinK * Math.sin(Math.PI * t)) + fl;
        const v = Math.min(1, Math.max(0, 0.5 - (d - r) * 0.5)); if (v <= 0) continue;
        const id = ix(i, j, k); if (v > D[id]) { if (D[id] < 0.3) C[id] = G.col; D[id] = v; }
      }
    }
    for (let k = nb[4]; k <= nb[5]; k++) for (let j = nb[2]; j <= nb[3]; j++) for (let i = nb[0]; i <= nb[1]; i++) { const id = ix(i, j, k); if (D[id] > 1) D[id] = 1; }
    G.last = nb; this.markBox(nb);
    return moved;
  }
  grabEnd(G) { G.base = G.baseC = null; }
  smooth(c, r, k = 0.35) {
    const D = this.D, T = this.tmpD, b = this.box(c, r);
    for (let z = b[4] - 1; z <= b[5] + 1; z++) for (let y = b[2] - 1; y <= b[3] + 1; y++) for (let x = b[0] - 1; x <= b[1] + 1; x++) { const id = ix(x, y, z); T[id] = D[id]; }
    let moved = 0;
    for (let z = b[4]; z <= b[5]; z++) for (let y = b[2]; y <= b[3]; y++) for (let x = b[0]; x <= b[1]; x++) {
      const d = Math.hypot(x - c.x, y - c.y, z - c.z) / r; if (d >= 1) continue;
      const id = ix(x, y, z), avg = (T[id - 1] + T[id + 1] + T[id - N] + T[id + N] + T[id - N * N] + T[id + N * N] + T[id] * 2) / 8;
      const nv = T[id] + (avg - T[id]) * k * (1 - d); moved += Math.abs(nv - T[id]); D[id] = nv;
    }
    this.markBox(b);
    return moved;
  }
  add(c, r, col, rate = 1) {
    const D = this.D, C = this.C, b = this.box(c, r + 1);
    for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
      const s = Math.min(1, Math.max(0, (r - Math.hypot(i - c.x, j - c.y, k - c.z)) * 0.5 + 0.5)) * rate, id = ix(i, j, k);
      if (s > D[id]) { if (s > 0.3 && D[id] < 0.5) C[id] = col; D[id] = Math.min(1, D[id] + (s - D[id])); }
    }
    this.markBox(this.box(c, r + 2));
  }
  paint(c, r, col) {
    const D = this.D, C = this.C, b = this.box(c, r);
    let n = 0;
    for (let k = b[4]; k <= b[5]; k++) for (let j = b[2]; j <= b[3]; j++) for (let i = b[0]; i <= b[1]; i++) {
      if (Math.hypot(i - c.x, j - c.y, k - c.z) > r) continue;
      const id = ix(i, j, k); if (D[id] > 0.05 && C[id] !== col) { C[id] = col; n++; }
    }
    if (n) this.markBox(this.box(c, r + 1));
    return n;
  }
  mass() { let m = 0; for (let i = 0; i < this.D.length; i++) m += this.D[i]; return m; }

  // ---------- cofanie ----------
  snapshot() { this.undo.push({ D: this.D.slice(), C: this.C.slice() }); if (this.undo.length > 12) this.undo.shift(); }
  restore() { const s = this.undo.pop(); if (!s) return false; this.D.set(s.D); this.C.set(s.C); this.markAll(); return true; }

  // ---------- siatka powierzchni ----------
  markAll() { this.dirty.fill(1); }
  markBox(b) {
    const lo = (v) => Math.max(0, Math.floor((v - 2) / CS)), hi = (v) => Math.min(NC - 1, Math.floor((v + 1) / CS));
    for (let k = lo(b[4]); k <= hi(b[5]); k++) for (let j = lo(b[2]); j <= hi(b[3]); j++) for (let i = lo(b[0]); i <= hi(b[1]); i++) this.dirty[i + NC * (j + NC * k)] = 1;
  }
  // przelicza brudne kawałki (limit na klatkę); zwraca liczbę przeliczonych
  update(max = 1e9) {
    let n = 0;
    for (let c = 0; c < this.dirty.length && n < max; c++) if (this.dirty[c]) { this.dirty[c] = 0; this.mesh(c); n++; }
    return n;
  }
  mesh(c) {
    const cx = c % NC, cy = ((c / NC) | 0) % NC, cz = (c / (NC * NC)) | 0;
    const x0 = cx * CS, y0 = cy * CS, z0 = cz * CS, D = this.D, E = CS + 1;     // komórki od x0-1 do x0+CS-1
    const vidx = this._vidx || (this._vidx = new Int32Array(E * E * E));
    vidx.fill(-1);
    const pos = [], nor = [], col = [], ind = [];
    const cd = new Float32Array(8);
    const cell = (i, j, k) => {
      const li = i - x0 + 1, lj = j - y0 + 1, lk = k - z0 + 1;
      if (li < 0 || lj < 0 || lk < 0 || li >= E || lj >= E || lk >= E) return -1;
      const key = li + E * (lj + E * lk);
      if (vidx[key] !== -1) return vidx[key];
      if (i < 0 || j < 0 || k < 0 || i > N - 2 || j > N - 2 || k > N - 2) return (vidx[key] = -2);
      let mask = 0, best = -1, bd = -1;
      for (let q = 0; q < 8; q++) { const id = ix(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)); cd[q] = D[id]; if (cd[q] >= ISO) mask |= 1 << q; if (cd[q] > bd) { bd = cd[q]; best = id; } }
      if (mask === 0 || mask === 255) return (vidx[key] = -2);
      let sx = 0, sy = 0, sz = 0, ne = 0;
      for (const [a, b] of EDGES) {
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const t = (ISO - cd[a]) / (cd[b] - cd[a]);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; ne++;
      }
      const gx = i + sx / ne, gy = j + sy / ne, gz = k + sz / ne;
      // normalna z gradientu gęstości
      let nx = this.sample(gx - 0.7, gy, gz) - this.sample(gx + 0.7, gy, gz), ny = this.sample(gx, gy - 0.7, gz) - this.sample(gx, gy + 0.7, gz), nz = this.sample(gx, gy, gz - 0.7) - this.sample(gx, gy, gz + 0.7);
      const nl = Math.hypot(nx, ny, nz) || 1;
      const v = pos.length / 3;
      pos.push((gx - N / 2) * H, (gy - 1) * H, (gz - N / 2) * H); nor.push(nx / nl, ny / nl, nz / nl);
      const p = PAL[this.C[best]] || PAL[0]; col.push(p.r, p.g, p.b);
      return (vidx[key] = v);
    };
    const quad = (a, b, c2, d, flip) => {
      if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
      if (flip) ind.push(a, c2, b, a, d, c2); else ind.push(a, b, c2, a, c2, d);
    };
    const xe = Math.min(x0 + CS, N - 1), ye = Math.min(y0 + CS, N - 1), ze = Math.min(z0 + CS, N - 1);
    for (let z = z0; z < ze; z++) for (let y = y0; y < ye; y++) for (let x = x0; x < xe; x++) {
      const s0 = D[ix(x, y, z)] >= ISO;
      if (x + 1 < N && (D[ix(x + 1, y, z)] >= ISO) !== s0 && y > 0 && z > 0) quad(cell(x, y - 1, z - 1), cell(x, y, z - 1), cell(x, y, z), cell(x, y - 1, z), !s0);
      if (y + 1 < N && (D[ix(x, y + 1, z)] >= ISO) !== s0 && x > 0 && z > 0) quad(cell(x - 1, y, z - 1), cell(x - 1, y, z), cell(x, y, z), cell(x, y, z - 1), !s0);
      if (z + 1 < N && (D[ix(x, y, z + 1)] >= ISO) !== s0 && x > 0 && y > 0) quad(cell(x - 1, y - 1, z), cell(x, y - 1, z), cell(x, y, z), cell(x - 1, y, z), !s0);
    }
    let m = this.chunks[c];
    if (!ind.length) { if (m) m.visible = false; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(ind, 1) : new THREE.Uint16BufferAttribute(ind, 1));
    g.computeBoundingSphere();
    if (!m) { m = this.chunks[c] = new THREE.Mesh(g, this.mat); m.castShadow = true; m.receiveShadow = true; this.group.add(m); }
    else { m.geometry.dispose(); m.geometry = g; }
    m.visible = true;
  }
  triangles() { let n = 0; for (const m of this.chunks) if (m && m.visible) n += m.geometry.index.count / 3; return n; }
}
