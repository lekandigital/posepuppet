// Calibration (src/arcade/verb/calibration.ts): the sea trial, the floors, following the player.
// 01 The Verb's area.
//   npx tsx test/arcade/verb/calibration.ts
import { ok, done } from '../_t';
import { FramingWatch, Adapter, SeaTrial, defaultCalibration, legsConfigFor, sanitizeCalibration, thresholdsFor, type TrialSample } from '../../../src/arcade/verb/calibration';
import { TRIAL, VERB } from '../../../src/arcade/verb/tuning';

const DT = 1 / 30;
const still: TrialSample = { leanX: 0, armsRaised: 0, depth: 0, rate: 0, kickCount: 0, kickAmp: 0, kickRate: 0, burst: 0 };

/** a body that does what each step asks, with its own sizes */
function runTrial(body: { lean: number; kickAmp: number; cadence: number; squat: number; stand: number; reach: number; kickTuck?: number; obeys?: (step: string) => boolean }, framing: 'full' | 'waist' = 'full'): { trial: SeaTrial; steps: string[]; seconds: number } {
  const trial = new SeaTrial(framing, defaultCalibration(framing));
  const steps: string[] = [trial.step];
  let kicks = 0, nextKick = 0, depth = 0, arms = 0, t = 0;
  const obeys = body.obeys ?? (() => true);
  while (!trial.done && t < 120) {
    const st = trial.step, does = obeys(st);
    const s: TrialSample = { ...still, kickCount: kicks };
    if (st === 'lean-a' && does) s.leanX = body.lean;
    if (st === 'lean-b' && does) s.leanX = -body.lean;
    if (st === 'swim' && does && trial.t >= nextKick) { kicks++; nextKick = trial.t + 1 / body.cadence; }
    s.kickCount = kicks; s.kickAmp = body.kickAmp; s.kickRate = body.cadence;
    // the legs block is raw during squat-1 / up-1, and a fraction of the provisional calibration after
    const cal = trial.current();
    const want = (st === 'squat-1' || st === 'squat-2') && does ? body.squat : 0;
    const prev = depth;
    depth += Math.max(-body.stand * DT, Math.min(body.stand * DT, want - depth));
    const rateRaw = (depth - prev) / DT;
    // a kick that moves the squat measure (a body wave is a small fold; knee dips are small squats)
    const wob = st === 'swim' && does && body.kickTuck ? body.kickTuck * (0.5 - 0.5 * Math.cos(2 * Math.PI * body.cadence * trial.t)) : 0;
    s.depth = trial.raw ? depth : Math.min(1, (depth + wob) / cal.squat.depth);
    s.rate = trial.raw ? rateRaw / TRIAL.RAW_RATE_UNIT : rateRaw / cal.squat.standSpeed;
    const wantArms = st === 'arms' && does && trial.t < 1.5 ? body.reach : 0;
    arms += Math.max(-2.5 * DT, Math.min(2.5 * DT, wantArms - arms));
    s.armsRaised = arms;
    trial.onSample(s, DT);
    for (const x of trial.drain()) steps.push(x);
    t += DT;
  }
  return { trial, steps, seconds: t };
}

