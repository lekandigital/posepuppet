# 01 The Verb: surge and breach (record)

Prompt 01 of the Tidewater game package (v2), run by Claude Fable 5.2 on 2026-12-06 on the MacBook
M5. Branch `game/01-verb`, from tag `game-keel-v1`. No helpers were used.

What the verb is: kick in rhythm and a surge builds in three tiers; squat and the dolphin dives and
a coil winds; stand up fast and it bursts out of the sea. How high, how cleanly it re-enters and
how many leaps can be chained is the skill. This file says what was built, the numbers and why,
what each level of evidence shows, and what only a person can judge.

**Nothing here says the verb is fun or feels good.** No person has played it. Every result is from
unit tests or from synthetic players through the real input chain.

## 1. What was built, and where

| Part | Where | In one line |
|---|---|---|
| The burst signal | `packages/body-input/src/legs.ts` (new); a few lines in `pipeline.ts`, `types.ts`, `index.ts` (frozen: commit `35466e2`, `kernel(request):`) | The `legs` block (`crouchRate`, `squatDepth`, `burst`, `hops`) and `swim.quality`, relative to the player's own calibration. Opt-in: `cfg.legs.on` |
| The launch, the air, the entry, the skip | `src/dolphin/sim.ts`: `setVerb`, `launch`, `hop`, `boostLaunch`, `setVerbCruise`; constants `VERB_SIM` | Opt-in. Off (the default), the replay digest is the Keel tag's |
| The breach camera | `src/dolphin/cameraRig.ts`: `beginBreachShot`, `endBreachShot`, `diveClose`, `levelInAir`; constants `BREACH_CAM` | Opt-in. A cut at the burst to a lens floating at the waterline beside the leap |
| The dive from the player's own squat; C on the keyboard | `src/input/swimControls.ts`: `setVerbModel` | Opt-in |
| The state machine | `src/arcade/verb/core.ts` | Surge, coil, burst, entries, chains, skips. Pure: no engine, no clock |
| Calibration and the sea trial | `src/arcade/verb/calibration.ts` | The object, the trial, the floors, following the player. Pure |
| Every number | `src/arcade/verb/tuning.ts` | `VERB`, `ASSIST`, `FRAMING`, `TRIAL` |
| The wiring | `src/arcade/verb/module.ts`, `events.ts`, `verb.flags.ts`; `src/arcade/body/BodyLayer.ts` (`setVerbConfig`, `framingSeen`) | Signals in, bus events out, the default interface slots, state for the harness, `arcade.verb` |
| Breach | `src/arcade/play/Breach.ts`, `breach.module.ts` | Played by squat and stand; a clean entry keeps the round open for a chain; still the game behind the Breach button |
| Three events | `src/arcade/events/verb/cards.ts`, `module.ts` | `breach-line`, `deep-hold`, `porpoise-sprint`: cards for 02's director, and a stand-in that runs one on request |
| Tests | `test/arcade/verb/{legs,sim,core,calibration,breach,events}.ts` | 185 checks in six files |
| Policies | `tools/playtest/policies/verb-*.mjs` | Minimal personas and the shared player (`verb-personas.mjs`); eleven policies |

### The move, as built

