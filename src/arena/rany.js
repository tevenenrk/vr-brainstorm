import * as THREE from 'three';

// Widoczne obrażenia w trybie „Jeden na wszystkich”: rany i krew malowane na skórze i ubraniu trafionego (w wierzchołkach siatki,
// więc idą razem z ciałem), odcinanie kończyn (prawdziwy kawałek siatki odpada i dalej żyje własną fizyką) oraz plamy na podłodze i ścianach.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), klam = (x, a, b) => Math.max(a, Math.min(b, x));
const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = V(), OZ = V(0, 0, 1), OY = V(0, 1, 0), _w = { x: 0, y: 0, z: 0 };
// część ciała: [staw, w którym się zaczyna, następny staw, w jakim ułamku odcinka idzie cięcie, promień kawałka]
export const CZESCI = { glowa: ['Neck', 'Head', 0.45, 0.095], ramL: ['LeftArm', 'LeftForeArm', 0.5, 0.05], ramR: ['RightArm', 'RightForeArm', 0.5, 0.05], przedL: ['LeftForeArm', 'LeftHand', 0.3, 0.045], przedR: ['RightForeArm', 'RightHand', 0.3, 0.045], udoL: ['LeftUpLeg', 'LeftLeg', 0.62, 0.07], udoR: ['RightUpLeg', 'RightLeg', 0.62, 0.07], golL: ['LeftLeg', 'LeftFoot', 0.32, 0.06], golR: ['RightLeg', 'RightFoot', 0.32, 0.06] };
const ZAWIERA = { ramL: ['przedL'], ramR: ['przedR'], udoL: ['golL'], udoR: ['golR'] };
// odcinki ciała do dokładnego trafiania: [staw, do którego stawu, promień]
const KAPSULY = [['Spine2', 'Neck', 0.15], ['Hips', 'Spine2', 0.15], ['LeftArm', 'LeftForeArm', 0.06], ['LeftForeArm', 'LeftHand', 0.05], ['RightArm', 'RightForeArm', 0.06], ['RightForeArm', 'RightHand', 0.05], ['LeftUpLeg', 'LeftLeg', 0.09], ['LeftLeg', 'LeftFoot', 0.065], ['RightUpLeg', 'RightLeg', 0.09], ['RightLeg', 'RightFoot', 0.065], ['Head', 'HeadTop_End', 0.1]];
const p1 = V(), q1 = V(), d1 = V(), d2 = V(), r0 = V();
// odległość dwóch odcinków; _s.x = położenie na pierwszym (0…1)
function odcinki(a, b, c, d) { d1.subVectors(b, a); d2.subVectors(d, c); r0.subVectors(a, c); const A = d1.dot(d1), E = d2.dot(d2), F = d2.dot(r0), C = d1.dot(r0), B = d1.dot(d2), N = A * E - B * B; let s = N > 1e-9 ? klam((B * F - C * E) / N, 0, 1) : 0, t = E > 1e-9 ? (B * s + F) / E : 0; if (t < 0) { t = 0; s = A > 1e-9 ? klam(-C / A, 0, 1) : 0; } else if (t > 1) { t = 1; s = A > 1e-9 ? klam((B - C) / A, 0, 1) : 0; } odcinki.s = s; return p1.copy(a).addScaledVector(d1, s).distanceTo(q1.copy(c).addScaledVector(d2, t)); }
// część ciała najbliższa odcinkowi a→b: { staw, d (ujemne = trafiona), u (położenie na odcinku) }; f(staw) — które brać pod uwagę
export function trafiona(z, a, b, f = null) { let w = null, wd = 1e9; for (const [n, m, r] of KAPSULY) { if (f && !f(n)) continue; const d = odcinki(a, b, z.staw(n, _a), z.staw(m, _b)) - r * z.skala; if (d < wd) { wd = d; w = { staw: n, d, u: odcinki.s }; } } return w; }
// jak głęboko punkt p siedzi w ciele (ujemne = w środku); out: kierunek najkrótszej drogi na zewnątrz
export function glebokosc(z, p, out) { let wd = 1e9; for (const [n, m, r] of KAPSULY) { z.staw(n, _a); z.staw(m, _b).sub(_a); const t = klam(_c.copy(p).sub(_a).dot(_b) / (_b.lengthSq() || 1), 0, 1), l = _c.copy(p).sub(_a.addScaledVector(_b, t)).length(), d = l - r * z.skala; if (d < wd) { wd = d; out.copy(_c).divideScalar(l || 1); } } return wd; }
export const czescStawu = (n) => (/Head|Neck/.test(n) ? 'glowa' : /ForeArm|Hand/.test(n) ? 'przed' + n[0] : /Arm/.test(n) ? 'ram' + n[0] : /UpLeg/.test(n) ? 'udo' + n[0] : /Leg|Foot|Toe/.test(n) ? 'gol' + n[0] : null);

