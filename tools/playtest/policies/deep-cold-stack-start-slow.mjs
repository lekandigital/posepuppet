// As deep-cold-stack-start on a page that draws slowly: the page is kept busy 24 ms at every look of the racer (thirty a second), which leaves it about twenty frames a second.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-stack-start-slow --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-stack-start-slow', 'stack', { start: 'stack', seconds: 100, burnMs: 24, describe: "As deep-cold-stack-start on a page that draws slowly: the page is kept busy 24 ms at every look of the racer (thirty a second), which leaves it about twenty frames a second." });
