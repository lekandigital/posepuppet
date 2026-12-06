// The event bus — the one place every part of the arcade layer hears what happened.
//
// Producers publish; they never call consumers. Sound, interface, progress and the playtest
// harness all listen to the same events at the same instant, which is what lets a recognised move
// be confirmed with sound and light within about 150 ms without the detector knowing either exists.
//
//   bus.emit('craft:board', { craft: 'scull', kind: 'row', by: 'body' });
//   const off = bus.on('craft:board', (d, e) => …);      // d: the payload, e: the whole envelope
//   bus.onAny((e) => …);                                  // sound and the harness
//
// Every event carries two times: `t`, seconds on the game's own clock (stops when the game does),
// and `ms`, the page's monotonic clock (performance.now), for measuring how late an answer came.
// The last RING events are kept and shown by window.__ARCADE.state().bus, so the harness reads what
// happened without anyone editing its adapter.
//
// The event names and payloads are the ArcadeEvents interface in ./events.ts. An owner adds its
// own from its own directory by declaration merging; see that file.

import type { ArcadeEvents } from './events';

export interface Envelope<K extends keyof ArcadeEvents = keyof ArcadeEvents> {
  type: K;
  /** 1, 2, 3 … in the order published: lets a reader that polls the ring drop what it has seen */
  seq: number;
  /** seconds on the game's clock */
  t: number;
  /** performance.now() when published */
  ms: number;
  data: ArcadeEvents[K];
}

type Handler<K extends keyof ArcadeEvents> = (data: ArcadeEvents[K], e: Envelope<K>) => void;
type AnyHandler = (e: Envelope) => void;

export interface BusClock {
  /** seconds on the game's clock */
  t(): number;
  /** monotonic milliseconds */
  ms(): number;
}

export const RING = 256;

export class Bus {
  private handlers = new Map<string, Set<Handler<never>>>();
  private any = new Set<AnyHandler>();
  private ring: Envelope[] = [];
  private seq = 0;
  private complained = new Set<string>();

  constructor(private clock: BusClock = { t: () => 0, ms: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) }, private size = RING) {}

  on<K extends keyof ArcadeEvents>(type: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set!.delete(fn as Handler<never>);
  }

  onAny(fn: AnyHandler): () => void {
    this.any.add(fn);
    return () => this.any.delete(fn);
  }

  emit<K extends keyof ArcadeEvents>(type: K, data: ArcadeEvents[K]): void {
    const e: Envelope<K> = { type, seq: ++this.seq, t: Math.round(this.clock.t() * 1000) / 1000, ms: Math.round(this.clock.ms() * 10) / 10, data };
    this.ring.push(e as unknown as Envelope);
    if (this.ring.length > this.size) this.ring.shift();
    const set = this.handlers.get(type);
    if (set) for (const fn of [...set]) this.call(type, () => (fn as unknown as Handler<K>)(data, e));
    for (const fn of [...this.any]) this.call(type, () => fn(e as unknown as Envelope));
  }

  /** a listener that throws must never break the producer, or the listeners after it */
  private call(type: string, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      if (!this.complained.has(type)) {
        this.complained.add(type);
        console.error(`[arcade bus] a listener for "${type}" threw (reported once per event type)`, err);
      }
    }
  }

  /** the newest `n` events, oldest first; with `since`, only those published after that seq */
  recent(n = 32, since = 0): Envelope[] {
    const from = since > 0 ? this.ring.filter((e) => e.seq > since) : this.ring;
    return from.slice(-n);
  }

  /** how many events have been published */
  get count(): number {
    return this.seq;
  }
}
