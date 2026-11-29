import * as THREE from 'three';
import { CrazySDK } from '../core/sdk.js';
import { Profile } from '../core/save.js';
import { Input } from '../core/input.js';
import { AudioEngine } from '../core/audio.js';
import { Renderer } from '../render/renderer.js';
import { World } from '../world/arena.js';
import { Atmosphere, phaseForTrial } from '../world/atmosphere.js';
import { Particles } from '../world/particles.js';
import { Decals } from '../world/decals.js';
import { Pickups } from '../world/pickups.js';
import { Hazards } from '../world/hazards.js';
import { Offerings, sigilFor } from '../world/offerings.js';
import { Emperor } from '../world/emperor.js';
import { Player } from '../actors/player.js';
import { Enemy } from '../actors/enemy.js';
import { Wolf } from '../actors/beast.js';
import { SUBTREE, CUT_JOINT } from '../actors/humanoid.js';
import { WEAPONS } from '../actors/weapons.js';
import { Combat } from './combat.js';
import { Crowd } from './crowd.js';
import { Director } from './director.js';
import { computeMods, BOON, FEATS, rankOf, rankName, RARITY } from './progression.js';
import { HUD } from '../ui/hud.js';
import { Menu, startBonus } from '../ui/menu.js';
import { clamp, lerp, rand, randi, chance, nextFrame, roman, fmt } from '../core/utils.js';
import { sigilDataURL } from '../render/textures.js';
import { Bot } from './bot.js';
import { initEnv, applyEnv } from '../render/env.js';
import { TouchControls, isTouchDevice } from '../ui/touch.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const params = new URLSearchParams(location.search);

const HINTS = {
  move: '<b>W A S D</b> to move &nbsp;·&nbsp; <b>SHIFT</b> to sprint',
  swing: '<b>HOLD LEFT MOUSE</b> and <b>SWEEP THE MOUSE</b> to swing — the faster the sweep, the deadlier the cut',
  stab: '<b>CLICK LEFT MOUSE</b> for a quick thrust',
  guard: '<b>HOLD RIGHT MOUSE</b> to guard &nbsp;·&nbsp; tap it just before a blow lands to <b>PARRY</b>',
  kick: '<b>F</b> to kick — drive your foes into the <b>spiked walls</b>',
  dodge: '<b>SPACE</b> to dodge through an attack',
};
const HINT_ORDER = ['move', 'swing', 'stab', 'guard', 'kick', 'dodge'];
const TOUCH_HINTS = {
  move: '<b>LEFT THUMB</b> — drag anywhere on the left to move. Push to the edge to sprint',
  swing: '<b>SWIPE ON THE RIGHT</b> to swing your sword — the faster the swipe, the deadlier the cut',
  stab: '<b>TAP THE RIGHT SIDE</b> for a quick thrust',
  guard: '<b>HOLD GUARD</b> to block · tap it just before a blow lands to <b>PARRY</b>',
  kick: '<b>KICK</b> your foes into the <b>spiked walls</b>',
  dodge: '<b>DODGE</b> through an attack',
};

export class Game {
  constructor() {
    this.sdk = new CrazySDK();
    this.profile = new Profile(this.sdk);
    this.audio = new AudioEngine();
    this.time = 0;
    this.lastDt = 1 / 60;
    this.enemies = [];
    this.corpses = [];
    this.playing = false;
    this.paused = false;
    this.started = false;
    this.inputActive = false;
    this.combo = 0;
    this.comboT = 0;
    this.trial = 1;
    this.hitstopT = 0;
    this.slow = { scale: 1, t: 0 };
    this.timeScale = 1;
    this.flashV = 0;
    this.chroma = 0;
    this.letterboxT = 0;
    this.lbV = 0;
    this.goldV = 0;
    this.desat = 0;
    this.noLock = params.has('nolock');
    this.boonDefs = BOON;
    this.run = null;
    this.killStreak = 0;
    this.lastKill = -10;
    this.hintCD = 2;
  }

  get settings() { return this.profile.data.settings; }
  set settings(v) { this.profile.data.settings = v; }
  get stats() { return this.profile.data.stats; }
  get gore() { return this.settings.gore; }
  get playingActive() { return this.playing && !this.paused; }

