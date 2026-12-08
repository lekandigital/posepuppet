// Lazy rower (half-length strokes) in the scull: the same outing. She moves, slowly, and never passes the first tier.
// (the player is tools/playtest/policies/row-outing.mjs with another goal)
import base from './row-outing.mjs';
export default { ...base, name: 'row-outing-lazy', describe: 'Lazy rower (half-length strokes) in the scull: the same outing. She moves, slowly, and never passes the first tier.', seconds: 420, flags: 'crafts=scull,rowboat', goal: { boat: 'scull', plan: 'outing', persona: 'lazy', mark: { x: -12, z: 46 }, spm: 26 } };
