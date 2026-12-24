import * as THREE from 'three';
const EN = window.Jezyk?.jezyk === 'en';

import { zrob } from './dzwieki.js';

// Dźwięki kostuchy: kroki, oddech, bicie serca, burza, świst kosy, głos „Już czas”, szepty, chór i ryk piekła.
const rnd = (a, b) => a + Math.random() * (b - a);

export class ReaperAudio {
  constructor(camera, scene) {
    this.listener = new THREE.AudioListener();
    camera.add(this.listener);
    const ctx = this.ctx = this.listener.context;
    // dźwięki powstają po kolei w osobnym wątku, żeby nie zatrzymać obrazu przy wczytywaniu
    this.steps = []; const ZAD = [0, 1, 2].map((i) => ['stepBuf', [i], (b) => { this.steps[i] = b; }]);
    // wspólny pogłos: do niego trafia część każdego dźwięku z pokoju
    this.wet = ctx.createGain(); this.wet.gain.value = 0.35; this.konw = ctx.createConvolver(); this.wet.connect(this.konw); this.konw.connect(this.listener.getInput()); this.sala = {}; this.miejsce = '';
    const pos = (wet = 1) => { const a = new THREE.PositionalAudio(this.listener); a.setRefDistance(1.2); a.setRolloffFactor(1.1); a.setDistanceModel('inverse'); scene.add(a); if (wet) a.gain.connect(this.wet); return a; }, zwy = () => new THREE.Audio(this.listener), pet = (k, n, fn) => { const a = this[k] = zwy(); a.setLoop(true); a.setVolume(0); ZAD.push([fn, [], (b) => a.setBuffer(b)]); };
    const daj = (k, fn) => ZAD.push([fn, [], (b) => { this[k] = b; }]);
    daj('heartB', 'heartBuf'); daj('whooshB', 'whooshBuf'); daj('slashB', 'slashBuf'); daj('igniteB', 'igniteBuf'); daj('creakB', 'creakBuf');
    ZAD.push(['poglos', [0.9, 0.35], (b) => { this.sala.pokoj = b; this.w('pokoj', 0.3); }]);
    this.stepSrc = [pos(), pos(), pos()]; this.si = 0;
    this.creakSrc = pos(); this.voiceSrc = pos(); this.voiceSrc.setRefDistance(2);
    this.whooshSrc = pos(); this.oddSrc = pos(); this.szurSrc = pos(); this.tykSrc = pos(); this.tykSrc.setLoop(true); this.tykSrc.setVolume(0); this.grzSrc = zwy(); this.lanSrc = zwy();
    this.heart = zwy(); this.slash = zwy(); this.slash.gain.connect(this.wet);
    pet('drone', 0, 'droneBuf');
    this.fireSrc = pos(0); this.fireSrc.setLoop(true); this.fireSrc.setVolume(0); this.fireSrc.setRefDistance(1.5); ZAD.push(['fireBuf', [], (b) => this.fireSrc.setBuffer(b)], ['tykBuf', [], (b) => this.tykSrc.setBuffer(b)]);
    daj('oddB', 'oddechBuf'); daj('szurB', 'szurBuf'); daj('grzB', 'grzmotBuf'); pet('wiatr', 0, 'wiatrBuf'); pet('szept', 0, 'szeptyBuf');
    ZAD.push(['poglos', [3.8, 0.6], (b) => { this.sala.hala = b; }]);
    this.igniteSrc = pos();
    pet('pad', 0, 'padBuf'); daj('chimeB', 'chimeBuf'); this.chime = zwy(); this.chime.gain.connect(this.wet);
    daj('clinkB', 'clinkBuf'); this.clink1 = zwy(); this.clink1.gain.connect(this.wet); daj('lanB', 'lancBuf'); this.lanSrc.gain.connect(this.wet); pet('chor', 0, 'chorBuf'); pet('pieklo', 0, 'piekloBuf'); this.chor.gain.connect(this.wet); this.szept.gain.connect(this.wet);
    const wez = (D) => { const b = ctx.createBuffer(D.length, D[0].length, ctx.sampleRate); D.forEach((d, k) => b.copyToChannel(d, k)); return b; }; let zost = ZAD.length; const jest = (i, D) => { ZAD[i][2](wez(D)); if (--zost === 0) { this.gotowe = true; W?.terminate(); } };
    let W = null; const sam = (i = 0) => { if (i >= ZAD.length) return; jest(i, zrob(ZAD[i][0], ctx.sampleRate, ZAD[i][1])); setTimeout(() => sam(i + 1), 40); };
    try { W = new Worker(new URL('./dzwieki.js', import.meta.url), { type: 'module' }); W.onmessage = (e) => jest(e.data.id, e.data.D); W.onerror = () => { W.terminate(); W = null; if (zost === ZAD.length) sam(); }; ZAD.forEach(([nazwa, arg], id) => W.postMessage({ id, nazwa, sr: ctx.sampleRate, arg })); } catch { W = null; sam(); }
    this.wiatrLevel = this.szeptLevel = this.chorLevel = this.piekloLevel = this.tykLevel = 0; this.oddT = 0; this.oddechy = 0;
    this.fireLevel = 0; this.padLevel = 0;
    this.heartT = 0; this.bpm = 0; this.droneLevel = 0;
    this.voiceB = null;
    fetch(EN ? './assets/reaper/its_time.mp3' : './assets/reaper/juz_czas.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((a) => ctx.decodeAudioData(a)).then((b) => { this.voiceB = b; }).catch(() => {});
  }
  get ready() { return this.ctx.state === 'running'; }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume(); }
  at(a, p, buf, vol, rate = 1) {
    if (!this.ready || !buf) return;
    if (a.isPlaying) a.stop();
    a.setBuffer(buf); a.setVolume(vol); a.playbackRate = rate;
    a.position.copy(p); a.updateMatrixWorld(); a.play();
  }
  // gdzie jesteśmy: mały pokój albo ogromna przestrzeń
  w(m, ile) { if (this.miejsce !== m && this.sala[m]) { this.miejsce = m; this.konw.buffer = this.sala[m]; } this.wet.gain.setTargetAtTime(ile, this.ctx.currentTime, 0.1); }
  oddech(p, vol = 1) { this.at(this.oddSrc, p, this.oddB, vol * 1.5, rnd(0.78, 0.9)); }
  szur(p, vol = 1) { this.at(this.szurSrc, p, this.szurB, vol * 0.35, rnd(0.8, 1.05)); }
  raz(a, buf, vol, rate = 1) { if (!this.ready || !buf) return; if (a.isPlaying) a.stop(); a.setBuffer(buf); a.setVolume(vol); a.playbackRate = rate; a.play(); }
  grzmot() { clearTimeout(this.grzT); this.grzT = setTimeout(() => this.raz(this.grzSrc, this.grzB, 0.5, rnd(0.8, 1.05)), 500 + Math.random() * 1100); }
  lancuch(vol = 0.35) { this.raz(this.lanSrc, this.lanB, vol, rnd(0.9, 1.15)); }
  step(p, vol = 1) { this.at(this.stepSrc[this.si = (this.si + 1) % 3], p, this.steps[(Math.random() * 3) | 0], vol * 1.6, rnd(0.9, 1.05)); }
  creak(p) { this.at(this.creakSrc, p, this.creakB, 1.1); }
  whoosh(p) { this.at(this.whooshSrc, p, this.whooshB, 1.6); }
  cut() { if (!this.ready || !this.slashB) return; if (this.slash.isPlaying) this.slash.stop(); this.slash.setBuffer(this.slashB); this.slash.setVolume(1.2); this.slash.play(); }
  // "Już czas" — nagranie, a jeśli go brak: syntezator mowy przeglądarki
  voice(p) {
    if (this.voiceB) { this.at(this.voiceSrc, p, this.voiceB, 2.2, 0.94); return 'file'; }
    try {
      const u = new SpeechSynthesisUtterance(EN ? 'It is time.' : 'Już czas.');
      u.lang = EN ? 'en-GB' : 'pl-PL'; u.pitch = 0.1; u.rate = 0.55; u.volume = 1;
      const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith(EN ? 'en' : 'pl'));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
      return 'tts';
    } catch { return 'none'; }
  }
  ignite(p) { this.at(this.igniteSrc, p, this.igniteB, 1.6); }
  clink(left) { if (!this.ready || !this.clinkB) return; if (Math.random() < 0.6) this.lancuch(0.16); const a = this.clink1; if (a.isPlaying) a.stop(); a.setBuffer(this.clinkB); a.setVolume(0.6); a.playbackRate = left ? 1.15 + Math.random() * 0.1 : 0.55 + Math.random() * 0.08; a.play(); }
  glare() { if (!this.ready || !this.chimeB) return; if (this.chime.isPlaying) this.chime.stop(); this.chime.setBuffer(this.chimeB); this.chime.setVolume(0.9); this.chime.play(); }
  setFirePos(p) { this.fireSrc.position.copy(p); this.fireSrc.updateMatrixWorld(); }
  update(dt) {
    if (!this.ready) return;
    const loop = (a, lv, k) => { if (!a.buffer) return; if (lv > 0.001 && !a.isPlaying) a.play(); if (a.isPlaying) { a.setVolume(lv * k); if (lv <= 0.001) a.stop(); } };
    loop(this.fireSrc, this.fireLevel, 1.3);
    loop(this.pad, this.padLevel, 0.35);
    // poziomy tła zmieniają się łagodnie
    const G = this.glad ??= {}; for (const [k, a, v] of [['wiatr', this.wiatr, 0.5], ['szept', this.szept, 0.55], ['chor', this.chor, 0.7], ['pieklo', this.pieklo, 0.8], ['tyk', this.tykSrc, 0.5]]) { const c = this[k + 'Level']; G[k] = (G[k] || 0) + (c - (G[k] || 0)) * Math.min(1, dt * 1.6); if (c === 0 && G[k] < 0.004) G[k] = 0; loop(a, G[k], v); }
    if (this.bpm > 0 && this.heartB) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 60 / this.bpm;
        if (this.heart.isPlaying) this.heart.stop();
        this.heart.setBuffer(this.heartB); this.heart.setVolume(0.35 + 0.5 * Math.min(1, (this.bpm - 60) / 90)); this.heart.play();
      }
    }
    if (this.droneLevel > 0.001 && this.drone.buffer && !this.drone.isPlaying) this.drone.play();
    if (this.drone.isPlaying) this.drone.setVolume(this.droneLevel * 0.55);
  }
  silence() {
    this.bpm = 0; this.droneLevel = 0;
    this.fireLevel = 0; this.padLevel = 0; this.wiatrLevel = this.szeptLevel = this.chorLevel = this.piekloLevel = this.tykLevel = 0; this.glad = {}; clearTimeout(this.grzT);
    for (const a of [this.oddSrc, this.szurSrc, this.tykSrc, this.grzSrc, this.lanSrc, this.wiatr, this.szept, this.chor, this.pieklo, this.drone, this.heart, ...this.stepSrc, this.creakSrc, this.voiceSrc, this.whooshSrc, this.fireSrc, this.igniteSrc, this.pad, this.chime]) if (a.isPlaying) a.stop();
    try { speechSynthesis.cancel(); } catch { /* brak */ }
  }
}
