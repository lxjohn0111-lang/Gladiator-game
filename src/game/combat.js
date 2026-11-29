import * as THREE from 'three';
import { segSeg, clamp, rand, chance, lerp } from '../core/utils.js';
import { J } from '../actors/humanoid.js';
import { WALL_R, SPIKE_R } from '../world/layout.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _f = new V3(), _g = new V3(), _h = new V3();
const res = { s: 0, t: 0 };
const c1 = new V3(), c2 = new V3();

export class Combat {
  constructor(game) {
    this.game = game;
  }

  update(dt) {
    const g = this.game, P = g.player;
    if (!P.dead) {
      if (!P.unarmed) this._playerBlade(dt);
      this._bladeVsCorpses();
      this._bladeVsOfferings();
    }
    this._enemyWeapons(dt);
  }

  // ---------------- player blade vs enemies ----------------
  _playerBlade(dt) {
    const g = this.game, P = g.player, B = P.blade, W = P.W, M = g.run.mods;
    const disp = Math.max(B.tip.distanceTo(B.pTip), B.hitA.distanceTo(B.pHitA));
    if (disp < 1e-4) return;
    const K = clamp(Math.ceil(disp / 0.05), 1, 12);
    for (const e of g.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceToSquared(P.pos) > 16) continue;
      if (g.time - (e.bladeCD || -9) < 0.24) continue;
      let hit = null;
      for (let k = 1; k <= K && !hit; k++) {
        const t = k / K;
        const A = _a.lerpVectors(B.pHitA, B.hitA, t), Bt = _b.lerpVectors(B.pTip, B.tip, t);
        // weapons and shields first: they guard the body
        if (e.seg && e.seg.valid && e.armed) {
          const r = e.state === 'block' ? 0.1 : 0.05;
          const d2 = segSeg(A, Bt, e.seg.a, e.seg.b, res, c1, c2);
          if (d2 < r * r) { hit = { type: 'weapon', s: res.s, point: c2.clone() }; break; }
        }
        if (e.segL && e.segL.valid && e.wL) {
          const d2 = segSeg(A, Bt, e.segL.a, e.segL.b, res, c1, c2);
          if (d2 < 0.0025) { hit = { type: 'weapon', s: res.s, point: c2.clone() }; break; }
        }
        if (e.shSeg && e.shSeg.valid && e.shield) {
          const d2 = segSeg(A, Bt, e.shSeg.a, e.shSeg.b, res, c1, c2);
          const r = e.shSeg.r;
          if (d2 < r * r) { hit = { type: 'shield', s: res.s, point: c1.clone() }; break; }
        }
        let best = null, bd = 1e9;
        for (const cap of e.capsules()) {
          const d2 = segSeg(A, Bt, cap.a, cap.b, res, c1, c2);
          const r = cap.r + 0.03;
          if (d2 < r * r && d2 < bd) { bd = d2; best = { type: 'body', part: cap.part, s: res.s, point: c1.clone() }; }
        }
        if (best) hit = best;
      }
      if (!hit) continue;
      // velocity of the contact point
      const f = lerp(W.hitFrom, 1, hit.s);
      const v = _c.copy(B.hv).lerp(B.tv, f).sub(e.vel || _d.set(0, 0, 0));
      const ax = v.dot(B.dir);
      const perp = _d.copy(v).addScaledVector(B.dir, -ax).length();
      let kind = W.kind;
      let speed = perp;
      if (W.kind === 'pierce') {
        if (ax > 2.5 && ax > perp * 0.7) { kind = 'pierce'; speed = ax * 1.2; } else { kind = 'blunt'; speed = perp * 0.6; }
      } else if (W.kind === 'cut' && ax > 2.5 && ax > perp * 1.1) { kind = 'pierce'; speed = ax * 1.15; }
      if (hit.type === 'weapon' || hit.type === 'shield') this._guardContact(e, hit, v, speed);
      else this._bodyHit(e, hit, v, speed, kind);
    }
  }

  _guardContact(e, hit, v, speed) {
    const g = this.game, P = g.player, B = P.blade, W = P.W;
    e.bladeCD = g.time;
    const strong = speed * W.weight * (g.run.mods.poiseMul || 1);
    const p = hit.point;
    const n = _e.copy(v).normalize();
    if (e.striking || (e.state === 'attack' && e.atk && e.atk.phase === 'strike')) {
      // we swung into their attack: a clash
      if (speed > 5 || P.guard) {
        e.atk.hit = true;
        if (strong > 8.5) { g.onParry(e, p, false); }
        else { e.recoil(strong / 7); g.audio.clang(1.1, p); g.particles.sparks(p, n.negate(), 18); g.hitstop(0.06); g.crowd.add(3, null); }
      }
    } else {
      // they guarded
      const poiseDmg = W.dmg * clamp((speed - 2) / 9, 0, 1.8) * W.poise * (hit.type === 'shield' ? 0.85 : 1.1);
      e.poise -= poiseDmg;
      if (hit.type === 'shield') { g.audio.thudWood(clamp(speed / 10, 0.4, 1.4), p); g.particles.shards(p, 5, [0.3, 0.22, 0.14], 0.6); }
      else { g.audio.clang(clamp(speed / 10, 0.4, 1.3), p); g.particles.sparks(p, n.clone().negate(), 10 + Math.floor(speed)); }
      if (e.poise <= 0 && e.alive) {
        e.stagger(1.2);
        e.poise = e.maxPoise * 0.5;
        g.hud.feed('FRANGO', 'Guard broken!', 'gold');
        g.crowd.add(6, 'guardbreak');
        g.audio.cheer(0.3);
      } else if (e.push) {
        e.push.addScaledVector(_f.copy(v).setY(0).normalize(), Math.min(2.5, speed * 0.18));
      }
      g.hitstop(0.035 + Math.min(0.05, speed * 0.003));
      g.cam.shake(0.05);
    }
    // bounce the blade
    B.tv.multiplyScalar(-0.32);
    B.hv.multiplyScalar(0.3);
    P._spend(3 * W.weight);
  }

  _bodyHit(e, hit, v, speed, kind) {
    const g = this.game, P = g.player, B = P.blade, W = P.W, M = g.run.mods;
    const power = clamp((speed - 2.2) / 7.5, 0, 2.0);
    if (power < 0.05) {
      if (e.push) e.push.addScaledVector(_f.copy(v).setY(0).normalize(), 0.3);
      return;
    }
    e.bladeCD = g.time;
    const part = hit.part;
    let dmg = W.dmg * power * (part.mult || 1) * M.dmgMul;
    if (kind === 'pierce') dmg *= W.kind === 'pierce' ? 1.25 : 0.95;
    if (kind === 'blunt' && W.kind !== 'blunt') dmg *= 0.5;
    // backstab
    const fwd = _f.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    const toP = _g.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
    const behind = fwd.dot(toP) < -0.35;
    if (behind) dmg *= W.backstab || 1.35;
    let crit = false;
    if (M.crit > 0 && chance(M.crit)) { crit = true; dmg *= 2; }
    if (g.run.decree === 'sanguis') dmg *= 2;
    if (P.guard) dmg *= 0.6;
    const dir = _h.copy(v).normalize();
    const info = {
      dmg, part, point: hit.point, dir: dir.clone(), speed, kind, power, weapon: W,
      decap: (W.decap || 1) * M.decapMul, poise: (W.poise || 1) * M.poiseMul, knock: (W.knock || 1) * M.knockMul, armorBreak: W.armorBreak || 1,
      source: e.state === 'beg' ? 'execute' : 'blade', crit, behind,
    };
    const wasAlive = e.alive;
    const r = e.takeHit(info);
    const real = r.dmg || 0;
    // feedback
    g.particles.blood(hit.point, _a.copy(dir).add(_b.set(0, 0.5, 0)), clamp(real / 22, 0.4, 3.5), 2 + speed * 0.25);
    if (r.armor) { g.audio.clang(0.7, hit.point, 0.8); g.particles.sparks(hit.point, _a.copy(dir).negate(), 8); }
    g.audio.flesh(clamp(power, 0.4, 1.6), hit.point, kind !== 'blunt');
    if (kind === 'blunt' && power > 0.8) g.audio.bone(hit.point, power);
    g.hitstop(clamp(0.03 + real * 0.0016, 0.03, r.killed ? 0.13 : 0.1));
    g.cam.shake(clamp(real / 120, 0.05, 0.35));
    g.cam.kick(0.008 * power, -dir.dot(P.R) * 0.012);
    g.hud.damageNumber(hit.point, real, crit, part.name === 'head');
    P.blood = Math.min(1, P.blood + real / 160);
    // drag through the body
    const drag = r.killed ? 0.65 : kind === 'blunt' ? 0.25 : 0.42;
    B.tv.lerp(B.hv, 1 - drag);
    if (r.armor) B.tv.multiplyScalar(-0.2);
    if (W.fire || M.burn) { if (e.alive) e.burn = Math.max(e.burn || 0, 3); }
    if (M.lifesteal > 0) P.heal(real * M.lifesteal);
    if (wasAlive) g.onPlayerHit(e, info, r);
    if (M.echo && wasAlive && e.alive && chance(0.25)) {
      setTimeout(() => {
        if (!e.alive) return;
        const r2 = e.takeHit({ ...info, dmg: dmg * 0.5, source: 'echo', point: e.chest.clone() });
        g.particles.sparks(e.chest, new V3(0, 1, 0), 12, 0.6);
        g.audio.clang(0.5, e.chest, 1.4);
        g.hud.damageNumber(e.chest, r2.dmg || 0, false, false, true);
      }, 140);
    }
  }

  // ---------------- blade vs corpses / props ----------------
  _bladeVsCorpses() {
    const g = this.game, P = g.player, B = P.blade;
    if (B.speed < 4) return;
    for (const c of g.corpses) {
      const rd = c.rd;
      if (rd.dead || rd.sink > 0) continue;
      const i = rd.nearest(B.tip);
      const pt = rd.pts[i];
      const d2 = pt.p.distanceToSquared(B.tip);
      if (d2 < 0.06) {
        const now = g.time;
        if (now - (rd.lastBlade || 0) < 0.2) continue;
        rd.lastBlade = now;
        rd.impulse(i, _a.copy(B.tv).multiplyScalar(0.6));
        rd.impulseAll(_a.copy(B.tv).multiplyScalar(0.25), 1 / 90, pt.p, 0.7);
        g.particles.blood(pt.p, _b.copy(B.tv).normalize(), 0.8, 2);
        g.audio.flesh(0.6, pt.p, true);
        g.hitstop(0.02);
        // hack at corpses: limbs come off
        if (g.gore >= 2 && B.speed > 11 && c.owner && c.owner.h && chance(0.35)) g.severCorpse(c, i);
      }
    }
  }

  _bladeVsOfferings() {
    const g = this.game, B = g.player.blade;
    if (!g.offerings || !g.offerings.active) return;
    if (B.speed < 3.2) return;
    g.offerings.testBlade(B);
  }

  // ---------------- enemy weapons vs player ----------------
  _enemyWeapons(dt) {
    const g = this.game, P = g.player;
    if (P.dead) return;
    const cap = P.capsule;
    const ca = _g.copy(cap.a), cb = _h.copy(cap.b), cr = cap.r;
    const B = P.blade;
    for (const e of g.enemies) {
      if (!e.alive || !e.striking) continue;
      const segs = [e.seg];
      if (e.segL && e.wL) segs.push(e.segL);
      for (const s of segs) {
        if (!s || !s.valid || e.atk.hit) continue;
        const disp = Math.max(s.b.distanceTo(s.pb), s.a.distanceTo(s.pa));
        const K = clamp(Math.ceil(disp / 0.06), 1, 10);
        for (let k = 1; k <= K; k++) {
          const t = k / K;
          const A = _a.lerpVectors(s.pa, s.a, t), Bt = _b.lerpVectors(s.pb, s.b, t);
          // physical blade clash with our sword
          if (!P.unarmed) {
            const d2 = segSeg(A, Bt, B.hitA, B.tip, res, c1, c2);
            const rr = P.guard ? 0.11 : 0.065;
            if (d2 < rr * rr) {
              e.atk.hit = true;
              const p = c1.clone();
              if (P.guard && g.time - P.guardStart < 0.2 * g.run.mods.parryWindow) { g.onParry(e, p, true); break; }
              if (B.speed > 9 && !P.guard) { g.onParry(e, p, false); break; }
              // the blow lands on our steel: deflected. A held guard or a moving blade turns it harder.
              const active = B.speed > 6 || P.guard;
              e.recoil(active ? 0.9 : 0.5);
              g.audio.clang(active ? 1 : 0.7, p);
              g.particles.sparks(p, _c.set(P.pos.x - e.pos.x, 0.3, P.pos.z - e.pos.z).normalize(), active ? 14 : 8);
              g.hitstop(0.05);
              g.cam.shake(active ? 0.08 : 0.14);
              P._spend(e.moveDmg * (active ? 0.6 : 1.0) * g.run.mods.blockCost);
              B.tv.addScaledVector(_c.subVectors(Bt, A).normalize(), active ? -3 : -6);
              if (P.st <= 0) { P.stun = 0.4; P.hurt(e.moveDmg * 0.4, _c.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize(), e, 'cut'); }
              break;
            }
          }
          const d2 = segSeg(A, Bt, ca, cb, res, c1, c2);
          if (d2 < cr * cr) {
            e.atk.hit = true;
            const mv = e.atk.seq[e.atk.i];
            const kind = mv.startsWith('thrust') ? 'pierce' : mv === 'slam' ? 'blunt' : 'cut';
            const dir = _c.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
            P.receiveHit(e, e.moveDmg, c1.clone(), dir.clone(), kind);
            break;
          }
        }
      }
    }
  }

  enemyHitsPlayer(e, dmg, point, dir, kind) {
    const P = this.game.player;
    if (P.dead) return;
    const d = dir.clone().setY(0).normalize();
    return P.receiveHit(e, dmg, point ? point.clone() : P.eye.clone(), d, kind);
  }

  groundSlam(e, p, radius, dmg) {
    const g = this.game, P = g.player;
    g.particles.dustRing(p, radius, 36);
    g.particles.shards(p, 14, [0.45, 0.35, 0.22], 1.2);
    g.audio.body(p, 2);
    g.audio.rumble(0.8, 0.5);
    const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    g.cam.shake(clamp(0.6 - d * 0.08, 0.05, 0.6));
    g.decals.add(p.x, p.z, 1.2);
    if (d < radius && !P.dead) {
      const dir = new V3(P.pos.x - p.x, 0, P.pos.z - p.z).normalize();
      P.receiveHit(e, dmg * (1 - d / radius * 0.5), P.eye.clone().setY(0.3), dir, 'slam');
    }
    for (const o of g.enemies) {
      if (o === e || !o.alive) continue;
      const dd = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
      if (dd < radius) o.knockback(new V3(o.pos.x - p.x, 0, o.pos.z - p.z), 5);
    }
  }

  // ---------------- kicks & punches ----------------
  playerKick() {
    const g = this.game, P = g.player, M = g.run.mods;
    const fwd = _a.set(P.F.x, 0, P.F.z).normalize();
    let any = false;
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const to = _b.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z);
      const d = to.length();
      if (d > 1.85 || d < 0.01) continue;
      to.multiplyScalar(1 / d);
      if (to.dot(fwd) < 0.55) continue;
      any = true;
      const force = 7.8 * M.kick * (e.state === 'block' ? 1.1 : 1);
      if (e.state === 'beg') {
        e.takeHit({ dmg: 999, part: e.h.part.torso, point: e.chest.clone(), dir: to.clone(), speed: 9, kind: 'blunt', source: 'execute', knock: 2.2 });
        g.hud.feed('HUMILIATIO', 'Kicked to death', 'gold');
        continue;
      }
      if (e.shield && (e.state === 'block' || (e.state !== 'attack' && chance(0.6)))) {
        e.knockback(to.clone().lerp(fwd, 0.5), force * 0.75);
        e.staggerAfterKnock = 1.25;
        g.hud.feed('PERRUMPO', 'Shield kicked aside — strike now!', 'gold');
        g.crowd.add(5, 'shieldkick');
      } else e.knockback(to.clone().lerp(fwd, 0.5), force);
      if (e.takeHit) e.takeHit({ dmg: 6 * M.dmgMul, part: e.h.part.torso, point: e.chest.clone(), dir: to.clone(), speed: 6, kind: 'blunt', source: 'kick', poise: 2 });
      g.audio.kick(e.chest);
      g.hitstop(0.06);
      g.cam.shake(0.12);
      g.particles.dust(e.pos, 6, 1);
      g.stats.kicks++;
    }
    for (const c of g.corpses) {
      const rd = c.rd;
      const i = rd.nearest(_c.copy(P.pos).addScaledVector(fwd, 0.9).setY(0.4));
      const pt = rd.pts[i];
      if (pt.p.distanceTo(_d.copy(P.pos).setY(pt.p.y)) < 1.6 && _e.subVectors(pt.p, P.pos).setY(0).normalize().dot(fwd) > 0.4) {
        rd.impulseAll(_e.copy(fwd).multiplyScalar(7 * M.kick).setY(3), 1 / 90);
        any = true;
        g.audio.body(pt.p, 1);
      }
    }
    g.pickups.kick(P.pos, fwd, M.kick);
    if (M.kickWave) {
      g.particles.dustRing(_c.copy(P.pos).addScaledVector(fwd, 1), 2.5, 30);
      g.audio.rumble(0.6, 0.4);
      for (const e of g.enemies) {
        if (!e.alive) continue;
        const to = _b.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z);
        const d = to.length();
        if (d < 3.6 && d > 0.01) e.knockback(to.normalize(), 6 * (1 - d / 4) + 2);
      }
    }
    if (!any) g.audio.whoosh(null, 0.6, 0.8);
  }

  playerPunch(fist) {
    const g = this.game, P = g.player, M = g.run.mods;
    for (const e of g.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceToSquared(P.pos) > 5) continue;
      for (const cap of e.capsules()) {
        const d2 = segSeg(fist, fist, cap.a, cap.b, res, c1, c2);
        const r = cap.r + 0.1;
        if (d2 < r * r) {
          const dir = _a.set(P.F.x, 0.1, P.F.z).normalize();
          const dmg = 13 * M.dmgMul * (cap.part.mult || 1);
          const rr = e.takeHit({ dmg, part: cap.part, point: c2.clone(), dir: dir.clone(), speed: 6, kind: 'blunt', power: 0.6, poise: 1.4, knock: 1.4, source: e.state === 'beg' ? 'execute' : 'fist' });
          g.audio.body(c2, 1);
          g.audio.flesh(0.5, c2, false);
          g.hitstop(0.05);
          g.cam.shake(0.08);
          g.hud.damageNumber(c2, rr.dmg || 0, false, cap.part.name === 'head');
          g.onPlayerHit(e, { dmg, part: cap.part, kind: 'blunt', source: 'fist' }, rr);
          return true;
        }
      }
    }
    return false;
  }

  impale(e) {
    const g = this.game;
    const dir = new V3(e.pos.x, 0, e.pos.z).normalize();
    const info = { dmg: 9999, part: e.h.part.torso, point: e.chest.clone(), dir, speed: 6, kind: 'pierce', source: 'spike', power: 1 };
    e.takeHit(info);
    const rd = e.ragdoll;
    if (rd) {
      const ci = e.isBeast ? 2 : J.CHEST;
      const pt = rd.pts[ci];
      const wallP = new V3(e.pos.x, 0, e.pos.z).normalize().multiplyScalar(SPIKE_R + 0.25);
      pt.p.set(wallP.x, clamp(pt.p.y, 1.0, 1.7), wallP.z);
      pt.o.copy(pt.p);
      pt.pin = true;
      rd.unpinAt = rd.age + 6;
      rd.emitters.push({ i: ci, t: 3, dir: null, pulse: true });
    }
    g.audio.impale(e.chest);
    g.particles.blood(e.chest, dir.clone().negate().setY(0.4), 4, 4);
    g.decals.add(e.pos.x * 0.97, e.pos.z * 0.97, 1.3);
    g.onImpale(e);
  }
}
