// Coming back after a gap, and the calendar across real boundaries (P01): a five-day return, a
// missed week, two missed weeks, the whale's weekend, the full moon, a new month, the clocks going
// forward and back, the date changing under an open page. Nothing earned is lost, and time off is
// never punished or remarked on. The real progress document, session, book, ending and composer,
// with a set clock, each "page load" on the same storage.
//   npx tsx test/arcade/current/gaps.ts
process.env.TZ = 'America/New_York';   // (the clocks change on 2027-03-14 and 2027-11-07 there: the test says so whatever the machine's zone)
import { ok, done } from '../_t';
import { dayKey, weekKey } from '../../../src/arcade/kernel/clock';
import { dayConditions, isMoonNight, isWhaleDay, monthKey, nextDay, whaleWeekend, coming, nextDifferent, monthlyRunDue } from '../../../src/arcade/progress/calendar';
import { daysAway, tideView, tideWords, weekDayKeys } from '../../../src/arcade/progress/tide';
import { day, end, mem, open, swim, types, type Page, type Store } from './_page';

/** words that would blame the player for time away */
const BLAME = /\b(missed|miss|streak|lost|lose|broke|broken|fail|failed|absent|absence|away|gone|late|behind|only|should|must|gave up|reset)\b/i;
const said = (p: Page): string[] => [...p.toasts, ...p.events.filter((e) => e.type === 'card' || e.type === 'toast').map((e) => JSON.stringify(e.data))];
/** everything the document holds that was earned, as counts that must never go down */
const earned = (p: Page) => { const d = p.arcade.progress.data; return { entries: Object.keys(d.log.entries).length, opened: Object.keys(d.log.opened).length, marks: Object.keys(d.marks).length, best: d.tide.best, level: p.arcade.progress.seaLegs().level, activeSec: Math.round(d.totals.activeSec), outings: d.totals.outings, places: Object.keys(d.places).length, weeks: Object.keys(d.weeks).length }; };
const never = (a: ReturnType<typeof earned>, b: ReturnType<typeof earned>): boolean => (Object.keys(a) as (keyof typeof a)[]).every((k) => b[k] >= a[k]);
/** a kept week: six active minutes on the Monday of the week of `d` (and something found, and a mark) */
const keepWeek = (s: Store, d: Date): Page => { const p = open(s, d); swim(p, 360); p.book.note('creature:luma'); end(p, 'swim', 4, 3); return p; };
const MON = (n: number): Date => day(2027, 2, 1 + 7 * n);   // 2027-02-01 is a Monday

// ------------------------------------------------------------------ five days away, and four
{
  const s = mem();
  let p = keepWeek(s, MON(0));
  const had = earned(p);
  p = open(s, day(2027, 2, 5));                               // four days on
  ok('four days away is not a welcome back: the usual plan', p.book.daysAway === 4 && !p.book.welcomeBack && p.book.planNow().why === 'usual' && types(p, 'welcome:back') === 0);
  p = open(s, day(2027, 2, 6));                               // five
  ok('five days away is: said once on the bus with the number of days, a gift toward sea legs, an easy Dip', p.book.daysAway === 5 && p.book.welcomeBack && types(p, 'welcome:back') === 1 && p.events.find((e) => e.type === 'welcome:back')!.data.days === 5 && p.arcade.progress.data.sealegs.bonusSec === 180 && p.book.planNow().length === 'dip' && p.book.planNow().mood === 'calm');
  ok('nothing earned is less than it was', never(had, earned(p)), { had, now: earned(p) });
  swim(p, 200); end(p, 'dip', 5, 2);
  const words = [...said(p), p.book.today().tideWords, p.book.today().log.nextLine, ...p.book.today().coming.map((c) => c.line)];
  ok('no toast, ending or line of that day says anything about having been away', words.every((w) => !BLAME.test(w)), words.filter((w) => BLAME.test(w)));
}

