// F035: the Pteranodon's landing, on the game's own flight core with no page: what a flare does and does not do, what
// an ordinary miss is, that a go-around is always there, and that the same approach flown with the same hands is the
// same landing at any frame rate (the three hard arrivals of 2026-12-22 on the Mac against the clean one on the AMD
// box were one script arriving differently, not two machines landing differently).
//   npx tsx test/arcade/bird/landing.ts
import { ok, done } from '../_t';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir, type Flight, type Intent, type Species } from '../../../src/arcade/craft/bird/core/types';
import { PTERANODON } from '../../../src/arcade/craft/bird/pteranodon/species';
import { APPROACH_AFTER_S, APPROACH_M, APPROACH_SINK, CLEAN_OVER_FLARE, CLEAN_SINK, SLOW_OVER_FLARE, flareSpeed, landsClean } from '../../../src/arcade/craft/bird/pteranodon/Pteranodon';
import { r2 } from './_fly';

/** its feet meet the ground with the body joint this high (the model's own figure is within a hand of it) */
const FEET = 0.8;
interface Hands { flare?: number; pitch?: number; beat?: boolean; swept?: boolean }
interface Landing { touched: boolean; t: number; vh: number; sink: number; clean: boolean; lowest: number; endY: number; endVy: number; reserve: number }
/**
 * An approach from its trimmed glide at `y0` metres over level ground. `hands(h, s)`: what is held at height h. The
 * flare key comes on over a fifth of a second and a held beat key keeps its own rhythm (1.5 a second), as the game's
 * reader gives them (core/intent.ts). `tail`: a wind from behind, m/s (negative: a headwind).
 */
function approach(hands: (h: number, s: Flight) => Hands, o: { y0?: number; hz?: number; seconds?: number; tail?: number; sp?: Species; uneven?: boolean } = {}): Landing {
  const sp = o.sp ?? PTERANODON, hz = o.hz ?? 60;
  const tr = trimOf(sp, wingOf(sp, 1, 0)), s = newFlight(0, o.y0 ?? 40, 0, 0); s.vz = tr.v * Math.cos(tr.gamma); s.vy = tr.v * Math.sin(tr.gamma); s.theta = tr.theta;
  const rand = seeded(7), air = stillAir(), jitter = seeded(99); air.z = o.tail ?? 0;
  let flare = 0, lowest = 1e9, beatT = -9, t = 0;
  while (t < (o.seconds ?? 70)) {
    // (uneven frames: each between half and one and a half of the nominal, as a busy machine's are)
    const dt = (o.uneven ? 0.5 + jitter() : 1) / hz;
    const a = hands(s.y, s);
    flare += ((a.flare ?? 0) - flare) * (1 - Math.exp(-dt / 0.2));
    const it: Intent = { ...noIntent(), pitch: a.pitch ?? 0, flare: flare > 0.04 ? flare : 0, fold: !!a.swept, spread: a.swept ? 0 : 1, hold: a.beat ? 1 : 0 };
    if (a.beat && t - beatT >= 1 / 1.5) { it.beats = 1; it.strength = 1; beatT = t; }
    flightStep(sp, s, it, air, dt, rand);
    t += dt; lowest = Math.min(lowest, s.y);
    if (s.y <= FEET && s.vy <= 0.2) { const vh = Math.hypot(s.vx, s.vz), sink = -s.vy; return { touched: true, t, vh, sink, clean: landsClean(vh, sink, sp), lowest, endY: s.y, endVy: s.vy, reserve: s.reserve }; }
  }
  return { touched: false, t, vh: Math.hypot(s.vx, s.vz), sink: -s.vy, clean: false, lowest, endY: s.y, endVy: s.vy, reserve: s.reserve };
}
const say = (l: Landing) => (l.touched ? `${r2(l.vh)} m/s over the ground sinking ${r2(l.sink)}: ${l.clean ? 'on its feet' : 'a tumble'}` : `not down: lowest ${r2(l.lowest)} m, then ${r2(l.endY)} m climbing ${r2(l.endVy)}`);

