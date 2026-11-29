// Renders the scripted trailer frame by frame and encodes an MP4 with ffmpeg.
// Usage: node tools/record-trailer.cjs <url> <width> <height> <out.mp4> [pixelSetting] [everyNth]
// Needs a running server for <url> (e.g. `npx vite preview`) and Playwright's Chromium.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const [url, w, h, out, pixel = '2', nth = '1'] = process.argv.slice(2);
  const W = +w, H = +h;
  const frames = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'clamor-frames-'));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.text().startsWith('[trailer]')) console.log(m.text()); });
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__clamor && window.__step && document.querySelector('.loading.done'), null, { timeout: 120000 });
  await page.evaluate((px) => {
    const g = window.__clamor;
    g.settings.pixel = px; g.settings.quality = 1; g.settings.shake = 1; g.settings.fov = 82;
    g.applySettings();
    g.renderer.dynScale = 1; g.renderer.resize();
  }, +pixel);
  await page.addScriptTag({ path: path.join(__dirname, 'trailer.js') });
  await page.waitForTimeout(500);
  const total = await page.evaluate(() => window.__trailer.TOTAL);
  const t0 = Date.now();
  let n = 0;
  for (let f = 0; f < total; f++) {
    await page.evaluate((i) => window.__trailer.frame(i), f);
    if (f % +nth === 0) {
      await page.screenshot({ path: path.join(frames, String(n).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93 });
      n++;
    }
    if (f % 30 === 0) console.log(`frame ${f}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close();
  const fps = 30 / +nth;
  // two-pass 12 Mbps keeps an 18 s 1080p clip around 27 MB (CrazyGames allows up to 50 MB);
  // the game's grain and dithering make constant-quality encodes balloon past the limit
  const enc = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', '12M', '-maxrate', '16M', '-bufsize', '24M', '-an'];
  const src = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(frames, '%04d.jpg')];
  const passlog = path.join(frames, 'pass');
  execFileSync('ffmpeg', [...src, ...enc, '-pass', '1', '-passlogfile', passlog, '-f', 'null', '/dev/null']);
  execFileSync('ffmpeg', [...src, ...enc, '-pass', '2', '-passlogfile', passlog, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', '30', out]);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log('wrote', out);
})();
