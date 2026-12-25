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
  /** seconds: how slowly the view's heading follows the animal's, and how slowly its distance and height ease when the view changes */
  yawLag: number; posLag: number;
  /** seconds over which the animal's speed is smoothed before the camera is carried along at it (the bob filter:
   *  what is quicker than this stays on the animal and does not move the view) */
  bobLag: number;
  /** seconds over which the camera is drawn back to the animal's true place (default: 2.5 × bobLag) */
  pathLag?: number;
  /** the same two for its place ACROSS and ALONG the ground, when they should differ from its height's (default: the
   *  same). A butterfly's bob, the lift of a burst and most of a gust are up and down; its turns are across. With these
   *  short and `bobLag` long, the view keeps a steady height and stays behind the animal through a turn */
  sideLag?: number; sidePathLag?: number;
  /** a share 0..1: how much quicker the view's heading follows a LARGE change of the animal's heading than a small
   *  one (0 = always `yawLag`). Small wanderings of the heading are then smoothed out; a real turn is followed */
  yawQuick?: number;
  /** how far the animal may be from where the camera takes it to be, as a share of `dist`, before the camera is
   *  pulled after it (default 0.35). Past it the pull is soft: it grows with how far past */
  leash?: number;
  /** the same for its HEIGHT alone, above and below where the camera takes it to be (shares of `dist`; default: none,
   *  the leash above is all there is). These keep it in the picture: a camera a third of a metre behind an insect sees
   *  only a fifth of a metre above and below it, and a dive or a climb takes it further than that from a height that
   *  is smoothed for seconds. Past either the camera is drawn after it: softly at the limit (over a tenth of a
   *  second), harder the further past */
  leashUp?: number; leashDown?: number;
  /** the same ACROSS the view, to either side of where the camera takes it to be (a share of `dist`; default: none).
   *  A breeze that takes an insect off its perch has it going seven metres a second sideways within a third of a
   *  second: from a third of a metre behind it that is out of the side of the picture before a camera that is carried
   *  along at its SMOOTHED speed has caught up (in a page, 2026-12-22: out for 0.4 s at lift-off in the bay's breeze) */
  leashSide?: number;
  /** …and TOWARD the camera along the view (a share of `dist`; default: none). An insect that turns hard while it is
   *  hardly moving over the ground (a stoop begun from a flower in a breeze) comes back at a camera that is still
   *  where it was; from half the distance the camera's own height above it puts it under the bottom of the picture
   *  (in a page, 2026-12-22: 0.25 s) */
  leashBack?: number;
  /** radians: how far the view tips DOWN in a long descent, when it follows the animal's own heading (default: not at
   *  all). It begins where the animal's SMOOTHED sink (the same smoothing as the camera's own height, `bobLag`: a dip
   *  of a tap never shows in it) passes `diveFrom` m/s and is whole at `diveFull`. A level view a third of a metre
   *  behind an insect that is coming down at two metres a second shows the far shore and not the flowers under it
   *  (in a page, 2026-12-22: a second and more with the monarch in the bottom tenth of a picture of the horizon) */
  diveLook?: number; diveFrom?: number; diveFull?: number;
  /** seconds: when given, the camera's distance, height and where it looks move to a new view (rest to flight, near to
   *  far) as a critically damped spring of this period: from standing still, to standing still, never past. Without
   *  it they ease exponentially over `posLag` (fastest at the first instant: on the monarch's lift-off the picture
   *  tilted 22 degrees up at 75 degrees a second at once, and the engine's motion blur smeared it) */
  poseEase?: number;
  /** seconds: the animal's own wingbeat period. Its height is averaged over exactly one beat before the camera is held
   *  to it (the leashes and the slow draw to its place): a wingbeat's rise and fall cancels over its own period, so it
   *  stays on the animal even while the camera is being drawn after a climb or a descent. Until 2026-12-25 it did not:
   *  level, the bob stayed inside the leash and off the camera, but on any real climb or dip the animal rode the leash
   *  and everything quick rode through it (in three traced page flights, 74 to 95 % of the monarch's quickest
   *  up-and-down was in the camera's own height). The average is carried forward by its own age at the averaged
   *  speed, so a steady climb or fall is followed with no lag. Only while the wings are beating (CamTarget.beating).
   *  Absent: the height as it is (the Pteranodon) */
  beatS?: number;
  /** least height above the ground and above the sea, m */
  clear: number; clearSea: number;
  fov: number; near: number;
}

