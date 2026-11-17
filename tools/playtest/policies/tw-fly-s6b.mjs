// The same flight as tw-fly, in the Supermarine S.6B: a much faster aircraft, so a longer run, a
// wider turn and a far longer way down (she is brought back from several kilometres out).
import m33 from './tw-fly.mjs';
export default { ...m33, name: 'tw-fly-s6b', seconds: 580, describe: 'Swim to the float, board the Supermarine S.6B by raising both arms, take off, climb, turn back, alight, taxi to the float and step off.', goal: { plane: 's6b', climbTo: 180 } };
