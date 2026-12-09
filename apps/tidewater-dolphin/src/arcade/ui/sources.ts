// Where the interface gets what it shows and what its controls change (07 Glass).
//
// The interface owns no rule of the game. Everything it shows comes from another owner's data, and
// every control it offers changes a setting another owner reads. Those owners are on other
// branches until First Light merges them, so nothing here may import their code: this file finds
// each of them AT RUN TIME, by the names they recorded in COORDINATION/DECISIONS.md, and answers
// "not in this build" when one is absent. The interface then simply leaves that part out. With
// everything merged, nothing here changes.
//
//   02 The Current   the book (Today, the log), arcade.director, progress.data.settings, arcade.progressFile
//   01 The Verb      arcade.verb (framing, the sea trial); the swim simulation's own assist
//   04 Seaplanes     progress.data.sections.fly.assist
//   05 Bird          progress.data.sections.bird (realism, armSteer, view)
//   18 Flight        window.__FLIGHT (settings, set, sheet)
//   06 Sound         progress.data.sections.sound; kernel.sound
//
// One trap, found reading core/Progress.ts: `progress.section(name, defaults)` makes a NEW object
// each time it is called and puts it in the document, so calling it for another owner's section
// would cut that owner off from its own data. Other owners' sections are therefore read and
// written in place (`progress.data.sections[name]`), never through `section()`.

import type { Arcade } from '../index';
import type { Kernel } from '../kernel';
import type { CraftLike, GuideDataLike, LogViewLike, TodayDataLike } from './logic/models';

declare module '../kernel/events' {
  interface ArcadeEvents {
    /** a setting was changed in the interface (the gear sheet, the Today screen). `area` is whose it is:
     *  'sound' | 'bird' | 'flight' | 'fly' | 'current' | 'verb' | 'ui' */
    'settings:change': { area: string; key: string; value: unknown };
    /** the interface's own theme changed */
    'ui:theme': { theme: 'light' | 'dark' };
  }
}

type Rec = Record<string, unknown>;
const isObj = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);

// 02's book, when its file is in the build (nothing matches at the Keel tag, and the glob is empty)
const BOOK_FILES = import.meta.glob('../core/book.ts', { eager: true }) as Record<string, { getBook?: () => unknown }>;

interface BookLike { today?: () => TodayDataLike; view?: () => LogViewLike; openBay?: () => boolean; conditions?: () => { hour?: number; words?: string } }
interface DirectorLike { begin?: () => boolean; again?: () => void; plan?: { length?: string; mood?: string } | null; outing?: { phase?: string; aside?: boolean } | null }
interface VerbLike { framing?: () => string; trialActive?: () => boolean; trialDue?: () => boolean; recalibrate?: () => void; calibration?: () => { source?: string } }
interface FlightLike { settings?: Rec; set?: (patch: Rec) => void; sheet?: () => void }
interface FleetLike { active: { id: string; name: string; kind: string } | null; crafts: { id: string; name: string; kind: string }[]; board(id: string): boolean; leave(force?: boolean): boolean }

export class Sources {
  constructor(readonly k: Kernel, readonly arcade: Arcade) {}

  private get any(): Rec { return this.arcade as unknown as Rec; }
  private get app(): Rec { return this.arcade.app as unknown as Rec; }

  // ------------------------------------------------------------------ 02: the book, the director, settings

  book(): BookLike | null {
    for (const m of Object.values(BOOK_FILES)) { const b = m.getBook ? m.getBook() : null; if (b) return b as BookLike; }
    return null;
  }

  today(): TodayDataLike | null {
    const b = this.book();
    try { return b && b.today ? b.today() : null; } catch { return null; }
  }

  logView(): LogViewLike | null {
    const b = this.book();
    try { return b && b.view ? b.view() : null; } catch { return null; }
  }

  director(): DirectorLike | null {
    const d = this.any.director;
    return isObj(d) ? (d as DirectorLike) : null;
  }

  /** the outing has been set aside because the player is in a body that asks nothing */
  aside(): boolean {
    const d = this.director();
    return !!(d && d.outing && d.outing.aside);
  }

  /** the player's own settings in the progress document (02's `settings`; made here if the document has none yet) */
  settings(): Rec {
    const data = this.arcade.progress.data as unknown as Rec;
    if (!isObj(data.settings)) data.settings = {};
    return data.settings as Rec;
  }

  openBay(): boolean {
    const b = this.book();
    if (b && b.openBay) return b.openBay();
    // without 02 nothing is gated: every craft at the float can be boarded
    return true;
  }

  /** another owner's section of the progress document, in place (see the trap in the header) */
  section(name: string): Rec | null {
    const s = (this.arcade.progress.data as unknown as { sections?: Record<string, unknown> }).sections;
    return s && isObj(s[name]) ? (s[name] as Rec) : null;
  }

  /** a section the interface may create when its owner is not in the build yet (sound) */
  sectionOrMake(name: string, defaults: Rec): Rec {
    const data = this.arcade.progress.data as unknown as { sections?: Record<string, Rec> };
    const all = data.sections ?? (data.sections = {});
    if (!isObj(all[name])) all[name] = { ...defaults };
    else for (const [key, v] of Object.entries(defaults)) if (!(key in all[name])) all[name][key] = v;
    return all[name];
  }

