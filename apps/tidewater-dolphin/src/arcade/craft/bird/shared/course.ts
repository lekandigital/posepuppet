// A course held for the player: the animals' side of a control on the screen that says "Climb" or "come down"
// (07 Glass: Astra's Climb and Skim, which did nothing for an animal until 2026-12-25 because there was no way to ask
// one from outside). It is narrow on purpose:
//
//   ask('climb')     the animal does for the player what its own keys do when a hand holds "nose up" and the beat key:
//                    the monarch climbs on working wings as its W key climbs (a little over half of the nose-up there
//                    is, so it still makes way); the Pteranodon beats, flat out, for as long as the course lasts and its
//                    strength does. At rest it is "lift off": the push the animal's own launch begins with, then the climb.
//   ask('descend')   what a hand holding "nose down" does: the monarch stoops as its S key stoops it and, about a
//                    metre and a half above the ground or the sea, flies level there on working wings for what is left of
//                    its time (a skim: low down is where a breeze is slack). The Pteranodon cannot hold its height by
//                    beating: it lowers its nose, glides down, and lets go eight metres up.
//   release()        let go: the next frame is the player's own again, and nothing jumps.
//
// Nothing is added to the flight: no force, no speed, no height. A course writes the same two numbers of the player's
// intent that a key or a lean writes (`pitch`, and the beat a held key gives), and the flight core flies them with the
// animal's own lift, drag, strength and stall. So every limit of the species still holds: a tired Pteranodon is
// refused a climb and a climb ends when its strength is nearly spent; a monarch asked down in rising air comes down
// only as fast as eased wings can.
//
// It can always be taken back, and is, without being asked:
//   - by the player: a nose key, the wings drawn in, the flare; on the way down, a beat (a go-around); the mouse moved
//     up or down under Mouse Aim; a body leaning a quarter of the way further forward or back than it was;
//   - by the game: its time is up; it has arrived (low enough); it is spent; it has landed; a card that holds the bay
//     is open; the animal has been left, sent home, or another body taken.
// Turning stays the player's throughout: a lean, A and D, or the aim still steer while it climbs or comes down.
// Pure numbers: no engine, no DOM.

import type { Intent } from '../core/types';

export type CourseKind = 'climb' | 'descend';
/** why a course is over */
export type CourseEnd = 'released' | 'player' | 'time' | 'reached' | 'spent' | 'landed' | 'paused' | 'left' | 'home';

/** how one species flies a course (its own figures: pteranodon/Pteranodon.ts, butterfly/Butterfly.ts) */
export interface CourseLaw {
  /** the nose held for the player, −1..1, as its own key would give it (null: the nose stays the player's) */
  nose: number | null;
  /** the wings beat for the player at the animal's own key rhythm */
  beat: boolean;
  /** how long it is held when nobody lets go, s */
  seconds: number;
  /** a species with a reserve: the least strength a climb may begin on, and where it stops */
  reserveToBegin?: number; reserveToStop?: number;
  /** a descent has arrived this far above the ground or the sea, m */
  floorM?: number;
  /** having arrived, it stays there on working wings for what is left of its time (an animal that can hold its
   *  height by beating: the monarch skims). Absent: it lets go on arriving (one that cannot: the Pteranodon) */
  stay?: boolean;
}

export interface Course {
  kind: CourseKind;
  law: CourseLaw;
  /** seconds held so far, and at most */
  t: number; of: number;
  /** when the last beat was given for the player (the craft's clock) */
  beatT: number;
  /** a body's lean when it was asked (null until the first frame flown by a body) */
  lean0: number | null;
  /** how far the hand has moved the aim up or down since, counts */
  mouseY: number;
  /** it began at rest and the launch has been asked */
  lifting: boolean;
  /** it has been in the air while this course was held; seconds at rest since it was asked */
  flown: boolean; restT: number;
  /** a descent that stays has arrived, and is holding its height */
  arrived: boolean;
}

export const newCourse = (kind: CourseKind, law: CourseLaw, seconds?: number): Course => ({
  kind, law, t: 0, of: Math.min(Math.max(seconds ?? law.seconds, 0.5), 60), beatT: -10, lean0: null, mouseY: 0, lifting: false, flown: false, restT: 0, arrived: false,
});

/** how far the mouse may move the aim up or down before the hand has taken the nose back, counts (about four degrees) */
export const MOUSE_TAKES_BACK = 30;
/** how much further forward or back a body must lean than it was when the course was asked, of the whole nose */
export const LEAN_TAKES_BACK = 0.25;
/** the push a climb asked at rest begins with (the animal's own launch: a vault, a lift-off), 0..1 */
export const LIFT_OFF_PUSH = 0.85;
/** how long a climb asked at rest waits for the animal to leave what it is on before giving up, s */
export const LIFT_OFF_WAIT_S = 2.5;

