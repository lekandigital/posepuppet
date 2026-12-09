// The log — the journey and the field guide. Pure logic.
//
// A book of chapters. A chapter opens when the player has kept the tide for one more week (weeks
// of actual play, not a calendar): chapter n is open once n − 1 weeks BEFORE this one were kept, so
// a new chapter is found waiting next week. Each chapter holds entries of mixed kinds: a place to
// find, a creature to meet, a skill to show once, a passage to clear, a body to try, an event to
// finish, a day to be out on. Unfound entries are shown as shapes, so there is always something
// ahead.
//
// Most entries are not written here. They come from what is registered in the game: every place
// carries its chapter (kernel/places.ts), every craft (kernel/craft.ts) and every event card
// (needs.chapter). So when 08 adds a sea stack or 05 its flying animals, the log grows without this
// file changing. What is written here is what nothing else registers: creatures, skills, days.
//
// Open bay (a setting, or ?open) lets every body and place be used at once. The log still fills in
// its own order: something done early is remembered with its date, and is entered when its chapter
// opens. Nothing earned is ever lost.

export type EntryKind = 'place' | 'creature' | 'skill' | 'passage' | 'body' | 'event' | 'day' | 'rival';

export interface ChapterDef { n: number; name: string; /** what it brings, for the line "the next thing" */ brings: string }

export const CHAPTERS: ChapterDef[] = [
  { n: 1, name: 'First water', brings: 'the bay, the pod and Luma' },
  { n: 2, name: 'The float', brings: 'the scull and the rowboat at the float' },
  { n: 3, name: 'The stack', brings: 'things to do on the wing, with their marks and their pages here, and the sea stack' },
  { n: 4, name: 'The course', brings: 'the first seaplane, and the humpback\'s weekend' },
  { n: 5, name: 'Night tides', brings: 'the bay by moonlight' },
  { n: 6, name: 'The cup', brings: 'the racing seaplanes and the lighthouse run' },
];
export const LAST_CHAPTER = CHAPTERS.length;

/** A body registered with `chapter: 0` is open to every player from the first minute, whatever the
 *  log says (the flying animals: Lekan, 2026-12-08, "freely selectable"). What a chapter opens for
 *  such a body is not the body but what there is to DO in it: its events, their marks, and its pages
 *  of the log. That chapter is the third. Flying one before then is remembered with its date, like
 *  anything else done early, and is entered when the chapter opens. */
export const FREE_BODY_PAGES_CHAPTER = 3;

/** the chapter of the log a craft's own page is in */
export function bodyPageChapter(craftChapter: number | undefined): number {
  return craftChapter === 0 ? FREE_BODY_PAGES_CHAPTER : Math.min(LAST_CHAPTER, Math.max(1, craftChapter ?? 1));
}

/** the chapter an event opens in: what its card asks for, else its body's page */
export function eventChapterOf(needsChapter: number | undefined, bodyChapter: number | undefined): number {
  return needsChapter !== undefined ? Math.min(LAST_CHAPTER, Math.max(1, needsChapter)) : bodyPageChapter(bodyChapter);
}

/** the chapter reached with this many kept weeks before the current one */
export function chapterFor(keptBefore: number): number {
  return Math.min(LAST_CHAPTER, 1 + Math.max(0, Math.floor(keptBefore)));
}

export interface EntryDef {
  /** 'place:wreck', 'body:scull', 'skill:breach' … */
  id: string;
  chapter: number;
  kind: EntryKind;
  name: string;
  /** one line once found */
  text?: string;
  /** a part of the game this entry depends on ('verb': 01's surge and breach). Left out of the log until that part is in the build */
  feature?: string;
}

