// A body and the old keys onto open water (04 Seaplanes, 2026-12-25; F006): the let-down in 04's `assist()` that
// 18 measured on 2026-12-22 and that was never wired in. Flown without a screen through the game's own Sortie, Flyer,
// rigid aircraft, contact with the water and damage (the rig of test/arcade/flight/_fly.ts).
//   npx tsx test/arcade/flight/letdown.ts [--table]
//
//   1. AS IT WAS, reproduced: with nothing said about open water the rigid aircraft is held off at any lean (3.5 m at
//      the standard level, 12 m at the fullest); 04's point mass is held off whatever is said.
//   2. the standard level over open water: a lean forward lets her down to a sink of 0.4 m/s at the water, in all three
//      aircraft, both presets, at 1.6, 1.8 and 2.5 times the stall and leans of 0.2, 0.5 and 1.0 (the 54 flights).
//   3. the fullest level (a newcomer's): its 12 m floor holds for a lean of a third; a lean of two thirds or more is
//      meant, and she is let down the same way.
//   4. an unsteady lean, a moving chop, the lean let go, leaned back, the lever shut while fast.
//   5. what is NOT changed: no lean, not open water, slow enough to alight, the expert level: the same answer from
//      `assist()` to the last bit, with and without open water (six metres up and more; under that, over open water,
//      her bank is kept to what leaves her wing dry, and nothing else differs).
import { ok, done } from '../_t';
import { rig, airborne, fly, type Rig } from './_fly';
import { aero, assist, AID, MAX_BANK, SKIM_SINK, SKIM_LEAN, SKIM_MEANT, SKIM_BANK, SKIM_BANK_PER_M, M33, S6B, MC72, type AssistLevel, type FlightControls, type FlightState } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import type { Sea } from '../../../src/arcade/flight/skim';
import type { PresetId } from '../../../src/arcade/flight/modes';

const table = process.argv.includes('--table');
const NAMES: Record<string, string> = { m33: 'M.33', s6b: 'S.6B', mc72: 'M.C.72' };
const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
/** a chop a third of a metre from trough to crest, waves 9 and 23 m long, moving (the skim tests' own) */
const chop = (clock: () => number): Sea => ({ at(x, z, out) { const t = clock(), k1 = (2 * Math.PI) / 9, k2 = (2 * Math.PI) / 23; out.h = 0.16 * Math.sin(k1 * (z - 3.7 * t)) + 0.09 * Math.sin(k2 * (0.6 * x + 0.8 * z - 6 * t)); out.sz = 0.16 * k1 * Math.cos(k1 * (z - 3.7 * t)) + 0.09 * k2 * 0.8 * Math.cos(k2 * (0.6 * x + 0.8 * z - 6 * t)); out.sx = 0.09 * k2 * 0.6 * Math.cos(k2 * (0.6 * x + 0.8 * z - 6 * t)); return out; } });

