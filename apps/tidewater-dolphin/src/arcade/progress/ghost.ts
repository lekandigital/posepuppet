// Ghosts — a recorded run, replayed as a translucent swimmer, boat or bird beside the player.
//
// THE FORMAT (version 1; told to 09 Playtest Lab in COORDINATION/DECISIONS.md, which generates the
// rivals in it):
//
//   {
//     v: 1,
//     on:      'passage:wreck-temple' | 'event:pod-run' | 'monthly:lighthouse-run'   what was run
//     kind:    'swim' | 'row' | 'fly' | 'bird'                                       who ran it
//     seconds: 41.3                                                                  how long it took
//     number:  41.3, unit: 's'                                                       its one number (an event's own; a passage's is its time)
//     date:    '2026-12-06'        by: 'you' | a rival's id                          optional
//     body:    'dolphin' | 'scull' | 'm33' …      course: body|world|route|rules     optional (from 2026-12-24): the body it was made in, and the
//                                                                                    course it was made over. A ghost is shown only on that course
//     hz:      4                                                                     samples a second
//     samples: [t, x, y, z, yaw,  t, x, y, z, yaw, …]                                flat, five to a sample
//   }
//
// t is seconds from the start (two decimals), x y z are world metres (one decimal; y is up, the sea
// is 0), yaw is the heading in radians (two decimals; forward = (sin yaw, cos yaw)). A run of a
// minute is about 1,200 numbers. Version 1 of the progress document kept passages as [t, x, y, z]
// with no heading: those still play (the heading is taken from the motion).

export const GHOST_HZ = 4;
export const GHOST_STRIDE = 5;
/** the longest run kept, seconds */
export const GHOST_MAX_S = 300;

export interface GhostRun {
  v: 1;
  on: string;
  kind: string;
  seconds: number;
  number?: number;
  unit?: string;
  date?: string;
  by?: string;
  /** the body it was made in: 'dolphin', or the craft's id (kept from 2026-12-24; `kind` is only the kind of travel) */
  body?: string;
  /** the course it was made over: body, world, route and rules (progress/course.ts courseKey). A ghost is shown only on that course */
  course?: string;
  hz: number;
  samples: number[];
}

export interface GhostPose { x: number; y: number; z: number; yaw: number; speed: number; pitch: number }

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** records a run as it happens: call add() every frame, it keeps GHOST_HZ samples a second */
export class GhostRecorder {
  readonly samples: number[] = [];
  private next = 0;

  add(t: number, x: number, y: number, z: number, yaw: number): void {
    if (t + 1e-6 < this.next || t > GHOST_MAX_S) return;
    this.next = t + 1 / GHOST_HZ;
    this.samples.push(r2(t), r1(x), r1(y), r1(z), r2(yaw));
  }

  /** the finished run (null when it is too short to be worth replaying) */
  finish(o: { on: string; kind: string; seconds: number; number?: number; unit?: string; date?: string; by?: string; body?: string; course?: string }): GhostRun | null {
    if (this.samples.length < GHOST_STRIDE * 4) return null;
    return { v: 1, hz: GHOST_HZ, samples: this.samples.slice(), ...o, seconds: r2(o.seconds) };
  }
}

/** a version 1 passage path ([t, x, y, z, …]) as a ghost run */
export function fromLegacyPath(path: number[], o: { on: string; kind: string; seconds: number; date?: string }): GhostRun | null {
  if (!Array.isArray(path) || path.length < 16 || path.length % 4 !== 0) return null;
  const samples: number[] = [];
  const n = path.length / 4;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 4, b = Math.min(n - 1, i + 1) * 4;
    const dx = path[b + 1] - path[a + 1], dz = path[b + 3] - path[a + 3];
    samples.push(r2(path[i * 4]), r1(path[i * 4 + 1]), r1(path[i * 4 + 2]), r1(path[i * 4 + 3]), r2(Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : 0));
  }
  return { v: 1, hz: GHOST_HZ, samples, on: o.on, kind: o.kind, seconds: o.seconds, number: o.seconds, unit: 's', date: o.date, by: 'you' };
}

export function validGhost(g: unknown): g is GhostRun {
  const x = g as GhostRun;
  return !!x && x.v === 1 && typeof x.on === 'string' && typeof x.kind === 'string' && Number.isFinite(x.seconds) && Array.isArray(x.samples)
    && x.samples.length >= GHOST_STRIDE * 2 && x.samples.length % GHOST_STRIDE === 0 && x.samples.every((n) => Number.isFinite(n));
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** where the ghost is `t` seconds into its run (null before it starts or once it has arrived) */
export function sampleGhost(g: GhostRun, t: number): GhostPose | null {
  const s = g.samples, n = s.length / GHOST_STRIDE;
  if (n < 2 || t < s[0] || t > s[(n - 1) * GHOST_STRIDE]) return null;
  // binary search for the sample pair around t
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid * GHOST_STRIDE] <= t) lo = mid; else hi = mid; }
  const a = lo * GHOST_STRIDE, b = hi * GHOST_STRIDE;
  const dt = s[b] - s[a];
  const k = dt > 1e-6 ? (t - s[a]) / dt : 0;
  const dx = s[b + 1] - s[a + 1], dy = s[b + 2] - s[a + 2], dz = s[b + 3] - s[a + 3];
  const dist = Math.hypot(dx, dz);
  return {
    x: s[a + 1] + dx * k, y: s[a + 2] + dy * k, z: s[a + 3] + dz * k,
    yaw: s[a + 4] + wrap(s[b + 4] - s[a + 4]) * k,
    speed: dt > 1e-6 ? Math.hypot(dx, dy, dz) / dt : 0,
    pitch: dist > 0.05 ? Math.atan2(-dy, dist) : 0,
  };
}

/** how long the ghost's run is on its own clock */
export function ghostSeconds(g: GhostRun): number {
  return g.samples.length >= GHOST_STRIDE ? g.samples[g.samples.length - GHOST_STRIDE] : 0;
}
