# 02 The Current: the outing, and the reasons to come back (record)

Prompt 02 of the Tidewater game package (version 2; continued under version 3's continuation note
of 2026-12-09), run by Claude Fable 5.2 on the MacBook M5 from 2026-12-06, on branch
`game/02-current` (from `game-keel-v1`). Helpers, both Fable 5.2 and never more than two at once:
H1 (tests for the progress rules), H2 (tests for the director). None since 2026-12-08.

What every other prompt needs from this one is in `COORDINATION/DECISIONS.md` (entries by
`02-current` dated 2026-12-06, 2026-12-08 and 2026-12-09) and `REQUESTS.md`. This file is the
record: what was built, what each level of evidence shows, what is left.

**Read this first.** The code is complete and its rules are tests (1,032 checks, also run on the
box). What is thin is play and looking: the Mac ran out of memory or disk on 2026-12-06, on the
morning and again on the evening of 2026-12-08, each time with four sessions playing, and every
game run stopped. The section "Automated play" says exactly which outings have been played by body
and which have not; "Looked at" says what has been seen and what has not been seen since it was
last changed. Nothing below claims more than that.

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
| The outing in play: gates, accept and decline, rest as long as its event, hand-over, the finish, set aside for free flight | `director/Outing.ts` | done, tested; played by body |
| Luma and the plain swimming body | `director/Luma.ts`, `Swimmers.js` | done, tested; renders and leaps; seen in the chase camera once, before her place was changed |
| The current as light | `director/ribbon.ts`, `Lights.js` | built; looked at twice and changed each time (see "Looked at") |
| The event framework | `director/events.ts` | done, tested |
| Pod run, against the tide, the escort, the narrows, the monthly lighthouse run | `events/current/pace.ts` | done, tested; see "Automated play" for which have been played |
| Stand-ins: breach line, deep hold, porpoise sprint, the crossing | `events/current/standins.ts` | done, tested; see "Automated play" |
| Passages: marks, the ghost as a swimmer, rivals with a buoy | `play/Passages.ts`, `passages.module.ts` | done; not played |
| Chapters open bodies; a body of chapter 0 is open from the first minute | `kernel/registry.ts`, `world/Fleet.js` (a kernel request, `f175f4c`), `core/gate.ts`, `core/module.ts` | done, tested |
| Free flight asks nothing (version 3) | `director/Outing.ts` (`aside`), `director/module.ts`, `director/Luma.ts` (`bide`), `director/standin-flyer.ts` (`?standin=flyer`) | done, tested; see "Automated play" |
| Policies | `tools/playtest/policies/cur-outing.mjs` (personas by `?persona=`), `cur-decline`, `cur-wander`, `cur-week`, `cur-rival`, `cur-freeflight`; tools `cur-rivals-export.mjs`, `cur-scenarios.sh` (every scenario, one at a time), `cur-snapshot-server.sh` | see "Automated play" |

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
which ends on arrival or, failing that, brings the ending to the player. A gate opens when the easy
time since the last event is at least as long as that event actually ran. Through the gate accepts;
past it declines; an event left behind is put down without a word. An event for another body leads
to the float and waits for the fleet's own boarding (both arms); afterwards it leads the boat home.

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

`tools/arcade/check.sh` passes on `game/02-current` at `14195ec` (2026-12-09): type-check; unit 101
checks; controls 99; **arcade 1,032 checks in 27 files, of which 861 in 18 files are this prompt's**
(`test/arcade/current/`); golden signals 23 of 23 streams byte-identical; kick v2; local assets
only; the flag list (29 flags); every tool parses. The same tests were run on the box's CPU at
`878bf19` from a disposable copy in the store (`store.sh box-run`, Node 22.23.1): type-check and
1,013 of 1,013 arcade checks passed there (842 of them this prompt's; the 19 Moanara checks were
written after that run).