const NAGL = 'attribute vec4 rana; varying vec4 vRana; varying vec3 vBP;';
const SZUM = `varying vec4 vRana; varying vec3 vBP; float mokro = 0.0;
float hR(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float szR(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hR(i), hR(i + vec3(1,0,0)), f.x), mix(hR(i + vec3(0,1,0)), hR(i + vec3(1,1,0)), f.x), f.y), mix(mix(hR(i + vec3(0,0,1)), hR(i + vec3(1,0,1)), f.x), mix(hR(i + vec3(0,1,1)), hR(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const MALUJ = `#include <map_fragment>
if (vRana.x + vRana.y + vRana.z > 0.01) {
  float n1 = szR(vBP * 62.0 + 40.0) * 0.6 + szR(vBP * 171.0 + 90.0) * 0.4 - 0.5;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.34, 0.44), smoothstep(0.15, 0.8, vRana.z + n1 * 0.35) * 0.85);
  float kr = smoothstep(0.30, 0.52, vRana.x + n1 * 0.62); mokro = kr;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * mix(vec3(0.19, 0.007, 0.008), vec3(0.085, 0.003, 0.004), smoothstep(0.45, 0.95, vRana.x + n1 * 0.3)), kr * 0.94);
  float gl = smoothstep(0.46, 0.62, vRana.y + n1 * 0.34);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * mix(vec3(0.36, 0.03, 0.025), vec3(0.018, 0.001, 0.002), smoothstep(0.62, 0.86, vRana.y + n1 * 0.2)), gl);
}`;
const cien = (sh, zrodlo) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NAGL + (zrodlo === 'bp' ? ' attribute vec3 bp;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRana = rana; vBP = ${zrodlo};`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SZUM).replace('#include <map_fragment>', MALUJ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, mokro);'); };
const dane = {};        // dane siatki wspólne dla tej samej postaci

