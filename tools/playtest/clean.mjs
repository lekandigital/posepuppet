#!/usr/bin/env node
// clean.mjs — remove everything this worktree's playtest runs have left behind (09 Playtest Lab).
//
//   node tools/playtest/clean.mjs            what would go, with sizes (nothing is deleted)
//   node tools/playtest/clean.mjs --yes      delete it
//        [--keep=<name>[,<name>]]   keep these run folders (names as listed)
//        [--all]                    also what is in .local/ that this tool does not know as a run's output
//        [--box]                    also this worktree's work area on the box (tools/playtest/box.sh clean)
//
// What a run leaves: .local/playtest/ (play.mjs, playtest.mjs, scenario.mjs), .local/box/ (what
// box.sh brought back), .local/evidence/ (what 04's fly-box.sh brought back), logs beside them,
// the harness's own bundles (tools/playtest/.build/, rebuilt when needed), stray frames/ and
// pieces/ folders of a capture that was killed, and this worktree's frozen snapshot outside it
// (~/.local/state/posepuppet/snapshots/<worktree>, made by the snapshot-server scripts).
//
// It deletes only untracked files of this worktree (a file git tracks is never touched), never
// the private tapes, never anything in Context Dumps, and nothing on the box without --box.
// Copy what you mean to keep into your record folder, or push it to the store
// (tools/arcade/store.sh push … --remove-local), BEFORE cleaning.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync, lstatSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const PT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(PT, '..', '..');
const argv = process.argv.slice(2);
const yes = argv.includes('--yes'), all = argv.includes('--all'), box = argv.includes('--box');
const keep = new Set((argv.find((a) => a.startsWith('--keep=')) ?? '--keep=').slice(7).split(',').filter(Boolean));
const size = (p) => { try { const st = lstatSync(p); if (!st.isDirectory()) return st.size; let n = 0; for (const e of readdirSync(p)) n += size(join(p, e)); return n; } catch { return 0; } };
const mb = (n) => `${(n / 2 ** 20).toFixed(1)} MB`;
const tracked = (p) => { try { return execFileSync('git', ['-C', REPO, 'ls-files', '--', p], { encoding: 'utf8' }).trim().length > 0; } catch { return false; } };

const targets = []; // { path, what }
const local = join(REPO, '.local');
const KNOWN = { playtest: 'runs of play.mjs, playtest.mjs and scenario.mjs', box: 'what box.sh brought back from the box', evidence: 'what fly-box.sh brought back from the box' };
const left = [];
if (existsSync(local)) for (const e of readdirSync(local)) {
  const p = join(local, e);
  if (KNOWN[e]) { for (const run of readdirSync(p)) { if (keep.has(run)) { left.push(`${join('.local', e, run)} (kept: --keep)`); continue; } targets.push({ path: join(p, run), what: KNOWN[e] }); } }
  else if (/\.log$/.test(e) || /^m\d/.test(e)) targets.push({ path: p, what: 'a log of a run' });
  else if (all) targets.push({ path: p, what: 'in .local/, not known as a run\'s output (--all)' });
  else left.push(`${join('.local', e)} (not known as a run's output: --all takes it too)`);
}
if (existsSync(join(PT, '.build'))) targets.push({ path: join(PT, '.build'), what: 'the harness\'s bundles (rebuilt when next needed)' });
const snap = join(homedir(), '.local/state/posepuppet/snapshots', basename(REPO));
if (existsSync(snap)) targets.push({ path: snap, what: 'this worktree\'s frozen snapshot (snapshot-server scripts)' });
// stray capture scratch anywhere under the worktree's output
const stray = (d, depth) => { if (depth > 4 || !existsSync(d)) return; for (const e of readdirSync(d)) { const p = join(d, e); let st; try { st = lstatSync(p); } catch { continue; } if (!st.isDirectory()) continue; if (e === 'frames' || e === 'pieces' || e === '_cells' || e === '_resheet') { if (!targets.some((t) => p.startsWith(t.path))) targets.push({ path: p, what: 'scratch of a capture that did not finish' }); } else stray(p, depth + 1); } };
stray(local, 0);

const safe = targets.filter((t) => { if (!t.path.startsWith(REPO + '/') && !t.path.startsWith(join(homedir(), '.local/state/posepuppet/snapshots') + '/')) return false; if (t.path.startsWith(REPO + '/') && tracked(t.path)) { left.push(`${t.path.replace(REPO + '/', '')} (tracked by git: never deleted)`); return false; } return true; });
let total = 0;
for (const t of safe) { t.bytes = size(t.path); total += t.bytes; }
safe.sort((a, b) => b.bytes - a.bytes);
if (!safe.length) console.log('nothing left behind by runs in this worktree');
for (const t of safe) console.log(`${yes ? 'deleting' : 'would delete'}  ${mb(t.bytes).padStart(9)}  ${t.path.replace(REPO + '/', '').replace(homedir(), '~')}   (${t.what})`);
for (const l of left) console.log(`left          ${l}`);
if (yes) { for (const t of safe) rmSync(t.path, { recursive: true, force: true }); for (const d of [join(local, 'playtest'), join(local, 'box'), join(local, 'evidence')]) { try { if (existsSync(d) && !readdirSync(d).length) rmSync(d, { recursive: true }); } catch { /* not empty */ } } }
console.log(`${yes ? 'deleted' : 'would delete'} ${mb(total)} in ${safe.length} places${yes ? '' : ' · nothing was deleted: add --yes'}`);
if (box) { const r = spawnSync(join(PT, 'box.sh'), [yes ? 'clean' : 'status'], { stdio: 'inherit' }); process.exit(r.status ?? 0); }
