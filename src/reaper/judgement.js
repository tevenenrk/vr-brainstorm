import * as THREE from 'three';
import { CanvasPanel } from '../hud.js';
import { uszum, ADD, PRZED, ZAR, Czastki } from './szum.js';
import { kolumna, skrzydlo, czaszka, kolec, lancuch, ogniwo, skalaMat, obloki, golebie, sklejG, czyste, lathe, w, M4, fb3 } from './rzezba.js';
import { odbicia } from './kosa.js';

// Miejsce sądu: lewa połowa — brama do nieba, prawa — brama do piekła, przed graczem waga.
// Lewy spust dokłada na lewą szalę, prawy na prawą. Przeważenie → błysk → chmury albo piekło.
const STEP = 0.05, TIP = 0.55;     // przechył na jedno kliknięcie, przechył rozstrzygający (rad)
const RAMIE = 0.46, SZALA = 0.44, MAXK = 40;
const rnd = (a, b) => a + Math.random() * (b - a);
const SUN = new THREE.Vector3(-0.45, 0.35, -0.8).normalize();
const VP = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

function glowTex(stops) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
const blask = (stops, x, y, z, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(stops), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); m.position.set(x, y, z); m.scale.set(s, s, 1); return m; };

export class Judgement {
  constructor(scene, camera, renderer) {
    this.camera = camera;
    this.root = new THREE.Group(); this.root.visible = false;
    scene.add(this.root);
    this.uni = uszum({ mode: { value: 0 }, time: { value: 0 } });
    this.time = 0;
    const env = odbicia(renderer, (c, W, H) => { const l = c.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#9cc0f4'); l.addColorStop(0.47, '#fff1d2'); l.addColorStop(0.53, '#c9c3b4'); l.addColorStop(1, '#6a6458'); c.fillStyle = l; c.fillRect(0, 0, W, H); const r = c.createLinearGradient(W * 0.42, 0, W * 0.6, 0); r.addColorStop(0, 'rgba(40,6,2,0)'); r.addColorStop(1, 'rgba(40,6,2,1)'); c.fillStyle = r; c.fillRect(0, 0, W, H); const z = c.createLinearGradient(0, H * 0.4, 0, H); z.addColorStop(0, 'rgba(255,90,20,0)'); z.addColorStop(0.25, 'rgba(255,100,20,0.9)'); z.addColorStop(1, 'rgba(120,24,4,1)'); c.save(); c.beginPath(); c.rect(W * 0.55, 0, W, H); c.clip(); c.fillStyle = z; c.fillRect(W * 0.55, 0, W, H); c.restore(); for (const [x, y] of [[40, 26], [96, 40]]) { const g = c.createRadialGradient(x, y, 0, x, y, 20); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf0b850, metalness: 0.95, roughness: 0.27, envMap: env, envMapIntensity: 0.95 });
    const marble = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.5, side: THREE.DoubleSide, envMap: env, envMapIntensity: 0.32 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3230, metalness: 0.85, roughness: 0.5, envMap: env, envMapIntensity: 0.8 });
    // marmurowe żyły
    marble.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uszum()); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMp, vMn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMp = position; vMn = normal;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D szum; varying vec3 vMp, vMn;').replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 q = abs(vMn.y) > 0.6 ? vMp.xz : vec2(vMp.x + vMp.z, vMp.y); float a = texture2D(szum, q * 0.21).r, z = 1.0 - smoothstep(0.0, 0.055, abs(a - 0.5)), b = 1.0 - smoothstep(0.0, 0.03, abs(texture2D(szum, q * 0.55 + 0.3).b - 0.5)); diffuseColor.rgb *= 1.0 - 0.20 * z - 0.12 * b; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.72, 0.48), z * b * 0.3); }'); };
    this.mats = { gold, marble, iron, skala: skalaMat(this.uni.time) };
    this.buildSky();
    // światła: stała liczba w każdej scenie (zmiana liczby świateł przebudowuje materiały i przycina obraz)
    this.hemi = new THREE.HemisphereLight(0xfff6e8, 0x3a1810, 0.9);
    this.lightL = new THREE.DirectionalLight(0xfff2d8, 2.3); this.lightL.position.set(-6, 7, 3);
    this.lightR = new THREE.DirectionalLight(0xff5a20, 0.8); this.lightR.position.set(6, 3, 2);
    this.p1 = new THREE.PointLight(0xfff0d0, 6, 12, 1.5); this.p2 = new THREE.PointLight(0xff6424, 6, 14, 1.4);
    this.root.add(this.hemi, this.lightL, this.lightR, this.lightL.target, this.lightR.target, this.p1, this.p2);

    this.judge = new THREE.Group(); this.root.add(this.judge);
    this.buildHeavenGate(); this.buildHellGate(); this.buildScale();
    this.heaven = new THREE.Group(); this.hell = new THREE.Group();
    this.root.add(this.heaven, this.hell);
    this.buildHeaven(); this.buildHell();
    // podpowiedź nad wagą i napis po wszystkim
    this.tip = new CanvasPanel(720, 120, 0.6);
    { const c = this.tip.ctx; c.clearRect(0, 0, 720, 120); c.font = 'bold 44px Georgia, serif'; c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = 'rgba(70,44,8,0.85)'; c.textAlign = 'left'; c.strokeText('◄ NIEBO', 20, 76); c.fillStyle = '#fff4d0'; c.fillText('◄ NIEBO', 20, 76); c.textAlign = 'right'; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.strokeText('PIEKŁO ►', 700, 76); c.fillStyle = '#ff7040'; c.fillText('PIEKŁO ►', 700, 76); this.tip.tex.needsUpdate = true; }
    this.tip.mesh.position.set(0, 1.66, -0.95);
    this.judge.add(this.tip.mesh);
    this.hint = new CanvasPanel(640, 110, 0.55);
    { const c = this.hint.ctx; c.clearRect(0, 0, 640, 110); c.textAlign = 'center'; c.font = '38px Georgia, serif'; c.fillStyle = '#ffffff'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 6; c.strokeText('Spust — jeszcze raz', 320, 66); c.fillText('Spust — jeszcze raz', 320, 66); this.hint.tex.needsUpdate = true; }
    this.hint.mesh.material.depthTest = false; this.hint.mesh.renderOrder = 10030; this.hint.mesh.visible = false;
    this.root.add(this.hint.mesh);
    // błysk (przy kamerze)
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    this.flash.renderOrder = 10020; this.flash.frustumCulled = false; this.flash.visible = false;
    camera.add(this.flash);
    this.mode = 'off'; this.root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = false; });
  }

  buildSky() {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, vertexShader: VP,
      fragmentShader: `uniform sampler2D szum; uniform float mode, time; varying vec3 vP;
        #define S(u) textureLod(szum, u, 0.0)
        float kat(vec3 d){ return atan(d.x, -d.z) / 6.28318 + 0.5; }
        // wały chmur na horyzoncie: x = zasłonięcie, y = jasność
        vec2 wal(vec3 d, float K, float h0, float am, float v){ float u = kat(d); vec2 q = vec2(u * K + time * v, d.y * K * 0.62); float h = h0 + am * S(vec2(q.x * 0.5, 0.17)).r + am * 0.30 * S(vec2(q.x * 2.0, 0.6)).b, g = S(q).r * 0.6 + S(q * 3.0).b * 0.4, a = smoothstep(0.0, 0.05, h + (g - 0.5) * 0.11 - d.y); return vec2(a, clamp(0.35 + (g - S(q + vec2(-0.03, 0.05)).r * 0.6 - S(q * 3.0 + vec2(-0.03, 0.05)).b * 0.4) * 2.6 + (d.y - h + am) / am * 0.75, 0.0, 1.0)); }
        vec3 heavenSky(vec3 d){
          float s = max(dot(d, ${`vec3(${SUN.toArray().map((x) => x.toFixed(4)).join(',')})`}), 0.0);
          vec3 c = mix(vec3(1.0, 0.86, 0.66), vec3(0.42, 0.66, 0.98), smoothstep(-0.02, 0.32, d.y)); c = mix(c, vec3(0.12, 0.32, 0.78), smoothstep(0.25, 0.95, d.y));
          vec2 q = d.xz / (d.y + 0.16); float ci = S(q * vec2(0.09, 0.22) + time * 0.0015).r * 0.65 + S(q * vec2(0.31, 0.55) - time * 0.002).b * 0.35; c = mix(c, vec3(1.0, 0.97, 0.94), smoothstep(0.48, 0.82, ci) * smoothstep(0.03, 0.3, d.y) * 0.75);
          c += vec3(1.0, 0.92, 0.72) * (pow(s, 900.0) * 6.0 + pow(s, 60.0) * 0.4 + pow(s, 7.0) * 0.16);
          vec3 sl = ${`vec3(${SUN.toArray().map((x) => x.toFixed(4)).join(',')})`}, u1 = normalize(cross(sl, vec3(0.0, 1.0, 0.0))), v1 = cross(u1, sl); vec2 pr = normalize(vec2(dot(d, u1), dot(d, v1)) + 1e-5); float ray = S(pr * 0.21 + time * 0.002).r * 0.6 + S(pr * 0.5 - time * 0.003).b * 0.4; c += vec3(1.0, 0.9, 0.7) * smoothstep(0.42, 0.8, ray) * pow(s, 3.5) * 0.38;
          vec2 a = wal(d, 4.0, 0.02, 0.26, 0.0006); c = mix(c, mix(vec3(0.62, 0.68, 0.87), vec3(1.0, 0.95, 0.87), a.y) * (0.96 + 0.1 * pow(s, 8.0)), a.x * 0.92);
          a = wal(d + vec3(0.0, 0.0, 0.0), 6.0, -0.02, 0.13, 0.0012); c = mix(c, mix(vec3(0.70, 0.75, 0.90), vec3(1.0, 0.97, 0.92), a.y) * (0.96 + 0.08 * pow(s, 8.0)), a.x);
          return min(c * 0.95, vec3(1.1));
        }
        vec3 hellSky(vec3 d){
          vec2 q = d.xz / (abs(d.y) + 0.22); float w0 = S(q * 0.10 + vec2(time * 0.004, 0.0)).r, n = S(q * 0.17 + w0 * 0.35 + vec2(-time * 0.006, time * 0.004)).r * 0.6 + S(q * 0.45 - w0 * 0.25 + vec2(time * 0.012, 0.0)).b * 0.4;
          vec3 c = mix(vec3(0.62, 0.10, 0.012), vec3(0.17, 0.018, 0.006), smoothstep(-0.05, 0.5, d.y)); c *= 0.45 + 2.3 * smoothstep(0.30, 0.74, n); c += vec3(1.0, 0.30, 0.04) * pow(smoothstep(0.58, 0.80, n), 2.0) * 0.35 * (1.0 - d.y);
          float bl = pow(max(0.0, sin(time * 0.9) * sin(time * 2.3 + 1.0)), 14.0) * step(0.2, fract(time * 7.0)); c += vec3(1.0, 0.42, 0.22) * bl * smoothstep(0.45, 0.75, n) * 0.9;
          float u = kat(d), K = 5.0, gr = 0.015 + 0.17 * pow(S(vec2(u * K, 0.33)).r, 1.6) + 0.045 * S(vec2(u * K * 3.0, 0.71)).b + 0.012 * S(vec2(u * K * 9.0, 0.2)).a, gl = 0.17 * max(0.0, 1.0 - abs(u - 0.66) * 24.0) + 0.12 * max(0.0, 1.0 - abs(u - 0.18) * 30.0), h = max(gr, gl + 0.01 * S(vec2(u * 60.0, d.y * 9.0)).r);
          float kom = smoothstep(0.016, 0.0, abs(u - 0.66 + 0.05 * (S(vec2(d.y * 2.0 - time * 0.02, 0.5)).r - 0.5) * smoothstep(0.17, 0.5, d.y)) - smoothstep(0.15, 0.6, d.y) * 0.06) * smoothstep(0.15, 0.18, d.y) * smoothstep(0.62, 0.2, d.y); c = mix(c, vec3(0.16, 0.05, 0.035) * (0.3 + S(vec2(u * 9.0, d.y * 3.0 - time * 0.03)).r) + vec3(1.0, 0.32, 0.05) * exp(-(d.y - 0.16) * 22.0), kom * 0.85);
          if (d.y < h) { float k = clamp((h - d.y) / 0.16, 0.0, 1.0), z = S(vec2(u * K * 2.0, d.y * 1.6)).g, st = smoothstep(0.045, 0.0, z) * smoothstep(0.0, 0.25, k); vec3 g = vec3(0.045, 0.012, 0.008) + vec3(0.30, 0.05, 0.008) * k; g += vec3(1.0, 0.34, 0.05) * st * 0.9; float str = smoothstep(0.0024, 0.0, abs(u - 0.66 - 0.006 * sin(d.y * 60.0)) - 0.001 * k); g += vec3(1.0, 0.45, 0.08) * str * step(0.0, d.y); c = g; }
          return c;
        }
        void main(){
          vec3 d = normalize(vP), c;
          if (mode < 0.5) { float x = d.x + (S(vec2(d.y * 0.7 + time * 0.01, 0.3)).r - 0.5) * 0.42 * smoothstep(0.0, 0.35, d.y) + (S(vec2(d.y * 2.3 - time * 0.02, 0.8)).b - 0.5) * 0.12 * smoothstep(0.0, 0.2, d.y), k = smoothstep(-0.05, 0.05, x); c = k <= 0.0 ? heavenSky(d) : k >= 1.0 ? hellSky(d) : mix(heavenSky(d), hellSky(d), k); c += vec3(1.0, 0.45, 0.10) * exp(-abs(x + 0.01) * 26.0) * 0.55; }
          else if (mode < 1.5) c = heavenSky(d); else c = hellSky(d);
          gl_FragColor = vec4(c, 1.0);
        }` }));
    this.dome.renderOrder = -50; this.dome.frustumCulled = false;
    // podłoże: chmury z lewej, zastygająca lawa z prawej
    this.floor = new THREE.Mesh(new THREE.RingGeometry(0.01, 79, 64, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.uni, vertexShader: VP,
      fragmentShader: `uniform sampler2D szum; uniform float mode, time; varying vec3 vP; ${ZAR}
        float gch(vec2 p){ return texture2D(szum, p * 0.045 + time * 0.0016).r * 0.55 + texture2D(szum, p * 0.14 - time * 0.003).b * 0.32 + texture2D(szum, p * 0.42 + time * 0.004).r * 0.13; }
        vec3 clouds(vec2 p, float dist){ float n = gch(p), m = gch(p + vec2(-0.55, -0.75)); float sw = clamp(0.55 + (n - m) * 3.4 + (n - 0.5) * 0.9, 0.0, 1.0); return mix(vec3(0.68, 0.74, 0.90), vec3(1.0, 0.97, 0.92), sw); }
        vec3 lava(vec2 p){
          float w1 = texture2D(szum, p * 0.05 + vec2(0.0, time * 0.004)).r; vec2 q = p + (w1 - 0.5) * 3.0 + vec2(time * 0.03, 0.0);
          float a = texture2D(szum, q * 0.075).g, b = texture2D(szum, q * 0.21 + 0.4).g, zi = texture2D(szum, p * 0.5).a, gr = texture2D(szum, q * 0.16).r - texture2D(szum, q * 0.16 + vec2(0.02, 0.03)).r;
          float cie = smoothstep(0.35, 0.72, texture2D(szum, p * 0.03 + vec2(time * 0.003, 0.0)).b), sz = 0.03 + 0.20 * cie, z = 1.0 - smoothstep(0.0, sz, a), y = (1.0 - smoothstep(0.0, 0.05 + 0.05 * cie, b)) * (0.35 + 0.5 * cie); float pu = 0.78 + 0.22 * sin(time * 1.5 + w1 * 18.0);
          vec3 rock = vec3(0.075, 0.05, 0.045) * (0.35 + 1.0 * zi) * (1.0 + gr * 5.0) + vec3(0.22, 0.03, 0.005) * exp(-a * 7.0) * (0.4 + cie);
          return rock * (1.0 - z) + zar(clamp(max(z * (0.62 + 0.42 * cie) , y * 0.62), 0.0, 1.0) * pu) * max(z, y) * 1.15;
        }
        void main(){
          vec2 p = vP.xz; vec3 c; float dist = length(p), bl = smoothstep(26.0, 6.0, dist), x = vP.x + ((texture2D(szum, p * 0.10 + time * 0.004).r - 0.5) * 3.4 + (texture2D(szum, p * 0.33).b - 0.5) * 1.1) * bl * smoothstep(0.6, 2.4, dist), sr = 0.18 + dist * 0.045; float hm = mode < 0.5 ? smoothstep(-sr, sr, x) : mode - 1.0;
          vec3 he = vec3(1.0, 0.93, 0.84), pi = vec3(0.30, 0.045, 0.006); float f = smoothstep(22.0, 76.0, dist);
          vec3 A = hm < 1.0 ? mix(clouds(p, dist), he, f) : vec3(0.0), B = hm > 0.0 ? mix(lava(p), pi, f) : vec3(0.0); c = mix(A, B, hm);
          if (mode < 0.5) c += vec3(1.0, 0.42, 0.08) * exp(-abs(x + 0.05) / (sr * 0.55)) * (0.35 + 0.5 * texture2D(szum, p * 0.5 - time * 0.06).r) * step(0.0, 1.0);
          gl_FragColor = vec4(c, 1.0);
        }` }));
    this.floor.renderOrder = -40;
    // krąg sądu pod stopami: pół marmur, pół obsydian, złote ornamenty
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; { const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.translate(512, 512); c.strokeStyle = c.fillStyle = '#fff'; for (const [r, l] of [[500, 14], [472, 3], [388, 5], [376, 2], [210, 4], [122, 3]]) { c.lineWidth = l; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } for (let i = 0; i < 24; i++) { c.save(); c.rotate((i / 24) * Math.PI * 2); c.lineWidth = 4; c.beginPath(); c.moveTo(0, -215); c.quadraticCurveTo(34, -290, 0, -374); c.quadraticCurveTo(-34, -290, 0, -215); c.stroke(); c.beginPath(); c.arc(0, -296, 6, 0, 7); c.fill(); c.translate(0, -430); c.lineWidth = 5; c.beginPath(); const k = (i * 7) % 6; if (k === 0) { c.moveTo(-14, 20); c.lineTo(0, -20); c.lineTo(14, 20); } else if (k === 1) { c.arc(0, 0, 15, 0.6, 5.6); } else if (k === 2) { c.moveTo(-14, -18); c.lineTo(14, 18); c.moveTo(14, -18); c.lineTo(-14, 18); } else if (k === 3) { c.moveTo(0, -20); c.lineTo(0, 20); c.moveTo(-13, -4); c.lineTo(13, -4); } else if (k === 4) { c.moveTo(-14, 0); c.lineTo(0, -20); c.lineTo(14, 0); c.lineTo(0, 20); c.closePath(); } else { c.arc(0, 8, 11, 0, 7); c.moveTo(0, -3); c.lineTo(0, -22); } c.stroke(); c.restore(); } for (let i = 0; i < 12; i++) { c.save(); c.rotate((i / 12) * Math.PI * 2); c.beginPath(); c.moveTo(0, -120); c.lineTo(17, -40); c.lineTo(0, -14); c.lineTo(-17, -40); c.closePath(); if (i % 2) c.stroke(); else c.fill(); c.restore(); } }
    const orn = new THREE.CanvasTexture(cv); orn.anisotropy = 8; const du = { ...this.uni, orn: { value: orn } };
    this.disk = new THREE.Mesh(sklejZUv(new THREE.CircleGeometry(1.4, 64).rotateX(-Math.PI / 2), new THREE.CylinderGeometry(1.4, 1.46, 0.09, 64, 1, true).translate(0, -0.045, 0)), new THREE.ShaderMaterial({
      uniforms: du, vertexShader: 'varying vec3 vP, vW; void main(){ vP = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D szum, orn; uniform float mode, time; varying vec3 vP, vW;
        void main(){
          vec2 q = vP.xz; float a = texture2D(szum, q * 0.33).r, z = 1.0 - smoothstep(0.0, 0.05, abs(a - 0.5)), g = texture2D(szum, q * 0.9).b, o = texture2D(orn, q / 2.8 + 0.5).r; vec3 V = normalize(cameraPosition - vW); float od = pow(1.0 - max(0.0, V.y), 3.0);
          vec3 j = vec3(0.93, 0.90, 0.85) * (0.86 + 0.16 * g) * (1.0 - 0.15 * z) + vec3(0.2, 0.24, 0.3) * od, c2 = vec3(0.030, 0.024, 0.028) * (0.7 + 0.9 * g) + vec3(0.9, 0.24, 0.04) * z * (0.35 + 0.25 * sin(time * 1.4 + a * 30.0)) + vec3(0.5, 0.13, 0.03) * od;
          float s = mode < 0.5 ? smoothstep(-0.012, 0.012, vP.x + (g - 0.5) * 0.05) : mode - 1.0; vec3 c = mix(j, c2, s); vec3 zl = mix(vec3(0.95, 0.72, 0.30) * (0.75 + 0.45 * g), vec3(1.0, 0.42, 0.10) * (0.8 + 0.3 * sin(time * 2.0 + a * 20.0)), s * 0.75) + od * 0.3; c = mix(c, zl, o * step(-0.004, vP.y)); if (vP.y < -0.004) c *= 0.55;
          if (mode < 0.5) c += vec3(1.0, 0.6, 0.2) * exp(-abs(vP.x + (g - 0.5) * 0.05) * 60.0) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }` })); this.disk.position.y = 0.03;
    this.root.add(this.dome, this.floor, this.disk);
  }

  buildHeavenGate() {
    const g = new THREE.Group(), { marble, gold } = this.mats, M = [], Z = [];
    for (let i = 0; i < 4; i++) { const r = 2.75 - i * 0.24; M.push(w(lathe([[0, 0], [r, 0], [r + 0.03, 0.02], [r + 0.03, 0.11], [r, 0.13], [0, 0.13]], 56), 0, i * 0.13, -0.3)); }
    for (const x of [-1.5, 1.5]) { for (const k of kolumna(4.35, 0.25)) M.push(w(k, x, 0.5, -0.3)); for (const k of kolumna(3.3, 0.17)) M.push(w(k, x * 1.42, 0.38, 0.05)); M.push(w(lathe([[0, 0], [0.17, 0], [0.09, 0.12], [0.2, 0.3], [0.16, 0.42], [0.21, 0.46], [0.0, 0.46]], 20), x * 1.42, 3.68, 0.05)); Z.push(w(new THREE.SphereGeometry(0.15, 16, 12), x * 1.42, 4.28, 0.05), w(new THREE.ConeGeometry(0.05, 0.22, 10), x * 1.42, 4.52, 0.05)); }
    // profilowany łuk z klińcami
    const pr = [[-0.24, 0.23], [-0.24, 0.1], [-0.2, 0.06], [-0.2, -0.06], [-0.24, -0.1], [-0.24, -0.23], [0.12, -0.23], [0.18, -0.28], [0.26, -0.28], [0.26, 0.28], [0.18, 0.28], [0.12, 0.23]], V = [], I = [], N = 44, P = pr.length; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; for (const [r, z] of [...pr, pr[0]]) V.push(Math.cos(a) * (1.5 + r), 4.85 + Math.sin(a) * (1.5 + r), -0.3 + z); } for (let i = 0; i < N; i++) for (let j = 0; j < P; j++) { const k = i * (P + 1) + j; I.push(k, k + 1, k + P + 1, k + 1, k + P + 2, k + P + 1); } let luk = new THREE.BufferGeometry(); luk.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); luk.setIndex(I); luk = luk.toNonIndexed(); luk.computeVertexNormals(); M.push(luk);
    for (let i = 1; i < 12; i++) { const a = (i / 12) * Math.PI; Z.push(w(new THREE.SphereGeometry(0.045, 10, 8), Math.cos(a) * 1.5, 4.85 + Math.sin(a) * 1.5, 0.0)); }
    M.push(w(new THREE.BoxGeometry(0.34, 0.66, 0.68), 0, 6.42, -0.3)); Z.push(w(lathe([[0, 0], [0.16, 0], [0.09, 0.09], [0.13, 0.2], [0.05, 0.3], [0, 0.3]], 16), 0, 6.74, -0.3), w(new THREE.SphereGeometry(0.17, 20, 14), 0, 7.18, -0.3)); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; Z.push(w(new THREE.ConeGeometry(0.022, k % 2 ? 0.26 : 0.42, 5).translate(0, 0.36 + (k % 2 ? 0 : 0.07), 0), 0, 7.18, -0.3, 0, 0, a)); }
    for (const s of [0, Math.PI]) for (const p of skrzydlo(1.25)) M.push(w(p, s ? -0.16 : 0.16, 6.55, s ? -0.36 : -0.24, s));
    const ma = new THREE.Mesh(sklejG(M), marble); g.add(ma);
    // złote skrzydła bramy: pręty, ślimacznice, groty
    for (const sgn of [-1, 1]) {
      const L = [], X = (k) => -sgn * k; for (const [y, h] of [[0.12, 0.07], [1.0, 0.05], [2.55, 0.05], [3.35, 0.07]]) L.push(w(new THREE.BoxGeometry(1.2, h, 0.06), X(0.6), y, 0)); for (const x of [0.02, 1.18]) L.push(w(new THREE.CylinderGeometry(0.036, 0.036, 3.7, 10), X(x), 1.85, 0));
      for (let k = 1; k < 8; k++) { const x = k * 0.148, h = 3.3 + 0.62 * Math.sin((k / 8) * Math.PI * 0.5 + (0.0)); L.push(w(new THREE.CylinderGeometry(0.016, 0.016, h, 7), X(x), h / 2 + 0.1, 0), w(new THREE.ConeGeometry(0.036, 0.17, 6), X(x), h + 0.18, 0), w(new THREE.SphereGeometry(0.03, 8, 6), X(x), h + 0.08, 0)); }
      const slim = (x, y, r, o) => { const p = []; for (let i = 0; i <= 30; i++) { const t = i / 30, a = o + t * 8.5, q = r * (1 - t * 0.82); p.push(new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, 0)); } L.push(w(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 36, 0.013, 5), x, y, 0.02)); }; for (let k = 0; k < 4; k++) { slim(X(0.17 + k * 0.29), 1.32, 0.135, k % 2 ? 0 : Math.PI); slim(X(0.17 + k * 0.29), 2.25, 0.135, k % 2 ? Math.PI : 0); slim(X(0.17 + k * 0.29), 0.56, 0.12, k % 2 ? 0 : Math.PI); }
      L.push(w(new THREE.TorusGeometry(0.2, 0.026, 8, 28), X(0.6), 1.78, 0.02)); for (let k = 0; k < 8; k++) L.push(w(new THREE.ConeGeometry(0.03, 0.17, 5).translate(0, 0.1, 0), X(0.6), 1.78, 0.02, 0, 0, (k / 8) * Math.PI * 2));
      const leaf = new THREE.Mesh(sklejG(L), gold); leaf.position.set(sgn * 1.24, 0.52, -0.3); leaf.rotation.y = sgn * 0.45; g.add(leaf);
    }
    g.add(new THREE.Mesh(sklejG(Z), gold));
    // blask i snopy światła zza bramy
    const swi = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).translate(0, 3.1, -1.5), new THREE.ShaderMaterial({ ...ADD, uniforms: this.uni, vertexShader: 'varying vec2 v; void main(){ v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D szum; uniform float time; varying vec2 v; void main(){ float r = length(v) * 2.0; vec2 k = v / max(0.001, length(v)); float p = texture2D(szum, k * 0.19 + time * 0.006).r * 0.6 + texture2D(szum, k * 0.47 - time * 0.01).b * 0.4; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.93, 0.76) * (a * a * 0.16 + exp(-r * r * 16.0) * 0.42 + a * smoothstep(0.42, 0.78, p) * 0.36), 0.0); }' })); swi.renderOrder = 9; g.add(swi);
    const L = []; for (let i = 0; i < 26; i++) { const a = rnd(-2.6, 2.6), r = rnd(2.4, 4.4); L.push({ x: Math.sin(a) * r, y: rnd(-0.1, 0.35), z: Math.cos(a) * r - 0.6, s: rnd(0.7, 1.5), sp: 0.55, a: 0.85 }); } const ob = obloki(L, { value: 0 }, SUN, -0.45); ob.renderOrder = 10; g.add(ob);
    g.position.set(-4.4, 0, -6.6); g.lookAt(0, 0, 0);
    this.judge.add(g);
  }

  buildHellGate() {
    const g = new THREE.Group(), { skala, iron } = this.mats, S = [], F = [];
    for (const s of [-1, 1]) {
      S.push(kolec([[s * 1.75, -0.3, -0.3], [s * 1.95, 1.4, -0.35], [s * 1.75, 3.1, -0.3], [s * 1.35, 4.7, -0.3], [s * 0.35, 5.75, -0.3], [s * -0.35, 5.95, -0.3]], (t) => 0.62 * (1 - t * 0.62), 42, 18, 0.6, s * 7));
      S.push(kolec([[s * 2.1, -0.2, 0.1], [s * 2.7, 1.6, 0.1], [s * 2.75, 3.4, 0], [s * 2.2, 5.4, -0.1], [s * 2.5, 7.1, -0.2]], (t) => 0.42 * (1 - t) ** 0.8 + 0.012, 34, 12, 0.5, s * 3), kolec([[s * 1.5, 4.4, -0.3], [s * 2.1, 5.6, -0.3], [s * 1.9, 6.8, -0.3], [s * 1.2, 7.9, -0.3]], (t) => 0.3 * (1 - t) ** 0.85 + 0.01, 28, 12, 0.4, s * 5));
      for (let k = 0; k < 9; k++) { const y = 0.7 + k * 0.5, x = s * (1.42 - Math.max(0, k - 5) * 0.16); S.push(kolec([[x + s * 0.2, y, -0.2], [x - s * 0.22, y + 0.12, -0.05], [x - s * 0.48, y + 0.42, 0]], (t) => 0.11 * (1 - t) + 0.004, 8, 7, 0.3, k)); }
      for (let k = 0; k < 7; k++) { const a = rnd(0, 6.28); S.push(kolec([[s * 1.95 + Math.cos(a) * 0.6, -0.2, Math.sin(a) * 0.6], [s * 1.95 + Math.cos(a) * 0.95, 0.5, Math.sin(a) * 0.9], [s * 1.95 + Math.cos(a) * 1.05, rnd(0.9, 1.8), Math.sin(a) * 1.05]], (t) => 0.24 * (1 - t) + 0.006, 9, 8, 0.5, k * 3)); }
    }
    for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.3; S.push(kolec([[x, 5.95 - x * x * 0.42, -0.3], [x * 1.1, 6.35 - x * x * 0.4, -0.3], [x * 1.35, 6.95 - Math.abs(x) * 0.5, -0.32]], (t) => 0.13 * (1 - t) + 0.004, 9, 7, 0.4, k)); }
    const sk = new THREE.Mesh(sklejG(S), skala); g.add(sk);
    for (const [x, y, z, x2, y2, z2] of [[-1.2, 4.7, -0.1, -0.9, 2.9, 0.05], [-0.5, 5.4, -0.1, -0.42, 3.9, 0], [0.45, 5.45, -0.1, 0.5, 3.6, 0], [1.15, 4.8, -0.1, 0.95, 2.6, 0.05], [-1.5, 2.6, 0.2, -2.6, 1.9, 0.3], [1.5, 2.9, 0.2, 2.65, 2.1, 0.3]]) F.push(...lancuch([x, y, z], [x2, y2, z2], 0.085)); for (const [x, y] of [[-0.9, 2.8], [0.95, 2.5], [0.5, 3.5]]) { const p = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * 0.5 + (i / 10) * 4.2; p.push(new THREE.Vector3(x + Math.cos(a) * 0.12, y - 0.16 + Math.sin(a) * 0.12, 0.05)); } F.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 14, 0.018, 6)); } g.add(new THREE.Mesh(sklejG(F), iron));
    // czaszki: stosy u podstawy i wielka nad przejściem
    const cz = czaszka(4), Q = [[0, 5.55, 0.28, 0.52, 0.18, 0, 0]]; for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const a = rnd(-1.3, 1.6), r = rnd(0.7, 1.15); Q.push([s * (1.95 - Math.sin(a) * r * 0.9), 0.1 + (k % 3) * 0.15, 0.1 + Math.cos(a) * r, rnd(0.12, 0.17), rnd(-0.3, 0.3), rnd(-0.9, 0.9), rnd(-0.4, 0.4)]); }
    const im = new THREE.InstancedMesh(cz, this.mCz = new THREE.MeshStandardMaterial({ color: 0x9a8a72, roughness: 0.85, vertexColors: true }), Q.length); Q.forEach(([x, y, z, s, rx, ry, rz], i) => im.setMatrixAt(i, M4(x, y, z, ry, rx, rz, s))); im.frustumCulled = false; g.add(im);
    for (const s of [-1, 1]) g.add(blask([[0, 'rgba(255,230,160,1)'], [0.2, 'rgba(255,110,20,0.8)'], [1, 'rgba(255,30,0,0)']], s * 0.17, 5.56, 0.66, 0.24));
    // przejście: ognisty wir w głąb
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 6.2).translate(0, 2.9, -0.62), new THREE.ShaderMaterial({ uniforms: this.uni, side: THREE.DoubleSide, vertexShader: 'varying vec2 v; varying vec3 vK; void main(){ v = (uv - vec2(0.5, 0.42)) * vec2(3.7, 6.2); vK = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D szum; uniform float time; varying vec2 v; varying vec3 vK; ${ZAR}
        void main(){ vec3 c = vec3(0.0); vec2 k = vK.xy / max(0.3, -vK.z); for (int i = 0; i < 4; i++) { float h = float(i), g = 0.55 * h; vec2 q = v + k * g; float r = length(q * vec2(1.0, 0.72)), a = atan(q.y * 0.72, q.x) / 6.28318; vec2 u = vec2(a * 2.0 + r * (0.55 - h * 0.06) - time * (0.07 + h * 0.02), log(r + 0.12) * 0.42 + time * (0.06 + 0.02 * h) + h * 0.27); float n = textureLod(szum, u, 0.0).r * 0.62 + textureLod(szum, u * vec2(3.0, 2.0) + h * 0.3, 0.0).b * 0.38; float f = smoothstep(0.40, 0.86, n + 0.16 * exp(-r * 1.6)); c += zar(f * 0.95) * f * (0.95 - h * 0.2); } float r0 = length((v + k * 1.7) * vec2(1.0, 0.72)); c += vec3(1.0, 0.55, 0.15) * exp(-r0 * r0 * 5.0) * 0.8; gl_FragColor = vec4(c * 0.8 + vec3(0.03, 0.002, 0.0), 1.0); }` })); g.add(inner);
    // maskowanie rogów płaszczyzny za łukiem
    const kt = []; for (const s of [-1, 1]) kt.push(kolec([[s * 1.75, 6.1, -0.75], [s * 1.75, 4.9, -0.7], [s * 1.95, 3.0, -0.7]], () => 0.6, 10, 8, 0.4, 2)); g.add(new THREE.Mesh(sklejG(kt), skala));
    this.gate = new Czastki(260, 15); g.add(this.gate.points);
    g.position.set(4.4, 0, -6.6); g.lookAt(0, 0, 0);
    this.judge.add(g);
  }

  buildScale() {
    const { gold } = this.mats, s = new THREE.Group(), B = [];
    B.push(lathe([[0, 0], [0.2, 0], [0.205, 0.012], [0.19, 0.03], [0.16, 0.035], [0.155, 0.05], [0.1, 0.06], [0.075, 0.085], [0.05, 0.1], [0.045, 0.125], [0.06, 0.14], [0.04, 0.16]], 40)); for (let k = 0; k < 4; k++) B.push(w(new THREE.SphereGeometry(0.024, 12, 8).scale(1, 0.8, 1.4), Math.sin(k * Math.PI / 2 + 0.78) * 0.185, 0.012, Math.cos(k * Math.PI / 2 + 0.78) * 0.185, k * Math.PI / 2 + 0.78));
    // skręcony trzon
    const t = new THREE.CylinderGeometry(1, 1, 0.8, 30, 60, true), a = t.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i) / 0.8 + 0.5, an = Math.atan2(a.getZ(i), a.getX(i)), r = (0.026 - 0.006 * y) * (1 + 0.17 * Math.sin(an * 4 + y * 26)); a.setXYZ(i, Math.cos(an) * r, 0.16 + y * 0.8, Math.sin(an) * r); } t.computeVertexNormals(); B.push(t);
    B.push(lathe([[0.02, 0.95], [0.04, 0.965], [0.026, 0.985], [0.034, 1.0], [0.02, 1.03], [0.017, 1.1], [0.032, 1.115], [0.032, 1.185], [0.018, 1.2], [0.024, 1.215], [0.01, 1.235], [0, 1.235]], 28), lathe([[0, 0.55], [0.03, 0.552], [0.036, 0.565], [0.03, 0.578], [0, 0.58]], 24), w(new THREE.SphereGeometry(0.034, 20, 14), 0, 1.262, 0), w(new THREE.ConeGeometry(0.009, 0.07, 10), 0, 1.325, 0)); for (const q of [0, Math.PI]) for (const p of skrzydlo(0.13)) B.push(w(p, q ? -0.022 : 0.022, 1.205, 0, q));
    const pod = new THREE.Mesh(sklejG(B), gold); pod.material = gold.clone(); pod.material.side = THREE.DoubleSide; s.add(pod);
    // ramię: wygięte, zwężane, z zawijasami i kółkami
    const beam = new THREE.Group(); beam.position.set(0, 1.15, 0); const R = []; for (const q of [-1, 1]) { R.push(rurka([[0, 0.0, 0], [q * 0.12, 0.022, 0], [q * 0.3, 0.012, 0], [q * 0.42, -0.004, 0], [q * RAMIE, 0.004, 0]], (u) => 0.0155 - 0.009 * u)); const p = []; for (let i = 0; i <= 24; i++) { const u = i / 24, an = -Math.PI / 2 + u * 7.5, r = 0.034 * (1 - u * 0.75); p.push([q * (RAMIE - 0.012 + Math.cos(an) * r), 0.038 + Math.sin(an) * r, 0]); } R.push(rurka(p, () => 0.0036)); const p2 = []; for (let i = 0; i <= 24; i++) { const u = i / 24, an = Math.PI / 2 + u * 8, r = 0.036 * (1 - u * 0.78); p2.push([q * (0.17 + Math.cos(an) * r), -0.026 + Math.sin(an) * r, 0]); } R.push(rurka(p2, () => 0.0032)); R.push(w(new THREE.TorusGeometry(0.013, 0.0036, 8, 18), q * RAMIE, -0.01, 0, Math.PI / 2)); } R.push(w(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 24), 0, 0, 0, 0, Math.PI / 2), w(new THREE.SphereGeometry(0.018, 14, 10), 0, 0, 0.028), w(new THREE.ConeGeometry(0.009, 0.17, 10), 0, -0.12, 0.034, 0, 0, Math.PI));
    beam.add(new THREE.Mesh(sklejG(R), gold)); s.add(beam); this.beam = beam;
    // szale i łańcuszki z ogniw
    const mis = sklejG([lathe([[0, 0.004], [0.05, 0.007], [0.1, 0.022], [0.138, 0.052], [0.15, 0.078], [0.158, 0.08], [0.158, 0.086], [0.146, 0.085], [0.133, 0.058], [0.097, 0.03], [0.05, 0.015], [0, 0.012]], 44), lathe([[0, -0.03], [0.012, -0.024], [0.008, -0.012], [0.026, 0.0], [0.03, 0.008]], 16), ...Array.from({ length: 36 }, (_, k) => w(new THREE.SphereGeometry(0.0055, 6, 5), Math.cos(k / 36 * 6.283) * 0.158, 0.083, Math.sin(k / 36 * 6.283) * 0.158))]), bowlMat = gold.clone(); bowlMat.side = THREE.DoubleSide;
    this.NL = 19; this.ogn = new THREE.InstancedMesh(ogniwo(), gold, this.NL * 6); this.ogn.frustumCulled = false; this.ogn.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.add(this.ogn);
    this.pans = [-1, 1].map((sgn) => {
      const p = new THREE.Group(); p.add(new THREE.Mesh(mis, bowlMat));
      const glow = blask([[0, sgn < 0 ? 'rgba(255,250,225,0.9)' : 'rgba(255,130,40,0.9)'], [0.4, sgn < 0 ? 'rgba(255,235,180,0.25)' : 'rgba(255,60,10,0.3)'], [1, 'rgba(255,160,80,0)']], 0, 0.08, 0, 0.42); glow.material.opacity = 0; p.add(glow);
      const orbs = new THREE.InstancedMesh(sgn < 0 ? new THREE.SphereGeometry(0.022, 18, 12) : czyste(wegiel()), new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: 'varying vec3 vN, vV, vP; varying float vI; void main(){ vP = position; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vI = instanceMatrix[3][0] * 40.0 + instanceMatrix[3][2] * 17.0; vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }', fragmentShader: sgn < 0 ? 'uniform sampler2D szum; uniform float time; varying vec3 vN, vV, vP; varying float vI; void main(){ float f = max(0.0, dot(vN, vV)), n = texture2D(szum, vP.xy * 9.0 + vec2(vI, time * 0.06)).r; vec3 c = mix(vec3(1.0, 0.80, 0.42), vec3(1.0, 0.985, 0.93), smoothstep(0.15, 0.75, f)) * (0.86 + 0.35 * n); gl_FragColor = vec4(c, 1.0); }' : `uniform sampler2D szum; uniform float time; varying vec3 vN, vV, vP; varying float vI; ${ZAR} void main(){ float k = texture2D(szum, vP.xy * 7.0 + vP.z * 5.0 + vI).g, n = texture2D(szum, vP.yz * 6.0 + vI).r; float z = (1.0 - smoothstep(0.0, 0.34, k)) * (0.75 + 0.25 * sin(time * 3.0 + vI * 3.0 + n * 9.0)); vec3 c = vec3(0.07, 0.045, 0.04) * (0.4 + vN.y * 0.4 + n) + zar(0.25 + z * 0.75) * (0.25 + z); gl_FragColor = vec4(c, 1.0); }` }), MAXK); orbs.frustumCulled = false; orbs.count = 0; orbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); p.add(orbs); s.add(p);
      return { g: p, glow, sgn, orbs, L: [] };
    });
    this.iskry = new Czastki(140, 16); s.add(this.iskry.points);
    s.position.set(0, 0.03, -0.85);
    this.scale = s;
    this.judge.add(s);
  }

  buildHeaven() {
    const { marble, gold } = this.mats, L = [], M = [], Z = [];
    // morze obłoków: gęste niżej, pojedyncze wyżej; ogromne kłęby w oddali
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283 + rnd(-0.1, 0.1), r = rnd(3.6, 6.5); L.push({ x: Math.cos(a) * r, y: rnd(-1.5, -0.7), z: Math.sin(a) * r, s: rnd(1.3, 2.4), a: 0.9 }); }
    for (let i = 0; i < 38; i++) { const a = rnd(0, 6.283), r = rnd(8, 26); L.push({ x: Math.cos(a) * r, y: rnd(-2.2, -0.3), z: Math.sin(a) * r, s: rnd(2.6, 5.5), a: 0.95 }); }
    for (let i = 0; i < 16; i++) { const a = rnd(0, 6.283), r = rnd(28, 55); L.push({ x: Math.cos(a) * r, y: rnd(-1, 4.5), z: Math.sin(a) * r, s: rnd(7, 14), a: 0.85, sp: 0.5 }); }
    for (let i = 0; i < 10; i++) { const a = rnd(0, 6.283), r = rnd(16, 45); L.push({ x: Math.cos(a) * r, y: rnd(9, 20), z: Math.sin(a) * r, s: rnd(3.5, 7), a: 0.8, sp: 0.42 }); }
    for (const [x, z, y, r] of [[-6, -25, 0.6, 6.5], [19, -30, 3.2, 5], [-27, -8, 2.4, 4.4], [23, 12, 1.8, 4.4]]) for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283), k = Math.sqrt(rnd(0.25, 1)) * r; L.push({ x: x + Math.cos(a) * k, y: y - rnd(0.5, 2.6), z: z + Math.sin(a) * k, s: rnd(2.3, 3.9), a: 0.95 }); }
    this.czO = { value: 0 }; this.heaven.add(obloki(L, this.czO, SUN, -2.2));
    // świątynie na wyspach z chmur, do głównej prowadzą schody
    const swiat = (x, z, y, S, n, ry) => { const m = M4(x, y, z, ry, 0, 0, S * 0.95), T = [], G = [], r = 3; for (let i = 0; i < 4; i++) T.push(w(lathe([[0, 0], [r + 1.3 - i * 0.28, 0], [r + 1.3 - i * 0.28, 0.2], [0, 0.2]], 40), 0, i * 0.2, 0)); for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; for (const q of kolumna(4.4, 0.26, 0)) T.push(w(q, Math.cos(a) * r, 0.8, Math.sin(a) * r)); } T.push(w(lathe([[r - 0.5, 0], [r + 0.55, 0], [r + 0.55, 0.32], [r + 0.42, 0.36], [r + 0.42, 0.7], [r + 0.7, 0.85], [r + 0.7, 0.98], [r + 0.2, 1.0], [r - 0.5, 1.0], [r - 0.5, 0]], 48), 0, 5.2, 0)); const kp = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI / 2; kp.push([Math.cos(t) * (r + 0.15), 6.2 + Math.sin(t) * 2.6]); } G.push(lathe(kp, 48)); for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283, pp = kp.slice(0, 14).map(([q, h]) => [Math.cos(a) * (q + 0.03), h, Math.sin(a) * (q + 0.03)]); T.push(rurka(pp, () => 0.055, 14, 5)); } T.push(w(lathe([[0, 0], [0.55, 0], [0.4, 0.1], [0.4, 0.8], [0.6, 0.9], [0.3, 1.3], [0, 1.4]], 20), 0, 8.7, 0)); G.push(w(new THREE.SphereGeometry(0.2, 12, 10), 0, 10.25, 0), w(new THREE.ConeGeometry(0.06, 0.9, 8), 0, 10.8, 0)); for (const q of T) M.push(q.applyMatrix4(m)); for (const q of G) Z.push(q.applyMatrix4(m)); };
    swiat(-6, -25, 0.6, 1.25, 12, 0); swiat(19, -30, 3.2, 0.9, 8, 0.3); swiat(-27, -8, 2.4, 0.8, 8, 0); swiat(23, 12, 1.8, 0.8, 8, 0);
    for (let i = 0; i < 17; i++) { const t = i / 16; M.push(w(new THREE.BoxGeometry(2.5 - t * 0.4, 0.13, 0.95), -0.25 - t * 4.3, -0.32 + t * 1.15 + Math.sin(t * Math.PI) * 0.3, -3.6 - t * 13.8, 0.3)); }
    // taras pod stopami z balustradą
    M.push(lathe([[1.4, -0.03], [2.9, -0.03], [3.05, -0.06], [3.05, -0.22], [2.85, -0.3], [2.6, -0.5], [1.2, -1.4], [0, -1.9]], 64)); for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a) + 0) - Math.PI) < 0.26 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) + Math.PI) < 0.26) continue; if (k % 5 === 0) { M.push(w(new THREE.BoxGeometry(0.2, 0.8, 0.2), Math.sin(a) * 2.82, 0.37, Math.cos(a) * 2.82, a)); Z.push(w(new THREE.SphereGeometry(0.1, 14, 10), Math.sin(a) * 2.82, 0.86, Math.cos(a) * 2.82)); } else M.push(w(lathe([[0, 0], [0.06, 0], [0.06, 0.05], [0.03, 0.09], [0.062, 0.24], [0.028, 0.42], [0.05, 0.5], [0.05, 0.56], [0, 0.56]], 10), Math.sin(a) * 2.82, -0.03, Math.cos(a) * 2.82)); }
    { const por = new THREE.TorusGeometry(2.82, 0.055, 8, 80, 6.283 - 0.5).rotateX(Math.PI / 2); por.rotateY(-Math.PI / 2 - 0.25); por.rotateY(Math.PI); M.push(w(por, 0, 0.58, 0)); }
    this.heaven.add(new THREE.Mesh(sklejG(M), marble), new THREE.Mesh(sklejG(Z), this.mats.gold2 = Object.assign(gold.clone(), { side: THREE.DoubleSide })));
    this.heaven.add(golebie(26, this.uni.time));
    this.zlote = new Czastki(160, 14); this.heaven.add(this.zlote.points);
    this.heaven.add(blask([[0, 'rgba(255,255,245,0.9)'], [0.12, 'rgba(255,248,220,0.5)'], [0.45, 'rgba(255,240,200,0.12)'], [1, 'rgba(255,240,200,0)']], ...SUN.clone().multiplyScalar(60).toArray(), 40));
    this.heaven.visible = false;
  }

  buildHell() {
    const { skala, iron } = this.mats, S = [], F = [];
    // skalna wysepka pod stopami
    { const g = new THREE.CircleGeometry(1, 64, 0, 6.2832), r = new THREE.PlaneGeometry(8, 8, 60, 60).rotateX(-Math.PI / 2), a = r.attributes.position; g.dispose(); for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), d = Math.hypot(x, z), br = 2.1 + (fb3(x * 0.9 + 5, 0, z * 0.9) - 0.5) * 1.9; a.setY(i, -0.02 + (fb3(x * 2.4, 3, z * 2.4) - 0.5) * 0.16 * Math.min(1, d) - Math.max(0, d - br) * 1.25 - Math.max(0, d - br * 0.8) * 0.12); } r.computeVertexNormals(); S.push(r); }
    // iglice dookoła, dalej wyższe
    for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283 + rnd(-0.12, 0.12), d = i % 2 ? rnd(4.2, 9) : rnd(11, 30); if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.42 && d < 12) continue; const x = Math.cos(a) * d, z = Math.sin(a) * d, h = (0.9 + rnd(0, 1.6)) * (0.6 + d * 0.13), k = rnd(-0.35, 0.35), q = rnd(-0.35, 0.35); S.push(kolec([[x, -1.4, z], [x + k * h * 0.2, h * 0.25, z + q * h * 0.2], [x + k * h * 0.5, h * 0.65, z + q * h * 0.45], [x + k * h * 0.75 + rnd(-0.2, 0.2), h, z + q * h * 0.6]], (t) => (0.26 + h * 0.13) * Math.pow(1 - t, 0.8) + 0.01, 16, 11, 0.7, i * 3.7)); }
    // skała, na której stoi kostucha
    S.push(kolec([[0.6, -1.6, -6.4], [0.6, -0.8, -6.4], [0.6, -0.12, -6.4], [0.6, 0.02, -6.4]], (t) => 1.7 - t * 0.55, 10, 18, 0.45, 9)); { const v = new THREE.CircleGeometry(1.15, 20).rotateX(-Math.PI / 2); S.push(w(v, 0.6, 0.0, -6.4)); }
    this.hell.add(new THREE.Mesh(sklejG(S), skala));
    // klatki na łańcuchach zwisające z mroku
    this.klatki = [[-3.9, 2.7, -4.6], [4.4, 3.3, -3.6], [-4.6, 3.6, 3.2], [3.6, 2.9, 4.4], [-1.9, 4.6, -9]].map(([x, y, z], i) => { const K = [...lancuch([0, 0, 0], [0, -13 + 0.9, 0], 0.13)], d = -13; for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; K.push(rurka([[0, d + 0.8, 0], [Math.cos(a) * 0.3, d + 0.68, Math.sin(a) * 0.3], [Math.cos(a) * 0.42, d + 0.35, Math.sin(a) * 0.42], [Math.cos(a) * 0.42, d - 0.6, Math.sin(a) * 0.42], [Math.cos(a) * 0.3, d - 0.86, Math.sin(a) * 0.3]], () => 0.014, 14, 5)); } for (const [h, r] of [[0.35, 0.42], [-0.15, 0.425], [-0.6, 0.42]]) K.push(w(new THREE.TorusGeometry(r, 0.02, 6, 24), 0, d + h, 0, 0, Math.PI / 2)); K.push(w(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 20), 0, d - 0.86, 0)); const m = new THREE.Mesh(sklejG(K), iron); m.position.set(x, y + 13, z); m.userData.f = i * 1.7; m.frustumCulled = false; const cz = new THREE.Mesh(this.gCz ??= czaszka(3), this.mCz ??= new THREE.MeshStandardMaterial({ color: 0xb8a68a, roughness: 0.8, vertexColors: true })); cz.scale.setScalar(0.13); cz.position.set(0.05, d - 0.7, 0.08); cz.rotation.set(0.1, Math.atan2(-x, -z), 0.15); m.add(cz); this.hell.add(m); return m; });
    // rozrzucone czaszki przy brzegu wysepki
    const im = new THREE.InstancedMesh(this.gCz, this.mCz, 16); for (let i = 0; i < 16; i++) { const a = rnd(0, 6.283), r = rnd(1.35, 2.0); im.setMatrixAt(i, M4(Math.cos(a) * r, 0.02, Math.sin(a) * r, rnd(0, 6.283), rnd(-0.5, 0.2), rnd(-0.6, 0.6), rnd(0.1, 0.14))); } im.frustumCulled = false; this.hell.add(im);
    // ogniska na lawie: miejsca, z których biją płomienie
    this.zrodla = []; for (let i = 0; i < 22; i++) { const a = rnd(0, 6.283), r = i < 8 ? rnd(4.4, 6.8) : rnd(7, 20); if (Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) < 0.3 && r < 9) continue; this.zrodla.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: rnd(0.8, 1.5) * (0.7 + r * 0.09), w: (1.4 / (1 + r * 0.12)) }); } this.sumaZ = this.zrodla.reduce((q, z) => q + z.w, 0);
    this.ogien = new Czastki(620, 15); this.hell.add(this.ogien.points);
    this.hell.visible = false;
  }

  start(floorPos, yaw) {
    this.root.visible = true; this.root.position.copy(floorPos); this.root.rotation.set(0, yaw, 0);
    this.mode = 'choose'; this.t = 0; this.theta = 0; this.tv = 0; this.target = 0; this.choice = null;
    this.uni.mode.value = 0;
    this.judge.visible = true; this.heaven.visible = false; this.hell.visible = false; this.disk.visible = true; this.floor.visible = true; this.floor.position.y = 0;
    this.hemi.color.setHex(0xfff6e8); this.hemi.groundColor.setHex(0x3a1810); this.hemi.intensity = 0.9; this.lightL.intensity = 2.3; this.lightR.intensity = 0.8; this.p1.position.set(-3.7, 2.6, -5.4); this.p1.color.setHex(0xfff0d0); this.p2.position.set(3.7, 2.2, -5.4);
    this.hint.mesh.visible = false; this.tip.mesh.visible = true;
    for (const p of this.pans) { p.L.length = 0; p.orbs.count = 0; p.glow.material.opacity = 0; }
    for (const c of [this.gate, this.iskry, this.zlote, this.ogien]) c.czysc();
    this.counts = [0, 0]; this.acc = 0; this.ukladWagi();
    this.flash.visible = true; this.flash.material.color.setHex(0xffffff); this.flash.material.opacity = 1; this.flashFade = 2.2;
  }
  stop() { this.root.visible = false; this.flash.visible = false; this.mode = 'off'; }
  pokazWszystko(v) { this.root.visible = this.judge.visible = this.heaven.visible = this.hell.visible = this.hint.mesh.visible = this.flash.visible = v; for (const p of this.pans) { p.orbs.count = v ? 1 : 0; p.glow.material.opacity = 0; } for (const c of [this.gate, this.iskry, this.zlote, this.ogien]) { if (v) { c.dodaj({ x: 0, y: 1, z: 0, life: 1, s: 0.1 }); c.update(0.01, 800); } else c.czysc(); } }
  // side: -1 lewa szala (niebo), +1 prawa (piekło)
  click(side) {
    if (this.mode !== 'choose') return false;
    const i = side < 0 ? 0 : 1, p = this.pans[i];
    this.counts[i]++;
    this.target = THREE.MathUtils.clamp((this.counts[0] - this.counts[1]) * STEP, -0.7, 0.7);
    this.tv += -side * 0.9;
    if (p.L.length < MAXK) { const n = p.L.length, w0 = Math.floor(n / 11), k = n % 11, r = k === 0 ? 0 : k < 5 ? 0.044 : 0.085, a = k < 5 ? k * 1.571 : (k - 5) * 1.047 + 0.4; p.L.push({ x: Math.cos(a + w0) * r * (1 - w0 * 0.12), z: Math.sin(a + w0) * r * (1 - w0 * 0.12), y: 0.036 + r * r * 3.2 + w0 * 0.036, t: 0, ry: n * 2.1 }); }
    return true;
  }
  ukladWagi() {
    const c = Math.cos(this.theta), s = Math.sin(this.theta), m = this._m ??= new THREE.Matrix4(), q = this._q ??= new THREE.Quaternion(), q2 = this._q2 ??= new THREE.Quaternion(), A = this._A ??= new THREE.Vector3(), B = this._B ??= new THREE.Vector3(), P = this._P ??= new THREE.Vector3(), Sk = this._S ??= new THREE.Vector3(0.0125, 0.0125, 0.0125), Y = this._Y ??= new THREE.Vector3(0, 1, 0); this.beam.rotation.z = this.theta; let i = 0;
    for (const p of this.pans) { const ex = p.sgn * RAMIE * c, ey = 1.135 + p.sgn * RAMIE * s; p.wych = (p.wych || 0); p.g.position.set(ex, ey - SZALA, 0); for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + 0.5; A.set(ex, ey, 0); B.set(ex + Math.cos(a) * 0.156, ey - SZALA + 0.084, Math.sin(a) * 0.156); q.setFromUnitVectors(Y, P.subVectors(B, A).normalize()); for (let j = 0; j < this.NL; j++) { q2.setFromAxisAngle(Y, (j % 2) * Math.PI / 2).premultiply(q); this.ogn.setMatrixAt(i++, m.compose(P.lerpVectors(A, B, (j + 0.4) / this.NL), q2, Sk)); } } }
    this.ogn.instanceMatrix.needsUpdate = true;
  }
  ukladKul(p, dt) {
    const m = this._m; let zm = false; p.L.forEach((o, i) => { if (o.t >= 1.2 && !o.nowe) { if (o.ok) return; } o.t += dt; const u = Math.min(1, o.t / 0.32), od = o.t > 0.32 ? Math.abs(Math.sin((o.t - 0.32) * 11)) * Math.exp(-(o.t - 0.32) * 7) * 0.05 : 0; p.orbs.setMatrixAt(i, M4(o.x, o.y + (1 - u * u) * 0.34 + od, o.z, o.ry)); o.ok = o.t >= 1.2; zm = true; }); p.orbs.count = p.L.length; if (zm) p.orbs.instanceMatrix.needsUpdate = true;
  }
  update(dt, head, scale) {
    if (this.mode === 'off') return null;
    this.t += dt; this.time += dt; this.uni.time.value = this.time;
    const mig = 0.8 + 0.2 * Math.sin(this.time * 13) * Math.sin(this.time * 5.3), R = Math.random;
    // błysk wygasa
    if (this.flashFade > 0) { this.flashFade -= dt; this.flash.material.opacity = Math.min(1, Math.max(0, this.flashFade / 1.6)); if (this.flashFade <= 0) this.flash.visible = false; }
    if (this.mode === 'choose') {
      // sprężyste wahanie belki
      this.tv += (40 * (this.target - this.theta) - 5 * this.tv) * dt;
      this.theta += this.tv * dt;
      this.ukladWagi();
      this.pans.forEach((p, i) => {
        this.ukladKul(p, dt); const n = Math.min(12, this.counts[i]); p.glow.material.opacity = Math.min(0.85, this.counts[i] * 0.07);
        if (n && R() < dt * n * (i ? 2.6 : 1.5)) { const a = R() * 6.283, r = R() * 0.1, g = p.g.position; if (i) this.iskry.dodaj({ x: g.x + Math.cos(a) * r, y: g.y + 0.06, z: g.z + Math.sin(a) * r, vy: 0.05, life: 0.4 + R() * 0.4, s: 0.05 + R() * 0.05, typ: R() < 0.8 ? 0 : 1, unos: 0.45, miota: 0.2 }); else this.iskry.dodaj({ x: g.x + Math.cos(a) * r, y: g.y + 0.08, z: g.z + Math.sin(a) * r, vy: 0.05 + R() * 0.08, life: 1 + R(), s: 0.012 + R() * 0.012, typ: 3, r: 1, g: 0.9, b: 0.62, unos: 0.02, miota: 0.25 }); }
      });
      this.iskry.update(dt, scale);
      if (Math.abs(this.target) >= TIP && Math.abs(this.theta) >= TIP * 0.92) {
        this.choice = this.target > 0 ? 'heaven' : 'hell';
        this.mode = 'flash'; this.t = 0;
        this.flash.visible = true; this.flash.material.color.setHex(this.choice === 'heaven' ? 0xffffff : 0xff5a10); this.flash.material.opacity = 0; this.flashFade = 0;
      }
      this.acc += dt * 95; while (this.acc >= 1) { this.acc--; const s = R() < 0.5 ? -1 : 1, q = R(); if (q < 0.12) this.gate.dodaj({ x: (R() - 0.5) * 3.4, y: R() * 1.5, z: 0.4, vx: (R() - 0.5) * 0.5, vy: 0.7 + R(), vz: R() * 0.5, life: 1.6 + R() * 2, s: 0.035, typ: 1, r: 1.6, g: 0.65, b: 0.18, unos: 0.05, miota: 1.6 }); else this.gate.dodaj({ x: q < 0.3 ? (R() - 0.5) * 2.4 : s * (1.95 + (R() - 0.5) * 1.5), y: 0.12, z: q < 0.3 ? -0.1 : 0.5 + (R() - 0.5) * 0.9, vy: 0.5 + R() * 0.7, life: 0.6 + R() * 0.7, s: q < 0.3 ? 0.42 : 0.5 + R() * 0.55, typ: 0, unos: 0.9 }); }
      this.gate.update(dt, scale); this.p2.intensity = 9 * mig; this.p1.intensity = 5;
    } else if (this.mode === 'flash') {
      this.flash.material.opacity = Math.min(1, this.t / 0.25);
      if (this.t > 0.45) {
        const heaven = this.choice === 'heaven';
        this.judge.visible = false; this.tip.mesh.visible = false;
        this.heaven.visible = heaven; this.hell.visible = !heaven;
        this.uni.mode.value = heaven ? 1 : 2;
        this.disk.visible = heaven;
        this.floor.position.y = heaven ? -2.6 : -0.62;
        this.hemi.color.setHex(heaven ? 0xdfeaff : 0xd07a60); this.hemi.groundColor.setHex(heaven ? 0xfff0d8 : 0x501408);
        this.hemi.intensity = heaven ? 1.5 : 0.8; this.lightL.intensity = heaven ? 2.6 : 0; this.lightR.intensity = heaven ? 0 : 1.4; this.p1.intensity = heaven ? 0 : 3; this.p1.color.setHex(0xff7a3a); this.p1.position.set(-3, 0.6, -2.5); this.p2.position.set(3, 0.8, -4.2); if (heaven) this.p2.intensity = 0;
        this.mode = this.choice; this.t = 0; this.flashFade = 2.2;
      }
    } else if (this.mode === 'heaven') {
      this.czO.value += dt; this.acc += dt * 16; while (this.acc >= 1) { this.acc--; const a = R() * 6.283, r = 0.8 + R() * 6; this.zlote.dodaj({ x: Math.cos(a) * r, y: R() * 3.4, z: Math.sin(a) * r, vx: 0.05, vy: 0.04, life: 5 + R() * 4, s: 0.018 + R() * 0.03, typ: 3, r: 1, g: 0.86, b: 0.5, a: 0.8, unos: 0.006, miota: 0.12 }); } this.zlote.update(dt, scale);
    } else if (this.mode === 'hell') {
      this.acc += dt * 145; while (this.acc >= 1) { this.acc--; const q = R(); if (q < 0.2) { const a = R() * 6.283, r = 1 + R() * 10; this.ogien.dodaj({ x: Math.cos(a) * r, y: -0.4 + R() * 2.5, z: Math.sin(a) * r, vx: (R() - 0.5) * 0.6, vy: 0.4 + R() * 0.9, vz: (R() - 0.5) * 0.6, life: 2 + R() * 2.5, s: 0.02 + R() * 0.03, typ: 1, r: 1.6, g: 0.6, b: 0.16, unos: 0.04, miota: 1.6 }); continue; } let k = R() * this.sumaZ, z = this.zrodla[0]; for (const o of this.zrodla) { k -= o.w; if (k <= 0) { z = o; break; } } if (q < 0.27) this.ogien.dodaj({ x: z.x, y: 0.7 * z.s, z: z.z, vy: 0.9, life: 1.8 + R() * 1.2, s: 0.8 * z.s, typ: 2, r: 0.05, g: 0.018, b: 0.01, a: 0.3, unos: 0.2, wzrost: 2 }); else this.ogien.dodaj({ x: z.x + (R() - 0.5) * 1.1 * z.s, y: -0.6, z: z.z + (R() - 0.5) * 1.1 * z.s, vx: (R() - 0.5) * 0.2, vy: (0.8 + R() * 0.9) * z.s, vz: (R() - 0.5) * 0.2, life: 0.7 + R() * 0.7, s: (0.62 + R() * 0.55) * z.s, typ: 0, unos: 1 }); }
      this.ogien.update(dt, scale); this.p1.intensity = 3.5 * mig; this.p2.intensity = 3.5 * (0.75 + 0.25 * Math.sin(this.time * 9.7) * Math.sin(this.time * 4.1));
      for (const k of this.klatki) { const f = this.time * 0.7 + k.userData.f; k.rotation.set(Math.sin(f) * 0.022, Math.sin(f * 0.31) * 0.7, Math.cos(f * 0.83) * 0.022); }
    }
    const dest = this.mode === 'heaven' || this.mode === 'hell';
    if (dest && this.t > 8 && !this.hint.mesh.visible) {
      const cam = this.camera, p = cam.getWorldPosition(new THREE.Vector3());
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize();
      const w1 = p.clone().addScaledVector(f, 1.8); w1.y -= 0.35;
      this.hint.mesh.position.copy(this.root.worldToLocal(w1));
      this.hint.mesh.lookAt(p); this.hint.mesh.visible = true;
    }
    return { mode: this.mode, canRestart: dest && this.t > 8, choice: this.choice, tilt: this.theta };
  }
}
// rurka o zmiennej grubości wzdłuż krzywej
function rurka(p, r, n = 24, m = 9) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), n, 1, m), c = g.parameters.path, a = g.attributes.position, N = g.attributes.normal, P = new THREE.Vector3(); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, P); const q = r(i / n); for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j; a.setXYZ(k, P.x + N.getX(k) * q, P.y + N.getY(k) * q, P.z + N.getZ(k) * q); } } return g; }
function wegiel() { const g = new THREE.IcosahedronGeometry(0.025, 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const k = 0.72 + 0.6 * fb3(a.getX(i) * 60, a.getY(i) * 60, a.getZ(i) * 60); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); } g.computeVertexNormals(); return g; }
function sklejZUv(...L) { return sklejG(L); }
