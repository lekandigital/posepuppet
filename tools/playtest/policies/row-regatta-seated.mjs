// Seated rower in the scull: the regatta, seated (the same marks within reach).
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-regatta-seated', describe: 'Seated rower in the scull: the regatta, seated (the same marks within reach).', seconds: 480, flags: 'crafts=scull,rowboat&rowEvent=regatta', goal: { boat: 'scull', plan: 'regatta', persona: 'seated', spm: 26, race: 2, limit: 330 }, performer: { framing: 'upper' } };
