// Legs — the squat that dives, the fast stand that bursts, the quick shallow hop of porpoising,
// and the quality of each kick. OPT-IN (cfg.legs.on): when cfg.legs is absent or off the pipeline
// emits no `legs` block and no `swim.quality`, and every existing stream is byte-identical.
//
// Written by prompt 01 The Verb for the Tidewater game (2026-12-06). Why it exists, from the
// Dec 5 squat probe: a squat reads cleanly on the `crouch` axis, but "standing tall" cannot be
// read from `tallness` (a player calibrated standing cannot get taller). What CAN be read is how
// fast the player stands up out of a squat. That rate is the burst.
//
// Everything here is relative to the player's own calibration (the game's sea trial measures it
// and hands it in through the config): depth is a fraction of THEIR squat, power a multiple of
// THEIR standing speed, kick quality a fraction of THEIR kick. Nothing is in absolute body units.
//
// The measure that is read (the "tuck"), by framing:
//   legs     how far the hips have come down toward the ankles (full body in view). Leg bend only:
//            a torso ripple, which is a kick, lowers the shoulders but not the hips, so it cannot
//            be mistaken for a squat or a hop. Measured against the player's own standing leg
//            height (an upper envelope, re-seeded whenever upright is captured)
//   crouch   stature lost, as body-input's own raw crouch axis reports it (the fallback when the
//            ankles are out of view)
//   fold     how far the trunk is folded forward from the hips, from the torso basis against the
//            calibrated upright (waist-up and seated players: the dive is a forward fold)
// and the release, by framing:
//   stand    the tuck falling fast (stand up fast / sit tall fast)
//   reach    both arms thrown up while tucked (waist-up and seated players may use it instead)
//
// The axis shapers are not used: the shaped crouch axis is filtered at 1.2 Hz and slew-limited to
// 3 a second, which is right for steering depth and too slow to time a burst. This detector takes
// the RAW value and applies its own light filter, so a cue can be given within about 100 ms.
//
// Every timer runs on frame timestamps: a recorded stream replays byte-identically.
// NOT validated on a real person: no recording of a person squatting exists yet (2026-12-06).

import { OneEuro } from './oneEuro';
import type { BodyLegs } from './types';

export interface LegsConfig {
  /** the switch: false = no legs block, no swim.quality */
  on: boolean;
  /** which posture measure is the tuck */
  source: 'legs' | 'crouch' | 'fold';
  /** what releases a burst */
  release: 'stand' | 'reach' | 'either';

  // ---- the player's own calibration (raw units of the source; the game's sea trial sets these)
  /** the tuck at the player's own full squat (legs: 0..1 of LEG_FULL; crouch: 0..1 of the raw crouch axis; fold: 0..1 of FOLD_FULL_DEG) */
  squatDepth: number;
  /** the player's own fast stand: peak rate at which the tuck falls, raw units per second */
  standSpeed: number;
  /** the player's own arm throw: peak rate at which armsRaised rises, per second */
  raiseSpeed: number;
  /** swim.amp (0..1) of the player's own calibrated kick */
  kickDepth: number;
  /** the player's comfortable kick cadence, Hz */
  cadence: number;
  /** multiplies the target cadence (sprint events shift the band up) */
  bandShift: number;

