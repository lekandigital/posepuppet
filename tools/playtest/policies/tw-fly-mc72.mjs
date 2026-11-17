// The same flight as tw-fly, in the Macchi-Castoldi M.C.72 (contra-rotating propellers: no swing on the run).
import m33 from './tw-fly.mjs';
export default { ...m33, name: 'tw-fly-mc72', seconds: 580, describe: 'Swim to the float, board the Macchi-Castoldi M.C.72 by raising both arms, take off, climb, turn back, alight, taxi to the float and step off.', goal: { plane: 'mc72', climbTo: 180 } };
