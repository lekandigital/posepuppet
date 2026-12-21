#!/usr/bin/env node
// bay-frames.mjs — frame times along one camera path, the same path on any build (Tidewater 08).
//
//   node tools/playtest/policies/bay-frames.mjs --out=<file.json> [--url=http://127.0.0.1:5208] [--flags=<url query>]
//        [--seconds=72] [--slot=measure|play] [--uncapped]
//
// The game runs as it does for a player (its own render loop, no ?bench, nothing recorded) while
// the free camera is flown along a fixed path through the bay: out from the float, round the east
// head, down to the bed east of the channel, across to the colonnade and down it, through the
// basin, up over the east meadow, and out to sea looking home. The path is in the world's own
// coordinates, so two builds are measured over the same water. Each frame's interval is taken from
// requestAnimationFrame's own timestamps. The first five seconds are warm-up and are not counted.
// Every frame slower than 20 ms is listed with where on the path it fell.
//
// --uncapped: a display holds both builds at its refresh rate, which hides what a frame costs. This
// mode stops the game's own loop and steps the same frames along the same path back to back (the
// way Tidewater's core/Bench.js does: 1/60 s of game time each, at most two frames in flight), so
// the interval is the cost of a frame, not the display's. It is a cost, not a frame rate a player sees.
//
// --slot=measure (the default) takes the machine alone (the harness's measurement lock: it waits
// for running plays to end and holds new ones back); the record says how loaded the machine was.
// A number taken any other way is not a measurement and the record says so.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import os from 'node:os';
import { launch } from '../lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = opt('out');
if (!out) { console.error('usage: bay-frames.mjs --out=<file.json> [--url=…] [--flags=…] [--seconds=72] [--slot=measure|play]'); process.exit(2); }
if (existsSync(resolve(out))) { console.error(`bay-frames: ${out} exists: a record is never written over`); process.exit(3); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
const seconds = Number(opt('seconds', '72'));
const slot = opt('slot', 'measure');
const uncapped = argv.includes('--uncapped');
const url = `${base}/?noAudio&noCamera&noSave${opt('flags') ? '&' + opt('flags') : ''}`;
mkdirSync(dirname(resolve(out)), { recursive: true });

/** the path: [ seconds along it, eye, what it looks at ] (the original island's coordinates; the Moanara cove's home water is the same water) */
export const PATH = [
  [0, [30, 3.2, 24], [70, 0, 200]],
  [7, [60, 2.4, 110], [122, 6, 214]],
  [14, [128, 1.6, 168], [122, 8, 214]],
  [20, [104, -3.5, 222], [121, -4, 214]],
  [26, [110, -6, 168], [90, -8, 168]],
  [31, [100, -8.6, 170], [80, -9, 166]],
  [36, [60, -8, 150], [10, -12, 126]],
  [42, [4.5, -11, 116], [4.5, -16, 146]],
  [48, [4.5, -16, 136], [4.5, -17, 156]],
  [53, [3.5, -17.2, 142], [6, -14, 148]],
  [58, [40, -8, 150], [100, -8.5, 130]],
  [63, [108, -4.6, 137], [101, -8.4, 129]],
  [68, [120, 2.2, 240], [223, 36, 138]],
  [72, [140, 3, 520], [223, 36, 138]],
];

const pressure = () => ({ load: os.loadavg().map((v) => +v.toFixed(2)), freeMemMB: Math.round(os.freemem() / 1048576), swap: (() => { try { return execSync('sysctl -n vm.swapusage', { encoding: 'utf8' }).trim(); } catch { return null; } })() });
const before = pressure();
const { browser, context, others } = await launch({ slot, label: `bay-frames ${out.split('/').pop()}` });
let code = 0;
const rec = { url, seconds, slot, mode: uncapped ? 'uncapped: frames stepped back to back, 1/60 s of game time each' : 'as played: the game\'s own loop at the display\'s rate', where: os.hostname(), before, started: new Date().toISOString() };
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1500);
  rec.others = typeof others === 'function' ? others() : null;
  const r = await page.evaluate(async ([path, total, uncapped]) => {
    const a = window.__app;
    a.setFreeCam(true);
    const lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    const at = (t) => {
      let i = 0;
      while (i < path.length - 2 && t > path[i + 1][0]) i++;
      const A = path[i], B = path[i + 1];
      let k = Math.min(1, Math.max(0, (t - A[0]) / (B[0] - A[0])));
      k = k * k * (3 - 2 * k);
      return { eye: lerp(A[1], B[1], k), look: lerp(A[2], B[2], k) };
    };
    const dts = [], marks = [];
    const WARM = 5;
    const pose = (t) => {
      const p = at(Math.max(0, t));
      const dx = p.look[0] - p.eye[0], dy = p.look[1] - p.eye[1], dz = p.look[2] - p.eye[2];
      a.fly.setPose(a.camera.position.clone().set(p.eye[0], p.eye[1], p.eye[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    };
    if (uncapped) {
      const ctx = a.engine.canvas.getContext('webgpu');
      const device = ctx && ctx.getConfiguration ? ctx.getConfiguration().device : null;
      if (!device) throw new Error('no device from the canvas context: --uncapped needs GPUCanvasContext.getConfiguration()');
      a.engine.stop();
      const DT = 1 / 60;
      let pending = null, last = null;
      for (let i = 0, n = Math.round((total + WARM) / DT); i < n; i++) {
        const t = i * DT - WARM;
        pose(t);
        a.frame(DT);
        const done = device.queue.onSubmittedWorkDone();
        if (pending) await pending;
        pending = done;
        const now = performance.now();
        if (last !== null && t > 0) { dts.push(now - last); marks.push(t); }
        last = now;
      }
      await pending;
      return { dts, marks, hour: a.settings.timeOfDay, size: [a.engine.canvas.width, a.engine.canvas.height], renderScale: a.settings.renderScale };
    }
    return await new Promise((done) => {
      let t0 = null, last = null;
      const step = (now) => {
        if (t0 === null) t0 = now;
        const t = (now - t0) / 1000;
        pose(t - WARM);
        if (last !== null && t > WARM) { dts.push(now - last); marks.push(t - WARM); }
        last = now;
        if (t < total + WARM) requestAnimationFrame(step);
        else done({ dts, marks, hour: a.settings.timeOfDay, size: [a.engine.canvas.width, a.engine.canvas.height], renderScale: a.settings.renderScale });
      };
      requestAnimationFrame(step);
    });
  }, [PATH, seconds, uncapped]);
  const d = r.dts.slice().sort((x, y) => x - y);
  const q = (p) => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2);
  const mean = d.reduce((s, v) => s + v, 0) / d.length;
  // by stretch of the path: above water going out, under water (the route), out to sea
  const part = (lo, hi) => { const v = r.dts.filter((_, i) => r.marks[i] >= lo && r.marks[i] < hi).sort((x, y) => x - y); return v.length ? { frames: v.length, p50: +v[Math.floor(v.length * 0.5)].toFixed(2), p95: +v[Math.floor(v.length * 0.95)].toFixed(2), p99: +v[Math.floor(v.length * 0.99)].toFixed(2), max: +v[v.length - 1].toFixed(2) } : null; };
  Object.assign(rec, {
    frames: d.length, fps: +(1000 / mean).toFixed(1), meanMs: +mean.toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), maxMs: +d[d.length - 1].toFixed(2),
    over20ms: d.filter((v) => v > 20).length, over33ms: d.filter((v) => v > 33.4).length,
    slow: r.dts.map((v, i) => [+r.marks[i].toFixed(2), +v.toFixed(1)]).filter((x) => x[1] > 20).slice(0, 60),
    stretches: { 'above water, the bay to the east head (0 to 14 s)': part(0, 14), 'under water, the route (20 to 63 s)': part(20, 63), 'out to sea, looking home (63 to 72 s)': part(63, 72) },
    hour: r.hour, canvas: r.size, renderScale: r.renderScale, errors, after: pressure(), ended: new Date().toISOString(),
    measurement: slot === 'measure' ? 'the machine alone (the harness\'s measurement lock), nothing recorded' : 'NOT a measurement: a play slot was shared',
  });
  console.log(`[bay-frames] ${base}: ${rec.frames} frames · ${rec.fps} fps · p50 ${rec.p50} ms · p95 ${rec.p95} · p99 ${rec.p99} · max ${rec.maxMs} · over 20 ms: ${rec.over20ms}`);
} catch (e) {
  rec.error = String(e && e.stack ? e.stack : e).slice(0, 600);
  console.error('[bay-frames] failed:', rec.error);
  code = 6;
} finally {
  writeFileSync(resolve(out), JSON.stringify(rec, null, 1));
  await browser.close().catch(() => {});
}
process.exit(code);
