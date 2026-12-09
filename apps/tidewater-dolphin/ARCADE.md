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

## Milestones 5 and 6 — the float, boarding, and rowing

**Reference.** Lekan added Daniel Greenheck's original Tidewater development prompts as a standard for anything that
extends the world. What was taken from it here: new objects are built with Tidewater's own builder, props and
materials; the wake and spray are Tidewater's own systems following the new boats, not a second implementation;
everything is loaded behind the loading screen; 60 fps is the budget.

**Built** (`src/arcade/world/`, `src/arcade/craft/RowPhysics.ts`)

- **The float** (`DockSite.js`): a low timber pontoon 40 m long off the west side of the pier, reached by a stair
  through the gap that already exists in the pier's west rail. Deck planks, stringers, flotation drums, guide piles,
  cleats, tyre fenders, rope, a life ring, three mooring buoys: all Tidewater's builder and props, drawn with the
  village's own wood and metal materials (no new pipelines). Walkable for Tidewater's walker. The pier is untouched.
- **The fleet** (`Fleet.js`): the craft that lie at the float, each riding the sea under it (one water query per
  hull: height and slope). One craft at a time is the player. Approach a craft as the dolphin or on foot and Tidewater's
  own prompt pill offers it; **Enter, or both arms held up for a moment**, boards; the same at the float steps off
  (Backspace gives a craft up anywhere; it is brought back to its berth). The player goes back to what they were.
  The app gained `enterArcade()` / `leaveArcade()`; Tidewater's wake simulation follows the active boat at that
  boat's own strength and returns to the lobster boat afterwards.
- **Two rowing boats** (`RowingBoat.js`): Tidewater's own rowboat (its `rowboat()` and `oar()`), and a single scull
  whose cedar shell is turned on the same builder. A jointed wooden lay figure sits in each, hands on the handles,
  legs and back following the stroke.
- **Rowing physics** (`craft/RowPhysics.ts`, 120 Hz). The blades drive the boat: each oar is a lever, the water's force
  on the blade grows with the square of the blade's speed through the water, capped at what a person can put on a
  blade. The blade's speed comes from the player's own stroke (rate and length from the tracker; W on the keyboard).
  A blade slower than the passing water checks the boat; pressure on one side turns her (lean to steer); blades held
  square are a brake; not rowing and leaning trails the inside blade and swings her round for a landing. Hull
  resistance k·v² with a wave-making wall near hull speed; grounding on the real sea floor; sliding contact with
  the float, piles and pier.
  Numbers and their standing: scull drag 3.5 N s²/m² and oar geometry are from published rowing data; the rowboat's
  drag and the 300 N blade-force cap are estimates, marked as such in the file. No watts or calories are claimed.

**Verified**

- `test/arcade.ts` (now 50 checks): a steady 20 strokes a minute settles at 2.9 m/s in the scull, 28 at 4.0, 36 at
  4.7; the hull surges 0.9 m/s within each stroke; short strokes are slower; the rowboat holds near its 2.4 m/s hull
  speed; running on, holding water, steering and the trailed blade all behave.
- In the world, by body signals only (M5, harness through the body layer, 60 fps): the player swam to the float,
  raised both arms and was taken aboard, rowed the scull round a mark 70 m off (31 s out, top speed 4.2 m/s), came
  back with a trailed-blade landing and stepped off; the same outing in the rowboat (top speed 2.3 m/s).
- Tour, Breach, unit and controls tests still pass; the build without the layer (`?noArcade`) is unchanged; default
  body signals byte-identical (23/23).
- Frames looked at: the float from sea and shore, both boats under way, the landing.

**Needs a person**

- Rowing switches the tracker to the full pose model (the stroke is read from the hands' reach toward the camera,
  which the lite model cannot see). Its cost on a real camera was not measured here.
- Whether an air stroke feels connected to the blades, and whether lean-to-steer is the right default.
- The lay figure and the scull's shell are plain; they were judged from chase-camera frames only.

## The world under the arcade layer (Moanara Isles)

Since the archipelago branch the arcade layer runs on the Moanara Isles by default
([ARCHIPELAGO.md](ARCHIPELAGO.md)); `?world=legacy` gives the island everything above was first
built on. Nothing in `src/arcade` changed for it:

- The float, every berth, the stand-off point, the buoys and the dolphin's return point keep
  their coordinates, in water within 0.25 m of the depth they had.
- Places: the pier, the village beach, the wreck, the kelp wall, the temple and the stone head are
  where they were. **The lighthouse moved** to the head east of the cove, (378, 30), 65 m up: the
  passage "Round the point" is now 330 m from the pier instead of 190 m.
- Take-off water: a straight run from the float reaches 3.9 km due south and more than 4 km
  between south-south-east and south-south-west (it was 1.15 km to the edge of the old domain).
- New ground for later work, none of it used by a place or a passage yet: the Sound (the drowned
  crater north of the rim, around (300, −1300)), the channel between the islands
  ((−130, −2060), 300 m wide, 8 m deep), Moanara Iti (peak 265 m at (502, −2152)), the lagoon
  ((985, −355)), the summit of Nui (580 m at (215, −727)), the tableland of the south-west lobe
  ((−1170, 370), 150 m up, sea cliffs on three sides), the long beach of the Sound
  ((300, −1050) to (900, −1150)).
