// The log (src/arcade/progress/log.ts): chapters that open as weeks are kept, entries drawn from
// what the game has registered, unfound entries as shapes, and things done early remembered until
// their chapter opens.   npx tsx test/arcade/current/log.ts
import { ok, done } from '../_t';
import {
  CHAPTERS, LAST_CHAPTER, AUTHORED, chapterFor, allEntries, logView, enter, openChapters, entryOpen,
  type LogData, type LogSources,
} from '../../../src/arcade/progress/log';
import { deepEqual, clone } from './fixtures/_h';

// what the game has at game-keel-v1 (places with no chapter are chapter one), plus two things later prompts add
const SRC: LogSources = {
  places: [
    { id: 'pier', name: 'The pier', text: 'Where the boats tie up.' },
    { id: 'wreck', name: 'The wreck', text: 'A fishing boat on her side.' },
    { id: 'temple', name: 'The drowned temple', chapter: 0 },
    { id: 'stack', name: 'The sea stack', chapter: 3 },
    { id: 'bowl', name: 'The deep bowl', chapter: 5 },
  ],
  craft: [{ id: 'scull', name: 'Single scull', chapter: 2 }, { id: 'rowboat', name: 'Rowboat', chapter: 2 }, { id: 'm33', name: 'Macchi M.33', chapter: 4 }, { id: 'starship', name: 'Something from later', chapter: 9 }],
  events: [{ id: 'pod-run', name: 'Pod run' }, { id: 'crossing', name: 'The crossing', chapter: 2 }, { id: 'lighthouse-run', name: 'The lighthouse run', chapter: 6 }],
  passages: [{ id: 'wreck-temple', name: 'The colonnade run' }, { id: 'pier-lighthouse', name: 'Round the point', chapter: 4 }],
  features: [],
};
const WITH_VERB: LogSources = { ...SRC, features: ['verb'] };
const fresh = (): LogData => ({ entries: {}, opened: {} });
const ids = (es: { id: string }[]): string => es.map((e) => e.id).join(' ');

// ---- chapters
ok('six chapters, numbered in order, each with a name and what it brings', CHAPTERS.length === 6 && LAST_CHAPTER === 6 && CHAPTERS.every((c, i) => c.n === i + 1 && c.name.length > 3 && c.brings.length > 3) && CHAPTERS[0].name === 'First water' && CHAPTERS[1].name === 'The float');
ok('a chapter for each kept week before this one: 0 weeks is chapter one', chapterFor(0) === 1 && chapterFor(1) === 2 && chapterFor(2) === 3 && chapterFor(5) === 6);
ok('never past the last chapter, never below the first', chapterFor(6) === 6 && chapterFor(400) === 6 && chapterFor(-3) === 1 && chapterFor(2.9) === 3);

// ---- entries: drawn from what is registered
{
  const all = allEntries(SRC);
  const by = (n: number): string => ids(all.filter((e) => e.chapter === n));
  ok('every registered place, craft, event and passage is an entry, under its kind', ['place:pier', 'place:wreck', 'place:temple', 'place:stack', 'place:bowl', 'body:scull', 'body:rowboat', 'body:m33', 'event:pod-run', 'event:crossing', 'event:lighthouse-run', 'passage:wreck-temple', 'passage:pier-lighthouse'].every((id) => all.some((e) => e.id === id && e.kind === (id.startsWith('body') ? 'body' : id.split(':')[0]))), ids(all));
  ok('each sits in the chapter it was registered with; no chapter (or 0) is chapter one', by(1).includes('place:pier') && by(1).includes('place:temple') && by(1).includes('event:pod-run') && by(1).includes('passage:wreck-temple') && by(2).includes('body:scull') && by(2).includes('event:crossing') && by(3).includes('place:stack') && by(4).includes('body:m33') && by(4).includes('passage:pier-lighthouse') && by(5).includes('place:bowl') && by(6).includes('event:lighthouse-run'), { 1: by(1), 2: by(2) });
  ok('something registered for a chapter beyond the last is kept in the last, not dropped', by(6).includes('body:starship'));
  ok('names and one-line texts come from the registration', all.find((e) => e.id === 'place:wreck')!.name === 'The wreck' && all.find((e) => e.id === 'place:wreck')!.text === 'A fishing boat on her side.' && all.find((e) => e.id === 'body:scull')!.name === 'Single scull');
  ok('entries read in chapter order', all.every((e, i) => i === 0 || e.chapter >= all[i - 1].chapter));
  ok('with no "verb" in the build, the entries that need it are left out', !all.some((e) => e.feature) && !all.some((e) => ['skill:swell', 'skill:clean-entry', 'skill:chain', 'skill:porpoise', 'skill:spin', 'skill:long-chain'].includes(e.id)) && all.some((e) => e.id === 'skill:breach') && all.some((e) => e.id === 'creature:luma'), ids(all.filter((e) => e.kind === 'skill')));
  const v = allEntries(WITH_VERB);
  ok('with it, they are in', AUTHORED.every((a) => v.some((e) => e.id === a.id)) && v.length === all.length + AUTHORED.filter((a) => a.feature === 'verb').length && AUTHORED.filter((a) => a.feature === 'verb').length === 6, v.length - all.length);
  ok('what is written here and not registered: Luma, a first leap, a buoy of your own, the days', ['creature:luma', 'skill:breach', 'rival:first', 'day:whale', 'day:moonlit', 'day:long-swell'].every((id) => AUTHORED.some((a) => a.id === id && !a.feature)));
  ok('entry ids are unique', new Set(v.map((e) => e.id)).size === v.length);
  ok('an empty game still has a log', allEntries({ places: [], craft: [], events: [], passages: [], features: [] }).length === AUTHORED.filter((a) => !a.feature).length);
  const per = [1, 2, 3, 4, 5, 6].map((n) => v.filter((e) => e.chapter === n).length);
  ok('every chapter has something in it, with the verb in the build', per.every((n) => n >= 2), per);
}

