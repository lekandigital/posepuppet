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
//
// 2026-12-23, two additions:
//
//  1. WHAT IS MEASURED IS SAID UNDER ITS OWN NAME. Three different things were once one figure
//     ("the eye"): the water round the point at which the boom was CUT (where the rig then steers the
//     eye: `lastCutClearM`), the water round the EYE ITSELF after the rig's own last clamp, and the
//     water round the lens's NEAR PLANE (`lens`, measured from the camera the page draws with:
//     measureLens). Reading only; no motion.
//
//  2. THE SWING, AN EXPERIMENT, OFF UNLESS ASKED FOR (`setSwing(true)`: the page's ?deepCam=swing).
//     When stone (or the bed) would cut the boom shorter than DEEP_SWING.SHORT_M, the eye is taken
//     round the dolphin, or above it, or (first of all where what cut the boom is a ceiling) below it,
//     to the nearest direction that has that much room, instead of in against the dolphin; and back behind when the straight boom has had its room again for a
//     moment and the way back is open. The direction is eased, never stepped. It is the SAME boom
//     walk and the same clamp that keep the eye out of stone, whichever way the boom points. While
//     the player's own look (the pointer, the right stick) has the view, nothing is added to it.
//     With the swing off, and with it on wherever the boom has its room, every answer is the answer
//     it always was, bit for bit.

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

/** The swing (an experiment: off unless ?deepCam=swing). Metres, seconds, radians; degrees where named. */
export const DEEP_SWING = {
  /** a boom allowed less than this puts the eye within the dolphin's own length of its middle: "short" */
  SHORT_M: 1.6,
  /** tried in this order when the boom is short: round the dolphin at the boom's own height, degrees to either side … */
  ROUND_DEG: [30, 60],
  /** … then above it, straight behind: degrees up from level … */
  UP_DEG: [25, 45, 65],
  /** … then below it, straight behind: degrees from level (under a roof there is no room above or round at the
   *  boom's height: the boom rises into the roof; a level or lower one has the water under it). Tried FIRST where
   *  the stone that cut the boom is a ceiling (its way out points down more steeply than CEILING_NY) */
  DOWN_DEG: [0, -15, -30],
  CEILING_NY: -0.5,
  /** the straight boom must have been short for this long before a swing begins (a cut of a few frames, as the eye
   *  passes a column, is over before the eye has come in: nothing is done about it) */
  DWELL_S: 0.05,
  /** a direction in use is kept until it has this much less than SHORT_M (a few centimetres do not drop it) */
  KEEP_SLACK_M: 0.2,
  /** the straight boom must have had its SHORT_M again for this long before the eye is taken back behind … */
  BACK_S: 1 / 3,
  /** … once the swing has gone this far round or up; one that has barely begun goes straight back (a cut of a few
   *  frames moves the eye a few degrees and returns it: it is not held out to the side for it) */
  HOLD_FROM_RAD: 0.26,
  /** the way back is looked at every this many degrees: it must have its room all the way */
  BACK_EVERY_DEG: 10,
  /** the direction is eased, not stepped: 90 % of a change in this long, and never faster than MAX_RATE (rad/s) */
  T90_S: 0.4,
  MAX_RATE: 2.2,
  /** the player's own look has the view while the rig's look offsets are larger than this */
  POINTER_RAD: 0.02,
  /** eased offsets smaller than this are none: the swing is over */
  DONE_RAD: 0.004,
  /** the rig's chase question starts at the dolphin: within this of where the layer last saw it */
  CHASE_FROM_M: 1.0,
} as const;

type SolidFn = (x: number, y: number, z: number, out: { x: number; y: number; z: number }) => number;
/** the camera the page draws with, as much of it as measureLens reads */
export interface LensLike {
  position: { x: number; y: number; z: number };
  quaternion: { x: number; y: number; z: number; w: number };
  fov: number;
  near: number;
  aspect?: number;
}

