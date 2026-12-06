// How the three aircraft open — conditions as data (prompt 02 The Current owns the log and decides
// when to show what; nothing here hides a craft). Pure: no DOM, no engine.
//
//   M.33     with the log's fourth chapter
//   S.6B     chapter six, and one clean lap of the island in the M.33
//   M.C.72   chapter six, and a clean lap of the island in the S.6B inside her second mark
//   Open bay opens all three (the `open` flag, the player's setting, or a test run).
import type { FlyProgress } from '../../craft/seaplane/flyProgress';
import { LAP_MARKS } from './Course';

export interface FlyUnlock {
  craft: string;
  /** the chapter of the log it waits for */
  chapter: number;
  /** what must have been flown first, if anything */
  lap?: { course: string; craft: string; underS?: number };
  /** said to the player while it is closed */
  how: string;
}

export const FLY_UNLOCKS: FlyUnlock[] = [
  { craft: 'm33', chapter: 4, how: 'She is yours from the fourth chapter of the log.' },
  { craft: 's6b', chapter: 6, lap: { course: 'island', craft: 'm33' }, how: 'Fly one clean lap round the island in the M.33.' },
  { craft: 'mc72', chapter: 6, lap: { course: 'island', craft: 's6b', underS: LAP_MARKS.s6b[0] }, how: `Fly a clean lap round the island in the S.6B in under ${Math.floor(LAP_MARKS.s6b[0] / 60)}:${String(LAP_MARKS.s6b[0] % 60).padStart(2, '0')}.` },
];

/** Is this aircraft open? `chapter`: where the log has reached; `open`: open bay. */
export function flyUnlocked(craft: string, at: { chapter: number; open: boolean }, fly: Pick<FlyProgress, 'laps'>): { open: boolean; how: string } {
  const u = FLY_UNLOCKS.find((x) => x.craft === craft);
  if (!u || at.open) return { open: true, how: '' };
  if (at.chapter < u.chapter) return { open: false, how: u.how };
  if (u.lap) {
    const best = fly.laps[`${u.lap.course}:${u.lap.craft}`];
    if (!best || (u.lap.underS !== undefined && best.bestS > u.lap.underS)) return { open: false, how: u.how };
  }
  return { open: true, how: '' };
}