  // ---- detector thresholds. Depths are fractions of squatDepth, rates multiples of standSpeed.
  filter: { minCutoff: number; beta: number };
  /** the rate is the slope of the filtered tuck over this window */
  rateWindowMs: number;
  /** a squat is under way above this depth, and over below `upDepth` */
  downDepth: number;
  upDepth: number;
  /** a squat at least this deep, held this long, is a coil a burst can come out of */
  coilDepth: number;
  coilMinMs: number;
  /** the stand is being timed once the tuck falls faster than this */
  riseOn: number;
  /** the burst fires when the tuck has fallen by this fraction of its peak … */
  fireDrop: number;
  /** … within this long of the stand starting (coiled to nearly upright within about 0.6 s) */
  riseMaxMs: number;
  /** a stand slower than this is just standing up, not a burst */
  slowPower: number;
  /** the stand's speed is judged against how far there was to stand: power = rate ÷ depth^depthNorm.
   *  0 = raw speed (a shallow squat can never be powerful); 1 = pure quickness. A shallow squat stood
   *  up smartly must be worth nearly as much as a deep one, and depth is paid for by the coil */
  depthNorm: number;
  /** the burst's power is clamped to this range */
  minPower: number;
  maxPower: number;
  /** porpoising: a dip between `minDepth` and coilDepth that returns within `maxMs`, rising at `minRate` or faster */
  hop: { minDepth: number; minMs: number; maxMs: number; minRate: number };
  /** the reach release: armsRaised crossing `on` while rising at `minRate` (× raiseSpeed) or faster, tucked within `graceMs` */
  reach: { on: number; minRate: number; graceMs: number };
  /** frames further apart than this are a gap (dropped frames, a stalled page): the stand cannot be
   *  timed across it, so nothing fires on that frame and the timing starts again */
  maxGapMs: number;
  /** kick quality: a kick at `zeroDepth` of the calibrated depth is worth nothing, at `fullDepth` everything */
  kick: {
    zeroDepth: number; fullDepth: number; depthExp: number;
    /** interval within this fraction of the one before = steady (1); `steadyFloor` at `unsteadyAt` off */
    steadyWithin: number; unsteadyAt: number; steadyFloor: number;
    /** cadence within this fraction of the target = in the band (1); falls to `bandFloor` at `bandOut` off */
    bandWithin: number; bandOut: number; bandFloor: number;
    /** steadiness and band of the first kick of a bout (there is nothing to compare it with) */
    firstSteady: number; firstBand: number;
    /** kicks further apart than this are separate bouts */
    maxPeriodMs: number;
  };
}

/** a forward fold of this many degrees reads as tuck 1.0 on the 'fold' source */
export const FOLD_FULL_DEG = 60;
/** hips this fraction of the way down to the ankles reads as tuck 1.0 on the 'legs' source */
export const LEG_FULL = 0.45;
/** the standing leg height: seeded from the upper part of this long, quick to rise, slow to fall */
const LEG_REF = { seedMs: 400, riseTauMs: 300, fallTauMs: 30000 };

export function defaultLegs(): LegsConfig {
  return {
    on: false,
    source: 'legs',
    release: 'stand',
    // generic starting calibration (a synthetic adult; replaced by the sea trial)
    squatDepth: 0.57,
    standSpeed: 2.4,
    raiseSpeed: 2.2,
    kickDepth: 0.8,
    cadence: 1.2,
    bandShift: 1,
    filter: { minCutoff: 3.5, beta: 0.05 },
    rateWindowMs: 110,
    downDepth: 0.14,
    upDepth: 0.09,
    coilDepth: 0.5,
    coilMinMs: 120,
    riseOn: 0.2,
    fireDrop: 0.4,
    riseMaxMs: 450,
    slowPower: 0.38,
    depthNorm: 0.5,
    minPower: 0.5,
    maxPower: 1.2,
    hop: { minDepth: 0.3, minMs: 140, maxMs: 950, minRate: 0.25 },
    reach: { on: 0.5, minRate: 0.45, graceMs: 350 },
    maxGapMs: 140,
    kick: {
      zeroDepth: 0.4, fullDepth: 0.85, depthExp: 1.4,
      steadyWithin: 0.2, unsteadyAt: 0.5, steadyFloor: 0.4,
      bandWithin: 0.25, bandOut: 1.0, bandFloor: 0.3,
      firstSteady: 0.7, firstBand: 0.85,
      maxPeriodMs: 2600,
    },
  };
}

