// A course held for the player (src/arcade/craft/bird/shared/course.ts): Astra's Climb and Skim on the animals' side.
// What is held here: it is narrow (two numbers of the player's intent, as a key writes them), it changes height and
// path by the animal's own flight and nothing else, every limit of the species still holds, and it is taken back by
// every hand that should take it back. Flown on the game's own flight core with no page.
//   npx tsx test/arcade/bird/course.ts
import { ok, done } from '../_t';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { newFlight, noIntent, seeded, stillAir, type Flight, type Intent, type Species } from '../../../src/arcade/craft/bird/core/types';
import { courseOver, flyCourse, mayBegin, newCourse, takenBack, LEAN_TAKES_BACK, LIFT_OFF_PUSH, LIFT_OFF_WAIT_S, MOUSE_TAKES_BACK, type Course, type CourseEnd, type Hands } from '../../../src/arcade/craft/bird/shared/course';
import { PTERANODON } from '../../../src/arcade/craft/bird/pteranodon/species';
import { COURSE as PTER } from '../../../src/arcade/craft/bird/pteranodon/Pteranodon';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { COURSE as MON, KEY_NOSE_UP, steadyNose } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { manner } from '../../../src/arcade/craft/bird/butterfly/manner';
import { r2 } from './_fly';

const HZ = 60, DT = 1 / HZ;
const NO_HANDS: Hands = { nose: false, tuck: false, flare: false, beatHit: false, aimOn: false, aimDy: 0 };
const hands = (h: Partial<Hands>): Hands => ({ ...NO_HANDS, ...h });
const body = (o: Partial<Intent> = {}): Intent => ({ ...noIntent(), source: 'body', ...o });

function aloft(sp: Species, y: number): Flight {
  const t = trimOf(sp, wingOf(sp, 1, 0)), s = newFlight(0, y, 0, 0);
  s.vz = t.v * Math.cos(t.gamma); s.vy = t.v * Math.sin(t.gamma); s.theta = t.theta;
  return s;
}

interface Flown { s: Flight; end: CourseEnd | null; endT: number; y0: number; rows: { t: number; y: number; vy: number; v: number; reserve: number; asked: boolean; hold: number; pitch: number }[] }
/**
 * One flight on the core, a frame at a time in the order the craft keeps (FlyingAnimal.update): the player's intent
 * is read, a course (if one is held) is taken back, ended, or written over it, the monarch's manner is applied, and
 * the core flies it. `keys`: the keys held (through the game's own reader). `given`: an intent instead (a body).
 */
function fly(sp: Species, s: Flight, seconds: number, o: { course?: Course | null; keys?: (t: number) => string[]; given?: (t: number) => Intent; beatHz: number; ground?: number; airUp?: number; ramp?: { keyRampOn: number; keyRampOff: number; keyNoseUp: number }; monarch?: boolean }): Flown {
  const reader = new IntentReader(), held = new Set<string>(), was = new Set<string>(), rand = seeded(11), air = stillAir();
  const K = { down: (c: string) => held.has(c), hit: (c: string) => held.has(c) && !was.has(c) };
  const G = o.ground ?? 0, out: Flown = { s, end: null, endT: -1, y0: s.y, rows: [] };
  let c = o.course ?? null, vyS = s.vy;
  for (let i = 0; i < Math.round(seconds * HZ); i++) {
    const t = i * DT;
    held.clear(); for (const k of o.keys ? o.keys(t) : []) held.add(k);
    let it = o.given ? { ...o.given(t), asked: false } : reader.read(K, null, t, DT, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: o.beatHz, ...(o.ramp ?? {}) });
    const h = hands({ nose: K.down('KeyW') || K.down('KeyS'), tuck: K.down('KeyQ'), beatHit: K.hit('Space') });
    was.clear(); for (const k of held) was.add(k);
    // (the monarch's smoothed climb, as butterfly/Butterfly.ts keeps it for its level nose)
    vyS += (s.vy - vyS) * (1 - Math.exp(-DT / 0.3));
    if (c) {
      const over = takenBack(c, it, h) ? 'player' : courseOver(c, DT, 'air', s.y - G, s.reserve);
      if (over) { out.end = over; out.endT = t; c = null; }
      else { flyCourse(c, it, t, o.beatHz, false); if (c.arrived && o.monarch) it.pitch = steadyNose(vyS); }
    }
    if (o.monarch) it = manner(it, s, s.y - G);
    Object.assign(air, stillAir()); air.y = o.airUp ?? 0;
    flightStep(sp, s, it, air, DT, rand);
    out.rows.push({ t, y: s.y, vy: s.vy, v: s.airspeed, reserve: s.reserve, asked: !!it.asked, hold: it.hold, pitch: it.pitch });
    if (s.y <= G + 0.02) break;
  }
  return out;
}
const rate = (f: Flown, from: number, to: number): number => { const a = f.rows[Math.round(from * HZ)], b = f.rows[Math.min(f.rows.length - 1, Math.round(to * HZ))]; return (b.y - a.y) / (b.t - a.t); };

