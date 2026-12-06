// Progress — what the world remembers between sessions. One JSON document in the browser's own
// storage (no account, no server; nothing leaves the device).
//
// The weekly tide replaces a daily streak, on the evidence in the exercise-science brief: a broken
// daily streak lowers engagement and a missed day does not harm a habit, so the unit is the week
// and the bar is low. A week "holds the tide" with five active minutes; the two marks on the week's
// bar, 75 and 150 active minutes, are where health guidelines put most of the benefit.

import { dayKey, weekKey } from '../kernel/clock';

export { dayKey, weekKey };
export const TIDE_KEEP_SEC = 5 * 60;
export const WEEK_MARKS_MIN = [75, 150] as const;
const KEY = 'bodyarcade.tidewater.progress.v1';

export interface WeekRecord { activeSec: number; days: string[]; sessions: number }
export interface PassageRecord { bestS: number; date: string; runs: number; ghost?: number[] }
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
  passages: { id: string; seconds: number; best: boolean }[];
  records: string[];
  felt?: number;
  effort?: number;
}
export interface ProgressData {
  v: 1;
  weeks: Record<string, WeekRecord>;
  totals: { sessions: number; playSec: number; activeSec: number; distanceM: Record<string, number>; kicks: number; strokes: number; steps: number; flaps: number; breaches: number };
  records: { breachM: number; breachGameM: number; topSpeed: Record<string, number>; passages: Record<string, PassageRecord>; longestActiveSec: number };
  places: Record<string, { first: string; visits: number }>;
  feelings: { date: string; felt: number; effort: number }[];
  /** data other owners keep here through progress.section(name): one plain object per area */
  sections?: Record<string, Record<string, unknown>>;
}

/** an owner's own corner of the progress document (progress.section) */
export interface ProgressSection<T extends Record<string, unknown>> {
  /** your data: change it in place, then save() */
  data: T;
  save(): void;
}

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

function emptyData(): ProgressData {
  return {
    v: 1,
    weeks: {},
    totals: { sessions: 0, playSec: 0, activeSec: 0, distanceM: {}, kicks: 0, strokes: 0, steps: 0, flaps: 0, breaches: 0 },
    records: { breachM: 0, breachGameM: 0, topSpeed: {}, passages: {}, longestActiveSec: 0 },
    places: {},
    feelings: [],
  };
}

export class Progress {
  data: ProgressData;

  constructor(private store: StorageLike | null, private now: () => Date = () => new Date()) {
    this.data = emptyData();
    if (store) {
      try {
        const raw = store.getItem(KEY);
        if (raw) {
          const j = JSON.parse(raw) as ProgressData;
          if (j && j.v === 1) this.data = { ...emptyData(), ...j, totals: { ...emptyData().totals, ...j.totals }, records: { ...emptyData().records, ...j.records } };
        }
      } catch {
        /* unreadable storage: start fresh, never throw into the game */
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

  /** consecutive weeks, ending with this week (or last week if this one is not kept yet), that held the tide */
  tideWeeks(): number {
    const d = this.now();
    let n = 0;
    const cur = this.data.weeks[weekKey(d)];
    const start = cur && cur.activeSec >= TIDE_KEEP_SEC ? 0 : 1;
    for (let i = start; i < 520; i++) {
      const w = this.data.weeks[weekKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * i))];
      if (w && w.activeSec >= TIDE_KEEP_SEC) n++;
      else break;
    }
    return n;
  }

  /** days since the last active day before today (null = never played); for a welcome back, never for guilt */
  daysAway(): number | null {
    const today = dayKey(this.now());
    let last: string | null = null;
    for (const w of Object.values(this.data.weeks)) for (const day of w.days) if (day !== today && (!last || day > last)) last = day;
    if (!last) return null;
    const [y, m, dd] = last.split('-').map(Number);
    const t = this.now();
    return Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(y, m - 1, dd).getTime()) / 86400000);
  }

  /** add live active seconds to the current week (called as the session runs, so a closed tab loses nothing) */
  addActive(sec: number): void {
    if (sec <= 0) return;
    const d = this.now();
    const k = weekKey(d);
    const w = this.data.weeks[k] ?? (this.data.weeks[k] = { activeSec: 0, days: [], sessions: 0 });
    w.activeSec += sec;
    const day = dayKey(d);
    if (!w.days.includes(day)) w.days.push(day);
    this.data.totals.activeSec += sec;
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

  /** returns true when this run is a new best */
  passage(id: string, seconds: number, ghost?: number[]): boolean {
    const r = this.data.records.passages[id];
    if (!r) {
      this.data.records.passages[id] = { bestS: seconds, date: dayKey(this.now()), runs: 1, ghost };
      return true;
    }
    r.runs++;
    if (seconds < r.bestS) {
      r.bestS = seconds;
      r.date = dayKey(this.now());
      r.ghost = ghost;
      return true;
    }
    return false;
  }

  /** the two taps after a session: how it felt (1..5) and how hard it was (1..5). How a session feels
   *  predicts whether people come back, so this is the product's own early warning. */
  feeling(felt: number, effort: number): void {
    this.data.feelings.push({ date: dayKey(this.now()), felt, effort });
    if (this.data.feelings.length > 200) this.data.feelings.shift();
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