/** what nothing else registers */
export const AUTHORED: EntryDef[] = [
  { id: 'creature:luma', chapter: 1, kind: 'creature', name: 'Luma', text: 'She swims the current a little ahead of you, and waits.' },
  { id: 'skill:breach', chapter: 1, kind: 'skill', name: 'Leaving the water', text: 'A leap clear of the sea.' },
  { id: 'skill:swell', chapter: 1, kind: 'skill', name: 'The first swell', text: 'A rhythm held until the water gathers behind you.', feature: 'verb' },
  { id: 'skill:clean-entry', chapter: 1, kind: 'skill', name: 'A clean entry', text: 'Back into the sea without a sound.', feature: 'verb' },
  { id: 'rival:first', chapter: 2, kind: 'rival', name: 'A buoy that is yours', text: 'A run somebody else held, until you swam it.' },
  { id: 'skill:chain', chapter: 2, kind: 'skill', name: 'A run of three', text: 'Three leaps, each off a clean entry.', feature: 'verb' },
  { id: 'skill:porpoise', chapter: 3, kind: 'skill', name: 'Porpoising', text: 'Skipping along the surface, faster than swimming.', feature: 'verb' },
  { id: 'day:whale', chapter: 4, kind: 'day', name: 'The whale\'s weekend', text: 'Out on the water while the humpback was close inshore.' },
  { id: 'day:moonlit', chapter: 5, kind: 'day', name: 'A moonlit outing', text: 'The bay after dark, under a full moon.' },
  { id: 'skill:spin', chapter: 5, kind: 'skill', name: 'A spin', text: 'A full turn in the air.', feature: 'verb' },
  { id: 'day:long-swell', chapter: 6, kind: 'day', name: 'A long-swell day', text: 'Out when the long swell was running.' },
  { id: 'skill:long-chain', chapter: 6, kind: 'skill', name: 'A run of five', text: 'Five leaps without a flat one.', feature: 'verb' },
];

/** what the game has registered, as the log needs it */
export interface LogSources {
  places: { id: string; name: string; chapter?: number; text?: string }[];
  craft: { id: string; name: string; chapter?: number }[];
  events: { id: string; name: string; chapter?: number }[];
  passages: { id: string; name: string; chapter?: number }[];
  /** parts of the game that are in this build: 'verb' … */
  features: string[];
}

const SHAPES: Record<EntryKind, string> = {
  place: 'A place', creature: 'A creature', skill: 'Something to learn', passage: 'A stretch of water', body: 'A body to try', event: 'Something to do', day: 'A day to be out', rival: 'Someone to swim against',
};
const KIND_ORDER: EntryKind[] = ['creature', 'place', 'skill', 'passage', 'event', 'body', 'rival', 'day'];

/** every entry of the log for this build, in chapter and then reading order */
export function allEntries(src: LogSources): EntryDef[] {
  const ch = (c: number | undefined): number => Math.min(LAST_CHAPTER, Math.max(1, c ?? 1));
  const out: EntryDef[] = [
    ...src.places.map((p): EntryDef => ({ id: `place:${p.id}`, chapter: ch(p.chapter), kind: 'place', name: p.name, text: p.text })),
    // (a body open from the start has its page in chapter three: see FREE_BODY_PAGES_CHAPTER)
    ...src.craft.map((c): EntryDef => ({ id: `body:${c.id}`, chapter: bodyPageChapter(c.chapter), kind: 'body', name: c.name })),
    ...src.events.map((e): EntryDef => ({ id: `event:${e.id}`, chapter: ch(e.chapter), kind: 'event', name: e.name })),
    ...src.passages.map((p): EntryDef => ({ id: `passage:${p.id}`, chapter: ch(p.chapter), kind: 'passage', name: p.name })),
    ...AUTHORED.filter((e) => !e.feature || src.features.includes(e.feature)),
  ];
  return out.map((e, i) => ({ e, i })).sort((a, b) => a.e.chapter - b.e.chapter || KIND_ORDER.indexOf(a.e.kind) - KIND_ORDER.indexOf(b.e.kind) || a.i - b.i).map((x) => x.e);
}

export interface LogData {
  /** entry id → the day it was first done (kept from the moment it happens, whatever chapter is open) */
  entries: Record<string, string>;
  /** chapter number → the day it opened */
  opened: Record<string, string>;
}

