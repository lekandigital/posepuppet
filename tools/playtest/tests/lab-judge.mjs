// The reports are held to catching faults (09 Playtest Lab): records with a fault planted in them
// must raise the warning, and a clean record must raise none. No browser: lib/judge.mjs is pure.
//
//   node tools/playtest/tests/lab-judge.mjs
//
// The records are made the way the player makes them: a real synthetic body (the performer) plays
// a routine, its truth becomes the step log, and a small pretend game answers it on a pretend bus.
// Each fault below is one change to that pretend game.
import { createPerformer } from '../lib/performer.mjs';
import { judge, bodyMoves, renderLab, LIMITS } from '../lib/judge.mjs';
import tidewater from '../games/tidewater.mjs';

let failed = 0, passed = 0;
const ok = (name, cond, detail) => { if (cond) { passed++; console.log(`ok   ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); } else { failed++; console.log(`FAIL ${name}  ${JSON.stringify(detail)}`); } };
const DT = 1 / 30;

// ---- a routine: kick, squat, stand (four times), then both arms up at the float
const routine = (t) => {
  if (t < 3) return {};
  const c = (t - 3) % 12;
  if (t < 51) {
    if (c < 6) return { kick: { hz: 1.2, amp: 0.25 } };
    if (c < 7.6) return { pose: { crouch: 0.6 } };
    if (c < 9) return {};
    return { kick: { hz: 1.2, amp: 0.25 } };
  }
  if (t < 53) return {};
  if (t < 55) return { pose: { armsUp: 1 } };
  return {};
};
/** play the routine; a pretend game answers. `game` changes what it answers (the planted fault). */
function record({ seconds = 60, game = {} } = {}) {
  const perf = createPerformer({ seed: 1, stillness: 'real' });
  const log = [], events = [], samples = [], frames = [];
  let seq = 0, x = 0, depth = 1.5, phase = 'swim', kicks = 0, squatAt = null, standAt = null, prevCr = 0, armsAt = null, boarded = false, lastKickT = -9;
  const emit = (type, t, d = {}) => events.push({ type, seq: ++seq, g: t / 1000, t, d });
  emit('body:calibrated', 2200, { calibrations: 1 });
  for (let i = 0; i < seconds * 30; i++) {
    const tS = i * DT, t = Math.round(tS * 1000);
    const cmd = routine(tS);
    const { truth } = perf.step(DT, cmd);
    const b = { cr: +truth.pose.crouch.toFixed(2), up: +truth.pose.armsUp.toFixed(2), out: 0, kick: cmd.kick ? cmd.kick.hz : 0, ka: cmd.kick ? cmd.kick.amp : 0, dip: 0, row: 0, flap: 0, tr: +(truth.travel ?? 0).toFixed(4) };
    const entry = { t, tag: '', want: { lx: 0, ly: 0, kick: cmd.kick ? cmd.kick.hz : 0, row: 0, march: 0, fwd: 0, out: 0, cr: cmd.pose?.crouch ?? 0 }, body: { lx: 0, ly: 0 }, b, sig: { lx: 0, ly: 0, conf: 1, swim: [kicks, 1.2], stroke: null, gait: null, ev: [] } };
    // ---- the pretend game
    const cueMs = game.cueMs ?? 90, riseMs = game.riseMs ?? 950;
    if (b.kick > 0 && tS - lastKickT > 1 / 1.2) { lastKickT = tS; kicks++; if (tS > 4) emit('kick', t, { rate: 1.2 }); }
    if (b.kick > 0 && !game.stuck) x += 3 * DT;
    if (prevCr <= 0.02 && b.cr > 0.02) squatAt = t - 33;
    if (squatAt !== null && t - squatAt >= cueMs && !game.noCueAt?.includes(Math.round(squatAt / 1000))) { emit('dive:start', t, { depth }); squatAt = null; } else if (squatAt !== null && t - squatAt > 1500) squatAt = null;
    if (b.cr > 0.25 && !game.noDive && !game.stuck) depth = Math.min(8, depth + 2.2 * DT);
    if (prevCr >= 0.25 && b.cr < prevCr - 0.015 && standAt === null && phase === 'swim') standAt = t - 33;
    if (standAt !== null && phase === 'swim' && t - standAt >= cueMs && !game._burstSaid) { emit('burst', t, { power: 1, tier: 2 }); game._burstSaid = true; }
    if (standAt !== null && phase === 'swim' && t - standAt >= riseMs && !game.stuck && !game.noAir) { phase = 'air'; emit('air:start', t, { tier: 2, hop: false }); }
    if (standAt !== null && game.noAir && t - standAt >= 2500) { standAt = null; game._burstSaid = false; }
    if (standAt !== null && game.stuck && t - standAt >= 2500) { standAt = null; game._burstSaid = false; }
    if (phase === 'air' && standAt !== null && t - standAt >= riseMs + 900) { phase = 'swim'; depth = 1.5; standAt = null; game._burstSaid = false; emit('air:apex', t, { metres: 3.1 }); emit('entry', t, { kind: 'clean', chain: 1 }); }
    if (b.up > 0.05 && armsAt === null && !boarded) armsAt = t;
    if (armsAt !== null && t - armsAt >= 1300 && !boarded) { boarded = true; emit('craft:board', t, { craft: 'scull', kind: 'row', name: 'Scull' }); }
    // what is on screen: a cue while kicking or squatting (the planted "dead" fault takes it away for a stretch)
    if (i % 6 === 1) entry.u = game.silent && tS > game.silent[0] && tS < game.silent[1] ? '' : (b.kick > 0 || b.cr > 0.1 || tS > 50 ? 'c' : tS < 3 ? '' : 'c');
    prevCr = b.cr;
    log.push(entry);
    // two state samples a step, as the page gives them
    for (const dtm of [0, 17]) { samples.push({ t: t + dtm, s: { x, y: -depth, z: 0, yaw: 0, pitch: b.cr > 0.25 && !game.noDive ? 0.3 : 0, roll: 0, speed: 3, kicks, phase, tracking: 'live', depthHere: 12, arcade: { mode: boarded ? 'arcade' : 'dolphin', near: tS > 50 ? 'scull' : null, craft: boarded ? { id: 'scull', x, y: 0, z: 0 } : null } } }); frames.push(t + dtm); }
  }
  if (game.frames) for (let i = 0; i < frames.length; i++) frames[i] = game.frames(i, frames.length, frames[i]);
  return { log, events, samples, frames };
}
const J = (rec, extra = {}) => judge({ ...rec, adapter: tidewater, seconds: 60, done: true, usesDone: true, ...extra });
const has = (lab, id) => lab.warnings.some((w) => w.id.startsWith(id));

// ---------------------------------------------------------------- the body's moves are found
{
  const rec = record();
  const moves = bodyMoves(rec.log);
  const at = (k) => moves.filter((m) => m.move === k).map((m) => +(m.t / 1000).toFixed(2));
  // squats begin at 9, 21, 33, 45 (3 + 6 + 12 n); stands 1.6 s later; arms at 53; the kick begins at 3 and after each rest
  ok('the four squats are found where the body began them', at('squat').length === 4 && at('squat').every((t, i) => Math.abs(t - (9 + 12 * i)) < 0.1), at('squat'));
  ok('the four stands are found where the body began to rise', at('stand').length === 4 && at('stand').every((t, i) => Math.abs(t - (10.6 + 12 * i)) < 0.12), at('stand'));
  ok('both arms up is found once', at('arms up').length === 1 && Math.abs(at('arms up')[0] - 53) < 0.1, at('arms up'));
  ok('the rhythm starting is found (not every beat of it)', at('kick').length >= 4 && at('kick').length <= 6, at('kick'));
  const lab = J(rec);
  ok('a clean record raises no warning', lab.warnings.length === 0, lab.warnings.map((w) => w.text));
  const row = (m, a) => lab.responses.rows.find((x) => x.move === m && x.answer.startsWith(a));
  ok('squat to the cue is timed from the bus (about 90 ms plus the body\'s first frame)', row('squat', 'the cue') && Math.abs(row('squat', 'the cue').medianMs - 110) <= 45 && row('squat', 'the cue').by === 'dive:start', row('squat', 'the cue'));
  ok('stand to the surface is timed (about a second)', row('stand', 'the dolphin is in the air') && Math.abs(row('stand', 'the dolphin is in the air').medianMs - 960) <= 80, row('stand', 'the dolphin is in the air'));
  ok('arms up to boarding is timed', row('arms up', 'boarded') && row('arms up', 'boarded').answered === 1, row('arms up', 'boarded'));
  ok('what was earned is read from the bus: four leaps, the best 3.1 m', lab.earned.leaps === 4 && lab.earned.bestLeapM === 3.1, lab.earned);
  ok('effort bands are an estimate and say so, and add up to the run', lab.effort.estimate === true && /estimate/i.test(lab.effort.basis) && Math.abs(Object.values(lab.effort.seconds).reduce((x, y) => x + y, 0) - 60) < 2 && lab.effort.squats === 4, lab.effort.seconds);
  const md = renderLab(lab).join('\n');
  ok('the report never claims enjoyment, and says what it cannot say', !/\b(fun|enjoyable|satisfying|feels good|comfortable)\b/i.test(md.replace(/whether any of it is enjoyable, comfortable, or worth coming back to/, '')) && /cannot say/.test(md), {});
}

// ---------------------------------------------------------------- planted faults
{
  // 1. a move with no cue: two of the four squats get no dive:start
  const lab = J(record({ game: { noCueAt: [21, 45] } }));
  ok('PLANTED a move with no cue → flagged (two of four squats unanswered)', has(lab, 'unanswered:squat') && lab.responses.unanswered.find((u) => u.move === 'squat').atS.length === 2, lab.warnings.map((w) => w.text));
}
{
  // 1b. the cue is never published at all, in a build that publishes the rest of the verb (the planted fault of
  // tests/planted-faults.sh `cue`): every squat went unanswered. At the Keel tag (no verb at all) the same absence
  // is "not measurable", not a fault.
  const rec = record(); rec.events = rec.events.filter((e) => e.type !== 'dive:start');
  const lab = J(rec);
  ok('PLANTED the cue is never published, though the rest of the verb is → every squat flagged as unanswered', has(lab, 'unanswered:squat:the cue') && lab.responses.unanswered.find((u) => u.answer.startsWith('the cue (the dive')).atS.length === 4, lab.warnings.map((w) => w.text));
  const keel = record({ game: { noAir: true } }); keel.events = keel.events.filter((e) => !['dive:start', 'burst', 'air:start', 'air:apex', 'entry'].includes(e.type));
  const labK = J(keel);
  ok('a build with no verb at all: a stand that launches no leap is no fault either', !labK.warnings.some((w) => /stand/.test(w.text)), labK.warnings.map((w) => w.text));
  ok('a build with no verb at all: the cue is "not measurable here", and no warning is raised for it', !has(labK, 'unanswered:squat:the cue') && labK.responses.unmeasurable.some((u) => u.move === 'squat'), labK.responses.unmeasurable);
}
{
  // 2. a late cue: 400 ms
  const lab = J(record({ game: { cueMs: 400 } }));
  ok('PLANTED a cue 400 ms after the squat → flagged as over 150 ms', has(lab, 'slow:squat') && has(lab, 'slow:stand'), lab.warnings.map((w) => w.text));
  const sh = J(record({ game: { cueMs: 400 } }), { pressure: ['shared'] });
  ok('the same on a run that shared the graphics card: said, and not held to the limit', !has(sh, 'slow:') && sh.notJudged.length >= 2 && /repeat alone/.test(sh.notJudged[0]), sh.notJudged);
  // a busy page runs its steps late: a move is timed by when its step really ran
  const late = record(); for (const l of late.log) l.rt = l.t + 60; for (const e of late.events) e.t += 60; for (const x of late.samples) x.t += 60;
  const rowL = J(late).responses.rows.find((x) => x.move === 'squat' && x.answer.startsWith('the cue'));
  ok('steps that ran 60 ms late (with the game answering 60 ms later too) give the same response time, not 60 ms more', Math.abs(rowL.medianMs - J(record()).responses.rows.find((x) => x.move === 'squat' && x.answer.startsWith('the cue')).medianMs) <= 2, rowL.medianMs);
}
{
  // 3. the dolphin never dives when the player squats
  const lab = J(record({ game: { noDive: true } }));
  ok('PLANTED a squat the world does not answer (no dive) → flagged', lab.warnings.some((w) => /squat/.test(w.text) && /dives/.test(w.text)), lab.warnings.map((w) => w.text));
}
{
  // 4. a slow rise: 2.2 s from the stand to the surface
  const lab = J(record({ game: { riseMs: 2200 } }));
  ok('PLANTED stand to surface of 2.2 s → flagged as over 1.5 s', has(lab, 'slow:stand:the dolphin is in the air'), lab.warnings.map((w) => w.text));
}
{
  // 5. stuck: kicking, squatting and standing, and going nowhere (aground, say)
  const lab = J(record({ game: { stuck: true } }));
  ok('PLANTED a stuck state (kicking, not moving) → flagged', has(lab, 'stuck:working'), lab.warnings.map((w) => w.text));
}
{
  // 6. nothing on screen for fourteen seconds
  const lab = J(record({ game: { silent: [24, 38] } }));
  ok('PLANTED fourteen seconds with nothing to do or follow → flagged (the limit is ten)', has(lab, 'dead') && lab.dead.longestS >= 12, { longest: lab.dead.longestS, text: lab.warnings.map((w) => w.text) });
}
{
  // 7. the run ran out before the player was done
  const lab = J(record(), { done: false });
  ok('PLANTED a run that reached its time limit → flagged', has(lab, 'stuck:the run reached'), lab.warnings.map((w) => w.text));
}
{
  // 8. frame time creeping up by a third over the run
  const rec = record({ seconds: 150, game: { frames: (i, n, t) => t * (1 + 0.35 * (i / n)) } });
  const lab = J(rec, { seconds: 150 });
  ok('PLANTED frame time creeping up over a run of two and a half minutes → flagged', has(lab, 'creep'), lab.frames);
  ok('the same creep on a run that shared the graphics card is reported, not flagged (another game slowed it, not this one)', !has(J(rec, { seconds: 150, pressure: ['shared'] }), 'creep') && J(rec, { seconds: 150, pressure: ['shared'] }).frames.creepPct > 15, {});
  const mem = (grow) => Array.from({ length: 80 }, (_, i) => ({ t: i * 5000, mb: 450 + (i % 4) * 30 + grow * i }));
  ok('PLANTED memory growing through a long run → flagged; a sawtooth that does not grow is not', has(J(record({ seconds: 320 }), { seconds: 320, memory: mem(4) }), 'memory') && !has(J(record({ seconds: 320 }), { seconds: 320, memory: mem(0) }), 'memory'), {});
}
// the outing: 02's record, with faults planted in it
const outing = (over = {}) => ({ plan: { date: '2026-12-21', length: 'swim', mood: 'calm', timeline: [{ kind: 'easy', seconds: 90 }, { kind: 'event', event: 'pod-run', seconds: 60 }, { kind: 'easy', seconds: 60 }, { kind: 'event', event: 'breach-line', seconds: 70, peak: true }, { kind: 'easy', seconds: 75 }, { kind: 'event', event: 'narrows', seconds: 45 }, { kind: 'glide', seconds: 80 }] },
  actual: [{ kind: 'easy', at: 0, seconds: 92 }, { kind: 'event', event: 'pod-run', at: 92, seconds: 58, outcome: 'done', number: 310, mark: 2, restBefore: 92, restNeeded: 60 }, { kind: 'easy', at: 150, seconds: 62 },
    { kind: 'event', event: 'breach-line', at: 212, seconds: 71, outcome: 'done', number: 14.2, mark: 2, peak: true, restBefore: 62, restNeeded: 58 }, { kind: 'easy', at: 283, seconds: 76 },
    { kind: 'event', event: 'narrows', at: 359, seconds: 44, outcome: 'done', number: 41, mark: 1, restBefore: 76, restNeeded: 71 }, { kind: 'glide', at: 403, seconds: 80 }], finished: true, ...over });
const CARDS = [{ id: 'pod-run', effort: 'steady' }, { id: 'breach-line', effort: 'hard' }, { id: 'narrows', effort: 'steady' }, { id: 'deep-hold', effort: 'hard' }];
{
  const clean = J(record(), { final: { outings: [outing()], cards: CARDS } });
  ok('a clean outing raises no warning; its peak is found at 51 %', clean.warnings.length === 0 && clean.outings[0].peakAt > 0.45 && clean.outings[0].peakAt < 0.56, { peakAt: clean.outings[0].peakAt, w: clean.warnings.map((w) => w.text) });
  // 9. a rest shorter than its event
  const o = outing(); o.actual[5].restBefore = 31;
  const lab = J(record(), { final: { outings: [o], cards: CARDS } });
  ok('PLANTED a rest shorter than its event (31 s of rest after a 71 s event) → flagged', has(lab, 'rest:'), lab.warnings.map((w) => w.text));
  // 10. two hard events in a row
  const o2 = outing(); o2.actual[5].event = 'deep-hold';
  ok('PLANTED two hard events in a row → flagged', has(J(record(), { final: { outings: [o2], cards: CARDS } }), 'hard:'), {});
  // 11. the peak after 80 %
  const o3 = outing(); o3.actual[3].peak = false; o3.actual[5].peak = true; o3.actual[5].at = 420; o3.actual[6].at = 464; o3.actual[6].seconds = 20;
  const lab3 = J(record(), { final: { outings: [o3], cards: CARDS } });
  ok('PLANTED a peak after 80 % of the outing → flagged', has(lab3, 'peak:'), { peakAt: lab3.outings[0].peakAt });
  // 12. an outing that played far short of its plan, and one that never finished
  const o4 = outing(); o4.actual = o4.actual.slice(0, 3);
  const lab4 = J(record(), { final: { outings: [o4], cards: CARDS } });
  ok('PLANTED an outing played to 44 % of its plan → flagged', has(lab4, 'length:'), { ratio: lab4.outings[0].ratio });
  ok('PLANTED an outing that did not finish → flagged', has(J(record(), { final: { outings: [outing({ finished: false })], cards: CARDS } }), 'unfinished:'), {});
}
{
  // without a director's record the outing is rebuilt from the bus alone
  const rec = record();
  const E = (type, t, d) => rec.events.push({ type, seq: 9000 + t, g: t / 1000, t, d });
  E('outing:start', 3000, { length: 'dip', date: '2026-12-21' }); E('outing:segment', 3000, { name: 'easy', index: 0 }); E('outing:segment', 20000, { name: 'event', index: 1 }); E('event:accept', 20000, { event: 'breach-line' }); E('outing:peak', 20000, { event: 'breach-line' });
  E('event:end', 40000, { event: 'breach-line', number: 9.3, unit: 'm', mark: 2 }); E('outing:segment', 40000, { name: 'glide', index: 2 }); E('outing:end', 58000, { activeSec: 40, playSec: 55 });
  rec.events.sort((a, b) => a.t - b.t);
  const lab = J(rec);
  ok('with no director\'s record the outing is rebuilt from the bus: one event, done, mark 2, finished', lab.outings.length === 1 && lab.outings[0].finished && lab.outings[0].events[0].outcome === 'done' && lab.outings[0].events[0].mark === 2 && lab.outings[0].segments.length === 3, lab.outings[0]);
  ok('the limits are the specification\'s: cue 150 ms, dive 0.6 s, surface 1.5 s, dead time 10 s, peak before 80 %', LIMITS.cueMs === 150 && LIMITS.diveMs === 600 && LIMITS.surfaceMs === 1500 && LIMITS.deadS === 10 && LIMITS.peakTo === 0.8, LIMITS);
}

// ---------------------------------------------------------------- the goal on screen (a proxy)
{
  const mk = (silentFrom) => { const rec = record(); rec.events.push({ type: 'event:accept', seq: 8001, g: 20, t: 20000, d: { event: 'pod-run' } }, { type: 'event:end', seq: 8002, g: 44, t: 44000, d: { event: 'pod-run', number: 200, unit: 'm', mark: 2 } }); rec.events.sort((a, b) => a.t - b.t); if (silentFrom !== null) for (const l of rec.log) if (l.u !== undefined && l.t >= silentFrom && l.t <= 44000) l.u = ''; return J(rec); };
  const shown = mk(null), hidden = mk(20000);
  ok('an event with a cue up throughout: on screen from the start, no warning', shown.shown.length === 1 && shown.shown[0].share >= 90 && shown.shown[0].firstShownS <= 1 && !has(shown, 'unshown'), shown.shown);
  ok('PLANTED an event with nothing on screen saying what to do → flagged, and called a proxy', has(hidden, 'unshown:pod-run') && /proxy/.test(hidden.warnings.find((w) => w.id.startsWith('unshown')).text), hidden.shown);
}

// ---------------------------------------------------------------- ghosts and ladders (lib/ghosts.mjs)
{
  const { ghostsFromRun, ladders, RIVAL_NAMES } = await import('../lib/ghosts.mjs');
  // a swimmer going down the z axis at a steady speed; the bus times one passage and one event, and abandons another
  const mk = (speed) => {
    const samples = []; for (let i = 0; i <= 40 * 60; i++) { const t = (i * 1000) / 60; samples.push({ t, s: { x: 10, y: -2, z: (speed * t) / 1000, yaw: 0, arcade: { mode: 'dolphin' } } }); }
    const leg = 100 / speed;
    const events = [{ type: 'passage:start', t: 2000, d: { id: 'wreck-temple', kind: 'swim' } }, { type: 'passage:end', t: 2000 + leg * 1000, d: { id: 'wreck-temple', kind: 'swim', seconds: +leg.toFixed(1) } },
      { type: 'passage:start', t: 30000, d: { id: 'temple-pier', kind: 'swim' } }, { type: 'passage:abandon', t: 33000, d: { id: 'temple-pier' } },
      { type: 'event:accept', t: 34000, d: { event: 'pod-run' } }, { type: 'event:end', t: 39000, d: { event: 'pod-run', number: 40 * speed, unit: 'm', mark: 2 } }];
    return ghostsFromRun({ events, samples, date: '2026-12-21', by: `skill:${speed}` });
  };
  const g = mk(5);
  const pass = g.find((x) => x.on === 'passage:wreck-temple');
  ok('a passage the run completed is cut out as a ghost in 02\'s format (five numbers a sample, four a second)', !!pass && pass.v === 1 && pass.hz === 4 && pass.kind === 'swim' && pass.seconds === 20 && pass.samples.length % 5 === 0 && Math.abs(pass.samples.length / 5 - 81) <= 1, pass && { seconds: pass.seconds, n: pass.samples.length / 5 });
  ok('the ghost begins at t = 0 where the passage began and ends where it ended', pass.samples[0] === 0 && Math.abs(pass.samples[3] - 10) < 0.11 && Math.abs(pass.samples.at(-5) - 20) < 0.01 && Math.abs(pass.samples.at(-2) - 110) < 0.11, { first: pass.samples.slice(0, 5), last: pass.samples.slice(-5) });
  ok('an abandoned passage leaves no ghost; an event leaves one with its own number (higher is better)', !g.some((x) => x.on === 'passage:temple-pier') && g.find((x) => x.on === 'event:pod-run').number === 200 && g.find((x) => x.on === 'event:pod-run').better === 'higher', g.map((x) => x.on));
  // seven runs at rising speed: five are kept, gentlest first, named, in 02's rival shape
  const L = ladders([3, 3.5, 4, 4.5, 5, 5.5, 6].flatMap((v) => mk(v)));
  const route = L.rivals.filter((r) => r.on === 'passage:wreck-temple');
  ok('a ladder is five rivals a route, gentlest first (slowest time first), named the same on every route', route.length === 5 && route.every((r, i) => r.skill === i + 1 && r.id === RIVAL_NAMES[i][0] && r.better === 'lower' && r.run.by === r.id) && route.every((r, i) => i === 0 || r.number < route[i - 1].number), route.map((r) => `${r.name} ${r.number}`));
  const ev = L.rivals.filter((r) => r.on === 'event:pod-run');
  ok('for an event the gentlest rival has the lowest number', ev.length === 5 && ev.every((r, i) => i === 0 || r.number > ev[i - 1].number) && ev[0].id === 'wren', ev.map((r) => `${r.name} ${r.number}`));
  ok('a rival carries only what 02\'s format has (id, name, on, kind, skill, number, unit, better, run)', Object.keys(route[0]).sort().join() === 'better,id,kind,name,number,on,run,skill,unit' && Object.keys(route[0].run).sort().join() === 'by,date,hz,kind,number,on,samples,seconds,unit,v', Object.keys(route[0].run));
  const short = ladders([4, 5].flatMap((v) => mk(v)));
  ok('a route with fewer than five runs is reported as short, not padded', short.routes.find((r) => r.key === 'swim:passage:wreck-temple').kept === 2, short.routes);
}

console.log(`\nlab-judge: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
