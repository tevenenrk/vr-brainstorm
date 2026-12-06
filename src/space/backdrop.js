import * as THREE from 'three';

// Tło: gwiazdy, mgławica, słońce i planeta z atmosferą. Wszystko podąża za kamerą (nieskończenie daleko)
// i rysuje się pierwsze, bez bufora głębi — statki zawsze są przed nim.
const NOISE = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 6; k++){ s += a * n3(p); p *= 2.03; a *= 0.5; } return s; }`;

export class Backdrop {
  constructor(scene, sunDir) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.sunDir = sunDir.clone().normalize();
    // gwiazdy
    const N = 6000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3().randomDirection(), band = Math.exp(-((v.y - 0.3 * v.x) ** 2) * 18);       // pas Drogi Mlecznej
      if (Math.random() > 0.35 + band * 0.65) v.randomDirection();
      v.multiplyScalar(9000); pos.set([v.x, v.y, v.z], i * 3);
      const b = 0.35 + Math.random() ** 3 * 0.9, t = Math.random();
      col.set([b * (t < 0.2 ? 1 : 0.85), b * 0.9, b * (t > 0.7 ? 1.1 : 0.85)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
    this.stars.renderOrder = -100; this.stars.frustumCulled = false; this.group.add(this.stars);
    // tło rysowane w przebiegu nieprzezroczystym (przed kadłubami i wnętrzami), mieszanie addytywne nadal działa
    // mgławica: duża sfera z miękkim kolorowym szumem
    this.nebula = new THREE.Mesh(new THREE.SphereGeometry(9500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: NOISE + `varying vec3 vP; void main(){ float a = fbm(vP * 3.0), b = fbm(vP * 6.0 + 4.0);
        float m = smoothstep(0.5, 0.8, a) * exp(-pow(vP.y - 0.3 * vP.x, 2.0) * 6.0);
        vec3 c = mix(vec3(0.25, 0.08, 0.35), vec3(0.05, 0.2, 0.4), b) * m * 0.6; gl_FragColor = vec4(c, 1.0); }`,
    }));
    this.nebula.renderOrder = -101; this.nebula.frustumCulled = false; this.group.add(this.nebula);
    // słońce
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,250,1)'); g.addColorStop(0.08, 'rgba(255,245,220,1)'); g.addColorStop(0.2, 'rgba(255,210,150,0.4)'); g.addColorStop(1, 'rgba(255,160,80,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.sun.scale.setScalar(1500); this.sun.renderOrder = -99; this.group.add(this.sun);
    // planeta: kontynenty, oceany, chmury, światła miast po nocnej stronie
    this.planetDir = new THREE.Vector3(0.2, -0.85, -0.35).normalize();
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(6600, 128, 80), new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false,
      uniforms: { sun: { value: this.sunDir }, t: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: NOISE + `uniform vec3 sun; uniform float t; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 n = normalize(vN);
          float land = fbm(n * 2.6 + 1.3), det = fbm(n * 14.0);
          float isLand = smoothstep(0.52, 0.56, land);
          vec3 ocean = mix(vec3(0.02, 0.08, 0.22), vec3(0.04, 0.18, 0.35), det);
          float lat = abs(n.y);
          vec3 ground = mix(vec3(0.18, 0.3, 0.12), vec3(0.45, 0.38, 0.22), smoothstep(0.55, 0.75, land + det * 0.2));
          ground = mix(ground, vec3(0.9), smoothstep(0.78, 0.9, lat));
          vec3 col = mix(ocean, ground, isLand);
          float cl = smoothstep(0.55, 0.75, fbm(n * 5.0 + vec3(t * 0.01, 0.0, 0.0)));
          float day = dot(n, sun);
          float lit = smoothstep(-0.15, 0.35, day);
          col = mix(col, vec3(1.0), cl * 0.85) * (0.05 + 1.1 * lit);
          // miasta nocą
          float city = isLand * (1.0 - cl) * smoothstep(0.62, 0.9, fbm(n * 40.0)) * (1.0 - smoothstep(-0.25, 0.05, day));
          col += vec3(1.0, 0.7, 0.35) * city * 1.4;
          // odblask słońca na oceanie
          vec3 v = normalize(cameraPosition - vW), hv = normalize(sun + v);
          col += vec3(1.0, 0.9, 0.7) * pow(max(dot(n, hv), 0.0), 60.0) * (1.0 - isLand) * lit * 0.6;
          // brzeg tarczy: atmosfera
          float rim = 1.0 - max(dot(n, v), 0.0);
          col += vec3(0.3, 0.55, 1.0) * pow(rim, 3.0) * (0.15 + lit);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    this.planet.renderOrder = -98; this.planet.frustumCulled = false; this.group.add(this.planet);
    // poświata atmosfery
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(6950, 64, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { sun: { value: this.sunDir } },
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 v = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), v)), 4.0) ; float lit = smoothstep(-0.4, 0.4, dot(normalize(vN), sun));
          gl_FragColor = vec4(vec3(0.3, 0.6, 1.0) * f * (0.2 + 1.3 * lit), 1.0); }`,
    }));
    this.atmo.renderOrder = -97; this.atmo.frustumCulled = false; this.group.add(this.atmo);
  }
  update(cam, dt) {
    this.group.position.copy(cam);
    this.planet.position.copy(this.planetDir).multiplyScalar(8300);
    this.atmo.position.copy(this.planet.position);
    this.sun.position.copy(this.sunDir).multiplyScalar(8500);
    this.sun.lookAt(cam);
    this.planet.rotation.y += dt * 0.004;
    this.planet.material.uniforms.t.value += dt;
  }
}
