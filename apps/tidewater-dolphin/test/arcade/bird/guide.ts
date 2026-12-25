// What a monarch's player is told about the wind (src/arcade/craft/bird/butterfly/guide.ts, F031): the one line and
// the one mark that every interface draws. Words a player can act on without knowing the place, said only while they
// apply; and nothing at all in a calm near home. (A pilot who has only these flies the route in bay.ts.)
//   npx tsx test/arcade/bird/guide.ts
import { ok, done } from '../_t';
import { guide, leeRail, windFrom, LEE_FOOT_M, LEE_FOOT_UP_M, MARK_HOME_FROM_M, STRONG_BREEZE, type GuideIn } from '../../../src/arcade/craft/bird/butterfly/guide';
import { axisOf, railPerches, type Placed } from '../../../src/arcade/craft/bird/butterfly/lighthouse';

const L: Placed = { x: 200, y: 20, z: 100, yaw: 0.4, s: 1 }, A = axisOf(L), RAIL = railPerches(L);
const WIND = { x: 6.34, z: 2.96 }, CALM = { x: 3.17, z: 1.48 }, W = Math.hypot(WIND.x, WIND.z), wx = WIND.x / W, wz = WIND.z / W;
const HOME = RAIL[5];
const at = (o: Partial<GuideIn>): GuideIn => ({ flying: true, x: A.x - 20, y: 30, z: A.z, viewYaw: 0, agl: 8, air: { x: WIND.x, z: WIND.z, shelter: 0 }, wind: WIND, lighthouse: L, rail: RAIL, home: HOME, ground: () => 20, reach: null, settleKey: 'Q', ...o });

