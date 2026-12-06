// Rowing — the physics of a boat moved by oars. Pure numbers, no engine: unit-tested in Node.
//
// What is modelled, and where each number comes from:
//
//   OARS. Each oar is a lever on an oarlock. Its blade moves through the water on an arc; the water
//   pushes back on the blade with a force that grows with the square of the blade's speed THROUGH
//   THE WATER, normal to the blade (a flat plate: F = ½ ρ C A v_n |v_n|, C ≈ 1.8 for a blade square
//   to the flow). That force, not a "thrust" number, is what moves the boat: a blade swept slower
//   than the water passing it checks the boat (as in real rowing); blades held square and still are
//   a brake ("holding water"); pulling harder on one side turns the boat.
//   A camera cannot measure how hard someone pulls, so the blade's SPEED comes from the player's
//   own stroke (its rate and length), and the force is capped at what a person can put on a blade
//   (F_max, scaled by stroke length). At low boat speed rowing is force-limited (heavy first
//   strokes); at speed it is rate-limited (the blade must outrun the water), as on the water.
//
//   HULL. Resistance R = k v² (skin friction dominates slender hulls), plus a wave-making term
//   that rises steeply as the hull approaches its hull speed (1.25 √LWL m/s); sideways resistance
//   and yaw damping from the keel / skeg; added mass.
//     single scull: k ≈ 3.5 N s²/m² (the range rowing biomechanics reports for a 1x: about 3.0–3.8),
//       8.2 m, 14 kg + rower; sculls 2.88 m, inboard 0.88 m, span 1.60 m, blade ≈ 0.081 m².
//     rowboat (Tidewater's own 4.1 m skiff): k ≈ 9 [ESTIMATE from wetted area], hull speed ≈ 2.4 m/s.
//   The 75 kg rower is a fixed assumption; nothing here claims the player's watts or calories.
//
// Frame: heading ψ, forward f = (sin ψ, cos ψ) in (x, z). Screen-right is r = (−cos ψ, sin ψ); a turn
// to the right of the screen DEcreases ψ. `u` = speed along f, `v` = speed along r, `w` = turn rate
// toward the right (rad/s).

const RHO = 1025;
const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
const smooth = (t: number): number => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
const DEG = Math.PI / 180;

export interface RowHull {
  id: string;
  lengthM: number;
  /** boat + oars + a 75 kg rower */
  massKg: number;
  addedMass: number;
  /** R = dragK · u|u| */
  dragK: number;
  /** wave-making: waveK · max(0, |u| − 0.75·hullSpeed)³ */
  hullSpeed: number;
  waveK: number;
  /** sideways resistance, N s²/m² */
  lateralK: number;
  yawInertia: number;
  /** yaw damping: linear (N m s) and quadratic (N m s²) */
  yawDamp: [number, number];
  oar: {
    inboard: number;
    outboard: number;
    /** oarlock distance from the centreline */
    spread: number;
    /** oarlock position along the boat from its centre (+ toward the bow) */
    lockZ: number;
    bladeArea: number;
    /** blade angles at the catch (blade toward the bow, negative) and the finish, degrees */
    catchDeg: number;
    finishDeg: number;
  };
  /** the most a person can put on one blade at full stroke length, N [ASSUMPTION: a fit amateur] */
  maxBladeForce: number;
}

export const SCULL: RowHull = {
  id: 'scull', lengthM: 8.2, massKg: 14 + 3 + 75, addedMass: 0.08,
  dragK: 3.5, hullSpeed: 1.25 * Math.sqrt(7.9), waveK: 2.5, lateralK: 260, yawInertia: 190, yawDamp: [260, 420],
  oar: { inboard: 0.88, outboard: 2.0, spread: 0.8, lockZ: 0.15, bladeArea: 0.081, catchDeg: -58, finishDeg: 40 },
  maxBladeForce: 300,
};

