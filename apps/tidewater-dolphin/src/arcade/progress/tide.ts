// The weekly tide — pure logic (no storage, no clock of its own).
//
// A week is KEPT with five active minutes. The tide is the run of kept weeks. What is new in
// version 2 of the progress document:
//
//   one quiet week is absorbed   a single empty week between kept weeks does not end the run
//                                (the research favours gaps that can be repaired); two in a row
//                                let the run REST. It is never called broken, and the next kept
//                                week starts a new run beside the old best.
//   the world shows the week     at 75 active minutes the lighthouse is lit for the rest of the
//                                week, at 150 the harbour lanterns; nothing pushes past the harbour.
//   chapters                     the log opens one chapter for each kept week BEFORE this one, so a
//                                new chapter is something to come back to next week, not a prize
//                                handed over mid-session.
//
// The week still in progress never counts against the run: it is only "not kept yet".

import { dayKey, weekKey } from '../kernel/clock';

export const TIDE_KEEP_SEC = 5 * 60;
export const WEEK_MARKS_MIN = [75, 150] as const;
export const LIGHTHOUSE_SEC = WEEK_MARKS_MIN[0] * 60;
export const HARBOUR_SEC = WEEK_MARKS_MIN[1] * 60;

export interface WeekRecord {
  activeSec: number;
  days: string[];
  sessions: number;
  /** Each day's own active seconds, MEASURED as they were swum (kept from 2026-12-24 on). A day is
   *  here only for seconds that were counted on it; nothing is ever shared out into it afterwards. */
  byDay?: Record<string, number>;
  /** A week that was already under way when the days began to be kept: the seconds it had by then
   *  (which of its days they were swum on is not known), and the days that were active by then. */
  legacySec?: number;
  legacyDays?: string[];
}

/** One day of a week, as far as it is known. */
export interface DayActive {
  day: string;
  /** something was swum on it */
  active: boolean;
  /** its active seconds, when they were measured in full (0 for a day with none); null when they are not known */
  sec: number | null;
  /** seconds that are certainly this day's (measured, or in the record of an outing finished on it): for a day whose whole is not known, a floor */
  atLeastSec: number;
  /** `sec` is the day's whole measured figure */
  exact: boolean;
}

export interface WeekDays {
  week: string;
  /** the week's own total: always exact */
  totalSec: number;
  /** Monday first */
  days: DayActive[];
  /** seconds that belong to this week and to no known day (0 when every day is known) */
  unassignedSec: number;
  /** the days those seconds were swum on, in some unknown share */
  unassignedDays: string[];
  /** every day of the week is known in full */
  exact: boolean;
}

/** the seven local days of the week `now` is in, Monday first */
export function weekDayKeys(now: Date): string[] {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7), 12);
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12)));
}

/** A week, day by day, saying what is measured and what is not. Reads only: nothing is written, and
 *  nothing is inferred. `outings`: the record of finished outings (each carries its day and the
 *  active seconds of its session), which gives a floor for a day whose whole is not known. */
export function weekDaysView(weeks: Record<string, WeekRecord>, now: Date, outings: { date?: string; activeSec?: number }[] = []): WeekDays {
  const key = weekKey(now), w = weeks[key];
  const keys = weekDayKeys(now);
  const total = w ? w.activeSec : 0;
  const byDay = (w && w.byDay) || {};
  // a week with no day kept at all is wholly from before the days were kept: every active day is unknown
  const kept = !!(w && w.byDay);
  const legacyDays = new Set<string>(!w ? [] : kept ? w.legacyDays ?? [] : w.days);
  const fromOutings = (day: string): number => outings.reduce((a, o) => a + (o.date === day && Number.isFinite(o.activeSec) ? Math.max(0, o.activeSec as number) : 0), 0);
  let known = 0;
  const days: DayActive[] = keys.map((day) => {
    const active = !!w && w.days.includes(day);
    const measured = Number.isFinite(byDay[day]) ? Math.max(0, byDay[day]) : 0;
    if (!legacyDays.has(day)) { known += measured; return { day, active: active || measured > 0, sec: measured, atLeastSec: measured, exact: true }; }
    // some of this day was swum before the days were kept: what is certain is the more of what was measured since and what finished outings say
    return { day, active: true, sec: null, atLeastSec: Math.max(measured, fromOutings(day)), exact: false };
  });
  // (the floors of the unknown days can never add up to more than the week has left)
  const unknown = days.filter((d) => !d.exact);
  let left = Math.max(0, total - known);
  const floors = unknown.reduce((a, d) => a + d.atLeastSec, 0);
  if (floors > left && floors > 0) for (const d of unknown) d.atLeastSec = Math.floor((d.atLeastSec * left) / floors);
  left = Math.max(0, left - unknown.reduce((a, d) => a + d.atLeastSec, 0));
  return { week: key, totalSec: total, days, unassignedSec: unknown.length ? left : 0, unassignedDays: unknown.map((d) => d.day), exact: unknown.length === 0 };
}

