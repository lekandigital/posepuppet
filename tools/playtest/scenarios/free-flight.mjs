// Free flight (package v3, 2026-12-08): the three flying animals are free to choose and free to
// fly, with nothing asked. Played by the free flier, by body and by keyboard, in each animal the
// build registers; and by 02's own policy with its stand-in.
import { score } from './_lib.mjs';
const ANIMALS = [['murre', 'murre'], ['pteranodon', 'pteranodon'], ['butterfly', 'butterfly']];
export default {
  name: 'free-flight', title: 'Free flight',
  asks: 'A player who picks a flying animal and simply flies: the body is open from the first day (chapter one, chapters in force), nothing is asked or begun in the air, and it can be given up again. By body and by keyboard.',
  steps: [
    // whatever body of chapter 0 the build has first (05's animals; 02's stand-in with its flag)
    { id: 'first-body', policy: 'tw-freeflight', persona: 'freeflier', seconds: 240, flags: 'journey&standin=flyer' },
    { id: 'first-keyboard', policy: 'tw-freeflight', persona: 'keyboard', inject: false, seconds: 240, flags: 'journey&standin=flyer' },
    // each of 05's three by name, by body and by keyboard
    ...ANIMALS.flatMap(([id, craft]) => [
      { id: `${id}-body`, policy: 'tw-freeflight', persona: 'freeflier', seconds: 240, flags: 'journey', env: { LAB_ANIMAL: craft } },
      { id: `${id}-keyboard`, policy: 'tw-freeflight', persona: 'keyboard', inject: false, seconds: 240, flags: 'journey', env: { LAB_ANIMAL: craft } },
    ]),
    // 02's own: chosen before setting off and again mid-outing; the current waits; Luma bides
    { id: 'current-waits', policy: 'cur-freeflight', seconds: 900, date: '2026-12-21', says: '02\'s stand-in flyer' },
  ],
  columns: [
    { title: 'Body', value: (run) => score(run, 'body') },
    { title: 'Log', value: (run) => score(run, 'the log') },
    { title: 'Chosen', value: (run) => score(run, 'could be chosen') },
    { title: 'In the air', value: (run) => score(run, 'share of that in the air (above 2 m)') },
    { title: 'Asked in the air', value: (run) => score(run, 'asked of the player in the air') },
    { title: 'Begun by the flight', value: (run) => score(run, 'begun or ended because of the flight') },
    { title: 'Given up', value: (run) => score(run, 'gave the body up') },
  ],
  checks: ({ runs }) => {
    const flown = runs.filter((x) => x.run && x.passed !== null);
    if (!flown.length) return [{ ok: null, text: 'this tree has no body that asks nothing: 05 Bird\'s animals have not landed, and 02\'s stand-in is not here either' }];
    return [
      { ok: flown.every((x) => x.passed === true), text: `every free flight passed: open, nothing asked, nothing begun, given up again (${flown.filter((x) => x.passed).length} of ${flown.length})` },
      { ok: flown.some((x) => /keyboard/.test(x.id)) ? flown.filter((x) => /keyboard/.test(x.id)).every((x) => x.passed === true) : null, text: 'the same by keyboard, with no camera' },
      { ok: ANIMALS.every(([id]) => flown.some((x) => x.id.startsWith(id))) ? true : null, text: `all three animals were found by name (${ANIMALS.map(([id]) => `${id}: ${flown.some((x) => x.id.startsWith(id)) ? 'flown' : 'not in this tree'}`).join(', ')})` },
    ];
  },
  notes: ['The craft ids murre, pteranodon and butterfly are the lab\'s guess until 05 Bird registers its animals: if 05 names them otherwise, say so in REQUESTS.md and the three names in this file change.'],
};
