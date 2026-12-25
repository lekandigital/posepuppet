// The monarch at low speed (F032: "remove low-speed aim oscillation"). Until 2026-12-25 a monarch that had been
// stopped (against the keeper's wall, at the tower's foot) and was standing on its wingbeats was taken by the flight
// core for a stalled glider: its nose was swung to wherever it was drifting, up when it rose and down when it sank.
// Under Mouse Aim, with the aim into the wall, that was 57 degrees down to 54 up about once a second, for as long as
// the aim stayed there (65 s in a page: docs/arcade/05-bird.md, qa22m-haze-mouse), and no nose asked short of the
// stoop made it lean forward and fly on. The mend is one term of core/flight.ts (a wing that is BEATING and carries
// the animal by its beat is not a weathervane below three quarters of its glide speed); the aim's law is as it was.
// Flown here on the game's own core, aim and manner, with no page.
//   npx tsx test/arcade/bird/slow.ts
import { ok, done } from '../_t';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { aimOfHeading, newAim, seedAim, steerToAim } from '../../../src/arcade/craft/bird/core/aim';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Flight, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { PTERANODON } from '../../../src/arcade/craft/bird/pteranodon/species';
import { manner } from '../../../src/arcade/craft/bird/butterfly/manner';
import { KEY_NOSE_UP, WALL_HOLD_S, driftStep, touchGround } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { r2 } from './_fly';

const sp = MONARCH, HZ = 60, DT = 1 / HZ, DEG = Math.PI / 180;
/** the same figure as the flight core of eaa3b786 gave (on the Mac, where the two were compared bit for bit and were
 *  identical): held here to a billionth of a metre, because another machine's sine differs in the last digit */
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const beatsAt = (t: number, last: { t: number }): number => (t - last.t >= 1 / 2.2 ? ((last.t = t), 1) : 0);

/** Under Mouse Aim, its beat button held, flown at a wall `wallH` metres high two metres ahead with the aim laid
 *  `aimDeg` above level and a little to one side: what it had of speed into the wall is taken off (butterfly/Butterfly.ts
 *  keepOutOfTower). The nose it holds from three seconds on, and when it is over. */
function atWall(aimDeg: number, wallH: number, seed: number, seconds = 24) {
  const s = newFlight(0, 0.6, 0, 0); s.vz = 3;
  const a = newAim(); seedAim(a, s, true); a.on = true; a.yaw = aimOfHeading(s, null) + 0.15; a.pitch = aimDeg * DEG;
  const rand = seeded(seed), air = stillAir(), last = { t: -10 };
  let lo = 9, hi = -9, swings = 0, way = 0, over = -1, top = 0;
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i * DT;
    let it: Intent = { ...noIntent(), hold: 1, beats: beatsAt(t, last), strength: 1 };
    const st = steerToAim(sp, s, a, DT, { x: 0, z: 0 });
    it.turn = st.turn; it.pitch = Math.min(st.pitch, KEY_NOSE_UP);
    it = manner(it, s, s.y);
    flightStep(sp, s, it, air, DT, rand);
    if (s.z > 2 && s.y < wallH) { s.z = 2; if (s.vz > 0) s.vz = 0; }
    if (s.y <= 0.012) touchGround(s, () => 0, 0.01);
    if (t > 3 && over < 0) {
      lo = Math.min(lo, s.theta); hi = Math.max(hi, s.theta);
      // (a swing: the nose through twenty degrees up and then twenty down, or the other way)
      const side = s.theta > 20 * DEG ? 1 : s.theta < -20 * DEG ? -1 : 0;
      if (side && way && side !== way) swings++;
      if (side) way = side;
    }
    if (over < 0 && s.z > 3) over = t;
    top = Math.max(top, s.y);
  }
  return { aimDeg, loDeg: Math.round(lo / DEG), hiDeg: Math.round(hi / DEG), swings, overS: over < 0 ? null : r2(over), endZ: r2(s.z) };
}

