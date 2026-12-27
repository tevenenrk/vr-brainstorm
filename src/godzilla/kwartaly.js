import * as THREE from 'three';

// Miasto podzielone na kwartały: blisko widać dokładne budynki (każdy panel, balkon, attyka), daleko — kilka ścian na budynek z tymi samymi oknami.
// Kwartałów za plecami karta graficzna w ogóle nie dostaje. Daleka wersja powstaje z aktualnego stanu, więc ruiny też widać z daleka.
const CW = 4, CH = 3.6, DROBNE = 170, BLISKO = 210;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CEGLA = [0.37, 0.1, 0.06];      // ceglany szczyt (barwa jak w fasady.js)
const DZIURA = 1 << 14, BLAT = 1 << 13;
class Siatka {
  constructor() { this.p = []; this.n = []; this.k = []; this.u = []; this.t = []; this.i = []; }
  // cztery punkty od lewego dolnego, przeciwnie do zegara; kafel w atlasie (−1: sam kolor), los okien, wymiary w polach
  czw(A, B, C, E, nx, ny, nz, r, g, b, tu, tv, los, lu = 1, lv = 1) {
    const q = this.p.length / 3; this.p.push(...A, ...B, ...C, ...E); this.u.push(0, 0, lu, 0, lu, lv, 0, lv);
    for (let i = 0; i < 4; i++) { this.n.push(nx * 127, ny * 127, nz * 127); this.k.push(Math.min(255, r * 255), Math.min(255, g * 255), Math.min(255, b * 255)); this.t.push(tu, tv, los); }
    this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry(), a = (n, T, L, k, zn) => g.setAttribute(n, new THREE.BufferAttribute(new T(L), k, zn));
    a('position', Float32Array, this.p, 3); a('normal', Int8Array, this.n, 3, true); a('color', Uint8Array, this.k, 3, true); a('uv', Float32Array, this.u, 2); a('aTile', Float32Array, this.t, 3); g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g;
  }
}
// zachłanne łączenie jednakowych pól siatki a × b w prostokąty
function scal(G, a, b, fn) {
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
    const k = G[j * a + i]; if (!k) continue; let w = 1, h = 1; while (i + w < a && G[j * a + i + w] === k) w++;
    dalej: for (; j + h < b; h++) for (let q = 0; q < w; q++) if (G[(j + h) * a + i + q] !== k) break dalej;
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) G[(j + y) * a + i + q] = 0; fn(i, j, w, h, k);
  }
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
function daleka(c, s) {
  const S = new Siatka(); let G = c._gd || (c._gd = new Int32Array(4096));
  const uv = (kf, zly) => [((kf >> 3) * 2 + zly) * c.kol, 1 - ((kf & 7) + 1) * 0.125];
  // pojedynczy panel tam, gdzie naprawdę jest (latarnia, leżące bryły, dach po uszkodzeniu)
  const panel = (id, f, p, b) => {
    c.chunkMatrix(id, _m).multiply(c.pLok.get(p) || c.panelLocal[f]); const w = CW / 2, h = CH / 2, P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => _v.set(x, y, 0).applyMatrix4(_m).toArray()); _n.set(0, 0, 1).transformDirection(_m);
    const t = f === 4 ? BIEL : b.tint || BIEL, [a, d] = uv(kafelD(c, b, id, f), c.pSt[p] ? 1 : 0); S.czw(...P, _n.x, _n.y, _n.z, t[0], t[1], t[2], a, d, c.los[p]);
  };
  for (const b of s.b) {
    const { nx, ny, nz, ca, sa, T } = b, W = (x, y, z) => { const lx = b.x0 + x * CW, lz = b.z0 + z * CW; return [lx * ca - lz * sa, b.y0 + y * CH, lx * sa + lz * ca]; };
    const stoi = (x, y, z) => { const id = c.idAt(b, x, y, z); return id >= 0 && c.st[id] === 0; }, D = T.color.map((v) => v * 0.26);
    for (let id = b.c0; id < b.c0 + b.n; id++) if (c.st[id] === 1 || c.st[id] === 3 || (b.okr && c.st[id] === 0)) for (let f = 0; f < 5; f++) { const p = c.panelOf[id * 5 + f]; if (p >= 0 && c.pSt[p] < 2) panel(id, f, p, b); }
    if (b.okr) continue;
    const kl = (id, f, y) => { const p = c.panelOf[id * 5 + f]; if (T.row < 0) return f === 4 ? 1 + (T.top << 1) : BLAT; if (p < 0 || c.pSt[p] === 2) return DZIURA; return 1 + (c.pSt[p] === 1 || c.dmg[id] > c.hp[id] * 0.55 ? 1 : 0) + (kafelD(c, b, id, f) << 1) + (Math.min(3, Math.round(c.dmg[id] / c.hp[id] * 4)) << 7) + (y === 0 && f < 4 ? 1 << 10 : 0); };
    const barwa = (k, t) => { if (k === DZIURA) return [D, -1, 0]; if (k === BLAT) return [[0.42, 0.41, 0.38], -1, 0]; const r = ((k >> 7) & 3) / 4, [a, d] = uv(((k - 1) & 127) >> 1, (k - 1) & 1); return [[(1 - 0.4 * r) * t[0], (1 - 0.42 * r) * t[1], (1 - 0.45 * r) * t[2]], a, d]; };
    const los = b.fas && !b.fas.fn ? ((b.id * 0.6180339) % 1) * 0.98 : -1, wall = b.tint || BIEL;
    for (let f = 0; f < 4; f++) {
      const osX = f < 2, warstw = osX ? nx : nz, a = osX ? nz : nx, [dx, dz] = N4[f], NX = dx * ca - dz * sa, NZ = dx * sa + dz * ca; if (G.length < a * ny) G = c._gd = new Int32Array(a * ny * 2);
      for (let w = 0; w < warstw; w++) {
        let co = false; for (let y = 0; y < ny; y++) for (let u = 0; u < a; u++) { const x = osX ? w : u, z = osX ? u : w, id = c.idAt(b, x, y, z); G[y * a + u] = id >= 0 && c.st[id] === 0 && !stoi(x + dx, y, z + dz) ? (co = true, kl(id, f, y)) : 0; }
        if (!co) continue; const q = w + (f === 0 || f === 2 ? 1.008 : -0.008);
        scal(G, a, ny, (u, y, lu, lv, k) => {
          const [o, tu, tv] = barwa(k, wall), y0 = k === BLAT ? y + 0.86 : y, pt = (uu, yy) => osX ? W(q, yy, uu) : W(uu, yy, q), [u0, u1] = f === 0 || f === 3 ? [u + lu, u] : [u, u + lu];
          S.czw(pt(u0, y0), pt(u1, y0), pt(u1, y + lv), pt(u0, y + lv), NX, 0, NZ, ...o, tu, tv, los, lu, lv);
        });
      }
    }
    // dachy: cały dwuspadowy naraz, dopóki jest nienaruszony; w ruinie pole po polu
    const lx = b.osX, n = lx ? nz : nx, dl = lx ? nx : nz, sp = CW * (b.spad || 0.8), cal = b.dach && b.broken === 0 && !b.h, sr = b.szczyt || wall, sz = b.szczyt ? CEGLA : wall, lu = Math.max(0.45, Math.min(1, 0.4 * (sr[0] + sr[1] + sr[2]))), DA = [0.5 * lu, 0.135 * lu, 0.07 * lu];
    const Q = (l, t, h) => { const r = lx ? W(l, ny, t) : W(t, ny, l); r[1] += h + 0.03; return r; };
    const skos = (l0, l1, t0, t1, h0, h1, dy = 0) => { const g = Math.hypot(t1 - t0, (h1 - h0) / CW), ns = -(h1 - h0) / CW / g, nu = (t1 - t0) / g, ax = lx ? -ns * sa : ns * ca, az = lx ? ns * ca : ns * sa, P = [Q(l0, t0, h0), Q(l1, t0, h0), Q(l1, t1, h1), Q(l0, t1, h1)]; for (const q of P) q[1] += dy; if (lx) P.reverse(); S.czw(...P, ax, nu, az, ...DA, -1, 0, 0); };
    if (cal) {
      const h = n / 2 * sp; skos(0, dl, 0, n / 2, 0, h); skos(0, dl, n / 2, n, h, 0);
      for (const [l, z] of [[0.005, -1], [dl - 0.005, 1]]) { const P = [Q(l, 0, 0), Q(l, n, 0), Q(l, n / 2, h), Q(l, n / 2, h)]; if ((z > 0) === lx) P.reverse(); S.czw(...P, lx ? z * ca : -z * sa, 0, lx ? z * sa : z * ca, sz[0] * 0.92, sz[1] * 0.92, sz[2] * 0.92, -1, 0, 0); }
    }
    // ściana szczytowa tam, gdzie połać się kończy
    const dachTu = (x, y, z, h) => { const id = x < 0 || z < 0 || x >= nx || z >= nz ? -1 : c.idAt(b, x, y, z); if (id < 0 || c.st[id] !== 0) return false; const p = c.panelOf[id * 5 + 4], e = p < 0 ? -1 : c.pDach[p]; if (e < 0 || c.pSt[p] === 2) return false; for (let i = 0; i < 3; i++) if (c.dachH[e * 3 + i] < h[i] - 0.05) return false; return true; };
    const szczyt = (b, x, y, z, l, t, H, d) => { const h = [H[d * 3], H[d * 3 + 1], H[d * 3 + 2]]; for (const k of [-1, 1]) { if (dachTu(lx ? x + k : x, y, lx ? z : z + k, h)) continue; const L = l + (k > 0 ? 0.995 : 0.005), w = (tt, hh) => { const r = Q(L, tt, hh); r[1] += (y + 1 - ny) * CH; return r; };
      for (const i of [0, 1]) { const P = [w(t + i / 2, 0), w(t + i / 2 + 0.5, 0), w(t + i / 2 + 0.5, h[i + 1]), w(t + i / 2, h[i])]; if ((k > 0) === lx) P.reverse(); S.czw(...P, lx ? k * ca : -k * sa, 0, lx ? k * sa : k * ca, sz[0] * 0.92, sz[1] * 0.92, sz[2] * 0.92, -1, 0, 0); } }
      // ścianka pod okapem, gdy dach nie schodzi do samego brzegu bryły
      for (const k of [-1, 1]) { const H0 = k < 0 ? h[0] : h[2]; if (H0 < 0.05 || dachTu(lx ? x : x + k, y, lx ? z + k : z, NIC)) continue; const T0 = k > 0 ? t + 0.995 : t + 0.005, w = (ll, hh) => { const r = Q(ll, T0, hh); r[1] += (y + 1 - ny) * CH; return r; }, P = [w(l, 0), w(l + 1, 0), w(l + 1, H0), w(l, H0)]; if ((k < 0) === lx) P.reverse(); S.czw(...P, lx ? -k * sa : k * ca, 0, lx ? k * ca : k * sa, sz[0] * 0.92, sz[1] * 0.92, sz[2] * 0.92, -1, 0, 0); } };
    if (G.length < nx * nz) G = c._gd = new Int32Array(nx * nz * 2);
    for (let y = 0; y < ny; y++) {
      let co = false; for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
        const id = c.idAt(b, x, y, z); let k = 0; if (id >= 0 && c.st[id] === 0 && !stoi(x, y + 1, z)) { const p = c.panelOf[id * 5 + 4], d = p < 0 ? -1 : c.pDach[p]; if (d < 0 || c.pSt[p] === 2) k = kl(id, 4, y); else if (!cal) { const l = lx ? x : z, t = lx ? z : x, H = c.dachH; const dy = (y + 1 - ny) * CH; skos(l, l + 1, t, t + 0.5, H[d * 3], H[d * 3 + 1], dy); skos(l, l + 1, t + 0.5, t + 1, H[d * 3 + 1], H[d * 3 + 2], dy); szczyt(b, x, y, z, l, t, H, d); } }
        G[z * nx + x] = k; if (k) co = true;
      }
      if (co) scal(G, nx, nz, (x, z, w, h, k) => { const [o, tu, tv] = barwa(k, BIEL), Y = y + 1.006; S.czw(W(x, Y, z + h), W(x + w, Y, z + h), W(x + w, Y, z), W(x, Y, z), 0, 1, 0, ...o, tu, tv, -1, w, h); });
    }
  }
  return S;
}
const BIEL = [1, 1, 1], NIC = [0, 0, 0];
// z daleka jeden rodzaj parteru i ściany szczytowej na cały bok — inaczej nie dałoby się połączyć pól
function kafelD(c, b, id, f) {
  const F = b.fas, T = b.T, y = c.cy[id]; if (!F) return f === 4 ? T.top ?? 3 : y === 0 && T.row0 !== undefined ? T.row0 : Math.max(0, T.row);
  if (F.fn) return F.fn(c.cx[id], y, c.cz[id], f);
  if (f === 4) return F.tar !== undefined && y < b.ny - 1 ? F.tar : F.t; if (y === 0) return F.d[(f * 2 + b.odc) % F.d.length];
  const dl = b.nx >= b.nz ? f > 1 : f < 2; if (!dl && F.s !== undefined) return F.s; return F.p[((f < 2 ? c.cz[id] : c.cx[id]) + b.odc) % F.p.length];
}

