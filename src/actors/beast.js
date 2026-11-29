import * as THREE from 'three';
import { Ragdoll } from './ragdoll.js';
import { clamp, damp, rand, chance, wrapAngle, placeSegment, pick } from '../core/utils.js';
import { ARENA_R, WALL_R, SPIKE_R, spikeAt } from '../world/layout.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _c = new V3(), _up = new V3(0, 1, 0);
let ID = 10000;

// Wolf joints: 0 nose,1 head,2 neck(shoulders),3 hip,4 tail,5 fl,6 fr,7 bl,8 br
export class Wolf {
  constructor(game, opts = {}) {
    this.game = game;
    this.id = ++ID;
    this.isBeast = true;
    this.archId = 'wolf';
    this.arch = { name: 'Lupus', title: 'Arena Wolf', coins: [4, 8] };
    const trial = opts.trial || 1;
    this.maxHp = 45 * (1 + (trial - 1) * 0.06);
    this.hp = this.maxHp;
    this.alive = true;
    this.pos = opts.pos.clone();
    this.pos.y = 0;
    this.yaw = opts.yaw || 0;
    this.vel = new V3();
    this.push = new V3();
    this.y = 0; this.vy = 0;
    this.state = 'enter';
    this.st = 0;
    this.enterTarget = opts.enterTarget ? opts.enterTarget.clone() : new V3();
    this.cool = rand(1.5, 3);
    this.orbit = chance(0.5) ? 1 : -1;
    this.phase = rand(0, 6);
    this.boss = false;
    this.token = false;
    this.armed = false;
    this.lastHit = -10;
    this.lastThreat = -1;
    this.burn = 0;
    this.dmg = 13 * (1 + (trial - 1) * 0.05);
    this.j = Array.from({ length: 9 }, () => new V3());
    this.pj = Array.from({ length: 9 }, () => new V3());
    const fur = new THREE.MeshStandardMaterial({ color: pick(['#5a5048', '#6e6152', '#3e3a36', '#7a6a58']), roughness: 1, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#221c18', roughness: 1, flatShading: true });
    const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 0.6) });
    this.mats = [fur, dark];
    const mk = (geo, m, g) => { const me = new THREE.Mesh(geo, m); me.castShadow = true; g.add(me); return me; };
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    this.group = new THREE.Group();
    const body = new THREE.Group();
    mk(box(0.3, 0.3, 0.32, 0, 0.18, 0), fur, body);
    mk(box(0.36, 0.38, 0.3, 0, 0.58, 0), fur, body);
    mk(box(0.24, 0.28, 0.4, 0, 0.38, 0.02), fur, body);
    const head = new THREE.Group();
    // head frame: +Y towards the nose, +Z up
    mk(box(0.24, 0.22, 0.22, 0, 0, 0), fur, head);
    mk(box(0.12, 0.2, 0.11, 0, 0.17, -0.03), fur, head);
    mk(box(0.06, 0.05, 0.05, 0, 0.27, 0), dark, head);
    mk(new THREE.ConeGeometry(0.05, 0.12, 4).rotateX(Math.PI / 2).translate(0.08, -0.04, 0.15), fur, head);
    mk(new THREE.ConeGeometry(0.05, 0.12, 4).rotateX(Math.PI / 2).translate(-0.08, -0.04, 0.15), fur, head);
    mk(box(0.04, 0.02, 0.025, 0.065, 0.1, 0.05), eye, head);
    mk(box(0.04, 0.02, 0.025, -0.065, 0.1, 0.05), eye, head);
    const tail = new THREE.Group();
    mk(box(0.08, 0.42, 0.08, 0, 0.21, 0), fur, tail);
    this.parts = [{ g: body, a: 3, b: 2 }, { g: head, a: 1, b: 0 }, { g: tail, a: 3, b: 4 }];
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Group();
      mk(box(0.08, 0.5, 0.09, 0, 0.25, 0), fur, leg);
      mk(box(0.09, 0.06, 0.12, 0, 0.53, 0.03), dark, leg);
      this.parts.push({ g: leg, a: i < 2 ? 2 : 3, b: 5 + i });
    }
    for (const p of this.parts) this.group.add(p.g);
    game.scene.add(this.group);
    this.hpart = {
      torso: { name: 'torso', region: 'torso', mult: 1, armor: 0 },
      head: { name: 'head', region: 'head', mult: 1.8, armor: 0 },
    };
    this.h = { part: this.hpart, j: this.j, flashT: 0, headScale: 1 };
    this.update(0.0001);
  }

  get chest() { return this.j[2]; }
  get head() { return this.j[1]; }

  capsules() {
    return [
      { part: this.hpart.torso, a: this.j[3], b: this.j[2], r: 0.2 },
      { part: this.hpart.head, a: this.j[0], b: this.j[1], r: 0.13 },
    ];
  }

  setState(s) { this.state = s; this.st = 0; }

  update(dt) {
    if (!this.alive) return;
    const g = this.game, P = g.player;
    this.st += dt;
    this.cool -= dt;
    const to = _a.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z);
    const dist = to.length() || 0.01;
    to.multiplyScalar(1 / dist);
    const want = _b.set(0, 0, 0);
    let face = Math.atan2(to.x, to.z), turn = 7;
    const sp = 6.2;
    if (this.burn > 0) { this.burn -= dt; this.hp -= 10 * dt; if (Math.random() < dt * 20) g.particles.fire(this.chest, 0.6); if (this.hp <= 0) { this.die({ dir: new V3(0, 1, 0), speed: 2, kind: 'fire' }); return; } }
    if (P.dead && this.state !== 'knock') this.state = 'circle';
    switch (this.state) {
      case 'enter': {
        const d = _c.subVectors(this.enterTarget, this.pos).setY(0);
        if (d.length() < 0.8 || this.st > 5) { this.setState('circle'); g.audio.howl(this.pos); break; }
        want.copy(d.normalize()).multiplyScalar(sp);
        face = Math.atan2(d.x, d.z);
        break;
      }
      case 'circle': {
        const ring = 4.8;
        want.copy(to).multiplyScalar(clamp((dist - ring) * 1.5, -1, 1) * sp * 0.6);
        want.addScaledVector(_c.set(-to.z, 0, to.x), this.orbit * sp * 0.75);
        face = Math.atan2(want.x, want.z);
        if (this.cool <= 0 && dist < 7 && !P.dead) { this.setState('stalk'); }
        if (chance(dt * 0.3)) this.orbit *= -1;
        break;
      }
      case 'stalk': {
        want.copy(to).multiplyScalar(sp * 0.55);
        if (dist < 3.4) { this.setState('crouch'); g.audio.snarl(this.pos); }
        if (this.st > 3) this.setState('circle');
        break;
      }
      case 'crouch': {
        want.set(0, 0, 0);
        turn = 10;
        if (this.st > 0.48) {
          this.setState('leap');
          const lead = _c.copy(P.vel).multiplyScalar(0.25);
          const tgt = _c.add(P.pos);
          const d = tgt.sub(this.pos).setY(0);
          const l = Math.max(1, d.length());
          this.vel.copy(d.normalize()).multiplyScalar(Math.min(11, l / 0.42));
          this.vy = 3.2;
          this.bit = false;
          g.audio.snarl(this.pos);
        }
        break;
      }
      case 'leap': {
        turn = 0;
        want.copy(this.vel);
        if (!this.bit && dist < 1.0 && Math.abs(this.y + 0.6 - 1.0) < 1.0) {
          this.bit = true;
          g.combat.enemyHitsPlayer(this, this.dmg, this.j[0], to, 'bite');
        }
        if (this.y <= 0 && this.st > 0.15) { this.setState('recover'); this.cool = rand(2.5, 4.5); }
        break;
      }
      case 'recover': {
        want.copy(to).multiplyScalar(-sp * 0.8);
        face = Math.atan2(-to.x, -to.z);
        if (this.st > 1.1) this.setState('circle');
        break;
      }
      case 'knock': {
        turn = 0;
        const s = this.push.length();
        const r = Math.hypot(this.pos.x, this.pos.z);
        if (spikeAt(this.pos.x, this.pos.z) && r > SPIKE_R - 0.2 && s > 2) { g.combat.impale(this); return; }
        if (s < 1.2 && this.st > 0.3) this.setState('circle');
        break;
      }
      default: break;
    }
    // integrate
    const acc = this.state === 'leap' ? 0 : 10;
    if (acc) { this.vel.x = damp(this.vel.x, want.x, acc, dt); this.vel.z = damp(this.vel.z, want.z, acc, dt); }
    this.push.multiplyScalar(Math.exp(-3 * dt));
    this.pos.x += (this.vel.x + this.push.x) * dt;
    this.pos.z += (this.vel.z + this.push.z) * dt;
    if (this.y > 0 || this.vy > 0) { this.vy -= 12 * dt; this.y += this.vy * dt; if (this.y < 0) { this.y = 0; this.vy = 0; } }
    const r = Math.hypot(this.pos.x, this.pos.z);
    const inTunnel = this.state === 'enter' && r > ARENA_R;
    if (!inTunnel) g.world.clampActor(this.pos, 0.35, false); else g.world.clampActor(this.pos, 0.35, true);
    if (turn > 0) this.yaw += clamp(wrapAngle(face - this.yaw), -turn * dt, turn * dt);
    this._animate(dt);
  }

  _animate(dt) {
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.phase += dt * (4 + speed * 2.2);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const crouch = this.state === 'crouch' ? 0.18 : 0;
    const ph = this.phase, run = Math.min(1, speed / 4);
    const bob = Math.sin(ph * 2) * 0.04 * run;
    const L = [
      [0, 0.72 - crouch * 0.5 + bob, 0.68], [0, 0.72 - crouch * 0.5 + bob, 0.44], [0, 0.68 - crouch + bob, 0.28],
      [0, 0.64 - crouch * 0.6 - bob, -0.34], [0, 0.85 + Math.sin(ph) * 0.05, -0.65],
    ];
    const stride = 0.28 * run;
    const leap = this.state === 'leap';
    const feet = [
      [0.11, Math.sin(ph) * stride + (leap ? 0.25 : 0), Math.max(0, Math.cos(ph)) * 0.12 * run, 0.28],
      [-0.11, Math.sin(ph + 0.6) * stride + (leap ? 0.25 : 0), Math.max(0, Math.cos(ph + 0.6)) * 0.12 * run, 0.28],
      [0.11, Math.sin(ph + Math.PI) * stride - (leap ? 0.25 : 0), Math.max(0, Math.cos(ph + Math.PI)) * 0.12 * run, -0.34],
      [-0.11, Math.sin(ph + Math.PI + 0.6) * stride - (leap ? 0.25 : 0), Math.max(0, Math.cos(ph + Math.PI + 0.6)) * 0.12 * run, -0.34],
    ];
    for (let i = 0; i < 9; i++) this.pj[i].copy(this.j[i]);
    const toW = (x, y, z, out) => out.set(this.pos.x + x * c + z * s, this.y + y, this.pos.z - x * s + z * c);
    for (let i = 0; i < 5; i++) toW(L[i][0], L[i][1], L[i][2], this.j[i]);
    for (let i = 0; i < 4; i++) { const f = feet[i]; toW(f[0], 0.04 + f[2] + (leap ? 0.2 : 0), f[3] + f[1], this.j[5 + i]); }
    const fwd = _c.set(s, 0, c);
    for (const p of this.parts) placeSegment(p.g, this.j[p.a], this.j[p.b], (p.a === 3 && p.b === 2) || p.b === 0 ? _up : fwd, p.b >= 5 ? fwd : _up);
    if (this.h.flashT > 0) {
      this.h.flashT -= dt;
      const v = Math.max(0, this.h.flashT / 0.12);
      for (const m of this.mats) m.emissive.setRGB(v, v * 0.2, v * 0.2);
    }
  }

  stagger() { if (this.alive) { this.setState('recover'); } }
  recoil() { this.stagger(); }
  knockback(dir, force) {
    if (!this.alive) return;
    this.push.copy(dir).setY(0).normalize().multiplyScalar(force * 1.2);
    this.vy = 2.5; this.y = 0.01;
    this.setState('knock');
    this.kicked = performance.now();
  }

  takeHit(info) {
    if (!this.alive) return { dmg: 0 };
    const g = this.game;
    this.hp -= info.dmg;
    this.lastHit = g.time;
    this.h.flashT = 0.12;
    this.push.addScaledVector(_a.copy(info.dir).setY(0).normalize(), Math.min(4, info.dmg / 12));
    if (this.hp <= 0) return this.die(info, info.dmg);
    g.audio.voice({ pos: this.pos, f0: 600, f1: 900, dur: 0.25, vowel: 'i', vol: 0.45 });
    if (this.state === 'leap') { this.vel.multiplyScalar(-0.3); }
    this.setState('recover');
    return { dmg: info.dmg };
  }

  die(info, dmg = 0) {
    const g = this.game;
    this.alive = false;
    this.state = 'dead';
    const extra = _a.copy(info.dir || new V3()).setY(0).normalize().multiplyScalar(clamp((info.speed || 2) * 0.4, 1, 8)).add(this.vel).add(this.push);
    extra.y += 2;
    const pts = this.j.map((p, i) => ({ p: p.clone(), o: p.clone().sub(_b.subVectors(p, this.pj[i]).clampLength(0, 0.15)).addScaledVector(extra, -1 / 90), r: i < 2 ? 0.1 : 0.08, pin: false }));
    const S = (a, b, min = false) => Ragdoll.stick(pts, a, b, min);
    const sticks = [S(0, 1), S(1, 2), S(2, 3), S(3, 4), S(2, 5), S(2, 6), S(3, 7), S(3, 8), S(5, 6), S(7, 8), S(1, 3, true), S(5, 3, true), S(7, 2, true), S(0, 2)];
    const rd = new Ragdoll(pts, sticks, this.parts.map((p) => ({ ...p })), { group: this.group });
    rd.torso = null;
    g.addCorpse(rd, this);
    g.particles.blood(info.point || this.chest, info.dir || new V3(0, 1, 0), 2, 3);
    g.audio.voice({ pos: this.pos, f0: 700, f1: 300, dur: 0.6, vowel: 'i', vowel2: 'u', vol: 0.5 });
    g.onEnemyKilled(this, info, { decap: false, dmg });
    return { dmg, killed: true };
  }

  remove() {
    this.alive = false;
    this.removed = true;
    this.game.scene.remove(this.group);
    this.game.onEnemyLeft(this);
  }

  get striking() { return false; }
  get winding() { return this.state === 'crouch'; }
  get seg() { return null; }
}
