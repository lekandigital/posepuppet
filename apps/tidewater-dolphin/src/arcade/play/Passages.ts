// Passages — named stretches between places, timed without asking. The clock starts when you leave one end
// and stops when you arrive at the other. Your best run is kept as a path (the ghost) and plays back beside you next time.
// Records are per kind of travel (a seaplane does not compete with a dolphin).

import type { Places, Pose3 } from '../kernel/places';

export interface PassageDef { id: string; from: string; to: string; name: string; /** the chapter of the log in which it is listed (default: the first) */ chapter?: number }

export const TIDEWATER_PASSAGES: PassageDef[] = [
  { id: 'pier-wreck', from: 'pier', to: 'wreck', name: 'Out to the wall' },
  { id: 'wreck-temple', from: 'wreck', to: 'temple', name: 'The colonnade run' },
  { id: 'temple-pier', from: 'temple', to: 'pier', name: 'Home to the pier' },
  // (the lighthouse stands inland on the point: no swimmer reaches it. It is a flight, with the first seaplane)
  { id: 'pier-lighthouse', from: 'pier', to: 'lighthouse', name: 'Round the point', chapter: 4 },
];

export interface PassageRun {
  def: PassageDef;
  kind: string;
  /** seconds since the player left the start */
  t: number;
  /** best time for this kind, if any */
  best: number | null;
  /** flat [t, x, y, z, ...] samples of this run */
  path: number[];
  /** the best run's path, for the ghost */
  ghost: number[] | null;
}

export interface PassageEvents {
  started?: PassageRun;
  finished?: { run: PassageRun; seconds: number };
  abandoned?: PassageRun;
}

const SAMPLE_S = 0.25;
const GIVE_UP_S = 240;

export class Passages {
  run: PassageRun | null = null;
  private sampleAcc = 0;

  constructor(
    readonly defs: PassageDef[],
    private places: Places,
    private record: (key: string) => { bestS: number; ghost?: number[] } | undefined,
  ) {}

  /** The name of the record a run of this passage belongs to. By default `<kind>:<passage>`, as it
   *  has always been; the module sets `keyFor` so that a record is the body's and the course's own
   *  (progress/course.ts). */
  keyFor: ((def: PassageDef, kind: string) => string) | null = null;

  key(def: PassageDef, kind: string): string {
    return this.keyFor ? this.keyFor(def, kind) : `${kind}:${def.id}`;
  }

  /** call with the Places events of this frame */
  update(dt: number, at: Pose3, kind: string, ev: { entered: { id: string }[]; exited: { id: string }[] }): PassageEvents {
    const out: PassageEvents = {};
    // a change of travel kind mid-run is not a run
    if (this.run && this.run.kind !== kind) {
      out.abandoned = this.run;
      this.run = null;
    }
    for (const a of ev.entered) {
      if (this.run && this.run.def.to === a.id) {
        out.finished = { run: this.run, seconds: Math.round(this.run.t * 10) / 10 };
        this.run = null;
      } else if (this.run && this.run.def.from === a.id) {
        // back inside the start: not a run yet (it starts again on the way out)
        this.run = null;
      }
    }
    for (const l of ev.exited) {
      if (this.run) continue;
      // leaving a place starts a passage that begins there (places can overlap — the kelp wall stands over
      // the wreck — so nothing is "armed" on arrival: leaving is the whole trigger)
      const cands = this.defs.filter((d) => d.from === l.id && this.places.byId(d.to));
      if (cands.length) {
        // pick the destination the player is heading toward: the nearest far end
        let best = cands[0], bd = Infinity;
        for (const d of cands) {
          const to = this.places.byId(d.to)!;
          const dist = this.places.distance(to, at);
          if (dist < bd) { bd = dist; best = d; }
        }
        const rec = this.record(this.key(best, kind));
        this.run = { def: best, kind, t: 0, best: rec ? rec.bestS : null, path: [0, at.x, at.y, at.z], ghost: rec && rec.ghost ? rec.ghost : null };
        this.sampleAcc = 0;
        out.started = this.run;
      }
    }
    if (this.run) {
      this.run.t += dt;
      this.sampleAcc += dt;
      if (this.sampleAcc >= SAMPLE_S) {
        this.sampleAcc = 0;
        this.run.path.push(Math.round(this.run.t * 100) / 100, Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10, Math.round(at.z * 10) / 10);
      }
      if (this.run.t > GIVE_UP_S) {
        out.abandoned = this.run;
        this.run = null;
      }
    }
    return out;
  }

  /** where the ghost is now on the current run (null: no ghost, or it has already arrived) */
  ghostAt(): Pose3 | null {
    const r = this.run;
    if (!r || !r.ghost || r.ghost.length < 8) return null;
    const g = r.ghost;
    const n = g.length / 4;
    if (r.t >= g[(n - 1) * 4]) return null;
    let i = 1;
    while (i < n - 1 && g[i * 4] < r.t) i++;
    const t0 = g[(i - 1) * 4], t1 = g[i * 4];
    const k = t1 > t0 ? (r.t - t0) / (t1 - t0) : 0;
    const a = (i - 1) * 4, b = i * 4;
    return { x: g[a + 1] + (g[b + 1] - g[a + 1]) * k, y: g[a + 2] + (g[b + 2] - g[a + 2]) * k, z: g[a + 3] + (g[b + 3] - g[a + 3]) * k };
  }

  cancel(): void {
    this.run = null;
  }
}