| File | Checks | What it holds |
|---|---|---|
| `progress.ts` | 109 | Version 1 documents written by version 1's own code migrate without loss (two fixtures, 595 and 15,537 bytes), the version 1 string is left in place byte for byte, an unreadable version 2 falls back to it; export and import round-trip; `?noSave` writes nothing |
| `tide.ts` | 37 | A week is kept at five active minutes; one quiet week between kept weeks is absorbed, two in a row let the run rest and the best run is kept; the marks at 75 and 150 minutes fire once; 1 January 2027 belongs to 2026-W53 |
| `marks.ts` | 47 | Par is the player's own 60th percentile of the last ten results, from three results on; low water, high water, spring tide; an unfinished result makes no record |
| `calendar.ts` | 52 | The moon (a mean moon: the fullest night falls within a day of the real full moons of December 2026 and January 2027; a moon night is the full moon and two nights either side), the whale's weekend, two two-day swells a month, the monthly run, hours that stop at 17.4, what is coming |
| `log.ts`, `sealegs.ts`, `ghosts.ts` | 36, 34, 61 | Chapters open one kept week after another; entries done early are entered when their chapter opens; sea legs by active minutes with eight looks; the ghost format, twenty malformed runs refused, version 1 paths converted |
| `week.ts` | 35 | A simulated fortnight on the real document, session, book, ending and composer: the week kept at five minutes, said once; the second chapter found waiting the week after; the lighthouse at 75 minutes; a quiet week absorbed; thirteen days away welcomed with an easy current and no word about absence (38 lines of toasts and endings checked for "missed", "streak", "lost" and their kin: none); two quiet weeks rest the run without calling it broken |
| `director.ts` | 37 | Every plan of 2027 (3,285: every date, three lengths, three moods) obeys the rules: the easy time after an event at least as long as the event; no two hard leg events in a row; one peak, nothing harder after it; a warm-up first and a glide home last; no event under its least time. The peak falls at 60 to 64 % of a dip, 71 to 77 % of a swim, 67 to 74 % of a voyage. The same date gives the same outing; seven days never give the same events seven times (at least six different events and five different orders in every week); a rating of bad or very hard eases the next outing and only the next; the first current is a five-minute dip with the breach as its skill; the monthly run is offered only when the month asks |
| `bay.ts` | 60 | On the original bay's recorded depths: all twenty anchors swimmable, 97 clear lines, every anchor reachable; 600 wanders all clear, 100 % setting off the way the player faces; 186 whole routes with a leg for every segment, every stretch clear, every one of 467 event courses the length asked to the metre and nowhere half a metre too shallow; route lengths dip 0.51 to 1.12 km, swim 1.39 to 2.11, voyage 2.48 to 3.35 |
| `moanara.ts` | 19 | The same over the Moanara Isles' depths (see "Two worlds" above and `DECISIONS.md`): all twenty original anchors swimmable there, no clear line lost, the point moved to (240, 262), 186 routes laid with nothing to note, 467 courses right |
| `outing.ts` | 79 | The state machine with a simulated player on the real bay: a follower reaches the ending of 18 outings with every event taken and every rest long enough (longest wait at a closed gate 13.8 s); a fast swimmer waits at gates and never begins early; a slow one still finishes; past a gate declines and costs nothing; sixty metres off the current for half a minute and it waits where it was; a quarter of an hour stopped anywhere changes nothing; the glide brings the ending to a player who never arrives; Finish at any moment ends it once; the hand-over at the float in both directions; and seventeen checks that free flight asks nothing |
| `events.ts` | 125 | Each of the four pace events, the monthly run and the four stand-ins through begin, update, number, end and abandon, with their first pars |
| `luma.ts` | 55 | The swimming body's limits; she holds her lead at any pace, waits, comes back for a player who leaves and keeps them company on the current's side, leaps when they leap, shows a move; bides where the water was left while the player is in the air, and is leading again within twelve seconds of their return |
| `freebody.ts` | 31 | A craft of chapter 0 on a saving profile at chapter one: open, offered by the fleet, boarded by both arms, never said to be "for a later page"; its page and its events belong to chapter three; the stand-in flyer |
| `ribbon.ts`, `session.ts`, `passages.ts` | 23, 15, 6 | Where the motes go and which way the pulse runs; active time is counted only from rhythm the tracker counted, and kicks only while swimming; passage marks |

