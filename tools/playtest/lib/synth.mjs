// Synthetic performer: a kinematic body that turns a choreography (timed, labelled moves) into
// the 33 BlazePose landmarks PosePuppet's tracker would report, in the runtime's MIRRORED
// convention (screen +x = the player's own right; index 11 "leftShoulder" sits at +x), plus the
// ground truth of what the body was doing on every frame.
//
// Why: an agent cannot stand in front of a camera. Recorded clips say what a real person did but
// not exactly when; a synthetic performer says both, so the harness can measure "did the control
// do what the body asked, and how late". It is not a substitute for real footage: MediaPipe noise,
// self-occlusion and framing problems are modelled crudely (jitter, dropouts, low visibility).
//
// Geometry (metres, internal axes: x = player's right, y = up, z = toward the camera), hip centre
// at the origin like MediaPipe world landmarks. Converted to MediaPipe axes (y down, z away) on
// output. A pinhole camera (50° vertical field of view, 16:9) gives the normalized landmarks.
//
// Choreography:
//   { name, fps = 30, seed = 1, noise = 0.004, framing = 'full' | 'upper', distance,
//     segments: [ { label, dur, pose: {...}, ease = 0.35, kick, row, march, flap, sway,
//                   occlude: ['leftArm' | 'rightArm' | 'legs' | 'torso' | 'head'], dropout, expect } ] }
//   pose keys (unspecified → neutral): leanX (deg, + = toward own right), leanY (deg, + = toward
//   camera), crouch (0..1), tall (0..1), armsOut (0..1), armsUp (0..1, above horizontal),
//   handsFwd (0..1), yaw (deg, + = turn toward own right), stepX (m, + = own right)
//   pointFwd (0..1; the performer's extra key): one arm straight out ahead, the other hanging (a waist-up player's "dive deeper")
//   kick  { hz, amp = 0.18, pitchDeg = 4 }   torso wave (dolphin kick): chest–hip crunch
//   row   { spm, amp = 1 }                    rowing stroke, 1:2 drive:recovery rhythm
//   march { hz, liftDeg = 55 }                marching in place, hz = steps per second
//   flap  { hz, amp = 0.5 }                   arms out, beating up and down (bird)
//   sway  { hz, amp = 0.08 }                  lateral weight shift (m)
//
// Optional body keys read by bodyPoints() (09 Playtest Lab; absent or 0 = exactly the body above):
//   armOutR / armUpR / armOutL / armUpL   one arm on its own (R = the player's own right); override armsOut / armsUp
//   elbow (0..1)    forearms folded back toward the shoulders (1 = hands at the shoulders: a tucked wing)
//   sweep (-1..1)   arms swung in the horizontal plane: + toward the camera, - behind the body
//   row.hinge       (with row) hips and knees bend into the catch and straighten through the drive

const DEG = Math.PI / 180;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  const u = Math.max(rng(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

const v = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
const scale = (a, k) => v(a.x * k, a.y * k, a.z * k);
const lenv = (a) => Math.hypot(a.x, a.y, a.z);
const normv = (a) => { const l = lenv(a) || 1; return scale(a, 1 / l); };
const dotv = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const madd = (...terms) => terms.reduce((acc, [vec, k]) => add(acc, scale(vec, k)), v());
function slerp(a, b, t) {
  const d = Math.min(1, Math.max(-1, dotv(a, b)));
  const th = Math.acos(d);
  if (th < 1e-4 || t <= 0) return t <= 0 ? a : normv(add(scale(a, 1 - t), scale(b, t)));
  const s = Math.sin(th);
  return normv(add(scale(a, Math.sin((1 - t) * th) / s), scale(b, Math.sin(t * th) / s)));
}
const rotX = (p, a) => v(p.x, p.y * Math.cos(a) - p.z * Math.sin(a), p.y * Math.sin(a) + p.z * Math.cos(a));
const rotZ = (p, b) => v(p.x * Math.cos(b) + p.y * Math.sin(b), -p.x * Math.sin(b) + p.y * Math.cos(b), p.z);
const rotY = (p, c) => v(p.x * Math.cos(c) + p.z * Math.sin(c), p.y, -p.x * Math.sin(c) + p.z * Math.cos(c));

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const POSE_KEYS = ['leanX', 'leanY', 'crouch', 'tall', 'armsOut', 'armsUp', 'handsFwd', 'yaw', 'stepX'];
const NEUTRAL = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));

