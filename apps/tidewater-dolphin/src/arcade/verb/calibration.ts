// Calibration — every number of the verb is a fraction of THIS player's own range (prompt 01).
//
// One object per framing (a player calibrated standing is not the same body seated), stored with
// the progress document (progress.section('verb')), published on the bus as body:calibrated's
// `summary`, and handed to the legs detector through the body profile. 03 Oars and 05 Bird add
// their own fields under `extra` (stroke length, wing span) and read the rest.
//
// The sea trial fills it in about forty seconds inside play: two wide turns, a swim, two squats
// and stands (the second is the player's first breach), one reach. It always finishes: a step the
// player does not do keeps the value it had. Afterwards the values follow the player slowly
// (Adapter): the 80th percentile of what they actually do, never more than a little an outing.
//
// Pure logic: no DOM, no engine. Tested in test/arcade/verb/calibration.ts.

import { ASSIST, FRAMING, FRAMING_WATCH, TRIAL, VERB, type AssistMode, type Framing } from './tuning';

export interface Calibration {
  v: 1;
  framing: Framing;
  /** where the numbers came from: the generic starting body, a sea trial, or play since */
  source: 'default' | 'trial' | 'play';
  /** how far the player leans in a wide turn, 0..1 of the lean axis, each way */
  lean: { left: number; right: number };
  /** the player's own kick: swim.amp of a comfortable kick, its cadence in kicks a second, and how far
   *  it moves the squat measure (raw units, like squat.depth: 0 for a kick that does not move it) */
  kick: { depth: number; cadence: number; tuck: number };
  /** the player's own squat (or fold): the tuck reached, and the peak rate of standing, raw units of the legs detector */
  squat: { depth: number; standSpeed: number };
  /** both arms up: how high (0..1 of armsRaised) and how fast (per second) */
  arms: { reach: number; raiseSpeed: number };
  /** sea trials completed in this framing */
  trials: number;
  /** other bodies' calibrated values (03: stroke length; 05: wing span), by owner */
  extra: Record<string, Record<string, number>>;
}

