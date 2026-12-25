# 02 The Current: the outing, and the reasons to come back (record)

Prompt 02 of the Tidewater game package (version 2; continued under version 3's continuation note
of 2026-12-09), run by Claude Fable 5.2 on the MacBook M5 from 2026-12-06, on branch
`game/02-current` (from `game-keel-v1`). Helpers, both Fable 5.2 and never more than two at once:
H1 (tests for the progress rules), H2 (tests for the director). None since 2026-12-08.

What every other prompt needs from this one is in `COORDINATION/DECISIONS.md` (entries by
`02-current` dated 2026-12-06, 2026-12-08 and 2026-12-09) and `REQUESTS.md`. This file is the
record: what was built, what each level of evidence shows, what is left.

**2026-12-25: read "Restoring the missing connections" at the end of this file first.** It is the
record of the follow-up of 2026-12-24 and 25, and it changes four things said below: an outing now
lasts its plan's time (the timeout rule); the first current and the welcome back are a Dip only when
nothing was chosen; a craft's way out and home are part of the plan; and 08's finishing places, the
pod and the sea stack are connected. Where the two disagree, that section is the current one.

**Read this first (as written on 2026-12-09).** The code is complete and its rules are tests (1,091 checks, also run on the
box). Every outing the prompt asks for has been played by a synthetic body from the standing start
to the ending, in the original bay and in the Moanara Isles, and looked at four times in stills.
The Mac ran out of memory or disk on each of the three days of work (2026-12-06, 12-08, 12-09) with
several sessions playing, so from the morning of 2026-12-09 the play was moved to the box's AMD card with 04's tools. **No person has
played any of it.** "Automated play" says exactly what was played and what each verdict means;
"Looked at" says what has been seen; "What is left" is short. Nothing below claims more than that.

## What was built

