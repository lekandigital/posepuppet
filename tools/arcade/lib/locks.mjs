#!/usr/bin/env node
// Play slots, the measurement lock and transfer locks — plain files in COORDINATION/locks/.
//
// The Mac has 16 GB of memory and one GPU. Every run of the game in a browser is about 1 GB, so:
//
//   play slots     two at a time on the whole machine, whoever started them (play-1.lock, play-2.lock)
//   measurement    one run that has the machine to itself: no other game run, no transfer (measure.lock).
//                  While it is waiting or running, nobody else starts.
//   transfers      store.sh takes one for each push or pull (transfer-<pid>.lock); they wait while a
//                  measurement is waiting or running, and a measurement waits for them to finish.
//
// A lock is a JSON file made with an exclusive create. It names the process that holds it; a lock
// whose process is gone (or whose process id now belongs to something else) is cleared by the next
// caller, so a crashed run never blocks anyone.
//
// Library:   acquirePlaySlot(), acquireMeasure(), acquireTransfer(), listLocks(), machineBusy()
// Command:   node tools/arcade/lib/locks.mjs status
//            node tools/arcade/lib/locks.mjs run [--measure] [--label=text] -- <command ...>
//            node tools/arcade/lib/locks.mjs hold play|measure|transfer [--seconds=30]
//            node tools/arcade/lib/locks.mjs transfer --pid=<pid> [--label=text]     (prints the lock file; used by store.sh)

import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COORDINATION = process.env.TIDEWATER_COORDINATION || '/Users/lekan/Dev/tidewater-game/COORDINATION';
export const PLAY_SLOTS = Math.max(1, Number(process.env.TIDEWATER_PLAY_SLOTS) || 2);
const POLL_MS = 1000;
const DEFAULT_TIMEOUT_MS = Number(process.env.TIDEWATER_LOCK_TIMEOUT_S || 3600) * 1000;

export function locksDir() {
  // without the coordination folder (another machine, a fresh clone) locks still work, per user
  let dir = join(COORDINATION, 'locks');
  try { mkdirSync(dir, { recursive: true }); } catch { dir = join(tmpdir(), 'tidewater-locks'); mkdirSync(dir, { recursive: true }); }
  return dir;
}

/** `ps` start time of a process: tells a live holder from a recycled process id */
function startKey(pid) {
  try { return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function read(file) {
  try {
    const j = JSON.parse(readFileSync(file, 'utf8'));
    return j && typeof j.pid === 'number' ? j : null;
  } catch { return null; }
}

/** is this lock file held by a living process? Clears it when it is not. */
function held(file) {
  let st;
  try { st = statSync(file); } catch { return null; }
  const j = read(file);
  if (!j) {
    // being written right now (exclusive create, then the contents): give it two seconds
    if (Date.now() - st.mtimeMs < 2000) return { pid: 0, label: '(starting)', started: '' };
    rmSync(file, { force: true });
    return null;
  }
  if (!alive(j.pid) || (j.startKey && startKey(j.pid) !== j.startKey)) {
    rmSync(file, { force: true });
    return null;
  }
  return j;
}

function create(file, info) {
  let fd;
  try { fd = openSync(file, 'wx'); } catch (e) { if (e.code === 'EEXIST') return false; throw e; }
  writeSync(fd, JSON.stringify(info));
  closeSync(fd);
  return true;
}

export function listLocks() {
  const dir = locksDir();
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.lock')) continue;
    const j = held(join(dir, name));
    if (j) out.push({ file: join(dir, name), name, ...j });
  }
  return out;
}

const liveOf = (prefix) => listLocks().filter((l) => l.name.startsWith(prefix));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function handle(file) {
  let released = false;
  const release = () => { if (!released) { released = true; rmSync(file, { force: true }); } };
  if (handle.owned === undefined) {
    handle.owned = new Set();
    const all = () => { for (const f of handle.owned) rmSync(f, { force: true }); };
    process.on('exit', all);
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { all(); process.exit(sig === 'SIGINT' ? 130 : 143); });
  }
  handle.owned.add(file);
  return { file, release: () => { release(); handle.owned.delete(file); } };
}

async function waitLoop(what, attempt, { timeoutMs = DEFAULT_TIMEOUT_MS, quiet = false } = {}) {
  const t0 = Date.now();
  let told = 0;
  for (;;) {
    const got = attempt();
    if (got.ok) return got.value;
    if (Date.now() - t0 > timeoutMs) throw new Error(`gave up waiting for ${what} after ${Math.round((Date.now() - t0) / 1000)} s (${got.why})`);
    if (!quiet && Date.now() - told > 30000) { told = Date.now(); console.error(`[locks] waiting for ${what}: ${got.why}`); }
    await sleep(POLL_MS);
  }
}

const who = (l) => `${l.name} held by pid ${l.pid}${l.label ? ` (${l.label})` : ''}`;
const info = (kind, label, pid, extra = {}) => ({ kind, pid, startKey: startKey(pid), started: new Date().toISOString(), label: label || '', cwd: process.cwd(), ...extra });

