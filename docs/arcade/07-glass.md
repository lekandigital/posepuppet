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
| **Today** | The whole of the source's arrangement: navigation, the account frame, the main frame with all four panes | Navigation: the six destinations as plain rows of a picture and a word; the open one has a line under its word and nothing laid over it. Account: who you are and how you are playing. Upper pane: the source's composer, with its text area saying where things stand, how long (a Hubs lens), the dropdown naming what you are (it opens the source's own menu of animals and craft) and the small action beside it (Swim, Fly, Row; Resume when it was opened as a pause), which is the page's one action. Large pane: how lively, what you are, the log, what the bay offers. Side pane: this week, the week's figure as a feature tile with the next mark's picture set into it. Clear pane: the camera |
| **Animals**, **Aircraft and boats** | Navigation and the main frame; upper, list and side panes | Upper: the composer's text field (typing narrows the list), the same dropdown and "Back" beside it. The list, one press each ("Be it"). Beside it "You are now": the body as a feature tile with its picture, and how it moves |
| **Controls** | Navigation and the main frame; two panes | How you play (steering, help, wings, aircraft). Beside it every key, and the body's moves |
| **Settings** (the gear) | Navigation and the main frame; two panes | Appearance and sound in the large pane. Today's current and your progress file in the pane beside it |
| **The log** | Navigation and the main frame; upper, large and side panes | Upper: how much is found, the text field (typing narrows the entries), a dropdown that goes to a chapter, and "Back". Large: the entries. Beside: the bay itself, drawn on a tile, and the marks |
| **Help** | Navigation and the main frame; two panes | The moves as pictures. Beside: "Before you move", with a figure set into its tile |
| **Credits** | Navigation and the main frame; one wide pane | The list |
| **The end of a session** | The main frame alone, no navigation | Header: its name. Upper pane: what you did and the figures. Large pane: the best moment as a tile with its picture set into it, the log, the two questions. Side pane: this week. The frame's own foot: the one action (Done for now) |
| **A notice, another owner's card** | One standalone pane | A heading, what there is to read, and its one action: the source's small Post button, with its own word when it fits ("Ready") or a concise verb for an action whose id says what it does ("Go on" for `ok`), its full words kept as its name; words that cannot be shortened take the Hubs capsule whole |

### The approved buttons, and no others (Lekan, 2026-12-20)

"Do not design any new buttons." Every control of Astra Reference is one that exists in the source
page, or the Hubs lens. Only wording, function and, where the bay needs it, colour differ: shape,
size, padding, type, bevels, light, shadow and optics are the original's.

| What it is for | The approved button | Its own figures, kept |
|---|---|---|
| One action (Open, Save, Load, Again, Be it, Change, Finish, Turn on, Back) | The composer's small **Post** button (`#post`): pale, as it is before it is ready | 87 by 42, its lens drawn by the compositor (kind 25), caption 14 px at weight 600 |
| A page's one action (Swim, Fly, Row, Resume, Back, Done, Ready) | The same button in its **ready** state (the source's blue) | the same; one on each page |
| A choice among many (what to be; a chapter of the log) | The composer's **dropdown** (`#audience`) with its picture and caret; it opens the source's own popover menu | 135 by 42 (kind 24), caption 12 px at weight 600, 36 from the left and 28 from the right |
| A choice of a few (every setting, how long, how lively, the two questions) | The **Hubs** lens over quiet labels | lens 46 high and 8 wider than its label; labels 14 px, padding 10 by 22; track padding 6, gap 4 |
| Words that are another owner's and cannot be shortened without hiding the action (an event's name, a card's own action) | The Hubs capsule alone | 46 high, its label's width and 4 a side |
| Settings, more, close, a menu's rows, a row's three dots, the account | The source's gear, round "more" lens, 28 px round close, option rows, dots and account frame | the source's |
| The six destinations | The source's plain navigation rows: a picture and a word on the panel, no face | a row's whole width is its hit area; the open one has a line under its word (`aria-current="page"`); keyboard focus is a plain ring |

A word is chosen to fit a button; a button is never widened for a word (a long craft name is cut
with an ellipsis in the dropdown and read whole in its menu and beside the list). Where this view
shortens a word the full phrase is still the button's name for a screen reader.
**The upper-left panel is kept quiet.** The two designs Lekan likes least are both in that panel of
the source: the wide blue lens on the chosen destination and the large blue action at its foot.
Neither is drawn, in blue or in any other dress of the same outline: there is no lens, pill or piece
of glass over a navigation row (a Hubs lens across the row was that outline again, and was taken
out), and no long blue button anywhere (the source's form button, `button.primary`, is the same
face and is not used). Both stay in the code switched off (`TWITTER_NAV` in `reference/shell.ts`,
shader kinds 30 and 31).