{
  const { trial, steps, seconds } = runTrial({ lean: 0.9, kickAmp: 0.7, cadence: 1.4, squat: 0.62, stand: 2.6, reach: 0.95 });
  const c = trial.current();
  ok('the trial goes through its steps in order and ends', steps.join() === 'lean-a,lean-b,swim,squat-1,up-1,squat-2,up-2,arms,done', steps);
  ok('it takes under a minute', seconds < 60 && seconds > 20, +seconds.toFixed(1));
  ok('the lean range is the player\'s own', Math.abs(c.lean.left - 0.9) < 0.02 && Math.abs(c.lean.right - 0.9) < 0.02, c.lean);
  ok('the kick depth and cadence are the player\'s own', Math.abs(c.kick.depth - 0.7) < 0.02 && Math.abs(c.kick.cadence - 1.4) < 0.05, c.kick);
  ok('the squat depth is the player\'s own (a comfortable share of the deepest reached)', Math.abs(c.squat.depth - 0.62 * TRIAL.SQUAT_SHARE) < 0.02, c.squat);
  ok('the standing speed is the player\'s own', Math.abs(c.squat.standSpeed - 2.6) < 0.15, c.squat);
  ok('the reach is the player\'s own', Math.abs(c.arms.reach - 0.95) < 0.05, c.arms);
  ok('and it is marked as measured', c.source === 'trial' && c.trials === 1);
}
{
  const t = new SeaTrial('full', defaultCalibration('full'));
  ok('only the first squat is measured raw; the second is played (and may launch)', (() => {
    const seen: string[] = [];
    const r = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.2, squat: 0.57, stand: 2.4, reach: 0.9 });
    void r; void t;
    const tr = new SeaTrial('full', defaultCalibration('full'));
    for (const st of ['lean-a', 'lean-b', 'swim', 'squat-1', 'up-1', 'squat-2', 'up-2', 'arms'] as const) { (tr as unknown as { step: string }).step = st; seen.push(`${st}:${tr.raw ? 'raw' : 'cal'}:${tr.burstAllowed ? 'launch' : 'hold'}`); }
    return seen.join() === 'lean-a:cal:hold,lean-b:cal:hold,swim:cal:hold,squat-1:raw:hold,up-1:raw:hold,squat-2:cal:hold,up-2:cal:launch,arms:cal:launch';
  })());
}
{
  // a small, slow, careful body: it gets its own scale, down to the floors and no further
  const { trial } = runTrial({ lean: 0.5, kickAmp: 0.45, cadence: 0.9, squat: 0.34, stand: 1.3, reach: 0.6 });
  const c = trial.current();
  ok('a shallow, slow squatter is calibrated to their own squat', Math.abs(c.squat.depth - 0.34 * TRIAL.SQUAT_SHARE) < 0.02 && Math.abs(c.squat.standSpeed - 1.3) < 0.15, c.squat);
  const tiny = runTrial({ lean: 0.2, kickAmp: 0.2, cadence: 0.5, squat: 0.1, stand: 0.3, reach: 0.2 }).trial.current();
  const d = defaultCalibration('full');
  ok('a body that barely moves keeps the starting values: a calibration cannot be made tiny', tiny.squat.depth === d.squat.depth && tiny.lean.left === d.lean.left && tiny.arms.reach === d.arms.reach && tiny.kick.depth >= TRIAL.FLOOR.kickDepth && tiny.kick.cadence >= TRIAL.FLOOR.cadenceMin, tiny);
}
{
  // a player who does nothing at all: every step times out and the trial still ends
  const { trial, seconds } = runTrial({ lean: 0, kickAmp: 0, cadence: 1, squat: 0, stand: 1, reach: 0, obeys: () => false });
  ok('doing nothing still ends the trial, with the starting values', trial.done && seconds < 75 && trial.current().squat.depth === defaultCalibration('full').squat.depth, +seconds.toFixed(1));
  const half = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.2, squat: 0.57, stand: 2.4, reach: 0.9, obeys: (s) => s !== 'squat-1' && s !== 'up-1' });
  ok('skipping the first squat still ends the trial', half.trial.done);
}
{
  const w = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.2, squat: 0.5, stand: 0.7, reach: 0.9 }, 'waist').trial.current();
  ok('waist-up: the fold and the speed of sitting tall are measured the same way', Math.abs(w.squat.depth - 0.5 * TRIAL.SQUAT_SHARE) < 0.02 && Math.abs(w.squat.standSpeed - 0.7) < 0.08 && w.framing === 'waist', w.squat);
  const cfg = legsConfigFor(w, 'standard') as Record<string, unknown>;
  ok('and the legs detector is told to read the fold and to accept the reach', cfg.source === 'fold' && cfg.release === 'either' && cfg.on === true && cfg.squatDepth === w.squat.depth);
  const raw = legsConfigFor(w, 'standard', { raw: true }) as Record<string, unknown>;
  ok('raw mode hands the detector a unit depth and a known rate unit', raw.squatDepth === 1 && raw.standSpeed === TRIAL.RAW_RATE_UNIT);
  const full = legsConfigFor(defaultCalibration('full'), 'full') as { kick: { bandWithin: number } };
  ok('full assist widens the kick\'s windows', full.kick.bandWithin > 0.25);
}
{
  ok('a stored calibration that is missing or absurd falls back safely', sanitizeCalibration(null, 'full').source === 'default' && sanitizeCalibration({ squat: { depth: 0.01, standSpeed: 99 }, kick: { depth: 'x' } }, 'full').squat.depth === TRIAL.FLOOR.full.squat);
  const stored = sanitizeCalibration(JSON.parse(JSON.stringify(runTrial({ lean: 0.9, kickAmp: 0.7, cadence: 1.4, squat: 0.62, stand: 2.6, reach: 0.95 }).trial.current())), 'full');
  ok('a measured calibration survives being stored and read back', stored.source === 'trial' && Math.abs(stored.squat.standSpeed - 2.6) < 0.15);
}