// ---- against a wall, the aim into it
{
  const low = [0, 3, 10, 18, 30].map((p) => atWall(p, 4, 7)), more = [3, 10, 18].flatMap((p) => [11, 23].map((seed) => atWall(p, 4, seed)));
  ok('against a wall with the aim into it, its nose no longer swings: never twenty degrees down and then twenty up, and never more than twelve down or twenty-two up (it was 57 down to 54 up, about once a second)', [...low, ...more].every((r) => r.swings === 0 && r.loDeg > -12 && r.hiDeg < 22), low.map((r) => `${r.aimDeg}°: ${r.loDeg}..${r.hiDeg}`));
  ok('  and it is not held there: with the aim at or above level it rises along the wall and is over a four-metre one within ten seconds (it was never over with the aim under 18 degrees)', [...low, ...more].every((r) => r.overS !== null && r.overS < 10), low.map((r) => `${r.aimDeg}°: ${r.overS} s`));
  const tall = [10, 30, 45].map((p) => atWall(p, 12, 7));
  ok('  a wall three times as tall (the tower\'s) is climbed the same way: over it within twenty seconds, no swing, the nose never five degrees down or twenty-five up', tall.every((r) => r.overS !== null && r.overS < 20 && r.swings === 0 && r.loDeg > -5 && r.hiDeg < 25), tall.map((r) => `${r.aimDeg}°: over in ${r.overS} s, nose ${r.loDeg}..${r.hiDeg}`));
}

/** standing on its wingbeats for `hangS` seconds (its nose all the way up, as a body leaning right back asks), then a nose held */
function fromHanging(nose: number, hangS = 3, seconds = 6) {
  const s = newFlight(0, 20, 0, 0); s.vz = 0.1;
  const rand = seeded(7), air = stillAir(), last = { t: -10 };
  let y0 = 20, t3 = -1, hung: Flight | null = null;
  for (let i = 0; i < (hangS + seconds) * HZ; i++) {
    const t = i * DT;
    const it = manner({ ...noIntent(), hold: 1, beats: beatsAt(t, last), strength: 1, pitch: t < hangS ? 1 : nose }, s, 50);
    flightStep(sp, s, it, air, DT, rand);
    if (Math.abs(t - hangS) < DT / 2) { y0 = s.y; hung = { ...s }; }
    if (t >= hangS && t3 < 0 && s.vz > 3) t3 = t - hangS;
  }
  return { nose, hung: hung as Flight, aheadAfterS: t3 < 0 ? null : r2(t3), heightM: r2(s.y - y0), endAhead: r2(s.vz) };
}
{
  const h = newFlight(0, 20, 0, 0); h.vz = 0.1;
  { const hr = seeded(7), hl = { t: -1 }; for (let i = 0; i < 3 * HZ; i++) { const t = i / 60; flightStep(sp, h, { ...noIntent(), hold: 1, beats: t - hl.t >= 1 / 2.2 ? ((hl.t = t), 1) : 0, strength: 1, pitch: 1 }, stillAir(), 1 / 60, hr); } }
  // (the figures are this same hang on the flight core of eaa3b786, the tip before the mend: a nose
  // asked all the way up is left exactly as it was)
  ok('leaning right back on its wingbeats it still stops making way, hangs and climbs, exactly as it did (the slow flight of a butterfly is still there: a body\'s full lean back)', same(h.vz, -2.232224528902648) && same(h.vy, 1.54795809808775) && same(h.theta, 0.5291727297381552), { aheadMs: r2(h.vz), upMs: r2(h.vy), noseDeg: Math.round(h.theta / DEG) });
  const runs = [KEY_NOSE_UP, 0, -0.3, -0.5].map((n) => fromHanging(n));
  ok('  and from there, backing away at two metres a second, easing the lean flies it on: ahead at three metres a second within two and a half seconds whatever nose it is eased to (a second, eased to level) (until 2026-12-25 nothing short of the eased stroke did: it hung, rose and backed away whatever was asked)', runs.every((r) => r.aheadAfterS !== null && r.aheadAfterS < 2.5) && (runs[1].aheadAfterS as number) < 1.2, runs.map((r) => `nose ${r.nose}: ${r.aheadAfterS} s`));
  const level = runs[2];
  ok('  a little nose-down from a hover is level flight, not a dive: within a metre of the height it hung at, six seconds on', Math.abs(level.heightM) < 1 && level.endAhead > 4, { heightM: level.heightM, aheadMs: level.endAhead });
}

