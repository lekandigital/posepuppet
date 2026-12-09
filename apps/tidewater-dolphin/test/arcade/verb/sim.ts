// The swim simulation's opt-in verb path (src/dolphin/sim.ts: setVerb, launch, hop, the air, the
// entry) and the proof that with it off the simulation is the one it was. 01 The Verb's area.
//   npx tsx test/arcade/verb/sim.ts
import { ok, done } from '../_t';
import { SwimSim, SIM, VERB_SIM, NEUTRAL_INTENT, type SwimIntent } from '../../../src/dolphin/sim';
import { VERB } from '../../../src/arcade/verb/tuning';

const world = { containmentBand: 12, shoreDistance: (x: number, z: number) => 80 - Math.hypot(x, z), inWater: (x: number, z: number) => Math.hypot(x, z) < 80, depthAt: (x: number, z: number) => 9 - 6 * Math.max(0, Math.min(1, (Math.hypot(x, z) - 50) / 30)) };
const mk = (verb = true): SwimSim => { const s = new SwimSim(world as never); if (verb) s.setVerb(true); return s; };
const run = (s: SwimSim, seconds: number, intent: Partial<SwimIntent> = {}, each?: () => void): void => { const it = { ...NEUTRAL_INTENT, ...intent }; for (let i = 0; i < Math.round(seconds / SIM.DT); i++) { s.step(it); each?.(); } };

// ---- off is off: the replay digest of game-keel-v1 (computed from the tag's sim.ts on 2026-12-06)
const KEEL = '8.900883,-2.500000,0.000000,1.570796,0.000000,4.998677,0,0|8.943049,-2.500000,0.000000,1.570796,0.000000,5.059894,2,0|17.665185,-2.500000,-4.310087,3.274875,0.000000,4.524177,2,0|14.008232,-6.749983,-16.506086,3.574188,0.000000,4.999727,2,0|9.453591,2.342960,-26.380469,3.574258,-1.059419,8.987500,2,1|4.370923,-2.537373,-37.393498,-2.709205,0.096689,4.990661,2,1|-13.933220,-2.925313,-75.128428,-2.208938,0.000001,8.987500,2,1|-15.242568,-2.509574,-72.882111,-1.042808,0.000000,0.051719,2,1|-14.832871,-2.509574,-70.483669,-0.623893,0.000000,0.034085,2,1|-17.693250,-1.326809,-65.785206,-0.570053,1.480000,4.999035,2,1|-43.175853,-2.344960,-63.277979,-1.087803,0.000000,4.999733,2,1';
const digest = (sim: SwimSim): string => {
  const parts: string[] = [];
  const script: { steps: number; intent: Partial<SwimIntent> }[] = [
    { steps: 240, intent: { swim: 1 } }, { steps: 1, intent: { kicks: 2, kickAmp: 0.9, kickRate: 1.4 } }, { steps: 240, intent: { swim: 0.6, roll: 0.7 } },
    { steps: 300, intent: { depthTrim: 1, swim: 1 } }, { steps: 240, intent: { burst: true, pitch: -1 } }, { steps: 360, intent: {} },
    { steps: 600, intent: { burst: true } }, { steps: 200, intent: { brake: true } }, { steps: 300, intent: { autopilot: true } },
    { steps: 300, intent: { depthTrim: -1, pitch: 0.5, swim: 1 } }, { steps: 900, intent: { swim: 1, roll: -0.4, kicks: 0 } },
  ];
  for (const seg of script) {
    const it = { ...NEUTRAL_INTENT, ...seg.intent };
    for (let i = 0; i < seg.steps; i++) sim.step(it);
    const s = sim.state;
    parts.push(`${s.x.toFixed(6)},${s.y.toFixed(6)},${s.z.toFixed(6)},${s.yaw.toFixed(6)},${s.pitch.toFixed(6)},${s.speed.toFixed(6)},${s.kickCount},${s.breachCount}`);
  }
  return parts.join('|');
};
ok('with the verb off the replay digest is exactly the one at game-keel-v1 (swim, kicks, a dive, a breach the old way, the shore, the brake, autopilot)', digest(mk(false)) === KEEL);
{
  const s = mk(true); s.setVerb(false);
  ok('switching the verb on and off again leaves the simulation as it was', digest(s) === KEEL && s.verb === null);
  ok('launch and hop do nothing while it is off', !mk(false).launch(8) && !mk(false).hop(1));
}

