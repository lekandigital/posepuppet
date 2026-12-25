# 07 Glass: Astra's interface, connected to Tidewater

2026-12-23, with the follow-up of 2026-12-24 ("Prompt 07 Glass · recover older interaction contracts": section "2026-12-24" below, and the tables here are as they stand after it). This is the record of the brief "Prompt 07 — Connect the existing Astra interface to Tidewater". It supersedes `07-glass-approved.md` (the hand port of 2026-12-22) for how the interface looks and moves; that port's connections to the game are reused here. Read this file first, then `apps/tidewater-dolphin/src/arcade/ui/astra-ui/host.ts` and `game.ts`.

## What it is

The interface is Astra's own package, not a likeness of it. Its React components, CSS, glyphs, WebGL 2 glass and lens shaders run as Astra built them. Tidewater supplies two things: the picture under the glass (the game's own frame) and a host that feeds real state in and carries the player's requests out.

| | |
|---|---|
| Astra's package | `~/Dev/tidewater-astra-ui`, revision `3ae833b6f0bd626c348d730dfb3a57427d8f78f8` (local repository, no remote; read, never written) |
| Approved design | `~/Dev/tidewater-design` at `5c8374e21353b357a1057a1862226748569d4da1` (read, never written) |
| Game | `game/07-glass` at `34a8366` plus the working tree (nothing committed) |
| Where it lives | `apps/tidewater-dolphin/src/arcade/ui/astra-ui/` |
| Earlier interfaces | still in the tree: `?ui=port` (the 2026-12-22 hand port, `ui/approved/`), `?ui=legacy` (the sheet and cards). The port is also what is shown where WebGL 2 is not available |

## Decisions, and why

1. **The embedded mount, in a same-origin frame.** Astra offers a full-page mount (it installs a global stylesheet and needs the ids `bay` and `root`) and an embedded one (an isolated document in a frame). The game's page has its own elements and CSS, other owners draw into it, and its key listeners are on its window. In a frame none of Astra's CSS reaches the game's elements and none of the game's reaches Astra's, so Astra's code runs unchanged; and a key pressed in a menu is pressed in a different document from the one the game listens in, which closes the input leak by construction. The framed and the full-page mounts were compared with Astra's reference on its 51 screens (see Comparison).
2. **The game's canvas is Astra's `scene`, presented by hand.** `DolphinApp` draws, calls `GPU.submit()`, then calls the arcade's `update()`. The interface's system runs in that update and calls `ui.present()`, so Astra's WebGL context reads the WebGPU canvas after this frame was drawn and before the browser presents it: the glass refracts the current frame, with no frame of lag and no second render of the world. See Cost for what was measured and what was not.
3. **One glass.** The earlier WGSL compositor draws nothing while Astra is up (its style host is held on the plain CSS panel, used only for a card Astra has no page for).
4. **The package is rebuilt from Astra's source with one small patch**, because the package's roster and a few texts are fixed samples and the brief asks for the game's own characters. See The adaptation.
5. **The bay is held through the kernel's own seam.** While any page but Play is showing, the interface holds a kernel card of kind `menu` with `pauses: true` (the kind the interface's menu has always had: 09's policies and other owners ask "is the menu open" by it). Every other owner's rule for "a card is open" therefore applies unchanged (the session clock, 02's director, 01's verb, 18's hands, 06's world bus, the dolphin's body gate).

## Cost

| Where | Bare game | Earlier port | Astra, on the water | Astra, Today | `present()` |
|---|---|---|---|---|---|
| Mac, headless Chrome on Metal, 1440 x 900 at one device pixel per CSS pixel (the unmodified package, before the adapter) | 16.64 ms a frame | not measured | 16.63 ms | 16.64 ms | 0.2 ms |
| Box, headless Chrome on Vulkan with no surface, a shared card, load 12 to 18 | 58 a second | 52 | 20 to 24 | 21 | 8.9 ms |

- On the Mac the frame rate was the display's 60 before and after, so the figures say "no frame was dropped", not how much headroom is left. Retina density (two device pixels per CSS pixel, four times the glass's pixels) is **not measured**: the Mac fell under the project's 8 GiB limit for game runs before it could be.
- On the box the WebGPU canvas is never presented, and reading it into WebGL takes 8.9 ms a frame there. The box is not where the game is played, but every playtest there now runs at about 22 frames a second with Astra up. A run that needs speed there can use `?ui=port` or `?uiOff`.
- Memory, box, one visit: JS heap 605 MB at the start, 678 MB after forty page changes, 703 MB after five remounts (no collection forced, so this is not a leak figure); one frame, 185 elements and 3 canvases in it throughout.
- To measure on the Mac when it has room: `node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/perf.mjs --url=http://127.0.0.1:5247 --out=<new folder> --dpr=2`.

