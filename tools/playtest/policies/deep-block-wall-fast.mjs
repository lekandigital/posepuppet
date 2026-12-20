// NEGATIVE, at speed: by keyboard with Shift held (the burst: 9 m/s), straight at the ruined wall, held six seconds.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-wall-fast --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-wall-fast', 'keys', 'wall', { describe: 'Held against the ruined wall at burst speed. Target: it is met, and no part of the body is ever inside it.', fast: true });
