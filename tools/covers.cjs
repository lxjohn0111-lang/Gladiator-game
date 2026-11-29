// Renders CrazyGames cover images (1920x1080, 800x1200, 800x800) from a staged in-game scene.
// Usage: node tools/covers.cjs <url> <outDir>
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const SIZES = [
  { name: 'cover-landscape-1920x1080.jpg', w: 1920, h: 1080, logo: 150, fov: 70 },
  { name: 'cover-portrait-800x1200.jpg', w: 800, h: 1200, logo: 118, fov: 76 },
  { name: 'cover-square-800x800.jpg', w: 800, h: 800, logo: 112, fov: 72 },
];

(async () => {
  const [url, outDir] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const s of SIZES) {
    const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('PAGEERR', e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__clamor && window.__step && document.querySelector('.loading.done'), null, { timeout: 120000 });
    await page.evaluate(({ fov, logo }) => {
      const g = window.__clamor, C = window.__CL, V = C.V3, P = g.player;
      g.settings.pixel = 3; g.settings.quality = 1; g.settings.fov = fov; g.applySettings();
      g.renderer.dynScale = 1; g.renderer.resize();
      for (const k of Object.keys(g.profile.data.tutorial)) g.profile.data.tutorial[k] = true;
      g.startRun(1);
      g.director.state = 'idle';
      g._clearArena();
      g.atmos.setPhase(1, 0);
      P.pos.set(-0.1, 0, 2.55); P.yaw = 0; P.pitch = 0.13; P.roll = 0; P._updateEye(0);
      P.setWeapon('spatha');
      const champ = new C.Enemy(g, 'champion', { pos: new V(-0.1, 0, 0.7), yaw: 0, state: 'taunt', trial: 10, weapon: 'malleus', name: 'Draxus the Butcher', look: { metal: '#c9a04a', cape: '#6a0e0e', plume: '#b02a1a' } });
      champ.speed = 0; champ.cool = 99; champ.token = false;
      g.enemies.push(champ);
      const side = [['murmillo', -2.6, -1.4], ['retiarius', 2.9, -1.8]];
      for (const [id, x, z] of side) { const e = new C.Enemy(g, id, { pos: new V(x, 0, z), yaw: Math.atan2(-x, 2.5 - z), state: 'taunt', trial: 5 }); e.speed = 0; e.cool = 99; g.enemies.push(e); }
      g.crowd.favor = 96; g.crowd.add(0.1, null);
      g.world.cheer(1.4);
      document.querySelector('.hud').style.display = 'none';
      for (const sel of ['.attract', '.clickov', '.loading', '.touch']) { const el = document.querySelector(sel); if (el) el.style.display = 'none'; }
      const ov = document.createElement('div');
      ov.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:4%;background:linear-gradient(180deg,rgba(10,4,2,0.55),rgba(10,4,2,0) 32%,rgba(10,4,2,0) 75%,rgba(10,4,2,0.45))';
      ov.innerHTML = `<div style="font-family:'Cinzel Decorative',serif;font-weight:900;font-size:${logo}px;line-height:1;letter-spacing:0.06em;color:#e7c16a;text-shadow:0 4px 0 #6a4310,0 10px 0 #2a1605,0 18px 40px rgba(0,0,0,0.85),0 0 60px rgba(255,120,40,0.35)">CLAMOR</div>`;
      document.body.appendChild(ov);
      // let the pose, crowd and fire settle, keep the sword raised
      g.input.mouse[0] = true;
      for (let i = 0; i < 36; i++) {
        if (i < 10) { g.input.dx += 16; g.input.dy += -12; }
        if (champ.state !== 'taunt') champ.setState('taunt');
        window.__step(1 / 30);
      }
      g.particles.sparks(champ.seg.b.clone(), new V(0, 1, 0.3), 30, 1.2);
      g.particles.petals(new V(0, 6, 0), 50);
      for (let i = 0; i < 4; i++) window.__step(1 / 30);
    }, { fov: s.fov, logo: s.logo });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, s.name), type: 'jpeg', quality: 92 });
    console.log('wrote', s.name);
    await page.close();
  }
  await browser.close();
})();