interface Out { touched: boolean; afterS: number; metMs: number; sinkAtTouch: number; kmhAtTouch: number; pushMost: number; deepCm: number; gMost: number; contacts: number; lowest: number; damage: number; crash: string; events: string; mode: string; heldAtM: number; awayS: number }
interface Opt { id: string; preset?: PresetId; level?: AssistLevel; fast: number; lean: number; lever?: number; from?: number; rigid?: boolean; open?: number; noise?: number; sea?: 'flat' | 'chop'; seconds?: number; then?: 'hold' | 'level' | 'back' }
function flight(o: Opt): Out {
  const r: Rig = rig(o.id, o.preset ?? 'arcade'); const f = r.flyer;
  f.bodyRigid = o.rigid ?? true; f.cmd.source = 'body'; r.sortie.assist = o.level ?? 'standard';
  f.clear = o.open ?? 1;                       // the page's seaFor() sets this every frame: here the test does
  let clock = 0; if (o.sea === 'chop') f.sea = chop(() => clock);
  const lever = o.lever ?? (o.fast > 2 ? 0.9 : 0.6);
  airborne(r, { height: o.from ?? 30, fast: o.fast, throttle: lever }); f.cmd.source = 'body';
  const K = f.skim, seconds = o.seconds ?? 45;
  const out: Out = { touched: false, afterS: -1, metMs: 0, sinkAtTouch: 0, kmhAtTouch: 0, pushMost: 0, deepCm: 0, gMost: 0, contacts: 0, lowest: 99, damage: 0, crash: '', events: '', mode: '', heldAtM: 0, awayS: -1 };
  let tTouch = -1, low2 = 0, n2 = 0, tBack = -1;
  fly(r, seconds, (q) => {
    clock = q.t;
    const t = q.t, n = o.noise ?? 0;
    // (a body is never still: a tracker's lean wanders a little at one to three cycles a second)
    const wob = n * (0.6 * Math.sin(2 * Math.PI * 1.3 * t) + 0.4 * Math.sin(2 * Math.PI * 2.9 * t + 1));
    let y = o.lean + wob;
    // once she has touched: the lean held on for six seconds (`hold`); let go (`level`); or leaned back (`back`)
    if (tTouch >= 0 && t - tTouch > ((o.then ?? 'hold') === 'hold' ? 6 : 0.4)) { y = o.then === 'level' ? wob : 0.4 + wob; if (tBack < 0) tBack = t; }
    q.sortie.pilot.x = n ? n * 0.5 * Math.sin(2 * Math.PI * 0.7 * t) : 0; q.sortie.pilot.y = clamp(y, -1, 1); q.flyer.cmd.throttle = lever;
    const s = q.sortie.s, h = q.sortie.height, up = f.rigid && K.clearance < 90 ? K.clearance : h;
    // (her height is the sortie's own figure, which is set by its first step: the first half second is not read)
    if (s.mode === 'air' && t > 0.5) out.lowest = Math.min(out.lowest, up);
    if (f.rigid && K.wet) {
      if (!out.touched) { out.touched = true; tTouch = t; out.afterS = t; out.sinkAtTouch = -f.air.v.y; out.kmhAtTouch = f.air.V * 3.6; }
      out.pushMost = Math.max(out.pushMost, K.load); out.deepCm = Math.max(out.deepCm, K.depth * 100); out.metMs = Math.max(out.metMs, K.hit);
    }
    if (f.rigid) out.gMost = Math.max(out.gMost, f.air.n);
    if (t > seconds - 6 && s.mode === 'air') { low2 += up; n2++; }
    if (tBack >= 0 && out.awayS < 0 && s.mode === 'air' && up > 1.5) out.awayS = t - tBack;
    if (tTouch >= 0 && t - tTouch > 12) return true;
    return s.mode === 'water' || q.events.includes('mishap');
  });
  out.contacts = K.contacts; out.damage = f.damage.airframe; out.crash = K.crash; out.events = r.events.filter((e) => e !== 'throttle').join(','); out.mode = r.sortie.s.mode;
  out.heldAtM = n2 ? low2 / n2 : 0;
  return out;
}
const r2 = (x: number): number => Math.round(x * 100) / 100;
const say = (what: string, R: Out): void => { if (table) console.log(`     ${what.padEnd(58)} | ${R.touched ? `touch after ${R.afterS.toFixed(1)} s at ${R.kmhAtTouch.toFixed(0)} km/h, sink ${R.sinkAtTouch.toFixed(2)} m/s, met ${R.metMs.toFixed(2)}, push ${R.pushMost.toFixed(2)} W, ${R.deepCm.toFixed(0)} cm, ${R.gMost.toFixed(1)} g, contacts ${R.contacts}, dmg ${R.damage.toFixed(2)}${R.crash ? ' CRASH ' + R.crash : ''}${R.awayS >= 0 ? `, away in ${R.awayS.toFixed(1)} s` : ''}` : `never touches: lowest ${R.lowest.toFixed(1)} m, held at ${R.heldAtM.toFixed(1)} m`} | ${R.mode}${R.events ? ' [' + R.events + ']' : ''}`); };

