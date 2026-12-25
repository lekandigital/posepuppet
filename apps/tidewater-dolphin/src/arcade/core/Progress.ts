// Progress — what the world remembers between sessions. One JSON document in the browser's own
// storage (no account, no server; nothing leaves the device).
//
// VERSION 2 (02 The Current). The key is bodyarcade.tidewater.progress.v2. A version 1 document
// (…progress.v1) is read once, migrated without loss and LEFT IN PLACE, so going back to an older
// build finds what it wrote. Version 2 adds: the tide's best run and its absorbed week, marks and
// par, bay records per event, the log, rivals, sea legs and chosen looks, settings, the record of
// each outing, the monthly run, the player's calibration, and export / import as a file.
//
// The weekly tide replaces a daily streak, on the evidence in the exercise-science brief: a broken
// daily streak lowers engagement and a missed day does not harm a habit, so the unit is the week
// and the bar is low. A week "holds the tide" with five active minutes; the two marks on the week's
// bar, 75 and 150 active minutes, are where health guidelines put most of the benefit.
//
// The rules are in src/arcade/progress/ (pure, each with its tests); this class is the document.
// Other owners keep their own data through section(): they never edit this schema.

import { dayKey, weekKey } from '../kernel/clock';
import { TIDE_KEEP_SEC, WEEK_MARKS_MIN, daysAway, firstDay, tideCrossings, tideView, weekDaysView, type TideCrossing, type TideView, type WeekDays, type WeekRecord } from '../progress/tide';
import { recordResult, type BayRecord, type Better, type Mark, type MarkRecord, type ParRecord, type ResultOutcome } from '../progress/marks';
import { chapterFor, type LogData } from '../progress/log';
import { fromLegacyPath, validGhost, type GhostRun } from '../progress/ghost';
import { seaLegsView, type SeaLegsData, type SeaLegsView } from '../progress/sealegs';

export { dayKey, weekKey, TIDE_KEEP_SEC, WEEK_MARKS_MIN };
export type { WeekRecord };

const KEY = 'bodyarcade.tidewater.progress.v2';
const KEY_V1 = 'bodyarcade.tidewater.progress.v1';
export const PROGRESS_KEYS = { v2: KEY, v1: KEY_V1 } as const;
/** what an exported file says it is */
export const EXPORT_APP = 'bodyarcade.tidewater.progress';
/** outings remembered one by one (the totals remember all of them) */
const OUTINGS_KEPT = 120;

export interface PassageRecord { bestS: number; date: string; runs: number; ghost?: number[];
  /** the course the record was made over (progress/course.ts courseKey) and the body it was made in: kept from 2026-12-24 */
  course?: string; body?: string }
export interface EventResult { id: string; name: string; number: number; unit: string; mark: Mark; seconds: number; record?: boolean; newMark?: boolean }
export interface SessionSummary {
  date: string;
  playSec: number;
  activeSec: number;
  distanceM: Record<string, number>;
  kicks: number;
  strokes: number;
  steps: number;
  flaps: number;
  breaches: number;
  bestBreachM: number;
  topSpeed: Record<string, number>;
  places: string[];
  newPlaces: string[];
  passages: { id: string; seconds: number; best: boolean; name?: string; mark?: Mark }[];
  records: string[];
  felt?: number;
  effort?: number;
  /** new in version 2: what the outing was, and what was done in it */
  outing?: { length: string; mood: string; finished: boolean; declined: number; finishPlace?: string;
    /** how it ended (the player arrived home, the outing's clock ran out, Finish was pressed), its planned time and the time it really ran, and whether its length was the player's own choice */
    by?: 'arrived' | 'time' | 'finish'; plannedSec?: number; ranSec?: number; chosen?: boolean; first?: boolean; welcomeBack?: boolean };
  events?: EventResult[];
}

/** one outing, as the document remembers it (no picture: the postcard is kept only for the visit) */
export interface OutingRecord {
  date: string;
  length: string;
  mood: string;
  finished: boolean;
  playSec: number;
  activeSec: number;
  events: { id: string; number: number; mark: Mark }[];
  declined: number;
  felt?: number;
  effort?: number;
  best?: { what: string; number: number; unit: string };
}

