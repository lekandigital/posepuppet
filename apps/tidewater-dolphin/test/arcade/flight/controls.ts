// The flight controls (src/arcade/flight/controls.ts): who is flying, the throttle, the keys over
// the Instructor, the mouse as an aim, as a view and as a stick, the pad, and the saved settings.
//   npx tsx test/arcade/flight/controls.ts
import { ok, done } from '../_t';
import { Controls, BINDINGS, ACTIONS, defaultSettings, sanitize, padInput, HOLD_S, AIM_RAD_PER_COUNT, type RawInput, type ControlContext } from '../../../src/arcade/flight/controls';
import { flightCommand } from '../../../src/arcade/flight/flyer';
import { v3, DEG } from '../../../src/arcade/flight/vec';

const held = new Set<string>(), hits = new Set<string>();
const raw: RawInput = { down: (c) => held.has(c), hit: (c) => hits.has(c), mouseDx: 0, mouseDy: 0, locked: false, pad: null, body: false };
// a camera looking north (+z) with the world's up: its right is -x (see vec.ts)
const ctx: ControlContext = { right: v3(-1, 0, 0), up: v3(0, 1, 0), fovScale: 1, nose: v3(0, 0, 1), air: true, free: true, lever: 0 };
const make = (): Controls => { held.clear(); hits.clear(); raw.mouseDx = raw.mouseDy = 0; raw.locked = false; raw.pad = null; raw.body = false; ctx.fovScale = 1; ctx.free = true; ctx.air = true; ctx.lever = 0; return new Controls(flightCommand()); };
const step = (c: Controls, seconds: number, each?: () => void): void => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); c.update(1 / 60, raw, ctx); hits.clear(); raw.mouseDx = raw.mouseDy = 0; } };
const press = (code: string): void => { hits.add(code); };
const psi = (c: Controls): number => Math.atan2(c.cmd.aim.x, c.cmd.aim.z) / DEG, elev = (c: Controls): number => Math.asin(c.cmd.aim.y) / DEG;

// ---- the defaults War Thunder is known for, where the research could establish them
{
  const b = defaultSettings().bindings;
  ok('defaults: engine on I (official); roll A / D, rudder Q / E, free look C, view V (current key maps); throttle W / S',
    b.engine[0] === 'KeyI' && b.rollLeft[0] === 'KeyA' && b.rollRight[0] === 'KeyD' && b.yawLeft[0] === 'KeyQ' && b.yawRight[0] === 'KeyE' && b.freeLook[0] === 'KeyC' && b.view[0] === 'KeyV' && b.throttleUp[0] === 'KeyW' && b.throttleDown[0] === 'KeyS');
  ok('every action says where its default comes from, and none is called official that is not', ACTIONS.every((a) => BINDINGS[a].from && BINDINGS[a].label) && ACTIONS.filter((a) => BINDINGS[a].from === 'official').join() === 'engine');
  const codes = ACTIONS.flatMap((a) => b[a]);
  ok('no key is bound twice, and none is one the game already uses for something else while flying (F, T, L, M, G, B, N, R, Enter)', new Set(codes).size === codes.length && !codes.some((c) => ['KeyF', 'KeyT', 'KeyL', 'KeyM', 'KeyG', 'KeyB', 'KeyN', 'KeyR', 'Enter'].includes(c)), { codes });
}

// ---- who is flying
{
  const c = make();
  step(c, 0.1);
  ok('with no body in view the conventional controls have the aircraft at once, in Mouse Aim', c.conventional && c.cmd.source === 'mouseAim');
  const d = make(); raw.body = true;
  step(d, 0.5);
  const idle = d.conventional;
  held.add('KeyW'); step(d, 0.2); held.clear();
  const afterKey = d.conventional;
  step(d, HOLD_S - 0.3); const still = d.conventional;
  step(d, 0.5); const back = d.conventional;
  ok('with a body in view the body flies; a flight key takes her for a moment (04\'s 1.5 s) and gives her back', !idle && afterKey && still && !back && d.cmd.source === 'body', { idle, afterKey, still, back });
  raw.locked = true; step(d, 3);
  const whileLocked = d.conventional;
  raw.locked = false; step(d, 0.1);
  ok('while the pointer is locked to the game the conventional controls keep her, however long; unlocked, the body has her again', whileLocked && !d.conventional);
  const e = make(); e.settings.scheme = 'classic'; held.add('KeyW'); raw.locked = true; step(e, 1);
  ok('with the old keys chosen this layer never takes the aircraft', !e.conventional && e.cmd.source === 'body' && e.cmd.throttle === 0);
}

