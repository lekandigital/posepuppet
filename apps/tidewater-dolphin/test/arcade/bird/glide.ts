// "Keep the Pteranodon's glide intact" (Lekan, 2026-12-20): its unpowered flight as it was at the
// checkpoint of 2026-12-09 (commit 7de5276), held as traces. The same initial conditions, the same
// wind and the same hand on it are flown again and compared number for number: sink rate, distance
// covered, how it answers a bank, and what rising air gives it. Any change to its definition, to the
// shared core or to the air that alters its glide by more than rounding fails here.
//   npx tsx test/arcade/bird/glide.ts            compare with the baseline
//   npx tsx test/arcade/bird/glide.ts --write    write a new baseline (only when a change to its glide is MEANT)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ok, done } from '../_t';
import { Air, type Thermal } from '../../../src/arcade/craft/bird/core/air';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { noIntent, seeded, stillAir, type Flight, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { PTERANODON as sp } from '../../../src/arcade/craft/bird/pteranodon/species';
import { aloft } from './_fly';

const FILE = new URL('./data/pteranodon-glide-baseline.json', import.meta.url);
const WIND = { x: 2.44, z: 6.56 }; // the game's default: 7 m/s at ten metres
const q = (v: number): number => Math.round(v * 1e6) / 1e6;

type Row = number[]; // t, x, y, z, speed over the ground, vy, airspeed, psi, bank, theta
interface Case { name: string; what: string; rows: Row[] }

/** fly `seconds` at 60 steps a second; a row every half second */
function flown(name: string, what: string, seconds: number, air: Air | null, ask: (t: number, s: Flight) => Partial<Intent>, start: (s: Flight) => void = () => {}): Case {
  const s = aloft(sp, 200); start(s);
  const rand = seeded(7), a = stillAir(), rows: Row[] = [];
  for (let i = 0; i <= seconds * 60; i++) {
    const t = i / 60;
    if (i % 30 === 0) rows.push([t, s.x, s.y, s.z, Math.hypot(s.vx, s.vz), s.vy, s.airspeed, s.psi, s.bank, s.theta].map(q));
    Object.assign(a, stillAir());
    if (air) air.sample(s.x, s.y, s.z, t, a);
    flightStep(sp, s, { ...noIntent(), ...ask(t, s) }, a, 1 / 60, rand);
  }
  return { name, what, rows };
}

const sea = (thermals: Thermal[] = [], wind = WIND): Air => new Air({ ground: () => -30, wind: () => wind, sun: () => 0.8, thermals }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed: 11 });
// (warm ground under the plume: an island of flat land, so the thermal has ground to stand on)
const land = (thermals: Thermal[]): Air => new Air({ ground: () => 2, wind: () => ({ x: 0, z: 0 }), sun: () => 0.8, thermals }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed: 11 });
const PLUME: Thermal = { id: 1, x: 0, z: 0, radius: 130, strength: 4.6, top: 600 };

const cases: Case[] = [
  flown('still-air glide', 'wings held, nothing asked, no wind: 90 s from 200 m', 90, null, () => ({})),
  flown('glide in the bay\'s wind', 'the same, in 7 m/s with its gusts, over open sea, heading across it', 90, sea(), () => ({}), (s) => { s.psi = Math.PI / 2; const v = Math.hypot(s.vx, s.vz); s.vx = v; s.vz = 0; }),
  flown('bank and release', 'a full turn asked for 8 s, then let go, then the other way for 5 s', 30, null, (t) => ({ turn: t >= 4 && t < 12 ? 1 : t >= 18 && t < 23 ? -1 : 0 })),
  flown('nose up, nose down', 'full nose up for 6 s, let go, full nose down for 4 s', 24, null, (t) => ({ pitch: t >= 3 && t < 9 ? 1 : t >= 14 && t < 18 ? -1 : 0 })),
  flown('swept and flared', 'wings swept back for 4 s, then the flare held for 6 s', 20, null, (t) => (t >= 3 && t < 7 ? { fold: true, spread: 0 } : t >= 10 && t < 16 ? { flare: 1 } : {})),
  flown('circling in rising air', 'a steady circle at 0.6 of full bank in a plume of 4.6 m/s, wings still: 120 s', 120, land([PLUME]), () => ({ turn: 0.6 }), (s) => { s.x = 40; s.z = 0; }),
];

if (process.argv.includes('--write')) {
  writeFileSync(FILE, JSON.stringify({ madeFrom: 'the flight core, the air and pteranodon/species.ts as they stood at commit 7de5276 (2026-12-09)', columns: ['t', 'x', 'y', 'z', 'groundSpeed', 'vy', 'airspeed', 'psi', 'bank', 'theta'], cases }) + '\n');
  console.log(`wrote ${cases.length} traces (${cases.reduce((n, c) => n + c.rows.length, 0)} rows)`);
  process.exit(0);
}

ok('the baseline of its glide is in the tree', existsSync(FILE));
const base = JSON.parse(readFileSync(FILE, 'utf8')) as { cases: Case[] };
for (const c of cases) {
  const b = base.cases.find((x) => x.name === c.name);
  if (!b) { ok(`${c.name}: in the baseline`, false); continue; }
  let worst = 0, at = '';
  const n = Math.min(b.rows.length, c.rows.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < c.rows[i].length; k++) { const d = Math.abs(c.rows[i][k] - b.rows[i][k]); if (d > worst) { worst = d; at = `t ${c.rows[i][0]} s, ${['t', 'x', 'y', 'z', 'groundSpeed', 'vy', 'airspeed', 'psi', 'bank', 'theta'][k]}`; } }
  ok(`${c.name} (${c.what}): as it was, number for number`, b.rows.length === c.rows.length && worst <= 2e-6, worst > 2e-6 ? { worst, at } : null);
}
// ---- what those traces say, in the words of the request (read off the baseline itself, so the figures stay honest)
{
  const still = base.cases.find((c) => c.name === 'still-air glide')!.rows, last = still.at(-1)!, mid = still[still.length >> 1];
  const sink = -(last[2] - mid[2]) / (last[0] - mid[0]), dist = Math.hypot(last[1] - still[0][1], last[3] - still[0][3]), lost = still[0][2] - last[2];
  ok('sink rate in a steady glide: 0.75 to 1.05 m/s', sink > 0.75 && sink < 1.05, q(sink));
  ok('distance for height lost: 10.5 to 13 to 1', dist / lost > 10.5 && dist / lost < 13, q(dist / lost));
  const bank = base.cases.find((c) => c.name === 'bank and release')!.rows;
  const b3 = bank.find((r) => r[0] === 7)![8], b8 = bank.find((r) => r[0] === 12)![8], back = bank.find((r) => r[0] === 17)![8];
  ok('bank response: over 30° three seconds after the lean, its limit of 35° by eight, level again five seconds after letting go', Math.abs(b3) > 0.52 && Math.abs(b8) > 0.58 && Math.abs(b8) < 0.62 && Math.abs(back) < 0.06, { after3: q(b3), after8: q(b8), released: q(back) });
  const rise = base.cases.find((c) => c.name === 'circling in rising air')!.rows;
  ok('lift in rising air: over 100 m gained in two minutes of circling, wings still', rise.at(-1)![2] - rise[0][2] > 100, q(rise.at(-1)![2] - rise[0][2]));
}

done();
