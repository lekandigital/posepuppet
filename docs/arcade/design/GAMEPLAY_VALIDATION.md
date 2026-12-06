# Gameplay validation: how we will know whether the game does what it is meant to

Written by Claude Fable 5.2 on 2026-12-05. Four kinds of evidence, kept apart in every report so that one is never mistaken for another.

| Level | What it can establish | What it cannot | Who |
|---|---|---|---|
| **1. Mechanical correctness** | The rules do what they say: detectors count, physics is stable, state persists, nothing regresses | Whether it is any good | Unit and simulation tests |
| **2. Automated play** | A body of a given skill can do the thing through the real input chain, how long it takes, where it gets stuck, how a whole outing is paced | How it feels; whether a real body moves like the synthetic one | The playtest harness |
| **3. Looked-at quality** | The moment is on screen, legible and beautiful; the interface reads; nothing clips or flickers | Sound (agents cannot hear); motion comfort | The agent, studying frames and clips it captured |
| **4. Human experience** | Fun, effort, comfort, confusion, wanting to return | — | You once, in one pass; then a few other people |

**Rule for every implementation prompt:** state results under these four headings. Never write "feels good", "is fun" or "is satisfying" on the strength of levels 1 to 3. Write what was measured and what a person still has to judge.

## Level 1: mechanical correctness

Already in the repository, to be kept green by everyone:
- `npx tsc --noEmit`, `npx tsx test/unit.ts`, `test/controls.ts`, `test/arcade.ts` in `apps/tidewater-dolphin` (274 checks on Nov 17).
- `node tools/playtest/tests/golden-signals.mjs`: 23 body-signal streams byte-identical with every new option off. This is what protects Tiny Skies and the live site's input.
- `node tools/playtest/tests/kick-v2.mjs`.
- The swim simulation's replay digest with new options off.

To be added by the prompts that own each system: surge and burst logic, calibration and par, the director's composition rules (rest ≥ event, peak placement, no hard leg events in a row), progress migration from version 1 to 2 with no loss, the weekly tide's absorbed week, the daily seed's determinism, mark thresholds.

## Level 2: automated play

### Personas

The harness's closed-loop player gains a small set of bodies. Each is a set of limits on the synthetic performer plus a decision style. They exist so that every feature is played by more than one kind of person.

| Persona | Body | Behaviour | Used to show |
|---|---|---|---|
| **Newcomer** | Shallow kicks (60% of the reference), slow uneven cadence, shallow slow squats, starts leaning | Follows Luma and on-screen cues only; hesitates 1–2 s | First breach under 90 s; nothing requires skill to finish |
| **Regular** | Reference form; steady 1.2 a second | Follows the current, accepts every event | The standard outing's pacing and totals |
| **Chaser** | Full depth, fast clean stands, good timing | Chains, porpoises, goes for marks | The skill ceiling exists and is reachable |
| **Lazy** | Half-depth everything | Does the least that registers | Lazy movement earns little (at most ripple, under 1.5 m) |
| **Seated** | Waist-up landmarks only; arms and trunk | Uses the seated mappings | The whole game is playable and markable seated |
| **Tired** | Regular for five minutes, then cadence and depth fall by a third | Declines some events | Declining is graceful; the outing still ends well |
| **Erratic** | Tracking drop-outs, steps out of frame, leans at the standing start | — | Recovery from mistakes and tracking loss |

Personas are generated bodies, not people. Their value is comparison: Lazy against Regular against Chaser on the same event.

### Scenarios

| Scenario | What runs | What is checked |
|---|---|---|
| **First five minutes** | Newcomer from a fresh profile | Time to upright, to first counted kick, to first tier, to first breach; no dead time over 10 s; no keyboard needed |
| **Standard outing** | Regular through a 10-minute current on three different daily seeds | Segment timings against the template; each rest ≥ its event; peak placed at 60–80%; finish reached; ending card shown; active minutes reported |
| **Dip and voyage** | Regular | The 4 and 18 minute shapes |
| **Skill spread** | Lazy, Regular, Chaser on each event | The number rises with form; Lazy cannot earn spring tide; Chaser can |
| **Body hand-over** | Regular: swim to the float, board the scull, row an event, return, board the seaplane, fly a lap, land | Boarding prompts are the right craft each time (the Dec 5 regression); no camera clipping through hulls |
| **Decline and wander** | Tired and Erratic | The current waits; nothing breaks; Finish works anywhere |
| **Week** | Seven simulated days with a fake clock | Tide kept; lighthouse lit at 75; chapter opens after a kept week; an absorbed week; welcome back after six days |
| **Seated outing** | Seated | Completes with marks |
| **Soak** | Regular for 30 minutes, not captured (a contact frame every half minute is enough) | No memory growth, no frame-time creep, no audio node leak |

### What automated play measures, question by question

