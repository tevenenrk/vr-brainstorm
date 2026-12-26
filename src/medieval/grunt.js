import * as THREE from 'three';

// Wygląd ziemi, wody i nieba w bitwie średniowiecznej. Ziemia jest malowana raz przy starcie na karcie graficznej
// (tekstura całej mapy), a z bliska dochodzi drobny wzór trawy i grudek — bez dodatkowych trójkątów.
const SZUM = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * ns(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }`;

// Cienie drzew i budowli: ich sylwetki rzucone na ziemię od strony słońca, narysowane raz przy starcie do osobnego obrazka.
// slonce: przesunięcie cienia w poziomie na metr wysokości; siatki: zwykłe i powielane (InstancedMesh)
export function wypieczCienie(renderer, dane, { MW, MD, slonce, siatki }) {
  const rt = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, minFilter: THREE.LinearFilter }), sc = new THREE.Scene(); sc.background = new THREE.Color(1, 1, 1);
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { D: { value: dane }, M: { value: new THREE.Vector2(MW, MD) }, L: { value: slonce } },
    vertexShader: `uniform sampler2D D; uniform vec2 M, L; void main(){ vec4 q = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vec2 p = q.xz; for (int i = 0; i < 3; i++) p = q.xz - L * max(0.0, q.y - texture2D(D, p / M + 0.5).r); gl_Position = vec4(p / M * 2.0, 0.0, 1.0); }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' });
  for (const s of siatki) { const m = s.isInstancedMesh ? new THREE.InstancedMesh(s.geometry, mat, 1) : new THREE.Mesh(s.geometry, mat); if (s.isInstancedMesh) { m.instanceMatrix = s.instanceMatrix; m.count = s.count; } m.frustumCulled = false; sc.add(m); }
  const st = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(st); renderer.xr.enabled = xr; mat.dispose(); return rt;
}