// ---- the launch: surface in time, apex by speed
const leap = (vy: number, depth = 4, form = 1, spin = 0): { rise: number; apex: number; air: number; clean: boolean; nose: number; spins: number; speedIn: number; speedOut: number; airborne: boolean } => {
  const s = mk();
  s.state.y = -depth - 0.4; s.state.speed = 3; s.state.pitch = 0.3;
  s.verb!.formIn = form; s.verb!.spinIn = spin;
  s.launch(vy);
  let rise = -1, t = 0;
  const seq = s.verb!.entry.seq;
  while (t < 12 && s.verb!.entry.seq === seq && (s.verb!.launch || s.state.phase === 'air' || rise < 0)) {
    s.step(NEUTRAL_INTENT); t += SIM.DT;
    if (rise < 0 && s.state.phase === 'air') rise = t;
    if (rise < 0 && !s.verb!.launch) break;
  }
  const e = s.verb!.entry;
  return { rise, apex: e.apexM, air: e.airS, clean: e.clean, nose: e.nose, spins: e.spins, speedIn: e.speed, speedOut: s.state.speed, airborne: rise >= 0 };
};
{
  const want = [0.8, 2.0, 3.5, 5.0];
  for (let tier = 0; tier < 4; tier++) {
    const l = leap(VERB.V_MAX * VERB.TIER_FACTOR[tier]);
    ok(`tier ${tier} at full coil and the player's own standing speed: about ${want[tier]} m of air`, Math.abs(l.apex - want[tier]) < 0.2, +l.apex.toFixed(2));
  }
  for (const depth of [3, 4, 5]) {
    const lo = leap(VERB.V_MAX * VERB.TIER_FACTOR[0], depth), hi = leap(VERB.V_MAX, depth);
    ok(`from ${depth} m the surface breaks 0.5 to 1.1 s after the burst, at any tier (the stand itself adds 0.1 to 0.3 s)`, lo.rise > 0.5 && lo.rise < 1.1 && hi.rise > 0.5 && hi.rise < 1.1, { tier0: +lo.rise.toFixed(2), tier3: +hi.rise.toFixed(2) });
  }
  ok('the top is capped at what a real dolphin does (about 6 m)', Math.abs(leap(14).apex - 6.0) < 0.15, +leap(14).apex.toFixed(2));
  ok('a burst too weak to leave the water just brings the dolphin up', !leap(1.0).airborne);
  const shallow = leap(VERB.V_MAX, 0.3);
  ok('a launch with no water above it is a small leap, not a full one', shallow.apex < 2.2, +shallow.apex.toFixed(2));
  const s = mk(); s.state.y = -4; s.launch(9);
  ok('one launch at a time', !s.launch(9));
  s.boostLaunch(1.5);
  ok('a boost (the reach, the swell) cannot pass the cap', s.verb!.launch!.vy <= VERB_SIM.EXIT_VY_MAX + 1e-9);
}

