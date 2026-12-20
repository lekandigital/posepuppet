#!/usr/bin/env node
// intake.mjs — Lekan's own recordings into the regression set (09 Playtest Lab, for prompt 11).
//
// After his test pass Lekan hands over video of himself kicking, squatting and standing, rowing
// and flapping. This turns a video into landmark tapes: it runs the game's own pose detector over
// the stretch that is wanted (the harness's extractor, lib/extract.mjs), cuts the result into
// labelled clips, and adds each clip to the tape regressions (tests/lab-tapes.mjs) with a target
// for every detector, so that prompt 11 can retune the detectors against a real person and see at
// once what each change does to every clip.
//
//   node tools/playtest/intake.mjs add <video> --cuts=<from>-<to>:<label>[=<count>][,…] [--model=full|lite] [--fps=30] [--rotate=0|90|180|270] [--name=<short name>]
//        e.g.  --cuts=4-22:kick=18,26-48:squat=6,52-80:row=14,84-100:flap=12,102-112:still
//        labels: kick, squat (squat and stand), row, flap, lean, still, other
//        =<count> is how many of that move the person really made (counted by eye from the video): it
//        becomes the target of the detector that should count them (kick: kicks; row: strokes; flap: wing beats)
//   node tools/playtest/intake.mjs list         the clips taken in so far, and what today's detectors count on each
//   node tools/playtest/intake.mjs check        = node tools/playtest/tests/lab-tapes.mjs
//
// The rules it keeps (prompt 09, item 8; the contract's privacy rules):
//   - The videos are private and large. They are read from THE MAC'S OWN DISK: a path on a mounted
//     volume (/Volumes/…, the box) is refused, and so is running anywhere but the Mac. A video is
//     read a few megabytes at a time, never copied, never uploaded, never transcoded to a file.
//   - ONLY LANDMARK TAPES ARE WRITTEN: numbers for 33 body points a frame. No picture, no frame, no
//     thumbnail, and not the video's path (only its file name). They go to a private folder outside
//     every worktree (~/.local/state/posepuppet/tapes, or PLAYTEST_INTAKE_TAPES), never into a commit.
//   - What IS committed is one line per clip in tests/lab-tapes.extra.json: the clip's name and the
//     counts expected of each detector.
//   - It never opens the camera. The extractor takes one of the machine's play slots while it runs.
//
// Each clip gets, for every detector that should IGNORE that movement, a target of 0 and a "known"
// figure of what that detector counts today (so the test starts green and can only ratchet); and
// for the detector that should COUNT it, the count given with =<count> (or, with none given, a
// printed reminder that the clip has no positive target yet).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve, dirname, basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const PT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(PT, '..', '..');
const OUT = resolve(process.env.PLAYTEST_INTAKE_TAPES ?? join(homedir(), '.local/state/posepuppet/tapes'));
const EXTRA = resolve(PT, 'tests', 'lab-tapes.extra.json');
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const die = (m) => { console.error(`intake.mjs: ${m}`); process.exit(2); };
const cmd = argv[0];
const LABELS = ['kick', 'squat', 'row', 'flap', 'lean', 'still', 'other'];
// which count a label's own movement is, and which detectors must stay silent through it
const COUNTS = { kick: 'kicks', row: 'strokes', flap: 'flaps' };
const IGNORE = { kick: ['strokes', 'flaps'], squat: ['strokes', 'flaps'], row: ['kicks', 'flaps'], flap: ['kicks', 'strokes'], lean: ['kicks', 'strokes', 'flaps', 'hops'], still: ['kicks', 'strokes', 'flaps', 'hops'], other: [] };
const PROFILE = { strokes: 'rowing' };

const onThisDisk = (p) => !/^\/Volumes\//.test(p) && !/^\/(net|Network)\//.test(p);

