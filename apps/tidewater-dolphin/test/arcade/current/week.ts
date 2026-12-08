// A simulated fortnight, mechanically: the real progress document, session, book, ending and
// composer, with a set clock and no browser. (The same scenario by body is the policy cur-week.)
//   npx tsx test/arcade/current/week.ts            the checks
//   npx tsx test/arcade/current/week.ts --dump     also prints the state after each day as JSON
//
// Each "page load" makes a new kernel, progress (from the same storage), session and book, as the
// game does; an outing is so many seconds of counted work, then the ending.
import { ok, done } from '../_t';
import { createKernel, type Kernel } from '../../../src/arcade/kernel';
import { Progress, type StorageLike } from '../../../src/arcade/core/Progress';
import { Session } from '../../../src/arcade/core/Session';
import { Book } from '../../../src/arcade/core/book';
import { showEnding, lastEnding } from '../../../src/arcade/core/ending';
import { compose, type EventChoice } from '../../../src/arcade/director/compose';
import type { Arcade } from '../../../src/arcade/index';

const mem = (): StorageLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const dump = process.argv.includes('--dump');
const EVENTS: EventChoice[] = [
  { id: 'pod-run', name: 'Pod run', body: 'dolphin', effort: 'steady', seconds: [40, 75], usesLegs: true, unit: 's' },
  { id: 'against-the-tide', name: 'Against the tide', body: 'dolphin', effort: 'hard', seconds: [40, 60], usesLegs: true, unit: 'm' },
  { id: 'narrows', name: 'The narrows', body: 'dolphin', effort: 'easy', seconds: [35, 70], usesLegs: false, unit: 'passes', peak: false },
];

interface Page { k: Kernel; arcade: Arcade; book: Book; events: { type: string; data: Record<string, unknown> }[]; toasts: string[] }

/** open the game on a date, as a page load does */
function open(store: StorageLike | null, date: Date, flags = ''): Page {
  const k = createKernel({ qs: new URLSearchParams(flags), now: () => date });
  // two craft and three events are registered, as other owners' modules would
  for (const [id, name, chapter] of [['scull', 'Single scull', 2], ['m33', 'Macchi M.33', 4]] as const) k.registry.craft.add({ id, kind: 'row', name, chapter, berth: { x: 0, z: 0, psi: 0 }, create: () => ({}) } as never);
  for (const e of EVENTS) k.registry.events.add({ ...e, begin() {}, update() {}, number: () => 0, end: () => 1 } as never);
  k.registry.places.add({ id: 'wreck', name: 'The wreck', text: '', x: 0, y: 0, z: 0, radius: 10 });
  k.registry.places.add({ id: 'stack', name: 'The sea stack', text: '', x: 0, y: 0, z: 0, radius: 10, chapter: 3 });
  const progress = new Progress(store, () => k.clock.now());
  const events: Page['events'] = [];
  k.bus.onAny((e) => events.push({ type: e.type, data: e.data as Record<string, unknown> }));
  const toasts: string[] = [];
  k.hud.toast.attach({ show: (t) => toasts.push(t.text) });
  const arcade = {
    kernel: k, progress, session: new Session(progress, k.clock.now()), guide: new Map(),
    fleet: { crafts: [], world: { berths: {} }, prompt: null },
    startSession() { this.session = new Session(progress, k.clock.now()); },
    log() {},
  } as unknown as Arcade;
  const book = new Book(k, arcade);
  book.start();
  return { k, arcade, book, events, toasts };
}

/** swim: so many seconds of counted work (a second at a time, as frames would) */
function swim(p: Page, activeSec: number): void {
  for (let i = 0; i < activeSec; i++) { p.arcade.session.update(1, { kind: 'swim', x: i * 4, y: -1, z: 0, speed: 4, working: true }); p.book.frame(); }
}

/** the outing's ending, with the two taps */
function end(p: Page, length: string, felt?: number, effort?: number): void {
  showEnding(p.k, p.arcade, p.book, { outing: { length, mood: 'steady', finished: true, declined: 0 }, moment: { image: null, what: 'The top of your highest leap', number: 2.1, unit: 'm', kind: 'leap' } });
  p.k.hud.card.act('done', { felt, effort });
  p.book.frame();
}

const types = (p: Page, t: string): number => p.events.filter((e) => e.type === t).length;
const snap = (label: string, p: Page): void => {
  if (!dump) return;
  const t = p.arcade.progress.tide(), v = p.book.view(), s = p.arcade.progress.seaLegs();
  console.log(JSON.stringify({ label, date: p.k.clock.dayKey(), tide: { weeks: t.weeks, best: t.best, state: t.state, absorbed: t.absorbed, weekMin: Math.round(t.week.activeSec / 60), lighthouse: t.week.lighthouse, harbour: t.week.harbour }, chapter: v.chapter, log: `${v.found}/${v.total}`, nextLine: v.nextLine, seaLegs: s.level, welcomeBack: p.book.welcomeBack, ending: lastEnding ? { title: (lastEnding as { title: string }).title, next: (lastEnding as { next: string }).next } : null }));
};
const guilt = (lines: string[]): string[] => lines.filter((l) => /\b(miss(ed|ing)?|been away|absence|streak|broken|lost|lose|hurry|expire|last chance)\b/i.test(l));
const allLines: string[] = [];
const keep = (p: Page): void => { allLines.push(...p.toasts, ...(((lastEnding as { lines?: string[] } | null)?.lines) ?? [])); };

