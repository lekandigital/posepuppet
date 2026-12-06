// The craft interface — what the fleet (world/Fleet.js) expects of anything the player can board.
// Until Keel this was duck-typed; it is written down here so that a new craft (a kayak, the murre,
// a helicopter) can be built against a type and registered without editing the fleet.
//
// A craft is REGISTERED by its owner's module (kernel.registry.craft.add) with where it lies and
// how to make it. The fleet builds every registered craft behind the loading screen, lets it ride
// the water at its berth, and hands it the input and the camera when the player boards.
//
// Frames: world metres, y up, +z out to sea. A heading ψ points forward = (sin ψ, cos ψ).

import type { BodySignal, LandmarkPoint } from '@bodyarcade/body-input';
import type { Bus } from './bus';

export interface V3 { x: number; y: number; z: number }
/** an engine Vector3, as far as craft need one */
export interface Vec3Like extends V3 { set(x: number, y: number, z: number): this }

export interface CraftPose { x: number; y: number; z: number; psi: number }

/** where a craft lies when nobody is using it */
export interface Berth {
  x: number;
  z: number;
  psi: number;
  /** for a big craft boarded at its side: the local x of the dock-facing float (see Seaplane.boardAt) */
  boardSide?: number;
  /** the fittings the float grows for this berth: an aircraft's two cleats and outer mooring buoy,
   *  a boat's two cleats, or nothing. Default: by which side of the float the berth is on */
  tie?: 'aircraft' | 'boat' | 'none';
}

/** what every craft is given each frame */
export interface CraftContext {
  /** Tidewater's Input: keys.down('KeyW'), keys.hit('KeyC') */
  keys: { down(code: string): boolean; hit(code: string): boolean };
  /** the latest calibrated body signal, or null (none, or stale by more than 0.4 s) */
  signal: BodySignal | null;
  /** the latest landmark frame, in process only (for craft that turn posture into forces) */
  frame: { tsMs: number; world: LandmarkPoint[] | null; norm: LandmarkPoint[] | null } | null;
  /** seconds since the fleet was made */
  now: number;
  /** who is driving right now: set by the craft when it reads its input */
  source: 'keyboard' | 'body';
  /** the keyboard wins until this time (a craft sets it when a key is held) */
  keyboardUntil: number;
  /** legacy event list, drained by the arcade each frame into the bus (push { type, craft, … }) */
  events: Record<string, unknown>[];
  /** the bus itself, for a craft that publishes typed events directly */
  bus: Bus;
  /** sea floor height at a point (negative under water) */
  terrain(x: number, z: number): number;
  /** Tidewater's colliders (resolveCapsule, raycast) */
  colliders: { resolveCapsule(p: Vec3Like, radius: number, height: number, opts?: unknown): unknown };
  /** Tidewater's spray system, or undefined */
  spray?: { emit(pos: Vec3Like, vel: Vec3Like, count: number, size: number, kind: unknown, opts?: unknown): void };
  /** wind over the water, m/s */
  wind: { x: number; z: number };
  /** mean water height at the camera */
  waterH: number;
  /** the sea under this craft: height and surface normal (one water query per craft, a frame late) */
  water(craft: Craft): { h: number; nx: number; ny: number; nz: number };
}

export interface CraftHelp { title: string; lines: { move: string; does: string }[] }
export interface CraftCamera { dist: number; height: number; lookAhead: number; lookUp?: number; rise?: number; stiff?: number; follow?: number }
export interface CraftGauges { speedKnots?: number; throttle?: number; rpm?: number; heading?: number }
/** what the session counts: kind names a total ('row', 'fly', 'ride', …); `working` vouches for effort the craft measured itself */
export interface CraftSample { kind: string; x: number; y: number; z: number; speed: number; working?: boolean }

export interface Craft {
  readonly id: string;
  readonly name: string;
  /** 'row' | 'fly' | 'bird' | 'ride' | … : decides the pose model (row needs 'full') and how the wildlife sees the player */
  readonly kind: string;
  /** reach for boarding, metres from the hull (a swimmer gets two more) */
  boardRadius: number;
  /** half the length of hull that can be come alongside, either side of the boarding point (kernel/boarding.ts) */
  boardSpan?: number;
  /** how near the berth counts as home for stepping off (default 16 m) */
  homeRadius?: number;
  boardText?: string;
  leaveText?: string;
  /** the camera's field of view while aboard (default 58) */
  fov?: number;
  /** metres a second, for the harness and the read-outs */
  speed: number;

  /** every frame, for every craft: physics when `active`, riding the water at the berth when not */
  update(dt: number, ctx: CraftContext, active: boolean): void;
  pose(): CraftPose;
  velocity(out: Vec3Like): Vec3Like;
  camera(): CraftCamera;
  sample(): CraftSample;
  /** back on the berth, at rest */
  moor(): void;
  enter?(ctx: CraftContext): void;
  leave?(ctx: CraftContext): void;
  canLeave?(ctx: CraftContext): { ok: boolean; why?: string };
  help(): CraftHelp;
  /** Tidewater's own boat gauges (bottom left), filled by this craft */
  gauges?(): CraftGauges;
  /** rows of [label, value] for the `gauges` slot */
  readout?(): string[][];
  /** a word or two for the mode chip: 'rowing', 'on the step' */
  status(): string;
  /** how strongly Tidewater's wake follows this craft (0 = none); absent for craft that leave no wake */
  wakeScale?(): number;
  /** one line of advice for the moment, shown in the prompt */
  hint?(ctx: CraftContext): { key: string; text: string } | null;
  /** far from the float: a mark that shows the way home */
  homeMark?(): (V3 & { label: string }) | null;
  /** extra numbers for the harness (shown in window.__ARCADE.state().craft) */
  telemetry?(): Record<string, unknown>;
  /** a big craft's boarding point (the aircraft's dock-facing float) */
  boardAt?(out: Vec3Like): Vec3Like;
  /** body-input configuration while aboard (merged over the base) */
  bodyConfig?(): Record<string, unknown>;
}

/** what the arcade world gives a craft when it is made */
export interface CraftWorld {
  /** the host app (DolphinApp) */
  app: unknown;
  scene: { add(o: unknown): void };
  /** the village's materials (wood, hard): draw with these and no new pipeline is compiled */
  mats: Record<string, unknown>;
  /** every registered craft's berth, by id */
  berths: Record<string, Berth>;
  /** base URL for this app's public files, ending in a slash */
  baseUrl: string;
}

export interface CraftDef {
  id: string;
  kind: string;
  name: string;
  /** the chapter of the log in which this craft opens (0 = from the start). 02 The Current decides what a chapter means; ?open shows everything */
  chapter?: number;
  berth: Berth;
  /** lower numbers are built first; the loading text is shown before the group is built */
  order?: number;
  loadingText?: string;
  /** make the craft (and load what it needs); a craft that fails to load is left out with a warning */
  create(world: CraftWorld): Craft | Promise<Craft>;
}
