#!/usr/bin/env node
// lab-skim — the skim of 18 Flight (2026-12-21), flown by 18's own script and read by the lab (09 Playtest Lab).
//
// 18's brief: brush the water at speed in the M.33, leave a wake and pull away, with ordinary Mouse Aim and the
// ground assistance on. Faster than the speed she may alight at, a gentle touch is a push and a drag, not 04's
// arrival. 18's script `wt-trace.mjs … skim` flies it on a frame clock of its own (the page loaded with ?bench:
// the same hand, frame for frame, on any machine), and says `ok` when nothing threw and nothing was damaged.
// That is not a verdict on a skim: a flight that never touched the water is "ok", and one that is MEANT to end
// in the sea is "not ok". So this script flies 18's, unchanged, into `<dir>/flight/`, and judges its record by
// the limits 18 proposed in COORDINATION/REQUESTS.md (2026-12-21 16:49 EST). Nothing of 18's is edited.
//
//   node tools/playtest/policies/lab-skim.mjs <which> <new or empty dir> <url> [--red] [--film]
//   node tools/playtest/policies/lab-skim.mjs <which> <new or empty dir> --read=<a folder wt-trace.mjs already wrote>
//        (flies nothing: reads a flight already flown, 18's own evidence for one, by the same limits)
//
//   skim           200 and 280 km/h on the Calm sea, the assistance on. At every named moment of both passes she
//                  is still flying (`mode` air); no craft:alight, craft:takeoff or craft:mishap on the bus; 04's
//                  stats do not move; at least one contact; never over 2.6 g; no damage; and the build says its
//                  skim is on. A pass with no contact is a FAILURE here (a miss is not a skim)
//   dive           280 km/h: the assistance off and a ten-degree dive into the sea: a mishap (04's rule, as it
//                  always was). The gentle touch with the assistance off is reported, not judged
//   without        the same build with ?flyWithout=skim (the layer as it was): no contact at all and her keel
//                  never under 1.5 m. A CONTROL in the lab's table: it shows the old behaviour, it is not a
//                  test of the skim
//   without-dive   ?flyWithout=skim and the same dive: a mishap either way (a control as well)
//   wide           200 km/h: the same brush at 30 and 120 frames a second and on uneven frames, in the other
//                  preset, and in the two racers: each still flying, nothing on the bus, no damage, a contact.
//                  Direct controls and the rougher seas are flown and REPORTED: 18 proposed no limits for them
//
// The result (`<dir>/result.json`): `ok` and a `verdict` only when the flight was flown and read; `class`
// "unavailable" when the tree has no wt-trace.mjs or no skim in it; "harness" when 18's script wrote no result.
// None of those is a pass. Stills and films are 18's script's own, in `<dir>/flight/`.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const has = (name) => process.argv.includes('--' + name);
const readFrom = (process.argv.find((a) => a.startsWith('--read=')) ?? '').slice(7) || null;
const [which, dir, url = readFrom ? '(read from a record)' : undefined] = args;
const PLANS = {
  skim: { kmh: '200,280', extra: [], flags: [] },
  dive: { kmh: '280', extra: ['--variant=noassist+unsafe'], flags: [] },
  without: { kmh: '200,280', extra: [], flags: ['flyWithout=skim'] },
  'without-dive': { kmh: '280', extra: ['--variant=noassist+unsafe'], flags: ['flyWithout=skim'] },
  wide: { kmh: '200', extra: ['--variant=cadences+modes+racers', '--seas=breezy,choppy,storm'], flags: [] },
};
if (!which || !PLANS[which] || !dir || !url) { console.error(`usage: lab-skim.mjs <${Object.keys(PLANS).join('|')}> <new or empty dir> <url> [--red] [--film]`); process.exit(2); }
const plan = PLANS[which];
const TRACE = fileURLToPath(new URL('./wt-trace.mjs', import.meta.url));
const flight = readFrom ? resolve(readFrom) : resolve(dir, 'flight');
mkdirSync(dir, { recursive: true });
const write = (result) => {
  const file = resolve(dir, 'result.json');
  if (existsSync(file)) { console.error(`lab-skim: ${file} exists. A record is never written over: name a new folder.`); process.exit(2); }
  writeFileSync(file, JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[lab-skim] ${result.verdict ?? result.outcome}`);
  for (const c of result.checks ?? []) console.log(`  ${c.judged ? (c.ok ? 'yes ' : 'NO  ') : 'note'} ${c.name}: ${c.text}`);
  process.exit(result.ok === true ? 0 : result.ok === false ? 1 : result.class === 'unavailable' ? 4 : 6);
};
const base = { readBy: 'lab-skim', which, url, flight: readFrom ? flight : 'flight/', ...(readFrom ? { read: 'a flight already flown: nothing was flown for this record' } : {}) };
if (!readFrom && !existsSync(TRACE)) write({ ...base, class: 'unavailable', outcome: 'not in this build: tools/playtest/policies/wt-trace.mjs (18 Flight) is not in this tree' });
if (!readFrom && !/cfg\.piece === 'skim'/.test(readFileSync(TRACE, 'utf8'))) write({ ...base, class: 'unavailable', outcome: "not in this build: this tree's wt-trace.mjs has no skim piece (18 Flight's skim is after 72ab1f9)" });
if (!readFrom && existsSync(flight)) { console.error(`lab-skim: ${flight} exists. A flight is never written over: name a new folder.`); process.exit(2); }

const flags = [...plan.flags, ...(has('red') ? ['m33Livery=porco-rosso'] : [])];
const cmd = [TRACE, flight, url, 'm33', 'arcade', 'skim', '--cadence=60', `--kmh=${plan.kmh}`, '--sea=calm', '--stills', ...plan.extra, ...(has('film') ? [`--film=${plan.kmh.split(',').map((k) => 'chase' + k).join(',')}`] : []), ...(flags.length ? [`--flags=${flags.join('&')}`] : [])];
const again = readFrom ? `node tools/playtest/policies/lab-skim.mjs ${which} <new dir> --read=${flight}` : `node tools/playtest/policies/lab-skim.mjs ${which} <new dir> <url>${has('red') ? ' --red' : ''}${has('film') ? ' --film' : ''}`;
const t0 = Date.now();
let ran = { status: null, signal: null };
if (!readFrom) {
  console.log(`[lab-skim] node ${cmd.map((c) => (c === TRACE ? 'tools/playtest/policies/wt-trace.mjs' : c)).join(' ')}`);
  ran = spawnSync(process.execPath, cmd, { stdio: 'inherit', env: process.env });
}
const seconds = Math.round((Date.now() - t0) / 1000);
let R = null;
try { R = JSON.parse(readFileSync(resolve(flight, 'result.json'), 'utf8')); } catch { /* none */ }
if (!R) write({ ...base, class: 'harness', outcome: `18's wt-trace.mjs wrote no result (exit ${ran.status}${ran.signal ? `, signal ${ran.signal}` : ''}, ${seconds} s)`, repro: again });
if (R.error || !R.skim) write({ ...base, class: 'harness', outcome: `18's wt-trace.mjs did not finish the skim: ${R.error ?? 'no skim in its result'}`, errors: R.errors ?? [], missing: R.missing ?? [], repro: again, script: { exit: ran.status, seconds } });

// ---- the lab's reading of 18's record
const checks = [];
const judge = (name, ok, text) => checks.push({ name, ok: !!ok, text, judged: true });
const note = (name, text) => checks.push({ name, ok: true, text, judged: false });
const passes = R.skim.passes ?? [], P = (name) => passes.find((p) => p.name === name) ?? null;
const ARRIVAL = /^craft:(alight|takeoff|mishap)/;
const busOf = (p) => [...new Set(p.rows.flatMap((r) => r.bus ?? []).concat(p.end && p.end.bus ? p.end.bus : []))];
const statLine = (s) => (s ? `flights ${s.flights}, alightings ${s.alightings}, firm ${s.firm}, mishaps ${s.mishaps}` : 'none read');
const sameStats = (a, b) => !!a && !!b && ['flights', 'alightings', 'firm', 'mishaps'].every((k) => a[k] === b[k]);
// (18's `end()` puts the last moment into the pass's rows as well as into `end`; a pass that broke off has rows only)
const rowsOf = (p) => (p.rows && p.rows.length ? p.rows : p.end ? [p.end] : [{ what: 'nothing recorded', mode: '?', bus: [] }]);
/** 04's stats as they stood before this pass: the last moment of the pass before it in the same aircraft, else this pass's first */
const before = (p) => { const i = passes.indexOf(p); for (let j = i - 1; j >= 0; j--) if (passes[j].plane === p.plane && rowsOf(passes[j]).at(-1).stats) return rowsOf(passes[j]).at(-1).stats; return rowsOf(p)[0].stats; };
const at = (p, what) => p.rows.find((r) => r.what === what) ?? null;
/** she flew on through every touch: the six things 18 proposed, for one pass */
const flewOn = (name, { contact = true } = {}) => {
  const p = P(name);
  if (!p) { judge(`${name}: flown`, false, `18's script recorded no pass of that name (it recorded: ${passes.map((x) => x.name).join(', ') || 'none'})`); return null; }
  const rows = rowsOf(p), first = rows[0], last = rows.at(-1), bus = busOf(p), arrivals = bus.filter((e) => ARRIVAL.test(e));
  const notAir = rows.filter((r) => r.mode !== 'air');
  judge(`${name}: still flying at every named moment`, notAir.length === 0, notAir.length ? notAir.map((r) => `${r.what}: ${r.mode}`).join('; ') : `${rows.length} moments, all "air"`);
  judge(`${name}: no arrival, take-off or mishap on the bus`, arrivals.length === 0, arrivals.length ? arrivals.join(', ') : `none (flight:skim on ${(last.bus ?? []).filter((e) => e === 'flight:skim:on').length} times in the bus's last reading)`);
  const was = before(p), moved = rows.filter((r) => !sameStats(was, r.stats));
  judge(`${name}: 04's stats did not move`, moved.length === 0, `${statLine(was)} before; ${moved.length ? `moved at ${moved[0].what}: ${statLine(moved[0].stats)}` : `the same at all ${rows.length} moments`}`);
  if (contact) judge(`${name}: at least one contact with the water`, (last.contacts ?? 0) >= 1, `${last.contacts ?? 0} contact(s); keel at its lowest ${p.low} m over the water (below zero is in it), ${p.deepestCm} cm at the deepest, ${p.most} of her weight at the most`);
  judge(`${name}: never over 2.6 g`, p.peakG <= 2.6, `${p.peakG} g at the most`);
  const hurt = rows.filter((r) => (r.damage ?? 0) > 0);
  judge(`${name}: no damage`, hurt.length === 0, hurt.length ? hurt.map((r) => `${r.what}: ${r.damage}`).join('; ') : 'airframe 0 at every moment');
  return p;
};
const mishapIn = (p) => { const rows = rowsOf(p), first = rows[0], last = rows.at(-1); return busOf(p).some((e) => /^craft:mishap/.test(e)) || last.mode !== 'air' || (first.stats && last.stats && last.stats.mishaps > first.stats.mishaps) || (last.damage ?? 0) > 0; };
const told = (p) => { const rows = rowsOf(p), last = rows.at(-1); return `ended "${last.mode}" at ${last.kmh} km/h, ${last.contacts ?? 0} contact(s), damage ${last.damage ?? 0}, bus: ${busOf(p).filter((e) => !/^flight:skim/.test(e)).join(', ') || 'no arrival or mishap'}, 04's stats ${statLine(last.stats)}`; };

judge('the script itself raised no error', (R.errors ?? []).length === 0, (R.errors ?? []).length ? R.errors.slice(0, 3).join(' | ') : 'none');
if (has('red') || (readFrom && /m33Livery=porco-rosso/.test(R.url ?? ''))) { const m = (R.models ?? []).filter((u) => u.includes('m33')); judge("the red M.33's own file was loaded", m.some((u) => u.includes('m33-porco-rosso.glb')), m.join(', ') || 'no M.33 file at all'); }
if (R.sea) note('the sea asked for', JSON.stringify(R.sea).slice(0, 200));

if (which === 'skim') {
  judge('the build says its skim is on', R.skim.skimOn === true, `skimOn ${R.skim.skimOn}; ${R.skim.seaPoints ?? '?'} sea points`);
  for (const kmh of [200, 280]) {
    const p = flewOn('pass' + kmh);
    if (!p) continue;
    const dry = at(p, 'near-miss:held'), moments = ['graze', 'brush', 'side'].map((m) => `${m} ${p.rows.some((r) => r.what === `${m}:touch`) ? 'touched' : 'did NOT touch'}`);
    note(`pass${kmh}: what each moment did`, `${moments.join(', ')}; the near miss meant to be dry had ${dry ? dry.contacts : '?'} contact(s) by its end; speed lost to the water ${p.end ? p.end.lostToWaterKmh : '?'} km/h; ended at ${p.end ? p.end.kmh : '?'} km/h`);
  }
  judge('the whole flight ended in the air, with no mishap counted', R.end && R.end.mode === 'air' && (R.mishaps ?? 0) === 0, `ended "${R.end ? R.end.mode : '?'}", ${R.mishaps ?? '?'} mishap(s) on the bus`);
} else if (which === 'without') {
  judge('the build says its skim is off', R.skim.skimOn === false, `skimOn ${R.skim.skimOn}`);
  for (const kmh of [200, 280]) {
    const p = flewOn('pass' + kmh, { contact: false });
    if (!p) continue;
    const last = rowsOf(p).at(-1);
    judge(`pass${kmh}: no contact at all`, (last.contacts ?? 0) === 0 && !busOf(p).some((e) => /^flight:skim/.test(e)), `${last.contacts ?? 0} contact(s); flight:skim on the bus ${busOf(p).filter((e) => e === 'flight:skim:on').length} times`);
    judge(`pass${kmh}: her keel never under 1.5 m`, p.low >= 1.5, `${p.low} m at the lowest`);
  }
} else if (which === 'dive' || which === 'without-dive') {
  judge(`the build says its skim is ${which === 'dive' ? 'on' : 'off'}`, R.skim.skimOn === (which === 'dive'), `skimOn ${R.skim.skimOn}`);
  const d = P('unsafe280');
  if (!d) judge('the dive: flown', false, `no pass "unsafe280" (recorded: ${passes.map((x) => x.name).join(', ')})`);
  else judge('a ten-degree dive into the sea with the assistance off is a mishap', mishapIn(d), told(d));
  const g = P('noassist280');
  if (g) note('the gentle touch with the assistance off (reported, not judged)', told(g));
  const w = P('pass280');
  if (w) note('the ordinary pass before it (reported; judged in its own step)', told(w));
} else if (which === 'wide') {
  judge('the build says its skim is on', R.skim.skimOn === true, `skimOn ${R.skim.skimOn}`);
  const brushes = passes.filter((p) => /^at-|^(arcade|realistic)$|^(s6b|mc72)-/.test(p.name));
  judge('the brushes at other frame rates, in the other preset and in the racers were all flown', ['at-30', 'at-120', 'at-uneven'].every((n) => P(n)) && brushes.some((p) => /^(arcade|realistic)$/.test(p.name)) && ['s6b', 'mc72'].every((c) => brushes.some((p) => p.name.startsWith(c + '-'))), `flown: ${brushes.map((p) => p.name).join(', ') || 'none'}`);
  for (const p of brushes) flewOn(p.name);
  for (const p of passes.filter((x) => /^direct|^sea-/.test(x.name))) note(`${p.name} (reported, not judged: no limit was proposed)`, `${told(p)}; keel at its lowest ${p.low} m${p.contactsWhileHeldOver !== undefined ? `; ${p.contactsWhileHeldOver} contact(s) while held a metre and a half over the crests` : ''}`);
  const first = P('pass200'); if (first) note('the ordinary pass before them (reported; judged in its own step)', told(first));
}

const judged = checks.filter((c) => c.judged), failed = judged.filter((c) => !c.ok);
const ok = failed.length === 0;
write({
  ...base, ok, verdict: `${ok ? 'PASS' : 'FAIL'}: ${judged.length - failed.length} of ${judged.length} checks${failed.length ? ` (not met: ${failed.map((c) => c.name).join('; ')})` : ''}`,
  checks, repro: again,
  script: { ok: R.ok, exit: ran.status, seconds, gameSeconds: R.gameSeconds, frames: R.frames, ended: R.ended, end: R.end, mishaps: R.mishaps, stills: R.stills, films: R.films, models: R.models, url: R.url, build: R.build, env: R.env },
  passes: passes.map((p) => ({ name: p.name, plane: p.plane, kmh: p.kmh, lowM: p.low, peakG: p.peakG, mostWeights: p.most, deepestCm: p.deepestCm, contacts: rowsOf(p).at(-1).contacts ?? null, endMode: rowsOf(p).at(-1).mode, damage: rowsOf(p).at(-1).damage ?? null, bus: busOf(p) })),
  analysis: { durationS: R.gameSeconds },
  says: "The flight is 18's own (wt-trace.mjs, a frame clock of the script's own: nothing here is a speed or a frame rate). `script.ok` is 18's (nothing threw, nothing damaged); the verdict is the lab's reading of 18's record by the limits 18 proposed. How a skim feels is for a person.",
});
