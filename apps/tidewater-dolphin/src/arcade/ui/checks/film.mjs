// film.mjs — one short sequence of Astra Reference in motion, filmed, and the same frames again slowed four
// times (07 Glass).
//
//   node src/arcade/ui/checks/film.mjs --out=<new folder> [--url=http://127.0.0.1:5207] [--bg=temple] [--game] [--slow=4]
//
// By default it films the gallery (the real view and the real compositor over a still picture). With --game
// it films the game itself through the playtest harness (a play slot; no camera, nothing saved; on a machine
// whose headless browser presents no canvas the harness's mirror paints the engine's picture under the
// interface, at the mirror's own rate).
//
// The sequence, as a hand would do it:
//   1. Settings, "What you read while moving": press the lens and hold it still; carry it slowly half way;
//      flick it back and forward again; let it go; then tap the other label.
//   2. Press the gear, slide off it and let go.
//   3. Today: point at the composer's action, press it, slide off and let go.
//   4. Open the dropdown, walk two choices with the arrow keys, put it away with Esc.
//
// The frames are the browser's own screencast (every frame it composed, each with its time). They are
// written straight into two films by ffmpeg, never to disk one by one: normal.mp4 plays them at the times
// they were made; slow.mp4 plays the very same frames with every interval stretched. FILM.json says how
// many frames there were and how fast they came. Nothing is overwritten or deleted.
// (2026-12-22: the interface is now the approved design, checked by approved-game.mjs. This file checks the interface as
// it was before it, which is still in the build: every page it opens is opened with ui=legacy. No assertion was changed.)
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => process.argv.includes(`--${k}`);
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5207');
const out = arg('out', '');
const GAME = has('game');
const SLOW = Number(arg('slow', '4'));
const bg = arg('bg', 'temple');
const [W, H] = arg('size', GAME ? '1280x720' : '1535x1024').split('x').map(Number);
if (!out) { console.error('film.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`film.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

let browser, context, page, MIRROR = false;
if (GAME) {
  const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
  const { mirrorWanted, installMirror } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/mirror.mjs'));
  ({ browser, context } = await launch({ viewport: { width: W, height: H }, label: 'ui film: Astra Reference in the real game' }));
  page = await context.newPage();
  await page.goto(`${url}/?noAudio&noCamera&noSave&ui=legacy&glass=reference`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS', null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  MIRROR = mirrorWanted();
  if (MIRROR) await page.evaluate(installMirror, { fps: 30 }).catch(() => null);
  await page.evaluate(() => window.__GLASS.menu('gear'));
} else {
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined), args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : (process.env.PLAYTEST_CHROME_ARGS ?? '').split(' ').filter(Boolean))] });
  context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page = await context.newPage();
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?board=gear&bare=1&glass=reference&bg=${bg}&motion=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready() && window.__GALLERY.glass.drawn !== 'css', null, { timeout: 30000 });
}
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.waitForTimeout(1200);
const API = GAME ? '__GLASS' : '__GALLERY';
const drawn = await page.evaluate(() => document.documentElement.getAttribute('data-ba-glass-draw'));

// ---- where things are
await page.locator('.rf-feed [data-ctl="size"]').scrollIntoViewIfNeeded();
await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click();
await page.mouse.move(40, H - 30);
await page.waitForTimeout(1300);
const geo = () => page.evaluate(() => { const g = document.querySelector('.rf-feed [data-ctl="size"]'); const l = g.querySelector('.rf-lens').getBoundingClientRect(); const gr = g.getBoundingClientRect(); return { c: l.left + l.width / 2, y: l.top + l.height / 2, group: [gr.left, gr.top, gr.width, gr.height], bs: Array.from(g.querySelectorAll('button')).map((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }) }; });
const g0 = await geo();

// ---- the screencast: every frame the browser composes, with its time
const cdp = await context.newCDPSession(page);
const frames = [];
const marks = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
const mark = (name) => marks.push({ name, at: frames.length ? frames[frames.length - 1].t : 0, frame: frames.length });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 });
await page.waitForTimeout(500);

// 1. the selection lens
mark('lens: at rest');
await page.mouse.move(g0.c, g0.y, { steps: 6 }); await page.waitForTimeout(250);
mark('lens: pressed and held still');
await page.mouse.down(); await page.waitForTimeout(1100);
mark('lens: carried slowly');
const to = g0.bs[1];
for (let i = 1; i <= 30; i++) { await page.mouse.move(g0.c + (to - g0.c) * 0.5 * i / 30, g0.y); await page.waitForTimeout(18); }
await page.waitForTimeout(350);
mark('lens: flicked back and forward');
for (let i = 1; i <= 5; i++) { await page.mouse.move(g0.c + (to - g0.c) * (0.5 - 0.45 * i / 5), g0.y); await page.waitForTimeout(16); }
for (let i = 1; i <= 6; i++) { await page.mouse.move(g0.c + (to - g0.c) * (0.05 + 0.85 * i / 6), g0.y); await page.waitForTimeout(16); }
mark('lens: let go');
await page.mouse.up(); await page.waitForTimeout(1500);
const g1 = await geo();
mark('lens: a tap on the other label');
await page.mouse.move(g1.bs[0], g1.y, { steps: 5 }); await page.waitForTimeout(150);
await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
await page.waitForTimeout(1500);

