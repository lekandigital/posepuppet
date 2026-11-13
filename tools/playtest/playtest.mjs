#!/usr/bin/env node
// BodyArcade playtest harness: drive a game with body motion that is not a live webcam, watch it
// through rendered frames, and measure what matters.
//
//   node tools/playtest/playtest.mjs <game> [--choreo=<name>] [--landmarks=<tape.json>] [--signals=<tape.json>]
//        [--out=<dir>] [--capture] [--flags=<url query>] [--no-ppc] [--tail=2] [--viewport=1280x720]
//
// <game> is a file in tools/playtest/games/. Motion comes from (first match):
//   --signals    a BodySignal tape (JSON array or {signals}) — played as-is
//   --landmarks  a landmark tape from lib/extract.mjs (real MediaPipe on a clip) → PPC → body-input
//   --choreo     a synthetic performer routine from lib/choreo.mjs (default: the game's own)
// Outputs (default .local/playtest/<game>-<choreo>-<stamp>/): run.json, report.md, frames/,
// video.mp4, contact.jpg, highlight-N.mp4.

import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { hostname, loadavg, cpus } from 'node:os';
import { bundle, loadOffline, PT, REPO } from './lib/bundle.mjs';
import { synthesize } from './lib/synth.mjs';
import { CHOREOS, SMOKE } from './lib/choreo.mjs';
import { launch, injectAgent, screencast, environment } from './lib/browser.mjs';
import { analyze } from './lib/analyze.mjs';
import { makeVideo, contactSheet, cutClip, markdown } from './lib/report.mjs';
import { resheet } from './lib/resheet.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const gameId = argv.find((a) => !a.startsWith('--'));
if (!gameId) { console.error('usage: playtest.mjs <game> [--choreo=name] [--capture]'); process.exit(2); }

const adapter = (await import(resolve(PT, 'games', `${gameId}.mjs`))).default;
const choreoName = opt('choreo', adapter.defaultChoreo);
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('out', resolve(REPO, '.local', 'playtest', `${gameId}-${opt('signals') ? 'signals' : opt('landmarks') ? basename(opt('landmarks'), '.json') : choreoName}-${stamp}`)));
mkdirSync(outDir, { recursive: true });
const capture = flag('capture');
const ppc = !flag('no-ppc');
const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);

// ---------------------------------------------------------------- motion → signals
let tape, signals, motion;
if (opt('signals')) {
  const j = JSON.parse(readFileSync(opt('signals'), 'utf8'));
  signals = Array.isArray(j) ? j : j.signals;
  const dur = (signals.at(-1).ts - signals[0].ts) / 1000;
  tape = { name: basename(opt('signals')), segments: j.segments ?? [{ index: 0, label: 'tape', start: 0, end: dur }], duration: dur };
  motion = { source: `signal tape ${opt('signals')}`, name: tape.name };
} else {
  const { landmarksToSignals } = await loadOffline();
  if (opt('landmarks')) {
    const j = JSON.parse(readFileSync(opt('landmarks'), 'utf8'));
    const t0 = j.frames[0].tsMs;
    const frames = j.frames.map((f) => ({ ...f, tsMs: f.tsMs - t0 }));
    const dur = frames.at(-1).tsMs / 1000;
    tape = { name: j.name ?? basename(opt('landmarks')), segments: j.segments ?? [{ index: 0, label: j.name ?? 'clip', start: 0, end: dur }], duration: dur };
    signals = landmarksToSignals(frames, { mirror: true, ppc }).signals;
    motion = { source: `landmarks extracted from ${j.source ?? opt('landmarks')} (${j.model ?? '?'} model)`, name: tape.name };
  } else {
    const ch = choreoName === 'smoke' ? SMOKE : CHOREOS[choreoName];
    if (!ch) throw new Error(`unknown choreography ${choreoName}; have ${Object.keys(CHOREOS).join(', ')}`);
    tape = synthesize(ch);
    signals = landmarksToSignals(tape.frames, { mirror: false, ppc }).signals;
    motion = { source: `synthetic performer, routine "${ch.name}"`, name: ch.name };
  }
}
motion.duration = tape.duration;
motion.signals = signals.length;
motion.ppc = ppc;
writeFileSync(resolve(outDir, 'signals.json'), JSON.stringify({ segments: tape.segments, signals }));

