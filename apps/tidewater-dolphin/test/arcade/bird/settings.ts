// What a player may set for the flying animals and the keys they fly with (shared/settings.ts), the
// keys as the intent reader is given them, and the two things done for a hand on the keyboard: a
// turn or nose key that comes on over an eighth of a second (the butterfly's), and held wingbeats
// that hold level flight.
//   npx tsx test/arcade/bird/settings.ts
import { ok, done } from '../_t';
import { BIRD_ACTIONS, BIRD_BINDINGS, BoundKeys, defaultSettings, keyFor, keyLabel, sanitize } from '../../../src/arcade/craft/bird/shared/settings';
import { IntentReader } from '../../../src/arcade/craft/bird/core/intent';
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, seeded, stillAir } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { steadyNose, bodyLaunch, BODY_OPEN_S, LIFT_OFF_S } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { r2, r3 } from './_fly';

// ---- defaults
{
  const d = defaultSettings();
  ok('defaults: realism on, arm steering on, the near view, Mouse Aim on at sensitivity 1, not inverted', d.realism && d.armSteer && d.view === 0 && d.mouseAim && d.aimSensitivity === 1 && !d.aimInvertY);
  ok('every action has a key, and the keys are the ones the animals have always had (with V for the view and C held to look round)', BIRD_ACTIONS.every((a) => d.bindings[a].length > 0) && d.bindings.beat.join() === 'Space,Mouse0' && d.bindings.view.join() === 'KeyV' && d.bindings.freeLook.join() === 'KeyC' && d.bindings.turnLeft.join() === 'KeyA,ArrowLeft' && d.bindings.tuck.join() === 'KeyQ' && d.bindings.home.join() === 'KeyR' && d.bindings.lookBack.join() === 'KeyX');
  const used: Record<string, string[]> = {};
  for (const a of BIRD_ACTIONS) for (const c of d.bindings[a]) (used[c] = used[c] || []).push(a);
  ok('no key does two things (a press of V or C cannot fire twice)', Object.values(used).every((v) => v.length === 1), Object.entries(used).filter(([, v]) => v.length > 1));
  ok('C is held (free look) and V is a press (the view): the old C view toggle is gone', BIRD_BINDINGS.freeLook.hold && !BIRD_BINDINGS.view.hold && !d.bindings.view.includes('KeyC'));
  ok('the fleet\'s keys are not the animals\' to bind (Enter, Backspace, N)', !Object.values(d.bindings).flat().some((c) => ['Enter', 'NumpadEnter', 'Backspace', 'KeyN'].includes(c)));
}
// ---- what was saved is kept and made whole
{
  const old: Record<string, unknown> = { realism: false, armSteer: false, view: 1 }; // a save of 2026-12-09: three fields
  const s = sanitize(old);
  ok('a save from before today (three fields): what the player had set stays, and the rest arrives at its defaults', s === (old as unknown) && s.realism === false && s.armSteer === false && s.view === 1 && s.mouseAim === true && s.aimSensitivity === 1 && s.bindings.view.join() === 'KeyV');
  const odd = sanitize({ realism: 'yes', view: 7, mouseAim: 0, aimSensitivity: 99, aimInvertY: 'no', bindings: 'none' } as never);
  ok('nonsense in a save is put right, not kept', odd.realism === true && odd.view === 0 && odd.mouseAim === true && odd.aimSensitivity === 3 && odd.aimInvertY === false && odd.bindings.beat.join() === 'Space,Mouse0');
  const mine = sanitize({ bindings: { beat: ['KeyF'], view: ['KeyB'], tuck: [], noseUp: [5], turnLeft: ['KeyJ', 'KeyK', 'KeyL', 'KeyM'] } } as never);
  ok('a key the player rebound is kept; an empty or broken one goes back to its default; at most three keys an action', mine.bindings.beat.join() === 'KeyF' && mine.bindings.view.join() === 'KeyB' && mine.bindings.tuck.join() === 'KeyQ' && mine.bindings.noseUp.join() === 'KeyW,ArrowUp' && mine.bindings.turnLeft.length === 3);
  // the aircraft's saved keys (18 Flight keeps them in progress.section('flight')): view and free look moved there move here
  const withFlight = sanitize({}, { bindings: { view: ['KeyB'], freeLook: ['Mouse1', 'KeyG'], lookBack: ['KeyY'], rollLeft: ['KeyZ'] } });
  ok('the aircraft\'s "Change view", "Free look" and "Look back", rebound by the player, are the animals\' too', withFlight.bindings.view.join() === 'KeyB' && withFlight.bindings.freeLook.join() === 'Mouse1,KeyG' && withFlight.bindings.lookBack.join() === 'KeyY' && withFlight.bindings.turnLeft.join() === 'KeyA,ArrowLeft');
  const both = sanitize({ bindings: { view: ['KeyH'] } } as never, { bindings: { view: ['KeyB'] } });
  ok('  unless the player set the animals\' own: then theirs stands', both.bindings.view.join() === 'KeyH');
  const same = sanitize({}, { bindings: { view: ['KeyV'], freeLook: ['KeyC'] } });
  ok('  and an aircraft save that has the defaults changes nothing', same.bindings.view.join() === 'KeyV' && same.bindings.freeLook.join() === 'KeyC');
}
// ---- the keys as the reader is given them
{
  const down = new Set<string>(), hit = new Set<string>();
  const K = new BoundKeys(); K.raw = { down: (c) => down.has(c), hit: (c) => hit.has(c) };
  down.add('ArrowLeft'); hit.add('KeyV');
  ok('the reader\'s question about A is answered by anything bound to "turn left" (the arrow too), and only once', K.down('KeyA') && !K.down('ArrowLeft') && K.action('turnLeft') && K.action('view', true) && !K.action('view'));
  down.clear(); hit.clear(); down.add('Enter'); down.add('KeyC');
  ok('a key that is not a flight key passes straight through (Enter is the fleet\'s); C is free look and nothing else', K.down('Enter') && K.action('freeLook') && !K.action('view') && !K.down('KeyQ'));
  down.clear(); K.mouseDown = [true, false, false]; K.mouseHit = [true, false, false];
  ok('the left mouse button is a beat when the craft hands it over (it does so only while the pointer is locked)', K.down('Space') && K.hit('Space'));
  K.mouseDown = [false, false, false]; K.mouseHit = [false, false, false];
  K.bindings = sanitize({ bindings: { beat: ['KeyF'] } } as never).bindings; down.add('Space');
  ok('rebound: Space no longer beats and F does', !K.down('Space') && (down.add('KeyF'), K.down('Space')));
}
// ---- a turn or nose key that comes on over an eighth of a second (the butterfly's), or at once (the Pteranodon's)
{
  const held = new Set<string>(), keys = { down: (c: string) => held.has(c), hit: () => false };
  const read = (r: IntentReader, t: number, ramp: boolean) => r.read(keys, null, t, 1 / 60, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, ...(ramp ? { keyRampOn: 8, keyRampOff: 12 } : {}) });
  const a = new IntentReader(), b = new IntentReader();
  held.add('KeyD');
  const first = read(a, 0, true).turn, at = read(b, 0, false).turn;
  let t = 0, n = 0; while (read(a, (t += 1 / 60), true).turn < 1 && n++ < 60) { /* ramp */ }
  ok('the butterfly\'s D: a sixth of the way on the first frame, all of it an eighth of a second later; the Pteranodon\'s: all of it at once', Math.abs(first - 8 / 60) < 1e-9 && t > 0.1 && t < 0.14 && at === 1, { first: r3(first), full: r3(t) });
  // a tap of 80 ms
  const c = new IntentReader(); let peak = 0, sum = 0;
  for (let i = 0; i < 30; i++) { if (i === 5) held.clear(); if (i === 0) held.add('KeyD'); const v = read(c, i / 60, true).turn; peak = Math.max(peak, v); sum += v / 60; }
  ok('a tap of 80 ms is a small correction: under two thirds of a full turn at its most, about a twelfth of a second of turning in all', peak < 0.67 && sum > 0.04 && sum < 0.1, { peak: r2(peak), worth: r3(sum) });
  held.clear(); held.add('KeyA'); const d = new IntentReader(); for (let i = 0; i < 20; i++) read(d, i / 60, true); held.clear(); held.add('KeyD');
  let flips = 0; for (let i = 0; i < 20; i++) { const v = read(d, 1 + i / 60, true).turn; if (v > 0 && !flips) flips = i + 1; }
  ok('hard over the other way: through the middle and turning right within a twelfth of a second', flips > 0 && flips <= 6, flips);
}
// ---- held wingbeats hold level flight (keys)
{
  function flown(keysAt: (t: number) => string[], level: boolean, seconds = 30) {
    const s = newFlight(0, 20, 0, 0), tr = trimOf(MONARCH, wingOf(MONARCH, 1, 0)); s.vz = tr.v; s.theta = tr.theta;
    const reader = new IntentReader(), held = new Set<string>(), was = new Set<string>(), keys = { down: (c: string) => held.has(c), hit: (c: string) => held.has(c) && !was.has(c) };
    const rand = seeded(5), air = stillAir(); let vyS = 0; const ys: number[] = [], vs: number[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      const t = i / 60; held.clear(); for (const k of keysAt(t)) held.add(k);
      let it = reader.read(keys, null, t, 1 / 60, { grounded: false, armTilt: null, wingsStayOpen: false, keyBeatHz: 2.2, keyRampOn: 8, keyRampOff: 12 });
      was.clear(); for (const k of held) was.add(k);
      vyS += (s.vy - vyS) * (1 - Math.exp(-(1 / 60) / 0.3));
      // (Butterfly.steady: Space held, neither nose key)
      if (level && it.hold > 0 && !held.has('KeyW') && !held.has('KeyS')) it = { ...it, pitch: steadyNose(vyS) };
      flightStep(MONARCH, s, it, air, 1 / 60, rand);
      if (t > 6) { ys.push(s.y); vs.push(s.airspeed); }
    }
    const quick = (() => { const k = 18; let sum = 0, m = 0; for (let i = k; i < ys.length - k; i++) { let a = 0; for (let j = i - k; j <= i + k; j++) a += ys[j]; const d = ys[i] - a / (2 * k + 1); sum += d * d; m++; } return Math.sqrt(sum / m) * 1000; })();
    return { climb: (ys.at(-1)! - ys[0]) / (seconds - 6), v: vs.reduce((a, b) => a + b, 0) / vs.length, quick };
  }
  const before = flown(() => ['Space'], false), now = flown(() => ['Space'], true);
  ok('Space held and nothing else: it used to climb two thirds of a metre a second; now it holds its height (within 6 cm a second) at its cruise', before.climb > 0.5 && Math.abs(now.climb) < 0.06 && now.v > 4 && now.v < 5, { before: r2(before.climb), now: r3(now.climb), v: r2(now.v) });
  ok('  and its quick up-and-down is its own bob again (under 6 mm), not a hand\'s jabs', now.quick < 6, r2(now.quick));
  const up = flown(() => ['Space', 'KeyW'], true), down = flown(() => ['Space', 'KeyS'], true);
  ok('W still climbs (over 1.2 m/s) and S still dips (under −1.5 m/s): only the middle has changed', up.climb > 1.2 && down.climb < -1.5, { w: r2(up.climb), s: r2(down.climb) });
  ok('a butterfly sinking fast is not thrown onto its back: the nose asked for stays between 0.8 down and 0.4 up', steadyNose(5) === -0.8 && steadyNose(-5) === 0.4 && Math.abs(steadyNose(0) + 0.29) < 1e-9);
}