export const ROWBOAT: RowHull = {
  id: 'rowboat', lengthM: 4.1, massKg: 95 + 6 + 75, addedMass: 0.14,
  dragK: 9, hullSpeed: 1.25 * Math.sqrt(3.7), waveK: 60, lateralK: 420, yawInertia: 150, yawDamp: [210, 320],
  oar: { inboard: 0.62, outboard: 1.78, spread: 0.66, lockZ: 0.23, bladeArea: 0.062, catchDeg: -42, finishDeg: 34 },
  maxBladeForce: 300,
};

/** what the rower is doing with one oar this instant */
export interface OarCommand {
  /** blade angle, radians (0 = straight out to the side, negative toward the bow) */
  angle: number;
  /** blade angular speed, rad/s (+ = sweeping toward the stern: the drive) */
  rate: number;
  /** 0 = blade out of the water (recovery, feathered) .. 1 = buried and square */
  depth: number;
  /** 0..1: how much of full human force is available (stroke length / effort) */
  effort: number;
}

export interface RowState {
  x: number; z: number; psi: number;
  u: number; v: number; w: number;
  /** last step's water force on each blade along its normal, N (+ = driving the boat) */
  bladeForce: [number, number];
  /** blade slip speed through the water, m/s */
  bladeSlip: [number, number];
  /** thrust along the boat this step, N, and the power the blades put into the boat, W */
  thrust: number;
  boatPower: number;
  distance: number;
}

export function rowState(x = 0, z = 0, psi = 0): RowState {
  return { x, z, psi, u: 0, v: 0, w: 0, bladeForce: [0, 0], bladeSlip: [0, 0], thrust: 0, boatPower: 0, distance: 0 };
}

/**
 * Advance the boat by dt. `oars` = [port (left of screen), starboard (right of screen)].
 * `wind` (m/s, world x/z) adds a small air force on the hull and rower.
 */
export function rowStep(h: RowHull, s: RowState, oars: [OarCommand, OarCommand], dt: number, wind: { x: number; z: number } = { x: 0, z: 0 }): void {
  const m = h.massKg * (1 + h.addedMass);
  let Fz = 0; // along forward
  let Fx = 0; // along screen-right
  let T = 0; // torque toward the right
  const kBlade = 0.5 * RHO * 1.8 * h.oar.bladeArea;
  let thrust = 0, power = 0;

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1; // -1 port (left), +1 starboard (right)
    const o = oars[i];
    // blade position in the boat frame (xr = toward screen-right, zf = forward)
    const c = Math.cos(o.angle), sn = Math.sin(o.angle);
    const bx = side * (h.oar.spread + h.oar.outboard * c);
    const bz = h.oar.lockZ - h.oar.outboard * sn;
    // the blade's normal points toward the stern at angle 0; lateral part depends on the side
    const nx = -side * sn, nz = -c;
    // water velocity is zero; the blade moves with the boat (u, v, turn) and with the oar's sweep
    // turning right (w > 0) carries a point ahead of centre toward the right and a point on the right backward
    const vbx = s.v + s.w * bz;
    const vbz = s.u - s.w * bx;
    const sweep = h.oar.outboard * o.rate; // along the normal
    const vn = vbx * nx + vbz * nz + sweep;
    let F = 0;
    if (o.depth > 0.02) {
      F = kBlade * o.depth * vn * Math.abs(vn);
      const cap = h.maxBladeForce * (vn > 0 ? Math.max(0.15, o.effort) : 1.6);
      F = clamp(F, -cap, cap);
    }
    // the water pushes the blade (and so the boat) opposite to its motion: along −n for vn > 0
    const fx = -F * nx, fz = -F * nz;
    Fx += fx; Fz += fz;
    // torque toward the right: a forward force on the LEFT blade turns the bow right
    T += -bx * fz + bz * fx;
    s.bladeForce[i] = F;
    s.bladeSlip[i] = o.depth > 0.02 ? vn : 0;
    thrust += fz;
    power += fz * s.u;
  }

  // hull resistance
  const au = Math.abs(s.u);
  const over = Math.max(0, au - 0.75 * h.hullSpeed);
  Fz -= Math.sign(s.u) * (h.dragK * au * au + h.waveK * over * over * over);
  Fx -= h.lateralK * s.v * Math.abs(s.v) + 40 * s.v;
  T -= h.yawDamp[0] * s.w + h.yawDamp[1] * s.w * Math.abs(s.w);
  // a moving hull tracks: the keel resists yaw more with speed
  T -= 60 * au * s.w;

  // air on hull and rower (CdA ≈ 0.55 m²) from the apparent wind
  const fxw = Math.sin(s.psi), fzw = Math.cos(s.psi);
  const rxw = -Math.cos(s.psi), rzw = Math.sin(s.psi);
  const ax = wind.x - (fxw * s.u + rxw * s.v), az = wind.z - (fzw * s.u + rzw * s.v);
  const aw = Math.hypot(ax, az);
  const air = 0.5 * 1.225 * 0.55 * aw;
  Fz += air * (ax * fxw + az * fzw);
  Fx += air * (ax * rxw + az * rzw);

  s.u += (Fz / m) * dt;
  s.v += (Fx / m) * dt;
  s.w += (T / h.yawInertia) * dt;
  s.psi -= s.w * dt; // a turn to the right of the screen decreases ψ
  const f2x = Math.sin(s.psi), f2z = Math.cos(s.psi);
  const r2x = -Math.cos(s.psi), r2z = Math.sin(s.psi);
  const dx = (f2x * s.u + r2x * s.v) * dt, dz = (f2z * s.u + r2z * s.v) * dt;
  s.x += dx; s.z += dz;
  s.distance += Math.hypot(dx, dz);
  s.thrust = thrust;
  s.boatPower = power;
}