  save(): void { this.arcade.progress.save(); }

  /** say what changed, for whoever owns it */
  changed(area: string, key: string, value: unknown): void {
    this.save();
    this.k.bus.emit('settings:change', { area, key, value });
  }

  progressFile(): { text(): string; name(): string; load(text: string): { ok: boolean; why?: string } } | null {
    const f = this.any.progressFile;
    return isObj(f) && typeof f.text === 'function' ? (f as never) : null;
  }

  // ------------------------------------------------------------------ Keel: the week, the guide, the fleet

  week(): { activeSec: number; days: string[] } {
    const w = this.arcade.progress.thisWeek();
    return { activeSec: w.activeSec, days: w.days };
  }

  tideWeeks(): number { return this.arcade.progress.tideWeeks(); }

  /** pages other owners add to the field guide (arcade.guide) */
  guidePages(): { title: string; rows: [string, string][] }[] {
    const out: { title: string; rows: [string, string][] }[] = [];
    for (const fn of this.arcade.guide.values()) { try { const p = fn(); if (p && p.rows.length) out.push(p); } catch { /* an owner's page failed: leave it out */ } }
    return out;
  }

  /** the places as Keel's guide lists them */
  guide(): GuideDataLike {
    const places = this.k.registry.places.list.filter((p) => !p.follow);
    const got = this.arcade.progress.data.places as Record<string, { first: string; visits: number } | undefined>;
    const rows = places.map((p) => ({ name: p.name, text: p.text, found: got[p.id] ? { first: got[p.id]!.first, visits: got[p.id]!.visits } : null }));
    return { places: rows, found: rows.filter((r) => r.found).length, total: rows.length, sections: [] };
  }

  fleet(): FleetLike { return this.arcade.fleet as unknown as FleetLike; }

  craftDefs(): CraftLike[] {
    return this.k.registry.craft.list().map((c) => ({ id: c.id, kind: c.kind, name: c.name, chapter: c.chapter, order: c.order }));
  }

  /** is this craft open to the player now (02's gate when it is in the build; otherwise everything is) */
  craftOpen(c: CraftLike): boolean {
    const reg = this.k.registry.craft as unknown as { isOpen?: (id: string) => boolean };
    if (typeof reg.isOpen === 'function') { try { return reg.isOpen(c.id); } catch { return true; } }
    return true;
  }

  playerMode(): string { return this.arcade.app.playerMode; }

  // ------------------------------------------------------------------ 01: the verb

  verb(): VerbLike | null {
    const v = this.any.verb;
    return isObj(v) ? (v as VerbLike) : null;
  }

  /** the dolphin's assist: the swim simulation's own (full | standard | expert) */
  assist(): string | null {
    const d = this.app.dolphin as { sim?: { assist?: string } } | null | undefined;
    return d && d.sim && typeof d.sim.assist === 'string' ? d.sim.assist : null;
  }

  setAssist(v: string): void {
    const d = this.app.dolphin as { sim?: { assist?: string } } | null | undefined;
    if (d && d.sim) d.sim.assist = v;
    this.settings().assist = v;
    this.changed('verb', 'assist', v);
  }

  // ------------------------------------------------------------------ 18: the flight layer

  flight(): FlightLike | null {
    const f = (window as unknown as { __FLIGHT?: unknown }).__FLIGHT;
    return isObj(f) && isObj(f.settings) ? (f as FlightLike) : null;
  }

  /** change one of 18's settings the way its own sheet does (apply, then keep with the progress document) */
  setFlight(key: string, value: unknown): void {
    const f = this.flight();
    if (!f || !f.set || !f.settings) return;
    f.set({ [key]: value });
    const sec = this.section('flight');
    if (sec) sec.settings = f.settings;
    this.changed('flight', key, value);
  }

  // ------------------------------------------------------------------ the world: hour, sound

  /** the hour of the day the world is showing, 0..24, or null */
  hour(): number | null {
    const s = this.app.settings as { timeOfDay?: number } | undefined;
    return s && typeof s.timeOfDay === 'number' ? s.timeOfDay : null;
  }

  /** Tidewater's own soundscape, and 06's driver when it is attached */
  muted(): boolean {
    const a = this.app.audio as { muted?: boolean } | null | undefined;
    return !!(a && a.muted);
  }

  setMuted(m: boolean): void {
    const a = this.app.audio as { setMuted?: (m: boolean) => void } | null | undefined;
    if (a && a.setMuted) a.setMuted(m);
    this.k.sound.setMuted(m);
    this.k.bus.emit('settings:change', { area: 'sound', key: 'muted', value: m });
  }

  /** there is something to hear: Tidewater's soundscape exists, or 06 has attached */
  hasSound(): boolean { return !!this.app.audio || this.k.sound.attached; }

  /** the body signal's arms, for raise-to-confirm */
  arms(): { raised: number; confidence: number } | null {
    const s = this.arcade.body.latestSignal();
    return s ? { raised: s.axes.armsRaised, confidence: s.confidence } : null;
  }
}
