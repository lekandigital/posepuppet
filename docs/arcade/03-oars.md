# 03 Oars: rowing made whole

> **Newest first.** "Stage B" below is the work of 2026-12-25. Everything after it is the record of
> 2026-12-06 to 12-09 as it was written; it is still true of the branch except where Stage B says
> otherwise (the regatta inside an outing, when rowing asks for its water points, the cards' names).

## Stage B, 2026-12-25: both boats in the game that has a director, a calendar's weather and a second world

Lekan's brief of 2026-12-24 ("Oars · make both boats work at sea": K034, and K030, K031, K033 to be
kept intact), run as one prompt of his pack of that day. Claude Fable 5.2, no helpers, 10:14 EST
onward. Branch `game/03-oars` from `ec0ec280` (the tip First Light's candidate A holds) to the tip
named in `COORDINATION/STATUS/03-oars.md`. Nothing pushed, merged, tagged or deployed. Everything
played was played on the box's AMD card through 09's frozen runner
(`~/.local/state/posepuppet/lab-harness/91d578b9`), one play slot at a time, each served build
checked byte for byte against its source before it was played. **No person has rowed anything.**

**In one paragraph.** Until today the rowing events had only ever been played through rowing's own
stand-in runner (the day gate), which stands down when 02's director is in the build. In the game
that First Light is assembling they exist only inside a director's outing, and there **no regatta
could be finished**: the director ends an event when the time it gave is up and gave the scull's
500 m 110 s and the rowboat's 250 m 90 s; and it gives an event up when the boat is 75 m from the
course it laid, in water that ends 336 m out, where a 500 m straight does not fit. Played by body
on candidate A: ended 215 m short, no mark. Now a regatta inside an outing is rowed down the
director's own straight line, 250 m for both boats, in a time a rower who is rowing can make, and
the scull's is offered on calm days; played by body in a trial of candidate A it is rowed to its
line and marked. The scull's 500 m is NOT in the game that has a director: where it should live is
a question for Lekan. Separately, rowing's two water-query points are now asked for when rowing
installs: in a build with 02's director of today they were refused, silently.

### The builds played

| Name here | Folder (on no branch) | Is |
|---|---|---|
| **A** | `03-oars-trial-A-20261225` | candidate A `65368d37` with only this branch's new playtest files. The "before" |
| **FX** | `03-oars-trial-A-fix-20261225` | candidate A with this branch's files laid over (game copy `4f91a7f38ad3a2c4` on the box). The "after", by the project's trial procedure |
| **B** | `03-oars-trial-A0207-20261225` | candidate A with 02's final tip `ad7a6fc1`, 07's committed follow-up `59b3ad1b`, 04's side of the water-query budget `6e2b38a9`, and this branch, each laid over as files (each lane changes only its own files against what A holds of it; `FLAGS.md` regenerated). What rowing meets in the build candidate B will be made from. Never to be taken from |

Both worlds, under their two names: **the Moanara Isles** (the default) and **`world=legacy`** (the
original island). Days are 02's calendar, made into a sea by 08: **2026-12-25** is today's, swell
0.49, Tidewater's own "Breezy"; **2026-12-19** is swell 0.23, 08's "Calm"; **2026-12-18** is a long
swell, 0.88. Of the 365 days of 2026 the calendar makes 129 calm, 188 breezy and 48 long-swell.

### What was found, in the order it was found

**1. The cards carried no sea condition, and 08 really does change the sea.** (Source, then the
page.) `row-sea.mjs cards` on A, Moanara, 2026-12-19: 08 had set "Calm" and said `world:weather
{ swell: 0.23 }`; all six rowing cards read `conditions: null`; the scull's regatta was composed as
a 110 s peak. `…-cards-moanara-calm-01`.

**2. Inside an outing no regatta could be finished.** (Source; Node against 02's own composer; then
by body in the page.) 02's `director/Outing.ts` ends an event when `r.t >= seg.seconds`, and
`compose.ts` gives a peak `clamp(S.peak, seconds[0], seconds[1])`: 110 s for the scull's card
(`[110, 330]`) and 90 s for the rowboat's (`[90, 300]`) in every swim and voyage (36 composed). By
body on 2026-12-09 the scull's 500 m took 117.6 to 147 s and the rowboat's 250 m 107.8 to 111 s.
**Played, A, the original island, 2026-12-25, by body through 02's own `cur-outing` policy with a
watch on the card (`row-director.mjs`; `open&length=swim&events=regatta`):** the director laid a
wandering 500 m course of its own from a gate at (41, 65) toward its anchor `wall`; the card raced
500 m straight on from that gate; the player, following the director's light as a player would,
was 57 m off her own lane; **the director ended the race at 110 s with 215 m to row: no mark, "The
race was left unfinished"**, and wrote the event down as done. `…-A-director-regatta-legacy-breezy-01`.

**3. A 500 m straight does not fit in the director's water at all.** (Source.) It gives an event up
when the player is more than 75 m from the course it laid for eight seconds, or, with no course,
140 m from the gate. Its anchors end at `offing`, z = 336; the float is at z = -2. The scull's bay
course runs to z = 560.

**4. In candidate A's interface a rower is shown as the dolphin, and no event shows its number.**
(The page: the recordings.) Through the whole race the frame says "Dolphin", counts strokes as
"kicks" and offers Kick and Dive; nothing says the clock, the place or the distance to the line.
The first is 07's and is mended in its follow-up `59b3ad1b` (the frame follows the body in the
bay). The second is not: 07's interface draws no `hud.number`, and during an event the director
puts the card's line in that slot and clears the cue. It is so for every lane's events, not only
rowing's. Asked of 07 and 10, and of Lekan (it is his approved design).

**5. In a build with 02's director of today, rowing had no water points.** (Source and the two
probes; Node.) Rowing asked for its two on a boat's first frame, after every module had installed.
With 02's `b1597358` the director takes what is left when it installs: the skim's 8, the current's
4, and rowing was refused on its first frame without a word (all five of 02's trials of A this
morning were in that state; nothing there was measuring a boat).

**6. A captured run on the box showed the default interface over a black window.** Astra's frame
draws the bay from the canvas it was mounted on, which the box never presents; the harness's mirror
paints under the interface, where the frame does not look. `row-picture.mjs` hands the mirror's
canvas to 07's frame through its own `remount`; every recording and still after 11:00 has the bay
in it.

### What was changed (all in rowing's own files)