// body dimensions for a ~1.75 m adult
const B = {
  spine: 0.5, shoulderHalf: 0.18, hipHalf: 0.13, upperArm: 0.29, arm: 0.57,
  thigh: 0.43, shin: 0.43, foot: 0.07, neck: 0.2, noseFwd: 0.09,
};

/** Landmarks (internal axes, hip-centred) for one instantaneous body state. */
export function bodyPoints(p) {
  const pts = new Array(33).fill(null);
  const yaw = (p.yaw ?? 0) * DEG;
  const R = rotY(v(1, 0, 0), yaw);
  const F = rotY(v(0, 0, 1), yaw);
  const U = v(0, 1, 0);
  const D = v(0, -1, 0);

  // torso: pitch toward the camera (leanY + kick pitch), then lateral lean, after yaw
  const crunch = p.crunch ?? 0;
  const pitch = ((p.leanY ?? 0) + (p.kickPitch ?? 0)) * DEG;
  const roll = (p.leanX ?? 0) * DEG;
  const tf = (q) => rotY(rotZ(rotX(q, pitch), roll), yaw);
  const tR = tf(v(1, 0, 0));
  const tU = tf(v(0, 1, 0));
  const tF = tf(v(0, 0, 1));
  const spine = B.spine * (1 - 0.6 * crunch);
  const S = scale(tU, spine);
  const sh = { 1: madd([S, 1], [tR, B.shoulderHalf]), [-1]: madd([S, 1], [tR, -B.shoulderHalf]) };
  pts[11] = sh[1];
  pts[12] = sh[-1];

  // head
  const nose = madd([S, 1], [tU, B.neck], [tF, B.noseFwd]);
  pts[0] = nose;
  const eye = (s, k) => madd([nose, 1], [tU, 0.035], [tR, s * k], [tF, -0.015]);
  pts[1] = eye(1, 0.018); pts[2] = eye(1, 0.032); pts[3] = eye(1, 0.046);
  pts[4] = eye(-1, 0.018); pts[5] = eye(-1, 0.032); pts[6] = eye(-1, 0.046);
  pts[7] = madd([nose, 1], [tU, 0.02], [tR, 0.075], [tF, -0.09]);
  pts[8] = madd([nose, 1], [tU, 0.02], [tR, -0.075], [tF, -0.09]);
  pts[9] = madd([nose, 1], [tU, -0.045], [tR, 0.025]);
  pts[10] = madd([nose, 1], [tU, -0.045], [tR, -0.025]);

  // arms (gravity frame, following the body's yaw)
  for (const s of [1, -1]) {
    const base = s === 1 ? 0 : 1;
    const shoulder = sh[s];
    const O = scale(R, s);
    let dir = D;
    if (p.row) {
      // explicit rowing pose: phase 0 = catch (arms long, forward), 0.5 = finish (hands at ribs)
      const ph = p.row.phase;
      const drive = ph < 1 / 3 ? smooth(ph * 3) : 1 - smooth((ph - 1 / 3) * 1.5);
      const amp = p.row.amp;
      const reach = 0.52 - 0.44 * drive * amp;
      const wrist = madd([shoulder, 1], [F, reach], [D, 0.12 + 0.12 * drive], [O, 0.02 + 0.08 * drive]);
      const elbow = madd([shoulder, 1], [F, reach * 0.5 - 0.12 * drive], [D, 0.12 + 0.1 * drive], [O, 0.06 + 0.08 * drive]);
      pts[13 + base] = elbow;
      pts[15 + base] = wrist;
    } else {
      const out = Math.max(0, Math.min(1, (s === 1 ? p.armOutR : p.armOutL) ?? p.armsOut ?? 0));
      const up = (s === 1 ? p.armUpR : p.armUpL) ?? p.armsUp ?? 0;
      if (out > 0) dir = slerp(D, O, out);
      if (up > 0) dir = slerp(dir, slerp(O, U, 0.95), Math.min(1, up));
      else if (up < 0) dir = slerp(dir, D, Math.min(1, -up));
      // (pointFwd, 2026-12-20, asked for by 19 Underwater: ONE arm, the body's own right, from hanging to straight out
      // ahead, the other left as it is. With it unset the arm is exactly as it was.)
      const fwd = Math.max(0, Math.min(1, Math.max(p.handsFwd ?? 0, s === 1 ? (p.pointFwd ?? 0) : 0)));
      if (fwd > 0) dir = slerp(dir, F, fwd);
      // (the three below are 09's additions; with none of them set the arm is exactly as it was)
      const sweep = p.sweep ?? 0;
      if (sweep !== 0) dir = slerp(dir, sweep > 0 ? F : scale(F, -1), Math.min(1, Math.abs(sweep)) * 0.66);
      pts[13 + base] = madd([shoulder, 1], [dir, B.upperArm]);
      const fold = Math.max(0, Math.min(1, p.elbow ?? 0));
      if (fold > 0) {
        // the forearm folds back along the upper arm, a little forward of it: at 1 the hand is at the shoulder
        const back = normv(madd([dir, -1], [F, 0.25], [U, 0.15]));
        pts[15 + base] = madd([pts[13 + base], 1], [slerp(dir, back, fold), B.arm - B.upperArm]);
      } else pts[15 + base] = madd([shoulder, 1], [dir, B.arm]);
    }
    const w = pts[15 + base];
    const hand = normv(add(w, scale(pts[13 + base], -1)));
    pts[17 + base] = madd([w, 1], [hand, 0.07], [O, 0.02]);
    pts[19 + base] = madd([w, 1], [hand, 0.085]);
    pts[21 + base] = madd([w, 1], [hand, 0.04], [F, 0.03]);
  }

  // hips and legs
  const crouch = Math.max(0, Math.min(1, p.crouch ?? 0));
  const th = 70 * DEG * crouch;
  const tall = Math.max(0, Math.min(1, p.tall ?? 0));
  for (const s of [1, -1]) {
    const base = s === 1 ? 0 : 1;
    const hip = scale(R, s * B.hipHalf);
    pts[23 + base] = hip;
    const lift = (s === 1 ? p.liftL : p.liftR) ?? 0; // radians
    const thighAng = Math.max(th, lift);
    const knee = madd([hip, 1], [D, B.thigh * Math.cos(thighAng)], [F, B.thigh * Math.sin(thighAng)]);
    let ankle;
    if (lift > th) ankle = madd([knee, 1], [D, B.shin]);
    else ankle = madd([knee, 1], [D, B.shin * Math.cos(th)], [F, -B.shin * Math.sin(th)]);
    ankle = madd([ankle, 1], [D, 0.08 * tall]);
    pts[25 + base] = knee;
    pts[27 + base] = ankle;
    pts[29 + base] = madd([ankle, 1], [D, 0.04], [F, -0.05]);
    pts[31 + base] = madd([ankle, 1], [D, 0.06], [F, 0.13]);
  }
  return pts;
}

