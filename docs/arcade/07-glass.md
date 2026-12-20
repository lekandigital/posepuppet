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
| Astra Reference | The interface laid out after the Astra source page: its panes of glass stacked as it stacks them, each carrying something of its own, and each page given the composition it needs | the same pass, plus `ui/reference/` |

Light or dark, the reading size and reduced motion are separate from the style. Astra, Enhanced
and Astra Reference are not darkened in the dark theme (no dark variant of them was asked for).

Switching is live. Between Original, Astra and Enhanced nothing in the page is rebuilt. To and
from Astra Reference the open card is drawn again the other way: the same page stays open, the
focus goes back to the choice that was pressed, and the game and the progress are untouched.

Where the source is, what was taken, every change and how the port is checked against it:
`apps/tidewater-dolphin/src/arcade/ui/astra/PROVENANCE.md`.

## Astra Reference: how it is put together

The source is one 1535 by 1024 artboard fitted in the window. Astra Reference uses the same
artboard, the same panes at the same coordinates where a page uses them, the same glass, buttons,
type and icons. What each page is made of is decided page by page.

### The rules for stacking glass (Lekan, 2026-12-20; read off the source)

1. **Every pane of glass carries something of its own.** Take away what is set into it and it
   still holds a heading, a list, a control. A pane that would be only a border round other panes
   is not drawn. Nothing is added to a pane to earn it a place.
2. **The frame** (clear, thick lip) carries its header directly (the page's name, the way back,
   the settings lens) and holds the panes, with the source's gutters: 15 at the sides and between
   panes, 72 for the header.
3. **A pane** (milky) carries its rows directly, with a hairline between them. The panes that are
   read are the milkiest; the column beside them is clearer; the pane under that is the clearest.
4. **One feature may be set into a pane as a tile**, about 21 inside the pane's edge, and **a
   picture into the tile as a square**, about 11 inside that. Corners tighten with depth (32, 22,
   21, 14). The deepest stack is four: frame, pane, tile, picture, each with its own content.
5. **A control has glass of its own** when it is the chosen destination, the one action, a value
   held in a pill, a single round utility on clear glass, or a row's picture. Every other control
   sits on the pane as the source's clear and pale buttons do.
6. **Empty glass is left empty.**

`ui/checks/reference.mjs` holds rule 1 as a check: every visible piece of content is given to the
deepest pane it lies in, and a pane left with nothing fails. It does not forbid nesting and does
not ask every page for one arrangement.

### What each page is made of

| Page | Composition | What each pane carries |
|---|---|---|
| **Today** | The whole of the source's arrangement: navigation, the account frame, the main frame with all four panes | Navigation: the six destinations and the one action (Swim). Account: who you are and how you are playing. Upper pane: today's current, how long, how lively (only when a current is laid). Large pane: what to be, the log, what the bay offers this minute. Side pane "This week": the week's figure as a feature tile with the next mark's picture set into it, the bar, the three marks. Clear pane: the camera |
| **Animals**, **Aircraft and boats** | Navigation and the main frame; a list pane and a side pane | The list, one press each. Beside it "You are now": the body as a feature tile with its picture, and how it moves |
| **Controls** | Navigation and the main frame; two panes | How you play (steering, help, wings, aircraft). Beside it every key, and the body's moves |
| **Settings** (the gear) | Navigation and the main frame; two panes | Appearance and sound in the large pane. Today's current and your progress file in the pane beside it |
| **The log** | Navigation and the main frame; upper, large and side panes | Upper: how much is found, and jumps to each part. Large: the entries. Beside: the bay itself, drawn on a tile, and the marks |
| **Help** | Navigation and the main frame; two panes | The moves as pictures. Beside: "Before you move", with a figure set into its tile |
| **Credits** | Navigation and the main frame; one wide pane | The list |
| **The end of a session** | The main frame alone, no navigation | Header: its name. Upper pane: what you did and the figures. Large pane: the best moment as a tile with its picture set into it, the log, the two questions. Side pane: this week. The frame's own foot: the one action (Done for now) |
| **A notice, another owner's card** | One standalone pane | A heading, what there is to read, the source's blue dialog button |

During play the interface is the corner alone: who you are with the active time, and the gear lens
in the upper right (it opens Settings; Esc opens Today).

While the view is open the bay is held still (`pauses: true`), the play display is put away, a
key goes to the control it was pressed on and then no further, a press or drag on the open water
reaches nothing, and the dolphin's body gate is closed.

In a window too narrow for the side column (below a width to height of about five to four for the
full arrangement) the column and the clear pane are put away and what they carried is drawn as
rows at the end of the large pane, so nothing becomes unreachable. Nothing is laid out for a phone
held upright: the artboard is fitted and becomes small.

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
| Astra Reference, every flow and the stacking rule, no engine | `node src/arcade/ui/checks/reference.mjs --out=<new>` | 66 of 66 |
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
