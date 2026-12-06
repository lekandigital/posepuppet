# Research synthesis: how the games that keep people actually work, and what that means for a webcam game

Written by Claude Fable 5.2 on 2026-12-05. This is my own integration of everything below, not a summary of any one report.

## What it is built from

| Source | What it is | How I weigh it |
|---|---|---|
| Prompt 2, *Movement-Controlled Fitness Games* (Nov 27) | Market map of about 20 products, prices, feature matrix | Good on who exists and what they charge; thin on why play feels good |
| Prompt 3, *Replication Teardown of Ten Games* (Nov 27) | Mechanics of ten hits, how each maps to keyboard, pad, webcam and equipment | The best source on moment-to-moment mechanics and on webcam limits |
| Prompt 4, *How 10 Reference Games Win Players* (Dec 5) | Acquisition, conversion, creative patterns. Had Prompts 2 and 3 | Strong on what spreads; its launch plan assumes a co-op PC game, which we are not |
| Prompt 5, *Multi-World Fitness Gaming Platform* (Dec 5) | Platform structure, pricing, a revenue model. **Ran with no attachments and no game list** | Its structure findings transfer; its business conclusion (lead with rowing machines) answers a different product |
| Prompt 1 (Nov 4) | Ranking of proven games by how well a body can play them | Background |
| `FIELD_STUDY.md` (Fable 5.2, Nov 13) | About thirty products with a ranked retention synthesis and webcam limits | The most useful single document for retention |
| `WORKOUT_SCIENCE.md` (Fable 5.2, Nov 13) | Exercise science for a no-equipment webcam game: 25 ranked rules, a session template | The basis for session shape and honest numbers |
| `EXR_NOTES.md` and the Nov 12 hands-on exploration | EXR taken apart screen by screen | The best evidence on ritual and return |
| `PLAYTEST_NOTES.md` (Nov 13) and today's four runs (`evidence/`) | Our own game, played by the harness | The only evidence about our game |

Paths are in `SOURCE_MAP.md`. Where I add something from my own knowledge of older games (Wii Sports Resort, Kinect Adventures, SSX, Ecco) I say so; those lines have no citation behind them in your reports.

## The findings that decide the design

Each has its evidence, how strong that evidence is, and the consequence.

### 1. The thing that keeps people is one physical verb done exactly right

Prompt 3's central result: each hit "gets a single physical verb exactly right: drifting into a boost, placing a block, grabbing a ledge, carrying fragile loot, pushing off with your arms, slicing on the beat." The verb is fun in the first 30 seconds and deep above that. Content volume matters less: PEAK was a one-month jam game that sold 11 million; Gorilla Tag's locomotion *is* the game. The field study states the precondition bluntly: "the movement itself must be enjoyable in the first minute." Wii Fit had stamps and charts on a dull core and household use fell 82% in six weeks.

*Strength:* strong and consistent across all sources. *Consequence:* BodyArcade has several pleasant controls and no verb. Choosing one and making it excellent comes before everything else.

### 2. The verbs that last reward big, committed motion and have a visible charge and release

Mario Kart's mini-turbo has three tiers with distinct sparks and sounds (0.6, 1.7 and 2.6 s of boost); assists help beginners finish, and the top tier is only available with assists off. Beat Saber gives 70 of its 115 points for the size of the swing before the cut and 30 for the follow-through: form, not contact. Both are easy to start and hard to master, and both make the player look and feel athletic. EXR's Buoy Blast is the same shape on a rowing machine: ten seconds to find a rhythm, a sprint that fills a slingshot, one number in metres.

*Strength:* strong on the mechanics (documented numbers); the link to retention is inference. *Consequence:* the verb should be charge and release in tiers, scored on size and timing, with each tier seen and heard.

### 3. A webcam is good at rhythm, posture and direction, and bad at reflex and depth

The reports agree. Pose inference takes 25 to 40 ms, but the camera adds about 130 ms and a person needs time to move, so the field study says "assume a fifth of a second of delay and design so that it does not matter." Our own chain adds 0.33 s of smoothing before any game logic (Nov 13), and today a squat took 0.48 s to start the dolphin sinking. What reads well: large limb movements, lean, held poses, cadence, squats, jumps as single events. What does not: aiming, anything toward the screen, split-second reactions, gesture menus. Windows should be ±120 to 150 ms. Dance Central's answers still stand: build on rhythm so the game judges a window of time, answer with a prepared, stylised animation, confirm every recognised move with sound and light, teach each gesture in play.

