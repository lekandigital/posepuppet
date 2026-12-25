// A cold start raced: from the spawn, at once, on the burst, to the sea stack at the surface and held six seconds, without waiting for the stone to be whole. Target: met, never inside it.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-stack --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-stack', 'stack', { seconds: 130, describe: "A cold start raced: from the spawn, at once, on the burst, to the sea stack at the surface and held six seconds, without waiting for the stone to be whole. Target: met, never inside it." });
