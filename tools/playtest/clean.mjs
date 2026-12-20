#!/usr/bin/env node
// clean.mjs — what this worktree's playtest runs have left behind, with sizes. IT REMOVES NOTHING.
// (09 Playtest Lab. Until 2026-12-20 this script deleted what it listed when given --yes, and with
// --box the worktree's whole work area on the box. It no longer deletes anything, anywhere: what
// may be removed is Lekan's decision, and this is the list he needs to make it.)
//
//   node tools/playtest/clean.mjs            the list: where, how much, what it is
//        [--box]                    also what the box holds (tools/playtest/box.sh status)
//
// What a run leaves: .local/playtest/ (play.mjs, playtest.mjs, scenario.mjs), .local/box/ (what
// box.sh brought back), .local/evidence/ (what 04's fly-box.sh brought back), logs beside them,
// the harness's own bundles (tools/playtest/.build/, rebuilt when needed), and this worktree's
// frozen snapshot outside it (~/.local/state/posepuppet/snapshots/<worktree>, made by the
// snapshot-server scripts). The private tapes and Context Dumps are never listed here.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const PT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(PT, '..', '..');
const argv = process.argv.slice(2);
if (argv.includes('--yes')) { console.error('clean.mjs: --yes is no longer an option: this script lists and removes nothing (see its header)'); process.exit(2); }
const size = (p) => { try { const st = lstatSync(p); if (!st.isDirectory()) return st.size; let n = 0; for (const e of readdirSync(p)) n += size(join(p, e)); return n; } catch { return 0; } };
const mb = (n) => `${(n / 2 ** 20).toFixed(1)} MB`;

const found = []; // { path, what }
const local = join(REPO, '.local');
const KNOWN = { playtest: 'a run of play.mjs, playtest.mjs or scenario.mjs', box: 'brought back from the box by box.sh', evidence: 'brought back from the box by fly-box.sh', trials: 'logs of trial runs', check: 'logs of check.sh' };
if (existsSync(local)) for (const e of readdirSync(local)) {
  const p = join(local, e);
  if (KNOWN[e] && lstatSync(p).isDirectory()) for (const run of readdirSync(p)) found.push({ path: join(p, run), what: KNOWN[e] });
  else found.push({ path: p, what: /\.log$/.test(e) ? 'a log of a run' : 'in .local/ (not known as a run\'s output)' });
}
if (existsSync(join(PT, '.build'))) found.push({ path: join(PT, '.build'), what: 'the harness\'s bundles (rebuilt when next needed)' });
const snap = join(homedir(), '.local/state/posepuppet/snapshots', basename(REPO));
if (existsSync(snap)) found.push({ path: snap, what: 'this worktree\'s frozen snapshot (snapshot-server scripts)' });

let total = 0;
for (const t of found) { t.bytes = size(t.path); total += t.bytes; }
found.sort((a, b) => b.bytes - a.bytes);
if (!found.length) console.log('nothing left behind by runs in this worktree');
for (const t of found) console.log(`${mb(t.bytes).padStart(9)}  ${t.path.replace(REPO + '/', '').replace(homedir(), '~')}   (${t.what})`);
console.log(`${mb(total)} in ${found.length} places. Nothing was removed, and this script cannot remove anything: what may go is Lekan's decision.`);
if (argv.includes('--box')) { const r = spawnSync(join(PT, 'box.sh'), ['status'], { stdio: 'inherit' }); process.exit(r.status ?? 0); }
