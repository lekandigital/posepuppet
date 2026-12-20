// The chase camera's collision at the ruins (Tidewater 19).
//
// The rig asks three things of its collision (CameraCollisionLike): where may the eye be on the way
// from the dolphin to where it wants to be (resolve), where may it never be (clampPoint), and can it
// see the dolphin (losClear). The host answers from the composite max-height field, in which a roof
// is a block down to the sand: under the temple the eye was put on top of the roof, and beside a
// column the boom was cut as if the column's top were a floor.
//
// Here the same three questions are answered in two parts: the bed (`inner`: the host's own class,
// built on the ground without the structures) and the structures themselves (the solid volumes, at
// the eye's own depth). Nothing of the rig's motion, lens or smoothing is touched.

import type { Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import type { CameraCollisionLike, CollisionResult } from '../../dolphin/cameraCollision';

export const DEEP_CAM = {
  /** water kept between the eye and stone, m (the lens's near plane is 0.1 m; the bed keeps the host's 0.75) */
  RADIUS: 0.45,
  /** the boom is walked in steps of this, m */
  STEP: 0.2,
  /** line of sight: stone this close to the line blocks it, m */
  SIGHT: 0.08,
} as const;

type SolidFn = (x: number, y: number, z: number, out: { x: number; y: number; z: number }) => number;

export class DeepCameraCollision implements CameraCollisionLike {
  private readonly n = { x: 0, y: 0, z: 0 };
  // ---- instrumentation
  /** booms shortened by stone, eyes pushed out of stone, sight lines stone blocked */
  readonly stats = { boom: 0, eye: 0, sight: 0, asked: 0 };
  /** least water between the eye and stone at the last resolve, m (a large number: none near) */
  lastEyeClearM = Infinity;
  /** how far along the boom the eye was allowed at the last resolve, 0..1 (1 = where the rig wanted it) */
  lastBoom = 1;

  constructor(private readonly inner: CameraCollisionLike, private readonly solid: SolidFn, readonly radius: number = DEEP_CAM.RADIUS) {}

  /** first share of from→to at which the eye's sphere meets stone, or null */
  private stoneHit(from: Vector3, to: Vector3): number | null {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    const steps = Math.max(1, Math.ceil(len / DEEP_CAM.STEP));
    // (the dolphin's own body may be touching stone: the walk starts a little way out along the boom)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const d = this.solid(from.x + dx * t, from.y + dy * t, from.z + dz * t, this.n);
      if (d < this.radius && t * len > this.radius) return Math.max(0, (i - 1) / steps);
    }
    return null;
  }

  clampPoint(p: Vector3): Vector3 {
    this.inner.clampPoint(p);
    for (let it = 0; it < 3; it++) {
      const d = this.solid(p.x, p.y, p.z, this.n);
      if (d >= this.radius) break;
      const push = this.radius - d;
      p.x += this.n.x * push; p.y += this.n.y * push; p.z += this.n.z * push;
      if (it === 0) this.stats.eye++;
    }
    return p;
  }

  resolve(from: Vector3, to: Vector3): CollisionResult {
    this.stats.asked++;
    const r = this.inner.resolve(from, to);
    const t = this.stoneHit(from, r.pos);
    let obstructed = r.obstructed;
    this.lastBoom = 1;
    if (t !== null) {
      r.pos.set(from.x + (r.pos.x - from.x) * t, from.y + (r.pos.y - from.y) * t, from.z + (r.pos.z - from.z) * t);
      obstructed = true;
      this.stats.boom++;
      this.lastBoom = t;
    }
    this.lastEyeClearM = this.solid(r.pos.x, r.pos.y, r.pos.z, this.n);
    return { pos: r.pos, obstructed };
  }

  losClear(a: Vector3, b: Vector3): boolean {
    if (!this.inner.losClear(a, b)) return false;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(len / DEEP_CAM.STEP));
    // (the far end is the dolphin, which may itself be touching stone: stop short of it)
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if ((1 - t) * len < 0.6) break;
      if (this.solid(a.x + dx * t, a.y + dy * t, a.z + dz * t, this.n) < DEEP_CAM.SIGHT) { this.stats.sight++; return false; }
    }
    return true;
  }
}