| The question | The measurement | A warning sign |
|---|---|---|
| Are controls responsive? | Time from the body's move to the first cue and to the world's answer, per verb | Cue over 150 ms; dive over 0.6 s; burst to surface over 1.5 s |
| Do actions have understandable effects? | For each scripted move, did the expected response and only that occur | A move with no visible or audible answer |
| Does progression work? | State after the Week scenario | Anything lost, double-counted or unlocked out of order |
| Are goals clear? | Can Newcomer, using only what is on screen and Luma, start and finish each event | Needs a hint the screen does not give |
| Can the player recover? | Erratic's outcomes; flat entries; grounding; leaving the bay | Stuck states; a spiral into the sand; a lost craft |
| Is the outing paced? | Segment durations; share of time in each effort band (from cadence and squat rate against calibration) | Two hard events adjacent; a peak after 80%; a rest shorter than its event |
| Is there variety? | Distinct events, places, bodies and conditions across seven daily seeds | The same three events every day |
| Is difficulty reasonable? | Marks earned by each persona | Newcomer finishes nothing; Chaser maxes everything at once |
| Do activities connect? | The hand-over scenario | A menu, a reload, a wrong prompt |
| Does the world support the play? | Each event has depth, room and a finish in view; frame rate along every route | A breach line over shallows; a route through a 40 fps patch |

Every run records machine load, free memory, swap in use and free disk; a run flagged as taken under load or memory pressure is repeated before its numbers are used. Only two game runs happen at a time on the machine (the play slots in `SHARED_CONTRACT.md`), and **performance numbers come from runs that are alone and not being captured**: recording the screen costs frames and disk (about 5 MB a second while it records), so a captured run is for looking at, not for timing.

## Level 3: looked-at quality

Agents must look. For each feature, the owning prompt captures contact sheets and short clips and judges them against a written checklist before calling the feature done. (Contact sheets and reports go in the prompt's Context Dumps folder; clips beyond the first few go to the store on the box, as `SHARED_CONTRACT.md` section 3 sets out.)

- **The moment is on screen.** For the breach: the dolphin, the surface breaking, the height and the island in one frame. For the plunge: the bird, the water, the shoal.
- **Legible at a distance.** A frame scaled to 480 px wide still shows what to do and what happened (a stand-in for three metres away).
- **Nothing is broken:** no clipping through hulls or the float, no water inside a boat, no flicker, no popping, no missing texture, no interface over the action.
- **It still looks like Tidewater.** Side by side with the pristine build (`?original` on port 5189) from the same camera: the ocean, light and shore are unchanged where nothing was meant to change.
- **Light and dark**, and Safari, for every interface surface.
- **The clip test:** would the best five seconds, with no caption, tell a stranger what this is?

The agent writes what it saw, including what looked wrong and was left.

## Level 4: human experience

### Your one pass

`HUMAN_TEST_PLAN.md` is the checklist. It is built so that you test once, after integration, in about ninety minutes, with a real camera, in Chrome and Safari, standing and seated, and record the session. What only you can settle:

1. Does a real kick register, and does the rhythm feel like yours?
2. Is the squat and stand a pleasure the twentieth time? How do your knees and thighs feel after ten minutes?
3. Does the half-second before the dive feel late, with the cue?
4. Is the breach thrilling? Is a flat entry funny?
5. Is the sound right? (No agent has heard any of it.)
6. Does the current feel like a guide or a leash?
7. Was ten minutes light, some, or hard? Good or not?
8. Do you want to go again?

The prompt after your pass (`11 After the Swim`) turns your recordings into real tapes for the detectors and your notes into fixes.

### Then a few other people

A small test, planned now and run only when you choose. Five to eight people who have not seen it, each alone, on their own laptop if possible. No coaching.

| Stage | What they do | What is recorded |
|---|---|---|
| Day 1 | Open a link; play as long as they like | Time to first successful move; whether they reach the ending; whether they start again unprompted; where they are confused; minutes played |
| After | Five questions | Enjoyment (1–5); effort (Borg 6–20 or the game's own five words); any discomfort and where; what they thought the game wanted; whether they would play tomorrow |
| Days 2–14 | Nothing is asked of them | Whether they return, how often, for how long (from the local progress file, shared by them at the end) |
| Day 14 | A ten-minute talk | Why they did or did not come back; what they would show a friend |

What would count as a good sign, stated as thresholds to compare against and not as predictions: most people breach within two minutes without help; most finish the first current; at least half start a second outing or say they want to; nobody reports knee or back pain; at least a third come back unprompted in the second week. With eight people these are signals, not statistics.

Privacy for any such test: the camera picture never leaves the browser; only the progress file and their own words are collected, with consent.

## The iteration loop every gameplay prompt must run

1. Build the smallest version that can be played.
2. Play it with at least three personas. Capture.
3. Look at the frames and the numbers. Write down the weakest thing.
4. Fix that. Play again. Compare with the last run.
5. Repeat until the mechanical targets are met and the looked-at checklist passes, or until three rounds bring no improvement, in which case say so and say what a person should try.
6. Record: what was built, what each level of evidence shows, what is left for a person.

A feature is **done** when levels 1 to 3 pass and its line in the human test plan is written. It is **proven** only at level 4.
