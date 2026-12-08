// Whole-stroke rower (hips and knees bending) in the scull: the same outing; reaches the top tier.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-outing-whole', describe: 'Whole-stroke rower (hips and knees bending) in the scull: the same outing; reaches the top tier.', seconds: 330, flags: 'crafts=scull,rowboat', goal: { boat: 'scull', plan: 'outing', persona: 'whole', mark: { x: -12, z: 46 }, spm: 24 } };
