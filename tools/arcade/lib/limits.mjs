// tools/arcade/limits.env as an object: every value a string or a number, environment first.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'limits.env');
const out = {};
for (const line of readFileSync(file, 'utf8').split('\n')) {
  const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
  if (!m) continue;
  const v = process.env[m[1]] ?? m[2];
  out[m[1]] = v !== '' && Number.isFinite(Number(v)) ? Number(v) : v;
}
export const LIMITS = out;
