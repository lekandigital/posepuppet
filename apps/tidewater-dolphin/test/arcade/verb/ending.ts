// The ending beat (prompt 01, 2026-12-25): the camera's opt-in lift and the beat that asks for it.
//   npx tsx test/arcade/verb/ending.ts
//
// What is held here:
//   1. With no lift begun the chase camera is what it was before the lift existed, frame for frame,
//      in all three styles, through a dive, a skim and the waterline shot (a digest made on cd3e34e7).
//   2. A lift is laid OVER the chase pose: the chase rig underneath is the same as a rig that never
//      lifted, every frame, and when the lift has come down the camera is exactly the chase camera.
//   3. Lifted, the eye is above the water it is over (through a swell), behind the dolphin along the
//      view, level, with the dolphin in the lower part of the picture.
//   4. It rises and holds when the rig itself is not being updated (a card holds the bay).
//   5. The beat: when it begins, how long the results wait, when it ends; never longer than its cap.
import { ok, done } from '../_t';
import { CameraRig, ENDING_CAM } from '../../../src/dolphin/cameraRig';
import { PerspectiveCamera, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { ENDING, EndingBeat, lookOf, type EndingFrame, type EndingRig } from '../../../src/arcade/verb/ending';
import { cameraDigest, fresh, openCollision, swell, FRAME, type RefState } from './_camref';

/** what `npx tsx test/arcade/verb/_camref.ts` printed on game/01-verb cd3e34e7 (2026-12-25, before the lift) */
const CAMERA_DIGEST_KEEL_VERB = 'b509b112';

// ------------------------------------------------------------------ 1. the chase camera is untouched
{
  const r = cameraDigest();
  ok('with no lift begun, the camera of all three styles, the dive, the skim and the waterline shot is frame for frame what it was on cd3e34e7', r.digest === CAMERA_DIGEST_KEEL_VERB, { digest: r.digest, was: CAMERA_DIGEST_KEEL_VERB, frames: r.frames });
}

// ------------------------------------------------------------------ helpers
interface Cam { position: { x: number; y: number; z: number }; quaternion: { x: number; y: number; z: number; w: number }; fov: number }
const fwdOf = (c: Cam): Vector3 => new Vector3(0, 0, -1).applyQuaternion(c.quaternion as never);
const upOf = (c: Cam): Vector3 => new Vector3(0, 1, 0).applyQuaternion(c.quaternion as never);
const rightOf = (c: Cam): Vector3 => new Vector3(1, 0, 0).applyQuaternion(c.quaternion as never);
/** where a point is in the picture: x and y in half-frames (0 = the middle, ±1 = the edge), and whether it is in front */
function inPicture(c: Cam, x: number, y: number, z: number): { nx: number; ny: number; front: boolean } {
  const to = new Vector3(x - c.position.x, y - c.position.y, z - c.position.z);
  const f = to.dot(fwdOf(c)), halfV = Math.tan((c.fov * Math.PI) / 360), halfH = halfV * (16 / 9);
  return { nx: to.dot(rightOf(c)) / (f * halfH), ny: to.dot(upOf(c)) / (f * halfV), front: f > 0 };
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** a dolphin cruising at the surface, heading `yaw`, and a rig following it; `twin` is the same with no lift ever begun */
function atSurface(yaw: number, speed = 5): { st: RefState; rig: CameraRig; cam: Cam; twin: CameraRig; twinCam: Cam; step(n: number, opts?: { held?: boolean; move?: boolean }): void; t(): number; water(): number } {
  const mk = (): { rig: CameraRig; cam: Cam } => {
    const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 60000);
    const rig = new CameraRig(camera as never, openCollision() as never, { terrainCompression: true, waterlineAt: () => wl });
    rig.levelInAir = true;
    return { rig, cam: camera as unknown as Cam };
  };
  let wl = 0, t = 0;
  const st = fresh();
  st.yaw = yaw; st.y = -0.9;
  const a = mk(), b = mk();
  const step = (n: number, opts: { held?: boolean; move?: boolean } = {}): void => {
    for (let i = 0; i < n; i++) {
      t += FRAME;
      const sp = opts.held || opts.move === false ? 0 : speed;
      const hx = Math.sin(st.yaw), hz = Math.cos(st.yaw);
      st.x += hx * sp * FRAME; st.z += hz * sp * FRAME;
      st.wvx = hx * speed; st.wvz = hz * speed; st.wvy = 0; st.vx = st.wvx; st.vz = st.wvz; st.vy = 0;
      wl = swell(st.x, st.z, t);
      for (const r of [a, b]) {
        r.rig.setShotWater(swell(r.cam.position.x, r.cam.position.z, t));
        // held (a card holds the bay): the host does not update the rig at all
        if (!opts.held) r.rig.update(st as never, FRAME, { bodyY: st.y, steer: 0 });
      }
      a.rig.stepEndingLift(FRAME);
    }
  };
  return { st, rig: a.rig, cam: a.cam, twin: b.rig, twinCam: b.cam, step, t: () => t, water: () => swell(a.cam.position.x, a.cam.position.z, t) };
}

// ------------------------------------------------------------------ 2 and 3. a lift, facing a view
{
  const yaw = Math.PI * 0.75, face = yaw + 0.35; // the player arrives 20 degrees off the place's view
  const w = atSurface(yaw);
  w.step(240); // four seconds of ordinary swimming
  const before = w.rig.evalState(w.st);
  ok('before any lift the eye is under the water, as 02 measured it (the views of things above the surface are faced and not seen)', before.y < w.water() - 0.2, { eyeY: before.y, water: w.water() });
  ok('a lift is begun at the surface', w.rig.beginEndingLift({ face }) === true && w.rig.endingLift().active);
  let chaseSame = true, minAbove = 9, maxRollDeg = 0, worstStep = 0;
  let px = w.cam.position.x, py = w.cam.position.y, pz = w.cam.position.z;
  const frames = Math.round((ENDING_CAM.RISE_S + 3.2) / FRAME);
  for (let i = 0; i < frames; i++) {
    w.step(1);
    const e = w.rig.evalState(w.st), e2 = w.twin.evalState(w.st);
    if (e.x !== e2.x || e.y !== e2.y || e.z !== e2.z || e.state !== e2.state || e.desiredDistM !== e2.desiredDistM || e.aimErrorRad !== e2.aimErrorRad) chaseSame = false;
    const stepM = Math.hypot(w.cam.position.x - px, w.cam.position.y - py, w.cam.position.z - pz);
    // (the eye's own travel, less what the dolphin's 5 m/s carries it)
    worstStep = Math.max(worstStep, stepM);
    px = w.cam.position.x; py = w.cam.position.y; pz = w.cam.position.z;
    if (i > Math.round(ENDING_CAM.RISE_S / FRAME)) {
      minAbove = Math.min(minAbove, w.cam.position.y - w.water());
      maxRollDeg = Math.max(maxRollDeg, Math.abs(Math.asin(Math.max(-1, Math.min(1, rightOf(w.cam).y))) * 57.2958));
    }
  }
  const l = w.rig.endingLift();
  ok('the chase rig underneath is the same as a rig that never lifted, every frame of the lift (its eye, its state, its distance and aim)', chaseSame);
  ok('lifted, the eye stays above the water it is over, through the swell', minAbove >= ENDING_CAM.MIN_CLEAR - 0.05, { leastAboveWaterM: +minAbove.toFixed(2), asked: ENDING_CAM.EYE_ABOVE });
  ok('the horizon is level', maxRollDeg < 0.2, { maxRollDeg: +maxRollDeg.toFixed(3) });
  const f = fwdOf(w.cam);
  const lookYaw = Math.atan2(f.x, f.z), offView = Math.abs(wrap(lookYaw - face)) * 57.2958;
  ok('the camera looks along the place\'s view (within 3 degrees), a little above level', offView < 3 && Math.asin(f.y) * 57.2958 > 0.5 && Math.asin(f.y) * 57.2958 < 6, { offViewDeg: +offView.toFixed(2), pitchDeg: +(Math.asin(f.y) * 57.2958).toFixed(2), turnedDeg: Math.round(l.turnedDeg) });
  const p = inPicture(w.cam, w.st.x, w.st.y, w.st.z);
  ok('the dolphin is in the picture, below the middle and near the centre line', p.front && Math.abs(p.nx) < 0.25 && p.ny < -0.25 && p.ny > -0.95, { nx: +p.nx.toFixed(2), ny: +p.ny.toFixed(2) });
  ok('the eye never moves faster than the chase rig\'s own continuity bound (55 m/s) on the way up', worstStep / FRAME < 55, { fastestMps: +(worstStep / FRAME).toFixed(1) });
  ok('a settled lift reports itself so', l.w === 1 && w.rig.endingSettleS() === 0, { w: l.w, settle: w.rig.endingSettleS() });
  // ---- and back down: exactly the chase camera again
  w.rig.endEndingLift();
  w.step(Math.round((ENDING_CAM.FALL_S + 0.2) / FRAME));
  const same = (a: Cam, b: Cam): boolean => a.position.x === b.position.x && a.position.y === b.position.y && a.position.z === b.position.z && a.quaternion.x === b.quaternion.x && a.quaternion.y === b.quaternion.y && a.quaternion.z === b.quaternion.z && a.quaternion.w === b.quaternion.w && a.fov === b.fov;
  ok('when the lift has come down the camera is exactly the chase camera (the same numbers as the rig that never lifted)', !w.rig.endingLift().active && w.rig.endingLift().ended === 'done' && same(w.cam, w.twinCam), { ended: w.rig.endingLift().ended });
  w.step(120);
  ok('… and stays so', same(w.cam, w.twinCam));
}

// ------------------------------------------------------------------ 4. under a held bay
{
  const yaw = 0.4, w = atSurface(yaw);
  w.step(180);
  // the outing ends: the card holds the bay from this frame (the host stops updating the rig)
  w.rig.beginEndingLift({ face: yaw });
  const y0 = w.cam.position.y;
  w.step(Math.round((ENDING_CAM.RISE_S + 0.3) / FRAME), { held: true });
  ok('with the rig not being updated (a card holds the bay) the eye still rises, and is up when the rise is over', w.cam.position.y - w.water() > ENDING_CAM.MIN_CLEAR && w.cam.position.y > y0 + 1.5 && w.rig.endingLift().w === 1, { rose: +(w.cam.position.y - y0).toFixed(2), aboveWaterM: +(w.cam.position.y - w.water()).toFixed(2) });
  let least = 9;
  for (let i = 0; i < 600; i++) { w.step(1, { held: true }); least = Math.min(least, w.cam.position.y - w.water()); }
  ok('held for ten seconds over a moving sea, it is never nearer the water than its floor', least >= ENDING_CAM.MIN_CLEAR - 0.05, { leastAboveWaterM: +least.toFixed(2) });
  const p = inPicture(w.cam, w.st.x, w.st.y, w.st.z);
  ok('the held dolphin is still in the picture', p.front && Math.abs(p.nx) < 0.25 && p.ny < -0.2 && p.ny > -0.95, { nx: +p.nx.toFixed(2), ny: +p.ny.toFixed(2) });
  // the card is put away while the bay is still held (Today comes up): it comes down all the same
  w.rig.endEndingLift();
  w.step(Math.round((ENDING_CAM.FALL_S + 0.2) / FRAME), { held: true });
  ok('it comes back down while the bay is still held', !w.rig.endingLift().active);
}

// ------------------------------------------------------------------ what it will not do
{
  const w = atSurface(0);
  w.step(120);
  // a view more than MAX_TURN round from where the camera is: the eye rises where it is
  w.rig.beginEndingLift({ face: Math.PI * 0.9 });
  w.step(Math.round((ENDING_CAM.RISE_S + 1.5) / FRAME));
  const f = fwdOf(w.cam);
  ok('a view further round than the limit is not turned to: the eye rises where it is, behind the dolphin', Math.abs(wrap(Math.atan2(f.x, f.z) - 0)) < 0.12 && Math.abs(w.rig.endingLift().turnedDeg) < 0.5, { lookYaw: +Math.atan2(f.x, f.z).toFixed(3), turnedDeg: w.rig.endingLift().turnedDeg });
  w.rig.cancelEndingLift();
  ok('a cancelled lift is gone at once', !w.rig.endingLift().active && w.rig.endingLift().ended === 'cancel');

  // the gentle one: no turn, a slower rise
  const g = atSurface(0);
  g.step(120);
  g.rig.beginEndingLift({ face: 0.5, gentle: true });
  ok('asked for less motion: a longer rise', Math.abs(g.rig.endingSettleS() - ENDING_CAM.RISE_S * 1.5) < 0.05, { settleS: g.rig.endingSettleS() });
  g.step(Math.round((ENDING_CAM.RISE_S * 1.5 + 0.5) / FRAME));
  ok('… and no turn toward the view', Math.abs(g.rig.endingLift().turnedDeg) < 0.01 && g.cam.position.y - g.water() > ENDING_CAM.MIN_CLEAR);

  // the eye that rose on the way in (no view yet) is given the view at the ending: it turns then, smoothly
  const v = atSurface(0);
  v.step(120);
  v.rig.beginEndingLift({ face: null });
  v.step(Math.round((ENDING_CAM.RISE_S + 0.2) / FRAME));
  const fa = fwdOf(v.cam);
  ok('risen with no view, the camera goes on following the dolphin', Math.abs(wrap(Math.atan2(fa.x, fa.z))) < 0.08);
  v.rig.beginEndingLift({ face: 0.4 });
  ok('given the view, it still has the turn to make', v.rig.endingSettleS() > ENDING_CAM.RISE_S - 0.05);
  {
    // a view two degrees round is as good as faced: the results are not kept waiting for that turn
    const n = atSurface(0);
    n.step(120);
    n.rig.beginEndingLift({ face: null });
    n.step(Math.round((ENDING_CAM.RISE_S + 0.2) / FRAME));
    n.rig.beginEndingLift({ face: 0.035 });
    ok('a view two degrees round is not waited for (the camera still eases to it)', n.rig.endingSettleS() === 0);
    n.step(Math.round((ENDING_CAM.RISE_S + 0.2) / FRAME));
    const fn = fwdOf(n.cam);
    ok('… and it does ease to it', Math.abs(wrap(Math.atan2(fn.x, fn.z) - 0.035)) < 0.004);
  }
  let jump = 0, pyaw = Math.atan2(fa.x, fa.z);
  for (let i = 0; i < Math.round((ENDING_CAM.RISE_S + 0.3) / FRAME); i++) { v.step(1); const ff = fwdOf(v.cam); const yy = Math.atan2(ff.x, ff.z); jump = Math.max(jump, Math.abs(wrap(yy - pyaw))); pyaw = yy; }
  ok('… and turns to it without a jump (never more than 0.6 degrees in a frame)', Math.abs(wrap(pyaw - 0.4)) < 0.05 && jump * 57.2958 < 0.6, { endYaw: +pyaw.toFixed(3), worstFrameDeg: +(jump * 57.2958).toFixed(3) });

  // a view with its own eye height and tilt (the sea stack: 2 m, 20 degrees up; the far buoy: 2.5 m, 2 degrees)
  for (const want of [{ eyeM: 2, upDeg: 20 }, { eyeM: 2.5, upDeg: 2 }, { eyeM: 2, upDeg: 0 }]) {
    const q = atSurface(0);
    q.step(120);
    q.rig.beginEndingLift({ face: 0, ...want });
    let least = 9, sum = 0, n = 0;
    q.step(Math.round((ENDING_CAM.RISE_S + 0.4) / FRAME));
    for (let i = 0; i < 300; i++) { q.step(1); const a = q.cam.position.y - q.water(); least = Math.min(least, a); sum += a; n++; }
    const fq = fwdOf(q.cam), pitch = Math.asin(fq.y) * 57.2958;
    ok(`a view that asks for ${want.eyeM} m and ${want.upDeg} degrees up gets them (the tilt within a degree, the height within the swell)`, Math.abs(pitch - want.upDeg) < 1 && Math.abs(sum / n - want.eyeM) < 0.35 && least >= ENDING_CAM.MIN_CLEAR - 0.05, { pitchDeg: +pitch.toFixed(2), meanAboveM: +(sum / n).toFixed(2), leastAboveM: +least.toFixed(2) });
  }
  {
    // risen on the way in at the rig's own height and tilt, then given the sea stack's: it goes there without a jump, and the results wait for it
    const q = atSurface(0);
    q.step(120);
    q.rig.beginEndingLift({ face: null });
    q.step(Math.round((ENDING_CAM.RISE_S + 0.3) / FRAME));
    const p0 = Math.asin(fwdOf(q.cam).y) * 57.2958;
    q.rig.beginEndingLift({ face: 0.02, eyeM: 2, upDeg: 20 });
    const waits = q.rig.endingSettleS();
    let worst = 0, prev = p0;
    for (let i = 0; i < Math.round((ENDING_CAM.RISE_S + 0.3) / FRAME); i++) { q.step(1); const pp = Math.asin(fwdOf(q.cam).y) * 57.2958; worst = Math.max(worst, Math.abs(pp - prev)); prev = pp; }
    ok('the tilt from the way in to the place\'s own is eased (never more than half a degree in a frame) and is waited for', Math.abs(p0 - ENDING_CAM.UP_DEG) < 0.6 && Math.abs(prev - 20) < 1 && worst < 0.5 && waits > ENDING_CAM.RISE_S - 0.05 && q.rig.endingSettleS() === 0, { before: +p0.toFixed(2), after: +prev.toFixed(2), worstFrameDeg: +worst.toFixed(3), waits });
    const far = atSurface(0);
    far.step(120);
    far.rig.beginEndingLift({ face: 0, eyeM: 40, upDeg: 80 });
    far.step(Math.round((ENDING_CAM.RISE_S + 0.5) / FRAME));
    ok('what a place asks for is kept inside the rig\'s own bounds', far.rig.endingLift().upDeg === ENDING_CAM.UP_MAX && far.rig.endingLift().eyeM === ENDING_CAM.EYE_MAX);
  }

  // refused: deep, in the air, while the waterline shot has the lens
  const d = atSurface(0);
  d.st.y = -6; d.step(60);
  ok('a dolphin six metres down is not lifted from', d.rig.beginEndingLift({ face: 0 }) === false && d.rig.endingLift().ended === 'refused:deep');
  const air = atSurface(0);
  air.step(30); air.st.phase = 'air'; air.st.y = 2; air.step(2);
  ok('nor one in the air', air.rig.beginEndingLift({ face: 0 }) === false && air.rig.endingLift().ended === 'refused:air');
  const s = atSurface(0);
  s.step(60);
  s.rig.beginBreachShot({ x: s.st.x, z: s.st.z, yaw: 0, depthM: 3, vy: 7, angle: 1.19, toward: null });
  ok('nor while the waterline shot has the lens', s.rig.breachShot().active && s.rig.beginEndingLift({ face: 0 }) === false && s.rig.endingLift().ended === 'refused:shot');
  // a shot begun during a lift takes the lens (the leap is its own view above the water)
  const o = atSurface(0);
  o.step(60);
  o.rig.beginEndingLift({ face: null });
  o.step(Math.round((ENDING_CAM.RISE_S + 0.2) / FRAME));
  o.rig.beginBreachShot({ x: o.st.x, z: o.st.z, yaw: 0, depthM: 3, vy: 7, angle: 1.19, toward: null });
  o.step(2);
  const sh = o.rig.breachShot();
  ok('a waterline shot begun during a lift has the lens', sh.active && Math.abs(o.cam.position.x - sh.eye.x) < 1e-9 && Math.abs(o.cam.position.y - sh.eye.y) < 1e-9 && o.cam.fov === 50);
}

// ------------------------------------------------------------------ 5. the beat
{
  const log: string[] = [];
  let up = false, settle = 0, refuse = false, lastLook: { eyeM?: number | null; upDeg?: number | null } | null = null;
  const rig: EndingRig = {
    begin(face, look) { if (refuse) { log.push('refused'); return false; } lastLook = look ?? null; log.push(`begin ${face === null ? 'null' : face.toFixed(2)}`); if (!up) { up = true; settle = ENDING_CAM.RISE_S; } else if (face !== null) settle = Math.max(settle, ENDING_CAM.RISE_S); return true; },
    settleS: () => settle,
    end() { log.push('end'); up = false; },
    cancel() { log.push('cancel'); up = false; },
  };
  const beat = new EndingBeat(rig);
  const place = { id: 'stack', x: 0, z: 0, face: Math.PI, eye: 'above' as const };
  const AT = { dolphin: true, surface: true };
  const fr = (o: Partial<EndingFrame>): EndingFrame => ({ dt: FRAME, dolphin: true, x: 0, z: 100, yaw: Math.PI, target: null, cardOpen: false, liftActive: up, ...o });
  const run = (sec: number, o: Partial<EndingFrame>): void => { for (let i = 0; i < Math.round(sec / FRAME); i++) { settle = Math.max(0, settle - FRAME); beat.update(fr(o)); } };

  // ---- an outing that arrives: the way home is laid, the dolphin swims in, the outing ends, the card comes and goes
  beat.onGlide();
  run(1, { z: 60, target: place });
  ok('far from the finishing place nothing happens', beat.phase === 'idle' && log.length === 0);
  run(0.1, { z: ENDING.APPROACH_M - 1, yaw: 0, target: place });
  ok('nor near it but heading away', beat.phase === 'idle' && log.length === 0);
  run(0.1, { z: ENDING.APPROACH_M - 1, target: place });
  ok('near it and heading for it the eye begins to rise, still following the dolphin (no view yet: the player is steering)', beat.phase === 'approach' && log.join() === 'begin null' && beat.holdLeftS() === 0, { log });
  run(2.5, { z: 6, target: place });
  beat.onEnd(place, AT);
  ok('at the ending the view is turned to and the results are asked to wait: the turn that is left, then the hold', beat.phase === 'hold' && log[1] === 'begin 3.14' && Math.abs(beat.holdLeftS() - (ENDING_CAM.RISE_S + ENDING.HOLD_S)) < 0.05 && beat.place === 'stack', { holdLeftS: beat.holdLeftS(), log });
  run(1.0, { z: 6, cardOpen: true });
  ok('the wait counts down in real time, card open and bay held or not', Math.abs(beat.holdLeftS() - (ENDING_CAM.RISE_S + ENDING.HOLD_S - 1.0)) < 0.05);
  run(ENDING_CAM.RISE_S + ENDING.HOLD_S - 1.0 + 0.1, { z: 6, cardOpen: true });
  ok('when the view has been held the results may come, and the eye stays up while they are read', beat.phase === 'shown' && beat.holdLeftS() === 0 && beat.last === 'held' && up);
  run(20, { z: 6, cardOpen: true });
  ok('… however long that is', beat.phase === 'shown' && up);
  run(0.1, { z: 6, cardOpen: false });
  ok('when the results are put away the eye comes back down: for the ending beat only', beat.phase === 'idle' && !up && log[log.length - 1] === 'end', { log });

  // ---- an outing ended by its clock or by Finish, anywhere: the eye rises where it is
  log.length = 0; settle = 0;
  beat.onEnd(null, AT);
  ok('ended away from any finishing place: a lift with no view, and the rise then the hold to wait for', beat.phase === 'hold' && log.join() === 'begin null' && Math.abs(beat.holdLeftS() - (ENDING_CAM.RISE_S + ENDING.HOLD_S)) < 0.05, { holdLeftS: beat.holdLeftS() });
  ok('the results are never asked to wait longer than the cap', beat.holdLeftS() <= ENDING.HOLD_MAX_S);
  run(ENDING.HOLD_MAX_S + 0.1, {});
  run(ENDING.NO_CARD_S + 0.1, {});
  ok('with no card ever shown the beat is over all the same', beat.phase === 'idle' && !up);

  // ---- nothing to show: no wait
  log.length = 0; refuse = true;
  beat.onEnd(place, AT);
  ok('a lift the rig refuses (a leap has the lens, the dolphin is deep) asks no wait of the results', beat.phase === 'idle' && beat.holdLeftS() === 0 && beat.last === 'no-lift');
  refuse = false; log.length = 0;
  beat.onEnd(place, { dolphin: false, surface: true });
  ok('an ending aboard a craft asks no lift and no wait', beat.phase === 'idle' && log.length === 0 && beat.holdLeftS() === 0);
  beat.onEnd(place, { dolphin: true, surface: false });
  ok('nor one deep under the water at a place whose view is above it', beat.phase === 'idle' && log.length === 0 && beat.holdLeftS() === 0);

  // ---- a place that asks for its own eye height and tilt: the rig is told
  log.length = 0; lastLook = null;
  beat.onEnd({ id: 'place:stack', face: 1.57, eye: 'above', eyeM: 2, upDeg: 20 }, AT);
  ok('the view\'s own eye height and tilt are handed to the rig', beat.phase === 'hold' && lastLook !== null && (lastLook as { eyeM: number }).eyeM === 2 && (lastLook as { upDeg: number }).upDeg === 20, { lastLook });
  run(ENDING.HOLD_MAX_S + ENDING.NO_CARD_S + 0.3, {});

  // ---- a place whose view is UNDER the water (the meadow's manatees, the drowned temple): nothing is lifted
  const under = { id: 'place:meadow', x: 0, z: 0, face: Math.PI, eye: lookOf('place:meadow').from };
  ok('a place that does not say from where its view is seen: the four whose own line speaks of what is under the water are known as such, anything else is above', under.eye === 'under' && lookOf('place:bowl').from === 'under' && lookOf('wall').from === 'under' && lookOf('colonnade').from === 'under' && lookOf('place:stack').from === 'above' && lookOf('home').from === 'above' && lookOf('somewhere-new').from === 'above' && lookOf('wall').said === 'stand-in' && lookOf('home').said === 'default');
  {
    // 08's own words for its places (game/08-bay, 2026-12-25): they win over the stand-in
    const stack = lookOf('place:stack', { from: 'above', eyeM: 2, upDeg: 20, why: 'the rock stands 17 m over the water' });
    const meadow = lookOf('place:meadow', { from: 'under', eyeM: -1.2, upDeg: -12 });
    ok('a place that says it (08\'s `finish.look`) is believed: where, the eye\'s height and the tilt', stack.said === 'place' && stack.from === 'above' && stack.eyeM === 2 && stack.upDeg === 20 && meadow.from === 'under' && lookOf('place:meadow', { from: 'above', eyeM: 2, upDeg: 0 }).from === 'above' && lookOf('home', { from: 'sideways' }).said === 'default' && lookOf('x', { from: 'above', eyeM: 'tall' }).eyeM === null);
  }
  log.length = 0;
  beat.onGlide();
  run(1, { z: 10, target: under });
  ok('on the way in to such a place the eye does not rise', beat.phase === 'idle' && log.length === 0);
  beat.onEnd(under, AT);
  ok('at its ending nothing is lifted, and the results are asked to wait the hold all the same: the view is held as it is', beat.phase === 'hold' && log.length === 0 && beat.lifted === false && Math.abs(beat.holdLeftS() - ENDING.HOLD_S) < 0.01 && beat.place === 'place:meadow', { holdLeftS: beat.holdLeftS(), log });
  run(ENDING.HOLD_S + 0.1, { z: 10, cardOpen: true });
  ok('then the results may come', beat.phase === 'shown' && beat.last === 'held' && beat.holdLeftS() === 0);
  run(0.2, { z: 10, cardOpen: false });
  ok('and when they are put away nothing has to come down', beat.phase === 'idle' && log.length === 0);
  beat.onEnd(under, { dolphin: true, surface: false });
  ok('such a view is held from any depth (the dolphin down at the temple)', beat.phase === 'hold' && log.length === 0);
  run(ENDING.HOLD_S + ENDING.NO_CARD_S + 0.3, {});

  // ---- an approach that does not become an ending
  log.length = 0;
  beat.onGlide();
  run(0.1, { z: 20, target: place });
  ok('(an approach)', beat.phase === 'approach');
  run(ENDING.APPROACH_MAX_S + 0.2, { z: 20, target: place });
  ok('an approach that has not ended in time is given up: the eye comes down', beat.phase === 'idle' && !up && beat.last === 'gave-up' && log[log.length - 1] === 'end');
  run(1, { z: 10, target: place });
  ok('… and is not begun again for the same way home', beat.phase === 'idle' && !up);
  beat.onGlide();
  run(0.1, { z: 10, target: place });
  ok('a way home laid again may be approached again', beat.phase === 'approach' && up);
  run(0.1, { z: 10, target: place, dolphin: false });
  ok('a dolphin that dives or leaps on the way in gives the approach up', beat.phase === 'idle' && !up);
  beat.onGlide();
  run(0.1, { z: 10, target: place });
  beat.drop();
  ok('dropped (the dolphin is no longer the player): at once', beat.phase === 'idle' && log[log.length - 1] === 'cancel');

  // ---- a lift lost during the hold (a leap took the lens): the results wait for nothing
  beat.onEnd(null, AT);
  up = false;
  run(0.1, {});
  ok('a lift lost during the hold ends the wait', beat.phase === 'idle' && beat.holdLeftS() === 0);
}

done();
