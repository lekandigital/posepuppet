// Periodic-motion (stroke) detection — the Rowing primitive, designed for
// reuse (Dolphin's dive cycle is the same detector on a different axis).
// Lives in the package because landmarks never cross the transport: games
// receive rate/phase/amplitude, never wrists.
//
// Signal: per-arm wrist fore-aft extension in the torso basis, normalized
// by arm length (the handsForward substrate, signed and un-rested — an
// oscillation detector cares about excursion, not absolute pose). Reversal
// detection is a position Schmitt trigger on the mean signal: a reversal
// registers when the signal retreats `reversalHys` from the running
// extremum — immune to velocity noise in MediaPipe z, which a
// zero-crossing velocity detector is not (measured: the velocity sign
// flickers near the turn even after One Euro).
//
// Cycle anatomy: CATCH (front extremum, hands furthest forward) → DRIVE
// (pull back) → FINISH (rear extremum) → RECOVERY (return forward). A
// stroke counts at the FINISH — the moment the pull completes and a boat
// would surge — if the drive excursion clears `minAmp` and the timing is
// physiologically sane. Everything runs on frame timestamps only, so a
// recorded stream replays byte-identically.

import { LM } from './lm';
import { OneEuro } from './oneEuro';
import type { BodyStroke, LandmarkPoint, StrokeConfig } from './types';

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

type Direction = 'unknown' | 'forward' | 'backward';
/** v2 adds 'rest': a finish confirmed by the hands resting there, waiting for the next reach */
type DirectionV2 = Direction | 'rest';

export class StrokeDetector {
  private fMean: OneEuro;
  private fL: OneEuro;
  private fR: OneEuro;

  private dir: Direction = 'unknown';
  /** running extremum of the filtered mean since the last reversal */
  private ext = 0;
  private extTs = 0;
  private extL = 0;
  private extR = 0;
  private hasExt = false;
  /** in 'unknown' we track both ends until one breaks the hysteresis */
  private unkMin = 0;
  private unkMax = 0;

  private lastCatch: { ts: number; pos: number; posL: number; posR: number } | null = null;
  private lastFinish: { ts: number; pos: number; posL: number; posR: number } | null = null;
  private prevFinishTs: number | null = null;

  private periodEmaMs: number | null = null;
  private lastSeenTs: number | null = null;

  private count = 0;
  private rate = 0;
  private ampL = 0;
  private ampR = 0;
  private active = false;

  constructor(private cfg: StrokeConfig) {
    this.fMean = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
    this.fL = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
    this.fR = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
  }

  configure(cfg: StrokeConfig): void {
    this.cfg = cfg;
    this.fMean.minCutoff = cfg.oneEuro.minCutoff;
    this.fMean.beta = cfg.oneEuro.beta;
    this.fL.minCutoff = cfg.oneEuro.minCutoff;
    this.fL.beta = cfg.oneEuro.beta;
    this.fR.minCutoff = cfg.oneEuro.minCutoff;
    this.fR.beta = cfg.oneEuro.beta;
  }

  reset(): void {
    this.fMean.reset();
    this.fL.reset();
    this.fR.reset();
    this.dir = 'unknown';
    this.hasExt = false;
    this.lastCatch = null;
    this.lastFinish = null;
    this.prevFinishTs = null;
    this.periodEmaMs = null;
    this.lastSeenTs = null;
    this.count = 0;
    this.rate = 0;
    this.ampL = 0;
    this.ampR = 0;
    this.active = false;
  }

