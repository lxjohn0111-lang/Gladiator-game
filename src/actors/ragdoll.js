import * as THREE from 'three';
import { placeSegment, wrapAngle } from '../core/utils.js';
import { WALL_R, GATES, GATE_HALF } from '../world/layout.js';

const _f = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), _fb = new THREE.Vector3();

/** Verlet particle ragdoll. Generic: used by humans, wolves, severed limbs. */
export class Ragdoll {
  constructor(points, sticks, parts, opts = {}) {
    this.pts = points; // {p, o, r, pin}
    this.sticks = sticks; // {a, b, len, min}
    this.parts = parts; // {g, a, b, ref}
    this.gravity = opts.gravity || 9.8;
    this.damp = opts.damp || 0.995;
    this.iters = opts.iters || 6;
    this.torso = opts.torso || null; // {pelvis, neck, shl, shr}
    this.acc = 0;
    this.still = 0;
    this.sleep = false;
    this.age = 0;
    this.sink = 0;
    this.emitters = [];
    this.dead = false;
    this.group = opts.group || null;
    this.owner = opts.owner || null;
    this.lowGrav = false;
  }

  static stick(pts, a, b, min = false, scale = 1) {
    return { a, b, len: pts[a].p.distanceTo(pts[b].p) * scale, min };
  }

  wake() { this.sleep = false; this.still = 0; }

  impulse(i, v, h = 1 / 90) {
    const pt = this.pts[i];
    if (!pt) return;
    pt.o.addScaledVector(v, -h);
    this.wake();
  }

  impulseAll(v, h = 1 / 90, falloffFrom = null, radius = 0.6) {
    for (const pt of this.pts) {
      let k = 1;
      if (falloffFrom) {
        const d = pt.p.distanceTo(falloffFrom);
        k = Math.max(0, 1 - d / radius);
        if (k <= 0) continue;
      }
      pt.o.addScaledVector(v, -h * k);
    }
    this.wake();
  }

  nearest(p) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < this.pts.length; i++) {
      const d = this.pts[i].p.distanceToSquared(p);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }

  /** Cut joint `cut` from subtree `child` (Set of point indices). Returns index of new stump point. */
  sever(cut, child) {
    const src = this.pts[cut];
    const np = { p: src.p.clone(), o: src.o.clone(), r: src.r, pin: false };
    const ni = this.pts.push(np) - 1;
    this.sticks = this.sticks.filter((s) => child.has(s.a) === child.has(s.b));
    for (const part of this.parts) {
      if (part.a === cut && child.has(part.b)) {
        part.a = ni;
        this.sticks.push(Ragdoll.stick(this.pts, ni, part.b));
      }
    }
    this.wake();
    return ni;
  }

  step(dt) {
    this.age += dt;
    for (const e of this.emitters) e.t -= dt;
    this.emitters = this.emitters.filter((e) => e.t > 0);
    if (this.sleep) return;
    this.acc += dt;
    const h = 1 / 90;
    let n = 0;
    while (this.acc >= h && n < 4) { this._sub(h); this.acc -= h; n++; }
    if (n === 4) this.acc = 0;
  }

  _sub(h) {
    const g = (this.lowGrav ? 2.2 : this.gravity) * h * h;
    let maxMove = 0;
    for (const pt of this.pts) {
      if (pt.pin) { pt.o.copy(pt.p); continue; }
      const vx = (pt.p.x - pt.o.x) * this.damp, vy = (pt.p.y - pt.o.y) * this.damp, vz = (pt.p.z - pt.o.z) * this.damp;
      pt.o.copy(pt.p);
      pt.p.x += vx; pt.p.y += vy - g; pt.p.z += vz;
      const m = Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
      if (m > maxMove) maxMove = m;
    }
    const P = this.pts;
    for (let it = 0; it < this.iters; it++) {
      for (const s of this.sticks) {
        const A = P[s.a], B = P[s.b];
        const dx = B.p.x - A.p.x, dy = B.p.y - A.p.y, dz = B.p.z - A.p.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        if (s.min && d >= s.len) continue;
        const diff = (d - s.len) / d;
        const wa = A.pin ? 0 : B.pin ? 1 : 0.5, wb = B.pin ? 0 : A.pin ? 1 : 0.5;
        A.p.x += dx * diff * wa; A.p.y += dy * diff * wa; A.p.z += dz * diff * wa;
        B.p.x -= dx * diff * wb; B.p.y -= dy * diff * wb; B.p.z -= dz * diff * wb;
      }
      for (const pt of P) {
        if (pt.p.y < pt.r) pt.p.y = pt.r;
        const r = Math.hypot(pt.p.x, pt.p.z);
        let lim = WALL_R - pt.r - 0.05;
        if (r > lim - 1) {
          const a = Math.atan2(pt.p.z, pt.p.x);
          for (const gt of GATES) if (Math.abs(wrapAngle(a - gt.a)) < GATE_HALF * 0.85) lim = WALL_R + 4.5;
          if (r > lim) { pt.p.x *= lim / r; pt.p.z *= lim / r; }
        }
      }
    }
    // ground friction
    for (const pt of P) {
      if (pt.p.y <= pt.r + 0.002) {
        const vx = pt.p.x - pt.o.x, vz = pt.p.z - pt.o.z, vy = pt.p.y - pt.o.y;
        pt.o.x = pt.p.x - vx * 0.78;
        pt.o.z = pt.p.z - vz * 0.78;
        if (vy < 0) pt.o.y = pt.p.y + vy * 0.25;
      }
    }
    if (maxMove < 0.0009) { this.still++; if (this.still > 110) this.sleep = true; } else this.still = 0;
  }

  torsoFwd(out) {
    const t = this.torso;
    if (!t) return out.set(0, 0, 1);
    _l.subVectors(this.pts[t.shl].p, this.pts[t.shr].p);
    _u.subVectors(this.pts[t.neck].p, this.pts[t.pelvis].p);
    out.crossVectors(_l, _u);
    if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
    return out.normalize();
  }

  render() {
    this.torsoFwd(_f);
    _fb.subVectors(this.pts[this.torso ? this.torso.neck : 0].p, this.pts[this.torso ? this.torso.pelvis : 0].p);
    if (_fb.lengthSq() < 1e-6) _fb.set(0, 1, 0);
    for (const part of this.parts) {
      placeSegment(part.g, this.pts[part.a].p, this.pts[part.b].p, _f, _fb);
      if (this.sink > 0) part.g.position.y -= this.sink;
    }
  }
}
