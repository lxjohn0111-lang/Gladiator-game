import * as THREE from 'three';
import { rand } from '../core/utils.js';

const VERT = /* glsl */`
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying vec3 vC;
varying float vA;
varying float vSoft;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale / max(0.05, -mv.z), 1.0, 56.0);
  vC = aColor; vA = aAlpha * smoothstep(0.25, 1.1, -mv.z);
  vSoft = gl_PointSize > 7.0 ? 1.0 : 0.0;
}`;
const FRAG = /* glsl */`
varying vec3 vC;
varying float vA;
varying float vSoft;
void main(){
  float a = vA;
  if (vSoft > 0.5) {
    // big particles (dust, smoke, fire) become chunky soft discs instead of hard squares
    vec2 q = floor((gl_PointCoord - 0.5) * 8.0 + 0.5) / 8.0;
    a *= smoothstep(0.5, 0.15, length(q));
  }
  if (a <= 0.004) discard;
  gl_FragColor = vec4(vC, a);
}`;

const F_BLOOD = 1, F_BOUNCE = 2, F_SWAY = 4, F_GROUNDDIE = 8;

class System {
  constructor(scene, n, blending, scaleUniform) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.flags = new Uint8Array(n);
    this.cursor = 0;
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aColor', this.aCol);
    g.setAttribute('aSize', this.aSize);
    g.setAttribute('aAlpha', this.aAlpha);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: scaleUniform }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = blending === THREE.AdditiveBlending ? 6 : 5;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, r1, g1, b1, a0, grav, drag, flags) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.n;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.c0[i3] = r; this.c0[i3 + 1] = g; this.c0[i3 + 2] = b;
    this.c1[i3] = r1; this.c1[i3 + 1] = g1; this.c1[i3 + 2] = b1;
    this.life[i] = life; this.maxLife[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0;
    this.grav[i] = grav; this.drag[i] = drag; this.flags[i] = flags;
  }

  update(dt, onBlood, time) {
    const n = this.n;
    const P = this.pos, V = this.vel;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; P[i * 3 + 1] = -999; } continue; }
      this.life[i] -= dt;
      const i3 = i * 3;
      const f = this.flags[i];
      const dr = Math.exp(-this.drag[i] * dt);
      V[i3] *= dr; V[i3 + 2] *= dr; V[i3 + 1] = V[i3 + 1] * dr - this.grav[i] * dt;
      if (f & F_SWAY) { V[i3] += Math.sin(time * 3 + i) * dt * 1.5; V[i3 + 2] += Math.cos(time * 2.3 + i) * dt * 1.5; }
      P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt;
      if (P[i3 + 1] < 0.01) {
        if (f & F_BLOOD) { if (onBlood) onBlood(P[i3], P[i3 + 2], this.s0[i]); this.life[i] = 0; }
        else if (f & F_GROUNDDIE) this.life[i] = 0;
        else if (f & F_BOUNCE) { P[i3 + 1] = 0.01; V[i3 + 1] *= -0.35; V[i3] *= 0.6; V[i3 + 2] *= 0.6; }
        else { P[i3 + 1] = 0.01; V[i3 + 1] = 0; V[i3] *= 0.8; V[i3 + 2] *= 0.8; }
      }
      const t = 1 - this.life[i] / this.maxLife[i];
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.alpha[i] = this.a0[i] * (t < 0.06 ? t / 0.06 : 1) * (t > 0.5 ? 1 - (t - 0.5) / 0.5 : 1);
      this.col[i3] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
      this.col[i3 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
      this.col[i3 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
      if (this.life[i] <= 0) { this.alpha[i] = 0; P[i3 + 1] = -999; }
    }
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }

  clear() { this.life.fill(0); }
}

export class Particles {
  constructor(scene, quality = 1) {
    this.scale = { value: 300 };
    const n = quality === 0 ? 1600 : 3200;
    this.normal = new System(scene, Math.floor(n * 0.6), THREE.NormalBlending, this.scale);
    this.add = new System(scene, Math.floor(n * 0.5), THREE.AdditiveBlending, this.scale);
    this.onBlood = null;
    this.gore = 2;
    this.time = 0;
  }

  setViewport(lowH, fovDeg) {
    this.scale.value = lowH / (2 * Math.tan((fovDeg * Math.PI / 180) / 2));
  }

  update(dt) {
    this.time += dt;
    this.normal.update(dt, this.onBlood, this.time);
    this.add.update(dt, null, this.time);
  }

