import * as THREE from 'three';

// Znaczniki na polu bitwy: billboardy o stałym rozmiarze kątowym (niezależnie od odległości),
// rysowane na wierzchu. Kształty: 0 romb (wróg), 1 pierścień (sojusznik), 2 pierścień z kropką (oddział),
// 3 pasek życia, 4 pełny romb (zagrożenie), 5 cel misji, 6 krzyżyk (torpeda), 7 duży nawias (krążownik).
export const SHAPE = { enemy: 0, ally: 1, squad: 2, bar: 3, threat: 4, goal: 5, torp: 6, ship: 7 };
export class Markers {
  constructor(scene, cap = 500) {
    this.cap = cap;
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.pa = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.pc = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.pi = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('pa', this.pa); geo.setAttribute('pc', this.pc); geo.setAttribute('pi', this.pi); geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `attribute vec4 pa; attribute vec4 pc; attribute vec2 pi; varying vec2 vUv; varying vec4 vC; varying vec2 vI;
        void main(){ vec4 mv = modelViewMatrix * vec4(pa.xyz, 1.0);
          if (mv.z > -0.3) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }   // za kamerą — nie rysuj
          float d = -mv.z;
          vec2 sc = pi.x > 2.5 && pi.x < 3.5 ? vec2(4.5, 0.7) : vec2(1.0);
          mv.xy += position.xy * sc * pa.w * d; gl_Position = projectionMatrix * mv; vUv = uv; vC = pc; vI = pi; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying vec2 vI;
        void main(){ vec2 p = vUv - 0.5; float s = vI.x, a = 0.0; vec3 col = vC.rgb;
          if (s < 0.5) { float d = abs(p.x) + abs(p.y); a = step(0.33, d) * step(d, 0.47); }
          else if (s < 1.5) { float r = length(p); a = step(0.3, r) * step(r, 0.42); }
          else if (s < 2.5) { float r = length(p); a = step(0.3, r) * step(r, 0.44) + step(r, 0.1); }
          else if (s < 3.5) { vec2 e = min(vUv, 1.0 - vUv) * vec2(4.5, 0.7);
            if (min(e.x, e.y) < 0.07) { a = 1.0; col = vec3(0.9); }
            else { a = 0.85; col = vUv.x < vI.y ? vC.rgb : vec3(0.06, 0.07, 0.09); } }
          else if (s < 4.5) { float d = abs(p.x) + abs(p.y); a = step(d, 0.47) * (0.55 + 0.45 * step(0.36, d)); }
          else if (s < 5.5) { float r = length(p); a = step(0.34, r) * step(r, 0.46) + step(abs(p.x), 0.04) * step(abs(p.y), 0.22) + step(abs(p.y), 0.04) * step(abs(p.x), 0.22); }
          else if (s < 6.5) { a = (step(abs(p.x - p.y), 0.09) + step(abs(p.x + p.y), 0.09)) * step(length(p), 0.48); }
          else { vec2 q = abs(p); a = step(0.4, max(q.x, q.y)) * step(max(q.x, q.y), 0.47) * step(0.26, min(q.x, q.y)); }
          a = min(a, 1.0) * vC.a; if (a < 0.02) discard;
          gl_FragColor = vec4(col, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9980; scene.add(this.mesh);
    this.n = 0;
  }
  begin() { this.n = 0; }
  // size — rozmiar kątowy (rad), value — wypełnienie paska
  add(p, hex, shape, size = 0.02, alpha = 1, value = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++, c = _c.setHex(hex);
    this.pa.array.set([p.x, p.y, p.z, size], i * 4); this.pc.array.set([c.r, c.g, c.b, alpha], i * 4); this.pi.array.set([shape, value], i * 2);
  }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    for (const a of [this.pa, this.pc, this.pi]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  set visible(v) { this.mesh.visible = v; }
}
const _c = new THREE.Color();

// „Kosmiczny pył”: smugi przelatujące obok kokpitu — długość rośnie z prędkością, żeby czuć przyspieszenie.
export class SpeedDust {
  constructor(scene, n = 700, R = 70) {
    this.n = n; this.R = R;
    this.p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) this.p[i] = (Math.random() * 2 - 1) * R;
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.init = false;
  }
  update(cam, vel, on) {
    this.mesh.visible = on; if (!on) { this.init = false; return; }
    const R = this.R, R2 = 2 * R, P = this.p;
    if (!this.init) { for (let i = 0; i < this.n; i++) { P[i * 3] += cam.x; P[i * 3 + 1] += cam.y; P[i * 3 + 2] += cam.z; } this.init = true; }
    const sp = vel.length(), k = 0.05, b = Math.min(1, sp / 260) * 0.75 + 0.08;
    for (let i = 0; i < this.n; i++) {
      let x = P[i * 3] - cam.x, y = P[i * 3 + 1] - cam.y, z = P[i * 3 + 2] - cam.z;
      if (x > R) x -= R2; else if (x < -R) x += R2;
      if (y > R) y -= R2; else if (y < -R) y += R2;
      if (z > R) z -= R2; else if (z < -R) z += R2;
      P[i * 3] = x + cam.x; P[i * 3 + 1] = y + cam.y; P[i * 3 + 2] = z + cam.z;
      const d = Math.sqrt(x * x + y * y + z * z), f = d < 3 ? 0 : b * Math.max(0, 1 - d / R);
      this.pos.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[i * 3] - vel.x * k, P[i * 3 + 1] - vel.y * k, P[i * 3 + 2] - vel.z * k], i * 6);
      this.col.set([f * 0.85, f * 0.9, f, 0, 0, 0], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
