// The weekly tide and the progress document (src/arcade/core/Progress.ts) — 02 The Current's area.
//   npx tsx test/arcade/current/progress.ts
import { ok, done } from '../_t';
import { Progress, weekKey, TIDE_KEEP_SEC, type StorageLike } from '../../../src/arcade/core/Progress';
import { Clock } from '../../../src/arcade/kernel/clock';

const mem = (): StorageLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
ok('ISO weeks: Monday starts the week, and the year boundary is right', weekKey(new Date(2026, 10, 15)) === '2026-W46' && weekKey(new Date(2026, 10, 16)) === '2026-W47' && weekKey(new Date(2027, 0, 1)) === '2026-W53', [weekKey(new Date(2026, 10, 15)), weekKey(new Date(2026, 10, 16)), weekKey(new Date(2027, 0, 1))]);

{
  let now = new Date(2026, 10, 2, 9); // Monday
  const store = mem();
  const p = new Progress(store, () => now);
  ok('a fresh player has no tide and no days away', p.tideWeeks() === 0 && p.daysAway() === null);
  p.addActive(TIDE_KEEP_SEC - 10);
  ok('just under five active minutes does not keep the tide', p.tideWeeks() === 0);
  p.addActive(20);
  ok('five active minutes keeps this week', p.tideWeeks() === 1);
  now = new Date(2026, 10, 10, 9); p.addActive(400); // next week
  now = new Date(2026, 10, 18, 9); p.addActive(400); // week after
  ok('three weeks running', p.tideWeeks() === 3);
  now = new Date(2026, 10, 24, 9); // a new week, nothing done yet
  ok('a new week that is not kept yet does not break the run (it counts from last week)', p.tideWeeks() === 3);
  ok('days away is counted from the last active day', p.daysAway() === 6, p.daysAway());
  now = new Date(2026, 11, 8, 9); // two weeks later, one week missed entirely
  ok('a missed week ends the run, without any penalty beyond that', p.tideWeeks() === 0);
  p.addActive(TIDE_KEEP_SEC);
  ok('and the next kept week starts a new one', p.tideWeeks() === 1);
  p.save();
  const q = new Progress(store, () => now);
  ok('progress survives a reload', q.tideWeeks() === 1 && q.data.totals.activeSec === p.data.totals.activeSec);
  const bad = mem(); bad.m.set('bodyarcade.tidewater.progress.v1', '{not json');
  ok('unreadable storage starts fresh instead of throwing', new Progress(bad, () => now).tideWeeks() === 0);
}

// ---- sections: another owner's corner of the document (progress.section)
{
  const store = mem();
  const p = new Progress(store, () => new Date(2026, 11, 6, 9));
  const row = p.section('row', { crossings: 0, bestRunM: 0 });
  row.data.crossings += 2; row.data.bestRunM = 14.5; row.save();
  const bird = p.section('bird', { plunges: 0 });
  bird.data.plunges = 3; bird.save();
  const q = new Progress(store, () => new Date(2026, 11, 7, 9));
  ok('a section keeps its owner\'s data across a reload', q.section('row', { crossings: 0, bestRunM: 0 }).data.crossings === 2 && q.section('row', { crossings: 0, bestRunM: 0 }).data.bestRunM === 14.5);
  ok('sections do not see each other', q.section('bird', { plunges: 0 }).data.plunges === 3 && !('crossings' in q.section('bird', { plunges: 0 }).data));
  ok('a field added later takes its default from an older save', q.section('row', { crossings: 0, bestRunM: 0, powerTens: 7 }).data.powerTens === 7 && q.section('row', { crossings: 0, bestRunM: 0, powerTens: 7 }).data.crossings === 2);
  const old = mem(); old.m.set('bodyarcade.tidewater.progress.v1', JSON.stringify({ v: 1, weeks: {}, totals: { sessions: 4 }, records: {}, places: {}, feelings: [] }));
  const o = new Progress(old, () => new Date(2026, 11, 6, 9));
  ok('a save from before sections existed loads, and can take a section', o.data.totals.sessions === 4 && o.section('verb', { best: 0 }).data.best === 0);
  ok('with no storage (?noSave) a section still works for the visit', new Progress(null).section('ui', { seen: false }).data.seen === false);
}

// ---- the tide follows the game's clock, so a test (or ?date=) can walk through weeks
{
  const clock = new Clock(() => new Date(2026, 10, 2, 9));
  const p = new Progress(mem(), () => clock.now());
  p.addActive(TIDE_KEEP_SEC);
  clock.advance(7); p.addActive(TIDE_KEEP_SEC);
  clock.advance(7); p.addActive(TIDE_KEEP_SEC);
  ok('three kept weeks, walked through with the clock', p.tideWeeks() === 3 && p.thisWeek().days[0] === clock.dayKey());
  clock.advance(14);
  ok('a fortnight on, one week missed: the run is over, with nothing else lost', p.tideWeeks() === 0 && p.data.totals.activeSec === 3 * TIDE_KEEP_SEC && p.daysAway() === 14);
}

done();
