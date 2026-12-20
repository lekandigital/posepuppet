# 06 Sound: the record

Prompt 06 of the Tidewater package (version 3), by Claude Fable 5.2. Started 2026-12-09, cut off the same evening by a usage limit, resumed on 2026-12-20 on Lekan's instructions of that day, which take precedence over the brief where the two differ. Branch `game/06-sound` (from `game-keel-v1`). The research is its own record: `06-sound-research.md`.

**One fact governs everything here: nobody has heard any of it.** I cannot hear. What follows is built, counted and measured; whether it is good is Lekan's to say, and section 8 is the list for his ears.

## 1. What there is, in one screen

| | |
|---|---|
| The engine | `apps/tidewater-dolphin/src/arcade/audio/`: one driver behind the kernel's sound seam, in the audio context Tidewater's own soundscape already makes |
| The sounds | `public/audio/arcade/`: **195 sounds, 192 files, 10.7 MB**, Opus in Ogg at 48 kHz, with `manifest.json` and `CREDITS.md` written from the same records |
| What answers what | 60 event types answered; 43 silent on purpose, each with its reason; six of the craft's and the world's states read every frame |
| The page to listen on | `src/arcade/audio/listen/` (section 2) |
| Tests | `npx tsx test/arcade.ts audio`: **186 checks in 5 files** |
| Labels | 125 engine, propeller and animal sounds: **0 authentic, 0 related, 125 approximation**, each saying what it is |

## 2. How to hear it

```
cd /Users/lekan/Dev/tidewater-game/06-sound && tools/arcade/dev-server.sh        # the dev server, 127.0.0.1:5206
open http://127.0.0.1:5206/src/arcade/audio/listen/                              # the listening page: press "Start sound"
open http://127.0.0.1:5206/                                                      # the game on this branch (Keel's game, with sound)
```

The listening page plays everything **through the same driver the game uses**, fed by scripted sequences that publish the events and telemetry the game publishes, on time. It has: 19 sequences (a full breach; surface to depth and the temple; a power ten; for each aircraft a whole sortie from the cockpit and from outside, a fast pass by a still listener, and a slow sweep of the engine; the Pteranodon; its speculative voice; a butterfly's minute; an outing in three minutes); **A/B at matched level** (what ships against its runner-up, both at -20 LUFS: the narration in two voices, the Pteranodon's stroke and flare, each engine against a loop ElevenLabs generated); every sound with its kind, its source and a play button; the settings, each one working; a note field beside everything, kept in the browser. Light and dark.

