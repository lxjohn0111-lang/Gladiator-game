import * as THREE from 'three';
import { clamp, rand, pick, smooth } from './utils.js';

// Fully procedural audio: every sound is synthesized at runtime (no files).
const FORMANTS = {
  a: [800, 1150, 2900], e: [400, 2000, 2550], i: [300, 2200, 2950],
  o: [450, 800, 2830], u: [325, 700, 2530], ae: [660, 1700, 2400],
};
// D phrygian dominant - ancient, martial colour
const SCALE = [0, 1, 4, 5, 7, 8, 10];
const ROOT = 73.42; // D2
const note = (deg, oct = 0) => {
  const n = SCALE.length;
  const o = Math.floor(deg / n);
  const d = ((deg % n) + n) % n;
  return ROOT * Math.pow(2, (SCALE[d] + 12 * (o + oct)) / 12);
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.vol = { master: 0.8, music: 0.55, sfx: 1 };
    this.muted = false;
    this.paused = false;
    this.L = new THREE.Vector3();
    this.Lr = new THREE.Vector3(1, 0, 0);
    this.intensity = 0;
    this.targetIntensity = 0;
    this.bpm = 96;
    this.crowdLevel = 0.2;
    this.chant = false;
    this._steps = 0;
    this._lastStep = {};
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try { ctx = this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.22;
    this.master.connect(this.comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicLP = ctx.createBiquadFilter();
    this.musicLP.type = 'lowpass';
    this.musicLP.frequency.value = 18000;
    this.musicBus.connect(this.musicLP).connect(this.master);
    this.crowdBus = ctx.createGain();
    this.crowdBus.connect(this.master);
    // stadium reverb
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.6, 2.4);
    this.revSend = ctx.createGain();
    this.revSend.gain.value = 0.9;
    this.revSend.connect(this.reverb).connect(this.master);

    this.noiseBuf = this._noiseBuffer(2.5, 'white');
    this.brownBuf = this._noiseBuffer(3, 'brown');
    this._applyVolumes();
    this._startSwoosh();
    this._startCrowd();
    this._startMusic();
    this.ready = true;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
      }
    }
    return buf;
  }

  _noiseBuffer(seconds, kind) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return buf;
  }

  setVolumes(master, music, sfx) {
    this.vol.master = master; this.vol.music = music; this.vol.sfx = sfx;
    this._applyVolumes();
  }

  setMuted(m) { this.muted = m; this._applyVolumes(); }

  setPaused(p) {
    this.paused = p;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicLP.frequency.setTargetAtTime(p ? 700 : 18000, t, 0.15);
    this.sfx.gain.setTargetAtTime(p ? 0.0 : this.vol.sfx, t, 0.05);
  }

  _applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.paused ? 0 : this.vol.sfx, t, 0.05);
    this.crowdBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  setListener(pos, right) { this.L.copy(pos); this.Lr.copy(right); }

  get t() { return this.ctx.currentTime; }

  // ---------- routing helpers ----------
  _out(pos, vol = 1, rev = 0.25, bus) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let pan = 0;
    if (pos) {
      const dx = pos.x - this.L.x, dy = pos.y - this.L.y, dz = pos.z - this.L.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      vol *= 1 / (1 + d * 0.11);
      if (d > 0.01) pan = clamp((dx * this.Lr.x + dz * this.Lr.z) / d, -1, 1) * 0.75;
    }
    g.gain.value = vol;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(bus || this.sfx);
    if (rev > 0) {
      const s = ctx.createGain();
      s.gain.value = rev;
      p.connect(s);
      s.connect(this.revSend);
    }
    return g;
  }

  _noise(t, dur, out, type, freq, q = 1, gain = 1, attack = 0.002, buf) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf || this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    if (dur > src.buffer.duration - 0.3) src.loop = true;
    const off = src.loop ? Math.random() * 0.5 : Math.random() * (src.buffer.duration - dur - 0.1);
    src.start(t, Math.max(0, off), dur + 0.05);
    return { src, f, g };
  }

  _osc(t, type, f0, f1, dur, out, gain = 1, attack = 0.003, curve = 'exp') {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) {
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      else o.frequency.linearRampToValueAtTime(f1, t + dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return { o, g };
  }

  // ---------- continuous blade swoosh ----------
  _startSwoosh() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.swF = ctx.createBiquadFilter();
    this.swF.type = 'bandpass';
    this.swF.frequency.value = 400;
    this.swF.Q.value = 1.2;
    this.swG = ctx.createGain();
    this.swG.gain.value = 0;
    this.whF = ctx.createBiquadFilter();
    this.whF.type = 'bandpass';
    this.whF.Q.value = 9;
    this.whF.frequency.value = 1000;
    this.whG = ctx.createGain();
    this.whG.gain.value = 0;
    src.connect(this.swF).connect(this.swG).connect(this.sfx);
    src.connect(this.whF).connect(this.whG).connect(this.sfx);
    src.start();
  }

  setSwoosh(speed, weight = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const a = smooth(clamp((speed - 3) / 14, 0, 1));
    this.swG.gain.setTargetAtTime(a * 0.55, t, 0.025);
    this.swF.frequency.setTargetAtTime((220 + speed * 42) / Math.sqrt(weight), t, 0.03);
    const w = smooth(clamp((speed - 9) / 14, 0, 1));
    this.whG.gain.setTargetAtTime(w * 0.12, t, 0.03);
    this.whF.frequency.setTargetAtTime((700 + speed * 38) / Math.sqrt(weight), t, 0.03);
  }

  // ---------- crowd ----------
  _startCrowd() {
    const ctx = this.ctx;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.0;
    this.crowdGain.connect(this.crowdBus);
    const rs = ctx.createGain();
    rs.gain.value = 0.5;
    this.crowdGain.connect(rs).connect(this.revSend);
    this.crowdBands = [];
    const bands = [[380, 1.1, 0.9], [850, 1.3, 0.7], [1700, 1.6, 0.35], [3000, 2, 0.12]];
    for (const [f, q, lvl] of bands) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.playbackRate.value = rand(0.92, 1.08);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = lvl * 0.3;
      src.connect(bp).connect(g).connect(this.crowdGain);
      src.start(0, Math.random());
      this.crowdBands.push({ g, bp, lvl, f, ph: Math.random() * 10 });
    }
  }

  updateCrowd(dt, level) {
    if (!this.ready) return;
    this.crowdLevel = level;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.12 + level * 0.5, t, 0.4);
    for (const b of this.crowdBands) {
      b.ph += dt * (0.6 + Math.random() * 0.3);
      const m = 0.75 + 0.25 * Math.sin(b.ph) * Math.sin(b.ph * 0.37);
      b.g.gain.setTargetAtTime(b.lvl * 0.3 * m * (0.7 + level * 0.6), t, 0.2);
      b.bp.frequency.setTargetAtTime(b.f * (0.9 + level * 0.25), t, 0.5);
    }
    // random individual shouts give the crowd texture
    if (Math.random() < dt * (0.6 + level * 4)) this._crowdShout(level);
  }

  _crowdShout(level) {
    const pos = new THREE.Vector3(rand(-30, 30), 8, rand(-30, 30));
    this.voice({
      pos, f0: rand(110, 260), f1: rand(90, 240), dur: rand(0.25, 0.6), vowel: pick(['a', 'o', 'e', 'ae']),
      vowel2: pick(['a', 'o', 'u']), vol: 0.05 + level * 0.07, rev: 0.9, bus: this.crowdBus,
    });
  }

  cheer(amount = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.5 * amount + 0.15, 0.8, this.crowdBus);
    const n = this._noise(t, 2.2 + amount * 1.5, out, 'bandpass', 900, 0.6, 1, 0.25);
    n.f.frequency.setValueAtTime(700, t);
    n.f.frequency.linearRampToValueAtTime(1500, t + 0.4);
    n.f.frequency.linearRampToValueAtTime(1000, t + 2);
    const n2 = this._noise(t, 1.8 + amount, out, 'bandpass', 2400, 1.2, 0.4, 0.3);
    n2.f.frequency.linearRampToValueAtTime(3000, t + 0.5);
    const voices = Math.floor(6 + amount * 10);
    for (let i = 0; i < voices; i++) {
      const pos = new THREE.Vector3(rand(-30, 30), 8, rand(-30, 30));
      setTimeout(() => this.voice({
        pos, f0: rand(140, 300), f1: rand(160, 340), dur: rand(0.3, 0.8), vowel: pick(['a', 'e', 'ae']), vowel2: 'a',
        vol: 0.06 + amount * 0.04, rev: 0.9, bus: this.crowdBus,
      }), rand(0, 700));
    }
    this.applause(1 + amount, 0.25 * amount);
  }

  applause(dur = 2, vol = 0.3) {
    if (!this.ready) return;
    const t0 = this.t;
    const out = this._out(null, vol, 0.7, this.crowdBus);
    const count = Math.floor(dur * 90);
    for (let i = 0; i < count; i++) {
      const tt = t0 + Math.random() * dur * (Math.random() < 0.7 ? 0.6 : 1);
      this._noise(tt, 0.02, out, 'bandpass', rand(1500, 4000), 1.5, rand(0.3, 1));
    }
  }

  boo() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.5, 0.8, this.crowdBus);
    const n = this._noise(t, 2.6, out, 'bandpass', 320, 2, 1, 0.4);
    n.f.frequency.linearRampToValueAtTime(260, t + 2.5);
    for (let i = 0; i < 12; i++) {
      const pos = new THREE.Vector3(rand(-30, 30), 8, rand(-30, 30));
      setTimeout(() => this.voice({
        pos, f0: rand(95, 150), f1: rand(80, 120), dur: rand(0.9, 1.6), vowel: 'o', vowel2: 'u', vol: 0.08, rev: 0.9, bus: this.crowdBus,
      }), rand(0, 500));
    }
  }

  gasp() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.45, 0.8, this.crowdBus);
    const n = this._noise(t, 0.7, out, 'bandpass', 1400, 1.2, 1, 0.12);
    n.f.frequency.linearRampToValueAtTime(2200, t + 0.3);
    for (let i = 0; i < 8; i++) {
      const pos = new THREE.Vector3(rand(-30, 30), 8, rand(-30, 30));
      this.voice({ pos, f0: rand(180, 320), f1: rand(260, 400), dur: 0.35, vowel: 'o', vowel2: 'a', vol: 0.05, rev: 0.9, bus: this.crowdBus, breath: 0.6 });
    }
  }

  chantHit() {
    // "HEY!" chant that locks to the music when the crowd is frenzied
    if (!this.ready) return;
    for (let i = 0; i < 9; i++) {
      const pos = new THREE.Vector3(rand(-30, 30), 8, rand(-30, 30));
      this.voice({ pos, f0: rand(120, 190), f1: rand(100, 160), dur: 0.22, vowel: 'e', vowel2: 'ae', vol: 0.07, rev: 0.9, bus: this.crowdBus });
    }
  }

  // ---------- voices ----------
  voice({ pos = null, f0 = 130, f1 = 110, dur = 0.3, vowel = 'a', vowel2 = null, vol = 0.4, rev = 0.3, bus = null, breath = 0.15, vibrato = 0, rough = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = this._out(pos, vol, rev, bus);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(1, t + Math.min(0.04, dur * 0.2));
    env.gain.setValueAtTime(1, t + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(out);
    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(f0, t);
    src.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    if (vibrato > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 6;
      const lg = ctx.createGain();
      lg.gain.value = vibrato;
      lfo.connect(lg).connect(src.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const ng = ctx.createGain();
    ng.gain.value = breath;
    n.connect(ng);
    const F = FORMANTS[vowel], F2 = FORMANTS[vowel2 || vowel];
    const gains = [1, 0.55, 0.25];
    for (let i = 0; i < 3; i++) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 9 + i * 2;
      bp.frequency.setValueAtTime(F[i], t);
      bp.frequency.linearRampToValueAtTime(F2[i], t + dur);
      const g = ctx.createGain();
      g.gain.value = gains[i] * 3;
      src.connect(bp);
      ng.connect(bp);
      bp.connect(g).connect(env);
    }
    if (rough > 0) {
      const sh = ctx.createWaveShaper();
      const c = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * (1 + rough * 6)); }
      sh.curve = c;
      const g = ctx.createGain();
      g.gain.value = 0.25 * rough;
      src.connect(sh).connect(g).connect(env);
    }
    src.start(t);
    src.stop(t + dur + 0.05);
    n.start(t, Math.random(), dur + 0.05);
  }

  grunt(pos, pitch = 1) { this.voice({ pos, f0: rand(105, 135) * pitch, f1: rand(80, 100) * pitch, dur: rand(0.16, 0.26), vowel: 'a', vowel2: 'o', vol: 0.5, rough: 0.3 }); }
  pain(pos, pitch = 1) { this.voice({ pos, f0: rand(160, 210) * pitch, f1: rand(120, 160) * pitch, dur: rand(0.22, 0.34), vowel: 'e', vowel2: 'a', vol: 0.55, rough: 0.4, vibrato: 4 }); }
  death(pos, pitch = 1) { this.voice({ pos, f0: rand(190, 240) * pitch, f1: rand(70, 95) * pitch, dur: rand(0.8, 1.2), vowel: 'a', vowel2: 'o', vol: 0.6, rough: 0.5, vibrato: 8 }); }
  roar(pos) { this.voice({ pos, f0: 95, f1: 62, dur: 1.4, vowel: 'a', vowel2: 'o', vol: 0.9, rough: 1, vibrato: 5, rev: 0.6 }); this.rumble(0.8, 0.4); }
  beg(pos) { this.voice({ pos, f0: 210, f1: 170, dur: 0.9, vowel: 'i', vowel2: 'e', vol: 0.45, vibrato: 12 }); }
  playerPain() { this.voice({ f0: rand(140, 170), f1: rand(100, 120), dur: 0.25, vowel: 'a', vowel2: 'u', vol: 0.4, rough: 0.6 }); }
  playerEffort() { this.voice({ f0: rand(120, 140), f1: rand(90, 105), dur: 0.14, vowel: 'a', vowel2: 'o', vol: 0.22, rough: 0.3, breath: 0.6 }); }
  howl(pos) { this.voice({ pos, f0: 420, f1: 640, dur: 1.4, vowel: 'u', vowel2: 'o', vol: 0.4, vibrato: 10, rev: 0.7 }); }
  snarl(pos) { this.voice({ pos, f0: 140, f1: 120, dur: 0.4, vowel: 'a', vowel2: 'ae', vol: 0.4, rough: 1, breath: 0.8 }); }

  // ---------- combat ----------
  clang(strength = 1, pos = null, pitch = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.35 + strength * 0.35, 0.45);
    const base = rand(420, 760) * pitch;
    const ratios = [1, 2.32, 3.86, 5.41, 7.13, 8.9];
    ratios.forEach((r, i) => {
      this._osc(t, 'sine', base * r * rand(0.985, 1.015), null, (0.5 + strength * 0.9) / (1 + i * 0.4), out, (0.35 / (i + 1)) * (i === 1 ? 1.5 : 1), 0.001);
    });
    this._noise(t, 0.06, out, 'highpass', 3000, 0.7, 0.9);
    this._noise(t, 0.25, out, 'bandpass', 5200, 3, 0.25 * strength, 0.004);
  }

  parry() {
    if (!this.ready) return;
    this.clang(1.6, null, 1.15);
    const t = this.t;
    const out = this._out(null, 0.5, 0.6);
    this._osc(t, 'sine', 1800, 2400, 0.5, out, 0.15, 0.002);
    this._osc(t, 'triangle', 90, 50, 0.35, out, 0.6, 0.002);
  }

  thudWood(strength = 1, pos = null) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.5 + strength * 0.3, 0.3);
    this._osc(t, 'triangle', 190, 90, 0.18, out, 0.8);
    this._noise(t, 0.12, out, 'bandpass', 700, 1.5, 0.8);
    this._noise(t, 0.05, out, 'highpass', 2500, 0.7, 0.3);
  }

  flesh(strength = 1, pos = null, cut = true) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.55 + strength * 0.4, 0.2);
    this._osc(t, 'sine', 130, 42, 0.22, out, 0.9 * Math.min(1.4, strength), 0.002);
    const sq = this._noise(t, 0.18, out, 'bandpass', 900, 2.5, 0.9);
    sq.f.frequency.exponentialRampToValueAtTime(260, t + 0.16);
    if (cut) this._noise(t, 0.09, out, 'highpass', 2600, 0.8, 0.5 * strength);
    if (strength > 0.9) this.bone(pos, strength);
  }

  bone(pos, strength = 1) {
    if (!this.ready) return;
    const t0 = this.t;
    const out = this._out(pos, 0.35 * strength, 0.2);
    for (let i = 0; i < 6; i++) this._noise(t0 + Math.random() * 0.06, 0.02, out, 'bandpass', rand(1200, 2600), 5, rand(0.5, 1));
  }

  splatter(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.35, 0.15);
    for (let i = 0; i < 4; i++) {
      const n = this._noise(t + i * 0.06 + Math.random() * 0.03, 0.12, out, 'bandpass', rand(500, 900), 3, 0.7);
      n.f.frequency.exponentialRampToValueAtTime(220, t + i * 0.06 + 0.1);
    }
  }

  whoosh(pos, strength = 1, pitch = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.25 + strength * 0.3, 0.15);
    const n = this._noise(t, 0.3, out, 'bandpass', 400 * pitch, 1.4, 1, 0.08);
    n.f.frequency.exponentialRampToValueAtTime(1300 * pitch, t + 0.22);
  }

  glint(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.25, 0.5);
    this._osc(t, 'sine', 2600, 3400, 0.35, out, 0.25, 0.002);
    this._noise(t, 0.2, out, 'bandpass', 6000, 4, 0.3, 0.01);
  }

  kick(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.8, 0.25);
    this._osc(t, 'sine', 95, 45, 0.25, out, 1);
    this._noise(t, 0.1, out, 'lowpass', 700, 0.8, 0.9);
  }

  dash() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.4, 0.1);
    const n = this._noise(t, 0.28, out, 'bandpass', 380, 1.2, 1, 0.03);
    n.f.frequency.exponentialRampToValueAtTime(1500, t + 0.25);
    this.footstep(1.4);
  }

  footstep(strength = 1, pos = null) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.12 * strength, 0.05);
    this._noise(t, 0.07, out, 'bandpass', rand(900, 1500), 0.9, 1);
    this._osc(t, 'sine', 80, 50, 0.06, out, 0.4);
  }

  body(pos, strength = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.4 * strength, 0.2);
    this._osc(t, 'sine', 70, 38, 0.3, out, 1);
    this._noise(t, 0.2, out, 'lowpass', 500, 0.8, 0.8);
  }

  impale(pos) {
    this.flesh(1.5, pos, true);
    this.clang(0.6, pos, 0.6);
    this.splatter(pos);
  }

  coin(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.22, 0.25);
    this._osc(t, 'sine', rand(2400, 2800), null, 0.25, out, 0.4, 0.001);
    this._osc(t + 0.05, 'sine', rand(3300, 3700), null, 0.3, out, 0.3, 0.001);
  }

  pickup() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.4, 0.3);
    this._osc(t, 'triangle', 440, 880, 0.18, out, 0.4, 0.005);
    this._noise(t, 0.12, out, 'bandpass', 1200, 2, 0.4);
  }

  heal() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.45, 0.4);
    [note(14), note(16), note(18)].forEach((f, i) => this._osc(t + i * 0.07, 'triangle', f, null, 0.6, out, 0.3, 0.01));
    this._osc(t, 'sine', 300, 140, 0.12, out, 0.4);
    this._osc(t + 0.15, 'sine', 300, 140, 0.12, out, 0.4);
  }

  boon() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.5, 0.9);
    [note(14), note(16), note(18), note(21)].forEach((f, i) => {
      const o = this._osc(t + i * 0.03, 'sawtooth', f, null, 2.2, out, 0.06, 0.3);
      o.o.detune.value = rand(-8, 8);
    });
    this._noise(t, 1.6, out, 'bandpass', 4000, 3, 0.2, 0.4);
    this.voice({ f0: note(14), f1: note(14), dur: 1.6, vowel: 'a', vowel2: 'o', vol: 0.15, rev: 1, vibrato: 3 });
  }

  shatter(pos) {
    if (!this.ready) return;
    const t0 = this.t;
    const out = this._out(pos, 0.6, 0.5);
    this._osc(t0, 'sine', 120, 50, 0.4, out, 0.8);
    for (let i = 0; i < 14; i++) this._noise(t0 + Math.random() * 0.25, 0.05, out, 'bandpass', rand(800, 4000), 3, rand(0.3, 0.9));
  }

  gong(strong = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.6 * strong, 0.9);
    const base = 88;
    [1, 1.48, 2.1, 2.83, 3.5, 4.2, 5.1].forEach((r, i) => {
      const o = this._osc(t, 'sine', base * r, base * r * 0.995, 4.5 / (1 + i * 0.25), out, 0.4 / (1 + i * 0.6), 0.01);
      o.o.detune.value = rand(-5, 5);
    });
    this._noise(t, 1.2, out, 'lowpass', 900, 0.7, 0.3, 0.05);
  }

  horn(phrase = [0, 4, 7]) {
    if (!this.ready) return;
    let t = this.t + 0.02;
    for (let i = 0; i < phrase.length; i++) {
      const dur = i === phrase.length - 1 ? 1.4 : 0.32;
      this._hornNote(t, note(phrase[i], 1), dur, 0.32, this.musicBus);
      t += i === phrase.length - 1 ? 0 : 0.3;
    }
  }

  _hornNote(t, f, dur, vol, bus) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = vol;
    out.connect(bus);
    const s = ctx.createGain(); s.gain.value = 0.6; out.connect(s).connect(this.revSend);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(2200, t + 0.08);
    lp.frequency.linearRampToValueAtTime(1100, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.06);
    g.gain.setValueAtTime(0.85, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    lp.connect(g).connect(out);
    for (const [type, det] of [['sawtooth', -6], ['sawtooth', 6], ['square', 0]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f * 0.985, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.06);
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = type === 'square' ? 0.12 : 0.22;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.3);
    }
  }

  stoneSlam() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.55, 0.6);
    this._osc(t, 'sine', 70, 35, 0.5, out, 1);
    this._noise(t, 0.35, out, 'lowpass', 400, 0.8, 0.8);
    this.bone(null, 0.6);
  }

  rumble(dur = 1.5, vol = 0.4) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, vol, 0.5);
    this._noise(t, dur, out, 'lowpass', 160, 0.7, 1, 0.1, this.brownBuf);
  }

  thunder() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.9, 0.9);
    this._noise(t, 0.25, out, 'highpass', 1500, 0.7, 0.6, 0.002);
    const n = this._noise(t + 0.05, 3.5, out, 'lowpass', 600, 0.7, 1, 0.05, this.brownBuf);
    n.f.frequency.exponentialRampToValueAtTime(120, t + 3);
  }

  fire(pos, strength = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.45 * strength, 0.3);
    const n = this._noise(t, 0.9, out, 'lowpass', 300, 0.8, 1, 0.08);
    n.f.frequency.exponentialRampToValueAtTime(2200, t + 0.3);
    n.f.frequency.exponentialRampToValueAtTime(500, t + 0.85);
    this._noise(t, 0.8, out, 'lowpass', 120, 0.7, 0.8, 0.05, this.brownBuf);
  }

  arrow(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.3, 0.3);
    this._osc(t, 'sine', 2400, 1300, 0.45, out, 0.08, 0.05);
    const n = this._noise(t, 0.45, out, 'bandpass', 2000, 4, 0.4, 0.1);
    n.f.frequency.exponentialRampToValueAtTime(900, t + 0.4);
  }

  thunk(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.45, 0.2);
    this._osc(t, 'triangle', 260, 90, 0.12, out, 0.7);
    this._noise(t, 0.04, out, 'highpass', 2000, 0.7, 0.4);
  }

  splat(pos) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(pos, 0.5, 0.2);
    const n = this._noise(t, 0.2, out, 'bandpass', 700, 2, 1);
    n.f.frequency.exponentialRampToValueAtTime(200, t + 0.18);
    this._osc(t, 'sine', 160, 60, 0.12, out, 0.5);
  }

  net() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.5, 0.2);
    for (let i = 0; i < 6; i++) this._noise(t + i * 0.04, 0.09, out, 'bandpass', rand(1500, 3000), 2, 0.6);
  }

  lightning() {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.9, 0.8);
    this._noise(t, 0.4, out, 'highpass', 900, 0.6, 1, 0.001);
    this._osc(t, 'sawtooth', 60, 30, 0.6, out, 0.5);
    setTimeout(() => this.thunder(), 120);
  }

  heartbeat(intensity = 1) {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.5 * intensity, 0);
    this._osc(t, 'sine', 62, 40, 0.16, out, 1);
    this._osc(t + 0.19, 'sine', 56, 38, 0.18, out, 0.7);
  }

  ui(kind = 'click') {
    if (!this.ready) return;
    const t = this.t;
    const out = this._out(null, 0.3, 0.2);
    if (kind === 'hover') this._osc(t, 'sine', 900, 1100, 0.05, out, 0.08);
    else if (kind === 'buy') {
      this.coin(); this._osc(t + 0.08, 'triangle', note(16), null, 0.4, out, 0.3); this._osc(t + 0.16, 'triangle', note(18), null, 0.6, out, 0.3);
    } else if (kind === 'deny') { this._osc(t, 'square', 140, 110, 0.18, out, 0.15); }
    else { this._noise(t, 0.05, out, 'bandpass', 1800, 2, 0.6); this._osc(t, 'triangle', 520, 380, 0.08, out, 0.3); }
  }

  // ---------- music: war drums, drone, horns, lyre ----------
  _startMusic() {
    const ctx = this.ctx;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.0;
    this.droneLP = ctx.createBiquadFilter();
    this.droneLP.type = 'lowpass';
    this.droneLP.frequency.value = 260;
    this.droneLP.Q.value = 3;
    this.droneLP.connect(this.droneGain).connect(this.musicBus);
    const s = ctx.createGain(); s.gain.value = 0.4; this.droneGain.connect(s).connect(this.revSend);
    this.droneOsc = [];
    for (const [mul, type, g, det] of [[1, 'sawtooth', 0.25, -7], [1, 'sawtooth', 0.25, 7], [1.5, 'sawtooth', 0.14, 3], [0.5, 'sine', 0.5, 0]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = ROOT * mul;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(this.droneLP);
      o.start();
      this.droneOsc.push({ o, mul });
    }
    this.nextNote = ctx.currentTime + 0.2;
    this.step = 0;
    this.bar = 0;
    this.droneRoot = 0;
    this._sched = setInterval(() => this._schedule(), 30);
  }

  setIntensity(v) { this.targetIntensity = v; }

  _schedule() {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx;
    this.intensity += (this.targetIntensity - this.intensity) * 0.02;
    const lvl = this.intensity;
    const bpm = 88 + lvl * 14;
    const spb = 60 / bpm / 4;
    this.droneGain.gain.setTargetAtTime(this.paused ? 0.05 : 0.07 + lvl * 0.05, ctx.currentTime, 0.5);
    this.droneLP.frequency.setTargetAtTime(220 + lvl * 360 + Math.sin(ctx.currentTime * 0.2) * 60, ctx.currentTime, 0.4);
    while (this.nextNote < ctx.currentTime + 0.16) {
      if (this.nextNote < ctx.currentTime - 0.2) this.nextNote = ctx.currentTime + 0.05; // tab was asleep
      this._playStep(this.step, this.nextNote, lvl, spb);
      this.nextNote += spb;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this._onBar();
    }
  }

  _onBar() {
    this.bar++;
    if (this.bar % 4 === 0) {
      const roots = [0, 0, -2, -1];
      this.droneRoot = roots[(this.bar / 4) % roots.length];
      const t = this.ctx.currentTime;
      const f = note(this.droneRoot);
      for (const d of this.droneOsc) d.o.frequency.setTargetAtTime(f * d.mul, t, 0.4);
    }
  }

  _playStep(step, t, lvl, spb) {
    const b = this.musicBus;
    const tier = lvl < 0.25 ? 0 : lvl < 0.55 ? 1 : lvl < 0.85 ? 2 : 3;
    const P = {
      taiko: [
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0],
        [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1],
      ],
      tom: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
        [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
        [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 1],
      ],
    };
    const fillBar = this.bar % 4 === 3;
    if (P.taiko[tier][step]) this._taiko(t, b, step === 0 ? 1 : 0.7);
    if (P.tom[tier][step] || (fillBar && tier > 0 && step >= 12)) this._tom(t, b, fillBar && step >= 12 ? 0.9 : 0.6, step);
    if (tier >= 1 && (step % 2 === 1 || tier >= 2)) this._shaker(t, b, step % 4 === 2 ? 0.5 : 0.28);
    if (tier === 0 && Math.random() < 0.18 && step % 2 === 0) this._lyre(t, b, note(this.droneRoot + 7 + Math.floor(Math.random() * 8)), 0.18);
    if (tier >= 1 && step % 4 === 0 && Math.random() < 0.2 + tier * 0.1) this._lyre(t, b, note(this.droneRoot + 7 + [0, 2, 4, 5, 7][Math.floor(Math.random() * 5)]), 0.12);
    if (tier >= 2 && (step === 0 || step === 8)) this._lowBrass(t, b, note(this.droneRoot - 7 + 7), spb * 3);
    if (tier === 3 && this.bar % 2 === 0 && step % 4 === 0 && step < 12) {
      const mel = [7, 8, 7, 4];
      this._hornNote(t, note(this.droneRoot + mel[step / 4], 1), spb * 3.5, 0.16, b);
    }
    if (this.chant && (step === 0 || step === 6 || step === 8)) {
      const delay = Math.max(0, (t - this.ctx.currentTime) * 1000);
      setTimeout(() => this.chantHit(), delay);
    }
  }

  _taiko(t, b, v) {
    this._osc(t, 'sine', 95, 42, 0.55, b, 0.9 * v, 0.002);
    this._osc(t, 'triangle', 180, 80, 0.12, b, 0.3 * v, 0.002);
    this._noise(t, 0.06, b, 'lowpass', 500, 0.7, 0.5 * v);
  }

  _tom(t, b, v, step) {
    const f = 150 + (step % 3) * 25;
    this._osc(t, 'sine', f, f * 0.66, 0.2, b, 0.5 * v, 0.002);
    this._noise(t, 0.05, b, 'bandpass', 900, 1.5, 0.25 * v);
  }

  _shaker(t, b, v) { this._noise(t, 0.045, b, 'highpass', 6500, 0.7, 0.16 * v, 0.004); }

  _lyre(t, b, f, v) {
    this._osc(t, 'triangle', f, null, 1.3, b, v, 0.003);
    this._osc(t, 'sine', f * 2, null, 0.6, b, v * 0.3, 0.003);
  }

  _lowBrass(t, b, f, dur) { this._hornNote(t, f, dur, 0.1, b); }
}