What these do not show: that any of it is seen, understood or enjoyed. A rule that holds in a test
is a rule that holds, nothing more.

### 2. Automated play, through the body layer

Every run is `tools/playtest/play.mjs tidewater --policy=cur-… --inject`: a synthetic body moves in
front of the game's own tracker input, at a person's rates, seeing the game a reaction time late;
no key is pressed unless the line says so. Runs are played one at a time against a frozen copy of
the game (`cur-snapshot-server.sh`), uncaptured unless it says otherwise. The Mac was shared with
other sessions' play in every one of them, so the frame rates here are not measurements.

Twenty-six runs were played to a report on 2026-12-09 between 04:30 and 09:15 EST (228 minutes of
play; 22 with the policy's own PASS, four failures described below; two more were lost when the page
could not hand its samples back), in three rounds: play everything; fix what it shows; play again. The reports, a row per run and each outing as composed
beside as played are in the run record (`Context Dumps/2026-12-06/Tidewater 02 The Current run
(2026-12-06)/evidence/played by body (2026-12-09)/`); `cur-report.mjs` makes those two files from
the runs. The table is the LATEST run of each outing.

| Outing | Played of planned | Events, in order (number, mark) | Peak at | The policy's verdict |
|---|---|---|---|---|
| Swim, Regular, 2026-12-20 (hour 12.2) | 10:13 of 10:00 | narrows 5, high water; the escort 39 s, high water; deep hold 15 s, low water; against the tide (the peak) 337 m, low water | 80 % | PASS |
| Swim, Regular, 2026-12-21 (hour 8.6), all-out allowed | 8:21 of 9:25 | the escort 23 s, high water; deep hold 10 s, low water; narrows 4, high water; porpoise sprint (the peak) 28.4 s, low water | 77 % | PASS |
| Swim, Regular, 2026-12-22 (hour 15.2) | 9:53 of 10:10 | porpoise sprint 28.4 s, low water; the escort 39 s, high water; breach line 6.4 m, low water; against the tide (the peak) 319 m, low water | 81 % | PASS |
| Dip, Regular, 2026-12-21 | 3:34 of 3:50 | the escort 30 s, high water; porpoise sprint (the peak) 26.2 s, low water | 63 % | PASS |
| Voyage, Regular, 2026-12-22, all-out allowed | 16:56 of 17:20 | deep hold 24 s, high water; the escort 49 s, high water; narrows 7, high water; against the tide (the peak) 336 m, low water; narrows 7, high water | 75 % | PASS |
| Swim, Newcomer, 2026-12-20 | 10:32 of 10:00 | narrows 5, high water; the escort 39 s, high water; deep hold 19 s, high water; against the tide (the peak) 308 m, low water | 82 % | PASS |
| Dip, Newcomer, 2026-12-22 | 3:59 of 4:00 | porpoise sprint 29.6 s, low water; against the tide (the peak) 261 m, low water | 65 % | PASS |
| Voyage, Tired, 2026-12-21, all-out allowed | 15:35 of 15:45 | the escort 21 s, high water; deep hold 11 s, low water; narrows 4, high water; porpoise sprint (the peak) 32.9 s, low water; narrows 4, high water | 75 % | PASS |
| Dip, Tired, 2026-12-20 | 3:43 of 4:00 | narrows 4, high water; against the tide (the peak) 278 m, low water | 62 % | PASS |
| Swim, Regular, leaving every other gate (`cur-decline`), 2026-12-21 | 8:12 of 9:25 | the escort LEFT; deep hold 9 s, low water; narrows LEFT by swimming wide of its post; porpoise sprint (the peak) 26 s, low water | 78 % | PASS (two left, the rest taken, the ending reached) |

Every one of these ran from the standing start to the ending, was closed by raising both arms, and
kept the rule that a rest is at least as long as the event before it. In no run was the player
more than 2.8 s without the light or an event to follow; the longest wait at a gate that was still
gathering, over all twenty-six runs, was 11.1 s. Frame rates were 50.7 to 60 a second with other
sessions' games on the same Mac (not measurements).

