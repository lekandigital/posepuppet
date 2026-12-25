// An outing in play (src/arcade/director/Outing.ts), driven by a simulated player on the real
// bay's recorded depths: gates accepted and passed, a rest as long as its event, a current that
// waits, a finish that always comes, bodies changed at the float.
//   npx tsx test/arcade/current/outing.ts
import { ok, done } from '../_t';
import { Bay, RouteLayer, dist, heading, lineLength, pointAlong, type Leg, type Pt } from '../../../src/arcade/director/bay';
import { compose, type EventChoice, type Length, type OutingPlan, type Segment } from '../../../src/arcade/director/compose';
import { Outing, GATE_SIGHT_M, type OutingHooks, type OutingPhase } from '../../../src/arcade/director/Outing';
import { choiceOf, courseNeeds, type OutingContext, type OutingEvent, type PlayerNow } from '../../../src/arcade/director/events';
import { againstTheTide, escort, narrows, podRun } from '../../../src/arcade/events/current/pace';
import { breachLineStandIn, deepHoldStandIn, porpoiseSprintStandIn } from '../../../src/arcade/events/current/standins';
import { Markers } from '../../../src/arcade/kernel/markers';
import { mulberry32 } from '../../../src/arcade/kernel/clock';
import type { Kernel } from '../../../src/arcade/kernel';
import type { Mark } from '../../../src/arcade/progress/marks';
import { bayWater } from './fixtures/_h';

const water = bayWater();
const bay = new Bay(water);
const DT = 0.1;
const SPAWN: Pt = { x: 0, z: 66 };

interface Sim {
  outing: Outing;
  plan: OutingPlan;
  P: PlayerNow;
  emitted: { type: string; data: Record<string, unknown>; t: number }[];
  ended: boolean[];
  results: { id: string; number: number; mark: Mark; seconds: number; finished: boolean }[];
  body: { is: string };
  whale: { at: Pt | null };
  said: Set<string>;
  air: { total: number };
  t: number;
  phases: Set<OutingPhase>;
  linesNull: Set<string>;
}

/** a card that runs for its time and counts the calls made to it */
function fake(id: string, o: Partial<OutingEvent> = {}): OutingEvent & { calls: { begin: number; end: number; abandon: number; update: number } } {
  const calls = { begin: 0, end: 0, abandon: 0, update: 0 };
  let t = 0;
  return {
    id, body: 'dolphin', name: id, effort: 'steady', seconds: [20, 60], usesLegs: true, unit: 's',
    begin() { calls.begin++; t = 0; }, update(dt) { calls.update++; t += dt; }, number: () => Math.floor(t), end() { calls.end++; return 2; }, abandon() { calls.abandon++; },
    ...o, calls,
  };
}

/** the real cards (fresh ones for each outing), with a humpback that stays where she is put */
function realCards(sim: { whale: { at: Pt | null }; air: { total: number } }): Record<string, OutingEvent> {
  const e = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  e.bind(() => sim.whale.at);
  const list: OutingEvent[] = [podRun(), againstTheTide(), e, narrows(), breachLineStandIn(() => sim.air.total), deepHoldStandIn(), porpoiseSprintStandIn()];
  return Object.fromEntries(list.map((c) => [c.id, c]));
}

function makeSim(plan: OutingPlan, cards: Record<string, OutingEvent>, o: { pace?: number; shared?: Partial<Sim> } = {}): Sim {
  const sim = {
    plan, P: { x: SPAWN.x, y: -1.5, z: SPAWN.z, kind: 'swim', speed: 0, yaw: Math.PI, depth: 1.5, airborne: false } as PlayerNow,
    emitted: [], ended: [], results: [], body: { is: 'dolphin' }, whale: { at: { x: 20, z: 150 } as Pt | null }, said: new Set<string>(), air: { total: 0 }, t: 0,
    phases: new Set<OutingPhase>(), linesNull: new Set<string>(), ...(o.shared ?? {}),
  } as unknown as Sim;
  const kernel = { markers: new Markers() } as unknown as Kernel;
  const layer = new RouteLayer(bay, { plan, start: SPAWN, hour: 16.4, rnd: mulberry32((plan.seed ^ 0x77) >>> 0), needs: (id, sec) => { const c = cards[id]; return c ? courseNeeds(c, sec, 4.2) : {}; } });
  const hooks: OutingHooks = {
    card: (id) => cards[id] ?? null,
    context(ev: OutingEvent, seg: Segment, leg: Leg): OutingContext {
      const site = leg.gate ?? { x: leg.pts[0].x, z: leg.pts[0].z, psi: 0 };
      return {
        random: mulberry32(1), player: () => ({ x: sim.P.x, y: sim.P.y, z: sim.P.z, kind: sim.P.kind, speed: sim.P.speed }), calibration: null,
        seconds: seg.seconds, site, course: leg.course ? leg.pts : [{ x: site.x, z: site.z }, { x: site.x + Math.sin(site.psi), z: site.z + Math.cos(site.psi) }],
        par: null, marks: null, markFor: () => 1, pace: 4.2, now: () => sim.P, kernel, luma: null, pod: [],
        whale: () => (sim.whale.at ? { x: sim.whale.at.x, y: -3, z: sim.whale.at.z, yaw: 0, speed: 0 } : null), depthAt: water.depthAt,
      };
    },
    body: () => sim.body.is,
    alongside: () => ({ x: 27, z: 5 }),
    ashore: () => ({ x: 30, z: 5 }),
    result(ev, _seg, number, mark, seconds, finished) { const m = (finished ? Math.max(1, mark) : 0) as Mark; sim.results.push({ id: ev.id, number, mark: m, seconds, finished }); return m; },
    emit: (type, data) => { sim.emitted.push({ type, data, t: sim.t }); },
    ended: (finished) => { sim.ended.push(finished); },
    cardSaid: (type, id) => sim.said.has(`${type}|${id}`),
  };
  sim.outing = new Outing(plan, layer, hooks, o.pace ?? 4.2);
  sim.outing.facing = Math.PI;
  sim.outing.offer(SPAWN);
  return sim;
}

type Steer = (sim: Sim) => Pt | null | 'default';

/** where a player who follows the current steers */
function follow(sim: Sim, waitAtGate = true): Pt | null {
  const o = sim.outing, here: Pt = { x: sim.P.x, z: sim.P.z };
  if (o.phase === 'gate' && o.gate) {
    const g = o.gate, fx = Math.sin(g.psi), fz = Math.cos(g.psi);
    const ahead = (here.x - g.x) * fx + (here.z - g.z) * fz;
    const card = sim.outing.plan.segments[o.i].event!;
    const near = (sim as unknown as { cards: Record<string, OutingEvent> }).cards?.[card.id]?.accept === 'near';
    if (near) return { x: g.x, z: g.z };
    // wait a few metres short of a gate that is not open yet; then through its middle and on
    if (!o.gateOpen && waitAtGate) { const stop = { x: g.x - fx * 7, z: g.z - fz * 7 }; return dist(here, stop) < 0.6 ? null : stop; }
    if (ahead < -1.5) { const mid = { x: g.x - fx * 1.5, z: g.z - fz * 1.5 }; return Math.abs((here.x - g.x) * fz - (here.z - g.z) * fx) > 2 ? mid : { x: g.x + fx * 25, z: g.z + fz * 25 }; }
    return { x: g.x + fx * 25, z: g.z + fz * 25 };
  }
  const line = o.line(here);
  if (!line || line.length < 2) return null;
  return dist(here, line[1]) < 1 && line.length > 2 ? line[2] : line[1];
}

