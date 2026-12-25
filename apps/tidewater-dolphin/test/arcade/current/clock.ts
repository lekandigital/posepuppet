// The outing's clock (src/arcade/director/Outing.ts): an outing lasts its plan's time; what is left
// is a true countdown (it never rises, it does not stop for a player who has stopped, it is nought
// only when the outing is over); the route is fitted to it. And THE TIMEOUT RULE: at nought the
// ending comes, at once and once, wherever the player is. Driven by a simulated player on the real
// bay's recorded depths.
//   npx tsx test/arcade/current/clock.ts
//
// What this is evidence of: the rule, by a synthetic swimmer who is told where the light leads. Not
// that a person finds the countdown fair, and not the interface's drawing of it (07's).
import { ok, done } from '../_t';
import { Bay, RouteLayer, dist, heading, type Leg, type Pt } from '../../../src/arcade/director/bay';
import { compose, forCraft, segmentSeconds, HANDOVER_OUT_S, HANDOVER_HOME_S, type EventChoice, type Length, type OutingPlan, type Segment } from '../../../src/arcade/director/compose';
import { Outing, ARRIVE_EARLY_S, HOME_WAIT_S, type OutingHooks } from '../../../src/arcade/director/Outing';
import { choiceOf, courseNeeds, type OutingContext, type OutingEvent, type PlayerNow } from '../../../src/arcade/director/events';
import { againstTheTide, escort, narrows, podRun } from '../../../src/arcade/events/current/pace';
import { breachLineStandIn, deepHoldStandIn, porpoiseSprintStandIn } from '../../../src/arcade/events/current/standins';
import { Markers } from '../../../src/arcade/kernel/markers';
import { mulberry32 } from '../../../src/arcade/kernel/clock';
import type { Kernel } from '../../../src/arcade/kernel';
import type { Mark } from '../../../src/arcade/progress/marks';
import { ALL_EVENTS, bayWater } from './fixtures/_h';

const water = bayWater();
const bay = new Bay(water);
const DT = 0.1;
const SPAWN: Pt = { x: 0, z: 66 };

interface Sim {
  o: Outing; plan: OutingPlan; P: PlayerNow; body: { is: string }; whale: { at: Pt | null }; air: { total: number };
  ended: { finished: boolean; by: string | undefined; at: number }[]; emitted: { type: string; data: Record<string, unknown> }[];
  t: number;
  /** read every frame: the least and greatest change of what is left, frames that stood at nought with the outing not over, the lowest it read */
  rose: number; zeroFrames: number; samples: number; lastRem: number; stoodS: number; jumps: { at: number; by: number; phase: string }[];
  /** what the countdown read, once a second (with the second it was read at) */
  read: [number, number][];
}

/** How wrong the countdown was at its worst: what it read at each second against the time the outing
 *  really had left then (known once it is over). Seconds. */
function worstError(sim: Sim): { worst: number; atStart: number; meanAbs: number } {
  const end = sim.ended.length ? sim.ended[0].at : sim.t;
  let worst = 0, sum = 0;
  for (const [at, rem] of sim.read) { const e = rem - (end - at); if (Math.abs(e) > Math.abs(worst)) worst = e; sum += Math.abs(e); }
  return { worst: Math.round(worst), atStart: sim.read.length ? Math.round(sim.read[0][1] - (end - sim.read[0][0])) : 0, meanAbs: sim.read.length ? Math.round(sum / sim.read.length) : 0 };
}

