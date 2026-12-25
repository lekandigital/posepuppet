// The six chapters, end to end, on one saved profile over seven weeks (P02): a chapter is found
// waiting the week after a kept week; what was done early is entered when its chapter opens; the
// bodies open with their chapters (the scull, the first seaplane, the racers); the flying animals
// are open from the first minute and only what there is to DO in them waits for chapter three; and
// Open bay opens every body without ever moving the log on.
//   npx tsx test/arcade/current/chapters.ts
import { ok, done } from '../_t';
import { CHAPTERS, FREE_BODY_PAGES_CHAPTER, LAST_CHAPTER, allEntries } from '../../../src/arcade/progress/log';
import { chapterOpen } from '../../../src/arcade/core/gate';
import { PROGRESS_KEYS, Progress } from '../../../src/arcade/core/Progress';
import { day, end, mem, open, swim, types, type Page, type Store } from './_page';

const MON = (n: number): Date => day(2027, 2, 1 + 7 * n);   // 2027-02-01 is a Monday
/** the bodies of the test page (as _page.ts registers them): the scull in chapter 2, the first seaplane in 4, the racers in 5 and 6, the butterfly in none */
const craftOpen = (p: Page, id: string): boolean => p.book.available(p.k.registry.craft.get(id)!.chapter);
const eventOpen = (p: Page, id: string): boolean => { const e = p.k.registry.events.get(id)!; return p.book.available(p.book.eventChapter(e as never)); };
const shown = (p: Page, id: string): boolean => p.book.view().chapters.some((c) => c.entries.some((e) => e.id === id && !!e.found));
/** load the page with 01's verb present (its skills are entries of the log only when it is in the build) */
const load = (s: Store | null, d: Date, flags = ''): Page => open(s, d, flags, (k) => { k.registry.state.add('verb', () => ({})); });

// ------------------------------------------------------------------ week one: what is open, and what is done early
const s = mem();
let p = load(s, MON(0));
{
  ok('week one: the first chapter; the scull, the seaplanes and their events are for later pages', p.book.chapter() === 1 && !craftOpen(p, 'scull') && !craftOpen(p, 'm33') && !craftOpen(p, 'mc72') && !eventOpen(p, 'crossing'));
  ok('the butterfly (a body of no chapter) is open from the first minute; what there is to do in it waits for the third chapter', craftOpen(p, 'monarch') && chapterOpen(0, 1, false) && !eventOpen(p, 'warm-air') && p.book.eventChapter({ body: 'monarch' }) === FREE_BODY_PAGES_CHAPTER);
  ok('a swimmer\'s events are the first chapter\'s', eventOpen(p, 'pod-run') && eventOpen(p, 'narrows'));
  // things of later chapters done in week one (a butterfly flown; a place of chapter three found; three clean leaps in a row: chapter two's skill)
  p.k.bus.emit('craft:board', { craft: 'monarch' } as never);
  p.k.bus.emit('place:first', { place: 'stack', name: 'The sea stack' } as never);
  p.k.bus.emit('entry', { kind: 'clean', chain: 3 } as never);
  p.k.bus.emit('place:first', { place: 'wreck', name: 'The wreck' } as never);
  const e = p.arcade.progress.data.log.entries;
  ok('each is kept at once with its day', e['body:monarch'] === '2027-02-01' && e['place:stack'] === '2027-02-01' && e['skill:chain'] === '2027-02-01' && e['skill:clean-entry'] === '2027-02-01' && e['place:wreck'] === '2027-02-01');
  ok('only what belongs to the open chapter is announced and shown now (the wreck, the clean entry); the rest is kept unseen', shown(p, 'place:wreck') && shown(p, 'skill:clean-entry') && !shown(p, 'body:monarch') && !shown(p, 'place:stack') && !shown(p, 'skill:chain') && p.events.filter((x) => x.type === 'log:entry').map((x) => x.data.entry).sort().join() === 'place:wreck,skill:clean-entry', p.events.filter((x) => x.type === 'log:entry').map((x) => x.data.entry));
  swim(p, 320); end(p, 'dip', 4, 2);
  ok('the week is kept; the log is still on its first page for the rest of this week, and nothing was announced that is not the first chapter\'s', p.arcade.progress.tide().week.kept && p.book.chapter() === 1 && types(p, 'chapter:open') === 0 && Object.keys(p.arcade.progress.data.log.opened).join() === '1', p.book.view().nextLine);
}

