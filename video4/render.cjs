// Render the film with headless Chromium (WebGL2 on SwiftShader).
//   node render.cjs stills OUTDIR t1,t2,...      one PNG per time
//   node render.cjs video OUT.mkv [workers] [fps] [from] [to]
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, 'index.html');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync',
  '--disable-frame-rate-limit', '--allow-file-access-from-files'];

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('PAGE ERROR:', e.message, e.stack); process.exit(1); });
  page.on('console', m => console.log('console:', m.text()));
  await page.goto(PAGE);
  await page.waitForFunction('window.done === true', null, { timeout: 180000 });
  const cdp = await page.context().newCDPSession(page);
  return { page, cdp };
}
async function grab({ page, cdp }, t) {
  await page.evaluate(tt => window.renderFrame(tt), t);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 } });
  return Buffer.from(r.data, 'base64');
}
(async () => {
  const [mode, out, ...rest] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ARGS });
  if (mode === 'stills') {
    fs.mkdirSync(out, { recursive: true });
    const pg = await openPage(browser);
    for (const t of rest[0].split(',').map(Number)) {
      const t0 = Date.now();
      fs.writeFileSync(path.join(out, `s_${t.toFixed(2).padStart(6, '0')}.png`), await grab(pg, t));
      console.log('still', t, Date.now() - t0, 'ms');
    }
  } else {
    const workers = +(rest[0] || 4), fps = +(rest[1] || 60);
    const total = await (async () => { const pg = await openPage(browser); const v = await pg.page.evaluate('TIMING.total'); await pg.page.close(); return v; })();
    const from = rest[2] !== undefined ? +rest[2] : 0, to = rest[3] !== undefined ? +rest[3] : total;
    const f0 = Math.round(from * fps), f1 = Math.round(to * fps);
    const n = f1 - f0, per = Math.ceil(n / workers);
    const tmp = out + '.parts'; fs.mkdirSync(tmp, { recursive: true });
    const started = Date.now();
    let doneFrames = 0;
    const jobs = [];
    for (let w = 0; w < workers; w++) {
      const a = f0 + w * per, b = Math.min(f1, a + per);
      if (a >= b) break;
      const part = path.join(tmp, `p${w}.mkv`);
      jobs.push((async () => {
        // one browser per worker: each gets its own GPU process (SwiftShader), so the GL work runs in parallel
        const br = process.env.SHARED_BROWSER ? browser : await chromium.launch({ args: ARGS });
        const pg = await openPage(br);
        const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-',
          '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-g', '120', part], { stdio: ['pipe', 'inherit', 'inherit'] });
        for (let f = a; f < b; f++) {
          const buf = await grab(pg, f / fps);
          if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
          doneFrames++;
          if (doneFrames % 120 === 0) {
            const el = (Date.now() - started) / 1000;
            console.log(`${doneFrames}/${n} frames, ${el.toFixed(0)} s, eta ${(el / doneFrames * (n - doneFrames)).toFixed(0)} s`);
          }
        }
        ff.stdin.end();
        await new Promise(r => ff.on('close', r));
        await pg.page.close();
        if (br !== browser) await br.close();
      })());
    }
    await Promise.all(jobs);
    const list = path.join(tmp, 'list.txt');
    fs.writeFileSync(list, jobs.map((_, w) => `file 'p${w}.mkv'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out]);
    console.log('done', out, ((Date.now() - started) / 1000).toFixed(0), 's');
  }
  await browser.close();
})();