// ---- a body's launch: the arms that fell with the launching beat are not a fold
{
  /** arms over time (true = down at the sides, which the detector reads as "fold"); how long the wings are held open */
  const held = (armsDown: (t: number) => boolean): { openUntil: number; foldAt: number | null } => {
    let moved = false, openUntil = 0, foldAt: number | null = null;
    for (let t = 0; t < 6; t += 1 / 60) {
      const fold = armsDown(t), h = bodyLaunch(t, fold, moved);
      moved = h.moved;
      if (h.open) openUntil = t;
      if (fold && !h.open && foldAt === null) foldAt = t;
    }
    return { openUntil: r2(openUntil), foldAt: foldAt === null ? null : r2(foldAt) };
  };
  const once = held((t) => t > 0.5); // one beat, the arms down by half a second and left there
  ok('one lift of the arms and nothing more: the wings stay open for three seconds (it glides away from its perch; it does not sag off it)', Math.abs(once.openUntil - BODY_OPEN_S) < 0.05 && once.foldAt !== null && once.foldAt >= BODY_OPEN_S - 0.02, once);
  const hop = held((t) => (t > 0.5 && t < 1.4) || t > 1.8); // the beat, then arms out for a moment, then down: a hop to the next flower
  ok('  arms moved and then dropped: that is the player\'s fold, taken at once (a hop to the next flower does not wait three seconds)', hop.foldAt !== null && hop.foldAt < 1.9 && hop.foldAt > LIFT_OFF_S, hop);
  const glide = held((t) => t > 0.5 && t < 1.0); // the beat, then arms held out
  ok('  arms held out after the beat: nothing is held, nothing folds', glide.foldAt === null, glide);
  const late = held((t) => t > 0.5 && t < 4 ? true : t >= 4.5); // down through the hold, up at four seconds, down again
  ok('  arms left down past the three seconds: then it is a fold, as everywhere (arms down means wings in)', late.foldAt !== null && Math.abs(late.foldAt - BODY_OPEN_S) < 0.05, late);
  ok('  in its first moment nothing folds it whatever the arms do (as before)', bodyLaunch(0.2, true, false).open && bodyLaunch(LIFT_OFF_S - 0.01, true, true).open);
}
// ---- a key as a player would name it (the read-out says which key settles it)
{
  const d = defaultSettings();
  ok('a key\'s code as a player names it: KeyQ is Q, ArrowUp is Up, ShiftLeft is Shift, Mouse0 the left button', keyLabel('KeyQ') === 'Q' && keyLabel('ArrowUp') === 'Up' && keyLabel('ShiftLeft') === 'Shift' && keyLabel('Digit3') === '3' && keyLabel('Mouse0') === 'the left button' && keyLabel('Space') === 'Space');
  ok('the key for an action is the first one bound to it: Q for "draw the wings in", and another when the player has moved it', keyFor(d, 'tuck') === 'Q' && keyFor({ ...d, bindings: { ...d.bindings, tuck: ['KeyE', 'KeyQ'] } }, 'tuck') === 'E' && keyFor({ ...d, bindings: { ...d.bindings, tuck: [] } }, 'tuck') === '');
}

done();
