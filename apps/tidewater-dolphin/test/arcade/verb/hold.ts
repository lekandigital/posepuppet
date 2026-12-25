// "A menu holds the dolphin" (Lekan's decision of 2026-12-25), as far as it can be held without a
// page. 01's answer to First Light: the hold is the host NOT STEPPING the simulation (its own
// `update(dt, { paused: true })`), not a freeze inside the simulation. So nothing of sim.ts changes,
// and what there is to hold here is what "not stepped" means, and what the verb must do with the
// signals a body goes on sending meanwhile.
//   npx tsx test/arcade/verb/hold.ts
//
// What the page does with it (the dolphin's place and speed across a menu, the session's distance,
// the sea trial) is played in the browser: tools/playtest/policies/verb-frame.mjs, part `hold`.
import { ok, done } from '../_t';
import { SwimSim, SIM, NEUTRAL_INTENT, type SwimIntent } from '../../../src/dolphin/sim';
import { VerbCore, type VerbSignal, type VerbSimView } from '../../../src/arcade/verb/core';

const world = { containmentBand: 12, shoreDistance: () => 300, inWater: () => true, depthAt: () => 9 };
const mk = (verb: boolean): SwimSim => { const s = new SwimSim(world as never); if (verb) s.setVerb(true); return s; };
const snap = (s: SwimSim): string => JSON.stringify(s.state);
const steps = (s: SwimSim, n: number, intent: Partial<SwimIntent>, first: Partial<SwimIntent> = {}): void => {
  for (let i = 0; i < n; i++) s.step({ ...NEUTRAL_INTENT, ...intent, ...(i === 0 ? first : {}) });
};

// ---- the simulation across a hold: it is not stepped, so it is the same object in the same state
for (const verb of [false, true]) {
  const name = verb ? 'the verb\'s path' : 'the default simulation';
  const a = mk(verb), b = mk(verb);
  for (const s of [a, b]) { if (verb) s.setVerbCruise(8); steps(s, 14 * 54, { swim: 1 }); for (let k = 0; k < 14; k++) steps(s, 54, { swim: 1 }, { kicks: 1, kickAmp: 0.8, kickRate: 1.2 }); }
  // b is held here: for as many frames as the menu is open the host steps nothing (DolphinPlayer.update
  // with `paused`: no step is made). There is nothing to run for that, which is the point: a hold
  // made this way cannot change the simulation, because the simulation is not called.
  const speed = b.state.speed;
  steps(a, 600, { swim: 0.6, roll: 0.4 }); steps(b, 600, { swim: 0.6, roll: 0.4 });
  ok(`${name}: a run that was held (not stepped) at ${speed.toFixed(2)} m/s and the run that never was go on to the same state, to the last digit`, snap(a) === snap(b) && speed > 5);
  // what a coasting dolphin does in six seconds when it IS stepped (candidate A under a menu: 15 to 18 m)
  const c = mk(verb);
  if (verb) c.setVerbCruise(8);
  for (let k = 0; k < 14; k++) steps(c, 54, { swim: 1 }, { kicks: 1, kickAmp: 0.8, kickRate: 1.2 });
  const x0 = c.state.x, z0 = c.state.z;
  steps(c, Math.round(6 / SIM.DT), {});
  const went = Math.hypot(c.state.x - x0, c.state.z - z0);
  ok(`${name}: (for scale) stepped with no input for the same six seconds it travels on`, went > 6, { metres: +went.toFixed(1) });
}

// ---- the verb's signals across a hold: what the body did meanwhile is not credited afterwards
{
  const events: string[] = [];
  const launches: number[] = [];
  const view: VerbSimView = { phase: 'swim', depthM: 0.5, floorM: 9, speed: 5, launching: false, hopping: false, airSeq: 0, apexSeq: 0, airHop: false, apexM: 0, spins: 0, vy0: 0, entry: { seq: 0, clean: true, hop: false, apexM: 0, spins: 0, airS: 0, nose: 0, rollOff: 0 }, swellRate: 0 };
  const core = new VerbCore('standard', (type) => events.push(type), { launch: (vy) => { launches.push(vy); return true; }, hop: () => true, boostLaunch: () => {} });
  const sig = (o: Partial<VerbSignal>): VerbSignal => ({ leanX: 0, leanY: 0, armsRaised: 0, depth: 0, rate: 0, burst: 0, hops: 0, kickCount: 0, kickAmp: 0.85, kickRate: 1.2, kickQuality: 1, ...o });
  core.update(1 / 60, view);
  core.onSignal(sig({ kickCount: 10 }));
  core.onSignal(sig({ kickCount: 11 }));
  core.onSignal(sig({ kickCount: 12 }));
  ok('(two kicks are two kicks)', core.kicks === 2);
  const surge = core.surge.s;
  // held: the module drops every signal (the body kicked nine times, squatted, stood up fast, hopped twice) …
  const dropped = [sig({ kickCount: 15 }), sig({ kickCount: 21, depth: 0.9, rate: 0.6 }), sig({ kickCount: 21, depth: 0.1, rate: -2, burst: 1, hops: 2 })];
  void dropped;
  // … runs no core.update while it lasts, and starts the running counts again at the first signal after it
  core.resync();
  core.onSignal(sig({ kickCount: 21, hops: 2 }));
  ok('nine kicks made behind the menu are not counted when it closes', core.kicks === 2 && core.surge.s === surge, { kicks: core.kicks });
  ok('a squat and a fast stand made behind it launched nothing, and no hop skipped', launches.length === 0 && !events.includes('burst') && !events.includes('dive:start') && !events.includes('porpoise'), { events });
  core.onSignal(sig({ kickCount: 22, hops: 2 }));
  ok('the next kick is a kick again', core.kicks === 3 && core.surge.s > surge);
  // (for scale: what the verb's own frames do to the surge when they DO run without a kick, which is
  // why the module runs none of them while held: Lekan's "carries on with the speed it had")
  const s1 = core.surge.s;
  for (let i = 0; i < 60 * 8; i++) core.update(1 / 60, view);
  ok('(for scale) eight seconds of ordinary frames without a kick drain the surge: held, none of them runs', core.surge.s < s1, { before: +s1.toFixed(2), after: +core.surge.s.toFixed(2) });
}

done();
