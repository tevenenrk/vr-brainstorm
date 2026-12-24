import * as THREE from 'three';
import { rozgrzej } from './usprawnienia.js';

// Modele z paczki ASSETY_VR z dokładnością zależną od odległości.
// Każda rzecz ma 4 wersje: pełną (ok. 10–30 tys. trójkątów, wczytywaną dopiero, gdy podejdziesz, i zwalnianą z pamięci,
// gdy odejdziesz) oraz trzy lekkie z assety-vr/lod/ (ok. 5000, 1000 i 250). O wyborze decyduje rozmiar na ekranie w pikselach,
// więc powiększenie makiety też odsłania szczegóły.
//
// Zasady gry się nie zmieniają: moduł czyta położenia z istniejącego InstancedMesh („źródło”), chowa je i rysuje model.
// Wyłączenie (setOn(false)) pokazuje źródło z powrotem, czyli stary wygląd.
//
//   const lod = new Lod({ klucz: 'artyleria' });
//   lod.podepnij(tankMesh, { model: 'czolg', dopasuj: macierz, barwa: 0.4 });
//   w pętli, tuż przed render(): lod.update(renderer, camera);

const PROG = [420, 105, 32];                 // rozmiar w pikselach: ≥ pełny, ≥ poziom 1, ≥ poziom 2, mniej = poziom 3
const _kl = [0, 0, 0];
const DROBNE = 20;          // poniżej tylu pikseli wysokości: najprostszy kształt
const ZWOLNIJ_PO = 25;                       // s bez użycia, po których pełny model znika z pamięci
const _inv = new THREE.Matrix4(), _p = new THREE.Vector3(), _f = new THREE.Vector3();

// ---------- pliki ----------
const pliki = new Map();
function lekki(baza, nazwa) {
  const url = `${baza}lod/${nazwa}.lod`;
  if (!pliki.has(url)) pliki.set(url, (async () => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
    const map = await Promise.all(h.poziomy.map(async (l) => {
      if (!l.tex) return null;
      const bmp = await createImageBitmap(new Blob([new Uint8Array(buf, o + l.tex[0], l.tex[1])], { type: 'image/webp' }), { colorSpaceConversion: 'none' });
      const m = new THREE.Texture(bmp); m.flipY = false; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; m.needsUpdate = true; return m;
    }));
    const geo = h.poziomy.map((l) => {
      const g = new THREE.BufferGeometry(), q = new Uint16Array(buf, o + l.P[0], l.P[1]), P = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) { const a = i % 3; P[i] = h.lo[a] + q[i] / 65535 * (h.hi[a] - h.lo[a]); }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      const N4 = new Int8Array(buf, o + l.N[0], l.N[1]), N = new Float32Array(l.v * 3); for (let i = 0; i < l.v; i++) for (let a = 0; a < 3; a++) N[i * 3 + a] = N4[i * 4 + a] / 127;
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      if (l.U) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, o + l.U[0], l.U[1]), 2, true));
      if (l.C) { const C4 = new Uint8Array(buf, o + l.C[0], l.C[1]), C = new Float32Array(l.v * 3); for (let i = 0; i < l.v; i++) for (let a = 0; a < 3; a++) C[i * 3 + a] = (C4[i * 4 + a] / 255) ** 2; g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
      if (l.J) { g.setAttribute('lJ', new THREE.BufferAttribute(new Uint8Array(buf, o + l.J[0], l.J[1]), 4)); g.setAttribute('lW', new THREE.BufferAttribute(new Uint8Array(buf, o + l.W[0], l.W[1]), 4, true)); }
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o + l.I[0], l.I[1]), 1));
      return g;
    });
    return { h, geo, map };
  })());
  return pliki.get(url);
}
// nagrane ruchy postaci (assety-vr/lod/<nazwa>.ruch): macierze kości klatka po klatce
export async function ruchy(baza, nazwa) {
  const url = `${baza}lod/${nazwa}.ruch`;
  if (!pliki.has(url)) pliki.set(url, (async () => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const q = new Int16Array(buf, 4 + n), d = new Float32Array(q.length); for (let i = 0; i < q.length; i++) d[i] = q[i] * h.skala;
    return { ...h, d };           // d: [klatka][staw][3 wiersze × 4]
  })());
  return pliki.get(url);
}
let ladowarka = null;
async function pelny(baza, plik) {       // świeża kopia — właściciel zwalnia ją sam
  ladowarka ??= (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('../assety-vr/biblioteka/meshopt_decoder.module.js')]);
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  })();
  const g = await (await ladowarka).loadAsync(`${baza}gotowe/${plik}`), out = [];
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const s = o.geometry, n = s.attributes.position.count, geo = new THREE.BufferGeometry(), v = new THREE.Vector3();
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(s.attributes.position, i); if (!o.isSkinnedMesh) v.applyMatrix4(o.matrixWorld); v.toArray(P, i * 3);
      v.fromBufferAttribute(s.attributes.normal, i); if (!o.isSkinnedMesh) v.applyMatrix3(nm); v.normalize().toArray(N, i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (s.attributes.uv) geo.setAttribute('uv', s.attributes.uv);
    if (o.isSkinnedMesh) { geo.setAttribute('lJ', s.attributes.skinIndex); geo.setAttribute('lW', s.attributes.skinWeight); }
    geo.setIndex(s.index);
    out.push({ geo, m: o.material });
  });
  return out;
}

