import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_R, WALL_R, WALL_H, GATES, GATE_HALF, SPIKES, EMPEROR_A, BRAZIERS, GRATES } from './layout.js';
import * as T from '../render/textures.js';
import { createSky } from '../render/sky.js';
import { rand, randi, pick, wrapAngle, clamp } from '../core/utils.js';

const prep = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (arr) => mergeGeometries(arr.map((g) => {
  const n = prep(g);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  return n;
}), false);

function at(geo, x, y, z, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.setPosition(x, y, z);
  geo.applyMatrix4(m);
  return geo;
}
// polar placement: local frame where Z = radial outwards, X = tangential
function polar(geo, a, lx, ly, lz) {
  const ry = Math.PI / 2 - a;
  const m = new THREE.Matrix4().makeRotationY(ry);
  const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(m);
  m.setPosition(p);
  geo.applyMatrix4(m);
  return geo;
}

const SRGB = (h) => new THREE.Color(h);

export class World {
  constructor(game, quality = 1) {
    this.game = game;
    this.scene = game.scene;
    this.quality = quality;
    this.time = 0;
    this.timeU = { value: 0 };
    this.torch = 0.3;
    this.rays = 0.5;
    this.gates = [];
    this.fires = [];
    this.lights = [];
    this.brazierPos = [];
    this.throwSeats = [];
    this._mat();
    this._lights();
    this._sky();
    this._floor();
    this._wall();
    this._gates();
    this._spikes();
    this._stands();
    this._crowd();
    this._emperorBox();
    this._braziers();
    this._velarium();
    this._rays();
    this._grates();
    this._banners();
    this._props();
    this._weather();
  }