async function countsOf(tapeFile) {
  const { landmarksToSignals, createChain } = await (await import('./lib/bundle.mjs')).loadOffline();
  const { createPerformer } = await import('./lib/performer.mjs');
  const probe = (config) => { const p = createPerformer({ seed: 1 }), c = createChain({ config }); let s; for (let i = 0; i < 40; i++) { const { frame } = p.step(1 / 30, {}); frame.tsMs = Math.round((i * 1000) / 30); s = c.push(frame); } return s; };
  const v2 = (() => { try { return probe({ stroke: { v2: { stance: 'facing', reach: 0 } } }).stroke.length !== undefined; } catch { return false; } })();
  const legs = (() => { try { return !!probe({ legs: { on: true } }).legs; } catch { return false; } })();
  const flap = (() => { try { return !!probe({ flap: { on: true } }).flap; } catch { return false; } })();
  const D = { swim: { v2: { source: 'either' } }, ...(legs ? { legs: { on: true } } : {}), ...(flap ? { flap: { on: true } } : {}) };
  const R = v2 ? { ...D, stroke: { v2: { stance: 'facing', reach: 0 } }, swim: { v2: { source: 'torso' } } } : D;
  const j = JSON.parse(readFileSync(tapeFile, 'utf8'));
  const run = (config) => landmarksToSignals(j.frames, { mirror: true, ppc: true, config }).signals.at(-1);
  const d = run(D), r = run(R);
  return { kicks: d.swim ? d.swim.count : null, strokes: r.stroke ? r.stroke.count : null, flaps: d.flap ? d.flap.count : null, hops: d.legs ? d.legs.hops : null, seconds: +((j.frames.at(-1).tsMs - j.frames[0].tsMs) / 1000).toFixed(1), detected: j.frames.filter((f) => f.world).length, frames: j.frames.length };
}