// ---------- ruch kości w karcie graficznej ----------
// ciecie: postać można narysować w dwóch kawałkach (przecięta mieczem) — numer klatki niesie wtedy też część i wysokość cięcia (patrz Warstwa.dodajCiety)
function ozywienie(mat, pal, wagi, plynnie, ciecie = false) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.lodPal = { value: pal };
    const wiersze = (f, w) => Array.from({ length: wagi }, (_, k) => `{ int j = int(lJ[${k}] + 0.5) * 3; float w = ${w}${wagi > 1 ? ` * lW[${k}]` : ''}; r0 += w * texelFetch(lodPal, ivec2(j, ${f}), 0); r1 += w * texelFetch(lodPal, ivec2(j + 1, ${f}), 0); r2 += w * texelFetch(lodPal, ivec2(j + 2, ${f}), 0); }`).join('\n');
    sh.vertexShader = `attribute vec4 lJ; attribute vec4 lW; attribute vec3 aF; uniform highp sampler2D lodPal;\n${sh.vertexShader}`
      .replace('void main() {', `void main() {
        vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0); int f0 = int(aF.x + 0.5);${ciecie ? 'int cz0 = f0 / 100000, wy0 = (f0 % 100000) / 1000; f0 = f0 % 1000;' : ''}
        ${wiersze('f0', plynnie ? '(1.0 - aF.z)' : '1.0')}
        ${plynnie ? `int f1 = int(aF.y + 0.5)${ciecie ? ' % 1000' : ''}; if (aF.z > 0.0) { ${wiersze('f1', 'aF.z')} }` : ''}
        ${wagi > 1 ? `float ws = ${Array.from({ length: wagi }, (_, k) => `lW[${k}]`).join('+')}; r0 /= ws; r1 /= ws; r2 /= ws;` : ''}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)));')
      .replace('#include <begin_vertex>', 'vec4 p4 = vec4(position, 1.0); vec3 transformed = vec3(dot(r0, p4), dot(r1, p4), dot(r2, p4));' + (ciecie ? ' vCie = vec2(cz0 == 0 ? 1.0 : (transformed.y - float(wy0) * 0.05) * (cz0 == 1 ? 1.0 : -1.0), float(cz0));' : ''));
    if (ciecie) {
      sh.vertexShader = 'varying vec2 vCie;\n' + sh.vertexShader;
      sh.fragmentShader = 'varying vec2 vCie;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCie.x < 0.0) discard;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (vCie.y > 0.5 && (!gl_FrontFacing || vCie.x < 0.018)) gl_FragColor = vec4(1.0, 0.36, 0.08, 1.0);');
    }
  };
  mat.customProgramCacheKey = () => `lod${wagi}${plynnie ? 'p' : ''}${ciecie ? 'c' : ''}`;
  return mat;
}

// Uproszczony spis trójkątów na tych samych wierzchołkach: wierzchołki z jednej kostki sklejają się w jeden (do cieni i bardzo dalekich rzeczy)
function uproszczony(geo, naile) {
  const P = geo.attributes.position, I = geo.index.array, b = new THREE.Box3().setFromBufferAttribute(P), w = b.getSize(new THREE.Vector3()), k = Math.max(w.x, w.y, w.z) / naile, m = new Map(), z = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) { const h = Math.floor((P.getX(i) - b.min.x) / k) + 64 * (Math.floor((P.getY(i) - b.min.y) / k) + 64 * Math.floor((P.getZ(i) - b.min.z) / k)); if (!m.has(h)) m.set(h, i); z[i] = m.get(h); }
  const o = [], byly = new Set();
  for (let i = 0; i < I.length; i += 3) { const a = z[I[i]], c = z[I[i + 1]], d = z[I[i + 2]]; if (a === c || c === d || a === d) continue; const s = [a, c, d].sort((x, y) => x - y).join(); if (byly.has(s)) continue; byly.add(s); o.push(a, c, d); }
  return o;
}

const wyslij = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };

// ---------- jeden rodzaj rzeczy w grze ----------
class Warstwa {
  // opts: model, rodzic, dopasuj (Matrix4: metry modelu → jednostki źródła), barwa (0..1, ile koloru strony), jasnosc, barwaD/jasnoscD (to samo dla rzeczy daleko — mocniej, żeby strony było widać),
  //       maxPelnych, maxBlisko, cien, moc (nasycenie koloru strony), odn (jasność koloru źródła, poniżej której rzecz ciemnieje: polegli, wraki), dodatki: [{ model, staw }] (np. broń w dłoni), prog (własne progi w px), swiatlo (dodatkowe rozświetlenie)
  constructor(lod, opts) {
    this.lod = lod; this.o = { barwa: 0, jasnosc: 1, odn: 0.42, moc: 1, maxPelnych: 2, maxBlisko: 24, cien: true, dodatki: [], prog: PROG, ...opts };
    this.n = 0; this.cap = 64; this.mac = new Float32Array(this.cap * 16); this.kol = new Float32Array(this.cap * 3); this.ani = new Float32Array(this.cap * 3);
    this.poz = null; this.pelny = null; this.uzyty = 0; this.gotowe = false; this.licz = [0, 0, 0, 0, 0]; this.grupa = new THREE.Group(); this.grupa.name = 'lod:' + this.o.model;
    this.blad = null; this.obietnica = this.wczytaj().catch((e) => { this.blad = e; console.warn('LOD', this.o.model, e.message); });
  }
  async wczytaj() {
    const { baza } = this.lod, fix = this.o.dopasuj || new THREE.Matrix4(), dod = this.o.dodatki;
    const [M, R, ...D] = await Promise.all([lekki(baza, this.o.model), this.o.ruch ? ruchy(baza, this.o.ruch) : null, ...dod.map((d) => lekki(baza, d.model))]);
    this.h = M.h; this.R = R;
    if (R) {
      const d = new Float32Array(R.klatki * R.stawy * 12), a = new THREE.Matrix4();      // dopasowanie wliczone w macierze kości
      for (let k = 0; k < R.klatki * R.stawy; k++) { const q = R.d.subarray(k * 12, k * 12 + 12); a.set(...q, 0, 0, 0, 1).premultiply(fix); const e = a.elements; d.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], k * 12); }
      this.pal = new THREE.DataTexture(d, R.stawy * 3, R.klatki, THREE.RGBAFormat, THREE.FloatType); this.pal.needsUpdate = true; this.palD = d;
      this.wys = R.wysokosc;
    }
        const lo = M.h.lo, hi = M.h.hi, b = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); if (R) b.set(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, R.wysokosc, 0.3));
    b.applyMatrix4(fix); this.srodek = b.getCenter(new THREE.Vector3()); this.wym = b.getSize(new THREE.Vector3()); this.rozmiar = Math.max(this.wym.x, this.wym.y, this.wym.z);
    // poziom 4: drobinki na ekranie — ten sam model co 3, ale ze sklejonymi wierzchołkami
    this.poz = [null, 1, 2, 3, 4].map((p) => { if (p === null) return null; const q = Math.min(p, 3) - 1; return this.poziom(p, [
      { geo: M.geo[q], map: M.map[q] },
      ...D.map((x, i) => ({ geo: x.geo[q], map: x.map[q], staw: R.dodatki[dod[i].staw] })),
    ]); });
    this.D = D;
    this.lod.rodzic(this).add(this.grupa); this.gotowe = true;
  }
  material(cz, p) {
    const o = { map: cz.geo.attributes.color ? null : cz.map, vertexColors: !!cz.geo.attributes.color };
    if (cz.nor) { o.normalMap = cz.nor; }
    if (cz.barwaM) o.color = cz.barwaM;
    const mat = new THREE.MeshLambertMaterial(o);
    if (this.o.swiatlo && o.map) { mat.emissive.set(0xffffff); mat.emissiveMap = o.map; mat.emissiveIntensity = this.o.swiatlo; }
    if (this.o.dwustronny || this.o.ciecie) mat.side = THREE.DoubleSide;
    if (this.o.maluj) this.o.maluj(mat, this.srodek, this.wym);
    if (this.R) ozywienie(mat, this.pal, p === 0 ? 4 : p === 1 ? 2 : 1, p < 2, !!this.o.ciecie);
    return mat;
  }
  poziom(p, czesci) {
    const cap = this.o.miejsc || 16, im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage), ic = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const af = this.R ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage) : null;
    const L = { p, cap, im, ic, af, siatki: [], tris: 0 };
    for (const cz of czesci) {
      const g = new THREE.BufferGeometry(); for (const k in cz.geo.attributes) g.setAttribute(k, cz.geo.attributes[k]); g.setIndex(cz.geo.index);
      if (!this.R && this.o.dopasuj) { for (const k of ['position', 'normal']) g.setAttribute(k, g.attributes[k].clone()); g.applyMatrix4(this.o.dopasuj); }
      if (cz.staw !== undefined) { const n = g.attributes.position.count, j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = cz.staw; w[i * 4] = 255; } g.setAttribute('lJ', new THREE.BufferAttribute(j, 4)); g.setAttribute('lW', new THREE.BufferAttribute(w, 4, true)); }
      if (af) g.setAttribute('aF', af);
      const mat = this.material(cz, p), m = new THREE.InstancedMesh(g, mat, 0);
      m.instanceMatrix = im; m.instanceColor = ic; m.count = 0; m.frustumCulled = false; m.castShadow = this.o.cien && p > 0; m.receiveShadow = !!this.o.lapieCien;
      if (this.o.cien && p === 0) m.castShadow = true;
      if (p >= 3) {
        const mn = uproszczony(g, this.R ? 10 : 12), I = g.index.array, pelno = I.length;
        if (p === 4 && this.R && mn.length) g.setIndex(mn);
        else if (m.castShadow && mn.length) { // cień z daleka: uproszczony kształt z tej samej geometrii
          const X = new Uint32Array(pelno + mn.length); X.set(I); X.set(mn, pelno); g.setIndex(new THREE.BufferAttribute(X, 1)); g.setDrawRange(0, pelno);
          m.onBeforeShadow = () => { g.setDrawRange(pelno, mn.length); }; m.onAfterShadow = () => { g.setDrawRange(0, pelno); };
        }
        if (p === 4 && this.R && m.castShadow) {      // drobinki: cień jeszcze prostszy
          const M = g.index.array, c2 = uproszczony(g, 6); if (c2.length > 60 && c2.length < M.length) { const X = new Uint32Array(M.length + c2.length), ile = M.length; X.set(M); X.set(c2, ile); g.setIndex(new THREE.BufferAttribute(X, 1)); g.setDrawRange(0, ile); m.onBeforeShadow = () => { g.setDrawRange(ile, c2.length); }; m.onAfterShadow = () => { g.setDrawRange(0, ile); }; }
        }
      }
      if (this.R && m.castShadow) m.customDepthMaterial = ozywienie(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.pal, p === 0 ? 2 : 1, false);
      m.name = `${this.o.model}:${p}`; this.grupa.add(m); L.siatki.push(m); L.tris += Math.min(g.drawRange.count, g.index.count) / 3;
    }
    return L;
  }
  miejsce(L, n) {
    if (n <= L.cap) return;
    while (L.cap < n) L.cap *= 2;
    for (const [k, w] of [['im', 16], ['ic', 3], ['af', 3]]) { if (!L[k]) continue; L[k].array = new Float32Array(L.cap * w); L[k] = new THREE.InstancedBufferAttribute(L[k].array, w).setUsage(THREE.DynamicDrawUsage); }
    for (const m of L.siatki) { m.instanceMatrix.dispose?.(); m.dispose(); m.instanceMatrix = L.im; m.instanceColor = L.ic; if (L.af) m.geometry.setAttribute('aF', L.af); }
  }
  async wczytajPelny() {
    if (this.pelny) return; this.pelny = 'czeka';
    try {
      const cz = await pelny(this.lod.baza, this.h.plik), oldD = this.D.map((x, i) => ({ geo: x.geo[0], map: x.map[0], staw: this.R.dodatki[this.o.dodatki[i].staw] }));
      // duże tekstury po jednej, z przerwą — wszystkie naraz przycinały obraz
      for (const c of cz) for (const k of ['map', 'normalMap']) if (c.m[k]) { c.m[k].anisotropy = 8; this.lod.renderer?.initTexture(c.m[k]); await new Promise((r) => { setTimeout(r, 50); }); }
      const L0 = this.poziom(0, [...cz.map((c) => ({ geo: c.geo, map: c.m.map, nor: c.m.normalMap, barwaM: c.m.color })), ...oldD]);
      if (this.lod.renderer) await Promise.race([rozgrzej(this.lod.renderer, this.scena(), this.lod.kamera), new Promise((r) => { setTimeout(r, 3000); })]);
      this.poz[0] = L0;
      this.pelny = cz;
    } catch (e) { console.warn('LOD pełny', this.o.model, e.message); this.pelny = 'brak'; }
  }
  scena() { let o = this.grupa; while (o.parent) o = o.parent; return o; }
  zwolnijPelny() {
    if (!Array.isArray(this.pelny)) return;
    for (const c of this.pelny) { c.geo.dispose(); for (const v of Object.values(c.m)) if (v?.isTexture) { v.dispose(); v.source?.data?.close?.(); } c.m.dispose(); }
    for (const m of this.poz[0].siatki) { this.grupa.remove(m); m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); }
    this.poz[0] = null; this.pelny = null;
  }

  // ---------- co klatkę ----------
  zacznij() { this.n = 0; }
  // zKlip, zT, u: płynne przejście z innej pozy (u = 0 poza stara, 1 nowa), np. z biegu w upadek
  dodaj(mat, i16, r, g, b, clip, t, zKlip, zT = 0, u = 1) {
    if (this.n >= this.cap) { this.cap *= 2; for (const k of ['mac', 'kol', 'ani']) { const a = new Float32Array(this.cap * (k === 'mac' ? 16 : 3)); a.set(this[k]); this[k] = a; } }
    const n = this.n++;
    for (let k = 0, o = n * 16; k < 16; k++) this.mac[o + k] = mat[i16 + k];
    this.kol[n * 3] = r; this.kol[n * 3 + 1] = g; this.kol[n * 3 + 2] = b;
    if (this.R) { this.klatka(clip, t, this.ani, n * 3); if (zKlip && u < 1) { const A = this.ani, o = n * 3, b = A[o + 2] > 0.5 ? A[o + 1] : A[o]; this.klatka(zKlip, zT, A, o); if (A[o + 2] > 0.5) A[o] = A[o + 1]; A[o + 1] = b; A[o + 2] = u; } }
  }
  // jak dodaj(), ale sam pilnuje płynnego przejścia między ruchami postaci s
  plynnie(s, mat, r, g, b, klip, t, dt = 1 / 72, czas = 0.16) {
    const a = s._an ??= { k: klip, t, pk: null, pt: 0, u: 1 };
    if (klip !== a.k) { a.pk = a.k; a.pt = a.t; a.u = 0; a.k = klip; }
    a.t = t; if (a.u < 1) a.u = Math.min(1, a.u + dt / czas);
    this.dodaj(mat.elements, 0, r, g, b, klip, t, a.pk, a.pt, a.u * a.u * (3 - 2 * a.u)); s._k = klip; s._t = t;
  }
  // jedna z dwóch połówek przeciętej postaci (czesc: 1 góra, 2 dół; wys: wysokość cięcia w m) — tylko warstwy z opcją „ciecie”
  dodajCiety(mat, r, g, b, klip, t, czesc, wys) {
    this.dodaj(mat.elements, 0, r, g, b, klip, t); const o = (this.n - 1) * 3, d = czesc * 100000 + Math.round(wys * 20) * 1000; this.ani[o] += d; this.ani[o + 1] += d;
  }
  // położenie i kierunek (oś Y) stawu dla postaci rysowanej przez plynnie() — z przejściem między klatkami i ruchami
  stawPlynny(nazwa, s, P, D) {
    const a = s._an, j = this.R.dodatki[nazwa], q = this.palD, w = a.u * a.u * (3 - 2 * a.u); P.set(0, 0, 0); D.set(0, 0, 0);
    const kl = (f, k) => { if (k < 1e-3) return; const o = (f * this.R.stawy + j) * 12; P.x += q[o + 3] * k; P.y += q[o + 7] * k; P.z += q[o + 11] * k; D.x += q[o + 1] * k; D.y += q[o + 5] * k; D.z += q[o + 9] * k; };
    const ruch = (klip, t, k) => { this.klatka(klip, t, _kl); const [x, y, u] = _kl; kl(x, k * (1 - u)); kl(y, k * u); };
    ruch(a.k, a.t, a.pk ? w : 1); if (a.pk && w < 1) ruch(a.pk, a.pt, 1 - w); D.normalize(); return P;
  }
  // klip zapętlony: t = numer cyklu (część ułamkowa to faza); klip „taśma”: t od 0 do 1
  klatka(nazwa, t = 0, out = [0, 0, 0], o = 0) {
    const c = this.R.klipy[nazwa] || this.R.klipy[this.R.domyslny];
    let f = c.petla ? (t - Math.floor(t)) * c.n : Math.max(0, Math.min(1, t)) * (c.n - 1); let a = Math.floor(f); const u = f - a; a = Math.min(a, c.n - 1);
    out[o] = c.od + a; out[o + 1] = c.od + (c.petla ? (a + 1) % c.n : Math.min(c.n - 1, a + 1)); out[o + 2] = u; return out;
  }
  // macierz dodatkowego stawu (np. dłoni) w jednostkach źródła
  staw(nazwa, clip, t, out) {
    const a = this.klatka(clip, t, _kl)[0], j = this.R.dodatki[nazwa], q = this.palD, o = (a * this.R.stawy + j) * 12;
    return out.set(q[o], q[o + 1], q[o + 2], q[o + 3], q[o + 4], q[o + 5], q[o + 6], q[o + 7], q[o + 8], q[o + 9], q[o + 10], q[o + 11], 0, 0, 0, 1);
  }
  rozdziel(camPos, camFwd, pxRad, teraz) {
    const [T0, T1, T2] = this.o.prog, B = this.lod.zapas, n = this.n, licz = (this._licz ??= [0, 0, 0, 0, 0]).fill(0);
    const px = (this._px ??= new Float32Array(256)).length < n ? (this._px = new Float32Array(this.cap)) : this._px, lv = (this._lv ??= new Uint8Array(256)).length < n ? (this._lv = new Uint8Array(this.cap)) : this._lv;
    const kand = (this._kand ??= []), bl = (this._bl ??= []); kand.length = bl.length = 0; const M = this.mac, s = this.srodek, W = this.wym;
    for (let i = 0; i < n; i++) {
      const o = i * 16, sc = Math.hypot(M[o + 4], M[o + 5], M[o + 6]); if (sc < 1e-6) { lv[i] = 9; continue; }
      const x = M[o] * s.x + M[o + 4] * s.y + M[o + 8] * s.z + M[o + 12] - camPos.x, y = M[o + 1] * s.x + M[o + 5] * s.y + M[o + 9] * s.z + M[o + 13] - camPos.y, z = M[o + 2] * s.x + M[o + 6] * s.y + M[o + 10] * s.z + M[o + 14] - camPos.z;
      const d = Math.sqrt(x * x + y * y + z * z), R = Math.max(W.y * sc, W.x * Math.hypot(M[o], M[o + 1], M[o + 2]), W.z * Math.hypot(M[o + 8], M[o + 9], M[o + 10]));
      if (d > R * 2 && x * camFwd.x + y * camFwd.y + z * camFwd.z < d * 0.2) { lv[i] = 9; continue; }      // za plecami
      const q = R / Math.max(d - R * 0.4, R * 0.05) * pxRad * B; px[i] = q;
      if (q >= T0) kand.push(i); if (q >= T1) bl.push(i);
      lv[i] = q >= T1 ? 1 : q >= T2 ? 2 : q >= DROBNE ? 3 : 4;
    }
    const bliz = (a, b) => px[b] - px[a];
    if (bl.length > this.o.maxBlisko) { bl.sort(bliz); for (let k = this.o.maxBlisko; k < bl.length; k++) lv[bl[k]] = 2; }
    const maxP = this.lod.pelneWl ? this.o.maxPelnych : 0;
    if (kand.length && maxP) {
      this.uzyty = teraz;
      if (!this.pelny) this.wczytajPelny();
      if (this.poz[0]) { kand.sort(bliz); for (let k = 0; k < Math.min(maxP, kand.length); k++) lv[kand[k]] = 0; }
    } else if (this.poz[0] && teraz - this.uzyty > ZWOLNIJ_PO) this.zwolnijPelny();
    for (let i = 0; i < n; i++) if (lv[i] < 9) licz[lv[i]]++;
    for (let p = 0; p < 5; p++) if (this.poz[p]) { this.miejsce(this.poz[p], licz[p]); }
    const w = (this._w ??= [0, 0, 0, 0, 0]).fill(0), { barwa: bB, jasnosc: jB, barwaD = bB, jasnoscD = jB, odn, moc } = this.o;
    for (let i = 0; i < n; i++) {
      const p = lv[i]; if (p > 4) continue;
      const L = this.poz[p], k = w[p]++, im = L.im.array, ic = L.ic.array;
      for (let q = 0, a = k * 16, b = i * 16; q < 16; q++) im[a + q] = M[b + q];
      if (this.o.kolor) this.o.kolor(this.kol, i * 3, ic, k * 3);
      else { const r = this.kol[i * 3], g = this.kol[i * 3 + 1], b = this.kol[i * 3 + 2], mx = Math.max(r, g, b, 1e-3), u = Math.min(1, Math.max(0, (px[i] - 24) / 110)), barwa = barwaD + (bB - barwaD) * u, f = (jasnoscD + (jB - jasnoscD) * u) * Math.min(1, mx / odn); ic[k * 3] = (1 + ((r / mx) ** moc - 1) * barwa) * f; ic[k * 3 + 1] = (1 + ((g / mx) ** moc - 1) * barwa) * f; ic[k * 3 + 2] = (1 + ((b / mx) ** moc - 1) * barwa) * f; }
      if (L.af) { const A = L.af.array; A[k * 3] = this.ani[i * 3]; A[k * 3 + 1] = this.ani[i * 3 + 1]; A[k * 3 + 2] = this.ani[i * 3 + 2]; if (p > 1 && A[k * 3 + 2] > 0.5) A[k * 3] = A[k * 3 + 1]; }
    }
    let tr = 0;
    for (let p = 0; p < 5; p++) {
      const L = this.poz[p]; if (!L) continue;
      for (const m of L.siatki) { m.count = licz[p]; m.visible = licz[p] > 0; }
      if (licz[p]) { wyslij(L.im, licz[p] * 16); wyslij(L.ic, licz[p] * 3); if (L.af) wyslij(L.af, licz[p] * 3); }
      tr += L.tris * licz[p];
    }
    this.licz = licz; this.tris = tr; return tr;
  }
}

export class Lod {
  constructor({ baza = './assety-vr/', klucz = 'gra', budzet = 260000 } = {}) {
    this.baza = baza; this.klucz = 'modele.' + klucz; this.budzet = budzet; this.zapas = 1; this.warstwy = []; this.zrodla = []; this.pelneWl = true; this.tris = 0;
    let on = true; try { on = localStorage.getItem(this.klucz) !== '0'; } catch { /* brak pamięci przeglądarki */ }
    const u = new URLSearchParams(location.search).get('modele'); if (u !== null) on = u !== '0';
    this.on = on; this.onZmiana = null;
  }
  rodzic(w) { return w.o.rodzic; }
  // warstwa wypełniana ręcznie: w.zacznij(), w.dodaj(…)
  warstwa(opts) { const w = new Warstwa(this, opts); this.warstwy.push(w); return w; }
  // warstwy wypełniane z InstancedMesh; opts.wybor(i) → numer warstwy, gdy podano kilka
  podepnij(src, opts, wybor = null) {
    const lista = (Array.isArray(opts) ? opts : [opts]).map((o) => this.warstwa({ rodzic: src.parent, cien: src.castShadow, lapieCien: src.receiveShadow, ...o }));
    const z = { src, lista, wybor, schowaj: opts.schowaj || [] }; src.userData.klip = []; src.userData.t = []; this.zrodla.push(z); return z;
  }
  // siatki, które mają zniknąć razem ze źródłem (np. dachy domków)
  schowaj(z, ...siatki) { z.schowaj.push(...siatki); return z; }
  gotowe() { return Promise.all(this.warstwy.map((w) => w.obietnica)); }
  aktywne(w) { return this.on && w.gotowe; }
  setOn(v) { this.on = v; try { localStorage.setItem(this.klucz, v ? '1' : '0'); } catch { /* nic */ } this.onZmiana?.(v); }
  przelacz() { this.setOn(!this.on); return this.on; }
  get opis() { return this.on ? 'Modele: szczegółowe' : 'Modele: proste (stare)'; }

  update(renderer, camera) {
    this.renderer = renderer; this.kamera = camera;
    if (!this.ciepla && this.on && this.warstwy.length && this.warstwy.every((w) => w.gotowe || w.blad)) { this.ciepla = true; const w = this.warstwy.find((x) => x.gotowe); if (w) rozgrzej(renderer, w.scena(), camera); }
    const teraz = performance.now() / 1000;
    const xr = renderer.xr?.isPresenting, cam = camera; cam.updateWorldMatrix(true, false);
    const pxRad = xr ? 850 : renderer.domElement.clientHeight / 2 * (cam.projectionMatrix.elements[5] || 1.7);
    this.tris = 0;
    for (const z of this.zrodla) {
      const ok = this.on && z.lista.every((w) => w.gotowe), S = z.src;
      if (z.stan !== ok) { z.stan = ok; S.userData.wl = ok; S.visible = !ok; for (const m of z.schowaj) m.visible = !ok; }
      for (const w of z.lista) w.zacznij();
      if (!ok) continue;
      const A = S.instanceMatrix.array, C = S.instanceColor?.array, { klip, t } = S.userData;
      for (let i = 0; i < S.count; i++) { const w = z.lista[z.wybor ? z.wybor(i) : 0]; if (w) w.dodaj(A, i * 16, C ? C[i * 3] : 1, C ? C[i * 3 + 1] : 1, C ? C[i * 3 + 2] : 1, klip[i], t[i]); }
    }
    for (const w of this.warstwy) {
      if (!w.gotowe) continue;
      const wid = this.on && w.n > 0; w.grupa.visible = wid; if (!wid) { w.licz = [0, 0, 0, 0, 0]; if (w.poz[0] && teraz - w.uzyty > ZWOLNIJ_PO) w.zwolnijPelny(); continue; }
      const par = w.grupa.parent; par.updateWorldMatrix(true, false); _inv.copy(par.matrixWorld).invert();
      _p.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(_inv); _f.set(0, 0, -1).transformDirection(cam.matrixWorld).transformDirection(_inv);
      this.tris += w.rozdziel(_p, _f, pxRad, teraz);
    }
    // gdy na ekranie robi się za gęsto, progi przesuwają się bliżej — tłum zostaje w lekkich wersjach
    if (this.tris > this.budzet) this.zapas = Math.max(0.25, this.zapas * 0.96); else if (this.zapas < 1 && this.tris < this.budzet * 0.8) this.zapas = Math.min(1, this.zapas * 1.01);
  }
  stan() { return { on: this.on, tris: Math.round(this.tris), zapas: +this.zapas.toFixed(2), warstwy: this.warstwy.map((w) => ({ m: w.o.model, n: w.n, licz: w.licz, pelny: Array.isArray(w.pelny) ? 'jest' : w.pelny, blad: w.blad?.message })) }; }
}
// skala + obrót wokół Y + przesunięcie — do „dopasuj”
export const dopasuj = (skala, obrot = 0, x = 0, y = 0, z = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), obrot), Array.isArray(skala) ? new THREE.Vector3(...skala) : new THREE.Vector3(skala, skala, skala));
