// The scull's 500 m regatta by body in the sea of a day, WHERE THERE IS NO DIRECTOR (03 Oars, 2026-12-25).
//
// In the game that has 02's director the 500 m is not offered: it does not fit in the director's
// water, and inside an outing both boats race 250 m (docs/arcade/03-oars.md, "Stage B"). The 500 m
// bay course itself is unchanged, and the only way it is raced today is through rowing's own
// stand-in start (the day gate), which stands down when a director exists. So this run is played
// with ?noCurrent: A ROUTE THROUGH A FLAG, NOT THE DEFAULT GAME, and every record of it says so.
// Everything else is the default: the Moanara Isles (or ?world=legacy), the whole fleet at the
// float (no ?crafts=), 07's interface, and the sea 08 makes of the day given with --date=.
//
//   box.sh play row-regatta-sea --from=<a build> --policies=<game/03-oars> --date=2026-12-25 --capture
//
// (the player is tools/playtest/policies/row-outing.mjs with the regatta's goal; its score says the
// place, the time and how often the sea came over her deck ends)
import base from './row-regatta.mjs';
import { withPicture } from './row-picture.mjs';
export default { ...base, name: 'row-regatta-sea', describe: 'Regular rower in the scull, no director (?noCurrent), the whole fleet at the float: through the day gate into the 500 m regatta in the sea of the day (place and time; the sea over her deck ends).', flags: 'rowEvent=regatta&noCurrent', policy: withPicture(base.policy) };
