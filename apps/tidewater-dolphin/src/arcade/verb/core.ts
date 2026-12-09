// The verb's state machine: surge and breach (prompt 01 The Verb).
//
//   rhythm   quality-weighted kicks fill the surge S (0..3) in three tiers; it holds through a dive
//            and a leap, and falls when the rhythm stops
//   dive     a squat past the dive threshold winds the coil C (0..1)
//   burst    a fast stand turns surge tier × coil × power into a launch
//   air      form (tall and still) keeps the nose on the arc; a lean spins
//   entry    clean or flat; clean entries chain
//   skip     a quick shallow dip at ripple or better is a porpoising hop
//
// Pure logic. It is fed body signals as they arrive (so every recognised move is published at once:
// the cue rule) and the simulation's state once a frame; it publishes bus events through `emit` and
// asks for a launch or a skip through `act`. No DOM, no engine, no clock of its own.
// Tested in test/arcade/verb/core.ts.

import './events';
import type { ArcadeEvents } from '../kernel/events';
import { ASSIST, VERB, type AssistMode } from './tuning';

/** what the core takes from one body signal */
export interface VerbSignal {
  leanX: number;
  leanY: number;
  armsRaised: number;
  /** legs.squatDepth: 0..1 of the player's calibrated squat */
  depth: number;
  /** legs.crouchRate: + sinking, − standing, × their own standing speed */
  rate: number;
  /** legs.burst: power of a burst fired on this frame, else 0 */
  burst: number;
  /** legs.hops: running count */
  hops: number;
  kickCount: number;
  kickAmp: number;
  kickRate: number;
  kickQuality: number;
}

/** what the core is shown of the swim simulation, once a frame */
export interface VerbSimView {
  phase: 'swim' | 'air';
  /** metres under the local waterline */
  depthM: number;
  /** the water column here, metres */
  floorM: number;
  speed: number;
  launching: boolean;
  /** a skip is in the air (the simulation's phase stays 'swim' through it) */
  hopping: boolean;
  airSeq: number;
  apexSeq: number;
  airHop: boolean;
  /** this leap's highest point above the local waterline so far, metres */
  apexM: number;
  /** whole turns so far */
  spins: number;
  /** vertical speed the dolphin left the water with */
  vy0: number;
  entry: { seq: number; clean: boolean; hop: boolean; apexM: number; spins: number; airS: number; nose: number; rollOff: number };
  /** the sea surface at the dolphin is rising at this rate, m/s */
  swellRate: number;
}

export interface VerbActions {
  /** leave the water with this vertical speed; false if it could not begin */
  launch(vy: number): boolean;
  /** a skip that adds this much speed; false if it could not happen */
  hop(boost: number): boolean;
  /** multiply the vertical speed of the launch in progress (the reach, the swell) */
  boostLaunch(factor: number): void;
}

export type Emit = <K extends keyof ArcadeEvents>(type: K, data: ArcadeEvents[K]) => void;

export interface Leap {
  /** game seconds when the burst (or the old-way breach) began */
  t: number;
  tier: number;
  coil: number;
  power: number;
  reach: number;
  /** vertical speed asked of the simulation */
  vy: number;
  /** it began inside the chain window of a clean entry */
  continues: boolean;
  /** filled at the top and at the entry */
  metres: number;
  spins: number;
  clean: boolean | null;
  chain: number;
  score: number;
  /** seconds from the burst to leaving the water */
  riseS: number | null;
}

export interface VerbHooks {
  /** a burst may launch right now (false during the sea trial's measuring squat) */
  burstAllowed?(): boolean;
  /** one counted kick, for calibration to follow */
  onKick?(amp: number, rate: number, quality: number): void;
  /** one squat deep enough to coil ended: its peak as a fraction of the calibrated depth */
  onSquat?(peak: number): void;
  /** one burst: its power */
  onStand?(power: number): void;
  /** a leap was scored at its entry */
  onLeap?(leap: Leap): void;
  /** the surge is held for another reason (the sea trial's squats: the first breach keeps the tier the swim earned) */
  holdSurge?(): boolean;
  /** the least a counted kick is worth right now (the sea trial, before the player's own kick is known) */
  kickFloor?(): number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** The surge meter: S in 0..SURGE_MAX, a tier with a little hysteresis on the way down. */
export class Surge {
  s = 0;
  tier: 0 | 1 | 2 | 3 = 0;
  /** seconds since a kick good enough to keep the rhythm alive */
  idle = 0;

