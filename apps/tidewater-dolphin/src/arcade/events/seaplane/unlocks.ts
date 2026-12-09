// How the three aircraft open — conditions as data (prompt 02 The Current owns the log and decides
// when to show what; nothing here hides a craft). Pure: no DOM, no engine.
//
//   M.33     with the log's fourth chapter
//   S.6B     chapter six, and one clean lap of the island in the M.33
//   M.C.72   chapter six, and a clean lap of the island in the S.6B inside her second mark
//   Open bay opens all three (the `open` flag, the player's setting, or a test run).
//
// "The island" is the course of whichever world the game is in (Course.ts): a lap that earned an
// aircraft on one world's course keeps her open in the other.
import type { FlyProgress } from '../../craft/seaplane/flyProgress';
import { COURSES, ISLAND_COURSE, type CourseDef } from './Course';

export interface FlyUnlock {
  craft: string;
  /** the chapter of the log it waits for */
  chapter: number;
  /** what must have been flown first, if anything */
  lap?: { craft: string; /** inside that aircraft's second mark on the course flown */ inside?: boolean };
  /** said to the player while it is closed (for the course of the world in play) */
  how(course: CourseDef): string;
}

const mss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const FLY_UNLOCKS: FlyUnlock[] = [
  { craft: 'm33', chapter: 4, how: () => 'She is yours from the fourth chapter of the log.' },
  { craft: 's6b', chapter: 6, lap: { craft: 'm33' }, how: (c) => `Fly one clean lap ${c.name.replace(/^Round/, 'round')} in the M.33.` },
  { craft: 'mc72', chapter: 6, lap: { craft: 's6b', inside: true }, how: (c) => `Fly a clean lap ${c.name.replace(/^Round/, 'round')} in the S.6B in under ${mss(c.marks.s6b[0])}.` },
];

/** Is this aircraft open? `chapter`: where the log has reached; `open`: open bay. */
export function flyUnlocked(craft: string, at: { chapter: number; open: boolean }, fly: Pick<FlyProgress, 'laps'>, course: CourseDef = ISLAND_COURSE): { open: boolean; how: string } {
  const u = FLY_UNLOCKS.find((x) => x.craft === craft);
  if (!u || at.open) return { open: true, how: '' };
  if (at.chapter < u.chapter) return { open: false, how: u.how(course) };
  if (u.lap) {
    // a clean best lap on any course counts, measured against that course's own mark
    const lap = u.lap;
    const earned = Object.values(COURSES).some((c) => { const best = fly.laps[`${c.id}:${lap.craft}`]; return !!best && (!lap.inside || best.bestS <= (c.marks[lap.craft] ?? c.marks.m33)[0]); });
    if (!earned) return { open: false, how: u.how(course) };
  }
  return { open: true, how: '' };
}
