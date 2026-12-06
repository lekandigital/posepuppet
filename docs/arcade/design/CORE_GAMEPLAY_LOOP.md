# The core gameplay loop: surge and breach, second by second

Written by Claude Fable 5.2 on 2026-12-05. This is the specification for the main verb, the session around it and the reasons to play again. Numbers are **starting values**: the agent building each part is expected to tune them by playing, and to change one if the evidence says so, recording why. Three things are fixed and marked so.

Read `GAME_DESIGN.md` first for the whole picture.

## 1. The three loops

| Loop | Length | What the player is doing | What makes them want the next one |
|---|---|---|---|
| **The move** | 20–40 s | Rhythm, dive, burst, air, entry, glide | "Higher. Cleaner. One more in the chain." |
| **The outing** | 4, 10 or 18 min | Following the current through events to a peak and a calm finish | The ending, the next page of the log |
| **The week** | 3–5 outings | Keeping the tide, earning marks, meeting what is new | The lighthouse, a rival, the next body |

The move is where the game is won or lost. If one cycle is not a pleasure, nothing above it matters.

## 2. Calibration: every number is relative to this player

**Fixed:** nothing in the verb is measured in absolute body units. Everything is a fraction of the player's own range.

A sixty-second "sea trial" runs inside the first outing, led by Luma, with no screens:

| Captured | How | Used for |
|---|---|---|
| Upright | The existing standing start | Lean and crouch zero |
| Lean range | "Follow me round": two wide turns | Steering sensitivity |
| Kick depth and comfortable cadence | "Swim with me" for 15 s; median amplitude and rate of counted kicks | Surge gain, the target band, Luma's pace |
| Squat depth | "Down we go": two unhurried squats; the deeper `crouch` reached | Dive and coil thresholds |
| Standing speed | The same two squats; peak rate of un-crouching | Burst power scale |
| Arm reach and raise | "Up!" once | The reach bonus, boarding, flap span |
| Framing | Which landmarks stay visible | Full body, waist up or seated |

Stored with the progress document; re-estimated slowly from play (a moving 80th percentile over recent outings) so the game grows with the player and never demands a depth they cannot reach. A player can redo it from the gear sheet. Seated players are calibrated seated.

## 3. The move, phase by phase

### 3.1 Rhythm builds the surge