  clear() { this.normal.clear(); this.add.clear(); }

  blood(p, dir, amount = 1, speed = 3) {
    if (this.gore <= 0) { this.dust(p, Math.ceil(amount * 4), 0.6); return; }
    const n = Math.min(80, Math.ceil(amount * 22));
    for (let i = 0; i < n; i++) {
      const sp = speed * rand(0.3, 1.2);
      const dark = rand(0.6, 1.0);
      this.normal.spawn(
        p.x + rand(-0.04, 0.04), p.y + rand(-0.04, 0.04), p.z + rand(-0.04, 0.04),
        dir.x * sp + rand(-1.4, 1.4), dir.y * sp + rand(-0.5, 2.2), dir.z * sp + rand(-1.4, 1.4),
        rand(0.6, 1.4), rand(0.035, 0.08), rand(0.02, 0.05),
        0.32 * dark, 0.012, 0.01, 0.16 * dark, 0.005, 0.005, 1, 9.8, 0.6, F_BLOOD,
      );
    }
    // mist
    for (let i = 0; i < Math.ceil(n / 4); i++) {
      this.normal.spawn(p.x, p.y, p.z, dir.x * speed * 0.3 + rand(-0.5, 0.5), rand(-0.2, 0.6), dir.z * speed * 0.3 + rand(-0.5, 0.5),
        rand(0.25, 0.5), 0.12, 0.35, 0.3, 0.02, 0.015, 0.2, 0.01, 0.01, 0.35, 0.5, 3, 0);
    }
  }

  bloodSpurt(p, dir, strength = 1) {
    if (this.gore <= 0) return;
    for (let i = 0; i < Math.ceil(6 * strength); i++) {
      const sp = rand(1.5, 4) * strength;
      this.normal.spawn(p.x, p.y, p.z, dir.x * sp + rand(-0.3, 0.3), dir.y * sp + rand(-0.2, 0.5), dir.z * sp + rand(-0.3, 0.3),
        rand(0.6, 1.1), rand(0.04, 0.07), 0.03, 0.35, 0.01, 0.01, 0.18, 0.005, 0.005, 1, 9.8, 0.4, F_BLOOD);
    }
  }