export interface CamTarget { x: number; y: number; z: number; psi: number; vx: number; vy: number; vz: number; /** its wings are beating now (CamSpec.beatS: only then is there a beat to average out) */ beating?: boolean }

/** where the view looks, when it is not simply along the animal's heading */
export interface CamView {
  /** the view's heading (Mouse Aim: the aim's), or null to follow the animal's own; and its slope, radians (+ up) */
  yaw: number | null; pitch: number;
  /** free look: turned and tilted away from that by this much (held C; it comes back when let go) */
  lookYaw: number; lookPitch: number;
}
const NO_VIEW: CamView = { yaw: null, pitch: 0, lookYaw: 0, lookPitch: 0 };
/** how quickly the view takes up the aim's heading and slope, s (the hand moves the view at once, a little eased) */
const AIM_VIEW_LAG = 0.07;
/** how slowly the view tips down into a long descent and comes level again after it, s */
const DIVE_LOOK_LAG = 0.5;

export class ChaseCam {
  x = 0; y = 0; z = 0;
  /** the view's own heading and slope, before the free look is added */
  yaw = 0; pitch = 0;
  /** the direction the camera looks along this frame (with the free look) */
  oy = 0; op = 0;
  // the smoothed animal: where it is taken to be, and how fast it is taken to be going
  fx = 0; fy = 0; fz = 0;
  vx = 0; vy = 0; vz = 0;
  ready = false;

  reset(): void { this.ready = false; this.beat.length = 0; }
  /** the last wingbeat's worth of the animal's height and climb: [dt, y, vy] a frame, newest last (CamSpec.beatS) */
  private readonly beat: number[][] = [];
  /** the animal's height with its own wingbeat averaged out of it (see CamSpec.beatS) */
  private beatless(dt: number, y: number, vy: number, period: number): number {
    const B = this.beat;
    B.push([dt, y, vy]);
    let total = 0; for (const b of B) total += b[0];
    while (B.length > 1 && total - B[0][0] >= period) { total -= B[0][0]; B.shift(); }
    // exactly one period: the oldest frame counts for as much of itself as is inside it
    let w = 0, sy = 0, sv = 0, sa = 0, age = 0;
    for (let i = B.length - 1; i >= 0; i--) {
      const d = Math.min(B[i][0], Math.max(period - w, 0));
      if (d <= 0) break;
      // (`age`: how long ago this frame's figures were taken; the newest are now)
      sy += B[i][1] * d; sv += B[i][2] * d; sa += age * d; w += d; age += B[i][0];
    }
    if (w <= 0) return y;
    return sy / w + (sv / w) * (sa / w);
  }

