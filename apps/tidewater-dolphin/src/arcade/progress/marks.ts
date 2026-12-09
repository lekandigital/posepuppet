// Marks and par — pure logic.
//
// Every event and every passage carries three marks:
//
//   1  low water     finishing                     you did it
//   2  high water    reaching your own par         you did it at your usual best
//   3  spring tide   clearly beating par           you did it better than you could before
//
// Par is the player's own: the 60th percentile of their recent results on that event, in the
// direction that is better for it, so a seated beginner and a strong player both have marks within
// reach and par rises as they improve. Until there are three results it leans on a starting value
// drawn from the player's calibration, when the event can offer one. A player's absolute bests are
// kept separately, as bay records, for those who chase numbers. Nobody is ranked against anybody.

export type Mark = 0 | 1 | 2 | 3;
export type Better = 'higher' | 'lower';

export const MARK_NAMES = ['', 'Low water', 'High water', 'Spring tide'] as const;

/** results kept per event for par (newest last) */
export const PAR_WINDOW = 10;
/** results needed before par stands on the player's own results alone */
export const PAR_MIN = 3;
/** "clearly beating par": this much better than par (a time has to fall by less to be as clear) */
export const SPRING_GAIN: Record<Better, number> = { higher: 0.12, lower: 0.08 };
/** within this fraction of par counts as reaching it (a number shown to one decimal should not miss by rounding) */
export const PAR_TOLERANCE = 0.015;

export interface ParRecord {
  /** the last PAR_WINDOW finished results, newest last */
  results: number[];
  better: Better;
}

export interface MarkRecord {
  /** the best mark ever earned here */
  mark: Mark;
  /** when it was first earned */
  date: string;
  /** how many times each mark has been earned: [low, high, spring] */
  count: [number, number, number];
}

export interface BayRecord { best: number; date: string; runs: number; unit?: string }

/** the value at fraction `p` of the sorted list (linear between neighbours) */
export function percentile(xs: number[], p: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(Math.max(p, 0), 1) * (s.length - 1);
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

/** The player's par on an event: the result that beats 60 % of their recent ones. `seed` is a
 *  starting par from calibration (or null): it carries the first results and fades out by the third. */
export function parOf(results: number[], better: Better, seed: number | null = null): number | null {
  const r = results.slice(-PAR_WINDOW).filter((x) => Number.isFinite(x));
  const own = r.length ? percentile(r, better === 'higher' ? 0.6 : 0.4) : null;
  if (r.length >= PAR_MIN || seed === null || !Number.isFinite(seed)) return own;
  if (own === null) return seed;
  return (seed * (PAR_MIN - r.length) + own * r.length) / PAR_MIN;
}

/** is the par of this record the player's own (PAR_MIN results or more), and not the figure an event starts from */
export function ownPar(rec: ParRecord | undefined | null): boolean {
  return !!rec && rec.results.filter((x) => Number.isFinite(x)).length >= PAR_MIN;
}

/** the two thresholds above "finished": [high water, spring tide] */
export function thresholds(par: number | null, better: Better): [number, number] | null {
  if (par === null || !Number.isFinite(par)) return null;
  return better === 'higher' ? [par, par * (1 + SPRING_GAIN.higher)] : [par, par * (1 - SPRING_GAIN.lower)];
}

/** the mark a result earns against a par (a first result, with no par, earns low water) */
export function markFor(result: number, par: number | null, better: Better, finished = true): Mark {
  if (!finished || !Number.isFinite(result)) return 0;
  const t = thresholds(par, better);
  if (!t) return 1;
  const tol = Math.abs(t[0]) * PAR_TOLERANCE;
  const eps = Math.abs(t[1]) * 1e-9;
  if (better === 'higher') return result >= t[1] - eps ? 3 : result >= t[0] - tol ? 2 : 1;
  return result <= t[1] + eps ? 3 : result <= t[0] + tol ? 2 : 1;
}

export interface ResultOutcome {
  mark: Mark;
  /** par as it stood before this result (what the mark was judged against) */
  par: number | null;
  /** the mark is higher than any earned here before */
  newMark: boolean;
  /** an absolute best: a bay record (false on the very first result, which only sets it) */
  record: boolean;
  first: boolean;
}

export interface MarksBook {
  marks: Record<string, MarkRecord>;
  par: Record<string, ParRecord>;
  records: Record<string, BayRecord>;
}

/** Fold one result into the book. `finished` false (declined, abandoned) records nothing. */
export function recordResult(book: MarksBook, key: string, result: number, o: { better?: Better; finished?: boolean; seedPar?: number | null; date: string; unit?: string; mark?: Mark }): ResultOutcome {
  const better = o.better ?? 'higher';
  const had = book.par[key];
  const par = parOf(had ? had.results : [], better, o.seedPar ?? null);
  // (an unfinished result leaves the book exactly as it was: not even an empty par record)
  if (o.finished === false || !Number.isFinite(result)) return { mark: 0, par, newMark: false, record: false, first: false };
  const pr = had ?? (book.par[key] = { results: [], better });
  pr.better = better;
  // An owner's own verdict stands when it gave one (but finishing is always at least low water).
  // Spring tide means "clearly better than you usually are", so it cannot be earned before there
  // is a usual: until the player has PAR_MIN results of their own here, par is the figure the event
  // starts from (or one or two results), and the most that can be earned against it is high water.
  // (The first whole swim played by body earned spring tide on two events at a first try.)
  const own = ownPar(had);
  const mark = Math.max(1, Math.min(own ? 3 : 2, o.mark ?? markFor(result, par, better))) as Mark;
  const first = pr.results.length === 0;
  pr.results.push(result);
  if (pr.results.length > PAR_WINDOW) pr.results.splice(0, pr.results.length - PAR_WINDOW);
  const mr = book.marks[key] ?? (book.marks[key] = { mark: 0, date: o.date, count: [0, 0, 0] });
  mr.count[mark - 1]++;
  const newMark = mark > mr.mark;
  if (newMark) { mr.mark = mark; mr.date = o.date; }
  const br = book.records[key];
  let record = false;
  if (!br) book.records[key] = { best: result, date: o.date, runs: 1, unit: o.unit };
  else {
    br.runs++;
    if (better === 'higher' ? result > br.best : result < br.best) { br.best = result; br.date = o.date; record = true; }
  }
  return { mark, par, newMark, record, first };
}

/** marks earned across the book: [low, high, spring] counts of distinct events at each best mark, and the total */
export function marksTally(marks: Record<string, MarkRecord>): { low: number; high: number; spring: number; total: number } {
  let low = 0, high = 0, spring = 0;
  for (const m of Object.values(marks)) { if (m.mark === 1) low++; else if (m.mark === 2) high++; else if (m.mark === 3) spring++; }
  return { low, high, spring, total: low + high * 2 + spring * 3 };
}