// ------------------------------------------------------------------ weeks two to seven: a chapter a week
{
  const opened: Record<number, string[]> = {};
  const rows: string[] = [];
  for (let w = 1; w <= 6; w++) {
    p = load(s, MON(w));
    const ch = p.book.chapter();
    if (!opened[ch]) opened[ch] = p.events.filter((x) => x.type === 'log:entry').map((x) => String(x.data.entry));
    rows.push(`week ${w + 1}: chapter ${ch} "${CHAPTERS[ch - 1].name}"; scull ${craftOpen(p, 'scull')}, M.33 ${craftOpen(p, 'm33')}, S.6B ${craftOpen(p, 's6b')}, M.C.72 ${craftOpen(p, 'mc72')}; found waiting: ${p.events.filter((x) => x.type === 'log:entry').map((x) => String(x.data.entry)).join(', ') || 'nothing'}`);
    if (ch !== Math.min(LAST_CHAPTER, w + 1)) rows.push(`  WRONG: expected chapter ${Math.min(LAST_CHAPTER, w + 1)}`);
    if (w <= 5 && (types(p, 'chapter:open') !== 1 || !p.toasts.some((t) => t.includes(CHAPTERS[ch - 1].name)))) rows.push(`  WRONG: chapter ${ch} was not announced once (${types(p, 'chapter:open')})`);
    if (w === 6 && types(p, 'chapter:open') !== 0) rows.push('  WRONG: a seventh week announced a chapter');
    // (one thing of this chapter and one of a later one, each week)
    if (ch === 2) { p.k.bus.emit('craft:board', { craft: 'scull' } as never); p.k.bus.emit('craft:board', { craft: 'm33' } as never); }
    if (ch === 4) p.k.bus.emit('craft:board', { craft: 'mc72' } as never);
    swim(p, 330); end(p, 'swim', 4, 3);
  }
  ok('a chapter is found waiting each week for six weeks, announced once, and the seventh week announces nothing (there are six)', rows.every((r) => !/WRONG/.test(r)), rows);
  ok('week two found waiting what was done in week one of chapter two (three clean leaps in a row)', opened[2].includes('skill:chain'), opened[2]);
  ok('week three: the butterfly flown in week one and the sea stack found then are entered with the third chapter', opened[3].includes('body:monarch') && opened[3].includes('place:stack'), opened[3]);
  ok('week four: the first seaplane (boarded in week two, in open water it should not have been: see below) is entered with the fourth chapter', opened[4].includes('body:m33'), opened[4]);
  ok('week six: the racing seaplane tried in week four is entered with the sixth', opened[6].includes('body:mc72'), opened[6]);
  p = load(s, MON(6));
  ok('in the seventh week every body is open: the scull from the second chapter, the first seaplane from the fourth, the racers from the fifth and sixth', craftOpen(p, 'scull') && craftOpen(p, 'm33') && craftOpen(p, 's6b') && craftOpen(p, 'mc72') && eventOpen(p, 'crossing') && eventOpen(p, 'warm-air'));
  const v = p.book.view();
  ok('the log shows all six chapters open, each with the day it opened, a Monday a week apart', v.chapter === 6 && v.chapters.every((c) => c.open && !!c.opened) && v.chapters.map((c) => c.opened).join() === '2027-02-01,2027-02-08,2027-02-15,2027-02-22,2027-03-01,2027-03-08', v.chapters.map((c) => c.opened));
  ok('everything done early carries the day it was DONE, not the day its chapter opened', p.arcade.progress.data.log.entries['body:monarch'] === '2027-02-01' && p.arcade.progress.data.log.entries['body:m33'] === '2027-02-08' && p.arcade.progress.data.log.entries['body:mc72'] === '2027-02-22');
  ok('the tide is seven weeks running and its best is seven', p.arcade.progress.tide().weeks === 6 + (p.arcade.progress.tide().week.kept ? 1 : 0) && p.arcade.progress.tide().best >= 6, p.arcade.progress.tide());
}

// ------------------------------------------------------------------ the whole document survives being carried to another browser
{
  const text = p.arcade.progress.exportText();
  const s2 = mem();
  const q0 = new Progress(s2, () => MON(6));
  const got = q0.importText(text);
  const q = load(s2, MON(6));
  ok('exported and imported into an empty browser: the same chapter, the same entries, the same weeks, the same bodies open', got.ok && q.book.chapter() === 6 && JSON.stringify(q.arcade.progress.data.log) === JSON.stringify(p.arcade.progress.data.log) && JSON.stringify(q.arcade.progress.data.weeks) === JSON.stringify(p.arcade.progress.data.weeks) && craftOpen(q, 'mc72'));
}

