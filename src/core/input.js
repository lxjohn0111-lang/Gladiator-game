const BLOCK_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'PageUp', 'PageDown', 'Home', 'End']);

export class Input {
  constructor(lockEl) {
    this.el = lockEl;
    this.keys = new Set();
    this.hits = new Set();
    this.ups = new Set();
    this.mouse = [false, false, false];
    this.mHit = [false, false, false];
    this.mUp = [false, false, false];
    this.mDownTime = [0, 0, 0];
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.locked = false;
    this.onLockChange = null;
    this.onAnyKey = null;
    this.gameActive = false;
    this.lastLockExit = 0;
    this.lockReqT = 0;
    this.stick = null;
    this.touch = false;

    window.addEventListener('keydown', (e) => {
      if (BLOCK_KEYS.has(e.code)) e.preventDefault();
      if (this.gameActive && (e.code === 'KeyS' && (e.ctrlKey || e.metaKey))) e.preventDefault();
      if (!e.repeat) { this.keys.add(e.code); this.hits.add(e.code); }
      if (this.onAnyKey) this.onAnyKey(e);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.ups.add(e.code);
    });
    window.addEventListener('mousedown', (e) => {
      if (e.button > 2) return;
      this.mouse[e.button] = true;
      this.mHit[e.button] = true;
      this.mDownTime[e.button] = performance.now();
      if (this.gameActive) e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button > 2) return;
      this.mouse[e.button] = false;
      this.mUp[e.button] = true;
    });
    window.addEventListener('mousemove', (e) => {
      // Ignore absurd spikes some browsers emit right after locking
      const mx = Math.max(-250, Math.min(250, e.movementX || 0));
      const my = Math.max(-250, Math.min(250, e.movementY || 0));
      if (this.locked || this.gameActive) { this.dx += mx; this.dy += my; }
    });
    window.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.el;
      if (!this.locked && was) this.lastLockExit = performance.now();
      if (!this.locked) this.releaseAll();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => {
      if (this.onLockChange) this.onLockChange(this.locked, true);
    });
  }

  lock() {
    this.lockReqT = performance.now();
    if (this.locked) return;
    try {
      const p = this.el.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* not supported */ }
  }

  unlock() {
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (e) { /* ignore */ }
    }
  }

  releaseAll() {
    this.keys.clear();
    this.mouse[0] = this.mouse[1] = this.mouse[2] = false;
  }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.hits.has(code); }
  up(code) { return this.ups.has(code); }

  endFrame() {
    this.hits.clear();
    this.ups.clear();
    this.mHit[0] = this.mHit[1] = this.mHit[2] = false;
    this.mUp[0] = this.mUp[1] = this.mUp[2] = false;
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
  }
}