// ---- the view: found, unfound as shapes, the next thing
{
  const data = fresh();
  const v0 = logView(data, 1, SRC);
  ok('a new log: chapter one open, the rest closed, nothing found', v0.chapter === 1 && v0.chapters.length === 6 && v0.chapters[0].open && v0.chapters.slice(1).every((c) => !c.open) && v0.found === 0 && v0.total === v0.chapters[0].total && v0.total >= 6, { found: v0.found, total: v0.total });
  ok('an unfound entry shows a shape and no name or text', v0.chapters.every((c) => c.entries.every((e) => e.found === null && e.name === null && e.text === null && e.shape.length > 3)));
  ok('the shape says what kind of thing it is, never which', v0.chapters[0].entries.find((e) => e.id === 'place:wreck')!.shape === 'A place' && v0.chapters[0].entries.find((e) => e.id === 'creature:luma')!.shape === 'A creature' && v0.chapters[1].entries.find((e) => e.id === 'body:scull')!.shape === 'A body to try' && !JSON.stringify(v0).includes('The wreck') && !JSON.stringify(v0).includes('Single scull'));
  ok('the next thing is the first unfound entry of an open chapter, as a shape', !!v0.next && v0.next.id === v0.chapters[0].entries[0].id && v0.next.chapter === 1 && v0.next.shape === v0.chapters[0].entries[0].shape && v0.nextLine.includes(v0.next.shape) && v0.nextLine.includes('First water'), v0.next);
  ok('entering something is true the first time, false after, and keeps the first date', enter(data, 'place:wreck', '2026-12-01') && !enter(data, 'place:wreck', '2026-12-05') && data.entries['place:wreck'] === '2026-12-01');
  const v1 = logView(data, 1, SRC);
  const wreck = v1.chapters[0].entries.find((e) => e.id === 'place:wreck')!;
  ok('once found it has its name, its line and its date', wreck.name === 'The wreck' && wreck.text === 'A fishing boat on her side.' && wreck.found === '2026-12-01' && v1.found === 1 && v1.chapters[0].found === 1);
  enter(data, v0.next!.id, '2026-12-01');
  const v2 = logView(data, 1, SRC);
  ok('finding the next thing moves "next" on to the following unfound entry', !!v2.next && v2.next.id !== v0.next!.id && v2.next.id === v2.chapters[0].entries.find((e) => !e.found)!.id);
}