/** in: this week is kept · holding: the run is alive and this week is not kept yet ·
 *  resting: two or more quiet weeks lie behind · new: no week has ever been kept */
export type TideState = 'new' | 'in' | 'holding' | 'resting';

export interface TideView {
  /** kept weeks in the current run (absorbed weeks are not counted) */
  weeks: number;
  /** the longest run there has been, including this one */
  best: number;
  state: TideState;
  /** quiet weeks the current run has absorbed */
  absorbed: number;
  /** every kept week there has been */
  keptTotal: number;
  /** kept weeks strictly before this one (what opens chapters) */
  keptBefore: number;
  week: {
    key: string;
    activeSec: number;
    days: string[];
    kept: boolean;
    lighthouse: boolean;
    harbour: boolean;
    /** seconds still to go to each mark (0 once reached) */
    toKeepSec: number;
    toLighthouseSec: number;
    toHarbourSec: number;
  };
}

const kept = (w: WeekRecord | undefined): boolean => !!w && w.activeSec >= TIDE_KEEP_SEC;

/** the week key `i` weeks before `now` (0 = this week) */
export function weekBack(now: Date, i: number): string {
  return weekKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7 * i));
}

export function tideView(weeks: Record<string, WeekRecord>, now: Date, bestSoFar = 0): TideView {
  const key = weekKey(now);
  const cur = weeks[key];
  const curKept = kept(cur);
  // walk back from this week (or from last week, when this one is not kept yet)
  let n = 0, absorbed = 0, gap = 0, pendingGap = 0;
  for (let i = curKept ? 0 : 1; i < 1040; i++) {
    if (kept(weeks[weekBack(now, i)])) {
      n++;
      absorbed += pendingGap; // a quiet week only counts as absorbed once a kept week lies beyond it
      pendingGap = 0;
      gap = 0;
    } else {
      gap++;
      if (gap >= 2) break;
      pendingGap = 1;
    }
  }
  let keptTotal = 0, keptBefore = 0;
  for (const [k, w] of Object.entries(weeks)) if (kept(w)) { keptTotal++; if (k < key) keptBefore++; }
  const state: TideState = n > 0 ? (curKept ? 'in' : 'holding') : keptTotal > 0 ? 'resting' : 'new';
  const sec = cur ? cur.activeSec : 0;
  return {
    weeks: n, best: Math.max(bestSoFar, n), state, absorbed, keptTotal, keptBefore,
    week: {
      key, activeSec: sec, days: cur ? [...cur.days] : [], kept: curKept,
      lighthouse: sec >= LIGHTHOUSE_SEC, harbour: sec >= HARBOUR_SEC,
      toKeepSec: Math.max(0, TIDE_KEEP_SEC - sec), toLighthouseSec: Math.max(0, LIGHTHOUSE_SEC - sec), toHarbourSec: Math.max(0, HARBOUR_SEC - sec),
    },
  };
}

export type TideCrossing = 'kept' | 'lighthouse' | 'harbour';

/** which marks of the week's bar were passed going from `before` to `after` active seconds */
export function tideCrossings(before: number, after: number): TideCrossing[] {
  const out: TideCrossing[] = [];
  if (before < TIDE_KEEP_SEC && after >= TIDE_KEEP_SEC) out.push('kept');
  if (before < LIGHTHOUSE_SEC && after >= LIGHTHOUSE_SEC) out.push('lighthouse');
  if (before < HARBOUR_SEC && after >= HARBOUR_SEC) out.push('harbour');
  return out;
}

/** whole days between the last active day before today and today (null = never played) */
export function daysAway(weeks: Record<string, WeekRecord>, now: Date): number | null {
  const today = dayKey(now);
  let last: string | null = null;
  for (const w of Object.values(weeks)) for (const day of w.days) if (day < today && (!last || day > last)) last = day;
  if (!last) return null;
  const [y, m, d] = last.split('-').map(Number);
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86400000);
}

/** the first day the player was ever active (null = never) */
export function firstDay(weeks: Record<string, WeekRecord>): string | null {
  let first: string | null = null;
  for (const w of Object.values(weeks)) for (const day of w.days) if (!first || day < first) first = day;
  return first;
}

/** the tide in the game's words: never a broken streak, never a missed day */
export function tideWords(t: TideView): string {
  if (t.state === 'in') return t.weeks > 1 ? `The tide is in: ${t.weeks} weeks running.` : 'The tide is in for this week.';
  if (t.state === 'holding') return `The tide has held ${t.weeks} week${t.weeks === 1 ? '' : 's'}. Five active minutes keeps this one.`;
  if (t.state === 'resting') return `The tide is resting. Five active minutes brings it in. Your longest run is ${t.best} week${t.best === 1 ? '' : 's'}.`;
  return 'Five active minutes this week brings the tide in.';
}
