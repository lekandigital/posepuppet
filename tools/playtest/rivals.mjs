#!/usr/bin/env node
// rivals.mjs — the rival ladders: five named rivals for every route, from the personas at rising
// skill, in the format 02 The Current defined (09 Playtest Lab; lib/ghosts.mjs has the format).
//
//   node tools/playtest/rivals.mjs make [--out=<dir>] [--skills=1,2,3,4,5] [--policy=tw-rival] [--flags=<url query>]
//        plays the rival policy once at each skill (a play slot each, one after another), then exports
//   node tools/playtest/rivals.mjs export <dir> [<dir> …] [--to=<rivals.data.ts>]
//        every ghosts.json under those folders (any run of any policy leaves one for the routes it
//        completed: outings give events, sorties give laps) → a ladder for every route → the data file
//   node tools/playtest/rivals.mjs show <dir> [<dir> …]
//        the ladders as a table; nothing written
//
// On the box:  tools/playtest/box.sh run 'node tools/playtest/rivals.mjs make --out="$W/out/rivals"'
//              tools/playtest/box.sh fetch rivals
//
// REGENERATE WHENEVER THE VERB'S TUNING CHANGES (01's src/arcade/verb/tuning.ts, the swim
// simulation's options, a passage's places): a rival's time is only a rival if a player in the
// same build could swim it. `make` in the merged tree, then copy the file over 02's:
//   apps/tidewater-dolphin/src/arcade/progress/rivals.data.ts   (ONLY with --to=<that file>, by 02 or 10 in their own
//   tree: since 2026-12-25 `make` and `export` write into the run's own folder and never into the tree they run in)
//
// A rival is a synthetic player's run through the real input chain. Nobody real is ranked.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladders } from './lib/ghosts.mjs';