// ---- a body lost in flight, and a body kept out
{
  const c = make(); raw.body = true; ctx.lever = 0.38; ctx.nose = v3(0.6, 0.1, 0.8);
  step(c, 1);
  const byBody = !c.conventional;
  raw.body = false; step(c, 0.05);
  const n = Math.hypot(0.6, 0.1, 0.8);
  ok('the body is lost in flight (the tracker has no fresh signal): this layer has her at once, with the aim on her nose and the lever where the body left it, so she holds her course; the body back, it flies again',
    byBody && c.conventional && c.cmd.source === 'mouseAim' && Math.abs(c.cmd.aim.x - 0.6 / n) < 1e-9 && Math.abs(c.cmd.aim.y - 0.1 / n) < 1e-9 && Math.abs(c.cmd.throttle - 0.38) < 1e-9 && (raw.body = true, step(c, 0.1), !c.conventional));
  const d = make(); d.settings.bodyFlies = false; raw.body = true; step(d, 3);
  ok('with "my body may take her" off, a body in view never takes the aircraft', d.conventional && d.cmd.source === 'mouseAim');
  ctx.nose = v3(0, 0, 1);
}

// ---- the throttle and the engine key
{
  const c = make();
  held.add('KeyW'); step(c, 0.8); const half = c.cmd.throttle; step(c, 1.2); const full = c.cmd.throttle;
  held.clear(); step(c, 1); const stays = c.cmd.throttle;
  held.add('KeyS'); step(c, 0.4); const less = c.cmd.throttle; step(c, 2); held.clear();
  ok('W held opens the throttle steadily (closed to full in 1.6 s), it stays where it is left, S closes it', Math.abs(half - 0.5) < 0.03 && full === 1 && stays === 1 && Math.abs(less - 0.75) < 0.03 && c.cmd.throttle === 0, { half, full, less });
  held.add('KeyW'); step(c, 1); held.clear();
  press('KeyI'); step(c, 1 / 60); const cut = c.engineCut && c.cmd.throttle === 0;
  step(c, 0.5); const staysCut = c.cmd.throttle === 0;
  press('KeyI'); step(c, 1 / 60); const on = !c.engineCut && c.cmd.throttle > 0;
  ok('I stops the engine (the throttle reads closed and stays so), I again lets it start', c.engineCut === false && cut && staysCut && on);
  const d = make(); ctx.lever = 0.38; raw.body = true; step(d, 0.2); held.add('KeyA'); step(d, 0.1);
  ok('taking her from the body, the lever is where the body left it', Math.abs(d.cmd.throttle - 0.38) < 1e-6);
}

