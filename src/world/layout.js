import { wrapAngle } from '../core/utils.js';

export const ARENA_R = 15.0; // max radius for an actor's centre
export const WALL_R = 15.8; // inner wall face
export const WALL_H = 3.3;
export const GATE_HALF = 0.09;
export const GATES = [
  { a: -Math.PI / 2 }, // north (in front of the start position)
  { a: Math.PI / 2 },
  { a: 0 },
  { a: Math.PI },
];
export const SPIKES = [
  { a: -Math.PI / 4, half: 0.15 },
  { a: Math.PI / 4, half: 0.15 },
  { a: (3 * Math.PI) / 4, half: 0.15 },
  { a: (-3 * Math.PI) / 4, half: 0.15 },
];
export const SPIKE_R = 14.55; // beyond this inside a spike arc -> impaled
export const EMPEROR_A = -Math.PI / 2 - 0.62;
export const BRAZIERS = [];
for (const g of GATES) for (const s of [-0.42, 0.42]) BRAZIERS.push({ a: g.a + s, r: 14.3 });
export const GRATES = [0, 1, 2, 3].map((i) => {
  const a = Math.PI / 4 + (i * Math.PI) / 2;
  return { x: Math.cos(a) * 7.6, z: Math.sin(a) * 7.6, r: 1.15 };
});

export function spikeAt(x, z) {
  const a = Math.atan2(z, x);
  for (const s of SPIKES) if (Math.abs(wrapAngle(a - s.a)) < s.half) return s;
  return null;
}

export function gateAt(x, z) {
  const a = Math.atan2(z, x);
  for (let i = 0; i < GATES.length; i++) if (Math.abs(wrapAngle(a - GATES[i].a)) < GATE_HALF * 0.8) return i;
  return -1;
}