export interface LogEntryView {
  id: string;
  kind: EntryKind;
  /** found: its name. Unfound: null (draw the shape) */
  name: string | null;
  /** what to show for an unfound entry: 'A place' */
  shape: string;
  text: string | null;
  found: string | null;
}

export interface LogChapterView { n: number; name: string; open: boolean; opened: string | null; brings: string; found: number; total: number; entries: LogEntryView[] }

export interface LogView {
  chapter: number;
  chapters: LogChapterView[];
  found: number;
  total: number;
  /** the next thing: the first unfound entry of an open chapter, as a shape */
  next: { id: string; shape: string; chapter: number } | null;
  /** one line about what lies ahead (never a demand) */
  nextLine: string;
}

export function logView(data: LogData, chapter: number, src: LogSources, weekKept = false): LogView {
  const entries = allEntries(src);
  const chapters: LogChapterView[] = CHAPTERS.map((c) => {
    const open = c.n <= chapter;
    const es = entries.filter((e) => e.chapter === c.n).map((e): LogEntryView => {
      // an entry shows as found only once its chapter is open (the log fills in its own order)
      const found = open ? data.entries[e.id] ?? null : null;
      return { id: e.id, kind: e.kind, name: found ? e.name : null, shape: SHAPES[e.kind], text: found ? e.text ?? null : null, found };
    });
    return { n: c.n, name: c.name, open, opened: data.opened[String(c.n)] ?? null, brings: c.brings, found: es.filter((e) => e.found).length, total: es.length, entries: es };
  });
  const openOnes = chapters.filter((c) => c.open);
  let next: LogView['next'] = null;
  for (const c of openOnes) { const e = c.entries.find((x) => !x.found); if (e) { next = { id: e.id, shape: e.shape, chapter: c.n }; break; } }
  const ahead = CHAPTERS.find((c) => c.n === chapter + 1);
  let nextLine: string;
  if (next) nextLine = `${next.shape} is still unfound in "${CHAPTERS[next.chapter - 1].name}".`;
  else if (ahead) nextLine = weekKept ? `"${ahead.name}" opens next week: ${ahead.brings}.` : `Keep this week's tide and "${ahead.name}" opens next week: ${ahead.brings}.`;
  else nextLine = 'The log is full for now. The bay still changes every day.';
  // with the chapter's entries all found, say what the next chapter brings
  if (next && ahead && openOnes.every((c) => c.total - c.found <= 1)) nextLine += weekKept ? ` "${ahead.name}" opens next week.` : '';
  return {
    chapter, chapters,
    found: openOnes.reduce((s, c) => s + c.found, 0), total: openOnes.reduce((s, c) => s + c.total, 0),
    next, nextLine,
  };
}

/** Enter something in the log (id as in allEntries). Returns true the first time. It is kept
 *  whatever chapter is open; `visible` says whether to announce it now. */
export function enter(data: LogData, id: string, date: string): boolean {
  if (data.entries[id]) return false;
  data.entries[id] = date;
  return true;
}

/** Open every chapter up to `chapter` that is not open yet. Returns the chapters that opened now,
 *  each with the entries that were already done before it opened (to be announced with it). */
export function openChapters(data: LogData, chapter: number, date: string, src: LogSources): { n: number; name: string; already: EntryDef[] }[] {
  const out: { n: number; name: string; already: EntryDef[] }[] = [];
  const entries = allEntries(src);
  for (const c of CHAPTERS) {
    if (c.n > chapter || data.opened[String(c.n)]) continue;
    data.opened[String(c.n)] = date;
    out.push({ n: c.n, name: c.name, already: entries.filter((e) => e.chapter === c.n && data.entries[e.id]) });
  }
  return out;
}

/** is this entry's chapter open (so that finding it can be announced now) */
export function entryOpen(id: string, chapter: number, src: LogSources): boolean {
  const e = allEntries(src).find((x) => x.id === id);
  return !!e && e.chapter <= chapter;
}
