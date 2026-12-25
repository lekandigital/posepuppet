#!/usr/bin/env node
// bay-cost.mjs — what each part of 08's bay costs a frame, measured in one page (Tidewater 08).
//
//   node tools/playtest/policies/bay-cost.mjs --out=<file.json> [--url=http://127.0.0.1:5208] [--flags=<url query>]
//        [--frames=150] [--rounds=4] [--slot=measure|play]
//        [--views=sites]   the views laid from the page's own map (the wreck, the kelp wall, the temple, the bridge, the
//                          garden, the meadow: either world), instead of the table below (the original island's)
//        [--parts=kelpWall,wreck,…]   the scenery categories to switch (default: 08's six); with it, only those are switched
//        [--sites=wreck,kelp,temple]  which places --views=sites looks at (it then steps 60 frames, two rounds, at the most:
//                                     a play slot on a shared machine is not held for a quarter of an hour)
//
// Two builds measured one after the other on a busy machine differ by more than 08 does (the
// machine's load moves between them). So this measures inside ONE page: the game's own loop is
// stopped, the free camera is put at a fixed view, and frames are stepped back to back with one in
// flight (the next is begun when the last one's work is done on the card), first with everything
// on, then with one part of 08 switched off, then on again, and so on round every part, several
// rounds. A part's cost is the median, over the rounds, of (frame time with everything) minus (frame
// time with that part off), taken from neighbouring measurements. It is a cost, not a frame rate.
//
// The parts: each of 08's scenery categories (the game's own Play-tab switch), and the bay layer's
// drawn things (the lamp, lanterns and buoys: one group). What cannot be switched off in a page
// (the layer's own arithmetic each frame) is in "everything" and in "all of 08's scenery off" alike.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import os from 'node:os';
import { launch } from '../lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = opt('out');
if (!out) { console.error('usage: bay-cost.mjs --out=<file.json> [--url=…] [--flags=…] [--frames=150] [--rounds=4] [--slot=measure|play]'); process.exit(2); }
if (existsSync(resolve(out))) { console.error(`bay-cost: ${out} exists: a record is never written over`); process.exit(3); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
const frames = Number(opt('frames', '150')), rounds = Number(opt('rounds', '4')), slot = opt('slot', 'measure');
const url = `${base}/?noAudio&noCamera&noSave${opt('flags') ? '&' + opt('flags') : ''}`;
mkdirSync(dirname(resolve(out)), { recursive: true });

/** the views: [ name, eye, what it looks at ] (the original island's coordinates) */
const VIEWS = [
  ['above water, the bay from the float', [30, 3.2, 24], [70, 0, 200]],
  ['above water, beside the stack looking home', [120, 2.2, 240], [223, 36, 138]],
  ['under water, at the bridge', [104, -8.6, 170], [84, -9, 166]],
  ['under water, the colonnade and the roof stone', [4.5, -15, 132], [4.5, -17, 156]],
  ['under water, the wreck garden', [110, -6, 138], [101, -8.4, 129]],
  ['out to sea, looking home', [140, 3, 520], [223, 36, 138]],
];
const PARTS = opt('parts') ? opt('parts').split(',') : ['seaStack', 'drownedBridge', 'fallenRoof', 'wreckGarden', 'shoal', 'headlandFlowers'];

const { browser, context, others } = await launch({ slot, label: `bay-cost ${out.split('/').pop()}` });
const rec = { url, frames, rounds, slot, where: os.hostname(), load: os.loadavg().map((v) => +v.toFixed(2)), started: new Date().toISOString() };
let code = 0;
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(4000);
  rec.others = typeof others === 'function' ? others() : null;
  // (--views=sites: where the places are in THIS world, each seen from 13 m off on the dock's side, 2.5 m over its own depth)
  let views = VIEWS;
  if (opt('views') === 'sites') {
    views = await page.evaluate((sites) => {
      const a = window.__app, A = window.__ARCADE, M = A && A.state ? A.state(['bayMap']).bayMap : null;
      if (!M) return [];
      const P = Object.fromEntries(M.places.map((p) => [p.id, p])), dock = P.pier || { x: 64.5, z: 36.5 };
      const out = [];
      for (const id of sites) {
        const p = P[id]; if (!p || p.x === null) continue;
        const l = Math.hypot(dock.x - p.x, dock.z - p.z) || 1, ex = p.x + (dock.x - p.x) / l * 13, ez = p.z + (dock.z - p.z) / l * 13;
        out.push([`under water, ${p.name.toLowerCase()} from 13 m`, [ex, Math.max(p.y + 2.5, a.terrainData.heightAt(ex, ez) + 1.5), ez], [p.x, p.y, p.z]]);
      }
      return out;
    }, (opt('sites') || 'wreck,kelp,temple').split(','));
    rec.viewsFrom = 'the page\'s own map';
  }
  const r = await page.evaluate(async ([views, parts, frames, rounds, only]) => {
    const a = window.__app, A = a.additions;
    const ctx = a.engine.canvas.getContext('webgpu');
    const device = ctx && ctx.getConfiguration ? ctx.getConfiguration().device : null;
    if (!device) throw new Error('no device from the canvas context');
    const have = parts.filter((id) => A && A.categories && A.categories.has(id));
    const bayGroup = a.scene.children.find((c) => c.name === 'bay') || null;
    a.setFreeCam(true);
    a.engine.stop();
    const DT = 1 / 60;
    const step = async (n) => { const dts = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); a.frame(DT); await device.queue.onSubmittedWorkDone(); dts.push(performance.now() - t0); } return dts; };
    const med = (v) => { const s = v.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const set = (cfg) => {
      for (const id of have) A.setCategory(id, !(cfg === 'no08scenery' || cfg === id));
      if (bayGroup) bayGroup.visible = cfg !== 'lights';
    };
    const cfgs = only ? ['all', ...have] : ['all', ...have, ...(bayGroup ? ['lights'] : []), 'no08scenery'];
    const outV = [];
    for (const [name, eye, look] of views) {
      const dx = look[0] - eye[0], dy = look[1] - eye[1], dz = look[2] - eye[2];
      a.fly.setPose(a.camera.position.clone().set(eye[0], eye[1], eye[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
      set('all'); await step(90);
      const samples = Object.fromEntries(cfgs.map((c) => [c, []]));
      const diffs = Object.fromEntries(cfgs.filter((c) => c !== 'all').map((c) => [c, []]));
      for (let k = 0; k < rounds; k++) {
        for (const c of cfgs.filter((x) => x !== 'all')) {
          set('all'); await step(24); const all0 = med(await step(frames));
          set(c); await step(24); const off = med(await step(frames));
          set('all'); await step(24); const all1 = med(await step(frames));
          samples.all.push(all0, all1); samples[c].push(off);
          diffs[c].push((all0 + all1) / 2 - off);
        }
      }
      set('all');
      outV.push({ view: name, everythingMs: +med(samples.all).toFixed(2), spreadOfEverythingMs: [+Math.min(...samples.all).toFixed(2), +Math.max(...samples.all).toFixed(2)], costMs: Object.fromEntries(Object.entries(diffs).map(([c, v]) => [c, { median: +med(v).toFixed(2), each: v.map((x) => +x.toFixed(2)) }])) });
    }
    return { views: outV, parts: have, lights: !!bayGroup, canvas: [a.engine.canvas.width, a.engine.canvas.height], hour: a.settings.timeOfDay };
  }, [views, PARTS, opt('views') === 'sites' ? Math.min(frames, 60) : frames, opt('views') === 'sites' ? Math.min(rounds, 2) : rounds, !!opt('parts')]);
  Object.assign(rec, r, { errors, loadAfter: os.loadavg().map((v) => +v.toFixed(2)), ended: new Date().toISOString(), measurement: slot === 'measure' ? 'the machine alone (the harness\'s measurement lock)' : 'NOT alone: a play slot was shared' });
  for (const v of r.views) console.log(`[bay-cost] ${v.view}: everything ${v.everythingMs} ms (${v.spreadOfEverythingMs.join(' to ')}) · ` + Object.entries(v.costMs).map(([c, x]) => `${c} ${x.median >= 0 ? '+' : ''}${x.median}`).join(' · '));
} catch (e) {
  rec.error = String(e && e.stack ? e.stack : e).slice(0, 600);
  console.error('[bay-cost] failed:', rec.error);
  code = 6;
} finally {
  writeFileSync(resolve(out), JSON.stringify(rec, null, 1));
  await browser.close().catch(() => {});
}
process.exit(code);