  /**
   * Advance one frame. `fwdL`/`fwdR` are per-arm wrist fore-aft extension in
   * arm-length units (null = that arm unavailable this frame). Call with
   * both null on dropout/low-confidence frames — rhythm decays, never spikes.
   */
  step(tsMs: number, fwdL: number | null, fwdR: number | null): void {
    if (fwdL === null && fwdR === null) {
      this.decay(tsMs);
      return;
    }
    const raw = fwdL !== null && fwdR !== null ? (fwdL + fwdR) / 2 : (fwdL ?? fwdR)!;
    const pos = this.fMean.filter(raw, tsMs);
    // A one-armed frame reuses the mean for the missing side: amplitude
    // stays defined and symmetric-by-default rather than collapsing to 0.
    const posL = fwdL !== null ? this.fL.filter(fwdL, tsMs) : pos;
    const posR = fwdR !== null ? this.fR.filter(fwdR, tsMs) : pos;

    // Rhythm staleness: no reversal for maxPeriodMs = the cycle is broken.
    const lastRevTs = Math.max(this.lastCatch?.ts ?? -Infinity, this.lastFinish?.ts ?? -Infinity);
    if (Number.isFinite(lastRevTs) && tsMs - lastRevTs > this.cfg.maxPeriodMs) {
      this.active = false;
      this.prevFinishTs = null; // next stroke starts a fresh period estimate
    }
    this.decayRate(tsMs);
    this.lastSeenTs = tsMs;

    const hys = this.cfg.reversalHys;

    if (this.dir === 'unknown') {
      if (!this.hasExt) {
        this.unkMin = pos;
        this.unkMax = pos;
        this.hasExt = true;
        this.setExt(pos, tsMs, posL, posR);
        return;
      }
      this.unkMin = Math.min(this.unkMin, pos);
      this.unkMax = Math.max(this.unkMax, pos);
      if (pos > this.unkMin + hys) {
        this.dir = 'forward'; // moving toward the camera (recovery-like)
        this.setExt(pos, tsMs, posL, posR);
      } else if (pos < this.unkMax - hys) {
        this.dir = 'backward'; // pulling back (drive-like)
        this.setExt(pos, tsMs, posL, posR);
      }
      return;
    }

    if (this.dir === 'forward') {
      if (pos >= this.ext) {
        this.setExt(pos, tsMs, posL, posR);
      } else if (this.ext - pos > hys) {
        this.onCatch(); // front extremum: the catch — drive begins
        this.dir = 'backward';
        this.setExt(pos, tsMs, posL, posR);
      }
      return;
    }

    // dir === 'backward'
    if (pos <= this.ext) {
      this.setExt(pos, tsMs, posL, posR);
    } else if (pos - this.ext > hys) {
      this.onFinish(); // rear extremum: the finish — a completed pull
      this.dir = 'forward';
      this.setExt(pos, tsMs, posL, posR);
    }
  }

  /** Dropout path: nothing to measure — rate/activity decay, state holds. */
  decay(tsMs: number): void {
    this.decayRate(tsMs);
    const lastRevTs = Math.max(this.lastCatch?.ts ?? -Infinity, this.lastFinish?.ts ?? -Infinity);
    if (Number.isFinite(lastRevTs) && tsMs - lastRevTs > this.cfg.maxPeriodMs) {
      this.active = false;
      this.prevFinishTs = null;
    }
    this.lastSeenTs = tsMs;
    // The filters and extremum state deliberately survive short dropouts —
    // a flickering track must not restart the cycle every few frames.
  }

  snapshot(tsMs: number): BodyStroke {
    return {
      active: this.active,
      count: this.count,
      rate: this.rate,
      phase: this.phaseAt(tsMs),
      ampL: this.ampL,
      ampR: this.ampR,
    };
  }

  private setExt(pos: number, tsMs: number, posL: number, posR: number): void {
    this.ext = pos;
    this.extTs = tsMs;
    this.extL = posL;
    this.extR = posR;
    this.hasExt = true;
  }

  private onCatch(): void {
    this.lastCatch = { ts: this.extTs, pos: this.ext, posL: this.extL, posR: this.extR };
  }

  private onFinish(): void {
    const finish = { ts: this.extTs, pos: this.ext, posL: this.extL, posR: this.extR };
    const c = this.lastCatch;
    this.lastFinish = finish;
    if (!c) return;

    const driveMs = finish.ts - c.ts;
    const amp = c.pos - finish.pos; // catch is forward of finish for a real pull
    if (driveMs < this.cfg.minHalfPeriodMs || driveMs > this.cfg.maxPeriodMs) return;
    if (amp < this.cfg.minAmp) return;

    // A stroke. Period from finish-to-finish (steadier than catch-to-catch
    // when the recovery is lazy, which relaxed rowing is).
    this.count++;
    this.ampL = clamp(c.posL - finish.posL, 0, 1);
    this.ampR = clamp(c.posR - finish.posR, 0, 1);
    if (this.prevFinishTs !== null) {
      const period = finish.ts - this.prevFinishTs;
      if (period >= 2 * this.cfg.minHalfPeriodMs && period <= this.cfg.maxPeriodMs) {
        this.periodEmaMs =
          this.periodEmaMs === null ? period : this.periodEmaMs + (period - this.periodEmaMs) * 0.4;
        this.rate = 1000 / this.periodEmaMs;
        this.active = true;
      }
    }
    this.prevFinishTs = finish.ts;
  }

  /** Rate decays toward 0 once the rhythm is stale (τ = rateDecayTauMs). */
  private decayRate(tsMs: number): void {
    if (this.lastSeenTs === null || this.rate === 0) return;
    const lastRevTs = Math.max(this.lastCatch?.ts ?? -Infinity, this.lastFinish?.ts ?? -Infinity);
    const stale = !Number.isFinite(lastRevTs) || tsMs - lastRevTs > this.cfg.maxPeriodMs;
    if (!stale) return;
    const dtMs = Math.max(tsMs - this.lastSeenTs, 0);
    this.rate *= Math.exp(-dtMs / this.cfg.rateDecayTauMs);
    if (this.rate < 0.02) this.rate = 0;
  }

