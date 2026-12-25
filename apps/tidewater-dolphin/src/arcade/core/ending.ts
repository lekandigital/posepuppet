// The ending — four beats after every outing, the same every time, including after a four-minute
// dip: what you did (active minutes, large); the best moment as a still with its number, the
// postcard; the tide; the log and the next thing in it. Then the two taps (how it felt, how hard
// it was), then one line about when the bay will next be different.
//
// This file supplies the DATA and shows the card through the interface slot; 07 Glass renders it.
// The card's `data` is a superset of what the default renderer reads (summary, weekActiveSec,
// weekDays, tideWeeks, placeNames, now), so the card as it was still draws; the four beats are in
// `data.beats`, the line in `data.next`, and `plain` tells the same story in rows and lines for any
// renderer that knows neither.

import type { Arcade } from '../index';
import type { Kernel } from '../kernel';
import type { Book, EndingBeats } from './book';
import type { OutingRecord, SessionSummary } from './Progress';

export interface EndingExtra {
  /** what the outing was */
  outing: NonNullable<SessionSummary['outing']>;
  moment: EndingBeats['moment'];
  /** the plan and what actually happened, for the record (the harness reads them) */
  plan?: unknown;
  actual?: unknown;
  /** called with the button pressed: 'again' (another current), 'keep' (swim on), 'done' */
  onChoice?(id: string): void;
}

/** the last ending shown, without its picture (window.__ARCADE.state().ending) */
export let lastEnding: Record<string, unknown> | null = null;

const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/** what a session with no current in hand was, by what was done most of */
const freeKicker = (kind: string | undefined): string => (kind === 'row' ? 'A row' : kind === 'fly' || kind === 'bird' ? 'A flight' : kind === 'swim' || kind === undefined ? 'A swim' : 'Out on the bay');
const metres = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

export function showEnding(k: Kernel, arcade: Arcade, book: Book, extra: EndingExtra): void {
  const p = arcade.progress;
  arcade.session.outing = extra.outing;
  book.noteDay();
  // (read before this outing is recorded: the welcome back lasts until the first outing of the day back has ended)
  const wasWelcomeBack = book.welcomeBack;
  const s = arcade.session.finish();
  const rec: OutingRecord = {
    date: s.date, length: extra.outing.length, mood: extra.outing.mood, finished: extra.outing.finished, playSec: Math.round(s.playSec), activeSec: Math.round(s.activeSec),
    events: (s.events ?? []).map((e) => ({ id: e.id, number: e.number, mark: e.mark })), declined: extra.outing.declined,
    best: extra.moment ? { what: extra.moment.what, number: extra.moment.number, unit: extra.moment.unit } : undefined,
  };
  p.outing(rec);
  p.save();
  k.bus.emit('outing:end', { activeSec: s.activeSec, playSec: s.playSec, length: extra.outing.length });
  // (the Keel-era name, until sound and interface have moved to outing:end)
  k.bus.emit('session:finish', { activeSec: s.activeSec, playSec: s.playSec });
  const e = book.ending(s, extra.moment, wasWelcomeBack);
  const week = p.thisWeek();
  const placeNames: Record<string, string> = {};
  for (const pl of k.registry.places.list) placeNames[pl.id] = pl.name;
  const mins = s.activeSec / 60;
  const title = s.activeSec >= 60 ? `${mins < 10 ? mins.toFixed(1) : Math.round(mins)} active minutes` : s.activeSec >= 5 ? `${Math.round(s.activeSec)} active seconds` : 'A look around';
  const rows: [string, string][] = [];
  for (const d of e.beats.did.distance.slice(0, 2)) rows.push([metres(d.metres), d.kind === 'swim' ? 'swum' : d.kind === 'row' ? 'rowed' : d.kind === 'fly' || d.kind === 'bird' ? 'flown' : d.kind]);
  for (const c of e.beats.did.counts.slice(0, 2)) rows.push([String(c.value), c.label]);
  if (e.beats.moment) rows.push([`${e.beats.moment.number} ${e.beats.moment.unit}`, 'the best moment']);
  rows.push([`${Math.floor(e.beats.tide.view.week.activeSec / 60)} min`, 'this week']);
  lastEnding = {
    title, activeSec: Math.round(s.activeSec), playSec: Math.round(s.playSec), outing: extra.outing,
    events: s.events ?? [], moment: e.beats.moment ? { ...e.beats.moment, image: e.beats.moment.image ? `(${e.beats.moment.image.length} characters of JPEG)` : null } : null,
    tide: { weeks: e.beats.tide.view.weeks, state: e.beats.tide.view.state, weekMin: Math.floor(e.beats.tide.view.week.activeSec / 60), words: e.beats.tide.words, crossed: e.beats.tide.crossed },
    log: { found: e.beats.log.found, marks: e.beats.log.marks, records: e.beats.log.records, chapterOpened: e.beats.log.chapterOpened, nextLine: e.beats.log.nextLine },
    sealegs: { level: e.sealegs.level, frac: Math.round(e.sealegs.frac * 100) / 100, choice: e.sealegs.choice ? e.sealegs.choice.title : null },
    next: e.next, lines: e.lines,
  };
  k.hud.card.show({
    kind: 'ending', pauses: true,
    data: {
      // what the card has always been given
      summary: s, weekActiveSec: week.activeSec, weekDays: week.days, tideWeeks: p.tideWeeks(), placeNames, now: k.clock.now(),
      // the four beats, the line, sea legs
      beats: e.beats, next: e.next, sealegs: e.sealegs, welcomeBack: e.welcomeBack, conditions: e.conditions,
      plan: extra.plan ?? null, actual: extra.actual ?? null,
      /** take the look offered at a sea-legs level (the renderer calls this) */
      chooseLook: (level: number, optionId: string): boolean => book.chooseLook(level, optionId),
    },
    plain: { kicker: extra.outing.length === 'free' ? freeKicker(e.beats.did.distance[0]?.kind) : `Today's ${extra.outing.length}`, title, sub: `of ${mmss(s.playSec)} on the water`, rows, lines: e.lines },
    actions: [{ id: 'again', label: 'Another current' }, { id: 'keep', label: 'Keep swimming' }, { id: 'done', label: 'Done for now', primary: true }],
    // the two taps: how it felt, how hard it was (asked by the ending card's renderer)
    onAction(id, got) {
      if (got.felt !== undefined && got.effort !== undefined) { p.feeling(got.felt, got.effort); p.save(); }
      extra.onChoice?.(id);
    },
    onDismiss() { extra.onChoice?.('done'); },
  });
  arcade.log('finish', `${Math.round(s.activeSec)} active s`);
  arcade.startSession();
}
