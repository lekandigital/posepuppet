// The same tour by a WAIST-UP body (a seated player is read the same way): one arm held out ahead to dive deeper, lean back to climb. NEEDS a one-arm pose in the harness (requested of 09, COORDINATION/REQUESTS.md 2026-12-20); until then it passes only in the offline player (test/arcade/underwater/route.ts).
//   node tools/playtest/play.mjs tidewater --policy=deep-tour-point --inject [--capture] [--flags=deep=off  (the parent build's behaviour, to compare)]
import { deepPolicy } from './deep-personas.mjs';
export default deepPolicy('deep-tour-point', 'point', 'tour', { describe: 'The tour of the drowned temple by a waist-up body. Target: as deep-tour-keys.', seconds: 230 });