/** The generic starting body for each framing (the reference synthetic adult). Replaced by the trial. */
export function defaultCalibration(framing: Framing): Calibration {
  const squat = framing === 'full' ? { depth: 0.57, standSpeed: 2.4 } : { depth: 0.5, standSpeed: 0.7 };
  return {
    v: 1, framing, source: 'default',
    lean: { left: 0.8, right: 0.8 },
    kick: { depth: 0.85, cadence: 1.2, tuck: 0 },
    squat,
    arms: { reach: 0.9, raiseSpeed: 2.2 },
    trials: 0,
    extra: {},
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** A stored calibration made safe to use (missing or absurd values fall back; floors applied). */
export function sanitizeCalibration(raw: unknown, framing: Framing): Calibration {
  const d = defaultCalibration(framing);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Calibration>;
  const fl = TRIAL.FLOOR[framing];
  return {
    v: 1, framing,
    source: r.source === 'trial' || r.source === 'play' ? r.source : 'default',
    lean: { left: clamp(num(r.lean?.left, d.lean.left), TRIAL.FLOOR.lean, 1), right: clamp(num(r.lean?.right, d.lean.right), TRIAL.FLOOR.lean, 1) },
    kick: { depth: clamp(num(r.kick?.depth, d.kick.depth), TRIAL.FLOOR.kickDepth, 1), cadence: clamp(num(r.kick?.cadence, d.kick.cadence), TRIAL.FLOOR.cadenceMin, TRIAL.FLOOR.cadenceMax), tuck: clamp(num(r.kick?.tuck, 0), 0, 0.5) },
    squat: { depth: clamp(num(r.squat?.depth, d.squat.depth), fl.squat, 1), standSpeed: clamp(num(r.squat?.standSpeed, d.squat.standSpeed), fl.stand, 8) },
    arms: { reach: clamp(num(r.arms?.reach, d.arms.reach), TRIAL.FLOOR.reach, 1), raiseSpeed: clamp(num(r.arms?.raiseSpeed, d.arms.raiseSpeed), TRIAL.FLOOR.raise, 6) },
    trials: Math.max(0, Math.floor(num(r.trials, 0))),
    extra: r.extra && typeof r.extra === 'object' ? r.extra : {},
  };
}

/** The depths (fractions of the player's own squat) at which the squat is announced, the dolphin
 *  dives and a hop counts: the tuned values, moved up where the player's own kick would reach them. */
export function thresholdsFor(cal: Calibration): { cue: number; cueEarly: number; dive: number; hopMin: number } {
  const kick = cal.kick.tuck / Math.max(cal.squat.depth, 1e-3);
  const cue = clamp(Math.max(VERB.CUE_DEPTH, VERB.KICK_CLEAR * kick), VERB.CUE_DEPTH, 0.55);
  const dive = clamp(Math.max(VERB.DIVE_DEPTH, cue + 0.04), VERB.DIVE_DEPTH, 0.6);
  // the early cue (a shallower depth while sinking fast) must clear the top of the kick too
  return { cue, cueEarly: Math.max(VERB.CUE_EARLY_DEPTH, 1.15 * kick), dive, hopMin: clamp(Math.max(0.3, VERB.HOP_CLEAR * kick), 0.3, 0.45) };
}

/** The legs detector's configuration for a calibration (merged into the dolphin's body profile). */
export function legsConfigFor(cal: Calibration, assist: AssistMode, o: { raw?: boolean; bandShift?: number; overrides?: Record<string, unknown> } = {}): Record<string, unknown> {
  const f = FRAMING[cal.framing];
  const a = ASSIST[assist];
  return {
    on: true,
    source: f.source,
    release: f.release,
    // raw mode (the sea trial's first squat): the signal carries the raw tuck and the raw rate
    squatDepth: o.raw ? 1 : cal.squat.depth,
    standSpeed: o.raw ? TRIAL.RAW_RATE_UNIT : cal.squat.standSpeed,
    raiseSpeed: cal.arms.raiseSpeed,
    kickDepth: cal.kick.depth,
    cadence: cal.kick.cadence,
    bandShift: o.bandShift ?? 1,
    kick: { steadyWithin: 0.2 * a.kickWindow, bandWithin: 0.25 * a.kickWindow },
    hop: { minDepth: thresholdsFor(cal).hopMin },
    ...(o.overrides ?? {}),
  };
}

// ------------------------------------------------------------------ which framing

/** Which framing the player is in. Voted over the first second after upright is captured; then
 *  followed if it changes for good: a player who sits down mid-play (in full view a seated body
 *  reads as a squat held for ever, and the dolphin would stay down), or who steps back into view. */
export class FramingWatch {
  framing: Framing;
  settled = false;
  private votes = { full: 0, waist: 0, seated: 0, n: 0 };
  private other: Framing | null = null;
  private otherN = 0;

  constructor(private forced: Framing | null, start: Framing = 'full') {
    this.framing = forced ?? start;
  }

  /** upright was captured again: look afresh. Returns the framing at once when it is forced */
  restart(): Framing | null {
    this.other = null;
    this.otherN = 0;
    if (this.forced) { this.settled = true; return this.forced; }
    this.settled = false;
    this.votes = { full: 0, waist: 0, seated: 0, n: 0 };
    return null;
  }

  /** One signal: what the camera sees of the player now ('seated' when body-input says so), and
   *  whether a squat is under way. Returns the framing when it is first settled or has changed. */
  see(seen: Framing | null, squatting: boolean): Framing | null {
    if (this.forced || !seen) return null;
    if (!this.settled) {
      this.votes[seen]++;
      this.votes.n++;
      if (this.votes.n < FRAMING_WATCH.votes) return null;
      this.settled = true;
      this.framing = this.votes.seated > this.votes.n * 0.5 ? 'seated' : this.votes.waist > this.votes.full ? 'waist' : 'full';
      return this.framing;
    }
    if (seen === this.framing) { this.other = null; this.otherN = 0; return null; }
    // a change in what the camera can see is not believed during a squat (folded legs can drop out of view)
    const bySeat = seen === 'seated' || this.framing === 'seated';
    if (!bySeat && squatting) { this.other = null; this.otherN = 0; return null; }
    if (seen !== this.other) { this.other = seen; this.otherN = 0; }
    if (++this.otherN < (bySeat ? FRAMING_WATCH.seatedSwitch : FRAMING_WATCH.viewSwitch)) return null;
    this.framing = seen;
    this.other = null;
    this.otherN = 0;
    return seen;
  }
}

// ------------------------------------------------------------------ the sea trial

export type TrialStep = 'lean-a' | 'lean-b' | 'swim' | 'squat-1' | 'up-1' | 'squat-2' | 'up-2' | 'arms' | 'done';
const ORDER: TrialStep[] = ['lean-a', 'lean-b', 'swim', 'squat-1', 'up-1', 'squat-2', 'up-2', 'arms', 'done'];

/** what the trial sees of one body signal (raw legs values while `raw` is true) */
export interface TrialSample {
  leanX: number;
  armsRaised: number;
  /** legs.squatDepth and legs.crouchRate as the signal carried them */
  depth: number;
  rate: number;
  kickCount: number;
  kickAmp: number;
  kickRate: number;
  burst: number;
}

const median = (a: number[]): number => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

export class SeaTrial {
  step: TrialStep = 'lean-a';
  /** seconds in the current step */
  t = 0;
  /** total seconds */
  total = 0;
  private cal: Calibration;
  private leanMax = { left: 0, right: 0 };
  private kicks: { amp: number; rate: number }[] = [];
  private kickDepths: number[] = [];
  private lastKickCount: number | null = null;
  private peak = 0;       // deepest raw tuck of the current squat
  private heldS = 0;      // seconds held near that depth
  private peakRate = 0;   // fastest raw stand of the current "up"
  private squat1 = { depth: 0, rate: 0 };
  private squat2 = { depth: 0, rate: 0 };
  private armsPeak = 0;
  private armsRate = 0;
  private lastArms: number | null = null;
  private changed: TrialStep[] = [];

  constructor(readonly framing: Framing, base: Calibration) {
    this.cal = { ...base, lean: { ...base.lean }, kick: { ...base.kick, tuck: 0 }, squat: { ...base.squat }, arms: { ...base.arms } };
  }

  /** the legs detector must run raw (uncalibrated) during these steps */
  get raw(): boolean {
    return this.step === 'squat-1' || this.step === 'up-1';
  }

  /** the surge is held through the trial's squats and stands: the first breach keeps the tier the swim earned */
  get holdsSurge(): boolean {
    return this.step === 'squat-1' || this.step === 'up-1' || this.step === 'squat-2' || this.step === 'up-2';
  }

  /** the least a counted kick is worth right now: until the swim step has measured the player's own
   *  kick, there is nothing to call a kick weak against */
  get kickFloor(): number {
    return this.step === 'lean-a' || this.step === 'lean-b' || this.step === 'swim' ? TRIAL.KICK_FLOOR_Q : 0;
  }

  /** a burst may launch the dolphin (the second stand is the player's first breach) */
  get burstAllowed(): boolean {
    return this.step === 'up-2' || this.step === 'arms' || this.step === 'done';
  }

  get index(): number {
    return ORDER.indexOf(this.step);
  }

  get done(): boolean {
    return this.step === 'done';
  }

  /** the calibration as far as it has got (used from the second squat on) */
  current(): Calibration {
    return this.cal;
  }

  /** steps entered since the last call (the module publishes them) */
  drain(): TrialStep[] {
    return this.changed.splice(0);
  }

  private go(step: TrialStep): void {
    this.step = step;
    this.t = 0;
    this.peak = 0;
    this.heldS = 0;
    this.peakRate = 0;
    this.changed.push(step);
  }

  /** skip what is left (the player pressed on, or a harness asked): keeps what was measured */
  finish(): void {
    if (this.step !== 'done') { this.cal.source = 'trial'; this.cal.trials++; this.go('done'); }
  }

  onSample(s: TrialSample, dt: number): void {
    const fl = TRIAL.FLOOR[this.framing];
    this.t += dt;
    this.total += dt;
    switch (this.step) {
      case 'lean-a':
      case 'lean-b': {
        if (s.leanX > this.leanMax.right) this.leanMax.right = s.leanX;
        if (-s.leanX > this.leanMax.left) this.leanMax.left = -s.leanX;
        if (this.t >= TRIAL.LEAN_S) {
          if (this.step === 'lean-b') {
            // a side the player never leaned to keeps its starting value
            if (this.leanMax.left >= TRIAL.LEAN_SEEN) this.cal.lean.left = clamp(this.leanMax.left, TRIAL.FLOOR.lean, 1);
            if (this.leanMax.right >= TRIAL.LEAN_SEEN) this.cal.lean.right = clamp(this.leanMax.right, TRIAL.FLOOR.lean, 1);
            this.go('swim');
          } else this.go('lean-b');
        }
        break;
      }
      case 'swim': {
        if (this.lastKickCount !== null && s.kickCount > this.lastKickCount) this.kicks.push({ amp: s.kickAmp, rate: s.kickRate });
        this.lastKickCount = s.kickCount;
        // how far the kick itself moves the squat measure (it is read through the starting calibration here)
        if (this.t > 2) this.kickDepths.push(s.depth * this.cal.squat.depth);
        if (this.t >= TRIAL.SWIM_S || (this.kicks.length >= TRIAL.MIN_KICKS + 6 && this.t >= TRIAL.SWIM_S * 0.6)) {
          if (this.kicks.length >= 4) {
            // the first kicks of a bout are finding the rhythm: use the rest
            const k = this.kicks.slice(2);
            this.cal.kick.depth = clamp(median(k.map((x) => x.amp)), TRIAL.FLOOR.kickDepth, 1);
            const rates = k.map((x) => x.rate).filter((r) => r > 0.3);
            if (rates.length >= 2) this.cal.kick.cadence = clamp(median(rates), TRIAL.FLOOR.cadenceMin, TRIAL.FLOOR.cadenceMax);
            if (this.kickDepths.length >= 20) {
              const srt = [...this.kickDepths].sort((x, y) => x - y);
              this.cal.kick.tuck = clamp(srt[Math.floor(srt.length * 0.95)], 0, 0.5);
            }
          }
          this.go('squat-1');
        }
        break;
      }
      case 'squat-1':
      case 'squat-2': {
        // squat-1 is raw; squat-2 is read back through the provisional calibration
        const depthRaw = this.step === 'squat-1' ? s.depth : s.depth * this.cal.squat.depth;
        if (depthRaw > this.peak) { this.peak = depthRaw; this.heldS = 0; }
        if (this.peak >= fl.squat * 0.8 && depthRaw >= this.peak * 0.8) this.heldS += dt;
        if (this.heldS >= TRIAL.SQUAT_HOLD_S) {
          if (this.step === 'squat-1') { this.squat1.depth = this.peak; this.go('up-1'); }
          else { this.squat2.depth = this.peak; this.go('up-2'); }
        } else if (this.t >= TRIAL.STEP_TIMEOUT_S) {
          // never squatted: keep what we have and move on
          this.go(this.step === 'squat-1' ? 'squat-2' : 'arms');
        }
        break;
      }
      case 'up-1':
      case 'up-2': {
        const rateRaw = this.step === 'up-1' ? -s.rate * TRIAL.RAW_RATE_UNIT : -s.rate * this.cal.squat.standSpeed;
        const depthRaw = this.step === 'up-1' ? s.depth : s.depth * this.cal.squat.depth;
        if (rateRaw > this.peakRate) this.peakRate = rateRaw;
        const ref = this.step === 'up-1' ? this.squat1.depth : this.squat2.depth;
        const up = depthRaw <= Math.max(0.06, ref * 0.25);
        if (up && this.t > 0.25) {
          if (this.step === 'up-1') {
            this.squat1.rate = this.peakRate;
            // provisional: the second squat is played, and is the first breach
            this.cal.squat.depth = clamp(this.squat1.depth * TRIAL.SQUAT_SHARE, fl.squat, 1);
            if (this.squat1.rate > 0) this.cal.squat.standSpeed = clamp(this.squat1.rate, fl.stand, 8);
            this.go('squat-2');
          } else {
            this.squat2.rate = this.peakRate;
            // the calibrated squat is the deeper of the two; the calibrated stand the faster
            const depth = Math.max(this.squat1.depth, Math.min(this.squat2.depth, 1));
            this.cal.squat.depth = clamp(depth * TRIAL.SQUAT_SHARE, fl.squat, 1);
            this.cal.squat.standSpeed = clamp(Math.max(this.squat1.rate, this.squat2.rate), fl.stand, 8);
            this.go('arms');
          }
        } else if (this.t >= TRIAL.STEP_TIMEOUT_S) {
          this.go(this.step === 'up-1' ? 'squat-2' : 'arms');
        }
        break;
      }
      case 'arms': {
        if (this.lastArms !== null && dt > 0) this.armsRate = Math.max(this.armsRate, (s.armsRaised - this.lastArms) / dt);
        this.lastArms = s.armsRaised;
        if (s.armsRaised > this.armsPeak) this.armsPeak = s.armsRaised;
        const raised = this.armsPeak >= TRIAL.FLOOR.reach && s.armsRaised < this.armsPeak * 0.6;
        if ((raised && this.t > 0.8) || this.t >= TRIAL.ARMS_S) {
          if (this.armsPeak >= TRIAL.FLOOR.reach) {
            this.cal.arms.reach = clamp(this.armsPeak, TRIAL.FLOOR.reach, 1);
            // the shaped axis is slew-limited: the rate read here is a floor on the real one
            this.cal.arms.raiseSpeed = clamp(Math.max(this.armsRate, TRIAL.FLOOR.raise), TRIAL.FLOOR.raise, 6);
          }
          this.cal.source = 'trial';
          this.cal.trials++;
          this.go('done');
        }
        break;
      }
      default: break;
    }
  }

  /** the one line the player is given, in the world's terms */
  cue(): { text: string; glyph: string } | null {
    const fold = this.framing !== 'full';
    switch (this.step) {
      case 'lean-a': return { text: 'Lean to one side: follow the turn', glyph: 'lean' };
      case 'lean-b': return { text: 'Now lean the other way', glyph: 'lean' };
      case 'swim': return { text: 'Swim with me: kick in a steady rhythm', glyph: 'kick' };
      case 'squat-1': return { text: fold ? 'Down we go: fold forward and hold' : 'Down we go: squat low and hold', glyph: 'squat' };
      case 'up-1': return { text: fold ? 'And sit tall, fast' : 'And stand up, fast', glyph: 'stand' };
      case 'squat-2': return { text: fold ? 'Once more: fold down and hold' : 'Once more: down, and hold', glyph: 'squat' };
      case 'up-2': return { text: fold ? 'Now up, arms high, as fast as you can!' : 'Now up, as fast as you can!', glyph: 'burst' };
      case 'arms': return { text: 'Both arms up, then down', glyph: 'reach' };
      default: return null;
    }
  }
}

// ------------------------------------------------------------------ following the player from play

/** Moves a calibration slowly toward what the player actually does: each value sits where about
 *  one in five of their own moves reaches it (the 80th percentile), within a limit per outing. */
export class Adapter {
  private readonly start: { squat: number; stand: number; kick: number; cadence: number };
  changed = false;

  constructor(private cal: Calibration) {
    this.start = { squat: cal.squat.depth, stand: cal.squat.standSpeed, kick: cal.kick.depth, cadence: cal.kick.cadence };
  }

  private move(now: number, start: number, reached: boolean, lo: number, hi: number): number {
    const A = TRIAL.ADAPT;
    const next = now * (1 + A.step * (reached ? A.percentile : -(1 - A.percentile)));
    return clamp(next, Math.max(lo, start * (1 - A.maxMove)), Math.min(hi, start * (1 + A.maxMove)));
  }

  private mark(a: number, b: number): void {
    if (Math.abs(a - b) > 1e-9) { this.changed = true; if (this.cal.source !== 'default') this.cal.source = 'play'; }
  }

  /** one completed squat that was deep enough to coil: its peak, as a fraction of the calibrated depth (0..1) */
  squat(peakFrac: number): void {
    const fl = TRIAL.FLOOR[this.cal.framing];
    const v = this.move(this.cal.squat.depth, this.start.squat, peakFrac >= TRIAL.ADAPT.at, fl.squat, 1);
    this.mark(v, this.cal.squat.depth);
    this.cal.squat.depth = v;
  }

  /** one burst: its power (a multiple of the calibrated standing speed) */
  stand(power: number): void {
    const fl = TRIAL.FLOOR[this.cal.framing];
    const v = this.move(this.cal.squat.standSpeed, this.start.stand, power >= TRIAL.ADAPT.at, fl.stand, 8);
    this.mark(v, this.cal.squat.standSpeed);
    this.cal.squat.standSpeed = v;
  }

  /** one counted kick: its amplitude (swim.amp) and the rate it was made at */
  kick(amp: number, rate: number, quality: number): void {
    const v = this.move(this.cal.kick.depth, this.start.kick, amp / this.cal.kick.depth >= TRIAL.ADAPT.at, TRIAL.FLOOR.kickDepth, 1);
    this.mark(v, this.cal.kick.depth);
    this.cal.kick.depth = v;
    if (quality >= 0.5 && rate > 0.3) {
      const c = clamp(this.cal.kick.cadence + (rate - this.cal.kick.cadence) * 0.02,
        Math.max(TRIAL.FLOOR.cadenceMin, this.start.cadence * (1 - TRIAL.ADAPT.maxMove)), Math.min(TRIAL.FLOOR.cadenceMax, this.start.cadence * (1 + TRIAL.ADAPT.maxMove)));
      this.mark(c, this.cal.kick.cadence);
      this.cal.kick.cadence = c;
    }
  }
}

/** A short plain summary for the bus, the harness and the guide. */
export function calibrationSummary(cal: Calibration): Record<string, unknown> {
  const r = (v: number): number => Math.round(v * 1000) / 1000;
  return {
    framing: cal.framing, source: cal.source, trials: cal.trials,
    lean: { left: r(cal.lean.left), right: r(cal.lean.right) },
    kick: { depth: r(cal.kick.depth), cadence: r(cal.kick.cadence), tuck: r(cal.kick.tuck) },
    squat: { depth: r(cal.squat.depth), standSpeed: r(cal.squat.standSpeed) },
    arms: { reach: r(cal.arms.reach), raiseSpeed: r(cal.arms.raiseSpeed) },
    extra: cal.extra,
  };
}
