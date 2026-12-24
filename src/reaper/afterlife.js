import * as THREE from 'three';
import { uszum, ADD } from './szum.js';

// Po cięciu: ciemność → małe światło w oddali → okazuje się, że stoisz w tunelu, a obok płyną do światła blade dusze →
// światło zbliża się coraz szybciej → oślepiający blask (za nim miejsce sądu).
const FAR = 48;
export const T_LIGHT = 3.5;     // s od cięcia do pojawienia się światła
const GROW = 6.5, APPROACH = 12;

function glowTex(stops) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

export class Afterlife {
  constructor(scene, camera) {
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.uni = uszum({ Lz: { value: -FAR }, Li: { value: 0 }, time: { value: 0 }, Dr: { value: 0 } });
    const L = 90, geo = new THREE.CylinderGeometry(2.3, 2.3, L, 56, 150, true).rotateX(-Math.PI / 2).translate(0, 0, -L / 2 + 5), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), ang = Math.atan2(y, x), zeb = Math.pow(0.5 + 0.5 * Math.sin(z * 1.9 + Math.sin(ang * 2 + z * 0.3) * 0.7), 3);
      const r = 1.04 + 0.12 * Math.sin(ang * 3 + z * 0.4) + 0.07 * Math.sin(ang * 7 - z * 0.9) + 0.05 * Math.sin(z * 1.7 + ang) + 0.03 * Math.sin(ang * 13 + z * 2.7) - 0.17 * zeb;
      a.setXYZ(i, x * r, y * r, z);
    }
    geo.computeVertexNormals();
    this.tunnel = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide,
      vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = -normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D szum; uniform float Lz, Li, time, Dr; varying vec3 vP, vN;
        void main(){
          vec3 N0 = normalize(vN), b = pow(abs(N0), vec3(3.0)); b /= b.x + b.y + b.z; vec3 p = vP; p.z -= Dr;
          vec4 s = texture2D(szum, p.zy * 0.22) * b.x + texture2D(szum, p.xz * 0.22) * b.y + texture2D(szum, p.xy * 0.22) * b.z;
          vec4 d = texture2D(szum, p.zy * 0.8) * b.x + texture2D(szum, p.xz * 0.8) * b.y + texture2D(szum, p.xy * 0.8) * b.z;
          vec3 N = normalize(N0 + (vec3(d.r, d.b, d.r) - 0.5) * 0.55 + (vec3(s.r, s.b, s.r) - 0.5) * 0.9), D = vec3(0.0, 0.0, Lz) - vP; float r = length(D); D /= r;
          float sw = pow(clamp(dot(N, D) * 0.6 + 0.4, 0.0, 1.0), 1.7), osw = Li * 11.0 / (1.0 + r * r * 0.05) + Li * 1.6 / (1.0 + r * 0.035);
          float sz = smoothstep(0.0, 0.10, s.g); vec3 k = mix(vec3(0.20, 0.20, 0.25), vec3(0.50, 0.45, 0.40), s.r) * (0.62 + 0.4 * d.a) * (0.35 + 0.65 * sz);
          vec3 c = k * osw * (0.10 + 1.5 * sw) * vec3(1.0, 0.95, 0.86); c += vec3(0.75, 0.8, 0.9) * pow(sw, 14.0) * osw * 0.35 * (1.0 - s.a);
          c += vec3(0.10, 0.22, 0.42) * (1.0 - sz) * (0.35 + 0.65 * sin(time * 0.8 + s.b * 14.0 + vP.z * 0.5)) * Li * 0.9;
          c += vec3(0.80, 0.87, 1.0) * Li * 0.10 * (1.0 - exp(-max(0.0, -vP.z) * 0.05));
          gl_FragColor = vec4(c, 1.0);
        }` }));
    this.tunnel.frustumCulled = false;
    // sufit światła na końcu, promienie w pyle
    this.tarcza = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShaderMaterial({ uniforms: this.uni, ...ADD, vertexShader: 'varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D szum; uniform float Li, time; varying vec2 v;
      void main(){ float r = length(v) * 2.0; vec2 k = v / max(0.001, length(v)); float pr = texture2D(szum, k * 0.17 + vec2(time * 0.012, 0.0)).r * 0.6 + texture2D(szum, k * 0.41 - vec2(0.0, time * 0.02)).b * 0.4; float a = smoothstep(1.0, 0.0, r), rdz = exp(-r * r * 26.0) * 2.4, o = exp(-r * 4.2) * 1.1, rays = pow(a, 1.6) * smoothstep(0.36, 0.78, pr) * 0.85; gl_FragColor = vec4((vec3(1.0, 0.98, 0.93) * rdz + vec3(1.0, 0.93, 0.8) * o + vec3(0.9, 0.94, 1.0) * rays) * min(1.7, Li * 2.6), 0.0); }` }));
    this.tarcza.renderOrder = 5; this.tarcza.frustumCulled = false;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(225,235,255,0.75)'], [0.4, 'rgba(205,218,255,0.2)'], [1, 'rgba(200,215,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); this.halo.renderOrder = 6;
    // pył płynący do światła i dusze: smugi z zarysem twarzy, ręce wyciągnięte ku światłu
    { const n = 420, g = new THREE.BufferGeometry(), d = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) d[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(d, 3)); this.pyl = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uni, ...ADD, vertexShader: 'uniform float time, Lz, Li, Dr; varying float a; void main(){ float z = 3.0 - mod(position.z * 30.0 + time * 0.35 + Dr * (0.7 + position.x * 0.6), 30.0), an = position.x * 6.283 + time * 0.05, r = 0.25 + position.y * 1.6; vec4 m = modelViewMatrix * vec4(cos(an) * r, sin(an) * r + sin(time * 0.6 + position.x * 40.0) * 0.06, z, 1.0); a = Li * 0.6 * smoothstep(-27.0, -20.0, z) * smoothstep(0.2, 0.9, -m.z); gl_PointSize = clamp((9.0 + position.y * 12.0) / max(0.3, -m.z), 1.0, 26.0); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * pow(max(0.0, 1.0 - r), 2.0) * a, 0.0); }' })); this.pyl.frustumCulled = false; this.pyl.renderOrder = 7; }
    { const n = 11, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.setAttribute('d', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? i / 4 / n : Math.random())), 4));
      this.dusze = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uni, ...ADD, side: THREE.DoubleSide, vertexShader: 'attribute vec4 d; uniform float time, Li, Dr; varying vec2 v; varying float a, s; void main(){ v = position.xy; s = d.y; float z = 4.0 - mod(d.x * 34.0 + time * (0.55 + d.z * 0.3) + Dr * 0.9, 34.0), an = d.x * 23.0 + sin(time * 0.17 + d.w * 9.0) * 0.5, r = 1.15 + d.y * 0.35; vec3 c = vec3(cos(an) * r, sin(an) * r * 0.75 + sin(time * 0.7 + d.w * 20.0) * 0.12, z); vec4 m = modelViewMatrix * vec4(c, 1.0); vec2 q = position.xy * vec2(0.42, 0.85); float o = 0.35 * sin(time * 0.5 + d.w * 12.0) - cos(an) * 0.5; m.xy += mat2(cos(o), sin(o), -sin(o), cos(o)) * q; a = (0.10 + Li * 0.55) * smoothstep(0.02, 0.1, Li) * smoothstep(-29.0, -20.0, z) * smoothstep(0.7, 1.9, -m.z); gl_Position = projectionMatrix * m; }',
        fragmentShader: `uniform sampler2D szum; uniform float time; varying vec2 v; varying float a, s;
          float k(vec2 q, vec2 c, vec2 r){ return smoothstep(1.0, 0.45, length((q - c) / r)); }
          void main(){ vec2 q = v; float dol = clamp(0.55 - q.y, 0.0, 1.6), f = (texture2D(szum, vec2(q.x * 0.25 + s * 5.0, q.y * 0.18 + time * 0.09)).r - 0.5); q.x += f * dol * 0.85; q.y += f * 0.05;
            float gl = k(q, vec2(0.0, 0.60), vec2(0.27, 0.27)), sz = k(q, vec2(0.0, 0.38), vec2(0.19, 0.22)), tu = smoothstep(0.52 - dol * 0.22, 0.12, abs(q.x)) * smoothstep(0.42, 0.12, q.y) * smoothstep(-1.0, 0.1, q.y); float re = 0.6 * smoothstep(0.13, 0.0, abs(abs(q.x) - 0.42 - 0.16 * sin((q.y + 0.1) * 3.0))) * smoothstep(-0.3, 0.0, q.y) * smoothstep(0.62, 0.35, q.y);
            float n = texture2D(szum, vec2(q.x * 0.6 + s, q.y * 0.35 + time * 0.13)).b, c = max(max(gl, sz), max(tu * (0.35 + 0.8 * n), re * 0.55)); float o = max(k(q, vec2(-0.095, 0.62), vec2(0.075, 0.085)), k(q, vec2(0.095, 0.62), vec2(0.075, 0.085))), us = k(q, vec2(0.0, 0.43), vec2(0.07, 0.10 + 0.03 * sin(time * 1.3 + s * 9.0))); c *= 1.0 - 0.68 * max(o, us) * smoothstep(0.0, 0.6, n + 0.25);
            gl_FragColor = vec4(vec3(0.72, 0.85, 1.0) * c * a * 0.85, 0.0); }` })); this.dusze.frustumCulled = false; this.dusze.renderOrder = 8; }
    this.group.add(this.tunnel, this.tarcza, this.halo, this.pyl, this.dusze);
    // biały blask
    this.white = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.white.renderOrder = 10010; this.white.frustumCulled = false; this.white.visible = false;
    camera.add(this.white);
    this.active = false; this.t = 0; this.glareT = -1;
  }

  start(head, yaw) {
    this.active = true; this.t = 0; this.glareT = -1; this.done = false;
    this.yaw = yaw;
    this.group.visible = true;
    this.group.position.copy(head);
    this.group.rotation.set(0, yaw, 0);
    this.uni.Li.value = 0; this.uni.Lz.value = -FAR; this.uni.Dr.value = 0;
  }
  stop() {
    this.active = false;
    this.group.visible = false; this.white.visible = false;
  }
  // zwraca { light 0..1, glare 0..1, done }
  update(dt, head) {
    if (!this.active) return null;
    this.t += dt;
    const t = this.t;
    this.uni.time.value = t;
    this.group.position.copy(head);
    let Li, Lz;
    if (t < GROW) { const s = t / GROW; Li = 0.02 + 0.33 * s * s * (3 - 2 * s); Lz = -FAR; }
    else { const s = Math.min(1, (t - GROW) / APPROACH); Lz = -FAR * (1 - s * s * s); Li = 0.35 + 1.6 * s * s; }
    this.uni.Li.value = Li; this.uni.Lz.value = Lz; this.uni.Dr.value = FAR + Lz;
    const prox = 1 / Math.max(0.6, -Lz);
    this.tarcza.position.set(0, 0, Lz); this.tarcza.scale.setScalar(0.35 + Li * 0.75 + prox * 1.2);
    this.halo.position.set(0, 0, Lz);
    this.halo.scale.setScalar(1.5 + Li * 6 + prox * 25);
    this.halo.material.opacity = Math.min(0.8, Li);
    if (Lz > -3.2 && this.glareT < 0) this.glareT = t;
    let glare = 0;
    if (this.glareT >= 0) {
      const g = t - this.glareT;
      glare = Math.min(1, g / 0.7);
      this.white.visible = true; this.white.material.opacity = glare;
      if (g > 1.3) this.done = true;      // za blaskiem czeka miejsce sądu
    }
    return { light: Math.min(1, Li / 2), glare, done: !!this.done, approach: t > GROW ? Math.min(1, (t - GROW) / APPROACH) : 0 };
  }
}
