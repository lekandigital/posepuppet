// The outing's clock (src/arcade/director/Outing.ts): what is left is the plan's time less what has
// gone by, it never rises, it waits with the player, and it is never left standing at nought. And
// THE TIMEOUT RULE: the clock can only run out on the way home, and when it does the ending comes,
// at once and once. Driven by a simulated player on the real bay's recorded depths.
//   npx tsx test/arcade/current/clock.ts
//
// What this is evidence of: the rule, by a synthetic swimmer who is told where the light leads. Not
// that a person finds the countdown fair, and not the interface's drawing of it (07's).
import { ok, done } from '../_t';
import { Bay, RouteLayer, dist, heading, type Leg, type Pt } from '../../../src/arcade/director/bay';
import { compose, forCraft, segmentSeconds, HANDOVER_OUT_S, HANDOVER_HOME_S, type EventChoice, type Length, type OutingPlan, type Segment } from '../../../src/arcade/director/compose';
import { Outing, ARRIVE_EARLY_S, HOME_STILL_S, type OutingHooks } from '../../../src/arcade/director/Outing';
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
  let worstEnd = 0, worstRose = 0, zeros = 0, trims = 0;
  for (const date of ['2027-01-09', '2027-06-02', '2027-10-30']) for (const length of ['dip', 'swim', 'voyage'] as Length[]) for (const v of [3.3, 4.2, 5.2, 8]) {
    // (a first outing: the route is laid for 4.2 m/s whatever the player swims; a later one: their own pace is carried)
    for (const carried of [false, true]) {
      const sim = run(simOf(date, length, carried ? v : 4.2), v);
      const o = sim.o, tag = `${date} ${length} ${v} m/s ${carried ? 'pace carried' : 'first'}`;
      const p = o.ran / o.total, e = worstError(sim);
      pct[v > 6 ? 'quick' : carried ? 'carried' : 'first'].push(p);
      err[v > 6 ? 'quick' : 'persona'].push(Math.abs(e.worst));
      if (sim.ended.length !== 1 || !sim.ended[0].finished) bad.push(`${tag}: ended ${JSON.stringify(sim.ended)}`);
      if (o.endedBy !== 'arrived') bad.push(`${tag}: ended by ${o.endedBy} with ${o.endedWith} s left`);
      worstEnd = Math.max(worstEnd, o.endedWith);
      worstRose = Math.max(worstRose, sim.rose);
      zeros += sim.zeroFrames;
      trims = Math.max(trims, v > 6 ? 0 : o.homeTrim);
      if (v === 5.2 && !carried) rows.push(`${date} ${length}: ${mmss(o.ran)} of ${mmss(o.total)} (${Math.round(p * 100)} %); the countdown at worst ${e.worst} s from the truth, at the start ${e.atStart} s; ${o.endedWith} s on it at home`);
    }
  }
  const range = (xs: number[]): { least: number; most: number } => ({ least: Math.round(Math.min(...xs) * 100), most: Math.round(Math.max(...xs) * 100) });
  ok('every outing that is followed ends once, finished, by arriving home (72 outings: three dates, three lengths, four paces, first and later)', bad.length === 0, bad.slice(0, 4));
  ok('what is left never rises', worstRose === 0, { worstRose });
  ok('and is never nought while the outing is still going', zeros === 0, { zeros });
  ok(`a player who follows arrives home with no more than eight seconds on the clock (the way home is laid to arrive ${ARRIVE_EARLY_S} s before it runs out)`, worstEnd <= 8, { worstEnd });
  // (2026-12-09, by body: a first swim played 83 to 90 % of its planned time: the route was laid for a pace the player then beat,
  // and nothing gave the time back. So the countdown, had there been one, was up to a minute and three quarters out at the start.)
  // (the figures below are what this synthetic swimmer measures, kept as a guard against getting worse: a swimmer at one
  // constant speed, who does not quicken for the steady middle the route is laid for. They are not a promise to a person.)
  ok('a first outing plays 88 to 110 % of its planned time at the personas\' paces (3.3 to 5.2 m/s)', range(pct.first).least >= 88 && range(pct.first).most <= 110, { first: range(pct.first), rows });
  ok('and a later one, laid for the player\'s own pace, 90 to 110 %', range(pct.carried).least >= 90 && range(pct.carried).most <= 110, range(pct.carried));
  ok('the countdown is never more than 50 s from the truth at those paces (what it read each second against what was really left); the median outing\'s worst is under 20 s', Math.max(...err.persona) <= 50 && err.persona.slice().sort((a, b) => a - b)[Math.floor(err.persona.length / 2)] < 20, { worst: Math.max(...err.persona), median: err.persona.slice().sort((a, b) => a - b)[Math.floor(err.persona.length / 2)], longestWayHomeTrimmed: trims });
  // (a swimmer at 8 m/s outruns the bay: no way home is long enough for the time left. The outing is shorter than its plan, and the clock says so when the way home is laid)
  ok('a swimmer at a burst\'s pace throughout (8 m/s) plays less of the plan (the bay has no way long enough); the clock still ends near nought at home', range(pct.quick).most <= 105 && worstEnd <= 8, { played: range(pct.quick), countdownWorst: Math.max(...err.quick) });
}

