// Mooring — how a seaplane leaves her berth and comes back to it without a wing crossing the
// float, its guide piles or the aircraft moored either side of her. Pure numbers (tested in
// test/arcade/seaplane/mooring.ts against the float's own geometry).
//
// Frame: heading ψ points forward = (sin ψ, cos ψ); "to port" (away from the float for an aircraft
// lying alongside with her starboard float to it) = (cos ψ, −sin ψ).

export interface BerthLike { x: number; z: number; psi: number }
export interface Pose2 { x: number; z: number; chi: number }

const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
const sstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** casting off: how far out from the berth she is let go, how far ahead, and how long it takes */
export const CAST = { out: 17, ahead: 7, seconds: 8.5 };
/** walking home: how fast, how far off the berth she is stood before she is brought in sideways, how fast she is turned */
export const WARP = { within: 90, speed: 2.6, stand: 12, turn: 0.45 };

/** Where the cast-off has her after `t` seconds: first straight out from the float (her wing is
 *  still across it), then ahead and round, bows to `aim` (the middle of the bay's mouth). */
export function castPose(b: BerthLike, t: number, aim: { x: number; z: number }, out: Pose2 = { x: 0, z: 0, chi: 0 }): Pose2 {
  const u = clamp(t / CAST.seconds, 0, 1);
  const fx = Math.sin(b.psi), fz = Math.cos(b.psi);
  const lx = Math.cos(b.psi), lz = -Math.sin(b.psi);
  const so = sstep(0, 0.8, u) * CAST.out, sa = sstep(0.2, 1, u) * CAST.ahead;
  const ex = b.x + lx * CAST.out + fx * CAST.ahead, ez = b.z + lz * CAST.out + fz * CAST.ahead;
  const lane = Math.atan2(aim.x - ex, aim.z - ez);
  out.x = b.x + lx * so + fx * sa;
  out.z = b.z + lz * so + fz * sa;
  out.chi = b.psi + wrap(lane - b.psi) * sstep(0.25, 1, u);
  return out;
}

/** the bay's mouth, as the cast-off sees it: deep water from its western side to its eastern, at this distance off the float */
export const MOUTH = { z: 310, xWest: -80, xEast: 100, xMid: 20 };

/** Where the cast-off leaves her pointing: the part of the bay's mouth that gives her take-off run
 *  the most wind on the nose (or the least on the tail). In a calm, the middle. She cannot be
 *  pointed into a wind that blows from the land, but twenty degrees is often the difference
 *  between a tail wind and none, and the M.33 has little thrust to spare. `wind` is the way the
 *  air is moving (m/s, world x and z); `from` is where the cast-off lets her go. */
export function castAim(from: { x: number; z: number }, wind: { x: number; z: number }): { x: number; z: number } {
  if (Math.hypot(wind.x, wind.z) < 1) return { x: MOUTH.xMid, z: MOUTH.z };
  let best = MOUTH.xMid, most = -Infinity;
  for (let x = MOUTH.xWest; x <= MOUTH.xEast + 1e-9; x += 20) {
    const dx = x - from.x, dz = MOUTH.z - from.z, d = Math.hypot(dx, dz);
    const head = -(wind.x * dx + wind.z * dz) / d;
    if (head > most + 1e-9) { most = head; best = x; }
  }
  return { x: best, z: MOUTH.z };
}

/** where the cast-off lets her go (the end of castPose) */
export function castEnd(b: BerthLike): { x: number; z: number } {
  return { x: b.x + Math.cos(b.psi) * CAST.out + Math.sin(b.psi) * CAST.ahead, z: b.z - Math.sin(b.psi) * CAST.out + Math.cos(b.psi) * CAST.ahead };
}

/** One step of walking her home after the player has stepped off: to a point straight off the
 *  berth while her bows come round (leg 0), then in sideways (leg 1). Returns the speed she moved
 *  at, and whether she has arrived. Mutates `p` and `w`. */
export function walkHomeStep(p: Pose2, w: { leg: number }, b: BerthLike, dt: number): { v: number; arrived: boolean } {
  const lx = Math.cos(b.psi), lz = -Math.sin(b.psi);
  const off = (p.x - b.x) * lx + (p.z - b.z) * lz; // how far out from the berth she is
  const turn = wrap(b.psi - p.chi);
  // already lying close in and nearly parallel: straight to the second leg
  if (w.leg === 0 && off < WARP.stand * 0.6 && Math.abs(turn) < 0.15) w.leg = 1;
  const tx = w.leg === 0 ? b.x + lx * WARP.stand : b.x, tz = w.leg === 0 ? b.z + lz * WARP.stand : b.z;
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  const step = Math.min(d, WARP.speed * dt * (w.leg === 1 ? 0.5 : 1));
  if (d > 1e-3) { p.x += (dx / d) * step; p.z += (dz / d) * step; }
  p.chi += clamp(turn, -WARP.turn * dt, WARP.turn * dt);
  if (w.leg === 0 && d < 0.6 && Math.abs(turn) < 0.08) w.leg = 1;
  else if (w.leg === 1 && d < 0.15 && Math.abs(turn) < 0.05) { p.x = b.x; p.z = b.z; p.chi = b.psi; return { v: 0, arrived: true }; }
  return { v: d > 0.05 ? step / Math.max(dt, 1e-3) : 0, arrived: false };
}
