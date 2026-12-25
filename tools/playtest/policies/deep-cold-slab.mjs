// A cold start raced: from the spawn, at once, on the burst, down the colonnade and under the roof stone, without waiting for the stone to be whole. Target: threaded, never inside stone, no block met.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-slab --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-slab', 'slab', { seconds: 110, describe: "A cold start raced: from the spawn, at once, on the burst, down the colonnade and under the roof stone, without waiting for the stone to be whole. Target: threaded, never inside stone, no block met." });
