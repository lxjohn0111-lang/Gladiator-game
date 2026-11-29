import * as THREE from 'three';
import { pick, rand } from '../core/utils.js';

const K = (h, d, tw = 0, ln = 0) => ({ h: new THREE.Vector3(...h), d: new THREE.Vector3(...d).normalize(), tw, ln });

// Attack arcs in the attacker's local space (+Z forward, +X = attacker's left).
export const MOVES = {
  slashR: {
    wind: K([-0.55, 1.5, -0.1], [-0.75, 0.35, -0.55], -0.75, -0.05),
    mid: K([-0.05, 1.32, 0.55], [0.05, 0.05, 1], 0, 0.15),
    end: K([0.5, 1.1, 0.3], [0.85, -0.2, 0.35], 0.65, 0.25),
    dmg: 1, lunge: 1.3, kind: 'cut', tell: 'right',
  },
  slashL: {
    wind: K([0.35, 1.45, 0.05], [0.8, 0.35, -0.45], 0.65, -0.05),
    mid: K([-0.05, 1.3, 0.55], [0, 0.05, 1], 0, 0.15),
    end: K([-0.55, 1.15, 0.25], [-0.85, -0.15, 0.3], -0.6, 0.2),
    dmg: 0.9, lunge: 1.3, kind: 'cut', tell: 'left',
  },
  overhead: {
    wind: K([-0.15, 2.0, -0.1], [-0.05, 0.45, -0.85], -0.2, -0.3),
    mid: K([-0.1, 1.5, 0.5], [0, 0.35, 0.95], 0, 0.25),
    end: K([-0.08, 0.85, 0.5], [0, -0.85, 0.5], 0.05, 0.5),
    dmg: 1.25, lunge: 1.7, kind: 'cut', tell: 'up',
  },
  low: {
    wind: K([-0.5, 1.2, -0.05], [-0.7, -0.2, -0.5], -0.6, 0.15),
    mid: K([-0.05, 0.75, 0.5], [0.05, -0.45, 1], 0, 0.45),
    end: K([0.45, 0.7, 0.25], [0.85, -0.4, 0.2], 0.5, 0.45),
    dmg: 0.85, lunge: 1.1, kind: 'cut', tell: 'down',
  },
  thrust: {
    wind: K([-0.3, 1.3, -0.2], [0.05, 0.05, 1], -0.45, -0.05),
    mid: K([-0.18, 1.32, 0.45], [0.05, 0, 1], 0.1, 0.2),
    end: K([-0.12, 1.3, 0.72], [0, -0.03, 1], 0.2, 0.3),
    dmg: 0.9, lunge: 3.0, kind: 'pierce', tell: 'center',
  },
  thrustLong: {
    wind: K([-0.25, 1.25, -0.3], [0.02, 0.06, 1], -0.5, -0.1),
    mid: K([-0.15, 1.3, 0.35], [0.02, 0, 1], 0.05, 0.15),
    end: K([-0.1, 1.28, 0.7], [0, -0.03, 1], 0.2, 0.3),
    dmg: 1, lunge: 3.4, kind: 'pierce', tell: 'center',
  },
  slam: {
    wind: K([-0.15, 2.1, -0.15], [-0.05, 0.6, -0.8], -0.15, -0.35),
    mid: K([-0.1, 1.55, 0.5], [0, 0.4, 0.95], 0, 0.3),
    end: K([-0.08, 0.6, 0.55], [0, -0.95, 0.35], 0.05, 0.7),
    dmg: 1.4, lunge: 1.4, kind: 'blunt', slam: true, tell: 'up',
  },
  bash: { bash: true, dmg: 0.5, lunge: 3.5, kind: 'blunt', tell: 'center' },
  net: { net: true, dmg: 0, lunge: 0, tell: 'center' },
};