/** step the outing with a player who swims at `speed` (toward where `steer` says, or follows the current) */
function run(sim: Sim, speed: number, o: { maxT?: number; steer?: Steer; until?: (s: Sim) => boolean; each?: (s: Sim) => void } = {}): Sim {
  const out = sim.outing;
  if (!out.started) out.begin({ x: sim.P.x, z: sim.P.z });
  const maxT = sim.t + (o.maxT ?? 6000);
  while (!out.over && sim.t < maxT) {
    if (o.until && o.until(sim)) break;
    const custom = o.steer ? o.steer(sim) : 'default';
    const target = custom === 'default' ? follow(sim) : custom;
    const P = sim.P;
    let moved = 0;
    if (target) {
      const d = dist(P, target);
      if (d > 1e-6) { const step = Math.min(d, speed * DT); P.yaw = heading(P, target); P.x += ((target.x - P.x) / d) * step; P.z += ((target.z - P.z) / d) * step; moved = step; }
    }
    P.speed = moved / DT;
    // what the body does in the events that ask something of it
    const r = out.run;
    P.depth = r && r.ev.id === 'deep-hold' ? 6.5 : 1.5; P.y = -P.depth;
    if (r && r.ev.id === 'breach-line') sim.air.total += 0.012;
    sim.phases.add(out.phase);
    if (out.line({ x: P.x, z: P.z }) === null) sim.linesNull.add(out.phase + (r ? `:${r.ev.id}` : ''));
    out.update(DT, P);
    sim.t += DT;
    if (o.each) o.each(sim);
  }
  return sim;
}

const planOf = (date: string, length: Length, events: EventChoice[], extra: Partial<Parameters<typeof compose>[0]> = {}): OutingPlan => compose({ date, length, mood: 'steady', events, allOut: true, ...extra });
const simOf = (date: string, length: Length, o: { pace?: number } = {}): Sim => {
  const holder = { whale: { at: { x: 20, z: 150 } as Pt | null }, air: { total: 0 } };
  const cards = realCards(holder);
  const sim = makeSim(planOf(date, length, Object.values(cards).map(choiceOf)), cards, { pace: o.pace, shared: holder });
  (sim as unknown as { cards: unknown }).cards = cards;
  return sim;
};
const evRows = (s: Sim) => s.outing.actual.filter((r) => r.kind === 'event');
const restsHeld = (s: Sim): boolean => evRows(s).filter((r) => r.outcome === 'done').every((r) => (r.restBefore ?? 0) >= (r.restNeeded ?? 0) - 0.11);
const types = (s: Sim): string[] => s.emitted.map((e) => e.type);

/** the way home of a plan written by hand: two minutes, as a swim's is (an outing lasts its plan's time since 2026-12-25: clock.ts) */
const GLIDE_S = 120;
/** a plan written by hand: warm, then the events given with a rest after each, the last rest a glide */
function handPlan(events: OutingEvent[], seconds = 20, peak = 0): OutingPlan {
  const segments: Segment[] = [{ kind: 'warm', seconds: 15, effort: 'easy' }];
  let peakIndex = -1;
  events.forEach((c, i) => {
    if (i === peak) peakIndex = segments.length;
    segments.push({ kind: 'event', seconds, effort: c.effort, event: choiceOf(c), peak: i === peak || undefined });
    segments.push({ kind: i === events.length - 1 ? 'glide' : 'rest', seconds: i === events.length - 1 ? GLIDE_S : 25, effort: 'easy' });
  });
  if (!events.length) segments.push({ kind: 'glide', seconds: GLIDE_S, effort: 'easy' });
  return { date: '2027-05-05', nth: 0, seed: 12345, length: 'dip', mood: 'steady', segments, peakIndex, totalSec: segments.reduce((s, x) => s + x.seconds, 0), eased: 0, welcomeBack: false, first: false, explicit: { length: false, mood: false }, offer: null, skill: null, notes: [] };
}
const cardsOf = (list: OutingEvent[]): Record<string, OutingEvent> => Object.fromEntries(list.map((c) => [c.id, c]));

// ------------------------------------------------------------------ starting
{
  const sim = simOf('2027-01-09', 'dip');
  ok('before the player sets off the current is laid and waiting, and its clock has not started', sim.outing.phase === 'offered' && !sim.outing.started && !!sim.outing.legs[0] && sim.outing.t === 0 && (sim.outing.line(SPAWN)?.length ?? 0) >= 2);
  sim.outing.begin(SPAWN);
  ok('setting off says so: outing:start, then the first segment (the warm-up)', types(sim).join() === 'outing:start,outing:segment' && sim.emitted[0].data.length === 'dip' && sim.emitted[0].data.date === '2027-01-09' && sim.emitted[1].data.name === 'warm' && sim.emitted[1].data.index === 0, sim.emitted);
  sim.outing.begin(SPAWN);
  ok('setting off twice is setting off once', types(sim).filter((t) => t === 'outing:start').length === 1);
  const auto = simOf('2027-01-09', 'dip');
  auto.P.z -= 6; auto.outing.update(DT, auto.P);
  ok('without being told, the clock starts when the player has moved five metres', auto.outing.started && types(auto)[0] === 'outing:start');
}

// ------------------------------------------------------------------ a player who follows the current: three lengths, several days
{
  const bad: string[] = [];
  const times: Record<string, number[]> = { dip: [], swim: [], voyage: [] };
  let outings = 0, eventsDone = 0, waits = 0;
  for (const date of ['2027-01-09', '2027-03-21', '2027-06-02', '2027-08-15', '2027-10-30', '2027-12-06']) for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    const sim = run(simOf(date, length), 4.2);
    outings++;
    const tag = `${date} ${length}`;
    const planned = sim.plan.segments.filter((s) => s.kind === 'event').length;
    const rows = evRows(sim), last = sim.outing.actual[sim.outing.actual.length - 1];
    if (sim.outing.phase !== 'ended' || sim.ended.join() !== 'true') bad.push(`${tag}: phase ${sim.outing.phase} at ${Math.round(sim.t)} s, ended ${sim.ended.join()} (segment ${sim.outing.i}, ${sim.outing.seg.kind}${sim.outing.seg.event ? ' ' + sim.outing.seg.event.id : ''})`);
    else {
      if (rows.length !== planned || rows.some((r) => !['done', 'skipped'].includes(r.outcome))) bad.push(`${tag}: ${rows.map((r) => `${r.event} ${r.outcome}`).join(', ')} for ${planned} planned`);
      if (!last || last.kind !== 'glide' || last.outcome !== 'done') bad.push(`${tag}: the last row is ${last?.kind} ${last?.outcome}`);
      if (!restsHeld(sim)) bad.push(`${tag}: a rest shorter than its event: ${rows.map((r) => `${r.restBefore}/${r.restNeeded}`).join(' ')}`);
      if (sim.results.length !== rows.filter((r) => r.outcome === 'done').length || sim.outing.results.length !== sim.results.length) bad.push(`${tag}: ${sim.results.length} results for ${rows.length} events`);
      if (sim.linesNull.has('easy') || sim.linesNull.has('gate')) bad.push(`${tag}: nothing to follow in ${[...sim.linesNull].join(', ')}`);
    }
    eventsDone += rows.filter((r) => r.outcome === 'done').length;
    waits = Math.max(waits, sim.outing.waitMax);
    times[length].push(Math.round(sim.outing.t));
  }
  ok(`a player who follows the current reaches the ending of every outing (${outings} outings: six days, three lengths), every event taken, the glide home last, every rest as long as its event`, bad.length === 0, bad.slice(0, 5));
  ok('and the events were really played', eventsDone >= outings * 2, { eventsDone, longestWaitAtAGate: Math.round(waits * 10) / 10, seconds: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, [Math.min(...v), Math.max(...v)]])) });
  const sim = run(simOf('2027-03-21', 'swim'), 4.2);
  const seq = types(sim);
  const offers = seq.filter((t) => t === 'event:offer').length, accepts = seq.filter((t) => t === 'event:accept').length, ends = sim.emitted.filter((e) => e.type === 'event:end');
  ok('every event is offered, accepted and ended once, in that order, and the peak and the glide are announced', offers === accepts && accepts === ends.length && accepts === evRows(sim).length && seq.filter((t) => t === 'outing:peak').length === 1 && seq.filter((t) => t === 'outing:glide').length === 1 && seq.indexOf('event:offer') < seq.indexOf('event:accept') && seq.indexOf('event:accept') < seq.indexOf('event:end'), { offers, accepts, ends: ends.length });
  ok('an event that runs is ticked twice a second', sim.emitted.filter((e) => e.type === 'event:tick').length >= evRows(sim).reduce((s, r) => s + r.seconds, 0) * 1.7);
  ok('the end of an event carries its number and a mark of at least low water', ends.every((e) => typeof e.data.number === 'number' && (e.data.mark as number) >= 1 && typeof e.data.unit === 'string'), ends.map((e) => e.data));
  const again = run(simOf('2027-03-21', 'swim'), 4.2);
  ok('the same day played the same way is the same outing, to the tenth of a second', JSON.stringify(again.outing.actual) === JSON.stringify(sim.outing.actual));
  ok('what happened is kept as rows that follow one another in time', sim.outing.actual.every((r, i, a) => i === 0 || r.at >= a[i - 1].at) && Math.abs(sim.outing.actual.reduce((s, r) => s + r.seconds, 0) - sim.outing.ran) < 1.5, { rows: sim.outing.actual.length, sum: Math.round(sim.outing.actual.reduce((s, r) => s + r.seconds, 0)), ran: Math.round(sim.outing.ran), clock: Math.round(sim.outing.t) });
  ok('while there is a current there is something to follow: in easy water, at a gate, and on a course', ['easy', 'gate', 'event'].every((p) => sim.phases.has(p as OutingPhase)) && !sim.linesNull.has('easy') && !sim.linesNull.has('gate') && !sim.linesNull.has('event:pod-run') && !sim.linesNull.has('event:against-the-tide') && !sim.linesNull.has('event:narrows'), [...sim.linesNull]);
  ok('and nothing once it is over', sim.outing.line({ x: sim.P.x, z: sim.P.z }) === null && sim.outing.over);
}

