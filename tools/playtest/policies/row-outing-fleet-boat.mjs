// Regular rower in the ROWBOAT with the whole fleet at the float (no ?crafts=). (03 Oars, 2026-12-25.)
// (the player is tools/playtest/policies/row-outing.mjs with another goal and no flags of its own)
import base from './row-outing-boat.mjs';
import { withPicture } from './row-picture.mjs';
export default { ...base, name: 'row-outing-fleet-boat', describe: 'Regular rower, the whole fleet at the float: swim to the float, board the rowboat by raising both arms, row out round a mark and back, land and step off.', flags: '', policy: withPicture(base.policy) };