// ------------------------------------------------------------------ a missed week, and two
{
  const s = mem();
  keepWeek(s, MON(0));
  keepWeek(s, MON(1));
  const had = earned(open(s, day(2027, 2, 14)));
  // the third week is missed; back on the Wednesday of the fourth
  let p = open(s, day(2027, 2, 24));
  let t = p.arcade.progress.tide();
  ok('one week missed: the tide has held its two weeks, and says how to keep this one, with no word of the one that was quiet', t.state === 'holding' && t.weeks === 2 && t.best === 2 && !BLAME.test(tideWords(t)), { state: t.state, weeks: t.weeks, words: tideWords(t) });
  ok('the log is where it was: the third chapter (two kept weeks before this one), every entry and mark kept', p.book.chapter() === 3 && never(had, earned(p)), { chapter: p.book.chapter(), had, now: earned(p) });
  ok('it is a welcome back (ten days), and an easy Dip', p.book.welcomeBack && (p.book.daysAway ?? 0) >= 9 && p.book.planNow().length === 'dip');
  swim(p, 320); end(p, 'dip', 4, 2);
  t = p.arcade.progress.tide();
  ok('five minutes in the fourth week: the tide is in, three weeks running, the quiet week absorbed', t.state === 'in' && t.weeks === 3 && t.absorbed === 1 && t.best === 3 && p.toasts.some((x) => /3 weeks running/.test(x)), { t: [t.state, t.weeks, t.absorbed], toasts: p.toasts });
  const mid = earned(p);

  // then two weeks missed (the fifth and sixth); back in the seventh
  p = open(s, MON(6));
  t = p.arcade.progress.tide();
  ok('two weeks missed: the tide is resting, never "broken"; the longest run is remembered', t.state === 'resting' && t.weeks === 0 && t.best === 3 && /resting/.test(tideWords(t)) && /longest run is 3 weeks/.test(tideWords(t)) && !BLAME.test(tideWords(t)), tideWords(t));
  ok('the log has not gone back a page (three kept weeks: the fourth chapter), and nothing earned is less', p.book.chapter() === 4 && never(mid, earned(p)), { chapter: p.book.chapter() });
  swim(p, 300); end(p, 'dip');
  t = p.arcade.progress.tide();
  ok('five minutes brings it in again: a new run of one beside the old best of three', t.state === 'in' && t.weeks === 1 && t.best === 3);
  ok('through all of it no line blamed anybody', said(p).every((w) => !BLAME.test(w)), said(p).filter((w) => BLAME.test(w)));
  // a year away
  p = open(s, day(2028, 2, 14));
  ok('a year away: welcomed back, the log on the page it had reached, every entry kept, the best run still three', p.book.welcomeBack && p.book.chapter() === 5 && never(mid, earned(p)) && p.arcade.progress.tide().best === 3, { chapter: p.book.chapter(), away: p.book.daysAway });
}

// ------------------------------------------------------------------ the whale's weekend
{
  const [sat, sun] = whaleWeekend(2027, 2);                   // March 2027
  ok('the whale\'s weekend is the first Saturday of the month and the Sunday after it (6 and 7 March 2027)', dayKey(sat) === '2027-03-06' && dayKey(sun) === '2027-03-07' && sat.getDay() === 6);
  ok('she is close inshore on those two days and on neither side of them', isWhaleDay(day(2027, 3, 6)) && isWhaleDay(day(2027, 3, 7, 23, 59)) && !isWhaleDay(day(2027, 3, 5, 23, 59)) && !isWhaleDay(day(2027, 3, 8, 0, 1)) && !isWhaleDay(day(2027, 3, 13)));
  ok('a month that begins on a Sunday: her weekend is the 7th and 8th, not the 1st (August 2027)', dayKey(whaleWeekend(2027, 7)[0]) === '2027-08-07' && !isWhaleDay(day(2027, 8, 1)));
  ok('a month that begins on a Saturday: the 1st and 2nd (May 2027)', isWhaleDay(day(2027, 5, 1)) && isWhaleDay(day(2027, 5, 2)) && !isWhaleDay(day(2027, 5, 8)));
  const s = mem();
  const p = open(s, day(2027, 3, 6));
  ok('on the day the conditions say so, in words too', p.book.conditions().whale && /humpback/.test(p.book.conditions().words));
  swim(p, 60); end(p, 'dip');
  ok('being out on it is in the log (kept at once; shown when its chapter, the fourth, opens)', !!p.arcade.progress.data.log.entries['day:whale'] && p.arcade.progress.data.log.entries['day:whale'] === '2027-03-06');
  ok('the Friday before, it is what is coming: tomorrow', coming(day(2027, 3, 5)).find((c) => c.what === 'whale')?.inDays === 1);
}

