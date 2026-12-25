// A page of the game without a browser, for the tests of what is above a single outing: the real
// progress document, session, book and ending, with a set clock. Each open() is a page load on the
// same storage. (The same harness as week.ts, shared.)
import { createKernel, type Kernel } from '../../../src/arcade/kernel';
import { Progress, type StorageLike } from '../../../src/arcade/core/Progress';
import { Session } from '../../../src/arcade/core/Session';
import { Book } from '../../../src/arcade/core/book';
import { showEnding } from '../../../src/arcade/core/ending';
import type { EventChoice } from '../../../src/arcade/director/compose';
import type { Arcade } from '../../../src/arcade/index';

export interface Store extends StorageLike { m: Map<string, string>; sets: number }
export const mem = (): Store => { const m = new Map<string, string>(); const s: Store = { m, sets: 0, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { s.sets++; m.set(k, v); } }; return s; };

export const EVENTS: EventChoice[] = [
  { id: 'pod-run', name: 'Pod run', body: 'dolphin', effort: 'steady', seconds: [40, 75], usesLegs: true, unit: 's' },
  { id: 'against-the-tide', name: 'Against the tide', body: 'dolphin', effort: 'hard', seconds: [40, 60], usesLegs: true, unit: 'm' },
  { id: 'narrows', name: 'The narrows', body: 'dolphin', effort: 'easy', seconds: [35, 70], usesLegs: false, unit: 'passes', peak: false },
];

export interface Page { k: Kernel; arcade: Arcade; book: Book; events: { type: string; data: Record<string, unknown> }[]; toasts: string[]; at: { now: Date } }

/** a local date at an hour (noon unless said) */
export const day = (y: number, m: number, d: number, h = 12, min = 0): Date => new Date(y, m - 1, d, h, min, 0, 0);

/** open the game at a moment, as a page load does (the moment can be moved on: page.at.now = …) */
export function open(store: StorageLike | null, date: Date, flags = '', before?: (k: Kernel) => void): Page {
  const at = { now: date };
  const k = createKernel({ qs: new URLSearchParams(flags), now: () => at.now });
  // (what another owner's module would have registered by the first frame, when the book starts)
  before?.(k);
  for (const [id, name, chapter, kind] of [['scull', 'Single scull', 2, 'row'], ['m33', 'Macchi M.33', 4, 'fly'], ['s6b', 'Supermarine S.6B', 5, 'fly'], ['mc72', 'Macchi-Castoldi M.C.72', 6, 'fly'], ['monarch', 'Butterfly', 0, 'bird']] as const) k.registry.craft.add({ id, kind, name, chapter, berth: { x: 0, z: 0, psi: 0 }, create: () => ({}) } as never);
  for (const e of EVENTS) k.registry.events.add({ ...e, begin() {}, update() {}, number: () => 0, end: () => 1 } as never);
  k.registry.events.add({ id: 'crossing', name: 'The crossing', body: 'scull', effort: 'steady', seconds: [50, 110], usesLegs: true, unit: 'm a stroke', begin() {}, update() {}, number: () => 0, end: () => 1 } as never);
  k.registry.events.add({ id: 'warm-air', name: 'Warm air', body: 'monarch', effort: 'easy', seconds: [80, 130], usesLegs: false, unit: 'm', begin() {}, update() {}, number: () => 0, end: () => 1 } as never);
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
  return { k, arcade, book, events, toasts, at };
}

/** so many seconds of counted work (a second at a time, as frames would) */
export function swim(p: Page, activeSec: number): void {
  for (let i = 0; i < activeSec; i++) { p.arcade.session.update(1, { kind: 'swim', x: i * 4, y: -1, z: 0, speed: 4, working: true }); p.book.frame(); }
}

/** the outing's ending, with the two taps when given */
export function end(p: Page, length: string, felt?: number, effort?: number, finished = true): void {
  showEnding(p.k, p.arcade, p.book, { outing: { length, mood: 'steady', finished, declined: 0 }, moment: { image: null, what: 'The top of your highest leap', number: 2.1, unit: 'm', kind: 'leap' } });
  p.k.hud.card.act('done', { felt, effort });
  p.book.frame();
}

export const types = (p: Page, t: string): number => p.events.filter((e) => e.type === t).length;
