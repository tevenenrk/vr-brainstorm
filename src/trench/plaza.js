import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TrenchMap, TX0, TX1, TZ0, TZ1, ZZ0, fbm, sm, canvasTex, speckle } from './world.js';
import { materialWody } from '../medieval/grunt.js';
import { zdzbla } from '../medieval/przyroda.js';
import { mulberry32 } from '../terrain.js';

// Druga mapa: plaża z czerwca 1944. Obrońcy siedzą w okopach i bunkrach na szczycie skarpy (ta sama strefa okopów co na
// pierwszej mapie), atakujący podpływają łodziami desantowymi od północy (−Z), biegną przez piasek między zaporami,
// mają chwilę osłony za wałem z kamieni i wspinają się na skarpę.
export const WODA = -10.4;
const DNO = -8, SKARPA = 34, WAL = -48, LAD_Z = -137;
const TORY = [-66, -44, -22, 0, 22, 44, 66];
const BUNKRY = [1, 6];                              // numery stanowisk z betonowym bunkrem
const mul = (g, r, gg, b) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const pud = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
// kanał w skarpie: osłonięte dojście dla atakujących
const jar = (x, z) => { let k = 0; for (const [x0, f] of [[-13, 0], [31, 2]]) { const d = x - x0 - Math.sin(z / 7 + f) * 3; k = Math.max(k, Math.exp(-((d / 2.4) ** 2))); } return k; };

