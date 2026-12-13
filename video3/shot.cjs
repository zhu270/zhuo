// Screenshot a test page: node shot.cjs page.html out.png [w h]
const { chromium } = require('playwright');
(async () => {
  const [page, out, w = 1080, h = 1920] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  p.on('console', m => console.log('console:', m.text()));
  p.on('pageerror', e => { console.log('PAGE ERROR:', e.message, e.stack); process.exit(1); });
  await p.goto('file://' + require('path').resolve(page.split('#')[0]) + (page.includes('#') ? '#' + page.split('#')[1] : ''));
  await p.waitForFunction('window.done === true', null, { timeout: 120000 });
  await p.screenshot({ path: out });
  await b.close();
})();