export function wypieczTeren(renderer, dane, { MW, MD, POLA, POND }, cienie) {
  const W = 2048, rt = new THREE.WebGLRenderTarget(W, W, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  rt.texture.anisotropy = 4;
  const pola = POLA.map((p) => new THREE.Vector4(p[0], p[1], p[2], p[3])), pola2 = POLA.map((p) => new THREE.Vector2(p[4], p[5]));
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { D: { value: dane }, Z: { value: cienie.texture }, M: { value: new THREE.Vector2(MW, MD) }, P: { value: pola }, Q: { value: pola2 }, S: { value: new THREE.Vector3(POND.x, POND.z, POND.r) } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 u; uniform sampler2D D, Z; uniform vec2 M; uniform vec4 P[${POLA.length}]; uniform vec2 Q[${POLA.length}]; uniform vec3 S;${SZUM}
    float wys(vec2 q){ return texture2D(D, q).r; }
    void main(){
      vec2 p = (u - 0.5) * M; vec4 d = texture2D(D, u); float h = d.r; vec2 e = vec2(2.6 / M.x, 2.6 / M.y);
      float hl = wys(u - vec2(e.x, 0.0)), hr = wys(u + vec2(e.x, 0.0)), hd = wys(u - vec2(0.0, e.y)), hg = wys(u + vec2(0.0, e.y));
      vec2 sl = vec2(hr - hl, hg - hd) / 5.2; float stok = length(sl), wkl = (hl + hr + hd + hg) * 0.25 - h;
      float a = fb(p / 46.0), b = fb(p / 11.0 + 7.0), c = fb(p / 2.3 + 3.0), g = ns(p * 1.7), f = ns(p * 4.1);
      // łąka: soczysta w dołkach, wypłowiała na garbach
      vec3 k = mix(vec3(0.125, 0.205, 0.045), vec3(0.29, 0.29, 0.095), smoothstep(0.34, 0.66, a + (b - 0.5) * 0.5 - wkl * 0.5));
      k = mix(k, vec3(0.085, 0.165, 0.035), smoothstep(0.55, 0.75, b) * 0.6);
      k = mix(k, vec3(0.36, 0.33, 0.14), smoothstep(0.62, 0.8, c) * smoothstep(0.4, 0.7, a) * 0.55);
      k *= 0.72 + 0.56 * c; k *= 0.88 + 0.24 * g;
      // kwiaty łąkowe: drobne plamki
      float kw = step(0.965, h21(floor(p * 2.4))) * smoothstep(0.5, 0.7, fb(p / 23.0 + 31.0)); k = mix(k, mix(vec3(0.75, 0.72, 0.6), vec3(0.75, 0.55, 0.08), step(0.5, h21(floor(p / 9.0)))), kw * 0.7);
      // goła ziemia i kamienie na stromiznach
      vec3 zie = mix(vec3(0.21, 0.145, 0.085), vec3(0.33, 0.25, 0.16), c) * (0.8 + 0.4 * f); vec3 ska = mix(vec3(0.25, 0.24, 0.22), vec3(0.4, 0.39, 0.36), b) * (0.7 + 0.6 * f);
      k = mix(k, zie, smoothstep(0.17, 0.34, stok + (b - 0.5) * 0.22)); k = mix(k, ska, smoothstep(0.34, 0.52, stok + (c - 0.5) * 0.3));
      k = mix(k, zie, smoothstep(0.7, 0.78, fb(p / 8.0 + 51.0)) * 0.7);
      // las: ściółka i cień koron
      vec3 sci = mix(vec3(0.09, 0.075, 0.035), vec3(0.17, 0.12, 0.05), c) * (0.75 + 0.5 * f); k = mix(k, mix(sci, k * 0.55, smoothstep(0.45, 0.7, b) * 0.6), smoothstep(0.15, 0.8, d.g + (b - 0.5) * 0.6) * 0.92);
      // pola uprawne
      for (int i = 0; i < ${POLA.length}; i++) { vec2 r = p - P[i].xy; float co = cos(Q[i].x), si = sin(Q[i].x); vec2 q = vec2(r.x * co - r.y * si, r.x * si + r.y * co); vec2 br = P[i].zw - abs(q); float kr = min(br.x, br.y) + (b - 0.5) * 1.6; if (kr < -1.5) continue;
        float rz = sin(q.x * (Q[i].y < 0.5 ? 2.6 : 3.6)); vec3 pk = Q[i].y < 0.5 ? mix(vec3(0.42, 0.3, 0.085), vec3(0.6, 0.45, 0.15), c) * (0.86 + 0.14 * rz) : Q[i].y < 1.5 ? mix(vec3(0.12, 0.08, 0.048), vec3(0.22, 0.15, 0.09), c) * (0.8 + 0.38 * rz) : mix(vec3(0.075, 0.17, 0.035), vec3(0.13, 0.25, 0.06), c) * (0.78 + 0.3 * rz);
        k = mix(k, pk, smoothstep(0.0, 0.8, kr)); k = mix(k, vec3(0.1, 0.13, 0.04), (1.0 - smoothstep(0.0, 1.1, abs(kr - 0.2))) * 0.6); }
      // droga: dwie koleiny, trawa pośrodku, wydeptane brzegi
      float dr = abs(p.x - (-60.0 + 45.0 * sin(p.y / 110.0)) + (fb(p / 6.0) - 0.5) * 1.2); vec3 dg = mix(vec3(0.27, 0.2, 0.125), vec3(0.42, 0.33, 0.21), c) * (0.82 + 0.36 * f); float kol = exp(-pow((dr - 1.55) / 0.55, 2.0));
      dg *= 1.0 - 0.35 * kol; dg = mix(dg, k * 0.9, (1.0 - smoothstep(0.3, 0.8, dr)) * 0.65); k = mix(k, dg, 1.0 - smoothstep(2.8, 5.2, dr + (b - 0.5) * 3.0));
      // podwórza przy budynkach
      k = mix(k, zie * 1.1, smoothstep(0.25, 0.75, d.b + (b - 0.5) * 0.7) * 0.85);
      // brzeg wody: błoto, mokry piach, dno
      float br = smoothstep(1.5, 0.25, h + (c - 0.5) * 0.7); vec3 bl = mix(vec3(0.17, 0.125, 0.075), vec3(0.3, 0.245, 0.155), c); k = mix(k, bl, br * 0.95); k *= 1.0 - 0.45 * smoothstep(0.25, -0.1, h); k = mix(k, vec3(0.06, 0.07, 0.045), smoothstep(-0.3, -2.2, h));
      // strefy rozstawienia: ledwie widoczny odcień stron
      k = mix(k, k * vec3(0.82, 0.95, 1.3), smoothstep(M.y * 0.5 - 116.0, M.y * 0.5 - 104.0, p.y) * 0.45); k = mix(k, k * vec3(1.28, 0.9, 0.82), smoothstep(M.y * 0.5 - 116.0, M.y * 0.5 - 104.0, -p.y) * 0.45);
      // cienie w zagłębieniach i drobna rzeźba oświetlona z boku
      k *= clamp(1.0 - wkl * 0.55, 0.72, 1.16); float q1 = fb((p + vec2(0.35, 0.3)) / 1.6), q2 = fb((p - vec2(0.35, 0.3)) / 1.6); k *= 1.0 + (q2 - q1) * 0.9;
      // cienie drzew i budowli o miękkim brzegu
      float cz = 0.0; for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) cz += texture2D(Z, u + vec2(float(i), float(j)) * 0.28 / M).r; k *= mix(vec3(0.42, 0.45, 0.52), vec3(1.0), cz / 25.0);
      gl_FragColor = vec4(sqrt(clamp(k, 0.0, 1.0)), 1.0); }` });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q); const st = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(st); renderer.xr.enabled = xr; q.geometry.dispose(); mat.dispose();
  return rt.texture;
}

// drobny wzór pod nogami: źdźbła, grudki i kamyki (kafelek; z daleka sam się rozmywa do jednolitego)
function kafelek() {
  const R = 256, c = document.createElement('canvas'); c.width = c.height = R; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, R, R); let a = 5; const los = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const r9 = (f) => { for (const dx of [-R, 0, R]) for (const dy of [-R, 0, R]) { x.save(); x.translate(dx, dy); f(); x.restore(); } };
  for (let i = 0; i < 170; i++) { const px = los() * R, py = los() * R, r = 6 + los() * 18, j = los() < 0.5 ? 40 : 205; r9(() => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${j},${j},${j},0.16)`); g.addColorStop(1, `rgba(${j},${j},${j},0)`); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }); }
  for (let i = 0; i < 2600; i++) { const px = los() * R, py = los() * R, k = los() * 6.28, l = 3 + los() * 9, j = 40 + los() * 190; r9(() => { x.strokeStyle = `rgba(${j},${j},${j * 0.94},0.5)`; x.lineWidth = 0.7 + los() * 0.5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(k) * l * 0.5 + 1, py + Math.sin(k) * l * 0.5, px + Math.cos(k + 0.4) * l, py + Math.sin(k + 0.4) * l); x.stroke(); }); }
  for (let i = 0; i < 60; i++) { const px = los() * R, py = los() * R, r = 0.8 + los() * 2; r9(() => { x.fillStyle = 'rgba(40,40,40,0.5)'; x.beginPath(); x.arc(px + 0.8, py + 0.9, r, 0, 7); x.fill(); x.fillStyle = 'rgba(190,188,182,0.8)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }); }
  // średnia jasność kafelka = 0,5, żeby z daleka nie zmieniał koloru ziemi
  const im = x.getImageData(0, 0, R, R), D = im.data; let s = 0; for (let i = 0; i < D.length; i += 4) s += D[i]; const k = 128 / (s / (D.length / 4)); for (let i = 0; i < D.length; i += 4) for (let q = 0; q < 3; q++) D[i + q] = Math.min(255, D[i + q] * k); x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
export function materialTerenu() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff }), kaf = kafelek();
  m.onBeforeCompile = (s) => {
    s.uniforms.kaf = { value: kaf }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vM; uniform sampler2D kaf;').replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 bz = texture2D(map, vMapUv); float k1 = texture2D(kaf, vM * 0.21).r, k2 = texture2D(kaf, vM.yx * 0.047 + 0.3).r; diffuseColor.rgb *= bz.rgb * bz.rgb * (0.35 + k1 * 1.3) * (0.6 + k2 * 0.8);\n#endif');
  };
  return m;
}

