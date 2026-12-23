// The flight camera (src/arcade/flight/camera.ts), without a screen.
//   npx tsx test/arcade/flight/camera.ts
// The properties checked are the ones the research names for a War Thunder-like aircraft camera
// (DR-WT-03): the view follows the aim and orbits the aircraft; the horizon is stabilised with a
// share of her bank; nothing flips over the top; free look leaves the aim alone and springs back;
// look back; zoom; a cockpit view; eased changes of view; inertia; collision; and the same motion
// at 30, 60 and 120 frames a second.
import { ok, done } from '../_t';
import { FlightCamera, CAMERA, project, camQuat, type CamInput, type CamPose } from '../../../src/arcade/flight/camera';
import { v3, quat, qFromHPB, rot, rotAbout, dot, DEG, type V3 } from '../../../src/arcade/flight/vec';

const r2 = (x: number): number => Math.round(x * 100) / 100;
const input = (): CamInput => ({
  dt: 1 / 60, view: 'chase', pos: v3(0, 300, 0), vel: v3(0, 0, 80), q: quat(), bank: 0, span: 9.14, aim: v3(0, 0, 1), eye: v3(0, 301, 0.5), lookUp: 0,
  freeLook: false, lookBack: false, zoom: false, lookDx: 0, lookDy: 0, engine: 0, buffet: 0, jolt: 0, shake: 0, cockpitRoll: 1, waterH: 0, ground: () => -50,
});
const aimAt = (I: CamInput, psi: number, elev: number): void => { const c = Math.cos(elev); I.aim = v3(Math.sin(psi) * c, Math.sin(elev), Math.cos(psi) * c); };
const run = (cam: FlightCamera, I: CamInput, seconds: number, each?: (t: number) => void): CamPose => {
  let o = cam.out; const n = Math.round(seconds / I.dt);
  for (let i = 0; i < n; i++) { each?.(i * I.dt); I.pos.x += I.vel.x * I.dt; I.pos.y += I.vel.y * I.dt; I.pos.z += I.vel.z * I.dt; I.eye.x = I.pos.x; I.eye.y = I.pos.y + 1; I.eye.z = I.pos.z; o = cam.update(I); I.lookDx = I.lookDy = 0; I.jolt = 0; }
  return o;
};
const rollOf = (o: CamPose): number => Math.asin(Math.max(-1, Math.min(1, o.right.y))) / DEG; // the camera's right wing above the horizon
const sp = { x: 0, y: 0, front: true };
const toward = (o: CamPose, p: V3): V3 => { const d = v3(p.x - o.pos.x, p.y - o.pos.y, p.z - o.pos.z); const l = Math.hypot(d.x, d.y, d.z); return v3(d.x / l, d.y / l, d.z / l); };

// ---- settled behind her: the aim near the centre, the aircraft below it, the horizon level
{
  const cam = new FlightCamera(), I = input();
  const o = run(cam, I, 2);
  const a = { ...project(o, I.aim!, 16 / 9, sp) }, p = { ...project(o, toward(o, I.pos), 16 / 9, sp) };
  const dist = Math.hypot(o.pos.x - I.pos.x, o.pos.y - I.pos.y, o.pos.z - I.pos.z);
  ok('settled: the aim is drawn just above the centre, the aircraft below it, behind her at the distance set (in spans), horizon level',
    Math.abs(a.x) < 0.01 && a.y > 0.01 && a.y < 0.12 && p.y < -0.12 && p.y > -0.5 && Math.abs(p.x) < 0.01 && Math.abs(dist / I.span - CAMERA.dist) < 0.15 && Math.abs(rollOf(o)) < 0.1 && o.pos.z < I.pos.z,
    { aimY: r2(a.y), aircraftY: r2(p.y), spans: r2(dist / I.span), fov: o.fov });
  // (Lekan, 2026-12-09, looking at the first stills at 2.4 spans: "the plane needs to be closer to the camera like War
  // Thunder". At 1.5 spans her wings take about a third of the picture's width, and the ring is clear of her fin)
  const tipL = { ...project(o, toward(o, v3(I.pos.x - I.span / 2, I.pos.y, I.pos.z)), 16 / 9, sp) }, tipR = { ...project(o, toward(o, v3(I.pos.x + I.span / 2, I.pos.y, I.pos.z)), 16 / 9, sp) };
  const fin = { ...project(o, toward(o, v3(I.pos.x, I.pos.y + 0.17 * I.span, I.pos.z - 0.45 * I.span)), 16 / 9, sp) };
  const wide = Math.abs(tipL.x - tipR.x) / 2;
  ok('her wings take about a third of the width of the picture (close, as War Thunder has her), and the aim is clear above her fin', wide > 0.3 && wide < 0.42 && a.y - fin.y > 0.04, { shareOfWidth: r2(wide), aimAboveFin: r2(a.y - fin.y) });
  // the distance is the player's to set
  const far = new FlightCamera(); far.T.dist = 2.4; const of = run(far, input(), 2);
  ok('set further back in the sheet she is smaller', Math.abs(Math.hypot(of.pos.y - 300, of.pos.z - 80 * 2) / 9.14 - 2.4) < 0.15, { spans: r2(Math.hypot(of.pos.y - 300, of.pos.z - 80 * 2) / 9.14) });
}