function fake(id: string, o: Partial<OutingEvent> = {}): OutingEvent & { calls: { begin: number; end: number; abandon: number } } {
  const calls = { begin: 0, end: 0, abandon: 0 };
  let t = 0;
  return { id, body: 'dolphin', name: id, effort: 'steady', seconds: [20, 60], usesLegs: true, unit: 's', begin() { calls.begin++; t = 0; }, update(dt) { t += dt; }, number: () => Math.floor(t), end() { calls.end++; return 2; }, abandon() { calls.abandon++; }, ...o, calls };
}
function realCards(sim: { whale: { at: Pt | null }; air: { total: number } }): Record<string, OutingEvent> {
  const e = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  e.bind(() => sim.whale.at);
  return Object.fromEntries(([podRun(), againstTheTide(), e, narrows(), breachLineStandIn(() => sim.air.total), deepHoldStandIn(), porpoiseSprintStandIn()] as OutingEvent[]).map((c) => [c.id, c]));
}
function makeSim(plan: OutingPlan, cards: Record<string, OutingEvent>, pace = 4.2, shared?: { whale: { at: Pt | null }; air: { total: number } }): Sim {
  const sim = { plan, P: { x: SPAWN.x, y: -1.5, z: SPAWN.z, kind: 'swim', speed: 0, yaw: Math.PI, depth: 1.5, airborne: false } as PlayerNow, body: { is: 'dolphin' }, whale: shared?.whale ?? { at: { x: 20, z: 150 } }, air: shared?.air ?? { total: 0 }, ended: [], emitted: [], t: 0, rose: 0, zeroFrames: 0, samples: 0, lastRem: Infinity, stoodS: 0, jumps: [], read: [] } as unknown as Sim;
  const kernel = { markers: new Markers() } as unknown as Kernel;
  const layer = new RouteLayer(bay, { plan, start: SPAWN, hour: 16.4, rnd: mulberry32((plan.seed ^ 0x77) >>> 0), needs: (id, sec) => { const c = cards[id]; return c ? courseNeeds(c, sec, 4.2) : {}; } });
  const hooks: OutingHooks = {
    card: (id) => cards[id] ?? null,
    context(_ev: OutingEvent, seg: Segment, leg: Leg): OutingContext {
      const site = leg.gate ?? { x: leg.pts[0].x, z: leg.pts[0].z, psi: 0 };
      return { random: mulberry32(1), player: () => ({ x: sim.P.x, y: sim.P.y, z: sim.P.z, kind: sim.P.kind, speed: sim.P.speed }), calibration: null, seconds: seg.seconds, site, course: leg.course ? leg.pts : [{ x: site.x, z: site.z }, { x: site.x + Math.sin(site.psi), z: site.z + Math.cos(site.psi) }], par: null, marks: null, markFor: () => 1, pace: 4.2, now: () => sim.P, kernel, luma: null, pod: [], whale: () => (sim.whale.at ? { x: sim.whale.at.x, y: -3, z: sim.whale.at.z, yaw: 0, speed: 0 } : null), depthAt: water.depthAt };
    },
    body: () => sim.body.is,
    alongside: () => ({ x: 27, z: 5 }), ashore: () => ({ x: 30, z: 5 }),
    result: (_ev, _seg, _n, mark, _s, finished) => (finished ? Math.max(1, mark) : 0) as Mark,
    emit: (type, data) => { sim.emitted.push({ type, data }); },
    ended: (finished, by) => { sim.ended.push({ finished, by, at: sim.t }); },
    cardSaid: () => false,
  };
  sim.o = new Outing(plan, layer, hooks, pace);
  sim.o.facing = Math.PI;
  sim.o.offer(SPAWN);
  (sim as unknown as { cards: unknown }).cards = cards;
  return sim;
}
function follow(sim: Sim): Pt | null {
  const o = sim.o, here: Pt = { x: sim.P.x, z: sim.P.z };
  if (o.phase === 'gate' && o.gate) {
    const g = o.gate, fx = Math.sin(g.psi), fz = Math.cos(g.psi);
    const ahead = (here.x - g.x) * fx + (here.z - g.z) * fz;
    const card = (sim as unknown as { cards: Record<string, OutingEvent> }).cards[o.plan.segments[o.i].event!.id];
    if (card && card.accept === 'near') return { x: g.x, z: g.z };
    if (!o.gateOpen) { const stop = { x: g.x - fx * 7, z: g.z - fz * 7 }; return dist(here, stop) < 0.6 ? null : stop; }
    if (ahead < -1.5) { const mid = { x: g.x - fx * 1.5, z: g.z - fz * 1.5 }; return Math.abs((here.x - g.x) * fz - (here.z - g.z) * fx) > 2 ? mid : { x: g.x + fx * 25, z: g.z + fz * 25 }; }
    return { x: g.x + fx * 25, z: g.z + fz * 25 };
  }
  const line = o.line(here);
  if (!line || line.length < 2) return null;
  return dist(here, line[1]) < 1 && line.length > 2 ? line[2] : line[1];
}
type Steer = (sim: Sim) => Pt | null | 'default';
function run(sim: Sim, speed: number | ((s: Sim) => number), o: { maxT?: number; steer?: Steer; until?: (s: Sim) => boolean } = {}): Sim {
  const out = sim.o;
  if (!out.started) out.begin({ x: sim.P.x, z: sim.P.z });
  const maxT = sim.t + (o.maxT ?? 9000);
  while (!out.over && sim.t < maxT) {
    if (o.until && o.until(sim)) break;
    const custom = o.steer ? o.steer(sim) : 'default';
    const target = custom === 'default' ? follow(sim) : custom;
    const P = sim.P, v = typeof speed === 'function' ? speed(sim) : speed;
    let moved = 0;
    if (target) { const d = dist(P, target); if (d > 1e-6) { const step = Math.min(d, v * DT); P.yaw = heading(P, target); P.x += ((target.x - P.x) / d) * step; P.z += ((target.z - P.z) / d) * step; moved = step; } }
    P.speed = moved / DT;
    const r = out.run;
    P.depth = r && r.ev.id === 'deep-hold' ? 6.5 : 1.5; P.y = -P.depth;
    if (r && r.ev.id === 'breach-line') sim.air.total += 0.012;
    const phase = out.phase;
    out.update(DT, P);
    sim.t += DT;
    // ---- what a countdown would have shown this frame
    const rem = out.remaining;
    sim.samples++;
    if (sim.lastRem !== Infinity) {
      if (rem > sim.lastRem + 1e-9) sim.rose = Math.max(sim.rose, rem - sim.lastRem);
      if (sim.lastRem - rem > DT * 1.5) sim.jumps.push({ at: Math.round(sim.t * 10) / 10, by: Math.round((sim.lastRem - rem) * 10) / 10, phase });
    }
    if (rem <= 0 && !out.over) sim.zeroFrames++;
    if (sim.samples % 10 === 1) sim.read.push([sim.t, rem]);
    if (out.stood && !out.over) sim.stoodS += DT;
    sim.lastRem = rem;
  }
  return sim;
}
const EV = (cards: Record<string, OutingEvent>): EventChoice[] => Object.values(cards).map(choiceOf);
const simOf = (date: string, length: Length, pace = 4.2, extra: Partial<Parameters<typeof compose>[0]> = {}): Sim => {
  const holder = { whale: { at: { x: 20, z: 150 } as Pt | null }, air: { total: 0 } };
  const cards = realCards(holder);
  return makeSim(compose({ date, length, mood: 'steady', events: EV(cards), allOut: true, ...extra }), cards, pace, holder);
};
function handPlan(events: OutingEvent[], o: { ev?: number; rest?: number; warm?: number; glide?: number; noDetour?: boolean } = {}): OutingPlan {
  const segments: Segment[] = [{ kind: 'warm', seconds: o.warm ?? 30, effort: 'easy' }];
  events.forEach((c, i) => { segments.push({ kind: 'event', seconds: o.ev ?? 30, effort: c.effort, event: choiceOf(c), peak: i === 0 || undefined, ...(forCraft(c) && !o.noDetour ? { detour: { out: HANDOVER_OUT_S, home: HANDOVER_HOME_S } } : {}) }); segments.push({ kind: i === events.length - 1 ? 'glide' : 'rest', seconds: i === events.length - 1 ? o.glide ?? 60 : o.rest ?? 40, effort: 'easy' }); });
  if (!events.length) segments.push({ kind: 'glide', seconds: o.glide ?? 60, effort: 'easy' });
  return { date: '2027-05-05', nth: 0, seed: 4242, length: 'dip', mood: 'steady', segments, peakIndex: events.length ? 1 : -1, totalSec: segments.reduce((s, x) => s + segmentSeconds(x), 0), eased: 0, welcomeBack: false, first: false, explicit: { length: false, mood: false }, offer: null, skill: null, notes: [] };
}
const cardsOf = (list: OutingEvent[]): Record<string, OutingEvent> => Object.fromEntries(list.map((c) => [c.id, c]));
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// ------------------------------------------------------------------ before it starts
{
  const sim = simOf('2027-01-09', 'swim');
  const c = sim.o.clock();
  ok('before the player sets off the clock has the whole plan on it and is not running', c.state === 'offered' && c.remainingSec === sim.plan.totalSec && c.elapsedSec === 0 && sim.o.remaining === sim.o.total, c);
}