// ---- the air and the entry
{
  const clean = leap(VERB.V_MAX, 4, 1), flat = leap(VERB.V_MAX, 4, 0);
  ok('tall and still: the nose follows the arc and the entry is clean', clean.clean && clean.nose < 0.1, +clean.nose.toFixed(3));
  ok('form gone: the nose stays up and the entry is flat', !flat.clean && flat.nose > VERB_SIM.CLEAN_NOSE, +flat.nose.toFixed(3));
  ok('a clean entry keeps most of its speed, a flat one loses most', clean.speedOut > 0.85 * clean.speedIn && flat.speedOut < 0.4 * flat.speedIn, { clean: +clean.speedOut.toFixed(1), flat: +flat.speedOut.toFixed(1) });
  ok('the breath at the top: a high leap hangs a little longer than plain ballistics', clean.air > (2 * VERB.V_MAX) / SIM.BREACH_GRAVITY * 1.05, +clean.air.toFixed(2));
  const low = leap(VERB.V_MAX * VERB.TIER_FACTOR[0]);
  ok('a low hop does not hang', low.air < (2 * VERB.V_MAX * VERB.TIER_FACTOR[0]) / SIM.BREACH_GRAVITY * 1.02, +low.air.toFixed(2));
  // a spin: lean for a second at the top, then let go
  const s = mk(); s.state.y = -4.4; s.launch(VERB.V_MAX);
  let t = 0, airT = 0;
  const seq = s.verb!.entry.seq;
  while (t < 10 && s.verb!.entry.seq === seq) { s.verb!.spinIn = s.state.phase === 'air' && airT > 0.2 && airT < 1.1 ? 1 : 0; s.verb!.formIn = s.verb!.spinIn ? 0 : 1; s.step(NEUTRAL_INTENT); t += SIM.DT; if (s.state.phase === 'air') airT += SIM.DT; }
  ok('a lean in the air spins the dolphin; letting go finishes the turn and the entry is clean', s.verb!.entry.spins === 1 && s.verb!.entry.clean && s.verb!.entry.rollOff < 0.2, { spins: s.verb!.entry.spins, roll: +s.verb!.entry.rollOff.toFixed(2) });
  ok('after a spin the roll is back inside the swimmer\'s range', Math.abs(s.state.roll) <= SIM.ROLL_MAX + 1e-9);
  const m = mk(); m.state.y = -4.4; m.launch(VERB.V_MAX);
  t = 0; const sq = m.verb!.entry.seq;
  while (t < 10 && m.verb!.entry.seq === sq) { m.verb!.spinIn = m.state.phase === 'air' ? 1 : 0; m.verb!.formIn = 0; m.step(NEUTRAL_INTENT); t += SIM.DT; }
  ok('still leaning at the water: flat', !m.verb!.entry.clean);
  const soft = mk(); soft.verb!.soft = true; soft.state.y = -4.4; soft.launch(VERB.V_MAX);
  t = 0; const ss = soft.verb!.entry.seq;
  while (t < 10 && soft.verb!.entry.seq === ss) { soft.verb!.formIn = 0; soft.verb!.spinIn = 0; soft.step(NEUTRAL_INTENT); t += SIM.DT; }
  ok('full assist: an entry is clean unless the player is leaning hard', soft.verb!.entry.clean);
}

// ---- after a clean entry the dolphin carves a shallow arc, in every assist
{
  for (const assist of ['full', 'standard', 'expert'] as const) {
    const s = new SwimSim({ ...world, depthAt: () => 30 } as never); s.setVerb(true); s.assist = assist;
    s.state.y = -4.4; s.launch(VERB.V_MAX * VERB.TIER_FACTOR[2]);
    let t = 0, deepest = 0, entered = false;
    while (t < 9) { s.step(NEUTRAL_INTENT); t += SIM.DT; if (s.verb!.entry.seq === 1) { entered = true; deepest = Math.max(deepest, -s.state.y); } }
    ok(`${assist}: a clean entry from 3.5 m goes no deeper than about 4 m and is back near cruising depth${assist === 'expert' ? ' (expert does not float up: it stays where it levelled)' : ''}`, entered && deepest < 4.2 && deepest > 1.2 && (assist === 'expert' || s.state.y > -2.2), { deepest: +deepest.toFixed(2), endY: +s.state.y.toFixed(2) });
  }
}

// ---- the old way still works, and is judged the same
{
  const s = mk();
  run(s, 2.5, { depthTrim: 1, swim: 1 });
  let air = false;
  run(s, 4, { burst: true, pitch: -1 }, () => { if (s.state.phase === 'air') air = true; });
  run(s, 3, {});
  ok('a breach the old way (speed and a steep climb) still leaves the water, and its entry is reported', air && s.verb!.entry.seq === 1 && s.verb!.entry.apexM > 0.5, { apex: +s.verb!.entry.apexM.toFixed(2) });
}