// ---- done early (open bay): remembered, and entered when its chapter opens
{
  const data = fresh();
  openChapters(data, 1, '2026-12-01', SRC);
  ok('rowing in week one (open bay) is remembered at once, with its date', enter(data, 'body:scull', '2026-12-02') && data.entries['body:scull'] === '2026-12-02');
  ok('… but its chapter is not open, so it is not announced yet', !entryOpen('body:scull', 1, SRC) && entryOpen('place:wreck', 1, SRC) && entryOpen('body:scull', 2, SRC) && !entryOpen('no:such-entry', 6, SRC));
  const v1 = logView(data, 1, SRC);
  const early = v1.chapters[1].entries.find((e) => e.id === 'body:scull')!;
  ok('… and the log shows it unfound, as a shape, while chapter two is closed', early.found === null && early.name === null && v1.chapters[1].found === 0 && v1.found === 0 && !v1.chapters[1].open);
  ok('the count of found and total covers open chapters only', v1.total === v1.chapters[0].total);
  const opened = openChapters(data, 2, '2026-12-08', SRC);
  ok('opening chapter two returns it once, with what was already done before it opened', opened.length === 1 && opened[0].n === 2 && opened[0].name === 'The float' && ids(opened[0].already) === 'body:scull' && data.opened['2'] === '2026-12-08', opened);
  ok('asking again opens nothing', openChapters(data, 2, '2026-12-09', SRC).length === 0 && data.opened['2'] === '2026-12-08' && data.opened['1'] === '2026-12-01');
  const v2 = logView(data, 2, SRC);
  const now = v2.chapters[1].entries.find((e) => e.id === 'body:scull')!;
  ok('with the chapter open, the early entry is in the log under the day it was really done', now.found === '2026-12-02' && now.name === 'Single scull' && v2.chapters[1].found === 1 && v2.chapters[1].open && v2.chapters[1].opened === '2026-12-08');
  const jump = openChapters(data, 5, '2027-01-12', SRC);
  ok('several chapters can open at once (a player back after weeks with the tide kept): each is returned, in order', jump.map((c) => c.n).join() === '3,4,5' && jump.every((c) => c.already.length === 0) && data.opened['5'] === '2027-01-12');
  const before = clone(data);
  logView(data, 5, SRC); allEntries(SRC); entryOpen('body:scull', 5, SRC);
  ok('looking at the log changes nothing in it', deepEqual(data, before));
}
{
  const data = fresh();
  const first = openChapters(data, 1, '2026-12-01', SRC);
  ok('the first chapter opens on the first outing', first.length === 1 && first[0].n === 1 && first[0].already.length === 0 && data.opened['1'] === '2026-12-01');
}

// ---- the line about what lies ahead
{
  const data = fresh();
  const all = allEntries(SRC);
  for (const e of all.filter((x) => x.chapter === 1)) enter(data, e.id, '2026-12-03');
  const full = logView(data, 1, SRC, false);
  ok('chapter one all found: nothing is "next", and the line says what keeping the tide opens', full.next === null && full.chapters[0].found === full.chapters[0].total && full.nextLine.includes('The float') && full.nextLine.includes('Keep this week\'s tide') && full.nextLine.includes('scull'), full.nextLine);
  const kept = logView(data, 1, SRC, true);
  ok('with this week\'s tide already kept, it simply says the chapter opens next week', kept.nextLine.includes('The float') && kept.nextLine.includes('opens next week') && !kept.nextLine.includes('Keep'), kept.nextLine);
  for (const e of all) enter(data, e.id, '2027-03-01');
  const end = logView(data, 6, SRC, true);
  ok('with every chapter open and everything found, the line still looks forward', end.next === null && end.found === end.total && end.total === all.length && end.nextLine.length > 12 && end.chapters.every((c) => c.open && c.found === c.total), end.nextLine);
  // one thing left in the open chapters, and the week already kept: the line names both
  const almost = fresh();
  const ch1 = all.filter((x) => x.chapter === 1);
  for (const e of ch1.slice(1)) enter(almost, e.id, '2026-12-03');
  const one = logView(almost, 1, SRC, true), oneNotKept = logView(almost, 1, SRC, false);
  ok('one thing left and the week kept: the line gives the shape still to find and says the next chapter opens next week', !!one.next && one.next.id === ch1[0].id && one.nextLine.includes(one.next.shape) && one.nextLine.includes('"The float" opens next week') && oneNotKept.nextLine.includes(one.next.shape) && !oneNotKept.nextLine.includes('opens next week'), [one.nextLine, oneNotKept.nextLine]);
  const lines = [logView(fresh(), 1, SRC).nextLine, full.nextLine, kept.nextLine, end.nextLine, logView(data, 3, SRC).nextLine, one.nextLine];
  ok('no line of the log is a demand or a warning', lines.every((l) => !/(^|[^a-z])(must|hurry|miss|lose|lost|expire|last chance|streak|only \d)/i.test(l)), lines);
}

done();
