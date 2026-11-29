import * as THREE from 'three';
import { WEAPONS, buildWeapon } from '../actors/weapons.js';
import { rand, clamp, chance, pick, segSeg } from '../core/utils.js';
import { WALL_R, ARENA_R } from './layout.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const res = { s: 0, t: 0 };
const c1 = new V3(), c2 = new V3();

const GOLD = new THREE.MeshStandardMaterial({ color: '#e0b04a', metalness: 0.95, roughness: 0.25, emissive: new THREE.Color('#3a2400'), flatShading: true });
const BREAD = new THREE.MeshStandardMaterial({ color: '#c88a42', roughness: 0.9, flatShading: true });
const AMPHORA = new THREE.MeshStandardMaterial({ color: '#a8502a', roughness: 0.8, flatShading: true });
const TOMATO = new THREE.MeshStandardMaterial({ color: '#c42a12', roughness: 0.6, flatShading: true });
const LAUREL = new THREE.MeshStandardMaterial({ color: '#4a8a2a', roughness: 0.7, flatShading: true, emissive: new THREE.Color('#0a2a00') });
const COIN_GEO = new THREE.CylinderGeometry(0.06, 0.06, 0.015, 8);
const POUCH_GEO = new THREE.IcosahedronGeometry(0.12, 0);

function makeMesh(type) {
  const g = new THREE.Group();
  if (type === 'coin') g.add(new THREE.Mesh(COIN_GEO, GOLD));
  else if (type === 'pouch') { g.add(new THREE.Mesh(POUCH_GEO, new THREE.MeshStandardMaterial({ color: '#6a4a2a', flatShading: true }))); const c = new THREE.Mesh(COIN_GEO, GOLD); c.position.y = 0.1; g.add(c); }
  else if (type === 'bread') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.09, 8), BREAD); g.add(m); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.3), BREAD); s.position.y = 0.05; s.rotation.y = (i * Math.PI) / 4; g.add(s); } }
  else if (type === 'wine') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.15, 0.36, 8).translate(0, 0.18, 0), AMPHORA); g.add(b); const n = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 6).translate(0, 0.42, 0), AMPHORA); g.add(n); }
  else if (type === 'tomato') g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), TOMATO));
  else if (type === 'laurel') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 4, 10), LAUREL); t.rotation.x = Math.PI / 2; g.add(t); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return g;
}

export class Pickups {
  constructor(game) {
    this.game = game;
    this.items = [];
    this.lowGrav = false;
  }

  clear() {
    for (const it of this.items) this.game.scene.remove(it.mesh);
    this.items.length = 0;
  }

