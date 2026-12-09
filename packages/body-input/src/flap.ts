// Flap — wing beats made with the arms (05 Bird). Opt-in: the pipeline runs it only when
// cfg.flap.on is true; otherwise no `flap` block is emitted and every stream is byte-identical.
//
// It is about the ARMS and nothing else. What an animal does with a beat (one slow wing stroke of
// a pterosaur, a burst of ten of a butterfly's) is the animal's business, not this file's.
//
// What it reads, each frame, for each arm: the wrist relative to its own shoulder, in the torso's
// own frame (so a sideways lean of the whole body is not an arm moving), across the picture only:
// sideways and up. Depth is never used: a webcam does not read it.
//
//   elevation   wrist height against the shoulder, in arm lengths (−1 hanging … +1 overhead)
//   reach       how far the wrist is out to the side, in arm lengths
//
// A beat is one DOWNSTROKE: the arms' mean elevation falls from a top to a bottom, with the arms
// out (not hanging, not in front of the chest) while it does. It is counted at the bottom, when
// the arms have turned back up by a small margin. Its quality is the player's own: how far the
// arms travelled against their calibrated raise, how wide they were against their calibrated span,
// how alike the two arms were, how steady the rhythm. The powers are steeper than linear on
// purpose: a flutter of the hands is worth almost nothing, a half beat far less than half.
//
// Everything runs on frame timestamps: a recorded stream replays byte-identically.

import { OneEuro } from './oneEuro';
import type { BodyFlap } from './types';

export interface FlapConfig {
  /** the detector runs only when this is true */
  on: boolean;
  /** the player's full spread: wrist out to the side, in arm lengths (calibrated; a T-pose is about 0.95) */
  span: number;
  /** the player's comfortable beat: how far the wrists travel up and down, in arm lengths (calibrated;
   *  from 40 degrees above the shoulders to 40 below is about 1.3) */
  raise: number;
  /** the player's comfortable rhythm, beats a second (calibrated; used only for steadiness before there is a rhythm) */
  beat: number;
  /** a downstroke shorter than this many arm lengths is not a beat at all */
  minAmp: number;
  /** how far the arms must turn back before a top or a bottom is believed, arm lengths */
  hys: number;
  /** a downstroke quicker than this is tremor; slower than maxMs is a change of posture */
  minMs: number;
  maxMs: number;
  /** the arms must be at least this far out (arm lengths, mean over the stroke) for it to count */
  minReach: number;
  /** no beat for this long: the rhythm is broken */
  staleMs: number;
  oneEuro: { minCutoff: number; beta: number };
}

export function defaultFlap(): FlapConfig {
  return { on: false, span: 0.9, raise: 1.3, beat: 1.2, minAmp: 0.35, hys: 0.07, minMs: 80, maxMs: 1700, minReach: 0.42, staleMs: 2200, oneEuro: { minCutoff: 5.0, beta: 0.5 } };
}

export function resolveFlap(over?: Partial<FlapConfig>): FlapConfig {
  const d = defaultFlap();
  if (!over) return d;
  return { ...d, ...over, oneEuro: { ...d.oneEuro, ...(over.oneEuro ?? {}) } };
}

/** one arm this frame: wrist minus own shoulder in the torso's frame (x sideways, y up), metres; null = not seen */
export interface FlapArm { dx: number; dy: number }

export interface FlapInput {
  /** the torso is tracked and confidence allows events */
  ok: boolean;
  /** the user's own left and right arms (the pipeline swaps the mirrored landmark slots) */
  left: FlapArm | null;
  right: FlapArm | null;
  /** shoulder-to-wrist length to normalise by, metres (the calibrated neutral's, else measured) */
  armLen: number;
}

const clamp01 = (v: number): number => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, x: number): number => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const q4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** how spread one arm is, 0..1 of an arm's length: out to the side, level or raised; 0 hanging or folded in */
export function armSpread(dx: number, dy: number, armLen: number): number {
  const x = Math.abs(dx) / armLen, y = dy / armLen;
  const r = Math.min(1.1, Math.hypot(x, y));
  const a = Math.atan2(y, Math.max(x, 1e-6)); // −π/2 hanging, 0 level, +π/2 overhead
  // level or raised: all of it; drooping toward the sides: less and less (45 degrees down is half)
  return r * smooth(-1.31, -0.26, a) * (1 - smooth(1.05, 1.5, a));
}

export class FlapDetector {
  private cfg: FlapConfig;
  private filt: OneEuro;
  private dir: 0 | 1 | -1 = 0; // 1 rising, −1 falling
  private ext = 0; // running extremum of the filtered elevation in the current direction
  private extT = 0;
  private topV = 0; private topT = 0; private haveTop = false;
  // per-arm extremes and the reach gathered over the stroke in hand
  private hiL = 0; private loL = 0; private hiR = 0; private loR = 0;
  private reachSum = 0; private reachN = 0; private straightSum = 0;
  private count = 0;
  private rate = 0;
  private lastBeatT: number | null = null;
  private period: number | null = null;
  private quality = 0;
  private symmetry = 1;
  private span = 0;
  private tuck = 0;
  private lastTs: number | null = null;
  private streak = 0;

  constructor(cfg: FlapConfig) {
    this.cfg = cfg;
    this.filt = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
  }

  configure(cfg: FlapConfig): void {
    this.cfg = cfg;
    this.filt = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
  }

  reset(): void {
    this.filt.reset();
    this.dir = 0; this.ext = 0; this.extT = 0; this.haveTop = false;
    this.count = 0; this.rate = 0; this.lastBeatT = null; this.period = null;
    this.quality = 0; this.symmetry = 1; this.span = 0; this.tuck = 0; this.lastTs = null; this.streak = 0;
  }

