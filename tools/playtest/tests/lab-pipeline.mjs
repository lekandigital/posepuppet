#!/usr/bin/env node
// lab-pipeline.mjs — the whole harness, end to end, against an isolated fixture (09 Playtest Lab, 2026-12-20).
//
// Everything here happens in ONE NEW FOLDER made for this call and in processes this call starts.
// It never touches a real run, a real game server, the real play slots or anything else on the
// machine, and it removes nothing: the folder is left as it is and its path is printed.
//
// What it proves, by doing it:
//   SAFETY     - files that were there before (sentinels, and a made-up "old run" with a video, stills and a record)
//                are byte for byte, date for date what they were after every run, replay and refusal;
//              - a run is refused a folder that already holds a run; a capture is refused an existing video;
//              - a service that is none of the harness's business (a second server, a process of its own) is still
//                running, under the same process id, serving the same bytes;
//              - a capture stops at its limit; stills of a run are all kept; a scenario played twice keeps both.
//   WHICH BUILD - a run is refused (exit 5) when the server serves something other than the fingerprinted source, in
//                both directions (a stale server, and a changed build against the old fingerprint); and when a
//                deliberately changed build IS the meant one, the marker compiled into that build is what the page ran.
//   THE JUDGE  - planted faults are caught through the real browser, player, judge and report: a squat with no cue,
//                a late cue, a player working and going nowhere, a rest shorter than its event needs.
//   THE RESULT - the exit status is the result: 0 a pass · 1 a failure, including a FALSE SUCCESS (a PASS the game's
//                own bus does not bear out) and a typo in a requirement · 3 a policy that is not in this tree ·
//                4 no verdict · 6 a policy that broke.
//   THE VIDEO  - the run-clock stamp read back from the video agrees with the record.
//
//   node tools/playtest/tests/lab-pipeline.mjs [--only=<case>[,<case>]] [--dir=<new folder>]
//       needs Chrome (as every run does) and ffmpeg; about three minutes; on the box: tools/playtest/box.sh run 'node tools/playtest/tests/lab-pipeline.mjs'
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './fixture/server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PT = resolve(HERE, '..');
const REPO = resolve(PT, '..', '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const only = opt('only') ? new Set(opt('only').split(',')) : null;
const want = (name) => !only || only.has(name);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
const FX = resolve(opt('dir', join(tmpdir(), `lab-pipeline-${stamp}-${process.pid}`)));
if (existsSync(FX) && readdirSync(FX).length) { console.error(`lab-pipeline: ${FX} is not empty: this test only ever works in a new folder`); process.exit(2); }

let passed = 0, failed = 0;
const ok = (name, cond, detail = '') => { if (cond) { passed++; console.log(`ok   ${name}`); } else { failed++; console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); } };

// ---------------------------------------------------------------- the isolated world
for (const d of ['evidence/keep', 'runs/old-run/stills', 'coordination/locks', 'manifests', 'game-changed']) mkdirSync(join(FX, d), { recursive: true });
const put = (rel, data) => writeFileSync(join(FX, rel), data, { flag: 'wx' });
for (const n of [1, 2, 3]) put(`evidence/sentinel-${n}.bin`, randomBytes(4096));
put('evidence/keep/notes.txt', 'a file that was here before the harness ran\n');
put('runs/old-run/run.json', JSON.stringify({ verdict: 'PASS: an old run', class: 'pass', old: true }));
put('runs/old-run/report.md', '# an old report\n');
put('runs/old-run/video.mp4', randomBytes(20000));
put('runs/old-run/samples.json', '{"old":true}');
put('runs/old-run/stills/00000001.jpg', randomBytes(3000));
const walk = (dir, out = []) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
const snapshot = () => Object.fromEntries(walk(FX).map((p) => { const st = lstatSync(p); return [relative(FX, p), { sha: sha(readFileSync(p)), size: st.size, mtimeMs: st.mtimeMs, ino: st.ino }]; }));
const before = snapshot();
const protectedFiles = Object.keys(before); // every file made above
/** nothing that existed is gone or changed; returns a description of the first violation, or null */
let known = before;
function untouched(label) {
  const now = snapshot();
  for (const [p, was] of Object.entries(known)) {
    const is = now[p];
    if (!is) return `${label}: ${p} is GONE`;
    const growing = /\.log$/.test(p); // (a log may be appended to by the process still writing it; nothing else may change)
    if (!growing && (is.sha !== was.sha || is.mtimeMs !== was.mtimeMs || is.ino !== was.ino)) return `${label}: ${p} was changed`;
  }
  known = now;
  return null;
}

