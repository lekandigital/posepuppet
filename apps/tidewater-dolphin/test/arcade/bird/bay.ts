// The monarch's route in the FINISHED BAY, with no page: off the lighthouse's rail, down to a flower of 08's headland,
// settled, off again, home to the rail, in the wind and sun of each of the bay's moods, by keys and by Mouse Aim. Flown
// by the player that flies it in a real page (tools/playtest/policies/bird-bay-player.mjs) on the game's own air and
// flight (test/arcade/bird/_bay.ts says what is the game's and what is written again there).
//
// What it holds: the ordinary breeze (7 m/s, more than a monarch flies at) no longer carries it away from the
// lighthouse, keeps it from the flowers or keeps it from coming home; and each part of the air that makes that so is
// needed (leave one out and the breezy flights fail again, as they did on 2026-12-21).
//   npx tsx test/arcade/bird/bay.ts
import { ok, done } from '../_t';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { AIM_RAD_PER_COUNT } from '../../../src/arcade/craft/bird/core/aim';
import { newFlight, seeded, stillAir, wrapPi } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { Perches, REACH, AIM, OVER, DROP } from '../../../src/arcade/craft/bird/butterfly/flowers';
import { Plants } from '../../../src/arcade/craft/bird/butterfly/plants';
import { AS_IT_WAS, AXIS, HEADLAND, HOME_PERCH, MOODS, PERCHES, PLANTS, RAIL, flyBay, ground, type Flown } from './_bay';
// @ts-expect-error (a plain module of the playtest tools: no types of its own)
import * as P from '../../../../../tools/playtest/policies/bird-bay-player.mjs';

const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;
const span = (a: (number | null)[]) => { const v = a.filter((x): x is number => x !== null); return v.length ? `${r1(Math.min(...v))} to ${r1(Math.max(...v))}` : 'none'; };

// ---------------------------------------------------------------- the place
{
  const fl = HEADLAND.bayFlowers, n = fl.heliconias.length + fl.strelitzias.length;
  ok('the headland on record is 08 Bay\'s: its 19 flowering plants (10 heliconias, 9 bird-of-paradise), every one with perches', n === 19 && fl.heliconias.length === 10 && [...fl.heliconias, ...fl.strelitzias].every((p) => PERCHES.all.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 1.6)), { from: HEADLAND.from, perches: PERCHES.all.length });
  ok('the monarch lives on the lighthouse\'s rail there, on the same place it has without the flowers (its north flank, 8.7 m over the ground)', HOME_PERCH.on === 'lighthouse' && Math.hypot(HOME_PERCH.x - 223.37, HOME_PERCH.y - 35.007, HOME_PERCH.z - 135.37) < 0.05 && RAIL.length === 8, { x: r2(HOME_PERCH.x), y: r2(HOME_PERCH.y), z: r2(HOME_PERCH.z), overGround: r1(HOME_PERCH.y - ground(HOME_PERCH.x, HOME_PERCH.z)) });
  const near = PERCHES.all.map((p) => ({ d: Math.hypot(p.x - HOME_PERCH.x, p.z - HOME_PERCH.z), below: HOME_PERCH.y - p.y })).sort((a, b) => a.d - b.d)[0];
  ok('the nearest flowers are the keeper\'s, eleven metres out from the rail and eight below it', near.d > 9 && near.d < 13 && near.below > 7 && near.below < 9, { metres: r1(near.d), below: r1(near.below) });
  void AXIS;
}

// ---------------------------------------------------------------- the player is held to the game
{
  ok('the player\'s figures are the game\'s: what "within its aim" means, how fast the monarch turns, what a mouse count is', P.REACH === REACH && P.AIM === AIM && P.OVER === OVER && P.DROP === DROP && P.YAW_RATE === MONARCH.control.yawRate && P.AIM_RAD_PER_COUNT === AIM_RAD_PER_COUNT);
  // a tap of the length the player works out turns the monarch by what it meant (the keys come on over an eighth of a second)
  const turned = (a: number): number => {
    const s = newFlight(0, 100, 0, 0), air = stillAir(), rand = seeded(3), reader = new IntentReader(), now = new Set<string>(), was = new Set<string>();
    s.vz = 4.6; const keys = { down: (c: string) => now.has(c), hit: (c: string) => now.has(c) && !was.has(c) }, T = P.tapFor(a) as number;
    for (let i = 0; i < 120; i++) {
      const t = i / 60; now.clear(); now.add('Space'); if (t >= 0.5 && t < 0.5 + T) now.add('KeyA');
      const it = reader.read(keys, null, t, 1 / 60, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, keyRampOn: P.RAMP_ON, keyRampOff: P.RAMP_OFF });
      was.clear(); for (const k of now) was.add(k);
      flightStep(MONARCH, s, it, air, 1 / 60, rand);
    }
    return wrapPi(s.psi);
  };
  const asked = [0.1, 0.3, 0.8, 1.6], got = asked.map(turned);
  ok('a turn key tapped for as long as the player works out turns it by what was meant (5 to 90 degrees, within a fifth and two degrees)', asked.every((a, i) => Math.abs(got[i] - a) < 0.2 * a + 0.035), asked.map((a, i) => [Math.round(a * 57.3), Math.round(got[i] * 57.3)]));
}

