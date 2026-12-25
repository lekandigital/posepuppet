// The adapter's own rules that need no game to state (07 Glass): where each weekday's minutes come from, and when a
// player heading out of the bay is told. game.ts reads the game and calls these; test/arcade/ui/astra-week.ts and
// astra-edge.ts run them with no browser.

// ------------------------------------------------------------------ this week

/** where a weekday's figure comes from */
export type DaySource = 'none' | 'measured' | 'recorded' | 'estimated';

export interface WeekInput {
  /** the seven dates of this week, Monday first ('2026-12-21') */
  keys: string[];
  /** the dates the game counts as active this week (core/Progress.ts: weeks[...].days) */
  active: string[];
  /** seconds this interface itself added up for a date (sections.ui.days) */
  measured: Record<string, number>;
  /** active seconds of a date's finished outings, in 02's own record */
  recorded: Record<string, number>;
  /** the game's own active seconds for the week */
  totalSec: number;
}
export interface WeekParts {
  secs: number[];
  source: DaySource[];
  totalSec: number;
  /** seconds the total holds that no day could be given: laid on the known days in proportion */
  spreadSec: number;
}

/** the seven dates of the week `now` is in, Monday first */
export function weekKeys(now: Date): string[] {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  });
}

/** Seconds for each weekday, and where each comes from. For an active day, in this order: measured (this interface's
 *  own count for that date), recorded (that date's finished outings in 02's record), estimated (an even share of what
 *  the week's total leaves over). The seven add up to the game's own total, never to more. */
export function weekParts(i: WeekInput): WeekParts {
  const pos = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const total = pos(i.totalSec);
  const source: DaySource[] = i.keys.map(() => 'none');
  const secs = i.keys.map((key, d) => {
    if (!i.active.includes(key)) return 0;
    const kept = pos(i.measured[key]);
    if (kept > 0) { source[d] = 'measured'; return kept; }
    const rec = pos(i.recorded[key]);
    if (rec > 0) { source[d] = 'recorded'; return rec; }
    source[d] = 'estimated';
    return 0;
  });
  const known = secs.reduce((a, b) => a + b, 0);
  const rest = Math.max(0, total - known);
  let spreadSec = 0;
  const unknown = source.filter((x) => x === 'estimated').length;
  if (unknown) secs.forEach((_, d) => { if (source[d] === 'estimated') secs[d] = rest / unknown; });
  else if (rest > 0 && known > 0) { spreadSec = rest; secs.forEach((v, d) => { secs[d] = v + (rest * v) / known; }); }
  // (a day's own count can run a little past the week's when the two were saved at different moments)
  const sum = secs.reduce((a, b) => a + b, 0);
  if (sum > total && sum > 0) secs.forEach((v, d) => { secs[d] = (v * total) / sum; });
  return { secs, source, totalSec: total, spreadSec };
}

/** 02's own day-by-day view of the week (core/Progress.ts `weekDays()`, from its commit f1872f0b of 2026-12-24): a
 *  day is either known in full (`exact`, measured second by second) or not (`sec` null), with a floor of what is
 *  certainly its own. This is the shape read; the type is 02's. */
export interface DaysView {
  totalSec: number;
  days: { day: string; active: boolean; sec: number | null; atLeastSec: number; exact: boolean }[];
  /** seconds of the week that belong to no known day, BEYOND the unknown days' own floors (02's `weekDaysView`:
   *  the total, less the known days, less every `atLeastSec`) */
  unassignedSec: number;
}

/** The same parts from 02's view, where the build has it. A day 02 knows in full is measured. A day it does not
 *  know is an ESTIMATE: its floor (02's, or this interface's own count for that date if that is more), plus an even
 *  share of what the unknown days hold beyond their floors. 02 infers nothing and neither does this: the share is
 *  only so that a bar can be drawn, and the bar is drawn as an estimate. */
