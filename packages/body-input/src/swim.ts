// Swim kick detector, version 2 — OPT-IN (cfg.swim.v2). When cfg.swim.v2 is absent the pipeline
// runs the original torso-wave path (StrokeDetector reuse) untouched, byte for byte.
//
// Why a second detector (measured 2026-11-13/14 with the playtest harness, on synthetic bodies and
// on five real landmark tapes; see docs in apps/tidewater-dolphin/ARCADE.md):
//   1. the original reference (the "resting" chest–hip extent the kick is measured against) is seeded
//      from the first frame Predictive Pose Continuity lets through, which is ~7x too small, and its
//      8 s average needs ~20 s to recover: over-sensitive early, stricter later;
//   2. the first kick of every bout is discarded (its start is timed from a stale high point);
//   3. the rate only exists from the second counted kick, so thrust starts on the third kick;
//   4. the 0.8 Hz filter (right for rowing) halves a 1.5 Hz kick; nothing above ~1.8 Hz counts;
//   5. so the 2.4 Hz the game wants for full effort cannot be seen at all.
//
// Version 2:
//   - the reference is seeded from the MEDIAN of the first `seedMs` of confident frames, then follows
//     the upper (resting) envelope: quick to rise, slow to fall, so continuous kicking does not drag
//     it down and posture drift is absorbed;
//   - at rest the start-of-kick time slides with the signal, so a kick is timed from when it begins;
//   - the first counted kick already yields a provisional rate (from its own duration);
//   - a light filter (3 Hz) and a 120 ms minimum half-cycle let kicks up to ~3 per second count;
//   - two sources, same detector: 'torso' (chest–hip extent shrinking: a body wave or crunch) and
//     'legs' (the hips dipping and returning: quick knee dips). 'either' follows whichever is
//     stronger, with a hold so a movement that shows in both is counted once.
//
// Everything runs on frame timestamps only: a recorded stream replays byte-identically.
// NOT validated on real kicks yet: no recording of a person kicking exists (2026-11-15). The
// negative evidence (no false kicks on real lean / fly / rowing tapes) is in the eval.

import { OneEuro } from './oneEuro';

/** 'none' switches the kick detector off (aboard a craft, where a rower's trunk would otherwise be
 *  counted as kicking): nothing is counted, and the rate and `active` read as at rest. Added for
 *  prompt 03's request of 2026-12-08; every other value behaves exactly as before. */
export type SwimSource = 'torso' | 'legs' | 'either' | 'none';

export interface SwimV2Config {
  source: SwimSource;
  oneEuro: { minCutoff: number; beta: number };
  /** Schmitt hysteresis and minimum excursion, torso source (fractions of the resting extent) */
  torso: { reversalHys: number; minAmp: number; ampNorm: number };
  /** the same for the legs source (hip dip as a fraction of the resting chest–hip extent) */
  legs: { reversalHys: number; minAmp: number; ampNorm: number };
  /** a kick's crunch/dip phase must last between these (ms) */
  minDriveMs: number;
  maxDriveMs: number;
  /** two kicks further apart than this are separate bouts (ms) */
  maxPeriodMs: number;
  rateDecayTauMs: number;
  /** reference: seeding window, envelope rise / fall time constants (ms) */
  seedMs: number;
  refRiseTauMs: number;
  refFallTauMs: number;
  /** 'either': how long the dominant source is kept after its last kick (ms) */
  dominanceHoldMs: number;
}

export function defaultSwimV2(): SwimV2Config {
  return {
    source: 'either',
    oneEuro: { minCutoff: 3.0, beta: 0.02 },
    torso: { reversalHys: 0.015, minAmp: 0.045, ampNorm: 0.15 },
    legs: { reversalHys: 0.02, minAmp: 0.06, ampNorm: 0.2 },
    minDriveMs: 100,
    maxDriveMs: 900,
    maxPeriodMs: 2600,
    rateDecayTauMs: 900,
    seedMs: 500,
    refRiseTauMs: 700,
    refFallTauMs: 20000,
    dominanceHoldMs: 1500,
  };
}

