// Regular rower in the scull: through the day gate into the regatta (500 m in lanes against three ghost crews; place and time).
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-regatta', describe: 'Regular rower in the scull: through the day gate into the regatta (500 m in lanes against three ghost crews; place and time).', seconds: 480, flags: 'crafts=scull,rowboat&rowEvent=regatta', goal: { boat: 'scull', plan: 'regatta', persona: 'regular', spm: 26, race: 2, limit: 330 } };