// ---------------------------------------------------------------- the route, every mood, both hands
const SEEDS = [7, 8, 9];
const table: Record<string, string> = {};
for (const mouse of [false, true]) {
  const all: Flown[] = [];
  for (const mood of Object.keys(MOODS)) {
    const runs = SEEDS.map((seed) => flyBay(mood, { mouse, seed }));
    all.push(...runs);
    table[`${mood} ${mouse ? 'mouse' : 'keys'}`] = `flower ${span(runs.map((r) => r.toFlowerS))} s, home ${span(runs.map((r) => r.homeS))} s, at most ${r1(Math.max(...runs.map((r) => r.furthestFromTowerM)))} m from the tower`;
    ok(`${MOODS[mood].what}, by ${mouse ? 'Mouse Aim' : 'keys'}: off the rail, down to the nearest flowers, settled, off again and home to the rail, every time`, runs.every((r) => r.ok && r.landedOn !== null && r.homeSide !== null), runs.map((r) => (r.ok ? `flower ${r.toFlowerS} s, home ${r.homeS} s` : r.fail)));
  }
  const how = mouse ? 'by Mouse Aim' : 'by keys';
  ok(`${how}, in every mood: on a flower within 45 s of the beat that lifted it off the rail, and on the rail again within two minutes of leaving the flower`, all.every((r) => r.toFlowerS !== null && r.toFlowerS < 45 && r.homeS !== null && r.homeS < 120), { flowerS: span(all.map((r) => r.toFlowerS)), homeS: span(all.map((r) => r.homeS)) });
  ok(`${how}: it is never carried away (within 60 m of the tower, never 6 m above the rail), and it settles on the plant it flew at or the one beside it`, all.every((r) => r.furthestFromTowerM < 60 && r.highestOverRailM < 6 && r.landedOffM !== null && r.landedOffM < 2.5), { furthestM: Math.max(...all.map((r) => r.furthestFromTowerM)), highestOverRailM: Math.max(...all.map((r) => r.highestOverRailM)) });
  ok(`${how}: its first three seconds off the rail take it out from the tower and not back onto it (no instant re-landing), and it is never under the ground`, all.every((r) => r.firstOutM > 3 && r.lowestAglM > -0.2), { outM: span(all.map((r) => r.firstOutM)), lowestM: Math.min(...all.map((r) => r.lowestAglM)) });
  const untidy = all.filter((r) => r.strays > 0 || r.rounds > 0).length;
  ok(`${how}: most flights are tidy (no settling on the ground on the way, no second time round the tower): at least two in three`, untidy <= all.length / 3, { untidy, of: all.length });
}
console.log('     ' + JSON.stringify(table, null, 1).replace(/\n/g, '\n     '));

// ---------------------------------------------------------------- a newcomer: the keys, the picture and the read-out only
// It is told nothing of the wind's direction or of where shelter is. It flies at the flowers it sees, comes down when the
// Breeze row says "stronger than you: slack low down and behind things", settles when the Flower or Rail row appears, and
// for the way home goes low round the lighthouse the way the breeze carries it until the row says sheltered and the
// figure is small, and climbs there. That it gets home at all on a breezy day is what the read-out is for.
{
  const runs = Object.keys(MOODS).flatMap((mood) => [7, 9].map((seed) => flyBay(mood, { knows: 'screen', seed })));
  ok('a newcomer who knows only the keys and what the screen shows reaches the flowers and settles, in every mood', runs.every((r) => r.toFlowerS !== null && r.toFlowerS < 45 && r.landedOn !== null), runs.map((r) => `${r.mood}: ${r.toFlowerS} s`));
  ok('  and finds the way home by the read-out alone, in every mood: slack air close under the lighthouse, and up (within five minutes; it takes the breezy ones two or three tries at times)', runs.every((r) => r.ok && r.homeS !== null && r.homeS < 300), runs.map((r) => (r.ok ? `${r.mood}: home ${r.homeS} s${r.rounds ? ', ' + (r.rounds + 1) + ' tries' : ''}` : `${r.mood}: ${r.fail}`)));
  const found = runs.map((r) => (r.marks as { found?: { bearingFromTowerDeg: number } }).found).filter(Boolean) as { bearingFromTowerDeg: number }[];
  ok('  where it finds the slack air is the lighthouse\'s lee (to the east of the tower: the breeze blows east), though nobody told it', found.length === runs.length && found.every((f) => f.bearingFromTowerDeg > 0 && f.bearingFromTowerDeg < 150), found.map((f) => f.bearingFromTowerDeg));
}