  /** one counted kick of quality q; returns the tier reached if this kick raised it */
  kick(q: number): number | null {
    const band = Math.min(2, Math.floor(this.s));
    this.s = Math.min(VERB.SURGE_MAX, this.s + VERB.GAIN[band] * clamp(q, 0, 1));
    if (q >= VERB.WEAK_Q) this.idle = 0;
    return this.retier();
  }

  /** time passes; `held` (a dive, a launch, the air) freezes it. Returns the tier fallen to, if it fell */
  update(dt: number, held: boolean, holdS: number): number | null {
    if (held) { this.idle = 0; return null; }
    this.idle += dt;
    if (this.idle > holdS && this.s > 0) this.s = Math.max(0, this.s - VERB.DECAY_PER_S * dt);
    return this.retier();
  }

  /** a leap spends it: a tier's worth on a clean entry, all of it on a flat one */
  spend(clean: boolean): number | null {
    this.s = clean ? Math.max(0, this.s - VERB.SPEND_CLEAN) : 0;
    this.idle = 0;
    // the spend lands exactly on the tier below: no hysteresis
    const t = Math.min(3, Math.floor(this.s + 1e-9)) as 0 | 1 | 2 | 3;
    if (t !== this.tier) { this.tier = t; return t; }
    return null;
  }

  private retier(): number | null {
    const up = Math.min(3, Math.floor(this.s + 1e-9)) as 0 | 1 | 2 | 3;
    if (up > this.tier) { this.tier = up; return up; }
    if (this.s < this.tier - VERB.TIER_HYST) { this.tier = up; return up; }
    return null;
  }
}

export class VerbCore {
  readonly surge = new Surge();
  assist: AssistMode;
  /** game seconds (advanced by update) */
  t = 0;

  // ---- the squat and the coil
  squatting = false;
  diving = false;
  coil = 0;
  private squatPeak = 0;
  private squatBurst = false;
  private coilFullSaid = false;
  private coilIdle = 0;

  // ---- the leap
  leap: Leap | null = null;
  lastLeap: Leap | null = null;
  inAir = false;
  private reachLeft = 0;
  private swellDone = false;
  private airSeq = 0;
  private apexSeq = 0;
  private entrySeq = 0;
  private airHop = false;

  // ---- chains
  chain = 0;
  runs = 0;
  private lastCleanT = -Infinity;

  // ---- porpoising
  hopRun = 0;
  hopsTotal = 0;
  private lastHopT = -Infinity;
  private lastHops: number | null = null;

  // ---- totals for this visit
  leaps = 0;
  bestM = 0;
  cleanEntries = 0;
  flatEntries = 0;
  kicks = 0;

  /** the depths (fractions of the player's own squat) at which the squat is announced and the dolphin
   *  dives: the tuned values unless the player's own kick would reach them (calibration.thresholdsFor) */
  /** what both arms thrown up at the burst add. Zero for waist-up and seated players: there the reach
   *  is the release itself, not something on top of it (with it they leapt a fifth higher than a
   *  standing player at the same tier: 6.0 m against 5.0, measured offline 2026-12-08) */
  reachBonus: number = VERB.REACH_BONUS;
  cueDepth: number = VERB.CUE_DEPTH;
  cueEarlyDepth: number = VERB.CUE_EARLY_DEPTH;
  diveDepth: number = VERB.DIVE_DEPTH;

  private sig: VerbSignal | null = null;
  private sigAge = Infinity;
  private lastKickCount: number | null = null;
  private sim: VerbSimView | null = null;

  constructor(assist: AssistMode, private emit: Emit, private act: VerbActions, private hooks: VerbHooks = {}) {
    this.assist = assist;
  }

  /** the source of signals changed (the body took over from the keyboard, or back): their running
   *  counts are not comparable, so start counting again from the next signal */
  resync(): void {
    this.lastKickCount = null;
    this.lastHops = null;
  }

  // ------------------------------------------------------------------ signals (as they arrive)