// ---- 1. as it was, reproduced
{
  const leans = [-0.2, -0.4, -0.7, -1.0];
  const std = leans.map((lean) => flight({ id: 'm33', fast: 1.8, lean, open: 0 }));
  std.forEach((R, i) => say(`M.33 200 km/h standard, not told the water is open, lean ${-leans[i]}`, R));
  ok('AS IT WAS (the hold-off): the M.33 at 200 km/h with the power on and a lean of 0.2, 0.4, 0.7 or 1.0 held for 45 s never touches: held 3.5 to 5.5 m over the water', std.every((R) => !R.touched && R.heldAtM > 3.4 && R.heldAtM < 5.6), std.map((R) => r2(R.heldAtM)));
  const full = [-0.4, -1.0].map((lean) => flight({ id: 'm33', level: 'full', fast: 1.8, lean, open: 0 }));
  ok('AS IT WAS (the fullest level\'s floor): held 12 to 14 m up at any lean', full.every((R) => !R.touched && R.heldAtM > 11.5 && R.heldAtM < 14.5), full.map((R) => r2(R.heldAtM)));
  const classic = ['m33', 's6b', 'mc72'].flatMap((id) => [-0.4, -1.0].map((lean) => flight({ id, fast: 1.8, lean, rigid: false, open: 1 })));
  classic.forEach((R) => say('point mass (?flyBody=classic), open water said', R));
  const classicWas = ['m33', 's6b', 'mc72'].flatMap((id) => [-0.4, -1.0].map((lean) => flight({ id, fast: 1.8, lean, rigid: false, open: 0 })));
  ok('04\'s point mass (?flyBody=classic) is held off exactly as before in all three aircraft, though the water is open: it has no skim and is told nothing (never touches, never under 2.5 m, and to the centimetre the flight it flies with nothing said of the water)', classic.every((R, i) => !R.touched && R.lowest > 2.5 && R.heldAtM > 3.4 && !R.events.includes('mishap') && R.lowest === classicWas[i].lowest && R.heldAtM === classicWas[i].heldAtM), classic.map((R) => ({ lowest: r2(R.lowest), held: r2(R.heldAtM) })));
}

// ---- 2. the standard level over open water: the 54 flights
{
  const all: { o: Opt; R: Out }[] = [];
  for (const id of ['m33', 's6b', 'mc72']) for (const preset of ['arcade', 'realistic'] as PresetId[]) for (const fast of [1.6, 1.8, 2.5]) for (const lean of [-0.2, -0.5, -1.0]) {
    const o: Opt = { id, preset, fast, lean }; const R = flight(o); all.push({ o, R });
    say(`${NAMES[id]} ${preset} ${Math.round(fast * aero(rig(id, preset).sortie.a).stall * 3.6)} km/h lean ${-lean}`, R);
  }
  const bad = all.filter(({ R }) => !R.touched || R.sinkAtTouch > 0.9 || R.metMs > 0.9 || R.damage > 0 || R.crash || R.events.includes('mishap'));
  const sinks = all.map(({ R }) => R.sinkAtTouch), push = all.map(({ R }) => R.pushMost);
  ok(`the standard level over open water, from 30 m: all ${all.length} flights (three aircraft, Arcade and Realistic, 1.6, 1.8 and 2.5 times the stall, leans of 0.2, 0.5 and 1.0) touch the water at under 0.9 m/s with no damage and no mishap`, all.length === 54 && bad.length === 0,
    bad.length ? bad.map(({ o, R }) => ({ ...o, touched: R.touched, sink: r2(R.sinkAtTouch), met: r2(R.metMs), dmg: R.damage, crash: R.crash, ev: R.events })) : { sinkMs: `${r2(Math.min(...sinks))} to ${r2(Math.max(...sinks))}`, pushW: `${r2(Math.min(...push))} to ${r2(Math.max(...push))}` });
  ok('...and the sink she arrives with is the one asked for, not her speed\'s: it does not grow from 1.6 to 2.5 times the stall (an angle would more than double it)', ['m33', 's6b', 'mc72'].every((id) => { const s = (fast: number): number => Math.max(...all.filter(({ o }) => o.id === id && o.fast === fast).map(({ R }) => R.sinkAtTouch)); return s(2.5) < s(1.6) * 1.6 + 0.15; }), Object.fromEntries(['m33', 's6b', 'mc72'].map((id) => [id, [1.6, 1.8, 2.5].map((fast) => r2(Math.max(...all.filter(({ o }) => o.id === id && o.fast === fast).map(({ R }) => R.sinkAtTouch))))])));
  const far = ['m33', 's6b', 'mc72'].flatMap((id) => [flight({ id, fast: 1.8, lean: -1.0, from: 120, seconds: 60 }), flight({ id, fast: 1.8, lean: -0.3, from: 6 })]);
  far.forEach((R) => say('from 120 m at full lean / from 6 m at 0.3', R));
  ok('from 120 m with the lean full forward, and from 6 m with a lean of 0.3: touched at under 0.9 m/s, no damage', far.every((R) => R.touched && R.sinkAtTouch < 0.9 && R.damage === 0 && !R.crash), far.map((R) => r2(R.sinkAtTouch)));
}

