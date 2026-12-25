// The event framework's helpers (src/arcade/director/events.ts) and every event card of 02 The
// Current (src/arcade/events/current/pace.ts, standins.ts), each driven with a context made by hand:
// a player whose position the test sets, the real marker kit, and companions that only keep notes.
//   npx tsx test/arcade/current/events.ts
import { ok, done } from '../_t';
import { CALM_SWELL, better, choiceOf, courseNeeds, crossing, cueCoveredBy, formatNumber, gateFrame, otherBodyChance, suitsTheSea, type Companion, type Gate, type OutingContext, type OutingEvent, type PlayerNow } from '../../../src/arcade/director/events';
import { lineLength, type Pt } from '../../../src/arcade/director/bay';
import { LIGHTHOUSE_COURSE, againstTheTide, besideWhale, escort, lighthouseRun, narrows, podRun } from '../../../src/arcade/events/current/pace';
import { breachLineStandIn, crossingStandIn, deepHoldStandIn, porpoiseSprintStandIn } from '../../../src/arcade/events/current/standins';
import { Markers } from '../../../src/arcade/kernel/markers';
import { EventRegistry } from '../../../src/arcade/kernel/registry';
import { markFor, thresholds } from '../../../src/arcade/progress/marks';
import type { Kernel } from '../../../src/arcade/kernel';
import { says } from './fixtures/_h';

const DT = 0.1;
const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps;

/** a companion that only keeps notes of what it was told */
interface Notes extends Companion { stations: { x: number; z: number; yaw: number; speed: number; depth?: number }[]; released: number }
const companion = (): Notes => {
  const n: Notes = {
    stations: [], released: 0,
    station(x, z, yaw, speed, depth) { n.stations.push({ x, z, yaw, speed, depth }); },
    release() { n.released++; },
    pose: () => { const s = n.stations[n.stations.length - 1]; return { x: s ? s.x : 0, y: -1.4, z: s ? s.z : 0, yaw: s ? s.yaw : 0 }; },
  };
  return n;
};

interface World { ctx: OutingContext; P: PlayerNow; markers: Markers; luma: Notes; pod: Notes[]; whale: { at: { x: number; y: number; z: number } | null }; cues: Set<string> }

/** everything a card is told when it begins, made by hand */
function world(card: OutingEvent, o: { course: Pt[]; seconds?: number; par?: number | null; pace?: number; depthAt?: (x: number, z: number) => number; noLuma?: boolean; start?: Pt }): World {
  const P: PlayerNow = { x: o.start ? o.start.x : o.course[0].x, y: -1.5, z: o.start ? o.start.z : o.course[0].z, kind: 'swim', speed: 0, yaw: 0, depth: 1.5, airborne: false };
  const markers = new Markers();
  const luma = companion(), pod = [companion(), companion()];
  const whale = { at: null as { x: number; y: number; z: number } | null };
  const par = o.par ?? null;
  const b = better(card);
  const first = o.course[0], second = o.course[1] ?? o.course[0];
  const ctx: OutingContext = {
    random: () => 0.5, player: () => ({ x: P.x, y: P.y, z: P.z, kind: P.kind, speed: P.speed }), calibration: null,
    seconds: o.seconds ?? 40, site: { x: first.x, z: first.z, psi: Math.atan2(second.x - first.x, second.z - first.z) }, course: o.course,
    par, marks: thresholds(par, b), markFor: (n) => markFor(n, par, b), pace: o.pace ?? 4, now: () => P,
    kernel: { markers } as unknown as Kernel, luma: o.noLuma ? null : luma, pod: o.noLuma ? [] : pod,
    whale: () => (whale.at ? { ...whale.at, yaw: 0, speed: 2.6 } : null), depthAt: o.depthAt ?? (() => 10),
  };
  return { ctx, P, markers, luma, pod, whale, cues: new Set<string>() };
}

/** move the player to a point at a speed, a tenth of a second at a time, updating the card */
function swim(card: OutingEvent, w: World, to: Pt, speed: number, each?: () => void): number {
  let t = 0;
  for (let guard = 0; guard < 20000; guard++) {
    const dx = to.x - w.P.x, dz = to.z - w.P.z, d = Math.hypot(dx, dz);
    if (d < 1e-6) break;
    const step = Math.min(d, speed * DT);
    w.P.x += (dx / d) * step; w.P.z += (dz / d) * step; w.P.speed = step / DT; w.P.yaw = Math.atan2(dx, dz);
    card.update(DT); t += DT;
    const cue = card.cue ? card.cue() : null;
    if (cue) w.cues.add(cue);
    if (each) each();
  }
  return t;
}
/** stay where they are for a time */
function wait(card: OutingEvent, w: World, seconds: number, speed = 0): void {
  for (let t = 0; t < seconds - 1e-9; t += DT) { w.P.speed = speed; card.update(DT); const cue = card.cue ? card.cue() : null; if (cue) w.cues.add(cue); }
}
const ids = (m: Markers, prefix: string): string[] => m.list().filter((x) => x.id.startsWith(prefix)).map((x) => x.id).sort();

const STRAIGHT = (len: number): Pt[] => [{ x: 0, z: 0 }, { x: 0, z: len }];
/** out a hundred metres, across five, and home beside the way out */
const FOLDED: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 100 }, { x: 5, z: 100 }, { x: 5, z: 0 }];