// ---- any shape of picture: the marks are directions, so the aim sits in the same place across a wide screen and a tall one
{
  const cam = new FlightCamera(), I = input();
  const o = run(cam, I, 2);
  const at = (aspect: number): { x: number; y: number } => { const m = project(o, I.aim!, aspect, sp); return { x: m.x, y: m.y }; };
  const wide = at(21 / 9), std = at(16 / 9), tall = at(4 / 3);
  // a direction 20 degrees to the right: further from the centre, in screen terms, the narrower the picture
  const side = v3(Math.sin(-20 * DEG), 0, Math.cos(-20 * DEG));
  const sx = (aspect: number): number => project(o, side, aspect, sp).x;
  ok('at 21:9, 16:9 and 4:3 the aim is drawn at the same height and on the centre line, and a direction off to the side is placed by its angle (nearer the edge on a narrower picture)',
    Math.abs(wide.y - std.y) < 1e-9 && Math.abs(tall.y - std.y) < 1e-9 && Math.abs(wide.x) < 0.01 && Math.abs(tall.x) < 0.01 && sx(21 / 9) < sx(16 / 9) && sx(16 / 9) < sx(4 / 3) && sx(4 / 3) < 1, { aimY: r2(std.y), side: [r2(sx(21 / 9)), r2(sx(16 / 9)), r2(sx(4 / 3))] });
}

// ---- the view follows the AIM, not the nose: swing the aim and the camera orbits the aircraft
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 1);
  aimAt(I, -90 * DEG, 0); // the aim swung to the right; she has not turned yet
  const o = run(cam, I, 0.5);
  const a = project(o, I.aim!, 16 / 9, sp);
  const nose = v3(); rot(nose, I.q, v3(0, 0, 1));
  ok('the aim swung 90 degrees right: half a second later the view is along the aim (she is seen from her left side, still pointing where she was)',
    Math.abs(a.x) < 0.03 && dot(o.fwd, nose) < 0.1 && o.pos.x > I.pos.x + 10, { aimX: r2(a.x), viewAlongNose: r2(dot(o.fwd, nose)), camLeftOfHerM: r2(o.pos.x - I.pos.x) });
  const n = { ...project(o, nose, 16 / 9, sp) };
  ok('her nose is then far from the aim on the screen: two marks, two directions', !n.front || Math.abs(n.x) > 0.9, { nose: { x: r2(n.x), front: n.front } });
}

// ---- the horizon: level, with a share of her bank
{
  const cam = new FlightCamera(), I = input();
  I.bank = 60 * DEG; qFromHPB(I.q, 0, 0, 60 * DEG);
  const lean = -rollOf(run(cam, I, 2));
  const want = CAMERA.roll * Math.sin(60 * DEG) * 90;
  cam.T.roll = 0; const flat = rollOf(run(cam, I, 2)); cam.T.roll = CAMERA.roll;
  I.bank = 180 * DEG; qFromHPB(I.q, 0, 0, 180 * DEG);
  const inv = rollOf(run(cam, I, 2));
  ok('banked 60 degrees: the picture leans a little the same way (the share set), and not at all with the share at zero; on her back it is level again',
    Math.abs(lean - want) < 0.5 && Math.abs(flat) < 0.1 && Math.abs(inv) < 0.3, { leanDeg: r2(lean), wantDeg: r2(want), flatDeg: r2(flat), invertedDeg: r2(inv) });
}

// ---- over the top: the aim carried round a vertical circle; the picture never flips
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 1);
  let worst = 0, prevUp = { ...cam.out.up }, prevF = { ...cam.out.fwd }, upsideDown = false;
  run(cam, I, 12, (t) => {
    const ang = Math.min(t * 30 * DEG, 360 * DEG);
    I.aim = v3(0, Math.sin(ang), Math.cos(ang));
    const o = cam.out;
    worst = Math.max(worst, Math.acos(Math.min(1, dot(o.up, prevUp))) / DEG, Math.acos(Math.min(1, dot(o.fwd, prevF))) / DEG);
    prevUp = { ...o.up }; prevF = { ...o.fwd };
    if (o.up.y < -0.5) upsideDown = true;
  });
  const o = run(cam, I, 2);
  ok('the aim carried right round a loop: no frame turns the picture more than a few degrees (nothing flips at the top), and it ends level', worst < 6 && Math.abs(rollOf(o)) < 0.5 && o.up.y > 0.99 && o.fwd.z > 0.99, { worstStepDeg: r2(worst), endRollDeg: r2(rollOf(o)), passedInverted: upsideDown });
}