// ------------------------------------------------------------------ fast and slow
{
  const fastBad: string[] = [], slowBad: string[] = [], eagerBad: string[] = [];
  let waited = 0, early = 0;
  for (const date of ['2027-01-09', '2027-06-02', '2027-10-30']) for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    const fast = run(simOf(date, length), 8);
    if (fast.ended.join() !== 'true' || !restsHeld(fast)) fastBad.push(`${date} ${length}: ended ${fast.ended.join()} rests ${evRows(fast).map((r) => `${r.restBefore}/${r.restNeeded}`).join(' ')}`);
    waited += fast.outing.waitAll;
    // through a gate before it opens (not waiting short of it): still no event before its rest is up
    const eager = run(simOf(date, length), 8, { steer: (s) => follow(s, false) });
    if (!restsHeld(eager)) fastBad.push(`${date} ${length}: an eager player began an event early`);
    if (eager.ended.join() === 'true') early++;
    else eagerBad.push(`${date} ${length}: in ${eager.outing.phase} at segment ${eager.outing.i} (${eager.outing.seg.event?.id}), gate open ${eager.outing.gateOpen}, rest ${Math.round(eager.outing.restT)}/${Math.round(eager.outing.restNeed)}, ${eager.outing.gate ? `${Math.round(dist(eager.P, eager.outing.gate))} m from the gate` : 'no gate'}, t ${Math.round(eager.t)}`);
    const slow = run(simOf(date, length), 1.5, { maxT: 9000 });
    if (slow.ended.join() !== 'true' || !restsHeld(slow)) slowBad.push(`${date} ${length}: ended ${slow.ended.join()} after ${Math.round(slow.t)} s in ${slow.outing.phase}`);
  }
  // (until 2026-12-24 such a swimmer waited at closed gates: every stretch was laid for its written time, and they
  // had swum it in half. A stretch is now laid longer by what the outing is ahead of its plan: see clock.ts)
  ok('a fast swimmer (8 m/s) never begins an event before its rest is up, and hardly waits at a gate (under 30 s in nine outings)', fastBad.length === 0 && waited < 30, { fastBad: fastBad.slice(0, 3), secondsWaitedInAll: Math.round(waited), eagerOutingsEnded: early });
  ok('one who swims through a gate before it opens, and stays just beyond it, is taken to have said yes when it does', eagerBad.length === 0, eagerBad);
  ok('a slow swimmer (1.5 m/s) still reaches every ending', slowBad.length === 0, slowBad.slice(0, 3));
  const quick = run(simOf('2027-06-02', 'swim'), 6.5), gentle = run(simOf('2027-06-02', 'swim'), 2.5);
  ok('the pace it learns moves toward the player\'s own (from 4.2: up for a quick one, down for a gentle one)', quick.outing.pace > 4.6 && quick.outing.pace <= 6.5 && gentle.outing.pace < 3.8 && gentle.outing.pace >= 2.5 && quick.outing.paceFactor > gentle.outing.paceFactor, { quick: +quick.outing.pace.toFixed(2), gentle: +gentle.outing.pace.toFixed(2) });
}

// ------------------------------------------------------------------ a gate passed by
{
  const past: Steer = (s) => {
    const o = s.outing;
    if (o.phase !== 'gate' || !o.gate || !o.gateOpen) return 'default';
    const g = o.gate, fx = Math.sin(g.psi), fz = Math.cos(g.psi), side = g.width / 2 + 8; // (close by its post: further off than twelve metres from it is not passing the gate)
    const ahead = (s.P.x - g.x) * fx + (s.P.z - g.z) * fz, lat = (s.P.x - g.x) * fz - (s.P.z - g.z) * fx;
    // out to fourteen metres beyond the post first, then on past the gate
    const a = lat < side - 1 ? Math.min(ahead, -3) : 40;
    return { x: g.x + fz * side + fx * a, z: g.z - fx * side + fz * a };
  };
  const cards = cardsOf([fake('one'), fake('two'), fake('three')]);
  const sim = run(makeSim(handPlan(Object.values(cards)), cards), 4.2, { steer: past });
  const rows = evRows(sim);
  ok('swimming past a gate declines its event: said on the bus, counted, and the outing carries on to its ending', rows.length === 3 && rows.every((r) => r.outcome === 'declined' && r.seconds === 0) && sim.outing.declined === 3 && types(sim).filter((t) => t === 'event:decline').length === 3 && !types(sim).includes('event:accept') && sim.ended.join() === 'true', { rows: rows.map((r) => r.outcome), declined: sim.outing.declined, ended: sim.ended });
  ok('a declined event is never begun, costs nothing and records nothing', Object.values(cards).every((c) => (c as ReturnType<typeof fake>).calls.begin === 0 && (c as ReturnType<typeof fake>).calls.end === 0) && sim.results.length === 0);
  // decline the first, take the others
  const cards2 = cardsOf([fake('one'), fake('two'), fake('three')]);
  let n = 0, seen = -1;
  const sim2 = run(makeSim(handPlan(Object.values(cards2)), cards2), 4.2, { steer: (s) => { if (s.outing.phase === 'gate' && s.outing.i !== seen) { seen = s.outing.i; n++; } return n === 1 ? past(s) : 'default'; } });
  ok('one event let go and the next ones taken', evRows(sim2).map((r) => r.outcome).join() === 'declined,done,done' && sim2.ended.join() === 'true' && restsHeld(sim2), evRows(sim2).map((r) => r.outcome));
  // swimming on down the bay beside the gate, far out to the side
  const wide: Steer = (s) => { const o = s.outing; if (o.phase !== 'gate' || !o.gate || !o.gateOpen) return 'default'; const g = o.gate, fx = Math.sin(g.psi), fz = Math.cos(g.psi); const ahead = (s.P.x - g.x) * fx + (s.P.z - g.z) * fz, lat = (s.P.x - g.x) * fz - (s.P.z - g.z) * fx; const a = lat < 59 ? Math.min(ahead, -3) : 200; return { x: g.x + fz * 60 + fx * a, z: g.z - fx * 60 + fz * a }; };
  const cards3 = cardsOf([fake('one')]);
  const sim3 = run(makeSim(handPlan(Object.values(cards3)), cards3), 4.2, { steer: wide });
  ok('swimming on well wide of a gate is also a no, once it lies seventy metres behind', evRows(sim3)[0].outcome === 'declined' && sim3.ended.join() === 'true');
}