  /** One body signal. Everything that confirms a move is published here, not a frame later. */
  onSignal(s: VerbSignal): void {
    this.sig = s;
    this.sigAge = 0;
    const sim = this.sim;
    const swimming = !!sim && sim.phase === 'swim' && !sim.launching;

    // ---- kicks: each counted kick adds to the surge in proportion to its quality
    if (this.lastKickCount !== null && s.kickCount > this.lastKickCount) {
      const n = Math.min(3, s.kickCount - this.lastKickCount);
      for (let i = 0; i < n; i++) {
        this.kicks++;
        const before = this.surge.tier;
        const q = Math.max(s.kickQuality, this.hooks.kickFloor ? this.hooks.kickFloor() : 0);
        const up = this.surge.kick(q);
        this.emit('kick', { rate: s.kickRate, quality: q, amp: s.kickAmp, count: s.kickCount });
        if (up !== null && up > before) this.emit('surge:tier', { tier: up as 0 | 1 | 2 | 3, direction: 'up' });
        this.hooks.onKick?.(s.kickAmp, s.kickRate, q);
      }
    }
    this.lastKickCount = s.kickCount;

    // ---- the squat begins: the cue, at once, before the dolphin has answered
    if (!this.squatting) {
      const begun = s.depth >= this.cueDepth || (s.depth >= this.cueEarlyDepth && s.rate >= VERB.CUE_EARLY_RATE);
      if (begun && swimming) {
        this.squatting = true;
        this.squatPeak = s.depth;
        this.squatBurst = false;
        this.coilFullSaid = false;
        this.emit('dive:start', { depth: sim ? sim.depthM : 0, coil: this.coil });
      }
    } else {
      if (s.depth > this.squatPeak) this.squatPeak = s.depth;
      if (s.depth < this.cueEarlyDepth * 0.8) this.endSquat();
    }
    this.diving = this.squatting && s.depth >= this.diveDepth;

    // ---- the burst
    if (s.burst > 0) this.onBurst(s.burst, s);

    // ---- the reach: both arms thrown up at the burst
    if (this.reachLeft > 0 && s.armsRaised >= VERB.REACH_ON && this.leap && this.leap.reach === 0) {
      this.leap.reach = 1;
      this.reachLeft = 0;
      if (this.reachBonus > 0) this.act.boostLaunch(1 + this.reachBonus);
    }

    // ---- hops (porpoising)
    // (a detector that was switched off and on again starts its count from zero)
    if (this.lastHops !== null && s.hops > this.lastHops) this.onHop();
    this.lastHops = s.hops;
  }

  private endSquat(): void {
    this.squatting = false;
    this.diving = false;
    this.emit('dive:end', { burst: this.squatBurst, coil: this.coil });
    if (this.squatPeak >= this.diveDepth) this.hooks.onSquat?.(Math.min(1, this.squatPeak));
  }

  private onBurst(power: number, s: VerbSignal): void {
    const sim = this.sim;
    if (!sim || sim.phase !== 'swim' || sim.launching || sim.hopping) return;
    if (this.hooks.burstAllowed && !this.hooks.burstAllowed()) return;
    const tier = this.surge.tier;
    const coil = this.coil;
    const reach = s.armsRaised >= VERB.REACH_ON ? 1 : 0;
    const vy = VERB.V_MAX * VERB.TIER_FACTOR[tier] * coil * power * (1 + this.reachBonus * reach);
    const continues = this.chain > 0 && this.t - this.lastCleanT <= ASSIST[this.assist].chainWindowS;
    if (!continues && this.chain > 0) { this.emit('chain:end', { length: this.chain }); this.chain = 0; }
    this.act.launch(vy);
    this.leap = { t: this.t, tier, coil, power, reach, vy, continues, metres: 0, spins: 0, clean: null, chain: this.chain, score: 0, riseS: null };
    this.reachLeft = reach ? 0 : VERB.REACH_WINDOW_S;
    this.swellDone = false;
    this.squatBurst = true;
    this.coil = 0;
    this.emit('burst', { power, tier, coil, reach });
    this.hooks.onStand?.(power);
  }

  private onHop(): void {
    const sim = this.sim;
    if (!sim || sim.phase !== 'swim' || sim.launching || sim.hopping) return;
    if (this.surge.tier < VERB.HOP_MIN_TIER) return;
    if (!this.act.hop(VERB.HOP_BOOST)) return;
    this.hopRun = this.t - this.lastHopT <= VERB.HOP_RUN_S ? this.hopRun + 1 : 1;
    this.lastHopT = this.t;
    this.hopsTotal++;
    this.emit('porpoise', { count: this.hopRun, speed: sim.speed });
  }

