// What a monarch's player is told about the wind, in words they can act on without knowing the place (F031,
// 2026-12-25). Until then everything it said about the air was one row of its read-out ("Breeze 6.9 m/s · stronger than
// you: slack low down and behind things"), and under the game's default interface (07's Astra) the read-out is not
// drawn at all: a player there was told nothing. A pilot who read that row reached the flowers every time and then
// took 18 to 149 seconds to find the sheltered way home by going round the tower low until the figure fell; one who
// did not was carried past the flowers in three flights of four (docs/arcade/05-bird.md, "The ordinary player").
//
// Nothing of the air is changed here: the drift, the lee of plants and banks and the tower's wind shadow are what they
// were. This only SAYS what is so, through the two seams every interface draws:
//
//   the line (Craft.hint → the fleet's prompt → hud.prompt)   one short line, only while it applies:
//       within its aim of a flower or the rail     how to settle on it
//       in a breeze stronger than it is            where the wind is coming from as the player sees it, and what to
//                                                  do about it: fly low; low already, get behind the lighthouse
//       in the tower's slack air, under the rail   that this is the place to climb
//   the mark (Craft.homeMark → the kernel's `fleet:home` label, kept on the screen's edge when it is out of the picture)
//       on a breezy day near the lighthouse        "Sheltered side", low in the tower's lee, six and a half metres
//                                                  down the wind from its axis; and once the monarch is in that lee,
//                                                  "Rail", on the place on the rail most in the lee: the way home
//       far from home on any day                   "Lighthouse", on the place it lives
// In a calm near home nothing is said and nothing is marked: a flight that asks nothing is told nothing.
// Pure numbers and words: no engine, no DOM. test/arcade/bird/guide.ts; flown by a pilot who knows only these in bay.ts.

import type { Perch } from './flowers';
import { axisOf, type Placed } from './lighthouse';

/** a breeze over this carries a monarch whatever it does (it flies 4.8 m/s level), m/s */
export const STRONG_BREEZE = 4.6;
/** how far down the wind from the tower's axis the sheltered side is marked, and how high over the ground there, m */
export const LEE_FOOT_M = 6.5, LEE_FOOT_UP_M = 1.0;
/** the tower's lee, as the mark and the line take it: this far down the wind from the axis, this far to either side, m */
export const LEE_LANE = { from: 1.5, to: 11, half: 2.6 };
/** the sheltered side is marked within this of the tower; home is marked from this far away, m */
export const MARK_NEAR_M = 140, MARK_HOME_FROM_M = 60;
/** the wind's line is said to fly low from this height over the ground, m */
export const LOW_M = 2.0;

export type WindFrom = 'ahead' | 'behind' | 'the left' | 'the right';

/** Where a wind blowing toward (wx, wz) comes FROM, for a player looking along `viewYaw` (a heading: from +z toward +x). */
export function windFrom(wx: number, wz: number, viewYaw: number): WindFrom {
  const n = Math.hypot(wx, wz) || 1, fx = -wx / n, fz = -wz / n;
  // (ahead is (sin ψ, cos ψ); the right of a heading ψ is (−cos ψ, sin ψ))
  const ahead = fx * Math.sin(viewYaw) + fz * Math.cos(viewYaw), right = fx * -Math.cos(viewYaw) + fz * Math.sin(viewYaw);
  if (ahead > 0.707) return 'ahead';
  if (ahead < -0.707) return 'behind';
  return right > 0 ? 'the right' : 'the left';
}

export interface GuideIn {
  /** in the air (not at rest, not settling) */
  flying: boolean;
  x: number; y: number; z: number;
  /** the way the player is looking (the view's own heading), and its height over the ground or the sea, m */
  viewYaw: number; agl: number;
  /** the air where it is: its speed over the ground, and how much of the wind is being kept off it (0..1) */
  air: { x: number; z: number; shelter: number };
  /** the day's wind (the game's, ten metres up) */
  wind: { x: number; z: number };
  /** the lighthouse while it stands, the places on its rail, and where the monarch lives */
  lighthouse: Placed | null; rail: Perch[]; home: { x: number; y: number; z: number };
  ground(x: number, z: number): number;
  /** what it would settle on if its wings were drawn in now */
  reach: { on: Perch['on']; plant: string; dist: number } | null;
  /** how this player draws the wings in: a key's name ("Q"), or null for a body ("arms down") */
  settleKey: string | null;
}

