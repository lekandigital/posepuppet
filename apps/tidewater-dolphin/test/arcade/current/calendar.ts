// The calendar (src/arcade/progress/calendar.ts): everything the bay does on a date, from the
// local date alone. The moon against real full moons, the whale's weekend, long-swell days, the
// day's conditions, what is coming, the monthly run.   npx tsx test/arcade/current/calendar.ts
import { ok, done } from '../_t';
import {
  moonPhase, daysFromFullMoon, isMoonNight, afterDusk, whaleWeekend, isWhaleDay, isLongSwell, nextDay, monthKey, monthlyRunDue, lastMonthKey,
  dayConditions, coming, nextDifferent,
} from '../../../src/arcade/progress/calendar';
import { dayKey } from '../../../src/arcade/kernel/clock';
import { deepEqual, says } from './fixtures/_h';

const DAY_MS = 86400000;
const day = (y: number, m: number, d: number, h = 12): Date => new Date(y, m, d, h, 0, 0, 0);
const plus = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours());
const daysIn = (y: number, m: number): number => new Date(y, m + 1, 0).getDate();
const everyDay = (y: number): Date[] => { const out: Date[] = []; for (let m = 0; m < 12; m++) for (let d = 1; d <= daysIn(y, m); d++) out.push(day(y, m, d)); return out; };

// ---- the moon, against real ones (times from published almanacs, UTC)
const FULL_DEC_2026 = new Date(Date.UTC(2026, 11, 24, 1, 28));
const FULL_JAN_2027 = new Date(Date.UTC(2027, 0, 22, 12, 17));
const NEW_DEC_2026 = new Date(Date.UTC(2026, 11, 9, 0, 52));
{
  const a = moonPhase(FULL_DEC_2026), b = moonPhase(FULL_JAN_2027), c = moonPhase(NEW_DEC_2026);
  ok('the full moon of 24 December 2026 (01:28 UTC) is full here too', Math.abs(a - 0.5) < 0.03, a);
  ok('the full moon of 22 January 2027 (12:17 UTC) is full here too', Math.abs(b - 0.5) < 0.03, b);
  ok('the new moon of 9 December 2026 is new here too', Math.min(c, 1 - c) < 0.03, c);
  ok('the phase runs 0 to 1 and moves forward about a thirtieth a day', [0, 1, 2, 3, 4, 5].every((i) => { const p = moonPhase(new Date(FULL_DEC_2026.getTime() + i * DAY_MS)); return p >= 0 && p < 1; }) && Math.abs(moonPhase(new Date(NEW_DEC_2026.getTime() + DAY_MS)) - c - 1 / 29.530588853 + (c > 0.97 ? 1 : 0)) < 1e-6);
  ok('a year far in the past still gives a phase between 0 and 1', moonPhase(new Date(Date.UTC(1990, 5, 1))) >= 0 && moonPhase(new Date(Date.UTC(1990, 5, 1))) < 1);
}
for (const [name, full] of [['December 2026', FULL_DEC_2026], ['January 2027', FULL_JAN_2027]] as [string, Date][]) {
  // the player's own date when the moon is really full, and the nights (22:00) around it
  const date = new Date(full.getFullYear(), full.getMonth(), full.getDate(), 22);
  // the night this calendar holds to be the fullest (it keeps a mean moon, which runs a few hours off the real one)
  const centre = [-2, -1, 0, 1, 2].map((i) => plus(date, i)).sort((p, q) => daysFromFullMoon(p) - daysFromFullMoon(q))[0];
  const flags = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map((i) => isMoonNight(plus(centre, i)));
  const shown = flags.map((f) => (f ? 1 : 0)).join('');
  ok(`${name}: the fullest night here is within a day of the real full moon`, Math.abs(centre.getTime() - full.getTime()) < DAY_MS && daysFromFullMoon(centre) <= 0.5, { fullest: dayKey(centre), real: full.toISOString(), days: daysFromFullMoon(centre) });
  ok(`${name}: the date of the real full moon is a moon night, and so are the days either side of it`, isMoonNight(date) && isMoonNight(plus(date, -1)) && isMoonNight(plus(date, 1)) && isMoonNight(day(date.getFullYear(), date.getMonth(), date.getDate(), 9)), dayKey(date));
  ok(`${name}: the full moon and two nights either side: five nights`, flags.slice(5, 10).every(Boolean), shown);
  ok(`${name}: … and no more`, flags.filter(Boolean).length === 5 && !flags[4] && !flags[10], shown);
  ok(`${name}: six days away is an ordinary night`, !isMoonNight(plus(centre, 6)) && !isMoonNight(plus(centre, -6)) && !isMoonNight(plus(centre, 12)) && !isMoonNight(plus(date, 6)) && !isMoonNight(plus(date, -6)));
}
{
  const nights = everyDay(2027).filter(isMoonNight);
  // runs of consecutive moon nights
  const runs: number[] = [];
  let run = 0;
  for (const d of everyDay(2027)) { if (isMoonNight(d)) run++; else if (run) { runs.push(run); run = 0; } }
  if (run) runs.push(run);
  ok('through 2027 the moon comes round twelve or thirteen times, five nights each', (runs.length === 12 || runs.length === 13) && runs.slice(1, -1).every((r) => r === 5) && nights.length >= 58 && nights.length <= 65, { runs, nights: nights.length });
  ok('whether it is a moon night does not depend on the hour of the day asked', everyDay(2027).every((d) => isMoonNight(d) === isMoonNight(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 3)) && isMoonNight(d) === isMoonNight(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59))));
  ok('after dusk is by the player\'s own clock: from six in the evening until five in the morning', afterDusk(day(2026, 11, 6, 18)) && afterDusk(day(2026, 11, 6, 23)) && afterDusk(day(2026, 11, 6, 0)) && afterDusk(day(2026, 11, 6, 4)) && !afterDusk(day(2026, 11, 6, 5)) && !afterDusk(day(2026, 11, 6, 12)) && !afterDusk(new Date(2026, 11, 6, 17, 59)));
}

