// fly-outing — one of the seaplanes' events reached THROUGH AN OUTING, by body (04 Seaplanes, 2026-12-25; F005):
// 02's director composes the day's current, the player follows it as 02's own outing policy does (cur-outing.mjs: the
// light, the gates, the rests), is led to the float, raises both arms beside the aircraft the current is waiting for,
// and flies the event as 04's own sortie policy does (fly-sortie.mjs: start, cast off, the run, the flight, home, the
// taxi, both arms up to step off); then the outing goes on to its ending as a dolphin. No event is forced: ?flyEvent is
// not used. The day's plan is narrowed to the event with 02's own ?events= (so that it is in the plan on the day
// played), and the bay is open (?open) so that her chapter is not the question: chapters are tools/…/outing-probe's.
//
//   FLY_OUTING_EVENT=touch-and-go|scenic-return|pylon-lap  [FLY_ASSIST=standard|full] [FLY_OUTING_LENGTH=swim|voyage]
//   [FLY_OUTING_NAMED=0]  ask for nothing by name: no ?events= at all. The day must then be one on which the director
//                         composes the event by itself (read in the page on 2026-12-25 with outing-probe.mjs: in an open
//                         bay a VOYAGE of 2026-12-26, -28, -29 and 2027-01-01 has the touch-and-go; no swim in 24 days has
//                         a flying event, and no day has the scenic return or a lap)
//   TIDEWATER_URL=… node tools/playtest/play.mjs tidewater --policy=fly-outing --inject [--date=2026-12-26]
//
// It needs 02's policy beside it (tools/playtest/policies/cur-outing.mjs): it runs in a build that has 02's branch
// (a candidate, a trial of one), not on game/04-seaplanes alone.
// Both policies run in the page as they are written in their own files: this file only chooses which one has the body
// (02's while the player is a dolphin, 04's while they are aboard a seaplane), and keeps what the director said.
import cur from './cur-outing.mjs';
process.env.FLY_PERSONA = process.env.FLY_PERSONA ?? 'regular';
const EVENT = process.env.FLY_OUTING_EVENT ?? 'touch-and-go';
if (EVENT === 'touch-and-go') process.env.FLY_TOUCH = process.env.FLY_TOUCH ?? '1';
if (EVENT.startsWith('pylon-lap')) process.env.FLY_LAPS = process.env.FLY_LAPS ?? '1';
const fly = (await import('./fly-sortie.mjs')).default;
const NAMED = process.env.FLY_OUTING_NAMED !== '0';
const LENGTH = process.env.FLY_OUTING_LENGTH ?? (NAMED ? 'swim' : 'voyage');
const ASSIST = process.env.FLY_ASSIST ?? 'standard';

const both = function (s, t, mem, goal) {
  const A = s.arcade;
  if (!A) return { tag: 'no arcade layer', done: true };
  const C = A.current || {};
  if (!mem.o) mem.o = { phases: [], events: [], said: [], aboardAt: null, ashoreAt: null, planes: ['m33', 's6b', 'mc72'], cur: {}, fly: null, seq: 0 };
  const O = mem.o;
  // ---- what the director says, as it says it
  const ph = `${C.phase || 'none'}${C.want ? ':' + C.want : ''}${C.event ? ':' + C.event : ''}`;
  if (O.phases.length === 0 || O.phases[O.phases.length - 1].ph !== ph) { if (O.phases.length < 80) O.phases.push({ t: +t.toFixed(1), ph, body: C.body, clock: C.clock ? C.clock.remainingSec : undefined }); }
  if (C.cue && O.said[O.said.length - 1] !== C.cue && O.said.length < 60) O.said.push(C.cue);
  for (const e of A.bus || []) {
    if (e.seq <= O.seq) continue; O.seq = e.seq;
    if (/^(event:|outing:|fly:touch|fly:lap|craft:(board|leave|takeoff|alight|mishap)|flight:skim)/.test(e.type) && O.events.length < 200) O.events.push({ t: +t.toFixed(1), type: e.type, data: e.data });
  }
  const aboard = A.mode === 'arcade' && A.craft && O.planes.includes(A.craft.id);
  if (!aboard) {
    if (O.fly && O.ashoreAt === null) O.ashoreAt = +t.toFixed(1);
    return CUR(s, t, O.cur, goal);
  }
  if (!O.fly) {
    O.aboardAt = +t.toFixed(1);
    // 04's sortie policy, taken up at the moment she is boarded (its own first two stages, the swim and the boarding, were 02's here)
    O.fly = { stage: 'settle', t0: t, ts: t, log: { plane: A.craft.id, persona: goal.fly.persona, assist: goal.fly.assist, mishaps: 0, tows: 0, lost: 0, goRounds: 0, mistakes: [], prompts: [], stuck: null }, rng: 2654435761 >>> 0, next: 14, err: null, pw: null, lean: 0 };
    O.flyGoal = { ...goal.fly, plane: A.craft.id, climbTo: A.craft.id === 'm33' ? 80 : 120, outM: A.craft.id === 'm33' ? 1500 : 3000 };
  }
  const r = FLY(s, t, O.fly, O.flyGoal);
  // (the sortie policy ends its own run when she is ashore; here the outing goes on)
  if (r && r.done) r.done = false;
  return r;
};
both.toString = () => `(() => { const CUR = (${cur.policy.toString()}); const FLY = (${fly.policy.toString()}); return (${Function.prototype.toString.call(both)}); })()`;

