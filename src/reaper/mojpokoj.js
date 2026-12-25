import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { convexHull } from './room.js';

// Prawdziwy pokój gracza jako model GLB (przygotowany z Hause Scanner). W MR nakłada się na skan z gogli, w VR i na komputerze zastępuje stary salon.
// Domyślnie wczytuje się model z repozytorium (WBUDOWANY). Gracz może wybrać na stronie własny plik: zostaje on w pamięci przeglądarki (IndexedDB) i nigdzie nie jest wysyłany.
// Model musi mieć w scenie extras.pokoj: { obrys, srodek, bok_x, bok_z, wysokosc, elementy: [{ typ, x, z, y, szer, wys }] } oraz grupy „Pokoj” i „Meble”.

const WBUDOWANY = './assets/reaper/salon_na_skan.glb';
const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;

// ---------- pamięć przeglądarki ----------
const baza = () => new Promise((ok, nie) => { const r = indexedDB.open('pokoj-ar', 1); r.onupgradeneeded = () => r.result.createObjectStore('pliki'); r.onsuccess = () => ok(r.result); r.onerror = () => nie(r.error); });
async function op(tryb, f) { const db = await baza(); try { return await new Promise((ok, nie) => { const t = db.transaction('pliki', tryb), r = f(t.objectStore('pliki')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => nie(t.error); }); } finally { db.close(); } }
const zapis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* brak pamięci przeglądarki */ } };
const odczyt = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

// ---------- dopasowanie do skanu ----------
// najmniejszy prostokąt wokół podłogi
export function prostokat(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]]; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of pts) { const s = p[0] * u[0] + p[1] * u[1], t = p[0] * v[0] + p[1] * v[1]; u0 = Math.min(u0, s); u1 = Math.max(u1, s); v0 = Math.min(v0, t); v1 = Math.max(v1, t); }
    const w = u1 - u0, h = v1 - v0, s = (u0 + u1) / 2, t = (v0 + v1) / 2;
    if (!best || w * h < best.pole - 1e-9) best = { pole: w * h, srodek: [u[0] * s + v[0] * t, u[1] * s + v[1] * t], krotki: Math.min(w, h), dlugi: Math.max(w, h), os: w >= h ? u : v };
  }
  return best;
}
// Rozmiar podłogi mówi, który to pokój, a drzwi, okna i meble — w którą stronę jest obrócony. null = to inny pokój.
export function dopasuj(dane, items) {
  const kr = Math.min(dane.bok_x, dane.bok_z), dl = Math.max(dane.bok_x, dane.bok_z), el = []; let best = null;
  for (const it of items) {
    const typ = it.label.trim().split(/[\s_]/)[0];
    if (typ === 'floor') {
      const f = it.pts.map((p) => [p.x, p.z]), r = prostokat(it.plane ? f : convexHull(f)); if (!r) continue;
      const roz = Math.abs(r.krotki - kr) + Math.abs(r.dlugi - dl);
      if (Math.abs(r.krotki - kr) < 0.35 && Math.abs(r.dlugi - dl) < 0.45 && (!best || roz < best.roz)) best = { ...r, roz, y: it.pts.reduce((s, p) => s + p.y, 0) / it.pts.length };
    } else { const b = new THREE.Box3().setFromPoints(it.pts), c = b.getCenter(new THREE.Vector3()); el.push({ typ, x: c.x, z: c.z }); }
  }
  if (!best) return null;
  const [mx, mz] = dane.srodek, kat = Math.atan2(best.os[0], best.os[1]) - (dane.bok_z >= dane.bok_x ? 0 : Math.PI / 2);
  const op2 = [0, Math.PI].map((d) => {
    const rot = (kat + d) % TAU, c = Math.cos(rot), s = Math.sin(rot), x = best.srodek[0] - (mx * c + mz * s), z = best.srodek[1] - (-mx * s + mz * c); let suma = 0, waga = 0;
    for (const e of el) {
      const dx = e.x - x, dz = e.z - z, px = dx * c - dz * s, pz = dx * s + dz * c; if (Math.abs(px - mx) > dane.bok_x / 2 + 0.4 || Math.abs(pz - mz) > dane.bok_z / 2 + 0.4) continue;
      const te = dane.elementy.filter((m) => m.typ === e.typ); if (!te.length) continue;
      const w = e.typ === 'door' || e.typ === 'window' ? 2 : 1; suma += w * Math.min(1.5, ...te.map((m) => Math.hypot(m.x - px, m.z - pz))); waga += w;
    }
    return { x, y: best.y, z, rot, waga, blad: waga ? suma / waga : 0 };
  }).sort((a, b) => a.blad - b.blad);
  return { ...op2[0], pewne: op2[0].waga > 0 && op2[0].blad < 0.6 && op2[1].blad - op2[0].blad > 0.15 };
}

