// Arcade and Realistic, measured (18 Flight, Phase 2).
//   npx tsx test/arcade/flight/modes.ts
// What a preset does is measured by flying the aircraft, not read off its multipliers: level top
// speed, best climb, a sustained turn, the stall. Two kinds of check:
//   · Realistic is the aircraft as 04's figures make her: the rigid body reaches the same top speed
//     04 fitted to the record, and stalls where 04's wing stalls
//   · Arcade over Realistic falls inside the only numbers the research found for War Thunder's own
//     two modes, the game's stat cards for six aircraft (digest A, DR-WT-01 and the follow-up):
//     top speed 1.066 to 1.202, rate of climb 1.315 to 3.308, time round a turn 1.065 to 1.184
//     quicker. Those are ranges across aircraft, not a figure for any of these three; being inside
//     them is the most that can honestly be claimed.
import { ok, done } from '../_t';
import { rig, aim, fly, airborne, DEG, type Rig } from './_fly';
import { aero, performance } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { PRESETS, type PresetId } from '../../../src/arcade/flight/modes';

const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;

/** hold a height with the aim's elevation (what a player does with the ring) */
const holdHeight = (r: Rig, h0: number): void => { const a = r.flyer.air; aim(r, r.aimPsi, Math.max(-0.25, Math.min(0.25, (h0 - a.p.y) * 0.004 - a.v.y * 0.012))); };

function topSpeed(id: string, preset: PresetId): number {
  const r = rig(id, preset); airborne(r, { height: 500, fast: 3, throttle: 1 });
  fly(r, 150, (q) => { holdHeight(q, 500); });
  let v = 0, n = 0;
  fly(r, 10, (q) => { holdHeight(q, 500); v += q.flyer.air.V; n++; });
  return (v / n) * 3.6;
}

/** best steady climb: the aim's elevation trimmed to hold a speed, over a sweep of speeds */
function bestClimb(id: string, preset: PresetId): { ms: number; atKmh: number } {
  const A = aero(rig(id).sortie.a);
  let best = { ms: 0, atKmh: 0 };
  for (const k of [1.5, 1.8, 2.1, 2.5, 3]) {
    const r = rig(id, preset); airborne(r, { height: 300, fast: k, throttle: 1 });
    let elev = 0.1;
    const hold = (q: Rig, dt: number): void => { elev = Math.max(-0.1, Math.min(1.2, elev + (q.flyer.air.V - k * A.stall) * 0.004 * dt + 0)); aim(q, q.aimPsi, elev + (q.flyer.air.V - k * A.stall) * 0.01); };
    fly(r, 40, hold);
    let vs = 0, n = 0;
    fly(r, 10, (q, dt) => { hold(q, dt); vs += q.flyer.air.v.y; n++; });
    if (vs / n > best.ms) best = { ms: vs / n, atKmh: k * A.stall * 3.6 };
  }
  return best;
}

/** a sustained level turn at full power: the aim kept well ahead of the nose until the speed settles; seconds for 360 degrees */
function turnTime(id: string, preset: PresetId): { s: number; kmh: number; g: number } {
  const r = rig(id, preset); airborne(r, { height: 800, fast: 2.4, throttle: 1 });
  const lead = (q: Rig): void => { const a = q.flyer.air; aim(q, a.psi - 75 * DEG, Math.max(-0.3, Math.min(0.3, (800 - a.p.y) * 0.004 - a.v.y * 0.012))); };
  fly(r, 45, lead);
  let turned = 0, last = r.flyer.air.psi, t = 0, g = 0, v = 0, n = 0;
  fly(r, 20, (q, dt) => { lead(q); const p = q.flyer.air.psi; let d = last - p; d = Math.atan2(Math.sin(d), Math.cos(d)); turned += d; last = p; t += dt; g += q.flyer.air.n; v += q.flyer.air.V; n++; });
  return { s: (2 * Math.PI) / (turned / t), kmh: (v / n) * 3.6, g: g / n };
}

/** A stall as a pilot feels for one: throttle closed, the height held with the stick as she slows (one g), the
 *  Instructor off (direct, unguarded). The speed at which the wing passes its stalling angle; then the stick is held
 *  right back for eight seconds to see whether a wing drops. */
function stallSpeed(id: string, preset: PresetId): { kmh: number; dropped: boolean; sank: number } {
  const r = rig(id, preset, { source: 'direct' }); airborne(r, { height: 1500, fast: 1.5, throttle: 0 });
  r.flyer.cmd.guard = false; r.flyer.spinGuard = false;
  let at = 0, dropped = false, integ = 0, h1 = 0;
  fly(r, 60, (q, dt) => {
    const a = q.flyer.air;
    if (!q.flyer.rigid || a.t < 0.5) return;
    integ = Math.max(-0.3, Math.min(1, integ + (1500 - a.p.y) * 0.02 * dt));
    q.flyer.cmd.stick.pitch = Math.max(-0.3, Math.min(1, integ + (1500 - a.p.y) * 0.03 - a.v.y * 0.06));
    q.flyer.cmd.stick.roll = 0; q.flyer.cmd.stick.yaw = 0;
    if (a.stalled) { at = a.V; h1 = a.p.y; return true; }
  });
  fly(r, 8, (q) => { q.flyer.cmd.stick.pitch = 1; if (Math.abs(q.flyer.air.phi) > 45 * DEG) dropped = true; });
  return { kmh: at * 3.6, dropped, sank: h1 - r.flyer.air.p.y };
}

