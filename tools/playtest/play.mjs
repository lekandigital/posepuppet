#!/usr/bin/env node
// BodyArcade closed-loop play: a player policy watches the game and moves a synthetic body to
// reach goals, through the real body-input chain. Where playtest.mjs REPLAYS a fixed routine, this
// PLAYS: it can try to reach a place, hold a course, or recover from a mistake, which is what a
// feature with a goal (a ring, a dock, a race line) needs to be tested.
//
//   node tools/playtest/play.mjs <game> --policy=<name> [--seconds=90] [--capture] [--out=<dir>]
//        [--flags=<url query>] [--date=YYYY-MM-DD] [--reaction=220] [--profile=<game profile>] [--no-ppc] [--viewport=1280x720]
//        [--inject]   hand landmark frames to the game's own body layer (Tidewater arcade: its standing start and
//                     its core configuration are then part of what is tested)
//        [--measure]  a performance measurement: waits until the machine is otherwise idle (no other game
//                     run, no transfer), cannot be combined with --capture
//
// Every run takes one of the machine's two play slots (COORDINATION/locks) and waits when both are
// held. --capture records the page at 30 frames a second, is refused when the disk is under the
// capture limit, and always deletes its frames. A policy may declare `flags` (URL query for the game)
// and `state` (extra blocks of the game's state to sample); see games/tidewater.mjs.
//
// <game> is an adapter in games/, <name> a policy in policies/. The policy sees the game's own
// state `reaction` ms late (human reaction time) and returns what the body should do; the body is
// rate-limited (lib/performer.mjs). No keys are pressed and no test hook is called.
// Outputs: run.json, report.md, player.json (every step: wanted, body, signal), samples.json,
// video.mp4, contact.jpg, highlight-N.mp4.

import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { hostname, loadavg, cpus } from 'node:os';
import { bundle, PT, REPO } from './lib/bundle.mjs';
import { launch, injectAgent, environment } from './lib/browser.mjs';
import { captureAllowed, startCapture } from './lib/capture.mjs';
import { frameStats } from './lib/analyze.mjs';
import { makeVideo, contactSheet, cutClip } from './lib/report.mjs';
import { machineState, machineLine, pressure } from '../arcade/lib/machine.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const gameId = argv.find((a) => !a.startsWith('--'));
if (!gameId || !opt('policy')) { console.error('usage: play.mjs <game> --policy=<name> [--seconds=90] [--capture]'); process.exit(2); }

const adapter = (await import(resolve(PT, 'games', `${gameId}.mjs`))).default;
const pol = (await import(resolve(PT, 'policies', `${opt('policy')}.mjs`))).default;
const seconds = Number(opt('seconds', String(pol.seconds ?? 90)));
const reactionMs = Number(opt('reaction', '220'));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('out', resolve(REPO, '.local', 'playtest', `${gameId}-play-${pol.name}-${stamp}`)));
mkdirSync(outDir, { recursive: true });
const capture = flag('capture');
const measure = flag('measure');
const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);
const r = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const fail = (msg) => { console.error(`[play] ${msg}`); process.exit(3); };
if (capture && measure) fail('--measure and --capture cannot be combined: recording the page costs frames. Measure uncaptured; capture to look.');
if (capture) { try { captureAllowed(); } catch (e) { fail(e.message); } }
// the game's URL query: the policy's own flags, then --flags, then --date
const gameFlags = [typeof pol.flags === 'string' ? pol.flags : '', opt('flags', ''), opt('date') ? `date=${opt('date')}` : ''].filter(Boolean).join('&');
const sampler = adapter.samplerFor ? adapter.samplerFor(pol) : adapter.sampler;

