// Swimming under water, against Lekan's feedback of 2026-12-20 (09 Playtest Lab). The routes and the
// divers are 19 Underwater's own policies (deep-*: it lays each route from where the ruins stand in
// the world it finds itself in). What the lab adds is what each run is REQUIRED to show, read from
// the game's own `deep` state at every sampled frame and not from the policy's account of itself:
// how deep the dolphin really went, that its body was never inside stone, that the camera's eye was
// never inside stone, that a test which swims at a wall really met it, and that it came back up.
// On a tree without 19's work every step says "not in this tree".
import { score } from './_lib.mjs';
const D = (run) => (run && run.facts ? run.facts.deep : null);
const tour = ['deep-reached:12', 'no-penetration', 'camera-clear', 'surfaced'], wall = ['touched-stone', 'no-penetration', 'camera-clear'];
export default {
  name: 'focus-swimming', title: 'Swimming: the drowned colonnade, the seafloor and back; walls; the camera',
  asks: 'Can the dolphin be swum down the colonnade to the floor and back by keys and by body, does stone stop it without ever letting it in, at speed too, and does the camera stay out of the stone?',
  steps: [
    { id: 'tour-keys', policy: 'deep-tour-keys', requires: tour, capture: true, says: 'keyboard' },
    { id: 'tour-lean', policy: 'deep-tour-lean', requires: tour, says: 'a standing body' },
    { id: 'tour-point', policy: 'deep-tour-point', requires: tour, says: 'a waist-up body' },
    { id: 'tour-keys-expert', policy: 'deep-tour-keys', requires: tour, flags: 'assist=expert', says: 'keyboard, assist off' },
    { id: 'column', policy: 'deep-block-column', requires: wall, says: 'keyboard' },
    { id: 'column-fast', policy: 'deep-block-column-fast', requires: wall, says: 'keyboard, at speed' },
    { id: 'pillar', policy: 'deep-block-pillar', requires: wall, says: 'keyboard' },
    { id: 'roof', policy: 'deep-block-roof', requires: ['no-penetration', 'camera-clear'], says: 'keyboard' },
    { id: 'bed', policy: 'deep-block-bed', requires: ['deep-reached:8', 'camera-clear'], says: 'keyboard' },
    { id: 'tour-keys-old', policy: 'deep-tour-keys', flags: 'deep=off', says: 'keyboard, the layer off (the parent build\'s behaviour, to compare)' },
  ],
  columns: [{ title: 'Deepest m', value: (run) => D(run)?.maxDepthM }, { title: 'Least water to stone m', value: (run) => D(run)?.minStoneM }, { title: 'Touches', value: (run) => D(run)?.touches },
    { title: 'Camera eye m', value: (run) => D(run)?.minEyeM }, { title: 'Boom least', value: (run) => D(run)?.minBoom }, { title: 'Ended at m', value: (run) => D(run)?.endDepthM }, { title: 'The policy says', value: (run) => String(score(run, 'verdict') ?? run.verdict ?? '').slice(0, 60) }],
  notes: ['Not covered by any route here: an OBLIQUE impact (every blocking route swims straight at its stone). Asked of 19 in COORDINATION/REQUESTS.md.', '"tour-keys-old" turns the underwater layer off: it is there to show what changed, and is expected to behave as the parent build did.'],
};
