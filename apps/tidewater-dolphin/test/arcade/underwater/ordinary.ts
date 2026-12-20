// Ordinary play is what it was (Tidewater 19): swimming, the surge, the squat's dive, the burst, leaps,
// chains, skips and the breach camera, with the underwater layer switched on, away from the ruins.
// The verb's own offline player and its own policies; the same run twice, once with the layer and
// once without; the whole record of each compared.
import { ok, done } from '../_t';
import { playOffline, loadPolicy, type RunResult, type OfflineWorld } from '../verb/_loop';
import { makeStage } from './_play';

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** the verb loop's own flat-bottomed sea, `floorM` deep, with the layer (a flat bed, no stone) or without */
const sea = (floorM: number, deep: boolean): OfflineWorld => ({
  sampler: { inWater: () => true, shoreDistance: () => 500, depthAt: () => floorM, containmentBand: 12 },
  ...(deep ? { deep: { groundAt: () => -floorM, solid: () => 1e6 } } : {}),
});
const leaps = (r: RunResult): string => r.leaps.map((l) => `${l.metres.toFixed(2)}${l.clean ? 'c' : 'f'}${l.chain}`).join(' ');
const rise = (r: RunResult): number[] => r.leaps.map((l) => (l.riseS === null ? -1 : r2(l.riseS)));

// ---- 14 m of water (the bay is 11 to 13 m where the verb is played): identical, event for event
for (const [name, flags, seconds] of [
  ['verb-regular', '', 0], ['verb-chaser', '', 0], ['verb-first-breach', '', 0], ['verb-seated', '', 0], ['verb-hinge', '', 0],
  ['verb-probe', 'probe=3,3', 0], ['verb-skip', '', 0], ['verb-flat', '', 0], ['verb-lazy', '', 0], ['verb-deep-hold', '', 0], ['verb-novice-chain', '', 0],
] as const) {
  const pol = await loadPolicy(name);
  const a = playOffline(pol, { floorM: 14, flags, ...(seconds ? { seconds } : {}), world: sea(14, false) });
  const b = playOffline(pol, { floorM: 14, flags, ...(seconds ? { seconds } : {}), world: sea(14, true) });
  ok(`${name} in 14 m of open water: the same run with the layer as without (every event, to the millisecond and the last digit)`, a.digest === b.digest, { leaps: a.leaps.length, events: a.events.length, best: a.leaps.length ? r2(Math.max(...a.leaps.map((l) => l.metres))) : 0, verdict: b.verdict.slice(0, 60) });
}
// ---- the same against the plain call the verb's own tests make (no world given at all): the helper itself changed nothing
{
  const pol = await loadPolicy('verb-regular');
  const a = playOffline(pol, { floorM: 14 });
  const b = playOffline(pol, { floorM: 14, world: sea(14, true) });
  ok('verb-regular: with the layer, the same run as the verb\'s own call of its player', a.digest === b.digest);
}
// ---- 7 m of water (the verb loop's default, shallower than the bay): the bed is within a body's dive, so the flare
// may act. What changes, if anything, is reported: the leaps themselves, their timing and their entries.
for (const name of ['verb-regular', 'verb-chaser', 'verb-seated', 'verb-hinge'] as const) {
  const pol = await loadPolicy(name);
  const a = playOffline(pol, { floorM: 7, world: sea(7, false) });
  const b = playOffline(pol, { floorM: 7, world: sea(7, true) });
  const same = a.digest === b.digest;
  const maxDm = Math.max(0, ...a.leaps.map((l, i) => Math.abs(l.metres - (b.leaps[i]?.metres ?? 0))));
  const maxDs = Math.max(0, ...rise(a).map((v, i) => Math.abs(v - (rise(b)[i] ?? 0))));
  ok(`${name} in 7 m of water: the same number of leaps, each within 15 cm and 0.05 s of what it was (${same ? 'identical' : 'not identical: the bed is near'})`, a.leaps.length === b.leaps.length && maxDm < 0.15 && maxDs < 0.05 && a.leaps.every((l, i) => l.clean === b.leaps[i]!.clean), { identical: same, without: leaps(a), with: leaps(b), standToSurfaceS: rise(b) });
}
// ---- in the real bay, in the open water the verb is played in (clear of the ruins): the same
{
  const st = await makeStage();
  const start = { x: -60, y: -2.5, z: 120, yaw: Math.PI / 2 };
  for (const name of ['verb-regular', 'verb-seated', 'verb-hinge'] as const) {
    const pol = await loadPolicy(name);
    const a = playOffline(pol, { world: st.world({ deep: false, start }) });
    const b = playOffline(pol, { world: st.world({ deep: true, start }) });
    const maxDm = Math.max(0, ...a.leaps.map((l, i) => Math.abs(l.metres - (b.leaps[i]?.metres ?? 0))));
    const maxDs = Math.max(0, ...rise(a).map((v, i) => Math.abs(v - (rise(b)[i] ?? 0))));
    ok(`${name} in the real bay (the same sea, the real bed, the real camera collision): the same leaps, each within 15 cm and 0.05 s`, a.leaps.length === b.leaps.length && a.leaps.length > 0 && maxDm < 0.15 && maxDs < 0.05, { identical: a.digest === b.digest, without: leaps(a), with: leaps(b), standToSurfaceS: rise(b), shotFrames: `${b.shot.inFrame}/${b.shot.airFrames}` });
  }
}
done();
