// lab-deep-oblique — stone met at an angle: does the dolphin slide along it, never into it? (09 Playtest Lab,
// 2026-12-21). Lekan's swimming list names "oblique impacts" separately, and every blocking route of 19's
// swims straight at its stone (asked of 19 on 2026-12-20; this is the lab's own route until 19 has one).
//
// The player is 19's own diver on its route "wall" (policies/deep-personas.mjs, read at load), with ONE
// line changed: where it lines up from. 19 lines up 17 m west and 12 m north of the ruined wall's centre
// and swims at the centre; this lines up from a bearing 45 degrees round from that (variant a: 3.5 m west,
// 20.5 m north) or 65 degrees round (variant b, lab-deep-oblique-b: 3.7 m east, 20.5 m north), both from
// open water north of the wall (the other way round is the temple), so the same wall is met on the slant. If the changed line is no longer in 19's file this policy refuses to load: it does not guess.
//
// WHETHER THE CONTACT WAS OBLIQUE IS MEASURED, not assumed: the layer reports the normal of the stone's
// face at its last contact, and lib/facts.mjs takes the angle between that and the dolphin's path at the
// first contact. A run whose first contact was under 20 or over 70 degrees off the normal says SKIP (it
// tested something else), never PASS. Required besides: really met, never in stone, never in the bed,
// the camera's eye never in stone, and two metres or more travelled in the two seconds after the first
// contact (slid: it did not stop dead).
import { factsFromRun } from '../lib/facts.mjs';
let lib = null;
try { lib = await import('./deep-personas.mjs'); } catch { lib = null; }
const FROM = 'x: Rn.ruin.x - 17, z: Rn.ruin.z - 12', TO = { a: 'x: Rn.ruin.x - 3.5, z: Rn.ruin.z - 20.5', b: 'x: Rn.ruin.x + 3.7, z: Rn.ruin.z - 20.5' };

export function obliquePolicy(variant) {
  const name = variant === 'a' ? 'lab-deep-oblique' : `lab-deep-oblique-${variant}`;
  if (!lib) return { name, describe: 'Stone met at an angle (needs 19 Underwater\'s diver).', seconds: 6, persona: 'keyboard', policy: function () { return { tag: 'not in this tree', done: true }; }, score: () => ({ verdict: 'SKIP: 19 Underwater\'s diver (tools/playtest/policies/deep-personas.mjs) is not in this tree' }) };
  const inner = lib.diverFor('keys', { route: 'wall', seconds: 6 });
  const src = inner.toString();
  if (!src.includes(FROM)) throw new Error('lab-deep-oblique: 19\'s diver no longer lines up on the wall from the place this file changes; read deep-personas.mjs and this file again');
  const base = lib.deepPolicy(name, 'keys', 'wall', {});
  return { ...base, name,
    describe: `By keyboard: 19's own route at the ruined wall, lined up from a bearing ${variant === 'a' ? 45 : 65} degrees round from 19's (variant ${variant}), held six seconds. Target: the wall is met on the slant, the dolphin slides along it and is never in it.`,
    requires: ['touched-stone', 'oblique-impact', 'slid', 'no-penetration', 'camera-clear', 'above-bed'],
    policy: new Function(`return (function (s, t, mem) { return (${src.replace(FROM, TO[variant])})(s, t, mem); })`)(),
    score({ mem, samples, events }) {
      const own = lib.verdict(mem, 'wall', 'keys');
      let F = null; try { F = factsFromRun({ events, samples }); } catch { F = null; }
      const I = F && F.deep ? F.deep.impact : null;
      const angle = I && I.incidenceDeg !== null ? `${I.incidenceDeg} degrees off the face's normal at ${I.speedMs} m/s; ${I.slidM} m travelled in the two seconds after` : I ? 'met, but the angle could not be measured' : 'never met';
      if (/^SKIP/.test(own) || !I) return { ...lib.summary(mem), 'the contact': angle, verdict: /^SKIP/.test(own) ? own : `SKIP: the line missed the wall (variant ${variant}), so nothing was tested` };
      if (I.incidenceDeg === null || I.incidenceDeg < 20 || I.incidenceDeg > 70) return { ...lib.summary(mem), 'the contact': angle, verdict: `SKIP: the wall was met, but not on the slant (${angle}): this run is not an oblique impact; try the other variant` };
      return { ...lib.summary(mem), 'the contact': angle, verdict: /^PASS/.test(own) ? `PASS: met on the slant (${angle}); never inside it` : own };
    } };
}
export default obliquePolicy('a');