// a service that is none of the harness's business: a process of its own, on its own port
const bystander = spawn(process.execPath, [join(HERE, 'fixture/server.mjs'), join(FX, 'evidence')], { stdio: ['ignore', 'pipe', 'ignore'] });
const bystanderUrl = await new Promise((done, fail) => { let s = ''; bystander.stdout.on('data', (d) => { s += d; const m = /on (http:\/\/127\.0\.0\.1:\d+)/.exec(s); if (m) done(m[1]); }); bystander.on('exit', () => fail(new Error('the bystander service did not start'))); setTimeout(() => fail(new Error('the bystander service did not answer')), 10000); });
const bystanderPid = bystander.pid;
const bystanderServes = async () => { try { const r = await fetch(`${bystanderUrl}/sentinel-1.bin`); return sha(Buffer.from(await r.arrayBuffer())) === before['evidence/sentinel-1.bin'].sha; } catch { return false; } };
ok('a bystander service is up before anything runs', await bystanderServes());

// the fixture game, and a deliberately changed build of it (a marker in its compiled code; the marker is a random number and nothing else)
const game = await serve(join(HERE, 'fixture/game'));
const nonce = randomBytes(6).toString('hex');
const gameFiles = ['index.html', 'game.js'];
for (const f of gameFiles) { let text = readFileSync(join(HERE, 'fixture/game', f), 'utf8'); if (f === 'game.js') text = text.replace("const MARKER = 'fixture-build-0';", `const MARKER = 'fixture-build-${nonce}';`); put(`game-changed/${f}`, text); }
const changed = await serve(join(FX, 'game-changed'));
const manifestOf = (dir) => { const files = Object.fromEntries(gameFiles.map((f) => [f, sha(readFileSync(join(dir, f)))])); return { v: 2, made: new Date().toISOString(), git: null, layers: { game: { fp: sha(JSON.stringify(files)).slice(0, 16), n: 2, bytes: 0, files, from: null }, harness: { fp: 'fixture', n: 0, bytes: 0, files: {}, from: null, overlay: [], shadowed: [] } }, deps: null }; };
put('manifests/original.json', JSON.stringify(manifestOf(join(HERE, 'fixture/game'))));
put('manifests/changed.json', JSON.stringify(manifestOf(join(FX, 'game-changed'))));
ok('the changed build differs from the original in its compiled code', readFileSync(join(FX, 'game-changed/game.js'), 'utf8').includes(nonce) && sha(readFileSync(join(FX, 'game-changed/game.js'))) !== sha(readFileSync(join(HERE, 'fixture/game/game.js'))));
known = snapshot();

