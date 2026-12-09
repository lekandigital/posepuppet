// What the player asks (src/arcade/craft/bird/core/intent.ts): the same reading for every animal, by body and by keyboard.
//   npx tsx test/arcade/bird/intent.ts
import { ok, done } from '../_t';
import { IntentReader, armTilt, type BodyLike, type ReadOptions } from '../../../src/arcade/craft/bird/core/intent';

const keys = (down: string[] = [], hit: string[] = []) => ({ down: (c: string) => down.includes(c), hit: (c: string) => hit.includes(c) });
const body = (over: Partial<BodyLike['axes']> = {}, flap: Partial<NonNullable<BodyLike['flap']>> = {}): BodyLike => ({ confidence: 0.9, axes: { leanX: 0, leanY: 0, crouch: 0, armsOut: 1, armsRaised: 0, ...over }, flap: { active: false, count: 0, rate: 0, span: 1, symmetry: 1, tuck: 0, quality: 0, ...flap } });
const air: ReadOptions = { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 1.5 };
const ground: ReadOptions = { ...air, grounded: true };
const dt = 1 / 30;

// ---- the keyboard
{
  const r = new IntentReader();
  let c = r.read(keys(['KeyD', 'KeyW']), null, 1, dt, air);
  ok('D turns right, W lifts the nose (as the seaplanes: W climbs)', c.turn === 1 && c.pitch === 1 && c.source === 'keyboard');
  c = r.read(keys(['ArrowLeft', 'ArrowDown']), null, 1.1, dt, air);
  ok('the arrows do the same: left, nose down', c.turn === -1 && c.pitch === -1);
  c = r.read(keys(['Space'], ['Space']), null, 1.2, dt, air);
  ok('a tap of Space is one beat at full strength', c.beats === 1 && c.strength === 1);
  let n = 0; for (let i = 1; i <= 90; i++) { c = r.read(keys(['Space']), null, 1.2 + i * dt, dt, air); n += c.beats; }
  ok('held, the wings keep the species\' own rhythm (1.5 a second: 4 or 5 in three seconds), and hold is said', n >= 4 && n <= 5 && c.hold === 1, n);
  c = r.read(keys(['KeyQ']), null, 5, dt, air);
  ok('Q draws the wings in', c.fold && c.spread === 0);
  for (let i = 0; i < 30; i++) c = r.read(keys(['ShiftLeft']), null, 5.1 + i * dt, dt, air);
  ok('Shift is the flare, eased in', c.flare > 0.9);
  c = r.read(keys(), null, 7, dt, air);
  ok('with nothing held: wings spread, no turn, no beat', c.spread === 1 && c.turn === 0 && c.beats === 0 && !c.fold);
  // on the ground: hold Space to crouch, let go to push
  const g = new IntentReader();
  let crouched = 0, vault = 0;
  for (let i = 0; i < 18; i++) crouched = g.read(keys(['Space']), null, 10 + i * dt, dt, ground).crouch;
  vault = g.read(keys(), null, 10 + 18 * dt, dt, ground).vault;
  ok('on the ground Space held is the crouch, and letting go is the push (harder for a longer crouch)', crouched > 0.9 && vault > 0.9 && vault <= 1, { crouched, vault });
  const q = new IntentReader(); q.read(keys(['Space']), null, 20, dt, ground);
  ok('a quick tap is a lighter push', (() => { const v = q.read(keys(), null, 20 + dt, dt, ground).vault; return v >= 0.6 && v < 0.75; })());
  ok('on the ground Space is not a wingbeat', g.intent.beats === 0);
}