  /** 0 at the catch, ~0.5 at the finish, →1 approaching the next catch.
   *  An estimate against the running period — feedback UI, not physics. */
  private phaseAt(tsMs: number): number {
    if (!this.active || !this.lastCatch || this.periodEmaMs === null) return 0;
    return clamp((tsMs - this.lastCatch.ts) / this.periodEmaMs, 0, 0.999);
  }
}

// ====================================================================================================
// Stroke detector, version 2 — OPT-IN (cfg.stroke.v2). When cfg.stroke.v2 is absent the pipeline runs
// the original detector above untouched, byte for byte (the golden signal streams prove it).
// Added by prompt 03 Oars of the Tidewater game (2026-12-06) for rowing.
//
// Why a second detector (measured on two real landmark tapes and their source clips):
//   1. On a performer who made SIX pulls with rests, the original counted TEN: the four extra were
//      wobbles of the hands' depth during the reach. Its hysteresis is a fixed 0.06 arm lengths and
//      nothing relates a stroke's size to the player's own.
//   2. It then reported 45 to 59 strokes a minute, because the rate is averaged over the false counts.
//   3. Depth is what a camera reads worst. On both tapes the wrists' HEIGHT in the picture (which a
//      camera reads well) carries the stroke as clearly as their depth does: hands out in front sit
//      near shoulder height, hands drawn in sit lower.
//   4. Nothing said how LONG a stroke was against the player's own reach, or whether the hips and
//      knees bent, so a wrist flick and a full stroke could not be told apart by the game.
//   5. The rate (and so the boat) only existed from the second counted stroke.
//
// Version 2:
//   - the hands are read along a STROKE LINE that mixes the picture plane with depth: wrist height
//     relative to the shoulder (picture plane) and wrist reach toward the camera (depth), in arm
//     lengths. The line starts as an even mix and turns toward the way this player actually rows
//     (learnt from their own counted strokes), so a style that lives in the picture plane is read
//     there. In the 'side' stance (the player side-on to the camera) forward reach is the wrists'
//     travel ACROSS the picture, and nothing depends on depth at all;
//   - the unit is the player's own ARM LENGTH, measured here from the bones (shoulder to elbow plus
//     elbow to wrist, the longest it has been seen: an arm pointing at the camera reads short). The
//     pipeline's own arm length is a straight line from shoulder to wrist at whatever moment
//     "neutral" was taken, which without a standing start can be mid-stroke with the elbows bent
//     (measured: 0.41 m for a 0.57 m arm);
//   - every threshold is a fraction of the player's own REACH (calibrated, or learnt from their
//     longest recent strokes, never less than a floor): the hysteresis that separates a wobble from
//     a reversal, and the smallest pull that counts;
//   - a pull is timed from when the hands LEAVE the catch, not from when they arrived there, so a
//     pull after a long pause is still a pull; and it is confirmed either when the hands start
//     forward again or when they have rested at the finish for a moment, so the last stroke of a
//     bout is counted too. A pull made in two stages with a pause between is ONE stroke: the
//     second stage lengthens the first (the performer's first pull is one of these);
//   - each counted stroke carries its `length` (against the reach), its `hinge` (how far the
//     shoulders dropped toward the ankles through the stroke, measured in the PICTURE: a full
//     stroke bends the hips and knees, an arms-only one does not) and a `quality` (length, hinge
//     and steadiness of the rhythm, 0..1). The hinge is only asked of a player whose legs are in
//     view: a trunk rocking toward the camera is depth, and on the performer's tape (legs straight
//     throughout) the depth of her trunk swung 18 degrees with her arms. Seated or framed from the
//     waist up, quality is length and steadiness alone. Side-on, the trunk's swing is in the
//     picture and counts as well;
//   - `phase` is MEASURED from where the hands are: 0 at the catch, rising to 0.5 × length through
//     the pull, 0.5 to 1 through the recovery. A boat can put its blades where the hands are;
//   - the first counted stroke already yields a provisional rate (from its own duration), and
//     `active` is true from the first pull;
//   - hands above the shoulders are a gesture (boarding, stepping off), never a stroke.
//
// Everything runs on frame timestamps only: a recorded stream replays byte-identically.
// Validated on the two real tapes (6 of 6 and 24 of about 24) and on synthetic strokes from 18 to 36
// a minute (apps/tidewater-dolphin/test/arcade/row/stroke.ts). NOT validated on a person who hinges:
// neither real tape has one. The 'side' stance has only ever seen a synthetic body.

