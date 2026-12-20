// parity.mjs — the Astra port beside its source, over identical input (07 Glass).
//
//   node src/arcade/ui/gallery/parity.mjs --out=<folder> [--source=<the source's public/ folder>] [--url=http://127.0.0.1:5207] [--bgs=surf,dark,coast,ruins]
//
// The source is the untouched copy of Lekan's Astra result (see ui/astra/PROVENANCE.md), served
// read-only on a loopback port of its own and given each backdrop through its own
// `window.setAeroBackground`. Its HTML layer is hidden for the capture by a style rule added to the
// loaded page (text and icons are the page's, not the material's); no file of it is changed.
// The port is the gallery's `parity` board: the same panes at the same artboard coordinates, drawn
// by ui/astra/ over the same backdrop. Both at 1535 x 1024 CSS pixels and device scale 1, with a
// backdrop that is exactly 1535 x 1024, so neither side resamples it.
//
// The result is judged pane by pane, never as one whole-frame score: each region below is a part
// of the glass, clear of the parts of the source that are not ported (its window frame's rim, its
// bubbles and stars, its feed entries). Nothing is overwritten or deleted.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5207');
const source = resolve(arg('source', join(HERE, '../../../../../../.local/ref/astra-3b61c4a/public')));
const bgs = arg('bgs', 'surf,dark,coast,ruins').split(',');
let out = arg('out', '');
if (!out) { console.error('parity.mjs: --out=<folder> is required'); process.exit(2); }
if (!existsSync(join(source, 'main.js'))) { console.error(`parity.mjs: no Astra source at ${source} (see ui/astra/PROVENANCE.md for how the copy is taken)`); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { let n = 2; while (existsSync(`${out}-${n}`)) n++; out = `${out}-${n}`; }
mkdirSync(out, { recursive: true });
const W = 1535, H = 1024;

// ---- the regions that are compared (artboard units = pixels here)
const REGIONS = [
  { id: 'panel0-body', what: 'the milkiest panel (the source\'s composer), its body', rect: [440, 122, 826, 250] },
  { id: 'panel0-top', what: 'its top edge: lip, bevel, the long sheen', rect: [440, 90, 1090, 122] },
  { id: 'panel0-bottom', what: 'its bottom edge and the gap to the next panel', rect: [440, 244, 826, 272] },
  { id: 'pills', what: 'the two pills set into it', rect: [830, 188, 1078, 242] },
  { id: 'panel2-body', what: 'the side panel, its body', rect: [1118, 330, 1426, 740] },
  { id: 'panel2-left', what: 'its left edge', rect: [1100, 330, 1130, 740] },
  { id: 'tile', what: 'the inset tile and the square set into it', rect: [1122, 170, 1452, 318] },
  { id: 'square', what: 'the square, one level deeper', rect: [1134, 184, 1254, 304] },
  { id: 'down', what: 'the small round button on the side panel', rect: [1396, 768, 1446, 818] },
  { id: 'gear', what: 'the round button over open glass', rect: [1406, 34, 1464, 92] },
  { id: 'panel3', what: 'the lower panel (the clearest)', rect: [1118, 848, 1426, 976] },
  { id: 'shell-top', what: 'the shell (the source\'s frame): its upper lip, the crown star and the lights along it', rect: [400, 0, 1200, 96] },
  { id: 'shell-corner', what: 'its upper right corner: the corner star, the facet, the gear beside it', rect: [1340, 4, 1500, 110] },
  { id: 'shell-right', what: 'its right edge and the clear glass inside it', rect: [1462, 300, 1492, 900] },
  { id: 'shell-bottom', what: 'its lower lip and the sparks on it', rect: [760, 930, 1000, 1010] },
  { id: 'shell-left', what: 'its left edge beside the milky panels', rect: [376, 120, 402, 800] },
  { id: 'whole', what: 'everything inside the shell', rect: [376, 0, 1492, 998] },
  { id: 'nav-top', what: 'the navigation frame: its upper lip and corners', rect: [20, 16, 372, 116] },
  { id: 'nav-chosen', what: 'the blue lens over the chosen destination', rect: [44, 110, 350, 182] },
  { id: 'nav-body', what: 'the navigation frame: clear glass and its edges', rect: [20, 190, 372, 730] },
  { id: 'nav-action', what: 'the blue action lens', rect: [42, 726, 342, 842] },
  { id: 'account', what: 'the account frame and the profile lens', rect: [20, 874, 372, 1000] },
  { id: 'left', what: 'everything on the left', rect: [14, 14, 376, 1000] },
];
// The source's own furniture, which is not Tidewater's and is not ported: left out of the figures
// (and shown in each pane's difference picture in plain grey, so nothing is hidden by leaving it out).
const NOT_PORTED = [
  { what: 'the search field', rect: [1030, 27, 1411, 99] },
  { what: 'the two water drops on the side panel', rect: [1420, 130, 1460, 177] },
  { what: 'the three avatars in the feed', rect: [416, 288, 486, 662] },
  { what: 'the water drops on the navigation frame', rect: [250, 584, 350, 664] },
  { what: 'the water drop at the navigation frame\'s upper left corner', rect: [6, 16, 34, 44] },
  { what: 'the water drops below the navigation frame', rect: [120, 828, 260, 884] },
  { what: 'the sparkles on its wallpaper below the frame', rect: [376, 998, 1500, 1024] },
];

// ---- the source, served as it is
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glsl': 'text/plain', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = resolve(join(source, p === '/' ? 'index.html' : p));
  if (!f.startsWith(source) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const srcUrl = `http://127.0.0.1:${server.address().port}/`;

// ---- the backdrops, exactly the artboard's size
const inputs = {};
for (const bg of bgs) {
  const f = join(out, `in-${bg}.png`);
  const from = existsSync(bg) ? bg : join(HERE, 'backdrops', `${bg}.jpg`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-n', '-i', from, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, '-frames:v', '1', f]);
  inputs[bg] = `data:image/png;base64,${readFileSync(f).toString('base64')}`;
}

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined), args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), ...(process.env.PLAYTEST_CHROME_ARGS ? process.env.PLAYTEST_CHROME_ARGS.split(/\s+/).filter(Boolean) : [])] });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const problems = [];
const watch = (page, who) => { page.on('pageerror', (e) => problems.push(`${who}: ${e}`)); page.on('console', (m) => { if (m.type() === 'error') problems.push(`${who}: ${m.text()}`); }); };