/** Fill a partial legs config (as it arrives through mergeConfig) with the defaults. */
export function resolveLegs(over: Partial<LegsConfig> | undefined): LegsConfig {
  const d = defaultLegs();
  const o = over ?? {};
  return {
    ...d,
    ...o,
    filter: { ...d.filter, ...(o.filter ?? {}) },
    hop: { ...d.hop, ...(o.hop ?? {}) },
    reach: { ...d.reach, ...(o.reach ?? {}) },
    kick: { ...d.kick, ...(o.kick ?? {}) },
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const q4 = (v: number): number => { const q = Math.round(v * 1e4) / 1e4; return q === 0 ? 0 : q; };

interface V3Like { x: number; y: number; z: number }
interface BasisLike { vx: V3Like; vy: V3Like; vz: V3Like }

/** What the pipeline hands the detector each frame (scalars and the torso basis; no landmarks). */
export interface LegsInput {
  /** torso tracked and confident this frame */
  ok: boolean;
  /** body-input's raw (unshaped) crouch axis, or null */
  crouch: number | null;
  /** hip centre above ankle centre, metres (world landmarks, vertical only), or null when either is out of view */
  legHeight: number | null;
  /** the torso's up vector now, and the calibrated upright basis (for the fold), or null */
  up: V3Like | null;
  neutral: BasisLike | null;
  /** the hips are tracked (the fold needs them) */
  hipsValid: boolean;
  /** body-input's raw armsRaised axis, or null */
  armsRaised: number | null;
  /** the kick detector's running count and the amplitude of its last kick */
  kickCount: number;
  kickAmp: number;
}

export interface LegsOutput {
  legs: BodyLegs;
  /** quality of the last counted kick, 0..1 */
  quality: number;
}

/** least-squares slope of (t, v) samples, per second */
function slope(h: { ts: number; v: number }[]): number {
  const n = h.length;
  if (n < 2) return 0;
  let st = 0, sv = 0;
  for (const p of h) { st += p.ts; sv += p.v; }
  const mt = st / n, mv = sv / n;
  let num = 0, den = 0;
  for (const p of h) { num += (p.ts - mt) * (p.v - mv); den += (p.ts - mt) * (p.ts - mt); }
  return den > 1e-9 ? (num / den) * 1000 : 0;
}

/** How far the trunk is folded forward of the calibrated upright, as tuck 0..1 (FOLD_FULL_DEG = 1). */
export function foldTuck(up: V3Like, neutral: BasisLike): number {
  // the up vector's component along the neutral basis' forward axis is the sine of the forward pitch
  const z = up.x * neutral.vz.x + up.y * neutral.vz.y + up.z * neutral.vz.z;
  const deg = (Math.asin(clamp(z, -1, 1)) * 180) / Math.PI;
  return clamp(deg / FOLD_FULL_DEG, 0, 1.5);
}

export class LegsDetector {
  private cfg: LegsConfig;
  private f: OneEuro;
  private fa: OneEuro;
  private hist: { ts: number; v: number }[] = [];
  private armHist: { ts: number; v: number }[] = [];
  private state: 'up' | 'down' | 'fired' = 'up';
  private peak = 0;
  private startTs = 0;
  private coiledMs = 0;
  private lastCoiledTs = -Infinity;
  private riseTs: number | null = null;
  private stallMs = 0;
  private peakRate = 0;
  private firedTs = 0;
  private lastTs: number | null = null;
  private nullMs = 0;
  private armsWereLow = true;
  private hops = 0;
  // the standing leg height (upper envelope), and the upright it was seeded for
  private legRef: number | null = null;
  private legSeed: number[] = [];
  private legSeedTs: number | null = null;
  private legRefFor: BasisLike | null = null;
  // last outputs (held through a dropout)
  private depth = 0;
  private rate = 0;
  // kick quality
  private lastKickCount: number | null = null;
  private lastKickTs: number | null = null;
  private lastInterval: number | null = null;
  private quality = 0;

  constructor(cfg: LegsConfig) {
    this.cfg = cfg;
    this.f = new OneEuro(cfg.filter.minCutoff, cfg.filter.beta);
    this.fa = new OneEuro(cfg.filter.minCutoff, cfg.filter.beta);
  }

  configure(cfg: LegsConfig): void {
    this.cfg = cfg;
    this.f.minCutoff = cfg.filter.minCutoff;
    this.f.beta = cfg.filter.beta;
    this.fa.minCutoff = cfg.filter.minCutoff;
    this.fa.beta = cfg.filter.beta;
  }

  reset(): void {
    this.f.reset();
    this.fa.reset();
    this.hist = [];
    this.armHist = [];
    this.state = 'up';
    this.peak = 0;
    this.coiledMs = 0;
    this.lastCoiledTs = -Infinity;
    this.riseTs = null;
    this.stallMs = 0;
    this.peakRate = 0;
    this.lastTs = null;
    this.nullMs = 0;
    this.armsWereLow = true;
    this.hops = 0;
    this.legRef = null;
    this.legSeed = [];
    this.legSeedTs = null;
    this.legRefFor = null;
    this.depth = 0;
    this.rate = 0;
    this.lastKickCount = null;
    this.lastKickTs = null;
    this.lastInterval = null;
    this.quality = 0;
  }

  /** leg bend as tuck (0 standing, 1 = LEG_FULL of the way down), against the player's own standing leg height */
  private legTuck(tsMs: number, dtMs: number, inp: LegsInput): number | null {
    const h = inp.legHeight;
    if (h === null || !(h > 0.05)) return null;
    // a new upright was captured (the standing start, a recentre): the player is standing, start again
    if (inp.neutral !== this.legRefFor) {
      this.legRefFor = inp.neutral;
      this.legRef = null;
      this.legSeed = [];
      this.legSeedTs = null;
    }
    if (this.legRef === null) {
      if (this.legSeedTs === null) this.legSeedTs = tsMs;
      this.legSeed.push(h);
      if (tsMs - this.legSeedTs < LEG_REF.seedMs || this.legSeed.length < 6) return null;
      // standing is the tallest the legs get: seed from the upper part of the window, so a player who is
      // already on the way down when upright is captured does not become the reference
      const srt = [...this.legSeed].sort((a, b) => a - b);
      this.legRef = srt[Math.min(srt.length - 1, Math.floor(srt.length * 0.85))];
      this.legSeed = [];
    } else {
      const tau = h > this.legRef ? LEG_REF.riseTauMs : LEG_REF.fallTauMs;
      this.legRef += (h - this.legRef) * (1 - Math.exp(-dtMs / tau));
    }
    return clamp((this.legRef - h) / this.legRef / LEG_FULL, 0, 1.5);
  }

  step(tsMs: number, inp: LegsInput): LegsOutput {
    const c = this.cfg;
    const dtMs = this.lastTs === null ? 33 : clamp(tsMs - this.lastTs, 0.1, 250);
    const gap = this.lastTs !== null && tsMs - this.lastTs > c.maxGapMs;
    this.lastTs = tsMs;
    let burst = 0;
    if (gap) {
      // frames were lost: a rate measured across the hole is not the player's
      this.hist = [];
      this.armHist = [];
      this.riseTs = null;
      this.peakRate = 0;
    }

    // ---- the tuck, raw
    let tuck: number | null = null;
    if (inp.ok) {
      if (c.source === 'fold') tuck = inp.up && inp.neutral && inp.hipsValid ? foldTuck(inp.up, inp.neutral) : inp.crouch;
      else if (c.source === 'legs') tuck = this.legTuck(tsMs, dtMs, inp) ?? inp.crouch;
      else tuck = inp.crouch;
    }

    if (tuck === null) {
      // unavailable: hold what we had for a moment, then let the squat go (never fire on a dropout)
      this.nullMs += dtMs;
      if (this.nullMs > 400) {
        this.f.reset();
        this.hist = [];
        this.state = 'up';
        this.riseTs = null;
        this.depth = 0;
        this.rate = 0;
      }
    } else {
      this.nullMs = 0;
      const squat = Math.max(c.squatDepth, 1e-3);
      const v = this.f.filter(tuck, tsMs);
      this.hist.push({ ts: tsMs, v });
      while (this.hist.length > 2 && this.hist[0].ts < tsMs - c.rateWindowMs) this.hist.shift();
      const depth = v / squat;
      const rate = slope(this.hist) / Math.max(c.standSpeed, 1e-3); // + sinking, − standing; ×their own standing speed
      this.depth = depth;
      this.rate = rate;
      const up = -rate;

      if (this.state === 'up') {
        if (depth >= c.downDepth) {
          this.state = 'down';
          this.startTs = tsMs;
          this.peak = depth;
          this.coiledMs = 0;
          this.riseTs = null;
          this.stallMs = 0;
          this.peakRate = 0;
        }
      } else if (this.state === 'down') {
        if (depth > this.peak) this.peak = depth;
        if (depth >= c.coilDepth) { this.coiledMs += dtMs; this.lastCoiledTs = tsMs; }
        // time the stand: from when the tuck starts falling fast
        if (up >= c.riseOn) {
          if (this.riseTs === null) { this.riseTs = tsMs; this.peakRate = 0; }
          this.stallMs = 0;
          if (up > this.peakRate) this.peakRate = up;
        } else if (this.riseTs !== null) {
          // a stand that stalls for a moment is forgiven; one that stops is started again
          this.stallMs += dtMs;
          if (this.stallMs > 140) { this.riseTs = null; this.peakRate = 0; }
        }
        const coiled = this.peak >= c.coilDepth && this.coiledMs >= c.coilMinMs;
        const standing = c.release !== 'reach';
        if (gap) {
          // (wait for the next frame: nothing fires on the frame after a hole)
          if (depth < c.upDepth) this.state = 'up';
        } else if (coiled && standing && this.riseTs !== null && depth <= this.peak * (1 - c.fireDrop)) {
          const power = this.peakRate / Math.pow(clamp(this.peak, c.coilDepth, 1), c.depthNorm);
          if (tsMs - this.riseTs <= c.riseMaxMs && power >= c.slowPower) {
            burst = clamp(power, c.minPower, c.maxPower);
            this.state = 'fired';
            this.firedTs = tsMs;
          } else {
            // stood up slowly: no burst from this squat
            this.state = 'fired';
            this.firedTs = tsMs;
          }
        } else if (!coiled && this.peak >= c.hop.minDepth && depth <= Math.max(c.upDepth, this.peak * 0.45)) {
          // a quick shallow dip that came back fast: a hop
          const took = tsMs - this.startTs;
          if (took >= c.hop.minMs && took <= c.hop.maxMs && this.peakRate >= c.hop.minRate) this.hops++;
          this.state = 'fired';
          this.firedTs = tsMs;
        } else if (depth < c.upDepth) {
          this.state = 'up';
        }
      } else if (depth < c.upDepth || tsMs - this.firedTs > 600) {
        // fired: wait for the player to be up again (or for a moment to pass) before the next squat
        this.state = depth >= c.downDepth ? 'down' : 'up';
        if (this.state === 'down') {
          this.startTs = tsMs;
          this.peak = depth;
          this.coiledMs = 0;
          this.riseTs = null;
          this.stallMs = 0;
          this.peakRate = 0;
        }
      }
    }

    // ---- the reach release: both arms thrown up while tucked (waist-up and seated)
    if (inp.ok && inp.armsRaised !== null) {
      const a = this.fa.filter(inp.armsRaised, tsMs);
      this.armHist.push({ ts: tsMs, v: a });
      while (this.armHist.length > 2 && this.armHist[0].ts < tsMs - c.rateWindowMs) this.armHist.shift();
      const armRate = slope(this.armHist) / Math.max(c.raiseSpeed, 1e-3);
      if (a < c.reach.on * 0.6) this.armsWereLow = true;
      if (c.release !== 'stand' && !gap && burst === 0 && this.armsWereLow && a >= c.reach.on && armRate >= c.reach.minRate) {
        this.armsWereLow = false;
        const tucked = this.state === 'down' && this.peak >= c.coilDepth && this.coiledMs >= c.coilMinMs;
        const justTucked = tsMs - this.lastCoiledTs <= c.reach.graceMs && this.state !== 'fired';
        if (tucked || justTucked) {
          burst = clamp(Math.max(armRate, this.peakRate), c.minPower, c.maxPower);
          this.state = 'fired';
          this.firedTs = tsMs;
        }
      }
    } else {
      this.fa.reset();
      this.armHist = [];
    }

    // ---- kick quality: depth against their own kick, steadiness, cadence band
    if (this.lastKickCount !== null && inp.kickCount > this.lastKickCount) {
      const k = c.kick;
      const depth = clamp(inp.kickAmp / Math.max(c.kickDepth, 1e-3), 0, 1.5);
      const dq = Math.pow(clamp((depth - k.zeroDepth) / Math.max(k.fullDepth - k.zeroDepth, 1e-3), 0, 1), k.depthExp);
      let steady = k.firstSteady;
      let band = k.firstBand;
      const interval = this.lastKickTs !== null ? tsMs - this.lastKickTs : null;
      if (interval !== null && interval <= k.maxPeriodMs) {
        const target = Math.max(c.cadence * c.bandShift, 0.2);
        const off = Math.abs(1000 / Math.max(interval, 1) / target - 1);
        band = off <= k.bandWithin ? 1 : Math.max(k.bandFloor, 1 - ((off - k.bandWithin) / Math.max(k.bandOut - k.bandWithin, 1e-3)) * (1 - k.bandFloor));
        if (this.lastInterval !== null) {
          const dev = Math.abs(interval - this.lastInterval) / Math.max(this.lastInterval, 1);
          steady = dev <= k.steadyWithin ? 1 : dev >= k.unsteadyAt ? k.steadyFloor
            : 1 - ((dev - k.steadyWithin) / (k.unsteadyAt - k.steadyWithin)) * (1 - k.steadyFloor);
        }
        this.lastInterval = interval;
      } else {
        this.lastInterval = null;
      }
      this.lastKickTs = tsMs;
      this.quality = clamp(dq * steady * band, 0, 1);
    }
    this.lastKickCount = inp.kickCount;

    return {
      legs: {
        crouchRate: q4(clamp(this.rate, -4, 4)),
        squatDepth: q4(clamp(this.depth, 0, 1)),
        burst: q4(burst),
        hops: this.hops,
      },
      quality: q4(this.quality),
    };
  }
}
