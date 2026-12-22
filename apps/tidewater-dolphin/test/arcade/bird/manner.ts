// How the monarch answers its controls where that is its own (2026-12-22): coming down (butterfly/manner.ts: the
// eased stroke and the stoop), W held as a climb that still makes way (the keys' nose-up share), and Mouse Aim holding
// its TRACK across a wind (core/aim.ts crabFor, aimOfHeading). Flown on the shared core in still air and in a steady
// wind, with the keys read by the game's own reader. The Pteranodon is given none of it.
//   npx tsx test/arcade/bird/manner.ts
import { readFileSync } from 'node:fs';
import { ok, done } from '../_t';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { aimOfHeading, crabFor, CRAB_MAX, moveAim, newAim, seedAim, steerToAim } from '../../../src/arcade/craft/bird/core/aim';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Flight, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { PTERANODON } from '../../../src/arcade/craft/bird/pteranodon/species';
import { EASE_LEAST, PULL_OUT_BY, PULL_OUT_FROM, STOOP_FROM, STOOP_SPREAD, manner, stoopFor } from '../../../src/arcade/craft/bird/butterfly/manner';
import { KEY_NOSE_UP, steadyNose } from '../../../src/arcade/craft/bird/butterfly/Butterfly';

const r2 = (x: number) => Math.round(x * 100) / 100, r1 = (x: number) => Math.round(x * 10) / 10;
const HZ = 60, dt = 1 / HZ;

// ---------------------------------------------------------------- the rule itself
{
  ok('nothing is changed until the nose is asked seven tenths down, and the stoop is whole only all the way down', stoopFor(0.5) === 0 && stoopFor(0) === 0 && stoopFor(-STOOP_FROM) === 0 && stoopFor(-1) === 1 && Math.abs(stoopFor(-0.85) - 0.5) < 1e-9);
  const s = newFlight(0, 50, 0, 0); s.beatsLeft = 3; s.beatStrength = 1;
  const level: Intent = { ...noIntent(), pitch: -0.5, hold: 1, strength: 1, spread: 1 };
  ok('a nose asked half down is passed on as it is (the very same intent), and the beats in hand are left alone', manner(level, s) === level && s.beatsLeft === 3 && s.beatStrength === 1);
  const folded: Intent = { ...noIntent(), pitch: -1, fold: true, spread: 0 };
  ok('wings drawn right in (Q, the arms dropped) are passed on as they are: still the fall they were, still how it settles', manner(folded, s) === folded && s.beatsLeft === 3);
  const eased = manner({ ...level, pitch: -0.85 }, s);
  ok('between: the stroke is eased, the burst in hand at once, the wings still spread and still beating', eased.hold > 0.4 && eased.hold < 0.6 && eased.strength === eased.hold && eased.spread === 1 && Math.abs(s.beatStrength - eased.hold) < 1e-9 && s.beatsLeft === 3, { hold: r2(eased.hold) });
  // continuity: the stroke falls steadily to its least where the stoop begins, and the wing begins to come in from whole
  const holds: number[] = [], spreads: number[] = [];
  for (let p = -0.7; p >= -1.00001; p -= 0.0005) { const t = newFlight(0, 50, 0, 0); t.beatsLeft = 3; t.beatStrength = 1; const m = manner({ ...level, pitch: p }, t); holds.push(m.hold); spreads.push(m.spread); }
  const jumpH = Math.max(...holds.slice(1).map((h, i) => (h > 0 && holds[i] > 0 ? Math.abs(h - holds[i]) : 0))), jumpS = Math.max(...spreads.slice(1).map((v, i) => Math.abs(v - spreads[i])));
  const least = Math.min(...holds.filter((h) => h > 0));
  ok(`asked a little more, it does a little more: the stroke eases without a step down to ${EASE_LEAST} of itself, then stops; the wing comes in without a step to ${STOOP_SPREAD}`, jumpH < 0.005 && jumpS < 0.02 && Math.abs(least - EASE_LEAST) < 0.005 && holds.at(-1) === 0 && Math.abs(spreads.at(-1)! - STOOP_SPREAD) < 1e-9 && spreads[0] === 1, { biggestStepOfStroke: r2(jumpH), biggestStepOfWing: r2(jumpS), leastStroke: r2(least) });
  // a body is left as it was: its lean dips and hurries it, and it drops by letting its arms fall
  const lean: Intent = { ...noIntent(), source: 'body', pitch: -1, beats: 1, strength: 0.9, spread: 1 }, sb = newFlight(0, 50, 0, 0); sb.beatsLeft = 3; sb.beatStrength = 1;
  ok('a BODY leaning all the way forward is passed on as it is (the very same intent): its arms\' beats are still beats, nothing is eased, the wings stay spread', manner(lean, sb, 30) === lean && sb.beatsLeft === 3 && sb.beatStrength === 1);
  const stoop = manner({ ...level, pitch: -1, beats: 1 }, s);
  ok('all the way down: no new beat, the burst in hand let go within a wingbeat, the wings half in', stoop.beats === 0 && stoop.hold === 0 && stoop.spread === STOOP_SPREAD && s.beatsLeft <= 0.4);
  // near the ground it pulls out
  const down: Intent = { ...level, pitch: -1 }, t = () => { const f = newFlight(0, 5, 0, 0); f.beatsLeft = 3; f.beatStrength = 1; return f; };
  const high = manner(down, t(), 6), from = manner(down, t(), PULL_OUT_FROM), mid = manner(down, t(), (PULL_OUT_FROM + PULL_OUT_BY) / 2), low = manner(down, t(), PULL_OUT_BY), on = manner(down, t(), 0);
  ok(`it does not stoop into the ground: whole from ${PULL_OUT_FROM} m over it, eased half way down to it (still beating, wings spread), and from ${PULL_OUT_BY} m its wings work as if nothing were asked but the nose`, high.spread === STOOP_SPREAD && from.spread === STOOP_SPREAD && mid.hold > 0.3 && mid.hold < 0.8 && mid.spread === 1 && low === down && on === down, { halfWayStroke: r2(mid.hold) });
}