export class BeachMap extends TrenchMap {
  ustaw() {
    this.nazwa = 'plaza'; this.front = -5; this.bayFloor = -1.0; this.parapet = 0.28; this.wireZ = [-30, -43.5]; this.spawnZ = [LAD_Z, LAD_Z]; this.gesto = -146; this.stylMG = 'ckm';
    this.klimat = { mgla: 0x8f999e, gestosc: 0.0046, dym: { niebo: 1.05, slonce: 0.95 }, gora: 0x64727e, srodek: 0x9aa2a4, niebo: 0xdfe8ee, ziemia: 0x5c5140, sila: 1.7, slonce: 0xfff0dc, silaS: 1.35 }; this.woda = WODA;
  }
  leje() { for (let k = 0; k < 52; k++) { const naSk = k > 40, z = naSk ? -14 - this.rng() * 22 : -54 - this.rng() * 62, x = -82 + this.rng() * 164, r = 1.5 + this.rng() * 2.6; this.craters.push({ x, z, r, d: r * (naSk ? 0.2 : 0.3 + this.rng() * 0.14) }); } }
  // przekrój: skarpa, wał z kamieni, piasek opadający do morza
  profil(x, z) {
    const d = ZZ0 - z, t = Math.min(1, Math.max(0, d / SKARPA)); let h = DNO * t;
    if (d > 0 && d < SKARPA + 4) h -= jar(x, z) * 1.3 * sm(3, 9, d) * (1 - sm(27, 36, d));
    const zw = WAL + Math.sin(x / 13) * 1.4; h += 1.15 * Math.exp(-(((z - zw) / 1.9) ** 2)) * (0.82 + 0.18 * Math.sin(x / 3.1));
    if (z < WAL) h -= Math.min(WAL - z, 90) * 0.028 + Math.max(0, WAL - z - 90) * 0.05;
    return h;
  }
  gen(x, z) {
    const wx = Math.max(-50 - x, x - 50, 0); if (wx === 0 && z >= ZZ0 && z <= 34) return 0;
    const poza = Math.max(wx, ZZ0 - z, z - 34, 0); let h = z < ZZ0 ? this.profil(x, z) : 0;
    const pl = sm(-40, -52, z); h += (fbm(this.n1, x / 22, z / 22, 3) * 0.75 + fbm(this.n2, x / 5, z / 5, 2) * 0.13) * sm(0, 7, poza) * (1 - pl * 0.72);
    if (pl > 0) h += Math.sin(z * 0.42 + fbm(this.n1, x / 25, z / 40, 2) * 5) * 0.07 * pl;      // zmarszczki po odpływie
    if (z > 34) h += sm(34, TZ1, z) * 2.2; h += sm(55, 88, Math.abs(x)) * sm(-60, -20, z) * 2.5;
    for (const c of this.craters) { const d = Math.hypot(x - c.x, z - c.z) / c.r; if (d < 1) h -= c.d * (1 - d * d) ** 1.2; else if (d < 1.45) h += c.d * 0.32 * Math.sin(((d - 1) / 0.45) * Math.PI); }
    return h;
  }
  tekstura() { const rng = this.rng; return canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c4c2bc'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5200, ['#b2afa8', '#d6d4ce', '#a29f98', '#cfcdc6', '#8f8c86', '#e2e0da'], rng, 2.4); speckle(c, w, h, 260, ['#6e6a64', '#efede6'], rng, 3); }, [1, 1]); }
  kolor(x, z, h) {
    const n = fbm(this.n2, x / 6, z / 6, 3), m = fbm(this.n1, x / 17 + 3, z / 17, 2), k = (r, g, b, s = 1) => [r * s, g * s, b * s], s = 0.94 + n * 0.32;
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));
    const trawa = mix(k(0.3, 0.36, 0.15), k(0.52, 0.47, 0.26), 0.5 + m * 1.2), piasek = mix(k(0.86, 0.74, 0.52), k(0.74, 0.63, 0.44), 0.5 + n), mokry = k(0.47, 0.4, 0.29), zwir = mix(k(0.56, 0.55, 0.53), k(0.44, 0.42, 0.4), 0.5 + n * 1.5), glina = mix(k(0.5, 0.36, 0.22), k(0.42, 0.33, 0.2), 0.5 + m);
    let c = trawa; if (z < ZZ0) { const d = ZZ0 - z; c = mix(trawa, glina, jar(x, z) * 0.95 * sm(3, 9, d) + sm(0.12, 0.35, n) * 0.8); c = mix(c, piasek, sm(-31, -39, z + n * 7)); c = mix(c, zwir, Math.exp(-(((z - WAL - Math.sin(x / 13) * 1.4 + 0.6) / 3.2) ** 2)) * 1.25); c = mix(c, mokry, sm(-78, -112, z + n * 14)); }
    let ciem = 0; for (const q of this.craters) { const d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < 1.6) ciem = Math.max(ciem, 1 - d / 1.6); } return mix(c, k(0.3, 0.25, 0.18), ciem * 0.85).map((v) => v * s);
  }
  kolorStrefy(x, z) { return this.kolor(x + 0.5, Math.max(z, ZZ0), 0); }
  cele() { return this.bays.filter((_, i) => !BUNKRY.includes(i)); }
  layout() {
    super.layout(); const F = this.front; this.bunkry = [];
    for (const b of BUNKRY) {
      const { x0, x1 } = this.bays[b]; for (let x = x0 - 1; x <= x1; x++) { const k = this.idx(x + 0.5, F - 0.5); if (k >= 0) this.extra[k] = 0; }
      const B = [[x0 - 0.8, x1 + 0.8, -0.6, 0.2, F - 1, F - 0.25], [x0 - 0.8, x1 + 0.8, 1.02, 1.7, F - 1.15, F - 0.25], [x0 - 0.8, x0, -0.6, 1.3, F - 1, F + 2.5], [x1, x1 + 0.8, -0.6, 1.3, F - 1, F + 2.5], [x0 - 0.8, x1 - 2, -0.6, 1.3, F + 2, F + 2.7], [x0 - 1.1, x1 + 1.1, 1.3, 1.75, F - 1.35, F + 2.9], [(x0 + x1) / 2 - 1.55, (x0 + x1) / 2 - 1.25, 0.1, 1.1, F - 0.95, F - 0.3], [(x0 + x1) / 2 + 1.25, (x0 + x1) / 2 + 1.55, 0.1, 1.1, F - 0.95, F - 0.3]];
      for (const q of B) this.blok(...q); this.bunkry.push(B);
    }
    // ciężkie karabiny maszynowe: po jednym w bunkrach, jeden w stanowisku z worków
    this.mgPos = [1, 4, 6].map((i) => { const b = this.bays[i], x = (b.x0 + b.x1) / 2, bun = BUNKRY.includes(i); if (!bun) for (let q = Math.floor(x - 1); q <= Math.floor(x + 1); q++) { const k = this.idx(q + 0.5, F - 0.5); this.extra[k] = 0.14; } return new THREE.Vector3(x, 0.52, bun ? F - 0.2 : F - 0.45); });
    this.ladders = this.ladders.filter((l) => !this.bunkry.some((B) => l.x > B[0][0] && l.x < B[0][1] && l.wallZ === F));
  }
  // łodzie są podłogą, dopóki się w nich stoi
  lodz(x, z) { for (const l of this.lodzie) { const h = l.poklad(x, z); if (h !== null) return h; } return null; }
  floorAt(x, z) { const h = this.lodzie.length && z < -90 ? this.lodz(x, z) : null; return h !== null ? h : super.floorAt(x, z); }
  surfaceAt(x, z) { const h = this.lodzie.length && z < -90 ? this.lodz(x, z) : null; return h !== null ? h : super.surfaceAt(x, z); }
  glebia(x, z) { return z > -95 || this.lodz(x, z) !== null ? 0 : Math.max(0, WODA - this.groundAt(x, z)); }
  inBounds(x, z) { return z < -90 && this.lodz(x, z) !== null ? true : super.inBounds(x, z) && this.glebia(x, z) < 1.25; }
  zwolnij() { this.tDno.dispose(); }

  buildProps() {
    super.buildProps(); const rng = mulberry32(77), G = this.group, m = new THREE.Matrix4(), q = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // beton bunkrów: słoje po deskach, zacieki, odpryski
    const bet = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#8d8a82'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 20) { const j = 126 + rng() * 26; c.fillStyle = `rgb(${j},${j - 3},${j - 10})`; c.fillRect(0, y + 1, w, 18); } speckle(c, w, h, 1500, ['#7b7870', '#9c998f', '#6a675f'], rng, 3); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(50,46,38,0.16)'; c.fillRect(rng() * w, 0, 2 + rng() * 7, 60 + rng() * 190); } for (let i = 0; i < 22; i++) { c.fillStyle = '#5b5850'; c.beginPath(); c.arc(rng() * w, rng() * h, 1.5 + rng() * 5, 0, 7); c.fill(); } });
    const uvS = (g) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; u.setXY(i, (ax ? p.getZ(i) : p.getX(i)) / 2.4, (ay ? p.getZ(i) : p.getY(i)) / 2.4); } return g; };
    const cz = []; for (const B of this.bunkry) for (const b of B) cz.push(uvS(pud(...b))); for (const B of this.bunkry) { const [x0, x1] = B[0]; cz.push(uvS(pud(x0 - 0.1, x1 + 0.1, 1.75, 1.95, this.front - 0.8, this.front + 2.3))); }
    const bm = new THREE.Mesh(mergeGeometries(cz), new THREE.MeshLambertMaterial({ map: bet })); bm.castShadow = bm.receiveShadow = true; G.add(bm);
    // zapory na plaży: jeże z kątowników, bale z minami, kozły, betonowe zęby
    const belka = (L, w) => mergeGeometries([new THREE.BoxGeometry(w, 0.022, L).translate(0, w / 2, 0), new THREE.BoxGeometry(0.022, w, L).translate(-w / 2, 0, 0)]), jez = []; for (const [a, b] of [[0.955, 0.785], [-0.955, 0.785], [0, 0]]) { const g = belka(1.9, 0.13); if (a) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.615, b * Math.sign(a) * 2, 0, 'YXZ'))); else g.rotateX(-0.62).rotateY(Math.PI / 2 + Math.PI / 4 * 3); jez.push(mul(g, 0.24, 0.16, 0.11)); } jez.push(mul(new THREE.BoxGeometry(0.3, 0.26, 0.26), 0.2, 0.14, 0.1));
    const wolne = (x, z, r) => TORY.every((t) => Math.abs(x - t) > 3.4 + r || z > LAD_Z + 28) && this.zajete.every((o) => Math.hypot(o[0] - x, o[1] - z) > r + 2.2); this.zajete = [];
    const postaw = (n, z0, z1, r, f) => { for (let k = 0, i = 0; k < n && i < n * 12; i++) { const x = -80 + rng() * 160, z = z0 + rng() * (z1 - z0); if (!wolne(x, z, r)) continue; this.zajete.push([x, z]); f(x, this.groundAt(x, z), z); k++; } };
    const inst = (geo, L, material = mat) => { const s = new THREE.InstancedMesh(geo, material, L.length); L.forEach(([p, e, k], i) => s.setMatrixAt(i, m.compose(p, q.setFromEuler(e), V(k, k, k)))); s.castShadow = true; s.computeBoundingSphere(); G.add(s); return s; };
    const J = [], Z = [], T = [], K = []; postaw(46, -122, -62, 0.9, (x, y, z) => { J.push([V(x, y + 0.55, z), new THREE.Euler(0, rng() * 6, 0), 1]); this.blok(x - 0.4, x + 0.4, y - 0.4, y + 1.0, z - 0.4, z + 0.4); });
    postaw(26, -126, -88, 0.7, (x, y, z) => Z.push([V(x, y, z), new THREE.Euler(0, (rng() - 0.5) * 0.5, 0), 0.9 + rng() * 0.25])); postaw(16, -60, -53, 0.9, (x, y, z) => { T.push([V(x, y - 0.15, z), new THREE.Euler(0, (rng() - 0.5) * 0.4, 0), 1]); this.blok(x - 0.6, x + 0.6, y - 0.4, y + 0.95, z - 0.6, z + 0.6); }); postaw(12, -104, -72, 1.4, (x, y, z) => K.push([V(x, y, z), new THREE.Euler(0, (rng() - 0.5) * 0.3, 0), 1]));
    inst(mergeGeometries(jez), J);
    const dr = [0.27, 0.2, 0.14], bal = (a, b, r) => { const A = V(...a), B = V(...b), l = A.distanceTo(B); return mul(new THREE.CylinderGeometry(r * 0.85, r, l, 8).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())).translate(A.x, A.y, A.z), ...dr); };
    inst(mergeGeometries([bal([0, -0.4, 0.9], [0, 2.3, -1.6], 0.13), bal([0, -0.3, -1.1], [0, 1.75, -1.0], 0.1), mul(new THREE.CylinderGeometry(0.17, 0.19, 0.11, 12).translate(0, 2.38, -1.62), 0.2, 0.21, 0.18)]), Z);
    inst(mul(new THREE.CylinderGeometry(0.28, 0.85, 1.25, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), 0.52, 0.51, 0.47), T);
    inst(mergeGeometries([bal([-1.5, -0.3, 0.6], [-1.5, 2.1, -0.5], 0.09), bal([1.5, -0.3, 0.6], [1.5, 2.1, -0.5], 0.09), bal([-1.9, 1.9, -0.45], [1.9, 1.9, -0.45], 0.08), bal([-1.9, 0.9, 0.05], [1.9, 0.9, 0.05], 0.08), bal([-1.5, 2.0, -0.45], [-1.5, 0, -1.7], 0.07), bal([1.5, 2.0, -0.45], [1.5, 0, -1.7], 0.07)]), K);
    // otoczaki na wale, kępy traw na skarpie i wydmie
    const kam = []; for (let k = 0; k < 620; k++) { const x = -88 + rng() * 176, z = WAL + Math.sin(x / 13) * 1.4 + (rng() + rng() - 1) * 4.2; kam.push([V(x, this.groundAt(x, z) + 0.02, z), new THREE.Euler(rng() * 3, rng() * 3, 0), 0.07 + rng() * rng() * 0.24]); } inst(mul(new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.65, 0.95), 0.5, 0.49, 0.46), kam);
    const tr = []; for (let k = 0; k < 2600 && tr.length < 1150; k++) { const x = -86 + rng() * 172, z = k % 3 ? -37 + rng() * 32 : -6 + rng() * 42; if (this.walkable(x, z) || jar(x, z) > 0.4 || (Math.abs(x) < 5.5 && z > 18 && z < 27) || this.wBloku(x, this.groundAt(x, z) + 0.1, z) || fbm(this.n1, x / 9, z / 9, 2) < -0.12) continue; const k2 = this.idx(x, z); if (k2 >= 0 && this.extra[k2]) continue; tr.push([V(x, this.groundAt(x, z) - 0.03, z), new THREE.Euler(0, rng() * 6, 0), (z > -11 && z < 2 ? 0.28 : 0.42) + rng() * 0.36]); }
    inst(zdzbla(11, 0.42, 0.3, [0.2, 0.24, 0.09], [0.5, 0.5, 0.26], rng), tr, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })).castShadow = false;
    // wraki: spalona łódź jako osłona
    for (const [x, z, o] of [[-33, -101, 0.18], [55, -93, -0.24]]) { const y = this.groundAt(x, z) - 0.25, g = new THREE.Group(), L = bryLodzi(); const mw = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x55483f }); g.add(new THREE.Mesh(L.kadlub, mw)); const rp = new THREE.Mesh(L.rampa, mw); rp.position.set(0, 0.02, 3.9); rp.rotation.x = 1.62; g.add(rp); g.position.set(x, y, z); g.rotation.set(0.05, 0, o); G.add(g); for (const [a, b, c, d] of [[-1.7, -1.25, -5.6, 3.9], [1.25, 1.7, -5.6, 3.9], [-1.5, 1.5, -5.6, -3.4]]) this.blok(x + a, x + b, y - 1, y + 1.75, z + c, z + d); }
    // brzeg ciągnie się dalej poza polem walki (rzadka siatka, bez kolizji)
    for (const st of [-1, 1]) { const pos = [], col = [], uv = [], idx = [], X = [90, 104, 124, 155, 200, 260, 340], Z = []; for (let z = TZ0; z <= TZ1; z += 2) Z.push(z); for (const z of Z) for (const ax of X) { const x = ax * st, h = ax === 90 ? this.groundAt(x, z) : this.gen(x, z); pos.push(x, h, z); uv.push(x / 4, z / 4); col.push(...this.kolor(x, z, h)); } const n = X.length; for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (st > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); G.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.mudTex, vertexColors: true }))); }
    // morze i okręty na horyzoncie
    const D = new Uint16Array(this.HX * this.HZ * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < this.hg.length; i++) D[i * 4] = hf(this.hg[i] - WODA - sm(-165, -208, TZ0 + Math.floor(i / this.HX)) * 25); const t = new THREE.DataTexture(D, this.HX, this.HZ, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.tDno = t;
    this.morze = materialWody(t, TX1 - TX0, TZ1 - TZ0, ['0.5, 0.56, 0.59', '0.24, 0.31, 0.35', '0.2, 0.19, 0.13', '0.05, 0.09, 0.09'], '0.8'); const w = new THREE.Mesh(new THREE.PlaneGeometry(1000, 440).rotateX(-Math.PI / 2), this.morze); w.position.set(0, WODA, -112 - 220); this.morze.uniforms.srodek.value.set(0, w.position.z - (TZ0 + TZ1) / 2); w.renderOrder = 1; G.add(w);
    const st = (x, z, s, f) => { const g = [pud(-42, 40, -1, 4, -5, 5), pud(-30, 26, 4, 7, -4, 4), pud(-8, 10, 7, 14, -3, 3), pud(-4, 4, 14, 19, -2, 2), pud(12, 17, 7, 16, -1.8, 1.8), pud(-20, -15, 7, 13, -1.8, 1.8), pud(-0.4, 0.4, 19, 33, -0.4, 0.4), pud(-5, 5, 26, 26.6, -0.3, 0.3)]; for (const tx of [-34, -25, 24, 32]) g.push(pud(tx - 3, tx + 3, 4, 8.5, -2.4, 2.4), pud(tx + (tx < 0 ? -9 : 3), tx + (tx < 0 ? -3 : 9), 6.3, 7, -0.4, 0.4)); g.push(new THREE.ConeGeometry(5, 14, 4).rotateZ(-Math.PI / 2).scale(1, 0.5, 1).translate(46, 1.5, 0)); return mergeGeometries(g.map((k) => { k = k.toNonIndexed(); return k; })).scale(s * f, s, s).translate(x, WODA + 1, z); };
    const ok = new THREE.Mesh(mergeGeometries([st(-190, -395, 0.95, 1), st(-60, -420, 0.62, -1), st(75, -405, 1.15, 1), st(215, -390, 0.7, -1), st(150, -425, 0.5, 1)]), new THREE.MeshBasicMaterial({ color: 0x747f86, fog: false })); G.add(ok); this.okrety = [[-190, -395], [75, -405], [215, -390]];
  }
  czas(dt) { this.morze.uniforms.t.value += dt; }
}

