# Tidewater: game design

Written by Claude Fable 5.2 on 2026-12-05 for Lekan and for the agents who will build it. This is the design every implementation prompt works from. It fixes what the game is and how its parts fit; it leaves feel, numbers and art to the people doing the work, inside the ranges given. Where a number appears it is a starting value to tune, unless it is marked **fixed**.

Companion documents: `CORE_GAMEPLAY_LOOP.md` (the verb, second by second), `PROGRESSION_AND_RETENTION.md` (weeks and months), `GAMEPLAY_VALIDATION.md` (how we will know), `SHARED_CONTRACT.md` (interfaces and ownership), `RESEARCH_TO_IMPLEMENTATION.md` (why each decision).

## 1. The game in one paragraph

Tidewater is a game you play with your whole body, in a browser, about moving through a living bay. You begin as a dolphin. You swim by kicking in rhythm, and the rhythm builds a **surge** you can see and hear. You squat to dive, and you stand up fast to burst out of the water. How high you go, how cleanly you come back in, and how many leaps you can chain is the skill, and it takes a minute to try and months to get good at. Each day the bay offers a ten-minute **current** to follow: an easy start, three efforts with rests between, one big moment, and a calm finish somewhere beautiful. Later the same grammar carries you into a rowing shell, onto a seabird's wings and into a 1930s racing seaplane. The bay remembers where you have been and what you can do, and it lights its lighthouse when your week reaches seventy-five active minutes.

## 2. What kind of game this is, and what it is not

I weighed six directions.

