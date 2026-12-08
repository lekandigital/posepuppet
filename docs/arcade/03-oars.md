# 03 Oars: rowing made whole

Prompt 03 of the Tidewater game package (v2). Claude Fable 5.2, no helpers, on the MacBook M5.
Worked 2026-12-06 07:39 to 13:55 EST and 2026-12-08 09:00 EST onward. Branch `game/03-oars`,
from `game-keel-v1`. Nothing pushed.

**Read this first.** The code, the models and 183 mechanical checks are done. **Almost none of it
has been played or looked at in the page since it was written**, because the Mac's free disk fell
under the harness's floor (4 GiB free on 8 December; a game run needs 8, a recorded one 12). One
body run and four stills exist, from 6 December. What that one run proved, what it found, and the
exact runs that are owed are in "Evidence" and "What is left".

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
  stays dry. The stand-ins never registered one. Each boat now hands its hull volume to it.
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

### 4. The grammar: run, and the power ten (`run.ts`)

- **Run** is one number, 0..1, in three tiers, published as `row:run { craft, tier }`. Each counted
  stroke moves it toward that stroke's quality. Whole steady strokes reach the top tier in nine
  strokes; full-length strokes with the arms alone (legs in view) settle in the second; half-length
  never passes the first; stopping drains it in about eight seconds. At full run the hull's
  resistance is 86 % of its own: she carries further between strokes.
- A stroke's quality also sets how much of a person's force the blades are given: a whole stroke
  all of it, arms-only about half, half-length a fifth.
- **The power ten** is armed by the top tier and begun by lifting the rate a tenth (or by its event,
  or the button). Ten strokes, each scored on its length, full-length ones given 22 % more force;
  the number is her speed at the tenth, published stroke by stroke as `row:powerten`. It spends the
  run.
- Every counted stroke is published as `stroke { craft, force, quality, rate, tier, length }`.

### 5. Three events, and how they start (`src/arcade/events/row/`)

| Event | Number | Marks (scull / rowboat) |
|---|---|---|
| **The crossing**: long steady strokes to a far mark found in open water ahead (a named place when one is in reach) | metres made good for every stroke | 6, 7.8, 9.2 / 3.4, 4.5, 5.3 |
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
- The pars are **set from the offline model**, not yet from body runs (table below).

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
looked at.**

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

`tools/arcade/check.sh`: all pass (types, unit 101, controls 99, arcade 375 in 17 files, golden
signals 23 of 23, kick v2, local assets, 23 flags). Rowing's own are 183 in six files:

| File | Checks | What it shows |
|---|---|---|
| `test/arcade/row/stroke.ts` | 37 | Both real tapes (skipped when absent) and synthetic bodies: 18 to 36 a minute, half-length 0.59, a flick is nothing, the hinge seen with knees bending and not without, waist-up framing, side-on, dropouts, a hesitation, a two-stage pull, arms up, leaning, squats |
| `test/arcade/row/physics.ts` | 12 | Keel's checks, unchanged: 2.92, 4.03, 4.74 m/s at 20, 28, 36 a minute |
| `test/arcade/row/follow.ts` | 17 | By body 3.31, 4.17, 4.46 m/s; a surge of 1.25 m/s within each stroke; a rest at the finish is not a brake; 84 degrees of turn in 12 s; one whole stroke from rest gives 2.81 m/s, arms-only 1.73, half-length 0.60, a quarter 0.31 |
| `test/arcade/row/run.ts` | 22 | The tiers, the drain, the power ten |
| `test/arcade/row/events.ts` | 55 | The courses against the real terrain, the far mark, ghost crews, each event from begin to end, the director's context, rivals |
| `test/arcade/row/boats.ts` | 40 | The files the engine can read, real scale, closed hull volumes inside the skin, the physics told about the drawn oars, seats and grips, calibration |

The offline model of each kind of rower (the follow rower and the run, driven by an idealised body
signal), which the pars are set from:

| Scull | 20 a minute | 24 | 28 | 500 m at 28 | Tenth stroke of a ten |
|---|---|---|---|---|---|
| Whole strokes | 3.36 m/s, 9.8 m a stroke | 3.88, 9.4 | 4.25, 8.7 | 125 s | 4.58 m/s |
| Arms and trunk, legs in view | 3.21, 9.3 | 3.48, 8.4 | 3.59, 7.4 | 147 s | 3.89 |
| Half-length | 0.5 | 1.97, 4.8 | 2.03, 4.2 | not in time | 1.99 |

