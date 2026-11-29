import * as THREE from 'three';
import { WEAPONS, SHOP_ORDER, buildWeapon, weaponStats } from '../actors/weapons.js';
import { UPGRADES, upgradeCost, FEATS, rankOf, rankName, rankFame, BOON, RARITY } from '../game/progression.js';
import { roman, fmt, clamp } from '../core/utils.js';
import { sigilDataURL } from '../render/textures.js';
import { sigilFor } from '../world/offerings.js';

const PIXEL_NAMES = ['Retro', 'Classic', 'Fine', 'Crisp', 'Native'];
const GORE_NAMES = ['Off', 'Reduced', 'Full'];

export class Menu {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.el = document.createElement('div');
    this.el.className = 'menu';
    root.appendChild(this.el);
    this.tab = 'arena';
    this.mode = 'pause';
    this.icons = {};
    this.open = false;
    this.el.addEventListener('click', (e) => this._click(e));
    this.el.addEventListener('input', (e) => this._input(e));
    this.el.addEventListener('mouseover', (e) => { if (e.target.closest('button')) this.game.audio.ui('hover'); });
  }

  weaponIcon(id) {
    if (this.icons[id]) return this.icons[id];
    try {
      const r = this.game.renderer.r;
      const S = 128;
      const rt = new THREE.WebGLRenderTarget(S, S);
      const scene = new THREE.Scene();
      const w = buildWeapon(id);
      const box = new THREE.Box3().setFromObject(w);
      const c = box.getCenter(new THREE.Vector3());
      w.position.sub(c);
      const grp = new THREE.Group();
      grp.add(w);
      grp.rotation.z = -Math.PI / 4;
      grp.rotation.y = 0.35;
      scene.add(grp);
      scene.add(new THREE.HemisphereLight(0xfff0dd, 0x332211, 2.2));
      const dl = new THREE.DirectionalLight(0xffffff, 3);
      dl.position.set(1, 2, 3);
      scene.add(dl);
      const size = box.getSize(new THREE.Vector3());
      const ext = Math.max(size.x, size.y, size.z) * 0.42;
      const cam = new THREE.OrthographicCamera(-ext, ext, ext, -ext, -10, 10);
      cam.position.z = 5;
      r.setRenderTarget(rt);
      r.setClearColor(0x000000, 0);
      r.clear();
      r.render(scene, cam);
      const px = new Uint8Array(S * S * 4);
      r.readRenderTargetPixels(rt, 0, 0, S, S, px);
      r.setRenderTarget(null);
      r.setClearColor(0x000000, 1);
      const cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const g = cv.getContext('2d');
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const si = ((S - 1 - y) * S + x) * 4, di = (y * S + x) * 4;
        for (let k = 0; k < 3; k++) img.data[di + k] = Math.round(Math.pow(px[si + k] / 255, 1 / 2.2) * 255);
        img.data[di + 3] = px[si + 3];
      }
      g.putImageData(img, 0, 0);
      this.icons[id] = cv.toDataURL();
      rt.dispose();
    } catch (e) { this.icons[id] = ''; }
    return this.icons[id];
  }

  show(mode, summary) {
    this.mode = mode;
    this.summary = summary || this.summary;
    if (mode === 'death') this.tab = 'arena';
    if (mode === 'pause' && this.tab === 'arena') this.tab = 'arena';
    this.open = true;
    this.el.classList.add('on');
    this.el.classList.toggle('death', mode === 'death');
    this.render();
  }

  hide() {
    this.open = false;
    this.el.classList.remove('on');
  }

  _header() {
    const p = this.game.profile.data;
    const r = rankOf(p.fame);
    const f0 = rankFame(r), f1 = rankFame(r + 1);
    const k = clamp((p.fame - f0) / (f1 - f0), 0, 1);
    return `<div class="m-head">
      <div class="m-rank"><div class="m-rn">${roman(r)}</div><div><div class="m-rname">${rankName(r)}</div><div class="m-fame"><i style="width:${k * 100}%"></i></div><div class="m-fk">FAMA ${fmt(p.fame)} / ${fmt(f1)}</div></div></div>
      <div class="m-logo">CLAMOR<em>the lanista's ledger</em></div>
      <div class="m-den"><i class="coin-ico"></i>${fmt(p.denarii)}</div>
    </div>`;
  }

  _tabs() {
    const T = [['arena', this.mode === 'death' ? 'MORS' : 'ARENA'], ['armory', 'ARMAMENTARIUM'], ['training', 'LUDUS'], ['feats', 'GESTA'], ['settings', 'OPTIONES']];
    return `<div class="m-tabs">${T.map(([id, n]) => `<button class="tab ${this.tab === id ? 'act' : ''}" data-tab="${id}">${n}</button>`).join('')}</div>`;
  }

  render() {
    const body = this.tab === 'arena' ? this._arena() : this.tab === 'armory' ? this._armory() : this.tab === 'training' ? this._training() : this.tab === 'feats' ? this._feats() : this._settings();
    this.el.innerHTML = `<div class="m-wrap">${this._header()}${this._tabs()}<div class="m-body">${body}</div>
      <div class="m-foot">${this.mode === 'death' ? `<button class="big go" data-act="restart">RISE AGAIN<em>return to the sand</em></button>` : `<button class="big go" data-act="resume">RESUME<em>back to the fight</em></button>`}</div></div>`;
  }

  _arena() {
    const g = this.game, p = g.profile.data;
    if (this.mode === 'pause') {
      const run = g.run;
      const boons = Object.entries(run.boons).map(([id, l]) => `<div class="mb"><img src="${sigilDataURL(sigilFor(id), 40, RARITY[BOON[id].r].color)}"/><div><b>${BOON[id].name}${l > 1 ? ' ' + roman(l) : ''}</b><span>${BOON[id].desc}</span></div></div>`).join('');
      return `<div class="m-pause">
        <div class="m-big">INTERMISSIO</div>
        <div class="m-sub">The crowd holds its breath. Trial ${roman(run.trial)} awaits.</div>
        <div class="m-stats">
          ${stat('TRIAL', roman(run.trial))}${stat('FOES SLAIN', run.kills)}${stat('HEADS TAKEN', run.decaps)}${stat('DENARII', fmt(run.denarii))}${stat('GLORIA', fmt(run.score))}
        </div>
        <div class="m-h">BLESSINGS OF THIS FIGHT</div>
        <div class="m-boons">${boons || '<em class="m-none">No blessings yet — clear a trial to earn one.</em>'}</div>
        <div class="m-row"><button class="ghost" data-act="abandon">Abandon fight</button></div>
        ${controls()}
      </div>`;
    }
    const s = this.summary || {};
    const newRec = s.newBest ? '<div class="m-rec">NEW RECORD</div>' : '';
    const starts = [1, 6, 11, 16, 21].filter((t) => t === 1 || p.stats.bestTrial >= t);
    return `<div class="m-death">
      <div class="m-big blood">MORTUUS ES</div>
      <div class="m-sub">${s.killer ? `Slain by ${s.killer} in Trial ${roman(s.trial)}` : `Fell in Trial ${roman(s.trial || 1)}`}</div>
      ${newRec}
      <div class="m-stats">
        ${stat('TRIAL', roman(s.trial || 1))}${stat('FOES SLAIN', s.kills || 0)}${stat('HEADS', s.decaps || 0)}${stat('PARRIES', s.parries || 0)}${stat('BEST COMBO', s.combo || 0)}${stat('GLORIA', fmt(s.score || 0))}
      </div>
      <div class="m-spoils">
        <div class="sp"><span>DENARII EARNED</span><b><i class="coin-ico"></i>${fmt(s.denarii || 0)}${s.doubled ? ' <em>×2</em>' : ''}</b></div>
        <div class="sp"><span>FAMA GAINED</span><b>+${fmt(s.fame || 0)}</b></div>
        ${s.rankUp ? `<div class="sp rank"><span>RANK ATTAINED</span><b>${roman(s.rankUp)} · ${rankName(s.rankUp)}</b></div>` : ''}
      </div>
      <div class="m-row ads">
        ${!s.revived && s.canRevive ? `<button class="ad" data-act="revive"><i class="play"></i>REVIVE<em>watch an ad · continue Trial ${roman(s.trial)}</em></button>` : ''}
        ${!s.doubled ? `<button class="ad" data-act="double"><i class="play"></i>DOUBLE SPOILS<em>watch an ad · +${fmt(s.denarii || 0)} denarii</em></button>` : ''}
      </div>
      ${starts.length > 1 ? `<div class="m-h">BEGIN AT</div><div class="m-row starts">${starts.map((t) => `<button class="start ${(this.startAt || 1) === t ? 'act' : ''}" data-start="${t}">TRIAL ${roman(t)}${t > 1 ? `<em>+${fmt(startBonus(t))} denarii on arrival</em>` : '<em>from the beginning</em>'}</button>`).join('')}</div>` : ''}
      <div class="m-tip">${tip()}</div>
    </div>`;
  }

  _armory() {
    const p = this.game.profile.data;
    const r = rankOf(p.fame);
    const cards = SHOP_ORDER.map((id) => {
      const W = WEAPONS[id];
      const owned = !!p.owned[id];
      const eq = p.equipped === id;
      const locked = !owned && r < W.rank;
      const st = weaponStats(id);
      const bar = (n, v) => `<div class="st"><span>${n}</span><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`;
      let btn;
      if (eq) btn = '<button class="eq" disabled>EQUIPPED</button>';
      else if (owned) btn = `<button data-equip="${id}">EQUIP</button>`;
      else if (locked) btn = `<button disabled class="lock">RANK ${roman(W.rank)}</button>`;
      else btn = `<button data-buy="${id}" class="${p.denarii >= W.price ? 'buy' : 'cant'}"><i class="coin-ico"></i>${fmt(W.price)}</button>`;
      return `<div class="wc ${eq ? 'eq' : ''} ${locked ? 'locked' : ''}">
        <div class="wi"><img src="${this.weaponIcon(id)}"/></div>
        <div class="wn">${W.name}<em>${W.title}</em></div>
        <div class="wd">${W.desc}</div>
        <div class="wst">${bar('DAMAGE', st.damage)}${bar('SPEED', st.speed)}${bar('REACH', st.reach)}${bar('WEIGHT', st.weight)}</div>
        <div class="wt">${W.two ? 'TWO-HANDED · ' : ''}${W.kind === 'cut' ? 'CUTS' : W.kind === 'blunt' ? 'CRUSHES' : 'PIERCES'}</div>
        ${btn}
      </div>`;
    }).join('');
    return `<div class="m-armory"><div class="m-note">The weapon you carry into the next fight. Gifts from the crowd and the dead can be taken mid-fight with <b>E</b>.</div><div class="wgrid">${cards}</div></div>`;
  }

  _training() {
    const p = this.game.profile.data;
    const rows = UPGRADES.map((u) => {
      const l = p.upgrades[u.id] || 0;
      const max = l >= u.max;
      const cost = upgradeCost(u, l);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
      return `<div class="up"><div class="ul">${u.latin}</div><div class="ub"><b>${u.name}</b><span>${u.desc}</span><div class="pips">${pips}</div></div>
        ${max ? '<button disabled class="eq">MASTERED</button>' : `<button data-up="${u.id}" class="${p.denarii >= cost ? 'buy' : 'cant'}"><i class="coin-ico"></i>${fmt(cost)}</button>`}</div>`;
    }).join('');
    return `<div class="m-train"><div class="m-note">Training at the ludus is permanent. Every denarius you bleed for makes you stronger.</div>${rows}</div>`;
  }

  _feats() {
    const p = this.game.profile.data;
    const done = FEATS.filter((f) => p.feats[f.id]).length;
    const rows = FEATS.map((f) => `<div class="ft ${p.feats[f.id] ? 'done' : ''}"><i class="laurel"></i><div><b>${f.name}</b><span>${f.desc}</span></div><em>${p.feats[f.id] ? 'CLAIMED' : `<i class="coin-ico"></i>${fmt(f.reward)}`}</em></div>`).join('');
    const s = p.stats;
    return `<div class="m-feats"><div class="m-note">${done} of ${FEATS.length} deeds remembered. Best trial: <b>${roman(s.bestTrial || 0)}</b> · Foes slain: <b>${fmt(s.kills)}</b> · Heads: <b>${fmt(s.decaps)}</b> · Champions: <b>${s.bossKills}</b></div><div class="fgrid">${rows}</div></div>`;
  }

  _settings() {
    const s = this.game.settings;
    const sl = (id, label, min, max, step, val, fmtv) => `<label class="sl"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-set="${id}"/><em id="sv-${id}">${fmtv(val)}</em></label>`;
    const pct = (v) => Math.round(v * 100) + '%';
    return `<div class="m-set">
      ${sl('sens', 'Mouse sensitivity', 0.3, 2.5, 0.05, s.sens, (v) => (+v).toFixed(2))}
      ${sl('fov', 'Field of view', 70, 105, 1, s.fov, (v) => v + '°')}
      ${sl('vol', 'Master volume', 0, 1, 0.05, s.vol, pct)}
      ${sl('music', 'War drums', 0, 1, 0.05, s.music, pct)}
      ${sl('sfx', 'Effects & crowd', 0, 1, 0.05, s.sfx, pct)}
      ${sl('shake', 'Screen shake', 0, 1.5, 0.05, s.shake, pct)}
      ${sl('pixel', 'Pixel size', 0, 4, 1, s.pixel, (v) => PIXEL_NAMES[v])}
      ${sl('gore', 'Blood & dismemberment', 0, 2, 1, s.gore, (v) => GORE_NAMES[v])}
      ${sl('quality', 'Shadows & effects', 0, 1, 1, s.quality, (v) => (+v ? 'High' : 'Low'))}
      <label class="sl tog"><span>Invert mouse Y</span><button data-act="invert" class="${s.invertY ? 'act' : ''}">${s.invertY ? 'ON' : 'OFF'}</button></label>
      <div class="m-row"><button class="ghost" data-act="reset">Erase all progress</button></div>
      ${controls()}
    </div>`;
  }

  _input(e) {
    const t = e.target;
    const id = t.dataset.set;
    if (!id) return;
    const g = this.game;
    const v = parseFloat(t.value);
    g.settings[id] = id === 'pixel' || id === 'gore' || id === 'quality' || id === 'fov' ? Math.round(v) : v;
    const fmtMap = { sens: (x) => (+x).toFixed(2), fov: (x) => x + '°', pixel: (x) => PIXEL_NAMES[x], gore: (x) => GORE_NAMES[x], quality: (x) => (+x ? 'High' : 'Low') };
    const lab = this.el.querySelector('#sv-' + id);
    if (lab) lab.textContent = (fmtMap[id] || ((x) => Math.round(x * 100) + '%'))(g.settings[id]);
    g.applySettings();
    g.profile.save();
  }

  async _click(e) {
    const g = this.game, p = g.profile.data;
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    g.audio.init();
    if (b.dataset.tab) { this.tab = b.dataset.tab; g.audio.ui('click'); this.render(); return; }
    if (b.dataset.start) { this.startAt = +b.dataset.start; g.audio.ui('click'); this.render(); return; }
    if (b.dataset.equip) { p.equipped = b.dataset.equip; g.profile.save(true); g.audio.ui('click'); if (this.mode === 'pause' && !g.player.dead) g.player.setWeapon(p.equipped); this.render(); return; }
    if (b.dataset.buy) {
      const W = WEAPONS[b.dataset.buy];
      if (p.denarii >= W.price) {
        p.denarii -= W.price; p.owned[b.dataset.buy] = true; p.equipped = b.dataset.buy;
        g.profile.save(true); g.audio.ui('buy');
        if (this.mode === 'pause' && !g.player.dead) g.player.setWeapon(p.equipped);
      } else g.audio.ui('deny');
      this.render();
      return;
    }
    if (b.dataset.up) {
      const u = UPGRADES.find((x) => x.id === b.dataset.up);
      const l = p.upgrades[u.id] || 0;
      const cost = upgradeCost(u, l);
      if (p.denarii >= cost && l < u.max) {
        p.denarii -= cost; p.upgrades[u.id] = l + 1;
        g.profile.save(true); g.audio.ui('buy');
        g.recomputeMods(true);
      } else g.audio.ui('deny');
      this.render();
      return;
    }
    const act = b.dataset.act;
    g.audio.ui('click');
    if (act === 'resume') g.resume();
    else if (act === 'restart') g.restart(this.startAt || 1);
    else if (act === 'abandon') { if (b.dataset.confirm) g.abandon(); else { b.dataset.confirm = '1'; b.textContent = 'Click again to abandon'; } }
    else if (act === 'invert') { g.settings.invertY = !g.settings.invertY; g.profile.save(); this.render(); }
    else if (act === 'reset') { if (b.dataset.confirm) { g.profile.reset(); g.settings = g.profile.data.settings; g.applySettings(); this.render(); } else { b.dataset.confirm = '1'; b.textContent = 'Click again — this cannot be undone'; } }
    else if (act === 'revive') {
      b.disabled = true;
      const r = await g.rewarded();
      if (r) g.revive(); else { b.textContent = 'No ad available right now'; }
    } else if (act === 'double') {
      b.disabled = true;
      const r = await g.rewarded();
      if (r && this.summary && !this.summary.doubled) {
        this.summary.doubled = true;
        p.denarii += this.summary.denarii;
        p.stats.totalDenarii += this.summary.denarii;
        g.profile.save(true);
        g.audio.ui('buy');
        this.render();
      } else if (!r) b.textContent = 'No ad available right now';
    }
  }
}