// ---------- łódź desantowa ----------
let BL = null;
function bryLodzi() {
  if (BL) return BL; const s = [0.27, 0.3, 0.28], c = [0.15, 0.17, 0.16], d = [0.3, 0.24, 0.17], r = [0.3, 0.17, 0.1], z = [0.62, 0.6, 0.5], K = [];
  const p = (a, k) => K.push(mul(pud(...a), ...k));
  // burty z żebrami, pokład z desek, silnikownia, sterówka
  for (const q of [-1, 1]) { const a = q < 0 ? [-1.6, -1.42] : [1.42, 1.6]; p([a[0], a[1], -0.5, 1.95, -3.6, 3.95], s); p([q < 0 ? -1.68 : 1.36, q < 0 ? -1.36 : 1.68, 1.9, 2.0, -5.7, 4], c); for (let i = 0; i < 8; i++) p([q < 0 ? -1.42 : 1.33, q < 0 ? -1.33 : 1.42, 0, 1.9, -3.4 + i * 1.02, -3.3 + i * 1.02], c); p([q < 0 ? -1.4 : 1.3, q < 0 ? -1.3 : 1.4, 0.42, 0.5, -3.5, 3.6], d); p([q < 0 ? -1.625 : 1.6, q < 0 ? -1.6 : 1.625, 0.1, 0.17, -5.5, 3.9], r); for (let i = 0; i < 3; i++) K.push(mul(new THREE.TorusGeometry(0.27, 0.1, 8, 14).rotateY(Math.PI / 2).translate(q * 1.7, 1.05, -2.6 + i * 2.4), 0.04, 0.04, 0.04)); }
  for (let i = 0; i < 9; i++) p([-1.42 + i * 0.316, -1.42 + i * 0.316 + 0.3, -0.12, 0, -3.6, 3.9], d.map((v) => v * (0.85 + (i * 0.37) % 0.3)));
  // rufa zwężana, dziób pod rampą
  p([-1.55, 1.55, -0.6, 1.3, -5.7, -3.6], s); p([-1.42, 1.42, 0, 1.95, -3.72, -3.6], s); p([-1.35, 1.35, 1.3, 1.36, -5.6, -3.7], d); p([-0.6, 0.6, 1.36, 1.62, -5.2, -4.2], c); p([-1.3, -0.55, 1.36, 2.15, -4.15, -3.72], s); p([-0.62, -0.55, 1.36, 2.15, -4.9, -3.72], s); K.push(mul(new THREE.TorusGeometry(0.19, 0.025, 6, 16).translate(-0.95, 1.95, -4.22), ...c), mul(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6).translate(0.9, 2.2, -4.9), ...c));
  for (const x of [-0.75, 0.75]) K.push(mul(new THREE.CylinderGeometry(0.42, 0.46, 0.34, 14, 1, true).translate(x, 1.5, -5.0), ...s), mul(new THREE.CylinderGeometry(0.035, 0.045, 1.0, 8).rotateX(Math.PI / 2).translate(x, 1.75, -5.5), ...c));
  p([-1.5, 1.5, -0.55, -0.1, 3.4, 3.95], s); for (let i = 0; i < 2; i++) p([i ? 1.602 : -1.606, i ? 1.606 : -1.602, 0.75, 1.25, 2.0, 3.0], z);
  const R = [mul(pud(-1.4, 1.4, 0, 2.25, -0.05, 0.05), ...s)]; for (let i = 0; i < 6; i++) R.push(mul(pud(-1.25, 1.25, 0.22 + i * 0.34, 0.28 + i * 0.34, -0.09, -0.05), ...c)); for (const x of [-1.32, 1.32, -0.45, 0.45]) R.push(mul(pud(x - 0.05, x + 0.05, 0, 2.25, 0.05, 0.12), ...c));
  return (BL = { kadlub: mergeGeometries(K.map((g) => { g.deleteAttribute('uv'); return g; })), rampa: mergeGeometries(R.map((g) => { g.deleteAttribute('uv'); return g; })) });
}
const MAT_L = new THREE.MeshLambertMaterial({ vertexColors: true });
export const MIEJSCA = 15;
export class Lodz {
  constructor(map, parent, x, z0, o = {}) {
    this.map = map; this.parent = parent; this.x = x; this.z = z0; this.v = 7.5; this.stan = 'plynie'; this.t = 0; this.r = 0; this.faza = Math.random() * 6; this.zolnierze = []; this.gracz = !!o.gracz; this.hp = 2; this.koniec = false; this.dx = this.dy = this.dz = 0;
    const B = bryLodzi(); this.g = new THREE.Group(); this.g.add(new THREE.Mesh(B.kadlub, MAT_L)); this.ramp = new THREE.Mesh(B.rampa, MAT_L); this.ramp.position.set(0, 0, 3.92); this.g.add(this.ramp); parent.add(this.g); this.y = WODA - 0.1; this.ustaw();
    // miejsce, w którym kil dotknie dna
    let z = LAD_Z - 12; while (z < LAD_Z + 20 && map.groundAt(x, z + 4) < WODA - 0.5) z += 0.5; this.cel = z;
  }
  ustaw() { this.g.position.set(this.x, this.y, this.z); this.g.rotation.set(this.przech || 0, 0, this.kol || 0); this.ramp.rotation.x = this.r * 1.72; }
  // rzędy po trzech; środkowe miejsce w drugim rzędzie zostaje dla gracza
  static miejsce(i) { const k = i % 3, w = (i / 3) | 0; return [(k - 1) * 0.8, 3.0 - w * 1.15]; }
  wsadz(s, i) { const [mx, mz] = Lodz.miejsce(i); Object.assign(s, { lodz: this, mx, mz, x: this.x + mx, z: this.z + mz, y: this.y, yaw: 0, stance: 0.3 }); this.zolnierze.push(s); }
  wSrodku(x, z) { return Math.abs(x - this.x) < 1.42 && z > this.z - 3.6 && z < this.z + 3.95; }
  poklad(x, z) { const dx = Math.abs(x - this.x), dz = z - this.z; if (dx > 1.42 || dz < -3.6) return null; if (dz <= 3.95) return this.y; if (this.r > 0.8 && dz < 6.1) return Math.max(this.map.groundAt(x, z), this.y - (dz - 3.95) * 0.28); return null; }
  solid(x, y, z) {
    const dx = Math.abs(x - this.x), dz = z - this.z; if (dx > 1.62 || dz < -5.7 || dz > 4.1) return false; const h = y - this.y; if (h < -0.6 || h > 2.2) return false; if (h < 0) return true;
    if (dz < -3.55) return h < 1.95; if (dx > 1.36) return h < 1.95; return dz > 3.55 && this.r < 0.5;
  }
  update(dt, fx, dzw) {
    this.t += dt; const sx = this.x, sy = this.y, sz = this.z, f = this.faza + this.t; let kol = 1;
    if (this.stan === 'plynie') { const d = this.cel - this.z; this.v = Math.min(7.5, 1.2 + Math.max(0, d) * 0.5); this.z += this.v * dt; if (d <= 0.05) { this.stan = 'rampa'; this.t2 = 0; this.gwizd = true; } }
    else if (this.stan === 'rampa') { kol = 0.15; this.t2 += dt; const r = Math.min(1, Math.max(0, (this.t2 - 0.5) / 0.7)); this.r = r * r; if (this.r >= 1) { this.stan = 'stoi'; this.t2 = 0; dzw?.('rampa', this); } }
    else if (this.stan === 'stoi') { kol = 0.15; this.t2 += dt; if (this.t2 > 9 && !this.zolnierze.length && !this.graczW) this.stan = 'wraca'; }
    else if (this.stan === 'wraca') { this.r = Math.max(0, this.r - dt * 0.7); this.v = Math.min(5, (this.v || 0) * 0.98 + dt * 1.5); if (this.r < 0.4) this.z -= this.v * dt; if (this.z < -330) this.koniec = true; }
    else if (this.stan === 'tonie') { this.t2 += dt; this.kol = Math.min(0.35, (this.kol || 0) + dt * 0.12); if (Math.random() < dt * 9) fx.smoke.spawn({ p: new THREE.Vector3(this.x + Math.random() - 0.5, this.y + 1.4, this.z - 2 + Math.random() * 3), v: new THREE.Vector3(0.6, 2 + Math.random(), 0.3), life: 2.5, s0: 0.4, s1: 1.7, c0: 0x1c1a18, c1: 0x4a4844, drag: 0.7 }); if (this.t2 > 45) this.koniec = true; }
    const b = this.stan === 'tonie' ? -Math.min(0.55, this.t2 * 0.1) : (Math.sin(f * 1.3) * 0.05 + Math.sin(f * 2.1) * 0.025) * kol; this.y = WODA - 0.1 + b; this.przech = (Math.sin(f * 1.1) * 0.012 - (this.stan === 'plynie' ? 0.015 : 0)) * kol; if (this.stan !== 'tonie') this.kol = Math.sin(f * 0.9) * 0.014 * kol; this.ustaw();
    this.dx = this.x - sx; this.dy = this.y - sy; this.dz = this.z - sz;
    // bryzgi przy dziobie i kilwater
    if ((this.stan === 'plynie' || this.stan === 'wraca') && this.v > 2 && fx && Math.random() < dt * 26) { const q = Math.random() < 0.5 ? -1 : 1, prz = this.stan === 'plynie' ? 3.6 : -5.8; fx.smoke.spawn({ p: new THREE.Vector3(this.x + q * 1.5, WODA + 0.1, this.z + (Math.random() < 0.6 ? prz : -5.8)), v: new THREE.Vector3(q * (0.8 + Math.random() * 1.4), 1 + Math.random() * 1.5, -0.5), life: 0.8 + Math.random() * 0.5, s0: 0.1, s1: 0.42, c0: 0xffffff, c1: 0xb8c4c8, g: 4 }); }
    // żołnierze na pokładzie: jadą z łodzią, a po opuszczeniu rampy wybiegają rzędami
    for (let i = this.zolnierze.length - 1; i >= 0; i--) { const s = this.zolnierze[i]; if (s.state !== 'alive') { this.zolnierze.splice(i, 1); continue; } s.x = this.x + s.mx; s.z = this.z + s.mz; s.y = this.y; if (this.stan === 'stoi' && this.t2 > (3.0 - s.mz) * 0.42 + Math.abs(s.mx) * 0.15) { s.lodz = null; s.wyjscie = this.z + 6.6 + Math.random() * 3; s.phaseMove = true; s.moveT = 5 + Math.random() * 4; this.zolnierze.splice(i, 1); } }
  }
  trafienie() { if (this.stan === 'tonie' || --this.hp > 0) return false; this.stan = 'tonie'; this.t2 = 0; return true; }
  usun() { this.parent.remove(this.g); }
}
export { TORY };
