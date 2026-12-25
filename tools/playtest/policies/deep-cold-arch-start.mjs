// A cold start raced from 08's named start beside the bridge (bayStart=bridge): at once, on the burst, through the middle arch. The dolphin is thirty metres from the stone when the page hands it over.
//   node tools/playtest/play.mjs tidewater --policy=deep-cold-arch-start --inject --persona=keyboard        (add --flags=world=legacy for the original island)
import { coldPolicy } from './deep-cold-personas.mjs';
export default coldPolicy('deep-cold-arch-start', 'arch', { start: 'bridge', seconds: 70, describe: "A cold start raced from 08's named start beside the bridge (bayStart=bridge): at once, on the burst, through the middle arch. The dolphin is thirty metres from the stone when the page hands it over." });
