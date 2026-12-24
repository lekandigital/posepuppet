// film.mjs — Astra's controls in motion, filmed twice with the same hand: Astra's own reference (a page of its
// own) and the package as the game mounts it (rebuilt, in a frame). (07 Glass.) No game is run.
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/film.mjs --build=<build folder>/dist --out=<new folder>
//        [--ref=http://127.0.0.1:4708] [--theme=light|dark] [--take=controls|water]
//
//   controls   Settings: the glass-style lens dragged across, reversed and let go between two stops; a stop tapped;
//              a switch tapped; the tabs walked; a level's round lens dragged down and back and let go; Narration
//              switched; back to Controls, the Assist lens dragged; then out on the water: Kick three times (the dial sweeps),
//              Dive held and let go, pause and resume
//   water      a flight: a press on the open water and the pointer moved (the bank guide), Escape (the four keys),
//              then the last seconds of an outing counting down
//
// Every frame the browser painted is kept with its own time. From the same frames: each side at the speed it
// happened and at a quarter of it (each frame held four times as long; none invented), and the two side by side.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch, screencast } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const { serveStatic } = await import(resolve(HERE, 'lib.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const build = arg('build', ''), out = arg('out', ''), ref = arg('ref', 'http://127.0.0.1:4708'), theme = arg('theme', 'light'), take = arg('take', 'controls');
if (!build || !out) { console.error('film.mjs: --build=<build folder>/dist and --out=<new folder> are required'); process.exit(2); }
if (existsSync(out)) { console.error(`film.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });
const W = 1280, H = 800;
const server = await serveStatic(resolve(build));
const { browser } = await launch({ slot: 'none', label: 'film of Astra’s controls, reference and framed package (no game)' });
const errors = [];

async function film(name, url, framed) {
  // (the frames are working files: they go where --frames says, the films stay in --out)
  const dir = join(arg('frames', out), `frames-${take}-${theme}-${name}`); mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  await page.goto(url, { waitUntil: 'load' });
  const doc = framed ? page.frameLocator('iframe') : page;
  await doc.locator('#bay[data-ready]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  const frames = [], marks = [];
  const stop = await screencast(context, page, (buf, t) => { const f = `f${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(join(dir, f), buf); frames.push({ f, t }); }, { maxWidth: W, maxHeight: H, quality: 82 });
  const mark = (what) => marks.push({ what, frame: frames.length });
  const box = async (loc) => { const b = await loc.first().boundingBox(); if (!b) throw new Error(`${name}: not on the page`); return b; };
  const glide = async (ax, ay, bx, by, ms) => { const n = Math.max(2, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { const f = i / n, e = f * f * (3 - 2 * f); await page.mouse.move(ax + (bx - ax) * e, ay + (by - ay) * e); await page.waitForTimeout(ms / n); } };
  const press = async (label, ms = 900) => { await doc.getByRole('button', { name: label, exact: true }).first().click(); await page.waitForTimeout(ms); };
  try {
    if (take === 'controls') {
      mark('glass style: lens dragged from Reference toward Original, reversed, let go between two stops');
      const g = await box(doc.getByRole('radiogroup', { name: 'Glass style' }));
      const y = g.y + g.height - 22, x0 = g.x + g.width - 40, x1 = g.x + 40;
      await page.mouse.move(x0, y); await page.waitForTimeout(300); await page.mouse.down(); await page.waitForTimeout(250);
      await glide(x0, y, x1 + 10, y, 1100); await glide(x1 + 10, y, x1 + (x0 - x1) * 0.62, y, 800); await page.waitForTimeout(250);
      await page.mouse.up(); await page.waitForTimeout(1200);
      mark('glass style: Reference tapped');
      await doc.getByRole('radiogroup', { name: 'Glass style' }).getByRole('radio').last().click(); await page.waitForTimeout(1200);
      mark('switch: Glass refraction off, then on');
      await press('Glass refraction', 1000); await press('Glass refraction', 1000);
      mark('tabs: Bay, then Sound');
      await press('Bay', 1000); await press('Sound', 1000);
      mark('level: Music’s round lens dragged down, back up to its end, let go');
      const m = await box(doc.getByRole('slider', { name: 'Music' }));
      const my = m.y + m.height / 2, a = m.x + m.width * 0.8, b = m.x + m.width * 0.25;
      await page.mouse.move(a, my); await page.mouse.down(); await page.waitForTimeout(200);
      await glide(a, my, b, my, 900); await glide(b, my, m.x + m.width - 2, my, 900); await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(1100);
      mark('switch: Narration off, then on');
      await press('Narration', 1000); await press('Narration', 1000);
      mark('Back to Controls; the Assist lens dragged from its stop to Expert and let go');
      await press('Back', 1200);
      const dgr = await box(doc.getByRole('radiogroup', { name: 'Assist' }));
      const dy = dgr.y + dgr.height - 22;
      await page.mouse.move(dgr.x + dgr.width / 2, dy); await page.mouse.down(); await page.waitForTimeout(200);
      await glide(dgr.x + dgr.width / 2, dy, dgr.x + dgr.width - 30, dy, 800); await page.mouse.up(); await page.waitForTimeout(1200);
      mark('out on the water; Kick three times; Dive held and let go; pause; resume');
      await doc.getByRole('button', { name: /Return to play|Back to/ }).first().click(); await page.waitForTimeout(1800);
      for (let i = 0; i < 3; i++) { await press('Kick', 550); }
      const dv = await box(doc.getByRole('button', { name: 'Hold to dive and release to burst' }));
      await page.mouse.move(dv.x + dv.width / 2, dv.y + dv.height / 2); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up(); await page.waitForTimeout(2600);
      await press('Pause', 1300); await press('Resume play', 1500);
    } else {
      mark('flight: a press on the open water, the pointer moved left and right (the bank guide)');
      await page.mouse.move(W / 2, H / 2); await page.waitForTimeout(400); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500);
      await glide(W / 2, H / 2, W * 0.78, H * 0.42, 900); await glide(W * 0.78, H * 0.42, W * 0.24, H * 0.5, 1300); await glide(W * 0.24, H * 0.5, W / 2, H / 2, 800);
      await page.waitForTimeout(900);
      mark('Escape: the aim is released, the four keys show');
      await page.keyboard.press('Escape'); await page.waitForTimeout(2600);
      mark('Escape again: paused; resume');
      await page.keyboard.press('Escape'); await page.waitForTimeout(1300);
      await press('Resume play', 1600);
    }
    mark('end');
  } finally {
    await stop();
    await context.close();
  }
  const list = (k) => frames.map((x, i) => `file '${join(dir, x.f)}'\nduration ${Math.max(0.008, ((frames[i + 1]?.t ?? x.t + 0.05) - x.t)) * k}`).join('\n') + `\nfile '${join(dir, frames[frames.length - 1].f)}'\n`;
  const made = {};
  for (const [k, suffix] of [[1, ''], [4, '-slow']]) {
    const txt = join(dir, `list${suffix}.txt`); writeFileSync(txt, list(k));
    const file = join(out, `${take}-${theme}-${name}${suffix}.mp4`);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', txt, '-vf', 'scale=960:-2,fps=60', '-pix_fmt', 'yuv420p', '-crf', '21', file]);
    made[suffix || 'normal'] = file;
  }
  const span = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
  return { name, url, frames: frames.length, seconds: +span.toFixed(2), fps: +(frames.length / Math.max(0.01, span)).toFixed(1), marks, made };
}

