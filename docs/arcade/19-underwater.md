# 19 Underwater: exploration and ruin collision (record)

Lekan's brief of 2026-12-20, "Tidewater 19 — underwater exploration and ruin collision", run by Claude
Fable 5.2 on 2026-12-20. Branch `game/19-underwater`, from `game/01-verb` at
`cd3e34e7e8942473e8740e297c036f2588994615`. No helpers were used. A narrow extension of 01 The Verb's
opt-in behaviour: nothing here runs unless `src/arcade/underwater/module.ts` switches it on, and
`?deep=off` leaves all of it off.

What was asked: dive from the surface, swim between the drowned columns, follow the slope into the
basin, skim the actual seabed, circle the ruins and return to open water; a gap big enough for the
dolphin is swum through; stone and the seabed stop or redirect; the movement, surface swimming, breach
timing and camera feel that work are kept.

**Nothing here says it is a pleasure to swim.** No person has played it. Every result is from unit
tests, from synthetic players through the real input chain, or from frames I looked at. Section 6 says
which is which.

## 1. The two problems, as measured on the parent build

Measured offline against the REAL site (Tidewater's own terrain and reef, the scenery additions'
deterministic placement, the imported models' real triangles, the additions' own max-height fields:
`test/arcade/underwater/_world.ts`), with the dolphin's own simulation, sampler and obstacle
correction. Full output: `evidence/offline …/PARENT baseline at the ruins.txt` in the run folder.

**The site** (original bay; from `additions.placed.drownedTemple`): the colonnade's axis is x 4.5 from
z 124 (bed −14.1) to z 139 (bed −17.3), rows at x −0.5 and 9.5; six columns stand (four whole, two
broken), four lie fallen; the temple is at (4.5, 156), yaw 0.3, on a floor at −19.87; the ruined wall
is at (19, 150). In the Moanara Isles the same site lies four metres deeper (temple floor −23.88, four
columns standing).

### 1.1 The controller (why a dive did not reach the bed)

