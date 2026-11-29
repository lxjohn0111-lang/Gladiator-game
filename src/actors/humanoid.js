import * as THREE from 'three';
import { placeSegment, ik2, clamp } from '../core/utils.js';
import { Ragdoll } from './ragdoll.js';
import { getEnv } from '../render/env.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const J = { PELVIS: 0, CHEST: 1, NECK: 2, HEAD: 3, SHR: 4, ELR: 5, HAR: 6, SHL: 7, ELL: 8, HAL: 9, HIR: 10, KNR: 11, FTR: 12, HIL: 13, KNL: 14, FTL: 15 };
export const NJ = 16;
export const LEN = { spine1: 0.27, spine2: 0.25, neck: 0.16, shW: 0.2, shY: 0.47, upper: 0.3, fore: 0.29, hipW: 0.1, thigh: 0.45, shin: 0.45, pelvis: 0.96 };

export const PARTS = [
  { name: 'torso', a: J.PELVIS, b: J.NECK, r: 0.17, mult: 1.0, region: 'torso' },
  { name: 'head', a: J.NECK, b: J.HEAD, r: 0.135, mult: 2.1, region: 'head', sphere: true },
  { name: 'uarmR', a: J.SHR, b: J.ELR, r: 0.065, mult: 0.6, region: 'arm', side: 'R' },
  { name: 'farmR', a: J.ELR, b: J.HAR, r: 0.06, mult: 0.55, region: 'arm', side: 'R' },
  { name: 'uarmL', a: J.SHL, b: J.ELL, r: 0.065, mult: 0.6, region: 'arm', side: 'L' },
  { name: 'farmL', a: J.ELL, b: J.HAL, r: 0.06, mult: 0.55, region: 'arm', side: 'L' },
  { name: 'thighR', a: J.HIR, b: J.KNR, r: 0.09, mult: 0.75, region: 'leg', side: 'R' },
  { name: 'shinR', a: J.KNR, b: J.FTR, r: 0.07, mult: 0.6, region: 'leg', side: 'R' },
  { name: 'thighL', a: J.HIL, b: J.KNL, r: 0.09, mult: 0.75, region: 'leg', side: 'L' },
  { name: 'shinL', a: J.KNL, b: J.FTL, r: 0.07, mult: 0.6, region: 'leg', side: 'L' },
];

const _q = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _e = new THREE.Euler();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _fwd = new THREE.Vector3(), _hf = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const UP = new THREE.Vector3(0, 1, 0);

function box(w, h, d, x, y, z, mat, list) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (list) list.add(m);
  return m;
}

