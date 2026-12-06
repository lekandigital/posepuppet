#!/usr/bin/env node
// Copy a list of files from one checkout to another as copy-on-write clones (APFS clonefile): the
// copy shares its blocks with the original until one of them changes, so a new worktree costs
// almost no disk.
//
// On macOS this is `cp -c`, one call per folder. (Node's own COPYFILE_FICLONE does not clone on
// macOS: measured 2026-12-06, it copied 300 MB in full, and COPYFILE_FICLONE_FORCE answers ENOSYS.)
// Elsewhere, or if cp refuses, it is an ordinary copy.
//
//   git -C <src> ls-files -z | node clone-tree.mjs <src> <dst>
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, lstatSync, mkdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [src, dst] = process.argv.slice(2);
if (!src || !dst) { console.error('usage: git ls-files -z | clone-tree.mjs <src> <dst>'); process.exit(2); }
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const names = Buffer.concat(chunks).toString('utf8').split('\0').filter(Boolean);

const byDir = new Map();
let n = 0, links = 0;
for (const name of names) {
  const from = join(src, name);
  if (lstatSync(from).isSymbolicLink()) {
    mkdirSync(dirname(join(dst, name)), { recursive: true });
    symlinkSync(readlinkSync(from), join(dst, name));
    links++;
    continue;
  }
  const d = dirname(name);
  if (!byDir.has(d)) byDir.set(d, []);
  byDir.get(d).push(from);
  n++;
}
let cloned = process.platform === 'darwin';
for (const [d, files] of byDir) {
  const to = join(dst, d);
  mkdirSync(to, { recursive: true });
  for (let i = 0; i < files.length; i += 200) {
    const part = files.slice(i, i + 200);
    if (cloned) {
      try { execFileSync('/bin/cp', ['-c', ...part, to], { stdio: ['ignore', 'ignore', 'pipe'] }); continue; } catch { cloned = false; }
    }
    for (const f of part) copyFileSync(f, join(to, f.slice(f.lastIndexOf('/') + 1)), constants.COPYFILE_FICLONE);
  }
}
console.log(`${n} files ${cloned ? 'cloned (copy-on-write)' : 'copied'}${links ? `, ${links} links` : ''}`);
