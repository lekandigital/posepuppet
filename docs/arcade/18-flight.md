# 18 Flight: flying the three seaplanes as War Thunder is flown (record)

Asked for by Lekan on 2026-12-09 ("Tidewater — War Thunder Aircraft Flight Replication"): Mouse Aim
with a Virtual Instructor, War Thunder's keys, its camera, then Arcade and Realistic flight, engine
response and simple damage, in two phases, without changing the water. Not one of the numbered
prompts; it took the next free number. Run by Claude Fable 5.2 from the MacBook M5, with every
test, every browser flight and every picture made on the box (its AMD card; the RTX 3090 Ti was
never asked). Three helpers (Claude Fable 5.2, reading only): two digested nine of the eleven
research reports, one checked every recommendation against the code for the coverage table. Branch `game/18-flight`, made from `game/04-seaplanes` at `3fae9e1`, with 04's later
commits merged (`a9576f6`, up to `d3ddd77`).

The rules everyone works to are in `CONTRACT.md`. This file is the record: what was built, why it
is built that way, what each level of evidence shows, and what is left.

**Status: Phase 1 (controls, camera, the flying itself) and Phase 2 (Arcade and Realistic flight,
engine and feedback, simple damage) are built, tested without a screen and flown in the browser on
the box. No person had flown it when this was written, and nothing was measured against War Thunder.**
**Lekan flew it afterwards, and a follow-up of 2026-12-20 (the next section) changed what is drawn, the
camera on take-off, free look, the Instructor's dive, turn and climb, and the aircraft's shadows. A second one
(2026-12-20 and 21) let a gentle touch of the water through. Lekan flew that too and was still held off the
water; on 2026-12-22 the water was made hers to meet at any speed ("Open water", after the follow-up's section),
and that afternoon it was checked as a player meets it, in every control mode and in the racers ("Open water,
checked", just before it).** Phase 3 is a plan
only (at the end). The Phase 1 checkpoint is tag `flight-phase1` (`0b23c25`). What each research
report asked for and what became of it is `18-flight-coverage.md`.

## The playtest follow-up (2026-12-23): she stays on the picture, her wings settle, every meeting with the water is judged

Asked for by Lekan on 2026-12-23 ("PROMPT 18 — Red M.33 playtest follow-up"), after two flights of the red M.33 in the
preview on port 5228 and a set of numerical probes run against `b8815f76` (`Tidewater-18-Test-Evidence.zip`). Base:
`game/18-flight-polish` at `b8815f76`. **Nothing of this is committed** (he asked for no commits): it is the worktree's
uncommitted diff, kept as patches in the run folder (see "Evidence" at the end of this section). The preview on 5228
was the red trial tree at `49cc53ca`, whose flight code is `b8815f76`'s to the byte: what he flew is what the probes read.

The probes were re-run here first, unchanged, against the unchanged tree: all six gave the ZIP's results byte for byte
(with the repository's `tsx`: this Mac's Node 26 no longer has the flag the ZIP's commands use).

### 1. The chase camera

**Found.** Two metres over flat water at 200 km/h, 500 mouse counts upward in a fifth of a second put the whole of her
outline under the picture for 19 frames at 60 a second (20 in Realistic), and the view turned 32.31 degrees between two
frames. 443 counts did not do it, 444 did; at sensitivity 2, 225 did. C held and the view swept up, let go a second
later: 33.68 degrees in one frame on the way back.

**Cause.** `keepInFrame` (camera.ts) turns the view after her when something has moved the camera off its boom (here
the sea's floor: with the ring 60 degrees up the boom wants the camera 13 m under the sea). It let the turn go, all of
it and at once, when her outline measured larger than the picture; and that was measured on the flat picture, where
anything far from the centre is stretched. Twenty-five degrees under the bottom edge she measured "too large to fit",
and a turn of thirty degrees became none in one frame.

**Changed** (camera.ts, one line of module.ts):

- `keepInFrame` measures everything as angles about the view, in which a turn moves her by exactly itself however far
  off the picture she is. Her whole outline is kept while it fits; as it comes to fill the picture (`FIT_FROM`, 85 %) the
  turn passes over, with no step, to the one that keeps her **core** on it (`CORE`: her fuselage and wing roots), and a
  core too large in its turn (the lens almost on her) is centred. A view thrown more than 70 degrees from her
  (`frameWide`) is first brought back the shortest way, so that up-and-down and side-to-side are separate things when
  they are worked out. Close to the lens the turn is let go by the lens's distance from her middle (half a span to
  0.85 of one), not by her depth along the view.
- A camera held up by the sea or the ground keeps the boom's length from her while she is low: it is moved out along
  the floor instead of being lifted straight up. Lifted, it came up under her: with the ring at 80 degrees from five
  metres it was a metre and a half under her keel and the picture was her belly. With her four fifths of the boom's
  length or more above the floor (12 m for the M.33) a lifted camera is never near her, and it is lifted as it always
  was; between 0.6 and 0.8 the two are mixed.
- The picture is kept on her through a change of view as well (`FlightCamera.keeps`). It used to be left off for the
  four tenths of a second a change takes: a view that was being turned after her was let go at the press and taken up
  again afterwards, a step each time.
- The ring swept PAST straight up near the sea (900 counts is 113 degrees). High up the camera passes under her and
  comes up ahead. Over the sea it cannot; it stays on the water behind her and goes round her as the picture is turned
  upright again (`overTop`), which is done at half the rate while the camera is on that line.

Nothing else: the aim is not capped, the horizon is not locked, nothing is zoomed out, no input is smoothed. The mouse
still moves the ring across the camera's own frame, as it did.

**Tests** (in the project): `test/arcade/flight/frame.ts`, 23 checks (the over-the-top case alone is 96 flights), with a helper `_chase.ts` that flies the page's
own order without a screen (the real Controls, Flyer, DrawnPose, FlightCamera and keepInFrame; whole mouse counts).
Asked of every case: no frame with none of her on the picture, and no frame in which the picture turns more than the
same hand turns it at 140 m, where there is no sea to hold the camera (15 % and half a degree over that is allowed).

| Case (60 frames a second unless said) | Before | After |
|---|---|---|
| 500 counts up in 0.2 s, 2 m, Arcade: frames with her wholly off the picture | 19 | 0 |
| ...the most the view turned in a frame | 32.31° | 4.12° (the same hand at 140 m: 4.99°) |
| ...Realistic | 20 frames, 32.27° | 0, 4.10° |
| 443 and 444 counts | passes, fails | the same picture to within a hair |
| sensitivity 2, 225 counts | 15 frames | 0 |
| 30 and 120 frames a second, uneven frames, 2 / 5 / 20 m, five hands (120 to 640 counts): 120 flights | lost at 2 m | 0 lost, no step |
| zoom, close view, 4:3, 21:9, 9:16, distance 1.1 and 2.4, crosswind, the racers: 48 flights | steps of 21° to 38° | 0 lost, no step |
| C held, 500 counts up, let go | 33.68° on the return | 5.1° (at 140 m: 6.5°); the aim never moved |
| C held and swung round her (760 counts sideways) | | unchanged: the orbit and its return are what they were |
| V pressed near the water while the view is being turned | | no frame over 3.7° (the same presses at 140 m: 7.5° to 8.2°) |
| take-off from rest with the ring raised 31°, to 40 s on | | 0 lost |
| bank reversals, a dive and a pull-out from 5, 20, 140 m: 18 flights | | 0 lost, her core never cut |
| the same hands at 140 m, up and down: 80 flights | 0 lost | 0 lost, her core never cut |
| the ring swept past straight up (900 counts, 113°) from 2 and 5 m | 23° to 35° in a frame; her outline cut by the edge for up to 0.75 s | 0 lost, not cut; the picture turns no faster than 1.1 times what the same hand turns it at 140 m |
| ...to 139° (1,100 counts) from 2, 5 and 8 m | 27° to 42° in a frame | 0 lost, not cut; for a frame or two up to 2.2 times the same hand's rate (14° in a frame at 60 a second) |
| ...either, from 12 m | no fault | as it was (the camera is simply lifted there, as before) |

The existing camera tests (40) pass unchanged but for one line that modelled "off during a change of view".

**Remaining differences.** (a) Looking up with C from near the water, the view now stops with her at the bottom of the
picture; it used to leave her. (b) The ring swept past straight up near the sea carries the camera round her on the
water: swept to 139 degrees, the picture turns for a frame or two up to 2.2 times as fast as the same hand turns it
high up. (e) **Not fixed, and in one respect worse:** the ring swept more than about 180 degrees in one movement (1,430
counts or more: over the top and down behind her) within ten metres of the sea. She is never off the picture or cut by
its edge, but as the view passes dead astern of a camera that is behind her the picture turns 44 to 50 degrees in one
frame; on `b8815f76` the same sweeps turned it 27 to 37 degrees and cut her outline. (`tools/far-over.ts` in the run
folder flies it.) (c) In the close
view, with the camera held on the sea beside her, her wing tips can be cut by the picture's edge; her fuselage is not.
(d) With her pressed to the bottom edge the interface's strip is over her. No other route to a picture with only sky in
it was found at height: 80 flights at 140 m with the same hands, none.

### 2. Her wings rocking

**Found.** A fixed ring for thirty seconds at 140 m and 200 km/h in a 7 m/s crosswind: her bank moved through 4.24
degrees in Arcade and 6.86 in Realistic (seconds 10 to 30), at 2.43 and 3.60 degrees a second RMS, reversing 16 to 18
times. The frame rate made no difference (30, 60, 120), nor did the camera's shake; with only the gust across her path
taken away there was none.

**The chain, each link measured** (`test/arcade/flight/settle.ts`): the gust across her path jitters from one 1/120 s
step to the next (it is a number kicked every step) -> her nose swings into it (0.87 degrees of heading in Arcade) ->
the Instructor banks for a nose that is off the ring (what it asks, 4.87 degrees, and what she banks, 4.24, move
together). The Instructor's answer to a small error is quick on purpose (3 degrees of aim is 12 of bank); halving it
made a 3 degree turn five times slower, which was refused.

**Changed** (flyer.ts, `roughAir`; `GUST.settle = 0.5`): she is given the gust along the sea followed over half a
second, which is about what a wing ten metres across would feel of it at her speed. What lasts comes through whole,
and the steady wind is not touched; the jitter does not. No gain of the Instructor's is changed. The gust up and down
is given as drawn. `GUST.settle = 0` is the air exactly as it was (the tests fly their "before" with it).

| 7 m/s crosswind, 200 km/h, 140 m | Arcade before | after | Realistic before | after |
|---|---|---|---|---|
| bank moved through | 4.24° | 2.83° | 6.86° | 4.79° |
| roll rate, RMS | 2.43°/s | 1.33°/s | 3.60°/s | 2.08°/s |
| reversals past 1°/s in 20 s | 16 | 12 | 18 | 14 |
| her wings' line on the picture (real camera, drawn pose) | 3.75° | 2.40° | | |

Other headings, winds, speeds and aircraft (114 flights: M.33 at 160, 200, 260 km/h, S.6B at 300, M.C.72 at 320; winds
of 3.5, 7 and 12 m/s from ahead, astern and across): never worse; taken together the roll rate is down 46 %. Steering:
in still air a turn of 3 degrees and one of 25 are what they were to the last digit of every frame; in the crosswind,
timed with the weather's own wander taken out (the same flight flown without the move, subtracted; six moments of the
weather each), a 3 degree turn reaches 90 % in 0.91 s before and after (Arcade) and 1.4 to 1.7 s before, 1.42 after
(Realistic), and 25 degrees in 1.43 and 1.77 s both ways. Pitch: the ring lifted 10 degrees, her nose starts and
arrives as it did.

**Remaining.** She still rocks through 2.8 degrees (Arcade) in a 7 m/s crosswind, which is the game's default sea's
wind: that is the Instructor answering a gust that lasts. A longer `settle` takes more away (1 s: 2.15 degrees, 0.80
degrees a second, in the playtest's own table) and is one number; whether what is left is the settled wing he wants is
his to see in the page.

### 3. The water: what is judged, and what was wrong

Two measures, and they are different things (skim.ts, as its header now says):

- **the meeting**: her own sink at the point of her bottom that goes in, the step it goes in (that point's velocity:
  hers and her turning). Hurt over 2.6 m/s; at 6 m/s a wreck at that step (`steep`). On flat water with no turning it is
  her speed times the sine of her path's angle under the horizon: at 5 degrees, 6 m/s is 247.83 km/h (met at 247 she
  is not wrecked in that step; at 248 she is). Her nose's pitch and the ring's angle are not in it.
- **the push** while she is in the water, in her own weights: hurt over 4, a wreck (`broke`) at 9 held for four steps
  of 1/120 s (an impulse that changes her vertical speed by 2.9 m/s: never one reading).

Neither is a speed limit: flown from 5 m in Arcade, at 212 km/h with the ring 2 degrees under the horizon she met the
water at 0.31 m/s and skimmed for six seconds unhurt; at 204 with it 20 under she met it at 9.7 and was wrecked in that
step. Every figure is a gameplay estimate. None is a measured limit of a real M.33, and none is claimed.

**Fixed.**

- *Going back in.* A wet step up to 13 steps after the last one was the same contact and took its figure whatever it
  met the water at: forced, a kiss at 0.4 m/s and a strike at 7 m/s thirteen steps later was no crash, and fourteen
  steps later it was. Now every time she goes from dry to wet her sink there is judged; inside one contact she is
  charged only what it is over the meeting already charged, so one meeting is never charged twice (`again`, `hitWas`;
  damage.ts `already`). What a "contact" is for the page's spray, its wake and the count is kept apart from that, and is
  exact: dry for under a tenth of a second (11 steps) is the same one, a tenth or more a new one.
- *The comment.* skim.ts said her structure gives way "at six and a half"; the code's figure has been nine for four
  steps since 2026-12-22.

Checked on real paths before and after: the ZIP's 248 free trajectories end exactly as they did (212 flying on, 18
steep, 8 nose, 4 broke, 5 hurt past mending, 1 hard alighting), with the same damage to every digit; one count of
contacts went from 3 to 4. Of 1,030 wet transitions in them, eight were inside a contact, the hardest at 1.11 m/s.

**Checked and left as it is.**

- *A wave is not counted twice.* The meeting is her own sink only: on a face sloping up 8 % ahead of her, or on water
  rising at 1.5 m/s, it is the same figure as on flat water. The wave is felt once, where it belongs: the water's spring
  takes it whole (her bottom is deeper in it), and the damper takes half of the speed the face comes up at
  (`faceShare`). What she is told of the sea can be a frame or three old; it is believed to move no faster than a face
  can (`seaOwn`).
- *Against two NACA papers, for direction only.* TR-795 (Batterson, 1944: a float dropped in the impact basin at fixed
  trim) found the greatest normal acceleration rising with the resultant speed, as its square, and with the flight-path
  angle. Here the push in the first contact rises with both; with speed it goes as about the 0.8 power, not the
  square: at 300 km/h this model is kinder, against 200, than that float was. TN 3419 (Parkinson, 1955: models in
  waves) says the measured quantities go with wave length and height; here a contact's cost goes with the sea's
  preset. Neither paper's numbers are used.
- *The rise after a gentle touch by Direct controls* (4.5 to 6.5 m in six seconds, stick left alone): about half is the
  water and half is the wing. The water's push over a third of a second turns a sink of 0.4 to 0.6 m/s into a climb of
  0.4 to 0.6; its moment lifts her nose by 0.7 to 1.5 degrees, and her climb grows to 1.0 to 1.3 m/s after she has
  left (without the water's moment: 0.7 to 0.9, and a rise of 2 to 3 m). Six seconds at that is the rise: by Direct
  controls nothing brings her path back. Eased forward a hair while she climbs, she rises 0.4 to 1.2 m. Not changed.

Tests: `test/arcade/flight/impact.ts`, 15 checks.

### 4. In the page

Flown on the box's AMD card from copies made of the clean red tree (`49cc53ca`) with the patch applied inside them;
the red aircraft's file asserted in every run. "Before" is `eb015220` (the game code of `b8815f76`), flown with the same
harness. The camera's cases are begun by placing her (as the playtest's are seeded); the take-off before them, and every
water flight, is real. The harness does not hold pointer lock: its counts go in where a captured mouse's go.

| The `frame` piece, 60 frames a second, default sea (wind 7 m/s) | Arcade before | after | Realistic before | after |
|---|---|---|---|---|
| 500 counts up in 0.2 s at 2 m: frames off the picture | 30 (0.5 s) | 0 | 35 (0.58 s) | 0 |
| ...the most the picture turned in a frame | 34.87° | 4.10° | 36.03° | 4.03° |
| ...the same hand at 140 m | 5.02° | 5.02° | | |
| 150 counts in 0.15 s at 2 m | 0, 1.87° | 0, 1.89° | 0, 1.89° | 0, 1.92° |
| C held, 500 up, let go a second later | 52 frames, 39.91° | 0, 5.13° | 52 frames, 39.64° | 0, 5.18° |
| ...the ring before and after | 1.7°, 1.7° | 1.7°, 1.7° | | |
| 380 counts, then V three times | 12 frames, 10.57° | 0, 3.32° | 13 frames, 12.57° | 0, 3.36° |
| 900 counts from 5 m | 25.49° | 0, 6.13° | 25.65° | 0, 6.07° |
| a fixed ring for 25 s at 140 m, 200 km/h: bank moved through | 4.47° | 2.94° | 7.25° | 4.96° |
| ...roll rate RMS; reversals | 2.41°/s; 16 | 1.31°/s; 11 | 3.43°/s; 18 | 2.02°/s; 13 |

| Water, final build, Arcade, Mouse Aim, from a real take-off | First contact | Contacts | Hardest push | Hurt at end | Ended |
|---|---|---|---|---|---|
| 200 km/h, default sea (wind 7) | 202 km/h, sink 0.69 m/s | 10 | 9.01 W | 0.2 | flew on; all 9 assertions |
| 207 km/h, Choppy (wind 12) | sink 0.64 m/s | 7 | 7.51 W | 0.1 | flew on; all 9 |
| 260 km/h, Calm (wind 3.5) | sink 0.41 m/s | 11 | 4.95 W | 0.01 | flew on; all 10 |
| 304 km/h, Calm | sink 0.36 m/s | 6 | 2.16 W | 0 | flew on; all 10 |
| full throttle, default sea | 335 km/h, sink 0.61 m/s | 1 | 12 W (the ceiling) | | `broke` 0.1 s after the touch |

The full-power breakup the playtest saw is the last line. From the trace: her own sink was 0.6 m/s, a gentle meeting;
the face of a two-metre swell under her steepened to 0.071 rise per metre, which at 93 m/s is water coming up at her at
6.6 m/s; worked out independently of the model that is a normal approach of 7.2 m/s, itself over the figure a meeting
is a wreck at. She went from 11 to 70 cm into the face in five frames, the push reached the twelve-weight ceiling, and
her structure gave way a tenth of a second after the touch, with 2,356 drops of spray. Not a meeting judged too hard:
a wave met at speed, judged by the push. Whether the default sea should cost that is Lekan's (`SKIM.faceShare`).

In none of these water flights was she off the picture for a frame (4,682 to 7,998 frames each).

Not flown (the queue was cut; `tools/QUEUE.notflown` in the run folder): 250 and 300 km/h HELD on the default sea, 250
on Choppy, Realistic on the default sea, Direct controls and the Mouse joystick again, a destructive dive in the page
(the three test files cover those; the page flights of 2026-12-22 flew the last three on the contact model as it was
before the re-entry rule), and the `frame` piece at uneven frames and on Calm.

### For the other lanes

- **09** (cases to reproduce): the three test files above are the cases, each a command; `wt-trace.mjs` has a new piece,
  `frame`, that flies the camera's cases and the 25 s hold in the page, and every run of any piece now reports
  `result.picture` (frames with her off the picture, the most the picture turned in a frame).
- **06** (contacts): the times, speeds, sinks and pushes of every contact in the page flights are in each run's
  `result.json` (`water.contacts`), listed in the run folder's `evidence/page-water.md`. One thing changed that a sound may hang on:
  `flight:skim` and `skim.contacts` now begin a new contact after 0.1 s dry exactly (it was up to 0.117 s).
- **10** (integration): everything is inside `src/arcade/flight/`, its tests and `tools/playtest/policies/wt-*.mjs`;
  no file of another owner, no new flag, no asset. Uncommitted on `b8815f76`.
- **04**: nothing new. A body and the old keys are still held off open water by `assist()`, as reported on 2026-12-22.

### Where the evidence is

Run folder: `~/Downloads/Context Dumps/2026-12-23/Tidewater 18 playtest follow-up run (2026-12-23)/` (`REPORT.md`;
`patches/` with a sha256 beside each; `baseline-b8815f76/` the ZIP's probes re-run on the unchanged tree; `after/` the
same probes on the changed one; `checks/`; `evidence/` the page flights, a sheet of stills before and after, the Node
probes). Box: `~/tidewater-store/work/18-flight-r20/` copies `pf1-49cc53ca-051439` and `pf4-49cc53ca-053852`, runs
`out/pa*`, `pb*`, `pw*`.

## The follow-up of 2026-12-20: what is drawn, the camera on take-off, free look, the Instructor's dive and turn, shadows

Lekan flew it, and asked (2026-12-20) for a focused follow-up: keep the responsive controls, the close
chase view and the way she carries her weight; fix the choppiness, awkward climbs, dives and banks,
the moment the aircraft leaves the picture on take-off, rough C free look, and a shadow glitch on the
aircraft; use the red M.33. Phase 3 stays deferred. Branch `game/18-flight-polish`, made from
`game/18-flight` at `a43c5d9`, which is left as it was. Claude Fable 5.2; one reading helper (the
engine's shadows).

**Each fault was reproduced and measured before anything was changed**, with one thing varied at a
time, and each change can be left out again: `?flyWithout=between,handover,floor,frame,look,push,turn,climb,shadows`
(or `all`: the layer exactly as it was on 2026-12-09). That flag is how "before" and "after" were flown
on one build, and how a person can feel any one change by itself.

### How it was traced

- `?flyTrace` (`flight/trace.ts`): one row for every frame that is DRAWN: the hand (mouse counts, keys
  held), the flight model's fixed steps that frame and what its accumulator kept, the model's pose, the
  pose she was drawn at, the camera as finally placed (after the sea's floor, the boom, the push out of
  the float), the two marks, and where eight points of her outline (fuselage, wing, tail) fell on the
  picture. It records and changes nothing. The ten samples a second of `wt-fly.mjs` cannot see a hitch
  of a frame or two.
- `tools/playtest/policies/wt-trace.mjs`: ONE scripted flight (taxi with two small corrections, the
  run, the ring lifted, lift-off, a climb eased into and then steepened, level, small corrections each
  way, a dive and out of it, a bank and an abrupt reversal, free look four ways, the three views, an
  approach and an alighting) on a frame clock of its own. The page is loaded with `?bench` (Tidewater's
  seeded mode, in which nothing draws a frame by itself) and every frame is `app.frame(dt)` from the
  script with the time step the cadence names: 30, 60, 80 and 120 Hz, a mix of 8.3, 12.5 and 16.7 ms
  frames, a clock 0.1 % off the model's, and a 100 ms hitch every eight seconds. The same hand at the
  same moment, frame for frame, before and after. Stills and film are taken between frames with the
  clock stopped and piped; nothing is written over and nothing is removed.
- `wt-analyze.mjs` reads a trace; `wt-box.sh` puts a tree on the box and plays it with no `rm` in it
  (every copy is a new directory made from a commit, verified byte for byte against git, and served on
  a free loopback port; `fly-box.sh`, whose `sync`, `serve`, `stop` and `trial` each remove a directory,
  was not used).

### What was found, and what was changed

| | Measured, as it was | The cause | Now | As it was again |
|---|---|---|---|---|
| **Choppiness** | With 12.5 ms frames (a 120 Hz adaptive display running at 80) the flight model took one step, then two, every frame; aircraft, camera and world were drawn to move 0.43 m, then 0.87 m, in equal frames: drawn speed 36 % rms about its mean, half the frames twice the one before. Mixed frames: 20 % rms, worst 39 %. A display clock 0.1 % off the model's: frames that stand still and then double. Even 60 Hz: none | 04's `Sortie.step` advances her in whole steps of 1/120 s from an accumulator, and the frame drew the last whole step. The hand and the flight model were even; the first discontinuity was between the model's steps and the frame drawn | She is drawn where the model WILL be at the frame's own time: its last step carried on by its own velocity and turn rate for what the accumulator still holds (under 8.4 ms): `flight/draw.ts`. 12.5 ms frames: 0.0 % rms, worst 0.2 %; mixed frames 0.0 %, worst 3 %; the drifting clock 0.0 %, no frame standing still. Never behind the model, so no delay is added | `flyWithout=between` |
| **The hand-over** | At unstick the drawn aircraft and the camera hopped 7 to 20 cm in one frame, with 0.4 to 0.5 degrees of attitude; at touchdown 0.6 degrees | On the water she is drawn at 04's sprung height and eased pitch and bank, in the air at the rigid body's own; the change was made in one frame | The step is kept at that frame and let go by half every 0.09 s (drawing only). 0 cm, 0 degrees at the frame of the hand-over | `flyWithout=handover` |
| **Take-off** | Ring lifted 32 degrees on the run: she was wholly or partly off the bottom of the picture for 608 frames running (10.1 s). The camera standing on its floor jumped 0.65 m in one frame when a new sea height arrived (three times in nine seconds) | The camera wanted to be under the sea, was lifted up to 6.4 m by its floor, and went on looking along the ring; the floor copied each reading of the sea, which arrives in steps | The floor is followed, not copied (never nearer the last sea height read than 15 cm). When the sea, the ground or the float has MOVED the camera off its boom, the view is turned after her by just enough to keep her outline on the picture: 0 frames off in the same flight, the ring still on the picture above her. The distance is the same 1.5 spans; nothing zooms. (A camera where its boom put it is turned only to keep the picture's very edge: under two degrees in a hard bank, nothing when level) | `flyWithout=frame`, `floor` |
| **Free look (C)** | An orbit stopped dead at a half turn and came back the long way (179 degrees, at up to 1,112 degrees a second). Pressed again while the view was still coming back, it whipped to dead ahead first (619 degrees a second). With mouse smoothing on, the tail of a look was played into the aim on release (7.7 degrees in the test) | The wanted angle was clamped at a half turn and zeroed on release; a second press started from zero; one smoothing filter served both the aim and the view | It starts from where the view is, goes all the way round, and comes back the short way (106 degrees, 506 degrees a second at most, 0.47 s). The aim and the view each keep their own smoothing. The aim never moved while C was held, before or after | `flyWithout=look` |
| **A dive** | Asked for a dive of 45 degrees she began to push, gave it up a third of a second later, rolled through 360 degrees pulling 3.6 g, and wobbled level two seconds after arriving (M.33 Arcade: settled in 4.9 s) | A correction downward over 24 degrees was rolled over and pulled for; the hand always passes through smaller angles first, so she began one manoeuvre and changed to the other | An ordinary dive (to 55 degrees of correction) is pushed into with the wings level, at up to 1.6 times the preset's push. M.33 Arcade: on the aim in 3.1 s, settled in 3.0. The racers in Realistic are on the aim about a second later than the roll was and settled half a second sooner. Beyond 74 degrees she still rolls over and pulls | `flyWithout=push` |
| **A turn** | A level turn of 45 degrees ballooned her nose 17.6 degrees above the horizon and took her to 113 degrees of bank; a racer climbed 25 to 33 m in it | The turn asked for is often far more than her wing can give (a 25 degree error asks for eight g); the whole of her limit was pulled at once along wherever her lift then pointed, which at the start of a turn is mostly up | The turn is cut down first to what is left of her wing after holding her up, and while she is still rolling onto it only half of the pull beyond what holds her path level is made. Nose within 5 degrees of the horizon, 87 degrees of bank, 0 to 6 m. On the aim 0.2 to 1.3 s later than before: the old time was made by climbing | `flyWithout=turn` |
| **A climb** | Held on a ring 45 degrees up at full power the M.33 kept her nose there while her speed fell to 0.81 of her stalling speed, then nodded 11 degrees every 18 seconds for as long as the ring was left (31 degrees in Realistic; the racers 42 to 45, down to 0.64 of their stalling speed) | The Instructor brought her NOSE onto the ring whatever her speed, until her wing gave out; nothing asked whether the climb could be held | The ring is flown no higher than her nose can be held without losing speed: the path she can hold now (thrust less drag against her weight) plus her angle of attack, plus slack for speed in hand above 1.2 times her stalling speed. She settles to a steady climb at 1.18 of it (M.33 Arcade: 17.3 m/s, against 12.9 on average before), with no nod. A closed throttle with the ring left high is a steady glide. A climb she can sustain is flown to the last digit as before; a ring the hand is carrying over the top is not held back | `flyWithout=climb` |
| **Shadows** | Her own shadows flashed every other frame. Eight frames running at 65 m/s in the close view: the port float's brightness read 39 56 37 57 40 61 45 64 | The engine redraws its nearest shadow map every frame, the next every 2nd and the far one every 4th (`periods`, vendored `Shadows.js`; splits at 10, 60, 400 m). She moves over a metre a frame, 14 m from the camera on the boundary of the first two, so every other frame she was shaded from a map drawn with her a frame behind | While an aircraft is the craft in hand and faster than 10 m/s every map is redrawn every frame; slower than 6, moored, wrecked or left, the engine's own periods are put back. 38 36 37 39 41 43 45 42. No vendored file is edited | `flyWithout=shadows` |

**A fault of the follow-up's own, found by its trace and fixed (`074caf5`).** `f74cef0` kept the
picture's edge for her in every outside view. On the final build the look piece pressed V in mid orbit:
as the camera came out of the cockpit through her, her outline was larger than the picture, "too large,
so centre her" applied, and the view was thrown 50 degrees down for one frame. The edge is now not kept
while a change of view is being blended, an outline larger than the picture turns nothing, and the turn
fades out as any point of her comes within 0.4 of a span of the lens.

The one-variable test for the shadows: the same eight frames with `window.__app.shadows.periods = [1, 1, 1]`
set in the page and nothing else changed read 38 36 37 39 41 43 45 43 on the Mac (Metal), and on the box
(AMD) 41 59 41 61 46 64 43 59 as the engine is against 42 47 52 50 48 48 48 48. It is where her wing's
shadow falls on her own port float in the close view; the starboard float, which that shadow does not
reach, is steady in every run. The cause is the caster's speed and not its model, so the other two
aircraft and the blue M.33 are expected to show the same; only the red M.33 was photographed.

### What was not changed

- The flight model, its fixed step and 04's loop. `Sortie.step` is as it was (the five lines of
  2026-12-09 and no more); its private accumulator is READ, to know how far into a step the frame is.
  If that field is ever renamed the carry quietly stops and she is drawn as before.
- The water, the touchdown rule, body flight and 04's own camera: a body-flown aircraft is drawn and
  framed by 04's code exactly as before (the shadow rule alone also acts for a body: it is the same
  aircraft at the same speed).
- The chase distance (1.5 spans), the field of view, the horizon's share of her bank, shake.
- How eagerly the nose is brought onto the aim, her inertia, her stall and recovery, her energy, the
  difference between Arcade and Realistic, direct controls and the mouse as a stick.
- The time the hand waits: the aim moves in the frame the mouse does and a control surface in the next
  step, as before; nothing was smoothed to hide the judder.
- `state().flight`, `telemetry()` and every event: they are the flight model's, not the drawn pose's.
  One value is new: `limiter` may say `speed` (the climb she cannot sustain).

### What is a judgement, and whose

Four of the changes trade one thing for another, and a person has to say whether the trade is right:
the turn (level and on the horizon, against 0.2 to 1.3 s later on the aim); the dive (pushed at up to
1.9 g negative in Arcade, against a roll); the climb (the best climb there is, with the nose BELOW a
ring she cannot reach, against a nose held on the ring until she mushes); and how fast free look comes
back. Each has its flag; `GAINS.early` in `instructor.ts` is the one number for the turn (1 is as it
was) and `KEEP_SPEED` in `flyer.ts` the one for the climb.

### Evidence of the follow-up, by its level

**1. Proven without a screen (Node, on the Mac).** The nine mechanical steps of `tools/arcade/check.sh`,
run directly (the script removes its own log folder on success; the direct steps keep theirs): types;
unit 101; controls 99; arcade, every area; golden signals 23 of 23 byte-identical; kick v2; local assets;
the flag list (29); the harness parses. Run at `da565ee` and again at the final tip `074caf5` (arcade
857 checks in 30 files; the logs of both are kept beside the report). The flight area is 366 checks in
11 files (279 in 8 on 2026-12-09); 04's own seaplane checks are 312 in 8, unchanged.

- `flight/draw.ts` (11): 12.5 ms frames, mixed frames and a clock 0.1 % off, drawn at the model's last
  step (two speeds, one twice the other) and carried on between steps (even to fourteen places); never
  behind the model and never more than one step ahead; a hand-over's step of 20 cm eased to under 3 cm
  a frame, the same at 30, 60 and 120 frames a second; a step of sixty metres is not eased.
- `flight/camera.ts` (40, was 24): the traced take-off (ring 32 degrees up on the water: her whole
  outline on the picture, the ring still above her); level at height nothing is turned; no corner where
  the turn begins; a reading of the sea 47 cm higher moves a camera on its floor 9 cm a frame, not 66;
  free look round past astern, back the short way, pressed again in mid return; a change of view in mid
  orbit (and the picture's edge NOT kept for her while that change carries the camera past her, nor when
  her outline is larger than the picture); a cliff that closes on the boom draws the camera in by
  centimetres.
- `flight/controls.ts` (41, was 36): the aim gets exactly the counts made for it with smoothing on; an
  unlocked pointer moves neither aim nor view; free look on a player's own key.
- `flight/polish.ts` (48, new): the dive, the turn and the climb, each flown as it was and as it is, in
  all three aircraft and both presets.
- `flight/trace.ts` (7, new): the recorder records what it says.

**2. Flown in a browser on a frame clock of the script's own** (headless Chrome, hardware WebGPU: the
box's AMD card, `amd/gcn-4`; the Mac's M5, `apple/metal-3`; the red M.33, the page asking for
`m33-porco-rosso.glb`). The same scripted flight; "as it was" is the build of 2026-12-09 plus the
recorder on the box, and the same build with `?flyWithout=all` on the Mac.