| Scenario | Result |
|---|---|
| A simulated fortnight (`cur-week`): six dips in one page, the game's clock moved on between them, `?journey` | PASS. The week was kept on the second day (6.9 active minutes); the second chapter was found on the Monday after and not before; after six days away the sixth outing was a welcome back (a dip of two events, nothing all-out) and no toast or ending mentioned the days away; the tide then read two weeks running. Marks at the end: 3 low water, 4 high water, no spring tide |
| Free flight (`cur-freeflight`, `?journey` at chapter one, the stand-in flyer) | PASS on the fourth play. 158 s in the air before setting off (141 m away, 31 s of it over land, 48 wing beats) and 95 s from the middle of a rest: nothing was asked either time; the current stayed "offered", then set aside with its clock stopped (41.5 s before and after); Luma bided within 8 m of where the water was left; 56.5 active seconds in 63 s of beating and 1.1 s more in 95 s of gliding; no kicks counted; then the dip to its ending |
| Wander (`cur-wander`) | PASS on the second play: 53 m off the way for 16 s in a rest, the current waited where it was, Luma came back for the player; the camera lost the player for 3 s in an event and play carried on; Finish pressed at 210 s gave the ending |
| Rival runs (`cur-rival` as Newcomer, Regular, Chaser, the wreck-to-temple passage) | Three runs kept (7.7, 7.2 and 7.0 s) and written to `progress/rivals.data.ts` as Wren, Tamsin and Odo. They are close together: the passage is short and the personas differ little over it. 09 makes proper ladders |
| The hand-over at the float (a swim with a row in it) | **NOT passed.** Played twice. Both times the way led to the float and both arms boarded a craft; the first time the test policy then steered the dolphin it had left, the second it had boarded the seaplane moored beside the rowboat. Both were faults of the policy and are fixed (the outing now also names the craft it is waiting for, and says so to a player aboard the wrong one); a third play was queued when the Mac ran short of disk. The hand-over's rules hold in `outing.ts` (twelve checks); by body it is unproven |
| Keel's own body policies with the director present (`check.sh --play`) | **NOT run**: refused by the harness for want of disk (6 GiB free at 09:15) |

**What the rounds changed.** Round one (the whole set, 05:00 to 07:27): a first try earned spring
tide; the Regular's swims took 8:21 to 9:35 of 10:00 and the voyage 13:12 of 17:25; the porpoise
sprint was composed as a minute's peak and over in 26 s; the fortnight ended on "Come after dark";
a persona that meant to leave a gate was through it two seconds after it was shown. Each was fixed
(see "Decisions"). Round two (the five standard outings again, 08:00 to 09:15): 89 to 102 % of
planned time where round one was 75 to 96 %, the voyage 16:56 of 17:20. It left one thing: the
peak of a swim at 77 to 81 % of the outing. Round three changes the swim's shape for that
(`a235482`: two events, the peak, one easy event after) and has NOT been played: its three swims
are queued behind the same shortage of disk.

Three of the first-round failures were the test policy's own (it cut inside a gate's post when it
meant to pass; it turned from its own heading and strayed 14 m; it steered a dolphin it had
left). They are in the record, with their reports, as failures of the test.

What these do not show: whether a person finds the way, wants the events, or feels led rather than
pulled. The synthetic player is told where the light's next turn is; a person has to see it.

### 3. Looked at

Three looks so far. Each found faults, and each fault was changed; the pictures are in the run
record (`Context Dumps/2026-12-06/Tidewater 02 The Current run (2026-12-06)/`), in dated folders,
each with a README that says what its pictures show.

