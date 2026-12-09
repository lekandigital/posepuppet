// A player with keys taking the butterfly to a point, and a flight flown that way without a page.
// The rule is the one tools/playtest/policies/bird-keys.mjs flies by in the real page (kept the same
// by hand: a policy file cannot import this). Keys are all or nothing: turn −1 / 0 / 1, nose −1 / 0 / 1,
// Space held or not, Q held or not.
import { Air } from '../../../src/arcade/craft/bird/core/air';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { canopyShelter } from '../../../src/arcade/craft/bird/butterfly/plants';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { newFlight, seeded, stillAir, wrapPi, type Species } from '../../../src/arcade/craft/bird/core/types';

import { REACH, AIM, OVER, DROP, inAim } from '../../../src/arcade/craft/bird/butterfly/flowers';

export { REACH, AIM };
/** how nearly ahead a flower must look before a player trusts it (30 degrees; the game allows 35) */
const AIM_SURE = Math.cos((30 * Math.PI) / 180);
const KEY_BEAT_HZ = 2.2; // butterfly/Butterfly.ts keyBeatHz(): a held Space

export interface Seen { x: number; y: number; z: number; psi: number; vx: number; vz: number; agl: number }
export interface Point { x: number; y: number; z: number }

/** what the player remembers between looks: going round again after passing it */
export interface Mem { away?: boolean }

/**
 * The keys a player holds to reach a point. `vx`, `vz`: its speed over the ground, which is
 * what a player sees.
 *   - within its aim (beside the flower, over it, or flying at it from under three metres: what the
 *     read-out's Flower row shows): draw the wings in. The animal does the rest
 *   - hold the flower's own height: nose down when above it, up when below (with the wings working
 *     it comes down two metres a second and still makes its way)
 *   - having passed it (it is abeam or behind, and near): straight on until there is room, then
 *     round and at it again. Turning hard beside it only circles it
 *   - far off and making no way against the wind: low over the ground, where the wind is slack
 */
export function keysToward(b: Seen, P: Point, mem: Mem = {}): { keys: string[]; settle: boolean } {
  const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, d3 = Math.hypot(d, dy);
  const fx = Math.sin(b.psi), fz = Math.cos(b.psi);
  const e = wrapPi(Math.atan2(dx, dz) - b.psi);
  const toward = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;                                // 1 dead ahead … −1 behind, over the ground
  const turn: string[] = e < -0.15 ? ['KeyD'] : e > 0.15 ? ['KeyA'] : [];               // a right turn lowers the heading
  // within its aim, with a margin on each figure
  const settle = d3 < 0.85 * REACH || (d < 0.8 * OVER && dy > 0 && dy < 0.9 * DROP) || (d3 < 0.9 * AIM && (dx * fx + dz * fz) / Math.max(d3, 1e-3) > AIM_SURE);
  if (settle) return { keys: [...turn, 'KeyQ'], settle };
  if (b.agl < 0.12) return { keys: [...turn, 'KeyW', 'Space'], settle };                 // never into the ground
  if (!mem.away && d < 2.5 && toward < 0.2) mem.away = true;
  else if (mem.away && (d > 4.5 || toward > 0.8)) mem.away = false;
  const keys = mem.away ? [] : turn;
  // how fast it is closing on the flower over the ground (the wind is in this: it is what the eye sees)
  const closing = d > 1e-3 ? (b.vx * dx + b.vz * dz) / d : 0;
  let pitch = 0;
  // making no way against the wind: down to within a hand or two of the ground, where it is slack, and on from there
  if (!mem.away && closing < 1 && d > 6 && Math.abs(e) < 0.5) pitch = b.agl > 0.9 ? -1 : b.agl < 0.4 ? 1 : 0;
  else pitch = dy > 0.35 ? -1 : dy < -0.15 ? 1 : 0;
  if (pitch > 0) keys.push('KeyW'); else if (pitch < 0) keys.push('KeyS');
  keys.push('Space');
  return { keys, settle };
}

/** how often the player decides, and how old what they act on is, seconds */
export interface Player { every: number; lag: number }
/** a quick hand: ten decisions a second on what is there now */
export const QUICK: Player = { every: 0.1, lag: 0 };
/** a person: a decision every fifth of a second on what was there a quarter of a second ago */
export const PERSON: Player = { every: 0.2, lag: 0.25 };

export interface Garden { /** share of the ground under plants, 0..1 */ c: number; /** how tall they stand, m */ h: number }

/**
 * One flight to a point over flat ground at 0.5 m, in the wind given, in a garden (butterfly/plants.ts's
 * canopy: `c` of the ground under plants `h` tall). The player looks ten times a second.
 * Returns whether it came within reach with its wings drawn in, when, and how fast it was going.
 */
export function approach(sp: Species, seed: number, P: Point, wind: { x: number; z: number }, garden: Garden, start = { x: 0, y: 2.0, z: 0, psi: 0 }, seconds = 45, player: Player = QUICK): { ok: boolean; t: number; far: number; v: number; top: number } {
  const G = 0.5;
  const air = new Air({
    ground: () => G, wind: () => wind, sun: () => 0.8, thermals: [],
    shelter: (_x, y) => canopyShelter(y - G, garden.c, garden.h),
  }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed });
  const s = newFlight(start.x, start.y + G, start.z, start.psi), tr = trimOf(sp, wingOf(sp, 1, 0));
  s.vz = tr.v * Math.cos(start.psi); s.vx = tr.v * Math.sin(start.psi); s.theta = tr.theta;
  const rand = seeded(seed), a = stillAir();
  let far = 0, top = 0, settle = false;
  const seen: Seen[] = [], mem: Mem = {};
  // the keys go through the game's own reader, as they do in the page (a held Space is the species' own rhythm of beats)
  const reader = new IntentReader(), held = new Set<string>(), was = new Set<string>();
  const keys = { down: (c: string) => held.has(c), hit: (c: string) => held.has(c) && !was.has(c) };
  for (let i = 0; i < 60 * seconds; i++) {
    const t = i / 60;
    air.sample(s.x, s.y, s.z, t, a);
    // what the player sees is `player.lag` old; they decide every `player.every`
    seen.push({ x: s.x, y: s.y, z: s.z, psi: s.psi, vx: s.vx, vz: s.vz, agl: s.y - G });
    if (i % Math.max(1, Math.round(player.every * 60)) === 0) {
      const k = keysToward(seen[Math.max(0, seen.length - 1 - Math.round(player.lag * 60))], P, mem);
      held.clear(); for (const c of k.keys) held.add(c); settle = k.settle;
    }
    // (the wings drawn in: the game settles it if a flower is within reach of where it IS)
    if (settle && inAim(P.x - s.x, P.y - s.y, P.z - s.z, Math.sin(s.psi), Math.cos(s.psi))) return { ok: true, t, far, v: Math.hypot(s.vx, s.vy, s.vz), top };
    const it = reader.read(keys, null, t, 1 / 60, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: KEY_BEAT_HZ });
    was.clear(); for (const c of held) was.add(c);
    flightStep(sp, s, it, a, 1 / 60, rand);
    if (s.y < G + 0.02) { s.y = G + 0.02; s.vy = Math.max(s.vy, 0.35); } // a touch of the ground with the wings working
    far = Math.max(far, Math.hypot(P.x - s.x, P.z - s.z)); top = Math.max(top, s.y - G);
  }
  return { ok: false, t: seconds, far, v: 0, top };
}
