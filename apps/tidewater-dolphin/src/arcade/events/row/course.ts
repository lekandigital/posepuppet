// Courses, ghost crews and marks for the rowing events — pure numbers (no engine, no DOM), tested
// in test/arcade/row/events.ts against Tidewater's own terrain.
//
// World frame: metres, +z out to sea, a heading ψ points along (sin ψ, cos ψ). The float lies along
// x from 14 to 54 at z ≈ −1.6; the bay is a horseshoe about 400 m wide (x −160 … 240) that opens
// to the sea at z ≈ 240.

export interface P2 { x: number; z: number }
/** the sea floor's height at a point (negative under water) */
export type Terrain = (x: number, z: number) => number;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** is there at least `depth` m of water all along the line a → b, and `half` m either side of it? */
export function clearWater(terrain: Terrain, a: P2, b: P2, depth = 1.2, half = 0, step = 6): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 1e-6) return -terrain(a.x, a.z) >= depth;
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  for (let d = 0; d <= len; d += step) {
    for (const o of half > 0 ? [-half, 0, half] : [0]) {
      if (-terrain(a.x + ux * d - uz * o, a.z + uz * d + ux * o) < depth) return false;
    }
  }
  return true;
}

// ------------------------------------------------------------------ the regatta's lanes

export interface Lane {
  /** the start and finish lines' middle, the heading rowed, the length */
  start: P2;
  finish: P2;
  psi: number;
  lengthM: number;
  /** metres between lane centres */
  laneM: number;
}

/** The regatta course, laid in real water (checked by the tests against Tidewater's own terrain: at
 *  least 3.5 m deep across four lanes, the run-in and the run-out): it starts 60 m off the west end
 *  of the float and runs straight out through the mouth of the bay. The rowboat races its first
 *  250 m, the scull the whole 500 m to the open sea. */
export const REGATTA: Record<'rowboat' | 'scull', Lane> = {
  rowboat: lane({ x: 5, z: 60 }, { x: 5, z: 310 }, 14),
  scull: lane({ x: 5, z: 60 }, { x: 5, z: 560 }, 14),
};

/** the gate off the float that begins the day's rowing event when a boat is rowed through it */
export const DAY_GATE = { x: 5, z: 32, psi: 0, width: 12 };

export function lane(start: P2, finish: P2, laneM: number): Lane {
  const dx = finish.x - start.x, dz = finish.z - start.z;
  return { start, finish, psi: Math.atan2(dx, dz), lengthM: Math.hypot(dx, dz), laneM };
}

/**
 * THE DIRECTOR'S LINE (2026-12-25). Inside an outing a race is rowed in the water 02's director
 * keeps: it ends an event whose player is more than 75 m from the course it laid for eight seconds
 * (director/Outing.ts), and its water ends at the offing, 336 m out. So a card asks for a course it
 * can lay, by name: these five anchors of its bay (director/bay.ts ANCHORS: mid (2, 78), colonnade
 * (6, 148), bowl (10, 212), mouth (8, 268), offing (12, 336)) lie within 4 m of one straight line,
 * 258 m long, from the middle of the bay out through its mouth, in both worlds (the Moanara cove was
 * laid on the original bay and keeps every one of them). The director puts its gate at the first
 * and hands the line back as the event's course; laneAlong() makes the race's lanes of it.
 *
 * The scull's 500 m (REGATTA.scull, out to z = 560) does not fit in that water: until the director
 * has a longer line, her race inside an outing is the 250 m of this one.
 */
export const DIRECTOR_LINE: readonly string[] = ['mid', 'colonnade', 'bowl', 'mouth', 'offing'];
/** where those anchors are (the director's own figures, kept here only so that the line can be checked against the terrain without the director) */
export const DIRECTOR_LINE_PTS: readonly P2[] = [{ x: 2, z: 78 }, { x: 6, z: 148 }, { x: 10, z: 212 }, { x: 8, z: 268 }, { x: 12, z: 336 }];

/**
 * Lanes along a course the director laid: from its gate toward the end of the course, when the
 * course is straight enough to race down (no point of it more than `bend` m from the straight line
 * between its ends) and at least `least` m long. The race is as long as the line holds, in whole
 * `step`s, and never longer than `most`. Null when the course bends or is too short: it is not a
 * regatta course.
 */