// ---------------------------------------------------------------- play
const agentPath = await bundle('inject');
const { browser, context } = await launch({ viewport: { width: vw, height: vh } });
const errors = [];
const capFrames = [];
let stopCast = null;
const run = { game: { id: adapter.id, label: adapter.label }, motion, started: new Date().toISOString(), capture, outDir, loadStart: loadavg().map((x) => +x.toFixed(1)), cores: cpus().length };
try {
  await injectAgent(context, agentPath);
  // never send analytics from playtests (the live site has PostHog); blocked requests are counted
  let blocked = 0;
  for (const re of adapter.block ?? []) await context.route(re, (r) => { blocked++; return r.abort(); });
  run.blockedRequests = () => blocked;
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });
  const url = adapter.url(adapter.base(), opt('flags', ''));
  console.log(`[playtest] ${adapter.label} · ${url} · ${motion.source} (${motion.duration.toFixed(1)} s)`);
  const tLoad = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs ?? 180000, polling: 500 });
  run.loadSeconds = (Date.now() - tLoad) / 1000;
  console.log(`[playtest] ready after ${run.loadSeconds.toFixed(1)} s`);
  if (adapter.begin) await adapter.begin(page, { opt });
  run.env = { ...(await environment(page)), machine: `${hostname()} (${process.platform}/${process.arch})`, software: !!process.env.PLAYTEST_SOFTWARE };
  console.log(`[playtest] renderer: webgl ${run.env.webgl} · webgpu ${JSON.stringify(run.env.webgpu)}`);

  await page.evaluate((s) => window.__PLAYTEST.load(s), signals);
  const timing = await page.evaluate(() => ({ origin: performance.timeOrigin }));
  const t0 = await page.evaluate((src) => window.__PLAYTEST.start(src), adapter.sampler);
  const t0Epoch = timing.origin + t0;
  if (capture) {
    mkdirSync(resolve(outDir, 'frames'), { recursive: true });
    let n = 0;
    stopCast = await screencast(context, page, (buf, tsSec) => {
      const file = resolve(outDir, 'frames', `${String(n++).padStart(5, '0')}.jpg`);
      writeFileSync(file, buf);
      capFrames.push({ file, t: tsSec * 1000 - t0Epoch });
    }, { maxWidth: vw, maxHeight: vh });
  }
  const tail = Number(opt('tail', '2')) * 1000;
  let last = 0;
  for (;;) {
    const p = await page.evaluate(() => window.__PLAYTEST.progress());
    if (p.t - last > 10000) { last = p.t; console.log(`[playtest] ${(p.t / 1000).toFixed(0)} s · ${p.idx}/${p.n} signals · ${p.frames} frames`); }
    if (!p.playing && p.t > tape.duration * 1000 + tail) break;
    await page.waitForTimeout(250);
  }
  if (stopCast) await stopCast();
  const dump = await page.evaluate(() => window.__PLAYTEST.dump());
  errors.push(...dump.errors);
  writeFileSync(resolve(outDir, 'samples.json'), JSON.stringify(dump));
  run.analysis = analyze({ tape, signals, dump, adapter, latencyFloorMs: Number(opt('detector-ms', '0')) });
} finally {
  await browser.close().catch(() => {});
}

// ---------------------------------------------------------------- outputs
run.errors = errors;
if (capFrames.length) {
  capFrames.sort((a, b) => a.t - b.t);
  const kept = capFrames.filter((f) => f.t >= -500);
  makeVideo(outDir, kept);
  run.videoStartMs = kept[0]?.t ?? 0;
  const items = tape.segments.map((s) => ({ t: (s.start + 0.8 * (s.end - s.start)) * 1000, label: s.label }));
  await contactSheet(outDir, kept, items);
  run.analysis.highlights.forEach((h, i) => { h.clip = basename(cutClip(outDir, `highlight-${i + 1}`, h.fromS, h.toS, kept[0].t) ?? ''); });
  run.capturedFrames = kept.length;
  if (!flag('keep-frames')) { rmSync(resolve(outDir, 'frames'), { recursive: true, force: true }); rmSync(resolve(outDir, 'frames.txt'), { force: true }); }
}
if (typeof run.blockedRequests === 'function') run.blockedRequests = run.blockedRequests();
run.loadEnd = loadavg().map((x) => +x.toFixed(1));
if (run.loadStart[0] > run.cores) console.log(`[playtest] WARNING: machine load ${run.loadStart[0]} on ${run.cores} cores — frame times are not product numbers`);
writeFileSync(resolve(outDir, 'run.json'), JSON.stringify(run, null, 1));
writeFileSync(resolve(outDir, 'report.md'), markdown(run));
// real-footage tapes have one segment: rebuild the sheet at even intervals from the video, captioned with game state
if (capFrames.length && tape.segments.length < 4) await resheet(outDir).catch((e) => console.log('[playtest] resheet failed', String(e)));
const a = run.analysis;
console.log(`[playtest] ${a.checks.filter((c) => c.ok).length}/${a.checks.length} checks · ${a.frame?.fps} fps (p95 ${a.frame?.p95ms} ms) · report ${resolve(outDir, 'report.md')}`);
