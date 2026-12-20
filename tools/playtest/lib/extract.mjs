#!/usr/bin/env node
// Real footage → landmark tape. Runs PosePuppet's own MediaPipe PoseLandmarker (same package,
// same model files, same options as packages/pose-runtime/src/detector.ts) over a clip frame by
// frame in headless Chrome, so every frame is detected (no real-time drops) and timestamps are the
// clip's own. The tape is raw (pre-mirror) like the detector's output; playtest.mjs --landmarks
// mirrors it, runs Predictive Pose Continuity and the body-input core, then plays the signals.
//
//   node tools/playtest/lib/extract.mjs <clip.mp4|.mov> [--model=full|lite] [--fps=30] [--from=s] [--to=s]
//        [--out=<tape.json>] [--rotate=0|90|180|270]
//
// Clips of real people are private: tapes default to .local/playtest/tapes/ (ignored). Reports the
// per-frame inference time on this machine — the detector's share of real-time latency.

import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { resolve, basename, extname } from 'node:path';
import { createRequire } from 'node:module';
import { launch } from './browser.mjs';
import { REPO } from './bundle.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const clip = argv.find((a) => !a.startsWith('--'));
if (!clip) { console.error('usage: extract.mjs <clip> [--model=full|lite]'); process.exit(2); }
const model = opt('model', 'full');
const fps = Number(opt('fps', '30'));
const from = Number(opt('from', '0'));
const to = opt('to') ? Number(opt('to')) : null;
const rotate = Number(opt('rotate', '0'));
// --out=- : the tape goes to standard output and nothing is written to disk (intake.mjs reads it there)
const toStdout = opt('out') === '-';
const out = toStdout ? null : resolve(opt('out', resolve(REPO, '.local', 'playtest', 'tapes', `${basename(clip, extname(clip))}-${model}.json`)));
if (out && existsSync(out)) { console.error(`[extract] refused: ${out} exists, and a tape is never overwritten`); process.exit(3); }
if (out) mkdirSync(resolve(out, '..'), { recursive: true });

const require = createRequire(resolve(REPO, 'package.json'));
const tvDir = resolve(require.resolve('@mediapipe/tasks-vision'), '..');
const modelsDir = [resolve(REPO, 'public/models'), '/Users/lekan/Dev/posepuppet/public/models'].find((d) => existsSync(resolve(d, `pose_landmarker_${model}.task`)));
if (!modelsDir) throw new Error('pose model not found (run npm install in the main checkout)');

const ORIGIN = 'http://playtest.local';
const html = `<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<video id=v muted playsinline style="max-width:640px"></video><canvas id=c></canvas>
<script type=module>
import { FilesetResolver, PoseLandmarker } from '${ORIGIN}/tv/vision_bundle.mjs';
window.run = async (opts) => {
  const v = document.getElementById('v');
  // (09: the clip is played from its address, a few megabytes at a time, never loaded whole: Lekan's recordings are large)
  v.src = '${ORIGIN}/clip';
  await new Promise((r, x) => { v.addEventListener('loadedmetadata', r, { once: true }); v.addEventListener('error', () => x(new Error('the browser could not open the clip (codec?)')), { once: true }); });
  const files = await FilesetResolver.forVisionTasks('${ORIGIN}/tv/wasm');
  let delegate = 'GPU', lm;
  try {
    lm = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '${ORIGIN}/models/pose_landmarker_' + opts.model + '.task', delegate },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  } catch (e) {
    delegate = 'CPU';
    lm = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '${ORIGIN}/models/pose_landmarker_' + opts.model + '.task', delegate },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  }
  // optional rotation (phone clips): draw into a canvas
  const c = document.getElementById('c');
  const rot = opts.rotate;
  const W = rot % 180 ? v.videoHeight : v.videoWidth, H = rot % 180 ? v.videoWidth : v.videoHeight;
  const scale = Math.min(1, 960 / Math.max(W, H));
  c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const g = c.getContext('2d');
  const end = Math.min(v.duration, opts.to ?? v.duration);
  const frames = [], times = [];
  let i = 0;
  for (let t = opts.from; t < end - 1e-3; t = opts.from + (++i) / opts.fps) {
    v.currentTime = t;
    await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
    g.save(); g.translate(c.width / 2, c.height / 2); g.rotate((rot * Math.PI) / 180);
    const dw = v.videoWidth * scale, dh = v.videoHeight * scale;
    g.drawImage(v, -dw / 2, -dh / 2, dw, dh); g.restore();
    const ts = Math.round((t - opts.from) * 1000);
    const t0 = performance.now();
    const r = lm.detectForVideo(c, ts);
    times.push(performance.now() - t0);
    const n = r.landmarks?.[0], w = r.worldLandmarks?.[0];
    const pack = (a) => a.map((p) => ({ x: +p.x.toFixed(5), y: +p.y.toFixed(5), z: +p.z.toFixed(5), visibility: +(p.visibility ?? 0).toFixed(4) }));
    frames.push({ tsMs: ts, world: w ? pack(w) : null, norm: n ? pack(n) : null });
  }
  return { frames, times, delegate, width: c.width, height: c.height, duration: v.duration };
};
window.ready = true;
</script>`;

