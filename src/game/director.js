import * as THREE from 'three';
import { Enemy } from '../actors/enemy.js';
import { Wolf } from '../actors/beast.js';
import { ARCH } from '../actors/archetypes.js';
import { rand, randi, pick, chance, shuffle, weightedPick, roman, clamp } from '../core/utils.js';
import { phaseForTrial, PHASES } from '../world/atmosphere.js';
import { BOONS } from './progression.js';

export const DECREES = {
  sanguis: { latin: 'SANGUIS DUPLEX', name: 'Double Blood', desc: 'All damage is doubled. Strike first.', from: 3 },
  ferocia: { latin: 'FEROCIA', name: 'Ferocity', desc: 'Your foes are faster and fiercer', from: 3 },
  capita: { latin: 'CAPITA MAGNA', name: 'Swollen Heads', desc: 'Heads grow large — and roll easier', from: 3 },
  pluvia: { latin: 'PLUVIA SAGITTARUM', name: 'Rain of Arrows', desc: 'Archers fire from the stands. Dodge the red rings!', from: 4 },
  aurum: { latin: 'AURUM', name: 'Golden Foes', desc: 'Gilded foes spill triple denarii', from: 3 },
  levitas: { latin: 'LEVITAS', name: 'Featherfall', desc: 'The gods lighten the dead. Send them flying.', from: 4 },
  impetus: { latin: 'IMPETUS', name: 'Iron Boot', desc: 'Your kicks hit like a chariot', from: 3 },
  venatio: { latin: 'VENATIO', name: 'The Hunt', desc: 'Wolves are loosed upon the sand', from: 6 },
  ignis: { latin: 'IGNIS', name: 'Sands of Fire', desc: 'The grates erupt in flame. Kick foes into the fire!', from: 6 },
  tenebrae: { latin: 'TENEBRAE', name: 'Eclipse', desc: 'Darkness falls. Only fire lights the sand.', from: 7 },
  fragilis: { latin: 'FRAGILIS', name: 'Glass Bones', desc: 'Everyone bleeds more', from: 8 },
};

export const WISHES = [
  { id: 'decap', text: 'Take a head', need: 1 },
  { id: 'parry', text: 'Perfectly parry 2 blows', need: 2 },
  { id: 'spike', text: 'Feed a foe to the spikes', need: 1 },
  { id: 'throw', text: 'Kill with a thrown weapon', need: 1 },
  { id: 'nohit', text: 'Win without being struck', need: 1, special: true },
  { id: 'fast', text: 'Win within 60 seconds', need: 1, special: true },
  { id: 'combo', text: 'Land a 7-hit combo', need: 7 },
  { id: 'sever', text: 'Sever a limb', need: 1 },
  { id: 'multi', text: 'Slay two foes within 3 seconds', need: 1 },
  { id: 'kick', text: 'Kick your foes 4 times', need: 4 },
  { id: 'back', text: 'Strike a foe from behind', need: 1 },
];

const UNLOCK = { tiro: 1, velox: 3, murmillo: 4, hoplo: 6, retiarius: 7, barbarus: 8, brutus: 9 };

export class Director {
  constructor(game) {
    this.game = game;
    this.state = 'idle';
    this.t = 0;
    this.queue = [];
    this.trial = 0;
    this.spawnT = 0;
    this.tokenT = 0;
    this.lastDecree = null;
  }

  get maxAlive() {
    const n = this.trial;
    return Math.min(6, 2 + Math.floor(n / 3));
  }
  get maxAttackers() {
    const n = this.trial;
    return n < 3 ? 1 : n < 8 ? 2 : 3;
  }

  compose(n) {
    const out = [];
    if (n % 5 === 0) {
      out.push({ arch: 'champion', tier: n / 5, boss: true });
      if (n >= 10) for (let i = 0; i < Math.min(4, Math.floor(n / 10) * 2); i++) out.push({ arch: pick(['tiro', 'velox', 'murmillo']), wave: 2 });
      return out;
    }
    const fixed = { 1: ['tiro'], 2: ['tiro', 'tiro'], 3: ['tiro', 'velox', 'tiro'], 4: ['murmillo', 'tiro', 'velox'] };
    if (fixed[n]) return fixed[n].map((a) => ({ arch: a }));
    let budget = 2.4 + n * 1.15;
    const pool = Object.keys(UNLOCK).filter((k) => UNLOCK[k] <= n);
    const newest = pool.filter((k) => UNLOCK[k] >= n - 2);
    if (newest.length) { const a = pick(newest); out.push({ arch: a }); budget -= ARCH[a].cost; }
    while (budget > 0.8 && out.length < 11) {
      const a = weightedPick(pool, (k) => (ARCH[k].cost <= budget + 0.5 ? (k === 'tiro' ? 1.4 : 1) : 0));
      if (!a || ARCH[a].cost > budget + 0.5) break;
      out.push({ arch: a });
      budget -= ARCH[a].cost;
    }
    return shuffle(out);
  }

