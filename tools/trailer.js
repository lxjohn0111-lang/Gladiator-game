// Scripted trailer choreography. Injected into the game page opened with ?capture&nolock.
// The recorder calls window.__trailer.frame(f) for f = 0..TOTAL-1, then screenshots each frame.
// Everything on screen is produced by the real game systems; the script only drives the
// player's inputs, places fighters and nudges outcomes when a physical hit doesn't land.
(() => {
  const g = window.__clamor, C = window.__CL, V = C.V3, P = g.player, I = g.input;
  const FPS = 30;
  const log = (...a) => console.log('[trailer]', ...a);
  const faceYaw = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
  const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  const S = {};

  const style = document.createElement('style');
  style.textContent = '.keys,.prompt,.hint,.clickov,.attract,.loading,.adwait{display:none!important}';
  document.head.appendChild(style);
  for (const k of Object.keys(g.profile.data.tutorial)) g.profile.data.tutorial[k] = true;
  g.startRun(8);
  g.director.state = 'idle';
  g.checkFeats = () => {}; // no achievement toasts in the trailer

  function reset(phase) {
    g._clearArena();
    g.atmos.setPhase(phase, 0);
    g.atmos.override = 0;
    for (const f of g.hud.feedItems) f.el.remove();
    g.hud.feedItems.length = 0;
    g.hud.bossBar(null);
    g.hud.$('h-ann').classList.remove('on');
    g.combo = 0; g.slow.t = 0; g.hitstopT = 0; g.letterboxT = 0; g.lbV = 0; g.flashV = 0; g.chroma = 0;
    g.cam.trauma = 0; g.cam.kp = g.cam.ky = g.cam.kvp = g.cam.kvy = 0;
    P.dead = false; P.hp = P.maxHp; P.st = P.maxSt; P.iframes = 0; P.netT = 0; P.kickT = -1; P.kickCD = 0; P.thrustT = -1; P.stun = 0; P.knockV = null;
    I.mouse[0] = I.mouse[2] = false; I.keys.clear();
    g.recomputeMods();
    g.run.mods.decapMul = 60;
    g.run.mods.parryWindow = 2;
    g.lastKill = -10;
    g.time += 10;
    g.hud.$('h-decree').style.display = 'none';
    g.run.decree = null;
  }
  function place(x, z, yaw, pitch) {
    P.pos.set(x, 0, z); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch; P.roll = 0;
    P._updateEye(0); P.resetBlade();
  }
  function spawn(id, x, z, o = {}) {
    const e = new C.Enemy(g, id, Object.assign({ pos: new V(x, 0, z), yaw: Math.atan2(P.pos.x - x, P.pos.z - z), state: 'engage', trial: 8 }, o));
    e.token = false; e.cool = 99; e.baseSpeed = e.speed; e.speed = 0;
    e.arch = Object.assign({}, e.arch, { block: 0, dodge: 0, beg: 0 });
    g.enemies.push(e);
    return e;
  }
  function swing(dx, dy) { I.mouse[0] = true; I.dx += dx; I.dy += dy; }
  function release() { I.mouse[0] = false; I.mUp[0] = true; }
  function forceHit(e, part, vel) {
    if (!e.alive) return;
    const hitPart = e.h.part[part] || e.h.part.torso;
    const point = (part === 'head' ? e.head : e.chest).clone();
    g.combat._bodyHit(e, { type: 'body', part: hitPart, point }, vel, vel.length(), 'cut');
    log('forced hit', e.archId, part);
  }

  const scenes = [
    { start: 0, len: 150, run: sceneDecap },
    { start: 150, len: 120, run: sceneSpikes },
    { start: 270, len: 180, run: sceneChampion },
    { start: 450, len: 90, run: sceneFinale },
  ];
  const TOTAL = 540;

  // ---- A: noon, a recruit loses his head, a duelist is parried and cut down ----
  function sceneDecap(f) {
    if (f === 0) {
      reset(0);
      place(0, 2.2, 0, 0.04);
      P.setWeapon('spatha');
      S.tiro = spawn('tiro', 0.1, 0.85);
      S.velox = spawn('velox', -2.1, -0.4);
      S.murm = spawn('murmillo', 2.3, -0.9);
      S.murm.setState('taunt');
      g.crowd.favor = 74; g.crowd.add(0.1, null);
      for (const fi of g.hud.feedItems) fi.el.remove();
      g.hud.feedItems.length = 0;
    }
    P.yaw = f < 60 ? Math.sin(f / 30) * 0.03 : P.yaw;
    if (f % 48 === 0 && S.murm.alive) S.murm.setState('taunt');
    if (f >= 14 && f < 25) { swing(46, -7); P.pitch += 0.004; }
    if (f >= 25 && f < 33) swing(-155, 2);
    if (f === 33) release();
    if (f === 40 && S.tiro.alive) forceHit(S.tiro, 'head', new V(-15, 0.5, 0));
    // turn to the duelist and let him come
    if (f >= 52 && f < 140 && S.velox.alive) {
      P.yaw = lerpAng(P.yaw, faceYaw(P.pos, S.velox.pos), 0.12);
      P.pitch += (0.02 - P.pitch) * 0.1;
    }
    if (f === 56) { S.velox.speed = S.velox.baseSpeed; S.velox.token = true; S.velox.cool = 0; }
    if (S.velox.alive && S.velox.atk && S.velox.atk.phase === 'strike' && !S.parried) { S.parried = f; I.mouse[2] = true; log('guard at', f); }
    if (S.parried && f === S.parried + 9) I.mouse[2] = false;
    if (S.parried && f === S.parried + 2 && S.velox.state !== 'stagger') { g.onParry(S.velox, S.velox.seg.b.clone(), true); log('forced parry'); }
    if (!S.parried && f === 104) { S.parried = f; g.onParry(S.velox, S.velox.chest.clone(), true); log('forced parry (no strike)'); }
    if (S.parried && f > S.parried + 10 && !S.chop) S.chop = f;
    if (S.chop) {
      const k = f - S.chop;
      if (k >= 0 && k < 6) swing(10, -55);
      if (k >= 6 && k < 12) swing(-6, 165);
      if (k === 12) release();
      if (k === 18 && S.velox.alive) forceHit(S.velox, 'head', new V(0, -14, -2));
    }
  }

  // ---- B: golden hour, a berserker is kicked into the spiked wall ----
  function sceneSpikes(f) {
    if (f === 0) {
      reset(1);
      const a = Math.PI / 4, d = new V(Math.cos(a), 0, Math.sin(a)); // the spike wall facing away from the dusk sun
      const pp = d.clone().multiplyScalar(11.75), ep = d.clone().multiplyScalar(13.25);
      place(pp.x, pp.z, faceYaw(pp, ep), 0.12);
      P.setWeapon('securis');
      S.barb = spawn('barbarus', ep.x, ep.z);
      S.barb.setState('taunt');
      g.crowd.favor = 64; g.crowd.add(0.1, null);
      for (const fi of g.hud.feedItems) fi.el.remove();
      g.hud.feedItems.length = 0;
    }
    if (f < 26 && S.barb.alive && S.barb.state !== 'taunt') S.barb.setState('taunt');
    if (f >= 10 && f < 20) I.keys.add('KeyW'); else I.keys.delete('KeyW');
    if (f === 24) I.hits.add('KeyF');
    if (f === 60 && S.barb.alive) { g.combat.impale(S.barb); log('forced impale'); }
    if (f >= 70 && f < 82) swing(-8, -38);
    if (f > 70) P.pitch += (0.2 - P.pitch) * 0.04;
    if (f === 118) release();
  }

  // ---- C: thunderstorm, the Champion's hammer is parried, then punished ----
  function sceneChampion(f) {
    if (f === 0) {
      reset(3);
      place(0, 2.05, 0, 0.1);
      P.setWeapon('rhomphaia');
      S.champ = spawn('champion', 0, 0.2, { weapon: 'malleus', name: 'Draxus the Butcher', tier: 2 });
      S.champ.maxHp = S.champ.hp = 700;
      S.champ.setState('taunt');
      g.hud.bossBar(S.champ);
      g.crowd.favor = 70; g.crowd.add(0.1, null);
      for (const fi of g.hud.feedItems) fi.el.remove();
      g.hud.feedItems.length = 0;
      S.cParry = 0;
    }
    const e = S.champ;
    if (f === 24) { e.token = true; e._startAttack(1.8, 'slam'); log('slam start'); }
    if (e.atk && e.atk.phase === 'strike' && !S.cParry) { S.cParry = f; I.mouse[2] = true; log('champ guard at', f); }
    if (S.cParry && f === S.cParry + 3 && e.state !== 'stagger') { g.onParry(e, e.seg.b.clone(), true); log('forced champ parry'); }
    if (S.cParry && f === S.cParry + 10) { I.mouse[2] = false; e.cool = 99; e.token = false; }
    if (!S.cParry && f === 70) { S.cParry = f; g.onParry(e, e.chest.clone(), true); }
    const c0 = S.cParry ? S.cParry + 12 : 999;
    const k = f - c0;
    // three-strike combo
    if (k >= 0 && k < 5) swing(52, -6);
    if (k >= 5 && k < 11) swing(-160, 4);
    if (k === 14 && e.alive) forceHit(e, 'torso', new V(-14, 0, 0));
    if (k >= 16 && k < 22) swing(170, -6);
    if (k === 25 && e.alive) forceHit(e, 'torso', new V(14, 0, 0));
    if (k >= 27 && k < 32) swing(-20, -60);
    if (k >= 32 && k < 38) swing(6, 175);
    if (k === 38) release();
    if (k === 41 && e.alive) forceHit(e, 'head', new V(0, -15, -2));
    if (k > 0 && k < 44 && e.alive && e.state !== 'stagger') e.stagger(0.6);
    if (f === 120) g.hazards.bolt(new V(3.2, 0, -1.6), false, 0);
    if (f === 150 && e.alive) e.enrage();
  }

  // ---- D: eclipse, a spear throw ends the trial and the crowd becomes divine ----
  function sceneFinale(f) {
    if (f === 0) {
      reset(4);
      place(0, 1.6, 0, -0.02);
      P.setWeapon('hasta');
      S.ret = spawn('retiarius', 0.35, -2.9);
      S.ret.setState('taunt');
      S.ret.maxHp = S.ret.hp = 60;
      g.crowd.favor = 84; g.crowd.add(0.1, null);
      for (const fi of g.hud.feedItems) fi.el.remove();
      g.hud.feedItems.length = 0;
    }
    if (f < 14) { P.yaw = lerpAng(P.yaw, faceYaw(P.pos, S.ret.pos), 0.3); P.pitch += (Math.atan2(S.ret.chest.y - P.eye.y, 6) - P.pitch) * 0.3; }
    if (f === 14) I.hits.add('KeyG');
    if (f === 32 && S.ret.alive) { S.ret.die({ dmg: 120, part: S.ret.h.part.torso, point: S.ret.chest.clone(), dir: new V(0, 0.1, -1), speed: 20, kind: 'pierce', power: 1.6, source: 'throw' }); log('forced throw kill'); }
    if (f === 40) { g.crowd.add(20, null); g.crowd.favor = 97; g.crowd.add(0.1, null); }
    if (f === 46) {
      g.hud.trialComplete(9, 1480, false);
      g.pickups.coins(P.pos.clone().add(new V(0, 3.5, -1.2)), 24, 60);
      g.particles.petals(new V(P.pos.x, 7, P.pos.z - 2), 70);
      g.audio.cheer(2);
      g.world.cheer(1.5);
    }
    if (f > 44) { P.pitch += (0.38 - P.pitch) * 0.035; P.yaw += 0.0025; }
  }

  window.__trailer = {
    TOTAL, FPS,
    frame(f) {
      for (const s of scenes) if (f >= s.start && f < s.start + s.len) { s.run(f - s.start); break; }
      window.__step(1 / FPS);
      // CSS animations normally run on wall-clock time; lock them to game frames so the
      // recorded UI animates at real speed even though each frame takes ~1 s to render
      for (const a of document.getAnimations()) {
        if (a.__t === undefined) { a.__t = 0; a.pause(); } else a.__t += 1000 / FPS;
        a.currentTime = a.__t;
      }
      return { f, enemies: g.enemies.length, kills: g.run.kills };
    },
  };
  log('ready');
})();