// ---------------------------------------------------------------- what a pilot needs to know, and where it should start
{
  // one who reads nothing: straight at the flower at the flower's height, wings working (the steering rule of 12-20)
  const blind = [7, 8].map((seed) => flyBay('haze', { knows: 'nothing', seed }));
  const reads = [7, 8].map((seed) => flyBay('haze', { knows: 'screen', seed }));
  ok('on the sunny breezy afternoon a pilot who reads nothing and flies straight at the flowers at their height is not sure of them: neither of these two flights reaches one (of twelve seeds three do, and eight of twelve in the evening; the one flown in a page on 2026-12-22 did), where one who does what the Breeze row says is on a flower in a quarter of a minute every time', blind.every((r) => r.toFlowerS === null) && reads.every((r) => r.toFlowerS !== null && r.toFlowerS < 20), { readsNothing: blind.map((r) => r.fail), readsTheRow: reads.map((r) => r.toFlowerS) });
  const calm = [7, 8].map((seed) => flyBay('noon', { knows: 'nothing', seed }));
  ok('  in a calm that same pilot is down and home without trouble (the technique is only for a breeze)', calm.every((r) => r.ok && (r.toFlowerS as number) < 15 && (r.homeS as number) < 15), calm.map((r) => `flower ${r.toFlowerS} s, home ${r.homeS} s`));
  // the perch it lives on (the rail's north flank, facing the keeper's flowers) against the rail's place in the tower's
  // lee, for a pilot who knows the route. An EXPERIMENT in this file only: the game's perch is where it was.
  const home = [7, 8].map((seed) => flyBay('haze', { seed })), lee = [7, 8].map((seed) => flyBay('haze', { seed, startSide: 1 }));
  const mean = (a: Flown[], f: (r: Flown) => number) => a.reduce((t, r) => t + f(r), 0) / a.length;
  ok('begun on the rail\'s sheltered side instead of where it lives, the breezy flight to the flowers is no better: it leaves facing down the wind, takes three times as long and goes three times as far from the tower (so the perch stays where it is)', mean(lee, (r) => r.toFlowerS as number) > 2.5 * mean(home, (r) => r.toFlowerS as number) && mean(lee, (r) => r.furthestFromTowerM) > 2.5 * mean(home, (r) => r.furthestFromTowerM), { fromWhereItLives: home.map((r) => `${r.toFlowerS} s, ${r.furthestFromTowerM} m`), fromTheLeeSide: lee.map((r) => `${r.toFlowerS} s, ${r.furthestFromTowerM} m`) });
  const straight = ['noon', 'moonlit'].flatMap((m) => [flyBay(m, { seed: 7 }), flyBay(m, { seed: 8, mouse: true })]);
  ok('in a calm the pilot who knows the route comes straight home to the place it lives on, in ten seconds or so (the wind shadow is for a breeze)', straight.every((r) => r.ok && (r.homeS as number) < 14 && (r.homeSide === 2 || r.homeSide === 3)), straight.map((r) => `${r.mood}: home ${r.homeS} s on side ${r.homeSide}`));
}

// to the lee bed (forty metres down the wind, behind the knoll) on the breezy days, and back
{
  const runs = ['haze', 'evening', 'moonbreeze'].flatMap((m) => [flyBay(m, { flower: 'lee', seed: 7 }), flyBay(m, { flower: 'lee', seed: 8, mouse: true })]);
  ok('on the breezy days it also reaches the lee bed (39 m off, behind the knoll) and comes home from there, by keys and by Mouse Aim', runs.every((r) => r.ok && r.flownAt === 'lee' && r.flower.fromRailM > 30), runs.map((r) => (r.ok ? `flower ${r.toFlowerS} s, home ${r.homeS} s, ${r.furthestFromTowerM} m out` : r.fail)));
}