| When | What was looked at | What it showed | What was changed |
|---|---|---|---|
| 2026-12-06 | Stills at nine hours of the day, above and under water; Luma; the light as first built; a contact sheet of the first dip | The world is black under water from 18.0 and everywhere at night; the light was a few dots of a few pixels; Luma renders and leaps; every frame of the dip was black (hour 18.3) | The stand-in hour stops at 17.4; motes about a metre across and brighter |
| 2026-12-08 | Sixteen frames of a captured dip in daylight (hour 15.2), three stills from it, one from 22 m up | The way could be followed from the chase camera as a row of soft orbs; the gate's name and "gathering" read; the number panel reads; from above the light burned to white; Luma was hidden behind the player's own dolphin or lost in the haze; under water one line of light sat behind the dolphin; the cue line was half covered by Tidewater's own pill | Toned down (3.6 times daylight, not 9); motes fixed in the world with a pulse for direction (moving ones smeared); Luma 8.5 m ahead and 3.4 m to one side; a lane of light either side under water; gate posts lit below the surface; the cue mirrored into the pill |
| 2026-12-09 | 27 stills in three sets (hour 14.5): the chase camera, Luma from six metres, the light from above, a gate from the chase camera and from above, and the chase camera while a test hook steered the dolphin along the way through a gate and the narrows | From above the water the light reads as a line and is not burnt out; a gate reads as a gate from above and, under water, as a lit corridor to two lit posts; the cue reads in the pill. Faults: a lane light at the camera burnt out a sixth of the frame; the lane's near end was faded away; **Luma was not in frame at all** (she was 43 m ahead, by a fault in her leading that had been there since she was written); two clocks at once in an event; "your usual" on a first try | A light about to touch the camera shrinks away; the lane is closer-set, nearer a dolphin's depth, at half strength from five metres; Luma's place is a place in the world and she holds 7.5 to 9 m; one number at a time; "your usual" only when it is |

The third set (after the lane's change) shows the lane reading as two converging strings of light
either side of the dolphin. **Luma leading at her new distance has not been looked at**, nor anything
since `dccb2dc`.

Not looked at, by anyone or anything: each event in play other than the pod run, the breach line and
against the tide (frames of those three exist); the hand-over at the float; the ghost and rival
swimmers; the ending card as 07 will draw it (the default card draws two of the four beats); the
bay at any hour but 14.5 to 15.4; anything in the Moanara Isles.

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
| Rival runs "made with the existing closed-loop player" | The policy and the exporter are written; see "Automated play" for whether the runs exist | The Mac had no room for game runs on three days of four |
| (version 3) "a scenario ... with a stand-in craft of `chapter: 0`" | `?standin=flyer`: a glider with no model, flown by leaning and by the arms | 05 has not started; the rule had to be playable by body now |
| (version 3) run the director's tests on the box | Done through `store.sh box-run` from a copy in `work/02-current/checkout/`, at each milestone; the Mac runs them too before every commit | Both: the box is the record the note asks for, the Mac is the quick check |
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

## What is left

Queued on 2026-12-09 behind a Mac that had 6 GiB free (every run needs 8), and to be played as soon
as there is room; each waits for it:

1. **The hand-over at the float, a third time**: `rm -rf .local/playtest/scenarios/handover-swim-1222*; tools/playtest/policies/cur-scenarios.sh handover`. Unproven by body until it passes.
2. **Keel's own body policies with the director present**: `TIDEWATER_URL=http://127.0.0.1:5302 tools/arcade/check.sh --play` (tour, Breach, both rowing boats, the kernel seams).
3. **Round three by body**: the three swims with the new shape (`cur-scenarios.sh standard` after deleting the three `swim-regular-*` folders). Expect the peak near 65 to 70 % of the outing.
4. **A look at what changed last**: `fixtures/stills/a-whole-dip-every-eleven-seconds.json` follows a whole dip with a still every eleven seconds (Luma leading at 7.5 to 9 m; a gate in sight from 75 m; the pod run and against the tide; the glide home; the ending card). Nothing has been looked at since `dccb2dc`.

Not queued:

5. **In the Moanara Isles** nothing has been swum. When that world is merged, play `cur-scenarios.sh standard` once in each world.
6. **A person.** Everything under "What a person must judge". No part of this prompt has been played by one.

Known and not mine to fix: the default interface draws the event's panel over the dolphin's tail and
two of the ending's four beats (07); a place card can open over a gate's name (07); the cue is
readable only because it is mirrored into Tidewater's pill (07 replaces that); the world cannot show
an evening or a night under water (08).