// ---- the mouse as an aim
{
  const c = make(); raw.locked = true; step(c, 0.1);
  const p0 = psi(c), e0 = elev(c);
  raw.mouseDx = 100; step(c, 1 / 60); const right = psi(c) - p0;
  // (each direction on its own: in the game the camera's frame turns with the aim; here it is held looking north)
  const c2 = make(); raw.locked = true; step(c2, 0.1);
  raw.mouseDy = -100; step(c2, 1 / 60); const up = elev(c2) - e0;
  const want = (100 * AIM_RAD_PER_COUNT) / DEG;
  ok('the mouse moved right moves the aim right (heading falls), moved away from the player raises it: 0.126 degrees a count at sensitivity 1', Math.abs(right + want) < 0.05 && Math.abs(up - want) < 0.05, { rightDeg: right, upDeg: up, want });
  ctx.nose = v3(1, 0, 0); step(c2, 2); ctx.nose = v3(0, 0, 1);
  ok('the aim stays where it was put (it does not follow the nose or drift)', Math.abs(elev(c2) - e0 - up) < 1e-9 && Math.abs(psi(c2)) < 1e-9);
  const d = make(); raw.locked = true; d.settings.invertY = true; d.settings.sensitivity = 2; step(d, 0.1);
  raw.mouseDy = -100; step(d, 1 / 60);
  const d2 = make(); raw.locked = true; d2.settings.sensitivity = 2; step(d2, 0.1);
  raw.mouseDx = 100; step(d2, 1 / 60);
  ok('inverted, the same hand lowers it; sensitivity 2 doubles the travel', Math.abs(elev(d) + 2 * want) < 0.1 && Math.abs(psi(d2) + 2 * want) < 0.1, { elev: elev(d), psi: psi(d2) });
  const z = make(); raw.locked = true; ctx.fovScale = 0.5; step(z, 0.1); raw.mouseDx = 100; step(z, 1 / 60);
  ok('zoomed in (half the view) the same hand moves the aim half as far', Math.abs(psi(z) + want / 2) < 0.05, { psi: psi(z) });
  const u = make(); step(u, 0.1); raw.mouseDx = 500; step(u, 1 / 60);
  ok('a mouse that is not locked to the game does not move the aim', Math.abs(psi(u)) < 1e-9);
  // up and over: the aim can be carried past the vertical
  const o = make(); raw.locked = true; step(o, 0.1);
  for (let i = 0; i < 120; i++) { raw.mouseDy = -(1.5 * DEG) / AIM_RAD_PER_COUNT; o.update(1 / 60, raw, { ...ctx, right: v3(-1, 0, 0), up: v3(0, 1, 0) }); }
  ok('the aim is a direction, not two angles: carried up it goes over the top and down the far side', o.cmd.aim.z < -0.9 && Math.abs(o.cmd.aim.x) < 1e-6, { aim: o.cmd.aim });
}

// ---- free look: the mouse is the camera's, the aim is left alone
{
  const c = make(); raw.locked = true; step(c, 0.1); const p0 = psi(c);
  held.add('KeyC'); raw.mouseDx = 200; raw.mouseDy = -50; c.update(1 / 60, raw, ctx);
  ok('free look held: the aim does not move, and the camera is given the movement (right and up positive)', c.freeLook && psi(c) === p0 && c.lookDx > 0.4 && c.lookDy > 0.1, { lookDx: c.lookDx, lookDy: c.lookDy });
  held.clear(); raw.mouseDx = raw.mouseDy = 0; step(c, 0.1);
  held.add('KeyX'); held.add('Mouse2'); step(c, 1 / 60);
  ok('look back and zoom are held actions (zoom on the right mouse button)', c.lookBack && c.zoom && !c.freeLook);
  held.clear(); press('KeyV'); c.update(1 / 60, raw, ctx); const v = c.hitView; hits.clear(); c.update(1 / 60, raw, ctx);
  ok('V changes the view once for each press', v && !c.hitView);
}

// ---- the keys over the Instructor
{
  const c = make(); step(c, 0.1);
  ok('Mouse Aim with no key held: every channel is the Instructor\'s', c.cmd.manual.roll === null && c.cmd.manual.pitch === null && c.cmd.manual.yaw === null);
  held.add('KeyD'); step(c, 0.05); const early = c.cmd.manual.roll as number; step(c, 0.3); const full = c.cmd.manual.roll;
  ok('D held takes the roll channel and the aileron runs to full over a sixth of a second (pitch and yaw stay the Instructor\'s)', early > 0.1 && early < 0.6 && full === 1 && c.cmd.manual.pitch === null && c.cmd.manual.yaw === null, { early });
  held.add('KeyA'); step(c, 0.3);
  ok('A and D held together cancel to zero and still hold the channel (War Thunder since April 2026)', c.cmd.manual.roll === 0);
  held.clear(); step(c, 0.3);
  ok('released, the channel goes back to the Instructor', c.cmd.manual.roll === null);
  held.add('KeyE'); held.add('ArrowDown'); step(c, 0.3);
  ok('E is right rudder, the down arrow is stick back', c.cmd.manual.yaw === 1 && c.cmd.manual.pitch === 1);
}

