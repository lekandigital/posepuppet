// The book — everything above a single outing, wired to the running game: the tide's marks as
// they are passed, the log filling in, chapters opening, sea legs, the welcome back, the data for
// the Today screen and for the ending's four beats. The rules themselves are pure and live in
// src/arcade/progress/; the document is core/Progress.ts. This file listens to the bus and says
// what happened in the game's own words. It draws nothing: 07 Glass renders what it supplies.

import type { Arcade } from '../index';
import type { Kernel } from '../kernel';
import type { SessionSummary } from './Progress';
import { tideWords, type TideCrossing, type TideView } from '../progress/tide';
import { CHAPTERS, LAST_CHAPTER, allEntries, enter, entryOpen, eventChapterOf, logView, openChapters, type EntryDef, type LogSources, type LogView } from '../progress/log';
import { coming, dayConditions, isLongSwell, monthlyRunDue, nextDifferent, type Coming, type DayConditions } from '../progress/calendar';
import { MARK_NAMES, marksTally, type Mark } from '../progress/marks';
import { chapterOpen } from './gate';
import { WELCOME_BACK_BONUS_SEC, choiceAt, choose, type CosmeticChoice, type SeaLegsView } from '../progress/sealegs';
import { LENGTH_MIN, LENGTHS, MOODS, offerFor, type Length, type Mood } from '../director/compose';

declare module '../kernel/events' {
  interface ArcadeEvents {
    /** the day's conditions as the director follows them (until 08 publishes world:time / world:weather, the director's own stand-in) */
    'current:day': { date: string; hour: number; sky: string; swell: number; moonlit: boolean; whale: boolean; words: string };
    /** five or more days away: Luma is waiting, the current is short and easy */
    'welcome:back': { days: number };
    /** the ending's still was taken (no picture travels on the bus) */
    'postcard:taken': { what: string; number: number; unit: string };
    /** The outing in hand was set aside: the player is in a body that asks nothing (a flying animal)
     *  and has taken nothing on. Its clock is stopped; nothing is asked, offered or counted. */
    'outing:aside': { index: number };
    /** ... and taken up again where it was, because they are back in the water */
    'outing:resume': { index: number };
  }
}

/** five or more days away is a welcome back */
export const WELCOME_BACK_DAYS = 5;
/** a new player: the first two weeks */
export const NEW_PLAYER_DAYS = 14;

export interface TodayData {
  date: string;
  tide: TideView;
  tideWords: string;
  conditions: DayConditions;
  log: { chapter: number; chapterName: string; found: number; total: number; next: LogView['next']; nextLine: string };
  lengths: { id: Length; minutes: number }[];
  moods: Mood[];
  /** what Start does when nothing is chosen */
  suggested: { length: Length; mood: Mood };
  /** a livelier mood is on offer (never imposed) */
  offer: Mood | null;
  coming: Coming[];
  welcomeBack: boolean;
  first: boolean;
  monthlyDue: boolean;
  sealegs: SeaLegsView;
  marks: { low: number; high: number; spring: number };
}

export interface EndingBeats {
  did: { activeSec: number; playSec: number; distance: { kind: string; metres: number }[]; counts: { label: string; value: number }[]; places: number; newPlaces: string[]; events: NonNullable<SessionSummary['events']>; length: string; mood: string; finished: boolean; declined: number };
  moment: { image: string | null; what: string; number: number; unit: string; kind: string } | null;
  tide: { view: TideView; words: string; crossed: TideCrossing[] };
  log: { found: { id: string; name: string; kind: string }[]; marks: { on: string; name: string; mark: Mark; markName: string; isNew: boolean }[]; records: string[]; chapterOpened: number | null; next: LogView['next']; nextLine: string; view: LogView };
}

