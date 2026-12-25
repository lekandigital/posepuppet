// What the interface draws, as plain data (07 Glass). Pure: tested in Node.
//
// Other owners hand the interface data of their own shapes: 02 The Current's book (the Today data,
// the ending's four beats, the log), Keel's older ending and field guide, the craft registry. This
// file turns whichever of them is present into ONE small model per surface, so that a renderer
// draws the same thing whether it runs at the Keel tag, on 02's branch or in the merged game, and
// so that the gallery can feed it fixtures. Nothing here imports another owner's code: the shapes
// below are structural copies of the fields that are read, all optional, because a branch that has
// not been merged yet simply does not supply them.

import { MARK_NAMES, activeHeadline, metres, mmss, travelWord, weekMinutes } from './format';

// ------------------------------------------------------------------ the weekly tide

export const TIDE_KEEP_MIN = 5;
export const LIGHTHOUSE_MIN = 75;
export const HARBOUR_MIN = 150;

/** 02's TideView, as far as it is read (src/arcade/progress/tide.ts on game/02-current) */
export interface TideViewLike {
  weeks?: number; best?: number; state?: string; absorbed?: number;
  week?: { activeSec?: number; days?: string[]; kept?: boolean; lighthouse?: boolean; harbour?: boolean };
}

export interface TideModel {
  /** whole active minutes this week */
  minutes: number;
  /** 0..1 along the bar, whose right end is a little past the harbour mark */
  fill: number;
  /** where each mark sits along the bar, 0..1 */
  marks: { id: 'kept' | 'lighthouse' | 'harbour'; at: number; minutes: number; reached: boolean; label: string }[];
  kept: boolean;
  /** kept weeks in the run, and the longest there has been */
  weeks: number;
  best: number;
  /** resting: said as resting, never as broken */
  resting: boolean;
  /** the seven days of this week, Monday first: was the player active on each */
  days: { letter: string; on: boolean; today: boolean }[];
  /** one sentence */
  words: string;
}

const BAR_MAX_MIN = HARBOUR_MIN * 1.12;

/** A bar that is honest about a part-full week: the first five minutes (keeping the tide) take the
 *  first eighth of its length, so that a new player's first outing is visibly on the bar, and the
 *  rest is linear to the harbour. */
export function tideFill(minutes: number): number {
  const m = Math.max(0, minutes);
  const knee = 0.125;
  if (m <= TIDE_KEEP_MIN) return (m / TIDE_KEEP_MIN) * knee;
  return Math.min(1, knee + ((m - TIDE_KEEP_MIN) / (BAR_MAX_MIN - TIDE_KEEP_MIN)) * (1 - knee));
}

export function tideModel(src: { view?: TideViewLike | null; weekActiveSec?: number; weekDays?: string[]; tideWeeks?: number; words?: string; now: Date }): TideModel {
  const v = src.view ?? null;
  const activeSec = v?.week?.activeSec ?? src.weekActiveSec ?? 0;
  const minutes = weekMinutes(activeSec);
  const exact = activeSec / 60;
  const dayKeys = v?.week?.days ?? src.weekDays ?? [];
  const kept = v?.week?.kept ?? exact >= TIDE_KEEP_MIN;
  const weeks = v?.weeks ?? src.tideWeeks ?? (kept ? 1 : 0);
  const now = src.now;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const key = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = key(now);
  const days = letters.map((letter, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return { letter, on: dayKeys.includes(key(d)), today: key(d) === todayKey };
  });
  const resting = v?.state === 'resting';
  let words = src.words ?? '';
  if (!words) {
    if (kept) words = weeks > 1 ? `The tide is in: ${weeks} weeks running.` : 'The tide is in for this week.';
    else {
      const left = Math.max(0, TIDE_KEEP_MIN * 60 - activeSec);
      words = `Five active minutes this week keeps the tide in. ${mmss(left)} to go.`;
    }
  }
  return {
    minutes, fill: tideFill(exact), kept, weeks, best: v?.best ?? weeks, resting, days, words,
    marks: [
      { id: 'kept', at: tideFill(TIDE_KEEP_MIN), minutes: TIDE_KEEP_MIN, reached: kept, label: 'the tide' },
      { id: 'lighthouse', at: tideFill(LIGHTHOUSE_MIN), minutes: LIGHTHOUSE_MIN, reached: v?.week?.lighthouse ?? exact >= LIGHTHOUSE_MIN, label: 'the lighthouse' },
      { id: 'harbour', at: tideFill(HARBOUR_MIN), minutes: HARBOUR_MIN, reached: v?.week?.harbour ?? exact >= HARBOUR_MIN, label: 'the harbour' },
    ],
  };
}

