// Bodies that are open from the first minute (a craft registered with `chapter: 0`: 05's flying
// animals), as the gate, the fleet's offer, the "later page" line and the log see them.
// Lekan, 2026-12-08: freely selectable "without mandatory fitness objectives or progression
// requirements". Chapter three opens what there is to DO in them, never the bodies themselves.
//   npx tsx test/arcade/current/freebody.ts
import { ok, done } from '../_t';
import { createKernel, type Kernel } from '../../../src/arcade/kernel';
import { Boarding, type BoardCandidate } from '../../../src/arcade/kernel/boarding';
import { Progress, type StorageLike } from '../../../src/arcade/core/Progress';
import { Session } from '../../../src/arcade/core/Session';
import { Book } from '../../../src/arcade/core/book';
import { chapterOpen, lockedLine, lockedNear } from '../../../src/arcade/core/gate';
import { CHAPTERS, FREE_BODY_PAGES_CHAPTER, allEntries, bodyPageChapter, eventChapterOf } from '../../../src/arcade/progress/log';
import { isFreeBody } from '../../../src/arcade/director/events';
import { standInFlyerDef, StandInFlyer, FLYER_ID } from '../../../src/arcade/director/standin-flyer';
import type { Arcade } from '../../../src/arcade/index';
import keelFlags from '../../../src/arcade/kernel/keel.flags';
import currentFlags from '../../../src/arcade/director/current.flags';

const mem = (): StorageLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const BERTHS: Record<string, { x: number; z: number; psi: number }> = { flyer: { x: -10, z: 30, psi: 0 }, scull: { x: 27, z: 20, psi: -Math.PI / 2 }, m33: { x: 60, z: 34, psi: 0 } };
const CRAFT = [['flyer', 'Murre', 0, 'bird'], ['scull', 'Single scull', 2, 'row'], ['m33', 'Macchi M.33', 4, 'fly']] as const;

interface Page { k: Kernel; arcade: Arcade; book: Book; events: { type: string; data: Record<string, unknown> }[]; toasts: string[] }

/** open the game on a date, as a page load does, with the gate set as core/module.ts sets it */
function open(store: StorageLike | null, flags = '', date = new Date(2027, 0, 4, 12)): Page {
  const k = createKernel({ qs: new URLSearchParams(flags), flagDefs: [...keelFlags, ...currentFlags], now: () => date });
  for (const [id, name, chapter, kind] of CRAFT) k.registry.craft.add({ id, kind, name, chapter, berth: BERTHS[id], create: () => ({}) } as never);
  const card = { begin() {}, update() {}, number: () => 0, end: () => 1, effort: 'steady', seconds: [30, 60], usesLegs: false, unit: 's' };
  k.registry.events.add({ ...card, id: 'pod-run', name: 'Pod run', body: 'dolphin' } as never);
  k.registry.events.add({ ...card, id: 'circuit', name: 'A circuit of the stack', body: 'flyer' } as never);
  k.registry.events.add({ ...card, id: 'high-thermal', name: 'The high thermal', body: 'flyer', needs: { chapter: 5 } } as never);
  k.registry.events.add({ ...card, id: 'crossing', name: 'The crossing', body: 'scull' } as never);
  const progress = new Progress(store, () => k.clock.now());
  const events: Page['events'] = [];
  k.bus.onAny((e) => events.push({ type: e.type, data: e.data as Record<string, unknown> }));
  const toasts: string[] = [];
  k.hud.toast.attach({ show: (t) => toasts.push(t.text) });
  const arcade = { kernel: k, progress, session: new Session(progress, k.clock.now()), guide: new Map(), fleet: { crafts: CRAFT.map(([id]) => ({ id })), world: { berths: BERTHS }, prompt: null }, startSession() {}, log() {} } as unknown as Arcade;
  const book = new Book(k, arcade);
  k.registry.craft.gate = (def) => book.available(def.chapter);
  book.start();
  return { k, arcade, book, events, toasts };
}
/** the craft the fleet would put on offer (world/Fleet.js lookForCraft: only craft that are open) */
const onOffer = (p: Page): string[] => CRAFT.map(([id]) => id).filter((id) => p.k.registry.craft.isOpen(id));
/** the craft the player is alongside that is not open (what core/module.ts asks, to show the line) */
const lockedAt = (p: Page, id: string): string | null => { const b = BERTHS[id]; const c = lockedNear(p.k.registry.craft.list(), BERTHS, (x) => p.k.registry.craft.isOpen(x), b.x + 2, b.z + 4); return c ? lockedLine(c) : null; };

// ------------------------------------------------------------------ the rule
ok('chapter 0 is open whatever chapter the log has reached, and so is a craft that names none', [1, 2, 3, 4, 5, 6].every((n) => chapterOpen(0, n, false)) && chapterOpen(undefined, 1, false));
ok('a later chapter is not, until the log reaches it; open bay opens everything', !chapterOpen(2, 1, false) && chapterOpen(2, 2, false) && !chapterOpen(4, 3, false) && chapterOpen(4, 1, true));
ok('a body that asks nothing is exactly a craft of chapter 0', isFreeBody({ chapter: 0 }) && !isFreeBody({ chapter: 1 }) && !isFreeBody({}) && !isFreeBody(null));

