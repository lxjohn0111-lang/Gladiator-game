import { DEFAULT_MODS } from '../actors/player.js';

export const RARITY = { 1: { name: 'Bronze', color: '#c98a4a' }, 2: { name: 'Verdigris', color: '#5fd0b0' }, 3: { name: 'Aureus', color: '#ffd36a' } };

export const BOONS = [
  { id: 'mars', god: 'MARS', name: 'Fury of Mars', desc: '+20% damage', max: 5, r: 1, apply: (m, l) => { m.dmgMul *= 1 + 0.2 * l; } },
  { id: 'vulcan', god: 'VULCANUS', name: 'Forge-Fire', desc: 'Your strikes set foes ablaze', max: 3, r: 2, apply: (m, l) => { m.burn = true; m.burnDps = 6 + 6 * l; } },
  { id: 'mercury', god: 'MERCURIUS', name: 'Winged Heels', desc: '+12% move speed, faster & longer dodges', max: 3, r: 1, apply: (m, l) => { m.move *= 1 + 0.12 * l; m.dodgeCD *= Math.pow(0.7, l); m.dodgeDist *= 1 + 0.1 * l; } },
  { id: 'jupiter', god: 'IUPPITER', name: 'Thunder Parry', desc: 'Perfect parries call down lightning on the attacker', max: 1, r: 3, apply: (m) => { m.lightning = true; } },
  { id: 'minerva', god: 'MINERVA', name: 'Aegis', desc: 'Blocks cost 35% less stamina, wider parry window', max: 3, r: 1, apply: (m, l) => { m.blockCost *= Math.pow(0.65, l); m.parryWindow *= 1 + 0.3 * l; } },
  { id: 'bacchus', god: 'BACCHUS', name: 'Bloodwine', desc: 'Heal 5% of the damage you deal', max: 3, r: 2, apply: (m, l) => { m.lifesteal += 0.05 * l; } },
  { id: 'pluto', god: 'PLUTO', name: 'Underworld Toll', desc: '+40% denarii from everything', max: 5, r: 1, apply: (m, l) => { m.gold *= 1 + 0.4 * l; } },
  { id: 'diana', god: 'DIANA', name: 'Huntress Return', desc: 'Thrown weapons fly back to you and hit 60% harder', max: 1, r: 3, apply: (m) => { m.returnThrow = true; m.throwDmg *= 1.6; } },
  { id: 'neptune', god: 'NEPTUNUS', name: 'Tidal Kick', desc: 'Your kicks unleash a crushing shockwave', max: 1, r: 3, apply: (m) => { m.kickWave = true; } },
  { id: 'apollo', god: 'APOLLO', name: 'Radiance', desc: '+25 max vitality and fully heal', max: 5, r: 1, instant: 'heal', apply: (m, l) => { m.maxHpAdd = (m.maxHpAdd || 0) + 25 * l; } },
  { id: 'fortuna', god: 'FORTUNA', name: 'Wheel of Fortune', desc: '+12% chance to strike a critical blow', max: 4, r: 2, apply: (m, l) => { m.crit += 0.12 * l; } },
  { id: 'saturn', god: 'SATURNUS', name: 'Slow Time', desc: 'Time slows while your vitality is low', max: 1, r: 3, apply: (m) => { m.slowmoLow = true; } },
  { id: 'hercules', god: 'HERCULES', name: 'Twelve Labours', desc: '+30% knockback, guard-breaking and kick power', max: 3, r: 1, apply: (m, l) => { m.knockMul *= 1 + 0.3 * l; m.poiseMul *= 1 + 0.3 * l; m.kick *= 1 + 0.2 * l; } },
  { id: 'mors', god: 'MORS', name: 'Kiss of Death', desc: '+25% decapitations; each one heals 15 and refills stamina', max: 3, r: 2, apply: (m, l) => { m.decapHeal += 15 * l; m.decapMul *= 1 + 0.25 * l; } },
  { id: 'nemesis', god: 'NEMESIS', name: 'Retribution', desc: 'Reflect 35% of damage you take', max: 3, r: 2, apply: (m, l) => { m.thorns += 0.35 * l; } },
  { id: 'fama', god: 'FAMA', name: 'Rumour', desc: '+30% crowd favour gained', max: 3, r: 1, apply: (m, l) => { m.favor *= 1 + 0.3 * l; } },
  { id: 'ceres', god: 'CERES', name: 'Harvest', desc: 'Recover 25% more vitality between trials', max: 3, r: 1, apply: (m, l) => { m.restHeal += 0.25 * l; } },
  { id: 'aeolus', god: 'AEOLUS', name: 'Second Breath', desc: '+40% stamina regeneration', max: 3, r: 1, apply: (m, l) => { m.stRegen *= 1 + 0.4 * l; } },
  { id: 'vesta', god: 'VESTA', name: 'Hearthfire', desc: 'Regenerate 1 vitality every second', max: 3, r: 2, apply: (m, l) => { m.regen += 1 * l; } },
  { id: 'pollux', god: 'POLLUX', name: 'Long Arm', desc: '+12% weapon reach and swing speed', max: 3, r: 2, apply: (m, l) => { m.reach *= 1 + 0.12 * l; m.swing *= 1 + 0.08 * l; } },
  { id: 'janus', god: 'IANUS', name: 'Two Faces', desc: 'A quarter of your hits strike twice', max: 1, r: 3, apply: (m) => { m.echo = true; } },
];
export const BOON = Object.fromEntries(BOONS.map((b) => [b.id, b]));