// ---- the hand and the picture agree all the way round: the mouse pushed steadily away from the player carries the
// aim up, over the top and down the far side (a loop), because the picture is not turned upright under a moving hand
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 1);
  const aim = v3(0, 0, 1); I.aim = aim; I.aimIdle = 0;
  let turned = 0, passedTop = false, worst = 0, prevUp = { ...cam.out.up };
  run(cam, I, 12, () => {
    const before = { ...aim };
    rotAbout(aim, aim, cam.frame().right, 0.5 * DEG); // what controls.ts does with a mouse moved up
    turned += Math.acos(Math.min(1, dot(before, aim))) / DEG;
    if (aim.y > 0.98) passedTop = true;
    worst = Math.max(worst, Math.acos(Math.min(1, dot(cam.out.up, prevUp))) / DEG); prevUp = { ...cam.out.up };
  });
  const round = { x: r2(aim.x), y: r2(aim.y), z: r2(aim.z) };
  ok('the mouse pushed steadily up takes the aim once right round the vertical circle (not back and forth at the top), with no flip of the picture', passedTop && Math.abs(turned - 360) < 1 && aim.z > 0.99 && Math.abs(aim.y) < 0.05 && worst < 6, { turnedDeg: r2(turned), aimEnds: round, worstStepDeg: r2(worst) });
  // stopped at the top, on her back: the hand is still, so the picture comes upright (an Immelmann)
  const cam2 = new FlightCamera(), J = input();
  run(cam2, J, 1);
  const aim2 = v3(0, 0, 1); J.aim = aim2; J.aimIdle = 0;
  run(cam2, J, 5, () => { rotAbout(aim2, aim2, cam2.frame().right, 0.6 * DEG); }); // 180 degrees: up and over, onto the opposite heading
  const inverted = cam2.out.up.y;
  J.aimIdle = 1; const o = run(cam2, J, 1.5);
  ok('stopped half way round (heading back the way she came): while the hand moved the picture was upside down; left alone it comes upright', inverted < -0.8 && o.up.y > 0.99 && aim2.z < -0.99, { upWhileMoving: r2(inverted), upAfter: r2(o.up.y) });
}

// ---- free look, look back
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 1);
  I.freeLook = true; I.lookDx = 90 * DEG;
  const o = run(cam, I, 0.5);
  const side = { fx: o.fwd.x, fz: o.fwd.z };
  ok('free look turned 90 degrees right: the view is to her right, from her left', side.fx < -0.95 && Math.abs(side.fz) < 0.2 && o.pos.x > I.pos.x + 10, side);
  I.lookDy = 200 * DEG; const up = run(cam, I, 0.5);
  ok('free look stops short of straight up and down', up.fwd.y < Math.sin((CAMERA.lookUp + 2) * DEG) && up.fwd.y > 0.9, { y: r2(up.fwd.y) });
  I.freeLook = false;
  const back = run(cam, I, 1);
  ok('let go, the view springs back to the aim within a second', dot(back.fwd, I.aim!) > 0.999, { along: dot(back.fwd, I.aim!) });
  I.lookBack = true; const rear = run(cam, I, 1);
  ok('look back: the view is astern, the camera ahead of her', rear.fwd.z < -0.99 && rear.pos.z > I.pos.z, { z: r2(rear.fwd.z) });
  I.lookBack = false; run(cam, I, 1);
}

// ---- zoom: closer and narrower, eased
{
  const cam = new FlightCamera(), I = input();
  const o = run(cam, I, 1); const d0 = Math.hypot(o.pos.x - I.pos.x, o.pos.y - I.pos.y, o.pos.z - I.pos.z), f0 = o.fov;
  I.zoom = true; const mid = { ...run(cam, I, 0.1) }.fov; const z = run(cam, I, 1);
  const d1 = Math.hypot(z.pos.x - I.pos.x, z.pos.y - I.pos.y, z.pos.z - I.pos.z);
  ok('zoom narrows the view and closes in, over a moment and not in a jump', f0 === CAMERA.fov && Math.abs(z.fov - CAMERA.fovZoom) < 0.2 && mid < f0 - 3 && mid > CAMERA.fovZoom + 3 && Math.abs(d1 / d0 - CAMERA.zoomK) < 0.03, { fov: [f0, r2(mid), r2(z.fov)], closer: r2(d1 / d0) });
}

