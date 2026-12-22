// A body flying the rigid aircraft (18 Flight, Phase 2): 04's own body sorties, flown again with
// the airborne model changed underneath them.
//   npx tsx test/arcade/flight/body.ts [--table]
// The policies, the synthetic body, the tracker chain, the Sortie, the flying aid and the water are
// 04's, untouched (test/arcade/seaplane/_headless.ts). The one difference: in the air the aid's
// bank and angle of attack are flown by the rigid body (flyer.ts, `bodyRigid`) instead of 04's point
// mass, in each simulation preset. The pass mark is 04's own: a whole sortie, no mishap, no tow.
// This is what lets a simulation preset be separate from the control method: a body flies the same
// aircraft a mouse does.
import { ok, done } from '../_t';
import { flySortie, type Policy, type RunResult } from '../seaplane/_headless';
import { Sortie } from '../../../src/arcade/craft/seaplane/Sortie';
import { Flyer } from '../../../src/arcade/flight/flyer';
import { assist } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { PRESETS, type PresetId } from '../../../src/arcade/flight/modes';
// @ts-expect-error plain JS policies of the playtest harness
import sortiePolicy from '../../../../../tools/playtest/policies/fly-sortie.mjs';

let preset: PresetId | 'classic' = 'arcade';
let rigidSteps = 0;
// every Sortie made from here on is given a flyer on its first step (what flight/module.ts does in the page)
const step = Sortie.prototype.step;
Sortie.prototype.step = function (this: Sortie, dt, input, active) {
  if (!this.flyer && preset !== 'classic') { const f = new Flyer(this.id); f.bodyRigid = true; f.preset = PRESETS[preset]; f.cmd.source = 'body'; this.flyer = f; }
  const f = this.flyer as Flyer | null;
  if (f && (this.phase !== 'free' || this.wreck > 0)) f.reset();
  const out = step.call(this, dt, input, active);
  if (f && f.rigid) rigidSteps++;
  return out;
};

const table = process.argv.includes('--table');
const pol = sortiePolicy as Policy;
const NAMES: Record<string, string> = { m33: 'Macchi M.33', s6b: 'Supermarine S.6B', mc72: 'Macchi-Castoldi M.C.72' };
const pass = (r: RunResult): boolean => String(r.score.verdict).startsWith('PASS');
const clean = (r: RunResult): boolean => pass(r) && r.score.mishaps === 0 && r.score['tows back'] === 0 && !String(r.score.verdict).includes('erratic');
const brief = (r: RunResult): Record<string, unknown> => ({ verdict: String(r.score.verdict).slice(0, 70), seconds: Math.round(r.seconds), run: r.score['take-off run'], alighting: r.score.alighting, mishaps: r.score.mishaps, last: r.notes.slice(-2).map((n) => n.note) });
const line = (what: string, r: RunResult): void => { if (table) console.log(`     ${what}: ${Math.round(r.seconds)} s · run ${r.score['take-off run']} · alighted ${r.score.alighting} · go-rounds ${r.score['go-rounds']} · mishaps ${r.score.mishaps}`); };

// ---- the classic path first (04's point mass), as the reference the same harness gives today
preset = 'classic';
const ref: Record<string, RunResult> = {};
for (const plane of ['m33', 's6b', 'mc72']) { ref[plane] = flySortie(pol, { plane, persona: 'regular' }); line(`${plane} regular classic`, ref[plane]); }
ok('reference: 04\'s own model flies the three regular sorties clean in this harness', Object.values(ref).every(clean), Object.fromEntries(Object.entries(ref).map(([k, r]) => [k, Math.round(r.seconds)])));

