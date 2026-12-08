// Regular rower in the rowboat: the regatta over 250 m.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-regatta-boat', describe: 'Regular rower in the rowboat: the regatta over 250 m.', seconds: 480, flags: 'crafts=scull,rowboat&rowEvent=regatta', goal: { boat: 'rowboat', plan: 'regatta', persona: 'regular', spm: 26, race: 2, limit: 330 } };