/** Held against a wall in its lee, under Mouse Aim, its beat button held, a metre over level ground: the wall is the
 *  plane z = 2 again; the aim is laid ACROSS it, thirty degrees to the right of straight at it and five degrees down
 *  (a place low down beyond a corner); the air moves at 1.34 m/s along the wall and out from it, across the aim. These
 *  are the figures of the page flight of 2026-12-25 at the east corner of the keeper's house (t25g-haze-mouse-legacy:
 *  the aim, the wall's face and the air there, turned so that the wall is z = 2). `hold`: a wall that holds it stops
 *  it correcting for the wind (butterfly/Butterfly.ts driftStep); false is the game until that day. What it does in
 *  the ten seconds after it first touches: how far it goes ALONG the wall the way the aim points (+x), how far its
 *  heading lies from the aim, how often its heading swings through the aim. */
function atLeeWall(hold: boolean, seed: number, wind = { x: 1.18, z: -0.64 }, aimDeg = 30.7) {
  const s = newFlight(0, 1, 0, 0); s.vz = 2;
  const a = newAim(); seedAim(a, s, true); a.on = true; a.yaw = aimDeg * DEG; a.pitch = -5 * DEG;
  const rand = seeded(seed), air = { ...stillAir(), x: wind.x, z: wind.z }, last = { t: -10 }, drift = { x: wind.x, z: wind.z };
  let sinceWall = 9, touched = -1, x0 = 0, along10: number | null = null, off = 0, n = 0, swings = 0, side = 0, wallS = 0;
  for (let i = 0; i < 40 * HZ && along10 === null; i++) {
    const t = i * DT;
    let it: Intent = { ...noIntent(), hold: 1, beats: beatsAt(t, last), strength: 1 };
    const st = steerToAim(sp, s, a, DT, drift);
    it.turn = st.turn; it.pitch = Math.min(st.pitch, KEY_NOSE_UP);
    sinceWall += DT;
    driftStep(drift, air, DT, true, hold ? sinceWall : 9);
    it = manner(it, s, s.y);
    flightStep(sp, s, it, air, DT, rand);
    if (s.z > 2) { s.z = 2; if (s.vz > 0) { s.vz = 0; sinceWall = 0; } if (touched < 0) { touched = t; x0 = s.x; } }
    if (s.y <= 0.012) touchGround(s, () => 0, 0.01);
    if (touched >= 0) {
      if (s.z > 1.95) wallS += DT;
      if (t - touched > 1) {
        const e = wrapPi(s.psi - a.yaw); off += Math.abs(e); n++;
        // (a swing: its heading from over twenty degrees one side of the aim to over twenty the other)
        const sd = e > 20 * DEG ? 1 : e < -20 * DEG ? -1 : 0;
        if (sd && side && sd !== side) swings++;
        if (sd) side = sd;
      }
      if (t - touched >= 10) along10 = s.x - x0;
    }
  }
  return { hold, touchedS: r2(touched), alongM: along10 === null ? null : r2(along10), headingOffAimDeg: n ? Math.round(off / n / DEG) : null, swings, atTheWallS: r2(wallS) };
}