  // ================= BOOT =================
  async boot() {
    const bar = document.querySelector('.ld-bar i');
    const kEl = document.querySelector('.ld-k');
    const step = async (p, k) => { if (bar) bar.style.width = p + '%'; if (kEl) kEl.textContent = k; await nextFrame(); };
    await step(5, 'SUMMONING THE CROWD');
    await this.sdk.init();
    this.sdk.loadingStart();
    this.profile.load();
    this.mobile = isTouchDevice();
    if (this.mobile && !this.settings.mobileInit) {
      // phones get a lighter first-run profile; players can raise it in Options
      this.settings.mobileInit = true;
      this.settings.quality = 0;
      this.settings.pixel = 0;
      this.settings.sens = 1.1;
    }
    await step(15, 'RAKING THE SAND');
    const canvas = document.getElementById('game');
    this.renderer = new Renderer(canvas);
    this.renderer.setPixel(this.settings.pixel);
    initEnv(this.renderer.r);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xd8c3a0, 0.0065);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.05, 1200);
    this.camera.rotation.order = 'YXZ';
    this.input = new Input(canvas);
    this.ui = document.getElementById('ui');
    await step(25, 'RAISING THE COLOSSEUM');
    this.particles = new Particles(this.scene, this.settings.quality);
    this.world = new World(this, this.settings.quality);
    await step(55, 'LIGHTING THE BRAZIERS');
    this.atmos = new Atmosphere(this);
    this.atmos.setPhase(0, 0);
    this.decals = new Decals(this.scene);
    this.particles.onBlood = (x, z, s) => { if (Math.hypot(x, z) < 15.6) this.decals.drop(x, z, s); };
    this.pickups = new Pickups(this);
    this.hazards = new Hazards(this);
    this.offerings = new Offerings(this);
    this.combat = new Combat(this);
    this.crowd = new Crowd(this);
    this.director = new Director(this);
    await step(70, 'SHARPENING BLADES');
    this.hud = new HUD(this, this.ui);
    this.menu = new Menu(this, this.ui);
    this.touch = new TouchControls(this, this.ui);
    this.player = new Player(this);
    this.emperor = new Emperor(this);
    this.run = this._newRun(1);
    this.recomputeMods();
    this.player.setWeapon(this.profile.data.equipped);
    this.cam = this._camFX();
    this.renderer.onResize = (w, h) => {
      document.documentElement.style.setProperty('--uiz', (this.touch && this.touch.active ? clamp(Math.min(w / 1050, h / 600), 0.55, 1.3) : clamp(Math.min(w / 1600, h / 900), 0.5, 1.3)).toFixed(3));
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.particles.setViewport(this.renderer.lowH, this.camera.fov);
    };
    this.renderer.resize();
    this.applySettings();
    applyEnv(this.scene, 0.8);
    await step(85, 'THE EMPEROR TAKES HIS SEAT');
    this._wireEvents();
    this._setupAttract();
    this.hud.show(false);
    // warm up shaders & first frames so the first click is instant
    this._updateCamera(0);
    try { this.renderer.r.compile(this.scene, this.camera); } catch (e) { /* ignore */ }
    this.atmos.update(0.016);
    this.world.update(0.016, this.camera, this.atmos, this.crowd);
    this.renderer.render(this.scene, this.camera, 0);
    await step(100, 'TO THE SANDS');
    this.sdk.loadingStop();
    document.querySelector('.loading').classList.add('done');
    this._last = performance.now();
    window.__clamor = this;
    window.__CL = { Enemy, Wolf, V3, THREE };
    if (params.has('capture')) {
      // deterministic frame stepping for recording trailers (driven by an external script)
      this.capture = true;
      this.noLock = true;
      window.__step = (dt = 1 / 30) => { this._update(dt); this.input.endFrame(); };
    } else requestAnimationFrame((t) => this._frame(t));
    if (params.has('bot')) this.bot = new Bot(this);
    if (params.has('sim')) this.simSteps = +params.get('sim') || 6;
    if (params.has('autostart')) this.startRun(1);
  }

  _camFX() {
    const g = this;
    return {
      trauma: 0, kp: 0, ky: 0, kvp: 0, kvy: 0, fovAdd: 0,
      shake(v) { this.trauma = Math.min(1, this.trauma + v * g.settings.shake); },
      kick(p, y) { this.kvp += p * 30 * Math.max(0.3, g.settings.shake); this.kvy += y * 30 * Math.max(0.3, g.settings.shake); },
      fovKick(v) { this.fovAdd += v; },
    };
  }

  _wireEvents() {
    this.input.onLockChange = (locked, err) => {
      if (err) {
        // browsers refuse a re-lock right after Esc; only give up on pointer lock after repeated failures
        this.lockErrors = (this.lockErrors || 0) + 1;
        if (this.lockErrors >= 4 || !('requestPointerLock' in this.input.el)) { this.noLock = true; this._hideClickOv(); }
        else if (this.playing && !this.paused && !this.menu.open) this.clickOv.classList.add('on');
        return;
      }
      if (locked) { this.lockErrors = 0; this._hideClickOv(); if (this.playing && !this.paused && !this.player.dead) this.sdk.gameplayStart(); }
      else if (this.playing && !this.paused && !this.player.dead && !this.noLock) this.pause();
    };
    this.input.onAnyKey = (e) => {
      if (e.code === 'KeyM') { this.userMuted = !this.userMuted; this._applyMute(); this.hud.feed(this.userMuted ? 'SILENTIUM' : 'CLAMOR', this.userMuted ? 'Sound muted' : 'Sound on', 'ash'); }
      if ((e.code === 'KeyP' || e.code === 'Escape') && this.playing && !this.paused && !this.player.dead && this.noLock) this.pause();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.playing && !this.paused && !this.player.dead) this.pause(); });
    this.sdk.onAdStart = () => { this.adMuted = true; this._applyMute(); this.adPause = true; document.querySelector('.adwait').classList.add('on'); };
    this.sdk.onAdEnd = () => { this.adMuted = false; this._applyMute(); this.adPause = false; document.querySelector('.adwait').classList.remove('on'); };
    this.sdk.onSettings = () => this._applyMute();
    this.clickOv = document.querySelector('.clickov');
    this.clickOv.addEventListener('click', () => { this.audio.init(); this.input.lock(); if (this.noLock) this._hideClickOv(); });
  }

  _applyMute() {
    this.audio.setMuted(!!(this.userMuted || this.adMuted || this.sdk.settings.muteAudio));
  }

  _setupAttract() {
    this.attract = document.querySelector('.attract');
    this.player.reset(new V3(0, 0, 4.5));
    // a recruit waits on the sand, taunting you
    const e = new Enemy(this, 'tiro', { pos: new V3(0.4, 0, -3.2), yaw: 0, state: 'celebrate', trial: 1 });
    e.token = true;
    this.enemies.push(e);
    this.attractEnemy = e;
    this.attract.addEventListener('click', () => {
      if (this.started) return;
      this.audio.init();
      this._applyMute();
      this.input.lock();
      this.startRun(1, true);
    });
  }

  _hideClickOv() { this.clickOv.classList.remove('on'); }

  onTouchEnabled() {
    this._hideClickOv && this.clickOv && this._hideClickOv();
    const c1 = document.querySelector('.at-cta .c1');
    if (c1) c1.textContent = 'TAP TO TAKE UP YOUR BLADE';
    const c3 = document.querySelector('.at-cta .c3');
    if (c3) c3.innerHTML = '<span><b>LEFT THUMB</b> move</span><span><b>SWIPE RIGHT SIDE</b> swing</span><span><b>TAP</b> thrust</span><span><b>GUARD</b> block / parry</span><span><b>KICK</b> into the spikes</span>';
    if (this.renderer) this.renderer.resize();
  }

  vibrate(ms) { if (this.touch) this.touch.vibrate(ms); }

  // ================= RUN FLOW =================
  _newRun(trial) {
    return {
      trial, score: 0, denarii: 0, kills: 0, decaps: 0, parries: 0, maxCombo: 0, boons: {}, mods: null, decree: null, wish: null,
      trialHits: 0, revived: false, start: this.time, usedSecondWind: false, laurelT: 0, startTrial: trial,
    };
  }

  startRun(trial = 1, fromAttract = false) {
    this.started = true;
    this.attract.classList.add('off');
    this.hud.show(true);
    this.menu.hide();
    if (!fromAttract) this._clearArena();
    this.run = this._newRun(trial);
    this.recomputeMods();
    this.player.reset(new V3(0, 0, fromAttract ? 4.5 : 2));
    this.player.setWeapon(this.profile.data.equipped);
    this.player.hp = this.player.maxHp;
    this.crowd.reset();
    this.combo = 0;
    this.desat = 0;
    this.slow.t = 0;
    this.hud.setBoons({});
    this.hud.bossBar(null);
    if (trial > 1) {
      const b = startBonus(trial);
      this.run.denarii += b;
      this.profile.data.denarii += b;
      this.atmos.setPhase(phaseForTrial(trial), 0);
      this.hud.feed('PRAEMIUM', `+${fmt(b)} denarii for starting at Trial ${roman(trial)}`, 'gold');
    } else if (!fromAttract) this.atmos.setPhase(0, 0);
    this.stats.runs++;
    this.playing = true;
    this.paused = false;
    this.runStartT = this.time;
    this.director.start(trial);
    if (fromAttract && this.attractEnemy && this.attractEnemy.alive) {
      // the recruit who taunted you is your first foe
      this.director.queue.shift();
      this.attractEnemy.setState('engage');
      this.attractEnemy.cool = 1.2;
      this.director.spawned = 1;
      this.hud.setEnemies(this.director.remaining());
    }
    this.attractEnemy = null;
    this.sdk.gameplayStart();
    this.hintCD = 1.2;
    this.audio.setPaused(false);
    this.profile.save(true);
  }

  _clearArena() {
    for (const e of this.enemies) {
      this.scene.remove(e.h ? e.h.group : e.group);
      if (e.group) this.scene.remove(e.group);
      if (e.wR) this.scene.remove(e.wR);
      if (e.wL) this.scene.remove(e.wL);
      if (e.shield) this.scene.remove(e.shield);
    }
    this.enemies.length = 0;
    for (const c of this.corpses) this._removeCorpse(c);
    this.corpses.length = 0;
    this.pickups.clear();
    this.hazards.clear();
    this.offerings.clear();
    this.decals.clear();
    this.particles.clear();
    this.crowd.clearVote();
    this.hud.vote(null);
    this.hud.setNet(false);
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this.sdk.gameplayStop();
    this.audio.setPaused(true);
    this.input.unlock();
    this.menu.show('pause');
  }

  resume() {
    this.menu.hide();
    this.paused = false;
    this.audio.setPaused(false);
    this.input.lock();
    if (this.input.locked || this.noLock) this.sdk.gameplayStart();
    else this.clickOv.classList.add('on');
    this.player.resetBlade();
  }

  async restart(trial = 1) {
    this.input.lock();
    this.menu.hide();
    if (this.sdk.available && this.sdk.canMidgame() && this.time - (this.run ? this.run.start : 0) > 45) {
      this.audio.setPaused(true);
      await this.sdk.requestAd('midgame');
      this.audio.setPaused(false);
    }
    this.startRun(trial);
    if (!this.input.locked && !this.noLock) this.clickOv.classList.add('on');
  }

  abandon() {
    this.paused = false;
    this.player.dead = true;
    this.finishRun(null);
  }

  async rewarded() {
    const r = await this.sdk.requestAd('rewarded');
    return r.ok;
  }

  revive() {
    const g = this;
    this.run.revived = true;
    this.menu.hide();
    this.playing = true;
    this.paused = false;
    this.dying = false;
    this.desat = 0;
    this.player.revive();
    this.player.setWeapon(this.profile.data.equipped);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.state === 'celebrate') e.setState('engage');
      const d = _a.subVectors(e.pos, this.player.pos).setY(0);
      if (d.length() < 5) e.knockback(d.normalize(), 7);
    }
    this.particles.dustRing(this.player.pos, 4, 50);
    this.particles.gold(this.player.eye, 40);
    this.audio.cheer(1.5);
    this.audio.boon();
    this.hud.feed('RESURGO', 'You rise from the sand!', 'divine');
    this.crowd.add(20, null);
    this.clickOv.classList.add('on');
    this.input.lock();
    if (this.noLock) { this._hideClickOv(); this.sdk.gameplayStart(); }
  }

  finishRun(killer) {
    const run = this.run, p = this.profile.data, s = p.stats;
    this.playing = false;
    this.dying = false;
    this.sdk.gameplayStop();
    this.input.unlock();
    const fame = Math.round(run.score / 8);
    const oldRank = rankOf(p.fame);
    p.fame += fame;
    const newRank = rankOf(p.fame);
    const newBest = run.trial > s.bestTrial;
    s.bestTrial = Math.max(s.bestTrial, run.trial);
    s.bestScore = Math.max(s.bestScore, run.score);
    s.deaths++;
    this.checkFeats();
    this.profile.save(true);
    if (newBest && run.trial > 3) this.sdk.happytime();
    this.audio.setIntensity(0);
    this.menu.show('death', {
      trial: run.trial, kills: run.kills, decaps: run.decaps, parries: run.parries, combo: run.maxCombo, score: run.score,
      denarii: run.denarii, fame, rankUp: newRank > oldRank ? newRank : 0, killer: killer ? (killer.name || killer.arch.name) : null,
      newBest: newBest && run.trial >= 3, canRevive: !run.revived && run.trial >= 1, revived: run.revived, doubled: false,
    });
  }

  // ================= MODS / PROGRESS =================
  recomputeMods(keep = true) {
    const run = this.run;
    if (!run) return;
    const P = this.player;
    const m = computeMods(run.boons, this.profile.data.upgrades);
    if (run.decree === 'impetus') m.kick *= 2;
    if (run.laurelT > 0) m.dmgMul *= 1.5;
    run.mods = m;
    if (P) {
      const oldMax = P.maxHp;
      P.maxHp = 100 + m.maxHpAdd;
      P.maxSt = 100 * m.stMul;
      if (keep && oldMax > 0 && P.maxHp > oldMax) P.hp += P.maxHp - oldMax;
      P.hp = Math.min(P.hp, P.maxHp);
      P.st = Math.min(P.st, P.maxSt);
      if (!P.unarmed) P.blade.len = P.W.len * m.reach;
    }
  }

  grantBoon(b) {
    const run = this.run;
    run.boons[b.id] = (run.boons[b.id] || 0) + 1;
    this.recomputeMods();
    if (b.instant === 'heal') { this.player.hp = this.player.maxHp; this.particles.heal(this.player.eye, 30); }
    const lvl = run.boons[b.id];
    this.hud.toast(`${b.god} BLESSES YOU`, `${b.name}${lvl > 1 ? ' ' + roman(lvl) : ''} — ${b.desc}`, sigilDataURL(sigilFor(b.id), 48, RARITY[b.r].color));
    this.hud.setBoons(run.boons);
    this.crowd.add(5, null);
    this.audio.cheer(0.5);
  }

  checkFeats() {
    const p = this.profile.data;
    for (const f of FEATS) {
      if (p.feats[f.id]) continue;
      if (f.test(p.stats)) {
        p.feats[f.id] = true;
        p.denarii += f.reward;
        p.stats.totalDenarii += f.reward;
        this.hud.toast(`FEAT · ${f.name}`, `${f.desc} — +${fmt(f.reward)} denarii`);
        this.audio.ui('buy');
        this.profile.save(true);
      }
    }
  }

  tutorial(name) {
    const t = this.profile.data.tutorial;
    if (t[name]) return;
    t[name] = true;
    this.hintCD = 1.4;
    this.hud.hint('', 0.01);
    this.profile.save();
  }

  _tutorialTick(dt) {
    if (!this.playing || this.paused || this.trial > 3) return;
    const t = this.profile.data.tutorial;
    this.hintCD -= dt;
    if (this.hintCD > 0) return;
    const next = HINT_ORDER.find((k) => !t[k]);
    if (!next) return;
    this.hud.hint((this.touch && this.touch.active ? TOUCH_HINTS : HINTS)[next], 6);
    this.hintCD = 7;
  }

  applySettings() {
    const s = this.settings;
    this.renderer.setPixel(s.pixel);
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.particles.setViewport(this.renderer.lowH, s.fov);
    this.particles.gore = s.gore;
    this.decals.enabled = s.gore > 0;
    this.audio.setVolumes(s.vol, s.music, s.sfx);
    this.renderer.uniforms.uTaps.value = s.quality > 0 ? 12 : 6;
    this.renderer.minScale = this.mobile ? 0.5 : 0.6;
    const sh = s.quality > 0;
    if (this.renderer.r.shadowMap.enabled !== sh) {
      this.renderer.r.shadowMap.enabled = sh;
      this.scene.traverse((o) => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); } });
    }
  }

  // ================= EVENTS =================
  hitstop(t) { this.hitstopT = Math.max(this.hitstopT, t); }
  slowmo(scale, dur) { if (scale <= this.slow.scale || this.slow.t <= 0) { this.slow.scale = scale; this.slow.t = dur; } }
  flash(v, color = 0xffffff) { this.flashV = Math.max(this.flashV, v); this.renderer.uniforms.uFlashColor.value.set(color); }
  letterbox(t) { this.letterboxT = Math.max(this.letterboxT, t); }
  addScore(v) { if (this.run) this.run.score += v * this.crowd.mult; }

  aimPoint(maxD = 30) {
    const P = this.player;
    let best = null, bd = maxD;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _a.subVectors(e.chest, P.eye);
      const along = _a.dot(P.F);
      if (along < 0.5 || along > bd) continue;
      const perp = _a.addScaledVector(P.F, -along).length();
      if (perp < 0.7) { bd = along; best = e.chest.clone(); }
    }
    if (best) return best;
    if (P.F.y < -0.02) {
      const t = -P.eye.y / P.F.y;
      if (t < maxD) return P.eye.clone().addScaledVector(P.F, t);
    }
    return P.eye.clone().addScaledVector(P.F, maxD);
  }

  interact() {
    if (this.offerings.interact()) return;
    const P = this.player;
    const fwd = _a.set(P.F.x, 0, P.F.z).normalize();
    for (const e of this.enemies) {
      if (!e.alive || e.state !== 'beg') continue;
      const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      if (d < 3) {
        this.crowd.resolveVote(e, 'spared');
        this.hud.feed('MISSIO', 'You show mercy', 'green');
        return;
      }
    }
    const it = this.pickups.nearestWeapon(P.pos, fwd);
    if (it) {
      if (!P.unarmed) {
        const drop = this.pickups.dropWeapon(P.weaponId, P.blade.hilt.clone(), fwd.clone().multiplyScalar(1.5).setY(1.5));
        drop.age = 0;
      }
      P.setWeapon(it.weaponId);
      this.recomputeMods();
      this.pickups.take(it);
      this.audio.pickup();
      this.tutorial('pick');
      this.hud.feed('ARMA', `You take up the ${WEAPONS[it.weaponId].name}`, 'gold');
    }
  }

  collect(it) {
    const run = this.run, p = this.profile.data, P = this.player;
    if (it.type === 'coin' || it.type === 'pouch') {
      const v = Math.max(1, Math.round(it.value || 1));
      run.denarii += v;
      p.denarii += v;
      p.stats.totalDenarii += v;
      this.audio.coin(it.pos);
      if (it.type === 'pouch') { this.hud.feed('MUNUS', 'A gift of coin from the crowd', 'gold', `+${v}`); this.particles.gold(it.pos, 14); }
      this.profile.save();
    } else if (it.type === 'bread') { P.heal(20); this.audio.heal(); this.particles.heal(P.eye, 14); this.hud.feed('PANIS', '+20 vitality', 'green'); }
    else if (it.type === 'wine') { P.heal(38); P.st = P.maxSt; this.audio.heal(); this.particles.heal(P.eye, 22); this.hud.feed('VINUM', '+38 vitality, stamina restored', 'green'); }
    else if (it.type === 'laurel') { run.laurelT = 15; this.recomputeMods(); this.audio.boon(); this.particles.gold(P.eye, 30); this.hud.feed('LAUREA', 'Crowned! +50% damage for 15s', 'divine'); }
  }

  addCorpse(rd, owner) {
    this.corpses.push({ rd, owner, severed: new Set() });
    const lim = 14;
    let n = this.corpses.filter((c) => c.rd.sink === 0).length;
    for (const c of this.corpses) { if (n <= lim) break; if (c.rd.sink === 0) { c.rd.sink = 0.0001; n--; } }
  }

  _removeCorpse(c) {
    if (c.owner) {
      if (c.owner.h && c.owner.h.group) this.scene.remove(c.owner.h.group);
      if (c.owner.group) this.scene.remove(c.owner.group);
    } else for (const p of c.rd.parts) if (p.g.parent) p.g.parent.remove(p.g);
  }

  severCorpse(c, i) {
    const rd = c.rd;
    const part = rd.parts.find((p) => (p.b === i || p.a === i) && p.name && p.name !== 'torso' && !c.severed.has(p.name) && CUT_JOINT[p.name] !== undefined);
    if (!part) return;
    if (rd.pts[CUT_JOINT[part.name]] === undefined) return;
    c.severed.add(part.name);
    rd.sever(CUT_JOINT[part.name], SUBTREE[part.name]);
    rd.emitters.push({ i: CUT_JOINT[part.name], t: 0.8 });
    this.particles.blood(rd.pts[CUT_JOINT[part.name]].p, new V3(0, 1, 0), 2, 3);
    this.audio.bone(rd.pts[i].p, 1.2);
    this.stats.dismembers++;
    this.crowd.add(2, null);
  }

  onEnemyLeft(e) {
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
  }

  onSever(e, info) {
    this.stats.dismembers++;
    this.crowd.add(9, null);
    this.hud.feed('MEMBRUM', 'Limb severed!', 'blood', '+80');
    this.addScore(80);
    this.audio.gasp();
    this.wishEvent('sever');
    this.slowmo(0.4, 0.4);
  }

  onPlayerHit(e, info, r) {
    const run = this.run;
    if (!run) return;
    this.combo++;
    this.comboT = 2.6;
    run.maxCombo = Math.max(run.maxCombo, this.combo);
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    if (run.wish && run.wish.id === 'combo' && !run.wish.done) { run.wish.have = Math.max(run.wish.have, this.combo); this.hud.setWish(run.wish); if (this.combo >= run.wish.need) this.completeWish(); }
    if (info.behind) this.wishEvent('back');
    const dmg = r.dmg || 0;
    this.crowd.add(Math.min(6, dmg * 0.07) * (1 + this.combo * 0.06), null);
    this.addScore(dmg);
    if (this.combo === 5 || this.combo === 10 || this.combo === 15 || this.combo === 25) {
      this.hud.feed(`ICTUS ×${this.combo}`, 'Relentless!', 'gold');
      this.crowd.add(5, null);
      this.audio.cheer(0.4);
    }
  }

  onParry(e, p, perfect) {
    const run = this.run;
    this.vibrate([12, 40, 18]);
    if (e.atk) e.atk.hit = true;
    if (e.stagger) e.stagger(e.boss ? 0.9 : 1.6);
    if (e.poise !== undefined) e.poise = Math.min(e.poise, e.maxPoise * 0.2);
    this.particles.sparks(p, new V3(0, 1, 0), 34, 1.4);
    this.audio.parry();
    this.slowmo(0.3, 0.45);
    this.hitstop(0.09);
    this.flash(0.18, 0xffe7a8);
    this.chroma = Math.max(this.chroma, 0.6);
    this.cam.shake(0.18);
    this.hud.feed(perfect ? 'PARRY' : 'COUNTER', perfect ? 'Perfect parry — strike now!' : 'Blade turned aside!', 'gold', '+150');
    this.crowd.add(9, null);
    this.addScore(150);
    this.stats.parries++;
    run.parries++;
    this.wishEvent('parry');
    this.audio.cheer(0.35);
    if (run.mods.lightning && e.alive) this.hazards.bolt(e.pos.clone(), false, 45);
  }

  onCloseCall(src) {
    if (this.time - (this._lastClose || 0) < 1.5) return;
    this._lastClose = this.time;
    this.hud.feed('PROPE', 'Close call!', 'green', '+50');
    this.crowd.add(4, null);
    this.addScore(50);
    this.slowmo(0.45, 0.25);
  }

  onPlayerHurt(dmg, src) {
    const run = this.run;
    this.vibrate(Math.min(90, 25 + dmg * 2));
    run.trialHits++;
    this.combo = 0;
    this.crowd.add(-2, null);
    this.chroma = Math.max(this.chroma, 0.4 + dmg / 60);
    if (run.wish && run.wish.id === 'nohit' && !run.wish.done && !run.wish.failed) { run.wish.failed = true; this.hud.setWish(run.wish); }
  }

  onPlayerDeath(src) {
    this.dying = true;
    this.dieT = 0;
    this.slowmo(0.25, 1.6);
    this.flash(0.5, 0x8a0d06);
    this.audio.death(null, 0.9);
    this.audio.gasp();
    setTimeout(() => this.audio.cheer(0.8), 600);
    this.crowd.clearVote();
    this.offerings.clear();
    this.hud.setNet(false);
    this.letterbox(3);
    this.sdk.gameplayStop();
  }

  secondWind() {
    this.hud.feed('RESURGO', 'Second wind! You refuse to fall.', 'divine');
    this.particles.gold(this.player.eye, 40);
    this.audio.boon();
    this.slowmo(0.3, 0.8);
    for (const e of this.enemies) { const d = _a.subVectors(e.pos, this.player.pos).setY(0); if (e.alive && d.length() < 4) e.knockback(d.normalize(), 6); }
  }

  onImpale(e) {
    this.stats.spikeKills++;
    this.hud.feed('IMPALED', 'Fed to the spikes!', 'blood', '+400');
    this.crowd.add(16, null);
    this.addScore(400);
    this.audio.cheer(1.3);
    this.world.cheer(1);
    this.wishEvent('spike');
    this.slowmo(0.35, 0.6);
    this.cam.shake(0.3);
  }

  onTrialCleared(n) {
    if (n % 5 === 0) this.stats.bossKills += 0;
    this.profile.save(true);
    this.checkFeats();
  }

  wishEvent(id, n = 1) {
    const w = this.run && this.run.wish;
    if (!w || w.done || w.failed || w.id !== id) return;
    w.have += n;
    this.hud.setWish(w);
    if (w.have >= w.need) this.completeWish();
  }

  completeWish() {
    const run = this.run, w = run.wish;
    if (!w || w.done) return;
    w.done = true;
    const reward = Math.round((60 + this.trial * 25) * run.mods.gold);
    this.pickups.coins(this.player.pos.clone().setY(3), 8, Math.ceil(reward / 8));
    this.hud.feed('VOTUM', `Crowd wish fulfilled: ${w.text}`, 'divine', `+${reward}`);
    this.hud.setWish(w);
    this.crowd.add(15, null);
    this.addScore(300);
    this.audio.cheer(1);
    this.world.cheer(1);
    this.stats.wishes++;
    this.checkFeats();
  }

  onEnemyKilled(e, info, extra) {
    const run = this.run, s = this.stats;
    const now = this.time;
    run.kills++;
    s.kills++;
    this.vibrate(extra.decap ? 45 : 20);
    if (e.isBeast) s.wolves++;
    let favor = 6, score = 100;
    const labels = [];
    if (extra.decap) {
      labels.push(['DECAPITATIO', 'His head rolls!', 'blood']);
      favor += 14; score += 250; s.decaps++; run.decaps++;
      this.wishEvent('decap');
      if (run.mods.decapHeal > 0) { this.player.heal(run.mods.decapHeal); this.player.st = this.player.maxSt; this.particles.heal(this.player.eye, 12); }
      this.slowmo(0.3, 0.75);
      if (e.chest && e.chest.distanceTo(this.player.eye) < 2.4 && this.gore >= 2) this.hud.splat('blood');
      this.audio.gasp();
      setTimeout(() => this.audio.cheer(1.2), 250);
    }
    if (extra.severed) { labels.push(['MEMBRUM', 'Torn limb from limb', 'blood']); favor += 6; score += 80; s.dismembers++; this.wishEvent('sever'); }
    if (info.source === 'execute' || extra.wasBeg) {
      labels.push(['IUGULATIO', 'Executed', 'blood']); favor += 4; score += 100;
      if (this.crowd.vote && this.crowd.vote.enemy === e) this.crowd.resolveVote(e, 'killed');
    }
    if (info.source === 'throw') { labels.push(['TELUM', 'Killed by a thrown weapon', 'gold']); favor += 10; score += 200; s.throwKills++; this.wishEvent('throw'); }
    if (info.source === 'fire') { labels.push(['CREMATUS', 'Burned alive', 'blood']); favor += 6; score += 120; s.fireKills++; }
    if (info.source === 'lightning') { labels.push(['FULMEN', 'Struck down by Jupiter', 'divine']); favor += 8; score += 150; }
    if (info.source === 'wall') { labels.push(['MURUS', 'Smashed against the wall', 'gold']); favor += 8; score += 150; }
    if (e.kicked && performance.now() - e.kicked < 1600 && info.source !== 'spike' && info.source !== 'kick') { labels.push(['VOLATUS', 'Cut down mid-flight', 'gold']); favor += 6; score += 120; }
    if (info.behind) { labels.push(['PERFIDIA', 'Struck from behind', 'ash']); favor += 3; score += 50; }
    if (extra.dmg > e.maxHp * 1.6) { labels.push(['NIMIUM', 'Overkill', 'gold']); favor += 3; score += 60; }
    if (now - this.lastKill < 3) {
      this.killStreak++;
      const n = this.killStreak + 1;
      labels.push([n === 2 ? 'DUPLEX' : n === 3 ? 'TRIPLEX' : 'MULTIPLEX', `${n} foes in quick succession`, 'divine']);
      favor += 8 * n; score += 150 * n;
      this.wishEvent('multi');
    } else this.killStreak = 0;
    this.lastKill = now;
    if (e.boss) {
      labels.unshift(['CAMPIO VICTUS', `${e.name} has fallen!`, 'divine']);
      favor += 40; score += 2500; s.bossKills++;
      this.sdk.happytime();
      this.slowmo(0.2, 2.2);
      this.letterbox(2.5);
      this.emperor.gesture('raise');
    }
    if (!labels.length && info.source !== 'spike') labels.push(['OCCISUS', `${e.arch.name} slain`, 'gold']);
    // coin payout
    const cr = e.arch.coins || [5, 10];
    const coins = rand(cr[0], cr[1]) * run.mods.gold * this.crowd.mult * (e.gold ? 3 : 1) * (1 + this.trial * 0.04);
    const n = clamp(Math.round(coins / 4), 2, 30);
    this.pickups.coins(e.chest ? e.chest.clone() : e.pos.clone().setY(1), n, coins / n);
    this.crowd.add(favor, null);
    this.addScore(score);
    for (const l of labels.slice(0, 3)) this.hud.feed(l[0], l[1], l[2], labels.indexOf(l) === 0 ? `+${Math.round(score * this.crowd.mult)}` : '');
    this.audio.cheer(Math.min(1.5, favor / 18));
    this.world.cheer(Math.min(1.2, favor / 20));
    if (e === this.hud.boss) this.hud.bossBar(null);
    // last foe of the trial: cinematic slow motion
    if (this.director.state === 'fight' && this.director.remaining() === 0) {
      this.slowmo(0.22, 1.4);
      this.letterbox(1.6);
      this.cam.fovKick(-6);
    }
    this.checkFeats();
    this.profile.save();
  }

  // ================= LOOP =================
  _frame(t) {
    requestAnimationFrame((tt) => this._frame(tt));
    let realDt = (t - this._last) / 1000;
    this._last = t;
    if (!(realDt > 0)) realDt = 1 / 60;
    realDt = Math.min(realDt, 1 / 20);
    if (this.simSteps) {
      // test mode: run several fixed simulation steps per rendered frame
      for (let i = 0; i < this.simSteps; i++) {
        this.skipRender = i < this.simSteps - 1;
        try { this._update(1 / 30); } catch (e) { console.error(e); }
        this.input.endFrame();
      }
      return;
    }
    try { this._update(realDt); } catch (e) { console.error(e); }
    this.input.endFrame();
  }

  _update(realDt) {
    const P = this.player;
    this.portrait = !!(this.touch && this.touch.active && window.innerHeight > window.innerWidth * 1.05);
    const frozen = this.paused || this.adPause || (this.playing && this.portrait && !P.dead && !this.dying) || (this.playing && !this.input.locked && !this.noLock && !P.dead && !this.dying);
    this.inputActive = this.playing && !frozen && !P.dead;
    this.input.gameActive = this.playing && !this.paused && !this.menu.open;
    if (this.playing && !this.paused && !this.input.locked && !this.noLock && !P.dead && !this.dying && !this.menu.open && performance.now() - this.input.lockReqT > 700) this.clickOv.classList.add('on');
    // time scale
    let ts = 1;
    if (this.slow.t > 0) { this.slow.t -= realDt; ts = this.slow.scale + (1 - this.slow.scale) * clamp(1 - this.slow.t / 0.25, 0, 1) * (this.slow.t < 0.25 ? 1 : 0); }
    if (this.run && this.run.mods && this.run.mods.slowmoLow && P.hp < P.maxHp * 0.3 && this.playing) ts = Math.min(ts, 0.7);
    if (this.hitstopT > 0) { this.hitstopT -= realDt; ts = 0.04; }
    if (frozen) ts = 0;
    this.timeScale = ts;
    const dt = realDt * ts;
    this.lastDt = dt;
    this.time += dt;
    // simulation
    if (!frozen) {
      if (this.bot) this.bot.drive(this.input, dt);
      if (this.playing || this.dying) P.update(dt, realDt, this.input);
      else this._attractCam(realDt);
      for (const e of this.enemies) e.update(dt);
      for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
      this._separate();
      if (this.playing) this.combat.update(dt);
      this._updateCorpses(dt);
      this.pickups.update(dt);
      this.hazards.update(dt);
      this.offerings.update(dt);
      if (this.playing) this.director.update(dt);
      this.crowd.update(dt);
      this.emperor.update(dt);
      if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
      if (this.run && this.run.laurelT > 0) { this.run.laurelT -= dt; if (this.run.laurelT <= 0) this.recomputeMods(); }
      this._prompt();
      this._tutorialTick(realDt);
      if (this.dying) {
        this.dieT += realDt;
        this.desat = Math.min(0.75, this.dieT * 0.4);
        if (this.dieT > 2.8) this.finishRun(P.killer);
      }
      if (this.run && this.playing && !P.dead) this.stats.playTime += realDt;
    }
    this.atmos.override = lerp(this.atmos.override, this.run && this.run.decree === 'tenebrae' && this.playing ? 1 : 0, Math.min(1, realDt * 0.8));
    this.atmos.update(frozen ? 0 : dt);
    this.world.update(frozen ? 0 : dt, this.camera, this.atmos, this.crowd);
    this.particles.update(frozen ? 0 : dt);
    this._updateCamera(realDt);
    this.audio.setListener(this.camera.position, P.R || _a.set(1, 0, 0));
    this.hud.update(dt, frozen ? 0 : realDt);
    if (this.touch) this.touch.update();
    this._post(realDt);
    if (this.skipRender) return;
    this.renderer.render(this.scene, this.camera, this.time);
    if (!frozen && !this.capture) this.renderer.trackPerf(realDt);
  }

  _attractCam(dt) {
    const P = this.player;
    this.attT = (this.attT || 0) + dt;
    P.yaw = Math.sin(this.attT * 0.15) * 0.35;
    P.pitch = 0.05 + Math.sin(this.attT * 0.21) * 0.06;
    P.update(dt, dt, { mouse: [false, false, false], mHit: [false, false, false], mUp: [false, false, false], dx: 0, dy: 0, hit: () => false, down: () => false });
  }

  _separate() {
    const E = this.enemies, P = this.player;
    for (let i = 0; i < E.length; i++) {
      const a = E[i];
      if (!a.alive) continue;
      const ra = a.isBeast ? 0.4 : 0.42 * (a.s || 1);
      for (let j = i + 1; j < E.length; j++) {
        const b = E[j];
        if (!b.alive) continue;
        const rb = b.isBeast ? 0.4 : 0.42 * (b.s || 1);
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz), md = ra + rb;
        if (d < md && d > 1e-4) {
          const push = (md - d) * 0.5;
          a.pos.x -= (dx / d) * push; a.pos.z -= (dz / d) * push;
          b.pos.x += (dx / d) * push; b.pos.z += (dz / d) * push;
        }
      }
      if (P.dead) continue;
      const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z;
      const d = Math.hypot(dx, dz), md = ra + 0.36;
      if (d < md && d > 1e-4) {
        const push = md - d;
        a.pos.x += (dx / d) * push * 0.7; a.pos.z += (dz / d) * push * 0.7;
        P.pos.x -= (dx / d) * push * 0.3; P.pos.z -= (dz / d) * push * 0.3;
      }
    }
  }

  _updateCorpses(dt) {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i], rd = c.rd;
      rd.step(dt);
      if (rd.unpinAt && rd.age > rd.unpinAt) { for (const p of rd.pts) p.pin = false; rd.unpinAt = 0; rd.wake(); }
      for (const em of rd.emitters) {
        const pt = rd.pts[em.i];
        if (!pt) continue;
        const pulse = em.pulse ? (Math.sin(rd.age * 14) > 0.2 ? 1 : 0.2) : 1;
        if (Math.random() < dt * 40 * pulse) {
          const dir = _a.set(rand(-0.4, 0.4), 1, rand(-0.4, 0.4)).normalize();
          this.particles.bloodSpurt(pt.p, dir, 0.6 + pulse * 0.6);
        }
      }
      if (rd.age > 45 && rd.sink === 0) rd.sink = 0.0001;
      if (rd.sink > 0) rd.sink += dt * 0.22;
      rd.render();
      if (rd.sink > 0.7) { this._removeCorpse(c); this.corpses.splice(i, 1); }
    }
  }

  _prompt() {
    const P = this.player;
    if (!this.playing || P.dead) { this.hud.prompt(null); return; }
    for (const e of this.enemies) {
      if (e.alive && e.state === 'beg' && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 3) { this.hud.prompt('<b>E</b> show mercy &nbsp;·&nbsp; strike to execute'); return; }
    }
    if (this.offerings.active && this.offerings.aimed) { this.hud.prompt(null); return; }
    const it = this.pickups.nearestWeapon(P.pos, _a.set(P.F.x, 0, P.F.z).normalize());
    if (it) { this.hud.prompt(`<b>E</b> take the ${WEAPONS[it.weaponId].name}`); return; }
    if (P.unarmed) { this.hud.prompt('Unarmed! <b>LMB</b> to punch · find a weapon'); return; }
    this.hud.prompt(null);
  }

  _updateCamera(realDt) {
    const P = this.player, C = this.cam || { trauma: 0, kp: 0, ky: 0, kvp: 0, kvy: 0, fovAdd: 0 };
    const cam = this.camera;
    // kick spring
    C.kvp += (-C.kp * 220 - C.kvp * 18) * realDt;
    C.kvy += (-C.ky * 220 - C.kvy * 18) * realDt;
    C.kp += C.kvp * realDt;
    C.ky += C.kvy * realDt;
    C.trauma = Math.max(0, C.trauma - realDt * 1.6);
    const sh = C.trauma * C.trauma;
    const t = performance.now() / 1000;
    const nx = (Math.sin(t * 47) + Math.sin(t * 31.3)) * 0.5, ny = (Math.sin(t * 53) + Math.sin(t * 27.1)) * 0.5, nr = Math.sin(t * 39);
    cam.position.copy(P.eye);
    cam.position.x += nx * sh * 0.06;
    cam.position.y += ny * sh * 0.06;
    _e.set(P.pitch + C.kp + ny * sh * 0.05, P.yaw + C.ky + nx * sh * 0.05, P.roll + nr * sh * 0.04, 'YXZ');
    cam.quaternion.setFromEuler(_e);
    C.fovAdd += (0 - C.fovAdd) * Math.min(1, realDt * 4);
    const fov = this.settings.fov + (P.sprinting ? 6 : 0) + C.fovAdd - (this.slow.t > 0 && this.slow.scale < 0.5 ? 5 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, realDt * 8);
      cam.updateProjectionMatrix();
    }
  }

  _post(realDt) {
    const u = this.renderer.uniforms, P = this.player;
    this.flashV = Math.max(0, this.flashV - realDt * 2.2);
    u.uFlash.value = this.flashV;
    this.chroma = Math.max(0, this.chroma - realDt * 1.4);
    u.uChroma.value = this.chroma + (this.slow.t > 0 && this.slow.scale < 0.5 ? 0.35 : 0);
    u.uLowHP.value = this.playing || this.dying ? clamp(1 - P.hp / (P.maxHp * 0.35), 0, 1) : 0;
    this.letterboxT -= realDt;
    this.lbV += ((this.letterboxT > 0 ? 1 : 0) - this.lbV) * Math.min(1, realDt * 4);
    u.uLetterbox.value = this.lbV;
    this.goldV += ((this.crowd.tier >= 4 ? 1 : 0) - this.goldV) * Math.min(1, realDt * 2);
    u.uGold.value = this.goldV;
    u.uDesat.value = this.desat;
    u.uBlur.value = P.dodgeT >= 0 ? 0.6 : 0;
    const levels = [20, 26, 34, 48, 64][this.settings.pixel] || 28;
    u.uLevels.value = levels;
  }
}