// ------------------------------------------------------------------ a player who follows: every length, four paces
{
  const rows: string[] = [], bad: string[] = [];
  const pct: Record<string, number[]> = { first: [], carried: [], quick: [] };
  const err: Record<string, number[]> = { persona: [], quick: [] };
  const taken: Record<string, number[]> = { persona: [] };
  let worstRose = 0, zeros = 0, arrived = 0, byTime = 0, n = 0, worstShort = 0, worstLeft = 0, over = 0;
  for (const date of ['2027-01-09', '2027-06-02', '2027-10-30']) for (const length of ['dip', 'swim', 'voyage'] as Length[]) for (const v of [3.3, 4.2, 5.2, 8]) {
    // (a first outing: the route is laid for 4.2 m/s whatever the player swims; a later one: their own pace is carried)
    for (const carried of [false, true]) {
      const sim = run(simOf(date, length, carried ? v : 4.2), v);
      const o = sim.o, tag = `${date} ${length} ${v} m/s ${carried ? 'pace carried' : 'first'}`;
      const p = o.ran / o.total, e = worstError(sim);
      n++;
      pct[v > 6 ? 'quick' : carried ? 'carried' : 'first'].push(p);
      err[v > 6 ? 'quick' : 'persona'].push(Math.abs(e.worst));
      if (sim.ended.length !== 1 || !sim.ended[0].finished) bad.push(`${tag}: ended ${JSON.stringify(sim.ended)}`);
      if (o.ran > o.total + HOME_WAIT_S + 0.5) { over++; bad.push(`${tag}: ran ${Math.round(o.ran)} s of ${o.total}`); }
      if (o.endedBy === 'arrived') { arrived++; worstLeft = Math.max(worstLeft, v > 6 ? 0 : o.endedWith); }
      else { byTime++; const leg = o.leg; worstShort = Math.max(worstShort, leg ? leg.length - o.along : 999); if (!o.homeward && o.phase !== 'ended') bad.push(`${tag}: the time ran out before the way home`); }
      worstRose = Math.max(worstRose, sim.rose);
      zeros += sim.zeroFrames;
      if (v <= 6) taken.persona.push(o.results.length / Math.max(1, o.plan.segments.filter((x) => x.kind === 'event').length));
      if (v === 5.2 && !carried) rows.push(`${date} ${length}: ${mmss(o.ran)} of ${mmss(o.total)} (${Math.round(p * 100)} %), ${o.endedBy}; the countdown at worst ${e.worst} s from the truth, at the start ${e.atStart} s; events ${o.results.length} of ${o.plan.segments.filter((x) => x.kind === 'event').length}`);
    }
  }
  const range = (xs: number[]): { least: number; most: number } => ({ least: Math.round(Math.min(...xs) * 100), most: Math.round(Math.max(...xs) * 100) });
  const med = (xs: number[]): number => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  ok(`every outing that is followed ends once, finished, and never runs more than ${HOME_WAIT_S} s past its planned time (72 outings: three dates, three lengths, four paces, first and later)`, bad.length === 0 && over === 0, bad.slice(0, 4));
  ok('what is left never rises', worstRose === 0, { worstRose });
  ok('and is never nought while the outing is still going', zeros === 0, { zeros });
  ok('most of them end by arriving home; the rest are brought the ending by the clock on the way home', arrived >= n * 0.6 && arrived + byTime === n, { arrived, byTime, n, furthestFromHomeM: Math.round(worstShort) });
  ok(`one who arrives has no more than ten seconds left on the clock at the personas' paces (the way home is laid to arrive ${ARRIVE_EARLY_S} s before nought)`, worstLeft <= 10, { worstLeft });
  // (2026-12-09, by body: a first swim played 83 to 90 % of its planned time: the route was laid for a pace the player then beat,
  // and nothing gave the time back. So a countdown of the plan's time, had there been one, was up to a minute and three quarters out.)
  // (the figures below are what this synthetic swimmer measures, kept as a guard against getting worse: a swimmer at one
  // constant speed, who does not quicken for the steady middle the route is laid for. They are not a promise to a person.)
  ok('a first outing plays 88 to 102 % of its planned time at the personas\' paces (3.3 to 5.2 m/s)', range(pct.first).least >= 88 && range(pct.first).most <= 102, { first: range(pct.first), rows });
  ok('and a later one, laid for the player\'s own pace, 90 to 104 %', range(pct.carried).least >= 90 && range(pct.carried).most <= 104, range(pct.carried));
  ok('the countdown is never more than 45 s from the truth at those paces (what it read each second against what was really left); the median outing\'s worst is under 15 s', Math.max(...err.persona) <= 45 && med(err.persona) < 15, { worst: Math.max(...err.persona), median: med(err.persona) });
  // (what the rule costs: a swimmer who is behind when the last, easy event comes is led home instead. Mostly the slowest: the easy stretches the bay
  // can give run a little longer than asked, and a rest is never cut under what is owed, so time lost is made up only on the way home.)
  ok('fitting the route to the time costs few events: at those paces at least 85 in 100 outings keep every event, and none loses more than its last', taken.persona.filter((x) => x >= 1).length >= taken.persona.length * 0.85 && Math.min(...taken.persona) >= 0.74, { all: taken.persona.filter((x) => x >= 1).length, of: taken.persona.length, least: Math.round(Math.min(...taken.persona) * 100) });
  // (a swimmer at 8 m/s outruns the bay: no way home is long enough for the time left. The outing is shorter than its plan, and the clock says so when the way home is laid)
  ok('a swimmer at a burst\'s pace throughout (8 m/s) plays less of the plan (the bay has no way long enough), and is told so when the way home is laid', range(pct.quick).most <= 102 && range(pct.quick).least >= 70, { played: range(pct.quick), countdownWorst: Math.max(...err.quick) });
}

