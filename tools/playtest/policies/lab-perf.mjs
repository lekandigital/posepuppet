#!/usr/bin/env node
// lab-perf — start time, frame pacing, input latency and memory of the default game, measured with the machine alone
// and nothing captured (09 Playtest Lab, 2026-12-25; G053, H09).
//
//   node tools/playtest/policies/lab-perf.mjs <new folder> <url> [--dpr=2] [--viewport=1440x900] [--flags=<query>] [--trial]
//
// What is measured, in one visit of a fresh browser profile (each figure is in `<folder>/result.json`):
//   cold       the first load: seconds from asking for the page to the game being ready, and to the interface being up
//   warm       the same address loaded again in the same profile (the browser's caches warm)
//   today      Astra's Today over the held bay, 8 s: the glass drawn over water that is still moving
//   play       on the water, 16 s, a real Space every second and a half: frame pacing with the play display up, and
//              INPUT LATENCY: from the key reaching the page to the frame in which the swim simulation had counted it
//   menus      Pause, Settings, each of its four pages, Back, Resume: the frames through every change
//   remount    Astra's surface taken down and put up three times (07's own `remount`): seconds each, frames through it,
//              and the heap before and after
//   baseline   the same build with ?uiOff (no interface drawn), 16 s on the water with the same keys: what the bay
//              costs by itself, to set the interface's cost beside
// For each span of frames: frames a second, the 50th, 95th and 99th percentile and the longest frame (ms), and how
// many frames were MISSED (longer than one and a half display intervals), over 33.4 ms and over 50 ms. The page's
// JavaScript heap is read at the end of each span.
// --dpr is the density of the picture: 2 is a Retina screen (four times the pixels of 1). Give each density its own
// run folder. --flags=world=legacy measures the other world.
//
// IT IS A MEASUREMENT ONLY ON THE MAC, ALONE: it takes the measurement lock (it waits until no other game run is
// going and holds new ones back). On any other machine, or with --trial (a play slot instead of the lock: to try the
// tool), the figures are recorded and the result is `inconclusive`: never a measurement, never quoted.
// It judges nothing against a limit: what is fast enough is 10 First Light's and Lekan's to say. Its `ok` means only
// "measured as described, on a quiet machine".
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { cpus, freemem, hostname, loadavg, totalmem } from 'node:os';
import { launch } from '../lib/browser.mjs';
import { worldSrc, worldOf, worldLine } from '../lib/world.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [dir, url] = pos;
if (!dir || !url) { console.error('usage: lab-perf.mjs <new folder> <url> [--dpr=2] [--viewport=1440x900] [--flags=<query>] [--trial]'); process.exit(2); }
if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) { console.error(`lab-perf: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(dir, { recursive: true });
const TRIAL = process.argv.includes('--trial'), DPR = Number(opt('dpr', '2')), FLAGS = opt('flags', '');
const [VW, VH] = opt('viewport', '1440x900').split('x').map(Number);
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const machine = () => ({ load: loadavg().map((x) => +x.toFixed(1)), cores: cpus().length, freeMemGiB: +(freemem() / 2 ** 30).toFixed(1), memGiB: +(totalmem() / 2 ** 30).toFixed(0), swap: process.platform === 'darwin' ? String(spawnSync('sysctl', ['-n', 'vm.swapusage']).stdout || '').trim() : null });
const result = { lab: 'lab-perf', url, flags: FLAGS || null, at: new Date().toISOString(), where, dpr: DPR, viewport: [VW, VH], trial: TRIAL, machineAtStart: machine(), spans: {}, starts: {}, notes: [] };
let browser = null;
const done = async (extra) => {
  Object.assign(result, extra, { machineAtEnd: machine() });
  writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[lab-perf] ${result.verdict ?? `${result.class}: ${result.outcome}`}`);
  if (browser) await browser.close().catch(() => {}); // (the lock is given back when the browser closes)
  process.exit(result.ok === true ? 0 : result.class === 'harness' ? 6 : 4);
};
const q = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
/** what a list of frame times says */
function pacing(t) {
  const d = []; for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
  if (d.length < 5) return { frames: d.length };
  const s = [...d].sort((a, b) => a - b), med = q(s, 0.5), r = (x) => +x.toFixed(1);
  return { frames: d.length, seconds: r((t.at(-1) - t[0]) / 1000), fps: r((d.length * 1000) / (t.at(-1) - t[0])), p50ms: r(med), p95ms: r(q(s, 0.95)), p99ms: r(q(s, 0.99)), maxMs: r(s.at(-1)), missed: d.filter((x) => x > 1.5 * med).length, over33: d.filter((x) => x > 33.4).length, over50: d.filter((x) => x > 50).length };
}

