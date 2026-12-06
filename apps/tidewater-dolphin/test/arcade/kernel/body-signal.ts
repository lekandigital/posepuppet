// The body signal's new optional blocks (packages/body-input/src/{types,schema}.ts), declared by
// prompt 00 Keel: legs, flap, and optional fields inside swim and stroke. Declared only: no detector
// fills them yet, and a signal without them validates and serializes exactly as it did.
//   npx tsx test/arcade/kernel/body-signal.ts
import { ok, done } from '../_t';
import { assertSignalShape, canonicalSignalJSON, type BodySignal } from '@bodyarcade/body-input';

const base = (): BodySignal => ({
  v: 1, ts: 1000, confidence: 0.97, seated: false, stillness: 0.4, neutralConfidence: 1,
  axes: { leanX: 0.1, leanY: 0, crouch: 0.6, tallness: 0, armsOut: 0, armsRaised: 0, handsForward: 0, handPoint: 0 },
  events: [],
  stroke: { active: false, count: 0, rate: 0, phase: 0, ampL: 0, ampR: 0 },
  swim: { active: true, count: 12, rate: 1.2, phase: 0.3, amp: 0.2 },
});
const valid = (s: unknown): boolean => { try { assertSignalShape(s); return true; } catch { return false; } };
const OLD = '{"v":1,"ts":1000,"confidence":0.97,"seated":false,"stillness":0.4,"neutralConfidence":1,"axes":{"leanX":0.1,"leanY":0,"crouch":0.6,"tallness":0,"armsOut":0,"armsRaised":0,"handsForward":0,"handPoint":0},"events":[],"stroke":{"active":false,"count":0,"rate":0,"phase":0,"ampL":0,"ampR":0},"swim":{"active":true,"count":12,"rate":1.2,"phase":0.3,"amp":0.2}}';

ok('a signal without the new blocks validates and serializes byte for byte as before', valid(base()) && canonicalSignalJSON(base()) === OLD);
{
  const s = base();
  s.legs = { crouchRate: -1.1, squatDepth: 0.8, burst: 0, hops: 3 };
  s.flap = { active: true, count: 9, rate: 1.4, span: 0.9, symmetry: 0.95, tuck: 0, quality: 0.7 };
  s.swim!.quality = 0.85;
  s.stroke = { active: true, count: 4, rate: 0.45, phase: 0.5, ampL: 0.4, ampR: 0.41, length: 0.9, hinge: 0.6, quality: 0.8 };
  ok('legs, flap, a kick\'s quality and a stroke\'s length, hinge and quality are accepted', valid(s));
  const j = canonicalSignalJSON(s);
  ok('they serialize after the existing blocks, in a fixed order', j.endsWith(',"legs":{"crouchRate":-1.1,"squatDepth":0.8,"burst":0,"hops":3},"flap":{"active":true,"count":9,"rate":1.4,"span":0.9,"symmetry":0.95,"tuck":0,"quality":0.7}}') && j.includes('"ampR":0.41,"length":0.9,"hinge":0.6,"quality":0.8}') && j.includes('"amp":0.2,"quality":0.85}'), j.slice(-200));
  ok('and the result is still valid JSON that round-trips', valid(JSON.parse(j)));
}
ok('legs with a missing or an extra key is refused', !valid({ ...base(), legs: { crouchRate: 0, squatDepth: 0, burst: 0 } }) && !valid({ ...base(), legs: { crouchRate: 0, squatDepth: 0, burst: 0, hops: 0, knee: 1 } }));
ok('values out of range are refused', !valid({ ...base(), legs: { crouchRate: 0, squatDepth: 1.4, burst: 0, hops: 0 } }) && !valid({ ...base(), flap: { active: true, count: 1, rate: 1, span: 1, symmetry: 1, tuck: 2, quality: 1 } }) && !valid({ ...base(), swim: { ...base().swim!, quality: 1.5 } }));
ok('an unknown top-level block is still refused (the key set stays closed)', !valid({ ...base(), wings: {} }));
ok('nothing landmark-shaped can ride in the new blocks', !valid({ ...base(), legs: { crouchRate: 0, squatDepth: 0, burst: 0, hops: 0, x: 1, y: 2, z: 3 } }));

done();