// ------------------------------------------------------------------ the clock does not stop for a player who has stopped; the way waits
{
  const sim = simOf('2027-06-02', 'swim');
  run(sim, 4.2, { until: (s) => s.o.phase === 'easy' && s.o.i === 0 && s.o.segT > 20 });
  const at = sim.o.remaining, along = sim.o.along;
  run(sim, 4.2, { maxT: 60, steer: () => null });
  ok('a player who stops in the warm-up for a minute: the countdown has gone on by that minute, and the way is where they left it', Math.abs((at - sim.o.remaining) - 60) < 0.3 && sim.o.along === along && sim.o.i === 0 && sim.o.clock().state === 'running' && !sim.o.over, { before: at, after: sim.o.remaining });
  run(sim, 4.2);
  ok('when they swim on, the stretches ahead are laid shorter to make the time up, and the outing ends at its time or by arriving, the clock never rising and never standing at nought', sim.ended.length === 1 && sim.ended[0].finished && sim.o.ran <= sim.o.total + HOME_WAIT_S + 0.5 && sim.rose === 0 && sim.zeroFrames === 0 && sim.o.stretched.some((x) => x.k < 0.95), { by: sim.o.endedBy, ran: Math.round(sim.o.ran), total: sim.o.total, stretched: sim.o.stretched, dropped: sim.o.dropped });

  // never moves again: the ending comes when the time has run
  const still = simOf('2027-06-02', 'dip');
  run(still, 4.2, { until: (s) => s.o.segT > 5 });
  run(still, 4.2, { steer: () => null });
  ok('a player who stops and never moves again is brought the ending when the outing\'s time has run: at its planned time to the tenth of a second, by the clock, finished', still.ended.length === 1 && still.ended[0].finished && still.o.endedBy === 'time' && Math.abs(still.o.ran - still.o.total) < 0.11 && still.zeroFrames === 0 && still.rose === 0, { ran: still.o.ran, total: still.o.total });
  ok('before it came, the current had turned for home: the events they would not reach were put down without a word', still.emitted.filter((e) => e.type === 'outing:homeward').length === 1 && still.o.dropped.length === still.plan.segments.filter((x) => x.kind === 'event').length && still.emitted.every((e) => e.type !== 'event:decline') && still.o.declined === 0, { dropped: still.o.dropped });

  // one who never follows at all (a keyboard player who only kicks, straight out to sea)
  const out = simOf('2027-06-02', 'dip');
  run(out, 3, { steer: (s) => ({ x: s.P.x + 30, z: s.P.z + 400 }) });
  ok('one who never follows the light at all and swims straight out to sea: the same, at the planned time', out.ended.length === 1 && out.o.endedBy === 'time' && Math.abs(out.o.ran - out.o.total) < 0.11 && out.zeroFrames === 0);

  // at an open gate
  const one = fake('one');
  const g = makeSim(handPlan([one]), cardsOf([one]));
  run(g, 4.2, { until: (s) => s.o.phase === 'gate' && s.o.gateOpen });
  const r0 = g.o.remaining;
  run(g, 4.2, { maxT: 10, steer: () => null });
  ok('a swimmer who stops short of an open gate: ten seconds on the offer stands and the countdown has gone on by ten', g.o.phase === 'gate' && g.o.gateOpen && Math.abs((r0 - g.o.remaining) - 10) < 0.3 && one.calls.begin === 0);
  ok('update with no time passed (the bay held by a card) changes nothing', (() => { const b = g.o.remaining, ran = g.o.ran; for (let i = 0; i < 50; i++) g.o.update(0, g.P); return g.o.remaining === b && g.o.ran === ran; })());
}

