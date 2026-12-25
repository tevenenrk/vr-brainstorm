import * as THREE from 'three';

// Bomby i przybliżone wzory skalowania efektów (W w kilotonach). Wartości orientacyjne,
// zgodne co do rzędu wielkości z danymi publicznymi (np. NUKEMAP, Glasstone & Dolan).
export const BOMBS = [
  { name: 'Little Boy (Hiroszima)', kt: 15, info: 'bomba 3,0 m × 0,71 m, 4,4 t' },
  { name: 'Fat Man (Nagasaki)', kt: 21, info: 'bomba 3,25 m × 1,52 m, 4,7 t' },
  { name: 'W76 (głowica SLBM)', kt: 100, info: 'głowica ok. 1,8 m, ~160 kg' },
  { name: 'W88', kt: 475, info: 'głowica ok. 1,75 m, ~360 kg' },
  { name: 'B83', kt: 1200, info: 'bomba 3,7 m × 0,46 m, 1,1 t' },
  { name: 'Castle Bravo', kt: 15000, info: 'urządzenie testowe ~10,7 t' },
  { name: 'Car-bomba', kt: 50000, info: 'bomba 8 m × 2,1 m, 27 t' },
];

export function blastParams(kt, air) {
  const W = kt, c3 = Math.cbrt(W);
  const p = {
    W, air,
    burstH: air ? 240 * c3 : 0,
    fireball: 75 * Math.pow(W, 0.4) * (air ? 1 : 1.25),
    psi20: 190 * c3, psi5: 490 * c3, psi1: 1300 * c3,
    thermal: 630 * Math.pow(W, 0.41),
    cloudTop: 3700 * Math.pow(W, 0.236),
    tFb: 0.3 * Math.pow(W, 0.4),
  };
  p.capR = 0.42 * p.cloudTop;
  p.tauC = 90 * Math.pow(W / 15, 0.08);
  p.crater = air ? 0 : 35 * Math.pow(W, 0.3);
  return p;
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// promień fali uderzeniowej w funkcji czasu
export function shockR(p, t) {
  if (t < p.tFb) return p.fireball * Math.pow(Math.max(t, 1e-4) / p.tFb, 0.4) * 1.05;
  const tt = t - p.tFb;
  return p.fireball + 340 * tt + 2 * p.fireball * (1 - Math.exp(-tt / (p.fireball / 340)));
}

function noisy(geo) {
  const pos = geo.attributes.position;
  const dirs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i).normalize(); dirs[i * 3] = v.x; dirs[i * 3 + 1] = v.y; dirs[i * 3 + 2] = v.z; }
  geo.userData.dirs = dirs;
  return geo;
}
function wobble(geo, t, amp, f) {
  const pos = geo.attributes.position.array, d = geo.userData.dirs;
  for (let i = 0; i < d.length; i += 3) {
    const x = d[i], y = d[i + 1], z = d[i + 2];
    const n = Math.sin(x * f + t * 1.3) * Math.sin(y * f * 1.3 + t) * Math.sin(z * f * 0.9 + t * 0.7) + 0.5 * Math.sin((x + z) * f * 2.1 - t * 1.7);
    const r = 1 + amp * n;
    pos[i] = x * r; pos[i + 1] = y * r; pos[i + 2] = z * r;
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
}

export class NukeBlast {
  constructor(parent, gz, params, world, fx) {
    this.p = params; this.gz = gz.clone(); this.world = world; this.fx = fx; this.t = 0;
    const g = this.g = new THREE.Group();
    g.position.copy(gz);
    parent.add(g);
    this.mats = [];
    const lam = (o) => { const m = new THREE.MeshLambertMaterial({ transparent: true, ...o }); this.mats.push(m); return m; };
    const basic = (o) => { const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o }); this.mats.push(m); return m; };
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), basic({ color: 0xffffff, blending: THREE.AdditiveBlending }));
    this.ball = new THREE.Mesh(noisy(new THREE.IcosahedronGeometry(1, 4)), lam({ color: 0x302820, emissive: 0xffffff }));
    this.shockRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 128).rotateX(-Math.PI / 2), basic({ color: 0xffffff, side: THREE.DoubleSide }));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), basic({ color: 0xdde8ff, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.wilson = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), basic({ color: 0xffffff, side: THREE.DoubleSide }));
    for (const o of [this.flash, this.ball, this.shockRing, this.dome, this.wilson]) { o.visible = false; g.add(o); }
    this.r = 0; this.burnt = false; this.flashK = 1;
    this.phase = '';
    // chmura z miękkich kłębów: wirujący pierścień, czub, trzon zasysający pył, obłok przy ziemi, obręcz pary
    const L = (n, f) => Array.from({ length: n }, (_, i) => ({ f: Math.random() * 6.283, kl: (Math.random() * 3) | 0, rot: Math.random() * 6, ...f(i) })), R = Math.random;
    this.kap = L(120, () => ({ th: R() * 6.283, r: 0.6 + R() * 0.55, s: 0.2 + 0.26 * R() ** 1.6 })); this.czub = L(44, () => ({ r: Math.sqrt(R()), s: 0.22 + R() * 0.2 }));
    this.trz = L(84, () => ({ u: R(), s: 0.7 + R() * 0.7 })); this.baz = L(110, () => ({ r: 0.2 + Math.sqrt(R()) * 0.85, s: 0.7 + R() * 0.8 })); this.par = L(44, (i) => ({ f: (i / 44) * 6.283 }));
    this.wir = 0; this.zyje = true; fx.obloki.zrodla.push(this);
  }
  krok() { return this.zyje; }
  rysuj(ob) {
    const p = this.p, t = this.t, tf = p.tFb; if (t < tf * 0.8) return;
    const { x, y, z } = this.gz, cr = this.cr, capY = this.capY, heat = this.heat, q = 1 - heat, wej = sm(tf * 0.9, tf * 2, t);
    const R = 0.17 + 0.43 * q, G = 0.13 + 0.42 * q, B = 0.11 + 0.4 * q, RT = cr * 0.6, rt = cr * 0.42, sp = 0.62 + 0.2 * heat;      // sp: spłaszczenie czapy
    for (const c of this.kap) {
      const th = c.th - this.wir, wn = 0.5 - 0.5 * Math.cos(th), r = RT + rt * c.r * Math.cos(th), f = c.f + this.wir * 0.03, j = (0.74 + 0.3 * Math.sin(th) + 0.1 * Math.cos(th)) * (0.93 + 0.14 * c.s / 0.46);
      ob.daj(x + Math.cos(f) * r, y + capY + rt * sp * c.r * Math.sin(th), z + Math.sin(f) * r, cr * c.s * 1.22, c.rot + this.wir * 0.12, c.kl, R * j, G * j, B * j, 0.9 * wej, heat * (0.4 + 1.1 * wn));
    }
    for (const c of this.czub) ob.daj(x + Math.cos(c.f) * c.r * cr * 0.72, y + capY + cr * (0.3 - 0.24 * c.r * c.r) * sp * 1.3, z + Math.sin(c.f) * c.r * cr * 0.72, cr * c.s * 1.2, c.rot + this.wir * 0.05, c.kl, R * 1.06, G * 1.06, B * 1.06, 0.94 * wej, heat * 0.6);
    // trzon rośnie za kulą ognia; w środku kłęby płyną w górę
    const tk = sm(tf, tf * 3 + 3, t), sr = Math.max(cr * (0.15 + 0.05 * Math.min(1, t / p.tauC)), p.fireball * 0.5), H = capY * tk;
    if (tk > 0) for (const c of this.trz) {
      const u = (c.u + this.wir * 0.07) % 1, r = sr * (0.62 + 1.5 * (1 - u) ** 5 + 0.7 * u ** 4), j = 0.8 + 0.2 * u;
      ob.daj(x + Math.cos(c.f + u * 4) * r * 0.6, y + u * H, z + Math.sin(c.f + u * 4) * r * 0.6, r * c.s * 1.25, c.rot, c.kl, R * j, G * j * 0.96, B * j * 0.9, 0.92 * tk * Math.min(1, u * 8 + 0.4), heat * (0.25 + 0.8 * u));
    }
    // pył zmieciony przez falę, potem powoli opada
    const rr = Math.min(this.sr, p.psi5 * 1.15), s = p.cloudTop * 0.045 * Math.min(1, t / (p.tauC * 0.5) + 0.35), ab = 0.72 * wej * (1 - sm(p.tauC * 2, p.tauC * 6, t));
    if (ab > 0.01) for (const c of this.baz) { const bx = x + Math.cos(c.f) * rr * c.r, bz = z + Math.sin(c.f) * rr * c.r, e = s * c.s * (1.35 - c.r * 0.6); ob.daj(bx, this.world.surfaceAt(bx, bz) + e * 0.35, bz, e, c.rot, c.kl, 0.46, 0.39, 0.31, ab, heat * 0.5 * Math.max(0, 0.8 - c.r)); }
    // obręcz skroplonej pary wokół trzonu
    const e = sm(p.tauC * 0.35, p.tauC * 0.7, t) * (1 - sm(p.tauC * 1.6, p.tauC * 2.6, t));
    if (e > 0.01) for (const c of this.par) { const r = cr * 0.82; ob.daj(x + Math.cos(c.f) * r, y + capY * 0.6, z + Math.sin(c.f) * r, cr * 0.17, c.rot, c.kl, 0.95, 0.97, 1, 0.24 * e); }
  }

  // wysokość szczytu chmury i promień "czapy" w czasie
  top(t) { const p = this.p, h0 = p.burstH + p.fireball; return h0 + (p.cloudTop - h0) * (1 - Math.exp(-Math.max(0, t - p.tFb) / p.tauC)); }
  capR(t) { const p = this.p; return p.fireball + (p.capR - p.fireball) * (1 - Math.exp(-Math.max(0, t - p.tFb) / (p.tauC * 1.2))); }

  update(dt, realDt) {
    const p = this.p;
    const t = (this.t += dt);
    const tf = p.tFb;
    // błysk
    const fl = Math.max(0, 1 - t / (1.5 * tf));
    this.flash.visible = fl > 0;
    this.flash.scale.setScalar(p.fireball * 3 * Math.pow(Math.min(1, t / (0.1 * tf)), 0.3) + 1);
    this.flash.material.opacity = fl * fl;
    this.flash.position.y = p.burstH;
    this.flashK = fl;
    // kula ognia -> rdzeń grzyba
    const rf = t < tf ? p.fireball * Math.pow(Math.max(t, 1e-4) / tf, 0.4) : p.fireball * (1 + 0.15 * Math.min(1, (t - tf) / (3 * tf)));
    const top = this.top(t), cr = this.capR(t);
    const capY = top - cr * 0.38;
    const ballR = Math.max(rf, cr * 0.62);
    const ballY = t < tf ? Math.max(p.burstH, p.air ? p.burstH : rf * 0.2) : Math.max(p.burstH, capY);
    this.ball.visible = true;
    this.ball.position.y = ballY;
    this.ball.scale.set(ballR, ballR * (t < tf ? 1 : 0.72), ballR);
    wobble(this.ball.geometry, t * 0.6 / Math.max(0.3, tf), t < tf ? 0.03 : 0.09, 3.2);
    const heat = t < tf ? 1 : Math.max(0, 1 - (t - tf) / (9 * tf + 34));
    const em = this.ball.material.emissive;
    if (t < tf * 0.4) em.setRGB(1, 1, 0.92);
    else em.setRGB(1 * Math.min(1, heat * 1.3), 0.75 * heat * heat, 0.35 * heat * heat * heat);
    this.ball.material.color.setRGB(0.18 + 0.4 * (1 - heat), 0.15 + 0.37 * (1 - heat), 0.13 + 0.35 * (1 - heat));
    // dalej prowadzą miękkie kłęby (rysuj); gładka kula znika, gdy zaczyna stygnąć
    const gas = 1 - sm(tf * 1.1, tf * 2.6, t); this.ball.material.opacity = gas; this.ball.visible = gas > 0;
    this.heat = heat; this.cr = Math.max(cr, rf); this.capY = Math.max(ballY, capY); this.wir += realDt * (0.12 + 0.75 * Math.exp(-t / (p.tauC * 1.5)));
    // fala uderzeniowa
    const sr = shockR(p, t);
    this.sr = sr; const sOn = sr < p.psi1 * 1.15;
    this.shockRing.visible = sOn;
    if (sOn) {
      this.shockRing.scale.setScalar(sr);
      this.shockRing.position.y = this.world.surfaceAt(this.gz.x, this.gz.z) - this.gz.y + 20;
      this.shockRing.material.opacity = 0.85 * (1 - sm(p.psi20, p.psi1 * 1.15, sr) * 0.85);
    }
    this.dome.visible = sr < p.psi5 * 1.3;
    if (this.dome.visible) { this.dome.scale.set(sr, sr * 0.9, sr); this.dome.position.y = 0; this.dome.material.opacity = 0.22 * (1 - sm(p.fireball, p.psi5 * 1.3, sr)); }
    // chmura kondensacyjna (Wilsona) — tylko wybuch powietrzny
    const wOn = p.air && t > tf * 0.3 && t < tf * 4 && p.W < 3000;
    this.wilson.visible = wOn;
    if (wOn) {
      const k = (t - tf * 0.3) / (tf * 3.7);
      this.wilson.position.y = p.burstH;
      this.wilson.scale.setScalar(sr * 0.98);
      this.wilson.material.opacity = 0.45 * Math.sin(Math.PI * Math.min(1, k)) ;
    }
    this.phase = t < tf * 0.3 ? 'Błysk' : t < tf * 2 ? 'Kula ognia' : sr < p.psi1 ? 'Fala uderzeniowa' : top < p.cloudTop * 0.9 ? 'Grzyb się wznosi' : 'Chmura osiąga szczyt';
    return { sr, top, cr };
  }

  dispose() {
    this.zyje = false;
    this.g.parent?.remove(this.g);
    this.g.traverse((o) => o.geometry?.dispose());
    for (const m of this.mats) m.dispose();
  }
}