// ------------------------------------------------------------------ it waits with the player
{
  const sim = simOf('2027-06-02', 'swim');
  run(sim, 4.2, { until: (s) => s.o.phase === 'easy' && s.o.i === 0 && s.o.segT > 20 });
  const at = sim.o.remaining;
  run(sim, 4.2, { maxT: 900, steer: () => null });
  const warm = sim.plan.segments[0].seconds;
  ok('a player who stops in the warm-up for a quarter of an hour: the clock runs to the end of the warm-up\'s own time and waits there', !sim.o.over && sim.o.phase === 'easy' && sim.o.i === 0 && Math.abs(sim.o.remaining - (sim.o.total - warm)) < 0.2 && at > sim.o.remaining && sim.o.clock().state === 'waiting', { remaining: sim.o.remaining, total: sim.o.total, warm, state: sim.o.clock().state });
  const stood = sim.o.remaining;
  run(sim, 4.2, { until: (s) => s.o.i > 0 || s.o.phase !== 'easy' });
  ok('nothing rose while it waited; when they swim on it runs again (they are making way), from where it stood', sim.rose === 0 && sim.o.remaining <= stood && sim.o.remaining > stood - 90, { stood, now: sim.o.remaining });
  run(sim, 4.2);
  ok('and the outing still ends by arriving home, with the clock near nought', sim.o.endedBy === 'arrived' && sim.o.endedWith <= 8 && sim.zeroFrames === 0, { by: sim.o.endedBy, left: sim.o.endedWith, ran: Math.round(sim.o.ran), total: sim.o.total });

  // at an open gate: it stands
  const one = fake('one');
  const g = makeSim(handPlan([one]), cardsOf([one]));
  run(g, 4.2, { until: (s) => s.o.phase === 'gate' && s.o.gateOpen });
  run(g, 4.2, { maxT: 30, steer: () => null });
  const r0 = g.o.remaining;
  run(g, 4.2, { maxT: 900, steer: () => null });
  ok('a swimmer who stops short of an open gate for a quarter of an hour: the clock has not moved, and the offer stands', g.o.phase === 'gate' && g.o.gateOpen && g.o.remaining === r0 && g.o.clock().state === 'waiting' && one.calls.begin === 0, { r0, now: g.o.remaining });
  ok('update with no time passed (the bay held by a card) changes nothing', (() => { const b = g.o.remaining, ran = g.o.ran; for (let i = 0; i < 50; i++) g.o.update(0, g.P); return g.o.remaining === b && g.o.ran === ran; })());
}

