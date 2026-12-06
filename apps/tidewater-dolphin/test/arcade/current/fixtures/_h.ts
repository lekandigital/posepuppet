// Helpers shared by the tests of 02 The Current's progress logic (the underscore keeps the test
// runner from taking this file for a test).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StorageLike } from '../../../../src/arcade/core/Progress';

const HERE = dirname(fileURLToPath(import.meta.url));

export const V1_KEY = 'bodyarcade.tidewater.progress.v1';
export const V2_KEY = 'bodyarcade.tidewater.progress.v2';

export interface MemStore extends StorageLike { m: Map<string, string>; gets: number; sets: number }

/** a storage that lives in memory and counts how often it is read and written */
export function mem(init: Record<string, string> = {}): MemStore {
  const m = new Map<string, string>(Object.entries(init));
  const s: MemStore = {
    m, gets: 0, sets: 0,
    getItem: (k) => { s.gets++; return m.get(k) ?? null; },
    setItem: (k, v) => { s.sets++; m.set(k, v); },
  };
  return s;
}

/** a version 1 document exactly as version 1 stored it (see _make-v1-fixtures.ts) */
export function fixtureRaw(name: string): string {
  return readFileSync(join(HERE, `${name}.json`), 'utf8');
}

/** structural equality of plain JSON values (key order does not matter; undefined equals absent) */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
  for (const k of keys) {
    if (ao[k] === undefined && bo[k] === undefined) continue;
    if (!deepEqual(ao[k], bo[k])) return false;
  }
  return true;
}

/** a deep copy of a plain JSON value */
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** where two plain values first differ, as a path (for a failing check's detail) */
export function firstDiff(a: unknown, b: unknown, path = ''): string | null {
  if (deepEqual(a, b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>;
    for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) {
      const d = firstDiff(ao[k], bo[k], `${path}.${k}`);
      if (d) return d;
    }
  }
  return `${path || '.'}: ${JSON.stringify(a)?.slice(0, 60)} != ${JSON.stringify(b)?.slice(0, 60)}`;
}

/** which of these words a line uses (matched at the start of a word, so 'miss' finds 'missed' but
 *  'lose' does not find 'close'): for checking what the game never says about time away or the tide */
export function says(text: string, words: string[]): string[] {
  return words.filter((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text));
}
