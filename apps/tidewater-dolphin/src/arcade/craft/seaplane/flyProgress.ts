// What the seaplanes keep of the player (the 'fly' section of the progress document), and the rule
// for how much the flying aid does. Pure data and one function: no DOM, no engine.
import type { AssistLevel } from './FlightPhysics';

export interface FlyLapRecord {
  /** best clean lap, seconds */
  bestS: number;
  /** that lap's path, for the ghost: the shared ghost format's samples (t, x, y, z, yaw; four a second) */
  ghost: number[];
  /** the time at each pylon on that lap */
  splits: number[];
  /** when it was flown (ISO date) */
  date: string;
}

// (a type alias, not an interface: progress.section() wants a plain record)
export type FlyProgress = {
  /** flights brought back to the float and stepped off from, and how many of those had no mishap */
  sorties: number;
  cleanSorties: number;
  /** the "flying is a rest" notice has been shown */
  toldRest: boolean;
  /** the player's own choice of aid ('auto': decided by the sorties flown). The gear sheet (07) may set it */
  assist: 'auto' | AssistLevel;
  /** best clean laps, by '<course>:<aircraft>' */
  laps: Record<string, FlyLapRecord>;
  /** clean laps flown in each aircraft, and touch-and-goes scored */
  cleanLaps: Record<string, number>;
  touches: number;
};

/** a fresh section (a function, so that no two documents share the inner objects) */
export const flyProgress = (): FlyProgress => ({ sorties: 0, cleanSorties: 0, toldRest: false, assist: 'auto', laps: {}, cleanLaps: {}, touches: 0 });

/** how many sorties without a mishap before the aid steps down from full to standard by itself */
export const SORTIES_TO_STANDARD = 3;

/** The level in force: the game's `assist` flag if it is set; else the player's choice; else full
 *  for a newcomer and standard once three sorties have come home without a mishap. Expert is never
 *  chosen for the player. */
export function assistFor(flag: string | null | undefined, p: Pick<FlyProgress, 'assist' | 'cleanSorties'>): AssistLevel {
  if (flag === 'full' || flag === 'standard' || flag === 'expert') return flag;
  if (p.assist === 'full' || p.assist === 'standard' || p.assist === 'expert') return p.assist;
  return p.cleanSorties >= SORTIES_TO_STANDARD ? 'standard' : 'full';
}