// ------------------------------------------------------------------ events not taken, left, and over early
{
  const a = fake('one'), b = fake('two');
  const plan = handPlan([a, b]);
  // passed by: its time comes off at once
  const d = makeSim(plan, cardsOf([a, b]));
  run(d, 4.2, { until: (s) => s.o.phase === 'gate' && s.o.gateOpen });
  const before = d.o.remaining;
  // (out to one side of the gate, short of its line, then on past its post)
  let aside = false;
  run(d, 4.2, { steer: (s) => { if (s.o.phase !== 'gate' || !s.o.gate) return 'default'; const gt = s.o.gate, fx = Math.sin(gt.psi), fz = Math.cos(gt.psi); const side = { x: gt.x + fz * 11 - fx * 7, z: gt.z - fx * 11 - fz * 7 }; if (!aside && dist(s.P, side) < 0.5) aside = true; return aside ? { x: gt.x + fz * 11 + fx * 40, z: gt.z - fx * 11 + fz * 40 } : side; }, until: (s) => s.o.declined > 0 });
  ok('an event that is passed by takes its whole time off the clock at once (thirty seconds)', d.o.declined === 1 && a.calls.begin === 0 && before - d.o.remaining >= 29 && before - d.o.remaining < 36, { before, after: d.o.remaining });
  run(d, 4.2);
  ok('and the outing that is left still ends at home near nought', d.o.endedBy === 'arrived' && d.o.endedWith <= 8 && d.rose === 0 && d.zeroFrames === 0, { by: d.o.endedBy, left: d.o.endedWith });

  // left in the middle: what was left of it comes off
  const a2 = fake('one'), b2 = fake('two');
  const l = makeSim(handPlan([a2, b2], { ev: 60 }), cardsOf([a2, b2]));
  run(l, 4.2, { until: (s) => s.o.phase === 'event' && !!s.o.run && s.o.run.t > 10 });
  const remIn = l.o.remaining;
  run(l, 6, { steer: (s) => ({ x: s.P.x - 400, z: s.P.z }), until: (s) => s.o.phase !== 'event' });
  ok('an event that is left gives up what was left of its time at once (sixty seconds, left after about twenty)', a2.calls.abandon === 1 && remIn - l.o.remaining > 30 && remIn - l.o.remaining < 52, { remIn, after: l.o.remaining });

  // over early: nothing comes off; the next easy stretch is laid longer
  let doneAt = 0;
  const early = fake('one', { done: () => doneAt > 0 && e.o.run !== null && e.o.run.t >= doneAt }), after = fake('two');
  const e: Sim = makeSim(handPlan([early, after], { ev: 40 }), cardsOf([early, after]));
  doneAt = 28;
  run(e, 4.2, { until: (s) => s.o.phase === 'easy' && s.o.i === 2 });
  const jumped = e.jumps.filter((j) => j.by > 1);
  const st = e.o.stretched.find((x) => x.i === 2);
  ok('an event that is over early (28 s of 40) takes nothing off the clock', jumped.length === 0, jumped);
  ok('the twelve seconds go to the rest after it, which is laid that much longer', !!st && st.ahead >= 11 && st.ahead <= 14 && st.k > 1.2, st);
  run(e, 4.2);
  ok('and that outing plays its planned time (within a twentieth)', Math.abs(e.o.ran - e.o.total) < e.o.total * 0.05 + 4 && e.o.endedBy === 'arrived' && e.o.endedWith <= 8, { ran: Math.round(e.o.ran), total: e.o.total, left: e.o.endedWith });
}

