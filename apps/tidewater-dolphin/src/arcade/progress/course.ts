// The course a timed run was made over, and whether a kept run may be compared with it or shown
// beside it. Pure.
//
// A best time, a par, a mark and a ghost mean something only on the course they were made over, in
// the body they were made in. The same passage is a different course when its ends are somewhere
// else (the Moanara Isles put the lighthouse on another head; 08 The Bay re-sites a place), when it
// is run in another body (the M.C.72 is not the M.33, a scull is not the rowboat), or when what a
// result means changes. So:
//
//   courseKey     body, world, route and rules, as one string. Kept with every record and ghost
//                 made from 2026-12-24 on.
//   recordKeyFor  which record a run belongs to. A record is never moved, renamed or deleted: a run
//                 over a course that is not the one a record was made over gets a record of its own
//                 beside it, and with it its own par, marks and ghost.
//   ghostFits     a ghost is shown only over the course it was made on: its key says so, or, for one
//                 kept before there were keys, its own path does (it sets off from this course's
//                 start and arrives at its end). It is never sent down a changed course.

import { GHOST_STRIDE, type GhostRun } from './ghost';

/** what a result means: raise it when a passage or a fixed event is timed or judged differently */
export const COURSE_RULES = 1;

export interface CourseEnd { x: number; z: number; radius?: number }
export interface CourseSpec {
  /** 'passage:wreck-temple' | 'event:lighthouse-run' */
  on: string;
  /** who runs it: 'dolphin', or the craft's id ('scull', 'm33') */
  body: string;
  /** 'original' | 'moanara' */
  world: string;
  /** the route: its two ends, or every point of a fixed course */
  route: { x: number; z: number }[];
}

const r0 = (v: number): number => Math.round(v);

/** body, world, route and rules as one string (the route to the metre) */
export function courseKey(c: CourseSpec): string {
  return `${c.on}|${c.body}|${c.world}|${c.route.map((p) => `${r0(p.x)},${r0(p.z)}`).join('>')}|r${COURSE_RULES}`;
}

/** a short stable tag of a course key, for a record's name */
export function courseTag(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** how far outside a place's own radius a run may begin or end and still be a run between those places, metres (a run is timed from leaving one to entering the other) */
export const END_SLACK_M = 18;

/** does a recorded path run from `from` to `to`: its first sample by the start, its last by the end.
 *  `stride`: numbers per sample (4 for a version 1 path [t, x, y, z], 5 for a ghost [t, x, y, z, yaw]). */
export function pathFits(samples: number[] | null | undefined, stride: number, from: CourseEnd, to: CourseEnd): boolean {
  if (!Array.isArray(samples) || samples.length < stride * 2 || samples.length % stride !== 0) return false;
  const n = samples.length / stride, a = 0, b = (n - 1) * stride;
  const d0 = Math.hypot(samples[a + 1] - from.x, samples[a + 3] - from.z), d1 = Math.hypot(samples[b + 1] - to.x, samples[b + 3] - to.z);
  return d0 <= (from.radius ?? 0) + END_SLACK_M && d1 <= (to.radius ?? 0) + END_SLACK_M;
}

export interface CourseNow { key: string; body: string; kind: string; from: CourseEnd; to: CourseEnd; world: string }

/** May this ghost be shown beside a player on this course? And if not, why (for the record). */
export function ghostFits(run: GhostRun | null | undefined, c: CourseNow): { ok: boolean; why: string } {
  if (!run) return { ok: false, why: 'no run' };
  // a swimmer's run is never a rower's ghost, nor a flier's
  if (run.kind !== c.kind) return { ok: false, why: `it was made by ${run.kind}, and this is ${c.kind}` };
  if (run.body && run.body !== c.body) return { ok: false, why: `it was made in the ${run.body}, and this is the ${c.body}` };
  if (run.course) return run.course === c.key ? { ok: true, why: 'the same course' } : { ok: false, why: 'it was made over another course' };
  // kept before there were keys: its own path has to say it is this course; and only a swimmer's body is certain (the dolphin is the only one)
  if (!run.body && c.kind !== 'swim') return { ok: false, why: 'the body it was made in was not kept' };
  return pathFits(run.samples, GHOST_STRIDE, c.from, c.to) ? { ok: true, why: 'its path runs this course' } : { ok: false, why: 'its path does not run this course' };
}

/** what a passage record says of itself (core/Progress.ts PassageRecord) */
export interface RecordLike { bestS: number; ghost?: number[]; course?: string; body?: string }

/** Which record a run of this course belongs to, among those kept. `base` is the record's plain name:
 *  `swim:<passage>` for the dolphin (as it has always been), `<kind>:<passage>:<body>` for a craft
 *  (a craft's run was kept as `<kind>:<passage>` before 2026-12-24, with no word of which craft: those
 *  stay as they are and are compared with nothing). If the record at `base` was made over another
 *  course, this course's record is `base~<tag>`: beside it, never in its place. */
export function recordKeyFor(records: Record<string, RecordLike | undefined>, base: string, c: CourseNow): { key: string; own: boolean; why: string } {
  const rec = records[base];
  if (!rec) return { key: base, own: true, why: 'nothing kept yet' };
  if (rec.course) return rec.course === c.key ? { key: base, own: true, why: 'the same course' } : { key: `${base}~${courseTag(c.key)}`, own: false, why: 'the record by that name is another course\'s' };
  // a record from before there were keys
  if (rec.ghost) return pathFits(rec.ghost, 4, c.from, c.to) ? { key: base, own: true, why: 'its path runs this course' } : { key: `${base}~${courseTag(c.key)}`, own: false, why: 'the record by that name was made over another course' };
  // no path was kept with it: it can only have been made in the world there was then
  return c.world === 'original' ? { key: base, own: true, why: 'kept before paths were, in the only world there was' } : { key: `${base}~${courseTag(c.key)}`, own: false, why: 'the record by that name was made in the other world' };
}

/** the plain name of a passage's record for a body */
export function passageBase(kind: string, passageId: string, body: string): string {
  return kind === 'swim' ? `${kind}:${passageId}` : `${kind}:${passageId}:${body}`;
}
