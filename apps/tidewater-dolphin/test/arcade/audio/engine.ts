// The engine sound model: that the sound follows engine speed, throttle and load every frame, with
// no steps, from the starter to the ticking quiet; that every loop stays locked to the telemetry's
// speed; and that the three engines' lines sit where their mechanics put them.
import { ok, done } from '../_t';
import { toDb } from '../../../src/arcade/audio/acoustics';
import { DEFAULT_TRIMS, ENGINE_TUNE, engineStep, familyMix, inputFromTelemetry, lines, newEngineState, worstStretch, type EngineInput, type EngineOut } from '../../../src/arcade/audio/engine/model';
import { readManifest } from './_fakeaudio';

const man = readManifest();
const fig = man.figures!;
const revsOf = (craft: string, fam: string): number[] => Object.values(man.sounds).filter((s) => s.group === `engine:${craft}` && s.meta?.family === fam).map((s) => Number(s.meta!.rev)).sort((a, b) => a - b);

// ---- the figures are prompt 04's, as recorded when the loops were made
ok('the manifest records the figures the loops were made from, and where they were read', !!fig.m33 && !!fig.s6b && !!fig.mc72 && /04-seaplanes/.test(man.figuresFrom ?? ''), man.figuresFrom);
const L = { m33: lines(fig.m33, 1), s6b: lines(fig.s6b, 1), mc72: lines(fig.mc72, 1) };
ok('M.33 (Curtiss D-12, direct drive) at full speed: firing 220 Hz, blades 73.3 Hz: exhaust and propeller rise together', L.m33.firingHz === 220 && Math.abs(L.m33.bladeHz - 73.33) < 0.01, L.m33);
ok('S.6B (Rolls-Royce R, geared): firing 320 Hz over a propeller beat of 59 Hz: the note sits far above the beat', L.s6b.firingHz === 320 && L.s6b.bladeHz === 59, L.s6b);
ok('M.C.72 (Fiat AS.6): each of its two V-12s fires at 330 Hz; each two-bladed propeller beats at 65 Hz', L.mc72.firingHz === 330 && L.mc72.bladeHz === 65, L.mc72);
ok('the ratio of exhaust note to propeller beat tells the three apart: 3.0, 5.4, 5.1', Math.abs(L.m33.firingHz / L.m33.bladeHz - 3) < 0.01 && L.s6b.firingHz / L.s6b.bladeHz > 5.3 && L.mc72.firingHz / L.mc72.bladeHz > 5);

// ---- the loops: every family, at speeds a third apart, for each aircraft
for (const craft of ['m33', 's6b', 'mc72']) {
  const pull = revsOf(craft, 'pull'), coast = revsOf(craft, 'coast'), motor = revsOf(craft, 'motor'), prop = revsOf(craft, 'prop');
  ok(`${craft}: pull ${pull.length}, coast ${coast.length}, motor ${motor.length}, prop ${prop.length} loops`, pull.length === 9 && coast.length === 8 && motor.length === 4 && prop.length === 9);
  let worst = 1;
  for (let r = 0.11; r <= 1.13; r += 0.005) worst = Math.max(worst, worstStretch(pull, r), worstStretch(prop, r));
  ok(`${craft}: from the starter's speed to a dive past full speed no sounding loop is moved more than a third in pitch`, worst <= 1.36, { worst: +worst.toFixed(3) });
  const each = Object.values(man.sounds).filter((s) => s.group === `engine:${craft}` && s.meta?.family === 'pull');
  ok(`${craft}: each pull loop was made at the firing rate its speed gives (rpm / 10)`, each.every((s) => Math.abs(Number(s.meta!.firingHz) - Number(s.meta!.engineRpm) / 10) < 0.01 && Math.abs(Number(s.meta!.engineRpm) - fig[craft].engineRpm * Number(s.meta!.rev)) < 0.5));
}
ok('only the two supercharged engines have a supercharger layer', revsOf('m33', 'charge').length === 0 && revsOf('s6b', 'charge').length === 6 && revsOf('mc72', 'charge').length === 6);
ok('only the M.C.72 has the blades-crossing layer', revsOf('m33', 'cross').length === 0 && revsOf('s6b', 'cross').length === 0 && revsOf('mc72', 'cross').length === 7);

// ---- the crossfade: locked, equal in power
const revs = revsOf('s6b', 'pull');
for (const r of [0.13, 0.31, 0.55, 0.9, 1.0]) {
  const m = familyMix(revs, r);
  const power = m.gain.reduce((a, g) => a + g * g, 0);
  const crank = m.rate.map((x, i) => x * revs[i]);
  ok(`at ${r} of full speed: at most two loops sound, their power sums to one, and every loop turns at exactly the telemetry's speed`, m.gain.filter((g) => g > 0).length <= 2 && Math.abs(power - 1) < 1e-9 && crank.every((c) => Math.abs(c - r) < 1e-12));
}

