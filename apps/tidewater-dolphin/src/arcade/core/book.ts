// The book — everything above a single outing, wired to the running game: the tide's marks as
// they are passed, the log filling in, chapters opening, sea legs, the welcome back, the data for
// the Today screen and for the ending's four beats. The rules themselves are pure and live in
// src/arcade/progress/; the document is core/Progress.ts. This file listens to the bus and says
// what happened in the game's own words. It draws nothing: 07 Glass renders what it supplies.

import type { Arcade } from '../index';
import type { Kernel } from '../kernel';
import type { SessionSummary } from './Progress';
import { tideWords, type TideCrossing, type TideView, type WeekDays } from '../progress/tide';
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
    /** The time that is left is the way home's: the events not yet begun were put down (how many), and
     *  the way home is laid for what remains. Once an outing at most; not said when the plan simply
     *  reaches its glide (that is `outing:glide`, which follows this when the player is swimming). */
    'outing:homeward': { dropped: number; remainingSec: number };

  }
}

/** five or more days away is a welcome back */
export const WELCOME_BACK_DAYS = 5;
/** a new player: the first two weeks */
export const NEW_PLAYER_DAYS = 14;

/** The current that Start would begin now, and why it is that one. ONE rule, read by Today, by the
 *  director when it composes, and by anyone who shows a length: so they cannot disagree.
 *
 *    chosen    the player chose the length on this visit (in Today, or ?length): it wins
 *    first     nobody has finished a current here and nothing was chosen: the introductory Dip
 *    welcome   back after five days or more and nothing was chosen today: an easy Dip, calm
 *    usual     the saved setting, or a Swim at a steady mood
 */
export interface PlanNow {
  length: Length;
  mood: Mood;
  why: 'chosen' | 'first' | 'welcome' | 'usual';
  /** this would be the first current of all / the welcome back (whatever its length) */
  first: boolean;
  welcomeBack: boolean;
  /** which of the two the player chose themselves for this outing */
  explicit: { length: boolean; mood: boolean };
  /** the length's nominal minutes (4, 10, 18): what Today says; the composed plan has its own exact seconds */
  minutes: number;
}

/** an outing in hand, as the director reports it to the book (for Today while one is running) */
export interface RunningNow { length: Length; mood: Mood; totalSec: number; elapsedSec: number; remainingSec: number; state: string }