1. **Rhythm.** Each counted kick carries a quality (its depth against the player's own kick, its
   steadiness, its cadence against the player's own). The surge `S` (0 to 3) gains 0.18, 0.13 or
   0.10 times the quality per kick depending on the tier it is in: about 6, 14 and 24 full kicks to
   ripple, swell and surge. A kick under quality 0.3 is a weak kick: it adds its little and does not
   keep the rhythm alive. When the rhythm stops `S` holds 1.5 s and falls 0.5 a second. A dive, a
   launch and the air hold it. The tier sets the cruising speed: 5, 6.5, 8, 9 m/s.
2. **Dive.** The squat is read from leg bend (hips coming down toward the ankles), as a fraction
   of the player's own squat. Past 0.14 the squat-begins cue is published; past 0.35 the dolphin
   sinks (fully from 0.7) and the coil fills: 1.2 s at 70% depth or more, slower and to a lower cap
   for a shallower squat. Nothing is gained by holding longer.
3. **Burst.** The legs detector fires when a coiled squat's depth falls by 40% within 0.45 s of the
   stand starting, about 100 ms after a synthetic body begins to stand. Its power is the peak
   standing speed over the player's own, divided by the square root of the squat's depth, clamped
   0.5 to 1.2. The launch leaves the water with `V_MAX × tier factor × coil × power` of vertical
   speed (plus a tenth for both arms thrown up, plus up to a twentieth for a rising swell), capped at
   9.8 m/s, which is 6.0 m.
4. **Launch.** The dolphin turns its nose 68° above the horizon at 7.5 rad/s and climbs so that
   any dive of 3 to 5 m surfaces in about 0.7 to 0.85 s, then leaves the water ballistic.
5. **Air.** Height counts up beside the dolphin. Above 5 m/s of exit speed the top is slowed by
   up to 42% (a breath: about a third of a second more). A lean past 0.6 spins the dolphin about its
   long axis at 7 rad/s; letting go finishes the turn it is in. The nose follows the arc only while
   the player is tall and still: form is lost by crouching (past 0.25 of the squat) or leaning.
6. **Entry.** Clean when the nose is within 25° of the line of fall and the roll within 0.6 rad of
   a whole turn; otherwise flat. Clean keeps 90% of the speed and costs one tier of surge; flat
   keeps 35%, throws a wall of spray, and takes the whole surge and the chain. Full assist forgives
   anything but a hard lean.
7. **Chains.** A burst within 8 s of a clean entry continues the chain; air in a chain is scored
   times 1 + 0.25 per link; a chain of three is a run.
8. **Porpoising.** At ripple or better and within 1.6 m of the surface, a quick dip of 30 to 50%
   of the squat that comes back within 0.95 s is a hop: the dolphin skips in a low arc and gains
   0.7 m/s, up to 2.5 m/s above its cruise, held while the skips keep coming.
9. **Framings.** Full body: as above. Waist-up and seated: the dive is the forward fold of the
   trunk (60° reads as 1.0), the burst is sitting tall fast or both arms thrown up while folded.
   Chosen from landmark visibility in the first second after the standing start; `?framing=`
   forces it. Each framing has its own calibration.
10. **Assists.** The simulation's own `full`, `standard`, `expert` (keys 1, 2, 3; `?assist=`).
    Full: soft entries, a 10 s chain window, a 2.2 s hold, the coil 25% faster, wider kick windows.
    Expert: a 6.5 s window, a 1.2 s hold, tighter kick windows, no float back to cruising depth.
    No assist changes what the top tier is worth.
11. **The sea trial.** On a new profile, after the standing start: lean one way, lean the other
    (3.2 s each), swim (13 s), squat and hold (measured raw), stand, squat again, stand (this one is
    played, and is the first breach), both arms up. It always ends: a step not done within 9 s
    keeps the value it had. Values have floors. Afterwards each value moves toward the 80th
    percentile of what the player does, at most 12% an outing.

### Where it departs from the specification, and why

| The specification | What was built | Why |
|---|---|---|
| The squat is the `crouch` axis | Leg bend (hip to ankle), with the crouch axis as the fallback | A 0.25 torso-ripple kick reads 0.19 on raw crouch, a third of a squat, which is exactly a porpoising hop. On leg bend it reads 0.008 |
| Tier factors 0.35, 0.55, 0.75, 1.0 | 0.47, 0.67, 0.85, 1.0 | The first set gives 0.26, 1.2, 2.6 and 5.0 m: the dolphin leaves from 0.4 m under the mean. The second gives the specified 0.8, 2.0, 3.5, 5.0 m |
| Power = standing speed over calibrated | …divided by the square root of the squat's depth | "A shallow squat must work nearly as well as a deep one": at 60% depth, the same pace keeps 0.84 of the power instead of 0.64 |
| Stand to surface 1.0 to 1.4 s | 0.83 to 1.03 s played | The synthetic body's burst fires 0.1 s after it starts to stand; a person's will be later. `LAUNCH_RISE_S` 0.7 is the knob (0.55 measured 0.72 s). A person must say |
| Swell bonus up to 10% | Up to 5% of speed (about 10% of height) | 10% of speed was 21% of height, from luck |
| Height above the waterline | Above mean sea level | Against the local wave the same leap read 3.2 to 4.6 m |
| Weak kicks add in proportion | …and do not keep the rhythm alive | Otherwise 40 s of half-depth kicking reached ripple and went on climbing |
| Calibration from "two unhurried squats" | A hold, then "stand up, fast", twice | The burst is scored against the player's own FAST stand; an unhurried one would make every burst 1.2 |
| The cut happens at the burst | As specified | The lens rides the water it floats on (0.07 s lag): a slow follow put it under a swell for 1.5 s at the top of a leap |
| The breach line "is built from runs" | The number is the metres of air in the best chain (a lone leap is a chain of one) | Keeps Breach's plain number and rewards chaining |

The top of 6.0 m: IFAW gives 6 m as the height bottlenose dolphins leap in the wild; Guinness
World Records lists 7.92 m for trained animals.
