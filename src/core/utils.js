import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeIn = (t) => t * t;
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const sign = (v) => (v < 0 ? -1 : 1);

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function weightedPick(items, weightFn) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightFn(it));
  let r = Math.random() * total;
  for (const it of items) {
    r -= Math.max(0, weightFn(it));
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const ROMAN = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
export function roman(n) {
  n = Math.floor(n);
  if (n <= 0) return 'N';
  if (n >= 4000) return String(n);
  let s = '';
  for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
  return s;
}

export function fmt(n) {
  n = Math.floor(n);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// ---------- geometry helpers ----------
const _d1 = new V3(), _d2 = new V3(), _r = new V3(), _tmp = new V3();

/** Closest points between segments p1q1 and p2q2. Returns squared distance. Writes s,t to res. */
export function segSeg(p1, q1, p2, q2, res, c1, c2) {
  _d1.subVectors(q1, p1);
  _d2.subVectors(q2, p2);
  _r.subVectors(p1, p2);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r);
  let s, t;
  const EPS = 1e-8;
  if (a <= EPS && e <= EPS) { s = 0; t = 0; }
  else if (a <= EPS) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = _d1.dot(_r);
    if (e <= EPS) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = _d1.dot(_d2);
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  if (res) { res.s = s; res.t = t; }
  const A = c1 || _tmp;
  A.copy(p1).addScaledVector(_d1, s);
  const bx = p2.x + _d2.x * t, by = p2.y + _d2.y * t, bz = p2.z + _d2.z * t;
  if (c2) c2.set(bx, by, bz);
  const dx = A.x - bx, dy = A.y - by, dz = A.z - bz;
  return dx * dx + dy * dy + dz * dz;
}

/** closest point parameter t on segment ab to point p */
export function pointSegT(p, a, b) {
  _d1.subVectors(b, a);
  const l = _d1.lengthSq();
  if (l < 1e-9) return 0;
  return clamp(_r.subVectors(p, a).dot(_d1) / l, 0, 1);
}
export function pointSegDistSq(p, a, b) {
  const t = pointSegT(p, a, b);
  _tmp.copy(a).addScaledVector(_d1.subVectors(b, a), t);
  return _tmp.distanceToSquared(p);
}

// Basis placement: position obj at A, Y axis to B, Z toward fwd ref.
const _X = new V3(), _Y = new V3(), _Z = new V3(), _M = new THREE.Matrix4();
export function placeSegment(obj, A, B, fwd, fallback) {
  _Y.subVectors(B, A);
  const len = _Y.length();
  if (len < 1e-6) _Y.set(0, 1, 0); else _Y.multiplyScalar(1 / len);
  _Z.copy(fwd).addScaledVector(_Y, -fwd.dot(_Y));
  if (_Z.lengthSq() < 1e-4) {
    const fb = fallback || (Math.abs(_Y.y) < 0.9 ? _tmp.set(0, 1, 0) : _tmp.set(1, 0, 0));
    _Z.copy(fb).addScaledVector(_Y, -fb.dot(_Y));
  }
  _Z.normalize();
  _X.crossVectors(_Y, _Z);
  _M.makeBasis(_X, _Y, _Z);
  obj.quaternion.setFromRotationMatrix(_M);
  obj.position.copy(A);
}

/** two bone IK. root, target (Vector3, target may be modified/clamped into out), writes mid & end. */
const _dir = new V3(), _pole = new V3();
export function ik2(root, target, l1, l2, pole, outMid, outEnd) {
  _dir.subVectors(target, root);
  let d = _dir.length();
  const maxR = (l1 + l2) * 0.999;
  const minR = Math.abs(l1 - l2) + 0.01;
  if (d < 1e-6) { _dir.set(0, -1, 0); d = minR; } else _dir.multiplyScalar(1 / d);
  d = clamp(d, minR, maxR);
  outEnd.copy(root).addScaledVector(_dir, d);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_pole.lengthSq() < 1e-6) _pole.set(0, -1, 0).addScaledVector(_dir, -_dir.y);
  _pole.normalize();
  outMid.copy(root).addScaledVector(_dir, l1 * cosA).addScaledVector(_pole, l1 * sinA);
}

export function nlerpDir(out, a, b, t) {
  out.copy(a).multiplyScalar(1 - t).addScaledVector(b, t);
  if (out.lengthSq() < 1e-8) out.copy(b);
  return out.normalize();
}

/** quadratic bezier through control points with midpoint pass-through */
export function bezier3(out, a, m, b, t) {
  // make curve pass through m at t=0.5: control c = 2m - (a+b)/2
  const cx = 2 * m.x - (a.x + b.x) / 2, cy = 2 * m.y - (a.y + b.y) / 2, cz = 2 * m.z - (a.z + b.z) / 2;
  const u = 1 - t;
  out.set(
    u * u * a.x + 2 * u * t * cx + t * t * b.x,
    u * u * a.y + 2 * u * t * cy + t * t * b.y,
    u * u * a.z + 2 * u * t * cz + t * t * b.z,
  );
  return out;
}

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class Pool {
  constructor(make) { this.make = make; this.free = []; }
  get() { return this.free.pop() || this.make(); }
  put(o) { this.free.push(o); }
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