## Files

| File | What |
|---|---|
| `astra-ui/build.mjs` | Reads Astra's repository at the pinned revision (`git archive`), checks its 56 protected files against Astra's own digest list, applies `adaptation.patch`, checks the 56 again, type-checks, bundles with Astra's own esbuild and settings, writes `pkg/`. Also builds Astra's example against the same package into `.local/astra-ui/build/<stamp>/dist` (full page and framed), for comparisons only |
| `astra-ui/adaptation.patch` | The whole difference from Astra's source (below) |
| `astra-ui/pkg/` | The built package: `surface.js`, `surface.css` (byte-identical to Astra's own build), `index.js`, `surface.html`, `types/`, `notices/`, `NOTICE.md`, `MANIFEST.json` (revision, digests, 56 of 56 identical). The game needs nothing else of Astra's: no dependency is added to the app |
| `astra-ui/mount.ts` | Astra's `mountAstra`, with the frame's document written here (Vite gives each asset a hashed name, so `surface.html` cannot find its two neighbours by name). The module is addressed with `?url`; the stylesheet is put in as its own text (`?raw`), because a stylesheet imported by address is re-processed by Vite in a build and would no longer be Astra's bytes. `checks/game.mjs` hashes both in the running page against `MANIFEST.json` |
| `astra-ui/host.ts` | The adapter: the frame, the per-frame feed, cue timing, events, keys, remount |
| `astra-ui/game.ts` | Every game system the adapter reads or commands, each looked for where its owner put it |
| `astra-ui/own.ts` | Marks the key events the interface itself gives the game |
| `astra-ui/logic.ts` | The adapter's rules that need no game to state: where each weekday's minutes come from, when a body heading out of the bay is told. Unit-tested (`test/arcade/ui/astra-week.ts`, `astra-edge.ts`) |
| `astra-ui/checks/providers.mjs` | Which parts of the game a build must hold, by profile (`integration`, `standalone`), and what a visit's own address waives. Unit-tested (`test/arcade/ui/astra-providers.ts`) |
| `astra-ui/host.css` | Where the frame sits, and what of the earlier arcade layer stays visible with it |
| `astra-ui/checks/game.mjs` | The real-game check |
| `astra-ui/checks/live.mjs` | Pictures of the interface over the real bay |
| `astra-ui/checks/compare.mjs` | The 51-screen comparison with Astra's reference |
| `ui/module.ts` | Chooses the interface, makes the host and the game side, routes kernel cards |
| `ui/cards.ts` | `renderer()`, so the earlier card host can draw a card Astra has no page for |
| `ui/logic/gear.ts`, `ui/approved/pages/settings.ts`, `ui/gallery/approved.ts`, `test/arcade/ui/narrator.ts` | 06's narration change for 07 (one switch, on when absent, no level row, no narrator picker), applied from 06's own patch |

## The adaptation

`adaptation.patch` changes seven of Astra's files, none of them among the 56 protected ones (487 lines of unified diff on 12-25). With no host data the package renders exactly as Astra's own build does (the 51-screen comparison, run again on 2026-12-24 after the patch grew).

| File | Change | Why |
|---|---|---|
| `src/model.ts` | `setRoster()`: the lists `animals`, `craft`, `roster` and `typeOf()` can be filled by the host; `floats()` (an aircraft that alights on water); `Session.hint`. **12-25:** `Session.ended` (`time` or `early`: how the host says the outing ended) | The brief of 12-23: every real body and craft stays available, no sample subject is offered. 12-25: 02's finding, below |
| `src/api.ts` | `subjects`, `conditions`, and `highlight`, `discovery`, `float` on the journal. **12-24:** `Week.estimated` (which days are a share of the total, not a measurement); `Astra.embark(animal)` | Carry the above across the API. 12-24: G009, G026 |
| `src/index.ts` | **12-24:** the framed mount passes `embark` on | |
| `src/surface.tsx` | Applies `subjects` and `conditions` from options and updates. **12-24:** keeps `estimated`; `embark()` changes the active character of the outing under way and nothing else (the plan, the clock and the page stay) | 12-24: a swimmer who boards a boat at the float IS the boat; Astra had no way to be told |
| `src/Today.tsx` | The weather's two lines come from `conditions` when given; the results' story comes from `log.highlight` when given. **12-25:** the results' "Time's up" or "Finished early" follows `session.ended` when the host gives it; without it Astra's own rule (the clock against the length's round minutes) stands | "Actual conditions"; a result should offer what was found, not sample entry 2, 4 or 7. 12-25: an outing the director ended at 3:56 of a "4 minute" Dip was called "Finished early" (02, REQUESTS 2026-12-25 01:26) |
| `src/Library.tsx` | A subject's one line comes from the host when given. **12-24:** in the log's "This week" chart a day marked `estimated` is drawn as a dashed outline instead of a filled bar, a second short line under the total says "Dashed: estimated", and the chart's spoken label says "about N (estimated)" | 12-24, G009: an estimate must not look like a measurement |
| `src/Play.tsx` | `floats(animal)` in place of `animal === "Seaplane"` (two places); the log links open the entry the host names; a host prompt (`hint`) shows where Astra has nothing to say. **12-24:** the hint also stands in for five of Astra's own state lines in flight ("Touchdown / Ready for takeoff", "Climbing", "Descending", "Skimming / Level the wings", "Click to steer"), and it comes before the kick tally when no cue has the water | 12-24, H10 and the aircraft's own advice: the fleet's offer of a craft and a craft's instructions ("Spread both arms to start the engine", "Flying speed: hold W to lift off") were hidden behind those lines. "Ease up" and every Astra cue (edge, frame, centre, the float, a leap, a place) still come first |

The patch adds no control, no colour, no size and no CSS: `surface.css` is byte-identical to Astra's own build before and after. The one new drawing is the dashed bar outline, in the chart's own colour, inside an SVG the patch already owned.

## State in

`Game.read()` is called once a frame. Session values are sent to Astra when they change: at once for a count, a cue or a state, at most 20 times a second for speed, turn, pitch and height.

| Astra field | Source in the game | Unit or range |
|---|---|---|
| `subjects` | the fleet's craft and the dolphin (`providers.bodies()`): Dolphin, Pteranodon, Butterfly, Rowboat, Single scull, Macchi M.33, Supermarine S.6B, Macchi-Castoldi M.C.72 | type Swim, Fly or Row; aircraft `floats` |
| `session.speed`, `speedLimit` | `arcade.sample().speed` x 3.6; the dial's top per body (36, 60, 18, 12, 18, 360, 660, 720) | km/h |
| `session.elapsed` | `arcade.session.playSec` since the launch | whole seconds; holds while a card holds the bay |
| `remaining` | 02's `director.plan.totalSec` less `director.outing.t` while a current is running; else null and Astra counts the plan's minutes | seconds |
| `session.kick`, `leaps`, `best` | 01's `verb.core.kicks` and `.leaps`, every scored leap's `metres` (`verb.onLeap`); the swim simulation's `kickCount`; the session's strokes or wingbeats for a boat or a flier | counts; metres |
| `session.dive` | 01's `verb.core.diving` | |
| `attempt` | `LeapRecorder` (ui/approved/leap.ts): the dolphin's height over its own waterline sampled every frame, cut to 14 heights 150 ms apart ending at the top; meters from 01's surge, the dive's depth and the peak | metres; 0 to 1 |
| `session.turn`, `pitch`, `altitude`, `landed`, `course` | the aircraft's own `telemetry()` (phi, gamma, height, mode) or the animal's `state()` (bank, pitch, agl, mode); 18's `flight:skim`; a climb or descent held by a button | -1 to 1; 0 to 1 of 150 m (60 m for an animal) |
| `session.dock`, `boarded` | the fleet's berths, the boat's `canLeave()`, the player's real mode (aboard, in the water, on foot), and the one step Astra shows that the game does not have (tied) | open, approach, alongside, tied, ashore |
| `session.notice`, `until`, `pending` | `Cues` in host.ts, with the durations of Astra's example host. `edge`: an aircraft's own "a long way out" cue; for every other body, the water's limit (below, "The edge") | |
| `hold` | both arms raised (`body.latestSignal().axes.armsRaised`), 0 to 1 over 1.1 s (0.9 s to resume); not while the fleet offers a craft | |
| `calibration` | the standing start's progress; 01's sea trial | seconds |
| `week` | `progress.thisWeek()` and `tideWeeks()`; minutes per day measured, recorded or estimated (below, "This week"), with `estimated` marking the last | minutes that have passed (never rounded up), Monday first; weeks |
| `session.hint` | `hud.prompt` (the fleet's offer of a craft, a craft's own advice), else `hud.cue` (02's line for the current), else "<craft> tied up" for four seconds after a step off into the water, else the way to the float for a swimmer who has not yet been offered a craft. " · Enter, or raise both arms" is said as the player's own input has it | text |
| the active character | `embark(name)` when the body in the bay is not the outing's character for three frames running | |
| `session.ended` | `early` for the player's own Finish; `time` for an outing the game ended itself (the ending card's `data.summary.outing.by` where 02 gives it: `finish` is early, `arrived` and `time` are time), and for the interface's own clock where no director runs | |
| `log` | 02's book through `logModel` (open chapters' found entries, then other owners' pages); Keel's places | |
| `conditions` | 08's `bay.mood().words`, else 02's words for the day, else the hour | |
| `preferences` | see below; read back twice a second so a change made by the game shows in Astra | |

## Requests out

| Astra event | What the game does |
|---|---|
| `launch` | become the planned character (`fleet.board`, or back to the dolphin); set length and liveliness; compose a new current when the last one has run or the plan changed since it was composed (`director.again()`), then `director.begin()` |
| `finish` | `arcade.finish()` (02 wraps it with the outing's own `finishNow()`), unless the game ended the outing itself |
| `home` | answers the game's ending card as its own Done would (`hud.card.act('done', { felt, effort })` when both questions were answered) |
| `kick` | Space for a swimmer or a flier; one drive of the oars (W held 1.3 s) for a boat |
| `dive`, `burst` | C held, C let go |
| `cancel` | a held dive is let go without the burst (01 does this on a window blur; the same is said to it) |
| `turn` | the pointer as a stick on 18's aim (`__FLIGHT.mouse`), when the pointer is not locked |
| `signal` tie, step, board, cast | tied (held in the host; while tied the rowing and steering keys are not passed on); `fleet.leave()`, after which the player is where the game put them (in the water as the dolphin, or on foot on the float); `fleet.board()`; cast off |
| `signal` climb, descend, level, land, released | 18's aim put at +12 degrees, -8 degrees, level; the lever closed; the pointer given back |
| `signal` homeward | an aircraft: 18's aim turned toward the float. Any other body: its own turn key (A or D) held for the player until it points at the float, nine seconds at most |
| `signal` center, recenter, keys | `body.recalibrate()`; keyboard play |
| `calibrate` | the standing start again, or 01's sea trial |
| `reflect` | kept and given with Done |
| `preferences` | each changed key is written where its owner keeps it |
| `navigate` | the kernel card that holds the bay is shown or closed |

## Keys and the pointer

- Every key goes to Astra's frame first. A key that arrives in the page's own document, from a person or from a playtest that presses keys in the page, is moved into the frame.
- In a menu nothing is passed on. The game cannot hear a key pressed there.
- During Play a key that is not Astra's own (Escape, M, Tab) and is not on a focused control is given to the game once, in the page's document, where every owner's listeners are. What Astra itself derives from that same key (a kick from Space, a dive from C, a turn from an arrow) is dropped, so one press is one action. Where the game has no use for the key (Space in a rowing boat) Astra's reading is used instead.
- A key that went down in a menu and is still down when play begins is not passed on. Keys the game was given are released when a menu opens or the window loses the focus.
- A press on a button or on the water reaches the game through Astra's event only.
- M is Astra's: it sets the sound once (`setMuted`, both the host's flag and the kernel's), never twice.
- When play is returned to, the focus is taken off the play display, as Astra does after a press on Kick: otherwise Space would press the Controls button again.
- In flight with mouse aim on, a press on the open water asks the game for its own pointer lock (18's and 05's rule: a press on the game's canvas). The browser's Escape gives the pointer back and Astra is told as its own Escape would tell it, so the first Escape releases the aim and the next pauses.
- The first press or key of a visit wakes the sound, as before.

## Preferences

| Astra | Game |
|---|---|
| `animal` | `sections.ui.planBody` (the next outing's character; never the body in the bay) |
| `duration`, `energy` | `settings.length`, `settings.mood` (dip 4, swim 10, voyage 18; calm, steady, lively) |
| `assist` | the swim simulation's assist (full, standard, expert) |
| `input` | full body or seated (the camera on, 01's framing) or keyboard |
| `guide`, `introduced`, `flightGuided`, `outfit`, `calibrated`, `upright` | `sections.ui` |
| `theme`, `large`, `bend`, `glass` | `sections.ui.theme`, `.size`, `.liquid`, `.glass`. A save with no `glass` shows Astra Reference and is not written until the player chooses |
| `night` | read from 08 (`bay.world().night`); the switch shows this day by moonlight through 08's `setDay`, and gives the day back when turned off |
| `openBay` | 02's `settings.openBay` |
| `aim`, `sensitivity` | 18's `scheme` (`wt` or `classic`) and `sensitivity`; 05's `mouseAim` and `aimSensitivity` |
| `sound` | the host's mute |
| `narration` | `sections.sound.voiceOn`, read in place: on when absent, written only on the switch, with `changed('sound', 'voiceOn', value)` once |
| `volume`, `music` | `sections.sound.master`, `.music` (0 to 1) |
| saved copy | `sections.ui.copy.astra` |

## What is missing, and what differs

Stated plainly; none of these is hidden by a made-up value.

- **Minutes per weekday.** The game keeps a week's total and which days were active, not each day's seconds. Each active day's figure is, in this order: **measured** (the seconds this interface has itself added up for that date since it arrived, `sections.ui.days`), **recorded** (that date's finished outings in 02's own record), or **estimated** (an even share of what the week's total leaves over). An estimated day is said to be one: `Week.estimated`, a dashed outline in the log's chart, "about N (estimated)" to a screen reader. The total is the game's own, in minutes that have passed: never rounded up, so a mark at 5, 75 or 150 minutes shows when the game has reached it (until 12-24 the total was rounded to the nearest minute and could show a mark thirty seconds early). `__GLASS.astra` → `game.weekFacts()` says where each day's figure comes from, and whether it was read from 02 or kept here (`from`). **Where the build has 02's own day-by-day record** (`progress.weekDays()`, 02's `f1872f0b` of 2026-12-24) that record is what is read: a day 02 knows in full is measured; a day it does not know takes what is certain of it as a floor (02's `atLeastSec`, or this interface's own count for that date if that is more) and, above the floors, an even share of what 02 could assign to no day, and is drawn as an estimate; when the floors account for everything, nothing is an estimate. The share exists only because Astra works out the week's total and its dots from the seven numbers it is given (`Today.tsx`): seconds given to no day would vanish from the total.
- **Today's "This week" panel cannot show an estimate as one.** Astra's panel draws a dot per active day and one total: both are the game's own facts whichever way the minutes were divided, so nothing there is an estimate. The per-day figures appear only in the log's chart, which marks them. This is the package's own design, left as it is.
- **"Another 1 minutes lights the tide."** Astra's own wording for a remainder of one (`Today.tsx`): a package limitation, not changed.
- **02's clock is a plan, not a timer.** `remaining` reaches zero when the planned seconds have run; the current ends when its last stretch is done. The countdown can stand at zero for a short while before the results.
- **A new player's first current is a Dip whatever Today shows** (02's rule, already on 06's list). The clock's "of 10 min" then disagrees with the director's plan.
- **The float.** The game has one act, "tie up and step off" (the fleet's `leave()`); Astra shows two buttons, so "tied" is a moment held by the interface with the boat at rest: while it lasts the rowing and steering keys are not passed to the game, and a boat that gets under way all the same (a body rowing) has cast off and is told so. **After "Step off" the player is where the game puts them**: the fleet returns a player who came from the water to the water, as the dolphin, twenty metres off the float, and only a player who came aboard on foot is put on the float. A player who chose a boat on Today came from the water. So Astra's "On the float" state (Step aboard, Next craft) is reached only by a player on foot; for everyone else Step off shows "<craft> tied up" for four seconds over a dolphin on open water, and the craft is boarded again by swimming to it. The rule is the kernel's (`world/Fleet.js`, frozen); Astra's page for standing on the float is the package's. They differ, and the adapter follows the game.
- **The body in the bay is the outing's character.** A swimmer who boards a craft at the float (Enter or both arms: the game's own way in) becomes that craft in Astra too: its display, its dial, its keys (`embark`). The outing, its clock and its plan go on. Until 12-24 Astra went on showing the dolphin's display over a rowing boat.
- **Climb, Skim, Level out, Land.** 18 has no such commands. They are given through 18's own aim and lever and end by themselves (high enough, low enough, or 14 seconds). They are untested by a person.
- **The animals' buttons.** 05 offers no aim from outside: Climb and Skim do nothing for the Pteranodon and the butterfly. Keys and the pointer lock work as 05 made them.
- **The edge of the bay.** An aircraft has her own cue (04's: more than 2.5 km from her berth and heading away). Every other body is held by the swim simulation's limit, 24 m inside the terrain's border, with nothing drawn there. From 12-24 a swimmer, a rower or a flying animal heading out is told once, twelve seconds of travel before the limit and never nearer than 60 m (Astra's "Edge of the bay · Turn back"); never while heading in; again only on a new approach (heading home for four seconds, or 20 m clear of where it was said). It ends as "Back on course" only for a real turn for home: a body that merely slows while still heading out is not told it has turned. It ends in silence after ten seconds of still heading out, or six of going along the edge; those clocks run only while the body is doing that and is not coming about (its heading swinging off the way out by more than six degrees a second, or "Turn back" holding its key), so a turn however wide (a dolphin kicking at 7 m/s takes ten seconds and more) is still met with "Back on course". "Turn back" holds the body's own turn key (A or D, whichever closes the angle) until it points at the float, fourteen seconds at most; a turn under way is not started again by a second press, and the focus is taken off the cue's button, so that the next Space is a kick and not "Turn back" once more (pressed again mid-turn it used to choose its side afresh, and with the float dead astern she swung left and right and never came about). A dolphin comes about in about two seconds by that key (measured: 3.6 rad in four seconds, on the Mac and on the box). Left to herself she is turned by the simulation at the limit, two metres from it, and that too ends the cue as "Back on course". Containment itself is untouched. The rule is `logic.ts` `EdgeWatch`, with 31 unit checks; three of them come from playing it in the page (slowing down read as a turn; the ten seconds running out during a half-turn; and during a wide turn). `checks/edge-probe.mjs`, `edge-drive.mjs` and `turn-probe.mjs` are the three small probes that found where the water ends in each world (at the border's limit, in both), what the simulation does there by itself, and that a key held by the interface turns the dolphin exactly as the player's own does. A boat takes the same cue and key (played, placed at speed); a flying animal by the same code only (not played).
- **A new swimmer and the float.** From the end of the opening hint until they are first offered a craft (forty seconds at most, once per profile: `sections.ui.toldFloat`), a swimmer sees "Swim to the float to board a craft" in Astra's hint line and the kernel's own marker "The float · N m" on the float's seaward side, kept at the screen's edge when it is off to one side. The mark is at the fleet's own berths, not at the place called "The pier" (that is Tidewater's own boat dock, 45 m from the nearest arcade craft, where nothing is offered). Not shown where no craft at the float is open to the player yet.
- **Outfit.** Astra's three fixed outfits are kept as a preference; 02's sea-legs look is not connected.
- **A card Astra has no page for** (credits, another owner's plain card) is drawn by the earlier card host over the frame.
- **A touch on a small switch (a package limitation, cured at the host).** Astra's small switch (`Liquid.tsx`, one of the 56 protected files) does not stay switched under a touch: its drag library turns it when the touch ends and then calls `element.click()` for the same touch (on every touch browser but Android's), and the switch's own click handler takes that script-made click, whose `detail` is 0, for a keyboard press and turns it back. Measured on **Astra's own reference build with no game**: 10 touches of 10 left the switch where it was; a mouse turned it 5 times of 5. It was measured on Larger text; the same component draws every two-way switch (Night in the bay, Glass refraction, Sound, Narration, Mouse aim, Leap guide, Open bay), and by its code the three-way and four-way choices are not affected (their click handler does nothing of the kind). Nothing of Astra's is changed for it: `host.ts` `oneTouchOneSwitch` stops a script-made click on a switch within 400 ms of a touch ending on that same switch, in the frame's window, before Astra's handler hears it. A keyboard press is a trusted click and passes; a mouse and a drag are untouched (`checks/touch-probe.mjs`: quick touch, held touch, mouse, keyboard). It was measured with Chrome's touch input, not with a finger on a phone or a tablet.
- **After "Tie up" the focus is on "Step off".** The button that was pressed becomes "Step off" in place and keeps the focus (Astra's own render order), so Space or Enter straight after Tie up steps off. Left as it is; said here because a keyboard player meets it.
- **Sea trial cannot be called off.** 01's verb offers `recalibrate()` and `trialActive()` and no way to stop a trial. Leaving Astra's Sea trial page mid-way leaves 01's forty seconds running behind the menu (seen in the page). Asked of 01 in `REQUESTS.md`.
- **The results' line.** "Time's up" for an outing the game ended itself and "Finished early" for the player's own Finish (see State in, `session.ended`). Astra has those two phrases only: an outing that arrived home is "Time's up". The line under it ("3:56 elapsed · 4 min planned") still shows the length's round minutes.
- **Another owner's line.** `hud.prompt` and `hud.cue` are shown in Astra's own hint line (the patch's `hint`), one at a time, the prompt first. Astra's own cues come before it; in flight it replaces five of Astra's state lines (see The adaptation). `hud.number`, `hud.gauges`, `hud.ring` and the passage timers have no place in Astra's display and are still not shown.
- **The bay is held, not frozen.** A dolphin that was gliding glides on behind a menu. This is the kernel's behaviour for every pausing card.
- **Key names in Astra's texts** are 01's (Space, C). On a build without 01 they do not match.
- **06's and 09's browser harnesses.** 09's `lab-pause` and `lab-mute` (real sound) and `tw-keel-seams` pass against Astra's interface as they are. 09's `lab-glass` opens the menu and then looks for the earlier interface's style buttons. 06's `narration-sheet.mjs` and `narration-startup.mjs` wait for the earlier interface's elements and start screen; the sheet harness passes 18 of 18 with `?ui=port`. The narration behaviour they check is asserted against Astra's Sound page by `checks/game.mjs` (F).
- **Framed pixels.** Full page, the rebuilt package is the same picture as Astra's reference (2026-12-24, after the patch grew: 50 of 51 screens byte-identical on the first take; the 51st, `landscape`, is a screen whose reference picture itself changed between two takes). In a frame, layout is identical on all 51 and 0.11% of all pixels differ: on most screens by one colour level, and in the speed dial's corner (23 screens) and three other small regions by more, up to 65 levels on 129 pixels of Today. **The record of 12-23 said "one colour level away": that was the typical difference, not the largest, and is corrected here.** The figures of 12-24 are those of 12-23 screen for screen (123 of 132 pairs identical in every figure; the other nine are screens that vary from run to run in both directions). The cause found on 12-23 stands (Chrome cuts a framed document that cannot scroll into different compositing layers; Astra's own package in its own frame shows the same); why the dial's corner differs by more than one level was not looked into. `?astraExact` adds one rule that removes the difference and leaves the frame scrollable by one pixel; it is off by default.

## Checks

```
cd apps/tidewater-dolphin
npx tsc --noEmit
npx tsx test/arcade.ts                                  # ui/astra-week.ts, astra-edge.ts, astra-providers.ts are 07's of 12-24
node src/arcade/ui/astra-ui/build.mjs --check          # pkg/ is what the pinned source and the patch build
node src/arcade/ui/astra-ui/checks/game.mjs --url=http://127.0.0.1:<port> --out=<new folder> [--profile=integration|standalone]
node src/arcade/ui/astra-ui/checks/contracts.mjs --url=http://127.0.0.1:<port> --out=<new folder> [--only=<part>,...]
node src/arcade/ui/astra-ui/checks/live.mjs --url=http://127.0.0.1:<port> --out=<new folder>
node src/arcade/ui/astra-ui/checks/compare.mjs --build=<build folder>/dist --out=<new folder> [--ref=http://127.0.0.1:<port>] [--lean]
```

**Profiles (`checks/providers.mjs`).** The adapter reports every part of the game it reads (`state().ui.astra.providers`: 01 verb, 02 director, 02 book, 03 oars, 04 seaplanes, 05 animals, 06 sound, 08 bay, 18 flight). A check judges that list by the profile it was asked for, never by what happens to be there:

- `integration` (the default): the combined game. Every provider is required; one that is absent fails, by name.
- `standalone`: one lane's own branch. Another lane's provider that is absent is printed as `skip`, with what the interface does without it. A skip is never counted as a pass.
- A visit's own address can switch a provider off whatever the build holds: `?noAudio` (without `soundProbe`) makes 06 construct nothing. That is a waiver for that visit only, said with its reason, and 06 is judged in the visit with the sound on.
- `game.mjs` shows a removed provider failing, twice: a part taken out of the running page for one read, and the game loaded with `?crafts=rowboat,scull` (no seaplanes, no animals, no flight).

`contracts.mjs` is the check of 2026-12-24: one part per item of that brief (start, today, week, library, float, board, edge, controls, calibrate, routes, sizes, lenses, fallback). Where a step is set up by a test hook instead of being played to, its line says "(placed)".

`compare.mjs --lean` takes, hashes and compares every picture and writes the pictures only for a case that differs by more than the framed-layer noise (for a disk with little room).

Results are in the record folder named in `COORDINATION/STATUS/07-glass.md`.

## For Prompt 10

- **Take** `apps/tidewater-dolphin/src/arcade/ui/` and `test/arcade/ui/` whole, `docs/arcade/07-glass*.md`, and regenerate `docs/arcade/FLAGS.md`.
- **No new dependency, no build setting.** `pkg/` is addressed with Vite `?url` imports; `vite build` emits it untouched.
- **Do not edit `pkg/` by hand.** Change `adaptation.patch` and run `build.mjs` (it needs Astra's repository on the machine; the game does not).
- **Private source.** `pkg/` is built from a private repository. Keep the game repository private.
- **Other owners:** nothing of theirs is changed. 06's audio suite passes with 07's files as they are here. 06's `narration-sheet.mjs` and 09's `lab-glass*.mjs` read the earlier interface's elements.
- **Combined trial used here:** 19 `21f623fd` (carries 01), 02 `64e189a6`, 03 `ec0ec280`, 18 `27abede6` (carries 04), `asset/m33-porco-rosso` `34833f8a`, 05 `eaa3b786`, 06 `6462e0b2`, 08 `a5b6b7fa`, 09 `85e4d576`, 07 `34a8366` plus the working tree. Only `docs/arcade/FLAGS.md` conflicts; regenerate it.