const T90_TO_SMOOTH = 2 / 3.8897; // (the rig's own conversion: cameraRig.ts)
const MAX_ELEV = 1.4; // rad: the eye is never taken straight overhead …
const MIN_ELEV = -0.65; // … nor lower than the rig's own look goes (RIG.ORBIT_PITCH_MIN)
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class DeepCameraCollision implements CameraCollisionLike {
  private readonly n = { x: 0, y: 0, z: 0 };
  // ---- instrumentation
  /** booms shortened by stone, eyes pushed out of stone, sight lines stone blocked */
  readonly stats = { boom: 0, eye: 0, sight: 0, asked: 0 };
  /** least water between stone and THE POINT THE BOOM WAS CUT AT at the last chase question, m (a large number: none
   *  near). This is where the rig then steers the eye, not where the eye is: see `lens`. */
  lastCutClearM = Infinity;
  /** how far along the boom stone allowed the eye at the last chase question, 0..1 (1 = stone did not cut it) */
  lastBoom = 1;
  /** the boom the rig wanted and the boom it was allowed (the bed and stone together) at the last chase question, m */
  lastWantM = 0;
  lastBoomM = Infinity;
  /** THE LENS ITSELF, as the page last drew with it (measureLens): least water between stone and the eye, and between
   *  stone and the near plane's middle and four corners (negative: in stone); the eye's distance from the dolphin's
   *  middle; whether stone lay on the line between them */
  readonly lens = { eye: Infinity, near: Infinity, dist: Infinity, sight: true, measured: 0 };

  // ---- which question is the chase boom's: the first after advance() that starts at the dolphin (the rig also asks
  // for a probe of its own in some frames, and the breach shot asks from a point on the water)
  private ticks = 0;
  private fresh = false;
  private dtS = 1 / 60;
  private readonly dol = { x: 0, y: 0, z: 0 };
  private pointer = false;
  /** where the rig last put the eye (its last clampPoint), for the side a swing begins on */
  private readonly eyeAt = { x: 0, y: 0, z: 0, known: false };

  // ---- the swing (inert unless setSwing(true))
  private swing = false;
  /** (goalElev: the elevation wanted, degrees from level; NaN = the boom's own) */
  private readonly sw = { on: false, goal: false, goalYaw: 0, goalElev: NaN, yaw: 0, lift: 0, vYaw: 0, vLift: 0, clearS: 0, shortS: 0, run: 0 };
  /** times a swing began from straight behind, and times one was wanted in all (one on its way back may be wanted
   *  again); frames one was in use, and the longest; frames the boom was short and no direction tried had room; times
   *  the direction in use was changed for another, and of those to the other side; frames the straight boom was short */
  readonly swingStats = { began: 0, wanted: 0, frames: 0, longestFrames: 0, noRoom: 0, changed: 0, reversed: 0, shortFrames: 0, mostYawDeg: 0, mostLiftDeg: 0, mostDropDeg: 0 };
  private scratch: Vector3 | null = null;
  private held: Vector3 | null = null;

  constructor(private readonly inner: CameraCollisionLike, private readonly solid: SolidFn, readonly radius: number = DEEP_CAM.RADIUS) {}

  /** the old name of lastCutClearM (until 2026-12-23 it was published as "the eye"): the point the boom was cut at */
  get lastEyeClearM(): number { return this.lastCutClearM; }

  /** the experiment, on or off (off: every answer is as it always was) */
  setSwing(on: boolean): void {
    this.swing = on;
    if (!on) { const s = this.sw; s.on = false; s.goal = false; s.yaw = 0; s.lift = 0; s.vYaw = 0; s.vLift = 0; s.clearS = 0; s.shortS = 0; s.run = 0; }
  }
  get swinging(): boolean { return this.swing; }
  /** the swing's state, for the harness: in use, its direction off the straight boom in degrees (round, up) */
  swingState(): { on: boolean; roundDeg: number; upDeg: number } {
    return { on: this.sw.on, roundDeg: (this.sw.yaw * 180) / Math.PI, upDeg: (this.sw.lift * 180) / Math.PI };
  }

  /**
   * Once a frame, after the rig has moved the camera: a frame of `dt` seconds has passed, the dolphin is here, and
   * the player's own look does or does not have the view. The next question that starts at the dolphin is the chase
   * boom's. (Never called: every question is taken for the chase boom's, as it was before 2026-12-23.)
   */
  advance(dt: number, dolphin: { x: number; y: number; z: number }, pointer = false): void {
    this.ticks++;
    this.fresh = true;
    if (dt > 0) this.dtS = Math.min(0.1, dt);
    this.dol.x = dolphin.x; this.dol.y = dolphin.y; this.dol.z = dolphin.z;
    this.pointer = pointer;
  }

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
    this.eyeAt.x = p.x; this.eyeAt.y = p.y; this.eyeAt.z = p.z; this.eyeAt.known = true;
    return p;
  }

  resolve(from: Vector3, to: Vector3): CollisionResult {
    this.stats.asked++;
    // (level distance: the rig is given the dolphin as it is drawn, which near the surface rides the swell)
    const chase = this.fresh && Math.hypot(from.x - this.dol.x, from.z - this.dol.z) < DEEP_SWING.CHASE_FROM_M && Math.abs(from.y - this.dol.y) < 2.5;
    if (chase) this.fresh = false;
    const r = this.inner.resolve(from, to);
    const t = this.stoneHit(from, r.pos);
    let obstructed = r.obstructed;
    let boom = 1;
    if (t !== null) {
      r.pos.set(from.x + (r.pos.x - from.x) * t, from.y + (r.pos.y - from.y) * t, from.z + (r.pos.z - from.z) * t);
      obstructed = true;
      this.stats.boom++;
      boom = t;
    }
    let pos = r.pos;
    if (chase && this.swing) {
      const swung = this.swung(from, to, pos);
      if (swung) { pos = swung; obstructed = true; }
    }
    if (chase || this.ticks === 0) {
      this.lastBoom = boom;
      this.lastCutClearM = this.solid(pos.x, pos.y, pos.z, this.n);
      this.lastWantM = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      this.lastBoomM = Math.hypot(pos.x - from.x, pos.y - from.y, pos.z - from.z);
    }
    return { pos, obstructed };
  }

  /** stone on the line from a to b (the last 0.6 m is the dolphin's own, which may itself be touching stone) */
  private stoneOnLine(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(len / DEEP_CAM.STEP));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if ((1 - t) * len < 0.6) break;
      if (this.solid(a.x + dx * t, a.y + dy * t, a.z + dz * t, this.n) < DEEP_CAM.SIGHT) return true;
    }
    return false;
  }

  losClear(a: Vector3, b: Vector3): boolean {
    if (!this.inner.losClear(a, b)) return false;
    if (this.stoneOnLine(a, b)) { this.stats.sight++; return false; }
    return true;
  }

  /**
   * The lens itself, as the page draws with it (reading only): the water round the eye, round the near plane's middle
   * and four corners, the eye's distance from the dolphin's middle and whether stone lies on the line between them.
   */
  measureLens(cam: LensLike, dolphin: { x: number; y: number; z: number }): void {
    const p = cam.position, q = cam.quaternion, L = this.lens;
    L.eye = this.solid(p.x, p.y, p.z, this.n);
    // the camera's own right, up and forward (it looks down its own -z)
    const xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z, xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z;
    const rx = 1 - 2 * (yy + zz), ry = 2 * (xy + wz), rz = 2 * (xz - wy);
    const ux = 2 * (xy - wz), uy = 1 - 2 * (xx + zz), uz = 2 * (yz + wx);
    const fx = -2 * (xz + wy), fy = -2 * (yz - wx), fz = -(1 - 2 * (xx + yy));
    const nr = cam.near, hh = Math.tan(((cam.fov || 55) * Math.PI) / 360) * nr, hw = hh * (cam.aspect || 16 / 9);
    const cx = p.x + fx * nr, cy = p.y + fy * nr, cz = p.z + fz * nr;
    let near = this.solid(cx, cy, cz, this.n);
    for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
      const v = this.solid(cx + rx * hw * a + ux * hh * b, cy + ry * hw * a + uy * hh * b, cz + rz * hw * a + uz * hh * b, this.n);
      if (v < near) near = v;
    }
    L.near = near;
    L.dist = Math.hypot(p.x - dolphin.x, p.y - dolphin.y, p.z - dolphin.z);
    L.sight = !this.stoneOnLine(p, dolphin);
    L.measured++;
  }

  // ------------------------------------------------------------------ the swing (an experiment; off unless asked for)

  /** the boom allowed from `from` in the direction (azimuth a, elevation e) at length len, by the bed and by stone, m;
   *  `this.scratch` is left holding where it ends */
  private room(from: Vector3, len: number, a: number, e: number): number {
    const q = this.scratch!;
    const ce = Math.cos(e);
    q.set(from.x + Math.sin(a) * ce * len, from.y + Math.sin(e) * len, from.z + Math.cos(a) * ce * len);
    const r = this.inner.resolve(from, q);
    const t = this.stoneHit(from, r.pos);
    if (t !== null) r.pos.set(from.x + (r.pos.x - from.x) * t, from.y + (r.pos.y - from.y) * t, from.z + (r.pos.z - from.z) * t);
    q.copy(r.pos);
    return Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z);
  }

  /** one eased step of v toward goal (the rig's own critically damped form, with a top speed) */
  private ease(key: 'yaw' | 'lift', vel: 'vYaw' | 'vLift', goal: number, dt: number): void {
    const sw = this.sw, S = DEEP_SWING;
    const omega = 2 / (S.T90_S * T90_TO_SMOOTH), x = omega * dt, decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = sw[key] - goal, temp = (sw[vel] + omega * change) * dt;
    let v = (sw[vel] - omega * temp) * decay, next = goal + (change + temp) * decay;
    const most = S.MAX_RATE * dt;
    if (Math.abs(next - sw[key]) > most) { next = sw[key] + Math.sign(next - sw[key]) * most; v = Math.sign(v || next - sw[key]) * Math.min(Math.abs(v), S.MAX_RATE); }
    sw[key] = next; sw[vel] = v;
  }

  /**
   * The chase boom of this frame with the swing on. `straight` is where the boom was cut as always. Returns null to
   * leave that answer exactly as it is (the boom has its room and no swing is in use; or the player's look has the
   * view and none is left to undo; or no direction has room), or where the eye may be along the eased direction.
   */
  private swung(from: Vector3, to: Vector3, straight: Vector3): Vector3 | null {
    const S = DEEP_SWING, sw = this.sw, dt = this.dtS, T = this.swingStats;
    const bx = to.x - from.x, by = to.y - from.y, bz = to.z - from.z, len = Math.hypot(bx, by, bz);
    if (len < 1e-3) return null;
    if (!this.scratch) { this.scratch = to.clone(); this.held = to.clone(); }
    // (a boom the rig itself wants shorter than SHORT_M is never "short")
    const need = Math.min(S.SHORT_M, len) - 1e-3;
    const got = Math.hypot(straight.x - from.x, straight.y - from.y, straight.z - from.z);
    const short = got < need;
    if (short) T.shortFrames++;
    sw.shortS = short ? sw.shortS + dt : 0;
    const a0 = Math.atan2(bx, bz), e0 = Math.asin(Math.max(-1, Math.min(1, by / len)));
    const liftOf = (elevDeg: number): number => (Number.isNaN(elevDeg) ? 0 : Math.max(MIN_ELEV, Math.min(MAX_ELEV, (elevDeg * Math.PI) / 180)) - e0);

    // ---- which direction is wanted
    if (this.pointer) {
      // the player's own look has the view: nothing is added to it, and whatever was is eased away
      sw.goal = false; sw.clearS = 0; sw.shortS = 0;
    } else if (!sw.goal) {
      if (short && sw.shortS >= S.DWELL_S) {
        // (a swing on its way back that is wanted again keeps its side)
        if (this.pick(from, len, a0, e0, need, sw.on ? (Math.abs(sw.yaw) > 0.02 ? Math.sign(sw.yaw) : sw.lift > 0.02 ? 2 : sw.lift < -0.02 ? 3 : 0) : 0)) { sw.goal = true; sw.clearS = 0; T.wanted++; if (!sw.on) { sw.on = true; sw.run = 0; T.began++; } }
        else T.noRoom++;
      }
    } else {
      sw.clearS = short ? 0 : sw.clearS + dt;
      if (sw.clearS >= (Math.max(Math.abs(sw.yaw), Math.abs(sw.lift)) > S.HOLD_FROM_RAD ? S.BACK_S : dt) && this.wayBackOpen(from, len, a0, e0, need)) sw.goal = false;
      else if (this.room(from, len, a0 + sw.goalYaw, e0 + liftOf(sw.goalElev)) < need - S.KEEP_SLACK_M) {
        // the direction in use has lost its room: another on the same side or above, or back behind (never straight
        // across to the other side: that is a new swing, begun from behind like any other)
        const was = sw.goalYaw;
        if (this.pick(from, len, a0, e0, need, Math.sign(was) || (liftOf(sw.goalElev) < 0 ? 3 : 2))) { T.changed++; if (was * sw.goalYaw < 0) T.reversed++; }
        else { sw.goal = false; sw.shortS = 0; if (short) T.noRoom++; }
      }
    }

    // ---- ease toward it
    this.ease('yaw', 'vYaw', sw.goal ? sw.goalYaw : 0, dt);
    this.ease('lift', 'vLift', sw.goal ? liftOf(sw.goalElev) : 0, dt);
    if (!sw.goal && Math.abs(sw.yaw) < S.DONE_RAD && Math.abs(sw.lift) < S.DONE_RAD) { sw.on = false; sw.yaw = 0; sw.lift = 0; sw.vYaw = 0; sw.vLift = 0; }
    if (!sw.on) return null;
    T.frames++; sw.run++; if (sw.run > T.longestFrames) T.longestFrames = sw.run;
    T.mostYawDeg = Math.max(T.mostYawDeg, Math.round(Math.abs(sw.yaw) * 180 / Math.PI));
    T.mostLiftDeg = Math.max(T.mostLiftDeg, Math.round(sw.lift * 180 / Math.PI));
    T.mostDropDeg = Math.max(T.mostDropDeg, Math.round(-sw.lift * 180 / Math.PI));
    // where the eye may be that way: the same walk out from the dolphin as any boom, cut by the bed and by stone
    this.room(from, len, a0 + sw.yaw, Math.max(MIN_ELEV, Math.min(MAX_ELEV, e0 + sw.lift)));
    return this.held!.copy(this.scratch!);
  }

  /**
   * The first direction with `need` metres of boom. A new swing (`keep` 0) tries, as DEEP_SWING orders them: round the
   * dolphin at the boom's own height, nearest first, the side the eye already is on before the other (or failing
   * that the side the stone that cut the boom faces); then above it; then below it. Where the stone that cut the
   * boom is a ceiling, below comes first. A swing in use that has lost its room (`keep` 1 or -1: its side; 2: it was
   * above; 3: it was below) tries its own kind first, then the others, and never the other side. Sets the goal;
   * false when none has room.
   */
  private pick(from: Vector3, len: number, a0: number, e0: number, need: number, keep: number): boolean {
    const S = DEEP_SWING, sw = this.sw;
    const round = (sgn: number, deg: number): boolean => {
      const yaw = (sgn * deg * Math.PI) / 180;
      if (this.room(from, len, a0 + yaw, e0) < need) return false;
      sw.goalYaw = yaw; sw.goalElev = NaN; return true;
    };
    const elev = (list: readonly number[], up: boolean): boolean => {
      for (const deg of list) {
        const e = Math.max(MIN_ELEV, Math.min(MAX_ELEV, (deg * Math.PI) / 180));
        if (up ? e <= e0 + 0.05 : e >= e0 - 0.05) continue;
        if (this.room(from, len, a0, e) >= need) { sw.goalYaw = 0; sw.goalElev = deg; return true; }
      }
      return false;
    };
    const ups = (): boolean => elev(S.UP_DEG, true), downs = (): boolean => elev(S.DOWN_DEG, false);
    if (keep === 1 || keep === -1) {
      for (const deg of S.ROUND_DEG) if (round(keep, deg)) return true;
      return ups() || downs();
    }
    if (keep === 2 && ups()) return true;
    if (keep === 3 && downs()) return true;
    // what cut the boom: the stone at the place the boom was cut (its way out), for the side and for a ceiling
    const ce = Math.cos(e0), reach = Math.min(len, S.SHORT_M);
    const near = this.solid(from.x + Math.sin(a0) * ce * reach, from.y + Math.sin(e0) * reach, from.z + Math.cos(a0) * ce * reach, this.n);
    const nx = this.n.x, ny = this.n.y, nz = this.n.z;
    if (keep === 0 && near < 2 && ny < S.CEILING_NY && downs()) return true;
    let side = 0;
    if (this.eyeAt.known) {
      const off = wrap(Math.atan2(this.eyeAt.x - from.x, this.eyeAt.z - from.z) - a0);
      if (Math.abs(off) > 0.05 && Math.abs(off) < 2.6) side = Math.sign(off);
    }
    // (failing that, away from the stone that cut the boom)
    if (!side) side = nx * Math.cos(a0) - nz * Math.sin(a0) >= 0 ? 1 : -1;
    for (const deg of S.ROUND_DEG) for (const sgn of [side, -side]) if (round(sgn, deg)) return true;
    return (keep !== 2 && ups()) || (keep !== 3 && downs());
  }

  /** from the direction in use back to straight behind, every BACK_EVERY_DEG: each has its room */
  private wayBackOpen(from: Vector3, len: number, a0: number, e0: number, need: number): boolean {
    const S = DEEP_SWING, sw = this.sw;
    const span = Math.max(Math.abs(sw.yaw), Math.abs(sw.lift));
    const parts = Math.max(1, Math.ceil(span / ((S.BACK_EVERY_DEG * Math.PI) / 180)));
    for (let i = 0; i < parts; i++) {
      const k = i / parts;
      if (this.room(from, len, a0 + sw.yaw * k, Math.max(MIN_ELEV, Math.min(MAX_ELEV, e0 + sw.lift * k))) < need - S.KEEP_SLACK_M) return false;
    }
    return true;
  }
}
