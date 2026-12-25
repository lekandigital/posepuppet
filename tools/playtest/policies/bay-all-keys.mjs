// The first route, then every other place a dolphin can reach, then the five finishing places, in one swim by keys.
// Target: under the arch, under the roof stone and through the temple; thirteen places arrived at; five finishing
// places reached; never in stone. (bay-route-keys, bay-places-keys and bay-finishes-keys in one play slot.)
//   node tools/playtest/play.mjs tidewater --policy=bay-all-keys --inject --persona=keyboard
import { bayPolicy } from './bay-personas.mjs';
export default bayPolicy('bay-all-keys', 'keys', 'all', { seconds: 720, describe: 'The first route, every other place a dolphin can reach and the five finishing places, in one swim by keys.' });