// ---------------------------------------------------------------- what it was, and what each part of the air is for
{
  const was = ['haze', 'evening', 'moonbreeze'].map((m) => flyBay(m, { seed: 7, parts: AS_IT_WAS }));
  ok('the same player on the air and the manner AS THEY WERE: on a breezy day it reaches no flower (the finding of 2026-12-21: carried off, or held above the flowers by air rising faster than it can come down)', was.every((r) => !r.ok && r.toFlowerS === null), was.map((r) => `${r.mood}: ${r.fail}; ${r.furthestFromTowerM} m from the tower, ${r.highestOverRailM} m over the rail`));
  ok('  on a sunny breezy afternoon it was carried over a hundred metres off', was[0].furthestFromTowerM > 100, was[0].furthestFromTowerM);
  const calm = flyBay('noon', { seed: 7, parts: AS_IT_WAS }), now = flyBay('noon', { seed: 7 });
  ok('  in the calm it did reach them, more slowly than it does now', calm.toFlowerS !== null && now.ok && calm.toFlowerS > (now.toFlowerS as number), { was: calm.toFlowerS, now: now.toFlowerS, cameHomeThen: calm.ok });
  const noNear = flyBay('haze', { seed: 7, parts: { near: false } });
  ok('without the air near the ground as an insect meets it (the slope\'s rise at the air\'s own speed, rising air gathering with height): held up over the headland on a sunny breezy afternoon, it reaches no flower', !noNear.ok && noNear.toFlowerS === null, `${noNear.fail}; ${noNear.highestOverRailM} m over the rail`);
  const noTower = flyBay('haze', { seed: 7, parts: { tower: false } });
  ok('without the lighthouse\'s wind shadow: it reaches the flower and cannot come home (there is nowhere out of the wind at the rail)', !noTower.ok && noTower.toFlowerS !== null && noTower.homeS === null, noTower.fail);
  const noPlants = flyBay('evening', { seed: 7, parts: { plants: false } });
  ok('without the plants\' own shelter (which it had): the flowers stand in the open breeze and cannot be settled on', !noPlants.ok && noPlants.toFlowerS === null, noPlants.fail);
}

// ---------------------------------------------------------------- the scenery's flowers changing under it
{
  const fl = (a: number[][]) => a.map((p) => ({ x: p[0], y: p[1], z: p[2], s: p[3], yaw: p[4] }));
  const H = fl(HEADLAND.bayFlowers.heliconias), S = fl(HEADLAND.bayFlowers.strelitzias);
  const perches = new Perches(H, S), all = perches.all, n = all.length, first = { ...all[0] }, one = all[0];
  ok('a perch that is there is known to be there', perches.has(one) && n > 19);
  perches.rebuild([], []);
  ok('the flowers switched off: no perch is left, the list the animals hold is the same list (emptied in place), and a perch that was on one of them is known to be gone', perches.all === all && all.length === 0 && !perches.has(first as never) && perches.aimed(first.x, first.y + 0.3, first.z, 0, 1, null) === null);
  perches.rebuild(H, S);
  ok('switched on again: every perch is back where it was', all.length === n && Math.hypot(all[0].x - first.x, all[0].y - first.y, all[0].z - first.z) < 1e-9 && perches.has(all[0]));
  perches.rebuild(H.slice(0, 5), []);
  ok('some of them only: the perches are those plants\' and no others', all.length > 0 && all.length < n && all.every((q) => H.slice(0, 5).some((p) => Math.hypot(q.x - p.x, q.z - p.z) < 1.6)));
  // the plants' shelter follows too
  const recs = (h: typeof H) => ({ heliconias: h.map((p) => ({ x: p.x, y: p.y, z: p.z, s: p.s })) });
  const plants = new Plants(recs(H)), p0 = H[0], g = Math.max(ground(p0.x, p0.z), 0), at = () => plants.canopy(p0.x, p0.z, 0.8) + plants.shelter(p0.x + 1.5, g + 0.8, p0.z, 1, 0);
  const withThem = at(), count = plants.count;
  plants.replace({});
  const without = at();
  plants.replace(recs(H));
  ok('the plants\' shelter is made again with them: there among the flowers, gone when they are switched off, back when they are on', withThem > 0.1 && without === 0 && plants.count === count && Math.abs(at() - withThem) < 1e-9 && PLANTS.count > 600, { among: r2(withThem), off: without, plantsRoundTheLighthouse: PLANTS.count });
}

done();
