// The clock — the local date, the week, the day's seed and seeded random streams.
//
// The bay has a "today": the route, the events, the weather and the hour of the day in the world
// are all drawn from the local date, the same for everyone that day, with no server. So nothing in
// the game reads Date or Math.random for a game decision; it asks the clock, and tests and the
// playtest harness can set it (?date=YYYY-MM-DD, or clock.set()).
//
//   clock.now()            the date and time the game believes it is
//   clock.dayKey()         '2026-12-06'        clock.weekKey()   '2026-W49' (ISO weeks, Monday first)
//   clock.seed()           the day's seed, a 32-bit number
//   clock.stream('route')  a random stream for one purpose on this day: the same numbers every time
//                          it is asked for ('route', 'weather', 'events', or any name of your own)

const pad = (n: number): string => String(n).padStart(2, '0');

/** local calendar day, 'YYYY-MM-DD' */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ISO-8601 week of a local date, e.g. '2026-W46' (weeks start on Monday) */
export function weekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${pad(week)}`;
}

/** 'YYYY-MM-DD' → that local day at noon (null if it is not a real date) */
export function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

/** FNV-1a, 32 bits: a stable number from a string */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** a small fast generator of numbers in [0, 1): the same seed gives the same numbers */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Clock {
  private base: Date | null = null;
  private setAt = 0;

  constructor(private real: () => Date = () => new Date()) {}

  /** the date and time the game believes it is */
  now(): Date {
    if (!this.base) return this.real();
    return new Date(this.base.getTime() + (this.real().getTime() - this.setAt));
  }

  /** Set the date: a Date, 'YYYY-MM-DD' (that day at noon), or null for the real clock again.
   *  Time keeps running from there. Returns false for a string that is not a date. */
  set(to: Date | string | null): boolean {
    if (to === null) { this.base = null; return true; }
    const d = typeof to === 'string' ? parseDay(to) : to;
    if (!d || Number.isNaN(d.getTime())) return false;
    this.base = new Date(d.getTime());
    this.setAt = this.real().getTime();
    return true;
  }

  /** move the date on by whole days (tests of a week, a missed week, a return after a gap) */
  advance(days: number): void {
    const n = this.now();
    this.set(new Date(n.getFullYear(), n.getMonth(), n.getDate() + days, n.getHours(), n.getMinutes(), n.getSeconds()));
  }

  get overridden(): boolean {
    return this.base !== null;
  }

  dayKey(): string {
    return dayKey(this.now());
  }

  weekKey(): string {
    return weekKey(this.now());
  }

  /** the day's seed: the same for everyone on the same local date */
  seed(): number {
    return hashString(`tidewater:${this.dayKey()}`);
  }

  /** a random stream for one purpose on this day, from its beginning */
  stream(purpose: string): () => number {
    return mulberry32(hashString(`tidewater:${this.dayKey()}:${purpose}`));
  }
}
