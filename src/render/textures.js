import * as THREE from 'three';
import { rand, randi, hash } from '../core/utils.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function speckle(g, w, h, n, colors, sMin = 1, sMax = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    const s = rand(sMin, sMax);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

export function sandTexture() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#c9a26b';
  g.fillRect(0, 0, 512, 512);
  // large blotches
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = rand(20, 90);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() < 0.5;
    gr.addColorStop(0, dark ? 'rgba(120,82,45,0.22)' : 'rgba(235,205,150,0.22)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
    }
  }
  // rake lines
  g.globalAlpha = 0.09;
  g.strokeStyle = '#6b4a28';
  for (let i = 0; i < 40; i++) {
    const y = i * 12.8 + rand(-2, 2);
    g.lineWidth = rand(1, 2.5);
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
    g.stroke();
  }
  g.globalAlpha = 1;
  speckle(g, 512, 512, 9000, ['#b08a55', '#d8b783', '#a37a48', '#e6caa0', '#8f6a3f'], 1, 2.2);
  speckle(g, 512, 512, 260, ['#7b6650', '#9d8f80', '#5e4a36'], 2, 4);
  return tex(c, 10);
}

export function stoneTexture(base = '#a08872', mortar = '#4f4034', rows = 6, cols = 4) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = mortar;
  g.fillRect(0, 0, 256, 256);
  const bh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 256 / cols / 2 : 0;
    for (let k = -1; k < cols + 1; k++) {
      const bw = 256 / cols;
      const x = k * bw + off, y = r * bh;
      const v = rand(-22, 22);
      const col = new THREE.Color(base);
      col.offsetHSL(rand(-0.015, 0.015), rand(-0.05, 0.05), v / 255);
      g.fillStyle = '#' + col.getHexString();
      g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      // bevel
      g.fillStyle = 'rgba(255,240,220,0.12)';
      g.fillRect(x + 2, y + 2, bw - 4, 3);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x + 2, y + bh - 6, bw - 4, 4);
      // weathering
      for (let i = 0; i < 40; i++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
        g.fillRect(x + rand(2, bw - 4), y + rand(2, bh - 4), rand(1, 4), rand(1, 4));
      }
      if (Math.random() < 0.25) {
        g.strokeStyle = 'rgba(30,20,15,0.45)';
        g.lineWidth = 1;
        g.beginPath();
        let cx = x + rand(4, bw - 4), cy = y + 3;
        g.moveTo(cx, cy);
        for (let s = 0; s < 4; s++) { cx += rand(-6, 6); cy += bh / 5; g.lineTo(cx, cy); }
        g.stroke();
      }
    }
  }
  return tex(c, 1);
}

