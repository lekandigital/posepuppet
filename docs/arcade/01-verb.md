# 01 The Verb: surge and breach (record)

Prompt 01 of the Tidewater game package, run by Claude Fable 5.2 on 2026-12-06, 12-08 and 12-09.
Branch `game/01-verb`, from tag `game-keel-v1`. No helpers were used.
**The newest work (2026-12-25) is section 0, which stands first. Sections 1 to 7 are the record of
2026-12-06 to 12-09, as written then.**

The verb: kick in rhythm and a surge builds in three tiers; squat and the dolphin dives and a coil
winds; stand up fast and it bursts out of the sea. How high, how cleanly it re-enters and how many
leaps are chained is the skill. This file says what was built, the numbers and why, what each level
of evidence shows, and what only a person can judge.

**Nothing here says the verb is fun or feels good.** No person has played it. Every result is from
unit tests, from synthetic players through the real input chain, or from frames I looked at.

## 0. Stage B of the 24 December pack (2026-12-25): a menu holds the dolphin, the ending beat, K010, K014

Prompt `B1-Prompt-01-Dolphin.txt` of Lekan's 24 December pack, run by Claude Fable 5.2 on 2026-12-25
inside one orchestrating session, with no helpers, in two sittings (10:14 to 13:29 EST, when the
whole stage was stopped because the Mac's disk was nearly full; and from 15:20 EST). This section is the newest and stands first; the
sections after it are the record of 2026-12-06 to 12-09 and are as they were written.

**Nothing here says any of it is right to a person.** Every "player" below is a script. What a
person has to judge is in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (2026-12-25, 01-verb).

### 0.1 What was asked, and what was done about each

| Asked | Done |
|---|---|
| Lekan, 2026-12-25, decision 4: **a menu holds the dolphin** (under any menu, and on Today before the first start, the player's simulation is not stepped and no distance is credited; on closing it carries on with the speed it had). 01 says how, without changing the replay digest; the kernel change is 10's | Answered and built as an opt-in seam (0.3). Played in the default game in both worlds |
| Lekan, decision 7: **an ending lifts the camera above the water, for the ending beat only**, with a short hold before 07's results; the three play framings, the follow motion and the waterline shot stay exactly as they are | Built (0.4). Stills before and after at every finishing place; whole outings recorded. Four of the twelve views are UNDER the water and are held as they are (found by looking; 08 wrote the same down the same hour). The six lines 07 needs are written and were tried in a trial of my own |
| 07, 2026-12-25: a sea trial cannot be called off | `arcade.verb.cancelTrial()` (0.5) |
| 19, 2026-12-20: the sea trial's "both arms up" boards a craft beside the float in Moanara; a leap that lands in water too shallow to swim in | The first: a guard in the verb's module, built and not played (0.5). The second: answered, nothing changed (0.5) |
| 08, 2026-12-25 11:42: each of its five ending views says from where it is seen (`finish.look`) | Read by the beat: above or under, the eye's height, the tilt (0.4) |
| 08, 2026-12-25 12:58: the first Space of a visit, held, is one kick and a drift | Not the verb's kick model: read to 07's key routing and the swim controls' blur; a first held Space swam at once in my own outing. Answered, nothing changed (0.5) |
| 06, 2026-12-25 12:10: a swimmer's listener is under the water for 98 % of a Swim | Nothing changes in the rig; the ending beat lifts the listener out of the water while David speaks, which 06 has not measured. Answered (0.5) |
| K010 (verify): the aerial spin, the timed swell bonus, the keyboard breach and the waterline shot in active play; view recovery, low motion, a readable splash | Recorded in the current build by two new policies (0.6) |
| K014 (partial): the timed porpoise passage against the implemented distance sprint | Reconciled in words, nothing changed, one decision for Lekan (0.7) |
| K006, K007, K008, K011, K013: keep intact | A result for each (0.8) |
| The first and last thirty seconds of an actual outing | Recorded (0.4, the outing) |
| Protect the golden input tapes; uncertain thresholds to 11 | 0.9 and 0.10 |

### 0.2 What was built, and where

All on `game/01-verb`, from `cd3e34e7`. Nothing of the kernel, the host or another owner's file is
changed; `src/dolphin/sim.ts` and `src/input/swimControls.ts` are not touched.

| Part | Where | In one line |
|---|---|---|
| The ending lift | `src/dolphin/cameraRig.ts`: `ENDING_CAM`, `beginEndingLift`, `endEndingLift`, `cancelEndingLift`, `stepEndingLift`, `endingLift`, `endingSettleS` | Opt-in. Laid OVER the chase pose each frame; the chase rig underneath is not written. With no lift begun not one line of it runs. A view may give it its own eye height and tilt |
| The ending beat | `src/arcade/verb/ending.ts` (pure): `ENDING`, `EndingBeat`, `lookOf` | When the eye goes up, how long the view is held before the results may come, when it comes down; from where a place's view is seen |
| Its wiring | `src/arcade/verb/ending.module.ts` (module `verb/ending`, system order 46) | Reads `outing:glide`, `outing:end`, a place's `finish.face` and `finish.look`, the ending card. Publishes `ending:view`, `ending:ready`. `arcade.endingBeat`. `?endCam=off` leaves all of it out |
| The hold | `src/arcade/verb/module.ts`: `arcade.verb.setHold(fn)`, `held()`; `?menuHold` | Opt-in, off by default. While `fn()` is true the host's own paused update is asked for and the verb takes no signal |
| Calling a sea trial off | `src/arcade/verb/module.ts`: `arcade.verb.cancelTrial()`; event `trial:cancel` | For 07's Sea trial page |
| The trial beside a craft | `src/arcade/verb/module.ts` (`onSignal`) | With a craft on offer the trial does not ask for both arms up |
| Breach's round under the hold | `src/arcade/play/breach.module.ts` | A round's clock does not run while the verb is held |
| Flags | `src/arcade/verb/verb.flags.ts`: `endCam` (off), `menuHold` (switch); `docs/arcade/FLAGS.md` regenerated (26 on the branch) | |
| Tests | `test/arcade/verb/ending.ts` (63), `hold.ts` (9), `_camref.ts`, two more in `calibration.ts` | 74 new checks; the verb's are 355 in nine files, the branch's 548 in twenty |
| Policies | `tools/playtest/policies/verb-frame.mjs` (from outside the page: `digest`, `hold`, `views`, `outing`, `keys`; `bundle` plays several under one play slot), `verb-air.mjs`, `verb-keys.mjs`, `verb-pack.mjs` (several body policies under one play slot) | |

### 0.3 A menu holds the dolphin

**The answer to First Light's question** (`REQUESTS.md`, 2026-12-25 00:19: "say if an opt-in freeze
is acceptable to you or if you would rather the host simply skipped `dolphin.update`"): **neither,
quite. The host calls the dolphin's update as it does for the free camera: `update(dt, { paused:
true })`.** That path has been in `src/dolphin/dolphinPlayer.ts` since Checkpoint 10: no simulation
step is made, the accumulator is emptied, the camera is left where it is, the input is still read
(so nothing is stored up for the first frame back) and the animation goes on.

- Not a freeze inside the simulation: a flag on the stepped path would have to be honoured by the
  step, the post-step obstacle correction, the splash counter (which re-reads `state.splashed`
  every sub-step) and 19's whole deep layer, and would change what `state.time` means. Not stepping
  has none of that, and it cannot change the replay digest, because `SwimSim.step` is not called.
- Not skipping `dolphin.update` altogether: the input would not be read, so whatever the controls
  counted meanwhile would arrive in the first step afterwards; the swell ride and the animation
  would stop dead.

**The host's line** (10's, `src/DolphinApp.js`, where it now reads `this.dolphin.update( dt, {
paused: this.freeCam } )`): `paused: this.freeCam || ( !! this.arcade && this.arcade.kernel.hud.card.pauses )`.
Today before the first start is the same card (07's answer of 01:30), so it is the same line.

**What is mine in it, and was not held by anything.** The verb does not take its signals through
the controls' body gate that 07 closes under a card: it listens to the body layer itself. In
candidate A a squat and a fast stand behind "Paused" launches the dolphin, kicks behind it build the
surge, and a sea trial's steps run on. So:

`arcade.verb.setHold(fn)` (opt-in; nothing is held until it is given a function; `setHold(null)`
takes it away). While `fn()` is true: every body signal is dropped before the verb's core and the
sea trial see it; the keyboard's C is forgotten (a key that was down when the menu opened is not
still down when it closes); no frame of the verb's core runs, so the surge does not drain; a Breach
round's clock stands; and when it ends the running counts are started again, so nothing the body
did meanwhile is credited. And, until the host has its line, the same call asks the host's dolphin
for a paused update from here (a wrapper round `dolphin.update`, put on the first time a hold is
set, and the same answer given twice once the host's line is in).

**For the kernel, the whole of it for the dolphin:** `arcade.verb.setHold(() => k.hud.card.pauses)`
after the modules have installed, and the host's line above. `?menuHold` does the first from the
address, for looking at it before then. The session needs nothing more: it credits displacement,
and a dolphin that is not stepped has none.

**Not changed:** `sim.ts`; the default behaviour (the hold is off); the 23 golden signals; the
replay digest.

**Played in the default game** (the box; a trial of candidate A `65368d37` with this branch laid
over, on no branch; `verb-frame.mjs hold`: Astra's interface, real keys; First Light's own probe's
hand: fourteen kicks, Escape, about eight seconds under the menu with Space, C held and let go and
D pressed behind it, Escape). Synthetic: a script.

| Run | Under the menu | Speed | The simulation's clock | Distance | Today, four seconds before the first start |
|---|---|---|---|---|---|
| `verb-edf212be-hold-before-moanara-01`: the same trial, the hold NOT armed (the build as it is) | **19.5 m** travelled, turned 2.07 rad, in 8.4 s | 6.34 → 1.36 m/s | ran 8.3 s | **19.9 m credited** at the close | 4.2 m travelled |
| `verb-edf212be-hold-moanara-01`: `?menuHold`, the Moanara Isles | **0 m**, 0 rad, in 8.3 s | 6.532 → 6.532; 6.37 at the first look after the close (0.2 s on) | stood still (9.208 → 9.208) | nothing for the time held (1.08 m at that first look: what it had moved since) | 0 m; speed and clock unchanged |
| `verb-edf212be-hold-legacy-01`: `?menuHold`, the original island | **0 m**, 0 rad, in 8.2 s | 6.525 → 6.525; 6.37 after | stood still | 1.02 m at the first look after, as moved since | 0 m |
| `verb-7818205f-keys-hold-01` / `hold-moanara`: the FINAL code (`7818205f` = candidate A + 01 `bc865e0a`), `?menuHold`, the Moanara Isles. **PASS 14 of 14** | **0 m**, 0 rad, in 8.36 s | 6.533 → 6.533; 6.356 at the first look after the close (0.23 s on), 5.85 half a second later having moved 3.14 m | stood still (9.125 → 9.125) | 47.482 m at the opening and at the last look under the menu; 48.663 m at the first look after, by when it had moved 1.18 m (credited 1.18 m) | 0 m; speed 1.934 and clock 0.2 unchanged |
| `verb-7818205f-keys-hold-01` / `hold-legacy`: the same, the original island. **PASS 14 of 14** | **0 m**, 0 rad, in 8.12 s | 6.511 → 6.511; 6.358 after (0.2 s on) | stood still (9.333 → 9.333) | 48.698 m → 48.698 m; 49.716 m at the first look after, having moved 1.02 m (credited 1.02 m) | 0 m; speed 1.937 unchanged |

Behind the menu the verb counted no kick (14 → 14), the surge was as it was (1.55 → 1.55), no
dive, burst or leap was published, and none followed the close. The session's play clock stood
still, as it already did. One check of the script's own failed in the two armed runs of
`edf212be`: it compared the session's metres at the first look AFTER the close with the opening's,
by when the dolphin was moving again; the check was corrected and the figures above are the runs'
own. First Light measured candidate A itself at 17.6 m (Moanara) and 15.5 m (original island).

**Held in Node:** `test/arcade/verb/hold.ts` (9): a run that was held and one that never was go on
to the same state to the last digit, on the default path and on the verb's; kicks, a squat, a fast
stand and hops made behind a hold are not counted when it ends. `tools/arcade/check.sh`: all pass.

### 0.4 The ending beat

**What a player sees.** On the way home, about four seconds out from the finishing place and heading
for it, the eye begins to rise out of the water behind the dolphin, still following it (the player
is still steering). When the outing ends it turns to the place's view and holds it, level, the
dolphin low in the picture; then the results come. When the results are put away the eye goes back
down to exactly the chase camera it left. An outing that ends anywhere else (its clock ran out,
Finish) lifts the eye where it is, with no turn. Nothing is lifted from a dolphin more than 3.2 m
down, from one in the air, or while the waterline shot has the lens; and a leap begun during the
approach takes the lens back.

**Not every view is above the water.** Looking at the first stills, the "before" picture of the
seagrass meadow already showed what its line promises: the seagrass and three manatees grazing,
under the water. Four of the twelve finishing places are described by what is under the surface
(the meadow, "the deep bowl, with the light going down into it", "the kelp wall, with the light
coming down through it", "above the drowned temple"), and a lift there takes the place's own view
away and shows open sea. At those four nothing is lifted: the chase camera's view is held as it is
for 2.4 s, then the results come. 08 reached the same conclusion the same hour and put it in the
data: **`finish.look = { from: 'above' | 'under', eyeM, upDeg }`** on its five places
(`REQUESTS.md`, 08, 2026-12-25 11:42). The beat reads it: `from` decides lift or hold, and the
lifted eye takes the place's own height and tilt (the sea stack stands 17 m over the water 16 m
from its place and asks for 20 degrees up; the far buoy 2.5 m and 2 degrees; the moorings level). A
place that does not say (02's seven; 08's in a build from before its commit) is looked up in a
stand-in list in `verb/ending.ts` (`UNDER_VIEWS`: `wall`, `colonnade`, `meadow`, `bowl`), and is
otherwise above, at 2 m and 1.9 degrees up. 08 also offered a tip of the lens DOWN for the two
under-water views; that is not built. Whether the eye should rise at the four all the same is put
to Lekan.

**How it is made.** The lift is a pose laid over the chase pose after the chase rig has run: the eye
is carried round the dolphin from where the chase eye is to straight behind it along the view, out
to 6.8 m, and up to 2.0 m above the water measured at the camera (followed slowly, so it rides the
swell like a deck and never comes nearer the water than 0.9 m); the aim goes from the chase aim to a
point 36 m beyond the dolphin, 1.9 degrees above level (or the place's own height and tilt); the
roll goes to nothing. Both are eased with
zero slope at each end (1.8 s up, 1.3 s down). The chase rig's own state is never written, which is
why the three styles, the follow motion and the waterline shot cannot have changed, and why the way
down ends on the chase pose to the last digit. While a card holds the bay the host does not update
the rig at all, so the module steps the lift itself (`stepEndingLift`) and it rises and holds over
the held scene.

**Less motion.** A player whose system asks for reduced motion (`prefers-reduced-motion`) gets the
rise with no turn, half as slow again. The game has no setting of its own for it. The waterline
shot is already a still lens (its eye does not move but with the water under it, its horizon is
level, its lens is fixed) and is unchanged.

**The numbers** (`ENDING_CAM` in `cameraRig.ts`, `ENDING` in `verb/ending.ts`):

| | | |
|---|---|---|
| `EYE_ABOVE` 2.0 m, `MIN_CLEAR` 0.9 m, `EYE_TAU` 1.6 s | the eye over the water | 02's reference pictures of the views were taken from 2.2 m |
| `DIST` 6.8 m, `AIM_AHEAD` 36 m, `UP_DEG` 1.9 (a place may ask -8 to 28), `EYE_MIN` 1.2, `EYE_MAX` 4 | behind the dolphin; a look a little above level | at a degree BELOW level (first try) half the picture was water and the sea stack's top was at its edge. The dolphin is under the surface and is often not seen at all in the lifted picture |
| `RISE_S` 1.8, `FALL_S` 1.3 | | |
| `MAX_TURN` 1.3 rad | a view further round than this is not turned to | 02 measured arrivals 4 to 31 degrees off |
| `MAX_DEPTH` 3.2 m | deeper, no lift | |
| `APPROACH_M` 24, `APPROACH_AHEAD` 0.9 rad, `APPROACH_MAX_S` 12 | when the eye begins to rise on the way in | about four seconds out at a swimmer's pace |
| `HOLD_S` 2.4, `HOLD_MAX_S` 4.4 | the view held before the results; the most the results ever wait | a turn of under 3 degrees, a tilt of under 3 and a third of a metre of height are not waited for |
| `UNDER_VIEWS` | the stand-in list of places whose view is under the water | until every place says it with `finish.look` |

**What the interface has to do** (07's file; 07 is not running, and the lines are in the handoff).
02 puts the ending's card up in the same call that publishes `outing:end`, and 07 goes to Astra's
results at once. For the view to be seen 07 waits `arcade.endingBeat.holdMs()` milliseconds first
(0 when there is no beat; never more than 4.4 s from the ending on the wall clock). Six lines of
`ui/module.ts`, in `onCard`. Without them the beat still runs: the eye is up for the last seconds of
the way in and behind the results, and the results cover it at once.

**Switching it off:** `?endCam=off` (none of it is constructed), or `arcade.endingBeat.enable(false)`.

**Held in Node:** `test/arcade/verb/ending.ts` (63 checks). With no lift begun, the camera of all
three styles through a dive, a skim and the waterline shot is frame for frame what it was on
`cd3e34e7` (a digest of 6,480 frames, `b509b112`, made on that commit BEFORE the rig was edited:
`test/arcade/verb/_camref.ts`). During a lift the chase rig underneath is the same as a rig that
never lifted, every frame; when the lift has come down the camera is the chase camera to the last
digit. Lifted, the eye is above the water through a swell, behind the dolphin along the view,
level, at the place's own height and tilt where it has them; it rises and holds when the rig itself
is not being updated; a waterline shot begun during a lift has the lens. The beat: when it begins,
how long the results wait (never past its cap), the views under the water, what it will not do.

**Played, the views** (`verb-frame.mjs views`: the dolphin put where an ending at each place leaves
it, three metres short on the place's heading, by 08's `?bayStart`, at an hour the place suits; the
interface off by address so that the bay can be seen; the beat begun by its own
`rehearse(place)`, which is what `outing:end` calls). Synthetic. The stills are the engine's
finished frame, read back by the lab's mirror on the box.

| Run | Build | World | Result |
|---|---|---|---|
| `verb-71eb5bfd-views-moanara-01` | A + 02 `ad7a6fc1` + 07 `59b3ad1b` + 01 `3407addc` (the beat before the under-water rule; a degree below level) | Moanara | PASS 9 of 9 at all twelve places: before, the eye 0.5 to 1.6 m under the water at every one; lifted, 1.75 to 2.1 m over it; back down to the chase camera exactly. **Looking at these 37 stills is what found the under-water views** |
| `verb-b56b6afa-views-moanara-01` | A + 02 + 07 + 08 `e404e0df` + 19 `5f94fa8d` + 01 `bc865e0a` (final) | Moanara | **PASS 11 of 11.** Eight views above the water, four under it. 08's five say so themselves (`finish.look`); `wall` and `colonnade` by the stand-in; five by default. Before: 0.62 to 1.59 m under at all twelve. Above: lifted 1.58 to 2.77 m over the water at the camera, never nearer than 1.56 m while held; on the place's heading within 0.3 degrees; tilted as asked (moorings 0, buoy 2, the stack 20 degrees up; 1.9 where a place does not say); `ending:ready` 4.2 s after the ending; back down to the chase camera exactly, under the water again. Under: the chase camera throughout, `ending:ready` after 2.4 s. A player who asks for less motion: no turn (25 degrees off the view stays 25), a slower rise, still above |
| `verb-b56b6afa-views-legacy-01` | the same final build | original island | **PASS 11 of 11.** The same twelve places exist in this world (08's five say from where they are seen; `wall` and `colonnade` by the stand-in; five by default). Before: 0.59 to 1.18 m under at all twelve. Above (eight): lifted 1.85 to 2.73 m over the water at the camera, never nearer than 1.48 m while held; on the place's heading within 0.1 degree; tilted as asked (moorings 0, buoy 2, the stack 20 degrees up; 1.9 where a place does not say); `ending:ready` 4.2 s after the ending; back down to the chase camera exactly, under the water again. Under (four): the chase camera throughout, the eye never nearer than 0.42 m to the surface, `ending:ready` after 2.4 s. Less motion: no turn (25 degrees off stays 25), a slower rise (0.55 of the way at 1.4 s against 0.93), still 2.28 m above. Nothing thrown in the page; the served build checked against the trial, 1,107 of 1,107 files |

**Looked at** (the final Moanara set): the stack whole in the picture against the sky with the
lighthouse behind it; the far buoy with the island and the light beyond; the moorings with the pier
and the village; home, the float with the three seaplanes at their moorings, the beach and the
mountain (the dolphin a pale shape in the shallow water there); the village beach; the mouth of the
bay; the western water into the low sun; the point by moonlight under the lighthouse. Under the
water: the meadow with three manatees and the seagrass, the kelp wall's fronds, the blue of the
bowl and of the colonnade. Drops run on the lens as it comes up (Tidewater's own). **What looks
wrong or thin:** from above, the dolphin is usually not seen (it is a metre down and the sea
reflects the sky); the bowl and the colonnade under water are plain blue with the place itself
below the picture (08's tip of the lens down would help there and is not built).

**Looked at, the original island** (the 37 stills of `verb-b56b6afa-views-legacy-01`, as four sheets
cut from them: `sheets/views-legacy-*.jpg` in the run folder of 2026-12-25): the moorings with the
pier, the village and three mooring buoys; the far buoy, red, with the island and Luma's light
beyond; the sea stack whole against the sky with the lighthouse behind it; home, with the three
seaplanes at the float, the beach and the mountain; the village beach; the mouth of the bay with the
island across it; the western water into a low sun; the point by night under the stars with the
lighthouse lit. Before the beat every one of those eight is the chase camera under the water behind
the dolphin (the far buoy's is its green hull and chain from below). Under the water: the meadow
with the seagrass and a manatee either side of the dolphin; kelp at the edge of the wall's picture
and a second dolphin; plain blue at the bowl and at the colonnade. The four "if the eye rose here
instead" pictures show what those places would get: the pier and village, open sea, the island, open
sea. The same thin places as in the Moanara Isles: from above the dolphin is seldom seen, and the
bowl and the colonnade under water are blue with the place itself below the picture.

**Played, a whole outing** (`verb-frame.mjs outing`: the default interface, launched by Today's own
button, swum along the light by the keyboard to its end, recorded at the run's own speed).

| Run | Build | Result |
|---|---|---|
| `verb-71eb5bfd-outing-stack-moanara-01` (`?menuHold&finish=place:stack&events=porpoise-sprint,deep-hold`) | A + 02 + 07 + 01 `3407addc` and 07's six trial-only lines | **PASS 8 of 8.** 473 s of a planned 490; ended by the game, once, by arriving at the sea stack 2 degrees off its view. The eye began to rise 4.2 s and 23 m before the end, was up in 2 s; at the ending it turned to the view and was held 2.0 to 2.3 m over the water with the dolphin held in place by the menu's hold; Astra's results came 4.25 s after the ending; 02's own record of that ending reads the camera 2.2 m above the water. `deep-hold` (8.6 s) and `porpoise-sprint` (175 m, 200 m) were offered and run by the real director |
| `verb-b56b6afa-outings-01` / `outing-meadow-moanara` (`?menuHold&finish=place:meadow`) | the final build: A + 02 + 07 + 08 + 19 + 01 `bc865e0a` and 07's six trial-only lines | **Not shown: the script gave up.** Its verdict is FAIL at "the game ends the outing itself": after nine minutes, which was the script's own limit, the outing had 78 s left on its clock and the dolphin was on the way home to the meadow (the plan that ends there is longer than the 490 s of the one that ended at the stack). No ending was seen; nothing is known from it about an ending at the meadow in a whole outing. The limit is thirteen minutes now (`85d77c39`). Not played again on 2026-12-25 |
| `verb-b56b6afa-outings-01` / `outing-moorings-legacy` (the original island; `?menuHold&world=legacy&finish=place:moorings&events=breach-line,porpoise-sprint`) | the same | **PASS 9 of 9.** 494 s of a planned 520; ended by the game, once, by arriving at the mooring field 11 degrees off its view. The eye began to rise 4.2 s before the end, was up within two seconds (2.4 m over the water), turned to the view (0.1 degree off it) and held; Astra's results came 4.24 s after the ending; when they were put away the eye was the chase camera again in 1.2 s, exactly, with Today holding the bay and the dolphin where it was (0 m). 02's record of that ending reads the camera 2.1 m above the water. The director offered and ran **`porpoise-sprint` twice (200 m, 200 m) and `breach-line` (0.9 m: the leap a keyboard makes from a held Space, with no surge built)**, each to its end with its number and unit. The first Space of the visit was held from the launch: 1.85 m/s at the first look, 5.0 m/s a second later |

**The first and the last thirty seconds of that outing** (looked at: `sheet-first-30s.jpg`,
`sheet-last-30s.jpg`, `sheet-ending-beat.jpg`, twelve frames each, and the three clips cut from
the recording). First: Today's button, the dolphin under way at 18 km/h on the dial, the chase
camera behind it under the water as it has always been, Luma's light leading, "Easy water first.
Follow Luma out.", then 07's "The float · 60 m is behind you". Last: the way home under water
toward the label "the sea stack", the countdown ring at ten seconds, the eye out of the water with
the stack ahead, "0:00", the arrival's card, the view held, then "Today's swim" over the same view.
The recording is 486 s at about ten pictures a second (the box's card is shared): it is the run's
own speed, and it is not a frame rate.

**The same on the original island, on the final build** (`outing-moorings-legacy`; looked at:
`sheet-first-30s.jpg`, `sheet-last-30s.jpg`, `sheet-ending-beat.jpg` and two stills). First: the
dolphin from 3.6 to 18 km/h on the dial in two seconds, the chase camera behind it under the water,
Luma's light ahead, "Easy water first. Follow Luma out.", "The float · 60 m is behind you" counting
up to 140 m, and the interface's own "Swim to the float to board a craft". Last: the kelp wall and
the wreck named in passing, the way home toward the label "the mooring field" over a shallow bright
sea bed (the chase camera rides at the surface there: 0.1 m under), then the eye out of the water
with the pier, the village and the mountain ahead and the mooring buoys round the dolphin, the
countdown ring, the arrival's card "The mooring field", the view held, and "Today's swim" over the
same view. The dolphin is a small dark shape in the lifted picture. During the Breach line the
picture is the play page with Astra's own leap trace ("0.54 m") and nothing that names the event
(`stills/02-event-breach-line.jpg`): 07's, as in 0.5.

### 0.5 Requests answered

- **07, a sea trial that can be called off.** `arcade.verb.cancelTrial()`: true if one was running.
  The trial is dropped with nothing learned (the calibration in use was never replaced by the
  trial's: that happens only at its last step), `trial:cancel { step }` is published, and a trial the
  player has called off is not sprung on them again in the same visit; `recalibrate()` starts one
  when they ask, and a framing that has still never been measured is offered its trial again on the
  next visit. Played in the page in both worlds (`verb-edf212be-hold-*`): `recalibrate()` → a trial at `lean-a`; `cancelTrial()` → true, no trial, one `trial:cancel`, the calibration the same; with none running, false. Those runs were of the commit before "not sprung again". On the final code (`verb-7818205f-keys-hold-01`, both worlds): the same, and after the call `trialDue` is false and stays false (the trial is not sprung again in the visit).
- **19, the trial's last step boards a craft** (2026-12-20 07:47). With a craft on offer the trial
  does not ask for both arms up: it ends there with what it has measured (`SeaTrial.finish()`, which
  was there for this). Held by two checks in `calibration.ts`. **Not played in a page.** What is not
  mine and is still open: the fleet boards during a trial; and the trial's swim, which the player
  steers, still runs toward the float in the Moanara world.
- **19, a leap that lands in water too shallow to swim in** (2026-12-20 04:07). Not changed. In the
  build a player gets, 19's own path is the one that runs (`landInWater()` on the deep layer, on by
  default) and brings the landing back to water. The parent's landing is reached only with
  `?deep=off`, which is there to compare with; changing it there would change what it compares
  with. If the deep layer is ever left out of a build, this comes back and should then be fixed in
  the verb's path.
- **07, nothing of the game done behind a card that holds the bay** (2026-12-20 08:08). For the
  dolphin that is the hold of 0.3.
- **08, "the first Space of a visit, held, is one kick and a drift"** (2026-12-25 12:58). Not the
  verb. With Space held the swim controls give `swim: 1` every frame and the simulation thrusts
  toward the cruise, which the verb never sets under 5 m/s; one kick and then a third of a metre a
  second is what no key held looks like. In my own recorded outing the first Space of the visit was
  held from the first second and the dolphin made 3.7 m in that second and about 5 m in each after
  it. Read in the source, and not played: 07's `ui/astra-ui/host.ts` moves a key that arrives in the
  page's own document into Astra's frame; the focus going there is a blur of the page's window, and
  the swim controls forget every held key on a blur. A script's held key sends no second key-down
  and crawls; a real keyboard's repeat should rescue a person in about half a second. Nobody has
  pressed a real key to check that. Nothing of the verb was changed.
- **06, the swimmer's listener** (2026-12-25 12:10). The chase camera's depth is part of the
  framings Lekan's decision 7 keeps, so nothing changes in the rig; if a swimmer is to hear the
  birds it is the host's line about the dolphin's depth. One thing for 06 that is new with this
  branch: at an ending above the water the listener leaves the water about four seconds before the
  ending and stays out through the results, while David's ending line is said. Not measured.

### 0.6 K010: the spin, the swell bonus, the keyboard's breach, the waterline shot

None of the four had ever been played by a policy of its own (section 6 of 2026-12-09 had them in
Node and the shot in stills). Three were written: `verb-frame.mjs keys` (the keyboard, with real
keys, in the default interface, recorded), `verb-air` (a reference body: six top-tier leaps, the
second and the fourth spun by a hard lean on the way up; for each leap the speed it left the water
with against the speed the burst asked for, which is the swell bonus; the turns; the entry; the cut,
the picture while in the air, the view coming back) and `verb-keys` (the keyboard through the lab's
persona; not needed once `keys` existed, and not run).

**The keyboard's breach and the waterline shot, played** (`verb-7818205f-keys-hold-01` /
`keys-moanara`: the final code, candidate A + 01 `bc865e0a`; the Moanara Isles; Astra's interface,
launched by Today's own button; Space tapped to the second tier, C held to dive and wind the coil,
let go to burst; three leaps; recorded). Synthetic: a script pressing real keys. **PASS 9 of 9.**

| Leap | Dive and burst | Height, entry | The cut to the waterline | While in the air | The view back |
|---|---|---|---|---|---|
| 1 | "dive:start" while C was held; burst at tier 2, coil 1; out of the water 0.91 s after C was let go | 3.53 m, clean | made | the lens above the water at 19 of 19 looks; by the game's own count 39 airborne frames, all with the dolphin on the screen, none with the lens under | the chase camera 0.78 s after the entry; exactly the chase rig's pose 2.5 s after it |
| 2 | the same; 0.91 s | 3.85 m, clean | made | 23 of 23 looks; 46 frames, all on the screen | 0.73 s; exact |
| 3 | the same; 0.89 s | 3.53 m, clean (the screen says "chain 2") | made | 26 of 26 looks; 51 frames, all on the screen | 0.78 s; exact |

**Looked at** (`keys-moanara/sheet-leap-1.jpg`, `-2`, `-3`: sixteen frames of each leap from the
recording, and `clip-leap-2.mp4`): the chase view under water with Astra's hint "Release to burst"
and its button reading "Burst"; the cut to a lens at the waterline with water running off it; the
dolphin coming out in a burst of white water and then whole in the air against the coast and the
sky; the game's own label ("3.5 m · clean", "3.9 m · clean", "3.5 m · chain 2"); a white splash where
it went back in; the chase view under water again. The third leap is into the sun and the dolphin is
a dark shape against the glare. **The splash on re-entry is there and is small in the picture:**
whether it reads is for a person (`HUMAN_TEST_ADDITIONS.md`). The recording is 45.9 s at about ten
pictures a second (the box's card is shared): the run's own speed, not a frame rate.

**Seen in those frames, and not the verb's:** Astra's own leap trace (07's `ui/approved/leap.ts`)
is labelled with a height it measures for itself and the kick tier left at the landing: "Ripple ·
3.19 m" beside the game's "3.5 m · clean", "3.93 m" beside "3.9 m", "3.90 m" beside "3.5 m · chain
2". Two heights for one leap on one screen. Written to 07 (`REQUESTS.md`, 2026-12-25).

**Low motion.** The waterline shot has no second form for a player who asks for less motion, and
nothing in it reads the system's setting: it is a cut to a lens that does not pan, zoom or roll and
moves only with the water under it, and a cut back; that was so on 2026-12-09 and is unchanged
(`test/arcade/verb/loop.ts`: the horizon level in every airborne frame). The ending beat does read
the setting (0.4). Whether a cut is welcome to someone sensitive to motion is for a person.

**The spin and the swell bonus, by a body** (`verb-7818205f-air-moanara-01`, `verb-air`, captured):
the final code, candidate A + 01 `bc865e0a`; the Moanara Isles; a reference body through the real
body-input chain; `trial=skip&assist=standard`. Synthetic. **The script's own verdict is FAIL ("a
spun leap counted no turn"), and the fault is the script's: it read a leap's turns at the top of
the leap, where a spin begun on the way up is not yet finished.** What the run's own record shows
(`run.json`, and the per-frame record kept on the box in `runs/verb-7818205f-air-moanara-01/samples.json`):

| Leap | Burst | Left the water at | Swell bonus | Height | Roll while in the air | Turns the game counted at the entry | Entry | In the air | View back |
|---|---|---|---|---|---|---|---|---|---|
| 1 | tier 3, coil 1, power 1.006 | 9.051 m/s (asked 9.051) | 0 % | 5.03 m | 0.0 rad | 0 | clean | 57 of 57 frames on the screen, the lens above the water | 0.80 s |
| 2, **spun** (a lean of 22 degrees held from leaving the water to the top) | tier 3, power 0.994 | 8.950 (8.950) | 0 % | 4.92 m | to 8.98 rad (1.43 turns) while the lean came off, back to **-6.283: one whole turn** before the water | **1** (score 5.41 = 4.92 × 1.1) | clean | 60 of 60 | 0.77 s |
| 3 | tier 3, power 0.987 | 9.322 (8.879) | **5.0 %** | 5.42 m | 0.0 | 0 | clean | 59 of 59 | 0.80 s |
| 4, **spun** the other way | tier 3, power 0.966 | 8.696 (8.696) | 0 % | 4.67 m | to 8.63 rad, back to **+6.283** | **1** (score 5.13) | clean | 59 of 59 | 0.77 s |
| 5 | tier 3, power 0.946 | 8.510 (8.510) | 0 % | 4.42 m | 0.0 | 0 | clean | 57 of 57 | 0.77 s |
| 6 | tier 3, power 0.947 | 8.589 (8.521) | 0.79 % | 4.49 m | 0.0 | 0 | clean | 55 of 55 | 0.80 s |

So, by a body in the default game: **a lean on the way up spins the dolphin once about its length
and it goes in clean, and a leap that is not leaned does not turn at all; the swell bonus is there
(one leap of six left the water on a rising sea and got the whole five per cent: 9.32 m/s and
5.42 m, where the leap before it left at 8.95 m/s and reached 4.92 m; one got 0.79 %; four none); the cut to the waterline was made for all six; the dolphin
was on the screen with the lens above the water in every airborne frame; the view was the chase
view again 0.77 to 0.80 s after each entry.** At the top of each spun leap the roll was about 5.4
rad, which is why `air:apex { spins }` said 0 there: that event's count is the turns finished by
the top, and the leap's own count is made at the entry. One thing a person may see and nobody has
judged: when the lean comes off a third of a turn past a whole one, the dolphin rolls BACK that
third to the whole turn (the nearest), not on to the next.

**Its recording shows no bay** (looked at: `contact.jpg`): Astra's dial and leap trace over black.
`play.mjs --capture` on the box does not give Astra's surface the lab's frame mirror (04,
`DECISIONS.md` 2026-12-25 11:31, item 10). No picture is cited from it. The script is corrected
(`800e83b5`: the turns at the entry, the mirror given to Astra's surface, a note at the top of each
leap) and is played again, captured, as the first of `verb-7818205f-pack-01`: **PASS.** Six top-tier leaps (4.29 to 5.10 m), all clean; the two leaned ones **1 turn each at the
entry (0 at the top)**, scored 5.18 and 5.21 for 4.71 and 4.73 m, the four others no turn; swell
bonus 0, 0, 3.04, 0, 0, 0 %; the cut made for six of six; 57 to 62 airborne frames each, all with
the dolphin on the screen and the lens above the water; the view back 0.73 to 0.80 s after each
entry. The lab's own timings in that run: a squat to the dive's cue 87 ms (median of six), a stand
to the burst's cue 126 ms, a stand to the dolphin in the air 0.98 s; and one warning sign of the
lab's: a squat to the dolphin 0.25 m deeper, 641 ms at the median against its limit of 600 (a
captured run, at eleven pictures a second).

**Looked at** (`verb-7818205f-pack-01/verb-air/contact.jpg`, and two sheets of sixteen frames cut on
the box from its film, `sheet-01-leap-2-spun.jpg` and `sheet-01-leap-4-spun.jpg`): with the mirror
given to Astra's surface the bay is in the picture. Each leap is seen from the waterline, into a
low sun: the burst of white water, the dolphin whole in the air against the headland, level at the
top, nose down, "4.7 m · clean", a white splash where it goes in. In the spun leaps its outline
changes from frame to frame on the way up (edge on, then a broad dark shape, then level): it is
rolling; **the turn is not easy to read in frames this small and against the sun, and a person
should watch the film** (it stays on the box: `~/tidewater-store/work/09-lab-r2/runs/verb-7818205f-pack-01/verb-air/video.mp4`).
Astra's own arc is labelled "Swell · 5.00 m" beside the game's "4.7 m" (07's, as above).

**Held in Node, as on 2026-12-09, and passing in the trial of candidate A in both worlds:**
`test/arcade/verb/sim.ts` (a spin that finishes its turn), `core.ts` (the swell bonus and the
keyboard's path), `loop.ts` (every airborne frame of every breach shot in frame, the lens above the
water, the horizon level).

### 0.7 K014: the timed porpoise passage and the distance sprint

**What the first design said.** `design/GAME_DESIGN.md`, the table of events: "Porpoise sprint ·
Dolphin · Porpoises a named passage against the clock · Seconds, against a ghost."

**What was built** (`src/arcade/events/verb/cards.ts`, 2026-12-06, commit `deb3b76b`): metres
covered in the event's own time (25 to 40 s), more is better; the mark is against the player's own
par through the director's `markFor`, or against metres a second without it.

**Was it a deliberate substitution? No decision was written down.** The prompt for 01 asked for
"three events … each has one plain number" and named no unit. The commit, the record's section 3
(where every departure from the specification is listed) and `DECISIONS.md` say nothing of the
unit. What can be said from the code is how it came about: an event card is given a length of time
and no course (`EventCard.seconds`, `needs.room`), there was no director and no named passage to
porpoise when the card was written, and 02's own stand-in for the same id did build the timed form
(a 150 m straight to a gate, seconds, fewer is better) and stands down when 01's card is
registered. So the game has shipped the distance form since 2026-12-09, by default and not by
decision.

**What the game has now, and why nothing was changed.**

- The event: `porpoise-sprint`, **metres in a fixed time**, more is better. Kept exactly as shipped.
- The timed, named, ghosted thing the design described exists as 02's **passages**
  (`play/Passages.ts`, `passages.module.ts`): a named stretch between two places, **seconds**, fewer
  is better, with the player's best run and an authored rival swimming it as ghosts, and a record of
  its own per course and body. Porpoising is how a passage time is beaten.
- The two units are separate things on separate records (`event:porpoise-sprint` in metres;
  `swim:<passage>` in seconds). Nothing shows one as the other.
- The brief for this sitting says to "check the latest brief before adding an optional fixed-course
  time comparison" and to resolve the rule and the scoring together "only if authorized by the
  brief". Nothing in it, or in Lekan's answers of 2026-12-25, authorizes a second form of the event.
  None was added.

**For Lekan** (`LEKAN.md`): whether the distance sprint stands as the event (recommended: yes, with
the passages as the timed form), or the event should become the design's timed course.

### 0.8 A result for every listed ID

The definitions themselves are byte for byte what they were at the audited snapshot `cd3e34e7`:
`verb/tuning.ts`, `verb/core.ts`, `verb/calibration.ts`, `dolphin/sim.ts`, `input/swimControls.ts`,
`events/verb/cards.ts` and `tools/playtest/tests/golden-signals.json` have no difference from it
(`git diff cd3e34e7 HEAD`). What changed in the game today is `verb/module.ts` (the hold, the
trial's call-off and its guard beside a craft: all off or inert by default), one line of
`play/breach.module.ts`, additions to `cameraRig.ts`, and the two new files of the ending beat.

| ID | Result | Revision played | Route | Evidence, and its kind |
|---|---|---|---|---|
| K010 (verify) | **Verified; no defect of the game found.** The keyboard's breach, the waterline shot and the view's recovery: played and recorded. The aerial spin and the swell bonus: played by a body, in figures; no picture of the spin (that film shows no bay). Low motion: the shot has no second form and never had (0.6). The splash: in the frames, small; a person says whether it reads. Two faults found were my scripts' (the turns read at the top of a leap; a recorder that does not show the bay under Astra) | `7818205f` = candidate A `65368d37` + 01 `bc865e0a` | The default game, the Moanara Isles. Keyboard: Astra's interface, Today's Swim button, Space and C. Body: the lab's reference body through the real body-input chain, `trial=skip&assist=standard` | Synthetic: `verb-7818205f-keys-hold-01/keys-moanara` (9 of 9; three sheets and a clip, looked at); `verb-7818205f-air-moanara-01` (the script's verdict FAIL by its own fault; the figures from `run.json` and the per-frame record). Source and Node for low motion. Not played: the original island (the verb's air does not read the world); a person |
| K014 (partial) | Reconciled in words (0.7): the distance sprint is the shipped event and is kept; the timed, named, ghosted form exists as 02's passages; the two units are on separate records; nothing was added, because nothing authorizes it. One decision with Lekan | `bc865e0a` | source; the sprint under the real director in a recorded outing | Source. Synthetic: `verb-71eb5bfd-outing-stack-moanara-01` (175 m and 200 m in two sprints by keys, which cannot skip) |
| K006 (keep): rhythmic kicks, three surge tiers, decay, speed differences | Intact. Definitions unchanged. In the page today: the second tier reached by tapping Space (the keyboard run), the third by a body kicking at 1.2 a second before each of six leaps (the body run) | `7818205f` | as K010 | Source (no difference from `cd3e34e7`). Node: the verb's 355 checks in the trial of candidate A in both worlds, 548 on the branch at the tip on the box. Synthetic in the page: the two K010 runs. `verb-probe` in the pack below: PASS (leaps of 0.77 m from tier 0, 1.38 m from tier 1 at a power of 0.86, and 5.01, 5.39, 4.65 m from the top tier; tier 2's are the keyboard's 3.5 m and `verb-flat`'s 3.5 m) |
| K007 (keep): coil on a squat, breach by standing quickly, a shallow squat viable | Intact. In the page today: six leaps by a squat of 1.7 s and a stand (coil 1, power 0.95 to 1.01, top tier, 4.4 to 5.4 m); at the keyboard C held and let go (out of the water 0.9 s after) | `7818205f` | as K010 | Source; Node (as K006, with the offline play of every persona, the lazy one among them); synthetic in the page: the two K010 runs. `verb-probe`: PASS (every dive cue within 89 ms of the squat, the dolphin out of the water 0.93 to 1.11 s after the stand). `verb-first-breach`: PASS (a newcomer under the Full assist, squat depth 0.3: three clean leaps of 1.34 to 1.77 m, the first 33.7 s after the standing start: the shallow squat is viable) |
| K008 (keep): clean and flat landings told apart, chained leaps, low porpoising faster than cruise | Clean and flat landings told apart, and porpoising faster than cruise: intact, played. **A chain of three: NOT shown in the default game today: the player who chains was paused by the interface at the end of the sea trial** (below) | `7818205f` | as K010 | Source; Node; synthetic: the two K010 runs. `verb-flat`: PASS (two flat entries, 3.50 and 3.46 m, judged flat). `verb-skip`: PASS (16 skips; 10.5 m/s against 6.18 m/s swimming at the same tier). `verb-chaser`: **FAIL, longest chain 0, no leap at all: paused** (below). A control with the interface before Astra is queued (`verb-7818205f-pack-uilegacy-01`) |
| K011 (keep): full body, waist-up and seated play, separate calibration, a sea trial, three assists | Full body under the Standard and the Full assist, and the sea trial's eight steps by a standing and by a waist-up player: intact, played. **Waist-up play after the trial: NOT shown in the default game today: that player too was paused by the interface at the trial's last step** (below). The Expert assist was not played | `7818205f` | as K010; the trial in both worlds | Source; Node (`calibration.ts`, `hold.ts`, the personas); synthetic: `verb-7818205f-keys-hold-01/hold-moanara`, `hold-legacy`. `verb-first-breach`: PASS (the Full assist; the trial's eight steps in 35.4 s). `verb-seated`: the trial's eight steps in 28 s, the calibration taken as `waist` (fold 0.477, reach), then **FAIL, 0 leaps: paused** (below). The same control is queued |
| K013 (keep): Breach line, Deep hold and Porpoise sprint through the real director | Deep hold and Porpoise sprint: offered, accepted and ended by the real director in a whole outing by keys (8.6 s; 175 m, 200 m). Breach line under the director: offered, accepted and ended by the real director in a whole outing on the original island on the final build (0.9 m at a keyboard with no surge built; the sprint twice, 200 m each): `verb-b56b6afa-outings-01/outing-moorings-legacy`, 9 of 9 | `71eb5bfd` = A + 02 `ad7a6fc1` + 07 `59b3ad1b` + 01 `3407addc` (the verb's events are unchanged since) | The default game, Moanara; Today's Swim button; `?events=porpoise-sprint,deep-hold` | Synthetic: `verb-71eb5bfd-outing-stack-moanara-01` (8 of 8). Source: `events/verb/cards.ts` unchanged |

**The kept items replayed in the default game** (`verb-7818205f-pack-01`: candidate A + 01
`bc865e0a`, the Moanara Isles, Astra's interface; seven body policies one after the other under one
play slot, by `verb-pack.mjs`; each one's own record in `01-verb/.local/box/verb-7818205f-pack-01/<policy>/`).
Synthetic.

| Policy | Verdict | What it showed |
|---|---|---|
| `verb-air` (captured) | PASS | 0.6 |
| `verb-probe` (`trial=skip`) | PASS | a leap from tier 0 (0.77 m), tier 1 (1.38 m) and three from the top tier (5.01, 5.39, 4.65 m); dive cue 49 to 89 ms after the squat; out of the water 0.93 to 1.11 s after the stand; all clean |
| `verb-skip` (`trial=skip`) | PASS | 16 skips; 10.5 m/s skipping against 6.18 m/s swimming |
| `verb-first-breach` (a newcomer, the Full assist) | PASS | the sea trial's eight steps in 35.4 s; first breach 33.7 s after the standing start; three clean leaps, 1.34 to 1.77 m, from a squat of 0.3 |
| `verb-flat` (`trial=skip`) | PASS | two leaps from the second tier by a player who crouches in the air: 3.50 and 3.46 m, both judged flat |
| `verb-chaser` (a new profile, the Standard assist) | **FAIL: longest chain 0** | the trial's eight steps in 24.6 s; then no leap in 160 s: **paused** |
| `verb-seated` (waist-up) | **FAIL: 0 leaps** | the trial's eight steps in 28 s, calibration `waist`; then no leap in 155 s: **paused** |

**Found by that replay: in the default interface both arms up for a second pauses the game, and
the sea trial asks for both arms up.** In both failed runs the kernel's card becomes `menu` one to
one and a half seconds after the trial's last step ("Both arms up, then down") begins, with the
player's arms up (the chaser's for 1.57 s from 24.9 s, the card at 26.4 s; the seated player's for
1.83 s from 28.0 s, the card at 29.4 s), the dolphin in the air, and the card never closes. Read in
07's code, the same in candidate A and in 07's newer tip: in Astra both arms raised and held for
1.1 s pauses, and 0.9 s more resumes (`ui/astra-ui/game.ts` `hold()`; `host.ts`), except beside a
craft, where the gesture is the fleet's (19's finding of 2026-12-20 is the other face of it). The
newcomer, whose arms never passed 0.6, was not paused. The test players' later raises, at each
stand, were 0.8 s: too short to pause, and just too short to resume. **This is not a change of
today and not in the verb's files:** the trial's arms step and the reach of a burst are as they
were on 2026-12-09, when these two policies passed under the interface of that day; the gesture
came with Astra. Nothing of the verb's can cure it without giving the arms up. Written to 07 and
10 with the one condition that would (`REQUESTS.md`, 01, 2026-12-25 16:51) and put to Lekan
(`LEKAN.md`, 01, 16:52). The page's name ("Paused") is from the code: those two runs were not
filmed.

### 0.9 The golden tapes and the digests

- The landmark tapes (`/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes`) were read by
  the golden-signal check and by nothing else of mine; no file there is newer than this sitting,
  and a fingerprint of their names, sizes and times taken before, after the first sitting and
  again at 15:37 EST in the second is the same (`0cc38829792d93f6`).
- `tools/playtest/tests/golden-signals.json` is byte for byte Keel's and candidate A's.
- Golden signals 23 of 23 on the branch and in the trial (the Mac, before 11:49); on the box, at
  the tip, 18 of 18 streams byte for byte (the five landmark tapes are on the Mac only). The default simulation's replay digest
  (held in `test/arcade/verb/sim.ts`) is the Keel tag's. The chase camera's digest (0.2) is the one
  made on `cd3e34e7`.
- The replay digest as the PAGE computes it (the host's own `runScript`: a fresh simulation over the world's real sea bed) is the same before and after a hold, a called-off trial and an outing's start in each world: `73500578` in the Moanara Isles, `a30492c1` on the original island (trial of candidate A with this branch). The hold's replay on the final code read the same two digests (`verb-7818205f-keys-hold-01`). Between candidate A and that trial `dolphin/sim.ts`, `dolphin/dolphinPlayer.ts`, `DolphinApp.js`, the world's data and `input/` have no difference (`git diff 65368d37 7818205f`), so the page's digest cannot differ by anything of this branch. The same script on candidate A's own page, to see it: *(waiting for a play slot when this was written, 2026-12-25 16:05 EST: `verb-A65368d37-digest-both-01`; its record, when it exists, is `01-verb/.local/box/verb-A65368d37-digest-both-01/`)*

### 0.10 Thresholds that are uncertain, for prompt 11

Every one of these is a number nobody has judged with a body in front of a camera.

| Number | Where | Why it is uncertain |
|---|---|---|
| `ENDING.HOLD_S` 2.4 s (and `HOLD_MAX_S` 4.4) | `verb/ending.ts` | How long a view is worth before the results. Chosen, not measured. Lekan judges it in First Light |
| `ENDING.APPROACH_M` 24 m | `verb/ending.ts` | Whether the eye leaving the water while the player still steers is welcome or a surprise. A value of 0 would leave the whole beat to the ending |
| `ENDING_CAM.EYE_ABOVE` 2.0, `DIST` 6.8, `AIM_ABOVE` 1.2 | `cameraRig.ts` | The framing: looked at in stills at twelve places a world, by me only |
| `ENDING_CAM.MAX_TURN` 1.3 rad | `cameraRig.ts` | Past it the view is not faced at all. Between about 0.6 and 1.3 the turn is a long sweep |
| `ENDING_CAM.RISE_S` 1.8 (2.7 with less motion) | `cameraRig.ts` | Comfort. Nobody with a sensitivity to camera motion has seen it |
| `VERB.SWELL_BONUS` 0.05, `SWELL_RISE_MPS` 0.45 | `verb/tuning.ts` | Whether anyone can tell a twentieth of the speed. In six top-tier leaps by a body the bonus was 0, 0, 5.0, 0, 0 and 0.79 %: one leap in six caught a rising sea; the full bonus was 9.32 m/s and 5.42 m where the leap before left at 8.95 m/s and reached 4.92 m. A number for 11 to make felt or take out |
| `VERB.SPIN_LEAN` 0.6 | `verb/tuning.ts` | A synthetic body's lean of 22 degrees turns the dolphin; whether a person's lean in the air reaches 0.6 of their own range, and whether they mean it when it does, is not known |
| `VERB_SIM.LAUNCH_RISE_S` 0.85, the cue and coil times, every detector threshold in `defaultLegs()` | as section 5 | As section 6 said on 2026-12-09: tuned on a synthetic body. Nothing new is known |
| `EVENTS.SPRINT_MARKS`, `SPRINT_BAND` | `events/verb/cards.ts` | The sprint's marks are metres a second for a body that can skip; a keyboard cannot skip at all (K014, 0.7) |

### 0.11 What failed, was skipped or could not be made

- **Failed, and it is the game as it is put together:** `verb-chaser` and `verb-seated` in the
  default interface: paused by Astra's both-arms-up gesture at the sea trial's last step (0.8).
  Not the verb's code and not a change of today; not cured here.
- **Failed, by the script and not the game:** `verb-7818205f-air-moanara-01` (verdict FAIL: the
  script read a leap's turns at the top; the run's own record shows one whole turn and a count of
  one at each spun leap's entry: 0.6). `verb-b56b6afa-outings-01` / `outing-meadow-moanara` (verdict
  FAIL: the script gave up at its nine-minute limit with 78 s left on the outing's clock: 0.4).
  Earlier in the day: one check of `hold` in the two armed runs of `edf212be` (0.3). Each script is
  corrected on the branch.
- **No picture:** the aerial spin (the body run's film is Astra's interface over a black bay:
  `play.mjs --capture` on the box does not give Astra's surface the frame mirror).
- **Not played:** a person; Safari; a body under a menu (the hold was played by keyboard; a body's
  signals behind a menu are held in Node only); the sea trial beside a craft; Escape during the
  results' wait; an ending at an under-water view in a whole outing (the meadow: given up by the
  script); 09's `lab-pause` and `lab-frame today` against the hold; a real key held as the first
  key of a visit (0.5).
- **Refused or skipped by a limit:** nothing was refused. The whole stage was stopped at 13:29 EST
  when the Mac's disk fell under 3 GiB free; the runs of this lane that had not started then were
  played, or queued again, from 15:23.
- **Made on the box, by the orchestrating session's `box-trial.sh`, from 15:33:** two trials
  (`01-verb-trial-tip-20261225`; `01-verb-trial-A-02-07-08-19-01tip-20261225` at `47ddbbdf`).
  `tools/arcade/check.sh` passes in both (548 arcade checks at the tip; 4,424 in 129 files in the
  default world with candidate A and the newest tips of 07, 08, 19 and 02).

## 1. What was built, and where

| Part | Where | In one line |
|---|---|---|
| The burst signal | `packages/body-input/src/legs.ts` (new); a few lines in `pipeline.ts`, `types.ts`, `index.ts` (frozen: commit `35466e2`, `kernel(request):`) | The `legs` block (`crouchRate`, `squatDepth`, `burst`, `hops`) and `swim.quality`, relative to the player's own calibration. Opt-in: `cfg.legs.on` |
| The launch, the air, the entry, the skip, the dive's floor | `src/dolphin/sim.ts`: `setVerb`, `launch`, `hop`, `boostLaunch`, `setVerbCruise`; constants `VERB_SIM` | Opt-in. Off (the default), the replay digest is the Keel tag's |
| The breach camera, the skim view | `src/dolphin/cameraRig.ts`: `beginBreachShot`, `endBreachShot`, `diveClose`, `skimLift`, `levelInAir`; constants `BREACH_CAM` | Opt-in. A cut at the burst to a lens floating at the waterline beside the leap |
| The dive from the player's own squat (a forward tip of the trunk is part of the squat, not "nose down"); C on the keyboard | `src/input/swimControls.ts`: `setVerbModel` | Opt-in |
| The state machine | `src/arcade/verb/core.ts` | Surge, coil, burst, entries, chains, skips. Pure: no engine, no clock |
| Calibration, the sea trial, the framing | `src/arcade/verb/calibration.ts` | The object, the trial, the floors, following the player, `FramingWatch`. Pure |
| Every number | `src/arcade/verb/tuning.ts` | `VERB`, `ASSIST`, `FRAMING`, `FRAMING_WATCH`, `TRIAL` |
| The wiring | `src/arcade/verb/module.ts`, `events.ts`, `verb.flags.ts`; `src/arcade/body/BodyLayer.ts` (`setVerbConfig`, `framingSeen`) | Signals in, bus events out, the default interface slots, state for the harness, `arcade.verb` |
| Breach | `src/arcade/play/Breach.ts`, `breach.module.ts` | Played by squat and stand; a clean entry keeps the round open for a chain; still the game behind the Breach button; the old lean-back way still works |
| Three events | `src/arcade/events/verb/cards.ts`, `module.ts` | `breach-line`, `deep-hold`, `porpoise-sprint`: cards for 02's director, and a stand-in that runs one on request (`?event=<id>`) |
| The kick detector's off switch (03's request) | `packages/body-input/src/swim.ts`: `source: 'none'` (commit `86aafea`) | Aboard a craft a rower's trunk is not counted as kicking |
| Tests | `test/arcade/verb/{legs,sim,core,calibration,breach,events,loop}.ts`, `_loop.ts` | 281 checks in seven files |
| The verb played offline | `test/arcade/verb/_loop.ts` (`playOffline`) | A synthetic body through the game's own body layer, controls, simulation, verb and camera rig, driven by the browser's policies, with no browser. 100 game seconds take a fifth of a second |
| Policies | `tools/playtest/policies/verb-*.mjs` | Minimal personas and the shared player (`verb-personas.mjs`); thirteen policies |

## 2. The move, as built

1. **Rhythm.** Each counted kick carries a quality: its depth against the player's own kick, its
   steadiness, its cadence against the player's own. The surge `S` (0 to 3) gains 0.18, 0.13 or 0.10
   times the quality per kick depending on the tier it is in: about 6, 14 and 24 full kicks to
   ripple, swell and surge. A kick under quality 0.3 is a weak kick: it adds its little and does not
   keep the rhythm alive. When the rhythm stops `S` holds 1.5 s and falls 0.5 a second. A dive, a
   launch, the air and a skip hold it. The tier sets the cruising speed: 5, 6.5, 8, 9 m/s.
2. **Dive.** The squat is read from leg bend (the hips coming down toward the ankles) as a fraction
   of the player's own squat. Past 0.14 the squat-begins cue is published; past 0.35 the dolphin
   sinks (fully from 0.7) and the coil fills: 1.2 s at 70% depth or more, slower and to a lower cap
   for a shallower squat. Nothing is gained by holding longer, and the squat's own sink stops about
   six metres down. A squat tips the trunk forward (and waist-up the forward fold is the squat):
   while the player squats that lean is not also read as "nose down", so the dolphin sinks level.
   Leaning forward without a squat still points it down, as it always did.
3. **Burst.** The legs detector fires when a coiled squat's depth falls by 40% within 0.45 s of the
   stand starting, about 100 ms after a synthetic body begins to stand. Its power is the peak
   standing speed over the player's own, divided by the square root of the squat's depth, clamped
   0.5 to 1.2. The launch leaves the water with `V_MAX × tier factor × coil × power` of vertical
   speed (standing players: plus a tenth for both arms thrown up; plus up to a twentieth for a
   rising swell), capped at 9.8 m/s, which is 6.0 m.
4. **Launch.** The dolphin turns its nose 68° above the horizon at 7.5 rad/s and climbs so that any
   dive surfaces about 0.9 s after the burst, whatever the tier; the water boils where it will come
   out a moment before; then it leaves the water ballistic.
5. **Air.** Height counts up beside the dolphin and in the `number` slot. Above 5 m/s of exit speed
   the top is slowed by up to 42% (a breath: about a third of a second more). A lean past 0.6 spins
   the dolphin about its long axis at 7 rad/s; letting go finishes the turn it is in. The nose
   follows the arc only while the player is tall and still: form is lost by crouching (past 0.25 of
   the squat) or leaning.
6. **Entry.** Clean when the nose is within 25° of the line of fall and the roll within 0.6 rad of a
   whole turn; otherwise flat. Clean keeps 90% of the speed, costs one tier of surge, and the
   dolphin levels out within about a second (a shallow arc, a glide one to four metres down). Flat
   keeps 35%, throws a wall of spray, and takes the whole surge and the chain. Full assist forgives
   anything but a hard lean.
7. **Chains.** A burst within 8 s of a clean entry continues the chain. A link is a clean leap of
   1.2 m or more; a smaller clean leap changes nothing. Air in a chain is scored times 1 + 0.25 per
   link; a chain of three is a run.
8. **Porpoising.** At ripple or better and within 1.6 m of the surface, a quick dip of 30 to 50% of
   the squat that comes back within 0.95 s is a hop: the dolphin skips in a low arc (0.72 s, about
   0.25 m clear of the water) and gains 0.7 m/s, up to 2.5 m/s above its cruise and never beyond
   10.5 m/s, held while the skips keep coming. The chase eye holds 1.15 m above the water meanwhile.
9. **Framings.** Full body: as above. Waist-up and seated: the dive is the forward fold of the trunk
   (60° reads as 1.0), the burst is sitting tall fast or both arms thrown up while folded (there the
   reach is the release, not a bonus). Chosen from landmark visibility in the first second after the
   standing start, and followed if it changes for good: sitting down or standing up is believed
   after about a second, a change in what the camera sees after three and never during a squat.
   `?framing=` forces it. Each framing has its own calibration.
10. **Assists.** The simulation's own `full`, `standard`, `expert` (keys 1, 2, 3; `?assist=`). Full:
    soft entries, a 10 s chain window, a 2.2 s hold, the coil 25% faster, wider kick windows.
    Expert: a 6.5 s window, a 1.2 s hold, tighter kick windows, no float back to cruising depth. No
    assist changes what the top tier is worth.
11. **The sea trial.** On a new profile, after the standing start: lean one way, lean the other
    (3.2 s each), swim (13 s), squat and hold (measured raw), stand, squat again, stand (this one is
    played, and is the first breach), both arms up. Until the swim has measured the kick, every
    counted kick is worth at least 0.75, and the surge is held through the squats, so the first
    breach has the tier the swim earned. It always ends: a step not done within 9 s keeps the value
    it had. Values have floors. Afterwards each value moves toward the 80th percentile of what the
    player does, at most 12% an outing. `arcade.verb.holdTrial(true)` lets the director place it.
12. **At a keyboard** (the body is the instrument; this is for trying it at a desk): Space taps are
    kicks of middling quality, C held is the squat, letting go is a burst at the player's own speed.

## 3. Where it departs from the specification, and why

| The specification | What was built | Why |
|---|---|---|
| The squat is the `crouch` axis | Leg bend (hip to ankle), with the crouch axis as the fallback | A 0.25 torso-ripple kick reads 0.19 on raw crouch, a third of a squat, which is exactly a porpoising hop. On leg bend it reads 0.008 |
| Tier factors 0.35, 0.55, 0.75, 1.0 | 0.47, 0.67, 0.85, 1.0 | The first set gives 0.26, 1.2, 2.6 and 5.0 m: the dolphin leaves from 0.4 m under the mean. The second gives the specified 0.8, 2.0, 3.5, 5.0 m |
| Power = standing speed over calibrated | …divided by the square root of the squat's depth | "A shallow squat must work nearly as well as a deep one": at 60% depth, the same pace keeps 0.84 of the power instead of 0.64 |
| Stand to surface 1.0 to 1.4 s | 0.97 to 1.08 s standing, 1.15 s waist-up | `LAUNCH_RISE_S` 0.85. At 0.55 it was 0.72 s, at 0.7 it was 0.85 to 0.95 s. The synthetic body's burst fires 0.1 s after it starts to stand; a person's will be a little later. A person must say whether a second is right |
| Swell bonus up to 10% | Up to 5% of speed (about 10% of height) | 10% of speed was 21% of height, from luck |
| Height above the waterline | Above mean sea level | Against the local wave the same leap read 3.2 to 4.6 m |
| Weak kicks add in proportion | …and do not keep the rhythm alive | Otherwise 40 s of half-depth kicking reached ripple and went on climbing |
| Calibration from "two unhurried squats" | A hold, then "stand up, fast", twice | The burst is scored against the player's own FAST stand; an unhurried one would make every burst 1.2 |
| The trial's kicks are judged like any others | A floor of 0.75 until the swim step has measured the kick; the surge held through the trial's squats | Judged against the generic body, a newcomer's 13 s of kicking earned no tier and their first breach was 0.45 m. It is now 1.3 m |
| A chain is clean entries inside the window | …and each link is a leap of 1.2 m or more | A chain of eight was kept alive with 0.7 m hops; a novice could have done the same |
| The reach adds a tenth | Standing only. Waist-up and seated: no bonus | There the reach is the release; with the bonus they leapt 6.0 m against 5.0 standing |
| The squat sinks the dolphin as it always did | Its own sink eases out six metres down | In 11 m of open water a held squat went to the sea bed, and the leap from there lost its camera |
| A forward lean points the nose down (the host's control, kept) | Not while the player squats: the lean fades out as the squat reaches the dive's depth | Waist-up the fold is the squat, and a standing squat tips the trunk too. Read twice, the fold took the dolphin to 10 m in the bay's deep water (once to the sea bed) and the leap came 1.5 to 1.8 s after sitting tall. Found 2026-12-09 from the browser's timings; every standing persona had squatted with a plumb trunk |
| (not specified) | After a clean entry the nose comes level within about a second, in every assist | A clean entry at speed plunged about 9 m: the glide was spent coming back up |
| A skip is a low arc out of the water | …inside the swim phase, not the airborne one | The host throws a breach-sized splash on every change to "air": twice a second of it hid the dolphin |
| The breach line "is built from runs" | The number is the metres of air in the best chain (a lone leap is a chain of one) | Keeps Breach's plain number and rewards chaining |

The top of 6.0 m: IFAW gives 6 m as the height bottlenose dolphins leap in the wild; Guinness World
Records lists 7.92 m for trained animals.

## 4. Evidence

Under the four headings of `design/GAMEPLAY_VALIDATION.md`.

### 4.1 Mechanical correctness

`tools/arcade/check.sh` passes on the Mac and on the box (Linux, Node 22; the box has 18 of the 23
golden streams, the other five need the Mac's tapes): types; unit 101; controls 99; **arcade 474
checks in 18 files, of which the verb's are 281 in seven**; golden signals 23 of 23 byte-identical;
kick v2; local assets; flags (24); tools parse.

**Frame rate through a breach** (the prompt's target: no drop below 55 fps, on a run that is not
captured and has the machine to itself). Measured 2026-12-09 04:46 EST with the harness's
`--measure` (it waited for the other sessions' run to end and held new ones back; the report says
"machine quiet"): two top-tier leaps (5.3 and 4.95 m), 49 s, 2,946 frames at 1280×720 in headless
Chrome on the Mac M5. The slowest frame of the whole run was 16.8 ms (59.5 fps); none was under 55
fps; through each breach, from 1.5 s before the dolphin left the water to 2 s after it was back,
the slowest frame was 16.8 ms and no half second fell below 60. Report:
`evidence/round-3 …/report-measure-top-tier.md` in the record folder.

What the verb's own tests hold:

- **Off is off.** With `cfg.legs` absent or off the signal has no `legs` block and no
  `swim.quality` and is byte for byte the stream it was. With `setVerb` never called the swim
  simulation's replay digest over swim, kicks, a dive, a breach the old way, the shore, the brake
  and autopilot is the one computed from the Keel tag's `sim.ts` (held as a constant in
  `test/arcade/verb/sim.ts`). `?verb=off` constructs none of it.
- **The legs detector** (30 checks, through the real chain): a reference squat reads the whole
  calibrated depth; one fast stand is one burst, within 150 ms of the stand beginning; power
  follows standing speed, capped at 1.2; a slow stand is not a burst; a squat at 60% depth keeps
  over 0.8 of the power; a torso-ripple kick does not move the squat (0.015) and fires nothing; a
  half-depth kick is worth 13% of a full one; a sprint band shifts with `bandShift`; one hop per
  quick dip, none for the shallower knee-dip kick; waist-up fold and reach; nothing fires across a
  dropout or a hole in the frames; standing still with four times the usual jitter fires nothing.
- **The simulation's verb path** (46): apex by tier 0.78, 2.04, 3.50, 4.98 m; surface 0.5 to 1.1 s
  after the burst from 3, 4 and 5 m at every tier; the cap (5.96 m); a launch from the surface is a
  small one; clean and flat entries and what each keeps; the breath at the top; a spin that
  finishes its turn; full assist's soft entry; the old-way breach still judged; a hop inside the
  swim phase that adds speed, a run of hops faster than swimming and never past 10.5 m/s; cruise by
  tier; the float back to cruising depth; the dive's floor at six metres; the shallow arc after a
  clean entry in all three assists; byte-for-byte replay.
- **The state machine** (59): kicks to each tier; lazy kicks drain; the dive holds the surge; the
  cue on the very signal that shows the squat; the coil's fill, cap and decay; the launch speed by
  tier, coil and power; the reach; chains, the window by assist, a run, a flat entry; a link is a
  real leap; skips; what the simulation is told; the sea trial's hold and floor.
- **Calibration** (41): the trial's order and length; each value the body's own; floors; a player
  who does nothing; waist-up; storing and reading back; following the player at the 80th percentile
  within the limit; the framing watch.

### 4.2 Automated play

**Offline, by persona** (`test/arcade/verb/loop.ts`, 56 checks; the game's own body layer,
controls, simulation, verb and camera rig; the same policies as the browser; a clock that is a
counter, so nothing depends on the machine's load). These are the mechanical targets of
`CORE_GAMEPLAY_LOOP.md` section 8:

| Target | Result |
|---|---|
| Squat to first cue ≤ 150 ms | 100 ms (Regular, Lazy, Seated), 67 ms (Chaser), 133 ms (Newcomer) from the body beginning to move |
| Stand to surface 1.0 to 1.4 s | 0.97 to 1.08 s standing; 1.03 to 1.10 s Newcomer; 1.15 s waist-up |
| Apex by tier at calibrated full form | 0.79, 2.13 to 2.19, 3.65, 4.99 to 5.31 m (a rising swell adds up to a tenth) |
| Lazy: ripple at most, under 1.5 m | After the trial: tier 0 (surge 0.18), nothing left the water; 32 of 52 kicks called weak. Full assist |
| A half-depth kick under 15% | 13% (detector), under 15% (surge) |
| Newcomer's first breach under 90 s | 33.8 s after the standing start, inside the trial (35.4 s); 1.32 m; then 1.8 and 1.9 m |
| A chain of three by a skilled player; rare for a novice | Chaser: a chain of 8 (3.5, 3.4, then about 2 m each; kicking 5.2 s between). Newcomer trying the same: 9 leaps, longest chain 1 |
| Waist-up: the top tier, on the player's own scale | Framing found as `waist`; tier 3 leaps of 4.6 to 5.2 m (standing: 5.0 to 5.3) |
| Porpoising faster than swimming | 16 skips in 16 s; 10.5 m/s against 5.9 m/s swimming at the same tier |
| A flat entry costs the chain and the surge only | Two leaps of 3.4 and 3.7 m with a crouch in the air: both flat, chain 0, surge 0, both counted |
| The breach shot | Every airborne frame of every shot in every run above: the dolphin inside the frame, the lens above the water, the horizon level (for example 939 of 939 frames over the Chaser's eight leaps). At the top tier: the cut 0.88 s before the surface breaks; the dolphin leaves the water at 52% right of centre, tops out near the middle at 59% up, lands 41% left; horizon in the lower third; the dolphin 14% of the frame's width (22% for a ripple leap) |
| Deep water (14 m) | A held squat parks 5.8 to 6.8 m down; all eight leaps keep their shot; surface within 1.0 s. The waist-up player's fold parks at 6.6 m and surfaces in 1.15 to 1.17 s (before the dive fix: 12.8 m, 1.65 to 1.77 s). A standing player whose squat tips the trunk 25° forward (`verb-hinge`): 6.65 m, 1.00 to 1.03 s, five clean leaps (before: 12.8 m, 1.38 to 1.60 s) |
| An erratic player | Tracking lost mid-squat: nothing fires, the squat ends, and found again still squatting the stand is a full burst. Lost in the air: the entry is clean. Out of frame 3 s: a new standing start and play carries on. Never left diving |
| Replay | A run replays byte for byte on one machine |

What the offline loop leaves out: the page, Tidewater's renderer, the interface, sound, the frame
rate, the real camera, and a real person. Its glue mirrors `verb/module.ts`; if they ever disagree
the game is right.

**In the browser** (headless Chrome, WebGPU, 1280×720, `--inject`, the Mac M5). Three sets:

- **2026-12-06**, four sessions sharing the machine (load 15 to 254: not performance numbers):
  first breach 33 s; Regular four clean leaps of 3.2 to 3.7 m; Seated top tier, 5.7 m (before the
  reach change); 16 skips at 11.5 m/s (before the cap); two flat entries; `breach-line` 15.8 m of
  air in a chain (mark 3); `deep-hold` 9.9 s (mark 1); `porpoise-sprint` 393 m, 34 skips (mark 3).
- **2026-12-08 18:02 to 18:14**, captured, before the round-two fixes: probe 0.78, 1.46, 5.46,
  5.08 m with cue 96 to 103 ms and stand to surface 0.98 to 1.03 s; Chaser a chain of 8; two flat
  entries; 16 skips at 10.5 m/s; waist-up top tier, 4.9 m; first breach 34.1 s. Every number but
  one matched the offline loop to within a tenth of a second and a few centimetres, which is the
  evidence that the offline loop can be trusted for what it covers. The one: the waist-up player's
  stand to surface, 1.48 to 1.83 s against 1.35 s offline. I did not see it that day (see below).
- **2026-12-09**, after every change, one play slot at a time:

  | Run | Result |
  |---|---|
  | Keel's five policies against this branch | `tw-tour` 4 of 4; `tw-breach` two real jumps or more in three rounds; `tw-row`, `tw-row-boat`, `tw-keel-seams` pass |
  | `verb-breach-line` | 16.1 m of air in a chain, mark 3 |
  | `verb-deep-hold` | 9.9 s, mark 1 |
  | `verb-sprint` | 352 m, 34 skips, mark 3 |
  | `verb-lazy` | tier 0 (surge 0.18), nothing left the water |
  | `verb-chaser`, with stills | a chain of 8, best 3.6 m; 8 breach shots for 8 leaps (two were lost on 12-08); the dolphin in frame and the lens above water in 840 of 845 airborne frames |
  | `verb-probe` at the top tier, with stills | 5.27 m from 4.5 m down; cue 101 ms; stand to surface 0.99 s; 131 of 131 airborne frames |
  | `verb-skip`, with stills | 16 skips; 10.5 m/s against 6.0 m/s swimming |
  | `verb-seated`, with stills, before the dive fix | top tier, 5.1 m; 4 shots for 4 leaps (0 for 4 on 12-08); 574 of 574 frames; **stand to surface 1.52 to 1.69 s, which is late** |
  | `verb-seated`, with stills, after the dive fix | top tier, 4.8 m; 4 shots for 4; 425 of 425; stand to surface 1.14 to 1.17 s |
  | `verb-probe`, tiers 0 to 3, after the dive fix | 0.84, 1.44 (power 0.85), 3.96, 4.98 m; cue 96 to 106 ms; stand to surface 0.99 to 1.03 s |
  | `verb-flat`, with stills, after the dive fix | two flat entries (3.7 and 3.5 m), chain 0; 2 shots for 2 leaps; 203 of 203 frames |
  | `verb-hinge`, with stills, after the dive fix | the trial's leap of 2.95 m, then four clean leaps of 3.2 to 3.4 m; 5 shots for 5 leaps; 592 of 595 frames; stand to surface 0.99 to 1.04 s |

  Two or three other sessions were playing at the same time (the frame rate read 42 to 60): none
  of these is a performance number. Five captured runs (the tiers, the chain, waist-up, skipping, a
  flat entry) were refused by the harness for want of disk (11 GiB free; a capture needs 12), so
  the pictures of 12-09 are stills taken through the harness's own browser, a few a second.
  Not played again in the browser after the round-two and dive fixes: `verb-first-breach`,
  `verb-regular`, `verb-novice-chain` (each passed there on 12-08 or before, and passes offline on
  the final code).

  **What the browser found that the offline loop had not.** The waist-up player's stand to surface
  had been 1.5 to 1.8 s in the browser on 12-08 and again on 12-09, against 1.35 s offline. The
  offline sea was 7 m deep; the bay is 11 to 13. Replayed offline in 14 m, the fold took the dolphin
  to the sea bed: the forward lean was being read as the squat and as "nose down" at once. Fixed
  (section 3), tested in deep water offline, and played again: 1.14 to 1.17 s.

### 4.3 Looked at

Six captured runs on 2026-12-08 (strips in the record folder, `evidence/round-1 …`), stills after the
fixes that evening (lost in a restart), and stills of seven runs on 2026-12-09 (`evidence/round-2 …`
and `round-3 …`: 25 strips of up to 25 frames). What I saw:

- **The leap is on screen.** At the burst the view cuts to a lens floating at the waterline beside
  the leap, looking toward the island. The sea, the island and the pier are in frame; about a second
  later the dolphin erupts, rises across the frame against the sky, hangs at the top, comes down
  nose first and enters; the number counts up large at the bottom (`5.3 m`), then `CLEAN ENTRY 5.3`.
  The horizon is level. Drops sit on the lens; the swell lifts and drops it; sometimes a wave covers
  the lower third (Tidewater's split waterline). One frame of a chain leap is in the record
  (`chain-leap-2.0m-frame.jpg`): the dolphin against bright cloud, the sun on the water, the island,
  `2.0 m · chain 2`.
- **Legible small.** Strips are 426 px a frame: the dolphin (14 to 22% of the width), the number and
  the entry read in every one.
- **A ripple leap** (1.5 m) is shot from 7 m and reads as well; **a hop with no surge** (0.8 m) gets
  no cut and is seen from the chase camera lifting over the surface, island ahead.
- **A flat entry**: the dolphin levels out at the top, falls on its belly, and a wall of white spray
  goes up twice its height; `FLAT! 3.5`. Then droplets rain down over the dolphin at the surface.
- **Lighting depends on where the island is.** Looking toward the island into the sun gives a dark
  dolphin against glare; with the sun behind, a lit one. Both were seen. The side is chosen for the
  island, as the prompt asks.
- **What looked wrong, and was fixed (round two, 2026-12-08):** from an 11 m dive the shot was given
  up before the dolphin surfaced and two leaps were seen from behind over open sea (also every leap
  of the waist-up run, whose shot count was 0); porpoising threw a breach-sized cloud of spray on
  every skip that hid the dolphin, and the chase eye went under water once a second; the trial's cue
  line could not be read, half hidden behind Tidewater's own "Body input live" pill; after a clean
  entry the dolphin was 3 m down (and offline, 9 m in deep water) when the view came back.
- **After the fixes** (stills, 2026-12-09): a top-tier leap of 5.3 m from 4.5 m with the cue
  readable in the pill ("Squat to dive, then stand up fast", then "Stand tall and still"), the
  number counting 2.0, 2.9, 3.9 … 5.3, `CLEAN ENTRY 5.3`, the view back at 1.0 m depth. The
  newcomer's first breach in the sea trial (3.6 m, from deep water: the one that had lost its
  camera) from the waterline with the island behind. All eight leaps of a chain and all four
  waist-up leaps from the waterline. Porpoising from behind with the eye steady above the water,
  the dolphin's back and tail out of the water with small puffs of spray, the ring readable.
- **After the dive fix** (stills, 2026-12-09): the waist-up player's leap leaves from 3.6 m down
  instead of 10, and the leap, the number and the entry are as above (4.6 m, into the sun). The
  standing player whose squat tips forward: a lit dolphin against the island's lighthouse and
  pier, 3.2 m, `CLEAN ENTRY 3.2`, the view back 1.3 m down over the reef. A flat entry: the
  dolphin level at the top (3.7 m), down on its belly, a wall of spray twice its height, `FLAT!
  3.7`, and the line of instruction back to "Kick in a steady rhythm to build the surge".
- **What looks wrong and is left:** the default `number` panel and Tidewater's pill are plain boxes
  at the bottom centre (07's to draw); the "Your body, as a dolphin" help panel covers the right of
  the frame for the first seconds after the standing start (Keel's, 07's); while skipping the
  dolphin is seen end-on and small (about 7% of the width): a three-quarter view is one constant
  away (`BREACH_CAM.SKIM_YAW`) and was not looked at; the boil before the leap is small at 12 m;
  in the browser the dolphin leaves the water nearer the edge of the frame (about 80% across) than
  offline (76%), because the frame re-centres on the real arc only once it is in the air.
- **Not looked at:** Safari; light and dark (the verb adds no interface surface of its own); sound
  (none); the pristine-build comparison (the verb draws nothing in the world but Tidewater's own
  spray, and only on a leap, a skip or a launch).

### 4.4 What only a person can judge

Written into `COORDINATION/HUMAN_TEST_ADDITIONS.md` (sections "01-verb · …"). The two that matter
most: **whether the squat and stand is a pleasure the twentieth time, and whether half a second
before the dive feels late** with the cue. Then: whether a real kick registers and its rhythm feels
like the player's; whether a second between standing and the leap is right (`LAUNCH_RISE_S`);
whether the cut to the waterline and back is a thrill or a jolt; whether the flat entry is funny;
whether a real quick dip skips and a real kick does not; whether the fold and the reach work
seated; knees and thighs after ten minutes.

## 5. For the other prompts

- **Events on the bus** are in `COORDINATION/DECISIONS.md` (2026-12-06, 12-08 and 12-09 entries by
  01-verb) and at the top of `src/arcade/verb/events.ts`.
- **`arcade.verb`** (`VerbApi` in `verb/module.ts`): `core`, `calibration()`, `framing()`,
  `assist()`, `setBandShift(k)`, `trialActive()`, `trialDue()`, `holdTrial(on)`, `recalibrate()`,
  `onLeap(cb)`, `onHop(cb)`, `view()`, `setExtra(owner, values)`.
- **Calibration** is stored in `progress.section('verb').data.calibration[framing]` and published
  as `body:calibrated`'s `summary`.
- **Events** `breach-line` (45 to 75 s, hard), `deep-hold` (30 to 50 s, steady), `porpoise-sprint`
  (25 to 40 s, hard) are registered cards with one number each (metres of air in the best chain;
  seconds of the longest hold, capped at 20; metres covered). They set no number and publish nothing
  themselves: whoever runs them does.
- **Thresholds for prompt 11** are all named: `VERB`, `ASSIST`, `FRAMING`, `FRAMING_WATCH`, `TRIAL`
  (`verb/tuning.ts`), `EVENTS` (`events/verb/cards.ts`), `VERB_SIM` (`dolphin/sim.ts`), `BREACH_CAM`
  (`dolphin/cameraRig.ts`), `defaultLegs()` (`body-input/src/legs.ts`). Change one and
  `npx tsx test/arcade/verb/loop.ts` says in a few seconds what it did to every persona.

## 6. Limits, and what is left

- **No person has played it, and no real kick or squat has ever been recorded.** Every detector
  threshold is tuned on a synthetic body. Prompt 11 retunes against Lekan's recordings.
- **There are no video clips.** The six captures of 12-08 were lost in a restart before they
  reached the store; on 12-09 the harness refused captures (11 GiB free, 12 needed). The pictures
  are strips of stills. `--capture` on any policy in section 7 makes a clip when there is room.
- **Waist-up and seated players cannot take the dolphin deeper than about six metres**: their only
  way down is the fold, and the fold is the squat (section 3). A standing player can, by leaning
  forward without squatting.
- **The synthetic personas squat with a plumb trunk**, all but `hinge`. A real squat tips the trunk
  and may do other things nobody has thought of; the dive fix of 12-09 was found only because the
  waist-up player's fold is such a lean.
- **The chase camera near the float** (handed on by Keel, `CONTRACT.md` section 10) is unchanged:
  it still passes through moored hulls and sits under the float. The verb's camera work went to the
  breach shot and the skim view. Read on 2026-12-09, not played: the seaplanes' hulls and floats
  cover the water from the float's seaward edge out to about 4 m (the M.33, 7 m), and the swim
  simulation's current holds a swimmer 3 to 5 m off that edge, so at the float the dolphin is under
  a seaplane most of the time. Keep-out boxes (`camCollision.addBox`, Keel's sizes) would help only
  when the dolphin is outside a hull; under one they do nothing or shove the camera sideways while
  the player reads a boarding prompt. The float wants a composed view of its own (the eye taken to
  the seaward side, as the breach shot takes it to one side of a leap), tuned by eye. Left for 10
  First Light or 11 to place; 03's request to the kernel about `Fleet.chase` has a note saying so.
- **Seated in full view cannot be synthesised** (the harness's body has no seated pose): the
  seated framing was played as waist-up. The switch to `seated` when a standing player sits down is
  unit-tested only.
- **The swell bonus, the spin and the keyboard path** are unit-tested; no policy plays them.
- **Tired and Erratic personas** are 09's; an erratic player is covered offline only.
- **The offline loop differs between machines** in its last digits (it replays byte for byte on one
  machine; the Mac and the box agree on every check but not on every decimal).

## 7. How to run it

```
tools/arcade/check.sh                                       # every mechanical check (20 s)
cd apps/tidewater-dolphin && npx tsx test/arcade/verb/loop.ts   # the verb offline, by persona (5 s)

