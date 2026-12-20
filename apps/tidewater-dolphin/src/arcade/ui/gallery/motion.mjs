// motion.mjs — filmstrips of the interface moving (07 Glass): the same interaction in each glass
// style, stepped a sixtieth of a second at a time so every strip shows the same instants.
//
//   node src/arcade/ui/gallery/motion.mjs --out=<folder> [--url=http://127.0.0.1:5207] [--styles=original,astra,enhanced]
//        [--bg=dark] [--theme=light] [--reduced]
//
// Two interactions on the settings sheet: choosing another of three (the chosen lens), and pressing
// a button then letting go. Each strip is one row of crops, left to right in time; the instants are
// printed. Never overwrites (a suffix is added to the folder's name); nothing is deleted.
import { chromium } from 'playwright';
import { mkdirSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => process.argv.includes(`--${k}`);
const url = arg('url', 'http://127.0.0.1:5207');
const styles = arg('styles', 'original,astra,enhanced').split(',');
const bg = arg('bg', 'dark'), theme = arg('theme', 'light');
let out = arg('out', '');
if (!out) { console.error('motion.mjs: --out=<folder> is required'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { let n = 2; while (existsSync(`${out}-${n}`)) n++; out = `${out}-${n}`; }
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined), args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, reducedMotion: has('reduced') ? 'reduce' : 'no-preference' });
const problems = [];
const report = { made: new Date().toISOString(), url, bg, theme, reduced: has('reduced'), strips: [] };

// frames (sixtieths) after the event at which a crop is taken
const CHOOSE = [0, 2, 4, 6, 8, 11, 14, 18, 24, 32, 44];
const PRESS_DOWN = [1, 3, 6], PRESS_UP = [1, 3, 5, 8, 11, 15, 22];

for (const style of styles) {
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${style}: ${e}`));
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?board=gear&bare=1&glass=${style}&theme=${theme}&bg=${bg}&motion=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready(), null, { timeout: 30000 });
  if (style !== 'original') await page.waitForFunction(() => window.__GALLERY.glass.drawn !== 'css' && (window.__GALLERY.glass.drawn !== 'gpu' || window.__GALLERY.drawnFrames() > 0), null, { timeout: 30000 });
  await page.waitForTimeout(900);
  const drawn = await page.evaluate(() => window.__GALLERY.glass.drawn);
  const step = async (n) => { for (let i = 0; i < n; i++) await page.evaluate(() => { window.__GALLERY.step(1 / 60); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }); };
  const strip = async (name, frames, clip, t0 = 0) => {
    const files = []; let at = 0;
    for (const f of frames) {
      await step(f - at); at = f;
      const file = join(out, `${name}--${style}--f${String(t0 + f).padStart(2, '0')}.png`);
      await page.screenshot({ path: file, clip });
      files.push(file);
    }
    return files;
  };
  const tile = (name, files) => {
    const o = join(out, `${name}--${style}.png`);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-n', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${files.length}`, '-frames:v', '1', o]);
    return o;
  };
  // ---- choosing another of three
  const seg = page.locator('.ba-seg').first();
  await seg.scrollIntoViewIfNeeded();
  const sb = await seg.boundingBox();
  const clipA = { x: Math.max(0, sb.x - 14), y: Math.max(0, sb.y - 12), width: sb.width + 28, height: sb.height + 24 };
  await page.evaluate(() => window.__GALLERY.hold(true));
  await seg.locator('button').last().click();
  const a = await strip('choose', CHOOSE, clipA);
  report.strips.push({ what: 'choosing the last of three', style, drawn, frames: CHOOSE, file: tile('choose', a) });
  // ---- pressing a button, and letting go
  const btn = page.locator('.ba-side .ba-btn:not(.primary):not(.quiet)').first();
  const bb = await btn.boundingBox();
  const clipB = { x: Math.max(0, bb.x - 16), y: Math.max(0, bb.y - 14), width: bb.width + 32, height: bb.height + 28 };
  const rest = join(out, `press--${style}--rest.png`);
  await step(30); await page.screenshot({ path: rest, clip: clipB });
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.mouse.down();
  const d = await strip('press-down', PRESS_DOWN, clipB);
  await page.mouse.up();
  const u = await strip('press-up', PRESS_UP, clipB, 100);
  report.strips.push({ what: 'pressing a button (three crops), then letting go (seven)', style, drawn, frames: { rest: 0, down: PRESS_DOWN, up: PRESS_UP }, file: tile('press', [rest, ...d, ...u]) });
  await page.close();
}
report.problems = problems;
writeFileSync(join(out, 'MOTION.json'), JSON.stringify(report, null, 1));
await browser.close();
for (const s of report.strips) console.log(`${s.style.padEnd(9)} drawn ${s.drawn.padEnd(8)} ${s.what}: ${s.file}`);
console.log(`instants (sixtieths of a second after the event): choose ${CHOOSE.join(' ')}; press down ${PRESS_DOWN.join(' ')}, up ${PRESS_UP.join(' ')}${problems.length ? `\n${problems.length} page problems:\n  ` + problems.slice(0, 8).join('\n  ') : ''}`);
