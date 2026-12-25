#!/usr/bin/env node
// scenario.mjs — a named suite: several policies and personas, played one after another, and ONE
// table at the end (09 Playtest Lab; the scenarios are the package's GAMEPLAY_VALIDATION.md).
//
//   node tools/playtest/scenario.mjs <name> [--out=<dir>] [--only=<step>[,<step>]] [--fresh] [--capture]
//        [--flags=<url query added to every step>] [--scale=<0..1: shorten every step>] [--jobs=1|2] [--dry]
//        [--world=archipelago|legacy]  the world this table is OF: handed to the steps (a step that can read which world
//                                      the page built is held to it), written in the table and its record
//   node tools/playtest/scenario.mjs --list
//
// On the box (where play belongs): tools/playtest/box.sh scenario <name> [options …]
//
// A scenario is a file in tools/playtest/scenarios/. It lists steps (a policy, a persona, flags, a
// date) and says how to read the results. It runs whatever policies exist IN THIS TREE: a step
// whose policy file is not here is not an error, it is reported plainly as "not run: its owner has
// not landed" (owners' policies arrive when their branches are merged, or in a trial tree made by
// `box.sh trial <branch>`).
//
// Each step is one `play.mjs` run in its own folder under <out>; each takes a play slot and waits
// for one. A step that already has a result is kept, so the same command picks a scenario up
// where it stopped. NOTHING IS DELETED OR OVERWRITTEN: a step that is played again (--fresh, or
// because its folder holds a run that never finished) is played into a new folder beside the old
// one (<step>~2, <step>~3 …), and the table says which folder it read. The table itself is written
// as SCENARIO.md the first time and SCENARIO-2.md, -3 … after that (scenario.json likewise): the
// highest number is the latest. Nothing is captured unless a step asks or --capture is given.
//
// The exit status: 0 every step passed and every check held · 1 a step failed or a check did not
// hold · 4 nothing failed, but something was not run or gave no verdict, or one of the scenario's own
// checks could not be judged (inconclusive: never a pass).
//
// What a scenario's PASS means: the synthetic players did the things and the numbers are inside the
// limits. It never means the game is enjoyable; SCENARIO.md says so at the bottom, every time.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostname } from 'node:os';
import { verifyServed, servedLine } from './lib/served.mjs';
// the table-writer breaking is the HARNESS breaking (exit 6), never "a step failed" (exit 1, which is what Node gives an
// uncaught error by itself: on 2026-12-21 focus-skim-01 ended "exit 1" for that reason with one real failure beside it)
for (const kind of ['uncaughtException', 'unhandledRejection']) process.on(kind, (e) => { console.error(`scenario.mjs: the harness broke (${kind}): ${e && e.stack ? e.stack : e}`); process.exit(6); });

const PT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(PT, '..', '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const SCEN = resolve(PT, 'scenarios');
const names = () => readdirSync(SCEN).filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).map((f) => f.replace(/\.mjs$/, '')).sort();

if (flag('list') || !argv.find((a) => !a.startsWith('--'))) {
  console.log('scenarios (tools/playtest/scenarios/):');
  for (const n of names()) { const s = (await import(resolve(SCEN, `${n}.mjs`))).default; console.log(`  ${n.padEnd(18)} ${s.title}: ${s.asks}`); }
  process.exit(flag('list') ? 0 : 2);
}
const name = argv.find((a) => !a.startsWith('--'));
if (!existsSync(resolve(SCEN, `${name}.mjs`))) { console.error(`scenario.mjs: no scenario "${name}". Have: ${names().join(', ')}`); process.exit(2); }
const scen = (await import(resolve(SCEN, `${name}.mjs`))).default;
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('out', resolve(REPO, '.local', 'playtest', `scenario-${name}-${stamp}`)));
mkdirSync(outDir, { recursive: true });
const only = opt('only') ? new Set(opt('only').split(',')) : null;
const scale = Math.min(1, Math.max(0.05, Number(opt('scale', '1'))));
const jobs = Math.max(1, Math.min(2, Number(opt('jobs', '1'))));
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const have = (policy) => existsSync(resolve(PT, 'policies', `${policy}.mjs`));
const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const tree = process.env.PLAYTEST_SOURCE_LABEL ?? null; // what box.sh fingerprinted (each step's own record says what was served)

