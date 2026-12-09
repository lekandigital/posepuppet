// The event framework — how the director runs the 30 to 120 second games inside an outing.
//
// An event is a card in the kernel's registry (kernel/registry.ts: EventCard): id, body, name,
// effort, seconds, usesLegs, needs, unit, and begin(ctx) / update(dt) / number() / end(). Every
// owner writes its own against that type and nothing more is required of it.
//
// The director also understands a few OPTIONAL extras on a card (OutingExtras below). A card that
// has none of them still runs: it is given a gate at a site that meets its `needs`, runs for a time
// inside its `seconds`, its number is shown and ticked for it, and its mark is the one end() returns.
// And the context it is handed is the kernel's EventContext plus more (OutingContext): a card that
// reads only random(), player() and calibration loses nothing.
//
// Who publishes what: if a card publishes its own event:tick / event:end, or sets its own big
// number, the director sees that and stays quiet; otherwise the director does both.

import type { EventCard, EventContext, Kernel } from '../kernel';
import type { Better, Mark } from '../progress/marks';
import type { CourseNeeds, Pt } from './bay';

/** where the player is, in full (the kernel's EventContext.player() gives x, y, z, kind, speed) */
export interface PlayerNow {
  x: number; y: number; z: number; kind: string; speed: number; yaw: number; depth: number; airborne: boolean;
  /** the player is in a body that asks nothing: a craft registered with chapter 0, open to everyone from
   *  the first minute (05's flying animals). The outing sets itself aside for them (Outing.aside). */
  free?: boolean;
}

/** A body that asks nothing: a craft registered with `chapter: 0` is open to every player from the
 *  first minute (05's flying animals), and while the player is one the director leaves them alone. */
export function isFreeBody(def: { chapter?: number } | null | undefined): boolean {
  return !!def && def.chapter === 0;
}

/** a swimmer the event may station (Luma, the pod) */
export interface Companion {
  /** put it here next frame, swimming this way at this speed (the director eases it there) */
  station(x: number, z: number, yaw: number, speed: number, depth?: number): void;
  /** hand it back to the director */
  release(): void;
  pose(): { x: number; y: number; z: number; yaw: number };
}

export interface OutingContext extends EventContext {
  /** how long the director means the event to run, seconds */
  seconds: number;
  /** the gate: where it starts and which way */
  site: { x: number; z: number; psi: number };
  /** its course from the gate (two or more points; a single spot repeated when it does not travel) */
  course: Pt[];
  /** the player's par for this event (null: none yet) and the two thresholds above "finished" */
  par: number | null;
  marks: [number, number] | null;
  /** the mark a number would earn now, against that par */
  markFor(n: number): Mark;
  /** the player's own easy cruising speed lately, metres a second */
  pace: number;
  now(): PlayerNow;
  kernel: Kernel;
  /** Luma and the pod, when the event wants company (null when they are not in this build) */
  luma: Companion | null;
  pod: Companion[];
  /** the humpback, when she is about */
  whale(): { x: number; y: number; z: number; yaw: number; speed: number } | null;
  /** depth of water at a point, metres */
  depthAt(x: number, z: number): number;
}

/** what a card MAY add for the director (all optional) */
export interface OutingExtras {
  /** which way is better for its number (default 'higher') */
  better?: Better;
  /** what it asks of the water, given how long it will run and the player's pace */
  course?(seconds: number, pace: number): CourseNeeds;
  /** it is over before its time is up (the last gate threaded, the line crossed) */
  done?(): boolean;
  /** one line while it runs, in the world's words */
  cue?(): string | null;
  /** a starting par from the player's calibration and pace, before they have results of their own */
  par0?(seconds: number, pace: number): number | null;
  /** what Luma does before its gate to show it */
  demo?: 'pace' | 'dive' | 'leap' | 'weave' | 'none';
  /** it may be an outing's peak (default: anything steady or hard) */
  peak?: boolean;
  /** offered only when asked for by name (the monthly lighthouse run) */
  special?: boolean;
  /** how it is accepted: through a gate (default), or by coming near something that moves */
  accept?: 'gate' | 'near';
  /** for accept 'near': where that thing is now (null: not about, the event is passed over) */
  target?(): Pt | null;
  /** it was left before the end (the player swam away): tidy up. end() is not called */
  abandon?(): void;
  /** a stand-in registered by the director until the event's owner lands its own card */
  standIn?: boolean;
  /** how the number reads: a formatter for the number slot (default: one decimal, or whole seconds) */
  format?(n: number): string;
  /** the finished run is kept to swim beside next time. Only for a course that is the same every time (the monthly lighthouse run): the day's other events are laid afresh each day, and a ghost from another day would swim somewhere else */
  ghost?: boolean;
  /** the sea it suits: 'calm' is offered only while the world says the sea is calm (suitsTheSea below);
   *  'any', or nothing, is offered in any sea. (03's request of 2026-12-09: a shell ships water in the open bay's default sea.) */
  conditions?: 'calm' | 'any';
}

