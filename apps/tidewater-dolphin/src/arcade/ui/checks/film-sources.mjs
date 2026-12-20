// film-sources.mjs — the two source demos, filmed with the gestures film.mjs uses, to set beside Tidewater's lens
// (07 Glass).
//
//   node src/arcade/ui/checks/film-sources.mjs --out=<new folder> [--bg=<image file>] [--slow=4]
//
// It opens Lekan's own published demos (read only; nothing of them is changed or kept):
//   · Hubs: https://glass-projects-lab-liquid-glass-web-react.vercel.app/  ("As a component primitive")
//   · the liquid toggle: https://glass-projects-lab-cross-browser-to.vercel.app/
// For the Hubs demo two style rules are added to the loaded page, for the capture only: the page is given the
// same detailed picture Tidewater's gallery is filmed over, and the toggle's opaque dark track is made clear,
// so that what its lens does to a picture can be seen. Its lens, labels and behaviour are untouched.
// Each is filmed from the browser's own screencast: <name>-normal.mp4 and the very same frames slowed
// (<name>-slow-4x.mp4), cut to the control. Nothing is overwritten or deleted.
import { chromium } from 'playwright';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = arg('out', '');
const SLOW = Number(arg('slow', '4'));
const bgFile = resolve(arg('bg', join(HERE, '../gallery/backdrops/temple.jpg')));
if (!out) { console.error('film-sources.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`film-sources.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });
const picture = `data:image/jpeg;base64,${readFileSync(bgFile).toString('base64')}`;

const browser = await chromium.launch({ headless: true, channel: process.platform === 'darwin' ? 'chrome' : undefined, args: ['--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
const report = { made: new Date().toISOString(), picture: bgFile, slow: SLOW, films: [] };

async function film(name, url, prepare, act, stills) {
  const context = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  const box = await prepare(page);
  await page.waitForTimeout(1200);
  const cdp = await context.newCDPSession(page);
  const frames = [], marks = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  const mark = async (n, still = false) => { marks.push({ name: n, frame: frames.length }); if (still) await page.screenshot({ path: join(out, `${name}-${n.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`), clip: box }); };
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
  await page.waitForTimeout(400);
  await act(page, mark);
  await cdp.send('Page.stopScreencast');
  await context.close();
  // (a page whose scroll bar comes and goes sends a frame or two of another size: only frames of the usual size are kept)
  const sizeOf = (b64) => { const b = Buffer.from(b64.slice(0, 4096), 'base64'); for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; i += 2 + b.readUInt16BE(i + 2); } return '?'; };
  const sizes = new Map(); for (const f of frames) { f.size = sizeOf(f.data); sizes.set(f.size, (sizes.get(f.size) ?? 0) + 1); }
  const usual = Array.from(sizes.entries()).sort((a, b) => b[1] - a[1])[0][0];
  const dropped = frames.filter((f) => f.size !== usual).length;
  for (let i = frames.length - 1; i >= 0; i--) if (frames[i].size !== usual) frames.splice(i, 1);
  const [fw, fh] = usual.split('x').map(Number);
  box.x = Math.max(0, Math.min(box.x, fw - box.width)); box.y = Math.max(0, Math.min(box.y, fh - box.height));
  const t0 = frames[0].t, span = frames[frames.length - 1].t - t0;
  const encode = (file, stretch) => new Promise((res, rej) => {
    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-vf', `crop=${Math.round(box.width)}:${Math.round(box.height)}:${Math.round(box.x)}:${Math.round(box.y)},scale=iw*2:ih*2:flags=lanczos,pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p`, '-c:v', 'libx264', '-crf', '23', '-movflags', '+faststart', join(out, file)], { stdio: ['pipe', 'inherit', 'inherit'] });
    ff.on('error', rej); ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))); ff.stdin.on('error', () => {});
    (async () => { let shown = 0; for (let i = 0; i < frames.length; i++) { const until = i + 1 < frames.length ? (frames[i + 1].t - t0) * stretch : (frames[i].t - t0) * stretch + 0.5; const buf = Buffer.from(frames[i].data, 'base64'); while (shown / 60 < until) { if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); shown++; } } ff.stdin.end(); })();
  });
  await encode(`${name}-normal.mp4`, 1);
  await encode(`${name}-slow-${SLOW}x.mp4`, SLOW);
  report.films.push({ name, url, frameSize: usual, framesOfAnotherSizeLeftOut: dropped, frames: frames.length, seconds: +span.toFixed(2), framesPerSecond: +((frames.length - 1) / span).toFixed(1), marks: marks.map((m) => ({ name: m.name, second: +(frames[Math.max(0, Math.min(m.frame, frames.length - 1))].t - t0).toFixed(2) })) });
  console.log(`${name}: ${frames.length} frames in ${span.toFixed(1)} s`);
}

