// The lighthouse as somewhere a butterfly lives (Lekan, 2026-12-20: "take off from the lighthouse
// into open air"). The headland lighthouse is one of the scenery additions (src/additions/
// SceneryAdditions.js: model `lighthouse`, placed by `_placeHeadland`, marked `solid: false`: nothing
// in the game collides with it). Nothing there is changed. This file knows one thing about the
// model: where the handrail of its gallery is, in the model's own frame, read off
// public/models/additions/lighthouse.glb and held to that file by test/arcade/bird/lighthouse.ts.
//
// The gallery: a walkway round the lantern, its deck 13.32 m above the model's base and 2.7 m out
// from the tower's axis, and outside the deck's edge a handrail: a ring 2.83 to 2.88 m out whose top
// is 14.15 m up, carried on eight posts. Inside the rail are seventy centimetres of open walkway and
// then the lantern's glass (2.0 m out); the lantern's roof overhangs three metres above. Outside the
// rail is open air, except toward the keeper's house, whose roof lies six metres below.
// A butterfly sits on the rail midway between two posts, facing out: its feet on the rail's top, its
// wings along the rail, the chase camera over the walkway behind it.
//
// Pure numbers: the placed record comes from the scenery's own manifest (the same record the
// Places list reads), so the perches are where the lighthouse is in whichever world was built.

import type { Perch } from './flowers';

/** the gallery rail, in the model's frame (metres; y up; bearings from +z toward +x) */
export const RAIL = {
  /** the tower's axis */
  axisX: -3.812, axisZ: -0.008,
  /** the middle of the rail's top (it is 5 cm wide and falls 3 cm from its inner edge to its outer) */
  y: 14.152, r: 2.855,
  /** the places on it: midway between each pair of its eight posts */
  sides: 8,
  /** the deck behind it and how far out the deck reaches; where the lantern's glass stands; its roof's eave */
  deckY: 13.32, deckR: 2.7, glassR: 2.03, eaveR: 2.3, eaveY: 17.2,
  /** the place that looks out over the keeper's house (toward the model's +x) */
  houseSide: 2,
} as const;

/** the lighthouse as the scenery placed it */
export interface Placed { x: number; y: number; z: number; yaw: number; s: number }

/** as much of the scenery additions as is read (src/additions/SceneryAdditions.js) */
export interface AdditionsLike {
  enabled?: Record<string, boolean>;
  manifest(): { records?: unknown[] } | unknown[];
}

/**
 * Where the lighthouse stands, or null: no additions in this build, the headland switched off (it is
 * one of the scenery's categories and a player can hide it), or no site found for it in this world.
 */
export function lighthousePlaced(additions: AdditionsLike | null | undefined): Placed | null {
  if (!additions || typeof additions.manifest !== 'function') return null;
  if (additions.enabled && additions.enabled.headland === false) return null;
  let m: { records?: unknown[] } | unknown[];
  try { m = additions.manifest(); } catch { return null; }
  const records = (Array.isArray(m) ? m : m.records ?? []) as { asset?: string; position?: number[]; rotationYXZ?: number[]; scale?: number[] }[];
  const r = records.find((x) => x && x.asset === 'lighthouse' && Array.isArray(x.position));
  if (!r || !r.position) return null;
  const rot = r.rotationYXZ ?? [0, 0, 0];
  // (the record's rotation is yaw, pitch, roll; the lighthouse is placed upright)
  if (Math.abs(rot[1] ?? 0) > 1e-3 || Math.abs(rot[2] ?? 0) > 1e-3) return null;
  return { x: r.position[0], y: r.position[1], z: r.position[2], yaw: rot[0] ?? 0, s: r.scale ? r.scale[1] ?? 1 : 1 };
}

/** a point of the model in the world: the instance transform the scenery uses (turn about y by yaw, scale) */
export function toWorld(p: Placed, lx: number, ly: number, lz: number): { x: number; y: number; z: number } {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return { x: p.x + (lx * c + lz * s) * p.s, y: p.y + ly * p.s, z: p.z + (-lx * s + lz * c) * p.s };
}