// ------------------------------------------------------------------ the log

/** 02's LogView, as far as it is read (src/arcade/progress/log.ts on game/02-current) */
export interface LogViewLike {
  chapter?: number; found?: number; total?: number; nextLine?: string;
  next?: { id: string; shape: string; chapter: number } | null;
  chapters?: { n: number; name: string; open: boolean; brings?: string; found: number; total: number; entries: { id: string; kind: string; name: string | null; shape: string; text: string | null; found: string | null }[] }[];
}

/** Keel's field guide (ui/hud.ts at the tag; play/places.module.ts supplies it) */
export interface GuideDataLike {
  places?: { name: string; text: string; found: { first: string; visits: number } | null }[];
  found?: number; total?: number;
  sections?: { title: string; rows: [string, string][] }[];
}

export interface LogEntryModel { id: string; kind: string; name: string | null; shape: string; text: string | null; when: string | null }
export interface LogChapterModel { n: number; name: string; open: boolean; brings: string; found: number; total: number; entries: LogEntryModel[] }
export interface LogModel {
  found: number; total: number;
  /** the chapter the log has reached (1 when there are no chapters) */
  chapter: number;
  chapters: LogChapterModel[];
  /** marks, rivals, bay records and anything else an owner contributes: plain rows */
  pages: { title: string; rows: [string, string][] }[];
  /** one line about what lies ahead (never a demand) */
  nextLine: string;
}

export function logModel(src: { view?: LogViewLike | null; guide?: GuideDataLike | null; pages?: { title: string; rows: [string, string][] }[] }): LogModel {
  const pages = [...(src.pages ?? [])];
  const v = src.view;
  if (v && v.chapters && v.chapters.length) {
    return {
      found: v.found ?? 0, total: v.total ?? 0, chapter: v.chapter ?? 1, nextLine: v.nextLine ?? '', pages,
      chapters: v.chapters.map((c) => ({
        n: c.n, name: c.name, open: c.open, brings: c.brings ?? '', found: c.found, total: c.total,
        entries: c.entries.map((e) => ({ id: e.id, kind: e.kind, name: e.name, shape: e.shape, text: e.text, when: e.found })),
      })),
    };
  }
  // the Keel tag: one unnamed chapter of places, found and unfound
  const g = src.guide ?? {};
  const places = g.places ?? [];
  for (const s of g.sections ?? []) if (!pages.some((p) => p.title === s.title)) pages.push({ title: s.title, rows: s.rows });
  const found = g.found ?? places.filter((p) => p.found).length, total = g.total ?? places.length;
  return {
    found, total, chapter: 1, pages,
    nextLine: found < total ? 'A place is still unfound somewhere around the bay.' : 'Every place is found. The bay still changes every day.',
    chapters: places.length ? [{
      n: 1, name: 'The bay', open: true, brings: '', found, total,
      entries: places.map((p, i) => ({ id: `place:${i}`, kind: 'place', name: p.found ? p.name : null, shape: 'A place', text: p.found ? p.text : null, when: p.found ? p.found.first : null })),
    }] : [],
  };
}

// ------------------------------------------------------------------ the ending: four beats

/** Keel's session summary (core/Progress.ts), as far as it is read */
export interface SummaryLike {
  activeSec?: number; playSec?: number; distanceM?: Record<string, number>;
  kicks?: number; strokes?: number; steps?: number; flaps?: number; breaches?: number; bestBreachM?: number;
  places?: string[]; newPlaces?: string[]; records?: string[];
}

