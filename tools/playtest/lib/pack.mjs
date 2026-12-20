// pack.mjs — the looked-at pack of a run (09 Playtest Lab): what an agent studies before it says
// anything about how a thing looks (GAMEPLAY_VALIDATION.md, level 3).
//
//   contact.jpg        twelve frames at even intervals (and at the policy's own notes), each captioned with
//                      the time and what the game was doing
//   distance-480.jpg   the same frames, each 480 pixels wide and uncaptioned: the stand-in for seeing the
//                      screen from three metres away. Does a frame still show what to do and what happened?
//   best.mp4           the best five seconds (the adapter's highlight score), with no caption: would it tell
//                      a stranger what this is?
//   sheet-frames/      the frames the two sheets were made from, as files, and frames.json (which picture is which moment)
//   contact.html, distance-480.html   the sheets as pages (what the two pictures are screenshots of)
//
// Made from the run's video (a captured run) or from its stills (`--stills=<seconds>`, for a soak).
// NOTHING IS REMOVED by this file: not the video, not the stills, not its own working files (they
// are the ones listed above). A pack is a megabyte or two.

import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function sheet(outDir, cells, name, { width, columns, captions }) {
  if (!cells.length) return null;
  const out = resolve(outDir, `${name}.jpg`);
  if (existsSync(out)) return null; // never overwritten
  const { chromium } = await import('playwright');
  const html = `<!doctype html><meta charset=utf-8><title>${name}</title><style>body{margin:0;background:#111;font:14px -apple-system,Helvetica,Arial,sans-serif;color:#eee}
    main{display:grid;grid-template-columns:repeat(${columns},${width}px);gap:4px;padding:4px;width:max-content}
    figure{margin:0;position:relative}img{width:${width}px;display:block}
    figcaption{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.62);padding:4px 7px}</style><main>${cells.map((c) => `<figure><img src="${c.src}">${captions ? `<figcaption>${esc(c.label)}</figcaption>` : ''}</figure>`).join('')}</main>`;
  const htmlPath = resolve(outDir, `${name}.html`);
  writeFileSync(htmlPath, html, { flag: 'wx' });
  // installed Google Chrome first (the run itself uses it); Playwright's bundled browser only as a fallback
  const b = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined) }).catch(() => chromium.launch());
  try {
    const p = await b.newPage({ viewport: { width: width * columns + 4 * (columns + 1), height: 400 } });
    await p.goto(`file://${htmlPath}`);
    await p.waitForLoadState('load');
    await p.locator('main').screenshot({ path: out, type: 'jpeg', quality: 82 });
    return `${name}.jpg`;
  } finally {
    await b.close();
  }
}

/**
 * Make the pack.
 *   video, firstT     the run's video and the run-clock ms of its first frame (a captured run), or
 *   stills            [{ file, t }] taken during the run (ms on the run's clock)
 *   items             [{ t (ms), label }] the moments to show (the caller chooses: even intervals and notes)
 *   best              { fromS, toS } on the run's clock, or null
 * Returns { contact, distance, best, frames, dir } (file names; null where not made).
 */
export async function makePack({ outDir, video = null, firstT = 0, stills = null, items = [], best = null, fps = 30 }) {
  const dir = resolve(outDir, 'sheet-frames');
  mkdirSync(dir, { recursive: true });
  const out = { contact: null, distance: null, best: null, frames: 0, dir: 'sheet-frames', errors: [] };
  const cells = [];
  if (video && existsSync(video)) {
    // one pass over the video for every frame wanted: frame n of the video is the page at firstT + n / fps
    const want = [];
    for (const it of items) { const n = Math.max(0, Math.round(((it.t - firstT) / 1000) * fps)); if (!want.some((w) => w.n === n)) want.push({ n, it }); }
    want.sort((a, b) => a.n - b.n);
    if (want.length) {
      const pattern = resolve(dir, `v%04d.jpg`);
      const firstNew = readdirSync(dir).filter((f) => /^v\d+\.jpg$/.test(f)).length; // a pack is made once; were it asked for again its files would be new ones
      try {
        ff(['-i', video, '-vf', `select='${want.map((w) => `eq(n\\,${w.n})`).join('+')}'`, '-vsync', '0', '-q:v', '3', '-start_number', String(firstNew + 1), pattern]);
        const made = readdirSync(dir).filter((f) => /^v\d+\.jpg$/.test(f)).sort().slice(firstNew);
        made.forEach((f, i) => { const w = want[i]; if (!w) return; cells.push({ src: `sheet-frames/${f}`, label: `${(w.it.t / 1000).toFixed(1)} s · ${w.it.label ?? ''}`, t: Math.round(w.it.t), frame: w.n }); });
      } catch (e) { out.errors.push(`frames: ${String(e.stderr || e.message).slice(0, 200)}`); }
    }
  } else if (stills && stills.length) {
    for (const it of items) {
      let b = stills[0]; for (const s of stills) if (Math.abs(s.t - it.t) < Math.abs(b.t - it.t)) b = s;
      const src = `stills/${b.file.split('/').pop()}`; // the stills stay where they were taken; the sheet points at them
      if (cells.some((c) => c.src === src)) continue;
      cells.push({ src, label: `${(b.t / 1000).toFixed(1)} s · ${it.label ?? ''}`, t: b.t });
    }
  }
  out.frames = cells.length;
  if (cells.length) {
    const index = resolve(dir, 'frames.json');
    if (!existsSync(index)) writeFileSync(index, JSON.stringify(cells, null, 1)); // which picture is which moment
    out.contact = await sheet(outDir, cells, 'contact', { width: 420, columns: 3, captions: true }).catch((e) => { out.errors.push(`contact: ${String(e.message).slice(0, 160)}`); return null; });
    out.distance = await sheet(outDir, cells, 'distance-480', { width: 480, columns: 3, captions: false }).catch((e) => { out.errors.push(`distance: ${String(e.message).slice(0, 160)}`); return null; });
  }
  if (video && existsSync(video) && best && !existsSync(resolve(outDir, 'best.mp4'))) {
    const ss = Math.max(0, best.fromS - firstT / 1000);
    try { ff(['-i', video, '-ss', ss.toFixed(2), '-t', Math.max(1, best.toS - best.fromS).toFixed(2), '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', resolve(outDir, 'best.mp4')]); out.best = 'best.mp4'; } catch (e) { out.errors.push(`best: ${String(e.stderr || e.message).slice(0, 160)}`); }
  }
  return out;
}

/** every still a run kept, oldest first: [{ file, t }] (named <ms>.jpg in <outDir>/stills) */
export function listStills(outDir) {
  const d = resolve(outDir, 'stills');
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => /^\d+\.jpg$/.test(f)).map((f) => ({ file: resolve(d, f), t: Number(f.replace('.jpg', '')) })).sort((a, b) => a.t - b.t);
}
