#!/usr/bin/env node
// split.mjs — one table for a decision: every step of the tables it is given, sorted into passed, failed, skipped,
// blocked, unrun and needs a person; then every item of the brief with what its steps said (09 Playtest Lab, 2026-12-24).
//
//   node tools/playtest/split.mjs <run folder> [<run folder> …] [--offline=<results.json>] [--corrections=<file.json>]
//        [--out=<new file.md>] [--title=…]
//
// A run folder is one a scenario wrote (it holds scenario.json; the highest-numbered scenario-N.json is read when a
// table was made more than once). Give both worlds' acceptance tables and any other scenario's table together.
// --offline: the results of checks that play nothing, as { "<name>": { "ok": true|false|null, "text": "…" } }.
//
// How a step is sorted, and nothing else decides it:
//   passed          its class is `pass` (the policy said PASS and every required fact was on the bus)
//   failed          `fail`; a harness that broke; a step's own check that did not hold; a control that did not behave
//   skipped         it was played and declined to judge: the policy's own SKIP, or a check that could not be made on
//                   the machine (`inconclusive`). NEVER a pass
//   blocked         it could not be played: not the meant build, a machine limit (`environment`), or a feature or
//                   policy that is not in the build (`unavailable`). NEVER a pass
//   unrun           it was never started (a dry table; a step not reached)
//   needs a person  what no step can say: every such thing listed for an item in scenarios/_ids.mjs, always
// --corrections: steps the lab itself withdraws, as [{ "table": "<run folder's name>", "steps": ["<id>", …], "why": "…",
//   "instead": "<the run folder's name where each was played again>" }]. A withdrawn step is listed apart with its
//   reason and counted nowhere, ONLY when the table named in "instead" is among those given and holds a step of the
//   same id: otherwise it is `unrun`. A correction can take a result away; it can never make one a pass.
// A control (a step that is there to show a gate CAN fail) is listed apart and counted nowhere.
// The file is written once and never over an existing one. It exits 0 only when nothing failed, nothing was skipped,
// blocked or unrun, AND nothing is left for a person: so in practice it says what is left.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { IDS } from './scenarios/_ids.mjs';
import { sort } from './lib/sorting.mjs';

const folders = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
if (!folders.length) { console.error('usage: split.mjs <run folder> [<run folder> …] [--offline=<results.json>] [--out=<new file.md>]'); process.exit(2); }
const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
/** the latest table of a run folder */
function latest(dir) {
  const files = readdirSync(dir).filter((f) => /^scenario(-\d+)?\.json$/.test(f)).sort((a, b) => (Number((a.match(/-(\d+)/) || [0, 1])[1]) - Number((b.match(/-(\d+)/) || [0, 1])[1])));
  return files.length ? { file: files.at(-1), json: read(resolve(dir, files.at(-1))) } : null;
}
const tables = [];
for (const f of folders) {
  const dir = resolve(f);
  if (!existsSync(dir)) { console.error(`split.mjs: no such folder: ${dir}`); process.exit(2); }
  const t = latest(dir);
  if (!t || !t.json) { console.error(`split.mjs: ${dir} holds no scenario.json: it is not a scenario's run folder`); process.exit(2); }
  tables.push({ dir, name: basename(dir), file: t.file, ...t.json, steps: t.json.steps.map((s) => ({ ...s, sorted: sort(s) })) });
}
const corrections = opt('corrections') ? read(resolve(opt('corrections'))) : [];
if (opt('corrections') && !Array.isArray(corrections)) { console.error(`split.mjs: --corrections=${opt('corrections')} could not be read as a list`); process.exit(2); }
for (const c of corrections) {
  const t = tables.find((x) => x.name === c.table), again = tables.find((x) => x.name === c.instead);
  if (!t) { console.error(`split.mjs: a correction names the table ${c.table}, which was not given`); process.exit(2); }
  for (const id of c.steps ?? []) {
    const st = t.steps.find((x) => x.id === id);
    if (!st) { console.error(`split.mjs: a correction names step ${id} of ${c.table}, which that table does not have`); process.exit(2); }
    if (st.sorted === 'control') continue; // (a control is counted nowhere already)
    const played = again && again.steps.some((x) => x.id === id);
    st.was = st.sorted; st.withdrawn = { why: c.why ?? 'no reason given', instead: c.instead ?? null, played: !!played };
    st.sorted = played ? 'withdrawn' : 'unrun';
    if (!played) st.why = `withdrawn by the lab (${c.why ?? 'no reason given'}) and NOT played again in any table given${c.instead ? ` (${c.instead} was named)` : ''}`;
  }
}
const offline = opt('offline') ? read(resolve(opt('offline'))) : null;
if (opt('offline') && !offline) { console.error(`split.mjs: --offline=${opt('offline')} could not be read`); process.exit(2); }

