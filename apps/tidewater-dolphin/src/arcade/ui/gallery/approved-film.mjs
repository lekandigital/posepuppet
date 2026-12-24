// approved-film.mjs — the three glass controls in motion, on the fixture page (gallery/approved.html), filmed.
//
//   node apps/tidewater-dolphin/src/arcade/ui/gallery/approved-film.mjs --out=<new folder> --frames=<new folder for the frames>
//        [--url=http://127.0.0.1:5407] [--theme=light|dark] [--glass=reference] [--reduced=1]
//
// One take, by a real pointer: the stops selector dragged across, reversed part of the way and let go between two
// stops (it settles on the nearer); a stop tapped; the tabs' lens dragged, reversed and let go, then a tab tapped;
// the level's round lens dragged down, back up to its end and let go; the small switch tapped and dragged; a touch
// that the browser cancels in mid-drag. Every frame the browser painted is kept with its own time, and two films
// are made from the same frames: lens-<theme>.mp4 at the speed it happened, lens-<theme>-slow.mp4 at a quarter of
// it (the same frames held four times as long; none is invented).
// No game is run and no camera is opened.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch, screencast } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5407'), out = arg('out', ''), framesDir = arg('frames', '');
const theme = arg('theme', 'light'), glass = arg('glass', 'reference'), reduced = arg('reduced', '') === '1';
if (!out || !framesDir) { console.error('approved-film.mjs: --out=<new folder> and --frames=<new folder> are required'); process.exit(2); }
for (const d of [out, framesDir]) { if (existsSync(d)) { console.error(`approved-film.mjs: ${d} exists: give a new folder`); process.exit(2); } mkdirSync(d, { recursive: true }); }

const W = 640, H = 760;
const { browser } = await launch({ slot: 'none', label: 'film of the approved controls on fixtures (no game)' });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch: false });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.goto(`${url}/src/arcade/ui/gallery/approved.html?page=settings&glass=${glass}&theme=${theme}&bg=${theme === 'dark' ? 'dark' : 'surf'}&voice=1`, { waitUntil: 'load' });
await page.waitForFunction('!!window.__APPROVED && window.__APPROVED.app.page === "Settings"', null, { timeout: 60000 });
await page.waitForTimeout(1200);

