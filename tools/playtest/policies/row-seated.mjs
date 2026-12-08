// Seated rower (framed from the waist up) in the scull: board, row out round a mark and back, hold water with the arms out wide, step off; reaches the top tier seated.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-seated', describe: 'Seated rower (framed from the waist up) in the scull: board, row out round a mark and back, hold water with the arms out wide, step off; reaches the top tier seated.', seconds: 330, flags: 'crafts=scull,rowboat', goal: { boat: 'scull', plan: 'outing', persona: 'seated', mark: { x: -12, z: 46 }, spm: 24 }, performer: { framing: 'upper' } };
