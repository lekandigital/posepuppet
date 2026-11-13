// Named choreographies for the synthetic performer (lib/synth.mjs). Each segment's `expect`
// says what the game should do in response; adapters (games/*.mjs) turn that into a check.
// Durations are seconds. Every routine starts with a neutral stand and a T-pose hold, which is
// what a real player does (the body-input core captures neutral and fires `recenter`).

const opening = [
  { label: 'stand', dur: 2.5 },
  { label: 'T-pose recenter', dur: 2.0, pose: { armsOut: 1 }, ease: 0.5 },
  { label: 'stand', dur: 2.0 },
];

export const CHOREOS = {
  // every axis on its own, with returns to neutral between — the control-fidelity sweep
  calibrate: {
    name: 'calibrate',
    segments: [
      ...opening,
      { label: 'lean right', dur: 3, pose: { leanX: 12 }, expect: { turn: 'right' } },
      { label: 'stand', dur: 2 },
      { label: 'lean left', dur: 3, pose: { leanX: -12 }, expect: { turn: 'left' } },
      { label: 'stand', dur: 2 },
      { label: 'lean forward', dur: 3, pose: { leanY: 10 }, expect: { pitch: 'down' } },
      { label: 'stand', dur: 2 },
      { label: 'lean back', dur: 3, pose: { leanY: -8 }, expect: { pitch: 'up' } },
      { label: 'stand', dur: 2 },
      { label: 'crouch', dur: 3, pose: { crouch: 0.6 } },
      { label: 'stand', dur: 2 },
      { label: 'stretch tall', dur: 3, pose: { tall: 1, armsOut: 0 } },
      { label: 'stand', dur: 2 },
      { label: 'arms out', dur: 3, pose: { armsOut: 1 } },
      { label: 'arms raised', dur: 3, pose: { armsOut: 1, armsUp: 1 } },
      { label: 'hands forward', dur: 3, pose: { handsFwd: 1 } },
      { label: 'stand', dur: 2 },
    ],
  },

  // Tidewater / Dolphin: "kick rhythm swims, lean pitches and banks, crouch / stretch trims depth,
  // hands forward bursts"
  dolphin: {
    name: 'dolphin',
    segments: [
      ...opening,
      { label: 'kick 1 Hz', dur: 8, kick: { hz: 1.0 }, expect: { speed: 'up' } },
      { label: 'kick + lean right', dur: 5, kick: { hz: 1.0 }, pose: { leanX: 12 }, expect: { turn: 'right', speed: 'hold' } },
      { label: 'kick', dur: 3, kick: { hz: 1.0 } },
      { label: 'kick + lean left', dur: 5, kick: { hz: 1.0 }, pose: { leanX: -12 }, expect: { turn: 'left', speed: 'hold' } },
      { label: 'kick + lean forward (dive)', dur: 4, kick: { hz: 1.0 }, pose: { leanY: 10 }, expect: { pitch: 'down', depth: 'deeper' } },
      { label: 'kick + lean back (climb)', dur: 5, kick: { hz: 1.0 }, pose: { leanY: -8 }, expect: { pitch: 'up', depth: 'shallower' } },
      { label: 'hands forward burst', dur: 3, pose: { handsFwd: 1 }, expect: { speed: 'burst' } },
      { label: 'glide (stand still)', dur: 5, expect: { speed: 'down' } },
      { label: 'kick 1.5 Hz', dur: 6, kick: { hz: 1.5 }, expect: { speed: 'up' } },
      { label: 'tracking dropout while kicking', dur: 0.6, kick: { hz: 1.5 }, dropout: true, expect: { tracking: 'lost-briefly' } },
      { label: 'kick 1.5 Hz', dur: 4, kick: { hz: 1.5 } },
      { label: 'crouch (depth trim)', dur: 4, pose: { crouch: 0.6 }, expect: { depth: 'deeper' } },
      { label: 'stretch tall (rise)', dur: 4, pose: { tall: 1 }, expect: { depth: 'shallower' } },
      { label: 'stand', dur: 3 },
    ],
  },

  // flight: lean to bank, lean forward/back to dive/climb (Shoulders / head-pilot), arms out
  flight: {
    name: 'flight',
    segments: [
      ...opening,
      { label: 'arms out (fly)', dur: 4, pose: { armsOut: 1 } },
      { label: 'arms out + lean right', dur: 4, pose: { armsOut: 1, leanX: 12 }, expect: { turn: 'right' } },
      { label: 'arms out', dur: 2, pose: { armsOut: 1 } },
      { label: 'arms out + lean left', dur: 4, pose: { armsOut: 1, leanX: -12 }, expect: { turn: 'left' } },
      { label: 'arms out', dur: 2, pose: { armsOut: 1 } },
      { label: 'arms high (climb)', dur: 4, pose: { armsOut: 1, armsUp: 0.8 }, expect: { altitude: 'up' } },
      { label: 'lean forward (dive)', dur: 3, pose: { armsOut: 1, leanY: 10 }, expect: { altitude: 'down' } },
      { label: 'lean back (climb)', dur: 3, pose: { armsOut: 1, leanY: -8 }, expect: { altitude: 'up' } },
      { label: 'hands forward (boost)', dur: 3, pose: { handsFwd: 1 }, expect: { speed: 'up' } },
      { label: 'arms down (stabilise)', dur: 4 },
      { label: 'lean right, arms down', dur: 4, pose: { leanX: 12 }, expect: { turn: 'right' } },
      { label: 'stand', dur: 3 },
    ],
  },

  // Flight, Superman profile (posepuppet default): arms out to fly, lean banks, arms high climbs,
  // hands forward dives + boosts, crouch descends, drop arms = stabilise
  superman: {
    name: 'superman',
    segments: [
      ...opening,
      { label: 'arms out (fly)', dur: 4, pose: { armsOut: 1 } },
      { label: 'arms out + lean right', dur: 4, pose: { armsOut: 1, leanX: 12 }, expect: { turn: 'right' } },
      { label: 'arms out', dur: 2, pose: { armsOut: 1 } },
      { label: 'arms out + lean left', dur: 4, pose: { armsOut: 1, leanX: -12 }, expect: { turn: 'left' } },
      { label: 'arms out', dur: 2, pose: { armsOut: 1 } },
      { label: 'arms high (climb)', dur: 4, pose: { armsOut: 1, armsUp: 0.8 }, expect: { altitude: 'up' } },
      { label: 'arms out', dur: 2, pose: { armsOut: 1 } },
      { label: 'crouch (descend)', dur: 4, pose: { armsOut: 1, crouch: 0.6 }, expect: { altitude: 'down' } },
      { label: 'hands forward (dive + boost)', dur: 3, pose: { handsFwd: 1 }, expect: { speed: 'up', altitude: 'down' } },
      { label: 'arms down (stabilise)', dur: 4 },
      { label: 'stand', dur: 2 },
    ],
  },

  // Flight, Head Pilot profile = the live site's "Shoulders" default: shoulder-line lean turns,
  // lean back climbs, lean forward descends, speed automated. Arms stay down.
  shoulders: {
    name: 'shoulders',
    segments: [
      ...opening,
      { label: 'sit still', dur: 3 },
      { label: 'lean right', dur: 4, pose: { leanX: 12 }, expect: { turn: 'right' } },
      { label: 'centre', dur: 2 },
      { label: 'lean left', dur: 4, pose: { leanX: -12 }, expect: { turn: 'left' } },
      { label: 'centre', dur: 2 },
      { label: 'lean back (climb)', dur: 4, pose: { leanY: -8 }, expect: { altitude: 'up' } },
      { label: 'centre', dur: 2 },
      { label: 'lean forward (descend)', dur: 4, pose: { leanY: 10 }, expect: { altitude: 'down' } },
      { label: 'centre', dur: 3 },
      { label: 'small lean right', dur: 4, pose: { leanX: 5 }, expect: { turn: 'right' } },
      { label: 'centre', dur: 2 },
    ],
  },

  // rowing: strokes drive the boat, lean steers (coxswain), stopping coasts
  row: {
    name: 'row',
    segments: [
      ...opening,
      { label: 'row 22 spm', dur: 12, row: { spm: 22 }, expect: { speed: 'up' } },
      { label: 'row 30 spm', dur: 10, row: { spm: 30 }, expect: { speed: 'up' } },
      { label: 'row + lean right', dur: 8, row: { spm: 26 }, pose: { leanX: 10 }, expect: { turn: 'right' } },
      { label: 'row + lean left', dur: 8, row: { spm: 26 }, pose: { leanX: -10 }, expect: { turn: 'left' } },
      { label: 'stop (coast)', dur: 8, expect: { speed: 'down' } },
      { label: 'row 26 spm', dur: 8, row: { spm: 26 } },
      { label: 'stand', dur: 2 },
    ],
  },

  // walking: march to move, lean to turn
  walk: {
    name: 'walk',
    segments: [
      ...opening,
      { label: 'march 1.8 steps/s', dur: 8, march: { hz: 1.8 }, expect: { speed: 'up' } },
      { label: 'march + lean right', dur: 5, march: { hz: 1.8 }, pose: { leanX: 10 }, expect: { turn: 'right' } },
      { label: 'march + lean left', dur: 5, march: { hz: 1.8 }, pose: { leanX: -10 }, expect: { turn: 'left' } },
      { label: 'stop', dur: 4, expect: { speed: 'down' } },
      { label: 'weight-shift sway', dur: 6, sway: { hz: 0.9, amp: 0.1 }, expect: { speed: 'up' } },
      { label: 'stand', dur: 3 },
    ],
  },

  // bird: flapping arms (not mapped by any current game — measures what the signals carry)
  flap: {
    name: 'flap',
    segments: [
      ...opening,
      { label: 'arms out glide', dur: 3, pose: { armsOut: 1 } },
      { label: 'flap 1.2 Hz', dur: 6, flap: { hz: 1.2, amp: 0.6 } },
      { label: 'flap + lean right', dur: 4, flap: { hz: 1.2, amp: 0.6 }, pose: { leanX: 12 } },
      { label: 'arms out glide', dur: 3, pose: { armsOut: 1 } },
      { label: 'stand', dur: 2 },
    ],
  },
};

/** A shorter warm-up used by smoke runs. */
export const SMOKE = {
  name: 'smoke',
  segments: [
    ...opening,
    { label: 'kick 1 Hz', dur: 5, kick: { hz: 1.0 } },
    { label: 'lean right', dur: 3, pose: { leanX: 12 } },
    { label: 'stand', dur: 2 },
  ],
};
