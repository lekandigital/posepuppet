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
//   09 Playtest Lab:
//        [--persona=<id>[:<variant>]]   play as a persona (lib/personas.mjs): regular, newcomer, chaser, lazy, seated,
//                     tired, erratic, keyboard, freeflier. The policy is the same; the body between it and the game is not.
//        [--stills=<seconds>]  a still of the page every so many seconds (for a soak: never capture one)
//        [--sample-every=<n>]  keep the game's state for one frame in n (default: every frame up to three
//                     minutes of play, then fewer); every frame's time is still recorded
//        [--keep-video]    keep the whole video.mp4 of a captured run (default: the pack is kept and the video deleted)
//        [--keep-samples]  keep samples.json and every step of the player (default: kept only when the run failed)
//        [--highlights=<n>] cut this many highlight clips (default 1: best.mp4)
//        [--strict]   exit 1 when the policy's verdict is not a PASS
//
// Every run takes one of the machine's two play slots (COORDINATION/locks) and waits when both are
// held. --capture records the page at 30 frames a second in rolling pieces (never more than tens
// of megabytes of scratch), is refused when the disk is under the capture limit, and always
// deletes its frames. A policy may declare `flags` (URL query for the game), `state` (extra blocks
// of the game's state to sample), `persona` and `sampleEvery`; see games/tidewater.mjs.
//
// <game> is an adapter in games/, <name> a policy in policies/. The policy sees the game's own
// state `reaction` ms late (human reaction time) and returns what the body should do; the body is
// rate-limited (lib/performer.mjs). No control keys are pressed and no test hook is called (the
// keyboard persona presses the keys a keyboard player would).
//
// Left behind (a megabyte or two): run.json, report.md (the run, then what it says about the game),
// player.json (the policy's memory and notes), events.json (every event the game published), and
// ghosts.json (each route the run completed, as a ghost in 02's format), and for a captured run the looked-at
// pack: contact.jpg, distance-480.jpg, best.mp4.

import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { hostname, loadavg, cpus } from 'node:os';
import { bundle, PT, REPO } from './lib/bundle.mjs';
import { launch, injectAgent, environment } from './lib/browser.mjs';
import { captureAllowed, startCapture } from './lib/capture.mjs';
import { frameStats } from './lib/analyze.mjs';
import { cutClip } from './lib/report.mjs';
import { makePack, listStills } from './lib/pack.mjs';
import { personaFor, describePersona } from './lib/personas.mjs';
import { judge, renderLab } from './lib/judge.mjs';
import { ghostsFromRun } from './lib/ghosts.mjs';
import { mirrorWanted, installMirror, still } from './lib/mirror.mjs';
import { machineState, machineLine, pressure } from '../arcade/lib/machine.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const gameId = argv.find((a) => !a.startsWith('--'));
if (!gameId || !opt('policy')) { console.error('usage: play.mjs <game> --policy=<name> [--persona=<id>] [--seconds=90] [--capture]'); process.exit(2); }

const adapter = (await import(resolve(PT, 'games', `${gameId}.mjs`))).default;
const pol = (await import(resolve(PT, 'policies', `${opt('policy')}.mjs`))).default;
const fail = (msg) => { console.error(`[play] ${msg}`); process.exit(3); };
let persona = null;
try { persona = personaFor(opt('persona', pol.persona ?? null)); } catch (e) { fail(e.message); }
const seconds = Number(opt('seconds', String(pol.seconds ?? 90)));
const reactionMs = Number(opt('reaction', String(persona ? persona.reactionMs : 220)));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('out', resolve(REPO, '.local', 'playtest', `${gameId}-play-${pol.name}${persona ? '-' + persona.id : ''}-${stamp}`)));
mkdirSync(outDir, { recursive: true });
const capture = flag('capture');
const measure = flag('measure');
const stillEvery = Number(opt('stills', '0'));
const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);
const r = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
if (capture && measure) fail('--measure and --capture cannot be combined: recording the page costs frames. Measure uncaptured; capture to look.');
if (stillEvery && measure) fail('--measure and --stills cannot be combined: a still costs a frame or two.');
if (capture) { try { captureAllowed(); } catch (e) { fail(e.message); } }
// the game's URL query: the policy's own flags, then --flags, then --date; a persona is named to the game too
// (the game's `persona` flag), unless the policy or the command line already names one
const polFlags = typeof pol.flags === 'string' ? pol.flags : '';
const gameFlags = [polFlags, opt('flags', ''), opt('date') ? `date=${opt('date')}` : '', persona && !/(^|&)persona=/.test(`${polFlags}&${opt('flags', '')}`) ? `persona=${persona.id}` : ''].filter(Boolean).join('&');
const sampler = adapter.samplerFor ? adapter.samplerFor(pol) : adapter.sampler;
// one state sample for every frame is fine for a few minutes; a long run keeps fewer (every frame's time is kept regardless)
const sampleEvery = Math.max(1, Number(opt('sample-every', String(pol.sampleEvery ?? (seconds <= 180 ? 1 : seconds <= 600 ? 3 : 6)))) | 0);
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());