/** One of the two play slots. Waits while both are held or a measurement is waiting or running. */
export async function acquirePlaySlot({ label = '', pid = process.pid, timeoutMs, quiet } = {}) {
  const dir = locksDir();
  const file = await waitLoop('a play slot', () => {
    const m = liveOf('measure');
    if (m.length) return { ok: false, why: `a measurement has the machine: ${who(m[0])}` };
    for (let i = 1; i <= PLAY_SLOTS; i++) {
      const f = join(dir, `play-${i}.lock`);
      if (held(f)) continue;
      if (!create(f, info('play', label, pid, { slot: i }))) continue;
      // a measurement that arrived in the same instant goes first
      if (liveOf('measure').length) { rmSync(f, { force: true }); return { ok: false, why: 'a measurement arrived first' }; }
      return { ok: true, value: f };
    }
    return { ok: false, why: liveOf('play-').map(who).join('; ') || 'slots busy' };
  }, { timeoutMs, quiet });
  return handle(file);
}

/** The machine alone: waits for the other measurement, then for every game run and transfer to finish. */
export async function acquireMeasure({ label = '', pid = process.pid, timeoutMs, quiet } = {}) {
  const dir = locksDir();
  const f = join(dir, 'measure.lock');
  await waitLoop('the measurement lock', () => {
    if (held(f)) return { ok: false, why: who(liveOf('measure')[0] ?? { name: 'measure.lock', pid: 0 }) };
    return create(f, info('measure', label, pid)) ? { ok: true } : { ok: false, why: 'taken in the same instant' };
  }, { timeoutMs, quiet });
  const h = handle(f);
  try {
    await waitLoop('the machine to be quiet', () => {
      const busy = [...liveOf('play-'), ...liveOf('transfer-')];
      return busy.length ? { ok: false, why: busy.map(who).join('; ') } : { ok: true };
    }, { timeoutMs, quiet });
  } catch (e) { h.release(); throw e; }
  return h;
}

/** A transfer to or from the box. Waits while a measurement is waiting or running. */
export async function acquireTransfer({ label = '', pid = process.pid, timeoutMs, quiet } = {}) {
  const dir = locksDir();
  const f = join(dir, `transfer-${pid}.lock`);
  await waitLoop('the measurement to finish', () => {
    const m = liveOf('measure');
    if (m.length) return { ok: false, why: who(m[0]) };
    rmSync(f, { force: true }); // our own, from an earlier call
    if (!create(f, info('transfer', label, pid))) return { ok: false, why: 'lock file busy' };
    if (liveOf('measure').length) { rmSync(f, { force: true }); return { ok: false, why: 'a measurement arrived first' }; }
    return { ok: true };
  }, { timeoutMs, quiet });
  return pid === process.pid ? handle(f) : { file: f, release: () => rmSync(f, { force: true }) };
}

/** what else is using the machine right now (for a run's record) */
export function machineBusy(exceptFile = null) {
  return listLocks().filter((l) => l.file !== exceptFile).map((l) => ({ kind: l.kind, slot: l.slot ?? null, pid: l.pid, label: l.label }));
}

// ------------------------------------------------------------------ command line
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
  const flag = (k) => argv.includes(`--${k}`);
  try {
    if (cmd === 'status') {
      const L = listLocks();
      console.log(`locks in ${locksDir()} · ${PLAY_SLOTS} play slots`);
      if (!L.length) console.log('  none held');
      for (const l of L) console.log(`  ${l.name.padEnd(24)} pid ${String(l.pid).padEnd(7)} since ${l.started}  ${l.label}`);
    } else if (cmd === 'run') {
      const i = argv.indexOf('--');
      if (i < 0 || !argv[i + 1]) throw new Error('usage: locks.mjs run [--measure] [--label=text] -- <command ...>');
      const label = opt('label', argv.slice(i + 1).join(' ').slice(0, 80));
      const lock = flag('measure') ? await acquireMeasure({ label }) : await acquirePlaySlot({ label });
      const child = spawn(argv[i + 1], argv.slice(i + 2), { stdio: 'inherit' });
      child.on('exit', (code, sig) => { lock.release(); process.exit(code ?? (sig ? 1 : 0)); });
      child.on('error', (e) => { lock.release(); console.error(`[locks] ${e.message}`); process.exit(127); });
    } else if (cmd === 'hold') {
      const kind = argv[1];
      const label = opt('label', `hold ${kind}`);
      const lock = kind === 'measure' ? await acquireMeasure({ label }) : kind === 'transfer' ? await acquireTransfer({ label }) : await acquirePlaySlot({ label });
      console.log(`holding ${lock.file}`);
      await sleep(Number(opt('seconds', '30')) * 1000);
      lock.release();
    } else if (cmd === 'transfer') {
      const pid = Number(opt('pid', '0'));
      if (!pid) throw new Error('usage: locks.mjs transfer --pid=<pid> [--label=text]');
      const lock = await acquireTransfer({ label: opt('label', ''), pid });
      console.log(lock.file);
    } else {
      console.error('usage: locks.mjs status | run [--measure] -- <command ...> | hold play|measure|transfer [--seconds=N] | transfer --pid=<pid>');
      process.exit(2);
    }
  } catch (e) {
    console.error(`[locks] ${e.message}`);
    process.exit(1);
  }
}
