// The same tour by a STANDING BODY: lean forward to dive deeper, stand upright to level off, lean back to climb, lean sideways to turn, kick to swim. It takes the standing start and the sea trial first.
//   node tools/playtest/play.mjs tidewater --policy=deep-tour-lean --inject [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-tour-lean', 'lean', 'tour', { describe: 'The tour of the drowned temple by a standing body, default settings. Target: as deep-tour-keys.', seconds: 230 });
