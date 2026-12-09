# 01 The Verb: surge and breach (record)

Prompt 01 of the Tidewater game package, run by Claude Fable 5.2 on 2026-12-06, 12-08 and 12-09.
Branch `game/01-verb`, from tag `game-keel-v1`. No helpers were used.

The verb: kick in rhythm and a surge builds in three tiers; squat and the dolphin dives and a coil
winds; stand up fast and it bursts out of the sea. How high, how cleanly it re-enters and how many
leaps are chained is the skill. This file says what was built, the numbers and why, what each level
of evidence shows, and what only a person can judge.

**Nothing here says the verb is fun or feels good.** No person has played it. Every result is from
unit tests, from synthetic players through the real input chain, or from frames I looked at.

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
