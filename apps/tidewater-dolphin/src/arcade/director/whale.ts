// Where the humpback is, read from Tidewater's own Whale (vendored; never edited).
//
// Tidewater's Whale poses her meshes itself, each with its own matrix, and never moves her `group`:
// that stays at the world's origin for as long as she lives. Her place is her brain's
// (`brain.position`: a point on her route, at her own depth), with `brain.yaw` and `brain.speed`.
//
// Until 2026-12-09 the director read `group.position`, so "the escort" led every player to (0, 0, 0)
// (shallow water off the float in both worlds) and counted the seconds they spent near that point.
// It was found by sampling her place beside the player's in a run; no test could have found it,
// because the tests gave the event a whale of their own.

export interface Vec3Like { x: number; y: number; z: number }

/** the parts of Tidewater's Whale the director reads */
export interface WhaleLike {
  group?: { position: Vec3Like } | null;
  brain?: {
    position?: Vec3Like;
    yaw: number;
    speed: number;
    /** metres along her route */
    u: number;
    routeAt?(u: number, out: { set(x: number, y: number, z: number): unknown }): unknown;
  } | null;
}

export interface WhalePose { x: number; y: number; z: number; yaw: number; speed: number }

/** Her place now, or null when she is not about (no whale, no brain, or not yet placed: a brain
 *  that has never been updated still has the zero vector it was made with). */
export function whalePose(w: WhaleLike | null | undefined): WhalePose | null {
  const b = w ? w.brain : null;
  const p = b ? b.position : null;
  if (!b || !p) return null;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) return null;
  if (p.x === 0 && p.y === 0 && p.z === 0) return null;
  return { x: p.x, y: p.y, z: p.z, yaw: Number.isFinite(b.yaw) ? b.yaw : 0, speed: Number.isFinite(b.speed) ? b.speed : 0 };
}

/** Where she will be in `sec` seconds along her own route, at her cruising speed or faster (null: not about). */
export function whaleAheadOf(w: WhaleLike | null | undefined, sec: number): { x: number; z: number } | null {
  const now = whalePose(w);
  if (!now) return null;
  const b = w!.brain!;
  if (typeof b.routeAt === 'function' && Number.isFinite(b.u)) {
    const out = { x: now.x, z: now.z, set(x: number, _y: number, z: number) { this.x = x; this.z = z; return this; } };
    b.routeAt(b.u + Math.max(b.speed, 1.5) * sec, out);
    if (Number.isFinite(out.x) && Number.isFinite(out.z)) return { x: out.x, z: out.z };
  }
  return { x: now.x, z: now.z };
}