  update(dt: number, t: CamTarget, s: CamSpec, ground: (x: number, z: number) => number, seaH: number, view: CamView = NO_VIEW): void {
    if (!this.ready) {
      this.ready = true; this.yaw = view.yaw ?? t.psi; this.pitch = view.yaw !== null ? view.pitch : 0;
      this.fx = t.x; this.fy = t.y; this.fz = t.z; this.vx = t.vx; this.vy = t.vy; this.vz = t.vz;
      this.beat.length = 0;
      this.dist = s.dist; this.height = s.height; this.ahead = s.lookAhead; this.up = s.lookUp;
      this.pose[0] = this.pose[1] = this.pose[2] = this.pose[3] = 0;
    }
    // The smoothed animal is carried along at its own SMOOTHED velocity and drawn gently to its true
    // place. Smoothing the place alone would leave the camera a lag's worth of distance behind anything
    // that moves steadily (a first try sat a metre behind a butterfly meant to be a quarter of a metre
    // ahead of it); this way steady flight has no lag at all, and what changes faster than `bobLag`
    // (the bob of a beat, the lift of a burst, the throw of a gust or a wander) stays on the animal:
    // it moves in the picture, the picture does not move.
    // (its height as the camera is held to it: the wingbeat averaged out where the animal has one that carries it)
    // (only while they beat: a stoop or a glide has no beat in it, and is followed as it is, to the frame)
    let ty = t.y;
    if (s.beatS && s.beatS > 0 && t.beating) ty = this.beatless(dt, t.y, t.vy, s.beatS); else this.beat.length = 0;
    if (s.bobLag > 0) {
      const side = s.sideLag ?? s.bobLag, pathLag = s.pathLag ?? 2.5 * s.bobLag, sidePath = s.sidePathLag ?? (s.sideLag !== undefined ? 2.5 * s.sideLag : pathLag);
      const kv = 1 - Math.exp(-dt / s.bobLag), kh = 1 - Math.exp(-dt / Math.max(side, 1e-3));
      this.vx += (t.vx - this.vx) * kh; this.vy += (t.vy - this.vy) * kv; this.vz += (t.vz - this.vz) * kh;
      this.fx += this.vx * dt; this.fy += this.vy * dt; this.fz += this.vz * dt;
      const kp = 1 - Math.exp(-dt / pathLag), kq = 1 - Math.exp(-dt / Math.max(sidePath, 1e-3));
      this.fx += (t.x - this.fx) * kq; this.fy += (ty - this.fy) * kp; this.fz += (t.z - this.fz) * kq;
      // never let the smoothing lose the animal. Inside the leash nothing more is done; past it the camera is pulled
      // after it, harder the further past (a hard stop at the leash made the camera follow every lump: the first
      // traced flight, 2026-12-20, had 89 % of the animal's quick movement in the camera), and a teleport or a
      // sudden stop on a perch is simply caught up with
      // its height first: it stays in the picture (leashUp, leashDown)
      const dy = ty - this.fy, lim = (dy > 0 ? s.leashUp : s.leashDown);
      if (lim !== undefined && Math.abs(dy) > lim * s.dist) {
        // (drawn after it over a tenth of a second at the limit, and quicker the further past: nothing is ever
        // snapped, and a dive of 2.5 m/s is held within about a third of the limit again)
        const L = lim * s.dist, sign = dy > 0 ? 1 : -1, over = Math.abs(dy) - L;
        this.fy += sign * over * (1 - Math.exp(-dt * (1 + 2 * over / L) / 0.1));
      }
      // and across the view: it stays in the picture from side to side (leashSide)
      if (s.leashSide !== undefined) {
        const rx = -Math.cos(this.oy), rz = Math.sin(this.oy), across = (t.x - this.fx) * rx + (t.z - this.fz) * rz, L = s.leashSide * s.dist;
        if (Math.abs(across) > L) {
          const sign = across > 0 ? 1 : -1, over = Math.abs(across) - L, go = sign * over * (1 - Math.exp(-dt * (1 + 2 * over / L) / 0.1));
          this.fx += rx * go; this.fz += rz * go;
        }
      }
      if (s.leashBack !== undefined) {
        const ax = Math.sin(this.oy), az = Math.cos(this.oy), back = -((t.x - this.fx) * ax + (t.z - this.fz) * az), L = s.leashBack * s.dist;
        if (back > L) {
          const over = back - L, go = over * (1 - Math.exp(-dt * (1 + 2 * over / L) / 0.1));
          this.fx -= ax * go; this.fz -= az * go;
        }
      }
      const lag = Math.hypot(t.x - this.fx, ty - this.fy, t.z - this.fz), leash = (s.leash ?? 0.35) * s.dist;
      if (lag > leash) {
        const over = lag - leash, hard = 3 * leash;
        const pull = lag > hard ? (lag - leash * 1.5) / lag : (1 - Math.exp(-dt / 0.18)) * (over / lag);
        this.fx += (t.x - this.fx) * pull; this.fy += (ty - this.fy) * pull; this.fz += (t.z - this.fz) * pull;
      }
    } else { this.fx = t.x; this.fy = t.y; this.fz = t.z; this.vx = t.vx; this.vy = t.vy; this.vz = t.vz; }
    // the view's heading: the aim's when there is one (taken up at once, a little eased), else the animal's own, slowly
    if (view.yaw !== null) {
      const k = 1 - Math.exp(-dt / AIM_VIEW_LAG);
      this.yaw += wrapPi(view.yaw - this.yaw) * k; this.pitch += (view.pitch - this.pitch) * k;
    } else {
      const e = wrapPi(t.psi - this.yaw), q = s.yawQuick ?? 0;
      // (a heading that wanders a few degrees is followed slowly; one that has really changed, up to 1 + 2q times as fast)
      const big = q > 0 ? clamp((Math.abs(e) - 0.2) / 0.7, 0, 1) : 0;
      this.yaw += e * (1 - Math.exp(-dt * (1 + 2 * q * big) / Math.max(s.yawLag, 1e-3)));
      // (level; in a long descent tipped down to show what it is coming down to: eased, never snapped)
      let look = 0;
      if (s.diveLook) {
        const from = s.diveFrom ?? 1, u = clamp((-this.vy - from) / Math.max((s.diveFull ?? 3) - from, 1e-3), 0, 1);
        look = -s.diveLook * u * u * (3 - 2 * u);
      }
      this.pitch += (look - this.pitch) * (1 - Math.exp(-dt / (s.diveLook ? DIVE_LOOK_LAG : 0.25)));
    }
    this.oy = this.yaw + view.lookYaw; this.op = clamp(this.pitch + view.lookPitch, -1.35, 1.35);
    // behind it along the view; the distance and height ease when the view changes (ground to air)
    if (s.poseEase && s.poseEase > 0) {
      const w = 1 / s.poseEase, e = Math.exp(-w * dt), P = this.pose;
      // (the exact step of a critically damped spring: the same at any frame rate)
      const go = (x: number, i: number, to: number): number => { const c1 = x - to, c2 = P[i] + w * c1; P[i] = (c2 - w * (c1 + c2 * dt)) * e; return to + (c1 + c2 * dt) * e; };
      this.dist = go(this.dist, 0, s.dist); this.height = go(this.height, 1, s.height); this.ahead = go(this.ahead, 2, s.lookAhead); this.up = go(this.up, 3, s.lookUp);
    } else {
      const kd = 1 - Math.exp(-dt / Math.max(s.posLag, 1e-3));
      this.dist += (s.dist - this.dist) * kd;
      this.height += (s.height - this.height) * kd;
      // (and where it looks: a change of view from rest to flight must not snap the picture's tilt)
      this.ahead += (s.lookAhead - this.ahead) * kd;
      this.up += (s.lookUp - this.up) * kd;
      this.pose[0] = this.pose[1] = this.pose[2] = this.pose[3] = 0;
    }
    const cp = Math.cos(this.op), sp = Math.sin(this.op);
    this.x = this.fx - Math.sin(this.oy) * cp * this.dist; this.z = this.fz - Math.cos(this.oy) * cp * this.dist;
    this.y = this.fy - sp * this.dist + this.height * cp;
    const floor = Math.max(ground(this.x, this.z) + s.clear, seaH + s.clearSea);
    if (this.y < floor) this.y = floor;
  }
  private dist = 0;
  private height = 0;
  private ahead = 0;
  private up = 0;
  /** how fast each of those four is moving (poseEase) */
  private pose = [0, 0, 0, 0];