export function laneAlong(gate: P2, course: P2[], most: number, laneM: number, opts: { bend?: number; least?: number; step?: number } = {}): Lane | null {
  const bend = opts.bend ?? 12, least = opts.least ?? 150, step = opts.step ?? 50;
  if (course.length < 2) return null;
  const end = course[course.length - 1];
  const dx = end.x - gate.x, dz = end.z - gate.z, len = Math.hypot(dx, dz);
  if (len < least) return null;
  const ux = dx / len, uz = dz / len;
  for (const p of course) if (Math.abs(-(p.x - gate.x) * uz + (p.z - gate.z) * ux) > bend) return null;
  const L = Math.min(most, Math.floor((len + 0.5) / step) * step);
  if (L < least) return null;
  // (the length is the whole number asked for, not what the square root gives back)
  return { ...lane({ x: gate.x, z: gate.z }, { x: gate.x + ux * L, z: gate.z + uz * L }, laneM), lengthM: L };
}

/** where a point is on a course: metres along it from the start line, and metres to the right of its centre line */
export function along(c: Lane, p: P2): { d: number; off: number } {
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  const dx = p.x - c.start.x, dz = p.z - c.start.z;
  // right of the heading: (−cos ψ, sin ψ) is screen-right for a camera behind the boat
  return { d: dx * fx + dz * fz, off: -dx * fz + dz * fx };
}

/** the point `d` metres along a course and `off` metres to the right of its centre line */
export function pointOn(c: Lane, d: number, off = 0): P2 {
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  return { x: c.start.x + fx * d - fz * off, z: c.start.z + fz * d + fx * off };
}

// ------------------------------------------------------------------ ghost crews

export interface GhostCrew {
  name: string;
  /** which lane: the player's is 0; −1 is the next lane to the left, +1 and +2 to the right */
  lane: number;
  /** seconds this crew takes over the course */
  time: number;
  /** how it spends them: speed at the start and at the finish as shares of its mean speed (they average 1) */
  shape: [number, number];
  /** one line about it, for the result */
  says: string;
  /** a recorded row instead of a shape: metres along the course at each time, as pairs (t, d) in order
   *  (a rival's run in 02's ghost format becomes one through trackOf) */
  track?: number[];
}

/**
 * Three crews for a course of `lengthM` m, set against a `base` time: the player's own best over
 * this course if they have one, else the boat's par. One is a little slower and goes out hard, one
 * is the base itself and steady (with a best on record it IS the player's best row, under the name
 * "Your best"), one is a little quicker and comes through late. Prompt 09 will make crews from its
 * personas; they come in through this shape.
 */
export function ghostCrews(base: number, hasBest: boolean): GhostCrew[] {
  return [
    { name: 'Kestrel', lane: -1, time: base * 1.05, shape: [1.14, 0.86], says: 'went out hard and faded' },
    { name: hasBest ? 'Your best' : 'Heron', lane: 1, time: base, shape: [1, 1], says: hasBest ? 'your best row here' : 'held one pace throughout' },
    { name: 'Tern', lane: 2, time: base * 0.95, shape: [0.9, 1.1], says: 'came through in the second half' },
  ];
}

/** metres a crew has covered `t` seconds after the start (its speed changes evenly from shape[0] to shape[1] of its mean) */
export function ghostAt(g: GhostCrew, lengthM: number, t: number): number {
  if (t <= 0) return 0;
  if (t >= g.time) return lengthM;
  if (g.track && g.track.length >= 4) {
    const k = g.track;
    let i = 0;
    while (i + 2 < k.length - 2 && k[i + 2] <= t) i += 2;
    const span = k[i + 2] - k[i];
    const u = span > 0 ? clamp((t - k[i]) / span, 0, 1) : 0;
    return clamp(k[i + 1] + (k[i + 3] - k[i + 1]) * u, 0, lengthM);
  }
  const v = lengthM / g.time, u = t / g.time;
  // ∫ v (a + (b − a) u) dt
  return v * g.time * (g.shape[0] * u + ((g.shape[1] - g.shape[0]) * u * u) / 2);
}

/** the player's place when they finish in `time` s: 1 + the crews already home */
export function placeOf(time: number, crews: GhostCrew[]): number {
  return 1 + crews.filter((g) => g.time < time).length;
}

// ------------------------------------------------------------------ pars and marks

/**
 * What each boat is expected to do. SET FROM THE OFFLINE MODEL (the follow rower and the run, driven
 * by an idealised body signal: docs/arcade/03-oars.md has the table), not yet from body runs in the
 * page: re-set them from the first row-* policy runs.
 *
 *   scull, m/s at 20 / 24 / 28 a minute:   whole strokes 3.4 / 3.9 / 4.3   arms and trunk 3.2 / 3.5 / 3.6   half-length about 2
 *   rowboat, at 22 / 26 / 30:              whole 2.0 / 2.3 / 2.5           arms and trunk 2.0 / 2.2 / 2.3   half-length about 1.3
 */
