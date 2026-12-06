# Tidewater arcade layer: the contract

Written by prompt 00 Keel (Claude Fable 5.2) on 2026-12-06, at tag `game-keel-v1`.

This document and the code are the authority for everyone building the Tidewater game. The package's
`SHARED_CONTRACT.md` (copied to `design/SHARED_CONTRACT.md`) is the record of intent; where the two
differ, follow this one. Section 12 lists every difference.

If you read nothing else, read sections 1, 2 and 4.

## 1. Start here

```
# from the Keel checkout (or any game worktree): make your own
cd /Users/lekan/Dev/tidewater-game/00-keel
tools/arcade/new-worktree.sh 01 verb        # branch game/01-verb, worktree ../01-verb, port 5201; costs about 3 MB
cd ../01-verb

tools/arcade/dev-server.sh &                # http://127.0.0.1:5201 (5200 + your number)
tools/arcade/check.sh                       # every check that needs no GPU: about 15 s
tools/arcade/check.sh --play                # then the five body policies against your dev server
TIDEWATER_URL=http://127.0.0.1:5201 node tools/playtest/play.mjs tidewater --policy=tw-tour --inject [--capture]
node tools/arcade/shot.mjs --out=/tmp/x.jpg --url=http://127.0.0.1:5201 --cam=30,3.2,24,0,-6   # one still
tools/arcade/bundle.sh                      # after every milestone: back up your branch
```

Then read `/Users/lekan/Dev/tidewater-game/COORDINATION/README.md`, and `REQUESTS.md` and
`DECISIONS.md` there.

The game is `apps/tidewater-dolphin`. Tidewater is a custom WebGPU engine, not three.js. The arcade
layer is everything under `apps/tidewater-dolphin/src/arcade/`; with `?noArcade` none of it is
constructed and the page is the Checkpoint 10 app exactly.

## 2. Rules that bind everyone

These are Lekan's standing instructions. They are not negotiable inside a prompt.

1. `apps/tidewater-dolphin/vendor/tidewater/` is never edited. With `?noArcade` the page is the Checkpoint 10 app exactly.
2. `apps/flight` (Tiny Skies) is not touched. Changes to `packages/body-input` and `packages/pose-runtime` are opt-in; with the options off, `node tools/playtest/tests/golden-signals.mjs` reports 23 of 23 identical.
3. The swim simulation's default behaviour and replay digest do not change. New behaviour comes through opt-in setters, as `setKickModel` does.
4. The player dolphin model is never changed or replaced.
5. Tidewater must still look like Tidewater. Compare against the build before your change from the same camera (section 9, "Stills that can be compared").
6. Real models, not procedural stand-ins, in the finished game. Do not polish a stand-in.
7. No real webcam in development. The harness, landmark tapes and `?bodyVideo=` only.
8. No push, merge to `main`, deploy, publish, outreach or spending without Lekan. The ElevenLabs key stays in `/Users/lekan/Dev/posepuppet/.env.local` and never appears in code, logs, assets or commits.
9. Servers bind to 127.0.0.1. No `git reset --hard`, `git clean -fd`, force-push, `pkill`, `killall`, or `|| true` to hide a failure. Stop only processes you started, by their id.
10. On the box the only writable place is `~/tidewater-store/`, and only through `tools/arcade/store.sh`. CPU only, lowest priority, never its GPU, no agents, no sudo, no services.
11. No space models, no Rigs of Rods boats, no Wind Mirror work.
12. Honest numbers: active minutes, counts, metres, seconds. No calories, no heart rate from the camera, no health claims.
13. Shoulders (lean) is the default steering in every body. Options live in the gear sheet.
14. Light and dark for every interface surface. Safari must work.
15. Disk and memory limits on the Mac (section 8). Delete only what you generated.
16. Everything the game loads is a local file inside the worktree, committed to the repository.
17. Two game runs at a time on the machine; a performance measurement has the machine alone.

The repository's root `CLAUDE.md` and `.claude/rules/` describe older work and do not apply here.

## 3. Where things are, and who owns them

**Own** means you may create, change and delete. Anything not yours is read-only: file a request
(section 11). Paths are under `apps/tidewater-dolphin/` unless they start with `packages/`, `tools/` or `docs/`.