// ---------------------------------------------------------------- a body's lean, through the game's reader
{
  // what the reader makes of a lean (the body-input axis: 1 is twelve degrees forward, after its own dead zone and curve)
  const nose = (leanY: number): number => new IntentReader().read({ down: () => false, hit: () => false }, { confidence: 1, axes: { leanX: 0, leanY, armsOut: 1, armsRaised: 0, crouch: 0 }, flap: null } as never, 10, dt, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2 }).pitch;
  const at = [0.3, 0.46, 0.5, 0.62, 0.7, 1].map((v) => [v, r2(nose(v))]);
  ok('a forward lean of under half the axis is already seven tenths of the nose, and five eighths of it is all of the nose: an ordinary lean reaches where the keys\' stroke eases and stops (which is why a body is left out of that)', nose(0.46) < -0.69 && nose(0.46) > -0.72 && nose(0.3) > -0.45 && nose(0.63) <= -0.99, at);
}

// ---------------------------------------------------------------- flown: the keys, in still air
interface Out { v: number; vh: number; vy: number; open: number; beating: boolean; psi: number; top: number; s: Flight }
/** fly by keys from level cruise: `held(t)` the keys down at t. Returns the mean of its last second */
function byKeys(seconds: number, held: (t: number) => string[], o: { noseUp?: number; plain?: boolean } = {}): Out & { rows: { t: number; vy: number; open: number; beating: boolean; v: number }[] } {
  const sp = MONARCH, s = newFlight(0, 200, 0, 0), a = stillAir(), rand = seeded(5);
  s.vz = 4.6; s.open = 1;
  const reader = new IntentReader(), now = new Set<string>(), was = new Set<string>();
  const keys = { down: (c: string) => now.has(c), hit: (c: string) => now.has(c) && !was.has(c) };
  let vyS = 0, n = 0, v = 0, vh = 0, vy = 0, top = 0; const rows: { t: number; vy: number; open: number; beating: boolean; v: number }[] = [];
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i * dt;
    now.clear(); for (const k of held(t)) now.add(k);
    let it: Intent = reader.read(keys, null, t, dt, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, keyRampOn: 8, keyRampOff: 12, keyNoseUp: o.noseUp ?? KEY_NOSE_UP });
    was.clear(); for (const k of now) was.add(k);
    vyS += (s.vy - vyS) * (1 - Math.exp(-dt / 0.3));
    if (it.hold > 0 && !it.fold && !now.has('KeyW') && !now.has('KeyS')) it = { ...it, pitch: steadyNose(vyS) };
    if (!o.plain) it = manner(it, s);
    flightStep(sp, s, it, a, dt, rand);
    top = Math.max(top, s.airspeed);
    rows.push({ t, vy: s.vy, open: s.open, beating: s.beatsLeft > 0, v: s.airspeed });
    if (t >= seconds - 1) { n++; v += s.airspeed; vh += Math.hypot(s.vx, s.vz); vy += s.vy; }
  }
  return { v: v / n, vh: vh / n, vy: vy / n, open: s.open, beating: s.beatsLeft > 0, psi: s.psi, top, s, rows };
}
{
  const level = byKeys(6, () => ['Space']);
  ok('Space held, no nose key: level, at a monarch\'s own flapping speed (16 to 19 km/h: 4.4 to 5.3 m/s)', Math.abs(level.vy) < 0.25 && level.v > 4.3 && level.v < 5.4, { airspeed: r2(level.v), climb: r2(level.vy), kmh: r1(level.v * 3.6) });
  const stoop = byKeys(5, () => ['Space', 'KeyS']);
  ok('S held (with Space or without): the stoop. It comes down three to five metres a second, still going ahead at over three, wings half in and not beating', stoop.vy < -3 && stoop.vy > -5 && stoop.vh > 3 && Math.abs(stoop.open - STOOP_SPREAD) < 0.08 && !stoop.beating, { down: r2(-stoop.vy), ahead: r2(stoop.vh), wing: r2(stoop.open) });
  const was = byKeys(5, () => ['Space', 'KeyS'], { plain: true });
  ok('  as it was before (the nose all the way down on wings beating at full strength): two metres a second and no more, which rising air over the headland cancelled', was.vy > -2.6 && was.vy < -1.2 && stoop.vy < was.vy - 1, { downWas: r2(-was.vy), downNow: r2(-stoop.vy) });
  ok('  nothing is added to it: in the stoop it is never faster through the air than six metres a second (a hurried monarch is reported at eleven)', stoop.top < 6.2, r2(stoop.top));
  const fall = byKeys(3, (t) => (t < 0.5 ? ['Space'] : ['KeyQ']));
  ok('  and it is not the fall: wings drawn right in (Q) still drop it faster', fall.vy < stoop.vy - 1, { stoop: r2(stoop.vy), wingsIn: r2(fall.vy) });
  // let go: the wings are open again and beating within half a second, and the fall is stopped inside a second and a half
  const rec = byKeys(5, (t) => (t < 2.5 ? ['Space', 'KeyS'] : ['Space']));
  const at = (t: number) => rec.rows[Math.round(t * HZ)];
  ok('S let go: the wings are open and working again within half a second, and it has stopped coming down a second and a half later', at(3.0).open > 0.9 && at(3.0).beating && at(4.0).vy > -0.6 && Math.abs(rec.vy) < 0.4, { openAfterHalfASecond: r2(at(3.0).open), climbAfter1p5s: r2(at(4.0).vy) });
  // a tap is a dip, not a stoop
  const tap = byKeys(3, (t) => (t > 1 && t < 1.12 ? ['Space', 'KeyS'] : ['Space']));
  const lowest = Math.min(...tap.rows.map((x) => x.vy)), wing = Math.min(...tap.rows.map((x) => x.open));
  ok('a tap of S (an eighth of a second) is a dip: it comes down less than a metre a second for a moment, and the wings hardly come in', lowest > -1.6 && lowest < -0.1 && wing > 0.8, { fastestDown: r2(lowest), leastWing: r2(wing) });
  // held all the way to the ground: it comes in on working wings
  {
    const sp = MONARCH, s = newFlight(0, 8, 0, 0), a = stillAir(), rand = seeded(4); s.vz = 4.6; s.open = 1;
    const reader = new IntentReader(), keys = { down: (c: string) => c === 'Space' || c === 'KeyS', hit: () => false };
    let touch: { vy: number; beating: boolean; open: number } | null = null, fastest = 0;
    for (let i = 0; i < 8 * HZ && !touch; i++) {
      const it = manner(reader.read(keys, null, i * dt, dt, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, keyRampOn: 8, keyRampOff: 12, keyNoseUp: KEY_NOSE_UP }), s, s.y);
      flightStep(sp, s, it, a, dt, rand); fastest = Math.min(fastest, s.vy);
      if (s.y <= 0.02) touch = { vy: s.vy, beating: s.beatsLeft > 0, open: s.open };
    }
    ok('S held all the way down from eight metres: it stoops, pulls out over the last metre and meets the ground on working wings, slower than it was falling (so it touches and is off again, as it always did, and does not drop onto it)', !!touch && touch.beating && touch.open > 0.9 && touch.vy > fastest + 0.8 && fastest < -3, touch && { fastestDown: r2(-fastest), atTheGround: r2(-touch.vy), wing: r2(touch.open) });
  }
  // steered in the stoop
  const turned = byKeys(2.5, (t) => (t < 1 ? ['Space', 'KeyS'] : ['KeyS', 'KeyA']));
  ok('in the stoop it is still steered (A held: it turns left, a third as fast as on working wings)', wrapPi(turned.psi) > 0.6 && wrapPi(turned.psi) < 2.6, r2(wrapPi(turned.psi)));
  // W held
  const climb = byKeys(6, () => ['Space', 'KeyW']), full = byKeys(6, () => ['Space', 'KeyW'], { noseUp: 1 });
  ok(`W held is a climb that still makes way (the key asks ${KEY_NOSE_UP} of the nose): over a metre a second up while going ahead at over three`, climb.vy > 1.0 && climb.vh > 3.0, { up: r2(climb.vy), ahead: r2(climb.vh) });
  ok('  where the whole nose stood it on its tail: ahead at under two and a half metres a second, which the ordinary breeze carries backwards', full.vh < 2.6 && full.vy > climb.vy, { aheadWas: r2(full.vh), upWas: r2(full.vy) });
}

