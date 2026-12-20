// The underwater tour by KEYBOARD (W / S, A / D, Space, X): surface, down the colonnade, the basin floor, a level pass and a pause, under the temple roof, a slow turn round it, past the ruined wall, up to open water. Full Assist (the default), no debug flag.
//   node tools/playtest/play.mjs tidewater --policy=deep-tour-keys --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-tour-keys', 'keys', 'tour', { describe: 'The tour of the drowned temple by keyboard, default settings. Target: every leg reached, within 2 m of the basin floor, under the roof, never inside stone, no leap.' });