| Frames | Machine | As it was: drawn speed about its mean, in the air | With the changes |
|---|---|---|---|
| 12.5 ms (80 Hz) | box, and the Mac | 36.4 % rms; 1,906 frames at twice the speed of the one before (both machines, to the figure) | 0.0 % rms, worst 0.2 %; none |
| 8.3, 12.5, 16.7 ms mixed | box, and the Mac | 20.2 % rms, worst 39.2 % | 0.0 % rms, worst 3.1 % |
| 120 Hz, the clock 0.1 % off | box / the Mac | 5.8 % rms; 8 frames standing still, 19 at twice the one before | 0.0 % rms, worst 0.4 %; none |
| 60 Hz, a 100 ms frame every 8 s | the Mac | 0.0 % (the long frame holds twelve whole steps) | 0.0 % |
| 30, 60, 120 Hz even | box / the Mac | 0.0 % at 60 | 0.0 % at each |

The whole flight in mixed frames on the Mac, as it was and with the changes (both alighted, neither
hard, no mishap, no page error): the hop at unstick 7 cm and 0.38 degrees, then none; 365 frames whose
drawn turn rate jumped, then 1; free look let go after an orbit of 240 degrees came back 179 degrees
at up to 1,112 degrees a second, then 106 degrees at up to 506; the aim did not move while C was held
in either. The hand reaches the aim in the frame it moves, and a control surface in the next step, in
both; her drawn attitude answers no later (58 ms against 104 by the same test, the old figure inflated
by the judder it was measuring through). Her nose's cross, worked out again from each row, lies where
the camera that drew the frame puts it to within 0.0001 of the half-picture over 14,333 frames, the
frames in which the view was turned to keep her on the picture included.