// dalekie wersje wszystkich kwartałów w jednej siatce: karta dostaje całe odległe miasto jednym poleceniem
class Wspolna {
  constructor(c, L) {
    let nv = 0, ni = 0; this.o = L.map((S, i) => { c.sek[i].nr = i; const v = S.p.length / 3, o = { v0: nv, i0: ni, mv: Math.ceil(v * 1.3 / 4 + 40) * 4, I: null, wid: false }; o.mi = o.mv * 1.5; nv += o.mv; ni += o.mi; return o; });
    const g = this.g = new THREE.BufferGeometry(), a = (n, T, k, zn) => { const b = new THREE.BufferAttribute(new T(nv * k), k, zn); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
    this.a = [a('position', Float32Array, 3), a('normal', Int8Array, 3, true), a('color', Uint8Array, 3, true), a('uv', Float32Array, 2), a('aTile', Float32Array, 3)]; this.ix = new THREE.BufferAttribute(new Uint32Array(ni), 1); this.ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix);
    L.forEach((S, i) => this.wloz(i, S)); for (const b of this.a) b.clearUpdateRanges(); this.ix.clearUpdateRanges();
    this.mesh = new THREE.Mesh(g, c.matDal()); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = -0.95; c.group.add(this.mesh);
  }
  wloz(i, S) {
    const o = this.o[i], v = S.p.length / 3; if (v > o.mv) { this.pokaz(i, false); return false; }
    [S.p, S.n, S.k, S.u, S.t].forEach((l, q) => { const b = this.a[q], k = b.itemSize; b.array.set(l, o.v0 * k); b.addUpdateRange(o.v0 * k, l.length); b.needsUpdate = true; });
    o.I = Uint32Array.from(S.i, (q) => q + o.v0); if (o.wid) { o.wid = false; this.pokaz(i, true); } return true;
  }
  pokaz(i, w) {
    const o = this.o[i]; if (o.wid === w) return; o.wid = w; const A = this.ix.array; A.fill(0, o.i0, o.i0 + o.mi); if (w) A.set(o.I, o.i0); this.ix.addUpdateRange(o.i0, o.mi); this.ix.needsUpdate = true;
  }
}
// wybór wersji każdego kwartału dla patrzącego z punktu oko; ile: ile dalekich wersji wolno zbudować w tej klatce
export function wybierz(c, oko, dt, ile = 1) {
  if (!c.wsp) c.wsp = new Wspolna(c, c.sek.map((s) => { s.zmiana = false; s.jest = true; return daleka(c, s); }));
  const zrob = (s) => { const S = daleka(c, s); if (!c.wsp.wloz(s.nr, S)) { const g = S.geo(); g.boundingSphere = s.kula; if (s.dal) { s.dal.geometry.dispose(); s.dal.geometry = g; } else { s.dal = new THREE.Mesh(g, c.matDal()); s.dal.matrixAutoUpdate = false; s.dal.userData.tnij = true; c.group.add(s.dal); } } s.zmiana = false; s.odsw = 1; ile--; };
  for (const s of c.sek) {
    const d = s.box.distanceToPoint(oko); s.odl = d; s.akt = Math.max(0, s.akt - dt); s.odsw = (s.odsw || 0) - dt;
    let bl = d < (s.blisko ? BLISKO * 1.12 : BLISKO) || s.akt > 0;
    if (!bl && s.zmiana) { if (ile > 0 && (s.blisko || s.odsw <= 0)) zrob(s); else if (s.blisko) bl = true; }
    s.blisko = bl; c.wsp.pokaz(s.nr, !bl && !s.dal); if (s.dal) s.dal.visible = !bl; const dr = bl && d < (s.dr ? DROBNE * 1.1 : DROBNE); s.dr = dr; const ro = -1 + Math.min(d, 8000) / 10000;
    s.pan.visible = bl; s.fr.visible = bl && s.fr.count > 0; s.dach.visible = bl && s.dach.count > 0; s.bal.visible = dr && s.bal.count > 0; if (s.det) for (const m of s.det) m.visible = dr && m.count > 0;
    // najbliższe najpierw: to, co za nimi, karta pomija
    s.pan.renderOrder = ro; s.dach.renderOrder = ro + 0.0001; s.fr.renderOrder = s.bal.renderOrder = ro + 0.0002; if (s.det) for (const m of s.det) m.renderOrder = ro + 0.0003; if (s.dal) s.dal.renderOrder = ro;
  }
}