// ------------------------------------------------------------------ a saving profile, first visit, chapter 1
{
  const store = mem();
  const p = open(store);
  ok('a saving profile on its first visit is not open bay, and its log is at chapter one', !p.book.openBay() && p.book.chapter() === 1 && p.arcade.progress.tide().state === 'new');
  ok('the craft of chapter 0 is open; the scull (2) and the seaplane (4) are not', p.k.registry.craft.isOpen('flyer') && !p.k.registry.craft.isOpen('scull') && !p.k.registry.craft.isOpen('m33'));
  ok('so she is the one craft the fleet puts on offer', onOffer(p).join() === 'flyer', onOffer(p));
  // alongside her, both arms up: the boarding rule gives her and fires
  const b = BERTHS.flyer;
  const cands: BoardCandidate[] = onOffer(p).map((id) => ({ id, x: BERTHS[id].x, y: 0, z: BERTHS[id].z, psi: BERTHS[id].psi, span: 0, radius: 7 }));
  const boarding = new Boarding();
  let target: string | null = null, fired = false;
  for (let t = 0; t < 2 && !fired; t += 1 / 30) { const out = boarding.update(1 / 30, { x: b.x + 2, y: -1, z: b.z + 4, heading: Math.PI }, cands, { up: t > 0.4, raised: t > 0.4 ? 1 : 0 }); target = out.target; fired = out.fired; }
  ok('alongside her she is offered, and both arms up boards her', target === 'flyer' && fired);
  ok('the line that says which chapter a craft is for never appears beside her', lockedAt(p, 'flyer') === null);
  ok('(it does beside the scull, and names her chapter and nothing else)', lockedAt(p, 'scull') === 'The single scull is for a later page of the log: "The float". Keep the week\'s tide and it opens.', lockedAt(p, 'scull'));
  // flying her in week one is remembered, and not yet a page of the log
  p.k.bus.emit('craft:board', { craft: 'flyer', kind: 'bird' } as never);
  ok('flying her in the first week is remembered with its date', p.arcade.progress.data.log.entries['body:flyer'] === '2027-01-04');
  ok('but is not announced, and is not a page yet: her page of the log is in chapter three', !p.events.some((e) => e.type === 'log:entry') && !p.book.view().chapters[0].entries.some((e) => e.id === 'body:flyer') && p.book.view().chapters[2].entries.some((e) => e.id === 'body:flyer' && e.found === null));
  // the same profile once the log has reached chapter three (two kept weeks earlier)
  const later = open(store, 'chapter=3', new Date(2027, 0, 25, 12));
  ok('when chapter three opens, what was flown early is entered with it', later.events.some((e) => e.type === 'log:entry' && e.data.entry === 'body:flyer' && e.data.chapter === 3) && later.toasts.includes('The log has a new chapter: The stack'), later.toasts);
  ok('and nothing about the body itself changed: she was open before and is open now', later.k.registry.craft.isOpen('flyer') && lockedAt(later, 'flyer') === null);
}

// ------------------------------------------------------------------ ?journey on a run that saves nothing, and every chapter
{
  const j = open(null, 'journey&noSave');
  ok('with ?journey a run that saves nothing keeps the chapters too: chapter one, the flyer open, the scull not', !j.book.openBay() && j.book.chapter() === 1 && onOffer(j).join() === 'flyer' && lockedAt(j, 'flyer') === null && lockedAt(j, 'scull') !== null);
  const never: number[] = [];
  for (let n = 1; n <= 6; n++) { const p = open(null, `journey&noSave&chapter=${n}`); if (!p.k.registry.craft.isOpen('flyer') || lockedAt(p, 'flyer') !== null) never.push(n); }
  ok('at every chapter from one to six she is open and the line is never shown for her', never.length === 0, never);
  const bay = open(null, 'noSave');
  ok('in open bay everything is open and the line is shown for nothing', bay.book.openBay() && onOffer(bay).length === 3 && CRAFT.every(([id]) => lockedAt(bay, id) === null));
}