// ------------------------------------------------------------------ the current waits
{
  const cards = cardsOf([fake('one'), fake('two')]);
  const sim = makeSim(handPlan(Object.values(cards), 20), cards);
  run(sim, 4.2, { until: (s) => s.outing.phase === 'easy' && s.outing.seg.kind === 'rest' && s.outing.segT > 3 });
  const i0 = sim.outing.i, along0 = sim.outing.along, home = { x: sim.P.x, z: sim.P.z };
  const leg = sim.outing.leg!;
  const side = { x: home.x + Math.cos(heading(leg.pts[0], leg.pts[1])) * 60, z: home.z - Math.sin(heading(leg.pts[0], leg.pts[1])) * 60 };
  let moved = false, back = false, minAlong = Infinity, maxOff = 0;
  const t0 = sim.t;
  run(sim, 4.2, { until: (s) => s.t - t0 >= 30, steer: () => side, each: (s) => { if (s.outing.i !== i0) moved = true; if (s.outing.along < along0 - 1e-9) back = true; minAlong = Math.min(minAlong, s.outing.along); maxOff = Math.max(maxOff, s.outing.off); } });
  ok('a player who swims sixty metres off the current for half a minute: the outing does not move on without them', !moved && sim.outing.i === i0 && sim.outing.phase === 'easy' && !sim.outing.over, { segment: sim.outing.i, phase: sim.outing.phase, off: Math.round(maxOff) });
  ok('and what they had made along it is kept', !back && minAlong >= along0 - 1e-9 && sim.outing.strayT > 5, { along0: Math.round(along0), minAlong: Math.round(minAlong), strayT: sim.outing.strayT });
  ok('the line still leads from where they left it', (() => { const l = sim.outing.line({ x: sim.P.x, z: sim.P.z }); return !!l && l.length >= 2 && dist(l[0], home) < 6; })());
  run(sim, 4.2);
  ok('when they come back it resumes, and reaches its ending', sim.ended.join() === 'true' && evRows(sim).every((r) => r.outcome === 'done') && restsHeld(sim), { ended: sim.ended, rows: evRows(sim).map((r) => r.outcome) });
  // A player who simply stops. (Until 2026-12-25 nothing timed out against them: a quarter of an hour on, the outing
  // was where it had been. An outing now lasts its plan's time: the WAY still waits where it was, and when the time
  // has run the ending comes. clock.ts has the rule.)
  const cards2 = cardsOf([fake('one')]);
  const still = makeSim(handPlan(Object.values(cards2)), cards2);
  run(still, 4.2, { until: (s) => s.outing.t > 4 });
  const stoppedAt = still.outing.along;
  run(still, 4.2, { maxT: 30, steer: () => null });
  ok('a player who stops in the warm-up for half a minute is still in the warm-up, where they stopped: the way has not moved on without them, and nothing is declined', still.outing.i === 0 && still.outing.along === stoppedAt && !still.outing.over && still.emitted.every((e) => e.type !== 'event:decline'));
  run(still, 4.2, { maxT: 900, steer: () => null });
  ok('if they never move again, the ending comes when the outing\'s time has run, once, with nothing held against them', still.ended.join() === 'true' && still.outing.endedBy === 'time' && Math.abs(still.outing.ran - still.outing.total) < 0.3 && still.emitted.every((e) => e.type !== 'event:decline') && still.outing.declined === 0, { ran: still.outing.ran, total: still.outing.total, by: still.outing.endedBy });
  const gateWait = makeSim(handPlan(Object.values(cardsOf([fake('one')]))), cardsOf([fake('one')]));
  run(gateWait, 4.2, { until: (s) => s.outing.phase === 'gate' });
  run(gateWait, 4.2, { maxT: 20, steer: () => null });
  ok('one who stops short of an open gate is still being offered it twenty seconds on', gateWait.outing.phase === 'gate' && gateWait.outing.gateOpen && !gateWait.outing.over && !types(gateWait).includes('event:decline'));
  run(gateWait, 4.2, { maxT: 900, steer: () => null });
  ok('when it and a way home no longer fit the time left the current turns for home: the event is put down without a word (not declined), and the ending comes when the time has run', gateWait.ended.join() === 'true' && gateWait.outing.endedBy === 'time' && !types(gateWait).includes('event:decline') && gateWait.outing.declined === 0 && types(gateWait).filter((t) => t === 'outing:homeward').length === 1 && evRows(gateWait)[0].outcome === 'skipped', { rows: evRows(gateWait).map((r) => r.outcome), by: gateWait.outing.endedBy });
}

// ------------------------------------------------------------------ the finish always succeeds
{
  const cards = cardsOf([fake('one')]);
  const sim = makeSim(handPlan(Object.values(cards)), cards);
  run(sim, 4.2, { until: (s) => s.outing.phase === 'easy' && s.outing.seg.kind === 'glide' && s.outing.segT > 2 });
  const glide = sim.outing.seg.seconds;
  run(sim, 4.2, { steer: () => null, maxT: 2000 });
  const lastRow = sim.outing.actual[sim.outing.actual.length - 1];
  // (the timeout rule of 2026-12-24: when the outing's clock runs out. It was the glide's time and two-thirds again and 25 s.)
  ok('a player who stops in the glide home is brought the ending where they are when the outing\'s clock runs out (within the glide\'s own time, and three seconds)', sim.ended.join() === 'true' && lastRow.kind === 'glide' && lastRow.seconds <= glide + 3.5 && sim.outing.endedBy === 'time' && sim.outing.remaining === 0, { glide, waited: lastRow.seconds, ended: sim.ended, by: sim.outing.endedBy });
  // Finish in the middle of an event
  const c2 = fake('one');
  const s2 = makeSim(handPlan([c2]), cardsOf([c2]));
  run(s2, 4.2, { until: (s) => s.outing.phase === 'event' && s.outing.run!.t > 5 });
  s2.outing.finishNow();
  ok('Finish in the middle of an event puts it down once, with no mark, and ends the outing unfinished', s2.outing.over && s2.ended.join() === 'false' && c2.calls.abandon + c2.calls.end === 1 && c2.calls.abandon === 1 && !s2.emitted.some((e) => e.type === 'event:end' && (e.data.mark as number) > 0) && s2.results.length === 0 && evRows(s2)[0].outcome === 'cut', { calls: c2.calls, ended: s2.ended, row: evRows(s2)[0] });
  s2.outing.finishNow(); s2.outing.update(DT, s2.P);
  ok('Finish twice, or a frame after the end, changes nothing', s2.ended.length === 1 && c2.calls.abandon === 1);
  // a card with no abandon(): end() is called instead, and its mark is not recorded
  const c3 = fake('one', { abandon: undefined });
  const s3 = makeSim(handPlan([c3]), cardsOf([c3]));
  run(s3, 4.2, { until: (s) => s.outing.phase === 'event' && s.outing.run!.t > 5 });
  s3.outing.finishNow();
  ok('a card that cannot be abandoned is ended instead, once, and its mark is not recorded', c3.calls.end === 1 && s3.results.length === 0 && s3.ended.join() === 'false');
  // Finish during the glide
  const s4 = makeSim(handPlan([fake('one')]), cardsOf([fake('one')]));
  run(s4, 4.2, { until: (s) => s.outing.phase === 'easy' && s.outing.seg.kind === 'glide' && s.outing.segT > 2 });
  s4.outing.finishNow();
  ok('Finish during the glide home counts as finished', s4.ended.join() === 'true' && s4.outing.over);
  const s5 = makeSim(handPlan([fake('one')]), cardsOf([fake('one')]));
  s5.outing.finishNow();
  ok('Finish before setting off ends it without an ending to show', s5.outing.over && s5.ended.length === 0);
  const s6 = makeSim(handPlan([fake('one')]), cardsOf([fake('one')]));
  run(s6, 4.2, { until: (s) => s.outing.t > 3 });
  s6.outing.finishNow();
  ok('Finish in the warm-up ends it unfinished', s6.ended.join() === 'false');
  const none = run(makeSim(handPlan([]), {}), 4.2);
  ok('an outing with no event at all is a swim out and home, and it ends', none.ended.join() === 'true' && none.outing.actual.map((r) => r.kind).join() === 'warm,glide');
  // an event whose card is not in the registry is passed over
  const ghost = fake('gone');
  const s7 = run(makeSim(handPlan([ghost, fake('one')]), cardsOf([fake('one')])), 4.2);
  ok('an event whose card is not registered is passed over, and the outing goes on', evRows(s7).map((r) => `${r.event} ${r.outcome}`).join() === 'gone skipped,one done' && s7.ended.join() === 'true', evRows(s7).map((r) => `${r.event} ${r.outcome}`));
}