// ---- Hubs: the lens over a picture
await film('hubs', 'https://glass-projects-lab-liquid-glass-web-react.vercel.app/', async (page) => {
  await page.addStyleTag({ content: `body, html { background: url("${picture}") center / cover fixed !important; } .toggle { background: transparent !important; } main, section, .card, .panel { background: transparent !important; }` });
  const tg = page.locator('.toggle').first();
  await tg.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const b = await tg.boundingBox();
  return { x: Math.round(b.x) - 50, y: Math.round(b.y) - 40, width: Math.round(b.width) + 100, height: Math.round(b.height) + 80 };
}, async (page, mark) => {
  const bs = await page.evaluate(() => Array.from(document.querySelector('.toggle').querySelectorAll('button')).map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  const [a, b] = bs;
  await mark('rest', true);
  await page.mouse.move(a.x, a.y, { steps: 6 }); await page.waitForTimeout(250);
  await page.mouse.down(); await page.waitForTimeout(1100);
  await mark('held', true);
  for (let i = 1; i <= 30; i++) { await page.mouse.move(a.x + (b.x - a.x) * 0.5 * i / 30, a.y); await page.waitForTimeout(18); }
  await page.waitForTimeout(350);
  await mark('mid-drag', true);
  for (let i = 1; i <= 5; i++) { await page.mouse.move(a.x + (b.x - a.x) * (0.5 - 0.45 * i / 5), a.y); await page.waitForTimeout(16); }
  for (let i = 1; i <= 6; i++) { await page.mouse.move(a.x + (b.x - a.x) * (0.05 + 0.85 * i / 6), a.y); await page.waitForTimeout(16); }
  await mark('let go');
  await page.mouse.up(); await page.waitForTimeout(1500);
  await mark('settled', true);
  await page.mouse.move(a.x, a.y, { steps: 5 }); await page.waitForTimeout(150);
  await mark('tap');
  await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(1500);
});

// ---- the liquid toggle: its shape
await film('liquid-toggle', 'https://glass-projects-lab-cross-browser-to.vercel.app/', async (page) => {
  await page.waitForSelector('.liquid-toggle', { timeout: 30000 });
  await page.addStyleTag({ content: 'div.tp-dfwv, .arrow { display: none !important; }' });
  const b = await page.locator('.liquid-toggle').boundingBox();
  return { x: Math.round(b.x) - 90, y: Math.round(b.y) - 60, width: Math.round(b.width) + 180, height: Math.round(b.height) + 120 };
}, async (page, mark) => {
  const b = await page.locator('.liquid-toggle').boundingBox();
  const x0 = b.x + b.width * 0.3, y = b.y + b.height / 2, x1 = b.x + b.width * 0.75;
  await mark('rest', true);
  await page.mouse.move(x0, y, { steps: 6 }); await page.waitForTimeout(250);
  await page.mouse.down(); await page.waitForTimeout(1100);
  await mark('held', true);
  for (let i = 1; i <= 30; i++) { await page.mouse.move(x0 + (x1 - x0) * 0.5 * i / 30, y); await page.waitForTimeout(18); }
  await page.waitForTimeout(350);
  await mark('mid-drag', true);
  for (let i = 1; i <= 5; i++) { await page.mouse.move(x0 + (x1 - x0) * (0.5 - 0.45 * i / 5), y); await page.waitForTimeout(16); }
  for (let i = 1; i <= 3; i++) { await page.mouse.move(x0 + (x1 - x0) * (0.05 + 0.45 * i / 3), y); await page.waitForTimeout(16); }
  await mark('fast', true);
  for (let i = 4; i <= 6; i++) { await page.mouse.move(x0 + (x1 - x0) * (0.05 + 0.9 * i / 6), y); await page.waitForTimeout(16); }
  await mark('let go');
  await page.mouse.up(); await page.waitForTimeout(1500);
  await mark('settled', true);
  await mark('tap');
  await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(1600);
});
await browser.close();
writeFileSync(join(out, 'FILM.json'), JSON.stringify(report, null, 2));