// ------------------------------------------------------------------ what chapter three opens
{
  ok('a body of chapter 0 has its page of the log in chapter three; any other body in its own chapter', FREE_BODY_PAGES_CHAPTER === 3 && bodyPageChapter(0) === 3 && bodyPageChapter(2) === 2 && bodyPageChapter(undefined) === 1 && bodyPageChapter(9) === CHAPTERS.length);
  ok('an event opens where its card says, else with its body\'s page', eventChapterOf(5, 0) === 5 && eventChapterOf(undefined, 0) === 3 && eventChapterOf(undefined, 2) === 2 && eventChapterOf(undefined, undefined) === 1);
  const p = open(mem());
  const es = allEntries(p.book.sources());
  const ch = (id: string): number | undefined => es.find((e) => e.id === id)?.chapter;
  ok('in the log: the flying body and its event are pages of chapter three, the event that asks for chapter five is there, the scull and her crossing are in two, the dolphin\'s event in one', ch('body:flyer') === 3 && ch('event:circuit') === 3 && ch('event:high-thermal') === 5 && ch('body:scull') === 2 && ch('event:crossing') === 2 && ch('event:pod-run') === 1, es.filter((e) => e.kind === 'body' || e.kind === 'event').map((e) => `${e.id}:${e.chapter}`));
  const cards = p.k.registry.events.list() as unknown as { id: string; body: string; needs?: { chapter?: number } }[];
  const offered = (page: Page): string[] => cards.filter((c) => page.book.available(page.book.eventChapter(c))).map((c) => c.id);
  ok('at chapter one the director may offer the dolphin\'s event and none of the flying body\'s, though the body is open', offered(p).join() === 'pod-run', offered(p));
  ok('at chapter three it may offer the flying body\'s event: chapter three opens what there is to do on the wing', offered(open(null, 'journey&noSave&chapter=3')).join() === 'pod-run,circuit,crossing', offered(open(null, 'journey&noSave&chapter=3')));
  const brings = CHAPTERS[2].brings;
  ok('chapter three\'s line promises things to do, with their marks and pages, and no body', /on the wing/.test(brings) && /marks/.test(brings) && /pages/.test(brings) && !/\b(body|bird|murre|wings,)\b/i.test(brings), brings);
  // the "next thing" as the log says it when chapter three is the one ahead
  const two = open(null, 'journey&noSave&chapter=2');
  for (const e of allEntries(two.book.sources()).filter((x) => x.chapter <= 2)) two.arcade.progress.data.log.entries[e.id] = '2027-01-04';
  ok('the log\'s "next thing", with chapter three ahead, is worded the same way', two.book.view().nextLine === `Keep this week's tide and "The stack" opens next week: ${brings}.`, two.book.view().nextLine);
}

// ------------------------------------------------------------------ the stand-in (until 05's animals exist)
{
  const def = standInFlyerDef();
  ok('the stand-in flyer is a craft of chapter 0, kind "bird", with a berth on the water off the float', def.id === FLYER_ID && def.chapter === 0 && def.kind === 'bird' && isFreeBody(def) && Number.isFinite(def.berth.x) && Number.isFinite(def.berth.z));
  const c = def.create({} as never) as StandInFlyer;
  const events: Record<string, unknown>[] = [];
  const ctx = (signal: unknown, keys: string[] = []) => ({ keys: { down: (k: string) => keys.includes(k), hit: () => false }, signal, events, terrain: (x: number) => (x > 200 ? 30 : -8), waterH: 0 }) as never;
  const sig = (leanX: number, armsOut: number, armsRaised: number) => ({ confidence: 0.9, axes: { leanX, armsOut, armsRaised } });
  c.update(1 / 30, ctx(null), false);
  ok('lying at her berth she does not move', c.pose().x === def.berth.x && c.pose().z === def.berth.z && c.sample().speed === 0);
  c.enter();
  for (let t = 0; t < 20; t += 1 / 30) c.update(1 / 30, ctx(sig(0, 0, 0)), true);
  const p0 = c.pose();
  ok('boarded, she flies: out to sea at nine metres a second, gliding seven metres up', Math.abs(c.sample().speed - 9) < 1e-9 && p0.z - def.berth.z > 170 && Math.abs(p0.y - 7) < 0.3 && c.sample().kind === 'bird', { z: Math.round(p0.z), y: +p0.y.toFixed(1) });
  for (let t = 0; t < 4; t += 1 / 30) c.update(1 / 30, ctx(sig(0.4, 0, 0)), true);
  ok('leaning turns her (to the right for a lean to the right)', c.pose().psi > p0.psi + 1.5, +c.pose().psi.toFixed(2));
  for (let t = 0; t < 12; t += 1 / 30) c.update(1 / 30, ctx(sig(0, 1, 0.2)), true);
  ok('arms out, she climbs', c.pose().y > 15, +c.pose().y.toFixed(1));
  const before = events.filter((e) => e.type === 'flap').length;
  for (let i = 0; i < 5; i++) { for (let t = 0; t < 0.4; t += 1 / 30) c.update(1 / 30, ctx(sig(0, 1, 0.8)), true); for (let t = 0; t < 0.4; t += 1 / 30) c.update(1 / 30, ctx(sig(0, 1, 0.1)), true); }
  ok('five beats of the arms are five wing beats, published as the craft\'s own effort', events.filter((e) => e.type === 'flap').length - before === 5 && c.beats === 5, c.beats);
  for (let t = 0; t < 60; t += 1 / 30) c.update(1 / 30, ctx(sig(0.05, 0, 0)), true);
  const over = c.pose();
  ok('she never goes through the land or the sea: over ground she rides above it', over.y > (over.x > 200 ? 30 : 0) + 0.7, { x: Math.round(over.x), y: +over.y.toFixed(1) });
  ok('she can be left anywhere', c.canLeave().ok === true);
}

done();
