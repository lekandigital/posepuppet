# BodyArcade arcade layer in Tidewater — implementation record

Everything under `src/arcade/` is an additive layer over the Checkpoint 10 app. `?noArcade` leaves it out
entirely; Tidewater's vendored source (`vendor/tidewater/`) is never edited; Tiny Skies (`apps/flight`) is not
touched. This file records, per milestone, what was built, how it was verified, and what still needs a person.

Authorised by Lekan on 2026-11-15 (approval of the Prompt 05 plan plus the coastal-world additions). Built by
Claude Fable 5.2.

## How to run

```
cd apps/tidewater-dolphin
POSEPUPPET_PUBLIC=<a checkout's public/ that has models/ and mediapipe-wasm/> npx vite --host 127.0.0.1 --port 5198 --strictPort
```

Flags: `?noArcade` (the Checkpoint 10 app exactly) · `?noCamera` (never offer the camera) · `?kick=legacy` (original
kick detector and effort mapping) · `?bodyVideo=<same-origin url>` (a recorded clip as the camera) ·
`?bodyWorker=1` (try detection in a worker) · `?hud=0` (no tracker HUD).

Checks (all headless except where a GPU is named):

```
npx tsc --noEmit && npx tsx test/unit.ts && npx tsx test/controls.ts        # app
node ../../tools/playtest/tests/golden-signals.mjs                            # default body signals byte-identical (Tiny Skies' input)
node ../../tools/playtest/tests/kick-v2.mjs                                   # kick detector v2 pass lines
TIDEWATER_URL=http://127.0.0.1:5198 node ../../tools/playtest/play.mjs tidewater --policy=tw-tour --inject   # GPU: plays the tour through the body layer
TIDEWATER_URL=http://127.0.0.1:5198 node ../../tools/playtest/play.mjs tidewater --policy=tw-eager --inject  # GPU: the impatient player
TIDEWATER_URL=http://127.0.0.1:5198 node ../../tools/playtest/tests/tidewater-e2e-video.mjs <clip.mp4>       # GPU: pixels to dolphin
```

## Milestone 1 — body input: standing start, recentring, a kick that counts

**Built**

- `packages/body-input/src/swim.ts`: kick detector v2, opt-in through `swim.v2` in the core's configuration. With the
  option absent the original detector runs untouched. It fixes five measured faults of the original (reference
  seeded seven times too small for the first 20 s; first kick of each bout discarded; rate only from the second
  kick; a 0.8 Hz filter that halves fast kicks; nothing counted above about 1.8 kicks a second) and adds a second
  source, quick knee dips, beside the torso wave.
- `src/arcade/body/BodyLayer.ts`: the standing start. The player is asked to stand tall; the ring fills only while
  the torso is measured upright from the landmarks themselves (within 5 degrees sideways); upright is captured at
  that moment and nothing reaches the game before it. Losing the player for 2.5 s asks again.
- Arms-out recentre is switched off in this world through configuration (`events.recenter.armsOutMin: 2`), because
  arms out is a flying pose. Recentring is the standing start.
- `src/input/swimControls.ts`: a gate (no body input before calibration) and an effort model for the kick: effort is
  rate times depth against 1.5 kicks a second, and a sustained sprint kick is a burst. Both default to the
  Checkpoint 10 behaviour unless the arcade layer switches them on.

**Verified**

- Default behaviour unchanged: 23 of 23 golden signal streams byte-identical (18 synthetic, 5 real tapes).
- Kick v2, synthetic: a torso wave of 9 % or more is counted at every rate from 0.6 to 2.4 a second with the right
  rate; knee dips likewise; the first kick counts after 0.4 to 0.6 s and carries a rate; the same kick counts the
  same early and late in a session (the original counted 8 of 10 early and 0 of 10 later).
- Kick v2, real tapes with no kick in them: 0 false kicks on both of Lekan's lean tapes (the original: 0 and 2).
- The impatient player (`tw-eager`): leaning and kicking from the first frame, the game refused to take the lean as
  upright, took upright at 7.8 s once the player stood, and a right lean then turned the dolphin right. On the old
  path the same player's later right lean turned the dolphin left.

**Needs a person**

- Whether real people's kicks (torso wave or knee dips) clear the thresholds. No recording of a kick exists.
- Whether the standing start feels natural, and whether 5 degrees is the right tolerance for different bodies.
- The rowing tapes produce kicks through the knee-dip source (18 on one). That source is only switched on in the
  dolphin activity; other activities must not enable it.

## Milestone 2 — Tidewater in one tab, by body

**Built**

- The camera is opened only by a click on "Play with your body" (never on load, never in development runs). The
  PosePuppet runtime then runs in the page: MediaPipe pose (lite), continuity, body-input, the tracker HUD.
- `?bodyVideo=` plays a clip through the same pipeline; the harness can also hand in landmark frames
  (`window.__ARCADE.body.inject`), which exercises the standing start and the core configuration without a camera.
- Body help ("Your body, as a dolphin") appears after calibration and from the chip, in place of keyboard hints.
- Overlays use Tidewater's own interface tokens, with a designed solid for browsers without backdrop blur.

**Verified** (Apple M5, headless Chrome, WebGPU, 1280×720)