const { browser, context, others, lock } = await launch({ viewport: { width: vw, height: vh }, slot: measure ? 'measure' : 'play', label: `play ${gameId} ${pol.name}${persona ? ' as ' + persona.id : ''}${capture ? ' (captured)' : ''}` }).catch((e) => fail(e.message));
const errors = [];
let cap = null;
const machineStart = machineState();
const othersSeen = new Map();
const noteOthers = () => { for (const o of others()) othersSeen.set(`${o.kind}:${o.pid}`, o); };
noteOthers();
const run = { game: { id: adapter.id, label: adapter.label }, policy: { name: pol.name, describe: pol.describe, goal: pol.goal ?? null }, persona: persona ? { id: persona.id, variant: persona.variant ?? null, spec: persona.spec, describe: describePersona(persona) } : null,
  reactionMs, started: new Date().toISOString(), capture, measurement: measure, flags: gameFlags, outDir, where, sampleEvery, loadStart: loadavg().map((x) => +x.toFixed(1)), cores: cpus().length };
let dump, pdump, final = null, mirror = null;
const memory = [], stillLags = [];
/** a long list out of the page, a piece at a time (one call for a whole run's record has killed the page: 02's finding) */
const readParts = async (page, obj, name, count, chunk) => { const out = []; for (let from = 0; from < count; from += chunk) out.push(...(await page.evaluate(([o, n, f, c]) => window[o].part(n, f, c), [obj, name, from, chunk]))); return out; };
try {
  await injectAgent(context, await bundle('inject'));
  await injectAgent(context, await bundle('player'));
  let blocked = 0;
  for (const re of adapter.block ?? []) await context.route(re, (rt) => { blocked++; return rt.abort(); });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  const url = adapter.url(adapter.base(), gameFlags);
  console.log(`[play] ${adapter.label} · ${url} · policy "${pol.name}"${persona ? ` as ${persona.spec}` : ''} (${seconds} s max, reaction ${reactionMs} ms)`);
  const tLoad = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs ?? 180000, polling: 500 });
  run.loadSeconds = (Date.now() - tLoad) / 1000;
  if (adapter.begin) await adapter.begin(page, { opt });
  run.game.label = adapter.label;
  run.env = { ...(await environment(page)), machine: `${hostname()} (${process.platform}/${process.arch})`, where };
  // where the browser presents nothing (the box), a captured run gets its picture from the frame mirror
  if (capture && mirrorWanted()) mirror = await page.evaluate(installMirror, { fps: Number(process.env.PLAYTEST_MIRROR_FPS ?? process.env.FLY_MIRROR_FPS ?? 30) }).catch((e) => ({ error: String(e.message || e) }));

  const t0 = await page.evaluate(([src, n]) => window.__PLAYTEST.sampleOnly(src, n), [sampler, sampleEvery]);
  await page.evaluate((o) => window.__PLAYER.start(o), { policySrc: pol.policy.toString(), samplerSrc: sampler, goal: pol.goal ?? null, reactionMs, ppc: !flag('no-ppc'), performer: pol.performer ?? {}, inject: flag('inject'),
    persona, keymapSrc: persona && persona.keys && adapter.keymap ? adapter.keymap.toString() : undefined });
  const origin = await page.evaluate(() => performance.timeOrigin);
  const t0Epoch = origin + t0;
  if (capture) cap = await startCapture({ context, page, outDir, width: vw, height: vh, t0Epoch });
  if (stillEvery) mkdirSync(resolve(outDir, 'stills'), { recursive: true });
  let last = 0, doneAt = null, lastStill = -Infinity, lastMem = -Infinity;
  for (;;) {
    const p = await page.evaluate(() => window.__PLAYER.progress());
    if (p.t - last > 10000) { last = p.t; noteOthers(); console.log(`[play] ${(p.t / 1000).toFixed(0)} s · ${p.notes} notes`); }
    if (p.t - lastMem >= 5000) { lastMem = p.t; const mb = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null)).catch(() => null); if (mb !== null) memory.push({ t: Math.round(p.t), mb }); }
    if (stillEvery && p.t - lastStill >= stillEvery * 1000) {
      lastStill = p.t;
      // (the mirror, where one is needed, is installed by the first still and left in place at four frames a second:
      // installing and removing it for each still costs more and showed black frames)
      const s = await still(page, resolve(outDir, 'stills', `${String(Math.round(p.t)).padStart(8, '0')}.jpg`), { quality: 80, keepMirror: true }).catch((e) => { errors.push(`still: ${String(e.message || e).slice(0, 120)}`); return null; });
      if (s && s.lagMs >= 0) stillLags.push(s.lagMs);
    }
    if (p.done && doneAt === null) doneAt = p.t;
    if ((doneAt !== null && p.t > doneAt + 2500) || p.t > seconds * 1000) break;
    await page.waitForTimeout(250);
  }
  if (cap) await cap.stop();
  await page.evaluate(() => window.__PLAYER.stop());
  const dm = await page.evaluate(() => window.__PLAYTEST.meta());
  dump = { ...dm, frames: await readParts(page, '__PLAYTEST', 'frames', dm.counts.frames, 20000), samples: await readParts(page, '__PLAYTEST', 'samples', dm.counts.samples, 1500) };
  const pm = await page.evaluate(() => window.__PLAYER.meta());
  pdump = { ...pm, done: doneAt !== null };
  for (const name of ['log', 'events', 'notes', 'told', 'outings']) pdump[name] = await readParts(page, '__PLAYER', name, pm.counts[name] ?? 0, name === 'log' ? 3000 : 4000);
  if (adapter.finalSrc) final = await page.evaluate((src) => new Function(`return (${src})`)()(), adapter.finalSrc).catch(() => null);
  if (mirror && mirror.installed) run.mirror = { ...mirror, lagMs: await page.evaluate(() => (window.__FLY_MIRROR ? Math.round(window.__FLY_MIRROR.lagMs) : -1)).catch(() => -1) };
  else if (mirror) run.mirror = mirror;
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
run.machine = { start: machineStart, end: machineEnd, others: [...othersSeen.values()], lock: lock ? { kind: measure ? 'measure' : 'play', file: String(lock.file ?? '').split('/').pop() } : null };
run.pressure = pressure(machineStart, machineEnd, { captured: capture, others: run.machine.others });
if (stillEvery) run.pressure.push('stills');
if (cap) run.captureStats = cap.stats();