export function weekPartsFromDays(w: DaysView, own: Record<string, number> = {}): WeekParts {
  const pos = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const total = pos(w.totalSec);
  const source: DaySource[] = w.days.map((d) => (d.exact ? (pos(d.sec) > 0 ? 'measured' : 'none') : 'estimated'));
  const secs = w.days.map((d) => (d.exact ? pos(d.sec) : Math.max(pos(d.atLeastSec), pos(own[d.day]))));
  const unknown = w.days.map((d, i) => (d.exact ? -1 : i)).filter((i) => i >= 0);
  const known = w.days.reduce((a, d, i) => a + (d.exact ? secs[i] : 0), 0);
  const floors = unknown.reduce((a, i) => a + secs[i], 0);
  // (what no floor accounts for: 02's own figure, less whatever this interface's count has raised a floor by)
  const over = Math.max(0, Math.min(pos(w.unassignedSec), total - known - floors));
  // What is certain accounts for everything the week holds (this interface's own count covers the days 02 does not
  // know): those days are then known after all, and nothing is an estimate.
  if (over < 1) for (const i of unknown) source[i] = secs[i] > 0 ? 'measured' : 'none';
  else for (const i of unknown) secs[i] += over / unknown.length;
  const sum = secs.reduce((a, b) => a + b, 0);
  if (sum > total && sum > 0) secs.forEach((v, d) => { secs[d] = (v * total) / sum; });
  return { secs, source, totalSec: total, spreadSec: 0 };
}

/** Whole minutes for Astra. The total is the minutes that have PASSED (never rounded up: a mark of the week at 5, 75
 *  or 150 minutes shows as reached when the game has reached it, not half a minute before), the seven add up to it
 *  (largest remainders first), and `estimated` marks the days whose figure is a share and not a measurement. A day
 *  with less than a minute to its name shows none, as the game's own total does. */
export function weekMinutes(p: WeekParts): { days: number[]; estimated: boolean[] } {
  const total = Math.floor(p.totalSec / 60);
  const raw = p.secs.map((v) => v / 60), days = raw.map((m) => Math.floor(m));
  let left = total - days.reduce((a, b) => a + b, 0);
  const order = raw.map((m, d) => [m - Math.floor(m), d] as [number, number]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, d] of order) { if (left <= 0) break; if (p.source[d] !== 'none') { days[d]++; left--; } }
  for (let d = 0; left > 0 && d < 7; d++) if (p.source[d] !== 'none') { days[d] += left; left = 0; }
  return { days, estimated: p.source.map((x, d) => x === 'estimated' && days[d] > 0) };
}

// ------------------------------------------------------------------ the edge of the water

/** The swim simulation holds a swimmer inside the terrain's own square, this far in from its border, as it holds one
 *  off a shore (dolphin/tidewaterWorld.ts, WORLD_PARAMS.EDGE_MARGIN). Nothing is drawn there. */
export const EDGE_IN_M = 24;
/** told this many seconds before the limit at the speed in hand, and never nearer than this many metres */
export const EDGE_LEAD_S = 12, EDGE_NEAR_M = 60;
/** how long a heading out must be held before it is said; how long a heading in, before it is taken as a turn back;
 *  how long it is said to a body that goes on heading OUT; how long to one going neither out nor in (along the edge);
 *  how long heading in (or away) before it may be said again; how far clear of where it was said counts as having
 *  left the edge behind */
export const EDGE_OUT_S = 0.6, EDGE_IN_S = 0.8, EDGE_SAY_S = 10, EDGE_SIDE_S = 6, EDGE_REARM_S = 4, EDGE_CLEAR_M = 20;

export interface EdgeInput { x: number; z: number; yaw: number; speed: number; /** the terrain's whole width, metres */ size: number; /** the interface is turning the body for the player ("Turn back") */ steered?: boolean }

/** When a body heading out of the bay is told, and when the telling ends. Said once per approach, in time to turn:
 *  never while heading in, and not again until the body has been heading home for a while or has left the edge
 *  behind. It ends as "turned back" only for a real turn for home (or ground clearly gained): a body that merely
 *  slows down while still heading out has not turned, and is not told it has. It ends in silence for a body that
 *  goes on heading out for EDGE_SAY_S, or along the edge for EDGE_SIDE_S: those clocks run only while it is doing
 *  that and NOT turning away (its heading swinging off the way out by more than six degrees a second, or the
 *  interface turning it for the player), so a turn however wide (a dolphin at full speed takes ten seconds and
 *  more to come about) is still met with "back on course".
 *  Containment is the simulation's own and is not touched. */