export class Rany {
  constructor(scena, S, fx, na) {
    this.scena = scena; this.S = S; this.fx = fx; this.na = na; this.wl = true; this.K = []; this.nK = 0; this.tryska = []; this.kal = [];
    const v = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0, side: THREE.DoubleSide }); this.mKikut = v;
    // plamy: cztery wzory na jednym obrazku
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#fff'; let z = 7; const los = () => (z = (z * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 4; k++) { const ox = (k % 2) * 128 + 64, oy = (k >> 1) * 128 + 64; c.save(); c.beginPath(); c.rect(ox - 63, oy - 63, 126, 126); c.clip(); const n = k === 3 ? 26 : 15; c.beginPath(); for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4) * 6.2832, r = (k === 3 ? 46 : 21) + Math.sin(a * 3 + k) * 4 + Math.sin(a * 7 + k * 2) * 3; c[i ? 'lineTo' : 'moveTo'](ox + Math.cos(a) * r, oy + Math.sin(a) * r); } c.fill(); if (k < 3) for (let i = 0; i < 44; i++) { const a = los() * 6.2832 * (k === 1 ? 0.35 : 1), r = 18 + los() ** 1.4 * 42, w = (1.2 - r / 62) * (1 + los() * 5); c.save(); c.translate(ox + Math.cos(a) * r, oy + Math.sin(a) * r); c.rotate(a); c.beginPath(); c.ellipse(0, 0, w * (1.3 + los() * 1.4), w, 0, 0, 7); c.fill(); c.restore(); } c.restore(); }
    const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('wzor', new THREE.InstancedBufferAttribute(new Float32Array(110), 1)); const m = new THREE.MeshBasicMaterial({ alphaMap: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: true }); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wzor;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvAlphaMapUv = (uv + vec2(mod(wzor, 2.0), floor(wzor / 2.0))) * 0.5;'); sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= smoothstep(0.25, 0.6, texture2D(alphaMap, vAlphaMapUv).g) * 0.93;'); };
    this.pl = new THREE.InstancedMesh(g, m, 110); this.pl.frustumCulled = false; this.pl.renderOrder = 2; this.pl.setColorAt(0, new THREE.Color(1, 1, 1)); this.pl.count = 0; this.nP = 0; scena.add(this.pl);
  }
  // ---------- przygotowanie postaci ----------
  podepnij(z) { z.dodSh = (sh) => cien(sh, 'position'); z.poUbraniu = (s, nazwa) => this._ubrany(z, s, nazwa); z.rany = { sacz: [], brud: false, ciete: false, kik: [] }; }
  _ubrany(z, s, nazwa) {
    let M = null; s.holder.traverse((o) => { if (o.isSkinnedMesh && !M) M = o; }); if (!M) return; const g = M.geometry, n = g.attributes.position.count, R = z.rany; R.M = M; R.g = g; g.setAttribute('rana', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.index.setUsage(THREE.DynamicDrawUsage);
    const D = dane[nazwa] ??= this._dane(M); R.D = D; R.sacz.length = 0; R.brud = R.ciete = false;
    if (!this.K.some((k) => k.nazwa === nazwa)) for (let i = 0; i < (nazwa === 'cywil' ? 7 : 4); i++) this.K.push(this._kawalek(nazwa, z.mat[0]));
  }
  _dane(M) {
    const g = M.geometry, sk = M.skeleton, n = g.attributes.position.count, nr = {}; sk.bones.forEach((b, i) => { nr[b.name.replace(/^mixamorig:?/, '')] = i; }); const P = {}; for (const k in nr) P[k] = V().setFromMatrixPosition(_m.copy(sk.boneInverses[nr[k]]).invert());
    const D = { nr, P, poz: g.attributes.position.array.slice(), idx: g.index.array.slice(), n, grupa: new Uint8Array(n), cz: {} }, grK = new Uint8Array(sk.bones.length), GR = [['Head', 1], ['LeftArm', 2], ['RightArm', 3], ['LeftUpLeg', 4], ['RightUpLeg', 5]]; for (const [k, v] of GR) sk.bones[nr[k]].traverse((b) => { const i = sk.bones.indexOf(b); if (i >= 0) grK[i] = v; });
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; for (let i = 0; i < n; i++) { let w = -1, k = 0; for (let j = 0; j < 4; j++) { const q = sw.getComponent(i, j); if (q > w) { w = q; k = si.getComponent(i, j); } } D.grupa[i] = grK[k]; }
    for (const c in CZESCI) { const [od, doo, u] = CZESCI[c], pod = new Uint8Array(sk.bones.length); sk.bones[nr[od]].traverse((b) => { const i = sk.bones.indexOf(b); if (i >= 0) pod[i] = 1; }); const os = V().subVectors(P[doo], P[od]), dl = os.length(); os.divideScalar(dl); const ciecie = P[od].dot(os) + dl * u, t = new Float32Array(n), zew = new Uint8Array(n); for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (pod[si.getComponent(i, j)]) w += sw.getComponent(i, j); t[i] = D.poz[i * 3] * os.x + D.poz[i * 3 + 1] * os.y + D.poz[i * 3 + 2] * os.z - ciecie; zew[i] = w >= 0.5 && t[i] > 0 ? 1 : 0; } D.cz[c] = { od: nr[od], os, t, zew, sr: P[od].clone().addScaledVector(os, dl * u) }; }
    return D;
  }
  // miejsce na odcięty kawałek: własny materiał (ten sam obrazek skóry), gotowy przed pierwszym użyciem
  _kawalek(nazwa, wzor) {
    const kurtka = { value: V() }, kW = { value: new THREE.Vector2(0, 1.7) }, m = wzor.clone(), K = {}; this.nowyK?.(K); m.customProgramCacheKey = () => 'kawalek'; m.onBeforeCompile = (sh) => { sh.uniforms.kurtka = kurtka; sh.uniforms.kW = kW; cien(sh, 'bp'); this.dodK?.(sh, K); sh.vertexShader = sh.vertexShader.replace('vBP = bp;', 'vBP = bp; vKW = (bp.y - kW.x) / kW.y;').replace('#include <common>', '#include <common>\nuniform vec2 kW; varying float vKW;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kurtka; varying float vKW;').replace('if (vRana.x', 'diffuseColor.rgb += kurtka * diffuse * smoothstep(0.51, 0.53, vKW) * (1.0 - smoothstep(0.85, 0.87, vKW)) * (1.0 - smoothstep(0.03, 0.12, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));\nif (vRana.x'); };
    const g = new THREE.BufferGeometry(), f = (k) => new THREE.BufferAttribute(new Float32Array(3 * k), k); for (const a of ['position', 'normal', 'bp']) g.setAttribute(a, f(3)); g.setAttribute('uv', f(2)); g.setAttribute('rana', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); g.setIndex([0, 1, 2]); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.position.y = -20; const kik = new THREE.Mesh(this._kikut([[0, 0], [0.01, 0], [0, 0.01]], 0.01), this.mKikut); mesh.add(kik); this.scena.add(mesh);
    return { ...K, nazwa, mesh, kik, m, kurtka, zyje: false, A: V(), B: V(), oA: V(), oB: V(), os: V(), t: 0, spin: 0, plam: 0 };
  }
  // po wczytaniu i skompilowaniu: puste kawałki przestają być rysowane
  schowaj() { for (const k of this.K) if (!k.zyje) k.mesh.visible = false; }
  // czyste ciało na nowe wejście
  wylecz(z) { const R = z.rany; if (!R?.g) return; R.sacz.length = 0; if (R.brud) { R.g.attributes.rana.array.fill(0); R.g.attributes.rana.needsUpdate = true; R.brud = false; } if (R.ciete) { R.g.attributes.position.array.set(R.D.poz); R.g.attributes.position.needsUpdate = true; R.g.index.array.set(R.D.idx); R.g.index.needsUpdate = true; R.ciete = false; } for (const k of R.kik) { k.removeFromParent(); k.geometry.dispose(); } R.kik.length = 0; this.tryska = this.tryska.filter((t) => t.z !== z); }

  // ---------- rany ----------
  // jak: kula | ciecie | siniak; p, k w świecie; staw — trafiona część
  rana(z, jak, p, k, staw, moc = 1, wzdluz = null) {
    const R = z.rany; if (!this.wl || !R?.D || !z.skin) return; const D = R.D, b = R.M.skeleton.bones[D.nr[staw] ?? D.nr.Spine1]; if (!b) return; const nr = D.nr[b.name.replace(/^mixamorig:?/, '')]; _m.multiplyMatrices(b.matrixWorld, R.M.skeleton.boneInverses[nr]).invert(); const c = V().copy(p).applyMatrix4(_m), d = V().copy(k).transformDirection(_m), P = D.poz, gr = staw === 'Head' ? 1 : /Arm|Hand/.test(staw) ? (staw[0] === 'L' ? 2 : 3) : /Leg|Foot/.test(staw) ? (staw[0] === 'L' ? 4 : 5) : 0;
    // punkt na powierzchni: wierzchołek najbliżej toru, od strony, z której przyszedł cios
    let naj = -1, w = 1e9; for (let i = 0; i < D.n; i++) { if (D.grupa[i] !== gr) continue; const x = P[i * 3] - c.x, y = P[i * 3 + 1] - c.y, q = P[i * 3 + 2] - c.z, t = x * d.x + y * d.y + q * d.z; if (t < -0.4 || t > 0.4) continue; const e = Math.sqrt(Math.max(0, x * x + y * y + q * q - t * t)) + Math.max(0, t + 0.4) * 0.12; if (e < w) { w = e; naj = i; } } if (naj < 0) return;
    const s = V(P[naj * 3], P[naj * 3 + 1], P[naj * 3 + 2]), o = { c: s, gr, jak, moc, t: 0, r: 0, L: [], a: null, b: null }; if (jak === 'ciecie') { const l = wzdluz ? V().copy(wzdluz).transformDirection(_m) : V(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)); l.addScaledVector(d, -l.dot(d)).normalize().multiplyScalar(0.05 + 0.055 * moc); o.a = s.clone().sub(l); o.b = s.clone().add(l); }
    const zas = jak === 'siniak' ? 0.08 : 0.15 + 0.1 * moc; for (let i = 0; i < D.n; i++) { const g = D.grupa[i]; if (g !== gr && !(gr < 2 && g < 2) && (g !== 0 || gr === 0)) continue; const x = P[i * 3] - s.x, y = P[i * 3 + 1] - s.y, q = P[i * 3 + 2] - s.z; if (Math.abs(x) < zas && Math.abs(q) < zas && y < zas && y > -zas * 2.2) o.L.push(i); }
    this._maluj(R, o, 0.35); if (jak !== 'siniak') { if (R.sacz.length > 7) R.sacz.shift(); R.sacz.push(o); } if (jak === 'kula' && moc > 0.7) return s; return null;
  }
  // u: jak daleko rozeszła się krew (0…1)
  _maluj(R, o, u) {
    const A = R.g.attributes.rana, T = A.array, P = R.D.poz, { c, jak, moc, a, b } = o, rk = (jak === 'kula' ? 0.045 + 0.055 * u : jak === 'rozciecie' ? 0.016 + 0.012 * u : 0.035 + 0.05 * u) * (0.75 + moc * 0.4), dol = 1 + 2.4 * u; let m = 0; for (const i of o.L) {
      let x = P[i * 3], y = P[i * 3 + 1], q = P[i * 3 + 2], sx = c.x, sy = c.y, sz = c.z; if (a) { const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, t = klam(((x - a.x) * ex + (y - a.y) * ey + (q - a.z) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1); sx = a.x + ex * t; sy = a.y + ey * t; sz = a.z + ez * t; } x -= sx; y -= sy; q -= sz; const d = Math.sqrt(x * x + y * y + q * q);
      if (jak === 'siniak') { const v = klam(1.15 - d / (0.05 + 0.02 * moc), 0, 1) * 255; if (v > T[i * 4 + 2]) { T[i * 4 + 2] = v; m = 1; } continue; }
      const dk = Math.sqrt(x * x + q * q + (y < 0 ? y * y / (dol * dol) : y * y)), kr = klam(1.25 - dk / rk * 0.85, 0, 1) * 255, gl = klam((jak === 'kula' ? 1.25 : 1.12) - d / (jak === 'kula' ? 0.024 + 0.006 * moc : jak === 'rozciecie' ? 0.008 : 0.02 + 0.006 * moc), 0, 1) * 255; if (kr > T[i * 4]) { T[i * 4] = kr; m = 1; } if (gl > T[i * 4 + 1]) { T[i * 4 + 1] = gl; m = 1; }
    } if (m) { A.needsUpdate = true; R.brud = true; }
  }
  // ---------- plamy ----------
  _plama(i, p, n, r, wz, obr) { _q.setFromUnitVectors(OZ, n).multiply(_q2.setFromAxisAngle(OZ, obr)); this.pl.setMatrixAt(i, _m2.compose(_d.copy(p).addScaledVector(n, 0.006 + (i % 11) * 0.0005), _q, _s.set(r, r, 1))); this.pl.instanceMatrix.needsUpdate = true; if (wz !== null) { this.pl.geometry.attributes.wzor.setX(i, wz); this.pl.geometry.attributes.wzor.needsUpdate = true; } }
  _nr(p) { let i = this.nP++ % 110; for (const k of this.kal) if (k.i === i) { i = this.nP++ % 110; } this.pl.count = Math.min(110, this.nP); const s = this.S.swiat.swiatlo(p.x, p.y + 0.15, p.z, this._sw ??= [0, 0, 0, 0]), j = (k) => klam(s[k] + s[3] * 0.3, 0.02, 2.5); this.pl.setColorAt(i, (this._k ??= new THREE.Color()).setRGB(0.1 * j(0), 0.004 * j(1), 0.005 * j(2))); this.pl.instanceColor.needsUpdate = true; return i; }
  // krew leci od p w stronę k: zostaje na ścianie albo na podłodze
  chlapnij(p, k, r = 0.3, zas = 2.2) {
    if (!this.wl || !this.S.swiat) return; const T = this.S.teren; _a.copy(k).normalize(); const h = T.promien(p, _a, zas); if (h && !h.ny) { const n = V(h.nx, h.ny, h.nz), q = _b.copy(p).addScaledVector(_a, h.t).clone(); if (this._plasko(q, n, r)) { this._plama(this._nr(q), q, n, r * (0.7 + h.t * 0.3), Math.random() * 3 | 0, Math.random() * 6.28); return; } }
    _c.copy(p).addScaledVector(_a.setY(0), Math.min(h ? h.t * 0.8 : zas, rnd(0.2, 0.9))); this.kapnij(_c, r);
  }
  kapnij(p, r = 0.2) { if (!this.wl) return; const y = this.S.teren.podloga(p.x, p.y, p.z, 0, 0.1); if (y < -40 || p.y - y > 4) return; const q = V(p.x, y, p.z); if (!this._plasko(q, OY, r)) r *= 0.4; this._plama(this._nr(q), q, OY, r, Math.random() * 3 | 0, Math.random() * 6.28); }
  // czy plama nie wisi w powietrzu poza krawędzią
  _plasko(q, n, r) { const T = this.S.teren, w = r * 0.38; if (n.y > 0.5) { for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(T.podloga(q.x + x * w, q.y + 0.02, q.z + z * w, 0, 0.05) - q.y) > 0.03) return false; return true; } const bx = Math.abs(n.z), bz = Math.abs(n.x); _d.copy(n).negate(); for (const [s, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { _w.x = q.x + bx * s * w + n.x * 0.05; _w.y = q.y + y * w; _w.z = q.z + bz * s * w + n.z * 0.05; const h = T.promien(_w, _d, 0.09); if (!h) return false; } return true; }
  // kałuża pod leżącym, powoli rośnie
  kaluza(z) { if (!this.wl || z.kal || !z.krwi) return; const p = z.staw('Spine1', V()), y = this.S.teren.podloga(p.x, p.y + 0.1, p.z, 0, 0.1); if (y < -40) return; p.y = y; const max = klam(0.35 + z.krwi * 0.22, 0.4, 1.15); if (!this._plasko(p, OY, max * 0.8)) return; const i = this._nr(p); z.kal = true; const o = { i, p, r: 0.1, max, a: Math.random() * 6.28 }; this._plama(i, p, OY, 0.1, 3, o.a); this.kal.push(o); }

  // ---------- odcinanie ----------
  // środek przekroju w układzie wiązania i promienie w 18 kierunkach → krążek mięsa z kością
  _kikut(L, grub, kosc = true) {
    const N = 18, r = new Float32Array(N); let sx = 0, sy = 0; for (const [x, y] of L) { sx += x; sy += y; } sx /= L.length; sy /= L.length; for (const [x, y] of L) { const i = ((Math.atan2(y - sy, x - sx) / 6.28319 + 1) * N | 0) % N; r[i] = Math.max(r[i], Math.hypot(x - sx, y - sy)); } for (let i = 0; i < N; i++) if (!r[i]) { let a = 0, b = 0, da = 1, db = 1; while (da < N && !(a = r[(i - da + N) % N])) da++; while (db < N && !(b = r[(i + db) % N])) db++; r[i] = -(a * db + b * da) / (da + db); } for (let i = 0; i < N; i++) r[i] = Math.abs(r[i]);
    const p = [], k = [], ix = [], kr = [[1, 0, 0.09, 0.004, 0.005], [0.8, 0.5, 0.34, 0.02, 0.02], [0.42, 1, 0.24, 0.01, 0.012], [0.24, 1.15, kosc ? 0.62 : 0.2, kosc ? 0.5 : 0.01, kosc ? 0.38 : 0.01]]; kr.forEach(([u, h, R, G, B], j) => { for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * 6.28319, q = j > 1 ? Math.min(r[i] * u, 0.03 * u / 0.42) : r[i] * u, f = 0.75 + 0.5 * (((i * 37 + j * 11) % 17) / 17); p.push(sx + Math.cos(a) * q, sy + Math.sin(a) * q, h * grub * (j === 1 ? f : 1)); k.push(R * f, G * f, B * f); } }); const sr = p.length / 3; p.push(sx, sy, grub * 1.1); k.push(kosc ? 0.4 : 0.15, kosc ? 0.16 : 0.01, kosc ? 0.12 : 0.01);
    for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; ix.push(a, b, b + N, a, b + N, a + N); } for (let i = 0; i < N; i++) ix.push(3 * N + i, 3 * N + (i + 1) % N, sr); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  // odcina część ciała; k — kierunek ciosu, moc — jak mocno odlatuje. Zwraca true, gdy się udało
  utnij(z, co, k, moc = 1) {
    const R = z.rany; if (!this.wl || !R?.D || z.bez[co] || !z.skin) return false; for (const c in ZAWIERA) if (ZAWIERA[c].includes(co) && z.bez[c]) return false; const D = R.D, C = D.cz[co], M = R.M, g = R.g, X = g.index.array, pa = g.attributes.position, P = pa.array, zew = C.zew, T = C.t, os = C.os, mapa = new Map(), ix = [], prz = [], L = []; M.updateMatrixWorld(true);
    const e1 = V(Math.abs(os.y) < 0.8 ? 0 : 1, Math.abs(os.y) < 0.8 ? 1 : 0, 0); e1.addScaledVector(os, -e1.dot(os)).normalize(); const e2 = V().crossVectors(os, e1), wez = (i) => { let n = mapa.get(i); if (n === undefined) { n = mapa.size; mapa.set(i, n); } return n; };
    let ile = 0; for (let t = 0; t < X.length; t += 3) { const a = X[t], b = X[t + 1], c = X[t + 2]; if (a === b) continue; const n = zew[a] + zew[b] + zew[c]; if (!n) continue; if (n === 3) { ix.push(wez(a), wez(b), wez(c)); X[t] = X[t + 1] = X[t + 2] = 0; ile++; continue; }
      const tr = [a, b, c]; if (tr.some((i) => !zew[i] && Math.abs(T[i]) > 0.09)) { continue; } ix.push(wez(a), wez(b), wez(c)); prz.push(tr); for (let j = 0; j < 3; j++) { const i = tr[j], q = tr[(j + 1) % 3]; if (zew[i] === zew[q]) continue; const u = klam(T[i] / (T[i] - T[q] || 1), 0, 1), x = P[i * 3] + (P[q * 3] - P[i * 3]) * u - C.sr.x, y = P[i * 3 + 1] + (P[q * 3 + 1] - P[i * 3 + 1]) * u - C.sr.y, w = P[i * 3 + 2] + (P[q * 3 + 2] - P[i * 3 + 2]) * u - C.sr.z; L.push([x * e1.x + y * e1.y + w * e1.z, x * e2.x + y * e2.y + w * e2.z]); } }
    g.index.needsUpdate = true; R.ciete = true; if (ile < 30 || L.length < 4) return false;
    // kawałek: wierzchołki w obecnej pozie, w świecie; te sprzed cięcia dosunięte do płaszczyzny
    const K = this.K.filter((q) => q.nazwa === z.skin.klucz).sort((a, b) => (a.zyje ? 1 : 0) - (b.zyje ? 1 : 0) || a.nr - b.nr)[0], n = mapa.size, po = new Float32Array(n * 3), no = new Float32Array(n * 3), bp = new Float32Array(n * 3), uv = new Float32Array(n * 2), ra = new Uint8Array(n * 4), N0 = g.attributes.normal, UV = g.attributes.uv, RA = g.attributes.rana.array, WM = M.matrixWorld, sr = V(), dal = V(); let dm = -1;
    for (const [i, j] of mapa) { _a.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (!zew[i]) _a.addScaledVector(os, -T[i]); bp[j * 3] = _a.x; bp[j * 3 + 1] = _a.y; bp[j * 3 + 2] = _a.z; _b.fromBufferAttribute(N0, i).multiplyScalar(0.01).add(_a); M.applyBoneTransform(i, _a).applyMatrix4(WM); M.applyBoneTransform(i, _b).applyMatrix4(WM).sub(_a).normalize(); po[j * 3] = _a.x; po[j * 3 + 1] = _a.y; po[j * 3 + 2] = _a.z; no[j * 3] = _b.x; no[j * 3 + 1] = _b.y; no[j * 3 + 2] = _b.z; uv[j * 2] = UV.getX(i); uv[j * 2 + 1] = UV.getY(i); for (let q = 0; q < 4; q++) ra[j * 4 + q] = RA[i * 4 + q]; const bl = klam(1.2 - Math.abs(zew[i] ? T[i] : 0) / 0.055, 0, 1) * 255; if (bl > ra[j * 4]) ra[j * 4] = bl; if (T[i] > dm) { dm = T[i]; dal.copy(_a); } }
    // ciało: brzeg dosunięty do płaszczyzny cięcia i zakrwawiony
    for (const tr of prz) for (const i of tr) if (zew[i]) { P[i * 3] = D.poz[i * 3] - os.x * T[i]; P[i * 3 + 1] = D.poz[i * 3 + 1] - os.y * T[i]; P[i * 3 + 2] = D.poz[i * 3 + 2] - os.z * T[i]; } pa.needsUpdate = true; for (let i = 0; i < D.n; i++) if (T[i] > -0.16 && T[i] <= 0.09 && Math.abs(D.poz[i * 3] - C.sr.x) < 0.13 && Math.abs(D.poz[i * 3 + 1] - C.sr.y) < 0.2 && Math.abs(D.poz[i * 3 + 2] - C.sr.z) < 0.13) { const v = klam(1.25 + T[i] / 0.11, 0, 1) * 255; if (v > RA[i * 4]) RA[i * 4] = v; } g.attributes.rana.needsUpdate = true; R.brud = true;
    // kikuty: jeden na kości ciała, drugi na kawałku
    const baza = _m.makeBasis(e1, e2, os).setPosition(C.sr), bone = M.skeleton.bones[C.od], inv = M.skeleton.boneInverses[C.od], kg = this._kikut(L, 0.016), kk = kg.clone(); kg.applyMatrix4(baza).applyMatrix4(inv); const km = new THREE.Mesh(kg, this.mKikut); km.frustumCulled = false; bone.add(km); R.kik.push(km); kk.applyMatrix4(_m2.makeScale(1, 1, -0.7)).applyMatrix4(baza).applyMatrix4(inv).applyMatrix4(bone.matrixWorld);
    const A = V().copy(C.sr).applyMatrix4(inv).applyMatrix4(bone.matrixWorld); sr.copy(A).add(dal).multiplyScalar(0.5); for (let i = 0; i < n; i++) { po[i * 3] -= sr.x; po[i * 3 + 1] -= sr.y; po[i * 3 + 2] -= sr.z; } kk.translate(-sr.x, -sr.y, -sr.z);
    const G = K.mesh.geometry; G.dispose(); const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(po, 3)); g2.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g2.setAttribute('bp', new THREE.BufferAttribute(bp, 3)); g2.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g2.setAttribute('rana', new THREE.BufferAttribute(ra, 4, true)); g2.setIndex(ix); K.mesh.geometry = g2; K.kik.geometry.dispose(); K.kik.geometry = kk; K.mesh.visible = true; K.mesh.quaternion.identity(); K.mesh.position.copy(sr); K.kurtka.value.copy(z.kurtka.value); K.R = z.R; this.poCieciu?.(z, K, co, k);
    // ruch kawałka: dwa punkty (cięcie i koniec) na sztywnym pręcie
    K.zyje = true; K.nr = this.nK++; K.t = 0; K.plam = 0; K.spokoj = 0; K.A.copy(A); K.B.copy(dal); K.dl = Math.max(0.12, A.distanceTo(dal)); K.r = CZESCI[co][3]; K.co = co; if (co === 'glowa') { K.B.copy(A).add(dal).multiplyScalar(0.5).lerp(dal, 0.35); K.dl = Math.max(0.1, K.A.distanceTo(K.B)); } K.os.subVectors(K.B, K.A).normalize(); K.sr0 = V().subVectors(sr, K.A).applyQuaternion(_q.identity()); const v = z.predkosc(co === 'glowa' ? 'Neck' : CZESCI[co][1], V()).clampLength(0, 3), w = V().copy(k).normalize().multiplyScalar(1.1 + 1.7 * moc).add(v); w.y += co === 'glowa' ? rnd(1.6, 2.7) : rnd(1, 2.1); K.oA.copy(K.A).addScaledVector(w, -1 / 120); w.multiplyScalar(rnd(0.55, 1.35)).x += rnd(-1, 1); w.z += rnd(-1, 1); K.oB.copy(K.B).addScaledVector(w, -1 / 120); K.spin = rnd(-5, 5); K.resz = 0;
    this.tryska.push({ z, km, sr: V().copy(C.sr).applyMatrix4(inv), os: V().copy(os).transformDirection(inv), t: 0, T: co === 'glowa' || /udo|ram/.test(co) ? 3.2 : 2.4, n: 0, moc: co === 'glowa' ? 1.4 : 1 }); this.tryska.push({ K, t: 0, T: 1, n: 0 }); z.utrac(co); for (const c of ZAWIERA[co] || []) z.bez[c] = true; return true;
  }
  _krew(p, v, r = 0.05) { this.fx.smoke.spawn({ p, v, life: rnd(0.35, 0.7), s0: r * 0.2, s1: r * rnd(0.25, 0.5), smuga: 0.02, c0: 0x7a0808, c1: 0x3c0404, drag: 0.35, g: 8, a: 0.95 }); }

  krok(dt, zbiry) {
    // rany krwawią: plama na ubraniu rośnie jeszcze przez chwilę
    for (const z of zbiry) { const R = z.rany; if (!z.czynny || !R?.sacz.length) continue; for (let i = R.sacz.length - 1; i >= 0; i--) { const o = R.sacz[i]; o.t += dt; o.n = (o.n || 0) + dt; if (o.n > 0.22) { o.n = 0; this._maluj(R, o, klam(0.35 + o.t * 0.28, 0, 1)); if (o.t > 2.5) R.sacz.splice(i, 1); } } }
    for (let i = this.kal.length - 1; i >= 0; i--) { const k = this.kal[i]; k.r += (k.max - k.r) * Math.min(1, dt * 0.45); this._plama(k.i, k.p, OY, k.r, null, k.a); if (k.max - k.r < 0.01) this.kal.splice(i, 1); }
    for (let i = this.tryska.length - 1; i >= 0; i--) {
      const s = this.tryska[i]; s.t += dt; s.n -= dt; if (s.t > s.T || s.z && !s.z.czynny) { this.tryska.splice(i, 1); continue; } if (s.n > 0) continue; const zan = 1 - s.t / s.T, puls = 0.45 + 0.55 * Math.max(0, Math.sin(s.t * 11)); s.n = 0.013 / (0.3 + zan);
      if (s.z) { const b = s.km.parent; if (!b) { this.tryska.splice(i, 1); continue; } _a.copy(s.sr).applyMatrix4(b.matrixWorld); _b.copy(s.os).transformDirection(b.matrixWorld).multiplyScalar(2.6 * puls * zan * s.moc).add(_c.set(rnd(-0.35, 0.35), rnd(-0.1, 0.5), rnd(-0.35, 0.35))); } else { _a.copy(s.K.A); _b.set(rnd(-0.5, 0.5), rnd(-0.3, 0.3), rnd(-0.5, 0.5)); } this._krew(_a, _b, 0.05 * (0.6 + zan * 0.6)); s.pl = (s.pl || 0) + 1; if (s.pl % 24 === 5) this.kapnij(_c.copy(_a).addScaledVector(_b, 0.22), rnd(0.14, 0.34));
    }
    for (const K of this.K) if (K.zyje) this._leci(K, dt);
  }
  _leci(K, dt) {
    if (K.spokoj > 0.6) return; const T = this.S.teren, h = 1 / 120; K.resz = Math.min(0.05, K.resz + dt); let ruch = false; while (K.resz >= h) {
      K.resz -= h; ruch = true; for (let n = 0; n < 2; n++) { const p = n ? K.B : K.A, o = n ? K.oB : K.oA; _a.subVectors(p, o); if (_a.lengthSq() > 0.0064) _a.setLength(0.08); o.copy(p); p.add(_a); p.y -= 9.81 * h * h; }
      _a.subVectors(K.B, K.A); const d = _a.length() || 1e-5, w = (d - K.dl) / d / 2; K.A.addScaledVector(_a, w); K.B.addScaledVector(_a, -w);
      for (let n = 0; n < 2; n++) { const p = n ? K.B : K.A, o = n ? K.oB : K.oA, y = T.podloga(p.x, p.y + 0.02, p.z, 0, 0.12) + K.r; if (p.y < y) { const vy = p.y - o.y; p.y = y; o.y = y + (vy < -0.012 ? vy * 0.32 : 0); o.x += (p.x - o.x) * 0.16; o.z += (p.z - o.z) * 0.16; K.spin *= 0.9; if (vy < -0.012 && K.plam < 3) { K.plam++; this.kapnij(_c.copy(p), rnd(0.16, 0.34)); this.na('kawalek', p, -vy * 120); } } _w.x = p.x; _w.z = p.z; _w.y = p.y - 0.42; if (T.wypchnij(_w, K.r, 0.44)) { const dx = _w.x - p.x, dz = _w.z - p.z; if (Math.abs(dx) + Math.abs(dz) < 0.4) { p.x += dx; p.z += dz; o.x = p.x + (p.x - o.x) * 0.2 - dx; o.z = p.z + (p.z - o.z) * 0.2 - dz; } } }
    } if (!ruch) return; K.t += dt; _b.subVectors(K.B, K.A).normalize(); _q.setFromUnitVectors(K.os, _b); K.mesh.quaternion.premultiply(_q); K.os.copy(_b); K.spin *= Math.max(0, 1 - dt * 0.6); K.mesh.quaternion.premultiply(_q.setFromAxisAngle(_b, K.spin * dt)).normalize(); K.mesh.position.copy(K.sr0).applyQuaternion(K.mesh.quaternion).add(K.A);
    K.spokoj = K.A.distanceTo(K.oA) + K.B.distanceTo(K.oB) < 0.0024 ? K.spokoj + dt : 0;
  }
  // pchnięcie leżącego kawałka (kopnięcie, kula)
  popchnij(p, k, r = 0.35, moc = 2) { for (const K of this.K) { if (!K.zyje || Math.min(K.A.distanceTo(p), K.B.distanceTo(p)) > r) continue; K.spokoj = 0; _a.copy(k).normalize().multiplyScalar(moc).setY(1 + moc * 0.3); K.oA.addScaledVector(_a, -1 / 120); K.oB.addScaledVector(_a, -rnd(0.6, 1.3) / 120); K.spin = rnd(-6, 6); return true; } return false; }
  rysuj(kolor) { for (const K of this.K) { if (!K.zyje) continue; const p = K.mesh.position; this.S.swiatloWzgl(p.x, p.y + 0.2, p.z, kolor); const c = K.R.kolor; K.m.color.setRGB(kolor[0] * c[0], kolor[1] * c[1], kolor[2] * c[2]); } }
  czysc() { for (const K of this.K) { K.zyje = false; K.mesh.visible = false; } this.tryska.length = this.kal.length = 0; this.pl.count = this.nP = 0; }
}