const table: Record<string, Record<string, unknown>> = {};
const RANGE = { speed: [1.066, 1.202], climb: [1.315, 3.308], turn: [1.065, 1.184] };
const inside = (x: number, [lo, hi]: number[]): boolean => x >= lo && x <= hi;

for (const id of ['m33', 's6b', 'mc72']) {
  const a = rig(id).sortie.a, A = aero(a), P = performance(a);
  const R = { top: topSpeed(id, 'realistic'), climb: bestClimb(id, 'realistic'), turn: turnTime(id, 'realistic'), stall: stallSpeed(id, 'realistic') };
  const C = { top: topSpeed(id, 'arcade'), climb: bestClimb(id, 'arcade'), turn: turnTime(id, 'arcade'), stall: stallSpeed(id, 'arcade') };
  table[id] = { realistic: { topKmh: Math.round(R.top), climbMs: r1(R.climb.ms), turnS: r1(R.turn.s), turnKmh: Math.round(R.turn.kmh), turnG: r1(R.turn.g), stallKmh: Math.round(R.stall.kmh) }, arcade: { topKmh: Math.round(C.top), climbMs: r1(C.climb.ms), turnS: r1(C.turn.s), turnKmh: Math.round(C.turn.kmh), turnG: r1(C.turn.g), stallKmh: Math.round(C.stall.kmh) } };
  const name = a.name;

  ok(`${name}, Realistic: the rigid body reaches the top speed 04 fitted to the record (${a.record.topKmh} km/h, within 3 %)`, Math.abs(R.top / a.record.topKmh - 1) < 0.03, { rigidKmh: Math.round(R.top), pointMassKmh: Math.round(P.topKmh), record: a.record.topKmh });
  ok(`${name}, Realistic: she stalls where 04's wing stalls (${Math.round(A.stall * 3.6)} km/h, within 6 %), and left to it a wing drops`, Math.abs(R.stall.kmh / (A.stall * 3.6) - 1) < 0.06 && R.stall.dropped, { slowestKmh: Math.round(R.stall.kmh), stallKmh: Math.round(A.stall * 3.6), wingDropped: R.stall.dropped });
  ok(`${name}, Arcade: the wing saturates at the same speed (her lift is not infinite) but held there she does not drop a wing, and sinks`, !C.stall.dropped && Math.abs(C.stall.kmh / R.stall.kmh - 1) < 0.04 && C.stall.sank > 20, { slowestKmh: Math.round(C.stall.kmh), wingDropped: C.stall.dropped, sankM: Math.round(C.stall.sank) });
  const speed = C.top / R.top, climb = C.climb.ms / R.climb.ms, turn = R.turn.s / C.turn.s;
  ok(`${name}: Arcade over Realistic in top speed is inside War Thunder's own range (${RANGE.speed.join(' to ')})`, inside(speed, RANGE.speed), { ratio: r2(speed), arcadeKmh: Math.round(C.top), realisticKmh: Math.round(R.top) });
  ok(`${name}: in rate of climb (${RANGE.climb.join(' to ')})`, inside(climb, RANGE.climb), { ratio: r2(climb), arcadeMs: r1(C.climb.ms), realisticMs: r1(R.climb.ms) });
  ok(`${name}: round a sustained turn (${RANGE.turn.join(' to ')} quicker)`, inside(turn, RANGE.turn), { ratio: r2(turn), arcadeS: r1(C.turn.s), realisticS: r1(R.turn.s), arcadeG: r1(C.turn.g), realisticG: r1(R.turn.g) });
}

// ---- the three stay themselves in both presets: the same order of speed, of climb and of turning
{
  const order = (preset: string, key: string): string => Object.keys(table).sort((x, y) => (table[x][preset] as Record<string, number>)[key] - (table[y][preset] as Record<string, number>)[key]).join(' < ');
  ok('the three aircraft rank the same way in Arcade as in Realistic (top speed, climb, time round a turn)', ['topKmh', 'climbMs', 'turnS'].every((k) => order('arcade', k) === order('realistic', k)), { topKmh: order('realistic', 'topKmh'), climbMs: order('realistic', 'climbMs'), turnS: order('realistic', 'turnS') });
  ok('a preset is not a control method: every preset can be flown by Mouse Aim, by direct controls and by a body', Object.values(PRESETS).every((p) => typeof p.tune.thrust === 'number' && !('profile' in p)), Object.keys(PRESETS));
}
console.log('\nmeasured:\n' + Object.entries(table).map(([id, t]) => `  ${id}  realistic ${JSON.stringify(t.realistic)}\n       arcade    ${JSON.stringify(t.arcade)}`).join('\n'));

done();