export const UPGRADES = [
  { id: 'vita', latin: 'VITA', name: 'Vitality', desc: '+12 max vitality', max: 10, base: 120 },
  { id: 'spiritus', latin: 'SPIRITUS', name: 'Endurance', desc: '+10% stamina pool and regeneration', max: 10, base: 120 },
  { id: 'robur', latin: 'ROBUR', name: 'Strength', desc: '+6% damage', max: 10, base: 150 },
  { id: 'celeritas', latin: 'CELERITAS', name: 'Agility', desc: '+4% move speed, quicker dodges', max: 8, base: 150 },
  { id: 'ferrum', latin: 'FERRUM', name: 'Iron Skin', desc: '-5% damage taken', max: 8, base: 200 },
  { id: 'gloria', latin: 'GLORIA', name: 'Showmanship', desc: '+8% crowd favour', max: 8, base: 180 },
  { id: 'avaritia', latin: 'AVARITIA', name: 'Avarice', desc: '+10% denarii', max: 10, base: 160 },
  { id: 'resurgo', latin: 'RESURGO', name: 'Second Wind', desc: 'Once per fight, survive a killing blow', max: 1, base: 2600 },
];
export const upgradeCost = (u, l) => Math.round((u.base * Math.pow(1.55, l)) / 10) * 10;

export function computeMods(boons, upgrades) {
  const m = { ...DEFAULT_MODS, maxHpAdd: 0, stMul: 1 };
  const U = upgrades || {};
  m.maxHpAdd += 12 * (U.vita || 0);
  m.stMul *= 1 + 0.1 * (U.spiritus || 0);
  m.stRegen *= 1 + 0.1 * (U.spiritus || 0);
  m.dmgMul *= 1 + 0.06 * (U.robur || 0);
  m.move *= 1 + 0.04 * (U.celeritas || 0);
  m.dodgeCD *= Math.pow(0.94, U.celeritas || 0);
  m.armor *= Math.pow(0.95, U.ferrum || 0);
  m.favor *= 1 + 0.08 * (U.gloria || 0);
  m.gold *= 1 + 0.1 * (U.avaritia || 0);
  m.secondWind = (U.resurgo || 0) > 0;
  for (const [id, l] of Object.entries(boons || {})) if (BOON[id] && l > 0) BOON[id].apply(m, l);
  return m;
}

const RANK_NAMES = ['Tiro', 'Novicius', 'Pugnator', 'Veteranus', 'Primus Palus', 'Gladiator', 'Victor', 'Heros', 'Legendus', 'Campio', 'Semideus', 'Invictus', 'Dominus Harenae', 'Divus'];
export const rankFame = (r) => Math.round(120 * Math.pow(Math.max(0, r - 1), 1.7));
export function rankOf(fame) {
  let r = 1;
  while (fame >= rankFame(r + 1)) r++;
  return r;
}
export function rankName(r) {
  return RANK_NAMES[Math.min(RANK_NAMES.length - 1, r - 1)];
}

