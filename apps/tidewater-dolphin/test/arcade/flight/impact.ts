// What decides whether a meeting with the water is a skim or a wreck (18 Flight, the playtest follow-up of 2026-12-23).
// npx tsx test/arcade/flight/impact.ts
//
// Two different measures, kept apart here as they are in skim.ts:
//   the MEETING  her own sink at the point of her bottom that goes in, the step it goes in: hurt over 2.6 m/s, a wreck
//                ('steep') at 6 m/s
//   the PUSH     the water's force on her while she is in it, in her own weights: hurt over 4, a wreck ('broke') at 9
//                held for four steps of 1/120 s
// Neither is a speed limit. Every figure is a gameplay estimate of this project's; none is a measured limit of a real
// Macchi M.33 (none is known to us). Two NACA papers are used as checks of DIRECTION only, in section 6.
import { ok, done } from '../_t';
import { rig, airborne, aim, DEG, type Rig } from './_fly';
import { trimFor } from './_chase';
import { Skim, FlatSea, SKIM, type Sea, type SeaPoint } from '../../../src/arcade/flight/skim';
import { airState, type AirState } from '../../../src/arcade/flight/model6';
import { M33, aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { NOSE_DATUM } from '../../../src/arcade/flight/instructor';
import { NO_KEYS } from '../../../src/arcade/craft/seaplane/Pilot';
import { damageState, damageWaterHit, DAMAGE_RULES } from '../../../src/arcade/flight/damage';
import { quat, qFromHPB, qmul, qaxis, rot, cross, v3 } from '../../../src/arcade/flight/vec';

const H = 1 / 120, r2 = (x: number): number => Math.round(x * 100) / 100, r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
const A = aero(M33);
/** her state at a speed along a path `down` degrees under the horizon, her fuselage `pitch` degrees nose-up, turning at `w` (her own axes, rad/s) */
function state(kmh: number, down: number, pitch = 1, w = { x: 0, y: 0, z: 0 }): AirState {
  const s = airState(); qFromHPB(s.q, 0, pitch * DEG + NOSE_DATUM, 0); s.theta = pitch * DEG + NOSE_DATUM;
  s.V = kmh / 3.6; s.v.z = s.V * Math.cos(down * DEG); s.v.y = -s.V * Math.sin(down * DEG); s.w.x = w.x; s.w.y = w.y; s.w.z = w.z; return s;
}
/** the first step in which she is wet, her lowest point 5 mm under: one dry step high up, then that */
function meet(s: AirState, sea: Sea = new FlatSea()): Skim {
  const K = new Skim('m33'); s.p.y = 10; K.step(M33, s, sea, H); s.p.y = 10 - K.clearance - 0.005; K.step(M33, s, sea, H); return K;
}
/** the sink of the fastest-sinking wet point, worked out here from her hull's points and nothing of skim.ts's arithmetic */
function sinkByHand(s: AirState, K: Skim): number {
  const fus = qmul(quat(), s.q, qaxis(quat(), 1, 0, 0, NOSE_DATUM)), spin = rot(v3(), s.q, s.w); let most = -1e9, low = 1e9;
  const P = K.hull.points.map((p) => rot(v3(), fus, v3(p.x, p.y, p.z)));
  for (const o of P) low = Math.min(low, s.p.y + o.y);
  for (const o of P) { if (s.p.y + o.y > low + 0.003) continue; const arm = cross(v3(), spin, o); most = Math.max(most, -(s.v.y + arm.y)); }
  return most;
}

// ---- 1. the meeting is her own sink at the point that goes in
{
  const bad: unknown[] = []; let n = 0;
  for (const kmh of [150, 200, 247, 248, 280, 320]) for (const down of [0.5, 1, 3, 5, 7, 10]) {
    const K = meet(state(kmh, down)), want = (kmh / 3.6) * Math.sin(down * DEG); n++;
    if (!K.wet || !K.began || Math.abs(K.hit - want) > 1e-6) bad.push({ kmh, down, hit: K.hit, want });
  }
  ok(`flat water, no turning: the speed she meets it at is her speed times the sine of her path's angle under the horizon (${n} meetings, to a millionth of a metre a second)`, bad.length === 0, bad.length ? bad.slice(0, 3) : { at200kmh5deg: r4((200 / 3.6) * Math.sin(5 * DEG)), at280kmh1deg: r4((280 / 3.6) * Math.sin(1 * DEG)) });
  const cross5 = (SKIM.hitCrash / Math.sin(5 * DEG)) * 3.6, a = meet(state(247, 5)), b = meet(state(248, 5));
  ok('on a path 5 degrees down the 6 m/s rule is crossed at 247.83 km/h: met at 247 it is not a wreck in that step, at 248 it is', Math.abs(cross5 - 247.83) < 0.01 && a.crash === '' && b.crash === 'steep', { crossesAtKmh: r2(cross5), at247: [r4(a.hit), a.crash || 'none'], at248: [r4(b.hit), b.crash] });
  // her nose, her path and (in the page) her ring are three angles: only her path's and her turning enter the meeting
  const noses = [-2, 0, 1, 4, 8].map((p) => meet(state(200, 3, p)).hit), paths = [1, 3, 5].map((d) => meet(state(200, d, 3)).hit);
  ok('the same path with her nose at -2, 0, 1, 4 and 8 degrees is the same meeting; the same nose on paths 1, 3 and 5 degrees down is three different ones', Math.max(...noses) - Math.min(...noses) < 1e-6 && paths[1] > paths[0] + 1 && paths[2] > paths[1] + 1, { sameMs: r4(noses[0]), byPathMs: paths.map(r4) });
  // turning: the point's own velocity, hers and her turning about her reference point
  const bad2: unknown[] = []; let m = 0;
  for (const wx of [-0.4, -0.15, 0.15, 0.4]) for (const wz of [-0.3, 0, 0.3]) for (const pitch of [-1, 2, 6]) {
    const s = state(200, 1, pitch, { x: wx, y: 0, z: wz }), K = meet(s), want = sinkByHand(s, K); m++;
    if (Math.abs(K.hit - want) > 1e-6) bad2.push({ wx, wz, pitch, hit: r4(K.hit), byHand: r4(want) });
  }
  const still = meet(state(200, 1, -1)).hit, turning = meet(state(200, 1, -1, { x: 0.4, y: 0, z: 0 })).hit;
  ok(`pitching or rolling as she goes in, the meeting is the sink of the point that goes in, her turning included (${m} meetings checked against her hull's points by hand)`, bad2.length === 0 && Math.abs(turning - still) > 0.3, bad2.length ? bad2.slice(0, 3) : { bowFirstStillMs: r4(still), bowFirstPitchingAt23DegPerSMs: r4(turning) });
}

// ---- 2. flown, not posed: it is the sink that decides, not the speed
interface Flown { kmh: number; hit: number; crash: string; wreckedAfterS: number | null; contacts: number; peak: number; wetS: number; dmg: number }
function flown(kmh: number, ring: number, seconds = 6, preset: 'arcade' | 'realistic' = 'arcade'): Flown {
  const r: Rig = rig('m33', preset), f = r.flyer, S = r.sortie, K = f.skim;
  airborne(r, { height: 5, fast: kmh / 3.6 / A.stall, throttle: trimFor('m33', preset, kmh) });
  const level = (): number => { const V = f.air.V || kmh / 3.6; return A.W / (0.5 * 1.225 * V * V * M33.wingArea * A.clAlpha) - NOSE_DATUM; };
  let first = -1, out: Flown = { kmh: 0, hit: 0, crash: '', wreckedAfterS: null, contacts: 0, peak: 0, wetS: 0, dmg: 0 };
  for (let n = 0; n < (3 + 16) * 120; n++) {
    if (first >= 0 && n - first >= seconds * 120) break;
    aim(r, 0, n < 360 ? level() : -ring * DEG); S.pilot.lever = f.cmd.throttle; f.cmd.aimIdle += H;
    const before = S.s.v * 3.6;
    const o = S.step(H, { body: null, keys: NO_KEYS, wind: r.wind, waterH: 0, ground: r.groundAt }, true);
    if (K.wet) { if (first < 0) { first = n; out.kmh = before; out.hit = K.hit; } out.wetS += H; out.peak = Math.max(out.peak, K.load); }
    if (S.wreck > 0 || o.events.some((e) => e.what === 'mishap')) { out.crash = K.crash || f.damage.why || 'mishap'; out.wreckedAfterS = first < 0 ? null : (n - first) / 120; break; }
    // (hurt past what her structure can take, by meetings that were each short of a wreck: she has broken up, and falls)
    if (f.damage.failed) { out.crash = 'hurt past mending'; out.wreckedAfterS = first < 0 ? null : (n - first) / 120; break; }
  }
  out.contacts = K.contacts; out.dmg = f.damage.airframe; return out;
}
{
  const fast = flown(207, 2), slow = flown(200, 20);
  ok('Arcade, from 5 m: at the higher speed with the ring 2 degrees under the horizon she skims for six seconds unhurt; at the lower with it 20 under she is wrecked in the step she touches. No speed would sort these two', fast.crash === '' && fast.hit < 1 && fast.dmg < 0.005 && fast.wetS > 2 && slow.crash === 'steep' && slow.wreckedAfterS === 0 && slow.hit >= SKIM.hitCrash && slow.kmh < fast.kmh,
    { skim: { kmh: r2(fast.kmh), sinkMs: r2(fast.hit), wetS: r2(fast.wetS), pushMostWeights: r2(fast.peak) }, wreck: { kmh: r2(slow.kmh), sinkMs: r2(slow.hit), cause: slow.crash, afterS: slow.wreckedAfterS } });
  // matched runs: the speed varied on one ring, the ring varied at one speed
  const bySpeed = [180, 200, 250, 280, 300].map((k) => flown(k, 2)), byRing = [2, 8, 10, 12, 13, 14, 16, 20].map((g) => flown(200, g));
  ok('the ring 2 degrees under, from 180 to 300 km/h: a skim at every speed, met at under half a metre a second, unhurt', bySpeed.every((x) => x.crash === '' && x.hit < 0.5 && x.dmg < 0.005), bySpeed.map((x) => `${Math.round(x.kmh)} km/h: ${r2(x.hit)} m/s, ${r2(x.peak)} W`));
  const hits = byRing.map((x) => x.hit);
  ok('200 km/h, the ring from 2 to 20 degrees under: the meeting is harder with every step of the ring, the hurt with it, and from the ring that brings 6 m/s on it is a wreck at the touch', hits.every((x, i) => i === 0 || x > hits[i - 1]) && byRing.every((x) => (x.hit >= SKIM.hitCrash) === (x.crash === 'steep' && x.wreckedAfterS === 0)) && byRing.some((x) => x.crash === 'steep') && byRing.some((x) => x.crash === '' && x.dmg > 0.02),
    byRing.map((x, i) => `ring ${[2, 8, 10, 12, 13, 14, 16, 20][i]}: ${r2(x.hit)} m/s, hurt ${r2(x.dmg)}${x.crash ? ', ' + x.crash + ' after ' + x.wreckedAfterS + ' s' : ''}`));
}

// ---- 3. the push is a different measure: nine weights for four steps
{
  // posed: level, no sink (no meeting to speak of), held at a depth
  const pushAt = (depth: number): Skim => { const s = state(200, 0, 2); const K = new Skim('m33'), sea = new FlatSea(); s.p.y = 10; K.step(M33, s, sea, H); s.p.y = 10 - K.clearance - depth; K.step(M33, s, sea, H); return K; };
  let d9 = 0; for (let d = 0.05; d < 1.2; d += 0.005) { if (pushAt(d).load >= SKIM.breakAt) { d9 = d; break; } }
  const held = (depth: number, steps: number): { crash: string; load: number; hit: number } => { const s = state(200, 0, 2); const K = new Skim('m33'), sea = new FlatSea(); s.p.y = 10; K.step(M33, s, sea, H); s.p.y = 10 - K.clearance - depth; for (let i = 0; i < steps; i++) K.step(M33, s, sea, H); return { crash: K.crash, load: K.load, hit: K.hit }; };
  const three = held(d9, 3), four = held(d9, 4), under = held(d9 - 0.03, 40);
  ok('a push of nine of her weights is survived for three steps and breaks her on the fourth; a little under nine does not break her in forty; and neither was a hard meeting', d9 > 0 && three.crash === '' && four.crash === 'broke' && under.crash === '' && under.load < SKIM.breakAt && under.load > SKIM.hurtFrom && four.hit < 0.01, { depthForNineWeightsM: r2(d9), pushWeights: r2(four.load), justUnder: r2(under.load), meetingMs: r4(four.hit) });
  // (what four steps at nine weights is: a change of her vertical speed of at least 2.9 m/s)
  ok('four steps at nine weights is an impulse that changes her vertical speed by 2.9 m/s: a wreck by the push is never a single reading', Math.abs(SKIM.breakAt * 9.81 * SKIM.steps * H - 2.94) < 0.01, { ms: r2(SKIM.breakAt * 9.81 * SKIM.steps * H) });
}

// ---- 4. going back in: every meeting is judged, none is charged twice
{
  const again = (gap: number, strike: number, first = 0.4): Skim => {
    const s = state(200, 0, 0), K = new Skim('m33'), sea = new FlatSea();
    const touch = (y: number, vy: number): void => { s.p.y = y; s.v.y = vy; K.step(M33, s, sea, H); };
    touch(0.445, -first); for (let n = 0; n < gap; n++) touch(0.5, 0); touch(0.445, -strike); return K;
  };
  const gaps = [1, 6, 11, 12, 13, 14, 15, 18, 40], K7 = gaps.map((g) => again(g, 7));
  ok('a kiss at 0.4 m/s, dry for 1 to 40 steps, then a strike at 7 m/s: a wreck at that step whatever the gap (at 13 steps it used to keep the kiss\'s figure and fly on; at 14 it was a wreck)', K7.every((K) => K.crash === 'steep' && Math.abs(K.hit - 7) < 1e-9), gaps.map((g, i) => `${g}: ${K7[i].crash || 'none'}, ${K7[i].contacts} contact${K7[i].contacts > 1 ? 's' : ''}`));
  ok('what a new contact is, for the page\'s spray and the count: dry for under a tenth of a second (11 steps) it is the same one, a tenth or more (12 steps) a new one', gaps.every((g, i) => K7[i].contacts === (g >= 12 ? 2 : 1) && K7[i].began === (g >= 12) && K7[i].again === (g < 12)), { latchS: SKIM.latch });
  const soft = gaps.map((g) => again(g, 1.1));
  ok('back in gently (1.1 m/s) after any gap: no wreck, nothing to charge', soft.every((K) => K.crash === ''), null);
  // the charge: a chattering strike is charged once; a harder one for what it is over the first
  const R = DAMAGE_RULES.realistic, charge = (first: number, second: number, gap: number): number => {
    const d = damageState(), ev: never[] = [], s = state(200, 0, 0), K = new Skim('m33'), sea = new FlatSea();
    const touch = (y: number, vy: number): void => { s.p.y = y; s.v.y = vy; K.step(M33, s, sea, H); if (K.began || K.again) damageWaterHit(R, d, K.hit, SKIM.hitHard, SKIM.hitCrash, SKIM.hitHurt, ev, K.again ? K.hitWas : 0); };
    touch(0.445, -first); for (let n = 0; n < gap; n++) touch(0.5, 0); if (second > 0) touch(0.445, -second); return d.airframe;
  };
  const once4 = charge(4, 0, 0), twice4 = charge(4, 4, 3), then5 = charge(4, 5, 3), once5 = charge(5, 0, 0), apart = charge(4, 4, 30);
  ok('met at 4 m/s, dry three steps, met again at 4: charged once. Met again at 5 instead: charged, in all, exactly what one meeting at 5 is. Two meetings at 4 a quarter of a second apart are two', once4 > 0.01 && twice4 === once4 && Math.abs(then5 - once5) < 1e-12 && Math.abs(apart - 2 * once4) < 1e-12, { oneAt4: r4(once4), chatterAt4: r4(twice4), fourThenFive: r4(then5), oneAt5: r4(once5), twoApart: r4(apart) });
}

// ---- 5. a wave is not counted twice
{
  // a level sea against one that slopes up ahead of her and is rising: the MEETING is her own sink either way (the
  // wave is not in it at all); the wave is felt where it belongs, in how fast her bottom closes with the water
  const sloped = (slope: number, rise: number): Sea => { let t = 0; return { at(_x: number, z: number, out: SeaPoint): SeaPoint { out.h = slope * z + rise * t; out.sx = 0; out.sz = slope; t += H / 6; return out; } }; };
  const flat = meet(state(200, 1)), up = meet(state(200, 1), sloped(0.08, 0)), rising = meet(state(200, 1), sloped(0, 1.5));
  ok('met on a face that slopes up 8 % ahead of her, or on water rising at 1.5 m/s: the meeting is still her own sink (the wave is not counted in it); the face is felt in how fast her bottom closes with the water, at the share the model gives it', Math.abs(up.hit - flat.hit) < 1e-6 && Math.abs(rising.hit - flat.hit) < 1e-6 && up.closing > flat.closing,
    { meetingMs: [r4(flat.hit), r4(up.hit), r4(rising.hit)], closingMs: [r2(flat.closing), r2(up.closing)], faceShare: SKIM.faceShare });
}

// ---- 6. direction, against two NACA papers (qualitative only: this is not their model and claims none of their numbers)
{
  // TR-795 (Batterson 1944, impact basin, a float at fixed trim): the greatest normal acceleration rose with the
  // resultant speed (as its square) and with the flight-path angle. Here: the greatest push in the first contact.
  const first = (kmh: number, ring: number): number => { const x = flown(kmh, ring, 0.6); return x.peak; };
  const v = [180, 220, 260, 300].map((k) => first(k, 9)), g = [6, 8, 10, 12].map((a2) => first(220, a2));
  const rising = (xs: number[]): boolean => xs.every((x, i) => i === 0 || x > xs[i - 1]);
  const n = Math.log(v[3] / v[0]) / Math.log(300 / 180);
  ok('as in NACA TR-795, the push in the first contact grows with her speed on the same ring and with the ring\'s angle at the same speed (direction only: the report found the square of the speed; this model\'s power is recorded, not claimed)', rising(v) && rising(g), { ring9deg_180to300kmh_weights: v.map(r2), at220kmh_ring6to12_weights: g.map(r2), thisModelsPowerOfSpeed: r2(n) });
}

done();
