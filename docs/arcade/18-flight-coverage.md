# 18 Flight: coverage of the eleven research reports

This table says how much of what the eleven War Thunder research reports ask for has been built on
branch `game/18-flight`, as the code stood on 2026-12-09 at commit `580d468`. It was made by reading
the code and its tests, not the record: a row is `Built` only where the thing was found in a file,
and `Where` says which. Nothing was run to make it, so "tested" below means a test exists that
asserts it, not that this reader saw it pass. Nine reports are covered through two digests (their
row IDs A-001 to A-118 and B-001 to B-140 are kept); DR-WT-02 and DR-WT-03 were read in the
original and their rows are numbered C- and D-.

The table was first made at `f3f7a02`. The 59 rows that commits `012f39e` and `580d468` touch were
checked again against the code and are brought up to date; the others stand as they were. Three
later commits (to `a46fb2e`: a refused pointer lock is not an error, the record's check counts, a
`--headed` option in `wt-fly.mjs`) change no row. The rows about browser evidence (A-015, C-009, C-065) and the rows the last changes touch
(the camera's distance, the ground assistance: D-006, A-082, C-022, C-056) were brought up to date by
hand on 2026-12-09 at `43582b2`, after the final browser flights; the counts below include them.

**Status** is one of:

| Status | Meaning |
|---|---|
| `Built` | The code does it. `Where` names the file and the function or test. |
| `Partly` | Some of it is built. The Note says what is and what is not. |
| `Deferred (Phase 3)` | Lekan deferred it, or it is advanced work nobody asked for now. |
| `Excluded by Lekan` | The brief rules it out. The Note names the section. |
| `Already there (04)` | It existed in the older seaplane code (prompt 04) and was kept. |
| `Not done` | In scope, not excluded, not deferred, and not built. |
| `Not applicable` | It does not apply to these aircraft or this game, or it is a statement and not a feature. |
| `Needs War Thunder` | A measurement or calibration against the real game. Nobody has made one. |

**Where.** A bare file name is in `apps/tidewater-dolphin/src/arcade/flight/`. `test/x.ts` is
`apps/tidewater-dolphin/test/arcade/flight/x.ts`. `04` before a name means 04's seaplane code in
`apps/tidewater-dolphin/src/arcade/craft/seaplane/`.

**The brief.** `BRIEF.md` is Lekan's brief of 2026-12-09 (kept in Context Dumps, `2026-12-09/Tidewater
War Thunder flight run (2026-12-09)/`). Sections cited: §2 the aircraft are preserved, no rigging
(lines 42 to 58); §4 input methods, mouse and keyboard before advanced peripherals (90 to 106); §6
no new HUD or cockpit instruments (134 to 142); §10 basic engine behaviour, no audio generation, no
thermodynamics (209 to 227); §11 simple damage (229 to 247); §12 the water is not changed (251 to
273); §13 other workstreams, the sound among them, are left alone (275 to 288); Phase 3, the
deferred list (290 to 307).

**Three rules used throughout.**

- A digest row that draws on several reports is listed once, under the first report its Source
  column names.
- The reports' numbers are search ranges and priors, not War Thunder constants. "Inside the
  report's range" means only that. No value here is claimed to match War Thunder.
- A comparison with War Thunder itself is `Needs War Thunder` even where a local test measures the
  Tidewater side; the Note then names that test.

## Summary

379 rows: 258 from the digests, 67 for DR-WT-02 and 54 for DR-WT-03.

| Report | Rows | Built | Partly | Not done | Already there (04) | Deferred (Phase 3) | Excluded by Lekan | Not applicable | Needs War Thunder |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| DR-WT-01 | 50 | 20 | 13 | 1 | 6 | 2 | 3 | 3 | 2 |
| DR-WT-02 | 67 | 45 | 9 | 0 | 0 | 5 | 0 | 3 | 5 |
| DR-WT-03 | 54 | 28 | 8 | 1 | 2 | 4 | 4 | 1 | 6 |
| DR-WT-04 | 33 | 15 | 12 | 0 | 1 | 5 | 0 | 0 | 0 |
| DR-WT-05 | 21 | 9 | 5 | 0 | 0 | 5 | 0 | 1 | 1 |
| DR-WT-06 | 40 | 4 | 7 | 0 | 12 | 13 | 0 | 2 | 2 |
| DR-WT-07 | 17 | 1 | 2 | 1 | 0 | 0 | 13 | 0 | 0 |
| DR-WT-08 | 32 | 13 | 7 | 0 | 0 | 3 | 7 | 1 | 1 |
| DR-WT-09 | 30 | 9 | 7 | 0 | 3 | 3 | 7 | 0 | 1 |
| DR-WT-10 | 21 | 1 | 0 | 0 | 0 | 19 | 0 | 0 | 1 |
| Follow-up | 14 | 4 | 2 | 0 | 0 | 2 | 1 | 0 | 5 |
| **All** | **379** | **149** | **72** | **3** | **24** | **61** | **35** | **11** | **24** |

A `Partly` row is not always something owed: where the part that is missing is itself deferred,
excluded, a stated choice or a War Thunder measurement, the Note says so. The three `Not done`
rows are an optional curve (A-063) and two choices the record now states (D-015, B-055).

## DR-WT-01: Arcade, Realistic and Simulator flight-model differences

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| A-001 | One shared aircraft-specific six-degree-of-freedom solver for all modes; no separate Arcade solver | Built | `model6.ts` airStep; `flyer.ts` substep | One rigid-body model flies both presets in the air; a preset only fills `Tune`. On the water she is 04's model in both. With `flyBody=classic` a body flies 04's point mass instead. |
| A-002 | Simulation preset independent of control scheme | Built | `modes.ts` PRESETS; `controls.ts` FlightSettings; `test/mouseaim.ts`, `test/modes.ts`, `test/body.ts` | Mouse Aim, direct controls and a body are each flown in both presets in tests. The mouse joystick is tested only as far as the stick. |
| A-004 | Aircraft data separate from the solver; one definition per aircraft for every mode; modes own only deltas | Built | 04 `FlightPhysics.ts` AIRFRAMES; `model6.ts` HANDLING; `damage.ts` STRUCTURE; `modes.ts` | Three tables per aircraft, not one file. Presets hold only multipliers, switches, the Instructor's rules and, for Arcade, each aircraft's thrust help. |
| A-005 | No global Arcade multiplier | Built | `modes.ts` PRESETS.arcade (`boost`); `flyer.ts` substep; `test/modes.ts`, `test/handling.ts` | Arcade's thrust help is per aircraft and by speed: 1.32 when slow for all three, and at top speed 1.21 (M.33) or 1.26 (the two racers). There is no speed or all-forces multiplier. Control power is still one factor (1.2) for all three: see A-056. The record's measured ratios are 1.07 to 1.08 in speed, 1.35 to 1.40 in climb and 1.13 round a turn. |
| A-006 | Per-step order: input, control scheme, Instructor or direct, actuators, mode parameters, solver, integrator, damage | Built | `flyer.ts` substep | In the air: what damage leaves her, Instructor or direct guard, engine, gusts, `airStep` (surface rates, forces, integration), `damageAir`, then 04's state is brought in step. |
| A-007 | Body tracking gives a normalised pilot command; it never writes pose or coefficients | Already there (04) | 04 `Pilot.ts` pilotStep; `instructor.ts` followAid | 04's stick and lever are kept. With the rigid model a body's stick goes through 04's `assist()` and then `followAid()` to the surfaces. |
| A-008 | A change of control profile must not alter aerodynamic coefficients; only the preset may | Built | `flyer.ts` substep | `Tune` comes from the preset and from damage only. One exception by choice: `bodyModel: classic` gives a body 04's point mass. |
| A-015 | Audit before coding (branch, commit, files); afterwards a report of the tests actually run | Built | `docs/arcade/18-flight.md` (Evidence; Commits, and how to merge) | The record names the branch, the base commit, the files, the Node tests with counts and every browser run with its result, the failed ones and the wrongly passed ones among them. |
| A-016 | Arcade mission code (`src/arcade/`) must not own the aerodynamic Arcade mode | Not applicable | | The report guessed at the layout. Here `src/arcade/` is the whole game layer; the preset is its own file, `flight/modes.ts`. |
| A-017 | Rigid-body equations of motion in body axes | Built | `model6.ts` airStep | Forces are integrated in world axes (the same thing), moments in body axes with the coupling terms of a diagonal inertia. No product of inertia. |
| A-038 | Keep aerodynamic damping physical; put extra settling in the control loops; Arcade damping only if measured | Built | `model6.ts` airStep (`clp`, `cmq`, `cnr`); `instructor.ts` instructorAir | Damping derivatives are the same in both presets. The Instructor adds rate feedback on all three axes. |
| A-044 | Torque and gyroscopic effects: off in Arcade, off in Realistic, on in Simulator | Partly | `modes.ts` (`tune.torque`); `model6.ts` airStep (`torqueRate`); `test/handling.ts` | Arcade 0. Realistic 1: torque is felt and the Instructor meets it under Mouse Aim (all three now tested in the air). That is not the preset the report cites; the record now states it as a choice and why (DR-WT-04 and 05 want it felt). No gyroscopic term at all. |
| A-046 | Arcade engine heat: automatic cooling, forgiving | Deferred (Phase 3) | | No thermal model (brief §10 and the Phase 3 list). |
| A-049 | Fuel: finite in Realistic, generous in Arcade | Deferred (Phase 3) | | No fuel is modelled (Phase 3 list). |
| A-051 | Arcade power as a curve of altitude, speed and rpm | Partly | `modes.ts` PRESETS.arcade (`boost`); `flyer.ts` substep | A curve of speed for each aircraft: 1.32 below 1.5 times stalling speed, falling to 1.21 or 1.26 at top speed (inside the report's 1.00 to 1.50 search interval). Not of altitude or rpm: there is no atmosphere and no shaft model (both Phase 3). It acts in the air only and is eased in over the rigid body's first three seconds, so nothing steps at unstick. |
| A-052 | Preset flag set mirroring the mission editor's difficulty block | Partly | `modes.ts` PRESETS; `damage.ts` DAMAGE_RULES | Equivalents exist for boost, stalls and spins, flutter, overstress, torque and damage. Not present: manual trim, engine difficulty, a helpers flag, a view limit. Realistic's torque is on where the block has it off. |
| A-055 | Optional Arcade drag scale; do not enable without evidence | Built | `modes.ts` (`drag: 1`, `induced: 1`); `model6.ts` Tune | The scale exists and is left at 1, as the report advises. |
| A-056 | Arcade control authority scaled per axis and by speed | Partly | `modes.ts` (`control: 1.2`) | One factor on all three axes and on the surface rate, inside the report's 1.00 to 1.35 interval. Not per axis, not scheduled by speed: the Follow-up says such curves stay empty until they are measured in War Thunder. |
| A-059 | Arcade stall: lift saturates and drag rises, the asymmetric post-stall branch is suppressed; not infinite lift | Built | `model6.ts` cl6 (`drop`), airStep (`dep`); `test/modes.ts` | `stallDrop: 0`, `departure: 0`. Test: in Arcade she stalls at the same speed, does not drop a wing, and sinks. |
| A-063 | Optional per-aircraft Arcade dive-recovery or high-speed control curve | Not done | | Arcade's control factor is flat across speed (only its thrust help varies with speed). The report calls this optional and gives no number. |
| A-067 | Arcade quick reset and re-launch; Realistic returns to base for service | Already there (04) | 04 `Sortie.ts` (reset, tow, mishap); `flyer.ts` reset | 04's reset (R), tow (Enter) and mishap-then-mooring are kept, as brief §11 asks. Damage is mended at the mooring. The two presets do not differ here. |
| A-068 | Structural overload failure on in Realistic, off or softened in Arcade | Built | `damage.ts` DAMAGE_RULES, damageAir; `test/damage.ts` | Tested both ways: the stick hauled back out of a fast dive strains or breaks her in Realistic and not in Arcade. |
| A-069 | Flutter and overspeed failure: Arcade off, Realistic on; control stiffening kept in both | Built | `damage.ts` damageAir; `model6.ts` airStep (`stiff`); `test/damage.ts` | The never-exceed speeds are this project's estimates (1.16 to 1.22 times level top speed). |
| A-072 | Flap limits in Realistic; non-destructive in Arcade | Not applicable | `controls.ts` UNAVAILABLE | None of the three has flaps. |
| A-073 | Same contact loads in every mode; the mode decides the consequence; Arcade survives more | Partly | `flyer.ts` substep, arrivals; `damage.ts` damageHardArrival, damageBump | An arrival is judged by 04's one rule in both presets, and Arcade keeps half the damage. But what counts as a crash is the same in both (04's thresholds, part of the water code that may not change), and so is hitting something solid in the air. The record now states this as a choice. |
| A-074 | Component damage graph | Excluded by Lekan | | Brief §11: no individual component failures. |
| A-075 | Instructor as a controller above the airframe, feeding the same surfaces as direct control | Built | `instructor.ts` instructorAir, guardDirect; `model6.ts` Surfaces | Both write the same three surface positions and nothing else. |
| A-076 | Cascade: aim, attitude error as a rotation logarithm, rate command, PI rate loop, surfaces, envelope limiter, actuators | Partly | `instructor.ts` instructorAir | The stages exist, by a different law: the aim becomes a force her wing must make, then a bank error and a load, then rate commands with rate feedback. No rotation-logarithm error and no integral term. It is nearer the Follow-up's law (A-077). |
| A-078 | Envelope protection: angle of attack, load, sideslip, stall and spin avoidance and recovery | Built | `instructor.ts` instructorAir; `test/mouseaim.ts`, `test/damage.ts`, `test/handling.ts` | Angle of attack is held to 0.9 (Realistic) or 0.95 (Arcade) of the stalling angle, load to a share of her structure, rudder works against sideslip, and there is a spin recovery, now tested from a spin made by hand. |
| A-080 | Instructor roll-rate and pitch-rate limits as tables by aircraft and speed | Partly | `instructor.ts` instructorAir (`pFull`) | The roll rate asked is capped at 0.95 of what full aileron holds at that speed, from her own figures. There is no pitch-rate limit as such (angle of attack and load bound the pull). The report's tables were to be measured in War Thunder; none was. |
| A-081 | Keyboard overrides as temporary commands, then a smooth return to the aim | Built | `instructor.ts` (`manual`, HAND_BACK_S); `controls.ts`; `test/mouseaim.ts`, `test/handling.ts`, `test/controls.ts` | Handed back over 0.18 s. All three keys are flown, each alone: roll in one test, stick-back and right rudder in another. |
| A-082 | Ground-proximity restriction as an independent option the player can switch off | Built | `instructor.ts` (`groundAssist`); `sheet.ts`; `test/mouseaim.ts` | Tested on and off in a dive at the sea from 400 m, and on and off in a power-off approach with the ring left above the horizon (clean with it, hard or worse without). |
| A-083 | Four control schemes; Full-Real bypasses the Instructor | Partly | `controls.ts` Profile, `directGuard`; `instructor.ts` guardDirect | Built: Mouse Aim; direct with the guard (War Thunder's Simplified); direct without it (the stick goes straight to the surfaces; trim is still automatic). Full-Real with manual trim is Phase 3. |
| A-084 | Trim automatic in Arcade and Realistic; manual only in Simulator | Built | `model6.ts` airStep (`s.trim`, `s.thrTrim`) | Automatic in both presets. Manual trim is Phase 3. |
| A-087 | Camera identical in Arcade and Realistic | Built | `camera.ts` CamInput | The camera is given no preset. |
| A-088 | HUD profile per mode | Excluded by Lekan | | Brief §6: no new HUD. |
| A-089 | One shared water solver for all modes | Already there (04) | 04 `FlightPhysics.ts` flightStep; `flyer.ts` substep | 04's water model runs unchanged in both presets (brief §12). |
| A-090 | Contact-patch buoyancy, planing lift, hump drag, porpoising, slamming | Excluded by Lekan | | Brief §12: the water is not changed. |
| A-093 | Macchi M.33 definition | Already there (04) | 04 `FlightPhysics.ts` M33; `model6.ts` HANDLING.m33; `damage.ts` STRUCTURE.m33 | 04's airframe is kept (1,255 kg as take-off mass, 15 m², 9.74 m, 450 hp, fitted to 320 km/h). This work adds handling and structure figures, all marked [E]. |
| A-094 | Supermarine S.6B definition | Already there (04) | the same three tables, `S6B` and `s6b` | 04's: 2,720 kg, 13.5 m², 9.14 m, the 2,350 hp race engine, fitted to 610 km/h. Added figures are [E]. |
| A-095 | Macchi-Castoldi M.C.72 definition | Already there (04) | the same three tables, `MC72` and `mc72` | 04's: 2,907 kg, 15 m² (the reports say 15.40), 9.48 m, 3,000 hp, fitted to 709 km/h. Added figures are [E]. |
| A-099 | Record figures are ceilings, not routine speeds; sustained speed limited by heat | Partly | 04 `FlightPhysics.ts` | The S.6B is fitted to her race engine's 610 km/h, not the 655 km/h record. The M.C.72 reaches her 709 km/h record in level flight for as long as the throttle is open: there is no thermal limit (Phase 3). |
| A-101 | Deterministic scenario runner with scripted inputs and trace files, no renderer | Partly | `test/_fly.ts`; `tools/playtest/policies/wt-fly.mjs` | The Node rig flies 04's real `Sortie` from scripted commands and repeats exactly. It writes no trace files; only the browser policy saves samples. Trace infrastructure is Phase 3. |
| A-102 | Regression suite: acceleration, top speed, climb, glide, stalls, turns, roll and pitch steps, loop energy, dive, pull-up, spin, ground effect, thermal, Mouse Aim 90 and 180 degrees | Partly | `test/modes.ts`, `test/energy.ts`, `test/damage.ts`, `test/mouseaim.ts`, `test/handling.ts` | Covered: top speed, climb, level acceleration, glide, one-g and accelerated stall, sustained turn, roll rate and a full roll, a loop, dive, pull-up, spin and recovery, ground effect, a 90 degree turn, a reversal. Not covered: instantaneous turn, pitch step, loop energy. Tolerances are against 04's figures, not War Thunder. |
| A-103 | Gate tests proving each mode switch on its own: performance, departure and failure, Instructor, torque, camera | Partly | `test/modes.ts`, `test/damage.ts`, `test/handling.ts` | Performance, departure, failure and torque are each shown to differ between the presets. No test isolates the Instructor's own limits by preset. |
| A-106 | Energy metrics in tests; compare energy change through identical turns and loops | Partly | `test/energy.ts` | Specific energy is checked against thrust-less-drag work through a zoom and a dive, and speed kept in a hard turn against straight flight. No specific excess power and no loop comparison. |
| A-110 | Read-only recorder for War Thunder's localhost telemetry, and an analysis tool | Needs War Thunder | | Not written. Nothing was recorded from the game. |
| A-112 | Test whether the Arcade boost is universal or per aircraft, over six War Thunder aircraft | Needs War Thunder | | Not made. |
| A-114 | Staged fitting order: Realistic frozen before Arcade, the Instructor last | Not applicable | | An order of work, not a feature. As done: 04's airframes first, Realistic left as they are, Arcade set afterwards against `test/modes.ts`. The Instructor was written before Arcade was set, not last. |
| A-118 | No War Thunder code, assets, audio or branding; never claim numeric equivalence | Built | comments in `model6.ts`, `instructor.ts`, `modes.ts`, `camera.ts`, `reticle.ts` | In the files of this layer every tuning figure is marked [E] and none is called War Thunder's. The two marks are plain shapes of the game's own. |

## DR-WT-02: Mouse Aim, Virtual Instructor and aircraft controls

Read in the original (no digest). C-048 to C-059 are the tests the report asks to be written for
Tidewater itself; C-060 to C-063 are its measurements against War Thunder.

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| C-001 | Simulation preset and control scheme are separate; every scheme available in Arcade and in Realistic | Built | `modes.ts`; `controls.ts` (`preset`, `profile`); `flyer.ts` | Neither knows the other. Mouse Aim, direct controls and a body are each tested in both presets. |
| C-002 | A Simulator preset without Mouse Aim | Deferred (Phase 3) | | Phase 3 list: full Simulator mode. |
| C-003 | War Thunder's four control schemes: Mouse Aim, Simplified, Realistic controls, Full-Real | Partly | `controls.ts` Profile, `directGuard`; `instructor.ts` guardDirect | Mouse Aim; direct with the guard (Simplified: stall and spin guard, the take-off swing met); direct without the guard (nothing is done to the stick; trim is still automatic and torque is not met). Full-Real with manual trim is Phase 3. |
| C-004 | Mouse Aim never turns the aircraft directly: the aim becomes aileron, elevator and rudder | Built | `instructor.ts` instructorAir | Its only outputs are three surface positions. `model6.ts` does the rest. |
| C-005 | The desired direction persists in the world; it is not re-derived from the aircraft each frame | Built | `controls.ts` update (`cmd.aim`); `test/controls.ts` | Test: the aim stays where it was put when the nose moves. |
| C-006 | Three separate directions: the aim, the nose, the velocity | Built | `flyer.ts` (`cmd.aim`, `air.q`, `air.v`); `module.ts` state `flight` | The state block gives the aim, the nose and the path's climb angle. Only the aim and the nose are drawn. |
| C-007 | The aim is matched by the aiming reference, not the zero-lift or body axis | Built | `instructor.ts` NOSE_DATUM | These racers have no gunsight. The fuselage axis as drawn (2 degrees below the zero-lift line) is brought onto the aim and marked. |
| C-008 | The aim as a cursor state: integrated, filtered, radially limited, cast through the camera | Partly | `controls.ts` update | The mouse turns the aim directly about the camera's up and right. There is no screen cursor and no radius limit: the view follows the aim, so the ring stays near the centre and the aim can be carried anywhere. The report says the usable radius must be measured. |
| C-009 | Pointer Lock with relative movement; raw (unadjusted) movement where the browser has it, with a fallback | Built | `module.ts` (mousedown, mousemove); `wt-fly.mjs` piece `lock` | In the code. The Node tests and the other browser pieces use the harness in place of the lock; the `lock` piece clicks for a real one, and in a real window on the box it took the pointer, moved the aim and gave it back (`f4-lock-headed-m33`, in the record). Headless Chrome refuses it. |
| C-010 | Sensitivity, response curve and smoothing applied by the game, not by the system | Built | `controls.ts` update; `sheet.ts`; `test/controls.ts` | Sensitivity and inversion are tested. The curve (exponent 0.6 to 2 in the sheet) and smoothing (0 to 0.1 s) have no test. Both are near the report's starting ranges (0.8 to 2.0; 0 to 0.10 s). |
| C-011 | Large changes and reversals: the aim may flip at once, the aircraft follows by roll, lift and control power | Built | `test/mouseaim.ts` (90 degree turn, reversal) | The lag is asserted: more than 40 degrees off the aim one second after a 90 degree swing. |
| C-012 | Guidance by vectors and quaternions, so inverted flight is not ambiguous | Built | `instructor.ts` instructorAir; `test/mouseaim.ts`, `test/handling.ts` | The error is taken in her own axes from the quaternion. Tested over the top of a loop, through a roll onto her back, and from a start on her back. |
| C-013 | The camera leans to the aim; the aircraft affects the camera only through framing and lag | Built | `camera.ts` update | The view follows the aim with a half-life of 0.045 s. |
| C-014 | The cursor is not tied to the nose and is not re-centred when the aircraft cannot keep up | Built | `controls.ts` update; `test/controls.ts` | The aim changes only when the mouse moves. |
| C-015 | Free look takes the mouse for the camera and leaves the aim command as it was | Built | `controls.ts` update; `camera.ts`; `test/controls.ts`, `test/camera.ts` | |
| C-016 | Instructor as a cascade (guidance, attitude, body rates, rate loops, surfaces, actuators) acting on real rates and real control power | Built | `instructor.ts` instructorAir | Built to the behaviour, not to the report's example formulas: no desired quaternion, no bank-demand law, no integral terms. See A-076. |
| C-017 | Surface actuator limits: a rate limit and a travel limit | Built | `model6.ts` airStep (`surfaceRate`) | Seven full travels a second [E], the same at every speed. |
| C-018 | Coordinated turns: rudder from sideslip, yaw-rate error and an aileron feed; not perfect | Built | `instructor.ts` instructorAir (`dr`); `test/mouseaim.ts` | Test: level on the aim with under one degree of sideslip. |
| C-019 | Stall protection as an aerodynamic envelope with a soft margin, scheduled by airspeed and angle of attack | Built | `instructor.ts` instructorAir (`aLim`, `nAeroMax`); `test/mouseaim.ts` | The margin is 0.9 or 0.95 of the stalling angle (about 1.7 or 0.8 degrees; the report's starting range is 1 to 5). Test: throttle closed and the aim held high, she is held short of the stall. |
| C-020 | Spin protection: sideslip and yaw-rate limits, and recovery | Built | `instructor.ts` instructorAir, guardDirect (`recovering`); `test/handling.ts` | The recovery (ailerons central, opposite rudder, stick forward) is tested: each of the three is spun by hand in Realistic, given to the Instructor, and recovered onto the aim. There is no separate sideslip limit: the rudder works against sideslip at all times and the stall guard keeps her out of a spin under Mouse Aim. The same recovery in the direct-controls guard is not tested. |
| C-021 | Load protection near the structural limit; the limit comes from the preset and the airframe | Built | `flyer.ts` substep (`R.gMax`); `instructor.ts`; `test/damage.ts` | The load asked is clamped (not eased) at 0.9 of her limit in Realistic. In Arcade it is 1.2 times the limit, because nothing breaks there. |
| C-022 | Ground-proximity assistance, switchable: less bank near the surface, no steep descent, a recovery pull; no fixed height | Built | `instructor.ts` instructorAir (ground block); `test/mouseaim.ts`, `test/handling.ts` | Heights scale with her span, speed and sink. Near the surface the bank and the sideways pull are limited together, so she makes a flat turn (tested six metres up). Since `07d504c`: the sink limit ends in a flare, and low down with little power an approach speed is kept in hand; seven approaches in each aircraft and preset must end in an arrival 04 does not call hard. |
| C-023 | A fixed priority when aims conflict: ground, stall and spin, load, the aim, sideslip, level wings | Built | `instructor.ts` instructorAir | The order of the code. Ground against aim and stall against aim are each tested. |
| C-024 | Wings level by themselves as the nose arrives (roll in, pull, roll out) | Built | `test/mouseaim.ts` (90 degree turn) | Ends within 3 degrees of level, on the aim. |
| C-025 | The Instructor trims and meets engine torque | Built | `model6.ts` (`s.trim`); `instructor.ts` instructorAir (`da`), instructorWater | Torque is met with aileron in the air and with rudder on the take-off run. The run is tested (swing under 6 degrees). |
| C-026 | Instructor hooks for landing gear, flaps and engine management | Not applicable | `controls.ts` UNAVAILABLE | No gear, no flaps, a fixed-pitch propeller. |
| C-027 | Instructor gains normalised by inertia and control power, not set per aircraft | Built | `instructor.ts` GAINS, instructorAir | One table of gains for all three; each is turned into a surface through her own inertia, dynamic pressure and control power. |
| C-028 | Every tunable value in typed configuration with unit, source and uncertainty | Partly | `instructor.ts` GAINS, InstructorRules; `model6.ts` Handling; `damage.ts` Structure | The Instructor's loop gains are now one exported table, each with its unit, and the table says how they were set (by flying `test/mouseaim.ts`). Handling, structure and the preset's rules are typed data. Still bare numbers in the code: the ground-assistance and spin-recovery thresholds. No uncertainty figure anywhere. |
| C-029 | A semantic action registry, rebindable; actions an aircraft lacks are marked unavailable | Built | `controls.ts` BINDINGS, UNAVAILABLE; `sheet.ts`; `test/controls.ts` | Test: a rebound key works and the old one no longer does. |
| C-030 | War Thunder's defaults where they are established (I engine; A and D roll; Q and E rudder; C free look; V view) | Built | `controls.ts` BINDINGS; `test/controls.ts` | Each default says where it comes from. Only I is official. W and S for the throttle are marked unverified. G and F are not bound (no gear, no flaps). |
| C-031 | Capture the real defaults from a clean current War Thunder client | Needs War Thunder | | Not done. |
| C-032 | Opposite keys on one axis cancel to zero (War Thunder since 21 April 2026) | Built | `controls.ts` update; `test/controls.ts` | They cancel and still hold the axis. |
| C-033 | Per-axis arbitration: a held key takes its own axis; the others stay the Instructor's; the aim is kept | Built | `controls.ts` (`cmd.manual`); `instructor.ts`; `test/controls.ts`, `test/mouseaim.ts` | |
| C-034 | Bumpless hand-back when the key is released (0.05 to 0.30 s) | Built | `instructor.ts` HAND_BACK_S; `test/mouseaim.ts` | 0.18 s, blended from the value last held. |
| C-035 | Throttle actions | Built | `controls.ts` (`throttleUp`, `throttleDown`, THROTTLE_PER_S); `test/controls.ts` | Held keys move the lever, closed to full in 1.6 s [E]; the pad's triggers do the same. No step keys. The research did not establish War Thunder's rate. |
| C-036 | Trim actions (pitch, roll, yaw) | Deferred (Phase 3) | | Phase 3 list: manual trimming. |
| C-037 | Camera actions: free look, zoom, next view, cockpit, external | Built | `controls.ts` (`freeLook`, `lookBack`, `zoom`, `view`) | One key cycles chase, close and cockpit. There are no separate keys for cockpit and external. |
| C-038 | The player can change control mode and the Instructor's options | Built | `sheet.ts`; `flight.flags.ts` | In the sheet (K) and by URL flags, not on keys of their own. |
| C-039 | Mouse Joystick as a direct virtual stick, not Mouse Aim | Built | `controls.ts` update (`stickPos`); `sheet.ts`; `test/controls.ts` | Travel and centring are settings. No dead zone on the stick. |
| C-040 | Gamepad through the same direct pipeline with dead zone, curve, sensitivity and rate | Partly | `controls.ts` padInput (`padCurve`); `sheet.ts`; `module.ts` readPad; `test/controls.ts` | Standard-mapping pads only. A dead zone and a response curve, both in the sheet and both tested. No sensitivity multiplier and no rate limit. Under Mouse Aim a moved stick takes its axis. The record says no pad was plugged in. |
| C-041 | Joystick and HOTAS axes into the direct controls | Deferred (Phase 3) | | Non-standard devices are not read. Brief §4 puts advanced peripherals after mouse and keyboard. |
| C-042 | Body controls as their own profile; the body has no authority unless that profile is chosen | Built | `controls.ts` update (`bodyFlies`, `conventional`, HOLD_S); `sheet.ts`; `test/controls.ts` | A setting ("My body may take her") decides. On, the default and the game's way: a body in view flies when the pointer is not locked and the keys and pad have been idle 1.5 s. Off: a body never takes her (tested). |
| C-043 | Lost tracking: hold the body's command 100 to 200 ms, then ease to neutral; never change profile by itself | Partly | `controls.ts` update; `test/controls.ts` | Not the report's hold-then-ease, by choice (a comment in `controls.ts` says so): when the body signal goes, this layer takes her at once in the chosen profile, with the aim on her nose and the lever where the body left it, so she holds her course. Tested. The profile setting is not changed. |
| C-044 | Controller debug overlay (aim, nose, velocity, angles, speeds, wanted and actual rates, surfaces, limiter, active source) | Partly | `module.ts` (`R.debug`); `reticle.ts`; flag `flyDebug` | Five lines of numbers: preset, profile, speed, height, angle of attack, sideslip, g, bank, off-aim angle, load asked, limiter, surfaces, throttle. Not shown: velocity direction, wanted and actual rates, which axes are overridden. No parameter inspector. |
| C-045 | Deterministic replay of normalised inputs at a fixed step | Deferred (Phase 3) | | Phase 3 list: replay. |
| C-046 | Physics and controller on a fixed timestep | Built | 04 `Sortie.ts` step; `flyer.ts` substep | The Instructor and the model step at 1/120 s inside 04's accumulator. Key ramps and the aim are updated once a frame. |
| C-047 | Water take-off: the Instructor holds the run straight and does not fight the lift-off | Built | `instructor.ts` instructorWater, instructorAir (ground block); `test/mouseaim.ts`, `test/handling.ts` | Tested for all three in calm air, and with 7 m/s of wind across the run. |
| C-048 | Test: aim steps of 2, 5 and 10 degrees | Partly | `test/mouseaim.ts` | 5 degrees only. |
| C-049 | Test: turns of 45, 90 and 135 degrees | Partly | `test/mouseaim.ts` | 90 degrees only, at one speed (2.2 times stalling speed). |
| C-050 | Test: a reversal out of a steady turn | Built | `test/mouseaim.ts` | Asserts the ailerons reverse within 0.35 s and she arrives level. The load through wings-level is printed, not asserted. |
| C-051 | Test: pitch, roll and yaw keys over the Instructor | Built | `test/mouseaim.ts`, `test/handling.ts`, `test/controls.ts` | A held roll key, the stick-back key and the right-rudder key are each flown, and she comes back to the aim each time. No combinations (the report's War Thunder experiment asks for those too). |
| C-052 | Test: opposing keys | Built | `test/controls.ts` | |
| C-053 | Test: Mouse Aim from inverted flight | Built | `test/handling.ts`, `test/mouseaim.ts` | Started on her back with the aim level ahead, she rolls upright and holds it (all three). The report's War Thunder experiment also puts the aim above, below, left and right of her; that is not flown. |
| C-054 | Test: the approach to the stall | Built | `test/mouseaim.ts` | All three, both presets. |
| C-055 | Test: low-speed control | Built | `test/handling.ts`, `test/energy.ts`, `test/mouseaim.ts` | At 1.15 times stalling speed and full power the Instructor holds the S.6B level against her torque; roll rate at 1.3 times stalling speed; the approach to the stall. |
| C-056 | Test: ground-assist intervention | Built | `test/mouseaim.ts`, `test/handling.ts` | A dive from 400 m with it on and off, seven alightings however the ring is left (since `07d504c`), and a hard turn asked six metres up (bank held under 24 degrees, still turning, no touch). The report's War Thunder experiment names six heights; two are flown here. |
| C-057 | Test: water take-off | Built | `test/mouseaim.ts`, `test/handling.ts` | Straight in calm air, and with 7 m/s of wind across the run, for all three. One mass only. |
| C-058 | Test: loss and recovery of body tracking | Built | `test/controls.ts` | The body flying, the signal lost: this layer has her at once, with the aim on her nose and the lever where it was. The signal back: the body flies again. Tested at the controls, not as a flown flight. |
| C-059 | Test: replay equivalence | Deferred (Phase 3) | `test/energy.ts`, `test/handling.ts` | No replay. Two checks show the same flight ends in the same place twice (in rough air; and to the last digit for the bare model). |
| C-060 | Measurement protocol on War Thunder's localhost telemetry with video | Needs War Thunder | | Not made. |
| C-061 | The report's experiments flown in War Thunder (steps, turns, reversal, overrides, inverted, stall, ground restriction) | Needs War Thunder | `test/mouseaim.ts` | The Tidewater side of most of them is flown here. |
| C-062 | Acceptance against War Thunder traces (response times and rates within 10 %, bank and pitch within 3 degrees, surface signs) | Needs War Thunder | | No trace exists. |
| C-063 | Blind comparison by experienced War Thunder Mouse Aim players | Needs War Thunder | | No person has flown it. |
| C-064 | Table of starting ranges for the tuning parameters | Not applicable | | Ranges to search, not features. Where a value here lies in its range is said in the rows above. |
| C-065 | Final report: files changed, reasons, parameters with units, test output, open uncertainty, a War Thunder calibration checklist | Partly | `docs/arcade/18-flight.md` | Files, reasons, the tests, the browser results and what is not known are there. The calibration step is one row of the Phase 3 plan, not a checklist. |
| C-066 | No War Thunder code, assets or audio; open-source references studied, not copied | Built | `instructor.ts` header | The header says the behaviour is from published descriptions and the mathematics is ordinary. Nothing in the files read looks taken from elsewhere. |
| C-067 | File plan (`Pilot.ts` as coordinator, new files under `flight/`) | Not applicable | | Written without sight of the repository. As done: new files in `src/arcade/flight/` and one hook in 04's `Sortie.ts`; `Pilot.ts`, `FlightPhysics.ts`, `Seaplane.js` and the kernel are not edited. |

## DR-WT-03: aircraft camera and flight interface

Read in the original (no digest), lines 1603 to 2200. D-047 to D-051 are its measurements against
War Thunder.

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| D-001 | Simulation preset and control scheme are orthogonal | Built | `modes.ts`; `controls.ts` | See C-001. |
| D-002 | The camera is not a fixed offset on the aircraft; body, aim, velocity and view directions stay separate | Built | `camera.ts` update; `test/camera.ts` | Test: the aim swung 90 degrees; half a second later the view is along the aim and she is seen from the side. |
| D-003 | A camera frame with a stabilised world up, carried through the vertical so nothing flips | Built | `camera.ts` level; `test/camera.ts` | Test: the aim carried round a loop; no frame turns the picture more than 6 degrees. |
| D-004 | The horizon takes a share of the aircraft's roll (0.10 to 0.35), not none and not all | Built | `camera.ts` CAMERA.roll, level; `sheet.ts`; `test/camera.ts` | 0.1 by default, the bottom of the report's range; 0 to 0.35 in the sheet. |
| D-005 | Camera placed in the view's own frame about a pivot near her centre | Built | `camera.ts` external | Behind along the view and above by an angle. No sideways offset. |
| D-006 | Distance scaled by wingspan (1.2 to 2.0 spans) | Built | `camera.ts` CAMERA.dist | 1.5 spans, inside the report's range. It was 2.4 until Lekan saw stills of it on 2026-12-09 and asked for her closer, as War Thunder has her; the sheet has the distance (1.1 to 3 spans). |
| D-007 | An explicit vertical field of view (50 to 70 degrees); horizontal from the aspect ratio | Built | `camera.ts` CAMERA.fov, project | 55 degrees outside, 64 in the cockpit. |
| D-008 | Critically damped springs and exact decays with half-lives; separate state for position, view, boom and zoom | Built | `vec.ts` springTo, halfLife; `camera.ts`; `test/camera.ts` | Boom 0.3 s (inside the report's range). The aim-follow half-life of 0.045 s is just under its 0.05 to 0.16, and the offset spring's 0.26 s is over its 0.08 to 0.20. The offset spring is sub-stepped, not exact. |
| D-009 | Camera inertia: the aircraft moves in the frame when she accelerates | Built | `camera.ts` update (`lag`); `test/camera.ts` | Bounded at 0.3 span. Test: pulling four g she rides up in the frame and settles back. |
| D-010 | Camera settings for the player (free-look speed and inertia, smoothing, shake, zoom speed) | Partly | `sheet.ts`; `controls.ts` FlightSettings | Shake, free-look sensitivity, the horizon's share of bank, the wider view at speed, cockpit bank. No free-look inertia or zoom-speed setting. |
| D-011 | Order: physics, control command, camera target, camera dynamics, render, then the marks projected | Built | `module.ts` system `flight` (order 37) | The camera runs after the craft's update and the marks are projected from its pose. |
| D-012 | View target as a blend of body, aim and velocity, the aim dominant; with direct controls no aim | Built | `camera.ts` update | Under Mouse Aim the view follows the aim alone. With no aim it follows half nose, half velocity. |
| D-013 | Distance and height do not change with speed unless recordings show it | Built | `camera.ts` external | They do not change. The game adds one speed effect of its own, a wider view (up to 4 degrees, a setting): see B-101. |
| D-014 | Shake as a band-limited sum of real sources (engine, air, impact, water) with a player multiplier | Built | `camera.ts` update (shake); `module.ts`; `test/camera.ts` | Sines driven by the engine (at a rate that follows the propeller), buffet and a jolt. Test: with none of them the picture is still at any speed. |
| D-015 | Less buffet and impact shake in Arcade than in Realistic | Not done | | The shake mapping is the same in both presets. DR-WT-09 asks for exactly that (B-107): the two reports disagree. The record now states this as a choice. |
| D-016 | Zoom as an eased camera state that both closes in and narrows the view | Built | `camera.ts` (`zoomK`, `fovZoom`); `test/camera.ts` | 55 to 30 degrees and 0.8 of the distance, half-life 0.11 s. |
| D-017 | Collision by a swept boom volume; drawn in at once, let out slowly | Partly | `camera.ts` external (`boom`); `module.ts` (resolveCapsule); `test/camera.ts` | Six points along the boom are tested against the ground's height, not a swept volume. In at once, out over 0.3 s (tested). Near the water the camera is pushed sideways out of the float and pier; that part is in `module.ts` and has no test. The record says other aircraft and moored boats are not avoided. |
| D-018 | The sea does not shorten the boom in flight | Built | `camera.ts` external (`floor`); `test/camera.ts` | The camera is lifted over the sea instead. |
| D-019 | Free look as its own state: the mouse turns the camera only, the aim persists, release recentres with a spring | Built | `camera.ts` update (`lookYaw`, `lookPitch`); `test/camera.ts` | All the way round sideways, 80 degrees up, 70 down. Back on the aim within a second. |
| D-020 | Keys during free look act as overrides; released, the Instructor returns to the stored aim | Built | `controls.ts` update | The keys are read the same whether or not free look is held. The two are not tested together. |
| D-021 | Optional: stop the Instructor following the aim while free look is held | Deferred (Phase 3) | | An accessibility option the report offers. Not asked for. |
| D-022 | Look back as its own camera action, not a turn of the aim | Built | `controls.ts` (`lookBack`); `camera.ts`; `test/camera.ts` | Held X. The aim is not touched. |
| D-023 | Zoom during free look behind a compatibility rule, checked against the current client | Needs War Thunder | | Here zoom and free look work together. What War Thunder does now was not checked. |
| D-024 | View states: external (chase, free look, rear, zoom), cockpit, virtual cockpit, special views | Partly | `camera.ts` CamView | Chase, close and cockpit, each with free look and zoom. No virtual cockpit and no special views. |
| D-025 | View policy set by the preset (Simulator restricts views) | Deferred (Phase 3) | | Both presets allow every view. Simulator is Phase 3. |
| D-026 | Cockpit eye from points authored per aircraft | Already there (04) | 04 `seats.ts` SEATS | 04 measured an eye point and a line of sight on each model. This camera uses them. |
| D-027 | A cockpit view at the pilot's eyes that turns with the aircraft | Built | `camera.ts` cockpit; `test/camera.ts` | Banks with her by default; a switch gives 04's level horizon back. |
| D-028 | Head or body tracking as a head pose in the cockpit | Deferred (Phase 3) | | Not asked for. |
| D-029 | Cockpit head inertia, with its own constants | Built | `camera.ts` cockpit | The external view's spring scaled down to a neck (0.015). Not separately tuned. |
| D-030 | Eased change between views | Built | `camera.ts` update (`viewT`); `test/camera.ts` | 0.4 s. Test: no jump. |
| D-031 | A telemetry data layer the interface reads instead of the aircraft's internals | Partly | `module.ts` state `flight`; 04 `Sortie.ts` telemetry | See A-100. Fields for things not modelled (temperatures, fuel, flaps, trim) are absent. |
| D-032 | Indicated airspeed computed from air density | Deferred (Phase 3) | | Density is the sea-level figure at every height, so indicated and true speed are the same. |
| D-033 | Two marks: the aim's, projected from the aim, and the nose's, projected from her body | Built | `reticle.ts`; `module.ts`; `camera.ts` project | A ring and a cross. These are the "minimal indicators" of brief §6. |
| D-034 | A flight-path marker projected from velocity | Excluded by Lekan | | Brief §6: only the indicators Mouse Aim needs. |
| D-035 | HUD information policy by preset | Excluded by Lekan | | Brief §6. |
| D-036 | Engine temperature warning steps | Excluded by Lekan | | Brief §6; and there is no thermal model (Phase 3). |
| D-037 | Overspeed, structural and stall ratios feeding warnings | Partly | `damage.ts` (`gShare`, `speedShare`); `module.ts` report | The ratios are computed and are in the state block. The player is told by a short toast (straining, fluttering, hurt) and by shake (load is felt from seven tenths of her limit). A warning display is excluded (brief §6). |
| D-038 | Navigation markers and off-screen arrows | Excluded by Lekan | `reticle.ts` place | Brief §6. The two marks themselves wait at the nearest edge when off the picture. |
| D-039 | Original graphics, not Gaijin's | Built | `reticle.ts` | A plain ring and a plain cross. |
| D-040 | The aircraft gives the camera a view-state snapshot | Built | `camera.ts` CamInput; `module.ts` | Position, velocity, acceleration, attitude, bank, span, eye point. |
| D-041 | Camera as a pure state machine, testable without a renderer | Built | `camera.ts`; `test/camera.ts` | No engine and no DOM in it. |
| D-042 | Preferences keep preset, control scheme and camera settings apart | Built | `controls.ts` FlightSettings, sanitize | Saved with the player's progress. No compatibility switch. |
| D-043 | Camera calibration values as data with provenance; none labelled War Thunder until measured | Partly | `camera.ts` CAMERA | The figures are data and the file says none is measured. No provenance field per value. |
| D-044 | Deterministic camera unit tests (projection, springs, free look, collision, aspect ratio, view policy) | Built | `test/camera.ts` | Twenty checks, one of them at 21:9, 16:9 and 4:3. View policy does not apply (both presets allow every view). |
| D-045 | Frame-rate target: under 0.25 degree and 1 cm apart after the same ten seconds at 30, 60 and 120 frames a second | Partly | `test/camera.ts` | The test asserts 0.25 degree, 6 cm between 30 and 120 frames a second, and 2 cm between 60 and 120. The report's 1 cm is not met. |
| D-046 | No visible geometry through the camera at 60 and 120 frames a second | Partly | `test/camera.ts` | Shown for the sea and for rising ground. Not shown for the float, the pier or other craft. |
| D-047 | War Thunder capture protocol (fixed build and settings, telemetry with video) | Needs War Thunder | | Not made. |
| D-048 | The thirteen-step validation sequence flown in War Thunder | Needs War Thunder | `test/camera.ts`; `wt-fly.mjs` | The Tidewater side of several steps exists (aim swing, bank share, loop, free look, zoom, cockpit). |
| D-049 | Acceptance against recordings (centroid, scale, cursor, horizon roll, response, free-look range and return, zoom) | Needs War Thunder | | No recording exists. |
| D-050 | Side-by-side tool, War Thunder beside Tidewater | Needs War Thunder | | Not built. `wt-fly.mjs` piece `classic` takes stills of 04's camera to set beside the new one, which is a different comparison. |
| D-051 | Field of view and distance estimated from footage | Needs War Thunder | | Not made. |
| D-052 | A cockpit validation pass for each of the three | Already there (04) | 04 `seats.ts` (notes) | 04 measured each eye point on its model and looked at the M.33's. This work did not repeat the pass. |
| D-053 | Repository audit first, with branch commits | Built | `docs/arcade/18-flight.md` | The record names the base commit and what 04's code was found to be. |
| D-054 | File plan (`Fleet.js`, `Seaplane.js`, `cameraRig.ts`, `cameraCollision.ts`, HUD modules) | Not applicable | | Written without sight of the repository. As done: one new file, `flight/camera.ts`; the fleet's chase camera is not edited. |

## DR-WT-04: flight dynamics, aerodynamics and energy management

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| A-010 | Fixed physics step with an accumulator; the picture interpolates between states | Partly | 04 `Sortie.ts` step; `flyer.ts` substep | The fixed 1/120 s step and its accumulator are 04's, and the rigid body runs inside them. The drawn aircraft is not interpolated between steps. |
| A-011 | Semi-implicit integration; quaternion attitude normalised every step | Built | `model6.ts` airStep; `vec.ts` qIntegrate | Rates first, then attitude and position with the new rates. |
| A-012 | Incremental migration: keep the visual transform and world systems, replace only the source of pose and velocity | Built | `flyer.ts` substep, toPath | 04's `FlightState` is kept in step with the rigid body each step, so everything else reads what it always read. The report's five phases were not followed as such. |
| A-013 | Custom TypeScript six-degree-of-freedom core; JSBSim only as an offline reference | Built | `model6.ts` | No JSBSim run was made as a reference. |
| A-014 | Provenance on every number: value, unit, uncertainty, status, source | Partly | 04 `figures.ts`; `instructor.ts` GAINS; comments in `model6.ts`, `damage.ts`, `modes.ts` | 04's figures carry a kind and a source. This layer's figures carry a unit and the mark [E], and the Instructor's gains are now one documented table. No uncertainty is given for any of them. |
| A-018 | Local airflow at each aerodynamic element | Deferred (Phase 3) | | One angle of attack and one sideslip for the whole aircraft; rotation enters through rate derivatives. Phase 3 list: more sophisticated aerodynamics. |
| A-019 | At least six elements (two wings, two tails, body and float drag, propulsion) | Deferred (Phase 3) | | Whole-aircraft coefficients only. |
| A-020 | Coefficient build-up for lift, drag and pitching moment | Partly | `model6.ts` airStep, cl6 | Present: lift slope, zero-lift and induced drag, sideslip drag, pitch stiffness, pitch damping, elevator. Absent: lift from pitch rate and from the elevator, control drag, the rate-of-angle-of-attack term. The absent terms are Phase 3 refinement. |
| A-021 | Lateral and directional derivatives | Partly | `model6.ts` Handling, airStep | Present: side force from sideslip; roll from sideslip, roll rate, yaw rate and aileron; yaw from sideslip, roll rate, yaw rate, rudder and aileron. Absent: side force from rates and rudder, roll from rudder. Signs are as the report requires. All values [E]. |
| A-022 | Induced drag from lift; a turn must cost energy through it, never through a turning penalty | Built | 04 `FlightPhysics.ts` aero (`k`); `model6.ts` airStep; `test/energy.ts` | Oswald factor 0.78 to 0.80 (04's, inside the report's 0.65 to 0.90 prior). Test: a hard turn spends speed that straight flight keeps. |
| A-023 | Tabulated nonlinear polar per wing over five regions, signed for inverted flight | Partly | `model6.ts` cl6 | One curve for the whole wing, a function and not a table: straight to the stall, a let-go, a flat plate beyond. Inverted, the wing stalls at three quarters of the angle [E]. Not per wing. |
| A-024 | Smooth stall blend | Built | `model6.ts` cl6, airStep (`stall`) | A smooth step over six degrees past the stalling angle. |
| A-025 | Left and right wings evaluated separately, so wing drop and autorotation emerge | Deferred (Phase 3) | | The wing drop is made by whole-aircraft terms that switch on past the stall (roll damping reverses; a fixed lean to one side), not by two wings. It is in the record's Phase 3 plan. |
| A-026 | Physical spin and recovery | Built | `model6.ts` airStep (`dep` terms); `instructor.ts` (`recovering`); `test/handling.ts` | In Realistic, stalled with the stick right back and full rudder, each of the three spins; given to the Instructor she is recovered and back on the aim. In Arcade the same hands cannot spin her. The spin comes from whole-aircraft terms, not from two wings (A-025). |
| A-027 | Rate-dependent post-stall terms | Built | `model6.ts` airStep (`clpNow`, `clr`, `cnBeta`, `cnr` with `dep`) | Realistic only. Values [E]. |
| A-028 | Control effectiveness scales with dynamic pressure | Built | `model6.ts` airStep; `test/energy.ts` | Test: full aileron rolls her more slowly at 1.3 times stalling speed than at her reference speed. No slipstream over the tail. |
| A-029 | High-speed stiffening as a deflection or rate limit, not as lift loss | Built | `model6.ts` airStep (`stiff`, `clDa`, `cnDr`) | Control power falls with the square of speed above a set speed, which gives the moment a deflection limit would. The drawn surface still shows full travel. The speed (`stiffAt`) is [E]. |
| A-030 | No single fixed centre of pressure; moments about a defined reference point | Built | `model6.ts` airStep | Moments come from coefficients about the centre of gravity. |
| A-031 | Mass properties as first-class data: empty and fuel mass, centre of gravity, full inertia from component masses | Partly | 04 `FlightPhysics.ts` (`massKg`); `model6.ts` (`kRoll`, `kPitch`, `kYaw`) | One mass and three radii of gyration [E]. No fuel mass, no centre-of-gravity position, no product of inertia, not built up from components. |
| A-032 | Standard atmosphere and world wind; air-relative velocity for forces, ground-relative for position | Partly | `model6.ts` airStep; `flyer.ts` roughAir; `test/energy.ts` | Wind and gusts are built and tested. Air density is the sea-level figure at every height, and there is no Mach number. |
| A-033 | Ground effect on induced drag over land and water, the same in all modes | Built | `model6.ts` groundEffect; `test/damage.ts` | Within 0.05 of the three published reductions. The same in both presets. The curve's form is this project's. |
| A-034 | Bounded aerodynamic priors as explicit calibration parameters | Already there (04) | 04 `FlightPhysics.ts`, `figures.ts` | 04's values lie inside the report's ranges (lift slope about 4.7 per radian, maximum lift 1.35 to 1.40, zero-lift drag 0.026 to 0.037, stall near 16.5 degrees). There is no table of bounds in the code. |
| A-036 | Load factor from aerodynamic force, not from the stick | Built | `model6.ts` airStep (`s.n`) | Everything but gravity, along her own up axis. |
| A-043 | P-factor, gyroscopic moment, slipstream over the tail, engine and propeller speed dynamics | Deferred (Phase 3) | | None of the first three is modelled. For propeller speed see B-001. |
| A-050 | S.6B uneven float fuel and torque load; a slight port-wing-low tendency | Deferred (Phase 3) | | Fuel is not modelled (Phase 3). The float side is the water (brief §12). |
| A-053 | Realistic preset has every scale at 1.0 | Built | `modes.ts` PRESETS.realistic; `test/modes.ts` | Test: Realistic reaches 04's top speed within 3 % and stalls where 04's wing stalls within 6 %. |
| A-062 | More preset scales (lift, induced and parasite drag, stall width, post-stall yaw, damping, hinge moment, turbulence, P-factor, propeller torque) | Partly | `model6.ts` Tune; `modes.ts` (`rough`) | Present: thrust, zero-lift drag, induced drag, control, stall drop, departure, torque, thrust-line pitch, rough air. Absent: stall width, damping, hinge moment, P-factor. |
| A-070 | Exceedance damage that grows with load over the limit; overspeed by dynamic pressure | Built | `damage.ts` damageAir; `test/damage.ts` | The simple form Lekan asked for. Stress fades when she eases off instead of adding up. Exponent 2. |
| A-086 | The bare Realistic airframe flies the standard aerobatic set before any Instructor tuning | Partly | `test/handling.ts`, `test/modes.ts`, `test/damage.ts`, `test/mouseaim.ts` | Flown by hand with no Instructor: a full aileron roll, a loop, held inverted flight, a steady sideslip, a spin, a one-g and an accelerated stall, a take-off, a pull out of a dive. Not flown by hand: barrel roll, Immelmann, Split-S, chandelle, hammerhead, a power-off glide. These tests were written after the Instructor, not before it. Nothing is scripted. |
| A-091 | Adapter feeding the existing water forces into the rigid body | Partly | `flyer.ts` substep | The water is kept and joined by a hand-over, not an adapter: 04's model on the water, the rigid body from unstick, and one step of 04's model to judge the touchdown. Water forces never act on the rigid body. Brief §12 asks for an adapter only if one is necessary. |
| A-100 | Flight telemetry export for debugging and tests | Partly | `module.ts` state `flight`; 04 `Sortie.ts` telemetry | A block of plain numbers (angles, load, rates, surfaces, limiter, propeller speed, damage). No Mach number, energy figures, forces or moments, and no stream. More is Phase 3. |
| A-107 | Assertions as envelopes (within a per cent), not exact trajectories | Built | `test/modes.ts`, `test/energy.ts` | Bounds of 3 to 10 %. No curve-error measure. |
| A-117 | Per-aircraft metric table as a test output | Partly | `test/modes.ts`, `test/energy.ts`, `test/handling.ts`; `docs/arcade/18-flight.md` | Printed, and in the record: top speed, climb, sustained turn, stall, glide ratio, roll rate. Printed only: the speed and load of an accelerated stall, the time of a level acceleration. Not there: excess power, instantaneous turn, best lift over drag, loop energy, power-off deceleration. |

## DR-WT-05: aircraft-specific flight models

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| A-009 | Narrow interfaces: state in, forces and moments out; no tracking, rendering or camera inside the solver | Built | `model6.ts` airStep | Pure numbers. Its inputs are the airframe, handling, `Tune`, state, surfaces, power and the air. |
| A-035 | Coefficients from lifting-line or panel estimates, drag from top speed, control derivatives from step responses | Partly | 04 `FlightPhysics.ts`; `model6.ts` HANDLING | 04 fitted zero-lift drag to top speed and took induced drag and lift slope from aspect ratio. The stability and control figures are estimates [E], not from a lifting-line code or step-response fits. |
| A-039 | Propeller from advance ratio with thrust and torque coefficients | Deferred (Phase 3) | | Thrust is 04's rule, kept: static thrust when slow, efficiency times power over speed when fast. No advance ratio. `revInAir` gives a propeller speed for the picture, the sound and over-rev damage; thrust does not come from it. In the record's Phase 3 plan. |
| A-040 | Single-propeller reaction torque from shaft torque (S.6B, M.33) | Partly | 04 `FlightPhysics.ts` (`torque`, swingRate); `model6.ts` airStep (`torqueRate`) | An empirical torque: 04's swing on the water and its roll at low speed and high power, carried into the rigid body. Not computed from shaft torque. Realistic only. |
| A-041 | M.C.72 contra-rotating pair modelled as two; never a hard-coded zero | Deferred (Phase 3) | 04 `FlightPhysics.ts` MC72 (`torque: 0`) | 04's zero is kept. Two rotors need the shaft model that is Phase 3. |
| A-042 | M.33 thrust-line offset moment | Built | `model6.ts` HANDLING (`thrustArm`), airStep (`Mt`) | 0.9 m for the M.33, 0.3 m for the racers [E]. Only a change of power is felt; the trim takes out a steady thrust. Arcade feels 0.3 of it. |
| A-045 | Finite engine thermal model | Deferred (Phase 3) | | Brief §10. |
| A-048 | Race and record engines as separate variants | Deferred (Phase 3) | 04 `FlightPhysics.ts` S6B | One rating each. The S.6B's is the race engine, as the report wants for ordinary flying. The sprint engine is not stored. |
| A-057 | Arcade control-rate boost of 10 to 25 % | Built | `model6.ts` airStep (`rate`); `modes.ts` | The surface rate is multiplied by `control`, 1.2 in Arcade (inside the report's range). |
| A-058 | Arcade keeps 95 to 100 % of baseline aerodynamics | Built | `modes.ts` PRESETS.arcade | Drag, and lift up to the stall, are unchanged (100 %). |
| A-060 | Graded stall-recovery and spin-damping assistance (Arcade 60 to 90 %, Realistic 0 to 20 %) | Partly | `modes.ts` (`stallDrop`, `departure`) | All or nothing, as War Thunder's own switch is: Arcade removes the wing drop and the departure entirely, Realistic keeps them. No graded strengths. |
| A-061 | Raise Arcade maximum lift only as a last resort | Not applicable | | Not needed and not done: maximum lift is the same in both presets. |
| A-064 | The three keep the same rank order of traits in both presets | Built | `test/modes.ts` | Tested for top speed, climb and turn time. |
| A-071 | Arcade structural protection as a limiter; Realistic a failure model | Partly | `damage.ts` DAMAGE_RULES; `flyer.ts` substep (`R.gMax`); `modes.ts` (`gShare`) | Realistic: the Instructor holds her to 0.9 of the limit and failure is on. Arcade: failure is switched off and the Instructor may ask 1.2 times the limit. That is protection by a switch, not by a limiter that keeps her inside. |
| A-085 | Sensitivity means how fast the controls follow the input, not performance | Built | `controls.ts` update | Mouse sensitivity, curve and smoothing act on the input only. The key ramp (full in a sixth of a second) is fixed, not a setting. |
| A-096 | Relative personalities of the three | Partly | `model6.ts` HANDLING; `test/energy.ts`, `test/modes.ts`, `test/handling.ts` | Tested: the M.33 rolls quickest and glides furthest; the rank orders hold; slow and at full power the S.6B rolls with her torque and the M.C.72 does not. But the S.6B and the M.C.72 have almost the same handling figures, and the M.C.72's "strongest stiffening" is not distinct. Acceleration is tested between presets, not between aircraft. |
| A-097 | Body frame convention; centre of gravity and reference points marked from the model files | Deferred (Phase 3) | `vec.ts` | The game's own frame is kept (X port, Y up, Z nose). No points were taken from the models: the thrust arm and wing height are estimates. The models are untouched (brief §2). |
| A-098 | War Thunder analogue aircraft for behavioural calibration | Needs War Thunder | | No analogue was flown or measured. |
| A-104 | Test: Arcade never departs under full stick; Realistic shows a natural stall and wing drop | Built | `test/modes.ts`, `test/handling.ts` | The stick held right back for eight seconds, guard off; and the stick right back with full rudder for nine: Realistic spins, Arcade does not. Full aileron with them is not tested. |
| A-105 | Test: the S.6B's torque effect materially greater than the M.C.72's | Built | `test/handling.ts`; `test/mouseaim.ts`; 04's `test/arcade/seaplane/physics.ts` | In the air, slow and at full power with nothing holding her, the S.6B rolls left more than 6 degrees in three seconds and the M.C.72 less than 2. On the water the S.6B swings more than 25 degrees on her run and the M.C.72 runs straight. |
| A-109 | Standard test condition (sea level, no wind, neutral trim, smooth water) | Built | `test/_fly.ts` rig | Calm air and a flat sea unless a test sets a wind. No fuel fraction (no fuel). |

## DR-WT-06: engine and propeller simulation

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| B-001 | A continuous shaft-speed state from a torque balance, in place of the normalised power number | Partly | 04 `Sortie.ts` (`rev`); `damage.ts` revInAir; `module.ts` airRev | A propeller-speed number exists: 04's `rev` follows power with a lag, and in the air this layer brings it to `revInAir` (a fitted curve of power and airspeed [E]) with a lag of 0.5 s up and 1.2 s down. It is not a torque balance, and thrust does not come from it. Power is still 04's normalised number. The torque balance is in the record's Phase 3 plan. |
| B-002 | First-order induction lag, so the throttle does not give power at once | Already there (04) | 04 `FlightPhysics.ts` engineStep | 1.1 s up, 0.7 s down, 2.2 s to start; unchanged. This layer adds only the lever's own travel (1.6 s). |
| B-003 | Brake power as a product of factors (rpm, manifold pressure, density, mixture, temperature, damage) | Partly | `damage.ts` capability; `flyer.ts` substep | Only the damage factor was added (down to 0.35 of power). The others are not modelled; most are Phase 3. |
| B-004 | Low-rpm torque map or a guard at cranking and idle | Already there (04) | 04 `FlightPhysics.ts` (IDLE); 04 `Sortie.ts` (REV) | An idle power and fixed starter and tick-over speeds. No torque map. |
| B-005 | Coefficient-table propeller (thrust, torque, efficiency from advance ratio) | Already there (04) | 04 `FlightPhysics.ts` thrust | The simple version only, and it is 04's: thrust-limited when slow, power-limited when fast. No tables (the report gives no table values). |
| B-006 | Static and low-speed thrust fallback from an actuator disc with an empirical factor | Already there (04) | 04 `FlightPhysics.ts` airframe (`thrustStatic`) | |
| B-007 | Windmilling comes from propeller torque; drop the separate windmill drag term, never both | Already there (04) | 04 `FlightPhysics.ts` thrust (WINDMILL); `damage.ts` revInAir | 04's drag term is kept and is the only windmilling drag: there is no propeller-torque model to double it. In the air the shown propeller keeps turning with the throttle closed (`test/damage.ts`). |
| B-008 | Energy and sign assertions on engine, shaft and useful power | Partly | `test/energy.ts` | The aircraft's energy change is checked against thrust-less-drag work (within 3 %). There is no shaft power to assert against. |
| B-009 | Reaction torque from actual shaft torque, replacing the empirical swing | Deferred (Phase 3) | | 04's `swingRate` and `torque` figures are kept. |
| B-010 | Gyroscopic moment from the propeller | Deferred (Phase 3) | | Not modelled. |
| B-011 | Slipstream over the tail | Deferred (Phase 3) | | Not modelled. |
| B-012 | P-factor | Deferred (Phase 3) | | Not modelled. |
| B-013 | Two opposite rotor states for the M.C.72 in place of `torque: 0` | Deferred (Phase 3) | 04 `FlightPhysics.ts` MC72 | 04's zero is kept. Her two propellers are drawn turning opposite ways (04). |
| B-014 | Per-aircraft propulsion data ledger with provenance | Already there (04) | 04 `figures.ts` | 04's record of each figure with its kind and source, and `ENGINES`. |
| B-015 | Source or correct the S.6B's propeller rpm (1,770 against about 1,936) | Already there (04) | 04 `figures.ts` (`propRpm`) | 04 gives its source (Weyl, a 0.553 gear) and records the other figure as unresolved. Not changed here. |
| B-016 | A rating table (race, sprint, experimental) in place of one power figure | Deferred (Phase 3) | | One rating, the race engine's (04). The sprint rating is named in the record's Phase 3 plan. |
| B-017 | Keep the M.33's 450 hp and 2,200 rpm as an openly uncertain working value | Already there (04) | 04 `FlightPhysics.ts` M33 | 04's comment gives the published spread (400 to 507 hp). |
| B-018 | Use the record configuration for the M.C.72 (3,000 hp at 3,300 rpm) | Already there (04) | 04 `FlightPhysics.ts` MC72 | |
| B-019 | No invented engine controls (no governor, no radiator flap) | Built | `controls.ts` BINDINGS, UNAVAILABLE | The only engine controls are the throttle and engine on or off. |
| B-020 | Engine preset policy layered over one common engine | Built | `flyer.ts` substep (`P.boost`); `modes.ts`; `damage.ts` DAMAGE_RULES (`overRev`) | One engine model. Arcade has more thrust in the air (by aircraft and by speed, A-051) and no over-rev damage. |
| B-021 | Three separate axes: preset, flight-control mode, engine-management mode | Partly | `modes.ts`; `controls.ts` | The first two are separate. There is no engine-management mode (Phase 3). |
| B-022 | Arcade power raised only if a War Thunder calibration shows it | Needs War Thunder | `modes.ts` (`boost`) | Arcade thrust is raised already (1.32 when slow, 1.21 or 1.26 at top speed), set so that each aircraft's ratios fall inside the stat-card ranges, the M.33's speed ratio at the 1.07 displayed for the He 51. No calibration against the game was made. |
| B-023 | Propeller animation driven by accumulated shaft angle | Already there (04) | 04 `Seaplane.js` update (`spinT`); `module.ts` airRev | 04 advances the model's own spin clip by `rev`. In the air this layer feeds `rev` the air's effect, so the drawn propeller follows it. |
| B-024 | The rpm read-out shows physical rpm, not normalised power | Already there (04) | 04 `Sortie.ts` telemetry (`rpm`, `engineRpm`) | Both come from `rev`, which in the air now includes the air's effect. |
| B-025 | Water and air code take the propulsion force exactly once | Built | `flyer.ts` substep | Each step runs 04's water step or the rigid body's, never both. Arcade's thrust help acts in the air only and is eased in over three seconds, so nothing steps at unstick (A-051). |
| B-026 | One propulsion reset and shutdown API; compatibility getters | Not applicable | | No new propulsion module was written. 04's `s.engine` and `s.power` are still the state. |
| B-027 | Fixed 120 Hz propulsion step, never the frame's time step | Already there (04) | 04 `Sortie.ts` step; `flyer.ts` substep | The engine steps at 1/120 s while she is free. The shown propeller speed is eased once a frame with an exact decay. |
| B-028 | The fourteen-step calibration order; do not refit drag before the propeller is settled | Not applicable | | An order of work. Drag was not refitted: 04's values are untouched. |
| B-029 | New propulsion regression tests; keep 04's physics regressions | Partly | `test/modes.ts`, `test/damage.ts`, `test/handling.ts`; 04's `test/arcade/seaplane/physics.ts` | 04's tests are kept. New: top speed on the rigid body within 3 %; the propeller's speed at rest, at top speed, in a dive and windmilling; the throttle opened (about two thirds of the power after 1.1 s) and chopped; a glide and an alighting with the engine stopped; level acceleration. The report's shaft scenarios (rpm balance, windmill equilibrium, restart in flight) wait for the shaft model (Phase 3). |
| B-030 | Timestep convergence at 1/60, 1/120 and 1/240 s | Built | `test/handling.ts` | The rigid body alone (the S.6B, a scripted stick, the engine at fixed power) for eight seconds at 60, 120 and 240 steps a second: 120 is within 8 m and half a per cent of speed of 240, and the same run repeats to the last digit. The bounds are this project's; the report gives none. The engine's own lag is not in the test. |
| B-031 | Engine, propeller and propulsion state types as shared state and telemetry | Partly | 04 `Sortie.ts` telemetry; `module.ts` state `flight` (`rev`) | No such types. The numbers the sound needs are in 04's telemetry (power, rpm, engine rpm, load) and in the `flight` block. |
| B-032 | Coolant and oil thermal masses | Deferred (Phase 3) | | Brief §10. |
| B-033 | Thermal and overspeed damage reducing engine health | Partly | `damage.ts` damageAir (`overRev`); `test/damage.ts` | Built and now tested: a propeller driven past 1.1 of its full speed hurts the engine in Realistic and not in Arcade. Thermal damage is Phase 3. |
| B-034 | Fuel burn, mass and balance change, starvation, refuelling | Deferred (Phase 3) | | Phase 3 list. |
| B-035 | Mixture control | Deferred (Phase 3) | | Phase 3 list. |
| B-036 | Supercharger stage | Deferred (Phase 3) | | Phase 3 list. |
| B-037 | Ignition and starter sequence in place of the automatic start | Deferred (Phase 3) | `controls.ts` (`engine`) | 04's automatic start is kept. This layer adds an engine on and off key (I). |
| B-038 | Emergency power as a rating with a time and heat limit | Deferred (Phase 3) | | Phase 3 list. |
| B-039 | Optional historical failure profile for the M.C.72's engine | Deferred (Phase 3) | | Phase 3 list. |
| B-040 | Localhost telemetry logger and step-response experiments on proxy aircraft | Needs War Thunder | | Not made. |

## DR-WT-07: seaplane hydrodynamics and water operations

Lekan excluded this report's proposals as a whole (brief §12). Its last four rows bear on the air
side.

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| B-041 | Station-based buoyancy for each hull and float | Excluded by Lekan | | Brief §12. |
| B-042 | Immersion and velocity drag with a hump and low-speed damping | Excluded by Lekan | | Brief §12. 04's hump is kept. |
| B-043 | Planing lift, step separation, spray drag | Excluded by Lekan | | Brief §12. |
| B-044 | Impulse touchdown model with a report for each contact | Excluded by Lekan | | Brief §12. 04's touchdown rule is kept and still judges every arrival. |
| B-045 | Emergent porpoising and capsize | Excluded by Lekan | | Brief §12. |
| B-046 | Water rudder, weathervaning, no hidden yaw torque | Excluded by Lekan | | Brief §12. 04's steering is kept. |
| B-047 | Tension-only mooring line on the rigid body | Excluded by Lekan | | Brief §12. 04's mooring is kept. |
| B-048 | Wake and spray driven by drag power and contact events | Excluded by Lekan | | Brief §12. |
| B-049 | Water surface provider (height, normal, velocity) | Excluded by Lekan | | Brief §12. |
| B-050 | Derived regime labels with hysteresis; never switch forces by regime | Excluded by Lekan | `flyer.ts` substep | Brief §12 for the estimator. The rule itself is not met on the air side: the model is switched at 04's unstick and at the surface (see B-056). |
| B-051 | Arcade water Instructor (porpoise damping, impact forgiveness, trim help) | Excluded by Lekan | `instructor.ts` instructorWater | Brief §12. What exists is only what is asked of 04's model under Mouse Aim: rudder to the aim, the swing met, the stick eased back to lift off. |
| B-052 | Water telemetry and 22 water tests; War Thunder water acceptance bands | Excluded by Lekan | | Brief §12. |
| B-053 | The S.6B's float asymmetry | Excluded by Lekan | | Brief §12. |
| B-054 | Preset flags mirroring the mission editor (stalls and spins, flutter, real damage, manual trim, torque and gyro, performance boost) | Partly | `modes.ts` PRESETS; `damage.ts` DAMAGE_RULES | The same as A-052: equivalents for all but manual trim, under other names; Realistic's torque is on. |
| B-055 | Realistic follows the mission editor: torque and gyro off | Not done | `modes.ts` PRESETS.realistic (`torque: 1`); `test/handling.ts` | Realistic has torque on, by choice, and the record now states the choice and why (DR-WT-04, 05 and 06 want it felt; the Instructor meets it under Mouse Aim). It is one number in `modes.ts`. |
| B-056 | One rigid body sums every force; no switch between a boat and an aeroplane; no direct writes of velocity | Partly | `flyer.ts` substep, toPath; `model6.ts` airFromPath | In the air one rigid body sums lift, drag, thrust and weight. Across the water line the model is switched, because 04's water model may not be changed: the rigid body is started from 04's state at unstick, and 04's state is written from it each step. |
| B-057 | Log every assistance force and moment apart from the physical ones | Built | `instructor.ts` instructorAir; `module.ts` state `flight` | The Instructor makes no force of its own: it only moves three surfaces. What it is doing (limiter, pushing, ground share, off-aim angle) is in the state block. |

## DR-WT-08: damage, structural stress and emergencies

Lekan asked for a much simpler damage system than this report proposes (brief §11).

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| B-058 | Recoverable over-g stress accumulator with a failure threshold | Built | `damage.ts` damageAir, STRESS; `test/damage.ts` | Exponent 2 and a recovery half-life of 0.6 s, both inside the report's ranges (1.5 to 4; 0.1 to 2 s). The g limits are this project's estimates. |
| B-059 | Overspeed channel by dynamic pressure | Built | `damage.ts` damageAir, FLUTTER, vne; `test/damage.ts` | Flutter builds above her never-exceed speed, marks the airframe, then breaks her. Realistic only. |
| B-060 | Separate flap overspeed envelope | Not applicable | | No flaps. |
| B-061 | No permanent fatigue from repeated high-g manoeuvres | Built | `damage.ts` damageAir; `test/damage.ts` | Overstress leaves no mark: the stress goes when she eases off, and only a load that is held breaks her. Tested as a rule and in flight. |
| B-062 | Earlier damage lowers the allowable g | Built | `damage.ts` damageAir (`lim`), capability (`gLimit`) | The limit falls by up to 30 % with airframe damage, and the Instructor's limit falls with it. No test of its own. |
| B-063 | Arcade protected by an envelope limiter in the Instructor, not by a stronger structure | Partly | `flyer.ts` substep (`R.gMax`); `damage.ts` DAMAGE_RULES.arcade | The Instructor limits load in both presets. In Arcade its limit is 1.2 times the structural figure and overstress is simply off, so nothing keeps her inside the figure. See A-071. |
| B-064 | Damage causes kept apart, with a preset modifier for each | Built | `damage.ts` DamageRules, DamageEvent | Five causes are named: overstress, flutter, over-revving, hard arrival, collision. Thermal, fluid loss and propeller strike are not modelled. |
| B-065 | Preset damage policy: Arcade softened (collision 0.35 to 0.75), Realistic full | Built | `damage.ts` DAMAGE_RULES; `test/damage.ts` | Arcade keeps 0.5 of an impact (inside the report's range) and has overstress, flutter and over-rev damage off. |
| B-066 | Collision damage from the normal speed at the contact point and effective-mass energy | Partly | `damage.ts` damageBump; `module.ts` (collide wrapper) | A simple version: on the water, a bump against something solid costs airframe by her speed (nothing under 3 m/s, up to 0.25 at 14). Not from normal speed or energy. The function is tested; its wiring in `module.ts` is not. In the air, or faster, it is 04's mishap as before. |
| B-067 | Hard-landing damage from sink rate, pitch, roll and symmetry | Partly | `flyer.ts` arrivals; `damage.ts` damageHardArrival; `test/damage.ts` | 04's rule sorts the arrival by sink, bank, pitch and speed into clean, hard or crash. This layer charges a fixed cost for a hard one (airframe 0.3, engine 0.15). Three steps, not a continuous scale. |
| B-068 | Engine power falls with damage, smoothly | Built | `damage.ts` capability (`power`); `flyer.ts` substep; `test/damage.ts` | Down to 0.35 of power. It acts on thrust in the air and on the lever on the water. The change comes at once when the damage is done. |
| B-069 | Control authority falls with damage (20 to 80 %) | Built | `damage.ts` capability (`control`); `test/damage.ts` | Down to 0.35 of control power and rate (inside the report's range). Test: six tenths hurt, she rolls more slowly and still comes onto the aim. |
| B-070 | Lift loss and drag rise with damage | Partly | `damage.ts` capability (`drag`); `flyer.ts` substep (`T.lift`, `T.asym`) | Drag rises by up to 60 %. Lift is lost only when the structure has failed (a quarter left, unevenly). No lift loss from partial damage. |
| B-071 | Severe damage leaves her in the player's hands; no automatic reset | Partly | `flyer.ts` substep; 04 `Sortie.ts` mishap | Badly hurt, she still flies with a third of her controls and power. A structural failure takes the controls away and she falls; when she meets the sea, 04's mishap tows her home by itself. That automatic tow is 04's, and brief §11 asks for it kept. |
| B-072 | Recovery to a dock for repair; reset only by choice or when recovery is impossible | Built | `flyer.ts` reset; `damage.ts` mend; `module.ts` (wrapped update) | One rule, not five states: she stays hurt until she is back at her mooring (taxied, towed or reset), and is mended there at once. |
| B-073 | An engine-failure glide and an emergency alighting remain possible | Built | `test/handling.ts`; `test/energy.ts`, `test/mouseaim.ts` | Tested with the engine stopped at 350 m: she glides down and alights under Mouse Aim, all three. Damage itself never stops the engine outright (a third of power is left). |
| B-074 | The Instructor works with what damage leaves, and never makes authority that is not there | Built | `instructor.ts`; `flyer.ts` substep; `test/damage.ts` | It only moves surfaces, and damage scales what they do. Its load limit comes from the damaged structure. |
| B-075 | Damage as a separate service with a fixed update order | Built | `damage.ts`; `flyer.ts` substep | Pure functions. What damage leaves is read at the start of a step, and damage is added at its end. |
| B-076 | One vibration signal for sound and camera from propeller and engine damage and stress | Partly | `module.ts` (`ci.buffet`), state `flight` | The camera's shake takes the largest of stall buffet, flutter, stress, and load from seven tenths of her limit. The sound is given stress, flutter, buffet and load as separate numbers. Engine damage adds no vibration. |
| B-077 | Condition feedback of the game's own: no health bar, short callouts, a line-art schematic | Partly | `module.ts` report | Short toasts through the existing toast, said once each. No health bar. No schematic (a new HUD is excluded, brief §6). |
| B-078 | Component damage graph | Excluded by Lekan | | Brief §11: no individual component failures. |
| B-079 | Parts that separate, with mass and inertia updated | Excluded by Lekan | | Brief §11: no detachable wings. |
| B-080 | Control-linkage failure apart from surface damage | Excluded by Lekan | | Brief §11. |
| B-081 | Thermal failure and coolant damage | Deferred (Phase 3) | | Brief §10. |
| B-082 | Fuel tank and line leaks | Excluded by Lekan | | Brief §11: no fuel leakage. |
| B-083 | Float puncture and water ingress | Excluded by Lekan | | Brief §11 and §12. |
| B-084 | Wingtip strike, cartwheel, capsize | Excluded by Lekan | | Brief §12. |
| B-085 | Propeller strike with lost efficiency and vibration | Deferred (Phase 3) | | Component damage (Phase 3 list). |
| B-086 | Smoke, steam and oil effects | Excluded by Lekan | | Brief §11: nothing leaks, so there is nothing to show. |
| B-087 | Dock repair and refuel system, condition display, warning modules | Deferred (Phase 3) | | The simple forms are B-072 and B-077. |
| B-088 | Damage test suite and determinism | Built | `test/damage.ts`; `test/handling.ts` | Brief and sustained overload, recovery with no mark, Arcade protection, flutter, over-revving, hard arrival, bump, mending, flights in each aircraft, an engine-out alighting, and the same loads giving the same damage to the last digit. The step-size test is of the flight model, not of the damage rule. The report's hard-landing matrix belongs to 04's touchdown rule. |
| B-089 | Structural-overload calibration in War Thunder | Needs War Thunder | | Not made. |

## DR-WT-09: animation, sound and physical feedback

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| B-090 | An immutable feedback snapshot built once per fixed step | Partly | `module.ts` state `flight`; 04 `Sortie.ts` telemetry | The numbers exist, but as a block built when it is read, from the latest state, rounded to two places. Not a snapshot per step. |
| B-091 | One-way flow: physics, snapshot, presentation; no raw input in presentation | Built | `module.ts` (wrapped update, surfacesOf) | In the air on the rigid model, whoever flies, the surfaces, camera and marks are drawn from the aircraft's state. On the water, and with `bodyModel: classic`, the drawing is 04's own, unchanged. `module.ts` has no Node test. |
| B-092 | Presentation as a third axis; the same mapping in every preset | Built | `camera.ts`; `controls.ts` FlightSettings (`shake`, `horizonRoll`, `speedFov`, `cockpitRoll`) | The camera and the feedback take no preset. The player's camera settings are apart from preset and profile. |
| B-093 | Engine vibration from oscillators that follow rpm and load, with a little noise | Built | `camera.ts` update (`eph`); `module.ts` (`ci.engine`, `ci.rev`) | Two sines whose rate follows the propeller's speed (about 6 a second at rest to 24 flat out) and whose size follows power. The rate is not her firing or blade-pass frequency. No noise term. A camera turn of at most 0.035 degree. No test of the rate. |
| B-094 | Buffet from the margin to the stalling angle (from 0.70 to 0.90 of it, full at 0.95 to 1.05) | Built | `module.ts` (`ci.buffet`); `camera.ts`; `test/camera.ts` | From 0.8 to 1.0 of the stalling angle (inside both ranges). |
| B-095 | Buffet scaled by dynamic pressure | Built | `module.ts` (`ci.buffet`) | By the square root, against her speed at 1.3 times the stall [E], bounded 0.4 to 1.6. `module.ts` has no Node test. The `buffet` number in the state block is the unscaled one. |
| B-096 | Buffet term from uneven separation on the two wings | Deferred (Phase 3) | | Needs two wings (A-025). |
| B-097 | A g-stress channel separate from buffet, starting at 60 to 80 % of the limit | Partly | `module.ts` (`ci.buffet`); `damage.ts` (`gShare`, `stress`) | Load is now felt from seven tenths of her structural limit, in either preset (inside the report's range). In the camera it still goes into the one buffet input, so it shakes as buffet does and only the larger of the two shows. For the sound, load over the limit is its own number (`loadOverLimit`). |
| B-098 | Shake only from real states, added after the chase transform, small; none from speed alone | Built | `camera.ts` update, external; `test/camera.ts` | Test: no engine, no buffet, no jolt, and the picture is still. |
| B-099 | Chase camera spring, and a view blended from body and velocity | Built | `camera.ts` update | See D-009 and D-012. |
| B-100 | Camera impulse from the water-contact impulse, decaying in 0.10 to 0.30 s | Partly | `module.ts` (`state.jolt`); `camera.ts` (`joltE`) | A jolt on an arrival (0.35, or 1 for a hard one), on a mishap and on damage, with a half-life of 0.09 s. Its size goes by the kind of arrival, not by the impulse: 04's water model gives no impulse and may not be changed. |
| B-101 | Speed felt through optic flow and related cues; no speed lines; no change of field of view | Partly | `module.ts` (`ci.widen`); `sheet.ts` | No speed lines. But the external view widens by up to 4 degrees toward top speed. This report proposes no such change; the record states it is the game's own, and it is a setting (0 turns it off). |
| B-102 | Propeller drawn in three regimes with a crossfade that has hysteresis | Already there (04) | 04 `Seaplane.js` update (showPropellerMotion) | Two regimes (blades, then blurred sweeps) with hysteresis, on 04's models. Not changed. |
| B-103 | The M.C.72's two propellers as two contra-rotating systems, not one four-blade disc | Already there (04) | 04 `Seaplane.js` | The model's own spin clip turns them opposite ways. One clip time drives both. |
| B-104 | One central engine-load value | Already there (04) | 04 `Sortie.ts` load | Thrust now over static thrust. It does not include the Arcade factor or damage. |
| B-105 | Sound telemetry: blade-pass, firing and beat frequencies; rpm apart from throttle; wind from airspeed | Partly | 04 `Sortie.ts` telemetry; `module.ts` state `flight` | Propeller and engine rpm, lever, load and the air she feels are given, and in the air rpm now moves with airspeed apart from the throttle. The three frequencies are not given: the sound must work them out from rpm and 04's `ENGINES`. |
| B-106 | Sound parameters updated at 60 Hz or more, with timestamps | Partly | `module.ts` state `flight` | The block is as fresh as the frame it is read in. It carries no timestamp. |
| B-107 | Buffet and vibration strength do not vary by preset; differences come from the simulation | Built | `camera.ts`; `module.ts` | The mapping has no preset in it. (Rough air is halved in Arcade, which is simulation.) |
| B-108 | Control surfaces drawn from their actual position after the Instructor | Built | `module.ts` surfacesOf; `model6.ts` airStep | In the air on the rigid model the drawn surfaces are the rigid body's, on 04's pivots through 04's travel, whether a mouse or a body flies. On the water, and with `bodyModel: classic`, 04 draws them. Surface rates are 112, 84 and 70 degrees a second (the report's prior is 80 to 250). |
| B-109 | Cockpit stick, pedals and throttle animation | Excluded by Lekan | | Brief §6. |
| B-110 | Instrument needles with damping | Excluded by Lekan | | Brief §6. 04's needles are untouched. |
| B-111 | Canopy mechanics; airframe flex | Excluded by Lekan | | Brief §2 and §6: no re-rigging. |
| B-112 | Condensation by humidity, angle of attack, g and speed | Deferred (Phase 3) | | Not asked for. |
| B-113 | Exhaust and smoke gated by engine state | Deferred (Phase 3) | | Not asked for. |
| B-114 | Water spray feedback through the existing wake and spray | Excluded by Lekan | | Brief §12: spray and wake are kept as 04 has them. |
| B-115 | Layered aircraft audio graph | Excluded by Lekan | | Brief §10 and §13: the sound is another prompt's work. |
| B-116 | Cockpit and exterior sound, distance, Doppler | Excluded by Lekan | | Brief §10 and §13. |
| B-117 | Generated audio layers for each aircraft | Excluded by Lekan | | Brief §10: no audio generation. |
| B-118 | Deterministic feedback tests | Partly | `test/camera.ts` | Shake only from real causes, the same motion at three frame rates, the same placing at three picture shapes. No tests for: input never moving a drawn surface, the propeller following rpm, the shake's rate following the propeller, the M.C.72's counter-rotation, load apart from buffet. `module.ts`, where the feedback is joined up, has no Node test. |
| B-119 | Synchronised state, video and audio capture, and comparison with War Thunder | Needs War Thunder | `wt-fly.mjs` | The Tidewater side: stills, ten samples a second and a film. No War Thunder capture. |

## DR-WT-10: test flights, replays, inspection, AI and broader features

Lekan deferred this report's subjects to Phase 3 (brief, lines 290 to 307).

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| B-120 | Flight laboratory: launch-state schema, named starts, exact restart | Deferred (Phase 3) | `test/_fly.ts` airborne | Phase 3 list: test-flight configuration. The tests can start her in the air at a speed and height; the page cannot. |
| B-121 | Lab actions: restart, repair in place, return to a water start | Deferred (Phase 3) | | 04's reset (R) is the only one. |
| B-122 | Canonical aviation types and one aircraft command interface | Deferred (Phase 3) | `flyer.ts` FlightCommand | This layer has its own command type (aim, held axes, stick, throttle). |
| B-123 | Preset and control scheme apart, with a legacy profile | Built | `controls.ts` (`scheme: classic`, `bodyModel: classic`); `flight.flags.ts`; `test/controls.ts`, `test/body.ts` | With both set to classic the aircraft are 04's. The old keys are tested not to engage this layer, and `test/body.ts` flies 04's model as its reference. |
| B-124 | Telemetry bus | Deferred (Phase 3) | | Phase 3 list. A state block exists (A-100). |
| B-125 | Lab HUD and debug panel with force vectors, graphs and export | Deferred (Phase 3) | | Only the five lines of `flyDebug` (C-044). |
| B-126 | Benchmark suite that saves reproducible traces | Deferred (Phase 3) | | The Node tests print measured tables; none is saved. |
| B-127 | Stat cards made from benchmarks | Deferred (Phase 3) | | Phase 3 list: aircraft inspection. |
| B-128 | Tutorials driven by telemetry | Deferred (Phase 3) | | Not asked for. |
| B-129 | 3D inspection viewer | Deferred (Phase 3) | | Phase 3 list. |
| B-130 | Replay recorder and player | Deferred (Phase 3) | | Phase 3 list. |
| B-131 | Replay storage with export and import | Deferred (Phase 3) | | Phase 3 list. |
| B-132 | Replay cameras | Deferred (Phase 3) | | Phase 3 list. |
| B-133 | AI pilot that produces commands, never transforms | Deferred (Phase 3) | | Phase 3 list. |
| B-134 | AI guidance (path following, energy control, formation, pylon racing) | Deferred (Phase 3) | | Phase 3 list. |
| B-135 | AI water take-off and landing | Deferred (Phase 3) | | Phase 3 list. |
| B-136 | Multiplayer | Deferred (Phase 3) | | Not asked for. |
| B-137 | Versioned aircraft definition contract | Deferred (Phase 3) | | Not asked for. |
| B-138 | Activity sets | Deferred (Phase 3) | | Not asked for. |
| B-139 | War Thunder Arcade and Realistic paired calibration, and a camera calibration protocol | Needs War Thunder | | Not made. |
| B-140 | New `src/aviation/physics` facade | Deferred (Phase 3) | `model6.ts` | The rigid-body model is one file in `src/arcade/flight/`. No facade. Its hydrodynamics part is excluded (brief §12). |

## Follow-up: Air Arcade against Air Realistic

| ID | What the report asks for | Status | Where | Note |
|---|---|---|---|---|
| A-003 | Further independent axes: device, Instructor profile, damage policy, engine policy, camera, HUD, water assistance | Partly | `controls.ts` FlightSettings; `modes.ts`; `damage.ts` | Separate: device, control profile, the Instructor's switches, camera settings. Tied to the preset: damage rules and the Instructor's limits. Not present: engine policy (Phase 3), HUD and water assistance (excluded). |
| A-037 | Inertia shared across modes | Built | `model6.ts` HANDLING, Tune | No preset touches mass or the radii of gyration. |
| A-047 | Engine-management policy separate from engine physics | Deferred (Phase 3) | `damage.ts` DAMAGE_RULES (`overRev`) | No engine-management layer. The only engine rule that differs by preset is over-rev damage. |
| A-054 | Arcade deltas stay neutral until a measurement supports a change | Partly | `modes.ts` PRESETS.arcade | Drag and lift are neutral. Thrust and control are not (thrust 1.21 to 1.32 by aircraft and speed, control 1.2): they were set so that the ratios fall inside the stat-card ranges, without a measurement of any comparable aircraft. |
| A-065 | Aircraft helpers as their own layer, not hidden in coefficients | Built | `instructor.ts` InstructorRules; `flyer.ts` | The Instructor's rules are data apart from `Tune`. Two of its switches are the player's. |
| A-066 | Use War Thunder's displayed Arcade and Realistic ratios only to choose which aircraft classes to measure | Needs War Thunder | `test/modes.ts` RANGE; `modes.ts` (`boost`) | No class was measured. The M.33 is now placed in the class the report names for her (the He 51), and her thrust help is set so that her speed ratio comes out at that card's 1.07 (the record's figure). Beyond that the ratios are used as pass ranges for the presets, which is more than the report advises; the record says so. They are displayed statistics for six other aircraft. |
| A-077 | Control law: roll, pitch and yaw rate commands with rate damping, then allocation to surfaces | Built | `instructor.ts` instructorAir (`pCmd`, `qCmd`, `rCmd`) | Close to this law. Pitch is commanded through angle of attack and load, not a climb-angle error. The gains are this project's. |
| A-079 | Mouse Aim means the same in both presets; only limits and gains change | Built | `instructor.ts`; `modes.ts` (`rules`, `gShare`); `test/mouseaim.ts`, `test/damage.ts` | Every Mouse Aim test runs in both presets. Realistic is held further from the stall and inside the structure. |
| A-092 | Water attitude-assist flag and damage tolerance policy | Excluded by Lekan | | Brief §12 for the water assist. The damage half exists as `DAMAGE_RULES.impact`. |
| A-108 | Stored golden trajectories for each scenario | Deferred (Phase 3) | | Tests assert envelopes; no trajectory is stored. Phase 3 list: replay and telemetry. |
| A-111 | Paired Arcade and Realistic campaign of 24 tests in War Thunder | Needs War Thunder | | Not made. |
| A-113 | Least-squares fit of the Arcade deltas to those measurements | Needs War Thunder | | No measurements to fit. |
| A-115 | Blind identification test with experienced War Thunder pilots | Needs War Thunder | | No person has flown it. |
| A-116 | Mouse Aim step-response error targets against reference traces | Needs War Thunder | `test/mouseaim.ts` | The Tidewater side is measured (a 5 degree step, a 90 degree turn, a reversal). There is no War Thunder trace to compare with. |