| Direction | Verdict | Why |
|---|---|---|
| A guided coastal adventure with a story and quests | Not the centre | It lives on authored content, and the research is clear that content runs out (Ring Fit) and scenery stops helping after the honeymoon (EXR's players). A small bay cannot carry it. |
| A collection of mini-sports with medals, like Switch Sports | Not the centre | Six shallow verbs. Second activities draw a small share of play (running is 2% of Zwift events). |
| Exploration and collection | **The long loop**, not the core | Progress and collection are why people stayed with Pokémon GO and Ring Fit, but the whole tour of the bay takes one minute. It needs a verb under it. |
| **Mastery of one movement, with charge, release and tricks** | **The core** | Every lasting game in the research is one physical verb with depth. It suits a webcam (rhythm and big posture changes), it uses the legs, and its best moment is the clip. |
| A rhythm game with a note track | Borrowed from, not adopted | Rhythm sits under the swim, but a note highway fights an open world and needs licensed music or a library of charts. |
| A structured workout app with scenery, like EXR | **The session shape**, not the identity | The ten-minute shape and the ending ritual are the best-evidenced parts of the field. As an identity it is a rowing machine without the machine. |

So: **a mastery game at the centre, a shaped session around it, an exploration journey over months, and a few other bodies that share its grammar.** This changes the plan you approved in November in three ways, each stated in `MASTER_PLAN.md`: Breach stops being a two-minute side game and becomes the main verb; "legs" stops being a separate milestone and becomes the way the main verb is performed; and the session gains a director.

What it is not: a metaverse, a set of demos behind a menu, a calorie counter, a ranked sport, or a tour.

## 3. Who it is for

**First: the reluctant mover.** Twenty-two to forty-five, at a desk most of the day, likes games or beautiful software, does not like gyms. Wants five to ten minutes that feel like play and count as movement. Has a laptop or desktop with a webcam and can step two metres back. Plays alone. This is the person the exercise research says gains the most (the first 75 minutes a week) and the person no webcam product serves with anything better than a toy.

**Second: the record chaser.** Plays games already. Wants a number to beat and a technique to perfect. Will find porpoising and chained breaches and care about a clean entry. Brings the clips.

**Third: the drifter.** Wants to swim somewhere lovely with no demands, sometimes seated. Served by free swim, the easy day and the calm end of every outing. Costs almost nothing extra.

**Not yet:** families and parties (needs multiplayer and a living-room setup), people with rowing machines or trainers (a different product), children (privacy and safety work we have not done), anyone who wants ranked competition (a camera cannot referee it).

## 4. Five rules the whole game follows

1. **The body is the instrument.** Big, honest movements. If a small lazy gesture works as well as a large one, that is a bug. Everything is measured against the player's own calibrated range, so a short person, a stiff person and a seated person all have a full range.
2. **One verb, deep.** Surge and breach. Every other activity is a variation on it, not a new control scheme to learn.
3. **The bay answers at once.** Every movement the game recognises is confirmed within about 150 ms with sound and light, even when the world's physical answer comes half a second later. The world also answers in larger ways: the pod joins, birds lift, the whale turns.
4. **Short, shaped and forgiving.** A session is ten minutes by default and may be four. It always ends well. A missed day costs nothing. A flat landing is funny, not a failure.
5. **Honest.** Active minutes, counts, metres of air, effort against your own usual. No calories to the digit, no health promises, no global ranking of bodies. Flying a seaplane by leaning is called what it is: a rest.

And one standing instruction from you that sits over all five: **dreamy, not bare.** Lush, hazy, lit. The reference is the feeling of *Ecco the Dolphin: Defender of the Future*: a quiet world that notices you.

## 5. The core verb: surge and breach

Full detail is in `CORE_GAMEPLAY_LOOP.md`. In short:

| Phase | What the body does | What the dolphin does | What the player sees and hears |
|---|---|---|---|
| **Rhythm** | Kicks in a steady rhythm (a ripple of the torso or quick knee dips), deep enough and regular enough | Swims; each good kick adds to the surge | A pulse on every counted kick; the trail brightens; music gains a layer at each of three tiers |
| **Dive** | Squats | Noses down and sinks fast; the surge is held and a coil winds up | The sound closes in underwater; the camera draws close; a ring fills |
| **Burst** | Stands up fast, arms up if they like | Launches upward with force set by the surge tier, the coil and how fast the player stood | A rush; the camera cuts to the waterline |
| **Air** | Leans to spin | Leaves the water; height in metres counts up | A breath of silence at the top; the number |
| **Entry** | Stands tall and still | Clean nose-first entry keeps most of the surge; a belly flop loses it with a great slap | A ring of bubbles and a chain counter, or a comic splash |
| **Glide** | Rests | Coasts for five to ten seconds | The bay, at its best |

The cycle takes twenty to forty seconds, most of it at the player's own pace, and it is a sprint interval with its recovery built in. Three techniques sit above the basic cycle for players who want depth: **chaining** breaches off clean entries, **porpoising** (quick shallow squat-and-stand hops that are the fastest way to travel), and **timing the burst to a rising swell**.

Why this verb, from the evidence:
- It is charge and release in tiers, scored on size and timing, the shape shared by the drift boost and Beat Saber's swing (research finding 2).
- It is made of the inputs a webcam reads best: a cadence, a deep posture change, and one event (finding 3). Today's probe showed the squat reads cleanly and dives the dolphin within half a second.
- It puts the work in the legs. A squat-and-stand is the movement the compendium rates at about 6.5 METs when continuous (finding 4).
- Its payoff is one frame a stranger understands: a person springs up and a dolphin leaves the sea (finding 9).
- You already saw its outline and approved it twice: Breach, and "squat to dive, stand tall to surface".

What must be built that does not exist: a signal for how fast the player stands up, a launch that uses it, the surge meter, the breach camera, clean entry and chains, and calibration. What exists and is kept: the swim simulation, the kick detector, the crouch signal, the standing start, the Breach panel's plain number.

## 6. The other bodies

All share one grammar: **rhythm builds, a big move releases, a glide recovers.** A player who has learned the dolphin can read the others in seconds.

| Body | Rhythm | Release | Effort, said honestly | Its job in the game | When it opens |
|---|---|---|---|---|---|
| **Dolphin** | Kick | Squat, then stand to breach | Moderate, with hard bursts if you choose | The centre. Everything is tuned around it | From the first second |
| **Rowing shell and rowboat** | Full strokes: reach, hinge, pull. Length and steadiness build the boat's run | The power ten: ten strokes at full length | Moderate and steady; the best seated activity | The steady day. Distance, crossings, races against ghost crews | Second week |
| **Seabird** (the murre, a diver) | Wing beats with the arms to climb; arms held wide to glide | Tuck the arms and squat to plunge into a shoal; stand to pull out | Light to moderate; held arms are real shoulder work | The mirror of the dolphin: it falls from air into water. The view of the bay from above | Third week |
| **Seaplane** (M.33, then S.6B and M.C.72) | None | None | **Light. A rest and a view.** | The scenic leg and the calm finish; a pylon course for people who like a clock | Fourth week |
| **On foot** | Marching in place | — | Light to moderate | Getting from the beach to the float and, later, up to the lighthouse | With the shore work in wave 3 |

Decisions about vehicles and animals follow from those roles:
- **Playable now:** the dolphin, the scull, the traditional rowboat, one seabird, the three Schneider seaplanes.
- **Playable later, if the core holds:** a helicopter from a helipad (your request; a scenic vehicle like the seaplane), a kayak (a different stroke, twisting from the waist), water skiing (a held half-squat and a lean, which is real leg and balance work and deserves a prototype), a bicycle on a coastal trail (high knees to pedal, a tuck to cut drag). Each is in `PRIORITIES.md` with its condition.
- **Ambient only:** fishing boats, sailboats, a rescue boat, small propeller aircraft, a rare low seaplane pass, balloons far off, the lobster boat. Sparse and choreographed: something crosses the view at chosen moments, not all the time.
- **Not in this world:** trucks and off-road vehicles (no roads worth driving), trains (ambient at most, far later), military hardware, space models.
- **Animals:** the pod and the humpback are characters in the session. The shark, manatee and fish schools make the water alive. A second playable animal is deferred; your realism idea (each animal can only do what its species can) is kept as a rule for whenever one is added.

## 7. The session: today's current

A session is called an **outing**. The player can always free swim. The designed outing is **the current**: a ribbon of light on and under the water, led by a companion dolphin, that the player may follow, leave and rejoin.

**Shape of the standard ten minutes** (the evidence for each line is in `RESEARCH_TO_IMPLEMENTATION.md`):

| Minute | What happens | Effort |
|---|---|---|
| 0:00–1:30 | Out from the float. Wide turns, slow kicks. The standing start and the framing check happen here, inside play | Easy |
| 1:30–3:00 | The day's skill, taught by doing, in one sentence about the world ("push the water behind you") | Easy to steady |
| 3:00–7:00 | Three **events** of 40 to 75 seconds, each followed by a rest at least as long | Up and down |
| 7:00–8:00 | The **peak**: the day's biggest event | The hardest minute |
| 8:00–10:00 | The glide home to the day's finishing place, chosen for beauty | Easy |
| After | The ending: what you did, the best moment, the week's tide, the next thing in the log, two taps on how it felt | — |

Also a **dip** of about four minutes (warm, two events, calm) meant for a break in the working day, and a **voyage** of about eighteen (five to seven events, a steady middle), offered once the habit exists. The standard ten minutes is called a **swim**.

**Events** are the unit of content. Each is a small game with one plain number, lasting 30 to 120 seconds, placed somewhere real in the bay. Starting set:

| Event | Body | The player does | The number |
|---|---|---|---|
| Breach line | Dolphin | Chains leaps along a line of markers | Metres of air in the run |
| Pod run | Dolphin | Holds a rhythm to stay with the pod | Seconds in the pod |
| The narrows | Dolphin | Threads arches and kelp by leaning | Clean passes |
| Deep hold | Dolphin | Holds a squat to stay down at the wreck or temple, stands to surface | Seconds held |
| Against the tide | Dolphin | Sustains a cadence across a current | Distance made good |
| Porpoise sprint | Dolphin | Porpoises a named passage against the clock | Seconds, against a ghost |
| Escort | Dolphin | Swims beside the humpback, matching her pace | Seconds alongside |
| Crossing | Scull | Long steady strokes to a far mark | Metres per stroke |
| Power ten | Scull | Ten strokes at full length | Boat speed at the tenth |
| Regatta | Scull | 250 or 500 m against ghost crews | Place and time |
| Thermal | Bird | Flaps into rising air and circles up | Height gained |
| Plunge | Bird | Tucks and dives on a shoal, pulls out | Depth and fish scattered |
| Pylon lap | Seaplane | Flies the triangular course | Lap time, against a ghost |

Rules for every event: the player can decline it by swimming on, and the current waits; it never punishes stopping; it scales to the player's calibration; a new player gets no all-out event in their first two weeks unless they ask.

**The daily seed.** The local date picks the route, the events, the weather and the hour of the day in the world, the same for everyone that day. A link with the date opens that day's current. This costs no server and gives the bay a "today".

**The companion.** A dolphin called **Luma** swims the current a little ahead of the player's own recent pace (about ten percent, which the research says lengthens effort). She waits when the player stops, turns back when they leave, and leaps when they do. She does not speak. She is also how the game teaches: she does the move first.

**The hand-over between bodies.** In an outing that includes rowing or flying, the current leads to the float; the player boards by raising both arms; the current continues from the boat's bow. No menu.

## 8. The bay

The world stays the size it is. The work is to make it a better place to do the verb and a place with more to find.

- **Places** grow from eight to about sixteen, each a reason to dive or leap: the existing wreck, temple, kelp wall, stone head, pier, village beach, lighthouse and humpback, plus a sea stack with a seabird colony, a line of sea arches to thread, a swim-through under the temple's fallen roof, a deep bowl for the highest breaches, a wreck garden (two or three sunken things with a story), a sandbar where the manatee lies, the mooring field, and a far buoy.
- **Depth.** A sense of going down: light shafts near the surface, colour draining with depth, haze beyond the near field, particles in the water, and at night, light that the player's own movement wakes.
- **Caves, in the way that is possible.** The vendored terrain cannot be cut. Enclosed swim-throughs are built from placed rock and ruin above the sea floor, and the swim sampler's `ceilingAt` hook gives them a roof.
- **Life.** The pod. The humpback on a schedule. A shark that patrols one reef. Fish schools that part. Seabirds that dive where fish are, which is also how the player finds fish as a bird.
- **Time and weather** come from the daily seed: clear noon, gold evening, overcast with a long swell, a full-moon night. A long swell is a different day for breaching.
- **Traffic**, sparse: one boat on the horizon most days; a small aircraft every few minutes; once in an outing, at a chosen moment such as the peak, a seaplane low across the water.
- **The world shows progress.** The lighthouse lamp is lit for the rest of the week once the week reaches 75 active minutes; the harbour lanterns at 150. Rival ghosts leave their names on buoys they hold.

## 9. Coming back

Detail is in `PROGRESSION_AND_RETENTION.md`. The layers, from shortest to longest:

| Layer | What it is | What it is for |
|---|---|---|
| The ending | Four beats after every outing | A reward that always arrives when effort ends |
| The weekly tide | Five active minutes keeps the week; lighthouse at 75, harbour at 150 | The forgiving streak |
| Marks | Three marks on every event and passage, set against the player's own calibrated par | Visible skill, reachable by anyone |
| Ghosts and rivals | Your own best run as a second dolphin; authored rivals made by the playtest harness at rising skill | Someone to swim against without a server |
| The log | A journey in chapters that open as weeks are kept; places, creatures, skills, bodies | The long road; the field guide |
| The calendar | The daily current; the whale's weekend; moonlit nights; a monthly benchmark run | An appointment; novelty placed where it is known to fade |
| Sea legs | A level from active minutes that unlocks looks: paint, blades, liveries, glasses and kit for the character | An identity that accumulates |

A returning player after a gap is met by Luma and a short easy current, with a small bonus and no message about absence.

## 10. The player's first month

**First 30 seconds.** A link opens on the water at the float, already moving, with one button: Play with your body. The camera view appears as an outline to stand in. No account, no menu. Keyboard play is one click away for anyone without a camera.

**First five minutes.** Stand tall for the ring. Luma kicks; the player kicks; the pulse answers each one. A lean turns. The trail brightens to the first tier with a chime. Luma dives; the player squats and the sea closes over; Luma bursts; the player stands and leaves the water for the first time, perhaps a metre and a half. That moment should land inside ninety seconds. Then a few more, each higher. If the camera can only see the waist up, all of this works seated or close, and the game says once that stepping back unlocks the full leap.

**First session.** A short current of about five minutes: two places found, one easy breach line, a glide into the beach at evening. The ending card shows active minutes, the best leap as a still image to keep, the tide begun, and the first page of the log with three more things faintly visible.

**Second session.** The bay is at a different hour. The tide bar is part full before Start. Luma swims a touch faster. Yesterday's best leap is a mark on the water. The day's skill is the clean entry.

**First week.** Three to five outings. The tide is kept. Chains appear. The first rival ghost holds the colonnade run. Sixteen places, some still only shapes in the log.

**First month.** Week 2 opens the scull, week 3 the seabird, week 4 the first seaplane. Week 3 to 6 is where the research says novelty fades, so that is where new bodies, the night tides and the whale's weekend are placed. By week 4 the reward is shifting from new things to marks, rivals and the monthly lighthouse run that shows the player how much cleaner they have become.

**Later.** Seasons of the bay, new rivals, further bodies from the later wave, friends' ghosts by link.

## 11. Difficulty, assists and inclusion

- **Calibration** is a sixty-second swim inside the first outing that records the player's lean range, kick depth and comfortable cadence, squat depth and standing speed, and arm reach. Every threshold and every par is drawn from it and quietly re-tuned from play.
- **Three assist levels**, reusing the swim simulation's own `full`, `standard` and `expert`. Full levels the dolphin for the player, widens every window and softens flat entries. Assists never hide the top surge tier from a beginner; they are lifted only for the highest rival ghosts.
- **Three framings.** Full body (the whole verb). Waist up (the dive is a forward crunch, the burst is sitting or standing tall with the arms thrown up). Seated (complete, with its own events and marks).
- **Safety as product rules:** an easy first minute in every outing; no all-out events in a new player's first two weeks by default; a one-time notice; a play-area check; a level horizon and a chase camera that does not roll with the player; nothing that requires a jump off the floor.
- **Mood** chosen before Start: calm, steady or lively. It changes event length and count, not the player's worth.

## 12. Look, sound and interface, in brief

- **Look.** Tidewater's realism stays. The arcade layer's own additions are luminous and restrained: light on water, glass panels, one accent colour per surge tier.
- **Interface.** One glass system with light and dark, built on the E5 panel and E7 pill, which work in Safari. A Today screen that leads with the week's part-full tide and one Start. In play, almost nothing: a rhythm ring, the surge trail in the world, one number during an event. Readable from three metres. Operable without touching the computer: both arms up is "yes".
- **Sound.** Original music at 120 to 140 beats a minute in layers that follow the surge tier, with the tail beat on the beat. Every recognised move has a sound. Underwater closes in; the top of a leap is quiet. Real recordings for engines and water where they are better than generated ones.

Each has its own prompt and its own freedom.

## 13. The evidence behind the main decisions

| Decision | Evidence | Strength |
|---|---|---|
| One verb at the centre | Prompt 3's teardown; field study precondition; Wii Fit's collapse | Strong |
| Charge, release, tiers, scored on size | Mario Kart tiers; Beat Saber's 70/30/15; Buoy Blast | Strong on mechanics |
| Legs carry the verb | METs by movement type; lazy-gesture findings | Strong |
| Rhythm and posture, generous windows | Three reports and our own latency measurements | Strong |
| Ten-minute shaped outing, calm ending | Exercise brief sections 5 and 6 | Moderate; untested in a webcam game |
| Weekly forgiving streak | Duolingo, Zwift, streak research | Strong |
| Journey and field guide | Pokémon GO survey; Ring Fit testimony | Moderate |
| New things in weeks 3 to 6 | Novelty decay studies | Strong |
| Companion slightly ahead | Köhler-effect partner studies | Moderate |
| One world, modes inside | Prompt 5's platform evidence; Switch Sports Resort | Moderate |
| Self-referenced marks and ghosts, no ranking | Camera cannot measure force; comparison with near-equals works | Strong |
| The clip is the breach | Field study section D; Prompt 4 | Strong on pattern |

## 14. What is assumed and must be tested by people

1. Real people's kicks are deep and regular enough for the detector. Nobody has recorded one.
2. A squat and a fast stand, repeated twenty or thirty times in ten minutes, is pleasant and not a chore, and knees tolerate it. A shallower squat must work nearly as well.
3. Half a second from squat to dive feels acceptable with an immediate cue.
4. Players understand surge tiers without being told.
5. Following a ribbon of light feels like freedom, not rails.
6. Ten minutes produces a sense of effort the player would call "light" to "some", and "good".
7. The breach clip makes a stranger want to try.
8. People come back in week two without being reminded.

Each has a test in `GAMEPLAY_VALIDATION.md` and a line in `HUMAN_TEST_PLAN.md`.

## 15. Words used the same way everywhere

| Word | Meaning |
|---|---|
| **Outing** | One session, of any length |
| **The current** | The designed route for an outing, shown as light; **today's current** is the daily seeded one |
| **Dip, swim, voyage** | The 4, 10 and 18 minute lengths of an outing. ("Tide" always means the weekly tide, never a length.) |
| **Event** | A 30 to 120 second game inside an outing, with one number |
| **Peak** | The biggest event of an outing |
| **Surge** | The charge built by rhythm, in three tiers: ripple, swell, surge |
| **Coil** | The charge wound up during a dive |
| **Burst** | The fast stand that releases it |
| **Breach** | The leap; **air** is its height in metres |
| **Clean entry, flat entry** | The two ways back in |
| **Chain, flow** | Consecutive breaches off clean entries, and the multiplier they build |
| **Porpoising** | Quick shallow hops for speed |
| **Passage** | A named stretch between two places, timed |
| **Mark** | One of three awards on an event or passage, set against the player's own par |
| **Ghost** | A recorded run shown as a translucent swimmer; a **rival** is an authored ghost |
| **Weekly tide** | The streak of kept weeks; a week is kept by five active minutes |
| **The log** | The journey and field guide |
| **Sea legs** | The account level |
| **Luma** | The companion dolphin |
| **Active minutes** | Minutes in which the body did rhythmic or held work the tracker counted |
| **Framing** | Full body, waist up, or seated |
