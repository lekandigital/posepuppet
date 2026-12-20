// compare.mjs — the source page and Astra Reference side by side (07 Glass).
//
//   node src/arcade/ui/gallery/compare.mjs --out=<folder> [--source=<the source's public/ folder>] [--url=http://127.0.0.1:5207]
//        [--size=1535x1024] [--boards=today,gear,bodies] [--bg=<image>|source]
//
// The untouched source page (its own words and controls showing) and the gallery's boards in the
// Astra Reference style, at the same window size, over the same picture given to both as a moving
// background would be (the source's setAeroBackground; the gallery's backdrop). By default that
// picture is the source's own wallpaper, read from the source folder at run time: it is not in the
// game. Writes source.png, tidewater-<board>.png and beside-<board>.png (source left, Tidewater
// right). Never overwrites: a suffix is added to the folder's name.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, extname, resolve, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5207');
const source = resolve(arg('source', resolve(HERE, '../../../../../../.local/ref/astra-3b61c4a/public')));
const [W, H] = arg('size', '1535x1024').split('x').map(Number);
const boards = arg('boards', 'today,gear,bodies').split(',');
const bgArg = arg('bg', 'source');
// (which glass style the gallery is drawn in: reference by default; astra shows Tidewater's own layout in the same material)
const style = arg('style', 'reference');
let out = arg('out', '');
if (!out) { console.error('compare.mjs: --out=<folder> is required'); process.exit(2); }
if (!existsSync(join(source, 'index.html'))) { console.error(`compare.mjs: the source page is not at ${source}`); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { let n = 2; while (existsSync(`${out}-${n}`)) n++; out = `${out}-${n}`; }
mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glsl': 'text/plain', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(req.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  const f = join(source, p);
  if (!f.startsWith(source) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const bgFile = bgArg === 'source' ? join(source, 'assets/aero-bg.png') : existsSync(bgArg) ? bgArg : join(HERE, 'backdrops', `${bgArg}.jpg`);
const fitted = join(out, 'backdrop.png');
execFileSync('ffmpeg', ['-loglevel', 'error', '-n', '-i', bgFile, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, '-frames:v', '1', fitted]);
const bg = `data:image/png;base64,${readFileSync(fitted).toString('base64')}`;

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined), args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const problems = [];

const sp = await context.newPage();
sp.on('pageerror', (e) => problems.push(`source: ${e}`));
await sp.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' });
await sp.waitForFunction(() => window.ready || window.failure, null, { timeout: 60000 });
await sp.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); const f0 = window.ready.frames; window.setAeroBackground(im); await new Promise((ok) => { const t = () => (window.ready.frames > f0 ? requestAnimationFrame(() => requestAnimationFrame(ok)) : requestAnimationFrame(t)); t(); }); }, bg);
await sp.waitForTimeout(500);
await sp.screenshot({ path: join(out, 'source.png') });
await sp.close();

const made = [];
for (const board of boards) {
  const pp = await context.newPage();
  pp.on('pageerror', (e) => problems.push(`${board}: ${e}`));
  await pp.goto(`${url}/src/arcade/ui/gallery/index.html?board=${board}&bare=1&glass=${style}&bg=surf&motion=0`, { waitUntil: 'load' });
  await pp.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready() && window.__GALLERY.glass.drawn !== 'css', null, { timeout: 30000 });
  await pp.evaluate((src) => window.__GALLERY.backdrop(src), bg);
  await pp.waitForFunction(() => window.__GALLERY.glass.drawn !== 'gpu' || window.__GALLERY.drawnFrames() > 0, null, { timeout: 30000 }).catch(() => {});
  await pp.waitForTimeout(900);
  const f = join(out, `tidewater-${style}-${board}.png`);
  await pp.screenshot({ path: f });
  const drawn = await pp.evaluate(() => window.__GALLERY.glass.drawn);
  const beside = join(out, `beside-${style}-${board}.jpg`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-n', '-i', join(out, 'source.png'), '-i', f, '-filter_complex', '[0:v]pad=iw+16:ih:0:0:white[a];[a][1:v]hstack=inputs=2', '-q:v', '3', '-frames:v', '1', beside]);
  made.push({ board, drawn, file: f, beside });
  await pp.close();
}
await browser.close(); server.close();
writeFileSync(join(out, 'COMPARE.json'), JSON.stringify({ made: new Date().toISOString(), size: [W, H], style, source, backdrop: bgFile, boards: made, problems }, null, 1));
for (const m of made) console.log(`${m.board.padEnd(8)} drawn ${m.drawn}: ${m.beside}`);
console.log(`the source: ${join(out, 'source.png')}${problems.length ? `\n${problems.length} page problems:\n  ` + problems.slice(0, 6).join('\n  ') : ''}`);