const q = take === 'controls' ? `?view=settings&preview=${theme}${theme === 'dark' ? '&water=night' : ''}` : `?view=play&cue=steer&preview=${theme}&water=${theme === 'dark' ? 'night' : 'day'}`;
const sides = [];
try {
  sides.push(await film('reference', `${ref}/${q}`, false));
  sides.push(await film('framed-package', `${server.url}/embedded.html${q}`, true));
  // the two side by side, at the speed it happened and at a quarter of it (each side keeps its own timing)
  for (const k of ['normal', '-slow']) {
    const file = join(out, `${take}-${theme}-side-by-side${k === 'normal' ? '' : k}.mp4`);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', sides[0].made[k], '-i', sides[1].made[k], '-filter_complex', '[0:v]pad=iw+8:ih:0:0:white[a];[a][1:v]hstack=inputs=2', '-pix_fmt', 'yuv420p', '-crf', '22', file]);
    sides.push({ sideBySide: file });
  }
} catch (e) { errors.push('stopped: ' + String(e && e.stack ? e.stack : e).slice(0, 400)); }
writeFileSync(join(out, `${take}-${theme}.json`), JSON.stringify({ at: new Date().toISOString(), theme, take, viewport: [W, H], left: 'Astra’s reference, a page of its own', right: 'the rebuilt package in a frame, as the game mounts it', sides, errors }, null, 1));
for (const s of sides) if (s.frames) console.log(`${s.name}: ${s.frames} frames over ${s.seconds} s (${s.fps} a second)`);
console.log('errors', errors.length, errors.slice(0, 4));
await browser.close();
server.close?.();
process.exit(0);