// ------------------------------------------------------------------ Open bay never moves the log on
{
  const t = mem();
  let q = load(t, MON(0));
  q.arcade.progress.data.settings.openBay = true; q.arcade.progress.save();
  q = load(t, MON(0));
  ok('Open bay, on a first-week profile: every body and every event is open at once', q.book.openBay() && craftOpen(q, 'scull') && craftOpen(q, 'm33') && craftOpen(q, 'mc72') && eventOpen(q, 'crossing') && eventOpen(q, 'warm-air'));
  ok('the log is still on its first page: no chapter opened, none announced', q.book.chapter() === 1 && q.book.view().chapter === 1 && Object.keys(q.arcade.progress.data.log.opened).join() === '1' && types(q, 'chapter:open') === 0 && q.book.today().log.chapter === 1);
  // everything is tried in open bay
  for (const c of ['scull', 'm33', 's6b', 'mc72', 'monarch']) q.k.bus.emit('craft:board', { craft: c } as never);
  q.k.bus.emit('event:end', { event: 'crossing', number: 4.2, unit: 'm a stroke', mark: 2 } as never);
  q.k.bus.emit('place:first', { place: 'stack', name: 'The sea stack' } as never);
  swim(q, 400); end(q, 'voyage', 5, 3);
  const v = q.book.view();
  ok('after trying every body and finishing a later chapter\'s event in Open bay, the log has not moved: still chapter one, nothing of a later chapter shown, none announced', q.book.chapter() === 1 && v.chapter === 1 && v.chapters.filter((c) => c.open).length === 1 && !shown(q, 'body:m33') && !shown(q, 'event:crossing') && !shown(q, 'place:stack') && types(q, 'chapter:open') === 0 && q.events.filter((x) => x.type === 'log:entry').every((x) => allEntries(q.book.sources()).find((e) => e.id === x.data.entry)!.chapter === 1), { chapter: v.chapter, said: q.events.filter((x) => x.type === 'log:entry').map((x) => x.data.entry) });
  ok('it is all kept, with its day, for when its chapter does open', ['body:scull', 'body:m33', 'body:mc72', 'body:monarch', 'event:crossing', 'place:stack'].every((id) => q.arcade.progress.data.log.entries[id] === '2027-02-01'));
  // the next week (one kept week): chapter two, and only chapter two
  q = load(t, MON(1));
  ok('the week after, with the week kept: the second chapter and no further, whatever was tried', q.book.chapter() === 2 && Object.keys(q.arcade.progress.data.log.opened).sort().join() === '1,2' && shown(q, 'body:scull') && shown(q, 'event:crossing') && !shown(q, 'body:m33'));
  // Open bay switched off: bodies follow the log again
  q.arcade.progress.data.settings.openBay = false; q.arcade.progress.save();
  q = load(t, MON(1));
  ok('Open bay switched off again: the bodies follow the log (the scull open, the seaplanes for later pages); nothing in the log changed', !q.book.openBay() && craftOpen(q, 'scull') && !craftOpen(q, 'm33') && q.book.chapter() === 2 && !!q.arcade.progress.data.log.entries['body:m33']);
  // ?open on the URL, and a run that saves nothing
  const u = load(mem(), MON(0), 'open');
  ok('?open is the same: all open, chapter one', u.book.openBay() && craftOpen(u, 'mc72') && u.book.chapter() === 1);
  const n = load(null, MON(0), 'noSave');
  ok('a run that saves nothing has the whole fleet (other owners\' tests board anything) and is on chapter one; with ?journey it follows the chapters', n.book.openBay() && craftOpen(n, 'mc72') && n.book.chapter() === 1 && !load(null, MON(0), 'noSave&journey').book.openBay());
  ok('?chapter=4 is for looking only: it pretends a chapter and writes nothing', (() => { const st = mem(); const c = load(st, MON(0), 'chapter=4'); return c.book.chapter() === 4 && craftOpen(c, 'm33') && !craftOpen(c, 'mc72') && st.getItem(PROGRESS_KEYS.v2) === null; })());
}
done();
