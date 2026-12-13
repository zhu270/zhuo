// node cover.cjs OUTDIR [t]  -> cover_9x16.png and cover_3x4.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const out = process.argv[2], t = +(process.argv[3] || 30.1);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.error(e.message); process.exit(1); });
  await p.goto('file://' + path.resolve(__dirname, 'film.html'));
  await p.waitForFunction('window.done === true');
  await p.evaluate(tt => window.renderCover(tt), t);
  await p.screenshot({ path: path.join(out, 'cover_9x16.png'), clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  await p.screenshot({ path: path.join(out, 'cover_3x4.png'), clip: { x: 0, y: 220, width: 1080, height: 1440 } });
  await b.close();
})();
