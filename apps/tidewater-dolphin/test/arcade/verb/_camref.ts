// The chase camera's path as a digest (prompt 01, 2026-12-25): the proof that an opt-in addition to
// cameraRig.ts leaves the three camera styles, the follow motion and the waterline shot as they were.
//
// A scripted dolphin (no simulation: the rig only reads the state it is handed) swims, turns, dives,
// skips and leaps under each style (Follow, Remote, Surface), with a look, a recentre and a snap, and
// a breach shot is cut to and held through an entry. Every frame's eye, orientation and lens go into
// one FNV-1a hash. `CAMERA_DIGEST_KEEL_VERB` in ending.ts is what this printed on `cd3e34e7`, before
// the ending lift existed:  npx tsx test/arcade/verb/_camref.ts
import { CameraRig, CAMERA_STYLES } from '../../../src/dolphin/cameraRig';
import { PerspectiveCamera, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';

export interface RefState {
  phase: 'swim' | 'air';
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number;
  wvx: number; wvy: number; wvz: number; vx: number; vy: number; vz: number;
}

export const FRAME = 1 / 60;

/** an open sea for the rig: nothing in the way */
export function openCollision(): { resolve(f: Vector3, to: Vector3): { pos: Vector3; obstructed: boolean }; clampPoint(p: Vector3): Vector3; losClear(): boolean } {
  return { resolve: (_f, to) => ({ pos: to.clone(), obstructed: false }), clampPoint: (p) => p, losClear: () => true };
}

/** the swell the rig is told about (height only) */
export const swell = (x: number, z: number, t: number): number => 0.3 * Math.sin(0.18 * x + 0.11 * z - 1.25 * t);

/** the scripted dolphin at time t of one pass (36 s): cruise, a turn, a dive and back, a leap, a glide */
export function scripted(t: number, st: RefState): void {
  const speed = t < 4 ? 3 + t * 0.6 : t < 22 ? 6.5 : 5;
  const turn = t > 5 && t < 9 ? 0.55 : t > 26 && t < 30 ? -0.4 : 0;
  st.yaw += turn * FRAME;
  st.roll = turn * 0.6;
  let y = -1.2;
  if (t > 10 && t < 15) y = -1.2 - 4.2 * Math.sin(((t - 10) / 5) * Math.PI);
  const leapT = t - 17;
  const air = leapT > 0 && leapT < 1.9;
  if (air) y = 6.6 * leapT - 0.5 * 7.5 * leapT * leapT + 0.1;
  else if (t >= 15 && t <= 17) y = -1.2 - 2.4 * Math.sin(((t - 15) / 2) * Math.PI);
  const vy = air ? 6.6 - 7.5 * leapT : (y - st.y) / FRAME;
  st.phase = air ? 'air' : 'swim';
  st.pitch = air ? Math.atan2(vy, speed) : 0;
  const hx = Math.sin(st.yaw), hz = Math.cos(st.yaw);
  st.x += hx * speed * FRAME; st.z += hz * speed * FRAME; st.y = y;
  st.wvx = hx * speed; st.wvz = hz * speed; st.wvy = air ? 0 : vy;
  st.vx = hx * speed; st.vz = hz * speed; st.vy = air ? vy : 0;
}

export function fresh(): RefState {
  return { phase: 'swim', x: 0, y: -1.2, z: 66, yaw: Math.PI, pitch: 0, roll: 0, wvx: 0, wvy: 0, wvz: -3, vx: 0, vy: 0, vz: 0 };
}

function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** every frame of the scripted passes, hashed; `each` is called after the rig has written the camera */
export function cameraDigest(each?: (rig: CameraRig, st: RefState, t: number, dt: number) => void): { digest: string; frames: number } {
  let h = 0x811c9dc5, frames = 0;
  for (const style of CAMERA_STYLES) {
    const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 60000);
    const st = fresh();
    let wl = 0, t = 0;
    const rig = new CameraRig(camera as never, openCollision() as never, { terrainCompression: true, waterlineAt: () => wl });
    rig.levelInAir = true;
    rig.setStyle(style);
    let shotBegun = false, shotEnded = false, wasAir = false;
    for (let i = 0; i < Math.round(36 / FRAME); i++) {
      t += FRAME;
      scripted(t, st);
      wl = swell(st.x, st.z, t);
      // the squat draws the camera in; a run of skips lifts the eye (the verb's module does both)
      const diving = t > 10 && t < 15;
      rig.diveClose += ((diving ? 1 : 0) - rig.diveClose) * Math.min(1, FRAME * 3);
      const skim = t > 31 && t < 34 ? 1 : 0;
      rig.skimLift += (skim - rig.skimLift) * Math.min(1, FRAME * (skim ? 4 : 1.2));
      if (rig.skimLift < 0.01) rig.skimLift = 0;
      if (Math.abs(t - 3) < FRAME / 2) rig.addLook(0.5, 0.2);
      if (Math.abs(t - 24) < FRAME / 2) rig.recenter();
      if (Math.abs(t - 35) < FRAME / 2) rig.snap();
      rig.setShotWater(swell(camera.position.x, camera.position.z, t));
      // the waterline shot: cut to at the burst (a second before the surface breaks), held through the entry
      if (!shotBegun && t >= 16) { shotBegun = true; rig.beginBreachShot({ x: st.x, z: st.z, yaw: st.yaw, depthM: Math.max(0, wl - st.y), vy: 6.6, angle: 1.19, toward: { x: 0, z: 0 } }); }
      rig.update(st as never, FRAME, { bodyY: st.y, steer: Math.abs(st.roll) });
      const air = st.phase === 'air';
      if (wasAir && !air && !shotEnded) { shotEnded = true; rig.endBreachShot(); }
      wasAir = air;
      if (each) each(rig, st, t, FRAME);
      const p = camera.position as unknown as { x: number; y: number; z: number };
      const q = camera.quaternion as unknown as { x: number; y: number; z: number; w: number };
      h = fnv(h, `${p.x.toFixed(5)},${p.y.toFixed(5)},${p.z.toFixed(5)},${q.x.toFixed(6)},${q.y.toFixed(6)},${q.z.toFixed(6)},${q.w.toFixed(6)},${(camera as unknown as { fov: number }).fov.toFixed(3)}|`);
      frames++;
    }
    const sh = rig.breachShot();
    h = fnv(h, `${style}:${sh.shots}:${sh.ended}|`);
  }
  return { digest: h.toString(16).padStart(8, '0'), frames };
}

if (process.argv[1] && /_camref\.ts$/.test(process.argv[1])) {
  const r = cameraDigest();
  console.log(`camera digest ${r.digest} over ${r.frames} frames`);
}