// kol: kolory odbitego nieba (przy horyzoncie, wysoko) i wody (płytka, głęboka)
export function materialWody(dane, MW, MD, kol = ['0.3, 0.42, 0.53', '0.05, 0.13, 0.28', '0.13, 0.15, 0.08', '0.018, 0.055, 0.06'], piana = '0.35') {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), D: { value: dane }, M: { value: new THREE.Vector2(MW, MD) }, t: { value: 0 }, srodek: { value: new THREE.Vector2() } },
    vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vW; varying vec2 vP; uniform vec2 M; varying vec3 vO; void main(){ vec4 q = modelMatrix * vec4(position, 1.0); vW = q.xyz; vP = (position + vec3(0.0)).xz; vec4 mvPosition = viewMatrix * q; vO = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
varying vec2 vP; varying vec3 vO; uniform sampler2D D; uniform vec2 M; uniform float t; uniform vec2 srodek;${SZUM}
    void main(){ vec2 p = vP + srodek; float h = texture2D(D, p / M + 0.5).r, g = -h; if (g < 0.0) discard;
      float od = length(vO); vec2 f = vec2(ns(p * 0.9 + t * 0.5) - ns(p * 0.9 + 9.0 - t * 0.4), ns(p.yx * 1.1 - t * 0.45) - ns(p * 1.3 + 4.0 + t * 0.35)) * 0.1 / (1.0 + od * 0.02); vec3 N = normalize(vec3(f.x, 1.0, f.y)), O = vO / od;
      float fr = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(N, O)), 4.0); vec3 gl = mix(vec3(${kol[2]}), vec3(${kol[3]}), smoothstep(0.0, 1.8, g)); vec3 R = reflect(-O, N); vec3 nb = mix(vec3(${kol[0]}), vec3(${kol[1]}), clamp(R.y * 1.6, 0.0, 1.0));
      vec3 k = mix(gl, nb, fr); k += vec3(1.0, 0.93, 0.78) * pow(max(0.0, dot(R, normalize(vec3(0.45, 1.0, 0.35)))), 180.0) * 1.6; float pi = smoothstep(0.16, 0.02, g + (ns(p * 1.6 + t * 0.2) - 0.5) * 0.12); k = mix(k, vec3(0.6, 0.62, 0.58), pi * ${piana});
      gl_FragColor = vec4(k, clamp(0.35 + g * 0.75 + fr * 0.5, 0.0, 0.96)); 
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }` });
}

// niebo nad polem bitwy (widok żołnierza): gradient, słońce i chmury zapisane w wierzchołkach kopuły
// Chmury i gradient są malowane raz do obrazka (rzut całej kopuły na koło), potem każdy piksel nieba to jeden odczyt.
export function niebo() {
  const g = new THREE.SphereGeometry(1000, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: rt.texture } }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 v; uniform sampler2D t; void main(){ vec3 d = normalize(v), k = texture2D(t, d.xz / (1.0 + d.y) / 2.6 + 0.5).rgb; k *= k;
      float s = max(0.0, dot(d, normalize(vec3(0.45, 1.0, 0.35)))); k += vec3(1.0, 0.9, 0.7) * (pow(s, 900.0) * 2.0 + pow(s, 24.0) * 0.16); gl_FragColor = vec4(k, 1.0);
      #include <colorspace_fragment>
    }` });
  const n = new THREE.Mesh(g, m); n.frustumCulled = false; n.renderOrder = -5;
  n.wypiecz = (renderer) => {
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = position.xy * 1.3; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 u;${SZUM} void main(){ float r = dot(u, u); vec3 d = vec3(2.0 * u.x, 1.0 - r, 2.0 * u.y) / (1.0 + r); float y = max(0.0, d.y); vec3 k = mix(vec3(0.56, 0.69, 0.8), vec3(0.13, 0.29, 0.56), pow(y, 0.55)); vec2 q = d.xz / (y + 0.16) * 1.1; float n = ns(q) * 0.5 + ns(q * 2.1 + 3.0) * 0.27 + ns(q * 4.6) * 0.15 + ns(q * 10.0) * 0.08; float c = smoothstep(0.5, 0.74, n) * smoothstep(0.0, 0.14, y); k = mix(k, mix(vec3(0.62, 0.66, 0.72), vec3(0.98, 0.97, 0.94), smoothstep(0.5, 0.85, n)), c * 0.85); gl_FragColor = vec4(sqrt(k), 1.0); }` });
    const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q); const st = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(st); renderer.xr.enabled = xr; mat.dispose(); q.geometry.dispose();
  };
  return n;
}
