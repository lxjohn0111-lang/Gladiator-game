import * as THREE from 'three';
import { shieldTexture } from '../render/textures.js';
import { getEnv } from '../render/env.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Weapon convention: grip point (main hand) at the origin, blade/shaft along +Y.
export const WEAPONS = {
  gladius: {
    name: 'Gladius', title: 'Edge of the Legion', desc: 'Short, quick and honest. The blade every gladiator learns first.',
    dmg: 34, len: 0.66, hitFrom: 0.14, stiff: 1.0, weight: 1.0, kind: 'cut', two: false, price: 0, rank: 1, decap: 1, poise: 1, knock: 1,
    blade: '#c8ccd0', hilt: '#5a3b22', guard: '#b07a3a',
  },
  sica: {
    name: 'Sica', title: 'The Thracian Fang', desc: 'A wicked curved dagger. Blindingly fast, deadly from behind.',
    dmg: 25, len: 0.48, hitFrom: 0.15, stiff: 1.35, weight: 0.7, kind: 'cut', two: false, price: 450, rank: 2, decap: 0.8, poise: 0.6, knock: 0.7, backstab: 2.2,
    blade: '#b9bec4', hilt: '#3a2a1e', guard: '#8a8a8a',
  },
  spatha: {
    name: 'Spatha', title: 'Cavalry Longblade', desc: 'Longer reach for wide, sweeping cuts.',
    dmg: 37, len: 0.94, hitFrom: 0.12, stiff: 0.9, weight: 1.15, kind: 'cut', two: false, price: 1100, rank: 3, decap: 1.1, poise: 1.1, knock: 1.1,
    blade: '#d0d4d8', hilt: '#2e2018', guard: '#c9a04a',
  },
  clava: {
    name: 'Clava', title: 'Knotted Club', desc: 'Crude oak. Crushes bones, staggers shields.',
    dmg: 27, len: 0.8, hitFrom: 0.5, stiff: 0.85, weight: 1.25, kind: 'blunt', two: false, price: 300, rank: 1, decap: 0, poise: 1.9, knock: 1.6,
    blade: '#6b4a2a', hilt: '#4a3018', guard: '#4a3018',
  },
  hasta: {
    name: 'Hasta', title: 'Spear of the Hoplite', desc: 'Two-handed spear. Unmatched reach. Thrusts pierce armour.',
    dmg: 35, len: 1.7, hitFrom: 0.78, stiff: 0.8, weight: 1.3, kind: 'pierce', two: true, grip2: 0.42, price: 1700, rank: 4, decap: 0.3, poise: 1.1, knock: 1.4,
    blade: '#c0c4c8', hilt: '#6a4a2a', guard: '#8a6a3a',
  },
  securis: {
    name: 'Securis', title: 'Executioner\'s Axe', desc: 'Heavy bearded axe. Splits helmets and limbs alike.',
    dmg: 47, len: 0.8, hitFrom: 0.68, stiff: 0.78, weight: 1.4, kind: 'cut', two: false, price: 2400, rank: 5, decap: 1.5, poise: 1.6, knock: 1.4, armorBreak: 1.8,
    blade: '#a9adb2', hilt: '#5a3b22', guard: '#444',
  },
  malleus: {
    name: 'Malleus', title: 'Forge Hammer', desc: 'Two-handed war hammer. Sends men flying.',
    dmg: 45, len: 0.98, hitFrom: 0.72, stiff: 0.66, weight: 1.75, kind: 'blunt', two: true, grip2: 0.26, price: 3400, rank: 7, decap: 0, poise: 2.6, knock: 2.4, armorBreak: 2.2,
    blade: '#6d6a66', hilt: '#4a3420', guard: '#a8743a',
  },
  tridens: {
    name: 'Tridens', title: 'Fork of Neptune', desc: 'Three iron tines. Pierces deep and keeps foes at bay.',
    dmg: 39, len: 1.62, hitFrom: 0.8, stiff: 0.8, weight: 1.35, kind: 'pierce', two: true, grip2: 0.4, price: 4200, rank: 9, decap: 0.2, poise: 1.4, knock: 1.6,
    blade: '#b5c2c4', hilt: '#3e5a5a', guard: '#a8743a',
  },
  falx: {
    name: 'Falx', title: 'Dacian Reaper', desc: 'A two-handed sickle-sword. Heads roll.',
    dmg: 53, len: 1.1, hitFrom: 0.3, stiff: 0.72, weight: 1.55, kind: 'cut', two: true, grip2: 0.22, price: 5200, rank: 10, decap: 2.2, poise: 1.6, knock: 1.3,
    blade: '#c2c6cb', hilt: '#3a2618', guard: '#6a6a6a',
  },
  rhomphaia: {
    name: 'Rhomphaia', title: 'Thracian Greatblade', desc: 'Huge two-handed blade. Slow, terrible, glorious.',
    dmg: 62, len: 1.32, hitFrom: 0.22, stiff: 0.6, weight: 1.95, kind: 'cut', two: true, grip2: 0.26, price: 7500, rank: 13, decap: 1.7, poise: 2.2, knock: 2,
    blade: '#d2d6da', hilt: '#2a1a12', guard: '#c9a04a',
  },
  solis: {
    name: 'Sol Invictus', title: 'Blade of the Unconquered Sun', desc: 'A sword that burns. Sets every foe it cuts ablaze.',
    dmg: 48, len: 1.0, hitFrom: 0.14, stiff: 0.95, weight: 1.1, kind: 'cut', two: false, price: 14000, rank: 16, decap: 1.4, poise: 1.3, knock: 1.3, fire: true,
    blade: '#ffcf6a', hilt: '#3a1a10', guard: '#ffd76a',
  },
  // ---- enemy-only ----
  rudis: { name: 'Rusted Gladius', dmg: 22, len: 0.62, hitFrom: 0.14, stiff: 0.9, weight: 1, kind: 'cut', two: false, decap: 0.8, poise: 0.8, knock: 0.9, blade: '#7a6a5a', hilt: '#4a3018', guard: '#5a4a3a', enemyOnly: true },
  maul: { name: 'Great Maul', dmg: 50, len: 1.1, hitFrom: 0.75, stiff: 0.6, weight: 2, kind: 'blunt', two: true, grip2: 0.3, decap: 0, poise: 2.6, knock: 2.6, blade: '#5a5650', hilt: '#3a2a1a', guard: '#5a5650', enemyOnly: true },
  pugio: { name: 'Pugio', dmg: 16, len: 0.42, hitFrom: 0.15, stiff: 1.3, weight: 0.6, kind: 'cut', two: false, decap: 0.6, poise: 0.5, knock: 0.6, blade: '#b0b4b8', hilt: '#2a1a10', guard: '#7a7a7a', enemyOnly: true },
  fists: { name: 'Fists', dmg: 12, len: 0.0, hitFrom: 0, stiff: 1.4, weight: 0.5, kind: 'blunt', two: false, decap: 0, poise: 1.2, knock: 1.2, enemyOnly: true },
};