  _add(it) {
    it.ang = it.ang || new V3(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    it.life = it.life || 0;
    it.ground = false;
    it.age = 0;
    this.game.scene.add(it.mesh);
    it.mesh.position.copy(it.pos);
    this.items.push(it);
    return it;
  }

  coins(pos, n, valueEach) {
    for (let i = 0; i < n; i++) {
      this._add({ type: 'coin', mesh: makeMesh('coin'), pos: pos.clone().add(_a.set(rand(-0.1, 0.1), 0.2, rand(-0.1, 0.1))), vel: new V3(rand(-2.5, 2.5), rand(2.5, 5), rand(-2.5, 2.5)), value: valueEach, life: 30 });
    }
  }

  dropWeapon(id, pos, vel) {
    const mesh = buildWeapon(id);
    mesh.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return this._add({ type: 'weapon', weaponId: id, mesh, pos: pos.clone(), vel: vel.clone(), life: 60, ang: new V3(rand(-8, 8), rand(-2, 2), rand(-8, 8)) });
  }

  debris(mesh, pos, vel, spin = 1) {
    if (!mesh) return;
    if (mesh.parent) mesh.parent.remove(mesh);
    const it = this._add({ type: 'debris', mesh, pos: pos.clone(), vel: vel.clone(), life: 25, ang: new V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)).multiplyScalar(spin) });
    mesh.quaternion.copy(mesh.quaternion);
    return it;
  }

  /** thrown by the crowd on a parabola from the stands towards `to` */
  gift(type, from, to, extra = {}) {
    const T = rand(1.3, 1.7);
    const grav = 9.8;
    const vel = new V3((to.x - from.x) / T, (to.y - from.y + 0.5 * grav * T * T) / T, (to.z - from.z) / T);
    const mesh = type === 'weapon' ? buildWeapon(extra.weaponId) : makeMesh(type);
    return this._add({ type, mesh, pos: from.clone(), vel, value: extra.value || 0, weaponId: extra.weaponId, life: type === 'tomato' ? 6 : 45, gift: true, ang: new V3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) });
  }

  throwWeapon(id, pos, vel, owner) {
    const mesh = buildWeapon(id);
    mesh.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    const W = WEAPONS[id];
    const it = this._add({ type: 'weapon', weaponId: id, mesh, pos: pos.clone(), vel: vel.clone(), life: 60, thrown: true, wasThrown: true, owner, hitSet: new Set(), spin: W.kind === 'pierce' ? 0 : rand(14, 18) });
    it.axis = new V3().crossVectors(vel, new V3(0, 1, 0)).normalize();
    if (it.axis.lengthSq() < 0.1) it.axis.set(1, 0, 0);
    it.dir = vel.clone().normalize();
    it.rot = 0;
    return it;
  }

  kick(pos, fwd, mul = 1) {
    for (const it of this.items) {
      if (it.type === 'coin') continue;
      if (it.pos.distanceTo(_a.copy(pos).addScaledVector(fwd, 0.8).setY(it.pos.y)) < 1.0) {
        it.vel.copy(fwd).multiplyScalar(8 * mul).setY(3.5);
        it.ground = false;
        it.ang.set(rand(-12, 12), rand(-12, 12), rand(-12, 12));
      }
    }
  }

  nearestWeapon(pos, fwd, maxD = 2.3) {
    let best = null, bd = maxD;
    for (const it of this.items) {
      if (it.type !== 'weapon' || it.thrown && !it.ground) continue;
      const to = _a.subVectors(it.pos, pos).setY(0);
      const d = to.length();
      if (d > bd) continue;
      if (d > 0.7 && to.normalize().dot(fwd) < 0.3) continue;
      bd = d; best = it;
    }
    return best;
  }

  take(it) {
    this.game.scene.remove(it.mesh);
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
  }

  update(dt) {
    const g = this.game, P = g.player;
    const grav = this.lowGrav ? 3 : 9.8;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      it.life -= dt;
      if (it.life <= 0) {
        if (it.life < -1.2 || it.type === 'coin') { this.take(it); continue; }
        it.mesh.scale.setScalar(Math.max(0.01, 1 + it.life / 1.2));
      }
      if (!it.ground) {
        it.vel.y -= grav * dt;
        it.pos.addScaledVector(it.vel, dt);
        if (it.thrown && it.spin > 0) {
          it.rot += it.spin * dt;
          _q.setFromAxisAngle(it.axis, it.rot);
          it.mesh.quaternion.setFromUnitVectors(_b.set(0, 1, 0), it.dir).premultiply(_q);
        } else if (it.thrown) {
          it.mesh.quaternion.setFromUnitVectors(_b.set(0, 1, 0), _c.copy(it.vel).normalize());
        } else {
          it.mesh.rotation.x += it.ang.x * dt;
          it.mesh.rotation.y += it.ang.y * dt;
          it.mesh.rotation.z += it.ang.z * dt;
        }
        if (it.thrown && !it.ground) this._thrownHits(it);
        if (it.type === 'tomato') this._tomato(it);
        if (!this.items.includes(it)) continue;
        const r = Math.hypot(it.pos.x, it.pos.z);
        if (r > WALL_R - 0.15 && it.age > 0.6) {
          it.pos.x *= (WALL_R - 0.15) / r; it.pos.z *= (WALL_R - 0.15) / r;
          it.vel.x *= -0.4; it.vel.z *= -0.4;
          if (it.thrown) { g.audio.clang(0.6, it.pos, 0.7); g.particles.sparks(it.pos, _a.set(-it.pos.x, 0, -it.pos.z).normalize(), 8); }
        }
        const floor = it.type === 'coin' ? 0.01 : it.type === 'weapon' ? 0.035 : 0.06;
        if (it.pos.y < floor) {
          it.pos.y = floor;
          if (it.thrown && WEAPONS[it.weaponId].kind === 'pierce' && it.vel.y < -3) {
            // stick into the sand
            it.ground = true;
            it.vel.set(0, 0, 0);
            it.pos.y = 0.25;
            g.audio.thunk(it.pos);
            g.particles.dust(it.pos, 5, 0.6);
          } else if (Math.abs(it.vel.y) > 2.2) {
            it.vel.y *= -0.32; it.vel.x *= 0.6; it.vel.z *= 0.6;
            if (it.type === 'weapon') g.audio.clang(0.3, it.pos, 0.8);
            if (it.type === 'coin') g.audio.coin(it.pos);
            it.ang.multiplyScalar(0.6);
          } else {
            it.ground = true;
            it.vel.set(0, 0, 0);
            if (it.type === 'weapon' || it.type === 'debris') {
              _e.set(Math.PI / 2, rand(0, Math.PI * 2), 0, 'YXZ');
              if (it.type === 'weapon') it.mesh.quaternion.setFromEuler(_e);
              else { it.mesh.rotation.x = Math.round(it.mesh.rotation.x / (Math.PI / 2)) * (Math.PI / 2); it.mesh.rotation.z = Math.round(it.mesh.rotation.z / (Math.PI / 2)) * (Math.PI / 2); }
            } else {
              it.mesh.rotation.set(0, it.mesh.rotation.y, 0);
            }
            if (it.thrown) { it.thrown = false; }
          }
        }
      } else if (it.type !== 'debris' && it.type !== 'weapon') {
        it.mesh.rotation.y += dt * 2;
        it.bob = (it.bob || Math.random() * 6) + dt * 3;
        it.mesh.position.y = it.pos.y + 0.06 + Math.sin(it.bob) * 0.04;
      }
      if (it.wasThrown && !it.returned && g.run && g.run.mods.returnThrow && (it.age > 0.65 || it.ground)) { this._return(it); if (!this.items.includes(it)) continue; }
      if (!it.ground || it.type === 'weapon' || it.type === 'debris') it.mesh.position.copy(it.pos);
      // magnet / collection
      if (P.dead) continue;
      const dx = P.pos.x - it.pos.x, dz = P.pos.z - it.pos.z;
      const d = Math.hypot(dx, dz);
      if (it.type === 'coin' || it.type === 'pouch') {
        if (d < 2.6 && it.age > 0.4) {
          it.ground = false;
          it.vel.x += (dx / d) * 30 * dt; it.vel.z += (dz / d) * 30 * dt;
          it.vel.y = Math.max(it.vel.y, (1.0 - it.pos.y) * 3);
          it.vel.multiplyScalar(0.94);
        }
        if (d < 0.65 && it.age > 0.3) { g.collect(it); this.take(it); }
      } else if ((it.type === 'bread' || it.type === 'wine' || it.type === 'laurel') && d < 0.8 && (it.ground || it.age > 0.8) && it.pos.y < 1.5) {
        g.collect(it);
        this.take(it);
      }
    }
  }

  _thrownHits(it) {
    const g = this.game;
    const W = WEAPONS[it.weaponId];
    const sp = it.vel.length();
    if (sp < 5) return;
    for (const e of g.enemies) {
      if (!e.alive || it.hitSet.has(e)) continue;
      if (e.pos.distanceToSquared(it.pos) > 6) continue;
      for (const cap of e.capsules()) {
        const d2 = segSeg(it.pos, it.pos, cap.a, cap.b, res, c1, c2);
        const r = cap.r + 0.22;
        if (d2 < r * r) {
          it.hitSet.add(e);
          const M = g.run.mods;
          const pierce = W.kind === 'pierce' ? 1.8 : 1;
          const dmg = W.dmg * 1.5 * pierce * (sp / 20) * (cap.part.mult || 1) * M.dmgMul * M.throwDmg;
          const info = { dmg, part: cap.part, point: c2.clone(), dir: it.vel.clone().normalize(), speed: sp, kind: W.kind === 'blunt' ? 'blunt' : W.kind === 'pierce' ? 'pierce' : 'cut', power: 1.4, decap: W.decap, poise: 2, knock: 1.6, source: 'throw' };
          const r2 = e.takeHit(info);
          g.particles.blood(c2, info.dir, 2.5, 4);
          g.audio.flesh(1.3, c2, true);
          g.hitstop(0.08);
          g.hud.damageNumber(c2, r2.dmg || 0, false, cap.part.name === 'head');
          g.onPlayerHit(e, info, r2);
          if (W.kind !== 'pierce') it.vel.multiplyScalar(-0.25);
          else it.vel.multiplyScalar(0.5);
          if (M.returnThrow) it.returnAfter = 0.35;
          return;
        }
      }
    }
  }

  _return(it) {
    const g = this.game;
    it.returned = true;
    if (g.player.unarmed && !g.player.dead) {
      g.player.setWeapon(it.weaponId);
      g.particles.gold(it.pos, 12);
      g.audio.pickup();
      this.take(it);
    }
  }

  _tomato(it) {
    const g = this.game, P = g.player;
    if (it.pos.distanceTo(P.eye) < 0.75 && !it.splat) {
      it.splat = true;
      g.hud.splat();
      g.audio.splat(null);
      g.particles.blood(it.pos, it.vel.clone().normalize().negate(), 0.4, 1.5);
      this.take(it);
    } else if (it.pos.y < 0.1 && !it.splat) {
      it.splat = true;
      g.audio.splat(it.pos);
      g.decals.add(it.pos.x, it.pos.z, 0.25);
      this.take(it);
    }
  }
}