export interface Guide {
  hint: { key: string; text: string } | null;
  mark: { x: number; y: number; z: number; label: string } | null;
  /** the read-out's Breeze row */
  breeze: string;
  /** for a pilot and for the harness: is it in the tower's lee, and is the breeze where it is stronger than it */
  inLee: boolean; strong: boolean;
}

/** the place on the rail most in the lee of a wind blowing toward (wx, wz) */
export function leeRail(rail: Perch[], axis: { x: number; z: number }, wx: number, wz: number): Perch | null {
  let best: Perch | null = null, most = -Infinity;
  for (const q of rail) { const d = (q.x - axis.x) * wx + (q.z - axis.z) * wz; if (d > most) { most = d; best = q; } }
  return best;
}

export function guide(g: GuideIn): Guide {
  const here = Math.hypot(g.air.x, g.air.z), day = Math.hypot(g.wind.x, g.wind.z);
  const sheltered = g.air.shelter > 0.3, strong = !sheltered && here > STRONG_BREEZE, breezy = day > STRONG_BREEZE;
  const L = g.lighthouse, A = L ? axisOf(L) : null;
  const off = A ? Math.hypot(g.x - A.x, g.z - A.z) : Infinity;
  const wx = day > 1e-6 ? g.wind.x / day : 0, wz = day > 1e-6 ? g.wind.z / day : 0;
  const along = A ? (g.x - A.x) * wx + (g.z - A.z) * wz : 0, across = A ? Math.abs(-(g.x - A.x) * wz + (g.z - A.z) * wx) : Infinity;
  const lee = L && A && breezy ? leeRail(g.rail, A, wx, wz) : null;
  const inLee = !!lee && along > LEE_LANE.from && along < LEE_LANE.to && across < LEE_LANE.half && g.y < lee.y + 1.5;
  const from = here > 0.5 ? windFrom(g.air.x, g.air.z, g.viewYaw) : null;
  const byTower = off < 40;

  // ---- the read-out's row (information, not a task)
  const breeze = `${here.toFixed(1)} m/s${from && here > 2 ? ` from ${from}` : ''}${sheltered ? ' (sheltered)' : strong ? ` · stronger than you: slack low down and behind ${byTower ? 'the lighthouse' : 'things'}` : ''}`;
  if (!g.flying) return { hint: null, mark: null, breeze, inLee, strong };

  // ---- the mark
  let mark: Guide['mark'] = null;
  if (lee && A && off < MARK_NEAR_M) {
    if (inLee) mark = { x: lee.x, y: lee.y, z: lee.z, label: 'Rail' };
    else { const fx = A.x + wx * LEE_FOOT_M, fz = A.z + wz * LEE_FOOT_M; mark = { x: fx, y: Math.max(g.ground(fx, fz), 0) + LEE_FOOT_UP_M, z: fz, label: 'Sheltered side' }; }
  } else if (Math.hypot(g.x - g.home.x, g.z - g.home.z) > MARK_HOME_FROM_M) {
    mark = { x: g.home.x, y: g.home.y, z: g.home.z, label: L ? 'Lighthouse' : 'Home' };
  }

  // ---- the line
  let hint: Guide['hint'] = null;
  if (g.reach) {
    const what = g.reach.on === 'lighthouse' ? 'the rail' : g.reach.on === 'ground' ? 'the ground' : `the ${g.reach.plant}`;
    hint = g.settleKey ? { key: g.settleKey, text: `${g.settleKey} to settle on ${what}` } : { key: '↓', text: `Arms down to settle on ${what}` };
  } else if (strong && from) {
    const where = from === 'ahead' ? 'Headwind' : from === 'behind' ? 'Wind from behind' : `Wind from ${from}`;
    hint = { key: '≈', text: g.agl > LOW_M ? `${where}, stronger than you: fly low` : `${where}, stronger than you: get behind ${byTower ? 'the lighthouse' : 'plants or a bank'}` };
  } else if (inLee && lee && g.y < lee.y - 1) {
    hint = { key: '↑', text: 'Slack air here: climb to the rail' };
  }
  return { hint, mark, breeze, inLee, strong };
}
