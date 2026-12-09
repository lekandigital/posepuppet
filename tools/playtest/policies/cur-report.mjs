// cur-report.mjs — what the scenario runs of 02 The Current showed, as two Markdown files.
// (A tool, not a policy: play.mjs never loads it. Kept beside the policies because tools/arcade is frozen.)
//
//   node tools/playtest/policies/cur-report.mjs [<scenarios dir>] [<out dir>]
//
// Reads every <scenarios dir>/<run>/run.json and player.json that cur-scenarios.sh left (default
// .local/playtest/scenarios) and writes, into <out dir> (default: the scenarios dir):
//
//   SUMMARY.md     one row per run: who played what on which date, how it ended, the events, where
//                  the peak fell, the longest wait at a closed gate, the frame rate and the machine
//   TIMELINES.md   for every outing played: the plan as composed beside what was actually played,
//                  segment by segment (seconds planned and played, the event's number and mark, the
//                  rest before it against the rest it needed)
//
// Nothing here judges anything: the verdicts are the policies' own.
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? join(HERE, '../../../.local/playtest/scenarios'));
const out = resolve(process.argv[3] ?? dir);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

const runs = [];
for (const name of readdirSync(dir).sort()) {
  const d = join(dir, name);
  if (!statSync(d).isDirectory() || !existsSync(join(d, 'run.json'))) continue;
  const run = read(join(d, 'run.json')), player = read(join(d, 'player.json'));
  if (!run) continue;
  runs.push({ name, run, mem: (player && player.mem) || {}, notes: (run.analysis && run.analysis.notes) || [] });
}
if (!runs.length) { console.error(`no runs with a run.json under ${dir}`); process.exit(1); }

const S = ['# What the scenario runs showed', '', `Made by \`tools/playtest/policies/cur-report.mjs\` from ${runs.length} run(s) in \`${dir.replace(/^.*\/02-current\//, '')}\`. Every run: \`play.mjs tidewater --policy=… --inject\`, a synthetic body in front of the game's own tracker input, one run at a time against a frozen copy of the game, uncaptured.`, ''];
S.push('| Run | Policy, persona | Outings to the ending | Events (number, mark) | Peak at | Longest wait at a closed gate | Longest with nothing to do or look at | Frames a second | Machine | Verdict |');
S.push('|---|---|---|---|---|---|---|---|---|---|');
const T = ['# Outings as composed and as played', '', 'For each outing a run played: the plan the director composed (left) and what was played (right). Seconds are on the outing\'s own clock, which runs only while the outing is in hand. "Rest" columns are the easy seconds before an event against the seconds that rest had to last (the time the event before it ran).', ''];

