# 07 Glass: the interface

One interface for the whole game, in four glass styles the player can switch between at any
moment. This file says what is where, how to run it, how each style is drawn, and what has and
has not been checked. State as of 2026-12-20, branch `game/07-glass`.

## Run it

```
# the game, from this worktree (127.0.0.1:5207)
tools/arcade/dev-server.sh
open "http://127.0.0.1:5207/?glass=reference"        # Astra Reference for this visit; nobody's saved choice is touched
open "http://127.0.0.1:5207/"                        # the saved choice, or Original Tidewater when nothing was chosen

# every screen without the engine, on fixtures (same server)
open "http://127.0.0.1:5207/src/arcade/ui/gallery/index.html?board=today&glass=reference&bg=surf"
```

`?glass=original|astra|enhanced|reference` sets the style for one visit. Settings, Appearance,
Glass Style sets it for good (it is kept in the interface's own preferences,
`progress.section('ui').glass`). A save with no style field shows Original Tidewater and nothing
is written to it until the player chooses.

## The four styles

| Style | What it is | Drawn by |
|---|---|---|
| Original | Original Tidewater, as it stood on 2026-12-09: a clear shell with a six-pixel inset frost, nested pills, hairlines, round controls. Frozen: `test/arcade/ui/original-frozen.ts` fails if one of its four stylesheets changes, and `gallery/reference/original/` holds its reference captures | CSS (`tokens.css`, `glass.css`, `play.css`, `cards.css`) |
| Astra | Tidewater's own layout in the Astra material, ported from the GPT-6.3 Astra Twitter-style page | a WebGPU pass on the engine's own device (`ui/astra/`) |
| Enhanced | Astra exactly at rest (0 differing pixels on four boards). While something moves: the chosen lens of a few travels and stretches to the new choice, a pressed control gives and springs back once, an edge bends its rays harder and carries a thin light | the same pass, plus `astra/motion.ts` |
| Astra Reference | The whole interface laid out as the Astra source page is, with nothing nested in glass | the same pass, plus `ui/reference/` |

Light or dark, the reading size and reduced motion are separate from the style. Astra, Enhanced
and Astra Reference are not darkened in the dark theme (no dark variant of them was asked for).

Switching is live. Between Original, Astra and Enhanced nothing in the page is rebuilt. To and
from Astra Reference the open card is drawn again the other way: the same page stays open, the
focus goes back to the choice that was pressed, and the game and the progress are untouched.

Where the source is, what was taken, every change and how the port is checked against it:
`apps/tidewater-dolphin/src/arcade/ui/astra/PROVENANCE.md`.

## Astra Reference: where everything lives

The source is one 1535 by 1024 artboard fitted in the window. Astra Reference is the same
artboard at the same coordinates.

