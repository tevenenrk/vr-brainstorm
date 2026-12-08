import * as THREE from 'three';

// Pożary zniszczonych budynków: ogniska (emitery) z płomieniami (addytywne billboardy, jeden draw call),
// ciemnym dymem (przez Dust) i jednym migoczącym światłem przy najbliższym pożarze.
const rnd = (a, b) => a + Math.random() * (b - a);
function flameTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 38, 2, 32, 34, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(32, 36, 22, 28, 0, 0, Math.PI * 2); c.fill();
  return new THREE.CanvasTexture(cv);
}
export class Fire {
  constructor(scene, city, dust, capE = 64, capP = 900) {
    this.city = city; this.dust = dust; this.capE = capE; this.capP = capP;
    this.em = []; this.parts = [];
    const base = new THREE.PlaneGeometry(1, 1.4).translate(0, 0.35, 0), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(capP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(capP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pa', this.a); geo.setAttribute('pb', this.b); geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: flameTex() }, fogD: { value: scene.fog.density }, invS: { value: 1 } },
      vertexShader: `uniform float fogD; uniform float invS; attribute vec4 pa; attribute vec4 pb; varying vec2 vUv; varying vec3 vC; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0);
          mv.xy += position.xy * pa.w * invS;
          gl_Position = projectionMatrix * mv; vUv = uv; float d = -mv.z; float fog = 1.0 - exp(-fogD * fogD * d * d);
          float u = pb.x;     // wiek 0..1: biało-żółty → pomarańcz → ciemna czerwień
          vC = mix(mix(vec3(1.0, 0.92, 0.6), vec3(1.0, 0.5, 0.12), smoothstep(0.0, 0.35, u)), vec3(0.55, 0.1, 0.03), smoothstep(0.35, 1.0, u));
          vA = pb.y * (1.0 - fog); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying float vA;
        void main(){ float a = texture2D(map, vUv).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(vC * a, a); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
    scene.add(this.mesh);
    this.light = new THREE.PointLight(0xff8a30, 0, 140, 1.2); scene.add(this.light);
    this.chk = 0; this.vs = 1;
  }
  // światła liczone są w układzie widoku (rig przeskalowany): zasięg i moc trzeba przeliczyć
  setViewScale(vs) { this.vs = vs; this.light.distance = 140 / vs; }
  clear() { this.em.length = 0; this.parts.length = 0; this.mesh.geometry.instanceCount = 0; this.light.intensity = 0; }
  get count() { return this.em.length; }
  // podpalenie w punkcie; bliskie ogniska łączą się w jedno silniejsze
  ignite(p, str = 1, life = rnd(70, 130)) {
    for (const e of this.em) {
      const d2 = (e.x - p.x) ** 2 + (e.y - p.y) ** 2 * 0.3 + (e.z - p.z) ** 2;
      if (d2 < 49) { e.str = Math.min(2.4, e.str + str * 0.35); e.life = Math.max(e.life, life * 0.8); return e; }
    }
    if (this.em.length >= this.capE) {
      // zastąp najsłabsze / najstarsze
      let w = 0; for (let i = 1; i < this.em.length; i++) if (this.em[i].life * this.em[i].str < this.em[w].life * this.em[w].str) w = i;
      this.em.splice(w, 1);
    }
    const e = { x: p.x, y: p.y, z: p.z, str: Math.min(2.4, str), life, acc: Math.random(), sm: Math.random() * 2, spread: rnd(2, 5) };
    this.em.push(e); return e;
  }
  // najbliższe ognisko (dla obrażeń / dźwięku)
  nearest(p) { let best = null, bd = Infinity; for (const e of this.em) { const d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z); if (d < bd) { bd = d; best = e; } } return { e: best, d: bd }; }
  update(dt, cam) {
    const C = this.city;
    // co klatkę sprawdzamy kilka ognisk: czy mają podłoże (gruz spadł niżej), szerzenie się ognia
    for (let k = 0; k < 3 && this.em.length; k++) {
      this.chk = (this.chk + 1) % this.em.length;
      const e = this.em[this.chk];
      const f = C.floorAt(e.x, e.y + 0.5, e.z);
      if (f < e.y - 1) e.y = Math.max(f, 0);
    }
    let near = null, nd = 260;
    for (let i = this.em.length - 1; i >= 0; i--) {
      const e = this.em[i];
      e.life -= dt;
      if (e.life <= 0) { this.em.splice(i, 1); continue; }
      const fade = Math.min(1, e.life / 15), s = e.str * fade;
      const d = Math.hypot(e.x - cam.x, e.y - cam.y, e.z - cam.z);
      if (d < nd) { nd = d; near = e; }
      // płomienie: dalekie ogniska — rzadziej, ale większe cząstki
      const lod = Math.max(0.22, Math.min(1, 160 / (d + 1)));
      e.acc += dt * 14 * s * lod;
      while (e.acc >= 1 && this.parts.length < this.capP) {
        e.acc -= 1;
        const big = 1 / Math.sqrt(lod);
        this.parts.push({ x: e.x + rnd(-3, 3) * s, y: e.y + rnd(-0.3, 1.5), z: e.z + rnd(-3, 3) * s, vx: rnd(-1, 1), vy: rnd(4, 9) * (0.7 + s * 0.3), vz: rnd(-1, 1), s0: rnd(3.6, 6.4) * (0.6 + s * 0.4) * big, life: rnd(0.6, 1.3), t: 0, al: rnd(0.5, 0.85) });
      }
      if (e.acc > 2) e.acc = 2;
      // dym: ciemne kłęby unoszące się wysoko
      e.sm -= dt * (0.3 + s * 0.12);
      if (e.sm <= 0) { e.sm = 1; if (this.dust.list.length < 280) this.dust.spawn({ x: e.x + rnd(-2, 2), y: e.y + 4 + rnd(0, 3), z: e.z + rnd(-2, 2) }, { x: rnd(-1.5, 1.5), y: rnd(5, 8), z: rnd(-1.5, 1.5) }, 5 + s * 2, rnd(24, 38) * (0.6 + s * 0.4), rnd(8, 12), rnd(0.1, 0.2), 0.62, 2.5); }
      // szerzenie się: ogień osłabia sąsiednie segmenty i czasem przeskakuje dalej
      e.spread -= dt;
      if (e.spread <= 0) {
        e.spread = rnd(2.5, 5);
        const hits = C.sphere({ x: e.x, y: e.y + 2, z: e.z }, 5.5, []);
        if (hits.length) {
          const j = ((Math.random() * hits.length / 5) | 0) * 5, id = hits[j];
          C.damageChunk(id, C.hp[id] * 0.1);
          if (Math.random() < 0.14 && this.em.length < this.capE * 0.8) this.ignite({ x: hits[j + 1], y: Math.max(0, hits[j + 2] - 1.5), z: hits[j + 3] }, 0.7);
        }
      }
    }
    // cząstki
    const A = this.a.array, B = this.b.array;
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.t += dt;
      if (p.t >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy += 2 * dt;
      const u = p.t / p.life;
      A[n * 4] = p.x; A[n * 4 + 1] = p.y; A[n * 4 + 2] = p.z; A[n * 4 + 3] = p.s0 * (1 - u * 0.55) * Math.min(1, u * 6 + 0.3);
      B[n * 4] = u; B[n * 4 + 1] = p.al * (1 - u) ** 0.8; n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.a.needsUpdate = true; this.b.needsUpdate = true;
    // migoczące światło przy najbliższym ognisku
    if (near) { this.light.position.set(near.x, near.y + 4, near.z); this.light.intensity = (40 + 25 * Math.random()) * Math.min(1.6, near.str) * Math.min(1, near.life / 15) / this.vs ** 1.2; }
    else this.light.intensity = 0;
    return nd;
  }
}