// ------------------------------------------------------------------ the full moon
{
  const first = nextDay(day(2027, 1, 1), isMoonNight, true)!;
  const nights: string[] = [];
  for (let i = -3; i < 9; i++) { const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, 12); if (isMoonNight(d)) nights.push(dayKey(d)); }
  ok('a moon is five nights: the fullest and two either side (January 2027: the 20th to the 24th; the moon is full on the 22nd)', nights.length === 5 && nights[0] === '2027-01-20' && nights[4] === '2027-01-24', nights);
  const full = day(2027, 1, 22);
  ok('on a moon night an outing after dusk is moonlit; the same day at noon is an ordinary day; so is the night of the new moon', dayConditions(new Date(2027, 0, 22, 21)).moonlit && dayConditions(new Date(2027, 0, 22, 21)).sky === 'moonlit' && !dayConditions(full).moonlit && !dayConditions(new Date(2027, 0, 7, 21)).moonlit);
  ok('after midnight it is still that night until five', dayConditions(new Date(2027, 0, 23, 2)).moonlit && !dayConditions(new Date(2027, 0, 23, 6)).moonlit);
  const s = mem();
  const p = open(s, new Date(2027, 0, 22, 21));
  swim(p, 60); end(p, 'dip');
  ok('a moonlit outing is in the log (for the fifth chapter)', p.arcade.progress.data.log.entries['day:moonlit'] === '2027-01-22');
  // a moon every month of the year, 29 or 30 days apart
  const moons: Date[] = [];
  let d = day(2027, 1, 1);
  for (let i = 0; i < 12; i++) { let m = nextDay(d, isMoonNight, true)!; while (isMoonNight(new Date(m.getFullYear(), m.getMonth(), m.getDate() + 1, 12))) m = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 1, 12); moons.push(m); d = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 10, 12); }
  const gapsD = moons.slice(1).map((m, i) => Math.round((m.getTime() - moons[i].getTime()) / 86400000));
  ok('twelve moons in 2027, 29 or 30 days apart', gapsD.every((g) => g === 29 || g === 30), gapsD);
}

// ------------------------------------------------------------------ a new month
{
  const s = mem();
  let p = open(s, day(2027, 1, 30));
  ok('the monthly lighthouse run is on offer until it is swum that month', p.book.monthlyDue() && monthlyRunDue({}, day(2027, 1, 30)));
  p.arcade.progress.data.monthly[monthKey(day(2027, 1, 30))] = { seconds: 141, date: '2027-01-30' }; p.arcade.progress.save();
  p = open(s, day(2027, 1, 31, 23, 59));
  ok('swum on the 30th, it is not offered again on the 31st', !p.book.monthlyDue() && coming(day(2027, 1, 31), p.arcade.progress.data.monthly).some((c) => c.what === 'monthly' && c.inDays === 1));
  p = open(s, new Date(2027, 1, 1, 0, 1));
  ok('a minute into February it is on offer again, and January\'s run is still on record to swim beside', p.book.monthlyDue() && p.arcade.progress.data.monthly['2027-01'].seconds === 141);
  ok('December into January: the same, across the year (and 1 January 2027 is still in the last week of 2026)', monthlyRunDue({ '2026-12': {} }, day(2027, 1, 1)) && !monthlyRunDue({ '2026-12': {} }, day(2026, 12, 31)) && weekKey(day(2027, 1, 1)) === '2026-W53' && weekKey(day(2027, 1, 4)) === '2027-W01');
  ok('the line about what is next never promises the past', [day(2027, 1, 31), day(2027, 2, 28), day(2027, 12, 31)].every((x) => nextDifferent(x, {}).length > 0 && coming(x).every((c) => c.inDays >= 1)));
}

