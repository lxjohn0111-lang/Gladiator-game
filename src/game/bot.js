// Debug autopilot (?bot) used for automated testing: fights like a clumsy gladiator.
export class Bot {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.dir = 1;
    this.flip = 0;
    this.kickCD = 2;
  }

  drive(input, dt) {
    const g = this.game, P = g.player;
    if (!g.playing || P.dead) return;
    this.t += dt;
    input.keys.clear();
    input.mouse[0] = false; input.mouse[2] = false;
    let target = null, td = 1e9;
    for (const e of g.enemies) {
      if (!e.alive || e.state === 'enter') continue;
      const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      if (d < td) { td = d; target = e; }
    }
    let tp = target ? target.chest : null;
    if (!target && g.offerings.active && g.offerings.altars.length) { tp = g.offerings.altars[0].center; td = Math.hypot(tp.x - P.pos.x, tp.z - P.pos.z); }
    if (!tp) return;
    const dx = tp.x - P.pos.x, dz = tp.z - P.pos.z;
    const yaw = Math.atan2(-dx, -dz);
    let d = yaw - P.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    P.yaw += d * Math.min(1, dt * 6);
    P.pitch += (Math.atan2(tp.y - P.eye.y, Math.max(0.5, td)) - P.pitch) * Math.min(1, dt * 4);
    if (td > 1.9) input.keys.add('KeyW');
    else if (td < 1.1) input.keys.add('KeyS');
    if (target && target.winding && td < 3 && Math.random() < 0.5) { input.mouse[2] = true; return; }
    if (td < 2.4) {
      input.mouse[0] = true;
      this.flip -= dt;
      if (this.flip <= 0) { this.flip = 0.22; this.dir *= -1; }
      input.dx += this.dir * 55;
      input.dy += Math.sin(this.t * 7) * 20;
      this.kickCD -= dt;
      if (this.kickCD <= 0 && td < 1.7 && target) { this.kickCD = 2.5; input.hits.add('KeyF'); }
    }
  }
}
