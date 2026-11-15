// Streaming synthetic performer: the same kinematic body as lib/synth.mjs, but stepped one frame at
// a time toward whatever pose a player policy asks for, so a run can REACT to the game (closed
// loop) instead of replaying a fixed tape. Runs in Node and in the page (no imports beyond synth).
//
// The body is rate-limited like a person: it cannot snap from one lean to another. Limits are per
// second, deliberately on the quick side of ordinary (a keen player, not an athlete):
//   lean 40 deg/s · crouch / stretch 2 per s · arm gestures 2.5 per s · rhythm changes fade over 0.3 s
//
// step(dt, cmd) → { frame: { tsMs, world, norm }, truth }
//   cmd.pose   target pose (keys as in synth.mjs: leanX, leanY in degrees; crouch, tall, armsOut,
//              armsUp, handsFwd in 0..1); unspecified keys return to neutral
//   cmd.kick   { hz, amp = 0.25, pitchDeg = 4 }   torso wave; amp is the synth "crunch" (spine shortens 0.6 × amp)
//   cmd.dip    { hz, depth = 0.3 }                quick knee dips (the leg-driven kick): crouch pulses of `depth`
//   cmd.row    { spm, amp = 1 }
//   cmd.march  { hz, liftDeg = 55 }
//   cmd.flap   { hz, amp = 0.5 }
//   cmd.sway   { hz, amp = 0.08 }
//   cmd.dropout  true → the detector "loses" the body this frame (null landmarks)

import { bodyPoints, POSE_KEYS } from './synth.mjs';

const DEG = Math.PI / 180;
export const HUMAN_RATES = { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 };
const B_FOOT = 0.07;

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
export function createPerformer({ seed = 1, noise = 0.001, framing = 'full', distance, rates = HUMAN_RATES, fade = 0.3 } = {}) {
  const rng = mulberry32(seed);
  const dist = distance ?? (framing === 'upper' ? 1.5 : 2.8);
  const camH = framing === 'upper' ? 1.35 : 1.1;
  const tanV = Math.tan(25 * DEG);
  const tanH = tanV * (16 / 9);
  const pose = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  const ph = { kick: 0, dip: 0, row: 0, march: 0, flap: 0, sway: 0 };
  const gain = { kick: 0, dip: 0, row: 0, march: 0, flap: 0, sway: 0 };
  const last = { kick: { hz: 1, amp: 0.25, pitchDeg: 4 }, dip: { hz: 1.5, depth: 0.3 }, row: { spm: 24, amp: 1 }, march: { hz: 1.8, liftDeg: 55 }, flap: { hz: 1.2, amp: 0.5 }, sway: { hz: 0.9, amp: 0.08 } };
  let t = 0;

  return {
    get time() { return t; },
    step(dt, cmd = {}) {
      t += dt;
      const target = cmd.pose ?? {};
      for (const k of POSE_KEYS) {
        const max = (rates[k] ?? 2) * dt;
        pose[k] += clamp((target[k] ?? 0) - pose[k], -max, max);
      }
      for (const k of Object.keys(gain)) {
        if (cmd[k]) last[k] = { ...last[k], ...cmd[k] };
        const g = cmd[k] ? 1 : 0;
        gain[k] += clamp(g - gain[k], -dt / fade, dt / fade);
      }
      const p = { ...pose, crunch: 0, kickPitch: 0, liftL: 0, liftR: 0 };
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
        p.row = { phase: ph.row % 1, amp: (last.row.amp ?? 1) * gain.row };
        p.leanY = (p.leanY ?? 0) + 8 * Math.cos(2 * Math.PI * (ph.row % 1)) * gain.row;
      }
      if (gain.march > 0) {
        ph.march += (last.march.hz / 2) * dt;
        const lift = (last.march.liftDeg ?? 55) * DEG * gain.march;
        p.liftL = Math.max(0, Math.sin(2 * Math.PI * ph.march)) * lift;
        p.liftR = Math.max(0, -Math.sin(2 * Math.PI * ph.march)) * lift;
      }
      if (gain.flap > 0) {
        ph.flap += last.flap.hz * dt;
        p.armsOut = Math.max(p.armsOut, gain.flap);
        p.armsUp = (p.armsUp ?? 0) + (last.flap.amp ?? 0.5) * Math.sin(2 * Math.PI * ph.flap) * gain.flap;
      }
      let swayX = 0;
      if (gain.sway > 0) {
        ph.sway += last.sway.hz * dt;
        swayX = (last.sway.amp ?? 0.08) * Math.sin(2 * Math.PI * ph.sway) * gain.sway;
      }
      const tsMs = Math.round(t * 1000);
      const truth = { t, pose: { ...pose }, kick: gain.kick > 0.5 ? last.kick.hz : 0, dip: gain.dip > 0.5 ? last.dip.hz : 0, row: gain.row > 0.5 ? last.row.spm : 0, march: gain.march > 0.5 ? last.march.hz : 0 };
      if (cmd.dropout) return { frame: { tsMs, world: null, norm: null }, truth };

      const pts = bodyPoints(p);
      const rootY = -Math.min(pts[27].y, pts[28].y) + B_FOOT;
      const rootX = (pose.stepX ?? 0) + swayX;
      const world = [];
      const norm = [];
      for (let j = 0; j < 33; j++) {
        const q = pts[j];
        const wq = noise > 0
          ? { x: q.x + gauss(rng) * noise, y: q.y + gauss(rng) * noise, z: q.z + gauss(rng) * noise * 2 }
          : q;
        const cx = rootX + wq.x;
        const cy = rootY + wq.y - camH;
        const depth = dist - wq.z;
        const nx = 0.5 + cx / (depth * 2 * tanH);
        const ny = 0.5 - cy / (depth * 2 * tanV);
        let vis = 0.985 - 0.02 * rng();
        if (nx < -0.02 || nx > 1.02 || ny < -0.02 || ny > 1.02) vis = Math.min(vis, 0.06 + 0.05 * rng());
        world.push({ x: r6(wq.x), y: r6(-wq.y), z: r6(-wq.z), visibility: r6(vis) });
        norm.push({ x: r6(nx), y: r6(ny), z: r6(-wq.z / (dist * 2 * tanH)), visibility: r6(vis) });
      }
      return { frame: { tsMs, world, norm }, truth };
    },
  };
}
