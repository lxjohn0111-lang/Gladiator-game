import * as THREE from 'three';
import { rand } from '../core/utils.js';
import { bloodSplatTexture } from '../render/textures.js';

export class Decals {
  constructor(scene, max = 260) {
    this.max = max;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: bloodSplatTexture(), transparent: true, depthWrite: false, roughness: 0.35, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.cursor = 0;
    this.filled = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    this._axis = new THREE.Vector3(0, 1, 0);
    this._last = 0;
    this.enabled = true;
  }

  add(x, z, size = 0.6, y = 0.012) {
    if (!this.enabled) return;
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.filled = Math.min(this.max, this.filled + 1);
    this._q.setFromAxisAngle(this._axis, Math.random() * Math.PI * 2);
    this._p.set(x, y + (i % 7) * 0.0006, z);
    this._s.set(size, 1, size * rand(0.7, 1.2));
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    const d = rand(0.55, 1.0);
    this._c.setRGB(d, d * 0.9, d * 0.9);
    this.mesh.setColorAt(i, this._c);
    this.mesh.count = this.filled;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** small drops from particles (rate limited) */
  drop(x, z, s) {
    const now = performance.now();
    if (now - this._last < 35) return;
    this._last = now;
    this.add(x, z, 0.12 + s * 3 + Math.random() * 0.2);
  }

  clear() { this.filled = 0; this.cursor = 0; this.mesh.count = 0; }
}
