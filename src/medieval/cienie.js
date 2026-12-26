import * as THREE from 'three';

// Cienie ludzi i koni: miękkie plamy na ziemi, wszystkie jednym poleceniem rysowania. Zastępują liczoną co klatkę mapę cieni całej makiety,
// która podwajała pracę gogli. Plama sama układa się na zboczu — wysokość ziemi czyta z mapy wysokości.
const ILE = 1400;
export class Cienie {
  constructor(dane, MW, MD, slonce) {
    this.sl = slonce; this.kat = Math.atan2(slonce.x, slonce.y); this.n = 0;
    const g = new THREE.InstancedBufferGeometry(), kw = new THREE.PlaneGeometry(2, 2, 2, 2); g.setAttribute('position', kw.attributes.position); g.setIndex(kw.index);
    const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(ILE * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a = at('iA', 4); this.b = at('iB', 2);
    this.uni = { D: { value: dane }, M: { value: new THREE.Vector2(MW, MD) }, wznies: { value: 0.35 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `#include <fog_pars_vertex>
        attribute vec4 iA; attribute vec2 iB; uniform sampler2D D; uniform vec2 M; uniform float wznies; varying vec2 u; varying float moc;
        void main(){ u = position.xy; moc = iB.y; float s = sin(iB.x), c = cos(iB.x); vec2 q = position.xy * iA.zw, p = iA.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
          vec4 mvPosition = modelViewMatrix * vec4(p.x, texture2D(D, p / M + 0.5).r + wznies, p.y, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `#include <fog_pars_fragment>
        varying vec2 u; varying float moc; void main(){ float a = 1.0 - smoothstep(0.25, 1.0, length(u)); if (a < 0.01) discard; gl_FragColor = vec4(0.015, 0.02, 0.03, a * moc); }` });
    this.siatka = new THREE.Mesh(g, m); this.siatka.frustumCulled = false; this.siatka.renderOrder = 2; g.instanceCount = 0;
  }
  zacznij() { this.n = 0; }
  // środek plamy, pół szerokości, pół długości, kierunek długości (jak yaw), krycie
  plama(x, z, sz, dl, kat, moc) { const n = this.n; if (n >= ILE) return; this.n++; const A = this.a.array, B = this.b.array; A[n * 4] = x; A[n * 4 + 1] = z; A[n * 4 + 2] = sz; A[n * 4 + 3] = dl; B[n * 2] = kat; B[n * 2 + 1] = moc; }
  // ktoś stojący: cień odchodzi od stóp w stronę przeciwną do słońca
  stoi(x, z, h, sz) { const s = this.sl, l = h * 0.5; this.plama(x - s.x * l * 0.85, z - s.y * l * 0.85, sz, l * Math.hypot(s.x, s.y) + sz, this.kat, 0.62); }
  koniec(wznies) { this.uni.wznies.value = wznies; const n = this.n; this.siatka.geometry.instanceCount = n; this.siatka.visible = n > 0; if (n) for (const a of [this.a, this.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}