// ---------- światło ----------
// Światło lampy jest wtopione w tekstury, więc noc i ogień to mnożnik koloru: lampa + poświata nocy + ogień z drzwi + błyskawica zza okna.
const U = { uLampa: { value: 1 }, uOgien: { value: 0 }, uBlysk: { value: 0 }, uDrzwi: { value: V(0, 0, 0) }, uOkno: { value: V(0, 0, 0) }, uKryj: { value: 1 } };
const SWIATLO = `{ float dO = distance(vSwiat, uDrzwi), dB = distance(vSwiat, uOkno);
  outgoingLight *= vec3(1.0) * uLampa + vec3(0.028, 0.036, 0.062) * (1.0 - uLampa) + vec3(1.7, 0.50, 0.10) * uOgien * exp(-dO * 0.85) + vec3(0.8, 0.95, 1.4) * uBlysk * exp(-dB * 0.55); diffuseColor.a *= uKryj; }
`;
function oswietl(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vSwiat;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSwiat = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'varying vec3 vSwiat; uniform float uLampa, uOgien, uBlysk, uKryj; uniform vec3 uDrzwi, uOkno;\n' + s.fragmentShader.replace('#include <opaque_fragment>', SWIATLO + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'mojpokoj';
}

const WIDOKI = ['pelny', 'przejrzysty', 'wylaczony'];
export class MojPokoj {
  constructor(scene, stencil) {
    this.stencil = stencil; this.g = new THREE.Group(); this.g.name = 'MojPokoj'; this.g.visible = false; scene.add(this.g);
    this.model = null; this.wlasny = false; this.widok = odczyt('kostucha-pokoj', 'wylaczony'); if (!WIDOKI.includes(this.widok)) this.widok = 'wylaczony';
    this.kor = { x: 0, z: 0, rot: 0, ...odczyt('pokoj-ar-korekta', {}) }; this.ust = this.wolne = null; this.naSkan = this.pewne = this.reczne = false; this.tryb = odczyt('kostucha-ustawienie', 'auto') === 'swobodnie' ? 'swobodnie' : 'auto'; this.obrot = 0; this.t = 0; this.lampa = 1; this.blysk = 0; this.doBl = 9;
  }
  get gotowy() { return !!this.model && this.widok !== 'wylaczony' && !!this.ust; }

  async wczytajZapisany() { const b = await op('readonly', (s) => s.get('model')).catch(() => null); if (b) { try { await this.wczytaj(b); this.wlasny = true; return; } catch (e) { console.warn('zapisany pokój', e); } } await this.wczytajWbudowany(); }
  async wczytajWbudowany() { const r = await fetch(WBUDOWANY); if (!r.ok) throw new Error('pokój: ' + r.status); await this.wczytaj(await r.arrayBuffer()); this.wlasny = false; }
  async wczytajPlik(plik) { const b = await plik.arrayBuffer(); await this.wczytaj(b); this.wlasny = true; this.ustawWidok('pelny'); await op('readwrite', (s) => s.put(b, 'model')).catch(() => {}); }
  async zapomnij() { this.zwolnij(); this.wlasny = false; await op('readwrite', (s) => s.delete('model')).catch(() => {}); await this.wczytajWbudowany(); }
  zwolnij() { if (!this.model) return; this.g.remove(this.model); this.model.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); this.model = this.ust = null; this.g.visible = false; }

  async wczytaj(buf) {
    const gltf = await new GLTFLoader().parseAsync(buf, ''), sc = gltf.scene, dane = sc.userData.pokoj, sciany = sc.getObjectByName('Pokoj'), meble = sc.getObjectByName('Meble');
    if (!dane || !sciany || !meble) throw new Error('To nie jest model pokoju do nałożenia na skan (salon_na_skan.glb).');
    this.zwolnij(); this.dane = dane; this.model = sc;
    // ściany i drzwi: z dziurą na portal i po ogniu (maska); meble przed nimi, żeby zasłaniały portal
    const kopie = new Map();
    for (const [grupa, sciana] of [[meble, false], [sciany, true]]) grupa.traverse((o) => {
      if (!o.isMesh) return;
      const k = o.material.uuid + sciana; let m = kopie.get(k);
      if (!m) { kopie.set(k, m = o.material.clone()); if (sciana) Object.assign(m, this.stencil); m.userData.baza = [m.transparent, m.depthWrite]; oswietl(m); }
      o.material = m; if (!m.transparent) o.renderOrder = sciana ? -2 : -4;
    });
    this.mats = [...kopie.values()];
    sc.updateMatrixWorld(true);
    this.przeszkody = this.zmierzMeble(meble, sc); this.drzwi = this.zmierzDrzwi(sciany, sc);
    this.g.add(sc);
    this.pokazWidok();
  }
  // Droga kostuchy: każdy mebel pocięty na pasy po 30 cm, żeby narożna kanapa nie zajmowała całego prostokąta.
  zmierzMeble(meble, sc) {
    const inv = sc.matrixWorld.clone().invert(), m = new THREE.Matrix4(), a = V(), b = V(), c = V(), wy = [];
    for (const mebel of meble.children) {
      const pasy = new Map(); let top = -Infinity;
      mebel.traverse((o) => {
        if (!o.isMesh) return;
        m.multiplyMatrices(inv, o.matrixWorld); const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, w = (i) => (ix ? ix.getX(i) : i);
        for (let i = 0; i < n; i += 3) {
          a.fromBufferAttribute(p, w(i)).applyMatrix4(m); b.fromBufferAttribute(p, w(i + 1)).applyMatrix4(m); c.fromBufferAttribute(p, w(i + 2)).applyMatrix4(m);
          const s = Math.min(40, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.12)));
          for (let j = 0; j <= s; j++) for (let k = 0; k <= s - j; k++) {
            const u = j / s, v = k / s, q = 1 - u - v, x = a.x * q + b.x * u + c.x * v, y = a.y * q + b.y * u + c.y * v, z = a.z * q + b.z * u + c.z * v;
            if (y < 0.12 || y > 1.9) continue;      // dywan i to, co wisi wysoko, nie przeszkadza
            top = Math.max(top, y); const nr = Math.floor(z / 0.3); let P = pasy.get(nr); if (!P) pasy.set(nr, P = []);
            P.push([x, z]); if (P.length > 400) pasy.set(nr, convexHull(P));
          }
        }
      });
      for (const P of pasy.values()) { const h = convexHull(P); if (h.length >= 3) wy.push({ nazwa: mebel.name, poly: h, top }); }
    }
    return wy;
  }
  // Drzwi modelu mają ościeżnicę i skrzydło grubsze niż płaszczyzna ze skanu, więc ogień wychodzi tuż przed nie.
  zmierzDrzwi(sciany, sc) {
    const inv = sc.matrixWorld.clone().invert(), m = new THREE.Matrix4(), v = V(), { obrys, srodek } = this.dane;
    return this.dane.elementy.filter((e) => e.typ === 'door' && e.szer).map((e) => {
      let u = [1, 0], bd = Infinity;
      obrys.forEach((a, i) => { const b = obrys[(i + 1) % obrys.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], d = Math.abs((e.x - a[0]) * w[1] - (e.z - a[1]) * w[0]); if (d < bd) { bd = d; u = w; } });
      let n = [-u[1], u[0]]; if (n[0] * (srodek[0] - e.x) + n[1] * (srodek[1] - e.z) < 0) n = [-n[0], -n[1]];
      let wyst = 0, lo = Infinity, hi = -Infinity;      // wystawanie ościeżnicy i jej brzegi (skaner bywa hojny: łączy drzwi z kawałkiem ściany)
      sciany.traverse((o) => { if (!o.isMesh) return; m.multiplyMatrices(inv, o.matrixWorld); const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); const dx = v.x - e.x, dz = v.z - e.z, q = dx * n[0] + dz * n[1]; if (v.y > 0.1 && v.y < 2 && Math.abs(dx * u[0] + dz * u[1]) < e.szer / 2 && q > 0.004 && q < 0.1) { const t = dx * u[0] + dz * u[1]; wyst = Math.max(wyst, q); if (v.y > 0.3) { lo = Math.min(lo, t); hi = Math.max(hi, t); } } } });
      let t = 0, szer = e.szer; if (hi - lo > 0.65 && hi - lo < e.szer - 0.05) { t = (lo + hi) / 2; szer = hi - lo - 0.04; }
      return { ...e, u, szer, x: e.x + u[0] * t + n[0] * (wyst + 0.005), z: e.z + u[1] * t + n[1] * (wyst + 0.005) };
    });
  }

  // ---------- położenie ----------
  // naSkan: dopasowany do prawdziwych ścian; inaczej stoi swobodnie wokół gracza (inny pokój, VR, komputer)
  nowaSesja() { this.wolne = null; this.obrot = 0; this.recznie(false); }
  // gracz staje na dywanie, twarzą do drzwi
  postaw(gracz, f, y = 0) { const rot = Math.atan2(f.x, f.z), c = Math.cos(rot), s = Math.sin(rot), px = 2.36, pz = -0.45; this.wolne = { x: gracz.x - (px * c + pz * s), y, z: gracz.z - (-px * s + pz * c), rot }; }
  ustaw(ar, items) {
    this.ar = ar; this.ust = null; this.naSkan = false; if (!this.model) return;
    const d = ar && this.tryb === 'auto' ? dopasuj(this.dane, items) : null;
    if (d) { this.naSkan = true; this.pewne = d.pewne || !!this.obrot; this.ust = d; } else this.ust = this.wolne;
    this.odswiez();
  }
  odswiez() {
    if (!this.ust) return; const { x, y, z, rot } = this.ust, [mx, mz] = this.dane.srodek, T = (a, b) => new THREE.Matrix4().makeTranslation(a, 0, b), k = this.kor;
    this.g.matrixAutoUpdate = false; this.g.matrix.makeRotationY(rot).setPosition(x, y, z);
    if (this.naSkan) this.g.matrix.multiply(T(mx + k.x, mz + k.z)).multiply(new THREE.Matrix4().makeRotationY(k.rot + this.obrot)).multiply(T(-mx, -mz));
    this.g.updateMatrixWorld(true);
    const o = this.dane.elementy.find((e) => e.typ === 'window'); if (o) U.uOkno.value.set(o.x, o.y ?? 1.5, o.z).applyMatrix4(this.g.matrix);
  }
  // przesunięcie modelu w metrach świata i obrót w radianach (swobodnie: wokół gracza)
  popraw(wx, wz, rot, gracz) {
    const u = this.ust;
    if (this.naSkan) { const c = Math.cos(u.rot), s = Math.sin(u.rot); this.kor.x += wx * c - wz * s; this.kor.z += wx * s + wz * c; this.kor.rot += rot; }
    else { const c = Math.cos(rot), s = Math.sin(rot), dx = u.x - gracz.x, dz = u.z - gracz.z; u.x = gracz.x + dx * c + dz * s + wx; u.z = gracz.z - dx * s + dz * c + wz; u.rot += rot; }
    this.odswiez();
  }
  zapiszPoprawke() { if (this.naSkan) zapis('pokoj-ar-korekta', this.kor); }
  odwroc() { this.obrot = this.obrot ? 0 : Math.PI; this.pewne = true; this.odswiez(); }
  zmienTryb() { this.recznie(false); this.tryb = this.tryb === 'auto' ? 'swobodnie' : 'auto'; zapis('kostucha-ustawienie', this.tryb); }
  // ręczne dopasowanie: na ten czas model jest przejrzysty, żeby było widać prawdziwe ściany
  recznie(w) { if (this.reczne === w) return; if (w) { this.widokPrzed = this.widok; this.widok = 'przejrzysty'; } else if (this.reczne) { this.widok = this.widokPrzed; this.zapiszPoprawke(); } this.reczne = w; this.pokazWidok(); }
  ustawWidok(w) { this.widok = w; zapis('kostucha-pokoj', w); this.pokazWidok(); }
  nastepnyWidok() { this.recznie(false); let w = WIDOKI[(WIDOKI.indexOf(this.widok) + 1) % 3]; if (!this.ar && w === 'przejrzysty') w = 'wylaczony'; this.ustawWidok(w); }
  pokazWidok() { const pol = this.widok === 'przejrzysty' && this.ar; U.uKryj.value = pol ? 0.55 : 1; for (const m of this.mats || []) { const [t] = m.userData.baza, tr = t || pol; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } } }

  // pokój w tym samym zapisie, co skan z gogli
  items() {
    const M = this.g.matrix, H = this.dane.wysokosc, w = (x, y, z) => V(x, y, z).applyMatrix4(M), wy = [], o = this.dane.obrys;
    const pion = (label, a, b, y0, y1) => { const p = [w(a[0], y0, a[1]), w(b[0], y0, b[1]), w(b[0], y1, b[1]), w(a[0], y1, a[1])]; wy.push({ label, pts: p, tris: [p[0], p[1], p[2], p[0], p[2], p[3]], plane: true, vertical: true }); };
    wy.push({ label: 'floor', pts: o.map((p) => w(p[0], 0, p[1])), tris: [], plane: true });
    o.forEach((a, i) => pion('wall', a, o[(i + 1) % o.length], 0, H));
    for (const d of this.drzwi) { const k = d.szer / 2; pion('door', [d.x - d.u[0] * k, d.z - d.u[1] * k], [d.x + d.u[0] * k, d.z + d.u[1] * k], 0, (d.y ?? 1) + (d.wys ?? 2) / 2); }
    for (const p of this.przeszkody) wy.push({ label: p.nazwa.toLowerCase().replace(/wall|door|window|floor|art/g, ''), pts: p.poly.flatMap(([x, z]) => [w(x, 0.05, z), w(x, p.top, z)]), tris: [], plane: false });
    return wy;
  }
  get ileMebli() { return new Set(this.przeszkody.map((p) => p.nazwa)).size; }

  // lampa: 0–1, ogien: 0–1 w miejscu drzwi; zwraca 1, gdy uderzył piorun
  update(dt, lampa, ogien, drzwi) {
    this.t += dt; let grzmot = 0; this.lampa += (lampa - this.lampa) * Math.min(1, dt * 14);
    this.doBl -= dt; if (this.doBl <= 0) { this.doBl = 12 + Math.random() * 16; this.blysk = 1; grzmot = 1; } this.blysk = Math.max(0, this.blysk - dt * 1.5);
    U.uLampa.value = this.lampa; U.uBlysk.value = this.blysk > 0.55 ? (Math.sin(this.blysk * 60) > -0.2 ? 1 : 0.15) : this.blysk * 0.8;
    U.uOgien.value = ogien * (0.88 + 0.12 * Math.sin(this.t * 11 + Math.sin(this.t * 5.3) * 2)); if (drzwi) U.uDrzwi.value.copy(drzwi.c).addScaledVector(drzwi.n, 0.15).setY(drzwi.c.y + 0.9);
    return grzmot;
  }
}