// ---- the cockpit, and the change to it
{
  const cam = new FlightCamera(), I = input();
  I.bank = 40 * DEG; qFromHPB(I.q, 0, 0, 40 * DEG);
  run(cam, I, 1);
  I.view = 'cockpit';
  let jump = 0, prev = { ...cam.out.pos }, prevAt = { ...I.pos };
  run(cam, I, 1, () => { const o = cam.out; jump = Math.max(jump, Math.hypot(o.pos.x - prev.x - (I.pos.x - prevAt.x), o.pos.y - prev.y - (I.pos.y - prevAt.y), o.pos.z - prev.z - (I.pos.z - prevAt.z))); prev = { ...o.pos }; prevAt = { ...I.pos }; });
  const o = cam.out;
  ok('cockpit view: at the pilot\'s eyes, looking along her nose, banked with her; the change from outside is eased (no jump)',
    Math.hypot(o.pos.x - I.eye.x, o.pos.y - I.eye.y, o.pos.z - I.eye.z) < 0.1 && o.fwd.z > 0.99 && Math.abs(-rollOf(o) - 40) < 0.5 && jump < 1.6, { rollDeg: r2(-rollOf(o)), biggestStepM: r2(jump), fov: o.fov });
  I.cockpitRoll = 0; const lvl = run(cam, I, 0.5);
  ok('with "cockpit banks with her" off the horizon stays level (as a body flies it)', Math.abs(rollOf(lvl)) < 0.2, { rollDeg: r2(rollOf(lvl)) });
}

// ---- inertia: she moves in the frame when she accelerates, by no more than the limit, and settles back
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 2);
  const centre = { ...project(cam.out, toward(cam.out, I.pos), 16 / 9, sp) };
  let far = 0;
  run(cam, I, 1.5, () => { I.vel.y += 40 * I.dt; const p = project(cam.out, toward(cam.out, I.pos), 16 / 9, sp); far = Math.max(far, p.y - centre.y); }); // four g upward
  run(cam, I, 3);
  const settled = project(cam.out, toward(cam.out, I.pos), 16 / 9, sp).y - centre.y;
  ok('pulling four g she rides up in the frame, bounded; flying straight again she settles back to where she was', far > 0.03 && far < 0.4 && Math.abs(settled) < 0.01, { rodeUp: r2(far), settled: r2(settled) });
}

// ---- the sea and the ground
{
  const cam = new FlightCamera(), I = input();
  I.pos = v3(0, 1.5, 0); I.vel = v3(0, 0, 30);
  const o = run(cam, I, 1);
  ok('low over the water the camera stays above the sea', o.pos.y >= I.waterH + 0.6 - 1e-9, { y: r2(o.pos.y) });
  // a cliff behind her: the boom is drawn in at once, and let out again when it is clear
  const cam2 = new FlightCamera(), J = input();
  J.pos = v3(0, 40, 0); J.vel = v3(0, 0, 0);
  run(cam2, J, 1); const open = Math.hypot(cam2.out.pos.z - J.pos.z, cam2.out.pos.y - J.pos.y);
  J.ground = (_x, z) => (z < -8 ? 200 : -50);
  run(cam2, J, 0.1); const tight = Math.hypot(cam2.out.pos.z - J.pos.z, cam2.out.pos.y - J.pos.y);
  const clearOfRock = cam2.out.pos.z > -8;
  J.ground = () => -50; run(cam2, J, 0.2); const part = Math.hypot(cam2.out.pos.z - J.pos.z, cam2.out.pos.y - J.pos.y); run(cam2, J, 3); const again = Math.hypot(cam2.out.pos.z - J.pos.z, cam2.out.pos.y - J.pos.y);
  ok('rock behind her: the camera is drawn in at once to stay out of it, and let out again gradually when it is clear', clearOfRock && tight < 0.56 * open && part < 0.8 * open && Math.abs(again - open) < 0.5, { openM: r2(open), tightM: r2(tight), after02s: r2(part), again: r2(again) });
}

// ---- the open sea: the height under the camera is read late, and the sea rises faster than a fixed clearance allows
{
  // (a swell a metre and a half either way every three and a half seconds, read a quarter of a second late at thirty
  // frames a second: the box's figures, and 03's finding of 2026-12-09. She sits low enough that only the sea holds the camera up)
  const sea = (t: number): number => 1.5 * Math.sin((2 * Math.PI * t) / 3.5);
  const cam = new FlightCamera(), I = input(); I.dt = 1 / 30; I.shake = 0;
  I.pos = v3(0, -6, 0); I.vel = v3(0, 0, 0);
  let least = 9, plain = 9, most = 0;
  for (let i = 1; i <= 30 * 21; i++) {
    const t = i / 30;
    I.waterH = sea(t - 0.25);
    const o = cam.update(I);
    if (t > 1) { least = Math.min(least, o.pos.y - sea(t)); most = Math.max(most, o.pos.y - sea(t)); plain = Math.min(plain, I.waterH + CAMERA.seaClear - sea(t)); }
  }
  ok('a swell read a quarter of a second late: a fixed clearance above the last reading goes under; the camera does not', plain < 0 && least > 0.3 && most < 4.2, { fixedRuleLeastM: r2(plain), cameraLeastM: r2(least), cameraMostM: r2(most) });
  // the swell stops: what was kept clear of comes down again, to the plain clearance over flat water
  I.waterH = 0; let y = 0; for (let i = 0; i < 30 * 8; i++) y = cam.update(I).pos.y;
  ok('in flat water again the camera is back at its plain clearance within a few seconds', Math.abs(y - CAMERA.seaClear) < 0.01, { y: r2(y) });
}