// ---- porpoising
{
  const s = mk(); s.setVerbCruise(6.5);
  run(s, 4, { swim: 1 });
  const before = s.state.speed;
  ok('at the surface a hop leaves the water in a low arc (the phase stays swim: no breach splash, no airborne camera)', s.hop(0.7) && s.verb!.hopping && s.state.phase === 'swim' && s.verb!.air.hop);
  let arcTop = -9;
  run(s, 0.5, { swim: 1 }, () => { arcTop = Math.max(arcTop, s.state.y); });
  ok('the arc clears the water by a little', arcTop > 0.05 && arcTop < 0.6, +arcTop.toFixed(2));
  ok('one skip at a time, and no launch from inside one', !s.hop(0.7) && !s.launch(8));
  run(s, 0.4, { swim: 1 });
  ok('it lands within a second, clean, with more speed than it had', !s.verb!.hopping && s.verb!.entry.hop && s.verb!.entry.clean && s.state.speed > before + 0.1 && s.state.breachCount === 0, { before: +before.toFixed(2), after: +s.state.speed.toFixed(2) });
  for (let i = 0; i < 6; i++) { s.hop(0.7); run(s, 1.0, { swim: 1 }); }
  ok('a run of hops travels faster than swimming at the same tier, within its cap', s.state.speed > 6.5 + 1.0 && s.state.speed <= 6.5 + VERB_SIM.HOP_OVER + 1e-6, +s.state.speed.toFixed(2));
  const top = mk(); top.setVerbCruise(9);
  run(top, 5, { swim: 1 });
  let fastest = 0;
  for (let i = 0; i < 10; i++) { top.hop(0.7); run(top, 1.0, { swim: 1 }, () => { fastest = Math.max(fastest, top.state.speed, Math.hypot(top.state.vx, top.state.vz)); }); }
  ok('at the top tier skipping tops out at about the fastest a real dolphin goes', fastest > 9.5 && fastest <= VERB_SIM.HOP_MAX_SPEED + 1e-6, +fastest.toFixed(2));
  run(s, 4, { swim: 1 });
  ok('stop hopping and the speed comes back to cruise', Math.abs(s.state.speed - 6.5) < 0.3, +s.state.speed.toFixed(2));
  const deep = mk(); deep.state.y = -4;
  ok('no hop from depth', !deep.hop(0.7));
}

// ---- the dive has a floor of its own
{
  const deep = new SwimSim({ ...world, depthAt: () => 30 } as never); deep.setVerb(true); deep.assist = 'standard';
  run(deep, 8, { depthTrim: 1 });
  ok('a held squat parks the dolphin about six metres down, however deep the water', deep.state.y < -5.6 && deep.state.y > -6.6, +deep.state.y.toFixed(2));
  const old = new SwimSim({ ...world, depthAt: () => 30 } as never); old.assist = 'standard';
  run(old, 8, { depthTrim: 1 });
  ok('(with the verb off the squat sinks as it always did, to the sea bed)', old.state.y < -20, +old.state.y.toFixed(1));
  const t0 = deep.state.y;
  deep.launch(VERB.V_MAX);
  let t = 0;
  while (t < 3 && deep.state.phase !== 'air') { deep.step(NEUTRAL_INTENT); t += SIM.DT; }
  ok('…so a leap from a long hold still breaks the surface in under a second', t < 1.0 && t0 < -5.5, +t.toFixed(2));
}

// ---- the surge's cruise, and never stranded deep
{
  for (const [tier, v] of VERB.CRUISE.entries()) {
    const s = mk(); s.setVerbCruise(v);
    run(s, 8, { swim: 1 });
    ok(`tier ${tier}: full effort cruises at about ${v} m/s`, Math.abs(s.state.speed - v) < 0.25, +s.state.speed.toFixed(2));
  }
  const s = mk(); s.assist = 'standard'; s.state.y = -6;
  run(s, 6, {});
  ok('a dolphin left deep by a standing player floats back to cruising depth', s.state.y > -1.8 && s.state.y < -0.9, +s.state.y.toFixed(2));
  const held = mk(); held.state.y = -3;
  run(held, 3, { depthTrim: 0.5 });
  ok('…but not while the player is squatting', held.state.y < -3.5, +held.state.y.toFixed(2));
}

// ---- deterministic
{
  const go = (): string => { const s = mk(); s.setVerbCruise(8); run(s, 2, { swim: 1, depthTrim: 1 }); s.launch(8); run(s, 5, {}); s.hop(0.7); run(s, 2, { swim: 1 }); return digest(s) + `|${s.verb!.entry.apexM.toFixed(6)}`; };
  ok('the verb path replays byte for byte', go() === go());
}
done();
