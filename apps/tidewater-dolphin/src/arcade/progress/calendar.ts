// The calendar — everything the bay does on a date, computed from the local date alone. No
// server, no account: the same for everyone on the same day.
//
//   today's current     the route, events, hour and weather of the day (director/compose.ts draws
//                       them from kernel.clock streams; the conditions are here)
//   the whale's weekend the humpback comes close inshore on the first weekend of each month
//   the moon            on the real full moon, and two nights either side, an outing after dusk is
//                       moonlit
//   the swell           a few days a month a long swell runs
//   the monthly run     on the first day played in each month the current offers the lighthouse run,
//                       the same route every month, with last month's run beside you
//
// Nothing here expires: every one of these comes round again.

import { dayKey, hashString, mulberry32 } from '../kernel/clock';

const DAY_MS = 86400000;
const SYNODIC = 29.530588853;
/** a new moon: 2000-01-06 18:14 UTC */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

const at = (d: Date, days: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12, 0, 0, 0);
const noon = (d: Date): Date => at(d, 0);

/** the moon's phase at a moment: 0 new, 0.5 full, toward 1 new again */
export function moonPhase(d: Date): number {
  const p = ((d.getTime() - NEW_MOON_MS) / DAY_MS / SYNODIC) % 1;
  return p < 0 ? p + 1 : p;
}

/** days from full moon at local midnight ending this day's evening (0 = tonight is the full moon) */
export function daysFromFullMoon(d: Date): number {
  // judged at the coming night: 22:00 local
  const p = moonPhase(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 22, 0, 0, 0));
  return Math.abs(p - 0.5) * SYNODIC;
}

/** the night of the full moon, or within two nights of it: five nights. (The nights are a day
 *  apart and the moon is full at any hour, so the night nearest the full moon can be up to half a
 *  day from it: two nights either side of THAT night reach to two and a half days. With 2.0 here
 *  only four nights ever qualified.) */
export function isMoonNight(d: Date): boolean {
  return daysFromFullMoon(d) <= 2.5;
}

/** after dusk by the player's own clock (the moon only shows to those who come at night) */
export function afterDusk(d: Date): boolean {
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= 18 || h < 5;
}

/** the first Saturday of a month, and the Sunday after it */
export function whaleWeekend(year: number, month: number): [Date, Date] {
  const first = new Date(year, month, 1, 12);
  const sat = new Date(year, month, 1 + ((6 - first.getDay() + 7) % 7), 12);
  return [sat, at(sat, 1)];
}

export function isWhaleDay(d: Date): boolean {
  const [a, b] = whaleWeekend(d.getFullYear(), d.getMonth());
  const k = dayKey(d);
  return k === dayKey(a) || k === dayKey(b);
}

/** A few days a month a long swell runs: it arrives and stays two days, twice a month, on days
 *  drawn from the month itself (the same for everyone). */
export function isLongSwell(d: Date): boolean {
  const h = hashString(`tidewater:swell:${dayKey(d).slice(0, 7)}`);
  const first = 3 + (h % 10), second = 16 + ((h >>> 8) % 10);
  const day = d.getDate();
  return day === first || day === first + 1 || day === second || day === second + 1;
}

/** the first day from `d` (today included when `includeToday`) on which `test` holds, within `limit` days */
export function nextDay(d: Date, test: (x: Date) => boolean, includeToday = false, limit = 62): Date | null {
  for (let i = includeToday ? 0 : 1; i <= limit; i++) {
    const x = at(d, i);
    if (test(x)) return x;
  }
  return null;
}

export const monthKey = (d: Date): string => dayKey(d).slice(0, 7);

/** the monthly lighthouse run is on offer until it has been swum this month */
export function monthlyRunDue(monthly: Record<string, unknown>, d: Date): boolean {
  return !monthly[monthKey(d)];
}

export function lastMonthKey(d: Date): string {
  return monthKey(new Date(d.getFullYear(), d.getMonth() - 1, 15));
}

// ------------------------------------------------------------------ the day's conditions

export type Sky = 'clear' | 'gold' | 'haze' | 'overcast' | 'moonlit';

export interface DayConditions {
  date: string;
  /** hour of the day in the world, 0..24 */
  hour: number;
  sky: Sky;
  /** 0 calm … 1 a long swell */
  swell: number;
  longSwell: boolean;
  moonlit: boolean;
  whale: boolean;
  /** a few words for the Today screen and the ending: 'Gold evening, a long swell running' */
  words: string;
}

/** The hours a day can have. They stop at 17.4: measured on 2026-12-06, the world as it stands is
 *  readable under water up to about 17.5 and black from 18 on (a fine sunset above, nothing below),
 *  and its night is black everywhere. Later hours and the moonlit night belong to 08 The Bay, which
 *  owns how the world is lit; `DayConditions.moonlit` still says when the night should be one. */