// ---- the same motion at any frame rate
{
  // (she flies an exact circle: position, velocity and acceleration are given, not stepped, so the only thing that differs is the frame rate)
  const fly = (fps: number): { o: CamPose; q: ReturnType<typeof camQuat> } => {
    const cam = new FlightCamera(), I = input(); I.dt = 1 / fps; I.shake = 0; I.acc = v3();
    const w = 0.35, R = 80 / w, n = Math.round(10 * fps);
    for (let i = 1; i <= n; i++) {
      const t = i / fps;
      aimAt(I, -Math.min(t, 6) * 20 * DEG, 10 * DEG * Math.sin(t)); // the aim swept round and nodding
      I.pos.x = R * (Math.cos(w * t) - 1); I.pos.y = 300; I.pos.z = R * Math.sin(w * t); // she comes round after it
      I.vel.x = -Math.sin(w * t) * 80; I.vel.z = Math.cos(w * t) * 80;
      I.acc!.x = -w * 80 * Math.cos(w * t); I.acc!.z = -w * 80 * Math.sin(w * t);
      I.bank = 50 * DEG * Math.sin(t * 0.5); qFromHPB(I.q, -t * w, 0, I.bank);
      I.zoom = t > 4 && t < 6; I.freeLook = t > 7 && t < 8; I.lookDx = I.freeLook ? 60 * DEG * I.dt : 0;
      cam.update(I);
    }
    const o = cam.out; return { o: { pos: { ...o.pos }, right: { ...o.right }, up: { ...o.up }, fwd: { ...o.fwd }, fov: o.fov }, q: { ...camQuat(o) } };
  };
  const a = fly(30), b = fly(60), c = fly(120);
  const ang = (x: CamPose, y: CamPose): number => Math.acos(Math.min(1, dot(x.fwd, y.fwd))) / DEG;
  const gap = (x: CamPose, y: CamPose): number => Math.hypot(x.pos.x - y.pos.x, x.pos.y - y.pos.y, x.pos.z - y.pos.z);
  ok('ten seconds of the same flying at 30, 60 and 120 frames a second end with the camera in the same place (30 against 120: within 6 cm; 60 against 120: within 2 cm), looking the same way (within a quarter of a degree)',
    ang(a.o, c.o) < 0.25 && ang(b.o, c.o) < 0.25 && gap(a.o, c.o) < 0.06 && gap(b.o, c.o) < 0.02, { deg30v120: r2(ang(a.o, c.o)), deg60v120: r2(ang(b.o, c.o)), m30v120: r2(gap(a.o, c.o)), m60v120: r2(gap(b.o, c.o)) });
}

// ---- shake comes only from what is happening to her
{
  const cam = new FlightCamera(), I = input(); I.shake = 1;
  let still = 0, prev = { ...run(cam, I, 1).fwd };
  run(cam, I, 1, () => { still = Math.max(still, Math.acos(Math.min(1, dot(cam.out.fwd, prev))) / DEG); prev = { ...cam.out.fwd }; });
  I.buffet = 1; let shaken = 0;
  run(cam, I, 1, () => { shaken = Math.max(shaken, Math.acos(Math.min(1, dot(cam.out.fwd, prev))) / DEG); prev = { ...cam.out.fwd }; });
  I.buffet = 0; I.shake = 0; I.engine = 1; I.jolt = 1; let off = 0; prev = { ...cam.update(I).fwd };
  run(cam, I, 0.5, () => { I.buffet = 1; off = Math.max(off, Math.acos(Math.min(1, dot(cam.out.fwd, prev))) / DEG); prev = { ...cam.out.fwd }; });
  ok('no engine, no buffet, no jolt: the picture is still (speed alone shakes nothing); buffet shakes it; with shake set to zero nothing does', still < 1e-6 && shaken > 0.05 && shaken < 1.5 && off < 1e-6, { stillDeg: still, buffetStepDeg: r2(shaken), offDeg: off });
}


