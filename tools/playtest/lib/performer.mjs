// Streaming synthetic performer: the same kinematic body as lib/synth.mjs, but stepped one frame at
// a time toward whatever pose a player policy asks for, so a run can REACT to the game (closed
// loop) instead of replaying a fixed tape. Runs in Node and in the page (no imports beyond synth).
//
// The body is rate-limited like a person: it cannot snap from one lean to another. Limits are per
// second, deliberately on the quick side of ordinary (a keen player, not an athlete):
//   lean 40 deg/s · crouch / stretch 2 per s · arm gestures 2.5 per s · rhythm changes fade over 0.3 s
// A persona (lib/personas.mjs) gives its own limits.
//
// step(dt, cmd) → { frame: { tsMs, world, norm }, truth }
//   cmd.pose   target pose (keys as in synth.mjs: leanX, leanY in degrees; crouch, tall, armsOut,
//              armsUp, handsFwd in 0..1); unspecified keys return to neutral. Also (09 Playtest Lab):
//                armOutR / armUpR / armOutL / armUpL   one arm on its own (R = the player's own right)
//                elbow 0..1    forearms folded to the shoulders (a tucked wing)
//                sweep -1..1   arms swung forward (+) or behind the body (-)
//                hop   metres  the whole body off the floor (a hop: 0.05 to 0.3)
//                sit   0..1    thighs raised level, shins hanging (a seated body; 1 = on a chair)
//   cmd.kick   { hz, amp = 0.25, pitchDeg = 4 }   torso wave; amp is the synth "crunch" (spine shortens 0.6 × amp)
//   cmd.dip    { hz, depth = 0.3 }                quick knee dips (the leg-driven kick): crouch pulses of `depth`
//   cmd.row    { spm, amp = 1, hinge = 0 }        hinge 0..1: hips and knees bend into the catch (03's request)
//   cmd.march  { hz, liftDeg = 55 }
//   cmd.flap   { hz, amp = 0.5 }                  both arms out, beating together (the simple flap)
//   cmd.wing   { hz, amp = 0.5, span = 1, asym = 0, tuck = 0, sweep = 0, lag = 0 }
//                                                 arms as wings: beats a second and how high; span 1 = arms straight,
//                                                 less = elbows bent; asym -1..1 = the right arm beats bigger (+) or the
//                                                 left (-); tuck 0..1 = folded to the body; sweep as above; lag = the
//                                                 left wing's beat this fraction of a cycle behind the right. hz 0 with
//                                                 amp 0 is a held glide.
//   cmd.sway   { hz, amp = 0.08 }
//   cmd.dropout  true → the detector "loses" the body this frame (null landmarks)
//
// Options: seed · noise (metres of white jitter per frame; the old model) · stillness ('white' = that, the default,
// so that every existing policy plays exactly as it did; 'real' = the model measured on real footage, below) ·
// framing ('full' | 'upper' = the camera sees the waist up | 'seated' = a seated body, legs in the picture) ·
// seated (the body sits throughout) · distance · rates · fade.
//
// Stillness, measured (09 Playtest Lab, 2026-12-09): first on the three standing clips among the private landmark
// tapes (12 s of a real person standing still, in runs of 1.5 s or more), then checked against a fourth clip the
// model had not seen (20 s of a person doing nothing but stand, taken in with tools/playtest/intake.mjs): it agreed
// joint by joint to within a third, except knees and ankles in depth, which were livelier; they were refitted on all four. A still person in MediaPipe's output is not
// white noise: each joint wanders by one to two millimetres across the picture and four to six in depth, smoothly
// (the fast part's frame-to-frame correlation is 0.7 to 0.9), on top of a slower drift of the same size; hips are
// the origin and barely move; wrists and ankles move most; the whole body sways in the picture by a few
// thousandths of its width. White noise of 1 mm gives the right mean joint speed (0.09 m/s against a measured
// 0.06 to 0.08) with the wrong shape: no drift at all, the same on every joint, and uncorrelated from frame to
// frame. 'real' reproduces the measured figures joint by joint (tools/playtest/tests/lab-performer.mjs holds it to them).

