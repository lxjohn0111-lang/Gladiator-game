import * as THREE from 'three';
import { roman, fmt, clamp } from '../core/utils.js';
import { sigilDataURL } from '../render/textures.js';
import { sigilFor } from '../world/offerings.js';
import { RARITY } from '../game/progression.js';
import { TIERS } from '../game/crowd.js';

const V3 = THREE.Vector3;
const _v = new V3();
const el = (tag, cls, html, parent) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
};

const ARC_LEN = 251.3; // semicircle r=80

export class HUD {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    const h = this.h = el('div', 'hud', null, root);
    h.innerHTML = `
      <div class="hud-tl">
        <div class="plaque">
          <div class="plaque-k">TRIAL</div>
          <div class="plaque-n" id="h-trial">I</div>
          <div class="plaque-foes" id="h-foes"></div>
        </div>
        <div class="decree" id="h-decree"></div>
        <div class="wish" id="h-wish"></div>
      </div>
      <div class="hud-tc">
        <svg class="gauge" viewBox="0 0 200 110">
          <defs>
            <linearGradient id="gg" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stop-color="#5fd0b0"/><stop offset="0.5" stop-color="#e7c16a"/><stop offset="1" stop-color="#ff4a2a"/>
            </linearGradient>
            <filter id="gglow"><feGaussianBlur stdDeviation="2.2"/></filter>
          </defs>
          <path d="M20 100 A80 80 0 0 1 180 100" class="g-track"/>
          <path d="M20 100 A80 80 0 0 1 180 100" class="g-fill-glow" id="h-gfg" filter="url(#gglow)"/>
          <path d="M20 100 A80 80 0 0 1 180 100" class="g-fill" id="h-gf"/>
          <g id="h-ticks"></g>
        </svg>
        <div class="tier"><span id="h-tier">TACITI</span><em id="h-tier-en">the crowd is silent</em></div>
        <div class="mult" id="h-mult">×1</div>
      </div>
      <div class="hud-tr">
        <div class="coins"><i class="coin-ico"></i><span id="h-den">0</span></div>
        <div class="score"><span class="k">GLORIA</span><span id="h-score">0</span></div>
      </div>
      <div class="hud-bl">
        <div class="boons" id="h-boons"></div>
        <div class="bar vita"><div class="lbl">VITA</div><div class="track"><div class="ghost" id="h-hpg"></div><div class="fill" id="h-hp"></div><div class="notches"></div></div><div class="num" id="h-hpn">C</div></div>
        <div class="bar spir"><div class="lbl">SPIRITUS</div><div class="track"><div class="fill" id="h-st"></div></div></div>
      </div>
      <div class="hud-br">
        <div class="wcard"><div class="w-name" id="h-wname">Gladius</div><div class="w-title" id="h-wtitle">Edge of the Legion</div></div>
        <div class="keys"><b>LMB</b> drag swing · click stab <b>RMB</b> guard <b>F</b> kick <b>SPACE</b> dodge <b>G</b> throw <b>E</b> take</div>
      </div>
      <div class="xhair" id="h-x">
        <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="26" class="ring-bg"/><circle cx="60" cy="60" r="26" class="ring" id="h-ring"/>
        <path d="M60 52 L64 60 L60 68 L56 60 Z" class="dot"/></svg>
        <div class="combo" id="h-combo"><span id="h-combo-n"></span><em>ICTUS</em></div>
      </div>
      <div class="threats" id="h-threats"></div>
      <div class="dmg-layer" id="h-dmg"></div>
      <div class="bars-layer" id="h-ebars"></div>
      <div class="feed" id="h-feed"></div>
      <div class="announce" id="h-ann"></div>
      <div class="toast" id="h-toast"></div>
      <div class="bossbar" id="h-boss"><div class="b-name" id="h-bname"></div><div class="b-track"><div class="b-ghost" id="h-bghost"></div><div class="b-fill" id="h-bfill"></div></div><div class="b-title" id="h-btitle"></div></div>
      <div class="prompt" id="h-prompt"></div>
      <div class="hint" id="h-hint"></div>
      <div class="vote" id="h-vote"></div>
      <div class="offer" id="h-offer"></div>
      <div class="ov-blood" id="h-blood"></div>
      <div class="ov-hit" id="h-hitdir"></div>
      <div class="ov-splat" id="h-splat"></div>
      <div class="ov-net" id="h-net"></div>
    `;
    this.$ = (id) => h.querySelector('#' + id);
    const ticks = this.$('h-ticks');
    for (const t of TIERS) {
      if (t.min === 0) continue;
      const a = Math.PI - (t.min / 100) * Math.PI;
      const x1 = 100 + Math.cos(a) * 70, y1 = 100 - Math.sin(a) * 70, x2 = 100 + Math.cos(a) * 92, y2 = 100 - Math.sin(a) * 92;
      ticks.innerHTML += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="g-tick"/>`;
    }
    const notches = h.querySelector('.notches');
    for (let i = 1; i < 10; i++) el('i', null, null, notches).style.left = i * 10 + '%';
    this.dmgPool = [];
    for (let i = 0; i < 24; i++) { const d = el('div', 'dmg', null, this.$('h-dmg')); d.style.display = 'none'; this.dmgPool.push({ el: d, t: 0, pos: new V3(), active: false }); }
    this.threatPool = [];
    for (let i = 0; i < 6; i++) { const d = el('div', 'threat', '<i></i>', this.$('h-threats')); d.style.display = 'none'; this.threatPool.push(d); }
    this.ebarPool = [];
    for (let i = 0; i < 8; i++) { const d = el('div', 'ebar', '<i></i>', this.$('h-ebars')); d.style.display = 'none'; this.ebarPool.push(d); }
    this.feedItems = [];
    this.c = {};
    this.hpGhost = 1;
    this.bossGhost = 1;
    this.hintT = 0;
    this.annT = 0;
    this.toastQ = [];
    this.toastT = 0;
    this.visible = true;
  }

  show(v) { this.visible = v; this.h.style.display = v ? '' : 'none'; }

  _set(key, val, fn) { if (this.c[key] !== val) { this.c[key] = val; fn(val); } }

  setWeapon(W, id) {
    this.$('h-wname').textContent = W.name;
    this.$('h-wtitle').textContent = id === 'fists' ? (this.touch ? 'Find a weapon — tap TAKE near one' : 'Find a weapon — press E near one') : (W.title || '');
  }

  setEnemies(n) {
    this._set('foes', n, (v) => {
      const f = this.$('h-foes');
      f.innerHTML = v > 0 ? `<span class="dag">${'†'.repeat(Math.min(v, 8))}</span>${v > 8 ? '+' : ''} <em>${v} ${v === 1 ? 'foe' : 'foes'}</em>` : '<em>the sand is quiet</em>';
    });
  }

  setNet(on) { this.$('h-net').classList.toggle('on', on); }

  feed(title, sub, color = 'gold', extra = '') {
    const f = this.$('h-feed');
    const it = el('div', 'fi ' + color, `<b>${title}</b><span>${sub}</span>${extra ? `<i>${extra}</i>` : ''}`, null);
    f.prepend(it);
    this.feedItems.unshift({ el: it, t: 0 });
    while (this.feedItems.length > 6) { const o = this.feedItems.pop(); o.el.remove(); }
  }

  hurt(dmg, dir) {
    const b = this.$('h-blood');
    b.style.opacity = Math.min(1, 0.35 + dmg / 40);
    this.bloodT = 0.9;
    if (dir) {
      const P = this.game.player;
      const lx = -dir.dot(P.R), lz = -dir.dot(P.F);
      const ang = Math.atan2(lx, lz);
      const hd = this.$('h-hitdir');
      hd.style.transform = `translate(-50%,-50%) rotate(${ang}rad)`;
      hd.classList.remove('on'); void hd.offsetWidth; hd.classList.add('on');
    }
  }

  splat(kind = 'fruit') {
    const s = this.$('h-splat');
    s.classList.toggle('blood', kind === 'blood');
    s.style.left = (30 + Math.random() * 40) + '%';
    s.style.top = (25 + Math.random() * 40) + '%';
    s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
  }

  damageNumber(pos, dmg, crit, head, echo) {
    if (dmg < 1) return;
    const d = this.dmgPool.find((x) => !x.active) || this.dmgPool[0];
    d.active = true;
    d.t = 0;
    d.pos.copy(pos);
    d.vx = (Math.random() - 0.5) * 60;
    d.el.textContent = roman(Math.round(dmg));
    d.el.className = 'dmg' + (crit ? ' crit' : '') + (head ? ' head' : '') + (echo ? ' echo' : '') + (dmg > 60 ? ' dmg-big' : '');
    d.el.style.display = '';
  }

  crowdTier(t, up) {
    this.$('h-tier').textContent = t.latin;
    this.$('h-tier-en').textContent = 'the crowd is ' + t.en.toLowerCase();
    this.$('h-mult').textContent = '×' + t.mult;
    const tc = this.h.querySelector('.hud-tc');
    tc.dataset.tier = TIERS.indexOf(t);
    if (up && TIERS.indexOf(t) >= 2) {
      tc.classList.remove('pulse'); void tc.offsetWidth; tc.classList.add('pulse');
      this.feed(t.latin, `The crowd is ${t.en.toLowerCase()}! ×${t.mult} denarii`, TIERS.indexOf(t) >= 4 ? 'divine' : 'gold');
    }
  }

  vote(want, enemy) {
    const v = this.$('h-vote');
    if (!want) { v.classList.remove('on'); return; }
    v.innerHTML = `<div class="v-k">THE CROWD DEMANDS</div><div class="thumb ${want === 'death' ? 'down' : 'up'}">${thumbSVG()}</div><div class="v-w">${want === 'death' ? 'IUGULA' : 'MISSIO'}</div><div class="v-s">${want === 'death' ? 'Finish him' : this.touch ? 'Spare him — tap <b>TAKE</b>' : 'Spare him — press <b>E</b>'}</div>`;
    v.classList.add('on');
  }

  showOffering(boon, level = 0) {
    const o = this.$('h-offer');
    if (!boon) { o.classList.remove('on'); return; }
    const R = RARITY[boon.r];
    o.style.setProperty('--rc', R.color);
    o.innerHTML = `<img src="${sigilDataURL(sigilFor(boon.id), 64, R.color)}"/><div><div class="o-god">${boon.god} <span>· ${R.name}</span></div><div class="o-name">${boon.name}${level > 0 ? ` <em>${roman(level + 1)}</em>` : ''}</div><div class="o-desc">${boon.desc}</div><div class="o-k">${this.touch ? 'strike it · or tap TAKE' : 'strike it · or press E'}</div></div>`;
    o.classList.add('on');
  }

  announceTrial(n, decree, wish, boss, phase) {
    const a = this.$('h-ann');
    a.innerHTML = `
      ${phase ? `<div class="a-phase">${phase.name}<em>${phase.sub}</em></div>` : ''}
      <div class="a-k">${boss ? 'TRIAL OF CHAMPIONS' : 'TRIAL'}</div>
      <div class="a-n">${roman(n)}</div>
      ${decree ? `<div class="a-dec"><b>DECREE · ${decree.latin}</b><span>${decree.desc}</span></div>` : ''}
      ${wish ? `<div class="a-wish">The crowd wishes: <b>${wish.text}</b></div>` : ''}`;
    a.classList.remove('on'); void a.offsetWidth; a.classList.add('on');
    this.annT = 3.6;
    this.$('h-trial').textContent = roman(n);
    const d = this.$('h-decree');
    d.innerHTML = decree ? `<b>${decree.latin}</b><span>${decree.name}</span>` : '';
    d.style.display = decree ? '' : 'none';
    this.setWish(wish);
    this.game.audio.stoneSlam();
  }

  setWish(w) {
    const e = this.$('h-wish');
    if (!w) { e.style.display = 'none'; return; }
    e.style.display = '';
    e.className = 'wish' + (w.done ? ' done' : '') + (w.failed ? ' failed' : '');
    const prog = w.need > 1 && !w.done ? ` <em>${w.have}/${w.need}</em>` : '';
    e.innerHTML = `<span class="w-k">VOTUM</span>${w.text}${prog}${w.done ? ' <em>✓</em>' : ''}`;
  }

  trialComplete(n, bonus, boss) {
    const a = this.$('h-ann');
    a.innerHTML = `<div class="a-k">${boss ? 'CHAMPION FALLS' : 'TRIAL ' + roman(n)}</div><div class="a-n vic">VICTORIA</div><div class="a-wish">+${fmt(bonus)} denarii</div>`;
    a.classList.remove('on'); void a.offsetWidth; a.classList.add('on');
    this.annT = 3;
    this.bossBar(null);
  }

  bossBar(e) {
    this.boss = e;
    const b = this.$('h-boss');
    if (!e) { b.classList.remove('on'); return; }
    this.$('h-bname').textContent = e.name;
    this.$('h-btitle').textContent = 'CHAMPION OF THE ARENA · ' + roman(this.game.trial / 5);
    b.classList.add('on');
    this.bossGhost = 1;
  }

  bossIntro(e) {
    const a = this.$('h-ann');
    a.innerHTML = `<div class="a-k">THE EMPEROR PRESENTS</div><div class="a-n boss">${e.name.split(' ')[0]}</div><div class="a-dec"><b>${e.name.split(' ').slice(1).join(' ').toUpperCase()}</b><span>Champion · wielder of the ${e.W.name}</span></div>`;
    a.classList.remove('on'); void a.offsetWidth; a.classList.add('on');
    this.annT = 3.2;
  }

  hint(text, secs = 5) {
    const h = this.$('h-hint');
    h.innerHTML = text;
    h.classList.add('on');
    this.hintT = secs;
  }

  prompt(text) {
    if (text && this.touch) text = text.replace('<b>E</b>', '<b>TAKE</b>').replace('<b>LMB</b> to punch', '<b>TAP</b> to punch');
    this._set('prompt', text || '', (v) => { const p = this.$('h-prompt'); p.innerHTML = v; p.classList.toggle('on', !!v); });
  }

  toast(title, sub, icon) {
    this.toastQ.push({ title, sub, icon });
  }

  setBoons(boons) {
    const b = this.$('h-boons');
    b.innerHTML = '';
    for (const [id, l] of Object.entries(boons)) {
      const def = this.game.boonDefs[id];
      if (!def) continue;
      const d = el('div', 'bi', `<img src="${sigilDataURL(sigilFor(id), 40, RARITY[def.r].color)}"/>${l > 1 ? `<em>${roman(l)}</em>` : ''}`, b);
      d.title = `${def.name}: ${def.desc}`;
    }
  }

  update(dt, realDt) {
    const g = this.game, P = g.player, cam = g.camera;
    const W = g.renderer.w, H = g.renderer.h;
    // vitals
    const hp = clamp(P.hp / P.maxHp, 0, 1);
    this.hpGhost = this.hpGhost > hp ? Math.max(hp, this.hpGhost - realDt * 0.35) : hp;
    this._set('hp', Math.round(hp * 1000), (v) => { this.$('h-hp').style.width = v / 10 + '%'; this.$('h-hpn').textContent = roman(Math.ceil(P.hp)); });
    this._set('hpg', Math.round(this.hpGhost * 1000), (v) => { this.$('h-hpg').style.width = v / 10 + '%'; });
    this._set('st', Math.round((P.st / P.maxSt) * 200), (v) => { this.$('h-st').style.width = v / 2 + '%'; });
    this._set('exh', P.exhausted, (v) => this.h.querySelector('.spir').classList.toggle('exh', v));
    this._set('low', hp < 0.3, (v) => this.h.querySelector('.vita').classList.toggle('low', v));
    // crowd
    const fav = g.crowd.favor / 100;
    this._set('fav', Math.round(fav * 400), (v) => {
      const off = ARC_LEN * (1 - v / 400);
      this.$('h-gf').style.strokeDashoffset = off;
      this.$('h-gfg').style.strokeDashoffset = off;
    });
    if (g.run) {
      this._set('den', Math.floor(g.run.denarii), (v) => { this.$('h-den').textContent = fmt(v); this.h.querySelector('.coins').classList.remove('bump'); void this.h.offsetWidth; this.h.querySelector('.coins').classList.add('bump'); });
      this._set('score', Math.floor(g.run.score), (v) => { this.$('h-score').textContent = fmt(v); });
      this._set('combo', g.combo, (v) => {
        const c = this.$('h-combo');
        c.classList.toggle('on', v >= 2);
        this.$('h-combo-n').textContent = '×' + v;
        if (v >= 2) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      });
    }
    // swing power ring
    const sp = P.unarmed ? 0 : clamp((P.blade.speed - 3) / 15, 0, 1);
    this.ring = (this.ring || 0) + (sp - (this.ring || 0)) * Math.min(1, realDt * 18);
    this._set('ring', Math.round(this.ring * 50), (v) => {
      const r = this.$('h-ring');
      r.style.strokeDashoffset = 163.4 * (1 - v / 50);
      r.style.stroke = v > 38 ? '#ff5a2a' : v > 20 ? '#ffd36a' : '#efe3c8';
    });
    this._set('guard', P.guard, (v) => this.$('h-x').classList.toggle('guard', v));
    // damage numbers
    for (const d of this.dmgPool) {
      if (!d.active) continue;
      d.t += realDt;
      if (d.t > 1.1) { d.active = false; d.el.style.display = 'none'; continue; }
      _v.copy(d.pos).project(cam);
      if (_v.z > 1) { d.el.style.display = 'none'; continue; }
      d.el.style.display = '';
      const x = (_v.x * 0.5 + 0.5) * W + d.vx * d.t, y = (-_v.y * 0.5 + 0.5) * H - d.t * 70 + d.t * d.t * 40;
      const s = d.t < 0.12 ? 0.6 + d.t * 6 : 1.32 - Math.min(0.32, (d.t - 0.12) * 1.2);
      d.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`;
      d.el.style.opacity = d.t > 0.75 ? 1 - (d.t - 0.75) / 0.35 : 1;
    }
    // enemy health bars & threat indicators
    let bi = 0, ti = 0;
    const camInv = _q.copy(P.camQ).invert();
    for (const e of g.enemies) {
      if (!e.alive || e.removed) continue;
      if (!e.boss && g.time - e.lastHit < 4 && bi < this.ebarPool.length) {
        const b = this.ebarPool[bi++];
        _v.copy(e.head).setY(e.head.y + 0.42).project(cam);
        if (_v.z < 1) {
          b.style.display = '';
          b.style.transform = `translate(${(_v.x * 0.5 + 0.5) * W}px,${(-_v.y * 0.5 + 0.5) * H}px) translate(-50%,-50%)`;
          b.firstChild.style.width = clamp(e.hp / e.maxHp, 0, 1) * 100 + '%';
        } else b.style.display = 'none';
      }
      const danger = e.winding || e.striking;
      if (danger && ti < this.threatPool.length && !P.dead) {
        const t = this.threatPool[ti++];
        _v.subVectors(e.pos, P.pos).setY(0).applyQuaternion(camInv);
        const ang = Math.atan2(_v.x, -_v.z);
        const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
        const k = e.striking ? 1 : e.atk ? clamp(e.atk.t, 0, 1) : 0.6;
        t.style.display = d < 7 ? '' : 'none';
        t.style.transform = `translate(-50%,-50%) rotate(${ang}rad)`;
        t.style.opacity = 0.35 + k * 0.65;
        t.classList.toggle('hot', e.striking || k > 0.85);
      }
    }
    for (; bi < this.ebarPool.length; bi++) this.ebarPool[bi].style.display = 'none';
    for (; ti < this.threatPool.length; ti++) this.threatPool[ti].style.display = 'none';
    // boss bar
    if (this.boss) {
      const f = clamp(this.boss.hp / this.boss.maxHp, 0, 1);
      this.bossGhost = this.bossGhost > f ? Math.max(f, this.bossGhost - realDt * 0.25) : f;
      this.$('h-bfill').style.width = f * 100 + '%';
      this.$('h-bghost').style.width = this.bossGhost * 100 + '%';
      this.$('h-boss').classList.toggle('enraged', !!this.boss.enraged);
      if (!this.boss.alive) this.bossBar(null);
    }
    // feed aging
    for (let i = this.feedItems.length - 1; i >= 0; i--) {
      const it = this.feedItems[i];
      it.t += realDt;
      if (it.t > 3.4) it.el.classList.add('out');
      if (it.t > 4) { it.el.remove(); this.feedItems.splice(i, 1); }
    }
    if (this.annT > 0) { this.annT -= realDt; if (this.annT <= 0) this.$('h-ann').classList.remove('on'); }
    if (this.hintT > 0) { this.hintT -= realDt; if (this.hintT <= 0) this.$('h-hint').classList.remove('on'); }
    if (this.bloodT > 0) { this.bloodT -= realDt; this.$('h-blood').style.opacity = Math.max(0, this.bloodT); }
    // toasts
    this.toastT -= realDt;
    if (this.toastT <= 0 && this.toastQ.length) {
      const t = this.toastQ.shift();
      const e = this.$('h-toast');
      e.innerHTML = `${t.icon ? `<img src="${t.icon}"/>` : '<i class="laurel"></i>'}<div><b>${t.title}</b><span>${t.sub}</span></div>`;
      e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
      this.toastT = 3.2;
    }
  }
}

const _q = new THREE.Quaternion();

export function thumbSVG() {
  return `<svg viewBox="0 0 64 64"><path d="M22 58 L22 30 L30 30 L38 8 C42 6 46 9 45 14 L42 26 L56 26 C60 26 62 30 61 34 L56 52 C55 56 52 58 48 58 Z M6 30 L18 30 L18 58 L6 58 Z"/></svg>`;
}
