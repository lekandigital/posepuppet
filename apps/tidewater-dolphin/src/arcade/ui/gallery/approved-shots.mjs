// approved-shots.mjs — pictures of the approved interface on fixtures (gallery/approved.html), for the side-by-sides.
//
//   node apps/tidewater-dolphin/src/arcade/ui/gallery/approved-shots.mjs --out=<new folder> [--url=http://127.0.0.1:5407]
//        [--pages=today,pause,...] [--glass=reference] [--theme=light] [--size=1535x1024] [--scale=2] [--format=png|jpeg]
//        [--large=1] [--bg=surf] [--input=1] [--query=attempt=missing&voice=1]
//
// No game is run and no camera is opened: the page is the interface over a still picture. One picture a page, at the
// viewport and device scale of the design's own pictures (1535 x 1024 at 2), with what it shows beside it.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5407');
const out = arg('out', '');
const ALL = ['today', 'picker', 'settings', 'bay', 'sound', 'data', 'setup', 'flight', 'help', 'breach', 'trial', 'stand', 'roster', 'craft', 'log', 'places', 'play', 'pause', 'planning', 'switch', 'finish', 'summary', 'controls', 'controls-gull', 'notice'];
const pages = arg('pages', '') ? arg('pages', '').split(',') : ALL;
const glass = arg('glass', 'reference'), theme = arg('theme', 'light'), format = arg('format', 'png');
const scale = Number(arg('scale', '2'));
const [W, H] = arg('size', '1535x1024').split('x').map(Number);
const extra = [arg('large', '') === '1' ? 'large=1' : '', `bg=${arg('bg', 'surf')}`, `input=${arg('input', '1')}`, arg('query', '')].filter(Boolean).join('&');
if (!out) { console.error('approved-shots.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`approved-shots.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

// (a browser that runs no game: the page is an interface over a picture)
const { browser } = await launch({ slot: 'none', label: 'pictures of the approved interface on fixtures (no game)' });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale });
const errors = [], record = {};
try {
  for (const name of pages) {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${String(e).slice(0, 300)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
    await page.goto(`${url}/src/arcade/ui/gallery/approved.html?page=${name}&glass=${glass}&theme=${theme}&${extra}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('!!window.__APPROVED', null, { timeout: 60000 });
    await page.waitForTimeout(1400);
    record[name] = await page.evaluate(() => {
      const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; };
      return { ...window.__APPROVED.state(), title: (document.querySelector('.apv h1') || {}).textContent || null, surfaces: Array.from(document.querySelectorAll('.apv [data-surface]')).map((e) => ({ name: e.getAttribute('data-surface'), rect: rect(e) })), font: getComputedStyle(document.querySelector('.apv')).fontFamily, viewport: [innerWidth, innerHeight, devicePixelRatio] };
    });
    await page.screenshot({ path: join(out, `${name}.${format === 'jpeg' ? 'jpg' : 'png'}`), type: format, ...(format === 'jpeg' ? { quality: 90 } : {}) });
    console.log(`shot ${name} — ${record[name].title ?? ''} drawn ${record[name].drawn} ${JSON.stringify(record[name].surfaces.map((s) => s.rect))}`);
    await page.close();
  }
} finally {
  writeFileSync(join(out, 'state.json'), JSON.stringify({ url, glass, theme, scale, size: [W, H], extra, errors, record }, null, 1));
  console.log(`${Object.keys(record).length} pictures in ${out}; ${errors.length} errors`);
  for (const e of errors.slice(0, 12)) console.log(`  error: ${e}`);
  await browser.close();
}
process.exit(errors.length ? 1 : 0);