import { bodyPoints, POSE_KEYS } from './synth.mjs';

const DEG = Math.PI / 180;
export const HUMAN_RATES = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };
/** the lab's extra pose keys and how fast each can change, per second */
export const EXTRA_RATES = { armOutR: 2.5, armUpR: 2.5, armOutL: 2.5, armUpL: 2.5, elbow: 3, sweep: 2.5, hop: 1.6, sit: 1.2, pointFwd: 2.5 };
export const EXTRA_KEYS = Object.keys(EXTRA_RATES);
const ARM_KEYS = ['armOutR', 'armUpR', 'armOutL', 'armUpL'];
const B_FOOT = 0.07;

// the measured still body: standard deviation in millimetres, x / y / z (z = toward the camera), of the fast part
// (correlated from frame to frame) and of the slow drift, by joint group; and each group's visibility (mean, sd).
// The figures are the model's own parameters, set so that the SAME estimator that measured the real clips (three-second
// windows, a one-second moving average as the slow part) reads the measured values back from the model: the drift's
// parameter is therefore larger than the drift that estimator reports.
export const STILL = {
  tauFastS: 0.2, tauSlowS: 1.0, tauSwayS: 2,
  groups: {
    head: { fast: [1.5, 1.9, 4.9], slow: [2.48, 2.17, 5.58], vis: [0.999, 0.0005] },
    shoulders: { fast: [1.35, 1.3, 3.85], slow: [2.02, 1.32, 5.58], vis: [0.999, 0.0005] },
    elbows: { fast: [1.5, 2.1, 3.7], slow: [2.02, 1.86, 5.12], vis: [0.983, 0.005] },
    wrists: { fast: [1.7, 3.2, 4.2], slow: [2.94, 2.63, 4.65], vis: [0.975, 0.007] },
    hips: { fast: [0.15, 0.17, 0.37], slow: [0.46, 0.42, 0.62], vis: [0.999, 0.0005] },
    knees: { fast: [1.55, 1.0, 2.9], slow: [2.17, 1.32, 3.18], vis: [0.986, 0.003] },
    ankles: { fast: [2.8, 1.65, 6.9], slow: [3.26, 2.33, 8.84], vis: [0.981, 0.005] },
  },
  // the whole body in the picture: metres of sway side to side, up and down, and toward the camera
  sway: [0.005, 0.003, 0.008],
};
const GROUP_OF = (j) => (j <= 10 ? 'head' : j <= 12 ? 'shoulders' : j <= 14 ? 'elbows' : j <= 22 ? 'wrists' : j <= 24 ? 'hips' : j <= 26 ? 'knees' : 'ankles');
/** the joints whose travel is added up as "how much the body moved" (noise is not counted) */
const TRAVEL_JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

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
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

