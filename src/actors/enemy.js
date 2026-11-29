import * as THREE from 'three';
import { Humanoid, J, SUBTREE, CUT_JOINT } from './humanoid.js';
import { ARCH, MOVES, COMBOS, championName, randomSkin, randomHair, BOSS_WEAPONS } from './archetypes.js';
import { WEAPONS, buildWeapon, buildShield } from './weapons.js';
import { Ragdoll } from './ragdoll.js';
import { clamp, lerp, damp, rand, pick, chance, wrapAngle, easeInOut, bezier3, nlerpDir, placeSegment, segSeg, smooth } from '../core/utils.js';
import { ARENA_R, WALL_R, SPIKE_R, spikeAt, GRATES } from '../world/layout.js';

const V3 = THREE.Vector3;
const GUARD = { h: new V3(-0.24, 1.18, 0.36), d: new V3(0.15, 0.62, 0.77).normalize() };
const GUARD_2H = { h: new V3(-0.16, 1.08, 0.34), d: new V3(0.35, 0.6, 0.72).normalize() };
const GUARD_SPEAR = { h: new V3(-0.22, 1.12, 0.12), d: new V3(0.04, 0.1, 1).normalize() };
const GUARD_L = { h: new V3(0.24, 1.15, 0.32), d: new V3(-0.15, 0.62, 0.77).normalize() };
const SHIELD_GUARD = new V3(0.27, 0.98, 0.3);
const SHIELD_BLOCK = new V3(0.05, 1.3, 0.5);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _f = new V3(), _g = new V3();
const _m = new THREE.Matrix4();
let ID = 0;

export class Enemy {
  constructor(game, archId, opts = {}) {
    this.game = game;
    this.id = ++ID;
    this.archId = archId;
    const A = ARCH[archId];
    this.arch = A;
    this.boss = !!A.boss;
    const trial = opts.trial || 1;
    const tier = opts.tier || 1;
    const sc = 1 + (trial - 1) * 0.075;
    this.maxHp = (A.hp + (this.boss ? (tier - 1) * 220 : 0)) * sc * (opts.hpMul || 1);
    this.hp = this.maxHp;
    this.maxPoise = A.poise * (1 + (trial - 1) * 0.03);
    this.poise = this.maxPoise;
    this.speed = A.speed * (1 + Math.min(0.35, (trial - 1) * 0.015)) * (opts.speedMul || 1);
    this.dmgMul = (1 + (trial - 1) * 0.055) * (opts.dmgMul || 1);
    this.windMul = Math.max(0.62, 1 - (trial - 1) * 0.014) * (opts.windMul || 1);
    this.aggr = Math.min(1.3, A.aggression + trial * 0.012);
    this.reach = A.reach;
    this.weaponId = opts.weapon || A.weapon;
    if (this.boss && !opts.weapon) this.weaponId = pick(BOSS_WEAPONS);
    this.W = WEAPONS[this.weaponId];
    this.two = !!this.W.two;
    this.spear = this.weaponId === 'hasta' || this.weaponId === 'tridens';
    if (this.boss) {
      this.reach = 0.75 + this.W.len * 0.85;
      this.name = opts.name || championName();
      this.enraged = false;
    }
    const look = Object.assign({ skin: randomSkin(), hair: randomHair(), scale: rand(0.95, 1.05) }, A.look(), opts.look || {});
    if (A.look().scale) look.scale = A.look().scale * rand(0.98, 1.03);
    if (opts.bigHead) look.headScale = 1.8;
    this.h = new Humanoid(look);
    this.s = this.h.s;
    game.scene.add(this.h.group);
    this.wR = buildWeapon(this.weaponId);
    game.scene.add(this.wR);
    this.wL = null;
    if (A.dual) { this.wL = buildWeapon(this.weaponId); game.scene.add(this.wL); }
    this.shield = null;
    const useShield = A.shield || (this.boss && !this.two && chance(0.5) ? pick(['scutum', 'parma']) : null);
    if (useShield) {
      const col = A.shieldColor ? A.shieldColor() : ['#2a1a1a', '#c9a04a'];
      this.shield = buildShield(useShield, col[0], col[1]);
      this.shieldKind = useShield;
      game.scene.add(this.shield);
    }
    if (opts.gold) { this.h.matte.color.set('#ffcf6a'); this.h.matte.metalness = 0.7; this.h.matte.roughness = 0.35; this.h.matte.envMap = this.h.metalMat.envMap; this.h.metalMat.color.set('#ffd27a'); }
    this.gold = !!opts.gold;
    this.pos = (opts.pos || new V3()).clone();
    this.pos.y = 0;
    this.yaw = opts.yaw || 0;
    this.vel = new V3();
    this.push = new V3();
    this.state = opts.state || 'enter';
    this.st = 0;
    this.gate = opts.gate;
    this.enterTarget = opts.enterTarget ? opts.enterTarget.clone() : null;
    this.alive = true;
    this.armed = true;
    this.token = false;
    this.cool = rand(0.6, 1.6);
    this.orbit = chance(0.5) ? 1 : -1;
    this.ring = rand(2.6, 3.9);
    this.orbitT = rand(2, 4);
    this.gait = rand(0, 6);
    this.flinch = new V3();
    this.flinchV = new V3();
    this.tw = 0; this.ln = 0; this.bd = 0; this.crouch = 0;
    const guard = this._guard();
    this.hR = guard.h.clone(); this.dR = guard.d.clone();
    this.hL = this.wL ? GUARD_L.h.clone() : this.shield ? SHIELD_GUARD.clone() : new V3(0.25, 0.95, 0.12);
    this.dL = this.wL ? GUARD_L.d.clone() : new V3(0, 1, 0);
    this.atk = null;
    this.blockT = 0;
    this.lastThreat = -1;
    this.lastHit = -10;
    this.burn = 0;
    this.bleed = 0;
    this.netCD = rand(2, 4);
    this.slowT = 0;
    this.seg = { a: new V3(), b: new V3(), pa: new V3(), pb: new V3(), r: 0.035, valid: false };
    this.segL = this.wL ? { a: new V3(), b: new V3(), pa: new V3(), pb: new V3(), r: 0.03, valid: false } : null;
    this.shSeg = this.shield ? { a: new V3(), b: new V3(), pa: new V3(), pb: new V3(), r: this.shield.userData.radius, valid: false } : null;
    this.pose = { pel: new V3(), fR: new V3(), fL: new V3(), hR: new V3(), hL: new V3(), tw: 0, ln: 0, bd: 0, hy: 0, hp: 0, poleR: new V3(-0.6, -0.7, -0.5), poleL: new V3(0.6, -0.7, -0.5) };
    this.footR = new V3(-0.12, 0.07, -0.1);
    this.footL = new V3(0.12, 0.07, 0.14);
    this.stepAcc = 0;
    this.taunted = false;
    this.kicked = 0;
    this.hitCount = 0;
    this.lastAttacker = null;
    this.update(0.0001);
  }

