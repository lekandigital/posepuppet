# 07 Glass: the approved design, in the game

The interface of the game is now the design approved in `tidewater-design`: its screens, its organization, its
buttons, its three glass controls, its state and its navigation. This file records where every part came from, what
it is connected to, and what is still missing. The earlier record, `07-glass.md`, describes the interface as it was
before; that interface is still in the tree and is shown with `?ui=legacy`.

## 1. Source

| | |
|---|---|
| Design repository | `/Users/lekan/Dev/tidewater-design` (private; `lekandigital/tidewater-design`). Read only: nothing in it was written or run. |
| Approved revision | `087e3e8fe290b0388b11f0c2c2d122ac7da27c4d` (local `main`, 39 commits ahead of its origin) |
| Tested application | `9521c0493d1d98da6d0ba4517bd58abbef05b7fd` |
| What differs between them | `PROGRESS.md`, `REVIEW.md`, `evidence/organization/checks.json`. The application source is identical. |
| Verified present | `src/main.tsx`; `evidence/organization/after/controls.png` and the other 28 after images; `evidence/lenses/motion.mp4`; the preview on `127.0.0.1:4707` answered 200 and was left running |
| Game base | `game/07-glass` at `34a8366` (nothing committed since: see the report for the working tree's identifier) |

## 2. What was traced, and its numbers

All of these are the prototype's own values. They are used directly: the stylesheets are copies, and the constants
in the TypeScript and the shader are the ones below.

**Type.** Root `16px/1.35 -apple-system, BlinkMacSystemFont, system-ui, sans-serif`, letter-spacing -0.006em; larger
text is a root of 20px. h1 1.875rem / 705; h2 1.47rem / 710; h3 1.125rem / 665; strong 655; small 0.9375rem. Headings
-0.022em. Button captions 15px / 600 `#102d4c` (the blue face 670 `#052442`, the Audience face 14px / 520).
Ink: title `#092343`, body `#0d2037`, muted `#354c60`, link `#084f85`, key `#183953`; at night `#f7fcff`, `#effaff`,
`#c0d6e6`, `#87e2ff`, `#d5eaff`.

**Layout.** `main` fills the page, centred, gap 26, padding at least 24 / 16. A panel pads 28 x 32 and has corners
of 22. Today 518 wide, This week 342, results 600, a centred page 460 (Settings 530, Paused 406), a list 455 and
its detail 355; Today's two panels stand `clamp(22px, 5vw, 110px)` apart. Controls: the row is at most 1630 wide,
reversed, spaced apart, padded `min(8vw, 131px)` and `min(5.4vw, 88px)`; Controls is 424 wide, the leap panel 366
and `min(9.6vh, 98px)` lower. A rule is 2 px (a hairline over a gleam), `--gap` is `clamp(14px, 2.15vh, 22px)`.
Breakpoints: widths 939, 1120, 600, 490, 470, 425, 410, 390, 380, 365; height 770 (and 530 with 939 for the
Moves / Setup tabs).

**Buttons.** 87 x 42 (Audience 135, round 42); a glass-tone button is 45 high and 46 when round. The menu is a
native dialog, 290 wide, corners 21, appearing in 0.13 s. Families, exactly as the final prototype settles them:
pearl Audience (Kick, Stand tall, Read, Next, the character picker); light Post blue (Swim, Dive, Sea trial,
Resume, Choose); pearl Back and the other glass-tone buttons (the source's More-topics lens on a panel: face 38 x 37;
its gear lens over open water: 46 x 45; a text button stretches the middle of the lens); green Done
(116, 218, 150), coral Finish (255, 132, 134), orange Replace copy (255, 157, 78), each as a tint of the Post face
(the pigment's difference from 133, 181, 250). The darkest composer blue is not used.

**Panel material** (`src/glass.ts`): the source's feed plate (kind 1) with its rim and light anchored by mapping
the panel into the source panel's own rectangle (397.83, 271.76, 696.08 x 729.73). Milk by style -0.1, 0.035, 0, 0
(Original, Astra, Enhanced, Reference); at night the light is (0.036, 0.107, 0.20) and the milk 0.82. Shadow
`0.29 * gauss(max(0, d), 11) * ramp(33, 24, d)` of the panel's shape moved down 6. Blur 2.95 in two passes; the
lenses' soft blur 1.65.

**Opaque faces** (`src/optics.ts`): each painted once into the button's own canvas, `(width + 24) x 66` at the
device scale, by the source's `frostedPill` / `inlay` over a fixed 24 x 6 light field.

**The stops selector** (Jhey's liquid toggle; `src/Liquid.tsx`, `liquid.css`): lens 76 x 41 over a 27 px groove on
a 44 px track, stops 36 in from each end; dots 5 px, 1.85 times under the lens. Settle 0.12 s after 0.18 s for a
tap or a key, 0.15 s at once after a drag, then 0.05 s before the hold ends; `--delta` at most 12; ease `power1.out`.
**The switch**: lens 34 x 28 on 60 x 22, stops 16 in; pressed shape over 0.6 s on the demo's `linear()` curve, scale
`1.1 + delta * 0.009` by `1.1 - delta * 0.006`.
**The tabs** (Pallav Agarwal's liquid glass; `src/Hubs.tsx`): lens 46 high over a 36 px track (5 px above and
below), as wide as its label + 8; spring 170 / 20; glass 0.02 / 0.25 at rest and 0.042 / 0.65 held, eased 0.18 a
frame; a press that moved more than 4 px is a drag.
**The level** (`src/Rail.tsx`, `rail.css`): round lens 36 on a 10 px groove in a 44 px track; the groove is inset
27 at the left and 9 at the right and the lens inset is 18, so three quarters of the lens lie over the filled part
and at the maximum the groove is full with 9 px of lens beyond it. Lens optics: curvature 0.85, depth 8, glow
0.15, edge highlight 0.35, strength 0.02, chromatic aberration 0.25, blur 0.24; held: strength +0.022, aberration
+0.4, specular +0.35, eased 0.18 a frame; tilt `tanh(dx / 6)` eased 0.27 and let go after 46 ms.
Reduced motion: the lens goes straight to its stop and nothing is held; the resting look is the same.

**The leap graph** (`src/Graph.tsx`): a 306 x 193 box with the waterline at 92; Catmull-Rom through fourteen
heights 150 ms apart; scale `min(58, 83 / max, 67 / -min)`; the guide dashed 6 / 8 at 3.5, the leap solid `#20eeff`
at 4.2 over a fading fill; the guide is 0, -0.02, -0.16, -0.49, -0.91, -1.12, -1.06, -0.74, -0.19, 0.47, 1.03, 1.29,
1.37, 1.39 metres. Meters: 12 px, a white mark at 68%.

**State and navigation** (`src/main.tsx`): a stack of routes, each with its view state, its scroll and the label of
the control that had the focus; a new page starts at its title; Esc goes back (Paused resumes, results go home);
Finish replaces the stack with Paused; home clears it.

## 3. Where each part is

| Prototype | Game (`src/arcade/ui/approved/`) | How |
|---|---|---|
| `main.tsx` (state, navigation, focus) | `app.ts` | port; state comes from `Providers`, nothing stored by the interface but its own few preferences |
| `model.ts` | `model.ts` | the types and the guide; the samples (roster, story, minutes, the week of 41) are not here |
| `Today.tsx` | `pages/today.ts` | Today, This week, the results |
| `Screens.tsx` | `pages/screens.ts`, `play.ts` | Paused, Finish, Breach, Help; the play display |
| `Settings.tsx` | `pages/settings.ts` | Settings (Look, Bay, Sound, Data), How you play, Flight setup |
| `Controls.tsx`, `Graph.tsx` | `pages/controls.ts`, `leap.ts`, `marks.ts` | Controls, the leap panel, Stand tall, Sea trial |
| `Library.tsx` | `pages/library.ts` | Bodies & craft, The log |
| `Action.tsx` | `kit.ts` | the buttons, the menu, the icons' use |
| `optics.ts` | `optics.ts` | the painted faces (raw WebGL2; the shader text is the prototype's) |
| `Liquid.tsx`, `Hubs.tsx`, `Rail.tsx`, gsap | `controls/liquid.ts`, `hubs.ts`, `rail.ts`, `motion.ts` | ports; gsap's tween and Draggable are replaced by `motion.ts` with the same figures |
| `style.css`, `menus.css`, `action.css`, `glass-buttons.css`, `liquid.css`, `hubs.css`, `rail.css` | `styles/*.css` (verbatim, in `@scope (.apv)`), `styles/*.fit.css` (what is loaded), `styles/game.css` | `tools/scope-css.mjs` then `tools/fit-css.mjs`; see below |
| `glass.ts` (panels) | `astra/wgsl.ts` kind 7, `astra/regions.ts` | the game's compositor draws them from `[data-surface]` |
| `button-lenses.ts` / `.glsl` | `astra/wgsl.ts` kinds 27 and 28, `astra/regions.ts` | the game's compositor draws them from `[data-tone="glass"]` |
| lucide-react icons | `icons.ts` | the 24 used, generated with their licence |
| vendor (Astra shaders and tables, the liquid toggle, the liquid glass engine) | `vendor/` | copies, with `vendor/README.md` |

The stylesheets are the prototype's, not rewritten. `scope-css.mjs` wraps each in `@scope (.apv)` and checks that
every declaration is unchanged. `fit-css.mjs` then makes two mechanical changes, because here the page belongs to
the game: `rem` becomes `calc(n * var(--rem))` (16 px, 20 px with larger text), and every selector is anchored to
the scope root so that the game's generic rules for its layer do not outrank the design's. `game.css` holds only
what the design had no reason to say: where the page sits, Original Tidewater's own panel glass under the same
layout, the stand-ins where no compositor draws, and the game's generic key-cap and focus rules kept out.

One interface, four glass styles. `[data-surface]` and `[data-tone="glass"]` are drawn by the compositor in Astra,
Enhanced and Astra Reference (Astra with the design's 0.035 of milk), and by Original Tidewater's own CSS panel and
pill in Original, which stays CSS glass by definition. The saved style, its name and `?glass=` are unchanged.
Nothing is drawn twice: the compositor's older rules skip everything inside `.apv`, and the earlier corner of the
play display stands down.

## 4. What it is connected to

Every value a page shows comes through `Providers` (`approved/model.ts`), filled in `ui/module.ts`:

| Shown | From |
|---|---|
| characters, who the player is, becoming one | the craft registry and the fleet (`bodyChoices`, `fleet.board` / `leave`), only when an outing is launched |
| length, liveliness | `progress.data.settings.length` / `mood` (what 02's director reads), through `settings:change` |
| conditions | the world's hour; 02's words for the day where 02 is in the build |
| This week | `progress.thisWeek()` and `tideWeeks()`; 02's tide where present |
| the log, places | 02's log view where present; otherwise the places registry and what `progress` has found |
| starting | `director.begin()` where 02 is in the build (`beginCurrent`); otherwise the bay is simply played |
| finishing | `arcade.finish()` (`core/module.ts`; wrapped by 02 where it is in the build), which shows the game's `ending` card; the results page is drawn from that card's data |
| pause | the card slot's `pauses` (the kernel holds the game); the outing's clock is `session.playSec` |
| the leap | the swim simulation's own state, read once a frame (`leap.ts`); 01's ring for the tier where present |
| assist | the swim simulation's `assist`, through `src.setAssist` |
| Stand tall | the body layer's `recalibrate()`, with its own `standing` progress |
| Sea trial | 01's `verb.recalibrate()` where 01 is in the build |
| every setting | `logic/gear.ts`: each owner's setting in the place its owner keeps it, changed through its owner's hook |
| the narrator | `arcade.audio.narrators()` and the live `sound` section (below) |
| Kick and Dive on the screen | the keyboard's own path (`keydown` / `keyup` on the window) |

Separate states, as the design keeps them: the outing under way (`active`: set only by launching and finishing);
the next outing's plan (the game's length and mood, and `ui.planBody`); the character looked at in Bodies & craft
(the list's row); the character whose controls are read (`topic`); preferences, which apply at once; the saved copy
of them (`ui.copy`, written only by Save a copy); the outing just completed; the two answers.

**Space.** With a menu open and nothing focused, Space reached the game (`ui/cards.ts` returned before stopping
it). It is now stopped there; a key pressed on a control of the interface still goes to that control.

**The narrator.** A `Narrator` choice sits between `voiceOn` and `voice` in `logic/gear.ts`, drawn with the design's
stops selector. It is listed only while narration is on and 06 reports two or more whole sets, in the order
Tidewater, Original (George), Naturalist. Reading it writes nothing: a save with no narrator, or with one this build
cannot speak with at the moment, shows Tidewater and keeps what it holds. `narrator` is not in `SOUND_DEFAULTS`
(which are filled into an existing save when it is read). Choosing writes `sound.narrator` and calls the section's
changed hook. The open page follows a list that arrives late without losing its focus or scroll. Without 06 the row
is absent and the page works.

## 5. What was not brought over

The prototype's bay, its dolphin, its simulated camera and activity, its silent audio, its sample roster, story,
minutes and week, its timers, its tutorial text, its `/snapshot` storage, its button chooser and its master board.
The design's pictured leap (its samples, and 79, 55 and 86 per cent against 68) exists only in the gallery's
fixtures (`ui/gallery/approved.ts`, `?attempt=example`), for laying a picture beside the design's.

## 6. Missing providers and unresolved contracts

- **02 The Current is not merged on this branch.** There is no director here: nothing ends an outing when its time
  is up, liveliness shapes nothing, and Open bay is not listed. With 02 in the build `director.begin()` is called on
  launch and its ending card is drawn as the results (its `beats`, `finished`, `sealegs.choice`). The contracts read
  from `game/02-current` (`64e189a`, `director/module.ts`) are `arcade.director.begin()`, `again`, `plan`, `outing`
  (`phase`, `aside`), the `ending` card, and `arcade.finish()`, which 02 wraps so that an outing under way ends by
  its own `finishNow()`; finishing here calls `arcade.finish()` in both cases. Timed completion "straight to
  results" is 02's ending card arriving by itself: the page handles that (it takes the outing under way as the one
  completed), but with no director on this branch it was not exercised here.
- **01 The Verb is not merged on this branch.** The design's dolphin wording (tap Space, hold C, let go to burst;
  Ripple, Swell, Surge; the sea trial) is 01's. Without it the dolphin is Tidewater's own (Space, W, S), there is
  no tier and no sea trial. The interface says the keys of the build in hand (`Providers.verb()`), the Dive button
  holds W, and the Sea trial page says it is not in this build.
- **Leap telemetry.** No owner publishes a leap's path; 01's Breach keeps only the top of each jump. The interface
  therefore records the path itself from the simulation's public state (height above the mean waterline, 60 times a
  second, cut to the 1.95 s ending at the top). If 01 later publishes its own trace, `Providers.leap()` is the one
  place to change. A leap with less than 1.95 s of record behind it, a first use, another character: the guide
  alone, with "First dive?" or "No path recorded."
- **Minutes for each day** are not kept (`core/Progress` keeps the week's total and which days were active). The
  log's small chart therefore marks active days with one bar height and says so in its label.
- **Night in the bay.** The design's switch changed its sample bay. In the game the hour is the world's, and no
  owner offers it as a setting; the row is left out and nothing is claimed.
- **Help for another character.** The help slot holds the lines of the character in hand only. Controls for another
  character shows the design's three moves for its kind, not that owner's own lines.
- **A press on the screen** has no input path of its own in the game: Kick and Dive press the keyboard's keys.
- **The menu's close button.** A native dialog lies above every canvas, so its lens cannot be the compositor's live
  one; it is a pale disc of the menu's own material. The prototype copied its lens into the dialog from its own
  WebGL canvas.
- **06 + 07 together.** The Narrator row is tested against 06's contract as read from `game/06-sound` (`afd408a`)
  and on the fixture page with three sets. A trial tree with both branches was not built: see the report.

## 7. Looking at it

- The game: `npm run dev` in `apps/tidewater-dolphin`, then `/?noCamera&noSave&today=1&glass=reference` (or
  `astra`, `enhanced`, `original`). `?ui=legacy` shows the earlier interface.
- Without the engine, on fixtures: `/src/arcade/ui/gallery/approved.html?page=today&glass=reference` (pages and
  options are listed at the top of `ui/gallery/approved.ts`).
- Pictures: `ui/checks/approved.mjs` (the real game, the design's 29 screens) and `ui/gallery/approved-shots.mjs`
  (fixtures). Checks: `ui/checks/approved-game.mjs` (the session example and the rest, in the real game);
  `test/arcade/ui/leap.ts`, `test/arcade/ui/narrator.ts`.