/** Fill a partial v2 config (as it arrives through mergeConfig) with the defaults. */
export function resolveSwimV2(over: Partial<SwimV2Config> | undefined): SwimV2Config {
  const d = defaultSwimV2();
  const o = over ?? {};
  return {
    ...d,
    ...o,
    oneEuro: { ...d.oneEuro, ...(o.oneEuro ?? {}) },
    torso: { ...d.torso, ...(o.torso ?? {}) },
    legs: { ...d.legs, ...(o.legs ?? {}) },
  };
}

export interface SwimSnapshot {
  active: boolean;
  count: number;
  rate: number;
  phase: number;
  amp: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** Upper-envelope reference: median-seeded, quick to rise, slow to fall. */
class RestReference {
  private seed: number[] = [];
  private seedStart: number | null = null;
  private lastTs: number | null = null;
  value: number | null = null;

  constructor(private seedMs: number, private riseTau: number, private fallTau: number) {}

  reset(): void {
    this.seed = [];
    this.seedStart = null;
    this.lastTs = null;
    this.value = null;
  }

  /** feed one confident sample; returns the reference (null until seeded) */
  step(tsMs: number, x: number): number | null {
    if (this.value === null) {
      if (this.seedStart === null) this.seedStart = tsMs;
      this.seed.push(x);
      if (tsMs - this.seedStart >= this.seedMs && this.seed.length >= 8) {
        const s = [...this.seed].sort((a, b) => a - b);
        this.value = s[Math.floor(s.length / 2)];
        this.seed = [];
      }
      this.lastTs = tsMs;
      return this.value;
    }
    const dt = Math.max(0, tsMs - (this.lastTs ?? tsMs));
    this.lastTs = tsMs;
    const tau = x > this.value ? this.riseTau : this.fallTau;
    this.value += (x - this.value) * (1 - Math.exp(-dt / tau));
    return this.value;
  }
}

/** One periodic "dip and return" detector on a scalar that is ~0 at rest and negative in a kick. */
class DipDetector {
  private f: OneEuro;
  private dir: 'rest' | 'down' = 'rest';
  /** running top since the last finish (rest level) and when the signal last sat near it */
  private top = 0;
  private topTs = 0;
  private hasTop = false;
  /** running bottom of the current dip */
  private bottom = 0;
  private bottomTs = 0;
  private catchTs = 0;
  private catchPos = 0;

  private lastFinishTs: number | null = null;
  private periodMs: number | null = null;
  private lastSeenTs: number | null = null;

  count = 0;
  rate = 0;
  amp = 0;
  active = false;
  /** amplitude of the last counted kick relative to the minimum (dominance measure) */
  strength = 0;
  lastKickTs = -Infinity;

  constructor(
    private cfg: SwimV2Config,
    private band: { reversalHys: number; minAmp: number; ampNorm: number },
  ) {
    this.f = new OneEuro(cfg.oneEuro.minCutoff, cfg.oneEuro.beta);
  }

  reset(): void {
    this.f.reset();
    this.dir = 'rest';
    this.hasTop = false;
    this.lastFinishTs = null;
    this.periodMs = null;
    this.lastSeenTs = null;
    this.count = 0;
    this.rate = 0;
    this.amp = 0;
    this.active = false;
    this.strength = 0;
    this.lastKickTs = -Infinity;
  }

  /** the detector is switched off: no rhythm, no dip in progress (the count is kept) */
  quiet(): void {
    this.dir = 'rest';
    this.hasTop = false;
    this.rate = 0;
    this.active = false;
    this.periodMs = null;
    this.lastFinishTs = null;
  }

