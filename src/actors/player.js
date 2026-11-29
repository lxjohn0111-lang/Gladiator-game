import * as THREE from 'three';
import { WEAPONS, buildWeapon } from './weapons.js';
import { applyEnv } from '../render/env.js';
import { clamp, lerp, damp, rand, ik2, placeSegment, smooth, chance } from '../core/utils.js';
import { ARENA_R, WALL_R, SPIKE_R, spikeAt } from '../world/layout.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3();
const _R = new V3(), _U = new V3(), _F = new V3();
const REST = new THREE.Vector2(0.55, -0.42);
const TRAIL_N = 14;

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new V3(0, 0, 4.5);
    this.vel = new V3();
    this.yaw = 0;
    this.pitch = -0.04;
    this.eye = new V3(0, 1.62, 4.5);
    this.camQ = new THREE.Quaternion();
    this.maxHp = 100; this.hp = 100;
    this.maxSt = 100; this.st = 100;
    this.stDelay = 0;
    this.exhausted = false;
    this.dead = false;
    this.deadT = 0;
    this.weaponId = 'gladius';
    this.W = WEAPONS.gladius;
    this.unarmed = false;
    this.hand2 = REST.clone();
    this.lmbT = 0;
    this.drag = 0;
    this.thrustT = -1;
    this.guard = false;
    this.guardStart = -10;
    this.kickT = -1; this.kickCD = 0; this.kickDone = false;
    this.dodgeT = -1; this.dodgeCD = 0; this.dodgeDir = new V3();
    this.iframes = 0;
    this.stun = 0;
    this.netT = 0;
    this.spikeCD = 0;
    this.punchT = -1; this.punchSide = 0; this.punchHit = false;
    this.bob = 0; this.bobAmt = 0; this.stepPh = 0;
    this.roll = 0;
    this.blood = 0;
    this.lastHurt = -10;
    this.blade = {
      hilt: new V3(), tip: new V3(), pHilt: new V3(), pTip: new V3(), hitA: new V3(), pHitA: new V3(),
      hp: new V3(), hv: new V3(), tp: new V3(), tv: new V3(), dir: new V3(0, 1, 0), speed: 0, swing: 0, active: true, len: 0.66,
    };
    this.prevSpeed = 0;
    this._buildViewmodel();
    this._buildTrail();
    this.setWeapon('gladius');
    this.resetBlade();
  }

  // ---------------- setup ----------------
  _buildViewmodel() {
    const g = this.game;
    const skin = new THREE.MeshStandardMaterial({ color: '#c48a5c', roughness: 0.8, flatShading: true });
    const leather = new THREE.MeshStandardMaterial({ color: '#4e3420', roughness: 0.9, flatShading: true });
    const bronze = new THREE.MeshStandardMaterial({ color: '#b07a3a', roughness: 0.35, metalness: 0.85, flatShading: true });
    const cloth = new THREE.MeshStandardMaterial({ color: '#8e1b12', roughness: 0.9, flatShading: true });
    this.vmMats = { skin, leather, bronze, cloth };
    const mk = (geo, m, parent) => { const me = new THREE.Mesh(geo, m); parent.add(me); return me; };
    const arm = (right) => {
      const up = new THREE.Group(), fo = new THREE.Group();
      mk(new THREE.BoxGeometry(0.105, 0.36, 0.105).translate(0, 0.18, 0), skin, up);
      if (right) for (let i = 0; i < 4; i++) mk(new THREE.BoxGeometry(0.135, 0.055, 0.135).translate(0, 0.05 + i * 0.07, 0), bronze, up);
      mk(new THREE.BoxGeometry(0.082, 0.27, 0.082).translate(0, 0.14, 0), skin, fo);
      mk(new THREE.BoxGeometry(0.095, 0.16, 0.095).translate(0, 0.15, 0), leather, fo);
      if (right) for (let i = 0; i < 2; i++) mk(new THREE.BoxGeometry(0.102, 0.035, 0.102).translate(0, 0.08 + i * 0.12, 0), bronze, fo);
      mk(new THREE.BoxGeometry(0.085, 0.1, 0.095).translate(0, 0.31, 0), skin, fo);
      mk(new THREE.BoxGeometry(0.03, 0.07, 0.04).translate(right ? 0.045 : -0.045, 0.3, 0.03), skin, fo);
      g.scene.add(up, fo);
      return { up, fo };
    };
    this.armR = arm(true);
    this.armL = arm(false);
    applyEnv(this.armR.up); applyEnv(this.armR.fo);
    this.legG = new THREE.Group();
    const lt = new THREE.Group(), ls = new THREE.Group();
    mk(new THREE.BoxGeometry(0.16, 0.46, 0.17).translate(0, 0.23, 0), skin, lt);
    mk(new THREE.BoxGeometry(0.2, 0.18, 0.22).translate(0, 0.05, 0), cloth, lt);
    mk(new THREE.BoxGeometry(0.12, 0.44, 0.13).translate(0, 0.22, 0), skin, ls);
    mk(new THREE.BoxGeometry(0.135, 0.3, 0.06).translate(0, 0.2, 0.05), bronze, ls);
    mk(new THREE.BoxGeometry(0.13, 0.08, 0.28).translate(0, 0.46, 0.08), leather, ls);
    this.leg = { t: lt, s: ls };
    g.scene.add(lt, ls);
    lt.visible = ls.visible = false;
    for (const o of [this.armR.up, this.armR.fo, this.armL.up, this.armL.fo, lt, ls]) o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.frustumCulled = false; } });
  }

  _buildTrail() {
    const n = (TRAIL_N + 1) * 2;
    this.trailPos = new Float32Array(n * 3);
    this.trailA = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aA', new THREE.BufferAttribute(this.trailA, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < TRAIL_N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.trailColor = { value: new THREE.Color(1.6, 1.4, 1.1) };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: this.trailColor },
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA, vA); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.trail = new THREE.Mesh(geo, mat);
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 7;
    this.game.scene.add(this.trail);
    this.trailHist = [];
  }

  setWeapon(id) {
    const g = this.game;
    if (this.wMesh) g.scene.remove(this.wMesh);
    this.wMesh = null;
    if (!id || id === 'fists') {
      this.unarmed = true;
      this.weaponId = 'fists';
      this.W = WEAPONS.fists;
      this.blade.len = 0.1;
    } else {
      this.unarmed = false;
      this.weaponId = id;
      this.W = WEAPONS[id];
      this.wMesh = buildWeapon(id, { uniqueMats: true });
      this.wMesh.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
      g.scene.add(this.wMesh);
      this.blade.len = this.W.len * (g.run ? g.run.mods.reach : 1);
      this.bladeBase = this.wMesh.userData.bladeMat.color.clone();
      this.blood = 0;
    }
    this.trailColor.value.set(this.W.fire ? 3 : 1.6, this.W.fire ? 1.4 : 1.4, this.W.fire ? 0.4 : 1.1);
    if (g.hud) g.hud.setWeapon(this.W, id);
  }

  resetBlade() {
    this._targets(_a, _b);
    const B = this.blade;
    B.hp.copy(_a); B.tp.copy(_b); B.hv.set(0, 0, 0); B.tv.set(0, 0, 0);
    B.hilt.copy(_a); B.tip.copy(_b); B.pHilt.copy(_a); B.pTip.copy(_b);
    this.trailHist.length = 0;
  }

  reset(spawn) {
    this.pos.copy(spawn || new V3(0, 0, 4.5));
    this.vel.set(0, 0, 0);
    this.yaw = 0; this.pitch = -0.04;
    this.dead = false; this.deadT = 0;
    this.hp = this.maxHp; this.st = this.maxSt;
    this.stun = 0; this.netT = 0; this.iframes = 0;
    this.kickT = -1; this.dodgeT = -1; this.thrustT = -1; this.punchT = -1;
    this.hand2.copy(REST);
    this._updateEye(0);
    this.resetBlade();
  }

  get capsule() {
    return { a: _c.set(this.pos.x, 0.28, this.pos.z), b: _d.set(this.pos.x, this.eye.y - 0.02, this.pos.z), r: 0.34 };
  }

  get mods() { return this.game.run ? this.game.run.mods : DEFAULT_MODS; }

  // ---------------- per frame ----------------
  update(dt, realDt, input) {
    const g = this.game;
    const M = this.mods;
    if (this.dead) { this._updateDead(dt, realDt); return; }
    const sens = (g.settings.sens || 1) * 0.0022;
    const inv = g.settings.invertY ? -1 : 1;
    const lmb = input.mouse[0] && g.inputActive, rmb = input.mouse[2] && g.inputActive;
    const swinging = lmb && !this.unarmed && this.netT <= 0;
    const lookScale = swinging ? 0.3 : 1;
    // look
    if (g.inputActive) {
      this.yaw -= input.dx * sens * lookScale;
      this.pitch -= input.dy * sens * lookScale * inv;
      this.pitch = clamp(this.pitch, -1.3, 1.25);
    }
    // swing control: mouse moves the sword hand
    if (input.mHit[0] && g.inputActive) { this.lmbT = g.time; this.drag = 0; if (this.unarmed) this._punch(); }
    if (swinging) {
      const k = 0.0044 * (g.settings.sens || 1);
      this.hand2.x += input.dx * k;
      this.hand2.y -= input.dy * k;
      this.drag += Math.abs(input.dx) + Math.abs(input.dy);
      const ex = this.hand2.x / 1.15, ey = this.hand2.y / (this.hand2.y > 0 ? 1.15 : 1.0);
      const r = Math.hypot(ex, ey);
      if (r > 1) {
        const ox = this.hand2.x, oy = this.hand2.y;
        this.hand2.x /= r; this.hand2.y /= r;
        if (input.touch && g.inputActive) {
          // on touch screens, dragging past the sword's reach turns your view
          this.yaw -= ((ox - this.hand2.x) / k) * sens * 0.85;
          this.pitch = clamp(this.pitch + ((oy - this.hand2.y) / k) * sens * 0.6 * inv, -1.3, 1.25);
        }
      }
      if (this.drag > 30) g.tutorial('swing');
    } else {
      this.hand2.x = damp(this.hand2.x, REST.x, 6, dt);
      this.hand2.y = damp(this.hand2.y, REST.y, 6, dt);
    }
    if (input.mUp[0] && g.inputActive && !this.unarmed && g.time - (g.runStartT || 0) > 0.4) {
      if (g.time - this.lmbT < 0.24 && this.drag < 45 && this.thrustT < 0 && this.st > 6) {
        this.thrustT = 0;
        this._spend(11 * this.W.weight);
        g.audio.playerEffort();
        g.tutorial('stab');
      }
    }
    // guard
    const wantGuard = rmb && this.kickT < 0 && this.stun <= 0;
    if (wantGuard && !this.guard) { this.guardStart = g.time; g.tutorial('guard'); }
    this.guard = wantGuard;
    // timers
    this.kickCD -= dt; this.dodgeCD -= dt; this.iframes -= dt; this.stun -= dt; this.spikeCD -= dt;
    if (this.netT > 0) {
      this.netT -= dt * (1 + clamp(this.blade.speed / 10, 0, 2));
      if (this.netT <= 0) { g.hud.setNet(false); g.audio.net(); }
    }
    // kick / dodge / throw / pickup
    if (g.inputActive) {
      if (input.hit('KeyF') && this.kickT < 0 && this.kickCD <= 0 && this.st > 8 && this.stun <= 0) this._kick();
      if (input.hit('Space') && this.dodgeT < 0 && this.dodgeCD <= 0 && this.st > 12 && this.stun <= 0) this._dodge(input);
      if ((input.hit('KeyG') || input.mHit[1]) && !this.unarmed) this._throw();
      if (input.hit('KeyE')) g.interact();
    }
    // stamina
    this.stDelay -= dt;
    if (this.stDelay <= 0) this.st = Math.min(this.maxSt, this.st + 32 * M.stRegen * dt);
    if (this.st < 4) this.exhausted = true;
    if (this.exhausted && this.st > 30) this.exhausted = false;
    if (input.touch && g.inputActive) this._aimAssist(dt, swinging);
    this._move(dt, input);
    this._updateEye(dt);
    this._simBlade(dt, swinging);
    this._updateViewmodel(dt);
    this._updateTrail(dt);
    // regen boons
    if (M.regen > 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + M.regen * dt);
    // low hp feedback
    if (this.hp < this.maxHp * 0.3) {
      this.hbT = (this.hbT || 0) - realDt;
      if (this.hbT <= 0) { this.hbT = 0.85; g.audio.heartbeat(1 - this.hp / (this.maxHp * 0.3) + 0.3); }
    }
  }

  _spend(v) { this.st -= v; this.stDelay = 0.55; if (this.st < 0) this.st = 0; }

  /** Touch only: gently turn towards the nearest foe in front so thumbs can fight. */
  _aimAssist(dt, swinging) {
    const g = this.game;
    let best = null, bs = 1e9;
    for (const e of g.enemies) {
      if (!e.alive || e.state === 'enter' || e.state === 'leave') continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 6) continue;
      let a = Math.atan2(-dx, -dz) - this.yaw;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      if (Math.abs(a) > 0.75) continue;
      const score = Math.abs(a) * 2 + d * 0.3;
      if (score < bs) { bs = score; best = { a, d, e }; }
    }
    if (!best) return;
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.5;
    const k = (swinging ? 2.6 : moving ? 2.2 : 1.2) * dt;
    this.yaw += best.a * Math.min(1, k);
    const tp = Math.atan2(best.e.chest.y - this.eye.y, Math.max(0.6, best.d)) * 0.7;
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 1.5);
  }

  _move(dt, input) {
    const g = this.game, M = this.mods;
    const f = input && g.inputActive;
    let ix = 0, iz = 0;
    if (f) {
      if (input.down('KeyW') || input.down('ArrowUp')) iz -= 1;
      if (input.down('KeyS') || input.down('ArrowDown')) iz += 1;
      if (input.down('KeyA') || input.down('ArrowLeft')) ix -= 1;
      if (input.down('KeyD') || input.down('ArrowRight')) ix += 1;
    }
    let il = Math.hypot(ix, iz);
    if (il > 0) { ix /= il; iz /= il; g.tutorial('move'); }
    let stickSprint = false;
    if (f && input.stick && input.stick.mag > 0.12) {
      // analog thumbstick: speed follows how far the thumb is pushed
      const m = Math.min(1, (input.stick.mag - 0.12) / 0.78);
      ix = (input.stick.x / input.stick.mag) * m;
      iz = (input.stick.y / input.stick.mag) * m;
      il = m;
      stickSprint = input.stick.mag > 0.97 && input.stick.y < -0.75;
      g.tutorial('move');
    }
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const wx = ix * c + iz * s, wz = -ix * s + iz * c;
    let sp = 4.3 * M.move;
    const sprint = f && (input.down('ShiftLeft') || input.down('ShiftRight') || stickSprint) && iz < 0 && !this.exhausted && !this.guard;
    if (sprint) { sp = 6.8 * M.move; this._spend(13 * dt); this.stDelay = 0.4; }
    if (this.guard) sp = 2.7 * M.move;
    else if (input && input.mouse[0] && !this.unarmed) sp = Math.min(sp, 3.6 * M.move);
    if (this.netT > 0) sp *= 0.3;
    if (this.stun > 0) sp *= 0.25;
    this.sprinting = sprint && il > 0;
    if (this.dodgeT >= 0) {
      this.dodgeT += dt;
      const k = 1 - this.dodgeT / 0.26;
      this.vel.copy(this.dodgeDir).multiplyScalar(13.5 * M.dodgeDist * Math.max(0, k) + 2);
      if (this.dodgeT > 0.26) this.dodgeT = -1;
    } else {
      const acc = il > 0 ? 13 : 10;
      this.vel.x = damp(this.vel.x, wx * sp, acc, dt);
      this.vel.z = damp(this.vel.z, wz * sp, acc, dt);
    }
    if (this.knockV) { this.vel.add(this.knockV); this.knockV.multiplyScalar(Math.exp(-6 * dt)); if (this.knockV.lengthSq() < 0.01) this.knockV = null; }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    if (this.knockV) { this.vel.sub(this.knockV); }
    g.world.clampActor(this.pos, 0.38, false);
    // spikes hurt you too
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (spikeAt(this.pos.x, this.pos.z) && r > SPIKE_R - 0.15) {
      const k = (SPIKE_R - 0.3) / r;
      this.pos.x *= k; this.pos.z *= k;
      if (this.spikeCD <= 0) {
        this.spikeCD = 0.8;
        this.hurt(9, _a.set(-this.pos.x, 0, -this.pos.z).normalize(), null, 'spike');
        g.particles.blood(this.eye.clone().setY(1.2), _a, 1, 2);
      }
    }
    // head bob
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.bobAmt = damp(this.bobAmt, Math.min(1, hs / 4.5), 8, dt);
    this.bob += hs * dt * 1.85;
    const ph = Math.floor(this.bob / Math.PI);
    if (ph !== this.stepPh) { this.stepPh = ph; if (hs > 1) { g.audio.footstep(this.sprinting ? 1.4 : 1); if (this.sprinting && chance(0.3)) g.particles.dust(_a.copy(this.pos).setY(0.05), 2, 0.4); } }
    this.roll = damp(this.roll, -ix * 0.025 + (this.dodgeT >= 0 ? -this.dodgeSide * 0.07 : 0), 8, dt);
  }

  _updateEye(dt) {
    const bobY = Math.sin(this.bob * 2) * 0.035 * this.bobAmt;
    const kick = this.kickT >= 0 ? Math.sin(Math.min(1, this.kickT / 0.45) * Math.PI) * -0.04 : 0;
    const crouch = this.guard ? 0.04 : 0;
    this.eye.set(this.pos.x + Math.cos(this.yaw) * Math.sin(this.bob) * 0.02 * this.bobAmt, 1.62 + bobY + kick - crouch, this.pos.z - Math.sin(this.yaw) * Math.sin(this.bob) * 0.02 * this.bobAmt);
    this.camQ.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
    _R.set(1, 0, 0).applyQuaternion(this.camQ);
    _U.set(0, 1, 0).applyQuaternion(this.camQ);
    _F.set(0, 0, -1).applyQuaternion(this.camQ);
    this.R = this.R || new V3(); this.U = this.U || new V3(); this.F = this.F || new V3();
    this.R.copy(_R); this.U.copy(_U); this.F.copy(_F);
  }

  _toWorld(x, y, z, out) {
    return out.copy(this.eye).addScaledVector(_R, x).addScaledVector(_U, y).addScaledVector(_F, -z);
  }

  /** hand & tip targets in world space */
  _targets(hand, tip) {
    if (!this.R) this._updateEye(0);
    let hx = this.hand2.x, hy = this.hand2.y;
    let ext = 0;
    // at rest the blade is raised diagonally across the view; swinging blends to the direct mapping
    const restW = 1 - clamp(Math.hypot(hx - REST.x, hy - REST.y) / 0.55, 0, 1);
    let bx = hx * 1.05 - 0.62 * restW, by = hy * 1.0 + 0.34 + 0.95 * restW, bz = -0.78 + 0.22 * restW;
    if (this.thrustT >= 0) {
      const t = this.thrustT;
      const e = t < 0.11 ? smooth(t / 0.11) : 1 - smooth(Math.min(1, (t - 0.11) / 0.26));
      ext = e * 0.6;
      bx = lerp(bx, 0.02, e); by = lerp(by, 0.08, e); bz = lerp(bz, -1, e);
      hx = lerp(hx, 0.15, e); hy = lerp(hy, -0.25, e);
    }
    this.ext = ext;
    let cx = hx * 0.34 + 0.07, cy = hy * 0.27 - 0.23, cz = -(0.42 + ext);
    if (this.guard) {
      cx = 0.03; cy = -0.1; cz = -0.42;
      bx = -1; by = 0.3 + clamp(-this.pitch, -0.3, 0.5) * 0.4; bz = -0.36;
    }
    if (this.W.two && !this.guard) { cx *= 0.75; cy -= 0.03; }
    this._toWorld(cx, cy, cz, hand);
    const bl = Math.hypot(bx, by, bz);
    _e.set(0, 0, 0).addScaledVector(_R, bx / bl).addScaledVector(_U, by / bl).addScaledVector(_F, -bz / bl);
    tip.copy(hand).addScaledVector(_e, this.blade.len);
  }

  _simBlade(dt, swinging) {
    const g = this.game, B = this.blade, M = this.mods;
    if (this.thrustT >= 0) { this.thrustT += dt; if (this.thrustT > 0.4) this.thrustT = -1; }
    B.pHilt.copy(B.hilt); B.pTip.copy(B.tip); B.pHitA.copy(B.hitA);
    if (this.unarmed) {
      this._fists(dt);
      return;
    }
    this._targets(_a, _b);
    const exh = this.exhausted ? 0.5 : 1;
    const stiff = this.W.stiff * M.swing * exh * (this.netT > 0 ? 0.4 : 1);
    const kH = 620 * stiff, cH = 2 * Math.sqrt(kH) * 0.92;
    const kT = 300 * stiff / Math.max(0.6, this.W.weight * 0.85), cT = 2 * Math.sqrt(kT) * 0.58;
    const n = Math.min(10, Math.max(1, Math.ceil(dt / (1 / 240))));
    const h = dt / n;
    const L = B.len;
    for (let i = 0; i < n; i++) {
      // hand spring
      B.hv.x += ((_a.x - B.hp.x) * kH - B.hv.x * cH) * h;
      B.hv.y += ((_a.y - B.hp.y) * kH - B.hv.y * cH) * h;
      B.hv.z += ((_a.z - B.hp.z) * kH - B.hv.z * cH) * h;
      B.hp.addScaledVector(B.hv, h);
      // tip spring (lags for weight / follow-through)
      B.tv.x += ((_b.x - B.tp.x) * kT - B.tv.x * cT) * h;
      B.tv.y += ((_b.y - B.tp.y) * kT - B.tv.y * cT) * h;
      B.tv.z += ((_b.z - B.tp.z) * kT - B.tv.z * cT) * h;
      B.tp.addScaledVector(B.tv, h);
      // rigid length
      _c.subVectors(B.tp, B.hp);
      const l = _c.length() || 1e-5;
      _c.multiplyScalar(1 / l);
      B.tp.copy(B.hp).addScaledVector(_c, L);
      _d.subVectors(B.tv, B.hv);
      _d.addScaledVector(_c, -_d.dot(_c));
      B.tv.copy(B.hv).add(_d);
    }
    // keep the sword out of your own face
    _c.subVectors(B.tp, this.eye);
    const fd = _c.dot(_F);
    if (fd < 0.18) { B.tp.addScaledVector(_F, 0.18 - fd); B.tv.addScaledVector(_F, Math.max(0, -B.tv.dot(_F))); }
    // floor & walls
    if (B.tp.y < 0.04) {
      if (B.tv.y < -4) { g.particles.dust(B.tp, 4, 0.5); g.audio.footstep(1.3, B.tp); }
      B.tp.y = 0.04; B.tv.y = Math.max(0, B.tv.y) * 0.2; B.tv.x *= 0.6; B.tv.z *= 0.6;
    }
    const tr = Math.hypot(B.tp.x, B.tp.z);
    if (tr > WALL_R - 0.05) {
      const sp = B.tv.length();
      B.tp.x *= (WALL_R - 0.05) / tr; B.tp.z *= (WALL_R - 0.05) / tr;
      if (sp > 5 && g.time - (this.wallClang || 0) > 0.25) { this.wallClang = g.time; g.particles.sparks(B.tp, _c.set(-B.tp.x, 0, -B.tp.z).normalize(), 10); g.audio.clang(0.5, B.tp, 0.6); g.hitstop(0.03); }
      B.tv.multiplyScalar(-0.3);
    }
    B.hilt.copy(B.hp);
    B.tip.copy(B.tp);
    B.dir.subVectors(B.tip, B.hilt).normalize();
    B.hitA.copy(B.hilt).addScaledVector(B.dir, L * this.W.hitFrom);
    B.speed = B.tv.length();
    // swing detection
    if (B.speed > 6.5 && this.prevSpeed <= 6.5) {
      B.swing++;
      this._spend(5 * this.W.weight * M.swingCost);
      if (chance(0.25)) g.audio.playerEffort();
    }
    this.prevSpeed = B.speed;
    g.audio.setSwoosh(B.speed, this.W.weight);
    // weapon mesh
    if (this.wMesh) {
      _d.copy(B.hilt).add(B.dir);
      placeSegment(this.wMesh, B.hilt, _d, _U, _F);
      if (this.blood > 0) {
        this.blood = Math.max(0, this.blood - dt * 0.01);
        this.wMesh.userData.bladeMat.color.copy(this.bladeBase).lerp(_e.set(0.25, 0.02, 0.01), Math.min(0.85, this.blood));
      }
      if (this.W.fire && Math.random() < dt * (14 + B.speed * 3)) {
        g.particles.fire(_c.copy(B.hilt).addScaledVector(B.dir, L * rand(0.2, 1)), 0.4, 1);
      }
    }
  }

  _fists(dt) {
    const g = this.game, B = this.blade;
    if (this.punchT >= 0) {
      this.punchT += dt;
      if (this.punchT > 0.32) this.punchT = -1;
    }
    const pe = this.punchT >= 0 ? (this.punchT < 0.09 ? smooth(this.punchT / 0.09) : 1 - smooth(Math.min(1, (this.punchT - 0.09) / 0.23))) : 0;
    const gy = this.guard ? 0.08 : 0;
    const rP = this.punchSide === 0 ? pe : 0, lP = this.punchSide === 1 ? pe : 0;
    this._toWorld(0.2 - rP * 0.13, -0.15 + gy + rP * 0.05, -(0.5 + rP * 0.36), _a);
    this._toWorld(-0.2 + lP * 0.13, -0.13 + gy + lP * 0.05, -(0.46 + lP * 0.36), _b);
    B.hp.copy(_a);
    this.fistL = this.fistL || new V3();
    this.fistL.copy(_b);
    const fist = this.punchSide === 0 ? _a : _b;
    const prev = B.tip.clone();
    B.hilt.copy(fist).addScaledVector(_F, -0.05);
    B.tip.copy(fist).addScaledVector(_F, 0.05);
    B.hitA.copy(B.hilt);
    B.dir.copy(_F);
    B.speed = prev.distanceTo(B.tip) / Math.max(dt, 1e-4);
    B.tv.subVectors(B.tip, prev).multiplyScalar(1 / Math.max(dt, 1e-4));
    B.hv.copy(B.tv);
    g.audio.setSwoosh(0, 1);
    if (this.punchT > 0.06 && this.punchT < 0.14 && !this.punchHit) {
      this.punchHit = g.combat.playerPunch(fist);
    }
  }

  _punch() {
    if (this.punchT >= 0 && this.punchT < 0.2) return;
    if (this.st < 4) return;
    this.punchT = 0;
    this.punchHit = false;
    this.punchSide = 1 - this.punchSide;
    this._spend(5);
    this.game.audio.whoosh(null, 0.4, 1.4);
  }

  _kick() {
    const g = this.game;
    this.kickT = 0;
    this.kickDone = false;
    this.kickCD = 0.7;
    this._spend(13);
    g.audio.playerEffort();
    g.tutorial('kick');
  }

  _dodge(input) {
    const g = this.game;
    let ix = 0, iz = 0;
    if (input.down('KeyW')) iz -= 1;
    if (input.down('KeyS')) iz += 1;
    if (input.down('KeyA')) ix -= 1;
    if (input.down('KeyD')) ix += 1;
    if (input.stick && input.stick.mag > 0.2) { ix = input.stick.x; iz = input.stick.y; }
    if (!ix && !iz) iz = 1;
    const l = Math.hypot(ix, iz);
    ix /= l; iz /= l;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.dodgeDir.set(ix * c + iz * s, 0, -ix * s + iz * c);
    this.dodgeSide = ix;
    this.dodgeT = 0;
    this.dodgeCD = 0.55 * this.mods.dodgeCD;
    this.iframes = 0.3;
    this.dodgeStart = g.time;
    this._spend(18);
    g.audio.dash();
    g.cam.fovKick(7);
    g.particles.dust(_a.copy(this.pos).setY(0.05), 6, 0.8);
    g.tutorial('dodge');
  }

  _throw() {
    const g = this.game;
    const id = this.weaponId;
    const from = this.blade.hilt.clone().addScaledVector(this.blade.dir, 0.2);
    const aim = g.aimPoint(30);
    const dir = aim.sub(from).normalize();
    const vel = dir.multiplyScalar(23).add(_a.set(0, 1.5, 0));
    g.pickups.throwWeapon(id, from, vel, this);
    this.setWeapon('fists');
    g.audio.whoosh(null, 1.2, 0.8);
    g.audio.playerEffort();
    this._spend(8);
    g.tutorial('throw');
  }

  knock(dir, force) {
    this.knockV = dir.clone().setY(0).normalize().multiplyScalar(force);
  }

  setNet(t) {
    if (this.iframes > 0) return false;
    this.netT = t;
    this.game.hud.setNet(true);
    this.game.audio.net();
    return true;
  }

  /** An enemy attack connects with the player capsule. */
  receiveHit(src, dmg, point, dir, kind = 'cut') {
    const g = this.game, M = this.mods;
    if (this.dead) return 'none';
    if (this.iframes > 0) {
      if (this.dodgeStart && g.time - this.dodgeStart < 0.35) g.onCloseCall(src);
      return 'dodge';
    }
    const toSrc = _a.set(src.pos.x - this.pos.x, 0, src.pos.z - this.pos.z).normalize();
    const fwd = _b.set(this.F.x, 0, this.F.z).normalize();
    const facing = toSrc.dot(fwd);
    if (this.guard && facing > 0.2 && kind !== 'slam') {
      const perfect = g.time - this.guardStart < 0.2 * M.parryWindow;
      const p = point || src.chest;
      if (perfect) {
        g.onParry(src, p, true);
        this.st = Math.min(this.maxSt, this.st + 12);
        return 'parry';
      }
      let cost = dmg * 1.15 * M.blockCost * (kind === 'bash' ? 1.6 : 1) * (src.boss ? 1.2 : 1);
      if (this.unarmed) cost *= 1.6;
      this._spend(cost);
      if (this.st <= 0) {
        // guard broken
        this.stun = 0.55;
        g.audio.clang(1.2, p, 0.7);
        g.hud.feed('FRACTUS', 'Guard broken', 'ash');
        this.hurt(dmg * 0.5, dir, src, kind);
        g.cam.kick(0.12, 0);
        return 'broken';
      }
      g.audio.clang(0.9, p);
      g.particles.sparks(p, _c.copy(dir).negate(), 12);
      g.cam.kick(0.035, (Math.random() - 0.5) * 0.03);
      g.cam.shake(0.08);
      g.hitstop(0.045);
      this.blade.tv.addScaledVector(dir, 2.5);
      if (kind === 'bash') { this.knock(dir, 3); this.stun = 0.25; }
      if (src.recoil && !src.boss && chance(0.35)) src.recoil(0.6);
      if (M.thorns > 0 && src.takeHit) src.takeHit({ dmg: dmg * M.thorns * 0.5, part: src.h.part.torso, point: src.chest.clone(), dir: dir.clone().negate(), speed: 3, kind: 'cut', source: 'thorns' });
      return 'block';
    }
    this.hurt(dmg, dir, src, kind);
    if (kind === 'bash') { this.knock(dir, 5); this.stun = 0.45; }
    if (kind === 'slam') this.knock(dir, 6);
    if (kind === 'bite') this.knock(dir, 3);
    return 'hit';
  }

  hurt(dmg, dir, src, kind) {
    const g = this.game, M = this.mods;
    dmg *= M.armor * (g.run && g.run.decree === 'sanguis' ? 2 : 1);
    if (g.run && g.run.decree === 'fragilis') dmg *= 1.3;
    this.hp -= dmg;
    this.lastHurt = g.time;
    g.onPlayerHurt(dmg, src);
    g.audio.flesh(0.9, null, kind === 'cut');
    if (chance(0.7)) g.audio.playerPain();
    const lateral = dir ? dir.dot(this.R) : 0;
    g.cam.kick(0.06 + dmg * 0.002, -lateral * 0.06);
    g.cam.shake(0.25 + dmg * 0.01);
    g.flash(0.35, 0x8a0d06);
    g.hud.hurt(dmg, dir);
    if (dir) g.particles.blood(_c.copy(this.eye).addScaledVector(this.F, 0.3).setY(this.eye.y - 0.3), _d.copy(dir), 1.2, 2.5);
    if (M.thorns > 0 && src && src.takeHit && src.alive) {
      src.takeHit({ dmg: dmg * M.thorns, part: src.h.part.torso, point: src.chest.clone(), dir: dir ? dir.clone().negate() : new V3(), speed: 3, kind: 'cut', source: 'thorns' });
    }
    if (this.hp <= 0) {
      if (M.secondWind && !g.run.usedSecondWind) {
        g.run.usedSecondWind = true;
        this.hp = this.maxHp * 0.35;
        this.iframes = 1.5;
        g.secondWind();
        return;
      }
      this.die(src);
    }
  }

  heal(v) {
    this.hp = Math.min(this.maxHp, this.hp + v);
  }

  die(src) {
    const g = this.game;
    this.dead = true;
    this.deadT = 0;
    this.hp = 0;
    this.killer = src;
    this.deathRoll = (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.1);
    g.audio.setSwoosh(0);
    g.onPlayerDeath(src);
  }

  revive() {
    this.dead = false;
    this.hp = this.maxHp * 0.6;
    this.st = this.maxSt;
    this.iframes = 2.5;
    this.netT = 0;
    this.stun = 0;
    this.game.hud.setNet(false);
    this.resetBlade();
  }

  _updateDead(dt, realDt) {
    this.deadT += realDt;
    const t = Math.min(1, this.deadT / 1.4);
    const e = t * t;
    this.eye.set(this.pos.x, lerp(1.62, 0.22, e), this.pos.z);
    this.roll = lerp(0, this.deathRoll, smooth(t));
    this.pitch = lerp(this.pitch, 0.15, Math.min(1, realDt * 2));
    if (this.killer && this.killer.pos) {
      const dx = this.killer.pos.x - this.pos.x, dz = this.killer.pos.z - this.pos.z;
      const ty = Math.atan2(-dx, -dz);
      let d = ty - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, realDt * 1.5);
    }
    this.camQ.setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
    _R.set(1, 0, 0).applyQuaternion(this.camQ); _U.set(0, 1, 0).applyQuaternion(this.camQ); _F.set(0, 0, -1).applyQuaternion(this.camQ);
    this.R.copy(_R); this.U.copy(_U); this.F.copy(_F);
    // drop weapon visuals
    for (const o of [this.armR.up, this.armR.fo, this.armL.up, this.armL.fo]) o.visible = false;
    if (this.wMesh) this.wMesh.visible = false;
    this.trail.visible = false;
  }

  _updateViewmodel(dt) {
    const B = this.blade;
    const vis = !this.dead;
    for (const o of [this.armR.up, this.armR.fo]) o.visible = vis;
    if (this.wMesh) this.wMesh.visible = vis;
    this.trail.visible = vis;
    // right arm IK: shoulder behind & below the eye
    const ex = this.ext || 0;
    const reachIn = this.unarmed ? 0 : Math.min(0, this.hand2.x) * 0.12;
    const sh = this._toWorld(0.3 + reachIn, -0.44, 0.16 - ex * 0.85, _a);
    const pole = _b.copy(_R).multiplyScalar(0.7).addScaledVector(_U, -1).addScaledVector(_F, -0.2);
    const el = _c, hd = _d;
    ik2(sh, B.hp, 0.36, 0.33, pole, el, hd);
    placeSegment(this.armR.up, sh, el, _U, _F);
    placeSegment(this.armR.fo, el, B.hp, _U, _F);
    this.armR.fo.scale.y = clamp(el.distanceTo(B.hp) / 0.31, 0.7, 1.5);
    // left arm: two-handed grip or fists
    const showL = vis && (this.W.two || this.unarmed);
    this.armL.up.visible = this.armL.fo.visible = showL;
    if (showL) {
      const shL = this._toWorld(-0.3, -0.44, 0.16, _a);
      const tgt = this.unarmed ? this.fistL : _e.copy(B.hilt).addScaledVector(B.dir, -(this.W.grip2 || 0.25));
      const poleL = _b.copy(_R).multiplyScalar(-0.7).addScaledVector(_U, -1).addScaledVector(_F, -0.2);
      ik2(shL, tgt, 0.33, 0.31, poleL, el, hd);
      placeSegment(this.armL.up, shL, el, _U, _F);
      placeSegment(this.armL.fo, el, tgt, _U, _F);
      this.armL.fo.scale.y = clamp(el.distanceTo(tgt) / 0.31, 0.7, 1.6);
    }
    // kick leg
    const lv = this.kickT >= 0;
    this.leg.t.visible = this.leg.s.visible = lv;
    if (lv) {
      this.kickT += dt;
      const t = this.kickT;
      const e = t < 0.13 ? smooth(t / 0.13) : 1 - smooth(Math.min(1, (t - 0.18) / 0.27));
      const hip = _a.copy(this.pos).setY(0.95).addScaledVector(_b.set(this.F.x, 0, this.F.z).normalize(), -0.05).addScaledVector(this.R, 0.12);
      const fwdF = _b.set(this.F.x, 0, this.F.z).normalize();
      const foot = _e.copy(hip).addScaledVector(fwdF, 0.2 + e * 0.72).setY(lerp(0.15, 0.95, e));
      ik2(hip, foot, 0.46, 0.46, _c.copy(fwdF).add(_d.set(0, 0.5, 0)), el, hd);
      placeSegment(this.leg.t, hip, el, fwdF, _U);
      placeSegment(this.leg.s, el, hd, fwdF, _U);
      if (t > 0.12 && !this.kickDone) { this.kickDone = true; this.game.combat.playerKick(); }
      if (t > 0.47) this.kickT = -1;
    }
  }

  _updateTrail(dt) {
    const B = this.blade;
    const H = this.trailHist;
    const sp = B.speed;
    const mid = _a.copy(B.hilt).addScaledVector(B.dir, B.len * 0.35);
    H.unshift({ a: mid.clone(), b: B.tip.clone(), s: sp });
    if (H.length > TRAIL_N + 1) H.length = TRAIL_N + 1;
    const P = this.trailPos, A = this.trailA;
    for (let i = 0; i <= TRAIL_N; i++) {
      const h = H[Math.min(i, H.length - 1)];
      P[i * 6] = h.a.x; P[i * 6 + 1] = h.a.y; P[i * 6 + 2] = h.a.z;
      P[i * 6 + 3] = h.b.x; P[i * 6 + 4] = h.b.y; P[i * 6 + 5] = h.b.z;
      const fade = 1 - i / TRAIL_N;
      const k = clamp((h.s - 5) / 14, 0, 1) * fade * fade * (this.unarmed ? 0 : 0.5);
      A[i * 2] = k * 0.15; A[i * 2 + 1] = k;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.aA.needsUpdate = true;
  }

  /** Is our blade an incoming threat to this enemy? */
  threatTo(e) {
    const B = this.blade;
    if (B.speed < 5.5 || this.dead) return null;
    const mid = _e.copy(B.tip).add(B.hilt).multiplyScalar(0.5);
    const d = mid.distanceTo(e.chest);
    if (d > 1.9) return null;
    const rel = _c.subVectors(e.chest, mid);
    if (rel.dot(B.tv) <= 0) return null;
    return { swing: B.swing };
  }
}

export const DEFAULT_MODS = {
  dmgMul: 1, armor: 1, move: 1, stRegen: 1, swing: 1, swingCost: 1, blockCost: 1, parryWindow: 1, dodgeCD: 1, dodgeDist: 1,
  reach: 1, regen: 0, lifesteal: 0, crit: 0, burn: false, burnDps: 8, kick: 1, kickWave: false, thorns: 0, gold: 1, favor: 1,
  decapMul: 1, poiseMul: 1, knockMul: 1, lightning: false, returnThrow: false, throwDmg: 1, decapHeal: 0, secondWind: false, slowmoLow: false,
  restHeal: 0.15, execGold: false, echo: false,
};