// ---- direct controls and the mouse as a stick
{
  const c = make(); c.settings.profile = 'direct'; step(c, 0.1);
  held.add('KeyA'); held.add('ArrowUp'); held.add('KeyQ'); step(c, 0.4);
  ok('direct controls: the keys are the stick and the rudder (A left, up arrow forward, Q left rudder), guarded by default', c.cmd.source === 'direct' && c.cmd.stick.roll === -1 && c.cmd.stick.pitch === -1 && c.cmd.stick.yaw === -1 && c.cmd.guard && c.cmd.manual.roll === null);
  const j = make(); j.settings.profile = 'mouseJoystick'; j.settings.stickCentre = 0; raw.locked = true; step(j, 0.1);
  raw.mouseDx = 100; raw.mouseDy = 50; step(j, 1 / 60);
  const a = { ...j.cmd.stick };
  raw.mouseDx = 5000; step(j, 1 / 60);
  ok('mouse joystick: the mouse moves a stick (right rolls right, toward the player pulls) and it stops at full travel', j.cmd.source === 'mouseJoystick' && a.roll > 0.3 && a.pitch > 0.15 && Math.hypot(j.cmd.stick.roll, j.cmd.stick.pitch) <= 1.0001, { a, at: j.cmd.stick });
  j.settings.stickCentre = 2; step(j, 2);
  ok('with centring on, a stick left alone comes back to the middle', Math.hypot(j.cmd.stick.roll, j.cmd.stick.pitch) < 0.05);
}

// ---- on the water before she is the player's: the aim rides on her bows
{
  const c = make(); raw.locked = true; ctx.free = false; ctx.air = false; ctx.nose = v3(1, 0.2, 0); raw.mouseDx = 300;
  step(c, 0.2);
  ok('while she is being cast off the aim stays on her bows, level, whatever the mouse does', Math.abs(c.cmd.aim.x - 1) < 1e-6 && c.cmd.aim.y === 0);
  ctx.nose = v3(0, 0, 1);
}

// ---- the pad
{
  const p = padInput([0.05, -0.9, 0.5, 0], [0, 0, 0, 0, 0, 1, 0, 0.6].map((v) => ({ pressed: v > 0.5, value: v })), 0.12);
  ok('pad: a dead zone, stick back is positive pitch, the triggers are the throttle, the right bumper zooms', p.roll === 0 && p.pitch < -0.8 && p.yaw > 0.4 && Math.abs(p.throttleUp - 0.6) < 1e-9 && p.zoom && !p.freeLook, p as unknown as Record<string, unknown>);
  const straight = padInput([0.5, 0, 0, 0], [], 0.1, 1).roll, curved = padInput([0.5, 0, 0, 0], [], 0.1, 2).roll, full = padInput([1, 0, 0, 0], [], 0.1, 2).roll;
  ok('pad: a curve makes small movements finer and leaves full travel full', Math.abs(straight - 0.4444) < 1e-3 && Math.abs(curved - straight * straight) < 1e-9 && full === 1, { straight, curved, full });
  const c = make(); raw.pad = padInput([0.8, 0, 0, 0], [], 0.12); raw.body = true; step(c, 0.1);
  ok('a moved pad stick takes the aircraft from the body and its channel from the Instructor', c.conventional && (c.cmd.manual.roll as number) > 0.7);
}

// ---- what is saved
{
  const s = sanitize({ sensitivity: 99, profile: 'nonsense', preset: 'realistic', invertY: 'yes', bindings: { engine: ['KeyP'], rollLeft: 'KeyZ', view: [5] } });
  ok('saved settings are made whole: out-of-range and wrong-typed values fall back, good ones are kept', s.sensitivity === 5 && s.profile === 'mouseAim' && s.preset === 'realistic' && s.invertY === false && s.bindings.engine[0] === 'KeyP' && s.bindings.rollLeft[0] === 'KeyA' && s.bindings.view[0] === 'KeyV');
  const c = make(); c.settings = s; press('KeyP'); c.update(1 / 60, raw, ctx);
  ok('a rebound key works and the old one no longer does', c.engineCut && (hits.clear(), press('KeyI'), c.update(1 / 60, raw, ctx), c.engineCut));
  const sorted = (o: object): string => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  ok('nothing saved at all gives the defaults (Mouse Aim, Arcade, War Thunder keys, the body on the same aircraft)', sorted(sanitize(null)) === sorted(defaultSettings()) && sanitize(null).bodyModel === 'rigid' && sanitize(null).bodyFlies === true);
}