// ------------------------------------------------------------------ left in the middle
{
  const c = fake('one', { seconds: [20, 200] });
  const sim = makeSim(handPlan([c], 120), cardsOf([c]));
  run(sim, 4.2, { until: (s) => s.outing.phase === 'event' && s.outing.run!.t > 3 });
  const from = { x: sim.P.x, z: sim.P.z };
  run(sim, 6, { steer: (s) => (s.outing.phase === 'event' ? { x: from.x - 400, z: from.z } : 'default'), until: (s) => s.outing.phase !== 'event' });
  const row = evRows(sim)[0];
  ok('a player who swims well away from an event for eight seconds has left it: no mark, nothing recorded as finished', row.outcome === 'left' && c.calls.abandon === 1 && c.calls.end === 0 && sim.results.length === 1 && sim.results[0].mark === 0 && !sim.results[0].finished && row.seconds < 60, { row, calls: c.calls });
  ok('leaving is said as an end with no mark, and the outing goes on to its ending', sim.emitted.some((e) => e.type === 'event:end' && e.data.mark === 0) && run(sim, 4.2).ended.join() === 'true');
  ok('the rest after an event that was left is still as long as the time it ran', sim.outing.restNeed >= row.seconds - 0.2 && sim.outing.restNeed <= row.seconds + 0.2, { restNeed: sim.outing.restNeed, ran: row.seconds });
}

// ------------------------------------------------------------------ an event taken by coming near something that moves
{
  const holder = { whale: { at: { x: 20, z: 150 } as Pt | null }, air: { total: 0 } };
  const e = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  e.bind(() => holder.whale.at);
  const sim = makeSim(handPlan([e], 35), cardsOf([e]), { shared: holder });
  (sim as unknown as { cards: unknown }).cards = cardsOf([e]);
  run(sim, 4.2, { until: (s) => s.outing.phase === 'gate' });
  let far = Infinity;
  run(sim, 4.2, { until: (s) => s.outing.phase === 'event', each: (s) => { if (s.outing.phase === 'gate') far = Math.min(far, dist(s.P, holder.whale.at!)); } });
  ok('the escort is taken by coming within 21 m of the humpback (no gate to pass)', sim.outing.phase === 'event' && sim.outing.run!.ev.id === 'escort' && dist(sim.P, holder.whale.at!) < 21.5 && far >= 20 && types(sim).includes('event:accept'), { at: Math.round(dist(sim.P, holder.whale.at!) * 10) / 10, nearestWhileOffered: Math.round(far * 10) / 10 });
  run(sim, 4.2);
  ok('and it runs its time beside her and ends', evRows(sim)[0].outcome === 'done' && (evRows(sim)[0].number ?? 0) >= 25 && sim.ended.join() === 'true', evRows(sim)[0]);
  // she is not about
  const holder2 = { whale: { at: null as Pt | null }, air: { total: 0 } };
  const e2 = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  e2.bind(() => holder2.whale.at);
  const sim2 = run(makeSim(handPlan([e2], 35), cardsOf([e2]), { shared: holder2 }), 4.2);
  ok('when she is not about the escort is passed over without a word', evRows(sim2)[0].outcome === 'skipped' && !types(sim2).includes('event:offer') && !types(sim2).includes('event:decline') && sim2.ended.join() === 'true', evRows(sim2)[0]);
  // she is about, and the player goes their own way: after eighty seconds the current moves on
  const holder3 = { whale: { at: { x: 20, z: 150 } as Pt | null }, air: { total: 0 } };
  const e3 = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  e3.bind(() => holder3.whale.at);
  // (in an outing with room for it: the offer stands only while the event and a way home still fit the time left)
  const after3 = fake('after');
  const sim3 = makeSim(handPlan([e3, after3], 35), cardsOf([e3, after3]), { shared: holder3 });
  run(sim3, 4.2, { until: (s) => s.outing.phase === 'gate' });
  const t0 = sim3.t;
  // (straight away from her)
  run(sim3, 4.2, { steer: (s) => { if (s.outing.phase !== 'gate') return 'default'; const w = holder3.whale.at!, d = dist(s.P, w) || 1; return { x: s.P.x + ((s.P.x - w.x) / d) * 50, z: s.P.z + ((s.P.z - w.z) / d) * 50 }; }, until: (s) => s.outing.phase !== 'gate' });
  ok('when the player goes their own way the offer stands for eighty seconds, then the current moves on', evRows(sim3)[0]?.outcome === 'declined' && sim3.t - t0 >= 79 && sim3.t - t0 < 120, { waited: Math.round(sim3.t - t0), row: evRows(sim3)[0] });
}

// ------------------------------------------------------------------ bodies change at the float
{
  const row = fake('crossing', { body: 'scull' }), swim = fake('pod');
  const sim = makeSim(handPlan([row, swim], 20, 1), cardsOf([row, swim]));
  run(sim, 4.2, { until: (s) => s.outing.phase === 'board' });
  ok('an event for another body leads to the float first: the outing waits to be boarded', sim.outing.phase === 'board' && sim.emitted.some((e) => e.type === 'outing:segment' && e.data.name === 'board') && !types(sim).includes('event:offer'));
  const l = sim.outing.line({ x: sim.P.x, z: sim.P.z });
  ok('and the current leads to where she lies', !!l && l.length === 2 && l[1].x === 27 && l[1].z === 5, l);
  run(sim, 4.2, { maxT: 12, steer: () => null });
  ok('it waits there for the player to board (twelve seconds on, nothing has moved on)', sim.outing.phase === 'board' && !sim.outing.over && row.calls.begin === 0);
  sim.body.is = 'scull';
  sim.outing.update(DT, sim.P);
  ok('once aboard the current carries on from the boat: a gate for her event, wider than a swimmer\'s', sim.outing.phase === 'gate' && !!sim.outing.gate && sim.outing.gate.width === 18, sim.outing.gate);
  run(sim, 3, { until: (s) => s.outing.phase === 'event' });
  ok('through the gate her event begins', sim.outing.phase === 'event' && row.calls.begin === 1);
  run(sim, 3, { until: (s) => s.outing.phase !== 'event' });
  ok('after it she is brought home: the outing waits for the player to step off', sim.outing.phase === 'ashore' && row.calls.end === 1 && sim.emitted.some((e) => e.type === 'outing:segment' && e.data.name === 'ashore'), sim.outing.phase);
  const la = sim.outing.line({ x: sim.P.x, z: sim.P.z });
  ok('and the current leads back to the float', !!la && la.length === 2 && la[1].x === 30 && la[1].z === 5);
  run(sim, 3, { maxT: 12, steer: () => null });
  ok('it waits there too (twelve seconds on)', sim.outing.phase === 'ashore' && !sim.outing.over);
  sim.body.is = 'dolphin';
  run(sim, 4.2);
  ok('ashore again, the outing carries on as a dolphin to its ending', sim.ended.join() === 'true' && swim.calls.begin === 1 && swim.calls.end === 1 && sim.outing.actual.map((r) => r.kind).join() === 'warm,board,event,ashore,rest,event,glide', sim.outing.actual.map((r) => r.kind));
  ok('the rest before the dolphin\'s event was at least as long as the boat\'s event', restsHeld(sim), evRows(sim).map((r) => `${r.restBefore}/${r.restNeeded}`));
  // two events for the same boat in a row: she is not brought home between them
  const a = fake('crossing', { body: 'scull' }), b = fake('power-ten', { body: 'scull' });
  const two = makeSim(handPlan([a, b], 20, 1), cardsOf([a, b]));
  two.body.is = 'scull';
  run(two, 3, { until: (s) => s.outing.phase === 'ashore' });
  ok('two events for the same boat run one after the other without going home between', a.calls.end === 1 && b.calls.end === 1 && two.outing.actual.filter((r) => r.kind === 'ashore').length === 1 && two.outing.actual.filter((r) => r.kind === 'board').length === 0, two.outing.actual.map((r) => r.kind));
  // changing body in the middle of an event leaves it
  const c = fake('pod');
  const mid = makeSim(handPlan([c], 60), cardsOf([c]));
  run(mid, 4.2, { until: (s) => s.outing.phase === 'event' && s.outing.run!.t > 3 });
  mid.body.is = 'scull';
  mid.outing.update(DT, mid.P);
  ok('changing body in the middle of an event leaves it', evRows(mid)[0].outcome === 'left' && c.calls.abandon === 1 && mid.outing.phase === 'ashore');
  // an event for anybody
  const any = fake('any-body', { body: 'any' });
  const anySim = makeSim(handPlan([any]), cardsOf([any]));
  anySim.body.is = 'scull';
  run(anySim, 3, { until: (s) => s.outing.phase === 'event' || s.outing.over });
  ok('an event whose body is "any" is offered to whoever the player is', anySim.outing.phase === 'event' && !anySim.phases.has('board'));
}

