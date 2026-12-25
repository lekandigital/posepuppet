// The one flight core. Every flying animal is this step with a different Species.
//
// What it is: a body with mass in moving air. Each step it works out
//   - the wing the animal is holding (how far spread, how much camber) and so its span and area;
//   - the air's speed past it (its own velocity less the air's: wind, gusts, rising air);
//   - the attitude it is holding (the player leans it up or down from its trimmed glide) and so the
//     wing's angle to that air, its lift coefficient, and whether it has stalled;
//   - lift (across the airflow, tilted by the bank), drag (profile, body, induced, and the broadside
//     drag of a stalled wing that turns a fall into a parachute's);
//   - what a wingbeat adds: thrust bought with muscle power (a large animal: a reserve for flat-out
//     beating that empties, and a smaller power that lasts), and the beat's own forces (a small
//     animal: the downstroke carries the weight, the clap of the upstroke pushes it on);
//   - how it turns: a 'bank' animal rolls and lets the lift pull it round; a 'yaw' animal turns its
//     body and the sideways slip dies away.
// There is no speed bonus and no height bonus anywhere: a posture changes the wing, and the wing
// changes the forces. The ground, the water and what the animal does there are the animal's own
// code (pteranodon/, butterfly/); the air is air.ts.
//
// Why attitude and not "lift coefficient" is what the player commands: a body that holds its
// attitude sheds lift as its path turns upward and gains it as the path falls, which is what damps
// the long slow porpoising (the phugoid) of anything that glides. The November draft commanded the
// lift coefficient directly and would have porpoised for ever.

import { G0, RHO, clamp, smooth, wrapPi, type AirSample, type Flight, type Intent, type Species } from './types';

export interface Wing { span: number; area: number; clMax: number; cdProfile: number; ki: number; cdBody: number }

/** the wing as held: spread `open` (0..1) and `camber` (0..1) */
export function wingOf(sp: Species, open: number, camber: number): Wing {
  const o = clamp(open, 0, 1), k = clamp(camber, 0, 1);
  const span = sp.spanM * (sp.fold.span + (1 - sp.fold.span) * o);
  const area = sp.wingAreaM2 * (sp.fold.area + (1 - sp.fold.area) * o);
  return {
    span, area,
    clMax: sp.aero.clMax + sp.camber.clMax * k,
    cdProfile: sp.aero.cdProfile + sp.camber.cdProfile * k,
    ki: sp.aero.kInduced / (Math.PI * (span * span) / area),
    cdBody: sp.aero.bodyDragM2 / area,
  };
}

/** the glide the animal settles into with no input: its cruise, or best glide for the wing as held */
export function trimOf(sp: Species, w: Wing): { cl: number; alpha: number; gamma: number; theta: number; v: number } {
  const cl = Math.min(sp.aero.clCruise ?? Math.sqrt((w.cdProfile + w.cdBody) / w.ki), 0.9 * w.clMax);
  const cd = w.cdProfile + w.cdBody + w.ki * cl * cl;
  const alpha = (cl - sp.aero.cl0) / sp.aero.slope, gamma = -Math.atan(cd / cl);
  return { cl, alpha, gamma, theta: gamma + alpha, v: Math.sqrt((2 * sp.massKg * G0) / (RHO * w.area * cl)) };
}

const MAX_DT = 1 / 120;

/** advance `s` by `dt` seconds. `rand` is a seeded stream (the wander of a beat); never Math.random. */
export function flightStep(sp: Species, s: Flight, c: Intent, air: AirSample, dt: number, rand: () => number): void {
  const n = Math.max(1, Math.ceil(dt / MAX_DT));
  let beats = c.beats;
  for (let i = 0; i < n; i++) { step(sp, s, c, beats, air, dt / n, rand); beats = 0; }
}