export class Book {
  /** what happened since the last ending (it is drained into the ending's fourth beat) */
  private found: { id: string; name: string; kind: string }[] = [];
  private marksEarned: { on: string; name: string; mark: Mark; markName: string; isNew: boolean }[] = [];
  private crossed: TideCrossing[] = [];
  private opened: number | null = null;
  private ready = false;
  private srcCache: LogSources | null = null;
  private srcAt = -1;
  /** five or more days away (set on arriving: a page load, or the clock moved on to another day) */
  welcomeBack = false;
  daysAway: number | null = null;
  first = false;
  /** passages as the log lists them (set by the passages module) */
  passageDefs: { id: string; name: string; chapter?: number }[] = [];
  private lastLevel: number;
  /** the world shows the day's conditions itself (08 publishes world:time): until then the ending promises only what the director can keep */
  worldShowsTheDay = false;

  constructor(readonly k: Kernel, readonly arcade: Arcade) {
    const p = arcade.progress;
    this.read();
    this.lastLevel = p.seaLegs().level;
    const bus = k.bus;
    bus.on('place:first', (d) => this.note(`place:${d.place}`));
    bus.on('craft:board', (d) => this.note(`body:${d.craft}`));
    bus.on('passage:end', (d) => this.note(`passage:${d.id}`));
    bus.on('event:end', (d) => { if (d.mark >= 1) this.note(`event:${d.event}`); });
    bus.on('jump', (d) => { if (d.metres >= 1) this.note('skill:breach'); });
    bus.on('air:apex', (d) => { if (d.metres >= 1) this.note('skill:breach'); if (d.spins >= 1) this.note('skill:spin'); });
    bus.on('surge:tier', (d) => { if (d.tier >= 2 && d.direction === 'up') this.note('skill:swell'); });
    bus.on('entry', (d) => { if (d.kind === 'clean') this.note('skill:clean-entry'); if (d.chain >= 3) this.note('skill:chain'); if (d.chain >= 5) this.note('skill:long-chain'); });
    bus.on('porpoise', () => this.note('skill:porpoise'));
    bus.on('rival:beaten', () => this.note('rival:first'));
    // (once 08 The Bay publishes the world's own time, the bay shows the day the calendar names)
    bus.on('world:time', () => { this.worldShowsTheDay = true; });
  }

  // ------------------------------------------------------------------ what is open

  /** open bay: every body and place available at once. A setting, the ?open flag, or a run that
   *  saves nothing (every automated run so far expects the whole fleet) unless ?journey asks for
   *  the chapters. The log fills in its own order either way. */
  openBay(): boolean {
    const f = this.k.flags;
    if (f.has('journey')) return false;
    return f.has('open') || !!this.arcade.progress.data.settings.openBay || f.has('noSave');
  }

  /** the chapter the LOG has reached (kept weeks before this one; ?chapter=n pretends, for looking) */
  chapter(): number {
    const forced = this.k.flags.number('chapter', 0);
    return forced >= 1 ? Math.min(LAST_CHAPTER, Math.floor(forced)) : this.arcade.progress.chapter();
  }

  /** something of this chapter may be used now */
  available(chapter: number | undefined): boolean {
    return chapterOpen(chapter, this.chapter(), this.openBay());
  }

  /** The chapter an event belongs to: what its card says, else the dolphin's first chapter, else
   *  its body's (and the events of a body that is open from the start wait for chapter three). */
  eventChapter(e: { body: string; needs?: { chapter?: number } }): number {
    return eventChapterOf(e.needs?.chapter, e.body === 'dolphin' || e.body === 'any' ? 1 : this.k.registry.craft.get(e.body)?.chapter);
  }