// ---- 3. the fullest level: the floor for a small lean, the water for a lean that is meant
{
  const ids = ['m33', 's6b', 'mc72'];
  const small = ids.flatMap((id) => [-0.2, -0.3].map((lean) => flight({ id, level: 'full', fast: 1.8, lean })));
  small.forEach((R) => say('full, open water, a lean of 0.2 or 0.3', R));
  const smallWas = ids.flatMap((id) => [-0.2, -0.3].map((lean) => flight({ id, level: 'full', fast: 1.8, lean, open: 0 })));
  ok(`the fullest level over open water, a lean of 0.2 or 0.3 (under ${SKIM_MEANT[0]}): nothing has changed for a newcomer, she is held 12 to 15 m up, at the very height she is held with nothing said of the water`, small.every((R, i) => !R.touched && R.heldAtM > 11.5 && R.heldAtM < 15.5 && R.heldAtM === smallWas[i].heldAtM && R.lowest === smallWas[i].lowest), small.map((R) => r2(R.heldAtM)));
  const mid = ids.map((id) => flight({ id, level: 'full', fast: 1.8, lean: -0.5 }));
  mid.forEach((R) => say('full, open water, a lean of 0.5', R));
  ok('...a lean of a half brings the floor half way down: held between 3 and 9 m, dry', mid.every((R) => !R.touched && R.heldAtM > 3 && R.heldAtM < 9), mid.map((R) => r2(R.heldAtM)));
  const meant = ids.flatMap((id) => (['arcade', 'realistic'] as PresetId[]).flatMap((preset) => [-0.7, -1.0].map((lean) => flight({ id, preset, level: 'full', fast: 1.8, lean }))));
  meant.forEach((R) => say('full, open water, a lean of 0.7 or 1.0', R));
  ok(`...a lean of 0.7 or of the whole stick (past ${SKIM_MEANT[1]}) is meant: all three aircraft, both presets, touch at under 0.9 m/s with no damage`, meant.every((R) => R.touched && R.sinkAtTouch < 0.9 && R.damage === 0 && !R.crash && !R.events.includes('mishap')), meant.map((R) => r2(R.sinkAtTouch)));
  const shaky = ids.map((id) => flight({ id, level: 'full', fast: 1.8, lean: -0.2, noise: 0.15 }));
  ok('...a newcomer\'s unsteady slouch (a lean of 0.2 wandering by 0.15) never brings her under 10 m', shaky.every((R) => !R.touched && R.lowest > 10), shaky.map((R) => r2(R.lowest)));
}

