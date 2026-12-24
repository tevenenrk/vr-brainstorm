import * as THREE from 'three';
import { uszum, ZAR, ADD, PRZED, Czastki } from './szum.js';

// Płonące drzwi: ściana dookoła pęka i się osmala, drzwi zajmują się ogniem, a płomień przepala je na wylot w portal (maska stencil).
// pole wypalania: 0 w środku drzwi, ~1,3 w narożnikach, z poszarpaną krawędzią
const FIELD = `
  float burnField(vec2 uv, vec2 size, float t){
    vec2 p = (uv - 0.5) * size;
    return length(p / (size * 0.55)) * 0.8 + texture2D(szum, uv * size * 0.32 + vec2(0.0, -t * 0.012)).r * 0.42 - 0.13 + (texture2D(szum, uv * size * 0.9).a - 0.5) * 0.1;
  }`;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const GLOWA = `uniform sampler2D szum; uniform float k, fire, time; uniform vec2 size; varying vec2 vUv; ${ZAR} ${FIELD}`;
export const K_FULL = 1.38;

export class FirePortal {
  constructor() {
    this.group = new THREE.Group();
    this.k = 0; this.fire = 0; this.time = 0; this.pek = 0;
    this.uni = uszum({ k: { value: 0 }, fire: { value: 0 }, time: { value: 0 }, size: { value: new THREE.Vector2(1, 2) }, pek: { value: 0 }, plansza: { value: new THREE.Vector2(3, 3) } });
    this.maskMat = new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: VS, colorWrite: false, depthWrite: false, side: THREE.DoubleSide,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
      fragmentShader: `${GLOWA} void main(){ if (burnField(vUv, size, time) > k) discard; gl_FragColor = vec4(0.0); }`,
    });
    // żarzący się brzeg dziury
    this.rimMat = new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: VS, ...ADD, side: THREE.DoubleSide,
      fragmentShader: `${GLOWA}
        void main(){
          float f = burnField(vUv, size, time), kon = 1.0 - smoothstep(${(K_FULL - 0.06).toFixed(2)}, ${K_FULL.toFixed(2)}, k), d = f - k;
          float e = (1.0 - smoothstep(0.0, 0.05, abs(d))) * step(0.005, k) * kon, zarz = exp(-max(d, 0.0) * 6.0) * step(0.0, d) * step(0.005, k) * kon;
          float n = texture2D(szum, vUv * size * 1.7 + vec2(0.0, -time * 0.05)).a, g = texture2D(szum, vUv * size * 0.7).g;
          vec3 c = zar(e * (0.75 + 0.5 * n)) * 1.7 + zar(zarz * (0.35 + 0.6 * (1.0 - smoothstep(0.0, 0.16, g)))) * 0.9;
          gl_FragColor = vec4(c * min(1.0, fire + 0.2), 0.0);
        }`,
    });
    // osmalona ściana z żarzącymi się pęknięciami, poświata i języki ognia wokół ramy
    this.frameMat = new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', ...PRZED, side: THREE.DoubleSide,
      fragmentShader: `uniform sampler2D szum; uniform float fire, time, pek; uniform vec2 size, plansza; varying vec3 vP; ${ZAR}
        void main(){
          vec2 q = vec2(vP.x, vP.y - size.y * 0.5), d2 = abs(q) - size * 0.5; float sd = length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0), zew = step(0.0, sd);
          float brz = min(1.0, 4.0 * min(plansza.x * 0.5 - abs(vP.x), plansza.y - vP.y)), wolno = texture2D(szum, vP.xy * 0.21).b;
          float zas = pek * (0.32 + 0.75 * wolno), w = clamp(1.0 - sd / max(0.02, zas), 0.0, 1.0);
          float kom = texture2D(szum, vP.xy * 0.36 + 0.2).g, szer = 0.03 + 0.10 * w, pk = (1.0 - smoothstep(0.0, szer, kom)) * smoothstep(0.0, 0.35, w), puls = 0.65 + 0.35 * sin(time * 2.3 + wolno * 14.0 - sd * 9.0);
          float osm = zew * pek * smoothstep(0.0, 0.9, w * (0.55 + 0.8 * texture2D(szum, vP.xy * 0.8).r)) * 0.86;
          vec2 r = vec2(vP.x * 0.9, vP.y * 0.42 - time * 0.55); float n = texture2D(szum, r * 0.6).r, n2 = texture2D(szum, r * 1.5 + n * 0.12).b;
          float gora = max(0.0, vP.y - size.y * 0.35) / size.y, zas2 = 0.05 + 0.34 * n * n2 * (0.55 + 1.5 * gora);
          float jez = smoothstep(1.0, 0.0, abs(sd) / zas2) * (0.35 + 1.1 * n2), rdz = exp(-abs(sd) / 0.014);
          vec3 c = zar(jez * jez * 0.78) * fire * 0.85 + vec3(1.0, 0.75, 0.4) * rdz * 0.8 * fire + zar(pk * puls * (0.45 + 0.5 * w)) * zew * pek * 1.1 + vec3(0.9, 0.2, 0.03) * exp(-max(sd, 0.0) * 3.4) * 0.22 * fire;
          gl_FragColor = vec4(c * brz, osm * brz);
        }`,
    });
    // płomienie na całej powierzchni drzwi (w wypalonym otworze zostaje cienka ognista zasłona)
    this.sheetMat = new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: VS, ...ADD, side: THREE.DoubleSide,
      fragmentShader: `${GLOWA}
        void main(){
          vec2 p = vUv * size; vec2 w = vec2(texture2D(szum, vec2(p.x * 0.35, p.y * 0.2 - time * 0.22)).b - 0.5, 0.0);
          float n = texture2D(szum, vec2(p.x * 0.55, p.y * 0.19 - time * 0.42) + w * 0.35).r, m = texture2D(szum, vec2(p.x * 1.25 + 0.4, p.y * 0.42 - time * 0.8) + w * 0.6).b, dr = texture2D(szum, vec2(p.x * 2.1, p.y * 0.8 - time * 1.3)).a;
          float wys = vUv.y, f = n * 0.75 + m * 0.5 + dr * 0.14 - 0.36 - wys * 0.32 + 0.22 * smoothstep(0.35, 0.0, abs(vUv.x - 0.5) > 0.42 ? 0.0 : 0.4);
          f = smoothstep(0.02, 0.72, f + 0.25 * (fire - 0.6)); float hole = 1.0 - smoothstep(-0.12, 0.1, burnField(vUv, size, time) - k);
          float a = mix(1.0, 0.42 * smoothstep(0.75, 0.0, wys) + 0.10, hole);
          gl_FragColor = vec4(zar(f * mix(1.0, 0.72, hole)) * f * a * fire * 1.35, 0.0);
        }`,
    });
    this.cz = new Czastki(520, 23); this.points = this.cz.points;
    // światło z drzwi: ogólna łuna i reflektor rzucający cienie w głąb pokoju
    this.light = new THREE.PointLight(0xff6a20, 0, 6, 1.4);
    this.snop = new THREE.SpotLight(0xff7a30, 0, 11, 1.12, 0.75, 1.1); this.snop.castShadow = true; this.snop.shadow.mapSize.set(1024, 1024); this.snop.shadow.camera.near = 0.35; this.snop.shadow.bias = -0.002; this.snop.shadow.normalBias = 0.02; this.snop.shadow.radius = 5;
    this.acc = 0; this.mig = 1;
  }

  build(door) {
    const { w, h } = door;
    for (const c of [...this.group.children]) { this.group.remove(c); if (c !== this.points && c.geometry) c.geometry.dispose(); }
    this.w = w; this.h = h;
    this.uni.size.value.set(w, h);
    this.mask = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0.03), this.maskMat);
    this.mask.renderOrder = -3;
    this.rim = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0.035), this.rimMat);
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0.038), this.sheetMat);
    this.sheet.renderOrder = 19;
    this.rim.renderOrder = 20;
    const W = w + 2, H = h + 0.95; this.uni.plansza.value.set(W, H);
    this.frame = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0.042), this.frameMat);
    this.frame.renderOrder = 18;
    this.light.position.set(0, h * 0.6, 0.55); this.snop.position.set(0, h * 0.42, -1.5); this.snop.target.position.set(0, h * 0.36, 3);
    this.group.add(this.mask, this.sheet, this.rim, this.frame, this.points, this.light, this.snop, this.snop.target);
    this.cz.czysc(); this.pek = 0;
    this.set(0, 0);
  }
  set(k, fire) { this.k = k; this.fire = fire; this.uni.k.value = k > 0 ? k : -1; this.uni.fire.value = fire; }

  spawn(n) {
    const { w, h } = this, R = Math.random;
    while (n-- > 0) {
      const per = 2 * h + w; let r = R() * per, x, y; if (R() < 0.42) { x = (R() - 0.5) * w; y = R() * R() * h; } else if (r < h) { x = -w / 2; y = r; } else if (r < 2 * h) { x = w / 2; y = r - h; } else { x = -w / 2 + (r - 2 * h); y = h; }
      const q = R(); if (q < 0.1) this.cz.dodaj({ x, y, z: 0.06, vx: (R() - 0.5) * 0.7, vy: 0.4 + R() * 0.9, vz: 0.1 + R() * 0.6, life: 1.2 + R() * 1.8, s: 0.014 + R() * 0.014, typ: 1, r: 1.6, g: 0.75, b: 0.22, unos: 0.05, miota: 2.4 });
      else if (q < 0.17) this.cz.dodaj({ x: (R() - 0.5) * w, y: h * (0.85 + R() * 0.2), z: 0.05, vx: (R() - 0.5) * 0.2, vy: 0.45 + R() * 0.3, vz: 0.12 + R() * 0.25, life: 1.6 + R() * 1.2, s: 0.3, typ: 2, r: 0.035, g: 0.03, b: 0.03, a: 0.34, unos: 0.05, opor: 0.5, wzrost: 2 });
      else this.cz.dodaj({ x: x + (R() - 0.5) * 0.06, y: Math.max(0.0, y - 0.1), z: 0.05 + R() * 0.05, vx: (R() - 0.5) * 0.1, vy: 0.3 + R() * 0.45, vz: R() * 0.07, life: 0.4 + R() * 0.5, s: 0.18 + R() * 0.24, typ: 0, unos: 1.1 });
    }
  }

  update(dt, scale) {
    this.time += dt;
    this.uni.time.value = this.time % 200;
    const f = this.fire;
    this.pek += ((f > 0.02 ? 1 : 0) - this.pek) * Math.min(1, dt * (f > 0.02 ? 0.42 : 0.35)); if (this.pek < 0.004 && f <= 0) this.pek = 0; this.uni.pek.value = this.pek;
    if (f > 0.01) { this.acc += dt * 190 * f; const n = Math.floor(this.acc); this.acc -= n; this.spawn(Math.min(n, 30)); }
    this.mig += (0.72 + Math.random() * 0.56 - this.mig) * Math.min(1, dt * 13);
    this.light.intensity = 1.5 * f * this.mig; this.snop.intensity = 26 * f * this.mig; this.snop.shadow.autoUpdate = f > 0.02;
    this.cz.update(dt, scale);
    // światła zostają w scenie na stałe (zmiana ich liczby wymaga przebudowy materiałów i przycina obraz)
    const v = f > 0.001 || this.k > 0.001 || this.pek > 0.001; for (const m of [this.mask, this.rim, this.sheet, this.frame]) if (m) m.visible = v;
  }
}