// ---------------------------------------------------------------------------------------------- the rules
{
  ok('it may not be asked down at rest, nor asked to climb on less than its least strength; a climb at rest is allowed (it is "lift off")',
    !mayBegin('descend', PTER.descend, true, 1).ok && !mayBegin('climb', PTER.climb, false, 0.2).ok && mayBegin('climb', PTER.climb, false, 0.26).ok && mayBegin('climb', MON.climb, true, 1).ok && mayBegin('climb', PTER.climb, true, 1).ok,
    { tired: mayBegin('climb', PTER.climb, false, 0.2).why, atRest: mayBegin('descend', MON.descend, true, 1).why });
  const c = () => newCourse('climb', MON.climb), d = () => newCourse('descend', MON.descend);
  ok('the player takes it back with a nose key, the wings-in key or the flare', takenBack(c(), noIntent(), hands({ nose: true })) && takenBack(c(), noIntent(), hands({ tuck: true })) && takenBack(d(), noIntent(), hands({ flare: true })) && !takenBack(c(), noIntent(), NO_HANDS));
  ok('a beat on the way down is a go-around and takes it back; a beat on the way up does not', takenBack(d(), noIntent(), hands({ beatHit: true })) && !takenBack(c(), noIntent(), hands({ beatHit: true })) && takenBack(d(), body({ beats: 1 }), NO_HANDS) && !takenBack(c(), body({ beats: 1 }), NO_HANDS));
  {
    const m = c(); let frames = 0;
    while (!takenBack(m, noIntent(), hands({ aimOn: true, aimDy: -4 })) && frames < 100) frames++;
    ok(`under Mouse Aim a hand that moves the aim up or down ${MOUSE_TAKES_BACK} counts takes it back (about four degrees); a still hand, or one that only turns, does not`, frames === Math.floor(MOUSE_TAKES_BACK / 4) && !takenBack(c(), noIntent(), hands({ aimOn: true, aimDy: 0 })), frames);
  }
  {
    const m = c();
    const first = takenBack(m, body({ pitch: -0.3 }), NO_HANDS), same = takenBack(m, body({ pitch: -0.3 - LEAN_TAKES_BACK + 0.02 }), NO_HANDS), more = takenBack(m, body({ pitch: -0.3 - LEAN_TAKES_BACK - 0.02 }), NO_HANDS);
    ok('a body takes it back by leaning a quarter of the whole nose further than it was when asked (the lean it happened to have is not a decision), or by the flare', !first && !same && more && takenBack(c(), body({ flare: 0.6 }), NO_HANDS));
    ok('a body whose arms hang at its sides has not taken it back (arms down is "wings in" only when nothing is held for it)', !takenBack(c(), body({ fold: true, spread: 0 }), NO_HANDS));
  }
  {
    const up = newCourse('climb', PTER.climb), dn = newCourse('descend', PTER.descend), t = newCourse('climb', MON.climb, 2);
    let tEnd: CourseEnd | null = null, n = 0;
    while (!tEnd && n < 1000) { tEnd = courseOver(t, DT, 'air', 50, 1); n++; }
    ok('it ends by itself: when its time is up', tEnd === 'time' && Math.abs(n * DT - 2) < 0.05, { after: r2(n * DT) });
    const stay = newCourse('descend', MON.descend), stayed = courseOver(stay, DT, 'air', 1.0, 1);
    ok('  a climb when the strength is nearly spent; a descent when it has arrived over the surface (the Pteranodon lets go there; the monarch stays, level, for what is left of its time)', courseOver(up, DT, 'air', 50, 0.12) === 'spent' && courseOver(newCourse('climb', PTER.climb), DT, 'air', 50, 0.2) === null && courseOver(dn, DT, 'air', 7.9, 1) === 'reached' && courseOver(newCourse('descend', PTER.descend), DT, 'air', 8.5, 1) === null && stayed === null && stay.arrived);
    const landed = newCourse('descend', MON.descend); courseOver(landed, DT, 'air', 3, 1);
    ok('  when it is coming to rest, or has come to rest after flying', courseOver(newCourse('climb', MON.climb), DT, 'landing', 0.2, 1) === 'landed' && courseOver(landed, DT, 'rest', 0, 1) === 'landed');
    const wait = newCourse('climb', PTER.climb); let w: CourseEnd | null = null, k = 0;
    while (!w && k < 1000) { w = courseOver(wait, DT, 'rest', 0, 1); k++; }
    ok(`  and a lift-off that never leaves what it is on is given up after ${LIFT_OFF_WAIT_S} s`, w === 'spent' && Math.abs(k * DT - LIFT_OFF_WAIT_S) < 0.05, { after: r2(k * DT) });
  }
  {
    const it = noIntent(); it.pitch = 0.9;
    const m = newCourse('climb', MON.climb);
    flyCourse(m, it, 1, 2.2, false);
    const first = it.beats;
    const it2 = noIntent(); flyCourse(m, it2, 1 + DT, 2.2, false);
    const it3 = body({ fold: true, spread: 0, pitch: 0.2 }); flyCourse(newCourse('descend', MON.descend), it3, 1, 2.2, false);
    ok('what it writes is a key\'s: the nose (never lower than a player holds it on a climb, never higher on a descent), the beat key held and the animal\'s own rhythm of beats, and the wings out', it.asked === true && it.pitch === 0.9 && it.hold === 1 && first === 1 && it2.beats === 0 && it2.pitch === KEY_NOSE_UP && it3.pitch === MON.descend.nose && it3.fold === false && it3.spread >= 0.9);
    const rest = noIntent(); flyCourse(newCourse('climb', PTER.climb), rest, 1, 1.5, true);
    ok('at rest a climb is the animal\'s own launch: the push, and nothing of the nose', rest.vault === LIFT_OFF_PUSH && rest.beats === 1 && rest.pitch === 0 && rest.hold === 0);
  }
}