  // ------------------------------------------------------------------ once a frame

  update(dt: number, sim: VerbSimView): void {
    this.t += dt;
    this.sim = sim;
    this.sigAge += dt * 1000;
    const a = ASSIST[this.assist];
    const fresh = this.sigAge <= VERB.STALE_MS && this.sig !== null;
    const depth = fresh ? this.sig!.depth : 0;
    if (!fresh && this.squatting) this.endSquat();

    // ---- the surge: held through a dive, a launch and the air; falls when the rhythm stops
    const held = (this.diving && fresh) || sim.launching || sim.hopping || sim.phase === 'air' || (this.hooks.holdSurge ? this.hooks.holdSurge() : false);
    const before = this.surge.tier;
    const fell = this.surge.update(dt, held, a.holdS);
    if (fell !== null && fell < before) this.emit('surge:tier', { tier: fell as 0 | 1 | 2 | 3, direction: 'down' });

    // ---- the coil: fills while the squat is past the dive threshold, faster and further the deeper it is
    if (fresh && depth >= this.diveDepth && sim.phase === 'swim' && !sim.launching) {
      const span = Math.max(0.05, VERB.COIL_FULL_DEPTH - this.diveDepth);
      const f = clamp((depth - this.diveDepth) / span, 0, 1);
      const fPeak = clamp((this.squatPeak - this.diveDepth) / span, 0, 1);
      const cap = VERB.COIL_CAP_SHALLOW + (1 - VERB.COIL_CAP_SHALLOW) * fPeak;
      const rate = ((VERB.COIL_SLOW + (1 - VERB.COIL_SLOW) * f) / VERB.COIL_S) * a.coilRate;
      this.coil = Math.max(this.coil, Math.min(cap, this.coil + rate * dt));
      this.coilIdle = 0;
      if (this.coil >= 1 - 1e-6 && !this.coilFullSaid) {
        this.coilFullSaid = true;
        this.emit('coil:full', { depth: sim.depthM, coil: 1 });
      }
    } else if (this.coil > 0) {
      // remembered for a moment after the squat ends (the burst arrives as the player stands), then gone
      this.coilIdle += dt;
      if (this.coilIdle > VERB.COIL_KEEP_S) this.coil = Math.max(0, this.coil - 2 * dt);
    }

    // ---- a launch in progress: the reach window, and the swell
    if (this.reachLeft > 0) this.reachLeft = Math.max(0, this.reachLeft - dt);
    if (sim.launching && this.leap && !this.swellDone && sim.depthM < 0.8) {
      // leaving the water on a rising swell is worth a little more (mastery; never taught)
      this.swellDone = true;
      const rise = clamp(sim.swellRate / VERB.SWELL_RISE_MPS, 0, 1);
      if (rise > 0.05) this.act.boostLaunch(1 + VERB.SWELL_BONUS * rise);
    }

    // ---- the air
    if (sim.airSeq !== this.airSeq) {
      this.airSeq = sim.airSeq;
      this.inAir = true;
      this.airHop = sim.airHop;
      if (!sim.airHop) {
        if (!this.leap || this.leap.clean !== null || this.leap.riseS !== null) {
          // a leap begun the old way (speed and a steep climb), with no burst
          const continues = this.chain > 0 && this.t - this.lastCleanT <= a.chainWindowS;
          if (!continues && this.chain > 0) { this.emit('chain:end', { length: this.chain }); this.chain = 0; }
          this.leap = { t: this.t, tier: this.surge.tier, coil: 0, power: 0, reach: 0, vy: sim.vy0, continues, metres: 0, spins: 0, clean: null, chain: this.chain, score: 0, riseS: 0 };
        } else {
          this.leap.riseS = this.t - this.leap.t;
          this.leap.vy = sim.vy0;
        }
      }
      this.emit('air:start', { tier: this.leap && !sim.airHop ? this.leap.tier : this.surge.tier, vy: sim.vy0, hop: sim.airHop });
    }
    if (sim.apexSeq !== this.apexSeq) {
      this.apexSeq = sim.apexSeq;
      if (!this.airHop && this.leap) {
        this.leap.metres = Math.max(0, sim.apexM);
        this.leap.spins = sim.spins;
        this.emit('air:apex', { metres: Math.round(this.leap.metres * 100) / 100, spins: sim.spins });
      }
    }
    if (sim.entry.seq !== this.entrySeq) {
      this.entrySeq = sim.entry.seq;
      this.inAir = false;
      if (!sim.entry.hop) this.onEntry(sim);
    }
    // a launch that never left the water (too weak, or the surface was not reached)
    if (this.leap && this.leap.clean === null && this.leap.riseS === null && !sim.launching && sim.phase === 'swim' && this.t - this.leap.t > 0.2) {
      this.leap.clean = false;
      this.leap.riseS = -1;
    }

    // ---- the chain window runs out
    if (this.chain > 0 && !this.inAir && !sim.launching && this.t - this.lastCleanT > a.chainWindowS) {
      this.emit('chain:end', { length: this.chain });
      this.chain = 0;
    }
    if (this.hopRun > 0 && this.t - this.lastHopT > VERB.HOP_RUN_S) this.hopRun = 0;
  }