// ---- 4. an unsteady lean, a chop, and what she does after the touch
{
  const ids = ['m33', 's6b', 'mc72'];
  const un = ids.flatMap((id) => (['flat', 'chop'] as const).flatMap((sea) => [-0.3, -0.6, -1.0].map((lean) => ({ id, sea, lean, R: flight({ id, fast: 1.8, lean, noise: 0.15, sea }) }))));
  un.forEach(({ id, sea, lean, R }) => say(`${NAMES[id]} unsteady lean ${-lean} on ${sea} water`, R));
  ok('a lean that wanders by 0.15 of the stick (with a little roll), on flat water and on a moving chop of a third of a metre: all eighteen touch, at under a metre a second, pushed under two of her weights, with no damage', un.every(({ R }) => R.touched && R.sinkAtTouch < 1 && R.pushMost < 2 && R.damage === 0 && !R.crash), { sink: `${r2(Math.min(...un.map(({ R }) => R.sinkAtTouch)))} to ${r2(Math.max(...un.map(({ R }) => R.sinkAtTouch)))}`, pushMost: r2(Math.max(...un.map(({ R }) => R.pushMost))) });
  const level = ids.map((id) => flight({ id, fast: 1.8, lean: -0.4, then: 'level' })), back = ids.map((id) => flight({ id, fast: 1.8, lean: -0.4, then: 'back' }));
  level.forEach((R) => say('the lean let go after the touch', R)); back.forEach((R) => say('leaned back after the touch', R));
  ok('the lean let go 0.4 s after the touch: the climb-out takes her off the water again (a metre and a half up within two seconds)', level.every((R) => R.awayS >= 0 && R.awayS < 2 && R.damage === 0), level.map((R) => r2(R.awayS)));
  ok('leaned back after the touch: a metre and a half up within a second and a half', back.every((R) => R.awayS >= 0 && R.awayS < 1.5 && R.damage === 0), back.map((R) => r2(R.awayS)));
  const shut = ids.map((id) => flight({ id, fast: 2.0, lean: -0.4, lever: 0, seconds: 70 }));
  shut.forEach((R) => say('the lever shut at twice the stall, the lean held', R));
  ok('the lever shut at twice the stall and the lean held: she touches still fast and is not wrecked (the M.33 and the S.6B end in 04\'s own alighting)', shut.every((R) => R.touched && !R.crash && !R.events.includes('mishap')), shut.map((R) => ({ sink: r2(R.sinkAtTouch), mode: R.mode, ev: R.events })));
}