export interface Settings {
  assist?: string;
  framing?: string;
  mood?: string;
  length?: string;
  /** open bay: every body and place available at once (the log still fills in its own order) */
  openBay?: boolean;
  /** all-out events allowed in a new player's first two weeks */
  allOut?: boolean;
}

export interface ProgressData {
  v: 2;
  /** set when this document began as a version 1 one */
  migratedFrom?: { v: 1; on: string };
  weeks: Record<string, WeekRecord>;
  totals: { sessions: number; playSec: number; activeSec: number; distanceM: Record<string, number>; kicks: number; strokes: number; steps: number; flaps: number; breaches: number; outings: number };
  /** bay records: the player's absolute bests (events are keyed as marks are) */
  records: { breachM: number; breachGameM: number; topSpeed: Record<string, number>; passages: Record<string, PassageRecord>; longestActiveSec: number; events: Record<string, BayRecord> };
  places: Record<string, { first: string; visits: number }>;
  feelings: { date: string; felt: number; effort: number }[];
  /** the player's calibration, as 01 The Verb defines it (null until a sea trial) */
  calibration: unknown | null;
  marks: Record<string, MarkRecord>;
  par: Record<string, ParRecord>;
  log: LogData;
  /** rivals beaten, by route (`${kind}:${on}`) */
  rivals: { beaten: Record<string, string[]> };
  sealegs: SeaLegsData;
  /** slot → the look chosen for it */
  cosmetics: Record<string, string>;
  settings: Settings;
  /** the tide's longest run, and the last week each world mark was announced for */
  tide: { best: number };
  outings: OutingRecord[];
  /** the monthly lighthouse run: month ('2026-12') → that month's run */
  monthly: Record<string, { seconds: number; date: string }>;
  /** the player's own best run of an event or the monthly run, to swim beside next time (passages keep theirs in records.passages) */
  ghosts: Record<string, GhostRun>;
  /** the last welcome back given (a day), so it is given once per return */
  welcomed?: string;
  /** data other owners keep here through progress.section(name): one plain object per area */
  sections: Record<string, Record<string, unknown>>;
}

