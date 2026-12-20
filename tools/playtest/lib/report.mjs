// Run outputs: the captured frames → an mp4 on the run clock, a labelled contact sheet (one frame
// per choreography segment), highlight clips, and a Markdown report a person can read.

import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';


function ff(args) {
  // -n: an existing file is never written over (09, 2026-12-20: nothing this harness writes replaces evidence)
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
}

/** frames: [{ file, t }] with t = ms on the run clock. Writes video.mp4 (constant 30 fps resample). */
export function makeVideo(outDir, frames) {
  if (frames.length < 2) return null;
  const list = frames.map((f, i) => {
    const next = frames[i + 1];
    const d = next ? Math.max(0.001, (next.t - f.t) / 1000) : 0.033;
    return `file '${f.file}'\nduration ${d.toFixed(4)}`;
  });
  list.push(`file '${frames.at(-1).file}'`);
  const listPath = resolve(outDir, 'frames.txt');
  writeFileSync(listPath, list.join('\n') + '\n');
  const out = resolve(outDir, 'video.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', listPath, '-vf', 'fps=30,scale=960:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', '27', out]);
  return out;
}

/** Cut [fromS, toS] (run clock, s) out of video.mp4; firstFrameT = run-clock ms of the video's first frame. */
export function cutClip(outDir, name, fromS, toS, firstFrameT) {
  const src = resolve(outDir, 'video.mp4');
  if (!existsSync(src)) return null;
  const ss = Math.max(0, fromS - firstFrameT / 1000);
  const out = resolve(outDir, `${name}.mp4`);
  if (existsSync(out)) return null;
  ff(['-i', src, '-ss', ss.toFixed(2), '-t', (toS - fromS).toFixed(2), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', out]);
  return out;
}

/** One frame per item (nearest to item.t ms), labelled, tiled 3 wide → contact.jpg.
 *  Rendered as an HTML grid in headless Chromium (portable; no ffmpeg text filters needed). */
export async function contactSheet(outDir, frames, items, name = 'contact.jpg', width = 420) {
  if (!frames.length || !items.length) return null;
  const { chromium } = await import('playwright');
  const cells = items.map((it) => {
    let best = frames[0];
    for (const f of frames) if (Math.abs(f.t - it.t) < Math.abs(best.t - it.t)) best = f;
    const label = `${(it.t / 1000).toFixed(1)} s · ${it.label}`.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<figure><img src="file://${best.file}"><figcaption>${label}</figcaption></figure>`;
  });
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111;font:14px -apple-system,Helvetica,Arial,sans-serif;color:#eee}
    main{display:grid;grid-template-columns:repeat(3,${width}px);gap:4px;padding:4px;width:max-content}
    figure{margin:0;position:relative}img{width:${width}px;display:block}
    figcaption{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.62);padding:4px 7px}</style><main>${cells.join('')}</main>`;
  const htmlPath = resolve(outDir, `${name.replace(/\.jpg$/, '')}.html`); // kept beside the picture it was a page of
  writeFileSync(htmlPath, html);
  // installed Google Chrome first (the run itself uses it); Playwright's bundled browser only as a fallback
  const b = await chromium.launch({ channel: process.platform === 'darwin' ? 'chrome' : undefined }).catch(() => chromium.launch());
  try {
    const p = await b.newPage({ viewport: { width: width * 3 + 16, height: 400 } });
    await p.goto(`file://${htmlPath}`);
    await p.waitForLoadState('load');
    const out = resolve(outDir, name);
    if (existsSync(out)) return null; // never written over
    await p.locator('main').screenshot({ path: out, type: 'jpeg', quality: 82 });
    return out;
  } finally {
    await b.close();
  }
}

export function markdown(run) {
  const a = run.analysis;
  const L = [];
  L.push(`# Playtest: ${run.game.label} · ${run.motion.name}`);
  L.push('');
  L.push(`- When: ${run.started} · machine: ${run.env.machine} · renderer: ${run.env.webgpu ? `WebGPU ${run.env.webgpu.vendor}/${run.env.webgpu.architecture}` : 'no WebGPU'} · WebGL: ${run.env.webgl}`);
  L.push(`- Viewport ${run.env.size?.join('×')} · headless · capture ${run.capture ? `on (${run.captureStats?.fps ?? '?'} frames a second, ${run.captureStats?.frameMB ?? '?'} MB of frames, deleted; costs some fps)` : 'off'}`);
  if (run.machine) {
    const m = run.machine, pair = (x, y, u) => (x === null || x === undefined ? '?' : `${x}${u} → ${y}${u}`);
    L.push(`- Machine: load ${m.start.load.join(' / ')} → ${m.end.load.join(' / ')} on ${m.start.cores} cores · memory free ${pair(m.start.memFreePct, m.end.memFreePct, '%')} · swap in use ${pair(m.start.swapUsedMB, m.end.swapUsedMB, ' MB')} · disk free ${pair(m.start.diskFreeGiB, m.end.diskFreeGiB, ' GiB')}`);
    L.push(run.pressure?.length ? `- **Taken under pressure (${run.pressure.join(', ')}): frame times are not product numbers; repeat before relying on them**` : `- Machine quiet${run.measurement ? ' (a measurement: the machine alone, uncaptured)' : ''}: frame times can be used`);
  } else if (run.loadStart) L.push(`- Machine load (1/5/15 min) at start ${run.loadStart.join(' / ')}, at end ${run.loadEnd?.join(' / ')} on ${run.cores} cores${run.loadStart[0] > run.cores ? ' — **overloaded: frame times are not product numbers**' : ''}`);
  L.push(`- Motion: ${run.motion.source} · ${run.motion.duration?.toFixed?.(1)} s · ${run.motion.signals} signals · PPC ${run.motion.ppc ? 'on' : 'off'}`);
  if (a.signalPosting) L.push(`- Signal posting lateness: p50 ${a.signalPosting.p50ms} ms, p95 ${a.signalPosting.p95ms} ms`);
  L.push('');
  L.push('## Frame pacing');
  const f = a.frame;
  if (f) L.push(`${f.fps} fps mean · frame time p50 ${f.p50ms} ms, p95 ${f.p95ms} ms, p99 ${f.p99ms} ms · ${f.over33}% of frames over 33 ms, ${f.over50}% over 50 ms (${f.frames} frames)`);
  L.push('');
  if (Object.keys(a.summary ?? {}).length) {
    L.push('## Session');
    for (const [k, v] of Object.entries(a.summary)) L.push(`- ${k}: ${v}`);
    L.push('');
  }
  L.push('## Did the control do what the body asked?');
  L.push('| segment | check | result | detail |');
  L.push('|---|---|---|---|');
  for (const c of a.checks) L.push(`| ${c.segment} | ${c.what} | ${c.ok ? 'yes' : '**NO**'} | ${c.detail} |`);
  L.push('');
  L.push(`${a.checks.filter((c) => c.ok).length} of ${a.checks.length} checks passed.`);
  L.push('');
  if (a.latency.length) {
    L.push('## Latency (from the moment the body starts the move)');
    L.push('Signal = body-input reaches half of its settled value; game = the game state reaches half of its settled change. Camera capture and pose detection are not included for synthetic motion' + (a.latencyFloorMs ? ` (add about ${a.latencyFloorMs} ms measured separately)` : '') + '.');
    L.push('| segment | channel | signal ms | game ms |');
    L.push('|---|---|---|---|');
    for (const l of a.latency) L.push(`| ${l.segment} | ${l.channel} | ${l.signalMs ?? '—'} | ${l.gameMs ?? '—'} |`);
    L.push('');
  }
  L.push('## Segments');
  L.push('| segment | s | fps | turn °/s | speed | depth / alt | tracking | input | note |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const s of a.segments) {
    const da = s.depthStart != null ? `${s.depthStart}→${s.depthEnd} m` : s.altStart != null ? `${s.altStart}→${s.altEnd}` : '';
    const tr = s.tracking ? Object.entries(s.tracking).map(([k, v]) => `${k} ${v}`).join(', ') : '';
    L.push(`| ${s.label} | ${s.fromS.toFixed(1)}–${s.toS.toFixed(1)} | ${s.frame?.fps ?? ''} | ${s.turnDegS ?? ''} | ${s.speedStart ?? ''}→${s.speedEnd ?? ''} | ${da} | ${tr} | ${s.source ?? ''} | ${s.note ?? ''} |`);
  }
  L.push('');
  L.push('## Tracking');
  L.push(`- Signal confidence below 0.5: ${a.tracking.signalLowConfidence.map((x) => `${x.fromS}–${x.toS} s`).join(', ') || 'never'}`);
  if (a.tracking.gameNotLive) L.push(`- Game not reporting live body tracking: ${a.tracking.gameNotLive.map((x) => `${x.fromS}–${x.toS} s`).join(', ') || 'never'}`);
  if (a.tracking.gameNotOnBody) L.push(`- Game input source not the body: ${a.tracking.gameNotOnBody.map((x) => `${x.fromS}–${x.toS} s`).join(', ') || 'never'}`);
  L.push('');
  if (a.highlights.length) {
    L.push('## Moments worth replaying');
    for (const h of a.highlights) L.push(`- ${h.fromS}–${h.toS} s (score ${h.score}): ${h.tags.join(', ')}${h.clip ? ` → \`${h.clip}\`` : ''}`);
    L.push('');
  }
  if (run.errors?.length) {
    L.push('## Page errors');
    for (const e of run.errors.slice(0, 20)) L.push(`- ${e}`);
  }
  return L.join('\n') + '\n';
}