// ---------------------------------------------------------------- analysis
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
const nHighlights = Math.max(1, Number(opt('highlights', '1')));
if (adapter.highlight && S.length) {
  const ts = S.map((x) => x.t);
  const sc = S.map((x, i) => adapter.highlight(x.s, i ? S[i - 1].s : null));
  const cands = [];
  const stride = Math.max(1, Math.round(6 / sampleEvery));
  for (let i = 0; i < S.length; i += stride) {
    let tot = 0; const tg = {};
    for (let j = i; j < S.length && ts[j] < ts[i] + 5000; j++) { tot += sc[j].score; for (const t of sc[j].tags) tg[t] = (tg[t] ?? 0) + 1; }
    cands.push({ fromS: r(ts[i] / 1000, 1), toS: r((ts[i] + 5000) / 1000, 1), score: r((tot * sampleEvery) / 60, 2), tags: Object.entries(tg).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k) });
  }
  cands.sort((x, y) => y.score - x.score);
  for (const c of cands) { if (a.highlights.length >= Math.max(3, nHighlights) || c.score <= 0) break; if (a.highlights.every((h) => c.toS <= h.fromS || c.fromS >= h.toS)) a.highlights.push(c); }
}
// what the run says about the game (lib/judge.mjs). The state samples are on the sampler's clock: put them on the player's.
const shift = (pdump.t0 ?? 0) - (dump.t0 ?? 0);
const Sj = shift ? S.map((x) => ({ t: x.t - shift, s: x.s })) : S;
let lab = null;
try {
  lab = judge({ log: L, events: pdump.events, samples: Sj, frames: dump.frames, adapter, persona, seconds, done: pdump.done, usesDone: /\bdone\s*:\s*true/.test(pol.policy.toString()), final: { outings: pdump.outings, cards: final ? final.cards : [] }, memory, pressure: run.pressure });
} catch (e) { errors.push(`judge: ${String(e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e)}`); }
// the routes this run completed, as ghosts in 02's format (lib/ghosts.mjs): any run can become a rival
let ghosts = [];
try {
  const kinds = Object.fromEntries(((final && final.crafts) || []).map((c) => [c.id, c.kind]));
  ghosts = ghostsFromRun({ events: pdump.events, samples: Sj, kinds, date: (final && final.clock && final.clock.date) || opt('date') || null, by: persona ? persona.spec : pol.name });
  for (const g of ghosts) if (persona && persona.skill) g.skill = persona.skill;
} catch (e) { errors.push(`ghosts: ${String(e.message || e)}`); }
if (pol.score) { try { a.score = pol.score({ samples: S, log: L, notes: a.notes, mem: pdump.mem, events: pdump.events, lab, ghosts }); } catch (e) { errors.push(`score: ${String(e)}`); } }
run.analysis = a;
run.lab = lab;
run.player = pdump.lab;
run.build = final ? { cards: final.cards.length, crafts: final.crafts, places: final.places, clock: final.clock } : null;
run.errors = [...new Set(errors)].slice(0, 12);
run.loadEnd = machineEnd.load;
const verdict = a.score && typeof a.score.verdict === 'string' ? a.score.verdict : a.score && a.score['goals reached'] ? String(a.score['goals reached']) : null;
// (a policy that finds nothing to play in this build says SKIP: neither a pass nor a failure)
const passed = verdict === null || /^SKIP/.test(verdict) ? null : /^PASS/.test(verdict) || /^(\d+) of \1$/.test(verdict);
run.verdict = verdict; run.passed = passed;

