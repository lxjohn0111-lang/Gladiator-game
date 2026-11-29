const KEY = 'clamor_profile_v1';

export function defaultProfile() {
  return {
    v: 1,
    denarii: 0,
    fame: 0,
    owned: { gladius: true },
    equipped: 'gladius',
    upgrades: { vita: 0, spiritus: 0, robur: 0, celeritas: 0, ferrum: 0, gloria: 0, avaritia: 0, resurgo: 0 },
    stats: {
      runs: 0, kills: 0, decaps: 0, parries: 0, bestTrial: 0, bestScore: 0, bossKills: 0,
      spikeKills: 0, mercies: 0, executions: 0, throwKills: 0, kicks: 0, dismembers: 0,
      wishes: 0, playTime: 0, totalDenarii: 0, maxCombo: 0, divine: 0, wolves: 0, fireKills: 0,
    },
    feats: {},
    bestStart: 1,
    settings: {
      sens: 1, vol: 0.8, music: 0.55, sfx: 1, pixel: 2, gore: 2, fov: 82, invertY: false, shake: 1, quality: 1,
    },
    tutorial: { move: false, swing: false, stab: false, guard: false, kick: false, dodge: false, pick: false, throw: false },
  };
}

function merge(base, over) {
  if (!over || typeof over !== 'object') return base;
  for (const k of Object.keys(over)) {
    const bv = base[k], ov = over[k];
    if (bv && typeof bv === 'object' && !Array.isArray(bv) && ov && typeof ov === 'object') merge(bv, ov);
    else if (ov !== undefined) base[k] = ov;
  }
  return base;
}

export class Profile {
  constructor(sdk) {
    this.sdk = sdk;
    this.data = defaultProfile();
    this._dirty = false;
    this._last = 0;
    this._timer = null;
    const flush = () => this.flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }

  load() {
    const raw = this.sdk.getItem(KEY);
    if (raw) {
      try { this.data = merge(defaultProfile(), JSON.parse(raw)); } catch (e) { this.data = defaultProfile(); }
    }
    return this.data;
  }

  /** Coalesced save: never hammers the SDK data module. */
  save(important = false) {
    this._dirty = true;
    const gap = important ? 1200 : 10000;
    const wait = Math.max(0, gap - (Date.now() - this._last));
    if (this._timer) {
      if (!important) return;
      clearTimeout(this._timer);
    }
    this._timer = setTimeout(() => { this._timer = null; this.flush(); }, Math.max(wait, 250));
  }

  flush() {
    if (!this._dirty) return;
    this._dirty = false;
    this._last = Date.now();
    try { this.sdk.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  }

  reset() {
    this.data = defaultProfile();
    this.save(true);
  }
}