export interface TodayData {
  date: string;
  tide: TideView;
  /** this week day by day: measured seconds for the days that are known, and which are not (never an inferred figure) */
  week: WeekDays;
  tideWords: string;
  conditions: DayConditions;
  log: { chapter: number; chapterName: string; found: number; total: number; next: LogView['next']; nextLine: string };
  lengths: { id: Length; minutes: number }[];
  moods: Mood[];
  /** What Start does now: the plan the director will compose (PlanNow). It already counts ?length and
   *  ?mood, a choice made on this visit, the saved setting, and the first and welcome-back defaults:
   *  show THIS, not the saved setting, and Today cannot disagree with the outing. */
  suggested: { length: Length; mood: Mood };
  /** the same, with why it is that one and whether the player chose it */
  plan: PlanNow;
  /** the outing in hand, when one has begun (its own length and clock: a plan changed while it runs is for the NEXT one) */
  running: RunningNow | null;
  /** the current on offer as composed, before it has begun: its planned seconds (an outing with a row in it is longer than its length's round minutes) */
  offered: { length: Length; mood: Mood; totalSec: number } | null;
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
  /** days since the last active day before today (read on arriving: a page load, or the clock moved on to another day) */
  daysAway: number | null = null;
  /** what the player chose on this visit (book.choose, a settings:change from the interface): it wins over the first and welcome-back defaults for the day it was made on */
  private chosen: { day: string; length?: Length; mood?: Mood } = { day: '' };
  /** told when the plan Start would begin has changed (the director recomposes a current that is still only offered) */
  onPlan: (() => void) | null = null;
  /** which outing of the day comes next, and how many were composed on this visit (the director's; a build without it: the first) */
  outingNo: () => { nth: number; composed: number } = () => ({ nth: 0, composed: 0 });
  /** the outing in hand, when one has begun (the director's) */
  runningNow: () => RunningNow | null = () => null;
  /** the current on offer as it was actually composed, before it has begun (the director's): its real planned time */
  offeredNow: () => { length: Length; mood: Mood; totalSec: number } | null = () => null;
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
    // The interface says when the player changes How long or How lively (07: ui/sources.ts `changed`,
    // `settings:change { area: 'current', key: 'length' | 'mood', value }`). That is a choice, made now.
    // (Heard through onAny, as 06 hears it: the event is 07's to declare.)
    bus.onAny((e) => {
      if ((e.type as string) !== 'settings:change') return;
      const d = e.data as { area?: string; key?: string; value?: unknown };
      if (d.area !== 'current' || (d.key !== 'length' && d.key !== 'mood')) return;
      this.choose({ [d.key]: d.value } as { length?: string; mood?: string }, false);
    });
  }

  // ------------------------------------------------------------------ the plan Start would begin

  /** nobody has finished or ended anything here yet (live: it stops being true the moment an outing is recorded) */
  get first(): boolean {
    const t = this.arcade.progress.data.totals;
    return t.outings === 0 && t.sessions === 0;
  }

  /** Five or more days away, and no outing has been recorded today: the WHOLE of the first day back,
   *  until its first outing ends. (As first written it was true until the page was next loaded: a
   *  player who was welcomed, shown an easy Dip and then reloaded the page found a Swim.) The small
   *  gift toward sea legs is still given once per return: `welcomed`. */
  get welcomeBack(): boolean {
    if (this.daysAway === null || this.daysAway < WELCOME_BACK_DAYS) return false;
    const today = this.k.clock.dayKey();
    return !this.arcade.progress.data.outings.slice(-8).some((o) => o.date === today);
  }

  /** The player chooses the length or the mood of the next current. It is kept as their setting (as
   *  the interface's own control keeps it) and, for today, it wins over the first and welcome-back
   *  defaults. `write`: also store it as the saved setting (false when the interface has done so). */
  choose(c: { length?: string; mood?: string }, write = true): void {
    const day = this.k.clock.dayKey();
    if (this.chosen.day !== day) this.chosen = { day };
    const st = this.arcade.progress.data.settings;
    let any = false;
    if (typeof c.length === 'string' && (LENGTHS as string[]).includes(c.length)) { this.chosen.length = c.length as Length; if (write && st.length !== c.length) { st.length = c.length; } any = true; }
    if (typeof c.mood === 'string' && (MOODS as string[]).includes(c.mood)) { this.chosen.mood = c.mood as Mood; if (write && st.mood !== c.mood) { st.mood = c.mood; } any = true; }
    if (!any) return;
    if (write) this.arcade.progress.save();
    this.onPlan?.();
  }

  /** the current Start would begin now (PlanNow, above) */
  planNow(): PlanNow {
    const f = this.k.flags, st = this.arcade.progress.data.settings;
    const { nth, composed } = this.outingNo();
    const day = this.k.clock.dayKey();
    const pickL = (v: unknown): Length | undefined => ((LENGTHS as string[]).includes(String(v ?? '')) ? (v as Length) : undefined);
    const pickM = (v: unknown): Mood | undefined => ((MOODS as string[]).includes(String(v ?? '')) ? (v as Mood) : undefined);
    // (a run that saves nothing is never "first" unless ?first asks: whole outings have to be testable)
    const first = nth === 0 && (f.has('first') || (this.first && !f.has('noSave')));
    const welcomeBack = (nth === 0 && this.welcomeBack) || (composed === 0 && f.has('welcome'));
    const mine = this.chosen.day === day ? this.chosen : { day };
    // chosen: by the URL, or on this visit; and for someone who has never swum a current, a length they
    // set before their first one is their choice too (there is no older habit it could be left over from)
    const chosenL = pickL(f.get('length')) ?? mine.length ?? (first && !welcomeBack ? pickL(st.length) : undefined);
    const chosenM = pickM(f.get('mood')) ?? mine.mood ?? (first && !welcomeBack ? pickM(st.mood) : undefined);
    const length: Length = chosenL ?? (first || welcomeBack ? 'dip' : pickL(st.length) ?? 'swim');
    const mood: Mood = chosenM ?? (welcomeBack ? 'calm' : pickM(st.mood) ?? 'steady');
    return {
      length, mood, first, welcomeBack, explicit: { length: !!chosenL, mood: !!chosenM },
      why: chosenL ? 'chosen' : first ? 'first' : welcomeBack ? 'welcome' : 'usual',
      minutes: LENGTH_MIN[length],
    };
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

  /** who is arriving: how long they have been away */
  private read(): void {
    this.daysAway = this.arcade.progress.daysAway();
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
    // (Arriving writes nothing by itself: a save is not changed by being looked at. What arriving
    // found, a chapter opened, the gift below, is in the document in hand and is saved with the first
    // thing that is really done, five active seconds or a setting. Until 2026-12-24 opening the page
    // on an older save rewrote it at once.)
    if (this.welcomeBack) {
      // a small gift of time toward sea legs, once per return, and no word about having been away
      if (p.data.welcomed !== k.clock.dayKey()) {
        p.data.sealegs.bonusSec += WELCOME_BACK_BONUS_SEC;
        p.data.welcomed = k.clock.dayKey();
      }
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
    const plan = this.planNow();
    const { length, mood } = plan;
    const tally = marksTally(p.data.marks);
    return {
      date: k.clock.dayKey(), tide, week: p.weekDays(), tideWords: tideWords(tide), conditions: this.conditions(),
      log: { chapter: v.chapter, chapterName: CHAPTERS[v.chapter - 1].name, found: v.found, total: v.total, next: v.next, nextLine: v.nextLine },
      lengths: LENGTHS.map((id) => ({ id, minutes: LENGTH_MIN[id] })), moods: MOODS,
      suggested: { length, mood }, plan, running: this.runningNow(), offered: this.offeredNow(), offer: offerFor(this.ratings(), mood),
      coming: coming(k.clock.now(), p.data.monthly), welcomeBack: this.welcomeBack, first: this.first, monthlyDue: this.monthlyDue(),
      sealegs: p.seaLegs(), marks: { low: tally.low, high: tally.high, spring: tally.spring },
    };
  }

  /** The ending's four beats, from a finished session. Draining: what was found and earned since
   *  the last ending is reported once. */
  ending(s: SessionSummary, moment: EndingBeats['moment'], wasWelcomeBack = this.welcomeBack): { beats: EndingBeats; next: string; sealegs: SeaLegsView & { choice: CosmeticChoice | null }; welcomeBack: boolean; conditions: DayConditions; lines: string[] } {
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
      welcomeBack: wasWelcomeBack, conditions: this.conditions(), lines,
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