// ------------------------------------------------------------------ a gate can be seen coming
// (2026-12-09: a gate was first shown seven metres short of it. A player who meant to leave an event
// was through its gate two seconds later. Now the gate that comes next is in sight from 75 m.)
{
  const a = fake('one'), b = fake('two');
  const sim = makeSim(handPlan([a, b], 20, 1), cardsOf([a, b]));
  run(sim, 4.2, { until: (s) => s.outing.phase === 'easy' && s.outing.seg.kind === 'rest' });
  const seen: { t: number; left: number; open: boolean; gather: number; x: number; z: number; psi: number; width: number; event: string }[] = [];
  let before = 0;
  run(sim, 4.2, { until: (s) => s.outing.phase === 'gate', each: (s) => { const g = s.outing.sight; if (g) seen.push({ t: s.t, left: s.outing.leg ? s.outing.leg.length - s.outing.along : 0, open: g.open, gather: g.gather, ...g.gate, event: g.event }); else if (s.outing.phase === 'easy') before++; } });
  const first = seen[0], last = seen[seen.length - 1], G = sim.outing.gate!;
  ok('the gate of the next event comes into sight in the easy stretch before it, when 75 m of the way to it are left, and not before', seen.length > 0 && before > 0 && first.left <= GATE_SIGHT_M + 0.5 && first.left > GATE_SIGHT_M - 2 && first.event === 'two', { left: first ? +first.left.toFixed(1) : null, framesBefore: before });
  ok('it is seen where it will stand: the same place, heading and width as the gate that then opens', Math.abs(first.x - G.x) < 1e-6 && Math.abs(first.z - G.z) < 1e-6 && Math.abs(first.psi - G.psi) < 1e-6 && first.width === G.width && seen.every((q) => q.x === first.x && q.z === first.z));
  ok('at an easy pace that is a quarter of a minute to look at it and choose', sim.t - first.t > 12 && sim.t - first.t < 30, +(sim.t - first.t).toFixed(1));
  ok('seen before the rest is long enough it is gathering, and it opens while still in sight when the rest is', first.open === false && first.gather > 0 && first.gather < 1 && last.open === true && seen.some((q, i) => i > 0 && q.open && !seen[i - 1].open), { gatherAtFirst: +first.gather.toFixed(2), openAtLast: last.open });
  // swum past from the moment it is seen: wide of the post, and on
  const c1 = fake('one'), c2 = fake('two');
  const by = makeSim(handPlan([c1, c2], 20, 1), cardsOf([c1, c2]));
  run(by, 4.2, { until: (s) => !!s.outing.sight });
  const g0 = { ...by.outing.sight!.gate };
  const wide = (s: Sim): Pt => {
    const fx = Math.sin(g0.psi), fz = Math.cos(g0.psi), rx = Math.cos(g0.psi), rz = -Math.sin(g0.psi);
    const ahead = (s.P.x - g0.x) * fx + (s.P.z - g0.z) * fz, across = (s.P.x - g0.x) * rx + (s.P.z - g0.z) * rz;
    // (abreast of the gate and 13 m to one side of its middle first, then on)
    const k = across < 0 ? -13 : 13, near = Math.abs(Math.abs(across) - 13) < 2.5;
    return ahead > -2 || (near && ahead > -6) ? { x: g0.x + rx * k + fx * 90, z: g0.z + rz * k + fz * 90 } : { x: g0.x + rx * k - fx * 3, z: g0.z + rz * k - fz * 3 };
  };
  // (the first gate is in sight from the start of this short warm-up; the way to it winds, and the player cuts straight across to pass wide of it)
  run(by, 4.2, { maxT: 60, steer: (s) => (s.outing.i <= 1 ? wide(s) : 'default'), until: (s) => s.outing.i > 1 });
  ok('a player who sees it, leaves the way and swims wide of its post has left the event: declined, never begun, and the outing goes on at once', by.outing.declined === 1 && c1.calls.begin === 0 && types(by).includes('event:decline') && !types(by).includes('event:accept') && by.outing.i === 2 && by.outing.phase === 'easy', { declined: by.outing.declined, i: by.outing.i, phase: by.outing.phase, off: Math.round(by.outing.off) });
  run(by, 4.2);
  ok('and still reaches its ending, the next event taken', by.ended.join() === 'true' && c2.calls.begin === 1 && c2.calls.end === 1);
  // The way itself may cross the next gate's line off to one side before it comes round to the gate.
  // (Round three, 2026-12-09: a swimmer following the light was "declined" there, in both worlds.)
  const w1 = fake('one');
  const way = makeSim(handPlan([w1], 20), cardsOf([w1]));
  const L0: Pt[] = [{ x: 0, z: 66 }, { x: 60, z: 66 }, { x: 60, z: 150 }, { x: 30, z: 150 }, { x: 30, z: 100 }, { x: 0, z: 100 }, { x: 0, z: 114 }];
  way.outing.legs[0] = { pts: L0, length: lineLength(L0), to: 'mid' } as Leg;
  way.outing.legs[1] = { pts: [{ x: 0, z: 120 }, { x: 0, z: 100 }], length: 20, to: 'mid', gate: { x: 0, z: 120, psi: Math.PI } } as Leg;
  let crossedAt = -1, sawGate = false;
  run(way, 4.2, { until: (q) => q.outing.phase !== 'easy', each: (q) => { if (q.outing.sight) sawGate = true; if (crossedAt < 0 && Math.abs(q.P.x - 30) < 0.5 && q.P.z < 119.5 && q.P.z > 110) crossedAt = q.t; } });
  ok('a swimmer who follows a way that crosses the gate\'s line thirty metres to its side, with the gate in sight, has not passed it by: nothing is declined and the stretch goes on to its end', crossedAt > 0 && sawGate && way.outing.declined === 0 && !types(way).includes('event:decline') && way.outing.phase === 'gate', { crossedAt: Math.round(crossedAt), declined: way.outing.declined, phase: way.outing.phase });
  // what is not a gate to swim through is not shown as one
  const whale = fake('escort', { accept: 'near', target: () => ({ x: 20, z: 150 }) }), row = fake('crossing', { body: 'scull' });
  const n1 = makeSim(handPlan([whale]), cardsOf([whale])), n2 = makeSim(handPlan([row]), cardsOf([row]));
  let any1 = false, any2 = false;
  run(n1, 4.2, { until: (s) => s.outing.phase !== 'easy', each: (s) => { if (s.outing.sight) any1 = true; } });
  run(n2, 4.2, { until: (s) => s.outing.phase !== 'easy', each: (s) => { if (s.outing.sight) any2 = true; } });
  ok('an event taken by coming near something, and one for another body, show no gate ahead', !any1 && !any2);
}