// noise: 1 mm of per-frame landmark jitter moves landmarks at about 0.09 m/s frame to frame, which matches a real
// person standing still in MediaPipe's output (0.07–0.08 m/s on the fixtures). The batch synth's 4 mm is four to
// five times too lively: the body-input core never sees such a body as "still".
export function createPerformer({ seed = 1, noise = 0.001, stillness = 'white', framing = 'full', seated = false, distance, rates = HUMAN_RATES, fade = 0.3 } = {}) {
  const rng = mulberry32(seed);
  const dist = distance ?? (framing === 'upper' ? 1.5 : framing === 'seated' ? 2.4 : 2.8);
  const camH = framing === 'upper' ? 1.35 : framing === 'seated' ? 0.9 : 1.1;
  const tanV = Math.tan(25 * DEG);
  const tanH = tanV * (16 / 9);
  const pose = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  const extra = Object.fromEntries(EXTRA_KEYS.map((k) => [k, 0]));
  if (seated) extra.sit = 1;
  let perArm = false; // each arm on its own: only once a policy has asked for it (until then the body is exactly the old one)
  const ph = { kick: 0, dip: 0, row: 0, march: 0, flap: 0, sway: 0, wing: 0 };
  const gain = { kick: 0, dip: 0, row: 0, march: 0, flap: 0, sway: 0, wing: 0 };
  const last = { kick: { hz: 1, amp: 0.25, pitchDeg: 4 }, dip: { hz: 1.5, depth: 0.3 }, row: { spm: 24, amp: 1, hinge: 0 }, march: { hz: 1.8, liftDeg: 55 }, flap: { hz: 1.2, amp: 0.5 }, sway: { hz: 0.9, amp: 0.08 }, wing: { hz: 2, amp: 0.5, span: 1, asym: 0, tuck: 0, sweep: 0, lag: 0 } };
  let t = 0;
  let prevPts = null, prevRoot = null;
  // the measured still body: two correlated wanderings per joint and axis, and the whole body's sway
  const real = stillness === 'real';
  const nrng = real ? mulberry32((seed * 7919 + 13) >>> 0) : null;
  const still = real ? { fast: new Float64Array(99), slow: new Float64Array(99), sway: [0, 0, 0], started: false } : null;

  return {
    get time() { return t; },
    step(dt, cmd = {}) {
      t += dt;
      const target = cmd.pose ?? {};
      for (const k of POSE_KEYS) {
        const max = (rates[k] ?? 2) * dt;
        pose[k] += clamp((target[k] ?? 0) - pose[k], -max, max);
      }
      // each arm on its own: begins from where the two arms are, and from then on follows its own target (or the pair's)
      if (!perArm && (ARM_KEYS.some((k) => target[k] !== undefined) || cmd.wing)) {
        perArm = true;
        extra.armOutR = extra.armOutL = pose.armsOut; extra.armUpR = extra.armUpL = pose.armsUp;
      }
      for (const k of EXTRA_KEYS) {
        const pair = k.startsWith('armOut') ? target.armsOut : k.startsWith('armUp') ? target.armsUp : undefined;
        // (`point: true` on a command is the one-arm point held out: 19's divers say it that way)
        const want = target[k] ?? pair ?? (k === 'sit' && seated ? 1 : k === 'pointFwd' && cmd.point ? 1 : 0);
        const max = (rates[k] ?? EXTRA_RATES[k]) * dt;
        extra[k] += clamp(want - extra[k], -max, max);
      }
      for (const k of Object.keys(gain)) {
        if (cmd[k]) last[k] = { ...last[k], ...cmd[k] };
        const g = cmd[k] ? 1 : 0;
        gain[k] += clamp(g - gain[k], -dt / fade, dt / fade);
      }
      const p = { ...pose, crunch: 0, kickPitch: 0, liftL: 0, liftR: 0 };
      if (perArm) { p.armOutR = extra.armOutR; p.armUpR = extra.armUpR; p.armOutL = extra.armOutL; p.armUpL = extra.armUpL; }
      if (extra.elbow > 0) p.elbow = extra.elbow;
      if (extra.sweep !== 0) p.sweep = extra.sweep;
      if (extra.pointFwd > 0) p.pointFwd = extra.pointFwd;
      if (gain.kick > 0) {
        ph.kick += last.kick.hz * dt;
        const w = (1 - Math.cos(2 * Math.PI * ph.kick)) / 2;
        p.crunch = (last.kick.amp ?? 0.25) * w * gain.kick;
        p.kickPitch = (last.kick.pitchDeg ?? 4) * w * gain.kick;
      }
      if (gain.dip > 0) {
        ph.dip += last.dip.hz * dt;
        const w = (1 - Math.cos(2 * Math.PI * ph.dip)) / 2;
        p.crouch = Math.min(1, (p.crouch ?? 0) + (last.dip.depth ?? 0.3) * w * gain.dip);
      }
      if (gain.row > 0) {
        ph.row += (last.row.spm / 60) * dt;
        const phase = ph.row % 1;
        p.row = { phase, amp: (last.row.amp ?? 1) * gain.row };
        p.leanY = (p.leanY ?? 0) + 8 * Math.cos(2 * Math.PI * phase) * gain.row;
        const hinge = last.row.hinge ?? 0;
        if (hinge > 0) {
          // the legs: bent at the catch (phase 0), straight by the finish (a third of the way round), bending again over the recovery
          const s = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
          const drive = phase < 1 / 3 ? s(phase * 3) : 1 - s((phase - 1 / 3) * 1.5);
          const comp = (1 - drive) * hinge * gain.row;
          p.crouch = Math.min(1, (p.crouch ?? 0) + 0.5 * comp);
          p.leanY += 6 * comp;
        }
      }
      if (gain.march > 0) {
        ph.march += (last.march.hz / 2) * dt;
        const lift = (last.march.liftDeg ?? 55) * DEG * gain.march;
        p.liftL = Math.max(0, Math.sin(2 * Math.PI * ph.march)) * lift;
        p.liftR = Math.max(0, -Math.sin(2 * Math.PI * ph.march)) * lift;
      }
      if (gain.flap > 0) {
        ph.flap += last.flap.hz * dt;
        const beat = (last.flap.amp ?? 0.5) * Math.sin(2 * Math.PI * ph.flap) * gain.flap;
        p.armsOut = Math.max(p.armsOut, gain.flap);
        p.armsUp = (p.armsUp ?? 0) + beat;
        if (perArm) { p.armOutR = Math.max(p.armOutR, gain.flap); p.armOutL = Math.max(p.armOutL, gain.flap); p.armUpR += beat; p.armUpL += beat; }
      }
      if (gain.wing > 0) {
        const w = last.wing, g = gain.wing;
        ph.wing += (w.hz ?? 0) * dt;
        const tuck = clamp(w.tuck ?? 0, 0, 1), asym = clamp(w.asym ?? 0, -1, 1);
        const beatR = (w.amp ?? 0.5) * (1 + Math.max(0, asym) - Math.max(0, -asym) * 0.5) * Math.sin(2 * Math.PI * ph.wing) * g * (1 - tuck);
        const beatL = (w.amp ?? 0.5) * (1 + Math.max(0, -asym) - Math.max(0, asym) * 0.5) * Math.sin(2 * Math.PI * (ph.wing - (w.lag ?? 0))) * g * (1 - tuck);
        p.armOutR = Math.max(p.armOutR, (1 - tuck) * g); p.armOutL = Math.max(p.armOutL, (1 - tuck) * g);
        p.armUpR += beatR; p.armUpL += beatL;
        p.elbow = Math.max(p.elbow ?? 0, Math.max(tuck, 1 - clamp(w.span ?? 1, 0, 1)) * g);
        if (w.sweep) p.sweep = (p.sweep ?? 0) + w.sweep * g;
      }
      if (extra.sit > 0) {
        const lift = extra.sit * 85 * DEG;
        p.liftL = Math.max(p.liftL, lift); p.liftR = Math.max(p.liftR, lift);
      }
      let swayX = 0;
      if (gain.sway > 0) {
        ph.sway += last.sway.hz * dt;
        swayX = (last.sway.amp ?? 0.08) * Math.sin(2 * Math.PI * ph.sway) * gain.sway;
      }
      const tsMs = Math.round(t * 1000);
      const truth = { t, pose: { ...pose }, kick: gain.kick > 0.5 ? last.kick.hz : 0, dip: gain.dip > 0.5 ? last.dip.hz : 0, row: gain.row > 0.5 ? last.row.spm : 0, march: gain.march > 0.5 ? last.march.hz : 0, flap: gain.flap > 0.5 ? last.flap.hz : 0, wing: gain.wing > 0.5 ? last.wing.hz : 0, travel: 0 };
      if (perArm || EXTRA_KEYS.some((k) => extra[k] !== 0)) truth.extra = { ...extra };

      const pts = bodyPoints(p);
      const rootY = -Math.min(pts[27].y, pts[28].y) + B_FOOT + Math.max(0, extra.hop);
      const rootX = (pose.stepX ?? 0) + swayX;
      // how far the body moved this step: the main joints' travel, in metres, before any noise
      if (prevPts) {
        let d = 0;
        for (const j of TRAVEL_JOINTS) d += Math.hypot(pts[j].x + rootX - prevPts[j].x - prevRoot[0], pts[j].y + rootY - prevPts[j].y - prevRoot[1], pts[j].z - prevPts[j].z);
        truth.travel = d / TRAVEL_JOINTS.length;
      }
      prevPts = pts; prevRoot = [rootX, rootY];
      if (cmd.dropout) return { frame: { tsMs, world: null, norm: null }, truth };

      let sx = 0, sy = 0, sz = 0;
      if (real) {
        const aF = Math.exp(-dt / STILL.tauFastS), aS = Math.exp(-dt / STILL.tauSlowS), aW = Math.exp(-dt / STILL.tauSwayS);
        const kF = still.started ? Math.sqrt(1 - aF * aF) : 1, kS = still.started ? Math.sqrt(1 - aS * aS) : 1, kW = still.started ? Math.sqrt(1 - aW * aW) : 1;
        const f0 = still.started ? aF : 0, s0 = still.started ? aS : 0, w0 = still.started ? aW : 0;
        for (let j = 0; j < 33; j++) {
          const G = STILL.groups[GROUP_OF(j)];
          for (let a = 0; a < 3; a++) {
            const i = j * 3 + a;
            still.fast[i] = still.fast[i] * f0 + G.fast[a] * 0.001 * kF * gauss(nrng);
            still.slow[i] = still.slow[i] * s0 + G.slow[a] * 0.001 * kS * gauss(nrng);
          }
        }
        for (let a = 0; a < 3; a++) still.sway[a] = still.sway[a] * w0 + STILL.sway[a] * kW * gauss(nrng);
        still.started = true;
        [sx, sy, sz] = still.sway;
      }
      const world = [];
      const norm = [];
      for (let j = 0; j < 33; j++) {
        const q = pts[j];
        let wq, vis;
        if (real) {
          const i = j * 3, G = STILL.groups[GROUP_OF(j)];
          wq = { x: q.x + still.fast[i] + still.slow[i], y: q.y + still.fast[i + 1] + still.slow[i + 1], z: q.z + still.fast[i + 2] + still.slow[i + 2] };
          vis = clamp(G.vis[0] + G.vis[1] * gauss(nrng), 0, 1);
        } else {
          wq = noise > 0
            ? { x: q.x + gauss(rng) * noise, y: q.y + gauss(rng) * noise, z: q.z + gauss(rng) * noise * 2 }
            : q;
        }
        const cx = rootX + sx + wq.x;
        const cy = rootY + sy + wq.y - camH;
        const depth = dist - sz - wq.z;
        const nx = 0.5 + cx / (depth * 2 * tanH);
        const ny = 0.5 - cy / (depth * 2 * tanV);
        if (!real) vis = 0.985 - 0.02 * rng();
        if (nx < -0.02 || nx > 1.02 || ny < -0.02 || ny > 1.02) vis = Math.min(vis, 0.06 + 0.05 * (real ? nrng() : rng()));
        world.push({ x: r6(wq.x), y: r6(-wq.y), z: r6(-wq.z), visibility: r6(vis) });
        norm.push({ x: r6(nx), y: r6(ny), z: r6(-wq.z / (dist * 2 * tanH)), visibility: r6(vis) });
      }
      return { frame: { tsMs, world, norm }, truth };
    },
  };
}