  /** Advance one frame. `x` null = unavailable this frame (rhythm decays, state holds). Returns true when a kick completed. */
  step(tsMs: number, x: number | null): boolean {
    this.decay(tsMs);
    this.lastSeenTs = tsMs;
    if (x === null) return false;
    const pos = this.f.filter(x, tsMs);
    const hys = this.band.reversalHys;

    if (!this.hasTop) {
      this.top = pos;
      this.topTs = tsMs;
      this.hasTop = true;
      return false;
    }

    if (this.dir === 'rest') {
      if (pos >= this.top) {
        this.top = pos;
        this.topTs = tsMs;
      } else if (this.top - pos <= hys * 0.5) {
        // sitting near the top: the start-of-kick time slides with the signal
        this.topTs = tsMs;
      } else if (this.top - pos > hys) {
        // the dip has begun: it started when the signal last sat near the top
        this.dir = 'down';
        this.catchTs = this.topTs;
        this.catchPos = this.top;
        this.bottom = pos;
        this.bottomTs = tsMs;
      }
      // the rest level itself drifts: let the top relax toward the signal slowly
      if (this.dir === 'rest' && tsMs - this.topTs > 1500) {
        this.top = pos;
        this.topTs = tsMs;
      }
      return false;
    }

    // dir === 'down'
    if (pos <= this.bottom) {
      this.bottom = pos;
      this.bottomTs = tsMs;
      return false;
    }
    if (pos - this.bottom > hys) {
      // the dip has turned: a completed kick if it was deep and quick enough
      const driveMs = this.bottomTs - this.catchTs;
      const amp = this.catchPos - this.bottom;
      this.dir = 'rest';
      this.top = pos;
      this.topTs = tsMs;
      if (driveMs < this.cfg.minDriveMs || driveMs > this.cfg.maxDriveMs) return false;
      if (amp < this.band.minAmp) return false;
      this.count++;
      this.amp = clamp(amp / this.band.ampNorm, 0, 1);
      this.strength = amp / this.band.minAmp;
      const finishTs = this.bottomTs;
      if (this.lastFinishTs !== null && finishTs - this.lastFinishTs <= this.cfg.maxPeriodMs) {
        const period = Math.max(finishTs - this.lastFinishTs, 2 * this.cfg.minDriveMs);
        this.periodMs = this.periodMs === null ? period : this.periodMs + (period - this.periodMs) * 0.5;
      } else {
        // first kick of a bout: a provisional period from its own shape (the dip is about half a cycle)
        this.periodMs = clamp(2.2 * driveMs, 2 * this.cfg.minDriveMs, this.cfg.maxPeriodMs);
      }
      this.rate = clamp(1000 / this.periodMs, 0, 3);
      this.active = true;
      this.lastFinishTs = finishTs;
      this.lastKickTs = tsMs;
      return true;
    }
    // a dip that never turns (a held crouch or lean) is abandoned: it is not a kick
    if (tsMs - this.catchTs > this.cfg.maxDriveMs + 400) {
      this.dir = 'rest';
      this.top = pos;
      this.topTs = tsMs;
    }
    return false;
  }

  /** 0 at the start of a kick, →1 approaching the next (feedback UI, not physics) */
  phaseAt(tsMs: number): number {
    if (!this.active || this.periodMs === null || this.lastFinishTs === null) return 0;
    return clamp((tsMs - this.lastFinishTs) / this.periodMs + 0.5, 0, 0.999) % 1;
  }