/** the eight places on the rail, each the middle of a side, facing out */
export function railPerches(p: Placed): Perch[] {
  const out: Perch[] = [];
  for (let k = 0; k < RAIL.sides; k++) {
    const beta = (k / RAIL.sides) * Math.PI * 2;
    const w = toWorld(p, RAIL.axisX + Math.sin(beta) * RAIL.r, RAIL.y, RAIL.axisZ + Math.cos(beta) * RAIL.r);
    // (a bearing of the model becomes that bearing plus the yaw in the world)
    out.push({ x: w.x, y: w.y, z: w.z, psi: Math.atan2(Math.sin(beta + p.yaw), Math.cos(beta + p.yaw)), tilt: 0, on: 'lighthouse', plant: 'lighthouse rail', plantIndex: k });
  }
  return out;
}

/**
 * The side of the rail it lives on: the one that looks most nearly toward `toward` (the flowers it
 * would fly down to), never the side over the keeper's house. With nowhere to look toward, the side
 * opposite the house.
 */
export function homeSide(perches: Perch[], toward: { x: number; z: number } | null): Perch {
  let best = perches[(RAIL.houseSide + RAIL.sides / 2) % RAIL.sides], bestScore = -Infinity;
  if (!toward) return best;
  for (const q of perches) {
    if (q.plantIndex === RAIL.houseSide) continue;
    const d = Math.hypot(toward.x - q.x, toward.z - q.z) || 1;
    const score = (Math.sin(q.psi) * (toward.x - q.x) + Math.cos(q.psi) * (toward.z - q.z)) / d;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

/** the flowers nearest the lighthouse (what it would fly down to): the middle of the nearest plant's, or null */
export function nearestFlowers(flowers: { x: number; y: number; z: number }[], p: Placed, within = 600): { x: number; y: number; z: number; d: number } | null {
  const a = axisOf(p);
  let best: { x: number; y: number; z: number; d: number } | null = null;
  for (const f of flowers) { const d = Math.hypot(f.x - a.x, f.z - a.z); if (d <= within && (!best || d < best.d)) best = { x: f.x, y: f.y, z: f.z, d }; }
  return best;
}

/**
 * Where a butterfly lives while the lighthouse stands: the rail's perches (to add to what it can settle
 * on), and the side it sits on. Kept by the caller for as long as the lighthouse is where it was.
 */
export function lighthouseHome(flowers: { x: number; y: number; z: number }[], p: Placed): { rail: Perch[]; perch: Perch; toward: { x: number; y: number; z: number; d: number } | null } {
  const rail = railPerches(p), toward = nearestFlowers(flowers, p);
  return { rail, perch: homeSide(rail, toward), toward };
}

/** the tower's axis in the world */
export function axisOf(p: Placed): { x: number; z: number } {
  const w = toWorld(p, RAIL.axisX, 0, RAIL.axisZ);
  return { x: w.x, z: w.z };
}

/** how far a point is inside the tower's stonework or its lantern (m; 0 = outside), for keeping a
 *  butterfly's flight path and its camera out of the walls. The tower as a cone from its base to
 *  the deck, the lantern and its roof as a drum above it and a cone to the finial: measured radii,
 *  rounded outward by a hand's width. The walkway and the rail are outside it. */
/** how far under its base the tower's foot is taken to reach, m (model units) */
export const FOOT_M = 15;

export function insideTower(p: Placed, x: number, y: number, z: number): number {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  // into the model's frame
  const dx = (x - p.x) / p.s, dz = (z - p.z) / p.s, ly = (y - p.y) / p.s;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  // (under its base the shaft is taken to go on down, as wide as the base, for FOOT_M: on a slope the tower's foot
  // stands clear of the ground on the downhill side, and an insect that came in under it and then rose past the base
  // was inside the stonework all at once and was put outside it in one frame, 2.6 m away: in the Moanara Isles,
  // 2026-12-20. Kept out from the side there is nothing to be put out of)
  if (ly < -FOOT_M || ly > 19) return 0;
  const r = Math.hypot(lx - RAIL.axisX, lz - RAIL.axisZ);
  // base 3.85 m at the ground narrowing to 2.5 m under the deck; the lantern's glass; its roof to the eave; the cap
  const up = Math.max(ly, 0);
  const wall = up < RAIL.deckY ? 3.95 - (3.95 - 2.6) * (up / RAIL.deckY) : ly < 16.4 ? RAIL.glassR + 0.08 : ly < 17.5 ? RAIL.eaveR + 0.08 : (RAIL.eaveR + 0.08) * Math.max(0, (19 - ly) / 1.5);
  return r < wall ? (wall - r) * p.s : 0;
}