  sources(): LogSources {
    const k = this.k;
    // (read at most once a frame: the ending and the state blocks ask several times)
    if (this.srcCache && this.srcAt === k.bus.count) return this.srcCache;
    const features: string[] = [];
    if (k.registry.state.names().includes('verb')) features.push('verb');
    this.srcCache = {
      places: k.registry.places.list.map((p) => ({ id: p.id, name: p.name, chapter: p.chapter, text: p.text })),
      craft: k.registry.craft.list().map((c) => ({ id: c.id, name: c.name, chapter: c.chapter })),
      events: k.registry.events.list().map((e) => ({ id: e.id, name: e.name, chapter: this.eventChapter(e) })),
      passages: this.passageDefs,
      features,
    };
    this.srcAt = k.bus.count;
    return this.srcCache;
  }

  // ------------------------------------------------------------------ the log

  /** Something was done that the log has a line for. It is kept at once; it is announced when its
   *  chapter is open (and otherwise when that chapter opens). */
  note(id: string): void {
    const p = this.arcade.progress;
    if (!enter(p.data.log, id, this.k.clock.dayKey())) return;
    p.save();
    if (!this.ready) return; // (found before the registries were complete: announced with the chapters, below)
    const src = this.sources();
    if (!entryOpen(id, this.chapter(), src)) return;
    const def = allEntries(src).find((e) => e.id === id);
    if (def) this.announce(def);
  }

  private announce(def: EntryDef): void {
    this.found.push({ id: def.id, name: def.name, kind: def.kind });
    this.k.bus.emit('log:entry', { entry: def.id, chapter: def.chapter });
  }

  /** who is arriving: how long they have been away, whether this is a first visit */
  private read(): void {
    const p = this.arcade.progress;
    this.daysAway = p.daysAway();
    this.first = p.data.totals.outings === 0 && p.data.totals.sessions === 0;
    this.welcomeBack = this.daysAway !== null && this.daysAway >= WELCOME_BACK_DAYS && p.data.welcomed !== this.k.clock.dayKey();
  }

  /** once, when every module has installed: open the chapters the kept weeks have earned */
  start(): void {
    if (this.ready) return;
    this.ready = true;
    this.arrive();
  }

  /** Arriving on a day: at a page load, and again whenever the game's date is moved on while the
   *  page is open (a playtest living a week). Chapters the kept weeks have earned are opened, a
   *  return after a gap is welcomed, and what the week has already lit is said again. */
  arrive(): void {
    this.read();
    const p = this.arcade.progress, k = this.k;
    const before = Object.keys(p.data.log.opened).length;
    const opened = openChapters(p.data.log, this.chapter(), k.clock.dayKey(), this.sources());
    for (const c of opened) {
      // the first chapter is simply there; later ones are news
      if (c.n > 1 && before > 0) { this.opened = c.n; k.bus.emit('chapter:open', { chapter: c.n }); k.hud.toast.show({ text: `The log has a new chapter: ${c.name}`, ms: 5200 }); }
      for (const e of c.already) this.announce(e);
    }
    if (opened.length) p.save();
    if (this.welcomeBack) {
      // a small gift of time toward sea legs, once per return, and no word about having been away
      p.data.sealegs.bonusSec += WELCOME_BACK_BONUS_SEC;
      p.data.welcomed = k.clock.dayKey();
      p.save();
      k.bus.emit('welcome:back', { days: this.daysAway ?? 0 });
    }
    // what the week has already lit stays lit for whoever arrives later (08 lights the world from these)
    const t = p.tide();
    if (t.week.lighthouse) k.bus.emit('tide:lighthouse', { week: t.week.key, minutes: Math.floor(t.week.activeSec / 60) });
    if (t.week.harbour) k.bus.emit('tide:harbour', { week: t.week.key, minutes: Math.floor(t.week.activeSec / 60) });
  }