export type StrokeStance = 'facing' | 'side';

export interface StrokeV2Config {
  /** 'facing' the camera (the default), or 'side' on to it */
  stance: StrokeStance;
  oneEuro: { minCutoff: number; beta: number };
  /** the player's calibrated full reach along their stroke line, arm lengths; 0 = learn it from their own strokes */
  reach: number;
  /** the reach is never taken to be less than this (a wrist flick must not become "a full stroke") */
  reachFloor: number;
  /** Schmitt hysteresis, and the smallest pull that counts, as fractions of the reach */
  hysFrac: number;
  minFrac: number;
  /** a pull must last between these (ms) */
  minDriveMs: number;
  maxDriveMs: number;
  /** hands resting this long at the finish confirm the stroke without waiting for the next reach (ms) */
  dwellMs: number;
  /** two strokes further apart than this are separate bouts (ms) */
  maxPeriodMs: number;
  rateDecayTauMs: number;
  /** the stroke line before anything is learnt: weights of forward reach and of wrist height */
  line: { fwd: number; up: number };
  /** how quickly the line and the learnt reach follow the player's own strokes (0 = never) */
  learn: number;
  /** the hinge, in the picture: the shoulders' height above the ankles falls by hingeFloor (nothing: the
   *  measured wobble of a straight-legged rower is under 3 %) .. hingeDrop (a full hinge) of itself */
  hingeFloor: number;
  hingeDrop: number;
  /** side-on only: the trunk's swing in the picture, degrees, nothing .. full */
  hingeSwingFloorDeg: number;
  hingeSwingDeg: number;
  /** side-on and seated: a smaller swing is a full hinge */
  hingeSwingSeatedDeg: number;
  /** the share of a stroke's quality that needs the hinge */
  hingeShare: number;
  /** wrists this far above the shoulders (arm lengths) are a gesture, not rowing */
  gestureUp: number;
  visGate: number;
}

export function defaultStrokeV2(): StrokeV2Config {
  return {
    stance: 'facing',
    oneEuro: { minCutoff: 1.5, beta: 0.02 },
    reach: 0,
    // arm lengths along the stroke line. Measured: the performer's pulls 0.74 to 1.0, the fast
    // rower's 0.49 to 0.74, the synthetic body's full stroke 0.75
    reachFloor: 0.7,
    hysFrac: 0.2,
    minFrac: 0.3,
    minDriveMs: 160,
    maxDriveMs: 2600,
    dwellMs: 450,
    maxPeriodMs: 4000,
    rateDecayTauMs: 700,
    line: { fwd: 0.7071, up: 0.7071 },
    learn: 0.25,
    hingeFloor: 0.03,
    hingeDrop: 0.1,
    hingeSwingFloorDeg: 4,
    hingeSwingDeg: 22,
    hingeSwingSeatedDeg: 14,
    hingeShare: 0.3,
    gestureUp: 0.3,
    visGate: 0.5,
  };
}

/** Fill a partial v2 config (as it arrives through mergeConfig) with the defaults. */
export function resolveStrokeV2(over: Partial<StrokeV2Config> | undefined): StrokeV2Config {
  const d = defaultStrokeV2();
  const o = over ?? {};
  return { ...d, ...o, oneEuro: { ...d.oneEuro, ...(o.oneEuro ?? {}) }, line: { ...d.line, ...(o.line ?? {}) } };
}

interface Turn { ts: number; s: number; f: number; u: number; sL: number; sR: number }

export class StrokeV2 {
  private fF: OneEuro; private fU: OneEuro;
  private fLF: OneEuro; private fLU: OneEuro; private fRF: OneEuro; private fRU: OneEuro;
  private fPitch: OneEuro; private fDrop: OneEuro;

  /** the stroke line (unit), and the learnt catch-minus-finish vector behind it */
  private az: number; private au: number;
  private dF: number; private dU: number;
  private learnt: number;

  private dir: DirectionV2 = 'unknown';
  private ext: Turn = { ts: 0, s: 0, f: 0, u: 0, sL: 0, sR: 0 };
  /** resting at the finish: the lowest point of the current rest, and since when */
  private dwellS = 0; private dwellTs = 0;
  /** the pull in hand is the second stage of a stroke already counted */
  private extending = false;
  private steady = 0.5;
  /** the period in hand is a guess from one pull's own duration */
  private provisional = false;
  /** the last time the hands were still at the forward extremum (a pull is timed from here) */
  private leaveTs = 0;
  private unkMin: Turn | null = null;
  private unkMax: Turn | null = null;
  private lastCatch: Turn | null = null;
  private lastFinish: Turn | null = null;
  private prevFinishTs: number | null = null;
  private lastRevTs: number | null = null;
  private lastSeenTs: number | null = null;
  private prevS: number | null = null;
  private quietMs = 0;
  private armed = false;
  private armAfterTs = 0;
  private face = 0;
  /** the player's arm length, m (0 = not seen yet) */
  private armLen = 0;