// ---- a whole sortie through the model, frame by frame: nothing steps
const s = newEngineState();
const dt = 1 / 60;
let prev: EngineOut | null = null, worstStep = 0, worstWhat = '', worstAt = 0;
const seen: Record<string, EngineOut> = {};
const tele = (t: number): EngineInput => {
  // cold start at 2 s; the catch at 4.2; idle; taxi from 10; full power from 20; unstick 32; climb; cruise from 50; dive 70; throttle cut 80; glide; alight 100; shutdown 110
  const engine = t >= 4.2 && t < 110, starting = t >= 2 && t < 4.2;
  const lever = t < 10 ? 0 : t < 20 ? 0.3 : t < 50 ? 1 : t < 70 ? 0.7 : t < 80 ? 1 : 0;
  // power lags the lever by about a second, as prompt 04's does
  powNow += ((engine ? lever : 0) - powNow) * (1 - Math.exp(-dt / 0.6));
  const power = powNow;
  // the propeller's own speed lags as prompt 04's does (0.5 s up, 1.6 s down): a heavy airscrew cannot step
  const want = starting ? 0.11 : !engine ? 0 : 0.15 + 0.85 * power + (t >= 70 && t < 80 ? 0.1 : 0) + (t >= 80 && t < 100 ? 0.25 : 0);
  revNow += (want - revNow) * (1 - Math.exp(-dt / (want > revNow ? 0.5 : 1.6)));
  const load = !engine ? 0 : t < 32 ? power : t < 50 ? 0.9 * power : 0.5 * power;
  return { engine, starting, rev: revNow, power, load, cockpit: t > 40 && t < 60, rough: 0 };
};
let revNow = 0, powNow = 0;
for (let t = 0; t < 125; t += dt) {
  const o = engineStep(s, tele(t), dt, DEFAULT_TRIMS, true);
  if (prev) {
    for (const k of ['pull', 'coast', 'motor', 'prop', 'charge', 'rumble'] as const) {
      const d = Math.abs(o[k] - prev[k]);
      if (d > worstStep) { worstStep = d; worstWhat = k; worstAt = t; }
    }
  }
  prev = o;
  for (const [name, at] of [['cold', 1], ['cranking', 3], ['idle', 8], ['taxi', 18], ['takeoff', 30], ['cruiseCockpit', 55], ['cruiseEased', 68], ['dive', 78], ['glide', 95], ['stopped', 124]] as [string, number][]) if (Math.abs(t - at) < dt / 2) seen[name] = { ...o };
}
ok('through a whole sortie (start, catch, taxi, take-off, a change of view, a dive, a throttle cut, shutdown) no layer\'s gain moves by more than a tenth in a frame: the largest is the 0.3 s cross between the outside and cockpit mixes', worstStep < 0.1, { worstStep: +worstStep.toFixed(4), layer: worstWhat, atS: +worstAt.toFixed(2) });
ok('cold and moored: silence', seen.cold.pull + seen.cold.coast + seen.cold.motor + seen.cold.prop < 1e-6);
ok('the starter turning her: the motor layer, and no firing', seen.cranking.motor > 0.05 && seen.cranking.pull + seen.cranking.coast < 0.01, seen.cranking);
ok('ticking over: the closed-throttle layer alone', seen.idle.coast > 0.05 && seen.idle.pull < seen.idle.coast * 0.2 && seen.idle.motor < 0.01, { coast: +seen.idle.coast.toFixed(3), pull: +seen.idle.pull.toFixed(3) });
ok('the take-off run at full power and full load: the open-throttle layer at its top for the outside view (-3 dB), and far above tick-over', seen.takeoff.pull > 0.65 && toDb(seen.takeoff.pull) - toDb(seen.idle.coast) > 12, { pull: +seen.takeoff.pull.toFixed(3), overIdleDb: +(toDb(seen.takeoff.pull) - toDb(seen.idle.coast)).toFixed(1) });
ok('the exhaust\'s top opens with load and speed', seen.takeoff.exhaustHz > 2.5 * seen.idle.exhaustHz, { idle: Math.round(seen.idle.exhaustHz), takeoff: Math.round(seen.takeoff.exhaustHz) });
ok('the supercharger is heard at power and all but gone at tick-over', seen.takeoff.charge > 10 * Math.max(seen.idle.charge, 1e-6));
ok('throttle closed in a glide with the propeller driving the engine: closed-throttle layer and a loud propeller, no open-throttle bark', seen.glide.coast > 5 * seen.glide.pull && seen.glide.prop > seen.idle.prop * 5, { coast: +seen.glide.coast.toFixed(3), pull: +seen.glide.pull.toFixed(4), prop: +seen.glide.prop.toFixed(3) });
ok('the cockpit and the outside are two mixes of the same moment', seen.cruiseCockpit.width > 0.9 && seen.takeoff.width < 0.3 && seen.cruiseCockpit.rumble > 0 && seen.takeoff.rumble === 0);
ok('switched off: everything is silent again', seen.stopped.pull + seen.stopped.coast + seen.stopped.prop < 1e-3 && s.stoppedFor > 5 && s.hasRun);