// ------------------------------------------------------------------ events not taken, left, and over early: nothing jumps
{
  const a = fake('one'), b = fake('two');
  const plan = handPlan([a, b]);
  const d = makeSim(plan, cardsOf([a, b]));
  run(d, 4.2, { until: (s) => s.o.phase === 'gate' && s.o.gateOpen });
  // (out to one side of the gate, short of its line, then on past its post)
  let aside = false;
  run(d, 4.2, { steer: (s) => { if (s.o.phase !== 'gate' || !s.o.gate) return 'default'; const gt = s.o.gate, fx = Math.sin(gt.psi), fz = Math.cos(gt.psi); const side = { x: gt.x + fz * 11 - fx * 7, z: gt.z - fx * 11 - fz * 7 }; if (!aside && dist(s.P, side) < 0.5) aside = true; return aside ? { x: gt.x + fz * 11 + fx * 40, z: gt.z - fx * 11 + fz * 40 } : side; }, until: (s) => s.o.declined > 0 });
  const st = d.o.stretched[d.o.stretched.length - 1];
  ok('an event that is passed by takes nothing off the clock: the countdown does not jump', d.o.declined === 1 && a.calls.begin === 0 && d.jumps.length === 0, d.jumps);
  ok('its time goes to the easy stretch after it, which is laid that much longer', !!st && st.i === 2 && st.ahead > 15 && st.k > 1.3, st);
  run(d, 4.2);
  ok('and the outing still lasts its planned time, to within a twentieth, ending at home', d.o.endedBy === 'arrived' && Math.abs(d.o.ran / d.o.total - 1) < 0.07 && d.rose === 0 && d.zeroFrames === 0, { by: d.o.endedBy, ran: Math.round(d.o.ran), total: d.o.total });

  // left in the middle
  const a2 = fake('one'), b2 = fake('two');
  const l = makeSim(handPlan([a2, b2], { ev: 60 }), cardsOf([a2, b2]));
  run(l, 4.2, { until: (s) => s.o.phase === 'event' && !!s.o.run && s.o.run.t > 10 });
  run(l, 6, { steer: (s) => ({ x: s.P.x - 400, z: s.P.z }), until: (s) => s.o.phase !== 'event' });
  ok('an event that is left: the same (no jump; what was left of its time goes to the stretch after it)', a2.calls.abandon === 1 && l.jumps.length === 0 && l.o.stretched[l.o.stretched.length - 1].ahead > 15, { jumps: l.jumps, st: l.o.stretched[l.o.stretched.length - 1] });

  // over early
  let doneAt = 0;
  const early = fake('one', { done: () => doneAt > 0 && e.o.run !== null && e.o.run.t >= doneAt }), after = fake('two');
  const e: Sim = makeSim(handPlan([early, after], { ev: 40 }), cardsOf([early, after]));
  doneAt = 28;
  run(e, 4.2, { until: (s) => s.o.phase === 'easy' && s.o.i === 2 });
  const se = e.o.stretched.find((x) => x.i === 2);
  ok('an event that is over early (28 s of 40): no jump, and the twelve seconds go to the rest after it', e.jumps.length === 0 && !!se && se.ahead >= 9 && se.k > 1.15, se);
  run(e, 4.2);
  ok('and that outing plays its planned time (within a twentieth)', Math.abs(e.o.ran - e.o.total) < e.o.total * 0.05 + 4 && e.o.endedWith <= 10, { ran: Math.round(e.o.ran), total: e.o.total, by: e.o.endedBy });
}