  /** the point the camera looks at */
  target(_s: CamSpec, out: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }): { x: number; y: number; z: number } {
    const cp = Math.cos(this.op), sp = Math.sin(this.op);
    out.x = this.fx + Math.sin(this.oy) * cp * this.ahead; out.z = this.fz + Math.cos(this.oy) * cp * this.ahead; out.y = this.fy + this.up + sp * this.ahead;
    return out;
  }

  /** write it into the engine's camera */
  apply(cam: EngineCamera, s: CamSpec): void {
    const a = this.target(s);
    if (Math.abs(cam.fov - s.fov) > 0.01 || Math.abs(cam.near - s.near) > 1e-6) { cam.fov = s.fov; cam.near = s.near; cam.updateProjectionMatrix(); }
    cam.position.set(this.x, this.y, this.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(a.x, a.y, a.z);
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
  return { dist: m(a.dist, b.dist), height: m(a.height, b.height), lookAhead: m(a.lookAhead, b.lookAhead), lookUp: m(a.lookUp, b.lookUp), yawLag: m(a.yawLag, b.yawLag), posLag: m(a.posLag, b.posLag), bobLag: m(a.bobLag, b.bobLag), pathLag: m(a.pathLag ?? 2.5 * a.bobLag, b.pathLag ?? 2.5 * b.bobLag), sideLag: m(a.sideLag ?? a.bobLag, b.sideLag ?? b.bobLag), sidePathLag: m(a.sidePathLag ?? 2.5 * (a.sideLag ?? a.bobLag), b.sidePathLag ?? 2.5 * (b.sideLag ?? b.bobLag)), leash: m(a.leash ?? 0.35, b.leash ?? 0.35), yawQuick: m(a.yawQuick ?? 0, b.yawQuick ?? 0), clear: m(a.clear, b.clear), clearSea: m(a.clearSea, b.clearSea), fov: m(a.fov, b.fov), near: m(a.near, b.near) };
}