// ==================================================================== the follow-up of 2026-12-20: C and the aim
{
  // the same hand twice: the mouse sweeps right for half a second, C is pressed half way through and let go a quarter
  // of a second after the hand has stopped. With smoothing on, part of every movement is still to come at each edge.
  const sweep = (clean: boolean, smoothing: number, withLook: boolean): { aimPsi: number; look: number } => {
    const c = make(); c.settings.smoothing = smoothing; c.cleanHandOver = clean; raw.locked = true;
    step(c, 0.2);
    let look = 0, i = 0;
    step(c, 1.2, () => { const t = i++ / 60; raw.mouseDx = t < 0.5 ? 12 : 0; if (withLook && t >= 0.25 && t < 0.75) held.add('KeyC'); else held.delete('KeyC'); look += c.lookDx; });
    return { aimPsi: Math.atan2(c.cmd.aim.x, c.cmd.aim.z) / DEG, look: look / DEG };
  };
  // what the aim should have moved: the counts the hand made while C was NOT held (the first quarter second), and no more
  const plain = sweep(true, 0, true), want = -(15 * 12 * AIM_RAD_PER_COUNT) / DEG;
  ok('no smoothing: the aim moves by exactly the counts made while C was not held', Math.abs(plain.aimPsi - want) < 0.05, { aimDeg: Math.round(plain.aimPsi * 100) / 100, wantDeg: Math.round(want * 100) / 100 });
  const leaky = sweep(false, 0.12, true), clean = sweep(true, 0.12, true);
  ok('smoothing on, as it was: when C is let go, what the smoothing still held of the VIEW\'s movement is played into the aim (she is steered by a look)',
    Math.abs(leaky.aimPsi - want) > 0.5, { aimDeg: Math.round(leaky.aimPsi * 100) / 100, wantDeg: Math.round(want * 100) / 100 });
  ok('smoothing on, now: the aim ends within a third of a degree of the counts made for it, and the view got none of the aim\'s',
    Math.abs(clean.aimPsi - want) < 0.35 && Math.abs(clean.aimPsi) <= Math.abs(want) + 0.01, { aimDeg: Math.round(clean.aimPsi * 100) / 100, wantDeg: Math.round(want * 100) / 100, lookDeg: Math.round(clean.look * 100) / 100 });
  // and with the pointer not locked the mouse is nobody's: neither the aim nor the view moves (focus lost, Esc pressed)
  const c = make(); raw.locked = false; let look = 0; step(c, 0.2); held.add('KeyC'); step(c, 0.3, () => { raw.mouseDx = 20; raw.mouseDy = 10; look += Math.abs(c.lookDx) + Math.abs(c.lookDy); }); held.delete('KeyC'); step(c, 0.3, () => { raw.mouseDx = 20; });
  // a player's own key for free look: the key it was bound to no longer looks, the new one does, and the aim is still its own
  {
    const b = make(); b.settings.bindings.freeLook = ['KeyB']; raw.locked = true; step(b, 0.2);
    let viaC = 0, viaB = 0;
    held.add('KeyC'); step(b, 0.2, () => { raw.mouseDx = 10; viaC += Math.abs(b.lookDx); }); held.delete('KeyC');
    const aimAfterC = Math.atan2(b.cmd.aim.x, b.cmd.aim.z);
    held.add('KeyB'); step(b, 0.2, () => { raw.mouseDx = 10; viaB += Math.abs(b.lookDx); }); held.delete('KeyB');
    ok('free look rebound to B: C no longer looks (the mouse is the aim\'s), B does, and while B is held the aim does not move',
      viaC === 0 && Math.abs(aimAfterC) > 0.1 && viaB > 0.1 && Math.abs(Math.atan2(b.cmd.aim.x, b.cmd.aim.z) - aimAfterC) < 1e-12, { lookViaC: viaC, lookViaB: Math.round(viaB * 1000) / 1000 });
  }
  ok('pointer not locked (focus lost, or Esc): the mouse moves neither the aim nor the view, with C held or not', look === 0 && Math.abs(Math.atan2(c.cmd.aim.x, c.cmd.aim.z)) < 1e-9, { look });
}
done();
