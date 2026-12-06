// A whole flight in the Macchi M.33, by body (the name Keel's records use). Since prompt 04 the
// flight itself is fly-sortie.mjs, flown here as its regular player at the standard level of the
// flying aid: swim to the float, board (both arms up), start (arms spread), be cast off, full
// power, hold her straight, lean back at flying speed, climb, fly out, turn back, close the
// throttle where the game says she will glide in from, alight, taxi back, close the throttle at
// the float and step off (both arms up).
// (tw-fly-s6b.mjs and tw-fly-mc72.mjs are the same flight in the racers.)
import sortie from './fly-sortie.mjs';
export const twFly = (plane, name, what) => ({
  ...sortie,
  name,
  describe: `Swim to the float, board the ${what} by raising both arms, take off, climb, turn back, alight, taxi to the float and step off.`,
  flags: 'assist=standard&persona=regular',
  goal: { ...sortie.goal, plane, persona: 'regular', assist: 'standard', seed: 1, laps: 0, climbTo: plane === 'm33' ? 80 : 120, outM: plane === 'm33' ? 1500 : 3000 },
});
export default twFly('m33', 'tw-fly', 'Macchi M.33');