/** an owner's own corner of the progress document (progress.section) */
export interface ProgressSection<T extends Record<string, unknown>> {
  /** your data: change it in place, then save() */
  data: T;
  save(): void;
}

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function emptyData(): ProgressData {
  return {
    v: 2,
    weeks: {},
    totals: { sessions: 0, playSec: 0, activeSec: 0, distanceM: {}, kicks: 0, strokes: 0, steps: 0, flaps: 0, breaches: 0, outings: 0 },
    records: { breachM: 0, breachGameM: 0, topSpeed: {}, passages: {}, longestActiveSec: 0, events: {} },
    places: {},
    feelings: [],
    calibration: null,
    marks: {},
    par: {},
    log: { entries: {}, opened: {} },
    rivals: { beaten: {} },
    sealegs: { level: 0, bonusSec: 0, choices: {} },
    cosmetics: {},
    settings: {},
    tide: { best: 0 },
    outings: [],
    monthly: {},
    ghosts: {},
    sections: {},
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Fill a document that may lack fields (an older save of the same version, a hand-edited file)
 *  from the empty one, keeping everything it does have. */
export function normalize(j: Partial<ProgressData> & Record<string, unknown>): ProgressData {
  const e = emptyData();
  const d: ProgressData = { ...e, ...(j as object), v: 2 } as ProgressData;
  d.weeks = isObj(j.weeks) ? (j.weeks as ProgressData['weeks']) : {};
  d.totals = { ...e.totals, ...(isObj(j.totals) ? j.totals : {}) } as ProgressData['totals'];
  d.records = { ...e.records, ...(isObj(j.records) ? j.records : {}) } as ProgressData['records'];
  for (const k of ['topSpeed', 'passages', 'events'] as const) if (!isObj(d.records[k])) (d.records as unknown as Record<string, unknown>)[k] = {};
  if (!isObj(d.totals.distanceM)) d.totals.distanceM = {};
  d.places = isObj(j.places) ? (j.places as ProgressData['places']) : {};
  d.feelings = Array.isArray(j.feelings) ? j.feelings : [];
  d.calibration = j.calibration ?? null;
  d.marks = isObj(j.marks) ? (j.marks as ProgressData['marks']) : {};
  d.par = isObj(j.par) ? (j.par as ProgressData['par']) : {};
  d.log = { entries: { ...(isObj(j.log) && isObj(j.log.entries) ? j.log.entries : {}) } as Record<string, string>, opened: { ...(isObj(j.log) && isObj(j.log.opened) ? j.log.opened : {}) } as Record<string, string> };
  d.rivals = { beaten: { ...(isObj(j.rivals) && isObj(j.rivals.beaten) ? j.rivals.beaten : {}) } as Record<string, string[]> };
  d.sealegs = { ...e.sealegs, ...(isObj(j.sealegs) ? j.sealegs : {}) } as SeaLegsData;
  if (!isObj(d.sealegs.choices)) d.sealegs.choices = {};
  d.cosmetics = isObj(j.cosmetics) ? (j.cosmetics as Record<string, string>) : {};
  d.settings = isObj(j.settings) ? (j.settings as Settings) : {};
  d.tide = { best: isObj(j.tide) && Number.isFinite(j.tide.best) ? Number(j.tide.best) : 0 };
  d.outings = Array.isArray(j.outings) ? j.outings : [];
  d.monthly = isObj(j.monthly) ? (j.monthly as ProgressData['monthly']) : {};
  d.ghosts = isObj(j.ghosts) ? (j.ghosts as ProgressData['ghosts']) : {};
  d.sections = isObj(j.sections) ? (j.sections as ProgressData['sections']) : {};
  return d;
}

/** A version 1 document as version 2. Nothing is dropped: every field version 1 had is carried
 *  across as it was (unknown extra fields too), and what is new starts empty. Passages that had
 *  been cleared earn their low-water mark, and the tide's best run is worked out from the weeks. */
export function migrateV1(j: Record<string, unknown>, now: Date): ProgressData {
  const d = normalize({ ...j, v: 2 } as never);
  d.migratedFrom = { v: 1, on: dayKey(now) };
  // every passage ever cleared was finished: that is low water, dated when its best was set
  for (const [key, r] of Object.entries(d.records.passages)) {
    if (!r || !(r.runs > 0) || d.marks[`passage:${key}`]) continue;
    d.marks[`passage:${key}`] = { mark: 1, date: r.date ?? dayKey(now), count: [r.runs, 0, 0] };
    d.par[`passage:${key}`] = { results: [r.bestS], better: 'lower' };
  }
  // places already found are already in the log
  for (const [id, p] of Object.entries(d.places)) if (p && p.first) d.log.entries[`place:${id}`] = p.first;
  if (d.records.breachM >= 1 || d.totals.breaches > 0) d.log.entries['skill:breach'] = d.log.entries['skill:breach'] ?? dayKey(now);
  d.totals.outings = d.totals.outings || 0;
  // the longest run of kept weeks that ever stood (walk every week on record)
  d.tide.best = longestRun(d.weeks);
  return d;
}

/** the longest run of kept weeks in the record, with one quiet week absorbed between kept ones */
export function longestRun(weeks: Record<string, WeekRecord>): number {
  let best = 0;
  for (const [key, w] of Object.entries(weeks)) {
    if (!w || w.activeSec < TIDE_KEEP_SEC) continue;
    const m = /^(\d{4})-W(\d{2})$/.exec(key);
    if (!m) continue;
    // a date inside that ISO week: 4 January is always in week 1
    const jan4 = new Date(Number(m[1]), 0, 4, 12);
    const inWeek = new Date(jan4.getFullYear(), 0, 4 + (Number(m[2]) - 1) * 7, 12);
    best = Math.max(best, tideView(weeks, inWeek).weeks);
  }
  return best;
}

export type ImportResult = { ok: true; from: 1 | 2 } | { ok: false; why: string };

export class Progress {
  data: ProgressData;
  /** how this document came to be on this visit: fresh, read from version 2, or migrated from version 1 */
  origin: 'fresh' | 'v2' | 'v1' = 'fresh';

  constructor(private store: StorageLike | null, private now: () => Date = () => new Date()) {
    this.data = emptyData();
    if (store) {
      const read = (key: string): Record<string, unknown> | null => {
        try { const raw = store.getItem(key); return raw ? (JSON.parse(raw) as Record<string, unknown>) : null; } catch { return null; /* unreadable: as if it were not there */ }
      };
      try {
        const j = read(KEY);
        if (j && j.v === 2) { this.data = normalize(j as never); this.origin = 'v2'; }
        else {
          // version 1 is read once and left where it is (also when a version 2 document is there but cannot be read:
          // what version 1 remembers is better than nothing)
          const j1 = read(KEY_V1);
          if (j1 && j1.v === 1) { this.data = migrateV1(j1, this.now()); this.origin = 'v1'; this.save(); }
        }
      } catch {
        /* never throw into the game: start fresh */
      }
    }
  }

  save(): void {
    if (!this.store) return;
    try {
      this.store.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage full or blocked: progress simply does not persist */
    }
  }

  // ------------------------------------------------------------------ export and import, as a file

  /** the whole document as the text of a file a player can keep or carry to another browser */
  exportText(): string {
    return JSON.stringify({ app: EXPORT_APP, v: 2, exported: this.now().toISOString(), data: this.data }, null, 1);
  }

  exportName(): string {
    return `tidewater-progress-${dayKey(this.now())}.json`;
  }

  /** Take a document from a file: an export, a bare version 2 document, or a version 1 one (which
   *  is migrated). The document in hand is replaced only when the file is good. */
  importText(text: string): ImportResult {
    let j: unknown;
    try { j = JSON.parse(text); } catch { return { ok: false, why: 'That file is not a Tidewater progress file (it could not be read).' }; }
    if (!isObj(j)) return { ok: false, why: 'That file is not a Tidewater progress file.' };
    const doc = j.app === EXPORT_APP && isObj(j.data) ? j.data : j;
    if (!isObj(doc) || !isObj(doc.weeks) || !isObj(doc.totals)) return { ok: false, why: 'That file is not a Tidewater progress file (it has no weeks or totals).' };
    if (doc.v === 1) { this.data = migrateV1(doc, this.now()); this.origin = 'v1'; this.save(); return { ok: true, from: 1 }; }
    if (doc.v === 2) { this.data = normalize(doc as never); this.origin = 'v2'; this.save(); return { ok: true, from: 2 }; }
    return { ok: false, why: doc.v === undefined ? 'That file is not a Tidewater progress file (it does not say which version it is).' : `That file is from a version of Tidewater this one does not know (version ${String(doc.v)}).` };
  }

  /**
   * A corner of the progress document for another owner: a namespaced plain object and a save call,
   * so nobody edits this schema to remember something. `name` is your area ('verb', 'row', 'bird',
   * 'bay', 'ui' …); `defaults` fills in what an older save does not have. The data must stay plain
   * JSON. It is saved with everything else and travels with export and import.
   *
   *   const s = progress.section('row', { bestRun: 0, crossings: 0 });
   *   s.data.crossings++; s.save();
   */
  section<T extends Record<string, unknown>>(name: string, defaults: T): ProgressSection<T> {
    const all = this.data.sections ?? (this.data.sections = {});
    const had = all[name];
    const data = { ...defaults, ...(had && typeof had === 'object' ? had : {}) } as T;
    all[name] = data;
    return { data, save: () => this.save() };
  }

  // ------------------------------------------------------------------ the tide

  thisWeek(): WeekRecord {
    return this.data.weeks[weekKey(this.now())] ?? { activeSec: 0, days: [], sessions: 0 };
  }

  /** This week day by day: each day's measured seconds, and plainly which days are not known (a week
   *  or a day from before the days were kept). It only reads: a save is never changed by looking. */
  weekDays(): WeekDays {
    return weekDaysView(this.data.weeks, this.now(), this.data.outings);
  }

  /** the tide: the run of kept weeks, its state, and this week's bar */
  tide(): TideView {
    const t = tideView(this.data.weeks, this.now(), this.data.tide.best);
    if (t.best > this.data.tide.best) this.data.tide.best = t.best;
    return t;
  }

  /** kept weeks in the current run (one quiet week between kept weeks is absorbed; two let it rest) */
  tideWeeks(): number {
    return this.tide().weeks;
  }

  /** the chapter of the log the player has reached: one for each kept week before this one */
  chapter(): number {
    return chapterFor(this.tide().keptBefore);
  }

  /** days since the last active day before today (null = never played); for a welcome back, never for guilt */
  daysAway(): number | null {
    return daysAway(this.data.weeks, this.now());
  }

  /** whole days since the first active day (null = never played) */
  daysSinceFirst(): number | null {
    const f = firstDay(this.data.weeks);
    if (!f) return null;
    const [y, m, d] = f.split('-').map(Number);
    const t = this.now();
    return Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86400000);
  }

  /** Add live active seconds to the current week (called as the session runs, so a closed tab loses
   *  nothing). Returns the marks of the week's bar passed by this addition: 'kept', 'lighthouse', 'harbour'. */
  addActive(sec: number): TideCrossing[] {
    if (sec <= 0) return [];
    const d = this.now();
    const k = weekKey(d);
    const w = this.data.weeks[k] ?? (this.data.weeks[k] = { activeSec: 0, days: [], sessions: 0 });
    const before = w.activeSec;
    const day = dayKey(d);
    // Each day's own seconds are kept from here on (they were not, before 2026-12-24: only the week's
    // total and which days were active). A week already under way says so once: what it had, and on
    // which days, stays as it was and is never shared out.
    if (!w.byDay) { w.byDay = {}; if (before > 0) { w.legacySec = before; w.legacyDays = [...w.days]; } }
    w.byDay[day] = (w.byDay[day] ?? 0) + sec;
    w.activeSec += sec;
    if (!w.days.includes(day)) w.days.push(day);
    this.data.totals.activeSec += sec;
    const crossed = tideCrossings(before, w.activeSec);
    if (crossed.includes('kept')) this.tide(); // keeps the best run current
    return crossed;
  }

  // ------------------------------------------------------------------ sea legs

  seaLegs(): SeaLegsView {
    return seaLegsView(this.data.sealegs, this.data.totals.activeSec);
  }

  // ------------------------------------------------------------------ places, records

  /** returns true on a first visit */
  visit(placeId: string): boolean {
    const p = this.data.places[placeId];
    if (p) {
      p.visits++;
      return false;
    }
    this.data.places[placeId] = { first: dayKey(this.now()), visits: 1 };
    return true;
  }

  /** returns true when this run is a new best. `on`: the course it was run over and the body it was
   *  run in, kept with the record (the caller has already chosen the record that is this course's). */
  passage(id: string, seconds: number, ghost?: number[], on?: { course: string; body: string }): boolean {
    const r = this.data.records.passages[id];
    if (!r) {
      this.data.records.passages[id] = { bestS: seconds, date: dayKey(this.now()), runs: 1, ghost, ...(on ? { course: on.course, body: on.body } : {}) };
      return true;
    }
    r.runs++;
    // (a record from before courses were kept is this course's, or the caller would not have chosen it: it says so from now on)
    if (on && !r.course) { r.course = on.course; r.body = on.body; }
    if (seconds < r.bestS) {
      r.bestS = seconds;
      r.date = dayKey(this.now());
      r.ghost = ghost;
      return true;
    }
    return false;
  }

  /** the player's best run of a passage as a ghost (`key` is `${kind}:${passage id}`), or null */
  passageGhost(key: string): GhostRun | null {
    const r = this.data.records.passages[key];
    if (!r || !r.ghost) return null;
    const [kind, passage] = key.split(':');
    const g = fromLegacyPath(r.ghost, { on: `passage:${(passage ?? '').split('~')[0]}`, kind, seconds: r.bestS, date: r.date });
    if (g) { if (r.course) g.course = r.course; if (r.body) g.body = r.body; else if (kind === 'swim') g.body = 'dolphin'; }
    return g;
  }

  /** One result on an event or a passage, judged against the player's own par. `key` is
   *  'event:<id>' or 'passage:<kind>:<id>'. Returns the mark, the par it was judged against, and
   *  whether it is a new best mark or a bay record. */
  result(key: string, number: number, o: { better?: Better; finished?: boolean; seedPar?: number | null; unit?: string; mark?: Mark } = {}): ResultOutcome {
    return recordResult({ marks: this.data.marks, par: this.data.par, records: this.data.records.events }, key, number, { ...o, date: dayKey(this.now()) });
  }

  /** keep a run to swim beside next time (the best one: the caller decides when it is) */
  keepGhost(key: string, run: GhostRun | null): void {
    if (run && validGhost(run)) this.data.ghosts[key] = run;
  }

  /** the two taps after a session: how it felt (1..5) and how hard it was (1..5). How a session feels
   *  predicts whether people come back, so this is the product's own early warning. */
  feeling(felt: number, effort: number): void {
    this.data.feelings.push({ date: dayKey(this.now()), felt, effort });
    if (this.data.feelings.length > 200) this.data.feelings.shift();
    // the outing just finished carries its rating too (the director reads it from there)
    const last = this.data.outings[this.data.outings.length - 1];
    if (last && last.felt === undefined && last.date === dayKey(this.now())) { last.felt = felt; last.effort = effort; }
  }

  /** remember an outing (the director composes the next one from the last few) */
  outing(o: OutingRecord): void {
    this.data.outings.push(o);
    if (this.data.outings.length > OUTINGS_KEPT) this.data.outings.splice(0, this.data.outings.length - OUTINGS_KEPT);
    this.data.totals.outings++;
  }

  /** fold a finished session into totals and records; returns the record lines it set */
  finish(s: SessionSummary): string[] {
    const t = this.data.totals;
    const r = this.data.records;
    const lines: string[] = [];
    t.sessions++;
    t.playSec += s.playSec;
    t.kicks += s.kicks;
    t.strokes += s.strokes;
    t.steps += s.steps;
    t.flaps += s.flaps;
    t.breaches += s.breaches;
    for (const [k, v] of Object.entries(s.distanceM)) t.distanceM[k] = (t.distanceM[k] ?? 0) + v;
    const wk = this.data.weeks[weekKey(this.now())];
    if (wk) wk.sessions++;
    if (s.bestBreachM > r.breachM + 0.05) {
      if (r.breachM > 0) lines.push(`Highest breach yet: ${s.bestBreachM.toFixed(1)} m`);
      r.breachM = s.bestBreachM;
    }
    for (const [k, v] of Object.entries(s.topSpeed)) {
      if (v > (r.topSpeed[k] ?? 0) * 1.03 + 0.1) {
        if (r.topSpeed[k]) lines.push(`Fastest ${k} yet`);
        r.topSpeed[k] = v;
      }
    }
    if (s.activeSec > r.longestActiveSec + 30) {
      if (r.longestActiveSec > 0) lines.push(`Most active minutes in one session: ${Math.round(s.activeSec / 60)}`);
      r.longestActiveSec = s.activeSec;
    }
    if (s.felt !== undefined && s.effort !== undefined) {
      this.data.feelings.push({ date: s.date, felt: s.felt, effort: s.effort });
      if (this.data.feelings.length > 200) this.data.feelings.shift();
    }
    this.save();
    return lines;
  }
}
