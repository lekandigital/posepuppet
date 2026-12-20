# Astra: where this material comes from

The Astra and Enhanced glass styles are a port of one page of Lekan's Zestier Breeze work. This
file records what was taken, from where, what was changed, and how the port is checked against
its source. Lekan holds the approvals and rights for the source and asked for it to be ported
(brief of 2026-12-20); the credit below also shows in the game's credits card.

## The source

| | |
|---|---|
| What | The GPT-6.3 Astra Ultra, Prompt 1, Twitter-style aero glass page (final version) |
| Repository | `lekandigital/zestier-breeze` (public) |
| Commit | `3b61c4a5d7f011eadcc5a8a3526eaf239d5ad342` |
| Folder | `experiments/twitter-style/own-model-runs/codex-gpt-6.3-astra-prompt1-01a26c55/public`, and the `README.md` beside it |
| Not used | Its first version, the version before round 4, Prompt 2, the music player and the Spotify pages |
| Renderer there | Three.js on WebGL 2 (`public/vendor`, not copied: nothing of Three.js is in the game) |

The source folder is frozen. It was read, never edited: a copy made with `git archive 3b61c4a`
sits outside the repository in `.local/ref/astra-3b61c4a/` on the machine that did the port, and
the comparison tool serves that copy as it is.

Checksums (SHA-256, first 16 hex digits) of the source files the port was made from:

```
de46e8a5397c8556  public/main.js           8e5873f03fbba088  public/backgrounds.js
8572530d751085b5  public/ui.css            b9344cdc05bb111e  public/common.glsl
f41bb24f7e1a548f  public/live.glsl         bfd6e86240b8b29a  public/glass.glsl
282e83d99d34f5f4  public/bevel.glsl        c55d04e9cdfd9b6a  public/panels.glsl
dc5529d31c7762c2  public/controls.glsl     acfbc9cb947b50ce  public/pills.glsl
5400d7a8b5cf9f7b  public/small.glsl        b998d71fa074ec3b  public/search.glsl
4f2820ff32797d94  public/accents.glsl      db18e41cf0513ff0  public/overlay.glsl
b5310ad1d4f912ad  public/materials.json    10e32119cedda20b  public/highlights.json
ce3e608a7a3433bd  public/frost.json        00d8cb8fdce4727d  README.md
```

## What was ported, and to where

Only the source's live path was ported: what it draws once `setAeroBackground()` has given it a
moving background (`main.js`, the `dynamic` stage list, shaders compiled with `LIVE` defined).
Its other path, fitted to its own still wallpaper, is not in the game.

| Source | Here |
|---|---|
| `main.js` `paint()`: four live stages, each a scattering blur of the composite so far at reduced resolution and then that stage's panes (`dynamic`: frame 1.48, panels 2.95, controls 1.65, accents 0); `fastKernel`; `scatterScale`; the grain added in the last stage | `compositor.ts` (`STAGE_BLUR`, `frame()`), `wgsl.ts` `BLUR`, `PRESENT` |
| `main.js` `materialTable()`: fitted tables packed 256 wide into a float texture, `T_<name>` header rows | `tables.ts` `packTables()`, `data/tables.json` |
| `common.glsl`: `param`, `last`, `scene`, `soft`, `gauss`, `glow`, `band`, `ramp`, `rr`, `cover`, `normalAt`, `shine`, `ink`, `roundCorner`, `grainAt`, `vapor` | `wgsl.ts` `COMMON` |
| `live.glsl`: `transmitted()`, `livePanel()`, `frameGlare()`, `liveFrame()` (main frame), `liveTile()`, `liveSquare()`, `lensPoint()`, `lensRay()`, `liveInlay()`, `headerRay()` | `wgsl.ts` `MATERIALS`, same names |
| `bevel.glsl`: `rimLight()`, `bevel()` (the fitted `Bevel` table: one row a pane) | same names |
| `glass.glsl`: `frame()`, `mainFrame()`, `frameRim()`, `frameCrown()`, `frameFacet()`, `frameLip()` | `shell()` and the four layers. The source's one window frame is the shell of a card here |
| `panels.glsl`: `plate()`, `plateRim()`, `plateLight()` and the four panes (composer, feed, side, lower) | `plate()`, kinds 0 to 3 |
| `controls.glsl`: `inset()` (the inset tile), the two composer pills | `insetTile()`; kinds 24, 25 |
| `small.glsl`: `inlay()`, `angular()` (54 modes), `gearLights()`, `gearGlass()` | same names; kinds 20 to 26 |
| `accents.glsl`: `acTop()` (the lights along the frame's lip, `crownStar()`, `cornerStar()`, `starRays()`), `lowerGlints()` (the sparks on its lower lip), `rightGlints()` (the glare in the tile's corner) | `shellGlints()`, `tileGlare()`; kinds 50, 51 |
| `overlay.glsl`: `sheetEdge()` | same name; kind 40 |
| `ui.css`: ink `#153e6a`, focus `#0876de` with the white halo, `.glass` (the CSS coating), `.hit::before` (hover and pressed), `button.primary` | `../styles/astra.css`. The `.glass` coating is used only as the marked fallback |
| `materials.json`, `highlights.json`: tables `Bevel`, `Panels`, `Gear`, `Dot`, `Down`, `Profile`, `Audience`, `Submit`, `AvatarA` to `C`, `Glare` to `Glare6`, `Polish`, `Polish2`, `Rays`, `Rays2` | `data/tables.json`, values untouched (3,992 numbers) |