// 2. the gear
const gb = await page.locator('.rf-gear').boundingBox();
mark('gear: pressed');
await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2, { steps: 10 }); await page.waitForTimeout(250);
await page.mouse.down(); await page.waitForTimeout(650);
mark('gear: slid off and let go');
await page.mouse.move(gb.x - 120, gb.y + 150, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(700);

// 3. Today: the composer's action
mark('navigation: to Today');
await page.locator('.rf-nav', { hasText: /^Today$/ }).click(); await page.waitForTimeout(1300);
const ob = await page.locator('.rf-go').boundingBox();
mark('action: pointed at');
await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2, { steps: 10 }); await page.waitForTimeout(550);
mark('action: pressed');
await page.mouse.down(); await page.waitForTimeout(800);
mark('action: slid off and let go');
await page.mouse.move(ob.x - 160, ob.y + 190, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(800);

// 4. the dropdown
const pb = await page.locator('.rf-pill').boundingBox();
mark('dropdown: pointed at');
await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2, { steps: 8 }); await page.waitForTimeout(600);
mark('dropdown: pressed, its menu opens');
await page.mouse.down(); await page.waitForTimeout(260); await page.mouse.up(); await page.waitForTimeout(900);
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(350);
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(450);
mark('dropdown: put away with Esc');
await page.keyboard.press('Escape'); await page.mouse.move(40, H - 30, { steps: 6 }); await page.waitForTimeout(1100);
mark('end');
await cdp.send('Page.stopScreencast');
await page.waitForTimeout(200);
const still = await page.evaluate(() => ({ card: window.__GALLERY ? window.__GALLERY.hud.card.open : window.__ARCADE ? window.__ARCADE.state().ui.card : null, style: document.documentElement.getAttribute('data-ba-glass') }));
await browser.close();

// ---- two films from the same frames
if (frames.length < 10) { console.error(`film.mjs: only ${frames.length} frames came from the screencast`); writeFileSync(join(out, 'FILM.json'), JSON.stringify({ error: 'too few frames', frames: frames.length, errors }, null, 2)); process.exit(1); }
const t0 = frames[0].t, span = frames[frames.length - 1].t - t0;
const gaps = []; for (let i = 1; i < frames.length; i++) gaps.push(frames[i].t - frames[i - 1].t);
const sorted = gaps.slice().sort((a, b) => a - b);
const fpsMean = (frames.length - 1) / span, gapMedian = sorted[Math.floor(sorted.length / 2)], gapP95 = sorted[Math.floor(sorted.length * 0.95)];
/** play the frames at 60 a second, each shown for its own time times `stretch` */
const encode = (name, stretch, vf = '', crf = '22') => new Promise((res, rej) => {
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-vf', `${vf ? vf + ',' : ''}pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p`, '-c:v', 'libx264', '-crf', crf, '-preset', 'medium', '-movflags', '+faststart', join(out, name)], { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.on('error', rej); ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg ended with ${code}`))));
  ff.stdin.on('error', () => {});
  (async () => {
    let shown = 0;
    for (let i = 0; i < frames.length; i++) {
      const until = i + 1 < frames.length ? (frames[i + 1].t - t0) * stretch : (frames[i].t - t0) * stretch + 0.5;
      const buf = Buffer.from(frames[i].data, 'base64');
      while (shown / 60 < until) { if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); shown++; }
    }
    ff.stdin.end();
  })();
});
await encode('normal.mp4', 1);
await encode(`slow-${SLOW}x.mp4`, SLOW, '', '26');
// (the lens alone, close: the same frames, cut to where its group is before and after the larger type moves its row, and doubled)
const gx0 = Math.min(g0.group[0], g1.group[0]), gx1 = Math.max(g0.group[0] + g0.group[2], g1.group[0] + g1.group[2]);
const gy0 = Math.min(g0.group[1], g1.group[1]), gy1 = Math.max(g0.group[1] + g0.group[3], g1.group[1] + g1.group[3]);
const cut = { x: Math.max(0, Math.round(gx0) - 60), y: Math.max(0, Math.round(gy0) - 44), w: Math.round(gx1 - gx0) + 120, h: Math.round(gy1 - gy0) + 88 };
const lensEnd = marks.find((m) => m.name === 'gear: pressed');
const all = frames.splice(0, frames.length);
frames.push(...all.slice(0, lensEnd ? lensEnd.frame : all.length));
await encode(`lens-close-slow-${SLOW}x.mp4`, SLOW, `crop=${cut.w}:${cut.h}:${cut.x}:${cut.y},scale=iw*2:ih*2:flags=lanczos`);
const report = {
  made: new Date().toISOString(), what: GAME ? 'the game itself' : `the gallery over the "${bg}" picture`, url, size: [W, H], drawn, mirror: MIRROR,
  frames: all.length, seconds: +span.toFixed(2), framesPerSecond: +fpsMean.toFixed(1), medianGapMs: +(gapMedian * 1000).toFixed(1), p95GapMs: +(gapP95 * 1000).toFixed(1),
  films: ['normal.mp4', `slow-${SLOW}x.mp4`, `lens-close-slow-${SLOW}x.mp4`], slow: SLOW,
  marks: marks.map((m) => ({ name: m.name, second: +Math.max(0, m.at - t0).toFixed(2), inSlowFilm: +(Math.max(0, m.at - t0) * SLOW).toFixed(1) })),
  after: still, errors,
};
writeFileSync(join(out, 'FILM.json'), JSON.stringify(report, null, 2));
console.log(`${all.length} frames in ${span.toFixed(1)} s (${fpsMean.toFixed(1)} a second; median gap ${(gapMedian * 1000).toFixed(1)} ms) · ${out}`);
for (const m of report.marks) console.log(`  ${String(m.second).padStart(6)} s  ${m.name}`);
if (errors.length) { console.log('page errors:', errors.slice(0, 3)); process.exit(1); }
