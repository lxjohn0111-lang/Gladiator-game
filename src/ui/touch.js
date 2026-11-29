// Touch controls for phones and tablets.
// Left thumb: floating joystick. Right thumb: swipe to swing the sword (keep dragging past
// the sword's reach to turn), tap to thrust. Bronze medallion buttons for guard, kick, dodge, throw, take.

export const isTouchDevice = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
  } catch (e) { return false; }
};

const ICONS = {
  guard: '<svg viewBox="0 0 48 48"><path d="M24 5 L40 11 V24 C40 33 33 40 24 44 C15 40 8 33 8 24 V11 Z"/><path d="M24 12 V36 M16 22 H32" class="ln"/></svg>',
  kick: '<svg viewBox="0 0 48 48"><path d="M14 6 H22 L23 24 L36 30 C41 32 42 38 37 40 L16 40 C12 40 11 37 12 34 Z"/></svg>',
  dodge: '<svg viewBox="0 0 48 48"><path d="M8 30 C14 14 30 10 40 16" class="ln"/><path d="M36 8 L42 17 L31 19 Z"/><path d="M8 38 H26" class="ln"/></svg>',
  throw: '<svg viewBox="0 0 48 48"><path d="M10 38 L32 16" class="ln"/><path d="M28 12 L40 8 L36 20 Z"/><path d="M8 34 L14 40" class="ln"/></svg>',
  take: '<svg viewBox="0 0 48 48"><path d="M14 26 V14 C14 11 18 11 18 14 V24 V10 C18 7 22 7 22 10 V24 V9 C22 6 26 6 26 9 V24 V12 C26 9 30 9 30 12 V30 C30 38 25 42 20 42 C15 42 11 38 9 32 L6 25 C5 22 9 20 11 23 Z"/></svg>',
  pause: '<svg viewBox="0 0 48 48"><rect x="13" y="11" width="7" height="26" rx="1"/><rect x="28" y="11" width="7" height="26" rx="1"/></svg>',
};

export class TouchControls {
  constructor(game, root) {
    this.g = game;
    this.active = false;
    this.stickVec = { x: 0, y: 0, mag: 0 };
    this.stick = { id: null, ox: 0, oy: 0 };
    this.swing = { id: null, lx: 0, ly: 0 };
    this.held = new Map(); // touch id -> button name
    const el = this.el = document.createElement('div');
    el.className = 'touch';
    el.innerHTML = `
      <div class="t-stick"><div class="t-base"></div><div class="t-knob"></div></div>
      <div class="t-swipe"><i></i></div>
      <button class="tb tb-guard" data-btn="guard">${ICONS.guard}<em>GUARD</em></button>
      <button class="tb tb-kick" data-btn="kick">${ICONS.kick}<em>KICK</em></button>
      <button class="tb tb-dodge" data-btn="dodge">${ICONS.dodge}<em>DODGE</em></button>
      <button class="tb tb-throw" data-btn="throw">${ICONS.throw}<em>THROW</em></button>
      <button class="tb tb-take" data-btn="take">${ICONS.take}<em>TAKE</em></button>
      <button class="tb tb-pause" data-btn="pause">${ICONS.pause}</button>`;
    root.appendChild(el);
    this.base = el.querySelector('.t-base');
    this.knob = el.querySelector('.t-knob');
    this.stickEl = el.querySelector('.t-stick');
    this.swipeEl = el.querySelector('.t-swipe');
    this.takeBtn = el.querySelector('.tb-take');
    const opt = { passive: false };
    el.addEventListener('touchstart', (e) => this._start(e), opt);
    el.addEventListener('touchmove', (e) => this._move(e), opt);
    el.addEventListener('touchend', (e) => this._end(e), opt);
    el.addEventListener('touchcancel', (e) => this._end(e), opt);
    // a real touch anywhere switches a hybrid device into touch mode
    window.addEventListener('touchstart', () => this.enable(), { passive: true });
    if (isTouchDevice()) this.enable();
  }

  enable() {
    if (this.active) return;
    this.active = true;
    document.body.classList.add('is-touch');
    this.g.noLock = true;
    this.g.input.stick = this.stickVec;
    this.g.input.touch = true;
    if (this.g.hud) this.g.hud.touch = true;
    if (this.g.onTouchEnabled) this.g.onTouchEnabled();
  }