  sparks(p, dir, n = 14, power = 1) {
    for (let i = 0; i < n; i++) {
      const sp = rand(2, 8) * power;
      this.add.spawn(p.x, p.y, p.z,
        dir.x * sp * 0.6 + rand(-3, 3) * power, dir.y * sp * 0.6 + rand(-1, 4) * power, dir.z * sp * 0.6 + rand(-3, 3) * power,
        rand(0.18, 0.55), rand(0.03, 0.06), 0.015, 5, 3, 1.2, 2.5, 0.6, 0.1, 1, 9, 1.2, F_BOUNCE);
    }
    this.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.09, 0.45 * power, 0.2, 6, 5, 3, 3, 1.5, 0.5, 1, 0, 0, 0);
  }

  glint(p) {
    this.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.32, 0.5, 0.05, 6, 5.5, 4, 3, 2.5, 1.5, 1, 0, 0, 0);
    this.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.22, 0.18, 0.9, 3, 1.5, 0.6, 1.5, 0.3, 0.1, 0.6, 0, 0, 0);
  }

  dust(p, n = 8, power = 1, color = [0.42, 0.32, 0.2]) {
    for (let i = 0; i < n; i++) {
      this.normal.spawn(p.x + rand(-0.2, 0.2), p.y + rand(0, 0.1), p.z + rand(-0.2, 0.2),
        rand(-1, 1) * power, rand(0.2, 1.0) * power, rand(-1, 1) * power,
        rand(0.8, 1.6), rand(0.1, 0.2), rand(0.35, 0.6), color[0], color[1], color[2], color[0] * 1.1, color[1] * 1.1, color[2] * 1.1,
        rand(0.25, 0.45), -0.15, 1.8, 0);
    }
  }

  dustRing(p, radius = 2, n = 30) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      this.normal.spawn(p.x + c * 0.4, 0.1, p.z + s * 0.4, c * radius * 2.5, rand(0.3, 1.2), s * radius * 2.5,
        rand(0.6, 1.1), 0.25, 0.9, 0.45, 0.35, 0.22, 0.5, 0.4, 0.26, 0.5, -0.2, 2.6, 0);
    }
  }

  fire(p, scale = 1, n = 1) {
    for (let i = 0; i < n; i++) {
      this.add.spawn(p.x + rand(-0.15, 0.15) * scale, p.y + rand(0, 0.1), p.z + rand(-0.15, 0.15) * scale,
        rand(-0.2, 0.2), rand(0.8, 2.0) * scale, rand(-0.2, 0.2),
        rand(0.35, 0.8), rand(0.22, 0.4) * scale, 0.04, 4, 2.2, 0.6, 1.4, 0.15, 0.02, 0.9, -0.6, 1.2, 0);
    }
  }

  ember(p, scale = 1) {
    this.add.spawn(p.x + rand(-0.2, 0.2), p.y + 0.2, p.z + rand(-0.2, 0.2), rand(-0.5, 0.5), rand(1, 3) * scale, rand(-0.5, 0.5),
      rand(1.2, 2.5), 0.04, 0.02, 4, 1.6, 0.4, 2, 0.4, 0.05, 1, -0.3, 0.6, F_SWAY);
  }

  smoke(p, scale = 1) {
    this.normal.spawn(p.x + rand(-0.2, 0.2), p.y + 0.3, p.z + rand(-0.2, 0.2), rand(-0.2, 0.2), rand(0.6, 1.2) * scale, rand(-0.2, 0.2),
      rand(1.5, 2.6), 0.3 * scale, 1.2 * scale, 0.08, 0.07, 0.065, 0.12, 0.11, 0.1, 0.35, -0.2, 0.6, 0);
  }

  fireBurst(p, radius = 1.2, n = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * radius;
      this.add.spawn(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r, rand(-0.5, 0.5), rand(3, 7), rand(-0.5, 0.5),
        rand(0.4, 0.9), rand(0.3, 0.6), 0.05, 4, 2.2, 0.7, 1.6, 0.2, 0.02, 1, 2, 1.5, 0);
    }
  }

  shards(p, n = 16, color = [0.35, 0.32, 0.3], power = 1) {
    for (let i = 0; i < n; i++) {
      this.normal.spawn(p.x, p.y, p.z, rand(-3, 3) * power, rand(1, 5) * power, rand(-3, 3) * power,
        rand(0.8, 1.6), rand(0.05, 0.12), 0.05, color[0], color[1], color[2], color[0] * 0.7, color[1] * 0.7, color[2] * 0.7, 1, 9.8, 0.3, F_BOUNCE);
    }
  }

  petals(p, n = 10) {
    for (let i = 0; i < n; i++) {
      this.normal.spawn(p.x + rand(-3, 3), p.y + rand(0, 2), p.z + rand(-3, 3), rand(-0.5, 0.5), rand(-0.5, 0), rand(-0.5, 0.5),
        rand(3, 5), 0.07, 0.06, 0.55, 0.02, 0.05, 0.4, 0.01, 0.03, 1, 0.6, 1.5, F_SWAY | F_GROUNDDIE);
    }
  }

  gold(p, n = 20) {
    for (let i = 0; i < n; i++) {
      this.add.spawn(p.x, p.y, p.z, rand(-3, 3), rand(2, 6), rand(-3, 3), rand(0.7, 1.4), rand(0.04, 0.07), 0.02,
        3, 2.2, 0.6, 1.5, 0.9, 0.2, 1, 6, 1.2, F_BOUNCE);
    }
  }

  heal(p, n = 18) {
    for (let i = 0; i < n; i++) {
      this.add.spawn(p.x + rand(-0.6, 0.6), p.y + rand(-0.6, 0.4), p.z + rand(-0.6, 0.6), 0, rand(0.6, 1.5), 0, rand(0.6, 1.2), 0.06, 0.02,
        0.8, 2.6, 0.8, 0.2, 1.2, 0.3, 1, -0.5, 1, 0);
    }
  }

  lightningSpark(p) {
    for (let i = 0; i < 30; i++) {
      this.add.spawn(p.x, p.y, p.z, rand(-6, 6), rand(0, 8), rand(-6, 6), rand(0.2, 0.5), 0.06, 0.02, 3, 4, 6, 1, 1.5, 3, 1, 9, 1, F_BOUNCE);
    }
  }

  splash(p) {
    this.normal.spawn(p.x, 0.02, p.z, rand(-0.5, 0.5), rand(0.5, 1.2), rand(-0.5, 0.5), 0.25, 0.04, 0.02, 0.5, 0.55, 0.6, 0.5, 0.55, 0.6, 0.5, 9, 0, F_GROUNDDIE);
  }
}