export const PAR = {
  scull: {
    /** seconds for the 500 m from a flying start: a steady arms-and-trunk rower at 28 a minute takes
     *  about 147, a whole-stroke rower about 125. The three crews finish at 150, 143 and 136 */
    regatta: 143,
    /** metres made good for every stroke on a crossing: one, two and three marks. Whole strokes at
     *  24 a minute make 9.4; arms and trunk 8.4 at 24 and 9.3 at an unhurried 20; half-length under 5 */
    crossing: [6, 7.8, 9.2],
    /** boat speed at the tenth stroke of a power ten, m/s: whole strokes reach 4.6, arms and trunk 3.9, half-length 2 */
    ten: [3.4, 4, 4.4],
  },
  rowboat: {
    regatta: 110, // 250 m: arms and trunk at 28 a minute about 111 s through the real input chain, whole strokes about 105
    crossing: [3.6, 4.8, 5.8],
    ten: [2, 2.5, 2.6],
  },
} as const;

/** a mark from a number and its three thresholds, lowest first */
export function markFor(n: number, marks: readonly number[]): 0 | 1 | 2 | 3 {
  return (n >= marks[2] ? 3 : n >= marks[1] ? 2 : n >= marks[0] ? 1 : 0) as 0 | 1 | 2 | 3;
}

/** a regatta's mark from the place: first three, second two, third one */
export const markForPlace = (place: number): 0 | 1 | 2 | 3 => (place === 1 ? 3 : place === 2 ? 2 : place === 3 ? 1 : 0);

// ------------------------------------------------------------------ the crossing's far mark

/**
 * A far mark for a crossing from `from`: the furthest point within [near, far] metres that can be
 * rowed to in a straight line through open water, looked for round the compass starting with the
 * way the boat is pointing (so the mark is in front of the rower, not behind), and preferring a
 * named place when one lies in reach. Null when the boat is boxed in.
 */
export function farMark(terrain: Terrain, from: P2, psi: number, opts: { near?: number; far?: number; depth?: number; places?: (P2 & { id: string; name: string })[] } = {}): (P2 & { name: string; place?: string; distance: number }) | null {
  const near = opts.near ?? 180, far = opts.far ?? 320, depth = opts.depth ?? 1.4;
  // a named place the boat can be rowed straight to
  let best: (P2 & { name: string; place?: string; distance: number }) | null = null;
  for (const p of opts.places ?? []) {
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d < near || d > far + 60) continue;
    // stop 14 m short of the place itself (a stack, a wreck, a buoy: not a thing to row into)
    const k = (d - 14) / d;
    const q = { x: from.x + (p.x - from.x) * k, z: from.z + (p.z - from.z) * k };
    if (!clearWater(terrain, from, q, depth, 5)) continue;
    if (!best || d > best.distance) best = { ...q, name: p.name, place: p.id, distance: d - 14 };
  }
  if (best) return best;
  for (let d = far; d >= near; d -= 20) {
    for (let k = 0; k <= 18; k++) {
      for (const s of k === 0 ? [0] : [1, -1]) {
        const a = psi + s * k * (Math.PI / 18);
        const q = { x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d };
        if (clearWater(terrain, from, q, depth, 5)) return { ...q, name: 'the far mark', distance: d };
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ rivals (prompt 09), in 02's ghost format

/** a run in 02 The Current's ghost format, as far as rowing reads it: five numbers to a sample
 *  (t, x, y, z, yaw), in order of time */
export interface GhostRun { seconds: number; samples: number[]; by?: string }

/** A recorded row over a course as a crew: how far along the course it was at each sample, and its
 *  time (the moment it crossed the finish line, else the run's own length). Null when the run never
 *  reaches the last tenth of the course (it is a row of something else). */
export function crewFromRun(c: Lane, name: string, lane_: number, run: GhostRun): GhostCrew | null {
  const track: number[] = [];
  let time = run.seconds, far = 0, t0: number | null = null;
  for (let i = 0; i + 4 < run.samples.length + 1; i += 5) {
    const t = run.samples[i], d = along(c, { x: run.samples[i + 1], z: run.samples[i + 3] }).d;
    if (d < 0) continue; // before the start line
    if (t0 === null) t0 = t;
    const tt = t - t0;
    if (track.length >= 2) {
      const pd = track[track.length - 1], pt = track[track.length - 2];
      if (pd < c.lengthM && d >= c.lengthM && d > pd) time = pt + ((c.lengthM - pd) / (d - pd)) * (tt - pt);
    }
    track.push(tt, Math.min(Math.max(d, far), c.lengthM));
    far = Math.max(far, d);
  }
  if (far < 0.9 * c.lengthM || track.length < 8) return null;
  return { name, lane: lane_, time, shape: [1, 1], says: 'a rival\'s row here', track };
}
