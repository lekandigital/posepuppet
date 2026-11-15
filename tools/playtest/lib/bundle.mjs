// Bundles the harness's TypeScript entry points with rolldown (already a repo dependency through
// vite), so Node can run the real body-input core and Predictive Pose Continuity without a TS
// loader. Output goes to tools/playtest/.build/ (ignored). Rebuilt when any source is newer.

import { existsSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PT = resolve(HERE, '..');
export const REPO = resolve(PT, '..', '..');
const BUILD = resolve(PT, '.build');

function newest(dir) {
  let t = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) t = Math.max(t, newest(p));
    else if (/\.(ts|js|mjs)$/.test(e.name)) t = Math.max(t, statSync(p).mtimeMs);
  }
  return t;
}

const ENTRIES = {
  offline: { input: resolve(PT, 'src/offline.ts'), platform: 'node' },
  inject: { input: resolve(PT, 'src/inject.ts'), platform: 'browser' },
  player: { input: resolve(PT, 'src/player.ts'), platform: 'browser' },
};

/** Build (if stale) and return the absolute path of the bundled entry. */
export async function bundle(name) {
  const e = ENTRIES[name];
  if (!e) throw new Error(`unknown bundle ${name}`);
  mkdirSync(BUILD, { recursive: true });
  const out = resolve(BUILD, `${name}.mjs`);
  const srcT = Math.max(
    newest(resolve(PT, 'src')),
    newest(resolve(PT, 'lib')),
    newest(resolve(REPO, 'packages/body-input/src')),
    newest(resolve(REPO, 'packages/pose-runtime/src')),
  );
  if (existsSync(out) && statSync(out).mtimeMs > srcT) return out;
  const { rolldown } = await import('rolldown');
  const b = await rolldown({ input: e.input, platform: e.platform, logLevel: 'warn' });
  await b.write({ file: out, format: e.platform === 'browser' ? 'iife' : 'esm', name: e.platform === 'browser' ? 'PLAYTEST_INJECT' : undefined });
  await b.close?.();
  return out;
}

export async function loadOffline() {
  return import(await bundle('offline'));
}
