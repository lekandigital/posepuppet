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

// ------------------------------------------------------------------ the director's tests (H2)

import type { CourseNeeds, Water } from '../../../../src/arcade/director/bay';
import type { EventChoice } from '../../../../src/arcade/director/compose';

interface BayFixture { x0: number; z0: number; step: number; nx: number; nz: number; depth: number[][]; water: string[] }

/** the home water of the Moanara Isles, from that world's terrain on the same grid (bay-depth-moanara-8m.json; see _make-moanara-fixture.mjs) */
export function moanaraWater(): Water { return bayWater('bay-depth-moanara-8m.json'); }
/** how faithfully the Moanara fixture's way of reckoning reproduces the recorded original bay, and where that world's lighthouse stands */
export function moanaraNote(): { agreement: { percent: number; cells: number; waterOnlyByTerrain: number; waterOnlyInGame: number; meanDepthDifferenceM: number }; note: string } {
  return JSON.parse(readFileSync(join(HERE, 'bay-depth-moanara-8m.json'), 'utf8'));
}

/** the real bay's water, from its depths as recorded on an 8 m grid (bay-depth-8m.json): the nearest cell */
export function bayWater(file = 'bay-depth-8m.json'): Water {
  const F = JSON.parse(readFileSync(join(HERE, file), 'utf8')) as BayFixture;
  const cell = (x: number, z: number): { i: number; j: number } | null => {
    const i = Math.round((x - F.x0) / F.step), j = Math.round((z - F.z0) / F.step);
    return i < 0 || j < 0 || i >= F.nx || j >= F.nz ? null : { i, j };
  };
  return {
    inWater: (x, z) => { const c = cell(x, z); return !!c && F.water[c.j][c.i] === '1'; },
    depthAt: (x, z) => { const c = cell(x, z); return c ? F.depth[c.j][c.i] : 0; },
  };
}

/** the events a dolphin can be offered (the pace events and the stand-ins), as the composer sees them */
export const DOLPHIN_EVENTS: EventChoice[] = [
  { id: 'pod-run', name: 'Pod run', body: 'dolphin', effort: 'steady', seconds: [40, 75], usesLegs: true, unit: 's' },
  { id: 'against-the-tide', name: 'Against the tide', body: 'dolphin', effort: 'hard', seconds: [40, 60], usesLegs: true, unit: 'm' },
  { id: 'escort', name: 'The escort', body: 'dolphin', effort: 'easy', seconds: [35, 90], usesLegs: false, unit: 's', peak: false },
  { id: 'narrows', name: 'The narrows', body: 'dolphin', effort: 'easy', seconds: [35, 70], usesLegs: false, unit: 'passes', peak: false },
  { id: 'breach-line', name: 'Breach line', body: 'dolphin', effort: 'hard', seconds: [45, 75], usesLegs: true, unit: 'm' },
  { id: 'deep-hold', name: 'Deep hold', body: 'dolphin', effort: 'steady', seconds: [30, 50], usesLegs: true, unit: 's' },
  { id: 'porpoise-sprint', name: 'Porpoise sprint', body: 'dolphin', effort: 'hard', seconds: [25, 40], usesLegs: true, unit: 's' },
];
/** and with a rowing event at the float */
export const ALL_EVENTS: EventChoice[] = [
  ...DOLPHIN_EVENTS,
  { id: 'crossing', name: 'The crossing', body: 'scull', effort: 'steady', seconds: [50, 110], usesLegs: true, unit: 'm a stroke', peak: false },
];
/** the monthly run: offered only when asked for by name */
export const LIGHTHOUSE: EventChoice = { id: 'lighthouse-run', name: 'The lighthouse run', body: 'dolphin', effort: 'steady', seconds: [70, 170], usesLegs: true, unit: 's', peak: true, special: true };

/** what each of those asks of the water (as their cards do) */
export function needsOf(id: string, sec: number): CourseNeeds {
  if (id === 'pod-run') return { room: sec * 4.2 + 24, depth: 3 };
  if (id === 'against-the-tide') return { room: sec * 6.4 + 30, depth: 3 };
  if (id === 'narrows') return { room: 150, depth: 3 };
  if (id === 'breach-line') return { room: 120, depth: 8 };
  if (id === 'porpoise-sprint') return { room: 150, depth: 4 };
  if (id === 'deep-hold') return { depth: 10 };
  if (id === 'lighthouse-run') return { via: ['pier', 'basin', 'eastdeep', 'eastmouth', 'point'], depth: 3 };
  return {};
}

const pad2 = (n: number): string => String(n).padStart(2, '0');
/** every date of a year (or of the given months, 0 = January), as 'YYYY-MM-DD' */
export function datesOf(year: number, months: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]): string[] {
  const out: string[] = [];
  for (const m of months) for (let d = 1; d <= 31; d++) { const x = new Date(year, m, d, 12); if (x.getMonth() === m) out.push(`${year}-${pad2(m + 1)}-${pad2(d)}`); }
  return out;
}