export function plasterTexture() {
  // painted podium wall: ochre panel with red band and meander frieze
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#b88a55';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 2500, ['#a87a48', '#c9a06a', '#9a6b3c'], 1, 3);
  g.fillStyle = '#7a1e14';
  g.fillRect(0, 150, 256, 70);
  g.fillStyle = '#5a140e';
  g.fillRect(0, 214, 256, 6);
  g.fillStyle = '#d9b26a';
  g.fillRect(0, 146, 256, 4);
  g.fillRect(0, 220, 256, 4);
  // meander (greek key)
  g.strokeStyle = '#e1c27d';
  g.lineWidth = 4;
  for (let x = 0; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x + 2, 205); g.lineTo(x + 2, 165); g.lineTo(x + 26, 165); g.lineTo(x + 26, 195);
    g.lineTo(x + 12, 195); g.lineTo(x + 12, 178); g.lineTo(x + 18, 178);
    g.stroke();
  }
  // grime at bottom
  const gr = g.createLinearGradient(0, 220, 0, 256);
  gr.addColorStop(0, 'rgba(40,25,15,0)');
  gr.addColorStop(1, 'rgba(40,25,15,0.6)');
  g.fillStyle = gr;
  g.fillRect(0, 220, 256, 36);
  // dried blood splatters on the wall
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(${randi(70, 110)},10,8,${rand(0.2, 0.5)})`;
    const x = rand(0, 256), y = rand(150, 250);
    for (let k = 0; k < 12; k++) {
      g.beginPath();
      g.arc(x + rand(-14, 14), y + rand(-10, 10), rand(1, 5), 0, Math.PI * 2);
      g.fill();
    }
  }
  return tex(c, 1);
}

export function woodTexture() {
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#5a3b22';
  g.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 32) {
    g.fillStyle = `rgb(${randi(80, 110)},${randi(52, 70)},${randi(30, 40)})`;
    g.fillRect(x + 1, 0, 30, 256);
    g.strokeStyle = 'rgba(30,18,10,0.35)';
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      const xx = x + rand(4, 28);
      g.moveTo(xx, 0);
      for (let y = 0; y < 256; y += 16) g.lineTo(xx + Math.sin(y * 0.05 + k) * 2, y);
      g.stroke();
    }
  }
  g.fillStyle = '#2b2a2a';
  g.fillRect(0, 40, 128, 10);
  g.fillRect(0, 200, 128, 10);
  for (let x = 8; x < 128; x += 32) { g.fillStyle = '#777'; g.fillRect(x, 43, 4, 4); g.fillRect(x, 203, 4, 4); }
  return tex(c, 1);
}

export function marbleTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#d8cfc0';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(120,100,90,0.25)';
  for (let i = 0; i < 10; i++) {
    g.lineWidth = rand(0.5, 2);
    g.beginPath();
    let x = rand(0, 128), y = 0;
    g.moveTo(x, y);
    while (y < 128) { x += rand(-8, 8); y += rand(4, 12); g.lineTo(x, y); }
    g.stroke();
  }
  speckle(g, 128, 128, 600, ['#c8bfae', '#e6dfd2'], 1, 2);
  return tex(c, 1);
}

export function clothTexture(base = '#8e1b12', trim = '#e0b75e', sigil = 'eagle') {
  const [c, g] = canvas(128, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.05})`; g.fillRect(0, y, 128, 1); }
  g.fillStyle = trim;
  g.fillRect(6, 0, 4, 256);
  g.fillRect(118, 0, 4, 256);
  g.fillRect(0, 10, 128, 5);
  // fringe/teeth at bottom
  g.fillStyle = trim;
  for (let x = 0; x < 128; x += 16) {
    g.beginPath(); g.moveTo(x, 236); g.lineTo(x + 8, 256); g.lineTo(x + 16, 236); g.fill();
  }
  g.save();
  g.translate(64, 110);
  drawSigil(g, sigil, 42, trim);
  g.restore();
  return tex(c, 1);
}

