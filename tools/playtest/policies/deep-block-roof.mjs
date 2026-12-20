// NEGATIVE: by keyboard, swim in under the temple's roof and hold the climb (S) for six seconds. The roof must hold the dolphin down: it may slide out from under it, never through it.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-roof --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-roof', 'keys', 'roof', { describe: 'The climb held under the temple roof. Target: inside the plan of the temple the dolphin never rises past the underside of the roof.' });
