// The verb played offline, end to end, by each persona (see ./_loop.ts for what is and is not in
// the loop). These are the mechanical targets of CORE_GAMEPLAY_LOOP.md section 8, proven without a
// browser: the same policies the harness plays in the page (tools/playtest/policies/verb-*.mjs),
// on a clock that is a counter, so the numbers do not depend on what else the machine is doing.
// 01 The Verb's area.
//   npx tsx test/arcade/verb/loop.ts
import { ok, done } from '../_t';
import { loadPolicy, playOffline, type RunResult } from './_loop';

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v));
const list = (v: unknown): number[] => String(v ?? '').split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
const leapsOf = (r: RunResult): { m: number; tier: number; entry: string; chain: number; t: number; power: number; coil: number }[] => (r.mem.leaps as never[]) ?? [];
/** the calibration as the sea trial measured it (the one at the end of a run has since followed the player) */
const trialCal = (r: RunResult): { squat: { depth: number; standSpeed: number }; kick: { depth: number; cadence: number }; source: string; framing: string } => r.mem.cal as never;
const shotOk = (r: RunResult): boolean => r.shot.airFrames > 0 && r.shot.inFrame === r.shot.airFrames && r.shot.lensAbove === r.shot.airFrames && r.shot.level === r.shot.airFrames;

