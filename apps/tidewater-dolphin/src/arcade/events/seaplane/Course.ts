// The pylon course — a circuit round the island in the spirit of the Schneider contests: a flying
// start across a line, pylons rounded on the outside, the clock stopped at the line again. Pure
// numbers (no engine, no DOM): tested in test/arcade/seaplane/course.ts.
//
// Frame: world metres, +x east, +z south (out to sea), y up. A heading χ points (sin χ, cos χ).
//
// The rules, in full:
//   · The clock starts when the aircraft crosses the start line in the air, flying east. No standing
//     start, no countdown: a flying start, as the contests had.
//   · Each pylon is rounded in order, anticlockwise seen from above (every turn is to the left, so the
//     island stays inside the turn). A pylon is ROUNDED when the aircraft crosses the line drawn
//     from the middle of the island out through the pylon on the far side of the pylon, and CUT when
//     she crosses it between the island and the pylon.
//   · The lap ends when she crosses the start line again, flying east, with every pylon behind her.
//   · A lap is CLEAN when no pylon was cut and her floats never touched the water. Only a clean lap
//     can be a best lap or leave a ghost. A lap that is not clean is still timed and shown.
//   · Touching the water, a mishap, or ten minutes without finishing gives the lap up.

export interface XZ { x: number; z: number }

export interface CourseDef {
  id: string;
  name: string;
  /** the middle of what the course goes round */
  centre: XZ;
  /** in the order they are rounded */
  pylons: XZ[];
  /** the start and finish line, from its island end to its sea end; it is crossed with `a` on the left */
  line: { a: XZ; b: XZ };
  /** lap length along the pylons, metres (for the read-outs) */
  lengthM: number;
}

const lap = (p: XZ[]): number => p.reduce((s, q, i) => s + Math.hypot(p[(i + 1) % p.length].x - q.x, p[(i + 1) % p.length].z - q.z), 0);

// Round the island. The island is about 1.1 km east to west and 1.3 km north to south, its middle
// near (40, -340), its mountain 287 m high; the pylons stand 350 m or more off its shores, over
// water deeper than 15 m (measured on the terrain, 2026-12-06). The line runs due south from off
// the lighthouse point out to sea, so that the left turn every take-off ends in crosses it.
const ISLAND_PYLONS: XZ[] = [{ x: 950, z: 620 }, { x: 950, z: -1300 }, { x: -870, z: -1300 }, { x: -870, z: 620 }];
export const ISLAND_COURSE: CourseDef = {
  id: 'island',
  name: 'Round the island',
  centre: { x: 40, z: -340 },
  pylons: ISLAND_PYLONS,
  line: { a: { x: 250, z: 400 }, b: { x: 250, z: 2400 } },
  lengthM: Math.round(lap(ISLAND_PYLONS)),
};

export const COURSES: Record<string, CourseDef> = { island: ISLAND_COURSE };

export type LapEvent =
  | { type: 'start'; lap: number }
  | { type: 'pylon'; pylon: number; clean: boolean; seconds: number }
  | { type: 'lap'; seconds: number; clean: boolean; cuts: number; splits: number[] }
  | { type: 'abandon'; why: 'water' | 'mishap' | 'time' | 'left' };

export interface LapState {
  /** a lap is being timed */
  running: boolean;
  /** seconds since the line */
  t: number;
  /** the pylon she is flying to (index), or pylons.length when only the line is left */
  next: number;
  cuts: number;
  /** the time at each pylon */
  splits: number[];
  /** laps started in this flight */
  laps: number;
}

/** how far along segment p→q the segment a→b is crossed (0..1), or -1 */
function crossing(p: XZ, q: XZ, a: XZ, b: XZ): { u: number; w: number } | null {
  const rx = q.x - p.x, rz = q.z - p.z, sx = b.x - a.x, sz = b.z - a.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const u = ((a.x - p.x) * sz - (a.z - p.z) * sx) / den;
  const w = ((a.x - p.x) * rz - (a.z - p.z) * rx) / den;
  return u >= 0 && u <= 1 ? { u, w } : null;
}

/** how far out along its ray a pylon's gate reaches (a pylon passed further out than this was not rounded: she is somewhere else) */
export const GATE_REACH = 2600;
const GIVE_UP_S = 600;

export class CourseRun {
  readonly state: LapState = { running: false, t: 0, next: 0, cuts: 0, splits: [], laps: 0 };
  private prev: XZ | null = null;

  constructor(readonly course: CourseDef) {}

  reset(): void {
    const s = this.state;
    s.running = false; s.t = 0; s.next = 0; s.cuts = 0; s.splits = [];
    this.prev = null;
  }