The take-off with the ring lifted 32 degrees, on the box, baseline build against the build with the
changes: 608 frames partly off the picture (10.1 s), then 0; lowest edge of her outline at -1.75 of
the half-picture, then -0.95; the camera's worst jump against her 0.64 m in a frame, then 0.23.

Two box runs carry a wrong name and are NOT "as it was": `c2off-flight-m33-uneven` and
`c2off-short-m33-80` lost their `flyWithout=all` to an unquoted `&` in my driver, and flew with every
change on (their `result.json` shows the address). They are kept as second runs of the same thing
(the 80 Hz figures agree to the last digit).

**3. Looked at.** Stills of both flights at every stage; the take-off pair (as it was: the top of her
wing at the bottom of a picture of sky; now: all of her, the sea, the ring above her); sheets of eight
frames running for the shadows (`shadow-sheets/`: a float that flashes, and one that does not).

**4. Not done by anyone.** No person has flown it since the changes. Nothing is measured against War
Thunder. Whether the turn, the dive, the climb and free look's return FEEL right is a person's to say.

## Open water, checked (2026-12-22, afternoon): the other hands, the racers, every contact counted, a wreck that splashes

Lekan read the section below and asked for it to be checked as a player meets it, not as a script places it: from an
ordinary take-off, with hands that are not perfect, in every control mode, in the racers and in Realistic; for the
damage to be judged ("Do not weaken physical consequences merely to produce passing tests"); for the harness to fail
when a contact it was flown for never happens; and for the recordings to be looked at. Nothing of the flight model was
begun again. This section is what was found, what little was changed, and what is still open.

### What was changed in the game (three small things, all in this layer)

- **The word in the strip.** 04's `status()` says "alighting" for anything under twelve metres and sinking. She read
  "Macchi M.33 · alighting" in a skim at 275 km/h (09, 2026-12-21). While this layer flies her in the air the strip now
  says **"skimming"** for as long as her hull or a float is wet (and 0.6 s after), and **"low over the water"** in
  place of "alighting" while she is too fast to alight. Every other word is 04's. Done where this layer already wraps
  the aircraft's hints and help (`module.ts`); 04's file is untouched.
- **A wreck in the sea throws up its splash.** Nothing was drawn of a crash: one frame she was flying at 220 km/h,
  the next she sat still in the water with "She went in" over her and no water had moved. At the frame 04's wreck
  begins, over water, this layer now throws a crown of spray up and outward along her length, heavier drops through it
  and mist that hangs, more the faster she came (`module.ts`, `wreckSplash`; `state().flight.skim.splashes` counts
  them). The wreck, its seconds, its words and its camera are 04's and are as they were.
- **`Flyer.aid`.** The flying aid a body is flown by is a field of the Flyer whose value is 04's own `assist` (a test
  holds that it is). It is there so that a change PROPOSED to 04's aid can be flown in the game's own aircraft without
  04's file being edited: see "A body and the old keys".

`state().flight.skim` gains `sprayDrops`, `wakeFed` and `splashes` (what is drawn, counted). The contact model
(`skim.ts`), the Instructor, the damage rules and every figure in them are exactly as in the section below.

### What was changed in the harness (`tools/playtest/policies/wt-trace.mjs`)

- **The water piece is flown by any of the three hands** (`--profile=mouseAim|direct|mouseJoystick`), the whole
  flight from the float: by Direct controls the take-off is the down arrow held until she is off, and from there the
  arrow keys are PRESSED AND LET GO as a hand does it (never under a twentieth of a second nor over three tenths,
  about five times a second at most); by the Mouse joystick the mouse is moved in whole counts, fourteen a frame at
  most. There is no ring to hold two degrees down, so the stick's flights are asked for a sink of about half a
  metre a second.