// ------------------------------------------------------------------ free flight asks nothing
// A body registered with chapter 0 is open to everyone from the first minute (05's flying animals).
// While the player is one (PlayerNow.free) and has taken no event on, the outing leaves them alone.
{
  /** in the air, in a wide circle over the bay at twelve metres a second, for so long */
  const fly = (sim: Sim, seconds: number): void => {
    const P = sim.P; P.free = true; P.kind = 'bird'; sim.body.is = 'flyer';
    for (let t = 0; t < seconds; t += DT) { const a = sim.t * 0.1; P.x = 60 + Math.cos(a) * 120; P.z = 200 + Math.sin(a) * 120; P.y = 12; P.speed = 12; P.yaw = a; sim.outing.update(DT, P); sim.t += DT; }
  };
  /** a dolphin again, here */
  const land = (sim: Sim, at: Pt): void => { const P = sim.P; P.free = false; P.kind = 'swim'; sim.body.is = 'dolphin'; P.x = at.x; P.z = at.z; P.y = -1.5; P.speed = 0; };
  const here = (sim: Sim): Pt => ({ x: sim.P.x, z: sim.P.z });

  // ---- choosing a flying animal is not starting today's current
  const c0 = fake('one');
  const a = makeSim(handPlan([c0]), cardsOf([c0]));
  fly(a, 600);
  ok('a player who takes wing before setting off has not started today\'s current: after ten minutes in the air it is still laid and waiting, its clock at nought', a.outing.phase === 'offered' && !a.outing.started && a.emitted.length === 0 && a.outing.t === 0 && !!a.outing.line(here(a)));
  land(a, SPAWN);
  a.P.x += 6; a.outing.update(DT, a.P);
  ok('in the water again and setting off, it starts', a.outing.started && types(a)[0] === 'outing:start');

  // ---- an outing in hand is set aside
  const c1 = fake('one');
  const b = makeSim(handPlan([c1], 20), cardsOf([c1]));
  run(b, 4.2, { until: (s) => s.outing.segT > 6 });
  const o = b.outing;
  const was = { phase: o.phase, i: o.i, t: o.t, segT: o.segT, along: o.along, restT: o.restT, strayT: o.strayT, pace: o.pace, rows: o.actual.length, said: b.emitted.length, at: here(b) };
  fly(b, 900);
  ok('taking wing in the middle of an outing sets it aside: a quarter of an hour later its clock, its place, its rest, its pace and its record are exactly as they were',
    o.aside && o.phase === was.phase && o.i === was.i && o.t === was.t && o.segT === was.segT && o.along === was.along && o.restT === was.restT && o.strayT === was.strayT && o.pace === was.pace && o.actual.length === was.rows && !o.over && b.ended.length === 0,
    { phase: o.phase, t: +o.t.toFixed(1), asideT: Math.round(o.asideT), strayT: o.strayT });
  ok('it says so once, and nothing else is said: no offer, no decline, no segment, no end', b.emitted.length === was.said + 1 && b.emitted[b.emitted.length - 1].type === 'outing:aside', b.emitted.slice(was.said).map((e) => e.type));
  const kept = o.line(here(b));
  ok('the light lies on the water where it was left (it does not follow them about the sky)', !!kept && o.lineS0 === was.along && dist(kept[0], pointAlong(o.leg!.pts, was.along)) < 0.01);
  land(b, was.at);
  run(b, 4.2);
  ok('back in the water it is taken up where it was, said once, and reaches its ending with its event taken', b.ended.join() === 'true' && c1.calls.end === 1 && types(b).filter((t) => t === 'outing:resume').length === 1 && restsHeld(b), b.outing.actual.map((r) => `${r.kind} ${r.outcome}`));
  ok('the time in the air is not on the outing\'s clock', o.t < 200 && o.asideT > 899, { t: Math.round(o.t), aside: Math.round(o.asideT) });

  // ---- a swimmer's gate means nothing to someone in the air
  const c2 = fake('one');
  const g = makeSim(handPlan([c2], 20), cardsOf([c2]));
  run(g, 4.2, { until: (s) => s.outing.phase === 'gate' && s.outing.gateOpen });
  const gate = { ...g.outing.gate! };
  g.P.free = true; g.P.kind = 'bird'; g.body.is = 'flyer';
  for (let d = -40; d <= 120; d += 1.2) { g.P.x = gate.x + Math.sin(gate.psi) * d; g.P.z = gate.z + Math.cos(gate.psi) * d; g.P.y = 8; g.P.speed = 12; g.outing.update(DT, g.P); g.t += DT; }
  ok('flying through a swimmer\'s open gate, and on a hundred metres beyond it, is neither a yes nor a no', g.outing.phase === 'gate' && g.outing.aside && c2.calls.begin === 0 && g.outing.declined === 0 && !types(g).includes('event:accept') && !types(g).includes('event:decline'));
  ok('and nothing leads them to it', g.outing.line(here(g)) === null);
  land(g, { x: gate.x - Math.sin(gate.psi) * 20, z: gate.z - Math.cos(gate.psi) * 20 });
  run(g, 4.2);
  ok('it is still there for the swimmer they become again: taken, and the outing ends', g.ended.join() === 'true' && c2.calls.begin === 1 && c2.calls.end === 1 && g.outing.declined === 0);

  // ---- no ending they did not ask for
  const d = makeSim(handPlan([]), {});
  run(d, 4.2, { until: (s) => s.outing.seg.kind === 'glide' && s.outing.segT > 3 });
  fly(d, 1200);
  ok('the ending never comes to a player in the air, however long the glide home has been waiting (twenty minutes)', !d.outing.over && d.ended.length === 0 && d.outing.phase === 'easy' && d.outing.aside);
  d.outing.finishNow();
  ok('Finish is theirs to press all the same, and then it comes', d.outing.over && d.ended.length === 1);

  // ---- an event for the body they are flying may be offered, and flown past
  const wing = fake('circuit', { body: 'flyer' }), swim = fake('pod');
  const e = makeSim(handPlan([wing, swim], 20, 1), cardsOf([wing, swim]));
  run(e, 4.2, { until: (s) => s.outing.phase === 'board' });
  e.P.free = true; e.P.kind = 'bird'; e.body.is = 'flyer'; e.P.y = 6;
  e.outing.update(DT, e.P);
  ok('an event for the body they are flying is an offer that still stands: its gate, and nothing set aside', e.outing.phase === 'gate' && !e.outing.aside && !!e.outing.gate);
  const G = { ...e.outing.gate! };
  for (let s2 = -30; s2 <= 110 && e.outing.phase === 'gate'; s2 += 1.2) { e.P.x = G.x + Math.sin(G.psi) * s2 + Math.cos(G.psi) * 40; e.P.z = G.z + Math.cos(G.psi) * s2 - Math.sin(G.psi) * 40; e.P.speed = 12; e.outing.update(DT, e.P); e.t += DT; }
  ok('flown past, it is let go as a swimmer\'s is, and costs nothing', e.outing.declined === 1 && wing.calls.begin === 0 && types(e).includes('event:decline') && e.results.length === 0);
  fly(e, 300);
  ok('and afterwards nothing asks them to come down: the outing is aside, and no line leads to the float or anywhere else', e.outing.aside && !e.outing.over && e.outing.line(here(e)) === null);
  land(e, { x: 30, z: 80 });
  run(e, 4.2);
  ok('a dolphin again, it carries on to its ending with the swimmer\'s event taken', e.ended.join() === 'true' && swim.calls.end === 1);

  // ---- flown through, it is taken on; when it is over they are left alone again
  const wing2 = fake('circuit', { body: 'flyer' }), swim2 = fake('pod');
  const f = makeSim(handPlan([wing2, swim2], 20, 1), cardsOf([wing2, swim2]));
  run(f, 4.2, { until: (s) => s.outing.phase === 'board' });
  f.P.free = true; f.P.kind = 'bird'; f.body.is = 'flyer';
  run(f, 9, { until: (s) => s.outing.phase === 'event' });
  ok('flown through, it is taken on and runs like any event', f.outing.phase === 'event' && wing2.calls.begin === 1 && !f.outing.aside);
  run(f, 9, { until: (s) => s.outing.phase !== 'event' });
  fly(f, 600);
  ok('when it is over nothing asks them to bring her home: no line leads to the float, and the outing waits for as long as they fly', wing2.calls.end === 1 && f.results.length === 1 && f.outing.aside && f.outing.phase === 'ashore' && f.outing.line(here(f)) === null && !f.outing.over);
  land(f, { x: 30, z: 80 });
  run(f, 4.2);
  ok('whenever they are a dolphin again it carries on to its ending', f.ended.join() === 'true' && swim2.calls.end === 1 && restsHeld(f), f.outing.actual.map((r) => `${r.kind} ${r.outcome}`));

  // ---- taking wing in the middle of a swimmer's event
  const c3 = fake('pod');
  const m = makeSim(handPlan([c3], 60), cardsOf([c3]));
  run(m, 4.2, { until: (s) => s.outing.phase === 'event' && s.outing.run!.t > 3 });
  fly(m, 120);
  ok('taking wing in the middle of a swimmer\'s event puts it down once, with no mark, and the outing is aside, not over', evRows(m)[0].outcome === 'left' && c3.calls.abandon === 1 && c3.calls.end === 0 && m.outing.aside && !m.outing.over && m.ended.length === 0);

  // ---- the pace is a swimmer's
  const n = makeSim(handPlan([]), {}, { pace: 4.2 });
  n.outing.begin(SPAWN);
  n.P.kind = 'row'; n.P.speed = 8;
  for (let t = 0; t < 60; t += DT) n.outing.update(DT, n.P);
  ok('the pace it learns is a swimmer\'s: a minute at eight metres a second in a boat on an easy stretch leaves it where it was', n.outing.pace === 4.2, n.outing.pace);
  n.P.kind = 'swim';
  for (let t = 0; t < 20; t += DT) n.outing.update(DT, n.P);
  ok('(and the same minute swum does move it)', n.outing.pace > 5, +n.outing.pace.toFixed(2));
}