const KINDS = ['passed', 'failed', 'skipped', 'blocked', 'unrun'];
const all = tables.flatMap((t) => t.steps.map((s) => ({ ...s, table: t })));
const why = (s) => String(s.why ?? s.verdict ?? (s.expect && !s.expect.ok ? s.expect.text : '') ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 220);
const M = [];
M.push(`# ${opt('title', 'Playtest Lab: what the tables say, split')}`, '');
M.push(`Made ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC from ${tables.length} table${tables.length === 1 ? '' : 's'}. A step is in exactly one column; a skip, a block or an unrun step is never a pass.`, '');
M.push('## The tables', '', '| Run folder | Scenario | Where | Tree | Build served | Steps | passed | failed | skipped | blocked | unrun | controls |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const t of tables) {
  const n = (k) => t.steps.filter((s) => s.sorted === k).length;
  M.push(`| \`${t.name}\` (${t.file}) | ${t.scenario} | ${t.where ?? '?'} | ${t.tree ?? 'not said'} | ${t.served ? (t.served.verified ? `verified ${t.served.sha} (game ${t.served.game ?? '?'})` : '**NOT the meant build**') : 'not checked'} | ${t.steps.length} | ${n('passed')} | ${n('failed')} | ${n('skipped')} | ${n('blocked')} | ${n('unrun')} | ${n('control')} |`);
}
M.push('');
for (const k of KINDS) {
  const rows = all.filter((s) => s.sorted === k);
  M.push(`## ${k[0].toUpperCase()}${k.slice(1)} (${rows.length})`, '');
  if (!rows.length) { M.push('None.', ''); continue; }
  M.push('| Table | Step | Policy | Player | What it said |', '|---|---|---|---|---|');
  for (const s of rows) M.push(`| \`${s.table.name}\` | ${s.id} | ${s.policy ?? ''} | ${s.persona ?? '—'} | ${why(s) || '—'} |`);
  M.push('');
}
const controls = all.filter((s) => s.sorted === 'control');
M.push(`## Controls (${controls.length}; they show that a gate can fail, and are counted nowhere)`, '');
if (controls.length) { M.push('| Table | Step | What it said |', '|---|---|---|'); for (const s of controls) M.push(`| \`${s.table.name}\` | ${s.id} | ${why(s) || '—'} |`); M.push(''); } else M.push('None behaved as a control in these tables.', '');

const withdrawn = all.filter((s) => s.sorted === 'withdrawn');
if (withdrawn.length) {
  M.push(`## Withdrawn by the lab (${withdrawn.length}; not results: each was played again, in the table named)`, '', '| Table | Step | It had been | Why it is not a result | Played again in |', '|---|---|---|---|---|');
  for (const s of withdrawn) M.push(`| \`${s.table.name}\` | ${s.id} | ${s.was} | ${String(s.withdrawn.why).replace(/\|/g, '/')} | \`${s.withdrawn.instead}\` |`);
  M.push('');
}