export const SHOP_ORDER = ['gladius', 'sica', 'clava', 'spatha', 'hasta', 'securis', 'malleus', 'tridens', 'falx', 'rhomphaia', 'solis'];
export const GIFT_POOL = ['gladius', 'sica', 'clava', 'spatha', 'hasta', 'securis', 'malleus', 'tridens', 'falx', 'rhomphaia'];

const matCache = new Map();
function mat(color, metal = 0, rough = 0.8, emissive = null) {
  const key = color + metal + rough + (emissive || '');
  if (!emissive && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, flatShading: true });
  if (metal > 0.3 && getEnv()) { m.envMap = getEnv(); m.envMapIntensity = 1.1; }
  if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 1.6; }
  if (!emissive) matCache.set(key, m);
  return m;
}

/** Diamond cross-section blade along +Y. curve bends towards +X. */
export function bladeGeometry(len, w, tipLen, thick, start = 0.07, curve = 0, segs = 8, edgeTaper = 0.85) {
  const rings = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = start + t * len;
    const fromTip = (1 - t) * len;
    let wi = w * (1 - t * (1 - edgeTaper));
    if (fromTip < tipLen) wi *= fromTip / tipLen;
    const th = thick * (fromTip < tipLen ? 0.3 + 0.7 * (fromTip / tipLen) : 1);
    const cx = curve * t * t * len;
    rings.push([
      [cx + wi / 2, y, 0], [cx, y, th / 2], [cx - wi / 2, y, 0], [cx, y, -th / 2],
    ]);
  }
  const pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < segs; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      tri(A[k], B[k], B[k2]);
      tri(A[k], B[k2], A[k2]);
    }
  }
  const A = rings[0];
  tri(A[0], A[2], A[1]);
  tri(A[0], A[3], A[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function cyl(r0, r1, h, y, seg = 6) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  g.translate(0, y, 0);
  return g;
}
function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

export function buildWeapon(id, opts = {}) {
  const W = WEAPONS[id] || WEAPONS.gladius;
  const g = new THREE.Group();
  const bladeMat = opts.uniqueMats ? mat(W.blade, 0.85, 0.28).clone() : mat(W.blade, 0.85, 0.28);
  const hilt = mat(W.hilt, 0.0, 0.85);
  const guard = mat(W.guard, 0.8, 0.4);
  const add = (geo, m) => { const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; g.add(mesh); return mesh; };
  const rusty = id === 'rudis';
  switch (id) {
    case 'gladius':
    case 'rudis':
      add(cyl(0.02, 0.022, 0.11, 0, 6), hilt);
      add(box(0.1, 0.028, 0.045, 0, 0.065, 0), guard);
      add(new THREE.IcosahedronGeometry(0.032, 0).translate(0, -0.075, 0), guard);
      add(bladeGeometry(0.56, 0.06, 0.12, 0.012, 0.08, 0, 8, rusty ? 0.95 : 0.9), bladeMat);
      break;
    case 'pugio':
      add(cyl(0.017, 0.019, 0.09, 0, 6), hilt);
      add(box(0.07, 0.02, 0.035, 0, 0.055, 0), guard);
      add(bladeGeometry(0.34, 0.05, 0.12, 0.01, 0.065, 0, 6, 0.6), bladeMat);
      break;
    case 'sica':
      add(cyl(0.017, 0.019, 0.1, 0, 6), hilt);
      add(box(0.06, 0.02, 0.035, 0, 0.06, 0), guard);
      add(bladeGeometry(0.4, 0.045, 0.1, 0.01, 0.07, 0.35, 8, 0.8), bladeMat);
      break;
    case 'spatha':
      add(cyl(0.019, 0.022, 0.14, 0, 6), hilt);
      add(box(0.14, 0.028, 0.045, 0, 0.08, 0), guard);
      add(new THREE.IcosahedronGeometry(0.034, 0).translate(0, -0.09, 0), guard);
      add(bladeGeometry(0.86, 0.055, 0.14, 0.012, 0.095, 0, 10, 0.85), bladeMat);
      break;
    case 'clava': {
      add(cyl(0.024, 0.03, 0.2, 0, 6), hilt);
      add(cyl(0.032, 0.06, 0.6, 0.45, 7), mat(W.blade, 0, 0.9));
      for (let i = 0; i < 6; i++) {
        const k = new THREE.IcosahedronGeometry(0.03, 0);
        const a = i * 1.3;
        k.translate(Math.cos(a) * 0.05, 0.45 + i * 0.06, Math.sin(a) * 0.05);
        add(k, mat('#4a3018', 0, 0.9));
      }
      break;
    }
    case 'hasta':
      add(cyl(0.02, 0.022, 1.85, 0.55, 6), hilt);
      add(bladeGeometry(0.26, 0.07, 0.15, 0.02, 1.46, 0, 6, 0.5), bladeMat);
      add(cyl(0.028, 0.022, 0.06, 1.44, 6), guard);
      add(cyl(0.026, 0.02, 0.08, -0.37, 6), guard);
      break;
    case 'tridens':
      add(cyl(0.02, 0.022, 1.8, 0.5, 6), hilt);
      add(box(0.22, 0.03, 0.03, 0, 1.4, 0), guard);
      for (const x of [-0.1, 0, 0.1]) {
        const tine = bladeGeometry(x === 0 ? 0.26 : 0.2, 0.025, 0.08, 0.02, 1.41, 0, 4, 0.7);
        tine.translate(x, 0, 0);
        add(tine, bladeMat);
      }
      break;
    case 'securis': {
      add(cyl(0.022, 0.026, 0.82, 0.32, 6), hilt);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.6);
      shape.lineTo(0.08, 0.6);
      shape.quadraticCurveTo(0.14, 0.62, 0.24, 0.52);
      shape.lineTo(0.27, 0.82);
      shape.quadraticCurveTo(0.14, 0.76, 0.08, 0.74);
      shape.lineTo(0, 0.74);
      const head = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false });
      head.translate(0, 0, -0.011);
      add(head, bladeMat);
      add(box(0.07, 0.12, 0.05, -0.02, 0.67, 0), guard);
      break;
    }
    case 'malleus':
    case 'maul': {
      const big = id === 'maul';
      add(cyl(0.024, 0.028, big ? 1.25 : 1.1, big ? 0.38 : 0.32, 6), hilt);
      add(box(big ? 0.34 : 0.28, big ? 0.17 : 0.13, big ? 0.17 : 0.13, big ? 0.03 : 0.05, big ? 1.0 : 0.86, 0), bladeMat);
      add(box(0.06, 0.2, 0.2, big ? 0.2 : 0.2, big ? 1.0 : 0.86, 0), guard);
      if (!big) {
        const sp = new THREE.ConeGeometry(0.035, 0.18, 4);
        sp.rotateZ(Math.PI / 2);
        sp.translate(-0.17, 0.86, 0);
        add(sp, bladeMat);
      }
      break;
    }
    case 'falx':
      add(cyl(0.02, 0.023, 0.42, -0.12, 6), hilt);
      add(box(0.07, 0.03, 0.05, 0, 0.1, 0), guard);
      add(bladeGeometry(0.98, 0.065, 0.12, 0.013, 0.11, -0.55, 12, 0.95), bladeMat);
      break;
    case 'rhomphaia':
      add(cyl(0.02, 0.024, 0.48, -0.12, 6), hilt);
      add(box(0.22, 0.035, 0.06, 0, 0.13, 0), guard);
      add(new THREE.IcosahedronGeometry(0.04, 0).translate(0, -0.38, 0), guard);
      add(bladeGeometry(1.18, 0.085, 0.2, 0.016, 0.145, 0.06, 12, 0.8), bladeMat);
      break;
    case 'solis': {
      add(cyl(0.02, 0.023, 0.14, 0, 6), hilt);
      add(box(0.18, 0.04, 0.05, 0, 0.08, 0), guard);
      add(new THREE.IcosahedronGeometry(0.04, 0).translate(0, -0.09, 0), guard);
      const sun = mat(W.blade, 0.4, 0.3, '#ff8a2a');
      add(bladeGeometry(0.9, 0.07, 0.16, 0.014, 0.1, 0, 10, 0.75), sun);
      break;
    }
    default:
      break;
  }
  consolidate(g);
  g.userData.bladeMat = bladeMat;
  g.userData.id = id;
  return g;
}

