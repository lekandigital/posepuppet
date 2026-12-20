// Mouse Aim for the flying animals (src/arcade/craft/bird/core/aim.ts) on the real flight core,
// without a page: the aim moves with the hand; each animal brings its own path to it as fast as its
// kind can and no faster; the core still decides speed, lift and the stall.
//   npx tsx test/arcade/bird/aim.ts
import { ok, done } from '../_t';
import { AIM_PITCH_MAX, AIM_RAD_PER_COUNT, aimLaw, moveAim, newAim, seedAim, steerToAim, type Aim } from '../../../src/arcade/craft/bird/core/aim';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Flight, type Intent, type Species } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { PTERANODON } from '../../../src/arcade/craft/bird/pteranodon/species';
import { r2, r3 } from './_fly';

const DEG = Math.PI / 180;
function aloft(sp: Species, y = 200): Flight { const t = trimOf(sp, wingOf(sp, 1, 0)), s = newFlight(0, y, 0, 0); s.vz = t.v * Math.cos(t.gamma); s.vy = t.v * Math.sin(t.gamma); s.theta = t.theta; return s; }
interface Row { t: number; psi: number; bank: number; v: number; gamma: number; y: number; x: number; z: number; stalled: boolean; turn: number; pitch: number }
/** fly with the aim steering; `hand(t, aim)` moves the aim; `more` is what else the player holds (beats) */
function flown(sp: Species, seconds: number, hand: (t: number, a: Aim, s: Flight) => void, more: Partial<Intent> = {}, hz = 60, start?: (s: Flight) => void): { rows: Row[]; s: Flight; a: Aim } {
  const s = aloft(sp); if (start) start(s);
  const a = newAim(); seedAim(a, s, true); a.on = true;
  const rand = seeded(7), air = stillAir(), rows: Row[] = [];
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    const t = i / hz; hand(t, a, s);
    const st = steerToAim(sp, s, a, 1 / hz);
    flightStep(sp, s, { ...noIntent(), ...more, turn: st.turn, pitch: st.pitch }, air, 1 / hz, rand);
    const vh = Math.hypot(s.vx, s.vz);
    rows.push({ t, psi: s.psi, bank: s.bank, v: s.airspeed, gamma: Math.atan2(s.vy, vh), y: s.y, x: s.x, z: s.z, stalled: s.stalled, turn: st.turn, pitch: st.pitch });
  }
  return { rows, s, a };
}
const mean = (v: number[]): number => v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
const off = (r: Row, yaw: number): number => Math.abs(wrapPi(yaw - r.psi)) / DEG;