  /** Once a frame while an aircraft is in hand. `flying`: in the air; `ok`: no mishap in progress. */
  update(dt: number, at: XZ, flying: boolean, ok = true): LapEvent[] {
    const s = this.state, c = this.course, out: LapEvent[] = [];
    const prev = this.prev;
    this.prev = { x: at.x, z: at.z };
    if (s.running) {
      if (!ok) { this.reset(); out.push({ type: 'abandon', why: 'mishap' }); return out; }
      if (!flying) { this.reset(); out.push({ type: 'abandon', why: 'water' }); return out; }
      if (s.t + dt > GIVE_UP_S) { this.reset(); out.push({ type: 'abandon', why: 'time' }); return out; }
    }
    if (!prev || !flying || !ok) return out;
    // a jump (a tow, a reset) is not a flight path
    if (Math.hypot(at.x - prev.x, at.z - prev.z) > 60) return out;
    // ---- the line: crossed flying east (the island end on her left)
    const L = crossing(prev, at, c.line.a, c.line.b);
    const eastward = (at.x - prev.x) * (c.line.b.z - c.line.a.z) - (at.z - prev.z) * (c.line.b.x - c.line.a.x) > 0;
    if (L && L.w >= 0 && L.w <= 1 && eastward) {
      if (s.running && s.next >= c.pylons.length) {
        const seconds = s.t + dt * L.u;
        out.push({ type: 'lap', seconds, clean: s.cuts === 0, cuts: s.cuts, splits: s.splits.slice() });
        // the same crossing starts the next lap
        s.t = dt * (1 - L.u); s.next = 0; s.cuts = 0; s.splits = []; s.laps++;
        out.push({ type: 'start', lap: s.laps });
        return out;
      }
      if (!s.running) {
        s.running = true; s.t = dt * (1 - L.u); s.next = 0; s.cuts = 0; s.splits = []; s.laps++;
        out.push({ type: 'start', lap: s.laps });
        return out;
      }
      // (crossing the line again with pylons still to round: she has turned back or cut the whole course. The lap goes on.)
    }
    if (!s.running) return out;
    // ---- the pylon she is flying to: its gate is the ray from the middle of the island through it
    if (s.next < c.pylons.length) {
      const p = c.pylons[s.next];
      const dx = p.x - c.centre.x, dz = p.z - c.centre.z, d = Math.hypot(dx, dz);
      const far = { x: c.centre.x + (dx / d) * (d + GATE_REACH), z: c.centre.z + (dz / d) * (d + GATE_REACH) };
      const G = crossing(prev, at, c.centre, far);
      // anticlockwise seen from above: the island on her left as she crosses
      const anticlockwise = (at.x - prev.x) * dz - (at.z - prev.z) * dx > 0;
      if (G && G.w >= 0 && G.w <= 1 && anticlockwise) {
        const clean = G.w * (d + GATE_REACH) >= d;
        const seconds = s.t + dt * G.u;
        if (!clean) s.cuts++;
        s.splits.push(seconds);
        out.push({ type: 'pylon', pylon: s.next, clean, seconds });
        s.next++;
      }
    }
    s.t += dt;
    return out;
  }
}

/** m:ss.t */
export function lapText(seconds: number): string {
  const t = Math.max(0, seconds), m = Math.floor(t / 60), r = t - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
}

// ------------------------------------------------------------------ marks
//
// What a clean lap earns, per aircraft: low water (1) is any clean lap; the other two are times a
// player can see coming. They come from laps flown by the playtest policy's regular player
// (test/arcade/seaplane/sorties.ts, 2026-12-08; standard level of the aid unless said):
//
//   M.33     full power     wide line 128.7 s    turns begun early 98.2 s    (expert level: 94.7 s)
//   S.6B     full power     wide line  82.0 s    turns begun early 74.7 s    (expert level, wide: 76 s; her 72° turns then allow about 53 s)
//   M.C.72   cruise power   wide line 132.9 s    turns begun early 98.1 s    (expert level at full power, wide: 68.7 s)
//
// So high water (2) is a lap on a fair line, and spring tide (3) is a lap that needs the turns begun
// early, in the M.33; in the racers it needs the tighter turn only the expert level allows. The
// M.C.72 is the hardest to get round: at 700 km/h and the standard level's 60° of bank she turns on
// a radius of 2.7 km, wider than the course, so by the standard aid she is flown round at cruise
// power. She set her record in a straight line and never raced.
export const LAP_MARKS: Record<string, [number, number]> = {
  m33: [118, 104],
  s6b: [84, 72],
  mc72: [104, 72],
};

export function lapMark(craft: string, seconds: number, clean: boolean): 0 | 1 | 2 | 3 {
  if (!clean) return 0;
  const m = LAP_MARKS[craft] ?? LAP_MARKS.m33;
  return seconds <= m[1] ? 3 : seconds <= m[0] ? 2 : 1;
}
