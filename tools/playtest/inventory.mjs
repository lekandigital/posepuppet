#!/usr/bin/env node
// inventory.mjs — what play evidence is still there, and what a record says was made and is not (09 Playtest Lab,
// 2026-12-24). It READS: it never removes, moves, renames or rewrites anything, and it writes one new file only when
// asked to (--out=, refused if the file exists).
//
//   node tools/playtest/inventory.mjs <folder> [<folder> …] [--out=<new file.json>] [--md] [--copies]
//       --copies: the folders are COPIES brought back from the box (`box.sh fetch` brings reports, sheets, clips and
//                 stills; the raw records and whole videos stay on the box unless asked for). What is not in a copy
//                 is then listed as "not in this copy", never as lost: only the original folder can say lost
//   ssh box '<node> - <folder> …' < tools/playtest/inventory.mjs        (it needs nothing but Node: it can be piped)
//
// A run folder is any folder holding a run's record (run.json, or a script's result.json) or a scenario's table
// (scenario.json). For each: when it was played, what it said, which build it says it was, and which evidence is in
// the folder now: the whole video, the pack (contact sheet, clips), stills, the raw samples, the events, the report.
// A LOSS is said only where the record itself says a thing was made and it is not there (`video`, `kept.video`,
// `evidence`, `captureStats`): "recorded, and not here". A run that never made a video has lost none.
// Why it exists: on 2026-12-09 the harness's default was to remove a captured run's whole video once its pack was
// made; four `keel-look` captures of that day have their packs and not their videos. Since 2026-12-20 nothing is
// removed by any run. This lists both, so that what is gone is written down once and nothing is assumed kept.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const roots = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
if (!roots.length) { console.error('usage: inventory.mjs <folder> [<folder> …] [--out=<new file.json>] [--md]'); process.exit(2); }
const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const size = (f) => { try { return statSync(f).size; } catch { return null; } };
const mb = (n) => (n === null ? null : +(n / 2 ** 20).toFixed(1));
const COPIES = process.argv.includes('--copies');
const SKIP = new Set(['node_modules', '.git', '.vite', 'dist', 'stills', 'frames', 'flight', 'looks']);

function runFolder(dir, root) {
  const names = new Set(readdirSync(dir));
  const run = names.has('run.json') ? read(join(dir, 'run.json')) : null, res = !run && names.has('result.json') ? read(join(dir, 'result.json')) : null;
  const scen = [...names].filter((n) => /^scenario(-\d+)?\.json$/.test(n));
  // a record that is there and cannot be read is said, not passed over
  const broken = ['run.json', 'result.json', ...scen].filter((n) => names.has(n) && read(join(dir, n)) === null);
  if (!run && !res && !scen.length && !broken.length) return null;
  if (!run && !res && broken.length && !scen.some((n) => read(join(dir, n)))) return { folder: relative(root, dir) || '.', kind: 'UNREADABLE record', played: null, said: `cannot be read: ${broken.join(', ')}`, class: null, policy: null, where: null, build: null, source: null, evidence: { videoMB: mb(size(join(dir, 'video.mp4'))), clips: 0, sheets: 0, stills: 0, samplesMB: null, events: names.has('events.json'), report: names.has('report.md'), tables: 0 }, saysVideo: false, lost: [`unreadable: ${broken.join(', ')}`], unreadable: true };
  const files = [...names], sub = (n) => (names.has(n) ? readdirSync(join(dir, n)).length : 0);
  const video = size(join(dir, 'video.mp4')), rec = run ?? res ?? {};
  const saysVideo = !!(rec.video || (rec.kept && rec.kept.video) || (Array.isArray(rec.evidence) && rec.evidence.includes('video.mp4')) || rec.captureStats || rec.capture === true);
  const clips = files.filter((f) => /\.(mp4|webm)$/.test(f) && f !== 'video.mp4'), sheets = files.filter((f) => /contact.*\.jpe?g$|sheet.*\.jpe?g$/i.test(f));
  const lost = [];
  if (saysVideo && video === null) lost.push('the whole video (the record says one was made)');
  for (const e of Array.isArray(rec.evidence) ? rec.evidence : []) if (typeof e === 'string' && !/[*]/.test(e) && !existsSync(join(dir, e)) && e !== 'video.mp4') lost.push(e);
  return {
    folder: relative(root, dir) || '.', kind: run ? 'run' : res ? 'script result' : 'scenario table',
    played: rec.started ?? rec.at ?? (scen.length ? (read(join(dir, scen[0])) || {}).at : null) ?? null,
    said: String(rec.verdict ?? rec.outcome ?? (rec.ok === undefined ? '' : rec.ok ? 'ok' : 'not ok')).slice(0, 90) || null, class: rec.class ?? null,
    policy: rec.policy ? rec.policy.name ?? rec.policy : rec.lab ?? rec.readBy ?? null, where: rec.where ?? null,
    build: rec.served ? { verified: rec.served.verified ?? null, sha: rec.served.sha ?? null } : null, source: rec.source ? rec.source.label ?? rec.source.game ?? null : null,
    evidence: { videoMB: mb(video), clips: clips.length, sheets: sheets.length, stills: sub('stills'), samplesMB: mb(size(join(dir, 'samples.json'))), events: names.has('events.json'), report: names.has('report.md') || names.has('SCENARIO.md'), tables: scen.length },
    saysVideo, lost,
  };
}
function walk(dir, root, out, depth = 0) {
  let entries; try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  const here = runFolder(dir, root); if (here) out.push(here);
  if (depth > 6) return;
  for (const e of entries) if (e.isDirectory() && !SKIP.has(e.name) && !(here && here.kind !== 'scenario table' && e.name !== 'flight')) walk(join(dir, e.name), root, out, depth + 1);
}
const report = { made: new Date().toISOString(), host: process.env.PLAYTEST_WHERE || process.platform, roots: [] };
for (const r of roots) {
  const root = resolve(r);
  if (!existsSync(root)) { report.roots.push({ root, missing: true, runs: [] }); continue; }
  const runs = []; walk(root, root, runs);
  report.roots.push({ root, missing: false, runs });
}
const all = report.roots.flatMap((r) => r.runs.map((x) => ({ ...x, root: r.root })));
report.copies = COPIES;
report.totals = { unreadable: all.filter((x) => x.unreadable).length, folders: all.length, withWholeVideo: all.filter((x) => x.evidence.videoMB !== null).length, packOnly: all.filter((x) => x.evidence.videoMB === null && (x.evidence.clips || x.evidence.sheets)).length,
  recordedAndNotHere: all.filter((x) => x.lost.length).length, wholeVideoMB: +all.reduce((n, x) => n + (x.evidence.videoMB ?? 0), 0).toFixed(1) };