  chooseDecree(n) {
    if (n < 3 || n % 5 === 0) return null;
    if (!chance(n < 6 ? 0.55 : 0.75)) return null;
    const ids = Object.keys(DECREES).filter((k) => DECREES[k].from <= n && k !== this.lastDecree);
    const d = pick(ids);
    this.lastDecree = d;
    return d;
  }

  start(n) {
    const g = this.game, run = g.run;
    this.trial = n;
    g.trial = n;
    run.trial = n;
    run.trialStart = g.time;
    run.trialHits = 0;
    const decree = this.chooseDecree(n);
    run.decree = decree;
    run.decreeKick = decree === 'impetus' ? 2 : 1;
    g.recomputeMods();
    this.queue = this.compose(n);
    if (decree === 'venatio') for (let i = 0; i < Math.min(5, 2 + Math.floor(n / 4)); i++) this.queue.push({ wolf: true });
    else if (n >= 7 && n % 5 !== 0 && chance(0.18)) for (let i = 0; i < 2; i++) this.queue.push({ wolf: true, late: true });
    // crowd wish
    if (n >= 2) {
      const pool = WISHES.filter((w) => !(w.id === 'throw' && n < 3));
      const w = pick(pool);
      run.wish = { ...w, have: 0, done: false, failed: false };
    } else run.wish = null;
    // atmosphere follows the day
    const ph = phaseForTrial(n);
    const changed = g.atmos.setPhase(ph, n === 1 ? 0 : 7);
    g.pickups.lowGrav = decree === 'levitas';
    this.state = 'intro';
    this.t = 0;
    this.spawned = 0;
    this.total = this.queue.length;
    this.spawnT = 1.4;
    const boss = this.queue.find((q) => q.boss);
    if (boss) boss.name = undefined;
    g.hud.announceTrial(n, decree ? DECREES[decree] : null, run.wish, boss, changed && n > 1 ? PHASES[ph] : null);
    g.audio.gong(1);
    if (boss) setTimeout(() => g.audio.horn([0, 4, 7, 11]), 500); else setTimeout(() => g.audio.horn([0, 4, 7]), 400);
    g.audio.cheer(0.6);
    g.world.cheer(0.8);
    g.emperor && g.emperor.gesture('raise');
    g.audio.setIntensity(boss ? 1 : 0.4 + Math.min(0.5, n * 0.04));
    g.hud.setEnemies(this.remaining());
  }

  remaining() {
    const g = this.game;
    return this.queue.length + g.enemies.filter((e) => e.alive && e.state !== 'leave').length;
  }

  _gate() {
    const g = this.game, P = g.player;
    const fwd = new THREE.Vector3(P.F.x, 0, P.F.z).normalize();
    return weightedPick(g.world.gates, (gt) => {
      const d = new THREE.Vector3(gt.dir.x, 0, gt.dir.z).dot(fwd);
      return d > 0.5 ? 3 : d > -0.3 ? 2 : 0.7;
    });
  }

