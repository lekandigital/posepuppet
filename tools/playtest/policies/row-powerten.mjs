// Regular rower in the scull: through the day gate into the power ten (ten strokes, her speed at the tenth).
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-powerten', describe: 'Regular rower in the scull: through the day gate into the power ten (ten strokes, her speed at the tenth).', seconds: 240, flags: 'crafts=scull,rowboat&rowEvent=powerten', goal: { boat: 'scull', plan: 'powerten', persona: 'regular', spm: 24, limit: 90 } };
