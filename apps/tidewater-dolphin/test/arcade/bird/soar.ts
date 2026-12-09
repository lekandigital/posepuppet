// The Pteranodon in the game's own island, wind and afternoon, without a page: from the sea stack
// where it lives, can the rising air be reached and ridden, and can it come home? The terrain is
// the vendored island's (it runs in Node); the thermals are the ones the game finds on it (data/,
// read from the page); the wind is Tidewater's default, 7 m/s off the land; the sun is 16:12's.
// The flier is a plain one with the keys' reach: all or nothing on turn, beat and nose.
//   npx tsx test/arcade/bird/soar.ts
import { readFileSync } from 'node:fs';
import { ok, done } from '../_t';
// @ts-expect-error vendored plain JS, read only
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';
import { Air, type Thermal } from '../../../src/arcade/craft/bird/core/air';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type Intent } from '../../../src/arcade/craft/bird/core/types';
import { PTERANODON as sp } from '../../../src/arcade/craft/bird/pteranodon/species';
import { r2 } from './_fly';

const D = JSON.parse(readFileSync(new URL('./data/legacy-air.json', import.meta.url), 'utf8')) as { wind: { x: number; z: number }; sun: number; home: { x: number; y: number; z: number; psi: number }; thermals: Thermal[] };
const T = new TerrainData() as { heightAt(x: number, z: number): number };
const g = (x: number, z: number) => T.heightAt(x, z);

function world(wind: { x: number; z: number }, sun = D.sun) {
  const air = new Air({ ground: g, wind: () => wind, sun: () => sun, thermals: D.thermals }, { gustScaleM: sp.gustScaleM, slopeScaleM: sp.slopeScaleM, seed: 11 });
  // where the best rising air is at a height, of the plumes within reach (what a flier finds by feel; here, read off the model)
  const best = (x: number, y: number, z: number, stick = -1) => air.plumeNear(x, y, z, stick);
  return { air, best };
}