// ---- the whale's weekend: the first Saturday of the month and the Sunday after it
{
  const bad: string[] = [];
  let whaleDays = 0;
  for (const y of [2026, 2027]) for (let m = 0; m < 12; m++) {
    const [sat, sun] = whaleWeekend(y, m);
    const good = sat.getDay() === 6 && sun.getDay() === 0 && sat.getMonth() === m && sun.getMonth() === m && sat.getFullYear() === y && sat.getDate() >= 1 && sat.getDate() <= 7 && sun.getDate() === sat.getDate() + 1 && sun.getDate() <= 8
      && isWhaleDay(sat) && isWhaleDay(sun) && !isWhaleDay(plus(sat, -1)) && !isWhaleDay(plus(sun, 1)) && !isWhaleDay(plus(sat, 7)) && !isWhaleDay(plus(sat, -7));
    if (!good) bad.push(`${y}-${m + 1}: ${dayKey(sat)} ${dayKey(sun)}`);
    for (let d = 1; d <= daysIn(y, m); d++) if (isWhaleDay(day(y, m, d))) whaleDays++;
  }
  ok('every month of 2026 and 2027: the first Saturday and the day after, and no other day', bad.length === 0 && whaleDays === 48, bad.length ? bad : whaleDays);
  ok('known ones: 5 and 6 December 2026, 2 and 3 January 2027, 1 and 2 May 2027', dayKey(whaleWeekend(2026, 11)[0]) === '2026-12-05' && dayKey(whaleWeekend(2026, 11)[1]) === '2026-12-06' && dayKey(whaleWeekend(2027, 0)[0]) === '2027-01-02' && dayKey(whaleWeekend(2027, 4)[0]) === '2027-05-01' && dayKey(whaleWeekend(2027, 4)[1]) === '2027-05-02');
  ok('a whale day is a whale day at any hour', isWhaleDay(day(2026, 11, 5, 0)) && isWhaleDay(new Date(2026, 11, 6, 23, 59)) && !isWhaleDay(day(2026, 11, 7, 0)));
}