  _start(e) {
    e.preventDefault();
    const g = this.g, inp = g.input;
    g.audio.init();
    for (const t of e.changedTouches) {
      const btn = t.target.closest && t.target.closest('[data-btn]');
      if (btn) { this._press(btn.dataset.btn, t.identifier, btn); continue; }
      if (t.clientX < window.innerWidth * 0.42) {
        if (this.stick.id !== null) continue;
        this.stick.id = t.identifier;
        this.stick.ox = t.clientX; this.stick.oy = t.clientY;
        this.stickEl.style.transform = `translate(${t.clientX}px, ${t.clientY}px)`;
        this.stickEl.classList.add('on');
        this._setStick(t.clientX, t.clientY);
      } else {
        if (this.swing.id !== null) continue;
        this.swing.id = t.identifier;
        this.swing.lx = t.clientX; this.swing.ly = t.clientY;
        inp.mouse[0] = true;
        inp.mHit[0] = true;
        this.swipeEl.style.transform = `translate(${t.clientX}px, ${t.clientY}px)`;
        this.swipeEl.classList.add('on');
      }
    }
  }

  _move(e) {
    e.preventDefault();
    const inp = this.g.input;
    const k = 1.35 * (window.devicePixelRatio > 2 ? 1.1 : 1);
    for (const t of e.changedTouches) {
      if (t.identifier === this.stick.id) this._setStick(t.clientX, t.clientY);
      else if (t.identifier === this.swing.id) {
        inp.dx += (t.clientX - this.swing.lx) * k;
        inp.dy += (t.clientY - this.swing.ly) * k;
        this.swing.lx = t.clientX; this.swing.ly = t.clientY;
        this.swipeEl.style.transform = `translate(${t.clientX}px, ${t.clientY}px)`;
      }
    }
  }

  _end(e) {
    e.preventDefault();
    const inp = this.g.input;
    for (const t of e.changedTouches) {
      if (t.identifier === this.stick.id) {
        this.stick.id = null;
        this.stickVec.x = this.stickVec.y = this.stickVec.mag = 0;
        this.stickEl.classList.remove('on');
      } else if (t.identifier === this.swing.id) {
        this.swing.id = null;
        inp.mouse[0] = false;
        inp.mUp[0] = true;
        this.swipeEl.classList.remove('on');
      }
      const b = this.held.get(t.identifier);
      if (b) {
        this.held.delete(t.identifier);
        if (b.name === 'guard') inp.mouse[2] = false;
        b.el.classList.remove('down');
      }
    }
  }

  _press(name, id, el) {
    const g = this.g, inp = g.input;
    el.classList.add('down');
    this.held.set(id, { name, el });
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (err) { /* ignore */ }
    if (name === 'guard') { inp.mouse[2] = true; }
    else if (name === 'kick') inp.hits.add('KeyF');
    else if (name === 'dodge') inp.hits.add('Space');
    else if (name === 'throw') inp.hits.add('KeyG');
    else if (name === 'take') inp.hits.add('KeyE');
    else if (name === 'pause') { if (g.playing && !g.paused && !g.player.dead) g.pause(); }
  }

  _setStick(x, y) {
    const R = 58;
    let dx = x - this.stick.ox, dy = y - this.stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      // the base follows the thumb so you never run out of stick
      const over = d - R;
      this.stick.ox += (dx / d) * over; this.stick.oy += (dy / d) * over;
      this.stickEl.style.transform = `translate(${this.stick.ox}px, ${this.stick.oy}px)`;
      dx = x - this.stick.ox; dy = y - this.stick.oy;
    }
    this.stickVec.x = dx / R;
    this.stickVec.y = dy / R;
    this.stickVec.mag = Math.min(1, Math.hypot(dx, dy) / R);
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  /** Called every frame: show the contextual TAKE button and hide controls outside of play. */
  update() {
    if (!this.active) return;
    const g = this.g;
    const show = g.playing && !g.paused && !g.player.dead && !g.menu.open;
    this.el.classList.toggle('hidden', !show);
    this.el.classList.toggle('learned', !!g.profile.data.tutorial.swing);
    const P = g.player;
    const canTake = show && (!!(g.hud.c.prompt && g.hud.c.prompt.includes('<b>')) || (g.offerings.active && g.offerings.aimed && g.offerings.aimed.grp.position.distanceTo(P.pos) < 3.2));
    this.takeBtn.classList.toggle('on', canTake);
    this.el.querySelector('.tb-throw').classList.toggle('off', P.unarmed);
    if (!show) {
      // drop any held input when play stops
      if (this.stick.id !== null || this.swing.id !== null || this.held.size) {
        this.stick.id = this.swing.id = null;
        this.stickVec.x = this.stickVec.y = this.stickVec.mag = 0;
        this.held.clear();
        g.input.mouse[0] = g.input.mouse[2] = false;
        this.stickEl.classList.remove('on');
        this.swipeEl.classList.remove('on');
        for (const b of this.el.querySelectorAll('.down')) b.classList.remove('down');
      }
    }
  }

  vibrate(ms) {
    if (!this.active || !navigator.vibrate) return;
    try { navigator.vibrate(ms); } catch (e) { /* ignore */ }
  }
}
