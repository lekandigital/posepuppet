// Choosing the monarch by body at the float: bird-choose with the other animal (its spot is twelve metres further out to sea).
//   node tools/playtest/play.mjs tidewater --policy=bird-choose-butterfly --inject
import base from './bird-choose.mjs';
export default { ...base, name: 'bird-choose-butterfly', describe: 'Swim to the monarch\'s spot on the water seaward of the float\'s west end and raise both arms: the player becomes the monarch, at rest where it lives.', goal: { animal: 'butterfly' } };