// ---- thresholds that clear the player's own kick
{
  const quiet = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.2, squat: 0.57, stand: 2.4, reach: 0.9 }).trial.current();
  const tq = thresholdsFor(quiet);
  ok('a kick that does not move the squat measure leaves the tuned thresholds alone', quiet.kick.tuck < 0.01 && tq.cue === VERB.CUE_DEPTH && tq.dive === VERB.DIVE_DEPTH && tq.hopMin === 0.3, { tuck: quiet.kick.tuck, tq });
  const wavy = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.2, squat: 0.5, stand: 0.7, reach: 0.9, kickTuck: 0.07 }, 'waist').trial.current();
  const tw = thresholdsFor(wavy);
  ok('a body-wave kick that folds the trunk a little is measured in the trial', Math.abs(wavy.kick.tuck - 0.07) < 0.012, wavy.kick.tuck);
  ok('…and the squat is then announced only well past it (no dive cue on every kick)', tw.cue > 1.5 * (wavy.kick.tuck / wavy.squat.depth) && tw.cueEarly > wavy.kick.tuck / wavy.squat.depth && tw.cue > VERB.CUE_DEPTH && tw.dive >= tw.cue, tw);
  const dips = runTrial({ lean: 0.8, kickAmp: 0.8, cadence: 1.5, squat: 0.57, stand: 2.4, reach: 0.9, kickTuck: 0.13 }).trial.current();
  const td = thresholdsFor(dips);
  ok('a knee-dip kicker dives and hops only with a dip clearly deeper than the kick', td.dive > VERB.DIVE_DEPTH && td.hopMin > 0.3 && td.hopMin <= 0.45 && td.dive <= 0.6, td);
  const cfg = legsConfigFor(dips, 'standard') as { hop: { minDepth: number } };
  ok('the legs detector is given the same hop depth', cfg.hop.minDepth === td.hopMin);
}

{
  // a timid leaner: a real but small lean is taken (at the floor), not thrown away
  const timid = runTrial({ lean: 0.4, kickAmp: 0.8, cadence: 1.2, squat: 0.57, stand: 2.4, reach: 0.9 }).trial.current();
  ok('a small lean (0.4) is the player\'s own range, taken at the floor: steering is not left at the generic 0.8', timid.lean.left === TRIAL.FLOOR.lean && timid.lean.right === TRIAL.FLOOR.lean, timid.lean);
  const t = new SeaTrial('full', defaultCalibration('full'));
  const floors: string[] = [];
  for (const st of ['lean-a', 'lean-b', 'swim', 'squat-1', 'up-1', 'squat-2', 'up-2', 'arms'] as const) { (t as unknown as { step: string }).step = st; floors.push(`${t.kickFloor > 0 ? 'floor' : '-'}/${t.holdsSurge ? 'hold' : '-'}`); }
  ok('kicks have a floor until the swim has measured them; the surge is held through the two squats and stands', floors.join() === 'floor/-,floor/-,floor/-,-/hold,-/hold,-/hold,-/hold,-/-', floors);
}

// ---- which framing
{
  const w = new FramingWatch(null);
  let got: string | null = null;
  for (let i = 0; i < 23; i++) got = w.see('full', false);
  ok('the framing is not decided on the first frames', got === null && !w.settled);
  ok('after about a second of signals it is: the whole body in view is full', w.see('full', false) === 'full' && w.settled);
  for (let i = 0; i < 60; i++) got = w.see('waist', true);
  ok('legs dropping out of view during a squat do not change it', got === null && w.framing === 'full');
  for (let i = 0; i < 89; i++) got = w.see('waist', false);
  ok('…nor does a moment out of view', got === null && w.framing === 'full');
  ok('three seconds of it does: the player has stepped in close', w.see('waist', false) === 'waist' && w.framing === 'waist');
  const sit = new FramingWatch(null);
  for (let i = 0; i < 24; i++) sit.see('full', false);
  for (let i = 0; i < 29; i++) got = sit.see('seated', true);
  ok('sitting down mid-play is believed after a second, even though it reads as a squat (it would otherwise hold the dolphin under)', got === null && sit.see('seated', true) === 'seated');
  for (let i = 0; i < 30; i++) got = sit.see('full', false);
  ok('…and standing up again is believed as quickly', got === 'full' && sit.framing === 'full');
  const forced = new FramingWatch('seated');
  ok('a forced framing is the framing, whatever is seen', forced.restart() === 'seated' && forced.see('full', false) === null && forced.framing === 'seated');
  const again = new FramingWatch(null);
  for (let i = 0; i < 24; i++) again.see('waist', false);
  again.restart();
  ok('a new standing start looks afresh', !again.settled && again.restart() === null);
  const mixed = new FramingWatch(null);
  for (let i = 0; i < 24; i++) got = mixed.see(i % 3 === 0 ? 'full' : 'waist', false);
  ok('a mixed first second goes with the majority', got === 'waist');
}

