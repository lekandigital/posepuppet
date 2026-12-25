// Regular rower in the scull with the WHOLE fleet at the float (no ?crafts=): the outing a player has in
// the default game: swim to the float, board the scull by raising both arms with the seaplanes moored
// beside her, row out round a mark and back, land and step off. (03 Oars, 2026-12-25.)
// (the player is tools/playtest/policies/row-outing.mjs with no flags of its own)
import base from './row-outing.mjs';
import { withPicture } from './row-picture.mjs';
export default { ...base, name: 'row-outing-fleet', describe: 'Regular rower, the whole fleet at the float: swim to the float, board the scull by raising both arms, row out round a mark 70 m off and back, land and step off.', flags: '', policy: withPicture(base.policy) };