// ------------------------------------------------------------------ gates
{
  const g: Gate = { x: 10, z: 20, psi: 0, width: 12 };
  const f1 = gateFrame(g, { x: 10, z: 25 }), f2 = gateFrame(g, { x: 13, z: 18 });
  ok('a gate\'s frame: ahead is along the way through it, side is across it', near(f1.ahead, 5) && near(f1.side, 0) && near(f2.ahead, -2) && near(f2.side, 3), { f1, f2 });
  const e: Gate = { x: 0, z: 0, psi: Math.PI / 2, width: 12 };
  ok('and it turns with the gate (a gate facing +x)', near(gateFrame(e, { x: 5, z: 0 }).ahead, 5) && near(gateFrame(e, { x: 5, z: 0 }).side, 0) && near(gateFrame(e, { x: 0, z: -3 }).ahead, 0) && near(Math.abs(gateFrame(e, { x: 0, z: -3 }).side), 3));
  const G: Gate = { x: 0, z: 0, psi: 0, width: 12 };
  ok('through: across the line between the posts, going forward', crossing(G, { x: 0, z: -1 }, { x: 0, z: 1 }) === 'through' && crossing(G, { x: 5.9, z: -1 }, { x: 5.9, z: 1 }) === 'through' && crossing(G, { x: -5.9, z: -0.2 }, { x: -5.9, z: 0.2 }) === 'through');
  ok('a post is given half a metre and a little: 6.59 m from the middle of a 12 m gate is through, 6.61 is past', crossing(G, { x: 6, z: -1 }, { x: 6, z: 1 }) === 'through' && crossing(G, { x: 6.59, z: -1 }, { x: 6.59, z: 1 }) === 'through' && crossing(G, { x: 6.61, z: -1 }, { x: 6.61, z: 1 }) === 'past');
  ok('past: across the line outside the posts going forward, and close by: within twelve metres of the post (18 m from the middle of a 12 m gate)', crossing(G, { x: 10, z: -1 }, { x: 10, z: 1 }) === 'past' && crossing(G, { x: -17.9, z: -1 }, { x: -17.9, z: 1 }) === 'past');
  ok('further off it is nothing to do with the gate (a boat rounding a float, a way that crosses the line off to one side)', crossing(G, { x: 18.1, z: -1 }, { x: 18.1, z: 1 }) === 'none' && crossing(G, { x: -35, z: -1 }, { x: -35, z: 1 }) === 'none' && crossing(G, { x: 30, z: -1 }, { x: 30, z: 1 }, 20) === 'none' && crossing(G, { x: 30, z: -1 }, { x: 30, z: 1 }, 60) === 'past');
  ok('a wider gate reaches further: a craft\'s 18 m gate is passed within 21 m of its middle', crossing({ ...G, width: 18 }, { x: 20.9, z: -1 }, { x: 20.9, z: 1 }) === 'past' && crossing({ ...G, width: 18 }, { x: 21.1, z: -1 }, { x: 21.1, z: 1 }) === 'none');
  ok('between the posts counts from either side (a rowed boat may come to her gate from beyond it); outside them, coming back is nothing', crossing(G, { x: 0, z: 1 }, { x: 0, z: -1 }) === 'through' && crossing(G, { x: 10, z: 1 }, { x: 10, z: -1 }) === 'none');
  ok('nor is moving without reaching the line, or beyond it already', crossing(G, { x: 0, z: -3 }, { x: 0, z: -1 }) === 'none' && crossing(G, { x: 0, z: 1 }, { x: 0, z: 3 }) === 'none' && crossing(G, { x: 0, z: 0 }, { x: 0, z: 1 }) === 'none');
  ok('arriving exactly on the line is across it', crossing(G, { x: 0, z: -1 }, { x: 0, z: 0 }) === 'through');
  ok('where a slanting path meets the line is what counts', crossing(G, { x: -10, z: -5 }, { x: 10, z: 5 }) === 'through' && crossing(G, { x: 0, z: -1 }, { x: 20, z: 1 }) === 'past' && crossing(G, { x: 20, z: -1 }, { x: 0, z: 0.0001 }) === 'through');
  ok('a turned gate is crossed along the way it faces (through it from either side, past it only going forward)', crossing(e, { x: -1, z: 0 }, { x: 1, z: 0 }) === 'through' && crossing(e, { x: -1, z: 8 }, { x: 1, z: 8 }) === 'past' && crossing(e, { x: -2, z: -1 }, { x: -2, z: 1 }) === 'none' && crossing(e, { x: 1, z: 0 }, { x: -1, z: 0 }) === 'through' && crossing(e, { x: 1, z: 8 }, { x: -1, z: 8 }) === 'none');
  ok('a wider gate lets a wider swimmer through', crossing({ ...G, width: 18 }, { x: 8.5, z: -1 }, { x: 8.5, z: 1 }) === 'through' && crossing(G, { x: 8.5, z: -1 }, { x: 8.5, z: 1 }) === 'past');
}

// ------------------------------------------------------------------ what a card asks, and how its number reads
{
  const plain: OutingEvent = { id: 'plain', body: 'dolphin', name: 'Plain', effort: 'easy', seconds: [30, 60], usesLegs: false, unit: 'm', needs: { depth: 8, room: 60, place: 'wreck', chapter: 2 }, begin() {}, update() {}, number: () => 0, end: () => 1 };
  const bare: OutingEvent = { ...plain, id: 'bare', needs: undefined };
  ok('a card with only the kernel\'s `needs` is asked for its room, its depth and its place', JSON.stringify(courseNeeds(plain, 40, 4)) === JSON.stringify({ room: 60, depth: 8, at: 'wreck' }), courseNeeds(plain, 40, 4));
  ok('a card that asks nothing of the water is given a gate where the player is', (() => { const n = courseNeeds(bare, 40, 4); return n.room === undefined && n.depth === undefined && n.at === undefined; })());
  let got: [number, number] | null = null;
  const own: OutingEvent = { ...plain, id: 'own', course: (s, p) => { got = [s, p]; return { room: s * p, depth: 5 }; } };
  ok('a card with its own course() is asked that, with how long it will run and the player\'s pace', JSON.stringify(courseNeeds(own, 50, 3.5)) === JSON.stringify({ room: 175, depth: 5 }) && got !== null && got[0] === 50 && got[1] === 3.5);
  ok('higher is better unless the card says lower', better(plain) === 'higher' && better({ ...plain, better: 'lower' }) === 'lower' && better(lighthouseRun()) === 'lower' && better(porpoiseSprintStandIn()) === 'lower' && better(podRun()) === 'higher');
  const sec: OutingEvent = { ...plain, unit: 's' }, pass: OutingEvent = { ...plain, unit: 'passes' };
  ok('a number reads as it should: whole seconds and passes, one decimal for the rest, whole above a hundred', formatNumber(sec, 41.6) === '42' && formatNumber(pass, 5) === '5' && formatNumber(plain, 6.74) === '6.7' && formatNumber(plain, 99.96) === '100.0' && formatNumber(plain, 226.4) === '226' && formatNumber(plain, -150.6) === '-151' && formatNumber(plain, 0) === '0.0');
  ok('a number that is not a number is a dash', formatNumber(plain, NaN) === '—' && formatNumber(sec, Infinity) === '—');
  ok('a card\'s own format wins: the lighthouse run is minutes and seconds, the sprint and the crossing one decimal', formatNumber(lighthouseRun(), 74.5) === '1:14.5' && formatNumber(lighthouseRun(), 125) === '2:05.0' && formatNumber(lighthouseRun(), 59.94) === '0:59.9' && formatNumber(porpoiseSprintStandIn(), 35.26) === '35.3' && formatNumber(crossingStandIn('scull', () => 0), 4) === '4.0');
  const c = choiceOf(lighthouseRun());
  ok('what the composer is told of a card is the card', c.id === 'lighthouse-run' && c.body === 'dolphin' && c.effort === 'steady' && c.seconds[0] === 70 && c.seconds[1] === 170 && c.usesLegs && c.unit === 's' && c.peak === true && c.special === true && choiceOf(escort()).peak === false && choiceOf(podRun()).special === undefined);
}

