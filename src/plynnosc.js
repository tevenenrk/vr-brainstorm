// Pilnuje płynności w goglach: mierzy odstępy między klatkami i gdy obraz długo nie nadąża, prosi grę o mniej szczegółów.
// zmien(stopien): 0 pełny wygląd … 3 najprostszy. Szczegóły wracają dopiero po długim spokoju, i tylko raz — żeby wygląd nie skakał.
export class Plynnosc {
  constructor(renderer, zmien, { max = 3 } = {}) { this.r = renderer; this.zmien = zmien; this.max = max; this.stopien = 0; this.t = 0; this.widok = null; this.wrocil = false; this.zeruj(2); zmien(0); }
  zeruj(przerwa) { this.n = 0; this.wolne = 0; this.przerwa = przerwa; }
  ustaw(n) { this.stopien = n; this.zmien(n); this.zeruj(2.5); this.spokoj = 0; }
  // co klatkę; widok: zmiana widoku (np. stół → żołnierz) zaczyna pomiar od nowa
  klatka(xr, widok, teraz = performance.now()) {
    const d = (teraz - this.t) / 1000; this.t = teraz; if (!xr) return; if (d > 0.5 || widok !== this.widok) { this.widok = widok; this.zeruj(2.5); return; }
    if (this.przerwa > 0) { this.przerwa -= d; return; }
    const cel = 1 / (this.r.xr.getSession?.()?.frameRate || 72); this.n++; if (d > cel * 1.45) this.wolne++;
    if (this.n < 150) return; const u = this.wolne / this.n; this.n = this.wolne = 0;
    if (u > 0.12) { this.spokoj = 0; if (this.stopien < this.max) this.ustaw(this.stopien + 1); return; }
    this.spokoj = u < 0.02 ? (this.spokoj || 0) + 1 : 0; if (this.spokoj > 25 && this.stopien && !this.wrocil) { this.wrocil = true; this.ustaw(this.stopien - 1); }
  }
}