// ---- every item of the brief
const stepsFor = (ref) => {
  const [scen, id] = ref.includes(':') ? ref.split(':') : ['acceptance', ref];
  return all.filter((s) => s.table.scenario === scen && (id === '*' || s.id === id));
};
const person = [];
M.push('## Every item of the brief', '', '| Item | What | Says | passed | failed | skipped | blocked | unrun | Controls that behaved | Not found in any table given | Offline checks | Not checked by this lab | Needs a person |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
let open = 0;
for (const it of IDS) {
  const found = [], absent = [];
  for (const ref of it.steps ?? []) { const got = stepsFor(ref); if (got.length) found.push(...got); else absent.push(ref); }
  const uniq = [...new Map(found.map((s) => [`${s.table.name}:${s.id}`, s])).values()].filter((s) => s.sorted !== 'control' && s.sorted !== 'withdrawn');
  const ctl = [...new Map(found.filter((s) => s.sorted === 'control').map((s) => [`${s.table.name}:${s.id}`, s])).values()];
  const n = (k) => uniq.filter((s) => s.sorted === k);
  const off = (it.offline ?? []).map((name) => { const r = offline ? offline[name] : null; return { name, r }; });
  const offBad = off.filter((o) => o.r && o.r.ok === false), offOpen = off.filter((o) => !o.r || o.r.ok === null || o.r.ok === undefined);
  const says = n('failed').length || offBad.length ? '**failed**' : n('blocked').length ? 'blocked' : n('skipped').length ? 'skipped' : n('unrun').length || absent.length || offOpen.length || (!uniq.length && !off.length) ? ((it.steps ?? []).length || off.length ? 'unrun' : 'needs a person') : (it.person ?? []).length ? 'passed, and needs a person' : 'passed';
  if (says !== 'passed') open++;
  const list = (rows) => rows.map((s) => `${s.id}${tables.length > 1 ? ` (${s.table.name})` : ''}`).join(', ') || '—';
  M.push(`| ${it.id} | ${it.title} | ${says} | ${list(n('passed'))} | ${list(n('failed'))} | ${list(n('skipped'))} | ${list(n('blocked'))} | ${list(n('unrun'))} | ${list(ctl)} | ${absent.join(', ') || '—'} | ${off.map((o) => `${o.name}: ${o.r ? (o.r.ok === true ? 'pass' : o.r.ok === false ? '**fail**' : 'not judged') : 'no result given'}${o.r && o.r.text ? ` (${String(o.r.text).replace(/\|/g, '/').slice(0, 120)})` : ''}`).join('; ') || '—'} | ${(it.declined ?? []).join('; ').replace(/\|/g, '/') || '—'} | ${(it.person ?? []).join('; ').replace(/\|/g, '/') || '—'} |`);
  for (const p of it.person ?? []) person.push({ id: it.id, what: p });
}
M.push('', `## Needs a person (${person.length})`, '');
for (const p of person) M.push(`- ${p.id}: ${p.what}`);
M.push('', '_A PASS anywhere in this file means synthetic players did the things and the numbers are inside their limits. It never means the game is enjoyable, comfortable or worth returning to._');

const out = opt('out');
if (out) { if (existsSync(resolve(out))) { console.error(`split.mjs: ${out} exists. A table is never written over: name a new file.`); process.exit(2); } writeFileSync(resolve(out), M.join('\n') + '\n', { flag: 'wx' }); console.log(resolve(out)); }
else console.log(M.join('\n'));
const count = (k) => all.filter((s) => s.sorted === k).length;
console.error(`split: ${count('passed')} passed · ${count('failed')} failed · ${count('skipped')} skipped · ${count('blocked')} blocked · ${count('unrun')} unrun · ${controls.length} controls · ${withdrawn.length} withdrawn · ${person.length} need a person · ${open} of ${IDS.length} items not settled`);
process.exit(count('failed') ? 1 : count('skipped') + count('blocked') + count('unrun') + person.length + open ? 4 : 0);