const { browser, context, others } = await launch({ viewport: { width: vw, height: vh }, slot: measure ? 'measure' : 'play', label: `play ${gameId} ${pol.name}${capture ? ' (captured)' : ''}` }).catch((e) => fail(e.message));
const errors = [];
let cap = null;
const machineStart = machineState();
const othersSeen = new Map();
const noteOthers = () => { for (const o of others()) othersSeen.set(`${o.kind}:${o.pid}`, o); };
noteOthers();
const run = { game: { id: adapter.id, label: adapter.label }, policy: { name: pol.name, describe: pol.describe, goal: pol.goal ?? null }, reactionMs, started: new Date().toISOString(), capture, measurement: measure, flags: gameFlags, outDir, loadStart: loadavg().map((x) => +x.toFixed(1)), cores: cpus().length };
let dump, pdump;
try {
  await injectAgent(context, await bundle('inject'));
  await injectAgent(context, await bundle('player'));
  let blocked = 0;
  for (const re of adapter.block ?? []) await context.route(re, (rt) => { blocked++; return rt.abort(); });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  const url = adapter.url(adapter.base(), gameFlags);
  console.log(`[play] ${adapter.label} · ${url} · policy "${pol.name}" (${seconds} s max, reaction ${reactionMs} ms)`);
  const tLoad = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs ?? 180000, polling: 500 });
  run.loadSeconds = (Date.now() - tLoad) / 1000;
  if (adapter.begin) await adapter.begin(page, { opt });
  run.game.label = adapter.label;
  run.env = { ...(await environment(page)), machine: `${hostname()} (${process.platform}/${process.arch})` };

  const t0 = await page.evaluate((src) => window.__PLAYTEST.sampleOnly(src), sampler);
  await page.evaluate((o) => window.__PLAYER.start(o), { policySrc: pol.policy.toString(), samplerSrc: sampler, goal: pol.goal ?? null, reactionMs, ppc: !flag('no-ppc'), performer: pol.performer ?? {}, inject: flag('inject') });
  const origin = await page.evaluate(() => performance.timeOrigin);
  const t0Epoch = origin + t0;
  if (capture) cap = await startCapture({ context, page, outDir, width: vw, height: vh, t0Epoch });
  let last = 0, doneAt = null;
  for (;;) {
    const p = await page.evaluate(() => window.__PLAYER.progress());
    if (p.t - last > 10000) { last = p.t; noteOthers(); console.log(`[play] ${(p.t / 1000).toFixed(0)} s · ${p.notes} notes`); }
    if (p.done && doneAt === null) doneAt = p.t;
    if ((doneAt !== null && p.t > doneAt + 2500) || p.t > seconds * 1000) break;
    await page.waitForTimeout(250);
  }
  if (cap) await cap.stop();
  await page.evaluate(() => window.__PLAYER.stop());
  dump = await page.evaluate(() => window.__PLAYTEST.dump());
  pdump = await page.evaluate(() => window.__PLAYER.dump());
  errors.push(...dump.errors, ...pdump.errors);
  run.blockedRequests = blocked;
  noteOthers();
} catch (e) {
  if (cap) cap.cleanup(); // frames never outlive a failed run
  throw e;
} finally {
  await browser.close().catch(() => {});
}
// what the machine was doing while this ran (a run taken under pressure is flagged, to be repeated)
const machineEnd = machineState();
run.machine = { start: machineStart, end: machineEnd, others: [...othersSeen.values()] };
run.pressure = pressure(machineStart, machineEnd, { captured: capture, others: run.machine.others });
const capFrames = cap ? cap.frames : [];
if (cap) run.captureStats = cap.stats();