// ---------------------------------------------------------------------------------------------- the Pteranodon
{
  const sp = PTERANODON, HZB = 1.5;
  const glide = fly(sp, aloft(sp, 200), 10, { beatHz: HZB });
  const climb = fly(sp, aloft(sp, 200), 10, { beatHz: HZB, course: newCourse('climb', PTER.climb) });
  const keys = fly(sp, aloft(sp, 200), 10, { beatHz: HZB, keys: () => ['Space'] });
  const dG = glide.s.y - 200, dC = climb.s.y - 200;
  ok('CLIMB changes its height: left alone for ten seconds it sinks, asked to climb it rises', dG < -8 && dC > 12, { glideM: r2(dG), climbM: r2(dC), climbMs: r2(rate(climb, 2, 9.5)) });
  ok('  and it is exactly its own beat key held for those ten seconds: the same height to the millimetre, the same strength spent', Math.abs(climb.s.y - keys.s.y) < 1e-3 && Math.abs(climb.s.reserve - keys.s.reserve) < 1e-6, { course: r2(climb.s.y), key: r2(keys.s.y), strengthLeft: r2(climb.s.reserve) });
  ok('  it is dear: ten seconds of it is a little under a third of its strength', 1 - climb.s.reserve > 0.24 && 1 - climb.s.reserve < 0.33, r2(1 - climb.s.reserve));
  ok('  it lasts its ten seconds and no longer when nobody lets go', fly(sp, aloft(sp, 200), 14, { beatHz: HZB, course: newCourse('climb', PTER.climb) }).end === 'time');
  {
    const s = aloft(sp, 200); s.reserve = 0.3;
    const tired = fly(sp, s, 14, { beatHz: HZB, course: newCourse('climb', PTER.climb) });
    const after = tired.rows.filter((r) => r.t > tired.endT + 0.05);
    ok('  on little strength it stops by itself with an eighth still in hand (what a go-around needs), and beats no more for the player', tired.end === 'spent' && tired.endT < 9 && Math.abs(tired.rows[Math.round(tired.endT * HZ)].reserve - PTER.climb.reserveToStop!) < 0.01 && after.every((r) => r.hold === 0 && !r.asked), { endedAt: r2(tired.endT), strength: r2(tired.rows[Math.round(tired.endT * HZ)].reserve) });
  }
  const down = fly(sp, aloft(sp, 200), 10, { beatHz: HZB, course: newCourse('descend', PTER.descend) });
  const keyS = fly(sp, aloft(sp, 200), 10, { beatHz: HZB, given: () => ({ ...noIntent(), pitch: PTER.descend.nose! }) });
  ok('DESCEND changes its path: its nose down at six tenths, wings still, it comes down faster than its glide and flies faster', down.s.y < glide.s.y - 6 && down.s.airspeed > glide.s.airspeed + 1.5, { glideMs: r2(rate(glide, 4, 9.5)), descendMs: r2(rate(down, 4, 9.5)), glideV: r2(glide.s.airspeed), descendV: r2(down.s.airspeed) });
  ok('  and it is exactly its own nose-down key held at six tenths', Math.abs(down.s.y - keyS.s.y) < 1e-3 && Math.abs(down.s.airspeed - keyS.s.airspeed) < 1e-6);
  const low = fly(sp, aloft(sp, 40), 18, { beatHz: HZB, course: newCourse('descend', PTER.descend) });
  const at = low.rows[Math.round(low.endT * HZ)], after = low.rows.filter((r) => r.t > low.endT + 0.05), lowest = Math.min(...after.map((r) => r.y));
  ok('  it has arrived eight metres over the surface and lets go there: the landing, or the go-around, is the player\'s', low.end === 'reached' && Math.abs(at.y - 8) < 0.2 && after.every((r) => !r.asked && r.pitch === 0), { arrivedAfterS: r2(low.endT), atM: r2(at.y), sinkMs: r2(-at.vy) });
  const in3 = after.find((r) => r.t >= low.endT + 3)!;
  ok('  let go with nobody\'s hand on it, its nose comes up by itself and the speed it gathered carries it level: three seconds on it has lost under three metres and is back in its glide, not flying on into the surface', in3.y > 5 && -in3.vy < 1.6 && lowest > 3, { threeSecondsOnM: r2(in3.y), sinkThenMs: r2(-in3.vy), lowestInSixSecondsM: r2(lowest) });
  {
    const taken = fly(sp, aloft(sp, 200), 6, { beatHz: HZB, course: newCourse('descend', PTER.descend), keys: (t) => (t > 2 ? ['Space'] : []) });
    ok('  a beat on the way down takes it back at once (the go-around): from that frame the nose is the player\'s and the wings are working', taken.end === 'player' && Math.abs(taken.endT - 2) < 0.05 && taken.rows[taken.rows.length - 1].vy > rate(down, 1, 2), { tookBackAt: r2(taken.endT) });
  }
}