export const startBonus = (t) => (t - 1) * 120;

function stat(k, v) { return `<div class="ms"><span>${k}</span><b>${v}</b></div>`; }

function controls() {
  if (document.body.classList.contains('is-touch')) {
    return `<div class="m-ctrl">
    <div><b>LEFT THUMB</b> move — push to the edge to sprint</div>
    <div><b>SWIPE ON THE RIGHT</b> swing your blade — faster swipes hit harder; keep dragging to turn</div>
    <div><b>TAP THE RIGHT SIDE</b> thrust · <b>HOLD GUARD</b> block (tap just before a blow to PARRY)</div>
    <div><b>KICK</b> into the spikes · <b>DODGE</b> · <b>THROW</b> your weapon · <b>TAKE</b> weapons, blessings, mercy</div>
    <div>Play in <b>landscape</b>. Raise <b>Shadows &amp; effects</b> in Options if your device runs smoothly.</div>
  </div>`;
  }
  return `<div class="m-ctrl">
    <div><b>W A S D</b> move · <b>SHIFT</b> sprint</div>
    <div><b>HOLD LMB + MOVE MOUSE</b> swing your blade — faster sweeps hit harder</div>
    <div><b>CLICK LMB</b> thrust · <b>HOLD RMB</b> guard (tap just before a blow to PARRY)</div>
    <div><b>F</b> kick (into the spikes!) · <b>SPACE</b> dodge · <b>G</b> throw weapon · <b>E</b> take / show mercy</div>
    <div><b>ESC</b> pause · <b>M</b> mute</div>
  </div>`;
}

const TIPS = [
  'Faster sweeps make your blade hit harder. Watch the ring around your aim.',
  'Tap guard right before a blow lands to PARRY — the attacker staggers, wide open.',
  'Kick foes into the spiked walls for an instant, crowd-pleasing kill.',
  'Shieldbearers block from the front. Kick their shield aside or strike their legs.',
  'A bored crowd throws rotten fruit. Keep the show going!',
  'When a foe begs, look to the crowd: thumbs down — finish him; thumbs up — spare him.',
  'Thrown weapons hit very hard. Pick up whatever falls.',
  'The day wears on every five trials — and Champions wait at each turning of the sun.',
  'Glinting steel means a blow is coming. Red marks around your aim show where from.',
  'Decapitations, impalements and parries make the crowd roar — and pay ×3 denarii at DIVINI.',
];
function tip() { return 'Lanista\'s counsel: ' + TIPS[Math.floor(Math.random() * TIPS.length)]; }
