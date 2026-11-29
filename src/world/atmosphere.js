import * as THREE from 'three';
import { lerp, clamp } from '../core/utils.js';

// Time-of-day keyframes. The day wears on as the trials go: every five trials the
// arena moves into a new phase, so the run constantly looks different.
const C = (h) => new THREE.Color(h);
export const PHASES = [
  {
    id: 'noon', name: 'Sol Altus', sub: 'The noon sun burns the sand',
    sunDir: [0.35, 0.82, -0.45], sunColor: C('#fff0d6'), sunInt: 3.1, sunSize: 0.0018,
    hemiSky: C('#9cc6e8'), hemiGround: C('#b48a55'), hemiInt: 1.55,
    fog: C('#d8c3a0'), fogD: 0.0065,
    top: C('#3f7fc4'), horizon: C('#d9d3c2'), bottom: C('#a88f6e'), clouds: 0.35, cloud: C('#ffffff'), cloudShade: C('#a9b5c6'),
    stars: 0, moon: 0, eclipse: 0,
    exposure: 1.0, sat: 1.12, contrast: 1.08, shadowTint: C('#7f96c4'), highTint: C('#ffe9c4'),
    torch: 0.25, rays: 0.55, rain: 0, ash: 0, dust: 1, lightning: 0,
  },
  {
    id: 'dusk', name: 'Hora Aurea', sub: 'Gold bleeds across the sky',
    sunDir: [-0.75, 0.24, -0.6], sunColor: C('#ffbe86'), sunInt: 2.7, sunSize: 0.0028,
    hemiSky: C('#c88b8f'), hemiGround: C('#7a4a2c'), hemiInt: 1.25,
    fog: C('#c9875a'), fogD: 0.008,
    top: C('#3b3a6e'), horizon: C('#ff9a52'), bottom: C('#6e4a3a'), clouds: 0.55, cloud: C('#ffc28a'), cloudShade: C('#6e4a62'),
    stars: 0.05, moon: 0, eclipse: 0,
    exposure: 1.05, sat: 1.06, contrast: 1.1, shadowTint: C('#6a6ab0'), highTint: C('#ffd2a0'),
    torch: 0.7, rays: 1.0, rain: 0, ash: 0, dust: 1.2, lightning: 0,
  },
  {
    id: 'bloodmoon', name: 'Luna Sanguinea', sub: 'The blood moon rises over the pit',
    sunDir: [0.45, 0.55, 0.7], sunColor: C('#8a90d8'), sunInt: 1.1, sunSize: 0.0,
    hemiSky: C('#4a5090'), hemiGround: C('#3a2424'), hemiInt: 1.0,
    fog: C('#2a1a2c'), fogD: 0.012,
    top: C('#06060f'), horizon: C('#3b1626'), bottom: C('#120a10'), clouds: 0.3, cloud: C('#5a2a3a'), cloudShade: C('#1a0e1a'),
    stars: 1, moon: 1, eclipse: 0,
    exposure: 1.2, sat: 1.0, contrast: 1.12, shadowTint: C('#5a6ab8'), highTint: C('#ffc8a0'),
    torch: 1.3, rays: 0.0, rain: 0, ash: 0, dust: 0.4, lightning: 0,
  },
  {
    id: 'storm', name: 'Tempestas', sub: 'Jupiter hurls his thunder',
    sunDir: [0.2, 0.75, 0.4], sunColor: C('#9fb4c8'), sunInt: 1.25, sunSize: 0.0,
    hemiSky: C('#6f8296'), hemiGround: C('#3c3a33'), hemiInt: 1.3,
    fog: C('#4b5560'), fogD: 0.016,
    top: C('#262c36'), horizon: C('#55606b'), bottom: C('#2a2c2c'), clouds: 1.0, cloud: C('#6d7783'), cloudShade: C('#262a33'),
    stars: 0, moon: 0, eclipse: 0,
    exposure: 1.2, sat: 0.85, contrast: 1.18, shadowTint: C('#5a7a8a'), highTint: C('#d8e4ee'),
    torch: 1.1, rays: 0.0, rain: 1, ash: 0, dust: 0, lightning: 1,
  },
  {
    id: 'eclipse', name: 'Sol Niger', sub: 'The sun dies. The gods are watching.',
    sunDir: [-0.3, 0.6, -0.75], sunColor: C('#ff9a6a'), sunInt: 1.2, sunSize: 0.006,
    hemiSky: C('#6a2a22'), hemiGround: C('#2a1410'), hemiInt: 1.0,
    fog: C('#3c1610'), fogD: 0.011,
    top: C('#120404'), horizon: C('#8a2a10'), bottom: C('#1c0a06'), clouds: 0.25, cloud: C('#8a3a1a'), cloudShade: C('#2a0a04'),
    stars: 0.35, moon: 0, eclipse: 1,
    exposure: 1.15, sat: 1.0, contrast: 1.15, shadowTint: C('#7a4a6a'), highTint: C('#ffc890'),
    torch: 1.2, rays: 0.2, rain: 0, ash: 1, dust: 0.5, lightning: 0,
  },
];

