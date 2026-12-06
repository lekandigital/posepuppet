#!/usr/bin/env node
// Copy a list of files from one checkout to another as copy-on-write clones (APFS clonefile): the
// copy shares its blocks with the original until one of them changes, so a new worktree costs
// almost no disk. Falls back to an ordinary copy where the filesystem cannot clone.
//
//   git -C <src> ls-files -z | node clone-tree.mjs <src> <dst>
import { constants, copyFileSync, lstatSync, mkdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [src, dst] = process.argv.slice(2);
if (!src || !dst) { console.error('usage: git ls-files -z | clone-tree.mjs <src> <dst>'); process.exit(2); }
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const names = Buffer.concat(chunks).toString('utf8').split('\0').filter(Boolean);
const made = new Set();
let n = 0;
for (const name of names) {
  const from = join(src, name), to = join(dst, name);
  const dir = dirname(to);
  if (!made.has(dir)) { mkdirSync(dir, { recursive: true }); made.add(dir); }
  const st = lstatSync(from);
  if (st.isSymbolicLink()) symlinkSync(readlinkSync(from), to);
  else copyFileSync(from, to, constants.COPYFILE_FICLONE);
  n++;
}
console.log(`${n} files cloned`);