| Place (as in the source) | In Tidewater |
|---|---|
| Navigation frame, left | The six destinations: **Today, Animals, Aircraft and boats, Controls, The log, Help**. The chosen one is under the source's blue lens |
| The blue action at its foot (the source's Compose) | The one action: **Swim** (or Fly, Row) on Today; **Back to the bay** elsewhere; a card's own (Done for now, Ready). Enter, a press, or both arms raised and held |
| Account frame under it | Who you are now and how you are playing (keys, or your body). A press goes to Animals; its three dots turn the camera on, or go to Controls |
| Main frame, header | The page's name, **Back to the bay** (Esc), and the **settings lens in the upper right** |
| Upper pane (the source's composer) | What this page is, and a few quick choices as the source's clear buttons |
| Large pane (the source's feed) | The page: rows with a hairline between them. Choices, switches and buttons sit on the pane as the source's own buttons do |
| Side pane, with its one inset tile | Who you are, and what belongs beside the page (this week's tide, the moves, the keys) |
| Clear pane under it | One line (the camera stays on this computer) or three links |

What moved where:

| Before | Now |
|---|---|
| Today card (bottom of the screen) | Today |
| Menu sheet, first page | Today (the bay's own buttons such as Places, Breach, Finish are a row there) |
| Menu, "what to be" | Animals; Aircraft and boats |
| Gear sheet: how you play, wings, aircraft | Controls (with every key) |
| Gear sheet: appearance, sound, today's current, your progress | Settings, from the lens in the upper right |
| Help sheet; keys page | Help; Controls |
| Log card, field guide | The log |
| Ending card | The same view: what you did, the best moment, the tide, the log, the two questions; its one action in the blue lens |
| Notice, credits, any owner's plain card | The same view |

During play the interface is the corner alone: who you are with the active time, and the same
gear lens in the upper right (it opens Settings; Esc opens Today). Cues, the one number and
prompts appear only when the game shows them.

Only elements that say `data-glass` are glass in this style, and they are the source's own panes
(`astra/regions.ts`). A row, a choice, a button or a picture is never given glass of its own.

While the view is open the bay is held still (`pauses: true`), the play display is put away, a
key goes to the control it was pressed on and then no further, a press or drag on the open water
reaches nothing, and the dolphin's body gate is closed.

Below a window width to height of five to four the right column is put away so the rest stays
readable. Nothing is laid out for a phone held upright: the artboard is fitted and becomes small.

## How it is built

- `ui/module.ts` installs everything on the kernel's seams: one owner for each HUD slot, the card
  slot's renderer (`ui/cards.ts`), the body's own interface (`ui/bodyUI.ts`), the one menu
  (`ui/sheet.ts`), the style host (`ui/styles/style.ts`). Real data comes through `ui/sources.ts`;
  nothing here imports another owner's code.
- A card is data in the kernel's card slot. `cards.ts` draws it: each kind's own maker for
  Original, Astra and Enhanced; `reference/shell.ts` for every kind in Astra Reference.
- `ui/astra/compositor.ts`: while there is glass on screen the engine's finished frame is lent a
  texture (`post.outputTexture`) and the glass is drawn to the canvas in the same animation frame,
  in the source's four stages. No CPU readback, no second render of the world, no texture across
  contexts, one renderer for all panes. If another owner holds that texture (the bench, the
  harness's mirror on the box) the glass is drawn onto theirs, so stills and captures show the
  same optics as play.
- Pure logic with tests in Node: `ui/logic/` (models, hold-to-confirm, help, figures, dots,
  layout, contrast, the gear sheet, which style shows) and `ui/astra/motion.ts`.

## Input: one action for one input

- Esc: opens the menu from the bay (Today in Astra Reference); closes whatever is open.
- With a card open its keys are the card's. A key pressed on a control reaches that control and
  is stopped as it leaves the interface; the game's own key handler never hears it.
- Both arms raised above the shoulders and held 0.8 s presses the open card's one action. The
  arms must have been down since the card opened, the card must have been open long enough to
  read, and lowering the arms empties the ring.
- Free flight and choosing an animal or a craft ask for no exercise, no progress and no outing.

## Performance

Measured on the Mac (Apple M5, Metal, 1280 by 720, the machine alone, nothing captured),
`ui/checks/frames.mjs`, 2026-12-20, before Astra Reference existed:

| State | Original | Astra | Enhanced |
|---|---|---|---|
| At play, the corner only | 60.1 fps, p99 16.8 ms | 60.1, 16.8 | 60.1, 16.8 |
| Settings sheet open | 60.1, 16.8 | 60.1, 16.8 | 60.1, 16.8 |
| Today open | 60.1, 16.8 | 60.1, 16.8 | 59.9, 16.8 (one frame of 50 ms) |

All three hold the display's 60. With the cap lifted the median frame was about 3 to 5 ms in
Original and 6 to 8 ms with the glass pass, which puts the pass at very roughly 2 to 4 ms; that
run was noisy and is an estimate only. The glass pass's own script time is 0.2 to 0.3 ms a frame.
Astra Reference draws more panes and four stages; it has not been timed (see below).

## The fallback

A page with no WebGPU device cannot draw the Astra material. It shows the source's CSS coating
instead and says so on screen (`<html data-ba-glass-draw="fallback">`). The game always has the
engine's device; this is for the gallery in other browsers. Checked by removing `navigator.gpu`.

## What is checked, and how

| | Command | Result on 2026-12-20 |
|---|---|---|
| Every mechanical check, golden signals included | `tools/arcade/check.sh` | 12 of 12; golden signals 23 of 23 byte-identical |
| Port against source, pane by pane | `node src/arcade/ui/gallery/parity.mjs --out=<new> --bgs=surf,dark,coast,ruins` | four backdrops: everything inside the main frame within 1 level of 255 at the worst pixel; the navigation and account frames within 9 (mean 0.01 to 0.03) |
| Source page beside Astra Reference | `node src/arcade/ui/gallery/compare.mjs --out=<new>` | pictures; a judgment for a person |
| Astra Reference, every flow, no engine | `node src/arcade/ui/checks/reference.mjs --out=<new>` | 49 of 49 |
| The interface in the real game | `node apps/tidewater-dolphin/src/arcade/ui/checks/game.mjs --out=<new>` | see the run record |
| Original unchanged | `node src/arcade/ui/gallery/shots.mjs --out=<new> --boards=materials --styles=original --themes=light,dark --bgs=surf,dark,coast,ruins --against=src/arcade/ui/gallery/reference/original` | every glass region 0.00 |
| Each style moving | `node src/arcade/ui/gallery/motion.mjs --out=<new>` | filmstrips |
| Frame times | `node apps/tidewater-dolphin/src/arcade/ui/checks/frames.mjs --out=<new.json>` | above |

(the `src/…` commands run from `apps/tidewater-dolphin`.)

## Known limits

- Astra Reference has not been timed, and has not been played through an outing to its ending in
  the real game with 02's director (02 is not merged into this branch).
- WebKit and Safari have not been run: Playwright's WebKit is not installed on the Mac.
- The source's water drops, search field and avatars' own table places are not ported.
- Other owners' bodies (the seaplanes, the boat, the flying animals) are not gated by the open
  view until their owners take the request in `COORDINATION/REQUESTS.md`.
- Sound settings shown are a placeholder set until 06 publishes its own.