export function drawSigil(g, kind, s, color = '#e0b75e', width = 0) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = width || Math.max(2, s * 0.09);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const L = (pts, close = false) => {
    g.beginPath();
    g.moveTo(pts[0][0] * s, pts[0][1] * s);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * s, pts[i][1] * s);
    if (close) g.closePath();
    g.stroke();
  };
  const C = (x, y, r, fill = false) => { g.beginPath(); g.arc(x * s, y * s, r * s, 0, Math.PI * 2); fill ? g.fill() : g.stroke(); };
  const F = (pts) => { g.beginPath(); g.moveTo(pts[0][0] * s, pts[0][1] * s); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * s, pts[i][1] * s); g.closePath(); g.fill(); };
  switch (kind) {
    case 'eagle':
      F([[0, -0.75], [0.15, -0.45], [0.95, -0.6], [0.55, -0.2], [0.85, -0.05], [0.3, 0.05], [0.2, 0.6], [0, 0.4], [-0.2, 0.6], [-0.3, 0.05], [-0.85, -0.05], [-0.55, -0.2], [-0.95, -0.6], [-0.15, -0.45]]);
      C(0, 0.85, 0.12, true);
      break;
    case 'mars': C(0, 0.15, 0.45); L([[0.3, -0.2], [0.85, -0.8]]); L([[0.5, -0.8], [0.85, -0.8], [0.85, -0.45]]); break;
    case 'vulcan': F([[0, -0.9], [0.35, -0.2], [0.2, -0.3], [0.45, 0.4], [0, 0.85], [-0.45, 0.4], [-0.2, -0.3], [-0.35, -0.2]]); break;
    case 'mercury': L([[0, -0.8], [0, 0.9]]); L([[-0.6, -0.55], [0, -0.3], [0.6, -0.55]]); L([[-0.35, 0.1], [0.35, 0.4]]); L([[0.35, 0.1], [-0.35, 0.4]]); C(0, -0.85, 0.12, true); break;
    case 'jupiter': F([[0.2, -0.95], [-0.4, 0.05], [0, 0.05], [-0.25, 0.95], [0.45, -0.15], [0.05, -0.15], [0.35, -0.95]]); break;
    case 'minerva': C(0, 0, 0.8); C(0, 0, 0.5); C(-0.18, -0.08, 0.1, true); C(0.18, -0.08, 0.1, true); L([[-0.15, 0.25], [0, 0.32], [0.15, 0.25]]); break;
    case 'bacchus': L([[-0.5, -0.6], [0.5, -0.6], [0.3, 0], [-0.3, 0], [-0.5, -0.6]]); L([[0, 0], [0, 0.6]]); L([[-0.35, 0.65], [0.35, 0.65]]); C(-0.15, -0.85, 0.12, true); C(0.15, -0.85, 0.12, true); break;
    case 'pluto': C(0, -0.45, 0.32); L([[0, -0.13], [0, 0.9]]); L([[0, 0.55], [0.3, 0.55]]); L([[0, 0.78], [0.25, 0.78]]); break;
    case 'diana': g.beginPath(); g.arc(0, 0, 0.75 * s, -1.2, 1.2); g.stroke(); g.beginPath(); g.arc(0.35 * s, 0, 0.65 * s, -1.25, 1.25); g.stroke(); L([[-0.9, 0], [0.6, 0]]); L([[0.35, -0.2], [0.65, 0], [0.35, 0.2]]); break;
    case 'neptune': L([[0, -0.3], [0, 0.95]]); L([[-0.5, -0.85], [-0.5, -0.3], [0.5, -0.3], [0.5, -0.85]]); L([[0, -0.3], [0, -0.95]]); L([[-0.6, -0.7], [-0.5, -0.85], [-0.4, -0.7]]); L([[0.4, -0.7], [0.5, -0.85], [0.6, -0.7]]); break;
    case 'apollo': C(0, 0, 0.35, true); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; L([[Math.cos(a) * 0.5, Math.sin(a) * 0.5], [Math.cos(a) * (i % 2 ? 0.75 : 0.9), Math.sin(a) * (i % 2 ? 0.75 : 0.9)]]); } break;
    case 'fortuna': C(0, 0, 0.75); C(0, 0, 0.15, true); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; L([[Math.cos(a) * 0.15, Math.sin(a) * 0.15], [Math.cos(a) * 0.75, Math.sin(a) * 0.75]]); } break;
    case 'saturn': g.beginPath(); g.arc(0.1 * s, -0.2 * s, 0.55 * s, Math.PI * 0.9, Math.PI * 2.1); g.stroke(); L([[0.1, -0.2], [-0.35, 0.9]]); break;
    case 'hercules': F([[-0.15, 0.9], [0.15, 0.9], [0.4, -0.5], [0.2, -0.9], [-0.2, -0.9], [-0.4, -0.5]]); g.fillStyle = 'rgba(0,0,0,0.45)'; C(-0.1, -0.5, 0.08, true); C(0.12, -0.2, 0.08, true); C(-0.05, 0.15, 0.07, true); g.fillStyle = color; break;
    case 'mors': C(0, -0.2, 0.6); F([[-0.3, 0.35], [0.3, 0.35], [0.25, 0.8], [-0.25, 0.8]]); g.fillStyle = 'rgba(0,0,0,0.85)'; C(-0.22, -0.2, 0.16, true); C(0.22, -0.2, 0.16, true); g.fillStyle = color; break;
    case 'nemesis': L([[0, -0.8], [0, 0.8]]); L([[-0.7, -0.5], [0.7, -0.5]]); L([[-0.7, -0.5], [-0.9, 0.1], [-0.5, 0.1], [-0.7, -0.5]]); L([[0.7, -0.5], [0.5, 0.1], [0.9, 0.1], [0.7, -0.5]]); L([[-0.35, 0.8], [0.35, 0.8]]); break;
    case 'fama': F([[-0.8, -0.15], [0.2, -0.3], [0.8, -0.7], [0.8, 0.7], [0.2, 0.3], [-0.8, 0.15]]); break;
    case 'ceres': L([[0, 0.9], [0, -0.8]]); for (let i = 0; i < 4; i++) { const y = -0.6 + i * 0.3; L([[0, y + 0.15], [-0.35, y - 0.1]]); L([[0, y + 0.15], [0.35, y - 0.1]]); } break;
    case 'aeolus': for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(-0.2 * s, (-0.5 + i * 0.5) * s, 0.25 * s, Math.PI, Math.PI * 2.6); g.stroke(); L([[-0.45, -0.5 + i * 0.5], [0.85, -0.5 + i * 0.5]]); } break;
    case 'vesta': F([[0, -0.95], [0.4, -0.1], [0.25, 0.3], [0, 0.1], [-0.25, 0.3], [-0.4, -0.1]]); L([[-0.6, 0.55], [0.6, 0.55]]); L([[-0.4, 0.85], [0.4, 0.85]]); break;
    case 'pollux': for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2, b = a + Math.PI / 5; L([[Math.cos(a) * 0.9, Math.sin(a) * 0.9], [Math.cos(b) * 0.38, Math.sin(b) * 0.38], [Math.cos(a + Math.PI * 0.4) * 0.9, Math.sin(a + Math.PI * 0.4) * 0.9]]); } break;
    case 'janus': C(-0.25, 0, 0.45); C(0.25, 0, 0.45); break;
    case 'laurel':
      for (const sd of [-1, 1]) {
        g.beginPath(); g.arc(0, 0.1 * s, 0.7 * s, sd < 0 ? Math.PI * 0.55 : Math.PI * 0.45, sd < 0 ? Math.PI * 1.35 : -Math.PI * 0.35, sd > 0); g.stroke();
        for (let i = 0; i < 5; i++) {
          const a = (sd < 0 ? Math.PI * 0.65 : Math.PI * 0.35) + sd * -i * 0.32;
          const x = Math.cos(a) * 0.7, y = 0.1 + Math.sin(a) * 0.7;
          g.beginPath(); g.ellipse(x * s, y * s, 0.16 * s, 0.07 * s, a + sd * 0.9, 0, Math.PI * 2); g.fill();
        }
      }
      break;
    default: C(0, 0, 0.6);
  }
}