**Button faces are opaque.** The scene never shows through a button: at rest, under the pointer,
pressed, let go, chosen, disabled or on the way between. Each lens that is a button's face (the
dropdown, the small Post button, the Hubs lens and capsule, the gear, the round lens, the account
picture, the two round buttons in the corner at play) is shaded exactly as the source shades it,
every layer and highlight, but over a solid base in place of what lies behind it: the colour that
lies behind that button in the source page as it opens (`SOLID` in `astra/regions.ts`). A face
never fades in or out as a whole; the Hubs track is opaque, as the demo's is, and is drawn under
its lens; the round close, a menu's rows and the CSS stand-in faces are solid; a button that
cannot be pressed is muted, not faded. Panels are not buttons: they stay glass, show the bay and
bend it.
Sliders (volume, mouse sensitivity) are the browser's own: the source has no slider, and nothing was
designed to stand in for one.
`ui/checks/reference.mjs` audits every button of fifteen page states against this table (kind, size,
padding, type, that its word fits, no gradient face but the small Post button's) and fails anything
else; it puts a dark and a bright picture behind the same page and requires the inside of every
button face to be the same picture while the panes change, with the ported glass and with the CSS
stand-in, at rest and with the lens held. `ui/checks/game.mjs` does both in the game (there the
bay is turned to another view behind the same page).

### How it moves, and what the glass does (Lekan, 2026-12-20)

Movement and optics come from other demos of Lekan's; none of them changes a panel's material or a
button's resting look. At rest every piece is exactly as drawn above: the checks compare pictures
before and after a gesture, pixel for pixel.

- **The lens (Hubs for where it is, the liquid toggle for its shape).** One spring (170, 20) moves
  it; only the glass can be grabbed, it keeps the offset it was grabbed at and lets go onto the
  nearest label. Its shape is the liquid toggle's:
  pressed (or on its way after a tap) it swells on that demo's 600 ms `linear()` bounce by a margin
  of at most 8 px a side, lifts (its shadow falls further), lights at its edge and is a little
  lighter all over; carried fast it is up to 18 % longer
  along its way and thinner across (`1.65 ± 0.025 × delta`, delta at most 12); it stays so until
  it has landed and 50 ms more, then comes home on a spring with one small overshoot (about an
  eighth of the swell). A press is answered at contact and never waits for an animation; each
  gesture commits at most once; a group drawn again under a lens in flight takes it up where it is
  seen. With less motion asked for it keeps its size, still lights when pressed, and goes to a new
  label at once. (Its face is opaque, so the two things first asked of it, the scenery seen through
  it and bending more under a finger, are no longer there to see: Hubs' strength figure still eases
  from 0.020 to 0.042 while it is held, and bends nothing because nothing is behind it.)
- **The composer's action** tips under a press (after Petr Knoll's glass button: 0.975 under the
  pointer, 25 degrees about its width, its contact shadow drawing in, a glint crossing it; the glint
  is not there at rest). **The gear, the dropdown and every small action** draw in to 92 % and come
  back eased (after the Mario button). What is pressed keeps its place and size: only what is seen
  moves, glass and caption together.
- **The dropdown and the text field** grow deeper when pointed at and deeper again in use (after
  the Web Glass Effect demo: refractive index 1.4, 2 and 3 on a spring of 300 and 30). The field
  has no glass of its own at rest. The dropdown's menu opens on a short fade.
- **At play**, a piece of the display that is moving (a marker following its buoy) bends a little
  more at its rim while it moves and not at all when it is still. Nothing else of the bay, the
  camera or the animals is touched.
