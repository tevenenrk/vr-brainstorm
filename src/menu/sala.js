import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { TRYBY } from './tryby.js';

// Sala menu w VR: karty trybów na łuku, promień z kontrolera albo dłoni, spust / szczypta = wybór.
const W = 512, H = 384, KW = 0.62, KH = KW * H / W, R = 2.1;
// trzy rzędy, pełniejsze u góry — liczone z liczby trybów
const RZEDY = [2, 1, 0].map((k) => Math.floor((TRYBY.length + k) / 3));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function zbuduj(renderer) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0c1016);
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 60); camera.position.set(0, 1.6, 0); scene.add(camera);
  const podloga = new THREE.Mesh(new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 p; void main(){ float r = length(p.xz); vec2 g = abs(fract(p.xz) - 0.5); float k = smoothstep(0.485, 0.5, max(g.x, g.y));
      gl_FragColor = vec4(mix(vec3(0.05, 0.07, 0.10), vec3(0.16, 0.24, 0.34), k * 0.7), 1.0 - smoothstep(3.0, 9.0, r));
      #include <colorspace_fragment>
    }` })); scene.add(podloga);
  { const g = new THREE.BufferGeometry(), a = []; for (let i = 0; i < 500; i++) { const y = Math.random() * 0.95 + 0.03, f = Math.random() * Math.PI * 2, r = Math.sqrt(1 - y * y); a.push(Math.cos(f) * r * 40, y * 40, Math.sin(f) * r * 40); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9ab4d8, size: 0.12, transparent: true, opacity: 0.7 }))); }

  const luk = new THREE.Group(); scene.add(luk);
  const obrazek = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  // karta: obrazek trybu, nazwa i opis łamany na dwa wiersze
  const karty = TRYBY.map((t) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), tex = obrazek(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(KW, KH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    const k = { t, m, stan: '', im: null, na: 0 };
    k.rysuj = (stan) => {
      if (stan === k.stan) return; k.stan = stan; c.clearRect(0, 0, W, H);
      c.fillStyle = stan ? '#2c3d52' : '#1b2531'; rr(c, 4, 4, W - 8, H - 8, 26); c.fill();
      c.save(); rr(c, 4, 4, W - 8, 260, 26); c.clip(); c.fillStyle = t.kolor; c.fillRect(4, 4, W - 8, 240); if (k.im) c.drawImage(k.im, 0, 15, k.im.width, k.im.height - 30, 4, 4, W - 8, 242); c.restore();
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = 'bold 38px system-ui, sans-serif'; c.fillStyle = stan ? '#2c3d52' : '#1b2531'; c.fillRect(4, 246, W - 8, 60); c.fillStyle = '#fff'; c.fillText(stan === 'start' ? 'Wczytuję…' : t.nazwa, 24, 288, W - 48);
      c.fillStyle = '#c2d0de'; c.font = '24px system-ui, sans-serif';
      { const o = window.Jezyk ? window.Jezyk.t(t.opis) : t.opis, w = []; let l = ''; for (const s of o.split(' ')) { if (l && c.measureText(l + ' ' + s).width > W - 50) { w.push(l); l = s; } else l = l ? l + ' ' + s : s; } w.push(l); c.bezTlumaczenia = true; w.slice(0, 2).forEach((x, i) => c.fillText(x, 24, 322 + i * 30, W - 48)); c.bezTlumaczenia = false; }
      if (stan) { c.lineWidth = 8; c.strokeStyle = stan === 'start' ? '#7dffb0' : '#ffd27a'; rr(c, 6, 6, W - 12, H - 12, 24); c.stroke(); }
      tex.needsUpdate = true;
    };
    k.stan = '-'; k.rysuj('');
    const im = new Image(); im.onload = () => { k.im = im; const s = k.stan; k.stan = '-'; k.rysuj(s); }; im.src = `./assets/menu/${t.id}.jpg`;
    luk.add(m); return k;
  });
  let i = 0; RZEDY.forEach((n, w) => { for (let j = 0; j < n; j++, i++) { const k = karty[i]; if (!k) return; const a = (j - (n - 1) / 2) * 0.325; k.m.position.set(Math.sin(a) * R, 0.52 - w * 0.53, -Math.cos(a) * R); k.m.rotation.y = -a; k.dom = k.m.position.clone(); } });
  { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c = cv.getContext('2d'); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 60px system-ui, sans-serif'; c.fillText('Menu główne', 512, 60);
    c.fillStyle = '#b6c4d2'; c.font = '30px system-ui, sans-serif'; c.fillText('Wskaż tryb promieniem i naciśnij spust albo złącz palce', 512, 108);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.1875), new THREE.MeshBasicMaterial({ map: obrazek(cv), transparent: true, toneMapped: false })); m.position.set(0, 0.93, -R); luk.add(m); }
  luk.position.y = 1.45;

  // promienie z kontrolerów / dłoni
  const ray = new THREE.Raycaster(), M = new THREE.Matrix4(); let wybrano = null, kamY = 0;
  const rece = [0, 1].map((n) => {
    const c = renderer.xr.getController(n), g = renderer.xr.getControllerGrip(n);
    const linia = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffd27a })); c.add(linia);
    const kropka = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a })); kropka.visible = false; scene.add(kropka);
    g.add(new XRControllerModelFactory().createControllerModel(g)); scene.add(c, g);
    const h = { c, linia, kropka, zr: null, cel: null };
    c.addEventListener('connected', (e) => { h.zr = e.data; }); c.addEventListener('disconnected', () => { h.zr = null; h.cel = null; kropka.visible = false; });
    c.addEventListener('selectstart', () => { if (h.cel) wybierz(h.cel); });
    return h;
  });
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.5));
  function wybierz(k) {
    if (wybrano) return; wybrano = k; k.rysuj('start');
    setTimeout(() => { location.href = './' + k.t.strona; }, 120);      // krótko, żeby zdążył się pokazać napis „Wczytuję…”
  }
  const siatki = karty.map((k) => k.m);
  function klatka(dt) {
    // karty na wysokości oczu (siedząc i stojąc)
    if (renderer.xr.isPresenting) { const y = renderer.xr.getCamera().position.y; if (y > 0.5 && !kamY) { kamY = y; luk.position.y = Math.max(1.0, y - 0.15); } }
    for (const h of rece) {
      if (!h.zr) { h.linia.visible = false; continue; }
      h.linia.visible = true; M.identity().extractRotation(h.c.matrixWorld);
      ray.ray.origin.setFromMatrixPosition(h.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(M);
      const t = ray.intersectObjects(siatki, false)[0];
      const nowa = t ? karty[siatki.indexOf(t.object)] : null;
      if (nowa && nowa !== h.cel) h.zr.gamepad?.hapticActuators?.[0]?.pulse?.(0.25, 20);
      h.cel = nowa; h.linia.scale.z = t ? t.distance : 3; h.kropka.visible = !!t; if (t) h.kropka.position.copy(t.point);
    }
    for (const k of karty) {
      const on = rece.some((h) => h.cel === k); if (k !== wybrano) k.rysuj(on ? 'nad' : '');
      k.na += ((on || k === wybrano ? 1 : 0) - k.na) * Math.min(1, dt * 12);
      k.m.position.copy(k.dom).multiplyScalar(1 - 0.06 * k.na).setY(k.dom.y); k.m.scale.setScalar(1 + 0.04 * k.na);
    }
  }
  return { scene, camera, klatka, karty, wybierz, luk };
}

export async function pokaz(sesja, gdzie) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
  gdzie.replaceChildren(renderer.domElement);
  const s = zbuduj(renderer), zegar = new THREE.Clock();
  renderer.setAnimationLoop(() => { s.klatka(Math.min(0.05, zegar.getDelta())); renderer.render(s.scene, s.camera); });
  sesja.addEventListener('end', () => { renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); gdzie.replaceChildren(); });
  await renderer.xr.setSession(sesja);
  return s;
}