// ------------------------------------------------------------------ the rower

/** What the player is asking for (from body signals or keys). */
export interface RowIntent {
  /** strokes per second (0 = not rowing) */
  rate: number;
  /** 0..1 stroke length, each side (port, starboard) */
  ampL: number;
  ampR: number;
  /** -1..1: pull harder on one side to turn toward the right (+) or left (−) of the screen */
  steer: number;
  /** blades square and still in the water */
  hold: boolean;
  /** true the frame the tracker saw a pull finish (keeps the oars in time with the player) */
  finishNow: boolean;
}

export interface Rower {
  /** stroke phase 0..1: 0 the catch, 0..drive the drive, the rest the recovery */
  phase: number;
  rate: number;
  rowing: boolean;
  /** events for splashes and sound: the frame the blades go in / come out */
  catchNow: boolean;
  releaseNow: boolean;
  strokes: number;
  oars: [OarCommand, OarCommand];
  /** feather 0 (square) .. 1 (flat), for drawing */
  feather: number;
}

export function makeRower(): Rower {
  const o = (): OarCommand => ({ angle: 0.2, rate: 0, depth: 0, effort: 0 });
  return { phase: 0.6, rate: 0, rowing: false, catchNow: false, releaseNow: false, strokes: 0, oars: [o(), o()], feather: 1 };
}

/** share of the cycle spent on the drive (a real stroke is roughly 1 : 1.5 to 1 : 2 drive : recovery) */
const DRIVE = 0.4;

/**
 * Turn the intent into oar motion. The oars follow a stroke cycle at the player's rate; when the
 * tracker reports the end of a pull, the cycle is pulled to its finish so blade and body agree.
 */