- **"Glass that bends the light"** reaches the renderer at once (the compositor's flag 8): off, the
  panes and frames are drawn flat, with the same milk, rim and light. (It is measured at the rim of
  the main frame over a ruled picture: the rules bend there when it is on and are straight when it
  is off.)

The numbers are in `reference/hubs.ts` (`HUBS`, `LIQUID`, the bounce curve), `reference/depth.ts`
and `astra/regions.ts` (`FLEX`), with `test/arcade/ui/liquid.ts` holding them. What was taken from
which demo, and what was not, is in `ui/astra/PROVENANCE.md`.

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
  read, and lowering the arms empties the ring. In Astra Reference that action is the button in its
  ready state (the composer's on Today; "Back" beside the gear where a page has no composer; a
  standalone card's own): the ring is drawn round it, Enter presses it, and the focus starts on it.
  A press, a key and a held pose arriving together are one action: it fires once for a shown card.
- In Astra Reference a text field takes every key while it has the caret (the game's own keys are
  only letters there); Esc first clears what was typed, then closes. An open menu takes the arrows,
  and Esc puts it away and gives the focus back to its button.
- Free flight and choosing an animal or a craft ask for no exercise, no progress and no outing.

## Performance

`ui/checks/frames.mjs` (a measurement: it takes the machine alone under the kernel's measure lock,
captures no picture, and records the time between animation frames for eight seconds in each state).
1280 by 720, the real game, 2026-12-21 at `51cf9bf`.

On the Mac (Apple M5, Metal), the display's rate being 60:

| State | Original | Astra | Enhanced | Astra Reference |
|---|---|---|---|---|
| At play, the corner only | 60.1 fps, p99 16.8 ms | 60.1, 16.8 | 60.1, 16.8 | 60.1, 16.8 (4 passes, 2 panes, script 0.11 ms) |
| Settings open | 60.1, 16.8 | 60.1, 16.8 | 60.1, 16.8 | 60.3, 16.8 (11 passes, 17 panes, 0.15 ms) |
| Today open | 60.1, 16.8 | 60.1, 16.8 | 60.1, 16.8 | 60.3, 16.8 (11 passes, 24 panes, 0.17 ms) |

All four hold the display's 60 there. What is left under the cap was measured only for the first
three styles, before Astra Reference existed (about 2 to 4 ms for the glass pass, a noisy estimate);
it has not been measured again.

On the box (AMD, headless, Vulkan), three runs:

| Run | Astra Reference: at play / Settings / Today | Original: at play / Settings / Today |
|---|---|---|
| 2026-12-20, `29e9587` | 60.1 / 60.1 / 60.1 fps, p99 16.8 ms | 60.1 / 38.3 / 31.0 |
| 2026-12-20, `38aa667` | 60.1 / 60.1 / 60.1, p99 16.8 | 60.1 / 35.4 / 28.6 |
| 2026-12-21, `51cf9bf` | 45.6 / 46.6 / 45.9, p99 50 / 33.5 / 33.4 | 42.9 / 17.8 / 13.6 |

In the third run every style was slower, Original at play included (42.9 where it had been 60.1), so
that run says the box was busy, not that the commit is slower: the Mac run above is the same commit.
On the box Original's sheet (the browser's own backdrop blur) is the slow one; the ported glass
holds the rate where Original does not.

## The fallback

A page with no WebGPU device cannot draw the Astra material. It shows the source's CSS coating
instead and says so on screen (`<html data-ba-glass-draw="fallback">`). The game always has the
engine's device; this is for the gallery in other browsers. Checked by removing `navigator.gpu`.

## What is checked, and how

| | Command | Result on 2026-12-20 |
|---|---|---|
| Every mechanical check, golden signals included | `tools/arcade/check.sh` | see the run record (unit and arcade suites: 287 checks in 18 files; golden signals 23 of 23 byte-identical) |
| Port against source, pane by pane | `node src/arcade/ui/gallery/parity.mjs --out=<new> --bgs=surf,dark,coast,ruins` | at `51cf9bf`, four backdrops, 23 regions: inside the main frame the largest mean difference is 0.06 of 255 and the worst pixel 1; the navigation and account frames 0.03 and 9 |
| Source page beside Astra Reference | `node src/arcade/ui/gallery/compare.mjs --out=<new>` | pictures; a judgment for a person |
| Astra Reference: every flow, the stacking rule, the button audit, opaque faces, the lens's movement, no engine | `node src/arcade/ui/checks/reference.mjs --out=<new>` | 118 of 118 |
| The interface in the real game | `node apps/tidewater-dolphin/src/arcade/ui/checks/game.mjs --out=<new>` | 61 of 61 on the Mac and 61 of 61 on the box (AMD) at `51cf9bf` |
| A film of the lens, the composer's action, the gear and the dropdown, and the same frames four times slower | `node src/arcade/ui/checks/film.mjs --out=<new> [--game]`; the two source demos: `film-sources.mjs` | films; a judgment for a person |
| Original unchanged | `node src/arcade/ui/gallery/shots.mjs --out=<new> --boards=materials --styles=original --themes=light,dark --bgs=surf,dark,coast,ruins --against=src/arcade/ui/gallery/reference/original` | every glass region 0.00 |
| Each style moving | `node src/arcade/ui/gallery/motion.mjs --out=<new>` | filmstrips |
| Frame times | `node apps/tidewater-dolphin/src/arcade/ui/checks/frames.mjs --out=<new.json>` | above |

(the `src/…` commands run from `apps/tidewater-dolphin`.)

## Known limits

- Not run: WebKit and Safari (Playwright's WebKit is not installed on the Mac); a phone or tablet in
  a hand (touch is driven by the test browser's touch events); a person at a camera (the held pose
  is injected); a screen reader.
- Astra Reference has not been played through an outing to its ending in the real game with 02's
  director (02 is not merged into this branch): the ending is checked on fixtures.
- No button of Astra Reference is ever disabled today, so the muted look for one is a rule in the
  stylesheet that nothing has yet shown.
- A long craft name is cut with an ellipsis in the dropdown (it keeps its 135 by 42); the whole name
  is in its menu, in the account frame and in the list.
- In the larger reading size a button's type is a fifth larger in the same box, as all type is.
- Sliders are the browser's own; the source has none.
- The source's water drops, search field and avatars' own table places are not ported.
- Other owners' bodies (the seaplanes, the boat, the flying animals) are not gated by the open
  view until their owners take the request in `COORDINATION/REQUESTS.md`.
- Sound settings shown are a placeholder set until 06 publishes its own.
