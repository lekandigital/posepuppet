// As deep-cold-arch-start on a page that draws slowly: the page is kept busy 24 ms at every look of the racer (thirty a second), which leaves it about twenty frames a second.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-arch-start-slow --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-arch-start-slow', 'arch', { start: 'bridge', seconds: 90, burnMs: 24, describe: "As deep-cold-arch-start on a page that draws slowly: the page is kept busy 24 ms at every look of the racer (thirty a second), which leaves it about twenty frames a second." });