// ==================================================================== the follow-up of 2026-12-20
import { keepInFrame, OUTLINE } from '../../../src/arcade/flight/camera';
const outline = (o: CamPose, pos: V3, q: ReturnType<typeof quat>, span: number, aspect = 16 / 9): { lo: number; hi: number; left: number; right: number; off: number } => {
  let lo = 9, hi = -9, left = 9, right = -9, off = 0; const t = Math.tan((o.fov * DEG) / 2);
  for (const p of OUTLINE) { const w = rot(v3(), q, v3(p.x * span, p.y * span, p.z * span)); const d = v3(pos.x + w.x - o.pos.x, pos.y + w.y - o.pos.y, pos.z + w.z - o.pos.z); const z = dot(d, o.fwd); if (z < 0.05) { off++; continue; } const x = dot(d, o.right) / z / (t * aspect), y = dot(d, o.up) / z / t; lo = Math.min(lo, y); hi = Math.max(hi, y); left = Math.min(left, x); right = Math.max(right, x); if (Math.abs(x) > 1 || Math.abs(y) > 1) off++; }
  return { lo, hi, left, right, off };
};

// ---- the take-off that was traced: on the water, the ring lifted 32 degrees; the camera wants to be under the sea
{
  const fly = (keep: boolean): { off: number; lo: number; aimY: number; lifted: number; turned: number } => {
    const cam = new FlightCamera(), I = input();
    I.pos = v3(0, 0.6, 0); I.vel = v3(0, 0, 38); I.q = qFromHPB(quat(), 0, 9 * DEG, 0); I.span = 9.74; I.waterH = 0;
    run(cam, I, 1); aimAt(I, 0, 32 * DEG);
    let turned = 0, o = cam.out;
    for (let i = 0; i < 120; i++) { I.pos.z += I.vel.z * I.dt; o = cam.update(I); if (keep) turned = keepInFrame(o, 16 / 9, I.pos, I.q, I.span, Math.min(1, cam.lifted / 0.6)); }
    const b = outline(o, I.pos, I.q, I.span), a = { ...project(o, I.aim!, 16 / 9, sp) };
    return { off: b.off, lo: b.lo, aimY: a.y, lifted: cam.lifted, turned: turned / DEG };
  };
  const before = fly(false), after = fly(true);
  ok('the ring lifted 32 degrees on the water: the sea\'s floor lifts the camera metres off its boom, and left looking along the ring it has her wholly off the bottom of the picture',
    before.lifted > 4 && before.off >= 6 && before.lo < -1.2, { liftedM: r2(before.lifted), pointsOff: before.off, lowestEdge: r2(before.lo) });
  ok('with the view turned after her by just enough: every point of her outline is on the picture, her lowest edge inside it, and the ring is still on the picture above her',
    after.off === 0 && after.lo > -0.96 && after.lo < -0.75 && after.aimY > 0 && after.aimY < 1, { pointsOff: after.off, lowestEdge: r2(after.lo), ringY: r2(after.aimY), viewTurnedDeg: r2(after.turned) });
}
{
  // in ordinary flight the camera is where its boom put it: nothing is turned, whatever she does (her framing is as it was)
  const cam = new FlightCamera(), I = input(); I.q = qFromHPB(quat(), 0, 0, 85 * DEG); I.bank = 85 * DEG;
  const o = run(cam, I, 2), was = { ...o.fwd };
  const before = outline(o, I.pos, I.q, I.span);
  const t0 = keepInFrame(o, 16 / 9, I.pos, I.q, I.span, Math.min(1, cam.lifted / 0.6)), after = outline(o, I.pos, I.q, I.span);
  ok('at height, banked on her side: the camera is where its boom put it, and the view is turned by under two degrees, only to keep a wing tip from the picture\'s very edge',
    cam.lifted === 0 && t0 / DEG < 2 && after.off === 0 && after.lo > -0.996 && Math.acos(Math.min(1, dot(o.fwd, was))) / DEG < 2, { turnedDeg: r2(t0 / DEG), lowestEdgeBefore: r2(before.lo), lowestEdgeAfter: r2(after.lo) });
  // and level at height nothing is turned at all: her framing is exactly what it was
  const cL = new FlightCamera(), L = input(); const oL = run(cL, L, 2), wasL = { ...oL.fwd };
  ok('level at height: the view is not turned at all', keepInFrame(oL, 16 / 9, L.pos, L.q, L.span, 0) === 0 && oL.fwd.x === wasL.x && oL.fwd.y === wasL.y && oL.fwd.z === wasL.z);
  // and the turn has no corner where it begins: her outline pushed steadily down the picture
  const J = input(); const c2 = new FlightCamera(); const p = run(c2, J, 1); let worst = 0, last = 0, lastLo = 0;
  for (let i = 0; i <= 200; i++) { const q = { ...p, pos: { ...p.pos }, fwd: { ...p.fwd }, up: { ...p.up }, right: { ...p.right } }; rotAbout(q.fwd, q.fwd, q.right, i * 0.1 * DEG); rotAbout(q.up, q.up, q.right, i * 0.1 * DEG); const turn = keepInFrame(q, 16 / 9, J.pos, J.q, J.span, 1); const lo = outline(q, J.pos, J.q, J.span).lo; if (i > 0) worst = Math.max(worst, Math.abs(turn - last) / DEG); last = turn; lastLo = lo; }
  ok('as her outline is carried down the picture a tenth of a degree at a time, the turn after her grows by no more than a tenth of a degree a step (no jump where it begins), and she ends inside the picture', worst <= 0.1001 && lastLo > -0.96, { largestChangeDeg: r2(worst), lowestEdgeAtTheEnd: r2(lastLo) });
}

