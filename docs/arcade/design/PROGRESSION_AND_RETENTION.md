# Progression and retention

Written by Claude Fable 5.2 on 2026-12-05. How Tidewater gives a player reasons to return over weeks and months, which systems are in and which are deliberately out. Numbers are starting values unless marked **fixed**.

## 1. The principle

Three things bring people back in the evidence, and they act on different timescales: a **forgiving weekly rhythm** (weeks), **visible skill** (weeks to months), and **a road with things still ahead** (months). Points, badges and levels alone lose about two-thirds of their effect within fourteen weeks, and none of it works if the movement is not a pleasure. So progression here is built to *show the player what they have become able to do*, to *schedule real novelty for the weeks when novelty is known to fade*, and to *never punish absence*.

**Fixed rules:**
- No daily streak. No message that mentions a missed day. No countdown that expires. No loss of anything earned.
- No calories to the digit, no heart rate from the camera, no health outcome claimed.
- No ranking of one player's body against another's. Comparison is with oneself, with authored rivals, or with a friend's shared ghost.
- Everything is stored in the player's browser. No account is needed to play or to progress.
- Nothing bought or unlocked changes how fast anyone swims.

## 2. The systems

### 2.1 The weekly tide (exists; extend)

As built: a week is **kept** with five active minutes; the tide is the run of consecutive kept weeks; a week not yet kept does not break the run; the bar marks 75 and 150 active minutes.

Add:
- **The world shows it.** At 75 minutes the lighthouse lamp is lit for the rest of the week. At 150 the harbour lanterns come on. Nothing in the game pushes beyond the harbour.
- **A missed week is absorbed once.** One empty week between kept weeks does not reset the run (the research favours repairable gaps). Two in a row lets the run rest; it is shown as "resting", never as broken, and the next kept week starts a new run beside the old best.
- **The Today screen leads with it:** the part-full bar, then one Start.

### 2.2 Marks (new)

Every event and every passage carries three marks:

| Mark | Earned by | Meaning |
|---|---|---|
| **Low water** | Finishing | You did it |
| **High water** | Reaching your own **par** | You did it at your usual best |
| **Spring tide** | Clearly beating par | You did it better than you could before |

**Par** is set from the player's calibration and their recent results on that event (their rolling 60th percentile), so a seated beginner and a strong player both have marks within reach, and par rises as they improve. A player's absolute bests (metres, seconds) are recorded separately as **bay records** for those who chase numbers.

Marks are the main reward from about week four onward, when novelty has thinned.

### 2.3 Ghosts and rivals (ghost exists as a light; rebuild)

- **Your ghost** is your best run of a passage or event, shown as a translucent dolphin, boat or bird, not a light.
- **Rivals** are authored ghosts with names and a small buoy they hold. They are produced by the playtest harness: its closed-loop players at five skill levels swim each passage, and their runs are shipped as data. Beating a rival puts your name on the buoy and brings the next one. This gives the water company and a ladder without a server.
- A rival is always only a little ahead of the player's current best: the next one up, never the top one.
- **A friend's ghost** by link is in the later Share prompt.

### 2.4 The log (field guide exists; extend into a journey)

The log is a book of **chapters**. Each has about six entries of mixed kinds: a place to find, a creature to meet, a skill to show once (the first swell, the first clean entry, a chain of three, a spin), a passage to clear, a body to try. Unfound entries are visible as shapes, so there is always something ahead.

**A chapter opens when the player has kept the tide for one more week**, not on a calendar date. The clock is weeks of actual play, which is what the novelty research is about.

| Chapter | Opens | New body | New in the bay | New technique |
|---|---|---|---|---|
| 1. First water | First outing | Dolphin | Eight places, four passages, Luma, the pod | Surge, dive, burst, clean entry |
| 2. The float | 1 week kept | Scull and rowboat | The mooring field, the far buoy, the first rivals | Chains; the power ten |
| 3. The stack | 2 kept | Seabird | Sea stack and colony, the arches, fish shoals | Porpoising; the plunge |
| 4. The course | 3 kept | Seaplane (M.33) | Pylon course; the humpback's schedule | Swell timing; a clean lap |
| 5. Night tides | 4 kept | — | Moonlit outings, living light, the deep bowl and the swim-through | Spins; the deep hold |
| 6. The cup | 5 kept | S.6B and M.C.72, earned on the course | A long-swell day; the monthly lighthouse run | Long chains |
| 7 onward | — | Bodies from the later wave | Seasons, new rivals, new routes | — |

Chapters 3 to 6 fall in weeks three to six on purpose. The content they need must exist before anyone reaches them, which is why the bird and seaplane are in the first parallel wave of prompts.

