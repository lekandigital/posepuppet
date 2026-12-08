// Regular rower in the rowboat: swim to the float, board, row out round a mark 45 m off and back, land and step off.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-outing-boat', describe: 'Regular rower in the rowboat: swim to the float, board, row out round a mark 45 m off and back, land and step off.', seconds: 330, flags: 'crafts=scull,rowboat', goal: { boat: 'rowboat', plan: 'outing', persona: 'regular', mark: { x: 12, z: 34 }, spm: 26 } };
