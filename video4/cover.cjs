// node cover.cjs OUTDIR [t]  -> cover_9x16.png and cover_3x4.png (a frame of the film with the title over the sky)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'];
(async () => {
  const out = process.argv[2], t = +(process.argv[3] || 93.0);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ARGS });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.error(e.message); process.exit(1); });
  await p.goto('file://' + path.resolve(__dirname, 'index.html'));
  await p.waitForFunction('window.done === true', null, { timeout: 180000 });
  await p.evaluate(tt => window.renderCover(tt), t);
  await p.screenshot({ path: path.join(out, 'cover_9x16.png'), clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  await p.screenshot({ path: path.join(out, 'cover_3x4.png'), clip: { x: 0, y: 240, width: 1080, height: 1440 } });
  await b.close();
})();