// ------------------------------------------------------------------ every card is a card
{
  const cards: OutingEvent[] = [podRun(), againstTheTide(), escort(), narrows(), lighthouseRun(), breachLineStandIn(() => 0), deepHoldStandIn(), porpoiseSprintStandIn(), crossingStandIn('scull', () => 0)];
  const reg = new EventRegistry();
  let threw = '';
  try { for (const c of cards) reg.add(c); } catch (e) { threw = String(e); }
  ok('the kernel\'s registry takes all nine cards (ids distinct, seconds a real range)', threw === '' && reg.list().length === 9 && new Set(cards.map((c) => c.id)).size === 9, threw);
  ok('every card has a name, a unit, an effort, and seconds between 20 and 180', cards.every((c) => c.name.length > 3 && c.unit.length > 0 && ['easy', 'steady', 'hard'].includes(c.effort) && c.seconds[0] >= 20 && c.seconds[1] <= 180 && c.seconds[0] < c.seconds[1]), cards.map((c) => `${c.id} ${c.seconds}`));
  ok('the four stand-ins say that they are stand-ins, and the pace events do not', cards.filter((c) => c.standIn).map((c) => c.id).sort().join() === 'breach-line,crossing,deep-hold,porpoise-sprint');
  ok('only the lighthouse run is special, and it and no other keeps a ghost by name; the easy ones are never the peak', cards.filter((c) => c.special).map((c) => c.id).join() === 'lighthouse-run' && cards.filter((c) => c.ghost === true).map((c) => c.id).join() === 'lighthouse-run' && cards.filter((c) => c.peak === false).map((c) => c.id).sort().join() === 'crossing,escort,narrows');
  ok('only the escort is taken by coming near, and it has something to come near once it is told where she is', cards.filter((c) => c.accept === 'near').map((c) => c.id).join() === 'escort' && escort().target!() === null);
  ok('every card gives a starting par or none, never a nonsense one', cards.every((c) => { const p = c.par0 ? c.par0(45, 4.2) : null; return p === null || (Number.isFinite(p) && p > 0); }), cards.map((c) => `${c.id}:${c.par0 ? c.par0(45, 4.2) : 'none'}`));
  ok('a rowing stand-in is for the boat it is given', crossingStandIn('rowboat', () => 0).body === 'rowboat' && crossingStandIn('scull', () => 0).body === 'scull');
  ok('ending a card that never began does not throw and gives a mark', cards.every((c) => { try { const fresh = [podRun(), againstTheTide(), escort(), narrows(), lighthouseRun(), breachLineStandIn(() => 0), deepHoldStandIn(), porpoiseSprintStandIn(), crossingStandIn('scull', () => 0)].find((x) => x.id === c.id)!; const m = fresh.end(); if (fresh.abandon) fresh.abandon(); fresh.update(0.1); return m >= 0 && m <= 3; } catch { return false; } }));
}

// ------------------------------------------------------------------ the pod run
{
  const card = podRun();
  ok('it asks for room to run its time at the player\'s own easy pace (never under 3 m/s nor over 5.4), in three metres of water', JSON.stringify(card.course!(40, 4)) === JSON.stringify({ room: 184, depth: 3 }) && card.course!(40, 9).room === 240 && card.course!(40, 1).room === 144);
  ok('its starting par is most of its time (a swimmer who holds the rhythm is in the pod for most of the run)', card.par0!(40, 4) === 34 && card.par0!(75, 4) === 64, [card.par0!(40, 4), card.par0!(75, 4)]);
  // a player who keeps with the pod: a few metres behind its leader, wherever she is
  const w = world(card, { course: STRAIGHT(300), seconds: 40, par: 24 });
  card.begin(w.ctx);
  let maxGap = 0;
  for (let t = 0; t < 40 - 1e-9; t += DT) {
    const lead = w.luma.stations[w.luma.stations.length - 1];
    const want = lead ? lead.z - 4 : 3;
    const step = Math.max(-0.6, Math.min(0.6, want - w.P.z));
    w.P.z += step; w.P.speed = Math.abs(step) / DT;
    card.update(DT);
    const cue = card.cue!(); if (cue) w.cues.add(cue);
    const l2 = w.luma.stations[w.luma.stations.length - 1];
    maxGap = Math.max(maxGap, Math.abs(l2.z - 4 - w.P.z));
  }
  ok('a player who keeps with the pod is in it for nearly all of its time', card.number() >= 38 && card.number() <= 40 && maxGap < 5, { seconds: card.number(), furthestFromItsMiddle: +maxGap.toFixed(1) });
  const lead = w.luma.stations[w.luma.stations.length - 1], p1 = w.pod[0].stations[w.pod[0].stations.length - 1], p2 = w.pod[1].stations[w.pod[1].stations.length - 1];
  ok('Luma is stationed at its head and the two others on her quarters, one each side, a little deeper', w.luma.stations.length >= 399 && p1.z < lead.z - 3 && p2.z < lead.z - 3 && p1.x * p2.x < 0 && Math.abs(p1.x) > 2 && (p1.depth ?? 0) > 1.4 && (p2.depth ?? 0) > 1.4, { lead, p1, p2 });
  ok('the pod swims at the player\'s own easy pace: about 4 m/s here', (() => { const a = w.luma.stations[100], b = w.luma.stations[350]; const v = (b.z - a.z) / 25; return v > 3.7 && v < 4.7; })(), +(((w.luma.stations[350].z - w.luma.stations[100].z)) / 25).toFixed(2));
  ok('with the pod, the cue says so', w.cues.has('In the pod. Hold it there.') && !w.cues.has('You have left them behind. Let them come up.'), [...w.cues]);
  const m = card.end();
  ok('it ends with a mark against the player\'s par (39 s against 24 is spring tide) and gives the swimmers back', m === 3 && w.luma.released === 1 && w.pod[0].released === 1 && w.pod[1].released === 1, { m, released: [w.luma.released, w.pod[0].released, w.pod[1].released] });

  // a player forty metres behind
  const far = podRun(), wf = world(far, { course: STRAIGHT(300), seconds: 40, start: { x: 0, z: -40 } });
  far.begin(wf.ctx);
  let widest = 0;
  for (let t = 0; t < 40 - 1e-9; t += DT) {
    const l = wf.luma.stations[wf.luma.stations.length - 1];
    wf.P.z = (l ? l.z : 7) - 40; wf.P.speed = 2;
    far.update(DT);
    const cue = far.cue!(); if (cue) wf.cues.add(cue);
    widest = Math.max(widest, wf.luma.stations[wf.luma.stations.length - 1].z - wf.P.z);
  }
  ok('a player who stays forty metres behind is never in it', far.number() === 0, far.number());
  ok('and is told the pod is just ahead, which eases to let them come up (half its pace)', wf.cues.has('The pod is just ahead. Find their rhythm.') && (() => { const a = wf.luma.stations[200], b = wf.luma.stations[390]; const v = (b.z - a.z) / 19; return v > 1.7 && v < 2.4; })(), { cues: [...wf.cues], pace: +((wf.luma.stations[390].z - wf.luma.stations[200].z) / 19).toFixed(2), widest: +widest.toFixed(1) });
  far.abandon!();
  ok('leaving it gives the swimmers back too', wf.luma.released === 1 && wf.pod[0].released === 1 && wf.pod[1].released === 1);
  ok('no par yet: finishing is low water', (() => { const c = podRun(), x = world(c, { course: STRAIGHT(300), seconds: 40 }); c.begin(x.ctx); wait(c, x, 5, 2); return c.end() === 1; })());

  // a player who stops in the middle of the pod is not swimming with it
  const still = podRun(), ws = world(still, { course: STRAIGHT(300), seconds: 40 });
  still.begin(ws.ctx);
  wait(still, ws, 3, 0);
  ok('a player who is not moving is not counted, however near', still.number() === 0);
  // a player who sprints ahead leaves it, and is told
  const ahead = podRun(), wa = world(ahead, { course: STRAIGHT(300), seconds: 40 });
  ahead.begin(wa.ctx);
  swim(ahead, wa, { x: 0, z: 120 }, 9);
  const n1 = ahead.number();
  wait(ahead, wa, 4, 1);
  ok('one who races ahead is out of it, and is told to let them come up', n1 <= 4 && wa.cues.has('You have left them behind. Let them come up.'), { seconds: n1, cues: [...wa.cues] });
  // with no companions in the build it still runs and counts
  const alone = podRun(), wl = world(alone, { course: STRAIGHT(300), seconds: 40, noLuma: true });
  alone.begin(wl.ctx);
  swim(alone, wl, { x: 0, z: 150 }, 4);
  ok('with no companions in the build it still runs, and still counts', alone.number() >= 30 && alone.end() >= 1, alone.number());
  // a course that comes back beside itself: the player on the way out is not put on the way home
  const fold = podRun(), wo = world(fold, { course: FOLDED, seconds: 40, start: { x: 2.6, z: 0 } });
  fold.begin(wo.ctx);
  swim(fold, wo, { x: 2.6, z: 70 }, 4);
  ok('on a course that comes back beside itself a player on the way out is still with the pod, not ahead of it', fold.number() >= 14 && !wo.cues.has('You have left them behind. Let them come up.') && wo.luma.stations[wo.luma.stations.length - 1].z > 60 && wo.luma.stations[wo.luma.stations.length - 1].x < 1, { seconds: fold.number(), cues: [...wo.cues], leader: wo.luma.stations[wo.luma.stations.length - 1] });
}