  private onEntry(sim: VerbSimView): void {
    const leap = this.leap;
    if (!leap || leap.clean !== null) return;
    const e = sim.entry;
    leap.metres = Math.max(leap.metres, e.apexM);
    leap.spins = e.spins;
    leap.clean = e.clean;
    const scored = leap.metres >= VERB.LEAP_MIN_M;
    const before = this.surge.tier;
    let link = false;
    if (scored) {
      this.leaps++;
      if (leap.metres > this.bestM) this.bestM = leap.metres;
      if (e.clean) {
        this.cleanEntries++;
        // a link is a real leap; a clean one too small to be a link leaves the chain as it was
        if (leap.metres >= VERB.CHAIN_MIN_M) {
          link = true;
          this.chain = leap.continues ? this.chain + 1 : 1;
          this.lastCleanT = this.t;
        }
      } else {
        if (this.chain > 0) this.emit('chain:end', { length: this.chain });
        this.chain = 0;
        this.flatEntries++;
      }
      const fell = this.surge.spend(e.clean);
      if (fell !== null && fell < before) this.emit('surge:tier', { tier: fell as 0 | 1 | 2 | 3, direction: 'down' });
    }
    leap.chain = link ? this.chain : 0;
    leap.score = leap.metres * (1 + VERB.SPIN_STEP * leap.spins) * (1 + VERB.FLOW_STEP * Math.max(0, leap.chain - 1));
    this.lastLeap = leap;
    this.emit('entry', { kind: e.clean ? 'clean' : 'flat', chain: this.chain });
    if (link && this.chain % VERB.RUN === 0) {
      this.runs++;
      this.emit('verb:run', { runs: this.runs, chain: this.chain });
    }
    if (scored) this.hooks.onLeap?.(leap);
  }

  // ------------------------------------------------------------------ what the simulation is told

  /** the player's form (tall and still), the spin, the cruise for the tier, and the assist's softness */
  simInputs(): { formIn: number; spinIn: number; soft: boolean; cruise: number; float: boolean } {
    const a = ASSIST[this.assist];
    const s = this.sigAge <= VERB.STALE_MS ? this.sig : null;
    // no signal (keyboard, tracking lost): the dolphin keeps its form
    const lean = s ? Math.max(Math.abs(s.leanX), Math.abs(s.leanY) * 0.6) : 0;
    const formIn = !s ? 1 : s.depth <= VERB.FORM_DEPTH && lean <= VERB.FORM_LEAN ? 1 : 0;
    const spinIn = s && Math.abs(s.leanX) >= VERB.SPIN_LEAN ? s.leanX : 0;
    return { formIn, spinIn, soft: a.softEntry, cruise: VERB.CRUISE[this.surge.tier], float: a.float };
  }

  /** the squat depth the dive should use right now (0 when the signal is stale) */
  depth(): number {
    return this.sigAge <= VERB.STALE_MS && this.sig ? this.sig.depth : 0;
  }

  /** the water here is too shallow for a real leap */
  shallow(): boolean {
    return !!this.sim && this.sim.floorM < VERB.SHALLOW_M;
  }

  /** seconds left in the chain window (0 when there is no chain) */
  chainLeft(): number {
    return this.chain > 0 ? Math.max(0, ASSIST[this.assist].chainWindowS - (this.t - this.lastCleanT)) : 0;
  }
}