# on the box (box first: no browser needed for either)
rsync -a --delete --exclude node_modules --exclude .git --exclude dist --exclude out --exclude .vite --exclude .build --exclude .local \
  package.json package-lock.json tsconfig.json vite.config.ts packages tools scripts box:tidewater-store/work/01-verb/checkout/
rsync -a -R docs/arcade box:tidewater-store/work/01-verb/checkout/
rsync -a --delete --exclude node_modules --exclude dist --exclude out --exclude .vite apps/tidewater-dolphin box:tidewater-store/work/01-verb/checkout/apps/
tools/arcade/store.sh box-run --owner=01-verb --timeout=1500 -- bash -c \
  'export PATH=$(ls -d ~/.nvm/versions/node/v22*/bin | tail -1):$PATH; cd checkout && tools/arcade/check.sh'
# (the first time: npm ci --ignore-scripts in checkout/ and in checkout/apps/tidewater-dolphin)

# in the browser, on the Mac (one play slot at a time; stop the dev server afterwards)
tools/arcade/dev-server.sh &                                # http://127.0.0.1:5201
TIDEWATER_URL=http://127.0.0.1:5201 node tools/playtest/play.mjs tidewater --policy=verb-probe --inject [--capture] [--flags=probe=3,3]
#   verb-first-breach  verb-regular  verb-chaser  verb-novice-chain  verb-lazy  verb-seated  verb-hinge
#   verb-skip  verb-flat  verb-breach-line  verb-deep-hold  verb-sprint
# by hand: http://127.0.0.1:5201/?verbDebug   (keys: Space kick, C hold to dive and let go to burst, 1 2 3 assist, B Breach)
#          ?trial=skip | force   ?framing=waist | seated   ?breachCam=off   ?event=breach-line   ?verb=off
```