export const LAST_READABLE_HOUR = 17.4;
const HOURS: { hour: number; sky: Sky; words: string; w: number }[] = [
  { hour: 8.6, sky: 'haze', words: 'Early, with haze on the water', w: 2 },
  { hour: 10.8, sky: 'clear', words: 'A clear morning', w: 3 },
  { hour: 13.0, sky: 'clear', words: 'High clear noon', w: 2 },
  { hour: 15.2, sky: 'haze', words: 'A soft afternoon', w: 3 },
  { hour: 16.4, sky: 'gold', words: 'Late light, turning gold', w: 3 },
  { hour: 17.4, sky: 'gold', words: 'Gold evening', w: 3 },
  { hour: 12.2, sky: 'overcast', words: 'Overcast and still', w: 1 },
];

/** The hour, sky and swell of a date. `now` carries the player's own clock: on a moon night an
 *  outing after dusk is moonlit; otherwise everyone gets the same bay that day.
 *  (08 The Bay owns how the world is made to look like this; until it publishes world:time, the
 *  director sets the hour itself through Tidewater's own time-of-day setting.) */
export function dayConditions(now: Date): DayConditions {
  const date = dayKey(now);
  const rnd = mulberry32(hashString(`tidewater:${date}:weather`));
  const longSwell = isLongSwell(now);
  const whale = isWhaleDay(now);
  const moonlit = isMoonNight(now) && afterDusk(now);
  let pick = HOURS[0];
  const total = HOURS.reduce((s, h) => s + h.w, 0);
  let r = rnd() * total;
  for (const h of HOURS) { r -= h.w; if (r <= 0) { pick = h; break; } }
  // a long swell comes under a grey sky as often as not
  let sky = pick.sky, hour = pick.hour, words = pick.words;
  if (longSwell && rnd() < 0.5) { sky = 'overcast'; hour = 11.5 + rnd() * 3; words = 'Overcast'; }
  if (moonlit) { sky = 'moonlit'; hour = 21.6; words = 'A full moon on the water'; }
  const swell = longSwell ? 0.75 + rnd() * 0.25 : 0.15 + rnd() * 0.35;
  if (longSwell) words += ', a long swell running';
  if (whale) words += '. The humpback is close inshore';
  return { date, hour: Math.round(hour * 100) / 100, sky, swell: Math.round(swell * 100) / 100, longSwell, moonlit, whale, words };
}

// ------------------------------------------------------------------ what is coming

export interface Coming { what: 'whale' | 'moon' | 'swell' | 'monthly' | 'tomorrow'; date: string; inDays: number; line: string }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const when = (from: Date, to: Date): { inDays: number; word: string } => {
  const inDays = Math.round((noon(to).getTime() - noon(from).getTime()) / DAY_MS);
  const word = inDays <= 0 ? 'today' : inDays === 1 ? 'tomorrow' : inDays < 7 ? `on ${WEEKDAYS[to.getDay()]}` : `in ${Math.round(inDays / 7)} week${Math.round(inDays / 7) === 1 ? '' : 's'}`;
  return { inDays, word };
};

/** the next few things on the calendar after today, soonest first */
export function coming(now: Date, monthly: Record<string, unknown> = {}): Coming[] {
  const out: Coming[] = [];
  const add = (what: Coming['what'], d: Date | null, line: (w: string) => string): void => {
    if (!d) return;
    const w = when(now, d);
    out.push({ what, date: dayKey(d), inDays: w.inDays, line: line(w.word) });
  };
  add('whale', nextDay(now, isWhaleDay), (w) => `The humpback comes close inshore ${w}.`);
  add('moon', nextDay(now, isMoonNight), (w) => `The moon is near full ${w}. Come after dark.`);
  add('swell', nextDay(now, isLongSwell), (w) => `A long swell arrives ${w}.`);
  // the monthly run comes round on the first of next month (or is still on offer this month)
  const firstOfNext = new Date(now.getFullYear(), now.getMonth() + 1, 1, 12);
  if (!monthlyRunDue(monthly, now)) add('monthly', firstOfNext, (w) => `The lighthouse run comes round again ${w}.`);
  out.sort((a, b) => a.inDays - b.inDays);
  out.push({ what: 'tomorrow', date: dayKey(at(now, 1)), inDays: 1, line: 'Tomorrow the current runs somewhere else.' });
  return out;
}

/** The one line at the end of an outing about when the bay will next be different. It is a promise,
 *  so it names only what the world will really show. The moonlit night, the humpback close inshore
 *  and the long swell are 08 The Bay's to show (until it does, the night is black and the hour is a
 *  stand-in that stops at 17.4: a player told "come after dark" would find the afternoon). With
 *  `worldShowsTheDay` false only the monthly run and tomorrow's current are promised: those are the
 *  director's own and are true in any build. */
export function nextDifferent(now: Date, monthly: Record<string, unknown> = {}, worldShowsTheDay = true): string {
  const c = coming(now, monthly).filter((x) => worldShowsTheDay || x.what === 'monthly' || x.what === 'tomorrow');
  // something within the week beats "tomorrow"; otherwise tomorrow's current is the truth
  const soon = c.find((x) => x.what !== 'tomorrow' && x.inDays <= 6);
  return (soon ?? c[c.length - 1]).line;
}
