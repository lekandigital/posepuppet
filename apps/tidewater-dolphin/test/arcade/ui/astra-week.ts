// This week, as Astra is given it (07 Glass, ui/astra-ui/logic.ts): each weekday's minutes are measured, recorded or
// an estimate, said as such; the seven add up to the game's own total; a mark of the week never shows early.
import { ok, done } from '../_t';
import { weekKeys, weekMinutes, weekParts, weekPartsFromDays, type DaysView } from '../../../src/arcade/ui/astra-ui/logic';

const KEYS = weekKeys(new Date(2026, 11, 24, 15, 0, 0)); // a Thursday
ok('the week is Monday to Sunday of the date in hand', JSON.stringify(KEYS) === JSON.stringify(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']), KEYS);
ok('a Sunday belongs to the week that ends on it, and a Monday begins one', weekKeys(new Date(2026, 11, 27, 23, 59))[6] === '2026-12-27' && weekKeys(new Date(2026, 11, 28, 0, 1))[0] === '2026-12-28');
ok('a week that crosses the year keeps its seven dates', JSON.stringify(weekKeys(new Date(2026, 11, 31))) === JSON.stringify(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']));

const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const [MON, TUE, WED, THU] = KEYS;

// ---- nothing played
{
  const p = weekParts({ keys: KEYS, active: [], measured: {}, recorded: {}, totalSec: 0 }), m = weekMinutes(p);
  ok('a week with nothing in it is seven noughts, none of them an estimate', sum(m.days) === 0 && !m.estimated.some(Boolean) && p.source.every((x) => x === 'none'));
}
// ---- every day measured
{
  const p = weekParts({ keys: KEYS, active: [MON, WED], measured: { [MON]: 600, [WED]: 1260 }, recorded: {}, totalSec: 1860 }), m = weekMinutes(p);
  ok('measured days show their own minutes and nothing is called an estimate', JSON.stringify(m.days) === '[10,0,21,0,0,0,0]' && !m.estimated.some(Boolean) && p.source[0] === 'measured' && p.source[2] === 'measured' && p.spreadSec === 0, { days: m.days, source: p.source });
}
// ---- a day from before this interface kept days, with 02's record of it
{
  const p = weekParts({ keys: KEYS, active: [MON, TUE], measured: { [TUE]: 300 }, recorded: { [MON]: 540 }, totalSec: 840 }), m = weekMinutes(p);
  ok('a day with no count of its own takes 02\'s record of that date\'s outings, and is not an estimate', JSON.stringify(m.days) === '[9,5,0,0,0,0,0]' && p.source[0] === 'recorded' && !m.estimated.some(Boolean), { days: m.days, source: p.source });
}
// ---- history nobody measured: the remainder shared evenly, and SAID to be an estimate
{
  const p = weekParts({ keys: KEYS, active: [MON, TUE, THU], measured: { [THU]: 600 }, recorded: {}, totalSec: 600 + 1500 }), m = weekMinutes(p);
  ok('active days that nothing measured share what the total leaves over, and are marked estimated; the measured day is not', JSON.stringify(m.days) === '[13,12,0,10,0,0,0]' && JSON.stringify(m.estimated) === '[true,true,false,false,false,false,false]' && p.source[3] === 'measured', { days: m.days, estimated: m.estimated });
  ok('the seven add up to the game\'s own total', sum(m.days) === 35);
}
// ---- the total is never rounded up: a mark is not shown before it is reached
{
  for (const [sec, want] of [[299, 4], [300, 5], [4499, 74], [4500, 75], [8999, 149], [9000, 150]] as [number, number][]) {
    const m = weekMinutes(weekParts({ keys: KEYS, active: [MON], measured: { [MON]: sec }, recorded: {}, totalSec: sec }));
    ok(`${sec} active seconds are ${want} minutes (a mark at 5, 75 or 150 shows when it is reached)`, sum(m.days) === want, m.days);
  }
}
// ---- an active day with less than a minute shows none, as the total does
{
  const m = weekMinutes(weekParts({ keys: KEYS, active: [MON], measured: { [MON]: 42 }, recorded: {}, totalSec: 42 }));
  ok('forty-two seconds are no minutes yet, and no day is lit for them', sum(m.days) === 0 && !m.estimated.some(Boolean));
}
// ---- the total holds time no day can be given (every active day is known): spread, counted, not called an estimate
{
  const p = weekParts({ keys: KEYS, active: [MON, TUE], measured: { [MON]: 300, [TUE]: 900 }, recorded: {}, totalSec: 1800 }), m = weekMinutes(p);
  ok('time the total holds beyond the known days is laid on them in proportion, and reported as spread', p.spreadSec === 600 && JSON.stringify(m.days) === '[8,22,0,0,0,0,0]' && !m.estimated.some(Boolean), { days: m.days, spread: p.spreadSec });
}
// ---- a day's own count a little past the week's (two saves at different moments): never more than the total
{
  const p = weekParts({ keys: KEYS, active: [MON], measured: { [MON]: 620 }, recorded: {}, totalSec: 600 }), m = weekMinutes(p);
  ok('the days never add up to more than the game\'s total', sum(m.days) === 10 && Math.round(sum(p.secs)) === 600, m.days);
}
// ---- a count for a day the game does not call active is not shown
{
  const m = weekMinutes(weekParts({ keys: KEYS, active: [TUE], measured: { [MON]: 900, [TUE]: 300 }, recorded: {}, totalSec: 300 }));
  ok('a day the game does not count as active shows nothing, whatever this interface holds for it', JSON.stringify(m.days) === '[0,5,0,0,0,0,0]', m.days);
}
// ---- rubbish in the save is nothing
{
  const m = weekMinutes(weekParts({ keys: KEYS, active: [MON, TUE], measured: { [MON]: Number.NaN, [TUE]: -5 } as Record<string, number>, recorded: {}, totalSec: 720 }));
  ok('a count that is not a number is no count: the days are estimates', JSON.stringify(m.days) === '[6,6,0,0,0,0,0]' && m.estimated[0] && m.estimated[1], m);
}
// ------------------------------------------------------------------ 02's own day-by-day record, where the build has it
// (as 02 builds it: `unassignedSec` is what the week holds beyond the known days and beyond the unknown days' floors)
const view = (days: [number | null, number][], totalSec: number): DaysView => ({
  totalSec, unassignedSec: Math.max(0, totalSec - days.reduce((a, [sec, floor]) => a + (sec === null ? floor : sec), 0)),
  days: KEYS.map((day, i) => { const [sec, floor] = days[i] ?? [0, 0]; return { day, active: sec === null || sec > 0, sec, atLeastSec: sec === null ? floor : sec, exact: sec !== null }; }),
});
{
  // a week swum from its start with the days kept: every day exact
  const p = weekPartsFromDays(view([[120, 0], [0, 0], [365, 0], [0, 0], [0, 0], [45, 0], [0, 0]], 530)), m = weekMinutes(p);
  ok('02 knows every day: each is measured, none is an estimate, and they add up to its total (8 of 530 s)', JSON.stringify(p.source) === JSON.stringify(['measured', 'none', 'measured', 'none', 'none', 'measured', 'none']) && sum(m.days) === 8 && !m.estimated.some(Boolean) && JSON.stringify(m.days) === '[2,0,6,0,0,0,0]', { days: m.days, source: p.source });
}
{
  // a week already under way when the days began to be kept: Monday and Tuesday unknown (1,500 s between them, Tuesday at least 600), Thursday measured 600
  const p = weekPartsFromDays(view([[null, 0], [null, 600], [0, 0], [600, 0], [0, 0], [0, 0], [0, 0]], 2100)), m = weekMinutes(p);
  ok('02 does not know two days: they are estimates above their floors (Tuesday never under its 10 minutes), the measured day is not', m.estimated[0] && m.estimated[1] && !m.estimated[3] && m.days[3] === 10 && m.days[1] >= 10 && sum(m.days) === 35 && JSON.stringify(m.days) === '[8,17,0,10,0,0,0]', { days: m.days, estimated: m.estimated });
}
{
  // this interface counted 900 s on a day 02 calls unknown with a floor of 300: the larger floor is used
  const p = weekPartsFromDays(view([[null, 300], [null, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], 1800), { [MON]: 900 }), m = weekMinutes(p);
  ok('this interface\'s own count for a day 02 does not know raises that day\'s floor (15 of 30 minutes), and it is still called an estimate', m.days[0] >= 15 && sum(m.days) === 30 && m.estimated[0] && m.estimated[1] && JSON.stringify(m.days) === '[23,7,0,0,0,0,0]', m);
}
{
  // 02 calls Monday and Tuesday unknown (a week under way when it began to keep days), and this interface counted
  // both in full since 2026-12-23: nothing is left over, so nothing is an estimate (02's request of 2026-12-25)
  const p = weekPartsFromDays(view([[null, 0], [null, 300], [600, 0], [0, 0], [0, 0], [0, 0], [0, 0]], 2100), { [MON]: 900, [TUE]: 600 }), m = weekMinutes(p);
  ok('where this interface\'s own count accounts for all that 02 does not know, those days are measured and none is an estimate', JSON.stringify(m.days) === '[15,10,10,0,0,0,0]' && !m.estimated.some(Boolean) && p.source[0] === 'measured' && p.source[1] === 'measured', { days: m.days, source: p.source });
}
{
  // this interface's own counts can never make the days add up to more than the week holds
  const p = weekPartsFromDays(view([[null, 600], [null, 600], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], 1200), { [MON]: 900, [TUE]: 900 }), m = weekMinutes(p);
  ok('floors that would exceed the week are scaled to it', sum(m.days) === 20 && Math.round(sum(p.secs)) === 1200, m.days);
}
{
  // the seeded week of the page check (checks/contracts.mjs, week), as 02's f1872f0b and later report it: Wednesday
  // kept by 02 (600 s), Monday and Tuesday from before; Tuesday's finished outing is its floor (1,200 s); this
  // interface counted 900 s on Monday
  const p = weekPartsFromDays(view([[null, 0], [null, 1200], [600, 0], [0, 0], [0, 0], [0, 0], [0, 0]], 4560), { [MON]: 900 }), m = weekMinutes(p);
  ok('the page check\'s week by 02\'s record: Wednesday measured (10), Monday and Tuesday estimates above their floors (15 and 20), 76 in all', JSON.stringify(m.days) === '[31,35,10,0,0,0,0]' && JSON.stringify(m.estimated) === '[true,true,false,false,false,false,false]' && m.days[0] >= 15 && m.days[1] >= 20 && sum(m.days) === 76, { days: m.days, estimated: m.estimated });
}
done();