// ---------------------------------------------------------------- Mouse Aim across a wind
/** fly by the aim for `seconds` in a steady wind: Space held for the wings, the aim left where `yaw`, `pitch` put it */
function byAim(seconds: number, wind: { x: number; z: number }, o: { compensate: boolean; yaw?: number; from?: number; pitch?: number; noseUp?: number }) {
  const sp = MONARCH, s = newFlight(0, 200, 0, o.from ?? 0), a = stillAir(), rand = seeded(9), aim = newAim();
  a.x = wind.x; a.z = wind.z;
  s.vx = Math.sin(s.psi) * 4.6 + wind.x; s.vz = Math.cos(s.psi) * 4.6 + wind.z; s.open = 1;
  const reader = new IntentReader(), keys = { down: (c: string) => c === 'Space', hit: () => false };
  const drift = { x: 0, z: 0 };
  seedAim(aim, s, true); aim.yaw = o.yaw ?? 0; aim.pitch = o.pitch ?? 0; aim.on = true;
  let turnMost = 0, x1 = 0, z1 = 0, x0 = 0, z0 = 0, psi = 0, n = 0, trackErr = 0, vh = 0, vy = 0;
  for (let i = 0; i < seconds * HZ; i++) {
    const t = i * dt, it: Intent = reader.read(keys, null, t, dt, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2 });
    const st = steerToAim(sp, s, aim, dt, o.compensate ? drift : null);
    it.turn = st.turn; it.pitch = Math.min(st.pitch, o.noseUp ?? 1); turnMost = Math.max(turnMost, Math.abs(st.turn), Math.abs(st.pitch));
    const k = 1 - Math.exp(-dt / 0.5); drift.x += (a.x - drift.x) * k; drift.z += (a.z - drift.z) * k;
    flightStep(sp, s, manner(it, s), a, dt, rand);
    if (i === Math.round(3 * HZ)) { x0 = s.x; z0 = s.z; }
    if (t >= 3) { n++; psi += wrapPi(s.psi - aim.yaw); trackErr += wrapPi(Math.atan2(s.vx, s.vz) - aim.yaw); vh += Math.hypot(s.vx - a.x, s.vz - a.z); vy += s.vy; }
    x1 = s.x; z1 = s.z;
  }
  // how far it went along the aim and across it, from three seconds in
  const ax = Math.sin(aim.yaw), az = Math.cos(aim.yaw), dx = x1 - x0, dz = z1 - z0;
  return { along: dx * ax + dz * az, across: dx * az - dz * ax, crab: psi / n, track: trackErr / n, turnMost, s, aim, ahead: vh / n, up: vy / n };
}
{
  const calm = byAim(8, { x: 0, z: 0 }, { compensate: true }), calmPlain = byAim(8, { x: 0, z: 0 }, { compensate: false });
  ok('in still air nothing is different: the same flight to the millimetre with the wind hold and without it', Math.abs(calm.s.x - calmPlain.s.x) < 1e-9 && Math.abs(calm.s.z - calmPlain.s.z) < 1e-9 && Math.abs(calm.s.y - calmPlain.s.y) < 1e-9);
  const cross = byAim(9, { x: 3, z: 0 }, { compensate: true }), carried = byAim(9, { x: 3, z: 0 }, { compensate: false });
  ok('a 3 m/s breeze across the aim: it heads into it and GOES where the aim points (within a tenth of the way to one side)', Math.abs(cross.across) < 0.1 * cross.along && Math.abs(cross.track) < 0.08 && Math.abs(cross.crab) > 0.45 && Math.abs(cross.crab) < 0.95, { alongM: r1(cross.along), acrossM: r1(cross.across), headsOffTheAimDeg: Math.round(cross.crab * 57.3), trackOffTheAimDeg: Math.round(cross.track * 57.3) });
  ok('  where holding its HEADING on the aim (as it did) it is carried: more than half as far to the side as ahead', Math.abs(carried.across) > 0.5 * carried.along, { alongM: r1(carried.along), acrossM: r1(carried.across) });
  ok('  it heads INTO the wind to do it (the breeze toward +x, the aim toward +z: its nose is toward −x)', Math.sin(cross.s.psi) < -0.4);
  const head = byAim(8, { x: 0, z: -3 }, { compensate: true }), tail = byAim(8, { x: 0, z: 3 }, { compensate: true });
  ok('a breeze straight on the nose or the tail turns it nowhere (it is slower or faster over the ground, on the aim)', Math.abs(head.crab) < 0.03 && Math.abs(tail.crab) < 0.03 && head.along < tail.along - 25, { against: r1(head.along), with: r1(tail.along) });
  const strong = byAim(8, { x: 7, z: 0 }, { compensate: true });
  ok('a breeze across it that is more than its own speed it can only partly hold: it heads sixty degrees into it and no more, is carried, and what is asked of its wings never leaves −1..1', Math.abs(Math.abs(strong.crab) - CRAB_MAX) < 0.06 && strong.across > 0.3 * Math.abs(strong.along) && strong.turnMost <= 1, { headsOffDeg: Math.round(strong.crab * 57.3), alongM: r1(strong.along), acrossM: r1(strong.across) });
  // the figure itself
  const s = newFlight(0, 100, 0, 0); s.vz = 4.6;
  ok('with no wind given, or none blowing, it heads where the aim points', crabFor(s, 0, null) === 0 && crabFor(s, 0.7, undefined) === 0 && crabFor(s, 0.3, { x: 0, z: 0 }) === 0);
  // the aim that holds the heading it has: coming on, and a turn key let go, move nothing
  const d = { x: 3, z: 1 }; s.vx = d.x; s.vz = 4.6 + d.z; s.psi = 0.4; s.vx += Math.sin(0.4) * 4.6 - 0; s.vz = Math.cos(0.4) * 4.6 + d.z;
  const yaw = aimOfHeading(s, d);
  ok('the aim it is given when it comes on, or when a turn key is let go, is the one whose track it is already holding: its heading needs no change', Math.abs(wrapPi(yaw + crabFor(s, yaw, d) - s.psi)) < 0.01 && Math.abs(wrapPi(yaw - s.psi)) > 0.2 && aimOfHeading(s, null) === s.psi, { headingDeg: Math.round(s.psi * 57.3), aimDeg: Math.round(yaw * 57.3) });
  const A = newAim(); seedAim(A, s, true); A.yaw = yaw; A.on = true;
  ok('  so the first thing asked of it is no turn (under a twentieth of all it has)', Math.abs(steerToAim(MONARCH, s, A, dt, d).turn) < 0.05);
  // the aim pointed steeply up asks no more of the nose than W does
  const steep = byAim(7, { x: 0, z: 0 }, { compensate: true, pitch: 1.1, noseUp: KEY_NOSE_UP }), onTail = byAim(7, { x: 0, z: 0 }, { compensate: true, pitch: 1.1 });
  const shared = readFileSync(new URL('../../../src/arcade/craft/bird/shared/FlyingAnimal.ts', import.meta.url), 'utf8');
  ok(`the aim pointed steeply up asks no more nose-up than its W key (${KEY_NOSE_UP}): it climbs over a metre a second still going ahead at over three, where all of the nose left it under two and a half (and the breeze took it backwards off the lighthouse's wall)`, steep.up > 1 && steep.ahead > 3 && onTail.ahead < 2.6 && shared.includes('it.pitch = Math.min(st.pitch, this.keyRamp().keyNoseUp ?? 1)'), { ahead: r2(steep.ahead), up: r2(steep.up), aheadWas: r2(onTail.ahead), upWas: r2(onTail.up) });
  // the hand still moves the aim as it did
  const B = newAim(); seedAim(B, s, true); const y0 = B.yaw; moveAim(B, 100, 0, 1, false);
  ok('the hand moves the aim exactly as before (a hundred counts to the right: 12.6 degrees)', Math.abs(wrapPi(B.yaw - y0) + 0.22) < 1e-9);
}