  /** once a frame: the week's marks as they are passed, and sea legs */
  frame(): void {
    const s = this.arcade.session, p = this.arcade.progress, k = this.k;
    if (s.crossings.length) {
      const t = p.tide();
      for (const c of s.crossings.splice(0)) {
        this.crossed.push(c);
        const minutes = Math.floor(t.week.activeSec / 60);
        if (c === 'kept') { k.bus.emit('tide:kept', { week: t.week.key, weeks: t.weeks }); k.hud.toast.show({ text: t.weeks > 1 ? `The tide is in: ${t.weeks} weeks running` : 'The tide is in for this week', ms: 4200 }); }
        else if (c === 'lighthouse') { k.bus.emit('tide:lighthouse', { week: t.week.key, minutes }); k.hud.toast.show({ text: 'Seventy-five active minutes this week. The lighthouse is lit.', ms: 5200 }); }
        else { k.bus.emit('tide:harbour', { week: t.week.key, minutes }); k.hud.toast.show({ text: 'A hundred and fifty active minutes. The harbour lanterns are on.', ms: 5200 }); }
      }
    }
    const level = p.seaLegs().level;
    if (level > this.lastLevel) {
      this.lastLevel = level;
      p.data.sealegs.level = level;
      k.bus.emit('sealegs:level', { level });
      const c = choiceAt(level);
      k.hud.toast.show({ text: c ? `Sea legs ${level}. ${c.title} is yours to choose.` : `Sea legs ${level}`, ms: 4600 });
    }
  }

  /** a mark was earned on an event or a passage (the director and the passages module call this) */
  mark(on: string, name: string, mark: Mark, isNew: boolean): void {
    if (mark < 1) return;
    this.marksEarned.push({ on, name, mark, markName: MARK_NAMES[mark], isNew });
    this.k.bus.emit('mark:earned', { on, mark: mark as 1 | 2 | 3 });
  }

  /** take the look offered at a sea-legs level (07 and 12 call this from the wardrobe or the ending) */
  chooseLook(level: number, optionId: string): boolean {
    const p = this.arcade.progress;
    const slot = choose(p.data.sealegs, p.data.cosmetics, level, optionId);
    if (slot) p.save();
    return !!slot;
  }

  // ------------------------------------------------------------------ data for the interface

  conditions(): DayConditions {
    return dayConditions(this.k.clock.now());
  }

  view(): LogView {
    const p = this.arcade.progress;
    return logView(p.data.log, this.chapter(), this.sources(), p.tide().week.kept);
  }

  /** is the player in their first two weeks (no all-out events by default) */
  newPlayer(): boolean {
    const d = this.arcade.progress.daysSinceFirst();
    return d === null || d < NEW_PLAYER_DAYS;
  }

  monthlyDue(): boolean {
    return monthlyRunDue(this.arcade.progress.data.monthly, this.k.clock.now());
  }

  /** the last few outings' two taps, oldest first */
  ratings(): { felt: number; effort: number }[] {
    return this.arcade.progress.data.outings.filter((o) => o.felt !== undefined && o.effort !== undefined).slice(-4).map((o) => ({ felt: o.felt!, effort: o.effort! }));
  }

  today(): TodayData {
    const p = this.arcade.progress, k = this.k;
    const tide = p.tide();
    const v = this.view();
    const s = p.data.settings;
    const length = (LENGTHS as string[]).includes(k.flags.get('length') ?? '') ? (k.flags.get('length') as Length) : (LENGTHS as string[]).includes(s.length ?? '') ? (s.length as Length) : 'swim';
    const mood = (MOODS as string[]).includes(k.flags.get('mood') ?? '') ? (k.flags.get('mood') as Mood) : (MOODS as string[]).includes(s.mood ?? '') ? (s.mood as Mood) : 'steady';
    const tally = marksTally(p.data.marks);
    return {
      date: k.clock.dayKey(), tide, tideWords: tideWords(tide), conditions: this.conditions(),
      log: { chapter: v.chapter, chapterName: CHAPTERS[v.chapter - 1].name, found: v.found, total: v.total, next: v.next, nextLine: v.nextLine },
      lengths: LENGTHS.map((id) => ({ id, minutes: LENGTH_MIN[id] })), moods: MOODS,
      suggested: { length, mood }, offer: offerFor(this.ratings(), mood),
      coming: coming(k.clock.now(), p.data.monthly), welcomeBack: this.welcomeBack, first: this.first, monthlyDue: this.monthlyDue(),
      sealegs: p.seaLegs(), marks: { low: tally.low, high: tally.high, spring: tally.spring },
    };
  }