export const COMBOS = {
  combo2: ['slashR', 'slashL'],
  combo3: ['slashR', 'slashL', 'overhead'],
  comboT: ['thrust', 'slashR'],
  comboL: ['low', 'overhead'],
};

const SKINS = ['#e0b48c', '#c98f62', '#9a6a44', '#6e4a32', '#b07a52', '#d9a57a', '#5a3a28'];
const HAIR = ['#1a120c', '#2a1a10', '#4a2e1a', '#6a4a2a', '#8a6a4a', '#b0905a', '#3a3a3a'];
const CLOTH = ['#e9e0cf', '#d8c9a8', '#cbb894', '#a63a24', '#3e5c7a', '#5d6b3a'];

export const ARCH = {
  tiro: {
    name: 'Tiro', title: 'Recruit', hp: 60, speed: 2.3, weapon: 'rudis', reach: 1.4, windup: 0.9, strike: 0.27, recover: 0.75,
    aggression: 0.5, block: 0.12, dodge: 0, poise: 40, moves: ['slashR', 'overhead', 'thrust', 'slashR'], coins: [5, 10], beg: 0.3, cost: 1,
    look: () => ({ helmet: pick(['none', 'none', 'cap']), chest: pick(['none', 'strap']), armR: pick(['none', 'bracer']), cloth: pick(CLOTH), accent: pick(['#8a6a4a', '#6a4a2a', '#a63a24']) }),
  },
  velox: {
    name: 'Velox', title: 'Duelist', hp: 55, speed: 3.5, weapon: 'pugio', dual: true, reach: 1.15, windup: 0.5, strike: 0.19, recover: 0.45,
    aggression: 0.85, block: 0.08, dodge: 0.5, poise: 32, moves: ['slashR', 'slashL', 'thrust', 'combo2', 'combo2'], coins: [8, 14], beg: 0.3, cost: 1.5,
    look: () => ({ helmet: 'hood', chest: 'strap', armR: 'bracer', armL: 'bracer', cloth: pick(['#2f3d4f', '#3a2a3a', '#2a3a2a']), accent: '#b0905a' }),
  },
  murmillo: {
    name: 'Murmillo', title: 'Shieldbearer', hp: 95, speed: 2.2, weapon: 'gladius', shield: 'scutum', reach: 1.4, windup: 0.75, strike: 0.24, recover: 0.7,
    aggression: 0.45, block: 0.7, dodge: 0, poise: 75, moves: ['thrust', 'slashR', 'bash', 'thrust'], coins: [12, 20], beg: 0.2, cost: 2,
    look: () => ({ helmet: 'galea', armR: 'manica', greaves: true, chest: 'none', plume: pick(['#b02a1a', '#e0c070', '#2a4a8a']), cloth: '#e9e0cf', accent: '#8e1b12' }),
    shieldColor: () => pick([['#8e1b12', '#d8a64a'], ['#2a4a7a', '#d8c070'], ['#5a6a2a', '#d8a64a']]),
  },
  hoplo: {
    name: 'Hoplomachus', title: 'Spearman', hp: 80, speed: 2.5, weapon: 'hasta', shield: 'parma', reach: 2.15, windup: 0.7, strike: 0.22, recover: 0.65,
    aggression: 0.55, block: 0.45, dodge: 0.1, poise: 55, moves: ['thrustLong', 'thrustLong', 'slashR'], coins: [12, 18], beg: 0.25, cost: 1.8, keepDist: 1.75,
    look: () => ({ helmet: 'crest', armL: 'manica', greaves: true, chest: 'leather', plume: pick(['#e0e0e0', '#b02a1a', '#1a1a1a']) }),
    shieldColor: () => pick([['#a8743a', '#e0c070'], ['#6a1a1a', '#d8a64a']]),
  },
  retiarius: {
    name: 'Retiarius', title: 'Net-fighter', hp: 70, speed: 3.2, weapon: 'tridens', reach: 2.05, windup: 0.62, strike: 0.22, recover: 0.6,
    aggression: 0.6, block: 0.2, dodge: 0.35, poise: 45, moves: ['thrustLong', 'net', 'thrustLong', 'slashR'], coins: [14, 22], beg: 0.3, cost: 2, keepDist: 1.6,
    look: () => ({ helmet: 'none', shoulderL: true, armL: 'manica', cloth: pick(['#3e5c7a', '#2a5a5a']), accent: '#d8c9a8' }),
  },
  barbarus: {
    name: 'Barbarus', title: 'Berserker', hp: 115, speed: 3.0, weapon: 'securis', reach: 1.55, windup: 0.6, strike: 0.24, recover: 0.55,
    aggression: 0.95, block: 0.08, dodge: 0, poise: 60, moves: ['overhead', 'slashR', 'slashL', 'combo2', 'low'], coins: [15, 25], beg: 0.15, cost: 2.2, berserk: true,
    look: () => ({ helmet: pick(['horned', 'none']), chest: 'fur', beard: true, hair: pick(['#b0905a', '#8a4a1a', '#d0b070']), skin: pick(['#e0b48c', '#f0caa5']), cloth: '#6a5a48', accent: '#3a2a1a' }),
  },
  brutus: {
    name: 'Brutus', title: 'The Brute', hp: 190, speed: 2.0, weapon: 'maul', reach: 1.9, windup: 1.0, strike: 0.3, recover: 0.95,
    aggression: 0.6, block: 0.04, dodge: 0, poise: 150, moves: ['slam', 'slashR', 'slam'], coins: [25, 40], beg: 0.1, cost: 3.5, heavy: true,
    look: () => ({ helmet: 'cap', chest: 'leather', armR: 'manica', build: 1.3, scale: 1.16, beard: true, cloth: '#5a4a3a', accent: '#3a2a1a' }),
  },
  champion: {
    name: 'Champion', title: 'Champion of the Arena', hp: 480, speed: 2.9, weapon: 'spatha', reach: 1.65, windup: 0.62, strike: 0.22, recover: 0.6,
    aggression: 0.75, block: 0.5, dodge: 0.15, poise: 170, moves: ['combo3', 'slashR', 'overhead', 'combo2', 'thrust', 'comboL'], coins: [80, 120], beg: 0, cost: 8, boss: true,
    look: () => ({ helmet: 'mask', chest: 'plate', armR: 'manica', armL: 'manica', greaves: true, scale: 1.12, build: 1.1, eyes: '#ff3a12', cape: pick(['#6a0e0e', '#2a1a4a', '#1a1a1a']), plume: pick(['#b02a1a', '#1a1a1a', '#e0c070']), cloth: '#1a1410', accent: '#c9a04a', metal: pick(['#a8743a', '#8a8f96', '#c9a04a']) }),
  },
};

const PRAENOMEN = ['Aulus', 'Draxus', 'Kaeso', 'Vibius', 'Servius', 'Tetricus', 'Oppius', 'Marcus', 'Lucan', 'Brennus', 'Orsus', 'Varrus', 'Hostus', 'Decimus', 'Sabinus', 'Taurus', 'Corvus', 'Vorax'];
const EPITHET = ['the Unbroken', 'Bloodhand', 'of the Red Sands', 'Ironhide', 'the Widowmaker', 'the Lion of Thrace', 'the Butcher', 'Skullsplitter', 'the Undefeated', 'Ashborn', 'the Emperor\'s Hound', 'Who Laughs at Death', 'the Bronze Wall', 'Kingslayer'];
export function championName() { return `${pick(PRAENOMEN)} ${pick(EPITHET)}`; }
export function randomSkin() { return pick(SKINS); }
export function randomHair() { return pick(HAIR); }
export const BOSS_WEAPONS = ['spatha', 'securis', 'falx', 'rhomphaia', 'malleus', 'hasta', 'tridens'];
export function randRange(r) { return r ? rand(r[0], r[1]) : 0; }