const vF = flareSpeed();
// ---- what a clean landing is
ok(`it lands on its feet at under ${CLEAN_OVER_FLARE} times its flare speed over the ground (${r2(CLEAN_OVER_FLARE * vF)} m/s; the flare speed is ${r2(vF)}) and sinking under ${CLEAN_SINK} m/s; anything else is a tumble that costs nothing`, Math.abs(vF - 8.49) < 0.02 && landsClean(11.4, 1.6) && !landsClean(11.5, 1.6) && !landsClean(9, 2.7) && landsClean(9, 2.5), r2(vF));

// ---- ordinary landings and ordinary misses
{
  const none = approach(() => ({})), flare = approach((h) => ({ flare: h < 10 ? 1 : 0 })), both = approach((h) => ({ flare: h < 10 ? 1 : 0, pitch: h < 3 ? 1 : 0 })), up = approach((h) => ({ pitch: h < 3 ? 1 : 0 }));
  ok('left to glide onto the ground with nothing asked it tumbles: its glide is half a metre a second too fast (an ordinary miss)', none.touched && !none.clean && none.vh > 11.8 && none.vh < 12.1, say(none));
  ok('the flare from ten metres with the nose raised over the last three lands it on its feet with three metres a second in hand (the landing its help describes)', both.clean && both.vh < 9.1 && both.sink < 1, say(both));
  ok('  the nose raised alone, no flare, lands it too', up.clean && up.vh < 10.5, say(up));
  ok('  the flare ALONE lands it, by a hair: 11.3 m/s against the 11.5 allowed (what is left of F035: the flare adds drag and hardly slows it; the nose is what slows it)', flare.clean && flare.vh > 11.2 && flare.vh < CLEAN_OVER_FLARE * vF, say(flare));
  const late = approach((h) => ({ flare: h < 2.5 ? 1 : 0 })), dive = approach((h) => ({ pitch: h > 8 ? -1 : 0, flare: h <= 8 ? 1 : 0 })), diveUp = approach((h) => ({ pitch: h > 8 ? -1 : 1, flare: h <= 8 ? 1 : 0 })), lean = approach((h) => ({ pitch: h > 8 ? -1 : -0.6, flare: h <= 8 ? 1 : 0 }));
  ok('  misses: a flare begun under three metres, or a flare alone after a dive, is a tumble', late.touched && !late.clean && dive.touched && !dive.clean, [say(late), say(dive)]);
  ok('  after the same dive, the flare WITH the nose raised from eight metres lands it on its feet', diveUp.clean && diveUp.vh < 9, say(diveUp));
  ok('  a flare with the nose held DOWN is a hard arrival at 19 m/s (the standing body\'s script on the Mac, 2026-12-22: 15 to 16 m/s. It leaned forward in its flare)', lean.touched && !lean.clean && lean.vh > 17, say(lean));
  const tail = approach((h) => ({ flare: h < 10 ? 1 : 0, pitch: h < 3 ? 1 : 0 }), { tail: 4 }), head = approach((h) => ({ flare: h < 10 ? 1 : 0, pitch: h < 3 ? 1 : 0 }), { tail: -5 });
  ok('  down a 4 m/s wind even the whole landing is a tumble (13 m/s over the ground); into a 5 m/s wind it touches at under 4', tail.touched && !tail.clean && head.clean && head.vh < 4.2, [say(tail), say(head)]);
}
// ---- the go-around
{
  const go = (from: number, keepFlare = false) => { let went = false; return approach((h) => { if (h < from) went = true; return went ? { beat: true, flare: keepFlare ? 1 : 0 } : { flare: h < 10 ? 1 : 0, pitch: h < 3 ? 1 : 0 }; }, { y0: 14, seconds: 25 }); };
  const g3 = go(3), g15 = go(1.5), gk = go(1.5, true);
  ok('a beat goes round again from three metres and from a metre and a half: it never touches, and is thirty-five metres up or more, still climbing nearly three metres a second, when the twenty-five seconds are out', !g3.touched && !g15.touched && g3.lowest > 2 && g15.lowest > FEET + 0.1 && g3.endY > 35 && g15.endY > 35 && g15.endVy > 2.5, [say(g3), say(g15)]);
  ok('  with the flare still held as well (a hand that forgot to let go)', !gk.touched && gk.endY > 30, say(gk));
  ok('  it costs about half its strength', g3.reserve > 0.35 && g3.reserve < 0.6, r2(g3.reserve));
  let went = false; const fast = approach((h) => { if (h < 3) went = true; return went ? { beat: true } : { pitch: -1 }; }, { y0: 40, seconds: 30 });
  ok('  and from a dive at three metres', !fast.touched && fast.lowest > FEET + 0.3 && fast.endY > 40, say(fast));
}
// ---- the same approach on any machine
{
  const hands = (h: number) => ({ flare: h < 10 ? 1 : 0, pitch: h < 3 ? 1 : 0 });
  const runs = [30, 50, 60, 90, 144].map((hz) => approach(hands, { hz })), rough = [30, 60, 120].map((hz) => approach(hands, { hz, uneven: true }));
  const vs = [...runs, ...rough].map((l) => l.vh), ss = [...runs, ...rough].map((l) => l.sink);
  ok('the same approach with the same hands is the same landing at 30, 50, 60, 90 and 144 frames a second, steady or uneven: on its feet every time, within a twentieth of a metre a second', [...runs, ...rough].every((l) => l.clean) && Math.max(...vs) - Math.min(...vs) < 0.05 && Math.max(...ss) - Math.min(...ss) < 0.05, { overTheGround: [r2(Math.min(...vs)), r2(Math.max(...vs))], sink: [r2(Math.min(...ss)), r2(Math.max(...ss))] });
}
// ---- what its player is told on the way down
ok(`its line for a landing begins ${APPROACH_M} m up, and only once it has been coming down faster than ${APPROACH_SINK} m/s for ${APPROACH_AFTER_S} s (its glide sinks 1.0: a soarer that is merely low, holding its height along a slope, is told nothing); flaring, it is told to raise the nose while it is over ${SLOW_OVER_FLARE} times its flare speed (${r2(SLOW_OVER_FLARE * vF)} m/s): a flare alone, at 11.3, is told so`, APPROACH_M === 14 && APPROACH_SINK < 1.0 && APPROACH_AFTER_S > 1 && SLOW_OVER_FLARE * vF < 11.2 && SLOW_OVER_FLARE * vF > 9.5);
// ---- for Lekan: what a flare that raised the nose itself would do (NOT applied: the flared flight is part of the glide held since 2026-12-20)
{
  const SP: Species = { ...PTERANODON, camber: { ...PTERANODON.camber, self: 0.6 } };
  const flare = approach((h) => ({ flare: h < 10 ? 1 : 0 }), { sp: SP }), late = approach((h) => ({ flare: h < 2.5 ? 1 : 0 }), { sp: SP }), dive = approach((h) => ({ pitch: h > 8 ? -1 : 0, flare: h <= 8 ? 1 : 0 }), { sp: SP }), both = approach(() => ({ flare: 1, pitch: 1 }), { sp: SP });
  ok('(measured, not applied) with the flare itself raising the nose by six tenths of what the cambered wing allows, the flare alone would arrive at 10.7 m/s, a late flare and a flare after a dive would both land, and the flare with the nose right up would still not drop it', flare.clean && flare.vh < 10.9 && late.clean && dive.clean && both.clean && both.sink < 2, [say(flare), say(late), say(dive), say(both)]);
  ok('  and the game\'s own Pteranodon has no such share set: its flared flight is the one held in glide.ts', PTERANODON.camber.self === undefined);
}

done();