*Strength:* strong, with our own measurements. *Consequence:* rhythm and charge-and-release fit; twitch does not. Every recognised move needs an instant cue even when the world answers later.

### 4. Arms and leaning are light exercise; legs make it real; lazy gestures must be worthless

Motion games that use arms and trunk measure about 3 METs, whole-body ones 4 to 7.5, continuous bodyweight squats about 6.5. Active games average only light intensity because players find the smallest movement that works. So speed and reward must scale with the size and rate of real movement against the player's own calibrated range.

*Strength:* strong (compendium values and trials), though no value exists for our specific movements. *Consequence:* the verb must use the legs, and the game must be calibrated per player. Flying by leaning is honestly light and should be labelled so.

### 5. The session people come back to has a shape, and the shape is known

From the exercise brief: short sessions count; the first 75 active minutes a week carry most of the benefit; intervals of 30 to 120 s with recoveries at least as long; the hardest moment before the end; an easy, beautiful, successful finish (sessions that slope down are remembered as more pleasant for a week); beginners kept below the point where they cannot talk; music at 120 to 140 beats a minute locked to the movement. EXR adds the ritual: the same four-beat ending after every session, even a two-minute one.

*Strength:* moderate to strong for each piece; the assembled template is untested in a webcam game. *Consequence:* a session director that builds a 10-minute outing in this shape out of game events, with 4-minute and 18-minute versions.

### 6. What brings people back is cheap, and we already have the first piece