// ---------------------------------------------------------------- outputs: the looked-at pack
const caption = adapter.caption ? (t) => { const x = S.find((q) => q.t >= t); try { return x ? adapter.caption(x.s) : ''; } catch { return ''; } } : () => '';
const items = [];
for (const n of a.notes.slice(0, 9)) items.push({ t: n.tS * 1000 + 300, label: n.note });
const even = Math.max(0, 12 - items.length);
for (let i = 0; i < even; i++) { const t = ((i + 0.5) / even) * durS * 1000; items.push({ t, label: caption(t) }); }
items.sort((x, y) => x.t - y.t);
if (cap) {
  const v = await cap.finish();
  if (v.errors.length) run.errors.push(...v.errors.slice(0, 3));
  run.captureStats = cap.stats();
  if (v.video) {
    run.videoStartMs = v.firstT;
    const pack = await makePack({ outDir, video: v.video, firstT: v.firstT, items, best: a.highlights[0] ?? { fromS: Math.max(0, durS / 2 - 2.5), toS: durS / 2 + 2.5 } }).catch((e) => { run.errors.push(`pack: ${String(e.message || e).slice(0, 160)}`); return null; });
    run.pack = pack;
    if (pack && pack.best && a.highlights[0]) a.highlights[0].clip = pack.best;
    a.highlights.slice(1, nHighlights).forEach((h, i) => { h.clip = cutClip(outDir, `highlight-${i + 2}`, h.fromS, h.toS, v.firstT) ? `highlight-${i + 2}.mp4` : null; });
    if (!flag('keep-video') && !process.env.PLAYTEST_KEEP_VIDEO) { rmSync(v.video, { force: true }); run.video = null; } else run.video = 'video.mp4';
  }
  cap.cleanup();
} else if (stillEvery) {
  const stills = listStills(outDir);
  if (stills.length) {
    const want = stills.length <= 24 ? stills.map((s) => ({ t: s.t, label: caption(s.t) })) : Array.from({ length: 24 }, (_, i) => { const s = stills[Math.round((i / 23) * (stills.length - 1))]; return { t: s.t, label: caption(s.t) }; });
    run.pack = await makePack({ outDir, stills, items: want }).catch((e) => { run.errors.push(`pack: ${String(e.message || e).slice(0, 160)}`); return null; });
    run.stills = { taken: stills.length, everyS: stillEvery, mirrorLagMs: stillLags.length ? Math.max(...stillLags) : null };
    rmSync(resolve(outDir, 'stills'), { recursive: true, force: true }); // the sheet is kept; the stills were its material
  }
}
a.highlights = a.highlights.slice(0, Math.max(nHighlights, 3));
rmSync(resolve(outDir, '_sheet.html'), { force: true });