// ---- held against a wall in its lee, the aim across it (the corner of the keeper's house)
{
  const was = [7, 11, 23].map((seed) => atLeeWall(false, seed)), now = [7, 11, 23].map((seed) => atLeeWall(true, seed));
  const say = (r: ReturnType<typeof atLeeWall>) => `${r.alongM} m along it, heading ${r.headingOffAimDeg}° off the aim, ${r.swings} swings, ${r.atTheWallS} s at the wall`;
  ok('held against a wall in its lee with the aim across it, it was turned into the wall and went nowhere the aim pointed: its heading lay over forty degrees off the aim and in ten seconds it had made under two metres along the wall the aim\'s way (the game until 2026-12-25; in a page it stayed 45 s)', was.every((r) => r.alongM !== null && r.alongM < 2 && (r.headingOffAimDeg as number) > 40), was.map(say));
  ok(`  now a wall that holds it stops it correcting for the wind (for ${WALL_HOLD_S} s after each touch): it heads where the aim points, within twenty-five degrees on average, and goes along the wall that way, over five metres in the ten seconds after it touches`, now.every((r) => r.alongM !== null && r.alongM > 5 && (r.headingOffAimDeg as number) < 25), now.map(say));
  ok('  and it does not weave there: its heading never swings from twenty degrees one side of the aim to twenty the other more than twice in those ten seconds', now.every((r) => r.swings <= 2), now.map((r) => r.swings));
  // the other side of a building, the wind pressing it onto the wall: the same rule, and it still goes the aim's way
  const onto = [7, 11].map((seed) => atLeeWall(true, seed, { x: 0.9, z: 1.6 }));
  ok('  with the wind pressing it ONTO a wall it goes along the wall the aim\'s way all the same', onto.every((r) => r.alongM !== null && r.alongM > 5), onto.map(say));
  // free of any wall the wind it corrects for is found exactly as it was: the same filter, to the last digit
  const d1 = { x: 0, z: 0 }, d2 = { x: 0, z: 0 }; let same2 = true;
  for (let i = 0; i < 120; i++) { driftStep(d1, { x: 3.2, z: -1.1 }, DT, true, 9); const k = 1 - Math.exp(-DT / 0.5); d2.x += (3.2 - d2.x) * k; d2.z += (-1.1 - d2.z) * k; if (d1.x !== d2.x || d1.z !== d2.z) same2 = false; }
  driftStep(d1, { x: 3.2, z: -1.1 }, DT, false, 9);
  ok('  away from a wall the wind it corrects for is found as it always was (half a second\'s average, to the last digit), and at rest it is none', same2 && d1.x === 0 && d1.z === 0, d2);
}

// ---- what is not changed
{
  // (each figure below is the same flight on the flight core of eaa3b786, the tip before the mend)
  // a wing that is NOT beating is the glider and the parachute it always was: nose asked right up at no speed, stalled for 156 frames of 240
  const s = newFlight(0, 30, 0, 0); s.vy = -1; const rand = seeded(3), air = stillAir();
  for (let i = 0; i < 4 * HZ; i++) flightStep(sp, s, { ...noIntent(), pitch: 1 }, air, DT, rand);
  ok('with its wings held and not beating it is the glider it was, stalled or not, to a billionth of a metre', same(s.y, 28.190531394636004) && same(s.z, 6.316501871673231) && same(s.theta, 0.19862123844144575), { y: s.y, z: s.z });
  // beating, at its cruise, turning and climbing for ten seconds (never under 2.9 m/s)
  const c = newFlight(0, 30, 0, 0); c.vz = 4.5; const cr = seeded(9), last = { t: -1 };
  for (let i = 0; i < 10 * HZ; i++) { const t = i / 60; flightStep(sp, c, { ...noIntent(), hold: 1, beats: t - last.t >= 1 / 2.2 ? ((last.t = t), 1) : 0, strength: 1, pitch: 0.55 * Math.sin(t), turn: 0.6 * Math.sin(0.7 * t) }, stillAir(), 1 / 60, cr); }
  ok('beating at its cruise, turning and climbing, it is where it was to a billionth of a metre', same(c.x, 5.0105562414645) && same(c.y, 36.39991159815851) && same(c.z, 10.218905802522373) && same(c.psi, -0.6644915175443282), { x: c.x, y: c.y, z: c.z });
  // the Pteranodon has no beat that carries it (liftG 0): the term is exactly 1 for it. Its stalled, beating flight to the last digit:
  const p = newFlight(0, 100, 0, 0); p.vz = 6; p.theta = 0.5; const pr = seeded(5);
  for (let i = 0; i < 6 * HZ; i++) flightStep(PTERANODON, p, { ...noIntent(), pitch: 1, hold: 1, beats: i % 40 === 0 ? 1 : 0, strength: 1 }, stillAir(), DT, pr);
  // (the figures are this same flight on the flight core of eaa3b786, the tip before the mend: stalled in 115 of its 360 frames)
  ok('the Pteranodon is not touched: slow, stalled and beating, it is where it was at the tip before the mend, to a billionth of a metre', same(p.y, 107.64535514514293) && same(p.z, 73.75331038607754) && PTERANODON.beat.liftG === 0, { y: p.y, z: p.z });
  const tr = trimOf(sp, wingOf(sp, 1, 0));
  ok('and from three quarters of its glide speed (2.0 m/s) the monarch\'s wing is the wing it was', Math.abs(0.75 * tr.v - 2.01) < 0.05, r2(0.75 * tr.v));
}

done();
