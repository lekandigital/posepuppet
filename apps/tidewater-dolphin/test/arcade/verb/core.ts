// The verb's state machine (src/arcade/verb/core.ts): the surge, the coil, the burst, entries,
// chains and hops, against a small stand-in for the swim simulation. 01 The Verb's area.
//   npx tsx test/arcade/verb/core.ts
import { ok, done } from '../_t';
import { Surge, VerbCore, type VerbSignal, type VerbSimView } from '../../../src/arcade/verb/core';
import { ASSIST, VERB } from '../../../src/arcade/verb/tuning';

const DT = 1 / 60;
/** a stand-in for the simulation: a launch takes 0.8 s to surface, the air lasts 2 s, entries are as told */
class World {
  events: { type: string; data: Record<string, unknown>; t: number }[] = [];
  view: VerbSimView = { phase: 'swim', depthM: 0.5, floorM: 9, speed: 5, launching: false, hopping: false, airSeq: 0, apexSeq: 0, airHop: false, apexM: 0, spins: 0, vy0: 0, entry: { seq: 0, clean: true, hop: false, apexM: 0, spins: 0, airS: 0, nose: 0, rollOff: 0 }, swellRate: 0 };
  launches: number[] = [];
  hops = 0;
  boosts: number[] = [];
  nextClean = true;
  private phaseT = 0;
  private vy = 0;
  core: VerbCore;
  sig: VerbSignal = { leanX: 0, leanY: 0, armsRaised: 0, depth: 0, rate: 0, burst: 0, hops: 0, kickCount: 0, kickAmp: 0.85, kickRate: 1.2, kickQuality: 1 };
  constructor(assist: 'full' | 'standard' | 'expert' = 'standard', hooks = {}) {
    this.core = new VerbCore(assist, (type, data) => this.events.push({ type, data: data as Record<string, unknown>, t: this.core ? this.core.t : 0 }), {
      launch: (vy) => { if (this.view.phase !== 'swim' || this.view.launching) return false; this.launches.push(vy); this.vy = vy; this.view.launching = true; this.phaseT = 0; return true; },
      hop: () => { if (this.view.phase !== 'swim' || this.view.hopping || this.view.depthM > 1.6) return false; this.hops++; this.view.hopping = true; this.view.airHop = true; this.view.airSeq++; this.phaseT = 0; return true; },
      boostLaunch: (f) => { this.boosts.push(f); this.vy *= f; },
    }, hooks);
  }
  /** advance `seconds`, feeding the current signal 30 times a second */
  run(seconds: number, each?: (t: number) => void): void {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) {
      each?.(i * DT);
      if (i % 2 === 0) { this.core.onSignal({ ...this.sig }); this.sig.burst = 0; }
      this.step();
      this.core.update(DT, this.view);
    }
  }
  private step(): void {
    const v = this.view;
    this.phaseT += DT;
    if (v.hopping) {
      // a skip: 0.7 s in a low arc, the phase stays swim
      if (this.phaseT >= 0.7) { v.hopping = false; v.entry = { seq: v.entry.seq + 1, clean: true, hop: true, apexM: 0.25, spins: 0, airS: 0.7, nose: 0, rollOff: 0 }; }
    } else if (v.launching && this.phaseT >= 0.8) {
      v.launching = false;
      if (this.vy >= 1.6) { v.phase = 'air'; v.airHop = false; v.airSeq++; v.vy0 = this.vy; v.apexM = 0; this.phaseT = 0; }
    } else if (v.phase === 'air') {
      const airS = v.airHop ? 0.7 : 2.0;
      const apex = v.airHop ? 0.25 : (this.vy * this.vy) / 15 - 0.4;
      if (!v.airHop && this.phaseT >= airS / 2 && v.apexSeq < v.airSeq) { v.apexSeq = v.airSeq; v.apexM = apex; }
      if (this.phaseT >= airS) { v.phase = 'swim'; v.entry = { seq: v.entry.seq + 1, clean: v.airHop ? true : this.nextClean, hop: v.airHop, apexM: apex, spins: 0, airS, nose: 0, rollOff: 0 }; }
    }
    if (this.sig.depth >= VERB.DIVE_DEPTH && v.phase === 'swim' && !v.launching) v.depthM = Math.min(5, v.depthM + 3.3 * DT);
    else if (v.phase === 'swim' && !v.launching) v.depthM = Math.max(0.5, v.depthM - 1.5 * DT);
  }
  kick(q = 1): void { this.sig.kickCount++; this.sig.kickQuality = q; }
  types(): string[] { return this.events.map((e) => e.type); }
  count(type: string): number { return this.events.filter((e) => e.type === type).length; }
  last(type: string): Record<string, unknown> | undefined { return [...this.events].reverse().find((e) => e.type === type)?.data; }
  /** kick steadily for `seconds` at `hz` with quality q */
  swim(seconds: number, hz = 1.2, q = 1): void { let next = 0; this.run(seconds, (t) => { if (t >= next) { this.kick(q); next += 1 / hz; } }); }
  /** one squat held for `hold` seconds at `depth`, then a stand of power p; runs until the dolphin is back in the water */
  leap(hold = 1.6, depth = 1, p = 1): void {
    this.sig.depth = depth; this.sig.rate = 0.8;
    this.run(hold);
    this.sig.depth = depth * 0.55; this.sig.rate = -p; this.sig.burst = p;
    this.run(0.05);
    this.sig.depth = 0; this.sig.rate = 0;
    const seq = this.view.entry.seq;
    this.run(0.1);
    for (let i = 0; i < 400 && (this.view.launching || this.view.phase === 'air'); i++) this.run(0.05);
    void seq;
  }
}