for (const p of ['arcade', 'realistic'] as const) {
  preset = p;
  for (const plane of ['m33', 's6b', 'mc72']) {
    rigidSteps = 0;
    const r = flySortie(pol, { plane, persona: 'regular' });
    line(`${plane} regular ${p}`, r);
    ok(`${NAMES[plane]}, ${p}, regular player by body through the rigid aircraft: the whole sortie with no mishap`, clean(r) && r.seconds < 340 && rigidSteps > 600, { ...brief(r), classicSeconds: Math.round(ref[plane].seconds), framesFlownRigid: rigidSteps });
    const n = flySortie(pol, { plane, persona: 'newcomer' });
    line(`${plane} newcomer ${p}`, n);
    // (a newcomer closes the throttle when told and no sooner, so a faster aircraft alights further out and taxis longer: the time allowed is this test's own)
    ok(`${NAMES[plane]}, ${p}, newcomer (full aid, only what the prompt says): the whole sortie with no mishap`, clean(n) && n.seconds < 500, brief(n));
  }
  // every mistake still ends somewhere
  {
    const all: RunResult[] = [];
    for (const plane of ['m33', 's6b', 'mc72']) for (const seed of [1, 2, 3]) { const r = flySortie(pol, { plane, persona: 'erratic', seed }); line(`${plane} erratic ${seed} ${p}`, r); all.push(r); }
    // One outcome is the policy's and not the aircraft's, and is named here instead of hidden: at rest within 34 m of
    // the point twenty metres off the berth but more than 33 m from the berth, 04's taxi-in stage and its stop stage
    // hand back to each other for ever (reported to 04 in COORDINATION/REQUESTS.md, 2026-12-09). The aircraft is
    // sound and afloat by the float; nothing is stuck but the policy.
    const deadBand = (r: RunResult): boolean => !pass(r) && Number(r.score.mishaps) === Number(r.score['tows back']) && /taxiing closer$/.test(r.notes[r.notes.length - 1]?.note ?? '') && r.sortie.s.mode === 'water' && r.sortie.s.v < 0.5;
    const inBand = all.filter(deadBand), bad = all.filter((r) => !pass(r) && !deadBand(r));
    const mishaps = all.reduce((x, r) => x + Number(r.score.mishaps), 0), tows = all.reduce((x, r) => x + Number(r.score['tows back']), 0);
    ok(`${p}: an erratic player, three times in each aircraft: never stuck, every mishap towed home, ashore at the end (or afloat at rest by the float in the policy's own dead band: at most one of the nine)`, bad.length === 0 && mishaps === tows && inBand.length <= 1, bad.length ? bad.map(brief) : { sorties: all.length, mishaps, tows, endedInThePolicysDeadBand: inBand.length });
  }
  // ten winds
  {
    const winds = [{ x: 0, z: 0 }, { x: 6.34, z: 2.96 }, { x: 0, z: -6 }, { x: 0, z: 5 }, { x: 7, z: 0 }, { x: -7, z: 0 }, { x: 4, z: -4 }, { x: -4, z: 4 }, { x: -5, z: -3 }, { x: 2, z: 6.7 }];
    for (const plane of ['m33', 's6b', 'mc72']) {
      const runs = winds.map((wind, i) => flySortie(pol, { plane, persona: 'regular', seed: i + 1, wind }));
      const bad = runs.map((r, i) => ({ r, i })).filter(({ r }) => !clean(r));
      ok(`${NAMES[plane]}, ${p}, regular player: ten sorties in ten winds without a mishap`, bad.length === 0, bad.length ? bad.map(({ r, i }) => ({ wind: winds[i], ...brief(r) })) : { seconds: `${Math.min(...runs.map((r) => Math.round(r.seconds)))} to ${Math.max(...runs.map((r) => Math.round(r.seconds)))}` });
    }
  }
}
// ---- the aid itself is 04's, and only 04's: `Flyer.aid` is a field so that a change PROPOSED to that aid can be flown
// by a probe without 04's file being touched (2026-12-22). Left alone, it is 04's own function
ok('the flying aid a body is flown by is 04\'s own `assist`, the same function, in every Flyer', ['m33', 's6b', 'mc72'].every((id) => new Flyer(id).aid === assist));

done();