// ---------------------------------------------------------------- outputs: the record
const keepRaw = flag('keep-samples') || !!process.env.PLAYTEST_KEEP_SAMPLES || passed === false || run.errors.length > 0;
if (ghosts.length) { writeFileSync(resolve(outDir, 'ghosts.json'), JSON.stringify(ghosts)); run.ghosts = ghosts.map((g) => ({ on: g.on, kind: g.kind, number: g.number, unit: g.unit, samples: g.samples.length / 5 })); }
writeFileSync(resolve(outDir, 'events.json'), JSON.stringify({ t0: pdump.t0, events: pdump.events, told: pdump.told, outings: pdump.outings, heard: pdump.lab ? pdump.lab.bus : null }));
writeFileSync(resolve(outDir, 'player.json'), JSON.stringify({ t0: pdump.t0, notes: pdump.notes, errors: pdump.errors, mem: pdump.mem, lab: pdump.lab, ...(keepRaw ? { log: L } : { logKept: false, steps: L.length }) }));
if (keepRaw) writeFileSync(resolve(outDir, 'samples.json'), JSON.stringify(dump)); else rmSync(resolve(outDir, 'samples.json'), { force: true });
run.kept = { samples: keepRaw, video: !!run.video };
writeFileSync(resolve(outDir, 'run.json'), JSON.stringify(run, null, 1));

