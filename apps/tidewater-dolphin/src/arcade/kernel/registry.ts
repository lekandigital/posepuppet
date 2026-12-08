// The registries — so that nobody edits a central list again.
//
//   registry.craft     what the player can board (kernel/craft.ts: CraftDef)
//   registry.events    the 30 to 120 second games inside an outing (EventCard); 02's director
//                      chooses and schedules them, each owner implements its own
//   registry.places    the places of the bay (kernel/places.ts); arrival is detected by the kernel
//   registry.state     blocks of window.__ARCADE.state(), read by the playtest harness
//   registry.systems   per-frame logic: anything an owner needs run every frame
//
// (Markers are kernel.markers; interface slots are kernel.hud; flags are kernel.flags.)
// An owner registers from the module file in its own directory: see src/arcade/modules.ts.

import type { CraftDef } from './craft';
import type { Place, PlaceEvents, Pose3 } from './places';
import { Places } from './places';

// ------------------------------------------------------------------ craft

export class CraftRegistry {
  private defs = new Map<string, CraftDef>();

  add(def: CraftDef): void {
    if (this.defs.has(def.id)) throw new Error(`craft "${def.id}" is registered twice`);
    this.defs.set(def.id, def);
  }

  get(id: string): CraftDef | undefined {
    return this.defs.get(id);
  }

  /** Which craft may be boarded yet. Set by 02 The Current from the log (a craft's `chapter`
   *  reached, or open bay); with no gate set every craft is open, as at game-keel-v1. The fleet
   *  offers only open craft (world/Fleet.js); a craft that is not open still lies at its berth. */
  gate: ((def: CraftDef) => boolean) | null = null;

  isOpen(id: string): boolean {
    const d = this.defs.get(id);
    return !d || !this.gate || this.gate(d);
  }

  /** in building order (order, then the order registered) */
  list(): CraftDef[] {
    return [...this.defs.values()].map((d, i) => ({ d, i })).sort((a, b) => (a.d.order ?? 100) - (b.d.order ?? 100) || a.i - b.i).map((x) => x.d);
  }
}

// ------------------------------------------------------------------ events inside an outing

/** what an event is told when it begins */
export interface EventContext {
  /** the day's random stream for this event (kernel.clock.stream('event:' + id)) */
  random(): number;
  /** where the player is */
  player(): Pose3 & { kind: string; speed: number };
  /** the player's calibration, as 01 The Verb stores it (unknown until then) */
  calibration: unknown;
}

/** One event: a small game with one plain number, placed somewhere real in the bay. The director
 *  (02) offers it, begins it when the player accepts, updates it and ends it; the owner publishes
 *  event:tick / event:end on the bus and fills the `number` slot. */
export interface EventCard {
  id: string;
  /** who performs it: 'dolphin', 'scull', 'rowboat', 'bird', 'm33', … (a craft id, or 'dolphin') */
  body: string;
  name: string;
  effort: 'easy' | 'steady' | 'hard';
  /** [shortest, longest] it runs, seconds */
  seconds: [number, number];
  /** it asks the legs to work (the director never puts two hard leg events in a row) */
  usesLegs: boolean;
  /** what it needs of the world to be offered */
  needs?: { depth?: number; room?: number; place?: string; chapter?: number };
  /** the unit of its one number: 'm', 's', 'm/stroke', … */
  unit: string;
  begin(ctx: EventContext): void;
  update(dt: number): void;
  /** the one number, now */
  number(): number;
  /** called once when it ends; returns the mark earned (0 none … 3), which the owner decides against the player's par */
  end(): 0 | 1 | 2 | 3;
}

export class EventRegistry {
  private cards = new Map<string, EventCard>();

  add(card: EventCard): void {
    if (this.cards.has(card.id)) throw new Error(`event "${card.id}" is registered twice`);
    if (!(card.seconds[0] > 0) || card.seconds[1] < card.seconds[0]) throw new Error(`event "${card.id}": seconds must be [shortest, longest]`);
    this.cards.set(card.id, card);
  }

  get(id: string): EventCard | undefined {
    return this.cards.get(id);
  }

  list(): EventCard[] {
    return [...this.cards.values()];
  }

  /** the events a body can perform */
  for(body: string): EventCard[] {
    return this.list().filter((c) => c.body === body);
  }
}

// ------------------------------------------------------------------ state for the harness

export class StateRegistry {
  private providers = new Map<string, () => unknown>();

  /** add a block: window.__ARCADE.state()[name] = fn(). Keep it small and plain (it is read 30 times a second during a playtest) */
  add(name: string, fn: () => unknown): void {
    if (this.providers.has(name)) throw new Error(`state block "${name}" is registered twice`);
    this.providers.set(name, fn);
  }

  names(): string[] {
    return [...this.providers.keys()];
  }

  /** every block, or only the named ones; a block that throws is reported in place, not thrown */
  snapshot(only?: string[]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [name, fn] of this.providers) {
      if (only && !only.includes(name)) continue;
      try {
        out[name] = fn();
      } catch (e) {
        out[name] = { error: String(e) };
      }
    }
    return out;
  }
}

// ------------------------------------------------------------------ per-frame systems

/** who and where the player is this frame */
export interface PlayerSample { kind: string; x: number; y: number; z: number; speed: number; working?: boolean }

export interface FrameInfo {
  dt: number;
  /** seconds on the game's clock */
  t: number;
  /** who the player is and where (the arcade's own sample: dolphin, walker, boat or the craft in hand) */
  player: PlayerSample;
  /** 'dolphin' | 'walk' | 'boat' | 'arcade' */
  mode: string;
  /** a card that stops the game is open (the ending): logic that advances the outing should not run */
  paused: boolean;
  /** what the kernel's place detection saw this frame: arrivals and leavings (with a margin), and the
   *  exact crossings of each place's radius (timed passages start and stop on those) */
  places: PlaceEvents;
}

export interface ArcadeSystem {
  id: string;
  /** lower runs first (default 100). The kernel's own places detection runs at 10 */
  order?: number;
  /** once a frame, after rendering, with who and where the player is */
  update?(f: FrameInfo): void;
  /** once a frame BEFORE rendering (physics, and anything that moves the camera) */
  drive?(dt: number, paused: boolean): void;
  /** before Tidewater's water query runs: set any query points you allocated */
  queueQueries?(): void;
}

export class SystemRegistry {
  private systems: ArcadeSystem[] = [];

  add(s: ArcadeSystem): void {
    if (this.systems.some((x) => x.id === s.id)) throw new Error(`system "${s.id}" is registered twice`);
    this.systems.push(s);
    this.systems.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }

  list(): ArcadeSystem[] {
    return this.systems;
  }
}

export class Registry {
  readonly craft = new CraftRegistry();
  readonly events = new EventRegistry();
  readonly places = new Places();
  readonly state = new StateRegistry();
  readonly systems = new SystemRegistry();
}

export type { Place };