| Area | Path | Owner |
|---|---|---|
| Kernel: bus, registries, clock, flags, interface slots, markers, sound seam, boarding rule, craft type | `src/arcade/kernel/` | 00 Keel, **frozen** |
| Entry and host wiring | `src/arcade/index.ts`, `src/arcade/modules.ts`, `src/arcade/world/{Fleet.js,preload.js,DockSite.js,kit.js,MarkerKit.js,module.ts}`, `src/DolphinApp.js`, `src/DolphinAppUI.js`, `src/main.ts`, `vite.config.js` | 00 Keel, **frozen** |
| Body layer, calibration, framing, the burst signal | `src/arcade/body/`; `packages/body-input/src/legs.ts` (new) | 01 The Verb |
| The verb, Breach, the breach camera | `src/arcade/verb/` (new); `src/arcade/play/Breach.ts`, `play/breach.module.ts`; opt-in additions to `src/dolphin/sim.ts`, `src/input/swimControls.ts`, `src/dolphin/cameraRig.ts` | 01 The Verb |
| Verb events | `src/arcade/events/verb/` (new) | 01 The Verb |
| Director, outing, the current, Luma | `src/arcade/director/` (new) | 02 The Current |
| Session, progress, the ending | `src/arcade/core/` (`Session.ts`, `Progress.ts`, `module.ts`); `src/arcade/progress/` (new) | 02 The Current |
| Passages and pace events | `src/arcade/play/Passages.ts`, `play/passages.module.ts`; `src/arcade/events/current/` (new) | 02 The Current |
| Rowing | `src/arcade/craft/row/`; `packages/body-input/src/stroke.ts` additions; `src/arcade/events/row/`; `public/models/arcade/row/` | 03 Oars |
| Seaplanes | `src/arcade/craft/seaplane/` (includes `EngineModel.js`); `src/arcade/events/seaplane/`; `public/models/arcade/{m33,s6b,mc72}.glb` | 04 Seaplanes |
| Bird | `src/arcade/craft/bird/`; `packages/body-input/src/flap.ts` (new); `src/arcade/events/bird/`; `public/models/arcade/bird/` | 05 Bird |
| Sound | `src/arcade/audio/` (new); `public/audio/arcade/` | 06 Sound |
| Interface: every DOM element and stylesheet | `src/arcade/ui/` | 07 Glass |
| The bay: places data, the field guide, additions, wildlife, traffic, time and weather, the markers' look | `src/arcade/world/bay/` (new); `src/arcade/play/Places.ts`, `play/places.module.ts`; `src/additions/`; `public/models/additions/` | 08 The Bay |
| Playtest harness | `tools/playtest/` except `policies/` | 09 Playtest Lab |
| Policies | `tools/playtest/policies/<prefix>-*.mjs`: `verb-`, `cur-`, `row-`, `fly-`, `bird-`, `ui-`, `bay-`. The `tw-*` ones are Keel's | each owner |
| Tests | `test/arcade/<area>/*.ts`: `kernel`, `verb`, `current`, `row`, `seaplane`, `bird`, `ui`, `bay`, `audio` | each owner for its area |
| Body-input shared files | `packages/body-input/src/{types,schema,pipeline,index}.ts` | 00 Keel declared the new blocks; **changes by request** (section 4.13) |
| Tools | `tools/arcade/` | 00 Keel, **frozen** |
| Records | `docs/arcade/<nn>-<name>.md`, one per prompt | each owner |
| Credits | `public/models/arcade/<area>/CREDITS.md`, `public/audio/arcade/CREDITS.md` | each owner |

Wave 3 prompts (12 to 15) get their ownership from First Light.

## 4. The seams: how to add something without editing a shared file

Everything below is reached through the kernel. In a module's `install(k, arcade)`, `k` is the
kernel and `arcade` is the `Arcade` (`src/arcade/index.ts`), which holds what everyone shares:
`arcade.app` (the host), `arcade.body`, `arcade.session`, `arcade.progress`, `arcade.fleet`,
`arcade.kernel`.

### 4.1 A module: how your code gets into the page

Put a file named `module.ts` in your own directory (or `<name>.module.ts` where a directory is
shared, as `play/` is). It is found automatically at build time (`src/arcade/modules.ts` uses
`import.meta.glob`). **Nobody edits a central list.**

```ts
// src/arcade/verb/module.ts
import { defineModule } from '../kernel';
import type { Arcade } from '../index';

export default defineModule({
  id: 'verb',
  order: 80,                      // lower registers and installs first; default 100
  register(k) { /* before the world is built: craft, event cards, pure data. No DOM, no app. */ },
  async preload(k, world, progress) { /* while it is built: add your objects to world.scene */ },
  install(k, a) {                 // once the arcade exists
    const arcade = a as Arcade;
    k.registry.systems.add({ id: 'verb', order: 45, update(f) { /* every frame */ } });
  },
});
```