- Pixels to dolphin: Lekan's lean clip played as the camera. Upright taken 2.5 s after start; tracker at 25 Hz;
  game at 59 fps, 95th-percentile frame 16.8 ms, 0.4 % of frames over 33 ms; the dolphin banked to 52 degrees and
  turned with the leans.
- The goal-seeking player through the body layer: upright at 2.2 s (the old path needed 7.6 s of careful opening),
  tour 4 of 4 goals in 53 s, 61 of 61 kicks counted.
- Checkpoint 10 unit and controls tests pass; the old signal path (an external PosePuppet tab, or the harness
  posting signals) still plays the tour 4 of 4.

**Known limits**

- Detection runs on the main thread. The worker path fails to initialise in this app ("ModuleFactory not set") and
  wastes about 20 s before falling back; it is opt-in (`?bodyWorker=1`) until fixed in `packages/pose-runtime`.
  On slower machines main-thread detection may cost frames; not measured.
- No real camera has been used (development rule). A person must do the first live swim.

## Milestones 3 and 4 — the ending, the weekly tide, places and passages, Breach

**Built** (`src/arcade/core/`, `src/arcade/play/`, `src/arcade/ui/hud.ts`)

- **Session** (`core/Session.ts`). Counts what happened: play time, distance by kind of travel, kicks / strokes /
  steps, breaches and the best height, places, passages. "Active" time accrues only while the body is doing rhythmic
  work the tracker counted; leaning and keyboard play are never active time. No calorie figure anywhere.
- **The weekly tide** (`core/Progress.ts`). One JSON document in the browser's own storage (`?noSave` for test runs).
  A week "holds the tide" with five active minutes; the tide is the run of consecutive kept weeks; a week that has not
  been kept yet does not break the run; the week's bar marks 75 and 150 active minutes. No daily streak, no guilt.
- **The ending** (Finish in the top bar). One card: active minutes, distances, counts, best breach, places found,
  records, the week's tide with its seven days, and two taps ("How did that feel?", "How hard was it?"). No video.
- **Places** (`play/Places.ts`). Eight places read from the game's own placement record: the pier, the village
  beach, the wreck, the kelp wall, the drowned temple, the stone head, the lighthouse, and the humpback (she moves).
  Arriving shows a card and fills the field guide (Places button, or G).
- **Passages** (`play/Passages.ts`). Named stretches timed without asking, from the edge of one place to the edge of
  the next; the best run's path is kept and played back as a ghost light. Records are per kind of travel.
- **Breach** (Breach button, or B, as a dolphin). Ten seconds to find a rhythm, a sprint, one jump, scored in metres
  of air; two kicks start the next round. The game adds no physics: the score is the dolphin's own rise above the
  waterline in the swim simulation. It knows it needs depth: in shallow water it waits, says so and marks the nearest
  deep water.
- The kick detector no longer blanks its measurement during a hard forward or backward lean (found by the Breach
  playtest: a player who kicks while diving lost the rhythm).

**Verified**

- `test/arcade.ts`: 37 checks of the pure logic (ISO weeks, tide runs and breaks, reload, active time, counter
  restarts and teleports, arrival events, passage timing and ghosts, the breach state machine).
- In the world (M5, harness through the body layer): the tour found the wreck, the kelp wall, the temple and the
  pier, timed "The colonnade run" and "Home to the pier", and ended with a session of 57 s of play, 51 s active, 61
  kicks, 293 m. Three rounds of Breach produced three jumps (1.3, 1.4, 1.3 m) after the player followed the
  deep-water mark out of the shallows; before the game knew about depth, one round in three produced a jump.
- Screens looked at: place card, passage timer, ending card, field guide, Breach panel, deep-water mark.

**Needs a person**

- Whether Breach is fun, and whether a real sprint kick reaches the burst that makes a high jump.
- Whether the ending card reads well in ten seconds, and whether "active" matches how tired the player feels.
- The ghost is a light with a label, not a second dolphin.

## Found while preparing the boats — the dolphin steered mirrored on screen (fixed in this layer)

**Measured 2026-11-15** (M5, three ways: the camera's right vector, the on-screen drift of a fixed point, and a
screenshot checked against the projection). In the Checkpoint 10 dolphin, **D turned the dolphin to the left of the
screen and A to the right; a lean to the player's right turned it left.** The swim simulation calls roll + / yaw +
"right", but in this engine's right-handed world a positive yaw is a left turn, and the model banks to match, so the
whole response is a mirror image. The simulation's own tests assert "D: yaw increased", which pins the mirrored sense.

**Fix (input level, optional).** `swimControls.setScreenTurn(true)` mirrors the turn input of every source (keys,
gamepad, body) at the output, so D / stick right / a right lean bank right and turn right on screen. The arcade layer
switches it on; `?turn=legacy` (or `?noArcade`) keeps the Checkpoint 10 sense exactly. The simulation, its tests and
its determinism digest are untouched.

**Verified:** D now scrolls the scene left (a right turn) and A right; the impatient-player test passes with "a right
lean then turns right on screen"; the tour still reaches 4 of 4 goals.

**For Lekan to confirm:** that the mirrored sense was a defect and not something he had come to rely on.
