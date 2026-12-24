import * as THREE from 'three';

// Wspólne przyspieszenia dla wszystkich trybów (wystarczy zaimportować).

// Położenie słuchacza i dźwięków trójwymiarowych: three.js przelicza je przy każdym odświeżeniu sceny (nawet 2–3 razy na klatkę).
// Tu najwyżej co 40 ms; przejścia i tak są wygładzane, więc różnicy nie słychać.
for (const K of [THREE.AudioListener, THREE.PositionalAudio]) {
  const stare = K.prototype.updateMatrixWorld, zwykle = THREE.Object3D.prototype.updateMatrixWorld;
  K.prototype.updateMatrixWorld = function (f) { const t = performance.now(); if (this._ostatnio !== undefined && t - this._ostatnio < 40 && t >= this._ostatnio) { zwykle.call(this, f); return; } this._ostatnio = t; stare.call(this, f); };
}

// Karta graficzna uczy się rysować każdy rodzaj materiału przy pierwszym użyciu i wtedy obraz potrafi przyciąć.
// Tu dzieje się to z wyprzedzeniem, także dla rzeczy jeszcze ukrytych.
export function rozgrzej(renderer, scena, kamera) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) { try { renderer.compile(scena, kamera); } catch (e) { console.warn('rozgrzewka', e.message); } return Promise.resolve(); }
  try { return Promise.resolve(renderer.compileAsync(scena, kamera)).catch(() => {}); } catch (e) { console.warn('rozgrzewka', e.message); return Promise.resolve(); }
}
