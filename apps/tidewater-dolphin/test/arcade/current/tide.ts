// The weekly tide's rules (src/arcade/progress/tide.ts): a week is kept with five active minutes,
// one quiet week between kept weeks is absorbed, two in a row let the run rest, the week in
// progress never counts against it.   npx tsx test/arcade/current/tide.ts
import { ok, done } from '../_t';
import {
  TIDE_KEEP_SEC, LIGHTHOUSE_SEC, HARBOUR_SEC, WEEK_MARKS_MIN, tideView, tideCrossings, tideWords, daysAway, firstDay, weekBack,
  type TideView, type WeekRecord,
} from '../../../src/arcade/progress/tide';
import { weekKey, dayKey } from '../../../src/arcade/kernel/clock';
import { says } from './fixtures/_h';

// Monday 2 November 2026 is the first day of 2026-W45
const monday = (weeksOn: number, dayOfWeek = 0, hour = 9): Date => new Date(2026, 10, 2 + weeksOn * 7 + dayOfWeek, hour);
/** weeks by offset from W45: a number is that week's active seconds */
const weeks = (by: Record<number, number>): Record<string, WeekRecord> => {
  const out: Record<string, WeekRecord> = {};
  for (const [w, sec] of Object.entries(by)) { const d = monday(Number(w), 1); out[weekKey(d)] = { activeSec: sec, days: sec > 0 ? [dayKey(d)] : [], sessions: sec > 0 ? 1 : 0 }; }
  return out;
};
const K = TIDE_KEEP_SEC;
const brief = (t: TideView): Record<string, unknown> => ({ weeks: t.weeks, best: t.best, state: t.state, absorbed: t.absorbed, keptTotal: t.keptTotal, keptBefore: t.keptBefore });

ok('the marks of the week: five minutes keeps it, 75 lights the lighthouse, 150 the harbour', K === 300 && LIGHTHOUSE_SEC === 4500 && HARBOUR_SEC === 9000 && WEEK_MARKS_MIN[0] === 75 && WEEK_MARKS_MIN[1] === 150);
ok('weekBack walks whole weeks, across the year boundary', weekBack(new Date(2027, 0, 5), 0) === '2027-W01' && weekBack(new Date(2027, 0, 5), 1) === '2026-W53' && weekBack(new Date(2027, 0, 5), 2) === '2026-W52', [weekBack(new Date(2027, 0, 5), 0), weekBack(new Date(2027, 0, 5), 1)]);

// ---- keeping a week
{
  const t0 = tideView({}, monday(0));
  ok('nobody has played: no run, state new, nothing kept', t0.weeks === 0 && t0.state === 'new' && t0.best === 0 && t0.keptTotal === 0 && t0.keptBefore === 0 && !t0.week.kept && t0.week.toKeepSec === K, brief(t0));
  const under = tideView(weeks({ 0: K - 1 }), monday(0, 2));
  ok('a second under five active minutes does not keep the week', under.weeks === 0 && !under.week.kept && under.state === 'new' && Math.abs(under.week.toKeepSec - 1) < 1e-9, brief(under));
  const at = tideView(weeks({ 0: K }), monday(0, 2));
  ok('exactly five active minutes keeps it: the tide is in', at.weeks === 1 && at.week.kept && at.state === 'in' && at.week.toKeepSec === 0 && at.keptTotal === 1, brief(at));
  ok('the week it is kept in is not yet a week "before this one"', at.keptBefore === 0);
  const w = tideView(weeks({ 0: 4600 }), monday(0, 3));
  ok('the bar knows the lighthouse and the harbour', w.week.lighthouse && !w.week.harbour && w.week.toLighthouseSec === 0 && w.week.toHarbourSec === 4400 && w.week.activeSec === 4600 && w.week.days.length === 1, w.week);
  const h = tideView(weeks({ 0: 9000 }), monday(0, 3));
  ok('150 minutes lights the harbour too', h.week.lighthouse && h.week.harbour && h.week.toHarbourSec === 0);
}