  private decay(tsMs: number): void {
    if (this.lastSeenTs === null || this.rate === 0 || this.lastFinishTs === null) return;
    const stale = tsMs - this.lastFinishTs > Math.min(this.cfg.maxPeriodMs, 1.8 * (this.periodMs ?? this.cfg.maxPeriodMs));
    if (!stale) return;
    const dt = Math.max(tsMs - this.lastSeenTs, 0);
    this.rate *= Math.exp(-dt / this.cfg.rateDecayTauMs);
    if (this.rate < 0.05) {
      this.rate = 0;
      this.active = false;
    }
  }
}

export interface SwimV2Input {
  /** torso tracked and confident this frame */
  ok: boolean;
  /** tilt-corrected chest–hip extent in image space (y-down: hips below shoulders), or null */
  extent: number | null;
  /** image-space hip-centre y (y-down), or null */
  hipNormY: number | null;
}

export class SwimV2 {
  private torso: DipDetector;
  private legs: DipDetector;
  private extentRef: RestReference;
  /** resting hip height in the image: hips are HIGHEST (smallest y) at rest, so track −y */
  private hipRef: RestReference;
  private dominant: 'torso' | 'legs' = 'torso';
  private count = 0;
  private lastTs = 0;

  constructor(private cfg: SwimV2Config) {
    this.torso = new DipDetector(cfg, cfg.torso);
    this.legs = new DipDetector(cfg, cfg.legs);
    this.extentRef = new RestReference(cfg.seedMs, cfg.refRiseTauMs, cfg.refFallTauMs);
    this.hipRef = new RestReference(cfg.seedMs, cfg.refRiseTauMs, cfg.refFallTauMs);
  }

  reset(): void {
    this.torso.reset();
    this.legs.reset();
    this.extentRef.reset();
    this.hipRef.reset();
    this.dominant = 'torso';
    this.count = 0;
  }

  step(tsMs: number, m: SwimV2Input): void {
    this.lastTs = tsMs;
    let torsoSig: number | null = null;
    let legsSig: number | null = null;
    if (m.ok && m.extent !== null && m.extent > 1e-3) {
      const ref = this.extentRef.step(tsMs, m.extent);
      if (ref !== null) {
        // a torso that reads under 60 % of its resting length is bent double or turned away:
        // not something to find a kick in
        torsoSig = m.extent < 0.6 * ref ? null : m.extent / ref - 1;
        if (m.hipNormY !== null) {
          const hr = this.hipRef.step(tsMs, -m.hipNormY);
          // hip dip as a fraction of the resting chest–hip extent (negative while dipped)
          if (hr !== null) legsSig = (-m.hipNormY - hr) / ref;
        }
      }
    }
    const src = this.cfg.source;
    if (src === 'none') {
      // off: the references above keep following the body (so switching back on needs no settling), nothing is counted
      this.torso.quiet();
      this.legs.quiet();
      return;
    }
    const tKick = this.torso.step(tsMs, src === 'legs' ? null : torsoSig);
    const lKick = this.legs.step(tsMs, src === 'torso' ? null : legsSig);
    if (src === 'torso') {
      if (tKick) this.count++;
      this.dominant = 'torso';
    } else if (src === 'legs') {
      if (lKick) this.count++;
      this.dominant = 'legs';
    } else {
      // either: one movement often shows in both; count from the dominant source only
      const hold = this.cfg.dominanceHoldMs;
      const dom = this.dominant === 'torso' ? this.torso : this.legs;
      const other = this.dominant === 'torso' ? this.legs : this.torso;
      const otherKick = this.dominant === 'torso' ? lKick : tKick;
      const domKick = this.dominant === 'torso' ? tKick : lKick;
      if (domKick) this.count++;
      else if (otherKick && (tsMs - dom.lastKickTs > hold || other.strength > 1.5 * Math.max(dom.strength, 1))) {
        // the other source has taken over: switch, and count this kick unless the dominant one just counted it
        if (tsMs - dom.lastKickTs > 250) this.count++;
        this.dominant = this.dominant === 'torso' ? 'legs' : 'torso';
      }
    }
  }

  snapshot(): SwimSnapshot {
    const d = this.dominant === 'torso' ? this.torso : this.legs;
    return { active: d.active, count: this.count, rate: d.rate, phase: d.phaseAt(this.lastTs), amp: d.amp };
  }

  /** which source is currently driving (diagnostics / HUD) */
  source(): 'torso' | 'legs' {
    return this.dominant;
  }
}
