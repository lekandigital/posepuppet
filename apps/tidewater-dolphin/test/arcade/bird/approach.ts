// "It lands on what it aims at": the butterfly flown to a flower by the keys a player has, in the
// wind the bay has, without a page. The flying is the shared core's; the air is the shared air with
// the game's default breeze (7 m/s at ten metres), its lumps, and a garden's canopy keeping some of
// it off. The player here is a simple one: steer at the flower, hurry when far, lean back on the
// wingbeats to slow when near, draw the wings in when within reach.
//   npx tsx test/arcade/bird/approach.ts
import { ok, done } from '../_t';
import { Air } from '../../../src/arcade/craft/bird/core/air';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { r2 } from './_fly';

const REACH = 1.1; // butterfly/Butterfly.ts
const sp = MONARCH;

/** what a player with keys does to reach a point (the same rule tools/playtest/policies/bird-keys.mjs flies by).
 *  `vx`, `vz`: its speed over the ground, which is what a player sees */
export function keysToward(b: { x: number; y: number; z: number; psi: number; vx: number; vz: number; agl: number }, P: { x: number; y: number; z: number }): Partial<Intent> & { settle: boolean } {
  const d = Math.hypot(P.x - b.x, P.z - b.z), dy = b.y - P.y;
  const e = wrapPi(Math.atan2(P.x - b.x, P.z - b.z) - b.psi);
  const turn = e < -0.15 ? 1 : e > 0.15 ? -1 : 0; // a right turn lowers the heading
  const settle = Math.hypot(d, dy) < 0.85 * REACH;
  if (settle) return { turn, fold: true, spread: 0, settle };
  if (b.agl < 0.12) return { turn, pitch: 1, hold: 1, settle };                         // never into the ground
  // how fast it is closing on the flower over the ground (the wind is in this: it is what the eye sees)
  const closing = d > 1e-3 ? (b.vx * (P.x - b.x) + b.vz * (P.z - b.z)) / d : 0;
  if (d > 2.5) {
    // far: hurry, a little above it
    const want = P.y + 0.4;
    return { turn, pitch: b.y < want ? (closing < 1 ? 0 : 1) : b.y > want + 0.9 ? -1 : 0, hold: b.y > want + 0.9 && closing > 1 ? 0 : 1, settle };
  }
  // near: come on at a walking pace. Closing too fast: lean back on the wingbeats. Being carried off: level, and beat on
  const want = P.y + 0.15, high = b.y > want + 0.35;
  const pitch = closing > 1.4 ? 1 : closing < 0.5 ? (b.y < want ? 0 : -0.5) : b.y < want ? 1 : 0;
  return { turn, pitch, hold: high && closing > 0.5 ? 0 : 1, settle };
}

function trial(seed: number, P: { x: number; y: number; z: number }, wind: { x: number; z: number }, shelter: number, start = { x: 0, y: 2.0, z: 0, psi: 0 }) {
  const air = new Air({
    ground: () => 0.5, wind: () => wind, sun: () => 0.8, thermals: [],
    // a garden: the canopy keeps `shelter` of the wind off below four metres, less the higher it is
    shelter: (_x, y) => (y - 0.5 < 4 ? shelter * (1 - Math.exp(2.5 * ((y - 0.5) / 4 - 1))) : 0),
  }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed });
  const s = newFlight(start.x, start.y + 0.5, start.z, start.psi), tr = trimOf(sp, wingOf(sp, 1, 0));
  s.vz = tr.v * Math.cos(start.psi); s.vx = tr.v * Math.sin(start.psi); s.theta = tr.theta;
  const rand = seeded(seed), a = stillAir();
  let it: Partial<Intent> & { settle?: boolean } = {}, far = 0;
  for (let i = 0; i < 60 * 45; i++) {
    const t = i / 60;
    air.sample(s.x, s.y, s.z, t, a);
    // the player looks ten times a second, and acts on what they saw a fifth of a second ago (their reaction)
    if (i % 6 === 0) it = keysToward({ x: s.x, y: s.y, z: s.z, psi: s.psi, vx: s.vx, vz: s.vz, agl: s.y - 0.5 }, P);
    if (it.settle) return { ok: true, t, far, v: Math.hypot(s.vx, s.vy, s.vz) };
    flightStep(sp, s, { ...noIntent(), ...it }, a, 1 / 60, rand);
    if (s.y < 0.5 + 0.02) { s.y = 0.52; s.vy = Math.max(s.vy, 0.35); } // a touch of the ground with the wings working
    far = Math.max(far, Math.hypot(P.x - s.x, P.z - s.z));
  }
  return { ok: false, t: 45, far, v: 0 };
}