if (cmd === 'add') {
  if (process.platform !== 'darwin') die('the recordings stay on the Mac: run this there (it is refused on any other machine)');
  const video = argv.slice(1).find((a) => !a.startsWith('--'));
  if (!video || !opt('cuts')) die('usage: intake.mjs add <video> --cuts=<from>-<to>:<label>[=<count>][,…]');
  if (!onThisDisk(resolve(video))) die(`refused: ${video} is on a mounted volume. The recordings are read from the Mac's own disk only, never from the box or a network share.`);
  if (!existsSync(video)) die(`no such file: ${video}`);
  const real = realpathSync(video);
  if (!onThisDisk(real)) die(`refused: ${real} is on a mounted volume. The recordings are read from the Mac's own disk only, never from the box or a network share. Copy nothing: point this at the file where it was recorded.`);
  if (!onThisDisk(realpathSync(dirname(OUT)) + '/x')) die(`refused: the tapes folder ${OUT} is not on the Mac's own disk`);
  const cuts = opt('cuts').split(',').map((c) => { const m = /^([\d.]+)-([\d.]+):([a-z]+)(?:=(\d+))?$/.exec(c.trim()); if (!m) die(`cannot read the cut "${c}": write <from>-<to>:<label>[=<count>], seconds, e.g. 4-22:kick=18`); if (!LABELS.includes(m[3])) die(`unknown label "${m[3]}": have ${LABELS.join(', ')}`); const cut = { from: Number(m[1]), to: Number(m[2]), label: m[3], count: m[4] !== undefined ? Number(m[4]) : null }; if (!(cut.to > cut.from)) die(`the cut "${c}" ends before it begins`); return cut; });
  const model = opt('model', 'full'), fps = Number(opt('fps', '30'));
  const stem = (opt('name') ?? basename(real, extname(real))).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40);
  mkdirSync(OUT, { recursive: true });
  const from = Math.min(...cuts.map((c) => c.from)), to = Math.max(...cuts.map((c) => c.to));
  console.log(`[intake] ${basename(real)}: detecting ${from} to ${to} s with the ${model} model (the video is read in place; nothing but landmark tapes is written) …`);
  // the extractor hands the whole span back on its standard output: no temporary file, nothing to remove afterwards
  const args = [resolve(PT, 'lib/extract.mjs'), real, `--model=${model}`, `--fps=${fps}`, `--from=${from}`, `--to=${to}`, '--out=-'];
  if (opt('rotate')) args.push(`--rotate=${opt('rotate')}`);
  const r = spawnSync('node', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 31 - 1 });
  let tape = null;
  try { tape = r.status === 0 ? JSON.parse(r.stdout) : null; } catch { tape = null; }
  if (!tape || !Array.isArray(tape.frames)) die(`the extractor failed: ${(r.stderr || '').trim().split('\n').slice(-2).join(' ')}`);
  console.log(`[intake] ${(r.stderr || '').trim().split('\n').slice(-1)[0].replace(real, basename(real))}`);
  const extra = existsSync(EXTRA) ? JSON.parse(readFileSync(EXTRA, 'utf8')) : [];
  for (const c of cuts) {
    // the extractor's timestamps are milliseconds from `from`
    const a = (c.from - from) * 1000, b = (c.to - from) * 1000;
    const frames = tape.frames.filter((f) => f.tsMs >= a && f.tsMs < b).map((f) => ({ ...f, tsMs: Math.round(f.tsMs - a) }));
    if (frames.length < fps) { console.log(`[intake] ${c.label} ${c.from}-${c.to}: only ${frames.length} frames, skipped`); continue; }
    const name = `${c.label}-${stem}-${Math.round(c.from)}-${Math.round(c.to)}-${model}`;
    const file = join(OUT, `${name}.json`);
    // a tape is never overwritten: the same clip taken in again keeps the tape it has (another --name= makes a second one)
    if (existsSync(file)) console.log(`[intake] ${name}: this tape exists and is kept as it is; only its targets are brought up to date`);
    else writeFileSync(file, JSON.stringify({ kind: 'landmark-tape', v: 1, source: basename(real), label: c.label, made: c.count, model, delegate: tape.delegate, fps, from: c.from, to: c.to, size: tape.size, detected: frames.filter((f) => f.world).length, frames }), { flag: 'wx' });
    const n = await countsOf(file);
    const lines = [];
    for (const what of IGNORE[c.label]) if (n[what] !== null) lines.push({ tape: name, profile: PROFILE[what] ?? 'dolphin', what, target: 0, tolerance: 0, known: n[what] });
    const own = COUNTS[c.label];
    if (own && c.count !== null && n[own] !== null) lines.push({ tape: name, profile: PROFILE[own] ?? 'dolphin', what: own, target: c.count, tolerance: Math.max(1, Math.round(c.count * 0.1)), known: n[own] });
    for (const l of lines) { const i = extra.findIndex((x) => x.tape === l.tape && x.what === l.what && x.profile === l.profile); if (i >= 0) extra[i] = l; else extra.push(l); }
    console.log(`[intake] ${name}: ${n.seconds} s, a body found in ${n.detected} of ${n.frames} frames · today's detectors count kicks ${n.kicks ?? '—'}, strokes ${n.strokes ?? '—'}, wing beats ${n.flaps ?? '— (no detector in this tree)'}, hops ${n.hops ?? '— (no detector in this tree)'}${own ? (c.count !== null ? ` · the person made ${c.count} (${own}): ${n[own] === null ? 'no detector here to hold to it yet' : Math.abs(n[own] - c.count) <= Math.max(1, Math.round(c.count * 0.1)) ? 'counted right' : `COUNTED ${n[own]}: a job for prompt 11`}` : ` · no count given for ${own}: add =<count> to hold the detector to it`) : ''}`);
  }
  writeFileSync(EXTRA, JSON.stringify(extra, null, 1) + '\n');
  console.log(`[intake] tapes in ${OUT} (private; never committed) · targets in tools/playtest/tests/lab-tapes.extra.json (commit this) · now: node tools/playtest/tests/lab-tapes.mjs`);
} else if (cmd === 'list') {
  if (!existsSync(OUT)) { console.log(`no intake tapes yet (${OUT})`); process.exit(0); }
  for (const f of readdirSync(OUT).filter((x) => x.endsWith('.json') && !x.startsWith('_')).sort()) {
    const j = JSON.parse(readFileSync(join(OUT, f), 'utf8'));
    const n = await countsOf(join(OUT, f));
    console.log(`${f.replace('.json', '').padEnd(48)} ${String(j.label).padEnd(6)} ${String(n.seconds).padStart(6)} s · made ${j.made ?? '?'} · counted: kicks ${n.kicks ?? '—'}, strokes ${n.strokes ?? '—'}, wing beats ${n.flaps ?? '—'}, hops ${n.hops ?? '—'} · from ${j.source}`);
  }
} else if (cmd === 'check') {
  process.exit(spawnSync('node', [resolve(PT, 'tests/lab-tapes.mjs')], { stdio: 'inherit' }).status ?? 1);
} else { console.error(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 20).join('\n')); process.exit(2); }