// which build: checked ONCE for the whole table before anything is played (each play.mjs step checks again for itself;
// an owner's own script does not, so this is what vouches for a script step)
let servedAll = null;
if (process.env.PLAYTEST_SOURCE_MANIFEST && process.env.TIDEWATER_URL && !scen.game && !flag('dry')) {
  servedAll = await verifyServed({ url: process.env.TIDEWATER_URL, manifest: process.env.PLAYTEST_SOURCE_MANIFEST }).catch((e) => ({ verified: false, asked: 0, differentCount: 0, unreadableCount: 1, different: [], unreadable: [String(e.message || e)] }));
  if (!servedAll.verified && !flag('allow-unverified')) { console.error(`scenario.mjs: refused: ${servedLine(servedAll)}`); process.exit(5); }
}
const steps = (typeof scen.steps === 'function' ? scen.steps({ have, where, flags: opt('flags', ''), world: opt('world', null) }) : scen.steps).filter((s) => !only || only.has(s.id));
if (!steps.length) { console.error(`scenario.mjs: no step of "${name}" matches --only=${opt('only')}`); process.exit(2); }

// ---------------------------------------------------------------- play the steps
/** the folders a step has been played into, oldest first: <id>, <id>~2, <id>~3 … */
const foldersOf = (id) => { const out = []; if (existsSync(resolve(outDir, id))) out.push(id); for (let n = 2; n < 100; n++) { if (existsSync(resolve(outDir, `${id}~${n}`))) out.push(`${id}~${n}`); else if (n > 2 && !existsSync(resolve(outDir, `${id}~${n + 1}`))) break; } return out; };
const recordIn = (folder) => read(resolve(outDir, folder, 'run.json')) || read(resolve(outDir, folder, 'result.json'));
const hasResult = (j) => !!j && (j.verdict !== undefined || j.ok !== undefined || j.class !== undefined);