// ---- the run
{
  const three = weeks({ 0: K, 1: K + 50, 2: 900 });
  const a = tideView(three, monday(2, 3));
  ok('three kept weeks running', a.weeks === 3 && a.state === 'in' && a.best === 3 && a.absorbed === 0 && a.keptTotal === 3 && a.keptBefore === 2, brief(a));
  const b = tideView(three, monday(3, 0));
  ok('a new week not kept yet never counts against the run: it holds', b.weeks === 3 && b.state === 'holding' && b.keptBefore === 3 && !b.week.kept, brief(b));
  const c = tideView(three, monday(3, 6, 23));
  ok('… right up to the last hour of that week', c.weeks === 3 && c.state === 'holding', brief(c));
}

// ---- one quiet week is absorbed
{
  const gap = weeks({ 0: K, 1: K, 2: 0, 3: K });
  const a = tideView(gap, monday(3, 4));
  ok('one quiet week between kept weeks does not end the run', a.weeks === 3 && a.state === 'in', brief(a));
  ok('the quiet week is absorbed, and is not counted as a kept week', a.absorbed === 1 && a.keptTotal === 3, brief(a));
  const played = weeks({ 0: K, 1: K, 2: 120, 3: K });
  ok('a week played a little but not kept is absorbed the same way', tideView(played, monday(3, 4)).weeks === 3 && tideView(played, monday(3, 4)).absorbed === 1);
  // the quiet week is last week, and this week is not kept yet
  const b = tideView(weeks({ 0: K, 1: K }), monday(3, 1));
  ok('last week was quiet and this one is not kept yet: the run still holds', b.weeks === 2 && b.state === 'holding' && b.absorbed === 1, brief(b));
  // two separate quiet weeks, each on its own
  const two = weeks({ 0: K, 2: K, 4: K, 5: K });
  const c = tideView(two, monday(5, 2));
  ok('two quiet weeks that are not in a row are each absorbed', c.weeks === 4 && c.absorbed === 2 && c.state === 'in', brief(c));
  // a quiet week before the first kept week is not "absorbed": nothing lies beyond it
  const d = tideView(weeks({ 1: K }), monday(1, 2));
  ok('a quiet week with no kept week beyond it is not counted as absorbed', d.weeks === 1 && d.absorbed === 0, brief(d));
}

// ---- two quiet weeks in a row: the run rests
{
  const before = weeks({ 0: K, 1: K, 2: K });
  const ran = tideView(before, monday(2, 3));
  const a = tideView(before, monday(5, 1), ran.best);
  ok('two quiet weeks in a row let the run rest', a.weeks === 0 && a.state === 'resting', brief(a));
  ok('the old run is kept as the best', a.best === 3 && a.keptTotal === 3 && a.keptBefore === 3, brief(a));
  const b = tideView(before, monday(4, 6, 23), ran.best);
  ok('the second quiet week is only counted once it is over (in its last hour the run still holds)', b.weeks === 3 && b.state === 'holding', brief(b));
  const again = { ...before, ...weeks({ 5: K }) };
  const c = tideView(again, monday(5, 3), a.best);
  ok('the next kept week starts a new run of one, beside the old best', c.weeks === 1 && c.state === 'in' && c.best === 3 && c.keptTotal === 4, brief(c));
  const long = weeks({ 0: K, 1: K, 2: K, 5: K, 6: K, 7: K, 8: K });
  const e = tideView(long, monday(8, 1), 3);
  ok('a new run that passes the old best becomes the best', e.weeks === 4 && e.best === 4, brief(e));
  ok('with no best handed in, the best is at least the current run', tideView(long, monday(8, 1)).best === 4);
}

