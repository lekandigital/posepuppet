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