| Commit | What |
|---|---|
| `e282de6b` | `craft/row/water.js` `reserve()`, `craft/row/module.ts`: rowing's two water-query points (`arcade:row`) are asked for **when rowing installs (order 30)**, once; a boat built with no module still asks lazily. Nothing else of the two points changes |
| `d1a82f77` | `events/row/course.ts`: `DIRECTOR_LINE` (02's anchors `mid`, `colonnade`, `bowl`, `mouth`, `offing`: 258 m, no anchor more than 2.8 m off the straight line between its ends, open water in both worlds) and `laneAlong()`. `events/row/events.ts`: a regatta's `course()` asks for that line by name (`via`), so the director's gate stands on it and the course it hands back IS the race; begun by the director the race is laid along that course, **250 m for both boats**; the rowboat's card says **140 s** (was 90); the scull's regatta says **`conditions: 'calm'`**, every other rowing card `'any'`; a 250 m time is kept as `regatta@250`, apart from the scull's 500 m best, and her crews are set against the par for the length rowed; both regattas are named "The regatta" (the length is said where the race is shown). `test/arcade/row/director.ts`, new |
| `e7156f1e`, `d7c044cf`, `d90b0116` | tools only: `row-sea.mjs` (`budget`, `cards`, `look`, `course`), `row-director.mjs`, `row-picture.mjs`, the outing with the whole fleet at the float |

**Not changed:** the boats, the stroke, the blades, the float, the camera, the pars, the crossing
and the power ten, the 500 m bay course and the stand-in runner (a build without a director plays
exactly as on 2026-12-09), the ocean, anything outside rowing's own directories.

### What a regatta inside an outing is now

The director's gate stands at its anchor `mid`, (2, 78), 80 m off the west end of the float, facing
out through the mouth of the bay. A boat rowed through it starts the clock (a flying start); four
lanes run 250 m to (12, 328); three ghost crews; place and time. The scull's par for 250 m is
71.5 s (half her 500 m par), the rowboat's 110 s. The director gives the scull 110 s and the
rowboat 140 s: a rower a quarter slower than par still crosses the line (89 s and 137 s). The
scull's is offered only on a day 08 has made calm; the rowboat's in any sea.

### What was played, in the order played

Every row: the build, the world, the day, what kind of evidence it is. "By body" is a synthetic
body through the real tracker chain with no key pressed (09's harness, 02's `cur-outing` as the
player); "keyboard, staged" is a boat put on a course through the page's own handles and rowed with
W: it shows how she looks and what the sea does to her, never that a body can row her. Results are
in `03-oars/.local/box/<run>/` on the Mac (reports, sheets, `result.json`); the recordings stay on
the box under `~/tidewater-store/work/09-lab-r2/runs/<run>/`.

| Run | Build, world, day | Kind | Result |
|---|---|---|---|
| `row03-A-budget-moanara-01`, `…-legacy-01` | A, both worlds, 12-25 | the page's own state, read | 62 of 64 before anything is boarded and with each of the seven craft in hand; by holder below |
| `row03-A-cards-moanara-calm-01` | A, Moanara, 12-19 | read | 08 set "Calm" and said so; every rowing card `conditions: null`; the scull's regatta composed, 110 s |
| `row03-A-director-regatta-legacy-breezy-01` | A, original, 12-25 | **by body**, recorded (the bay black in this one) | **FAIL, as found: the director ended the scull's regatta at 110 s with 215 m to row; no mark.** 48 strokes, 3.25 m/s; water over a deck end 7.1 % of looks (most 0.22 m); camera never under |
| `row03-A-course-scull-director-moanara-calm-01` | A, Moanara, 12-19 | keyboard, staged; 34 stills looked at | sea 0.5 to 1.6 m low to high in a 50 m stretch; deck end wet 5.1 % of frames (most 0.12 m); camera never under (least 0.95 m above its sea); the scull in sight in 34 of 34 |
| `row03-A-course-scull-director-moanara-breezy-02` | A, Moanara, 12-25 | keyboard, staged; 34 stills looked at | sea 0.9 to 2.4 m; deck end wet 9.5 % (most 0.17 m; 14 % in the worst 50 m); camera never under; in sight in 34 of 34, her stern deck cut by a crest in 2 |
| `row03-FX-director-regatta-legacy-calm-01` | FX, original, 12-19 | **by body**, recorded, sheet looked at | **PASS: third of four in 72.9 s over 250 m, one mark, in the 110 s given.** Gate (2, 78); 31 strokes, 3.43 m/s; 3.2 m off her lane at most; deck end wet 7.8 % of looks (most 0.19 m); camera never under |
| `row03-FX-director-regatta-boat-moanara-breezy-01` | FX, Moanara, 12-25 | **by body**, recorded, sheet looked at | **PASS: third of four in 113.6 s over 250 m, one mark, in the 140 s given.** 49 strokes, 2.20 m/s; sea -1.20 to 1.38 m amidships; camera never under |
| `row03-B-director-regatta-moanara-calm-01` | B, Moanara, 12-19 | **by body**, recorded, four frames looked at | **PASS: third of four in 72.7 s over 250 m, one mark, in the 110 s given**, with 02's timeout rule, 07's follow-up and 04's side in the build. 2.3 m from the line of the director's leg at most; deck end wet 6.5 % of looks (most 0.28 m); camera never under; the water query 63 of 64 through the race, the current holding its nine. The frame says "Single scull", counts strokes and offers Row; the director's line is shown before the gate ("The regatta. Through the gate to take it; go by to leave it.") and after the race ("Bring her home to the float, and raise both arms to step off."); nothing of the race is shown while it runs. Off the boat 124.8 s after the race; the outing ended by itself at 379 s of a planned 410 |
| `row03-B-director-crossing-moanara-breezy-01` | B, Moanara, 12-25 | **by body**, recorded, sheet looked at | **PASS: the scull's crossing rowed to its end inside an outing: 7.81 m a stroke, two marks, 53.9 s of the 60 s given.** The director's gate at (19, 67), its course 192 m toward `mouth`; 23 strokes at 3.37 m/s; 4.8 m from the line of the director's leg at most; deck end wet 9.0 % of looks (most 0.19 m); camera never under (least 0.92 m above); the water query 63 of 64. The frame says "Single scull" and shows the gate's line, "the far mark · 40 m" and a stroke count while it runs. Off the boat 104.5 s after it ended; the director's own record: ended by "arrived" at 415.5 s of a planned 510, the way home trimmed 100.2 s, the countdown never rose |
| `row03-B-director-powerten-legacy-breezy-01` | B, the original island, 12-25 | **by body**, recorded, sheet looked at | **PASS: the scull's power ten rowed to its end inside an outing, twice in one outing** (the director composed it before the peak and as the peak, 40 s given each time): **3.90 m/s at the tenth stroke, "10 of ten were full length", one mark, in 25.2 s; then 3.72 m/s, one mark, in 24.2 s.** The gate at (24, 68), a course of 110 m toward `bowl`; 3.8 m from the line of the director's leg at most; deck end wet 8.1 % of looks (most 0.26 m); camera never under (least 0.91 m above); the water query 63 of 64. The frame says "Single scull", shows the gate's line and a stroke count. Off the boat 41.3 s after the second; the director's record: ended by "arrived" at 502.8 s of a planned 590, the way home trimmed 94 s, the countdown never rose |
| `row03-FX-course3-scull-director-moanara-calm-01`, `…-breezy-01` | FX, Moanara, 12-19 and 12-25 | keyboard, staged, three rows each (101 and 102 stills) | the director's line: Calm 5.8, 3.7 and 2.2 % of frames with water over a deck end (3.8 % over the three; most 0.18 m); Breezy 8.4, 11.1 and 8.2 % (9.2 %; most 0.19 m). Camera never under in either |
| `row03-FX-look-moanara-breezy-01` | FX, Moanara, 12-25 | keyboard, staged; 19 stills and a 51 s film (on the box); 15 stills looked at | the loaded hull in a trough (sea -1.03 m), on a crest (+1.18 m) and beam-on to the sea; the catch (both blades buried, 180 N each); the extraction; W with A (port blade 2 cm, starboard 1 m: 7 N against 42 N: she turns to port) and W with D (the reverse: 64 N against 10 N); holding water (both blades square, 0.37 m/s). `dry: true` in all 19. Beam-on to the sea for 8 s: water over a deck end in 33 % of frames (most 0.29 m), as in December (29 %). **Four of the stills are useless and are my staging's, not the game's:** the free camera I placed "above" and "abeam" was under the water or in the dark in `02`, `10`, `12` and `14` |
| `row03-FX-cards-moanara-breezy-01`, `…-calm-01`, `…-breezy-rowboat-01` | FX, Moanara | read | **how the director sees the cards now:** today (Breezy, `world:weather` swell 0.49) with only the scull's regatta allowed: nothing composed, "no event could be offered: an easy swim"; the calm day (0.23): the regatta, 110 s; today with only the rowboat's allowed: the rowboat's regatta, 140 s, the outing 460 s |
| `row03-FX-course-scull-bay500-moanara-breezy-01`, `…-calm-01` | FX, Moanara, 12-25 and 12-19 | keyboard, staged, one row each (67 stills each; the 43 of the outer 320 m of the Breezy row looked at) | **the 500 m bay course, retested.** Breezy: 145.8 s; deck end wet 10.3 % (4 to 21 % by 50 m stretch; most 0.22 m); sea up to 2.4 m low to high in a stretch; camera never under (least 0.91 m above); **the scull in sight in 43 of 43 stills from 180 m to the line, her hull mostly behind a crest in 2**. Calm: 4.8 % (most 0.13 m); sea up to 1.65 m; never under |
| `row03-FX-course3-scull-director-moanara-longswell-01` | FX, Moanara, 12-18 (a long swell, 0.88) | keyboard, staged, three rows (99 stills) | **the long swell on the director's line: water over a deck end on 11.0, 12.7 and 12.2 % of frames (12 % over the three; most 0.31 m)**; the sea up to 3.4 m low to high within a 50 m stretch; camera never under (least 0.95 m above its sea); dry inside |
| `row03-FX-cards-moanara-longswell-01` | FX, Moanara, 12-18 | read | the day says "Overcast, a long swell running" (`longSwell: true`, swell 0.88; 08's name for the sea it made is still "Breezy"); `world:weather` said 0.88; with only the scull's regatta allowed the director composed **nothing** ("no event could be offered: an easy swim") |
| `row03-FX-course-scull-bay500-legacy-breezy-01` | FX, **the original island**, 12-25 | keyboard, staged, one row (66 stills) | **the 500 m bay course in December's own world, today's sea:** 145.8 s; deck end wet 11.8 % of frames (most 0.30 m); sea -1.33 to 1.60 m amidships; camera never under; dry inside. **The scull in sight in 42 of the 42 stills from about 165 m to the line (looked at, every one); her hull mostly behind a crest in 1 and cut short by one in 2 more; no still without the boat** |
| `row03-FX-course2-scull-director-legacy-calm-01`, `…-breezy-01` | FX, the original island, 12-19 and 12-25 | keyboard, staged, two rows each (66 stills each) | the director's line in the original island: Calm 6.8 and 5.7 % (6.2 %; most 0.28 m); Breezy 9.6 and 12.7 % (11.2 %; most 0.25 m). Camera never under in either |
| `row03-FX-look-legacy-breezy-rowboat-film-01` | FX, the original island, 12-25 | keyboard, staged; 19 stills and a 51 s film (on the box); 12 stills and a sheet of 16 frames cut from the film looked at | **the loaded rowboat in today's sea** (head-on -1.24 to 1.11 m amidships): in a trough from the quarter, on a crest from the player's camera, from abeam and from the quarter, and beam-on to the sea; the catch (both blades buried, 120 N each); the extraction (both blades clear and level); W with A (port blade 2 cm, starboard buried: 5 N against 59 N) and W with D (the reverse: 42 N against 4 N); holding water (both blades buried, -28 N each, 0.69 m/s). `dry: true` in all 19, and in every picture that looks into her from behind and above her planks, thwarts and stretcher are dry. The film, at the speed it happens: straight on at 6.6 to 7.4 km/h, one oar lifted clear and she turns, the other, then hold water from 5.7 to 1.9 km/h in about two seconds, and at rest. She reports no sea against her deck ends (she floats on one point), so no share of wet frames can be said for her. **Four stills useless, as in the scull's look and for the same reason** (`02`, `10`, `12`, `14`: the free camera had flown on; mended in `69ac1e39` for later runs) |
| `row03-FX-course-rowboat-director-moanara-longswell-01` | FX, Moanara, 12-18 (the long swell) | keyboard, staged, one row (58 stills, not looked at) | the rowboat on the director's line in the long swell: 127.1 s for the 250 m at 2.0 m/s; the sea -2.0 to 1.38 m amidships (3.4 m low to high within one 50 m stretch); roll up to 9.6 degrees, pitch 11.1; camera never under (least 0.96 m above); dry inside |
| `row03-FX-cards-moanara-longswell-rowboat-01` | FX, Moanara, 12-18 | read | on the long-swell day with only the rowboat's regatta allowed the director composed **the rowboat's regatta, 140 s, the outing 460 s**: the rowboat races in any sea, the scull only in a calm |
| `row03-FX-cards-moanara-breezy-nodirector-01` | FX, Moanara, `?noCurrent` | read | with no director: rowing's own start is offered (`rowEvents.director: false`); **nobody publishes the day, so 08 makes no sea of it: no `world:weather`, `arcade.bay.world()` null, whatever `date=` says** (the bay has the vendored default sea) |
| `row03-B-budget-moanara-01` | B, Moanara, 12-25 | read | **63 of 64** in every state: `arcade:row` 2 at points 52 and 53, `current` 9 at 54 to 62, no `flight-skim`; `state().current.sea.slots` 9; no refusal on the console |

### The water query (settled with 04; `COORDINATION/DECISIONS.md`, 2026-12-25 10:58)

The engine answers 64 points a frame and throws when asked for more. Measured by holder in the page
(`row-sea.mjs budget`: the engine's own `query.slots`, and for each holder how many of its points
were asked at a NEW place in each of 180 frames), before anything is boarded and with each of the
seven craft in hand in turn (boarded through the fleet's own `board(id)`; a rowing boat then rowed
six seconds by the keyboard):

| | Candidate A (both worlds) | FX (A with this branch) | B (with 02's tip and 04's side) |
|---|---|---|---|
| The engine's own (the camera, `boatHull` 32, `whale`, `player`, `wildlife` 8, `bobber`) | 44 | 44 | 44 |
| `dolphin` | 1 | 1 | 1 |
| `arcade` (the fleet: one a craft) | 7 | 7 | 7 |
| `arcade:row` | 2, asked last (a boat's first frame) | 2, asked at install, before the skim | 2, at points 52 and 53 |
| `flight-skim` | 8 | 6 (its own rule: twelve less four) | none (it borrows the current's last eight while an aircraft is low) |
| `current` | refused (asked for 9) | refused (asked for 9; candidate A's director) | 9 |
| In all | 62 | 60 | 63 |
| Holders asking at a new place per frame, at rest | 5 (43 points) | | 6 (52 points) |
| … with a rowing boat in hand | 7 (46 points) | | 8 (47 points) |
| … with an aircraft or an animal in hand at its berth | 5 (43 points) | | 6 (44 points) |

Rowing's two are one pair for both boats, shared in time (`craft/row/water.js`): with nobody aboard
the scull's two END points at her berth have them every answer; with a boat in hand they alternate
with her two blades (ages of 0 and 1 answers, measured). **What changed today is only WHEN they are
asked for** (`e282de6b`): at rowing's own place in the order of installation, so that they no
longer depend on who comes later. The count never moved while any craft was boarded or rowed.

### The calm condition, honestly

The scull's regatta carries `conditions: 'calm'` because the brief asks for the rough-water problem
of 2026-12-09 to be answered by lanes or weather, and because 08's long-swell days (48 a year)
raise the sea well above the default. But what was measured today does not show a dry shell on a
calm day:

| Sea (08's own, by date) | How | Water over a deck end, share of frames | Most | The sea under her, low to high |
|---|---|---|---|---|
| Calm, 12-19, Moanara, the director's line | keyboard, one row | 5.1 % | 0.12 m | up to 1.6 m in a 50 m stretch |
| Breezy, 12-25, Moanara, the director's line | keyboard, one row | 9.5 % | 0.17 m | up to 2.4 m |
| Calm, 12-19, original island, the director's line | by body, the race | 7.8 % | 0.19 m | 1.47 m over the race |
| Breezy, 12-25, original island, the director's own course in A | by body, 110 s | 7.1 % | 0.22 m | 1.82 m |

One row is one minute of one sea, so the lane was then rowed three times in each (the same boat,
keyboard, 3.45 m/s, the Moanara Isles, the director's line):

| Sea | Row 1 | Row 2 | Row 3 | The three | Most | With the first single row |
|---|---|---|---|---|---|---|
| Calm (12-19) | 5.8 % | 3.7 % | 2.2 % | 3.8 % | 0.18 m | four rows 2.2 to 5.8 % |
| Breezy (12-25) | 8.4 % | 11.1 % | 8.2 % | 9.2 % | 0.19 m | four rows 8.2 to 11.1 % |
| Long swell (12-18) | 11.0 % | 12.7 % | 12.2 % | 12.0 % | 0.31 m | (rowed in the afternoon) |

The same line in the original island, two rows each: Calm 6.8 and 5.7 % (6.2 %; most 0.28 m);
Breezy 9.6 and 12.7 % (11.2 %; most 0.25 m).

Every calm row is below every breezy row, and every breezy row of the Moanara Isles below every
long-swell row: **on a calm day water comes over her deck ends about half as often as on an
ordinary day and a third as often as in a long swell (about 4 %, 9 % and 12 % of frames in the
Moanara Isles; 6 % and 11 % in the original island), not never**, and no deeper or shallower to
speak of (most 0.13 to 0.31 m). On the 500 m bay course, one row each: 4.8 % against 10.3 % in the
Moanara Isles, 11.8 % in the original island in today's sea. By body the share is higher than by
keyboard in the same sea (6.5 and 7.8 % on the calm day). What grows most with the day is not the
share but the sea itself: up to 1.6 m low to high in a 50 m stretch on the calm day, 2.4 m on
today's, 3.4 m in the long swell. So the condition halves the fault it was asked to answer and
removes none of it. 02's contract has two values only (`'calm'`: swell 0.3 or under; `'any'`):
there is no "not in a long swell". Whether halving it is worth offering the scull's race on 129
days of the year instead of 365 is put to Lekan (`LEKAN.md`). It stays in, as the brief asked.

### A result for every ID of the brief

**K034 (Partial): keep the scull visible through crests and offer suitable water for a long regatta.**
*Tested at:* candidate A `65368d37` (before) and A with `game/03-oars` `d1a82f77` (after), both
worlds. *Route:* a director's outing with the scull's regatta as its peak
(`?open&length=swim&events=regatta&date=…`), by body; and the lanes rowed by keyboard for the sea.
- *Reproduced (before):* water over a deck end in 7.1 % of looks in today's sea by body, as in
  December (6 to 7 %); and, new, the race could not be finished inside an outing at all.
- *Suitable water (after):* the race is rowed down the director's line, 250 m, and finished (third
  of four in 72.9 s and 72.7 s by body). It is offered on calm days only. **The 500 m is not
  offered where there is a director**: Lekan's decision.
- *Visible through crests:* on the director's line the shell was in sight in 68 of 68 stills from
  the player's camera (34 in a calm, 34 in today's sea; her stern deck cut by a crest in 2), and the
  camera was never under its own sea in any measured frame of any run today (least 0.83 m above).
  The camera was not changed. **December's "one frame in ten without the boat" on the open-sea leg
  of the 500 m bay course was NOT reproduced:** rowed again today in today's sea (the Moanara
  Isles, keyboard), she was in sight in 43 of 43 stills from 180 m to the line, her hull mostly
  behind a crest in 2 of them (and once more in a staged still at the same place). **And in
  December's own world, the original island, in today's sea: in sight in 42 of 42 stills from
  about 165 m to the line, her hull mostly behind a crest in 1 and cut short by one in 2 more.**
  That is not the same as cured: it is a keyboard and not a body, 43 and 42 stills against
  December's 48, and the box's 11 to 23 frames a second. Nothing at a real frame rate has been
  seen by anybody. The camera was never under its own sea in any measured frame of any row, in a
  calm, on today's sea or in the long swell (least 0.83 m above).
- *Wet ends:* halved on a calm day, not cured (about 4 % of frames against 9 % by keyboard on the
  director's line, three rows each, and 12 % in a long swell; 6 % against 11 % in the original
  island; 6.5 to 7.8 % by body on the calm day). The sea is not altered
  and no weather is hidden: only the scull's regatta asks for calm, and by the director's own
  rule, read in the page, it is composed on the calm day and not on today's nor on a long-swell
  day, while the rowboat's is composed on both of those.
- *Next dependency:* Lekan on the long regatta and on the calm condition; a person at a real frame
  rate for the camera in the open sea.

**K030 (keep): the selected wooden rowboat and single scull, moving oars, sliding seat, dry
interiors.** *Not changed today* (no file of the boats, their models or their float was touched).
*Seen today, at A and at A with this branch:* both boats boarded by both arms from the water with
the whole fleet at the float and rowed by a synthetic body in both worlds (the three regatta runs);
`dryInside: true` on every measured frame of both keyboard rows (the hull mask on); in the sheets
and frames looked at, the scull's deck white from stem to stern with her rower and both sculls
working, and the rowboat with her planks, thwarts and oars; and the staged stills of the loaded
scull in a trough, on a crest and beam-on to today's sea (`row03-FX-look-moanara-breezy-01`,
`dry: true` in all 19); **and the same of the loaded rowboat in the original island**
(`row03-FX-look-legacy-breezy-rowboat-film-01`: `dry: true` in all 19; her planks, thwarts and
stretcher dry in every picture that looks into her from behind and above, in a sea of -1.2 to
1.1 m), with a film of each boat at the speed it happens. On every measured frame of all eleven
keyboard rows (a calm, today's sea, the long swell; both worlds) `dryInside` was true. *Not seen
when this was written:* straight down into either boat from above, and the scull's sliding seat
close up (the first stills from above were of the sea: the free camera had flown on; a second
set is queued, `row03-FX-above-…`). The December proof (five rounds of stills at `ec0ec280`)
stands for what was not looked at again.

**K031 (keep): hands coupled to blades; length, hinge, steadiness and an earned power ten
rewarded.** *Not changed today.* *Seen today:* by body, strokes made by the body 94 and counted 95
in the scull's outing; 31 strokes over 250 m at 3.43 m/s; the boat's stroke count and the
tracker's agree; by keyboard, staged, in BOTH boats, the catch, the extraction, a starboard-only
and a port-only pull and hold water, as stills from the player's camera with the blades' depths
and forces beside each, and as a film of each boat at the speed it happens (looked at as a sheet
of 16 frames cut from each on the box): on one side only the outside blade pulls (the scull 42 N
against 7, the rowboat 59 N against 5) and she turns toward the light blade; holding water takes
the scull from 9.6 to 0.9 km/h and the rowboat from 5.7 to 1.9 km/h in about two seconds. **The power ten by body in the game that has a director (B, the original island, today's sea):
earned and rowed twice in one outing, 3.90 and 3.72 m/s at the tenth stroke, "10 of ten were full
length", a mark each** (`row03-B-director-powerten-legacy-breezy-01`). *Not seen today:* the
tiers of the run in free rowing by body in today's builds (the free outing with the whole fleet
is queued), and whole or half strokes (the December policies `row-outing-whole`, `-lazy` were
not played again). The December proof (the closed loop and twelve policies at `ec0ec280`) stands
for the grammar itself; the checks that hold it (275 of rowing's) pass at the tip.

**K033 (keep): the crossing, the power ten and the regatta available on both boats with meaningful
scoring.** *It was not intact in candidate A, and that is the finding of the day:* the regatta
could not be finished inside an outing in either boat. *Now:* both regattas finished and marked by
body (above). *The crossing and the power ten inside an outing:* by 02's own composer in Node they
are given 60 to 70 s and 50 to 70 s, and their own courses scale with the time given
(`course(seconds)`). **The scull's crossing was played by body under the director, in the build
with the final 02, 07 and 04 (B), the Moanara Isles, today's sea: rowed to its end in 53.9 s of the
60 s given, 7.81 m a stroke, two marks** (`row03-B-director-crossing-moanara-breezy-01`).
**The scull's power ten the same way, on the original island: twice in one outing, a mark each
(3.90 and 3.72 m/s at the tenth stroke, 25.2 and 24.2 s of the 40 s given)**
(`row03-B-director-powerten-legacy-breezy-01`). The rowboat's regatta by body is above (FX);
the rowboat's crossing and power ten inside an outing, and her regatta with 02's timeout rule in,
were queued on the box when this was written (16:45 EST; `.local/logs/queue-5.log`). *Meaningful to the
player:* the mark and the place are published and kept as before; in the default interface they
are not shown while the event runs (07's, asked).

### What failed, was skipped or was not tested

- **The box's two play slots.** Seven to nine sessions were playing there; a slot took 10 to 35
  minutes to come by each time (the lock is not first come, first served). Everything marked
  "queued" above waited on that, and nothing was run on the Mac instead.
- My first captured run showed the interface over a black window (found by looking; mended).
- My first write of the way-home figures in `DECISIONS.md` was from memory of the contact sheets
  and wrong; corrected there from the runs' phase records.
- `check.sh` on the box cannot see four test files of other lanes (the box's layout); the whole
  suite was run there with linked paths kept instead.
- The private real tapes are on the Mac only: 14 of rowing's stroke checks and five golden streams
  were run there (`check.sh` on the branch), not on the box.
- Not looked at, as in December: `?noArcade` beside the pristine build; Safari; anything by a person.
- The scull's licence is still unknown.

### For First Light

`HANDOFF-10.md` in the run folder (`~/Downloads/Context Dumps/2026-12-25/Tidewater 03 Oars - stage
B of the 24 December pack (2026-12-25)/`): which commits, with whose, what changes for a player,
what is another lane's, and the three commands that show it.

## The record of 2026-12-06 to 12-09, as written

Prompt 03 of the Tidewater game package (v2; continued under v3's note of 2026-12-09). Claude
Fable 5.2, no helpers. Worked 2026-12-06 07:39 to 13:55 EST, 2026-12-08 09:00 to 09:20 and 18:00 to
20:55, and 2026-12-09 from 03:55. Branch `game/03-oars`, from `game-keel-v1`. I pushed nothing.

**Read this first.** The code, the models and 249 mechanical checks of rowing's own are done.
**Played by body in the page and passing:** an outing (board, row round a mark, come home, step
off) in the scull, in the rowboat, seated, with whole strokes and with half strokes; the crossing
(and in half strokes: no mark, as it should be); the power ten for a regular rower and for a
whole-stroke one; the regatta in the scull, in the rowboat and seated. All twelve `row-*` policies
and Keel's five, at or after the last change that could touch them. **Looked at:** five rounds of
staged stills (260), then **recordings** of the outing and of the regatta by body (made on the
box, through 04's frame mirror), looked at as contact sheets and frame strips; where a picture
could not settle a question, a measurement in the page. What the looking found, including what I
got wrong, is in "Level 3". **What is left is for a person** (the lines are in
`COORDINATION/HUMAN_TEST_ADDITIONS.md`), and three things I know are not right yet: in the open
sea the chase camera still loses the shell behind a crest in about one frame in ten; she ships
water over her deck ends out there 6 to 7 % of the time; the scull's licence is unknown.

## What was built

### 1. Two real boats, dry

| | Rowboat | Single scull |
|---|---|---|
| File | `public/models/arcade/row/rowboat.glb` | `public/models/arcade/row/scull.glb` |
| Size | 4.06 m × 1.29 m, 8,560 triangles, 5 draw calls, 0.89 MB | 8.05 m × 0.32 m, 43,324 triangles, 12 draw calls, 0.92 MB |
| Source | lab package `wooden-rowboat-with-oars--f9128bdf` (assetfactory, Sketchfab Standard, cleared) | lab package `narrow-rowing-shell-model-downloads--d68f2260` (**author and licence unknown: flagged**) |
| Oars | two working oars 2.42 m at the forward station, a spare pair shipped along the thwarts | two sculls 2.91 m on riggers, a seat sliding 0.655 m |

- `src/arcade/craft/row/assets/convert-boats.mjs` makes both files from the lab packages: every
  static part baked into one mesh per material, each oar on named pivots (swing, lift, feather)
  at its oarlock, the seat on its slide, textures slimmed, and a closed **hull volume** made from
  the hull's own sections. `rig/rowboat.json` and `rig/scull.json` hold what was measured.
- `RowModel.js` draws them through Tidewater's engine with their base colour, normal and roughness
  maps (the seaplanes' loader reads base colour only: a request to 04 is filed).
- **No water inside the hull.** Tidewater's renderer already discards the sea behind the nearest
  face of any registered closed volume (`SceneRenderer.addHullMask`): it is how the lobster boat
  stays dry. The stand-ins never registered one. Each boat hands its hull volume to it.
  **Until `91eada8` this did not happen in a page:** the craft are built while the page loads,
  before the host has made its renderer, so the volume was never handed over and the sea was drawn
  in the scull's cockpit (the rowboat's floorboards sit above the waterline, which is why the first
  stills looked dry). The first outing by body found it: the boat's own telemetry said `dry: false`.
  The volume is now handed over on the first frame that finds a renderer, and a check builds a
  craft in the host's order.
- **How they float** was chosen against Tidewater's own sea, measured in the page and kept as a
  recording (`test/arcade/row/sea/breezy.json`). The game starts in the vendored "Breezy" sea
  state: 0.4 m either way at the float and in the inner bay, **a metre either way** further out,
  with a chop steep enough that one point's slope reaches 20 degrees. What that needed:
  - The float spring is damped against the sea's own rate of rise, not against a fixed frame: she
    lagged the swell by up to 20 cm, more than a shell's freeboard. Now under 5.
  - The fleet gives each craft the sea at one point. The shell takes two more of her own, 0.42 of
    her length toward bow and stern: she rides the higher of the sea amidships and the sea at her
    ends, trims along her ends, and takes the mean of the three slopes across her. Laden she draws
    11 cm; empty at her berth 5. Rowing takes 2 of the water query's 64 points in all (shared with
    the blades: below), and the game with every prompt's craft takes exactly 64: if rowing's are
    refused she floats on the one.
  - Against the recording, laden: **no water over her deck anywhere along her at the float or in
    the inner bay.** In the outer bay she ships water over her ends 3 % of the time head-on (at
    most 4 cm) and 29 % beam-on: an 8 m straight hull cannot lie dry in a sea that curves half a
    metre under her. When it happens spray is thrown, and the telemetry says so (`deckSea`).
  - A rower keeps a boat on her feet: with someone aboard she takes 0.3 (scull) or 0.45 (rowboat)
    of the sea's slope as heel. The rowboat, on the fleet's one point, takes 0.6 of it as trim.
- **The blades meet the water where the water is.** The dip angles were right only for a boat
  lying level at her design draft: under way in a sea one blade rowed the air and the other dug
  (the first stills of her under way). Each blade is now set every frame against the sea, by its
  tip: 32 cm under for the pull in the scull and 33 in the rowboat (the oar slopes down to its tip
  and a squared blade stands 10 cm above its own axis, so that is a blade covered), 16 cm clear
  for the recovery. **Which sea:** the sea at the blade itself. The sea 2.7 m out from a hull
  differs from the sea amidships by 9 cm rms in the inner bay and 15 to 24 further out, and with
  the blades set by the sea amidships some of a squared blade showed in 21 to 44 % of the pull
  (measured in the page). The water query has no points to spare, so rowing's one pair is shared
  in time (`craft/row/water.js`): toward the shell's bow and stern, and at the two blades of
  whichever boat is being rowed, each getting every other answer. **Measured in the page at the
  last commit**, rowing both boats in the inner bay with the sea asked for at each blade: the tip
  33 to 36 cm under its own sea, give or take 6; a squared blade's upper edge 4 to 7 cm under on
  average; some of the blade showing in 11 to 15 % of the pull and more than 5 cm of it in 0 to
  3 % (it was 18 to 35 % by the sea amidships); on the recovery no blade touched the water. If
  the query is full, the blades go by the sea amidships and are buried deeper the rougher it is.
- **A resting rower lays the blades on the water**, and they hold her: 0.13 m/s of drift in a
  7 m/s breeze dead astern. The wind a rowing boat feels is half of Tidewater's (the wind at the
  water in the lee of the island). With the whole of it a rower paddling gently in was blown away
  from the float.
- **With the free camera out (F)** a boat with her rower aboard stays where she is. The fleet
  updates its craft in hand as "not active" then, and she was being hauled back to her berth.
- Berths: both lie 0.95 m off the float's shore edge (the scull's riggers reach 0.79 m). The rowboat
  takes x 39.5 to 43.5 (the stand-in took 39.7 to 43.3).
- The rower is still the lay figure, hidden when nobody is aboard. It was not polished.
- Credits, licences, what was changed: `public/models/arcade/row/CREDITS.md`.

### 2. The stroke, read honestly (`packages/body-input/src/stroke.ts`, detector v2)

Opt-in (`cfg.stroke.v2`); with it off the 23 golden signal streams are byte-identical.

| | At the tag | Now |
|---|---|---|
| Performer tape: six pulls with rests | 10 counted, 45 to 59 a minute | **6 counted, 21 to 32 a minute** |
| Fast tape: about 24 strokes at about 50 a minute | 23 | 24, 44 to 55 a minute |
| Synthetic 18, 22, 26, 30, 36 a minute | (correct) | counted exactly, rate within 1 |

What was wrong: the four extra counts were wobbles of the hands' depth during the reach (0.12 to
0.24 arm lengths against real pulls of 0.36 to 0.67), let through by a fixed 0.06 hysteresis, and
the rate was averaged over them. What v2 does:

- **Reads the hands along a stroke line that mixes the picture plane with depth.** On both real
  tapes the wrists' height in the picture carries the stroke as clearly as their depth does (the
  picture-plane signal alone counts 6 and 24). The line starts as an even mix and turns toward how
  this player actually rows.
- **Every threshold is a fraction of the player's own reach** (calibrated, or learnt from their
  longest recent strokes, never less than 0.7 arm lengths). Arm length is measured from the bones:
  the pipeline's own was 0.41 m for a 0.57 m arm when "neutral" was taken mid-stroke.
- A pull is timed from when the hands leave the catch; it is confirmed when the hands start forward
  again or have rested 0.45 s at the finish; a pull in two stages is one stroke.
- Each stroke carries `length` (against the reach), `hinge` and `quality` (0..1).
- **The hinge is measured in the picture and only asked of a player whose legs are in view:** how
  far the shoulders drop toward the ankles. Trunk rock toward the camera is depth, and on the
  performer's tape (legs straight throughout) the depth of her trunk swung 18 degrees with her
  arms. Seated, or framed from the waist up, quality is length and steadiness alone.
- `phase` is measured from where the hands are, so a boat can put its blades there.
- Hands above the shoulders are a gesture (boarding, stepping off), never a stroke.
- `stance: 'side'` reads the reach across the picture (see "Side-on").

The pipeline edit (20 lines in a frozen file) is its own commit, `456d5ac`.

### 3. The blades go where the hands are (`RowPhysics.ts` `rowerFollow`)

By body the oars no longer run a stroke cycle at the tracker's rate: the oar's angle is the hands'
own progress along the reach. A slow pull is a slow blade, half a pull is half an arc, one stroke is
taken per stroke made, and the blade is in the water only while it outruns the water. The keyboard
keeps the stroke cycle, and every existing physics check holds unchanged. Oar geometry in the
physics is now measured from the two models (differences of a few centimetres).

What the closed loop found and changed (8 December):

- **Steering.** More pressure on the outside blade does almost nothing at speed (5 degrees a
  second under a full lean). A lean now lightens the inside blade in proportion, and between pulls
  a lean trails the inside blade: 3, 8 and 12 degrees a second at a lean of 0.3, 0.6 and 0.9.
- **Hold water** swung a buried blade to its place and rowed her 1.26 m; the blades now swing in
  the air and are then buried. A wet blade is held where it is until it is out.
- **The blades' release is published** (`row:release { craft, speed }`), for sound: by body a
  stroke is counted about 0.4 s after the blades come out, when the tracker is sure of the finish.

### 4. The grammar: run, and the power ten (`run.ts`)

- **Run** is one number, 0..1, in three tiers, published as `row:run { craft, tier }`. Each counted
  stroke moves it toward that stroke's quality. Whole steady strokes reach the top tier in nine
  strokes; full-length strokes with the arms alone (legs in view) settle in the second; half-length
  never passes the first; stopping drains it in about eight seconds. At full run the hull's
  resistance is 86 % of its own: she carries further between strokes.
- A stroke's quality also sets how much of a person's force the blades are given: a whole stroke
  all of it, arms-only about half, half-length a fifth.
- **The power ten** is armed by the top tier and begun by lifting the rate (or by its event, or
  the button): one stroke at 1.18 times the rate she was armed at, or two averaging 1.1 times; the
  stroke that lifts it is the first of the ten. (Measured against a rate that kept following the
  player it began nine seconds late.) Ten strokes, each scored on its length, full-length ones
  given 22 % more force; the number is her speed at the tenth, published stroke by stroke as
  `row:powerten`. It spends the run.
- Every counted stroke is published as `stroke { craft, force, quality, rate, tier, length }`.

### 5. Three events, and how they start (`src/arcade/events/row/`)

| Event | Number | Marks (scull / rowboat) |
|---|---|---|
| **The crossing**: long steady strokes to a far mark found in open water ahead (a named place when one is in reach) | metres made good for every stroke | 6, 7.8, 9.2 / 3.6, 4.8, 5.8 |
| **The power ten** | her speed at the tenth stroke, m/s | 3.4, 4.0, 4.4 / 2.0, 2.5, 2.6 |
| **The regatta**: 500 m (scull) or 250 m (rowboat) in lanes, a flying start, three ghost crews | place, and time | first three marks, second two, third one |

- Six cards are registered with the kernel (`crossing`, `power-ten`, `regatta`, and `…:rowboat`),
  with the optional extras 02's director understands. Handed the director's context, the crossing
  rows to the end of its course and the regatta rows a lane straight on from its gate when that
  line is open water.
- **Until the director exists** a small runner stands in: a **day gate** off the west end of the
  float begins the day's event when a boat is rowed through it (they take turns by the date;
  `?rowEvent=` names one); the bar carries a button for each; 1, 2, 3 on the keyboard; `?rowBegin`
  for tests. It stands down when `arcade.director` exists.
- The regatta course starts 60 m off the float's west end and runs straight out through the mouth
  of the bay: at least 3.5 m of water across four lanes, checked against Tidewater's own terrain.
- Ghost crews: one goes out hard and fades, one holds the base time (the player's own best once
  there is one, by name), one comes through late. `arcade.rowCourse.addRival(boat, name, run)`
  takes 09's rivals in 02's ghost format.
- The pars are **set from the closed loop in Node** (table below), not yet from runs in the page:
  a regular rower earns one or two marks, a whole-stroke rower three, a seated one three.

### 6. Calibration (`craft/row/calibration.ts`)

The player's reach (a moving 80th percentile of their last sixty strokes) and comfortable rate,
kept in the progress document's `row` section and given to the tracker when they board. When 01's
calibration object is in the build, `arcade.verb.calibration().extra.row` (`reach` or
`strokeLength`, `rate`) is read instead. `ROW_TRIAL` is the step rowing adds to the sea trial.

### 7. Seated play

- Framed from the waist up the stroke is read the same way, and the hinge is not asked for: a full
  steady arm stroke earns full quality (0.99 on the synthetic body, 0.8 to 0.95 on the fast tape,
  whose rower is framed from the knees up).
- **Hold water is now "arms out wide"**, which a seated rower can do. Sitting down low still does
  it for a standing one (the control that existed).
- Boarding and stepping off (both arms up) and lean to steer are unchanged.

### 8. Seats and grips, for prompt 12

`craft/row/boats.ts`: `seatOf()`, `feetOf()`, `gripAt()`, `anchorsOf()`; in a page
`window.__ARCADE.state(['row']).row.anchors` (model frame) and `.now.grips` (world, this frame).
The rower faces the stern. Checked: a 0.5 m trunk on the seat reaches the handles within 0.72 m of
the shoulder at the catch and at the finish, in both boats.

### 9. A sense of speed

The chase camera under way is low and close (scull 6.4 m back, 1.25 m up; nearer and lower with
speed; field of view 62) with a soft follow, so the hull is seen to pull away on the drive. Near the
float it rises to 2.7 m and 7.5 m back, because the fleet's camera is not kept out of the float.
A bow wave peels off the stem above 1.4 m/s; each catch throws a splash, each release leaves a
puddle, and white water is left where a pulling blade's loom enters the sea. Splashes are put at the sea's own
height where they are: `ctx.waterH` is the sea at the camera, up to a metre off in this sea.
Looked at in stills: the scull from astern reads as a boat being rowed, hull and rower centred,
horizon level. Speed itself cannot be judged from stills. A rowing boat counts as home within
23 m of her berth (the fleet's default is 16).

### 10. Side-on

`?rowStance=side`: the reach is read across the picture, the trunk's swing counts as a hinge, and
because a lean is then toward the lens the boat holds her own course (or steers for the event's
mark) and a lean only nudges it. On a synthetic body it reads a steady 24 a minute exactly. **No
real footage of side-on rowing exists**, so whether it "reads far better" is not known; facing and
lean-to-steer are the default, as asked.

### Not built

- The kayak (left for prompt 13, as the prompt allows).
- A fourth event. A landing event (bring her alongside and stop on a mark) would suit the trailed
  blade and hold water.

## Evidence

### Level 1: mechanical correctness

`tools/arcade/check.sh`: all pass at `01f0db0`. On the Mac: types, unit 101, controls 99, arcade
441 in 18 files, golden signals 23 of 23, kick v2, local assets, 23 flags. On the box (where the
checks now run first, in a copy of the worktree in the store's work area): the same, with 427
arcade checks and 18 of 18 golden streams, because the private real tapes stay on the Mac; the
three tape-reading tests are then run on the Mac alone. Rowing's own are 249 in seven files:

| File | Checks | What it shows |
|---|---|---|
| `test/arcade/row/stroke.ts` | 37 | Both real tapes (skipped when absent) and synthetic bodies: 18 to 36 a minute, half-length 0.59, a flick is nothing, the hinge seen with knees bending and not without, waist-up framing, side-on, dropouts, a hesitation, a two-stage pull, arms up, leaning, squats |
| `test/arcade/row/physics.ts` | 12 | Keel's checks, unchanged: 2.92, 4.03, 4.74 m/s at 20, 28, 36 a minute |
| `test/arcade/row/follow.ts` | 20 | By body 3.31, 4.17, 4.46 m/s; a surge within each stroke; a rest at the finish is not a brake; the turn under a lean and under a trailed blade; hold water does not row her |
| `test/arcade/row/run.ts` | 24 | The tiers, the drain, the power ten and what begins it |
| `test/arcade/row/events.ts` | 55 | The courses against the real terrain, the far mark, ghost crews, each event from begin to end, the director's context, rivals |
| `test/arcade/row/boats.ts` | 40 | The files the engine can read, real scale, closed hull volumes inside the skin, the physics told about the drawn oars, seats and grips, calibration |
| `test/arcade/row/headless.ts` | 61 | **The closed loop:** a synthetic body, through the harness's performer, the tracker's continuity filter and the real body-input chain under the rowing profile, drives the real craft class and the real event classes on the real terrain, with no renderer. Each kind of rower; steering to a mark; hold water; each event from its gate to its end; the three moments of a stroke; the host's build order; **Tidewater's own recorded sea under both boats**; both blades reaching the water heeled and riding high, and each under its own sea when the sea differs from side to side; the two water points taking turns; the breeze; the free camera; the chase camera kept above the sea round her |

**The closed loop's numbers** (these are what the pars are set from):

| 75 s of straight rowing | Speed, m/s | Tier | Strokes counted of made | Quality | Metres a stroke |
|---|---|---|---|---|---|
| Scull, regular (arms and trunk, legs in view) | 3.45 | 2 | 32 of 33 | 0.70 | 7.6 |
| Scull, whole strokes | 3.90 | 3, a ten armed | 29 of 30 | 1.00 | 9.0 |
| Scull, half-length ("lazy") | 2.01 | 1 | 32 of 33 | 0.42 | 4.4 |
| Scull, seated (waist up) | 3.87 | 3, a ten armed | 30 of 30 | 1.00 | 9.2 |
| Rowboat, regular | 2.21 | 2 | 32 of 33 | 0.70 | 4.8 |
| Rowboat, whole strokes | 2.41 | 3, a ten armed | 29 of 30 | 1.00 | 5.6 |

| Event, by body, in the closed loop | Result | Marks |
|---|---|---|
| Crossing, scull, regular | 8.87 m a stroke, there in 100.7 s | 2 |
| Crossing, scull, half-length | 4.62 m a stroke, 164.5 s | 0 |
| Crossing, rowboat, regular | 5.59 m a stroke, 106.1 s | 2 |
| Power ten, scull: regular / whole / seated | 3.76 / 4.64 / 4.43 m/s at the tenth, ten of ten full-length | 1 / 3 / 3 |
| Power ten, rowboat, regular | 2.39 m/s | 1 |
| Regatta, scull 500 m: regular / whole / seated | 143.7 s, third / 125.3 s, first / 121.1 s, first (crews at 150.2, 143.0, 135.9) | 1 / 3 / 3 |
| Regatta, rowboat 250 m, regular | 111.2 s, third (crews at 115.5, 110.0, 104.5) | 1 |

Never more than half a lane off the lane in any regatta; three ghost crews drawn as markers in each.

### Level 2: automated play, in the page

All by a synthetic body through the real tracker chain (`--inject`), no key pressed, no test hook,
uncaptured, on the MacBook M5 (WebGPU, Metal) unless the row says the box (its AMD card, through
04's `fly-box.sh`; 27 to 44 frames a second with the card shared). Every one was taken with other
sessions playing, so **none of the frame rates is a product number.** Every run of 9 December
reports the hull mask on, the boat's stroke count equal to the session's, and no kick counted
aboard.

| Policy | When | Result |
|---|---|---|
| `tw-row` (Keel's) | 12-06 13:21 | **FAIL**: boarded, stroke read right, could not steer |
| `tw-row` | 12-08 18:10 | **FAIL**: rounded the mark in 28.9 s, stopped 17.4 m from her berth and was not offered the step off |
| `tw-row` | 12-08 18:15 | PASS: out in 29 s, back in 37.2 s, stepped off, 4.15 m/s at best, 27 strokes |
| `tw-row-boat` (Keel's) | 12-08 18:17 | PASS: out in 45.1 s, back in 42 s, 2.54 m/s, 34 strokes |
| `row-outing` (regular, scull) | 12-08 18:19 | PASS, but **the boat said her hull mask was off** |
| `row-outing` | 12-09 04:01 | PASS: 26 strokes; length 0.94 of the reach, quality 0.65, second tier; 4.22 m/s; out 28.8 s, back 36.2 s |
| `row-outing-boat` (regular, rowboat) | 12-09 04:03 | PASS: 33 strokes; length 0.89, quality 0.62, second tier; 2.53 m/s; out 45 s, back 40 s |
| `row-seated` (waist up, scull) | 12-09 04:06 | PASS: 22 strokes; length 0.92, quality 0.91, **top tier, a ten armed**; 4.72 m/s; out 25.9 s, back 32.2 s |
| `row-regatta` (regular, scull, 500 m) | 12-09 04:14 | PASS: through the gate after 57.6 s; **second of four in 136.3 s**, two marks; 93 strokes; 4.34 m/s |
| `row-crossing` (regular, scull) | 12-09 04:18 | **FAIL**: never got through the day gate (the policy's steering, below) |
| `row-crossing` | 12-09 04:45 | PASS: **9.37 m a stroke, three marks**, 95.3 s; 50 strokes |
| `row-powerten-whole` (whole strokes) | 12-09 04:50 | PASS: **4.65 m/s at the tenth, ten of ten full length, three marks**; hinge 0.99, quality 0.93; 5.54 m/s at best |
| `row-regatta-seated` (waist up) | 12-09 05:13 | PASS: **first of four in 117.6 s**, three marks; 71 strokes, quality 0.98, top tier |
| `row-regatta-boat` (regular, rowboat, 250 m) | 12-09 05:16 | **FAIL**: crossed the gate's line 1.5 m outside a post (the policy's steering) |
| `row-regatta-boat` | 12-09 05:21 | PASS: **second of four in 107.8 s**, two marks; 81 strokes; 2.63 m/s |
| `row-powerten` (regular) | 12-09 05:25 | PASS: **3.65 m/s at the tenth, ten of ten, one mark** |
| `row-outing-whole` (whole strokes) | 12-09 05:28 | **FAIL**: rounded the mark in 28.5 s at 4.88 m/s in the top tier, then was blown away from the float while paddling in (the breeze, below) |
| `row-outing-whole` | 12-09 05:38 | PASS: 22 strokes; length 0.90, **hinge 0.81**, quality 0.86, **top tier, a ten armed**; 4.81 m/s; out 27.7 s, back 27 s; stepped off |
| `row-outing-lazy` (half strokes) | 12-09 05:40 | PASS: 43 strokes; length 0.61, quality 0.42, **never past the first tier**; 2.24 m/s; out 48.4 s, back 52.2 s |
| `row-crossing-lazy` (half strokes) | 12-09 05:53, **on the box** (`amd/gcn-4`) | PASS: **3.81 m a stroke, no mark**, as half strokes should earn; 98 strokes, length 0.50, first tier; 1.93 m/s |
| `tw-tour`, `tw-breach` (Keel's, the dolphin) | 12-09 06:00, on the box | PASS: four goals of four; jumps of 1.7, 1.3 and 2.2 m |
| `tw-row` (Keel's) | 12-09 06:06, on the box | PASS: out in 29.2 s, back in 30.5 s, stepped off; 3.9 m/s; 26 strokes |
| `tw-row-boat` (Keel's) | 12-09 06:16 | PASS: out in 45.5 s, back in 28.9 s, stepped off; 2.47 m/s; 30 strokes |
| `tw-keel-seams` (Keel's) | 12-09 06:24, on the box | PASS: every seam read from outside |
| `row-outing`, **recorded** | 12-09 06:25, on the box | PASS: 26 strokes by both counts, second tier, 4.04 m/s; out 32.2 s, back 29.9 s; stepped off |
| `row-regatta`, **recorded**, four times | 12-09 06:29 to 06:55, on the box, the last at the last code | PASS each time: third in 144.9 s, third in 146.8, third in 145.1, **second in 142.0** (the closed loop: third in 143.7; the crews finish at 150.2, 143.0, 135.9) |

The page agrees with the closed loop: the crossing 9.37 against 8.87 m a stroke, a whole-stroke ten
4.65 against 4.64 m/s, a regular one 3.65 against 3.76, the regattas 136.3, 117.6 and 107.8 s
against 143.7, 121.1 and 111.2. The pars stand.

What the failures were, and what was done:

- **12-06, could not steer.** The buried blade, no longer outrunning the water as the hands slowed
  at the finish, braked on the outside. The blade now comes out when it stops outrunning the water.
- **12-08, could not step off.** She stopped outside the fleet's 16 m. A rowing boat is home within 23 m.
- **12-08, the hull mask off.** See "Two real boats, dry".
- **12-09, the gate missed twice.** The policy's, not the game's: a boat that turns in 12 m was
  being aimed at the gate from the side and crossed its line just outside a post. It now lines up
  on the gate's centreline and goes round again after a miss. A person steers by eye at a gate
  12 m wide; whether they find it easy is a line in the human test.
- **12-09, blown away from the float.** The game's: see "A resting rower lays the blades on the
  water". The policy's whole-stroke rower was also paddling in with strokes a third of her reach.

The sea over the shell's deck ends, as the boat reported it during these runs: under 1.5 % of the
time aboard on the outings and the power tens (inner bay), 6.3 % on the crossing and 7.2 % on the
seated regatta (both go out to sea), at most 12 to 29 cm.

Every policy has passed since the last change that could touch it, with one caveat: the eleven
rowing policies that ran on the Mac ran before the blades were set against the sea at the blades
and before the camera was lifted over the sea (changes to what is drawn and where the camera is,
not to how the boat moves); `row-outing` and `row-regatta` have passed since.

### Level 3: looked at

**The tool:** `tools/playtest/policies/row-look.mjs` stages stills: each boat at her berth, aboard
at the float, under way in the inner bay (blades in, blades out), turning, in the outer bay's sea,
holding water and coming in, each from the chase camera and from a free camera above, into the
cockpit, abeam, at a blade, on the quarter and ahead. It rows by keyboard and puts the boat
somewhere by hand: it shows how she looks, never that a body can row her. Five sets on
9 December (42, 50, 56, 56 and 56 stills), each looked at as contact sheets and the doubtful ones
at full size. The third set's sheets and the fifth's two blade close-ups are in the run record.

**Round 1 (04:56), found:**
- Under way, seen from above, one oar was buried to its neck and the other's blade was in the air;
  she was heeled 4 to 9 degrees. Cause and cure: "The blades meet the water where the water is",
  and the heel a manned boat takes.
- Putting her down beyond the day gate began the day's event (my staging, but a tow or a reset
  would do the same). The gate now wants her within 3 m of the line a frame before.
- The view from the float side at rest was taken from under the float (the tool's mistake).
- Both boats dry inside in every view; the lay figure hidden in the empty boats; the rowboat's
  spare oars lying along her thwarts.

**Round 2 (05:02), found:**
- Heel under way down to under 3.5 degrees; the oars symmetric from above.
- From the chase camera under way: the shell dead ahead, white stern deck, rower, riggers, both
  sculls out with a splash at each blade, her shadow on the water, horizon level. It reads as a
  boat being rowed. The kernel's stand-in cards cover the water just astern of her (07's to redo).
- In the abeam close-up the buried blade looked as if it hung in the air above the water.

**Round 3 (05:06), found, and got wrong:**
- The same blade again, in both boats. I measured in the page instead and read the measurement
  wrongly: the blade's TIP was 2 to 34 cm under the sea at the blade, and I concluded the blade
  was in the water and only looked dry because the water is clear. I added white water where a
  pulling blade's loom enters the sea, which is worth having in any case.
- In the outer bay's sea from above and into the cockpit: the whole deck white, no sea inside.

**Round 4 (06:00), found:**
- The blade still hung over the water in the close-up. The stills had been right. The oar slopes
  down to its tip and a squared blade stands 10 cm above its own axis: with the tip 14 cm under,
  about half the blade is in the air. The pull was reset by the tip, and then, because the sea
  at a blade is not the sea amidships, the blades were given the sea at the blades (the two
  water points taking turns).
- From the chase camera under way: a splash and a little white water at each blade; not too much.

**Round 5 (06:16, at the last commit), found:**
- In both boats' close-ups the oar's loom runs down into the sea and only the neck of the blade
  shows at the surface. The picture and the measurement agree.
- Nothing new wrong in the other 54 stills. Three rounds that found something, a fourth that
  found I had misread the third, and a fifth that found nothing: that is where the looking stops
  until there is a clip to look at.

**Round 6 (06:25 to 07:00), the recordings.** The Mac never had the 12 GiB a recording needs; the
box did it, through 04's `fly-box.sh` and its frame mirror (the picture reaches the recording up
to a second late and at 15 to 19 frames a second: good for looking, useless for timing).

- **The outing** (inner bay): the swim to the float, boarding with both arms, leaving the float,
  under way, round the mark, home, running down, stepping off. Under way she reads as a boat being
  rowed: the oars swing with the body, there is a splash at each catch, white water beside her,
  a row of puddles astern, the day gate's posts and its label ahead. Nothing wrong found.
- **The regatta** (out through the mouth of the bay): the start gate and its card, the clock, the
  place and the gap to the nearest crew, lane buoys either side, the finish gate, the result.
  **And a frame of open sea with a number on it:** from a trough, the wave in front of the low
  camera hid the whole boat. In the second recording, counted over the open-sea leg: the boat out
  of sight in 4 frames of 24 and the camera under the surface in 2. Changed three times and
  recorded each time: the camera is kept above the highest sea known round her (where the camera
  is, taken a third of a second ahead; amidships; at her stern point), holds a line to her deck
  over her stern point, and stays up for about four seconds after a crest. **At the last code:
  out of sight in about 5 frames of 48, under the surface in none.** On calm water the camera is
  where it was. The ghost crews are lights and names at the edge of the picture: I could find a
  name in a frame, not a crew. Whether that is enough to race against is a person's to say.

**What is still not looked at:** `?noArcade` beside the pristine build (the golden signals and
Keel's seams check pass); light and dark (rowing adds no surface of its own: it fills the
kernel's slots); Safari; anything at a real frame rate on the Mac in motion (every recording is
the box's, at a quarter of the Mac's frame rate).

Earlier, for the record: on 6 December I called the scull's cockpit dry from one still and it was
not (her hull volume was not registered in that render; her cockpit floor lies at her waterline).
On 8 December the hull volume was registered and one end of her deck was awash at rest; that still
was in scratch space and went with the Mac's restart.

### Level 4: for a person

Lines are in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (03-oars).

## Decisions, and why

| Decision | Why |
|---|---|
| The rowboat is `wooden-rowboat-with-oars`, not `old-wooden-rowboat` | Cleared licence, oars already rigged at the oarlocks, a fifth of the triangles. The old rowboat was not pulled, so its brown livery needs no answer |
| The scull is used although its licence is unknown | The prompt names it and asks for unknown licences to be flagged. Committed locally only; flagged in the credits and in `LEKAN.md` |
| By body the oars follow the hands instead of running a cycle | The cycle ran on for four seconds after the player stopped and took strokes they had not made; a camera reads where the hands are far better than how often they turn |
| The hinge is measured in the picture and not asked of seated players | The depth of the trunk is not trustworthy (18 degrees of swing on a rower who did not move her trunk); and seated play has to have the same marks in reach |
| The reach is never taken to be under 0.7 arm lengths | So a rower who only ever makes half strokes cannot have them read as whole ones |
| Events start at a gate rowed through | A start made by the body, and the regatta needs a start line anyway |
| Hold water moved to "arms out wide" (sitting down low kept) | A seated rower cannot sit down lower |
| The kick detector's knee-dip source is switched off while rowing, and nothing else in the kick configuration | The body core's configuration is merged, never reset, when the activity changes: anything else set would follow the player back into the water. Two real tapes still count 2 and 4 kicks from the trunk (a request is filed) |
| A lean lightens or trails the inside blade instead of pressing the outside one | Measured in the closed loop: pressing the outside blade turned her 5 degrees a second at speed, however hard the lean |
| The power ten is begun against the rate the boat was armed at, and the stroke that lifts the rate is its first | Against a rate that follows the player, the lift was absorbed and the ten began nine seconds late |
| Rowing takes two water-query points, for the scull only | The query has 64 for the whole game. The shell needs her ends on the water; the rowboat, with 40 cm of freeboard, does not |
| An empty boat rides light | A 14 kg shell drawing 13 cm with nobody in her looked half sunk at the berth |
| A rowing boat is home within 23 m of her berth | The fleet's 16 m left a boat that had stopped on the sea side of the float with no way to step off |
| The shell rides the higher of the sea amidships and the sea at her ends | A straight hull cannot follow a sea that curves under her and the renderer does not let her part it. Of the two ways to be wrong, bridging a trough (her middle a little clear) reads as a boat; her deck through a crest reads as a fault. Chosen against the recorded sea: the mean of three points put her deck under 16 to 51 % of the time in the outer bay, the envelope 3 to 29 % |
| Each blade is set against the sea at that blade, and the two query points take turns | The design angles rowed the air on one side; the sea amidships left part of a blade showing a third of the time. There are no query points to add, but the sea is slow beside the query: two jobs sharing one pair of points lose nothing that can be seen |
| A rowing boat feels half the wind, and a resting rower lays the blades on the water | The whole of a 7 m/s breeze sails a shell with 3.5 N of drag at 1 m/s off at over a metre a second and beat a rower paddling in. Half is the wind at the water in the lee of the island; blades on the water are what a sculler does to sit still |
| White water where a pulling blade's loom enters the sea | So that the pull can be seen from the chase camera, 6 m astern, where the blades are a few pixels |
| The pull's depth is given by the blade's tip, 32 cm under | A depth given for the blade's middle on its axis leaves the upper half of a squared blade in the air on a sloping oar. I mistook that for clear water for an hour; the stills were right |
| The chase camera is lifted over the sea round her, and stays up for the next crest | Two recordings of the regatta: a frame of sea with a number on it, and frames from under the surface. Low and close is right on flat water and loses the boat in a metre of sea |
| A boat in hand stays where she is while the free camera is out | The fleet passes "not active" for its craft in hand then; taken as "nobody aboard" it sent her home |
| The tests run on the box first; the real tapes do not go there | Lekan's instruction of 2026-12-08 (box first). The tapes are private landmark recordings of real people and stay on the Mac; the three tests that read them are run there |

## What is left

1. **For a person:** everything in `COORDINATION/HUMAN_TEST_ADDITIONS.md` under 03-oars. First:
   whether an air stroke feels connected to the blades, and whether leaning is the way to steer.
2. **The camera in the open sea.** She is out of sight behind a crest in about one frame in ten
   out there. More height buys it and costs the low camera; the fleet's chase camera (a frozen
   file) could also be told to look for her (a request to the kernel is filed about the camera and
   the float; this belongs with it). Or the weather: see 3.
3. **A rowing day's weather.** Tidewater's default sea is a metre either way outside the bay; the
   scull's 500 m go out into it, and she ships water over her ends 6 to 7 % of the time there. A
   request to 08 and 02 is filed (an event card that asks for a calm).
4. Known and not done: the craft's chase camera is still not kept out of the float or other craft
   (raised near home instead); the rowboat still lies hidden behind the M.33 (a layout question
   for Lekan from Keel); no real tape of a rower who hinges, or of one side-on, exists; the
   scull's licence.

To record again: `tools/playtest/policies/fly-box.sh sync`, `serve`, `run 'node
tools/playtest/play.mjs tidewater --policy=row-regatta --inject --capture
--out="$W/out/row-regatta"'`, `fetch row-regatta`, `stop` (04's script, unchanged on this branch;
the box's two play slots are shared by every session playing there). On the Mac a recording
needs 12 GiB free.

## For First Light

- Merge `456d5ac` (`pipeline.ts`) with 01's and 05's edits to the same file: mine sits after the
  original stroke detector's snapshot and in `reset` / `setConfig`.
- The stand-in `crossing` card in 02's director gives way to this branch's (same id).
- `events/row/module.ts` stands down when `arcade.director` is truthy: set it, or tell me the name.
- New flags: `rowStance`, `rowEvent`, `rowBegin`, `rowReach`. New state blocks: `row`, `rowEvents`.
- One new bus name, `row:release { craft, speed }`, declared by module augmentation in
  `craft/row/module.ts`: fold it into `kernel/events.ts`. The craft telemetry gained `wet`.
- Two water-query points, slot name `arcade:row`, shared in time between the shell's ends and the
  blades in hand (`craft/row/water.js`). Measured on this branch with five craft:
  50 points taken before rowing's two (the vendored boat's hull 32, wildlife 8, one each for the
  camera, whale, walker, dolphin and bobber, five for the fleet). With 02's nine and 05's three
  craft the game takes exactly 64. Rowing asks on its first frame, so it is the one refused if
  anyone takes another; it then floats the shell on one point (less well, never wrongly).
- The fleet updates its craft in hand as "not active" while the free camera is out. A craft that
  treats that as "nobody aboard" goes home. Rowing keeps `aboard` from `enter()` to `moor()`.
- `ctx.waterH` is the sea at the camera. `test/arcade/row/sea/breezy.json` is Tidewater's default
  sea, recorded: any craft's float can be checked against it in Node.
- A craft is built before `app.sceneRenderer` and `app.query` exist (`preloadArcade` runs first in
  `DolphinApp.js`). Rowing asks for both on its first frame. If First Light moves the preload, the
  check "built before the host has a renderer" in `test/arcade/row/headless.ts` still holds.
- Requests filed in `COORDINATION/REQUESTS.md`: 01 / 02 (kicks counted while aboard a craft), 04
  (normal and roughness maps in `EngineModel`), 09 (a synthetic stroke with knees, a seated body),
  the kernel (a craft's chase camera and the float).