// ---- 5. what is not changed: the same answer from assist(), to the bit, with the water open and without
{
  const c0: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0 }, c1: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
  let seed = 12345; const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const same = (level: AssistLevel, pick: () => { y: number; lever: number; fast: number; height: number }): { n: number; differ: number } => {
    let differ = 0; const n = 4000;
    for (let i = 0; i < n; i++) {
      const a = [M33, S6B, MC72][i % 3], A = aero(a), p = pick();
      const s = { mode: 'air', v: p.fast * A.stall, airspeed: p.fast * A.stall, gamma: (rnd() - 0.5) * 0.3, phi: (rnd() - 0.5) * 0.8, power: p.lever, alpha: 0.05, events: [] } as unknown as FlightState;
      const stick = { x: rnd() * 2 - 1, y: p.y, lever: p.lever };
      assist(a, s, stick, p.height, c0, level, 0); assist(a, s, stick, p.height, c1, level, 1);
      if (c0.pitch !== c1.pitch || c0.roll !== c1.roll || c0.yaw !== c1.yaw || c0.throttle !== c1.throttle) differ++;
    }
    return { n, differ };
  };
  // (six metres up and more: under that her bank is kept small over open water, which is checked by itself below)
  const any = (): { lever: number; fast: number; height: number } => ({ lever: rnd(), fast: 1.05 + rnd() * 1.8, height: 6 + rnd() * 54 });
  const noLean = same('standard', () => ({ ...any(), y: -SKIM_LEAN + rnd() * (1 + SKIM_LEAN) }));
  ok(`the standard level with no lean forward (the stick anywhere from ${-SKIM_LEAN} to full back), six metres up and more: open water changes nothing, at any speed or throttle`, noLean.differ === 0, noLean);
  const slow = same('standard', () => ({ ...any(), fast: 1.05 + rnd() * 0.44, y: rnd() * 2 - 1, lever: rnd() * 0.5 }));
  ok('the standard level slow enough to alight (under 1.5 times the stall) with the lever at a half or less: the flare and the alighting are as they were at any lean', slow.differ === 0, slow);
  const fullSmall = same('full', () => ({ ...any(), y: -SKIM_MEANT[0] + rnd() * (1 + SKIM_MEANT[0]) }));
  ok(`the fullest level with a lean of up to ${SKIM_MEANT[0]}: nothing changes (its floor, its climb-out, its glide)`, fullSmall.differ === 0, fullSmall);
  const expert = same('expert', () => ({ ...any(), y: rnd() * 2 - 1 }));
  ok('the expert level has no aid near the water and gets none: nothing changes at any lean', expert.differ === 0 && !AID.expert.alight, expert);
  const meant = same('standard', () => ({ lever: 0.6, fast: 1.8, height: 6 + rnd() * 16, y: -0.3 - rnd() * 0.7 }));
  ok('and where it should change, it does: the standard level too fast to alight with a lean forward, 6 to 22 m up (all but the few where the stick\'s limit hides it)', meant.differ > 0.95 * meant.n, meant);
  // ---- her bank near the water: kept to what leaves her wing and floats dry, over open water only
  {
    const bankAt = (level: AssistLevel, height: number, open: number, a = M33): number => {
      const A = aero(a), st = { mode: 'air', v: 1.9 * A.stall, airspeed: 1.9 * A.stall, gamma: 0, phi: 0, power: 0.6, alpha: 0.05, events: [] } as unknown as FlightState;
      assist(a, st, { x: 1, y: 0, lever: 0.6 }, height, c0, level, open);
      return (Math.abs(c0.roll) * MAX_BANK * 180) / Math.PI;
    };
    const DEGS = 180 / Math.PI;
    ok('a full lean sideways over open water: at the water she is banked 8 degrees and no more (the M.33\'s tip floats are wet at 8.6); 17 at a metre, 35 at three; from six metres up it is the 60 it always was', Math.abs(bankAt('standard', 0, 1) - SKIM_BANK * DEGS) < 0.01 && Math.abs(bankAt('standard', 1, 1) - (SKIM_BANK + SKIM_BANK_PER_M) * DEGS) < 0.01 && Math.abs(bankAt('standard', 3, 1) - 35) < 0.01 && Math.abs(bankAt('standard', 6, 1) - 60) < 0.01, [0, 1, 3, 6, 30].map((h) => r2(bankAt('standard', h, 1))));
    ok('...at the fullest level the same; at the expert level, and wherever the water is not said to be open (04\'s point mass, shallows, a shore), 60 or 72 degrees at any height, as before', Math.abs(bankAt('full', 0, 1) - 8) < 0.01 && Math.abs(bankAt('expert', 0, 1) - 72) < 0.01 && Math.abs(bankAt('standard', 0, 0) - 60) < 0.01 && Math.abs(bankAt('full', 0, 0.4) - 60) < 0.01, { full: r2(bankAt('full', 0, 1)), expert: r2(bankAt('expert', 0, 1)), notOpen: r2(bankAt('standard', 0, 0)) });
    // flown: a full lean sideways held while she skims
    const r = rig('m33', 'arcade'); const f = r.flyer; f.bodyRigid = true; f.cmd.source = 'body'; r.sortie.assist = 'standard'; f.clear = 1;
    airborne(r, { height: 12, fast: 1.8, throttle: 0.6 }); f.cmd.source = 'body';
    let bankWet = 0, wet = 0;
    fly(r, 30, (q) => { q.sortie.pilot.y = -0.5; q.sortie.pilot.x = q.t > 4 ? 1 : 0; q.flyer.cmd.throttle = 0.6; if (f.rigid && f.skim.wet) { wet++; bankWet = Math.max(bankWet, Math.abs(f.air.phi)); } return q.events.includes('mishap'); });
    ok('flown: the M.33 let down onto the water with the lean held FULL to one side as well: she touches, is never banked past 16 degrees with her hull wet (a wing is caught at 35), catches no wing, and takes no damage', wet > 0 && bankWet < 16 / DEGS && !r.events.includes('mishap') && f.skim.crash === '' && f.damage.airframe === 0, { wetSteps: wet, bankWetDeg: r2(bankWet * DEGS), crash: f.skim.crash, events: r.events.filter((e) => e !== 'throttle') });
  }
  // not open water (the flight layer's share under a half: shallows, a shore, something solid ahead): the hold-off
  const shore = [-0.4, -1.0].map((lean) => flight({ id: 'm33', fast: 1.8, lean, open: 0.4 }));
  ok('over water that is not open (a share of 0.4) she is held off as before', shore.every((R) => !R.touched && R.heldAtM > 3.4), shore.map((R) => r2(R.heldAtM)));
  // ---- what she is told and shown while she is low and fast
  {
    const r = rig('m33', 'arcade'); const f = r.flyer;
    f.bodyRigid = true; f.cmd.source = 'body'; r.sortie.assist = 'standard'; f.clear = 1;
    airborne(r, { height: 8, fast: 2, throttle: 0 }); f.cmd.source = 'body';
    let held = '', let2 = '', mark: unknown = 'unset';
    // the lever shut while fast, no lean: she is held off, and told so (as before)
    fly(r, 1.5, (q) => { q.sortie.pilot.y = 0; q.flyer.cmd.throttle = 0; });
    held = r.sortie.hint('body')?.text ?? '';
    // ...then a lean forward: she is being let down, and is no longer told she is held off
    fly(r, 1.0, (q) => { q.sortie.pilot.y = -0.5; q.flyer.cmd.throttle = 0; });
    let2 = r.sortie.hint('body')?.text ?? ''; mark = r.sortie.homeMark();
    ok('the lever shut while too fast, 8 m up: with no lean she is told "Too fast to alight: holding off…" as before; leaning forward over open water she is not (nothing holds her off then)', /holding off/.test(held) && !/holding off/.test(let2) && r.sortie.s.mode === 'air', { held, leaning: let2 });
    ok('under 12 m and too fast to alight no "alight here" mark is offered (its label lay on her wake in the chase view)', mark === null && r.sortie.height < 12);
    const hi = rig('m33', 'arcade'); hi.flyer.bodyRigid = true; hi.flyer.cmd.source = 'body'; airborne(hi, { height: 80, fast: 2, throttle: 0.6 }); hi.flyer.cmd.source = 'body'; hi.sortie.s.x = 900; hi.sortie.s.z = 900;
    fly(hi, 0.5, (q) => { q.sortie.pilot.y = 0; });
    ok('...and at 80 m it is offered as it was', hi.sortie.homeMark() !== null && /alight here/.test(hi.sortie.homeMark()!.label), hi.sortie.homeMark());
  }
  ok('the figures: a sink of 0.4 m/s at the water; a lean of a twentieth asks at the standard level; a third to two thirds at the fullest', SKIM_SINK === 0.4 && SKIM_LEAN === 0.05 && SKIM_MEANT[0] === 0.35 && SKIM_MEANT[1] === 0.65);
}
done();