Ranked by evidence in the field study: (1) a streak with a very low bar and forgiveness, counted in weeks for exercise; (2) other people seeing or joining; (3) a long journey with visible progress; (4) a calendar of dated events and new things; (5) difficulty fitted to the person and effort judged against oneself; (6) a voice or a story; (7) an identity that accumulates. EXR shows how these sit on one screen: the hub leads with a part-full bar, not a menu. Novelty fades between weeks 3 and 6 (Pokémon GO's step gain vanished by week six; points and badges lose two-thirds of their effect), so new places and mechanics should be scheduled for exactly then, and reward should move from novelty to visible skill.

*Strength:* strong for streaks and progress; company data for the rest. *Consequence:* keep the weekly tide; add the journey, the calendar, calibration and ghosts; plan what arrives in weeks 3 to 6 before launch.

### 7. One world with modes inside it beats many worlds

Prompt 5's evidence, which does transfer: platforms that expanded successfully kept each activity's own mechanics and shared only identity, history and progression; rhythm and arcade games work best as modes *inside* a world (Lanebreak inside Peloton, arcade games inside Aviron); second activities draw a small share of use (running is about 2% of Zwift event completions); a fast menu beats a 3D hub for navigation. The field study adds Nintendo's 2026 Switch Sports Resort: twelve motion sports on one island, crossed by plane. From my own knowledge, its 2009 predecessor had the same structure, and its Island Flyover, where you collect points of interest from the air, is a direct precedent for our places.

*Strength:* moderate. *Consequence:* Tidewater is the game. No second world now. Activities share one progression and one weekly goal filled by any of them.

### 8. Variety helps retention only when the first thing is already loved

Peloton reports about 60% lower churn among people who use two or more disciplines a month. It is a correlation: committed people use more things. Niantic earned about 95% of its revenue from one game of three.

*Consequence:* build the dolphin verb to excellence first; rowing and flying are there so a returning player has a different day, not to carry the product.

### 9. Body games are sold by one kind of clip

A whole human body already moving, the world answering in the same frame, no controller, sound landing with the movement, and the right mover. Beat Saber's mixed-reality video, the Wii's living rooms, Nex on TikTok. Aggro Crab: "99% of the marketing… has been word of mouth or from content creators." Playable adverts convert 8 to 16 times better, and for a browser game the advert can be the game: a link that drops the viewer into play. Honest footage is now also the compliant default (UK ASA rulings, 4 Nov 2026).

*Strength:* strong on what spreads; no controlled test. *Consequence:* the verb's best moment must be legible in one frame, the camera must show it, and a share link should open the same water.

### 10. Honesty about measurement is both a rule and an advantage

A camera cannot measure force. The best pose-only energy estimate is about 29% off in a laboratory; one 2026 study found phone pose estimation detected only about 61% of squats and push-ups across camera placements. So: active minutes, counts, range, rhythm and effort against one's own usual; never calories to the digit, never heart rate from the camera, no leaderboards of physical output. Product health claims need trials; general guidance is fine.

*Consequence:* already the layer's policy. Ghosts and marks are against oneself or against authored rivals, not a global ranking.

### 11. Friction kills use even when people enjoy the game

Inactive adults who rated an exergame highly enjoyable used it about once a fortnight when it meant going somewhere. The best neighbours need no account. Most laptop users sit too close for full-body tracking, so head-to-waist is the realistic default and legs need the player to step back.

*Consequence:* one click to moving; calibration inside the first easy swim; two framing tiers and a complete seated mode; the game says plainly when stepping back unlocks more.

### 12. No webcam game in a browser has yet succeeded commercially, and the neighbours look like toys

Nex sold over a million camera boxes; the same company's webcam rhythm game on PC sold an estimated 2,000 copies. The browser neighbours (CamPlay and others) are free, with no art direction, world, progression or story. The field study calls that gap "the opening."

*Strength:* moderate (one estimate, but the pattern is clear). *Consequence:* this is a real risk, not a certainty of success. The bet is that a beautiful world, a verb with depth and a reason to return is exactly what the neighbours lack. Only real players can settle it.

## How the reference products work, on the dimensions that matter here

| Product | What the seconds feel like | Why people start | Why they continue | Session and return hook | Difficulty and skill | Fatigue | What transfers |
|---|---|---|---|---|---|---|---|
| **Ring Fit Adventure** | An exercise is an attack; jogging in place moves you through a world | A game that is secretly a workout; real people moving in the advert | The adventure campaign, named by long-term players; levels and new skills | A daily world of a few minutes; quit when content ran out (no additions after launch) | A fitness check sets the level; rep quality sets damage | Mixed exercises spread load; it asks before going on | The journey; calibration; legs as the engine. Not the turn-based combat |
| **Beat Saber** | Big directional swings on the beat; form scored, not contact | A clip of a whole body in the game | Mastery and new songs | Song-length rounds; "one more" | Notes per second; scoring rewards arc | Sessions are short and self-paced | Scoring size and follow-through; tier feedback; the clip. Not depth-based precision |
| **Just Dance, Dance Central** | Mirror a move in time; four forgiving bands | Music and friends | New songs each year; party play | A song is the unit | Coarse bands so nobody fails | Song breaks | Rhythm windows; stylised answers; never making the camera compulsory |
| **Nex Playground** | Short, bright, forgiving pose games | Parents filming families | A new game about every month | Minutes; family turn-taking | Adjustable, with limited-mobility options | Short rounds | Camera-only is a market in a living room; forgiving detection; steady additions |
| **Wii Sports Resort, Switch Sports** (the 2009 game from my own knowledge) | One motion per sport, instantly readable | Anyone can play in ten seconds | Stamps and island secrets; friends | A few minutes per sport | Skill shows quickly in timing | Light | One island, many activities, a plane between them; collectible points of interest |
| **Zwift** | Effort moves you through a shared world; drafting makes groups tactical | Winter training that is not a wall | Events, levels, route badges, weekly streaks (53% on four weeks or more, company figure) | 30 to 60 minutes; always an event starting soon | Categories by measured power | Structured workouts | Route badges; weekly streak; a populated world. Not watts |
| **EXR** | Pace moves a boat on a fixed route; segments start their own clocks | "Zwift for rowers" | A part-full bar, a weekly streak one five-minute row keeps, the four-beat ending, ghosts filling the water | Any length; the ending always comes | Ghost pace boats; personal-record slots | Self-paced | The hub bar, the ritual ending, segments, ghosts, the two minigames. Its weak points are ours to beat: no steering, no sense of speed, static worlds |
| **Ergatta, Aviron** | Interval games drawn as data or arcade | Rowing without instructors | Calibrated zones (Ergatta), game variety | 10 to 30 minutes | Personal zones re-tuned over time | Intervals with recoveries | Calibration as the centre; intervals as games |
| **Pokémon GO** | A reward every few minutes of walking | Brand and friends | Progress (the top reason in a 2,612-player survey), events | Any; revenue triples around events | Collection depth | Walking pace | Collection and a calendar; "photograph or befriend" verbs. Not the capture mechanic, which is patent-sensitive |
| **PEAK** | Stamina-gated climbing; failure is funny | Clips of friends failing | Short, new mountain daily (community-reported) | 30 to 60 minute ascent | Stamina management | Real fatigue mirrors game fatigue (Prompt 3 calls it one of the best webcam fits) | A daily layout; effort that maps to the game's own stamina |
| **Mario Kart** | Drift, charge, release; items keep everyone close | Anyone can finish | Mastery of the drift; friends | A race of two to three minutes | Assists that do not cap experts | — | Tiers; assists; ghosts in time trials |
| **Gorilla Tag** | The movement is the game | Free; clips | Friends; updates every couple of weeks | About an hour average (company figure) | Movement tech discovered by players | Self-limiting | A movement skill deep enough to have "tech" |
| **Zombies, Run!** | A story that advances only while you move | Story | The next episode | A run | None; serves all levels | — | One voice, a story tied to movement, no targets. Also a warning: ten million downloads and it still failed as a business |
| **Duolingo, Strava** | — | — | Low-bar streak with forgiveness (600 experiments); one-tap recognition | Minutes | — | — | The forgiving streak; a result card that can be shared |
| **Supernatural** | Coached, music-driven sessions in scenery | Coaches | Community and new classes | 10 to 30 minutes | Coach-set | Coach-paced | A warning: when new content stopped, the community mourned |
| **Wii Fit** | Balance and yoga with charts | Novelty | Little: use fell 82% in six weeks | — | — | — | A warning: progression on a dull core does not hold |

Usage, revenue and retention figures, with their sources and whether they are official or estimates, are in the four reports and are not repeated here. One thing they all share: **nobody publishes day-1, day-7 or day-30 retention.** Every retention number in this field is a company claim or a proxy. We will have to measure our own.

## Where the reports disagree, are weak, or do not apply

1. **Prompt 5's main recommendation does not apply to us.** It recommends leading with rowing on connected machines, because 92 to 95% of modelled revenue comes from equipment owners. It never saw BodyArcade. Our asset is a camera-only world in a browser tab. What survives from Prompt 5: keep activities distinct, share identity and an effort-based level, one weekly goal any activity can fill, cosmetic-only cross rewards, never rank camera effort against measured effort, and a fast "Today" screen in front of the world.
2. **Prompt 3 says "make the game excellent on gamepad first" and treat the webcam as optional.** That is right for a substitute for Mario Kart and wrong for a product whose point is the body. We keep its rule in a narrower form: keyboard always works, and nothing depends on a gesture menu.
3. **Prompt 4's playbook is built around four-player co-op comedy.** Proximity voice and invite links into a lobby need networking we are not building now. What transfers is the principle (the game produces its own clips; a link opens play) and the caution about paid acquisition before retention is proven.
4. **Camera accuracy.** Prompt 5 cites about 61% detection of squats and push-ups in one phone study; Prompt 3 cites 95 to 97% keypoint accuracy for BlazePose on fitness benchmarks. These measure different things (rep recognition across camera placements versus joint position). The practical reading: placement and framing dominate, so the game must check framing and calibrate, and must be forgiving.
5. **EXR's price and size** differ across reports ($9.99 versus $14.95 a month; 20,000 members in 2022, nearly 2,500 paying users in an investor case study). Not relevant to design.
6. **"Does exploration improve engagement?"** Only partly supported: one exergame meta-analysis found a moderate effect on activity, another found no adherence advantage in older adults. Scenery is not a retention mechanism by itself; EXR's players say the scenery stops helping after the honeymoon.
7. **Music matched to heart rate** (one of your notes) is contradicted by the evidence: preference rises with intensity only to about 140 beats a minute. Match the movement rhythm instead.
8. **Calories** (also in your notes, "show calories burned") cannot be shown honestly to the digit. Active minutes and effort against one's own usual can.

## What our own playtests add

- Tidewater is the best-looking thing in the project and, with the arcade layer, plays end to end by body in the harness: 4 of 4 tour goals at 60 fps today.
- The best moments already happen and are not shown: the breach is seen from behind and below; swimming under the whale is unscripted and uncaptured.
- Breach as built is a wrapper around the swim simulation: about 2 m, with a 0.3 m round in three.
- A squat is a strong, clean input (dive starts in under half a second, 3.3 m/s). Standing tall is not. The release half of the verb needs a new signal.
- Lean steering is solid and symmetrical. The kick works when deep and steady; whether real people kick that way is unknown.
- Rowing speed was not visibly tied to effort in the old globe game; the Tidewater rowing physics fixes that on paper (blade speed drives the boat) but cannot be boarded by body today.

## What nobody knows yet

How any of this feels in a body: whether the kick, the squat and the burst are pleasant to repeat, how tiring ten minutes is, whether the standing start feels natural, whether people come back. No sound has been heard. No real camera, Safari, or slower machine has been tried. `GAMEPLAY_VALIDATION.md` separates what the harness can settle from what needs you and then other people.