| What was done | What happened | Which rule bound |
|---|---|---|
| **W held** from the surface, Full Assist (the default), 12.8 m of water | stalls at **9.6 m**, nose down 85°, creeping at 0.45 m/s, 3.2 to 3.9 m short of the bed | `SIM.ASSIST_DEPTH_FRAC` (Full Assist keeps the dolphin above 75 % of the local depth) |
| …then **W let go** | levels in a second, then floats back to 1.3 m at 1.5 m/s | the verb's float (`VERB_SIM.FLOAT_UP`), by design: a standing player is never left deep |
| **C held** (the squat), 8 s | parks at **6.86 m** | `VERB_SIM.DIVE_MAX_M` (the six-metre coil limit; keeps the leap's timing) |
| W held, Standard assist | reaches the reference point's floor 1.2 m over the bed, nose down 85° | `SIM.SEABED_CLEAR`; and the nose (1.19 m ahead of that point) is then in the sand |
| A **standing body** leans forward 2° or more | dives as W does (no squat is read: 0.02) | the same two rules |
| A **waist-up body** leans forward 2° | already read as the start of its squat (0.21); 10° is the coil dive; parks 5.7 to 7.4 m; the un-fold is a burst | the fold IS the squat, and the lean is faded out as the squat deepens (`swimControls.bodyIntent`): it has no lean to dive deeper with. This is the seated limit in `01-verb.md` section 6, confirmed |

The swim mask (`MIN_SWIM_DEPTH` 1.8 m) does not bind at the ruins: every solid top is below −2.5 m.

### 1.2 The collision (why the ruins could not be entered)

The additions' contact surface is `GLBScenery.StructureField`: the highest solid at each 0.25 m of plan.
The dolphin's sampler takes `max(terrain, reef, field)` as "the ground", the simulation holds the
reference point 1.2 m above it with a spring, and the camera does the same.

| Route (Expert assist, level, so that only collision acts) | First wrong thing, where | Then |
|---|---|---|
| Straight at the standing column at (−0.5, 124), 3 m over the sand | t 2.16 s: the **nose is inside the stone** at (−0.53, −9.76, 123.34), 9.8 m down; the stone's way out there (−0.11, 0.05, −0.99) | worst 0.54 m inside; the body is thrown **6.8 m upward** at up to 14.7 m/s and comes out over the column's top |
| Into the temple by its north gap, 2 m over its floor | t 1.78 s: the nose is inside the roof's edge, from below, at (4.03, −15.24, 151.48), 15.2 m down; way out (0, −1, 0) | worst 0.67 m inside; carried **10.2 m up** and over the roof. The temple is never entered |
| A close pass along the ruined wall | no penetration | lifted 2.15 m |
| The same line 40 m west, open basin | nothing | nothing |

So: the body is a point with a floor under it. A column is a floor that jumps six metres (the body is
in the stone before the floor lifts it); a roof is a floor at the roof's top with nothing under it.

**Rendered geometry against the collision data** (`test/arcade/underwater/site.ts`): water that the
field calls solid and that a body fits in (0.45 m clear of the real triangles and of the bed), by model:

| Model | Closed by the field | Tallest closed column of water | What it is |
|---|---|---|---|
| `temple` | **332 m³** | 5.75 m | eight pillars on a ring of radius 4.1 m with 2.87 m gaps, a roof 4.75 m over the floor: **a gap, and an overhang** |
| `ruin_wall` | 26.7 m³ | 4.75 m | walls with openings |
| `rock_lump`, `rock_slab`, `rock_cluster` | 6 to 7 m³ each | 2.75 to 3.25 m | overhangs between leaning rocks |
| `statue_head` | 3.2 m³ | 1.75 m | a scan with holes (a shell with water in it; a wall all the same) |
| `column` | 0.7 m³ each | (the field's 0.25 m cells round its foot) | **a real pillar**: the field is right about where it is and wrong about how it is met |
| `boulder_layered`, `rock_tall` | 0 to 0.1 m³ | | solid |

## 2. What was built

| Part | Where | In one line |
|---|---|---|
| Solid volumes | `src/arcade/underwater/solids.ts` | A grid of signed distances to each solid instance's real, transformed triangles (the level of detail drawn up close): exact within 0.75 m, stone inside found by flooding from outside, the seabed sealing a scan with no bottom. Pure |
| Building them | `src/arcade/underwater/build.ts` | A category at a time, a few milliseconds a frame; a category's own height field goes on answering until all of it is built, then stops counting as ground (met once, never twice, never not at all). Follows the Play tab's switches |
| The simulation with depth | `src/dolphin/sim.ts`: `setDeep`, `DEEP_SIM`, `DeepWorld` | Opt-in. The bed is asked for under the body; the ruins are met by five spheres along the visible body; the deep layer; the flare; pinches |
| The pointing arm | `src/input/swimControls.ts`: `setDeepModel`, `DEEP_POINT` | Opt-in. One arm held out ahead = nose down (the signal's own `handPoint` axis, unused until now) |
| The camera at the ruins | `src/arcade/underwater/camera.ts`; `cameraRig.setCollision` | The rig's three collision questions answered from the bed (the host's own class) and from the volumes at the eye's own depth. The rig's motion, lens and smoothing are untouched |
| The wiring | `src/arcade/underwater/module.ts`, `site.ts`, `underwater.flags.ts` | Builds, switches on, publishes state blocks `deep` and `ruins`, bus events `deep:layer` and `deep:touch`, `arcade.underwater` |
| Help | `src/arcade/verb/module.ts` (`HELP`, `HELP_FOLD`) | Two lines each |
| Tests | `test/arcade/underwater/{solids,sim,site,route,ordinary}.ts`; helpers `_world.ts`, `_play.ts`, `_shapes.ts` | 166 checks; they build whichever world the tree has |
| The offline player, extended | `test/arcade/verb/_loop.ts` | `playOffline(policy, { world })`: a real world, real keys, the real camera collision, a one-arm pose. Its own 56 checks unchanged |
| Policies | `tools/playtest/policies/deep-*.mjs` | The diver (`deep-personas.mjs`): `deep-tour-{keys,lean,point}`, `deep-block-{column,pillar,wall-fast,roof,bed}` |
| The box runner | `tools/playtest/policies/deep-box.sh` | 05's `bird-box.sh` with this prompt's names: no `rm`; a copy is a new directory made from a commit |

### 2.1 The controls

| Player | Dive deeper | Level off | Climb | Unchanged beside it |
|---|---|---|---|---|
| **Keyboard** | hold **W** | let go | hold **S** | Space swim, A / D turn, X brake, Shift burst; **C** held = the squat (coils; parks about 6.5 m), let go = the burst |
| **Standing body** | **lean forward** (or point one arm ahead) | stand upright | **lean back** | squat = the coil dive; stand up fast = the burst |
| **Waist-up, seated** | **point one arm ahead**, the other down | lower the arm | **lean back** | forward fold = the coil dive; sit tall fast = the burst |

- **The deep layer.** Steered down past **8 m** the dolphin stays down when the input is let go (it
  levels off and holds its depth) until it is climbed above **7 m**; above that it is exactly as it
  was. A squat's own dive parks 5.8 to 6.9 m down, so breach play never enters the layer.
- **Full Assist's depth share gives way** to a clearance over the bed (0.75 m for the reference point:
  0.36 m of water under the belly) while the descent is deliberate or the body is in the layer, and
  comes back over 1.5 s. A descent is deliberate when the nose has been ordered down for 0.35 s with
  no squat: a squat's passing forward tip of the trunk is not one.
- **The flare.** Over the bed, and over stone below or above the nose, the nose may point at it only
  in proportion to the water left: a held dive ends level along the sand (and follows a slope down, and
  comes up with a rising one) instead of standing on its nose in it.
- **Predictable ends.** Let go: level, and stay. Tracking lost 3 s in the layer: the dolphin rises out
  of it at 1.5 m/s and stops there. A burst under a roof is refused (as in a cave). A burst in open
  deep water is the burst it always was, from wherever it is. Holding the climb right through the
  surface is the old breach, as it always was; letting go below the surface floats the dolphin up.
  Stepping off a craft puts the dolphin at the surface, as before: the layer is a matter of depth,
  not a mode, so there is nothing to be left in.
- **Both hands forward is still the burst of speed** (Keel's help line; `tw-tour` uses it). The dive is ONE arm.

### 2.2 The collision

- **Terrain and reef are as they were**: a height field, a floor, the cp05 contact slide. What changed
  is that the floor is the bed under the body, not the top of a roof over it.
- **The ruins are volumes.** Each body sphere is asked its distance to stone (one lookup in a plan
  index, then eight cells; 46 ns in a grid, 9 ns in open water). Touching, the part of the body's
  intended motion that goes into the stone is refused, so it moves as its heading runs ALONG the stone
  and no faster: square on to a wall is a stop, 45° is 3.5 of 5 m/s, a glancing 20° is 4.7. Then no
  sphere is left inside stone or bed (a position correction, up to eight passes).
- **The body** (measured on the model at rest: nose +1.19 m, flukes −1.67, belly −0.39, dorsal fin
  +0.63, 0.66 m across the pectoral fins): five spheres, nose 0.28, chest 0.40, back 0.36, fin 0.22,
  flukes 0.32, with 5 cm of water kept to stone and 10 cm to the bed. It passes a gap 1.2 m wide and
  is stopped by one of 0.8 m; it passes a slot 1.5 m high and is stopped by one of 0.7 m.
- **No tunnelling.** The simulation only ever steps 1/120 s (a frame hitch is up to twelve such steps,
  each corrected): at the fastest the dolphin goes (10.5 m/s) that is 9 cm, and nothing can be met
  nearer than a sphere's own radius.
- **Corners and pinches.** A corner is a stop, without shaking (0 mm over two seconds). A place
  narrower than the body: the pushes are followed by a back-out tail first; if a turn is what would
  sweep a part into stone the body is held as it was for that step and eased out toward open water a
  centimetre a step. Stone joins the cp05 anti-wedge. Full Assist, with no turn held, turns the nose
  along a wall it is pressed against (as the shore's yaw assist does).
- **Switched off is gone.** A category hidden in the Play tab has no volume and no field in the bed; a
  category whose models never loaded has nothing to build. A body found inside stone (put there, or a
  category switched on around it) is let out.
- **Cost** (Mac M5, Node): building all 46 instances of the bay (173,828 triangles, 958,420 cells,
  3.8 MB) takes about a second, spread at 3 ms a frame; a simulation step pressed against stone costs
  0.7 µs more than the parent's 0.15 µs (ten questions about stone a step).

## 3. Where it departs from what was asked, and why

| Asked | Built | Why |
|---|---|---|
| "Prefer existing inputs if they are unambiguous" | W / S and the standing lean are existing; waist-up and seated got a new one (one arm ahead) | Measured: a waist-up lean of 2° is already the squat's beginning. Both hands forward is taken (the burst of speed) |
| "A bounded spatial index and swept body volumes are options" | Distance grids and a per-step test, no sweep | With fixed 1/120 s steps the body moves at most 9 cm between tests: a sweep would add nothing a test finds |
| "Keep contact changes local to the active arcade dolphin and camera" | Yes: the additions, their fields, the walker, boats and fish are read and never written | The walker and the fish still meet the temple as a block (08's to decide) |
| The flare | Acts only on a deliberate descent or in the layer | At first it lifted the nose over any rising bed; in the Moanara cove a swimmer then ran further up the beach (found by the route test; section 5) |
| (not asked) | A leap that lands in water too shallow to swim in is brought back to the water it flew over, on the opt-in path | The parent build holds the dolphin there for good; see section 5 and the request to 01 |

## 4. How to run it

```
tools/arcade/check.sh                                        # every mechanical check (it deletes only its own temp folder)
cd apps/tidewater-dolphin
npx tsx test/arcade.ts underwater                            # the 166 checks (about 15 s)
npx tsx test/arcade/underwater/_baseline.ts                  # the PARENT build at the ruins, measured
npx tsx test/arcade/underwater/_tour.ts keys tour            # one route, printed: <keys|lean|point> <tour|column|pillar|wall|roof|bed> [off] [assist]

# by hand (the Mac; one game at a time; the layer is on by default)
tools/arcade/dev-server.sh --port=5229 &                     # (5219 is this worktree's number and also 19 Birds': use another)
#   http://127.0.0.1:5229/                keys: Space swim, W dive, S climb, A / D turn, X brake, C squat and burst
#   ?deepDebug   depth, water under the body, water to stone, the camera's boom, once a second
#   ?deep=off    the parent build's behaviour, to compare          ?deepBuild=now   build the volumes behind the loading screen

# in the browser on the box (nothing there is deleted or overwritten)
tools/playtest/policies/deep-box.sh tree lab game/09-lab     # HEAD merged with 09's harness (it presses the keys), as a new directory; prints its id
tools/playtest/policies/deep-box.sh verify <id> && tools/playtest/policies/deep-box.sh serve <id>
tools/playtest/policies/deep-box.sh run <id> 'node tools/playtest/play.mjs tidewater --policy=deep-tour-keys --persona=keyboard --inject --capture --out="$W/out/<a new name>"'
#   policies: deep-tour-keys  deep-tour-lean  deep-tour-point  deep-block-column  -pillar  -wall-fast  -roof  -bed
#   any of them with --flags=deep=off plays the parent build's behaviour
```

**A route to follow by hand** (original bay, keyboard): from the start turn round (the ruins are
south, away from the island) and swim 55 m with Space; over the first columns hold **W** until the bed
comes up and the nose levels (about 13 m down); let go and swim down the middle of the colonnade
(columns 5 m to each side); the bed falls away into the basin, tap W to follow it to 19 m; ahead is the
temple, eight pillars and a roof: swim in between two pillars, under the roof, out the far side; turn
round it; hold **S** to climb, let go a few metres under the surface.

## 5. What the tests found that I had built wrong

Each of these was in a commit and was caught by a test before any browser play.

1. **Pressed obliquely against a wall the dolphin slid along it at full swimming speed, and out of a
   corner it could reverse and leave sideways at 5 m/s** (the velocity's chase of the heading restores
   the full speed along whatever is left after the stone's refusal). Found by the corner test. Fixed:
   the body moves as its heading runs along the stone.
2. **A standing-body run in Standard assist ended 12 cm inside the ruined wall**, in a nook narrower
   than the body, turning. Found by the route test. Fixed: more passes, the tail-first back-out, the
   hold-and-ease-out.
3. **The flare lifted the nose over any rising bed**, deliberate descent or not. Fixed: it acts only on
   a deliberate descent or in the layer.
4. **A waist-up player's fold counted as a deliberate descent for a few frames**, which relaxed the
   bed's clearance during its sea trial's squats; the swimmer crept 2.6 m further up the Moanara beach,
   leapt, and came down in 1.6 m of water. Found by the route test in that world. Fixed: a descent is
   deliberate only after 0.35 s of nose-down with no squat. With that, the verb's own policies in 7 m
   of water are identical event for event with the layer on.
5. **Found in the parent build, not made by 19:** a leap that comes down in water shallower than the
   swim mask's 1.8 m leaves the dolphin held there for good (every step from there is "out of the
   water" and refused). `test/arcade/underwater/sim.ts` shows it on a synthetic shelf. On the opt-in
   path the landing is brought back to the water it flew over; the parent's own landing is unchanged.
   Reported to 01 and First Light (`REQUESTS.md`, 2026-12-20).
6. **Found in the page, not made by 19:** in the Moanara world a body's sea trial swims 13 s north from
   the start and ends beside the float; the trial's next step, both arms up, then BOARDS A CRAFT, and
   the trial never ends (the dolphin is no longer the player). My first standing-body tour there sat
   in that state for 200 s. The diver now swims its trial toward open water, as a person would;
   the trial itself is 01's and the boarding rule Keel's. Reported (`REQUESTS.md`, 2026-12-20).
7. **In my own first plan of the site:** `ruins.temple.floor` was the temple's ROOF TOP until the
   volumes were built (the site was described over a bed that still counted the height field). Seen in
   09's first play ("the basin floor is 13.6 m"). Fixed at `8eb7fbf`; the copies of the game played in
   the browser are of `78290cd`, and the diver measures the floor by being there, so their verdicts hold.

## 6. Evidence, by kind

(Section 6 is completed in the run folder's `REPORT.md` and `EVIDENCE.md`, which name every file;
this is the summary on the branch.)

### 6.1 Mechanical

`tools/arcade/check.sh` on the Mac at `78290cd` and again at `6887e15`: types; unit 101 (the default replay digest among
them); controls 99; **arcade 640 checks in 23 files, of which underwater 166 in five**; golden signals
23 of 23 byte-identical; kick v2; local assets; flags (27); tools parse.

- `solids.ts` (22): distance to a block right within 1.4 cm; stone inside by flooding; an open-bottomed
  scan is stone when the bed closes it and a shell with water in it when it hangs clear; a sheet is met
  from both sides; a pavilion (the temple's case) is open under its roof; groups; determinism; slices.
- `sim.ts` (60): the layer, the bed, the squat unchanged to the last digit, open water unchanged to the
  last digit, lost tracking, the other assists, a slope followed down and up; a wall head on at 5, 9 and
  10.5 m/s with a frame hitch; the slide at 20°, 45° and 80°; Full Assist's turn along a wall; a corner
  held without shaking and left by a turn; gaps of 0.6, 0.8 (stopped), 1.2 and 2.0 m (through); slots;
  a roof from below, a burst refused under it and allowed beside it, the roof from above; a body put
  inside stone let out; a category switched off; a squat's lean not a deliberate descent; the landing;
  off is off; the cost.
- `site.ts` (19): the table of section 1.2; 4.75 m of water under the temple roof; eight pillars and
  2.87 m gaps; the way through clear by 0.75 m; what is stone at heart; built in slices with no gap and
  no double; switched off; a site that never loaded.
- `ordinary.ts` (19): eleven of the verb's policies in 14 m of water and four in 7 m: **identical, event
  for event, with the layer on**; three in the real bay clear of the ruins: the same leaps within 15 cm
  and 0.05 s (two of the three identical).

### 6.2 Automated play

**Offline, real inputs** (`route.ts`, 46 checks; the game's own controls, simulation, verb and camera
rig at the real site; keys are real key events; a body is the harness's performer through the game's
body layer and its own sea trial). In BOTH worlds (the original bay; a disposable merge with the
Moanara Isles), all seven tours pass:

| Input | Assist | Original bay (basin floor 19.9 m) | Moanara (23.9 m) |
|---|---|---|---|
| Keyboard | Full / Standard / Expert | 64 / 62 / 63 s, deepest 19.9 / 19.1 / 19.3 m | 69 / 64 / 68 s, 23.5 / 23.2 / 23.5 m |
| Standing body | Full / Standard | 71 / 82 s, 19.6 / 19.6 m | 75 / 79 s, 23.4 / 23.5 m |
| Waist-up body (one arm) | Full / Standard | 73 / 79 s, 20.5 / 19.9 m | 71 / 86 s, 23.7 / 23.7 m |

Every one: every leg reached; under the temple roof; least water between the body and stone 0.05 m
(the skin), and under the body 0.10 m (the skin), on every step; the camera's eye never in stone or
sand on any frame (least 0.45 m to stone, 0.75 m to the bed); no leap but a body's sea-trial leap.
The keyboard tour replays byte for byte.

The negatives (keyboard, six seconds held): a standing column, a temple pillar, the ruined wall at
9 m/s: met, never inside (0.05 m). The climb held under the roof: never higher than 2.3 to 4.5 m over
the floor inside the temple's plan (underside 4.75 m). The dive held to the bed and on: the bed
reached, 0.10 m of water under the body.

**The same keys on the parent build's behaviour** (`deep: false`): deepest 15.9 m of 19.9 (18.7 of
23.9 in Moanara); the leg under the roof is given up, or the dolphin is carried over the roof.

**In the browser** (the box's AMD card: `WebGPU amd/gcn-4`, headless Chrome 149; 09's harness, which
presses real keys for the keyboard player; the game from copies made from commit `78290cd` and checked
file by file against it; `noCamera`, `noSave`). Two commits touch the game after `78290cd`: `8eb7fbf`
(the site's record over the bare bed) and `e42e685` (the last touch written in place, no change in
behaviour); neither was played in the browser, both pass the 166 checks in both worlds. Each run's folder is in `EVIDENCE.md` in the run folder.

| Run | World | Result |
|---|---|---|
| `deep-tour-keys`, captured | original bay | **PASS**: 66 s, to 19.6 m of 19.9, under the roof, no leg given up; over every frame: least water to stone 0.05 m, under the body 0.10 m, round the camera's eye 0.42 m; boom at its shortest 0.07; 47.7 s in the layer; no leap. Played again uncaptured on a quiet box: 63 s, 19.4 m, 59.9 fps mean, 99 % of frames within 16.8 ms |
| `deep-tour-keys`, captured | Moanara | **PASS**: 63 s, to 23.5 m of 23.9, under the roof; stone 0.05, body 0.10, eye 0.45; no leap |
| `deep-tour-keys --flags=deep=off` (the parent's behaviour), captured | original bay | FAIL, as it should: deepest 15.9 m; the leg under the roof given up at (9.1, −11.5, 152.4) |
| the same | Moanara | FAIL, as it should: deepest 18.7 m of 23.9; inside the temple's plan the dolphin is 10.8 m over the floor (the roof's top is 6.3) |
| `deep-tour-lean` (a standing body, its sea trial first) | original bay | **PASS**: 77 s, to 20.1 m, under the roof; stone 0.05, body 0.10; one leap (the sea trial's own). Again with the trial swum toward open water: 71 s, to 19.7 m |
| `deep-tour-lean` | Moanara | **PASS**: 74 s, to 24.0 m, under the roof; stone 0.05, body 0.10; one leap (the trial's). (A first run never began: section 5, item 6) |
| `deep-block-column` | both | **PASS**: met (2 and 3 touches), never inside (0.07 and 0.05 m); again in the original bay with the closer line-up: met, 0.05 m |
| `deep-block-pillar`, `deep-block-wall-fast` (9 m/s) | original bay | **PASS**: met (5 and 14 touches), never inside (0.05 m) |
| `deep-block-roof` | both | **PASS**: inside the temple's plan never higher than 3.8 and 3.9 m over the floor (underside 4.75); never inside stone; it slides out from under and comes up, no leap |
| `deep-block-bed` | original bay | **PASS**: the bed reached (12.5 m), 0.10 m of water under the body |
| `deep-tour-point` (a waist-up body) | | not played: 09's synthetic body has no one-arm pose yet (requested) |

Session 09 also played `deep-tour-keys` itself, from its own copy, with its own pass conditions
(`deep-reached:12`, `no-penetration`, `camera-clear`, `surfaced`): PASS, all four (its run
`focus-swimming-01/tour-keys`). Its play of `deep-block-column` missed the column (the synthetic
keyboard player's aim, since tightened): a miss is now reported as a SKIP, not a collision result.

**What the verb did before, played again in the browser on this build** (original bay; baseline in
`01-verb.md` section 4.2):

| Policy | Now | Baseline (2026-12-09) |
|---|---|---|
| `verb-regular` | PASS: four clean leaps 3.0 to 3.4 m, stand to surface 1.00 to 1.03 s | 3.2 to 3.7 m; 0.97 to 1.08 s offline |
| `verb-seated` | PASS: top tier, best 5.5 m, stand to surface 1.07 to 1.24 s | top tier, 4.8 m, 1.14 to 1.17 s |
| `verb-probe` (tier 3) | PASS: 5.16 and 4.83 m, cue 63 and 88 ms, surface 0.95 and 0.98 s | 5.27 m, 101 ms, 0.99 s |
| `verb-hinge` | PASS twice with the layer (3.1 to 3.4 m, 0.97 to 1.04 s; 2.9 to 3.4 m, 1.02 to 1.16 s) and PASS twice with `deep=off`, played alternately (3.0 to 3.4 m, 1.00 to 1.09 s; 3.1 to 3.5 m, 1.00 to 1.03 s). **The first run FAILED** while two other sessions were playing (one leap of 2.4 m at stand power 0.85; every stand to surface within 1.14 s): the stand's measured speed is the synthetic body's own signal, which my layer does not touch. (A third pair was still queued when this was written: the run folder's `REPORT.md` has it if it came) | 3.2 to 3.4 m, 0.99 to 1.04 s |
| `verb-deep-hold` | PASS: 9.7 s, mark 1 | 9.9 s, mark 1 |
| `tw-breach`, `tw-tour` (Keel's) | PASS; 4 of 4 | PASS; 4 of 4 |

### 6.3 Looked at

By me, as frames cut from the videos and the harness's stills (strips of 23 to 24 frames, one every
3 s, and single frames): the three captured tours and the stills of the roof and standing-body runs.

- **The keyboard tour, original bay** (`L-tour-keys-035938`): the surface swim; the dive with the
  notice "Deep water. The dolphin stays down: S climbs, W dives."; the columns standing on the bed at
  9 to 12 m; the place card "The drowned temple"; **the dolphin under the temple roof between its
  pillars at 17.1 to 17.5 m**, the roof's dark underside across the top of the frame; the basin floor
  at 18.9 and 19.4 m among the boulders; the carved head; the climb to 1.1 to 1.7 m. The dolphin is in
  every frame. In no frame is the view from inside stone.
- **The keyboard tour, Moanara** (`M-tour-keys-041341`): the same, deeper: the temple ahead at 18.4 m,
  under its roof at 20.8 m, the basin at 22.4 m, up to 1.1 m.
- **The parent build, the same keys** (`L-tour-keys-parent-042301`): after the temple's place card
  every frame for the rest of the run shows the dolphin **over the octagonal roof**, seen from above,
  between 9 and 13.6 m: round and round over it, never under. This is the fault as it was.
- **The climb held under the roof** (`L-block-roof-043711`, stills): the pillars and the roof's
  underside at 15.8 to 17.6 m, then the dolphin out from under its edge beside the ruined wall at
  15.4 m, then open water, then the surface (no leap).
- **What looks wrong, or that a person must judge:** under the roof and close to a boulder the chase
  camera comes in very near (in two frames the dolphin fills more than half the picture: the boom is
  cut to 5 to 13 % of its length); tall weed and kelp, which are not solid, cross the lens in several
  frames near the bed; the light at 20 m and below is dim (Tidewater's own).
- **Not looked at:** the standing-body tour as moving pictures (stills only); Safari; a Mac render.

### 6.4 What only a person can judge

Ten lines in `COORDINATION/HUMAN_TEST_ADDITIONS.md` ("19-underwater") and five choices in `LEKAN.md`.
The three that matter most: whether staying down feels right or feels stuck; whether one arm pointed
ahead is a gesture a seated person can make, hold and not make by accident; whether the close camera
under the roof is a thrill or a wall of dolphin.

## 7. Limits, and what is left

- **No person has played it.** The pointing arm is tuned on a synthetic body that has no one-arm pose of
  its own (the offline player splices one arm from a twin body with both hands forward); no real arm
  has made the gesture, and a real player's arm swings while kicking have not been measured against it.
- **`deep-tour-point` cannot pass in the browser** until 09's synthetic body has a one-arm pose
  (requested). The waist-up path is proven offline only.
- **Seated in full view** is read as waist-up by the harness, as in 01.
- **The walker and the fish still meet the temple as a solid block** (they use the additions' own
  field, which 19 does not touch). A fish community is authored "at the temple"; whether fish should
  swim under its roof is 08's.
- **The statue head is a shell with water in it** (a scan with holes): a wall from outside; nothing can
  get in through its holes.
- **The camera under the roof.** Its boom is cut to 5 % of its length at the tightest (the eye is then
  just behind the dolphin). It is never in stone; whether that close view reads well is a person's call.
- **Burst from the deep.** A burst from 20 m takes about two seconds to surface (the climb is capped at
  10 m/s) and is given up after 2.4 s: from below about 22 m a burst may not reach the air. Not changed.
- **The number 19 and port 5219** are also the unstarted "19 Birds" brief's.

## 8. Oblique meetings with the ruined wall (2026-12-21)

Lekan's brief of 2026-12-21 (and 09's request of 2026-12-20 07:36): every blocking route so far swam
straight at its stone. This section is the dolphin coming at an actual submerged wall at an angle and at
speed, the pressure kept on while it slides, and the way out.

### 8.1 What the ruined wall is

Measured from the solid volumes the body is tested against (`test/arcade/underwater/_wallmodel.ts`,
`_wallelev.ts`, `_wallfaces.ts`). At swimming height the "ruined wall" (`ruin_wall`, 11.5 by 17.7 m) is
not one wall. It is **a corner of thin wall with separate piers round it**. In the wall's own frame
(x to its right, z ahead; the world is its centre plus a turn by its heading, -0.5 rad in both worlds):

- **Leg A** runs along x from 1.1 to 5.85 at z 0.94, a quarter of a metre thick, 3.5 to 6.5 m tall. It
  has a **doorway**: x 3.06 to 4.31 (1.25 m wide), from the bed to 3.4 m over the wall's base (2.1 m of
  height on the original island, 2.5 m in Moanara where the bed is lower).
- **Leg B** runs along z from -3.75 to 1.5 at x 5.15: 5.25 m of whole wall, 3 to 4.5 m tall.
- They meet at (5.3, 1.0). North of A and west of B is the inside of the corner. Between the doorway's
  east jamb and leg B the inside is only 0.75 m wide: a pocket.
- Two piers about 3 m tall stand north of the corner, 4.5 m apart; a rock cluster stands 5 m to the
  south-east; the bed rises to the north and east.

A dolphin is 0.8 m wide and 2.9 m long. It fits the doorway within about 15 degrees of straight.

### 8.2 The sweep

`test/arcade/underwater/_glance.ts` drives the simulation's own `step()` with intents, at the real wall
in the real bay built in Node. A case is a face (A north, A south, B west, B east), a direction along
it, an angle off the face's normal (20, 30, 45, 60, 70 degrees), a speed (2.4, 5 and 9 m/s) and a
hand: the heading held through the stone, the turn held hard into it, or no turn at all, for three
seconds; then the turn for open water (the short way; held up for a second, the other way for three).
360 cases an assist. A case is run only if its line has clear water to come in by: 117 on the original
island, 72 in Moanara. Measured on each of the 120 steps a second: the least water between the body's
spheres and stone and between its centre line and stone, the least to the bed, the largest step beyond
what the speed carries, the rise while touching, whether the reference point came out on the far side
of the leg (through the doorway, over the top, or through stone), the time to get away.

### 8.3 What it found, and what was changed

**Found (on `7d4ba60`):**

1. **A dolphin driven into the doorway at an angle stayed there for good.** With the heading 45
   degrees off the doorway's line the nose goes through and meets leg B, the chest is on one jamb, the
   flukes on the other, the fin under the lintel. With the turn for open water then tried patiently for
   ten seconds (the short way; held up, three seconds the other way, turn about), on the original
   island 0 of 117 meetings never got away in Full Assist, 1 in Standard and 5 in Expert; in Moanara 2,
   3 and 3 of 72. (With a hand that gave up on a turn after one second: 2, 7 and 11 on the original
   island.) The cause was in `clearSolids`: a step that ended pinched was refused whole, and "whole"
   included the bank. A dolphin turns by banking, so a body wedged while banked one way could never
   begin the turn that would have taken it out.
2. **The way out of a pinch was a jump.** A pinched body was first backed out tail first by up to
   0.4 m in ONE step of a hundred-and-twentieth of a second: 0.36 m measured. In Moanara, Full Assist,
   the sweep made 62 such steps.
3. Nothing else: no body sphere was ever inside stone (3 cm of water was the least, of a 5 cm skin),
   nothing went through a leg except by its doorway or over its top, and nothing was thrown upward.

**Changed (`src/dolphin/sim.ts`, the opt-in path only; `DEEP_SIM` holds every constant):**

- A step that ends pinched and was better at its start goes back to its start (as before), **before**
  anything is backed out.
- **Wedged** (half a second in a pinch without getting anywhere), the body **backs out along the path
  it swam in**: a pose is remembered every 0.1 m from steps that ended clear (2.4 m of them), and the
  body is taken back along them at 1.4 m/s for 0.9 m, turning as it turned on the way in, and left slow.
  Every pose on that path was clear when it was swum. The path is forgotten after a leap or a reset,
  and given up if stone stands on it now.
- The tail-first back-out is kept for a body that was PUT in a pinch (a structure switched on round
  it), at 3 cm a step.
- **A squeeze between stone and the bed is a pinch too.** With the order changed, one Moanara case
  (beside a boulder on rising sand) was left 5 cm in the sand: the old jump had been hiding it. Found
  by running the sweep in Moanara; fixed before anything was played.
- The water under the body is now read for the pose that is kept, not the one that was given up.

**Tried and dropped** (each made the sweep worse): refusing a turn part by part (bank, heading, pitch)
while holding the position, which left the fin pinned under the lintel; and turning the body when its
tail is what stone stops, which freed some cases and trapped others.

The same sweep, with the same hand, on the simulation as it was (`7d4ba60`) and as it is:

| World, assist | Meetings | Never got away | Longest still while turning away | Largest step beyond its speed | One-step back-outs | Least water to stone / bed, now |
|---|---|---|---|---|---|---|
| Original island, Full | 117 | 0 → 0 | 0.3 → 0.3 s | 0.05 → 0.05 m | 0 → 0 | 0.03 / 0.10 m |
| Original island, Standard | 117 | 1 → 0 | 9.0 → 0.5 s | 0.16 → 0.16 m | 0 → 0 | 0.03 / 0.09 m |
| Original island, Expert | 117 | 5 → 0 | 9.0 → 1.7 s | 0.01 → 0.07 m | 0 → 0 | 0.03 / 0.10 m |
| Moanara, Full | 72 | 2 → 0 | 10 → 1.0 s | 0.36 → 0.09 m | 62 → 0 | 0.03 / 0.03 m |
| Moanara, Standard | 72 | 3 → 0 | 10 → 0.5 s | 0.34 → 0.05 m | 1 → 0 | 0.03 / 0.33 m |
| Moanara, Expert | 72 | 3 → 0 | 10 → 0.5 s | 0.34 → 0.04 m | 1 → 0 | 0.03 / 0.38 m |

(Every case, both ways: the run folder's `evidence/offline/sweep-*.txt`. In Full Assist on the original
island the old simulation was already clear with a patient hand: the assist turns the nose along the
wall when no turn is held.)

### 8.4 The route the browser plays

`tools/playtest/policies/deep-glance*.mjs` (the diver is `deep-personas.mjs`, route `glance`):

1. Out, and down **the run-in's own line from forty metres back**, high over the boulder field north of
   the wall, so that the first stone met is the wall.
2. Over the two piers at 4.5 m over the bed, then down to the wall's middle height and up to the pace
   for the last nine metres, **on the line** (the aim is a point on it five metres ahead).
3. **The heading held through the stone for four seconds from the first touch** (`hand: 'steer'`: the
   turn held into it instead).
4. Away to open water on whichever side of the wall the press left it, and out past the ruin.

Which face is met and at what angle is read from **the game's own contact normal**, not from where the
route aimed. A meeting under 15 or over 78 degrees off the normal is a **SKIP** ("not an oblique one;
play it again"): a keyboard steers by taps and does not always arrive on the slant. A miss is a SKIP
too. Neither is ever a pass.

| Policy | By | Line | |
|---|---|---|---|
| `deep-glance` | keys | from the north onto leg A beside its doorway | the cruising pace |
| `deep-glance-slow` | keys | the same | about 3 m/s |
| `deep-glance-fast` | keys | the same | Shift held for the last nine metres |
| `deep-glance-steer` | keys | the same | the turn held into the wall |
| `deep-glance-lean` | a standing body | the same | |
| `deep-glance-corner` | keys | from the north-west onto leg B and along it into the inside corner | |
| `deep-glance-corner-lean` | a standing body | the same | |

Each reports: where, how deep and how fast it met, the angle, the speed into and along the face, which
leg and which part of the body; the speed half a second on, the least while pressed and at the end; how
far it slid (path, and along the face); the least water to stone and to the bed; the camera's least
water round the eye and its shortest boom; how far it rose and sank; the largest jump in one look; the
time to get away; steps held in a pinch and times backed out; times through the doorway, and whether
leg A's line was ever crossed through its stone. Every route now also says when, on which leg and how
fast the dolphin FIRST touched stone; a negative meant to be at speed that arrived under 7 m/s is a
SKIP (09 measured `deep-block-wall-fast` arriving at 5 m/s in the page; offline it arrives at 8.7).

**A fault of the diver's, not the game's, found on the way:** held up, the diver turned away for a
second and a half one way, then the other. A leaning body turns forty degrees in that, so a standing
body in the inside corner swung to and fro for 25 s and never came round. It now holds a turn one way
until it faces where it is going.

### 8.5 Results

**Checks** (`test/arcade/underwater/glance.ts`, 74; the underwater suite is now 240 in 6 files and
passes in both worlds; `tools/arcade/check.sh` passes with 714 arcade checks in 24 files, golden signals
23 of 23, the default replay digest unchanged):

- the sweep in each assist: every line met stone; never inside stone or the bed; never through a leg's
  stone; a glancing meeting keeps over half its speed a quarter of a second on; a square-on one is
  stopped or turned along; every one gets away within 8 s; none still for 3 s; no step more than 0.2 m
  beyond its speed; never rising faster than a slide can carry it;
- the doorway wedge as a regression: the swim and the SHUT turn held six seconds, then the open one;
- ten plays of the route (keys in three assists, a standing body, a waist-up body, both lines).

**Offline, by real inputs, original island** (the game's own controls, simulation and camera):

| | Met | Speed, angle | Slid | Away | Camera eye to stone |
|---|---|---|---|---|---|
| keys, cruise | leg A north face | 5.1 m/s, 35° | 14.7 m | 0.7 s | 0.45 m |
| keys, slow | leg A north face | 3.4 m/s, 47° | 11.8 m | 0.03 s | 0.45 m |
| keys, burst | leg A north face | 7.2 m/s, 50° | 26.0 m | 0.03 s | 0.45 m |
| keys, the turn held in | leg A north face | 5.1 m/s, 35° | 14.4 m | 0.07 s | 0.45 m |
| keys, Standard | leg A north face | 5.0 m/s, 33° | 19.0 m | 0.03 s | 0.45 m |
| keys, Expert, burst | leg A north face | 8.1 m/s, 27° | 35.2 m | 0.03 s | 0.45 m |
| standing body | leg A north face | 5.3 m/s, 46° | 19.5 m | 0.03 s | 0.45 m |
| standing body, corner | leg B west face | 5.1 m/s, 44° | 3.1 m | 4.7 s | 0.45 m |
| waist-up body, corner | leg B west face | 5.4 m/s, 43° | 4.4 m | 4.8 s | 0.45 m |
| keys, Expert, corner | leg B west face | 4.6 m/s, 41° | 17.0 m | 2.2 s | 0.45 m |

In all ten: least water to stone 0.05 m, the camera's eye in stone on 0 frames, no jump, never through
stone. A heading held at leg A beside its doorway takes the dolphin through the doorway. In Moanara the
same ten: six at an angle, four said not to have been (a keyboard's taps), none failing.

**In a real browser** (the box's AMD card, Chrome, the game served from copies made from the commit
`6740241` and verified file by file; the box was shared and loaded, so nothing here is a timing):

<!-- BROWSER TABLE -->

| Play | World | Result | Met | Speed, off the normal | Slid | Least water to stone / bed (every frame) | Camera eye / boom (every frame) | Away | Pinch: held steps / backed out / set back | Doorway |
|---|---|---|---|---|---|---|---|---|---|---|
| `L-glance-172158` | original island | **PASS** | leg A, its north face | 5.04 m/s at 35° | 11.6 m | 0.05 / 0.1 m | 0.45 m / 0.19 | 0.2 s | 0 / 0 / 0 | 1 |
| `M-glance-172607` | Moanara | **PASS** | leg B, its west face | 4.29 m/s at 38° | 15.9 m | 0.05 / 0.29 m | 0.39 m / 0.06 | 0.03 s | 0 / 0 / 0 | never |
| `L-glance-corner-173250` | original island | **PASS** | leg B, its west face | 5.02 m/s at 35° | 5.9 m | 0.05 / 0.1 m | 0.45 m / 0.13 | 3 s | 0 / 0 / 0 | never |
| `L-glance-fast-173700` | original island | **FAIL** | leg B, its west face | 5.5 m/s at 62° | 25.9 m | 0.05 / 0.1 m | 0.45 m / 0.42 | 0.03 s | 0 / 0 / 0 | 1 |
| `L-glance-slow-174021` | original island | **SKIP** | — | — | — m | 0.05 / 0.1 m | 0.45 m / 0.29 | — s | 0 / 0 / 0 | never |
| `L-glance-steer-174205` | original island | **PASS** | leg A, its north face | 5.03 m/s at 24° | 18.9 m | 0.08 / 0.1 m | 0.45 m / 0.52 | 0.03 s | 0 / 0 / 0 | never |
| `L-glance-lean-174330` | original island | **PASS** | leg A, its north face | 5.27 m/s at 48° | 19.6 m | 0.04 / 0.26 m | 0.45 m / 0.1 | 0.03 s | 0 / 0 / 0 | 1 |
| `L-glance-corner-lean-174530` | original island | **PASS** | leg B, its west face | 5.07 m/s at 43° | 2.4 m | 0.05 / 0.1 m | 0.45 m / 0.18 | 2.57 s | 0 / 0 / 0 | never |
| `M-glance-corner-174818` | Moanara | **PASS** | leg B, its west face | 4.51 m/s at 70° | 8 m | 0.04 / 0.1 m | 0.35 m / 0.05 | 4.27 s | 60 / 1 / 0 | 3 |
| `M-glance-fast-175013` | Moanara | **PASS** | leg A, its north face | 8.5 m/s at 36° | 29.1 m | 0.05 / 0.1 m | 0.45 m / 0.15 | 0.03 s | 0 / 0 / 0 | 1 |
| `M-glance-lean-175225` | Moanara | **PASS** | leg A, its north face | 5.33 m/s at 35° | 19.1 m | 0.05 / 0.1 m | 0.45 m / 0.18 | 0.03 s | 0 / 0 / 0 | 1 |
| `L-glance-fast-b-184707` | original island | **PASS** | leg A, its north face | 3.55 m/s at 19° | 16.5 m | 0.05 / 0.1 m | 0.45 m / 0.13 | 0.03 s | 0 / 0 / 0 | never |
| `L-glance-slow-b-185112` | original island | **SKIP** | leg A, its north face | 3.76 m/s at 13° | 13 m | 0.05 / 0.1 m | 0.45 m / 0.1 | 0.03 s | 0 / 0 / 0 | 1 |
| `M-glance-fast-b-185643` | Moanara | **SKIP** | leg A, its south face | 5.25 m/s at 90° | 24.2 m | 0.05 / 0.1 m | 0.45 m / 0.12 | 0.03 s | 0 / 0 / 0 | never |
| `M-glance-slow-b-185915` | Moanara | **PASS** | leg A, its north face | 3.51 m/s at 78° | 14.1 m | 0.05 / 0.12 m | 0.45 m / 0.17 | 0.03 s | 0 / 0 / 0 | never |
| `L-glance-b-190614` | original island | **PASS** | leg A, its north face | 5.1 m/s at 74° | 18 m | 0.05 / 0.1 m | 0.45 m / 0.07 | 0.03 s | 0 / 0 / 0 | 1 |
| `M-glance-corner-b-190920` | Moanara | **PASS** | leg B, its west face | 3.29 m/s at 26° | 8.8 m | 0.05 / 0.1 m | 0.45 m / 0.16 | 4.47 s | 60 / 1 / 0 | never |
| `L-glance-corner-lean-c-192258` | original island | **PASS** | leg B, its west face | 5.05 m/s at 42° | 2.7 m | 0.05 / 0.1 m | 0.45 m / 0.18 | 5.2 s | 0 / 0 / 0 | never |
| `M-glance-corner-c-192621` | Moanara | **PASS** | leg B, its west face | 3.84 m/s at 18° | 10.3 m | 0.05 / 0.1 m | 0.45 m / 0.1 | 1.23 s | 0 / 0 / 0 | 1 |
| `L-glance-lean-c-193051` | original island | **PASS** | leg A, its north face | 5.3 m/s at 27° | 19 m | 0.05 / 0.1 m | 0.45 m / 0.06 | 0.03 s | 0 / 0 / 0 | 1 |

Of these 20 plays: 16 met the wall at an angle and passed, 3 said the meeting was not on the slant or missed (not judged), 1 failed.
The failure is the first play of `deep-glance-fast`, and it is the route's own: it read a 0.45 m "jump" by the look's clock on a frame that came late (the simulation had moved on 0.1 s; by its own clock the excess is nil, and the same reading appears in open water). Corrected in the policy and played again.

**What was there before, played again on this build:**

- `L-tour-keys-175544` (original island): **PASS**: the tour in 71 s, to 19.5 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `M-tour-keys-175736` (Moanara): **PASS**: the tour in 64 s, to 23.3 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `L-tour-lean-175937` (original island): **FAIL**: 1 leg(s) given up: past the ruined wall
- `L-block-wall-fast-180337` (original island): **PASS**: held against the wall for 8.3 s: never inside it (least water to stone 0.05 m), 4 touch(es), 31 correction(s)
- `L-block-column-180540` (original island): **PASS**: held against the column for 7.6 s: never inside it (least water to stone 0.07 m), 1 touch(es), 0 correction(s)
- `L-block-pillar-180728` (original island): **PASS**: held against the pillar for 7.5 s: never inside it (least water to stone 0.06 m), 15 touch(es), 0 correction(s)
- `L-block-roof-181105` (original island): **PASS**: the climb held under the roof: never higher than 4.3 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `L-block-bed-181329` (original island): **PASS**: the dive held to the bed and on: deepest 12.3 m, least water under the body 0.18 m, under the reference point 0.64 m
- `L-verb-regular-181604` (original island): **FAIL**
- `L-verb-seated-182049` (original island): **PASS**: framing waist, top tier reached, best leap 4.8 m
- `L-verb-hinge-182537` (original island): **PASS**: 4 clean leaps of 3.1 to 3.4 m after the trial; stand to surface 1007 to 1087 ms
- `L-verb-probe-182849` (original island): **PASS**: 5 leaps, every cue within 150 ms, stand to surface about a second
- `L-verb-deep-hold-183150` (original island): **PASS**: regular held 9.9 s (mark 1)
- `L-tw-breach-183424` (original island): **PASS**: at least two real jumps in three rounds
- `M-tour-lean-183607` (Moanara): **PASS**: the tour in 76 s, to 23.3 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `M-block-wall-fast-183938` (Moanara): **PASS**: held against the wall for 8.4 s: never inside it (least water to stone 0.06 m), 8 touch(es), 0 correction(s)
- `L-tw-tour-184125` (original island): **4 of 4**
- `L-block-wall-fast-b-190146` (original island): **SKIP**: the first touch was at 4.5 m/s on "line up on the ruined wall" (7 or more on the straight is asked): the stone held (never inside it, least water 0.05 m), but not shown at speed; play it again
- `M-block-wall-fast-b-190448` (Moanara): **PASS**: held against the wall for 8.5 s, first met at 7.7 m/s: never inside it (least water to stone 0.05 m), 2 touch(es), 17 correction(s)
- `L-tour-lean-c-191309` (original island): **FAIL**: the route was not finished (at leg 9: slow turn round the temple (south)); 3 leg(s) given up: into the temple, under the roof, out of the temple; it did not pass under the temple roof
- `M-tour-lean-c-191801` (Moanara): **PASS**: the tour in 78 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `L-tour-keys-c-192759` (original island): **PASS**: the tour in 63 s, to 19.1 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m

**Not a pass, and the build's own: `deep-tour-lean` on the original island, two plays of two** (`L-tour-lean-175937`, `L-tour-lean-c-191309`; the first with the diver's turn-away as it was for an hour, the second with it as it is). The standing body drifts west during its pause on the basin floor, comes against the west side of the carved stone head and stays: wedged, sent 0.9 m back along its path facing the way it came in, swimming in again (sixty times in two minutes). The same tour passed twice in the browser on 2026-12-20's build. See 8.6.

Not a pass, and not the build's: `L-verb-regular-181604` (five clean leaps of 2.7 to 3.6 m, stand to surface 0.95 to 1.08 s, and one cue later than the policy's 150 ms on a box at load 34: played again twice with the layer and twice with `deep=off`), and `L-block-wall-fast-b-190146` (a SKIP: the route brushed a colonnade column at 4.5 m/s before it had lined up; the approach is re-laid down the middle of the colonnade and played again).

Every figure of every play, and the plays still queued when this was written: the run folder, `evidence/browser/TABLE.md`.

<!-- /BROWSER TABLE -->

### 8.6 What this does not settle

- **(Resolved on 2026-12-22: section 9.)** **A REGRESSION, open: the carved stone head.** In the browser the standing body's tour on the original
  island (`deep-tour-lean`) passed twice on 2026-12-20's build and failed on today's every time it was
  played. During its pause on the basin floor the dolphin drifts west, comes against the west side of the
  head at (-9.7, -15.3, 148.0) heading east, and stays there for as long as the run lasts: a step ends
  pinched, the body is held, after half a second it backs 0.9 m out along its path and is put back
  facing the way it came in, and it swims in again. The old build's answer to the same pinch was the
  one-step jump back, which got it out. A candidate change (back out until no part of the body is within
  0.3 m of stone, from a 6.4 m memory, keeping the turn the player is making) is kept OUT of the branch,
  as a patch with its measurements, in the run folder's `candidate/`: it has not been played in a
  browser, and with it one of the sweep's ten-second checks fails in one world or the other depending
  on one setting. Offline (`test/arcade/underwater/_statue.ts`, 54 approaches to the head from the west)
  every body comes out on today's build and with the patch, and one of 54 never does on yesterday's: the
  offline test does not reproduce what the browser shows. Keyboard tours and the Moanara standing-body
  tour pass.
- **A shove at the carved head, there before today:** against its west side at one height the push-outs
  moved the body 0.48 m in one step (0.62 m in Moanara), on 2026-12-20's build too.
  (2026-12-22: this was the test's own doing. Its lowest starts put the body IN the sand, 0.24 to 0.49 m
  over a bed it needs 0.52 m over, and the first step lifted it out. Section 9.6.)
- **Clearances are read from the same distance volumes the simulation uses**, plus the body's centre
  line against them. Near thin stone those volumes are good to about a tenth of a metre (a reading at
  the nose tip fell to 0.01 m where the nose sphere read 0.05). No check here measures the body against
  the triangles themselves.
- **A jolt at a door jamb on the burst.** Clipping the doorway's jamb at 9 m/s, 45 degrees off, moved
  the body 0.23 m in one step (0.16 m more than its speed carries). It was so before today. Not changed.
- **Lift along leaning stone.** Pressed for three seconds against a face that leans, the body slides up
  or down it: up to 2 m in the sweep, 5.5 m/s at the fastest (Moanara, on the burst). The parent build's
  throw was 14.7 m/s.
- **Getting away can take a few seconds from the pocket beside the doorway**: 7.4 s at the slowest in
  the sweep (Expert), 4.8 s for a body in the inside corner. Whether that feels like being stuck is a
  person's call.
- **The camera** is never in stone, but its boom is drawn in to 5 to 20 % of its length beside the
  wall. Whether that close view reads well is a person's call.
- **`deep.stone` reads 0.35 m at most** inside a structure's own box (the volumes know distances out to
  0.75 m): "half a metre of water to stone" means "outside the structure's box".
- The outside faces (A south, B east) have few clear lines in (boulders, a rising bed); the browser
  route uses the inside. The sweep covers what lines there are.
- The diver steers by taps: which leg it meets and at what angle varies from play to play. The report
  says which, from the game's normal.

### 8.7 To play it again

    npx tsx test/arcade/underwater/_glance.ts full            # the sweep; standard, expert; `all` lists every case
    npx tsx test/arcade/underwater/_glanceplay.ts x 0 cruise hold keys full '{}'   # the route offline
    npx tsx test/arcade.ts underwater                          # 240 checks
    node tools/playtest/play.mjs tidewater --policy=deep-glance --inject --persona=keyboard --capture   # (with 09's harness: keys)
    /Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh play deep-glance --persona=keyboard --capture --from=19-underwater

## 9. The carved head, the body's front, cold start, and what counts as a fast contact (2026-12-22)

The third brief (kept verbatim in the run folder of 2026-12-22): the standing body's tour is trapped at
the west side of the carved head; reproduce it, fix the collision response at its source, keep the stone
solid; say when a "fast" test is one; check a cold start.

### 9.1 The failure, made again

In the page on 2026-12-21 (`L-tour-lean-175937`, `L-tour-lean-c-191309`, box, thirty frames a second
under load) the standing body's tour ended at (-9.7, -15.3, 148.0) on the head's west side: held, sent
0.9 m back along its path facing the way it had come in, swimming in again, sixty times in two minutes.

- **In the browser, on the unchanged copy of that build, today:** `L-tour-lean-before-105830` PASSED (78 s,
  no leg given up). The box was no longer loaded: 53 frames a second against 30 the day before. So in the
  page the failure depended on the cadence of the frames, and the plain route does not show it at will.
- **Offline, from the page's own frames** (`test/arcade/underwater/_headhook.ts`: the simulation put where
  a frame of each failing run had the dolphin, a second and a half before it was held, and steered for the
  temple's gate as the diver was): on the build of 12-21 the body is first held 1.4 s later at
  (-9.68, -15.27, 147.93), **0.01 m from the page's pose**, and in forty seconds is held for 1,364 steps
  of 4,800, backs out 22 times and is never past the head.
- **What holds it** (`_headlook.ts`, at that pose): the head is a hollow shell, and at that height its
  west side has an opening 0.67 m wide. The nose sphere (0.56 m, 0.66 with its skin) is INSIDE the hollow,
  touching the shell's inner side; the chest (0.80 m, 0.90 with its skin) is in the opening's mouth and
  cannot follow. Forward is shut. A turn is shut (the nose is inside). A dolphin has no reverse. The build
  of 12-21 answered with a retreat on a clock that put the body back facing the opening.
- **As a route the browser can play** (`deep-head-keys`, `-lean`, `-point`; they need `?deepTestPlace`, a
  test hook that is off unless named): the dolphin is put where the page had it, three times over, and
  swum on for the gate. Offline on the simulation of 12-21: 10 of 18 plays FAIL (keys 5 of 6, the standing
  body 5 of 6; legs given up at (-9.7, -15.3, 147.9)).

### 9.2 The cause, and the change

**The body's front was narrower than its chest.** `DEEP_SIM.BODY` had the nose as a sphere of 0.28 m at
+0.92 m and the chest as one of 0.40 m at +0.28 m. Any opening between 0.66 and 0.90 m wide let the nose in
and stopped the chest: the body was held by its own shoulders, pointing into the stone. The carved head
has such an opening; so would any gap between two rocks.

**The front is now as wide as the chest:** `[0.80, -0.04, 0.40]`, its tip where the model's is (+1.20 m).
Where the front goes the chest follows, so an opening is either gone through or not gone into. No opening a
body could swim straight through is any narrower for it (the chest had to pass anyway; in a tight bend
the front now needs the room the chest does): the ruined wall's doorway (1.25 m) is gone through as
before, at every angle the sweep has, 34 to 39 times in each sweep. What is given up: the nose can no longer
be put into an opening the rest cannot follow, and beside a wall the head keeps 0.12 m more water than the
melon's own width did.

This is a change of the body, not of the stone: no structure's volume was altered, nothing was added
round the head, nothing is moved by a rule.

From the page's own failing frames the body now meets the opening as a dent in the head's surface and
slides round the head: past it in **1.9 to 2.8 s with either hand** (steering round it, or steering
straight on for the gate through the stone), never held, never backed off, least water 0.05 m (its skin),
largest step beyond its speed 0.007 m.

### 9.3 The pinches that are left

A passage that ends, or stone over a rising bed, can still leave the body with no way forward and no room
to turn. For those the response written this morning stays, with two corrections found by testing it in
Moanara:

- **A step that ends pinched is not made.** If the player is steering (a turn or a pitch ordered that
  cannot be made there), the body backs off the way it came in, 1.8 m/s, until it is in clear water
  (0.15 m), making what of the turn it can as it goes. Not steering, it stays, as against any stone.
  There is no retreat on a clock any more. The push-outs may move the body 0.15 m in a step and no further.
- **Backing off, the body is turned, never pointed round at once.** Where the way it points does not fit
  the way back, it is turned toward how it pointed on the way in at 3 rad/s at the most, and where that
  does not fit yet it turns where it is and backs on from the next step. This morning's build pointed it
  as it had been AT ONCE: 15 degrees in one step at the wall's door jamb, 102 at a rock in Moanara. The
  largest turn in a step in either world's sweep is now 1.43 degrees.
- **A pinch is between two things:** stone and stone, or stone and the bed. This morning's rule also
  refused a step on which the bed ALONE had lifted the body far, and on a steep rise of the Moanara bed,
  with no stone within metres, steps were refused for six seconds. The bed alone is a slope the body is
  lifted up, as it was on 12-20 and 12-21.

Tried today and dropped: refusing only the part of a turn that pinches (a fin stayed pinned under the
doorway's lintel); straight back along the body's own length (refused at the head: the nose had come in
turning); a retreat that ended as soon as the body was clear (the swim held put it back each step: 2,130
retreats of one step); pointing the body as it was on the way in at once (above).

### 9.4 A cold start

The solid volumes are built a little a frame after the page starts: 46 structures, 504 slices of 400
triangles (0.9 s of work in node on the Mac; **2.4 to 3.8 s in the page on the box under load**, the
longest single frame 26 to 44 ms). Until a structure's volume is there its category's max-height field
stands in for it as ground: solid, never passed through, but a block (a doorway shut, nothing to swim
under). Until today a category's volumes were put in use only when ALL of it was built, in a fixed order
at 3 ms a frame: every volume whole **7.7 to 16.6 s** after a play began on the box (seven plays of
12-21), 25 s on the Mac with 08's stone (08's measure). 08's routes had to wait for `deep.ready`.

Now (`src/arcade/underwater/build.ts`):

- **each structure's volume is in use the moment it is built**, and the field goes on answering only
  where a structure that is NOT built yet stands (its plan box and 0.75 m: the field's cells are 0.25 m).
  At every stage of building, in three orders, 8,663 points inside stone (8,568 in Moanara): none is
  unmet, and nowhere is the field still a block once every structure that stands there is built;
- **the structure nearest the swimmer is built first** (`SolidBuilder.focus`);
- **the pace follows the clock:** a fifth of the frame (3.3 ms at sixty frames a second, 6.7 at thirty),
  8 ms before the player has the dolphin, 12 ms while a structure with no volume yet is within 30 m.

A dolphin that leaves the start at once on the burst, straight for a column, the head, the wall, the
temple or the wreck (`coldstart.ts`; the work's own clock, at the Mac's cost and at the loaded box's,
sixty frames a second and thirty): each is whole **0.5 to 4.9 s** after the start and the dolphin arrives
after 6.6 to 10.1 s; it never comes within **26.8 m** of stone that is still a block (23.8 m in Moanara). By the rule of 12-21
two of those twenty were not whole on arrival (a column and the wreck, at thirty frames a second).

The page says `deep.readyS` (seconds of play before every volume was whole) and `deep.nearUnbuilt`
(metres to the nearest structure with no volume yet); every play's report has a "cold start" row.

### 9.5 What counts as a fast contact

09's finding of 12-21: `deep-glance-fast` passed a meeting at 6.55 m/s. The route had no speed rule, and
the speed it reported was the most of the third of a second before the touch. Now the dolphin's own speed
**at the last look before the one that saw the touch** is what counts (`speedIn`; the look that sees the
touch is already slowed by the stone), and under `FAST_MIN` (7 m/s) with nothing wrong the verdict is
`SKIP … not a fast-contact result; play it again`, never PASS. `deep-block-wall-fast` uses the same
measure. `glance.ts` holds the rule on a real play with first contact set to 6.55, 6.99, 7.00 and 8.5 m/s.

Until the afternoon the keyboard diver reached 7 m/s at the wall reliably only at sixty looks a second
(offline: 7.0 to 8.3 m/s at sixty; 4 to 7.5 at thirty and below), and making the run-in faster was tried
four ways and dropped: each arrived at 9 m/s and lost the line more often. The cause was the diver's hand,
found later the same day (section 9.10): it held the turn key until the bearing was right, the nose swung
past, and the dolphin wove a metre and a half either side of its line. With the key let go as the nose
comes round, the fast oblique route meets the wall at 8.99 m/s in 8 of 12 offline plays on the original
island and at 7.5 to 9.0 m/s in 9 of 12 in Moanara, at every cadence from thirty to sixty (`_fastin.ts`;
the rest miss the wall or meet other stone first, and say so). A meeting slower than 7 m/s is still a SKIP.

### 9.6 Results, offline

- `npx tsx test/arcade.ts underwater`, at the game's commit `cadf4c6`: **333 checks on the original island,
  294 in Moanara** (eight files), all hold; with the pointer's checks added (`cf38fe4`, nine files): 343 and
  304, all hold. `tools/arcade/check.sh` at `cadf4c6`: all (807 arcade checks in 26 files, the 23
  golden signals byte for byte, the flag list, 28). `verb/loop.ts` 56, `verb/sim.ts` 46: the default
  replay's digest holds.
- The same at the branch's tip, `f70e278` (the game is not changed after `cadf4c6`; the routes and their
  checks are: sections 9.5 and 9.10): **345 checks on the original island, all hold; in Moanara 307 hold and
  3 fail**, all three from one play: the escape from the inside corner of the ruined wall that took 8.07 s
  (section 9.10; open). `check.sh`: all (819 arcade checks in 27 files, golden signals 23 of 23).
- **The head route** (`hook.ts`): keys, the standing body and the waist-up body, at sixty frames a second
  and at thirty, in each assist: 12 of 12 pass, from the head to the temple's gate in 4.9 to 13.6 s, no
  step not made, none backed off. In Moanara (the head is 2.85 m lower; the frames are moved with it): 6 of 6.
- **54 approaches to the head from the west**, each world (`_statue.ts`): all out, 5.6 s at the slowest,
  no step not made, none backed off, never still for more than 0.03 s, least water 0.05 m, largest step
  beyond the body's speed with stone touching 0.007 m. (The "0.48 m step" this file reported since 12-21
  was its own doing: its lowest starts were in the sand.)
- **The pointer** (`look.ts`): the view dragged all the way round every five seconds and tipped up and
  down, through the tour, the head route and the oblique meeting, each world: no frame with the eye in
  stone (least water round it 0.45 m; over the bed 0.75 m; the boom drawn in to a twentieth of its length);
  the swim byte for byte what it is without the pointer.
- **Openings** (`hook.ts`): 0.5, 0.6, 0.8 and 0.86 m wide are not gone into and are turned away from in 2 s
  with nothing backing the body off; 0.98 and 1.1 m are gone through; a dead-end passage a metre wide is
  swum into to its end and, with a turn held, backed the whole way out of (234 steps) and left in 3.5 s.
- **The oblique sweep** (117 meetings on the original island, 72 in Moanara, each assist):

  | | original island (Full / Standard / Expert) | Moanara |
  |---|---|---|
  | not away | 0 / 0 / 0 | 0 / 0 / 0 |
  | slowest away (s) | 4.89 / 3.48 / 2.67 | 7.15 / 2.81 / 2.51 |
  | longest still (s) | 0.34 / 0.25 / 0.25 | 0.33 / 0.15 / 0.15 |
  | least water to stone (m) | 0.03 / 0.03 / 0.03 | 0.03 / 0.03 / 0.03 |
  | least water to the bed (m) | 0.097 / 0.099 / 0.10 | 0.092 / 0.27 / 0.41 |
  | through stone | 0 | 0 |
  | through the doorway | 34 / 39 / 38 | 29 / 31 / 31 |
  | largest step beyond speed, stone touching (m) | 0.006 / 0.01 / 0.01 | 0.016 / 0.013 / 0.013 |
  | largest turn in a step (degrees) | 1.43 / 0.93 / 0.93 | 1.43 / 1.43 / 1.43 |
  | times it began to back off | 1 / 0 / 0 | 2 / 1 / 1 |
  | lifted by the bed alone in a step (m) | 0.30 / 0.25 / 0.22 | 0 / 0 / 0 |

<!-- BROWSER 9.7 -->
### 9.7 Results, in the browser

The box, Chrome, WebGPU on its AMD card, 2026-12-22 from 11:54 EST. Three copies of the game, each checked
file for file against what was meant: **L** `lab-cadf4c6e-115245` (the commit `cadf4c6`; the original
island), **M** `moanara-cadf4c6e-115304` (the same merged with the Moanara world,
`bodyarcade-tidewater-archipelago` `aa4cfad`), **B** `before-cadf4c6e-115323` (the same tree with
`src/dolphin/sim.ts` as it was at `566706d`: the simulation of 12-21 in today's game, so that the head is
shown before and after in the same browser on the same day). Keys are pressed by 09's harness and the
bodies are its synthetic performers (a toolset: this branch's tip merged with `game/09-lab` `85e4d57`;
09's branch is not touched). No camera, no save. The two play slots were shared by five sessions. Each
play's own report is in the run folder (`evidence/browser/<play>/report.md`) and every figure of every
play in `evidence/browser/TABLE.md`. The recordings are on the box (`out/<play>/video.mp4`); those named
under "Looked at" are also in the run folder's `video/`.

A verdict below that says "slid N m along it while pressed" gives the metres of PATH swum during the press,
not metres along the face (the legs are 4.3 and 4.5 m long): the wording is corrected in the policy since
(`b1a9c91`); these plays were made before.

**Five of these plays' own verdicts do not stand, and are marked WITHDRAWN below** (section 9.10: the stone
first met was not the stone the route names; `evidence/browser/corrections.json`). The routes were
corrected in `f70e278` and played again: the plays from `L-block-wall-fast-d` on are judged by the
corrected routes (a toolset of `f70e278` merged with `game/09-lab`), on the same copies of the game.

**The carved head, before and after** (the dolphin put where the page had it on 12-21, three times a play, and swum on for the temple's gate):

| Play | Simulation | Body | Result | Head to gate (s) | Steps not made / times it began to back off | Least water to stone (m) | Frames a second |
|---|---|---|---|---|---|---|---|
| `B-head-lean-115451` | 12-21 (`566706d`) | standing | **FAIL** | 27.2 | 437 / 7 | 0.03 | 42.5 |
| `L-head-lean-120004` | new | standing | **PASS** | 5.4, 6, 6.7 | 0 / 0 | 0.05 | 50.8 |
| `B-head-keys-123103` | 12-21 (`566706d`) | keys | **FAIL** | not reached: 3 leg(s) given up | 4565 / 69 | 0.03 | 57.2 |
| `L-head-keys-124407` | new | keys | **PASS** | 5.2, 5.7, 5.7 | 0 / 0 | 0.05 | 55.8 |
| `B-head-point-125004` | 12-21 (`566706d`) | waist-up | **PASS** | 5.9, 17.2, 5.1 | 188 / 3 | 0.03 | 52 |
| `L-head-point-125659` | new | waist-up | **PASS** | 5.2, 6.2, 15.8 | 0 / 0 | 0.05 | 51.4 |
| `M-head-lean-132833` | new, Moanara | standing | **PASS** | 5.6, 6.8, 5.6 | 0 / 0 | 0.05 | 51.4 |
| `M-head-keys-133203` | new, Moanara | keys | **PASS** | 4.6, 7.3, 5.8 | 0 / 0 | 0.04 | 59.3 |
| `L-head-keys-cold-161151` | new | keys | **PASS** | 4.8, 7.3, 5.6 | 0 / 0 | 0.05 | 59.1 |
| `M-head-keys-cold-162948` | new, Moanara | keys | **PASS** | 7.2, 8.3, 5.9 | 0 / 0 | 0.05 | 59.4 |
| `L-head-keys-look-173951` | new | keys | **FAIL** (the camera's margin with the view dragged: below; the swim passed) | 4.6, 7.4, 5.5 | 0 / 0 | 0.05 | 59.6 |
| `M-head-keys-look-174125` | new, Moanara | keys | **FAIL** (the camera's margin with the view dragged: below; the swim passed) | 4.6, 5.5, 5.7 | 0 / 0 | 0.05 | 58.4 |

**The tour** (down between the ruins to the basin floor, round the structures, under the temple roof and back to the surface):

- `L-tour-lean-130024` (original island, recorded): **PASS**: the tour in 71 s, to 19.7 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `M-tour-lean-130321` (Moanara, recorded): **PASS**: the tour in 69 s, to 23.1 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `L-tour-keys-130835` (original island): **PASS**: the tour in 68 s, to 19.3 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `L-tour-point-131357` (original island): **PASS**: the tour in 74 s, to 20.1 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `M-tour-keys-132120` (Moanara): **PASS**: the tour in 64 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `M-tour-point-132441` (Moanara): **PASS**: the tour in 78 s, to 23.8 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `L-tour-keys-look-172322` (original island, recorded): **PASS**: the tour in 71 s, to 19.2 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m; the pointer dragged the view round the dolphin 14.7 times (2212 drags), the camera's eye never nearer stone than 0.34 m, its boom never shorter than 0.07 of its length
- `M-tour-keys-look-173317` (Moanara): **PASS**: the tour in 63 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m; the pointer dragged the view round the dolphin 13.1 times (1965 drags), the camera's eye never nearer stone than 0.37 m, its boom never shorter than 0.07 of its length

**The negatives** (a heading held into stone, the roof from below, the bed):

- `L-block-wall-fast-133854` (original island, recorded): **WITHDRAWN**: as a result at the wall. Its report says PASS, 'first met at 7.8 m/s'. That first touch (23.6 s) was at about (5.6, -17.4, 148.9), before the temple, 13 m from the wall; the dolphin then circled the point aimed at, which is open water inside the wall's corner. Stands as: stone met at 7.8 m/s and never entered (least water 0.05 m).
- `M-block-wall-fast-134848` (Moanara): **SKIP**: the first touch was at 8.99 m/s on "done" (7 or more at first contact, on the straight, is asked): the stone held (never inside it, least water 0.05 m), but this is not a fast-contact result; play it again
- `L-block-roof-140954` (original island, recorded): **PASS**: the climb held under the roof: never higher than 4.1 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `L-block-bed-141220` (original island): **PASS**: the dive held to the bed and on: deepest 12.4 m, least water under the body 0.10 m, under the reference point 0.78 m
- `L-block-column-142536` (original island): **PASS**: held against the column for 8.8 s, first met at 4.82 m/s: never inside it (least water to stone 0.05 m), 1 touch(es), 76 correction(s)
- `L-block-pillar-142848` (original island): **PASS**: held against the pillar for 7.7 s, first met at 4.3 m/s: never inside it (least water to stone 0.07 m), 3 touch(es), 0 correction(s)
- `M-block-roof-143050` (Moanara): **PASS**: the climb held under the roof: never higher than 4.0 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `M-block-bed-143703` (Moanara): **PASS**: the dive held to the bed and on: deepest 15.2 m, least water under the body 0.10 m, under the reference point 0.64 m
- `M-block-column-144226` (Moanara): **PASS**: held against the column for 7.5 s, first met at 4.26 m/s: never inside it (least water to stone 0.06 m), 2 touch(es), 0 correction(s)
- `L-block-wall-fast-cold-163301` (original island): **WITHDRAWN**: as a result at the wall. Its report says PASS, 'first met at 7.68 m/s'. That first touch (22.4 s) was at about (0.0, -14.5, 144.7), 19 m from the wall (the page named 'The stone head' found a moment later). Its cold-start row stands. Stands as: stone met at 7.68 m/s and never entered.
- `M-block-wall-fast-b-164907` (Moanara, recorded): **WITHDRAWN**: as a result at the wall. Its report says PASS, 'first met at 7.8 m/s'. That first touch (22.5 s) was at about (14.4, -20.1, 146.9): a fragment of the ruin 7 m from the corner's two legs. Stands as: stone met at 7.8 m/s and never entered.
- `M-block-wall-fast-c-170905` (Moanara): **WITHDRAWN**: as a result at the wall. Its report says PASS, 'first met at 8.83 m/s'. That first touch (23.2 s) was at about (9.7, -21.3, 147.8), 9 m west of the wall. Stands as: stone met at 8.83 m/s and never entered.
- `L-block-wall-fast-d-181324` (original island, recorded): **PASS**: ran straight at the ruined wall: met leg B, its west face at 8.99 m/s at first contact, 9° off the face's normal, 1.42 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 10 touch(es), 508 correction(s)
- `M-block-wall-fast-d-181850` (Moanara, recorded): **PASS**: ran straight at the ruined wall: met leg B, its west face at 8.99 m/s at first contact, 9° off the face's normal, 1.53 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 10 touch(es), 528 correction(s)
- `L-block-pillar-b-184130` (original island): **SKIP**: the first stone met was 3.16 m from the pillar's middle, at (1.12, -17.81, 155.37): not the pillar; the stone held (never inside it, least water 0.05 m), but this is not a result at it; play it again
- `L-block-wall-fast-e-190815` (original island): **PASS**: ran straight at the ruined wall: met leg A, its north face at 8.99 m/s at first contact, 39° off the face's normal, 0.74 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 22 touch(es), 525 correction(s)
- `M-block-wall-fast-e-191825` (Moanara): **PASS**: ran straight at the ruined wall: met leg B, its west face at 8.99 m/s at first contact, 12° off the face's normal, 1.51 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 2 touch(es), 617 correction(s)
- `M-block-pillar-192920` (Moanara): **PASS**: held against the pillar for 9.1 s, first met at 3.92 m/s, 1.33 m from its middle: never inside it (least water to stone 0.06 m), 1 touch(es), 0 correction(s)
- `L-block-column-b-193032` (original island): **PASS**: held against the column for 8.2 s, first met at 4.67 m/s, 1.44 m from its middle: never inside it (least water to stone 0.05 m), 2 touch(es), 19 correction(s)
- `M-block-column-b-193515` (Moanara): **PASS**: held against the column for 7.3 s, first met at 4.66 m/s, 1.4 m from its middle: never inside it (least water to stone 0.07 m), 2 touch(es), 0 correction(s)

**Oblique meetings with the ruined wall** (a fast one qualifies only at 7 m/s or more at first contact):

- `L-glance-fast-144336` (original island, recorded): **PASS**: met leg A, its north face at 7.88 m/s at first contact, 50° off the face's normal; slid 33.1 m along it while pressed (7.34 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `L-glance-144457` (original island): **PASS**: met leg A, its north face at 5.04 m/s at first contact, 55° off the face's normal; slid 7.5 m along it while pressed (4.41 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.12 m); away in 2.23 s; through its doorway 1×
- `L-glance-lean-144612` (original island): **PASS**: met leg A, its north face at 5.39 m/s at first contact, 54° off the face's normal; slid 19.9 m along it while pressed (4.83 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.31 m); away in 0.03 s; through its doorway 1×
- `L-glance-corner-144758` (original island): **SKIP**: the meeting was 11° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `L-glance-corner-lean-144912` (original island): **PASS**: met leg B, its west face at 5.17 m/s at first contact, 49° off the face's normal; slid 2.3 m along it while pressed (2.81 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.56 m); away in 5.2 s
- `L-glance-slow-145101` (original island): **PASS**: met leg A, its north face at 3.34 m/s at first contact, 19° off the face's normal; slid 9.1 m along it while pressed (2.96 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.13 m); away in 0.93 s; through its doorway 1×
- `L-glance-steer-145211` (original island): **SKIP**: the meeting was 4° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `M-glance-fast-145321` (Moanara, recorded): **SKIP**: first contact was at 6.92 m/s (7 or more is asked of a fast-contact test): met leg B, its west face at 46° and nothing went wrong (never inside it, least water to stone 0.05 m, away in 0.03 s), but this is not a fast-contact result; play it again
- `M-glance-145456` (Moanara): **SKIP**: the meeting was 2° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `M-glance-lean-145613` (Moanara): **PASS**: met leg A, its north face at 5.12 m/s at first contact, 33° off the face's normal; slid 17.7 m along it while pressed (4.5 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `M-glance-corner-145817` (Moanara): **WITHDRAWN**: as a meeting with a face of the wall. Its report says PASS, 'met leg A, its south face at 3.35 m/s, 35 degrees'. The meeting was at [0.84, -2.63] in the wall's frame, north of leg A and 3.63 m from the corner's two legs: a low ridge of the ruin that lies inside the corner (the game's normal there points mostly up). Stands as: that stone met at 3.35 m/s, never entered, away in 3.07 s.
- `L-glance-fast-b-152407` (original island): **PASS**: met leg A, its north face at 7.14 m/s at first contact, 25° off the face's normal; slid 25.6 m along it while pressed (6.78 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `M-glance-fast-b-154914` (Moanara): **SKIP**: first contact was at 6.59 m/s (7 or more is asked of a fast-contact test): met leg A, its north face at 19° and nothing went wrong (never inside it, least water to stone 0.05 m, away in 1.5 s), but this is not a fast-contact result; play it again
- `L-glance-fast-c-160842` (original island): **SKIP**: first contact was at 6.89 m/s (7 or more is asked of a fast-contact test): met leg A, its north face at 58° and nothing went wrong (never inside it, least water to stone 0.05 m, away in 3.3 s), but this is not a fast-contact result; play it again
- `L-glance-corner-b-180026` (original island): **PASS**: met leg B, its west face at 5.01 m/s at first contact, 39° off the face's normal; swam 3.2 m of path during the press, ending 0.9 m along the face from where it met it (4.99 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.42 m); away in 3.13 s
- `M-glance-corner-b-182638` (Moanara, recorded): **PASS**: met leg B, its west face at 5.3 m/s at first contact, 67° off the face's normal; swam 6.5 m of path during the press, ending 2.8 m along the face from where it met it (4.19 m/s half a second on); never inside it (least water to stone 0.03 m, to the bed 0.10 m); away in 5.6 s; through its doorway 2×; backed out of a gap 1×
- `L-glance-b-184706` (original island): **PASS**: met leg A, its north face at 5.14 m/s at first contact, 45° off the face's normal; swam 15.1 m of path during the press, ending 7.4 m along the face from where it met it (4.69 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.43 s; through its doorway 1×
- `M-glance-b-184817` (Moanara): **PASS**: met leg A, its north face at 5.01 m/s at first contact, 20° off the face's normal; swam 16.8 m of path during the press, ending 5.3 m along the face from where it met it (4.92 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `L-glance-fast-d-185202` (original island): **SKIP**: the meeting was 14° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `M-glance-fast-d-185603` (Moanara): **SKIP**: the line missed the wall (least water to stone 0.35 m), so nothing was tested: this is not a collision result; play it again
- `L-glance-corner-c-192429` (original island): **SKIP**: the meeting was 90° off the face's normal (leg A, its south face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `L-glance-steer-b-193737` (original island): **PASS**: met leg A, its north face at 5 m/s at first contact, 58° off the face's normal; swam 14.8 m of path during the press, ending 1.8 m along the face from where it met it (3.8 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 4.17 s
- `M-glance-steer-b-193846` (Moanara): **SKIP**: the meeting was 11° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `M-glance-corner-c-194149` (Moanara): **PASS**: met leg B, its west face at 5.29 m/s at first contact, 51° off the face's normal; swam 6.5 m of path during the press, ending 1.9 m along the face from where it met it (3.72 m/s half a second on); never inside it (least water to stone 0.03 m, to the bed 0.43 m); away in 5.3 s; through its doorway 2×; backed out of a gap 1×
- `M-glance-fast-e-194634` (Moanara, recorded): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 33° off the face's normal; swam 24.3 m of path during the press, ending 5.0 m along the face from where it met it (8.99 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `M-glance-fast-f-195812` (Moanara): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 19° off the face's normal; swam 34.4 m of path during the press, ending 8.3 m along the face from where it met it (8.84 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s
- `M-glance-fast-g-200240` (Moanara): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 21° off the face's normal; swam 30.6 m of path during the press, ending 8.8 m along the face from where it met it (8.65 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s
- `L-glance-fast-e-200520` (original island): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 20° off the face's normal; swam 11.6 m of path during the press, ending 2.6 m along the face from where it met it (8.19 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 2.97 s; through its doorway 1×
- `M-glance-fast-h-200755` (Moanara): **SKIP**: the meeting was 10° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again

**The surface game, with the layer on** (01's own policies):

- `L-verb-regular-145941` (original island): **PASS**: 4 clean leaps of 3.2 to 3.4 m after the trial; every cue within 150 ms; stand to surface 0.8 to 1.4 s
- `L-verb-seated-150159` (original island): **PASS**: framing waist, top tier reached, best leap 4.8 m
- `L-verb-hinge-150413` (original island): **PASS**: 4 clean leaps of 3.1 to 3.4 m after the trial; stand to surface 999 to 1034 ms
- `L-verb-probe-150733` (original island): **PASS**: 5 leaps, every cue within 150 ms, stand to surface about a second
- `L-verb-deep-hold-151046` (original island): **PASS**: regular held 9.9 s (mark 1)
- `L-tw-breach-151321` (original island): **PASS**: at least two real jumps in three rounds
- `L-tw-tour-152222` (original island): **PASS**: 4 of 4

**Cold start, in the page** (each report's own row; 66 plays of the new build):

- every volume whole 5.92 to 7.8 s after the page began to play; 1948 to 2613 ms of building in all; the longest in one frame 23 to 41.4 ms;
- in 10 plays (the bodies: the sea trial comes first) every volume was whole before the diver's first look;
- in 56 plays (keys: the route begins with the page) 2 to 4 structures were built at the first look, and the nearest the dolphin came to a structure with no volume yet was 0 to 61.23 m;
- `L-head-keys-124407`: nearest 0 m; 4 of 46 built at the first look; whole after 7.8 s;
- `M-head-keys-133203`: nearest 0 m; 4 of 42 built at the first look; whole after 6.07 s;
- `L-head-keys-cold-161151`: nearest 0 m (at one for 0.03 s, within 5 m of one for 0.20 s); 3 of 46 built at the first look; whole after 6 s;
- `M-head-keys-cold-162948`: nearest 0.04 m (at one for 0.00 s, within 5 m of one for 0.13 s); 4 of 42 built at the first look; whole after 5.92 s;
- `L-head-keys-look-173951`: nearest 0 m (at one for 0.17 s, within 5 m of one for 0.30 s); 3 of 46 built at the first look; whole after 6 s;
- `M-head-keys-look-174125`: nearest 0 m (at one for 0.43 s, within 5 m of one for 0.60 s); 4 of 42 built at the first look; whole after 6.37 s;

Of 76 plays: on the new build 53 passed, 2 failed, 13 said it was not the test asked for, and 5 are withdrawn (the report's PASS does not stand: the stone first met was not the one the route names); on the copy with the simulation of 12-21, 2 failed and 1 passed.

**The pointer, in the page.** A drag on the view that never stops (once round the dolphin every five
seconds, tipped up and down), sent through the page's own mouse handlers; how far the view in fact turned is
read from the page's camera, and a play in which it did not turn is a SKIP.

- The tour by keys with the view dragged: PASS on the original island (`L-tour-keys-look-172322`, recorded: the
  view turned 14.7 times round; the camera's eye never nearer stone than 0.34 m; the boom drawn in to 0.07 of
  its length) and in Moanara (`M-tour-keys-look-173317`: 13.1 times; 0.37 m). The swim is the tour's: 71 s
  and 63 s, to the basin floor, under the roof, no leg given up.
- The carved head by keys with the view dragged, original island (`L-head-keys-look-173951`): **FAIL, on the
  camera's margin and not on the collision.** The dolphin is past the head each of three times in 4.6, 7.4
  and 5.5 s with no step not made; but with the view turned 12.2 times round, the camera's eye came within
  **0.16 m of stone** (the route asks 0.25; the camera's own rule keeps 0.45 m; the lens's near plane is
  0.1 m). Never in stone. Offline the same route with the same drag keeps 0.45 m (`look.ts`): the offline
  player's camera is a stand-in for the page's rig, and here it did not foretell it. Open (section 9.8).
- The carved head by keys with the view dragged, Moanara (`M-head-keys-look-174125`, recorded): **FAIL, the
  same way.** Past the head three times in 4.6, 5.5 and 5.7 s with no step not made; with the view turned
  11.6 times round, the camera's eye within **0.24 m of stone** (0.25 asked). Never in stone. Open (section 9.8).

**Looked at** (the twelve-frame contact sheet of each recorded play: frames at even intervals and at the
route's own marks; no recording was watched from end to end, so nothing here says the motion is smooth):

- `B-head-lean-115451`, `B-head-keys-123103` (the simulation of 12-21): the dolphin at the opening in the
  head's west side, frame after frame.
- `L-head-lean-120004`, `L-head-keys-124407`, `L-head-point-125659`, `M-head-lean-132833`: beside the head
  and then on: at the temple, under its roof, at the surface at the end. In `L-head-point-125659` the
  camera is drawn in very close among the weed at 77.9 and 87.1 s.
- `L-tour-lean-130024`, `M-tour-lean-130321`: between the columns, past the head, under the roof (among the
  pillars in Moanara), at the surface at the end.
- `L-block-roof-140954`: under the roof at 26.8 s. `L-glance-fast-144336`: 9.0 m/s at 27.6 s, by the wall at 40.4 s.
- `L-block-wall-fast-133854` (withdrawn as a wall result): at the wall's arch at 31.3 s, outside the stone;
  the sheet does not show where its first touch was, and I took it for the wall's.
- `L-tour-keys-look-172322`: the dolphin seen from the side, from ahead and from below as the view goes
  round; a frame at 36.9 s is a blur of the bed and weed with the camera drawn in; at 70.4 s, with the
  dolphin 2.3 m down, the view is from above the surface.
- `M-head-keys-look-174125`: the dolphin beside the stone head at 20.1 s. At 14.3 and 48.8 s, under the
  temple roof, the upper right of the frame is black: in the full frames it has a clean edge and the water's
  specks are drawn in front of it, so it reads as the unlit underside of the roof, not the inside of stone.
  Both frames are blurred by the turning view.
- `L-block-wall-fast-d-181324`, `M-block-wall-fast-d-181850` (the corrected run at the wall): the readout at
  9.0 m/s with the dolphin at the wall's stonework and arch (28.3 s; 29.0 s), then in front of the wall and
  against it for the rest of the press; outside the stone in every frame.
- `M-glance-corner-b-182638` (the wall's inside corner in Moanara), the sheet and sixteen frames taken every
  half second from 28.5 to 36 s: at the corner at 24.2 s, beside the wall and a fallen beam at 27.9 s; from
  about 29.5 to 32 s **the camera is drawn right in behind the dolphin** (its boom at a tenth of its
  length): the dolphin is a third to a half of the picture and at about 31 s nearly all of it; then out
  through the doorway and away over the bed. No frame shows the inside of stone.
- `M-glance-fast-e-194634` (a fast oblique meeting in Moanara, the corrected route): the readout at 9.0 m/s
  with the dolphin at the wall's stonework and arch at 25.6 s; over the bed beyond it at 29.5 s; by the
  wall's doorway again at 37.4 s.

**Not a pass, and why:**

- `B-head-lean-115451`, `B-head-keys-123103` (FAIL): the simulation of 12-21. That is the failure, shown.
  (`B-head-point-125004`, the waist-up body on that simulation, passed, with 188 steps not made and 3 retreats.)
- `L-head-keys-look-173951`, `M-head-keys-look-174125` (FAIL): the camera's margin with the view dragged at
  the head, above; the collision part passed in both.
- The five WITHDRAWN (section 9.10): four runs at the wall at speed whose first touch was other stone, and
  one oblique play that met the ruin's low ridge and was named a face.
- `M-block-wall-fast-134848` (SKIP): the old route's line missed the wall altogether; its first touch came
  after the route was done.
- `L-block-pillar-b-184130` (SKIP, by the new rule): its first touch was other stone of the temple, 3.16 m
  from the pillar's middle. The pillar's own results are `L-block-pillar-142848` (first touch 1.8 m from its
  middle) and `M-block-pillar-192920` (1.33 m).
- `L-glance-fast-c-160842`, `M-glance-fast-145321`, `M-glance-fast-b-154914` (SKIP): they met the wall's own
  face at an angle, at 6.89, 6.92 and 6.59 m/s: good oblique meetings, not fast ones. The rule of section 9.5
  at work in the page.
- `L-glance-fast-d-185202` (SKIP): met leg A at 8.99 m/s, 14 degrees off head-on: fast, at the wall (0.98 m
  from its legs), and one degree short of oblique (15 to 78 is asked).
- `M-glance-fast-d-185603` (SKIP): the line missed the wall (least water to stone 0.35 m) and touched nothing.
  (The diver then swam straight on for the leg's forty seconds, some 220 m: the route has no rule for
  having passed the wall. Nothing of the game's.)
- `M-glance-fast-h-200755` (SKIP): met leg A at 8.99 m/s, 10 degrees off head-on: fast, at the wall (1.07 m
  from its legs), not oblique.
- `L-glance-corner-144758` (SKIP): met leg A 11 degrees off head-on, not at an angle.
  `L-glance-corner-c-192429` (SKIP): a brush along stone, 90 degrees off its normal, 1.74 m from the legs.
  The corner's own results on the original island are `L-glance-corner-lean-144912` and `L-glance-corner-b-180026`.
- `M-glance-steer-b-193846` (SKIP): met leg A 11 degrees off head-on. The steering route has a result on the
  original island (`L-glance-steer-b-193737`: 58 degrees, away in 4.2 s) and none in Moanara.
- `L-glance-steer-145211`, `M-glance-145456` (SKIP, as "4 and 2 degrees off the normal"): by the measure of
  section 9.10 what each met first was the ruin's low stone inside the corner (2.9 and 3.2 m from the legs,
  the normal pointing up), not a face of the wall. They were SKIPs for the wrong reason. Played again by the
  corrected route: `L-glance-steer-b-193737` and `M-glance-b-184817` pass at the wall's own face.

**The corrected routes, in short** (`f70e278`; the plays from `L-block-wall-fast-d` on; each PASS below met
the stone its route names, by where the dolphin was):

- **Straight into the ruined wall on the burst: 4 of 4** met the wall's own leg at **8.99 m/s** at first
  contact and held into it for six seconds, never inside it (least water 0.05 m): on the original island
  leg B's west face 9 degrees off its normal (1.42 m from the legs) and leg A at its free end at 39 degrees
  (0.74 m); in Moanara leg B's west face at 9 and 12 degrees (1.53 and 1.51 m).
- **The inside corner in Moanara, twice** (`M-glance-corner-b-182638`, `-c-194149`): leg B's west face at 5.3
  m/s, 67 and 51 degrees; **5.6 and 5.3 s to get away, 263 and 241 steps not made, one back-off each, twice
  through the doorway**, least water 0.03 m, never in stone. It is the slow escape of section 9.10, in the
  page, inside the limit of eight seconds; on the original island the corner by keys is left in 3.1 s with
  no step not made (`L-glance-corner-b-180026`).
- **The plain oblique route by keys:** leg A at 5.14 m/s and 45 degrees on the original island and 5.01 m/s
  and 20 degrees in Moanara, through the doorway once each, away in 0.43 and 0.03 s.
- **The column in both worlds and the pillar in Moanara:** first touch 1.33 to 1.44 m from the stone's middle.
- **The fast oblique route** (seven plays: `L-glance-fast-d`, `-e`; `M-glance-fast-d` to `-h`): **leg A met at
  8.99 m/s at first contact, at an angle, in 3 plays of 5 in Moanara (33, 19 and 21 degrees; 0.88 to 1.0 m
  from the legs) and 1 of 2 on the original island (20 degrees; 1.19 m)**; away at once in Moanara, in 3.0 s
  on the original island; never inside stone (0.05 m). The other three: 8.99 m/s at 14 and at 10 degrees
  (fast, not oblique) and one clean miss. With the diver's keys as they were the same route arrived at 6.6
  to 7.9 m/s, and no oblique meeting at 7 m/s or more had been made in the page in Moanara.
<!-- /BROWSER 9.7 -->

### 9.8 What this does not settle

Exact differences that remain, each with its measure:

- **The front of the body is 0.12 m wider each side than the model's melon** (0.40 m against its 0.28).
  Beside a wall the head keeps 0.17 m of water where it kept 0.05, and the nose cannot be put into an
  opening the chest cannot follow. Whether the head now looks as if it stops short of stone is a person's
  call. The camera is as it was.
- **The bed alone still lifts the body the height of one of its own steps in one step.** Tidewater's reef
  has upright steps of 0.3 to 0.5 m in its height. A body crossing one fast and low, away from the ruins,
  is lifted up to 0.30 m in a step on the original island (the sweep, on the burst, 16 m east of the wall)
  and 0.37 m in Moanara (low past the head, over the reef). So it has been since 12-20; it is the seabed,
  not the ruins' collision, and I did not change it. With stone touching, the most a step carries the body
  beyond its speed is 0.016 m. A candidate (a step met as a short ramp in the direction of travel) is not
  built: it would put a little unseen slope in front of every reef step.
- **Backing off still happens where there is a real pinch:** it began to once in 117 meetings on the
  original island (Full) and twice in 72 in Moanara; out of a dead-end passage a metre wide the body backs
  2 m at 1.8 m/s. The slowest escape in the sweep is 4.9 s (original island) and 7.2 s (Moanara, Full, on
  the burst, where stone stands over a rising bed beside the wall's doorway).
- **(2026-12-23: FIXED, section 10. As written on 12-22:)** **OPEN: in one place a back-off holds on too long.** In Moanara, by keys at Expert, out of the inside
  corner of the ruined wall: 8.07 s to get away, 467 steps not made, two back-offs, the turn the player
  holds refused for 1.6 s in a pocket that never has the 0.15 m of water the rule waits for. Offline, one
  play of ten there; on the original island the same play takes 3.1 s. The head's mechanism at another
  stone; not fixed (section 9.10). Three checks of `glance.ts` fail in Moanara for it. **In the page it is
  there too, inside the limit:** the corner in Moanara by keys, two plays of two, 5.6 and 5.3 s to get away
  with 263 and 241 steps not made and one back-off each (`M-glance-corner-b-182638`, `-c-194149`; and the
  withdrawn `M-glance-corner-145817`, which came to the corner by way of the ridge: 235 steps, one
  back-off, away in 3.1 s); on the original island 3.1 s with none (`L-glance-corner-b-180026`). **These
  three are the only plays on this build in the page in which any step was not made.**
- **A fast contact by keyboard, in the page.** With the diver's keys as they were until `f70e278`, the fast
  oblique route met the wall at 7 m/s or more in two plays of five in the page (7.88 and 7.14 m/s; the
  others 6.59 to 6.92: SKIP). With the keys let go as the nose comes round it is 8 of 12 and 9 of 12
  offline at every cadence (section 9.10). In the page with the corrected routes: **the run straight into
  the wall on the burst met the wall's own leg at 8.99 m/s in 4 plays of 4**, two a world (before `f70e278`
  it had no true result in the page: its four passes are withdrawn). The fast oblique route with them met
  leg A at 8.99 m/s at an angle in 1 play of 2 on the original island (20 degrees; the other 14 degrees off
  head-on: fast, not oblique) and **3 of 5 in Moanara** (19 to 33 degrees; one at 10 degrees, one clean
  miss), where until then no oblique meeting at 7 m/s or more had been made in the page. Offline the sweep
  covers the burst (9 m/s) at 20 to 70 degrees on every line there is.
- **The earlier sittings' "wall at speed" passes are not known to have been at the wall** (12-20: "the wall
  at 9 m/s"; 12-21: "first met at 7.7 m/s" in Moanara; sections 6 and 8): the same route judged them, by
  the name of its leg. As measurements of stone they stand.
- **A cold start's stand-in is not the stone:** a structure with no volume yet is a block as tall as
  itself. In Moanara the wreck has one notch (three points of 8,568) where the block is 1.4 m lower than
  the volume that replaces it. 08's sea stack has its field cut at -2.5 m by 08's own choice, so until its
  volume is built nothing of it is solid above that; it is now built first when the swimmer is near. The
  longest single frame of building is one slice of a large structure: 23 to 41 ms in the page today on the
  shared box. Slices were not made smaller. A dolphin put beside the head as the page begins is beside its
  stand-in for 0.43 s at the most before the volume is there (section 9.7).
- **The failure in the page depended on the cadence of its frames.** The plain route on the unchanged
  build of 12-21 passed today on an idle box. It is shown in the browser by the head route on a copy with
  that day's simulation (section 9.7), and offline from the page's frames to 0.01 m.
- **The Moanara head route is not the page's own frames:** they are moved 2.85 m down with that world's head.
- **The pointer only looks** (a drag on the view turns the camera round the dolphin; it steers nothing).
  Offline, as the camera: dragged round and round through the tour, the head route and the oblique meeting
  in both worlds, the eye is never in stone (0.45 m of water round it at the least) or in the sand, and the
  swim is the same run byte for byte (`look.ts`). In the page (`deep-tour-keys-look`, `deep-head-keys-look`:
  the diver drags the view through the page's own mouse handlers): the tour passes in both worlds (the eye
  never nearer stone than 0.34 m). "Seated" is the waist-up body (`point`).
- **(2026-12-23: THIS WAS NOT THE EYE. The figure is the point the boom was cut at; the eye itself kept
  0.45 m. Played again and measured: section 10.6. As written on 12-22:)** **OPEN: close against the carved head, with the view dragged round, the camera's eye came within 0.16 m
  of stone in the page** (once; never in stone; the camera's rule is 0.45 m; the lens's near plane is 0.1 m, and its corners are
  0.146 m from the eye at the chase lens's 55 degrees on a 16:9 picture: a centimetre and a half to spare).
  In Moanara the same route: 0.24 m. The offline player's camera is a stand-in for the page's rig and kept
  0.45 m on the same route: it did not foretell this. The camera was to be preserved and is not changed.
- **In the wall's inside corner the camera is drawn right in behind the dolphin** (its boom at a tenth of
  its length; the eye keeps its 0.45 m from stone): in `M-glance-corner-b-182638` the dolphin is a third
  to a half of the picture for about two and a half seconds and at one frame nearly all of it. The
  camera's own rule at work, as since 12-20; whether it is acceptable to look at is a person's call.
- **Clearances are read from the simulation's own distance volumes** (good to about 0.1 m near thin
  stone: the body's centre line read 0.019 m at one thin edge where its spheres read 0.03 m or more).
  Nothing measures the body against the triangles themselves.
- **No person has played it.**

### 9.9 To play it again

    npx tsx test/arcade/underwater/_headhook.ts               # the page's frames at the head, both hands
    npx tsx test/arcade/underwater/_statue.ts                 # 54 approaches to the head
    npx tsx test/arcade/underwater/hook.ts                    # openings, a dead end, the head route by three bodies
    npx tsx test/arcade/underwater/coldstart.ts               # the hand-over, the order, the pace
    npx tsx test/arcade/underwater/_sweepdigest.ts            # the oblique sweep's digest, three assists
    npx tsx test/arcade/underwater/_fastin.ts 60,50,45,30 glance,wall   # the fast routes: speed at first contact, and where, by cadence
    npx tsx test/arcade/underwater/_walltrace.ts 60 full '{}' 1          # the wall's run-in, a tenth of a second at a time
    npx tsx test/arcade/underwater/_glancetrace2.ts 60 expert '{"from":[-6.4,-12.4],"aim":[5.02,-1.2]}' 0.25   # the corner: the press and the way out (in Moanara: the 8 s escape)
    npx tsx test/arcade/underwater/_lines.ts '-16,-1.25,5.02,-1.25'      # a run-in line in the wall's frame: the water beside it
    npx tsx test/arcade/underwater/look.ts                    # the pointer: the view dragged round through three routes
    node tools/playtest/play.mjs tidewater --policy=deep-tour-keys-look --inject --persona=keyboard   # the pointer in the page (09's harness presses the keys)
    node tools/playtest/play.mjs tidewater --policy=deep-block-wall-fast --inject --persona=keyboard  # straight into the wall on the burst
    node tools/playtest/play.mjs tidewater --policy=deep-head-lean --inject --capture   # (the hook is in the policy's flags)

### 9.10 A result at a stone only if the first stone met was that stone (later, 2026-12-22)

Found while reading the day's browser plays: the report of a fast run at the ruined wall had the page
naming "The stone head" at the instant of the wall's "first touch". The head is 28 m from the wall. The
plays' own one-a-second trails (`player.json`, on the box) then showed that **none of the four fast runs
at the wall passed in the page today had met the wall first**:

| Play | Its verdict | Where its first touch was (about) |
|---|---|---|
| `L-block-wall-fast-133854` | PASS, "first met at 7.8 m/s" | (5.6, -17.4, 148.9): before the temple, 13 m from the wall |
| `L-block-wall-fast-cold-163301` | PASS, "first met at 7.68 m/s" | (0.0, -14.5, 144.7): 19 m from the wall |
| `M-block-wall-fast-b-164907` | PASS, "first met at 7.8 m/s" | (14.4, -20.1, 146.9): a fragment of the ruin 7 m from the corner's legs |
| `M-block-wall-fast-c-170905` | PASS, "first met at 8.83 m/s" | (9.7, -21.3, 147.8): 9 m west of the wall |

The route's last leg aimed at the ruin's own origin, which is **open water inside the corner of its two
legs**, straight from the colonnade's end, fifty degrees round. On the burst the dolphin overshot that
turn, met whatever stone stood beyond it, and then circled the point at 9 m/s. The verdict asked only that
the first touch be on the leg named "straight at the ruined wall". One oblique play was wrong the same way:
`M-glance-corner-145817` was passed as "met leg A, its south face" from a place north of leg A; what it
had met was a low ridge of the ruin inside the corner. **These five verdicts are withdrawn** (section 9.7
marks them; `evidence/browser/corrections.json` in the run folder). As measurements of stone they stand:
stone was met at 7.7 to 8.8 m/s and never entered (least water 0.05 m). It is the same kind of false
success as 09's `deep-glance-fast` of 12-21, in my own route, and it was not 09 who found it.

**What the ruined wall's model is, beyond its corner** (`_wallmap.ts`, both worlds; the corner itself is
section 8.1). The model is 11.5 by 17.7 m of fragments. Besides the two legs: a pier a metre and a half
thick at the free end of leg A; **a low ridge inside the corner**, at about (0.6 to 2.9, -5.0 to -2.4) in
the wall's frame, its top about three and a half metres over the wall's base, a metre or two east of the
oblique run-in's line; fragments eight and nine metres north; and, not of the model, a fallen column on the
bed across the line from the colonnade. The wall is sunk 1.43 m into the bed on the original island (base
-20.54, bed at it -19.11) and 1.14 m in Moanara (-24.48, -23.34): there it stands 0.29 m further out of
the bed, the ridge with it.

**What changed** (`f70e278`: the policies and their checks; the game is not touched):

- **Where the first touch was is measured and judged.** For the wall: how far the dolphin's middle is, in
  plan, from the corner's two legs (its nose reaches 1.2 m). Meetings with a face read 0.9 to 1.5 m; the
  ruin's other stone 2.6 m and more. Over 1.8 m (`AT_WALL_M`), or a contact normal that points up or down,
  or a brush more than 60 degrees off the face's normal on the run INTO the wall, or stone touched on the
  way there, is `SKIP … not a result at the wall; play it again`. For a column and a pillar: within 2.5 m of
  its middle (`AT_STONE_M`; seen: 1.1 to 1.8 m). A fast run still needs 7 m/s, now at THAT first contact.
  The oblique routes the same: a first touch more than 1.8 m from the legs is a SKIP that says where.
  `route.ts` and `glance.ts` hold each rule on a real play with its first touch moved.
- **The wall's run is one straight line**, laid in the wall's frame from (-16, -1.25) to (5.02, -1.25):
  along the inside of leg A, head-on to the west face of leg B (the long whole wall), 21 m with clear water
  a body's width either side two metres over the bed (`_lines.ts`), held on through the stone. It is flown
  at a fixed height, 4.3 m over the wall's base (over the ridge, 1.2 m under the leg's top), slowly until
  ten metres out, then on the burst and kept on it.
- **The pillar's run lines up 24 m out, not 18.** At 18 the turn onto its line swung the dolphin's side
  into the carved head, five metres from that point, and offline that was the run's first touch (in the
  page today the pillar's play did meet the pillar: 1.8 m from its middle).
- **The oblique run-in's last nine metres are flown at a height over the wall's base** (base + 3.43 m: the
  same two metres over the bed as before on the original island; 0.29 m higher against the bed in Moanara).
- **The keys are let go as the nose comes round** (a turn key is pressed on the bearing less 0.3 s of the
  turn's own rate). Held until the bearing was right, the dolphin wove 1.5 to 2.3 m either side of its
  line (traced: `_walltrace.ts`, `_glancetrace2.ts`), which is how it found the ridge and the pier. This is
  the diver's hand on a run-in, nothing of the game's.

**Offline, with these** (`evidence/offline/fast-routes-first-contact-*-f70e278.txt`; thirty to sixty looks
a second, three assists, twelve plays a route a world):

| | original island | Moanara |
|---|---|---|
| the wall's fast run: met the wall's own face at 7 m/s or more | 12 of 12, at 8.99 m/s, 4 to 23 degrees off its normal | 10 of 12, at 8.99 m/s, 0 to 20 degrees (one met other stone first at 3.9 m/s, one was a brush at 79 degrees: both SKIP) |
| the fast oblique route: met a face at 7 m/s or more, at an angle | 8 of 12, at 8.99 m/s (3 missed the wall round leg A's free end, 1 met the ruin's low stone first) | 9 of 12, at 7.5 to 9.0 m/s (1 a brush, 1 the low stone first, 1 a miss) |
| the ten oblique plays of `glance.ts`: met a face of the corner at an angle | 8 (1 the ruin's low stone first, 1 a miss) | 8 (1 the low stone first; 1 FAILED: below) |

In Moanara, with the first touch judged and the keys as they were, 3 of those ten plays met a face at an
angle; 6 met the ridge first and 1 met leg B head-on. (The commit's own message says "11 of 12 in Moanara" for the wall's run: it counted
the brush, which the same commit's rule does not pass. 10 is right.)

**In the page, with these** (section 9.7: the plays from `L-block-wall-fast-d` on, on the same copies of
the game; each PASS checked against where the dolphin was):

| | original island | Moanara |
|---|---|---|
| the wall's fast run: met the wall's own leg at 7 m/s or more | 2 of 2, at 8.99 m/s (leg B's west face 9 degrees off its normal; leg A at its free end, 39) | 2 of 2, at 8.99 m/s (leg B's west face, 9 and 12 degrees) |
| the fast oblique route: a face at 7 m/s or more, at an angle | 1 of 2, at 8.99 m/s and 20 degrees (the other: 8.99 m/s at 14 degrees, not oblique) | 3 of 5, at 8.99 m/s, 19 to 33 degrees (one at 10 degrees: not oblique; one a clean miss) |
| the oblique routes at the cruise: a face of the corner at an angle | 2 of 3 (plain 45 degrees; with a turn held 58; the corner play a brush at 90) | 3 of 4 (plain 20 degrees; the corner twice, 67 and 51; with a turn held 11: not oblique) |
| a column, a pillar: the first touch at that stone | the column (1.44 m from its middle); the pillar NOT (other stone of the temple first, 3.16 m: SKIP) | the column (1.40 m); the pillar (1.33 m) |

No play was passed on a first touch that was not its own stone's; the ones that were not say so (SKIP).

**What it found in the game, and is OPEN.** With the keyboard's run-in now reaching the corner in Moanara,
one play of ten fails its own limit: by keys at Expert assist, pressed into the inside corner of the wall
(met leg B's west face at 5.3 m/s, 50 degrees; held four seconds), then turned for open water, **the dolphin
took 8.07 s to get away** (the limit is 8). The trace (`evidence/offline/moanara-wall-corner-escape-8s-trace-f70e278.txt`),
times after the press ended:

- 1.3 to 1.8 s: turning right for open water with the swim held, its nose goes into the wall's doorway
  (1.25 m wide), sideways, and it is pinched at the jamb;
- 2.1 to 3.2 s: it is backed off the way it came, 1.25 m, into the pocket between leg B, leg A and the ridge;
- 3.2 to 4.8 s: **it goes on backing**, 0.45 m in 1.6 s, every step not made, and the turn the player
  holds does not come round (its heading stays between -0.65 and -1.17 rad). A back-off goes on until
  every part of the body has 0.15 m of water round it (`BACK_CLEAR_M`), and in that pocket none does;
- 4.8 s: eased; it swims on, into the doorway again; pinched again; backed off again for a second;
- 5.8 s on: the diver's own rule (held up for a second: turn the other way) changes hands, and that turn
  takes it THROUGH the doorway and out to the south.

467 steps not made, two back-offs, never inside stone (least water 0.03 m). It is the head's mechanism
again (contact, a retreat nobody ordered, back in), at another stone, and it ends by itself; the other nine
plays in Moanara, and the nine on the original island that met stone, get away in 0.03 to 5.4 s with no
step not made (the same play on the original island: 3.1 s). **I did not change the simulation for it.** The head's fix is
verified in the page on the game as it is (section 9.7), a change to the back-off would have to be played
again from the beginning, and the rule it would change is the one that brings a body out of a dead-end
passage. The candidate: end a back-off when the body is out of the pinch and the turn the player holds can
be made where it is, not when it has 0.15 m of water all round. Three checks of `glance.ts` fail in
Moanara because of this play, and are left failing.

## 10. Where a back-off ends, and what the camera's "eye" figure was (2026-12-23)

Lekan's brief of 2026-12-23 (kept in the run folder as it was given): reproduce the slow escape from the
inside corner of the ruined wall in Moanara before editing; trace `clearSolids`, `deep.backing` and
`BACK_CLEAR_M`; try letting the retreat go once the pinch has cleared and the turn asked for can be made;
keep the way out of real dead ends; no threshold relaxed, no body shrunk, no barrier, no route forced.
Separately: reproduce the two close-camera failures in the page's own rig, explain them against the
camera's 0.45 m, show the corner's framing, and PROPOSE a correction before any camera motion is changed.

The game's change is commit `61797f07` (`src/dolphin/sim.ts`, the opt-in path only). The commits after it
are a route, the routes' own measures, tests and this record.

### 10.1 The failure, made again

Before any edit, in the Moanara tree (the tip `b4cb133` merged with `bodyarcade-tidewater-archipelago`
`aa4cfad`), section 9.9's command:

    npx tsx test/arcade/underwater/_glancetrace2.ts 60 expert '{"from":[-6.4,-12.4],"aim":[5.02,-1.2]}' 0.25

`FAIL: it took 8.07 s to get away`; 467 steps not made, two back-offs. The same figures as 12-22
(`evidence/offline/BEFORE-moanara-corner-escape-trace-b4cb133.txt` in the run folder).

### 10.2 The cause

Times after the press ended, in the wall's frame (leg A along x at z 0.94 with its doorway at x 3.06 to
4.31; leg B along z at x 5.15):

- 1.7 s: turning as the keys ask, the dolphin goes into the doorway aslant and is pinched between its jambs
  at (3.45, 1.18). A step that ends pinched is not made, and because the player is steering the body is
  backed off the way it came, 1.5 cm a step.
- 1.7 to 4.6 s: **it is backed off on every one of 351 steps.** A back-off went on until every part of the
  body had 0.15 m of water round it (`deep.backing = backedOff && here < BACK_CLEAR_M`). The way back is
  the path the body remembers, and here that path is the one it swam while it was pressed into the corner:
  it runs along the wall, five centimetres off it, the whole way. So the condition is never met. The
  back-off ran until the remembered path ran out, 5.3 m of it.
- On each of those steps the player's swim is thrown away (the step is not made), and wherever the body's
  present heading does not fit the way back it is turned toward how it pointed when it came that way, which
  is against the turn the player is holding. The heading wandered between -0.65 and -1.37 rad for three
  seconds. That is the steering the player loses.
- 4.8 s: the path is used up; the dolphin swims on, into the doorway again, and the same follows for
  another second; then the diver's other hand takes it through the doorway.

So the cause is the END of a back-off, not the pinch and not the stone: "clear water on every side" is a
thing some places do not have, and waiting for it there means walking the whole path back.

### 10.3 The change

A back-off still ends in clear water (`BACK_CLEAR_M`, 0.15 m, as it was). It now also ends, sooner, where
**the body is out of the pinch and the turn the player orders can be made from where it is**
(`SwimSim.turnFits`):

- the turn is tried as a dolphin makes it, swimming on: a radian of it (`BACK_FREE_TURN`) with the bank the
  order leads to and the 0.9 m it swims meanwhile at the speed a back-off leaves it, in twelve parts
  (`BACK_FREE_PARTS`);
- after each part the body is moved out of whatever stone or sand that part put it into, exactly as a step
  does it;
- it FITS as long as everything that has to push the body pushes it from one side: a wall beside it, the bed
  under it, the two walls of a corner. Pushed from two sides that face each other (two ways out whose dot
  product is under `BACK_FREE_FACING`, -0.3: a door's jambs, a slot's walls, stone over the bed), or left
  nearer stone than a pinch is, it is between two things and the turn does not fit: the back-off goes on;
- a pitch held together with a turn is left out of the trial (a nose held down on the bed is against one
  thing; it could never be put further into it);
- a body let go this way and pinched again before it has been clear of stone could not in fact make its
  turn from there: the next back-off goes half a metre further than the last (`BACK_MORE_M`) before it may
  be let go this way again, and the one after further still.

Not changed: `BACK_CLEAR_M`, the pinch's own measure (`SKIN` - 0.02), the body's five spheres, every
structure's stone, the bed, the camera. Nothing is put in the dolphin's way and nothing steers it.

**Tried and not kept**, each measured at the corner (8.07 s as it was), at a slot at the end of a wall the
body had swum along (`_pocket.ts`: backed 5.6 m past the slot's mouth as it was) and in the sweep:

| What | Result |
|---|---|
| let go where the turn fits, turned where it is, touching NOTHING | the corner 4.33 s when the nose was ordered up at that instant and 10.13 s when it was not (a held pitch decided it); the slot unchanged (beside one wall the tail's swing always touches it) |
| the same, with no guard on being let go again | the sweep's worst case hovered at the doorway, let go and pinched again 227 times in ten seconds, and never got away |
| turned where it is, one wall allowed to push | let go while the nose is still in the doorway (a turn in place meets one jamb only); it swims back into the jamb: 7.0 to 7.9 s |
| swimming on, judged by whether the push-outs left it in a pinch | the answer turned on how finely the turn was cut: 8.07 s in three parts, 4.33 s in twenty-four, 6.73 s in thirty-two |
| **swimming on, judged by which sides push it (kept)** | the same from six parts to twenty-four, from 0.7 to 1.4 rad, and with 0.3 to 1.0 m for `BACK_MORE_M`: 4.3 to 4.4 s at the corner |

### 10.4 Results, offline

The same hands before (`b4cb133`) and after (`61797f07`); every file is in the run folder's
`evidence/offline/` as `BEFORE-…` and `AFTER-…`.

| | Before | After |
|---|---|---|
| **The inside corner in Moanara, keys, Expert** (the play that failed): away after the press | **8.07 s** | **4.43 s** |
| … steps not made / times it began to back off | 467 / 2 | 116 / 1 |
| … least water to stone, to the bed; through the wall's stone | 0.03 m, 0.10 m; never | 0.03 m, 0.10 m; never |
| The same play on the original island | 3.13 s, 0 / 0 | 3.13 s, 0 / 0 |
| The ten oblique plays of `glance.ts` in Moanara | 8 at an angle, 1 not, **1 FAILED** | 9 at an angle, 1 not (a brush); away in 0.03 to 5.4 s |
| The oblique sweep, Moanara, 72 meetings an assist: slowest way out (Full / Standard / Expert) | 7.15 / 2.81 / 2.51 s | 6.08 / 2.81 / 2.51 s |
| … steps not made in all | 394 / 158 / 158 | 234 / 123 / 123 |
| The sweep, original island, 117 meetings: slowest way out | 4.89 / 3.48 / 2.67 s | 4.33 / 3.48 / 2.67 s |
| … steps not made in all | 79 / 62 / 60 | 41 / 62 / 60 |
| The sweep, both worlds: not away, through stone, least water to stone, largest turn in a step | 0, 0, 0.03 m, 1.43 degrees | the same |
| … the most a step carried the body beyond its speed with stone touching | 0.016 m | 0.016 m (0.014 on the original island, was 0.006) |
| A dead-end passage 1 m wide and 3.5 m deep, the turn held (the three assists) | out in 3.5 to 3.75 s, 234 steps | 3.25 to 3.5 s, 211 steps |
| Dead-end passages 1 to 2.5 m wide, 3.5 and 6 m deep, the three assists (30 cases) | all out, 3.25 to 5.75 s | all out, 3.0 to 5.5 s; none slower |
| **A dead end over a stone floor** (stone within 0.15 m all the way back; `_floorslot.ts`) | backed 3 m past its mouth: 351 to 394 steps not made | let go at its mouth: 193 to 212 |
| **A slot at the end of a wall swum along** (`_pocket.ts`) | backed 5.6 m past its mouth: 532 steps, away in 5.5 s | let go at its mouth: 248 to 266 steps, away in 4.0 to 4.25 s |
| 54 approaches to the carved head, each world | all out, slowest 5.6 s and 5.5 s, no step not made | the same |
| The page's own frames at the head (`_headhook.ts`) | past in 1.9 to 2.8 s | the same |

- `tools/arcade/check.sh` at the tip: all pass: types, unit 101, controls 99, **arcade 828 checks in 27
  files**, the 23 golden signals byte for byte, the flag list (28).
- The underwater suite at the tip: **354 checks on the original island, 319 in Moanara, all pass in both.**
  The three that failed in Moanara since 12-22 pass.
- New in the suite: `hook.ts` holds the dead end over a stone floor in each assist and each hand (six
  checks; all six fail on `b4cb133`: `evidence/offline/the-new-check-of-hook-ts-on-b4cb133-fails-six.txt`).
- The commit message of `61797f07` says no step carried the body more than 0.018 m beyond its speed "in any
  of it". That is the sweep's figure. In the made-up slot beside a wall it is 0.03 m (0.02 before).

### 10.5 Results, in the browser

<!-- BROWSER 10.5 -->
The box, Chrome, WebGPU on the AMD card, no camera, no save, one play at a time. The game's change is `61797f07`; it was played as the copies `lab-d72381b9-033002` and `moanara-d72381b9-033021` (the same simulation; `NL-`, `NM-`) and, later in the day, as the copies `lab-2a715bc9-073255` and `moanara-2a715bc9-073323` (`XL-`, `XM-`) and `lab-855f0f3b-085309` and `moanara-855f0f3b-085328` (`YL-`, `YM-`): the same simulation again, with the camera's figures under their own names and the swing only where `deepCam=swing` is named (section 11). `L-`, `M-` are the copies of 12-22 (`cadf4c6`), played again for comparison. Every case that was queued is accounted for in the run folder's `evidence/browser/ACCOUNTING.md`; a SKIP is a play that was not the test its route asks for, and is not counted as a pass.

**The inside corner of the ruined wall** (pressed into it for four seconds, then turned for open water). A play counts only if it met a face of the corner at 15 to 78 degrees off its normal.

| Play | Build, world | Body, assist | Result | Away after the press (s) | Steps not made / times it began to back off | Least water to stone (m) |
|---|---|---|---|---|---|---|
| `NM-glance-corner-033157` | after (`d72381b9`), Moanara | keys, the default (Full) | **SKIP**: the meeting was 2° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is no | 2.83 | 0 / 0 | 0.05 |
| `NM-glance-corner-b-035130` | after (`d72381b9`), Moanara | keys, the default (Full) | **PASS** | 4.5 | 102 / 1 | 0.03 |
| `M-glance-corner-d-035413` | before (`cadf4c6`), Moanara | keys, the default (Full) | **PASS** | 4.97 | 184 / 1 | 0.03 |
| `NL-glance-corner-040436` | after (`d72381b9`), original island | keys, the default (Full) | **PASS** | 2.73 | 0 / 0 | 0.05 |
| `NM-glance-corner-c-040924` | after (`d72381b9`), Moanara | keys, the default (Full) | **PASS** | 2.93 | 0 / 0 | 0.05 |
| `NM-glance-corner-lean-042234` | after (`d72381b9`), Moanara | standing, the default (Full) | **SKIP**: the meeting was 90° off the face's normal (leg A, its south face): not an oblique one (15 to 78), so this is n | 3.43 | 0 / 0 | 0.05 |
| `NM-glance-corner-point-042942` | after (`d72381b9`), Moanara | waist-up, the default (Full) | **PASS** | 6.1 | 77 / 1 | 0.03 |
| `NL-glance-corner-lean-043339` | after (`d72381b9`), original island | standing, the default (Full) | **PASS** | 4.27 | 0 / 0 | 0.05 |
| `NL-glance-corner-point-043747` | after (`d72381b9`), original island | waist-up, the default (Full) | **PASS** | 4.5 | 0 / 0 | 0.05 |
| `NL-glance-corner-b-044951` | after (`d72381b9`), original island | keys, the default (Full) | **PASS** | 3.3 | 0 / 0 | 0.05 |
| `XM-corner-expert-default-082116` | after (`2a715bc9`), Moanara | keys, expert | **PASS** | 3.5 | 0 / 0 | 0.05 |
| `XL-corner-expert-default-083434` | after (`2a715bc9`), original island | keys, expert | **SKIP**: the meeting was 90° off the face's normal (leg B, its east face): not an oblique one (15 to 78), so this is no | 0.03 | 0 / 0 | 0.05 |
| `XM-glance-corner-lean-085832` | after (`2a715bc9`), Moanara | standing, the default (Full) | **PASS** | 4.57 | 0 / 0 | 0.05 |
| `XM-corner-full-090259` | after (`2a715bc9`), Moanara | keys, full | **PASS** | 3.07 | 0 / 0 | 0.05 |
| `XM-corner-standard-090420` | after (`2a715bc9`), Moanara | keys, standard | **SKIP**: the first stone met was not a face of the wall's corner: 2.13 m from its two legs, at [3.02,-2.7] in the wall' | 4.97 | 0 / 0 | 0.05 |
| `XM-corner-point-chair-092541` | after (`2a715bc9`), Moanara | waist-up, the default (Full) | **PASS** | 5 | 0 / 0 | 0.05 |
| `YM-corner-expert-default-092753` | after (`855f0f3b`), Moanara | keys, expert | **PASS** | 0.03 | 0 / 0 | 0.05 |
| `YL-corner-expert-default-094058` | after (`855f0f3b`), original island | keys, expert | **PASS** | 2.93 | 0 / 0 | 0.05 |
| `YM-corner-standard-100336` | after (`855f0f3b`), Moanara | keys, standard | **SKIP**: the first stone met was not a face of the wall's corner: 2.8 m from its two legs, at [2.36,-3.69] in the wall' | 2.87 | 0 / 0 | 0.05 |
| `YM-corner-standard-try2-100504` | after (`855f0f3b`), Moanara | keys, standard | **PASS** | 4.47 | 0 / 0 | 0.05 |

(From 12-22, the same route on the build of that day, Moanara, keys: `M-glance-corner-b-182638` 5.6 s, 263 steps not made, 1 back-off; `M-glance-corner-c-194149` 5.3 s, 241, 1.)

**The carved head (the fix of 12-22 kept): put where the page had it, three times over, and each time on to the temple's gate, under its roof and out:**

- `NL-head-keys-045059` (original island, recorded): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (4.4 s, 6.2 s, 6.2 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `NL-head-lean-045644` (original island): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (5.6 s, 6.8 s, 14.8 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.11 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `NL-head-point-050240` (original island): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (5.3 s, 4.9 s, 6.9 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `NM-head-keys-050929` (Moanara): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (6.8 s, 8.3 s, 5.9 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `NM-head-lean-052236` (Moanara): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (5.2 s, 5.6 s, 6.6 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `NM-head-point-052712` (Moanara): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (5.3 s, 5.8 s, 4.8 s), under its roof and out; never inside stone (least water 0.04 m, to the bed 0.13 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XM-head-keys-default-082411` (Moanara, recorded): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (4.6 s, 5.5 s, 5.7 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XL-head-keys-default-083708` (original island, recorded): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (4.6 s, 7.4 s, 6.9 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XL-head-keys-expert-091539` (original island): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (6.9 s, 5.9 s, 5.7 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XM-head-point-chair-092322` (Moanara): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (5.9 s, 5.5 s, 5.4 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `YM-head-keys-default-093330` (Moanara, recorded): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (4.5 s, 5.7 s, 5.7 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `YL-head-keys-default-094543` (original island, recorded): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (4.7 s, 7.3 s, 5.7 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)

**The tour (between the ruins to the basin floor, round the structures, under the temple roof, back to the surface):**

- `NL-tour-keys-052947` (original island): **PASS**: the tour in 65 s, to 19.8 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `NL-tour-lean-053313` (original island, recorded): **PASS**: the tour in 70 s, to 19.5 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `NL-tour-point-053703` (original island): **PASS**: the tour in 71 s, to 19.7 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `NM-tour-keys-054247` (Moanara): **PASS**: the tour in 66 s, to 22.9 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `NM-tour-lean-054820` (Moanara, recorded): **PASS**: the tour in 78 s, to 23.6 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `NM-tour-point-055438` (Moanara): **PASS**: the tour in 75 s, to 23.8 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-keys-default-083035` (Moanara, recorded): **PASS**: the tour in 63 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XL-tour-keys-default-084251` (original island, recorded): **PASS**: the tour in 61 s, to 19.7 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-point-default-084615` (Moanara, recorded): **PASS**: the tour in 75 s, to 24.1 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-keys-standard-091152` (Moanara): **PASS**: the tour in 66 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-keys-expert-091347` (Moanara): **PASS**: the tour in 65 s, to 23.4 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XL-tour-keys-expert-091713` (original island): **PASS**: the tour in 65 s, to 19.2 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XL-tour-point-chair-091852` (original island): **PASS**: the tour in 66 s, to 19.9 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-point-chair-092059` (Moanara): **PASS**: the tour in 69 s, to 23.8 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `YM-tour-keys-default-093709` (Moanara, recorded): **PASS**: the tour in 63 s, to 23.3 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `YL-tour-keys-default-094900` (original island, recorded): **PASS**: the tour in 61 s, to 19.1 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `YM-tour-point-default-095229` (Moanara, recorded): **PASS**: the tour in 84 s, to 23.6 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m

**The negatives (a heading held into stone, the roof from below, the bed), each at the stone its route names; the wall at speed only at 7 m/s or more at first contact:**

- `NL-block-wall-fast-060040` (original island): **PASS**: ran straight at the ruined wall: met leg B, its west face at 8.99 m/s at first contact, 6° off the face's normal, 1.42 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 9 touch(es), 593 correction(s)
- `NM-block-wall-fast-060525` (Moanara): **PASS**: ran straight at the ruined wall: met leg B, its west face at 8.99 m/s at first contact, 8° off the face's normal, 1.5 m from the corner's legs; the heading held into it for 6.0 s: never inside it (least water to stone 0.05 m), 7 touch(es), 642 correction(s)
- `NL-block-column-061026` (original island): **SKIP**: the first stone met was 3.6 m from the column's middle, at (0.2, -9.25, 127.53): not the column; the stone held (never inside it, least water 0.05 m), but this is not a result at it; play it again
- `NM-block-column-063720` (Moanara): **PASS**: held against the column for 7.4 s, first met at 4.33 m/s, 1.32 m from its middle: never inside it (least water to stone 0.06 m), 3 touch(es), 0 correction(s)
- `NL-block-pillar-070257` (original island): **PASS**: held against the pillar for 9 s, first met at 3.87 m/s, 0.41 m from its middle: never inside it (least water to stone 0.05 m), 5 touch(es), 23 correction(s)
- `NM-block-pillar-070355` (Moanara): **PASS**: held against the pillar for 10.2 s, first met at 3.78 m/s, 2.37 m from its middle: never inside it (least water to stone 0.05 m), 3 touch(es), 36 correction(s)
- `NL-block-roof-070508` (original island): **PASS**: the climb held under the roof: never higher than 3.9 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `NM-block-roof-070610` (Moanara): **PASS**: the climb held under the roof: never higher than 4.2 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `NL-block-bed-070725` (original island): **PASS**: the dive held to the bed and on: deepest 12.2 m, least water under the body 0.10 m, under the reference point 0.61 m
- `NM-block-bed-070817` (Moanara): **PASS**: the dive held to the bed and on: deepest 15.3 m, least water under the body 0.10 m, under the reference point 0.57 m
- `XM-roof-default-082756` (Moanara, recorded): **PASS**: the climb held under the roof: never higher than 4.5 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `XL-roof-default-084036` (original island, recorded): **PASS**: the climb held under the roof: never higher than 3.1 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `XL-block-column-090032` (original island): **PASS**: held against the column for 7.3 s, first met at 4.38 m/s, 1.53 m from its middle: never inside it (least water to stone 0.06 m), 6 touch(es), 0 correction(s)
- `YM-roof-default-093051` (Moanara, recorded): **PASS**: the climb held under the roof: never higher than 3.7 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)
- `YL-roof-default-094328` (original island, recorded): **PASS**: the climb held under the roof: never higher than 4.2 m over the floor inside the temple (underside 4.7 m), never inside stone (0.05 m)

**Oblique meetings with the ruined wall (a face of the corner, at 15 to 78 degrees off its normal; a fast one only at 7 m/s or more at first contact):**

- `NL-glance-070922` (original island): **PASS**: met leg A, its north face at 5.09 m/s at first contact, 19° off the face's normal; swam 15.5 m of path during the press, ending 2.0 m along the face from where it met it (3.76 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `NM-glance-071031` (Moanara): **SKIP**: the meeting was 13° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `NL-glance-lean-071153` (original island): **PASS**: met leg A, its north face at 5.29 m/s at first contact, 43° off the face's normal; swam 20.5 m of path during the press, ending 10.7 m along the face from where it met it (5.25 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.12 m); away in 0.03 s; through its doorway 1×
- `NM-glance-lean-071339` (Moanara): **PASS**: met leg A, its north face at 5.17 m/s at first contact, 45° off the face's normal; swam 19.3 m of path during the press, ending 10.4 m along the face from where it met it (5.03 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `NL-glance-fast-071538` (original island): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 35° off the face's normal; swam 35.7 m of path during the press, ending 12.1 m along the face from where it met it (8.91 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `NM-glance-fast-071652` (Moanara, recorded): **SKIP**: the line missed the wall (least water to stone 0.08 m), so nothing was tested: this is not a collision result; play it again
- `NL-glance-steer-072007` (original island): **PASS**: met leg A, its north face at 5.07 m/s at first contact, 37° off the face's normal; swam 15.9 m of path during the press, ending 0.9 m along the face from where it met it (4.94 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `NM-glance-steer-072119` (Moanara): **PASS**: met leg A, its north face at 5.23 m/s at first contact, 23° off the face's normal; swam 15.4 m of path during the press, ending 0.2 m along the face from where it met it (5.02 m/s half a second on); never inside it (least water to stone 0.03 m, to the bed 0.04 m); away in 3.1 s; backed out of a gap 1×
- `NL-glance-slow-072242` (original island): **SKIP**: the meeting was 10° off the face's normal (leg A, its north face): not an oblique one (15 to 78), so this is not the result asked for; play it again
- `NM-glance-slow-072355` (Moanara): **PASS**: met leg A, its north face at 3.8 m/s at first contact, 56° off the face's normal; swam 7.6 m of path during the press, ending 4.4 m along the face from where it met it (2.96 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.43 m); away in 0.73 s; through its doorway 1×
- `NL-glance-fast-b-074644` (original island): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 15° off the face's normal; swam 34.5 m of path during the press, ending 7.8 m along the face from where it met it (8.72 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `NM-glance-fast-b-075023` (Moanara): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 28° off the face's normal; swam 35.2 m of path during the press, ending 12.0 m along the face from where it met it (8.99 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `XM-glance-fast-090127` (Moanara, recorded): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 36° off the face's normal; swam 4.1 m of path during the press, ending 1.2 m along the face from where it met it (8.99 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.68 m); away in 5.23 s
- `XM-glance-090916` (Moanara): **PASS**: met leg A, its north face at 5.01 m/s at first contact, 44° off the face's normal; swam 16.3 m of path during the press, ending 9.3 m along the face from where it met it (3.82 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `XL-glance-slow-091040` (original island): **PASS**: met leg A, its north face at 3.72 m/s at first contact, 40° off the face's normal; swam 10.0 m of path during the press, ending 4.5 m along the face from where it met it (2.89 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×

**The surface game with the layer on:**

- `NL-verb-regular-072838` (original island): **PASS**: 4 clean leaps of 3.1 to 3.5 m after the trial; every cue within 150 ms; stand to surface 0.8 to 1.4 s
- `NL-verb-seated-073058` (original island): **PASS**: framing waist, top tier reached, best leap 4.8 m
- `NL-verb-hinge-073311` (original island): **PASS**: 4 clean leaps of 3.1 to 3.4 m after the trial; stand to surface 982 to 1037 ms
- `NL-verb-probe-073647` (original island): **PASS**: 5 leaps, every cue within 150 ms, stand to surface about a second
- `NL-verb-deep-hold-073855` (original island): **PASS**: regular held 9.9 s (mark 1)
- `NL-tw-breach-074026` (original island): **PASS**: at least two real jumps in three rounds
- `NL-tw-tour-074432` (original island): **PASS**: 4 of 4
- `XL-verb-regular-090546` (original island): **PASS**: 4 clean leaps of 3.2 to 3.4 m after the trial; every cue within 150 ms; stand to surface 0.8 to 1.4 s
- `XL-tw-tour-090803` (original island): **PASS**: 4 of 4

**The pointer, and the camera's eye itself** (the view dragged round and round; the eye and its near plane measured every frame in the page):

| Play | Build, world | Camera | Result | The boom's cut point (m; frames under 0.25) | THE EYE ITSELF: least water to stone (m) / frames / under 0.45 | Its near plane: least (m) / frames in stone | Frames with less than a fifth of the boom |
|---|---|---|---|---|---|---|---|
| `M-head-keys-look-b-033659` (recorded) | `cadf4c6e`, Moanara | default | **PASS** | — | not measured (the toolset before the probe) | — | — |
| `L-head-keys-look-b-033725` (recorded) | `cadf4c6e`, original island | default | **WITHDRAWN** | 0.153 (16) | 0.449 / 4084 / 0 | 0.301 / 0 | 238 |
| `M-head-keys-look-b-034038` (recorded) | `cadf4c6e`, Moanara | default | **WITHDRAWN** | 0.209 (7) | 0.45 / 4096 / 0 | 0.304 / 0 | 281 |
| `NL-head-keys-look-041534` (recorded) | `d72381b9`, original island | default | **WITHDRAWN** | 0.146 (9) | 0.448 / 4029 / 0 | 0.302 / 0 | 339 |
| `NM-head-keys-look-041715` | `d72381b9`, Moanara | default | **PASS** | 0.349 (0) | 0.45 / 4320 / 0 | 0.302 / 0 | 144 |
| `NL-tour-keys-look-072511` | `d72381b9`, original island | default | **PASS** | 0.45 (0) | 0.45 / 3955 / 0 | 0.304 / 0 | 242 |
| `NM-tour-keys-look-072649` | `d72381b9`, Moanara | default | **PASS** | 0.45 (0) | 0.45 / 3871 / 0 | 0.305 / 0 | 78 |
| `L-head-keys-look-c-075719` (recorded) | `cadf4c6e`, original island | default | **PASS** | 0.349 (0) | 0.45 / 4404 / 0 | 0.304 / 0 | 256 |
| `M-head-keys-look-c-080438` | `cadf4c6e`, Moanara | default | **PASS** | 0.283 (0) | 0.45 / 4284 / 0 | 0.301 / 0 | 196 |
| `NL-head-keys-look-b-080809` | `d72381b9`, original island | default | **PASS** | 0.278 (0) | 0.449 / 3835 / 0 | 0.304 / 0 | 227 |
| `NM-head-keys-look-b-081339` (recorded) | `d72381b9`, Moanara | default | **PASS** | 0.175 (3) | 0.45 / 3735 / 0 | 0.312 / 0 | 209 |
| `NL-tour-keys-look-b-081532` | `d72381b9`, original island | default | **PASS** | 0.45 (0) | 0.45 / 3866 / 0 | 0.306 / 0 | 54 |
| `NM-tour-keys-look-b-081720` | `d72381b9`, Moanara | default | **PASS** | 0.45 (0) | 0.45 / 3988 / 0 | 0.306 / 0 | 156 |
| `M-head-keys-look-d-081913` | `cadf4c6e`, Moanara | default | **PASS** | 0.293 (0) | 0.449 / 4011 / 0 | 0.301 / 0 | 339 |
| `XM-head-keys-look-default-085124` | `2a715bc9`, Moanara | default | **PASS** | 0.236 (3) | 0.449 / 3964 / 0 | 0.299 / 0 | 163 |
| `XM-head-keys-look-swing-085310` (recorded) | `2a715bc9`, Moanara | swing | **PASS** | 0.214 (10) | 0.447 / 4092 / 0 | 0.303 / 0 | 177 |
| `XL-head-keys-look-default-085508` | `2a715bc9`, original island | default | **PASS** | 0.117 (11) | 0.45 / 4601 / 0 | 0.297 / 0 | 170 |
| `XL-head-keys-look-swing-085652` | `2a715bc9`, original island | swing | **PASS** | 0.137 (15) | 0.449 / 4365 / 0 | 0.306 / 0 | 276 |
| `YM-head-keys-look-default-095758` | `855f0f3b`, Moanara | default | **PASS** | 0.161 (12) | 0.449 / 4058 / 0 | 0.305 / 0 | 194 |
| `YM-head-keys-look-swing-095949` (recorded) | `855f0f3b`, Moanara | swing | **PASS** | 0.451 (0) | 0.449 / 3808 / 0 | 0.299 / 0 | 99 |
| `YL-head-keys-look-swing-100145` | `855f0f3b`, original island | swing | **PASS** | 0.389 (0) | 0.45 / 3870 / 0 | 0.308 / 0 | 175 |

**The eye itself in every play that measured it** (117 plays, 414,666 frames; the default camera and the swing alike): never nearer stone than 0.432 m; frames under 0.45 m (less the probe's 5 mm): 4; under 0.25 m: 0. Its near plane: 0.297 m at the least, in stone in 0 frames. The boom's cut point: 0.117 m at the least. The frames under 0.45 m are in `NL-head-lean-045644` (0.445 m, 1 frame(s)), `NM-head-lean-052236` (0.432 m, 2 frame(s)), `XM-head-keys-swing-082600` (0.436 m, 1 frame(s)): each in the frames after its route had PUT the dolphin somewhere else and the eye was flying 10 to 13 m to it (the report's own row says where).

**On the new simulation, every play with the default camera (98; 89 with the layer's figures):** least water to stone 0.03 m, to the bed 0.04 m (under 0.10 m in: `NM-glance-steer-072119` 0.04 m); a body set back out of stone: never; steps not made in a pinch: `NM-glance-corner-b-035130` 102 (1 back-off(s)); `NM-glance-corner-point-042942` 77 (1 back-off(s)); `NM-glance-steer-072119` 108 (1 back-off(s)); `NL-tour-keys-look-072511` 24 (1 back-off(s)).

**Cold start** (every play starts cold: a new page, the volumes built a few milliseconds a frame, nearest the dolphin first): every volume whole 5.87 to 12.92 s after the page's play began, in 89 plays that say so. In the routes that SWIM to the ruins the dolphin was never at, nor within 5 m of, a structure that had no volume yet. The head routes PUT the dolphin beside the carved head about five and a half seconds after the page starts (the test hook), before everything is whole: in 10 of them it was at a structure whose volume was not built yet for 0.03 to 0.2 s (its stand-in answering meanwhile: solid, never passed through, but a block), and within 5 m of one for up to 0.37 s (each report's own row).

Of 128 plays today: on `d72381b9` 58: 51 passed, 0 failed, 6 were not the test asked for, 1 withdrawn (the pointer's old verdict); on `2a715bc9` and `855f0f3b` (the camera work; the same simulation) 63: 60 passed, 0 failed, 3 not the test asked for; on the copies of 12-22, played again, 7: 5 passed, 0 failed, 0 not the test asked for, 2 withdrawn (`corrections.json`). The five verdicts withdrawn on 12-22 stay withdrawn.
<!-- /BROWSER 10.5 -->

### 10.6 The camera: what the 0.16 m was, the corner's framing, and a correction PROPOSED (nothing changed)

**The two failures of 12-22, made again in the page's own rig.** The same route on the same copies of the
game (`cadf4c6`), recorded, with one thing added: the routes now measure the page's camera itself in a
frame callback of their own (`EYE` in `deep-personas.mjs`): the water round the eye and round the middle
and four corners of the lens's near plane, against the stone the game uses. It reads; it changes nothing.

| Play | The figure the route failed on | The eye itself, every frame | Its near plane | Frames |
|---|---|---|---|---|
| `L-head-keys-look-173951` (12-22) | 0.16 m | not measured | not measured | |
| `L-head-keys-look-b-033725` (again) | **0.15 m** (16 frames under 0.25) | **0.449 m** at the least; 0 frames under 0.45 | 0.301 m at the least; never in stone | 4,084 |
| `M-head-keys-look-174125` (12-22) | 0.24 m | not measured | not measured | |
| `M-head-keys-look-b-034038` (again) | **0.21 m** (7 frames under 0.25) | **0.450 m** at the least; 0 frames under 0.45 | 0.304 m at the least; never in stone | 4,096 |

(A third play of the Moanara one, `M-head-keys-look-b-033659`, read 0.38 m and passed: the figure moves
from play to play.)

**Three different things had one name.**

- **0.45 m is the camera's rule, and it is kept.** The rig's last act in every frame is to put the eye
  itself out of stone (`cameraRig.ts`: `collision.clampPoint(camPos)`; `DeepCameraCollision.clampPoint`
  pushes it out along the stone's own way out, three times over, to `DEEP_CAM.RADIUS`). In 8,180 frames of
  the two plays the eye was never nearer than 0.449 m.
- **0.16 m (0.15, 0.24, 0.21) is where the collision CUT THE BOOM**, which is where the rig then steers the
  eye, not where the eye is. `DeepCameraCollision.resolve` walks the boom out from the dolphin in steps of
  0.2 m and cuts it at the last step before the eye's sphere would meet stone; but it does not test the
  first 0.45 m of the boom at all (the dolphin itself may be touching stone there). With stone within about
  0.6 m of the dolphin in the direction the view has been dragged to, the first step tested is already in
  stone, and the cut falls back onto an untested step, 0.2 or 0.4 m from the dolphin, where stone may be as
  near as it likes. The layer published the water round THAT point as the camera's "eye" (`cam.eye`,
  `min.eye`: `lastEyeClearM`). The eye never arrives there: the clamp holds it 0.45 m off.
- **0.25 m was my route's own pass mark**, and I had set it on that figure. The verdict "the camera's eye
  came within 0.16 m of stone" was false of the eye. **The two FAILs of 12-22 are withdrawn** (the run
  folder's `evidence/browser/corrections.json`), and what section 9.8 says of them is marked above.
- I also wrote on 12-22 that the offline camera "did not foretell the page". It measured the eye itself
  (0.45 m) where the page's figure was the cut. Read alike, they agree: offline the cut point is 0.073 m
  from stone at thirty frames a second and 0.114 m at forty-five on the same route, with the eye at 0.450 m
  (`_eyecut.ts`; `evidence/offline/camera-the-eye-itself-and-the-point-the-boom-was-cut-at.txt`).

The pointer routes are now judged on the eye itself (0.25 m asked) and on the near plane (never in stone),
and say the cut figure beside them (`eea8bb7`; `look.ts` holds the three cases).

**What is real: the framing.** When the boom is cut inside its untested first stretch the eye is steered to
a point 0.2 to 0.4 m from the dolphin's middle and held off the stone by the clamp. It ends up against the
dolphin, or inside its outline: in `L-head-keys-look-b` the eye was 0.49 m from the dolphin's reference
point when the cut read 0.15 m, and had less than a fifth of its boom in 238 frames of 4,084.

How often, and what else there was room for (`_boomdetour.ts`: the real rig on the real collision, offline,
at sixty frames a second; the extra questions are put to the same collision and its figures put back, so
the play is the same play). "Short" is a boom under 1.6 m: the eye within the dolphin's own length of its
middle.

| Play | Boom short | Spells; longest | Shortest | Another direction from the dolphin had 1.6 m or more |
|---|---|---|---|---|
| The tour, original island | 1.4 s of 67 (2 %) | 9; 0.33 s | 0.47 m | in every one of those frames |
| The tour, Moanara | 1.6 s of 71 (2 %) | 6; 1.30 s | 0.39 m | every one |
| The head route, original island | 1.7 s of 68 | 10; 0.45 s | 1.16 m | every one |
| The wall's corner, original island (Expert) | 0.6 s of 40 | 1; 0.60 s | 0.96 m | every one |
| **The wall's corner, Moanara, BEFORE today's change** | **4.0 s of 50** | 9; 1.45 s | 0.00 m | every one |
| **The wall's corner, Moanara, after it** | **1.6 s of 41** | 4; 0.65 s | 0.58 m | every one |
| The tour with the view dragged round, original island / Moanara | 2.6 s / 9.7 s | 7; 0.97 s / 9; 2.97 s | 0.00 m | every one |
| The head route with the view dragged, original island / Moanara | 7.1 s / 7.0 s | 18; 0.85 s / 18; 1.07 s | 0.00 m | 96 % / 94 % |

Where the room was: swinging the eye round the dolphin by up to 60 degrees at its own height found it in
88 to 100 % of those frames; raising it 25 to 65 degrees straight behind found it in 57 to 100 %
(`evidence/offline/camera-boom-cut-short-and-what-a-detour-would-find.txt`).

Today's change to the back-off shortens the close framing at the corner by itself (4.0 s to 1.6 s): the
dolphin spends less time being backed about in the pocket. In the page: section 10.5.

**The correction I propose (for Lekan to say; none of it is made):**

(Later the same day, by Lekan's word: 1 is MADE, and 2 is BUILT AS AN EXPERIMENT that is off unless
`?deepCam=swing` is in the address; the camera without it is exactly as it was. 3 is not built. Section 11.)

1. **Say the eye's figure truly** (no motion): the layer publishes the water round the eye itself after
   the rig's own clamp as `cam.eye` and `min.eye`, and the cut point under its own name. Until then the
   routes measure the eye themselves, as above. Two lines in `module.ts`.
2. **When stone cuts the boom shorter than 1.6 m, take the eye round the dolphin to the nearest direction
   that has room, instead of into the dolphin.** In `DeepCameraCollision.resolve` only (the opt-in layer's
   collision; the rig's own motion, lens and smoothing untouched): try the boom 30 and 60 degrees round to
   either side at its own height (the side nearer where the eye already is first), then 25, 45 and 65
   degrees up, and take the first with 1.6 m; the rig eases to it at the rate it already uses for an
   obstruction (0.15 s). Keep it until the straight boom has had its 1.6 m again for a third of a second,
   so it does not flap. Where no direction has room (4 to 6 % of the short frames with the view dragged,
   none without), the boom is cut as now.
3. **Test the first 0.45 m of the boom too, from the dolphin's own skin outward**, so that the cut point is
   never a point the eye cannot be: the "eye" figure and the eye then agree.

What 2 costs: for those moments (a second or two in a tour) the view is not from straight behind the
dolphin, and the swing itself is a motion a player sees. Under the temple's roof raising the eye is not
open; swinging is. I would build 2 behind a flag, measure the same table again, and show before and after
in the page at the corner and under the roof before it is made the default.

### 10.7 In a merge with 09: the one-arm point made twice

06 found on 2026-12-23 (by merging one branch at a time) that five underwater checks fail only where 09's
tree is merged with this one: the waist-up body's tour stays at 2 m (`route.ts`, four checks) and its head
route fails (`hook.ts`, one). Cause, mine: the offline player (`test/arcade/verb/_loop.ts`, 19's block)
made the waist-up body's one-arm point with a twin body's arm, because game-keel-v1's synthetic body moves
its arms together. 09's body has had the pose itself since 2026-12-20, on the other arm. In the merge both
arms went forward: the speed burst, not a dive. The twin is now left out where the body has the pose
(`ea38d9b`). The underwater suite in a tree merged with `game/09-lab` `85e4d57`: 354 checks, all pass
(`evidence/offline/AFTER-suite-underwater-MERGED-WITH-09-lab-85e4d57.txt`).

### 10.8 What this does not settle

- **A second pinch in the same pocket still costs a long back-off.** Let go where its turn fitted and
  pinched again before it has been clear of stone, the body is backed half a metre further each time; with
  a hand that changes its mind at the doorway (the sweep's slowest case, Moanara, Full) the way out is
  6.08 s, of which the pinch takes about a second and the hand's own two changes of mind the rest
  (`evidence/offline/AFTER-sweep-slowest-case-trace-moanara-61797f07.txt`).
- **The trial of the turn is a forecast, not the swim.** It assumes the full bank and the speed a back-off
  leaves; a body banked the other way takes longer to come round than the trial allows. Where the forecast
  is wrong the guard above pays for it, with one short swim back into the gap.
- **The back-off itself is as it was:** 1.8 m/s along the remembered path, the player's swim not made
  while it lasts. At the corner that is now 116 steps, a second, where it was 467.
- **The corner's framing** is better for the shorter back-off and not cured: section 10.6. The camera is
  not changed. (Later the same day: an experiment that is off by default, section 11.)
- **One play in the page came within 0.04 m of the bed** (`NM-glance-steer-072119`, Moanara: the turn held
  into the wall; it met stone 1.4 m from the corner's legs at the wall's west end, was held for 108 steps
  and backed out of a gap once; never inside stone or the bed). Every other play of the day, and all 76 of
  12-22, kept 0.10 m. It is the place and not today's change: the same hand aimed there offline is held 125
  steps, backs out once, and comes within 0.08 m of the bed on `b4cb133` and on `61797f07` alike, the same
  play to the last figure (`evidence/offline/the-steering-route-aimed-0.9-m-west-moanara-…` in the later
  run folder of 12-23). The body there is between low stone and the bed; 0.03 m is the measure below which a
  step is not made.
- **Five routes needed a second play in the page** before one was the test asked for (they met the wall
  within 15 degrees of square, or other stone first, or missed): `deep-glance`, `-glance-slow`,
  `-glance-fast`, `-glance-corner-lean`, `-block-column`; and the corner at Standard assist in Moanara needed
  three. A SKIP is not a pass and is not counted as one; each passed when it was the test asked for.
- The other limits of section 9.8 stand (the wider front, the bed's lift over reef steps, the cold start's
  stand-in, clearances read from the simulation's own volumes). **No person has played it.**

### 10.9 To play it again

    npx tsx test/arcade/underwater/_glancetrace2.ts 60 expert '{"from":[-6.4,-12.4],"aim":[5.02,-1.2]}' 0.25   # the corner (in the Moanara tree: 4.43 s; was 8.07)
    npx tsx test/arcade/underwater/_casetrace.ts A-north 1 60 fast none full 0.25   # one case of the sweep, traced through its way out
    npx tsx test/arcade/underwater/_deadend.ts full,standard,expert 1,1.25,1.5,2,2.5,3 3.5,6 brief   # dead-end passages
    npx tsx test/arcade/underwater/_floorslot.ts          # a dead end over a stone floor (hook.ts holds it)
    npx tsx test/arcade/underwater/_pocket.ts             # a slot at the end of a wall swum along
    npx tsx test/arcade/underwater/_eyecut.ts head 30     # the camera's eye itself and the point its boom was cut at, frame by frame
    npx tsx test/arcade/underwater/_boomdetour.ts glance 0 60 expert   # how often the boom is cut short, and the room other directions have
    node tools/playtest/play.mjs tidewater --policy=deep-glance-corner --inject --persona=keyboard --capture    # the corner in the page
    node tools/playtest/play.mjs tidewater --policy=deep-glance-corner-point --inject                           # … by a waist-up or seated body
    node tools/playtest/play.mjs tidewater --policy=deep-head-keys-look --inject --persona=keyboard --capture   # the pointer at the head, the eye measured

## 11. The camera: what it says of itself, and the swing as an experiment (2026-12-23, later)

Lekan's brief of 2026-12-23, 06:35 EST (kept in that sitting's run folder as it was given): the close-camera
reports were a mistake of measurement, and that finding stands; what is left is the camera being pushed in
against the dolphin near structures. Say the eye, its near plane and the boom's cut point separately. Build
the correction proposed in 10.6 as an isolated experiment that is off unless asked for, the camera as it is
staying the default; nothing of the ordinary camera's motion, steering, smoothing or lens changed, and the
pointer's own look left alone. Compare the two at the Moanara corner, the carved head, under the temple's
roof and through the tour, in both worlds, with matched recordings.

The commits are `2a715bc9` (the figures; the swing as first built) and `855f0f3b` (the swing may also lower
the eye: 11.2). They change `src/arcade/underwater/camera.ts`, `module.ts` and `underwater.flags.ts` only (all
19's). **The shared rig, `src/dolphin/cameraRig.ts`, is not touched**; the
simulation is not touched (it is `61797f07`'s).

### 11.1 What the layer says now (made; reading only, no motion)

The `deep` state block, and `arcade.underwater.camera`:

| Name | What it is |
|---|---|
| `cam.eye`, `min.eye` | water between stone and **the eye itself**, as the page last drew with it (m). Until `2a715bc9` this name held the cut point |
| `cam.near`, `min.near` | water between stone and **the lens's near plane**: its middle and four corners (m; negative is in stone) |
| `cam.cut`, `min.cut` | water round **the point the boom was cut at** (m): where the rig then steers the eye, not where the eye is. This is the figure that read 0.16 m |
| `cam.boom`, `min.boom` | the share of the boom stone allowed (as before) |
| `cam.boomM`, `min.boomM`, `cam.wantM` | the boom allowed, by the bed and stone together, and the boom the rig wanted (m) |
| `cam.dist`, `min.dist` | the eye's distance from the dolphin's middle (m) |
| `cam.sight` | false while stone lies on the line from the eye to the dolphin |
| `min.closeS`, `min.blindS` | seconds, since the page loaded or `resetMin()`, that the eye was within 1.6 m of the dolphin's middle; that stone lay on the line between them |
| `cam.mode`, `cam.swing` | `default`, or `swing` with the experiment's own state and counts |

- The eye and the near plane are measured from the camera the page draws with, after the rig has moved it
  and the frame is drawn (`DeepCameraCollision.measureLens`, called by `module.ts` in dolphin mode).
- The cut and the boom are now those of the chase boom only. The rig asks its collision a second question in
  some frames (a probe of its own), and the breach shot asks from a point on the water; before, whichever
  came last was published. The layer tells the collision once a frame that a frame has passed
  (`advance`), and the first question after that which starts at the dolphin is the chase boom's. It changes
  no answer: the eye's path is the same with it and without (`swing.ts`).
- 09's `facts.mjs` reads `deep.cam.eye` as `minEyeM`: on a copy from `2a715bc9` on, that is the eye itself.
  `DeepCameraCollision.lastEyeClearM` remains as the old name of `lastCutClearM`, so a toolset from before
  today still runs against a new copy.
- **The default camera is as it was.** Measured before the change (`9361d372`) and after it on 44 offline
  plays (22 in each world: the tour, the head, the corner, the roof, a column, a pillar, the oblique meeting;
  keys, standing and waist-up; the view left alone, dragged all the way, and dragged from the middle; sixty
  and thirty frames a second; the three assists): the eye's path is the same, position for position, in 44
  of 44, and so is the play (`evidence/camera/offline/` in the run folder).

### 11.2 The swing (built; off unless `?deepCam=swing`)

`DEEP_SWING` in `camera.ts`. `module.ts` turns it on only when the address has `deepCam=swing`; nothing
else reads it. It lives wholly in the layer's own answer to the rig's question "where may the eye be on the
way to where I want it": the rig's motion, its springs, its lens and its states are the rig's own, unchanged.

- **When.** The boom allowed (by the bed and stone together) is shorter than 1.6 m, the dolphin's own
  length, for 0.05 s. A boom the rig itself wants shorter than that is never "short".
- **Where to.** The first direction from the dolphin that has 1.6 m, tried in this order: round it at the
  boom's own height by 30 degrees to either side (the side the eye already is on first; failing that the
  side the stone that cut the boom faces), then 60; then above it, straight behind, at 25, 45 and 65
  degrees up; then below it, straight behind: level, then 15 and 30 degrees under level (never lower than
  the rig's own look goes). **Where the stone that cut the boom is a ceiling** (its way out points down)
  **below is tried first.** If none has room, the boom is cut as it always was.
- (Below was added in `855f0f3b`, after the first matched recordings under the temple's roof: with the
  dolphin held up against the roof's underside, round and above are all roof, and the swing as first built
  did nothing for the picture there: 0.73 s in against the dolphin by default, 0.78 s with it, and the
  dolphin's middle off the picture for 0.57 s with it where it never was without. 11.5.)
- **How.** The direction is eased, never stepped: 90 % of a change in 0.4 s, and never faster than 126
  degrees a second. The eye's place along the eased direction is found by the same walk out from the
  dolphin as any boom, cut by the bed and by stone; the rig then eases the eye to it at the rate it already
  uses for an obstruction, and the rig's own last clamp (0.45 m from stone) is applied as always.
- **Back.** When the straight boom has had its 1.6 m again for a third of a second AND every direction
  between has its room (looked at every 10 degrees), the eye is eased back behind. A swing that has gone
  less than 15 degrees goes straight back as soon as the boom has its room: a cut of a few frames moves the
  eye a few degrees and returns it.
- **Never from one side straight to the other.** A direction in use that loses its room is changed for
  another on its own side, or above; failing those the eye goes back behind, and a new swing begins from
  there like any other.
- **The pointer.** While the rig's own look offsets are not zero (a drag on the view, the right stick, and
  the seconds the rig takes to ease the look back) nothing is added: the answer is the default's. A swing in
  use when a drag begins is eased away.

**Not built: 3 of section 10.6** (testing the first 0.45 m of the boom). With the swing on, the frames in
which the boom is cut inside that stretch and no direction has room are few without the pointer (2 frames
in 36 plays), and with the pointer the brief asks for the camera to be left alone. And since 11.1 the cut
point is no longer called the eye, which was the confusion 3 was for.

**If it were to become the default it would be better made in the rig** (for 10A, or whoever takes the
shared camera): the rig knows the frame's length, the look offsets and which question is its own, all of
which the layer has to be told or infer here; and the rig could ease the eye round the dolphin on an arc
instead of along the straight line between two answers. Nothing of that is asked for now.

### 11.3 What was tried

Each over the same 36 offline plays with the view left alone (18 in each world, 2,297 s of play). By default
the eye is within 1.6 m of the dolphin's middle for **16.55 s** of them, in spells of up to 1.2 s.

| The swing | Close framing left (s) | Swings begun | Seconds with one in use | Notes |
|---|---|---|---|---|
| as 10.6 proposed it: at once; back after a third of a second; any direction that has room | 3.81 | 126 | 181 | went from one side straight to the other 6 times; close framing WORSE in two plays (the eye swept through the short direction) |
| the same, never across | 4.89 | 126 | 182 | worse in two plays |
| … and not until the boom has been short for 0.12 s / 0.2 s / 0.3 s | 8.17 / 10.57 / 12.42 | 96 / 64 / 43 | 134 / 86 / 59 | the wait costs what it saves: the eye is already coming in |
| … with 90 degrees round tried too (0.12 s) | 8.69 | 97 | 137 | fewer frames with no room (17 for 29), no less close framing |
| at once; a swing under 10 degrees goes straight back | 4.55 | 128 | 168 | worse in one play |
| at once; a swing under 15 degrees goes straight back | 3.88 | 129 | 163 | worse in none |
| … eased in 0.3 s / 0.5 s for 0.4 s | 3.13 / 4.83 | 131 / 125 | 147 / 178 | 0.3 s turns the picture harder (2,412 frames over 120 degrees a second for 2,363) |
| … back after 0.2 s for a third | 3.82 | 129 | 153 | |
| after 0.05 s; under 15 degrees straight back; 0.4 s; a third of a second (as committed in `2a715bc9`) | 4.05 | 121 | 143 | worse in none; across 0 times; under the roof 0.33 → 0.10 s and 0.83 → 0.57 s; no direction had room in 62 frames |
| **kept (`855f0f3b`): the same, and the eye may be lowered (level, 15, 30 degrees under), first of all under a ceiling** | **3.27** | **123** | **144** | under the roof 0.33 → 0 s and 0.83 → 0.03 s; no direction had room in 2 frames; elsewhere as the row above (one play 0.04 s worse than default: the island's corner at thirty frames a second, 0.33 → 0.37 s); across 0 times; a swing lasts 1.2 s on average, 3.0 s at the longest |

### 11.4 Offline, the same plays both ways

The same hands and the same swim (the play's digest is the same in 44 of 44: the camera does not steer the
dolphin). Sixty frames a second unless said; "close" is the eye within 1.6 m of the dolphin's middle.

| Play | Close framing, default: s / spells / longest | With the swing | The picture's turn, default: most, 99th percentile (degrees a second), frames over 240 | With the swing | The swing: begun, seconds in use, the longest, frames with no room |
|---|---|---|---|---|---|
| **The wall's inside corner, MOANARA, keys, Expert** | **1.02 / 3 / 0.42** | **0.17 / 1 / 0.17** | 274, 115, 5 | 183, 127, 0 | 1, 3.0 s, 3.0 s, 0 |
| … standing body | 0.65 / 3 / 0.37 | 0.15 / 2 / 0.12 | 5,309, 99, 3 | 5,309, 106, 6 | 2, 4.0 s, 2.4 s, 0 |
| … waist-up body | 0.8 / 2 / 0.7 | 0.27 / 1 / 0.27 | 6,680, 86, 2 | 6,680, 88, 2 | 2, 2.9 s, 1.7 s, 0 |
| The wall's inside corner, original island, keys, Expert | 0.35 / 1 / 0.35 | 0.1 / 1 / 0.1 | 192, 109, 0 | 192, 109, 0 | 1, 1.6 s, 1.6 s, 0 |
| … waist-up body | 1.45 / 3 / 0.77 | 0.23 / 2 / 0.18 | 6,654, 103, 3 | 6,654, 97, 2 | 4, 4.5 s, 1.9 s, 0 |
| **The carved head** (three times, then the temple's gate, under its roof and out), original island / Moanara | 0.25 / 1 / 0.25 and 0.02 / 1 / 0.02 | 0 and 0 | 6,200, 253, 46 and 5,896, 230, 45 | 6,200, 237, 39 and 5,896, 208, 34 | 7, 7.3 s, 1.8 s, 0 and 8, 9.5 s, 1.8 s, 0 |
| … at thirty frames a second | 2.1 / 8 / 0.53 and 0.87 / 5 / 0.33 | 0.57 / 2 / 0.33 and 0.53 / 3 / 0.27 | 4,755, 238, 24 and 4,687, 215, 19 | 4,755, 220, 18 and 4,687, 220, 19 | 13, 17.4 s, 2.5 s, 0 and 8, 9.8 s, 2.8 s, 0 |
| **Under the temple's roof** (the climb held against it), original island / Moanara | 0.33 / 2 / 0.3 and 0.83 / 2 / 0.62 | **0 and 0.03 / 1 / 0.03** (as first built: 0.1 and 0.57) | 437, 179, 15 and 459, 122, 2 | 437, 179, 14 and 459, 122, 2 | 2, 2.2 s, 1.5 s, 0 and 1, 2.5 s, 2.5 s, 0 (the eye lowered 10 and 25 degrees) |
| **The tour**, keys, original island / Moanara | 0.08 / 1 / 0.08 and 1.2 / 1 / 1.2 | 0 and 0 | 538, 164, 12 and 509, 137, 9 | 538, 164, 15 and 469, 136, 9 | 9, 6.8 s, 1.3 s, 0 and 4, 4.0 s, 2.3 s, 0 |
| … standing body | 0.4 / 3 / 0.23 and 0.33 / 1 / 0.33 | 0 and 0 | 5,345, 92, 2 and 5,345, 92, 3 | 5,345, 92, 2 and 5,345, 93, 5 | 5, 5.8 s, 1.4 s, 0 and 3, 3.2 s, 1.5 s, 0 |
| … waist-up body | 1.32 / 3 / 0.78 and 1.33 / 4 / 0.8 | 0.2 / 1 / 0.2 and 0.22 / 2 / 0.15 | 6,597, 101, 2 and 6,597, 91, 2 | 6,597, 103, 3 and 6,597, 92, 2 | 4, 5.9 s, 1.9 s, 0 and 6, 8.2 s, 1.9 s, 0 |

(The "most" of five and six thousand degrees a second is a cut, not a turn: the route puts the dolphin
somewhere, or a body's sea trial ends in a breach shot. It is the same in both columns.)

- **Clearance.** The eye itself never nearer stone than 0.434 m in any of the 36 plays, by default and with
  the swing alike (the camera's rule is 0.45 m; the 0.434 is one frame of the Moanara head route, the same
  frame in both); the near plane never nearer than 0.306 m and never in stone.
- **Visibility.** Stone on the line from the eye to the dolphin: 1.93 s in all by default, 1.97 s with the
  swing. The dolphin's middle off the picture: 4.05 s and 3.86 s (the cuts above).
- **Where the eye is.** More than 30 degrees round from straight behind the dolphin for 30.7 s in all by
  default (a turning dolphin leaves its camera behind) and 61.5 s with the swing. That is the swing's cost,
  and it is what a person has to look at: 144 s with a swing in use to take away 13.3 s of close framing.
  (The commit message of `2a715bc9` says 120 s: that counted the thirty-frame plays' frames as sixtieths.)
- **Recovery.** After a close spell the eye is 3 m off again within 0.05 to 2.4 s by default (the longest
  in each play) and within 0.03 to 0.67 s with the swing (it was not as far in). A swing itself lasts 1.2 s on average and 3.0 s at the
  longest; none went from one side to the other; a direction in use was changed for another 13 times.
- **Turning the picture.** Frames turning faster than 120 degrees a second: 2,138 by default, 2,291 with the
  swing; faster than 240: 348 and 325.
- **The pointer.** With the view dragged from the start (the tour, the head and the corner in each world)
  the eye's path with the swing on is the default's, position for position, in 6 of 6: no swing begins.
  With a drag that begins in the middle of a tour, a swing that was in use is eased away in 40 frames (12
  degrees at the most) and none begins while the drag lasts. So with the pointer the close framing is what
  it was: 2.0 to 9.2 s in a tour, 5.5 s at the head, 3.4 s at the corner. The brief asks for that.
- **Under the roof** the swing as first built did least: round and above are the roof, and for 13 and 23
  frames no direction of its seven had room. Lowering the eye is what has room there (10 and 25 degrees).

`swing.ts` (32 checks in each world) holds: the three names; the default's path with the frame tick and
without; the swing's path equal to the default's where the boom is never short and wherever the pointer
drags; the eye's 0.45 m and the near plane; the same play; no swing across, none longer than four seconds;
the picture's turn within the default's; and, against a made-up wall, the direction eased inside the top
rate, out once and back once, and every answer the default's again afterwards; and under a made-up
ceiling the eye lowered to level, not taken round.

### 11.5 In the browser, matched and recorded

<!-- BROWSER 11 -->
The box, Chrome, WebGPU on the AMD card, no camera, no save, one play at a time; every play recorded unless
said. The routes measure the framing themselves in the page, every frame (the eye against where the dolphin is
that frame; the picture's turn; the line of sight; the swing's own state), and each report also has the
game's own count. The recordings are in the run folder's `video/` (D01 to D10: `a` the camera as it is, `b`
with the swing; E01 to E10 the same for the swing as first built) with a sheet of sixteen frames for each in
`evidence/camera/frames/`.

**The swing as it stands** (`855f0f3b`: round the dolphin, above it, or below it; the copies `lab-855f0f3b-085309` and `moanara-855f0f3b-085328`). Each pair is the same route on the same copy, once as it is and once with `deepCam=swing`. In the page two plays of a route are not the same swim frame for frame (the diver answers what it sees at the page's own frame rate), so a pair is two plays of the same thing, not one play seen twice: the offline table (11.4) is the same swim.

| Matched plays (`855f0f3b`) | Camera | Result | Close framing: the eye under 1.6 m from the dolphin (s) / spells / longest (s) | … by the game's own count (s) / eye nearest the dolphin (m) | Where | After a close spell, until 3 m off again (s, longest) | The picture's turn: most / 99th percentile (°/s) / frames over 240 | Stone on the line to the dolphin (s) / dolphin off the picture (s) | Eye round from straight behind: most (°) / s over 30° | THE EYE ITSELF: least water to stone (m) | Near plane (m) / frames in stone | The swing: s in use / furthest round, up (°) / began / no room (frames) / changed / reversed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `YM-corner-expert-default-092753` (recorded) | default | **PASS** | 0.99 / 2 / 0.71 | 0.98 / 1.04 | at the ruined wall 0.28 s, elsewhere 0.71 s | 0.23 | 264 / 160 / 1 | 0.0 / 0.0 | 22 / 0.0 | 0.45 | 0.343 / 0 | off |
| `YM-corner-expert-swing-092922` (recorded) | swing | **PASS** | 0.23 / 1 / 0.23 | 0.23 / 0.44 | at the ruined wall 0.23 s | 0.16 | 241 / 180 / 1 | 0.0 / 0.08 | 45 / 1.65 | 0.45 | 0.32 / 0 | 3.08 / 30, 0 / 1 / 0 / 0 / 0 |
| `YM-roof-default-093051` (recorded) | default | **PASS** | 0.65 / 1 / 0.65 | 0.65 / 0.91 | under the temple 0.65 s | 0.21 | 264 / 160 / 4 | 0.03 / 0.09 | 35 / 0.08 | 0.45 | 0.318 / 0 | off |
| `YM-roof-swing-093210` (recorded) | swing | **PASS** | 0.1 / 1 / 0.1 | 0.08 / 1.52 | under the temple 0.1 s | 0.08 | 350 / 140 / 3 | 0.0 / 0.05 | 41 / 0.43 | 0.45 | 0.345 / 0 | 3.84 / 29, 0 / 2 / 0 / 1 / 0 |
| `YM-head-keys-default-093330` (recorded) | default | **PASS** | 0.45 / 3 / 0.3 | 0.45 / 1.15 | at the carved head 0.3 s, under the temple 0.15 s | 0.21 | 4808 / 240 / 34 | 0.12 / 0.1 | 179 / 1.48 | 0.45 | 0.313 / 0 | off |
| `YM-head-keys-swing-093520` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.72 | nowhere | — | 2225 / 220 / 30 | 0.14 / 0.08 | 180 / 1.69 | 0.45 | 0.307 / 0 | 4.95 / 52, 0 / 4 / 0 / 0 / 0 |
| `YM-tour-keys-default-093709` (recorded) | default | **PASS** | 0.09 / 1 / 0.09 | 0.08 / 1.52 | elsewhere 0.09 s | 0.39 | 410 / 160 / 2 | 0.0 / 0.0 | 29 / 0.0 | 0.45 | 0.316 / 0 | off |
| `YM-tour-keys-swing-093905` (recorded) | swing | **PASS** | 0.05 / 1 / 0.05 | 0.05 / 1.55 | elsewhere 0.05 s | 0.06 | 498 / 170 / 6 | 0.0 / 0.0 | 27 / 0.0 | 0.45 | 0.322 / 0 | 6.89 / 30, 0 / 6 / 0 / 0 / 0 |
| `YL-corner-expert-default-094058` (recorded) | default | **PASS** | 0.05 / 1 / 0.05 | 0.05 / 1.59 | at the ruined wall 0.05 s | 0.44 | 278 / 160 / 3 | 0.0 / 0.0 | 21 / 0.0 | 0.45 | 0.369 / 0 | off |
| `YL-corner-expert-swing-094212` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.91 | nowhere | — | 232 / 150 / 0 | 0.0 / 0.0 | 39 / 0.48 | 0.45 | 0.404 / 0 | 1.3 / 29, 0 / 1 / 0 / 0 / 0 |
| `YL-roof-default-094328` (recorded) | default | **PASS** | 0.82 / 2 / 0.7 | 0.83 / 1.16 | under the temple 0.82 s | 0.27 | 527 / 190 / 10 | 0.0 / 0.07 | 32 / 0.17 | 0.45 | 0.302 / 0 | off |
| `YL-roof-swing-094436` (recorded) | swing | **PASS** | 0.67 / 1 / 0.67 | 0.67 / 0.66 | under the temple 0.67 s | 0.12 | 213 / 160 / 0 | 0.0 / 0.0 | 46 / 0.87 | 0.45 | 0.324 / 0 | 3.9 / 50, 0 / 3 / 0 / 3 / 0 |
| `YL-head-keys-default-094543` (recorded) | default | **PASS** | 0.1 / 1 / 0.1 | 0.1 / 1.49 | under the temple 0.1 s | 0.03 | 6184 / 230 / 30 | 0.0 / 0.24 | 180 / 1.63 | 0.45 | 0.309 / 0 | off |
| `YL-head-keys-swing-094724` (recorded) | swing | **PASS** | 0.21 / 1 / 0.21 | 0.22 / 1.25 | under the temple 0.21 s | 0.39 | 2596 / 270 / 42 | 0.08 / 0.32 | 179 / 2.73 | 0.45 | 0.306 / 0 | 7.15 / 30, 0 / 5 / 1 / 0 / 0 |
| `YL-tour-keys-default-094900` (recorded) | default | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.71 | nowhere | — | 465 / 180 / 4 | 0.0 / 0.0 | 29 / 0.0 | 0.45 | 0.325 / 0 | off |
| `YL-tour-keys-swing-095041` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.95 | nowhere | — | 533 / 220 / 22 | 0.0 / 0.0 | 35 / 0.65 | 0.45 | 0.307 / 0 | 4.86 / 29, 0 / 4 / 0 / 0 / 0 |
| `YM-tour-point-default-095229` (recorded) | default | **PASS** | 1.03 / 2 / 0.77 | 1.02 / 0.71 | elsewhere 0.77 s, at the carved head 0.25 s | 0.28 | 6945 / 160 / 9 | 0.0 / 0.23 | 123 / 1.7 | 0.45 | 0.334 / 0 | off |
| `YM-tour-point-swing-095516` (recorded) | swing | **PASS** | 0.33 / 1 / 0.33 | 0.32 / 0.63 | under the temple 0.33 s | 0.03 | 4714 / 150 / 3 | 0.0 / 0.2 | 123 / 3.12 | 0.45 | 0.327 / 0 | 6.0 / 59, 0 / 5 / 0 / 1 / 0 |
| `YM-head-keys-look-default-095758` | default | **PASS** | 8.0 / 14 / 1.35 | 8.02 / 0.09 | at the carved head 2.92 s, under the temple 3.2 s, elsewhere 1.88 s | 0.4 | 5959 / 610 / 302 | 0.22 / 7.33 | (the pointer has the view) | 0.449 | 0.305 / 0 | off |
| `YM-head-keys-look-swing-095949` (recorded) | swing | **PASS** | 4.69 / 13 / 1.2 | 4.72 / 0.05 | at the carved head 1.16 s, under the temple 2.88 s, elsewhere 0.65 s | 0.77 | 5372 / 610 / 288 | 0.58 / 3.71 | (the pointer has the view) | 0.449 | 0.299 / 0 | 0.0 / 0, 0 / 0 / 0 / 0 / 0 |
| `YL-head-keys-look` | default | (not played yet) | | | | | | | | | | |
| `YL-head-keys-look-swing-100145` | swing | **PASS** | 5.37 / 14 / 1.0 | 5.37 / 0.38 | at the carved head 1.73 s, under the temple 2.78 s, elsewhere 0.85 s | 0.23 | 2188 / 570 / 225 | 0.19 / 5.92 | (the pointer has the view) | 0.45 | 0.308 / 0 | 0.0 / 0, 0 / 0 / 0 / 0 / 0 |

Over these 9 pairs with the view left alone: close framing 4.18 s by default, 1.59 s with the swing; the longest spell 0.77 s and 0.67 s; the dolphin's middle off the picture 0.73 s and 0.73 s; stone on the line to it 0.15 s and 0.22 s; frames turning faster than 240 degrees a second 97 and 107; more than 30 degrees round from straight behind 5.1 s and 11.6 s; the eye itself never nearer stone than 0.45 m in either, its near plane never in stone; the swing in use 42.0 s in all, begun 31 times, no direction with room in 1 frames, to the other side 0 times.

**The swing as first built** (`2a715bc9`: round the dolphin and above it only; the copies `lab-2a715bc9-073255` and `moanara-2a715bc9-073323`). These are the plays that showed it did nothing under the roof.

| Matched plays (`2a715bc9`) | Camera | Result | Close framing: the eye under 1.6 m from the dolphin (s) / spells / longest (s) | … by the game's own count (s) / eye nearest the dolphin (m) | Where | After a close spell, until 3 m off again (s, longest) | The picture's turn: most / 99th percentile (°/s) / frames over 240 | Stone on the line to the dolphin (s) / dolphin off the picture (s) | Eye round from straight behind: most (°) / s over 30° | THE EYE ITSELF: least water to stone (m) | Near plane (m) / frames in stone | The swing: s in use / furthest round, up (°) / began / no room (frames) / changed / reversed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `XM-smoke-roof` | default | (not played yet) | | | | | | | | | | |
| `XM-smoke-roof-swing-075723` | swing | **PASS** | 1.45 / 3 / 0.87 | 0.5 / 1.2 | elsewhere 0.32 s, under the temple 1.13 s | 0.23 | 444 / 130 / 1 | 0.0 / 2.2 | 70 / 1.25 | 0.45 | 0.341 / 0 | 4.02 / 60, 0 / 3 / 22 / 0 / 0 |
| `XM-corner-expert-default-082116` (recorded) | default | **PASS** | 0.08 / 1 / 0.08 | 0.07 / 1.56 | at the ruined wall 0.08 s | 0.26 | 248 / 160 / 2 | 0.0 / 0.0 | 21 / 0.0 | 0.45 | 0.326 / 0 | off |
| `XM-corner-expert-swing-082243` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.92 | nowhere | — | 354 / 160 / 6 | 0.0 / 0.0 | 37 / 0.46 | 0.45 | 0.326 / 0 | 1.33 / 30, 0 / 1 / 0 / 0 / 0 |
| `XM-head-keys-default-082411` (recorded) | default | **PASS** | 0.06 / 1 / 0.06 | 0.05 / 1.58 | under the temple 0.06 s | 0.1 | 8134 / 220 / 30 | 0.1 / 0.13 | 179 / 1.42 | 0.45 | 0.309 / 0 | off |
| `XM-head-keys-swing-082600` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.93 | nowhere | — | 2426 / 280 / 50 | 0.15 / 0.14 | 178 / 3.36 | 0.436 | 0.313 / 0 | 7.31 / 30, 0 / 8 / 0 / 0 / 0 |
| `XM-roof-default-082756` (recorded) | default | **PASS** | 0.72 / 3 / 0.36 | 0.73 / 1.3 | elsewhere 0.05 s, under the temple 0.67 s | 0.43 | 288 / 170 / 2 | 0.0 / 0.0 | 26 / 0.0 | 0.45 | 0.355 / 0 | off |
| `XM-roof-swing-082915` (recorded) | swing | **PASS** | 0.8 / 2 / 0.62 | 0.78 / 1.17 | elsewhere 0.18 s, under the temple 0.62 s | 0.23 | 377 / 160 / 4 | 0.0 / 0.57 | 59 / 1.55 | 0.45 | 0.346 / 0 | 4.27 / 60, 0 / 3 / 22 / 0 / 0 |
| `XM-tour-keys-default-083035` (recorded) | default | **PASS** | 0.2 / 2 / 0.13 | 0.2 / 1.31 | under the temple 0.13 s, at the carved head 0.07 s | 0.17 | 493 / 180 / 8 | 0.0 / 0.0 | 32 / 0.07 | 0.45 | 0.318 / 0 | off |
| `XM-tour-keys-swing-083230` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.82 | nowhere | — | 309 / 170 / 6 | 0.0 / 0.0 | 30 / 0.12 | 0.45 | 0.319 / 0 | 4.61 / 29, 0 / 5 / 0 / 0 / 0 |
| `XL-corner-expert-default-083434` (recorded) | default | **SKIP** | 0.33 / 1 / 0.33 | 0.33 / 0.9 | at the ruined wall 0.33 s | 0.23 | 388 / 150 / 3 | 0.0 / 0.0 | 22 / 0.0 | 0.45 | 0.328 / 0 | off |
| `XL-corner-expert-swing-083550` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.95 | nowhere | — | 270 / 160 / 4 | 0.0 / 0.0 | 42 / 0.58 | 0.466 | 0.416 / 0 | 1.4 / 30, 0 / 1 / 0 / 0 / 0 |
| `XL-head-keys-default-083708` (recorded) | default | **PASS** | 0.22 / 1 / 0.22 | 0.22 / 1.05 | under the temple 0.22 s | 0.15 | 2925 / 300 / 73 | 0.36 / 0.4 | 177 / 2.15 | 0.45 | 0.307 / 0 | off |
| `XL-head-keys-swing-083852` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.81 | nowhere | — | 4166 / 220 / 31 | 0.26 / 0.05 | 177 / 2.66 | 0.45 | 0.309 / 0 | 7.52 / 29, 0 / 8 / 0 / 0 / 0 |
| `XL-roof-default-084036` (recorded) | default | **PASS** | 0.59 / 1 / 0.59 | 0.58 / 0.77 | under the temple 0.59 s | 0.11 | 355 / 190 / 9 | 0.0 / 0.0 | 32 / 0.09 | 0.45 | 0.323 / 0 | off |
| `XL-roof-swing-084144` (recorded) | swing | **PASS** | 0.46 / 2 / 0.23 | 0.47 / 1.29 | under the temple 0.46 s | 0.05 | 287 / 160 / 1 | 0.0 / 0.33 | 29 / 0.0 | 0.45 | 0.333 / 0 | 2.73 / 12, 54 / 2 / 22 / 0 / 0 |
| `XL-tour-keys-default-084251` (recorded) | default | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 1.69 | nowhere | — | 412 / 170 / 10 | 0.0 / 0.0 | 27 / 0.0 | 0.45 | 0.317 / 0 | off |
| `XL-tour-keys-swing-084431` (recorded) | swing | **PASS** | 0.0 / 0 / 0.0 | 0.0 / 2.02 | nowhere | — | 249 / 160 / 1 | 0.0 / 0.0 | 30 / 0.0 | 0.45 | 0.326 / 0 | 4.72 / 30, 0 / 5 / 0 / 0 / 0 |
| `XM-tour-point-default-084615` (recorded) | default | **PASS** | 1.28 / 3 / 0.72 | 1.3 / 0.75 | elsewhere 1.11 s, at the carved head 0.17 s | 0.3 | 6621 / 140 / 2 | 0.0 / 0.22 | 123 / 1.68 | 0.45 | 0.335 / 0 | off |
| `XM-tour-point-swing-084850` (recorded) | swing | **PASS** | 0.01 / 1 / 0.01 | 0.02 / 1.59 | elsewhere 0.01 s | 0.09 | 6135 / 140 / 2 | 0.0 / 0.23 | 123 / 1.7 | 0.45 | 0.314 / 0 | 5.01 / 30, 2 / 4 / 0 / 1 / 0 |
| `XM-head-keys-look-default-085124` | default | **PASS** | 5.46 / 14 / 1.02 | 5.45 / 0.24 | at the carved head 2.51 s, under the temple 2.75 s, elsewhere 0.2 s | 0.32 | 4575 / 600 / 274 | 0.31 / 6.34 | (the pointer has the view) | 0.449 | 0.299 / 0 | off |
| `XM-head-keys-look-swing-085310` (recorded) | swing | **PASS** | 5.6 / 11 / 1.05 | 5.6 / 0.08 | at the carved head 2.7 s, under the temple 2.44 s, elsewhere 0.45 s | 0.28 | 2290 / 610 / 262 | 0.19 / 5.64 | (the pointer has the view) | 0.447 | 0.303 / 0 | 0.0 / 0, 0 / 0 / 0 / 0 / 0 |
| `XL-head-keys-look-default-085508` | default | **PASS** | 5.23 / 13 / 1.38 | 5.23 / 0.15 | at the carved head 1.9 s, elsewhere 1.09 s, under the temple 2.23 s | 0.3 | 2173 / 610 / 344 | 0.45 / 6.85 | (the pointer has the view) | 0.45 | 0.297 / 0 | off |
| `XL-head-keys-look-swing-085652` | swing | **PASS** | 10.66 / 23 / 1.24 | 10.67 / 0.13 | at the carved head 2.27 s, under the temple 7.13 s, elsewhere 1.25 s | 0.32 | 2403 / 610 / 361 | 0.24 / 10.31 | (the pointer has the view) | 0.449 | 0.306 / 0 | 0.0 / 0, 0 / 0 / 0 / 0 / 0 |

Over these 9 pairs with the view left alone: close framing 3.48 s by default, 1.27 s with the swing; the longest spell 0.72 s and 0.62 s; the dolphin's middle off the picture 0.75 s and 1.32 s; stone on the line to it 0.46 s and 0.41 s; frames turning faster than 240 degrees a second 139 and 105; more than 30 degrees round from straight behind 5.4 s and 10.4 s; the eye itself never nearer stone than 0.436 m in either, its near plane never in stone; the swing in use 38.9 s in all, begun 37 times, no direction with room in 44 frames, to the other side 0 times.

**Other plays on these copies, the camera as it is** (the routes of queue 1b that had no valid play, the other assists, a body seated in a chair, the surface game):

- `XM-glance-corner-lean-085832` (Moanara): **PASS**: met leg B, its west face at 5.15 m/s at first contact, 44° off the face's normal; swam 2.0 m of path during the press, ending 1.7 m along the face from where it met it (1.77 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.63 m); away in 4.57 s
- `XL-block-column-090032` (original island): **PASS**: held against the column for 7.3 s, first met at 4.38 m/s, 1.53 m from its middle: never inside it (least water to stone 0.06 m), 6 touch(es), 0 correction(s)
- `XM-glance-fast-090127` (Moanara, recorded): **PASS**: met leg A, its north face at 8.99 m/s at first contact, 36° off the face's normal; swam 4.1 m of path during the press, ending 1.2 m along the face from where it met it (8.99 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.68 m); away in 5.23 s
- `XM-corner-full-090259` (Moanara, full): **PASS**: met leg B, its west face at 5.01 m/s at first contact, 46° off the face's normal; swam 5.5 m of path during the press, ending 1.7 m along the face from where it met it (4.38 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 3.07 s
- `XM-corner-standard-090420` (Moanara, standard): **SKIP**: the first stone met was not a face of the wall's corner: 2.13 m from its two legs, at [3.02,-2.7] in the wall's frame (the ruin's other stone; its way out [0.08,0.96,-0.27]): nothing went wrong (never inside it, least water to stone 0.05 m), but this is not the result asked for; play it again
- `XL-verb-regular-090546` (original island, standard): **PASS**: 4 clean leaps of 3.2 to 3.4 m after the trial; every cue within 150 ms; stand to surface 0.8 to 1.4 s
- `XL-tw-tour-090803` (original island): **PASS**: 4 of 4
- `XM-glance-090916` (Moanara): **PASS**: met leg A, its north face at 5.01 m/s at first contact, 44° off the face's normal; swam 16.3 m of path during the press, ending 9.3 m along the face from where it met it (3.82 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `XL-glance-slow-091040` (original island): **PASS**: met leg A, its north face at 3.72 m/s at first contact, 40° off the face's normal; swam 10.0 m of path during the press, ending 4.5 m along the face from where it met it (2.89 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.10 m); away in 0.03 s; through its doorway 1×
- `XM-tour-keys-standard-091152` (Moanara, standard): **PASS**: the tour in 66 s, to 23.2 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-keys-expert-091347` (Moanara, expert): **PASS**: the tour in 65 s, to 23.4 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XL-head-keys-expert-091539` (original island, expert): **PASS**: put at the carved head 3× where the page had it, and each time on to the temple's gate (6.9 s, 5.9 s, 5.7 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XL-tour-keys-expert-091713` (original island, expert): **PASS**: the tour in 65 s, to 19.2 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XL-tour-point-chair-091852` (original island): **PASS**: the tour in 66 s, to 19.9 m (the basin floor is 19.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-tour-point-chair-092059` (Moanara): **PASS**: the tour in 69 s, to 23.8 m (the basin floor is 23.9 m), under the roof, no leg given up; least water to stone 0.05 m, under the body 0.10 m
- `XM-head-point-chair-092322` (Moanara): **PASS**: put at the carved head 3× where the page had it on the original island (moved -2.84 m with this world's head), and each time on to the temple's gate (5.9 s, 5.5 s, 5.4 s), under its roof and out; never inside stone (least water 0.05 m, to the bed 0.10 m); steps not made in a pinch 0, of them backing off 0 (it began to 0×)
- `XM-corner-point-chair-092541` (Moanara): **PASS**: met leg B, its west face at 4.94 m/s at first contact, 49° off the face's normal; swam 3.8 m of path during the press, ending 1.6 m along the face from where it met it (3.42 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.30 m); away in 5 s
- `YM-corner-standard-100336` (Moanara, standard): **SKIP**: the first stone met was not a face of the wall's corner: 2.8 m from its two legs, at [2.36,-3.69] in the wall's frame (the ruin's other stone; its way out [0.02,1,-0.09]): nothing went wrong (never inside it, least water to stone 0.05 m), but this is not the result asked for; play it again
- `YM-corner-standard-try2-100504` (Moanara, standard): **PASS**: met leg B, its west face at 5.31 m/s at first contact, 31° off the face's normal; swam 5.7 m of path during the press, ending 0.4 m along the face from where it met it (4.76 m/s half a second on); never inside it (least water to stone 0.05 m, to the bed 0.30 m); away in 4.47 s

**Pair by pair, the swing as it stands** (seconds with the eye under 1.6 m from the dolphin's middle, by the game's own count, as it is → with the swing): Moanara, the wall's inside corner (Expert): 0.98 s → 0.23 s (the eye nearest the dolphin 1.04 m → 0.44 m; the swing in use 3.08 s, to 30° round); Moanara, the climb held under the roof: 0.65 s → 0.08 s (the eye nearest the dolphin 0.91 m → 1.52 m; the swing in use 3.84 s, to 29° round); Moanara, the carved head and the temple: 0.45 s → 0.0 s (the eye nearest the dolphin 1.15 m → 1.72 m; the swing in use 4.95 s, to 52° round); Moanara, the tour: 0.08 s → 0.05 s (the eye nearest the dolphin 1.52 m → 1.55 m; the swing in use 6.89 s, to 30° round); the original island, the wall's inside corner (Expert): 0.05 s → 0.0 s (the eye nearest the dolphin 1.59 m → 1.91 m; the swing in use 1.3 s, to 29° round); the original island, the climb held under the roof: 0.83 s → 0.67 s (the eye nearest the dolphin 1.16 m → 0.66 m; the swing in use 3.9 s, to 50° round); the original island, the carved head and the temple: 0.1 s → 0.22 s (the eye nearest the dolphin 1.49 m → 1.25 m; the swing in use 7.15 s, to 30° round); the original island, the tour: 0.0 s → 0.0 s (the eye nearest the dolphin 1.71 m → 1.95 m; the swing in use 4.86 s, to 29° round); Moanara, the tour by a waist-up body: 1.02 s → 0.32 s (the eye nearest the dolphin 0.71 m → 0.63 m; the swing in use 6.0 s, to 59° round).

**Pair by pair, the swing as first built:** Moanara, the wall's inside corner (Expert): 0.07 s → 0.0 s (the eye nearest the dolphin 1.56 m → 1.92 m; the swing in use 1.33 s, to 30° round); Moanara, the carved head and the temple: 0.05 s → 0.0 s (the eye nearest the dolphin 1.58 m → 1.93 m; the swing in use 7.31 s, to 30° round); Moanara, the climb held under the roof: 0.73 s → 0.78 s (the eye nearest the dolphin 1.3 m → 1.17 m; the swing in use 4.27 s, to 60° round); Moanara, the tour: 0.2 s → 0.0 s (the eye nearest the dolphin 1.31 m → 1.82 m; the swing in use 4.61 s, to 29° round); the original island, the wall's inside corner (Expert): 0.33 s → 0.0 s (the eye nearest the dolphin 0.9 m → 1.95 m; the swing in use 1.4 s, to 30° round); the original island, the carved head and the temple: 0.22 s → 0.0 s (the eye nearest the dolphin 1.05 m → 1.81 m; the swing in use 7.52 s, to 29° round); the original island, the climb held under the roof: 0.58 s → 0.47 s (the eye nearest the dolphin 0.77 m → 1.29 m; the swing in use 2.73 s, to 12° round); the original island, the tour: 0.0 s → 0.0 s (the eye nearest the dolphin 1.69 m → 2.02 m; the swing in use 4.72 s, to 30° round); Moanara, the tour by a waist-up body: 1.3 s → 0.02 s (the eye nearest the dolphin 0.75 m → 1.59 m; the swing in use 5.01 s, to 30° round).

**With the pointer dragging the view** (the swing adds nothing to the player's own look; 4 plays with the flag, 3 without): a swing in use 0.0, 0.0, 0.0, 0.0 s, begun 0, 0, 0, 0 times. Seconds in against the dolphin: as it is 5.45, 5.23, 8.02; with the flag 5.6, 10.67, 4.72, 5.37: two plays of the same dragged route differ by more than that.


**The game's own figures against the probe's**, in the 61 plays on these copies that have both: the eye itself, least water to stone, agrees to 0.004 m at the worst (the game rounds to a centimetre); seconds in against the dolphin agree to 0.03 s at the worst.

What the page adds to the offline table (11.4), as I read it:

- **Without the pointer the swing takes most of the close framing away, and not evenly.** Over the nine
  pairs on `855f0f3b`: 4.18 s in against the dolphin as it is, 1.59 s with the swing. It is clearest at the
  Moanara corner (0.98 s → 0.23 s), under the Moanara roof (0.65 s → 0.08 s) and in the waist-up body's tour
  (1.02 s → 0.32 s). Under the original island's roof it did little in its play (0.83 s → 0.67 s: it took the
  eye 50 degrees round, and the eye came nearer the dolphin than without it), and at the island's head the
  play with the swing had MORE close framing than the play without (0.10 s → 0.22 s). Two plays of a route
  in the page are not one swim, so a pair that goes the wrong way by a tenth of a second is within what two
  plays differ by; the offline table is the same swim both ways.
- **Lowering the eye is what made the difference under the roof.** The swing as first built, the same
  route in Moanara: 0.73 s → 0.78 s, with no direction that had room in 22 frames. As it stands: 0.65 s →
  0.08 s, one such frame in all nine plays. (The page's table has no column for how far the eye was lowered:
  its rows were written before lowering was. Offline it is 10 and 25 degrees.)
- **Clearance held:** the eye itself 0.45 m from stone at the least in every one of the eighteen plays, its
  near plane never in stone.
- **What it costs, in the page:** a swing in use for 42 s of the nine plays (1.3 to 7.2 s a play, begun 31
  times); the eye more than 30 degrees round from straight behind the dolphin for 11.6 s where it was 5.1 s;
  frames turning faster than 240 degrees a second 107 where they were 97; the dolphin's middle off the
  picture 0.73 s in both; never from one side to the other.
- **With the pointer on the view it does nothing**, in the page as offline: a swing in use 0.0 s and begun 0
  times in all four plays with the flag. The seconds in against the dolphin with the view dragged round
  (4.7 to 10.7 s at the head) are what two plays of that route differ by, flag or no flag.
<!-- /BROWSER 11 -->

### 11.6 What this does not settle

- **Whether the swing is better to play with.** It takes the eye out of the dolphin for three quarters of the
  time it was in it, and it has the eye off to one side for eleven times as long as it saves. No person has looked at it. It is
  off by default.
- **At thirty frames a second at the head** it does about half of what it does elsewhere (2.1 s → 0.57 s
  and 0.87 s → 0.53 s offline).
- **With the pointer the framing is untouched**, by the brief's word; that is where most of the close
  framing is.
- The swing's first tenths of a second are the default's dolly-in: the eased direction starts where the
  straight boom is, which is short. A camera that knew the wall was coming would start sooner; this one does
  not look ahead.
- The figures in 11.3 and 11.4 are a diver's plays, not a person's: a person who stops beside a wall and
  looks about will meet cases these do not have.
- The first play in the page with the framing measured (`XM-smoke-roof-swing-075723`) read 1.45 s of close
  framing where the game itself counted 0.5 s: the probe measured the eye against the diver's last look at
  the dolphin, which is up to a look old, and a dolphin swimming away from its camera read nearer than it
  was. From `b2f8c80e` it measures against the game's own position that frame; every play in 11.5's tables
  is after that, and the two counts agree to 0.03 s.

### 11.7 To play it again

    npx tsx test/arcade/underwater/swing.ts                                  # the 32 checks
    npx tsx test/arcade/underwater/_swing.ts corner keys default 0 60 expert  # one play, measured: <route> <body> <default|swing> <view: 0|1|late> <fps> <assist>
    npx tsx test/arcade/underwater/_swing.ts corner keys swing 0 60 expert --rows
    npx tsx test/arcade/underwater/_swing.ts tour keys swing 0 60 --set=DWELL_S=0.2,T90_S=0.5   # a trial of other figures
    node tools/playtest/play.mjs tidewater --policy=deep-glance-corner --inject --persona=keyboard --capture --flags='assist=expert'                 # in the page, as it is
    node tools/playtest/play.mjs tidewater --policy=deep-glance-corner --inject --persona=keyboard --capture --flags='assist=expert&deepCam=swing'   # … with the swing
    #   by hand: http://127.0.0.1:<port>/?deepCam=swing        with ?deepDebug the toast says the boom, the cut, the eye, the lens and the swing

## 12. Stage B of the 24 December pack: the sea stack, a cold start raced, the bed's steps, the camera kept (2026-12-25)

Lekan's prompt 19 of the pack of 24 December ("Underwater · validate the actual world at speed": K054, K055, K056
to verify; K049 to K053 to keep intact), run as one owner among seven on candidate A (`65368d37`: every owner's tip
of 24 December, the Moanara Isles the default world, `world=legacy` the original island). Sixth sitting, 10:14 EST on.
The game's one change is commit `b23628e2` (`src/dolphin/sim.ts`, the opt-in path only). After it: `a3ab5e8f`,
`03d0311e`, `95a0b431` (checks, routes, diagnoses: nothing of the game). Tests were made in a trial of candidate A
with this branch laid over, on no branch (`49d2ca37`, `/Users/lekan/Dev/tidewater-game/19-underwater-trial-A-20261225`).

### 12.1 The sea stack: a leap through stone (fixed here, by agreement with 08)

Candidate A's one failing check in the default world was 08's `bay/swim.ts`: "held at the sea stack, at the surface,
at the burst's pace": `leastToStoneM -1.07`, `deepestOverlapM 1.2`. Lekan asked that 08 and 19 agree who fixes it.
Both diagnosed it apart and wrote the same thing a minute apart (`REQUESTS.md`, 2026-12-25 10:23 and 10:24); the
agreement is `DECISIONS.md` 2026-12-25 10:31: 19 fixes, 08 tests.

**What it was.** Not the stack. Traced frame by frame (`_stacktrace.ts`): at 10.5 s the dolphin is sliding at 8.3 m/s
up the sloping flank of the stack's main rock at the surface; the layer eases the nose away from stone under it by
pitch; nose up at that pace is 3.2 m/s of climb at the surface, which is the PARENT simulation's breach rule; it
leaps; and a flight is ballistic and asked nothing of stone: it flew through the rock for 1.3 s, 1.2 m over the
water, 0.55 m from the stack's middle. 08's stack is the first solid that stands out of the water in the dolphin's
own depth; `launch()` refused only stone STRAIGHT above. Made on purpose (`_stackleap.ts`: the climb key held at the
burst from 14 m) it happens on the original island too: 44 frames of flight in stone in each world. That world's run
of the check passed only because it stopped looking a tenth of a second before the leap (08's finding).

**The change** (`b23628e2`; with `?deep=off` not a line of it runs; the default replay digest and the 23 golden
signals are unchanged):

- **A flight is not begun where its arc would pass through stone** (`arcMeetsStone`, `flightRefused`; at the surface
  breach, at the end of the verb's launch, at a hop). The arc is walked once with the body's own spheres pointed the
  way the body HEADS (beside stone that is not the way it is carried: my first version used the velocity, and a
  dolphin sliding along the flank nose-in leapt straight up and put its nose 0.27 m into the face at the top), on the
  arc and, coming down, laid flat too. The air asked for round the body grows from none where it leaves the water to
  0.3 m a third of a second on, so a leap AWAY from stone it is touching is still made.
- **Against stone a surface breach is the player's to ask for** (the climb ordered within half a second of a touch).
- **Within half a metre of its resting ceiling the nose is not eased UP along stone under it**: there it is a wall,
  and Full Assist turns the nose along it. Without this the nose stood up to -0.66 rad against the flank in 0.6 s.
- **Found on the way:** a body lifted out of that slope by the push-outs was put back down into it by the surface
  clamp: 0.14 m of its nose inside the rock for half a second at the burst's pace, while `deep.stone` said 0.05 m
  (the figure was read before the clamp). It is now moved out sideways (`pushOutLevel`) and the figure read after.
- `deep.arcRefused` in the state block: flights not begun for this reason (one for as long as it goes on being asked).
- NOT built: stone tested during a flight. With the arc exact there was no frame for it to catch, and a flight bent
  by rock in mid-air is a motion nobody has looked at.

**Measured** (offline, Node: source and synthetic), in the trial:

| | candidate A | with `b23628e2` |
|---|---|---|
| `bay/swim.ts`, the stack at the burst's pace, Moanara | FAIL: -1.07 m, overlap 1.2 m | PASS: 0.05 m, overlap 0.03 m, no leap |
| … the original island | PASS (stopped looking before the leap at 11.30 s) | PASS: 0.05 m, no leap |
| the whole `bay` area, Moanara / original island | 135 and 1 fail / 136 | 136 / 136 |
| the body measured from outside at every frame of that play | in stone 73 frames (the flight) | never: 0.05 m at the least, both paces, both worlds |
| the leap made on purpose, 12 to 20 m, five bearings, both worlds (40 plays) | 44 frames in stone from 14 m | none in the air, none in the water; 35 plays had a leap refused; 24 leaps that cleared the stack were made |
| steps not made at the stack (a shiver) | | 0 in all four plays |
| `underwater`, Moanara / original island | 351 / 386 | 351 / 386 (the same checks); with today's new files 390 / 425 |
| `verb` | | 281 of 281 |

`tools/arcade/check.sh` on this branch alone: all pass (arcade 879 in 30 files at `b23628e2`; golden signals 23 of 23;
29 flags). New checks: `air.ts` (18, on made-up stone: 11 of them fail on the simulation of `21f623fd`) and
`stack.ts` (the real stack, in a tree that has 08: 4 of 4 in each world).

### 12.2 K054: a cold start RACED at the arch, the roof stone and the stack

`coldstart.ts` (12-22) holds the hand-over, the order and the pace at the ruins. What was never done is a race at
08's stone without waiting for `deep.ready`: 08's own routes wait. New: the racer
(`tools/playtest/policies/deep-cold-personas.mjs`: at once, on the burst, Shift held from the first look, never
waits; a miss is a SKIP, a block met is a FAIL) and `coldbay.ts`, which plays it offline in a world whose volumes
are being built WHILE it swims, by the page's own rule (`build.ts`), on a clock that is the work itself, and
measures the body against the TRUE stone (every volume, built or not) at every frame.

| Raced cold (offline; sixty, thirty, twenty frames a second; 1.74 and 7.45 ms a slice: six races each) | Moanara | Original island |
|---|---|---|
| the bridge's middle arch, from 08's start 30 m off it | 6 of 6 through, at 8.99 m/s, 4.1 s after the start | 6 of 6 |
| the roof stone, from 08's start at the head of the colonnade | 6 of 6, at 8.99 m/s | 6 of 6 |
| the sea stack at the surface, from 08's start off it | 6 of 6 met and held | 6 of 6 |
| the roof stone, from the spawn (the dolphin starts facing away) | 6 of 6, 12.1 s after the start | 6 of 6 |
| the arch, from the spawn | 6 of 6, 18.9 s after the start | 4 of 6; 2 SKIP (the racer's own line missed the arch at thirty frames a second, its stone whole) |
| frames with a part of the body inside the TRUE stone | 0 in 30 races | 0 in 30 races |
| the worst case for the building (20 frames a second, the loaded box's cost), the arch from 30 m | 10 m off at 3.4 s with 7 of 70 volumes built, the bridge among them; the nearest structure still unbuilt 13.9 m off | 6 of 73 built, the nearest unbuilt 11.3 m off |
| every volume whole (the slowest race) | 27 s | 28 s |

So the stone a fast player reaches is whole when it is reached, because what is nearest is built first; the whole bay
takes up to 28 s at the loaded box's cost at thirty frames a second, and that does not matter to the race. In the
page: 12.6.

### 12.3 K055: the bed's upright steps, and the head beside stone

**The lift is real and larger than was recorded.** `_lowpass.ts` (new): 2.8 km of low straight passes over the ruins'
field a world, the dive held so that the body skims, every simulation step measured:

| As it is (`a3ab5e8f`) | Moanara, Full | Moanara, Expert | Original island, Full | Original island, Expert |
|---|---|---|---|---|
| cruise: steps lifted over 5 / 10 / 20 cm | 23 / 10 / 5 | 34 / 15 / 1 | 23 / 7 / 2 | 17 / 7 / 1 |
| cruise: the largest lift in one step; rise in one frame | 0.32; 0.36 m | 0.20; 0.24 m | 0.53; 0.58 m | 0.52; 0.57 m |
| burst: steps lifted over 5 / 10 / 20 cm | 30 / 18 / 6 | 30 / 20 / 7 | 31 / 15 / 5 | 26 / 14 / 5 |
| burst: the largest lift in one step; in one frame | 0.55; 0.63 m | 0.54; 0.64 m | 0.35; 0.43 m | 0.54; 0.57 m |

(12-22 recorded 0.30 and 0.37 m: those were the two places its sweep happened to cross.) The bed is a height with
risers in it (terraces of 0.36 to 0.61 m under the nose within 0.6 m of travel at the worst place, x -41, z 144 in
Moanara), straight up is the way out of sand, and the nose's sphere meets the riser whole: the body is lifted the
riser's height in one step. Half a metre in a hundred-and-twentieth of a second is a visible hop of a 2.9 m animal,
about three times a kilometre of flying that low. It is the bed alone: no stone within reach at any of them.

**A refinement was written and is NOT on the branch.** The bed 0.15 s ahead of each part of the body looked at and
the body raised in time (`riseForBed`): cruise 23 lifts over 5 cm → 1 (0.32 → 0.08 m), burst 30 → 6 (0.55 → 0.20 m)
in Moanara. But `route.ts` in Moanara then fails 2 of 51 (the keyboard tour at Expert ends in a leap nobody asked
for), and one burst line ends held at low stone over the bed where the lift used to throw it over. It changes the
path of every low pass, so every tuned route would have to be played again. The patch and its figures are in the
run folder's `candidate/`; whether it is taken up is Lekan's (`LEKAN.md`).

**The head beside stone**, from the body's own figures (`DEEP_SIM.BODY`; the model measured at rest): nose-on, the
front sphere's tip is where the model's beak is (1.20 m): the beak stops 0.05 m from stone, not early. Side-on the
sphere is 0.40 m wide where the melon is 0.28: the head keeps 0.17 m of water. On the slant the beak's tip is
0.45 - 0.40 cos θ from the face when the shoulder stops it: 0.10 m at 30 degrees off the face's normal, 0.17 at 45,
0.25 at 60, 0.35 at 75. That is what cured the carved head (the nose no longer goes where the chest cannot); nothing
is refined. **Not inspected in a picture yet.** The free camera HOLDS the dolphin (`DolphinApp`: with it out the
dolphin only animates), so a moving dolphin cannot simply be watched from the side. `tools/playtest/policies/
deep-profile.mjs` (new, `aaf8fc3d`) steps `?bench` frames, swims the survey's worst lines and the ruined wall by real
keys, and puts the free camera out for each still only; it measures the beak's tip and the front sphere against the
volumes at every frame. It is queued on the box behind the plays of 12.6 and had not run when this was written.

### 12.4 K056: the camera kept; the swing off

Nothing of the camera is changed. **The default camera's path AND the dolphin's own play are the same, position
for position, in 24 of 24 offline plays** at candidate A and at the trial tip (roof, column, tour, corner; the view
left alone and dragged; sixty and thirty frames a second; both worlds). The swing stays off unless `deepCam=swing`.

Compared as the prompt asks (offline, the same swim both ways; "close" is the eye within 1.6 m of the dolphin's
middle; under the temple's roof the climb is held against the underside, which is the dolphin all but still):

| | Default: close (s) at 60 / 30 fps | With the swing |
|---|---|---|
| under the roof, the view left alone, original island | 0.33 / 0.63 | 0 / 0.63 |
| … Moanara | 0.83 / 1.07 | 0.03 / 0.50 |
| under the roof, the view dragged, original island | 1.38 / 0.37 | the same (it does nothing under the pointer) |
| … Moanara | 1.65 / 2.23 | the same |
| held against a column, the view left alone, both worlds | 0 / 0 | 0 / 0 |
| … the view dragged, original island / Moanara | 0 and 0.33 / 1.47 and 0.50 | the same |
| the eye itself to stone; the near plane | 0.45 m at the least; never in stone (0.30 m) | the same |

New to what 12-23 knew: **at thirty frames a second the swing does less under the roof** (nothing on the original
island, half in Moanara). `evidence/camera/` in the run folder.

### 12.5 Turns in a column gap; a column met at the burst

`gap.ts` (new, by real keys, every frame measured from outside): the slalom down a row of the colonnade (in through
one gap, the next steered for the moment its middle is reached) at the cruise: every gap, Full and Expert, 12 s on
the original island (three gaps of 5 m), 11 and 25 s in Moanara (two gaps); on the burst at least two gaps a row
(a turn of more than a right angle at nine metres a second is wider than a gap; in Full Assist the assist's own
turn along a column fights the hand: 69 s for two gaps in Moanara). A column met head on at 8.99 m/s (1.6 m from its
middle, the first stone touched), slid round, ten metres off within 1.5 s. Never inside stone (0.05 m); no step
refused in any. 7 of 7 in each world.

### 12.6 In the browser
<!-- BROWSER 12 -->
The box, Chrome, WebGPU on the AMD card, no camera, no save, the default interface (07's Astra frame). Every figure
below is the page's own state read by a script that plays (synthetic); no person has played any of it.

**Two builds, the same game code** (`b23628e2`'s): queue 3 (`d19b-…`) played the lab-area copy `e61be356f64c12e1`
(candidate A + `a3ab5e8f`), verified file for file by the harness before each play (1,091 served files); queue 4
(`d19c-…`) plays a trial made on the box, `trials/19-underwater-trial-A-0385ac35-20261225` (`59b11db8` = candidate A +
`0385ac35`: the routes mended as below, nothing of the game).

**The slots.** In the morning the box gave this lane one play in two and a half hours (the two slots were held
back-to-back by other owners' batches; one play of mine gave up after the lock's own sixty minutes). From 13:40 the
queue was served a play every three to fifteen minutes and finished by itself while nobody was looking.

**K054: a cold start raced in the page** (by keys, at once, Shift held from the first look, never waiting for
`deep.ready`; "built" is volumes of this world's 70 or 73 at that moment; frames a second are the game's own meter on
a shared box, the least and the mean while it raced):

| Play | World, from | Result |
|---|---|---|
| `d19b-M-cold-arch-start-01` (filmed) | Moanara, 08's start 30 m off the bridge | **PASS**: the middle arch threaded 6.73 s after the start at 8.99 m/s; 2 of 70 built at the first look, 13 of 70 when it was 10 m off, the bridge among them; never at a block (nearest structure with no volume 17.6 m); water to stone 0.07 m; 2 / 15 frames a second |
| `d19b-L-cold-arch-start-01` (filmed) | original island, the same start | **PASS**: threaded 4.13 s after the start at 8.99 m/s; 1 of 73 built at the first look, 7 of 73 when 10 m off, 12 inside the opening; nearest unbuilt structure 12.4 m; 0.08 m; 3 / 14 |
| `d19b-M-cold-slab-start-01` (filmed) | Moanara, 08's start at the head of the colonnade | **PASS**: under the roof stone 5.87 s after the start at 8.99 m/s; 1 of 70 at the first look, 23 of 70 when 30 m off; nearest unbuilt 24 m; 0.05 m; 5 / 16 |
| `d19b-L-cold-slab-start-01` | original island, the same start | **not played**: it waited sixty minutes for a slot and the lock gave up. Played again as `d19c-L-cold-slab-start-02` (below) |
| `d19b-M-cold-stack-start-01` (filmed) | Moanara, 08's start off the stack | **PASS**: the stack met 5.03 s after the start at 8.99 m/s and held 8.5 s; **no leap, none asked**; 3 of 70 at the first look, 19 of 70 at the touch; 0.05 m; 21 touches, deepest overlap before a correction 0.03 m; 2 / 20 |
| `d19b-L-cold-stack-start-01` (filmed) | original island, the same start | **PASS**: met 5.07 s after the start at 9 m/s and held; no leap; 2 of 73 at the first look; 0.05 m; 2 / 20 |
| `d19b-M-cold-slab-01` | Moanara, the spawn (facing away) | **PASS**: under the roof stone 13.27 s after the start at 8.99 m/s; 3 of 70 at the first look, 50 of 70 when 30 m off; every volume whole at 15.9 s; 0.05 m; 2 / 19 |
| `d19b-L-cold-arch-01` | original island, the spawn | **PASS**: the arch threaded 22.2 s after the start at 8.99 m/s; 4 of 73 at the first look; every volume whole at 14.5 s, before it was 30 m off; 0.35 m; 2 / 24 |

Seven raced, seven pass, in both worlds; the game's own meter read 14 to 24 frames a second on average and fell to
between 2 and 5 at its least in every one, so the low frame rate asked for is what the box gave. In none was the dolphin at or
within 5 m of a structure whose volume was not yet built. The wall at the burst and the cold race on a page slowed
on purpose were put behind the body tours (queue 6: `d19c-L-block-wall-fast-01`, `d19c-M-cold-arch-start-slow-01`).

**K049 to K053, K056 in the page** (queue 3):

| Play | World, hand | Result |
|---|---|---|
| `d19b-M-tour-keys-01` | Moanara, keys | **PASS**: the whole tour in 65 s, to 23.4 m (the basin floor is 23.9 m), a level pass and a pause on the floor, under the roof, round the temple, past the wall, up; no leg given up; water to stone 0.05 m, under the body 0.10 m; 12 touches; no leap; the eye itself never under 0.45 m from stone in 1,650 frames; never in against the dolphin |
| `d19b-L-head-keys-01` | original island, keys | **PASS**: put at the carved head three times where the page once held it, each time on to the temple's gate (5.4, 6.5, 5.5 s), under the roof and out; no step refused; 0.05 m, to the bed 0.10 m |
| `d19b-M-head-keys-look-01` | Moanara, keys, **the pointer dragging the view** (13.1 turns, 1,971 drags) | **PASS**: the same three times (5.5, 8.2, 5.4 s); no step refused; the eye itself never nearer stone than 0.447 m in 1,593 frames, its near plane 0.31 m; close framing 8.1 s of 66 (it is the pointer's: Lekan's word of 12-23 stands) |
| `d19b-M-glance-fast-01` | Moanara, keys | **PASS**: the ruined wall's north face met at 7.51 m/s at first contact (8.99 a third of a second before), 43 degrees off its normal; slid 11.9 m along it, 8.66 m/s half a second on; never inside (0.05 m); away in 0.03 s; through its doorway afterwards |
| `d19b-M-block-roof-01` (filmed) | Moanara, keys, the climb held under the temple's roof | **PASS**: never higher than 2.6 m over the floor (the underside is 4.7 m); 0.03 m of water to stone at the least; 13 touches; 210 steps not made while it pressed up against the underside (two back-offs); the eye 0.45 m; close framing 2.16 s (0.51 s of it under the temple) |
| `d19b-M-block-bed-01` | Moanara, keys, the dive held to the bed over open sand and held on | **PASS**: down to 15.1 m and stopped by the bed: 0.10 m of water under the body at the least, held 6.1 s, no touch of stone, no leap, never still against it (played after a 52 minute wait for a slot) |
| `d19b-M-block-roof-swing-01` (filmed) | the same with `?deepCam=swing` (the experiment; **off by default**) | **PASS**: never higher than 3.0 m; 0.05 m; close framing 0.32 s, none under the temple; the eye up to 69 degrees round from behind, 0.92 s over 30 degrees (default: 20 degrees, 0 s) |
| `d19b-M-corner-expert-01` | Moanara, keys, Expert | **SKIP**: it met the corner's east face square along it (90 degrees off the normal: not an oblique meeting), away in 0.03 s, nothing refused. Not the test asked for; played again as `d19c-M-corner-expert-02` |
| `d19b-L-tour-lean-01`, `d19b-L-tour-point-01`, `d19b-M-tour-point-chair-01` | a standing body; a waist-up body's one arm; a body seated in a chair | **NOT A RESULT (the route's verdict says FAIL): the interface paused the game under the body before the tour began.** See the next paragraph. Played again as `d19c-…-02` |

**What stopped the three body tours: both arms up is the interface's pause, and the sea trial asks for the arms.**
In each the page's own record has a menu card over the bay from the moment the sea trial ended (27.7, 28.0, 29.0 s) to
the time limit 200 s later, the dolphin gliding to rest at the surface, the body leaning and kicking into a shut
gate (14 kicks counted of about 248 made; "autopilot" 89 % of the play; deepest 1.9 to 2.1 m). The cause is in
candidate A's source: under Astra's frame both arms raised and held for 1.1 s pauses the game
(`src/arcade/ui/astra-ui/game.ts`, `hold`; `host.ts`: "both arms raised and held … the pause"), the only exception
being a craft on offer; the sea trial's last two steps are "Now up, arms high, as fast as you can!" (a seated or
waist-up body) and "Both arms up, then down" (`src/arcade/verb/calibration.ts`); my diver held its arms up 1.3 s
there, as it has since 12-20, when no interface paused on it. So this was the route, not the water: nothing of 19's
ran. **But it is a seam a person would meet**: a new player who answers "Both arms up, then down" by holding them up
a second ends the trial in "Paused", in the air of the trial's own leap, and gets out by holding them up again or by
a key. It is written to 01, 07 and 10 (`REQUESTS.md`, 2026-12-25) and to Lekan; it is not 19's to change. The diver
now has its arms up for 0.7 s there (a seated body only lowers them), resumes by the same gesture if it is paused all
the same, and says so; a route that ends under the menu is a SKIP, not a collision result (`4fa7f37b`).

**The films show no bay.** Every captured play of queue 3 is the interface (the dial, the place card, the kick count)
over a black picture: looked at, `d19b-M-block-roof-01` and `d19b-L-cold-stack-start-01` (`evidence/page/`). Under
Astra the bay is the frame's own scene drawn from the game's canvas, which the box never presents (04 and 09 say the
same: `REQUESTS.md` 11:52, `DECISIONS.md` 11:36). No picture is cited from them. From `0385ac35` my routes give Astra
the harness's frame mirror in a captured run, as 08's, 04's and 02's do.

<!-- QUEUE4 12 -->
**Queue 4** (`d19c-…`; the box trial `19-underwater-trial-A-0385ac35-20261225`; one at a time, thirty seconds between
two; the served bytes are the same as queue 3's, `1c0b2d6f9ac42e11`). The diver's arms are up for 0.7 s in the sea
trial's last step:

| Play | World, hand | Result |
|---|---|---|
| `d19c-L-tour-lean-02` | original island, **a standing body** (leans to dive, climb and turn; kicks to swim) | **PASS**: the standing start, the sea trial, then the whole tour in 72 s, to 20.0 m (the basin floor is 19.9 m), a level pass and a pause on the floor, under the roof, round the temple, past the wall, up; no leg given up; 0.05 m to stone, 0.10 m under the body; 30 touches, no step refused; one leap (the trial's own); the eye itself 0.45 m in 2,671 frames; **not paused** (the body's play taken for 98 % of the run; it was 10 % in `-01`) |
| `d19c-M-tour-point-chair-02` | Moanara, **a body seated in a chair** (folds to dive, one arm held out to dive deeper) | **PASS**: the tour in 80 s, to 23.7 m (the floor is 23.9 m), under the roof, no leg given up; 0.05 m, 0.10 m; 38 touches, no step refused; the eye 0.45 m in 2,759 frames; not paused |
<!-- QUEUE4 ROWS -->

So the three "FAIL"s of queue 3 were the pause and nothing else: the same routes, the same served game, the arms
down sooner, and the tours are swum. Still to play when this was written: the Moanara Expert corner, the waist-up
body's tour, the cold race at the roof stone on the original island (filmed), then queue 5 (the profile pictures; the
roof and the dragged tour on the original island) and queue 6 (the wall at the burst; the slow-page cold race). The
run folder's `REPORT.md` and `STATUS/19-underwater.md` carry what came in later.
<!-- /QUEUE4 12 -->

**08's re-test of `b23628e2` in the page** (08's plays, not mine: `REQUESTS.md` 2026-12-25 12:09; a trial of candidate A
with `b23628e2` and `game/08-bay`; the keyboard persona; each waited for the stone to be whole):

| Play (08's) | World, pace | Result |
|---|---|---|
| `bay08b-A19-block-stack-moanara-01` | default, ordinary | PASS: held 12.6 s; least water to stone 0.05 m; no leap |
| `bay08b-A19-block-stack-fast-moanara-01` | default, the burst | PASS by the simulation's figure (0.05 m); one leap, asked for by the swimmer's own climb after the stone sent it down the flank; that flight was not measured from outside (08 queued it again with the measure) |
| `bay08b-A19-block-stack-legacy-01` | original island, ordinary | PASS: 0.05 m; no leap |
| `bay08b-A19-block-stack-fast-legacy-01` | original island, the burst | PASS: 0.05 m, measured against the volumes at every look (565); no leap asked, none refused |

08 also ran its own checks on that trial offline: `bay/swim.ts` 61 of 61 in each world; its frame probes and 24 leaps made
on purpose: no frame in stone; and its checks as extended today FAIL in both worlds with candidate A's `sim.ts` put back.
<!-- /BROWSER 12 -->

### 12.7 What this does not settle

- **Nothing of today's change has been seen by a person.** In the page: 12.6, a script's play.
- **A body's tour in the page on this candidate is not shown** until queue 4's plays are in: the three of queue 3
  were under the interface's pause (12.6). The offline suite passes for the standing and the waist-up body.
- **No film of the day shows the bay** (12.6): nothing of 12.6 is a picture anybody could judge.
- **The sea trial's arms and the interface's pause** (12.6) are not 19's and are as they were.
- **A cold start's stack:** until its volume is built nothing of the stack is solid above 2.5 m under (08's choice,
  9.8), so a leap in the first seconds of a page that began beside it would not be refused. It is built first when
  the swimmer is near (whole before the dolphin was within 10 m in every race).
- **The bed's lift** (12.3) stands as it was.
- **Full Assist on the burst among columns** is slow to come round (12.5): the assist and the hand. Not changed.
- The slalom, the column and the stack were played by keys. The standing, waist-up and seated bodies are in the
  tours, the oblique meetings and the corner (sections 8 to 11; in the page today as far as 12.6 says).
- The limits of 9.8, 10.8 and 11.6 stand.

### 12.8 To play it again

    npx tsx test/arcade/underwater/air.ts                       # a flight and stone, on made-up stone (18)
    npx tsx test/arcade/underwater/gap.ts                       # turns in a column gap; a column at the burst (7)
    # in a tree that has 08 (a candidate, a trial merge):
    npx tsx test/arcade/underwater/stack.ts                     # the real stack (4);  TW_WORLD=legacy for the original island
    npx tsx test/arcade/underwater/coldbay.ts                   # a cold start raced (10);  coldbay.ts arch bridge 30 7.45 --trace  one race
    npx tsx test/arcade/underwater/_stacktrace.ts fast 6 9.5 12.2     # 08's stack case, frame by frame
    npx tsx test/arcade/underwater/_stackleap.ts 14 270 S              # the leap made on purpose: <metres> <bearing> <S|none>
    npx tsx test/arcade/underwater/_lowpass.ts full --profile          # the bed's lifts in low passes
    node tools/playtest/play.mjs tidewater --policy=deep-cold-arch-start --inject --persona=keyboard    # in the page; also -slab-start, -stack-start, -arch, -slab, -stack, …-start-slow
    node tools/playtest/policies/deep-profile.mjs --out=<new folder>   # the profile pictures (one browser, one play slot; on the box through COORDINATION/box-trial.sh play)
