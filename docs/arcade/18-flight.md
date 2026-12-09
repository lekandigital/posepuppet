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
the box. No person has flown it, and nothing was measured against War Thunder.** Phase 3 is a plan
only (at the end). The Phase 1 checkpoint is tag `flight-phase1` (`0b23c25`). What each research
report asked for and what became of it is `18-flight-coverage.md`.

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
| URL flags | `flight/flight.flags.ts`: `flyControls`, `flyProfile`, `flyMode`, `flyBody`, `flyHarness`, `flyDebug` |
| A flight by mouse and keys in the browser: stills, samples, a film | `tools/playtest/policies/wt-fly.mjs` |
| Tests | `test/arcade/flight/{mouseaim,controls,camera,modes,damage,energy,body,handling}.ts` and `_fly.ts` (a real `Sortie` with a flyer, no screen): 254 checks |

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
| Optional restriction of control near the ground | `groundAssist` (a switch): a sink limit that falls with height, bank limited within a few spans of the surface |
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
- **Ground assistance uses 04's hold-off.** Above 1.5 times her stalling speed she is held 3.5 m off
  the water (04's flying aid does the same); slower, with the throttle closed or the aim below the
  horizon, she is let down at 1.4 m/s. With the power on and the aim not below the horizon she is
  not let down at all (the climb away after lift-off). It can be switched off; then a dive at the
  sea ends in the sea.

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
recordings later. One figure is outside the research's range on purpose: the distance is 2.4 spans
(its range was 1.2 to 2), because at 2 spans the aircraft fills over a quarter of the picture's
width and at 1.2 nearly half; at 2.4 she is a little under a quarter.

## The marks and the sheet

Two marks, and nothing else new on the screen: a ring where the aim is and a small cross where her
nose is, both white with a dark edge (so they read on sky, sea and dusk alike, light scheme or
dark). A mark that is off the picture waits, fainter, at the edge it is nearest. They are drawn by
`flight/reticle.ts` because they are part of the control and had to exist before 07 Glass does;
they sit behind a renderer seam (`reticle.attach(renderer)`), so Glass replaces them without
touching this layer. The shapes are this game's own.

The sheet (K) holds the preset, the profile, whether a body may take her and what it flies, the
mouse, the pad, the Instructor's switches, the camera and every key. It opens whoever is flying. It is one file with no dependencies, light and dark from the system's colour scheme.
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
| `limiter`, `pushing`, `ground` | what is limiting her (`alpha`, `g`, `ground`, `spin`); pushing instead of rolling over; the ground assistance's share |
| `stall`, `buffet` | 0 flying to 1 fully stalled; 0 to 1 as the wing nears its stall |
| `speedOverLimit`, `loadOverLimit` | her speed over her never-exceed speed; her load over her limit |
| `damage` | `airframe`, `engine`, `stress`, `flutter`, `failed`, and what is left: `power`, `control` |

Events: `flight:control { craft, by, profile, preset }` when the body or the conventional controls
take her; `flight:strain { craft, on }`; `flight:flutter { craft, on }`; `flight:damage { craft,
part, level, cause }`; `flight:failure { craft, cause }`. 04's own events and `telemetry()` are
unchanged, and `telemetry().rev` and `.rpm` carry the propeller's speed in the air.

## Evidence

**1. Proven without a screen (Node, on the box).** `tools/arcade/check.sh`: all pass, 745 arcade
checks in 27 files; 254 of them, in 8 files, are this layer's, and 04's own are unchanged. (On the
box the golden-signals check compares 18 streams, not the Mac's 23: the others need tapes that are
kept on the Mac only. It was not run on the Mac.) In a trial merge with the Moanara world
(`fly-box.sh trial`, 04's tool): the flight and seaplane checks and the archipelago's own 18 pass.

- `flight/mouseaim.ts` (63): each aircraft, Arcade and Realistic, through 04's real `Sortie`: off
  the water under Mouse Aim; settles on the aim wings level; a 5 degree step; a 90 degree turn
  (banks, pulls, lags, rolls out level); a reversal (ailerons over at once, unloaded through level);
  6 degrees down pushed, 70 degrees down rolled over and pulled; over the top of a loop; a held roll
  key and its hand-back; the approach to the stall; a dive at the sea with and without ground
  assistance; an alighting judged by 04's rule.
- `flight/controls.ts` (33): the defaults and where they come from; who is flying; the throttle and
  the engine key; the mouse as aim, as view and as stick; keys over the Instructor; opposing keys;
  the pad; saved settings made whole.
- `flight/camera.ts` (19): framing; the view follows the aim; the horizon's share of her bank; no
  flip over the top; a steady hand goes right round; free look, look back, zoom, cockpit, eased
  changes; inertia; the sea and the ground; 30 / 60 / 120 frames a second; shake only from real causes.
- `flight/modes.ts` (20): the table above. `flight/energy.ts` (20): the physics list above.
- `flight/damage.ts` (25): the rule (time above the limit; gone when eased; Arcade unbreakable;
  flutter; hard arrivals; mending), and in flight: the Instructor's hardest turn stays inside her
  structure; the stick hauled back out of a fast dive strains or breaks her in Realistic and not in
  Arcade; a power dive past her never-exceed speed; hurt, she rolls and flies more slowly and still
  answers the aim.
- `flight/body.ts` (21): 04's body sorties on the rigid aircraft, both presets.
- `flight/handling.ts` (44): by hand with no Instructor (a roll at 04's rate, a loop held at three
  and a half g, inverted flight, a steady sideslip); a spin and the Instructor's recovery from it in
  four to five seconds, and no spin in Arcade; an accelerated stall; level acceleration; the
  throttle; a glide and an alighting with the engine stopped; Mouse Aim from her back, with the
  stick and rudder keys, held to twelve degrees of bank six metres up, and off the water in a
  crosswind; torque; and the step size (the game's 120 steps a second against 240: 0.7 m apart
  after 900 m flown; the same run identical to the last digit).

**2. Flown in the browser (the box, headless Chrome 149 on the AMD card, hardware WebGPU, 60 frames
a second with the frame mirror).** `wt-fly.mjs` with real key events and mouse counts:

*(filled in at the Phase 1 checkpoint: see "Phase 1 checkpoint" below)*

**3. Looked at.** Stills and contact sheets of every stage of the set piece. Found by looking, and
fixed: a steady pull did not carry the aim over the top (the camera re-levelled under the hand); an
on-water hint named 04's key.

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