if (opt('out')) { const f = resolve(opt('out')); if (existsSync(f)) { console.error(`inventory.mjs: ${f} exists. Nothing is written over: name a new file.`); process.exit(2); } writeFileSync(f, JSON.stringify(report, null, 1), { flag: 'wx' }); }
if (process.argv.includes('--md')) {
  const M = [`# Play evidence ${COPIES ? 'in the copies brought back' : 'still there'} (${report.made.slice(0, 16).replace('T', ' ')} UTC, ${report.host})`, ''];
  for (const r of report.roots) {
    M.push(`## ${r.root}${r.missing ? ' — NOT THERE' : ` — ${r.runs.length} record folders`}`, '');
    if (!r.runs.length) continue;
    M.push(`| Folder | Played | Said | Whole video MB | Clips | Sheets | Stills | Raw samples MB | ${COPIES ? 'Not in this copy (on the box unless its own inventory says otherwise)' : 'Recorded, and not here'} |`, '|---|---|---|---|---|---|---|---|---|');
    for (const x of r.runs) M.push(`| \`${x.folder}\` | ${x.played ? String(x.played).slice(0, 16).replace('T', ' ') : '?'} | ${(x.said ?? x.kind).replace(/\|/g, '/')} | ${x.evidence.videoMB ?? (x.saysVideo ? (COPIES ? 'not in this copy' : '**gone**') : '—')} | ${x.evidence.clips || '—'} | ${x.evidence.sheets || '—'} | ${x.evidence.stills || '—'} | ${x.evidence.samplesMB ?? '—'} | ${x.lost.join('; ') || '—'} |`);
    M.push('');
  }
  M.push(`**In all:** ${report.totals.folders} record folders, ${report.totals.unreadable} of them with a record that cannot be read; ${report.totals.withWholeVideo} with their whole video (${report.totals.wholeVideoMB} MB); ${report.totals.packOnly} with a pack and no whole video; ${report.totals.recordedAndNotHere} where the record says something was made that is not ${COPIES ? 'in this copy (these folders are copies: that is not a loss)' : 'there'}.`);
  console.log(M.join('\n'));
} else console.log(JSON.stringify(report.totals));
