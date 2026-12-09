// Marks and par (src/arcade/progress/marks.ts): three marks on every event and passage, judged
// against the player's own par; bay records kept apart.   npx tsx test/arcade/current/marks.ts
import { ok, done } from '../_t';
import {
  MARK_NAMES, PAR_WINDOW, PAR_MIN, SPRING_GAIN, PAR_TOLERANCE, percentile, parOf, thresholds, markFor, recordResult, marksTally,
  type MarksBook, type Mark,
} from '../../../src/arcade/progress/marks';
import { deepEqual, clone } from './fixtures/_h';

const near = (a: number | null, b: number, eps = 1e-9): boolean => a !== null && Math.abs(a - b) < eps;
const book = (): MarksBook => ({ marks: {}, par: {}, records: {} });
const DAY = '2026-12-06';

ok('the three marks have their names', MARK_NAMES[1] === 'Low water' && MARK_NAMES[2] === 'High water' && MARK_NAMES[3] === 'Spring tide' && MARK_NAMES[0] === '');
ok('the constants the rules stand on', PAR_WINDOW === 10 && PAR_MIN === 3 && SPRING_GAIN.higher === 0.12 && SPRING_GAIN.lower === 0.08 && PAR_TOLERANCE === 0.015);

// ---- percentile
ok('percentile: ends, middle, and between neighbours', percentile([10, 20, 30, 40, 50], 0) === 10 && percentile([10, 20, 30, 40, 50], 1) === 50 && percentile([10, 20, 30, 40, 50], 0.5) === 30 && near(percentile([10, 20, 30, 40, 50], 0.6), 34) && near(percentile([10, 20], 0.6), 16));
ok('percentile: the order given does not matter, one value is itself, none is not a number', near(percentile([50, 10, 40, 20, 30], 0.6), 34) && percentile([7], 0.6) === 7 && Number.isNaN(percentile([], 0.6)));
{
  const xs = [3, 1, 2];
  percentile(xs, 0.5);
  ok('percentile does not reorder the list it is given', xs.join() === '3,1,2');
}

