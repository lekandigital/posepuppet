// shots.mjs — captures of the gallery (07 Glass). Chromium by default (the installed Chrome, headless,
// with WebGPU for the Astra pass); --webkit uses Playwright's WebKit when it is installed.
//
//   node src/arcade/ui/gallery/shots.mjs --out=<folder> [--url=http://127.0.0.1:5207] [--boards=a,b] [--themes=light,dark]
//        [--styles=original,astra,enhanced] [--bgs=surf,dark] [--size=1280x720] [--dpr=1] [--t=3.2] [--webkit] [--format=png|jpg]
//
// Never overwrites: if <folder> exists and holds files, a suffix is added to its name. Nothing is
// deleted. Each capture waits for the page to say its backdrop and fonts are drawn. A JSON file
// beside the pictures lists every glass region of every capture (for comparing glass apart from
// scenery).
import { chromium, webkit } from 'playwright';
import { mkdirSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => process.argv.includes(`--${k}`);
const url = arg('url', 'http://127.0.0.1:5207');
const boards = arg('boards', 'materials,play,event,result,air,prompt,craft,stand,lost,framing,today,today-body,ending,ending-keel,log,log-keel,menu,bodies,help,keys,gear,notice,plain,credits,figures').split(',');
const themes = arg('themes', 'light,dark').split(',');
const styles = arg('styles', 'original').split(',');
const bgs = arg('bgs', 'surf').split(',');
const [W, H] = arg('size', '1280x720').split('x').map(Number);
const dpr = Number(arg('dpr', '1'));
const t = arg('t', '3.2');
const fmt = arg('format', 'png');
const extra = arg('query', '');

let out = arg('out', '');
if (!out) { console.error('shots.mjs: --out=<folder> is required'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { let n = 2; while (existsSync(`${out}-${n}`)) n++; out = `${out}-${n}`; }
mkdirSync(out, { recursive: true });

const engine = has('webkit') ? webkit : chromium;
const browser = await engine.launch(has('webkit') ? { headless: true } : {
  headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined),
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), ...(process.env.PLAYTEST_CHROME_ARGS ? process.env.PLAYTEST_CHROME_ARGS.split(/\s+/).filter(Boolean) : [])],
});
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, reducedMotion: has('reduced') ? 'reduce' : 'no-preference' });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });

const index = [];
for (const board of boards) for (const theme of themes) for (const style of styles) for (const bg of bgs) {
  const q = `board=${board}&theme=${theme}&glass=${style}&bg=${bg}&bare=1&t=${t}${extra ? '&' + extra : ''}`;
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready(), null, { timeout: 20000 }).catch(() => problems.push(`${board}: never ready`));
  await page.waitForTimeout(1500); // the fades (260 ms), the 'Got you' of a body just found (900 ms), one beat of the ring
  const name = `${board}--${style}--${theme}--${bg}${W === 1280 && dpr === 1 ? '' : `--${W}x${H}@${dpr}`}.${fmt}`;
  await page.screenshot({ path: join(out, name), type: fmt === 'jpg' ? 'jpeg' : 'png', ...(fmt === 'jpg' ? { quality: 92 } : {}) });
  const info = await page.evaluate(() => ({ drawn: window.__GALLERY.glass.drawn, regions: window.__GALLERY.regions() })).catch(() => null);
  index.push({ file: name, board, theme, style, bg, width: W, height: H, dpr, ...(info ?? {}) });
  process.stdout.write(`${name}${info ? ` (${info.drawn}, ${info.regions.length} glass regions)` : ''}\n`);
}
// --against=<folder>: is each capture still what that folder holds? Compared glass region by glass region
// (mean absolute difference of the pixels, 0 to 255), never as one whole-frame score: the scenery
// between the panes says nothing about the glass. --limit=<n> is the most a region may differ (2.5:
// about three times what re-encoding a JPEG moves a region).
const against = arg('against', '');
let drift = 0;
if (against) {
  const limit = Number(arg('limit', '2.5'));
  const { readFileSync } = await import('node:fs');
  const data = (f) => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}`;
  await page.goto('about:blank');
  for (const shot of index) {
    const ref = join(against, shot.file);
    if (!existsSync(ref)) { console.log(`no reference for ${shot.file}`); continue; }
    const r = await page.evaluate(async ({ a, b, regions, dpr }) => {
      const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const [A, B] = await Promise.all([load(a), load(b)]);
      if (A.width !== B.width || A.height !== B.height) return { error: `sizes differ: ${A.width}x${A.height} against ${B.width}x${B.height}` };
      const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
      const da = px(A), db = px(B), W = A.width, H = A.height;
      const mad = (x0, y0, x1, y1) => { let s = 0, n = 0; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { const i = (y * W + x) * 4; s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); n += 3; } return n ? s / n : 0; };
      const per = regions.map((g) => ({ cls: g.cls.split(' ').slice(0, 2).join('.'), mad: mad(Math.floor(g.x * dpr), Math.floor(g.y * dpr), Math.ceil((g.x + g.w) * dpr), Math.ceil((g.y + g.h) * dpr)) }));
      return { whole: mad(0, 0, W, H), per };
    }, { a: data(join(out, shot.file)), b: data(ref), regions: shot.regions ?? [], dpr });
    if (r.error) { console.log(`DIFFERENT ${shot.file}: ${r.error}`); drift++; continue; }
    const worst = r.per.reduce((m, x) => (x.mad > m.mad ? x : m), { cls: '-', mad: 0 });
    shot.against = { whole: Math.round(r.whole * 100) / 100, worstRegion: worst.cls, worst: Math.round(worst.mad * 100) / 100 };
    const bad = worst.mad > limit;
    if (bad) drift++;
    console.log(`${bad ? 'DIFFERENT' : 'same     '} ${shot.file}: worst glass region ${worst.cls} ${worst.mad.toFixed(2)} (whole frame ${r.whole.toFixed(2)})`);
  }
  console.log(drift ? `${drift} capture(s) differ from ${against} by more than ${limit}` : `every glass region is within ${limit} of ${against}`);
}
writeFileSync(join(out, 'index.json'), JSON.stringify({ made: new Date().toISOString(), url, engine: has('webkit') ? 'webkit' : 'chromium', version: browser.version(), problems, shots: index }, null, 1));
await browser.close();
if (drift) process.exitCode = 1;
console.log(`${index.length} captures in ${out}${problems.length ? `\n${problems.length} page problems:\n  ` + [...new Set(problems)].slice(0, 12).join('\n  ') : ''}`);
