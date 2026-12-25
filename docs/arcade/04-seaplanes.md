# 04 Seaplanes: the three Schneider racers, flown by body (record)

Prompt 04 of the Tidewater game package (v2, continued under v3's note of 2026-12-09), run by
Claude Fable 5.2 on 2026-12-06, 12-08 and 12-09 from the MacBook M5, with play and pictures on the
box's AMD card from 2026-12-09. Branch `game/04-seaplanes`, from tag `game-keel-v1`. One helper was
used: a research helper (Claude Fable 5.2, web research only), which compiled the sourced figures
in `docs/arcade/research/04-schneider-figures.md`. The aircraft models were refinished in Blender
by Codex on 2026-12-08 and integrated here the same day (`ad96786`, `811eda8`, `f253c8c`); what
that changed is in `docs/arcade/seaplane-fidelity/README.md`.

**Who does what from here (Lekan, 2026-12-09).** War Thunder-style controls, camera behaviour and
airborne flight physics are a separate workstream, `game/18-flight` (`docs/arcade/18-flight.md`),
which branches from this one and wraps each aircraft after the fleet has built her. So the body
controls (`Pilot.ts`), the flying aid (`assist()`), the point-mass air model and the cameras here
are as they stand: they are what a body flies with, and what 18's work falls back to with
`?flyControls=classic`. The water is nobody's to change: `flightStep`'s water branch, the
touchdown judgement, spray, wake and everything vendored are as they were.

The rules everyone works to are in `CONTRACT.md`. This file is the record: what was built, what
each level of evidence shows, what is left for a person, and what the other prompts need from it.

## Stage B of the 24 December pack (2026-12-25): the red M.33 by default, a body onto open water, the cue, the points

Run by Claude Fable 5.2 on 2026-12-25 as prompt 04 of Lekan's 24 December pack ("Seaplanes · red aircraft and
body-controlled skims"), no helpers, in three sittings (10:15 to 13:29, when every stage B owner was stopped for the
Mac's disk; six minutes at 14:01 that only read; and from 15:20); 04 was the only flight writer of the stage, and 18
runs after it. **What the third sitting found, mended and corrected is under its own heading below, and corrects two
things written here in the morning (the first body sortie's "no damage"; "a flying event is never left by
distance").**
**Where:** this branch, `game/04-seaplanes`, brought forward first: fast-forwarded to `game/18-flight-polish`
`27abede6` (it was an ancestor: nothing of 18's changed), then `asset/m33-porco-rosso` `34833f8a` merged (`b9096113`).
So this branch now carries all of 18's flight layer and the red aircraft's file, and the commits below sit on top.
Tested on trials of First Light's candidate A `65368d37` with this branch laid over (on no branch; the folder
`04-seaplanes-trial-A-20261225` and copies on the box, each verified byte for byte), in both worlds, and on a rehearsal
of candidate B's flight inputs (the trial with 02 `ad7a6fc1`, 03 `d90b0116` and 07 `59b3ad1b`).
The run's folder, with every figure, picture and trace:
`~/Downloads/Context Dumps/2026-12-25/Tidewater 04 Seaplanes - stage B of the 24 December pack (2026-12-25)/`
(`EVIDENCE.md` is the index; `HANDOFF-10.md`, `HANDOFF-18.md`).

### What changed (commits, oldest first)

| Commit | What |
|---|---|
| `33aa5e9e` | **F008.** The M.33 is the red Porco Rosso one by default (`craft/seaplane/livery.ts`); `?m33Livery=blue` is the blue; the flag is defined; the manifest records the default |
| `6e2b38a9` | **The water-query budget, 04's side.** The skim takes no point at load and asks through the last eight of `current` while it is live (`flight/seaPoints.ts`) |
| `0805006e` | **F006.** `assist()` lets a body and the old keys down onto open water when the player leans for it; the cue and the home mark are truthful while she is let down |
| `94c263b0` | **F006.** Her bank is kept small near open water; a racer's let-down has her own seconds; `fly-sortie.mjs` `FLY_SKIM`; whole body sorties with a skim in them |
| `dea8486a` | **F003.** The cue to close the throttle leads by 1.5 s (was 3); a new cue for coming at the mark from the side |
| `e4b3d90e` | `arcade.flyCourse.ghost(craft, pose)` for another owner's ghost drawn as the aircraft (02's request) |
| `9d13e47f`, `52147c54`, `844f749a` | **F005.** A touch at speed counts for the touch-and-go; the three cards are taken on by 02's director by being aboard and flying (`accept: 'near'`); `fly-outing.mjs`; the frame mirror is shown to 07's Astra surface |
| `b52071e7` | The alighting mark stands aside when the line's label would be drawn on top of it |
| `72f2bd1f` | **F005, found by playing it.** The three cards ask the director for NO ROOM (`events/seaplane/cards.ts` `flyNeeds`): with room the director laid a course and put every flying event down, unscored, eight seconds after lift-off |
| `5f399422` | `fly-sortie.mjs`: a player who stops short of the float taxis at the berth itself (the policy handed her between two stages for ever; the game was right) |
| `adfb1058` | **F003.** The cue for coming at the mark from the side is not given once the throttle is shut |

### F008: the red M.33 in the normal game

`craft/seaplane/livery.ts` is the one place that says which file an aircraft is loaded from. With nothing in the
address the M.33 loads `m33-porco-rosso.glb`; `?m33Livery=blue` loads `m33.glb`; `?m33Livery=porco-rosso` (every address
written before today) still loads the red one; a name that is not a finish of hers gives the default and a console line.
The two files are the same aircraft under the paint: 92 nodes in the same places, the seven needles and their dials,
the seven pivots, both clips (`spin`, `control_surfaces`), 72 meshes with the same primitives; two airframe materials
differ, and the spinner's colour (`test/arcade/seaplane/livery.ts`, 20 checks, which also holds the manifest's bytes and
SHA-256 against both files). In the page, the default address, both worlds: the page asks for
`/models/arcade/m33-porco-rosso.glb` and never for `m33.glb`; her telemetry says `livery: porco-rosso`, `hands: 7`,
`dryHull: true`.

### F006: a body and the old keys onto open water

**As it was, reproduced** (`test/arcade/flight/letdown.ts`, `bodyskim.ts`): the M.33 at 200 km/h with the power on and a
lean of 0.2 to 1.0 held for 45 s is held 4.4 to 5.1 m over the water in the rigid aircraft (13.6 m at the fullest
level), and 5.5 to 7 m in 04's point mass; in a whole body sortie a lean of 0.4 held for 75 s never touches.

**What it is now.** `assist(a, s, stick, height, out, level, openWater = 0)`: the rigid aircraft passes the flight
layer's share of open water under and ahead of her (`flyer.clear`, the Instructor's own figure); 04's point mass passes
nothing.

