import * as THREE from 'three';
import { Humanoid } from '../actors/humanoid.js';
import { buildWeapon } from '../actors/weapons.js';
import { damp, placeSegment } from '../core/utils.js';
import { J } from '../actors/humanoid.js';

const V3 = THREE.Vector3;

/** The emperor watches from his box and passes judgement with his arm. */
export class Emperor {
  constructor(game) {
    this.game = game;
    const w = game.world;
    this.pos = w.emperorPos.clone();
    this.yaw = w.emperorYaw;
    this.h = new Humanoid({ helmet: 'laurel', chest: 'toga', cloth: '#efe6d2', accent: '#5a1a5e', skin: '#d9a57a', hair: '#3a2a1a', scale: 1.02, build: 1.15 });
    game.scene.add(this.h.group);
    this.guards = [];
    const right = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    for (const sd of [-1.8, 1.8]) {
      const g = new Humanoid({ helmet: 'galea', chest: 'plate', armR: 'manica', greaves: true, cloth: '#8e1b12', accent: '#8e1b12', plume: '#e0c070', scale: 1.0 });
      game.scene.add(g.group);
      const sp = buildWeapon('hasta');
      game.scene.add(sp);
      this.guards.push({ h: g, sp, pos: this.pos.clone().addScaledVector(right, sd).add(new V3(0, 0, 0)), ph: Math.random() * 6 });
    }
    this.mode = null;
    this.t = 0;
    this.armUp = 0;
    this.pose = { pel: new V3(), fR: new V3(-0.13, 0.07, 0), fL: new V3(0.13, 0.07, 0.05), hR: new V3(), hL: new V3(), tw: 0, ln: 0, bd: 0, hy: 0, hp: 0 };
    this.gp = { pel: new V3(0, 0.96, 0), fR: new V3(-0.13, 0.07, 0), fL: new V3(0.13, 0.07, 0), hR: new V3(-0.25, 1.05, 0.15), hL: new V3(0.25, 0.92, 0.05), tw: 0, ln: 0, bd: 0, hy: 0, hp: 0.1 };
  }

  gesture(mode) {
    this.mode = mode;
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    const P = this.pose;
    const want = this.mode === 'raise' ? 1 : this.mode === 'mercy' || this.mode === 'death' ? 1 : 0;
    if (this.mode === 'raise' && this.t > 3) this.mode = null;
    this.armUp = damp(this.armUp, want, 4, dt);
    const sway = Math.sin(this.t * 0.8) * 0.03;
    P.pel.set(sway, 0.96, 0);
    const up = this.armUp;
    const down = this.mode === 'death';
    P.hR.set(-0.3 - up * 0.05, 1.0 + up * (down ? 0.35 : 0.75), 0.15 + up * 0.35);
    P.hL.set(0.24, 0.98, 0.12);
    P.ln = 0.05; P.tw = Math.sin(this.t * 0.5) * 0.1;
    const pl = this.game.player.pos;
    const dx = pl.x - this.pos.x, dz = pl.z - this.pos.z;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    P.hy = Math.max(-0.8, Math.min(0.8, Math.atan2(dx * c - dz * s, dx * s + dz * c)));
    P.hp = 0.35;
    this.h.solve(this.pos, this.yaw, P);
    this.h.place();
    for (const g of this.guards) {
      g.ph += dt;
      this.gp.pel.y = 0.96 + Math.sin(g.ph * 1.3) * 0.005;
      g.h.solve(g.pos, this.yaw, this.gp);
      g.h.place();
      const hand = g.h.j[J.HAR];
      placeSegment(g.sp, hand, hand.clone().add(new V3(0, 1, 0)), g.h.fwd);
    }
  }
}