export default {
  name: `fly-outing-${EVENT.replace(/[^a-z0-9]+/gi, '-')}${NAMED ? '' : '-unnamed'}`,
  describe: `An outing by body with the seaplanes' "${EVENT}" in it, offered by the director and nothing forced: followed as a dolphin, flown from the float, and on to the ending.`,
  seconds: NAMED ? 1500 : 1800,
  flags: `persona=regular&assist=${ASSIST}&open&length=${LENGTH}${NAMED ? '&events=' + EVENT : ''}`,
  state: [...new Set([...(cur.state ?? []), ...(fly.state ?? []), 'bus'])],
  goal: { ...(cur.goal ?? {}), event: EVENT, fly: { ...fly.goal, persona: 'regular', assist: ASSIST } },
  policy: both,
  score({ mem, samples }) {
    const O = mem.o || { phases: [], events: [], said: [], cur: {}, fly: null };
    const curScore = (() => { try { return cur.score({ mem: O.cur, samples }); } catch (e) { return { verdict: 'cur-outing score failed: ' + String(e.message || e) }; } })();
    const flyScore = O.fly ? (() => { try { return fly.score.call({ goal: O.flyGoal }, { mem: O.fly, samples }); } catch (e) { return { verdict: 'fly-sortie score failed: ' + String(e.message || e) }; } })() : null;
    const ev = O.events, of = (type) => ev.filter((e) => e.type === type);
    const offer = of('event:offer').find((e) => e.data && e.data.event === EVENT), start = of('event:start').find((e) => e.data && e.data.event === EVENT), end = of('event:end').find((e) => e.data && e.data.event === EVENT);
    const decline = ev.find((e) => /event:(decline|abandon|skip)/.test(e.type) && e.data && e.data.event === EVENT);
    const reached = O.phases.some((p) => p.ph.startsWith('board:')), boarded = O.aboardAt !== null, began = !!start || O.phases.some((p) => p.ph.startsWith('event:') || p.ph === `event:${EVENT}` || p.ph.includes(`:${EVENT}`) && p.ph.startsWith('event'));
    const scored = !!end && end.data.mark > 0;
    const pass = reached && boarded && began && scored;
    return {
      event: EVENT, 'the outing': curScore.verdict, 'the flight': flyScore ? flyScore.verdict : 'she was never boarded',
      'led to the float for her': reached ? `yes (${O.phases.find((p) => p.ph.startsWith('board:')).t} s)` : 'no', 'boarded (s)': O.aboardAt ?? 'never', 'stepped off (s)': O.ashoreAt ?? 'never',
      'offered': offer ? `${offer.t} s` : 'no event:offer seen', 'begun': start ? `${start.t} s` : began ? 'yes (by the phase)' : 'no', 'ended': end ? `${end.t} s: ${end.data.number} ${end.data.unit}, mark ${end.data.mark}` : 'no event:end seen', 'put down': decline ? `${decline.type} at ${decline.t} s` : 'no',
      'what the director said (phases)': O.phases.map((p) => `${p.t}:${p.ph}`).join(' → ').slice(0, 1500),
      'its lines': O.said.join(' | ').slice(0, 1200),
      'bus': ev.map((e) => `${e.t}:${e.type}${e.data && e.data.event ? '(' + e.data.event + ')' : ''}`).join(' ').slice(0, 2500),
      ...(flyScore ? { 'a lean forward for the water': flyScore['a lean forward for the water'], alighting: flyScore.alighting, 'take-off run': flyScore['take-off run'], mishaps: flyScore.mishaps, laps: flyScore.laps } : {}),
      phases: O.phases, events: ev,
      verdict: pass ? `PASS: "${EVENT}" was offered by the director in an outing, the player was led to the float, boarded, flew it and it was scored (${end.data.number} ${end.data.unit}, mark ${end.data.mark})` : `FAIL: ${!reached ? 'the current never led to the float for her' : !boarded ? 'she was not boarded' : !began ? 'the event never began' : !end ? 'the event had no ending' : 'the event ended with no mark'}`,
    };
  },
};
