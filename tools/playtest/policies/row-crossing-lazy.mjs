// Lazy rower in the scull: the crossing in half-length strokes (few metres for every stroke, no mark).
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-crossing-lazy', describe: 'Lazy rower in the scull: the crossing in half-length strokes (few metres for every stroke, no mark).', seconds: 360, flags: 'crafts=scull,rowboat&rowEvent=crossing', goal: { boat: 'scull', plan: 'crossing', persona: 'lazy', spm: 26, limit: 200 } };