// ---- the long swell: a few days a month, the same for everyone
{
  const counts: number[] = [];
  for (let m = 0; m < 12; m++) { let n = 0; for (let d = 1; d <= daysIn(2027, m); d++) if (isLongSwell(day(2027, m, d))) n++; counts.push(n); }
  ok('a long swell runs on a few days of every month of 2027 (at least one, at most eight)', counts.every((n) => n >= 1 && n <= 8), counts);
  const total = counts.reduce((a, b) => a + b, 0);
  ok('about one day in eight over the year', total >= 30 && total <= 62, total);
  ok('the same date always gives the same answer, at any hour', everyDay(2027).every((d) => isLongSwell(d) === isLongSwell(new Date(d.getTime())) && isLongSwell(d) === isLongSwell(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 1)) && isLongSwell(d) === isLongSwell(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23))));
  const y26 = everyDay(2026).filter(isLongSwell).length;
  ok('2026 has its long-swell days too', y26 >= 30 && y26 <= 62, y26);
}

// ---- finding the next day something happens
{
  const from = day(2026, 11, 6);
  ok('nextDay skips today unless asked to count it', dayKey(nextDay(from, isWhaleDay)!) === '2027-01-02' && dayKey(nextDay(from, isWhaleDay, true)!) === '2026-12-06' && dayKey(nextDay(day(2026, 11, 4), isWhaleDay)!) === '2026-12-05');
  ok('nextDay gives up (null) when nothing happens within its limit', nextDay(from, () => false) === null && nextDay(from, isWhaleDay, false, 10) === null);
}

// ---- the day's conditions: the same bay for everyone that day
{
  const a = dayConditions(day(2026, 11, 8, 12)), b = dayConditions(day(2026, 11, 8, 12));
  ok('the same date gives the same conditions', deepEqual(a, b) && a.date === '2026-12-08', a);
  ok('… at whatever hour of the day it is asked for', deepEqual(a, dayConditions(day(2026, 11, 8, 7))) && deepEqual(a, dayConditions(new Date(2026, 11, 8, 17, 59))) && deepEqual(a, dayConditions(day(2026, 11, 8, 23))), dayConditions(day(2026, 11, 8, 23)));
  const fortnight = Array.from({ length: 14 }, (_, i) => dayConditions(day(2026, 11, 6 + i)));
  const hours = new Set(fortnight.map((c) => c.hour)), skies = new Set(fortnight.map((c) => c.sky));
  ok('fourteen consecutive dates give at least four different hours of the day', hours.size >= 4, [...hours]);
  ok('… and at least three kinds of sky', skies.size >= 3, [...skies]);
  let same = 0;
  for (let i = 1; i < fortnight.length; i++) if (fortnight[i].hour === fortnight[i - 1].hour && fortnight[i].sky === fortnight[i - 1].sky && fortnight[i].longSwell === fortnight[i - 1].longSwell) same++;
  ok('two days running rarely look the same', same <= 3, same);
  const year = everyDay(2027).map((d) => dayConditions(d));
  ok('every day of 2027: an hour of daylight, a swell between 0 and 1, and words for it', year.every((c) => c.hour >= 6 && c.hour <= 20 && c.swell >= 0 && c.swell <= 1 && c.words.length >= 8 && !c.moonlit && c.sky !== 'moonlit'), year.find((c) => !(c.hour >= 6 && c.hour <= 20)));
  ok('the flags are the calendar\'s own', everyDay(2027).every((d) => { const c = dayConditions(d); return c.longSwell === isLongSwell(d) && c.whale === isWhaleDay(d) && c.date === dayKey(d); }));
  ok('a long swell is a bigger sea than an ordinary day, and the words say so', year.filter((c) => c.longSwell).every((c) => c.swell >= 0.75 && c.words.includes('long swell')) && year.filter((c) => !c.longSwell).every((c) => c.swell <= 0.5 && !c.words.includes('long swell')));
  ok('the words mention the humpback on her weekend only', year.every((c) => c.words.includes('humpback') === c.whale));
  const kinds = new Set(year.map((c) => `${c.hour}|${c.sky}`));
  ok('over a year the bay is seen at many hours', kinds.size >= 7, kinds.size);
}
{
  // moonlit: only on a moon night, and only to those who come after dusk
  const wrong: string[] = [];
  let moonlit = 0;
  for (const d of everyDay(2027)) for (const h of [3, 9, 12, 17, 18, 21, 23]) {
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 30);
    const c = dayConditions(at);
    const want = isMoonNight(at) && afterDusk(at);
    if (c.moonlit !== want || (c.sky === 'moonlit') !== want || (want && !(c.hour > 20 || c.hour < 5))) wrong.push(`${dayKey(at)} ${h}h`);
    if (c.moonlit) moonlit++;
  }
  ok('the bay is moonlit only on a moon night and only after dusk; then the hour in the world is night', wrong.length === 0 && moonlit > 100, wrong.length ? wrong.slice(0, 5) : moonlit);
  const full = new Date(FULL_DEC_2026.getFullYear(), FULL_DEC_2026.getMonth(), FULL_DEC_2026.getDate(), 21, 0);
  const noon = new Date(full.getFullYear(), full.getMonth(), full.getDate(), 12, 0);
  ok('the night of the real full moon: moonlit after dark, an ordinary day at noon', dayConditions(full).moonlit && dayConditions(full).words.toLowerCase().includes('moon') && !dayConditions(noon).moonlit && dayConditions(noon).sky !== 'moonlit', [dayConditions(full), dayConditions(noon)]);
}

