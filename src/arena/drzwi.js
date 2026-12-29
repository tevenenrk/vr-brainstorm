import * as THREE from 'three';

// Drzwi klubu (tryb „Jeden na wszystkich”): skrzydła na zawiasach, kolizja i zamki. Opis drzwi daje mapa (B.drzwi w klub.js):
// środek otworu na osi ściany, (nx, nz) wskazuje salę „a”, „b” to sala po drugiej stronie albo nic (wnęka za ścianą zewnętrzną).
// Zamknięte na zamek otwierają się tylko dla przeciwnika, który przez nie wychodzi — gracza zatrzymuje próg, także gdy skrzydło jest uchylone.
// Odblokowane (droga do następnej sali) zostają otwarte na stałe.
const KAT = 1.72, PROG = 0.42, _k = [1, 1, 1], CZERW = new THREE.Color(1.6, 0.12, 0.08), ZIEL = new THREE.Color(0.2, 1.5, 0.4);

function obrazek() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#c9c4be'); gr.addColorStop(1, '#a9a49e'); g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#5f5a56'; g.lineWidth = 5; g.strokeRect(2.5, 2.5, 123, 251);
  for (const [y0, y1] of [[18, 116], [134, 222]]) { g.fillStyle = '#b3aea8'; g.fillRect(16, y0, 96, y1 - y0); g.strokeStyle = '#6f6a66'; g.lineWidth = 3; g.strokeRect(16, y0, 96, y1 - y0); g.strokeStyle = '#dedad5'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(19, y1 - 3); g.lineTo(109, y1 - 3); g.lineTo(109, y0 + 3); g.stroke(); }
  g.fillStyle = '#7d8086'; g.fillRect(5, 230, 118, 21); g.fillStyle = '#9a9da3'; g.fillRect(5, 230, 118, 3);      // blacha pod buty
  g.fillStyle = '#3a3836'; g.fillRect(96, 118, 22, 14); g.fillStyle = '#d6c9a0'; g.fillRect(92, 122, 24, 5); g.beginPath(); g.arc(114, 124.5, 5, 0, 6.3); g.fill();      // klamka
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Drzwi {
  constructor(S, scena, opis) {
    this.S = S; this.L = []; this.wg = {}; this.g = new THREE.Group(); scena.add(this.g); this.px = this.pz = 0; this.na = null; this.tex = obrazek(); this.nr = 0;
    for (const o of opis) {
      const tx = -o.nz, tz = o.nx, dwa = o.sz > 1.7, w = (dwa ? o.sz / 2 : o.sz) - 0.03, h = o.h - 0.03, mat = new THREE.MeshBasicMaterial({ map: this.tex }), sk = [], t0 = Math.atan2(-tz, tx);
      const geo = new THREE.BoxGeometry(w, h, 0.05); geo.translate(w / 2, h / 2, 0); const uv = geo.attributes.uv; for (let i = 0; i < 16; i++) uv.setXY(i, 0.5, 0.06); for (let i = 20; i < 24; i++) uv.setX(i, 1 - uv.getX(i));
      for (let i = 0; i < (dwa ? 2 : 1); i++) { const p = new THREE.Group(), e = i ? 1 : -1; p.position.set(o.x + tx * e * o.sz / 2, 0.01, o.z + tz * e * o.sz / 2); p.userData.t0 = t0 + (i ? Math.PI : 0); p.userData.zn = i ? -1 : 1; p.add(new THREE.Mesh(geo, mat)); this.g.add(p); sk.push(p); }
      // klocek kolizji w osi ściany; „otwarty” chowa się pod ziemię
      const a = Math.abs(o.nx) > 0.5, k = a ? { x0: o.x - 0.1, x1: o.x + 0.1, z0: o.z - o.sz / 2, z1: o.z + o.sz / 2 } : { x0: o.x - o.sz / 2, x1: o.x + o.sz / 2, z0: o.z - 0.1, z1: o.z + 0.1 }; k.y0 = 0; k.y1 = o.h; k.mat = 'drzwi'; S.teren.dodaj(k);
      // lampka nad drzwiami na trasie: czerwona — zamknięte, zielona — droga wolna
      let lampka = null; if (o.b && !o.stale) { lampka = new THREE.Mesh(new THREE.BoxGeometry(a ? 0.36 : 0.44, 0.07, a ? 0.44 : 0.36), new THREE.MeshBasicMaterial({ color: CZERW })); lampka.position.set(o.x, o.h + 0.2, o.z); this.g.add(lampka); }
      const d = { o, id: o.id, tx, tz, sk, mat, k, lampka, kat: 0, cel: 0, v: 2, zamek: true, dla: null, t: 0, nz: 0, strona: 1, sw: 0 }; this.L.push(d); this.wg[o.id] = d; this._ustaw(d);
    }
  }
  _ustaw(d) { for (const p of d.sk) p.rotation.y = p.userData.t0 + p.userData.zn * d.kat * KAT; const zamkn = Math.abs(d.kat) < 0.25, k = d.k; k.y0 = zamkn ? 0 : -30; k.y1 = zamkn ? d.o.h : -30; }
  // nowa gra: wszystko zamknięte na zamek
  reset() { for (const d of this.L) { d.zamek = true; d.kat = d.cel = 0; d.dla = null; d.t = 0; d.nz = 0; d.strona = 1; d.lampka?.material.color.copy(CZERW); this._ustaw(d); } }
  // droga wolna: skrzydła odchylają się od gracza (strona: po której stronie stoi, +1 = sala „a”) i tak zostają
  odblokuj(id, odrazu = false, strona = 1) { const d = this.wg[id]; if (!d || !d.zamek) return; d.zamek = false; d.cel = -strona; d.v = 2.6; d.dla = null; d.lampka?.material.color.copy(ZIEL); if (odrazu) { d.kat = d.cel; this._ustaw(d); } else this.na?.('zamek', d); }
  // punkt przed drzwiami (strona +1: w sali „a”) w odległości odl od osi ściany
  miejsce(d, strona, odl, out) { out.x = d.o.x + d.o.nx * strona * odl; out.z = d.o.z + d.o.nz * strona * odl; return out; }
  // czy można teraz kogoś przez nie wypuścić
  wolne(d) { return d.zamek && !d.cel && Math.abs(d.kat) < 0.02; }
  // przeciwnik z wychodzi na stronę „strona”: drzwi otwierają się kopnięte od środka
  wypusc(d, z, strona) { d.dla = z; d.t = 0; d.cel = strona; d.v = 7.5; d.nz = 0.4; this.na?.('drzwi', d); }
  // P: gracz ({ p }), zbiry: przeciwnicy. Po kroku px, pz mówią, o ile próg zamkniętych drzwi odsunął gracza.
  krok(dt, P, zbiry) {
    this.px = this.pz = 0;
    for (const d of this.L) {
      const o = d.o;
      if (d.zamek) {
        d.nz -= dt;
        if (d.cel) { d.t += dt; if (d.nz <= 0) { d.nz = 0.2; let ktos = false; for (let i = 0; i < zbiry.length; i++) { const z = zbiry[i]; if (!z.czynny) continue; const q = z.grupa.position, ex = q.x - o.x, ez = q.z - o.z; if (ex * ex + ez * ez < 1.7) { ktos = true; break; } } const w = d.dla; if (!ktos && d.t > 0.9 && !(w && w.zyje && w.wyjscie)) { d.cel = 0; d.v = 1.9; d.dla = null; } } }
        else if (d.nz <= 0) {
          // ktoś żywy został po drugiej stronie (odepchnięty, rzucony): drzwi go wpuszczą z powrotem
          d.nz = 0.3; for (let i = 0; i < zbiry.length; i++) { const z = zbiry[i]; if (!z.zyje || !z.stoi || z.czujny === false) continue; const q = z.grupa.position, s = ((q.x - o.x) * o.nx + (q.z - o.z) * o.nz) * d.strona, l = (q.x - o.x) * d.tx + (q.z - o.z) * d.tz; if (s < -0.15 && s > -2.3 && Math.abs(l) < o.sz / 2 + 0.7 && Math.abs(q.y) < 1) { d.cel = d.strona; d.v = 3.2; d.t = 0; d.dla = z; this.na?.('drzwi', d); break; } }
        }
        // próg: gracz zostaje po swojej stronie
        const ps = (P.p.x - o.x) * o.nx + (P.p.z - o.z) * o.nz, pl = (P.p.x - o.x) * d.tx + (P.p.z - o.z) * d.tz; if (!o.b) d.strona = 1; else if (Math.abs(ps) > PROG) d.strona = ps > 0 ? 1 : -1;
        if (Math.abs(pl) < o.sz / 2 + 0.3 && ps * d.strona < PROG && Math.abs(ps) < 2.6 && Math.abs(P.p.y) < 1.5) { const e = d.strona * PROG - ps; P.p.x += o.nx * e; P.p.z += o.nz * e; this.px += o.nx * e; this.pz += o.nz * e; }
      }
      if (d.kat !== d.cel) { const r = d.cel - d.kat, m = d.v * dt, bylo = Math.abs(d.kat) < 0.25; d.kat += Math.abs(r) <= m ? r : Math.sign(r) * m; this._ustaw(d); if (!bylo && d.kat === 0) this.na?.('stuk', d); }
    }
  }
  // światło sali na skrzydłach: po jednych drzwiach na klatkę
  rysuj() { const d = this.L[this.nr = (this.nr + 1) % this.L.length]; if (!d) return; const o = d.o, s = d.strona * 0.6; this.S.swiatloWzgl(o.x + o.nx * s, 1.3, o.z + o.nz * s, _k); const K = o.kol || _k, sr = (_k[0] + _k[1] + _k[2]) / 3 * 0.4;      /* barwa światła przygaszona: drzwi nie świecą jak neon */ d.mat.color.setRGB((_k[0] * 0.6 + sr) * K[0], (_k[1] * 0.6 + sr) * K[1], (_k[2] * 0.6 + sr) * K[2]); }
}
