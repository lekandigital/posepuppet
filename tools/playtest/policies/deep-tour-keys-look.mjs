// deep-tour-keys-look: the keyboard tour with the POINTER dragging the view round and round the whole way (Tidewater 19, 2026-12-22;
// the diver is deep-personas.mjs). A pointer only looks: the drag goes through the page's own mouse handlers and turns the camera round
// the dolphin; the route is the keyboard tour's. A pointer result only if the page's camera was in fact turned at least once round.
//   node tools/playtest/play.mjs tidewater --policy=deep-tour-keys-look --inject --persona=keyboard [--capture]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-tour-keys-look', 'keys', 'tour', { goal: { drag: true }, describe: 'The tour of the drowned temple by keyboard while the pointer drags the view round the dolphin without stopping (a turn every five seconds, tipped up and down). Target: the tour as without the pointer, the view in fact turned, and the camera\'s eye never in stone.' });