export function rowerStep(h: RowHull, r: Rower, it: RowIntent, dt: number): void {
  const catchA = h.oar.catchDeg * DEG, finishA = h.oar.finishDeg * DEG;
  r.catchNow = false;
  r.releaseNow = false;
  const wasRowing = r.rowing;
  r.rowing = it.rate > 0.12 && !it.hold;
  r.rate += (it.rate - r.rate) * (1 - Math.exp(-dt / 0.35));

  const prevPhase = r.phase;
  if (it.hold) {
    // square the blades at mid-stroke and hold them still
    for (let i = 0; i < 2; i++) {
      const o = r.oars[i];
      const target = 0;
      const na = o.angle + clamp(target - o.angle, -2.5 * dt, 2.5 * dt);
      o.rate = (na - o.angle) / dt;
      o.angle = na;
      o.depth = Math.min(1, o.depth + dt / 0.25);
      o.effort = 1;
    }
    r.feather = Math.max(0, r.feather - dt / 0.2);
    return;
  }

  if (r.rowing) {
    r.phase += r.rate * dt;
    if (it.finishNow) {
      // the player's pull just ended: the blade should be leaving the water now
      const err = ((DRIVE - r.phase % 1) + 1.5) % 1 - 0.5;
      r.phase += clamp(0.5 * err, -0.12, 0.12);
    }
    if (r.phase >= 1) {
      r.phase -= Math.floor(r.phase);
      r.strokes++;
      r.catchNow = true;
    }
    if (!wasRowing) r.phase = 0.92; // first stroke: reach forward, then catch
  } else {
    // easy: let the oars drift to the rest position (blades out, trailing)
    r.phase = 0.6;
  }

  const p = r.phase;
  const inDrive = r.rowing && p < DRIVE;
  if (r.rowing && prevPhase < DRIVE && p >= DRIVE) r.releaseNow = true;

  // Not rowing, but leaning: trail the inside blade. It drags, the boat slows and swings toward it —
  // how a sculler brings a boat round to a landing.
  if (!r.rowing && Math.abs(it.steer) > 0.25) {
    const inside = it.steer > 0 ? 1 : 0; // turning right: the right-hand (starboard) blade
    for (let i = 0; i < 2; i++) {
      const o = r.oars[i];
      const target = i === inside ? 0.05 : 0.25;
      const na = o.angle + clamp(target - o.angle, -3 * dt, 3 * dt);
      o.rate = (na - o.angle) / dt;
      o.angle = na;
      const want = i === inside ? clamp((Math.abs(it.steer) - 0.25) / 0.5, 0, 1) : 0;
      o.depth += clamp(want - o.depth, -dt / 0.15, dt / 0.15);
      o.effort = 1;
    }
    r.feather += clamp(0.4 - r.feather, -dt / 0.2, dt / 0.2);
    return;
  }

  for (let i = 0; i < 2; i++) {
    const o = r.oars[i];
    const amp = clamp(i === 0 ? it.ampL : it.ampR, 0, 1);
    // stroke length shortens the arc from both ends
    const span = 0.45 + 0.55 * amp;
    const mid = (catchA + finishA) / 2, half = ((finishA - catchA) / 2) * span;
    const a0 = mid - half, a1 = mid + half;
    let target: number;
    if (!r.rowing) target = 0.25;
    else if (p < DRIVE) target = a0 + (a1 - a0) * smooth(p / DRIVE);
    else target = a1 + (a0 - a1) * smooth((p - DRIVE) / (1 - DRIVE));
    const maxStep = 6 * dt;
    const na = o.angle + clamp(target - o.angle, -maxStep, maxStep);
    o.rate = (na - o.angle) / dt;
    o.angle = na;
    // the blade is buried through the drive (quick in, quick out), out and feathered on the recovery
    const wantDepth = inDrive ? clamp(Math.min(p / 0.05, (DRIVE - p) / 0.04), 0, 1) : 0;
    o.depth += clamp(wantDepth - o.depth, -dt / 0.06, dt / 0.06);
    // steering: more pressure on the side away from the turn (left blade drives the bow right)
    const bias = i === 0 ? it.steer : -it.steer;
    o.effort = clamp(amp * (1 + 0.6 * bias), 0, 1.2);
    if (bias < -0.25 && inDrive) o.depth *= 1 + bias * 0.9; // the inside blade rides light, or not at all
  }
  r.feather += clamp((inDrive ? 0 : 1) - r.feather, -dt / 0.12, dt / 0.12);
}