  private periodEmaMs: number | null = null;
  private count = 0;
  private rate = 0;
  private active = false;
  private ampL = 0; private ampR = 0;
  private length = 0; private hinge = 0; private quality = 0;
  private lastExc = 0;
  private driveMax = 0; private recMax = 0;

  // hinge window (since the previous finish)
  private statRef: number | null = null;
  private dropLo = 0; private dropHi = 0; private hasDrop = false;
  private pitchLo = 0; private pitchHi = 0; private hasPitch = false;
  /** the last counted stroke's hinge could be measured (legs in view, or side-on) */
  private hingeSeen = false;
  /** frames measured so far: the first half second after tracking begins is not used for the hinge
   *  (the continuity filter's first frames are not yet the body's true size) */
  private seen = 0;

  constructor(private cfg: StrokeV2Config) {
    const e = cfg.oneEuro;
    this.fF = new OneEuro(e.minCutoff, e.beta); this.fU = new OneEuro(e.minCutoff, e.beta);
    this.fLF = new OneEuro(e.minCutoff, e.beta); this.fLU = new OneEuro(e.minCutoff, e.beta);
    this.fRF = new OneEuro(e.minCutoff, e.beta); this.fRU = new OneEuro(e.minCutoff, e.beta);
    this.fPitch = new OneEuro(1.2, 0.01); this.fDrop = new OneEuro(1.2, 0.01);
    const n = Math.hypot(cfg.line.fwd, cfg.line.up) || 1;
    this.az = cfg.line.fwd / n; this.au = cfg.line.up / n;
    this.learnt = cfg.reachFloor;
    this.dF = this.az * cfg.reachFloor; this.dU = this.au * cfg.reachFloor;
  }

  /** the reach every threshold is a fraction of, arm lengths along the stroke line */
  reach(): number {
    return Math.max(this.cfg.reachFloor, this.cfg.reach > 0 ? this.cfg.reach : this.learnt);
  }

  /** diagnostics for the tuner and the tests (no landmarks) */
  debug(): { line: [number, number]; reach: number; dir: DirectionV2; armed: boolean; armLen: number; lastExc: number } {
    return { line: [this.az, this.au], reach: this.reach(), dir: this.dir, armed: this.armed, armLen: this.armLen, lastExc: this.lastExc };
  }

