// How a monarch answers what it is asked, where that is the butterfly's own and not the shared flight core's:
// coming down. Pure numbers; the craft (Butterfly.ts) applies it to each frame's intent before the core flies it.
//
// Coming down (2026-12-22). Asked for its nose all the way down with its wings working, a monarch leaned forward
// and went on beating at full strength. Its beats carry 1.2 times its weight, so it hurried (5.4 m/s) and came
// down two metres a second through its air. Over the lighthouse's headland the air rises two metres a second on
// a sunny afternoon: a player holding "down" stayed up, and was carried off (08's flights of 2026-12-21, and the
// same flights flown without a page: docs/arcade/05-bird.md).
//
// A butterfly that means to come down eases its stroke, and to come down fast stops beating and draws its wings
// part of the way in: the stoop. So:
//   nose asked down to about seven tenths   as it was: it leans forward on working wings and hurries (5.1 to
//                                            5.3 m/s, coming down a half to one metre a second): how it makes
//                                            its way against a breeze when it has height to spend
//   from there to nineteen twentieths        the stroke is eased, from whole to a sixth: it comes down one to three
//                                            metres a second, still beating
//   all the way down                         the stoop: the beats stop and the wings are drawn half in. On half its
//                                            wing it comes down about four metres a second, still moving ahead at
//                                            four, still steered. Let go and the wings are open again in a wingbeat
//                                            and the next beat follows
// Nothing is added: no force, no speed. The half-drawn wing is the shared core's own (`spread`), flown by its own
// lift and drag. Wings drawn right in (Q, or the arms dropped) are still the fall they were, and still how it
// settles. [modelled: fliers that flap come down by easing the stroke, and fast by flexing or closing the wing;
// the shares are chosen]
//
// It does not stoop into the ground. Within a metre or so of the ground or the sea the stoop and the eased stroke
// both give way to working wings (whole again by a hand's width above it): a monarch held "down" all the way comes
// in on its wings as it always did, touches and is off again, and does not drop onto the grass at four metres a
// second with its wings half shut. [modelled: fliers pull out of a dive before the ground]
//
// The same holds for the S key and for an aim lowered. A BODY is left as it was: its lean dips and hurries it, and
// it drops by letting its arms fall, as it always has. (2026-12-22, afternoon: the morning's note here said a lean
// "reaches six tenths of a nose key". That was the route policy's seven degrees. Nine degrees of forward lean is all
// of the nose (body-input: twelve degrees is full scale), so an ordinary lean reached the stoop, and the stoop takes no
// beats: arms beating over a body leaning forward did nothing. A flight that stops answering its player's arms is
// worse than one that comes down slowly.)

import { clamp, smooth, type Flight, type Intent } from '../core/types';

/** from this much nose-down (0..1 of all there is) the stroke eases; by STOOP_FULL it has stopped and the wings are half in */
export const STOOP_FROM = 0.7, STOOP_FULL = 1.0;
/** how much of the stroke is left just before it stops */
export const EASE_LEAST = 0.15;
/** how much of the wing is still spread in the stoop */
export const STOOP_SPREAD = 0.5;

/** the stoop and the eased stroke are whole from this height over the surface, and gone by PULL_OUT_BY, m */
export const PULL_OUT_FROM = 1.2, PULL_OUT_BY = 0.3;

/** 0..1: how far toward the stoop a nose asked `pitch` (−1 all the way down … +1 up) is */
export function stoopFor(pitch: number): number {
  return clamp((clamp(-pitch, 0, 1) - STOOP_FROM) / (STOOP_FULL - STOOP_FROM), 0, 1);
}

/**
 * This frame's intent as the monarch means it, and the beats it has in hand (`s`): eased, or in the stoop let go.
 * `agl`: its height over the ground or the sea, m (not given: high up).
 */
export function manner(it: Intent, s: Flight, agl = Infinity): Intent {
  // (a nose held for the player by a course is a key's, whoever is flying: shared/course.ts)
  if (it.fold || (it.source === 'body' && !it.asked)) return it;
  const k = stoopFor(it.pitch) * clamp((agl - PULL_OUT_BY) / (PULL_OUT_FROM - PULL_OUT_BY), 0, 1);
  if (k <= 0) return it;
  if (k >= 0.9) {
    // the stoop: no new beat, the burst in hand let go, the wings half in
    if (s.beatsLeft > 0.4) s.beatsLeft = 0.4;
    return { ...it, spread: Math.min(it.spread, 1 - (1 - STOOP_SPREAD) * smooth(0.9, 1, k)), beats: 0, hold: 0, strength: 0 };
  }
  // the stroke eased (the burst in hand at once; the next gesture is given at what is asked then)
  const ease = 1 - (1 - EASE_LEAST) * (k / 0.9);
  if (s.beatsLeft > 0 && s.beatStrength > ease) s.beatStrength = ease;
  return { ...it, strength: it.strength * ease, hold: it.hold * ease };
}