export function sigilDataURL(kind, size = 64, color = '#e7c16a', bg = null) {
  const [c, g] = canvas(size, size);
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, size, size); }
  g.translate(size / 2, size / 2);
  drawSigil(g, kind, size * 0.38, color);
  return c.toDataURL();
}

export function tabletTexture(kind, color = '#f2c35e') {
  const [c, g] = canvas(256, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#5d544b');
  gr.addColorStop(1, '#3a332d');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 1600, ['#6b6157', '#2f2925', '#4a423a'], 1, 3);
  g.strokeStyle = '#2a231e';
  g.lineWidth = 10;
  g.strokeRect(10, 10, 236, 236);
  g.strokeStyle = '#8a7a66';
  g.lineWidth = 2;
  g.strokeRect(20, 20, 216, 216);
  g.save();
  g.translate(128, 128);
  g.shadowColor = color;
  g.shadowBlur = 18;
  drawSigil(g, kind, 70, color, 10);
  g.restore();
  const t = tex(c, 1);
  return t;
}

export function bloodSplatTexture() {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  const blob = (x, y, r, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(120,8,6,${a})`);
    gr.addColorStop(0.7, `rgba(90,4,4,${a * 0.9})`);
    gr.addColorStop(1, 'rgba(60,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  blob(64, 64, 34, 0.95);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2, d = rand(20, 50);
    blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rand(3, 11), 0.9);
  }
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, d = rand(30, 62);
    g.fillStyle = 'rgba(100,6,5,0.9)';
    g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rand(0.8, 2.5), 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shieldTexture(base = '#8e1b12', trim = '#d8a64a', kind = 'scutum') {
  const [c, g] = canvas(128, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 256);
  speckle(g, 128, 256, 900, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.05)'], 1, 3);
  g.strokeStyle = trim;
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 248);
  g.lineWidth = 5;
  if (kind === 'scutum') {
    // wings & lightning motif
    g.save(); g.translate(64, 128); drawSigil(g, 'jupiter', 34, trim); g.restore();
    g.beginPath(); g.moveTo(20, 60); g.quadraticCurveTo(64, 20, 108, 60); g.stroke();
    g.beginPath(); g.moveTo(20, 196); g.quadraticCurveTo(64, 236, 108, 196); g.stroke();
  } else {
    g.save(); g.translate(64, 128); drawSigil(g, 'apollo', 40, trim); g.restore();
  }
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function velariumTexture(a = '#d9c9a8', b = '#9e2a1c') {
  const [c, g] = canvas(64, 64);
  for (let x = 0; x < 64; x += 16) { g.fillStyle = (x / 16) % 2 ? a : b; g.fillRect(x, 0, 16, 64); }
  speckle(g, 64, 64, 300, ['rgba(0,0,0,0.08)'], 1, 2);
  return tex(c, 1);
}

export function noiseValue(x, y) {
  // cheap value noise for vertex jitter
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (a, b) => hash(a * 57 + b * 131);
  const s = (t) => t * t * (3 - 2 * t);
  const v00 = h(xi, yi), v10 = h(xi + 1, yi), v01 = h(xi, yi + 1), v11 = h(xi + 1, yi + 1);
  return (v00 * (1 - s(xf)) + v10 * s(xf)) * (1 - s(yf)) + (v01 * (1 - s(xf)) + v11 * s(xf)) * s(yf);
}
