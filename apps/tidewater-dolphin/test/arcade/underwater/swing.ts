// The camera's figures under their own names, and the swing (Tidewater 19, 2026-12-23).
//
// 1. Until 2026-12-23 the layer published one figure as the camera's "eye" which was the water round the point at
//    which the boom was CUT. It now says three things under three names: `eye` (the eye itself, as the page drew),
//    `near` (its lens's near plane) and `cut` (the point the boom was cut at). Reading only.
// 2. The swing is an experiment, off unless ?deepCam=swing: where stone would cut the boom shorter than 1.6 m the eye
//    is taken round the dolphin, above it or (under a ceiling) below it to a direction that has room. Held here: with it off nothing is changed;
//    with it on nothing is changed where the boom has its room, nor while the pointer has the view; the eye keeps its
//    0.45 m; the direction is eased and comes back.
import { ok, done } from '../_t';
import { Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { makeStage } from './_play';
import { cameraRun } from './_camera';
import { DeepCameraCollision, DEEP_SWING, DEEP_CAM } from '../../../src/arcade/underwater/camera';

const st = await makeStage();
console.log(`# world: ${st.w.name}`);
const r2 = (v: number): number => Math.round(v * 100) / 100;

// ---- 1. three things, three names (the view dragged round at the carved head at thirty frames a second: the play in
// which the cut point came nearest stone)
{
  const a = await cameraRun({ route: 'head', view: '1', fps: 30 });
  ok('the camera at the carved head with the view dragged round: the layer says THREE things under three names: the point the boom was cut at comes close to stone, the eye itself keeps its 0.45 m, and its lens\'s near plane is never in stone',
    a.published.cutM < 0.3 && a.published.eyeM >= 0.43 && a.published.nearM > 0.25 && a.framesNearInStone === 0,
    { cutM: a.published.cutM, eyeM: a.published.eyeM, nearPlaneM: a.published.nearM, theEyeMeasuredHereM: a.eyeStoneM });
  ok('…and the figure it publishes as the eye IS the eye: it agrees with the camera\'s own position against the stone, every frame', a.published.eyeOffFromTheCameraItselfM < 1e-9, { mostTheyDifferM: a.published.eyeOffFromTheCameraItselfM });
}

// ---- 2. the default camera is as it was
{
  const a = await cameraRun({ route: 'tour' }), b = await cameraRun({ route: 'tour', tick: false });
  const c = await cameraRun({ route: 'corner' }), d = await cameraRun({ route: 'corner', tick: false });
  ok('the default camera: telling the collision each frame that a frame has passed (which question is the chase boom\'s) changes no answer: the eye\'s path through the tour and at the wall\'s corner is the same, position for position',
    a.path === b.path && c.path === d.path && a.frames === b.frames, { tour: [a.path, b.path], corner: [c.path, d.path] });
}

// ---- 3. the swing, on the same plays
{
  const col = await cameraRun({ route: 'column' }), colS = await cameraRun({ route: 'column', mode: 'swing' });
  ok('the swing, where the boom is never short (the run at a standing column): it does nothing, and the eye\'s path is the default\'s position for position', colS.swing!.began === 0 && colS.path === col.path && colS.play === col.play, { began: colS.swing!.began, same: colS.path === col.path });
  const drag = await cameraRun({ route: 'tour', view: '1' }), dragS = await cameraRun({ route: 'tour', view: '1', mode: 'swing' });
  ok('the swing with the pointer dragging the view round and round through the tour: it adds nothing to the player\'s own look: no swing begins, and the eye\'s path is the default\'s position for position',
    dragS.swing!.began === 0 && dragS.path === drag.path, { began: dragS.swing!.began, same: dragS.path === drag.path, closeFramingS: [drag.closeS, dragS.closeS] });
  const late = await cameraRun({ route: 'tour', view: 'late', mode: 'swing' });
  ok('…and a drag that begins in the middle of a tour takes the view at once: whatever swing was in use is eased away within a second and a half, and none begins while the drag lasts',
    late.swingFramesWhileDragged <= 90 && late.swingMostDegWhileDragged <= 31, { framesASwingWasStillEasingAway: late.swingFramesWhileDragged, atMostDeg: late.swingMostDegWhileDragged });

  for (const [name, route, body] of [['the wall\'s inside corner by keys (Expert)', 'corner', 'keys'], ['the tour by keys', 'tour', 'keys'], ['the tour by a waist-up body', 'tour', 'point'], ['the climb under the temple\'s roof', 'roof', 'keys'], ['the carved head, three times', 'head', 'keys']] as [string, string, string][]) {
    const a = await cameraRun({ route, body }), b = await cameraRun({ route, body, mode: 'swing' });
    console.log(`# ${name}: close framing ${a.closeS} s → ${b.closeS} s (longest ${a.longestS} → ${b.longestS}); swings ${b.swing!.began}, ${b.swing!.frames} frames, the longest ${b.swing!.longestFrames}; no room ${b.swing!.noRoom} frames; the picture's turn 99th percentile ${a.turnP99DegS} → ${b.turnP99DegS}°/s, frames over 240°/s ${a.framesOver240} → ${b.framesOver240}`);
    ok(`the swing, ${name}: the swim is the same play, and the eye is in against the dolphin (under 1.6 m from its middle) for no longer than without it`,
      b.play === a.play && b.closeS <= a.closeS + 0.051 && b.longestS <= a.longestS + 0.051, { closeFramingS: [a.closeS, b.closeS], longestSpellS: [a.longestS, b.longestS], nearestM: [a.nearestM, b.nearestM] });
    ok('…the eye keeps its water (0.45 m asked of stone; never under 0.43) and the lens\'s near plane is never in stone', b.eyeStoneM >= 0.43 && b.eyeStoneM >= a.eyeStoneM - 0.011 && b.framesNearInStone === 0 && (b.nearPlaneM ?? 1) > 0.25, { eyeM: [a.eyeStoneM, b.eyeStoneM], nearPlaneM: [a.nearPlaneM, b.nearPlaneM] });
    ok('…it does not go from one side straight to the other, no swing is held longer than four seconds, and the picture turns no harder than it does without it',
      b.swing!.reversed === 0 && b.swing!.longestFrames <= 240 && b.turnMaxDegS <= a.turnMaxDegS * 1.15 + 20 && b.turnP99DegS <= a.turnP99DegS * 1.25 + 10 && b.framesOver240 <= a.framesOver240 + 20,
      { reversed: b.swing!.reversed, longestSwingS: r2(b.swing!.longestFrames / 60), turnMostDegS: [a.turnMaxDegS, b.turnMaxDegS], turn99thDegS: [a.turnP99DegS, b.turnP99DegS], framesOver240: [a.framesOver240, b.framesOver240] });
    ok('…and the dolphin is seen as well as without it (stone on the line from the eye, the dolphin off the picture: within a third of a second of the default)', b.sightBlockedS <= a.sightBlockedS + 0.34 && b.offPictureS <= a.offPictureS + 0.34, { stoneOnTheLineS: [a.sightBlockedS, b.sightBlockedS], offThePictureS: [a.offPictureS, b.offPictureS] });
  }
}

// ---- 4. the swing by itself, against a made-up wall: a slab right behind the dolphin that reaches far to one side
{
  const box = { cx: 2.0, cz: -1.2, hx: 2.5, hz: 0.2 };
  let wall = true;
  const solid = (x: number, _y: number, z: number, out: { x: number; y: number; z: number }): number => {
    if (!wall) { out.x = 0; out.y = 1; out.z = 0; return 1e6; }
    const dx = Math.abs(x - box.cx) - box.hx, dz = Math.abs(z - box.cz) - box.hz;
    const ox = Math.max(dx, 0), oz = Math.max(dz, 0), outside = Math.hypot(ox, oz), d = outside > 0 ? outside : Math.max(dx, dz);
    if (outside > 0) { out.x = (ox / outside) * Math.sign(x - box.cx); out.y = 0; out.z = (oz / outside) * Math.sign(z - box.cz); }
    else if (dx > dz) { out.x = Math.sign(x - box.cx); out.y = 0; out.z = 0; } else { out.x = 0; out.y = 0; out.z = Math.sign(z - box.cz); }
    return d;
  };
  const open = { resolve: (_f: Vector3, to: Vector3) => ({ pos: to.clone(), obstructed: false }), clampPoint: (p: Vector3) => p, losClear: () => true };
  const from = new Vector3(0, 0, 0), to = new Vector3(0, 1.1, -4.8), dt = 1 / 60;
  const plain = new DeepCameraCollision(open as never, solid), swing = new DeepCameraCollision(open as never, solid);
  swing.setSwing(true);
  const cutPlain = plain.resolve(from, to).pos.clone();
  const offNow = new DeepCameraCollision(open as never, solid);
  offNow.advance(dt, from);
  const cutTicked = offNow.resolve(from, to).pos;
  ok('a made-up wall right behind the dolphin: with the swing off the boom is cut as it always was (in against the dolphin), ticked or not', cutPlain.distanceTo(from) < 1.0 && cutTicked.distanceTo(cutPlain) === 0, { boomM: r2(cutPlain.distanceTo(from)) });
  // frames with the wall there, then with it gone
  const eye = new Vector3().copy(cutPlain);
  let mostStep = 0, least = Infinity, reached = -1, backAt = -1, lastYaw = 0, flips = 0, lastSign = 0, farthest = 0, afterSame = true;
  for (let i = 0; i < 360; i++) {
    if (i === 180) wall = false;
    swing.advance(dt, from);
    const r = swing.resolve(from, to);
    eye.copy(r.pos); swing.clampPoint(eye);
    const s = swing.swingState(), yaw = (s.roundDeg * Math.PI) / 180;
    mostStep = Math.max(mostStep, Math.abs(yaw - lastYaw));
    const sgn = Math.sign(yaw - lastYaw); if (sgn && lastSign && sgn !== lastSign) flips++; if (sgn) lastSign = sgn;
    lastYaw = yaw;
    if (i < 180) { least = Math.min(least, solid(eye.x, eye.y, eye.z, { x: 0, y: 0, z: 0 })); farthest = Math.max(farthest, Math.abs(s.roundDeg)); if (reached < 0 && r.pos.distanceTo(from) >= DEEP_SWING.SHORT_M) reached = i; }
    else { if (backAt < 0 && !s.on) backAt = i - 180; if (!s.on && (r.pos.x !== to.x || r.pos.y !== to.y || r.pos.z !== to.z)) afterSame = false; }
  }
  ok('…with the swing on the eye is taken round the dolphin to the open side, sixty degrees, and has its 1.6 m of boom within a second; it never comes nearer the wall than the camera\'s 0.45 m',
    farthest > 55 && farthest < 61 && reached >= 0 && reached <= 60 && least >= DEEP_CAM.RADIUS - 1e-6, { roundDeg: r2(farthest), framesUntilTheBoomHadItsRoom: reached, leastWaterToTheWallM: r2(least) });
  ok('…the direction is eased, never stepped: no frame turns it by more than the top rate allows, and it goes out once and comes back once (no flapping)', mostStep <= DEEP_SWING.MAX_RATE * dt + 1e-9 && flips <= 1, { mostInOneFrameDeg: r2((mostStep * 180) / Math.PI), allowedDeg: r2((DEEP_SWING.MAX_RATE * dt * 180) / Math.PI), changesOfDirection: flips });
  ok('…and when the wall is gone the eye is back behind the dolphin within two seconds, after which every answer is the default\'s exactly', backAt > 0 && backAt <= 120 && afterSame && swing.swingStats.began === 1 && swing.swingStats.reversed === 0, { framesUntilBack: backAt, began: swing.swingStats.began });
  // the pointer has the view: nothing begins
  wall = true;
  const held = new DeepCameraCollision(open as never, solid);
  held.setSwing(true);
  let same = true;
  for (let i = 0; i < 60; i++) { held.advance(dt, from, true); const r = held.resolve(from, to); if (r.pos.distanceTo(cutPlain) !== 0) same = false; }
  ok('…while the player\'s own look has the view the swing adds nothing to it: the same wall, the boom cut exactly as by default, for a second', same && held.swingStats.began === 0, { began: held.swingStats.began });
}

// ---- 5. under a made-up ceiling: a slab over and behind the dolphin, which the rising boom runs into. Round it at the
// boom's own height is the same slab, and above is the slab: the room is below
{
  let roof = true;
  const solid = (_x: number, y: number, z: number, out: { x: number; y: number; z: number }): number => {
    if (!roof) { out.x = 0; out.y = 1; out.z = 0; return 1e6; }
    // a slab 0.4 m thick whose underside is 0.75 m over the dolphin, everywhere but a metre ahead of it
    const dy = Math.abs(y - 0.95) - 0.2, dz = z - 1.0;
    const oy = Math.max(dy, 0), oz = Math.max(dz, 0), outside = Math.hypot(oy, oz), d = outside > 0 ? outside : Math.max(dy, dz);
    if (outside > 0) { out.x = 0; out.y = (oy / outside) * Math.sign(y - 0.95); out.z = oz / outside; } else if (dy > dz) { out.x = 0; out.y = Math.sign(y - 0.95); out.z = 0; } else { out.x = 0; out.y = 0; out.z = 1; }
    return d;
  };
  const open = { resolve: (_f: Vector3, to: Vector3) => ({ pos: to.clone(), obstructed: false }), clampPoint: (p: Vector3) => p, losClear: () => true };
  const from = new Vector3(0, 0, 0), to = new Vector3(0, 1.1, -4.8), dt = 1 / 60;
  const plain = new DeepCameraCollision(open as never, solid), swing = new DeepCameraCollision(open as never, solid);
  swing.setSwing(true);
  const cut = plain.resolve(from, to).pos.distanceTo(from);
  const eye = new Vector3();
  let least = Infinity, reached = -1, lowest = 0, roundMost = 0, mostStep = 0, lastLift = 0, backAt = -1;
  for (let i = 0; i < 300; i++) {
    if (i === 150) roof = false;
    swing.advance(dt, from);
    const r = swing.resolve(from, to);
    eye.copy(r.pos); swing.clampPoint(eye);
    const s = swing.swingState(), lift = (s.upDeg * Math.PI) / 180;
    mostStep = Math.max(mostStep, Math.abs(lift - lastLift)); lastLift = lift;
    if (i < 150) { least = Math.min(least, solid(eye.x, eye.y, eye.z, { x: 0, y: 0, z: 0 })); lowest = Math.min(lowest, s.upDeg); roundMost = Math.max(roundMost, Math.abs(s.roundDeg)); if (reached < 0 && r.pos.distanceTo(from) >= DEEP_SWING.SHORT_M) reached = i; }
    else if (backAt < 0 && !s.on) backAt = i - 150;
  }
  ok('a made-up ceiling over and behind the dolphin: by default the rising boom is cut in against the dolphin; with the swing the eye is LOWERED to level behind it (not taken round: the slab is there too), has its 1.6 m within a second, keeps the camera\'s 0.45 m from the slab, and is back when the slab is gone',
    cut < 1.6 && reached >= 0 && reached <= 60 && lowest < -8 && lowest > -20 && roundMost < 1 && least >= DEEP_CAM.RADIUS - 1e-6 && backAt > 0 && backAt <= 120 && mostStep <= DEEP_SWING.MAX_RATE * dt + 1e-9 && swing.swingStats.began === 1,
    { boomByDefaultM: r2(cut), loweredByDeg: r2(-lowest), roundDeg: r2(roundMost), framesUntilTheBoomHadItsRoom: reached, leastWaterToTheSlabM: r2(least), framesUntilBack: backAt });
}
done();