const { browser, context } = await launch({ viewport: { width: 800, height: 600 } });
try {
  const page = await context.newPage();
  await page.route(`${ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    const p = u.pathname;
    const type = (f) => (f.endsWith('.mjs') || f.endsWith('.js') ? 'text/javascript' : f.endsWith('.wasm') ? 'application/wasm' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    if (p === '/' || p === '/index.html') return route.fulfill({ body: html, contentType: 'text/html' });
    if (p === '/clip') {
      // byte ranges, at most 4 MB an answer: the browser asks for what it needs as it seeks
      const total = statSync(clip).size, m = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '');
      const start = m ? Number(m[1]) : 0, end = Math.min(total - 1, m && m[2] ? Number(m[2]) : total - 1, start + 4 * 2 ** 20 - 1);
      const buf = Buffer.alloc(Math.max(0, end - start + 1)); const fd = openSync(clip, 'r');
      try { readSync(fd, buf, 0, buf.length, start); } finally { closeSync(fd); }
      return route.fulfill({ status: 206, body: buf, contentType: /\.(mov|qt)$/i.test(clip) ? 'video/quicktime' : 'video/mp4', headers: { 'Content-Range': `bytes ${start}-${end}/${total}`, 'Accept-Ranges': 'bytes', 'Content-Length': String(buf.length) } });
    }
    if (p.startsWith('/tv/')) { const f = resolve(tvDir, p.slice(4)); return route.fulfill({ body: readFileSync(f), contentType: type(f) }); }
    if (p.startsWith('/models/')) { const f = resolve(modelsDir, p.slice(8)); return route.fulfill({ body: readFileSync(f), contentType: type(f) }); }
    return route.fulfill({ status: 404, body: '' });
  });
  page.on('pageerror', (e) => console.error('[extract] page error', String(e)));
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction('window.ready === true');
  const t = Date.now();
  const r = await page.evaluate((o) => window.run(o), { model, fps, from, to, rotate });
  const det = r.frames.filter((f) => f.world).length;
  const times = [...r.times].sort((a, b) => a - b);
  const pct = (p) => times[Math.min(times.length - 1, Math.round(p * (times.length - 1)))].toFixed(1);
  const tape = { kind: 'landmark-tape', v: 1, source: clip, model, delegate: r.delegate, fps, from, to, size: [r.width, r.height], detected: det, frames: r.frames,
    inferenceMs: { p50: Number(pct(0.5)), p95: Number(pct(0.95)) } };
  if (toStdout) process.stdout.write(JSON.stringify(tape) + '\n'); else writeFileSync(out, JSON.stringify(tape), { flag: 'wx' });
  (toStdout ? console.error : console.log)(`[extract] ${basename(clip)} · ${r.frames.length} frames (${(r.frames.length / fps).toFixed(1)} s) · pose found in ${det} (${((100 * det) / r.frames.length).toFixed(1)}%) · ${model} model on ${r.delegate} · inference p50 ${pct(0.5)} ms p95 ${pct(0.95)} ms · ${((Date.now() - t) / 1000).toFixed(0)} s → ${out ?? 'standard output'}`);
} finally {
  await browser.close();
}
