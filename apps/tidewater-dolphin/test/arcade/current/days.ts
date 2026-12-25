// Each day's own active seconds (core/Progress.ts weekDays, progress/tide.ts weekDaysView): measured
// days are exact; a week or a day from before the days were kept is said to be unknown, with only
// what is certain as a floor; nothing is inferred, and looking changes no save.
//   npx tsx test/arcade/current/days.ts
import { ok, done } from '../_t';
import { weekDayKeys, weekDaysView } from '../../../src/arcade/progress/tide';
import { PROGRESS_KEYS } from '../../../src/arcade/core/Progress';
import { day, end, mem, open, swim } from './_page';

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

// ------------------------------------------------------------------ a week swum from the start with the days kept
{
  const s = mem();
  // Monday 2027-03-01 … (week 2027-W09)
  let p = open(s, day(2027, 3, 1)); swim(p, 120); end(p, 'dip');
  p = open(s, day(2027, 3, 3)); swim(p, 305); end(p, 'swim');
  p = open(s, day(2027, 3, 3, 19)); swim(p, 60); end(p, 'dip');
  p = open(s, day(2027, 3, 6)); swim(p, 47);               // (a tab closed without an ending: the seconds still count)
  p = open(s, day(2027, 3, 7, 9));
  const w = p.arcade.progress.weekDays();
  ok('the week is Monday to Sunday', w.days.length === 7 && w.days[0].day === '2027-03-01' && w.days[6].day === '2027-03-07' && weekDayKeys(day(2027, 3, 7)).join() === w.days.map((d) => d.day).join());
  ok('each day has exactly the seconds swum on it: 120, 0, 365, 0, 0, 45, 0 (a tab closed mid-swim keeps what was flushed, to five seconds)', w.days.map((d) => d.sec).join() === '120,0,365,0,0,45,0' && w.days.every((d) => d.exact), w.days.map((d) => d.sec));
  ok('they add up to the week\'s own total, with nothing unassigned', w.exact && w.unassignedSec === 0 && w.unassignedDays.length === 0 && sum(w.days.map((d) => d.sec ?? 0)) === w.totalSec && w.totalSec === p.arcade.progress.thisWeek().activeSec, { total: w.totalSec });
  ok('which days were active is as the week has always said', w.days.filter((d) => d.active).map((d) => d.day).join() === [...p.arcade.progress.thisWeek().days].sort().join());
  ok('Today carries the same week', JSON.stringify(p.book.today().week) === JSON.stringify(w));
}

// ------------------------------------------------------------------ a swim across midnight
{
  const s = mem();
  const p = open(s, day(2027, 3, 2, 23, 59, ));
  p.at.now = new Date(2027, 2, 2, 23, 59, 30);
  swim(p, 20);
  p.at.now = new Date(2027, 2, 3, 0, 0, 10);
  swim(p, 40);
  end(p, 'dip');
  const w = p.arcade.progress.weekDays();
  ok('a swim across midnight: each day has its own seconds (twenty before, forty after)', w.days[1].sec === 20 && w.days[2].sec === 40 && w.exact, w.days.map((d) => d.sec));
}

