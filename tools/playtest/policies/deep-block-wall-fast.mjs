// NEGATIVE, at speed: by keyboard, on the burst (Shift: 9 m/s) for the last ten metres, straight into the west face of the
// long leg of the ruined wall's corner, the heading held into it six seconds. A result only if the FIRST stone met was
// that corner's own (within 1.8 m of its two legs), met at 7 m/s or more and not as a brush along it: else SKIP, play it again.
//   node tools/playtest/play.mjs tidewater --policy=deep-block-wall-fast --inject --persona=keyboard [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-block-wall-fast', 'keys', 'wall', { describe: "Run straight into the ruined wall at burst speed and held against it. Target: the first stone met is the wall's own corner, at 7 m/s or more at first contact, and no part of the body is ever inside it (else SKIP: play it again).", fast: true });