for (const r of runs) {
  const a = r.run.analysis || {}, sc = a.score || {}, mem = r.mem, outs = mem.outings || [];
  const pol = r.run.policy ? r.run.policy.name : '?';
  const ended = outs.filter((o) => o.ending && o.ending.title).length;
  const finished = outs.filter((o) => o.last && o.last.finished).length;
  const evs = outs.flatMap((o) => ((o.last && o.last.actual) || []).filter((x) => x.kind === 'event'));
  const evText = outs.length <= 2
    ? evs.map((e) => `${e.event}${e.peak ? '*' : ''} ${e.outcome}${e.outcome === 'done' ? ` (${e.number}, ${['none', 'low water', 'high water', 'spring tide'][e.mark] ?? e.mark})` : ''}`).join('; ') || 'none'
    : `${evs.filter((e) => e.outcome === 'done').length} taken, ${evs.filter((e) => e.outcome === 'declined').length} declined, ${evs.filter((e) => e.outcome !== 'done' && e.outcome !== 'declined').length} other`;
  const peaks = outs.map((o) => { const act = (o.last && o.last.actual) || []; const total = act.reduce((x, y) => x + y.seconds, 0); const p = act.find((x) => x.kind === 'event' && x.peak && x.outcome === 'done'); return p && total > 0 ? Math.round(((p.at + p.seconds / 2) / total) * 100) : null; }).filter((x) => x !== null);
  const pressure = r.run.pressure ? (Array.isArray(r.run.pressure) ? r.run.pressure.join(', ') : String(r.run.pressure.why ?? r.run.pressure.flags ?? JSON.stringify(r.run.pressure)).slice(0, 60)) : 'alone';
  S.push(`| \`${r.name}\` | ${pol}${mem.persona ? `, ${mem.persona}` : ''} | ${ended} of ${outs.length || 0}${finished !== ended ? ` (${finished} reached the finish)` : ''}, ${mem.closedBy === 'arms' ? 'closed by both arms' : 'not closed by arms'} | ${evText} | ${peaks.length ? peaks.map((p) => `${p} %`).join(', ') : 'none'} | ${(mem.maxWait ?? 0).toFixed(1)} s | ${(mem.deadMax ?? 0).toFixed(1)} s | ${a.frame ? a.frame.fps : '?'} | ${pressure} | ${String(sc.verdict ?? 'none').replace(/\|/g, '/')} |`);

  outs.forEach((o, n) => {
    const L = o.last || {}, plan = L.plan || [], act = L.actual || [];
    T.push(`## \`${r.name}\`${outs.length > 1 ? `, outing ${n + 1}` : ''}: ${L.length ?? '?'} · ${L.mood ?? ''} · ${o.day}${o.hour != null ? ` · hour ${Number(o.hour).toFixed(1)}` : ''}${o.conditions && o.conditions.words ? ` (${o.conditions.words})` : ''}`);
    T.push('');
    const pTotal = plan.reduce((x, y) => x + y.seconds, 0), aTotal = act.reduce((x, y) => x + y.seconds, 0);
    T.push(`Planned ${mmss(pTotal)}, played ${mmss(aTotal)} on the outing's clock (${mmss(o.seconds)} from the standing start to the ending). ${L.finished ? `Finished at ${L.finish ?? 'the end of the current'}` : 'Not finished'}; ${L.declined ?? 0} declined; longest wait at a closed gate ${Number(L.waitMax ?? 0).toFixed(1)} s. Ending: "${(o.ending && o.ending.title) || 'none'}"${o.ending && o.ending.moment ? `, best moment "${o.ending.moment.what}" (${o.ending.moment.number} ${o.ending.moment.unit})` : ''}.${(L.notes || []).length ? ` Notes from laying it: ${L.notes.join('; ')}.` : ''}`);
    T.push('');
    T.push('| # | Planned | s | Played | at | s | Result | Rest before / needed |');
    T.push('|---|---|---|---|---|---|---|---|');
    // (rows of the plan in order; the played rows are matched in order of kind and event, with boardings and landings between)
    let j = 0;
    const row = (i, p, x) => T.push(`| ${i} | ${p ? `${p.kind}${p.event ? ` ${p.event}` : ''}${p.peak ? ' (peak)' : ''}` : ''} | ${p ? p.seconds : ''} | ${x ? `${x.kind}${x.event && !String(x.event).startsWith('skill:') ? ` ${x.event}` : ''}` : 'not reached'} | ${x ? mmss(x.at) : ''} | ${x ? x.seconds : ''} | ${x ? `${x.outcome}${x.outcome === 'done' && x.kind === 'event' ? `: ${x.number}, ${['no mark', 'low water', 'high water', 'spring tide'][x.mark] ?? x.mark}` : ''}` : ''} | ${x && x.kind === 'event' && x.restBefore !== undefined ? `${x.restBefore} / ${x.restNeeded}` : ''} |`);
    plan.forEach((p, i) => {
      while (j < act.length && (act[j].kind === 'board' || act[j].kind === 'ashore')) { row('', null, act[j]); j++; }
      const x = j < act.length && act[j].kind === p.kind ? act[j++] : null;
      row(i + 1, p, x);
    });
    while (j < act.length) { row('', null, act[j]); j++; }
    T.push('');
  });
}
S.push('', 'A star marks the outing\'s peak. "Machine" is what else the Mac was doing while the run played (other sessions\' game runs, swapping): frame rates taken under it are not measurements of the game.');
writeFileSync(join(out, 'SUMMARY.md'), S.join('\n') + '\n');
writeFileSync(join(out, 'TIMELINES.md'), T.join('\n') + '\n');
console.log(`${runs.length} run(s): ${join(out, 'SUMMARY.md')}, ${join(out, 'TIMELINES.md')}`);