  _guard() { return this.spear ? GUARD_SPEAR : this.two ? GUARD_2H : GUARD; }

  get chest() { return this.h.j[J.CHEST]; }
  get head() { return this.h.j[J.HEAD]; }

  setState(s) { this.state = s; this.st = 0; }

  capsules() {
    const j = this.h.j, s = this.s;
    const out = [];
    for (const p of this.h.parts) {
      if (p.detached) continue;
      if (p.sphere) out.push({ part: p, a: j[J.HEAD], b: j[J.HEAD], r: p.r * s * this.h.headScale });
      else out.push({ part: p, a: j[p.a], b: j[p.b], r: p.r * s * (this.h.look.build > 1.1 && p.name === 'torso' ? 1.2 : 1) });
    }
    return out;
  }

  // ---------------- AI ----------------
  update(dt) {
    const g = this.game, P = g.player;
    if (!this.alive) return;
    this.st += dt;
    this.cool -= dt;
    this.netCD -= dt;
    this.slowT -= dt;
    this.poise = Math.min(this.maxPoise, this.poise + this.maxPoise * 0.12 * dt);
    const toP = _a.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z);
    const dist = toP.length() || 0.001;
    const dir = toP.multiplyScalar(1 / dist);
    const fwd = _b.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = _c.set(-fwd.z, 0, fwd.x); // attacker's right is -X local => world (-cos, sin)? we use cross for strafing only
    const want = _d.set(0, 0, 0);
    let turnRate = 6;
    let faceTarget = Math.atan2(dir.x, dir.z);
    const spd = this.speed * (this.slowT > 0 ? 0.55 : 1) * (this.enraged ? 1.25 : 1) * (this.burn > 0 ? 1.3 : 1);
    if (g.player.dead && this.state !== 'dead' && this.state !== 'beg' && this.state !== 'leave' && this.state !== 'knock') {
      if (this.state !== 'celebrate') this.setState('celebrate');
    }
    // status
    if (this.burn > 0) {
      this.burn -= dt;
      if (Math.random() < dt * 30) g.particles.fire(_e.copy(this.chest).add(_f.set(rand(-0.2, 0.2), rand(-0.4, 0.3), rand(-0.2, 0.2))), 0.7, 1);
      this._dot((g.run ? g.run.mods.burnDps : 8) * dt, 'fire');
      if (!this.alive) return;
    }
    if (this.bleed > 0) {
      this.bleed -= dt;
      if (Math.random() < dt * 10) g.particles.bloodSpurt(this.chest, _e.set(rand(-1, 1), -0.5, rand(-1, 1)).normalize(), 0.5);
    }
    switch (this.state) {
      case 'enter': {
        const tgt = this.enterTarget || _e.set(0, 0, 0);
        const d = _f.subVectors(tgt, this.pos).setY(0);
        const l = d.length();
        if (l < 0.6 || (this.st > 7)) { this.setState('engage'); break; }
        want.copy(d).multiplyScalar(spd * 0.9 / l);
        faceTarget = Math.atan2(d.x, d.z);
        if (Math.hypot(this.pos.x, this.pos.z) < WALL_R - 1.2 && dist < 6) this.setState('engage');
        break;
      }
      case 'engage': {
        this._reactToThreat(dist);
        if (this.state !== 'engage') break;
        const keep = this.arch.keepDist || 0;
        if (this.token) {
          const r = this.reach * 0.82;
          if (dist > r + 0.15) want.copy(dir).multiplyScalar(spd * (dist > 5 ? 1.25 : 1));
          else if (dist < Math.max(keep, r * 0.55)) want.copy(dir).multiplyScalar(-spd * 0.6);
          want.addScaledVector(_e.set(-dir.z, 0, dir.x), this.orbit * spd * 0.15);
          const facing = Math.abs(wrapAngle(faceTarget - this.yaw)) < 0.6;
          if (this.armed && dist < this.reach * 1.08 && this.cool <= 0 && facing) this._startAttack(dist);
          else if (!this.armed && dist < 1.1 && this.cool <= 0) this._startPunch();
          if (this.arch.net && this.netCD <= 0 && dist > 3.5 && dist < 8 && chance(dt * 1.5)) this._startAttack(dist, 'net');
        } else {
          const radial = clamp((dist - this.ring) * 1.4, -1, 1);
          want.copy(dir).multiplyScalar(radial * spd * 0.7);
          want.addScaledVector(_e.set(-dir.z, 0, dir.x), this.orbit * spd * 0.42);
          this.orbitT -= dt;
          if (this.orbitT <= 0) { this.orbit *= -1; this.orbitT = rand(1.8, 4); this.ring = rand(2.6, 4); }
          if (!this.taunted && dist > 3 && this.st > 2.5 && chance(dt * 0.12)) { this.setState('taunt'); this.taunted = true; }
          if (this.arch.net && this.netCD <= 0 && dist > 3.5 && dist < 9 && chance(dt * 0.6)) this._startAttack(dist, 'net');
        }
        break;
      }
      case 'attack': turnRate = this._updateAttack(dt, want, dir, dist); break;
      case 'block': {
        this.blockT -= dt;
        want.copy(dir).multiplyScalar(dist < this.reach * 0.6 ? -spd * 0.4 : 0);
        if (this.blockT <= 0) this.setState('engage');
        break;
      }
      case 'recoil': {
        turnRate = 2;
        want.copy(dir).multiplyScalar(-1.2);
        if (this.st > 0.5) { this.setState('engage'); this.cool = rand(0.2, 0.6); }
        break;
      }
      case 'stagger': {
        turnRate = 0.5;
        want.copy(fwd).multiplyScalar(-0.6);
        if (this.st > this.staggerT) { this.setState('engage'); this.cool = rand(0.3, 0.8); this.poise = this.maxPoise * 0.6; }
        break;
      }
      case 'knock': {
        turnRate = 0;
        const sp = this.push.length();
        if (sp > 2.2) this._checkImpact(sp);
        if (!this.alive) return;
        if (sp < 1.2 && this.st > 0.25) { this.staggerT = this.staggerAfterKnock || 0.7; this.staggerAfterKnock = 0; this.setState('stagger'); }
        break;
      }
      case 'dodge': {
        turnRate = 8;
        if (this.st > 0.32) { this.setState('engage'); this.cool = Math.min(this.cool, 0.25); }
        break;
      }
      case 'taunt': {
        turnRate = 3;
        if (this.st > 1.6) { this.setState('engage'); }
        if (this.st > 0.3 && this.st - dt <= 0.3) { g.crowd.add(2, null); g.audio.grunt(this.head, 0.9); g.audio.cheer(0.2); }
        if (this.shield && Math.floor(this.st * 3) !== Math.floor((this.st - dt) * 3) && this.st < 1.4) g.audio.thudWood(0.8, this.chest);
        this._reactToThreat(dist);
        break;
      }
      case 'beg': {
        turnRate = 2;
        if (this.st > 7 && !this.voteDone) g.crowd.resolveVote(this, 'timeout');
        break;
      }
      case 'leave': {
        const gt = g.world.gates[this.leaveGate];
        const tgt = this.st < 0.1 ? null : gt.spawn;
        if (tgt) {
          const d = _f.subVectors(tgt, this.pos).setY(0);
          const l = d.length();
          want.copy(d).multiplyScalar(spd * 0.8 / Math.max(l, 0.01));
          faceTarget = Math.atan2(d.x, d.z);
          if (Math.hypot(this.pos.x, this.pos.z) > WALL_R - 2) g.world.openGate(this.leaveGate, 2);
          if (l < 0.8 || this.st > 14) { this.remove(); return; }
        }
        break;
      }
      case 'celebrate': {
        turnRate = 2;
        break;
      }
      case 'punch': {
        turnRate = 4;
        const t = this.st / 0.45;
        if (t > 0.45 && !this.punchHit && dist < 1.25) {
          this.punchHit = true;
          g.combat.enemyHitsPlayer(this, 7 * this.dmgMul, _e.copy(this.chest).addScaledVector(dir, 0.4), dir, 'blunt');
        }
        if (t >= 1) { this.setState('engage'); this.cool = rand(0.5, 1.2); }
        break;
      }
      default: break;
    }
    // ---- locomotion ----
    const inTunnel = Math.hypot(this.pos.x, this.pos.z) > ARENA_R + 0.3;
    const accel = this.state === 'attack' ? 14 : 9;
    this.vel.x = damp(this.vel.x, want.x, accel, dt);
    this.vel.z = damp(this.vel.z, want.z, accel, dt);
    const pf = Math.exp(-(this.state === 'knock' ? 2.6 : 6) * dt);
    this.push.multiplyScalar(pf);
    this.pos.x += (this.vel.x + this.push.x) * dt;
    this.pos.z += (this.vel.z + this.push.z) * dt;
    const free = this.state === 'enter' || this.state === 'leave' || inTunnel;
    if (!free) {
      const sp = spikeAt(this.pos.x, this.pos.z);
      const rr = Math.hypot(this.pos.x, this.pos.z);
      if (sp && this.state !== 'knock' && rr > SPIKE_R - 0.25) { const k = (SPIKE_R - 0.25) / rr; this.pos.x *= k; this.pos.z *= k; }
      g.world.clampActor(this.pos, 0.38 * this.s, false);
    } else g.world.clampActor(this.pos, 0.38 * this.s, true);
    if (turnRate > 0) {
      const da = wrapAngle(faceTarget - this.yaw);
      this.yaw += clamp(da, -turnRate * dt, turnRate * dt);
    }
    this._animate(dt, dist);
  }

  _reactToThreat(dist) {
    const g = this.game;
    const thr = g.player.threatTo(this);
    if (!thr || thr.swing === this.lastThreat) return;
    this.lastThreat = thr.swing;
    const sk = 1 + g.trial * 0.02;
    if (this.arch.dodge && chance(this.arch.dodge * sk * 0.8) && this.st > 0.3) { this._dodge(); return; }
    const bc = this.arch.block * sk * (this.shield ? 1.15 : 1) * (this.armed ? 1 : 0);
    if (chance(bc)) { this.setState('block'); this.blockT = rand(0.45, 0.75) * (this.shield ? 1.4 : 1); }
  }

  _dodge() {
    const P = this.game.player;
    const away = _e.set(this.pos.x - P.pos.x, 0, this.pos.z - P.pos.z).normalize();
    const side = _f.set(-away.z, 0, away.x).multiplyScalar(chance(0.5) ? 1 : -1);
    this.push.copy(away).multiplyScalar(3.2).addScaledVector(side, 4.2);
    this.setState('dodge');
    this.game.particles.dust(this.pos, 6, 0.8);
    this.game.audio.footstep(1.5, this.pos);
  }

  _startPunch() {
    this.setState('punch');
    this.punchHit = false;
    this.game.audio.grunt(this.head);
  }

  _startAttack(dist, force) {
    let id = force;
    if (!id) {
      const moves = this.arch.moves.filter((m) => (m !== 'bash' || this.shield) && m !== 'net');
      id = pick(moves);
      if (this.boss && this.enraged && chance(0.5)) id = 'combo3';
    }
    const seq = COMBOS[id] ? [...COMBOS[id]] : [id];
    this.atk = { seq, i: 0, phase: 'wind', t: 0, hit: false, glint: false, slammed: false, from: { h: this.hR.clone(), d: this.dR.clone(), tw: this.tw, ln: this.ln }, id };
    this.setState('attack');
    this.token = true;
    if (id === 'net') this.netCD = rand(7, 11);
  }

  _updateAttack(dt, want, dir, dist) {
    const g = this.game, A = this.atk;
    const mv = MOVES[A.seq[A.i]];
    const fwd = _e.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (mv.net) return this._updateNet(dt, A, dir);
    if (mv.bash) return this._updateBash(dt, A, want, dir, dist);
    const wind = this.windup * this.windMul;
    if (A.phase === 'wind') {
      const dur = (A.i > 0 ? 0.42 : 1) * wind;
      A.t += dt / dur;
      const e = easeInOut(Math.min(1, A.t));
      this.hR.lerpVectors(A.from.h, mv.wind.h, e);
      nlerpDir(this.dR, A.from.d, mv.wind.d, e);
      this.tw = lerp(A.from.tw, mv.wind.tw, e);
      this.ln = lerp(A.from.ln, mv.wind.ln, e);
      if (!A.glint && A.t > 0.45) {
        A.glint = true;
        if (A.i === 0) { g.particles.glint(this.seg.b); g.audio.glint(this.seg.b); }
      }
      if (dist > this.reach * 0.9) want.copy(dir).multiplyScalar(this.speed * 0.55);
      if (this.boss && A.i === 0) this._reactToThreat(dist);
      if (A.t >= 1) {
        A.phase = 'strike'; A.t = 0; A.hit = false;
        g.audio.whoosh(this.chest, 0.8 * this.W.weight, 1 / Math.sqrt(this.W.weight));
        if (chance(0.6)) g.audio.grunt(this.head, this.archId === 'brutus' ? 0.75 : 1);
      }
      return A.i > 0 ? 3 : 5;
    }
    if (A.phase === 'strike') {
      A.t += dt / (this.strikeT * (this.enraged ? 0.85 : 1));
      const t = Math.min(1, A.t);
      const e = t * t * (3 - 2 * t);
      bezier3(this.hR, mv.wind.h, mv.mid.h, mv.end.h, e);
      if (e < 0.5) nlerpDir(this.dR, mv.wind.d, mv.mid.d, e * 2); else nlerpDir(this.dR, mv.mid.d, mv.end.d, (e - 0.5) * 2);
      this.tw = e < 0.5 ? lerp(mv.wind.tw, mv.mid.tw, e * 2) : lerp(mv.mid.tw, mv.end.tw, (e - 0.5) * 2);
      this.ln = e < 0.5 ? lerp(mv.wind.ln, mv.mid.ln, e * 2) : lerp(mv.mid.ln, mv.end.ln, (e - 0.5) * 2);
      want.copy(fwd).multiplyScalar(mv.lunge * (1 - t) * (dist > 1.0 ? 1 : 0.2));
      A.active = t > 0.12 && t < 0.95 && !A.hit;
      if (mv.slam && t > 0.86 && !A.slammed) {
        A.slammed = true;
        const p = _f.copy(this.seg.b).setY(0.05);
        g.combat.groundSlam(this, p, 2.4, 22 * this.dmgMul * mv.dmg);
      }
      if (A.t >= 1) {
        A.active = false;
        if (A.i < A.seq.length - 1) {
          A.i++;
          A.phase = 'wind'; A.t = 0; A.glint = false;
          A.from = { h: this.hR.clone(), d: this.dR.clone(), tw: this.tw, ln: this.ln };
        } else {
          A.phase = 'recover'; A.t = 0;
          A.from = { h: this.hR.clone(), d: this.dR.clone(), tw: this.tw, ln: this.ln };
        }
      }
      return 1.1;
    }
    // recover
    A.t += dt / this.recoverT;
    const e = easeInOut(Math.min(1, A.t));
    const G = this._guard();
    this.hR.lerpVectors(A.from.h, G.h, e);
    nlerpDir(this.dR, A.from.d, G.d, e);
    this.tw = lerp(A.from.tw, 0, e);
    this.ln = lerp(A.from.ln, 0, e);
    if (A.t >= 1) {
      this.atk = null;
      this.setState('engage');
      this.cool = rand(0.7, 1.9) / this.aggr;
      if (this.boss) this.cool *= 0.6;
    }
    return 3;
  }

  _updateNet(dt, A, dir) {
    const g = this.game;
    A.t += dt;
    // left arm swings back then throws
    const e = Math.min(1, A.t / 0.7);
    this.hL.set(lerp(0.3, 0.45, e), lerp(1.1, 1.6, e), lerp(0.1, -0.35, e));
    if (A.t > 0.7 && !A.thrown) {
      A.thrown = true;
      this.hL.set(0.1, 1.45, 0.65);
      g.hazards.throwNet(this, _f.copy(this.h.j[J.HAL]), g.player.pos);
      g.audio.whoosh(this.chest, 1, 0.8);
    }
    if (A.t > 1.2) { this.atk = null; this.setState('engage'); this.cool = 0.4; }
    return 5;
  }

  _updateBash(dt, A, want, dir, dist) {
    const g = this.game;
    A.t += dt;
    const fwd = _e.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (A.t < 0.5) { // brace
      this.hL.lerpVectors(SHIELD_GUARD, _f.set(0.15, 1.2, 0.15), A.t / 0.5);
      this.ln = -0.1;
      if (!A.glint && A.t > 0.25) { A.glint = true; g.audio.grunt(this.head); }
      return 5;
    }
    if (A.t < 0.85) {
      const k = (A.t - 0.5) / 0.35;
      this.hL.lerpVectors(_f.set(0.15, 1.2, 0.15), _g.set(0.02, 1.3, 0.78), smooth(k));
      this.ln = 0.3;
      want.copy(fwd).multiplyScalar(5 * (1 - k));
      if (!A.hit && dist < 1.35) {
        A.hit = true;
        g.combat.enemyHitsPlayer(this, 9 * this.dmgMul, this.shield ? this.shield.position : this.chest, dir, 'bash');
      }
      return 1;
    }
    this.hL.lerp(SHIELD_GUARD, Math.min(1, dt * 6));
    this.ln = damp(this.ln, 0, 6, dt);
    if (A.t > 1.3) { this.atk = null; this.setState('engage'); this.cool = rand(0.8, 1.6); }
    return 3;
  }

  get windup() { return this.arch.windup; }
  get strikeT() { return this.arch.strike; }
  get recoverT() { return this.arch.recover; }

  // ---------------- reactions ----------------
  recoil(strength = 1) {
    if (!this.alive) return;
    this.atk = null;
    if (strength > 1.4 || this.poise <= 0) { this.stagger(1.3); return; }
    this.setState('recoil');
    this.push.addScaledVector(_e.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 2.5 * strength);
  }

  stagger(t = 1) {
    if (!this.alive || this.state === 'beg') return;
    this.atk = null;
    this.staggerT = t;
    this.setState('stagger');
  }

  knockback(dir, force) {
    if (!this.alive) return;
    const resist = this.archId === 'brutus' ? 0.45 : this.boss ? 0.55 : 1;
    this.push.copy(dir).setY(0).normalize().multiplyScalar(force * resist);
    this.atk = null;
    if (this.state !== 'beg') this.setState('knock');
    this.kicked = performance.now();
  }

  _checkImpact(sp) {
    const g = this.game;
    const r = Math.hypot(this.pos.x, this.pos.z);
    const spk = spikeAt(this.pos.x, this.pos.z);
    if (spk && r > SPIKE_R - 0.2) { g.combat.impale(this); return; }
    if (r > ARENA_R - 0.45 && sp > 3.5) {
      this.push.multiplyScalar(-0.25);
      g.particles.dust(this.chest, 10, 1);
      g.audio.body(this.chest, 1.4);
      g.cam.shake(0.15);
      this.takeHit({ dmg: 14 + sp * 2, part: this.h.part.torso, point: this.chest.clone(), dir: _f.set(-this.pos.x, 0, -this.pos.z).normalize(), speed: sp, kind: 'blunt', source: 'wall' });
      if (this.alive) this.stagger(1.2);
    }
    for (const gr of GRATES) {
      if (g.hazards.grateActive(gr) && Math.hypot(this.pos.x - gr.x, this.pos.z - gr.z) < gr.r) { this.burn = 4; }
    }
  }

  _dot(dmg, kind) {
    this.hp -= dmg;
    if (this.hp <= 0) this.die({ dmg, part: this.h.part.torso, point: this.chest.clone(), dir: new V3(0, 1, 0), speed: 1, kind, source: kind });
  }

  /** Main damage entry. Returns result for feedback. */
  takeHit(info) {
    const g = this.game;
    if (!this.alive) return { dmg: 0 };
    const part = info.part || this.h.part.torso;
    let dmg = info.dmg;
    let armorHit = false;
    if (part.armor > 0 && info.source !== 'spike' && info.source !== 'fire') {
      const k = info.kind === 'blunt' ? 0.35 : info.kind === 'pierce' ? 0.6 : 1;
      const red = clamp(part.armor * 0.5 * k / (info.armorBreak || 1), 0, 0.7);
      dmg *= 1 - red;
      armorHit = red > 0.2;
    }
    if (this.state === 'stagger' || this.state === 'knock') dmg *= 1.25;
    if (this.state === 'beg') dmg = Math.max(dmg, this.hp + 1);
    this.hp -= dmg;
    this.lastHit = g.time;
    this.hitCount++;
    this.h.flashT = 0.12;
    // flinch
    const ld = _e.copy(info.dir).setY(0);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.flinchV.x += (ld.x * c - ld.z * s) * Math.min(1.8, dmg / 18);
    this.flinchV.z += (ld.x * s + ld.z * c) * Math.min(1.8, dmg / 18);
    this.push.addScaledVector(ld.normalize(), Math.min(3, dmg / 20) * (info.knock || 1));
    // poise
    this.poise -= dmg * (info.poise || 1) * 0.9;
    if (this.hp <= 0) {
      return this.die(info, dmg);
    }
    g.audio.pain(this.head, this.boss ? 0.7 : 1);
    // sever an arm while alive
    if (info.kind === 'cut' && g.gore >= 2 && (part.name === 'farmR' || part.name === 'uarmR' || part.name === 'farmL' || part.name === 'uarmL') && !this.boss) {
      if (info.power > 1.0 && dmg > 18 && chance(0.4 * (info.decap || 1))) {
        this.severArm(part.name.endsWith('R') ? 'R' : 'L', info);
        return { dmg, severed: true, armor: armorHit };
      }
    }
    if (this.boss && !this.enraged && this.hp < this.maxHp * 0.5) this.enrage();
    // interrupt / stagger
    if (this.poise <= 0) {
      this.stagger(this.boss ? 0.8 : 1.1);
      this.poise = this.maxPoise * 0.35;
    } else if (this.state === 'attack' && this.atk && this.atk.phase === 'wind' && dmg > this.maxPoise * 0.35) {
      this.stagger(0.5);
    }
    // beg for mercy
    if (!this.boss && this.state !== 'beg' && this.hp < this.maxHp * 0.25 && chance(this.arch.beg) && g.crowd.canVote()) {
      this.beg();
    }
    return { dmg, armor: armorHit };
  }

  enrage() {
    const g = this.game;
    this.enraged = true;
    g.audio.roar(this.head);
    g.cam.shake(0.4);
    g.hud.feed('FUROR', `${this.name} is enraged!`, 'blood');
    g.particles.dustRing(this.pos, 3, 40);
    const P = g.player;
    const d = _e.subVectors(P.pos, this.pos).setY(0);
    if (d.length() < 4) P.knock(d.normalize(), 7);
    this.stagger(0.01);
    this.setState('taunt');
    if (this.h.mat.eyes) this.h.mat.eyes.color.setRGB(6, 0.4, 0.1);
  }

  beg() {
    const g = this.game;
    this.setState('beg');
    this.atk = null;
    this.dropWeapon(0.4);
    g.audio.beg(this.head);
    g.crowd.startVote(this);
  }

  spare() {
    const g = this.game;
    let best = 0, bd = 1e9;
    g.world.gates.forEach((gt, i) => { const d = gt.mouth.distanceTo(this.pos); if (d < bd) { bd = d; best = i; } });
    this.leaveGate = best;
    this.setState('leave');
  }

  severArm(side, info) {
    const g = this.game;
    const up = this.h.part['uarm' + side], fa = this.h.part['farm' + side];
    if (up.detached) return;
    const j = this.h.j;
    const ia = side === 'R' ? J.SHR : J.SHL, ib = side === 'R' ? J.ELR : J.ELL, ic = side === 'R' ? J.HAR : J.HAL;
    const kv = _e.copy(info.dir).multiplyScalar(Math.min(6, info.speed * 0.4)).add(_f.set(0, 2, 0));
    const pts = [ia, ib, ic].map((k) => ({ p: j[k].clone(), o: j[k].clone().addScaledVector(kv, -1 / 90), r: 0.05, pin: false }));
    const sticks = [Ragdoll.stick(pts, 0, 1), Ragdoll.stick(pts, 1, 2), Ragdoll.stick(pts, 0, 2, true, 0.6)];
    const cut = info.part === fa ? 'fore' : 'upper';
    const parts = [];
    if (cut === 'upper') { parts.push({ g: up.g, a: 0, b: 1 }); up.detached = true; }
    parts.push({ g: fa.g, a: 1, b: 2 });
    fa.detached = true;
    if (cut === 'fore') {
      // keep upper arm, detach forearm only: rebuild piece with stump point
      pts[0].p.copy(j[ib]); pts[0].o.copy(j[ib]).addScaledVector(kv, -1 / 90);
    }
    const rd = new Ragdoll(pts, sticks, parts, {});
    rd.emitters.push({ i: 0, t: 1.2, dir: new V3(0, 1, 0) });
    g.addCorpse(rd, null);
    const stump = cut === 'upper' ? j[ia] : j[ib];
    g.particles.blood(stump, _e.copy(info.dir).add(_f.set(0, 1, 0)), 2.5, 4);
    g.audio.bone(stump, 1.4);
    if (side === 'R' || this.wL) this.dropWeapon(1, side);
    if (side === 'L' && this.shield) this.dropShield();
    this.bleed = 6;
    g.onSever(this, info);
    if (!this.boss) {
      if (chance(0.6) && g.crowd.canVote()) this.beg();
      else this.stagger(1.4);
    }
  }

  dropWeapon(chanceKeep = 1, side = 'R') {
    const g = this.game;
    if (side === 'R' && this.wR && this.armed) {
      this.armed = false;
      const pos = this.wR.position.clone();
      g.scene.remove(this.wR);
      if (!WEAPONS[this.weaponId].enemyOnly && chance(chanceKeep)) g.pickups.dropWeapon(this.weaponId, pos, _e.set(rand(-1, 1), 2.5, rand(-1, 1)));
      else g.pickups.debris(this.wR, pos, _e.set(rand(-1, 1), 2, rand(-1, 1)));
      this.wR = null;
      if (this.wL) { g.pickups.debris(this.wL, this.wL.position.clone(), _e.set(rand(-1, 1), 2, rand(-1, 1))); this.wL = null; }
    }
  }

  dropShield() {
    if (!this.shield) return;
    this.game.pickups.debris(this.shield, this.shield.position.clone(), new V3(rand(-1, 1), 1.5, rand(-1, 1)), 0.3);
    this.shield = null;
    this.shSeg = null;
  }

  die(info, dmg = 0) {
    const g = this.game;
    if (!this.alive) return { dmg };
    const wasBeg = this.state === 'beg';
    this.alive = false;
    this.hp = 0;
    this.state = 'dead';
    this.h.setFlash(0);
    const knock = clamp((info.speed || 2) * 0.35 * (info.knock || 1), 1, 9);
    const extra = _e.copy(info.dir || new V3(0, 0, 1)).setY(0).normalize().multiplyScalar(knock).add(this.vel).add(this.push);
    extra.y += Math.min(3, knock * 0.3);
    if (g.run && g.run.decree === 'levitas') extra.multiplyScalar(1.8).y += 3;
    const rd = this.h.toRagdoll(g.lastDt || 1 / 60, extra);
    if (g.run && g.run.decree === 'levitas') rd.lowGrav = true;
    // dismemberment
    let decap = false, severed = null;
    const part = info.part;
    if (g.gore >= 2 && info.kind === 'cut' && part) {
      const strong = (info.power || 0) > 0.75 || (info.decap || 1) > 1.4 || info.source === 'execute';
      if (part.name === 'head' && strong && chance(0.55 * (info.decap || 1) + (this.h.headScale > 1 ? 0.3 : 0) + (info.source === 'execute' ? 0.5 : 0))) decap = true;
      else if (part.name === 'torso' && info.point && info.point.distanceTo(this.h.j[J.NECK]) < 0.13 && strong && chance(0.5 * (info.decap || 1))) decap = true;
      else if (part.region !== 'torso' && part.name !== 'head' && strong && chance(0.35 * (info.decap || 1))) severed = part.name;
    }
    if (decap) {
      const hi = rd.sever(J.NECK, SUBTREE.head);
      const hp = rd.pts[J.HEAD];
      const v = _f.copy(info.dir).setY(0).normalize().multiplyScalar(rand(3, 6)).add(_g.set(0, rand(3, 5), 0));
      hp.o.copy(hp.p).addScaledVector(v, -1 / 90);
      rd.pts[hi].o.copy(rd.pts[hi].p).addScaledVector(v, -1 / 90).add(_g.set(rand(-0.01, 0.01), 0.012, rand(-0.01, 0.01)));
      rd.emitters.push({ i: J.NECK, t: 2.2, dir: null, pulse: true }, { i: hi, t: 1.0, dir: null });
      g.particles.blood(this.h.j[J.NECK], _g.set(0, 1, 0).add(info.dir), 3.5, 5);
      g.audio.splatter(this.h.j[J.NECK]);
      g.audio.bone(this.h.j[J.NECK], 1.6);
    } else if (severed) {
      const cj = CUT_JOINT[severed];
      rd.sever(cj, SUBTREE[severed]);
      rd.emitters.push({ i: cj, t: 1.4, dir: null });
      g.particles.blood(this.h.j[cj], info.dir, 2.5, 4);
      g.audio.bone(this.h.j[cj], 1.3);
    } else if (info.source !== 'fire') {
      g.audio.death(this.head, this.boss ? 0.7 : 1);
    }
    g.particles.blood(info.point || this.chest, info.dir || new V3(0, 1, 0), 2 + (info.power || 1), 4);
    this.dropWeapon(this.boss ? 1 : this.weaponId === 'rudis' ? 0 : 0.55);
    this.dropShield();
    g.addCorpse(rd, this);
    this.ragdoll = rd;
    this.decap = decap;
    g.onEnemyKilled(this, info, { decap, severed, wasBeg, dmg });
    return { dmg, killed: true, decap, severed };
  }

  remove() {
    this.alive = false;
    this.removed = true;
    this.game.scene.remove(this.h.group);
    if (this.wR) this.game.scene.remove(this.wR);
    if (this.wL) this.game.scene.remove(this.wL);
    if (this.shield) this.game.scene.remove(this.shield);
    this.game.onEnemyLeft(this);
  }

  // ---------------- animation ----------------
  _animate(dt, dist) {
    const g = this.game, P = this.pose, s = this.s;
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    // local velocity
    const vx = this.vel.x + this.push.x, vz = this.vel.z + this.push.z;
    const lvx = vx * c - vz * sn, lvz = vx * sn + vz * c;
    const speed = Math.hypot(lvx, lvz);
    this.gait += speed * dt * 3.1 / s;
    const stride = clamp(speed * 0.2, 0, 0.42) * s;
    const ph = this.gait;
    const mvx = speed > 0.05 ? lvx / speed : 0, mvz = speed > 0.05 ? lvz / speed : 0;
    // flinch spring
    this.flinchV.addScaledVector(this.flinch, -90 * dt);
    this.flinchV.multiplyScalar(Math.exp(-9 * dt));
    this.flinch.addScaledVector(this.flinchV, dt * 3);
    // step sounds
    const stepPh = Math.floor(ph / Math.PI);
    if (stepPh !== this.stepAcc && speed > 0.8) { this.stepAcc = stepPh; if (dist < 12 && chance(0.6)) g.audio.footstep(0.6, this.pos); }
    let crouch = 0.04, lean = 0, twist = -0.22, bend = 0;
    const G = this._guard();
    let hR = _a.copy(G.h), dR = _b.copy(G.d);
    let hL = this.shield ? _c.copy(SHIELD_GUARD) : this.wL ? _c.copy(GUARD_L.h) : _c.set(0.26, 1.0, 0.2);
    let dL = this.wL ? _d.copy(GUARD_L.d) : _d.set(0, 1, 0.2);
    let footRZ = -0.12, footLZ = 0.14, footW = 0.14;
    let smoothHands = 14;
    const st = this.state;
    if (st === 'attack' && this.atk) {
      const mv = MOVES[this.atk.seq[this.atk.i]];
      if (!mv.net && !mv.bash) { hR.copy(this.hR); dR.copy(this.dR); smoothHands = 0; }
      twist = this.tw - 0.1; lean = this.ln;
      if (mv.bash) { hL.copy(this.hL); lean = this.ln; smoothHands = 30; }
      if (mv.net) { hL.copy(this.hL); smoothHands = 30; }
      if (this.wL && !mv.net && !mv.bash) {
        // dual wield: off hand mirrors with a delay
        hL.set(-this.hR.x * 0.8 + 0.1, this.hR.y - 0.05, this.hR.z * 0.7);
        dL.set(-this.dR.x, this.dR.y, this.dR.z);
      }
      crouch = 0.08;
      if (this.atk.phase === 'strike') { footLZ = 0.28; footRZ = -0.22; }
    } else if (st === 'block') {
      const pb = g.player.blade;
      // place the blade between us and the incoming sword
      const mid = _e.copy(pb.tip).add(pb.hilt).multiplyScalar(0.5);
      const lx = (mid.x - this.pos.x) * c - (mid.z - this.pos.z) * sn;
      const lz = (mid.x - this.pos.x) * sn + (mid.z - this.pos.z) * c;
      const ly = mid.y;
      const toB = _f.set(lx, ly - 1.25 * s, lz);
      if (toB.z < 0.1) toB.z = 0.1;
      toB.normalize();
      hR.set(-0.12, 1.25 * s, 0.1).addScaledVector(toB, 0.42 * s);
      hR.y = clamp(hR.y, 0.85, 1.75 * s);
      const bd = _g.subVectors(pb.tip, pb.hilt).normalize();
      const bdl = new V3(bd.x * c - bd.z * sn, bd.y, bd.x * sn + bd.z * c);
      dR.crossVectors(bdl, new V3(0, 0, 1));
      if (dR.lengthSq() < 0.05) dR.set(1, 0.2, 0);
      dR.normalize();
      if (dR.y < -0.2) dR.negate();
      if (this.shield) { hL.copy(SHIELD_BLOCK); hL.x += clamp(toB.x * 0.25, -0.15, 0.2); hL.y = clamp(1.2 + toB.y * 0.3, 0.9, 1.5); hR.set(-0.3, 1.15, 0.2); dR.set(0.1, 0.8, 0.5).normalize(); }
      if (this.two && !this.spear) { /* two handed guard uses same */ }
      crouch = 0.1; lean = 0.05; smoothHands = 10 + (this.boss ? 12 : 0);
    } else if (st === 'stagger' || st === 'knock') {
      const w = st === 'knock' ? 1 : 0.7;
      hR.set(-0.5, 1.3 + Math.sin(this.st * 9) * 0.1, -0.05);
      dR.set(-0.6, 0.5, -0.3).normalize();
      hL.set(0.5, 1.25 + Math.cos(this.st * 8) * 0.1, 0.0);
      lean = -0.35 * w; bend = Math.sin(this.st * 6) * 0.15 * w; crouch = 0.12; smoothHands = 10;
      footRZ = -0.25; footLZ = 0.05;
    } else if (st === 'recoil') {
      hR.set(-0.42, 1.45, 0.05); dR.set(-0.3, 0.8, -0.3).normalize(); lean = -0.2; smoothHands = 12;
    } else if (st === 'taunt' || st === 'celebrate') {
      const t = this.st;
      hR.set(-0.3, 1.85 + Math.sin(t * 10) * 0.07, 0.15); dR.set(-0.1, 1, 0.1).normalize();
      if (this.shield) { hR.set(-0.1 + Math.sin(t * 9.4) * 0.12, 1.3, 0.35); dR.set(0.7, 0.3, 0.2).normalize(); }
      lean = -0.15; twist = 0.1; smoothHands = 9;
    } else if (st === 'beg') {
      hR.set(-0.18, 1.0 + Math.sin(this.st * 3) * 0.05, 0.32); hL.set(0.18, 1.0 + Math.cos(this.st * 3) * 0.05, 0.32);
      dR.set(0, 1, 0); lean = 0.35; twist = 0; crouch = 0.42; smoothHands = 5;
    } else if (st === 'dodge') {
      crouch = 0.2; lean = 0.15;
    } else if (st === 'punch') {
      const t = clamp(this.st / 0.45, 0, 1);
      const k = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
      hR.set(-0.15, 1.3, 0.25 + k * 0.4); smoothHands = 30; twist = 0.2 * k; lean = 0.1 * k;
    } else if (st === 'leave') {
      hR.set(-0.25, 1.0, 0.1); hL.set(0.25, 1.0, 0.1); lean = 0.25;
    }
    if (!this.armed && st !== 'beg' && st !== 'punch') { hR.set(-0.2, 1.25, 0.3); hL.set(0.2, 1.25, 0.28); }
    // smooth hands
    if (smoothHands > 0) {
      const k = 1 - Math.exp(-smoothHands * dt);
      this.hR.lerp(hR, k);
      nlerpDir(this.dR, this.dR, dR, k);
      this.tw = damp(this.tw, twist, 8, dt);
      this.ln = damp(this.ln, lean, 8, dt);
    } else { this.hR.copy(hR); this.dR.copy(dR); }
    this.hL.lerp(hL, 1 - Math.exp(-(this.wL && st === 'attack' ? 40 : 12) * dt));
    nlerpDir(this.dL, this.dL, dL, 1 - Math.exp(-12 * dt));
    this.bd = damp(this.bd, bend, 8, dt);
    this.crouch = damp(this.crouch, crouch, 8, dt);
    // two-handed: left hand on the shaft
    const twoGrip = this.two && this.armed && !this.shield && st !== 'beg' && st !== 'stagger' && st !== 'knock';
    // feet
    const fR = P.fR, fL = P.fL;
    const kneel = st === 'beg';
    if (kneel) {
      fR.set(-0.13 * s, 0.07, -0.42 * s);
      fL.set(0.13 * s, 0.07, 0.3 * s);
    } else {
      const lift = Math.min(1, speed * 0.6) * 0.13 * s;
      fR.set(-footW * s + mvx * Math.sin(ph) * stride, 0.07 + Math.max(0, Math.cos(ph)) * lift, footRZ * s + mvz * Math.sin(ph) * stride);
      fL.set(footW * s - mvx * Math.sin(ph) * stride, 0.07 + Math.max(0, -Math.cos(ph)) * lift, footLZ * s - mvz * Math.sin(ph) * stride);
    }
    const bob = Math.abs(Math.sin(ph)) * 0.035 * Math.min(1, speed);
    const pelY = kneel ? 0.58 * s : (0.96 * s - this.crouch - bob);
    P.pel.set(this.flinch.x * 0.15, pelY, this.flinch.z * 0.15 + (kneel ? -0.05 : 0));
    P.tw = this.tw + this.flinch.x * 0.25;
    P.ln = this.ln + this.flinch.z * 0.35 + lvz * 0.03;
    P.bd = this.bd - this.flinch.x * 0.3;
    // head looks at player
    const pe = g.player.eye;
    const hx = (pe.x - this.pos.x) * c - (pe.z - this.pos.z) * sn;
    const hz = (pe.x - this.pos.x) * sn + (pe.z - this.pos.z) * c;
    P.hy = clamp(Math.atan2(hx, hz) - P.tw, -0.9, 0.9);
    P.hp = clamp(-Math.atan2(pe.y - 1.6 * s, Math.hypot(hx, hz)) - P.ln * 0.5, -0.5, 0.6) + (kneel ? 0.4 : 0);
    P.hR.copy(this.hR).multiplyScalar(s);
    if (twoGrip) P.hL.copy(P.hR).addScaledVector(this.dR, -(this.W.grip2 || 0.25) * s);
    else P.hL.copy(this.hL).multiplyScalar(s);
    this.h.solve(this.pos, this.yaw, P);
    this.h.place();
    // flash
    if (this.h.flashT > 0) { this.h.flashT -= dt; this.h.setFlash(Math.max(0, this.h.flashT / 0.12)); } else this.h.setFlash(0);
    // weapons
    const j = this.h.j;
    const seg = this.seg;
    seg.pa.copy(seg.a); seg.pb.copy(seg.b);
    if (this.wR) {
      const dW = this.h.dirToWorld(this.dR, _f).normalize();
      _g.copy(j[J.HAR]).add(dW);
      placeSegment(this.wR, j[J.HAR], _g, this.h.fwd, _e.set(0, 1, 0));
      seg.a.copy(j[J.HAR]).addScaledVector(dW, this.W.len * this.W.hitFrom);
      seg.b.copy(j[J.HAR]).addScaledVector(dW, this.W.len);
      if (!seg.valid) { seg.pa.copy(seg.a); seg.pb.copy(seg.b); seg.valid = true; }
    } else seg.valid = false;
    if (this.wL && this.segL) {
      const sl = this.segL;
      sl.pa.copy(sl.a); sl.pb.copy(sl.b);
      const dW = this.h.dirToWorld(this.dL, _f).normalize();
      _g.copy(j[J.HAL]).add(dW);
      placeSegment(this.wL, j[J.HAL], _g, this.h.fwd, _e.set(0, 1, 0));
      sl.a.copy(j[J.HAL]).addScaledVector(dW, this.W.len * 0.15);
      sl.b.copy(j[J.HAL]).addScaledVector(dW, this.W.len);
      if (!sl.valid) { sl.pa.copy(sl.a); sl.pb.copy(sl.b); sl.valid = true; }
    }
    if (this.shield && this.shSeg) {
      const ss = this.shSeg;
      ss.pa.copy(ss.a); ss.pb.copy(ss.b);
      const up = _f.set(0, 1, 0);
      const fw = _g.copy(this.h.fwd).setY(0).normalize();
      _e.copy(j[J.HAL]).addScaledVector(fw, 0.06);
      this.shield.position.copy(_e);
      _m.lookAt(_d.copy(_e).add(fw), _e, up);
      this.shield.quaternion.setFromRotationMatrix(_m);
      const hh = this.shield.userData.halfH;
      ss.a.copy(_e).addScaledVector(up, -hh).addScaledVector(fw, 0.04);
      ss.b.copy(_e).addScaledVector(up, hh).addScaledVector(fw, 0.04);
      if (!ss.valid) { ss.pa.copy(ss.a); ss.pb.copy(ss.b); ss.valid = true; }
    }
  }

  /** Can this enemy's current strike hit? */
  get striking() { return this.state === 'attack' && this.atk && this.atk.phase === 'strike' && this.atk.active; }
  get winding() { return this.state === 'attack' && this.atk && this.atk.phase === 'wind' && this.atk.i === 0 && !MOVES[this.atk.seq[0]].net; }
  get moveDmg() {
    if (!this.atk) return 0;
    const mv = MOVES[this.atk.seq[this.atk.i]];
    return this.W.dmg * (mv.dmg || 1) * this.dmgMul * (this.enraged ? 1.2 : 1) * 0.55;
  }
}