Orders in use: `world` 5, `ui` 10, `core` 20, `craft/row` 30, `craft/seaplane` 40, `play/places` 50,
`play/passages` 60, `play/breach` 70. Systems: places 30, passages 40, Breach 50.

Unit tests run under Node, where `import.meta.glob` does not exist: tests never import a module
file or `modules.ts`. Keep logic you want to test in a file with no DOM and no engine imports.

### 4.2 The event bus

`k.bus` (`kernel/bus.ts`). Producers publish; they never call consumers. Sound, interface, progress
and the harness listen to the same events.

```ts
k.bus.emit('surge:tier', { tier: 2, direction: 'up' });
const off = k.bus.on('surge:tier', (d, e) => { /* d: payload; e: { type, seq, t, ms, data } */ });
k.bus.onAny((e) => { /* everything */ });
```

Every event carries `t` (seconds on the game's clock) and `ms` (`performance.now()` at publication:
measure how late your answer came against it). The last 256 are kept; `window.__ARCADE.state().bus`
shows the last 24.

The vocabulary is `ArcadeEvents` in `kernel/events.ts`. **To add an event from your own directory**,
merge into the interface and record the name in `COORDINATION/DECISIONS.md`:

```ts
declare module '../kernel/events' {
  interface ArcadeEvents { 'row:feather': { craft: string; clean: boolean } }
}
```

**Live at the tag** (published by code that exists today): `body:calibrated`, `body:lost`,
`body:found`, `craft:board`, `craft:leave`, `craft:refuse`, `craft:engine`, `craft:takeoff`,
`craft:alight`, `craft:mishap`, `craft:reset`, `stroke` (with `force` only), `row:catch`,
`place:arrive`, `place:first`, `passage:start`, `passage:end`, `passage:abandon`, `mode:change`,
and three Keel-era facts their owners will replace: `jump` (a leap measured at landing; 01 replaces
it with `air:apex` and `entry`), `breach:round` (01), `session:finish` (02 replaces it with
`outing:end`). Everything else in the file is declared so that producers and listeners can be
written against one shape before the producer exists. If you take over a Keel-era producer, say so
in `DECISIONS.md`.

### 4.3 A craft (a body the player boards)

```ts
k.registry.craft.add({
  id: 'kayak', kind: 'paddle', name: 'Kayak', chapter: 5, order: 12,
  berth: { x: 17, z: FLOAT.z - FLOAT.halfW - 0.6, psi: -Math.PI / 2, tie: 'boat' },
  create: (world) => new Kayak(world),          // may be async (load your model here)
});
```

The craft object implements `Craft` in `kernel/craft.ts`; the fleet (`world/Fleet.js`) builds it
behind the loading screen, floats it at its berth, and hands it input and camera when the player
boards. `RowingBoat.js` and `Seaplane.js` are the two worked examples and type-check against the
interface. What a craft is given each frame is `CraftContext` (keys, the body signal, landmarks,
terrain, colliders, spray, wind, the water under it, the bus).

The float's length is taken, bows west: S.6B x 16.5 to 25.5, scull 22.9 to 31.1 (shore side),
M.C.72 28 to 37, rowboat 39.7 to 43.3 (shore side), M.33 39.5 to 48.5. The west end (x 14 to 16) is
free; `PERCH` in `world/DockSite.js` is kept there for a bird. The float grows two cleats for each
registered berth and an outer mooring buoy for each aircraft. If your craft needs more float than
there is, ask (section 11).

Give your craft a `boardSpan` (half the length of hull that can be come alongside) and a
`boardRadius`; section 5 says why they matter.

`?crafts=scull,rowboat` limits the fleet. A craft's `chapter` is data for 02's log; nothing hides
a craft by chapter yet, and `?open` is reserved for 02 to mean "show everything".

### 4.4 A place

```ts
k.registry.places.add({ id: 'stack', name: 'The sea stack', text: 'A seabird colony.', x, y, z, radius: 14, chapter: 1 });
```

Arrival is detected by the kernel for everyone: it shows the arrival card, counts the place in the
session and progress, and publishes `place:arrive` and `place:first`. A place that moves gives
`follow: () => ({ x, y, z }) | null`. `k.registry.places` is also the detector (`byId`, `distance`,
`isInside`); a system is told each frame's arrivals and exact radius crossings in `f.places`.