### Level 2: automated play

**One run, before two fixes.** `tw-row` on 6 December at 13:21 EST, with four sessions playing
(30 frames a second, swap 16.6 GB: not a product number):

- Boarded the scull by raising both arms, 15.6 s after starting to swim. Passed.
- Strokes made at 26 a minute were read as 26 a minute, full length, quality 0.70, second tier:
  as designed for arms and trunk with straight legs in view. 66 strokes counted, 441 m rowed.
- **Failed:** she never reached the mark 70 m off. Under a full lean she turned 2 degrees a second.
  The run's samples showed why: the buried blade, no longer outrunning the water as the hands
  slowed and rested at the finish, braked on the outside (about 480 N for a third of a second) and
  swung her back three quarters of every turn. It also cost speed (2.9 m/s where the model gives
  3.5). Fixed in `rowerFollow` (the blade comes out when it stops outrunning the water) and shown
  offline (`follow.ts`: 84 degrees in 12 s, no loss from a rest at the finish).

**Not run since:** `tw-row` and `tw-row-boat` on this branch (the contract's standing checks),
every `row-*` policy, every persona. The fix above, the events, the day gate, the run tiers in
play, seated play and both boats' outings are unproven by body.

### Level 3: looked at

Four stills of the first render, 6 December, both boats at the berth (in the run record):

- Rowboat from the shore side and from above: a planked wooden boat sitting in Tidewater's light,
  its shadow on the sand under clear water; **no water inside from either view**.
- Scull from the shore side and from above: a white shell with riggers and blue-bladed sculls;
  the cockpit dry from above.
- Seen wrong, changed since, not looked at again: the rowboat's spare oars poked through her bow
  (now shipped along the thwarts, blades aft); the lay figure sat in both unmanned boats (now
  hidden until someone boards).

Not looked at: either boat under way, turning, landing or in a swell; the oars meeting the water;
the camera; the bow wave and puddles; the events' gates, lanes and ghosts; the interface slots;
`?noArcade`; light and dark; Safari. No contact sheets or clips exist.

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

## What is left

1. **The runs that are owed, once the Mac has 8 GiB free (12 to record).** In this order:

   ```
   cd /Users/lekan/Dev/tidewater-game/03-oars && tools/arcade/store.sh preflight run --local
   tools/arcade/dev-server.sh &          # if port 5203 is not already serving
   U=http://127.0.0.1:5203
   TIDEWATER_URL=$U node tools/playtest/play.mjs tidewater --policy=tw-row --inject
   TIDEWATER_URL=$U node tools/playtest/play.mjs tidewater --policy=tw-row-boat --inject
   for p in row-outing row-outing-boat row-outing-whole row-outing-lazy row-seated \
            row-crossing row-crossing-lazy row-powerten row-powerten-whole \
            row-regatta row-regatta-boat row-regatta-seated; do
     TIDEWATER_URL=$U node tools/playtest/play.mjs tidewater --policy=$p --inject; done
   ```

   Then the same outing and regatta with `--capture` for contact sheets and clips, and stills with
   `tools/arcade/shot.mjs` of each boat at rest, under way, turning, landing and in a swell, from
   the chase camera and from above.
2. **Re-set the pars** (`events/row/course.ts` `PAR`) from those runs.
3. **Look**, and iterate three rounds: oars meeting the water, the dip angles, the camera, the bow
   wave and puddles, the spare oars, materials beside the pristine build.
4. Things known and not done: the craft's chase camera is still not kept out of the float or other
   craft (it is raised near home instead); the rowboat still lies hidden behind the M.33 (a layout
   question for Lekan from Keel); no real tape of a rower who hinges, or of one side-on, exists.

## For First Light

- Merge `456d5ac` (`pipeline.ts`) with 01's and 05's edits to the same file: mine sits after the
  original stroke detector's snapshot and in `reset` / `setConfig`.
- The stand-in `crossing` card in 02's director gives way to this branch's (same id).
- `events/row/module.ts` stands down when `arcade.director` is truthy: set it, or tell me the name.
- New flags: `rowStance`, `rowEvent`, `rowBegin`, `rowReach`. New state blocks: `row`, `rowEvents`.
- Requests filed in `COORDINATION/REQUESTS.md`: 01 / 02 (kicks counted while aboard a craft), 04
  (normal and roughness maps in `EngineModel`), 09 (a synthetic stroke with knees, a seated body),
  the kernel (a craft's chase camera and the float).
