#!/usr/bin/env node
// verb-pack: several body policies (play.mjs) played one after the other under ONE play slot.
// (01 The Verb, 2026-12-25: the box's two play slots are shared by seven owners and a wait for one
// is fifteen to forty-five minutes; five short policies each waiting for a slot of their own is an
// afternoon. verb-frame.mjs `bundle` does the same for its own parts.)
//
//   node tools/playtest/policies/verb-pack.mjs <new folder> --policies=verb-probe,verb-chaser,… [-- <play.mjs options for every one>]
//   A policy may carry options of its own after a plus sign:  --policies=verb-air+capture,verb-probe   (verb-air is played with --capture)
//   and an option may carry a value:  --policies='verb-chaser+flags=ui=legacy'   (play.mjs adds --flags to the policy's own)
//
// How the slot is held. This process takes one play slot from the shared locks (the same call
// play.mjs makes: it waits its turn, and waits for a measurement) and keeps it until the last
// policy has ended. play.mjs takes a slot itself and cannot be told that one is already held, so
// each child is given a locks folder of its own (TIDEWATER_COORDINATION, a new empty folder in the
// system's temporary files) in which its own slot is free at once. The shared slot is held by this
// process for the whole of it: there is never more than one browser of this pack, and nobody else's
// slot is touched. What a child's record loses: its "others on the machine" list is empty.
//
// Each policy's record is its own play.mjs run in <new folder>/<policy>/ (run.json, report.md, …).
// <new folder>/pack.json says what each one's exit status and verdict were. The exit status is 0
// when every one passed, 1 when any did not, 3 when refused.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cut = argv.indexOf('--');
const own = cut < 0 ? argv : argv.slice(0, cut);
const forEach = cut < 0 ? [] : argv.slice(cut + 1);
const dir = own.find((a) => !a.startsWith('--'));
const items = (own.find((a) => a.startsWith('--policies=')) ?? '').slice('--policies='.length).split(',').map((s) => s.trim()).filter(Boolean).map((x) => { const [p, ...o] = x.split('+'); return { p, own: o.map((k) => `--${k}`) }; });
const list = items.map((it) => it.p);
const usage = () => { console.error('usage: verb-pack.mjs <new folder> --policies=<policy>,<policy>,… [-- <play.mjs options for every one>]'); process.exit(2); };
if (!dir || !list.length) usage();
for (const p of list) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(p)) { console.error(`verb-pack: "${p}" is not a policy's name`); process.exit(2); }
  if (!existsSync(join(HERE, `${p}.mjs`))) { console.error(`verb-pack: no policy ${p}.mjs beside this script`); process.exit(2); }
}
if (new Set(list).size !== list.length) { console.error('verb-pack: a policy is named twice (each has one folder)'); process.exit(2); }
if ([...forEach, ...items.flatMap((it) => it.own)].some((a) => a.startsWith('--out=') || a.startsWith('--policy=') || a === '--measure' || !/^--[a-z][a-z0-9-]*(=[A-Za-z0-9._:,=&-]*)?$/.test(a))) { console.error('verb-pack: --out, --policy and --measure are not options of a pack, and an option is --name or --name=value'); process.exit(2); }
const out = resolve(dir);
if (existsSync(out) && readdirSync(out).length) { console.error(`verb-pack: ${out} is not empty. A record is never written over: name a new folder.`); process.exit(3); }
if (has('dry')) { console.log(JSON.stringify({ out, items, forEach }, null, 1)); process.exit(0); }
function has(k) { return own.includes(`--${k}`); }

const { acquirePlaySlot } = await import(resolve(HERE, '../../arcade/lib/locks.mjs'));
mkdirSync(out, { recursive: true });
const label = `verb pack: ${list.map((p) => p.replace(/^verb-/, '')).join(', ')} (01: ${list.length} policies, one slot)`;
const t0 = Date.now();
const lock = await acquirePlaySlot({ label });
const gotSlotAfterS = Math.round((Date.now() - t0) / 1000);
console.log(`[verb-pack] the play slot was given after ${gotSlotAfterS} s: ${lock.file ?? ''}`);
const priv = mkdtempSync(join(tmpdir(), 'verb-pack-locks-'));
let child = null;
const tidy = () => { try { child?.kill('SIGTERM'); } catch { /* gone */ } try { rmSync(priv, { recursive: true, force: true }); } catch { /* left */ } };
process.on('exit', tidy);

const rows = [];
for (const it of items) {
  const p = it.p;
  const d = join(out, p);
  const args = [resolve(HERE, '../play.mjs'), 'tidewater', `--policy=${p}`, '--inject', `--out=${d}`, ...it.own, ...forEach];
  console.log(`--- ${p}`);
  const began = Date.now();
  const code = await new Promise((done) => {
    child = spawn('node', args, { stdio: 'inherit', env: { ...process.env, TIDEWATER_COORDINATION: priv } });
    child.on('exit', (c, sig) => done(c ?? (sig ? 128 : 1)));
    child.on('error', (e) => { console.error(`[verb-pack] ${p}: ${e.message}`); done(127); });
  });
  child = null;
  let rec = null;
  try { rec = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')); } catch { /* no record */ }
  const row = { policy: p, options: it.own, exit: code, seconds: Math.round((Date.now() - began) / 1000), verdict: rec?.verdict ?? null, class: rec?.class ?? null, outcome: rec?.outcome ?? null, served: rec?.served ? { verified: rec.served.verified, game: rec.served.game } : null };
  rows.push(row);
  console.log(`[verb-pack] ${p}: exit ${code} · ${row.verdict ?? 'no verdict'}`);
}
lock.release();
const ok = rows.every((r) => r.exit === 0);
writeFileSync(join(out, 'pack.json'), JSON.stringify({ script: 'verb-pack', at: new Date(t0).toISOString(), label, gotSlotAfterS, heldS: Math.round((Date.now() - t0) / 1000) - gotSlotAfterS, forEach, rows, ok }, null, 1), { flag: 'wx' });
console.log(`[verb-pack] ${rows.map((r) => `${r.policy.replace(/^verb-/, '')}: ${r.exit}`).join(' · ')}`);
process.exit(ok ? 0 : 1);