// ---- par: the player's own, the result that beats 60 % of their recent ones
ok('no results and no starting value: no par', parOf([], 'higher') === null && parOf([], 'lower', null) === null);
ok('higher is better: par is the 60th percentile', near(parOf([10, 20, 30, 40, 50], 'higher'), 34));
ok('lower is better: par is the 40th percentile (the time that beats 60 % of the others)', near(parOf([50, 40, 30, 20, 10], 'lower'), 26));
{
  const rs = [10, 20, 30, 40, 50];
  const hi = parOf(rs, 'higher')!, lo = parOf(rs, 'lower')!;
  ok('either way, par beats three results in five', rs.filter((x) => x < hi).length === 3 && rs.filter((x) => x > lo).length === 3, { hi, lo });
}
ok('with no results par is the starting value from calibration', parOf([], 'higher', 30) === 30);
ok('one result: two parts starting value, one part the result', near(parOf([40], 'higher', 30), (30 * 2 + 40) / 3));
ok('two results: one part starting value, two parts their own', near(parOf([40, 50], 'higher', 30), (30 + 46 * 2) / 3) && near(parOf([40, 50], 'lower', 30), (30 + 44 * 2) / 3));
ok('from the third result on, par stands on the player\'s results alone', near(parOf([40, 50, 60], 'higher', 30), 52) && near(parOf([40, 50, 60], 'higher', 9999), 52));
ok('without a starting value, par is the player\'s own from the first result', parOf([40], 'higher') === 40 && near(parOf([40, 50], 'higher'), 46));
ok('a starting value that is not a number is ignored', parOf([40], 'higher', NaN) === 40 && parOf([], 'higher', NaN) === null);
ok('only the last ten results count', near(parOf([1000, 1000, 1000, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'higher'), 10));
ok('a result that is not a number is left out of par', near(parOf([10, NaN, 20, Infinity, 30, 40, 50], 'higher'), 34));
{
  let rs = [10, 10, 10];
  const pars = [parOf(rs, 'higher')!];
  for (const r of [14, 16, 18, 20, 22, 24, 26, 28, 30, 32]) { rs = [...rs, r]; pars.push(parOf(rs, 'higher')!); }
  ok('par rises as the player improves, and never falls while they do', pars.every((p, i) => i === 0 || p >= pars[i - 1]) && pars[pars.length - 1] > pars[0] * 2, pars.map((p) => +p.toFixed(1)));
  let ts = [60, 60, 60];
  const tp = [parOf(ts, 'lower')!];
  for (const r of [56, 54, 52, 50, 48, 46, 44]) { ts = [...ts, r]; tp.push(parOf(ts, 'lower')!); }
  ok('for a time, par comes down as the player gets quicker', tp.every((p, i) => i === 0 || p <= tp[i - 1]) && tp[tp.length - 1] < tp[0] - 8, tp.map((p) => +p.toFixed(1)));
}

// ---- thresholds and marks
ok('no par, no thresholds', thresholds(null, 'higher') === null && thresholds(NaN, 'lower') === null);
{
  const hi = thresholds(100, 'higher')!, lo = thresholds(50, 'lower')!;
  ok('high water is par; spring tide is 12 % above it, or a time 8 % under it', hi[0] === 100 && near(hi[1], 112) && lo[0] === 50 && near(lo[1], 46), [hi, lo]);
  ok('a first result, with no par to judge it by, is low water', markFor(31, null, 'higher') === 1 && markFor(31, null, 'lower') === 1);
  ok('not finishing earns nothing, whatever the number', markFor(999, 100, 'higher', false) === 0 && markFor(1, 50, 'lower', false) === 0 && markFor(NaN, 100, 'higher') === 0);
  ok('higher is better: below par low water, at par high water, 12 % over spring tide', markFor(90, 100, 'higher') === 1 && markFor(100, 100, 'higher') === 2 && markFor(111.9, 100, 'higher') === 2 && markFor(hi[1], 100, 'higher') === 3 && markFor(112.1, 100, 'higher') === 3 && markFor(500, 100, 'higher') === 3);
  ok('reaching par allows 1.5 % for rounding, and no more', markFor(98.6, 100, 'higher') === 2 && markFor(98.5, 100, 'higher') === 2 && markFor(98.4, 100, 'higher') === 1);
  ok('lower is better: over par low water, at par high water, 8 % under spring tide', markFor(55, 50, 'lower') === 1 && markFor(50, 50, 'lower') === 2 && markFor(46.1, 50, 'lower') === 2 && markFor(lo[1], 50, 'lower') === 3 && markFor(45.9, 50, 'lower') === 3 && markFor(1, 50, 'lower') === 3);
  ok('the same 1.5 % for a time', markFor(50.7, 50, 'lower') === 2 && markFor(50.75, 50, 'lower') === 2 && markFor(50.8, 50, 'lower') === 1);
  ok('spring tide has no such allowance: it means clearly beating par', markFor(111.5, 100, 'higher') === 2 && markFor(46.4, 50, 'lower') === 2);
}

// ---- the book: one result at a time
{
  const b = book();
  const r1 = recordResult(b, 'event:pod-run', 30, { date: DAY, unit: 's' });
  ok('the first result: low water, no par, a first, a new mark, and the bay record is set without being called one', r1.mark === 1 && r1.par === null && r1.first && r1.newMark && !r1.record, r1);
  ok('… and the book holds it', deepEqual(b, { marks: { 'event:pod-run': { mark: 1, date: DAY, count: [1, 0, 0] } }, par: { 'event:pod-run': { results: [30], better: 'higher' } }, records: { 'event:pod-run': { best: 30, date: DAY, runs: 1, unit: 's' } } }), b);
  const r2 = recordResult(b, 'event:pod-run', 29.8, { date: '2026-12-07' });
  ok('the second, within a rounding of the first: high water, judged against par as it stood before', r2.mark === 2 && r2.par === 30 && !r2.first && r2.newMark && !r2.record, r2);
  const r3 = recordResult(b, 'event:pod-run', 25, { date: '2026-12-08' });
  ok('a worse day is still low water, and takes nothing away', r3.mark === 1 && !r3.newMark && !r3.record && b.marks['event:pod-run'].mark === 2 && b.marks['event:pod-run'].date === '2026-12-07' && b.records['event:pod-run'].best === 30, [r3, b.marks]);
  const par3 = parOf([30, 29.8, 25], 'higher')!;
  const r4 = recordResult(b, 'event:pod-run', 34, { date: '2026-12-09' });
  ok('clearly beating par: spring tide, a new best mark, and a bay record', r4.mark === 3 && near(r4.par, par3) && r4.newMark && r4.record && b.marks['event:pod-run'].mark === 3 && b.marks['event:pod-run'].date === '2026-12-09' && b.records['event:pod-run'].best === 34 && b.records['event:pod-run'].date === '2026-12-09' && b.records['event:pod-run'].runs === 4, r4);
  ok('each mark earned is counted', b.marks['event:pod-run'].count.join() === '2,1,1');
  const r5 = recordResult(b, 'event:pod-run', 34, { date: '2026-12-10' });
  ok('equalling the bay record is not a new one', !r5.record && b.records['event:pod-run'].date === '2026-12-09' && b.records['event:pod-run'].runs === 5);
  const before = clone(b);
  const u = recordResult(b, 'event:pod-run', 99, { date: '2026-12-11', finished: false });
  const u2 = recordResult(b, 'event:against-the-tide', 120, { date: '2026-12-11', finished: false });
  const u3 = recordResult(b, 'event:pod-run', NaN, { date: '2026-12-11' });
  ok('an unfinished result (declined, abandoned) earns no mark and records nothing', u.mark === 0 && !u.newMark && !u.record && !u.first && u2.mark === 0 && u3.mark === 0 && deepEqual(b, before), b);
  ok('… though it is still told what par stood at', near(u.par, parOf([30, 29.8, 25, 34, 34], 'higher')!) && u2.par === null);
}
{
  // a time: lower is better
  const b = book();
  const a = recordResult(b, 'passage:swim:wreck-temple', 45, { date: DAY, better: 'lower', unit: 's' });
  const c = recordResult(b, 'passage:swim:wreck-temple', 44.5, { date: DAY, better: 'lower' });
  const d = recordResult(b, 'passage:swim:wreck-temple', 40, { date: DAY, better: 'lower' });
  const d2 = recordResult(b, 'passage:swim:wreck-temple', 39.5, { date: DAY, better: 'lower' });
  const e = recordResult(b, 'passage:swim:wreck-temple', 52, { date: DAY, better: 'lower' });
  ok('a passage: first low water, then high water at par; a third run 11 % under it is still high water (there is no "usual" yet); the fourth, 8 % under their own par, is spring tide; low water when slower', a.mark === 1 && c.mark === 2 && c.record && d.mark === 2 && d.record && d2.mark === 3 && d2.record && e.mark === 1 && !e.record && b.records['passage:swim:wreck-temple'].best === 39.5 && b.par['passage:swim:wreck-temple'].better === 'lower', [a, c, d, d2, e]);
}
{
  // a starting par from calibration
  const b = book();
  const a = recordResult(b, 'event:against-the-tide', 150, { date: DAY, seedPar: 200, unit: 'm' });
  const c = recordResult(b, 'event:against-the-tide', 190, { date: DAY, seedPar: 200 });
  ok('with a starting par, the very first result is judged against it', a.mark === 1 && a.par === 200 && c.mark === 2 && near(c.par, (200 * 2 + 150) / 3), [a, c]);
  const d = recordResult(b, 'event:against-the-tide', 250, { date: DAY, seedPar: 200 });
  const e = recordResult(b, 'event:against-the-tide', 150, { date: DAY, seedPar: 100000 });
  ok('… a third result far above it is high water and no more (spring tide waits for a par of the player\'s own); by the fourth the starting par no longer counts', d.mark === 2 && near(d.par, (200 + 174 * 2) / 3) && near(e.par, parOf([150, 190, 250], 'higher')!), [d, e]);
  const f = recordResult(b, 'event:against-the-tide', 260, { date: DAY, seedPar: 200 });
  ok('… and from then on clearly beating their own par is spring tide', f.mark === 3 && near(f.par, parOf([150, 190, 250, 150], 'higher')!), f);
}
{
  // an owner's own verdict (an event card that decides its mark itself)
  const b = book();
  const a = recordResult(b, 'event:breach-line', 12, { date: DAY, mark: 0 as Mark });
  const c = recordResult(b, 'event:breach-line', 2, { date: DAY, mark: 3 });
  const d = recordResult(b, 'event:breach-line', 500, { date: DAY, mark: 2 });
  const e = recordResult(b, 'event:breach-line', 3, { date: DAY, mark: 3 });
  ok('an owner\'s own mark is kept as given, but finishing is never less than low water, and spring tide is not given before three results stand (the second here is held at high water; the fourth is spring tide)', a.mark === 1 && c.mark === 2 && d.mark === 2 && e.mark === 3 && b.marks['event:breach-line'].mark === 3 && b.marks['event:breach-line'].count.join() === '1,2,1', [a, c, d, e]);
  const n = recordResult(b, 'event:breach-line', 9, { date: DAY, mark: 3, finished: false });
  ok('… and an unfinished one is nothing, whatever the owner says', n.mark === 0 && b.par['event:breach-line'].results.length === 4);
}
{
  // the window
  const b = book();
  for (let i = 1; i <= 14; i++) recordResult(b, 'event:narrows', i, { date: DAY });
  ok('the book keeps the last ten results for par, newest last', b.par['event:narrows'].results.join() === '5,6,7,8,9,10,11,12,13,14' && b.records['event:narrows'].runs === 14 && b.records['event:narrows'].best === 14);
  ok('events are judged on their own: one event\'s results do not move another\'s par', recordResult(b, 'event:escort', 3, { date: DAY }).par === null && Object.keys(b.par).sort().join() === 'event:escort,event:narrows');
}

// ---- the tally
{
  const t = marksTally({ a: { mark: 1, date: DAY, count: [3, 0, 0] }, b: { mark: 2, date: DAY, count: [1, 2, 0] }, c: { mark: 3, date: DAY, count: [1, 1, 1] }, d: { mark: 3, date: DAY, count: [0, 0, 1] }, e: { mark: 0, date: DAY, count: [0, 0, 0] } });
  ok('the tally counts events by their best mark', t.low === 1 && t.high === 1 && t.spring === 2 && t.total === 1 + 2 + 6, t);
  ok('an empty book tallies to nothing', deepEqual(marksTally({}), { low: 0, high: 0, spring: 0, total: 0 }));
}

// ---- within reach of anyone: marks are about the player's own usual, not a size of number
{
  const play = (results: number[]): Mark[] => { const b = book(); return results.map((r) => recordResult(b, 'e', r, { date: DAY }).mark); };
  const small = play([4, 4.1, 3.9, 4, 4.6, 4.1]), big = play([40, 41, 39, 40, 46, 41]);
  ok('a seated beginner and a strong player doing the same relative thing earn the same marks', small.join() === big.join() && small.includes(2) && small.includes(3), { small, big });
}

done();