  _spawn(q) {
    const g = this.game, run = g.run;
    const gate = q.gate || this._gate();
    const side = new THREE.Vector3().copy(gate.right).multiplyScalar(rand(-0.7, 0.7));
    const pos = gate.spawn.clone().add(side);
    const yaw = Math.atan2(-gate.dir.x, -gate.dir.z);
    const enterTarget = gate.inner.clone().add(new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)));
    g.world.openGate(gate.i, 4.5);
    let e;
    if (q.wolf) {
      e = new Wolf(g, { pos, yaw, enterTarget, trial: this.trial });
    } else {
      const opts = { pos, yaw, enterTarget, trial: this.trial, tier: q.tier || 1, gate: gate.i };
      if (run.decree === 'ferocia') { opts.speedMul = 1.22; opts.windMul = 0.85; }
      if (run.decree === 'capita') opts.bigHead = true;
      if (run.decree === 'aurum') opts.gold = true;
      if (q.boss) opts.hpMul = 1;
      e = new Enemy(g, q.arch, opts);
      if (q.boss) {
        g.hud.bossBar(e);
        g.audio.roar(gate.mouth);
        g.letterbox(2.6);
        g.hud.bossIntro(e);
      }
    }
    g.enemies.push(e);
    this.spawned++;
    g.hud.setEnemies(this.remaining());
  }

  update(dt) {
    const g = this.game;
    this.t += dt;
    switch (this.state) {
      case 'intro':
        if (this.t > 2.2) { this.state = 'fight'; this.t = 0; }
        break;
      case 'fight': {
        this.spawnT -= dt;
        const alive = g.enemies.filter((e) => e.alive && !e.removed && e.state !== 'leave');
        const boss = alive.find((e) => e.boss);
        if (this.queue.length && this.spawnT <= 0) {
          let next = this.queue.findIndex((q) => !q.wave && !q.late);
          if (next < 0 && boss && boss.hp < boss.maxHp * 0.6) next = this.queue.findIndex((q) => q.wave);
          if (next < 0 && this.queue.some((q) => q.late) && this.spawned >= this.total * 0.5) next = this.queue.findIndex((q) => q.late);
          if (next < 0 && !boss) next = 0;
          if (next >= 0 && alive.length < this.maxAlive) {
            const q = this.queue.splice(next, 1)[0];
            this._spawn(q);
            this.spawnT = q.wolf ? 0.6 : rand(1.8, 3.2) * (alive.length === 0 ? 0.4 : 1);
            if (q.wolf && this.queue.length && this.queue[0].wolf) this.spawnT = 0.4;
          }
        }
        // attack tokens
        this.tokenT -= dt;
        if (this.tokenT <= 0) {
          this.tokenT = 0.4;
          const P = g.player;
          const cands = alive.filter((e) => !e.isBeast && e.state !== 'beg').sort((a, b) => {
            const da = a.pos.distanceToSquared(P.pos) - (a.token ? 3 : 0) - (a.boss ? 50 : 0);
            const db = b.pos.distanceToSquared(P.pos) - (b.token ? 3 : 0) - (b.boss ? 50 : 0);
            return da - db;
          });
          const k = boss ? 1 + Math.min(1, Math.floor(this.trial / 10)) : this.maxAttackers;
          cands.forEach((e, i) => { if (!(e.state === 'attack')) e.token = i < k; });
        }
        g.hud.setEnemies(this.remaining());
        if (!this.queue.length && this.t > 1 && !g.enemies.some((e) => e.alive && !e.removed && e.state !== 'leave')) this._clear();
        break;
      }
      case 'clear':
        if (this.t > 2.6 && !this.offered) {
          this.offered = true;
          this._rest();
        }
        break;
      case 'boon':
        if (this.t > 30) { // auto-pick if the player dawdles
          const a = g.offerings.altars[1] || g.offerings.altars[0];
          if (a) g.offerings.pick(a); else this._next();
        }
        break;
      case 'rest':
        if (this.t > 2.2) this.start(this.trial + 1);
        break;
      default: break;
    }
  }

  _clear() {
    const g = this.game, run = g.run;
    this.state = 'clear';
    this.t = 0;
    this.offered = false;
    g.audio.setIntensity(0.15);
    const boss = this.trial % 5 === 0;
    // evaluate special wishes
    if (run.wish && !run.wish.done) {
      if (run.wish.id === 'nohit' && run.trialHits === 0) g.completeWish();
      if (run.wish.id === 'fast' && g.time - run.trialStart < 60) g.completeWish();
    }
    if (run.trialHits === 0) { g.hud.feed('INTACTUS', 'Untouched', 'gold', '+200'); g.addScore(200); g.crowd.add(8, null); }
    const bonus = Math.round((30 + this.trial * 15) * g.run.mods.gold * g.crowd.mult * (boss ? 3 : 1));
    g.hud.trialComplete(this.trial, bonus, boss);
    g.pickups.coins(g.player.pos.clone().add(new THREE.Vector3(0, 4, 0)), boss ? 24 : 10, Math.ceil(bonus / (boss ? 24 : 10)));
    g.audio.cheer(boss ? 2 : 1.2);
    g.world.cheer(boss ? 1.5 : 1);
    g.addScore(250 + this.trial * 60);
    const n = 2 + g.crowd.tier + (boss ? 3 : 0);
    for (let i = 0; i < n; i++) setTimeout(() => { if (g.playing) g.crowd.throwGift(i === 0 && g.player.hp < g.player.maxHp * 0.7 ? 'wine' : null); }, 400 + i * 350);
    if (boss) { g.sdk.happytime(); g.particles.petals(new THREE.Vector3(g.player.pos.x, 7, g.player.pos.z), 60); }
    g.onTrialCleared(this.trial);
  }

  _rest() {
    const g = this.game, P = g.player, run = g.run;
    const heal = P.maxHp * run.mods.restHeal;
    if (P.hp < P.maxHp) { P.heal(heal); g.particles.heal(P.eye, 20); g.audio.heal(); g.hud.feed('REQUIES', `+${Math.round(heal)} vitality`, 'green'); }
    run.decree = null;
    g.recomputeMods();
    g.pickups.lowGrav = false;
    // offer three blessings
    const choices = this.rollBoons(3);
    this.state = 'boon';
    this.t = 0;
    g.offerings.spawn(choices, (b) => {
      g.grantBoon(b);
      this._next();
    });
    g.hud.hint('Strike a tablet to claim a blessing  ·  or look at it and press E', 6);
  }

  _next() {
    this.state = 'rest';
    this.t = 0;
  }

  rollBoons(n) {
    const g = this.game, run = g.run;
    const avail = BOONS.filter((b) => (run.boons[b.id] || 0) < b.max);
    const out = [];
    for (let i = 0; i < n && avail.length; i++) {
      const pickB = weightedPick(avail, (b) => (b.r === 3 ? 0.35 + this.trial * 0.02 : b.r === 2 ? 0.8 : 1.3) * ((run.boons[b.id] || 0) > 0 ? 1.3 : 1));
      out.push(pickB);
      avail.splice(avail.indexOf(pickB), 1);
    }
    return out;
  }
}