`data/tables.json` is made from the source's three data files merged the way the source merges
them (`Object.assign({}, materials, highlights, frost)`: a later file's table replaces an earlier
one's, which matters for `Rays` and `Rays2`), keeping only the tables the live glass reads:

```
python3 - <<'EOF'
import json
base = '.local/ref/astra-3b61c4a/public/'
merged = {}
for name in ('materials.json', 'highlights.json', 'frost.json'): merged.update(json.load(open(base + name)))
keep = ['Bevel','Panels','Gear','Dot','Down','Profile','Audience','Submit','AvatarA','AvatarB','AvatarC',
        'Glare','Glare2','Glare3','Glare4','Glare5','Glare6','Polish','Polish2','Rays','Rays2']
json.dump({k: merged[k] for k in keep}, open('apps/tidewater-dolphin/src/arcade/ui/astra/data/tables.json', 'w'), separators=(',', ':'))
EOF
```

`test/arcade/ui/tables.ts` checks the file against the merged source value for value whenever
the source copy is on the machine.

## Astra Reference: what more was taken

The fourth glass style lays the whole interface out as the source page is laid out. For it the
port takes more of the same source, as directly as it can be taken:

| Source | Here |
|---|---|
| `glass.glsl`: `leftFrame()`, `navWall()`, `navCorners()`, `navRim()`, `navLip()`, `accountCorners()`, `accountLip()`; `live.glsl` `liveFrame()` (its nav and account branches); `common.glsl` `reflection()` | `wgsl.ts` `navFrame()`, `accountFrame()`: the navigation frame and the small frame under it; kinds 5, 6 |
| `pills.glsl`: `ppHome()`, `ppHomeContact()`, `ppHomeLip()`, `ppPost()`, `ppPostContact()`, `ppPostLip()`, `glares()`, `polish()`, `ppGlare()` (tables `Polish`, `Polish2`, `Glare2`, `Glare3`, `Glare5`, `Glare6`) | `ppHome()`, `ppPost()`: the blue lens over the chosen destination and the blue lens of the one action; kinds 30, 31 |
| `accents.glsl`: `acTop()` (its part over the navigation frame), `leftGlints()` | `navGlints()`, `accountGlints()`; kinds 52, 53 |
| `index.html`, `ui.js`, `controls.js`: the 1535 by 1024 artboard fitted in the window; `place()`, `button()` (a clear button placed absolutely), `glyph()` (an icon shown through a window onto one drawing of the artboard); where each pane, button and icon sits | `../reference/shell.ts`: the same construction at the same coordinates (`tables.ts` `SOURCE`) |
| `icons.svg` (the drawing its `assets/icons.png` is rendered from; SHA-256 `f3bf3e0bfc37bfcc…`) | `../reference/assets/icons.svg`, unchanged. Used for Today (its Home), The log (its Lists), the settings gear, the three dots, the chevron. Its bird is not used |
| `ui.css`: the type (15 px, Segoe UI then the system's), `.hit` and `.hit::before` (hover, focus, pressed, chosen), `.feed-panel button` and its pressed state, `.entry` type and the hairline between rows, `button.primary`, the focus ring, white type with a dark halo on clear glass (`#search input`); `composer.css`: `.composer-caption`, the ready Post button | `../reference/reference.css`, rule for rule, under `html[data-ba-glass='reference']` |

Adaptations made for Tidewater, and only these: the destinations have words beside their icons
(the source's are icons alone); four icons are drawn new in the weight of the source's (an
animal, an aircraft, sliders, a question mark) and Tidewater's mark stands where the source's bird
does; the main frame's header carries the page's name and the way back where the source has its
search field (the search field's glass is not ported); a blue lens of another width keeps its
round ends and stretches only its straight middle (`pillFit()`); an avatar lens is placed by its
row (the source's table carries each avatar's own place on its artboard). The source's water
drops on its frames are not ported.

Checked against the source with the same tool over four backdrops (run of 2026-12-20): the
chosen lens, the action lens and the navigation frame are within 2 levels of 255 at the worst
pixel; the account frame within 9, at its lower edge beside a wallpaper sparkle that is not ported
(mean difference 0.02 to 0.03). `gallery/compare.mjs` lays the source
page (its own words and controls showing) and Astra Reference side by side at the same window
size over the same picture.

## What was changed, and why

1. **GLSL to WGSL.** Tidewater's engine is its own WebGPU renderer. The shader text is rewritten
   in WGSL line for line; arithmetic, constants and order of operations are the source's.
2. **Artboard coordinates became offsets from each pane's own bounds.** The source places every
   glint, glare and gradient at a fixed pixel of its 1535 by 1024 artboard. Here each is named
   from the corner or edge of the pane it was fitted beside (`at(bounds, fraction, offset, …)`),
   so a pane of any size and place carries the same lights. Optical widths (how wide a glow, a
   lip, a bevel is) are kept in the source's units. One unit is one CSS pixel at 1280 by 720 and
   scales with the interface. A pane's centre and half-size (used for the slight convexity of
   `transmitted()`) are its real ones; the source had them rounded to whole pixels.
3. **The frame's three stretches of top-lip light.** The source cuts its lip at fixed distances
   from its crown star and corner star. A narrow shell cuts midway between neighbouring lights
   instead, so the corner star is not lost on a small card. At the source's size the cuts are the
   source's.
4. **A lens knows the shell beneath it.** The source removes the frame's glare from the ray of
   the gear that sits on the frame (`headerRay()`). Here that is done only for a lens whose region
   names a shell under it; a round button over open water has nothing to remove.
5. **Three glints in `frameRim()` are left out**: they lie deep inside the source's frame, where
   its live branch has already returned and never draws them.
6. **One multiplier for Enhanced.** `EDGE` scales how hard an edge bends its rays, in
   `transmitted()`, `liveSquare()` and `lensPoint()`. It is exactly 1 for Astra and for Enhanced at
   rest; a thin rim light (`more.w`) is likewise 0. Enhanced at rest is Astra pixel for pixel.
7. **The grain** the source adds over its whole artboard in its last stage is added only where
   there is glass. The bay beside the glass is exactly what the engine drew.
8. **Where the scene comes from.** The source samples a texture it uploads itself. Here the
   engine's finished frame is lent a texture on the engine's own device (`post.outputTexture`), and
   the glass is drawn to the canvas in the same animation frame: no CPU readback, no second render
   of the world, no texture shared across contexts, one renderer for every pane. Colour stays in
   display RGB end to end, as in the source.

## What was not ported

- The source's own furniture: its navigation and account frames, search field, avatars, the two
  water drops and the sparkles on its wallpaper. Tidewater has none of them.
- The source's scattered dew glints (`lowerGlints()`, six of eight) are drawn in the comparison
  with the source and left out of the game's cards, where they would lie under the words. The two
  on the shell's lower lip are kept.
- The social feed, the wallpaper, the comparison slider, any screenshot: nothing of the page's
  content is in the game. Words, navigation and actions are Tidewater's.

## Where it differs to the eye in the game

- A card's shell stands 10 units around the card's milky panel (the source's panels sit 14.8
  inside its frame at the sides, flush at the bottom).
- The one primary action uses the source's CSS `button.primary` (blue, white type) and not its
  pale glass pill, so it reads from across a room.
- The corner glare is on the first real tile of a surface, not on every tile.
- Astra is not darkened in the dark theme: the brief asked for no dark variants of the two new
  materials. Theme and style are separate choices and both are kept.

## The fallback

A page with no WebGPU device (the gallery in a browser without one) cannot draw this material. It
shows the source's CSS `.glass` coating instead, with a visible line saying it is a stand-in, and
`<html data-ba-glass-draw="fallback">`. The game itself always has the engine's device.

## How the port is checked against the source

`gallery/parity.mjs` serves the untouched source, hides its words, and gives the source and the
port the same backdrop at the same size and pixel density (1535 by 1024, one device pixel a
unit); the port draws the source's own panes at the source's coordinates. It reports each pane
apart from the scenery, and writes a picture of each (source, port, difference times 8).

Run of 2026-12-20, four backdrops (bright surf, dark water, coastline, underwater): every ported
pane, and everything inside the shell taken whole, is within 1 level of 255 at the worst pixel;
the mean difference is 0.00 to 0.06 levels. The four things not ported are left out of the
figures and shown in grey in the pictures.

```
cd apps/tidewater-dolphin && node src/arcade/ui/gallery/parity.mjs --out=<new folder> --bgs=surf,dark,coast,ruins
```
