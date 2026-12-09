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


// ------------------------------------------------------------------ a craft's gate, standing off from her berth
// (shared by bay.ts and moanara.ts: the same checks over each world's water)
import { RouteLayer, STAND_OFF_MOST, dist as distOf, lineLength as lengthOf, pointAlong as alongOf, type Bay as BayT, type Leg as LegT, type Pt as PtT } from '../../../../src/arcade/director/bay';
import { gateFrame as frameOf } from '../../../../src/arcade/director/events';
import { mulberry32 as rngOf } from '../../../../src/arcade/kernel/clock';

/** where the rowboat lies (03's berth: behind the float, bows west) and the float's seaward west end, which a boat leaving it rounds */
export const ROWBOAT_BERTH: PtT = { x: 41.5, z: -4.07 };
export const FLOAT_WEST_END_SEAWARD: PtT = { x: 6, z: 4.4 };

/** Lay a craft's event from the float, with and without the stand-off, over twelve days' random streams.
 *  Returns what the checks need; `water` is that world's. */
export function standOffLegs(bay: BayT, water: Water, clear: number, room = 170): { n: number; plain: LegT[]; off: LegT[]; notes: string[]; bad: Record<string, number>; least: { fromBerth: number; berthBehind: number; endBehind: number; side: number } } {
  const plain: LegT[] = [], off: LegT[] = [], notes: string[] = [];
  const bad = { short: 0, long: 0, near: 0, far: 0, notDownCourse: 0, berthAhead: 0, floatEndAhead: 0, dry: 0, gateNotAtStart: 0 };
  const least = { fromBerth: Infinity, berthBehind: Infinity, endBehind: Infinity, side: 0 };
  const plan = { date: '2026-12-22', nth: 0, seed: 1, length: 'swim', mood: 'steady', segments: [{ kind: 'event', seconds: 60, effort: 'easy', event: { id: 'crossing', body: 'rowboat' } }] } as never;
  let n = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const mk = (): RouteLayer => new RouteLayer(bay, { plan, start: ROWBOAT_BERTH, hour: 15.2, rnd: rngOf(seed * 97), needs: () => ({ room, depth: 2.6, at: 'home' }) });
    const a = mk().layStretch(0, ROWBOAT_BERTH), L = mk();
    const b = L.layStretch(0, ROWBOAT_BERTH, 1, null, { from: ROWBOAT_BERTH, clear });
    notes.push(...L.notes);
    if (!a.length || !b.length) continue;
    n++;
    const pa = a[a.length - 1], pb = b[b.length - 1];
    plain.push(pa); off.push(pb);
    const g = pb.gate!, len = lengthOf(pb.pts);
    if (len < room - 1) bad.short++;
    if (len > room + 1) bad.long++;
    const fromBerth = distOf(g, ROWBOAT_BERTH);
    if (fromBerth < clear - 2.5) bad.near++;
    if (distOf(g, pa.gate!) > STAND_OFF_MOST + 1) bad.far++;
    if (distOf(g, pb.pts[0]) > 0.01) bad.gateNotAtStart++;
    const down = alongOf(pb.pts, 6);
    const turn = Math.atan2(Math.sin(Math.atan2(down.x - g.x, down.z - g.z) - g.psi), Math.cos(Math.atan2(down.x - g.x, down.z - g.z) - g.psi));
    if (Math.abs(turn) > 0.2) bad.notDownCourse++;
    const fb = frameOf({ ...g, width: 18 }, ROWBOAT_BERTH), fe = frameOf({ ...g, width: 18 }, FLOAT_WEST_END_SEAWARD);
    if (fb.ahead > -40) bad.berthAhead++;
    if (fe.ahead > -20) bad.floatEndAhead++;
    for (let q = 0; q <= len; q += 2) { const pt = alongOf(pb.pts, q); if (!water.inWater(pt.x, pt.z) || water.depthAt(pt.x, pt.z) < 2.1) { bad.dry++; break; } }
    least.fromBerth = Math.min(least.fromBerth, Math.round(fromBerth)); least.berthBehind = Math.min(least.berthBehind, Math.round(-fb.ahead)); least.endBehind = Math.min(least.endBehind, Math.round(-fe.ahead));
    least.side = Math.max(least.side, Math.round(Math.abs(fe.side)));
  }
  return { n, plain, off, notes, bad, least };
}
