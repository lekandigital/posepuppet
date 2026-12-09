# 03 Oars: rowing made whole

Prompt 03 of the Tidewater game package (v2; continued under v3's note of 2026-12-09). Claude
Fable 5.2, no helpers. Worked 2026-12-06 07:39 to 13:55 EST, 2026-12-08 09:00 to 09:20 and 18:00 to
20:55, and 2026-12-09 from 03:55. Branch `game/03-oars`, from `game-keel-v1`. I pushed nothing.

**Read this first.** The code, the models and 235 mechanical checks of rowing's own are done.
**Played by body in the page and passing:** boarding, an outing round a mark and back, landing and
stepping off, in the scull, in the rowboat and seated (three `row-*` policies and the contract's
two, `tw-row` and `tw-row-boat`). **Proven without a page, not yet in one:** the three events, the
whole-stroke and half-stroke rowers, the power ten: a closed loop in Node drives the real tracker
chain, the real boats and the real events with a synthetic body (`test/arcade/row/headless.ts`).
**Looked at:** both boats at rest only. **Still owed:** the events and the other rowers in the
page, every picture of a boat under way, contact sheets, clips, and the three rounds of looking.
The Mac has been the limit throughout: it fell under the harness's floor of free disk on 6
December, on the morning and the evening of 8 December, and was at 9 GiB and falling again on
9 December after three runs. What is owed, and where to run it, is in "What is left".

## What was built

### 1. Two real boats, dry

| | Rowboat | Single scull |
|---|---|---|
| File | `public/models/arcade/row/rowboat.glb` | `public/models/arcade/row/scull.glb` |
| Size | 4.06 m × 1.29 m, 8,560 triangles, 5 draw calls, 0.89 MB | 8.05 m × 0.32 m, 43,324 triangles, 12 draw calls, 0.92 MB |
| Source | lab package `wooden-rowboat-with-oars--f9128bdf` (assetfactory, Sketchfab Standard, cleared) | lab package `narrow-rowing-shell-model-downloads--d68f2260` (**author and licence unknown: flagged**) |
| Oars | two working oars 2.42 m at the forward station, a spare pair shipped along the thwarts | two sculls 2.91 m on riggers, a seat sliding 0.655 m |

- `src/arcade/craft/row/assets/convert-boats.mjs` makes both files from the lab packages: every
  static part baked into one mesh per material, each oar on named pivots (swing, lift, feather)
  at its oarlock, the seat on its slide, textures slimmed, and a closed **hull volume** made from
  the hull's own sections. `rig/rowboat.json` and `rig/scull.json` hold what was measured.
- `RowModel.js` draws them through Tidewater's engine with their base colour, normal and roughness
  maps (the seaplanes' loader reads base colour only: a request to 04 is filed).
- **No water inside the hull.** Tidewater's renderer already discards the sea behind the nearest
  face of any registered closed volume (`SceneRenderer.addHullMask`): it is how the lobster boat
  stays dry. The stand-ins never registered one. Each boat hands its hull volume to it.
  **Until `91eada8` this did not happen in a page:** the craft are built while the page loads,
  before the host has made its renderer, so the volume was never handed over and the sea was drawn
  in the scull's cockpit (the rowboat's floorboards sit above the waterline, which is why the first
  stills looked dry). The first outing by body found it: the boat's own telemetry said `dry: false`.
  The volume is now handed over on the first frame that finds a renderer, and a check builds a
  craft in the host's order.
- **The shell floats along her length.** The fleet gives each craft the sea at one point. On that
  point's slope an 8 m shell with 16 cm of freeboard pitched like a cork and her deck ends went
  under in the harbour's chop. She now takes her height and trim from three places (amidships, and
  two water-query points of her own toward bow and stern). The rowboat needs none. Rowing takes 2
  of the query's 64 points in all.
- **Empty at her berth a boat rides light** (scull 5 cm of keel under, rowboat 10) and settles to
  her laden draft (13 and 15) as the rower steps in.
