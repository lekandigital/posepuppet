// A cold start raced: from the spawn, at once, on the burst, straight through the drowned bridge's middle arch, without waiting for the stone to be whole. Target: threaded, never inside stone, no block met.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-arch --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-arch', 'arch', { seconds: 110, describe: "A cold start raced: from the spawn, at once, on the burst, straight through the drowned bridge's middle arch, without waiting for the stone to be whole. Target: threaded, never inside stone, no block met." });