/** what the 'ending' card carries: Keel's fields, and 02's `beats` when 02 is in the build */
export interface EndingDataLike {
  summary?: SummaryLike; weekActiveSec?: number; weekDays?: string[]; tideWeeks?: number; placeNames?: Record<string, string>; now?: Date;
  beats?: {
    did?: { activeSec?: number; playSec?: number; distance?: { kind: string; metres: number }[]; counts?: { label: string; value: number }[]; places?: number; newPlaces?: string[]; length?: string; mood?: string; finished?: boolean };
    moment?: { image: string | null; what: string; number: number; unit: string; kind?: string } | null;
    tide?: { view?: TideViewLike; words?: string; crossed?: string[] };
    log?: { found?: { id: string; name: string; kind: string }[]; marks?: { on: string; name: string; mark: number; markName?: string; isNew?: boolean }[]; records?: string[]; chapterOpened?: number | null; nextLine?: string; view?: LogViewLike };
  };
  next?: string;
  sealegs?: { level?: number; frac?: number; choice?: { level: number; slot: string; title: string; options: { id: string; name: string }[] } | null };
  welcomeBack?: boolean;
  chooseLook?: (level: number, optionId: string) => boolean;
}

export interface EndingModel {
  /** beat 1: what you did */
  did: { value: string; unit: string; sub: string; stats: { value: string; label: string }[] };
  /** beat 2: the best moment: a still and its number, or the number alone, or nothing */
  moment: { image: string | null; what: string; value: string; unit: string } | null;
  /** beat 3: the tide */
  tide: TideModel;
  crossed: string[];
  /** beat 4: the log: what was found or earned, and the next thing, faintly */
  log: { lines: { text: string; kind: 'found' | 'mark' | 'record' | 'chapter' }[]; nextLine: string };
  /** the one line about when the bay will next be different */
  next: string;
  sealegs: { level: number; frac: number; choice: { level: number; title: string; options: { id: string; name: string }[] } | null } | null;
  welcomeBack: boolean;
}

export function endingModel(d: EndingDataLike): EndingModel {
  const s = d.summary ?? {}, b = d.beats, did = b?.did;
  const now = d.now ?? new Date();
  const activeSec = did?.activeSec ?? s.activeSec ?? 0;
  const playSec = did?.playSec ?? s.playSec ?? 0;
  const head = activeHeadline(activeSec);
  const stats: { value: string; label: string }[] = [];
  const dist = did?.distance ?? Object.entries(s.distanceM ?? {}).filter(([, m]) => m > 5).sort((x, y) => y[1] - x[1]).map(([kind, m]) => ({ kind, metres: m }));
  for (const x of dist.slice(0, 2)) stats.push({ value: metres(x.metres), label: travelWord(x.kind) });
  const counts = did?.counts ?? ([
    s.kicks && (s.distanceM?.swim ?? 0) > 5 ? { label: 'kicks', value: s.kicks } : null,
    s.strokes && (s.distanceM?.row ?? 0) > 5 ? { label: 'strokes', value: s.strokes } : null,
    s.steps && ((s.distanceM?.walk ?? 0) > 5 || (s.distanceM?.ride ?? 0) > 5) ? { label: 'steps', value: s.steps } : null,
    s.flaps ? { label: 'wing beats', value: s.flaps } : null,
  ].filter(Boolean) as { label: string; value: number }[]);
  for (const c of counts.slice(0, 2)) stats.push({ value: String(c.value), label: c.label });
  const nPlaces = did?.places ?? (s.places ?? []).length;
  const newPlaces = did?.newPlaces ?? (s.newPlaces ?? []).map((id) => d.placeNames?.[id] ?? id);
  if (nPlaces) stats.push({ value: String(nPlaces), label: newPlaces.length ? `places, ${newPlaces.length} new` : nPlaces === 1 ? 'place' : 'places' });

  // the best moment: 02's postcard, else the best leap of a Keel-era session
  let moment: EndingModel['moment'] = null;
  if (b?.moment) moment = { image: b.moment.image, what: b.moment.what, value: String(Math.round(b.moment.number * 10) / 10), unit: b.moment.unit };
  else if ((s.bestBreachM ?? 0) > 0) moment = { image: null, what: 'The best leap', value: (s.bestBreachM as number).toFixed(1), unit: 'm' };

  const lines: EndingModel['log']['lines'] = [];
  if (b?.log?.chapterOpened) lines.push({ text: `A new chapter of the log is open`, kind: 'chapter' });
  for (const m of b?.log?.marks ?? []) lines.push({ text: `${m.markName ?? MARK_NAMES[m.mark] ?? 'A mark'} on ${m.name}`, kind: 'mark' });
  if (b?.log?.found) for (const f of b.log.found) lines.push({ text: f.name, kind: 'found' });
  else for (const n of newPlaces) lines.push({ text: n, kind: 'found' });
  for (const r of b?.log?.records ?? s.records ?? []) lines.push({ text: r, kind: 'record' });

  const sub = activeSec >= 5
    ? `of ${mmss(playSec)} on the water. Active means your body was doing the work.`
    : `${mmss(playSec)} on the water. Play with your body and the minutes you move are counted here.`;

  return {
    did: { value: head.value, unit: head.unit, sub, stats },
    moment,
    tide: tideModel({ view: b?.tide?.view ?? null, weekActiveSec: d.weekActiveSec, weekDays: d.weekDays, tideWeeks: d.tideWeeks, words: b?.tide?.words, now }),
    crossed: b?.tide?.crossed ?? [],
    log: { lines: lines.slice(0, 6), nextLine: b?.log?.nextLine ?? '' },
    next: d.next ?? '',
    sealegs: d.sealegs ? { level: d.sealegs.level ?? 0, frac: Math.min(1, Math.max(0, d.sealegs.frac ?? 0)), choice: d.sealegs.choice ? { level: d.sealegs.choice.level, title: d.sealegs.choice.title, options: d.sealegs.choice.options } : null } : null,
    welcomeBack: !!d.welcomeBack,
  };
}