- Berths: both lie 0.95 m off the float's shore edge (the scull's riggers reach 0.79 m). The rowboat
  takes x 39.5 to 43.5 (the stand-in took 39.7 to 43.3).
- The rower is still the lay figure, hidden when nobody is aboard. It was not polished.
- Credits, licences, what was changed: `public/models/arcade/row/CREDITS.md`.

### 2. The stroke, read honestly (`packages/body-input/src/stroke.ts`, detector v2)

Opt-in (`cfg.stroke.v2`); with it off the 23 golden signal streams are byte-identical.

| | At the tag | Now |
|---|---|---|
| Performer tape: six pulls with rests | 10 counted, 45 to 59 a minute | **6 counted, 21 to 32 a minute** |
| Fast tape: about 24 strokes at about 50 a minute | 23 | 24, 44 to 55 a minute |
| Synthetic 18, 22, 26, 30, 36 a minute | (correct) | counted exactly, rate within 1 |

What was wrong: the four extra counts were wobbles of the hands' depth during the reach (0.12 to
0.24 arm lengths against real pulls of 0.36 to 0.67), let through by a fixed 0.06 hysteresis, and
the rate was averaged over them. What v2 does:

- **Reads the hands along a stroke line that mixes the picture plane with depth.** On both real
  tapes the wrists' height in the picture carries the stroke as clearly as their depth does (the
  picture-plane signal alone counts 6 and 24). The line starts as an even mix and turns toward how
  this player actually rows.
- **Every threshold is a fraction of the player's own reach** (calibrated, or learnt from their
  longest recent strokes, never less than 0.7 arm lengths). Arm length is measured from the bones:
  the pipeline's own was 0.41 m for a 0.57 m arm when "neutral" was taken mid-stroke.
- A pull is timed from when the hands leave the catch; it is confirmed when the hands start forward
  again or have rested 0.45 s at the finish; a pull in two stages is one stroke.
- Each stroke carries `length` (against the reach), `hinge` and `quality` (0..1).
- **The hinge is measured in the picture and only asked of a player whose legs are in view:** how
  far the shoulders drop toward the ankles. Trunk rock toward the camera is depth, and on the
  performer's tape (legs straight throughout) the depth of her trunk swung 18 degrees with her
  arms. Seated, or framed from the waist up, quality is length and steadiness alone.
- `phase` is measured from where the hands are, so a boat can put its blades there.
- Hands above the shoulders are a gesture (boarding, stepping off), never a stroke.
- `stance: 'side'` reads the reach across the picture (see "Side-on").

The pipeline edit (20 lines in a frozen file) is its own commit, `456d5ac`.

### 3. The blades go where the hands are (`RowPhysics.ts` `rowerFollow`)

By body the oars no longer run a stroke cycle at the tracker's rate: the oar's angle is the hands'
own progress along the reach. A slow pull is a slow blade, half a pull is half an arc, one stroke is
taken per stroke made, and the blade is in the water only while it outruns the water. The keyboard
keeps the stroke cycle, and every existing physics check holds unchanged. Oar geometry in the
physics is now measured from the two models (differences of a few centimetres).

What the closed loop found and changed (8 December):

- **Steering.** More pressure on the outside blade does almost nothing at speed (5 degrees a
  second under a full lean). A lean now lightens the inside blade in proportion, and between pulls
  a lean trails the inside blade: 3, 8 and 12 degrees a second at a lean of 0.3, 0.6 and 0.9.
- **Hold water** swung a buried blade to its place and rowed her 1.26 m; the blades now swing in
  the air and are then buried. A wet blade is held where it is until it is out.
- **The blades' release is published** (`row:release { craft, speed }`), for sound: by body a
  stroke is counted about 0.4 s after the blades come out, when the tracker is sure of the finish.

### 4. The grammar: run, and the power ten (`run.ts`)

