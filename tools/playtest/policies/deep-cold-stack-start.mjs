// A cold start raced from 08's named start off the sea stack (bayStart=stack): at once, on the burst, to the stack at the surface, held six seconds.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-stack-start --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-stack-start', 'stack', { start: 'stack', seconds: 80, describe: "A cold start raced from 08's named start off the sea stack (bayStart=stack): at once, on the burst, to the stack at the surface, held six seconds." });