// ---------------------------------------------------------------- analysis
writeFileSync(resolve(outDir, 'samples.json'), JSON.stringify(dump));
writeFileSync(resolve(outDir, 'player.json'), JSON.stringify(pdump));
const S = dump.samples.filter((x) => x.s);
const ch = adapter.channels;
const L = pdump.log;
const durS = L.length ? L.at(-1).t / 1000 : 0;
const a = { frame: frameStats(dump.frames), durationS: r(durS, 1), notes: pdump.notes.map((n) => ({ tS: r(n.t / 1000, 1), note: n.note })), summary: adapter.summary ? adapter.summary(S) : {} };
// effort and control use
const frac = (f) => r((100 * L.filter(f).length) / Math.max(1, L.length), 0);
const kickSteps = L.filter((l) => l.want.kick > 0);
const kicksMade = kickSteps.reduce((s, l) => s + l.want.kick / 30, 0);
const swimFirst = L.find((l) => l.sig.swim)?.sig.swim[0] ?? 0;
const swimLast = [...L].reverse().find((l) => l.sig.swim)?.sig.swim[0] ?? 0;
const strokeFirst = L.find((l) => l.sig.stroke)?.sig.stroke[0] ?? 0;
const strokeLast = [...L].reverse().find((l) => l.sig.stroke)?.sig.stroke[0] ?? 0;
const rowSteps = L.filter((l) => l.want.row > 0);
const gaitFirst = L.find((l) => l.sig.gait)?.sig.gait[0] ?? 0;
const gaitLast = [...L].reverse().find((l) => l.sig.gait)?.sig.gait[0] ?? 0;
const marchSteps = L.filter((l) => l.want.march > 0);
a.effort = {
  'time leaning hard sideways (over 9 of 12 degrees), %': frac((l) => Math.abs(l.body.lx) > 9),
  'time leaning hard forward or back (over 6 degrees), %': frac((l) => Math.abs(l.body.ly) > 6),
  'time kicking, %': frac((l) => l.want.kick > 0),
  'kicks made by the body': r(kicksMade, 0),
  'kicks counted by body-input': swimLast - swimFirst,
  'strokes made by the body': r(rowSteps.reduce((s, l) => s + l.want.row / 60 / 30, 0), 0),
  'strokes counted by body-input': strokeLast - strokeFirst,
  'steps made by the body': r(marchSteps.reduce((s, l) => s + l.want.march / 30, 0), 0),
  'steps counted by body-input': gaitLast - gaitFirst,
  'recentre events fired': L.filter((l) => l.sig.ev && l.sig.ev.includes('recenter')).length,
};
// tracking as the game reported it
if (ch.tracking) {
  const states = {};
  for (const x of S) { const k = String(ch.tracking(x.s)); states[k] = (states[k] ?? 0) + 1; }
  a.tracking = Object.fromEntries(Object.entries(states).map(([k, v]) => [k, `${r((100 * v) / S.length, 1)}%`]));
}
// phases (tags) the policy went through, with time spent
const tags = [];
for (const l of L) { if (!tags.length || tags.at(-1).tag !== l.tag) tags.push({ tag: l.tag, fromS: r(l.t / 1000, 1), toS: r(l.t / 1000, 1) }); else tags.at(-1).toS = r(l.t / 1000, 1); }
a.phases = tags.filter((t) => t.tag);
// highlights
a.highlights = [];
if (adapter.highlight && S.length) {
  const ts = S.map((x) => x.t);
  const sc = S.map((x, i) => adapter.highlight(x.s, i ? S[i - 1].s : null));
  const cands = [];
  for (let i = 0; i < S.length; i += 6) {
    let tot = 0; const tg = {};
    for (let j = i; j < S.length && ts[j] < ts[i] + 5000; j++) { tot += sc[j].score; for (const t of sc[j].tags) tg[t] = (tg[t] ?? 0) + 1; }
    cands.push({ fromS: r(ts[i] / 1000, 1), toS: r((ts[i] + 5000) / 1000, 1), score: r(tot / 60, 2), tags: Object.entries(tg).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k) });
  }
  cands.sort((x, y) => y.score - x.score);
  for (const c of cands) { if (a.highlights.length >= 3 || c.score <= 0) break; if (a.highlights.every((h) => c.toS <= h.fromS || c.fromS >= h.toS)) a.highlights.push(c); }
}
if (pol.score) { try { a.score = pol.score({ samples: S, log: L, notes: a.notes, mem: pdump.mem }); } catch (e) { errors.push(`score: ${String(e)}`); } }
run.analysis = a;
run.errors = [...new Set(errors)].slice(0, 12);
run.loadEnd = machineEnd.load;