- **Run** is one number, 0..1, in three tiers, published as `row:run { craft, tier }`. Each counted
  stroke moves it toward that stroke's quality. Whole steady strokes reach the top tier in nine
  strokes; full-length strokes with the arms alone (legs in view) settle in the second; half-length
  never passes the first; stopping drains it in about eight seconds. At full run the hull's
  resistance is 86 % of its own: she carries further between strokes.
- A stroke's quality also sets how much of a person's force the blades are given: a whole stroke
  all of it, arms-only about half, half-length a fifth.
- **The power ten** is armed by the top tier and begun by lifting the rate (or by its event, or
  the button): one stroke at 1.18 times the rate she was armed at, or two averaging 1.1 times; the
  stroke that lifts it is the first of the ten. (Measured against a rate that kept following the
  player it began nine seconds late.) Ten strokes, each scored on its length, full-length ones
  given 22 % more force; the number is her speed at the tenth, published stroke by stroke as
  `row:powerten`. It spends the run.
- Every counted stroke is published as `stroke { craft, force, quality, rate, tier, length }`.

### 5. Three events, and how they start (`src/arcade/events/row/`)

| Event | Number | Marks (scull / rowboat) |
|---|---|---|
| **The crossing**: long steady strokes to a far mark found in open water ahead (a named place when one is in reach) | metres made good for every stroke | 6, 7.8, 9.2 / 3.6, 4.8, 5.8 |
| **The power ten** | her speed at the tenth stroke, m/s | 3.4, 4.0, 4.4 / 2.0, 2.5, 2.6 |
| **The regatta**: 500 m (scull) or 250 m (rowboat) in lanes, a flying start, three ghost crews | place, and time | first three marks, second two, third one |

- Six cards are registered with the kernel (`crossing`, `power-ten`, `regatta`, and `…:rowboat`),
  with the optional extras 02's director understands. Handed the director's context, the crossing
  rows to the end of its course and the regatta rows a lane straight on from its gate when that
  line is open water.
- **Until the director exists** a small runner stands in: a **day gate** off the west end of the
  float begins the day's event when a boat is rowed through it (they take turns by the date;
  `?rowEvent=` names one); the bar carries a button for each; 1, 2, 3 on the keyboard; `?rowBegin`
  for tests. It stands down when `arcade.director` exists.
- The regatta course starts 60 m off the float's west end and runs straight out through the mouth
  of the bay: at least 3.5 m of water across four lanes, checked against Tidewater's own terrain.
- Ghost crews: one goes out hard and fades, one holds the base time (the player's own best once
  there is one, by name), one comes through late. `arcade.rowCourse.addRival(boat, name, run)`
  takes 09's rivals in 02's ghost format.
- The pars are **set from the closed loop in Node** (table below), not yet from runs in the page:
  a regular rower earns one or two marks, a whole-stroke rower three, a seated one three.

### 6. Calibration (`craft/row/calibration.ts`)

The player's reach (a moving 80th percentile of their last sixty strokes) and comfortable rate,
kept in the progress document's `row` section and given to the tracker when they board. When 01's
calibration object is in the build, `arcade.verb.calibration().extra.row` (`reach` or
`strokeLength`, `rate`) is read instead. `ROW_TRIAL` is the step rowing adds to the sea trial.

### 7. Seated play

- Framed from the waist up the stroke is read the same way, and the hinge is not asked for: a full
  steady arm stroke earns full quality (0.99 on the synthetic body, 0.8 to 0.95 on the fast tape,
  whose rower is framed from the knees up).
- **Hold water is now "arms out wide"**, which a seated rower can do. Sitting down low still does
  it for a standing one (the control that existed).
- Boarding and stepping off (both arms up) and lean to steer are unchanged.

### 8. Seats and grips, for prompt 12

`craft/row/boats.ts`: `seatOf()`, `feetOf()`, `gripAt()`, `anchorsOf()`; in a page
`window.__ARCADE.state(['row']).row.anchors` (model frame) and `.now.grips` (world, this frame).
The rower faces the stern. Checked: a 0.5 m trunk on the seat reaches the handles within 0.72 m of
the shoulder at the catch and at the finish, in both boats.

