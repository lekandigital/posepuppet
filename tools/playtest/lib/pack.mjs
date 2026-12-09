// pack.mjs — the looked-at pack of a run (09 Playtest Lab): what an agent studies before it says
// anything about how a thing looks (GAMEPLAY_VALIDATION.md, level 3).
//
//   contact.jpg        twelve frames at even intervals (and at the policy's own notes), each captioned with
//                      the time and what the game was doing
//   distance-480.jpg   the same frames, each 480 pixels wide and uncaptioned: the stand-in for seeing the
//                      screen from three metres away. Does a frame still show what to do and what happened?
//   best.mp4           the best five seconds (the adapter's highlight score), with no caption: would it tell
//                      a stranger what this is?
//
// These are kept. The whole video and every frame are deleted unless the run was asked to keep the
// video (`--keep-video`): a pack is a megabyte or two, a video sixteen megabytes a minute.
// Made from the run's video (a captured run) or from its stills (`--stills=<seconds>`, for a soak).

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, existsSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function sheet(outDir, cells, name, { width, columns, captions }) {
  if (!cells.length) return null;
  const { chromium } = await import('playwright');
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111;font:14px -apple-system,Helvetica,Arial,sans-serif;color:#eee}
    main{display:grid;grid-template-columns:repeat(${columns},${width}px);gap:4px;padding:4px;width:max-content}
    figure{margin:0;position:relative}img{width:${width}px;display:block}
    figcaption{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.62);padding:4px 7px}</style><main>${cells.map((c) => `<figure><img src="file://${c.file}">${captions ? `<figcaption>${esc(c.label)}</figcaption>` : ''}</figure>`).join('')}</main>`;
  const htmlPath = resolve(outDir, `_${name}.html`);
  writeFileSync(htmlPath, html);
  // installed Google Chrome first (the run itself uses it); Playwright's bundled browser only as a fallback
  const b = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined) }).catch(() => chromium.launch());
  try {
    const p = await b.newPage({ viewport: { width: width * columns + 4 * (columns + 1), height: 400 } });
    await p.goto(`file://${htmlPath}`);
    await p.waitForLoadState('load');
    const out = resolve(outDir, name);
    await p.locator('main').screenshot({ path: out, type: 'jpeg', quality: 82 });
    return out;
  } finally {
    await b.close();
    rmSync(htmlPath, { force: true });
  }
}

/**
 * Make the pack.
 *   video, firstT     the run's video and the run-clock ms of its first frame (a captured run), or
 *   stills            [{ file, t }] taken during the run (ms on the run's clock)
 *   items             [{ t (ms), label }] the moments to show (the caller chooses: even intervals and notes)
 *   best              { fromS, toS } on the run's clock, or null
 * Returns { contact, distance, best, frames } (file names, null where not made).
 */
export async function makePack({ outDir, video = null, firstT = 0, stills = null, items = [], best = null }) {
  const tmp = resolve(outDir, '_cells');
  mkdirSync(tmp, { recursive: true });
  const out = { contact: null, distance: null, best: null, frames: 0 };
  try {
    const cells = [];
    if (video && existsSync(video)) {
      for (const [i, it] of items.entries()) {
        const file = resolve(tmp, `${String(i).padStart(3, '0')}.jpg`);
        const tv = Math.max(0, (it.t - firstT) / 1000);
        try { ff(['-ss', tv.toFixed(2), '-i', video, '-frames:v', '1', '-q:v', '3', file]); } catch { continue; }
        if (existsSync(file)) cells.push({ file, label: `${(it.t / 1000).toFixed(1)} s · ${it.label ?? ''}` });
      }
    } else if (stills && stills.length) {
      for (const it of items) { let b = stills[0]; for (const s of stills) if (Math.abs(s.t - it.t) < Math.abs(b.t - it.t)) b = s; if (!cells.some((c) => c.file === b.file)) cells.push({ file: b.file, label: `${(b.t / 1000).toFixed(1)} s · ${it.label ?? ''}` }); }
    }
    out.frames = cells.length;
    if (cells.length) {
      out.contact = await sheet(outDir, cells, 'contact.jpg', { width: 420, columns: 3, captions: true }).then((p) => (p ? 'contact.jpg' : null));
      out.distance = await sheet(outDir, cells, 'distance-480.jpg', { width: 480, columns: 3, captions: false }).then((p) => (p ? 'distance-480.jpg' : null));
    }
    if (video && existsSync(video) && best) {
      const ss = Math.max(0, best.fromS - firstT / 1000);
      try { ff(['-ss', ss.toFixed(2), '-i', video, '-t', Math.max(1, best.toS - best.fromS).toFixed(2), '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', resolve(outDir, 'best.mp4')]); out.best = 'best.mp4'; } catch { /* no clip */ }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}

/** every still a run kept, oldest first: [{ file, t }] (named <ms>.jpg in <outDir>/stills) */
export function listStills(outDir) {
  const d = resolve(outDir, 'stills');
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => /^\d+\.jpg$/.test(f)).map((f) => ({ file: resolve(d, f), t: Number(f.replace('.jpg', '')) })).sort((a, b) => a.t - b.t);
}