/** Merge a group's meshes per material (fewer draw calls). */
function consolidate(g) {
  const by = new Map();
  for (const m of [...g.children]) {
    if (!m.isMesh) continue;
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    m.updateMatrix();
    geo.applyMatrix4(m.matrix);
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (!by.has(m.material)) by.set(m.material, []);
    by.get(m.material).push(geo);
    g.remove(m);
  }
  for (const [mat, list] of by) {
    const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list, false) : list[0], mat);
    mesh.castShadow = true;
    g.add(mesh);
  }
}

export function buildShield(kind = 'scutum', base = '#8e1b12', trim = '#d8a64a') {
  const g = new THREE.Group();
  const tex = shieldTexture(base, trim, kind);
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, flatShading: true });
  const rim = mat('#a8743a', 0.8, 0.4);
  if (kind === 'scutum') {
    const geo = new THREE.CylinderGeometry(0.62, 0.62, 0.95, 10, 1, true, -0.5, 1.0);
    const m = new THREE.Mesh(geo, face);
    m.material.side = THREE.DoubleSide;
    m.position.z = -0.56;
    m.castShadow = true;
    g.add(m);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), rim);
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.07;
    g.add(boss);
    g.userData.radius = 0.36;
    g.userData.halfH = 0.42;
  } else {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), face);
    m.rotation.x = Math.PI / 2;
    m.castShadow = true;
    g.add(m);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 4, 12), rim);
    g.add(r);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), rim);
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.02;
    g.add(boss);
    g.userData.radius = 0.3;
    g.userData.halfH = 0.12;
  }
  return g;
}

export function weaponStats(id) {
  const W = WEAPONS[id];
  return {
    damage: Math.min(1, W.dmg / 62),
    speed: Math.min(1, W.stiff / 1.35),
    reach: Math.min(1, W.len / 1.7),
    weight: Math.min(1, W.weight / 2),
  };
}