// ------------------------------------------------------------------ the clocks go forward, and back
{
  // spring forward: Sunday 2027-03-14, 02:00 becomes 03:00 (a 23-hour day)
  const before = new Date(2027, 2, 14, 1, 59, 50), after = new Date(2027, 2, 14, 3, 0, 10);
  ok('(the zone is one whose clocks change: twenty seconds of real time span 01:59:50 to 03:00:10 on 14 March 2027)', after.getTime() - before.getTime() === 20000, after.getTime() - before.getTime());
  const s = mem();
  const p = open(s, before);
  swim(p, 10); p.at.now = after; swim(p, 10); end(p, 'dip');
  const wk = p.arcade.progress.weekDays();
  ok('a swim across the missing hour is twenty seconds on one day', wk.days[6].day === '2027-03-14' && wk.days[6].sec === 20 && wk.totalSec === 20, wk.days.map((d) => d.sec));
  ok('the week of the change has seven days, each once, Monday to Sunday', weekDayKeys(after).join() === '2027-03-08,2027-03-09,2027-03-10,2027-03-11,2027-03-12,2027-03-13,2027-03-14' && weekDayKeys(new Date(2027, 2, 15, 0, 30)).join().startsWith('2027-03-15'));
  ok('days away are whole days across it: Saturday to Monday is two, to the Friday after is six', daysAway({ a: { activeSec: 60, days: ['2027-03-13'], sessions: 1 } }, day(2027, 3, 15)) === 2 && daysAway({ a: { activeSec: 60, days: ['2027-03-13'], sessions: 1 } }, new Date(2027, 2, 19, 0, 5)) === 6);
  // the page's clock moved on by whole days across it keeps its hour
  const q = open(mem(), new Date(2027, 2, 13, 9, 30));
  q.k.clock.advance(1); const a1 = q.k.clock.now(); q.k.clock.advance(1); const a2 = q.k.clock.now();
  ok('moving the game\'s date on a day at a time across it keeps the hour and never skips or repeats a day', dayKey(a1) === '2027-03-14' && dayKey(a2) === '2027-03-15' && a1.getHours() === 9 && a2.getHours() === 9);
  // fall back: Sunday 2027-11-07, 02:00 becomes 01:00 (a 25-hour day)
  const f0 = new Date(2027, 10, 7, 0, 30), f1 = new Date(f0.getTime() + 3 * 3600 * 1000);
  ok('(three hours after 00:30 on 7 November 2027 it is 02:30, not 03:30)', f1.getHours() === 2 && dayKey(f1) === '2027-11-07');
  const s2 = mem();
  const r = open(s2, f0);
  swim(r, 15); r.at.now = new Date(f0.getTime() + 3600 * 1000); swim(r, 15); r.at.now = f1; swim(r, 15); end(r, 'dip');
  ok('a swim through the hour that comes twice is forty-five seconds on that one day', r.arcade.progress.weekDays().days[6].sec === 45 && r.arcade.progress.thisWeek().days.join() === '2027-11-07');
  ok('the day after it is one day away, the Saturday after is six: a welcome back', daysAway(r.arcade.progress.data.weeks, day(2027, 11, 8)) === 1 && open(s2, day(2027, 11, 13)).book.welcomeBack);
  const t = tideView({ [weekKey(day(2027, 11, 1))]: { activeSec: 400, days: ['2027-11-01'], sessions: 1 }, [weekKey(day(2027, 11, 8))]: { activeSec: 400, days: ['2027-11-08'], sessions: 1 } }, day(2027, 11, 8));
  ok('the weeks either side of it are two weeks running', t.weeks === 2 && t.state === 'in');
}

// ------------------------------------------------------------------ the date changes under an open page
{
  const s = mem();
  const p = open(s, new Date(2027, 1, 7, 23, 59, 40));        // Sunday night, the end of a week
  swim(p, 200);
  const sun = p.arcade.progress.thisWeek().activeSec;
  p.at.now = new Date(2027, 1, 8, 0, 0, 20);                  // Monday, a new week
  swim(p, 320);
  const mon = p.arcade.progress.thisWeek();
  ok('a swim from Sunday night into Monday: Sunday\'s seconds stay in the week that was, Monday\'s begin the new one', sun === 200 && mon.activeSec === 320 && mon.days.join() === '2027-02-08' && p.arcade.progress.data.weeks[weekKey(new Date(2027, 1, 7, 12))].activeSec === 200, { sun, mon: mon.activeSec });
  ok('the new week is kept by its own five minutes, said once', p.toasts.filter((x) => /tide is in/i.test(x)).length === 1, p.toasts);
  end(p, 'swim');
  ok('the outing that crossed midnight is recorded once, on the day it began, and nothing is counted twice', p.arcade.progress.data.outings.length === 1 && p.arcade.progress.data.outings[0].date === '2027-02-07' && Math.round(p.arcade.progress.data.totals.activeSec) === 520);
  // the machine's clock put BACK (a traveller, a mistake): nothing earned is lost, nobody is told off
  const had = earned(p);
  const back = open(s, day(2027, 1, 20));
  ok('opened with the clock put back three weeks: every entry, mark and week is still there, nothing is said about absence, and no welcome back is invented', never(had, earned(back)) && !back.book.welcomeBack && said(back).every((w) => !BLAME.test(w)), { had, now: earned(back), away: back.book.daysAway });
  swim(back, 30); end(back, 'dip');
  const fwd = open(s, day(2027, 2, 9));
  ok('and forward again: the weeks that were kept are as they were', fwd.arcade.progress.data.weeks[weekKey(day(2027, 2, 8))].activeSec === 320 && never(had, earned(fwd)));
}
done();
