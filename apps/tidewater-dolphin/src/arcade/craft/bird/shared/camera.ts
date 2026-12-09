// The chase camera for a flying animal. The fleet's own chase camera is made for boats and
// aircraft: it never comes nearer the ground than 60 cm and it follows the body exactly, which is
// wrong for an animal ten centimetres across that bobs with every beat. This one is placed after
// the fleet's (the module's system runs later in the frame) while a flying animal is the player.
//
//   - the horizon is always level: the animal banks, the world does not;
//   - it follows a SMOOTHED place and heading: the bob of a wingbeat and the quick turns of an
//     insect are the animal's, seen against a steady view, not the view's;
//   - it keeps its own small clearance from the ground and the sea, by the animal's size;
//   - its distance is in the animal's own wingspans (how Lekan asked for aircraft to be framed:
//     the body large in the picture, about a span and a half back).
// Pure numbers except the last step, which writes an engine camera handed to it.

import { clamp, wrapPi } from '../core/types';

export interface CamSpec {
  /** metres behind, above, and how far ahead and above the animal it looks */
  dist: number; height: number; lookAhead: number; lookUp: number;
  /** seconds: how slowly the view's heading follows the animal's, and how slowly its place does */
  yawLag: number; posLag: number;
  /** seconds over which the animal's own place is smoothed before the camera follows it (the bob filter) */
  bobLag: number;
  /** least height above the ground and above the sea, m */
  clear: number; clearSea: number;
  fov: number; near: number;
}

export interface CamTarget { x: number; y: number; z: number; psi: number; vx: number; vy: number; vz: number }

export class ChaseCam {
  x = 0; y = 0; z = 0; yaw = 0;
  // the smoothed animal: where it is taken to be, and how fast it is taken to be going
  fx = 0; fy = 0; fz = 0;
  vx = 0; vy = 0; vz = 0;
  ready = false;

  reset(): void { this.ready = false; }

  update(dt: number, t: CamTarget, s: CamSpec, ground: (x: number, z: number) => number, seaH: number): void {
    const dx = Math.sin, dz = Math.cos;
    if (!this.ready) {
      this.ready = true; this.yaw = t.psi; this.fx = t.x; this.fy = t.y; this.fz = t.z; this.vx = t.vx; this.vy = t.vy; this.vz = t.vz;
      this.x = t.x - dx(t.psi) * s.dist; this.z = t.z - dz(t.psi) * s.dist; this.y = t.y + s.height;
    }
    // The smoothed animal is carried along at its own SMOOTHED velocity and drawn gently to its true
    // place. Smoothing the place alone would leave the camera a lag's worth of distance behind anything
    // that moves steadily (a first try sat a metre behind a butterfly meant to be a quarter of a metre
    // ahead of it); this way steady flight has no lag at all, and only what changes faster than `bobLag`
    // (the bob of a beat, the throw of a wander) is taken out of the view.
    if (s.bobLag > 0) {
      const kv = 1 - Math.exp(-dt / s.bobLag);
      this.vx += (t.vx - this.vx) * kv; this.vy += (t.vy - this.vy) * kv; this.vz += (t.vz - this.vz) * kv;
      this.fx += this.vx * dt; this.fy += this.vy * dt; this.fz += this.vz * dt;
      const kp = 1 - Math.exp(-dt / (2.5 * s.bobLag));
      this.fx += (t.x - this.fx) * kp; this.fy += (t.y - this.fy) * kp; this.fz += (t.z - this.fz) * kp;
    } else { this.fx = t.x; this.fy = t.y; this.fz = t.z; }
    // never let the smoothing lose the animal (a teleport, a sudden stop on a perch)
    const lag = Math.hypot(t.x - this.fx, t.y - this.fy, t.z - this.fz), maxLag = 0.35 * s.dist;
    if (lag > maxLag) { const k = maxLag / lag; this.fx = t.x - (t.x - this.fx) * k; this.fy = t.y - (t.y - this.fy) * k; this.fz = t.z - (t.z - this.fz) * k; }
    this.yaw += wrapPi(t.psi - this.yaw) * (1 - Math.exp(-dt / Math.max(s.yawLag, 1e-3)));
    // behind it along the smoothed heading; the distance and height ease when the view changes (ground to air)
    const kd = 1 - Math.exp(-dt / Math.max(s.posLag, 1e-3));
    this.dist += (s.dist - this.dist) * (this.dist > 0 ? kd : 1);
    this.height += (s.height - this.height) * (this.height !== 0 ? kd : 1);
    this.x = this.fx - dx(this.yaw) * this.dist; this.z = this.fz - dz(this.yaw) * this.dist; this.y = this.fy + this.height;
    const floor = Math.max(ground(this.x, this.z) + s.clear, seaH + s.clearSea);
    if (this.y < floor) this.y = floor;
  }
  private dist = 0;
  private height = 0;

  /** write it into the engine's camera */
  apply(cam: EngineCamera, s: CamSpec): void {
    const ax = this.fx + Math.sin(this.yaw) * s.lookAhead, az = this.fz + Math.cos(this.yaw) * s.lookAhead, ay = this.fy + s.lookUp;
    if (Math.abs(cam.fov - s.fov) > 0.01 || Math.abs(cam.near - s.near) > 1e-6) { cam.fov = s.fov; cam.near = s.near; cam.updateProjectionMatrix(); }
    cam.position.set(this.x, this.y, this.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(ax, ay, az);
    cam.updateMatrixWorld(true);
  }
}

export interface EngineCamera {
  fov: number; near: number;
  position: { set(x: number, y: number, z: number): unknown; x: number; y: number; z: number };
  up: { set(x: number, y: number, z: number): unknown };
  lookAt(x: number, y: number, z: number): void;
  updateProjectionMatrix(): void;
  updateMatrixWorld(force?: boolean): void;
}

/** blend two specs (for easing between the view on the ground and the view in the air) */
export function mixSpec(a: CamSpec, b: CamSpec, t: number): CamSpec {
  const k = clamp(t, 0, 1), m = (p: number, q: number) => p + (q - p) * k;
  return { dist: m(a.dist, b.dist), height: m(a.height, b.height), lookAhead: m(a.lookAhead, b.lookAhead), lookUp: m(a.lookUp, b.lookUp), yawLag: m(a.yawLag, b.yawLag), posLag: m(a.posLag, b.posLag), bobLag: m(a.bobLag, b.bobLag), clear: m(a.clear, b.clear), clearSea: m(a.clearSea, b.clearSea), fov: m(a.fov, b.fov), near: m(a.near, b.near) };
}