const frames = [];
const marks = [];
const stop = await screencast(context, page, (buf, t) => { const name = `f${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(join(framesDir, name), buf); frames.push({ name, t }); }, { maxWidth: W * 2, maxHeight: H * 2, quality: 88, everyNthFrame: 1 });
const mark = (what) => marks.push({ what, frame: frames.length, t: frames.length ? frames[frames.length - 1].t : 0 });
const box = async (sel, nth = 0) => { const b = await page.locator(sel).nth(nth).boundingBox(); if (!b) throw new Error(`not on the page: ${sel}`); return b; };
/** move the pointer from a to b in `ms`, at the display's rate */
const glide = async (ax, ay, bx, by, ms) => { const n = Math.max(2, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const f = i / n, e = f * f * (3 - 2 * f); await page.mouse.move(ax + (bx - ax) * e, ay + (by - ay) * e); await page.waitForTimeout(16); } };
const S = '.ba-shell .apv';
try {
  // ---- the stops selector (Glass style): across, back part of the way, let go between stops
  mark('selector: drag from Reference toward Original, reverse, release between two stops');
  let t = await box(`${S} .liquid-toggle`, 0);
  const y = t.y + t.height / 2, x0 = t.x + t.width - 36, x1 = t.x + 36;
  await page.mouse.move(x0, y); await page.waitForTimeout(300);
  await page.mouse.down(); await page.waitForTimeout(260);
  await glide(x0, y, x1 + 20, y, 1100);
  await glide(x1 + 20, y, x1 + (x0 - x1) * 0.62, y, 800);
  await page.waitForTimeout(250);
  await page.mouse.up(); await page.waitForTimeout(1200);
  mark('selector: a stop tapped (Reference)');
  await page.locator(`${S} [role="radio"]`, { hasText: /^Reference/ }).first().click(); await page.waitForTimeout(1300);

  // ---- the tabs: the lens dragged, reversed, let go; then a tab tapped
  mark('tabs: drag the lens from Look to Data, reverse to Bay, release');
  const look = await box(`${S} button:text-is("Look")`), data = await box(`${S} button:text-is("Data")`), bay = await box(`${S} button:text-is("Bay")`);
  const ty = look.y + look.height / 2;
  await page.mouse.move(look.x + look.width / 2, ty); await page.waitForTimeout(250);
  await page.mouse.down(); await page.waitForTimeout(220);
  await glide(look.x + look.width / 2, ty, data.x + data.width / 2, ty, 900);
  await glide(data.x + data.width / 2, ty, bay.x + bay.width / 2, ty, 700);
  await page.waitForTimeout(200);
  await page.mouse.up(); await page.waitForTimeout(1400);
  mark('tabs: Sound tapped');
  await page.locator(S).getByRole('button', { name: 'Sound', exact: true }).first().click(); await page.waitForTimeout(1500);

  // ---- the level: the round lens down, back up to its end, let go
  mark('level: drag the lens of Everything from 100 down to about 30, back up to its end, release');
  const r = await box(`${S} .range-track input`, 0);
  const ry = r.y + r.height / 2, hi = r.x + r.width - 18, lo = r.x + r.width * 0.3;
  await page.mouse.move(hi, ry); await page.waitForTimeout(250);
  await page.mouse.down(); await page.waitForTimeout(220);
  await glide(hi, ry, lo, ry, 1000);
  await glide(lo, ry, r.x + r.width + 30, ry, 1000);
  await page.waitForTimeout(250);
  await page.mouse.up(); await page.waitForTimeout(1000);

  // ---- the switch: tapped, then dragged across and back
  mark('switch: Quieter tapped on, then dragged off and on again');
  const sw = await box(`${S} .binary .liquid-toggle`, 1);
  const sy = sw.y + sw.height / 2;
  await page.mouse.click(sw.x + sw.width / 2, sy); await page.waitForTimeout(1100);
  await page.mouse.move(sw.x + sw.width - 14, sy); await page.mouse.down(); await page.waitForTimeout(200);
  await glide(sw.x + sw.width - 14, sy, sw.x + 12, sy, 500);
  await glide(sw.x + 12, sy, sw.x + sw.width - 12, sy, 500);
  await page.mouse.up(); await page.waitForTimeout(1100);

  // ---- narration switched by keys, then a cancelled touch on the same control
  mark('switch Narration off and back on with the keyboard');
  const narration = page.locator(S).getByRole('button', { name: 'Narration', exact: true });
  await narration.press('Space'); await page.waitForTimeout(900);
  await narration.press('Space'); await page.waitForTimeout(1000);
  mark('switch drag cancelled partway');
  const cdp = await context.newCDPSession(page);
  const nt = await narration.boundingBox();
  if (nt) {
    const ny = nt.y + nt.height / 2, a = nt.x + nt.width - 12, b = nt.x + 12;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: ny }] });
    for (let i = 1; i <= 20; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a + ((b - a) * i) / 20, y: ny }] }); await page.waitForTimeout(18); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForTimeout(1200);
  }
  mark('end');
} finally {
  await stop();
  const state = await page.evaluate(() => ({ ...window.__APPROVED.state(), sound: window.__APPROVED.providers.gear().find((s) => s.id === 'sound')?.controls.filter((c) => c.kind !== 'button' && c.kind !== 'info').map((c) => [c.id, c.get()]) })).catch(() => null);
  await browser.close();
  // two films from the same frames: each frame held for as long as it was on the screen, and four times as long
  const list = (k) => frames.map((f, i) => `file '${join(framesDir, f.name)}'\nduration ${Math.max(0.008, ((frames[i + 1]?.t ?? f.t + 0.05) - f.t)) * k}`).join('\n') + `\nfile '${join(framesDir, frames[frames.length - 1].name)}'\n`;
  const made = [];
  for (const [k, suffix] of [[1, ''], [4, '-slow']]) {
    const txt = join(framesDir, `list${suffix}.txt`); writeFileSync(txt, list(k));
    const file = join(out, `lens-${theme}${reduced ? '-reduced' : ''}${suffix}.mp4`);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', txt, '-vf', 'scale=960:-2', '-fps_mode', 'vfr', '-pix_fmt', 'yuv420p', '-crf', '20', file]);
    made.push(file);
  }
  const span = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
  writeFileSync(join(out, `lens-${theme}${reduced ? '-reduced' : ''}.json`), JSON.stringify({ url, theme, glass, reduced, frames: frames.length, seconds: Math.round(span * 100) / 100, fps: Math.round((frames.length / Math.max(0.01, span)) * 10) / 10, marks, state, errors, made }, null, 1));
  console.log(`${frames.length} frames over ${span.toFixed(1)} s (${(frames.length / Math.max(0.01, span)).toFixed(1)} a second); ${errors.length} errors`);
  for (const m of marks) console.log(`  frame ${String(m.frame).padStart(4)}  ${m.what}`);
  for (const f of made) console.log(`  ${f}`);
  for (const e of errors.slice(0, 6)) console.log(`  error: ${e}`);
}