// ------------------------------------------------------------------ against the tide
{
  const card = againstTheTide();
  ok('it asks for room a strong swimmer cannot run out of (6.4 m for every second, and 30), in three metres of water', JSON.stringify(card.course!(40, 4)) === JSON.stringify({ room: 286, depth: 3 }) && card.course!(60, 9).room === 414);
  ok('its starting par is a quarter more way than the player\'s easy pace would make (pace kept between 2.8 and 5.2)', card.par0!(40, 4.2) === 210 && card.par0!(40, 9) === 260 && card.par0!(40, 1) === 140);
  const w = world(card, { course: STRAIGHT(300), seconds: 40, par: 200 });
  card.begin(w.ctx);
  const b0 = w.markers.get('cur:tide:0'), b1 = w.markers.get('cur:tide:1'), l0 = w.markers.get('cur:tide:l0'), l1 = w.markers.get('cur:tide:l1');
  ok('the player\'s own usual and what would clearly beat it stand as two buoys on the course, with their names', !!b0 && !!b1 && b0.kind === 'buoy' && near(b0.z, 200) && near(b1.z, 224) && near(b0.x, 0) && !!l0 && !!l1 && l0.label === 'high water' && l1.label === 'spring tide' && l0.kind === 'label', { b0, b1 });
  swim(card, w, { x: 0, z: 57.3 }, 5);
  ok('the number is the metres made along the course', card.number() === 57, card.number());
  swim(card, w, { x: 0, z: 40 }, 3);
  ok('drifting back takes nothing away', card.number() === 57, card.number());
  swim(card, w, { x: 4, z: 120 }, 5);
  ok('and it is way made ALONG the course: four metres to the side is no further on', card.number() === 120, card.number());
  ok('Luma paces the player\'s par beside them, a little better than their usual', w.luma.stations.length > 100 && (() => { const s = w.luma.stations[w.luma.stations.length - 1]; return near(s.speed, (200 * 1.05) / 40) && Math.abs(s.x - 4) < 1e-6; })(), w.luma.stations[w.luma.stations.length - 1]);
  ok('it is not over while there is course left', card.done!() === false);
  ok('its cue is about the tide and the rhythm', w.cues.has('The tide is against you. Lean on your rhythm.') && w.cues.has('Hold it. Every length counts.'), [...w.cues]);
  const m = card.end();
  ok('it ends with its mark (120 m against a par of 200 is low water), takes its buoys in and gives Luma back', m === 1 && ids(w.markers, 'cur:tide:').length === 0 && w.luma.released === 1, { m, left: ids(w.markers, 'cur:tide:') });
  const marks = [[196, 1], [198, 2], [200, 2], [223, 2], [225, 3], [150, 1]].map(([made, want]) => { const c = againstTheTide(), x = world(c, { course: STRAIGHT(300), seconds: 40, par: 200 }); c.begin(x.ctx); swim(c, x, { x: 0, z: made }, 6); return c.end() === want; });
  ok('high water at par (and within a metre and a half of every hundred under it), spring tide past twelve percent over, low water below', marks.every(Boolean), marks);
  // a strong swimmer runs out of course: the event is over
  const fast = againstTheTide(), wf = world(fast, { course: STRAIGHT(300), seconds: 40 });
  fast.begin(wf.ctx);
  swim(fast, wf, { x: 0, z: 296.5 }, 8);
  ok('it is over when the course is swum to within three metres of its end', fast.done!() === false && (swim(fast, wf, { x: 0, z: 297.5 }, 8), fast.done!() === true) && fast.number() === 298);
  ok('with no par there are no buoys and nobody pacing, and finishing is low water', ids(wf.markers, 'cur:tide:').length === 0 && wf.luma.stations.length === 0 && fast.end() === 1);
  // a mark that would stand past the end of the course is not placed
  const short = againstTheTide(), wsh = world(short, { course: STRAIGHT(210), seconds: 40, par: 200 });
  short.begin(wsh.ctx);
  ok('a buoy that would stand beyond the end of the course is not put out', ids(wsh.markers, 'cur:tide:').join() === 'cur:tide:0,cur:tide:l0');
  short.abandon!();
  ok('leaving it takes the buoys in too', ids(wsh.markers, 'cur:tide:').length === 0 && wsh.luma.released === 1);
  // begun a little way down the course: way is counted from there
  const mid = againstTheTide(), wm = world(mid, { course: STRAIGHT(300), seconds: 40, start: { x: 0, z: 12 } });
  mid.begin(wm.ctx);
  swim(mid, wm, { x: 0, z: 62 }, 5);
  ok('way is counted from where the player was when it began', mid.number() === 50, mid.number());
  // a course that comes back beside itself gives no credit for the way home
  const fold = againstTheTide(), wo = world(fold, { course: FOLDED, seconds: 40, start: { x: 2.6, z: 0 } });
  fold.begin(wo.ctx);
  swim(fold, wo, { x: 2.6, z: 50 }, 5);
  ok('on a course that comes back beside itself, fifty metres out is fifty metres made, not a hundred and fifty', fold.number() === 50 && fold.done!() === false, fold.number());
  swim(fold, wo, { x: 2.6, z: 100 }, 5); swim(fold, wo, { x: 5, z: 100 }, 5); swim(fold, wo, { x: 5, z: 30 }, 5);
  ok('and the way home counts when it is swum', fold.number() === 175, fold.number());
}

