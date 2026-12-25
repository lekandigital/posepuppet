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
//        [--capture-max=<seconds>]  a capture stops taking frames after this long (default 900); refused when the disk
//                     could not hold it twice over
//        [--manifest=<file>]  the manifest of the source that is MEANT to be served (lib/source.mjs; box.sh gives it):
//                     before playing, what the server serves is hashed against it (lib/served.mjs) and a run of some
//                     other build is refused (exit 5) unless --allow-unverified
//        [--body=<json>]  change the synthetic body's own options (seed, stillness: 'white' | 'real', noise, framing)
//                     without changing anything else: for experiments that vary one thing
//        [--fail-on=<kind>[,<kind>]]  a PASS becomes a failure when the report raises a warning sign of one of these kinds
//                     (unanswered, slow, stuck, dead, rest, hard, peak, length, unfinished, unshown, creep, memory): for a step
//                     whose whole point is that the sign must not be there
//        [--no-stamp]  a captured run is stamped with the run's clock so that the video can be checked against the record
//                     (lib/footage.mjs: a strip of cells in the top-left corner); this leaves it off
//        [--audio]  leave the game's own sound on (no noAudio in the URL): 06 Sound's request, for the shared-context path
//        [--keep-samples]  keep samples.json and every step of the player (default: kept only when the run failed)
//        [--highlights=<n>] cut this many highlight clips (default 1: best.mp4)
//
// THE EXIT STATUS IS THE RESULT (since 2026-12-20; it was 0 whatever happened):
//   0  the policy's verdict was a PASS          1  it was a FAIL
//   3  refused before starting (disk, arguments, a folder that already holds a run)
//   4  inconclusive: no verdict, a SKIP, or the run was cut short        5  the served build is not the meant build
//   6  the harness itself failed
// A shell exit is still never the whole answer: read `verdict`, `class` and `outcome` in run.json.
// (--exit-zero gives the old behaviour to a script that needs it.)
//
// NOTHING IS DELETED OR OVERWRITTEN by a run: the folder it writes must not already hold a run; the
// video, the stills and the pack's frames are all kept; there is no scratch to clean up.
//
// Every run takes one of the machine's two play slots (COORDINATION/locks) and waits when both are
// held. --capture records the page at 30 frames a second straight into one video file (no frame is
// ever written to disk), is refused when the disk is under the capture limit or could not hold the
// video twice over, and stops taking frames after --capture-max seconds. A policy may declare
// `flags` (URL query for the game), `state` (extra blocks of the game's state to sample),
// `persona`, `sampleEvery` and `requires` (facts the game's own bus must show for a pass to stand:
// lib/facts.mjs); see games/tidewater.mjs.
//
// A focused test's policy may also declare (09, 2026-12-20):
//   setup(goal)   run ONCE in the page before the player starts, to put the player where the test begins (aboard an
//                 aircraft, say). It IS a test hook, so the policy must say what it does in `setupSays`; the record
//                 and the report carry that sentence. Nothing that is being tested may be done by it.
//   collect       [{ name, count: <page function>, part: <page function (from, n)>, meta?: <page function> }]: a long
//                 list the game keeps for itself (18 Flight's per-frame trace), read back in pieces at the end, kept
//                 in collected.json and handed to score() as `collected`
//   requires, failOn   what --require= and --fail-on= give on the command line
//   save: true    the game may save (no noSave), into this run's own throwaway browser profile: for what the game stores
//   preload()     run in the page BEFORE the game boots (what an earlier visit left in storage); `preloadSays` says what
//   block         [regular expressions, as strings]: addresses the page is refused (a file that is "not there"); `blockSays`
//                 says what, and the record lists every address refused (run.withheld). For negative tests only
// Every file the page asks for under /models/ or /audio/ is noted with its status (run.loaded): which livery really
// loaded, which clip was missing.
//
// <game> is an adapter in games/, <name> a policy in policies/. The policy sees the game's own
// state `reaction` ms late (human reaction time) and returns what the body should do; the body is
// rate-limited (lib/performer.mjs). No control keys are pressed and no test hook is called (the
// keyboard persona presses the keys a keyboard player would).
//
// Left behind: run.json, report.md (the run, then what it says about the game),
// player.json (the policy's memory and notes), events.json (every event the game published), and
// ghosts.json (each route the run completed, as a ghost in 02's format), and for a captured run the looked-at
// pack: contact.jpg, distance-480.jpg, best.mp4.

