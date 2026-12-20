// What the sound reads of a craft, through the kernel's own contract (kernel/craft.ts) and nothing else.
//
// Every craft answers velocity(out) with out.set(x, y, z): `out` must be an engine vector as far as a craft
// needs one (Vec3Like). The first version handed over a plain { x, y, z } under a loose type of its own, the
// compiler said nothing, and in the game the first frame aboard any craft threw from inside the craft
// ("out.set is not a function"): found by the first in-game sortie, 2026-12-20. So this is typed against the
// kernel's Craft, and tested with a craft that answers the way the real ones do.
import type { Craft, Vec3Like } from '../kernel/craft';
import type { CraftNow } from './driver';

/** what of a craft the sound reads: all of it read-only */
export type CraftRead = Pick<Craft, 'id' | 'kind' | 'pose' | 'velocity' | 'telemetry'>;

/** a vector of sound's own to hand to Craft.velocity(out) */
export function scratchVector(): Vec3Like {
  return { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this; } };
}

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** this frame's craft as the driver wants it: where she is, how she moves, her own telemetry */
export function craftNow(c: CraftRead, tmp: Vec3Like): CraftNow {
  const p = c.pose(), v = c.velocity(tmp);
  const t = c.telemetry ? c.telemetry() : null;
  return {
    id: c.id, kind: c.kind, t: t && typeof t === 'object' ? t : {},
    pos: { x: finite(p.x), y: finite(p.y), z: finite(p.z) }, vel: { x: finite(v.x), y: finite(v.y), z: finite(v.z) },
  };
}