On this branch alone the game has only what Keel had (the dolphin's old kick, both boats by Keel's rowing, Keel's seaplanes): the verb, the outing, 04's telemetry, 18's flight and 05's animals are on their own branches. The sound is written against those branches' published names and was run with them in a trial merge (section 6).

## 3. How it is built

```
src/arcade/audio/
  module.ts        the game adapter: attaches the driver to kernel.sound, gives it the world read-only, mirrors Tidewater's volume and mute
  adapter.ts       what is read of a craft, typed against the kernel's own contract (section 7, item 6)
  driver.ts        ArcadeAudio: every bus event to the parts; one frame() a frame; what is answered and what is silent, with reasons
  parts/           moves · music · seaplane · rowing · animals · underwater · progress · voice
  engine/model.ts  the engine sound model (pure arithmetic, tested): telemetry to what every loop should be doing
  engine/voice.ts  that model on loops: every loop locked to the telemetry's speed
  graph/core.ts    buses, the output gate, the safety, the bank (files by group), one-shots, loops
  graph/placed.ts  a source somewhere in the world: distance, the air's low-pass, pan, the pitch of things passing
  graph/onset.ts   when each sound really began (a worklet with a tap for every sound; only under ?soundProbe)
  acoustics.ts     the laws themselves, as plain functions
  mix.ts           every level, the order of what gives way to what, the settings, the tempo rule
  manifest.ts      what a sound's record is, and the labelling rules
  listen/          the listening page, the sequences, the offline renderer
  make/            the scripts that made every file, and the tools that measure a render
```

**One driver, one context, nothing twice.** The adapter attaches a single driver with `k.sound.attach` and starts it in `app.audio.ctx`, the context Tidewater's soundscape makes on the first click: one unlock, one clock. Tidewater's volume and mute (the M key) are mirrored every frame under the player's own levels. Under `?noAudio` nothing is constructed. While the page is hidden the way to the device is closed (no frames arrive to steer a loop); while a card has the game stopped the world's bus waits and the music does not.

**What Tidewater already plays is never played again.** Its soundscape has the splash at the dolphin's breach and re-entry, the two transitions when the camera crosses the surface, the low-pass on its own sounds under water, the reef's crackle, the humpback, surf, wind, birds. The arcade adds only what is missing at those moments: the *character* of an entry (a neat stitch, or a slap), bubbles going down, the weight of water with depth, the drowned temple. It does not duck Tidewater's soundscape and cannot change it.

**Sound is a consumer.** It reads `telemetry()`, `pose()` and `velocity()` of the craft in hand, the state blocks `bird`, `flight`, `flyCourse` and `current`, the place `temple`, and the camera. It writes nothing, moves nothing, and reads no name of a node or clip in any model.

**A fault in sound cannot stop the game.** The adapter's two entries (the frame and an event) are each caught: a fault is counted, said once on the console and shown in the `audio` state block (`faults`, `fault`); after half a second of nothing but faults the sound closes its output and stands down (`phase: 'failed'`). This was added after the first in-game sortie (section 7, item 6), when a fault of sound's own stopped the game's frame.

## 4. What each kind of sound is meant to do

`public/audio/arcade/CREDITS.md` lists every sound with its source and the sentence it was made to; the listening page shows the same. In short:

- **The verb** (a row of the feedback table each): a counted kick is a soft low drum (a weak one a dull tick); each surge tier a rising run of small bells, one note more per tier; the squat closes the world's top end *in the same call that hears `dive:start`* and a low press sounds; a full coil is a held fifth that stops at the stand; the burst is a rush that rises with its power; at the top of a leap the world and the music step back for a third of a second and one far bell sounds; a clean entry is a tight plunge with bubbles below, a flat one a slap; a skip is two quick bars and its landing 0.72 s on (01 publishes no landing).
- **Music**: eight bars at 130 beats a minute in seven layers equal to the sample. A bed with no beat; three layers that enter at ripple, swell and surge and thin over about three seconds as it decays; a pulse under an event; a line for the peak; a calmer bed for the way home; an ending that slopes down. The key never moves, so any layer can enter at any time and **the rhythmic layers are started on the player's own next kick**. The tempo is a simple multiple of the player's calibrated cadence inside 120 to 140 (65 kicks a minute gets 130; 72 gets 140, inviting 70). Rowing's rate and run drive the same layers. **Under an engine and in free flight the music is the bed alone.** It is original and synthesised (a composition in code, `make/music.py`), not generated by a music model.
- **The three aircraft**: section 5.
- **The aircraft on the water**: lapping at the mooring; wash with speed; slaps that quicken; on the step the wash thins to a hiss that *stays* until she lifts; **at `craft:takeoff` one last light skip and then all of it is gone inside a tenth of a second**; the touch by speed and hardness, a second lighter one after a hard arrival; a mishap is one heavy fall of water. Everything she makes is placed at her.
- **Wind**: the air over an open cockpit goes with about the square of airspeed and is what is left when the throttle closes.
- **Oars**: the catch, water working round the blade while it is wet, the release and its two puddles sliding astern, the hull's hiss by her speed, and the counted stroke's confirmation (about 0.4 s after the release for a body). The same for both boats: sound binds to the events, not to a boat.
- **The Pteranodon**: movement only. A heavy soft wing stroke, air over the wing by airspeed, the membrane filling in the flare, the vault, feet and folding wings. **No voice** unless the player switches the labelled guess on.
- **The butterfly**: the place, not the insect. Leaves and the day's insects among plants, wind alone on the lighthouse's rail, a gust as the loud thing. Its wings only within 0.6 m and at least 8 dB under the grass.
- **Under water**: the top closes and the world drops; a low layer comes in with depth; the temple has its own stillness within about forty metres; the dolphin's body meeting stone at the ruins (prompt 19's `deep:touch`) is one soft dull knock.
- **Places and progress**: one short phrase each in the music's key; the music gives way for it.
- **Narration**: six short lines about the world, phrased as invitations. Off unless the player turns it on; never to a player flying for its own sake.

**The order of what gives way** (`mix.ts`): a move's confirmation is never ducked or muffled; then the voice; then the body the player is (engine, oars, wings); then the world; then music. "Quieter" takes 8 dB off engines, 6 off music, 4 off wind and 5 off the take-off run's water and leaves confirmations alone.