**Open bay.** One switch in the gear sheet opens every body and place for free play. It exists so that nobody who arrived from a clip of the seaplane is told to wait three weeks, and so you can demonstrate anything. The log still fills in its own order.

### 2.5 The calendar (new; needs no server)

Everything here is computed from the local date.

- **Today's current:** the route, events, hour and weather of the day, the same for everyone.
- **The whale's weekend:** the humpback passes close inshore on the first weekend of each month; the ending card says when she is next due.
- **The moon:** on the real full moon, and two nights either side, outings after dusk are moonlit with living light in the water.
- **The swell:** a few days a month have a long swell, which makes swell-timed breaches matter.
- **The monthly run:** on the first day a player plays each month, the current offers the lighthouse run, the same route every month, with last month's run as a ghost. This is the one place the game says plainly "look how much cleaner you are".

### 2.6 Sea legs (new)

An account level that rises with active minutes only. It never gates play. Each level offers a choice of one cosmetic: paint and trim for the boats, blade colours, seaplane liveries, and for the player's character (the rower, the pilot, the figure on the ending card) clothing and **glasses**, which you asked for as a way to show taste. The player dolphin's model is never altered, by your rule. Cosmetics are data; the Crew prompt in the later wave builds the wardrobe.

### 2.7 The ending (exists; reshape into four beats)

Specified in `CORE_GAMEPLAY_LOOP.md` section 6.3. Its job in retention: the reward arrives when effort ends, every time, including after a four-minute dip.

### 2.8 Welcome back (new)

After five or more days away, Luma is waiting at the float. The current that day is short and easy and passes one thing the player has not seen. The ending card adds a small bonus toward sea legs. The best nudge found in a 60,000-person study rewarded returning after a miss; this is that, with no reminder and no guilt.

### 2.9 How it felt (exists; use it)

The two taps after each outing are stored already. They become the director's input (shorter events after a hard or unpleasant outing) and the product's early warning: the exercise research says how a session feels is the best predictor of return.

## 3. What is deliberately left out, and why

| Left out | Why |
|---|---|
| Daily streaks, streak freezes, expiring rewards | Broken streaks lower engagement; a missed day does not harm a habit |
| A coin shop and currency | A second economy to tune, and EXR's shop is the least of what holds its players |
| Global leaderboards | A camera cannot referee effort; ranking bodies is neither honest nor kind |
| Loot boxes, random rewards | Manipulative, and against your instruction |
| Push notifications and email | Needs accounts; guilt-prone. A calendar link the player adds themselves is fine later |
| Workout plans by fitness test | We cannot measure fitness; the director adapts to how it felt instead |
| Experience points from every action | Points fade; marks and the log show skill and places instead |
| Accounts, cloud saves, friends lists | Not needed to prove the game; revisit when there are players. Until then offer an export and import of the progress file |
| Scheduled live events with other people | Needs a server and players. The calendar gives the appointment without them |

## 4. The first twelve weeks, from the player's side

| Weeks | What the game is doing | What the player notices |
|---|---|---|
| 1–2 | Teaching the verb; making every outing end well; asking how it felt; no all-out events by default | "I can do this, and it was nice." The tide begins. |
| 3–6 | Opening a new body or place each kept week; introducing rivals and porpoising; outings settle at ten minutes | Something new most weeks; the first spring tides; the lighthouse lit |
| 7–12 | Shifting from new things to marks, rivals, the monthly run, voyages (18 minutes) for those who want them | "I am better at this than I was." |
| After | Seasons of the bay; later-wave bodies; friends' ghosts | A place they go |

## 5. What to measure once real people play

No figure is promised here. These are the numbers that will say whether the design holds, in the order they become available:

1. Time from opening the link to the first breach.
2. Share of first sessions that reach the ending card.
3. Share of players who press "keep going" or start a second outing the same day.
4. Outings per player in week 1, week 2 and week 6; share still playing three or more times a week at week 6.
5. The "how did that feel" rating, and whether it predicts a return.
6. Weeks kept in a row; share reaching 75 minutes in any week.
7. Which events are declined.

Measurement on a public build needs your decision on analytics (the live site already relays PostHog); nothing here assumes it.

## 6. Data

The progress document grows from version 1 to version 2 with a migration that loses nothing: calibration, marks, par history, chapters and entries, rivals beaten, sea legs and chosen cosmetics, the absorbed-week rule, and the day's seed. The schema and its owner are in `SHARED_CONTRACT.md`. Export and import as a file are part of version 2 so that a player can move browsers.