  /**
   * Advance one frame. `world` = metric landmarks in the package's MIRRORED convention (MediaPipe
   * axes: y down, z negative toward the camera), or null on a dropout / low-confidence frame;
   * `norm` = the same landmarks in the picture (y down, 0..1); `seated` = the pipeline's seated flag.
   */
  step(tsMs: number, world: LandmarkPoint[] | null, norm: LandmarkPoint[] | null, seated: boolean): void {
    const c = this.cfg;
    if (!world || world.length < 33) { this.idle(tsMs); return; }
    // the arm's length, from its bones: the longest seen (rises over a few frames, barely falls)
    let bones = 0, nb = 0;
    for (const [sI, eI, wI] of [[LM.leftShoulder, LM.leftElbow, LM.leftWrist], [LM.rightShoulder, LM.rightElbow, LM.rightWrist]] as const) {
      const sh = world[sI], el = world[eI], wr = world[wI];
      if (Math.min(sh.visibility, el.visibility, wr.visibility) < c.visGate) continue;
      bones += Math.hypot(el.x - sh.x, el.y - sh.y, el.z - sh.z) + Math.hypot(wr.x - el.x, wr.y - el.y, wr.z - el.z);
      nb++;
    }
    if (nb > 0) {
      const b = bones / nb;
      if (this.armLen === 0) this.armLen = b;
      else this.armLen += b > this.armLen ? (b - this.armLen) * 0.08 : (b - this.armLen) * 0.0002;
    }
    const armLen = this.armLen;
    if (!(armLen > 0.1)) { this.idle(tsMs); return; }
    const arm = (sI: number, wI: number): { x: number; up: number; tw: number } | null => {
      const s = world[sI], w = world[wI];
      if (Math.min(s.visibility, w.visibility) < c.visGate) return null;
      return { x: (w.x - s.x) / armLen, up: -(w.y - s.y) / armLen, tw: -(w.z - s.z) / armLen };
    };
    // mirrored landmarks: the "left" slots hold the user's own RIGHT arm (as the original detector)
    const R = arm(LM.leftShoulder, LM.leftWrist);
    const L = arm(LM.rightShoulder, LM.rightWrist);
    if (!L && !R) { this.idle(tsMs); return; }

    // which way is forward: toward the camera, or (side-on) across the picture toward the nose
    let f = 1;
    const side = c.stance === 'side';
    if (side) {
      const nose = world[LM.nose];
      const scx = (world[LM.leftShoulder].x + world[LM.rightShoulder].x) / 2;
      if (nose.visibility >= 0.4) this.face += ((nose.x - scx > 0 ? 1 : -1) - this.face) * 0.1;
      f = this.face >= 0 ? 1 : -1;
    }
    const fwd = (a: { x: number; tw: number }): number => (side ? a.x * f : a.tw);
    const rawF = L && R ? (fwd(L) + fwd(R)) / 2 : fwd((L ?? R)!);
    const rawU = L && R ? (L.up + R.up) / 2 : (L ?? R)!.up;
    const F = this.fF.filter(rawF, tsMs), U = this.fU.filter(rawU, tsMs);
    const s = F * this.az + U * this.au;
    // a one-armed frame reuses the mean for the missing side (amplitude stays defined)
    const sL = L ? this.fLF.filter(fwd(L), tsMs) * this.az + this.fLU.filter(L.up, tsMs) * this.au : s;
    const sR = R ? this.fRF.filter(fwd(R), tsMs) * this.az + this.fRU.filter(R.up, tsMs) * this.au : s;
    const dtMs = this.lastSeenTs === null ? 33 : Math.min(Math.max(tsMs - this.lastSeenTs, 1), 250);

    // ---- the hinge, in the picture: how far the shoulders drop toward the ankles (legs in view,
    // not seated), and, side-on only, how far the trunk swings
    this.seen++;
    if (this.seen > 15 && norm && norm.length >= 33 && !seated) {
      const ls = norm[LM.leftShoulder], rs = norm[LM.rightShoulder], la = norm[LM.leftAnkle], ra = norm[LM.rightAnkle];
      if (Math.min(ls.visibility, rs.visibility, la.visibility, ra.visibility) >= c.visGate) {
        const stature = (la.y + ra.y) / 2 - (ls.y + rs.y) / 2;
        if (stature > 0.05) {
          if (this.statRef === null || stature > this.statRef) this.statRef = this.statRef === null ? stature : this.statRef + (stature - this.statRef) * 0.3;
          else this.statRef += (stature - this.statRef) * 0.002;
          const drop = this.fDrop.filter(Math.max(0, 1 - stature / this.statRef), tsMs);
          if (!this.hasDrop) { this.dropLo = this.dropHi = drop; this.hasDrop = true; }
          else { this.dropLo = Math.min(this.dropLo, drop); this.dropHi = Math.max(this.dropHi, drop); }
        }
      }
    }
    if (side && this.seen > 15) {
      const ls = world[LM.leftShoulder], rs = world[LM.rightShoulder], lh = world[LM.leftHip], rh = world[LM.rightHip];
      if (Math.min(lh.visibility, rh.visibility) >= 0.3) {
        const up = -((ls.y + rs.y) / 2 - (lh.y + rh.y) / 2);
        const lean = ((ls.x + rs.x) / 2 - (lh.x + rh.x) / 2) * f;
        if (up > 0.05) {
          const pitch = this.fPitch.filter((Math.atan2(lean, up) * 180) / Math.PI, tsMs);
          if (!this.hasPitch) { this.pitchLo = this.pitchHi = pitch; this.hasPitch = true; }
          else { this.pitchLo = Math.min(this.pitchLo, pitch); this.pitchHi = Math.max(this.pitchHi, pitch); }
        }
      }
    }

    this.stale(tsMs);
    this.lastSeenTs = tsMs;

    // ---- hands above the shoulders: a gesture (boarding, stepping off). Not rowing, and whatever
    // the arms do on the way back down is not a pull: wait for them to settle
    if (rawU > c.gestureUp) {
      this.disarm(tsMs);
      this.prevS = s;
      return;
    }
    const speed = this.prevS === null ? 0 : (Math.abs(s - this.prevS) / dtMs) * 1000;
    this.prevS = s;
    this.quietMs = speed < 0.5 ? this.quietMs + dtMs : 0;
    if (!this.armed) {
      if (this.quietMs >= 150 || tsMs >= this.armAfterTs + 1200) { this.armed = true; this.dir = 'unknown'; this.unkMin = this.unkMax = null; }
      else return;
    }

    const reach = this.reach();
    const hys = Math.max(0.05, c.hysFrac * reach);
    const here: Turn = { ts: tsMs, s, f: F, u: U, sL, sR };

    if (this.dir === 'unknown') {
      if (!this.unkMin || !this.unkMax) { this.unkMin = here; this.unkMax = here; this.leaveTs = tsMs; return; }
      if (s <= this.unkMin.s) this.unkMin = here;
      if (s >= this.unkMax.s) { this.unkMax = here; this.leaveTs = tsMs; }
      else if (s >= this.unkMax.s - 0.25 * hys) this.leaveTs = tsMs;
      if (s > this.unkMin.s + hys) {
        // reaching forward: a recovery is under way
        this.lastFinish = this.unkMin;
        this.dir = 'forward';
        this.setExt(here); this.leaveTs = tsMs;
        this.turned(tsMs);
        this.recMax = 0;
      } else if (s < this.unkMax.s - hys) {
        // pulling: a drive is under way, timed from when the hands left their forward extremum
        this.lastCatch = { ...this.unkMax, ts: this.leaveTs };
        this.dir = 'backward';
        this.setExt(here); this.dwellS = s; this.dwellTs = tsMs; this.extending = false;
        this.turned(tsMs);
        this.driveMax = 0;
      }
      this.track(reach, s);
      return;
    }

    if (this.dir === 'forward') {
      if (s >= this.ext.s) { this.setExt(here); this.leaveTs = tsMs; }
      else if (s >= this.ext.s - 0.25 * hys) this.leaveTs = tsMs;
      else if (this.ext.s - s > hys) {
        this.lastCatch = { ...this.ext, ts: this.leaveTs }; // the catch: the drive begins
        this.dir = 'backward';
        this.setExt(here); this.dwellS = s; this.dwellTs = tsMs; this.extending = false;
        this.turned(tsMs);
        this.driveMax = 0;
      }
      this.track(reach, s);
      return;
    }

    if (this.dir === 'rest') {
      // a finish already confirmed: the next reach begins the recovery; a further pull is the same
      // stroke's second stage
      if (s - this.ext.s > hys) {
        this.dir = 'forward';
        this.setExt(here); this.leaveTs = tsMs;
        this.turned(tsMs);
        this.recMax = 0;
      } else if (this.ext.s - s > hys) {
        this.dir = 'backward';
        this.extending = true;
        this.setExt(here); this.dwellS = s; this.dwellTs = tsMs;
        this.turned(tsMs);
      }
      this.track(reach, s);
      return;
    }

    // dir === 'backward'
    if (s <= this.ext.s) this.setExt(here);
    if (s < this.dwellS - 0.25 * hys) { this.dwellS = s; this.dwellTs = tsMs; }
    if (s - this.ext.s > hys) {
      this.onFinish(reach, seated); // the finish: a completed pull
      this.dir = 'forward';
      this.setExt(here); this.leaveTs = tsMs;
      this.turned(tsMs);
      this.recMax = 0;
    } else if (tsMs - this.dwellTs >= c.dwellMs && this.lastCatch && this.lastCatch.s - this.ext.s >= c.minFrac * reach) {
      this.onFinish(reach, seated); // the hands have come to rest at the finish
      this.dir = 'rest';
      this.turned(tsMs);
    }
    this.track(reach, s);
  }

