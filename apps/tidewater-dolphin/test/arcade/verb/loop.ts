// The verb played offline, end to end, by each persona (see ./_loop.ts for what is and is not in
// the loop). These are the mechanical targets of CORE_GAMEPLAY_LOOP.md section 8, proven without a
// browser: the same policies the harness plays in the page (tools/playtest/policies/verb-*.mjs),
// on a clock that is a counter, so the numbers do not depend on what else the machine is doing.
// 01 The Verb's area.
//   npx tsx test/arcade/verb/loop.ts
import { ok, done } from '../_t';
import { loadPolicy, playOffline, type Policy, type RunResult } from './_loop';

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
    const want = [0.8, 2.0, 3.5, 5.0];
    const tiers = (r.mem.leaps as { tier: number }[]).map((l) => l.tier);
    ok('the probe reaches the low tiers and the top one', tiers[0] === 0 && tiers[1] === 1 && tiers.includes(3), tiers);
    ok('apex by tier at calibrated full form: about 0.8, 2, 3.5 and 5 m (a rising swell adds up to a tenth)', apex.every((a, i) => a >= want[tiers[i]] - 0.15 && a <= want[tiers[i]] * 1.12 + 0.05), { apex, tiers });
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
  // ---- open water twice as deep (the bay is 11 to 13 m deep south of the pier): looked at 2026-12-08, the
  // trial's long squat took the dolphin to 11 m and the leap lost its camera
  {
    const r = playOffline(await loadPolicy('verb-chaser'), { floorM: 14 });
    const deepest = Math.max(...r.samples.map((x) => -x.s.y));
    ok('in 14 m of water a held squat still parks the dolphin about six metres down', deepest < 6.8 && deepest > 4, +deepest.toFixed(2));
    const big = leapsOf(r).filter((l) => l.m >= 1.2).length;
    ok('every real leap from that depth keeps its breach shot to the entry (none is given up during the climb)', r.shots.length === big && shotOk(r), { leaps: big, shots: r.shots.length });
    const rise = list(r.score['stand to surface (ms)']);
    ok('and still breaks the surface within 1.4 s of the stand', rise.length >= 3 && rise.every((x) => x <= 1400), rise);
    const first = playOffline(await loadPolicy('verb-first-breach'), { floorM: 14 });
    ok('a newcomer\'s first breach is seen from the waterline there too', first.shots.length >= 1 && first.shots[0].apexM > 1, first.shots[0]);
  }

  // ---- the trunk tipped forward is part of the squat (found 2026-12-09: the waist-up player's fold was also read
  // as "nose down", so in the bay's deep water it dived to 10 m, once to the sea bed, and surfaced 1.5 to 1.8 s late)
  {
    const r = playOffline(await loadPolicy('verb-seated'), { floorM: 14 });
    const deepest = Math.max(...r.samples.map((x) => -x.s.y));
    ok('waist-up in 14 m of water: the fold parks the dolphin about six metres down too', deepest < 6.8 && deepest > 4, +deepest.toFixed(2));
    const rise = list(r.score['stand to surface (ms)']);
    ok('and sitting tall breaks the surface within 1.4 s', rise.length >= 3 && rise.every((x) => x <= 1400), rise);
    const top = leapsOf(r).filter((l) => l.tier === 3);
    ok('the top tier is worth the same there', top.length >= 2 && top.every((l) => l.m > 4.4 && l.m < 5.6), top.map((l) => l.m));
    ok('every leap keeps its breach shot', r.shots.length === leapsOf(r).filter((l) => l.m >= 1.2).length && shotOk(r), r.shots.length);

    const h = playOffline(await loadPolicy('verb-hinge'), { floorM: 14 });
    const deepH = Math.max(...h.samples.map((x) => -x.s.y));
    ok('a standing squat with the trunk tipped 25° forward: the same six metres, not a nose-down dive', deepH < 6.8 && deepH > 4, +deepH.toFixed(2));
    const riseH = list(h.score['stand to surface (ms)']);
    ok('stand to surface within 1.4 s', riseH.length >= 4 && riseH.every((x) => x <= 1400), riseH);
    const after = leapsOf(h).filter((l) => l.t > num(h.mem.trialDoneT));
    ok('and the leaps are an upright squat\'s: clean, 2.5 m or more', after.length >= 4 && after.every((l) => l.m >= 2.5 && l.entry === 'clean'), after.map((l) => `${l.m.toFixed(2)} ${l.entry}`));
    ok('each one keeps its breach shot', h.shots.length === leapsOf(h).filter((l) => l.m >= 1.2).length && shotOk(h), h.shots.length);
  }

  // ---- the composition of the breach shot, at the top tier
  {
    const r = playOffline(await loadPolicy('verb-probe'), { flags: 'probe=3,3' });
    const s0 = r.shots[0];
    ok('the cut comes about a second before the surface breaks (0.7 to 1.2 s)', s0.lead > 0.7 && s0.lead < 1.2, s0.lead);
    ok('the leap crosses the frame: it leaves the water on one side and lands on the other', Math.sign(s0.exit[0]) !== Math.sign(s0.entry[0]) && Math.abs(s0.exit[0] - s0.entry[0]) > 0.5, { leaves: s0.exit[0], lands: s0.entry[0] });
    ok('its top is in the upper half, well inside the frame, near the middle', s0.top[1] > 0.25 && s0.top[1] < 0.75 && Math.abs(s0.top[0]) < 0.3, s0.top);
    ok('the horizon is in the lower half (sea below, the leap against the sky and the island)', s0.horizonY < -0.1 && s0.horizonY > -0.6, s0.horizonY);
    ok('the dolphin is 10 to 25% of the frame\'s width', s0.size > 0.1 && s0.size < 0.25, s0.size);
  }

  // ---- an erratic player: tracking lost mid-squat, mid-air, and for long enough to need a new standing start
  {
    interface M { stage?: string; at: number; n: number; calT?: number }
    const erratic: Policy = {
      name: 'erratic', seconds: 120, flags: 'assist=standard&trial=skip',
      policy(s0: unknown, t: number, mem0: Record<string, unknown>) {
        const s = s0 as { body: { calibrated: boolean }; pitch: number; phase: string; arcade: { verb: { tier: number } } };
        const mem = mem0 as unknown as M;
        if (mem.stage === undefined) { mem.stage = 'kick'; mem.at = 0; mem.n = 0; }
        if (!s.body.calibrated) return { tag: 'standing start' };
        if (mem.calT === undefined) { mem.calT = t; mem.at = t; }
        const el = t - mem.at;
        const level = Math.max(-8, Math.min(8, (0 - s.pitch) * 25));
        if (mem.stage === 'kick') {
          if (s.arcade.verb.tier >= 2 && el > 3 && s.phase === 'swim') { mem.stage = 'squat'; mem.at = t; mem.n++; }
          return { tag: 'kick', pose: { leanY: level }, kick: { hz: 1.2, amp: 0.25 } };
        }
        if (mem.stage === 'squat') {
          // leap 1: the body vanishes 0.6 s into the squat for 1.2 s, and is found still squatting
          if (el > (mem.n === 1 ? 3.0 : 1.5)) { mem.stage = 'air'; mem.at = t; return { tag: 'stand' }; }
          return { tag: 'squat', pose: { crouch: 0.6 }, dropout: mem.n === 1 && el > 0.6 && el < 1.8 };
        }
        if (mem.stage === 'air') {
          // leap 2: the body vanishes for a second while the dolphin is in the air
          if (el > 6) { mem.stage = mem.n === 2 ? 'lost' : mem.n >= 3 ? 'done' : 'kick'; mem.at = t; }
          return { tag: 'tall', dropout: mem.n === 2 && el > 0.9 && el < 1.9 };
        }
        if (mem.stage === 'lost') { if (el > 4) { mem.stage = 'kick'; mem.at = t; } return { tag: 'out of frame', dropout: el < 3.2 }; }
        return { tag: 'done', done: true };
      },
    };
    const r = playOffline(erratic);
    const bursts = r.events.filter((e) => e.type === 'burst');
    const squat1 = r.events.filter((e) => e.type === 'dive:start')[0].t;
    ok('tracking lost in the middle of a squat: nothing fires while the body is gone, and the squat ends', bursts.every((b) => b.t > squat1 + 1.8) && r.events.some((e) => e.type === 'dive:end' && e.data.burst === false && e.t > squat1 && e.t < squat1 + 1.8), bursts.map((b) => +b.t.toFixed(1)));
    ok('found again still squatting, the stand is a full burst (the coil had time to refill)', r.leaps.length === 3 && r.leaps[0].coil === 1 && r.leaps[0].metres > 3, r.leaps[0] && { m: +r.leaps[0].metres.toFixed(2), coil: r.leaps[0].coil });
    ok('tracking lost in the air: the dolphin keeps its form and the entry is clean', r.leaps[1].clean === true && r.leaps[1].metres > 3);
    const recal = r.events.filter((e) => e.type === 'body:calibrated' && e.data.summary === undefined).length;
    ok('out of frame for three seconds: a new standing start, and play carries on', recal === 2 && r.leaps[2].clean === true && r.leaps[2].metres > 3, { standingStarts: recal });
    const stuck = r.samples.filter((x) => (x.s.arcade.verb as { diving: boolean }).diving).length / 60;
    ok('the dolphin is never left diving by a lost body', stuck < 8 && r.samples.at(-1)!.s.y > -2.5, { divingSeconds: +stuck.toFixed(1), endY: +r.samples.at(-1)!.s.y.toFixed(2) });
  }
  done();
})().catch((e) => { console.error(e); process.exit(1); });
