// bird-styles.mjs — how each flying animal is flown, as data, for anyone's policy that wants to fly
// one without knowing it (09 Playtest Lab's free flier, `tw-freeflight.mjs`, reads this; its request
// of 2026-12-09 16:30 in COORDINATION/REQUESTS.md gives the shape). 05 Bird.
//
// For each craft id: what a body does to beat, to glide and to come down (what a policy returns:
// `{ pose, flap }`), how many degrees of lean make a full turn, and the keys that do the same.
//
// The body, in words (the same for both animals; what the animal makes of it differs):
//   beat    arms out to the sides, raised and lowered together: one wing beat is counted at the
//           bottom of each downstroke (packages/body-input/src/flap.ts). On the ground or a perch a
//           beat is also the way off it (the Pteranodon vaults; the butterfly lifts off).
//   glide   arms held out, still: the wings stay spread.
//   down    Pteranodon: arms out, leaning forward (nose down; it lands itself when it meets the
//           ground or the sea). Butterfly: arms down by the sides (wings drawn in: it settles on a
//           flower within reach or on the ground under it, and over water it falls, touches, and
//           lifts away).
//   turn    lean to the side.
// Keys: Space beats (held: beat after beat), A / D turn, W / S nose up / down, Q draws the wings in,
// Shift cambers the wings (the Pteranodon's flare) or opens them at rest (the butterfly).
export default {
  pteranodon: {
    beat: { pose: { armsOut: 1 }, flap: { hz: 1.3, amp: 0.5 } },
    glide: { pose: { armsOut: 1 } },
    down: { pose: { armsOut: 1, leanY: 7 } },
    leanDeg: 12,
    keys: { beat: ['Space'], glide: [], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
  },
  butterfly: {
    beat: { pose: { armsOut: 1 }, flap: { hz: 1.7, amp: 0.5 } },
    glide: { pose: { armsOut: 1 } },
    down: { pose: {} },
    leanDeg: 12,
    keys: { beat: ['Space'], glide: [], down: ['KeyQ'], left: ['KeyA'], right: ['KeyD'] },
  },
};
