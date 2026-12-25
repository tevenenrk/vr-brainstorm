// Sieć dróg z prawdziwej mapy: węzły (skrzyżowania) i odcinki o dowolnym przebiegu. Chodzą po niej ludzie, a po jezdniach jeżdżą auta.
// dane: { w: [x, z, …], k: [[węzeł A, węzeł B, szerokość (ujemna = tylko pieszo), x, z, …], …] }
export class Siec {
  constructor(dane) {
    const W = this.w = dane.w; this.sas = Array.from({ length: W.length / 2 }, () => []);
    this.k = dane.k.map((e, i) => {
      const p = [W[e[0] * 2], W[e[0] * 2 + 1], ...e.slice(3), W[e[1] * 2], W[e[1] * 2 + 1]], d = [0];
      for (let j = 2; j < p.length; j += 2) d.push(d[d.length - 1] + Math.hypot(p[j] - p[j - 2], p[j + 1] - p[j - 1]));
      this.sas[e[0]].push(i); if (e[1] !== e[0]) this.sas[e[1]].push(i);
      return { a: e[0], b: e[1], szer: Math.abs(e[2]), jezdnia: e[2] > 0, p, d, L: Math.max(0.5, d[d.length - 1]) };
    });
    this.suma = []; let s = 0; for (const e of this.k) this.suma.push(s += e.L); this.razem = s;
  }
  // losowy odcinek (dłuższe częściej)
  losowy() { const r = Math.random() * this.razem; let a = 0, b = this.suma.length - 1; while (a < b) { const m = (a + b) >> 1; if (this.suma[m] < r) a = m + 1; else b = m; } return a; }
  // punkt na odcinku i, s metrów od początku, odsunięty w bok (dodatnio: na prawo patrząc w stronę końca); o: { x, z, tx, tz }
  punkt(i, s, bok, o) {
    const e = this.k[i], d = e.d; let j = 0; while (j < d.length - 2 && d[j + 1] < s) j++;
    const L = d[j + 1] - d[j] || 1, u = Math.max(0, Math.min(1, (s - d[j]) / L)), P = e.p, x0 = P[j * 2], z0 = P[j * 2 + 1], x1 = P[j * 2 + 2], z1 = P[j * 2 + 3];
    o.tx = (x1 - x0) / L; o.tz = (z1 - z0) / L; o.x = x0 + (x1 - x0) * u - o.tz * bok; o.z = z0 + (z1 - z0) * u + o.tx * bok; return o;
  }
  // następny odcinek za węzłem; od: {x, z} — uciekaj jak najdalej od tego punktu
  dalej(wezel, skad, od) {
    const S = this.sas[wezel]; let best = -1, bs = -1e9;
    for (const i of S) {
      if (i === skad && S.length > 1) continue;
      let w = Math.random();
      if (od) { const e = this.k[i], q = this.punkt(i, e.a === wezel ? Math.min(12, e.L) : Math.max(0, e.L - 12), 0, TMP), x = this.w[wezel * 2], z = this.w[wezel * 2 + 1], dx = x - od.x, dz = z - od.z, l = Math.hypot(dx, dz) || 1; w = w * 0.5 + ((q.x - x) * dx + (q.z - z) * dz) / l / 6; }
      else if (skad >= 0 && this.k[i].L < 4) w *= 0.8;
      if (w > bs) { bs = w; best = i; }
    }
    return best;
  }
  najblizszy(x, z) { let b = null, bd = 1e9; const o = {}; this.k.forEach((e, i) => { for (let s = 0; s <= e.L; s += 4) { this.punkt(i, s, 0, o); const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; b = { i, s, x: o.x, z: o.z }; } } }); return b; }
}
const TMP = {};