  step(tsMs: number, inp: FlapInput): BodyFlap {
    const c = this.cfg;
    const dt = this.lastTs === null ? 1 / 30 : Math.min(Math.max((tsMs - this.lastTs) / 1000, 1e-4), 0.25);
    this.lastTs = tsMs;
    const L = inp.left, R = inp.right, len = inp.armLen;
    const seen = inp.ok && len > 1e-3 && (L !== null || R !== null);

    if (seen) {
      const eL = L ? L.dy / len : null, eR = R ? R.dy / len : null;
      const sL = L ? armSpread(L.dx, L.dy, len) : null, sR = R ? armSpread(R.dx, R.dy, len) : null;
      const xL = L ? Math.abs(L.dx) / len : null, xR = R ? Math.abs(R.dx) / len : null;
      const mean = (a: number | null, b: number | null): number => (a !== null && b !== null ? (a + b) / 2 : (a ?? b ?? 0));
      const spreadNow = mean(sL, sR);
      // posture, eased so that a beat does not make it flicker
      const k = 1 - Math.exp(-dt / 0.12);
      this.span += (clamp01(spreadNow / Math.max(c.span, 0.2)) - this.span) * k;
      this.tuck += ((1 - smooth(0.16, 0.5, spreadNow)) - this.tuck) * k;

      const e = this.filt.filter(mean(eL, eR), tsMs);
      const reach = mean(xL, xR);
      const straight = mean(L ? Math.hypot(L.dx, L.dy) / len : null, R ? Math.hypot(R.dx, R.dy) / len : null);
      if (this.dir === 0) { this.dir = 1; this.ext = e; this.extT = tsMs; this.openStroke(eL, eR); }
      this.track(eL, eR, reach, straight);
      if (this.dir === 1) {
        if (e > this.ext) { this.ext = e; this.extT = tsMs; }
        else if (this.ext - e >= c.hys) {
          // a top: the downstroke begins here
          this.topV = this.ext; this.topT = this.extT; this.haveTop = true;
          this.dir = -1; this.ext = e; this.extT = tsMs;
          this.openStroke(eL, eR); this.track(eL, eR, reach, straight);
        }
      } else {
        if (e < this.ext) { this.ext = e; this.extT = tsMs; }
        else if (e - this.ext >= c.hys) {
          // a bottom: the downstroke is over; was it a beat?
          if (this.haveTop) this.close(this.topV - this.ext, this.extT - this.topT, this.extT);
          this.haveTop = false;
          this.dir = 1; this.ext = e; this.extT = tsMs;
        }
      }
    } else {
      // not seen: nothing counts, the posture eases to nothing, the stroke in hand is dropped
      const k = 1 - Math.exp(-dt / 0.4);
      this.span += (0 - this.span) * k;
      this.tuck += (0 - this.tuck) * k;
      this.dir = 0; this.haveTop = false;
      this.filt.reset();
    }

    // the rhythm goes stale
    if (this.lastBeatT !== null && tsMs - this.lastBeatT > c.staleMs) {
      this.rate *= Math.exp(-dt / 0.5);
      this.streak = 0;
      if (this.rate < 0.02) { this.rate = 0; this.period = null; }
    }

    return {
      active: this.streak >= 2,
      count: this.count,
      rate: q4(Math.min(this.rate, 6)),
      span: q4(clamp01(this.span)),
      symmetry: q4(this.symmetry),
      tuck: q4(clamp01(this.tuck)),
      quality: q4(this.quality),
    };
  }

  private openStroke(eL: number | null, eR: number | null): void {
    this.hiL = this.loL = eL ?? 0; this.hiR = this.loR = eR ?? 0;
    this.reachSum = 0; this.reachN = 0; this.straightSum = 0;
  }

  private track(eL: number | null, eR: number | null, reach: number, straight: number): void {
    if (eL !== null) { if (eL > this.hiL) this.hiL = eL; if (eL < this.loL) this.loL = eL; }
    if (eR !== null) { if (eR > this.hiR) this.hiR = eR; if (eR < this.loR) this.loR = eR; }
    this.reachSum += reach; this.straightSum += straight; this.reachN++;
  }

  private close(amp: number, durMs: number, atMs: number): void {
    const c = this.cfg;
    const reach = this.reachN ? this.reachSum / this.reachN : 0;
    if (amp < c.minAmp || durMs < c.minMs || durMs > c.maxMs || reach < c.minReach) return;
    const aL = this.hiL - this.loL, aR = this.hiR - this.loR;
    const sym = Math.max(aL, aR) > 1e-3 ? clamp01(Math.min(aL, aR) / Math.max(aL, aR)) : 0;
    let steady = 0.8;
    if (this.lastBeatT !== null && atMs - this.lastBeatT <= c.staleMs) {
      const T = (atMs - this.lastBeatT) / 1000;
      if (this.period !== null) steady = 1 - Math.min(1, Math.abs(T - this.period) / this.period);
      this.period = this.period === null ? T : this.period + (T - this.period) * 0.5;
      this.rate = 1 / this.period;
      this.streak++;
    } else {
      this.period = null; this.rate = 0; this.streak = 1;
    }
    this.lastBeatT = atMs;
    this.count++;
    this.symmetry = sym;
    // how far the arms travelled against the player's own beat; how straight they were held against their own span
    const straight = this.reachN ? this.straightSum / this.reachN : 0;
    const ampN = clamp01(amp / Math.max(c.raise, 0.2)), spanN = clamp01(straight / Math.max(c.span, 0.2));
    this.quality = clamp01(Math.pow(ampN, 2) * Math.pow(spanN, 1.6) * (0.55 + 0.45 * sym) * (0.75 + 0.25 * steady));
  }
}
