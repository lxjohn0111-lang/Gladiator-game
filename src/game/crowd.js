import * as THREE from 'three';
import { clamp, rand, chance, pick } from '../core/utils.js';
import { GIFT_POOL, WEAPONS } from '../actors/weapons.js';

export const TIERS = [
  { min: 0, latin: 'TACITI', en: 'Silent', mult: 1 },
  { min: 20, latin: 'ATTENTI', en: 'Watching', mult: 1.25 },
  { min: 45, latin: 'CLAMANTES', en: 'Roaring', mult: 1.5 },
  { min: 70, latin: 'FURENTES', en: 'Frenzied', mult: 2 },
  { min: 90, latin: 'DIVINI', en: 'Divine', mult: 3 },
];

export class Crowd {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.favor = 15;
    this.tier = 0;
    this.hype = 0.2;
    this.idle = 0;
    this.giftT = 10;
    this.fruitT = 3;
    this.bored = false;
    this.vote = null;
    this.peak = 0;
    this.rep = {};
  }

  get mult() { return TIERS[this.tier].mult; }

  add(v, key) {
    const g = this.game;
    if (v > 0 && key) {
      // the crowd tires of the same trick: repeats within a few seconds count for less
      const r = this.rep[key] || { n: 0, t: 0 };
      if (g.time - r.t > 8) r.n = 0;
      r.n++; r.t = g.time;
      this.rep[key] = r;
      v *= Math.pow(0.55, r.n - 1);
    }
    if (v > 0) {
      v *= g.run ? g.run.mods.favor : 1;
      this.idle = 0;
      if (this.bored) { this.bored = false; }
    }
    this.favor = clamp(this.favor + v, 0, 100);
    this._tier();
  }

  _tier() {
    const g = this.game;
    let t = 0;
    for (let i = 0; i < TIERS.length; i++) if (this.favor >= TIERS[i].min) t = i;
    // hysteresis when dropping
    if (t < this.tier && this.favor > TIERS[this.tier].min - 6) t = this.tier;
    if (t !== this.tier) {
      const up = t > this.tier;
      this.tier = t;
      g.hud.crowdTier(TIERS[t], up);
      if (up) {
        g.audio.cheer(0.5 + t * 0.25);
        g.world.cheer(0.6 + t * 0.2);
        if (t >= 3) g.particles.petals(new THREE.Vector3(g.player.pos.x, 6, g.player.pos.z), 30);
        if (t === 4 && g.profile) { g.profile.data.stats.divine++; g.checkFeats(); g.sdk.happytime(); }
      }
    }
    this.peak = Math.max(this.peak, this.tier);
  }

  update(dt) {
    const g = this.game;
    const fighting = g.director.state === 'fight' && g.playing;
    this.idle += dt;
    if (fighting) {
      if (this.idle > 3.5) this.favor = Math.max(0, this.favor - (1.0 + this.tier * 0.7) * dt);
      if (this.idle > 10 && !this.bored && g.enemies.some((e) => e.alive)) {
        this.bored = true;
        g.audio.boo();
        g.hud.feed('TAEDIUM', 'The crowd grows bored...', 'ash');
      }
      if (this.bored) {
        this.favor = Math.max(0, this.favor - 2 * dt);
        this.fruitT -= dt;
        if (this.fruitT <= 0) { this.fruitT = rand(1.2, 2.6); this.throwFruit(); }
      }
      // gifts from an adoring crowd
      if (this.tier >= 2) {
        this.giftT -= dt * (0.6 + (this.tier - 2) * 0.4);
        if (this.giftT <= 0) { this.giftT = rand(13, 19); this.throwGift(); }
      }
    }
    this._tier();
    const target = clamp(this.favor / 100, 0, 1) * 0.85 + (fighting ? 0.1 : 0.05);
    this.hype += (target - this.hype) * Math.min(1, dt * 1.5);
    g.audio.updateCrowd(dt, this.hype);
    g.audio.chant = fighting && this.tier >= 3;
    // vote
    if (this.vote) {
      const v = this.vote;
      v.t += dt;
      if (v.t > 0.9 && !v.shown) {
        v.shown = true;
        g.hud.vote(v.want, v.enemy);
        g.emperor && g.emperor.gesture(v.want);
        if (v.want === 'death') g.audio.boo(); else g.audio.cheer(0.4);
      }
      if (!v.enemy.alive && v.enemy.state !== 'leave' && !v.done) this.resolveVote(v.enemy, 'killed');
    }
  }

  canVote() { return !this.vote && this.game.director.state === 'fight'; }

  startVote(enemy) {
    const pDeath = clamp(0.55 - this.favor / 250 + (enemy.hitCount > 5 ? 0.1 : 0), 0.2, 0.8);
    this.vote = { enemy, t: 0, want: chance(pDeath) ? 'death' : 'mercy', shown: false, done: false };
    this.game.hud.feed('PROVOCATIO', `${enemy.arch.name} begs for mercy`, 'gold');
  }

  resolveVote(enemy, outcome) {
    const g = this.game, v = this.vote;
    if (!v || v.enemy !== enemy || v.done) return;
    v.done = true;
    enemy.voteDone = true;
    const did = outcome === 'killed' ? 'death' : 'mercy';
    if (outcome !== 'killed') enemy.spare();
    const ok = did === v.want;
    if (ok) {
      this.add(18, null);
      g.audio.cheer(1.2);
      g.world.cheer(1.2);
      const bonus = Math.round((20 + g.trial * 8) * g.run.mods.gold);
      g.pickups.coins(enemy.pos.clone().setY(1), 6, Math.ceil(bonus / 6));
      g.hud.feed('VOX POPULI', did === 'death' ? 'The crowd demanded blood' : 'Mercy, as the crowd wished', 'gold', `+${bonus}`);
      g.addScore(150);
    } else {
      this.add(-14, null);
      g.audio.boo();
      g.hud.feed('INDIGNATIO', 'You defied the crowd', 'ash');
    }
    if (did === 'mercy') { g.profile.data.stats.mercies++; g.wishEvent('mercy'); } else { g.profile.data.stats.executions++; }
    g.hud.vote(null);
    g.emperor && g.emperor.gesture(null);
    this.vote = null;
  }

  clearVote() { this.vote = null; this.game.hud.vote(null); }

  throwGift(force) {
    const g = this.game, P = g.player;
    if (!g.world.throwSeats.length) return;
    const from = g.world.randomThrowSeat();
    const a = rand(0, Math.PI * 2), r = rand(1.5, 3.5);
    const to = new THREE.Vector3(P.pos.x + Math.cos(a) * r, 0.1, P.pos.z + Math.sin(a) * r);
    const rr = Math.hypot(to.x, to.z);
    if (rr > 13.5) to.multiplyScalar(13.5 / rr);
    const low = P.hp < P.maxHp * 0.55;
    let type = force;
    if (!type) {
      const x = Math.random();
      if (low && x < 0.5) type = chance(0.6) ? 'bread' : 'wine';
      else if (x < 0.5) type = 'pouch';
      else if (x < 0.72) type = 'weapon';
      else if (x < 0.85 && this.tier >= 3) type = 'laurel';
      else type = chance(0.5) ? 'bread' : 'pouch';
    }
    const extra = {};
    if (type === 'weapon') {
      const pool = GIFT_POOL.filter((id) => WEAPONS[id].rank <= Math.max(2, g.trial / 1.5 + 1));
      extra.weaponId = pick(pool.length ? pool : GIFT_POOL);
    }
    if (type === 'pouch') extra.value = Math.round((10 + g.trial * 3) * this.mult * (g.run ? g.run.mods.gold : 1));
    g.pickups.gift(type, from, to, extra);
    g.audio.whoosh(from, 0.3);
  }

  throwFruit() {
    const g = this.game, P = g.player;
    if (!g.world.throwSeats.length) return;
    const from = g.world.randomThrowSeat();
    const to = P.eye.clone().add(new THREE.Vector3(rand(-0.6, 0.6), rand(-0.3, 0.2), rand(-0.6, 0.6)));
    g.pickups.gift('tomato', from, to);
  }
}
