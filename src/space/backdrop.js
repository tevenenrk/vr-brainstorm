import { uszum } from '../reaper/szum.js';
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
      side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { m: { value: null } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform samplerCube m; varying vec3 vP; void main(){ vec3 c = textureCube(m, vP).rgb; gl_FragColor = vec4(c * c, 1.0); }',
    }));
    this.nebula.renderOrder = -101; this.nebula.frustumCulled = false; this.group.add(this.nebula);
    // słońce
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,250,1)'); g.addColorStop(0.08, 'rgba(255,245,220,1)'); g.addColorStop(0.2, 'rgba(255,210,150,0.4)'); g.addColorStop(1, 'rgba(255,160,80,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    this.sun.scale.setScalar(1500); this.sun.renderOrder = -99; this.group.add(this.sun);
    // planeta: mapa widocznej części wypieczona raz przy wczytaniu (wysokość, ląd, miasta), chmury ze wspólnej tekstury szumu
    this.planetDir = new THREE.Vector3(0.2, -0.85, -0.35).normalize();
    this.osP = this.planetDir.clone().negate(); this.osT = new THREE.Vector3(1, 0, 0).addScaledVector(this.osP, -this.osP.x).normalize(); this.osB = new THREE.Vector3().crossVectors(this.osP, this.osT);
    this.uP = uszum({ mapa: { value: null }, sun: { value: this.sunDir }, t: { value: 0 }, oT: { value: this.osT }, oB: { value: this.osB } });
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(6600, 128, 80), new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, uniforms: this.uP,
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `uniform sampler2D mapa, szum; uniform vec3 sun, oT, oB; uniform float t; varying vec3 vN; varying vec3 vW;
        float chm(vec2 p){ vec2 w = vec2(texture2D(szum, p * 1.1).r, texture2D(szum, p * 1.1 + 0.4).b) - 0.5; vec2 q = p * 2.3 + w * 0.16 + t * vec2(0.0012, 0.0005); float a = texture2D(szum, q).r * 0.5 + texture2D(szum, q * 3.1 + w * 0.06).b * 0.28 + texture2D(szum, q * 9.7).r * 0.14 + texture2D(szum, q * 27.0).b * 0.08; return a + (texture2D(szum, p * 0.9 + 0.2).r - 0.5) * 0.62; }
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW); vec2 p = vec2(dot(n, oT), dot(n, oB)); vec4 m = texture2D(mapa, p / 1.3 + 0.5);
          float mo = 1.0 - smoothstep(0.02, 0.09, m.a), z = texture2D(szum, p * 23.0).r, ca = chm(p); vec2 st = vec2(dot(sun, oT), dot(sun, oB)); float cl = smoothstep(0.52, 0.72, ca), cien = smoothstep(0.52, 0.76, chm(p + st * 0.012)), gl = clamp(0.8 + (ca - chm(p + st * 0.006)) * 3.0, 0.55, 1.15);
          float day = dot(n, sun), lit = smoothstep(-0.12, 0.4, day); vec3 col = m.rgb * (0.82 + 0.36 * z) * (1.0 - 0.5 * cien);
          vec3 hv = normalize(sun + v); col += vec3(1.0, 0.86, 0.62) * (pow(max(dot(n, hv), 0.0), 90.0) * 0.8 + pow(max(dot(n, hv), 0.0), 14.0) * 0.12) * mo * (0.75 + 0.5 * z) * (1.0 - cien * 0.6);
          col = mix(col, mix(vec3(0.62, 0.7, 0.82), vec3(1.0, 0.98, 0.95), gl) * gl, cl * 0.93); vec3 zach = mix(vec3(1.0, 0.45, 0.2), vec3(1.0), smoothstep(0.0, 0.32, day)); col *= 0.03 + 1.12 * lit * zach;
          float miasto = smoothstep(0.55, 1.0, m.a) * (1.0 - cl * 0.85) * (1.0 - smoothstep(-0.2, 0.06, day)); col += vec3(1.0, 0.66, 0.3) * miasto * (0.4 + 1.6 * step(0.5, texture2D(szum, p * 61.0).a));
          float rim = 1.0 - max(dot(n, v), 0.0); col = mix(col, vec3(0.32, 0.56, 0.98) * (0.05 + 1.05 * lit), clamp(pow(rim, 2.6) * 0.95 + 0.05, 0.0, 0.92)); gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    this.planet.renderOrder = -98; this.planet.frustumCulled = false; this.group.add(this.planet);
    // poświata atmosfery
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(6950, 64, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { sun: { value: this.sunDir } },
      vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 v = normalize(cameraPosition - vW); float nv = abs(dot(normalize(vN), v)), f = pow(clamp(nv / 0.314, 0.0, 1.0), 2.6) * (1.0 - smoothstep(0.314, 0.35, nv)) * 0.62; float lit = smoothstep(-0.4, 0.4, dot(normalize(vN), sun));
          gl_FragColor = vec4(vec3(0.3, 0.6, 1.0) * f * (0.2 + 1.3 * lit), 1.0); }`,
    }));
    this.atmo.renderOrder = -97; this.atmo.frustumCulled = false; this.group.add(this.atmo);
  }
  // jednorazowe wypieczenie tła na karcie graficznej: potem każdy piksel nieba to jeden odczyt zamiast setek obliczeń
  wypal(renderer) {
    const kam = new THREE.Camera(), sc = new THREE.Scene(), kw = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); kw.frustumCulled = false; sc.add(kw); const V = 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', stary = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false;
    const kost = this.kostka = new THREE.WebGLCubeRenderTarget(768, { depthBuffer: false }), mN = kw.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { f: { value: 0 } }, vertexShader: V, fragmentShader: NOISE + `uniform float f; varying vec2 vU; void main(){ float s = vU.x, t = vU.y; vec3 d = normalize(f < 0.5 ? vec3(1.0, -t, -s) : f < 1.5 ? vec3(-1.0, -t, s) : f < 2.5 ? vec3(s, 1.0, t) : f < 3.5 ? vec3(s, -1.0, -t) : f < 4.5 ? vec3(s, -t, 1.0) : vec3(-s, -t, -1.0));
      vec3 w = vec3(fbm(d * 2.3 + 7.0), fbm(d * 2.3 + 19.0), fbm(d * 2.3 + 31.0)) - 0.5; float a = fbm(d * 3.0 + w * 1.7), b = fbm(d * 6.0 + 4.0 + w), pas = d.y - 0.3 * d.x + w.x * 0.35, m = smoothstep(0.38, 0.78, a) * exp(-pas * pas * 5.0), py = smoothstep(0.46, 0.66, fbm(d * 5.0 + w * 2.6 + 11.0)) * exp(-pas * pas * 26.0);
      vec3 c = mix(vec3(0.3, 0.08, 0.34), vec3(0.05, 0.24, 0.46), smoothstep(0.35, 0.62, b)) * m * 0.62 + vec3(0.5, 0.3, 0.2) * pow(m, 3.0) * smoothstep(0.45, 0.7, a) * 0.6 + vec3(0.16, 0.15, 0.19) * exp(-pas * pas * 13.0) * (0.35 + b * 0.8); c *= 1.0 - 0.78 * py; float g = h3(floor(d * 420.0)); c += vec3(0.9, 0.95, 1.0) * step(0.9984 - 0.004 * exp(-pas * pas * 13.0), g) * 0.16; gl_FragColor = vec4(sqrt(c), 1.0); }` });
    for (let k = 0; k < 6; k++) { mN.uniforms.f.value = k; renderer.setRenderTarget(kost, k); renderer.render(sc, kam); } this.nebula.material.uniforms.m.value = kost.texture;
    const cel = this.mapaP = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), mP = kw.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { oP: { value: this.osP }, oT: { value: this.osT }, oB: { value: this.osB }, sun: { value: this.sunDir } }, vertexShader: V, fragmentShader: NOISE + `uniform vec3 oP, oT, oB, sun; varying vec2 vU;
      float wys(vec3 n){ vec3 w = vec3(n3(n * 5.0), n3(n * 5.0 + 9.0), n3(n * 5.0 + 17.0)) - 0.5; return fbm(n * 3.4 + 1.3 + w * 0.35) + (fbm(n * 19.0) - 0.5) * 0.13; }
      void main(){ vec2 p = vU * 0.65; vec3 n = normalize(oP * sqrt(max(0.0, 1.0 - dot(p, p))) + oT * p.x + oB * p.y); float h = wys(n), h2 = wys(n + sun * 0.004), det = fbm(n * 34.0), lad = smoothstep(0.497, 0.503, h), g = clamp((h - 0.5) / 0.22, 0.0, 1.0), plyt = smoothstep(0.42, 0.5, h);
        vec3 oc = mix(vec3(0.008, 0.035, 0.11), vec3(0.03, 0.2, 0.27), plyt * plyt), z = mix(vec3(0.07, 0.15, 0.04), vec3(0.3, 0.25, 0.12), smoothstep(0.4, 0.62, fbm(n * 6.0 + 3.0))); z = mix(z, vec3(0.5, 0.4, 0.24), smoothstep(0.55, 0.68, fbm(n * 4.0 + 21.0))); z = mix(z, vec3(0.3, 0.25, 0.2), smoothstep(0.4, 0.66, g + (det - 0.5) * 0.3)); z = mix(z, vec3(0.9, 0.93, 0.97), smoothstep(0.68, 0.84, g + (det - 0.5) * 0.35));
        z *= clamp(1.0 + (h - h2) * 26.0, 0.45, 1.6) * (0.75 + det * 0.5); float mi = smoothstep(0.52, 0.72, fbm(n * 70.0)) * smoothstep(0.5, 0.64, fbm(n * 9.0 + 5.0)) * (1.0 - smoothstep(0.4, 0.7, g)); gl_FragColor = vec4(mix(oc * (0.85 + det * 0.3), z, lad), mix(0.0, 0.3 + 0.7 * mi, lad)); }` });
    cel.texture.minFilter = THREE.LinearMipmapLinearFilter; renderer.setRenderTarget(cel); renderer.render(sc, kam); this.uP.mapa.value = cel.texture; renderer.setRenderTarget(stary); renderer.xr.enabled = xr; mN.dispose(); mP.dispose(); kw.geometry.dispose();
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