// ---- the surge
{
  const s = new Surge();
  let n = 0;
  while (s.tier < 1) { s.kick(1); n++; }
  ok('about six full kicks reach ripple', n >= 5 && n <= 6, n);
  while (s.tier < 2) { s.kick(1); n++; }
  ok('about fourteen reach swell', n >= 13 && n <= 14, n);
  while (s.tier < 3) { s.kick(1); n++; }
  ok('about twenty-four reach surge: 20 s at 1.2 a second', n >= 23 && n <= 25, { kicks: n, seconds: +(n / 1.2).toFixed(1) });
  const full = new Surge(); full.kick(1);
  const half = new Surge(); half.kick(0.13);
  ok('a half-depth kick (quality 0.13 from the detector) adds under 15% of a full one', half.s < 0.15 * full.s, +(half.s / full.s).toFixed(3));
}
{
  const w = new World();
  w.swim(22);
  ok('twenty-two seconds of good rhythm is the top tier, with a tier-up event for each', w.core.surge.tier === 3 && w.events.filter((e) => e.type === 'surge:tier' && e.data.direction === 'up').map((e) => e.data.tier).join() === '1,2,3', w.core.surge.s);
  ok('every counted kick is a kick event with its quality', w.count('kick') === w.core.kicks && w.last('kick')!.quality === 1);
  w.kick(); w.run(0.1);
  const held = w.core.surge.s;
  w.run(1.2);
  ok('when the rhythm stops the surge holds for a moment', w.core.surge.s === held && held === 3, w.core.surge.s);
  w.run(2.7);
  ok('then it falls about half a tier a second, with a tier-down event', w.core.surge.s < 2.2 && w.core.surge.s > 1.5 && w.last('surge:tier')!.direction === 'down', w.core.surge.s);
  w.swim(40, 1.2, 0.12);
  ok('a lazy player (half-depth kicks) never keeps the rhythm alive: the surge drains to nothing', w.core.surge.tier === 0 && w.core.surge.s < 0.4, w.core.surge.s);
}
{
  const w = new World();
  w.swim(12);
  const s0 = w.core.surge.s;
  w.sig.depth = 1; w.run(4);
  ok('a dive holds the surge', w.core.surge.s === s0, { before: s0, after: w.core.surge.s });
}

// ---- the dive and the coil
{
  const w = new World();
  w.sig.depth = 0.05; w.run(0.2);
  ok('standing: no dive event', w.count('dive:start') === 0);
  w.sig.depth = 0.16; w.core.onSignal({ ...w.sig });
  ok('the squat-begins cue is published on the very signal that shows it', w.count('dive:start') === 1);
  w.sig.depth = 1; w.run(0.6);
  ok('the coil fills while squatting past the dive threshold', w.core.coil > 0.4 && w.core.coil < 0.6, w.core.coil);
  w.run(0.7);
  ok('it is full after about 1.2 s at full depth, and says so once', w.core.coil === 1 && w.count('coil:full') === 1);
  w.run(3);
  ok('holding longer gains nothing', w.core.coil === 1 && w.count('coil:full') === 1);
  w.sig.depth = 0; w.run(0.3);
  ok('standing up slowly ends the dive without a burst', w.last('dive:end')!.burst === false && w.launches.length === 0);
  w.run(1.5);
  ok('and the coil is gone a moment later', w.core.coil === 0);
  const sh = new World();
  sh.sig.depth = 0.45; sh.run(4);
  ok('a shallow squat fills a smaller coil (a squat at 70% or more can fill it)', sh.core.coil > 0.5 && sh.core.coil < 0.75 && sh.count('coil:full') === 0, sh.core.coil);
  const mid = new World();
  mid.sig.depth = 0.7; mid.run(2);
  ok('a squat at 70% of the calibrated depth works as well as a full one', mid.core.coil === 1);
  const fa = new World('full');
  fa.sig.depth = 1; fa.run(1.0);
  ok('full assist fills the coil a little faster', fa.core.coil === 1);
}