// ------------------------------------------------------------------ the Today screen

export const LENGTHS = [{ id: 'dip', minutes: 4 }, { id: 'swim', minutes: 10 }, { id: 'voyage', minutes: 18 }] as const;
export const MOODS = ['calm', 'steady', 'lively'] as const;

/** 02's TodayData, as far as it is read (src/arcade/core/book.ts on game/02-current) */
export interface TodayDataLike {
  date?: string; tide?: TideViewLike; tideWords?: string;
  conditions?: { words?: string; hour?: number; moonlit?: boolean; whale?: boolean; longSwell?: boolean };
  log?: { chapter?: number; chapterName?: string; found?: number; total?: number; nextLine?: string };
  lengths?: { id: string; minutes: number }[]; moods?: string[];
  suggested?: { length?: string; mood?: string }; offer?: string | null;
  /** 02's ONE rule for the current Start would begin (core/book.ts planNow, from 2026-12-24): it already counts ?length and ?mood, a choice made
   *  on this visit, the saved setting, and the first current's and the welcome back's Dip. Shown as it is, Today cannot disagree with the outing. */
  plan?: { length?: string; mood?: string; why?: string; first?: boolean; welcomeBack?: boolean; minutes?: number };
  coming?: { what: string; line: string; inDays: number }[];
  welcomeBack?: boolean; first?: boolean;
}

export interface TodayModel {
  date: string;
  tide: TideModel;
  /** a few words about the day, or '' when nothing in the build knows */
  conditions: string;
  /** the next thing in the log, as one line, or '' */
  next: string;
  logLine: string;
  lengths: { id: string; minutes: number }[];
  moods: string[];
  length: string;
  mood: string;
  /** a livelier (or calmer) mood on offer, never imposed */
  offer: string | null;
  coming: string | null;
  welcomeBack: boolean;
  first: boolean;
  /** the director is in the build: length and mood shape a current. Without it the bay is simply open */
  hasCurrent: boolean;
}