| | Where | State |
|---|---|---|
| Progress, version 2: schema, migration from version 1, export and import | `src/arcade/core/Progress.ts` | done, tested |
| The weekly tide with one absorbed week; the marks at 5, 75 and 150 minutes | `src/arcade/progress/tide.ts` | done, tested |
| Marks and par, bay records | `progress/marks.ts` | done, tested |
| The log: chapters, entries from the registries, open bay | `progress/log.ts` | done, tested |
| The calendar: today's conditions, the whale's weekend, the moon, long swells, the monthly run, what is coming | `progress/calendar.ts` | done, tested |
| Sea legs: the level and the looks on offer | `progress/sealegs.ts` | done, tested (data and choice; 12 Crew builds the wardrobe) |
| The ghost format; rivals and their ladder | `progress/ghost.ts`, `rivals.ts`, `rivals.data.ts` | done, tested; no rival runs yet |
| The book: tide events, the log filling in, chapters opening, the welcome back, data for the Today screen and the ending | `core/book.ts` | done; in the page |
| The ending in four beats, with its still | `core/ending.ts`, `director/postcard.ts` | data done; played; the default card draws only two of the four beats (request to 07) |
| Composing an outing: the template, the rules, the day's seed, adaptation to the last rating | `director/compose.ts` | done, tested |
| The bay as anchors; laying a route one stretch at a time | `director/bay.ts` | done, tested against the recorded depths of the original bay and of the Moanara Isles |
| The outing in play: gates in sight from 75 m, accept and decline, rest as long as its event, the hand-over at the float and home again, the finish, set aside for free flight | `director/Outing.ts` | done, tested; played by body in both worlds |
| Luma and the plain swimming body | `director/Luma.ts`, `Swimmers.js` | done, tested; renders and leaps; seen leading in the chase camera at her corrected distance (the fourth look) |
| The current as light | `director/ribbon.ts`, `Lights.js` | built; looked at four times and changed after three of them (see "Looked at") |
| The event framework; a card may ask for a calm sea | `director/events.ts` | done, tested (the calm rule waits for 08's `world:weather`) |
| Pod run, against the tide, the escort, the narrows, the monthly lighthouse run | `events/current/pace.ts` | done, tested; see "Automated play" for which have been played |
| Stand-ins: breach line, deep hold, porpoise sprint, the crossing | `events/current/standins.ts` | done, tested; see "Automated play" |
| Passages: marks, the ghost as a swimmer, rivals with a buoy | `play/Passages.ts`, `passages.module.ts` | done; one passage played three times (the rival runs); the ghost and rival swimmers not looked at |
| Chapters open bodies; a body of chapter 0 is open from the first minute | `kernel/registry.ts`, `world/Fleet.js` (a kernel request, `f175f4c`), `core/gate.ts`, `core/module.ts` | done, tested |
| Free flight asks nothing (version 3) | `director/Outing.ts` (`aside`), `director/module.ts`, `director/Luma.ts` (`bide`), `director/standin-flyer.ts` (`?standin=flyer`) | done, tested; see "Automated play" |
| Policies | `tools/playtest/policies/cur-outing.mjs` (personas by `?persona=`), `cur-decline`, `cur-wander`, `cur-week`, `cur-rival`, `cur-freeflight`, `cur-outing-look` (for a captured run); tools `cur-rivals-export.mjs`, `cur-scenarios.sh` (every scenario, one at a time), `cur-report.mjs`, `cur-snapshot-server.sh`; and 04's `fly-box.sh` and `fly-mirror.mjs`, unchanged copies, for playing on the box | see "Automated play" |

## How it works, in a page

**The plan.** `compose()` turns the date (and which outing of the day it is), the length, the mood,
the events on offer, the last few ratings and three flags (new player, welcome back, first current)
into a list of segments: warm, the day's skill, events each followed by a rest, the peak, the glide
home. The rules are checked by `checkPlan()` and by tests over every date of a year.

**The route.** The bay is twenty named points of open water (`ANCHORS`), checked against the
swimmable water when the game starts, and the clear straight lines between them. An easy stretch is
a wander through a few of them of about the right length, setting off the way the player is facing
and ending somewhere deep and roomy enough for the next event; corners are rounded. An event that
travels gets a course onward from its gate. Each stretch is laid when the player reaches it, from
where they are and at the pace they have been swimming, so a fast swimmer's rests are longer in
metres and a slow one's shorter.

**In play.** `Outing` is told where the player is each frame. It leads and never pushes: it only
advances when the player reaches the end of a stretch; nothing times out except the glide home,
which ends on arrival or, failing that, brings the ending to the player. The next event's gate is
shown where it will stand, lit and named, from the last 75 m of the way to it, and opens when the
easy time since the last event is at least as long as that event actually ran. Between the posts
accepts, from either side; by the outside of a post, going on, declines; an event left behind is put
down without a word. An event for another body leads to the float, says which craft it wants and
waits for the fleet's own boarding (both arms); her gate stands out along the event's own course,
at least 70 m from where she lay and facing down it; and after the event, however it went, the way
leads her home and waits there for the player to step off.

**What the player sees.** Motes of light lying on the water along the way, fixed in the world, with
a pulse of brightness running the way it leads, and under water a lane of fainter light either side
of the way; at an event, light climbing two posts, above and below the surface, and a name over
them (the marker kit's gate stands there too, for 08 to restyle); Luma at the head of it, about
eight and a half metres up the current and three to one side, a tenth faster than the player's own
recent pace, waiting when they stop, coming back when they leave, leaping when they leap, and
showing the day's skill and each event's move before it is asked for; one line of cue in the
world's words; during an event one number.

**A body that asks nothing (version 3).** A craft registered with `chapter: 0` (05's three flying
animals) is open to everyone from the first minute, and chapter three opens what there is to do in
it, not the body. While the player is one and has taken no event on, the director leaves them
alone: today's current does not start because they moved, an outing in hand is set aside with its
clock stopped, and there is no cue, number, gate, target or ending that they did not ask for. An
event for the body they are flying may still stand as an offer and be flown past. Luma bides where
they left the water. The whole rule is in `DECISIONS.md` (2026-12-09).

**Two worlds.** The director reads the size of the terrain when it starts. On the original island
(and with `?world=legacy`) the bay's twenty anchors are as they were; in the Moanara Isles (branch
`bodyarcade-tidewater-archipelago`, not merged into this branch) one of them, the lighthouse point,
is elsewhere. Nothing else in the director depends on the world.

**After.** `showEnding()` closes the session into the record and shows the card with the four
beats as data. Both arms up (held 0.8 s, after the card has been up 3.5 s and the arms have been
down) closes it. Three buttons: another current, keep swimming, done for now.

## Evidence

Reported under the headings of `design/GAMEPLAY_VALIDATION.md`. Nothing here says the game is fun,
that the current feels like a guide, or that the ending makes anyone want to return.

### 1. Mechanical correctness

`tools/arcade/check.sh` passes on `game/02-current` at `64aa8a4` (2026-12-09): type-check; unit 101
checks; controls 99; **arcade 1,091 checks in 28 files, of which 920 in 19 files are this prompt's**
(`test/arcade/current/`); golden signals 23 of 23 streams byte-identical; kick v2; local assets
only; the flag list (29 flags); every tool parses. The same tests pass on the box's CPU from a
disposable copy in the store (Node 22.23.1; last at `64aa8a4`: type-check, 920 of 920 and 1,091 of
1,091), and in the trial merge with the Moanara Isles branch (type-check and 1,058 of 1,058 at
`924e76e` with `aa4cfad`).

| File | Checks | What it holds |
|---|---|---|
| `progress.ts` | 109 | Version 1 documents written by version 1's own code migrate without loss (two fixtures, 595 and 15,537 bytes), the version 1 string is left in place byte for byte, an unreadable version 2 falls back to it; export and import round-trip; `?noSave` writes nothing |
| `tide.ts` | 37 | A week is kept at five active minutes; one quiet week between kept weeks is absorbed, two in a row let the run rest and the best run is kept; the marks at 75 and 150 minutes fire once; 1 January 2027 belongs to 2026-W53 |
| `marks.ts` | 48 | Par is the player's own 60th percentile of the last ten results, from three results on; low water, high water, and spring tide only against a par of the player's own; an unfinished result makes no record |
| `calendar.ts` | 54 | The moon (a mean moon: the fullest night falls within a day of the real full moons of December 2026 and January 2027; a moon night is the full moon and two nights either side), the whale's weekend, two two-day swells a month, the monthly run, hours that stop at 17.4, what is coming |
| `log.ts`, `sealegs.ts`, `ghosts.ts` | 36, 34, 61 | Chapters open one kept week after another; entries done early are entered when their chapter opens; sea legs by active minutes with eight looks; the ghost format, twenty malformed runs refused, version 1 paths converted |
| `week.ts` | 35 | A simulated fortnight on the real document, session, book, ending and composer: the week kept at five minutes, said once; the second chapter found waiting the week after; the lighthouse at 75 minutes; a quiet week absorbed; thirteen days away welcomed with an easy current and no word about absence (38 lines of toasts and endings checked for "missed", "streak", "lost" and their kin: none); two quiet weeks rest the run without calling it broken |
| `director.ts` | 37 | Every plan of 2027 (3,285: every date, three lengths, three moods) obeys the rules: the easy time after an event at least as long as the event; no two hard leg events in a row; one peak, nothing harder after it; a warm-up first and a glide home last; no event under its least time. The peak falls at 60 to 64 % of a dip, 71 to 77 % of a swim, 67 to 74 % of a voyage. The same date gives the same outing; seven days never give the same events seven times (at least six different events and five different orders in every week); a rating of bad or very hard eases the next outing and only the next; the first current is a five-minute dip with the breach as its skill; the monthly run is offered only when the month asks |
| `bay.ts` | 69 | On the original bay's recorded depths: all twenty anchors swimmable, 97 clear lines, every anchor reachable; 600 wanders all clear, 100 % setting off the way the player faces; 186 whole routes with a leg for every segment, every stretch clear, every one of 467 event courses the length asked to the metre and nowhere half a metre too shallow; route lengths dip 0.51 to 1.12 km, swim 1.39 to 2.11, voyage 2.48 to 3.35; a craft's gate stood off from her berth: seventy metres from where she lies, at the start of a course still as long as was asked, facing down it, and ahead of a boat at her berth or rounding the float's end |
| `moanara.ts` | 21 | The same over the Moanara Isles' depths (see "Two worlds" above and `DECISIONS.md`): all twenty original anchors swimmable there, no clear line lost, the point moved to (240, 262), 186 routes laid with nothing to note, 467 courses right |
| `outing.ts` | 97 | The state machine with a simulated player on the real bay: a follower reaches the ending of 18 outings with every event taken and every rest long enough (longest wait at a closed gate 13.8 s); a fast swimmer waits at gates and never begins early; a slow one still finishes; past a gate declines and costs nothing; sixty metres off the current for half a minute and it waits where it was; a quarter of an hour stopped anywhere changes nothing; the glide brings the ending to a player who never arrives; Finish at any moment ends it once; the hand-over at the float in both directions, with the craft brought home after an event that was finished, left, declined or passed by; a gate in sight from 75 m and come to by any way; and seventeen checks that free flight asks nothing |
| `events.ts` | 134 | Each of the four pace events, the monthly run and the four stand-ins through begin, update, number, end and abandon, with their first pars; crossing a gate's line (through from either side, past only close by the post); a card that asks for a calm sea |
| `luma.ts` | 60 | The swimming body's limits; she holds her lead at any pace, waits, comes back for a player who leaves and keeps them company on the current's side, leaps when they leap, shows a move; bides where the water was left while the player is in the air, and is leading again within twelve seconds of their return |
| `freebody.ts` | 31 | A craft of chapter 0 on a saving profile at chapter one: open, offered by the fleet, boarded by both arms, never said to be "for a later page"; its page and its events belong to chapter three; the stand-in flyer |
| `ribbon.ts`, `session.ts`, `passages.ts` | 25, 15, 6 | Where the motes go and which way the pulse runs; active time is counted only from rhythm the tracker counted, and kicks only while swimming; passage marks |
| `whale.ts` | 11 | The humpback's place is her brain's, never her group's; where she will be along her route; and two facts read from the vendored engine's own source that this rests on (it sets `brain.position` every frame and never moves `group`), so a new engine that moves her some other way fails here |

What these do not show: that any of it is seen, understood or enjoyed. A rule that holds in a test
is a rule that holds, nothing more.

### 2. Automated play, through the body layer

Every run is `tools/playtest/play.mjs tidewater --policy=cur-… --inject`: a synthetic body moves in
front of the game's own tracker input, at a person's rates, seeing the game a reaction time late;
no key is pressed unless the line says so. Runs are played against a frozen copy of the game
(`cur-snapshot-server.sh` on the Mac, `fly-box.sh serve` on the box), uncaptured unless it says
otherwise. Both machines were shared with other sessions' play in every run, so no frame rate here
is a measurement (50.7 to 60 a second on the Mac; 38 to 48 on the box's AMD card with two games on it).

**Where and when.** On the Mac, 2026-12-09 from 04:30 to 09:15 EST: 26 runs to a report (228 minutes
of play), in two rounds (play everything; fix what it shows; play the standard set again); two more
were lost when the page could not hand its samples back. The Mac then stayed under the 8 GiB a run
needs, and from 09:45 everything was played **on the box** with 04's tools unchanged (`fly-box.sh`,
the frame mirror; the AMD card, never the RTX): round three, the hand-over seven times, Keel's own
five policies three times in all, the Moanara Isles, recorded runs; and then, after two faults were found
at noon, **everything again** (12:22 to 14:31: the standard set and the hand-over in both worlds, the personas, decline, wander, the fortnight and free flight, 21 runs, and three more recordings). The reports, a row per run and each outing as composed
beside as played, are in the run record (`Context Dumps/2026-12-06/Tidewater 02 The Current run
(2026-12-06)/evidence/played by body (2026-12-09)/`); `cur-report.mjs` makes those files from the runs.

**What the policy's PASS means**: the outing went from the standing start to the ending by body, was
closed by raising both arms, and every rest was at least as long as the event before it. It does NOT
mean every event was taken (three hand-over plays "passed" with the boat's event passed by), and it
does NOT mean an event was about what its name says:

**Two faults that passing runs hid, found at noon on 2026-12-09.** (1) *The escort was never swum
beside the humpback.* Tidewater poses her meshes itself and leaves her `group` at the world's
origin; the director read the group, led every player to (0, 0, 0) in the shallows off the float,
and counted seconds near that point. It "passed" with high water in a dozen runs, in both worlds.
It was found because the Moanara Isles gave lower numbers, by sampling her place beside the
player's in one run. (2) *A boat's event began with its far mark behind her*: see "Looked at".
Both are fixed in `2518f92`. **Every run in the tables below was played after that**; every escort
number, and every hand-over, recorded before it is void and is kept in the record only as what
was played.

**The original island** (`2518f92`, on the box, 12:30 to 13:34 EST):

| Outing | Played of planned | Events, in order (number, mark) | Peak at | Verdict |
|---|---|---|---|---|
| Swim, Regular, 2026-12-20 (hour 12.2) | 9:13 of 10:20 | narrows 5, high water; the escort 39 s, high water; against the tide (the peak) 335 m, low water; narrows 5, high water | 60 % | PASS |
| Swim, Regular, 2026-12-21 (hour 8.6), all-out allowed | 7:51 of 9:25 | the escort 26 s, high water; deep hold 12 s, low water; porpoise sprint (the peak) 26.5 s, low water; narrows 4, high water | 65 % | PASS |
| Swim, Regular, 2026-12-22 (hour 15.2) | 9:16 of 10:20 | porpoise sprint 28.5 s, low water; the escort 38 s, high water; against the tide (the peak) 328 m, low water; narrows 5, high water | 60 % | PASS |
| Dip, Regular, 2026-12-21 | 3:31 of 3:50 | the escort 31 s, high water; porpoise sprint (the peak) 25.8 s, low water | 61 % | PASS |
| Voyage, Regular, 2026-12-22, all-out allowed | 16:05 of 17:20 | deep hold 24 s, high water; the escort 44 s, high water; narrows 7, high water; against the tide (the peak) 335 m, low water; narrows 7, high water | 76 % | PASS |
| **The hand-over at the float** (a swim with a row in it, 2026-12-22), ninth play | 11:55 of 10:40 | the crossing (rowboat) 4.9 m a stroke, high water; narrows 5, high water; pod run (the peak) 52, high water; narrows 5, high water | 80 % | **PASS, every event taken** |

**The Moanara Isles** (this branch at `2518f92` merged with `bodyarcade-tidewater-archipelago` at
`aa4cfad` in a disposable copy on the box, `fly-box.sh trial`; nothing merged or committed anywhere;
type-check and every no-browser check passed in the merge first). The same six, 12:22 to 13:27:

| Outing | Played of planned | Events, in order (number, mark) | Peak at | Verdict |
|---|---|---|---|---|
| Swim, Regular, 2026-12-20 | 8:59 of 10:20 | narrows 5, high water; the escort 39 s, high water; against the tide (the peak) 337 m, low water; narrows 5, high water | 61 % | PASS |
| Swim, Regular, 2026-12-21, all-out allowed | 7:56 of 9:25 | the escort 29 s, high water; deep hold 11 s, low water; porpoise sprint (the peak) 27 s, low water; narrows 4, high water | 65 % | PASS |
| Swim, Regular, 2026-12-22 | 8:58 of 10:20 | porpoise sprint 28.5 s, low water; the escort 38 s, high water; against the tide (the peak) 339 m, low water; narrows 5, high water | 60 % | PASS |
| Dip, Regular, 2026-12-21 | 3:34 of 3:50 | the escort 29 s, high water; porpoise sprint (the peak) 26.3 s, low water | 60 % | PASS |
| Voyage, Regular, 2026-12-22, all-out allowed | 16:06 of 17:20 | deep hold 26 s, high water; the escort 47 s, high water; narrows 7, high water; against the tide (the peak) 339 m, low water; narrows 7, high water | 73 % | PASS |
| The hand-over at the float, 2026-12-22 | 11:53 of 10:40 | the crossing (rowboat) 4.6 m a stroke, high water; narrows 5, high water; pod run (the peak) 57, high water; narrows 5, high water | 79 % | **PASS, every event taken** |

The two worlds now agree to within a few seconds and a few metres in every row. No route had
anything to note in either (no stretch laid twice, no course cut short). In these twelve runs the
player was never more than 2.7 s without the light or an event to follow, and the longest wait at a
gate that was still gathering was 7.1 s.

**What the true escort did to the clock.** The swims now play 83 to 90 % of their planned time
(7:51 to 9:16), where the same swims had played 89 to 100 % in round three: about a minute of each
had been the swim to the world's origin. The dip and the voyage play 92 and 93 %. Most of what is
left is a FIRST outing's: its first stretches are laid for a nominal 4.2 m/s, the Regular swims
5.2, and every run in these tables starts from nothing (`?noSave`). In the simulated fortnight
below, where the player's own pace is carried from one outing to the next as it is for anyone who
saves, the first dip played 91 % of its plan and the five after it 98 to 107 %. The rest is the
narrows, which ends when its last gate is threaded, ten seconds inside its forty.

**Other players, and players who do not follow** (original island, `2518f92`, on the box, 13:38 to
14:31):

| Outing | Played of planned | Events, in order (number, mark) | Peak at | Verdict |
|---|---|---|---|---|
| Swim, Newcomer, 2026-12-20 | 9:46 of 10:20 | narrows 5, high water; the escort 38 s, high water; against the tide (the peak) 306 m, low water; narrows 5, high water | 61 % | PASS |
| Dip, Newcomer, 2026-12-22 | 3:59 of 4:00 | porpoise sprint 29.6 s, low water; against the tide (the peak) 261 m, low water | 65 % | PASS |
| Voyage, Tired, 2026-12-21, all-out allowed | 14:44 of 15:45 | the escort 31 s, high water; deep hold 10 s, low water; narrows 4, high water; porpoise sprint (the peak) LEFT, as that persona leaves the hard ones once tired; narrows 4, high water | none taken | PASS |
| Dip, Tired, 2026-12-20 | 3:43 of 4:00 | narrows 4, high water; against the tide (the peak) 278 m, low water | 62 % | PASS |
| Swim, Regular, leaving every other offer (`cur-decline`), 2026-12-21 | 8:20 of 9:25 | the escort LEFT (she was let pass); deep hold 9 s, low water; porpoise sprint (the peak) LEFT by swimming wide of its post; narrows 4, high water | none taken | PASS (two left, the rest taken, the ending reached) |

| Scenario | Result (all on the box after `2518f92`, original island) |
|---|---|
| A simulated fortnight (`cur-week`): six dips in one page, the game's clock moved on between them, `?journey` | PASS. The week was kept on the second day (8 active minutes by then); the second chapter was found on the Monday after and not before; after six days away the sixth outing was a welcome back (a dip of two events, calm) and no toast or ending mentioned the days away; the tide then read two weeks running. Twelve events, all taken (the escort twice: 31 and 33 s beside her). Marks at the end: 4 low water, 3 high water, no spring tide. Played of planned: 209 of 230 s on the first day, then 258 of 245, 252 of 245, 251 of 255, 257 of 240, 243 of 235 |
| Free flight (`cur-freeflight`, `?journey` at chapter one, the stand-in flyer) | PASS. 158 s in the air before setting off (140 m away, 31 s of it over land, 48 wing beats) and 100 s from the middle of a rest (367 m away): nothing was asked either time; the current stayed "offered", then set aside with its clock stopped (50.7 s before and after); Luma bided all the while, within 8 and 10 m of where the water was left; 56.3 active seconds in 63 s of beating and 1.1 s more while gliding; no kicks counted; then the dip to its ending (narrows, pod run) |
| Wander (`cur-wander`) | PASS on its second play here: 72 m off the way for 20 s in a rest, the current waited where it was, Luma came back for the player; the camera lost the player for 3 s in an event and play carried on; Finish pressed at 210 s gave the ending. (The first play's verdict said Luma had not come back: she had, half a second after the test stopped looking. The test's window, `c337cbb`.) |
| Rival runs (`cur-rival` as Newcomer, Regular, Chaser, the wreck-to-temple passage; Mac, morning) | Three runs kept (7.7, 7.2 and 7.0 s) and written to `progress/rivals.data.ts` as Wren, Tamsin and Odo. They are close together: the passage is short and the personas differ little over it. 09 makes proper ladders |
| Keel's own body policies with the director present (`check.sh --play`: the tour, Breach, the scull, the rowboat, the kernel seams) | **All five PASS**, three times on the box: at `a4c924d`, at `9cf07a8` and at `64aa8a4`, the last code (tour 4 of 4; at least two real jumps in three rounds; boarded, rowed out and back and stepped off by body in both boats; every seam read from outside) |


**What the rounds changed.** Round one (the whole set, on the Mac, 05:00 to 07:27): a first try
earned spring tide; the Regular's swims took 8:21 to 9:35 of 10:00 and the voyage 13:12 of 17:25;
the porpoise sprint was composed as a minute's peak and over in 26 s; the fortnight ended on "Come
after dark"; a persona that meant to leave a gate was through it two seconds after it was shown.
Each was fixed (see "Decisions"). Round two (the five standard outings again, 08:00 to 09:15): the
voyage 16:56 of 17:20; it left the peak of a swim at 77 to 81 % of the outing. Round three (on the
box, the swim's new shape: two events, the peak, one easy event): the swims' peaks at 62 to 65 %.
Round four (after noon's two faults): the tables above.

**The hand-over, play by play** (it took nine, and a recording). One and two (Mac): the policy
steered the dolphin it had left; then boarded the seaplane moored beside the rowboat (the outing now
says which craft it wants, and tells a player aboard another). Three: the policy leaned the wrong way
and rowed at the float. Four to six: the whole hand-over by body, but the boat's own event passed by
each time, and that found three faults of the GAME: a craft was not brought home after an event that
was passed by, and the outing then "waited for a dolphin" with the player aboard (`144143f`); the
gate's line lay behind a boat leaving the float (`3dc52a3`, since replaced); and passing a gate was
judged up to 45 m from it, so a boat rounding the end of the float had "passed" a gate she had not
yet turned toward (`637237f`: through is from either side, past is close by the post). The policy's
rowing was rewritten after Keel's own (`tw-row.mjs`). Seven (both worlds): every event taken, 1.3
and 1.9 m a stroke. Then the recording showed what those numbers meant: she had gone through the
gate toward the pier and spent the event turning round. Eight (recorded) and nine, with the gate out
along her course (`2518f92`): 4.9 and 4.6 m a stroke, and the way home twice as long.

**Faults of the test, kept as such.** Six failures were the synthetic player's own and are in the
record with their reports: it cut inside a gate's post when it meant to pass; it turned from its own
heading and strayed 14 m; the three hand-over faults above; and, coming to a gate from one side, it
aimed on past the gate from nine metres off and crossed the line outside the post, which read as
"declined" on 2026-12-20 in both worlds three times (fixed in the policy at `36fc796`: it steers
between the posts until it is on the gate's axis). That last one first looked like the game's, and
two changes were made to the game while finding it (a wide crossing counts only for a player off
the way; the crossing rule above); both stand on their own tests.

What these do not show: whether a person finds the way, wants the events, or feels led rather than
pulled. The synthetic player is told where the light's next turn is; a person has to see it. A
synthetic rower who gets through a gate says nothing about whether a person can. And the synthetic
swimmer cannot swim as slowly as the humpback: it stays "beside her" by circling her.

### 3. Looked at

Five looks so far. Each found faults, and each fault was changed; the pictures are in the run record
(`Context Dumps/2026-12-06/Tidewater 02 The Current run (2026-12-06)/`), in dated folders, each
with a README that says what its pictures show.

| When | What was looked at | What it showed | What was changed |
|---|---|---|---|
| 2026-12-06 | Stills at nine hours of the day, above and under water; Luma; the light as first built; a contact sheet of the first dip | The world is black under water from 18.0 and everywhere at night; the light was a few dots of a few pixels; Luma renders and leaps; every frame of the dip was black (hour 18.3) | The stand-in hour stops at 17.4; motes about a metre across and brighter |
| 2026-12-08 | Sixteen frames of a captured dip in daylight (hour 15.2), three stills from it, one from 22 m up | The way could be followed from the chase camera as a row of soft orbs; the gate's name and "gathering" read; the number panel reads; from above the light burned to white; Luma was hidden behind the player's own dolphin or lost in the haze; under water one line of light sat behind the dolphin; the cue line was half covered by Tidewater's own pill | Toned down (3.6 times daylight, not 9); motes fixed in the world with a pulse for direction (moving ones smeared); Luma 8.5 m ahead and 3.4 m to one side; a lane of light either side under water; gate posts lit below the surface; the cue mirrored into the pill |
| 2026-12-09, morning | 27 stills in three sets (hour 14.5): the chase camera, Luma from six metres, the light from above, a gate from the chase camera and from above, and the chase camera while a test hook steered the dolphin along the way through a gate and the narrows | From above the water the light reads as a line and is not burnt out; a gate reads as a gate from above and, under water, as a lit corridor to two lit posts; the cue reads in the pill. Faults: a lane light at the camera burnt out a sixth of the frame; the lane's near end was faded away; **Luma was not in frame at all** (she was 43 m ahead, by a fault in her leading that had been there since she was written); two clocks at once in an event; "your usual" on a first try | A light about to touch the camera shrinks away; the lane is closer-set, nearer a dolphin's depth, at half strength from five metres; Luma's place is a place in the world and she holds 7.5 to 9 m; one number at a time; "your usual" only when it is |
| 2026-12-09, 11:00 (on the box) | 25 stills, one every eleven seconds, of a whole dip under the chase camera (hour 14.5; a test hook steers the dolphin along the way, so this is what a player who follows would see) | Luma in frame, eight or nine metres ahead; a gate named, lit and explained in the pill from 45 m; the pod run with no "your usual" on a first try; a gate's posts lit below the surface; the peak's panel; the ending as the default card draws it. A place card can open over a gate's name, and the event's panel sits over the water just behind the player's dolphin (both the default interface's) | Nothing of mine |
| 2026-12-09, 12:00 (on the box) | **The hand-over at the float, recorded** (two captured runs of its first 400 s, 39 stills cut from them), and one run sampled for where the humpback was | The way to the float and its cue read. Then three faults the passing runs had hidden: the boat's gate was behind her as she rounded the float, she came back in to it, went through it toward the pier, and **the crossing began with its far mark behind her**; a rower was told to "swim by"; beside the float the fleet's prompt covered the middle of the cue line. And by measuring: **the humpback read at the world's origin**, so the escort had been swum round a point in the shallows | A craft's gate stands out along her course and faces down it (the second recording shows it: the gate ahead in the bay, through it, 4.3 m a stroke ten seconds in, the far mark ahead); the humpback's place is her brain's (a third recording, of a dip, has the first pictures of the escort: the humpback the length of the frame with the player's dolphin at her flipper, 25 s counted; and frames where the synthetic swimmer, circling her, has her out of view); the cue's words for a rower; the cue line taken away while another prompt covers it |

Everything changed at noon has been looked at since: the gate, the crossing, the escort, and the
one line beside the float (that last in the Moanara Isles, the only pictures of this prompt's work
in that world).

Not looked at, by anyone or anything: each event in play other than the pod run, the breach line,
against the tide, the escort and the rowboat's crossing; the ghost and rival swimmers; the ending card as 07
will draw it (the default card draws two of the four beats); the bay at any hour but 14.5 to 15.4;
anything in the Moanara Isles (played there, by numbers only); a hand-over in any craft but the
rowboat.

### 4. What a person must judge

Written into `COORDINATION/HUMAN_TEST_ADDITIONS.md` in five sections (`02-current · today's
current`, `Luma`, `the outing's shape`, `the ending`, `coming back`). The ones that matter most:
whether the light is seen at all and understood as a way to go; whether following it feels like
freedom or a leash; whether ten minutes is the right length; whether a gate that is still gathering
is a pleasant pause or a wait; whether Luma is charming or in the way; whether the ending makes
someone want to go again; whether a craft "for a later page of the log" reads as something to look
forward to or as being told to wait.

## Where this differs from the prompt, and why

| The prompt said | What was built | Why |
|---|---|---|
| "One empty week is absorbed" | Every single quiet week between kept weeks is absorbed; two in a row rest the run | A rule a player can hold in their head. A player keeping alternate weeks grows a run at half speed |
| Chapters "open as weeks are kept" | Chapter n is open once n − 1 weeks before this one were kept | Otherwise a first five minutes opens chapter 2 on day one; a chapter should be found waiting next week |
| Ghosts of the best run "of a passage or event" | Passages and the monthly lighthouse run keep ghosts; the day's other events do not | Their courses are laid afresh each day: a ghost from another day would swim elsewhere. Their par and marks carry the comparison instead |
| "Use the kernel's marker kit" for the ribbon | Gates, buoys and labels use the kit; the ribbon is a renderer of its own (`Lights.js`) | The kit's ribbon is a line of wands. The contract says "02 draws its own current". 08 can replace the renderer (`arcade.current.lights`) |
| The hour of day and the weather from the date | The hour is set (a stand-in); the weather is only words and a number (`current:day`) | 08 owns how the world looks. And the world cannot yet show an evening or a night under water (measured: `DECISIONS.md`) |
| "The humpback's first weekend" | A date in the calendar and a line in the log; she swims the bay every day | Her route is in the vendored engine; rarity is 08's to arrange |
| Rival runs "made with the existing closed-loop player" | Three runs on one passage (the wreck to the temple), made with `cur-rival` and written to `rivals.data.ts` | The other passages and proper ladders are 09's |
| (version 3) "a scenario ... with a stand-in craft of `chapter: 0`" | `?standin=flyer`: a glider with no model, flown by leaning and by the arms | 05 has not started; the rule had to be playable by body now |
| (version 3) run the director's tests on the box; scenario runs move there once 04 has proven browser play on it | Both done: the tests from a copy in `work/02-current/checkout/` at each milestone (the Mac runs them too before every commit), and from 09:45 on 2026-12-09 every scenario run, with 04's `fly-box.sh` | The Mac had no room; 04's entry of 05:05 says how |
| The escort, "accepted by swimming through its gate" | Accepted by coming within 21 m of her | She moves |

## Decisions, with reasons

| Decision | Why |
|---|---|
| Open bay is also what any `?noSave` run gets (`?journey` turns the chapters on) | Other owners' policies board craft on a fresh profile and must keep passing after a merge |
| The first current of all is five minutes, with the breach as its skill; never the monthly run or a boat | The design's first session. A run that saves nothing is never "first" unless `?first`, so whole outings stay testable |
| The stand-in hour stops at 17.4 | Black under water from 18.0, black everywhere at night |
| The light is depth-writing discs with a dithered edge, in the opaque pass | Tidewater's underwater fog is a post pass over scene depth: additive light is fogged as the far water behind it |
| Companions share one set of 1024 px textures | The dolphin's three textures are 4096 px: 256 MB on the GPU for every extra model that decodes them |
| Nine water-query slots | Tidewater has 64 in all and throws when they run out; asking for 41 took the whole arcade layer down on the first try. The director now also starts inside a try, so a fault in it can never do that again |
| The harness state read thirty times a second is small (`current`); the plan and the last outing are a block read on demand (`outing`) | The first run's samples were 42 MB |
| Starting pars: against the tide = seconds × easy pace × 1.25; the breach line 0.13 m of air a second | With the first values the Regular persona earned spring tide on both at its first try |
| A finished current is not offered again the same day | Opening the page again finds the day's next one, the same for everyone |
| A body that asks nothing is exactly a craft registered with `chapter: 0`; in one the outing is set aside, not ended, declined or left | One rule, read from what 05 registers. "No outing counted as abandoned or failed" |
| The light of an easy stretch stays on the water while the outing is aside; nothing leads TO anything | An offer may lie there; a target may not be set |
| Luma bides for any player who is out of the water, in any body | She cannot follow there |
| The point Luma makes for is a place in the world, found again on each frame's line | The line is cut afresh from the player every frame; a measure kept from frame to frame carried her 43 m ahead |
| Spring tide needs the player's own par (three results); "your usual" and the bar's marks are shown only then | A first try earned spring tide twice in the first whole swim |
| In the Moanara Isles only the lighthouse point moves, to (240, 262), with no new anchor | An added anchor between the mouth and the point was offered as an event site, and the water east of it is too shallow to lay a course from |
| Policies keep one state sample in ten and read markers, the prompt and the clock on demand | Two long runs were lost when the page could not hand back a sample for every frame |
| Easy stretches are laid as long as asked (a wander ends at 96 % of its length, a tenth more is asked for rounding, the way home goes by two places when one leaves it short) | The first voyage ran 13:12 of 17:25 |
| A gate is in sight, lit and named, from the last 75 m of the way to it | It first appeared seven metres short of itself: nobody could look at it and choose |
| A swim is two events, the peak, one easy event, the glide | Its peak fell at 77 to 81 % of the outing in play; now 62 to 65 % |
| The stand-ins take the times of the cards they stand in for | A sprint composed as a minute's peak was over in 26 s |
| The ending's last line promises a night, the whale or a swell only once the world publishes its own time | "Come after dark" in a build whose night is black |
| The hand-over says which craft it wants, and tells a player aboard another one | Both arms board whichever craft is on offer when they rise; the test boarded a seaplane |
| A craft taken for an event is always brought home when what comes next is not hers, however the event went | An event passed by left the player aboard with the way leading to a swimmer's gate |
| A craft's gate, come to from the float, is the first point of the event's course at least 70 m from where she lay (at most 60 m along it), faces down the course, is 18 m wide, and the course from it is still the length asked | At the course's start it was behind a boat's shoulder as she rounded the float: in the recording she came back in to it, went through it toward the pier, and the event began with its far mark behind her |
| The humpback's place is her brain's (`app.whale.brain.position`), never her group's | Tidewater poses her meshes itself and leaves her `group` at the world's origin: the escort had been led to (0, 0, 0) and "passed" a dozen plays there |
| The cue line is taken away while another owner's prompt is in Tidewater's pill | The pill lies over the middle of the line: beside the float neither could be read |
| Through a gate counts from either side; past it counts only going on, within twelve metres of a post | A rowed boat turns wide; and at 45 m a boat rounding the float had "passed" a gate she had not turned toward |
| A card may ask for a calm sea (`conditions: 'calm'`), and is held back only when the world has SAID the sea is not calm | 03's request. Until 08 publishes the sea the director knows nothing true about it |
| Play moved to the box (04's tools, the AMD card), and the Moanara Isles were played in a disposable merge there | The Mac stayed under the 8 GiB a run needs; nothing may be merged without Lekan |

## What is left

Nothing is queued. What the play and the looks leave open, most important first:

1. **A person.** Everything under "What a person must judge", with the four items added at 12:35
   on 2026-12-09 in `HUMAN_TEST_ADDITIONS.md` (the boat's gate, rowing through it, the one line
   beside the float, the escort beside her). No part of this prompt has been played by one.
2. **A first outing plays short** (a swim 83 to 90 % of its planned time, about a minute; later
   outings 98 to 107 %): see "What the true escort did to the clock". A first-time player's pace is
   not known when the first stretches are laid. If a person's first swim feels short, the remedy is
   to carry each stretch's unspent seconds into the next easy one; it is untried, and it changes
   every route's length, so it wants a round of play of its own.
3. **The hand-over outing runs over** (11:55 of 10:40): two minutes of rowing home after a
   fifty-second crossing. The composer plans a boat's event as if it began and ended at the float;
   it could plan the way out and the way home. And only the rowboat's hand-over has been played or
   looked at: the scull's and the seaplanes' get their gates by the same rule.
4. **The synthetic swimmer circles the humpback.** The escort counts a player within 19 m of her;
   whether a person can hold her pace (1.5 m/s at the surface, 2.6 below) at the dolphin's speeds
   is the verb's and a person's to say. If they cannot, the escort wants a rule about staying with
   her that does not need matching her speed.
5. **In the Moanara Isles** everything has been played by numbers and nothing looked at. When that
   world is merged (First Light's), `cur-scenarios.sh standard` and `handover` once more in the
   merged build, and one look.
6. Rivals are three runs 0.7 s apart on one short passage: placeholders for 09's ladders.

Known and not mine to fix: the default interface draws the event's panel over the water just behind
the player's dolphin, two of the ending's four beats, and a place card over a gate's name (07); the
cue line lies under Tidewater's pill and is readable only because it is mirrored into the pill, and
is taken away while another owner's prompt is there (07 places it properly); the world cannot show
an evening or a night under water, and does not yet say what its sea is doing (08); the harness
keeps a state sample for every frame unless a policy asks otherwise (09).

---

# Restoring the missing connections (2026-12-24 and 25)

Lekan's follow-up brief of 2026-12-23 for 02 ("Current · restore missing connections", in
`~/Downloads/Tidewater-Fable-Prompts/1-Start-here/Prompt-02-Current.txt`), run by Claude Fable 5.2
on the MacBook, with no helpers, on `game/02-current` from `64e189a`. Everything is a local commit;
nothing is pushed, merged into any branch, or deployed. The run record is
`~/Downloads/Context Dumps/2026-12-24/Tidewater 02 Current - restore missing connections (2026-12-24)/`.

**What kind of evidence each line below is.** *Node*: a rule tested without a browser, most of them
with a synthetic swimmer on the bay's recorded depths. *Lab*: 09's own harness judging the default
interface from outside the page, on the box. *Page*: this branch's `cur-frame.mjs`, the same way.
Every "player" is a script. **No person has played any of it**, and nothing here says the clock
feels fair, the Dip feels like a welcome, or the view at the ending is worth arriving at.

## What was found disconnected, and what was done

| | As it was at `64e189a` | Now |
|---|---|---|
| The pod at the surge's second tier (K044) | 08's bay asks `arcade.current.pod`; the director had no such member, so no pod ever joined a surge. 08 wrote `02-pod.patch` and tried it with a tier said by hand | `director/pod.ts`. The patch is reconciled, not applied: as written, an event of the current that stationed a companion the bay already had left the bay's claim standing, and the bay's later release let go of the event's pod. An event now has first call; the bay is refused meanwhile. A companion that is let go swims away and fades over 4.5 s instead of vanishing, and one the bay calls can catch a swimmer in a surge (the shared 7.5 m/s never did) |
| 08's five ending views (K039) | The director built its bay with an empty list of extra places and chose finishes from its own seven. `finish.face` was written on every finishing place and read by nothing | The finishing places on the place registry (08's meadow, mooring field, far buoy, sea stack and deep bowl) are put to the bay's own tests in the world in play and are places an outing may END and nothing else. The way home turns in to arrive facing the place's view, and ends at the place (it ended ten metres short). The ending records the place, the hour, the player's heading and the game's actual camera |
| The sea stack | The director's anchor for the east head stood 19 m from the middle of the stack 08 added later; the ways knew only the sea bed. 06 recorded the dolphin meeting stone 2.7 s after `outing:glide` in every merged outing | The ways keep 22 m clear of the stack's middle; the anchor is moved out of its reach; Luma and the pod do not swim into it |
| The length Today shows (K016) | `compose()` made the first current and the welcome back a Dip "whatever was asked for". Today showed the saved or default Swim. 07's launch then called `again()`, which made it the day's second current | One rule, `core/book.ts planNow()`, read by Today (`today().plan`, `.suggested`) and by the director. The Dip is the default only; a length or mood the player chooses wins, and the first current then still teaches the breach with nothing all-out. A current still on offer is composed again when the plan changes; one that has begun keeps its plan. The welcome back lasts until the first outing of the day back has ended (it was lost on a reload) |
| The clock (K017) | Nothing ended an outing but arriving home; a player on the way home who did not arrive was brought the ending after the glide's time and two-thirds again and 25 s. The interface's countdown (the plan's time less the time run) stood at 0:00 for up to 109 s, and for ever for a player who did not follow the light. A first outing played 83 to 90 % of its plan; a hand-over 112 % | THE TIMEOUT RULE, below. The route is fitted to the time; a craft's way out and home are part of the plan |
| Each day's minutes (K024) | The document kept a week's total and which days were active. 07 kept its own per-day seconds and shared the unknown remainder evenly | The document keeps each day's measured seconds from now on; `progress.weekDays()` gives exact days, and for a week or a day from before, no figure: a floor of what is certain and the seconds that are unassigned. Opening the game no longer writes to the save |
| Ghosts and records (K026, P03) | A passage record was `<kind>:<passage>`: the scull and the rowboat shared one, the three seaplanes another; nothing said which world or which ends. A ghost was shown wherever its key matched | `progress/course.ts`: a record, a par, a mark and a ghost belong to their course (body, world, route, rules) and their body. Another course's run gets a record of its own beside the old one; nothing kept is renamed or deleted. A ghost or a rival is shown only over the course it was made on |
| The water query | In a build with every lane the director's nine points were refused on every load (10's finding on candidate A): the light and Luma rode at mean sea level | It takes what there is, down to one, and shares them in time (`director/soundings.ts`) |
| Flying animals | The current could have composed a flying animal's event into a swim, led the player to the float for it, and misread a soaring animal as having left | A body that asks nothing is never asked for by the current. `begin()` does not begin in one |

## THE TIMEOUT RULE (a decision of this session, for Lekan to confirm)

**An outing lasts the time its plan says. Its clock runs whenever the bay is not held by a card and
the outing is not set aside for a body that asks nothing. When the clock reaches nought the outing
is over: the ending comes at once, and once, wherever the player is.**

What stays of "it leads and never pushes": the WAY waits where it was for a player who leaves it,
nothing is ever "declined" by the clock (an event that no longer fits is put down without a word),
and the ending by the clock is a finished outing, with "Keep swimming" on its card.

What changes: a player who stops, or swims off somewhere else, is no longer waited for
indefinitely. The original design said "leave it and it waits at the last point; swim back and it
resumes", and until 2026-12-24 that included the time. I changed it for three reasons, in this
order: the approved interface shows a session of so many minutes and a countdown, and a countdown
that stops because the player has stopped is the stalled clock 07 reported; 09's acceptance set
asks that the game end an outing itself when its time has run, by a keyboard player who only kicks
(`lab-frame expire`); and the brief asks for "automatic completion" to be truthful. A first version
(commit `f1872f0b`) let the clock wait and run out only on the way home; under it such a player
was never brought an ending, so it was replaced (`4a39ea0f`).

**To go back** to an outing that waits for ever: in `director/Outing.ts`, the clock step in
`update()` (`this.t = Math.min(this.t + dt, …)`) and the two lines after it are the whole rule.
The route-fitting (`schedule`, `fits`, `turnHome`) can stay either way.

The parts of it, each a test in `test/arcade/current/clock.ts`:

- What is left is `plan.totalSec - outing.t`: it never rises, and is nought only when the outing is over.
- An easy stretch is laid longer when the outing is ahead of its plan (up to 1.8 times) and
  shorter when it is behind (down to half, and never under the rest that is owed).
- An event is offered only while it, its way out and home if it is another body's, and a quarter
  of the way home's time still fit. When what is ahead no longer fits, the current turns for home
  (`outing:homeward`).
- An event passed by, left or over early takes nothing off the clock: the stretch after it is laid
  the longer. The countdown does not jump, except once: when the way home is laid and the bay has
  no way long enough for the time left, the clock is set to what the way will take.
- The way home is laid to arrive five seconds before nought. A player who is making way and is
  within ten seconds of home when the time runs out is waited for, for ten seconds at most.
- A craft's way out (60 s) and home (90 s) are part of the plan (`Segment.detour`), and such an
  event takes the place of two: a swim with a row in it is planned at about 11:30.

**What it costs, measured.** A swimmer who is behind when the last, easy event of an outing comes
is led home instead of to it: 6 of 54 followed outings at 3.3 to 5.2 m/s, mostly the slowest. The
cause is that the easy stretches the bay can give run a little longer than asked and a rest is
never cut under what is owed, so time lost is made up only on the way home.


## What was played in the default game

**The route, every time:** the page a player gets. First Light's candidate A (`65368d37`, every
lane) merged with this branch in a detached trial on no branch, copied to the box and checked
byte for byte against its source before each run, served on `127.0.0.1`, opened at
`/?noAudio&noCamera&today=1` (and `&world=legacy` for the original island; the default world is
the Moanara Isles). The interface is the default one, Astra's package in its frame, driven from
outside the page by real pointer presses and real keys; everything judged is read from the game
(`window.__ARCADE.state()`, the director, the bus, the saved document). `plan`, `welcome`, `pod`
and `reflect` use a saving profile of their own; `clock` and `adrift` use `noSave`. The two picture
parts (`view`, `pod --pictures`) are not the default interface and say so.

The trials (each: types clean; the whole arcade suite on the original island all passing;
on Moanara candidate A's own one failure, `bay/swim.ts`, the sea stack at burst pace, 08's and 19's):

| Trial | Is | Suite, original island | Suite, Moanara |
|---|---|---|---|
| `863bad41` | A + 02 `4a39ea0f` | 4,231 of 4,231 | 4,195 pass, 1 fails |
| `5d6999f4` | A + 02 `b162f7a6`, `FLAGS.md` regenerated | 4,241 of 4,241 | 4,205 pass, 1 fails |
| `f2536ebd` | A + 02 `8d48ce93`, `FLAGS.md` regenerated | 4,248 of 4,248 | 4,212 pass, 1 fails |
| `c2bbca98` | A + 02 `f7ce482c` (the same flag list) | 4,252 of 4,252 | 4,216 pass, 1 fails |
| `2f338e4a` | A + 02 `85cda084` (the same flag list) | 4,256 of 4,256 | 4,220 pass, 1 fails |
| `73bea632` | `c2bbca98` and 07's two seams as 02 asked for them (`07-today-plan.patch`, `07-reflect-scale.patch`): for two runs only, never to be taken from | not run | not run |

Every run, in the order played (results and stills: `02-current/.local/box/<name>/`, copied to the
run folder's `evidence/`). "Script" in the last column means the fault was this branch's check
script, not the game, and says what was done about it.

| Run | Trial, world | Verdict | What it shows |
|---|---|---|---|
| 09's `lab-frame` `today`, `expire`, `returning` (`cur-trialA-863bad41-frame-legacy-01`) | `863bad41`, original | PASS 12 of 12, 8 of 8, 9 of 9 | 09's own acceptance of the default interface. `expire`: a keyboard player who only kicks; the game ended the outing itself 258 s after the launch and the countdown was never seen at nought. **On candidate A itself 09's `expire` fails** (`accept-A-20261224-moanara-01`, 09's run, read on the box: "the countdown the player is shown reached zero 241 s after the launch, and 151 s later the outing was still under way with nothing said"): that is the before |
| `plan` | `863bad41`, original | PASS 16 of 16 | A fresh saving profile. Today shows "Dip 4 min"; the book and the director plan the introductory Dip (305 s, first). How long pressed to Swim, Voyage, Dip, Swim: the current on offer is composed again each time (620, 1,040, 305, 620 s, each said to be chosen, still the first, still on offer). Today's own button launches what is shown. Astra's countdown is the director's clock to the second. Pause holds it (608.6 s before and after three seconds). `again()` is refused while the Swim runs and a Voyage planned meanwhile changes nothing of it. Finish ends it once; the ending carries the four beats. Done: Today offers the Voyage, and the next launch is that Voyage, the day's second |
| `clock` | `863bad41`, original | PASS 13 of 13 | A Dip steered along the light by the keyboard. The game ended it itself, once, by arriving, after 236.2 s of a planned 245 (6.1 s left), both events taken. 237 looks a second apart: the countdown never rose, was never nought while the outing went on, and Astra's was within 1.0 s of the director's. Ended at `home`, the player 5 degrees and the camera 1 degree off the place's view. No `deep:touch` after `outing:glide`. The current held 4 water-query points |
| `pod` | `863bad41`, original | PASS 7 of 7 | Kicks by the keyboard until 01's verb said the second tier (11 s): both companions called by 08's bay at once, `world:appearance pod` once; let go when the surge fell, swimming away for about 5 s, `pod-leaves` once |
| `welcome` | `863bad41`, original | PASS 6 of 6 | A version 2 save last swum six days before, a lively Voyage its saved setting. The book and the director plan a calm Dip, a welcome back. **Today shows the saved "Voyage 18 min" and that is what is launched** (07's Today takes the saved setting before the book's plan; see K016). The save in storage is byte for byte what it was after opening the game and looking at Today |
| `view` | `5d6999f4`, original | FAIL (script) | The script's swimmer did not move with the interface off; the dolphin stayed 23 m short. Rewritten: the dolphin is put where an ending leaves it |
| `podlook` | `5d6999f4`, original | INCONCLUSIVE (script) | The same: no tier was earned with the interface off. Replaced by `pod --pictures` |
| `escort`, inshore weekend (`bayWhale=inshore`) | `5d6999f4`, original | FAIL 3 of 4 | Within 19 m of her for 60 of 60 s, **and turned 74.8 rad doing it, about twelve full circles** (her pace 1.5 to 2.2 m/s, the swimmer's 5): the script never stopped kicking and steered for a place beside her, as the swimmer of 2026-12-09 did. This is the fault K021 names, reproduced; the script's swimmer was then given the way the escort's lane asks (below) |
| `clock`, `finish=place:meadow&bayMood=noon` | `5d6999f4`, original | PASS 13 of 13 | One of 08's five as a real ending: arrived at the seagrass meadow, 2.9 m from the place, the player and the camera 6 degrees off its view, 238.5 s of 245 |
| `plan` | `5d6999f4`, Moanara | PASS 16 of 16 | As on the original island |
| `clock` | `5d6999f4`, Moanara | PASS 13 of 13 | Ended at `point` after 244.4 s of 245. All five of 08's places are in the director's bay in this world too, none refused; the stack's keep-out is at (176, 178). **Found: the point's view as written (-0.5 rad) faces 178 degrees away from the lighthouse it is "under" in this world (163 on the original island), and the player arrived 31 degrees off even that, the camera 30** (the fix is `8d48ce93`) |
| `pod` | `5d6999f4`, Moanara | PASS 7 of 7 | As on the original island |
| `view` | `5d6999f4`, Moanara | FAIL (script) | As above |
| `escort`, offshore | `5d6999f4`, original | FAIL 3 of 4 | Within 19 m for 60 of 60 s, turned 68.2 rad, about eleven circles (her pace 1.5 to 2.8 m/s; as above) |
| `adrift` | `5d6999f4`, original | PASS 9 of 9 | A Dip by a player who only kicks and never steers: both events put down without a word, the outing ended by the game at exactly its planned 245 s, once, results shown ("Time's up") |
| `clock`, `finish=point` | `f2536ebd`, Moanara | FAIL 12 of 13 (script) | After the fix: arrived at the lighthouse point 3 m from the place, the player 4 degrees and the camera 7 off its view, which is now the lighthouse (face 2.6 rad; it was -0.5). 234.6 s of 245. The one failure is the script's: it asked that the hour suit the place, and a place named in the address is taken whatever the hour (the record truthfully says `suitsHour: false` at 16.4 h). The check now asks for the truth; played again at a suiting hour below |
| `view` | `f2536ebd`, original | PASS 3 of 3 | Each of 08's five and the point: the dolphin put three metres short of the place on its heading (where an ending leaves it), at an hour the place suits; the game's chase camera 0 degrees off the place's view at all six. Twelve stills, two of each (see K039: what they show) |

## A result for every item of the brief

**Common to all of them.** *Tested revision:* `game/02-current` with its game code as it is at
`85cda084` (Node: 1,226 checks of 02's in 28 files; `tools/arcade/check.sh` all passing, arcade
1,397 in 37 files, golden signals 23 of 23, 30 flags); in the page, the trials above (each line
names its trial, and so which commit of the branch it had). *Dirty state:*
of the game, none: every run was of a committed, clean trial tree, and the box's copy was checked
byte for byte against it. Of the check script, this: between the third and fourth batches
`cur-frame.mjs` was changed and used from the worktree before it was committed (each run's log
names the fingerprint of the harness copy it used); all of it is in `f7ce482c` and `82bd4356`, and
every run from `cur-73bea632-welcome-legacy-01` on used the script as committed (`b1d5c99f`). *Route:* as said at the top of the last section.
*Kinds of evidence:* **source** (read in the code at `64e189a6` and candidate A), **Node** (a rule
tested without a browser), **lab** (09's harness), **page** (this branch's `cur-frame.mjs`),
**body layer** (synthetic poses through the real input chain). All of it is synthetic. **Real
player: none. Nothing was played by a person**, so no line below says that anything feels right.

### K016 · the same length and mood in Today, in play, in the results and in the director: done on 02's side; one seam waits for 07's commit

- **Before (source; 07's record):** `compose()` made the first current and the welcome back a Dip
  whatever was asked; Today showed the saved or default Swim; 07's launch called `again()`, which
  made the first outing the day's second. A `noSave` trial never met first use.
- **After (Node):** `plan.ts` 26: one rule, `book.planNow()`; the Dip is the default only; a chosen
  length or mood wins; a current on offer is recomposed, one begun keeps its plan.
- **After (page, a fresh saving profile, both worlds):** `plan` 16 of 16 twice. Untouched default:
  Today "Dip 4 min", the book and the director the introductory Dip. Explicit Dip, Swim and Voyage:
  each recomposed and launched as shown. A plan for the next outing made while one runs: kept for
  the next, the running one untouched. The clock in play is the director's. The results say the
  Swim's own length and how it ended.
- **After (page, six days away, a Voyage saved):** `welcome` 6 of 6: the book and the director plan
  the easy Dip; **Today shows the saved Voyage and launches it.** What is shown is what is begun
  (never one length shown and another played), but the welcome back's Dip is not what a returning
  player with a saved length sees. That is two lines of 07's `ui/logic/models.ts`
  (`docs/arcade/02-current/07-today-plan.patch`); 07 applied it in its working tree on 2026-12-25
  (its answer in `REQUESTS.md`, 06:10), uncommitted.
- **Not right, not 02's:** the control's names are round ("Dip 4 min" for a first Dip of 5:05; "10
  min" for a swim with a row in it of about 11:30). 07 keeps them as the lengths' names (its
  answer); the clock on the water is the true one.
- **The genuine Dip stays gentle:** with nothing chosen, the first current is a Dip of about five
  minutes with the breach as its skill and nothing all-out; the welcome back is a calm Dip, eased;
  no Dip ever holds another body's event. A length chosen on a first day or a day back keeps
  "nothing all-out" (Node, `plan.ts`, `director.ts`). The first Dips played held pod run and
  against the tide, the second of them a hard event played at a steady effort, as that rule has it.
- **Next dependency:** 07 commits its working tree; 10 takes it and this branch into candidate B;
  then `cur-frame welcome` (it judges "Today shows the same Dip" by itself when that is so).

### K017 · remaining time and automatic completion: done; the rule is Lekan's to confirm

- **Before:** 02's record of 2026-12-09: first outings ran 83 to 90 % of their plan, a hand-over
  11:55 of 10:40. 07's: the countdown stood at 0:00 while a route finished. **Lab, on candidate A
  itself (09's run):** `expire` fails, the countdown at zero 241 s after the launch and the outing
  still under way 151 s later.
- **After (Node):** `clock.ts` 48: exact nought (the ending comes in the frame the clock reaches
  it, once); paused time (a card holds it; a body that asks nothing sets it aside); the final
  stretch (laid to arrive five seconds early; a player within ten seconds of home is waited for,
  ten seconds at most); finishing once by arriving, by time and by Finish; a hand-over to the
  rowboat and one to a seaplane, way out and home inside the plan.
- **After (lab):** 09's `expire` passes on the trial: ended by the game 258 s after the launch.
- **After (page):** three Dips swum along the light ended by arriving at 236.2, 238.5 and 244.4 s
  of 245 (and 234.6 after the last fix); one never steered ended by time at exactly 245.0 s;
  Astra's countdown within a second of the director's at every look; Pause holds it; Finish ends
  it once.
- **The rule agreed with 07:** `DECISIONS.md` 2026-12-25 (the timeout rule, `director.clock()`,
  `summary.outing.by`); 07 reads `by` for its results' word (its answer, 06:10: `finish` is
  "Finished early", `arrived` and `time` are "Time's up").
- **Cost, measured (Node):** 6 of 54 followed outings at 3.3 to 5.2 m/s are led home instead of to
  their last, easy event.
- **After (body layer, the combined build, a hand-over to the rowboat, twice):** boarded by both
  arms, the crossing rowed, stepped off, the event after it taken, the ending by itself. 10:04 and
  10:51 of a planned 11:50, never over (it was 11:55 of 10:40). With the director's clock read
  every second in the second: it began at 709 s, never rose, read 3.8 s when the outing arrived,
  and dropped once by 55 s at the turn for home.
- **Not as good as Node's model says:** that drop. The plan allows 150 s for the way to the boat
  and for bringing her home; this player needed about 95. A countdown that loses 55 s in one
  look is truthful afterwards and a surprise at that moment. The allowance (`HANDOVER_OUT_S`,
  `HANDOVER_HOME_S` in `compose.ts`) is a guess until a person has done it; I have not tuned it to
  one synthetic player.
- **Skipped:** a hand-over by an aircraft in a browser (Node only: no synthetic player can fly an
  event inside an outing).
- **Next dependency:** Lekan's word on the rule (`LEKAN.md`); 07's commit (the results' word); a
  person's hand-over, to set the allowance.

### K021 · the whale escort at an ordinary pace: the fault confirmed, 02's part changed; her pace is not 02's

- **Reproduced (measured in Node with 01's verb as merged):** the dolphin has no steady pace
  between 0.44 m/s (0.4 kicks a second) and 4.83 m/s (0.6 a second); the humpback makes 1.5 to
  2.8 m/s (the engine's own, vendored). Nobody can match her pace. **Page:** a swimmer who keeps
  kicking and steers for a place beside her stays within 19 m for 60 of 60 s and turns eleven to
  twelve full circles doing it, on an inshore weekend and offshore alike.
- **Fixed on 02's side (`4fe368d5`):** the escort's water is a lane along her course (19 m to
  either side and astern, 60 m ahead, 11 m deep), so a swimmer who goes on ahead and glides is with
  her and need never turn back; the cues say so ("Ahead of her. Glide, and she comes alongside.").
  Node: `events.ts` 144.
- **After (page, the default game, pursuit against side by side):** the same script swimming as
  the lane asks (on ahead along her course, the key let go while more than twenty metres ahead of
  her). On an inshore weekend: in her lane 58 of 60 s by position, 55 by the event's own count
  (high water), gliding for 36 of them, and a quarter of a circle about her in all, against
  twelve. Offshore: 56 of 60, 55 counted, gliding 42, a quarter of a circle against eleven.
  **Both runs are recorded as FAIL**, by the check as it was then written: it added up every
  change of the swimmer's heading (19.5 and 28.5 rad), which counts a keyboard swimmer swinging
  its head while it lies almost still. The check now measures going round her, and both were played again with
  it (the last runs, below): 57 and 55 of 60 s, 0.27 and 0.21 of a circle.
- **Not shown to a player in candidate A:** the escort's own lines ("Beside her. A few beats, then
  glide: she sets the pace."). Astra shows the game's cue from 07's working tree of 2026-12-24 on.
- **Not 02's:** her pace. Only 08's layer over the engine's whale could slow or quicken her while
  she is escorted (asked, `REQUESTS.md` 2026-12-25 01:26; unanswered).
- **What no script can say:** whether gliding beside a whale that comes up from astern feels like
  keeping her company. **Next dependency:** 08's answer; a person in the water with her.

### K024 · each weekday's own activity beside the week's total: done on 02's side; shown by 07's working tree

- **Before (source):** the document kept a week's total and which days were active; 07 kept its own
  per-day seconds and shared the unknown remainder evenly among active days.
- **After (Node):** `days.ts` 20. From now on each day's measured seconds are kept
  (`WeekRecord.byDay`; `progress.weekDays()`, `today().week`). A day from before is never given a
  figure: it is said to be unknown, with a floor of what is certain (the outings finished on it)
  and the seconds that cannot be assigned said as one number. Looking at an old save writes
  nothing, not a byte; a swim after it adds only the new day, and the old total grows by exactly
  what was swum. A swim across midnight, the missing hour and the hour that comes twice: each day
  its own seconds.
- **After (page):** an older save opened and Today looked at: the document in storage byte for
  byte what it was (`welcome`); 09's `returning` 9 of 9.
- **What a player sees is 07's:** from its answer of 2026-12-25 06:10, its working tree reads
  `weekDays()`: a known day is measured; unassigned seconds are carried on the unknown days as an
  even share above each floor and **said to be estimated** (a dashed outline, "Dashed: estimated",
  "about N (estimated)" to a screen reader), because Astra works the week's total out of the seven
  figures. Nothing of it is written to the save. Not played by me in a page (it is not in any commit).
- **Next dependency:** 07's commit; then a returning save of the old kind looked at in Astra's log.

### K026 · a best run's ghost as the body that made it: the record and the rule are done; the drawing is other owners'

- **Checked first, as asked:** the aircraft owner's ghost. 04 already plays a kept lap back as a
  ghost aircraft, in 02's ghost format, inside its own events (`events/seaplane/ghost.ts`: the
  bank and pitch read back from the path), and 03 rows ghost crews in its regatta and takes rivals
  by `addRival` (`events/row/`). Those are their own courses. What does not exist is a seam through
  which 02's *passages* (the timed runs between two places) could ask a craft's module to draw a
  kept passage run as that craft.
- **Before (source):** a passage record was `<kind>:<passage>`: the scull and the rowboat shared
  one, the three seaplanes another; nothing said which world or which ends; the ghost of a run not
  swum was an unnamed point of light.
- **After (Node):** `course.ts` 37, `passages.ts`, `ghosts.ts`: a record, a par, a mark and a ghost
  carry their course (body, world, route to the metre, rules) and their body. A craft's run is
  kept per craft (`row:<passage>:scull`); the old shared records stay as they are and are compared
  with nothing. A ghost is shown only over the course it was made on, and only to the body that
  made it; one kept before there were keys is shown only if its own path runs this course. A
  swimmer's ghost is the dolphin, as before. A run by boat or air is still a point of light, now
  labelled with its body's name.
- **Not done, and why:** drawing that ghost as the craft. It needs the owners' models and a seam
  (asked of 04, 18 and 03, `REQUESTS.md` 2026-12-25 01:26; unanswered). "Stable courses only": the
  daily current's own courses change with the day and keep no ghost, as before.
- **Next dependency:** 03's and 04's answer; the RIVAL pass for how a rival is drawn.

### K044 · the two companions alongside at an earned second tier: done

- **Before:** 08's bay asked `arcade.current.pod`, which did not exist; 08's `02-pod.patch` was
  tried with a tier emitted by hand.
- **Reconciled, not applied:** `director/pod.ts` (`7cafd4d1`). As written, the patch let the bay's
  release let go of a companion an event of the current had since taken. Now an event has first
  call and the bay is refused (`station()` answers false) while one holds them. **Do not apply
  `02-pod.patch` in a build that has this branch.**
- **After (Node):** `pod.ts` 31, among them: the bay never takes a companion from a running pod
  event, and gets them back when it ends.
- **After (page, both worlds, a real tier):** the second tier was earned by the keyboard through
  01's verb (11 s of kicks; nothing emitted by hand), exactly two companions were called alongside
  at once (`world:appearance pod` once), and when the surge fell they were let go and swam away
  over about five seconds (`pod-leaves` once). `pod` 7 of 7 on the original island and on Moanara.
- **Two faults of 02's own found by looking and measuring, both fixed:**
  1. *They crossed as they left* (`f7ce482c`). The first daylight picture of them leaving showed
     the two turned toward each other, across the player's bow: the side a released companion
     turned to went by its number, and 08's bay stations them the other way about. It now turns
     away from the middle of the pod. Played after: each 4.7 m out on its own side when let go and
     24.5 m out 2.5 s later, neither ever across the player's line; the picture shows them turned
     outward.
  2. *One never came* (`85cda084`). In one run of four the tier was earned a few seconds after
     leaving the float, and the second companion was 21 m astern when they were let go and did not
     move at all as it "left". A companion was first put in the picture twelve metres astern of
     its station without asking whether it may swim there, and a body in forbidden water can only
     turn on the spot. It is now put in allowed water, and one that finds itself in forbidden
     water is never held there. The page runs after this fix are in the last runs, below.
  The first passing page runs (7 of 7, three times) did not see either: they counted who held the
  companions and when, not where they were. The check now measures where.
- **Skipped:** a tier earned *during* a pod-run event in a page (Node only).
- **Next dependency:** none for 02. 08 may drop its patch.

### P01 · the calendar and returning, across gaps and date boundaries: verified, no fault found

- **Reproduced first (Node, on the real progress document with the game's own clock):** `gaps.ts`
  44. A five-day return (four is not one): a welcome, an easy Dip, nothing earned lost, no line
  about absence. One missed week: the tide holds. Two: it rests, never "broken", the best run
  remembered. A year away. The whale's weekend in months that begin on a Saturday and a Sunday.
  The full moon's five nights, and after midnight. A new month and a new year for the monthly run.
  Both clock changes of 2027 (a swim across the missing hour and through the hour that comes
  twice; days away counted in whole days). A swim across midnight on a Sunday. The clock put back
  three weeks and forward again: nothing lost, no welcome invented.
- **Page:** the six-day return above (`welcome`) and 09's `returning`.
- **Nothing was changed for this item.** Next dependency: none.

### P02 · the six chapters and Open bay, end to end: verified, no fault found

- **Reproduced first (Node, a saved replay of seven weeks, exported and imported):** `chapters.ts`
  25. A chapter is found waiting each kept week for six weeks and announced once; the seventh
  announces nothing. What was done early is kept at once with the day it was done and entered when
  its chapter opens (a butterfly flown and the sea stack found in week one, entered with the
  third; a seaplane boarded early, with the fourth; the racer, with the sixth). The free birds are
  open from the first minute and what there is to do in them waits for the third chapter. Bodies
  open by chapter: the scull the second, the first seaplane the fourth, the racers the fifth and
  sixth. Open bay (the setting, `?open`, and a run that saves nothing) opens every body and event
  and **never moves the log**: after every body was tried and a later chapter's event finished
  there, the log was still on its first page, with it all kept for when its chapter opens.
- **Not covered here:** 04's own cup results (which seaplane a cup gives) are 04's tests; 02's
  part is that a body is open when its chapter is.
- **Nothing was changed for this item.** Next dependency: none.

### P03 · marks that mean something, and only like compared with like: done (Node); see K026

- **Before (source):** the director's own note said why a daily course cannot reuse a ghost;
  nothing enforced it for passages or the fixed monthly course.
- **After (Node):** `course.ts` 37 and `marks.ts`: a stable course key of body, world, route and
  rules (`COURSE_RULES`, raised when a result is timed or judged differently). A run over a course
  whose ends moved (the Moanara lighthouse, a re-sited place) gets a record of its own beside the
  old one; nothing kept is renamed or deleted. Par adapts within a course only. A ghost made on
  another course, in another body, or by another kind is refused with its reason and is never the
  player's own marker.
- **Next dependency:** the RIVAL pass and 09 take rivals by the same key (answered in 09's entry).

### K028 · the ending's four beats, a real best moment, and two optional answers that change later plans: verified, with one defect confirmed at 07's seam and one thing for Lekan

- **Inspected first (page, Astra's own results, three kinds of ending; the stills are in the run
  folder):** an outing that arrived home, one the game ended by its clock, and one cut short by
  Finish. Each shows what was done (elapsed, planned, kicks, leaps), the log's entry with Read, the
  two optional questions unanswered, the next line ("Next time, circle the float."), and the week
  beside it. The ending the game hands the interface carries all four beats each time (what was
  done; the best moment or none; the tide; the log and its next line): judged after Finish in
  `plan` and `reflect`, and for an outing the game ended itself in the last `clock` run.
- **Confirmed defect 1, fixed by 07 in its working tree:** an outing that arrived home said
  "Finished early" (Astra compared the elapsed time with the round minutes). 07 now reads
  `summary.outing.by` (its answer of 2026-12-25 06:10).
- **Confirmed defect 2, 07's file, asked with a patch (`reflect`, 8 of 12):** Astra's two answers
  are saved one place too low. "Fine" and "Some", the middle of five, are saved as 2 and 2 and the
  next current is eased ("the last outing was rated a little hard"); "Good" and "Hard" are saved
  as 3 and 3 and ease nothing. The game's two taps are 1 to 5 (`core/Progress.ts`, the composer's
  `easeFor` and `offerFor`); the adapter passes the option's place, 0 to 4 (`ui/module.ts:484`).
  One line: `docs/arcade/02-current/07-reflect-scale.patch` (`REQUESTS.md` 2026-12-25 06:56).
  02's own rule was not changed: its tests (`director.ts`, `plan.ts`) hold on the 1 to 5 scale.
- **What is right in the same run:** the questions are asked anew and unanswered at every ending;
  an answer goes on that outing in the saved document and on no other; an earlier outing's answer
  is not touched by a later one; an ending left unanswered saves no rating. A chosen answer is
  kept (it is in the save as soon as Done is pressed) and acts on the next current, never on the
  one in hand.
- **The best moment's picture: not shown in the default interface.** The game takes one
  (`director.still()`, `ending.moment` with `image`), and 07's earlier ending card draws it
  (`ui/cards/ending.ts`: the still with its number, or the number alone). Astra's results have no
  place for it (07: Lekan's design; listed for him). So "a real best-moment still" exists in the
  game and is not seen by a player of the default game. **Lekan's decision.** Whether the still
  itself is a good picture was not looked at in this follow-up. An outing cut short after a few
  seconds has no moment (`moment: null`); the Dip swum to its end in the last run had one, "High
  water on pod run", 40 s, **and a picture was taken with it** (a JPEG of 2,875 characters). On
  the box the game's canvas is not presented, so what that picture shows is not known.
- **The week beside the results read 0 active minutes** in these runs, correctly: the script holds
  one key (one kick), which is not activity. It is not evidence about the week's counting, which
  is Node's (`week.ts`, `days.ts`) and 09's `returning`.
- **Next dependency:** 07 takes the one line; Lekan says whether the best moment's picture has a
  place in Astra's results.

### K039 · the glide home choosing 08's five ending views at their hours: connected and faced; the eye is under the water

- **Inspected first:** no later integration had wired them. Candidate A's director is `64e189a6`:
  `new Bay(water, [], …)`, finishes chosen from 02's own seven places, `finish.face` read by nothing.
- **After (Node):** `finishes.ts` 42. The finishing places on the place registry (08's meadow,
  mooring field, far buoy, sea stack and deep bowl) are validated in the world in play (in the
  water, reachable, clear of stone) or refused with a reason, and are places an outing may END and
  nothing else. Each is chosen only at its hours, over 123 routes; the way home turns in to arrive
  along the place's heading and ends at the place. The lighthouse point's view is the lighthouse,
  wherever each world has it.
- **After (page, both worlds):** all five are in the director's bay, none refused; the place under
  the stack is moved clear of it (22 m keep-out) and no outing met stone after `outing:glide`.
  One of the five as a real ending (the meadow, named in the address at noon): arrived 2.9 m from
  it, the player and the camera 6 degrees off its view. The point after its fix: 4 and 7 degrees
  in one arrival, 31 and 25 in another (a keyboard holds the last turn only so well).
  Put where an ending leaves the dolphin, the camera is 0 degrees off the view at all six, in both
  worlds.
- **Recorded at every ending (`state().outing.last.view`):** the place and who authored it, the
  hour and whether it suits, whether the player arrived, the heading, the game's actual camera and
  how far each is off the place's view, and how far under the surface the camera's eye was.
- **Found, and not 02's to change: the eye is under the water.** The chase camera follows the
  dolphin about a metre down. Measured against the engine's own water query: 0.4 to 1.3 m under at
  moving arrivals (one instant in a swell trough read 0), 0.7 to 1.1 m under at rest at each of
  the six places. The stills, two of each place in each world, show it: "as the game shows it" is
  the dolphin from behind under water (under the stack: its foot, no sky); "from above the water"
  on the same heading is the stack against the sky with the lighthouse behind it, the moorings
  before the village, the lighthouse on its point. The camera rig is 01's; whether an ending lifts
  the eye is Lekan's decision (`REQUESTS.md` 2026-12-25 07:02, with what 02 can hand the rig).
- **Not seen in a page:** one of 08's five chosen *by the hour itself* in a played outing (the
  hours played led to the float and the point; the meadow was named in the address). That choice
  is Node's.
- **Next dependency:** Lekan's word on lifting the eye; then 01's rig and 07's results (which
  cover the bay at once).

### Kept intact: K015, K018, K020, K022, K023, K025

All of 02's earlier tests pass at the tip (the counts are of the files that guard each; 1,222 in
28 files in all; `tools/arcade/check.sh` all passing, golden signals 23 of 23), and each was seen
again in the default game where a run above touches it.

| Item | Guarded by (Node) | Seen in the page | What changed under it |
|---|---|---|---|
| K015 seeded outings: warm-up, skill, events, rest, peak, a calm glide home | `director.ts` 39, `outing.ts` 99, `calendar.ts` 54 | every `clock` run: warm-up, events, rests, the glide, an ending | A craft's way out and home are now inside the plan's time, and such an event takes the place of two. A plan with no craft in its pool is as it was: 10,800 of 10,800 plans (120 days, three lengths, three moods, two outings a day, five kinds of history) are identical segment for segment to those of the composer in candidate A, run side by side in Node. With a boat's event in the pool 1,939 of 2,160 are identical and the boat is in 87 plans where it was in 163 |
| K018 the luminous current, gates, Luma, no forced route | `outing.ts`, `ribbon.ts` 25, `luma.ts` 60, `bay.ts` 69 | `clock` (followed, 10 m off the way at worst), `adrift` (never followed: nothing declined, both events put down without a word) | **One thing is no longer so, by the timeout rule:** a player who leaves the way is not waited for indefinitely. The WAY still waits where it was and resumes; the TIME does not. Eight earlier checks were restated to the new rule in `outing.ts` and `director.ts`, in the same commits as the rule (`f1872f0b`, `4a39ea0f`), among them the four that said a stopped player is waited for: a quarter of an hour in the warm-up and short of an open gate, ten minutes at the float and ashore ("nothing times out") |
| K020 pod run, against the tide, escort, narrows, the monthly lighthouse course | `events.ts` 144, `whale.ts` 11 | pod run and against the tide in every Dip; the narrows and the escort in the escort runs | The escort counts a lane (K021). The others are untouched |
| K022 progress version 2, earlier records kept through export, import and migration | `progress.ts` 109 | a version 2 save opened unchanged (`welcome`) | The document gained each day's seconds for a week (`byDay`, and for a week begun before them what it had till then) and a record's and a ghost's `course` and `body`: all optional, all read as absent in an older save, none written into one by opening it. Still version 2 |
| K023 generous active weeks, 5, 75 and 150 minutes, a forgiving return | `week.ts` 35, `tide.ts` 37, `gaps.ts` 44 | Astra's week panel (the three marks, "Another 5 minutes lights the tide") | Nothing |
| K025 three marks, rolling par, records, the log by chapters | `marks.ts` 48, `log.ts` 36, `chapters.ts` 25, `course.ts` 37 | the escort's mark in its event's result ("High water", 55 s) | A record now belongs to its course and body (P03). On an unchanged course a kept record, its par and marks are the same record |

## For the integration owner (10 First Light): the handoff

**Take** `game/02-current` at its tip, which `COORDINATION/STATUS/02-current.md` names (local;
from `64e189a6`, the tip in candidate A). **The game's code is final at `85cda084`**; the commits
after it change only this record and 02's own play policies. 38 files in all: 02's own (the
director, the book and progress, passages, the current's events, their tests, 02's policies and
this record), and one that is not, the generated `docs/arcade/FLAGS.md`. Nothing is pushed. A hand-made
bundle of the branch is in `~/.local/state/posepuppet/bundles/` (named in `STATUS/02-current.md`).

**How it goes in.** `git merge-tree` of candidate A with this branch has one conflict,
`docs/arcade/FLAGS.md`, a generated file: regenerate it with `tools/arcade/gen-flags.mjs` (79
flags in the trial). Nothing else touches another owner's file. Done five times as a rehearsal
(trials `863bad41`, `5d6999f4`, `f2536ebd`, `c2bbca98`, `2f338e4a`, each on no branch): types
clean, the whole arcade suite passing on the original island (4,256 of 4,256 in the last) and
with candidate A's own one failure on Moanara (4,220 and 1: `bay/swim.ts`, the sea stack at burst
pace, 08's and 19's).

**Do not apply** `docs/arcade/08-bay/02-pod.patch` with this branch: the pod is in
(`director/pod.ts`), reconciled.

**Take with it, from 07** (its working tree of 2026-12-25, not yet a commit): `ended` from
`summary.outing.by`; `07-today-plan.patch` (Today takes the book's plan before the saved setting);
`progress.weekDays()` in the week; and, when 07 answers, the one line of
`07-reflect-scale.patch`. Both patches were tried together in a trial of mine (`73bea632`, on no
branch, never to be taken from there): `welcome` 7 of 7 and `reflect` 12 of 12 (the last runs, below).

**What the combined game gains, and what to play to see it** (each a part of
`tools/playtest/policies/cur-frame.mjs`, written for 09's `box.sh run '<command>' --serve`, about
two to six minutes each; `--flags=world=legacy` for the original island):

| Play | Proves |
|---|---|
| `plan` | Today, the book and the director agree on a fresh saving profile; a choice wins; a plan made while one runs is the next; Pause; Finish once |
| `welcome` | five days away: the easy Dip (with 07's change, also in Today); an older save untouched by looking |
| `clock`, `adrift`, and 09's `lab-frame expire` | the countdown is the director's clock; an outing ends itself at its time or by arriving; the ending's place, heading and camera; no stone on the way home |
| `pod` (`--pictures` for stills) | a real second tier: exactly two companions, and they leave to their own sides |
| `escort` (`&bayWhale=inshore` for her weekend) | a swimmer who glides is with the humpback and does not circle her |
| `reflect` | the two answers after an outing and what they do to the next (fails on four checks until 07's one line is in) |
| `view` | each finishing place from where an ending leaves the dolphin, and from above the water (pictures) |

**Known when you take it** (each asked of its owner; none blocks the merge):
1. The ending's views are faced and not seen: the chase camera is under the water (01; Lekan).
2. The best moment's picture has no place in Astra's results (07; Lekan).
3. The humpback's pace (08). The escort's lane is 02's answer meanwhile.
4. A passage run by boat or air is drawn as a labelled point of light (03, 04, 18; RIVAL).
5. The control's round minutes against the composed time (07 keeps them).
6. The water query: 02 takes what points are left, down to one (4 in the trials); the budget is
   still yours, 18's and 03's to settle.
7. 09's own `handover` step `outing-with-a-row` (2026-12-22, `events=crossing,narrows,pod-run`)
   no longer composes a hand-over, **in candidate A as much as with this branch**: the composer
   as it is in A and this branch's give that day and pool the same plan (narrows, pod run, pod
   run, narrows; checked side by side in Node). 03's crossing has since become at least 60 s (the
   scull's; the rowboat's is `crossing:rowboat`, at least 70) and fits only as a peak, and that
   day's draw makes the pod run the peak. Played on the trial, the step ran 9:16 of a planned
   10:20 by body with every event taken, and its own check says "wanted the rowboat; boarded
   nothing". A hand-over is composed for certain by `events=crossing:rowboat,narrows` (the last
   runs, below). 09's to change in its scenario.

**The timeout rule is a decision of 02's that Lekan has not yet confirmed** (`LEKAN.md`). If he
wants the old rule, it is the three lines named above and 09's `expire` will fail again.

**What I left that is not in the branch:** the trial worktrees
`/Users/lekan/Dev/tidewater-game/02-current-trial-A-20261225` (at `863bad41`) and `…-20261225b`
(at `2f338e4a`), clones of 2 MB; results and logs in `02-current/.local/`; on the box, in the
lab's area, the game copies of the trials and runs named `cur-…`. Removing any of it is Lekan's
to say.

## Checks that failed, were skipped, or could not be made

**Failed, and what each failure was.**
- Candidate A's own: `bay/swim.ts` on Moanara (the sea stack at burst pace), in every trial. 08's and 19's.
- Faults of the GAME found by a failing or a looked-at run, all fixed on this branch except the
  two that are another owner's: the point's view facing away from its lighthouse (`8d48ce93`); the
  pod's companions crossing each other as they left (`f7ce482c`); Astra's answers saved one place
  low (07's; asked); "Finished early" for an outing that arrived (07's; in its working tree).
- Faults of this branch's CHECK SCRIPT, each said in the table of runs: the swimmer that did not
  move with the interface off (`view`, `podlook`, twice); the escort's "circling" measured as
  every change of heading (two runs); the hour asked to suit a place named in the address (one);
  the pod's sides read while the companions were still coming up (one). Each was corrected and
  the part played again; the failed results are kept beside the passing ones, never written over.

**Skipped.**
- Anything by a person. Anything by a real body: every page run is the keyboard, except the
  hand-over, which is synthetic poses through the real input chain.
- Sound, and normal-speed motion as a recording: no audio was captured and no video was taken;
  the motion evidence is positions sampled one to four times a second, and stills. The box's
  frame rate is the box's (28.6 a second under a shared card), not the game's.
- The Mac: no game was run on it (6 GiB free against the limit of 8). All play was on the box.
- A hand-over by an aircraft inside an outing, in a page: there is no synthetic player that can
  fly an event inside 02's outing. Node only (`clock.ts`).
- One of 08's five finishing places chosen by the hour itself in a played outing (Node only).
- A tier earned during a pod-run event, in a page (Node only).
- 07's working tree: not played by me (it is in no commit). Its two seams that 02 asked for were
  played in a trial of my own with the two patches.
- The best moment's picture: not looked at.
- Paid services: none were run.

**Could not be made here.**
- A ghost of a best run seen in a page beside a second run (K026, P03): the passage record and its
  course key are read from one run; the comparison rules are Node's.
- Whether a chosen reflection survives export and import through Astra's own backup control
  (07's); the document keeps it (`progress.ts`).

## The last runs (after the fixes and corrections above)

| Run | Trial, world | Verdict | What it shows |
|---|---|---|---|
| `view` | `f2536ebd`, Moanara | PASS 3 of 3 | As on the original island: the camera 0 degrees off the view at all six; the eye 0.72 to 1.06 m under the water at the camera (the engine's live water query); twelve stills |
| `escort`, inshore weekend; offshore | `f2536ebd`, original | FAIL 3 of 4, twice | The gliding swimmer: in her lane 58 and 56 of 60 s. Failed by the check as then written (K021) |
| `pod --pictures` | `f2536ebd`, original | PASS 7 of 7 | The first daylight pictures of the pod with the bay drawn behind the default interface. **Looked at: the two crossed as they left** (fixed, `f7ce482c`) |
| `reflect` | `f2536ebd`, original | FAIL 8 of 12 | Astra's answers saved one place low (K028; 07's) |
| `clock`, `finish=point&bayMood=moonlit` | `f2536ebd`, Moanara | PASS 13 of 13 | The point at an hour it suits: 243.6 s of 245; the player 31 and the camera 25 degrees off the lighthouse; the eye 0.69 m under |
| 09's `handover`, step `outing-with-a-row` | `f2536ebd`, original | the step PASS; the scenario's own check NO | 9:16 of a planned 10:20 by body, four events taken, **no boat**: that day and pool compose none, in candidate A as here (see the handoff, 7) |
| `pod --pictures` | `c2bbca98`, original | FAIL 7 of 8 (script) | After the first fix: each companion 4.7 m out on its own side when let go, 24.5 m out 2.5 s later. The check read "alongside" too early |
| `escort`, inshore weekend | `c2bbca98`, original | PASS 4 of 4 | In her lane 57 of 60 s (54 counted, High water), gliding for 38; 0.27 of a circle about her |
| `escort`, offshore | `c2bbca98`, original | PASS 4 of 4 | 55 of 60 s (54 counted), gliding for 42; 0.21 of a circle |
| `cur-rival` (a timed passage by body) | `c2bbca98`, original | PASS | The colonnade run kept in 4.8 s; the record names its course, `passage:wreck-temple|dolphin|original|56,114>5,156|r1`, and its body; kept under the name it has always had, `swim:wreck-temple` (K026, P03) |
| `welcome` | `73bea632` (07's two seams), original | PASS 7 of 7 | Six days away with a Voyage saved: **Today shows "Dip 4 min"** and that calm Dip is launched; the save untouched by looking (K016) |
| `reflect` | `73bea632` (07's two seams), original | PASS 12 of 12 | "Fine / Some" saved as 3 and 3, the next current not eased; "Good / Hard" as 4 and 4, the one after eased a little, saying why (K028) |
| `pod --pictures` | `c2bbca98`, original | FAIL 7 of 8 | **One companion never came:** 21 m astern when let go, not moving as it "left" (fixed, `85cda084`) |
| `clock` | `c2bbca98`, Moanara | PASS 14 of 14 | A last whole Dip in the default world: ended by arriving after 234.9 s of 245; the four beats on an ending the game made itself; a best moment ("High water on pod run", 40 s) with its picture taken; ended at the float, the player and camera 14 degrees off; the eye 1.18 m under |
| `cur-outing`, `events=crossing:rowboat,narrows` (a hand-over by body) | `c2bbca98`, original | PASS | **The rowboat boarded (both arms, 1.2 s), the crossing rowed (4.8 m a stroke, High water), stepped off, the narrows after it taken, and the ending by itself after 10:04.** Planned 11:50 with the way out and home. Never over its time (2026-12-09: 11:55 of 10:40). 85 % of its plan: this player boarded and came home quicker than the plan allows for |
| `pod --pictures` | `2f338e4a`, original | PASS 8 of 8 | After both fixes: both alongside 3 m to either side, 2.4 and 3.6 m ahead of the player; let go, 5 m out growing to 22.8 and 22.5 m, each on its own side |
| `pod` | `2f338e4a`, Moanara | PASS 8 of 8 | The same in the default world |
| `cur-outing`, the same hand-over, with the director's clock read once a second | `2f338e4a`, original | PASS | Rowboat boarded, three events taken, none declined. **Ended by arriving after 650.8 s of a planned 710 (92 %), 3.8 s left on the clock.** The countdown over 640 looks: began at 709.3, never rose, never stood at nought, and fell beyond the time that passed once, by 55.4 s, 565 s in, when the way home was laid (the one jump the rule allows: the plan's way out and home were 55 s more than this player needed) |