// ------------------------------------------------------------------ the escort
{
  const card = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  const w = world(card, { course: [{ x: 0, z: 0 }, { x: 0, z: 1 }], seconds: 40, par: 20, start: { x: 10, z: 0 } });
  ok('until it is told where she is there is nothing to come near', card.target!() === null);
  card.bind(() => (w.whale.at ? { x: w.whale.at.x, z: w.whale.at.z } : null));
  w.whale.at = { x: 0, y: -3, z: 0 };
  ok('once told, its target is the humpback', JSON.stringify(card.target!()) === JSON.stringify({ x: 0, z: 0 }));
  card.begin(w.ctx);
  ok('Luma is let go: the humpback sets the pace', w.luma.released === 1);
  w.P.y = -3;
  wait(card, w, 10.05);
  ok('ten metres from her, at her depth: alongside, and the cue says how her pace is kept', card.number() === 10 && card.cue!() === 'Beside her. A few beats, then glide: she sets the pace.', card.number());
  w.P.x = 25;
  wait(card, w, 10);
  ok('twenty-five metres off to one side is not alongside, and the cue says to come in', card.number() === 10 && card.cue!() === 'She is just there. Come in beside her.', card.number());
  w.P.x = 18.9;
  wait(card, w, 3);
  w.P.x = 19.2;
  wait(card, w, 3);
  ok('the line is at nineteen metres', card.number() === 13, card.number());
  w.P.x = 10; w.P.y = -14.1;
  wait(card, w, 5);
  ok('nor is being more than eleven metres above or below her', card.number() === 13, card.number());
  w.P.y = -13.9;
  wait(card, w, 2);
  ok('(eleven metres under her still is)', card.number() === 15, card.number());
  w.whale.at = null;
  wait(card, w, 5);
  ok('when she is gone nothing is counted, and nothing breaks', card.number() === 15 && card.target!() === null);
  ok('fifteen seconds against a par of twenty is low water; a starting par is half its time', card.end() === 1 && card.par0!(40, 4) === 20 && card.par0!(90, 4) === 45);
  ok('it asks six metres of water and no course', JSON.stringify(courseNeeds(card, 40, 4)) === JSON.stringify({ depth: 6 }));
  const fresh = escort();
  ok('a fresh card has no memory of the last one', fresh.number() === 0 && fresh.target!() === null);
}

// ------------------------------------------------------------------ the escort's water is a lane along her course (2026-12-25)
// She travels at 1.5 m/s at the surface; with 01's verb the dolphin has no steady pace between a drift (0.4 m/s) and the slowest
// counted rhythm (4.8 m/s). Nobody can swim at her pace, so "within 19 m of her, any way round" could be kept only by circling her.
{
  const frame = besideWhale({ x: 5, z: 30 }, { x: 0, z: 0, yaw: 0 }), turned = besideWhale({ x: 30, z: -5 }, { x: 0, z: 0, yaw: Math.PI / 2 });
  ok('where a swimmer is in her frame: metres ahead along her heading, and to one side of her line (whichever way she heads)', Math.abs(frame.ahead - 30) < 1e-9 && Math.abs(frame.side - 5) < 1e-9 && Math.abs(turned.ahead - 30) < 1e-9 && Math.abs(Math.abs(turned.side) - 5) < 1e-9, { frame, turned });
  const mk = () => { const card = escort() as OutingEvent & { bind(fn: () => Pt | null): void }; const w = world(card, { course: [{ x: 0, z: 0 }, { x: 0, z: 1 }], seconds: 45, par: 20, start: { x: 8, z: 0 } }); card.bind(() => (w.whale.at ? { x: w.whale.at.x, z: w.whale.at.z } : null)); w.whale.at = { x: 0, y: -3, z: 0 }; w.P.y = -3; card.begin(w.ctx); return { card, w }; };
  // (the world's humpback heads up +z: yaw 0)
  const a = mk();
  a.w.P.z = 40; wait(a.card, a.w, 5.05);
  ok('forty metres on ahead of her, on her course: still with her, and the cue says she will come alongside', a.card.number() === 5 && a.card.cue!() === 'Ahead of her. Glide, and she comes alongside.', a.card.number());
  a.w.P.z = 61; wait(a.card, a.w, 5);
  ok('more than sixty metres ahead is run on ahead: nothing counted, and the cue says to rest and let her come up', a.card.number() === 5 && a.card.cue!() === 'You have run on ahead. Rest, and let her come up.', [a.card.number(), a.card.cue!()]);
  a.w.P.z = -20; wait(a.card, a.w, 5);
  ok('more than a length astern of her is not with her either, and the cue says she is ahead', a.card.number() === 5 && a.card.cue!() === 'She is just ahead. Come up beside her.');
  a.w.P.z = -18; wait(a.card, a.w, 3.05);
  ok('(just astern, inside a length, is)', a.card.number() === 8);
  a.w.P.z = 40; a.w.P.x = 20; wait(a.card, a.w, 4);
  ok('ahead of her but well off her line (twenty metres to one side) is not escorting her', a.card.number() === 8);

  // an ordinary swimmer, who NEVER TURNS: four seconds of the slowest counted rhythm (4.8 m/s), then six of drifting (0.4 m/s), beside a humpback making 1.5 m/s
  const play = (swim: (t: number) => number, seconds: number): { inLane: number; cues: Set<string>; aheadMost: number; aheadLeast: number } => {
    const { card, w } = mk();
    let n = 0, most = -Infinity, least = Infinity;
    for (let t = 0; t < seconds; t += DT) {
      w.whale.at!.z += 1.5 * DT;
      w.P.z += swim(t) * DT;
      card.update(DT);
      const c = card.cue!(); if (c) w.cues.add(c);
      const f = besideWhale(w.P, { x: w.whale.at!.x, z: w.whale.at!.z, yaw: 0 });
      most = Math.max(most, f.ahead); least = Math.min(least, f.ahead);
      n = card.number();
    }
    return { inLane: n, cues: w.cues, aheadMost: Math.round(most), aheadLeast: Math.round(least) };
  };
  const glide = play((t) => (t % 10 < 4 ? 4.8 : 0.4), 45);
  ok('a swimmer who takes four seconds of the slowest counted rhythm and then glides for six, and never turns, is with her for all forty-five seconds', glide.inLane >= 44 && glide.aheadMost <= 60 && glide.aheadLeast >= -19, glide);
  const on = play(() => 4.8, 45);
  ok('one who never stops kicking runs out of her water ahead after about eighteen seconds, and is told to rest and let her come up (not to turn back)', on.inLane >= 16 && on.inLane <= 20 && on.cues.has('You have run on ahead. Rest, and let her come up.'), { inLane: on.inLane, cues: [...on.cues] });
  const rested = play((t) => (t < 18 ? 4.8 : 0.4), 90);
  ok('and when they do rest she comes up to them: they are with her again for the last half-minute, without a turn', rested.inLane >= 18 + 28, rested);
  // as it was: within nineteen metres of her, any way round. The same swimmer who glides, counted that way:
  const old = (() => { let n = 0, wz = 0, pz = 0; for (let t = 0; t < 45; t += DT) { wz += 1.5 * DT; pz += (t % 10 < 4 ? 4.8 : 0.4) * DT; if (Math.hypot(8, pz - wz) <= 19) n += DT; } return Math.floor(n); })();
  ok('(by the rule as it was, that same swimmer was "beside her" for only about a third of it: the rest was to be made up by turning back)', old < 22, { old, now: glide.inLane });
}