- The surge `S` runs from 0 to 3. Tiers: **ripple** at 1, **swell** at 2, **surge** at 3.
- Each kick the detector counts adds to `S` in proportion to its quality `q` in 0..1:
  - **Depth:** amplitude ÷ calibrated kick depth, capped at 1. Below half depth a kick is worth almost nothing. This is the rule that makes lazy movement worthless.
  - **Steadiness:** 1 when the interval since the last kick is within 20% of the one before; falling to 0.4 at 50% off.
  - **Band:** 1 inside the target cadence band (the player's comfortable cadence ±25%, shifted up during sprint events), falling outside it.
- Gain per kick: about 0.18 × `q` below tier 1, 0.13 × `q` between 1 and 2, 0.10 × `q` between 2 and 3. At 1.2 kicks a second with good form that is roughly 5 s to ripple, 12 s to swell, 20 s to surge. A full charge should feel earned, not given.
- When the rhythm stops `S` holds for 1.5 s and then falls about 0.5 per second. A dive holds it.
- What the surge does in the water: raises cruising speed tier by tier (about 5, 6.5, 8, 9 m/s; the swim simulation's own cruise and burst limits are 5 and 9), and sets the force of the next burst.
- What the player perceives at each tier-up, all three together: a rising chime, the dolphin's trail changing colour and length, a new layer of music. At swell, the pod closes in alongside.

### 3.2 The dive winds the coil

- A squat past about 35% of the player's calibrated depth pitches the dolphin down and sinks it. This exists today (`crouch` drives `depthTrim`) and falls at about 3.3 m/s.
- While squatting the **coil** `C` fills from 0 to 1 over about 1.2 s, faster for a deeper squat. Nothing is gained after about 3 s: the game never pays for a long painful hold here.
- **Fixed: the cue is immediate.** Within 150 ms of the squat starting (from the raw `crouch` axis crossing a low threshold, before the game acts on it) the sound closes in and a ring appears. Today's probe measured 0.48 s before the dolphin visibly sinks; without an instant cue the move will feel late.
- The game needs depth below. In shallow water the coil fills but the cue says so and the current leads to deeper water, as Breach does today.

### 3.3 The burst releases it

- **New signal:** the speed at which `crouch` falls. A burst is `crouch` dropping from a coiled squat to nearly upright within about 0.6 s. Its power `p` is the peak un-crouch rate ÷ the player's calibrated standing speed, clamped to 0.5–1.2. The existing `tallness` axis is **not** used: a calibrated standing player cannot get taller (measured today).
- Optional **reach:** both arms thrown up at the burst adds about 10%. It is also what the waist-up and seated framings use in place of the stand.
- **New physics path**, as an additive option on the swim simulation in the manner of `setKickModel`, leaving the default replay digest unchanged: on a burst the dolphin turns upward and is given a launch speed

  `v = v_max × tierFactor(S) × C × p`, with `tierFactor` about 0.35, 0.55, 0.75, 1.0 for tiers 0 to 3.

  Leaving the water it is ballistic, as now. Target apex heights: about 0.8 m with no surge (a hop), 2 m at ripple, 3.5 m at swell, 5 to 6 m at a perfect surge. Bottlenose dolphins do leap several metres clear; the agent should check a source and cap the top at something a real animal does.
- **Turn-around:** the surface should break about 1.0 to 1.4 s after the stand from a dive of 3 to 5 m. Today it is 2.6 s and the dolphin keeps sinking for a second first.
- **Swell timing** (mastery, not taught at first): leaving the water on a rising swell adds up to 10%.
- With the surge spent, `S` drops by one tier's worth on a clean entry and to zero on a flat one.

### 3.4 Air

- Height counts up in metres, large, in the world near the dolphin, not in a panel.
- A lean spins the dolphin about its long axis. Each full turn is a **spin**; it multiplies the air score a little and makes a clean entry harder.
- At the top: about 0.3 s of near-silence and, if it tests well, a slight slowing of time. Then the fall.
- The camera has cut to a low waterline view to one side so the leap crosses the frame with the island behind. It returns to the chase view after entry. The horizon stays level.

### 3.5 Entry

- **Clean:** the dolphin's nose is within about 25° of its line of fall, and the player is standing tall and still (not crouched, not mid-lean). A small sound, a ring of bubbles, the chain counter rises.
- **Flat:** anything else. A loud slap, a wall of spray, the surge gone. It should be funny. It costs nothing but the chain.
- Full assist makes entries clean unless the player is leaning hard.

### 3.6 Glide

Five to ten seconds of coasting on the momentum of the entry. This is the recovery, and it is where the bay is seen. The game asks nothing.

### 3.7 Chains and flow

- A breach begun within about 8 s of a clean entry continues the **chain**. **Flow** is the chain length; air scored in a chain is multiplied by 1 + 0.25 per link after the first.
- A chain of three is a **run**. The breach-line event is built from runs.
- A chain needs rhythm between leaps to rebuild the surge, so a long chain is a sustained interval that the player chose to take on.

### 3.8 Porpoising

- At ripple or above, a quick shallow squat-and-stand (about a third of calibrated depth, about one a second) makes the dolphin skip in low arcs. Each clean skip adds speed above the swimming cap, as real dolphins travel faster by leaving the water.
- It is the fastest way down a passage and the technique that separates rival ghosts. It is also continuous shallow leg work, which is the kindest form of the exercise.

### 3.9 What each framing does

| Phase | Full body | Waist up, standing or seated |
|---|---|---|
| Rhythm | Torso ripple or knee dips | Torso ripple; seated marching if the knees are in view |
| Dive | Squat | Fold forward from the hips with the arms down |
| Burst | Stand up fast | Sit or stand tall fast with both arms thrown up |
| Entry | Stand tall and still | Tall and still |
| Top tier | Reachable | Reachable. The scale is the player's own |

## 4. Feedback: one row per recognised move

**Fixed: every row answers within about 150 ms of the body.** Sound and light first; the world may follow later.

| The body does | Sound | Light and motion |
|---|---|---|
| A counted kick | A soft low beat, on the music's pulse | The rhythm ring pulses; the tail drives |
| A weak kick | A duller tick | The ring barely moves |
| Tier up | Rising chime; a music layer enters | Trail changes colour and length; the pod at swell |
| Surge decaying | The top music layer thins | Trail shortens |
| Squat begins | The world's sound closes in | The ring turns inward; the camera draws close |
| Coil full | A held tone | The ring glows |
| Burst | A rush that rises with power | Cut to the waterline; the surface tears |
| Top of the leap | Near-silence | The number; a breath of slow time |
| Clean entry | A neat stitch of water | Bubble ring; chain count |
| Flat entry | A slap | Spray across the frame |
| Tracking lost | Nothing alarming | The dolphin glides straight; a small note; the keyboard always works |

## 5. The same grammar in the other bodies

| | Rhythm → surge | Release | Glide |
|---|---|---|---|
| **Scull** | Stroke length (wrist travel ÷ calibrated reach, with the hips and knees bending) and steadiness build **run**: the boat carries further between strokes, and the tiers sound and look like the dolphin's | **Power ten:** ten full strokes, each scored on length; boat speed at the tenth is the number | Easy paddling |
| **Bird** | Wing beats with the arms build height and airspeed; holding the arms wide and level holds a glide and reads the air | **Plunge:** arms tucked back and a squat folds the wings and dives; standing with arms wide pulls out, under water for a moment and back into the air | Soaring on the ridge lift |
| **Seaplane** | None. Arms wide opens the throttle, lean steers | None. A clean lap is the skill | The whole flight |

The rower's and bird's inputs must be calibrated the same way and reward size and steadiness the same way. The seaplane counts no active minutes and says so.

## 6. The outing

### 6.1 Composition

The director builds an outing from the daily seed, the chosen length and mood, the player's calibration, the chapter they have reached and how they said the last outing felt.

| Segment | Dip (4 min) | Swim (10 min) | Voyage (18 min) |
|---|---|---|---|
| Warm | 0:45 | 1:30 | 2:00 |
| Skill of the day | — | 1:30 | 1:30 |
| Events with rests | 2 | 3 | 5–7, with a steady middle of 2–3 min |
| Peak | The second event | One, at about 70% | One, at about 65% |
| Glide home | 0:45 | 2:00 | 2:30 |

Rules:
- A rest is at least as long as the event before it.
- No two hard leg events in a row; a row or a flight, when unlocked, can be a rest.
- The peak is the outing's longest or most intense event and nothing harder follows it.
- The finish is at a place chosen for beauty at that hour, and it always succeeds.
- If the last outing was rated "bad" or "max", events shorten and rests lengthen. Three "easy and good" ratings offer, never impose, a livelier mood.

### 6.2 The current as a guide

- A ribbon of light on and under the surface, with Luma at its head, 10% ahead of the player's recent pace.
- It leads; it never pushes. Leave it and it waits at the last point; swim back and it resumes. Finish may be pressed at any time and the ending still comes.
- At an event's start the ribbon gathers into a gate. Swimming through accepts the event; swimming past declines it.
- During an event one number is on screen and nothing else.

### 6.3 The ending

Four beats, the same every time, readable from across the room and dismissible by raising both arms:

1. **What you did.** Active minutes, large. Then distance, counts, places.
2. **The best moment.** A still image taken at the top of the best leap or the outing's best view, with its number: the postcard.
3. **The tide.** The week's bar with the lighthouse and harbour marks, and the run of kept weeks.
4. **The log.** What was found or earned, and the next thing, faintly.

Then two taps: how it felt, how hard it was. Then one line about when the bay will be different ("The whale passes on Saturday").

## 7. Why play again

| Timescale | The pull | Where it is specified |
|---|---|---|
| Seconds | The chain; one more, higher | Section 3.7 |
| Minutes | An event's number just short of a mark | Marks, `PROGRESSION_AND_RETENTION.md` |
| The same day | A dip is four minutes | Section 6.1 |
| Tomorrow | A different hour, weather and route; yesterday's best as a mark on the water | The daily seed |
| This week | The tide; the lighthouse | Weekly tide |
| This month | The next body; a rival; the whale's weekend; the monthly run | The log and calendar |

None of these is a punishment for absence.

## 8. How to tell it is working, before a person plays

These are mechanical targets for the harness. They do not say the move is fun.

| Target | Value |
|---|---|
| Squat to first cue | ≤ 150 ms from the signal crossing |
| Stand to surface from a 3–5 m dive | 1.0–1.4 s |
| Apex by tier, synthetic player at calibrated full form | About 0.8 / 2 / 3.5 / 5–6 m |
| Spread between a lazy and a full-form player | Lazy reaches ripple at most and under 1.5 m |
| A half-depth kick's contribution | Under 15% of a full one |
| Time to first breach for a new synthetic player following Luma | Under 90 s from standing start |
| Chain of three by a skilled synthetic player | Achievable; by a novice persona, rare |
| Frame rate through a breach with the waterline camera | No drop below 55 on the M5 |
| Default swim simulation digest and the 23 golden signal streams | Unchanged |

`GAMEPLAY_VALIDATION.md` lists what only a person can judge.