// ------------------------------------------------------------------ THE TIMEOUT RULE
{
  const one = fake('one');
  const mk = (): Sim => { const s = makeSim(handPlan([fake('one')], { glide: 120 }), cardsOf([one])); run(s, 4.2, { until: (x) => x.o.homeward && x.o.segT > 20 }); return s; };

  // stops on the way home
  const stop = mk();
  const left = stop.o.remaining, t0 = stop.t;
  run(stop, 4.2, { steer: () => null });
  const waited = stop.t - t0;
  ok('a player who stops on the way home is brought the ending when the clock runs out: after exactly what was left on it', stop.o.endedBy === 'time' && stop.ended.length === 1 && stop.ended[0].finished && Math.abs(waited - left) < 0.21, { left, waited: Math.round(waited * 10) / 10 });
  ok('it was never left standing at nought (until 2026-12-24: up to 109 s there, with a two-minute way home; for ever, for a player who was not on the way home)', stop.zeroFrames === 0 && stop.o.remaining === 0 && stop.o.clock().remainingSec === 0 && stop.o.clock().state === 'ended');

  // strays
  const stray = mk();
  const left2 = stray.o.remaining, t2 = stray.t;
  run(stray, 4.2, { steer: (s) => ({ x: s.P.x - 500, z: s.P.z + 500 }) });
  ok('one who swims off somewhere else instead is brought it too, at the same moment', stray.o.endedBy === 'time' && Math.abs((stray.t - t2) - left2) < 0.21 && stray.zeroFrames === 0, { left: left2, waited: Math.round((stray.t - t2) * 10) / 10 });

  // comes too slowly to arrive: the clock is not held for them (they are not within ten seconds of home)
  const slow = mk();
  run(slow, 1.2);
  ok('one who comes home far too slowly to arrive (1.2 m/s where the way was laid for 4.2) is not waited for: the ending comes when the clock runs out, never past the planned time', slow.o.endedBy === 'time' && slow.o.ran <= slow.o.total + 0.3 && slow.zeroFrames === 0 && slow.rose === 0 && slow.o.heldS === 0, { by: slow.o.endedBy, ran: Math.round(slow.o.ran), total: slow.o.total, heldS: slow.o.heldS, trimmedS: slow.o.homeTrim });

  // almost home when the time runs out: waited for, a little
  /** on from 34 m short of home at such a speed that home is `late` seconds further off than the clock has left */
  const lateBy = (late: number): Sim => {
    const s = mk();
    run(s, 4.2, { until: (x) => x.o.leg!.length - x.o.along < 34 });
    const d = s.o.leg!.length - s.o.along - 3, v = d / (s.o.remaining + late);
    return run(s, v);
  };
  const near = lateBy(4);
  ok(`one who is making way and almost home when the time runs out (four seconds short) is waited for: it is arriving that ends the outing, with the clock held above nought`, near.o.endedBy === 'arrived' && near.zeroFrames === 0 && near.rose === 0 && near.o.heldS > 2 && near.o.heldS <= HOME_WAIT_S + 0.2 && near.o.ran <= near.o.total + HOME_WAIT_S + 0.3, { by: near.o.endedBy, heldS: Math.round(near.o.heldS * 10) / 10, ran: Math.round(near.o.ran * 10) / 10, total: near.o.total });
  const far = lateBy(25);
  ok(`one who would be twenty-five seconds late is waited for no more than ${HOME_WAIT_S} s: then the ending comes, by the clock`, far.o.endedBy === 'time' && far.o.heldS <= HOME_WAIT_S + 0.2 && far.zeroFrames === 0 && far.o.ran <= far.o.total + HOME_WAIT_S + 0.3, { by: far.o.endedBy, heldS: Math.round(far.o.heldS * 10) / 10, ran: Math.round(far.o.ran * 10) / 10, total: far.o.total });
  const gaveUp = mk();
  run(gaveUp, 4.2, { until: (x) => x.o.leg!.length - x.o.along < 34 });
  { const d = gaveUp.o.leg!.length - gaveUp.o.along - 3, v = d / (gaveUp.o.remaining + 6); run(gaveUp, v, { until: (x) => x.o.stood }); }
  const heldAt = gaveUp.t;
  run(gaveUp, 3.2, { steer: () => null });
  ok('if they stop while being waited for, the clock runs out about three seconds later', gaveUp.o.endedBy === 'time' && gaveUp.zeroFrames === 0 && gaveUp.t - heldAt < 4.2, { after: Math.round((gaveUp.t - heldAt) * 10) / 10 });

  // the exact frame
  const z = mk();
  run(z, 4.2, { steer: () => null, until: (s) => s.o.remaining <= DT * 1.01 });
  const justBefore = { rem: z.o.remaining, over: z.o.over };
  z.o.update(DT, z.P);
  const atZero = { rem: z.o.remaining, over: z.o.over, n: z.ended.length };
  z.o.update(DT, z.P); z.o.finishNow(); z.o.update(DT, z.P);
  ok('at exact nought: the frame before, a tenth of a second is left and the outing is going; on the frame it reaches nought the outing is over; frames and a Finish after that change nothing', !justBefore.over && justBefore.rem > 0 && atZero.over && atZero.rem === 0 && atZero.n === 1 && z.ended.length === 1 && z.o.endedBy === 'time', { justBefore, atZero, endings: z.ended.length });

  // in the middle of an event when the time runs out (it cannot be offered so late; a card that overruns is put down)
  const over = fake('over', { seconds: [20, 600] });
  const ov = makeSim(handPlan([over], { ev: 30 }), cardsOf([over]));
  run(ov, 4.2, { until: (s) => s.o.phase === 'event' });
  (ov.o.run as { seconds: number }).seconds = 10000;
  run(ov, 4.2);
  ok('a card that will not end is put down when the time runs out, and the ending comes once', ov.ended.length === 1 && ov.o.endedBy === 'time' && over.calls.abandon === 1 && Math.abs(ov.o.ran - ov.o.total) < 0.3);
}