{
  // thresholds moved up for a player whose kick reaches the tuned ones
  const w = new World();
  w.core.cueDepth = 0.26; w.core.cueEarlyDepth = 0.23; w.core.diveDepth = 0.4;
  w.sig.depth = 0.2; w.sig.rate = 0.5; w.run(0.3);
  ok('with raised thresholds a kick-sized dip is not announced as a squat', w.count('dive:start') === 0 && !w.core.diving);
  w.sig.depth = 0.38; w.run(0.3);
  ok('…a deeper one is, and does not dive until past the dive threshold', w.count('dive:start') === 1 && !w.core.diving && w.core.coil === 0);
  w.sig.depth = 0.9; w.run(1.5);
  ok('…and a real squat coils fully', w.core.diving && w.core.coil === 1);
}

// ---- the burst and the launch
{
  const w = new World();
  w.swim(22);
  w.leap(1.6, 1, 1);
  const b = w.last('burst')!;
  ok('a burst at the top tier with a full coil and the player\'s own speed asks for V_MAX', Math.abs(w.launches[0] - VERB.V_MAX) < 1e-6 && b.tier === 3 && b.coil === 1 && b.power === 1, w.launches[0]);
  ok('the events of one leap, in order', ['dive:start', 'coil:full', 'burst', 'air:start', 'air:apex', 'entry'].every((t, i, a) => i === 0 || w.types().indexOf(t) > w.types().indexOf(a[i - 1])), w.types().filter((t) => t !== 'kick' && t !== 'surge:tier'));
  ok('air:apex carries the height', Math.abs((w.last('air:apex')!.metres as number) - 5) < 0.05, w.last('air:apex'));
  ok('a clean entry costs one tier of surge', w.core.surge.tier === 2 && Math.abs(w.core.surge.s - 2) < 0.01, w.core.surge.s);
  ok('and starts a chain', w.last('entry')!.kind === 'clean' && w.last('entry')!.chain === 1 && w.core.chain === 1);
}
{
  const tiers = [0, 1, 2, 3].map((tier) => { const w = new World(); if (tier) w.swim([0, 6, 13, 22][tier]); w.leap(); return { tier: w.last('burst')!.tier, vy: w.launches[0] }; });
  ok('the launch speed steps with the tier', tiers.every((x, i) => x.tier === i && Math.abs(x.vy - VERB.V_MAX * VERB.TIER_FACTOR[i]) < 1e-6), tiers);
  const weak = new World(); weak.swim(22); weak.leap(0.5, 1, 0.6);
  ok('a short hold and a slow stand make a much smaller leap (coil × power)', weak.launches[0] < 0.4 * VERB.V_MAX, +(weak.launches[0] / VERB.V_MAX).toFixed(2));
  const reach = new World(); reach.swim(22); reach.sig.armsRaised = 0.9; reach.leap();
  ok('arms thrown up at the burst add a tenth', Math.abs(reach.launches[0] - VERB.V_MAX * 1.1) < 1e-6 && reach.last('burst')!.reach === 1);
  const late = new World(); late.swim(22);
  late.sig.depth = 1; late.run(1.6); late.sig.depth = 0.5; late.sig.burst = 1; late.run(0.05); late.sig.depth = 0; late.sig.armsRaised = 0.9; late.run(0.2);
  ok('…also when the arms arrive a moment after the stand', late.boosts.length === 1 && Math.abs(late.boosts[0] - 1.1) < 1e-9);
  const gated = new World('standard', { burstAllowed: () => false }); gated.swim(8); gated.leap();
  ok('while the sea trial is measuring, a burst does not launch', gated.launches.length === 0 && gated.count('burst') === 0);
}

// ---- entries, chains, flow
{
  const w = new World();
  w.swim(22);
  w.leap();
  w.swim(4.5); w.leap();
  ok('a breach begun within the window of a clean entry continues the chain', w.core.chain === 2 && w.last('entry')!.chain === 2);
  ok('air in a chain is scored with the flow multiplier', Math.abs(w.core.lastLeap!.score - w.core.lastLeap!.metres * (1 + VERB.FLOW_STEP)) < 1e-9);
  w.swim(4.5); w.leap();
  ok('a chain of three is a run', w.core.chain === 3 && w.core.runs === 1 && w.count('verb:run') === 1);
  w.nextClean = false;
  w.swim(4.5); w.leap();
  ok('a flat entry ends the chain and takes the whole surge', w.core.chain === 0 && w.core.surge.s === 0 && w.last('entry')!.kind === 'flat' && w.last('chain:end')!.length === 3);
  ok('…and nothing else: the leap still counts', w.core.leaps === 4 && w.core.flatEntries === 1);
}
{
  const w = new World();
  w.swim(22); w.leap();
  w.swim(ASSIST.standard.chainWindowS + 0.5);
  ok('the chain is lost when the window runs out', w.core.chain === 0 && w.last('chain:end')!.length === 1);
  w.leap();
  ok('the next clean entry starts a new one', w.core.chain === 1);
  const std = new World(); std.swim(22); std.leap(); std.swim(7.0); std.leap(1.4);
  const f = new World('full'); f.swim(22); f.leap(); f.swim(7.0); f.leap(1.4);
  ok('full assist widens the chain window (8.4 s after the entry: too late at standard, in time at full)', f.core.chain === 2 && std.core.chain === 1, { full: f.core.chain, standard: std.core.chain });
  const e = new World('expert'); e.swim(22); e.leap(); e.swim(5.5); e.leap(1.4);
  ok('expert narrows it', e.core.chain === 1);
}