export type OutingEvent = EventCard & OutingExtras;

/** The swell (0 calm … 1 a long swell, as `world:weather` gives it and as the calendar's day has it:
 *  an ordinary day is 0.15 to 0.5, a long swell 0.75 and up) at or under which the sea is calm enough
 *  for a card that asks for calm: a little under half of the ordinary days. */
export const CALM_SWELL = 0.3;

/** Whether a card may be offered in this sea. `swell` is what the world last published on
 *  `world:weather`, and null while it has said nothing: then every card is offered, because until 08
 *  publishes it the director's day is only words and the sea is the vendored default whatever the day. */
export function suitsTheSea(card: { conditions?: 'calm' | 'any' }, swell: number | null): boolean {
  return card.conditions !== 'calm' || swell === null || swell <= CALM_SWELL;
}

/** The director's cue line lies under Tidewater's prompt pill in the default interface. It is covered
 *  when the pill holds a prompt that is not the director's own mirror of that line (`ownKey`). */
export function cueCoveredBy(prompt: { key?: string; text?: string } | null | undefined, ownKey: string): boolean {
  return !!prompt && !!prompt.text && prompt.key !== ownKey;
}

/** How often an outing brings another body in (never a dip). On a day the world says is calm, with a
 *  card on offer that asks for calm, more often: a calm day is a day for boats. */
export function otherBodyChance(length: 'dip' | 'swim' | 'voyage', calmDay: boolean): number {
  return length === 'voyage' ? (calmDay ? 0.9 : 0.75) : length === 'swim' ? (calmDay ? 0.6 : 0.35) : 0;
}

export const better = (c: OutingEvent): Better => c.better ?? 'higher';

/** what a card asks of the water: its own course() when it has one, else from its `needs` */
export function courseNeeds(c: OutingEvent, seconds: number, pace: number): CourseNeeds {
  if (c.course) return c.course(seconds, pace);
  const n = c.needs ?? {};
  return { room: n.room, depth: n.depth, at: n.place };
}

export function formatNumber(c: OutingEvent, n: number): string {
  if (c.format) return c.format(n);
  if (!Number.isFinite(n)) return '—';
  return c.unit === 's' || c.unit === 'passes' || Math.abs(n) >= 100 ? String(Math.round(n)) : n.toFixed(1);
}

/** the lesser part of the registry's card that the composer needs */
export function choiceOf(c: OutingEvent): { id: string; name: string; body: string; effort: 'easy' | 'steady' | 'hard'; seconds: [number, number]; usesLegs: boolean; unit: string; peak?: boolean; special?: boolean } {
  return { id: c.id, name: c.name, body: c.body, effort: c.effort, seconds: c.seconds, usesLegs: c.usesLegs, unit: c.unit, peak: c.peak, special: c.special };
}

// ------------------------------------------------------------------ gates

export interface Gate { x: number; z: number; psi: number; width: number }

/** Which side of a gate's line a point is on (+ = beyond it, in the direction of travel), and how
 *  far to the side of its middle. */
export function gateFrame(g: Gate, p: Pt): { ahead: number; side: number } {
  const fx = Math.sin(g.psi), fz = Math.cos(g.psi);
  const dx = p.x - g.x, dz = p.z - g.z;
  return { ahead: dx * fx + dz * fz, side: dx * fz - dz * fx };
}

export type Crossing = 'none' | 'through' | 'past';

/** Did the player cross the gate's line between the last frame and this one. 'through': between the
 *  posts, in either direction (a rowed boat turns in a wide arc and may come to her gate from beyond
 *  it). 'past': outside them going forward, and close by: within `reach` metres of the gate's middle
 *  (by default twelve metres beyond the post). Further off than that it is not passing the gate, it is
 *  moving about: at 45 m, as first written, a boat rounding the end of the float had "passed" a gate
 *  she had not yet turned toward, and a way that crossed a gate's line off to one side "declined" it
 *  for a swimmer who was following the light (both played 2026-12-09). */
export function crossing(g: Gate, prev: Pt, now: Pt, reach = g.width / 2 + 12): Crossing {
  const a = gateFrame(g, prev), b = gateFrame(g, now);
  if ((a.ahead < 0) === (b.ahead < 0)) return 'none';
  const k = a.ahead / (a.ahead - b.ahead);
  const side = Math.abs(a.side + (b.side - a.side) * k);
  if (side <= g.width / 2 + 0.6) return 'through';
  return a.ahead < 0 && side <= reach ? 'past' : 'none';
}