### 4.5 An event inside an outing

```ts
k.registry.events.add({
  id: 'breach-line', body: 'dolphin', name: 'Breach line', effort: 'hard', seconds: [40, 75], usesLegs: true,
  needs: { depth: 8, room: 60 }, unit: 'm',
  begin(ctx) {}, update(dt) {}, number: () => metres, end: () => mark,   // 0 none … 3
});
```

The registry stores and validates cards (`EventCard` in `kernel/registry.ts`). 02 The Current's
director chooses, offers and schedules them; each owner implements its own, publishes
`event:tick` / `event:end`, and fills the `number` slot. The director does not exist at the tag.

### 4.6 Per-frame logic

```ts
k.registry.systems.add({
  id: 'verb', order: 45,
  update(f) { /* f: { dt, t, player: { kind, x, y, z, speed }, mode, paused, places } */ },
  drive(dt, paused) { /* BEFORE rendering: physics, anything that moves the camera */ },
  queueQueries() { /* before Tidewater's water query: set any query points you allocated */ },
});
```

`f.player.kind` is `swim`, `walk`, `boat`, or the craft's own (`row`, `fly`). `f.paused` is true
while a card that stops the game is open (the ending).

### 4.7 The interface: slots

No prompt other than 07 writes DOM or CSS. Say what to show by setting a slot on `k.hud`
(`kernel/hud.ts`) with plain data.

| Slot | Set with | For |
|---|---|---|
| `bar` | `set({ label, activeSec, activeNow })` | Who the player is, active time. The arcade sets it |
| `actions` | `set(key, { label, order, visible, pressed, onPress })` | A button on the bar (Places 10, Breach 20, Finish 90) |
| `ring` | `set({ beat, quality, tier, coil })` | The rhythm ring: add one to `beat` on every counted kick |
| `number` | `set(key, { style: 'big' or 'timer', label, value, unit, meter, cue, foot, footStrong, tone, marks, phase })` | The one number during an event (`big`), or a running time (`timer`). Keyed, so two can be up |
| `cue` | `set({ text, glyph })` | One line of instruction in world terms |
| `place` | `show({ name, text, first, found, total })` | An arrival card. The kernel shows these |
| `prompt` | `set({ key, text })` | "Raise both arms to board the scull". The fleet sets it; set `null` to clear your own |
| `gauges` | `set([[label, value], …])` | A craft's read-outs. The arcade fills it from `craft.readout()` |
| `toast` | `show({ text, ms })` | A small notice |
| `card` | `show({ kind, data, pauses, plain, actions, onAction, onDismiss })`, `close()` | Ending, log, calibration, welcome back. One at a time; `card.open` is its kind or `'none'` |
| `help` | `set(title, lines)`, `show(ms)` | What the body does in the current activity |

A card of a kind the renderer does not know is drawn from its `plain` part
(`{ kicker, title, sub, rows, lines }`), so any agent can show a card today. The field guide takes
pages from other owners: `arcade.guide.set('marks', () => ({ title, rows }))`.

**The default renderers** are `ui/hud.ts` and `ui/bodyUI.ts`, attached by `ui/module.ts`. They are
the interface as it was at `31a2e4e`, redrawn from the slots: what a player sees is unchanged.
`cue` and `ring` have a plain default that nothing fills yet. The default prompt and toast are
Tidewater's own pill and toast.

**07 Glass replaces a renderer** with `k.hud.<slot>.attach(renderer)` (the old one is disposed; the
new one is handed what the slot holds). To draw prompts itself, Glass attaches its own and sets
`arcade.promptInVendorPill = false`.

`window.__ARCADE.state().hud` is every slot as data: a playtest can check what the player was told.

### 4.8 Markers: things in the world to steer by

```ts
k.markers.set({ id: 'verb:line:3', kind: 'buoy', x, y: 0, z });
k.markers.set({ id: 'cur:gate', kind: 'gate', x, y: 0, z, psi, width: 8 });
k.markers.set({ id: 'cur:ribbon', kind: 'ribbon', x, y: 0, z, points: [{ x, z }, …], spacing: 4 });
k.markers.set({ id: 'verb:deep', kind: 'label', x, y, z, label: 'deep water', clamp: true });
k.markers.clearAll('verb:');
```