// ---- the body
{
  const r = new IntentReader();
  let c = r.read(keys(), body({ leanX: 0.5 }), 1, dt, air);
  ok('a lean to the right turns right; the body is the source', c.turn > 0.5 && c.source === 'body');
  c = r.read(keys(), body({ leanY: -0.4 }), 1.1, dt, air);
  ok('a lean back lifts the nose', c.pitch > 0.4);
  ok('a small lean is no lean (a dead zone)', r.read(keys(), body({ leanX: 0.04, leanY: 0.05 }), 1.2, dt, air).turn === 0);
  r.read(keys(), body({}, { count: 3 }), 1.3, dt, air);
  c = r.read(keys(), body({}, { count: 4, quality: 0.7 }), 1.4, dt, air);
  ok('a beat the detector counted is a beat, at the quality it gave', c.beats === 1 && c.strength === 0.7);
  c = r.read(keys(), body({}, { count: 4, quality: 0.7 }), 1.5, dt, air);
  ok('and only once', c.beats === 0);
  c = r.read(keys(), body({ armsOut: 0 }, { count: 4, span: 0.02, tuck: 0.95 }), 1.6, dt, air);
  ok('arms down at the sides: wings drawn in', c.fold && c.spread === 0);
  c = r.read(keys(), body({ armsOut: 0 }, { count: 4, span: 0.02, tuck: 0.95 }), 1.7, dt, { ...air, wingsStayOpen: true });
  ok('with the generous setting they stay spread', !c.fold && c.spread >= 0.9);
  for (let i = 0; i < 45; i++) c = r.read(keys(), body({ armsRaised: 0.8 }, { count: 4, span: 0.9 }), 2 + i * dt, dt, air);
  ok('arms wide and high, held: the flare', c.flare > 0.6, c.flare);
  for (let i = 0; i < 20; i++) c = r.read(keys(), body({ armsRaised: 0.8 }, { count: 4 + i, span: 0.9, active: true, rate: 1.5 }), 4 + i * dt, dt, air);
  ok('arms passing through that height in a beat are not a flare', c.flare < 0.3, c.flare);
  c = new IntentReader().read(keys(), body({ leanX: 0 }, { span: 1 }), 1, dt, { ...air, armTilt: 0.6 });
  ok('a tilted pair of arms turns it too (added to the lean)', c.turn > 0.4, c.turn);
  ok('  but not when they are down', new IntentReader().read(keys(), body({}, { span: 0.1, tuck: 0.9 }), 1, dt, { ...air, armTilt: 0.6 }).turn === 0);
  // the push: a squat and a fast stand
  const g = new IntentReader();
  let v = 0;
  for (let i = 0; i < 20; i++) g.read(keys(), body({ crouch: Math.min(0.6, i * 0.05) }), 10 + i * dt, dt, ground);
  for (let i = 0; i < 8 && v === 0; i++) v = g.read(keys(), body({ crouch: Math.max(0, 0.6 - (i + 1) * 0.12) }), 10 + (20 + i) * dt, dt, ground).vault;
  ok('a squat and a fast stand is a push', v > 0.6 && v <= 1, v);
  const slow = new IntentReader(); let v2 = 0;
  for (let i = 0; i < 20; i++) slow.read(keys(), body({ crouch: Math.min(0.6, i * 0.05) }), 10 + i * dt, dt, ground);
  for (let i = 0; i < 90; i++) v2 = Math.max(v2, slow.read(keys(), body({ crouch: Math.max(0, 0.6 - (i + 1) * 0.007) }), 10 + (20 + i) * dt, dt, ground).vault);
  ok('standing up slowly is not', v2 === 0, v2);
  const b = new IntentReader(); b.read(keys(), body({}, { count: 1 }), 30, dt, ground);
  ok('on the ground a full beat of the arms is a push as well', b.read(keys(), body({}, { count: 2, quality: 0.8 }), 30 + dt, dt, ground).vault > 0.7);
  // a key takes over for a moment, then the body has it back
  const k = new IntentReader();
  ok('a flight key takes over from the body', k.read(keys(['KeyA']), body({ leanX: 0.5 }), 1, dt, air).source === 'keyboard');
  ok('and still has it a second later', k.read(keys(), body({ leanX: 0.5 }), 2, dt, air).source === 'keyboard');
  ok('then the body has it back', k.read(keys(), body({ leanX: 0.5 }), 2.7, dt, air).source === 'body');
  ok('a body that is not tracked well is not listened to', new IntentReader().read(keys(), { ...body({ leanX: 0.5 }), confidence: 0.2 }, 1, dt, air).source === 'keyboard');
}

// ---- the tilt of the arms, from the picture's landmarks (mirrored: slot 11 / 15 is the player's own right)
{
  const pt = (x: number, y: number) => ({ x, y, visibility: 0.9 });
  const mk = (rightWristY: number, leftWristY: number) => { const a = new Array(33).fill(null).map(() => pt(0.5, 0.5)); a[11] = pt(0.6, 0.4); a[12] = pt(0.4, 0.4); a[15] = pt(0.85, rightWristY); a[16] = pt(0.15, leftWristY); return a; };
  ok('level arms: no tilt', Math.abs(armTilt(mk(0.4, 0.4))!) < 1e-9);
  ok('right wrist lower than left: bank right (positive)', armTilt(mk(0.55, 0.25))! > 0.5, armTilt(mk(0.55, 0.25)));
  ok('left lower: negative', armTilt(mk(0.25, 0.55))! < -0.5);
  const hid = mk(0.4, 0.4); hid[16].visibility = 0.1;
  ok('an arm out of view: not known', armTilt(hid) === null && armTilt(null) === null);
}

done();
