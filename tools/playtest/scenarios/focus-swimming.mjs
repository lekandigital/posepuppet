// Swimming under water, against Lekan's feedback of 2026-12-20 and his list of 2026-12-21 (09 Playtest
// Lab). The routes and the divers are 19 Underwater's own policies (deep-*: each route is laid from where
// the ruins stand in the world the page is in). What the lab adds is what each run is REQUIRED to show,
// read from the game's own `deep` state at every sampled frame AND from that state's own minima over
// every frame the page drew, never from the policy's account of itself (lib/facts.mjs has each):
//   the tours         deep enough, the body never in stone, never in the bed, the camera's eye never in
//                     stone, and back up
//   the impacts       each its own step and its own judgement: a standing COLUMN, a temple PILLAR, the
//                     ruined WALL at the burst's speed, the wall ON THE SLANT (the lab's route, two ways
//                     round). Each must really have MET its stone: a line that missed is "not in this
//                     build / nothing tested" (19's policies say SKIP; the lab's touched-stone makes a
//                     claimed PASS without contact a failure). The fast one must have arrived fast.
//   getting away      held against a column, then turned and swum off: the dolphin must get clear
//   the roof, the bed the climb held under the roof, the dive held into the bed
//   THE CONTROL       the same keyboard tour with the new layer switched off (deep=off). It shows the
//                     parent build's behaviour beside the new one. It is expected to FAIL, is counted
//                     as neither a pass nor a failure, and is never a test of the new layer.
// Second version, 2026-12-21. The first (2026-12-20) named a step "column-fast" for a policy that does
// not exist (19's fast route is the WALL: deep-block-wall-fast), had no check of the bed, let the body
// be 5 cm inside stone, and listed the layer-off run among the tests.
// On a tree without 19's work every step says "not in this tree".
import { score } from './_lib.mjs';
const D = (run) => (run && run.facts ? run.facts.deep : null);
const safe = ['no-penetration', 'camera-clear', 'above-bed'];
const tour = ['deep-reached:12', ...safe, 'surfaced'], met = ['touched-stone', ...safe];
// 19's oblique routes: met on the slant (measured), slid on, never inside, and away afterwards. With the turn held INTO the
// wall a slide is not asked for; into the inside corner neither the angle nor a slide is (two faces are met)
const glance = [...met, 'oblique-impact', 'slid', 'got-away'], steer = [...met, 'oblique-impact', 'got-away'], corner = [...met, 'got-away'];
export default {
  name: 'focus-swimming', title: 'Swimming: the drowned colonnade to the floor and back; stone met head-on, fast, on the slant; getting away; the camera',
  asks: 'Can the dolphin be swum down the colonnade to the floor and back by keys and by each kind of body; does stone stop it without ever letting it in, head-on, at speed and on the slant; does the bed hold it up; can it get away from stone it was held against; and do the body and the camera\'s eye stay out of the stone throughout?',
  steps: [
    { id: 'tour-keys', policy: 'deep-tour-keys', requires: tour, capture: true, says: 'keyboard' },
    { id: 'tour-lean', policy: 'deep-tour-lean', requires: tour, says: 'a standing body' },
    { id: 'tour-point', policy: 'deep-tour-point', requires: tour, says: 'a waist-up body, one arm pointed to dive' },
    { id: 'tour-keys-expert', policy: 'deep-tour-keys', requires: tour, flags: 'assist=expert', says: 'keyboard, assist off' },
    { id: 'impact-column', policy: 'deep-block-column', requires: met, says: 'keyboard, straight at a standing column' },
    { id: 'impact-pillar', policy: 'deep-block-pillar', requires: met, says: 'keyboard, straight at a temple pillar' },
    { id: 'impact-wall-fast', policy: 'deep-block-wall-fast', requires: [...met, 'fast-impact:7'], says: 'keyboard, the ruined wall at the burst\'s speed' },
    { id: 'impact-oblique-a', policy: 'lab-deep-oblique', says: 'keyboard, the ruined wall on the slant (the lab\'s line, 45 degrees round from 19\'s)' },
    { id: 'impact-oblique-b', policy: 'lab-deep-oblique-b', says: 'keyboard, the ruined wall on the slant (65 degrees round)' },
    // 19's own oblique routes (2026-12-21, after the lab asked: `deep-glance*`). On a tree before them: "not in this tree".
    { id: 'glance', policy: 'deep-glance', requires: glance, says: 'keyboard, 19\'s oblique route onto the ruined wall, cruising' },
    { id: 'glance-slow', policy: 'deep-glance-slow', requires: glance, says: 'keyboard, the same slowly' },
    { id: 'glance-fast', policy: 'deep-glance-fast', requires: [...glance, 'fast-impact:7'], says: 'keyboard, the same on the burst' },
    { id: 'glance-steer', policy: 'deep-glance-steer', requires: steer, says: 'keyboard, the turn held into the wall' },
    { id: 'glance-lean', policy: 'deep-glance-lean', requires: glance, says: 'a standing body' },
    { id: 'glance-corner', policy: 'deep-glance-corner', requires: corner, says: 'keyboard, along the wall into its inside corner' },
    { id: 'glance-corner-lean', policy: 'deep-glance-corner-lean', requires: corner, says: 'a standing body, into the inside corner' },
    { id: 'getaway', policy: 'lab-deep-getaway', says: 'keyboard, held against a column, then away' },
    { id: 'roof', policy: 'deep-block-roof', requires: safe, says: 'keyboard, the climb held under the roof' },
    { id: 'bed', policy: 'deep-block-bed', requires: ['deep-reached:8', 'above-bed', 'camera-clear'], says: 'keyboard, the dive held into the bed' },
    { id: 'control-layer-off', policy: 'deep-tour-keys', flags: 'deep=off', says: 'keyboard, the new layer switched off', control: { expect: 'fail', says: 'the parent build\'s behaviour (the tour with the underwater layer off)' } },
  ],
  columns: [{ title: 'Deepest m', value: (run) => D(run)?.maxDepthM }, { title: 'Least water to stone m (samples / every frame)', value: (run) => (D(run) ? `${D(run).minStoneM ?? '—'} / ${D(run).page?.stone ?? '—'}` : null) },
    { title: 'Least water to the bed m', value: (run) => (D(run) ? `${D(run).minBodyBedM ?? '—'} / ${D(run).page?.bodyBed ?? '—'}` : null) }, { title: 'Touches', value: (run) => D(run)?.touches },
    { title: 'First contact: m/s, degrees off the normal, m slid', value: (run) => (D(run)?.impact ? `${D(run).impact.speedMs}, ${D(run).impact.incidenceDeg ?? '?'}, ${D(run).impact.slidM}` : null) },
    { title: 'After the last contact: m away, water to stone', value: (run) => (D(run)?.away ? `${D(run).away.movedM}, ${D(run).away.endStoneM}${D(run).away.endTouching ? ' (touching)' : ''}` : null) },
    { title: 'Camera eye m / boom least', value: (run) => (D(run) ? `${D(run).minEyeM ?? '—'} / ${D(run).minBoom ?? '—'}` : null) }, { title: 'Ended at m', value: (run) => D(run)?.endDepthM },
    { title: 'The policy says', value: (run) => String(score(run, 'verdict') ?? run.verdict ?? '').slice(0, 70) }],
  notes: ['Limits that are the lab\'s proposals and not the specification\'s: a "fast" impact is 7 m/s or more at first contact (the ordinary top speed is 5, the burst 9); "oblique" is 20 to 70 degrees between the path and the face\'s normal; "got away" is 3 m from the last contact, not touching, and as far from stone as the game can say (0.35 m is the most it reports inside a structure\'s own box; outside every box it reports no stone at all). A first contact\'s speed is the dolphin\'s own in the frame before the touch.',
    '`impact-oblique-a` and `-b` are the lab\'s lines (19\'s wall route lined up from 45 and from 65 degrees round; a run whose contact was not on the slant says SKIP), made on 2026-12-21 before 19 had an oblique route. `glance*` are 19\'s own, added the same day: on a tree that has them they are the ones to go by.',
    'Every figure was taken on the box with its card and processor shared: none is a speed or a frame rate of the game.'],
};