  /** Dropout path: nothing to measure — rate and activity decay, state holds. */
  private idle(tsMs: number): void {
    this.stale(tsMs);
    this.lastSeenTs = tsMs;
  }

  snapshot(): BodyStroke {
    let phase = 0;
    if (this.active) {
      if (this.dir === 'backward' || this.dir === 'rest') phase = 0.5 * Math.min(this.driveMax, 1);
      else if (this.dir === 'forward') phase = Math.min(0.5 + 0.499 * this.recMax, 0.999);
    }
    return {
      active: this.active, count: this.count, rate: this.rate, phase,
      ampL: this.ampL, ampR: this.ampR, length: this.length, hinge: this.hinge, quality: this.quality,
    };
  }

  private setExt(t: Turn): void { this.ext = t; }

  private turned(tsMs: number): void { this.lastRevTs = tsMs; this.active = true; }

  /** where the hands are within the stroke, for `phase` (each half only ever advances) */
  private track(reach: number, s: number): void {
    if ((this.dir === 'backward' || this.dir === 'rest') && this.lastCatch) this.driveMax = Math.max(this.driveMax, clamp((this.lastCatch.s - s) / reach, 0, 1));
    else if (this.dir === 'forward' && this.lastFinish) this.recMax = Math.max(this.recMax, clamp((s - this.lastFinish.s) / Math.max(this.lastExc, 0.3 * reach), 0, 1));
  }