// ---- the sea's floor: a new reading of the sea is a step; the camera standing on its floor must not take it whole
{
  const ride = (floor: boolean): { worst: number; least: number } => {
    const cam = new FlightCamera(), I = input(); cam.polish.floor = floor;
    I.pos = v3(0, 0.6, 0); I.vel = v3(0, 0, 38); I.waterH = -0.26; aimAt(I, 0, 30 * DEG);
    run(cam, I, 1.5);
    let worst = 0, least = 9, last = cam.out.pos.y;
    for (let i = 0; i < 60; i++) { if (i === 10) I.waterH = 0.21; I.pos.z += I.vel.z * I.dt; const o = cam.update(I); worst = Math.max(worst, Math.abs(o.pos.y - last)); last = o.pos.y; least = Math.min(least, o.pos.y - I.waterH); }
    return { worst, least };
  };
  const before = ride(false), after = ride(true);
  ok('on its floor over the sea, a reading 47 cm higher: copied, the camera steps over half a metre in one frame (0.65 m was traced on a take-off run)', before.worst > 0.45, { stepM: r2(before.worst) });
  ok('followed instead: no frame moves the camera more than 15 cm, and it is never nearer the sea last read than its least clearance', after.worst < 0.15 && after.least >= CAMERA.seaLeast - 1e-9, { largestStepM: r2(after.worst), leastClearM: r2(after.least) });
}