// ---- a link is a real leap; the reach; the sea trial's hold and floor
{
  // a clean leap too small to be a link (tier 0: 0.8 m) neither extends the chain nor ends it
  const w = new World();
  w.swim(22); w.leap();
  ok('a top-tier leap starts a chain', w.core.chain === 1);
  w.core.surge.s = 0; w.core.surge.tier = 0;
  w.leap();
  ok('a clean hop of 0.8 m right after it is not a link: the chain is as it was, and the hop is not labelled as part of it', w.core.chain === 1 && w.core.lastLeap!.chain === 0 && w.core.lastLeap!.clean === true && w.core.leaps === 2, { chain: w.core.chain, m: +w.core.lastLeap!.metres.toFixed(2) });
  w.swim(ASSIST.standard.chainWindowS);
  ok('…and the window ran from the real leap, not from the hop', w.core.chain === 0);
  const hops = new World();
  for (let i = 0; i < 4; i++) { hops.leap(); hops.run(0.5); }
  ok('squat-and-stand with no surge never makes a chain or a run, however clean', hops.core.chain === 0 && hops.core.runs === 0 && hops.core.leaps === 4, { leaps: hops.core.leaps });
}
{
  const seated = new World(); seated.core.reachBonus = 0; seated.swim(22); seated.sig.armsRaised = 0.9; seated.leap();
  ok('waist-up and seated: the reach is the release, not a bonus on top (the launch is V_MAX, not a tenth more)', Math.abs(seated.launches[0] - VERB.V_MAX) < 1e-6 && seated.boosts.length === 0, seated.launches[0]);
}
{
  let hold = true;
  const w = new World('standard', { holdSurge: () => hold, kickFloor: () => (hold ? 0.75 : 0) });
  w.swim(8, 1.2, 0.2);
  ok('while the sea trial has not measured the kick, every counted kick is worth the floor (ripple in 8 s, even from kicks the generic body would call weak)', w.core.surge.tier >= 1 && w.last('kick')!.quality === 0.75, w.core.surge.s);
  const s0 = w.core.surge.s;
  w.run(6);
  ok('and the surge is held through the trial\'s squats', w.core.surge.s === s0);
  hold = false;
  w.run(4);
  ok('afterwards it drains as it always does', w.core.surge.s < s0 - 0.8, w.core.surge.s);
}

// ---- porpoising
{
  const w = new World();
  w.sig.hops = 1; w.run(0.1);
  ok('with no surge a hop is not a skip', w.hops === 0 && w.count('porpoise') === 0);
  w.swim(7);
  for (let i = 0; i < 4; i++) { w.sig.hops++; w.swim(1.0); }
  ok('at ripple or better each hop is a skip, counted as a run', w.hops === 4 && w.last('porpoise')!.count === 4, w.last('porpoise'));
  ok('skips do not touch the chain or count as leaps', w.core.chain === 0 && w.core.leaps === 0);
  w.swim(3);
  ok('the run of skips ends when they stop', w.core.hopRun === 0);
}

// ---- what the simulation is told
{
  const w = new World();
  w.run(0.1);
  ok('tall and still: form whole, no spin', w.core.simInputs().formIn === 1 && w.core.simInputs().spinIn === 0);
  w.sig.depth = 0.5; w.run(0.1);
  ok('crouched: form gone', w.core.simInputs().formIn === 0);
  w.sig.depth = 0; w.sig.leanX = 0.8; w.run(0.1);
  ok('leaning hard: form gone, and the lean spins', w.core.simInputs().formIn === 0 && w.core.simInputs().spinIn === 0.8);
  w.sig.leanX = 0; w.run(0.1);
  w.swim(7);
  ok('the cruise follows the tier', w.core.simInputs().cruise === VERB.CRUISE[1]);
  // no signal for a while (tracking lost, or the keyboard)
  for (let i = 0; i < 40; i++) w.core.update(DT, w.view);
  ok('with no signal the dolphin keeps its form and nothing is squatting', w.core.simInputs().formIn === 1 && !w.core.squatting && w.core.depth() === 0);
}
done();