// ------------------------------------------------------------------ the narrows
{
  const card = narrows();
  ok('it asks for a course of four-fifths of its time at the player\'s pace, never under 110 m nor over 220', JSON.stringify(card.course!(50, 4)) === JSON.stringify({ room: 160, depth: 3 }) && card.course!(35, 3).room === 110 && card.course!(70, 5).room === 220 && card.course!(70, 9).room === 220);
  const gatesOf = (m: Markers): Gate[] => m.list().filter((x) => x.id.startsWith('cur:narrows:')).sort((a, b) => Number(a.id.split(':')[2]) - Number(b.id.split(':')[2])).map((x) => ({ x: x.x, z: x.z, psi: x.psi ?? 0, width: x.width ?? 8 }));
  /** swim the line, through or wide of each gate as told; returns how many gates there were */
  const thread = (c: OutingEvent, w: World, miss: number[] = []): number => {
    let n = 0;
    for (let guard = 0; guard < 12 && !c.done!(); guard++) {
      const g = gatesOf(w.markers)[0];
      if (!g) break;
      const off = miss.includes(n) ? 11 : 0;
      swim(c, w, { x: g.x + off, z: g.z - 3 }, 4);
      swim(c, w, { x: g.x + off, z: g.z + 3 }, 4);
      n++;
    }
    return n;
  };
  const w = world(card, { course: STRAIGHT(150), seconds: 50, par: 4 });
  card.begin(w.ctx);
  const first3 = gatesOf(w.markers);
  ok('the next three gates stand at a time, alternately to one side and the other of the line', first3.length === 3 && near(first3[0].x, 6.5) && near(first3[1].x, -6.5) && near(first3[2].x, 6.5) && near(first3[0].z, 20) && near(first3[1].z, 44) && first3.every((g) => g.width === 8 && near(g.psi, 0)), first3);
  ok('before the first gate the cue says what to do', card.cue!() === 'Thread the gates. Lean early, and wide.' && card.number() === 0 && card.done!() === false);
  const n = thread(card, w);
  ok('a hundred and fifty metres is six gates; threading every one is six clean passes, and then it is over', n === 6 && card.number() === 6 && card.done!() === true && card.cue!() === '6 of 6 clean', { gates: n, clean: card.number(), cue: card.cue!() });
  ok('gates that have been passed are taken in', ids(w.markers, 'cur:narrows:').length === 0);
  ok('six against a par of four is spring tide, and the line is cleared', card.end() === 3 && ids(w.markers, 'cur:narrows:').length === 0 && w.luma.released === 1);
  const c2 = narrows(), w2 = world(c2, { course: STRAIGHT(150), seconds: 50, par: 6 });
  c2.begin(w2.ctx);
  const n2 = thread(c2, w2, [2]);
  ok('passing wide of one gate is one fewer, and the line goes on to the next', n2 === 6 && c2.number() === 5 && c2.done!() === true && c2.cue!() === '5 of 6 clean', { gates: n2, clean: c2.number() });
  ok('five against a par of six is low water', c2.end() === 1);
  ok('part of the way down, the cue counts', (() => { const c = narrows(), x = world(c, { course: STRAIGHT(150), seconds: 50 }); c.begin(x.ctx); const g = gatesOf(x.markers); swim(c, x, { x: g[0].x, z: g[0].z + 3 }, 4); swim(c, x, { x: g[1].x, z: g[1].z + 3 }, 4); return c.cue!() === '2 clean. 4 to go.' && ids(x.markers, 'cur:narrows:').join() === 'cur:narrows:2,cur:narrows:3,cur:narrows:4'; })());
  const count = (len: number): number => { const c = narrows(), x = world(c, { course: STRAIGHT(len), seconds: 50 }); c.begin(x.ctx); return thread(c, x); };
  ok('a short course has four gates and a long one seven, never fewer nor more', count(100) === 4 && count(110) === 4 && count(190) === 7 && count(300) === 7, [count(100), count(110), count(190), count(300)]);
  // thin water to one side: the gates go to the other, or onto the line
  const c3 = narrows(), w3 = world(c3, { course: STRAIGHT(150), seconds: 50, depthAt: (x) => (x > 3 ? 1 : 10) });
  c3.begin(w3.ctx);
  ok('where the water is thin to one side the gates stand to the other', gatesOf(w3.markers).every((g) => near(g.x, -6.5)), gatesOf(w3.markers).map((g) => g.x));
  const c4 = narrows(), w4 = world(c4, { course: STRAIGHT(150), seconds: 50, depthAt: (x) => (Math.abs(x) > 3 ? 1 : 10) });
  c4.begin(w4.ctx);
  ok('and where it is thin on both they stand on the line itself', gatesOf(w4.markers).every((g) => near(g.x, 0)));
  c4.abandon!();
  ok('leaving it takes every gate in', ids(w4.markers, 'cur:narrows:').length === 0);
  // a turning course: each gate faces along the course where it stands
  const bend: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 60 }, { x: 90, z: 60 }];
  const c5 = narrows(), w5 = world(c5, { course: bend, seconds: 50 });
  c5.begin(w5.ctx);
  const n5 = thread2(c5, w5);
  function thread2(c: OutingEvent, x: World): number {
    let k = 0;
    for (let guard = 0; guard < 12 && !c.done!(); guard++) {
      const g = gatesOf(x.markers)[0];
      if (!g) break;
      const fx = Math.sin(g.psi), fz = Math.cos(g.psi);
      swim(c, x, { x: g.x - fx * 3, z: g.z - fz * 3 }, 4);
      swim(c, x, { x: g.x + fx * 3, z: g.z + fz * 3 }, 4);
      k++;
    }
    return k;
  }
  ok('on a course that turns, each gate faces along the course where it stands and can be threaded', n5 >= 4 && c5.number() === n5 && c5.done!() === true, { gates: n5, clean: c5.number() });
  ok('its starting par is four clean passes', narrows().par0!(50, 4) === 4);
}