// ---------------------------------------------------------------- outputs
if (capFrames.length) {
  capFrames.sort((x, y) => x.t - y.t);
  const kept = capFrames.filter((f) => f.t >= -500);
  makeVideo(outDir, kept);
  const items = [];
  const cap = adapter.caption ? (t) => { const x = S.find((q) => q.t >= t); try { return x ? adapter.caption(x.s) : ''; } catch { return ''; } } : () => '';
  for (const n of a.notes.slice(0, 9)) items.push({ t: n.tS * 1000 + 300, label: n.note });
  const even = Math.max(0, 12 - items.length);
  for (let i = 0; i < even; i++) { const t = ((i + 0.5) / even) * durS * 1000; items.push({ t, label: cap(t) }); }
  items.sort((x, y) => x.t - y.t);
  await contactSheet(outDir, kept, items);
  a.highlights.forEach((h, i) => { h.clip = basename(cutClip(outDir, `highlight-${i + 1}`, h.fromS, h.toS, kept[0].t) ?? ''); });
}
if (cap) cap.cleanup();
rmSync(resolve(outDir, '_sheet.html'), { force: true });
writeFileSync(resolve(outDir, 'run.json'), JSON.stringify(run, null, 1));

const M = [];
M.push(`# Closed-loop play: ${run.game.label} · policy "${pol.name}"`, '');
M.push(`${pol.describe}`, '');
M.push(`- When: ${run.started} · machine: ${run.env.machine} · renderer: ${run.env.webgpu ? `WebGPU ${run.env.webgpu.vendor}/${run.env.webgpu.architecture}` : 'no WebGPU'}`);
M.push(`- The player sees the game ${reactionMs} ms late and moves a rate-limited synthetic body; signals come from the real body-input chain. No keys, no test hooks.`);
M.push(`- Machine: ${machineLine(machineStart, machineEnd)}`);
M.push(`- ${measure ? 'A measurement (the machine alone, uncaptured)' : capture ? `Captured at ${run.captureStats?.fps ?? '?'} frames a second (${run.captureStats?.frameMB ?? '?'} MB of frames, deleted)` : 'Not captured'}${run.pressure.length ? ` — **taken under pressure (${run.pressure.join(', ')}): frame times are not product numbers; repeat before relying on them**` : ' · machine quiet: frame times can be used'}`);
if (gameFlags) M.push(`- Game flags: \`${gameFlags}\``);
M.push(`- Played ${a.durationS} s · ready after ${r(run.loadSeconds, 1)} s`, '');
if (a.score) { M.push('## Result'); for (const [k, v] of Object.entries(a.score)) M.push(`- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`); M.push(''); }
M.push('## What happened (the policy\'s own log)');
if (a.notes.length) for (const n of a.notes) M.push(`- ${n.tS} s — ${n.note}`); else M.push('- (no goal events)');
M.push('', '## Effort and what the tracker counted');
for (const [k, v] of Object.entries(a.effort)) if (v) M.push(`- ${k}: ${v}`);
M.push('', '## Session');
for (const [k, v] of Object.entries(a.summary)) M.push(`- ${k}: ${v}`);
if (a.tracking) M.push(`- tracking as the game reported it: ${Object.entries(a.tracking).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (a.frame) M.push('', '## Frame pacing', `${a.frame.fps} fps mean · frame time p50 ${a.frame.p50ms} ms, p95 ${a.frame.p95ms} ms, p99 ${a.frame.p99ms} ms · ${a.frame.over33}% of frames over 33 ms`);
if (a.highlights.length) { M.push('', '## Moments worth replaying'); for (const h of a.highlights) M.push(`- ${h.fromS}–${h.toS} s (score ${h.score}): ${h.tags.join(', ')}${h.clip ? ` → \`${h.clip}\`` : ''}`); }
if (run.errors.length) { M.push('', '## Page errors'); for (const e of run.errors) M.push(`- ${e}`); }
writeFileSync(resolve(outDir, 'report.md'), M.join('\n') + '\n');
console.log(`[play] ${a.notes.length} goal events · ${a.frame?.fps} fps · report ${resolve(outDir, 'report.md')}`);
for (const n of a.notes) console.log(`   ${n.tS} s  ${n.note}`);
if (run.pressure.length) console.log(`   pressure: ${run.pressure.join(', ')} (${machineLine(machineStart, machineEnd)})`);
if (a.score) console.log('   score', JSON.stringify(a.score));