const NUM_KEYS = ['sunInt', 'sunSize', 'hemiInt', 'fogD', 'clouds', 'stars', 'moon', 'eclipse', 'exposure', 'sat', 'contrast', 'torch', 'rays', 'rain', 'ash', 'dust', 'lightning'];
const COL_KEYS = ['sunColor', 'hemiSky', 'hemiGround', 'fog', 'top', 'horizon', 'bottom', 'cloud', 'cloudShade', 'shadowTint', 'highTint'];

export function phaseForTrial(trial) {
  return Math.floor((trial - 1) / 5) % PHASES.length;
}

export class Atmosphere {
  constructor(game) {
    this.game = game;
    this.cur = this._clone(PHASES[0]);
    this.from = this._clone(PHASES[0]);
    this.to = PHASES[0];
    this.t = 1;
    this.dur = 1;
    this.index = 0;
    this.sunDir = new THREE.Vector3().fromArray(PHASES[0].sunDir).normalize();
    this.flash = 0;
    this.override = 0; // temporary eclipse decree
  }

  _clone(p) {
    const o = { sunDir: [...p.sunDir] };
    for (const k of NUM_KEYS) o[k] = p[k];
    for (const k of COL_KEYS) o[k] = p[k].clone();
    return o;
  }

  setPhase(i, dur = 6) {
    i = ((i % PHASES.length) + PHASES.length) % PHASES.length;
    if (i === this.index && this.t >= 1) return false;
    this.index = i;
    this.from = this._clone(this.cur);
    this.to = PHASES[i];
    this.t = dur <= 0 ? 1 : 0;
    this.dur = Math.max(0.001, dur);
    if (dur <= 0) this.cur = this._clone(PHASES[i]);
    return true;
  }

  lightning() { this.flash = 1; }

  update(dt) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      const e = this.t * this.t * (3 - 2 * this.t);
      for (const k of NUM_KEYS) this.cur[k] = lerp(this.from[k], this.to[k], e);
      for (const k of COL_KEYS) this.cur[k].copy(this.from[k]).lerp(this.to[k], e);
      for (let j = 0; j < 3; j++) this.cur.sunDir[j] = lerp(this.from.sunDir[j], this.to.sunDir[j], e);
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.sunDir.fromArray(this.cur.sunDir).normalize();
    this.apply();
  }

  apply() {
    const g = this.game, a = this.cur, w = g.world;
    if (!w) return;
    const dark = clamp(this.override, 0, 1);
    const fl = this.flash * (0.6 + Math.random() * 0.4);
    w.sun.color.copy(a.sunColor);
    w.sun.intensity = a.sunInt * (1 - dark * 0.85) + fl * 6;
    w.sun.position.copy(this.sunDir).multiplyScalar(60);
    w.hemi.color.copy(a.hemiSky);
    w.hemi.groundColor.copy(a.hemiGround);
    w.hemi.intensity = a.hemiInt * (1 - dark * 0.6) + fl * 1.5;
    g.scene.fog.color.copy(a.fog).multiplyScalar(1 - dark * 0.6);
    g.scene.fog.density = a.fogD;
    const su = w.sky.uniforms;
    su.uTop.value.copy(a.top).multiplyScalar(1 - dark * 0.7);
    su.uHorizon.value.copy(a.horizon).multiplyScalar(1 - dark * 0.6);
    su.uBottom.value.copy(a.bottom);
    su.uSunDir.value.copy(this.sunDir);
    su.uSunColor.value.copy(a.sunColor);
    su.uSunSize.value = a.sunSize;
    su.uMoonDir.value.set(-0.5, 0.42, -0.75).normalize();
    su.uMoon.value = a.moon;
    su.uStars.value = Math.max(a.stars, dark);
    su.uClouds.value = a.clouds;
    su.uCloudColor.value.copy(a.cloud);
    su.uCloudShade.value.copy(a.cloudShade);
    su.uEclipse.value = Math.max(a.eclipse, dark);
    su.uFlash.value = this.flash;
    const u = g.renderer.uniforms;
    u.uExposure.value = a.exposure;
    u.uSat.value = a.sat;
    u.uContrast.value = a.contrast;
    u.uShadowTint.value.copy(a.shadowTint);
    u.uHighTint.value.copy(a.highTint);
    w.setTorch(Math.max(a.torch, dark * 2.2));
    w.setRays(a.rays * (1 - dark));
  }
}