// ------------------------------------------------------------------ a craft is always brought home
// (2026-12-09, the fourth hand-over played by body: the boat's event was rowed past, the outing went on with
// the player still in the boat, and at the next swimmer's gate it "waited for a dolphin at the float")
{
  const row = fake('crossing', { body: 'scull' }), swim = fake('pod');
  const sim = makeSim(handPlan([row, swim], 20, 1), cardsOf([row, swim]));
  run(sim, 4.2, { until: (s) => s.outing.phase === 'board' });
  sim.body.is = 'scull';
  sim.outing.update(DT, sim.P);
  const G = { ...sim.outing.gate! };
  // rowed wide of her gate (15 m to one side of its middle), and on
  for (let d = -30; d <= 60 && sim.outing.phase === 'gate'; d += 0.4) { sim.P.x = G.x + Math.sin(G.psi) * d + Math.cos(G.psi) * 15; sim.P.z = G.z + Math.cos(G.psi) * d - Math.sin(G.psi) * 15; sim.P.speed = 3; sim.outing.update(DT, sim.P); sim.t += DT; }
  ok('a boat\'s event rowed past is let go, and the boat is brought home before anything else: the outing waits for the player to step off', sim.outing.declined === 1 && row.calls.begin === 0 && sim.outing.phase === 'ashore' && sim.emitted.some((e) => e.type === 'outing:segment' && e.data.name === 'ashore'), sim.outing.phase);
  const la = sim.outing.line({ x: sim.P.x, z: sim.P.z });
  ok('the current leads back to the float', !!la && la.length === 2 && la[1].x === 30 && la[1].z === 5);
  sim.body.is = 'dolphin';
  run(sim, 4.2);
  ok('ashore, it carries on as a dolphin to its ending, the swimmer\'s event taken', sim.ended.join() === 'true' && swim.calls.end === 1 && sim.outing.actual.map((r) => `${r.kind}${r.outcome === 'declined' ? ':declined' : ''}`).join() === 'warm,board,event:declined,ashore,rest,event,glide', sim.outing.actual.map((r) => r.kind));
  // a boat that cannot row straight to her gate (the float is in the way): thirty metres out to one side first, then to its middle and on
  const r2 = fake('crossing', { body: 'scull' }), s2 = fake('pod');
  const round = makeSim(handPlan([r2, s2], 20, 1), cardsOf([r2, s2]));
  run(round, 4.2, { until: (q) => q.outing.phase === 'board' });
  // (she lies at a berth some way from where the dolphin came alongside, the float between her and the bay)
  round.P.x = 60; round.P.z = -10;
  round.body.is = 'scull';
  round.outing.update(DT, round.P);
  const g2 = { ...round.outing.gate! }, from = { x: round.P.x, z: round.P.z };
  ok('a craft\'s gate faces the way she comes to it from where she lies', dist(from, g2) > 12 && Math.abs(Math.atan2(Math.sin(g2.psi - heading(from, g2)), Math.cos(g2.psi - heading(from, g2)))) < 1e-9, { psi: +g2.psi.toFixed(2), metres: Math.round(dist(from, g2)) });
  const side = { x: from.x + Math.cos(g2.psi) * 30, z: from.z - Math.sin(g2.psi) * 30 };
  const row2 = (to: Pt, until: () => boolean): void => { for (let k = 0; k < 2000 && !until(); k++) { const d = dist(round.P, to); if (d < 0.5) break; round.P.x += ((to.x - round.P.x) / d) * 0.3; round.P.z += ((to.z - round.P.z) / d) * 0.3; round.P.speed = 3; round.outing.update(DT, round.P); round.t += DT; } };
  row2(side, () => round.outing.phase !== 'gate');
  ok('rowing off to one side first (round the end of a float) is not passing her gate by', round.outing.phase === 'gate' && round.outing.declined === 0, { phase: round.outing.phase, declined: round.outing.declined });
  row2({ x: g2.x, z: g2.z }, () => round.outing.phase !== 'gate');
  row2({ x: g2.x + Math.sin(g2.psi) * 20, z: g2.z + Math.cos(g2.psi) * 20 }, () => round.outing.phase !== 'gate');
  ok('and coming to its middle from there she goes through it: the event is taken', round.outing.phase === 'event' && r2.calls.begin === 1 && round.outing.declined === 0, { phase: round.outing.phase, declined: round.outing.declined });
  // a swimmer's gate come to in a boat the player took on their own
  const c = fake('pod');
  const own = makeSim(handPlan([c]), cardsOf([c]));
  own.body.is = 'scull';
  run(own, 3, { until: (s) => s.outing.phase !== 'easy' });
  ok('a swimmer\'s gate come to in a boat does not ask for "a dolphin at the float": the boat is brought home', own.outing.phase === 'ashore' && !own.phases.has('board') && c.calls.begin === 0, own.outing.phase);
  own.body.is = 'dolphin';
  own.outing.update(DT, own.P);
  ok('and once ashore it is the SAME gate that is offered, not the one after', own.outing.phase === 'gate' && own.outing.seg.event!.id === 'pod' && own.outing.i === 1, { phase: own.outing.phase, i: own.outing.i });
  run(own, 4.2);
  ok('taken as a dolphin, and the outing ends', own.ended.join() === 'true' && c.calls.end === 1);
}

// ------------------------------------------------------------------ who says what
{
  const c = fake('one');
  const sim = makeSim(handPlan([c]), cardsOf([c]));
  sim.said.add('event:end|one'); sim.said.add('event:tick|one');
  run(sim, 4.2);
  ok('a card that says its own ticks and its own end is not spoken over', !types(sim).includes('event:end') && !types(sim).includes('event:tick') && types(sim).includes('event:accept') && sim.results.length === 1);
  const st = sim.outing.state();
  ok('the state it gives the harness is small and plain', JSON.stringify(st).length < 700 && st.phase === 'ended' && typeof st.t === 'number' && st.results === 1, JSON.stringify(st).length);
}

done();
