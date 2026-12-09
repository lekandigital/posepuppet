# 18 Flight: flying the three seaplanes as War Thunder is flown (record)

Asked for by Lekan on 2026-12-09 ("Tidewater — War Thunder Aircraft Flight Replication"): Mouse Aim
with a Virtual Instructor, War Thunder's keys, its camera, then Arcade and Realistic flight, engine
response and simple damage, in two phases, without changing the water. Not one of the numbered
prompts; it took the next free number. Run by Claude Fable 5.2 from the MacBook M5, with every
test, every browser flight and every picture made on the box (its AMD card; the RTX 3090 Ti was
never asked). Two helpers (Claude Fable 5.2, reading only) digested nine of the eleven research
reports. Branch `game/18-flight`, made from `game/04-seaplanes` at `3fae9e1`, with 04's later
commits merged (`a9576f6`, up to `d3ddd77`).

The rules everyone works to are in `CONTRACT.md`. This file is the record: what was built, why it
is built that way, what each level of evidence shows, and what is left.

**Status: Phase 1 (controls, camera, the flying itself) is built and flown in the browser; Phase 2
(Arcade and Realistic flight, engine, feedback, damage) is next.** The sections marked *Phase 2*
below say what exists so far and are completed as that work lands.

## What was built

| | Where |
|---|---|
| Vectors and quaternions, exact springs and decays (no engine) | `src/arcade/flight/vec.ts` |
| The airborne aircraft as a rigid body, on 04's airframes | `flight/model6.ts` |
| The Virtual Instructor: an aim in, three control surfaces out | `flight/instructor.ts` |
| Simulation presets: Arcade, Realistic (provisional until Phase 2) | `flight/modes.ts` |
| Who flies her and with which model; the hand-overs to and from 04's water model | `flight/flyer.ts` |
| Keys, mouse, pad; profiles; settings; who has the aircraft | `flight/controls.ts` |
| The camera | `flight/camera.ts` |
| The two marks (the aim's ring, her nose's cross), behind a renderer seam | `flight/reticle.ts` |
| The flight controls sheet (K) | `flight/sheet.ts` |
| The page: wraps each `fly` craft, places the camera, state block, harness hook | `flight/module.ts` |
| URL flags | `flight/flight.flags.ts`: `flyControls`, `flyProfile`, `flyMode`, `flyHarness`, `flyDebug` |
| A flight by mouse and keys in the browser: stills, samples, a film | `tools/playtest/policies/wt-fly.mjs` |
| Tests | `test/arcade/flight/{mouseaim,controls,camera}.ts` and `_fly.ts` (a real `Sortie` with a flyer, no screen) |

One edit to a file of another owner: in 04's `Sortie.ts`, the fixed step of the `free` phase calls
`this.flyer.substep(this, h)` when a flyer is set, in place of its two lines `assist(); flightStep();`
(five lines, labelled `18-flight`). With no flyer, or for a body, those two lines run exactly as before.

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
- **The body.** A body flies through `Pilot.ts` and `assist()` and 04's point-mass model, as before.
  04's 318 seaplane checks pass unchanged on this branch.
- **The interface.** No new HUD, no instruments. Two small marks and one settings sheet (below).
- **The kernel and the fleet.** Nothing in `kernel/`, `world/Fleet.js` or `index.ts` is edited.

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
| Slows the build-up of g near the structure's limit | `rules.gMax`, `gMin` |
| Compensates engine torque | The torque's roll is met with aileron |
| Optional restriction of control near the ground | `groundAssist` (a switch): a sink limit that falls with height, bank limited within a few spans of the surface |
| A key held with Mouse Aim on takes that axis; the aim is kept; releasing returns to it | `cmd.manual`: a held channel is the player's; released, it is handed back over 0.18 s without a jump |
| Opposite keys on one axis cancel to zero (since 21 April 2026) | They do, and still hold the axis |
| Mouse Aim aligns the aiming reticle, not the zero-lift line | The nose that is brought onto the aim is the fuselage's, the one that is drawn and marked |

Two things are this game's own and are said so in the sheet:

- **Small corrections downward are pushed for, large ones rolled over and pulled for.** Under 24
  degrees she pushes (to no more than `rules.pushG`); beyond, she rolls onto her back and pulls.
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
themselves, with the Instructor only guarding the stall and the spin (War Thunder's "Simplified");
the guard can be switched off. *Mouse joystick*: the mouse is the stick. *Gamepad*: left stick the
stick, right stick the rudder, triggers the throttle, right bumper zoom, left bumper and right stick
to look; under Mouse Aim a moved stick takes its axis exactly as a key does. *Classic*
(`?flyControls=classic`, or "Use the old keys"): 04's keys, exactly as they were; this layer does nothing.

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

Every figure in `CAMERA` is this project's choice inside the research's starting ranges (it found
no published War Thunder camera constant and measured none), and is data so that it can be fitted to
recordings later. One figure is outside the research's range on purpose: the distance is 2.4 spans
(its range was 1.2 to 2), because at 2 spans the aircraft fills a third of the picture's width.

## The marks and the sheet

Two marks, and nothing else new on the screen: a ring where the aim is and a small cross where her
nose is, both white with a dark edge (so they read on sky, sea and dusk alike, light scheme or
dark). A mark that is off the picture waits, fainter, at the edge it is nearest. They are drawn by
`flight/reticle.ts` because they are part of the control and had to exist before 07 Glass does;
they sit behind a renderer seam (`reticle.attach(renderer)`), so Glass replaces them without
touching this layer. The shapes are this game's own.

The sheet (K) holds the preset, the profile, the mouse, the Instructor's switches, the camera and
every key. It is one file with no dependencies, light and dark from the system's colour scheme.
Settings are saved with the player's progress (`progress.section('flight')`).

## Evidence

**1. Proven without a screen (Node, on the box).** `tools/arcade/check.sh`: all pass, 606 arcade
checks in 22 files, of which 115 are this layer's.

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