// ---------------------------------------------------------------- the Pteranodon has none of it
{
  const dir = new URL('../../../src/arcade/craft/bird/', import.meta.url);
  const shared = readFileSync(new URL('shared/FlyingAnimal.ts', dir), 'utf8'), ptero = readFileSync(new URL('pteranodon/Pteranodon.ts', dir), 'utf8');
  ok('the shared animal\'s hooks do nothing unless a species overrides them: no drift held, the air as the shared model gives it, the keys as they were', /protected drift\(\)[^\n]*\{ return null; \}/.test(shared) && /protected shapeAir\(_dt: number\): void \{ \/\*[^\n]*\*\/ \}/.test(shared) && /protected keyRamp\(\)[^\n]*\{ return \{\}; \}/.test(shared));
  ok('the Pteranodon overrides none of them and does not read the butterfly\'s near-ground air, its manner or the tower\'s shadow', !/\bdrift\(\)|shapeAir\(|keyRamp\(|nearAir|manner|towerShadow|bankLee/.test(ptero));
  // and the aim's law for it, with no drift, is what it was: a bank animal holding its heading on the aim
  const s = newFlight(0, 300, 0, 0); s.vz = 11.8; const A = newAim(); seedAim(A, s, true); A.on = true; A.yaw = 0.5;
  const a = steerToAim(PTERANODON, s, A, dt), b = steerToAim(PTERANODON, s, { ...A }, dt, null);
  ok('for it the aim asks what it asked (no drift is given: the same turn to the last digit)', a.turn === b.turn && Math.abs(a.turn + 0.5 / 0.7) < 1e-9, r2(a.turn));
}

done();