// ---- what is coming, and the one line at the end of an outing
{
  const NEVER = ['miss', 'lose', 'lost', 'last chance', 'expire', 'hurry', 'only today', 'before it', 'streak', 'don\'t', 'must', 'left to'];
  const bad: string[] = [];
  let unsorted = 0, noTomorrow = 0, empty = 0, past = 0;
  const whats = new Set<string>();
  for (const d of everyDay(2027)) {
    for (const monthly of [{}, { [monthKey(d)]: { seconds: 90, date: dayKey(d) } }] as Record<string, unknown>[]) {
      const c = coming(d, monthly);
      const body = c.slice(0, -1);
      if (body.some((x, i) => i > 0 && x.inDays < body[i - 1].inDays)) unsorted++;
      if (c[c.length - 1].what !== 'tomorrow' || c[c.length - 1].inDays !== 1 || c[c.length - 1].date !== dayKey(plus(d, 1))) noTomorrow++;
      if (c.some((x) => x.inDays < 1 || x.date <= dayKey(d))) past++;
      for (const x of c) { whats.add(x.what); for (const w of says(x.line, NEVER)) bad.push(`${w}: ${x.line}`); if (x.line.length < 12) empty++; }
      const line = nextDifferent(d, monthly);
      if (!line || line.length < 12) empty++;
      for (const w of says(line, NEVER)) bad.push(`${w}: ${line}`);
    }
  }
  ok('what is coming is listed soonest first, with tomorrow\'s current always last', unsorted === 0 && noTomorrow === 0, { unsorted, noTomorrow });
  ok('everything listed is still to come (never today, never the past)', past === 0, past);
  ok('the whale, the moon, the swell, the monthly run and tomorrow all appear over a year', ['whale', 'moon', 'swell', 'monthly', 'tomorrow'].every((w) => whats.has(w)), [...whats]);
  ok('no line, on any day of 2027, says miss, lose, last chance, expire or hurry', bad.length === 0, bad.slice(0, 4));
  ok('there is always a line about when the bay will next be different', empty === 0, empty);
  const c = coming(day(2026, 11, 6));
  ok('6 December 2026: a long swell on Saturday, the moon in a fortnight, the humpback after the new year', c[0].what === 'swell' && c[0].date === '2026-12-12' && c[0].inDays === 6 && c[0].line.includes('Saturday') && c.some((x) => x.what === 'whale' && x.date === '2027-01-02') && c.some((x) => x.what === 'moon'), c);
  ok('something within the week is the line; otherwise it is tomorrow\'s current', nextDifferent(day(2026, 11, 6)) === c[0].line && nextDifferent(day(2026, 11, 26)).startsWith("Tomorrow"), [nextDifferent(day(2026, 11, 6)), nextDifferent(day(2026, 11, 26))]);
  // (a promise only of what the world will show: until 08 lights the night and moves the sea, the director's own)
  {
    const promised = new Set<string>();
    let broken = 0;
    for (let i = 0; i < 365; i++) { const d = day(2027, 0, 1 + i); const line = nextDifferent(d, {}, false); promised.add(line.replace(/ (today|tomorrow|on \w+|in \d+ weeks?)\.$/, ' …')); if (/after dark|humpback|swell|moon/i.test(line)) broken++; }
    ok('while the world does not show the day itself, the line never promises a night, the humpback or a swell: on every day of 2027 it is the monthly run or tomorrow\'s current', broken === 0 && [...promised].every((l) => l.startsWith('Tomorrow') || l.startsWith('The lighthouse run')), [...promised]);
    ok('and the same calendar promises them again once the world shows the day (the moon, "come after dark")', nextDifferent(day(2026, 11, 20), {}, true).includes('after dark') && !nextDifferent(day(2026, 11, 20), {}, false).includes('after dark'), [nextDifferent(day(2026, 11, 20), {}, true), nextDifferent(day(2026, 11, 20), {}, false)]);
  }
  {
    // a long swell arrives and stays: two days running, twice a month
    let pairs = 0, lone = 0;
    for (let m = 0; m < 12; m++) {
      const days: number[] = [];
      for (let d = 1; d <= 31; d++) { const x = new Date(2027, m, d, 12); if (x.getMonth() === m && isLongSwell(x)) days.push(d); }
      for (const d of days) { if (days.includes(d + 1)) pairs++; else if (!days.includes(d - 1)) lone++; }
    }
    ok('a long swell stays two days running, twice in every month of 2027', pairs === 24 && lone === 0, { pairs, lone });
  }
  ok('a thing that happens tomorrow is said as "tomorrow", within the week by its weekday, later in weeks', coming(day(2026, 11, 4)).some((x) => x.what === 'whale' && x.inDays === 1 && x.line.includes('tomorrow')) && coming(day(2026, 11, 1)).some((x) => x.what === 'whale' && x.line.includes('on Saturday')) && coming(day(2026, 11, 7)).some((x) => x.what === 'whale' && /in \d weeks?\./.test(x.line)), coming(day(2026, 11, 7)));
}

// ---- the monthly lighthouse run
{
  const dec = day(2026, 11, 6);
  ok('months are keyed by year and month', monthKey(dec) === '2026-12' && lastMonthKey(dec) === '2026-11' && lastMonthKey(day(2027, 0, 15)) === '2026-12' && lastMonthKey(day(2027, 2, 31)) === '2027-02');
  ok('the run is on offer until it has been swum that month', monthlyRunDue({}, dec) && !monthlyRunDue({ '2026-12': { seconds: 96, date: '2026-12-02' } }, dec) && monthlyRunDue({ '2026-11': { seconds: 99, date: '2026-11-03' } }, dec));
  ok('and comes round again with the new month', monthlyRunDue({ '2026-12': { seconds: 96, date: '2026-12-02' } }, day(2027, 0, 1)));
  const done1 = coming(dec, { '2026-12': { seconds: 96, date: '2026-12-02' } });
  ok('once swum, the calendar says when it comes round; while still on offer it says nothing about it', done1.some((x) => x.what === 'monthly' && x.date === '2027-01-01' && x.line.includes('lighthouse run')) && !coming(dec, {}).some((x) => x.what === 'monthly'), done1);
}

done();