- **`--hand=rough`**: the ring wanders a degree or two up and down and four or five from side to side, slowly (the
  stick's sink and bank wander the same way). Nothing corrects for it.
- **New things to fly:** `--variant=steps` (one approach at each of 4, 8, 10, 11, 12, 13 and 16 degrees under the
  horizon: from a kiss to a wreck), `bank` (touched while turning each way, and with a wing put down by its own key),
  `long` (the ring held a degree down for `--seconds`, her wake looked at over her tail part of the way through).
- **Every contact is kept** (`result.water.contacts`): its phase, speed, her sink, the sink she met the water at, her
  keel before it, bank, attitude, what the hand was doing, the word in the strip, seconds wet, the water's push in
  her weights, how deep, g, damage added, spray drops thrown, times the wake was fed, and what became of her.
- **Every ending is kept, with whether it was MEANT** (`result.water.crashes`, by 04's own counter). A phase says what
  it means: `survive`, `destroy` or `either` (a measurement). A crash in a phase that did not mean one fails the run;
  a phase flown to wreck her that does not, fails it; a wreck that threw no splash fails it.
- **`--expectModel=m33-porco-rosso.glb`** asserts the aircraft file the page asked for and was given (and that it
  asked for no other M.33). **`--audio`** leaves `noAudio` out of the URL (06's request).
- **The skim piece.** `direct:none` was written down and passed, exactly as `brush:none` had been: its Direct pass
  tapped the stick one frame in eight, which never brought her down, in any run. Now EVERY `:none` fails; the Direct
  pass is flown by the same hand as above; a Mouse joystick pass is beside it; a stick's pass must also be flown
  away from the water. A pass has an intent, which goes with the sea (below). Damage is no longer a failure of
  that piece: on a real sea a skim costs her something, and that is the model.

### The sea she is skimming (measured, because everything else follows from it)

From the traces of these flights, the sea's height along her way as the page knows it:

| The game's sea | Crest to trough within 100 m of her way | The steepest tenth of it | At 200 km/h that face comes up at |
|---|---|---|---|
| Calm (wind 3.5) | 0.9 m, to 1.75 m | 5 degrees | 5 m/s |
| the default, "Breezy" (wind 7) | 1.7 m, to 2.8 m | 8 degrees | 7.5 m/s |
| Choppy (wind 12) | 2.8 m, to 6.1 m | 9 degrees | 8.6 m/s |
| Storm (wind 20) | 4 m, to 9 m | 11 degrees | 10 m/s |

The game's Calm is a sea of about a metre, and its default one of nearly two. No seaplane of 1925 would have been
put down on either; these are flown onto them at twice their alighting speed. The contact model is forgiving of that
on purpose (a wave's face counts half in the damper and not at all as the speed she "met" the water at; the surface
is soft for a hand's breadth), and what it then gives is below.

### A body and the old keys: what holds them off, and what would let them down (04's aid; not changed)

A body, and `?flyControls=classic`, fly through 04's `assist()`. Three things in it keep her off the water at speed:
its hold-off (a floor 3.5 m up while she is faster than one and a half times her stalling speed), the 12 m floor of
its fullest level with the power on, and its climb-out (a lean of under 0.15 with the power on below 5 m is climbed
back up). Flown without a screen through `Flyer.aid`, with COPIES of 04's function in which one branch was changed
(`tools/body-aid.ts` in the run folder of the day; 04's file was not edited):

| The aid | The M.33 at 200 km/h, power on, a lean held | The racers |
|---|---|---|
| as it is | never touches: held 4.4 to 5.1 m up at any lean (13.6 m at the fullest level) | the same |
| the hold-off left out (tried in the morning, undone) | a lean of 0.2 meets the water at 3.3 m/s (4.2 g); 0.4 and more is a wreck | wrecks |
| 04's own flare in its place | touches at 1.0 to 1.4 m/s at any lean, no damage | 1.75 to 2.5 m/s, to 3.9 g; 4.5 weights on a chop |
| a let-down to a SINK at the water (0.4 m/s, plus a quarter of a metre a second for each metre she is up) | touches at 0.33 to 0.53 m/s, 0.2 to 0.4 of her weight | the same |

The last was flown in all three aircraft at 1.6, 1.8 and 2.5 times the stall, in Arcade and Realistic, at leans of
0.2, 0.5 and 1.0 (54 flights: every one touches at 0.33 to 0.53 m/s with no damage), from 6 m and from 120 m, with an
unsteady lean on flat water and on a chop, with the lean let go (04's climb-out takes her up again: lean to come
down and touch, stand up and she is off), leaned back (a metre and a half up in 0.6 to 0.7 s), and with the lever
shut while fast (she touches, is slowed, and alights by 04's own alighting). 04's 90 body sorties flown with it in
and the water taken as open everywhere are all clean, as they are without it. The one thing found against it: 04's
climb-out fights an unsteady lean of 0.2 to 0.3, and has to act only under 0.05 over open water.

So what a body needs is three lines in `assist()` and one argument, and they are 04's to write: the exact lines and
every figure are in `COORDINATION/REQUESTS.md` (2026-12-22 15:38). Two things in it are Lekan's to decide: whether
the fullest level (a newcomer's) keeps its 12 m floor, and whether a lean can wreck her (with the round-out alone a
body is always caught, which is a pull-out; with "a lean past 0.6 is meant", a lean of 0.7 costs her a fifth to a
third of her airframe and 0.8 is a wreck). 04's old point mass (`?flyBody=classic`) has no skim at all: let down fast
it is 04's hard alighting, so it must go on being held off. Until 04 answers, a body and the old keys are held off
exactly as before.

### What 09 found on 2026-12-21, and what is true of each now

| 09's finding (`focus-skim-01`, the build of 12-21) | Now |
|---|---|
| The M.C.72's brush at 311 km/h: 2.65 g, over a limit of 2.6 | The limit belonged to a model in which she was let down to the level of the crests and lifted off them. Now the water is met: on the Calm sea her contacts at 306 to 334 km/h are 1.2 to 2.9 of her weights, 2.3 to 4.1 g, no damage (9 contacts, from a real take-off); on the default sea one brush at 339 km/h was 9 weights and 10.4 g, and the S.6B's at 328 km/h broke her up. A g limit on a contact is obsolete; what is held instead is below |
| Her keel's lowest reading 2.16 m under the surface (the S.6B's 0.86 m) | Not reproduced. In every flight of the day the lowest keel reading equals the deepest immersion, to the centimetre (the M.C.72: 0.37 m on the Calm sea, 0.67 m in the 9-weight contact). The old figure was read against the level of the crests ahead, which is gone |
| The strip read "Macchi M.33 · alighting" at 275 km/h | Fixed: "skimming" while she is wet, "low over the water" while too fast to alight (seen in the page, both racers and the M.33; kept for each contact in `result.water.contacts[].strip`) |
| "alight here · 5.4 km" drawn over the flight strip | Still so, and not this layer's: the mark is 04's, its drawing 07's (`ui/hud.ts`). It also sits under her tail in the chase view, on her wake, whenever the bay is behind her. Asked of 07 and 04 (`REQUESTS.md`) |
| Direct controls never touched (keel never under 1.83 m) | The script's hand, not the game: one frame of the key in eight. Flown by a hand that presses keys as a hand does, Direct controls touch, skim, bank and wreck from a real take-off (below); and `direct:none` now fails |
| No wake to be made out looking back at 286 km/h | Still so for a brief touch, and it is right: a touch of a fifth of a second is ten metres of water, seventy metres behind her a second later. A long skim's wake is in "Looked at" |

### For 09: what a check should hold now, and what no longer holds

**Obsolete** (true of the build of 2026-12-21, not of this one; a check that still asserts any of these is testing
behaviour that was removed on purpose):
- a limit on g in a contact (2.6 g), or on the water's push;
- that she flies on from ten seconds of repeated touches on the DEFAULT sea (this piece itself asserted it until
  the afternoon of 2026-12-22, when the Mouse joystick's flight was broken up by a wave in that phase);
- "no damage" after a skim, on any sea but the Calm one;
- "nothing of an arrival and 04's stats unmoved" for a steep approach, or on a sea rougher than the default: a
  wreck is one of the things that can happen, and it is 04's own `craft:mishap`;
- the keel's lowest reading as a separate thing from immersion;
- that a dry near miss a metre and a half over the crests stays dry (nothing holds her over the crests any more:
  the near miss is flown at three metres);
- that `brush:none` or `direct:none` can be reported and pass;
- the strip reading "alighting" in a skim.

**What holds** (each is an assertion of the `water` piece, and `result.ok` is false if any fails):
1. *Contact is required.* From a real take-off, with the ground assistance on, the ring two degrees under the
   horizon (or by the stick, a sink of about half a metre a second): her hull is in the water within 16 s (30 s by
   the stick), at any speed, any throttle, on any sea. A run in which she never touches fails.
2. *A skim is not an arrival.* While she is faster than one and a half times her stalling speed, a contact she
   survives leaves `mode` at `air` and adds no `craft:alight`, `craft:takeoff` or `craft:mishap`.
3. *She comes away.* The ring lifted (the stick eased back): clear of the water within a second (a second and a
   half by the keys) and a metre and a half up within three.
4. *Where she is promised to survive:* on the Calm sea, the M.33 at up to 250 km/h and the racers at 1.8 times
   their stall: the whole piece (the first touch, a six-second skim, the pull-away, repeated touches, a banked
   touch) ends with her flying. On the default sea, the M.33 at up to 210 km/h: the first touch, the six-second
   skim and the pull-away only (they have held in every flight so far); in everything after them, and anywhere
   else (the default sea faster than that or in a racer, Choppy, Storm), what becomes of her is recorded and not
   asserted (`result.water.setup.promised`, `result.water.endedBy`, `crashes[].expect: 'either'`).
5. *The grade.* On the Calm sea at 200 km/h the sink she meets the water at rises with the ring: 0.4 m/s at 4 and 8
   degrees under the horizon, 2 at 10, 3 at 11, 4 at 12, 5 at 13; she flies on from each (damage from none to a
   fifth of her airframe); at 16 she is wrecked. `--variant=steps` asserts the order, that each touched, that up to
   8 degrees she flies on, and that the last is a wreck.
6. *A wreck is a wreck, where it was meant.* The ring left 20 or 30 degrees down, or the stick held forward:
   `craft:mishap`, at the moment she meets the water, with its splash. A crash in a phase that did not mean one
   fails the run (`result.water.crashes[].meant`).
7. *The aircraft is the one asked for* (`--expectModel`).
8. *With `flyWithout=skim`* (the layer of before 2026-12-20): no contact at all, and the piece fails, as it must.

### What was flown (each from the float: boarded, cast off, taxied, run and lifted off; the red M.33's file asserted)

On the box's AMD card from verified copies of the commit (`vw1`: `76a64f2b`; `vw3`: `eb015220`, the final game code;
each with the red M.33's asset merged by `git merge-tree`), and on the Mac (Metal) from the red trial tree while it had
room. `Met at` is her own sink at the first wet point; `push` is the water's, in her weights. A wreck "the sea's" is one
in a phase that only records; "meant" is one the flight was flown for.

| Run | Where | Aircraft | Hand | Sea | Flown at | What | First touch: met at | Contacts | Most push, weights | Damage by the end | She ended | Assertions passed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `g01-joystick-graze-200-calm` | box, AMD | M.33, Arcade | Mouse joystick | Calm | 200 km/h | graze | 1.21 m/s at 198 km/h | 5 | 3.0 | none | flying | all 10 |
| `q02-steps-200-calm` | box, AMD | M.33, Arcade | Mouse Aim | Calm | 200 km/h | steps | 0.37 m/s at 199 km/h | 7 | 6.6 | 0.44 | wrecked: steep (meant) | all 9 |
| `q03-long-200-default-rough` | box, AMD | M.33, Arcade | Mouse Aim | default | 200 km/h | long, unsteady hand | 0.71 m/s at 209 km/h | 17 | 11.1 | 0.20 | wrecked: broke (the sea's: recorded) | 5 of 6: not "...and every contact threw spray" |
| `q04-bank-200-default` | box, AMD | M.33, Arcade | Mouse Aim | default | 200 km/h | bank | 0.70 m/s at 196 km/h | 5 | 9.0 | 0.12 | flying | all 6 |
| `q05-direct-destroy-200` | box, AMD | M.33, Arcade | Direct controls | default | 200 km/h | destroy | 0.97 m/s at 198 km/h | 4 | 7.2 | 0.09 | wrecked: steep (meant) | all 12 |
| `q06-joystick-destroy-200` | box, AMD | M.33, Arcade | Mouse joystick | default | 200 km/h | destroy | 0.57 m/s at 215 km/h | 4 | 12.0 | 0.20 | wrecked: broke (NOT MEANT) | 7 of 10: not "repeated contact with the waves: sixteen seconds of being brought down"; "she ends the piece flying"; "no crash but those that were meant (a phase flown to wreck her, or one" |
| `q06b-joystick-destroy-200` | box, AMD | M.33, Arcade | Mouse joystick | default | 200 km/h | destroy | 0.57 m/s at 215 km/h | 4 | 12.0 | 0.20 | wrecked: broke (the sea's: recorded) | all 9 |
| `q06c-joystick-destroy-200-calm` | box, AMD | M.33, Arcade | Mouse joystick | Calm | 200 km/h | destroy | 1.21 m/s at 198 km/h | 5 | 3.0 | none | wrecked: steep (meant) | all 12 |
| `q08-long-200-choppy` | box, AMD | M.33, Arcade | Mouse Aim | Choppy | 200 km/h | long | 0.44 m/s at 213 km/h | 6 | 10.9 | 0.34 | wrecked: broke (the sea's: recorded) | all 7 |
| `q11-mc72-realistic-311-calm` | box, AMD | M.C.72, Realistic | Mouse Aim | Calm | 311 km/h | graze | 0.49 m/s at 306 km/h | 14 | 1.9 | none | flying | all 9 |
| `q15-s6b-realistic-314-calm` | box, AMD | S.6B, Realistic | Mouse Aim | Calm | 314 km/h | graze | 0.31 m/s at 320 km/h | 9 | 3.3 | none | flying | all 9 |
| `r01-direct-graze-200-calm` | Mac, Metal | M.33, Arcade | Direct controls | Calm | 200 km/h | graze | 0.69 m/s at 202 km/h | 3 | 3.1 | none | flying | 9 of 10: not "repeated contact with the waves: ten seconds of coming down gently, sh" |
| `r02-direct-graze-200-calm` | Mac, Metal | M.33, Arcade | Direct controls | Calm | 200 km/h | graze | 0.70 m/s at 202 km/h | 4 | 4.6 | 0.01 | flying | all 10 |
| `s01-joystick-graze-200-calm` | Mac, Metal | M.33, Arcade | Mouse joystick | Calm | 200 km/h | graze | 1.21 m/s at 198 km/h | 3 | 3.3 | none | flying | 9 of 10: not "repeated contact with the waves: sixteen seconds of being brought down" |
| `s02-steps-200-calm` | Mac, Metal | M.33, Arcade | Mouse Aim | Calm | 200 km/h | steps | 0.40 m/s at 198 km/h | 7 | 9.2 | 0.49 | wrecked: steep (meant) | 7 of 8: not "steeper and steeper: every approach that was flown touched the water" |
| `v01-mc72-graze-311-calm` | box, AMD | M.C.72, Arcade | Mouse Aim | Calm | 311 km/h | graze | 0.39 m/s at 317 km/h | 9 | 2.9 | none | flying | all 9 |

Read with the rows: the two rows marked "not" for `r01` and `s01` are the script's own timing (the stick's hand came
back down too slowly after a bounce; flown again as `r02` and `g01`); `s02`'s is the script's bookkeeping (flown again
as `q02`); `q03`'s is one line that asked spray of a kiss of 0.07 of her weight; `q06`'s are real and are the sea's: on
the default sea the Mouse joystick's fourth contact, 21 s after her first, was twelve weights and broke her up, in a
phase that had asserted she would fly on. That flight is why the piece now asserts survival only where it is promised
(the list under "For 09"); it was flown again as `q06b` (the same flight, the wave's wreck recorded as the sea's) and
on the Calm sea as `q06c` (which ends in the wreck that was meant: the stick held forward, 15 m/s).

Also flown on the final build: the ordinary flight, filmed (`q01`: took off, climbed, dived and pulled out, banked
and reversed, free look, the views, landed; not hard, no mishap); and the `skim` piece, in which she is PLACED in the
air out at sea: on the default sea (`g02`: every contact made by the M.33, 7.6 weights at the most and 0.17 of her
airframe; the Direct pass's old hand never touched, which now fails as it should; the S.6B was broken up by a brush at
328 km/h; the M.C.72 took nine weights and 10.4 g at 339 and flew on) and on the Calm sea (`q02d`: the whole piece
passes: the graze, the brush, the brush for her wake and the one seen from the side; Realistic; the Direct pass by a
real hand and the Mouse joystick's, each touching and flown away; the S.6B and the M.C.72 at 2.5 and 2.3 weights; no
damage but a hundredth of the M.33's airframe. `q02b` and `q02c` before it each failed on one line that was the
script's own: a touch that fell between two frames, then a ten-second wait that ended a second before the touch).

### Is the damage convincing? What was looked at, and the judgement

**The two wrecks of the morning, frame by frame** (their traces, on the Mac).
- *335 km/h on the default sea, lever full.* She was coming down at 0.6 to 0.8 m/s. The sea under her rose half a
  metre in the eight metres she flew in five frames; her keel was 9, 24, 42, 64 and 75 cm under it in those five
  frames and the water's push went 0.2, 1.4, 4.0, 9.6 and 12 of her weights. Readings of the sea were present
  throughout (nine of the ten points): it was a wave's face, not a step in what was known.
- *200 km/h on Choppy.* A first touch of 0.8 of her weight, ten centimetres deep, bounced her clear. A sixth of a
  second later, flying level, the sea under her rose 0.94 m in 0.13 s (seven metres of her way): 0.4, 2.0, 3.9, 6.8,
  10.6, 12 weights in six frames, 13 g.
Both are a hull driven half a metre and more into a wave's face at speed. On a sea whose waves are 1.7 to 2.8 m (the
default) at 93 m/s, and 2.8 to 6 m (Choppy) at 55, that is what would happen, and sooner than it did.

**A long skim, with an unsteady hand, on the default sea** (200 km/h, the ring a degree under the horizon and
wandering; from a real take-off, the box): she skimmed for 35.5 s and touched 17 times. Fourteen of the touches
pushed 0.07 to 3.8 of her weight (1.1 to 4.7 g) and cost nothing. Then, in twelve seconds, one of 8.2 weights (a
twelfth of her airframe gone, and the game says so: "Her airframe is strained"), one of 5.0, and one of 11 weights,
57 cm deep, which broke her up. **And by the Mouse joystick on the same sea** (a steady hand, the stick's sink of
half a metre a second): the first touch was 8.8 weights and a tenth of her airframe, and the fourth, 21 seconds
later, was 12 weights and broke her up. By Direct controls on it: four contacts of 4 to 7.2 weights, 0.09 of her
airframe, and she flew on. Turning onto it by Mouse Aim: five contacts, one of 9 weights, 0.12, and she flew on.

**A long skim on Choppy** (200 km/h, a steady hand, the sea changed once she was up): 22 seconds and six touches, of
0.2, 9.2 (70 cm deep, an eighth of her airframe), 3.6, 9.1, 1.6 and 10.9 weights; the last broke her up. This
morning's flight onto the same sea was ended a fifth of a second after its first touch.

**Steeper and steeper, on the Calm sea** (200 km/h; flown on the Mac and on the box: the sink she met the water at
agreed within three tenths of a metre a second at every step; the push differs with the wave met. The box's figures):

| The ring under the horizon | She met the water at | The water's push | Deep | Damage added | Then |
|---|---|---|---|---|---|
| 4 degrees | 0.4 m/s | 4.5 weights (a wave's face) | 36 cm | 0.004 | flew on |
| 8 | 0.4 | 0.9 | 12 cm | none | flew on |
| 10 | 2.05 | 4.6 | 40 cm | 0.01 | flew on |
| 11 | 2.95 | 5.3 | 44 cm | 0.04 | flew on |
| 12 | 4.1 | 5.2 | 43 cm | 0.12 | flew on |
| 13 | 4.9 | 6.6 | 45 cm | 0.26 | flew on |
| 16 | 7.5 | (met too fast: "steep") | | | wrecked, at that step |

**The judgement.** The grade is right and it is legible: a touch, a bounce, a bounce that hurts, a wreck, in the
order of how hard she was flown at the water, with no step in it and nothing that pulls her out. The wrecks at 335
km/h on the default sea and at 200 km/h on Choppy are physically right, and the model is on the forgiving side of
physics everywhere else (a real hull would not survive a metre of sea at these speeds at all). Nothing was weakened.
What a player will actually meet, and should be told, is that **survival on the water is a matter of the sea and of
time**, not only of how gently she is put down. On the Calm sea a skim costs next to nothing (three hundredths of
her airframe at the most in any flight), for the M.33 at up to 250 km/h and for the racers at 310 to 340. On the default sea a gentle skim at 200 km/h is a run of
mostly harmless touches until a wave's face is met square: of the nine flights made onto it at that speed (this
morning's four and today's five), two were ended by a wave, 21 and 35 seconds after the first touch; the other seven
flew on, at a cost of up to a fifth of her airframe. On Choppy every other touch is a nine-weight blow, and she
lasts from a fifth of a second to twenty. At 335 km/h on the default sea the first wave ended it. The racers cannot
skim slower than 310 km/h, so for them the default sea is already that. Whether the DEFAULT sea
should be that costly is the one thing here that is a matter of taste and not of physics, and it is Lekan's: the
single figure that sets it is `SKIM.faceShare` (how much of a wave's own rise counts against her: 0.5 now).

One thing found in the stick's hands that is real and is not softened: **by Direct controls and the Mouse joystick
a touch at 200 km/h is a bounce of metres.** Nothing holds her path for her as the Instructor does under Mouse Aim;
the water's push is forward of her middle and lifts her nose, and at twice her alighting speed a degree of nose is
a great deal of lift. Hands off, on flat water, a touch at 0.4 m/s leaves the water at 0.7 m/s upward and carries
her to five metres; at 0.7 m/s in, eight metres; on the game's Calm sea one touch at 0.8 m/s threw her to ten. A
hull does skip like that when it is put on the water too fast, so it is left; whether a stick should be helped to
stay down is for Lekan to say after flying it.

### Looked at (films at thirty frames a second of game time, cut into sheets of frames; stills)

- **A touch from the chase view** (Direct controls, the Calm sea): spray at her hull in the frame she wets, two arms
  thrown out behind for three tenths of a second, a white streak on the water under her tail, all of it gone within
  a second. With a wing down (the Mouse joystick, 8 degrees): the spray is on the low side, where the float is.
- **The M.C.72 from the side** (C held): her floats on the water, a white trail aft of them for the length of the
  touch, the strip reading "skimming", then "low over the water".
- **A hard one** (the ring 12 degrees down, 4 m/s, 9 weights): a plume as tall as her fin, she is thrown up and
  rolls ten degrees, and is flying level again in a second.
- **A wreck.** Before today's change: the last frame of the dive, her shadow closing on her, and in the next frame
  she sits still in 04's wreck view with nothing moved. After it: a white crown round her for half a second and mist
  for two (the ring 16 degrees down at 200 km/h; the stick held forward into a 22 m/s dive).
- **The long skim on the default sea:** she flies a metre or two over a sea that is visibly rolling, and the wave
  that ends it can be seen. Looking back over her tail part of the way through: no wake to be made out behind her.
- **The ordinary flight on the final build** (taxi, run, lift-off, climb, level, a dive and out, a bank and its
  reversal, free look right round and back, V during an orbit, the landing): as on 2026-12-20. By measure: no frame
  of 9,557 with any part of her outline off the picture, no step at unstick, the aim not moved while C was held,
  one frame from the hand to the aim and to the surfaces, "Down. A clean alighting".
- **Her shadow** on the water in the dives: there, and closing on her as she comes down.
- **The home mark's label** ("alight here · 4 km is behind you") lies on the water under her tail in every one of
  these, across her wake. 04's mark, 07's drawing; asked of them.

### Not done, or not known

- **Nobody has flown it.** Every figure here is a script's. The hands are a hand's in what they can do (a key is
  held for no less than a twentieth of a second; the mouse moves in whole counts; an unsteady one wanders), not in
  what they choose.
- **A body and the old keys are still held off the water** (04's aid; the request is with 04, two decisions with
  Lekan).
- **A wake behind a skim made of separate touches cannot be made out looking back** (09 said so on 12-21; it is
  still so). Each touch leaves its streak for a second; nothing is left that reads as a line from seventy metres on.
  Whether more should be left on the water is a matter of the ocean's own wake simulation, which follows one boat
  and is not this layer's.
- **The racers on the default sea** were flown only placed in the air (the skim piece), not from a take-off: the
  S.6B was wrecked by a brush at 328 km/h and the M.C.72 took 9 weights at 339.
- **The Mac** was under the harness's limit for most of the afternoon: four of today's flights are on Metal, the
  rest on the box's AMD card.
- **What a wreck does after the splash** is 04's: she stops dead where she went in. Nothing skids or breaks.

## Open water (2026-12-22): she is flown down onto the sea, and what happens is the water's

Lekan flew the skim of the section below and it did not do what he wanted: "the water-skimming problem is still
present. I want unrestricted physical access to the water surface." If the contact is survivable she skims; if it is
violent enough she crashes at that moment; she is not to be kept suspended over the water, and nothing is to be asked
first (not a slower speed, not a closed throttle, not a narrow angle, not a mode). This section is what was found and
what was changed. `?flyWithout=skim` is still the flight layer of before 2026-12-20, for flying it both ways.

### Every thing that kept her off the water at speed (traced from the mouse to the hull)

The mouse moves the ring (`controls.ts`: nothing there knows about the surface). The Instructor flies her nose to the
ring (`instructor.ts`). Between that and her hull, these stood, all of them in the Instructor's "ground assistance"
block or fed to it:

1. **The hold-off, `HOLD_OFF_M` = 3.5 m**, while faster than 1.5 times her stalling speed. The skim of 2026-12-20 let
   it go only through `SKIM_OPEN`: four gates multiplied together, each fading in.
2. **The throttle gate**: engine power under 3 to 8 %, the hold-off came back. So with the lever shut she was held off
   until she was slow: the cue said so ("Close the throttle and she is let down").
3. **The aim gate**: the ring more than 5 to 9 degrees under the horizon, the hold-off came back. A player who wants
   the water points at it; that was read as a dive and she was pulled out and held 3.5 m up. This is most likely
   what Lekan met.
4. **The bank gate** (8 to 14 degrees) **and the sink gate** (3 to 6 m/s).
5. **The dive pull-out**: at every height her sink was limited to what could still be stopped (`byBrake`, `byFlare`),
   whatever the ring said, over water as over land.
6. **The level of the crests** (`flyer.ts`): once let down, she was let down not to the water but to the highest the
   sea stood along her way for the next second and a half, held across the troughs, and brought up when her keel was
   5 cm under that level (`SKIM_UP`, `SKIM_PULL`). Over the swell of even the calm sea this is what the report of
   2026-12-21 called "she rode 0.3 to 2 m above the water for ten seconds without touching".
7. **A let-down of 0.4 m/s, taken back** as her keel went 3 cm under that level (`SKIM_EASE`).
8. **04's surface rule** (`FlightPhysics.ts`), for anything the skim called unsafe: by speed alone a hard arrival over
   1.7 times her stalling speed and a crash over 2.4, so a firm touch at 280 km/h could only be a wreck.
9. **For a body** (not the mouse): 04's own flying aid (`assist()`: its floor, its hold-off of 3.5 m, its 15 degree
   dive). See "What was not changed".

### What it is now

**The Instructor, over open water** (deep enough and nothing solid for two seconds ahead: the page says, as before).
1 to 7 are gone. Three things are left of the ground assistance there:
- she is not held off at any speed, throttle or bank, and nothing ahead of her is looked at;
- a ring within `MEANT_FROM` (8 degrees) of the horizon is an approach: her sink is rounded off as she arrives, to
  0.4 m/s when she is too fast to alight and to 1.4 when she may (04's alighting, as ever). She touches, softly. Eight
  degrees because the alightings of 2026-12-09 ("the ring left anywhere from 8 degrees under the horizon to 25 above
  it: none is an arrival 04 calls hard") are kept exactly;
- a ring held further under than that means it. She is let meet the water at the sink of a path as far under the
  horizon as the ring is under those 8 degrees: at 200 km/h a ring 11 degrees down is 3 m/s, 14 degrees is 6. A dive
  at the sea with the ring left on it is a dive into it; the ring raised in time, she is pulled out as before.
Over shallows, by a shore, with something solid ahead, and with the rule left out, everything is as it was. Near the
water her bank is still limited (a low turn does not put a wing in by itself).

**The water** (`skim.ts`, rewritten). At each of her hull's points (four along the M.33's keel and one under each
wing-tip float; four along each float of the racers), at the flight model's step:
- a spring on how far under the point is, soft at the surface and stiffening with depth (the top of a crest clipped a
  hand's breadth deep is a nudge; a face taken thirty centimetres deep is three of her weights);
- a damper on the speed at which her BOTTOM closes with the water along the bottom's own normal: her sink, plus her
  forward speed times her keel's angle to the water (bow up she planes on it, the faster the harder; bow down there is
  nothing to plane on and she buries), plus half of what a wave's face coming up at her adds;
- drag by a share of the push, more with depth, and on a buried point whatever it carries;
- the sea under each point is believed to move no faster than a wave's face can at her speed. What the page knows of
  the sea is a frame or three old, and when nothing is near it is one older height that moves in steps: a step in
  what is known is not a wall of water.
**How bad a contact is** comes out of that: the water's push in her own weights, and the sink she met it at.
- met at under 2.6 m/s and pushed under 4 weights: a touch or a bounce, nothing lost but a little speed;
- met at 2.6 to 6 m/s (04's two figures for an arrival), or pushed at over 4 weights: she is hurt, more the harder
  and the longer (her airframe's damage: less control, more drag, a lower g limit, as any damage);
- met at 6 m/s or more, pushed at 9 weights, her bow half a metre under and five degrees nose-down, a float out from
  her centre buried 0.6 m while she is banked onto it, banked past 35 degrees with anything wet, or under by 0.8 m:
  she does not survive it. The flight ends at that step, by 04's own event for a crash into the sea (so the mishap,
  the tow and everything that follows one are 04's, unchanged).
Slower than 1.5 times her stalling speed a touch is 04's alighting exactly as it was. Coming to that alighting out of
a violent contact, 04 is given the sink she met the water at, so a plough-in is not announced as a clean alighting.

**What is drawn** is as on 2026-12-21 (spray by the metre of water she wets, the ocean's wake where she touched),
now from a contact that is physically there: nothing is drawn while she is over the water.

**The cue.** "Too fast to alight: she is held off the water. Close the throttle..." is no longer said over open
water (she is not held off there). Over shallows or by anything solid, where she still is, it says that.

### What was not changed, and why

- **A body's flight.** A body flies through 04's own aid, which holds it 3.5 m off the water while too fast to alight
  (and, at the fullest help, 12 m off with the power on), and never dives steeper than 15 degrees. It was tried with
  that hold-off taken away through one optional argument (2026-12-22, `55dc2ef`, taken out again in `c77c7ca`): 04's
  round-out then overshot and threw her at the sea at 4 to 6 m/s with a moderate lean, which is no way to treat a
  person leaning. 04's file is exactly as it was. If she does reach the water in the rigid aircraft, the water treats
  her as it treats anyone. Whether a body should be able to hit the sea at speed, and with what round-out, is 04's
  aid's to be redesigned for and Lekan's to decide.
- **The old keys** (`?flyControls=classic`) fly through the same aid: as a body. **`?flyBody=classic`** is 04's
  point mass and 04's surface rule, exactly.
- **Direct controls and the mouse joystick** never had a hold-off; they meet the water by the same contact.
- 04's flight model, its alighting, take-off and taxi; the camera; the ocean and everything vendored.

### Evidence, by its level

**1. Without a screen (Node, the Mac).** The nine mechanical steps pass at `d0f82e80` (`wt-checks.sh`: arcade 1,056
checks in 31 files, golden signals 23 of 23 identical). `test/arcade/flight/skim.ts` (187 checks) was rewritten: the
contact's law (bow up against bow down, soft at the surface and stiff with depth, the believed sea taking a step a
little at a time), each thing she cannot survive and each just inside it, that its figures for a sink are still
04's; then flown, all three aircraft, both presets: what the ring means (2 or 8 degrees under the horizon a soft
arrival, 11 the sink of a path three degrees down, 20 into the sea), throttle closed and fast she is flown down and
skims to an alighting, a float touched at 22 degrees of bank and a wing in at 42, a swell met and not flown over,
and what is kept: held off where the water is not clear, held off with the rule out, the take-off the same flight to
the last digit. `mouseaim.ts` (96): a dive left pointing at the open sea goes in; raised in time, over water that is
not clear, or with the rule out, it is pulled out as ever; and the alightings of 2026-12-09 untouched.

**2. Flown in the page**, every flight from a real take-off (boarded, cast off, taxied, run, lifted off; nothing
placed), by the mouse and the lever's keys, Mouse Aim, the ground assistance on, the red M.33 unless said
(`wt-trace.mjs`, the `water` piece; contact is a required assertion). On the box's AMD card from a verified copy of
`d0f82e80` (`ow5-d0f82e80-114916`, in memory-backed storage: see `DECISIONS.md` of the day), and on the Mac (Metal)
from the red trial tree at the same game code. The ring 2 degrees under the horizon, held:

| Flown at | Sea | Touched after | at | then | Damage |
|---|---|---|---|---|---|
| 150 km/h | Calm | 2.1 s | 159 km/h | slow enough to alight: 04's clean alighting | none |
| 200 km/h | Calm | 3.8 s | 212 km/h, sink 0.39 m/s | 4 contacts in 6 s, 1.7 weights at most, 19 cm | none |
| 200 km/h | default | 3.2 s | 204 km/h, sink 0.55 | 4 contacts, 3.4 weights, 26 cm; later one of 8 weights | 0.11 after eleven contacts |
| 250 km/h | Calm | 3.6 s | 257 km/h | 2 contacts, 2.8 weights, 29 cm | none |
| lever full | Calm | 4.2 s | 336 km/h | one contact of 7.6 weights, 50 cm, 8.7 g; flew on | 0.08 |
| lever full | default | 3.0 s | 335 km/h | a wave 75 cm over her keel | wrecked |
| 200 km/h | Choppy | 2.8 s | 214 km/h | a wave 61 cm over her keel | wrecked |
| 200 km/h | Storm | 2.6 s | 195 km/h | a tenth of a second later | wrecked |
| S.6B, 320 km/h | Calm | 4.3 s | 340 km/h | 2 contacts, 4.0 weights | none |
| Realistic, 200 km/h | Calm | 6.3 s | 199 km/h | 2 contacts, 3.2 weights | 0.02 |

And: the lever shut at 247 km/h, she touched at 198 km/h with it shut, skimmed seven seconds and alighted cleanly at
167; level two or three metres up for five seconds, no contact, in every run; lifted, clear of the water at once in
every run; the ring a degree further down each second, first touch soft at 6.7 degrees, harder ones to 5.3 m/s and
6.4 weights, into the sea at 16; a graze survived and then, at the same 200 km/h, the ring 20 degrees down: into
the sea at 12 m/s; a dive left 30 degrees down: not pulled out, 27 m/s. With `flyWithout=skim` the same script never
came nearer the water than a metre, and fails. Slowed toward 120 km/h (her stalling speed is 111) she settled onto
the water in a clean alighting. Also on the final build, on the Mac: the acceptance sortie (148 s in the air,
alighted, not hard), a take-off, turn and landing by direct controls and by the mouse joystick, 04's classic keys.
What is kept of each run (its result, stills, films) is in the run folder of 2026-12-22 (`evidence/`).

**3. Looked at.** Chase and side films of the calm and the default sea at the game's own speed; the destructive
one; stills of the first touch, of her held on the water, of the pull-away and of the wreck.

**4. Not done, or not known.** (Taken further the same afternoon: "Open water, checked", above. The third and the
fifth of these lines are done there; the first, the second and the fourth stand, with more known about each.)
- Nobody has flown it. Whether a touch feels right and whether the limits are where they should be is a person's.
- A body, and the old keys, are still held off the water at speed by 04's aid (above).
- Direct controls and the mouse joystick MEETING THE WATER AT SPEED: under Node only (their take-off and landing
  were flown in the page).
- How hard the default sea is on her (a tenth of her airframe in a minute of skimming at 200 km/h; a wreck at
  335) and that Choppy wrecks her at 200 are what the model gives; whether they are what is wanted is a judgement.
- The racers' M.C.72, and the S.6B in Realistic, were not flown in the page.

## A skim (2026-12-20 and 21): brushing the water at speed, and what it leaves there

(Superseded in part by "Open water" above: the hold-off's door, the level of the crests and 04's judgement of an
unsafe touch, described below, are gone. The record of how it was reached, the sea as surveyed, the two lines in 04's
files and what is drawn still stand.)

Lekan asked (2026-12-20, "High-speed water skimming and visible ripples") to carry speed low over the bay in the red
M.33, ease the nose down a fraction, brush the water with the hull, leave a thin spreading wake and pull away in one
movement; on choppy water to touch several crests with dry gaps between; and to fly just above them without
disturbing the water. With ordinary Mouse Aim and the ground assistance ON, and no special key, setting or scripted
manoeuvre. Branch `game/18-flight-polish`, after his tested checkpoint `72ab1f9`. `?flyWithout=skim` is the layer as
it was at that checkpoint, and is how "before" was flown on the same build.

### What stood in the way (traced before anything was changed)

1. **The Instructor held her off the water.** Faster than 1.5 times her stalling speed (04's `ALIGHT_MAX`) the ground
   assistance kept her `HOLD_OFF_M` (3.5 m) up, all of it from 1.6 times on (`instructor.ts`, the ground block). Flown
   in the page with the ring a degree under level flight: her keel never came nearer the water than 2.4 m at 200 km/h
   or 1.95 m at 280.
2. **Any touch was an arrival.** `flyer.ts` handed the step to 04's airborne model the moment her reference point
   reached the water, and 04's rule (`FlightPhysics.ts`, "the surface") judges by speed alone as well as by sink and
   attitude: over 1.7 times her stalling speed a hard arrival (she keeps 55 % of her speed), over 2.4 a crash. For the
   M.33 that is 189 and 267 km/h. Flown in the page with the assistance off and a sink of half a metre a second: a
   hard arrival at 200 km/h (04's `firm` count 1, damage 0.15) and a mishap at 280.
3. **Nothing was drawn of an aircraft touching.** Spray is 04's and is for `mode: 'water'`; the wake is the ocean's
   boat-wake simulation, which 04's module stills while she is in the air (it drew foam under a flying aircraft
   otherwise). Both protections are kept: in dry flight nothing is fed and nothing is drawn.

### What a skim is now

**When.** Too fast to alight (from 0.08 under `ALIGHT_MAX` up), flown by this layer's controls. Slower, everything is
04's exactly as before: an alighting, a take-off run, a touch at take-off speed. A body's flight and "use the old
keys" never skim: they are 04's, untouched.

**Where the water is.** Not the one height the fleet keeps under her reference point, and not the read-out's height
(which stops at nought). `skim.ts` carries a few points of her bottom to where her attitude puts them, at the flight
model's own step (1/120 s): four along the M.33's keel and one under each wing-tip float; four along each float of the
racers. They are measured on the model files (the lowest vertex in half-metre bins; the blue and the red M.33 are the
same mesh): her keel is deepest from the step forward, her tip floats are 2.92 m out and 0.44 m above it (a bank of 8.6
degrees wets one). Nose up three degrees it is her step that touches; two down, her forebody; banked, one float.

**What the water does.** A point under the surface is pushed up in proportion to how far under it is (her whole
bottom 0.22 m under would carry her weight) and less as it comes out (a damper on her OWN sink there, never pulling
down); the water drags it back by a share of that push (04's planing ratio plus 0.02; more past 12 cm, where she is
ploughing, not brushing), and resists her sliding sideways. All told no more than 1.2 of her weight. The rigid body
takes it like any other force (`airStep` has a `push`): she stays in the air, `mode` stays `air`, and nothing is
announced. Lifting the ring takes her off.

**What is not a skim** is judged by 04, at 04's own limits for an arrival it calls hard: her own sink over 2.6 m/s, her
zero-lift line more than 1.5 degrees nose-down, more than 12 degrees of bank, or under by more than her draught for
four steps running while still going down. Then the step is 04's as it always was, from where she is (in the water),
with every consequence 04 gives it, the speed rules included. Nothing of 04's impact rules is changed or removed.

**The Instructor.** The hold-off is let go, over about a second, for a powered (the engine giving more than a
twelfth: a closed throttle is an alighting, held off until she is slow, as ever), shallow (the ring no more than a few
degrees under the horizon: held far under it she is being dived at the sea, and is pulled out and held off, as ever),
level (under 8 degrees of bank) approach at a sink she is master of (under 3 m/s) over clear water (deeper than a
metre and nothing solid for two seconds ahead: the page looks). She may then meet the water at 0.4 m/s. She is NOT
held at the surface: the water is what she meets there. Banked or throttled back, the hold-off comes back over a
third of a second and she is eased up; while it is let go she is kept to 7 degrees of bank in the last metre.

**The sea is never level, and that decided most of it.** Surveyed in the page (level flight 4 m up from inside the bay
out to sea): the game's Calm sea has a chop of 0.11 m (standard deviation; 0.3 m at the 99th centile) everywhere and a
swell of 0.3 to 0.8 m in the bay and 1.1 to 1.6 m outside it; the default sea (Breezy) has 2.2 m of swell outside. At
200 km/h a 1.5 m swell comes up under her at over two metres a second. So:
- she is let down to **the level of the crests** (the highest the sea stands under her bottom or along her way for the
  next second and a half), not to the sea's height under her that instant. That level may rise 3 m/s and falls 1 m/s
  (0.25 with nothing seen ahead);
- **the page looks ahead.** Ten of the engine's 64 water-query points are this layer's (fifty were taken; four are
  left): six along her keel's track where she will be when the answer comes, four more up to 1.4 s ahead, kept until
  she has passed them. With fewer than three to be had she flies on the fleet's one height;
- with her lowest point more than 3 cm under that level the let-down is taken back, and more than 5 cm under it she is
  brought up, at no more than 4 m/s2 on that account (a nudge, never a snatch);
- **how deep into the crests is the hand's**: with the ring under where her nose sits in level flight both depths grow,
  by as much as 0.2 m at three degrees under. On the ring of level flight she kisses the highest crests; lower, she
  rides into most of them;
- the sea under her hull is the HEIGHTS read near it, never a reading carried along its own slope (that slope is a
  ripple's, taken over a third of a metre).

**What is drawn** (`module.ts`; nothing of the ocean is edited). Spray: drops and a mist with them for each metre of
water she wets (twenty a metre at a full touch), thrown out and up from where she touches and forward with seven tenths
of her speed, so that it streams aft of her and is gone in under half a second, within ten metres of where she
touched; one trail for a hull, one for each float; put where she is DRAWN (a part of a step ahead of the model). How
many drops, and how far forward, were set by looking from the chase camera, which looks along the whole plume from two
metres over the water: left standing where she touched, the camera flew through it; at sixty a metre it was one solid
white wedge at every firm touch; at twenty it is two streaked arms. The wake: the ocean's own wake simulation follows one boat, the fleet's stand-in for the
craft in hand. While she is in the air this layer's system (order 37, after 04's has stilled the stand-in) puts it six
metres AHEAD of the contact (each wet trail in turn, a frame each: the simulation lays a boat's churn from its transom
aft, three to ten metres behind the point it is given, so this is what leaves the churn where she touched), moving her
way at seven metres a second (never her own speed), with the wash and strength scaled by how hard she touches; dry again it is stilled where she last touched with its
pressure off, and what was made is left to spread and fade for half a minute. The figures were set by looking: at a
boat's own figures nothing was left on the water at all; at six times the foam a solid white stripe; at three and a
half times, a thin streak from above but a solid white patch from the chase camera, and under the CAMERA, not under
her (the churn's place, above). It is 1.6 times the foam and 1.2 the wash.

**What others can read.** `flight:skim { craft, on, kmh, seconds?, lostKmh? }` when she first touches and when she has
been clear a third of a second (never an alighting or a take-off; 04's `stats` do not move). `state().flight.skim`
(touching, the push in weights, how far under, seconds, contacts, what lets her down, the wake). `Sortie.touching`
(below). The trace has ten new columns. The cue "Too fast to alight: she is held off the water" is shown only while
she IS held off, and now says how to skim.

### The two lines in 04's files, and the other shared things (contract 11)

- `craft/seaplane/Sortie.ts`: a field, `touching` (false unless this layer sets it). `events/seaplane/module.ts`: the
  pylon course is told she is flying only while `mode` is `air` AND she is not touching, because its rule is about her
  floats ("a lap whose floats touched the water is given up") and a skim wets them without bringing her out of the
  air. Commit `9add4e9`, by itself. No alighting, touch-and-go or take-off is awarded for a skim.
- The fleet's wake stand-in and three of the wake simulation's public settings (`sourceGain`, `amplitude`,
  `foamGain`) are set by this layer while an aircraft it flies is in the air, and are the fleet's and 04's again the
  moment she is afloat.
- Ten of the engine's water-query points (`app.query.allocate('flight-skim', …)`).

### What was not changed

04's flight model, its impact rules, its alighting and its take-off; a body's flight and the classic keys; the chase
camera, free look, the views, the shadows, the take-off framing; the ocean and everything vendored. A dive at the sea
from 400 m with the ring 35 degrees down, a slow alighting with the throttle closed, and a take-off and climb away are
each the same flight to the last digit with the skim and with `skimOn` false (tested, all three aircraft, both presets).

### Evidence, by its level

**1. Without a screen (Node, the Mac).** `test/arcade/flight/skim.ts`, 164 checks, each thing flown both ways where
there is a "before": the contact itself (dry 5 cm over, wet 6 cm under; never pulls; what touches at each attitude; the
four ways it is not a skim; that those limits are still 04's, by 04's own step either side of each); the sea from late
and sparse readings; and flown, all three aircraft, both presets, at 1.8 and 2.52 times the stalling speed (200 and
281 km/h for the M.33): a dry near miss, a brush (first touch 1.1 to 1.2 g and 4 to 6 cm deep on level water, about 6 %
of her weight after), a pull-away (off the water in under 0.6 s, under 1.6 g, no take-off counted), lighter and firmer
by the ring, held off as before with the skim out or the water not clear, direct controls set gently down (as it was:
a hard arrival or a mishap; now a skim), steep and banked still costing what they cost, throttle closed still held
off and then alighting; and for the M.33 a quarter-metre chop, a 1.5 m swell with chop, and the same brush at 30, 60,
120 and mixed frames a second. The nine mechanical steps pass at `a50fc5a` (`wt-checks.sh`: arcade 1,027 checks in 31
files, golden signals 23 of 23 identical); the flight area is 536 checks in 12 files.

**2. Flown in the page** (headless Chrome, hardware WebGPU, the Mac's M5 `apple/metal-3`; the red M.33, the page asking
for `m33-porco-rosso.glb`; begun in the air by the harness, in still air, then flown by the mouse and the lever's
keys; a frame clock of the script's own, so these are not frame rates). The same build both ways:

| | As it was (`?flyWithout=skim`) | Now |
|---|---|---|
| Mouse Aim, assistance on, 200 km/h, Calm sea, the ring eased under level flight again and again for a minute | never nearer than 2.4 m; nothing touched | within a metre of the water for 19 s; six contacts, wet 1.5 s in all (the longest 0.63 s); the water's push when wet 0.13 of her weight at the median, 0.76 at most; no arrival, no event, no damage; 196 to 213 km/h throughout |
| The same at 280 km/h | never nearer than 1.95 m | twelve contacts, wet 1.4 s; 0.17 at the median, 1.04 at most; no arrival; 272 to 288 km/h |
| Assistance off, let down at half a metre a second, 200 km/h | 04's hard arrival (`firm` 1, damage 0.15) | three contacts, flying on |
| The same at 280 km/h | a mishap ("She went in") | one contact, flying on |
| Assistance off, flown into the sea at ten degrees, 280 km/h | a mishap | a mishap |

And now only: the same brush at 30, 120 and mixed frames a second (no arrival; 31 to 44 cm at the deepest, 1.4 to
1.9 g at most); Realistic (a skim; 26 cm, 1.6 g); the Breezy, Choppy and Storm seas at 200 km/h (no arrival in any;
Choppy 27 cm and 1.5 g; Breezy one contact 60 cm deep at 2.5 g; Storm one contact over a metre deep at 2.7 g: see
below); held level a little higher over each of those seas for four seconds, no contact. The racers on the Calm sea
(`c1-racers-calm`): the S.6B at 314 km/h three contacts (0.83 of her weight at most, 40 cm, 1.9 g), the M.C.72 at
311 km/h three (0.37, 25 cm, 1.4 g); no arrival, no event, no damage.

**The same pair on the box's AMD card** (`amd/gcn-4`, WebGPU, not a fallback; a verified copy of `182aa43` with the
red M.33, `skim9-182aa43-165109`; runs `skim9-box-after` and `skim9-box-before`, fetched to `.local/evidence/r20/`):
as it was, never nearer than 2.37 m at 200 km/h and 2.00 m at 280, and with the assistance off a hard arrival
(`firm` 1, damage 0.15) and a mishap; now six contacts at 200 and nine at 280 (0.91 and 1.16 of her weight at most,
41 and 32 cm), flying on with the assistance off at both speeds, and the ten-degree dive a mishap either way.

**Everything else, flown again on this build** (the Mac, the red M.33 unless said; `18-flight-skim-runs/c3` to `c7`):
the whole flight of the follow-up at mixed frame lengths on the default sea (take-off, climb, a dive and out, turns,
free look four ways, the views, an approach, an alighting): landed, not a hard arrival, no mishap, no frame with her
off the picture, no step at lift-off and 1.7 cm at the alighting, no contact and nothing fed to the wake in dry flight; the
acceptance sortie (take-off witnessed, 147 s in the air, alighted, not hard); the M.C.72's Realistic dive to flutter
and break-up; the M.33's Realistic stall and recovery; 04's classic keys.

**3. Looked at.** Stills of every named moment of both runs; the hull in the water from the side with white water
streaming aft and her reflection under her; the spray from behind, looking back and from the side with a touch forced
(a harness switch: the picture only); the wake from 22 m up at five settings, and what is left 0.6, 1.8 and 3.8 s after.
Chase films of both passes, both ways, and films from the side at a quarter speed. The chase films were looked at
frame by frame through a firm touch three times, and what is drawn was changed each time (above): the final build is
`96c8394`, and its films are `18-flight-skim-runs/h1-after-chase` and `h2-side-slow`. The flight is the same to the
contact from `a50fc5a` on (six contacts at 200 km/h and twelve at 280 in each of four runs): only what is drawn
differs.

**4. Not done, or not known.**
- Nobody has flown it. How it FEELS, and whether the first touch, the firmer touches and the spray are right, is a
  person's to say.
- On the real sea a touch is brief (the tops of waves): the longest unforced contact flown was 0.63 s. "A longer brush
  with a continuous V" was seen only with a touch forced. On level water (Node) she rides it for as long as the ring
  is held.
- One touch in several is firm: a wave's face met 30 to 45 cm deep at up to 2 g (capped at 1.2 of her weight). On the
  Breezy and Storm seas one was 60 cm and over a metre deep: she ploughed through a crest and flew on. 04's rule is
  handed only what is deep while she is still going down.
- Direct controls in the page: my script's hand (key taps on the whole stick) never brought her down gently; it is
  shown under Node only. A body's flight was not flown in the page on this build either (it never skims, by rule;
  Node: 21 checks).
- "Just above the crests without touching" depends on the sea: held half a metre over the Calm sea at 200 km/h she
  touched two crests in three and a half seconds (at 280, none). A metre or more up, nothing touched in any run.
- How soon she touches is the sea's. In the whole pass at 200 km/h, the "longer brush" (the ring a degree under level
  flight for ten seconds, about 1.5 km out) did not touch in any run of the final flight code: it is the same stretch
  of sea each time, and she rides up each swell's face and comes down behind it, 0.3 to 2 m over the water. The same
  ring touched within seconds at the pass's other three attempts, at 280 km/h (four to six touches), and in the six
  separate brush passes (three frame rates, Realistic, the two racers).
- The final three settings of what is drawn (`24d4f8b`, `96c8394`) were flown on the Mac only; the AMD pair is of
  `182aa43`, where the flight is the same and the spray and the wake's foam were heavier.
- The S.6B at 440 km/h on level water (Node) skips lightly all the way instead of riding (ten touches in ten seconds,
  none over 1.2 g).

## What was built

| | Where |
|---|---|
| Vectors and quaternions, exact springs and decays (no engine) | `src/arcade/flight/vec.ts` |
| The airborne aircraft as a rigid body, on 04's airframes | `flight/model6.ts` |
| The Virtual Instructor: an aim in, three control surfaces out | `flight/instructor.ts` |
| Simulation presets: Arcade, Realistic | `flight/modes.ts` |
| Simple damage; a fixed-pitch propeller's speed in the air | `flight/damage.ts` |
| Who flies her and with which model; the hand-overs to and from 04's water model | `flight/flyer.ts` |
| Keys, mouse, pad; profiles; settings; who has the aircraft | `flight/controls.ts` |
| The camera | `flight/camera.ts` |
| The two marks (the aim's ring, her nose's cross), behind a renderer seam | `flight/reticle.ts` |
| The flight controls sheet (K) | `flight/sheet.ts` |
| The page: wraps each `fly` craft, places the camera, state block, harness hook | `flight/module.ts` |
| What is drawn between the flight model's steps and across a hand-over (2026-12-20) | `flight/draw.ts` |
| A row for every drawn frame, behind `?flyTrace` (2026-12-20) | `flight/trace.ts` |
| A skim: her hull's points against the sea, the water's push, the sea from the engine's readings (2026-12-21) | `flight/skim.ts` |
| URL flags | `flight/flight.flags.ts`: `flyControls`, `flyProfile`, `flyMode`, `flyBody`, `flyHarness`, `flyDebug`, and since 2026-12-20 `flyTrace`, `flyWithout` |
| One scripted flight on a frame clock of its own; what a trace says; the box with no `rm` (2026-12-20) | `tools/playtest/policies/wt-trace.mjs`, `wt-analyze.mjs`, `wt-box.sh` |
| A flight by mouse and keys in the browser: stills, samples, a film | `tools/playtest/policies/wt-fly.mjs` |
| Tests | `test/arcade/flight/{mouseaim,controls,camera,modes,damage,energy,body,handling}.ts` and `_fly.ts` (a real `Sortie` with a flyer, no screen): 279 checks |

One edit to a file of another owner: in 04's `Sortie.ts`, the fixed step of the `free` phase calls
`this.flyer.substep(this, h)` when a flyer is set, in place of its two lines `assist(); flightStep();`
(five lines, labelled `18-flight`). With no flyer set those two lines run exactly as before; with one
set and `?flyBody=classic`, the flyer runs those same two calls for a body.

## What is not changed

- **The water.** `flightStep`'s `mode === 'water'` branch (floating, the hump, the step, steering,
  the swing, unsticking), the touchdown judgement, spray, wake, the floating of a moored aircraft and
  everything under `vendor/tidewater/`. Under Mouse Aim on the water the aircraft is still 04's;
  only what is ASKED of her comes from here (rudder toward the aim, the swing met, stick back to lift
  off). A touchdown is still judged by 04's rule: when the rigid body is about to meet the sea or
  the ground, one step of 04's own airborne model is run from where she is, and what it says (a
  touchdown, a hard one, a crash, the speed she keeps) is what happens.
- **The aircraft.** Files, liveries, materials, cockpits, windscreens, propellers, pivots and clips
  are as Codex and 04 left them. Nothing was rigged or rebuilt. The surfaces move on 04's own pivots
  through 04's own travel.
- **The body's controls.** A body still flies through `Pilot.ts` and 04's flying aid (`assist()`):
  the lean, the notches, the hold-off, the flare and every margin are 04's, untouched, and 04's own
  seaplane checks pass unchanged on this branch. What the aid's bank and angle of attack are flown
  WITH in the air is a choice (below, "A body flies the same aircraft"): the rigid aircraft by
  default, or 04's point mass exactly as it was with `?flyBody=classic`.
- **The interface.** No new HUD, no instruments. Two small marks and one settings sheet (below).
- **The kernel and the fleet.** This work edits nothing in `kernel/`, `world/Fleet.js` or `index.ts`.

## Why there is a second airborne model

04's is a point mass in wind axes: heading, climb angle, bank and an angle of attack, with the bank
held inside 83 degrees and the climb angle inside 77. That is right for a body, which cannot hold a
roll and must never be put on its back by a lean. But it cannot roll, loop or fly inverted, and its
nose and its path are one direction. Mouse Aim is built on three directions being different: where
the player has asked her to go (the aim), where she points (the nose), and where she is going (the
path). The gap between the first two is what a War Thunder player watches.

So `model6.ts` gives her an attitude, angular momentum and three control surfaces, and nothing else
new. Mass, wing, drag polar, power and propeller are 04's `AIRFRAMES`, `aero()` and `thrust()`, so
top speed, stalling speed and climb remain the figures 04 fitted to the record. What had to be
added is marked as 04 marks its own: radii of gyration, damping and stability derivatives, elevator
and rudder power, the speed at which the controls stiffen are all **[E]**, engineering estimates. The
research found no published stability derivative, inertia, roll rate or control deflection for any
of the three (DR-WT-04, DR-WT-05), and says so; none is presented as historical.

## Mouse Aim and the Virtual Instructor

What War Thunder publishes about its own Instructor (the research's DR-WT-02: Gaijin's Instructor
article, its "desired direction of flight" patent, its changelogs) is a description of behaviour,
not numbers. This is built to that description:

| War Thunder (as documented) | Here |
|---|---|
| The mouse sets a desired direction of flight; it stays where it is put | `cmd.aim`, a unit vector in the world. Nothing re-derives it from the aircraft |
| The Instructor turns that into aileron, elevator and rudder; the aircraft is never turned directly | `instructorAir()` writes three surface positions and nothing else; `model6` does the rest |
| The aircraft turns only as fast as her aerodynamics allow; she lags the aim | The lag is the model's: roll inertia, wing loading, control power. A racer at 400 km/h takes 6.6 s round a right angle; the M.33 4.2 s |
| She rolls, pulls, and rolls level as she arrives (the patent's worked example) | The turn asked for is turned into the force her wing must make (the turn's acceleration plus one g upward); she rolls her lift onto it and pulls to its size. As the nose arrives the only force left is one g up: the wings level themselves |
| Keeps the wing short of critical angle of attack; prevents and recovers spins | A share of the stalling angle (`rules.alpha`); past it the stick goes forward whatever is asked. A spin that has begun: ailerons central, opposite rudder, stick forward |
| Slows the build-up of g near the structure's limit | The load it will ask for is a share of what her structure is given for (`gShare`: nine tenths in Realistic), less what damage has taken |
| Compensates engine torque | The torque's roll is met with aileron |
| Optional restriction of control near the ground | `groundAssist` (a switch): a sink limit that falls with height and ends in a flare, an approach speed kept in hand, bank limited within a few spans of the surface (below, "Ground assistance") |
| A key held with Mouse Aim on takes that axis; the aim is kept; releasing returns to it | `cmd.manual`: a held channel is the player's; released, it is handed back over 0.18 s without a jump |
| Opposite keys on one axis cancel to zero (since 21 April 2026) | They do, and still hold the axis |
| Mouse Aim aligns the aiming reticle, not the zero-lift line | The nose that is brought onto the aim is the fuselage's, the one that is drawn and marked |

The Instructor's own gains are in one table (`GAINS` in `instructor.ts`), each with its unit. None
is War Thunder's: they were set by flying `test/arcade/flight/mouseaim.ts` until every manoeuvre
came out clean in all three aircraft, and that test is their only standing.

Three things are this game's own:

- **Small corrections downward are pushed for, large ones rolled over and pulled for.** Under 24
  degrees she pushes (to no more than `rules.pushG`); beyond, she rolls onto her back and pulls.
- **Low down, the turn is flattened with the bank.** Within a few spans of the surface the bank is
  limited (twelve degrees at half a span), and the sideways pull asked for is limited to what a
  level turn at that bank gives, so she makes a flat turn and does not climb away from the aim.
- **Ground assistance alights her, however the ring is left.** Three rules, all behind the one
  switch. (1) *The sink she may have falls with her height*: what she can still brake from with
  under half her pull, and close to the surface no more than her height over 1.6 s (a flare), ending
  at 1.4 m/s on the water. It is a limit on her path's acceleration that tightens smoothly as she
  nears it, so the aim is free until it matters. (2) *04's hold-off*: above 1.5 times her stalling
  speed she is held 3.5 m off the water (04's flying aid does the same) until she has slowed; a
  prompt says to close the throttle. (3) *An approach speed kept in hand*: low down (under about one
  and a half times the height her stalling speed is worth, 75 m for the M.33 and 190 m for the
  racers) and with little power, her angle of attack is held to the one that flies 1.3 times her
  stalling speed, and given back in full for the flare. Without (3), a closed throttle with the ring
  left above the horizon holds her at the edge of her stall and she arrives with nothing to flare
  with. With the power on and the aim not below the horizon she is not let down at all (the climb
  away after lift-off). Switched off, a dive at the sea ends in the sea and a mush ends hard, as in
  any aircraft.

  This was reworked on 2026-12-09 after the browser flights: every arrival of that day's first
  full set was one 04 judges hard (4 to 6 m/s; the ring had been left above the horizon), and a
  steeper approach in a racer pitched in the hold-off and dived onto the water. No mishap was
  counted in any of them, which is how they were first read as fine. The test now flies seven
  approaches in each aircraft and preset (the ring 8 and 4 degrees under the horizon, on it, 10 and
  25 above it, one in a wind, one with power on) and requires an arrival 04 does not call hard:
  measured, 0.2 to 1.2 m/s.

## Controls

Three things are kept apart, as War Thunder keeps them: the **simulation preset** (Arcade,
Realistic: how the air treats her), the **control profile** (Mouse Aim, direct controls, mouse
joystick: how the player asks), and **who is flying** (the body through 04's controls, or this layer).

**Who is flying.** With no fresh body signal, this layer. With one, the body, unless the player is
using this layer: while the pointer is locked to the game, or for 1.5 s after a flight key or the
pad (04's own rule for its keys). The body has no authority while this layer has her, and tracking
coming or going never changes the profile.

**Keys.** Every action is rebindable in the sheet. The defaults, and where each comes from:

| Action | Default | From |
|---|---|---|
| Engine on / off | I | War Thunder, official (the manual engine controls guide) |
| Roll | A / D | War Thunder, current Mouse Aim key maps |
| Rudder | Q / E | War Thunder, current key maps |
| Free look (held) | C | War Thunder, current key maps ("Mouse look activation") |
| Change view | V | War Thunder, current key maps |
| Throttle | W / S (held: the lever travels, closed to full in 1.6 s) | War Thunder as players know it; the research did not establish it |
| Zoom (held) | Right mouse button, Z | War Thunder as players know it; Z is this game's |
| Stick forward / back | Up / down arrow | This game's: War Thunder leaves pitch to the mouse in its Mouse Aim layout |
| Look back (held) | X | This game's: War Thunder has the action, no default was established |
| Flight controls sheet | K | This game's |
| Back to the mooring, a tow | R, Enter | 04's, unchanged |

Not bound because the aircraft do not have them: landing gear (G), flaps (F), air brake, guns.
F, T, L, M, G, B and N already do other things in the game and are left alone.

**Profiles.** *Mouse Aim*: above. *Direct controls*: keys or a pad move the stick and the rudder
themselves, with the Instructor only guarding the stall and the spin and meeting the swing of the
take-off run (War Thunder's "Simplified"); the guard can be switched off, and then nothing is done
to the player's stick at all. *Mouse joystick*: the mouse is the stick. *Gamepad*: left stick the
stick, right stick the rudder, triggers the throttle, right bumper zoom, left bumper and right stick
to look; under Mouse Aim a moved stick takes its axis exactly as a key does. *Classic*
(`?flyControls=classic`, or "Use the old keys"): 04's keys, exactly as they were, with 04's camera
and no marks. What 04's keys and a body fly in the air is a separate choice (`?flyBody`): with
`?flyControls=classic&flyBody=classic` the aircraft are 04's exactly, and this layer does nothing.

**Pointer Lock.** A click on the picture while aboard locks the pointer, with
`unadjustedMovement: true` where the browser has it (raw counts, no system acceleration) and the
ordinary lock where it does not. Esc gives the mouse back. Sensitivity (0.126 degrees of aim a count
at 1), inversion, a response curve and smoothing are applied here, never left to the system.

## The camera

`camera.ts` is pure: it is given the aircraft and the aim and returns a position, a frame and a
field of view. All motion is frame-rate independent (exact decays and exactly stepped critically
damped springs): ten seconds of the same flying at 30, 60 and 120 frames a second end within 4 cm
and 0.1 degree of each other.

| War Thunder (the research's DR-WT-03) | Here |
|---|---|
| The external view is driven by the aim, not bolted behind the tail | It looks along the aim and orbits the aircraft: swing the aim and she is seen from the side, already coming round |
| Aim, nose and view direction are independent; free look does not steer | Free look (C, held) turns the camera only; the aim stays; released, it springs back (half-life 0.1 s) |
| Horizon stabilised, with at most a share of the aircraft's roll | The camera's up is the world's, plus a share of her bank (0.1 by default, 0 to 0.35 in the sheet) |
| No flip over the top | The frame is carried with the view. It is turned upright only when that is a small correction or the hand has paused, so a steady pull carries the aim right round a loop and the hand's "up" stays the picture's "up" |
| Look back; zoom as a camera state, closing in as well as narrowing | X (held); zoom narrows 55 to 30 degrees and closes to 0.8 of the distance, eased |
| Cockpit and external views, eased changes | V: chase, close, cockpit (04's eye points). The cockpit view banks with her (a switch restores 04's level horizon). A change of view takes 0.4 s |
| Inertia and physical feedback | The aircraft moves in the frame when she accelerates (a sprung offset, bounded); shake comes only from the engine, from buffet as the wing nears its stall, and from a firm arrival, never from speed alone |
| Collision | Never under the sea or the ground; the boom is drawn in at once when ground is in the way and let out over 0.3 s; pushed out of the float and pier sideways |

**A high sea.** The page learns the sea's height under the camera a few frames late (a read-back
from the card), and out of the bay the sea rises faster than a fixed clearance above that late
height allows: 03 Oars found its low chase camera under the surface one frame in twelve out there,
and this camera went under during a slow taxi 1.5 km off Moanara. So the height is taken ahead at
the rate it is rising (0.35 s) and what is kept clear of comes down again only slowly after a crest
(half a metre a second). In flat water it is the height read, exactly, as before. Reading only: the
water is not asked anything new and nothing of it is changed.

Every figure in `CAMERA` is this project's choice inside the research's starting ranges (it found
no published War Thunder camera constant and measured none), and is data so that it can be fitted to
recordings later. The distance is 1.5 spans, inside the research's range of 1.2 to 2: her wings take
about a third of the picture's width, and she sits under the ring with the ring clear of her fin (10
degrees above her line). It was first 2.4 spans, chosen so that she took under a quarter of the
width; Lekan, seeing stills of that on 2026-12-09: "the plane needs to be closer to the camera like
War Thunder". The sheet has it as "Camera distance" (1.1 to 3 spans).

## The marks and the sheet

Two marks, and nothing else new on the screen: a ring where the aim is and a small cross where her
nose is, both white with a dark edge (so they read on sky, sea and dusk alike, light scheme or
dark). A mark that is off the picture waits, fainter, at the edge it is nearest. They are drawn by
`flight/reticle.ts` because they are part of the control and had to exist before 07 Glass does;
they sit behind a renderer seam (`reticle.attach(renderer)`), so Glass replaces them without
touching this layer. The shapes are this game's own.

The sheet (K) holds the preset, the profile, whether a body may take her and what it flies, the
mouse, the pad, the Instructor's switches, the camera (its distance, how far the horizon follows
her bank, the wider view at speed, shake) and every key. It opens whoever is flying, and stands
above the game's rail and prompt. It is one file with no dependencies, light and dark from the
system's colour scheme (both photographed in the page: `f4-sheet-m33`).
Settings are saved with the player's progress (`progress.section('flight')`).

## Arcade and Realistic

A preset says how the air treats the aircraft and how much the Instructor may ask of her. It is not
a control method: Mouse Aim, direct controls, the mouse as a stick, a pad and a body all fly in
either (`flyer.ts` takes the preset; `controls.ts` takes the profile; neither knows the other).

What War Thunder publishes about its two modes is which switches differ (its mission editor's
difficulty block: Arcade has its boost on, stalls and spins off, flutter off, helpers on, and a
structure a manoeuvre cannot break; Realistic the reverse), and no multiplier at all. The only
numbers the research found are the game's own stat cards for six aircraft: Arcade over Realistic is
1.07 to 1.20 in top speed, 1.3 to 3.3 in rate of climb, 1.07 to 1.18 quicker round a turn. So the
presets were set by measurement against those ranges (`test/arcade/flight/modes.ts` flies each
aircraft in both and fails if a ratio leaves its range), and nothing here is claimed as a War
Thunder figure.

| | Realistic | Arcade |
|---|---|---|
| Engine | as 04 fitted it to the record | More thrust, by aircraft and by speed: 1.32 times when slow (climbing, turning), and at her top speed 1.21 (M.33) or 1.26 (the racers). Eased in over her first three seconds off the water; on the water she is 04's and unhelped |
| Controls | her own | 1.2 times the power and the rate |
| The wing past its stalling angle | lets go (lift falls to about 0.6 of its maximum), and a wing drops | saturates at the same angle and speed, does not let go, does not drop: she sinks, she cannot be spun |
| Engine torque, the thrust line's push | felt (the Instructor meets the torque under Mouse Aim) | not felt |
| The Instructor asks of the wing | nine tenths of its stalling angle | 95 hundredths |
| The Instructor asks of the structure | nine tenths of what it is given for | 1.2 times (it cannot be broken) |
| How eagerly the nose is brought onto the aim | 2.2 per second | 2.8 per second |
| Rough air | as the wind makes it | half |
| Overstress, flutter, over-revving | on | off |
| A hard arrival, a bump | costs what it costs | half |

Measured (`modes.ts`, on the box; km/h, m/s, seconds for a full circle at full power):

| | Top speed | Best climb | Sustained turn | Stall (one g) |
|---|---|---|---|---|
| M.33 Realistic | 320 (04's figure: 320) | 15.7 | 12.6 s at 222 km/h, 3.2 g | 110 (04: 111), a wing drops |
| M.33 Arcade | 342 (1.07) | 22.0 (1.40) | 11.2 s (1.13 quicker) | 110, no wing drop |
| S.6B Realistic | 610 (04: 610) | 39.5 | 16.0 s at 405 km/h, 4.5 g | 173 (04: 175), a wing drops |
| S.6B Arcade | 660 (1.08) | 54.7 (1.38) | 14.2 s (1.13) | 174, no wing drop |
| M.C.72 Realistic | 709 (04: 709) | 50.6 | 14.4 s at 442 km/h, 5.4 g | 172 (04: 173), a wing drops |
| M.C.72 Arcade | 767 (1.08) | 68.5 (1.35) | 12.7 s (1.13) | 172, no wing drop |

The three keep their order in both presets (top speed, climb, turn), and Realistic's top speeds are
04's record figures to the kilometre, because the airframes, drag and power are 04's.

Arcade's help is not one multiplier, because War Thunder's is not: its stat cards show a floatplane
gaining 7 per cent in speed and a third in climb where a fast fighter gains 17 per cent and far
more. The M.33 is put in the class the research suggests for her, the He 51 floatplane (1.07 in
speed, 1.3 in climb, 1.07 round a turn); she comes out at 1.07, 1.40 and 1.13. Nothing in War
Thunder is a float racer, so the racers are given a floatplane's gain in speed (1.08) and the same
help when slow. The stat cards are displayed statistics, not measurements, and the research says to
use them only to choose which aircraft to measure; here they are the only bound there is.

Choices made where the research disagrees with itself or leaves it open, so that they can be undone:
engine torque is felt in Realistic (the mission editor's Realistic block has it off; two reports
call it essential to the S.6B, and War Thunder's Instructor is documented as compensating it, which
this one does); camera shake is the same in both presets; what counts as a crash on the water is
04's rule in both presets (the water is not changed), so Arcade is kinder only in what a hard
arrival costs; in Arcade the Instructor may ask 1.2 times what her structure is given for, because
there nothing a manoeuvre does can break her (no separate limiter holds her inside it); the wider
view toward top speed is this game's own and can be set to nothing.

## The airborne physics

What the rigid body adds to 04's aircraft, each checked by `test/arcade/flight/energy.ts`:

- **Momentum and inertia.** Mass and three moments of inertia; a roll takes time to start and to
  stop (roll time constant about a quarter of a second at speed), the nose has a short-period
  motion of 0.6 to 0.8 Hz. Energy changes only by what thrust and drag did (within half a per cent
  through a zoom and a dive).
- **Lift and drag.** 04's lift slope, maximum lift, drag polar and windmilling propeller; a lift
  curve over the whole circle; drag rising past the stall and with sideslip; ground effect on the
  drag due to lift (within 0.05 of the published figures). Power off she glides at 6.3 to 7.5 to 1.
- **Her own handling.** `HANDLING` in `model6.ts`, each figure marked [E]: the M.33 is light in
  roll and has a high thrust line (a change of power pitches her until the trim catches it); the
  racers carry their floats two metres down and are heavy in roll. Full aileron rolls at 04's
  figure for each (68, 57 and 59 degrees a second against 69, 60 and 60).
- **Controls that depend on speed.** Their power goes with the air's force on them, so she is
  sluggish near the stall; above about three times her stalling speed they stiffen, and what full
  back stick can ask for levels off at some four tenths more than her structure is given for.
- **Turns cost speed.** Eight seconds straight at part throttle keep it; the same eight seconds
  pulled round at 4 to 5 g spend 8 to 16 per cent of it.
- **Stalls.** In Realistic the wing lets go and one wing drops; held, she departs; released, she
  flies again. The Instructor (and the guard on direct controls) keeps her short of it.
- **Wind.** She flies in the air and the air moves: a 10 m/s wind from the side carries her at 10
  m/s with no sideslip. Rough air: each gust component wanders with a spread of a tenth of the
  wind's speed (none in a calm), from a generator of the flyer's own, so a flight repeats exactly.

**A body flies the same aircraft.** 04's flying aid still decides what is asked, a bank and an
angle of attack, exactly as it always did; with `bodyRigid` (the default) the rigid body is flown
to them (`followAid`), so a body-flown flight has the same preset, the same stall and the same
damage as a mouse-flown one. The proof is 04's own: `test/arcade/flight/body.ts` runs 04's sortie
policies through 04's headless harness with the rigid aircraft underneath, in both presets
(regular, newcomer, erratic three times, ten winds, three aircraft), to 04's own pass mark. One
erratic sortie in nine can end in a dead band of the policy's taxi-in (reported to 04 in
`REQUESTS.md`); the test names it. `?flyBody=classic`, or the sheet, gives 04's point mass back.

## Engine and feedback

- **Throttle.** W and S move the lever while held (closed to full in 1.6 s; War Thunder's rate is
  not published). The engine's own response is 04's `engineStep`, unchanged (2.2 s to start, power
  following the lever in about a second).
- **The propeller's speed.** A fixed-pitch propeller follows the air as well as the engine: about
  0.62 of its full speed at full power standing still, 1 at top speed, over 1 in a dive, and still
  turning with the throttle closed at speed (`revInAir`, [E]). While the rigid body has her, 04's
  one number `rev` (its drawn propeller, its cockpit needles, its telemetry and so the sound) is
  brought to that, with a heavy airscrew's lag. On the water it is 04's own.
- **What is felt.** Camera shake from the engine (with its power and speed), buffet as the wing
  nears its stall (from eight tenths of the stalling angle, scaled by the air's force), flutter and
  strain when they happen, a jolt on a firm arrival or when something breaks; never from speed
  alone. The aircraft moves in the frame under acceleration. The view widens up to 4 degrees toward
  her top speed (a setting). Rough air moves her.

## Simple damage

Lekan asked for much less than the research proposes. Two lasting numbers and two that last only
while their cause does (`damage.ts`):

| | What causes it | What it does |
|---|---|---|
| `stress` (0 to 1, goes away) | Load above what her structure is given for, while it lasts. It builds faster the further over (six seconds at 15 per cent over, about one at 35), and is gone within a second or two of easing off | It is felt (shake from seven tenths of the limit) and said. At 1 she breaks up. Eased off in time, it leaves no mark |
| `flutter` (0 to 1, goes away) | Speed above her never-exceed speed, while it lasts | Shake; past 0.6 it marks the airframe; at 1 she breaks up |
| `airframe` (0 to 1, lasts) | Flutter, a hard arrival (0.3), a bump on the water | Controls do less (to a third), more drag, a lower load limit |
| `engine` (0 to 1, lasts) | A hard arrival (0.15), over-revving in a dive | Less power (to a third) |

The rule for load is War Thunder's published one (update 2.37, July 2024): a wing fails after time
above the limit, and the overload "does not accumulate during the flight and is reset when normal
overloads are reached". The limits themselves are this project's [E] (M.33 5.5 g, the racers 7.5 g;
never-exceed speed 1.16 to 1.22 times the level top speed): the research found none and says they
"must remain unknown". In Arcade no manoeuvre and no speed breaks her and impacts cost half, as
War Thunder's Arcade is described. When she breaks up she is not reset: she falls, what ends the
flight is 04's own rule for meeting the sea, and 04's mishap and tow bring her home, where she is
mended. Nothing comes off, nothing is deformed, nothing leaks.

## What the sound and the interface can read

Numbers and events only (06's rule). In `window.__ARCADE.state(['flight']).flight`:

| | |
|---|---|
| `on`, `scheme`, `profile`, `preset`, `body` | this layer has her; `wt` or `classic`; `mouseAim`, `direct`, `mouseJoystick`; `arcade`, `realistic`; `rigid` or `classic` |
| `rigid`, `locked`, `camera`, `view`, `fov` | the rigid body has her; the pointer is locked; this layer has the camera; `chase`, `close`, `cockpit`; degrees |
| `throttle`, `rev` | the lever 0 to 1; the propeller's speed as a share of its full speed, with the air's effect |
| `alpha`, `beta`, `g`, `side`, `gamma`, `rates` | angle of attack, sideslip, load along her up axis, sideways, climb angle of her path (radians, g); roll, pitch, yaw rates, rad/s |
| `aim`, `nose`, `off` | the aim and her nose as heading and elevation (and bank), radians; the angle between them |
| `surfaces` | aileron, elevator, rudder, each -1 to 1, where they are |
| `limiter`, `pushing`, `ground` | what is limiting her (`alpha`, `g`, `ground`, `approach`, `spin`); pushing instead of rolling over; the ground assistance's share |
| `stall`, `buffet` | 0 flying to 1 fully stalled; 0 to 1 as the wing nears its stall |
| `speedOverLimit`, `loadOverLimit` | her speed over her never-exceed speed; her load over her limit |
| `damage` | `airframe`, `engine`, `stress`, `flutter`, `failed`, and what is left: `power`, `control` |

Events: `flight:control { craft, by, profile, preset }` when the body or the conventional controls
take her; `flight:strain { craft, on }`; `flight:flutter { craft, on }`; `flight:damage { craft,
part, level, cause }`; `flight:failure { craft, cause }`. 04's own events and `telemetry()` are
unchanged, and `telemetry().rev` and `.rpm` carry the propeller's speed in the air.

## Evidence

**1. Proven without a screen (Node, on the box).** `tools/arcade/check.sh`: all pass, 770 arcade
checks in 27 files (on `ef0e19a`, and the same on its trial merge with the Moanara world); 279 of them, in 8 files, are this layer's, and 04's own are unchanged. (On the
box the golden-signals check compares 18 streams, not the Mac's 23: the others need tapes that are
kept on the Mac only. It was not run on the Mac.) In a trial merge with the Moanara world
(`fly-box.sh trial`, 04's tool) the whole of `check.sh` passes too, the archipelago's own checks among them.

- `flight/mouseaim.ts` (84): each aircraft, Arcade and Realistic, through 04's real `Sortie`: off
  the water under Mouse Aim; settles on the aim wings level; a 5 degree step; a 90 degree turn
  (banks, pulls, lags, rolls out level); a reversal (ailerons over at once, unloaded through level);
  6 degrees down pushed, 70 degrees down rolled over and pulled; over the top of a loop; a held roll
  key and its hand-back; the approach to the stall; a dive at the sea with and without ground
  assistance; and alightings judged by 04's rule: throttle closed at 300 m with the ring left 8 and
  4 degrees under the horizon, on it, 10 and 25 above it, and in a wind (every one an arrival 04
  does not call hard, 0.2 to 1.2 m/s); with power left on (held off the water, then let down when
  the throttle is closed); and with the assistance off (hard or worse).
- `flight/controls.ts` (36): the defaults and where they come from; who is flying; the throttle and
  the engine key; the mouse as aim, as view and as stick; keys over the Instructor; opposing keys;
  the pad; saved settings made whole.
- `flight/camera.ts` (24): framing (her wings about a third of the picture's width, the ring clear of her
  fin; further back when set so); a swell read a quarter of a second late, which puts a fixed
  clearance under the surface and does not put this camera there; the view follows the aim; the horizon's share of her bank; no
  flip over the top; a steady hand goes right round; free look, look back, zoom, cockpit, eased
  changes; inertia; the sea and the ground; 30 / 60 / 120 frames a second; shake only from real causes.
- `flight/modes.ts` (20): the table above. `flight/energy.ts` (20): the physics list above.
- `flight/damage.ts` (27): the rule (time above the limit; gone when eased; Arcade unbreakable;
  flutter; hard arrivals; mending), and in flight: the Instructor's hardest turn stays inside her
  structure; the stick hauled back out of a fast dive strains or breaks her in Realistic and not in
  Arcade; a power dive past her never-exceed speed; hurt, she rolls and flies more slowly and still
  answers the aim.
- `flight/body.ts` (21): 04's body sorties on the rigid aircraft, both presets.
- `flight/handling.ts` (47): by hand with no Instructor (a roll at 04's rate, a loop held at three
  and a half g, inverted flight, a steady sideslip); a spin and the Instructor's recovery from it in
  four to five seconds, and no spin in Arcade; an accelerated stall; level acceleration; the
  throttle; a glide and an alighting with the engine stopped; Mouse Aim from her back, with the
  stick and rudder keys, held to twelve degrees of bank six metres up, and off the water in a
  crosswind; torque; and the step size (the game's 120 steps a second against 240: 0.7 m apart
  after 900 m flown; the same run identical to the last digit).

**2. Flown in the browser (the box, headless Chrome 149 on the AMD card, hardware WebGPU, 60 frames
a second with the frame mirror).** `wt-fly.mjs`: real key events, and the mouse as counts through the
page's harness hook (once, in a real window, as a real locked pointer). Every run keeps its stills,
the aircraft sampled ten times a second (`samples.json`) and a `result.json` in
`box:~/tidewater-store/work/18-flight/out/<run>/`; the films are `flight.mp4` there. No run in the
tables raised a page error.

The set piece (`sortie`): board, start, cast off, off the water under Mouse Aim, level, a 90 degree
turn, free look, look back, zoom, the close and cockpit views, a reversal, a loop, a held roll key,
down again with the throttle closed, and an alighting judged by 04's rule.

**The final set** (code `07d504c`: the camera at 1.5 spans, the ground assistance as it is now).
Every one flew all of it, with no mishap and an arrival 04 does not call hard:

| Run | Aircraft | In the air | Top speed | Top height | Load | Arrival |
|---|---|---|---|---|---|---|
| `f3-sortie-m33-arcade` | M.33 Arcade | 192 s | 326 km/h | 472 m | -0.9 to 5.6 g | 0.4 m/s at 135 km/h |
| `f3-sortie-m33-realistic` | M.33 Realistic | 152 s | 295 km/h | 445 m | -0.5 to 4.5 g | 0.7 m/s at 133 km/h |
| `f3-sortie-s6b-realistic` | S.6B Realistic | 156 s | 501 km/h | 969 m | -0.7 to 6.5 g | 1.8 m/s at 219 km/h |
| `f3-sortie-mc72-arcade` | M.C.72 Arcade | 196 s | 604 km/h | 1163 m | -1.1 to 8.2 g | 0.3 m/s at 209 km/h |
| `f3-moanara-m33-arcade` | M.33 Arcade, in the Moanara world | 156 s | 330 km/h | 479 m | -0.9 to 5.5 g | 0.3 m/s at 128 km/h |
| `f3-moanara-s6b-arcade` | S.6B Arcade, in the Moanara world | 158 s | 540 km/h | 1000 m | -1.1 to 8.2 g | 1.0 m/s at 208 km/h |
| `f4-sortie-mc72-realistic` (code `ef0e19a`) | M.C.72 Realistic | 298 s | 549 km/h | 1135 m | -0.7 to 6.3 g | 0.7 m/s at 207 km/h |
| `f4-moanara-m33-realistic` (code `ef0e19a`; the short piece: off the water, a 90 degree turn, back onto it) | M.33 Realistic, in the Moanara world | 45 s | 262 km/h | 76 m | -0.4 to 3.8 g | 1.4 m/s at 162 km/h |

In each, the 90 degree turn ended 91 to 94 degrees round with the nose within about a degree of the
aim, and she came out of the loop wings level. The six-minute sorties have films, but for the S.6B's in the Moanara world.

**In the Moanara world** means a trial merge with `bodyarcade-tidewater-archipelago` at `aa4cfad`,
made on the box by 04's `fly-box.sh trial` (nothing was merged or committed anywhere). The merge
type-checks and passes `check.sh` whole (770 arcade checks), and the three flights above took off from
its bay, flew over its sea and came back to it.

The other pieces:

| Piece | Run | What happened |
|---|---|---|
| A power dive, Realistic | `f3-dive-mc72-realistic` | M.C.72 from 3600 m at full power: 948 km/h (her never-exceed speed here is 822). She fluttered, the engine and airframe were hurt and said so, she shook herself apart, went in, and was towed back to her mooring. Film. `f2-dive-m33-realistic`: the M.33 the same at 465 km/h (hers is 390) |
| A power dive, Arcade | `f-dive-m33-arcade` | M.33 from 1700 m: 512 km/h (her level top speed is 342), no flutter, nothing broke, pulled out |
| The camera in a high sea | `f2-opensea-moanara-before`, `f3-opensea-moanara-after` | A slow taxi 1.5 km off Moanara, 24 stills a second and a half apart. Before the change: in 2 of 24 she is all but hidden behind a crest with the camera at the surface (and one still of an earlier run is from under it). After: in all 24 she is in the picture and the camera is above the sea |
| A body, no keys | `p2-body-m33-arcade`, `p2-body-s6b-realistic` | 04's own `fly-sortie.mjs` (a synthetic body through the real body-input chain) on the rigid aircraft: PASS both, "boarded, cast off, took off, flew out and back, alighted, taxied in and stepped off, by body, with no mishap" |
| 04's keys and camera | `p2-classic-m33` | `?flyControls=classic`: stills to set beside the new camera's |
| A stall by hand, Realistic | `f4-stall-m33-realistic`, `f4-stall-s6b-realistic` | Slowed under the Instructor to near her stalling speed in level flight, then the stick held right back by hand for 12 s with the guards off. M.33: 25.2 degrees of angle of attack, and a wing dropped to 80 degrees of bank at 124 km/h; given back to the Instructor she was on the aim, wings level, 8 s later and 75 m lower (film). S.6B: 24.6 degrees, a wing dropped to 139 degrees at 191 km/h; recovered 8 s later, 270 m lower |
| The same hands, Arcade | `f4-stall-m33-arcade`, `f4-stall-s6b-arcade` | M.33: held at 27.5 degrees down to 95 km/h (her stalling speed is 111): she mushes with her wings within 2 degrees of level. S.6B: 26.4 degrees, 149 km/h, within 14 degrees. No wing drops |
| After breaking up | `f4-dive-mc72-realistic` | The same dive on the last code (948 km/h, fluttered, broke up): towed home with the lever closed and the engine stopped. (Before `a6a97f8` she started her engine again at her mooring, the lever having been left open.) Film |
| Direct controls, keys only | `f4-direct-s6b-realistic` | The S.6B in Realistic off the water at 216 km/h against her swing (the guard meets it), banked 81 degrees right, then left, levelled by hand |
| The mouse as a stick | `f4-joystick-m33-arcade` | The M.33 off the water at 170 km/h, banked 30 degrees each way, held |
| Pointer Lock | `f4-lock-headed-m33` | A real window (under `xvfb-run`): a click on the picture took the pointer, 120 pixels of mouse moved the aim 15.5 degrees, unlocking gave it back. Headless Chrome refuses the lock (`f-lock-m33`: "WrongDocumentError"); the page takes a refusal quietly |
| The flight sheet | `f5-sheet-m33` | K opens it at the berth, above the game's rail and prompt, in the light scheme and the dark; a preset and a profile chosen in it are kept; K closes it. 21 buttons, 19 sliders and switches ("Camera distance" among them), 14 keys |

**Earlier sets, kept, and what is wrong with them.** `p1-m33-arcade`, `p1-s6b-realistic`,
`p1-mc72-arcade` (code `0b23c25`, the Phase 1 checkpoint) and `f-sortie-m33-realistic`,
`f-sortie-s6b-arcade`, `f-sortie-mc72-arcade`, `f2-moanara-m33` (`012f39e`, `f604b25`) flew the
same set piece with the same figures in the air, the camera at 2.4 spans. **Their arrivals were
hard**: 3.2 to 5.6 m/s, where 04 calls anything over 2.6 hard. The script left the ring above the
horizon with the throttle closed, and the Instructor of the time held her at the edge of her stall
all the way down. No mishap was counted, so each result said `mishaps: 0` and was read as a clean
flight; from `104def8` on, each also carries two `flight:damage` events that say otherwise. The
ground assistance was reworked for it (`07d504c`), the test flies the approach seven ways, and the
script now records the arrival and fails on a hard one.

**Runs that failed, and why** (their folders are kept):

- `p2-direct-s6b-realistic`, `p2-joystick-m33-arcade`: "never left the water". Real faults, found
  by these runs and fixed (`e4bbd5e`: direct controls did not meet the take-off swing; `fd63d27`: the
  mouse stick sprang back to its centre and could not hold a pull), and flown again.
- `p2-dive-m33-arcade`, `p2-dive-mc72-realistic`: flew into the sea. The script's fault (too little
  height to pull out); it climbs higher now.
- `f-dive-mc72-realistic`: pulled out at 816 km/h, six short of her never-exceed speed, so it showed
  no flutter. The script's fault again (the Realistic dive starts higher and is held longer now).
- `f-moanara-m33-script-fault`: "never left the water" in the Moanara tree. The script held W for a
  fixed 1.7 s; the page was busy, the lever reached 30 % and she taxied out to sea for four minutes.
  Probed by itself the lever went to full and she ran to 147 km/h on the water. The script now holds
  the key until the lever is open. (Its last still is how the camera fault in a high sea was seen.)
- `p2-stall-…`, `f3-stall-…`: these said `ok` and should not have. The stall piece took the stick at
  cruising speed and hauled it back, which is a pull-up into a loop, and read the top of the loop
  as a dropped wing: the S.6B in Arcade "dropped a wing" to 178 degrees with her wings level
  throughout. (The M.33 in Realistic did depart in hers: a flick out of the pull-up at 5 g, and
  later a real drop at 100 km/h.) The piece now slows her to her stalling speed in level flight
  first, and counts a wing drop only with the nose near the horizon: the `f4-stall-…` rows above.
- `smoke-m33` (the first run of all): flew, but the page asked for one file that was not there (a
  404 the script now sets apart from errors of the game).

**3. Looked at.** Stills and contact sheets of every stage of the set piece. Found by looking, and
fixed: a steady pull did not carry the aim over the top (the camera re-levelled under the hand); an
on-water hint named 04's key; the camera at the surface of a high sea; the game's rail and prompt
drawn across the flight sheet; and, towed home after breaking up, she started her engine again by
herself (the lever had been left open). Seen by Lekan in the stills and changed: the aircraft too
far from the camera. Found only by reading the samples, not by looking: the hard arrivals, and a
"stall" that was a loop.

**4. Not done by anyone.** No person has flown it. Nothing was measured against War Thunder: the
research measured nothing and neither did this work, so no figure here is claimed as War Thunder's.

## For the other prompts

- **04 Seaplanes.** Keep the `flyer` lines in `Sortie.step`. Your commits are merged here as they land.
- **06 Sound.** A `flight` state block (and, in Phase 2, more): who is flying, the profile and
  preset, angle of attack, sideslip, g, bank, the surfaces, the limiter, the view. Event
  `flight:control { craft, by, profile, preset }` when the body or the conventional controls take her.
- **07 Glass.** `reticle.attach(renderer)` replaces the two marks. The sheet is `buildSheet(settings,
  onChange)`; the settings are plain data (`FlightSettings`).
- **09 Playtest Lab.** `?flyHarness` stands in for the pointer lock; `window.__FLIGHT.mouse(dx, dy)`
  moves the mouse in counts; keys are ordinary key events; `window.__FLIGHT.aim(psi, elev)` puts the
  aim somewhere exactly. `wt-fly.mjs` is a worked example.
- **10 First Light.** Merge after 04. The only shared file touched is `Sortie.ts` (five lines).

## Commits, and how to merge

Branch `game/18-flight`, worktree `tidewater-game/18-flight`. Nothing is pushed, merged into another
branch, or deployed. It is built on `game/04-seaplanes` and contains it up to `45b9362` (merges
`a9576f6` and `e4f1265`), so it goes in after 04, or in place of 04's branch.

| | |
|---|---|
| Made from | `game/04-seaplanes` at `3fae9e1` |
| Phase 1 checkpoint | tag `flight-phase1` = `0b23c25` |
| Phase 2 | `ab386fb` to `012f39e` |
| After the browser flights | `d218d8c` (a refused pointer lock), `38159c6` (the camera and a high sea), `07d504c` (the camera closer; the ground assistance reworked), `16523df` (the sheet above the rail) |
| Tip of the code | `a6a97f8`; the browser script after it to `43582b2`; then the record |

- **What it touches outside its own folders:** five lines of 04's `Sortie.ts` (the `flyer` seam).
  Everything else is new files under `src/arcade/flight/`, `test/arcade/flight/`,
  `tools/playtest/policies/wt-fly.mjs` and `docs/arcade/18-flight*.md`, and the regenerated
  `docs/arcade/FLAGS.md`.
- **To merge:** `git merge game/18-flight` after 04. With the Moanara world
  (`bodyarcade-tidewater-archipelago` at `aa4cfad`) the trial merge has one conflict, and it is not
  this work's: `tools/playtest/lib/browser.mjs`, where 04's copy is the one to keep (04's entry in
  `DECISIONS.md`). No file of the world, the terrain or the water is touched, and nothing here
  assumes a place: the camera asks the terrain its height and the page the sea's, wherever she is.
- **To check after merging:** `tools/arcade/check.sh` (770 arcade checks in 27 files on
  this branch by itself), then on the box `tools/playtest/policies/fly-box.sh sync`, `serve`, and
  `fly-box.sh run 'node tools/playtest/policies/wt-fly.mjs "$W/out/after-merge" http://127.0.0.1:<port> m33 arcade sortie'`:
  `result.json` must say `ok: true` with `arrival.hard: false`.
- **To have the aircraft exactly as 04 left them:** `?flyControls=classic&flyBody=classic` (or the
  sheet: "Use the old keys instead", and "My body flies the same aircraft" off). To take the layer
  out altogether: remove `src/arcade/flight/` and the five lines in `Sortie.ts`; nothing else
  imports it.
- **Backups:** `tools/arcade/bundle.sh` (a git bundle on the Mac and in the box's store).

## Phase 3: what is deferred, and how it would be built (a plan; nothing below exists)

Lekan asked for this phase to be written down and not built. Each item says what it would take
here, given what now exists; the research reports named are where its detail is.

| | What it is | How it would be built on this | Report |
|---|---|---|---|
| 1 | **Measurement against War Thunder** (not on Lekan's list; it is what turns every [E] here into a fitted value, so it comes first) | The game serves its own aircraft's state on `127.0.0.1:8111` (`/state`, `/indicators`). Fly the research's set pieces (aim steps, 45/90/135 degree turns, a reversal, a loop, free look and its return, zoom) in a proxy aircraft, record state and screen together, and fit `CAMERA`, `PRESETS`, the Instructor's gains and `HANDLING` to it. The same set pieces are already flown here by `wt-fly.mjs` and sampled ten times a second | 02, 03, 05 |
| 2 | **Replay and telemetry** | The flyer is already deterministic (a fixed 120 Hz step; gusts from its own generator). Record `FlightCommand` and the preset per step, replay it, and write samples under War Thunder's own field names so the two can be laid side by side | 02, 10 |
| 3 | **Advanced direct controls and manual trim** | Three trim axes in `model6` in place of the one automatic trim state (`s.trim`); per-device axis shaping as War Thunder's axis guide names it (dead zone, nonlinearity, multiplier, relative control); a stick and throttle beyond the standard pad | 02 |
| 4 | **Full Simulator mode** | A third preset: no Instructor (direct profiles only), torque and gyroscopic effects on (`Tune.torque` exists; the gyroscopic and slipstream terms do not), manual trim (item 3), and a view policy that offers the cockpit only. Body flying in it needs thought: 04's flying aid is itself an Instructor | 01, 03 |
| 5 | **More sophisticated aerodynamics** | A left and a right wing element in `model6` (asymmetric stall and damage then make their own moments, and the built-in lean of a stalled wing goes); slipstream over the tail; a propeller's P-factor. Compressibility is not needed at these speeds | 04, 05 |
| 6 | **Engine thermodynamics** | Coolant and oil temperatures and a time limit on the highest ratings (the Rolls-Royce R's sprint rating, 2,530 hp against the race engine's 2,350, is the natural emergency power); a shaft speed from torque balance with a thrust and power coefficient propeller, replacing both `revInAir` here and 04's windmilling term (never both) | 06 |
| 7 | **Fuel and mechanical systems** | Fuel as mass that burns off (these racers carried minutes of it), fuel in the floats, starting and stopping as a procedure | 06 |
| 8 | **Component damage** | Wings, tail, floats, engine and controls as separate parts, each with its own consequence, above the two numbers of `damage.ts` (its `capability()` is the seam: it already hands the model what is left of power, control, drag and lift). Anything that shows needs model work, which this phase did not do | 08 |
| 9 | **Aircraft inspection** | A page that shows an aircraft with her figures and where each comes from. The data exists (04's `figures.ts`; `HANDLING`, `STRUCTURE` and `PRESETS` here, each marked historical, derived or estimate) | 10 |
| 10 | **Test-flight configuration** | Start in the air at a chosen speed, height, preset and wind. The tests' `airborne()` is that without a page; the page needs a card and a way back | 10 |
| 11 | **Other aircraft flown by the game** | The Instructor is an autopilot that is given a direction. A guidance layer that writes `cmd.aim` (round the pylon course, in formation, as a ghost) flies an aircraft with the same physics and the same limits as the player's | 10 |

Also left, smaller: a camera kept out of other aircraft and moored boats (it is kept out of the
sea, the ground, the float and the pier); the sheet rehoused by 07 Glass; the gamepad and the
mouse joystick tried by a person (their logic is tested; no pad was plugged in).