// ---- the year boundary (2026 has 53 ISO weeks)
{
  const ny: Record<string, WeekRecord> = { '2026-W52': { activeSec: K, days: ['2026-12-22'], sessions: 1 }, '2026-W53': { activeSec: K, days: ['2026-12-29'], sessions: 1 }, '2027-W01': { activeSec: K, days: ['2027-01-05'], sessions: 1 } };
  const a = tideView(ny, new Date(2027, 0, 6, 9));
  ok('a run carries across the new year (2026-W53 into 2027-W01)', a.weeks === 3 && a.week.key === '2027-W01' && a.keptBefore === 2, brief(a));
  const b = tideView(ny, new Date(2027, 0, 1, 9));
  ok('1 January 2027 still belongs to 2026-W53', b.week.key === '2026-W53' && b.weeks === 2 && b.keptBefore === 1, brief(b));
}

// ---- the marks of the bar, as they are passed
{
  const same = (a: string[], b: string[]): boolean => a.join() === b.join();
  ok('passing five minutes', same(tideCrossings(290, 310), ['kept']) && same(tideCrossings(299.9, 300), ['kept']));
  ok('nothing is passed twice, or before it is reached', same(tideCrossings(300, 400), []) && same(tideCrossings(0, 299.9), []) && same(tideCrossings(4500, 8999), []));
  ok('passing 75 minutes', same(tideCrossings(4400, 4500), ['lighthouse']));
  ok('passing 150 minutes', same(tideCrossings(8990, 9001), ['harbour']));
  ok('one addition can pass two marks, or all three', same(tideCrossings(100, 4600), ['kept', 'lighthouse']) && same(tideCrossings(0, 9000), ['kept', 'lighthouse', 'harbour']), tideCrossings(0, 9000));
}

// ---- days away, for a welcome back
{
  const w = weeks({ 0: K, 1: K });
  ok('never played: no days away', daysAway({}, monday(0)) === null && firstDay({}) === null);
  ok('days away is counted from the last active day before today', daysAway(w, monday(2, 0)) === 6 && daysAway(w, monday(1, 2)) === 1, [daysAway(w, monday(2, 0)), daysAway(w, monday(1, 2))]);
  ok('today itself is not "away"', daysAway(w, monday(1, 1, 22)) === 7 && daysAway(weeks({ 0: K }), monday(0, 1)) === null);
  ok('the first active day is remembered', firstDay(w) === dayKey(monday(0, 1)));
  // the clocks go forward on 14 March 2027 (where they do): a day that is 23 hours long is still a day
  const spring: Record<string, WeekRecord> = { '2027-W10': { activeSec: K, days: ['2027-03-10'], sessions: 1 } };
  ok('days away are whole calendar days across a change of the clocks', daysAway(spring, new Date(2027, 2, 17, 9)) === 7 && daysAway(spring, new Date(2027, 2, 14, 23)) === 4 && daysAway(spring, new Date(2027, 2, 15, 0, 30)) === 5);
}

// ---- the tide in words: never a broken streak, never a missed day
{
  const cases: TideView[] = [
    tideView({}, monday(0)),
    tideView(weeks({ 0: K }), monday(0, 2)),
    tideView(weeks({ 0: K, 1: K, 2: K }), monday(2, 2)),
    tideView(weeks({ 0: K }), monday(1, 2)),
    tideView(weeks({ 0: K, 1: K, 2: K }), monday(3, 2)),
    tideView(weeks({ 0: K, 1: K, 2: K }), monday(6, 2), 3),
    tideView(weeks({ 0: K }), monday(6, 2), 1),
  ];
  const lines = cases.map(tideWords);
  const bad = lines.flatMap((l) => says(l, ['broken', 'broke', 'missed', 'miss', 'lost', 'lose', 'streak', 'fail']).map((w) => `${w}: ${l}`));
  ok('no line about the tide says broken, missed, lost or streak', bad.length === 0 && lines.every((l) => l.length > 10), bad.length ? bad : lines);
  ok('each state has its own line', new Set(cases.map((c) => c.state)).size === 4 && tideWords(cases[2]).includes('3 weeks') && tideWords(cases[5]).includes('resting') && tideWords(cases[5]).includes('3 weeks') && tideWords(cases[6]).includes('1 week.'), lines);
}

done();