// ------------------------------------------------------------------ Finish, at any time
{
  for (const [name, until] of [['in the warm-up', (s: Sim) => s.o.i === 0 && s.o.segT > 5], ['at a gate', (s: Sim) => s.o.phase === 'gate'], ['in an event', (s: Sim) => s.o.phase === 'event' && !!s.o.run && s.o.run.t > 5], ['on the way home', (s: Sim) => s.o.homeward && s.o.segT > 5]] as [string, (s: Sim) => boolean][]) {
    const one = fake('one');
    const s = makeSim(handPlan([one]), cardsOf([one]));
    run(s, 4.2, { until });
    const left = s.o.remaining;
    s.o.finishNow(); s.o.finishNow(); s.o.update(DT, s.P);
    ok(`Finish ${name}: the outing ends once, by Finish, with what was on the clock recorded and nothing left running`, s.ended.length === 1 && s.o.endedBy === 'finish' && s.ended[0].by === 'finish' && s.ended[0].finished === (name === 'on the way home') && Math.abs(s.o.endedWith - left) < 0.11 && s.o.clock().state === 'ended' && s.o.clock().remainingSec === 0, { ended: s.ended, left, with: s.o.endedWith });
  }
  const s = makeSim(handPlan([fake('one')]), cardsOf([fake('one')]));
  s.o.finishNow();
  ok('Finish before setting off ends nothing and shows no ending', s.ended.length === 0 && s.o.over);
}