  /** The ending's four beats, from a finished session. Draining: what was found and earned since
   *  the last ending is reported once. */
  ending(s: SessionSummary, moment: EndingBeats['moment']): { beats: EndingBeats; next: string; sealegs: SeaLegsView & { choice: CosmeticChoice | null }; welcomeBack: boolean; conditions: DayConditions; lines: string[] } {
    const p = this.arcade.progress, k = this.k;
    const names: Record<string, string> = {};
    for (const pl of k.registry.places.list) names[pl.id] = pl.name;
    const tide = p.tide();
    const v = this.view();
    const counts: { label: string; value: number }[] = [];
    if (s.kicks && (s.distanceM.swim ?? 0) > 5) counts.push({ label: 'kicks', value: s.kicks });
    if (s.strokes && (s.distanceM.row ?? 0) > 5) counts.push({ label: 'strokes', value: s.strokes });
    if (s.steps && ((s.distanceM.walk ?? 0) > 5 || (s.distanceM.ride ?? 0) > 5)) counts.push({ label: 'steps', value: s.steps });
    if (s.flaps) counts.push({ label: 'wing beats', value: s.flaps });
    if (s.breaches) counts.push({ label: 'leaps', value: s.breaches });
    const beats: EndingBeats = {
      did: {
        activeSec: s.activeSec, playSec: s.playSec,
        distance: Object.entries(s.distanceM).filter(([, m]) => m > 5).sort((a, b) => b[1] - a[1]).map(([kind, metres]) => ({ kind, metres: Math.round(metres) })),
        counts, places: s.places.length, newPlaces: s.newPlaces.map((id) => names[id] ?? id), events: s.events ?? [],
        length: s.outing?.length ?? 'free', mood: s.outing?.mood ?? '', finished: !!s.outing?.finished, declined: s.outing?.declined ?? 0,
      },
      moment,
      tide: { view: tide, words: tideWords(tide), crossed: this.crossed.splice(0) },
      log: { found: this.found.splice(0), marks: this.marksEarned.splice(0), records: s.records, chapterOpened: this.opened, next: v.next, nextLine: v.nextLine, view: v },
    };
    this.opened = null;
    const legs = p.seaLegs();
    const pending = legs.pending[0];
    // the lines a plain card can show (any renderer that does not know the four beats still tells the story)
    const mins = s.activeSec / 60;
    const lines = [
      beats.moment ? `${beats.moment.what}` : '',
      ...beats.log.marks.map((m) => `${m.markName} on ${m.name}`),
      ...beats.log.found.map((f) => `In the log: ${f.name}`),
      ...beats.log.records,
      beats.tide.words,
      v.nextLine,
      nextDifferent(k.clock.now(), p.data.monthly, this.worldShowsTheDay),
    ].filter(Boolean);
    void mins;
    return {
      beats, next: nextDifferent(k.clock.now(), p.data.monthly, this.worldShowsTheDay),
      sealegs: { ...legs, choice: pending ? choiceAt(pending) : null },
      welcomeBack: this.welcomeBack, conditions: this.conditions(), lines,
    };
  }

  /** is today a long-swell day (the log has a line for being out on one) */
  noteDay(): void {
    const c = this.conditions();
    if (c.whale) this.note('day:whale');
    if (c.moonlit) this.note('day:moonlit');
    if (isLongSwell(this.k.clock.now())) this.note('day:long-swell');
  }
}

let book: Book | null = null;
/** the page's book (made by core/module.ts; null with ?noArcade or before the arcade exists) */
export function getBook(): Book | null { return book; }
export function setBook(b: Book): void { book = b; }