export class Humanoid {
  constructor(look = {}) {
    this.look = Object.assign({
      scale: 1, build: 1, skin: '#c98f62', cloth: '#e9e0cf', accent: '#8e1b12', metal: '#a8743a', leather: '#5a3b22',
      helmet: 'none', plume: '#b02a1a', chest: 'none', armR: 'none', armL: 'none', greaves: false, shoulderL: false,
      hair: '#2a1a10', beard: false, headScale: 1, eyes: null, cape: null,
    }, look);
    const L = this.look;
    this.s = L.scale;
    this.j = Array.from({ length: NJ }, () => new THREE.Vector3());
    this.pj = Array.from({ length: NJ }, () => new THREE.Vector3());
    this.loc = Array.from({ length: NJ }, () => new THREE.Vector3());
    this.group = new THREE.Group();
    this.mats = [];
    const M = (c, metal = 0, rough = 0.85) => {
      const m = new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough, flatShading: true, emissive: 0x000000 });
      if (metal > 0.3 && getEnv()) { m.envMap = getEnv(); m.envMapIntensity = 0.9; }
      this.mats.push(m);
      return m;
    };
    this.mat = {
      skin: M(L.skin), cloth: M(L.cloth), accent: M(L.accent), metal: M(L.metal, 0.8, 0.38),
      leather: M(L.leather), dark: M('#1a1410'), hair: M(L.hair || '#2a1a10'), plume: M(L.plume), fur: M('#6a5a48'),
    };
    if (L.eyes) {
      this.mat.eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color(L.eyes).multiplyScalar(4) });
    }
    this.parts = PARTS.map((p) => ({ ...p, g: new THREE.Group(), detached: false, armor: 0 }));
    this.part = {};
    for (const p of this.parts) { this.part[p.name] = p; this.group.add(p.g); }
    this._build();
    this._consolidate();
    this.flashT = 0;
    this.headScale = L.headScale;
  }

  _build() {
    const L = this.look, s = this.s, b = L.build, m = this.mat;
    const T = this.part.torso.g, H = this.part.head.g;
    // torso (local Y from pelvis up to neck)
    box(0.3 * b, 0.25, 0.2, 0, 0.13, 0, m.skin, T);
    box(0.4 * b, 0.28, 0.25, 0, 0.385, 0.0, m.skin, T);
    box(0.13 * b, 0.11, 0.15, 0.2 * b, 0.47, 0, m.skin, T);
    box(0.13 * b, 0.11, 0.15, -0.2 * b, 0.47, 0, m.skin, T);
    box(0.34 * b, 0.07, 0.235, 0, 0.04, 0, m.leather, T);
    box(0.32 * b, 0.16, 0.225, 0, -0.06, 0, m.cloth, T);
    box(0.15, 0.26, 0.035, 0, -0.13, 0.115, m.accent, T);
    box(0.15, 0.2, 0.035, 0, -0.11, -0.115, m.cloth, T);
    if (L.chest === 'plate') {
      box(0.44 * b, 0.3, 0.29, 0, 0.39, 0, m.metal, T);
      box(0.34 * b, 0.07, 0.24, 0, 0.21, 0, m.metal, T);
      box(0.32 * b, 0.07, 0.235, 0, 0.13, 0, m.metal, T);
      this.part.torso.armor = 1;
    } else if (L.chest === 'leather') {
      box(0.43 * b, 0.32, 0.275, 0, 0.37, 0, m.leather, T);
      box(0.05, 0.5, 0.28, 0.06, 0.3, 0, m.metal, T).rotation.z = 0.6;
      this.part.torso.armor = 0.5;
    } else if (L.chest === 'fur') {
      box(0.5 * b, 0.16, 0.31, 0, 0.47, 0, m.fur, T);
      box(0.06, 0.45, 0.27, 0.05, 0.3, 0, m.leather, T).rotation.z = 0.7;
    } else if (L.chest === 'toga') {
      box(0.45 * b, 0.62, 0.3, 0, 0.26, 0, m.cloth, T);
      box(0.12, 0.66, 0.31, 0.08, 0.28, 0, m.accent, T).rotation.z = 0.5;
    } else if (L.chest === 'strap') {
      box(0.05, 0.52, 0.27, 0.05, 0.3, 0, m.leather, T).rotation.z = 0.65;
    }
    if (L.cape) {
      const cm = new THREE.MeshStandardMaterial({ color: L.cape, roughness: 1, flatShading: true, side: THREE.DoubleSide });
      this.mats.push(cm);
      const c = box(0.44 * b, 0.85, 0.03, 0, 0.12, -0.16, cm, T);
      c.rotation.x = 0.08;
    }
    // head (local Y from neck to head centre)
    const hs = new THREE.Group();
    H.add(hs);
    this.headInner = hs;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 6), m.skin);
    cyl.position.y = 0.03; cyl.castShadow = true;
    hs.add(cyl);
    box(0.21, 0.25, 0.235, 0, 0.16, 0, m.skin, hs);
    box(0.04, 0.06, 0.045, 0, 0.145, 0.125, m.skin, hs);
    box(0.17, 0.028, 0.02, 0, 0.2, 0.12, m.dark, hs);
    box(0.035, 0.02, 0.01, 0.05, 0.178, 0.12, m.dark, hs);
    box(0.035, 0.02, 0.01, -0.05, 0.178, 0.12, m.dark, hs);
    if (L.beard) box(0.215, 0.1, 0.2, 0, 0.07, 0.035, m.hair, hs);
    const helm = L.helmet;
    if (helm === 'none' || helm === 'laurel') box(0.225, 0.07, 0.25, 0, 0.27, -0.005, m.hair, hs);
    if (helm === 'cap' || helm === 'horned' || helm === 'crest') {
      box(0.25, 0.13, 0.27, 0, 0.255, 0, m.metal, hs);
      box(0.29, 0.025, 0.31, 0, 0.2, 0, m.metal, hs);
      this.part.head.armor = 0.6;
    }
    if (helm === 'horned') {
      for (const sd of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 5), this.mat.bone || new THREE.MeshStandardMaterial({ color: '#e6dcc2', flatShading: true }));
        h.position.set(sd * 0.15, 0.32, 0);
        h.rotation.z = -sd * 0.9;
        h.castShadow = true;
        hs.add(h);
      }
    }
    if (helm === 'crest') {
      box(0.045, 0.2, 0.32, 0, 0.42, 0, m.plume, hs);
      box(0.02, 0.22, 0.05, 0.15, 0.36, 0, m.plume, hs);
      box(0.02, 0.22, 0.05, -0.15, 0.36, 0, m.plume, hs);
    }
    if (helm === 'galea') {
      box(0.27, 0.22, 0.29, 0, 0.21, 0, m.metal, hs);
      box(0.4, 0.025, 0.42, 0, 0.12, 0, m.metal, hs);
      box(0.2, 0.15, 0.03, 0, 0.16, 0.145, m.dark, hs);
      for (let i = -2; i <= 2; i++) box(0.012, 0.15, 0.035, i * 0.04, 0.16, 0.15, m.metal, hs);
      box(0.04, 0.13, 0.34, 0, 0.37, 0, m.metal, hs);
      box(0.06, 0.12, 0.36, 0, 0.47, -0.01, m.plume, hs);
      this.part.head.armor = 0.75;
    }
    if (helm === 'hood') {
      box(0.27, 0.24, 0.28, 0, 0.21, -0.01, m.cloth, hs);
      box(0.24, 0.2, 0.06, 0, 0.08, -0.13, m.cloth, hs);
      box(0.18, 0.05, 0.02, 0, 0.12, 0.125, m.accent, hs);
    }
    if (helm === 'mask') {
      box(0.27, 0.31, 0.29, 0, 0.17, 0, m.metal, hs);
      box(0.3, 0.06, 0.3, 0, 0.32, 0, m.metal, hs);
      box(0.05, 0.16, 0.36, 0, 0.42, 0, m.plume, hs);
      const em = this.mat.eyes || m.dark;
      box(0.07, 0.022, 0.012, 0.055, 0.19, 0.148, em, hs);
      box(0.07, 0.022, 0.012, -0.055, 0.19, 0.148, em, hs);
      box(0.02, 0.1, 0.012, 0, 0.13, 0.148, m.dark, hs);
      this.part.head.armor = 0.85;
    } else if (this.mat.eyes) {
      box(0.04, 0.02, 0.01, 0.05, 0.178, 0.125, this.mat.eyes, hs);
      box(0.04, 0.02, 0.01, -0.05, 0.178, 0.125, this.mat.eyes, hs);
    }
    if (helm === 'laurel') {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.025, 3, 10), new THREE.MeshStandardMaterial({ color: '#d6a640', metalness: 0.9, roughness: 0.3, flatShading: true }));
      t.rotation.x = Math.PI / 2; t.position.y = 0.24;
      hs.add(t);
    }
    if (L.headScale !== 1) hs.scale.setScalar(L.headScale);
    // arms (local Y from shoulder towards elbow)
    for (const sd of ['R', 'L']) {
      const U = this.part['uarm' + sd].g, F = this.part['farm' + sd].g;
      box(0.105 * b, 0.3, 0.105 * b, 0, 0.15, 0, m.skin, U);
      box(0.13 * b, 0.1, 0.13 * b, 0, 0.03, 0, m.skin, U);
      box(0.09 * b, 0.25, 0.09 * b, 0, 0.12, 0, m.skin, F);
      box(0.08, 0.1, 0.095, 0, 0.29, 0.0, m.skin, F);
      const armor = sd === 'R' ? L.armR : L.armL;
      if (armor === 'manica') {
        for (let i = 0; i < 4; i++) box(0.125 * b, 0.05, 0.125 * b, 0, 0.05 + i * 0.065, 0, m.metal, U);
        for (let i = 0; i < 3; i++) box(0.11 * b, 0.05, 0.11 * b, 0, 0.04 + i * 0.065, 0, m.metal, F);
        this.part['uarm' + sd].armor = 0.6; this.part['farm' + sd].armor = 0.6;
      } else if (armor === 'bracer') {
        box(0.105 * b, 0.15, 0.105 * b, 0, 0.13, 0, m.leather, F);
        this.part['farm' + sd].armor = 0.3;
      }
      if (sd === 'L' && L.shoulderL) {
        const gl = box(0.035, 0.26, 0.22, -0.1, 0.0, 0, m.metal, U);
        gl.rotation.z = 0.15;
        box(0.16, 0.05, 0.18, -0.03, 0.06, 0, m.metal, U);
        this.part.uarmL.armor = 0.7;
      }
    }
    // legs
    for (const sd of ['R', 'L']) {
      const Th = this.part['thigh' + sd].g, Sh = this.part['shin' + sd].g;
      box(0.14 * b, 0.45, 0.15 * b, 0, 0.225, 0, m.skin, Th);
      box(0.105 * b, 0.43, 0.11 * b, 0, 0.215, 0, m.skin, Sh);
      box(0.105, 0.07, 0.24, 0, 0.46, 0.055, m.leather, Sh);
      box(0.11 * b, 0.05, 0.115 * b, 0, 0.36, 0, m.leather, Sh);
      if (L.greaves) {
        box(0.125 * b, 0.3, 0.07, 0, 0.2, 0.045, m.metal, Sh);
        box(0.13 * b, 0.08, 0.12, 0, 0.02, 0.03, m.metal, Sh);
        this.part['shin' + sd].armor = 0.6;
      }
    }
    // scale
    if (s !== 1) for (const p of this.parts) p.g.scale.setScalar(s);
  }

  /** Merge every part's boxes into at most two vertex-coloured meshes (matte + metal). */
  _consolidate() {
    const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.8, flatShading: true });
    if (getEnv()) { metal.envMap = getEnv(); metal.envMapIntensity = 0.9; }
    const keep = [];
    const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
    const col = new THREE.Color();
    for (const p of this.parts) {
      p.g.updateMatrixWorld(true);
      _inv.copy(p.g.matrixWorld).invert();
      const buckets = { matte: [], metal: [] };
      const meshes = [];
      p.g.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const m of meshes) {
        const mt = m.material;
        if (!mt.isMeshStandardMaterial || mt.side === THREE.DoubleSide) continue; // eyes, capes stay separate
        _m.multiplyMatrices(_inv, m.matrixWorld);
        let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        geo.applyMatrix4(_m);
        for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
        col.copy(mt.color);
        const n = geo.attributes.position.count;
        const c = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
        (mt.metalness > 0.5 ? buckets.metal : buckets.matte).push(geo);
        m.parent.remove(m);
      }
      // reset inner transforms that were baked (head inner group scale)
      for (const ch of [...p.g.children]) if (!ch.isMesh && ch.children.length === 0) p.g.remove(ch);
      for (const [k, list] of Object.entries(buckets)) {
        if (!list.length) continue;
        const merged = mergeGeometries(list, false);
        const mesh = new THREE.Mesh(merged, k === 'metal' ? metal : matte);
        mesh.castShadow = true;
        p.g.add(mesh);
      }
    }
    this.mats = [matte, metal, ...this.mats.filter((m) => m.side === THREE.DoubleSide)];
    this.matte = matte;
    this.metalMat = metal;
  }

  setFlash(v) {
    if (v === this._flash) return;
    this._flash = v;
    for (const m of this.mats) m.emissive.setRGB(v * 0.9, v * 0.25, v * 0.2);
  }

  /** Solve joints from a local pose and write world positions. */
  solve(root, yaw, P) {
    const s = this.s, b = this.look.build, l = this.loc;
    for (let i = 0; i < NJ; i++) this.pj[i].copy(this.j[i]);
    _e.set(P.ln || 0, P.tw || 0, P.bd || 0, 'YXZ');
    _q.setFromEuler(_e);
    l[J.PELVIS].copy(P.pel);
    l[J.CHEST].set(0, LEN.spine1 * s, 0).applyQuaternion(_q).add(P.pel);
    l[J.NECK].set(0, (LEN.spine1 + LEN.spine2) * s, 0).applyQuaternion(_q).add(P.pel);
    _e.set(P.hp || 0, P.hy || 0, 0, 'YXZ');
    _qh.setFromEuler(_e).premultiply(_q);
    l[J.HEAD].set(0, LEN.neck * s, 0).applyQuaternion(_qh).add(l[J.NECK]);
    l[J.SHR].set(-LEN.shW * s * b, LEN.shY * s, 0).applyQuaternion(_q).add(P.pel);
    l[J.SHL].set(LEN.shW * s * b, LEN.shY * s, 0).applyQuaternion(_q).add(P.pel);
    _e.set(0, (P.tw || 0) * 0.35, 0, 'YXZ');
    _qy.setFromEuler(_e);
    l[J.HIR].set(-LEN.hipW * s * b, -0.03 * s, 0).applyQuaternion(_qy).add(P.pel);
    l[J.HIL].set(LEN.hipW * s * b, -0.03 * s, 0).applyQuaternion(_qy).add(P.pel);
    _v.set(0, 0, 1).applyQuaternion(_qy);
    if (P.kneeOut) _v.y += P.kneeOut;
    ik2(l[J.HIR], P.fR, LEN.thigh * s, LEN.shin * s, _w.copy(_v).add(_up.set(-0.15, 0, 0)), l[J.KNR], l[J.FTR]);
    ik2(l[J.HIL], P.fL, LEN.thigh * s, LEN.shin * s, _w.copy(_v).add(_up.set(0.15, 0, 0)), l[J.KNL], l[J.FTL]);
    ik2(l[J.SHR], P.hR, LEN.upper * s, LEN.fore * s, P.poleR || _w.set(-0.6, -0.7, -0.5), l[J.ELR], l[J.HAR]);
    ik2(l[J.SHL], P.hL, LEN.upper * s, LEN.fore * s, P.poleL || _w.set(0.6, -0.7, -0.5), l[J.ELL], l[J.HAL]);
    // to world
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = 0; i < NJ; i++) {
      const p = l[i];
      this.j[i].set(root.x + p.x * c + p.z * sn, root.y + p.y, root.z - p.x * sn + p.z * c);
    }
    // body forward & head forward (world)
    _fwd.set(0, 0, 1).applyQuaternion(_q);
    this.fwd = this.fwd || new THREE.Vector3();
    this.fwd.set(_fwd.x * c + _fwd.z * sn, _fwd.y, -_fwd.x * sn + _fwd.z * c);
    _hf.set(0, 0, 1).applyQuaternion(_qh);
    this.hfwd = this.hfwd || new THREE.Vector3();
    this.hfwd.set(_hf.x * c + _hf.z * sn, _hf.y, -_hf.x * sn + _hf.z * c);
    this.yaw = yaw;
  }

  /** local -> world direction */
  dirToWorld(v, out) {
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    return out.set(v.x * c + v.z * sn, v.y, -v.x * sn + v.z * c);
  }

  place() {
    const j = this.j;
    _up.subVectors(j[J.NECK], j[J.PELVIS]).normalize();
    for (const p of this.parts) {
      if (p.detached) continue;
      const ref = p.name === 'head' ? this.hfwd : this.fwd;
      placeSegment(p.g, j[p.a], j[p.b], ref, p.name === 'torso' ? null : _up);
    }
  }

  /** Create a ragdoll from the current pose. vel: initial body velocity, plus per-joint deltas from pj. */
  toRagdoll(dt, extra) {
    const pts = this.j.map((p, i) => {
      const r = i === J.HEAD ? 0.13 * this.s * this.headScale : i === J.PELVIS || i === J.CHEST ? 0.13 * this.s : 0.06 * this.s;
      const vel = _v.subVectors(p, this.pj[i]).multiplyScalar(Math.min(2, (1 / 90) / Math.max(dt, 1e-3)));
      if (vel.length() > 0.2) vel.setLength(0.2);
      const o = p.clone().sub(vel);
      if (extra) o.addScaledVector(extra, -1 / 90);
      return { p: p.clone(), o, r, pin: false };
    });
    const S = (a, b, min = false, sc = 1) => Ragdoll.stick(pts, a, b, min, sc);
    const sticks = [
      S(J.PELVIS, J.CHEST), S(J.CHEST, J.NECK), S(J.NECK, J.HEAD),
      S(J.CHEST, J.SHR), S(J.CHEST, J.SHL), S(J.SHR, J.SHL), S(J.NECK, J.SHR), S(J.NECK, J.SHL),
      S(J.SHR, J.ELR), S(J.ELR, J.HAR), S(J.SHL, J.ELL), S(J.ELL, J.HAL),
      S(J.PELVIS, J.HIR), S(J.PELVIS, J.HIL), S(J.HIR, J.HIL),
      S(J.HIR, J.KNR), S(J.KNR, J.FTR), S(J.HIL, J.KNL), S(J.KNL, J.FTL),
      S(J.SHR, J.PELVIS), S(J.SHL, J.PELVIS), S(J.HIR, J.CHEST), S(J.HIL, J.CHEST), S(J.SHR, J.HIL), S(J.SHL, J.HIR),
      S(J.HEAD, J.CHEST, true, 0.95), S(J.HEAD, J.SHR, true, 0.9), S(J.HEAD, J.SHL, true, 0.9),
    ];
    // joint limit-ish min distances so limbs don't fold through themselves
    const minD = (a, b, d) => ({ a, b, len: d * this.s, min: true });
    sticks.push(minD(J.SHR, J.HAR, 0.25), minD(J.SHL, J.HAL, 0.25), minD(J.HIR, J.FTR, 0.45), minD(J.HIL, J.FTL, 0.45));
    sticks.push(minD(J.HAR, J.PELVIS, 0.12), minD(J.HAL, J.PELVIS, 0.12), minD(J.FTR, J.FTL, 0.14), minD(J.KNR, J.KNL, 0.12));
    const parts = this.parts.filter((p) => !p.detached).map((p) => ({ g: p.g, a: p.a, b: p.b, name: p.name }));
    const rd = new Ragdoll(pts, sticks, parts, { torso: { pelvis: J.PELVIS, neck: J.NECK, shl: J.SHL, shr: J.SHR }, group: this.group });
    // detached limbs: cut them off so the invisible points do not pull the body
    for (const p of this.parts) {
      if (!p.detached) continue;
      const child = SUBTREE[p.name];
      if (child) rd.sticks = rd.sticks.filter((s) => child.has(s.a) === child.has(s.b));
    }
    return rd;
  }
}

export const SUBTREE = {
  head: new Set([J.HEAD]),
  uarmR: new Set([J.ELR, J.HAR]), farmR: new Set([J.HAR]),
  uarmL: new Set([J.ELL, J.HAL]), farmL: new Set([J.HAL]),
  thighR: new Set([J.KNR, J.FTR]), shinR: new Set([J.FTR]),
  thighL: new Set([J.KNL, J.FTL]), shinL: new Set([J.FTL]),
};
export const CUT_JOINT = { head: J.NECK, uarmR: J.SHR, farmR: J.ELR, uarmL: J.SHL, farmL: J.ELL, thighR: J.HIR, shinR: J.KNR, thighL: J.HIL, shinL: J.KNL };
