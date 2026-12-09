// A player with keys taking the butterfly to a point, and a flight flown that way without a page.
// The rule is the one tools/playtest/policies/bird-keys.mjs flies by in the real page (kept the same
// by hand: a policy file cannot import this). Keys are all or nothing: turn −1 / 0 / 1, nose −1 / 0 / 1,
// Space held or not, Q held or not.
import { Air } from '../../../src/arcade/craft/bird/core/air';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { canopyShelter } from '../../../src/arcade/craft/bird/butterfly/plants';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Intent, type Species } from '../../../src/arcade/craft/bird/core/types';

export const REACH = 1.1; // butterfly/Butterfly.ts

export interface Seen { x: number; y: number; z: number; psi: number; vx: number; vz: number; agl: number }
export interface Point { x: number; y: number; z: number }

/**
 * What a player with keys does to reach a point. `vx`, `vz`: its speed over the ground, which is
 * what a player sees.
 *   - within reach: draw the wings in (it settles)
 *   - well above it: come down to its height first. Far off: nose down with the wings working (it
 *     comes down two metres a second and still makes its way). Over it: nose down, wings still,
 *     round and round (a spiral a metre or two wide)
 *   - far: hurry, a little above it; if the wind is stopping it, low over the ground where the wind is slack
 *   - near: come on at a walking pace; closing too fast, lean back on the wingbeats; being carried
 *     off, level and beat on
 */
export function keysToward(b: Seen, P: Point): Partial<Intent> & { settle: boolean } {
  const d = Math.hypot(P.x - b.x, P.z - b.z), dy = b.y - P.y;
  const e = wrapPi(Math.atan2(P.x - b.x, P.z - b.z) - b.psi);
  const turn = e < -0.15 ? 1 : e > 0.15 ? -1 : 0; // a right turn lowers the heading
  const settle = Math.hypot(d, dy) < 0.85 * REACH;
  if (settle) return { turn, fold: true, spread: 0, settle };
  if (b.agl < 0.12) return { turn, pitch: 1, hold: 1, settle };                         // never into the ground
  // how fast it is closing on the flower over the ground (the wind is in this: it is what the eye sees)
  const closing = d > 1e-3 ? (b.vx * (P.x - b.x) + b.vz * (P.z - b.z)) / d : 0;
  if (dy > 1.3) {
    // too high: down first
    if (d > 2.5) return { turn, pitch: -1, hold: closing > 3 ? 0 : 1, settle };
    return { turn, pitch: -1, hold: closing < -0.5 ? 1 : 0, settle };
  }
  if (d > 2.5) {
    // making no way against the wind: down to within a hand or two of the ground, where it is slack, and on from there
    if (closing < 1 && d > 4) return { turn, pitch: b.agl > 0.9 ? -1 : b.agl < 0.4 ? 1 : 0, hold: 1, settle };
    const want = P.y + 0.4;
    return { turn, pitch: b.y < want ? (closing < 1 ? 0 : 1) : 0, hold: 1, settle };
  }
  const want = P.y + 0.15, high = b.y > want + 0.35;
  const pitch = closing > 1.4 ? 1 : closing < 0.5 ? (b.y < want ? 0 : -1) : b.y < want ? 1 : 0;
  return { turn, pitch, hold: high && closing > 0.5 ? 0 : 1, settle };
}

export interface Garden { /** share of the ground under plants, 0..1 */ c: number; /** how tall they stand, m */ h: number }

/**
 * One flight to a point over flat ground at 0.5 m, in the wind given, in a garden (butterfly/plants.ts's
 * canopy: `c` of the ground under plants `h` tall). The player looks ten times a second.
 * Returns whether it came within reach with its wings drawn in, when, and how fast it was going.
 */
export function approach(sp: Species, seed: number, P: Point, wind: { x: number; z: number }, garden: Garden, start = { x: 0, y: 2.0, z: 0, psi: 0 }, seconds = 45): { ok: boolean; t: number; far: number; v: number; top: number } {
  const G = 0.5;
  const air = new Air({
    ground: () => G, wind: () => wind, sun: () => 0.8, thermals: [],
    shelter: (_x, y) => canopyShelter(y - G, garden.c, garden.h),
  }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed });
  const s = newFlight(start.x, start.y + G, start.z, start.psi), tr = trimOf(sp, wingOf(sp, 1, 0));
  s.vz = tr.v * Math.cos(start.psi); s.vx = tr.v * Math.sin(start.psi); s.theta = tr.theta;
  const rand = seeded(seed), a = stillAir();
  let it: Partial<Intent> & { settle?: boolean } = {}, far = 0, top = 0;
  for (let i = 0; i < 60 * seconds; i++) {
    const t = i / 60;
    air.sample(s.x, s.y, s.z, t, a);
    if (i % 6 === 0) it = keysToward({ x: s.x, y: s.y, z: s.z, psi: s.psi, vx: s.vx, vz: s.vz, agl: s.y - G }, P);
    if (it.settle) return { ok: true, t, far, v: Math.hypot(s.vx, s.vy, s.vz), top };
    flightStep(sp, s, { ...noIntent(), ...it }, a, 1 / 60, rand);
    if (s.y < G + 0.02) { s.y = G + 0.02; s.vy = Math.max(s.vy, 0.35); } // a touch of the ground with the wings working
    far = Math.max(far, Math.hypot(P.x - s.x, P.z - s.z)); top = Math.max(top, s.y - G);
  }
  return { ok: false, t: seconds, far, v: 0, top };
}