(async () => {
  // ---- one leap at each tier by the reference body (calibration skipped): the specification's table
  {
    const r = playOffline(await loadPolicy('verb-probe'));
    const apex = list(r.score['apex (m)']), cue = list(r.score['cue (ms)']), rise = list(r.score['stand to surface (ms)']);
    ok('probe: five leaps, at tiers 0, 1, 2, 3, 3', apex.length === 5, apex);
    const want = [0.8, 2.0, 3.5, 5.0, 5.0];
    ok('apex by tier at calibrated full form: about 0.8, 2, 3.5 and 5 m (a rising swell adds up to a tenth)', apex.every((a, i) => a >= want[i] - 0.15 && a <= want[i] * 1.12 + 0.05), apex);
    ok('squat to first cue: within 150 ms of the body beginning to move', cue.length === 5 && cue.every((c) => c <= 150), cue);
    ok('stand to surface from a 4 to 5 m dive: about a second (0.95 to 1.4 s)', rise.length === 5 && rise.every((x) => x >= 950 && x <= 1400), rise);
    ok('every airborne frame of every breach shot: the dolphin in the frame, the lens above the water, the horizon level', shotOk(r), r.shot);
    const again = playOffline(await loadPolicy('verb-probe'));
    ok('the whole run replays byte for byte', again.digest === r.digest);
    const kicks = r.events.filter((e) => e.type === 'kick').length, dives = r.events.filter((e) => e.type === 'dive:start').length;
    ok('every move was published: kicks, a squat cue and a burst per leap, an apex and an entry per leap', kicks > 40 && dives === 5 && r.events.filter((e) => e.type === 'burst').length === 5 && r.events.filter((e) => e.type === 'air:apex').length === 5 && r.events.filter((e) => e.type === 'entry').length === 5, { kicks, dives });
    const order = r.events.filter((e) => ['dive:start', 'coil:full', 'burst', 'air:start', 'air:apex', 'entry'].includes(e.type)).slice(0, 6).map((e) => e.type).join();
    ok('in the order a move goes', order === 'dive:start,coil:full,burst,air:start,air:apex,entry', order);
  }

  // ---- the reference player from a new profile: the sea trial, then leaps from swell
  {
    const r = playOffline(await loadPolicy('verb-regular'));
    ok('regular: passes its own verdict', /^PASS/.test(r.verdict), r.verdict);
    ok('the sea trial runs its eight steps and takes under a minute', String(r.score['sea trial steps']).split(' → ').length === 8 && num(r.score['sea trial took (s)']) < 60, r.score['sea trial took (s)']);
    const c = trialCal(r);
    ok('its calibration is the body\'s own: a squat near 0.54 stood up near 2.4 a second, 1.2 kicks a second', Math.abs(c.squat.depth - 0.54) < 0.04 && Math.abs(c.squat.standSpeed - 2.4) < 0.2 && Math.abs(c.kick.cadence - 1.2) < 0.06 && c.source === 'trial', c.squat);
    ok('afterwards the calibration follows the player: by the end of the outing it has moved, by less than the limit', r.cal.source === 'play' && r.cal.squat.depth > c.squat.depth && r.cal.squat.depth <= c.squat.depth * 1.12 + 1e-9, { trial: c.squat.depth, end: +r.cal.squat.depth.toFixed(3) });
    const after = leapsOf(r).slice(1);
    ok('after the trial: clean leaps of about 3.5 m from swell', after.length >= 4 && after.every((l) => l.tier === 2 && l.entry === 'clean' && l.m > 3.2 && l.m < 3.95), after.map((l) => l.m));
    ok('the breach shot held every airborne frame', shotOk(r), r.shot);
  }

  // ---- a new player's first minute
  {
    const r = playOffline(await loadPolicy('verb-first-breach'));
    const first = num(r.score['first breach after the standing start (s)']);
    ok('newcomer: the first breach comes within 90 s of the standing start, inside the sea trial', first > 0 && first <= 90, first);
    ok('…and it is a real leap (the swim earned a tier, and the squats did not drain it)', leapsOf(r)[0].m >= 1.0 && leapsOf(r)[0].tier >= 1, leapsOf(r)[0]);
    ok('a shallow, slow squatter is calibrated to their own squat, down to the floors and no further', r.cal.squat.depth >= 0.3 && r.cal.squat.depth < 0.4 && r.cal.kick.depth < 0.6 && r.cal.kick.cadence < 1.05, r.cal);
    ok('on their own scale their later leaps are ripple leaps', leapsOf(r).slice(1).every((l) => l.m > 1.4 && l.entry === 'clean'), leapsOf(r).map((l) => l.m));
  }

  // ---- the skill ceiling, and that it is a ceiling
  {
    const chaser = playOffline(await loadPolicy('verb-chaser'));
    ok('chaser: a chain of three (a run) is achievable', num(chaser.score['longest chain']) >= 3 && chaser.events.some((e) => e.type === 'verb:run'), chaser.score['longest chain']);
    ok('every link of the chain is a real leap', leapsOf(chaser).filter((l) => l.chain > 1).every((l) => l.m >= 1.2), leapsOf(chaser).map((l) => l.m));
    const novice = playOffline(await loadPolicy('verb-novice-chain'));
    ok('a novice trying the same thing makes leaps but no chain', leapsOf(novice).length >= 5 && num(novice.score['longest chain']) < 3, { leaps: leapsOf(novice).length, chain: novice.score['longest chain'] });
  }

  // ---- lazy movement earns little
  {
    const r = playOffline(await loadPolicy('verb-lazy'));
    ok('lazy (calibrated properly, then half of everything, full assist): never past ripple', num(r.score['after the trial: highest tier']) <= 1, r.score['after the trial: highest surge']);
    const after = leapsOf(r).filter((l) => l.t > num(r.mem.trialDoneT) + 0.5);
    ok('…and no leap of 1.5 m', after.every((l) => l.m < 1.5), after.map((l) => l.m));
    ok('its kicks are heard and mostly called weak', String(r.score['kicks: good / weak']).split('/').map(Number)[1] > 15, r.score['kicks: good / weak']);
  }

  // ---- waist-up (the camera sees no legs): fold and reach
  {
    const r = playOffline(await loadPolicy('verb-seated'));
    ok('waist-up: the framing is found from what the camera sees', r.framing === 'waist' && r.cal.framing === 'waist');
    ok('the sea trial calibrates the fold (a 30° fold is half of the measure) and how fast the player sits tall', trialCal(r).source === 'trial' && Math.abs(trialCal(r).squat.depth - 0.475) < 0.04 && trialCal(r).squat.standSpeed > 0.8 && trialCal(r).squat.standSpeed < 1.3, trialCal(r).squat);
    const top = leapsOf(r).filter((l) => l.tier === 3);
    ok('the top tier is reachable, and worth what it is worth standing (about 5 m, no more)', top.length >= 2 && top.every((l) => l.m > 4.4 && l.m < 5.6), top.map((l) => l.m));
    const rise = list(r.score['stand to surface (ms)']);
    ok('sit tall to surface: within 1.4 s', rise.length > 0 && rise.every((x) => x <= 1400), rise);
    ok('the breach shot held every airborne frame', shotOk(r), r.shot);
  }

  // ---- porpoising, and the flat entry
  {
    const skip = playOffline(await loadPolicy('verb-skip'));
    ok('porpoising: about one skip per dip', num(skip.score.skips) >= 12, skip.score.skips);
    ok('it travels faster than swimming at the same tier, and never faster than a dolphin does', num(skip.score['top speed skipping (m/s)']) > num(skip.score['top speed swimming before (m/s)']) + 1.5 && num(skip.score['top speed skipping (m/s)']) <= 10.5 + 1e-6, skip.score);
    const flat = playOffline(await loadPolicy('verb-flat'));
    ok('crouching again in the air: flat entries, no chain', leapsOf(flat).length === 2 && leapsOf(flat).every((l) => l.entry === 'flat') && num(flat.score['longest chain']) === 0);
    const tiers = flat.events.filter((e) => e.type === 'surge:tier' && e.data.direction === 'down' && e.data.tier === 0).length;
    ok('a flat entry takes the surge, and the leap still counts', tiers >= 2 && leapsOf(flat).every((l) => l.m > 3));
  }
  done();
})().catch((e) => { console.error(e); process.exit(1); });