// ---- the hand moves the aim
{
  const a = newAim();
  moveAim(a, 1000, 0, 1, false);
  ok('a thousand counts to the right turn the aim 126° to the right (the aircraft\'s figure); the heading falls', Math.abs(a.yaw + 1000 * AIM_RAD_PER_COUNT) < 1e-9 && Math.abs(1000 * AIM_RAD_PER_COUNT / DEG - 126) < 0.2, r2(a.yaw / DEG));
  const b = newAim(); moveAim(b, 0, -200, 1, false); const c = newAim(); moveAim(c, 0, -200, 1, true);
  ok('the mouse pushed away raises the aim; inverted, it lowers it', b.pitch > 0.4 && Math.abs(c.pitch + b.pitch) < 1e-9);
  const d = newAim(); moveAim(d, 0, -5000, 1, false); const e = newAim(); moveAim(e, 100, 100, 2, false); const f = newAim(); moveAim(f, 100, 100, 1, false);
  ok('the aim never points more steeply than 66°, and sensitivity scales the hand', d.pitch === AIM_PITCH_MAX && Math.abs(e.yaw - 2 * f.yaw) < 1e-9 && Math.abs(e.pitch - 2 * f.pitch) < 1e-9);
  const g = newAim(); g.idle = 5; moveAim(g, 0, 0, 1, false);
  ok('a still hand moves nothing', g.yaw === 0 && g.pitch === 0 && g.idle === 5);
}
// ---- what is asked of the wings is never more than a key or a lean can ask
{
  let worst = 0;
  for (const sp of [MONARCH, PTERANODON]) for (const yaw of [-3, -1, -0.2, 0, 0.2, 1, 3]) for (const pitch of [-1.1, -0.3, 0, 0.3, 1.1]) {
    const s = aloft(sp), a = newAim(); seedAim(a, s, true); a.yaw = yaw; a.pitch = pitch;
    const st = steerToAim(sp, s, a, 1 / 60); worst = Math.max(worst, Math.abs(st.turn), Math.abs(st.pitch));
  }
  ok('turn and pitch asked for are each within −1..1 wherever the aim points', worst <= 1, worst);
  const s = aloft(MONARCH), a = newAim(); seedAim(a, s, true); a.yaw = 0.5;
  ok('an aim to the left asks for a left turn (the heading must rise to it)', steerToAim(MONARCH, s, a, 1 / 60).turn < 0);
}
// ---- the butterfly: a new heading at once, and no hunting
{
  const { rows } = flown(MONARCH, 6, (t, a) => { if (t >= 1 && t < 1.02) a.yaw = 90 * DEG; }, { hold: 1 });
  const at = (t: number) => rows[Math.round(t * 60)];
  ok('the monarch, wings beating: the aim put 90° to the left, its heading is within 10° of it a second later', off(at(2), 90 * DEG) < 10, r2(off(at(2), 90 * DEG)));
  const past = Math.max(...rows.filter((r) => r.t > 1).map((r) => wrapPi(r.psi - 90 * DEG) / DEG));
  ok('  it does not swing past the aim by more than 6°, and holds it within 4° afterwards (it wanders: every beat throws it a little)', past < 6 && rows.filter((r) => r.t > 3).every((r) => off(r, 90 * DEG) < 4), { past: r2(past) });
  const g = flown(MONARCH, 6, (t, a) => { if (t >= 1 && t < 1.02) a.yaw = 90 * DEG; });
  ok('  gliding it turns a third as fast, as it does by keys: still more than 30° off a second later', off(g.rows[120], 90 * DEG) > 30, r2(off(g.rows[120], 90 * DEG)));
  const law = aimLaw(MONARCH);
  ok('  it turns as hard as it can only when the aim is more than a third of a second of turning away', Math.abs(law.fullTurn - MONARCH.control.yawRate * 0.35) < 1e-9);
}
// ---- the butterfly flies the slope the aim has, where its wings can
for (const [deg, tol] of [[-20, 4], [-10, 3], [0, 3], [12, 4]] as const) {
  const { rows } = flown(MONARCH, 8, (_t, a) => { a.pitch = deg * DEG; }, { hold: 1 });
  const g = mean(rows.filter((r) => r.t > 4).map((r) => r.gamma)) / DEG;
  ok(`the monarch, wings beating, the aim at ${deg}°: its path is within ${tol}° of the aim`, Math.abs(g - deg) < tol, r2(g));
}
{
  const { rows } = flown(MONARCH, 10, (_t, a) => { a.pitch = 0; }, { hold: 1 });
  const y = rows.filter((r) => r.t > 3).map((r) => r.y), v = rows.filter((r) => r.t > 3).map((r) => r.v);
  ok('the aim level: it holds its height (within 0.15 m/s of level) at its cruising speed, 3.5 to 5 m/s', Math.abs((y.at(-1)! - y[0]) / 7) < 0.15 && mean(v) > 3.5 && mean(v) < 5, { climb: r3((y.at(-1)! - y[0]) / 7), v: r2(mean(v)) });
  const up = flown(MONARCH, 8, (_t, a) => { a.pitch = 1.1; }), top = Math.max(...up.rows.map((r) => r.v));
  ok('the aim straight up with the wings still: it cannot climb, and it does not fly faster for it (the core decides)', up.s.y < 200 && top < 3.4, { y: r2(up.s.y), top: r2(top) });
  const dn = flown(MONARCH, 6, (_t, a) => { a.pitch = -1.1; }, { hold: 1 });
  ok('the aim straight down, wings beating: no faster than the nose key held down gives (under 6 m/s)', Math.max(...dn.rows.map((r) => r.v)) < 6, r2(Math.max(...dn.rows.map((r) => r.v))));
}
// ---- the Pteranodon: an aim lowered after a glide at the horizon is followed (the nose it had learned is given up)
{
  const { rows } = flown(PTERANODON, 32, (t, a) => { a.pitch = (t < 20 ? 1.6 : -9.9) * DEG; });
  const before = rows.find((r) => r.t >= 19.9)!, on7 = rows.find((r) => r.t >= 27)!, first = rows.find((r) => r.t >= 20 && Math.abs(r.gamma / DEG + 9.9) < 2);
  ok('the Pteranodon aimed at the horizon for twenty seconds flies as slowly as it cleanly can, its nose as high as it goes, and is not stalled', before.v < 10.4 && before.v > 9.6 && before.pitch > 0.95 && !rows.some((r) => r.stalled), { speed: r2(before.v), nose: r2(before.pitch) });
  ok('  the aim then lowered 11.5°: seven seconds on its path is at least 2° steeper and it is 2 m/s faster, its nose below the middle (it was a third up and 0.5 m/s faster, in a page)', on7.gamma / DEG < before.gamma / DEG - 2 && on7.v > before.v + 2 && on7.pitch < 0, { pathBefore: r2(before.gamma / DEG), path: r2(on7.gamma / DEG), speed: r2(on7.v), nose: r2(on7.pitch) });
  ok('  and its path first lies within 2° of the lowered aim inside five seconds', !!first && first.t - 20 < 5, first && r2(first.t - 20));
}
// ---- the Pteranodon: it banks round, wide and slow, inside its own limits
{
  const { rows } = flown(PTERANODON, 40, (t, a) => { if (t >= 2 && t < 2.02) a.yaw = 90 * DEG; a.pitch = -5 * DEG; });
  const bankMax = Math.max(...rows.map((r) => Math.abs(r.bank)));
  ok('the Pteranodon, the aim put 90° to the left: it never banks past its 35°', bankMax <= PTERANODON.control.bankMaxRad + 1e-6, r2(bankMax / DEG));
  const arrive = rows.find((r) => r.t > 2 && off(r, 90 * DEG) < 5);
  ok('  it comes round in 3 to 9 seconds (a key held hard over takes as long: it answers late and turns wide)', !!arrive && arrive.t - 2 > 3 && arrive.t - 2 < 9, arrive && r2(arrive.t - 2));
  const past = Math.max(...rows.filter((r) => r.t > 2).map((r) => wrapPi(r.psi - 90 * DEG) / DEG));
  const settled = rows.filter((r) => r.t > 25);
  ok('  it swings past by under 12° and then lies on the aim, wings level (no hunting): within 2° and 3° of bank', past < 12 && settled.every((r) => off(r, 90 * DEG) < 2 && Math.abs(r.bank) < 3 * DEG), { past: r2(past), endBank: r2(Math.abs(settled.at(-1)!.bank) / DEG) });
  ok('  and it is never stalled on the way', rows.every((r) => !r.stalled));
}
{
  const tr = trimOf(PTERANODON, wingOf(PTERANODON, 1, 0));
  const along = flown(PTERANODON, 30, (_t, a) => { a.pitch = tr.gamma; });
  const v = mean(along.rows.filter((r) => r.t > 10).map((r) => r.v)), pitch = mean(along.rows.filter((r) => r.t > 10).map((r) => r.pitch));
  ok('the aim laid along its own glide path: next to nothing is asked of the nose, and it glides as it glides hands off', Math.abs(pitch) < 0.08 && Math.abs(v - tr.v) < 0.6, { pitch: r3(pitch), v: r2(v), trim: r2(tr.v) });
  const level = flown(PTERANODON, 40, (_t, a) => { a.pitch = 0; });
  const sink = -(level.rows.at(-1)!.y - level.rows[600].y) / 30, vl = mean(level.rows.filter((r) => r.t > 10).map((r) => r.v));
  ok('the aim on the horizon, wings still: it cannot hold level (it has no power for it); it slows toward its least sink and is not stalled', sink > 0.6 && sink < 1.3 && vl > 9.6 && vl < tr.v + 0.2 && level.rows.every((r) => !r.stalled), { sink: r2(sink), v: r2(vl) });
  const up = flown(PTERANODON, 30, (_t, a) => { a.pitch = 1.1; });
  ok('the aim straight up, wings still: its nose is as high as a full pull on the key holds it and no higher; never stalled, never under its slowest clean flight', up.rows.filter((r) => r.t > 8).every((r) => !r.stalled && r.v > 9.5) && up.rows.at(-1)!.pitch === 1, r2(mean(up.rows.filter((r) => r.t > 8).map((r) => r.v))));
}
{
  // a dive, then the aim brought back up to a shallow glide: does its long rise and fall get pumped by the aim?
  const { rows } = flown(PTERANODON, 60, (t, a) => { a.pitch = (t < 10 ? -14 : -6) * DEG; });
  const late = rows.filter((r) => r.t > 35), vs = late.map((r) => r.v), gs = late.map((r) => r.gamma / DEG);
  ok('the Pteranodon aimed 14° down for ten seconds, then 6° down: it settles (speed steady to 0.8 m/s, path within 1.5° of the aim), no pumping', Math.max(...vs) - Math.min(...vs) < 0.8 && Math.abs(mean(gs) + 6) < 1.5, { speedRange: r2(Math.max(...vs) - Math.min(...vs)), path: r2(mean(gs)) });
  const dive = rows.filter((r) => r.t > 6 && r.t < 10);
  ok('  in the dive it flew steeper than it glides (over 8° down, on its way to the aim: it answers slowly) and faster (over 14 m/s), as a nose held down by a key does', mean(dive.map((r) => r.gamma / DEG)) < -8 && mean(dive.map((r) => r.v)) > 14, { path: r2(mean(dive.map((r) => r.gamma / DEG))), v: r2(mean(dive.map((r) => r.v))) });
}
// ---- the same flight at any frame rate
{
  const fly = (sp: Species, hz: number, more: Partial<Intent>) => flown(sp, 8, (t, a) => { if (t >= 1 && t < 1 + 1.5 / hz) a.yaw = 70 * DEG; a.pitch = -8 * DEG; }, more, hz).s;
  const m = [30, 60, 120, 144].map((hz) => fly(MONARCH, hz, { hold: 1 })), p = [30, 60, 120, 144].map((hz) => fly(PTERANODON, hz, {}));
  const spread = (a: Flight[], f: (s: Flight) => number) => Math.max(...a.map(f)) - Math.min(...a.map(f));
  ok('at 30, 60, 120 and 144 frames a second the Pteranodon ends on the same heading (within 1°) and height (within 0.3 m)', spread(p, (s) => s.psi) < 1 * DEG && spread(p, (s) => s.y) < 0.3, { psi: r3(spread(p, (s) => s.psi) / DEG), y: r3(spread(p, (s) => s.y)) });
  ok('  and the monarch on the same heading within 4° (its wander is drawn by the beat, so it differs a little)', spread(m, (s) => s.psi) < 4 * DEG, r3(spread(m, (s) => s.psi) / DEG));
}

done();