const WIND = { x: 2.44, z: 6.56 }; // the game's default: 7 m/s at ten metres
const targets: { x: number; y: number; z: number }[] = [];
for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, d = 3 + (k % 4) * 3; targets.push({ x: Math.sin(a) * d, y: 0.5 + 1.2 + (k % 3) * 0.5, z: Math.cos(a) * d }); }

// ---- among plants and houses, where it lives (the canopy keeps eight tenths of the wind off near the ground)
{
  const runs = targets.flatMap((P, i) => [1, 2].map((s) => trial(100 + i * 7 + s, P, WIND, 0.8)));
  const got = runs.filter((r) => r.ok), times = got.map((r) => r.t).sort((a, b) => a - b);
  ok(`in a garden, in the game's default breeze: it reaches the flower it aims at (${got.length} of ${runs.length} flights; needs 22)`, got.length >= 22, { median: r2(times[Math.floor(times.length / 2)] ?? 0), slowest: r2(times.at(-1) ?? 0) });
  ok('  usually within fifteen seconds', (times[Math.floor(times.length / 2)] ?? 99) < 15);
  ok('  and it arrives slowly: under 3.5 m/s when the wings are drawn in', got.every((r) => r.v < 3.5), r2(Math.max(...got.map((r) => r.v))));
}
// ---- where the plants are thinner (six tenths kept off) it is harder: most flights, not all
{
  const runs = targets.flatMap((P, i) => [1, 2].map((s) => trial(100 + i * 7 + s, P, WIND, 0.6)));
  const n = runs.filter((r) => r.ok).length;
  ok(`among thinner plants more than half still arrive, and fewer than in the garden (${n} of ${runs.length})`, n >= 13 && n <= 23, n);
}
// ---- in a calm
{
  const runs = targets.map((P, i) => trial(300 + i, P, { x: 0, z: 0 }, 0));
  ok(`in a calm: every flight reaches its flower (${runs.filter((r) => r.ok).length} of ${runs.length})`, runs.every((r) => r.ok), r2(Math.max(...runs.map((r) => r.t))));
}
// ---- in the open, in the same breeze: a breeze is a force to be reckoned with
{
  const up = { x: -WIND.x / 7 * 8, y: 2, z: -WIND.z / 7 * 8 };
  const calm = [1, 2, 3, 4].map((s) => trial(500 + s, up, { x: 0, z: 0 }, 0)), open = [1, 2, 3, 4].map((s) => trial(500 + s, up, WIND, 0)), low = [1, 2, 3, 4].map((s) => trial(500 + s, { ...up, y: 0.5 + 0.2 }, WIND, 0, { x: 0, y: 0.3, z: 0, psi: Math.atan2(up.x, up.z) }));
  const tc = calm.filter((r) => r.ok).map((r) => r.t), tu = open.filter((r) => r.ok).map((r) => r.t);
  ok('in the open at two metres, eight metres upwind in that breeze: carried, or far slower than in a calm', tu.length < 4 || Math.min(...tu) > 2.5 * Math.max(...tc), { calm: tc.map(r2), breeze: tu.map(r2), reached: tu.length });
  ok('keeping within a hand of the ground, where the wind is slack, it gets there', low.filter((r) => r.ok).length >= 3, low.filter((r) => r.ok).map((r) => r2(r.t)));
}

done();