  _mat() {
    const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.92, metalness: 0, flatShading: true }, o));
    this.M = {
      sand: new THREE.MeshStandardMaterial({ map: T.sandTexture(), roughness: 1, metalness: 0 }),
      sandEdge: std({ color: '#b8925c', roughness: 1 }),
      plaster: std({ map: T.plasterTexture() }),
      stone: std({ map: T.stoneTexture('#a38b73', '#55473a', 4, 6), side: THREE.DoubleSide }),
      stoneDark: std({ map: T.stoneTexture('#7a6858', '#3a3029', 5, 4) }),
      marble: std({ map: T.marbleTexture(), roughness: 0.7 }),
      iron: std({ color: '#3b3733', metalness: 0.75, roughness: 0.45 }),
      ironRust: std({ color: '#5a3a2a', metalness: 0.5, roughness: 0.7 }),
      bronze: std({ color: '#a8743a', metalness: 0.85, roughness: 0.35 }),
      wood: std({ map: T.woodTexture() }),
      dark: new THREE.MeshBasicMaterial({ color: '#0a0604', side: THREE.DoubleSide }),
      purple: std({ color: '#4a1a4e' }),
      gold: std({ color: '#d6a640', metalness: 0.9, roughness: 0.3 }),
      coal: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.1, 0.3) }),
      bone: std({ color: '#d9cfb8' }),
    };
    const arch = document.createElement('canvas');
    arch.width = 128; arch.height = 128;
    const g = arch.getContext('2d');
    g.fillStyle = '#9c8670'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'; g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); }
    g.fillStyle = '#1a120c';
    g.beginPath(); g.moveTo(24, 128); g.lineTo(24, 58); g.arc(64, 58, 40, Math.PI, 0); g.lineTo(104, 128); g.fill();
    g.strokeStyle = '#c9b59a'; g.lineWidth = 6; g.beginPath(); g.arc(64, 58, 44, Math.PI, 0); g.stroke();
    g.fillStyle = '#7e6a56'; g.fillRect(0, 0, 128, 10);
    const at2 = new THREE.CanvasTexture(arch);
    at2.colorSpace = THREE.SRGBColorSpace;
    at2.wrapS = at2.wrapT = THREE.RepeatWrapping;
    at2.repeat.set(56, 1);
    this.M.arches = std({ map: at2, side: THREE.DoubleSide });
    this.M.stone.map.repeat.set(80, 13);
    this.M.stoneDark.map.repeat.set(2, 1);
  }

  _lights() {
    const s = this.scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sz = this.quality === 0 ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    const sc = this.sun.shadow.camera;
    sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 5; sc.far = 150;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    s.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xaaccee, 0x886644, 1);
    s.add(this.hemi);
  }

  _sky() {
    this.sky = createSky();
    this.scene.add(this.sky.mesh);
  }

  _floor() {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(36, 96), this.M.sand);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    // sand piled against the wall
    const pts = [new THREE.Vector2(14.4, 0.0), new THREE.Vector2(15.2, 0.08), new THREE.Vector2(WALL_R + 0.05, 0.28)];
    const edge = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), this.M.sandEdge);
    edge.receiveShadow = true;
    this.scene.add(edge);
  }

  _inGate(a, pad = 0) {
    for (const g of GATES) if (Math.abs(wrapAngle(a - g.a)) < GATE_HALF + pad) return true;
    return false;
  }
  _inSpike(a, pad = 0) {
    for (const s of SPIKES) if (Math.abs(wrapAngle(a - s.a)) < s.half + pad) return true;
    return false;
  }
  _inEmperor(a, pad = 0) { return Math.abs(wrapAngle(a - EMPEROR_A)) < 0.17 + pad; }

  _wall() {
    const N = 120;
    const wall = [], marble = [];
    const seg = (Math.PI * 2) / N;
    const chord = 2 * (WALL_R + 0.45) * Math.sin(seg / 2) + 0.03;
    for (let i = 0; i < N; i++) {
      const a = i * seg;
      if (this._inGate(a, seg * 0.2)) continue;
      wall.push(polar(new THREE.BoxGeometry(chord, WALL_H, 0.9), a, 0, WALL_H / 2, WALL_R + 0.45));
      if (i % 5 === 0 && !this._inGate(a, 0.08) && !this._inSpike(a, 0.02)) {
        marble.push(polar(new THREE.BoxGeometry(0.45, WALL_H, 0.3), a, 0, WALL_H / 2, WALL_R - 0.08));
        marble.push(polar(new THREE.BoxGeometry(0.6, 0.25, 0.42), a, 0, 0.12, WALL_R - 0.1));
      }
    }
    // cornice ring over everything (incl. gates)
    for (let i = 0; i < N; i++) {
      const a = i * seg;
      marble.push(polar(new THREE.BoxGeometry(chord + 0.06, 0.3, 1.7), a, 0, WALL_H + 0.15, WALL_R + 0.55));
      marble.push(polar(new THREE.BoxGeometry(chord + 0.06, 0.55, 0.2), a, 0, WALL_H + 0.55, WALL_R - 0.15));
    }
    const wm = new THREE.Mesh(merge(wall), this.M.plaster);
    wm.receiveShadow = true; wm.castShadow = true;
    const mm = new THREE.Mesh(merge(marble), this.M.marble);
    mm.receiveShadow = true; mm.castShadow = true;
    this.scene.add(wm, mm);
  }

  _gates() {
    for (let gi = 0; gi < GATES.length; gi++) {
      const a = GATES[gi].a;
      const stone = [], marble = [], dark = [];
      stone.push(polar(new THREE.BoxGeometry(0.6, 3.0, 5.4), a, -1.75, 1.5, WALL_R + 2.6));
      stone.push(polar(new THREE.BoxGeometry(0.6, 3.0, 5.4), a, 1.75, 1.5, WALL_R + 2.6));
      stone.push(polar(new THREE.BoxGeometry(4.1, 0.5, 5.4), a, 0, 3.05, WALL_R + 2.6));
      dark.push(polar(new THREE.PlaneGeometry(3, 3), a, 0, 1.5, WALL_R + 5.2));
      marble.push(polar(new THREE.BoxGeometry(0.55, WALL_H, 1.05), a, -1.72, WALL_H / 2, WALL_R + 0.45));
      marble.push(polar(new THREE.BoxGeometry(0.55, WALL_H, 1.05), a, 1.72, WALL_H / 2, WALL_R + 0.45));
      marble.push(polar(new THREE.BoxGeometry(3.5, 0.55, 1.05), a, 0, 3.0, WALL_R + 0.45));
      marble.push(polar(new THREE.BoxGeometry(0.5, 0.65, 0.2), a, 0, 3.0, WALL_R - 0.12));
      const sm = new THREE.Mesh(merge(stone), this.M.stoneDark);
      sm.receiveShadow = true; sm.castShadow = true;
      const mm = new THREE.Mesh(merge(marble), this.M.marble);
      mm.castShadow = true; mm.receiveShadow = true;
      const dm = new THREE.Mesh(merge(dark), this.M.dark);
      this.scene.add(sm, mm, dm);
      // portcullis
      const bars = [];
      for (let x = -1.3; x <= 1.31; x += 0.325) bars.push(at(new THREE.BoxGeometry(0.07, 2.9, 0.07), x, 1.45, 0));
      for (const y of [0.35, 1.1, 1.85, 2.6]) bars.push(at(new THREE.BoxGeometry(2.75, 0.07, 0.07), 0, y, 0));
      for (let x = -1.3; x <= 1.31; x += 0.325) bars.push(at(new THREE.ConeGeometry(0.05, 0.18, 4), x, -0.08, 0, 0, Math.PI));
      const pc = new THREE.Mesh(merge(bars), this.M.iron);
      pc.castShadow = true;
      const pg = new THREE.Group();
      pg.add(pc);
      pg.rotation.y = Math.PI / 2 - a;
      const base = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(WALL_R + 0.25);
      pg.position.copy(base);
      this.scene.add(pg);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const right = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
      // torches flanking the gate
      const tl = dir.clone().multiplyScalar(WALL_R - 0.12).addScaledVector(right, -2.25).setY(2.45);
      const tr = dir.clone().multiplyScalar(WALL_R - 0.12).addScaledVector(right, 2.25).setY(2.45);
      for (const tp of [tl, tr]) {
        const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.35, 6), this.M.bronze);
        holder.position.copy(tp).setY(2.25);
        this.scene.add(holder);
        this.fires.push({ p: tp.clone(), s: 0.45, torch: true });
      }
      this.gates.push({
        i: gi, a, dir, right, port: pg, open: 0, target: 0,
        inner: dir.clone().multiplyScalar(ARENA_R - 1.2),
        mouth: dir.clone().multiplyScalar(WALL_R - 0.2),
        spawn: dir.clone().multiplyScalar(WALL_R + 3.6),
        closeAt: 0,
      });
    }
  }

  openGate(i, holdSeconds = 4) {
    const g = this.gates[i];
    if (!g) return;
    if (g.target !== 1 && this.game.audio) { this.game.audio.rumble(1.3, 0.35); }
    g.target = 1;
    g.closeAt = this.time + holdSeconds;
  }

  _spikes() {
    const iron = [], tips = [];
    for (const s of SPIKES) {
      const n = 10;
      for (let k = 0; k < n; k++) {
        const a = s.a - s.half + (k + 0.5) * (s.half * 2 / n);
        const chord = 2 * WALL_R * Math.sin(s.half / n) + 0.02;
        iron.push(polar(new THREE.BoxGeometry(chord, 2.3, 0.12), a, 0, 1.45, WALL_R - 0.04));
        for (const y of [0.75, 1.2, 1.65, 2.1]) {
          const off = (y * 10) % 2 ? 0.0 : (s.half / n) * 0.5;
          const ca = a + off;
          const cone = new THREE.ConeGeometry(0.065, 0.6, 5);
          cone.rotateX(-Math.PI / 2);
          iron.push(polar(cone, ca, 0, y, WALL_R - 0.4));
          const tip = new THREE.ConeGeometry(0.03, 0.16, 5);
          tip.rotateX(-Math.PI / 2);
          tips.push(polar(tip, ca, 0, y, WALL_R - 0.66));
        }
      }
      // skull ornament above the panel
      iron.push(polar(new THREE.BoxGeometry(0.35, 0.3, 0.3), s.a, 0, 2.85, WALL_R - 0.1));
    }
    const m = new THREE.Mesh(merge(iron), this.M.iron);
    m.castShadow = true; m.receiveShadow = true;
    const tm = new THREE.Mesh(merge(tips), this.M.ironRust);
    this.scene.add(m, tm);
  }

  _stands() {
    const r0 = WALL_R + 0.95, y0 = WALL_H + 0.3, D = 1.15, Hs = 0.6, N = 12;
    this.rows = { r0, y0, D, Hs, N };
    const pts = [new THREE.Vector2(WALL_R + 0.0, WALL_H + 0.82), new THREE.Vector2(r0, WALL_H + 0.82), new THREE.Vector2(r0, y0)];
    for (let k = 0; k < N; k++) {
      pts.push(new THREE.Vector2(r0 + (k + 1) * D, y0 + k * Hs));
      pts.push(new THREE.Vector2(r0 + (k + 1) * D, y0 + (k + 1) * Hs));
    }
    const lathe = new THREE.LatheGeometry(pts.reverse(), 160);
    const m = new THREE.Mesh(lathe, this.M.stone);
    m.receiveShadow = true;
    this.scene.add(m);
    const topR = r0 + N * D, topY = y0 + N * Hs;
    this.topR = topR; this.topY = topY;
    const back = new THREE.LatheGeometry([new THREE.Vector2(topR + 0.6, topY + 6.2), new THREE.Vector2(topR, topY + 6.2), new THREE.Vector2(topR, topY)], 160);
    const bm = new THREE.Mesh(back, this.M.arches);
    bm.receiveShadow = true; bm.castShadow = true;
    this.scene.add(bm);
    const rim = new THREE.LatheGeometry([new THREE.Vector2(topR + 0.9, topY + 6.2), new THREE.Vector2(topR + 0.9, topY + 6.9), new THREE.Vector2(topR - 0.3, topY + 6.9), new THREE.Vector2(topR - 0.3, topY + 6.2)], 160);
    const rm = new THREE.Mesh(rim, this.M.marble);
    rm.castShadow = true;
    this.scene.add(rm);
  }

  _crowd() {
    const { r0, y0, D, Hs, N } = this.rows;
    const density = this.quality === 0 ? 0.5 : 0.82;
    const spacing = 0.62;
    const tunics = ['#e9e0cf', '#d8c9a8', '#9e2a1c', '#b5562c', '#3e5c7a', '#5d6b3a', '#7a5a8a', '#c9a04a', '#6b4a32', '#2f3d4f', '#b8b2a5', '#8a2f40', '#e2d7bf', '#a63a24'];
    const skins = ['#e0b48c', '#c98f62', '#9a6a44', '#6e4a32', '#f0caa5', '#b07a52'];
    const people = [];
    for (let k = 0; k < N; k++) {
      const r = r0 + k * D + D * 0.48;
      const y = y0 + k * Hs;
      const n = Math.floor((Math.PI * 2 * r) / spacing);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (k % 2) * 0.01;
        if (this._inEmperor(a, 0.02) && k < 6) continue;
        if (Math.random() > density) continue;
        people.push({ a: a + rand(-0.004, 0.004), r: r + rand(-0.12, 0.12), y, k });
      }
    }
    const count = people.length;
    // box template
    const tpl = new THREE.BoxGeometry(1, 1, 1);
    const tp = tpl.attributes.position.array, tn = tpl.attributes.normal.array, ti = tpl.index.array;
    const parts = 4; // body, head, armL, armR
    const vPer = 24 * parts, iPer = 36 * parts;
    const pos = new Float32Array(count * vPer * 3);
    const nor = new Float32Array(count * vPer * 3);
    const col = new Float32Array(count * vPer * 3);
    const seed = new Float32Array(count * vPer);
    const part = new Float32Array(count * vPer);
    const ang = new Float32Array(count * vPer);
    const idx = new Uint32Array(count * iPer);
    let v = 0, ii = 0;
    const c = new THREE.Color(), sk = new THREE.Color();
    for (let p = 0; p < count; p++) {
      const P = people[p];
      const ca = Math.cos(P.a), sa = Math.sin(P.a);
      // inward = -(ca, sa); right = (-sa, ca)
      const bx = ca * P.r, bz = sa * P.r;
      const s = Math.random();
      const sc = rand(0.88, 1.08);
      c.set(pick(tunics)).convertSRGBToLinear();
      sk.set(pick(skins)).convertSRGBToLinear();
      const defs = [
        [0, 0.4 * sc, 0, 0.42, 0.8 * sc, 0.3, c, 0],
        [0, (0.92) * sc, 0.02, 0.24, 0.24, 0.24, sk, 1],
        [-0.27, 0.55 * sc, 0, 0.1, 0.42, 0.11, sk, 2],
        [0.27, 0.55 * sc, 0, 0.1, 0.42, 0.11, sk, 2],
      ];
      for (const [lx, ly, lz, sx, sy, sz, cc, pt] of defs) {
        const base = v;
        for (let j = 0; j < 24; j++) {
          const x = tp[j * 3] * sx + lx, y = tp[j * 3 + 1] * sy + ly, z = tp[j * 3 + 2] * sz + lz;
          // local x->right(-sa,ca), z->inward(-ca,-sa)
          const wx = bx + x * -sa + z * -ca;
          const wz = bz + x * ca + z * -sa;
          pos[v * 3] = wx; pos[v * 3 + 1] = P.y + y; pos[v * 3 + 2] = wz;
          const nx = tn[j * 3], ny = tn[j * 3 + 1], nz = tn[j * 3 + 2];
          nor[v * 3] = nx * -sa + nz * -ca; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nx * ca + nz * -sa;
          col[v * 3] = cc.r; col[v * 3 + 1] = cc.g; col[v * 3 + 2] = cc.b;
          seed[v] = s; part[v] = pt; ang[v] = P.a;
          v++;
        }
        for (let j = 0; j < 36; j++) idx[ii++] = base + ti[j];
      }
      if (P.k < 4 && p % 9 === 0) this.throwSeats.push(new THREE.Vector3(bx, P.y + 1.2, bz));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(ang, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    this.crowdU = {
      uTime: this.timeU, uHype: { value: 0.2 }, uCheer: { value: 0 }, uWave: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uSunInt: { value: 3 },
      uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uHemiInt: { value: 1 },
      uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.01 }, uTorch: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.crowdU,
      vertexColors: true,
      vertexShader: /* glsl */`
        attribute float aSeed; attribute float aPart; attribute float aAngle;
        uniform float uTime, uHype, uCheer, uWave, uSunInt, uHemiInt, uFogDensity, uTorch;
        uniform vec3 uSunDir, uSunColor, uSky, uGround;
        varying vec3 vCol; varying float vFog;
        void main(){
          vec3 p = position;
          float s = aSeed;
          float act = step(0.55 - uHype * 0.55 - uCheer * 0.6, fract(s * 7.31));
          float freq = 5.0 + fract(s * 3.7) * 6.0;
          float jump = max(0.0, sin(uTime * freq + s * 61.0));
          float amp = (0.012 + uHype * 0.12 + uCheer * 0.2) * act;
          float wv = uWave * smoothstep(0.82, 1.0, sin(aAngle * 2.0 - uTime * 2.6));
          p.y += jump * amp + wv * 0.32;
          if (aPart > 1.5) {
            float raise = clamp(uHype * 1.2 + uCheer * 1.4 + wv * 2.0 - fract(s * 13.1) * 1.1, 0.0, 1.0);
            p.y += raise * 0.44;
          }
          vec3 n = normal;
          float ndl = max(dot(n, normalize(uSunDir)), 0.0);
          vec3 hemi = mix(uGround, uSky, n.y * 0.5 + 0.5) * uHemiInt;
          vCol = color * (hemi * 0.42 + uSunColor * ndl * uSunInt * 0.3 + vec3(1.0, 0.5, 0.2) * uTorch * 0.04);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = length(mv.xyz);
          vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uFogColor;
        varying vec3 vCol; varying float vFog;
        void main(){ gl_FragColor = vec4(mix(vCol, uFogColor, vFog), 1.0); }`,
    });
    this.crowdMesh = new THREE.Mesh(geo, mat);
    this.crowdMesh.frustumCulled = false;
    this.scene.add(this.crowdMesh);
    this.crowdCount = count;
  }

  randomThrowSeat() { return pick(this.throwSeats).clone(); }

  _emperorBox() {
    const a = EMPEROR_A;
    const marble = [], purple = [], gold = [];
    marble.push(polar(new THREE.BoxGeometry(5.2, 0.4, 3.4), a, 0, WALL_H + 0.2, WALL_R + 0.95));
    marble.push(polar(new THREE.BoxGeometry(5.2, 0.95, 0.22), a, 0, WALL_H + 0.85, WALL_R - 0.62));
    for (const x of [-2.35, 2.35]) for (const z of [-0.5, 2.3]) {
      marble.push(polar(new THREE.CylinderGeometry(0.17, 0.2, 3.4, 8), a, x, WALL_H + 2.1, WALL_R + z));
    }
    purple.push(polar(new THREE.BoxGeometry(5.6, 0.32, 3.8), a, 0, WALL_H + 3.85, WALL_R + 0.95));
    purple.push(polar(new THREE.BoxGeometry(4.8, 0.65, 0.06), a, 0, WALL_H + 0.85, WALL_R - 0.76));
    gold.push(polar(new THREE.BoxGeometry(5.7, 0.08, 3.9), a, 0, WALL_H + 3.67, WALL_R + 0.95));
    const ped = new THREE.CylinderGeometry(2.9, 2.9, 3.6, 3, 1);
    ped.rotateZ(Math.PI / 2);
    ped.rotateY(Math.PI / 2);
    ped.scale(1, 0.38, 1);
    purple.push(polar(ped, a, 0, WALL_H + 4.55, WALL_R + 0.95));
    // throne
    gold.push(polar(new THREE.BoxGeometry(1.1, 1.6, 0.25), a, 0, WALL_H + 1.2, WALL_R + 1.9));
    const mm = new THREE.Mesh(merge(marble), this.M.marble);
    const pm = new THREE.Mesh(merge(purple), this.M.purple);
    const gm = new THREE.Mesh(merge(gold), this.M.gold);
    for (const m of [mm, pm, gm]) { m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
    // long imperial banners down the podium wall
    const btex = T.clothTexture('#4a1a4e', '#e0b75e', 'eagle');
    const bmat = this._clothMat(btex);
    for (const x of [-1.5, 1.5]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.0, 1, 6), bmat);
      polarObj(b, a, x, WALL_H - 1.5, WALL_R - 0.36, Math.PI);
      this.scene.add(b);
    }
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    this.emperorPos = dir.clone().multiplyScalar(WALL_R - 0.1).setY(WALL_H + 0.4);
    this.emperorYaw = Math.atan2(-dir.x, -dir.z);
  }

  _clothMat(map) {
    const mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.95, flatShading: true });
    const tu = this.timeU;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = tu;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.4;
        float w = (1.0 - uv.y);
        transformed.z += sin(uTime * 2.1 + position.y * 2.2 + ph) * 0.07 * w + sin(uTime * 3.7 + position.x * 4.0 + ph) * 0.02 * w;`);
    };
    return mat;
  }

  _braziers() {
    const bronze = [], coal = [];
    for (const b of BRAZIERS) {
      const x = Math.cos(b.a) * b.r, z = Math.sin(b.a) * b.r;
      this.brazierPos.push({ x, z });
      for (let k = 0; k < 3; k++) {
        const la = (k / 3) * Math.PI * 2;
        const leg = new THREE.CylinderGeometry(0.035, 0.05, 1.3, 5);
        leg.rotateZ(0.22);
        leg.rotateY(la);
        at(leg, x + Math.cos(la) * 0.18, 0.62, z - Math.sin(la) * 0.18);
        bronze.push(leg);
      }
      bronze.push(at(new THREE.CylinderGeometry(0.5, 0.22, 0.38, 10, 1, true), x, 1.32, z));
      bronze.push(at(new THREE.TorusGeometry(0.5, 0.05, 4, 10), x, 1.51, z, 0, Math.PI / 2));
      bronze.push(at(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10), x, 1.14, z));
      coal.push(at(new THREE.CylinderGeometry(0.43, 0.3, 0.12, 8), x, 1.42, z));
      this.fires.push({ p: new THREE.Vector3(x, 1.52, z), s: 1, torch: false });
    }
    const bm = new THREE.Mesh(merge(bronze), this.M.bronze);
    bm.castShadow = true;
    const cm = new THREE.Mesh(merge(coal), this.M.coal);
    this.scene.add(bm, cm);
    for (let i = 0; i < BRAZIERS.length; i += 2) {
      const f = this.fires.find((ff) => !ff.torch && Math.abs(ff.p.x - this.brazierPos[i].x) < 0.01 && Math.abs(ff.p.z - this.brazierPos[i].z) < 0.01);
      const l = new THREE.PointLight(0xff8a3a, 10, 18, 1.7);
      l.position.copy(f.p).setY(2.0);
      this.scene.add(l);
      this.lights.push({ l, base: 1, ph: Math.random() * 10 });
    }
  }

  _velarium() {
    const masts = [];
    const R = this.topR + 0.3, Y = this.topY + 6.9;
    const n = 40;
    const sailPos = [], sailCol = [], sailIdx = [], sailUv = [];
    let vb = 0;
    const cA = new THREE.Color('#ffffff'), cB = new THREE.Color('#e8dcc8');
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      masts.push(at(new THREE.CylinderGeometry(0.12, 0.16, 6, 5), Math.cos(a0) * R, Y + 3, Math.sin(a0) * R));
      if (i % 5 === 2) continue;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const cc = i % 2 ? cA : cB;
      const S = 4;
      for (let u = 0; u <= S; u++) for (let v = 0; v <= S; v++) {
        const fu = u / S, fv = v / S;
        const ang = a0 + 0.012 + (a1 - a0 - 0.024) * fu;
        const rr = R - 0.2 + (21.5 - R) * fv;
        const yy = Y + 5.4 + (Y + 1.4 - (Y + 5.4)) * fv - Math.sin(fu * Math.PI) * Math.sin(fv * Math.PI) * 0.7;
        sailPos.push(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
        sailCol.push(cc.r, cc.g, cc.b);
        sailUv.push(fu, fv * 3);
      }
      for (let u = 0; u < S; u++) for (let v = 0; v < S; v++) {
        const a = vb + u * (S + 1) + v, b = a + 1, c = a + (S + 1), d = c + 1;
        sailIdx.push(a, c, b, b, c, d);
      }
      vb += (S + 1) * (S + 1);
    }
    const mm = new THREE.Mesh(merge(masts), this.M.wood);
    mm.castShadow = true;
    this.scene.add(mm);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sailPos, 3));
    sg.setAttribute('color', new THREE.Float32BufferAttribute(sailCol, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(sailUv, 2));
    sg.setIndex(sailIdx);
    sg.computeVertexNormals();
    const sailTex = T.velariumTexture('#efe2c4', '#b8402a');
    sailTex.repeat.set(1, 1);
    const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ map: sailTex, side: THREE.DoubleSide, emissive: new THREE.Color('#4a3424'), emissiveMap: sailTex, flatShading: true }));
    this.sailMat = sm.material;
    sm.castShadow = true;
    sm.receiveShadow = true;
    this.scene.add(sm);
  }

  _rays() {
    this.rayU = { uInt: { value: 0.5 }, uColor: { value: new THREE.Color(1, 0.85, 0.6) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.rayU,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`
        uniform float uInt; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
          gl_FragColor = vec4(uColor * e * along * uInt * 0.09, 1.0); }`,
    });
    this.rayMeshes = [];
    const pts = [[-4, -6], [5, -3], [-8, 4], [2, 8], [9, 2], [-2, 1], [6, -9]];
    for (const [x, z] of pts) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rand(1.0, 1.8), rand(1.4, 2.4), 40, 10, 1, true), mat);
      m.userData.ground = new THREE.Vector3(x, 0, z);
      m.frustumCulled = false;
      m.renderOrder = 4;
      this.scene.add(m);
      this.rayMeshes.push(m);
    }
  }

  _grates() {
    const iron = [], dark = [];
    for (const g of GRATES) {
      dark.push(at(new THREE.BoxGeometry(2.3, 0.02, 2.3), g.x, 0.005, g.z));
      for (let k = -3; k <= 3; k++) {
        iron.push(at(new THREE.BoxGeometry(2.3, 0.06, 0.07), g.x, 0.03, g.z + k * 0.32));
        iron.push(at(new THREE.BoxGeometry(0.07, 0.06, 2.3), g.x + k * 0.32, 0.03, g.z));
      }
      iron.push(at(new THREE.BoxGeometry(2.5, 0.08, 0.12), g.x, 0.04, g.z - 1.2));
      iron.push(at(new THREE.BoxGeometry(2.5, 0.08, 0.12), g.x, 0.04, g.z + 1.2));
      iron.push(at(new THREE.BoxGeometry(0.12, 0.08, 2.5), g.x - 1.2, 0.04, g.z));
      iron.push(at(new THREE.BoxGeometry(0.12, 0.08, 2.5), g.x + 1.2, 0.04, g.z));
    }
    this.grateGlowMat = new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 1 });
    const dm = new THREE.Mesh(merge(dark), this.grateGlowMat);
    const im = new THREE.Mesh(merge(iron), this.M.iron);
    im.receiveShadow = true;
    this.scene.add(dm, im);
  }

  _banners() {
    const kinds = ['eagle', 'mars', 'jupiter', 'apollo', 'laurel'];
    const mats = kinds.map((k, i) => this._clothMat(T.clothTexture(i % 2 ? '#8e1b12' : '#6e1410', '#e0b75e', k)));
    let n = 0;
    const place = (a) => {
      if (this._inEmperor(a, 0.12)) return;
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0, 1, 6), mats[n++ % mats.length]);
      polarObj(b, a, 0, WALL_H - 1.05, WALL_R - 0.3, Math.PI);
      b.castShadow = false;
      b.receiveShadow = true;
      this.scene.add(b);
    };
    for (const g of GATES) { place(g.a - 0.2); place(g.a + 0.2); }
    for (const s of SPIKES) { place(s.a - 0.3); place(s.a + 0.3); }
  }

  _props() {
    const wood = [], bone = [], iron = [], stone = [];
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2);
      if (this._inGate(a, 0.15)) continue;
      const r = rand(13.4, 14.6);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const kind = i % 4;
      if (kind === 0) wood.push(at(new THREE.CylinderGeometry(0.03, 0.03, rand(0.8, 1.4), 5), x, 0.05, z, rand(0, 3), Math.PI / 2 - 0.05));
      else if (kind === 1) { bone.push(at(new THREE.BoxGeometry(0.17, 0.15, 0.19), x, 0.07, z, rand(0, 3), 0.3)); bone.push(at(new THREE.BoxGeometry(0.3, 0.04, 0.04), x + 0.3, 0.02, z + 0.1, rand(0, 3))); }
      else if (kind === 2) iron.push(at(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 10), x, 0.06, z, rand(0, 3), 0.25));
      else stone.push(at(new THREE.IcosahedronGeometry(rand(0.2, 0.45), 0), x, 0.1, z, rand(0, 3), rand(0, 3)));
    }
    const add = (arr, m) => { if (!arr.length) return; const mesh = new THREE.Mesh(merge(arr), m); mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh); };
    add(wood, this.M.wood); add(bone, this.M.bone); add(iron, this.M.bronze); add(stone, this.M.stoneDark);
  }

  _weather() {
    // dust motes floating in the sunbeams
    const n = 500;
    const dp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 15;
      dp[i * 3] = Math.cos(a) * r; dp[i * 3 + 1] = rand(0.2, 9); dp[i * 3 + 2] = Math.sin(a) * r;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dustMat = new THREE.PointsMaterial({ color: new THREE.Color(1.2, 0.9, 0.55), size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
    this.dustPts = new THREE.Points(dg, this.dustMat);
    this.dustPts.frustumCulled = false;
    this.scene.add(this.dustPts);
    // rain
    const rn = this.quality === 0 ? 700 : 1500;
    const rp = new Float32Array(rn * 6);
    for (let i = 0; i < rn; i++) {
      const x = rand(-25, 25), y = rand(0, 26), z = rand(-25, 25);
      rp.set([x, y, z, x + 0.05, y + 0.7, z + 0.02], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 0.65, 0.75), transparent: true, opacity: 0, depthWrite: false });
    this.rain = new THREE.LineSegments(rg, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
    this.rainN = rn;
    // ash
    const an = 700;
    const ap = new Float32Array(an * 3);
    for (let i = 0; i < an; i++) { ap[i * 3] = rand(-25, 25); ap[i * 3 + 1] = rand(0, 22); ap[i * 3 + 2] = rand(-25, 25); }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.BufferAttribute(ap, 3));
    this.ashMat = new THREE.PointsMaterial({ color: new THREE.Color(0.5, 0.45, 0.42), size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
    this.ash = new THREE.Points(ag, this.ashMat);
    this.ash.frustumCulled = false;
    this.ash.visible = false;
    this.scene.add(this.ash);
  }

  setTorch(v) { this.torch = v; }
  setRays(v) { this.rays = v; }

  clampActor(p, rad = 0.4, inTunnel = false) {
    let hit = false;
    for (const b of this.brazierPos) {
      const dx = p.x - b.x, dz = p.z - b.z;
      const md = rad + 0.4;
      const d2 = dx * dx + dz * dz;
      if (d2 < md * md && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        p.x = b.x + (dx / d) * md; p.z = b.z + (dz / d) * md;
        hit = true;
      }
    }
    if (inTunnel) return hit;
    const r = Math.hypot(p.x, p.z);
    const maxR = ARENA_R + 0.4 - rad;
    if (r > maxR) { p.x *= maxR / r; p.z *= maxR / r; hit = true; }
    return hit;
  }

  update(dt, camera, atmos, crowd) {
    this.time += dt;
    this.timeU.value = this.time;
    const cam = camera.position;
    this.sky.mesh.position.copy(cam);
    this.sky.uniforms.uTime.value = this.time;
    // crowd
    const u = this.crowdU;
    u.uHype.value += ((crowd ? crowd.hype : 0.2) - u.uHype.value) * Math.min(1, dt * 2);
    u.uCheer.value = Math.max(0, u.uCheer.value - dt * 0.8);
    u.uWave.value += ((crowd && crowd.tier >= 4 ? 1 : 0) - u.uWave.value) * Math.min(1, dt);
    u.uSunDir.value.copy(atmos.sunDir);
    u.uSunColor.value.copy(this.sun.color);
    u.uSunInt.value = this.sun.intensity;
    u.uSky.value.copy(this.hemi.color);
    u.uGround.value.copy(this.hemi.groundColor);
    u.uHemiInt.value = this.hemi.intensity;
    u.uFogColor.value.copy(this.scene.fog.color);
    u.uFogDensity.value = this.scene.fog.density;
    u.uTorch.value = this.torch;
    // fires
    const P = this.game.particles;
    const q = this.quality === 0 ? 0.5 : 1;
    for (const f of this.fires) {
      const dist = f.p.distanceTo(cam);
      const rate = (f.torch ? 14 : 26) * q * (dist > 25 ? 0.4 : 1) * (0.6 + Math.min(1, this.torch) * 0.6);
      f.acc = (f.acc || 0) + rate * dt;
      while (f.acc > 1) { f.acc -= 1; P.fire(f.p, f.s, 1); }
      if (Math.random() < dt * 3 * q) P.ember(f.p, f.s);
      if (!f.torch && Math.random() < dt * 0.8 * q) P.smoke(f.p, 1);
    }
    for (const L of this.lights) {
      L.ph += dt * 9;
      const fl = 0.82 + Math.sin(L.ph) * 0.08 + Math.sin(L.ph * 2.3) * 0.06 + Math.random() * 0.05;
      L.l.intensity = (4 + this.torch * 16) * fl;
    }
    // gates
    for (const g of this.gates) {
      if (g.target === 1 && this.time > g.closeAt) g.target = 0;
      const prev = g.open;
      g.open += (g.target - g.open) * Math.min(1, dt * (g.target ? 1.6 : 3));
      g.port.position.y = g.open * 2.75;
      if (prev > 0.05 && g.open <= 0.05 && g.target === 0 && this.game.audio) this.game.audio.body(g.mouth, 1.4);
    }
    // god rays
    const a = atmos.sunDir;
    this.rayU.uInt.value = this.rays;
    this.rayU.uColor.value.copy(this.sun.color);
    for (const m of this.rayMeshes) {
      m.visible = this.rays > 0.02;
      if (!m.visible) continue;
      m.position.copy(m.userData.ground).addScaledVector(a, 20);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a);
    }
    // dust
    const atm = atmos.cur;
    this.dustMat.opacity = 0.28 * atm.dust;
    this.dustPts.rotation.y += dt * 0.01;
    this.dustPts.position.y = Math.sin(this.time * 0.3) * 0.2;
    // rain
    this.rain.visible = atm.rain > 0.02;
    if (this.rain.visible) {
      this.rainMat.opacity = 0.35 * atm.rain;
      const arr = this.rain.geometry.attributes.position.array;
      const fall = dt * 22;
      for (let i = 0; i < this.rainN; i++) {
        const o = i * 6;
        arr[o + 1] -= fall; arr[o + 4] -= fall;
        if (arr[o + 1] < 0) {
          if (Math.random() < 0.06 * atm.rain) P.splash({ x: arr[o], z: arr[o + 2] });
          const x = cam.x + rand(-25, 25), z = cam.z + rand(-25, 25), y = rand(20, 26);
          arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = x + 0.05; arr[o + 4] = y + 0.7; arr[o + 5] = z + 0.02;
        }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    this.ash.visible = atm.ash > 0.02;
    if (this.ash.visible) {
      this.ashMat.opacity = 0.8 * atm.ash;
      const arr = this.ash.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 0.8;
        arr[i] += Math.sin(this.time + i) * dt * 0.3;
        if (arr[i + 1] < 0) { arr[i] = cam.x + rand(-25, 25); arr[i + 1] = rand(16, 22); arr[i + 2] = cam.z + rand(-25, 25); }
      }
      this.ash.geometry.attributes.position.needsUpdate = true;
    }
  }

  cheer(v = 1) { this.crowdU.uCheer.value = Math.min(1.5, this.crowdU.uCheer.value + v); }
}

function polarObj(obj, a, lx, ly, lz, extraRy = 0) {
  const ry = Math.PI / 2 - a;
  const p = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  obj.position.copy(p);
  obj.rotation.y = ry + extraRy;
}