// ------------------------------------------------------------------ the lighthouse run
{
  const card = lighthouseRun();
  ok('its course is the same line of anchors every time, from the pier head to the point', JSON.stringify(card.course!(90, 4)) === JSON.stringify({ via: LIGHTHOUSE_COURSE, depth: 3 }) && LIGHTHOUSE_COURSE[0] === 'pier' && LIGHTHOUSE_COURSE[LIGHTHOUSE_COURSE.length - 1] === 'point' && card.needs!.chapter === 6);
  const course: Pt[] = [{ x: 40, z: 60 }, { x: 22, z: 104 }, { x: 76, z: 164 }, { x: 104, z: 220 }, { x: 186, z: 334 }];
  const len = lineLength(course);
  const w = world(card, { course, seconds: 120, par: 80 });
  card.begin(w.ctx);
  swim(card, w, course[1], 5); swim(card, w, course[2], 5);
  ok('part of the way out it is not over, and the number is the time so far', card.done!() === false && card.number() > 20 && card.number() < 30, card.number());
  ok('an unfinished run is not a time: no mark', (() => { const c = lighthouseRun(), x = world(c, { course, seconds: 120, par: 80 }); c.begin(x.ctx); swim(c, x, course[2], 5); return c.end() === 0; })());
  swim(card, w, course[3], 5); swim(card, w, { x: 180, z: 326 }, 5);
  ok('it is over within a few metres of the point', card.done!() === true, { number: card.number(), courseLength: Math.round(len) });
  const t = card.number();
  wait(card, w, 5);
  ok('and the clock stops there', card.number() === t && Math.abs(t - (len - 10) / 5) < 2.5, { t, expected: +((len - 10) / 5).toFixed(1) });
  ok('a time of about a minute against a par of eighty seconds is spring tide (eight percent under is enough)', card.end() === 3, t);
  const slow = lighthouseRun(), ws = world(slow, { course, seconds: 170, par: 75 });
  slow.begin(ws.ctx);
  for (const p of course.slice(1)) swim(slow, ws, p, 4.05);
  ok('a time over par is low water; one inside it, high water', slow.done!() && slow.end() === 1 && (() => { const c = lighthouseRun(), x = world(c, { course, seconds: 170, par: 79.5 }); c.begin(x.ctx); for (const p of course.slice(1)) swim(c, x, p, 4.05); return c.end() === 2; })(), slow.number());
  ok('its one cue is about the place', card.cue!() === 'Out to the point, the way you always go.');
}

// ------------------------------------------------------------------ the stand-ins
{
  // the breach line: the air leapt while it runs
  const air = { total: 12.4 };
  const card = breachLineStandIn(() => air.total);
  const w = world(card, { course: STRAIGHT(120), seconds: 50, par: 6.5 });
  card.begin(w.ctx);
  const buoys = w.markers.list().filter((m) => m.id.startsWith('cur:line:'));
  ok('the breach line puts five buoys out beside its course', buoys.length === 5 && buoys.every((b) => b.kind === 'buoy' && near(b.x, 5)) && near(buoys[0].z, 16) && near(buoys[4].z, 112), buoys.map((b) => [b.x, b.z]));
  ok('air leapt before it began does not count', card.number() === 0);
  air.total += 1.94; card.update(DT);
  air.total += 2.31; card.update(DT);
  ok('its number is the metres of air leapt while it runs', card.number() === 4.3 || near(card.number(), 4.2, 0.051), card.number());
  air.total += 2.3;
  ok('6.5 m against a par of 6.5 is high water, and the buoys are taken in', near(card.number(), 6.5, 0.051) && card.end() === 2 && ids(w.markers, 'cur:line:').length === 0, card.number());
  ok('its starting par is about one leap of the game\'s present height every thirteen seconds; it asks 120 m of water eight metres deep', card.par0!(50, 4) === 7.5 && card.par0!(40, 4) === 6 && JSON.stringify(card.course!(50, 4)) === JSON.stringify({ room: 120, depth: 8 }));
  const left = breachLineStandIn(() => 0), wl = world(left, { course: STRAIGHT(120) });
  left.begin(wl.ctx); left.abandon!();
  ok('leaving it takes the buoys in', ids(wl.markers, 'cur:line:').length === 0);

  // the deep hold: seconds below five metres, over the place
  const deep = deepHoldStandIn();
  const wd = world(deep, { course: [{ x: 0, z: 0 }, { x: 0, z: 1 }], seconds: 40, par: 18 });
  deep.begin(wd.ctx);
  wd.P.depth = 4.9; wait(deep, wd, 5);
  ok('4.9 m down is not deep enough, and the cue says to go down', deep.number() === 0 && deep.cue!() === 'Down into the blue, and stay with it.');
  wd.P.depth = 5; wait(deep, wd, 10.05);
  ok('five metres down, over the place: held, and the cue says to hold', deep.number() === 10 && deep.cue!() === 'Hold there. The light is waiting above.', deep.number());
  wd.P.x = 46; wait(deep, wd, 5);
  ok('forty-six metres from the place does not count, however deep', deep.number() === 10, deep.number());
  wd.P.x = 44; wd.P.depth = 12; wait(deep, wd, 8);
  ok('forty-four metres does', deep.number() === 18, deep.number());
  ok('eighteen seconds against a par of eighteen is high water; its starting par is 45 % of its time; it asks ten metres of water', deep.end() === 2 && deep.par0!(40, 4) === 18 && JSON.stringify(deep.course!(40, 4)) === JSON.stringify({ depth: 10 }));

  // the porpoise sprint: the time to the far gate
  const sprint = porpoiseSprintStandIn();
  const wp = world(sprint, { course: STRAIGHT(150), seconds: 60, par: 30 });
  sprint.begin(wp.ctx);
  const far = wp.markers.get('cur:sprint:end');
  ok('the sprint stands a gate at the far end of its course', !!far && far.kind === 'gate' && near(far.z, 150) && near(far.x, 0) && far.width === 10);
  swim(sprint, wp, { x: 0, z: 147 }, 6);
  ok('three metres short of the line it is not over', sprint.done!() === false && near(sprint.number(), 24.5, 0.11), sprint.number());
  swim(sprint, wp, { x: 0, z: 149 }, 6);
  const ts = sprint.number();
  wait(sprint, wp, 3);
  ok('two metres short of the far gate it is over, and the clock stops', sprint.done!() === true && sprint.number() === ts && near(ts, 24.7, 0.11), ts);
  ok('24.7 s against a par of 30 is spring tide (lower is better), and the gate is taken in', sprint.end() === 3 && ids(wp.markers, 'cur:sprint:').length === 0);
  const dnf = porpoiseSprintStandIn(), wn = world(dnf, { course: STRAIGHT(150), seconds: 60, par: 30 });
  dnf.begin(wn.ctx);
  swim(dnf, wn, { x: 0, z: 90 }, 6);
  ok('a sprint not finished is not a time: no mark', dnf.done!() === false && dnf.end() === 0 && ids(wn.markers, 'cur:sprint:').length === 0);
  const fold = porpoiseSprintStandIn(), wf = world(fold, { course: FOLDED, seconds: 60, start: { x: 2.6, z: 0 } });
  fold.begin(wf.ctx);
  swim(fold, wf, { x: 5, z: 2 }, 3); wait(fold, wf, 2);
  ok('on a course that comes back beside itself, the end of the way home cannot be touched from the start', fold.done!() === false);
  fold.abandon!();
  ok('leaving it takes its gate in', ids(wf.markers, 'cur:sprint:').length === 0);

  // the crossing: metres made with each stroke
  const st = { n: 31 };
  const cross = crossingStandIn('scull', () => st.n);
  const wc = world(cross, { course: STRAIGHT(170), seconds: 90, par: 4 });
  cross.begin(wc.ctx);
  ok('the crossing stands a buoy at the far mark and says what it is', wc.markers.get('cur:crossing:end')?.kind === 'buoy' && near(wc.markers.get('cur:crossing:end')!.z, 170) && wc.markers.get('cur:crossing:lbl')?.label === 'the far mark');
  swim(cross, wc, { x: 0, z: 40 }, 3);
  ok('with no stroke counted yet its number is nought', cross.number() === 0);
  st.n += 8;
  ok('forty metres in eight strokes is five metres a stroke; strokes before it began do not count', cross.number() === 5, cross.number());
  swim(cross, wc, { x: 0, z: 100 }, 3); st.n += 17;
  ok('a hundred metres in twenty-five is four', cross.number() === 4 && cross.done!() === false, cross.number());
  swim(cross, wc, { x: 0, z: 163 }, 3);
  ok('it is over within eight metres of the far mark', cross.done!() === true);
  st.n += 10;
  ok('the way made stops counting there: 162 m in thirty-five strokes is 4.6 a stroke; against a par of four, spring tide; the mark is taken in', near(cross.number(), 4.6, 0.051) && cross.end() === 3 && ids(wc.markers, 'cur:crossing:').length === 0, cross.number());
  const few = crossingStandIn('scull', () => st.n), wfew = world(few, { course: STRAIGHT(170), seconds: 90, par: 4 });
  few.begin(wfew.ctx);
  swim(few, wfew, { x: 0, z: 30 }, 3); st.n += 2;
  ok('a crossing of two strokes or fewer was not rowed: no mark', few.end() === 0);
  ok('it starts from the float and asks 170 m; its starting par is four metres a stroke', JSON.stringify(cross.course!(90, 4)) === JSON.stringify({ room: 170, depth: 2.6, at: 'home' }) && cross.par0!(90, 4) === 4 && cross.needs!.chapter === 2);
}