### 9. A sense of speed

The chase camera under way is low and close (scull 6.4 m back, 1.25 m up; nearer and lower with
speed; field of view 62) with a soft follow, so the hull is seen to pull away on the drive. Near the
float it rises to 2.7 m and 7.5 m back, because the fleet's camera is not kept out of the float.
A bow wave peels off the stem above 1.4 m/s; each release leaves a puddle. **None of this has been
looked at.** A rowing boat counts as home within 23 m of her berth (the fleet's default is 16): let
run down on the sea side of the float she stops 17 to 20 m from a berth on its shore side.

### 10. Side-on

`?rowStance=side`: the reach is read across the picture, the trunk's swing counts as a hinge, and
because a lean is then toward the lens the boat holds her own course (or steers for the event's
mark) and a lean only nudges it. On a synthetic body it reads a steady 24 a minute exactly. **No
real footage of side-on rowing exists**, so whether it "reads far better" is not known; facing and
lean-to-steer are the default, as asked.

### Not built

- The kayak (left for prompt 13, as the prompt allows).
- A fourth event. A landing event (bring her alongside and stop on a mark) would suit the trailed
  blade and hold water.

## Evidence

### Level 1: mechanical correctness

`tools/arcade/check.sh`: all pass at `91eada8`. On the Mac: types, unit 101, controls 99, arcade
427 in 18 files, golden signals 23 of 23, kick v2, local assets, 23 flags. On the box (where the
checks now run first, in a copy of the worktree in the store's work area): the same, with 413
arcade checks and 18 of 18 golden streams, because the private real tapes stay on the Mac; the
three tape-reading tests are then run on the Mac alone. Rowing's own are 235 in seven files:

| File | Checks | What it shows |
|---|---|---|
| `test/arcade/row/stroke.ts` | 37 | Both real tapes (skipped when absent) and synthetic bodies: 18 to 36 a minute, half-length 0.59, a flick is nothing, the hinge seen with knees bending and not without, waist-up framing, side-on, dropouts, a hesitation, a two-stage pull, arms up, leaning, squats |
| `test/arcade/row/physics.ts` | 12 | Keel's checks, unchanged: 2.92, 4.03, 4.74 m/s at 20, 28, 36 a minute |
| `test/arcade/row/follow.ts` | 20 | By body 3.31, 4.17, 4.46 m/s; a surge within each stroke; a rest at the finish is not a brake; the turn under a lean and under a trailed blade; hold water does not row her |
| `test/arcade/row/run.ts` | 24 | The tiers, the drain, the power ten and what begins it |
| `test/arcade/row/events.ts` | 55 | The courses against the real terrain, the far mark, ghost crews, each event from begin to end, the director's context, rivals |
| `test/arcade/row/boats.ts` | 40 | The files the engine can read, real scale, closed hull volumes inside the skin, the physics told about the drawn oars, seats and grips, calibration |
| `test/arcade/row/headless.ts` | 47 | **The closed loop:** a synthetic body, through the harness's performer, the tracker's continuity filter and the real body-input chain under the rowing profile, drives the real craft class and the real event classes on the real terrain, with no renderer. Each kind of rower; steering to a mark; hold water; each event from its gate to its end; the three moments of a stroke; the host's build order; floating on three points |

**The closed loop's numbers** (these are what the pars are set from):

| 75 s of straight rowing | Speed, m/s | Tier | Strokes counted of made | Quality | Metres a stroke |
|---|---|---|---|---|---|
| Scull, regular (arms and trunk, legs in view) | 3.45 | 2 | 32 of 33 | 0.70 | 7.6 |
| Scull, whole strokes | 3.90 | 3, a ten armed | 29 of 30 | 1.00 | 9.0 |
| Scull, half-length ("lazy") | 2.01 | 1 | 32 of 33 | 0.42 | 4.4 |
| Scull, seated (waist up) | 3.87 | 3, a ten armed | 30 of 30 | 1.00 | 9.2 |
| Rowboat, regular | 2.21 | 2 | 32 of 33 | 0.70 | 4.8 |
| Rowboat, whole strokes | 2.41 | 3, a ten armed | 29 of 30 | 1.00 | 5.6 |

| Event, by body, in the closed loop | Result | Marks |
|---|---|---|
| Crossing, scull, regular | 8.87 m a stroke, there in 100.7 s | 2 |
| Crossing, scull, half-length | 4.62 m a stroke, 164.5 s | 0 |
| Crossing, rowboat, regular | 5.59 m a stroke, 106.1 s | 2 |
| Power ten, scull: regular / whole / seated | 3.76 / 4.64 / 4.43 m/s at the tenth, ten of ten full-length | 1 / 3 / 3 |
| Power ten, rowboat, regular | 2.39 m/s | 1 |
| Regatta, scull 500 m: regular / whole / seated | 143.7 s, third / 125.3 s, first / 121.1 s, first (crews at 150.2, 143.0, 135.9) | 1 / 3 / 3 |
| Regatta, rowboat 250 m, regular | 111.2 s, third (crews at 115.5, 110.0, 104.5) | 1 |

Never more than half a lane off the lane in any regatta; three ghost crews drawn as markers in each.

### Level 2: automated play, in the page

All by a synthetic body through the real tracker chain (`--inject`), no key pressed, no test hook,
uncaptured, on the MacBook M5 (WebGPU, Metal). Every one was taken with other sessions playing and
the machine swapping, so **none of the frame rates is a product number.**

| Policy | When | Result |
|---|---|---|
| `tw-row` (Keel's) | 12-06 13:21 | **FAIL**: boarded, stroke read right, could not steer (below) |
| `tw-row` | 12-08 18:10 | **FAIL**: rounded the mark in 28.9 s, stopped 17.4 m from her berth and was not offered the step off (below) |
| `tw-row` | 12-08 18:15 | PASS: out in 29 s, back in 37.2 s, stepped off, 4.15 m/s at best, 27 strokes |
| `tw-row-boat` (Keel's) | 12-08 18:17 | PASS: out in 45.1 s, back in 42 s, 2.54 m/s, 34 strokes |
| `row-outing` (regular, scull) | 12-08 18:19 | PASS, but **the boat said her hull mask was off** (below) |
| `row-outing` | 12-09 04:01, at `91eada8` | PASS: hull mask on; 26 strokes counted by the boat and by the session; no kick counted aboard; length 0.94 of the reach, quality 0.65, second tier; 4.22 m/s at best; out 28.8 s, back 36.2 s; 148 m; never aground; stepped off |
| `row-outing-boat` (regular, rowboat) | 12-09 04:03 | PASS: hull mask on; 33 strokes both counts; length 0.89, quality 0.62, second tier; 2.53 m/s; out 45 s, back 40 s; stepped off |
| `row-seated` (waist up, scull) | 12-09 04:06 | PASS: hull mask on; 22 strokes both counts; length 0.92, quality 0.91, **top tier, a ten armed**; 4.72 m/s; out 25.9 s, back 32.2 s; stepped off |

What the failures were, and what was done:

- **12-06, could not steer.** Under a full lean she turned 2 degrees a second. The run's samples
  showed the buried blade, no longer outrunning the water as the hands slowed at the finish,
  braking on the outside (about 480 N for a third of a second). Fixed in `rowerFollow`: the blade
  comes out when it stops outrunning the water.
- **12-08, could not step off.** Easy strokes now move her little, so she was no longer carried in
  to her berth; she stopped outside the fleet's 16 m and the wind then took her away. A rowing boat
  is now home within 23 m.
- **12-08, the hull mask off.** See "Two real boats, dry".

**Not yet run in the page:** `row-outing-whole`, `row-outing-lazy`, `row-crossing`,
`row-crossing-lazy`, `row-powerten`, `row-powerten-whole`, `row-regatta`, `row-regatta-boat`,
`row-regatta-seated`; `tw-row` and `tw-row-boat` again at `91eada8` (`check.sh --play`). So in
the page the day gate, the events' markers and lanes, the ghost crews, the interface slots during
an event and the power ten are unproven; in the closed loop they pass.

### Level 3: looked at

- 6 December, first render, both boats at the berth from the shore side and from above: a planked
  wooden boat and a white shell with riggers and blue-bladed sculls, sitting in Tidewater's light.
  The rowboat was dry. **I called the scull's cockpit dry then and it was not:** her hull volume
  was not registered in that render, her cockpit floor lies at and below her waterline, and the
  same still, looked at again beside the new one, shows the sea in the foot well.
- 8 December evening, the scull from above with the hull volume registered: cockpit dry, but about
  a metre and a half of her deck awash at one end, at rest. (That still was in scratch space and
  went with the Mac's restart; it is described here and cannot be shown.)
- 9 December, the same view at `91eada8`: cockpit dry, the deck clear from stem to stern, the
  oars shipped alongside, nobody aboard (`scull-at-rest-from-above-2026-12-09.jpg` in the run
  record, beside the 6 December one).
- Seen wrong on 6 December, changed, and seen right in the 9 December still: the lay figure sat in
  both unmanned boats (now hidden until someone boards). Changed and not looked at again: the
  rowboat's spare oars poked through her bow (now shipped along the thwarts, blades aft).

Not looked at: either boat under way, turning, landing or in a swell; the hull mask from the chase
camera with a rower aboard; the oars meeting the water; the camera; the bow wave and puddles; the
events' gates, lanes and ghosts; the interface slots; `?noArcade`; light and dark; Safari. **No
contact sheets or clips exist.** The three rounds of looking the prompt asks for have not begun.

### Level 4: for a person

Lines are in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (03-oars).

## Decisions, and why

| Decision | Why |
|---|---|
| The rowboat is `wooden-rowboat-with-oars`, not `old-wooden-rowboat` | Cleared licence, oars already rigged at the oarlocks, a fifth of the triangles. The old rowboat was not pulled, so its brown livery needs no answer |
| The scull is used although its licence is unknown | The prompt names it and asks for unknown licences to be flagged. Committed locally only; flagged in the credits and in `LEKAN.md` |
| By body the oars follow the hands instead of running a cycle | The cycle ran on for four seconds after the player stopped and took strokes they had not made; a camera reads where the hands are far better than how often they turn |
| The hinge is measured in the picture and not asked of seated players | The depth of the trunk is not trustworthy (18 degrees of swing on a rower who did not move her trunk); and seated play has to have the same marks in reach |
| The reach is never taken to be under 0.7 arm lengths | So a rower who only ever makes half strokes cannot have them read as whole ones |
| Events start at a gate rowed through | A start made by the body, and the regatta needs a start line anyway |
| Hold water moved to "arms out wide" (sitting down low kept) | A seated rower cannot sit down lower |
| The kick detector's knee-dip source is switched off while rowing, and nothing else in the kick configuration | The body core's configuration is merged, never reset, when the activity changes: anything else set would follow the player back into the water. Two real tapes still count 2 and 4 kicks from the trunk (a request is filed) |
| A lean lightens or trails the inside blade instead of pressing the outside one | Measured in the closed loop: pressing the outside blade turned her 5 degrees a second at speed, however hard the lean |
| The power ten is begun against the rate the boat was armed at, and the stroke that lifts the rate is its first | Against a rate that follows the player, the lift was absorbed and the ten began nine seconds late |
| Rowing takes two water-query points, for the scull only | The query has 64 for the whole game. The shell needs her ends on the water; the rowboat, with 40 cm of freeboard, does not |
| An empty boat rides light | A 14 kg shell drawing 13 cm with nobody in her looked half sunk at the berth |
| A rowing boat is home within 23 m of her berth | The fleet's 16 m left a boat that had stopped on the sea side of the float with no way to step off |
| The tests run on the box first; the real tapes do not go there | Lekan's instruction of 2026-12-08 (box first). The tapes are private landmark recordings of real people and stay on the Mac; the three tests that read them are run there |

## What is left

1. **Runs in the page that are owed** (each about two minutes; one play slot at a time):

   ```
   cd /Users/lekan/Dev/tidewater-game/03-oars && tools/arcade/store.sh preflight run --local
   tools/arcade/dev-server.sh &          # stop it again when the runs are done
   U=http://127.0.0.1:5203
   for p in row-outing-whole row-outing-lazy row-crossing row-crossing-lazy \
            row-powerten row-powerten-whole row-regatta row-regatta-boat row-regatta-seated; do
     TIDEWATER_URL=$U node tools/playtest/play.mjs tidewater --policy=$p --inject; done
   tools/arcade/check.sh --play          # Keel's five policies, tw-row and tw-row-boat among them
   ```

   **Where:** on the box, on its AMD card, as soon as the session running prompt 04 has recorded
   in `COORDINATION/DECISIONS.md` how the harness and capture are run there (it was doing so on
   9 December at 04:08 and had not yet written it). A copy of this worktree is already in
   `box:~/tidewater-store/work/03-oars/checkout/` with its packages installed (506 MB; refresh it
   with the two `rsync` lines of the package's `STORAGE.md`, "Box first"). Until then on the Mac,
   when it has room: a run takes about 1 GiB of swap from a machine that is already short.
2. **Pictures.** The outing and the regatta with `--capture` for contact sheets and at most three
   clips, and stills with `tools/arcade/shot.mjs` of each boat at rest, under way, turning, landing
   and in a swell, from the chase camera and from above. Then **look, three rounds**: the hull mask
   with a rower aboard and in a swell, the oars meeting the water, the dip angles, the camera, the
   bow wave and puddles, the spare oars, materials beside the pristine build, `?noArcade`.
3. **Re-set the pars** (`events/row/course.ts` `PAR`) if the page runs differ from the closed loop.
4. Known and not done: the craft's chase camera is still not kept out of the float or other craft
   (it is raised near home instead; a request to the kernel is filed); the rowboat still lies
   hidden behind the M.33 (a layout question for Lekan from Keel); a resting scull is carried by
   the wind at up to about 1 m/s (as a real one is; whether it is pleasant is for a person); no
   real tape of a rower who hinges, or of one side-on, exists.

## For First Light

- Merge `456d5ac` (`pipeline.ts`) with 01's and 05's edits to the same file: mine sits after the
  original stroke detector's snapshot and in `reset` / `setConfig`.
- The stand-in `crossing` card in 02's director gives way to this branch's (same id).
- `events/row/module.ts` stands down when `arcade.director` is truthy: set it, or tell me the name.
- New flags: `rowStance`, `rowEvent`, `rowBegin`, `rowReach`. New state blocks: `row`, `rowEvents`.
- One new bus name, `row:release { craft, speed }`, declared by module augmentation in
  `craft/row/module.ts`: fold it into `kernel/events.ts`. The craft telemetry gained `wet`.
- Two water-query points, slot name `arcade:row:scull`.
- A craft is built before `app.sceneRenderer` and `app.query` exist (`preloadArcade` runs first in
  `DolphinApp.js`). Rowing asks for both on its first frame. If First Light moves the preload, the
  check "built before the host has a renderer" in `test/arcade/row/headless.ts` still holds.
- Requests filed in `COORDINATION/REQUESTS.md`: 01 / 02 (kicks counted while aboard a craft), 04
  (normal and roughness maps in `EngineModel`), 09 (a synthetic stroke with knees, a seated body),
  the kernel (a craft's chase camera and the float).