// ---- the source
const sp = await context.newPage(); watch(sp, 'source');
await sp.goto(srcUrl, { waitUntil: 'load' });
await sp.waitForFunction(() => window.ready || window.failure, null, { timeout: 60000 });
const failure = await sp.evaluate(() => window.failure || null);
if (failure) { console.error('the source page failed to draw:', failure); await browser.close(); server.close(); process.exit(1); }
const gpu = await sp.evaluate(() => window.ready.gpu);
await sp.addStyleTag({ content: '#art, #notice { visibility: hidden !important }' });
for (const bg of bgs) {
  await sp.evaluate(async (src) => {
    const im = new Image(); im.src = src; await im.decode();
    const f0 = window.ready.frames;
    window.setAeroBackground(im);
    await new Promise((ok) => { const t = () => (window.ready.frames > f0 ? requestAnimationFrame(() => requestAnimationFrame(ok)) : requestAnimationFrame(t)); t(); });
  }, inputs[bg]);
  await sp.waitForTimeout(300);
  await sp.screenshot({ path: join(out, `source-${bg}.png`) });
}
await sp.close();

// ---- the port
const pp = await context.newPage(); watch(pp, 'port');
await pp.goto(`${url}/src/arcade/ui/gallery/index.html?board=parity&bare=1&glass=astra&bg=surf`, { waitUntil: 'load' });
await pp.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready() && window.__GALLERY.glass.drawn !== 'css', null, { timeout: 30000 });
await pp.waitForFunction(() => window.__GALLERY.glass.drawn === 'gpu' && window.__GALLERY.drawnFrames() > 0, null, { timeout: 30000 }).catch(() => problems.push('port: the Astra pass never drew (no WebGPU device?)'));
for (const bg of bgs) {
  await pp.evaluate((src) => window.__GALLERY.backdrop(src), inputs[bg]);
  await pp.waitForTimeout(400);
  await pp.screenshot({ path: join(out, `port-${bg}.png`) });
}
const drawn = await pp.evaluate(() => window.__GALLERY.glass.drawn);