export const FEATS = [
  { id: 'first', name: 'Primus Sanguis', desc: 'Slay your first foe', test: (s) => s.kills >= 1, reward: 50 },
  { id: 'k50', name: 'Butcher of Capua', desc: 'Slay 50 foes', test: (s) => s.kills >= 50, reward: 300 },
  { id: 'k250', name: 'The Reaper', desc: 'Slay 250 foes', test: (s) => s.kills >= 250, reward: 1200 },
  { id: 'k1000', name: 'River of Blood', desc: 'Slay 1,000 foes', test: (s) => s.kills >= 1000, reward: 4000 },
  { id: 'decap1', name: 'Headsman', desc: 'Decapitate a foe', test: (s) => s.decaps >= 1, reward: 80 },
  { id: 'decap25', name: 'Collector of Heads', desc: 'Decapitate 25 foes', test: (s) => s.decaps >= 25, reward: 600 },
  { id: 'parry10', name: 'Iron Wall', desc: 'Perfectly parry 10 blows', test: (s) => s.parries >= 10, reward: 250 },
  { id: 'parry50', name: 'Untouchable', desc: 'Perfectly parry 50 blows', test: (s) => s.parries >= 50, reward: 900 },
  { id: 'spike1', name: 'Impaler', desc: 'Kick a foe into the spikes', test: (s) => s.spikeKills >= 1, reward: 120 },
  { id: 'spike15', name: 'Wall of Thorns', desc: 'Impale 15 foes', test: (s) => s.spikeKills >= 15, reward: 700 },
  { id: 'boss1', name: 'Champion Slayer', desc: 'Defeat a Champion', test: (s) => s.bossKills >= 1, reward: 400 },
  { id: 'boss5', name: 'Breaker of Legends', desc: 'Defeat 5 Champions', test: (s) => s.bossKills >= 5, reward: 1500 },
  { id: 't5', name: 'Survivor', desc: 'Reach Trial V', test: (s) => s.bestTrial >= 5, reward: 200 },
  { id: 't10', name: 'Hero of the Sands', desc: 'Reach Trial X', test: (s) => s.bestTrial >= 10, reward: 800 },
  { id: 't15', name: 'Living Legend', desc: 'Reach Trial XV', test: (s) => s.bestTrial >= 15, reward: 2000 },
  { id: 't20', name: 'Godslayer', desc: 'Reach Trial XX', test: (s) => s.bestTrial >= 20, reward: 5000 },
  { id: 'mercy3', name: 'Clementia', desc: 'Spare 3 foes who begged', test: (s) => s.mercies >= 3, reward: 200 },
  { id: 'exec10', name: 'No Quarter', desc: 'Execute 10 foes who begged', test: (s) => s.executions >= 10, reward: 300 },
  { id: 'throw5', name: 'Javelin Arm', desc: 'Kill 5 foes with thrown weapons', test: (s) => s.throwKills >= 5, reward: 300 },
  { id: 'divine', name: 'Beloved of the Gods', desc: 'Reach DIVINI crowd favour', test: (s) => s.divine >= 1, reward: 300 },
  { id: 'combo15', name: 'Whirlwind', desc: 'Land a 15-hit combo', test: (s) => s.maxCombo >= 15, reward: 350 },
  { id: 'wolves', name: 'Venator', desc: 'Slay 10 arena wolves', test: (s) => s.wolves >= 10, reward: 300 },
  { id: 'wish10', name: 'Crowd Pleaser', desc: 'Fulfil 10 crowd wishes', test: (s) => s.wishes >= 10, reward: 500 },
  { id: 'dismember', name: 'Limb from Limb', desc: 'Sever 20 limbs', test: (s) => s.dismembers >= 20, reward: 400 },
  { id: 'fire10', name: 'Pyromaniac', desc: 'Burn 10 foes to death', test: (s) => s.fireKills >= 10, reward: 400 },
  { id: 'rich', name: 'Patrician', desc: 'Earn 25,000 denarii in total', test: (s) => s.totalDenarii >= 25000, reward: 2500 },
];
