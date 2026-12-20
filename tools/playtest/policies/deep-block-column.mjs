// NEGATIVE: by keyboard, swim straight at a standing column at half its height and hold the keys there for six seconds. The column must stop or turn the dolphin: no part of the body inside the stone, ever.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-column --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-column', 'keys', 'column', { describe: 'Held against a standing column. Target: it is met, and no part of the body is ever inside it.' });
