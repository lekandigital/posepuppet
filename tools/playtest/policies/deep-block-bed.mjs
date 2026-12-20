// NEGATIVE: by keyboard, hold the dive (W) from the surface to the bed over open sand and keep holding. The bed must hold the dolphin up: no part of the body in the sand, the nose level along it.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-bed --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-bed', 'keys', 'bed', { describe: 'The dive held to the bed and on. Target: the bed reached, and no part of the body within 3 cm of it.' });