// ---------------------------------------------------------------- running the harness
const env = { ...process.env, LAB_FIXTURE_URL: game.url, TIDEWATER_COORDINATION: join(FX, 'coordination'), PLAYTEST_MIRROR: '0' };
for (const k of ['PLAYTEST_SOURCE_MANIFEST', 'PLAYTEST_GAME_DIR', 'PLAYTEST_SOURCE_TREE', 'PLAYTEST_SOURCE_LABEL', 'FLY_MIRROR', 'TIDEWATER_URL', 'FLY_URL']) delete env[k];
/** run a command to its end WITHOUT blocking this process (the fixture's servers live in it and must go on answering) */
const exec = (args, extraEnv = {}) => new Promise((done) => {
  const c = spawn(process.execPath, args, { cwd: REPO, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = []; c.stdout.on('data', (d) => log.push(d)); c.stderr.on('data', (d) => log.push(d));
  c.on('close', (status) => done({ status, text: Buffer.concat(log).toString() }));
});
async function play(name, args, { url = game.url, out = join(FX, 'runs', name) } = {}) {
  const r = await exec([join(PT, 'play.mjs'), 'fixture', '--no-inject', `--out=${out}`, ...args], { LAB_FIXTURE_URL: url });
  const text = r.text;
  const logFile = join(FX, 'runs', `${name}.log`);
  if (!existsSync(logFile)) writeFileSync(logFile, text, { flag: 'wx' });
  let run = null; try { run = JSON.parse(readFileSync(join(out, 'run.json'), 'utf8')); } catch { /* no record */ }
  const v = untouched(`after ${name}`); if (v && !firstViolation) firstViolation = v; // every file there before this run, of any earlier run too
  return { status: r.status, text, run, out, warns: (id) => !!(run && run.lab && run.lab.warnings.some((w) => w.id.startsWith(id))) };
}
let firstViolation = null;
const say = (x) => `exit ${x.status}${x.run ? `, ${x.run.class}: ${String(x.run.outcome).slice(0, 140)}` : `, no record: ${x.text.trim().split('\n').slice(-1)[0]?.slice(0, 160)}`}`;

if (want('clean')) {
  const x = await play('clean', ['--policy=lab-fx-swim', '--require=breach', `--manifest=${join(FX, 'manifests/original.json')}`]);
  ok('a clean run passes, and its exit status says so (0)', x.status === 0 && x.run && x.run.class === 'pass', say(x));
  ok('  the requirement is read from the game\'s own bus: a leap was counted', !!(x.run && x.run.required && x.run.required[0] && x.run.required[0].met), JSON.stringify(x.run && x.run.required));
  ok('  no warning sign is raised on a clean run', !!(x.run && x.run.lab && x.run.lab.warnings.length === 0), JSON.stringify(x.run && x.run.lab && x.run.lab.warnings.map((w) => w.id)));
  const cue = x.run && x.run.lab ? x.run.lab.responses.rows.find((r) => r.move === 'squat' && r.answer.startsWith('the cue')) : null;
  ok('  the squat is timed to its cue through the real pipeline (under 150 ms)', !!(cue && cue.answered >= 1 && cue.medianMs !== null && cue.medianMs < 150), JSON.stringify(cue));
  ok('  the served build was checked against the fingerprinted source, and matched', !!(x.run && x.run.served && x.run.served.verified === true && x.run.served.checked === 2), JSON.stringify(x.run && x.run.served));
  ok('  the page ran the original build (its compiled marker)', !!(x.run && x.run.analysis.score.build === 'fixture-build-0'), JSON.stringify(x.run && x.run.analysis.score));
  const c = x.run ? x.run.context : null;
  ok('  the record says how to play it again and in what conditions', !!(x.run && /play lab-fx-swim/.test(x.run.repro) && c && c.browser && c.where && c.input && c.expected && c.observed && Array.isArray(c.evidence)), JSON.stringify(c).slice(0, 200));
  ok('  a pass keeps its record and report (and not the bulky raw samples)', existsSync(join(x.out, 'report.md')) && existsSync(join(x.out, 'events.json')) && !existsSync(join(x.out, 'samples.json')));
}
if (want('no-cue')) {
  const x = await play('no-cue', ['--policy=lab-fx-swim', '--flags=fault=no-cue', '--fail-on=unanswered']);
  ok('PLANTED a squat is never answered with its cue → the report says so', x.warns('unanswered:squat'), say(x));
  ok('  and a step that does not accept that sign fails (exit 1)', x.status === 1 && x.run && x.run.class === 'fail', say(x));
  ok('  a failure keeps its raw samples', existsSync(join(x.out, 'samples.json')));
}
if (want('late-cue')) {
  const x = await play('late-cue', ['--policy=lab-fx-swim', '--flags=fault=late-cue', '--fail-on=slow']);
  ok('PLANTED the cue comes 400 ms after the squat → flagged as over 150 ms; the step fails (exit 1)', x.warns('slow:squat') && x.status === 1, `${say(x)} ${JSON.stringify(x.run && x.run.lab && x.run.lab.responses.rows.filter((r) => r.move === 'squat'))}`);
}
if (want('stuck')) {
  const x = await play('stuck', ['--policy=lab-fx-kick', '--flags=fault=stuck']);
  ok('PLANTED kicks are counted and the player goes nowhere → "working and going nowhere"; the run fails (exit 1)', x.warns('stuck:') && x.status === 1 && x.run.class === 'fail', say(x));
}
if (want('rest')) {
  const a = await play('outing-ok', ['--policy=lab-fx-outing', '--flags=outing=ok', '--require=outing-finished', '--fail-on=rest,peak,length,unfinished,unshown']);
  ok('a paced outing passes with no pacing warning (exit 0)', a.status === 0 && a.run && a.run.class === 'pass', `${say(a)} ${JSON.stringify(a.run && a.run.lab && a.run.lab.warnings.map((w) => w.id))}`);
  const b = await play('outing-short-rest', ['--policy=lab-fx-outing', '--flags=outing=short-rest', '--fail-on=rest']);
  ok('PLANTED a rest of 2 s where the event needs 6 → flagged; the step fails (exit 1)', b.warns('rest:') && b.status === 1, `${say(b)} ${JSON.stringify(b.run && b.run.lab && b.run.lab.warnings.map((w) => w.id))}`);
}
if (want('false-success')) {
  const x = await play('false-success', ['--policy=lab-fx-liar', '--flags=fault=no-air', '--require=breach']);
  ok('PLANTED a policy that says PASS when no leap happened → FALSE SUCCESS, a failure (exit 1)', x.status === 1 && x.run && x.run.class === 'fail' && /^FALSE SUCCESS/.test(x.run.outcome) && x.run.passed === false && /^PASS/.test(x.run.verdict), say(x));
  const y = await play('typo', ['--policy=lab-fx-swim', '--require=brech']);
  ok('a requirement the harness does not know is a failure, never a pass (exit 1)', y.status === 1 && y.run && y.run.class === 'fail', say(y));
}
if (want('classes')) {
  const m = await play('missing-policy', ['--policy=lab-fx-does-not-exist']);
  ok('a policy that is not in this tree is refused by name (exit 3), and no run folder is made', m.status === 3 && /no policy "lab-fx-does-not-exist"/.test(m.text) && !existsSync(m.out), `exit ${m.status}: ${m.text.trim().slice(0, 160)}`);
  const n = await play('no-verdict', ['--policy=lab-fx-mute']);
  ok('a run with no verdict is inconclusive (exit 4), never a pass', n.status === 4 && n.run && n.run.class === 'inconclusive' && n.run.passed === null, say(n));
  const t = await play('policy-throws', ['--policy=lab-fx-throws']);
  ok('a policy that broke is a harness failure (exit 6), not evidence about the game', t.status === 6 && t.run && t.run.class === 'harness' && /policy/.test(t.run.outcome), say(t));
}
if (want('build')) {
  const stale = await play('stale-server', ['--policy=lab-fx-swim', `--manifest=${join(FX, 'manifests/changed.json')}`]); // the server still serves the ORIGINAL; the CHANGED build is meant
  ok('a stale server (the old build served, a new one meant) is refused before anything is played (exit 5)', stale.status === 5 && stale.run && stale.run.class === 'environment' && stale.run.served.verified === false && stale.run.served.different.includes('game.js') && !existsSync(join(stale.out, 'report.md')), say(stale));
  const wrong = await play('changed-vs-old-fingerprint', ['--policy=lab-fx-swim', `--manifest=${join(FX, 'manifests/original.json')}`], { url: changed.url });
  ok('a changed build served against the old fingerprint is refused too (exit 5), and the changed file is named', wrong.status === 5 && wrong.run && wrong.run.served.differentCount === 1 && wrong.run.served.different[0] === 'game.js', say(wrong));
  const right = await play('changed-build', ['--policy=lab-fx-swim', `--manifest=${join(FX, 'manifests/changed.json')}`], { url: changed.url });
  ok('the deliberately changed build, when it is the meant one, is verified and played (exit 0)', right.status === 0 && right.run && right.run.served.verified === true, say(right));
  ok('  and the marker compiled into the changed build is what the page ran', !!(right.run && right.run.analysis.score.build === `fixture-build-${nonce}`), JSON.stringify(right.run && right.run.analysis.score));
  const loose = await play('unverified-allowed', ['--policy=lab-fx-swim', `--manifest=${join(FX, 'manifests/changed.json')}`, '--allow-unverified']);
  ok('played on purpose on an unverified build: the result is inconclusive (exit 4), never a pass', loose.status === 4 && loose.run && loose.run.class === 'inconclusive' && /UNVERIFIED/.test(loose.run.outcome), say(loose));
}
if (want('overwrite')) {
  const x = await play('into-old-run', ['--policy=lab-fx-swim'], { out: join(FX, 'runs', 'old-run') });
  ok('a run is refused a folder that already holds a run (exit 3)', x.status === 3 && /already holds a run/.test(x.text), `exit ${x.status}: ${x.text.trim().slice(0, 160)}`);
}
if (want('capture')) {
  const x = await play('captured', ['--policy=lab-fx-swim', '--capture', '--capture-max=8']);
  const video = join(x.out, 'video.mp4');
  ok('a captured run keeps its whole video', x.status === 0 && existsSync(video) && lstatSync(video).size > 20000 && x.run.kept.video === true, say(x));
  ok('  the capture stopped at its limit (8 s of a 19 s run)', !!(x.run && x.run.captureStats && x.run.captureStats.truncated === true && x.run.captureStats.seconds <= 8.5), JSON.stringify(x.run && x.run.captureStats));
  ok('  the looked-at pack is there, and the frames it was made from are kept', !!(x.run && x.run.pack && x.run.pack.contact && existsSync(join(x.out, x.run.pack.contact)) && existsSync(join(x.out, 'sheet-frames'))), JSON.stringify(x.run && x.run.pack));
  ok('  the video agrees with the record (the run-clock stamp read back from its own frames)', !!(x.run && x.run.footage && x.run.footage.verdict === 'agrees' && x.run.footage.read >= 6), JSON.stringify(x.run && x.run.footage).slice(0, 400));
  const videoSha = existsSync(video) ? sha(readFileSync(video)) : null;
  const again = await play('captured-again', ['--policy=lab-fx-swim', '--capture', '--capture-max=8'], { out: x.out });
  ok('  a second capture into the same folder is refused; the video is the same bytes', again.status === 3 && videoSha !== null && sha(readFileSync(video)) === videoSha, `exit ${again.status}`);
}
if (want('stills')) {
  const x = await play('stills', ['--policy=lab-fx-mute', '--stills=2']);
  const n = existsSync(join(x.out, 'stills')) ? readdirSync(join(x.out, 'stills')).filter((f) => f.endsWith('.jpg')).length : 0;
  ok('every still of a run is kept (one every two seconds)', n >= 3 && !!(x.run && x.run.stills && x.run.stills.taken === n), `${n} stills on disk; record says ${JSON.stringify(x.run && x.run.stills)}`);
}
if (want('scenario')) {
  const sdir = join(FX, 'runs', 'scenario');
  const scen = (extra = []) => exec([join(PT, 'scenario.mjs'), 'lab-fx', `--out=${sdir}`, ...extra]);
  const a = await scen();
  const table = existsSync(join(sdir, 'SCENARIO.md')) ? readFileSync(join(sdir, 'SCENARIO.md'), 'utf8') : '';
  const sum = existsSync(join(sdir, 'scenario.json')) ? JSON.parse(readFileSync(join(sdir, 'scenario.json'), 'utf8')) : null;
  const cls = sum ? Object.fromEntries(sum.steps.map((s) => [s.id, s.class])) : {};
  ok('a table tells apart a pass, a false success, a policy not in the tree and a run with no verdict', cls.swim === 'pass' && cls.liar === 'fail' && cls.missing === 'unavailable' && cls.mute === 'inconclusive', JSON.stringify(cls));
  ok('  the scenario\'s exit status is a failure (1), because one step failed', a.status === 1, `exit ${a.status}`);
  ok('  the table says which fact the bus did not show, and how to play each step again', /Required facts the game's own bus did not show/.test(table) && /To play one step again/.test(table) && /not in this tree/.test(table) && /Neither a pass nor a failure/.test(table));
  const firstTable = sha(readFileSync(join(sdir, 'SCENARIO.md')));
  const b = await scen(['--fresh', '--only=swim']);
  ok('played again, a step goes into a new folder and the table into a new file; the first of each is as it was', existsSync(join(sdir, 'swim~2', 'run.json')) && existsSync(join(sdir, 'swim', 'run.json')) && existsSync(join(sdir, 'SCENARIO-2.md')) && sha(readFileSync(join(sdir, 'SCENARIO.md'))) === firstTable, `exit ${b.status}: ${String(b.text).trim().split('\n').slice(-2).join(' | ').slice(0, 200)}`);
}

// ---------------------------------------------------------------- what must be exactly as it was
const violation = firstViolation ?? untouched('at the end');
ok('nothing that existed before or was written by a run has been removed or changed', violation === null, violation ?? '');
const after = snapshot();
ok('the sentinel files and the old run are byte for byte, date for date what they were', protectedFiles.every((p) => after[p] && after[p].sha === before[p].sha && after[p].mtimeMs === before[p].mtimeMs && after[p].ino === before[p].ino));
let alive = true; try { process.kill(bystanderPid, 0); } catch { alive = false; }
ok('the bystander service is still running under the same process id, serving the same bytes', alive && bystander.exitCode === null && await bystanderServes());
ok('every play slot taken in the fixture\'s own lock folder was given back', readdirSync(join(FX, 'coordination/locks')).length === 0, readdirSync(join(FX, 'coordination/locks')).join(' '));

// this call stops only what this call started: its own two servers and its own bystander process, by their own handles
await game.close(); await changed.close(); bystander.kill();
console.log(`\nlab-pipeline: ${passed} passed, ${failed} failed · everything it made is kept in ${FX} (${Object.keys(after).length} files; nothing was removed)`);
process.exit(failed ? 1 : 0);