/** vault off the stack, beat upwind into the plume, circle in it for `seconds`, then glide home */
function sortie(wind: { x: number; z: number }, seconds = 240, sun = D.sun) {
  const W = world(wind, sun), a = stillAir(), rand = seeded(3);
  const s = newFlight(D.home.x, D.home.y + 1.2, D.home.z, D.home.psi);
  const v = 8.6, up = 40 * Math.PI / 180;
  s.vx = Math.sin(s.psi) * v * Math.cos(up); s.vz = Math.cos(s.psi) * v * Math.cos(up); s.vy = v * Math.sin(up);
  s.theta = 0.3; s.open = 0.5; s.camber = 0.6; s.beatsLeft = 2; s.beatStrength = 1;
  const steer = (want: number, dead = 0.12) => { const e = wrapPi(want - s.psi); return e < -dead ? 1 : e > dead ? -1 : 0; };
  let mine = -1;
  let phase: 'climb' | 'seek' | 'circle' | 'home' = 'climb', it: Partial<Intent> = {}, tPhase = 0, hIn = 0, hBest = 0, inAir = 0, minAgl = 1e9, reached = -1, beatT = 0, crashed = false;
  const log: string[] = [];
  const total = 60 + seconds + 240;
  for (let i = 0; i < total * 60; i++) {
    const t = i / 60;
    W.air.sample(s.x, s.y, s.z, t, a);
    if (i % 6 === 0) {
      const agl = s.y - Math.max(g(s.x, s.z), 0), upwind = Math.atan2(-wind.x, -wind.z), B = W.best(s.x, s.y, s.z, mine);
      if (phase === 'circle' && B && mine < 0) mine = B.id;
      const beat = (on: boolean) => { if (on && t - beatT >= 1 / 1.5) { beatT = t; return 1; } return 0; };
      const found = a.core > 0.5 && a.thermal > 1.2 && agl > 45;
      if (phase === 'climb') {
        // a burst of beats: out over the water as it left for twelve seconds (the land behind the stack is as high as it is),
        // then toward the nearest good rising air (upwind when none is known yet)
        it = { turn: t < 12 ? 0 : steer(B ? Math.atan2(B.x - s.x, B.z - s.z) : upwind), beats: beat(true), strength: 1 };
        if (found) { phase = 'circle'; tPhase = t; hIn = s.y; log.push(`in the plume at ${r2(t)} s, ${Math.round(s.y)} m, reserve ${r2(s.reserve)}`); }
        else if (s.reserve < 0.3) { phase = 'seek'; tPhase = t; }
      } else if (phase === 'seek') {
        it = { turn: B ? steer(Math.atan2(B.x - s.x, B.z - s.z)) : steer(upwind), beats: beat(agl < 40 && s.reserve > 0.05), strength: 1 };
        if (found) { phase = 'circle'; tPhase = t; hIn = s.y; log.push(`in the plume at ${r2(t)} s, ${Math.round(s.y)} m, reserve ${r2(s.reserve)}`); }
        if (t - tPhase > 120) { phase = 'home'; tPhase = t; }
      } else if (phase === 'circle') {
        hBest = Math.max(hBest, s.y);
        if (a.thermal > 0.6) inAir += 0.1;
        // a steady circle; when the core is slipping away, toward where it is at this height
        const off = B ? Math.hypot(B.x - s.x, B.z - s.z) : 0;
        it = B && (a.core < 0.45 || off > 45) ? { turn: steer(Math.atan2(B.x - s.x, B.z - s.z), 0.35) } : { turn: s.bank < 0.42 ? 1 : 0 };
        if (agl < 35) it.beats = beat(s.reserve > 0.05), it.strength = 1;
        if (s.airspeed > 12.3) it.pitch = 1;
        if (t - tPhase > seconds) { phase = 'home'; tPhase = t; log.push(`left it at ${Math.round(s.y)} m, ${Math.round(Math.hypot(s.x - D.home.x, s.z - D.home.z))} m from home`); }
      } else {
        const d = Math.hypot(D.home.x - s.x, D.home.z - s.z);
        it = { turn: steer(Math.atan2(D.home.x - s.x, D.home.z - s.z)), beats: beat(s.y < D.home.y + 20 + d * 0.12 && s.reserve > 0.05), strength: 1 };
        if (d < 40 && reached < 0) { reached = s.y - D.home.y; log.push(`over home again at ${r2(t)} s with ${Math.round(reached)} m in hand`); break; }
      }
      minAgl = Math.min(minAgl, agl);
    }
    flightStep(sp, s, { ...noIntent(), ...it }, a, 1 / 60, rand);
    it.beats = 0;
    if (s.y <= Math.max(g(s.x, s.z), 0) + 0.8) { crashed = true; log.push(`came down at ${r2(t)} s at (${Math.round(s.x)}, ${Math.round(s.z)}) in phase ${phase}`); break; }
  }
  return { hIn, hBest, gained: hBest - hIn, inAir, reached, crashed, minAgl, log, end: { x: s.x, y: s.y, z: s.z, reserve: s.reserve } };
}

// ---- the game's default afternoon: 7 m/s off the land, the sun 27 degrees up
{
  const r = sortie(D.wind);
  ok('from its stack, a vault and a burst of beats upwind reaches the warm air streaming off the village', r.hIn > 0, r.log[0]);
  ok('circling in it, wings still, it gains 90 m or more in four minutes (this flier is a plain one)', r.gained >= 90 && !r.crashed, { from: Math.round(r.hIn), to: Math.round(r.hBest), gained: Math.round(r.gained) });
  ok('it was in rising air for most of that', r.inAir > 150, r2(r.inAir));
  ok('and it comes home against the wind with height in hand', r.reached > 15, r.log);
}
// ---- a calm bright day suits it better still
{
  const r = sortie({ x: 0.5, z: 1.2 }, 180, 0.95);
  ok('on a light-wind noon it climbs faster (150 m in three minutes) and comes home', r.gained >= 150 && r.reached > 15 && !r.crashed, { gained: Math.round(r.gained), log: r.log });
}
// ---- at dusk there is nothing to ride
{
  const r = sortie(D.wind, 120, 0.02);
  ok('with the sun nearly down no warm air is found: it does not climb', r.gained <= 0 && r.hIn === 0, r.log);
}

done();