const PT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(PT, '..', '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const cmd = argv[0];
const rest = argv.slice(1).filter((a) => !a.startsWith('--'));
const GAME_FILE = resolve(REPO, 'apps/tidewater-dolphin/src/arcade/progress/rivals.data.ts');

function gather(dirs) {
  const out = [];
  const walk = (d, depth) => {
    if (depth > 3 || !existsSync(d) || !statSync(d).isDirectory()) return;
    const f = join(d, 'ghosts.json');
    if (existsSync(f)) { try { const run = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')); if (run.passed === false && !opt('include-failed')) return; } catch { /* a folder of ghosts with no run record: taken */ } try { out.push(...JSON.parse(readFileSync(f, 'utf8'))); } catch { /* unreadable: skipped */ } return; }
    for (const e of readdirSync(d)) walk(join(d, e), depth + 1);
  };
  for (const d of dirs) walk(resolve(d), 0);
  return out;
}
function table(L) {
  const M = ['| Route | Who | Rivals kept | Their results, gentlest first | From runs |', '|---|---|---|---|---|'];
  for (const r of L.routes) { const [kind, ...on] = r.key.split(':'); M.push(`| ${on.join(':')} | ${kind} | ${r.kept}${r.kept < 5 ? ' (SHORT of five)' : ''} | ${r.numbers.map((n) => `${n} ${r.unit}`).join(', ')} (${r.better} is better) | ${r.have} |`); }
  return M;
}
function write(L, to) {
  let head = `// The rivals: authored ghosts that hold the timed passages and the events. Each is a recorded run of a\n// synthetic player through the real input chain, in the format of ./ghost.ts.\n//\n// MADE BY tools/playtest/rivals.mjs (09 Playtest Lab) from its personas at rising skill: five to a route,\n// gentlest first. Do not edit by hand; regenerate whenever the verb's tuning changes:\n//   tools/playtest/box.sh run 'node tools/playtest/rivals.mjs make --out="$W/out/rivals"'\nimport type { Rival } from './rivals';\n\n`;
  if (existsSync(to)) { const old = readFileSync(to, 'utf8'); const i = old.indexOf('export const RIVALS'); if (i > 0 && /import type \{ Rival \}/.test(old.slice(0, i))) head = old.slice(0, i); }
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, `${head}export const RIVALS: Rival[] = ${JSON.stringify(L.rivals)};\n`);
}

if (cmd === 'make') {
  const out = resolve(opt('out', resolve(REPO, '.local', 'playtest', 'rivals')));
  mkdirSync(out, { recursive: true });
  const skills = opt('skills', '1,2,3,4,5').split(',').map(Number).filter((k) => k >= 1 && k <= 5);
  for (const k of skills) {
    const dir = join(out, `skill-${k}`);
    if (existsSync(join(dir, 'ghosts.json')) && !argv.includes('--fresh')) { console.log(`[rivals] skill ${k}: already played, kept`); continue; }
    const args = [resolve(PT, 'play.mjs'), 'tidewater', `--policy=${opt('policy', 'tw-rival')}`, '--inject', `--persona=skill:${k}`, `--out=${dir}`];
    if (opt('flags')) args.push(`--flags=${opt('flags')}`);
    if (opt('date')) args.push(`--date=${opt('date')}`);
    console.log(`[rivals] skill ${k} of 5 …`);
    const r = spawnSync('node', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    writeFileSync(join(out, `skill-${k}.log`), (r.stdout ?? '') + (r.stderr ?? ''));
    const v = /"verdict":"([^"]*)"/.exec(r.stdout ?? '');
    console.log(`[rivals] skill ${k}: ${v ? v[1] : `no verdict (exit ${r.status})`}`);
  }
  const L = ladders(gather([out]));
  // (2026-12-25: this wrote straight over the game's own rivals file whenever the tree it ran in had 02's folder, and
  // on the box the tree it runs in is the fingerprinted copy of a build. It is written into the run's own folder now;
  // the game's file is written only when --to= names it, and never by a run of the lab's.)
  const to = resolve(opt('to', join(out, 'rivals.data.ts')));
  if (existsSync(to)) { console.error(`[rivals] ${to} exists: a ladder is never written over. Name a new folder or a new --to=.`); process.exit(2); }
  write(L, to);
  writeFileSync(join(out, 'rivals.data.json'), JSON.stringify(L.rivals));
  writeFileSync(join(out, 'RIVALS.md'), ['# Rival ladders', '', `Made ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by \`tools/playtest/rivals.mjs make\` from the lab's bodies at skills ${skills.join(', ')}. A rival is a synthetic player's run through the real input chain; nobody real is ranked.`, '', ...table(L), '', `${L.rivals.length} rivals written to \`${to.replace(REPO + '/', '')}\`.`, ''].join('\n'));
  console.log(table(L).join('\n'));
  console.log(`[rivals] ${L.rivals.length} rivals on ${L.routes.length} routes → ${to}`);
  process.exit(L.routes.length && L.routes.every((r) => r.kept === 5) ? 0 : 1);
} else if (cmd === 'export' || cmd === 'show') {
  if (!rest.length) { console.error('usage: rivals.mjs export|show <dir> [<dir> …] [--to=<file>]'); process.exit(2); }
  const G = gather(rest);
  if (!G.length) { console.error('rivals.mjs: no ghosts.json under those folders (a run leaves one when it completes a passage, an event or a lap)'); process.exit(1); }
  const L = ladders(G);
  console.log(table(L).join('\n'));
  if (cmd === 'export') { const to = resolve(opt('to', join(resolve(rest[0]), 'rivals.data.ts'))); if (existsSync(to) && to !== GAME_FILE) { console.error(`[rivals] ${to} exists: a ladder is never written over. Name a new --to=.`); process.exit(2); } write(L, to); console.log(`[rivals] ${L.rivals.length} rivals on ${L.routes.length} routes → ${to}`); }
} else { console.error(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 20).join('\n')); process.exit(2); }