function segmentPose(seg) {
  return { ...NEUTRAL, ...(seg.pose ?? {}) };
}

/** Expand a choreography into frames + ground truth. */
export function synthesize(ch) {
  const fps = ch.fps ?? 30;
  const rng = mulberry32(ch.seed ?? 1);
  const noise = ch.noise ?? 0.004;
  const framing = ch.framing ?? 'full';
  const distance = ch.distance ?? (framing === 'upper' ? 1.5 : 2.8);
  const camH = framing === 'upper' ? 1.35 : 1.1;
  const tanV = Math.tan(25 * DEG);
  const tanH = tanV * (16 / 9);

  // segment timeline
  let t0 = 0;
  const segs = ch.segments.map((s, i) => {
    const out = { ...s, index: i, start: t0, end: t0 + s.dur, target: segmentPose(s), ease: s.ease ?? 0.35 };
    t0 += s.dur;
    return out;
  });
  const total = t0;
  const n = Math.round(total * fps);
  const frames = [];
  const truth = [];
  let prevPose = { ...NEUTRAL };
  let segIdx = 0;
  let segFrom = { ...NEUTRAL };
  // periodic phase accumulators (continuous across segments)
  const ph = { kick: 0, row: 0, march: 0, flap: 0, sway: 0 };

  for (let i = 0; i < n; i++) {
    const t = i / fps;
    while (segIdx < segs.length - 1 && t >= segs[segIdx].end) {
      segFrom = { ...prevPose };
      segIdx++;
    }
    const seg = segs[segIdx];
    const k = smooth((t - seg.start) / Math.max(seg.ease, 1e-3));
    const pose = {};
    for (const key of POSE_KEYS) pose[key] = segFrom[key] + (seg.target[key] - segFrom[key]) * k;
    prevPose = { ...pose };
    const dt = 1 / fps;
    const p = { ...pose, crunch: 0, kickPitch: 0, liftL: 0, liftR: 0 };
    const truthExtra = {};
    // periodic actions ramp in over the segment's ease too
    if (seg.kick) {
      ph.kick += seg.kick.hz * dt;
      const w = (1 - Math.cos(2 * Math.PI * ph.kick)) / 2; // 0..1
      p.crunch = (seg.kick.amp ?? 0.18) * w * k;
      p.kickPitch = (seg.kick.pitchDeg ?? 4) * w * k;
      truthExtra.kickPhase = ph.kick % 1;
    }
    if (seg.row) {
      ph.row += (seg.row.spm / 60) * dt;
      p.row = { phase: ph.row % 1, amp: (seg.row.amp ?? 1) * k };
      p.leanY = (p.leanY ?? 0) + 8 * Math.cos(2 * Math.PI * (ph.row % 1)) * k; // reach forward at the catch
      truthExtra.rowPhase = ph.row % 1;
    }
    if (seg.march) {
      ph.march += (seg.march.hz / 2) * dt; // one cycle = two steps
      const lift = (seg.march.liftDeg ?? 55) * DEG * k;
      p.liftL = Math.max(0, Math.sin(2 * Math.PI * ph.march)) * lift;
      p.liftR = Math.max(0, -Math.sin(2 * Math.PI * ph.march)) * lift;
      truthExtra.marchPhase = ph.march % 1;
    }
    if (seg.flap) {
      ph.flap += seg.flap.hz * dt;
      p.armsOut = Math.max(p.armsOut, 1 * k);
      p.armsUp = (p.armsUp ?? 0) + (seg.flap.amp ?? 0.5) * Math.sin(2 * Math.PI * ph.flap) * k;
      truthExtra.flapPhase = ph.flap % 1;
    }
    let swayX = 0;
    if (seg.sway) {
      ph.sway += seg.sway.hz * dt;
      swayX = (seg.sway.amp ?? 0.08) * Math.sin(2 * Math.PI * ph.sway) * k;
    }

    const tsMs = Math.round(t * 1000);
    truth.push({ t, tsMs, seg: segIdx, label: seg.label, pose: roundObj(pose), ...truthExtra });
    if (seg.dropout) {
      frames.push({ tsMs, world: null, norm: null });
      continue;
    }

    const pts = bodyPoints(p);
    // absolute placement: lowest ankle on the floor
    const ankleY = Math.min(pts[27].y, pts[28].y);
    const rootY = -ankleY + B.foot;
    const rootX = (pose.stepX ?? 0) + swayX;
    const occl = new Set(seg.occlude ?? []);
    const groupOf = (j) => {
      if (j <= 10) return 'head';
      if ([11, 12, 23, 24].includes(j)) return 'torso';
      if ([13, 15, 17, 19, 21].includes(j)) return 'leftArm';
      if ([14, 16, 18, 20, 22].includes(j)) return 'rightArm';
      return 'legs';
    };
    const world = [];
    const norm = [];
    for (let j = 0; j < 33; j++) {
      const q = pts[j];
      const jw = noise > 0 ? v(gauss(rng) * noise, gauss(rng) * noise, gauss(rng) * noise * 2) : v();
      const wq = add(q, jw);
      // camera space
      const cx = rootX + wq.x;
      const cy = rootY + wq.y - camH;
      const depth = distance - wq.z;
      const nx = 0.5 + cx / (depth * 2 * tanH);
      const ny = 0.5 - cy / (depth * 2 * tanV);
      let vis = 0.985 - 0.02 * rng();
      if (occl.has(groupOf(j))) vis = 0.08 + 0.1 * rng();
      if (nx < -0.02 || nx > 1.02 || ny < -0.02 || ny > 1.02) vis = Math.min(vis, 0.06 + 0.05 * rng());
      world.push({ x: r6(wq.x), y: r6(-wq.y), z: r6(-wq.z), visibility: r6(vis) });
      norm.push({ x: r6(nx), y: r6(ny), z: r6(-wq.z / (distance * 2 * tanH)), visibility: r6(vis) });
    }
    frames.push({ tsMs, world, norm });
  }
  return {
    name: ch.name,
    fps,
    duration: total,
    segments: segs.map((s) => ({ index: s.index, label: s.label, start: s.start, end: s.end, pose: s.pose ?? {}, kick: s.kick, row: s.row, march: s.march, flap: s.flap, sway: s.sway, occlude: s.occlude, dropout: !!s.dropout, expect: s.expect })),
    frames,
    truth,
  };
}

const r6 = (x) => Math.round(x * 1e6) / 1e6;
function roundObj(o) {
  const out = {};
  for (const [k, val] of Object.entries(o)) out[k] = Math.round(val * 1000) / 1000;
  return out;
}