import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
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
import { factsFromRun, checkRequires } from './lib/facts.mjs';
import { ghostsFromRun } from './lib/ghosts.mjs';
import { mirrorWanted, installMirror, still } from './lib/mirror.mjs';
import { worldSrc, worldOf } from './lib/world.mjs';
import { verifyServed, servedLine } from './lib/served.mjs';
import { installStamp, checkFootage } from './lib/footage.mjs';
import { describeSource, sourceLine } from './lib/source.mjs';
import { machineState, machineLine, pressure } from '../arcade/lib/machine.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const gameId = argv.find((a) => !a.startsWith('--'));
if (!gameId || !opt('policy')) { console.error('usage: play.mjs <game> --policy=<name> [--persona=<id>] [--seconds=90] [--capture]'); process.exit(2); }

const fail = (msg) => { console.error(`[play] ${msg}`); process.exit(3); };
// a policy or a game that is not in this tree is refused by name (exit 3): it is neither a pass nor a failure of anything
if (!existsSync(resolve(PT, 'games', `${gameId}.mjs`))) fail(`refused: no game adapter "${gameId}" in this tree (tools/playtest/games/${gameId}.mjs)`);
if (!existsSync(resolve(PT, 'policies', `${opt('policy')}.mjs`))) fail(`refused: no policy "${opt('policy')}" in this tree (tools/playtest/policies/${opt('policy')}.mjs): its owner's branch has not landed here`);
const adapter = (await import(resolve(PT, 'games', `${gameId}.mjs`))).default;
const pol = (await import(resolve(PT, 'policies', `${opt('policy')}.mjs`))).default;
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { console.error(`[play] the harness failed: ${e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e}`); process.exit(6); });
let persona = null;
try { persona = personaFor(opt('persona', pol.persona ?? null)); } catch (e) { fail(e.message); }
// --body: the synthetic body's own options, changed without changing anything else (an experiment's one variable)
let bodyOver = null;
if (opt('body')) { try { bodyOver = JSON.parse(opt('body')); } catch (e) { fail(`--body is not JSON: ${e.message}`); } }
if (bodyOver && persona && persona.performer) persona.performer = { ...persona.performer, ...bodyOver };
const seconds = Number(opt('seconds', String(pol.seconds ?? 90)));
const reactionMs = Number(opt('reaction', String(persona ? persona.reactionMs : 220)));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('out', resolve(REPO, '.local', 'playtest', `${gameId}-play-${pol.name}${persona ? '-' + persona.id : ''}-${stamp}`)));
// a folder that already holds a run is never written into: evidence is not overwritten
if (existsSync(resolve(outDir, 'run.json')) || (existsSync(outDir) && readdirSync(outDir).some((f) => /^(report\.md|video\.mp4|samples\.json|player\.json|events\.json)$/.test(f)))) { console.error(`[play] refused: ${outDir} already holds a run, and a run is never overwritten. Give this one a folder of its own (--out=…).`); process.exit(3); }
mkdirSync(outDir, { recursive: true });
const capture = flag('capture');
const measure = flag('measure');
const stillEvery = Number(opt('stills', '0'));
const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);
const r = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
if (capture && measure) fail('--measure and --capture cannot be combined: recording the page costs frames. Measure uncaptured; capture to look.');
if (stillEvery && measure) fail('--measure and --stills cannot be combined: a still costs a frame or two.');
const captureMax = Math.max(5, Number(opt('capture-max', '900')));
if (capture) { try { captureAllowed(Math.min(captureMax, seconds)); } catch (e) { fail(e.message); } }
// the game's URL query: the policy's own flags, then --flags, then --date; a persona is named to the game too
// (the game's `persona` flag), unless the policy or the command line already names one
const polFlags = typeof pol.flags === 'string' ? pol.flags : '';
const gameFlags = [polFlags, opt('flags', ''), opt('date') ? `date=${opt('date')}` : '', persona && !/(^|&)persona=/.test(`${polFlags}&${opt('flags', '')}`) ? `persona=${persona.id}` : ''].filter(Boolean).join('&');
const sampler = adapter.samplerFor ? adapter.samplerFor(pol) : adapter.sampler;
// one state sample for every frame is fine for a few minutes; a long run keeps fewer (every frame's time is kept regardless)
const sampleEvery = Math.max(1, Number(opt('sample-every', String(pol.sampleEvery ?? (seconds <= 180 ? 1 : seconds <= 600 ? 3 : 6)))) | 0);
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
// which build is this? the manifest of the meant source, and the bytes the server really serves
const manifestPath = opt('manifest', process.env.PLAYTEST_SOURCE_MANIFEST ?? null);
let manifest = null, served = null;
if (manifestPath) { try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch (e) { fail(`the manifest ${manifestPath} could not be read: ${e.message}`); } }
if (manifest && adapter.verifiable !== false) {
  served = await verifyServed({ url: adapter.base(), manifest, addressOf: adapter.addressOf ?? null }).catch((e) => ({ url: adapter.base(), verified: false, checked: 0, asked: 0, different: [], differentCount: 0, unreadable: [String(e.message || e)], unreadableCount: 1, error: String(e.message || e) }));
  if (!served.verified && !flag('allow-unverified')) {
    const rec = { game: { id: adapter.id }, policy: { name: pol.name }, started: new Date().toISOString(), where, source: describeSource(manifest), served, verdict: null, passed: null, class: 'environment', outcome: 'not played: the served build is not the meant build', outDir };
    writeFileSync(resolve(outDir, 'run.json'), JSON.stringify(rec, null, 1), { flag: 'wx' });
    console.error(`[play] refused: ${servedLine(served)}`);
    process.exit(5);
  }
}