// ---------------------------------------------------------------------------------------------- the monarch
{
  const sp = MONARCH, HZB = 2.2, RAMP = { keyRampOn: 8, keyRampOff: 12, keyNoseUp: KEY_NOSE_UP };
  const start = () => { const s = aloft(sp, 20); return s; };
  const climb = fly(sp, start(), 6, { beatHz: HZB, monarch: true, course: newCourse('climb', MON.climb) });
  const keys = fly(sp, start(), 6, { beatHz: HZB, monarch: true, ramp: RAMP, keys: () => ['KeyW', 'Space'] });
  const level = fly(sp, start(), 6, { beatHz: HZB, monarch: true });
  ok('CLIMB changes its height: asked to climb it rises over a metre a second and still makes way', rate(climb, 1.5, 5.9) > 1 && Math.hypot(climb.s.vx, climb.s.vz) > 2.5, { climbMs: r2(rate(climb, 1.5, 5.9)), aheadMs: r2(Math.hypot(climb.s.vx, climb.s.vz)), leftAloneMs: r2(rate(level, 1.5, 5.9)) });
  ok('  as its own W and beat keys held do (within a hand\'s width after six seconds: a key comes on over an eighth of a second)', Math.abs(climb.s.y - keys.s.y) < 0.25, { course: r2(climb.s.y - 20), keys: r2(keys.s.y - 20) });
  ok('  for its eight seconds and no longer', fly(sp, start(), 11, { beatHz: HZB, monarch: true, course: newCourse('climb', MON.climb) }).end === 'time');
  const down = fly(sp, start(), 4, { beatHz: HZB, monarch: true, course: newCourse('descend', MON.descend) });
  const keyS = fly(sp, start(), 4, { beatHz: HZB, monarch: true, ramp: RAMP, keys: () => ['KeyS', 'Space'] });
  ok('DESCEND changes its path: it stoops, three to four and a half metres a second down with its wings half in, still flying ahead', rate(down, 1, 3.9) < -3 && rate(down, 1, 3.9) > -4.5 && Math.hypot(down.s.vx, down.s.vz) > 2.5 && down.s.open < 0.7, { downMs: r2(rate(down, 1, 3.9)), aheadMs: r2(Math.hypot(down.s.vx, down.s.vz)), wingsOpen: r2(down.s.open) });
  ok('  as its own S key held does (within a hand\'s width after four seconds)', Math.abs(down.s.y - keyS.s.y) < 0.3, { course: r2(down.s.y - 20), key: r2(keyS.s.y - 20) });
  const lift = fly(sp, start(), 4, { beatHz: HZB, monarch: true, airUp: 2, course: newCourse('descend', MON.descend) });
  ok('  in air rising two metres a second (the headland on a sunny afternoon) it still comes down', rate(lift, 1, 3.9) < -1.2, r2(rate(lift, 1, 3.9)));
  {
    // a body: the same nose asked by a lean alone hurries it and hardly brings it down (its manner leaves a body's
    // lean alone); held for it by a course it comes down as a key's does, whoever is flying
    const lean = fly(sp, start(), 4, { beatHz: HZB, monarch: true, given: (t) => body({ pitch: MON.descend.nose!, beats: Math.floor(t * HZB) !== Math.floor((t - DT) * HZB) ? 1 : 0, strength: 1, spread: 1 }) });
    const held = fly(sp, start(), 4, { beatHz: HZB, monarch: true, given: () => body({ fold: true, spread: 0 }), course: newCourse('descend', MON.descend) });
    ok('  flown by a body it is the same descent (arms at the sides are not "wings in" while it is held), and its beats are not counted as the player\'s work', Math.abs(rate(held, 1, 3.9) - rate(down, 1, 3.9)) < 0.3 && rate(lean, 1, 3.9) > rate(held, 1, 3.9) + 0.5 && held.rows.every((r) => r.asked), { byCourse: r2(rate(held, 1, 3.9)), byLeanAlone: r2(rate(lean, 1, 3.9)) });
  }
  {
    const c = newCourse('descend', MON.descend);
    const low = fly(sp, aloft(sp, 8), 16, { beatHz: HZB, monarch: true, ground: 0, course: c });
    const skim = low.rows.filter((r) => r.asked && r.t > 5), ys = skim.map((r) => r.y), lowest = Math.min(...low.rows.filter((r) => r.asked).map((r) => r.y));
    ok('  at 1.2 m above the surface it has arrived: its wings open, it is never under 0.8 m, and it stays level on working wings between one and two metres up for what is left of its fourteen seconds (a skim)', c.arrived && low.end === 'time' && Math.abs(low.endT - 14) < 0.1 && lowest > 0.8 && Math.max(...ys) < 2 && Math.min(...ys) > 1, { lowestM: r2(lowest), skimFromM: r2(Math.min(...ys)), toM: r2(Math.max(...ys)), speedMs: r2(skim[skim.length - 1].v) });
  }
  {
    const taken = fly(sp, start(), 4, { beatHz: HZB, monarch: true, ramp: RAMP, course: newCourse('climb', MON.climb), keys: (t) => (t > 1.5 ? ['KeyS', 'Space'] : []) });
    ok('  a nose key takes it back at once', taken.end === 'player' && Math.abs(taken.endT - 1.5) < 0.05 && taken.rows[taken.rows.length - 1].pitch < 0);
  }
}

done();