export function todayModel(src: { data?: TodayDataLike | null; weekActiveSec?: number; weekDays?: string[]; tideWeeks?: number; now: Date; dayKey: string; length?: string | null; mood?: string | null; found?: number; total?: number }): TodayModel {
  const d = src.data ?? null;
  const lengths = d?.lengths && d.lengths.length ? d.lengths : LENGTHS.map((l) => ({ ...l }));
  const moods = d?.moods && d.moods.length ? d.moods : [...MOODS];
  const pick = <T extends string>(want: string | null | undefined, list: T[], dflt: T): T => (want && (list as string[]).includes(want) ? (want as T) : dflt);
  // (02's plan first: it is what the director composes. The saved setting alone showed a Swim over a first current's Dip and a welcome back's.)
  const length = pick(d?.plan?.length ?? src.length ?? d?.suggested?.length, lengths.map((l) => l.id), 'swim');
  const mood = pick(d?.plan?.mood ?? src.mood ?? d?.suggested?.mood, moods, 'steady');
  const coming = (d?.coming ?? []).find((c) => c.what !== 'tomorrow' && c.inDays > 0) ?? null;
  const found = d?.log?.found ?? src.found, total = d?.log?.total ?? src.total;
  return {
    date: d?.date ?? src.dayKey,
    tide: tideModel({ view: d?.tide ?? null, weekActiveSec: src.weekActiveSec, weekDays: src.weekDays, tideWeeks: src.tideWeeks, words: d?.tideWords, now: src.now }),
    conditions: d?.conditions?.words ?? '',
    next: d?.log?.nextLine ?? '',
    logLine: d?.log?.chapterName ? `${d.log.chapterName} · ${found ?? 0} of ${total ?? 0}` : total ? `${found ?? 0} of ${total} places found` : '',
    lengths, moods, length, mood,
    offer: d?.offer ?? null,
    coming: coming ? coming.line : null,
    welcomeBack: !!d?.welcomeBack, first: !!d?.first,
    hasCurrent: !!d,
  };
}

// ------------------------------------------------------------------ what to be

export interface CraftLike { id: string; kind: string; name: string; chapter?: number; order?: number }

export interface BodyChoice {
  id: string;
  name: string;
  /** 'swim' | 'bird' | 'row' | 'fly' | … */
  kind: string;
  /** one short line under the name */
  line: string;
  /** this is who the player is now */
  current: boolean;
  /** a body that asks nothing and is always here (the dolphin, and every craft of chapter 0) */
  free: boolean;
}

const BODY_LINES: Record<string, string> = {
  dolphin: 'The bay from the water. Kick, dive, leap.',
  pteranodon: 'The sky, slowly. It lives on rising air.',
  butterfly: 'A few metres of flowers, from very close.',
  murre: 'A seabird that falls from the air into the sea.',
  scull: 'Long steady strokes. The best seat in the bay.',
  rowboat: 'A wooden boat, unhurried.',
  m33: 'Macchi M.33, 1925. A rest and a view.',
  s6b: 'Supermarine S.6B, 1931. Faster than it looks.',
  mc72: 'Macchi M.C.72, 1934. Two engines, two propellers.',
};
const KIND_LINES: Record<string, string> = { bird: 'Wings. Nothing is asked of you.', row: 'Oars.', fly: 'An aircraft. A rest and a view.', paddle: 'A paddle.', ride: 'Something to ride.' };

/** The bodies a player may be right now, in the order they are offered. There are no locks to
 *  show: a body that the log has not opened yet is simply not in the list (and under open bay
 *  every one is). The dolphin and the bodies that ask nothing come first, always. */
export function bodyChoices(src: { craft: CraftLike[]; present: (id: string) => boolean; open: (c: CraftLike) => boolean; activeId: string | null }): BodyChoice[] {
  const out: BodyChoice[] = [{ id: 'dolphin', name: 'Dolphin', kind: 'swim', line: BODY_LINES.dolphin, current: src.activeId === null, free: true }];
  const list = src.craft.filter((c) => src.present(c.id) && (c.chapter === 0 || src.open(c)));
  const free = list.filter((c) => c.chapter === 0).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  const rest = list.filter((c) => c.chapter !== 0).sort((a, b) => (a.chapter ?? 1) - (b.chapter ?? 1) || (a.order ?? 100) - (b.order ?? 100));
  for (const c of [...free, ...rest]) out.push({ id: c.id, name: c.name, kind: c.kind, line: BODY_LINES[c.id] ?? KIND_LINES[c.kind] ?? '', current: src.activeId === c.id, free: c.chapter === 0 });
  return out;
}
