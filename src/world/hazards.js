import * as THREE from 'three';
import { rand, clamp, pick, chance } from '../core/utils.js';
import { GRATES, WALL_R } from './layout.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3();

function netMesh() {
  const pos = [];
  const n = 6, s = 1.3;
  for (let i = 0; i <= n; i++) {
    const t = -s / 2 + (i / n) * s;
    pos.push(-s / 2, 0, t, s / 2, 0, t);
    pos.push(t, 0, -s / 2, t, 0, s / 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c9b48a' }));
}

function arrowMesh() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4).translate(0, 0.0, 0), new THREE.MeshStandardMaterial({ color: '#6a4a2a', flatShading: true }));
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 4).translate(0, 0.45, 0), new THREE.MeshStandardMaterial({ color: '#555', metalness: 0.8, roughness: 0.4, flatShading: true }));
  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.005).translate(0, -0.35, 0), new THREE.MeshStandardMaterial({ color: '#d8d0c0', flatShading: true, side: THREE.DoubleSide }));
  g.add(shaft, head, fl);
  return g;
}

export class Hazards {
  constructor(game) {
    this.game = game;
    this.nets = [];
    this.arrows = [];
    this.markers = [];
    this.bolts = [];
    this.grateState = GRATES.map(() => ({ warn: 0, fire: 0 }));
    this.arrowT = 3;
    this.fireT = 3;
    this.boltT = rand(10, 20);
    this.markerGeo = new THREE.RingGeometry(0.42, 0.55, 24).rotateX(-Math.PI / 2);
    this.markerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.2, 0.05), transparent: true, opacity: 0.8, depthWrite: false });
    // grate glow plates + lights
    this.grateGlow = GRATES.map((gr) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.set(gr.x, 0.012, gr.z);
      game.scene.add(m);
      return m;
    });
    this.fireLight = new THREE.PointLight(0xff6a20, 0, 10, 1.6);
    game.scene.add(this.fireLight);
  }

  clear() {
    for (const n of this.nets) this.game.scene.remove(n.mesh);
    for (const a of this.arrows) this.game.scene.remove(a.mesh);
    for (const m of this.markers) this.game.scene.remove(m.mesh);
    for (const b of this.bolts) this.game.scene.remove(b.mesh);
    this.nets.length = this.arrows.length = this.markers.length = this.bolts.length = 0;
    for (const s of this.grateState) { s.warn = 0; s.fire = 0; }
  }

  grateActive(gr) {
    const i = GRATES.indexOf(gr);
    return i >= 0 && this.grateState[i].fire > 0;
  }

  throwNet(src, from, target) {
    const mesh = netMesh();
    mesh.position.copy(from);
    this.game.scene.add(mesh);
    const T = 0.55;
    const to = _a.copy(target).setY(1.2);
    const vel = new V3((to.x - from.x) / T, (to.y - from.y + 0.5 * 9.8 * T * T) / T, (to.z - from.z) / T);
    this.nets.push({ mesh, pos: from.clone(), vel, age: 0, done: false, spin: rand(4, 8) });
  }

  volley(n = 4) {
    const g = this.game, P = g.player;
    for (let i = 0; i < n; i++) {
      const lead = i === 0 ? _a.copy(P.vel).multiplyScalar(0.9) : _a.set(rand(-3.5, 3.5), 0, rand(-3.5, 3.5));
      const target = P.pos.clone().add(lead).setY(0.02);
      const r = Math.hypot(target.x, target.z);
      if (r > 14.5) target.multiplyScalar(14.5 / r);
      const m = new THREE.Mesh(this.markerGeo, this.markerMat.clone());
      m.position.copy(target);
      g.scene.add(m);
      const delay = 1.15 + i * 0.12;
      this.markers.push({ mesh: m, t: 0, dur: delay, target });
      const from = g.world.randomThrowSeat().add(new V3(0, 3, 0));
      const mesh = arrowMesh();
      mesh.visible = false;
      g.scene.add(mesh);
      this.arrows.push({ mesh, from, target, t: -delay + 0.55, dur: 0.55, stuck: 0, hit: false });
    }
    g.audio.arrow(P.pos.clone().add(new V3(0, 6, 0)));
  }

  bolt(target, dmgPlayer = true, dmg = 30) {
    const g = this.game;
    const pts = [];
    let p = new V3(target.x + rand(-4, 4), 45, target.z + rand(-4, 4));
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const q = p.clone().lerp(target, t);
      if (i > 0 && i < steps) q.add(new V3(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(1.6 * (1 - t)));
      pts.push(q);
    }
    const pos = [];
    for (let i = 0; i < pts.length - 1; i++) pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(6, 7, 10), transparent: true }));
    g.scene.add(mesh);
    this.bolts.push({ mesh, t: 0.22 });
    g.atmos.lightning();
    g.audio.lightning();
    g.particles.lightningSpark(target);
    g.particles.fireBurst(target, 0.8, 18);
    g.decals.add(target.x, target.z, 1.1);
    g.cam.shake(0.3);
    for (const e of g.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.pos.x - target.x, e.pos.z - target.z) < 1.7) {
        e.takeHit({ dmg, part: e.h.part.torso, point: e.chest.clone(), dir: new V3(e.pos.x - target.x, 0.5, e.pos.z - target.z).normalize(), speed: 8, kind: 'blunt', source: 'lightning', knock: 2 });
        if (e.alive) { e.burn = 3; e.stagger(1); }
      }
    }
    const P = g.player;
    if (dmgPlayer && Math.hypot(P.pos.x - target.x, P.pos.z - target.z) < 1.6 && !P.dead) P.hurt(18, new V3(P.pos.x - target.x, 0, P.pos.z - target.z).normalize(), null, 'fire');
  }

  update(dt) {
    const g = this.game, P = g.player, run = g.run;
    // nets
    for (let i = this.nets.length - 1; i >= 0; i--) {
      const n = this.nets[i];
      n.age += dt;
      if (!n.done) {
        n.vel.y -= 9.8 * dt;
        n.pos.addScaledVector(n.vel, dt);
        n.mesh.position.copy(n.pos);
        n.mesh.rotation.y += n.spin * dt;
        n.mesh.rotation.x = Math.sin(n.age * 6) * 0.4;
        if (n.pos.distanceTo(P.eye) < 1.05 || n.pos.distanceTo(_a.copy(P.pos).setY(1.0)) < 0.9) {
          n.done = true;
          if (P.setNet(2.6)) { g.hud.feed('RETE', 'Caught in the net! Swing to cut free', 'ash'); g.crowd.add(-2, null); g.audio.gasp(); }
          g.scene.remove(n.mesh);
          this.nets.splice(i, 1);
          continue;
        }
        if (n.pos.y < 0.05) { n.done = true; n.pos.y = 0.03; n.mesh.position.copy(n.pos); n.mesh.rotation.x = 0; }
      } else if (n.age > 6) { g.scene.remove(n.mesh); this.nets.splice(i, 1); }
    }
    // arrow markers
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i];
      m.t += dt;
      const k = m.t / m.dur;
      m.mesh.scale.setScalar(1.6 - k * 0.8);
      m.mesh.material.opacity = 0.35 + 0.5 * Math.abs(Math.sin(m.t * 12));
      if (k >= 1) { g.scene.remove(m.mesh); this.markers.splice(i, 1); }
    }
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.t += dt;
      if (a.stuck > 0) {
        a.stuck -= dt;
        if (a.stuck <= 0) { g.scene.remove(a.mesh); this.arrows.splice(i, 1); }
        continue;
      }
      if (a.t < 0) continue;
      a.mesh.visible = true;
      const k = Math.min(1, a.t / a.dur);
      const p = _a.copy(a.from).lerp(a.target, k);
      p.y += Math.sin(k * Math.PI) * 4;
      const prev = a.mesh.position.clone();
      a.mesh.position.copy(p);
      const dir = _b.subVectors(p, prev);
      if (dir.lengthSq() > 1e-6) a.mesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.normalize());
      if (k >= 1) {
        a.stuck = 6;
        a.mesh.position.y = 0.3;
        g.audio.thunk(a.target);
        g.particles.dust(a.target, 4, 0.5);
        if (Math.hypot(P.pos.x - a.target.x, P.pos.z - a.target.z) < 0.6 && !P.dead && P.iframes <= 0) {
          P.hurt(14, new V3(0, -1, 0), null, 'pierce');
          g.hud.feed('SAGITTA', 'Struck by an arrow', 'ash');
        }
        for (const e of g.enemies) {
          if (e.alive && Math.hypot(e.pos.x - a.target.x, e.pos.z - a.target.z) < 0.6) {
            e.takeHit({ dmg: 30, part: e.h.part.torso, point: e.chest.clone(), dir: new V3(0, -1, 0), speed: 8, kind: 'pierce', source: 'arrow' });
          }
        }
      }
    }
    // lightning bolts fade
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t -= dt;
      b.mesh.material.opacity = Math.max(0, b.t / 0.22);
      b.mesh.visible = Math.random() > 0.25;
      if (b.t <= 0) { g.scene.remove(b.mesh); this.bolts.splice(i, 1); }
    }
    if (!run || !g.playing) return;
    const fighting = g.director.state === 'fight';
    // decree: arrow rain
    if (run.decree === 'pluvia' && fighting) {
      this.arrowT -= dt;
      if (this.arrowT <= 0) { this.arrowT = rand(2.6, 4.2); this.volley(Math.floor(rand(3, 6))); }
    }
    // decree: fire grates
    let lightI = 0, lightPos = null;
    for (let i = 0; i < GRATES.length; i++) {
      const s = this.grateState[i], gr = GRATES[i];
      if (s.warn > 0) {
        s.warn -= dt;
        if (Math.random() < dt * 12) g.particles.smoke(new V3(gr.x + rand(-0.8, 0.8), 0, gr.z + rand(-0.8, 0.8)), 0.8);
        if (s.warn <= 0) { s.fire = 2.2; g.audio.fire(new V3(gr.x, 0.5, gr.z), 1.4); g.cam.shake(0.1); }
      }
      if (s.fire > 0) {
        s.fire -= dt;
        for (let k = 0; k < 6; k++) g.particles.fire(new V3(gr.x + rand(-0.9, 0.9), 0.05, gr.z + rand(-0.9, 0.9)), 2.2, 1);
        if (Math.random() < dt * 20) g.particles.ember(new V3(gr.x, 0.3, gr.z), 2);
        lightPos = gr; lightI = Math.max(lightI, 1);
        if (Math.hypot(P.pos.x - gr.x, P.pos.z - gr.z) < gr.r + 0.2 && !P.dead) {
          P.fireCD = (P.fireCD || 0) - dt;
          if (P.fireCD <= 0) { P.fireCD = 0.35; P.hurt(8, new V3(0, 1, 0), null, 'fire'); }
        }
        for (const e of g.enemies) if (e.alive && Math.hypot(e.pos.x - gr.x, e.pos.z - gr.z) < gr.r + 0.2) { if (!e.burn || e.burn < 1) g.hud.feed('IGNIS', 'Set ablaze', 'gold'); e.burn = 4; }
      }
      const glow = this.grateGlow[i].material.color;
      const w = s.warn > 0 ? 0.4 + 0.4 * Math.sin(g.time * 18) : 0;
      const f = s.fire > 0 ? 2.5 : 0;
      glow.setRGB((w + f) * 1.0, (w + f) * 0.35, (w + f) * 0.05);
    }
    this.fireLight.intensity = lightI * 30;
    if (lightPos) this.fireLight.position.set(lightPos.x, 1.2, lightPos.z);
    if (run.decree === 'ignis' && fighting) {
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = rand(3.2, 5);
        const n = chance(0.4) ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const i = Math.floor(Math.random() * GRATES.length);
          if (this.grateState[i].fire <= 0 && this.grateState[i].warn <= 0) { this.grateState[i].warn = 1.3; g.audio.rumble(1.2, 0.3); }
        }
      }
    }
    // storm phase: Jupiter throws bolts around the arena
    if (g.atmos.cur.lightning > 0.5 && fighting) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = rand(9, 18);
        const a = rand(0, Math.PI * 2), r = rand(3, 13);
        const t = new V3(Math.cos(a) * r, 0, Math.sin(a) * r);
        if (t.distanceTo(P.pos) > 3) this.bolt(t, true, 35);
      }
    }
  }
}