Kinds: `label` and `ghost` are drawn on the screen (07 owns their look); `buoy`, `pylon`, `gate`
(two pylons) and `ribbon` (slender wands with white heads) are in the world, from a pool built
behind the loading screen: 24 buoys, 24 pylons, 64 wands. Nothing is created in play. Start ids
with your area. `?markers=demo` places one of each off the float's west end. 08 may restyle the
world kinds by attaching its own renderer (`world/MarkerKit.js` is the default).

One thing to know: Tidewater shades everything within about 0.9 m of the waterline as wet and
dark, so a marker has to carry its colour higher than that.

### 4.9 Sound

No prompt other than 06 creates audio nodes or adds audio files. 06 attaches a driver:

```ts
k.sound.attach({ onEvent(e) { /* every bus event, as published */ }, update(dt, listener) {}, setMuted(m) {} });
```

Silent by default. `attach` returns false and does nothing under `?noAudio`. `?soundLog` prints
each event the seam hears and how late it arrived. If you need a sound that no event implies, ask
for the event (section 11); do not play a sound yourself.

### 4.10 State for the harness, policies, the date and flags

```ts
k.registry.state.add('verb', () => ({ surge, tier, coil, chain }));     // keep it small: read 30 times a second
```

`window.__ARCADE.state()` is every block; `state(['verb', 'bus'])` only those. A policy names the
extra blocks it wants and the URL flags it needs; **nobody edits `tools/playtest/games/tidewater.mjs`**:

```js
// tools/playtest/policies/verb-first-breach.mjs
export default {
  name: 'verb-first-breach', describe: '…', seconds: 120,
  flags: 'date=2026-12-25&assist=full',          // the game's URL query
  state: ['verb', 'bus', 'hud'],                 // arrive as s.arcade.verb, s.arcade.bus, s.arcade.hud
  policy(s, t, mem, goal) { … return { tag, pose: { leanX, leanY, crouch, armsUp }, kick: { hz, amp }, note, done }; },
  score({ mem, samples }) { return { …, verdict: 'PASS: …' }; },
};
```

Always sampled: `session`, `breach`, `passage`, `card`, `mark`, `craft`, `near`, `mode`, `berths`.
Also registered at the tag: `body`, `week`, `tideWeeks`, `events`, `prompt`, `fleet`, `bus`,
`clock`, `flags`, `hud`, `markers`. On the command line: `--flags=…`, `--date=YYYY-MM-DD`,
`--capture`, `--measure`. `tw-keel-seams.mjs` is a working example of all of it.

### 4.11 Flags

A flag is data in `<name>.flags.ts` in your directory (no imports):

```ts
import type { FlagDef } from '../kernel/flags';
const flags: FlagDef[] = [{ name: 'verbDebug', kind: 'switch', owner: '01-verb', describe: 'Draw the surge and coil numbers on screen.' }];
export default flags;
```

Read it with `k.flags.has('verbDebug')`, `k.flags.get('mood')`, `k.flags.number('seed', 0)`. Then
`cd apps/tidewater-dolphin && npx tsx ../../tools/arcade/gen-flags.mjs` regenerates
`docs/arcade/FLAGS.md`; `check.sh` fails if it is stale. Already defined and waiting for their
owners to read them: `open`, `persona`, `assist`, `framing`, `mood`, `length`.

### 4.12 Progress, and the clock

```ts
const s = arcade.progress.section('row', { crossings: 0, bestRunM: 0 });   // your corner of the document
s.data.crossings++; s.save();
```

