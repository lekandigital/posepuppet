// The two gentler events' numbers and marks (pure: the cards themselves are in module.ts).
//
//   touch and go     touch the water as near the buoy as you can, and fly on. The number is the
//                    distance from the buoy at the first touch, in metres (lower is better). It only
//                    counts if she flew on.
//   scenic return    bring her home, alight off the bay and let her run to rest by the mark. The
//                    number is how far from the mark she came to rest, in metres (lower is better).
import { ALIGHT_AT } from '../../craft/seaplane/Sortie';

/** where a touch-and-go is aimed: on the line she comes home by, 390 m beyond the resting mark, in open water */
export const TOUCH_AT = { x: ALIGHT_AT.x, z: 640 };
/** metres from the buoy for high water and for spring tide */
export const TOUCH_MARKS: [number, number] = [150, 60];
/** metres from the resting mark for high water and for spring tide */
export const RETURN_MARKS: [number, number] = [300, 120];

export function touchMark(metres: number | null, flewOn: boolean): 0 | 1 | 2 | 3 {
  if (metres === null || !flewOn) return 0;
  return metres <= TOUCH_MARKS[1] ? 3 : metres <= TOUCH_MARKS[0] ? 2 : 1;
}

export function returnMark(metres: number | null): 0 | 1 | 2 | 3 {
  if (metres === null) return 0;
  return metres <= RETURN_MARKS[1] ? 3 : metres <= RETURN_MARKS[0] ? 2 : 1;
}
