import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS
import { diverFor, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const body = process.argv[2] || 'lean', assist = process.argv[3] || 'standard';
const world = st.world();
let simRef: { deep: Record<string, unknown> | null; state: Record<string, number>; contactState(): { dispSpeed: number; wedgeT: number; inContact: boolean } } | null = null;
const of = world.onFrame!;
let lastPrint = 0;
world.onFrame = (c, s, t) => { of(c, s, t); if (t > Number(process.argv[4] || 60) && t - lastPrint >= 1 && t < Number(process.argv[5] || 75)) { lastPrint = t; const st2 = s as unknown as Record<string, number>; console.log(`t ${t.toFixed(1)} (${st2.x.toFixed(2)}, ${st2.y.toFixed(2)}, ${st2.z.toFixed(2)}) yaw ${st2.yaw.toFixed(2)} pitch ${st2.pitch.toFixed(2)} roll ${st2.roll.toFixed(2)} v ${st2.speed.toFixed(2)} wv(${st2.wvx.toFixed(2)},${st2.wvy.toFixed(2)},${st2.wvz.toFixed(2)}) bare ${(st2.y - st.w.bareGround(st2.x, st2.z)).toFixed(2)} solid@ref ${st.set.sample(st2.x, st2.y, st2.z).toFixed(2)}`); } };
const r = playOffline({ name: 'x', seconds: Number(process.argv[5] || 75), flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route: 'tour' }) } as never, { world });
void simRef;
const last = r.samples[r.samples.length - 1]!.s as unknown as { arcade: { deep: Record<string, unknown> } };
console.log(JSON.stringify(last.arcade.deep));
console.log(JSON.stringify((r.mem as { legs: unknown }).legs).slice(0, 900));
console.log('tags', [...new Set(r.samples.slice(-600).map((x) => JSON.stringify((x.s as unknown as { arcade: { verb: { squatting: boolean; diving: boolean; trial: unknown } } }).arcade.verb.squatting)))].join(','));