// ------------------------------------------------------------------ THE TIMEOUT RULE: the way home
{
  const one = fake('one');
  const mk = (): Sim => { const s = makeSim(handPlan([fake('one')], { glide: 120 }), cardsOf([one])); run(s, 4.2, { until: (x) => x.o.homeward && x.o.segT > 20 }); return s; };

  // stops: the clock runs out and the ending comes, at once
  const stop = mk();
  const left = stop.o.remaining, t0 = stop.t;
  run(stop, 4.2, { steer: () => null });
  const waited = stop.t - t0;
  ok('a player who stops on the way home is brought the ending when the clock runs out: after what was left on it, and no more than three seconds', stop.o.endedBy === 'time' && stop.ended.length === 1 && stop.ended[0].finished && waited >= left - 0.2 && waited <= left + HOME_STILL_S + 0.3, { left, waited: Math.round(waited * 10) / 10 });
  ok('it was never left standing at nought (until 2026-12-24: up to 109 s there, with a two-minute glide)', stop.zeroFrames === 0 && stop.o.remaining === 0 && stop.o.clock().remainingSec === 0 && stop.o.clock().state === 'ended');

  // strays: the same
  const stray = mk();
  const left2 = stray.o.remaining, t2 = stray.t;
  run(stray, 4.2, { steer: (s) => ({ x: s.P.x - 500, z: s.P.z + 500 }) });
  ok('one who swims off somewhere else instead is brought it too, by the clock', stray.o.endedBy === 'time' && stray.t - t2 <= left2 + HOME_STILL_S + 0.3 && stray.zeroFrames === 0, { left: left2, waited: Math.round((stray.t - t2) * 10) / 10 });

  // comes slowly: the clock waits, and arriving ends it
  const slow = mk();
  run(slow, 1.6);
  ok('one who comes home slowly (1.6 m/s where the way was laid for 4.2) arrives: the clock holds for them, never reads nought, and it is arriving that ends the outing', slow.o.endedBy === 'arrived' && slow.zeroFrames === 0 && slow.rose === 0 && slow.o.endedWith <= 6 && slow.stoodS > 20, { by: slow.o.endedBy, left: slow.o.endedWith, stood: Math.round(slow.stoodS), ran: Math.round(slow.o.ran), total: slow.o.total });

  // stops, then comes on again before it runs out
  const pause = mk();
  run(pause, 4.2, { maxT: 15, steer: () => null });
  run(pause, 4.2);
  ok('one who stops for fifteen seconds and then comes on still ends by arriving or by the clock, once, never at nought', pause.ended.length === 1 && pause.zeroFrames === 0 && (pause.o.endedBy === 'arrived' || pause.o.endedBy === 'time'), { by: pause.o.endedBy, left: pause.o.endedWith });

  // the exact frame
  const z = mk();
  run(z, 4.2, { steer: () => null, until: (s) => s.o.remaining <= DT * 1.01 });
  const justBefore = { rem: z.o.remaining, over: z.o.over };
  z.o.update(DT, z.P);
  const atZero = { rem: z.o.remaining, over: z.o.over, n: z.ended.length };
  z.o.update(DT, z.P); z.o.finishNow(); z.o.update(DT, z.P);
  ok('at exact nought: the frame before, a tenth of a second is left and the outing is going; on the frame it reaches nought the outing is over; frames and a Finish after that change nothing', !justBefore.over && justBefore.rem > 0 && atZero.over && atZero.rem === 0 && atZero.n === 1 && z.ended.length === 1 && z.o.endedBy === 'time', { justBefore, atZero, endings: z.ended.length });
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
    run(s, speedOut, { until: (x) => x.o.phase === 'event' });
    run(s, speedOut, { until: (x) => x.o.phase !== 'event' });
    run(s, speedOut, { maxT: homeS, steer: () => ({ x: 30, z: 5 }) });
    s.body.is = 'dolphin'; s.P.kind = 'swim';
    return run(s, 4.2);
  };
  const hand = (craft: string, o: { noDetour?: boolean } = {}): Sim => { const ev = fake('hers', { body: craft }), swim = fake('pod'); return makeSim(handPlan([ev, swim], { warm: 90, ev: 40, rest: 60, glide: 120, ...o }), cardsOf([ev, swim])); };

  // BEFORE (the plan as it was until 2026-12-24: no time in it for the way out or the way home)
  const was = handOver(hand('rowboat', { noDetour: true }), 'rowboat', 'row', 3, 120);
  // AFTER
  const boat = handOver(hand('rowboat'), 'rowboat', 'row', 3, 120);
  const eb = worstError(boat), ew = worstError(was);
  ok('a hand-over to a rowed boat (twenty seconds to board, two minutes to bring her home): the outing ends once, at home, by arriving', boat.ended.length === 1 && boat.ended[0].finished && boat.o.endedBy === 'arrived' && boat.rose === 0 && boat.zeroFrames === 0, { by: boat.o.endedBy, ended: boat.ended.length });
  ok('the plan has her way out and her way home in it, and the outing plays within 6 % of its planned time (with none planned: 114 %, on the same play)', boat.o.total === was.o.total + HANDOVER_OUT_S + HANDOVER_HOME_S && Math.abs(boat.o.ran / boat.o.total - 1) < 0.06 && was.o.ran / was.o.total > 1.1, { planned: mmss(boat.o.total), played: mmss(boat.o.ran), pct: Math.round((boat.o.ran / boat.o.total) * 100), unplanned: { planned: mmss(was.o.total), played: mmss(was.o.ran), pct: Math.round((was.o.ran / was.o.total) * 100) } });
  ok('through that hand-over the countdown is never more than 35 s from the truth, and reads too much, not too little (with none planned it read 49 s too little from the start: the outing was that much longer than it said)', Math.abs(eb.worst) <= 35 && ew.worst <= -45, { planned: eb, unplanned: ew, stoodS: Math.round(boat.stoodS), borrowed: Math.round(boat.o.borrowed) });
  const plane = handOver(hand('m33'), 'm33', 'fly', 30, 75);
  const ep = worstError(plane);
  ok('a hand-over to an aircraft (a sortie, and seventy-five seconds to bring her back to the float): the same', plane.ended.length === 1 && plane.o.endedBy === 'arrived' && plane.rose === 0 && plane.zeroFrames === 0 && Math.abs(plane.o.ran / plane.o.total - 1) < 0.1 && Math.abs(ep.worst) <= 45, { by: plane.o.endedBy, played: mmss(plane.o.ran), planned: mmss(plane.o.total), countdown: ep });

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
  ok('a composed swim with a row in it, played with a hand-over: ends at home by arriving, within 8 % of its planned time, the countdown within 45 s of the truth', !!composed && composed.o.endedBy === 'arrived' && Math.abs(composed.o.ran / composed.o.total - 1) < 0.08 && Math.abs(worstError(composed).worst) <= 45 && composed.zeroFrames === 0, composed ? { planned: mmss(composed.o.total), played: mmss(composed.o.ran), countdown: worstError(composed), events: composed.plan.segments.filter((x) => x.kind === 'event').map((x) => x.event!.id) } : null);

  // a very long time away: the clock waits once the easy time is spent; nothing ends while she is out
  const long = (() => { const ev = fake('hers', { body: 'rowboat' }); const s = makeSim(handPlan([ev], { warm: 60, ev: 40, glide: 100 }), cardsOf([ev])); run(s, 4.2, { until: (x) => x.o.phase === 'board' }); s.body.is = 'rowboat'; s.P.kind = 'row'; run(s, 3, { until: (x) => x.o.phase === 'ashore' }); run(s, 3, { maxT: 900, steer: () => null }); return s; })();
  ok('a player who sits in the boat for a quarter of an hour: nothing ends, the clock is waiting with a way home still on it', !long.o.over && long.o.phase === 'ashore' && long.o.clock().state === 'waiting' && long.o.remaining >= 100 * 0.45 && long.zeroFrames === 0, { remaining: long.o.remaining, state: long.o.clock().state });
  long.body.is = 'dolphin'; long.P.kind = 'swim';
  run(long, 4.2);
  ok('and when they step off, the way home is laid for what is left and reached', long.o.endedBy === 'arrived' && long.zeroFrames === 0, { by: long.o.endedBy, left: long.o.endedWith });
}

// ------------------------------------------------------------------ set aside (a body that asks nothing)
{
  const s = simOf('2027-06-02', 'dip');
  run(s, 4.2, { until: (x) => x.o.phase === 'easy' && x.o.segT > 10 });
  const left = s.o.remaining;
  s.P.free = true; s.P.kind = 'bird'; s.body.is = 'flyer';
  for (let i = 0; i < 6000; i++) s.o.update(DT, s.P);
  ok('ten minutes in a body that asks nothing: the clock is exactly where it was, and says it is set aside', s.o.remaining === left && s.o.clock().state === 'aside' && !s.o.over, { left, now: s.o.remaining });
}
done();
