// The kernel — the small set of things every part of the arcade layer shares, and nothing else:
//
//   bus        typed events with a short memory            (./bus.ts, ./events.ts)
//   registry   craft, events, places, state, systems       (./registry.ts, ./craft.ts, ./places.ts)
//   clock      the date, the week, the day's seed          (./clock.ts)
//   flags      what the URL can switch                     (./flags.ts)
//   hud        interface slots                             (./hud.ts)
//   markers    things in the world to steer by             (./markers.ts)
//   sound      the sound seam                              (./sound.ts)
//   boarding   which craft is on offer                     (./boarding.ts)
//
// One kernel is made for the page (getKernel) before the world is built, so that craft registered
// by modules exist behind the loading screen; tests make their own (createKernel).
// Frozen after game-keel-v1: changes go through COORDINATION/REQUESTS.md to prompt 10.

import { Bus } from './bus';
import { Clock } from './clock';
import { Flags, type FlagDef } from './flags';
import { Hud } from './hud';
import { Markers } from './markers';
import { Registry } from './registry';
import { SoundSeam } from './sound';

export interface Kernel {
  readonly bus: Bus;
  readonly registry: Registry;
  readonly clock: Clock;
  readonly flags: Flags;
  readonly hud: Hud;
  readonly markers: Markers;
  readonly sound: SoundSeam;
  /** seconds on the game's clock (advanced by the arcade each frame; stops with the game) */
  readonly time: { t: number };
}

export interface KernelOptions {
  qs?: URLSearchParams;
  flagDefs?: FlagDef[];
  /** the real clock (tests pass their own) */
  now?: () => Date;
}

export function createKernel(o: KernelOptions = {}): Kernel {
  const qs = o.qs ?? new URLSearchParams();
  const time = { t: 0 };
  const bus = new Bus({ t: () => time.t, ms: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) });
  const clock = new Clock(o.now);
  const flags = new Flags(qs, o.flagDefs ?? []);
  const date = qs.get('date');
  if (date && !clock.set(date)) console.warn(`[arcade] ?date=${date} is not a date (YYYY-MM-DD); using today`);
  return {
    bus, registry: new Registry(), clock, flags, hud: new Hud(), markers: new Markers(),
    sound: new SoundSeam(bus, { disabled: qs.has('noAudio'), log: qs.has('soundLog') }),
    time,
  };
}

/** What an owner exports from the module file in its own directory (found by src/arcade/modules.ts). */
export interface ArcadeModule {
  /** your area: 'craft/row', 'play/breach', 'ui/default' */
  id: string;
  /** lower registers and installs first (default 100) */
  order?: number;
  /** Before the world is built. Register what must exist behind the loading screen: craft
   *  (kernel.registry.craft), event cards, anything that is only data. No DOM, no app. */
  register?(k: Kernel): void;
  /** While the world is being built (after the float and the registered craft): add your own
   *  objects to the scene so they are compiled and warmed up with everything else. */
  preload?(k: Kernel, world: { app: unknown; scene: { add(o: unknown): void }; mats: Record<string, unknown>; baseUrl: string }, progress: (p: number, text: string) => Promise<void>): Promise<void> | void;
  /** After the arcade exists: places, systems, state blocks, interface renderers, listeners.
   *  `arcade` is the Arcade (src/arcade/index.ts); typed loosely here so the kernel imports nothing above it. */
  install?(k: Kernel, arcade: unknown): void;
}

export function defineModule(m: ArcadeModule): ArcadeModule {
  return m;
}

let page: Kernel | null = null;

/** the page's one kernel (made on first use from the page's URL) */
export function getKernel(make?: () => Kernel): Kernel {
  if (!page) page = make ? make() : createKernel({ qs: new URLSearchParams(typeof location !== 'undefined' ? location.search : '') });
  return page;
}

export { Bus } from './bus';
export type { Envelope } from './bus';
export type { ArcadeEvents, ArcadeEventName } from './events';
export { Clock, dayKey, weekKey, parseDay, hashString, mulberry32 } from './clock';
export { Flags } from './flags';
export type { FlagDef } from './flags';
export { Hud, Slot, KeyedSlot, Signal, CardSlot, HelpSlot } from './hud';
export type { BarData, BarAction, RingData, NumberData, CueData, PlaceCardData, PromptData, GaugeRow, ToastData, CardData, HelpLine, Projector } from './hud';
export { Markers, poolDemand, ribbonPoints, gatePosts, MARKER_POOL } from './markers';
export type { Marker, MarkerKind, MarkerRenderer } from './markers';
export { Registry, CraftRegistry, EventRegistry, StateRegistry, SystemRegistry } from './registry';
export type { EventCard, EventContext, ArcadeSystem, FrameInfo, PlayerSample } from './registry';
export { Places } from './places';
export type { Place, PlaceEvents, Pose3 } from './places';
export { SoundSeam } from './sound';
export type { SoundDriver, SoundListener } from './sound';
export type { Craft, CraftDef, CraftContext, CraftWorld, CraftPose, CraftSample, CraftHelp, CraftCamera, CraftGauges, Berth } from './craft';
export { Boarding } from './boarding';
