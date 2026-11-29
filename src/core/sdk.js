// CrazyGames HTML5 SDK v3 wrapper. Every call is guarded so the game runs
// identically standalone (local dev, other hosts) and on CrazyGames.
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

function loadScript(src, timeout) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    try {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => finish(true);
      s.onerror = () => finish(false);
      document.head.appendChild(s);
    } catch (e) { finish(false); }
    setTimeout(() => finish(false), timeout);
  });
}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export class CrazySDK {
  constructor() {
    this.sdk = null;
    this.available = false;
    this.environment = 'standalone';
    this.inGameplay = false;
    this.adActive = false;
    this.onAdStart = null;
    this.onAdEnd = null;
    this.onSettings = null;
    this._lastHappy = -1e9;
    this._lastMidgame = -1e9;
  }

  async init() {
    // The playable preview build runs outside CrazyGames, where the SDK host is unreachable.
    if (import.meta.env.VITE_ARTIFACT) return false;
    let present = !!(window.CrazyGames && window.CrazyGames.SDK);
    if (!present) present = await loadScript(SDK_URL, 6000);
    const s = window.CrazyGames && window.CrazyGames.SDK;
    if (!present || !s) {
      console.info('[CLAMOR] CrazyGames SDK not present - running standalone.');
      return false;
    }
    try {
      await withTimeout(Promise.resolve(s.init()), 8000);
      this.sdk = s;
      this.available = true;
      this.environment = s.environment || 'crazygames';
      try {
        s.game.addSettingsChangeListener(() => { if (this.onSettings) this.onSettings(this.settings); });
      } catch (e) { /* older sdk */ }
      console.info('[CLAMOR] CrazyGames SDK ready:', this.environment);
      return true;
    } catch (e) {
      console.warn('[CLAMOR] CrazyGames SDK init failed, standalone mode.', e);
      this.sdk = null;
      this.available = false;
      return false;
    }
  }

  get settings() {
    try {
      const st = this.sdk && this.sdk.game && this.sdk.game.settings;
      return { muteAudio: !!(st && st.muteAudio), disableChat: !!(st && st.disableChat) };
    } catch (e) { return { muteAudio: false, disableChat: false }; }
  }

  _call(fn) {
    if (!this.available) return;
    try {
      const r = fn(this.sdk);
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch (e) { /* never let the SDK break the game */ }
  }

  loadingStart() { this._call((s) => s.game.loadingStart()); }
  loadingStop() { this._call((s) => s.game.loadingStop()); }

  gameplayStart() {
    if (this.inGameplay) return;
    this.inGameplay = true;
    this._call((s) => s.game.gameplayStart());
  }

  gameplayStop() {
    if (!this.inGameplay) return;
    this.inGameplay = false;
    this._call((s) => s.game.gameplayStop());
  }

  happytime() {
    const now = performance.now();
    if (now - this._lastHappy < 25000) return;
    this._lastHappy = now;
    this._call((s) => s.game.happytime());
  }

  /** Midgame ads only at natural breaks, at most every 3 minutes from our side. */
  canMidgame() { return performance.now() - this._lastMidgame > 180000; }

  /**
   * type: 'midgame' | 'rewarded'. Resolves {ok, error}. In standalone mode rewarded
   * ads are granted so the game remains fully playable outside the portal.
   */
  requestAd(type) {
    return new Promise((resolve) => {
      if (!this.available) {
        resolve({ ok: type === 'rewarded', standalone: true });
        return;
      }
      if (type === 'midgame') this._lastMidgame = performance.now();
      let settled = false;
      const end = (ok, error) => {
        if (settled) return;
        settled = true;
        if (this.adActive) {
          this.adActive = false;
          if (this.onAdEnd) this.onAdEnd();
        }
        resolve({ ok, error });
      };
      try {
        this.sdk.ad.requestAd(type, {
          adStarted: () => { this.adActive = true; if (this.onAdStart) this.onAdStart(); },
          adFinished: () => end(true),
          adError: (err) => end(false, err),
        });
      } catch (e) { end(false, String(e)); }
      // hard safety: never leave the game stuck behind a broken ad
      setTimeout(() => end(false, 'timeout'), 90000);
    });
  }

  getItem(key) {
    try { if (this.available && this.sdk.data) return this.sdk.data.getItem(key); } catch (e) { /* fallthrough */ }
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  setItem(key, value) {
    try { if (this.available && this.sdk.data) { this.sdk.data.setItem(key, value); return; } } catch (e) { /* fallthrough */ }
    try { window.localStorage.setItem(key, value); } catch (e) { /* storage blocked */ }
  }
}