function playStep(step) {
  return new Promise((done) => {
    const missing = step.script ? (existsSync(resolve(PT, step.script)) ? null : step.script) : (have(step.policy) ? null : `policies/${step.policy}.mjs`);
    if (missing) return done({ step, state: 'not run', why: `\`tools/playtest/${missing}\` is not in this tree (its owner has not landed here)`, cls: 'unavailable' });
    if (step.skip) return done({ step, state: 'not run', why: step.skip, cls: 'unavailable' });
    // what is already there: the latest folder with a result is kept (unless --fresh); nothing is ever written over
    const folders = foldersOf(step.id);
    const latest = [...folders].reverse().find((f) => hasResult(recordIn(f)));
    if (latest && !flag('fresh')) return done({ step, state: 'kept', run: recordIn(latest), dir: resolve(outDir, latest), folder: latest, earlier: folders.filter((f) => f !== latest) });
    if (flag('dry')) return done({ step, state: 'not run', why: '--dry', cls: 'inconclusive' });
    const folder = folders.length ? `${step.id}~${folders.length + 1}` : step.id;
    const dir = resolve(outDir, folder);
    mkdirSync(dir, { recursive: true });
    let cmd;
    if (step.script) cmd = ['node', resolve(PT, step.script), ...(step.args ? step.args({ dir, url: process.env.TIDEWATER_URL ?? '' }) : [dir])];
    else {
      const seconds = step.seconds ? Math.max(20, Math.round(step.seconds * scale)) : null;
      const flags = [step.flags ?? '', opt('flags', '')].filter(Boolean).join('&');
      cmd = ['node', resolve(PT, 'play.mjs'), scen.game ?? 'tidewater', `--policy=${step.policy}`, `--out=${dir}`];
      if (step.inject !== false) cmd.push('--inject');
      if (step.persona) cmd.push(`--persona=${step.persona}`);
      if (seconds) cmd.push(`--seconds=${seconds}`);
      if (flags) cmd.push(`--flags=${flags}`);
      if (step.date) cmd.push(`--date=${step.date}`);
      if (step.stills) cmd.push(`--stills=${step.stills}`);
      if (step.capture || flag('capture')) cmd.push('--capture');
      if (step.sampleEvery) cmd.push(`--sample-every=${step.sampleEvery}`);
      if (step.requires && step.requires.length) cmd.push(`--require=${step.requires.join(',')}`);
      if (step.body) cmd.push(`--body=${JSON.stringify(step.body)}`);
      for (const x of step.options ?? []) cmd.push(x);
    }
    const t0 = Date.now();
    console.log(`[scenario] ${step.id}: ${step.script ? step.script : step.policy}${step.persona ? ` as ${step.persona}` : ''}${step.date ? ` on ${step.date}` : ''}${folder !== step.id ? ` (into ${folder}: the earlier folder is kept)` : ''} …`);
    const log = [];
    const child = spawn(cmd[0], cmd.slice(1), { cwd: REPO, env: { ...process.env, ...(step.env ?? {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => log.push(d)); child.stderr.on('data', (d) => log.push(d));
    child.on('close', (code) => {
      const text = Buffer.concat(log).toString();
      const logFile = resolve(outDir, `${folder}.log`);
      if (!existsSync(logFile)) writeFileSync(logFile, text);
      const run = recordIn(folder);
      console.log(`[scenario] ${step.id}: ${run ? (run.class ? `${run.class.toUpperCase()}: ${String(run.outcome ?? run.verdict).slice(0, 110)}` : run.verdict ?? (run.ok === undefined ? 'no verdict' : run.ok ? 'ok' : 'not ok')) : `no record (exit ${code}): ${text.trim().split('\n').slice(-1)[0] ?? ''}`} (${Math.round((Date.now() - t0) / 1000)} s, exit ${code})`);
      done(run ? { step, state: 'played', run, dir, folder, code, earlier: folders } : { step, state: 'failed to run', why: (text.trim().split('\n').slice(-2).join(' ') || `exit ${code}`).slice(0, 300), code, cls: code === 3 || code === 5 ? 'environment' : 'harness', folder });
    });
  });
}
const results = new Array(steps.length);
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => { for (;;) { const i = next++; if (i >= steps.length) return; results[i] = await playStep(steps[i]); } }));

// ---------------------------------------------------------------- read them
const R = results.map((x) => {
  // (the lab's judgement is an object with its warnings; a script's own result may use the name `lab` for something else:
  // on 2026-12-21 the lab's own lab-skim.mjs did, and the table of focus-skim-01 could not be written)
  const run = x.run ?? null, lab = run && run.lab && typeof run.lab === 'object' && Array.isArray(run.lab.warnings) ? run.lab : null;
  // (a run that shared the graphics card: its frame time changing over the run is another game's doing, and its response
  // times are a frame or two late: neither is a finding.
  // The judge says so itself now; this keeps a table made from older records to the same rule.)
  if (lab && run.pressure && run.pressure.includes('shared')) lab.warnings = lab.warnings.filter((w) => w.id !== 'creep' && w.id !== 'memory' && !w.id.startsWith('slow:'));
  const verdict = !run ? null : run.verdict !== undefined ? run.verdict : run.ok === undefined ? null : run.ok ? 'PASS' : 'FAIL';
  // (a script's own result.json: `ok`, or failing that a verdict that says PASS or FAIL in so many words)
  let passed = !run ? null : run.passed !== undefined ? run.passed : run.ok !== undefined ? !!run.ok : typeof run.verdict === 'string' && /^PASS/.test(run.verdict) ? true : typeof run.verdict === 'string' && /^(FAIL|STOPPED)/.test(run.verdict) ? false : null;
  // the run's class (pass, fail, harness, environment, unavailable, inconclusive). A record from before classes existed,
  // or a script's own result.json, is classed from its verdict; no verdict is inconclusive, never a pass.
  let cls = x.cls ?? (run && run.class ? run.class : !run ? 'harness' : passed === true ? 'pass' : passed === false ? 'fail' : 'inconclusive');
  // a script's own result (18's wt-fly.mjs): an arrival the game judged hard is a failure whatever `ok` says
  if (run && run.arrival && run.arrival.hard === true && cls === 'pass') { cls = 'fail'; passed = false; }
  if (cls !== 'pass' && passed === true) passed = false;
  // A CONTROL (2026-12-21): a step that is there to show the OLD behaviour beside the new (the same route with the new
  // layer switched off). It is expected to end as `control.expect` says (a failure, usually). When it does, it is
  // neither a failure nor a pass of anything, and is counted as neither; when it does not, the comparison shows
  // nothing and the table is unsettled. A control is never a positive test of the feature.
  let control = null;
  if (x.step.control && run) { const want = x.step.control.expect ?? 'fail'; control = { want, got: cls, as: x.step.control.says ?? 'the old behaviour' }; cls = cls === want ? 'control' : 'control-unexpected'; }
  let expect = null;
  if (run && x.step.expect) { try { expect = x.step.expect(run, lab, { dir: x.dir, read: (name) => read(resolve(x.dir, name)) }); } catch (e) { expect = { ok: false, text: `the step's own check threw: ${String(e.message || e)}` }; } }
  return { control, id: x.step.id, step: x.step, state: x.state, why: x.why ?? (run && run.class && run.class !== 'pass' && run.class !== 'fail' ? run.outcome : null), run, lab, verdict, passed, cls, expect, dir: x.dir ?? null, folder: x.folder ?? null, earlier: x.earlier ?? [] };
});
const byId = Object.fromEntries(R.map((x) => [x.id, x]));
let checks = [];
if (scen.checks) { try { checks = scen.checks({ byId, runs: R }) || []; } catch (e) { checks = [{ ok: false, text: `the scenario's checks threw: ${String(e && e.stack ? e.stack.split('\n').slice(0, 2).join(' ') : e)}` }]; } }

const cols = scen.columns ?? [];
const cell = (f, x) => { try { const v = f(x.run, x.lab, x); return v === null || v === undefined || v === '' ? '—' : String(v).replace(/\|/g, '/'); } catch { return '?'; } };
const fps = (x) => (x.run && x.run.analysis && x.run.analysis.frame ? `${x.run.analysis.frame.fps}${x.run.where && x.run.where !== 'mac' ? ` (${x.run.where})` : ''}${x.run.pressure && x.run.pressure.length ? '*' : ''}` : '—');
const M = [];
M.push(`# Scenario: ${scen.title}`, '');
M.push(`**What it is for:** ${scen.asks}`, '');
M.push(`- Played ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC on ${where === 'mac' ? 'the Mac' : where === 'box' ? 'the box (frame rates there are the box\'s, never the game\'s)' : where}${tree ? ` · tree: ${tree}` : ''}`);
if (servedAll) M.push(`- Build served, checked before the first step: ${servedLine(servedAll)}`);
if (opt('world')) M.push(`- World this table is of (--world=): **${opt('world')}**${opt('flags') ? ` · flags given to every step: \`${opt('flags')}\`` : ''}`);
M.push(`- ${R.filter((x) => x.run).length} of ${R.length} steps have a result; ${R.filter((x) => x.state === 'not run').length} could not be run${scale < 1 ? ` · every step shortened to ${Math.round(scale * 100)} % of its length` : ''}`, '');
M.push(`| Step | Policy | Persona | Result | Played s | ${cols.map((c) => c.title).join(' | ')}${cols.length ? ' | ' : ''}Warning signs | Frames a second | Build served |`);
M.push(`|---|---|---|---|---|${cols.map(() => '---|').join('')}---|---|---|`);
const RESULT = { pass: 'PASS', fail: '**FAIL**', harness: '**harness failed**', environment: 'not played: environment', unavailable: 'not in this build', inconclusive: 'inconclusive', control: 'control: behaved as the old build does (not a test of the new)', 'control-unexpected': '**control did NOT behave as the old build does**' };
const servedCell = (x) => (!x.run ? '—' : !x.run.served && servedAll && x.step.script ? (servedAll.verified ? `verified ${servedAll.sha} (for the table)` : '**NOT the meant build**') : `${x.run.served ? (x.run.served.verified ? `verified ${x.run.served.sha}` : '**NOT the meant build**') : 'not checked'}${x.run.footage ? ` · video ${x.run.footage.verdict === 'agrees' ? 'agrees with the record' : `**${x.run.footage.verdict}**`}` : ''}`);
for (const x of R) {
  const res = x.state === 'not run' && x.cls === 'unavailable' ? 'not in this tree' : x.state === 'not run' ? 'not run' : RESULT[x.cls] ?? x.cls;
  M.push(`| ${x.id} | ${x.step.script ? x.step.script.replace(/^policies\//, '') : x.step.policy} | ${x.run && x.run.persona ? x.run.persona.spec : x.step.persona ?? (x.step.says ?? 'the policy\'s own')} | ${res}${x.expect ? (x.expect.ok ? '' : ' · **check failed**') : ''} | ${x.run && x.run.analysis ? x.run.analysis.durationS : '—'} | ${cols.map((c) => cell(c.value, x)).join(' | ')}${cols.length ? ' | ' : ''}${x.lab ? x.lab.warnings.length : '—'} | ${fps(x)} | ${servedCell(x)} |`);
}
M.push('', '`*` after a frame rate: the run was taken under pressure (shared, captured, stills). A frame rate with a machine\'s name is that machine\'s.', '');
if (checks.length) {
  M.push('## What the scenario checks');
  for (const c of checks) M.push(`- ${c.ok === true ? 'yes' : c.ok === false ? '**NO**' : 'could not be judged'}: ${c.text}`);
  M.push('');
}
const stepChecks = R.filter((x) => x.expect);
if (stepChecks.length) { M.push('## Each step\'s own check'); for (const x of stepChecks) M.push(`- ${x.id}: ${x.expect.ok ? 'yes' : '**NO**'}: ${x.expect.text}`); M.push(''); }
const verdicts = R.filter((x) => x.run && x.verdict);
if (verdicts.length) { M.push('## What each policy said'); for (const x of verdicts) M.push(`- ${x.id}: ${x.verdict}`); M.push(''); }
const warned = R.filter((x) => x.lab && x.lab.warnings.length);
if (warned.length) { M.push('## Warning signs raised'); for (const x of warned) for (const w of x.lab.warnings) M.push(`- ${x.id}: ${w.text} _(${w.question})_`); M.push(''); }
const notRun = R.filter((x) => x.state === 'not run' || x.state === 'failed to run');
if (notRun.length) { M.push('## What could not be run, and why'); for (const x of notRun) M.push(`- ${x.id} (${x.step.script ?? x.step.policy}${x.step.persona ? ` as ${x.step.persona}` : ''}): ${x.why}`); M.push(''); }
const unsettled = R.filter((x) => x.run && !['pass', 'fail', 'control'].includes(x.cls));
const controls = R.filter((x) => x.control);
if (controls.length) { M.push('## Controls (the old behaviour, shown beside the new; never counted as a pass or a failure of the feature)'); for (const x of controls) M.push(`- ${x.id}: ${x.control.as}: expected "${x.control.want}", got "${x.control.got}"${x.cls === 'control' ? '' : ' — **the comparison shows nothing**'}: ${String(x.run.outcome ?? x.verdict ?? '').slice(0, 200)}`); M.push(''); }
if (unsettled.length) { M.push('## Neither a pass nor a failure'); for (const x of unsettled) M.push(`- ${x.id}: ${x.cls}: ${x.run.outcome ?? x.verdict ?? 'no verdict'}`); M.push(''); }
const falseOk = R.filter((x) => x.run && x.run.required && x.run.required.some((q) => !q.met));
if (falseOk.length) { M.push('## Required facts the game\'s own bus did not show'); for (const x of falseOk) for (const q of x.run.required.filter((r) => !r.met)) M.push(`- ${x.id}: ${q.fact}: ${q.why}`); M.push(''); }
const again = R.filter((x) => x.run && x.run.repro);
if (again.length) { M.push('## To play one step again (one line each)'); for (const x of again) M.push(`- ${x.id} (${x.cls}): \`${x.run.repro}\``); M.push(''); }
const replayed = R.filter((x) => x.earlier && x.earlier.length && x.folder);
if (replayed.length) { M.push('## Steps played more than once (every folder is kept; the table reads the last)'); for (const x of replayed) M.push(`- ${x.id}: read \`${x.folder}\`; earlier: ${x.earlier.filter((f) => f !== x.folder).map((f) => `\`${f}\``).join(', ')}`); M.push(''); }
if (scen.notes) M.push('## Notes', ...scen.notes.map((n) => `- ${n}`), '');
M.push('_A PASS here means synthetic players did these things and the numbers are inside their limits. It does not mean the game is enjoyable, comfortable or worth returning to: only a person can say that._');
const nth = (() => { if (!existsSync(resolve(outDir, 'SCENARIO.md'))) return ''; for (let n = 2; ; n++) if (!existsSync(resolve(outDir, `SCENARIO-${n}.md`))) return `-${n}`; })();
writeFileSync(resolve(outDir, `SCENARIO${nth}.md`), M.join('\n') + '\n', { flag: 'wx' });
const failedSteps = R.filter((x) => x.cls === 'fail' || x.cls === 'harness' || (x.expect && !x.expect.ok));
const inconclusive = R.filter((x) => !failedSteps.includes(x) && x.cls !== 'pass' && x.cls !== 'control');
const failedChecks = checks.filter((c) => c.ok === false);
// (2026-12-25: a scenario's own check that could not be judged leaves the table unsettled, as an unjudged step does)
const openChecks = checks.filter((c) => c.ok !== true && c.ok !== false);
const summary = { scenario: name, title: scen.title, where, tree, world: opt('world', null), flags: opt('flags', '') || null, served: servedAll ? { verified: servedAll.verified, sha: servedAll.sha, expected: servedAll.expected, checked: servedAll.checked, game: servedAll.game } : null, at: new Date().toISOString(), steps: R.map((x) => ({ id: x.id, policy: x.step.policy ?? x.step.script, persona: x.run && x.run.persona ? x.run.persona.spec : x.step.persona ?? null, state: x.state, class: x.cls, folder: x.folder, why: x.why, verdict: x.verdict, passed: x.passed, expect: x.expect, repro: x.run ? x.run.repro ?? null : null, served: x.run && x.run.served ? { verified: x.run.served.verified, sha: x.run.served.sha } : null, source: x.run ? x.run.source ?? null : null, world: x.run && x.run.world ? x.run.world.id ?? null : null, route: x.run ? x.run.route ?? null : null, warnings: x.lab ? x.lab.warnings.map((w) => w.text) : [], playedS: x.run && x.run.analysis ? x.run.analysis.durationS : null, fps: x.run && x.run.analysis && x.run.analysis.frame ? x.run.analysis.frame.fps : null, pressure: x.run ? x.run.pressure ?? [] : [], columns: Object.fromEntries(cols.map((c) => [c.title, cell(c.value, x)])) })), checks,
  ok: failedSteps.length === 0 && failedChecks.length === 0 && inconclusive.length === 0 && openChecks.length === 0, openChecks: openChecks.length, failed: failedSteps.length, inconclusive: inconclusive.length, played: R.filter((x) => x.run).length, notRun: notRun.length };
writeFileSync(resolve(outDir, `scenario${nth}.json`), JSON.stringify(summary, null, 1), { flag: 'wx' });

console.log(`\n${scen.title}: ${summary.played} of ${R.length} steps played${notRun.length ? `, ${notRun.length} not run` : ''} · ${failedSteps.length} failed · ${failedChecks.length} of ${checks.length} scenario checks failed · ${R.reduce((n, x) => n + (x.lab ? x.lab.warnings.length : 0), 0)} warning signs`);
for (const x of R) console.log(`  ${(x.state === 'not run' ? 'not run' : x.cls === 'pass' ? 'PASS' : x.cls === 'fail' ? 'FAIL' : x.cls === 'harness' ? 'ERROR' : x.cls === 'control' ? 'control' : x.cls).padEnd(12)} ${x.id}${x.cls !== 'pass' && x.cls !== 'fail' && x.why ? `: ${String(x.why).slice(0, 160)}` : ''}`);
for (const c of checks) console.log(`  ${c.ok === true ? 'yes' : c.ok === false ? 'NO ' : '?  '}      ${c.text}`);
console.log(`  ${resolve(outDir, `SCENARIO${nth}.md`)}`);
// 0 everything passed · 1 something failed · 4 nothing failed but something is not settled (never reported as a pass)
process.exit(failedSteps.length || failedChecks.length ? 1 : inconclusive.length || openChecks.length ? 4 : 0);