const onMac = where === 'mac';
const adapterLine = run.env.webgpu ? `WebGPU ${run.env.webgpu.vendor}/${run.env.webgpu.architecture}` : 'no WebGPU';
const M = [];
M.push(`# Closed-loop play: ${run.game.label} · policy "${pol.name}"${persona ? ` · as ${persona.title}${persona.variant ? ` (${persona.variant})` : ''}` : ''}`, '');
M.push(`${pol.describe}`, '');
M.push(`- When: ${run.started} · machine: ${run.env.machine} · renderer: ${adapterLine}`);
M.push(`- Where: ${onMac ? 'the Mac' : `**${where === 'box' ? 'the box' : where}** (${adapterLine}): frame rates measured here are this machine's, never the game's`}`);
M.push(`- Body: ${persona ? describePersona(persona) : 'the policy\'s own (no persona given): the reference body unless the policy says otherwise'}`);
M.push(`- The player sees the game ${reactionMs} ms late${persona && persona.keys ? ' and presses keys; there is no body and no camera' : ' and moves a rate-limited synthetic body; signals come from the real body-input chain. No control keys, no test hooks'}.`);
M.push(`- Machine: ${machineLine(machineStart, machineEnd)}${run.machine.others.length ? ` · sharing with ${run.machine.others.length} other run(s) or transfer(s)` : ''}`);
M.push(`- ${measure ? 'A measurement (the machine alone, uncaptured)' : capture ? `Captured at ${run.captureStats?.fps ?? '?'} frames a second in ${run.captureStats?.pieces ?? '?'} rolling pieces (${run.captureStats?.frameMB ?? '?'} MB of frames written and deleted; at most ${run.captureStats?.peakScratchMB ?? '?'} MB on disk at once)${run.mirror && run.mirror.installed ? `, the picture through the frame mirror (${run.mirror.lagMs} ms late at the end)` : ''}` : stillEvery ? `Not captured; a still every ${stillEvery} s` : 'Not captured'}${run.pressure.length ? ` — **taken under pressure (${run.pressure.join(', ')}): frame times are not product numbers; repeat before relying on them**` : onMac ? ' · machine quiet: frame times can be used' : ' · machine quiet'}`);
if (gameFlags) M.push(`- Game flags: \`${gameFlags}\``);
M.push(`- Played ${a.durationS} s · ready after ${r(run.loadSeconds, 1)} s · state kept for one frame in ${sampleEvery}`, '');
if (a.score) { M.push('## Result'); for (const [k, v] of Object.entries(a.score)) M.push(`- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`); M.push(''); }
M.push('## What happened (the policy\'s own log)');
if (a.notes.length) for (const n of a.notes) M.push(`- ${n.tS} s — ${n.note}`); else M.push('- (no goal events)');
if (pdump.lab && pdump.lab.filter) {
  const f = pdump.lab.filter;
  M.push('', '## The persona at work');
  M.push(`- The body's main joints travelled ${pdump.lab.travelM} m in all.`);
  if (f.hesitations) M.push(`- Hesitated ${f.hesitations} times, ${r(f.hesitatedS / f.hesitations, 1)} s on average.`);
  if (f.tiredAt !== null && f.tiredAt !== undefined) M.push(`- Tired from ${r(f.tiredAt, 0)} s.`);
  if (f.faults && f.faults.length) M.push(`- Mistakes made: ${f.faults.map((x) => `${x.kind} at ${x.t} s (${x.seconds} s)`).join('; ')}.`);
}
if (pdump.lab && persona && persona.keys) {
  M.push('', '## The keyboard player');
  M.push(`- ${pdump.lab.keyPresses} key presses.${Object.keys(pdump.lab.unmapped ?? {}).length ? ` Asked for by the policy and with no key: ${Object.entries(pdump.lab.unmapped).map(([k, v]) => `${k} (${v} steps)`).join('; ')}.` : ''}`);
}
M.push('', '## Effort and what the tracker counted');
for (const [k, v] of Object.entries(a.effort)) if (v) M.push(`- ${k}: ${v}`);
M.push('', '## Session');
for (const [k, v] of Object.entries(a.summary)) M.push(`- ${k}: ${v}`);
if (a.tracking) M.push(`- tracking as the game reported it: ${Object.entries(a.tracking).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (a.frame) M.push('', '## Frame pacing', `${a.frame.fps} fps mean · frame time p50 ${a.frame.p50ms} ms, p95 ${a.frame.p95ms} ms, p99 ${a.frame.p99ms} ms · ${a.frame.over33}% of frames over 33 ms${onMac ? '' : ` · on ${where === 'box' ? 'the box' : where} (${adapterLine}): not a performance number for the game`}`);
if (lab) M.push('', ...renderLab(lab, { where }));
if (ghosts.length) M.push('', '## Routes completed (kept as ghosts: ghosts.json)', ...ghosts.map((g) => `- ${g.on} by ${g.kind}: ${g.number} ${g.unit} (${g.samples.length / 5} samples)`));
if (run.pack) { M.push('', '## To look at (level 3: an agent must look before it says how this looks)'); if (run.pack.contact) M.push(`- \`${run.pack.contact}\`: ${run.pack.frames} frames at even intervals and at the policy's notes, captioned`); if (run.pack.distance) M.push(`- \`${run.pack.distance}\`: the same frames 480 pixels wide, for the three-metre check`); if (run.pack.best) M.push(`- \`${run.pack.best}\`: the best five seconds${a.highlights[0] ? ` (${a.highlights[0].fromS}–${a.highlights[0].toS} s: ${a.highlights[0].tags.join(', ')})` : ''}`); if (run.stills) M.push(`- from ${run.stills.taken} stills, one every ${run.stills.everyS} s`); }
if (a.highlights.length) { M.push('', '## Moments worth replaying'); for (const h of a.highlights) M.push(`- ${h.fromS}–${h.toS} s (score ${h.score}): ${h.tags.join(', ')}${h.clip ? ` → \`${h.clip}\`` : ''}`); }
if (run.errors.length) { M.push('', '## Page errors'); for (const e of run.errors) M.push(`- ${e}`); }
writeFileSync(resolve(outDir, 'report.md'), M.join('\n') + '\n');
console.log(`[play] ${a.notes.length} goal events · ${a.frame?.fps} fps${onMac ? '' : ` (on ${where}: not the game's)`} · report ${resolve(outDir, 'report.md')}`);
for (const n of a.notes) console.log(`   ${n.tS} s  ${n.note}`);
if (run.pressure.length) console.log(`   pressure: ${run.pressure.join(', ')} (${machineLine(machineStart, machineEnd)})`);
if (lab && lab.warnings.length) for (const w of lab.warnings) console.log(`   warning: ${w.text}`);
if (a.score) console.log('   score', JSON.stringify(a.score));
if (flag('strict') && passed === false) process.exit(1);