## 5. The engines

An engine here is not a loop that gets louder. Each aircraft has four or six *families* of loops, each made at nine speeds a third apart (`make/engines.py`): **pull** (firing under load), **coast** (a closed throttle: ticking over, or turned by the propeller), **motor** (turning without firing: the starter, the run-down), **prop** (the propeller alone), and for the two racers **charge** (the supercharger); the M.C.72 also has **cross** (its two propellers' blades crossing). Every loop begins at crank angle zero and plays at (speed now / speed made at), so all of them turn at exactly the telemetry's speed and stay locked to each other; the two either side of the present speed are crossfaded with equal power. **Engine speed, propeller speed and load come from prompt 04's telemetry and nothing else** (`rev`, `power`, `load`; `engineRpm` and `rpm` are both `rev` times 04's own full-speed figures, which were read from `figures.ts` when the loops were made and are checked against it by a test).

- Open throttle against closed is decided by `power`, not the lever; level falls 15 dB from full speed to tick-over and 7 dB from full load to none; the exhaust's top opens with load and speed.
- **A steady engine eases**: after about six seconds of steady power it falls 5 dB over the next eighteen and its top closes a little; a throttle change brings it back.
- **The cockpit and the outside are two mixes** of the same engine, crossed over 0.3 s on `view`: in the cockpit the banks sit wide, the airframe carries a low band, the propeller is further down (except the M.33's, which is over the pilot's head); outside she is one placed source.
- **The M.C.72 is two engines**: every exhaust loop plays twice, the second a slowly wandering 0.25 to 0.9 % off, so the two beat.
- The start is 2.2 s (04's starter), the catch its own sound, the run-down the motor loops, and once she has stopped, hot metal ticking for sixteen seconds.
- Ghost aircraft on the pylon course are light placed engines (at most two) that pass with their pitch shift.

**All of it is synthesised from the mechanics and labelled approximation.** Section 7 of the research record says what would change that.

## 6. Evidence, each level kept apart

### 6.1 Mechanical checks (run by hand; `check.sh` is not used, because it removes its own log folder)

| Check | Result on `game/06-sound` | In a trial merge with 09, 01, 02, 03, 18 (with 04) and 05 |
|---|---|---|
| Types | pass | pass |
| `test/arcade.ts audio` | 186 checks in 5 files | the same, and there the figures check runs against 04's real `ENGINES` |
| `test/arcade.ts` (every area) | 390 in 17 files | **2,590 in 70 files** (at 181 of mine; since then 5 more) |
| Golden signals | 23 of 23 | 23 of 23 |
| Unit, controls, kick v2, local assets, flag list | pass (24 flags) | flag list regenerated: 56 |

What the 186 hold, in words: the distance, air, pan and passing laws give textbook numbers; the tempo rule; **every sound the code can ask for has a file and every file is asked for**; every file is Opus at 48 kHz, the size its record says, inside -34 to -17 LUFS, with its loop inside it and no step at its join; the seven music layers are 708,923 samples each (32 beats at 130); three planted false labels are each caught; the engine model through a whole sortie never moves a layer by more than a tenth in a frame; each event of the feedback table starts its sound **in the call that hears it** (0 ms of scheduling); no event starts a sound twice; boarding and leaving each body returns the graph to exactly what it was; narration and the Pteranodon's voice say nothing by default; and **a thirty-one-minute soak** (five laps of dolphin, outing, a sortie in each aircraft with ghosts, both boats, both animals; 1,745 events, 2,663 sounds) ends every lap with the same 26 nodes, no voice left running, at most 119 sources at once, and an aircraft's decoded sound released when she is left.

That soak runs on a counting stand-in for Web Audio in Node. It proves the code frees what it makes. It says nothing of what a browser does: 6.2 and 6.3 are for that.

### 6.2 Offline renders in real Chrome, measured (box, CPU only; 2026-12-20)

The sequences were rendered through the real driver into an `OfflineAudioContext` in headless Chrome 149 on the box (`make/render.mjs`), and the files measured (`make/measure.py`). Five rounds: the first four each found something (section 7). Round five, on `70bae02`:

| | Integrated LUFS | Loudest 3 s | Median 3 s | True peak dB | Samples clipped | Above the safety's knee |
|---|---|---|---|---|---|---|
| A full breach | -22.5 | -17.8 | -23.8 | -2.2 | 0 | 0.024 % |
| An outing in three minutes | -24.0 | -17.1 | -25.4 | -1.7 | 0 | 0.003 % |
| A power ten | -23.3 | -20.8 | -23.3 | -3.7 | 0 | 0.006 % |
| Sortie, M.33, cockpit / outside | -20.0 / -20.6 | -13.2 / -13.6 | -24.1 / -25.5 | -1.1 / -1.3 | 0 | under 0.01 % |
| Sortie, S.6B, cockpit / outside | -18.6 / -19.5 | -12.8 / -12.8 | -19.4 / -23.0 | -1.2 / -1.3 | 0 | 0.02 % |
| Sortie, M.C.72, cockpit / outside | -18.4 / -19.1 | -12.9 / -12.6 | -18.9 / -22.2 | -1.5 / -1.6 | 0 | 0.02 to 0.04 % |

- **Nothing clips, and the safety at the end of the graph is idle** (a straight line below half of full scale; under 0.05 % of samples ever reach its bend). The first round, before the mix was brought down, put a sortie at -13 LUFS with peaks at full scale: section 7.
- **Liveable:** the loudest stretch of a sortie is the take-off run (10 or 11 seconds within 1 dB of its loudest, of 104); full power in the air is 5 dB under that. A scripted sortie holds full power for only ten seconds, so the easing itself is shown by the model's test (5 dB after about half a minute), not by these files. **A ten-minute sortie from the game's own recorded telemetry has not been rendered** (6.3).
- **Confirmations stand clear:** in the breach a kick rises 10.4 dB (median) over the half second before it, a tier bell 10.5, the burst 11.4, an entry 14.3. In the outing under all layers of music a kick is 7.8 dB up (the least, a weak kick under a tier bell, is 2 dB *under*); with "Quieter" on, 12.8. A stroke's confirmation is 6.0 dB over the hull and a catch 8.7.
- **The water stops at unstick:** the band where wash and spray live (2 to 9 kHz) falls **5.1 to 7.6 dB within a tenth of a second of `craft:takeoff`** in all six sorties, and the trace shows wash 0.75 and spray 0.7 going to exactly 0 with no water sound until the touch, which brings the band back up 21 to 24 dB.
- **The propeller's line is where the mechanics put it:** through the powered sweep its second harmonic sits 1.4 to 2.3 cents (median) from `rpm / 60 x blades x 2`, 95 % of frames within 4.4 to 6.4 cents, and moves from frame to frame by at most 5 to 6 cents (S.6B, M.C.72; the M.33's has one stray frame). **The firing line** is 3.3 cents off at the median for the M.33, 16 for the S.6B and 26 for the M.C.72 (whose two engines are deliberately up to 16 cents apart) *in the frames where it stands 8 dB out of its surroundings*, which is 22 to 45 % of them; in the rest this method could not follow it, so "no jumps at the joins between layers" is shown for the propeller's line and by the model's lock, and only partly for the exhaust's.
- **A pass shifts by what its speed predicts:** M.33 at 304 km/h, predicted 1.324 coming and 0.803 going, heard within 0.10 % (median, 209 frames, all of them on the approach); M.C.72 within 0.15 % (its 2.09 is held at the bound of an octave); S.6B within 2.3 % on only 32 frames. She is 19 to 20 dB louder abeam (71 m) than 600 m out, and moves from 5 to 6.6 dB left-heavy coming to 2 to 4 dB right-heavy going.
- **The two views differ:** the cockpit carries 3 to 8.6 dB more between 160 and 630 Hz and is 9 to 10 dB wider between the ears than the outside mix of the same seconds.
- **Narration, switched on:** four of the six lines are spoken in the three-minute outing, at 1.0 s (start), 40.0 (the first offer), 90.1 (the peak) and 130.1 (home), never closer than 25 s. Switched off (the default): none.