// ---- pane by pane
const dp = await context.newPage();
const report = { made: new Date().toISOString(), source, sourceGpu: gpu, browser: browser.version(), portDrawn: drawn, size: [W, H], regions: REGIONS, notPorted: NOT_PORTED, results: {} };
for (const bg of bgs) {
  const a = `data:image/png;base64,${readFileSync(join(out, `source-${bg}.png`)).toString('base64')}`;
  const b = `data:image/png;base64,${readFileSync(join(out, `port-${bg}.png`)).toString('base64')}`;
  const r = await dp.evaluate(async ({ a, b, regions, masks }) => {
    const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const [A, B] = await Promise.all([load(a), load(b)]);
    const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
    const da = px(A), db = px(B), Wd = A.width;
    const out = [];
    const masked = (x, y) => masks.some((m) => x >= m.rect[0] && x < m.rect[2] && y >= m.rect[1] && y < m.rect[3]);
    for (const R of regions) {
      const [x0, y0, x1, y1] = R.rect, w = x1 - x0, h = y1 - y0;
      let s = 0, n = 0, worst = 0, sr = 0, sg = 0, sb = 0;
      const z = w * h > 150000 ? 1 : 3, gap = 6; // (a large pane at its own size: three times would be tens of megabytes)
      const c = document.createElement('canvas'); c.width = (w * z) * 3 + gap * 2; c.height = h * z;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(A, x0, y0, w, h, 0, 0, w * z, h * z);
      g.drawImage(B, x0, y0, w, h, w * z + gap, 0, w * z, h * z);
      const diff = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = ((y0 + y) * Wd + (x0 + x)) * 4, o = (y * w + x) * 4;
        if (masked(x0 + x, y0 + y)) { diff.data[o] = diff.data[o + 1] = diff.data[o + 2] = 96; diff.data[o + 3] = 255; continue; }
        const dr = db.data[i] - da.data[i], dg = db.data[i + 1] - da.data[i + 1], dbl = db.data[i + 2] - da.data[i + 2];
        const m = (Math.abs(dr) + Math.abs(dg) + Math.abs(dbl)) / 3;
        s += m; n++; if (m > worst) worst = m; sr += dr; sg += dg; sb += dbl;
        diff.data[o] = Math.min(255, Math.abs(dr) * 8); diff.data[o + 1] = Math.min(255, Math.abs(dg) * 8); diff.data[o + 2] = Math.min(255, Math.abs(dbl) * 8); diff.data[o + 3] = 255;
      }
      const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(diff, 0, 0);
      g.drawImage(t, 0, 0, w, h, (w * z + gap) * 2, 0, w * z, h * z);
      out.push({ id: R.id, mad: s / n, worst, bias: [sr / n, sg / n, sb / n], png: c.toDataURL('image/png') });
    }
    return out;
  }, { a, b, regions: REGIONS, masks: NOT_PORTED });
  report.results[bg] = r.map((x) => ({ id: x.id, mad: Math.round(x.mad * 100) / 100, worst: Math.round(x.worst), bias: x.bias.map((v) => Math.round(v * 100) / 100) }));
  for (const x of r) writeFileSync(join(out, `pane-${bg}-${x.id}.png`), Buffer.from(x.png.split(',')[1], 'base64'));
}
report.problems = [...new Set(problems)];
writeFileSync(join(out, 'REPORT.json'), JSON.stringify(report, null, 1));
await browser.close();
server.close();

console.log(`source drawn by ${gpu}; port drawn as "${drawn}"; each pane: mean absolute difference of 0..255 (worst pixel) [mean port minus source, R G B]`);
for (const R of REGIONS) {
  const cells = bgs.map((bg) => { const x = report.results[bg].find((y) => y.id === R.id); return `${bg} ${x.mad.toFixed(2)} (${x.worst}) [${x.bias.join(' ')}]`; }).join('   ');
  console.log(`${R.id.padEnd(15)} ${cells}`);
}
console.log(`left out of the figures (the source's own furniture, not ported; grey in the difference pictures): ${NOT_PORTED.map((m) => m.what).join('; ')}`);
console.log(`pictures (source | port | difference x 8, three times size): ${out}/pane-<backdrop>-<pane>.png${report.problems.length ? `\n${report.problems.length} page problems:\n  ` + report.problems.slice(0, 10).join('\n  ') : ''}`);