/** what the player's own hands are doing this frame, as far as a course cares */
export interface Hands {
  /** a nose key is down; the wings-in key is down; the flare key is down; the beat key was pressed this frame */
  nose: boolean; tuck: boolean; flare: boolean; beatHit: boolean;
  /** Mouse Aim is steering, and how far the hand moved it up or down this frame, counts */
  aimOn: boolean; aimDy: number;
}

/** Has the player taken it back this frame? `it`: the intent as read from the player (before the course writes it). */
export function takenBack(c: Course, it: Intent, h: Hands): boolean {
  if (h.nose || h.tuck || h.flare) return true;
  // a beat on the way down is a go-around, and it is the player's to make
  if (c.kind === 'descend' && (h.beatHit || (it.source === 'body' && it.beats > 0))) return true;
  if (h.aimOn) { c.mouseY += Math.abs(h.aimDy); if (c.mouseY > MOUSE_TAKES_BACK) return true; }
  if (it.source === 'body') {
    if (c.lean0 === null) c.lean0 = it.pitch;
    if (Math.abs(it.pitch - c.lean0) > LEAN_TAKES_BACK) return true;
    if (it.flare > 0.5) return true;
  }
  return false;
}

/**
 * Write this frame's intent as the course flies it (in place). `now`: the craft's clock, s; `beatHz`: the animal's
 * own rhythm for a held beat key; `grounded`: it is at rest on something.
 */
export function flyCourse(c: Course, it: Intent, now: number, beatHz: number, grounded: boolean): void {
  const L = c.law;
  it.asked = true;
  if (grounded) {
    // at rest a climb is "lift off": the animal's own launch, asked once and waited for
    // (asked every frame until it has left what it is on: a monarch that has only just settled waits a moment, a
    // Pteranodon afloat waits for its strength)
    if (c.kind === 'climb') { c.lifting = true; it.vault = Math.max(it.vault, LIFT_OFF_PUSH); it.beats = Math.max(it.beats, 1); it.strength = Math.max(it.strength, LIFT_OFF_PUSH); }
    return;
  }
  // (arrived and staying: the nose is whatever holds its height, which the animal gives: FlyingAnimal.levelNose)
  if (L.nose !== null && !c.arrived) it.pitch = c.kind === 'climb' ? Math.max(it.pitch, L.nose) : Math.min(it.pitch, L.nose);
  // the wings are held out for the player while it lasts (a body's arms hanging at the sides are not "draw them in")
  it.fold = false; it.spread = Math.max(it.spread, 0.9);
  if (L.beat) {
    it.hold = 1;
    if (now - c.beatT >= 1 / Math.max(beatHz, 0.2)) { it.beats = Math.max(it.beats, 1); it.strength = 1; c.beatT = now; }
  }
}

/**
 * Is it over by the animal's own state? `agl`: height over the ground or the sea, m; `reserve`: 0..1 flat-out
 * strength left; `mode`: 'rest' (on something), 'landing' (coming to rest), or 'air' (anything else: flying, launching).
 */
export function courseOver(c: Course, dt: number, mode: 'rest' | 'landing' | 'air', agl: number, reserve: number): CourseEnd | null {
  c.t += dt;
  if (mode === 'air') c.flown = true;
  if (mode === 'landing') return 'landed';
  if (mode === 'rest') {
    if (c.flown) return 'landed';
    c.restT += dt;
    // (it was asked to lift off and could not: no strength for it, or nothing to push from)
    return c.kind !== 'climb' || c.restT > LIFT_OFF_WAIT_S ? 'spent' : null;
  }
  if (c.t >= c.of) return 'time';
  const L = c.law;
  if (c.kind === 'climb' && L.reserveToStop !== undefined && reserve <= L.reserveToStop) return 'spent';
  if (c.kind === 'descend' && L.floorM !== undefined && agl <= L.floorM) { if (!L.stay) return 'reached'; c.arrived = true; }
  return null;
}

/** may a course begin? (`why` is a line a player can be shown) */
export function mayBegin(kind: CourseKind, law: CourseLaw, grounded: boolean, reserve: number): { ok: boolean; why?: string } {
  if (kind === 'descend' && grounded) return { ok: false, why: 'It is at rest' };
  if (kind === 'climb' && law.reserveToBegin !== undefined && reserve < law.reserveToBegin) return { ok: false, why: 'It is getting its strength back' };
  return { ok: true };
}