function step(sp: Species, s: Flight, c: Intent, newBeats: number, air: AirSample, dt: number, rand: () => number): void {
  const m = sp.massKg, W = m * G0, B = sp.beat;

  // ---- the wingbeat in hand. A gesture starts `perGesture` beats of the animal's own wing; a held key or an
  // unbroken rhythm keeps them going
  if (newBeats > 0) { s.beatsLeft = Math.max(s.beatsLeft, B.perGesture); s.beatStrength = clamp(c.strength, 0, 1); }
  else if (c.hold > 0 && s.beatsLeft < 0.5) { s.beatsLeft = Math.min(B.holdBeats, s.beatsLeft + 1); s.beatStrength = clamp(c.hold, 0, 1); }
  const beating = s.beatsLeft > 0;

  // ---- the wing as held (a beating wing is a spread wing)
  const wantOpen = c.fold ? 0 : Math.max(clamp(c.spread, 0, 1), beating ? B.open : 0);
  s.open += (wantOpen - s.open) * (1 - Math.exp(-dt / (sp.fold.seconds / 3)));
  s.camber += (clamp(c.flare, 0, 1) - s.camber) * (1 - Math.exp(-dt / (sp.camber.seconds / 3)));
  const w = wingOf(sp, s.open, s.camber);
  const tr = trimOf(sp, w);

  // ---- the air past the animal
  const ax = s.vx - air.x, ay = s.vy - air.y, az = s.vz - air.z;
  const V = Math.hypot(ax, ay, az), Vh = Math.hypot(ax, az);
  const gamma = V > 1e-4 ? Math.atan2(ay, Vh) : 0;

  // ---- heading and bank
  const C = sp.control;
  const turn = clamp(c.turn, -1, 1);
  if (C.turn === 'bank') {
    // it goes where its lift pulls it: the body points along its path through the air
    if (Vh > 0.3 * tr.v) s.psi = Math.atan2(ax, az);
    else s.psi -= turn * C.yawRate * dt;
  } else {
    // it turns its body; quickest between beats of a working wing, slow on a held one
    s.psi -= turn * C.yawRate * (beating ? 1 : 0.35) * dt;
  }
  s.psi = wrapPi(s.psi);
  const bankWant = turn * C.bankMaxRad;
  s.bank += clamp((bankWant - s.bank) / Math.max(C.rollLag, 1e-3), -C.rollRate, C.rollRate) * dt;

  // ---- attitude: held about the trimmed glide; in a bank the wing is asked for the extra a turn needs
  const pull = (1 / Math.max(Math.cos(s.bank), 0.5) - 1) * Math.max(tr.cl - sp.aero.cl0, 0) / sp.aero.slope;
  // (the nose may be raised to just short of the stall for the wing as held: further with the wing cambered)
  let thetaWant = tr.theta + pull + (c.pitch >= 0 ? c.pitch * (C.pitchUpRad + sp.camber.pitchRad * s.camber) : c.pitch * C.pitchDownRad) + (sp.camber.self ?? 0.25) * sp.camber.pitchRad * s.camber;
  // a working wing lifts the nose: what the beat gives goes into height at the speed it was flying. Slower
  // than its glide it stands on its wingbeats: the body steepens (a launch, a hover) so that they hold it up
  if (beating) {
    const slowness = B.burstW > 0 ? clamp(1 - V / tr.v, 0, 1) : 0;
    thetaWant += B.pitchRad * (1 + 2.2 * slowness) * s.beatStrength * s.vigor * (B.burstW > 0 ? 0.25 + 0.75 * smooth(0, 0.12, s.reserve) : 1);
  }
  // a stalled wing weathercocks: the nose falls toward the air coming at it until the wing flies again.
  // Not an animal that is standing on its own wingbeats (the beat itself carries it: liftG) with hardly any air
  // going past it level: its body is where its beats hold it, which is where it is asked. Until 2026-12-25 a monarch
  // hanging at under a metre a second was taken for a stalled glider: its nose was swung to wherever it was drifting (up when it
  // rose, down when it sank: 58 degrees down to 45 up, once a second, against the keeper's wall under Mouse Aim) and
  // no nose asked short of the stoop could make it lean forward and fly on. From three quarters of its glide speed
  // (ahead or sideways) the wing is a wing again, exactly as before; a wing that is not beating always was and is. And a nose asked nearly
  // all the way up (a body leaning right back: the keys and the aim ask a little over half) still means what it meant:
  // it slows, hangs on its wingbeats and climbs, as a butterfly flying slowly does; easing that lean is what flies it on.
  if (s.stall > 0) {
    // (the air going past it level, from ahead or from the side: rising, sinking and drifting backward are not flying)
    let past = 0;
    if (beating && B.liftG > 0) { const sn = Math.sin(s.psi), cs = Math.cos(s.psi); past = Math.hypot(Math.max(0, ax * sn + az * cs), ax * -cs + az * sn); }
    const hangs = beating && B.liftG > 0 ? (1 - smooth(0.25 * tr.v, 0.75 * tr.v, past)) * (1 - smooth(0.75, 0.95, c.pitch)) : 0;
    thetaWant += (gamma + 0.6 * tr.alpha - thetaWant) * s.stall * (1 - hangs);
  }
  s.theta += (thetaWant - s.theta) * (1 - Math.exp(-dt / Math.max(C.pitchLag, 1e-3)));
  const alpha = wrapPi(s.theta - gamma);

  // ---- lift and drag coefficients. Attached flow up to the stall; past it the wing is a plate broadside
  // to the flow by degrees (normal force cdPlate·sin α: its lift share cos α, its drag share sin α)
  const alphaStall = (w.clMax - sp.aero.cl0) / sp.aero.slope;
  let cl = clamp(sp.aero.cl0 + sp.aero.slope * alpha, -0.5 * w.clMax, w.clMax);
  let stall = 0;
  if (alpha > alphaStall) stall = smooth(0, 0.3, alpha - alphaStall);
  else if (alpha < -alphaStall) stall = smooth(0, 0.3, -alpha - alphaStall);
  const sa = Math.sin(alpha), ca = Math.cos(alpha);
  if (stall > 0) cl = cl * (1 - stall) + sp.aero.cdPlate * sa * ca * stall;
  const cd = w.cdProfile + w.ki * cl * cl + sp.aero.cdPlate * sa * sa * stall;
  const q = 0.5 * RHO * V * V;
  const L = q * w.area * cl;
  const D = q * (w.area * cd + sp.aero.bodyDragM2);

  // ---- directions: along the flow, across it (up-ish, then tilted by the bank)
  const fx = Math.sin(s.psi), fz = Math.cos(s.psi);
  let Fx = 0, Fy = -W, Fz = 0;
  if (V > 1e-3) {
    const ex = ax / V, ey = ay / V, ez = az / V;
    let nx = -ey * ex, ny = 1 - ey * ey, nz = -ey * ez; // straight up, less its part along the flow
    let nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-3) { // moving straight up or down: across the flow is ahead (falling) or astern (rising)
      const sgn = ey < 0 ? 1 : -1; nx = fx * sgn; ny = 0; nz = fz * sgn; nl = 1;
    }
    nx /= nl; ny /= nl; nz /= nl;
    // to the right of the flow: e × n
    const rx = ey * nz - ez * ny, ry = ez * nx - ex * nz, rz = ex * ny - ey * nx;
    const cb = Math.cos(s.bank), sb = Math.sin(s.bank);
    const lx = nx * cb + rx * sb, ly = ny * cb + ry * sb, lz = nz * cb + rz * sb;
    Fx += L * lx - D * ex; Fy += L * ly - D * ey; Fz += L * lz - D * ez;
  }

  // ---- a 'yaw' animal: the sideways slip through the air dies away (the wings are a keel)
  if (Number.isFinite(C.slipSeconds)) {
    const side = ax * -fz + az * fx; // along the right-hand axis (−cos ψ, sin ψ)
    const k = m / C.slipSeconds;
    Fx += -side * -fz * k; Fz += -side * fx * k;
  }

  // ---- what the beat adds
  let T = 0;
  if (beating) {
    const dphi = B.hz * dt;
    s.phase += dphi; s.beatsLeft = Math.max(0, s.beatsLeft - dphi);
    const a = s.beatStrength * s.vigor;
    // muscle power: flat out while the reserve lasts, then only what can be kept up
    if (B.burstW > 0) {
      const P = (B.aerobicW + (B.burstW - B.aerobicW) * smooth(0, 0.12, s.reserve)) * a;
      // thrust from power, as for anything that pushes air back: T = P / (V + the speed it gives the air).
      // At a standstill that is the hover's induced velocity for its weight and wing disc, so that a big
      // wing beating flat out can stand on the air for a moment: how a vault becomes a flight
      const vHover = Math.sqrt(W / (2 * RHO * Math.PI * (w.span / 2) * (w.span / 2)));
      T = P / (V + 1.7 * vHover);
      if (Number.isFinite(B.reserveS)) s.reserve = Math.max(0, s.reserve - (a * dt) / B.reserveS);
      const pulse = 1 + 0.5 * Math.sin(2 * Math.PI * s.phase); // the downstroke does most of it
      // along the body: ahead and up by its attitude
      const ct = Math.cos(s.theta), st = Math.sin(s.theta);
      Fx += T * pulse * fx * ct; Fy += T * pulse * st; Fz += T * pulse * fz * ct;
    }
    // the beat's own forces: weight carried on the downstroke, a push ahead on the upstroke's clap. They
    // act in the BODY's frame: with the body level the lift is up and the push is ahead; with the nose
    // raised the push goes into height and the lift leans back against it, so that a butterfly leaning
    // back on its wingbeats slows, hangs in the air and climbs (how the real one flies slowly), and one
    // leaning forward hurries
    if (B.liftG > 0 || B.thrustG > 0) {
      const sp2 = Math.sin(2 * Math.PI * s.phase);
      const down = Math.PI * Math.max(0, sp2), up = Math.PI * Math.max(0, -sp2); // each averages 1 over a beat
      const lift = W * B.liftG * a * down, push = W * B.thrustG * a * up;
      const ct = Math.cos(s.theta), st = Math.sin(s.theta);
      const ahead = push * ct - lift * st;
      Fy += lift * ct + push * st;
      Fx += ahead * fx; Fz += ahead * fz;
      T += push;
    }
    if (s.phase >= 1) {
      s.phase -= 1; s.beatCount++;
      if (B.wander > 0) {
        // every beat throws the path about a little: sideways most, up and down less
        const side = (rand() - 0.5) * 2 * B.wander * a, lift = (rand() - 0.5) * B.wander * a;
        s.vx += side * -fz; s.vz += side * fx; s.vy += lift;
      }
    }
    if (s.beatsLeft <= 0) s.phase = 0;
  } else {
    s.phase = 0;
    if (Number.isFinite(B.recoverS)) s.reserve = Math.min(1, s.reserve + dt / B.recoverS);
  }

  // ---- move
  s.vx += (Fx / m) * dt; s.vy += (Fy / m) * dt; s.vz += (Fz / m) * dt;
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;

  s.airspeed = V; s.gamma = gamma; s.alpha = alpha; s.cl = cl; s.stall = stall; s.stalled = stall > 0.5;
  s.load = L / W; s.lift = L; s.drag = D; s.thrust = T;
  s.airUp = air.y; s.sink = -ay; s.climb = s.vy;
  s.airTime += dt; s.distance += V * dt;
}
