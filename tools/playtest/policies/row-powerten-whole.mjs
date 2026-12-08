// Whole-stroke rower in the scull: the power ten with the hips and knees bending.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-powerten-whole', describe: 'Whole-stroke rower in the scull: the power ten with the hips and knees bending.', seconds: 240, flags: 'crafts=scull,rowboat&rowEvent=powerten', goal: { boat: 'scull', plan: 'powerten', persona: 'whole', spm: 24, limit: 90 } };