// ---- where the wind is from, as the player sees it
{
  // (the game's frame: a heading ψ looks along (sin ψ, cos ψ) and a right turn lowers ψ, so for a view along +z the
  // picture's right is −x. A wind blowing toward +x comes from −x: from the right of that view)
  ok('a wind blowing toward +x comes from the right of a player looking along +z, from ahead of one looking along −x, from behind one looking along +x, from the left of one looking along −z', windFrom(1, 0, 0) === 'the right' && windFrom(1, 0, -Math.PI / 2) === 'ahead' && windFrom(1, 0, Math.PI / 2) === 'behind' && windFrom(1, 0, Math.PI) === 'the left', [windFrom(1, 0, 0), windFrom(1, 0, -Math.PI / 2), windFrom(1, 0, Math.PI / 2), windFrom(1, 0, Math.PI)]);
  {
    // held to the flight itself: a monarch heading along +z that turns RIGHT (its turn key) ends up heading toward −x
    const right = { x: -Math.cos(0), z: Math.sin(0) };
    ok('  (the picture\'s right is where a right turn takes it: toward −x from a heading along +z)', right.x === -1 && Math.abs(right.z) < 1e-12);
  }
  ok('and it turns with the view: the same wind is "ahead" within 45 degrees of its line and to a side beyond', windFrom(1, 0, -Math.PI / 2 + 0.7) === 'ahead' && windFrom(1, 0, -Math.PI / 2 + 0.9) !== 'ahead');
}
// ---- the line
{
  const high = guide(at({})), low = guide(at({ agl: 1.2 })), far = guide(at({ agl: 1.2, x: A.x - 80 }));
  ok('in a breeze stronger than it is, up high: where the wind is from and what to do, in one line', !!high.hint && /^Wind from the right, stronger than you: fly low$/.test(high.hint.text) && high.strong, high.hint);
  ok('  low already: get behind the lighthouse (near it), or plants or a bank (away from it)', !!low.hint && /get behind the lighthouse$/.test(low.hint.text) && !!far.hint && /get behind plants or a bank$/.test(far.hint.text), [low.hint?.text, far.hint?.text]);
  ok('  a headwind and a wind from behind are called that', /^Headwind, /.test(guide(at({ viewYaw: Math.atan2(-wx, -wz) })).hint?.text ?? '') && /^Wind from behind, /.test(guide(at({ viewYaw: Math.atan2(wx, wz) })).hint?.text ?? ''));
  const slack = guide(at({ air: { x: 0.8, z: 0.4, shelter: 0.7 } })), light = guide(at({ air: { x: 3.4, z: 1.6, shelter: 0 } }));
  ok(`in sheltered air, or in a breeze it can beat (under ${STRONG_BREEZE} m/s), nothing is said of the wind`, slack.hint === null && light.hint === null && !slack.strong && !light.strong);
  const flower = guide(at({ reach: { on: 'flower', plant: 'heliconia', dist: 1.4 } })), rail = guide(at({ reach: { on: 'lighthouse', plant: 'lighthouse rail', dist: 0.8 } })), body = guide(at({ reach: { on: 'flower', plant: 'bird of paradise', dist: 1 }, settleKey: null }));
  ok('within its aim of something to settle on, the line says how, whatever the wind: the key as bound, or "arms down" for a body', flower.hint?.text === 'Q to settle on the heliconia' && rail.hint?.text === 'Q to settle on the rail' && body.hint?.text === 'Arms down to settle on the bird of paradise', [flower.hint?.text, rail.hint?.text, body.hint?.text]);
  ok('at rest nothing of this is said (the animal\'s own "Space to fly" is)', guide(at({ flying: false })).hint === null && guide(at({ flying: false })).mark === null);
}
// ---- the mark
{
  const lee = leeRail(RAIL, A, wx, wz)!;
  ok('the place on the rail most in the lee is the one straight down the wind from the tower', RAIL.every((q) => (q.x - A.x) * wx + (q.z - A.z) * wz <= (lee.x - A.x) * wx + (lee.z - A.z) * wz + 1e-9));
  const out = guide(at({})), m = out.mark!;
  ok(`on a breezy day near the lighthouse the sheltered side is marked: low (${LEE_FOOT_UP_M} m up), ${LEE_FOOT_M} m straight down the wind from the tower's axis`, !!m && m.label === 'Sheltered side' && Math.abs(Math.hypot(m.x - A.x, m.z - A.z) - LEE_FOOT_M) < 1e-6 && Math.abs((m.x - A.x) * wz - (m.z - A.z) * wx) < 1e-6 && (m.x - A.x) * wx + (m.z - A.z) * wz > 0 && m.y === 20 + LEE_FOOT_UP_M, m);
  const inLee = guide(at({ x: A.x + wx * 5, z: A.z + wz * 5, y: 22, agl: 2, air: { x: 0.6, z: 0.3, shelter: 0.8 } }));
  ok('  once the monarch is in that lee, under the rail, the mark is the rail (the place on it most in the lee) and the line says to climb', inLee.inLee && inLee.mark?.label === 'Rail' && inLee.mark.x === lee.x && inLee.mark.y === lee.y && inLee.hint?.text === 'Slack air here: climb to the rail', [inLee.mark, inLee.hint]);
  const beside = guide(at({ x: A.x + wx * 5 - wz * 4, z: A.z + wz * 5 + wx * 4, y: 22, agl: 2 }));
  ok('  four metres to one side of that line it is not: the sheltered side is marked again', !beside.inLee && beside.mark?.label === 'Sheltered side');
  const calmNear = guide(at({ wind: CALM, air: { x: CALM.x, z: CALM.z, shelter: 0 } })), calmFar = guide(at({ wind: CALM, air: { x: CALM.x, z: CALM.z, shelter: 0 }, x: HOME.x - MARK_HOME_FROM_M - 5, z: HOME.z }));
  ok('in a calm near home nothing is marked and nothing is said: a flight that asks nothing is told nothing', calmNear.mark === null && calmNear.hint === null);
  ok(`  from over ${MARK_HOME_FROM_M} m off, on any day, the place it lives is marked "Lighthouse"`, calmFar.mark?.label === 'Lighthouse' && calmFar.mark.x === HOME.x && calmFar.mark.y === HOME.y);
  const none = guide(at({ lighthouse: null, rail: [], x: 0, z: 0, home: { x: 100, y: 3, z: 0 } }));
  ok('  with no lighthouse in the world (the headland switched off) home is still marked from far off, as "Home", and the wind\'s line is still said', none.mark?.label === 'Home' && /fly low$/.test(none.hint?.text ?? ''));
}
// ---- the read-out's row (the interfaces that draw one)
{
  const r = guide(at({})).breeze, s = guide(at({ air: { x: 0.8, z: 0.4, shelter: 0.7 } })).breeze;
  ok('the Breeze row says the figure, where it is from, and what it said before', /^7\.0 m\/s from the right · stronger than you: slack low down and behind the lighthouse$/.test(r) && /^0\.9 m\/s \(sheltered\)$/.test(s), [r, s]);
}

done();
