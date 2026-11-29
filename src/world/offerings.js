import * as THREE from 'three';
import { tabletTexture } from '../render/textures.js';
import { RARITY } from '../game/progression.js';
import { segSeg, clamp } from '../core/utils.js';

const V3 = THREE.Vector3;
const res = { s: 0, t: 0 };
const SIGIL = { mars: 'mars', vulcan: 'vulcan', mercury: 'mercury', jupiter: 'jupiter', minerva: 'minerva', bacchus: 'bacchus', pluto: 'pluto', diana: 'diana', neptune: 'neptune', apollo: 'apollo', fortuna: 'fortuna', saturn: 'saturn', hercules: 'hercules', mors: 'mors', nemesis: 'nemesis', fama: 'fama', ceres: 'ceres', aeolus: 'aeolus', vesta: 'vesta', pollux: 'pollux', janus: 'janus' };
export const sigilFor = (id) => SIGIL[id] || 'laurel';

const texCache = new Map();

/** Three floating stone tablets: strike one with your blade to claim a god's blessing. */
export class Offerings {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.altars = [];
    this.aimed = null;
    this.stoneMat = new THREE.MeshStandardMaterial({ color: '#8a7a68', roughness: 0.9, flatShading: true });
    this.goldMat = new THREE.MeshStandardMaterial({ color: '#c9a04a', roughness: 0.35, metalness: 0.9, flatShading: true });
  }

  spawn(boons, onPick) {
    this.clear();
    const g = this.game, P = g.player;
    this.onPick = onPick;
    const fwd = new V3(P.F.x, 0, P.F.z).normalize();
    const right = new V3(-fwd.z, 0, fwd.x);
    const base = new V3(P.pos.x, 0, P.pos.z).addScaledVector(fwd, 3.2);
    const r = Math.hypot(base.x, base.z);
    if (r > 11) base.multiplyScalar(11 / r);
    boons.forEach((b, i) => {
      const pos = base.clone().addScaledVector(right, (i - 1) * 2.3).addScaledVector(fwd, i === 1 ? 0.5 : 0);
      const grp = new THREE.Group();
      grp.position.copy(pos);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.95, 7).translate(0, 0.475, 0), this.stoneMat);
      ped.castShadow = true; ped.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.1, 7).translate(0, 1.0, 0), this.goldMat);
      grp.add(ped, cap);
      let tex = texCache.get(b.id);
      if (!tex) { tex = tabletTexture(sigilFor(b.id), RARITY[b.r].color); texCache.set(b.id, tex); }
      const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: new THREE.Color(RARITY[b.r].color), emissiveIntensity: 0.25, emissiveMap: tex });
      const side = new THREE.MeshStandardMaterial({ color: '#4a423a', roughness: 0.9, flatShading: true });
      const tab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.1), [side, side, side, side, fm, fm]);
      tab.position.y = 1.65;
      tab.castShadow = true;
      grp.add(tab);
      const col = new THREE.Color(RARITY[b.r].color).multiplyScalar(1.5);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 6, 10, 1, true).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      grp.add(beam);
      grp.scale.setScalar(0.01);
      g.scene.add(grp);
      this.altars.push({ boon: b, grp, tab, beam, t: i * 0.15, pos: pos.clone(), center: new V3(), dead: false, col });
      g.particles.dust(pos, 10, 1.2);
    });
    this.active = true;
    g.audio.stoneSlam();
    g.audio.boon();
  }

  clear() {
    for (const a of this.altars) this.game.scene.remove(a.grp);
    this.altars.length = 0;
    this.active = false;
    this.aimed = null;
    this.game.hud.showOffering(null);
  }

  update(dt) {
    if (!this.active) return;
    const g = this.game, P = g.player;
    let best = null, bd = 0.965;
    for (const a of this.altars) {
      a.t += dt;
      const k = clamp(a.t / 0.6, 0, 1);
      a.grp.scale.setScalar(Math.max(0.01, 1 - Math.pow(1 - k, 3)));
      a.tab.position.y = 1.65 + Math.sin(a.t * 2) * 0.06;
      const to = new V3(P.pos.x - a.pos.x, 0, P.pos.z - a.pos.z);
      a.tab.rotation.y = Math.atan2(to.x, to.z) + Math.sin(a.t * 1.3) * 0.1;
      a.beam.material.opacity = 0.08 + Math.sin(a.t * 3) * 0.04 + (a === this.aimed ? 0.12 : 0);
      a.center.copy(a.pos).setY(a.tab.position.y);
      if (Math.random() < dt * 8) g.particles.ember(a.center, 0.5);
      const dir = a.center.clone().sub(P.eye);
      const dist = dir.length();
      dir.normalize();
      const dot = dir.dot(P.F);
      if (dist < 9 && dot > bd) { bd = dot; best = a; }
      a.tab.scale.setScalar(a === this.aimed ? 1.12 : 1);
    }
    if (best !== this.aimed) {
      this.aimed = best;
      g.hud.showOffering(best ? best.boon : null, best ? (g.run.boons[best.boon.id] || 0) : 0);
      if (best) g.audio.ui('hover');
    }
  }

  testBlade(B) {
    for (const a of this.altars) {
      const d2 = segSeg(B.hitA, B.tip, a.center, a.center, res);
      if (d2 < 0.4 * 0.4) { this.pick(a); return; }
    }
  }

  interact() {
    if (this.active && this.aimed && this.aimed.grp.position.distanceTo(this.game.player.pos) < 3.2) { this.pick(this.aimed); return true; }
    return false;
  }

  pick(a) {
    if (!this.active) return;
    const g = this.game;
    g.particles.shards(a.center, 26, [0.4, 0.36, 0.32], 1.4);
    g.particles.gold(a.center, 30);
    g.audio.shatter(a.center);
    g.audio.boon();
    g.hitstop(0.08);
    g.cam.shake(0.15);
    for (const o of this.altars) if (o !== a) g.particles.dust(o.pos, 12, 1);
    const boon = a.boon;
    this.clear();
    if (this.onPick) this.onPick(boon);
  }
}