02 owns the schema (`core/Progress.ts`, still version 1 at the tag: the move to version 2 is 02's).
Everyone else uses `section()`. `?noSave` keeps a run from reading or writing.

Nothing reads `Date` or `Math.random` for a game decision. Ask `k.clock` (`kernel/clock.ts`):
`now()`, `dayKey()`, `weekKey()`, `seed()` (the same for everyone on a local date), and
`stream('route')` (a seeded random stream per purpose, the same numbers every time it is asked for
on that day). `?date=YYYY-MM-DD`, `k.clock.set()` and `k.clock.advance(days)` move it; the weekly
tide follows it.

### 4.13 Body signal blocks

Declared in `packages/body-input/src/types.ts` and its schema guard, all optional, none filled yet:
`legs` (`crouchRate`, `squatDepth`, `burst`, `hops`) for 01; `swim.quality` for 01;
`stroke.length`, `stroke.hinge`, `stroke.quality` for 03; `flap` (`active`, `count`, `rate`, `span`,
`symmetry`, `tuck`, `quality`) for 05. A signal without them validates and serializes byte for byte
as before (23 of 23 golden streams).

`pipeline.ts` was not changed (the prompt asked for types only). To fill a block, the owner adds its
detector file (`legs.ts`, `flap.ts`) and a few lines in `pipeline.ts` that run it only when a profile
switches it on. That edit to a frozen file goes on your own branch as a **separate, clearly
labelled commit**, with an entry in `DECISIONS.md`; First Light merges the three.

### 4.14 Tests

`test/arcade/<area>/<file>.ts`, each a standalone script:

```ts
import { ok, done } from '../_t';
ok('a half-depth kick is worth under 15% of a full one', share < 0.15, { share });
done();
```

`npx tsx test/arcade.ts` runs every file (201 checks in 12 files at the tag); `npx tsx test/arcade.ts verb`
only your area. The runner finds files; nobody edits it.

## 5. The boarding rule (do not "simplify" it back)

`kernel/boarding.ts`, 47 checks in `test/arcade/kernel/boarding.ts`.

- **Alongside first.** Every craft has a boarding line: `boardSpan` metres of hull either side of its boarding point. A player level with that line is alongside the craft, however wide the float between them; being off the end of a hull counts six times as far as being abeam of it. So where the player is along the float chooses the craft.
- **Facing second**, only between craft the player is not alongside.
- **Steady.** The craft on offer is kept until another is clearly better, and a little beyond its reach.
- **Reach** is as the crow flies to the hull: `boardRadius`, plus 2 m for a swimmer. Boats 10 m, seaplanes 7 m.
- **Both arms up boards the craft that was on offer when the arms began to rise** (less a reaction time), for as long as it is still close. A hold that completes with nothing to do waits. After it has been acted on, the arms must come down before it can fire again.
- **N** offers the next craft within reach. Enter boards what is on offer.

Why: the rowing boats lie behind the float in water the dolphin cannot enter (under 1.8 m is shore
to the swim simulation, and its current holds a swimmer three to five metres off the float's seaward
edge and carries them along it). A swimmer always comes in from the sea, where a seaplane's float is
nearer than any boat; and a swimmer covers three or four metres while raising their arms. The
nearest-point rule this replaced could not offer a boat at all.

## 6. What the player sees that is different from `31a2e4e`

1. Boarding, as above. The prompt adds "· N for the next craft" when more than one is within reach.
2. Stepping off by body needs the arms lowered and raised again after boarding (it never steps straight off).
3. A passage timer whose run ended by swimming back into its start is cleared (it used to stay up showing a stale time).

Nothing else. Stills of the float from the sea, the shore and the pier match `31a2e4e` to within
run-to-run noise (`docs/arcade/00-keel.md`).

## 7. Checks that must stay green

| Check | Command | At the tag |
|---|---|---|
| Types | `npx tsc --noEmit` in `apps/tidewater-dolphin` | pass |
| Unit, controls | `npx tsx test/unit.ts`, `test/controls.ts` | 101, 99 |
| Arcade, every area | `npx tsx test/arcade.ts` | 201 in 12 files |
| Golden signals | `node tools/playtest/tests/golden-signals.mjs` | 23 of 23 byte-identical |
| Kick v2 | `node tools/playtest/tests/kick-v2.mjs` | all pass lines met |
| Local assets only | `node tools/arcade/check-local-assets.mjs` | pass |
| Flag list current | `gen-flags.mjs --check` | 19 flags |
| Worktree output, no kept build | part of `check.sh` | under 300 MB, no `dist/` |
| Body policies | `check.sh --play` | `tw-tour` 4 of 4, `tw-breach`, `tw-row`, `tw-row-boat`, `tw-keel-seams` PASS |

`tools/arcade/check.sh` runs the first eight; `--play` adds the policies. `tw-fly` does not pass
(section 10).

## 8. Machines and storage

**The arrangement: Mac first, box second.** The Mac holds the whole working set and every run:
code, worktrees (copy-on-write clones), `node_modules` (linked), every runtime asset, harness
scratch, the latest bundle per branch, reports and contact sheets. The store on the box
(`box:~/tidewater-store/`, through `store.sh` only) is used where it is an advantage: a second copy
of every bundle, kept clips and run videos beyond a record folder's 25 MB, masters and candidates
that never ship, and CPU-only conversion of model packages that already live on the box. Nothing
the game loads ever comes from it. If the box cannot be reached, every `store.sh` command says so
and exits 3; none of the game's checks needs it.

**Limits** (`tools/arcade/limits.env`; an environment variable of the same name overrides a line):

| | Value | Enforced by |
|---|---|---|
| Mac free disk to start a wave | 20 GiB | `store.sh preflight` |
| Below 12 GiB free | no captured runs | `play.mjs --capture` refuses |
| Below 8 GiB free | no game runs at all; write to `LEKAN.md` | every harness launch refuses |
| A worktree's untracked output (`.local/`) | 300 MB | `check.sh` |
| No kept `dist/` | | `check.sh` (the dev server no longer leaves one) |
| A prompt's Context Dumps folder | 25 MB: reports, contact sheets, at most three clips of 3 MB | you |
| Store on the box | 15 GiB, and the box never below 12 GiB writable | `store.sh push` |
| Game runs at once | 2 | play slots |
| `box-run` | nice 19, idle I/O, 4 cores, no GPU, refused above load 16, 30 minute limit | `store.sh box-run` |

**Watch swap, not the worktrees.** On 2026-12-06 the Mac's free disk swung between 34 and 10 GiB
in one night with under 0.5 GiB of it from this work: swap reached 8 GB (each game run is about a
gigabyte of browser on a 16 GB machine) and macOS staged a system update. One game at a time when
memory is tight. If free disk falls, look at `sysctl vm.swapusage` first.

**Tools** (`tools/arcade/`):

- `store.sh status | preflight [wave|capture|run] [--local] | push <file|folder> <place> [--remove-local] | pull <path> <folder> | ls [place] | verify [place] | rm <path> --owner=<nn-name> | box-run [--owner=…] [--timeout=s] -- <cmd>`. Places: `bundles`, `evidence/<nn-name>`, `work/<nn-name>`, `assets/<nn-name>`, `builds`, `showreel`, `recordings`. Names take letters, digits, dot, dash, underscore. Every push is verified by SHA-256 at both ends and recorded in the store's `MANIFEST.tsv`. `--remove-local` deletes only generated output (under the game root, a temporary folder, or a `tidewater-*.bundle`) and never a file tracked by git.
- `bundle.sh`: an incremental bundle of your branch since the newest baseline tag, verified, the latest kept on the Mac in `~/.local/state/posepuppet/bundles/`, every one copied to the store.
- `new-worktree.sh <nn> <name> [--from=<tag>]`, `remove-worktree.sh <nn>-<name> [--delete-branch] [--discard-output]`, `dev-server.sh`.
- `check.sh [--play]`, `check-local-assets.mjs`, `gen-flags.mjs [--check]`, `shot.mjs`.
- `node tools/arcade/lib/locks.mjs status | run [--measure] -- <cmd> | hold play|measure|transfer`.

**Play slots.** Every browser the harness launches takes one of two slots in
`COORDINATION/locks/` and waits when both are held; a lock left by a dead process is cleared by the
next caller. If you run the game in a browser from a script of your own, launch it with
`launch()` from `tools/playtest/lib/browser.mjs`, or wrap the command:
`node tools/arcade/lib/locks.mjs run -- <your command>`.

**Measuring.** `play.mjs … --measure` waits until the machine is otherwise idle (no other game run,
no transfer) and cannot be combined with `--capture`. Every run's `run.json` and report record load,
free memory, swap in use and free disk at start and end, and `pressure`: `captured`, `shared`,
`load`, `memory`, `swapping`, `disk`. Empty means the timings can be used. Final performance
evidence is First Light's.

**Capture.** `--capture` records at 30 frames a second (2.6 MB a second while it runs; it was 5.1)
and always deletes its frames, however the run ends. Push kept videos to the store with
`--remove-local` and list them in an `EVIDENCE.md` in your record folder.

**Stills that can be compared.** `shot.mjs --bench` uses Tidewater's seeded `?bench` mode and steps
the frames itself, so two builds can be compared pixel for pixel
(`ffmpeg -i a.png -i b.png -lavfi ssim -f null -`; the same build against itself scores 0.9998).
What a module adds in `preload` is built on a random generator of its own in that mode, so a shot
with your additions differs from one without them only by the additions.

## 9. Assets

Binary glTF with embedded buffers; no Draco, no meshopt, no sparse accessors, no morph targets.
Rigid models with named pivots go through `craft/seaplane/EngineModel.js` (04 owns it; read it, and
ask before changing it); skinned models through the vendored `engine/render/Skinning.js` (see
`src/dolphin/DolphinSkinnedModel.js`). Characters are on the Mac at
`/Users/lekan/Dev/bodyarcade-threejs/local/rig-library/lab/<id>/`; vehicles and animals on the box
at `~/model-lab-handoff/dist/{vehicles,animals}/<slug>/`, read in place. Convert there with
`store.sh box-run`, or pull the one package; bring back only the finished file. Record source,
author, licence and what you changed in your area's `CREDITS.md`, with triangle count and file size
(aim for 5 MB or less). Metres, with the reference you used.

## 10. Known limits handed on

| What | To | What was found |
|---|---|---|
| The dolphin's chase camera passes through moored hulls and under the float | 01 The Verb | `docs/arcade/00-keel.md`, "The chase camera". The camera already has `app.dolphin.camCollision.addBox(cx, cz, hx, hz, rotY, yMin, yMax)`; the craft have no colliders. Not done here because the boxes are static and the dolphin swims under the float |
| `tw-fly` fails | 04 Seaplanes | Boards the M.33 by body in 1.5 s, then never leaves the float. See `00-keel.md`, "Milestone 7" |
| A craft's own chase camera (`Fleet.chase`) is not kept out of the float, the pier or other craft | 03, 04 | It only stays above the sea and the ground |
| The rowboat lies level with the M.33's bow, behind the float | 03, 04, 08 | From the sea the rowboat's stretch (x 39.7 to 43.3) is under the M.33's nose. It boards correctly by position; it is not obvious to a person. A layout question for a person to judge |
| No person has boarded anything | Lekan's pass | Every result is from the synthetic player |
| Progress is still version 1; no export or import | 02 | `progress.section()` is in place |
| `chapter` on craft and places is data only | 02 | Nothing is hidden by chapter |

## 11. What is frozen, and how to ask

Frozen after `game-keel-v1`: `src/arcade/kernel/`, the host wiring in section 3, `tools/arcade/`,
and `packages/body-input/src/{types,schema,pipeline,index}.ts`.

Write a request in `COORDINATION/REQUESTS.md` and **do not wait**: build against the contract, stub
what you lack behind the seam it will arrive through, note the stub. If a small kernel change blocks
you, make it on your own branch in a separate, clearly labelled commit
(`kernel(request): …`), record it in `DECISIONS.md`, and First Light reconciles it.

## 12. Where this differs from the package's `SHARED_CONTRACT.md`

| The package said | What was built, and why |
|---|---|
| Registries for craft, events, places, markers, state | Those, plus **modules** (found automatically) and **systems** (per-frame logic). Without them every owner would have had to edit `index.ts` to get a frame |
| `registry.craft.add({ …, load(), create() })` | `create(world)` alone; it may be async and loads what it needs |
| Events may only be added in the kernel | Owners extend `ArcadeEvents` from their own directory by declaration merging |
| Slots: ring, number, cue, place, prompt, gauges, toast, card | Those, plus `bar`, `actions` and `help`, because today's interface has them. `number` and `actions` are keyed |
| Markers "gates, buoys, pylons, light ribbons and ghost buoys" | `label`, `ghost`, `buoy`, `pylon`, `gate`, `ribbon`. The default ribbon is a line of wands, not light: 02 draws its own current |
| Boarding: "the craft the player is facing and nearest to" | Alongside first, facing second (section 5). Nearest cannot work with this float |
| Progress key moves to version 2 | Left to 02, who owns the schema. `section()` exists on version 1 |
| `EngineModel.js` moves with the seaplanes | Done as written. It is the general rigid-model loader; 03 and 05 read it and ask 04 |
| New flags `open`, `date`, `persona`, `assist`, `framing`, `mood`, `length` | All defined. Only `date` does anything at the tag; plus `soundLog` and `markers` |
| `perch` in the berths | `PERCH` is exported by `world/DockSite.js` for 05; `state().berths` lists registered craft only |
| Worktrees as `cp -c` clones | Yes, one `cp -c` per folder. Node's own clone flag copies in full on macOS |
| Body signal: declare the blocks | Declared in types and the schema guard; `pipeline.ts` untouched (section 4.13) |

## 13. Done

A prompt is finished when: its deliverables exist; `check.sh` and its own tests pass; the golden
signals and the default simulation digest are unchanged; `?noArcade` is unchanged; it has been
played by at least three personas and looked at; its record in `docs/arcade/` and its Context Dumps
`PROGRESS.md` say what was built, what each level of evidence shows and what is left; its status
file, human-test lines and any requests are written; its work is committed and bundled; its kept
clips are in the store with an `EVIDENCE.md`; and its worktree holds no leftover frames, videos,
builds or staging copies.