try {
  const L = await launch({ viewport: { width: VW, height: VH }, slot: TRIAL ? 'play' : 'measure', label: `lab-perf at ${DPR} device pixels${TRIAL ? ' (a trial of the tool)' : ''}` });
  browser = L.browser;
  result.othersAtStart = L.others().map((o) => `${o.kind}:${o.pid}`);
  const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  await context.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); };
    // every frame's time, from the page's first frame on
    window.__LAB_FR = []; const f = (t) => { window.__LAB_FR.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  const errors = [], worldReq = [];
  const open = async (query) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    page.on('response', (res) => { const u = res.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0]; if (/^\/world\//.test(u)) worldReq.push(u); });
    const address = `${url.replace(/\/$/, '')}/?${['noAudio', 'noCamera', 'noSave', query, FLAGS].filter(Boolean).join('&')}`;
    const t0 = Date.now();
    await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 100 });
    const ready = (Date.now() - t0) / 1000;
    return { page, address, ready, t0 };
  };
  const frames = (page) => page.evaluate(() => window.__LAB_FR.length);
  const span = async (page, name, from) => { const t = await page.evaluate((a) => window.__LAB_FR.slice(a), from); const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null)); result.spans[name] = { ...pacing(t), heapMB: heap }; console.log(`  ${name}: ${JSON.stringify(result.spans[name])}`); };
  const F = (page) => page.frameLocator('.ba-astra iframe');
  const up = '!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown';
  /** real Spaces at a steady beat, and for each: ms from the key reaching the page to the frame that had counted it */
  const kicks = async (page, n, everyMs) => {
    await page.evaluate(() => {
      const K = (window.__LAB_KEYS2 = { down: null, lat: [] });
      const seen = (e) => { if (e.code === 'Space' && e.isTrusted && !e.repeat && K.down === null) { K.down = performance.now(); K.k0 = window.__TIDEWATER_DOLPHIN.state().kickCount; } };
      window.addEventListener('keydown', seen, true);
      const fr = document.querySelector('.ba-astra iframe'); if (fr && fr.contentWindow) fr.contentWindow.addEventListener('keydown', seen, true);
      const loop = () => { if (K.down !== null && window.__TIDEWATER_DOLPHIN.state().kickCount > K.k0) { K.lat.push(+(performance.now() - K.down).toFixed(1)); K.down = null; } if (!K.stop) requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    });
    for (let i = 0; i < n; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(everyMs); }
    return page.evaluate(() => { window.__LAB_KEYS2.stop = true; return [...window.__LAB_KEYS2.lat]; });
  };
  const latency = (lat, n) => { const s = [...lat].sort((a, b) => a - b); return { presses: n, counted: lat.length, medianMs: q(s, 0.5), maxMs: s.at(-1) ?? null, all: lat }; };

  // ---- cold and warm starts
  let o = await open('today=1');
  const shown = await o.page.waitForFunction(up, null, { timeout: 60000 }).then(() => (Date.now() - o.t0) / 1000).catch(() => null);
  result.route = o.address.replace(/^https?:\/\/[^/]+/, '');
  result.world = worldOf(await o.page.evaluate((src) => new Function(`return (${src})`)()(), worldSrc).catch(() => null), worldReq);
  result.starts.cold = { readyS: +o.ready.toFixed(1), interfaceUpS: shown === null ? null : +shown.toFixed(1), heapMB: await o.page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null)) };
  if (shown === null) await done({ class: 'unavailable', outcome: 'the default interface (Astra\'s frame) did not come up: there is nothing of it to measure in this build' });
  await o.page.close();
  o = await open('today=1');
  const shown2 = await o.page.waitForFunction(up, null, { timeout: 60000 }).then(() => (Date.now() - o.t0) / 1000).catch(() => null);
  result.starts.warm = { readyS: +o.ready.toFixed(1), interfaceUpS: shown2 === null ? null : +shown2.toFixed(1), heapMB: await o.page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null)) };
  console.log(`  starts: ${JSON.stringify(result.starts)} · ${worldLine(result.world)}`);
  const page = o.page;
  await page.waitForTimeout(3000);

  // ---- Today over the held bay
  let a = await frames(page); await page.waitForTimeout(8000); await span(page, 'today', a);
  // ---- on the water, the play display up
  await F(page).locator('section.daily .row.launch button', { hasText: /^(Swim|Row|Fly)$/ }).first().click({ timeout: 8000 });
  await page.waitForFunction(() => { const s = window.__ARCADE.state(); return s.ui && s.ui.astra && s.ui.astra.page === 'Play'; }, null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  a = await frames(page);
  const lat = await kicks(page, 10, 1500);
  await span(page, 'play', a);
  result.inputLatency = { play: latency(lat, 10), what: 'ms from a real Space reaching the page to the frame in which the swim simulation had counted the kick (it cannot be finer than one frame)' };
  // ---- menu changes
  a = await frames(page);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(1200);
  for (const t of ['Bay', 'Sound', 'Data', 'Look']) { await F(page).getByRole('button', { name: t, exact: true }).first().click({ timeout: 8000 }).catch(() => result.notes.push(`the ${t} page of Settings was not found by its name`)); await page.waitForTimeout(900); }
  await F(page).getByRole('button', { name: 'Back', exact: true }).first().click({ timeout: 8000 }); await page.waitForTimeout(900);
  await F(page).locator('section.pause button').filter({ hasText: /^\s*Resume\s*$/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(1500);
  await span(page, 'menus', a);
  // ---- Astra's surface taken down and put up, three times
  a = await frames(page);
  const heap0 = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null)), each = [];
  for (let i = 0; i < 3; i++) { const ms = await page.evaluate(async () => { const t = performance.now(); await window.__GLASS.astra.remount(); return performance.now() - t; }).catch((e) => { result.notes.push(`remount ${i + 1}: ${String(e.message || e).slice(0, 120)}`); return null; }); each.push(ms === null ? null : +ms.toFixed(0)); await page.waitForTimeout(1500); }
  await span(page, 'remount', a);
  result.remounts = { eachMs: each, heapBeforeMB: heap0, heapAfterMB: result.spans.remount.heapMB, state: await page.evaluate(() => { const s = window.__ARCADE.state().ui.astra; return { page: s.page, remounts: s.remounts, errors: s.errors }; }) };
  await page.close();
  // ---- the bay by itself: no interface drawn
  o = await open('uiOff&today=0');
  await o.page.waitForTimeout(6000);
  a = await frames(o.page);
  const lat0 = await kicks(o.page, 10, 1500);
  await span(o.page, 'baseline', a);
  result.inputLatency.baseline = latency(lat0, 10);
  result.baselineRoute = o.address.replace(/^https?:\/\/[^/]+/, '');
  await o.page.close();

  result.errors = errors.slice(0, 8);
  const m = result.machineAtStart, busy = m.load[0] > Math.max(4, m.cores * 0.5), others = result.othersAtStart.length > 0;
  const quiet = where === 'mac' && !TRIAL && !busy && !others;
  const line = `at ${DPR} device pixels (${VW}×${VH}), ${result.world.id ?? 'world not told'}: cold ${result.starts.cold.readyS} s, warm ${result.starts.warm.readyS} s; play ${result.spans.play.fps} fps, p95 ${result.spans.play.p95ms} ms, p99 ${result.spans.play.p99ms} ms, ${result.spans.play.missed} missed of ${result.spans.play.frames}; the bay alone ${result.spans.baseline.fps} fps, p95 ${result.spans.baseline.p95ms} ms; a key counted in ${result.inputLatency.play.medianMs} ms at the median; heap ${result.spans.play.heapMB} MB`;
  if (quiet) await done({ ok: true, verdict: `MEASURED ${line}` });
  else await done({ class: 'inconclusive', outcome: `NOT a measurement (${[where !== 'mac' ? `this is ${where}, not the Mac` : '', TRIAL ? 'a trial of the tool, without the measurement lock' : '', busy ? `the machine was busy: load ${m.load[0]} on ${m.cores} cores` : '', others ? `other game runs were going: ${result.othersAtStart.join(', ')}` : ''].filter(Boolean).join('; ')}): recorded only: ${line}` });
} catch (e) {
  const msg = String(e && e.stack ? e.stack : e).slice(0, 700);
  console.error(`lab-perf: ${msg}`);
  if (!existsSync(resolve(dir, 'result.json'))) { const refused = /refused|limit is/.test(msg); result.machineAtEnd = machine(); Object.assign(result, refused ? { class: 'environment', outcome: `not measured: ${msg.split('\n')[0]}` } : { class: 'harness', outcome: `the tool broke: ${msg.split('\n')[0]}`, stopped: msg }); writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' }); }
  if (browser) await browser.close().catch(() => {});
  process.exit(/refused|limit is/.test(msg) ? 3 : 6);
} finally { if (browser) await browser.close().catch(() => {}); }
