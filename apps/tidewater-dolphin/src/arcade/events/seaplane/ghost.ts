// A lap kept as a path, and played back as a ghost aircraft. The format is the one 02 The Current
// published for every body (COORDINATION/DECISIONS.md, "The ghost format, version 1"), so that 09's
// rival laps and the player's own are the same thing: a flat array, five numbers to a sample, four
// samples a second: t (seconds from the line, 2 decimals), x, y, z (world metres, 1 decimal) and
// yaw (radians, 2 decimals; forward = (sin yaw, cos yaw)).
//
// An aircraft's bank and pitch are not stored. They are read back from the path itself: a turn of
// rate ω at speed V is flown at a bank of atan(V ω / g), and the nose follows the climb.

export const GHOST_HZ = 4;
const STRIDE = 5;
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** a run in 02's shape (`on` names what was run, `kind` who ran it) */
export interface GhostRun {
  v: 1;
  on: string;
  kind: 'fly';
  seconds: number;
  date?: string;
  by?: string;
  hz: 4;
  samples: number[];
}

export class GhostRecorder {
  samples: number[] = [];
  private nextT = 0;

  reset(): void { this.samples = []; this.nextT = 0; }

  /** call every frame with the time since the line */
  add(t: number, x: number, y: number, z: number, yaw: number): void {
    if (t + 1e-9 < this.nextT) return;
    this.nextT = Math.floor(t * GHOST_HZ + 1e-9) / GHOST_HZ + 1 / GHOST_HZ;
    this.samples.push(r2(t), r1(x), r1(y), r1(z), r2(wrap(yaw)));
  }

  run(on: string, seconds: number, date?: string): GhostRun {
    return { v: 1, on, kind: 'fly', seconds: r2(seconds), date, hz: 4, samples: this.samples.slice() };
  }
}

export interface GhostPose { x: number; y: number; z: number; yaw: number; bank: number; pitch: number; speed: number }

/** Where the ghost is `t` seconds after the line (null before the first sample or after the last). */
export function sampleGhost(samples: number[], t: number, out: GhostPose = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, pitch: 0, speed: 0 }): GhostPose | null {
  const n = Math.floor(samples.length / STRIDE);
  if (n < 2 || t < samples[0] || t > samples[(n - 1) * STRIDE]) return null;
  // samples are evenly spaced: go straight to the pair
  let i = Math.min(n - 2, Math.max(0, Math.floor((t - samples[0]) * GHOST_HZ)));
  while (i < n - 2 && samples[(i + 1) * STRIDE] < t) i++;
  while (i > 0 && samples[i * STRIDE] > t) i--;
  const a = i * STRIDE, b = a + STRIDE;
  const t0 = samples[a], t1 = samples[b], k = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
  out.x = samples[a + 1] + (samples[b + 1] - samples[a + 1]) * k;
  out.y = samples[a + 2] + (samples[b + 2] - samples[a + 2]) * k;
  out.z = samples[a + 3] + (samples[b + 3] - samples[a + 3]) * k;
  const dyaw = wrap(samples[b + 4] - samples[a + 4]);
  out.yaw = samples[a + 4] + dyaw * k;
  const dt = Math.max(t1 - t0, 1e-3);
  const dx = samples[b + 1] - samples[a + 1], dy = samples[b + 2] - samples[a + 2], dz = samples[b + 3] - samples[a + 3];
  const ground = Math.hypot(dx, dz) / dt;
  out.speed = ground;
  // a wider window for the turn rate: yaw is stored to a hundredth of a radian
  const j0 = Math.max(0, i - 2) * STRIDE, j1 = Math.min(n - 1, i + 3) * STRIDE;
  const om = wrap(samples[j1 + 4] - samples[j0 + 4]) / Math.max(samples[j1] - samples[j0], 1e-3);
  // yaw rising is a turn to the left: left wing down, which is a negative bank in the craft's own terms
  out.bank = -Math.atan((ground * om) / 9.81);
  out.pitch = Math.atan2(dy / dt, Math.max(ground, 1)) + 0.05;
  return out;
}