// ---- following the player
{
  const cal = defaultCalibration('full');
  const a = new Adapter(cal);
  const d0 = cal.squat.depth;
  for (let i = 0; i < 400; i++) a.squat(1);
  ok('a player who always squats past their calibration: it grows, but only so far in one outing', cal.squat.depth > d0 * 1.05 && cal.squat.depth <= d0 * (1 + TRIAL.ADAPT.maxMove) + 1e-9 && a.changed, +(cal.squat.depth / d0).toFixed(3));
  const cal2 = defaultCalibration('full');
  const b = new Adapter(cal2);
  for (let i = 0; i < 400; i++) b.squat(0.7);
  ok('a player who never reaches it: it comes down, within the same limit', cal2.squat.depth < d0 * 0.95 && cal2.squat.depth >= d0 * (1 - TRIAL.ADAPT.maxMove) - 1e-9, +(cal2.squat.depth / d0).toFixed(3));
  const cal3 = defaultCalibration('full');
  const c = new Adapter(cal3);
  let seed = 7;
  const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 3000; i++) c.squat(rnd() < 0.2 ? 1 : 0.8);
  ok('when one squat in five reaches it, it stays where it is (the 80th percentile)', Math.abs(cal3.squat.depth / d0 - 1) < 0.06, +(cal3.squat.depth / d0).toFixed(3));
  const cal4 = defaultCalibration('full');
  const e = new Adapter(cal4);
  for (let i = 0; i < 200; i++) e.kick(0.5, 1.5, 0.8);
  ok('kick depth and cadence follow too, slowly', cal4.kick.depth < 0.85 && cal4.kick.cadence > 1.2 && cal4.kick.cadence < 1.36, cal4.kick);
  const cal5 = defaultCalibration('full');
  const f = new Adapter(cal5);
  for (let i = 0; i < 400; i++) f.stand(1.2);
  ok('a player who always stands faster: the standing speed grows', cal5.squat.standSpeed > 2.4 * 1.05);
}

// ---- the trial ended before its arms step (2026-12-25: with a craft on offer the module does not
// ask for both arms up, which is also the boarding gesture; it calls finish() there)
{
  const body = { lean: 0.9, kickAmp: 0.7, cadence: 1.4, squat: 0.62, stand: 2.6, reach: 0.95 };
  const whole = runTrial(body).trial.current();
  // the same body, the trial finished the moment it reaches `arms`
  const trial = new SeaTrial('full', defaultCalibration('full'));
  const d = defaultCalibration('full');
  let kicks = 0, depth = 0, lastKickT = -1, n = 0;
  while (!trial.done && n++ < 30 * 120) {
    const st = trial.step;
    if (st === 'arms') { trial.finish(); break; }
    const s: TrialSample = { ...still, kickCount: kicks };
    if (st === 'lean-a') s.leanX = body.lean; else if (st === 'lean-b') s.leanX = -body.lean;
    if (st === 'swim') { s.kickAmp = body.kickAmp; s.kickRate = body.cadence; if (trial.t - lastKickT >= 1 / body.cadence || lastKickT > trial.t) { kicks++; lastKickT = trial.t; s.kickCount = kicks; } }
    const want = st === 'squat-1' || st === 'squat-2' ? body.squat : 0, prev = depth;
    depth += Math.max(-body.stand * DT, Math.min(1.6 * DT, want - depth));
    s.depth = depth; s.rate = (depth - prev) / DT;
    trial.onSample(s, DT);
  }
  const c = trial.current();
  ok('a trial finished at its arms step is done, counts as a trial, and keeps everything it measured before it', trial.done && c.source === 'trial' && c.trials === 1 && Math.abs(c.squat.depth - whole.squat.depth) < 0.05 && Math.abs(c.lean.left - whole.lean.left) < 0.05 && c.lean.left > 0.8, { squat: c.squat.depth, whole: whole.squat.depth, lean: c.lean });
  ok('… and the reach it never asked for is the generic one', c.arms.reach === d.arms.reach && c.arms.raiseSpeed === d.arms.raiseSpeed, c.arms);
}
done();