  private disarm(tsMs: number): void {
    this.armed = false;
    this.quietMs = 0;
    this.armAfterTs = tsMs;
    this.dir = 'unknown';
   
    this.unkMin = this.unkMax = null;
    this.active = false;
    this.prevFinishTs = null;
    this.extending = false;
  }

  private onFinish(reach: number, seated: boolean): void {
    const c = this.cfg;
    const fin = this.ext, cat = this.lastCatch;
    const extending = this.extending;
    this.extending = false;
    this.lastFinish = fin;
    if (!cat) return;
    const amp = cat.s - fin.s;
    const driveMs = fin.ts - cat.ts;
    this.lastExc = Math.max(amp, 0);
    const counted = amp >= c.minFrac * reach && driveMs >= c.minDriveMs && driveMs <= c.maxDriveMs;
    // the hinge window runs from finish to finish, counted or not
    const seen = this.hasDrop || this.hasPitch;
    const dropExc = this.hasDrop ? this.dropHi - this.dropLo : 0;
    const swing = this.hasPitch ? this.pitchHi - this.pitchLo : 0;
    this.hasDrop = this.hasPitch = false;
    if (!counted) return;

    const span = (v: number, lo: number, hi: number): number => clamp((v - lo) / Math.max(hi - lo, 1e-6), 0, 1);
    const hinge = seen ? Math.max(span(dropExc, c.hingeFloor, c.hingeDrop), span(swing, c.hingeSwingFloorDeg, seated ? c.hingeSwingSeatedDeg : c.hingeSwingDeg)) : 0;
    this.length = clamp(amp / reach, 0, 1);
    this.ampL = clamp(cat.sL - fin.sL, 0, 1);
    this.ampR = clamp(cat.sR - fin.sR, 0, 1);
    if (extending) {
      // the second stage of a stroke already counted: it is longer now, and nothing else changes
      this.hingeSeen = this.hingeSeen || seen;
      this.hinge = Math.max(this.hinge, hinge);
    } else {
      this.count++;
      this.hingeSeen = seen;
      this.hinge = hinge;
      // rhythm: finish to finish; the first stroke of a bout takes a provisional period from its own pull
      this.steady = 0.5;
      const period = this.prevFinishTs !== null ? fin.ts - this.prevFinishTs : null;
      if (period !== null && period >= 2 * c.minDriveMs && period <= c.maxPeriodMs) {
        // (a provisional period is a guess: the first measured one replaces it outright)
        if (this.periodEmaMs !== null && !this.provisional) this.steady = 1 - clamp(Math.abs(period - this.periodEmaMs) / this.periodEmaMs / 0.4, 0, 1);
        this.periodEmaMs = this.periodEmaMs === null || this.provisional ? period : this.periodEmaMs + (period - this.periodEmaMs) * 0.5;
        this.provisional = false;
      } else {
        this.periodEmaMs = clamp(driveMs / 0.4, 1000, 3400);
        this.provisional = true;
      }
      this.rate = 1000 / this.periodEmaMs;
      this.prevFinishTs = fin.ts;
    }
    // a hinge that cannot be seen (seated, or framed from the waist up) is not asked for
    const body = this.hingeSeen ? 1 - c.hingeShare + c.hingeShare * this.hinge : 1;
    this.quality = clamp(this.length * body * (0.8 + 0.2 * this.steady), 0, 1);

    // the player's own way of rowing: their reach, and the line their hands travel along
    if (c.learn > 0 && this.length >= 0.5) {
      this.learnt += (amp - this.learnt) * (amp > this.learnt ? 0.35 : 0.04);
      this.dF += (cat.f - fin.f - this.dF) * c.learn;
      this.dU += (cat.u - fin.u - this.dU) * c.learn;
      const n = Math.hypot(this.dF, this.dU);
      if (n > 0.2) {
        let z = Math.max(this.dF / n, 0.25), u = this.dU / n;
        const m = Math.hypot(z, u);
        z /= m; u /= m;
        this.az = z; this.au = u;
      }
    }
  }

  /** the rhythm is broken when nothing has turned for a little over a stroke */
  private stale(tsMs: number): void {
    if (this.lastRevTs === null) return;
    const limit = this.periodEmaMs !== null ? clamp(1.25 * this.periodEmaMs, 1400, this.cfg.maxPeriodMs) : 2500;
    if (tsMs - this.lastRevTs <= limit) return;
    this.active = false;
    this.prevFinishTs = null;
    if (this.lastSeenTs !== null && this.rate > 0) {
      const dtMs = Math.max(tsMs - this.lastSeenTs, 0);
      this.rate *= Math.exp(-dtMs / this.cfg.rateDecayTauMs);
      if (this.rate < 0.02) { this.rate = 0; this.periodEmaMs = null; }
    }
  }
}
