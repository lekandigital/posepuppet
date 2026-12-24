// perf.mjs — what Astra's interface costs the game (07 Glass). A measurement, not a pass or a fail: the figures are
// written down as they come, with the machine they came from.
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/perf.mjs --out=<new folder> [--url=http://127.0.0.1:5247] [--dpr=1] [--seconds=10]
//
//   pace      the interval between animation frames while playing as the dolphin, each for the same number of seconds:
//             no interface drawn (?uiOff), the earlier port (?ui=port), Astra's interface on the water, Astra's Today
//             over the bay; then Astra on the water again (how far two readings of the same thing differ on this machine)
//   hand-off  the time `present()` takes on the page's thread, and how often the session is sent
//   memory    the page's JS heap and the frame's element count before and after forty page changes, and after five
//             remounts of the surface: the frame count stays one
//
// It takes one play slot. On a shared machine the pace figures are comparisons within this run, not product numbers.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadavg } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5247');
const out = arg('out', '');
const DPR = +arg('dpr', 1), SEC = +arg('seconds', 10);
if (!out) { console.error('perf.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`perf.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });

const { browser } = await launch({ viewport: { width: 1440, height: 900 }, label: '07 astra-ui measure: frame pace and memory' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR });
await context.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
const errors = [];
async function boot(query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${url}/?noAudio&noCamera&noSave${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(6000);
  return page;
}
const pace = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  const t = []; let last = performance.now(); const end = last + ms;
  const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else {
    t.shift(); t.sort((a, b) => a - b);
    const q = (p) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(2);
    done({ frames: t.length, fps: +(1000 * t.length / t.reduce((a, b) => a + b, 0)).toFixed(1), mean: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +t[t.length - 1].toFixed(1), over20ms: t.filter((x) => x > 20).length, over34ms: t.filter((x) => x > 34).length });
  } };
  requestAnimationFrame(f);
}), ms);
const mem = (page) => page.evaluate(() => {
  const f = document.querySelector('.ba-astra iframe');
  return { heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, frames: document.querySelectorAll('.ba-astra iframe').length, frameNodes: f ? f.contentDocument.querySelectorAll('*').length : 0, frameCanvases: f ? f.contentDocument.querySelectorAll('canvas').length : 0 };
});
const astraState = (page) => page.evaluate(() => { const a = window.__ARCADE.state().ui.astra; return a ? { page: a.page, presentMs: a.presentMs, feedHz: a.feedHz, errors: a.errors, remounts: a.remounts } : null; });
const result = { url, at: new Date().toISOString(), dpr: DPR, seconds: SEC, viewport: [1440, 900], loadBefore: loadavg().map((x) => +x.toFixed(2)), pace: {}, astra: {}, memory: {} };
try {
  // ---- pace
  let page = await boot('uiOff&today=0');
  result.canvas = await page.evaluate(() => { const c = window.__app.engine.canvas; return [c.width, c.height]; });
  result.pace['no interface drawn (uiOff)'] = await pace(page, SEC * 1000);
  await page.close();
  page = await boot('ui=port&today=0');
  result.pace['the earlier port, on the water (ui=port)'] = await pace(page, SEC * 1000);
  await page.close();
  page = await boot('today=0');
  await page.waitForFunction('window.__GLASS.astra && window.__GLASS.astra.isShown && window.__ARCADE.state().ui.astra.page === "Play"', null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  result.pace['Astra, on the water'] = await pace(page, SEC * 1000);
  result.astra.play = await astraState(page);
  await page.evaluate(() => window.__GLASS.astra.go('Today')); await page.waitForTimeout(1500);
  result.pace['Astra, Today over the bay (two panels)'] = await pace(page, SEC * 1000);
  result.astra.today = await astraState(page);
  await page.evaluate(() => window.__GLASS.astra.go('Settings')); await page.waitForTimeout(1500);
  result.pace['Astra, Settings over the bay (one panel, lenses)'] = await pace(page, SEC * 1000);
  await page.evaluate(() => window.__GLASS.astra.api.resume()); await page.waitForTimeout(2000);
  result.pace['Astra, on the water (second reading)'] = await pace(page, SEC * 1000);
  // ---- memory: forty page changes, then five remounts
  await page.waitForTimeout(1000);
  result.memory.start = await mem(page);
  const pages = ['Paused', 'Settings', 'Controls', 'The log', 'Help', 'Today', 'Bodies & craft', 'Paused'];
  for (let i = 0; i < 40; i++) { await page.evaluate((p) => window.__GLASS.astra.go(p), pages[i % pages.length]); await page.waitForTimeout(220); }
  await page.evaluate(() => window.__GLASS.astra.api.resume()); await page.waitForTimeout(2500);
  result.memory.afterFortyPages = await mem(page);
  for (let i = 0; i < 5; i++) { await page.evaluate(() => window.__GLASS.astra.remount()); await page.waitForTimeout(700); }
  await page.waitForTimeout(2500);
  result.memory.afterFiveRemounts = await mem(page);
  result.pace['Astra, on the water, after five remounts'] = await pace(page, SEC * 1000);
  result.astra.end = await astraState(page);
  // a resize: the surface follows the window
  await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(1200);
  result.resize = await page.evaluate(() => { const f = document.querySelector('.ba-astra iframe'), b = f.contentDocument.querySelector('#bay'); return { frame: [f.clientWidth, f.clientHeight], bay: [b.width, b.height], dpr: devicePixelRatio, game: [window.__app.engine.canvas.width, window.__app.engine.canvas.height] }; });
  await page.close();
} catch (e) { errors.push('stopped: ' + String(e && e.stack ? e.stack : e).slice(0, 400)); }
result.loadAfter = loadavg().map((x) => +x.toFixed(2));
result.errors = errors;
writeFileSync(join(out, 'RESULT.json'), JSON.stringify(result, null, 1));
for (const [k, v] of Object.entries(result.pace)) console.log(`${k.padEnd(52)} ${JSON.stringify(v)}`);
console.log('astra', JSON.stringify(result.astra));
console.log('memory', JSON.stringify(result.memory));
console.log('resize', JSON.stringify(result.resize), 'load', result.loadBefore, result.loadAfter, 'errors', errors.length, errors.slice(0, 3));
await browser.close();