// ------------------------------------------------------------------ a card that asks for a calm sea (03's request, 2026-12-09)
{
  const calm = { conditions: 'calm' as const }, any = { conditions: 'any' as const }, none = {};
  ok('a card that asks for calm is offered while the world has said nothing about the sea (as before 08)', suitsTheSea(calm, null));
  ok('and in a sea at or under the calm mark, and not in one over it', suitsTheSea(calm, 0.15) && suitsTheSea(calm, CALM_SWELL) && !suitsTheSea(calm, CALM_SWELL + 0.01) && !suitsTheSea(calm, 0.9));
  ok('a card that asks for nothing, or says "any", is offered in every sea', [null, 0, 0.3, 0.5, 1].every((s) => suitsTheSea(any, s) && suitsTheSea(none, s)));
  ok('the calm mark leaves some ordinary days calm and no day of long swell', CALM_SWELL > 0.15 && CALM_SWELL < 0.5);
  ok('the crossing stand-in asks for no particular sea (03\'s own card will say what it wants)', (crossingStandIn('scull', () => 0) as OutingEvent).conditions === undefined);
  ok('a dip never brings another body in; a swim and a voyage do so more often on a calm day', otherBodyChance('dip', false) === 0 && otherBodyChance('dip', true) === 0
    && otherBodyChance('swim', true) > otherBodyChance('swim', false) && otherBodyChance('voyage', true) > otherBodyChance('voyage', false) && otherBodyChance('voyage', true) < 1);
  ok('and as often as before when the day is not calm', otherBodyChance('swim', false) === 0.35 && otherBodyChance('voyage', false) === 0.75);
}

// ------------------------------------------------------------------ the cue line under the prompt pill
{
  ok('the cue line is covered by somebody else\'s prompt in the pill, and not by its own mirror or an empty pill', cueCoveredBy({ key: 'Enter', text: 'Tie up and step off' }, '~') && !cueCoveredBy({ key: '~', text: 'The crossing.' }, '~') && !cueCoveredBy(null, '~') && !cueCoveredBy({ key: 'Enter', text: '' }, '~'));
}

// ------------------------------------------------------------------ the words
{
  // every cue a card can say, gathered by playing each one a little
  const all = new Set<string>();
  const gather = (card: OutingEvent, course: Pt[], drive: (c: OutingEvent, w: World) => void): void => { const w = world(card, { course, seconds: 40, par: 10 }); card.begin(w.ctx); const c0 = card.cue ? card.cue() : null; if (c0) all.add(c0); drive(card, w); for (const c of w.cues) all.add(c); const c1 = card.cue ? card.cue() : null; if (c1) all.add(c1); };
  gather(podRun(), STRAIGHT(300), (c, w) => { swim(c, w, { x: 0, z: 120 }, 9); wait(c, w, 12, 1); swim(c, w, { x: 0, z: 30 }, 4); wait(c, w, 20, 1); });
  gather(againstTheTide(), STRAIGHT(300), (c, w) => { swim(c, w, { x: 0, z: 60 }, 5); });
  const e = escort() as OutingEvent & { bind(fn: () => Pt | null): void };
  gather(e, [{ x: 0, z: 0 }, { x: 0, z: 1 }], (c, w) => { w.whale.at = { x: 0, y: -1.5, z: 0 }; wait(c, w, 2); w.P.x = 40; wait(c, w, 2); });
  gather(narrows(), STRAIGHT(150), (c, w) => { swim(c, w, { x: 6.5, z: 25 }, 4); swim(c, w, { x: 0, z: 160 }, 4); });
  gather(lighthouseRun(), STRAIGHT(300), (c, w) => { swim(c, w, { x: 0, z: 20 }, 4); });
  gather(breachLineStandIn(() => 0), STRAIGHT(120), (c, w) => { wait(c, w, 1); });
  gather(deepHoldStandIn(), [{ x: 0, z: 0 }, { x: 0, z: 1 }], (c, w) => { wait(c, w, 1); w.P.depth = 7; wait(c, w, 1); });
  gather(porpoiseSprintStandIn(), STRAIGHT(150), (c, w) => { wait(c, w, 1); });
  gather(crossingStandIn('scull', () => 0), STRAIGHT(170), (c, w) => { wait(c, w, 1); });
  const lines = [...all];
  const body = lines.filter((l) => says(l, ['knee', 'leg', 'arm', 'hip', 'shoulder', 'squat', 'torso', 'thigh', 'muscle', 'calorie', 'burn']).length > 0);
  const guilt = lines.filter((l) => says(l, ['fail', 'miss', 'too slow', 'should', 'must', 'lazy', 'weak', 'lose', 'lost', 'behind schedule', 'hurry']).length > 0);
  ok(`the cues the cards say (${lines.length} of them) are about the world: none names a part of the body`, lines.length >= 14 && body.length === 0, body.length ? body : lines);
  ok('and none scolds', guilt.length === 0, guilt);
  ok('every cue is one short line', lines.every((l) => l.length >= 12 && l.length <= 60 && !l.includes('\n')), lines.filter((l) => l.length > 60 || l.length < 12));
}

done();