Pictures (spectrogram over loudness, events marked, light and dark) of fourteen of the renders are in the run folder; I looked at the S.6B sortie from outside and the M.C.72's sweep. In the first the phases are plain (start, tick-over, the run's broadband water with the lines rising through it, **a step down in the broadband at take-off**, cruise, full power, the lines falling at the throttle cut, the touch, the run-down, ticks). In the second the lines rise and fall smoothly with no step where one loop hands to the next, and the low band shows slow dark stripes on the way down: the two propellers beating.

### 6.3 Automated play in the game (box, the AMD card)

The trial tree (06 with 09, 01, 02, 03, 18, 05) is served on the box and **the served build was checked against the source** (the same manifest hash; the branch's newest marker in the served driver). The first run (`verb-regular` with `--flags=soundProbe`: the engine runs silently in a harness run and publishes what it was told and did on the bus) was queued at 03:22 EST. The box's two play slots were shared by five sessions all morning. **See the end of this section for what had run when this record was last written.**

What these runs are for, and what none of the above shows: the lateness of a confirmation in a real browser against the 150 ms target, in three parts kept apart (*scheduled*: the event's publication to the call that starts the sound; *rendered*: to the first samples in the graph, from a worklet on the effects bus; *device*: the context's reported output delay, which is the browser's figure and is not measured); sources, nodes and page memory over a real ten-minute sortie and a thirty-minute soak; and a tape of real telemetry to render offline.

**Status at the last update of this record: no in-game run had been played yet.** PROGRESS.md in the run folder has the queue's state and the exact command.

### 6.4 Which browsers decode the files

Safari 26.5 on this Mac and Chrome 149 on the box each decoded **194 of 194** files (the 195th, `under.stone`, was added afterwards by the same script and encoder and is covered by the format test, not by these two runs) at 48 kHz with the manifest's lengths and loops inside them (`make/decode-check.mjs`). The choice of Opus in Ogg rests on a probe of 2026-12-09 in the same two browsers: WAV, FLAC, AAC, Opus in Ogg and Opus in WebM all decode sample for sample in both; MP3, Vorbis and Opus in CAF do not in Safari.

### 6.5 What was looked at, and what was listened to

Looked at by me: two of the fourteen pictures. **Listened to by anyone: nothing.** The narration's words were checked by a speech recogniser on the box's CPU (all twelve generated clips transcribe word for word), which shows the words are there and not that they are well said.

## 7. What measuring found (each of these was wrong, and is fixed)

1. **The mix was 6 to 8 dB too hot and clipped** (round 1: sorties at -13 to -16 LUFS, true peaks at full scale). The browser's compressor, used as a limiter, adds make-up gain of its own and lets peaks through. Replaced by a fixed soft curve that is a straight line below half scale; engines 6 dB down, wind 4 to 6.
2. **An aircraft's wind and water played at the listener, not at the aircraft** (round 2: a pass 600 m off was mostly wind, barely panned, hardly louder abeam). Everything she makes is now placed at her; only an open cockpit's wind is at the listener.
3. **The water's stop at unstick was a 1 dB change**, because the wash had already faded on the step; then 3 dB, because a sound of water falling from the floats, added to mark the instant, filled the gap. Now the planing hiss holds until she lifts and the instant is one last light skip and then nothing: 5 to 7.6 dB.
4. **The ear's easing never emptied after a throttle change**, so a take-off could arrive already eased down (found by the model's test).
5. A negative airspeed made the wind's level not-a-number; a world without a temple kept its temple sound; the counter of events nobody had told sound about broke once its list filled; the butterfly asked for an insects loop that was never made; "Quieter" left the loudest half minute of a sortie 1 dB down; a mark's bell stood 3 dB over the music's top layers (the music now gives way for it).
6. **Boarding any craft broke the game** (found by the first sortie played in the game, `tw-fly-a`, 2026-12-20 07:48 EST; the rowing run that followed failed the same way). The adapter handed `Craft.velocity(out)` a plain `{ x, y, z }`; every craft answers with `out.set(…)`, so the first frame aboard threw *inside the craft* (`out.set is not a function`), every frame, the rest of the frame was lost and the engine never started. The adapter had a loose craft type of its own, so the compiler said nothing; the tests fed the driver a world of their own, so they said nothing either. Now: the adapter is `adapter.ts`, typed against the kernel's `Craft`; a test reads a craft that answers the way the real ones do, and another reads every craft's `velocity()` in the tree for what it calls on `out`; and a fault of sound's own is caught (section 3). **Every commit of this branch before `3306739` has this fault.**
7. **The harness keeps only the plain fields of an event's payload over 700 characters**, so the first run's sound record came back empty (the probe's two events now carry one JSON string each); **the first onset probe listened on the shared effects bus**, so it took the next sound's start for a late one (two readings of 1.5 s) and could not time a burst or an entry under a bell still ringing, nor anything placed at an aircraft. It now taps each sound on an input of its own, and is itself checked in a real browser against 64 sounds whose onset is known (`make/onset-check.mjs`: all 64 measured, each to the sample).

## 8. What only a person can judge

Everything about how it sounds. The list, with what to listen for in each, is in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (06-sound, 2026-12-20). The three I would hear first: **whether the three aircraft can be told apart with eyes shut, and whether they sound like engines at all** (they are synthesised); **whether the instant of unstick is heard**; **whether the music is something to swim to for ten minutes**.

## 9. Known limits and unresolved

- **No in-game run had been measured when this was written** (6.3). So event-to-sound lateness in a real browser is known only as scheduling (0 ms in the code's own call) and not yet as rendered onset; node and memory growth are known only on the stand-in.
- **The arcade's sound and Tidewater's own soundscape in one context has not been run by a harness** (its runs say `?noAudio`; a request to 09 is open). The two could sum to more than either: mine alone never passes -1 dB true peak.
- **Every engine is an approximation.** Nobody who knows these engines has heard them.
- **Luma is silent**: no usable recording of a bottlenose dolphin; the generated ones were held back.
- **The firing line could be tracked in under half the frames** of a sweep (6.2).
- **The scripted sequences are my reading of each owner's telemetry**, not recordings of it; real tapes replace them once runs are played (`make/tape.mjs`).
- **Not built:** sounds for the float's moorings, the colony (08 is not started), `world:time` and `world:weather` (nobody publishes them), an offered sound for cockpit needles and covers (04 has not animated them), the murre (deferred), a phase lock of the music tighter than a few cents of lean toward the player's kicks.
- The tempo rule cannot give every cadence an exact whole number of beats: at 54 kicks a minute the music asks for 60.
- The Moanara world was not in the trial merge. The sound has no geography of its own except the place `temple`, which it reads by id.

## 10. ElevenLabs

The account is on the Free plan: 10,000 credits a month. Used on 2026-12-20, from the Mac, by `make/elevenlabs.py` (which reads the balance first, refuses a batch that would need more than there is, and cannot buy): 388 characters of speech (six lines in two voices) and 1,020 credits of effects (seven clips). In the game: the six lines in the voice "George". Not in the game: the other voice and five effects (runners-up on the listening page), and two dolphin sounds that were held back. Nothing was bought. The research record, section 6, has the terms as read on 2026-12-09 and what they mean for these six clips.

## 11. Making any sound again

Every file has the command that made it in its manifest record. On the box, from a copy of `src/arcade/audio/make/` and Tidewater's own audio folder:

```
python3 make/engines.py    --out=out --figures=<craft/seaplane/figures.ts>     # the three engines (reads 04's figures)
python3 make/tones.py      --out=out                                            # the verb's and progress's tones
python3 make/music.py      --out=out                                            # the eight music layers
python3 make/recordings.py --out=out --tidewater=<vendor audio> --bank=<soundBank.js>   # water, oars, wind, airframe, the animals' movement
python3 make/generated.py  --out=out --in=<what elevenlabs.py made> --ship=voice-george   # narration (and the speech check)
python3 make/manifest.py   --out=out --skip=under.clicks,under.whistle --skip-why='…'     # manifest.json and CREDITS.md
```

All are deterministic (fixed seeds) except what ElevenLabs returns. Masters (231 MB of WAV) are on the box in `~/tidewater-store/work/06-sound/r20/out/masters/`.

## 12. Where things are

| | |
|---|---|
| Run record, progress, evidence | `~/Downloads/Context Dumps/2026-12-20/Tidewater 06 Sound run - resumed (2026-12-20)/` (the first day's: `2026-12-09/Tidewater 06 Sound run (2026-12-09)/`, left as it was) |
| Renders, measurements, pictures | box `~/tidewater-store/work/06-sound/trial-20261220/` (`renders` to `renders-5`, `renders-5x`, `measure-2` to `-5`, `pictures-5`); copies of the pictures and round five's numbers in the run folder |
| The trial worktree | `/Users/lekan/Dev/tidewater-game/06-sound-trial-20261220` (detached; merges of 09, 01, 02, 03, 18, 05 into 06; nothing committed to any branch) |
| Runners-up | `src/arcade/audio/listen/candidates/` (not in Git) |
| Coordination | `COORDINATION/STATUS/06-sound.md`, `DECISIONS.md`, `REQUESTS.md`, `LEKAN.md`, `HUMAN_TEST_ADDITIONS.md`, all dated 2026-12-20 |