const store = mem();
const D = (day: number, hour = 12): Date => new Date(2027, 0, day, hour); // Monday 4 January 2027 is day 4

// ---- week 1: Monday, a four-minute dip
{
  const p = open(store, D(4));
  ok('a first visit: no tide, chapter one, not a welcome back, and the book says it is a first', p.arcade.progress.tide().state === 'new' && p.book.chapter() === 1 && !p.book.welcomeBack && p.book.first);
  swim(p, 200);
  ok('200 active seconds do not keep the week', types(p, 'tide:kept') === 0 && !p.arcade.progress.tide().week.kept);
  p.k.bus.emit('place:first', { place: 'wreck', name: 'The wreck', found: 1, total: 2 });
  ok('a place found in chapter one goes into the log at once', types(p, 'log:entry') === 1);
  p.k.bus.emit('craft:board', { craft: 'scull', kind: 'row', name: 'Single scull' });
  ok('a boat rowed early (open bay) is kept, but not entered: its chapter is not open', types(p, 'log:entry') === 1 && !!p.arcade.progress.data.log.entries['body:scull']);
  end(p, 'dip', 4, 2);
  const e = lastEnding as { title: string; next: string; lines: string[]; log: { found: { id: string }[] }; moment: { what: string } };
  ok('the ending has its four beats: what was done, the best moment, the tide, the log, and a line about what is next', /active/.test(e.title) && !!e.moment && e.lines.length >= 3 && !!e.next && e.log.found.some((f) => f.id === 'place:wreck'), e);
  ok('the two taps are kept with the outing', p.arcade.progress.data.outings.length === 1 && p.arcade.progress.data.outings[0].felt === 4 && p.arcade.progress.data.outings[0].effort === 2);
  keep(p); snap('week 1 Monday', p);
}
// ---- Tuesday: the tide is kept during the outing
{
  const p = open(store, D(5));
  ok('the next day is not a first visit and not a welcome back', !p.book.first && !p.book.welcomeBack && p.book.daysAway === 1);
  swim(p, 130);
  ok('five active minutes this week keep the tide: said once, as it happens', types(p, 'tide:kept') === 1 && p.toasts.some((t) => /tide is in/i.test(t)), p.toasts);
  ok('keeping the tide does NOT open the next chapter the same week', p.book.chapter() === 1 && types(p, 'chapter:open') === 0);
  swim(p, 100);
  ok('it is not said twice', types(p, 'tide:kept') === 1);
  end(p, 'dip', 5, 2);
  ok('the log says what is ahead without asking for anything', /opens next week/.test(p.book.view().nextLine) || /unfound/.test(p.book.view().nextLine), p.book.view().nextLine);
  keep(p); snap('week 1 Tuesday', p);
}
// ---- Thursday: a long day, the lighthouse
{
  const p = open(store, D(7));
  swim(p, 68 * 60);
  ok('seventy-five active minutes in the week light the lighthouse, once', types(p, 'tide:lighthouse') === 1 && p.arcade.progress.tide().week.lighthouse && !p.arcade.progress.tide().week.harbour, Math.round(p.arcade.progress.tide().week.activeSec / 60));
  ok('sea legs rose with active minutes, and each level was said once', types(p, 'sealegs:level') >= 2 && p.arcade.progress.seaLegs().level === 3, p.arcade.progress.seaLegs());
  end(p, 'voyage', 4, 3);
  keep(p);
  const again = open(store, D(8));
  ok('opening the page later the same week says the lighthouse is lit again (so the world can light it on load)', types(again, 'tide:lighthouse') === 1 && types(again, 'tide:harbour') === 0);
  snap('week 1 Thursday', p);
}
// ---- week 2: Monday. The second chapter is open.
{
  const p = open(store, D(11));
  ok('the week after a kept week, the second chapter is open: said once, on arriving', p.book.chapter() === 2 && types(p, 'chapter:open') === 1 && p.toasts.some((t) => /new chapter/i.test(t)), p.toasts);
  ok('what was done early is entered now, with the chapter', p.events.some((e) => e.type === 'log:entry' && e.data.entry === 'body:scull'));
  ok('the tide holds across the week boundary before anything is done this week', p.arcade.progress.tide().state === 'holding' && p.arcade.progress.tide().weeks === 1);
  ok('the lighthouse is for the week: a new week starts dark', !p.arcade.progress.tide().week.lighthouse && types(p, 'tide:lighthouse') === 0);
  swim(p, 320);
  end(p, 'swim', 1, 5);
  ok('two weeks running', p.arcade.progress.tide().weeks === 2 && p.arcade.progress.tide().state === 'in');
  const again = open(store, D(12));
  ok('the chapter is not announced a second time', types(again, 'chapter:open') === 0 && again.book.chapter() === 2);
  // the director reads the rating: the last outing was rated bad and max
  const plan = compose({ date: again.k.clock.dayKey(), length: 'swim', mood: 'steady', events: EVENTS, ratings: again.book.ratings(), newPlayer: again.book.newPlayer() });
  const easy = compose({ date: again.k.clock.dayKey(), length: 'swim', mood: 'steady', events: EVENTS, ratings: [], newPlayer: false, allOut: true });
  const evSec = (pl: typeof plan): number => pl.segments.filter((s) => s.kind === 'event').reduce((a, s) => a + s.seconds, 0);
  ok('after an outing rated bad and very hard, the next one is eased: shorter events, nothing all-out', plan.eased === 2 && evSec(plan) < evSec(easy) && plan.segments.every((s) => s.effort !== 'hard'), { eased: plan.eased, events: evSec(plan), unrated: evSec(easy) });
  keep(p); snap('week 2 Monday', p);
}
// ---- week 3 is quiet. Week 4: the run has absorbed it.
{
  const p = open(store, D(25));
  const t = p.arcade.progress.tide();
  ok('a whole quiet week does not end the run: it is still two weeks, holding', t.weeks === 2 && t.state === 'holding' && t.best === 2, t);
  ok('thirteen days away is a welcome back: said on the bus, a gift toward sea legs, once', p.book.welcomeBack && types(p, 'welcome:back') === 1 && p.arcade.progress.data.sealegs.bonusSec === 180);
  const plan = compose({ date: p.k.clock.dayKey(), length: 'voyage', mood: 'lively', events: EVENTS, welcomeBack: p.book.welcomeBack, ratings: [] });
  ok('the welcome back is a short easy current whatever was asked for', plan.length === 'dip' && plan.mood === 'calm' && plan.segments.filter((s) => s.kind === 'event').length <= 2 && plan.segments.every((s) => s.effort !== 'hard'), plan.notes);
  ok('the chapter has not moved on a week that was not kept', p.book.chapter() === 3 || p.book.chapter() === 2, p.book.chapter());
  swim(p, 310);
  end(p, 'dip', 4, 2);
  const t2 = p.arcade.progress.tide();
  ok('keeping this week makes it three, with one quiet week absorbed', t2.weeks === 3 && t2.absorbed === 1 && t2.state === 'in', t2);
  const again = open(store, D(25, 18));
  ok('the welcome back is given once: not again the same day', !again.book.welcomeBack && again.arcade.progress.data.sealegs.bonusSec === 180);
  keep(p); snap('week 4 Monday', p);
}
// ---- two quiet weeks: the run rests
{
  const p = open(store, new Date(2027, 1, 16, 12));
  const t = p.arcade.progress.tide();
  ok('two quiet weeks in a row let the run rest: nothing is called broken, the best run is kept', t.state === 'resting' && t.weeks === 0 && t.best === 3, t);
  swim(p, 300);
  end(p, 'dip');
  const t2 = p.arcade.progress.tide();
  ok('the next kept week starts a new run beside the old best', t2.weeks === 1 && t2.best === 3 && t2.state === 'in', t2);
  ok('chapters count every kept week, not the run: four kept weeks before this one would be chapter five, three are chapter four', p.book.chapter() === 4, { chapter: p.book.chapter(), keptBefore: t2.keptBefore });
  keep(p); snap('after two quiet weeks', p);
}
// ---- what was said, over the whole of it
{
  const bad = guilt(allLines);
  ok('nothing said in any toast or ending, over the whole fortnight and after, speaks of a missed day, a streak, or anything lost', bad.length === 0, bad.slice(0, 4));
  ok('and there was plenty said to check', allLines.length >= 20, allLines.length);
}
// ---- a run that saves nothing writes nothing, and the whole fortnight above survives a reload
{
  const p = open(null, D(4), 'noSave');
  swim(p, 320);
  end(p, 'dip');
  ok('with no storage (?noSave) the week is still lived for the visit', p.arcade.progress.tide().week.kept);
  const q = new Progress(store, () => new Date(2027, 1, 16, 12));
  ok('the weeks are all in the saved document: six outings, the chapters opened, the log', q.data.outings.length === 6 && q.data.totals.outings === 6 && Object.keys(q.data.log.opened).length >= 3 && q.data.v === 2, { outings: q.data.outings.length, opened: q.data.log.opened });
  const text = q.exportText();
  const other = new Progress(mem(), () => new Date(2027, 1, 16, 12));
  ok('and it travels as a file', other.importText(text).ok && other.data.outings.length === 6 && other.tide().best === 3);
}
done();