// (--audio: the browser must let the page's sound start without a person's click, or every gain stands still)
if (flag('audio') && !/autoplay-policy/.test(process.env.PLAYTEST_CHROME_ARGS ?? '')) process.env.PLAYTEST_CHROME_ARGS = `${process.env.PLAYTEST_CHROME_ARGS ?? ''} --autoplay-policy=no-user-gesture-required`.trim();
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
const loaded = { ok: [], missing: [], world: [] };
let collected = null;
/** a long list out of the page, a piece at a time (one call for a whole run's record has killed the page: 02's finding) */
const readParts = async (page, obj, name, count, chunk) => { const out = []; for (let from = 0; from < count; from += chunk) out.push(...(await page.evaluate(([o, n, f, c]) => window[o].part(n, f, c), [obj, name, from, chunk]))); return out; };
try {
  await injectAgent(context, await bundle('inject'));
  await injectAgent(context, await bundle('player'));
  let blocked = 0;
  for (const re of adapter.block ?? []) await context.route(re, (rt) => { blocked++; return rt.abort(); });
  // a policy may keep files from the page (a recording that is "not there", for a negative test): it must say so, and the
  // record carries the sentence and every address that was refused (09, 2026-12-24)
  const withheld = [];
  if (pol.block && pol.block.length) {
    if (!pol.blockSays) throw new Error('policy: a policy that withholds files must say what it withholds (blockSays): the record has to carry it');
    for (const src of pol.block) await context.route(new RegExp(src), (rt) => { const u = rt.request().url().replace(/^https?:\/\/[^/]+/, '').split('?')[0]; if (withheld.length < 200) withheld.push(u); return rt.abort(); });
    run.withheld = { says: pol.blockSays, patterns: pol.block, refused: withheld };
  }
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('response', (res) => { const u = res.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0]; if (/^\/world\//.test(u)) { if (loaded.world.length < 200) loaded.world.push(u); } else if (/^\/(models|audio)\//.test(u)) { if (res.status() >= 400) { if (loaded.missing.length < 60) loaded.missing.push(`${res.status()} ${u}`); } else if (loaded.ok.length < 600) loaded.ok.push(u); } });
  const url = adapter.url(adapter.base(), gameFlags, { save: pol.save === true, audio: flag('audio') });
  if (flag('audio')) run.audioOn = true;
  if (pol.save === true) run.saves = true;
  // what a previous visit left in the browser's storage, for a policy that tests what the game restores (said in the record)
  if (pol.preload) { if (!pol.preloadSays) throw new Error('policy: a policy with a preload must say what it does (preloadSays)'); await context.addInitScript(`(${pol.preload.toString()})()`); run.preload = pol.preloadSays; }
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

  if (pol.setup) {
    if (!pol.setupSays) throw new Error('policy: a policy with a setup must say what it does (setupSays): the record has to carry it');
    run.setup = { says: pol.setupSays, result: await page.evaluate(([src, goal]) => new Function(`return (${src})`)()(goal), [pol.setup.toString(), pol.goal ?? null]).catch((e) => ({ error: String(e.message || e).slice(0, 200) })) };
    if (run.setup.result && run.setup.result.error) errors.push(`setup: ${run.setup.result.error}`);
    if (pol.setupWaitMs) await page.waitForTimeout(pol.setupWaitMs);
  }
  const t0 = await page.evaluate(([src, n]) => window.__PLAYTEST.sampleOnly(src, n), [sampler, sampleEvery]);
  await page.evaluate((o) => window.__PLAYER.start(o), { policySrc: pol.policy.toString(), samplerSrc: sampler, goal: pol.goal ?? null, reactionMs, ppc: !flag('no-ppc'), performer: { ...(pol.performer ?? {}), ...(bodyOver ?? {}) }, inject: flag('inject'), keysTo: pol.keysTo === 'focus' || opt('keys-to', '') === 'focus' ? 'focus' : 'window',
    persona, keymapSrc: persona && persona.keys && adapter.keymap ? adapter.keymap.toString() : undefined });
  const origin = await page.evaluate(() => performance.timeOrigin);
  const t0Epoch = origin + t0;
  if (capture && !flag('no-stamp')) await page.evaluate(installStamp).then(() => page.evaluate((z) => { window.__LAB_STAMP.t0 = z; }, t0)).catch((e) => errors.push(`stamp: ${String(e.message || e).slice(0, 120)}`));
  if (capture) cap = await startCapture({ context, page, outDir, width: vw, height: vh, t0Epoch, maxSeconds: captureMax });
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
  // which world did the page build? (lib/world.mjs: read from the page and from what it was given, never from the address alone)
  run.world = worldOf(await page.evaluate((src) => new Function(`return (${src})`)()(), worldSrc).catch(() => null), loaded.world);
  if (adapter.finalSrc) final = await page.evaluate((src) => new Function(`return (${src})`)()(), adapter.finalSrc).catch(() => null);
  if (pol.collect) {
    collected = {};
    for (const c of pol.collect) {
      try {
        const n = await page.evaluate((src) => new Function(`return (${src})`)()(), c.count.toString());
        const rows = [];
        for (let from = 0; from < n; from += 600) rows.push(...(await page.evaluate(([src, f, k]) => new Function(`return (${src})`)()(f, k), [c.part.toString(), from, 600])));
        collected[c.name] = { rows, meta: c.meta ? await page.evaluate((src) => new Function(`return (${src})`)()(), c.meta.toString()) : null };
      } catch (e) { collected[c.name] = { rows: [], meta: null, error: String(e.message || e).slice(0, 200) }; errors.push(`collect: ${c.name}: ${String(e.message || e).slice(0, 160)}`); }
    }
  }
  if (mirror && mirror.installed) run.mirror = { ...mirror, lagMs: await page.evaluate(() => (window.__FLY_MIRROR ? Math.round(window.__FLY_MIRROR.lagMs) : -1)).catch(() => -1) };
  else if (mirror) run.mirror = mirror;
  errors.push(...dump.errors, ...pdump.errors);
  run.blockedRequests = blocked;
  noteOthers();
} catch (e) {
  if (cap) await cap.abort(); // the video so far is closed and kept
  // the run broke before it could be judged (the game never became ready, the page died): a record is left all the same.
  // It says nothing about the game either way, so it is inconclusive, never a failure and never a pass.
  const msg = String(e && e.message ? e.message : e).split('\n')[0].slice(0, 300);
  const rec = { ...run, source: describeSource(manifest), served, verdict: null, passed: null, class: 'inconclusive', outcome: `the run did not finish: ${msg}`, errors: [...new Set(errors)].slice(0, 12), video: cap ? 'video.mp4' : null };
  try { writeFileSync(resolve(outDir, 'run.json'), JSON.stringify(rec, null, 1), { flag: 'wx' }); } catch { /* a record is already there */ }
  console.error(`[play] INCONCLUSIVE: the run did not finish: ${msg}`);
  await browser.close().catch(() => {});
  process.exit(4);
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
if (pol.score) { try { a.score = pol.score({ samples: S, log: L, notes: a.notes, mem: pdump.mem, events: pdump.events, lab, ghosts, collected, loaded, withheld: run.withheld ? run.withheld.refused : [], frames: dump.frames, goal: pol.goal ?? null }); } catch (e) { errors.push(`score: ${String(e)}`); } }
run.analysis = a;
run.lab = lab;
run.player = pdump.lab;
run.loaded = { models: loaded.ok.filter((u) => u.startsWith('/models/')).length, audio: loaded.ok.filter((u) => u.startsWith('/audio/')).length, arcadeModels: loaded.ok.filter((u) => u.startsWith('/models/arcade/')), missing: loaded.missing };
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
    run.video = 'video.mp4'; // always kept
    const pack = await makePack({ outDir, video: v.video, firstT: v.firstT, items, best: a.highlights[0] ?? { fromS: Math.max(0, durS / 2 - 2.5), toS: durS / 2 + 2.5 } }).catch((e) => { run.errors.push(`pack: ${String(e.message || e).slice(0, 160)}`); return null; });
    run.pack = pack;
    if (pack && pack.errors && pack.errors.length) run.errors.push(...pack.errors.slice(0, 3));
    if (pack && pack.best && a.highlights[0]) a.highlights[0].clip = pack.best;
    a.highlights.slice(1, nHighlights).forEach((h, i) => { h.clip = cutClip(outDir, `highlight-${i + 2}`, h.fromS, h.toS, v.firstT) ? `highlight-${i + 2}.mp4` : null; });
    // does the video show the run the record says it shows? (black, frozen, and the run-clock stamp read back from its own frames)
    try { run.footage = checkFootage({ video: v.video, firstT: v.firstT, fps: run.captureStats?.targetFps ?? 30, viewportWidth: vw }); } catch (e) { run.footage = { verdict: 'unreadable', note: String(e.message || e).slice(0, 160) }; }
  }
} else if (stillEvery) {
  const stills = listStills(outDir);
  if (stills.length) {
    const want = stills.length <= 24 ? stills.map((s) => ({ t: s.t, label: caption(s.t) })) : Array.from({ length: 24 }, (_, i) => { const s = stills[Math.round((i / 23) * (stills.length - 1))]; return { t: s.t, label: caption(s.t) }; });
    run.pack = await makePack({ outDir, stills, items: want }).catch((e) => { run.errors.push(`pack: ${String(e.message || e).slice(0, 160)}`); return null; });
    run.stills = { taken: stills.length, everyS: stillEvery, mirrorLagMs: stillLags.length ? Math.max(...stillLags) : null, dir: 'stills' }; // every still is kept
  }
}
a.highlights = a.highlights.slice(0, Math.max(nHighlights, 3));

// ---------------------------------------------------------------- what the game itself said, against what the policy claims
const requires = [...new Set([...(pol.requires ?? []), ...opt('require', '').split(',').filter(Boolean)])];
let facts = null, required = [];
try { facts = factsFromRun({ events: pdump.events, samples: Sj, loaded }); required = checkRequires(requires, facts); } catch (e) { run.errors.push(`facts: ${String(e.message || e)}`); }
run.facts = facts; run.required = required;
const unmet = required.filter((q) => !q.met);

// ---------------------------------------------------------------- what kind of result this is
// pass · fail · harness (the policy or the harness broke: no evidence about the game) · environment (this machine could
// not run it properly) · unavailable (the build does not have the thing) · inconclusive (no verdict, or cut short)
const broke = run.errors.filter((e) => /^(policy|sampler|persona|keymap|judge|score|facts|setup|collect):/.test(e));
run.failOn = [...new Set([...(pol.failOn ?? []), ...opt('fail-on', '').split(',').filter(Boolean)])];
const cutShort = /\bdone\s*:\s*true/.test(pol.policy.toString()) && !pdump.done && durS >= seconds - 0.6;
let cls, outcome;
if (adapter.needsWebGPU !== false && (!run.env.webgpu || run.env.webgpu.fallback)) { cls = 'environment'; outcome = 'no hardware WebGPU adapter: the engine cannot be judged on this browser'; }
else if (!S.length) { cls = 'harness'; outcome = 'no state was sampled: the adapter saw no game'; }
else if (verdict !== null && /^SKIP/.test(verdict)) { cls = 'unavailable'; outcome = verdict; }
else if (verdict === null) { cls = 'inconclusive'; outcome = pol.score ? 'the policy gave no verdict' : 'the policy has no verdict (it only plays)'; }
else if (passed && unmet.length) { cls = 'fail'; outcome = `FALSE SUCCESS: the policy said "${verdict.slice(0, 80)}", but ${unmet.map((q) => `${q.fact}: ${q.why}`).join('; ')}`; }
else if (passed) { cls = 'pass'; outcome = verdict; }
else if (broke.length) { cls = 'harness'; outcome = `the policy or the harness threw (${broke[0].slice(0, 120)}): this failure is not evidence about the game`; }
else { cls = 'fail'; outcome = `${verdict}${required.length && !unmet.length ? ' (every required fact IS on the bus: suspect the policy)' : ''}${cutShort ? ' (the run reached its time limit)' : ''}`; }
// a pass that the report itself contradicts, for a step that says which warning signs it will not accept
const failOn = [...new Set([...(pol.failOn ?? []), ...opt('fail-on', '').split(',').filter(Boolean)])];
const raised = lab ? lab.warnings.filter((w) => failOn.some((k) => w.id === k || w.id.startsWith(`${k}:`))) : [];
if (cls === 'pass' && raised.length) { cls = 'fail'; outcome = `the policy said "${String(verdict).slice(0, 60)}", but the report raises ${raised.length} warning sign${raised.length > 1 ? 's' : ''} this step does not accept: ${raised.slice(0, 3).map((w) => w.text).join('; ')}`; }
if (failOn.length && !lab && cls === 'pass') { cls = 'inconclusive'; outcome += ' · the report could not be made, so the warning signs this step must not show are unchecked'; }
if (served && !served.verified) { outcome += ' · PLAYED ON AN UNVERIFIED BUILD (--allow-unverified)'; if (cls === 'pass') cls = 'inconclusive'; }
run.class = cls; run.outcome = outcome;
// (`passed` keeps its old meaning for old readers, except that a false success is no longer a pass)
if (cls === 'fail' && passed) run.passed = false;

// ---------------------------------------------------------------- which build, and how to play it again
run.source = describeSource(manifest);
run.served = served;
const tree = process.env.PLAYTEST_SOURCE_TREE ?? null;
const q1 = (x) => (/^[\w@%+=:,./-]+$/.test(x) ? x : `'${String(x).replace(/'/g, `'\\''`)}'`);
const envUsed = Object.entries(process.env).filter(([k]) => /^(FLY|LAB|CUR|ROW|VERB|BIRD|UI|BAY)_[A-Z0-9_]+$/.test(k) && k !== 'FLY_MIRROR' && k !== 'FLY_URL' && k !== 'FLY_MIRROR_FPS').map(([k, v]) => `${k}=${q1(v)}`);
const again = [`--persona=${persona ? persona.spec : ''}`, opt('flags') ? `--flags=${opt('flags')}` : '', opt('date') ? `--date=${opt('date')}` : '', `--seconds=${seconds}`, capture ? '--capture' : '', stillEvery ? `--stills=${stillEvery}` : '', flag('audio') ? '--audio' : '', opt('body') ? `--body=${opt('body')}` : '', requires.length ? `--require=${requires.join(',')}` : '', failOn.length ? `--fail-on=${failOn.join(',')}` : '', opt('reaction') ? `--reaction=${opt('reaction')}` : '', flag('inject') ? '' : '--no-inject', measure ? '--measure' : ''].filter((x) => x && x !== '--persona=');
run.repro = `${envUsed.length ? envUsed.join(' ') + ' ' : ''}tools/playtest/box.sh play ${pol.name}${again.length ? ' ' + again.map(q1).join(' ') : ''}${tree ? ` --from=${q1(tree)}` : ''}`;
run.context = {
  source: run.source, served: served ? { verified: served.verified, sha: served.sha, expected: served.expected, checked: served.checked } : null,
  browser: (/Chrome\/[\d.]+/.exec(run.env.ua ?? '') ?? ['?'])[0], adapter: run.env.webgpu ? `${run.env.webgpu.vendor}/${run.env.webgpu.architecture}` : 'none', where,
  flags: gameFlags, world: (/(?:^|&)world=([^&]+)/.exec(gameFlags) ?? [null, 'the build\'s default'])[1],
  input: { persona: persona ? persona.spec : null, body: persona ? persona.performer : { ...(pol.performer ?? {}), ...(bodyOver ?? {}) }, reactionMs, inject: flag('inject'), keys: !!(persona && persona.keys), keysTo: pol.keysTo === 'focus' || opt('keys-to', '') === 'focus' ? 'focus' : 'window' },
  seed: final && final.clock ? { date: final.clock.date ?? null, seed: final.clock.seed ?? null } : null,
  contention: { pressure: run.pressure, others: run.machine.others.length }, expected: { policy: pol.describe, requires }, observed: { verdict, class: cls, outcome },
};

// ---------------------------------------------------------------- outputs: the record (new files only: nothing is overwritten)
const keepRaw = flag('keep-samples') || !!process.env.PLAYTEST_KEEP_SAMPLES || cls !== 'pass';
const put = (name, text) => writeFileSync(resolve(outDir, name), text, { flag: 'wx' });
if (ghosts.length) { put('ghosts.json', JSON.stringify(ghosts)); run.ghosts = ghosts.map((g) => ({ on: g.on, kind: g.kind, number: g.number, unit: g.unit, samples: g.samples.length / 5 })); }
put('events.json', JSON.stringify({ t0: pdump.t0, events: pdump.events, told: pdump.told, outings: pdump.outings, heard: pdump.lab ? pdump.lab.bus : null }));
put('player.json', JSON.stringify({ t0: pdump.t0, notes: pdump.notes, errors: pdump.errors, mem: pdump.mem, lab: pdump.lab, ...(keepRaw ? { log: L } : { logKept: false, steps: L.length }) }));
if (keepRaw) put('samples.json', JSON.stringify(dump));
if (collected) put('collected.json', JSON.stringify(collected));
run.kept = { samples: keepRaw, video: !!run.video, stills: run.stills ? run.stills.taken : 0 };
run.evidence = ['run.json', 'report.md', 'events.json', 'player.json', ...(keepRaw ? ['samples.json'] : []), ...(collected ? ['collected.json'] : []), ...(run.video ? ['video.mp4'] : []), ...(run.pack ? [run.pack.contact, run.pack.distance, run.pack.best].filter(Boolean) : []), ...(run.stills ? ['stills/'] : [])];
run.context.evidence = run.evidence.map((f) => `${outDir}/${f}`);
put('run.json', JSON.stringify(run, null, 1));

const onMac = where === 'mac';
const adapterLine = run.env.webgpu ? `WebGPU ${run.env.webgpu.vendor}/${run.env.webgpu.architecture}` : 'no WebGPU';
const M = [];
M.push(`# Closed-loop play: ${run.game.label} · policy "${pol.name}"${persona ? ` · as ${persona.title}${persona.variant ? ` (${persona.variant})` : ''}` : ''}`, '');
M.push(`${pol.describe}`, '');
M.push(`- When: ${run.started} · machine: ${run.env.machine} · renderer: ${adapterLine}`);
M.push(`- Where: ${onMac ? 'the Mac' : `**${where === 'box' ? 'the box' : where}** (${adapterLine}): frame rates measured here are this machine's, never the game's`}`);
M.push(`- Body: ${persona ? describePersona(persona) : 'the policy\'s own (no persona given): the reference body unless the policy says otherwise'}`);
M.push(`- The player sees the game ${reactionMs} ms late${persona && persona.keys ? ' and presses keys; there is no body and no camera' : ' and moves a rate-limited synthetic body; signals come from the real body-input chain. No control keys, no test hooks'}.${run.input && run.input.keysTo === 'focus' ? ' Keys are sent to whatever has the focus, as a person\'s key arrives (not straight to the window).' : ''}`);
M.push(`- Machine: ${machineLine(machineStart, machineEnd)}${run.machine.others.length ? ` · sharing with ${run.machine.others.length} other run(s) or transfer(s)` : ''}`);
M.push(`- ${measure ? 'A measurement (the machine alone, uncaptured)' : capture ? `Captured at ${run.captureStats?.fps ?? '?'} frames a second into one video (${run.captureStats?.videoMB ?? '?'} MB, kept; ${run.captureStats?.held ?? 0} frames held where the browser was late, ${run.captureStats?.dropped ?? 0} dropped${run.captureStats?.truncated ? `; STOPPED at the ${run.captureStats.maxSeconds} s limit` : ''})${run.mirror && run.mirror.installed ? `, the picture through the frame mirror (${run.mirror.lagMs} ms late at the end)` : ''}` : stillEvery ? `Not captured; a still every ${stillEvery} s` : 'Not captured'}${run.pressure.length ? ` — **taken under pressure (${run.pressure.join(', ')}): frame times are not product numbers; repeat before relying on them**` : onMac ? ' · machine quiet: frame times can be used' : ' · machine quiet'}`);
if (gameFlags) M.push(`- Game flags: \`${gameFlags}\``);
if (run.setup) M.push(`- **Placed by a test hook before play began:** ${run.setup.says}`);
if (run.preload) M.push(`- **In the browser's storage before the game loaded:** ${run.preload}`);
if (run.withheld) M.push(`- **Kept from the page in this run:** ${run.withheld.says} (${run.withheld.refused.length} requests refused${run.withheld.refused.length ? `: ${[...new Set(run.withheld.refused)].slice(0, 8).join(', ')}` : ''})`);
if (run.saves) M.push('- This run lets the game save (no noSave), into a browser profile made for this run alone.');
if (run.loaded.missing.length) M.push(`- **Files the page asked for and did not get:** ${run.loaded.missing.slice(0, 8).join(', ')}`);
M.push(`- Played ${a.durationS} s · ready after ${r(run.loadSeconds, 1)} s · state kept for one frame in ${sampleEvery}`, '');
M.push('## Result', `- **${cls.toUpperCase()}**: ${outcome}`);
if (required.length) for (const q of required) M.push(`- required, from the game's own bus: ${q.fact}: ${q.met ? 'yes' : '**NO**'} (${q.why})`);
if (run.footage) M.push(`- the video against the record: ${run.footage.verdict === 'agrees' ? 'agrees' : `**${run.footage.verdict}**`}: ${run.footage.note}${run.footage.gameLateMs ? ` · the game's picture reached the video ${run.footage.gameLateMs.median} ms late (at most ${run.footage.gameLateMs.max} ms): a moment in the record is that much LATER in the video` : ''}`);
if (a.score) for (const [k, v] of Object.entries(a.score)) M.push(`- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
M.push('', '## Which build this was, and how to play it again');
M.push(`- Source meant: ${manifest ? sourceLine(manifest) : 'not recorded (no manifest was given)'}`);
if (run.source && run.source.shadowed && run.source.shadowed.length) M.push(`- Harness files the game's branch changed and this run did NOT use (the lab's were used): ${run.source.shadowed.map((x) => `\`${x}\``).join(', ')}`);
M.push(`- Served: ${servedLine(served)}`);
M.push(`- Browser ${run.context.browser} · adapter ${run.context.adapter} · world: ${run.context.world} · game date and seed: ${run.context.seed ? `${run.context.seed.date} / ${run.context.seed.seed}` : 'not read'}`);
M.push(`- Again: \`${run.repro}\``, '');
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
put('report.md', M.join('\n') + '\n');
console.log(`[play] ${a.notes.length} goal events · ${a.frame?.fps} fps${onMac ? '' : ` (on ${where}: not the game's)`} · report ${resolve(outDir, 'report.md')}`);
for (const n of a.notes) console.log(`   ${n.tS} s  ${n.note}`);
if (run.pressure.length) console.log(`   pressure: ${run.pressure.join(', ')} (${machineLine(machineStart, machineEnd)})`);
if (lab && lab.warnings.length) for (const w of lab.warnings) console.log(`   warning: ${w.text}`);
if (a.score) console.log('   score', JSON.stringify(a.score));
console.log(`[play] ${cls.toUpperCase()}: ${outcome}`);
console.log(`[play] again: ${run.repro}`);
// the exit status is the result (see the header); --exit-zero for a script that needs the old behaviour
if (!flag('exit-zero')) process.exitCode = cls === 'pass' ? 0 : cls === 'fail' ? 1 : cls === 'harness' ? 6 : 4;