// ------------------------------------------------------------------ a save from before the days were kept
{
  // as written by the game before 2026-12-24: the week's total and its active days, nothing per day
  const old = { v: 2, weeks: { '2027-W09': { activeSec: 1500, days: ['2027-03-01', '2027-03-02', '2027-03-04'], sessions: 3 } }, totals: { sessions: 3, playSec: 3000, activeSec: 1500, distanceM: {}, kicks: 0, strokes: 0, steps: 0, flaps: 0, breaches: 0, outings: 2 },
    outings: [{ date: '2027-03-01', length: 'swim', mood: 'steady', finished: true, playSec: 600, activeSec: 400, events: [], declined: 0 }, { date: '2027-03-04', length: 'dip', mood: 'steady', finished: true, playSec: 240, activeSec: 200, events: [], declined: 0 }] };
  const s = mem();
  s.setItem(PROGRESS_KEYS.v2, JSON.stringify(old));
  const raw = s.getItem(PROGRESS_KEYS.v2), sets = s.sets;
  const p = open(s, day(2027, 3, 5));
  const w = p.arcade.progress.weekDays();
  for (let i = 0; i < 5; i++) { p.arcade.progress.weekDays(); p.book.today(); p.arcade.progress.thisWeek(); p.arcade.progress.tide(); }
  ok('looking at an old save changes nothing in it: not a byte, not one write', s.getItem(PROGRESS_KEYS.v2) === raw && s.sets === sets, { sets: s.sets - sets });
  ok('its total is exact: 1,500 s', w.totalSec === 1500);
  ok('its three active days are said to be unknown: no figure is given for any of them', !w.exact && w.unassignedDays.join() === '2027-03-01,2027-03-02,2027-03-04' && w.days.filter((d) => d.active).every((d) => d.sec === null && !d.exact), w.days.map((d) => [d.day.slice(8), d.sec, d.atLeastSec]));
  ok('what is certain is given as a floor: the Monday at least 400 s and the Thursday at least 200 (the outings finished on them); the Tuesday nothing certain', w.days[0].atLeastSec === 400 && w.days[1].atLeastSec === 0 && w.days[3].atLeastSec === 200, w.days.map((d) => d.atLeastSec));
  ok('and the rest is said plainly: 900 s swum on those three days, in shares that are not known (nothing is divided among them)', w.unassignedSec === 900 && sum(w.days.map((d) => d.atLeastSec)) + w.unassignedSec === w.totalSec);
  ok('the days nothing was swum on are exact noughts', w.days.filter((d) => !d.active).every((d) => d.sec === 0 && d.exact) && w.days.filter((d) => !d.active).length === 4);

  // swimming on, later in that same week: the new day is measured; the old days stay unknown and untouched
  swim(p, 130); end(p, 'dip');
  const w2 = p.arcade.progress.weekDays();
  const rec = p.arcade.progress.data.weeks['2027-W09'];
  ok('a swim on the Friday of that week is measured exactly (130 s); the week says once what it had before (1,500 s on three days)', w2.days[4].sec === 130 && w2.days[4].exact && rec.legacySec === 1500 && rec.legacyDays!.join() === '2027-03-01,2027-03-02,2027-03-04' && rec.byDay!['2027-03-05'] === 130, { byDay: rec.byDay, legacy: rec.legacySec });
  ok('the old days are still unknown, with the same floors and the same 900 s unassigned; the total is 1,630', w2.totalSec === 1630 && w2.unassignedSec === 900 && w2.days[0].sec === null && w2.days[0].atLeastSec === 400 && !w2.exact);
  ok('nothing of the old record was rewritten: its total grew by exactly what was swum, its days gained only the new one', rec.activeSec === 1630 && rec.days.join() === '2027-03-01,2027-03-02,2027-03-04,2027-03-05');

  // a day that was active before the days were kept, and swum again after: still not exact (the earlier part is unknown), with a floor
  const s3 = mem();
  s3.setItem(PROGRESS_KEYS.v2, JSON.stringify(old));
  const q = open(s3, day(2027, 3, 4, 18));
  swim(q, 100);
  const w3 = q.arcade.progress.weekDays();
  ok('a day swum partly before and partly after the days were kept is not called exact: at least the more of what was measured since and what its finished outings say', w3.days[3].sec === null && !w3.days[3].exact && w3.days[3].atLeastSec === 200 && w3.totalSec === 1600, w3.days[3]);

  // the week after: wholly measured
  const n = open(s, day(2027, 3, 9)); swim(n, 75); end(n, 'dip');
  ok('the week after is known in full', n.arcade.progress.weekDays().exact && n.arcade.progress.weekDays().days[1].sec === 75);
}

// ------------------------------------------------------------------ the pure view, on odd records
{
  const now = day(2027, 3, 5);
  ok('no week on record: seven exact noughts', weekDaysView({}, now).exact && weekDaysView({}, now).days.every((d) => d.sec === 0 && !d.active) && weekDaysView({}, now).totalSec === 0);
  const over = weekDaysView({ '2027-W09': { activeSec: 300, days: ['2027-03-01', '2027-03-02'], sessions: 2 } }, now, [{ date: '2027-03-01', activeSec: 500 }, { date: '2027-03-02', activeSec: 500 }]);
  ok('floors never add up to more than the week has (outings that say more than the week does are scaled back, never the week up)', over.totalSec === 300 && sum(over.days.map((d) => d.atLeastSec)) <= 300 && over.unassignedSec >= 0, over.days.map((d) => d.atLeastSec));
  const odd = weekDaysView({ '2027-W09': { activeSec: 100, days: ['2027-03-03'], sessions: 1, byDay: { '2027-03-03': 100, '2027-03-04': Number.NaN as unknown as number } } }, now);
  ok('a damaged figure for a day is read as nothing', odd.days[3].sec === 0 && odd.days[2].sec === 100 && odd.exact, odd.days.map((d) => d.sec));
}
done();