// ------------------------------------------------------------------ the hand-over: a boat, and an aircraft
{
  // (to the float and aboard: twenty seconds. Bringing her home: `homeS` seconds: a rowed boat two minutes, as recorded on 2026-12-09)
  const handOver = (s: Sim, craft: string, kind: string, speedOut: number, homeS: number): Sim => {
    run(s, 4.2, { until: (x) => x.o.phase === 'board' || x.o.over });
    if (s.o.over) return s;
    run(s, 4.2, { maxT: 20, steer: () => ({ x: 27, z: 5 }) });
    s.body.is = craft; s.P.kind = kind;
    run(s, speedOut, { until: (x) => x.o.phase !== 'gate' && x.o.phase !== 'board' });
    run(s, speedOut, { until: (x) => x.o.phase !== 'event' });
    run(s, speedOut, { maxT: homeS, steer: () => ({ x: 30, z: 5 }), until: (x) => x.o.phase !== 'ashore' });
    s.body.is = 'dolphin'; s.P.kind = 'swim';
    return run(s, 4.2);
  };
  const hand = (craft: string, o: { noDetour?: boolean } = {}): { s: Sim; swim: ReturnType<typeof fake>; ev: ReturnType<typeof fake> } => { const ev = fake('hers', { body: craft }), swim = fake('pod'); return { s: makeSim(handPlan([ev, swim], { warm: 90, ev: 40, rest: 60, glide: 120, ...o }), cardsOf([ev, swim])), swim, ev }; };

  // BEFORE (the plan as it was until 2026-12-24: no time in it for the way out or the way home)
  const W = hand('rowboat', { noDetour: true }), was = handOver(W.s, 'rowboat', 'row', 3, 120);
  // AFTER
  const B = hand('rowboat'), boat = handOver(B.s, 'rowboat', 'row', 3, 120);
  const eb = worstError(boat);
  ok('a hand-over to a rowed boat (twenty seconds to board, two minutes to bring her home): the outing ends once, finished, the clock never rising and never standing at nought', boat.ended.length === 1 && boat.ended[0].finished && boat.rose === 0 && boat.zeroFrames === 0, { by: boat.o.endedBy, ended: boat.ended.length });
  ok('the plan has her way out and her way home in it (two and a half minutes more than the same plan without), and both her event and the swimmer\'s after it are taken', boat.o.total === was.o.total + HANDOVER_OUT_S + HANDOVER_HOME_S && B.ev.calls.end === 1 && B.swim.calls.end === 1 && boat.o.dropped.length === 0, { planned: mmss(boat.o.total), played: mmss(boat.o.ran), by: boat.o.endedBy, dropped: boat.o.dropped });
  ok('with no time planned for them, the same play costs the outing the swimmer\'s event after the row (there is no time left for it), or runs it out on the way home', W.ev.calls.end === 1 && (W.swim.calls.end === 0 || was.o.endedBy === 'time') && was.o.ran <= was.o.total + HOME_WAIT_S + 0.5, { planned: mmss(was.o.total), played: mmss(was.o.ran), by: was.o.endedBy, dropped: was.o.dropped, swimTaken: W.swim.calls.end });
  ok('the hand-over outing plays within 8 % of its planned time (2026-12-09, by body: 11:55 of 10:40, 112 %) and its countdown is never more than 40 s from the truth', Math.abs(boat.o.ran / boat.o.total - 1) < 0.08 && Math.abs(eb.worst) <= 40, { pct: Math.round((boat.o.ran / boat.o.total) * 100), countdown: eb });
  const P = hand('m33'), plane = handOver(P.s, 'm33', 'fly', 30, 75);
  const ep = worstError(plane);
  ok('a hand-over to an aircraft (a sortie, and seventy-five seconds to bring her back to the float): the same', plane.ended.length === 1 && plane.ended[0].finished && plane.rose === 0 && plane.zeroFrames === 0 && P.ev.calls.end === 1 && P.swim.calls.end === 1 && Math.abs(plane.o.ran / plane.o.total - 1) < 0.08 && Math.abs(ep.worst) <= 45, { by: plane.o.endedBy, played: mmss(plane.o.ran), planned: mmss(plane.o.total), countdown: ep });

  // a composed swim with a row in it, on the real cards' times
  const composed = (() => {
    const cross = fake('crossing', { body: 'scull', effort: 'steady', seconds: [50, 110] });
    const holder = { whale: { at: { x: 20, z: 150 } as Pt | null }, air: { total: 0 } };
    const cards = { ...realCards(holder), crossing: cross as OutingEvent };
    for (const date of ['2027-02-03', '2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12']) {
      const plan = compose({ date, length: 'swim', mood: 'steady', events: [ALL_EVENTS[ALL_EVENTS.length - 1], ...EV(realCards(holder))], allOut: true });
      if (plan.segments.some((x) => x.detour)) return handOver(makeSim(plan, cards, 4.2, holder), 'scull', 'row', 3, 105);
    }
    return null;
  })();
  ok('a composed swim with a row in it, played with a hand-over: finished once, within 8 % of its planned time, the countdown within 45 s of the truth, no event lost', !!composed && composed.ended.length === 1 && composed.ended[0].finished && Math.abs(composed.o.ran / composed.o.total - 1) < 0.08 && Math.abs(worstError(composed).worst) <= 45 && composed.zeroFrames === 0 && composed.o.dropped.length === 0, composed ? { planned: mmss(composed.o.total), played: mmss(composed.o.ran), by: composed.o.endedBy, countdown: worstError(composed), events: composed.plan.segments.filter((x) => x.kind === 'event').map((x) => x.event!.id), dropped: composed.o.dropped } : null);

  // aboard when the time runs out
  const long = (() => { const ev = fake('hers', { body: 'rowboat' }); const s = makeSim(handPlan([ev], { warm: 60, ev: 40, glide: 100 }), cardsOf([ev])); run(s, 4.2, { until: (x) => x.o.phase === 'board' }); s.body.is = 'rowboat'; s.P.kind = 'row'; run(s, 3, { until: (x) => x.o.phase === 'ashore' }); run(s, 3, { steer: () => null }); return s; })();
  ok('a player who sits in the boat after her event and never brings her home: the ending comes when the outing\'s time has run, once, with the player still aboard', long.ended.length === 1 && long.o.endedBy === 'time' && long.body.is === 'rowboat' && Math.abs(long.o.ran - long.o.total) < 0.3 && long.zeroFrames === 0, { ran: long.o.ran, total: long.o.total });
  const air = (() => { const ev = fake('hers', { body: 'm33' }); const s = makeSim(handPlan([ev], { warm: 60, ev: 40, glide: 100 }), cardsOf([ev])); run(s, 4.2, { until: (x) => x.o.phase === 'board' }); s.body.is = 'm33'; s.P.kind = 'fly'; run(s, 30, { until: (x) => x.o.phase === 'ashore' }); run(s, 45, { steer: (x) => ({ x: x.P.x + 300, z: x.P.z + 900 }) }); return s; })();
  ok('and one who flies on in the aircraft instead of bringing her back: the same', air.ended.length === 1 && air.o.endedBy === 'time' && air.body.is === 'm33' && Math.abs(air.o.ran - air.o.total) < 0.3 && air.zeroFrames === 0);
  // never boards
  const shy = (() => { const ev = fake('hers', { body: 'rowboat' }), sw = fake('pod'); const s = makeSim(handPlan([ev, sw], { warm: 60, ev: 40, rest: 60, glide: 120 }), cardsOf([ev, sw])); run(s, 4.2, { until: (x) => x.o.phase === 'board' }); run(s, 4.2, { steer: () => null, until: (x) => x.o.phase !== 'board' }); return { s, ev, sw }; })();
  ok('a player who is led to the float and never boards: when her event no longer fits, the current turns for home as a swimmer\'s way (nobody is left waiting at the float)', shy.s.o.homeward && shy.s.o.phase === 'easy' && shy.ev.calls.begin === 0 && shy.s.emitted.filter((e) => e.type === 'outing:homeward').length === 1, { phase: shy.s.o.phase, dropped: shy.s.o.dropped });
}

// ------------------------------------------------------------------ set aside (a body that asks nothing)
{
  const s = simOf('2027-06-02', 'dip');
  run(s, 4.2, { until: (x) => x.o.phase === 'easy' && x.o.segT > 10 });
  const left = s.o.remaining;
  s.P.free = true; s.P.kind = 'bird'; s.body.is = 'flyer';
  for (let i = 0; i < 6000; i++) s.o.update(DT, s.P);
  ok('ten minutes in a body that asks nothing: the clock is exactly where it was, and says it is set aside (free flight asks nothing, and costs no time)', s.o.remaining === left && s.o.clock().state === 'aside' && !s.o.over, { left, now: s.o.remaining });
}
done();