| Level | Over open water, too fast to alight |
|---|---|
| standard | a lean forward past 0.05 of the stick: a let-down to a SINK of 0.4 m/s at the water, the sink allowed growing with her height (a quarter of a metre a second a metre for the M.33; a racer has up to twice the seconds). The climb-out acts only while the lean is under 0.05 |
| full (a newcomer's) | unchanged for a lean up to 0.35 (its 12 m floor, its climb-out); from 0.35 to 0.65 the lean brings the floor down; past 0.65 it is the water, the same way |
| expert | no aid near the water, as before |
| any, no lean; water that is not open; slow enough to alight | the same answer as before, to the bit (16,000 random states) |

Her bank is kept to 8 degrees at the water and 9 more for each metre up (60 again from six metres) over open water at
the two aided levels: the M.33's tip floats are wet at 8.6 degrees, and a touch banked past 35 is a caught wing.
No speed limit and no instruction to slow down is in any of it; the line "Too fast to alight: holding off until…" is
said only while she IS held off.

**Compared before the policy was fixed** (the prompt asked for it):
- *the fullest level.* Its floor kept whole (a newcomer is never let down: Lekan with a fresh save, who is at this level
  until three clean sorties, would still be held 12 m up); let down at any lean (18's lines as flown on 2026-12-22: a
  slouch of a twentieth with the power on comes down); and the one built, where the lean brings the floor down. A lean
  of 0.2 or 0.3, steady or wandering by 0.15, changes nothing for a newcomer (held 12 to 15 m, to the centimetre the
  flight she flies with nothing said of the water); 0.5 holds her about 8 m up; 0.7 and 1.0 touch at 0.40 to 0.52 m/s.
- *a hard lean.* 18's "a lean past 0.6 is meant" (the rest of the lean given as a dive) was flown again today with 18's
  own probe: a lean of 0.7 meets the water at 3.3 to 5.1 m/s (0.02 to 0.34 of her airframe) and 0.8 or more is a wreck,
  in all three aircraft. It is NOT built: with a body's lean coming from a tracker, and "meant" beginning at 0.65 at the
  fullest level, a wreck would be 0.15 of the stick (a degree and a quarter of lean) beyond a touch. That is the one
  genuine accessibility conflict found: the same signal cannot be both "let me down gently" and "let me hit it". The
  lean alone never puts her in harder than the sink; the sea itself can still be rough, which is 18's.

**In Node** (the game's own Sortie, Flyer, rigid aircraft, contact and damage):
- the 54 flights from 30 m (three aircraft, Arcade and Realistic, 1.6, 1.8 and 2.5 times the stall, leans of 0.2, 0.5 and
  1.0): every one touches at 0.20 to 0.42 m/s, pushed 0.11 to 0.39 of her weight, no damage;
- from 120 m at full lean and from 6 m at 0.3; an unsteady lean on flat water and on a moving chop; the lean let go
  (off the water in 0.7 to 0.8 s) and leaned back; the lever shut while fast; the lean held full to one side while she
  skims (no wing caught);
- twelve WHOLE sorties by body with a lean in them (04's policy, synthetic body, tracker chain): the three aircraft,
  both presets, a lean of 0.4 at the standard level and 0.8 at the fullest: met at 0.23 to 0.57 m/s, no damage, and every
  sortie comes home with no mishap. Two things were found only this way and mended: a turn begun on the water caught a
  wing (hence the bank), and a racer let down in the M.33's seconds from 170 m arrived at 1.2 to 1.95 m/s.

### F003: the cue to close the throttle

Reproduced first. A newcomer who does only what the prompt says shuts the lever 1.9 s after the cue first shows. With
the lead at 3 s she comes to rest short of the mark (which is itself 250 m of taxi from the float) by:

| Lead | Point mass: M.33, S.6B, M.C.72 (taxi) | Rigid, Arcade (taxi) | Rigid, a newcomer 2 s slower |
|---|---|---|---|
| 3 s (as it was) | 192, 199, 216 m (76, 81, 81 s) | 250, 354, 468 m (88, 117, 135 s) | 142, 163, 269 m |
| 2 s | | 195, 256, 367 m (77, 94, 112 s) | 84, 60, 163 m |
| **1.5 s (now)** | 114, 57, 68 m (61, 52, 53 s) | 169, 205, 317 m (72, 84, 102 s) | 54, 9, 111 m |
| 1 s | | 138, 157, 262 m (65, 74, 91 s) | 25 m; 42 m PAST; 51 m |

Nobody overran at 1.5 s. What is left for the racers is the prediction's: the cue asks 04's point mass where she would
stop, and the rigid aircraft a body flies now stops 55 to 250 m shorter (passed to 18).
**Also found:** a newcomer who steers by the mark and arrives from the east or west was given no cue at all, flew over
the mark and on into the island (a whole M.C.72 sortie in Node). `cue.wide` and the line "Not lined up to alight: lean
to turn out to sea, then come back in toward the float" (`test/arcade/seaplane/cues.ts`, 9 checks).

### F005: the three events through 02's outing

Read from 02's director at `ad7a6fc1` and then tried. Three things stood between an outing and a flying event:
1. *the gate and the leash.* For an event of another body the director lays a gate along a stretch of water and counts
   the player as having left the event when she is 140 m from that stretch's end for eight seconds. The cards now say
   `accept: 'near'` (the humpback's way), the thing to be near being the aircraft herself once she flies. (That was
   half of it: see the third sitting. A card that asks for ROOM is laid a course and is left 75 m off it all the same.)
2. *what a touch is.* The touch-and-go knew only 04's alighting. A touch at speed (the skim) is now a touch.
3. *the seconds.* **Not 04's to settle, and open:** the composer gives an event about its card's LEAST seconds (60 for
   the touch-and-go, 70 for the scenic return, 90 or 150 for a lap). From lift-off a touch-and-go fits; a scenic return
   (out, round, alight, at rest: about three minutes) and a lap do not, and a card that said its true length would not
   be composed at all (nothing longer than the outing's peak is). Asked of 02 and 10 in `REQUESTS.md`.

### The water-query points

Settled with 03 (`COORDINATION/DECISIONS.md`, 2026-12-25): the skim takes nothing at load, 02's director has its nine,
and the skim asks through the last eight of them only while an aircraft in hand is in the air under 30 m. In the page,
both worlds: 63 of 64 held, `current` 9, no refusal in the console; in the air `state().flight.sea` is
`{ points: 8, own: 0, lent: 8, from: 'current' }` and eight of the current's nine answers are within 60 m of her.

### Also changed, from what the pictures and the runs showed

- **A touch at speed counts for the touch-and-go**, and its cue no longer tells her to close the throttle (`9d13e47f`).
- **The alighting mark stands aside when the line's label would be drawn on top of it** (`b52071e7`): seen in a still,
  coming at the bay from the east in the Moanara Isles.
- **Stills and film on the box under 07's Astra interface.** Astra's surface draws the bay itself from the game's canvas,
  which the box never presents: the first 86 stills of candidate A were the interface over black. `fly-mirror.mjs`
  `mirrorToAstra()` tells the surface to take its picture from the mirror, as 07's own checks do (`9d13e47f`).
- **`fly-look.mjs` is partly out of date.** Its stills of each aircraft at her berth, her hull, her cockpit and panel, the
  course, the hours and the seas are good. Its `__PIN` (an aircraft held in one place with her engine at full power, for
  her shadow, her propeller from ahead and her spray on the step) does not hold her under 18's flight layer: those
  pictures are of empty sea. Not mended here.

### The third sitting (15:20 EST on): what the queue flew by itself, one correction, three things mended

The queue left on the box (ten harness runs by body) went on through the stop. Every run was read where it lay, none
was replayed. The per-run index is the run folder's `EVIDENCE.md` ("Third sitting"); the traces are in `traces/`.

**A correction (F006).** The first whole sortie by body was written up above as "one contact, no damage". That was
the first touch. The policy's figures stop when the player stands up, six seconds after the first touch; the flight
layer's own bus events of that run show a second contact at that moment which cost 0.11 of her airframe. She flew on.

**F006, eleven page flights that reached the water** (six by a generated body, five by the old keys; the default sea):

| Aircraft, hand, level, world | First touch | After it |
|---|---|---|
| M.33, body, standard, Moanara (two flights) | 261 km/h, met at 0.46 and 0.47 m/s, 2.3 to 2.5 W, no damage | the lean still held, she is let down again after a 3 m bounce and arrives at 0.61 to 0.68 m/s: **0.11 and 0.07 of her airframe**; both flew on and came home |
| M.33, body, standard, the original island | 261 km/h, 0.46 m/s, 2.37 W, no damage | the second arrival: airframe 0 to 0.12 in 60 ms, **"She went in"**, a tow |
| M.33, body, the FULLEST level (a lean of 0.8), Moanara | 260 km/h, 0.59 m/s, 4.21 W, no damage | no second contact; home |
| M.33, old keys, standard / fullest, Moanara | 249 km/h, 0.64 m/s, no damage / 251 km/h, 0.65 m/s, then a wave: 0.08 | away |
| **S.6B**, body and old keys (three flights, both worlds) | 370, 408 and 442 km/h, met at 0.52 to 0.60 m/s | 51 to 67 cm under within a quarter of a second: **broken up, three of three** |
| **M.C.72**, body and old keys (two flights), Moanara | 365 and 407 km/h, met at 0.57 and 0.58 m/s | 25 and 30 cm under, 2.2 and 4 W, no damage: **away, two of two** |
| M.33, body / old keys, **candidate A (before)** | never touched: held 3.9 m (75 s) and 6 m (60 s) up | |

So the let-down is what was asked: at any speed a lean forward brings her to the water at about half a metre a second,
with no speed limit and no instruction to slow down, where before the same hands were held off. What becomes of her
then is the default sea's judgement (18's contact model), and it is severe for a racer (the S.6B, every time) and for a
player who keeps leaning (the second arrival). Two things in it are specific and are passed to 18 with the traces: the
S.6B goes twice as deep as the M.C.72 at the same sink and speed; and the second arrival is harder than the first
because the let-down allows 0.4 m/s plus her height over about five seconds, and a crest meets her a metre up (the
three second arrivals flew the same script on the same clock over the same sea and met the same wave at 119.8 s: one
experiment repeated, not three; what is established is that the 0.4 m/s is over the water under her, and a crest
ahead is met at 0.45 to 0.68). The second is 04's own code; it is not changed at the end of this stage (eleven page flights rest on the present figures)
and is the first thing to do with 18. Whether the aid should hold a player off a touch that would not be survived is
Lekan's (`LEKAN.md`, 2026-12-25).

**F007, the film** (`sk-T5-m33-std-moanara-cap-01`, 285 s; four sheets of stills cut from it, in the run folder's
`evidence/film-stills/`, looked at). A pass 0.4 to 1.4 m over the waves at 261 km/h leaves the sea whole: no foam, no
wake. Each of the two real contacts throws spray at her hull and leaves puffs on the water, gone a third of a second
after she is clear; nothing is drawn on the water while she is in the air between them. The damaging contact brings the
line "Her airframe is strained: she answers more slowly". The alighting draws a wake from the first touch through the
run and the taxi, and none when she has all but stopped at the float.

**F003 in the page** (M.33, a newcomer, the fullest level, the Moanara Isles). With the lead at 3 s (candidate A) the
cue came 1,724 m from the resting place, she alighted 507 m short of it and taxied 81 s. With 1.5 s it came at 1,620 m,
she alighted 405 m short and taxied 59 s. Nobody overran. Both runs then failed on the last forty metres, and that was
the player script (`5f399422`): she had stopped 41 m from her berth, the game rightly asked her to taxi closer, and the
policy handed her between two of its stages until the time was up. In the same run telemetry `cue` flickered to
`'wide'` for 0.9 s one metre up with the throttle shut (the line was not shown): `adfb1058`.

**F005, played, and why it scored nothing.** Two outings were played on the rehearsal (02 `ad7a6fc1` in): a swim with
the touch-and-go asked for by name, and a voyage of 2026-12-26 with NOTHING asked for, on which the director composes
it by itself. In both the director led the player to the float, she boarded, the event was offered and taken on at
lift-off, and **the director put it down as "left" 8.0 s later, mark 0**. That was the game, at the seam between 04's
cards and 02's director, and the morning's reading of it was incomplete: an event taken on by being near something is
never left by distance ONLY IF ITS LEG HAS NO COURSE, and a card that asks for room is laid one and held to 75 m of
it. The cards asked for 2,500 m (or the lap's length); they now ask for none (`72f2bd1f`). **Shown before and after in
Node with 02's real `Outing`, `RouteLayer` and `Bay`** (in the rehearsal trial `e52ab4b3` on the box; the scenario is in
the run folder's `tools/`, since the director is not in this branch): with room, a course is laid and the event ends
8.1 s after lift-off, not finished, mark 0; with none, it is taken on at lift-off and ends when the card says it is
done, finished, with its mark. The proof by a generated body in a page is the queue left on the box on that
rehearsal; what it showed is in `COORDINATION/STATUS/04-seaplanes.md`.

**F004.** Two clean laps of the original island in the M.33 by body, the second beside the ghost of the first: 118.2 s
then 99.2 s (`lap-T5-m33-legacy-01`).

**Checks, all on the box** (no suite runs on the Mac since 11:49; trials made there with `COORDINATION/box-trial.sh`):
at `adfb1058` over candidate A, `tsc --noEmit` exit 0 and the flight and seaplane areas 1,032 checks in 28 files; at
`5f399422` the whole arcade suite on the original island 4,031 of 4,031 in 115 files (the Moanara run and the
rehearsal's two are in the status file).

### Evidence, by its level (the per-run index is the run folder's `EVIDENCE.md`)

**Source and Node.** Everything above. `npx tsc --noEmit` clean on the Mac and on the box. Flight and seaplane areas on
the Mac: 1,028 checks in 28 files (new: `seaplane/livery` 20, `seaplane/cues` 9, `flight/points` 22, `flight/letdown`
27, `flight/bodyskim` 15). The whole arcade suite on the box, on a trial of candidate A with this branch: the original
island 4,028 of 4,028 in 115 files; the Moanara Isles 3,992 and candidate A's own one failure (`bay/swim.ts`, the sea
stack: 08's and 19's).

**In a page** (the box's AMD card; a generated body through the real body-input chain, keys pressed by a script, or an
aircraft put in place by the flight layer's harness hook; never a person). The default world is the Moanara Isles.

| What | Build, world | Result |
|---|---|---|
| The water-query budget | trial, both worlds | 63 of 64; `current` 9; no refusal; the loan of 8 while an aircraft is in the air under 30 m, given back after |
| The red M.33 with no flag | trial, both worlds | the page asks for `m33-porco-rosso.glb` and never `m33.glb`; 7 needles bound, and they move |
| **A body onto the water, in a whole sortie** (M.33, standard level, a lean of 0.4 from 110 m) | trial, default | touched at 261 km/h met at 0.46 m/s, one contact of 2.54 of her weight, no damage AT THAT TOUCH (corrected in the third sitting: a second contact six seconds later, the lean still held, cost 0.11 of her airframe); stood up, turned back, alighted, taxied 48 s, stepped off: PASS, 285 s, no mishap |
| **The old keys onto the water** (M.33, standard level, S held from 85 m at 182 km/h) | candidate A / trial, default | A: never touched in 60 s, held 6 m up. Trial: touched after 16 s at 249 km/h met at 0.64 m/s, three contacts, 4.02 of her weight at most, no damage; W: away |
| The old keys at the fullest level (S held is a full lean) | trial, default | touched at 251 km/h met at 0.65 m/s; a quarter of a second later a wave pushed 7.37 of her weight on her: 0.08 of her airframe, she flew on |
| **The S.6B by the old keys, far over her cruise** (lever 0.41) | trial, the original island | touched at 442 km/h met at 0.52 m/s; 0.14 s later the first wave had her 64 cm under at the 12-weight ceiling: **broken up**. The sea's judgement, as 18 found by Mouse Aim on 2026-12-23; the aid does not refuse the water by speed |
| What she is told far out, low and fast, and from the side; another owner's ghost | the rehearsal (07's `59b3ad1b` in), default | Astra's "Edge of the bay · Turn back" from `cue: 'back'`; no "alight here" label and no foam under her at 5 m and 220 km/h; `cue: 'wide'`; a translucent M.33 drawn by `flyCourse.ghost` |
| What 02's director plans | the rehearsal, default, nothing played | open bay, nothing asked for by name, 24 days: a voyage has the touch-and-go on 4; a swim has no flying event; the scenic return and the laps on no day |
| 87 stills of the three at the float, their hulls, cockpits, panels, the course, three hours and three seas | trial, default | looked at: see "What the pictures show" below |
| 83 stills of the same | trial, the original island | the same: the red M.33 by default, the three along the float, afloat, each with her buoy, her cockpit dry |
| The blue M.33 by `?m33Livery=blue` | trial, default | she is the duck-egg blue aircraft, number 7; her seven needles move |
| The interface aboard an aircraft with 07's `59b3ad1b` in | the rehearsal, default | "Macchi M.33" in the bar, the aircraft's own lines in the pill, a Lift off button (candidate A's interface names the Dolphin there) |
| Chapters | the rehearsal, a saving run, `?chapter=3` | 04's unlock rule says all three are closed, each with its line; the plan showed nothing either way (a first current has no events), and a run that does not save is an open bay |

**What the pictures show** (five sheets in the run folder's `evidence/stills/`). All three lie along the float's seaward
edge, bows west, afloat, each with her buoy; no line is drawn from an aircraft to a cleat or a buoy. The M.33 is red
by default with varnished timber under her bows and floats, as the Model Tester sheet has her; the S.6B blue and
silver; the M.C.72 red with brass radiators. Stopped propellers can be counted; from the cockpits in the air there is a
pale sweep. The racers' windscreens are seen through. The M.33's cockpit is dry from every side and in the calm, choppy
and storm presets; in the storm a ragged tan band shows at her waterline, read as her varnished bottom in a trough.
The label "alight here · … is behind you" lies across the aircraft in the chase view whenever the mark is behind her
(07's drawing of a clamped mark; 04 hides the mark only while she is low and fast).

**One thing the page showed that Node had not** (as written at 13:00; the third sitting's table above is the whole
of it, and is harsher). Everything that touched the water at about 250 km/h in the M.33 came
through (twice with no damage, once with 0.08 of her airframe from a wave's face). A racer at 440 km/h did not: the
let-down put her on the water as gently as the M.33, and the default sea's first wave broke her up. That is what the
same sea does to an aircraft flown by Mouse Aim, and by Lekan's word nothing refuses the water by speed; it is his
question on the default sea (`LEKAN.md`), and 18's to build.

**Not flown, or not known** (the box's two play slots were shared by seven owners; the list as it stood at the end is in
`COORDINATION/STATUS/04-seaplanes.md`). Nothing has been played by a person.

## What was built

| | Where |
|---|---|
| The pilot: a body (or keys) turned into a stick and a throttle | `src/arcade/craft/seaplane/Pilot.ts` |
| Flight physics, corrected from the sources; three levels of flying aid; the estimate of where she would stop | `craft/seaplane/FlightPhysics.ts` |
| The record of figures, historical or estimate | `craft/seaplane/figures.ts`; printed below and in `public/models/arcade/CREDITS.md` |
| The craft: sortie phases, cast-off, walk home, cues, tow on request, views, the dry hull | `craft/seaplane/Seaplane.js`, `mooring.ts` |
| Seats for the crew (prompt 12) | `craft/seaplane/seats.ts` |
| Assist level, "flying is a rest" notice, sortie counts, cockpit camera | `craft/seaplane/module.ts`, `flyProgress.ts` |
| Events on the bus | `craft/seaplane/flyEvents.ts` |
| The pylon course, lap clock, clean-lap rule, marks | `src/arcade/events/seaplane/Course.ts` |
| Lap ghosts (02's format) and the ghost aircraft | `events/seaplane/ghost.ts`, `GhostPlane.js`, `EngineModel.ghost()` |
| Three event cards, unlock rules | `events/seaplane/module.ts`, `unlocks.ts` |
| Policies | `tools/playtest/policies/fly-sortie.mjs`, `fly-lap.mjs`; `tw-fly*.mjs` now run `fly-sortie` |
| The sortie with no engine in it (phases, cues, tow, telemetry), flown in Node | `craft/seaplane/Sortie.ts`; `test/arcade/seaplane/_headless.ts`, `sorties.ts` |
| What the sound can read; the cockpits' needles | `Sortie.ts` (`rev`, `load()`, `planing()`, `sprayAmount()`, `air()`), `craft/seaplane/instruments.ts`, `EngineModel.hand()` |
| A second course, for the Moanara Isles, chosen by the world the app built | `events/seaplane/Course.ts` (`MOANARA_COURSE`, `worldOf`, `courseForWorld`) |
| A frozen copy of the game for playtests (Mac) | `tools/playtest/policies/fly-snapshot-server.sh` |
| Play and pictures on the box | `tools/playtest/policies/fly-box.sh`, `fly-mirror.mjs`; `fly-evidence.sh`, `fly-look.mjs` run there |
| Tests | `test/arcade/seaplane/{physics,pilot,circuits,mooring,course,figures,sorties,telemetry}.ts` (312 checks) |
| Credits, licence statement, authors' notice | `public/models/arcade/CREDITS.md`, `NOTICE.md` |

## Why the first body flight never left the float

Two things, both found by reading the failed run's own samples.

1. **The policy's taxi stage could not finish.** It steered in proportion to its heading error. At
   0.09 rad off, the lean it asked for was 2.5°; the tracker's dead zone and the craft's own left
   6 % of the stick, and the wind's weathercocking balanced it exactly. Its tolerance was 0.08 rad.
   It taxied 247 m in a straight line, 0.012 rad outside its own test, for fifty seconds.
2. **The throttle could not be held by a body.** Arms out moved the lever at 0.4 a second and a
   crouch closed it at 0.6. A body that sees the lever 0.22 s late overshoots by a third of the
   travel, so the run pumped between 17 and 37 %.

And the November run that "died at 20 seconds when the browser closed": a playtest dies whenever a
source file is saved while it runs, because the dev server reloads the page. That happened here at
08:25 ("Execution context was destroyed, most likely because of a navigation"). Playtests now run
against a frozen copy on port 5304 (`fly-snapshot-server.sh`).

## How a body flies her now

| The body | Does |
|---|---|
| Both arms straight up | Board; step off (the fleet's gesture, unchanged) |
| Spread both arms, and hold | More power, a notch at a time: taxi, cruise, full. Drop them and it stays |
| Dip the knees | One notch less. Stay down a second and the throttle closes |
| Lean sideways | Rudder on the water, bank in the air |
| Lean back / forward | Stick back (lift off, climb) / forward (come down) |
| Stand straight | Wings level, level flight. With the throttle closed: a glide, a flare, and she settles on |

Keys: E and Q move the lever, Shift is full power, W A S D the stick, C the view, R back to the
mooring. Lean is the default steering (the contract's rule 13).

**The notches** put the lever where the physics says, per aircraft: taxi settles each at 20 km/h on
the water; cruise holds about twice her stalling speed (220 km/h in the M.33, about 350 in the
racers); full is everything. The arms are out for two seconds at most in a flight: flying stays the
rest.

**A sortie** (`phase` in the craft's telemetry): `aboard` (at the berth, engine stopped) →
`casting` (the engine has fired: she is swung out 17 m and pointed down the bay, into what wind the
bay's mouth allows; 8.5 s; nothing is asked of the player) → `free` (hers) → after stepping off
near the float, `warping` (she is walked back onto her berth, clear of the piles and her
neighbours) → `moored`.

**The flying aid** never adds performance; it decides what is asked of the airframe.

| | full | standard | expert |
|---|---|---|---|
| Take-off run | meets 70 % of the swing | meets 35 % | the lean is the rudder |
| Lift-off | she flies herself off at flying speed | lean back | lean back |
| After lift-off | climbs to 35 m by herself | climbs clear (5 m) | nothing |
| Full lean | 60° of bank, gentle near centre | 60° | 72° (3.2 g) |
| The wing | never past 95 % of its lift | the same | can be stalled |
| A lean forward that runs on | levels at 12 m with the power on | held off, then flared | nothing |
| Throttle closed, stick left alone | a glide at 1.35 times the stall, a flare, an alighting | the same | nothing |
| Too slow for the power set | gives up height for speed | the same | nothing |

Which level: the game's `assist` flag; else the player's own choice
(`progress.section('fly').assist`, for 07's gear sheet); else full until three sorties have come
home without a mishap, then standard. Expert is never chosen for the player.

**What the game tells the pilot** (the prompt pill, from `hint()`): how to start; that she is being
cast off; "Hold both arms out for full power"; that she has flying speed; a long way out, to turn
back (when there is room to come round and stop); **"Dip and stay down to close the throttle: she
will glide in from here"**, which comes from a forward run of the same physics and aid twice a
second and is right within 3 % in the tests; "She will not stop before the float: arms out, and go
round"; and at the float, to close the throttle. A mark shows where to bring her to rest. Stopped
more than 250 m from the float with the throttle closed, both arms up (or Enter) sends the launch:
she is towed back. A mishap also ends in a tow back.

**Honesty.** At the first take-off the game says, once: "Flying is a rest: no active minutes are
counted up here. Enjoy the view." The craft reports `working: false`, and the help card says so.

**Views** (C): chase, close chase, cockpit. The horizon is level in all three: the camera never
rolls with the aircraft.

## The three are not one aircraft

| | M.33 | S.6B | M.C.72 |
|---|---|---|---|
| Stalls at | 111 km/h | 175 km/h | 173 km/h |
| Flat out | 320 km/h | 610 km/h | 709 km/h |
| Off the water (headless, no wind) | 27 to 29 s, 500 to 600 m, at 130 to 140 km/h | 26 to 27 s, 670 to 760 m, at 204 to 218 km/h | 23 to 24 s, 580 to 650 m, at 202 to 215 km/h |
| The run | a mild swing | swings left hard: "even with full starboard rudder" on a small airscrew | runs straight (two propellers turning opposite ways) |
| Half a turn at cruise, 60° | about 400 to 500 m across | about 900 to 1,150 m | about 900 to 1,160 m |
| Throttle closed at cruise, to rest | about 2.1 km | about 2.7 km | about 2.8 km |
| On the course | four legs and four turns | one long carve round the island | the same, faster |

## The record of figures

Every performance number the physics uses, marked historical (with where it was published) or
estimate (with the reasoning). `test/arcade/seaplane/figures.ts` fails if the physics and this
record differ, or if this printed copy is stale (`npx tsx test/arcade/seaplane/figures.ts --write`
regenerates it). The helper's full notes, with every disagreement between sources, are in
`docs/arcade/research/04-schneider-figures.md`.

**Corrected in this prompt:** the M.33 flew on a nominal 507 hp and was fitted to a 350 km/h she
never reached; she now has 450 hp and the 320 km/h of her trials, and her published 2.28 m
propeller. The S.6B weighed 6,086 lb and was fitted to 634 km/h; she now weighs Supermarine's 5,995
lb and is fitted to the 379 mph she was timed at with the race engine. The M.C.72 had 3,084 hp and
a 2.76 m propeller that no source supports; she now has Fiat's own 3,000 hp and the published 2.59
m. The water hump was at one guessed speed for all three; it is now the S.6's measured 34 km/h for
the racers. All three unstuck at 1.3 times the stall or more; with the stick back they now unstick
at about 1.15, which puts the S.6B in the "neighbourhood of 200 km/h" that Weyl reports.

<!-- figures:begin -->
### Macchi M.33 (1925)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass | 1255 kg | **Historical** (secondary) | TM712, ENM33 | Loaded weight in two independent tabulations (Weyl 1932: 940 empty + 315 load; Le Fana 1978: 975 empty, 1,255 gross). Not a weighing record. |
| Wing area | 15 m² | **Historical** (secondary) | TM712, ENM33, FL25 | Weyl and Le Fana both give 15 m². The only contemporary figure, on the drawing in Flight of 8 Oct 1925, is 175 sq ft (16.3 m²), possibly including the hull centre section. |
| Wingspan | 9.74 m | **Historical** (maker's figure) | FL25, TM712 | 31 ft 11 in (9.73 m) on the 1925 drawing; 9.73 or 9.74 m everywhere since. The model in the game spans 9.98 m (it is drawn a little wide); the physics uses the published span. |
| Engine power | 336 kW (450 hp) | **Historical** (secondary) | ENM33, TM712, CARLE, END12 | Curtiss D-12A, direct drive. Published values run from 400 hp (Weyl) through 450 hp (Le Fana) to a nominal 500 to 507 hp; the two second-hand engines "were unable to produce their full rated power" and no 1925 measurement exists. The middle published value is used. A standard D-12 gives 443 hp at 2,200 rpm. |
| Propeller efficiency at speed | 0.75 | *Estimate* |  | No figure published. A fixed-pitch two-blade propeller of 1925 on a direct-drive engine; Weyl assumes 0.7 for the 1927 S.5 and reports 0.78 for the geared S.6. |
| Propeller radius | 1.14 m | **Historical** (secondary) | CARLE | Two-blade tractor, diameter 7 ft 6 in (2.28 m). The model in the game draws a propeller of 0.87 m radius; the physics uses the published one. |
| Static thrust as a share of the ideal for the disc | 0.5 | *Estimate* |  | A fixed-pitch propeller pitched for top speed is partly stalled at rest. 0.5 of the actuator-disc ideal gives a thrust-to-weight of 0.42 at rest and a take-off in under half a minute; no take-off time or run is published for the M.33. |
| Zero-lift drag coefficient (on wing area) | 0.0372 | Derived from historical figures | CARLE | Fitted so that 450 hp at 0.75 efficiency gives the "nearly 199 mph (320 km/h)" she reached in trials in Italy. For comparison the S.5 measured 0.035 in a British tunnel (Weyl). |
| Oswald efficiency | 0.78 | *Estimate* |  | A cantilever shoulder wing of aspect ratio 6.3 with tip floats on struts. Induced drag is under 5 % of the total at speed, so this matters only in the climb and the turn. |
| Maximum lift coefficient | 1.4 | Derived from historical figures | ENM33, TM712 | Chosen so that she stalls at the published 110 km/h (Le Fana) at 1,255 kg; Weyl tabulates a landing speed of 120 km/h. A 16 % thick section supports it. |
| Greatest roll rate | 1.2 rad/s at 60 m/s | *Estimate* |  | Ailerons over two-thirds of the trailing edge of a 9.7 m wing. No figure published; pilots mistrusted the wing (flutter), so it is not made quick. |
| Swing on the take-off run (0 none, 1 violent) | 0.2 | *Estimate* |  | A single direct-drive propeller of 450 hp on a hull with tip floats: a mild swing. No account of her behaviour on the water was found. |
| Speed of greatest water resistance | 12.6 m/s (45 km/h) | *Estimate* |  | Nothing published for her hull. Taken as two fifths of her unstick speed, usual for a single-step flying-boat hull. |
| Greatest water resistance as a share of the weight on the hull | 0.2 | *Estimate* |  | By analogy with the measured float figures of the British racers (0.23 to 0.25), a little less for a long planing hull. |
| Water resistance when planing, as a share of the weight still on the hull | 0.12 | *Estimate* |  | Typical of a planing hull on its step. |
| Propeller revolutions at full power | 2200 rpm | **Historical** (secondary) | END12 | Direct drive: the standard D-12's 2,200 rpm. For the sound of the engine (prompt 06). |
| Level top speed the set is checked against | 320 km/h | **Historical** (secondary) | CARLE, ENM33 | About 320 km/h in Italian trials. The 350 km/h in most summaries is the design figure and was never demonstrated; she was third in the 1925 Trophy at 271.08 km/h (official timing), eased for her engine and her wing. |

### Supermarine S.6B (1931)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass, race trim | 2720 kg (5,995 lb) | **Historical** (maker's figure) | FL31, AC154, TM712 | Supermarine's own breakdown: 4,560 lb empty, 160 pilot, 1,125 fuel (135 gal), 150 oil. The 6,086 lb in later books has no breakdown. |
| Wing area | 13.5 m² (145 sq ft) | **Historical** (maker's figure) | FL31, AC154 |  |
| Wingspan | 9.14 m (30 ft) | **Historical** (maker's figure) | FL31, AC154 | The model in the game spans 9.12 m. |
| Engine power, race engine | 1752 kW (2,350 bhp) | **Historical** (measurement) | FL31 | Rolls-Royce R: 2,350 bhp for one hour on the bench on 12 Aug 1931 (rated 2,300 bhp at 3,200 rpm). Boothman eased it from lap 2 to lap 6 of the race to hold the water temperature. The sprint engine of the 407.5 mph record gave about 2,530 hp and is not modelled. |
| Propeller efficiency at speed | 0.78 | **Historical** (secondary) | TM712 | About 0.78 at top speed for the S.6 (Holroyd, reported by Weyl), who also gives about 0.08 at the hump. |
| Propeller radius | 1.39 m | **Historical** (maker's figure) | AC154, FL31 | Fairey two-blade fixed-pitch duralumin airscrew of 9 ft 1.5 in (2.78 m): the smallest that would get her off the water. The model in the game draws 1.38 m. |
| Static thrust as a share of the ideal for the disc | 0.38 | Derived from historical figures | TM712 | Gives 13.6 kN at rest. Weyl's efficiency of 0.08 at the hump (34 km/h) at 2,300 hp is 14.6 kN: the same within the accuracy of either. |
| Zero-lift drag coefficient (on wing area) | 0.0332 | Derived from historical figures | MS31, TM712 | Fitted so that 2,350 bhp at 0.78 efficiency gives 610 km/h. The S.5 measured about 0.035 in total in a British tunnel. |
| Oswald efficiency | 0.8 | *Estimate* |  | A wire-braced low wing of aspect ratio 6.2. Weyl gives induced drag as 2.7 % of the total at top speed for the S.5, so it matters only in the climb and the turn. |
| Maximum lift coefficient | 1.37 | **Historical** (measurement) | TM712 | Measured in flight on the S.5 (cine record of an alighting at 143 km/h, R&M 1300, reported by Weyl). Same designer, same family of thin symmetrical sections (RAF 27 on the S.6B). It puts her stall at 175 km/h at race weight; pilots touched the lighter S.6 at about 165 km/h. |
| Greatest roll rate | 1.05 rad/s at 110 m/s | *Estimate* |  | No figure published. Small mass-balanced ailerons on a stiff braced wing; "at 530 km/h the S.6 flies itself with hands and feet off". |
| Swing on the take-off run (0 none, 1 violent) | 0.65 | **Historical** (pilot's account) | AC154, TM712 | With a smaller airscrew "the machine swung violently to port, even with full starboard rudder"; with the 9 ft 1.5 in one the take-off was manageable. The starboard float carried more fuel to offset the torque; pilots started to the right of the wind with the stick right and back. The scale itself is this model's. |
| Speed of greatest water resistance | 9.4 m/s (34 km/h) | **Historical** (measurement) | TM712 | Tank data for the 1929 S.6 floats as tabulated by Weyl: 594 kg at 34 km/h. The S.6B's longer floats were not published. |
| Greatest water resistance as a share of the weight on the floats | 0.23 | Derived from historical figures | TM712, AC154 | The S.6 measured 594 kg at 2,380 kg (0.25). Supermarine say the 1931 floats gave "a reduction in hump resistance" without a number: 0.23 is used. |
| Water resistance when planing, as a share of the weight still on the floats | 0.13 | *Estimate* |  | Typical of twin floats on the step. It gives an alighting run of about twenty seconds; Weyl reports "18 to 20 seconds for the S.6B". |
| Propeller revolutions at full power | 1770 rpm | **Historical** (secondary) | TM712 | 3,200 engine rpm through a 0.553 gear (Weyl; his take-off torque figure agrees). Engine histories give 0.605 (1,936 rpm). Unresolved. |
| Level top speed the set is checked against | 610 km/h | **Historical** (measurement) | MS31 | 379.05 mph over three kilometres by Stainforth in S1596 with the race engine, 13 Sep 1931 (runs entered from a shallow dive, so a little above true level speed). Later books give a "normal" maximum of 390 mph. She won the Trophy that day at 340.08 mph (547.3 km/h). |

### Macchi-Castoldi M.C.72 (1934)

| Figure | Value | What it is | Source | Notes |
|---|---|---|---|---|
| Take-off mass | 2907 kg | **Historical** (secondary) | ENMC72, AMMC72, FL34 | Munson's gross weight; the Italian Air Force gives 2,908 kg. Flight in 1934 gives 6,670 lb (3,025 kg) "with pilot and full tanks": the lower figure is taken as a record run on part fuel. |
| Wing area | 15 m² | **Historical** (secondary) | ENMC72, AMMC72 | Munson. The Italian Air Force, which owns the survivor, gives 15.40 m². Unresolved. |
| Wingspan | 9.48 m | **Historical** (secondary) | AMMC72, ENMC72 | The model in the game spans 9.46 m. |
| Engine power for the record | 2237 kW (3,000 hp) | **Historical** (maker's figure) | TM944, FL34 | Fiat AS.6. Fiat's engineer Bona: the record engine was "capable of 3,000 horsepower at 3,300 revolutions per minute but not used to full capacity". The 3,100 hp of later summaries is a peak; 2,850 hp was the bench figure of the record-type engine. |
| Propeller efficiency at speed | 0.84 | *Estimate* |  | No figure published. Two coaxial propellers turning opposite ways leave a straight slipstream (Bona: thrust of the pair slightly above the sum of each alone), so a few points above the S.6's 0.78. |
| Propeller radius | 1.295 m | **Historical** (secondary) | OMP | The only diameter in print is 8.5 ft (2.59 m). The model in the game draws 1.38 m. |
| Static thrust as a share of the ideal for the disc | 0.38 | *Estimate* |  | As the S.6B (the same kind of propeller: fixed pitch, set for top speed). Nothing is published about her take-off. |
| Zero-lift drag coefficient (on wing area) | 0.0263 | Derived from historical figures | FAI4497 | Fitted so that 3,000 hp at 0.84 efficiency gives the 709.209 km/h of the record. |
| Oswald efficiency | 0.8 | *Estimate* |  | As the S.6B: a wire-braced low wing of aspect ratio 6.0. |
| Maximum lift coefficient | 1.35 | *Estimate* |  | Nothing published (no stalling or alighting speed either). A thin symmetrical section like the British racers', whose family measured 1.37. It puts her stall at 173 km/h; Italian high-speed pilots trained for landings at 200 to 250 km/h. |
| Greatest roll rate | 1.05 rad/s at 115 m/s | *Estimate* |  | As the S.6B. Agello ended the 1933 record flight with a knife-edge turn over the base; no rate is published. |
| Swing on the take-off run (0 none, 1 violent) | 0 | **Historical** (maker's figure) | TM944 | The reason for the two propellers: "the compensation for the reaction and gyroscopic couples". |
| Speed of greatest water resistance | 10 m/s (36 km/h) | *Estimate* |  | Nothing published for her floats. Taken from the British racers' floats (34 to 39 km/h). |
| Greatest water resistance as a share of the weight on the floats | 0.23 | *Estimate* |  | As the S.6B. With no torque to resist, her floats did not have to be oversized. |
| Water resistance when planing, as a share of the weight still on the floats | 0.13 | *Estimate* |  | As the S.6B: twin floats on the step. Nothing is published about her alighting run. |
| Propeller revolutions at full power | 1950 rpm | Derived from historical figures | OMP, TM944 | A 0.60 gear on 3,200 to 3,300 engine rpm; Bona's bearing between the two shafts turned at 3,900 rpm, which is 1,950 each way. |
| Level top speed the set is checked against | 709 km/h | **Historical** (measurement) | FAI4497, FL34 | 709.209 km/h, Francesco Agello, 23 Oct 1934: the mean of four runs over three kilometres (705.9, 710.4, 711.5, 709.0). Still the record for piston-engined seaplanes. |

### Shared by the three (all estimates)

| Figure | Value | Reasoning |
|---|---|---|
| Drag of a propeller windmilling with the throttle closed, as a share of the dynamic pressure on its disc | 0.08  | Blade area of a two-blader broadside. It makes a closed throttle a real brake, as pilots describe ("the deceleration is very rapid"). |
| Thrust at idle, as a share of full throttle | 0.008  | Less than the floats' resistance at rest, so that she stops on the water with the throttle closed. |
| Angle of attack that full stick adds on the water | 9.5 ° | With it she unsticks at about 1.15 times her stalling speed: 201 km/h for the S.6B. Weyl: take-off and landing speeds of the racers are "in the neighbourhood of 200 km/h". |
| Starter, from the first throttle to the engine running | 2.2 s | A convenience: these engines were started by hand crank or compressed air over minutes. |
| Lag of the power behind the lever, opening / closing | 1.1 s (0.7 closing) | A large supercharged engine picking up. |
| A firm arrival: sink over 2.6 m/s, bank over 12°, nose under −1.5°, or over 1.7 times the stalling speed. A mishap: 6 m/s, 35°, −6°, or 2.4 times | 2.6 m/s | No shock absorbers on floats ("the floats are subjected to enormous stresses"). A wing low at touchdown put S1596 over on 16 Sep 1931. |
| The aid lets her onto the water below this multiple of the stalling speed | 1.5  | Orlebar approached at 240 km/h in the S.6 and touched at about 165: 1.45 down to 1.0 of her stall. |

### What the model then does, beside what is in print

| | The model | In print | Source |
|---|---|---|---|
| S.6B take-off | 26 to 27 s and about 700 m, off at 204 to 218 km/h | Quickest in the 1931 race 17 s; the record flight 43 s; the S.6 of 1929 about 60 s and "almost a mile". Speeds "in the neighbourhood of 200 km/h" | TM712, FL31 |
| S.6B closing the throttle at 60 to 70 m and full speed | about 4.7 km to rest | Orlebar, of the S.6: "from full throttle at 60 m it takes about 5 km to pull up" | TM712 |
| S.6B turn at the expert level of the aid | 72° of bank, about 3.2 g | Orlebar: the best turns about 730 m radius at 560 km/h, which is 3.5 g and 73°. Doctrine: under 5 g | TM712 |
| S.6B alighting | touches at 1.15 to 1.25 times the stall (200 to 220 km/h at race weight) | S.6 (lighter): approach 240 km/h, touch about 165 km/h. Weyl tabulates about 200 km/h for the S.6B | TM712 |
| M.33 stall and landing | stalls at 111 km/h | Stall 110 km/h (Le Fana); landing speed 120 km/h (Weyl) | ENM33, TM712 |
| M.33 climb at full power | about 20 m/s | Weyl computes (did not measure) 20.0 m/s | TM712 |
| M.C.72 | take-off 23 to 24 s; stall 173 km/h | Nothing in print about her take-off, alighting or stall |  |

### Sources

- **TM712**: NACA Technical Memorandum 712, A. R. Weyl, "The Schneider Trophy Contest" (1932, NACA 1933), text and Tables I to III. https://ntrs.nasa.gov/citations/19930094705
- **AC154**: NACA Aircraft Circular 154, "The Supermarine S.6.B. Racing Seaplane" (Dec 1931), reprinting Aircraft Engineering (the Supermarine design staff) and The Aeroplane. https://ntrs.nasa.gov/citations/19930090264
- **TM944**: NACA Technical Memorandum 944, C. F. Bona (Fiat), "Italian High-Speed Airplane Engines" (1935, NACA 1940). https://ntrs.nasa.gov/citations/19930094473
- **FL25**: Flight, 8 Oct 1925 p. 654 (general arrangement drawing of the M.33), 29 Oct p. 703, 5 Nov pp. 726-731, 12 Nov p. 747. https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1925/1925%20-%200654.PDF
- **FL31**: Flight, 2 Oct 1931 pp. 980-982 ("The Supermarine S.6B Monoplane: main particulars published for the first time") and pp. 989-995 (the Rolls-Royce "R"). https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%201051.PDF
- **FL31LAPS**: Flight, 18 Sep 1931, table of Flt Lt Boothman's lap speeds; 25 Sep 1931, the three-kilometre record. https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1931/1931%20-%200995.PDF
- **FL34**: Flight, 1 Nov 1934 p. 1152, "The Speed Record Raised". https://web.archive.org/web/2016/https://www.flightglobal.com/FlightPDFArchive/1934/1934%20-%201150.PDF
- **FAI4497**: FAI record file 4497 (Agello, 23 Oct 1934). https://fai.org/node/150402
- **MS31**: Motor Sport, Oct 1931, "The Last Schneider" (with Boothman's own report). https://www.motorsportmagazine.com/archive/article/october-1931/42/the-last-schneider/
- **AMMC72**: Aeronautica Militare (Italian Air Force), "Macchi Castoldi MC-72", technical data. https://www.aeronautica.difesa.it/2022/12/22/macchi-mc72/
- **ENM33**: English Wikipedia, "Macchi M.33", figures cited to Lefebvre and Foxworth, Le Fana de l'Aviation no. 101 (1978). https://en.wikipedia.org/wiki/Macchi_M.33
- **CARLE**: 1000aircraftphotos.com no. 11354, remarks by J. Visschedijk after D. N. James, "Schneider Trophy Aircraft 1913-1931" (not opened). https://1000aircraftphotos.com/Contributions/CarleWillard/11354.htm
- **END12**: English Wikipedia, "Curtiss D-12", figures cited to Lumsden (2003). https://en.wikipedia.org/wiki/Curtiss_D-12
- **ENS6B**: English Wikipedia, "Supermarine S.6B", figures cited to Andrews and Morgan, "Supermarine Aircraft since 1914". https://en.wikipedia.org/wiki/Supermarine_S.6B
- **ENMC72**: English Wikipedia, "Macchi M.C.72", figures cited to Munson (1971). https://en.wikipedia.org/wiki/Macchi_M.C.72
- **OMP**: Old Machine Press, "FIAT AS.6 Aircraft Engine (for the MC.72)". https://oldmachinepress.com/2012/10/14/fiat-as-6-aircraft-engine-for-the-mc-72/
<!-- figures:end -->

## The pylon course

(The original island's. The Moanara Isles have a course of their own: see "The Moanara Isles" below.)

Round the island, 7.5 km, anticlockwise: every turn is to the left and the island stays inside it.
Four pylons 350 m or more off the shore, over deep water. The start and finish line runs due south
from off the lighthouse point for two kilometres, so that the left turn at the end of any take-off
crosses it: a flying start with nothing to set up. Rules (`Course.ts`, 20 checks): the clock starts
when she crosses the line in the air, flying east; each pylon is rounded on the far side from the
island (crossing between the island and the pylon is a cut); the lap ends at the line; a lap is
clean when no pylon was cut and her floats never touched the water; only a clean lap can be a best
lap or leave a ghost; touching the water, a mishap or ten minutes gives the lap up.

The player's best clean lap in each aircraft is kept (in 02's ghost format) and flown beside them
as a translucent copy of the aircraft, with the split at each pylon shown against it. Rival laps
from 09 go in through `arcade.flyCourse.addRival(name, run)`.

The pylons are the kernel's marker kit (ids `fly:pylon:0..3`, `fly:line:0..5`, one more line mark
every 400 m on a longer line), for 08 to restyle. From an aircraft the kit's four-metre pole
cannot be seen at all (looked at, 2026-12-08), so the course draws it at `scale` 8 (32 m, as the
contests' pylons stood) and the line's marks at 5: a kernel change on this branch (`4cee166`,
`Marker.scale`). The course is steered by the kernel's `label` markers ("pylon 2 · 1.4 km", "the
line: cross it flying east"). Only one labelled mark of the seaplanes' own is up at a time: the
default interface draws every mark that is behind the player in one place, so the home mark
stands aside while a course mark is up and the line is pointed out only when it is ahead.

**Event cards** (all `easy`, no legs): `pylon-lap` (`m33`; also `pylon-lap:s6b`,
`pylon-lap:mc72`): the number is the lap time, one clean lap ends it. `touch-and-go`: touch the
water as near the buoy as you can and fly on; the number is metres from the buoy. `scenic-return`:
bring her home, alight off the bay and let her run to rest by the mark; the number is metres from
the mark. `?flyEvent=<id>` begins one on boarding, since the director is 02's.

**Unlocking, as data** (`unlocks.ts`): the M.33 with chapter four; the S.6B at chapter six after
one clean lap in the M.33; the M.C.72 at chapter six after a clean S.6B lap inside her second mark.
Open bay opens all three. Nothing here hides a craft: that is 02's.

## Hull and shadow

- **Water inside the hull.** Tidewater draws its ocean as one surface. The M.33's cockpit sole is
  below her waterline, so the sea showed inside her hull ("the planes bottom is leaking water").
  She now carries a closed volume under the cockpit (`dryHull()` in `Seaplane.js`), registered with
  the engine's own hull mask (the one its boat uses): the sea is not drawn behind its nearest face.
  `?flyWetHull` leaves it out, to see the fault. The racers' floats are closed and their cockpits
  are two metres up: they need none.
- **Shadow with the engine running.** The propeller disc and blur meshes of the demo are not
  loaded here at all (`hideMeshes`), so there is nothing to cast a disc of shadow; the real blades
  turn and cast their own.

Both were looked at: see "Looked at" below.

The volume must lie inside the hull from every side: the engine leaves the sea out wherever it is
further away than the volume's nearest face, so any part of the volume that stands proud of the
hull cuts a hole in the sea beyond it. The first volume was a box and did (see "Looked at"); it is
a prism fitted to the hull's measured section now (`SPECS.m33.dry`).

The hull mask has to be asked for after the app has made its renderer, and a craft is built before
that (03 found the scull's cockpit full of sea for this reason). The M.33 asks again from
`update()` until it is there, and her telemetry carries `dryHull` (true once the sea is kept out),
so a browser run can check it without a picture.

## The refinished aircraft in the world

Codex's delivery of 2026-12-08 replaced the three model files and taught the loader to read what
they carry: base colour, normal and roughness-metal maps, index of refraction, specular and
clearcoat; a clear windscreen pane that stays visible from both sides; a propeller sweep that
takes the place of the solid blades when the propeller is fast and casts no shadow; cockpits with
panels, seats and controls. File names, scale, orientation, pivots and the `spin` and
`control_surfaces` clips are as they were, so nothing in the flying changed. What it means here:

- **Glass.** For these files `Seaplane.js` no longer hides the windscreen in the cockpit view
  (`panes` is empty for an authored model): the pane is thin, clear and meant to be looked through.
- **The M.33's hull.** Her file now has two-sided hull faces and an interior of its own, so the
  `double` option is not applied to it. The dry volume is still needed and still there: the
  cockpit sole is below the waterline whatever the file contains.
- **Propellers.** `showPropellerMotion` swaps blades for sweeps above a spin rate of 0.75 (back
  below 0.55). The spin rate is now twice `Sortie.rev`, the same number as before by another road.
- **Needles.** The gauges came as still parts. The tachometers, airspeed needles, altimeters and
  the M.33's climb needle now turn (`instruments.ts`), by the FlightGear aircraft's own tables
  from Codex's cockpit source bundle, from the numbers telemetry carries. The fuel, oil, water and
  volt gauges, compasses, turn needles, the S.6B's throttle lever and the cockpit covers are still.
- **Size.** `m33.glb` is 6.5 MB and `s6b.glb` 6.9 MB, over the contract's 5 MB aim (textures);
  `mc72.glb` is 4.0 MB. Left as delivered; First Light has been told (`REQUESTS.md`).
- **Seats.** The eye points in `seats.ts` were measured on the old files' cockpit rims. With the
  new cockpits they still put the eye behind the screen with the panel below it (looked at); the
  pilots of prompt 12 should be fitted to the new seats (`cockpit_Seats_seat`, `cockpit_Seat_seat`).

## What the sound can read

Prompt 06 binds sound to telemetry and bus events only, never to a model's node names. A craft of
kind `fly` gives it this (definitions in `Sortie.ts`; 41 checks in `telemetry.ts`):

| Name | What it is |
|---|---|
| `rev` | The propeller's speed, 0 to 1 of its full speed. ONE number: the drawn propeller, the read-out's rpm bar and everything below take it. It follows power with a heavy airscrew's lag (0.5 s up, 1.6 s down): 0.15 ticking over, 0.11 while the starter turns it [E] |
| `rpm` | The PROPELLER's speed, rev/min: `rev` times 2,200 (M.33), 1,770 (S.6B), 1,950 (M.C.72) |
| `engineRpm` | The crankshaft's: `rev` times 2,200, 3,200, 3,300 (the two racers are geared) |
| `power` | Power delivered, 0 to 1 (as before). `gauges().rpm` used to be this; it is now `rev` |
| `engine`, `starting` | Running; the starter is turning her (2.2 s) |
| `load` | 0 to 1: the thrust she is making over her static thrust at full power. About 1 on the take-off run and in a steep climb, a half flat out, a tenth ticking over, 0 gliding or stopped |
| `planing` | 0 afloat and in the air, rising as she climbs over the hump, 1 on the step |
| `spray` | 0 to 1: the water the floats throw; the drawn spray is made from this number |
| `waterDrag` | 0 to 1: the water's hold on her over static thrust; its peak is the hump |
| `air` | `{ kmh, fromDeg, windKmh, windFromDeg }`: the air over the cockpit, where it comes from relative to her nose (+ from the right), and the bay's wind with the compass bearing it blows from |
| `mode`, `phase`, `height`, `kmh`, `vs`, `g`, `stalled`, `notch`, `lever`, `view` | As before |
| `dryHull` | true once the sea is kept out of the M.33's hull; null for the racers |

On the bus: `craft:engine { craft, state: 'starting' | 'on' | 'off' }` (`'off'` is new, a kernel
change on this branch, `3ba73c7`: said once whenever the engine stops, for any reason, an
abandoned start included; closing the throttle does not stop it), `craft:takeoff`,
`craft:alight { hard, kmh }`, `craft:mishap`, `craft:reset`, and the seaplanes' own
`fly:throttle { notch, name }`, `fly:view`, `fly:castoff`, `fly:lap:start`, `fly:pylon`, `fly:lap`,
`fly:lap:abandon`, `fly:touch`. In the `flyCourse` state block: `ghosts: [{ label, x, y, z, kmh,
yaw }]` for a ghost aircraft in the air, and the course's own geometry.

## The Moanara Isles

The enlarged world (branch `bodyarcade-tidewater-archipelago`, `aa4cfad`: Moanara Nui and Moanara
Iti in an 8 km square of sea) is to become Tidewater's world. It is NOT merged into this branch:
the integration is First Light's. What was done here is everything that could be done without it.

- **The home cove kept its place**, so the float, the berths, the cast-off, the bay mouth, the
  alighting mark (22, 250), the touch-and-go buoy (22, 640) and the scenic return need nothing:
  each was checked on that world's terrain at 10 m. The cove's flanks are land out to z = 730 now,
  a bight 1.2 km wide; the take-off water due south is 3.9 km long.
- **The pylon course could not stay**: its pylons are still in the water but three of its legs
  cross Nui, 580 m high. That world has a course of its own (`MOANARA_COURSE`): pylons at
  (2000, 1000), (1400, −3500), (−2200, −2500), (−2000, 1300), round both islands anticlockwise,
  16.1 km; the line from (250, 400) to (250, 3600). Of the four-pylon circuits with every pylon
  600 m and every leg about 500 m off the land and no turn sharper than 100 degrees, it is the
  shortest. The shortest of all is 0.2 km less with a last turn of 111 degrees: flown without a
  screen, a racer at 600 km/h who began that turn late missed the line, came round westbound and
  flew into Nui. For the same racer the line is 3.2 km long there, not 2.
- **The game takes the course of the world the app built** (`worldOf(app)`: `app.world ===
  'archipelago'` or an 8192 m terrain): the original island's on every build until the merge, and
  with `?world=legacy` after it. Each course has its own marks, card length, give-up time (fifteen
  minutes there) and words for the start; best laps and ghosts are kept per course; an aircraft
  earned on one course stays open on the other.
- **Marks there**, from laps flown by the regular player at the standard aid and full power:
  M.33 224 s wide and 200 s with her turns begun early (marks at 3:36 and 3:25); S.6B 131 and
  120 s (2:14, and 1:56 which needs the expert level's turn); M.C.72 119 and 113 s (2:05 and
  1:48). The legs are long enough for the M.C.72 to be raced at full power by the standard aid,
  which the original island never allowed her.
- **How it was checked**: `test/arcade/seaplane/moanara-heights.json` is that world's heightfield
  sampled in Node on the box from the branch (`_moanara-grid.mjs`: 40 m over the domain, 10 m
  over the cove). `course.ts` checks the course against it; `sorties.ts` flies the three aircraft
  as three players, and two laps each, on it through the real tracker chain. In a browser: a
  trial merge built on the box (`fly-box.sh trial`: the merged tree is computed with `git
  merge-tree`, archived and unpacked there; nothing is merged or committed anywhere) passes
  `tools/arcade/check.sh` and the archipelago's own 18 checks; what was flown in it is under
  "Evidence".

## Playing and photographing on the box

From 2026-12-09 the game's browser runs are on the box, on its AMD card (Radeon RX 580 class),
never the RTX 3090 Ti. `tools/playtest/policies/fly-box.sh` does it from the Mac: `sync` copies
the worktree's files to `~/tidewater-store/work/04-seaplanes/checkout/`, `serve` freezes a
hard-linked snapshot and serves it on the box's 127.0.0.1:5304, `run` runs a command in the box's
environment, `evidence` runs `fly-evidence.sh` there and fetches the results, `stop` stops the
server by its id and removes the snapshot. The environment is the whole recipe: Node 22 from nvm,
`PLAYTEST_CHANNEL=chrome`, `PLAYTEST_CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan
--disable-vulkan-surface"` (the harness adds `--ignore-gpu-blocklist --enable-unsafe-webgpu`
itself), `VK_ICD_FILENAMES` and `VK_DRIVER_FILES` set to the Radeon driver's file so that no
other card can be chosen, an empty `CUDA_VISIBLE_DEVICES`, `TMPDIR` inside the work area (the
browser's throwaway profile is made there, never in the box's own Chrome profile), and
`TIDEWATER_COORDINATION` pointing at the store so that the box's two play slots are shared by
every session playing there.

**Pictures.** With the Vulkan surface off, headless Chrome presents nothing: the game runs at 60
frames a second and the interface is drawn, but the WebGPU canvas is black in every page
screenshot and in the harness's screencast. `fly-mirror.mjs` asks the engine to draw its finished
frame into a texture of its own (`post.outputTexture`, made for the engine's headless bench),
reads it back and paints it on a 2D canvas laid over the game's canvas, under the interface. A
screenshot or a captured run then shows what a player would see. It is installed only for stills
and captured runs, never for a timed one.

A number measured on the box is not a performance number for the game: the Mac is the test
machine.

## Evidence

Reported under the four headings of `design/GAMEPLAY_VALIDATION.md`. Nothing here says flying is a
pleasure or that the three feel different in the hands: no person has flown them.

<!-- evidence:begin -->
**Read this first.** Until 2026-12-08 the browser evidence stopped at 2026-12-06 (the Mac's disk).
From 2026-12-09 the game is played and photographed on the box's AMD card ("Playing and
photographing on the box" above), and everything below under headings 2 and 3 was done there on
the commits named, with Codex's refinished aircraft. Frame rates there are not product numbers.
The Mac's own pass is at the end of heading 2.

### 1. Mechanical correctness

`tools/arcade/check.sh`: all pass (Mac, and on the box). Types; unit 101; controls 99; arcade 491
checks in 19 files; golden signals 23 of 23 byte-identical (18 on the box: the five real tapes
live on the Mac); kick v2; local assets; 21 flags. The seaplanes' own are 312 checks in eight files:

| File | Checks | What it establishes |
|---|---|---|
| `physics.ts` | 25 | Each airframe reaches the speed it is fitted to, gets off the water, climbs, turns the right way under about 2 g, stalls and sinks; the S.6B swings and the M.C.72 does not; a headwind shortens the run |
| `figures.ts` | 24 | Every number the physics uses is in the record with the same value; every historical figure names its publication; the printed copies in the credits and in this file are current; the notice and the licence statement are there |
| `pilot.ts` | 40 | Arms spread gives one notch after 0.35 s and one more every 0.85 s; both arms up never moves the lever; a quick dip is one notch, a held dip closes; through the real tracker a 0.75 s spread is exactly one notch, a 0.4 s dip exactly one, and arms out while leaning does not re-zero the lean |
| `circuits.ts` | 89 | Each airframe flies a circuit at the full and standard levels and alights cleanly; a full lean held for a minute is a level turn; a lean forward held 45 s levels out; the throttle closed anywhere ends in a clean alighting; the tracker losing the player in a turn levels the wings; the expert can stall her and recover; the estimate of where she would stop is within 3 % of where she does; a touch-and-go within 60 m of the buoy in each aircraft |
| `mooring.ts` | 29 | Through the cast-off, wherever in the bay's mouth she is pointed, and through the walk home from four places, no wing, nose or tail comes within 0.3 m of a pile or 1 m of a neighbour; the cast-off points her into what wind there is |
| `course.ts` | 32 | Flying start, pylons in order, a cut is called and spoils the lap, the wrong way round counts nothing, the water gives the lap up, the clock is right to a tenth; the ghost is where the aircraft was and banks as the path turns. **The Moanara course against that world's terrain**: pylons over deep water 600 m or more from land, legs 450 m or more off it, no turn over 100 degrees, the line in open water; which world gets which course; marks per course; unlocking across both |
| `sorties.ts` | 32 | Whole sorties without a screen, in both worlds: below |
| `telemetry.ts` | 41 | What the sound can read: one propeller speed for drawing, read-out and telemetry; the engine's stop announced once (stepping off, a mishap, an abandoned start); load near 1 on the run and lower at speed; planing and spray on the water only; the air she feels. The cockpit's needles stand where their dials have the reading |

**Whole sorties without a screen** (`sorties.ts`, `_headless.ts`). The same policies the harness
runs in the browser move the same synthetic body, read by the real tracker chain (continuity,
body-input, the standing start) and flown by the real craft logic over the terrain as the game
reports it, in Tidewater's 7 m/s breeze. Not in them: the swim to the float, the fleet's boarding
rule, colliders, waves, anything drawn. 60 sorties take 39 seconds.

| Player | M.33 | S.6B | M.C.72 |
|---|---|---|---|
| Regular, standard aid | 238 s, clean. Run 29.6 s, 736 m, off at 133 km/h. Throttle closed 1.8 km out, alighted at 102 km/h | 248 s, clean. Run 25.7 s, 855 m, off at 209 km/h, swung 7°. Closed 3.2 km out, alighted at 177 km/h | 254 s, clean. Run 22.6 s, 724 m, off at 206 km/h. Closed 3.6 km out, alighted at 182 km/h |
| Newcomer, full aid (does only what the prompt says, leans two thirds, never leans back or forward) | 309 s, clean | 370 s, clean | 376 s, clean |
| Erratic, full aid, three seeds each (twelve mistakes a sortie) | never stuck: 233 to 284 s | never stuck: 253 to 394 s, one go-round | never stuck: 261 to 422 s, one go-round |
| Regular, ten in a row, each in a different wind (calm to 7 m/s from every side) | ten clean, 207 to 240 s | ten clean, 226 to 250 s | ten clean, 237 to 265 s |
| Two laps of the original island | 127.1 s wide, 102.3 s with the turns begun early | 85.9 s, 70.3 s | 131.4 s, 100.3 s (at cruise power) |
| **Moanara** (that world's terrain and course): regular, newcomer, erratic | 238, 309, 233 s, all clean | 248, 370, 394 s, all clean | 254, 376, 422 s, all clean |
| **Moanara**: two laps round both islands, full power | 224.1 s wide, 200.0 s with the turns begun early | 130.8 s, 119.7 s | 118.5 s, 113.2 s |

Faults found by flying these and fixed: the cue to close the throttle came too late for a body
(it now comes three seconds early); a newcomer at full power in a racer turned on a
four-kilometre radius (the game now suggests cruise power once she is up); the newcomer policy
read "arms out to go round again" in the glide prompt as an order; and, on Moanara, the first
course laid there (and the one the world's own record suggested) let a late-turning racer miss
the line and fly into the island.

### 2. Automated play in the browser, through the body layer (`--inject`)

Synthetic player, 220 ms reaction, the real continuity filter and body-input, no keys, no test
hooks. Headless Chrome 149, WebGPU on the box's AMD Radeon (`amd/gcn-4`), 1280 × 720. A run marked
"alone" had the card to itself and ran at 60 frames a second; "shared" ran beside one or two
other games at 38 to 56.

**The original island, commit `3fae9e1`** (the refinished aircraft, the corrected physics, the
refactored craft; the commits after it change no flying). `box-20261209T040112`:

| Run | Result |
|---|---|
| M.33, regular, standard aid (alone) | **PASS, 251 s, no mishap.** Swim 17.4 s, aboard 1.5 s, engine 3.1 s, cast off 8.5 s, full power 1.8 s; run 28.5 s and 690 m, off at 131 km/h, swung 3°; turned back 3.7 km out; throttle closed 1,836 m out at 219 km/h and 94 m; alighted at 100 km/h 374 m from the float; taxied 30 s; stepped off |
| S.6B, regular (alone) | **PASS, 256 s.** Run 25.0 s and 814 m, off at 204 km/h, swung 7°; closed 3.3 km out; alighted at 177 km/h 680 m from the float |
| M.C.72, regular (alone) | **PASS, 274 s.** Run 22.0 s and 687 m, off at 201 km/h, swung 3°; closed 3.7 km out; alighted at 181 km/h 771 m from the float |
| M.33, newcomer, full aid (alone) | **PASS, 325 s.** Fifteen prompts and nothing else; alighted 598 m from the float, taxied 73 s |
| S.6B, newcomer (alone) | **PASS, 389 s.** Alighted at 182 km/h 1,012 m out, taxied 80 s |
| M.C.72, newcomer (alone) | **PASS, 390 s.** Alighted at 185 km/h 1,048 m out, taxied 77 s |
| M.33, erratic, full aid (alone) | **PASS, 244 s.** Swung 47° on the run under a held lean; home with no mishap |
| S.6B, erratic (shared, 43 fps) | **FAIL: not home in eleven minutes.** Four go-rounds, no mishap, never stuck: a new mistake (the policy made one every twenty seconds for ever) spoiled each 35-second approach. The persona now makes twelve mistakes a sortie; rerun below |
| M.C.72, erratic (shared, 41 fps) | **FAIL: not boarded.** The dolphin glided past her place along the float while the arms came up; nothing was on offer and the policy held its arms up for sixteen seconds. The policy now swims back and tries again; rerun below |
| M.33, two laps (shared, 38 fps) | **PASS, 510 s.** 128.1 s wide, then 99.2 s with the turns begun early, beside the ghost of the first; both clean |
| S.6B, two laps (shared, 49 fps) | **PASS, 450 s.** 89.3 s wide, then 75.6 s beside the ghost; both clean |
| M.C.72, two laps at cruise power (shared, 48 fps) | **PASS, 532 s.** 132.4 s wide, then 97.3 s beside the ghost; both clean |
| Keel's five policies (`check.sh --play`) | **All pass** with the seaplanes at their berths: the tour (4 of 4), Breach, the scull and the rowboat each boarded past the moored aircraft, rowed out and back and stepped off by body, and the seams |
| The erratic player again, on `3c5c547` (twelve mistakes a sortie; shared, 31 to 41 fps). `box-20261209T054531` | **All three PASS, no mishap, no go-round, never stuck:** M.33 253 s, S.6B 312 s (alighted at 198 km/h 1,144 m from the float), M.C.72 301 s. The M.C.72 was boarded at the first try |

In every sortie the session counted 16 to 23 active seconds: the swim to the float. The flight
counted none, as it should.

**The Moanara Isles** (a trial merge of this branch at `d3ddd77` with the world branch at
`aa4cfad`, built on the box; nothing merged). The game chose the Moanara course by itself.
`box-20261209T050258`:

| Run | Result |
|---|---|
| M.33, regular (shared, 38 fps) | **PASS, 258 s, no mishap.** Run 28.8 s and 691 m, off at 131 km/h; closed 1.8 km out; alighted at 105 km/h 428 m from the float |
| S.6B, regular (shared, 47 fps) | **PASS, 261 s.** Run 25.0 s and 812 m, off at 204 km/h; closed 3.3 km out; alighted at 177 km/h 702 m from the float |
| M.C.72, regular (shared, 39 fps) | **PASS, 279 s.** Run 22.1 s and 685 m, off at 200 km/h; closed 3.7 km out; alighted at 183 km/h 797 m from the float |
| S.6B, two laps round both islands (shared, 47 fps) | **PASS, 535 s.** 131.2 s wide, then 123.1 s beside the ghost; both clean, both inside her second mark (2:14) |
| M.33, the scenic return card (shared, 44 fps) | The sortie **passed** (256 s) but **the card never got its number**: a fault. A card's clock is run by 02's director; begun by `?flyEvent` nobody ran it, and had it run, the card would have finished at the berth before take-off. Fixed in `65cc137` (she must have flown since the card began; the flag runs its own clock). Rerun on the original island at `bd8ce73` (`box-20261209T065339`): **PASS, and the card ended with its number: at rest 220 m from the mark** |

**Captured runs** (through the frame mirror; the card shared throughout, so the picture can
trail the read-outs by up to two seconds). All six pass, and each left a whole video, a contact
sheet, and a short clip cut by `fly-clips.mjs` at the moments its own log names (the engine
starting and the cast-off at the float, on the step and off the water, the first pylon or the
turn back, the alighting, stepping off at the float):

| Run | World, commit | Result |
|---|---|---|
| M.33 sortie | original island, `6dff7b9` | PASS |
| S.6B, two laps | original island, `6dff7b9` | PASS: 89.4 s wide, 75.6 s beside the ghost |
| M.C.72 sortie | original island, `6dff7b9` | PASS |
| M.33 sortie | Moanara trial build, `72976b6` | PASS |
| S.6B, two laps | Moanara trial build, `72976b6` | PASS: 131.2 s wide, 123.2 s beside the ghost |
| M.C.72 sortie | Moanara trial build, `72976b6` | PASS |

The contact sheets were looked at frame by frame: the dolphin under the float with the hulls
above her, the help card on boarding, the three aircraft at the float as one is cast off, the
wake and spray on the run, "Flying is a rest: no active minutes are counted up here", the lap
clock and the ghost, the islands ahead on the way home, the taxi in beside the pier. The videos
are in the store (`evidence/04-seaplanes/fly-2026-12-09-<world>-<run>-by-body.mp4`, 110 MB in
all); the sheets and three of the clips are in the run's record folder in Context Dumps.

**On the Mac (Metal), for compatibility** (`9e055ff`, 2026-12-09 05:22, one play slot, beside
another session's game: 40 to 56 fps): the M.33, regular player: **PASS, 251 s, no mishap**, with
the box's numbers to the metre (run 28.6 s and 692 m, off at 131 km/h, alighted at 100 km/h 373 m
from the float). And 28 stills with `FLY_LOOK=short` (`.local/evidence/mac-20261209T052138/`):
the three aircraft at the float, the M.33's dry cockpit and her panel with the tachometer hands at
2,200, the S.6B in the air from behind and from her seat, the M.C.72's shadow on the beach and on
the sea bed and her spray on the step. They match the box's pictures; nothing is specific to one
machine.

Browser runs of 2026-12-06 on the Mac (old models, old physics), for the history: `tw-fly` as
Keel left it failed ("still beside the float after 50 s"); the M.33 (251 s) and the S.6B (234 s)
passed; the M.C.72 went round seven times and the newcomer never got into position, both fixed
since and passing above.

### 3. Looked at

Stills taken by `fly-look.mjs` on the box through the frame mirror and looked at one by one:
43 on the original island at `3fae9e1` (`.local/evidence/mirror-test/`), 83 in the Moanara trial
build at `7c382ce` and again at `d3ddd77`; then, waiting for a fresh frame before each, 83 in
the Moanara build at `72976b6`, 82 on the original island at `67eac89` (each set taken again
without the M.33's dry volume), and a last 31 at `cf75346` with the card to itself. Earlier, on 2026-12-08 on
the Mac with the old models: 43 stills, from which five faults were fixed (a see-through M.33
hull, dark cockpit glass in the M.C.72, the M.33's eye point inside her wing, a chase camera
behind the pier at the berth, pylons too small to see).

What the pictures of 2026-12-09 show, with the refinished aircraft:

- **Liveries and materials.** The M.33 in duck-egg blue and silver with her 7, the S.6B in blue
  and silver, the M.C.72 red with brass radiator fields: each reads as paint and metal in
  morning, midday and evening light, with highlights that move with the sun. Nothing is
  self-lit or chalky. The M.C.72's instrument surround is a grey mottled surface: it is so in
  Codex's own Blender render, so it is the model, not the game.
- **Glass.** The windscreens are clear from outside and from the seat.
- **Cockpits and needles.** Panels, seats, sticks and pedals are there. The tachometer hands
  stand differently ticking over and at full power, in the pictures and read back from the parts
  (S.6B 36° then 150° from rest; M.33 slow hand 22° then 79°; M.C.72 both at 72° then 108°), and
  the airspeed and altimeter hands move in the air.
- **Propellers.** Blades can be counted ticking over; at power a pale sweep takes their place.
- **Shadows.** At the float each aircraft's shadow lies on the sea bed under her. Held twelve
  metres up over the beach near midday with the engine at full power, each casts a sharp shadow
  of her own shape on the sand (wings, hull or floats, tail) and no disc from the propeller.
  Held seven metres over the shallows, her shadow lies on the sea bed.
- **A fault found and fixed: a pale, foam-flecked patch on the sea under a low-flying aircraft.**
  The kernel points Tidewater's boat-wake simulation at the craft in hand and scales only its
  height and foam to nothing in the air; the simulation still churned and aerated the water
  under "the boat" in proportion to its speed. The seaplanes now tell it nothing is moving
  through the water while she is off it (`craft/seaplane/module.ts`; no file of the water or the
  fleet was touched). The patch is gone in the next set of stills; her wake afloat is unchanged.
- **Water in the hull.** The M.33's cockpit is dry from above in the calm, the choppy and the
  storm sea, and `dryHull` reads true.
- **A fault found and fixed: a pale strip in the sea along the M.33's side, from above.** It
  showed only once her dry volume was registered every time, and only beside the picture taken
  without it: the volume was a box 0.8 m wide up to 0.64 m above her waterline, where her
  rounded hull is 0.45 m wide, so the engine left the sea out behind the part that stood proud of
  her. It is now a six-sided prism the length of the refinished cockpit tub, inside the hull's
  measured half-widths. Looked at from above, from the float's side, from astern and from ahead:
  the sea beside her is whole, and her cockpit is still dry.
- **A fault found and fixed: her after hull awash at the mooring.** The sea's slope is read at
  one point under each craft, and a moored aircraft followed it as it came. Measured in the page
  over 25 s in each sea: she pitched up to 7° in the bay's ordinary breeze, 12° to 18° in the
  choppy sea and 26° in a storm, and rolled up to 30°. At rest the slope is now taken through
  0.9 s and may add at most 3.5° of pitch and 5° of roll; on the step she answers at once, as
  before. Measured again: pitch −2° to +5°, roll within 5°, in all three seas. Only how she is
  drawn afloat changed; her heave still follows the sea (about half a metre either way in the
  ordinary breeze at the float).
- **On the step.** Spray leaves the hull and the float steps and a wake trails each aircraft.
- **Berth, cast-off, cameras.** The quay camera shows her against the village; the cast-off
  clears the float; the chase camera behind her in the air shows her small at speed (the camera
  is 18's now); the cockpit view sits behind the screen with the panel below.
- **The course.** The pylons at 32 m read as marks at 600 m; in the Moanara build the first
  pylon stands off the east head with Nui behind it and the line's marks run out to sea.
- **Two things the pictures taught about the pictures.** Two labelled marks lay on top of each
  other when both were behind the camera (the default interface draws every such mark in one
  place: asked of 07 and the kernel; ours no longer meet). And with the box's card shared, the
  frame mirror delivered its picture up to a second late, so stills taken half a second after a
  change of view showed the view before; the mirror now waits for a fresh frame, and a probe
  confirmed the game itself was right.

Not looked at: an alighting and a walk home in motion, the ghost aircraft's material beside a
real one in play, the notch toasts in sequence. Those are in the captured runs.

### 4. What a person must judge

In `COORDINATION/HUMAN_TEST_ADDITIONS.md` (04-seaplanes, six groups): whether a sortie can be
flown from the prompts alone; whether the notches can be hit and the dip is easy on the knees;
whether leaning back to lift off strains; whether a held turn is comfortable with the horizon
level; whether flying is restful and the note about active minutes reads as honest; whether the
three feel different in the hands; whether the course is the right size and the ghost helps;
whether the two gentler events are worth keeping; and, added on 2026-12-09, whether the
refinished paint, glass, needles, propeller sweeps and shadows look right to an eye that knows
the aircraft, and whether sixteen kilometres round the Moanara Isles is a lap worth flying.
<!-- evidence:end -->

## What the other prompts need

- **02 The Current:** the cards above; `needs.chapter` 4 (M.33 cards) and 6 (racers);
  `arcade.flyCourse.unlocked(craft, chapter)`; the scenic return is meant for the end of an outing.
  The pylon-lap card's `seconds` and `needs.room` follow the course of the world in play.
- **06 Sound:** "What the sound can read" above, and `DECISIONS.md` (04, 2026-12-09). `figures.ts`
  `ENGINES` says what each engine was and how fast it turned.
- **07 Glass:** the gear-sheet option (`progress.section('fly').assist`); number slot key
  `fly:lap` (`timer` in free flight, `big` in the event) and `fly:event`; the notch name is in the
  gauges row `power`; the read-out's rpm bar is now the propeller's speed; labels `fly:next`,
  `fleet:home`; ghost marker `fly:ghost`. Asked of you: marks behind the player are all drawn in
  one place (`REQUESTS.md`, 2026-12-09).
- **08 The Bay:** the pylon look (the kit's pylon at `scale` 8, the line's marks at 5); an
  evening for the scenic return; one of these aircraft low across the bay is `Seaplane` with
  `assist` and a scripted stick, or simply a ghost run.
- **09 Playtest Lab:** `fly-sortie.mjs` (`FLY_PLANE`, `FLY_PERSONA`, `FLY_SEED`, `FLY_EVENT`) and
  `fly-lap.mjs`; the personas in it are 04's own stand-ins for yours; rival laps as above, per
  course. `fly-box.sh` and `fly-mirror.mjs` are the harness on the box until you make it one
  command; the line in `tools/playtest/lib/browser.mjs` (`43cc261`) is a change to your file.
- **12 Crew:** `seats.ts`; the refinished files have seats of their own to fit pilots to.
- **18 Flight:** `docs/arcade/18-flight.md`. From here: the tests in `test/arcade/seaplane/` pin
  what a body flies with; `Sortie.rev`, `load()`, `planing()`, `sprayAmount()` and `air()` read
  only `s.power`, `s.airspeed`, `s.v`, `s.mode`, `s.waterLoad` and `s.waterDrag`; the system in
  `craft/seaplane/module.ts` zeroes the fleet's wake proxy while `s.mode` is `'air'`.
- **First Light:** `REQUESTS.md` (04, 2026-12-09): two model files over 5 MB; three kernel or
  harness commits made here (`4cee166`, `43cc261`, `3ba73c7`); the Moanara world needs nothing
  reconciled in 04's directories. `docs/arcade/FLAGS.md` is regenerated on this branch (two flags
  added); `fly-snapshot-server.sh` and `fly-box.sh` may belong in `tools/arcade/`.

## What is left

1. **A person.** Everything under "What a person must judge". No person has flown these.
2. **The Mac** has had a compatibility pass (one sortie, 28 stills), not the full set, and no
   frame-rate, memory or loading measurement of the seaplanes alone: every Mac run so far shared
   the machine.
3. **The erratic player in the racers** is the least certain thing here: see the two failures
   and their reruns under heading 2. Twelve mistakes a sortie is this record's definition of
   erratic; a player who never stops making them does not get an S.6B down in eleven minutes.
4. **A newcomer stops short.** Following the cue, the newcomer alights 0.6 km (M.33) to 1 km (the
   racers) from the float and taxis for 75 seconds. The cue's lead (three seconds) could be less.
5. **The M.C.72 on the original island's course** is flown round at cruise power at the standard
   level (her full-power turn at 60° is 2.7 km wide). On Moanara she races at full power.
6. **Still not done, on purpose or by ownership:** the chase camera is not kept out of the float
   and the pier, and how the aircraft feel in the air and on the stick is 18's now; no sound
   (06); rival laps (09); evening light for the scenic return (08); the director that offers the
   cards (02); the S.6B's throttle lever, the cockpit covers and the gauges the game does not
   model are still.
7. **The two gentler events** work mechanically (a touch-and-go within 60 m of the buoy in each
   aircraft without a screen; the scenic return flown in a page, above). The touch-and-go has not
   been played in a page, and whether either plays well is a person's to say.
8. **The world merge** is First Light's. When it lands: fly `fly-lap` once in each world, and
   look at the Moanara course's stills again with the real merge.
