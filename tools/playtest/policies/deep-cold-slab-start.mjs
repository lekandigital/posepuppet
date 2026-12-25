// A cold start raced from 08's named start at the head of the colonnade (bayStart=colonnade): at once, on the burst, under the roof stone.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-slab-start --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-slab-start', 'slab', { start: 'colonnade', seconds: 70, describe: "A cold start raced from 08's named start at the head of the colonnade (bayStart=colonnade): at once, on the burst, under the roof stone." });
