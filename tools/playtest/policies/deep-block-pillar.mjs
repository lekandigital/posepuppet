// NEGATIVE: by keyboard, straight at one of the temple's eight pillars from outside, held six seconds.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-pillar --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-pillar', 'keys', 'pillar', { describe: 'Held against a pillar of the temple. Target: it is met, and no part of the body is ever inside it.' });