// ---- even a step in the telemetry (a tow, a reset) reaches the layers over tenths of a second, not in a frame
const e0 = newEngineState();
for (let t = 0; t < 3; t += dt) engineStep(e0, { engine: true, starting: false, rev: 1, power: 1, load: 0.6, cockpit: false, rough: 0 }, dt);
const before = engineStep(e0, { engine: true, starting: false, rev: 1, power: 1, load: 0.6, cockpit: false, rough: 0 }, dt).prop;
const off: EngineInput = { engine: false, starting: false, rev: 0, power: 0, load: 0, cockpit: false, rough: 0 };
const just = engineStep(e0, off, dt).prop;
let later = just;
for (let t = 0; t < 0.4; t += dt) later = engineStep(e0, off, dt).prop;
ok('a telemetry step from full speed to stopped is a fade, not a cut: over a third of the propeller layer is still there a frame later, under a twentieth after 0.4 s (and the graph smooths each frame over 35 ms more)', just > 0.35 * before && later < 0.05 * before, { before: +before.toFixed(3), firstFrame: +just.toFixed(3), after04: +later.toFixed(4) });

// ---- liveable: a steady engine eases, a change brings it back
const e2 = newEngineState();
const steady: EngineInput = { engine: true, starting: false, rev: 1, power: 1, load: 0.5, cockpit: true, rough: 0, airborne: true };
let first = 0, after = 0, topFirst = 0, topAfter = 0;
for (let t = 0; t < 60; t += dt) { const o = engineStep(e2, steady, dt); if (Math.abs(t - 3) < dt / 2) { first = o.pull; topFirst = o.exhaustHz; } if (Math.abs(t - 45) < dt / 2) { after = o.pull; topAfter = o.exhaustHz; } }
ok(`steady power in the air: within 45 s the engine is ${ENGINE_TUNE.EASE_DB} dB down and its top has closed a little (the ear's easing)`, Math.abs(toDb(after) - toDb(first) + ENGINE_TUNE.EASE_DB) < 0.6 && topAfter < topFirst * 0.85, { dropDb: +(toDb(first) - toDb(after)).toFixed(2), topBefore: Math.round(topFirst), topAfter: Math.round(topAfter) });
{
  // on the water the engine is the event: a take-off run of half a minute at full power must not fade under the player
  // (in the first sortie played in the game the run took 30.5 s, and the old easing had the engine 4.5 dB down at lift-off)
  const e3 = newEngineState();
  const run: EngineInput = { ...steady, cockpit: false, load: 1, airborne: false };
  let a = 0, b = 0;
  for (let t = 0; t < 45; t += dt) { const o = engineStep(e3, run, dt); if (Math.abs(t - 3) < dt / 2) a = o.pull; if (Math.abs(t - 44) < dt / 2) b = o.pull; }
  ok('full power on the water for 45 s (a long take-off run): the engine does not ease at all', Math.abs(toDb(b) - toDb(a)) < 0.05 && e3.eased === 0, { db: +(toDb(b) - toDb(a)).toFixed(3) });
}
let back = 0;
for (let t = 0; t < 12; t += dt) { const o = engineStep(e2, { ...steady, power: t < 4 ? 0.4 : 1, load: t < 4 ? 0.2 : 0.5 }, dt); if (Math.abs(t - 7) < dt / 2) back = o.pull; }
ok('throttle back and open again: the thrill is back (within 1 dB of fresh)', Math.abs(toDb(back) - toDb(first)) < 1, { db: +(toDb(back) - toDb(first)).toFixed(2) });

// ---- an older telemetry (before 04's entry of 2026-12-09) still drives it, and says what it derived
const old = inputFromTelemetry({ engine: true, starting: false, power: 0.8, rpm: 1760, mode: 'air', view: 'cockpit' }, fig.m33);
ok('telemetry without rev or load: both are derived (from rpm and power), and reported as derived', old.derived.join() === 'rev,load' && Math.abs(old.input.rev - 0.8) < 1e-9 && old.input.load > 0.3 && old.input.cockpit);
const now = inputFromTelemetry({ engine: true, starting: false, power: 0.8, rev: 1.07, load: 0.42, rpm: 2354, engineRpm: 2354, view: 'chase' }, fig.m33);
ok('telemetry as 18-flight keeps it (rev may pass 1 in a dive): read as it is, nothing derived', now.derived.length === 0 && now.input.rev === 1.07 && now.input.load === 0.42 && !now.input.cockpit);
done();
