#!/usr/bin/env node
// lab-water — flight over open water as 18 Flight now holds it, flown by 18's own script and read by the lab
// (09 Playtest Lab, 2026-12-24). It replaces policies/lab-skim.mjs in the acceptance set.
//
// Why: lab-skim reads 18's `skim` piece of 2026-12-21 by the limits 18 proposed that day (never over 2.6 g, no
// damage, a dry near miss at a metre and a half, "alighting" never on the strip). 18 withdrew those on 2026-12-22
// (COORDINATION/REQUESTS.md, 18:24 EST): she is no longer let down to the crests and lifted off them, the behaviour
// is "open water", and the piece for it is `water`, flown from a real take-off (boarded, cast off, run, lifted off:
// nothing is placed). A check that still held the old limits would fail a correct build or pass a flight that never
// touched. lab-skim.mjs stays in the tree to read the flights of 2026-12-21 again; it is not an acceptance check.
//
//   node tools/playtest/policies/lab-water.mjs <which> <new or empty dir> <url> [--blue] [--film]
//
//   graze      the red M.33, 200 km/h, the Calm sea, the assistance on: 18's `water` piece. Judged by the lab: the
//              script raised no error; the water WAS touched (a flight with no contact is a failure whatever the
//              script says); every one of 18's own assertions held; nothing ended her in a phase that did not mean
//              to (`crashes[].meant`); the build says its open-water rule is on; the aircraft drawn is the file asked for
//   steps      the same sea and speed, 18's graded approach (`--variant=steps`): flying on from the gentle rings and
//              a wreck from the steepest, by 18's own assertions; the lab adds that a wreck happened only where meant
//   destroy    the ring left far under the horizon: a wreck that is MEANT must be a wreck (at least one crash, each meant)
//   without    `graze` with ?flyWithout=skim (the layer switched off): no contact, and 18's piece fails, as it must.
//              A CONTROL in the lab's table: it shows that the check can fail; it is not a test of anything
//
// The aircraft is the red M.33 (?m33Livery=porco-rosso, `--expectModel=m33-porco-rosso.glb`) unless --blue, which
// flies the M.33 a player is given with no flag in the address (`--expectModel=m33.glb`).
// The result is `<dir>/result.json` (`ok` and a `verdict` only when the flight was flown and read; `class`
// "unavailable" when the tree has no wt-trace.mjs or no water piece; "harness" when 18's script wrote no result: none
// of those is a pass). 18's own record, stills and films are in `<dir>/flight/`. Nothing of 18's is edited.
// What it cannot say: whether it is good to fly. And survival is asked only where 18 promises it (the Calm sea).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const has = (name) => process.argv.includes('--' + name);
const [which, dir, url] = args;
const PLANS = {
  graze: { extra: ['--variant=graze'], flags: [] },
  steps: { extra: ['--variant=steps'], flags: [] },
  destroy: { extra: ['--variant=destroy'], flags: [] },
  without: { extra: ['--variant=graze'], flags: ['flyWithout=skim'] },
};
if (!which || !PLANS[which] || !dir || !url) { console.error(`usage: lab-water.mjs <${Object.keys(PLANS).join('|')}> <new or empty dir> <url> [--blue] [--film]`); process.exit(2); }
const plan = PLANS[which], red = !has('blue');
const TRACE = fileURLToPath(new URL('./wt-trace.mjs', import.meta.url));
const flight = resolve(dir, 'flight');
mkdirSync(dir, { recursive: true });
const write = (result) => {
  const file = resolve(dir, 'result.json');
  if (existsSync(file)) { console.error(`lab-water: ${file} exists. A record is never written over: name a new folder.`); process.exit(2); }
  writeFileSync(file, JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[lab-water] ${result.verdict ?? result.outcome}`);
  for (const c of result.checks ?? []) console.log(`  ${c.judged ? (c.ok ? 'yes ' : 'NO  ') : 'note'} ${c.name}: ${c.text}`);
  process.exit(result.ok === true ? 0 : result.ok === false ? 1 : result.class === 'unavailable' ? 4 : 6);
};
const base = { readBy: 'lab-water', which, url, flight: 'flight/' };
if (!existsSync(TRACE)) write({ ...base, class: 'unavailable', outcome: 'not in this build: tools/playtest/policies/wt-trace.mjs (18 Flight) is not in this tree' });
if (!/cfg\.piece === 'water'/.test(readFileSync(TRACE, 'utf8'))) write({ ...base, class: 'unavailable', outcome: "not in this build: this tree's wt-trace.mjs has no water piece (18 Flight's open water is from d0f82e80 on)" });
if (existsSync(flight)) { console.error(`lab-water: ${flight} exists. A flight is never written over: name a new folder.`); process.exit(2); }

const flags = [...plan.flags, ...(red ? ['m33Livery=porco-rosso'] : [])];
const cmd = [TRACE, flight, url, 'm33', 'arcade', 'water', '--cadence=60', '--kmh=200', '--sea=calm', '--stills', ...plan.extra, ...(red ? ['--expectModel=m33-porco-rosso.glb'] : ['--expectModel=m33.glb']), ...(has('film') ? ['--film=chase,side'] : []), ...(flags.length ? [`--flags=${flags.join('&')}`] : [])];
const again = `node tools/playtest/policies/lab-water.mjs ${which} <new dir> <url>${red ? '' : ' --blue'}${has('film') ? ' --film' : ''}`;
const t0 = Date.now();
console.log(`[lab-water] node ${cmd.map((c) => (c === TRACE ? 'tools/playtest/policies/wt-trace.mjs' : c)).join(' ')}`);
const ran = spawnSync(process.execPath, cmd, { stdio: 'inherit', env: process.env });
const seconds = Math.round((Date.now() - t0) / 1000);
let R = null;
try { R = JSON.parse(readFileSync(resolve(flight, 'result.json'), 'utf8')); } catch { /* none */ }
if (!R) write({ ...base, class: 'harness', outcome: `18's wt-trace.mjs wrote no result (exit ${ran.status}${ran.signal ? `, signal ${ran.signal}` : ''}, ${seconds} s)`, repro: again });
if (R.error || !R.water) write({ ...base, class: 'harness', outcome: `18's wt-trace.mjs did not finish the water piece: ${R.error ?? 'no water part in its result'}`, errors: R.errors ?? [], missing: R.missing ?? [], repro: again, script: { exit: ran.status, seconds } });

// ---- the lab's reading of 18's record
const W = R.water, checks = [];
const judge = (name, ok, text) => checks.push({ name, ok: !!ok, text, judged: true });
const note = (name, text) => checks.push({ name, ok: true, text, judged: false });
const asserts = W.asserts ?? [], bad = asserts.filter((a) => !a.ok), contacts = W.contacts ?? [], crashes = W.crashes ?? [], unmeant = crashes.filter((c) => !c.meant && c.expect !== 'either');
const S = W.setup ?? {};
// (18's script counts every error the page threw during the flight as its own failure. They are sorted here by what
// they say, so that a table tells a fault of the flight from another owner's line throwing under it.)
{
  const errs = R.errors ?? [], kinds = [...new Set(errs.map((e) => String(e).slice(0, 120)))];
  // 07's interface, host.ts onPageKey (found 2026-12-25 on candidate A): a key event whose target is not an element
  // (18's script and the lab's own keys are dispatched on the window) is asked for `.closest`. A person's key always
  // has an element for its target, so no player can cause it; the key still reaches the game.
  const scripted = errs.filter((e) => /closest is not a function/.test(String(e))).length;
  // (the control is about one thing, that the gate fails with the layer off: what the page threw is reported there, not judged)
  (which === 'without' ? (name, ok, text) => note(`${name} (reported: this is a control)`, text) : judge)('the page threw nothing during the flight', errs.length === 0, errs.length ? `${errs.length} error(s) of ${kinds.length} kind(s): ${kinds.slice(0, 3).join(' | ')}${scripted ? ` · ${scripted} of them are the interface's key handler asked about a key that came from no element (07's \`astra-ui/host.ts\`, onPageKey: only a scripted key does that, a person's cannot; the key still reached the game)` : ''}` : 'none');
}
note('what was flown', `profile ${S.profile ?? '?'}, preset ${S.preset ?? '?'}, ${S.kmh ?? '?'} km/h, variant ${S.variant ?? '?'}, the assistance ${S.groundAssist ? 'on' : 'off'}, stall ${S.stallKmh ?? '?'} km/h, the sea ${JSON.stringify(S.sea ?? null)}; what 18 promises here: ${JSON.stringify(S.promised ?? null).slice(0, 220)}`);
if (which === 'without') {
  judge('the build says its open-water rule is off', S.openWaterRule === false, `openWaterRule ${S.openWaterRule}`);
  judge('no contact with the water at all', contacts.length === 0, `${contacts.length} contact(s)`);
  judge('18\'s own piece fails, as it must with the layer off', R.ok === false && bad.length > 0, `its result: ok ${R.ok}; assertions failed: ${bad.map((a) => a.name).slice(0, 4).join(' | ') || 'none'}`);
} else {
  judge('the build says its open-water rule is on', S.openWaterRule === true, `openWaterRule ${S.openWaterRule}`);
  judge('the water was touched (a flight with no contact is not a flight over water)', contacts.length >= 1, `${contacts.length} contact(s)${contacts.length ? `; the first: ${JSON.stringify(contacts[0]).slice(0, 260)}` : ''}`);
  judge('every one of 18\'s own assertions held', asserts.length > 1 && bad.length === 0, bad.length ? `${bad.length} of ${asserts.length} failed: ${bad.map((a) => a.name).slice(0, 5).join(' | ')}` : `${asserts.length} of ${asserts.length}`);
  if (which === 'destroy') judge('a wreck that was meant is a wreck', crashes.length >= 1 && unmeant.length === 0, `${crashes.length} ending(s): ${crashes.map((c) => `${c.phase} (${c.meant ? 'meant' : c.expect === 'either' ? 'either' : 'NOT meant'}: ${c.cause})`).join('; ') || 'none'}`);
  else judge('nothing ended her in a phase that did not mean to', unmeant.length === 0, crashes.length ? crashes.map((c) => `${c.phase} at ${c.t} s (${c.meant ? 'meant' : c.expect === 'either' ? 'either: the sea decides' : 'NOT meant'}: ${c.cause})`).join('; ') : 'no ending at all');
  if (R.model) judge(`the aircraft drawn is ${R.model.expected}`, R.model.ok === true, `the page asked for: ${(R.model.asked ?? []).join(', ') || 'no aircraft file'}`);
  else judge('the aircraft drawn is the file asked for', false, '18\'s script recorded no model check (was --expectModel given?)');
  if (R.picture) note('the picture (18\'s reading, reported)', JSON.stringify(R.picture).slice(0, 240));
}
const failed = checks.filter((c) => c.judged && !c.ok);
write({ ...base, at: new Date().toISOString(), ok: failed.length === 0, verdict: failed.length ? `FAIL: ${failed.map((c) => c.name).join('; ')}`.slice(0, 500) : which === 'without' ? 'PASS (as a control): with the layer off there is no contact and 18\'s piece fails' : `PASS: ${checks.filter((c) => c.judged).length} checks; ${contacts.length} contact(s) with the water, ${asserts.length} of 18's assertions held`,
  checks, contacts: contacts.length, crashes, asserts: asserts.map((a) => ({ name: a.name, ok: a.ok })), setup: S, script: { exit: ran.status, seconds, ok: R.ok ?? null, failed: R.failed ?? [] }, repro: again });
