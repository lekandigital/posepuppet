// Arcade layer — headless tests of the pure logic (no GPU, no DOM), split by area: each owner keeps
// its own under test/arcade/<area>/ and nobody edits this runner to add one.
//
//   npx tsx test/arcade.ts                 every file under test/arcade/
//   npx tsx test/arcade.ts kernel row      only those areas
//   npx tsx test/arcade/row/physics.ts     one file on its own
//
// A file is a standalone script that imports { ok, done } from '../_t' and ends with done().
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'arcade');
const only = process.argv.slice(2);
const files: string[] = [];
const walk = (dir: string): void => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.ts') && !name.startsWith('_')) files.push(p);
  }
};
walk(ROOT);
const chosen = files.filter((f) => !only.length || only.includes(relative(ROOT, f).split('/')[0]));

let passed = 0, failed = 0;
const bad: string[] = [];
for (const f of chosen) {
  const rel = relative(ROOT, f);
  console.log(`\n# ${rel}`);
  // the same loader this runner was started with (tsx), so a file runs exactly as it does on its own
  const r = spawnSync(process.execPath, [...process.execArgv, f], { encoding: 'utf8' });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  for (const line of out.split('\n')) {
    if (line.startsWith('ok  ')) passed++;
    else if (line.startsWith('FAIL')) failed++;
    if (line && !/^all passed|^\d+ failed/.test(line)) console.log(line);
  }
  if (r.status !== 0) { bad.push(rel); if (!/^FAIL/m.test(out)) { failed++; console.log(`FAIL ${rel} did not finish (exit ${r.status})`); } }
}
console.log(failed ? `\n${failed} failed, ${passed} passed, in ${bad.join(', ')}` : `\nall passed (${passed} checks in ${chosen.length} files)`);
process.exit(failed ? 1 : 0);