export class EdgeWatch {
  on = false;
  /** true for the one step in which `on` ended because the body turned for home */
  turned = false;
  /** metres to the limit (Infinity where there is none) */
  dist = Infinity;
  private outT = 0;
  private inT = 0;
  private shownT = 0;
  private sideT = 0;
  private armed = true;
  /** how far from the limit it was last said */
  private range = 0;
  /** the heading's angle off the way out (0: straight out, pi: straight home), and how fast it is growing */
  private ang = 0;
  private swing = 0;

  reset(): void { this.on = false; this.turned = false; this.dist = Infinity; this.outT = this.inT = this.shownT = this.sideT = 0; this.armed = true; this.range = 0; }

  step(dt: number, s: EdgeInput | null): void {
    this.turned = false;
    if (!s || !(s.size > 0)) { this.on = false; this.outT = this.inT = 0; this.dist = Infinity; return; }
    const half = s.size / 2 - EDGE_IN_M;
    const dx = half - Math.abs(s.x), dz = half - Math.abs(s.z);
    const dist = this.dist = Math.min(dx, dz);
    // how much of the heading is out through the nearer side (forward is (sin yaw, cos yaw))
    const out = dx < dz ? Math.sign(s.x) * Math.sin(s.yaw) : Math.sign(s.z) * Math.cos(s.yaw);
    const lead = Math.max(EDGE_NEAR_M, s.speed * EDGE_LEAD_S);
    if (!this.on) {
      const near = dist < lead;
      if (near && s.speed > 0.5 && out > 0.2) { this.outT += dt; this.inT = 0; }
      else { this.outT = 0; if (!near || out < -0.1) this.inT += dt; }
      if (dist > this.range + EDGE_CLEAR_M || this.inT > EDGE_REARM_S) this.armed = true;
      if (this.armed && this.outT > EDGE_OUT_S) { this.on = true; this.armed = false; this.shownT = this.sideT = 0; this.inT = 0; this.range = Math.max(lead, dist); this.ang = Math.acos(Math.max(-1, Math.min(1, out))); this.swing = 0; }
      return;
    }
    // is the body turning away from the way out (smoothed over half a second, so one wave decides nothing)
    const ang = Math.acos(Math.max(-1, Math.min(1, out)));
    if (dt > 0) this.swing += ((ang - this.ang) / dt - this.swing) * Math.min(1, dt / 0.5);
    this.ang = ang;
    const turning = !!s.steered || this.swing > 0.1;
    // heading home, or clearly further from the limit than where it was said
    const home = out < -0.1 || dist > this.range + EDGE_CLEAR_M;
    if (turning) { /* neither clock runs on a body that is coming about */ } else if (out > 0.2) this.shownT += dt; else if (!home) this.sideT += dt;
    this.inT = home ? this.inT + dt : 0;
    if (this.inT > EDGE_IN_S) { this.on = false; this.turned = true; this.inT = 0; }
    else if (this.shownT > EDGE_SAY_S || this.sideT > EDGE_SIDE_S) this.on = false;
  }
}

/** the smallest turn, in radians, from heading `yaw` to the bearing of (tx, tz) from (x, z): positive is to the right
 *  of the heading as the game's headings run (forward is (sin yaw, cos yaw)) */
export function bearingErr(x: number, z: number, yaw: number, tx: number, tz: number): number {
  const a = Math.atan2(tx - x, tz - z) - yaw;
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// ------------------------------------------------------------------ another owner's line

/** The fleet says both ways in at once ("· Enter, or raise both arms"). Astra's own cues say the one for the way the
 *  player is playing (0 full body, 1 seated, 2 keyboard), so the line is said that way too. Anything else is left
 *  as its owner wrote it. */
export function lineFor(text: string, input: 0 | 1 | 2): string {
  return text.replace(' · Enter, or raise both arms', input === 2 ? ' · Enter' : ' · Raise both arms');
}
