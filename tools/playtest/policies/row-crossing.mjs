// Regular rower in the scull: through the day gate into the crossing (long steady strokes to a far mark; metres for every stroke).
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-crossing', describe: 'Regular rower in the scull: through the day gate into the crossing (long steady strokes to a far mark; metres for every stroke).', seconds: 330, flags: 'crafts=scull,rowboat&rowEvent=crossing', goal: { boat: 'scull', plan: 'crossing', persona: 'regular', spm: 22, limit: 200 } };