// ---- free look: from where the view is, all the way round, back the short way; a change of view in mid orbit
{
  const cam = new FlightCamera(), I = input();
  run(cam, I, 1);
  const yaw = (): number => cam.lookNow.yaw / DEG;
  // an orbit of 240 degrees in two seconds
  I.freeLook = true; run(cam, I, 2, () => { I.lookDx = 120 * DEG * I.dt; }); I.lookDx = 0; run(cam, I, 0.3);
  ok('held, the view goes on round past dead astern (it used to stop at a half turn)', Math.abs(yaw() - 240) < 1, { yawDeg: r2(yaw()) });
  const aimWas = { ...I.aim! };
  // let go: back the short way (120 degrees, not 240), never faster than a far view is allowed
  // (measured on the view itself: the angle is renamed by a whole turn when the key is let go, the view is not moved by it)
  I.freeLook = false; let travelled = 0, fastest = 0; let was = { ...cam.out.fwd };
  run(cam, I, 1.5, () => { const o = cam.out, a = Math.acos(Math.max(-1, Math.min(1, dot(o.fwd, was)))); travelled += a; fastest = Math.max(fastest, a / I.dt / DEG); was = { ...o.fwd }; });
  ok('let go, the view comes back the short way round (120 degrees of travel, not 240) and arrives', travelled / DEG < 125 && travelled / DEG > 115 && Math.abs(yaw()) < 0.05, { travelledDeg: r2(travelled / DEG), fastestDegPerS: Math.round(fastest), endYawDeg: r2(yaw()) });
  ok('free look never moved the aim', I.aim!.x === aimWas.x && I.aim!.y === aimWas.y && I.aim!.z === aimWas.z);
  // pressed again while it is still coming back: it goes on from where it is
  I.freeLook = true; run(cam, I, 0.5, () => { I.lookDx = 140 * DEG * I.dt; }); I.lookDx = 0;
  I.freeLook = false; run(cam, I, 0.1); const mid = yaw();
  I.freeLook = true; let jump = 0, prev = cam.lookNow.yaw; run(cam, I, 0.1, () => { jump = Math.max(jump, Math.abs(cam.lookNow.yaw - prev) / DEG); prev = cam.lookNow.yaw; });
  ok('pressed again a tenth of a second into the return: the view stays where it had got to (it used to whip to dead ahead)', mid > 15 && Math.abs(yaw() - mid) < 1.5 && jump < 1.5, { yawAtPressDeg: r2(mid), yawAfterDeg: r2(yaw()), largestFrameDeg: r2(jump) });
  // the old way, for the record of what was wrong
  const old = new FlightCamera(), K = input(); old.polish.look = false; run(old, K, 1);
  K.freeLook = true; run(old, K, 0.5, () => { K.lookDx = 140 * DEG * K.dt; }); K.lookDx = 0; K.freeLook = false; run(old, K, 0.1); const oldMid = old.lookNow.yaw / DEG;
  K.freeLook = true; run(old, K, 0.1);
  ok('(as it was: the same second press threw the view most of the way back to dead ahead in a tenth of a second)', oldMid > 15 && old.lookNow.yaw / DEG < 0.35 * oldMid, { yawAtPressDeg: r2(oldMid), yawAfterDeg: r2(old.lookNow.yaw / DEG) });
}
{
  // V in the middle of an orbit, with the two views facing nearly opposite ways: every frame has a whole frame of reference
  const cam = new FlightCamera(), I = input(); run(cam, I, 1);
  I.freeLook = true; run(cam, I, 1, () => { I.lookDx = 175 * DEG * I.dt; }); I.lookDx = 0;
  I.view = 'cockpit'; let bad = 0, worst = 0, prev = { ...cam.out.fwd };
  run(cam, I, 0.6, () => { const o = cam.out; const l = Math.hypot(o.fwd.x, o.fwd.y, o.fwd.z), ortho = Math.abs(dot(o.fwd, o.up)) + Math.abs(dot(o.fwd, o.right)); if (!(Math.abs(l - 1) < 1e-6) || !(ortho < 1e-6)) bad++; worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, dot(o.fwd, prev)))) / DEG); prev = { ...o.fwd }; });
  ok('a change of view in mid orbit: the camera keeps a whole frame of reference every frame and turns no more than 20 degrees in any one', bad === 0 && worst < 20, { framesWithoutAFrame: bad, largestTurnDeg: r2(worst) });
}
{
  // ...and the same with the picture's edge being kept for her, as the page does it every frame: from the cockpit back
  // to the chase view in mid orbit (traced 2026-12-20: the view was thrown 50 degrees down for one frame)
  const fly = (guard: boolean): number => {
    const cam = new FlightCamera(), I = input(); I.q = qFromHPB(quat(), 0, 0, 20 * DEG); I.bank = 20 * DEG; run(cam, I, 1);
    I.freeLook = true; run(cam, I, 0.6, () => { I.lookDx = 150 * DEG * I.dt; }); I.lookDx = 0;
    I.view = 'cockpit'; run(cam, I, 0.8); I.view = 'chase';
    let worst = 0; let prev = { ...cam.out.fwd };
    // (the page's rule since 2026-12-23: kept all through the change, camera.ts `keeps`; before that, not while changing)
    for (let i = 0; i < 60; i++) { I.pos.z += I.vel.z * I.dt; I.eye.x = I.pos.x; I.eye.y = I.pos.y + 1; I.eye.z = I.pos.z; const o = cam.update(I); if (guard ? cam.keeps(I.view) : !cam.changing) keepInFrame(o, 16 / 9, I.pos, I.q, I.span, 0); worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, dot(o.fwd, prev)))) / DEG); prev = { ...o.fwd }; }
    return worst;
  };
  const guarded = fly(true);
  ok('from the cockpit back to the chase view in mid orbit, the picture\'s edge kept as the page keeps it (all through the change): no frame turns the view more than 12 degrees', guarded < 12, { largestTurnDeg: r2(guarded), leftOffWhileChangingDeg: r2(fly(false)) });
  // her outline larger than the picture: nothing is turned (there is no turn that would fit her)
  const cam = new FlightCamera(), I = input(); const o = run(cam, I, 1); const near = { ...o, pos: v3(I.pos.x, I.pos.y + 1.2, I.pos.z - 4.4), fwd: { ...o.fwd }, up: { ...o.up }, right: { ...o.right } }, was = { ...near.fwd };
  ok('a camera so near that her outline is larger than the picture: the view is not turned', keepInFrame(near, 16 / 9, I.pos, I.q, I.span, 1) === 0 && near.fwd.y === was.y, { fwdY: r2(near.fwd.y) });
}
// ---- a rock that comes into the boom's way little by little draws the camera in little by little
{
  const cam = new FlightCamera(), J = input(); J.pos = v3(0, 40, 0); J.vel = v3(0, 0, 0); run(cam, J, 1);
  let wall = -16, worst = 0, last = Math.hypot(cam.out.pos.z - J.pos.z, cam.out.pos.y - J.pos.y);
  for (let i = 0; i < 120; i++) { wall += 0.05; const w = wall; J.ground = (_x, z) => (z < w ? 200 : -50); cam.update(J); const d = Math.hypot(cam.out.pos.z - J.pos.z, cam.out.pos.y - J.pos.y); worst = Math.max(worst, Math.abs(d - last)); last = d; }
  ok('a cliff that closes on her from behind at 5 cm a frame draws the camera in by centimetres a frame after its first stand-off (by sixths of the boom it was 2.3 m at a time)', worst < 0.25 && last < 10.5 && cam.out.pos.z > wall, { largestStepM: r2(worst), boomNowM: r2(last) });
}

done();
