# 06 Sound: the record

> **Current decision, 23 December 2026.** See [section 18](#18-david-the-supplied-voxcpm2-recordings--23-december-2026). David is the supplied VoxCPM2 recording set, enabled by default. The earlier reader, selection rules, approval and playback evidence below are historical. The new game captures and Prompt 10 handoff are in section 18.

> **25 December 2026.** [Section 19](#19-the-older-evidence-gaps-in-the-default-interface-and-both-worlds--25-december-2026) is the newest: the same sound, unchanged, checked in the default interface (Astra's frame) and in both worlds on a trial of First Light's candidate A; what was measured, what differs from 23 December, and what nobody has heard. Section 18 still governs every choice.

## 2026-12-23, morning · Approved, and the newest part of this record is section 17

**Lekan listened on 2026-12-23 and approved the sound design, the music, the narrator, the effects and the mix.** Section 17 is what came after: his three final decisions on narration; a save with the narration level at zero (the level goes back to 1 when the player switches narration on); the final review of the original requirements against the code and a seventh round of renders from the final code; one defect that review found and mended (the camera's movement round the player's aircraft bent the pitch of her own engine); and the handoffs for Prompt 10A, for 09 and for 10. No level, sound, asset, cue or event of the approved sound was changed.

## 2026-12-23, early · Section 16

What the queue of 2026-12-22 left, recovered and classified; the final combination of every branch with 07's approved interface, played; 18's flights recorded with the sound on and checked against their contact times; narration in 07's sheet; and one fault found and mended (a line could fade in after narration had been switched off and on again). The narrator and the mix are as section 15 has them.

## 2026-12-22, afternoon · One narrator (this is the state of the branch; the block below it is the morning's and is superseded)

Lekan's decision of 2026-12-22, about 14:43 EST: **one voice reads all of the narration, the player's only narration setting is on or off, and there is no other narrator in the build, not even as a fallback.** The narrator is the ElevenLabs Voice Library voice "David - Raspy and Soft" (`WdZjiN0nNcik2LBjOHiv`), six clips, `voice.david.<cue>`. The three sets the block below speaks of (`voxcpm2`, George, the Naturalist) are no longer in the build: they are archived under `src/arcade/audio/archive/narrators/` and nothing loads them. The build has **195 sounds, 192 files, 10.7 MB**. **Section 15** is the record of this: the voice and what was checked before it was used, how it is held that nothing else can speak, three changes to the mix with their measured reasons, what was played in the game, and the handoff for Prompt 10.

## 2026-12-22 · Tidewater is the default narrator

The local sound branch now contains **207 sounds, including three complete sets of six spoken lines**. The earlier sections below record the previous builds. The new narrator is **Tidewater** (`voxcpm2`). Narration remains off for a new player. Enabling it uses Tidewater when the saved ID is missing or unknown. Explicit choices of Original (George) or Naturalist (Lily) survive. George can cover a missing clip for one cue. The driver and listening page support all three. The player-facing picker belongs to 07 Glass.

- Listen on the sound page under **Narrators** or play **An outing with narration, all six lines, read by Tidewater**. In a combined trial use `?soundVoice&soundNarrator=voxcpm2` to hear it for one visit. Test actual saves without either override.
- The script is `src/arcade/audio/parts/voice.ts`. The six `voice.voxcpm2.<cue>` entries use `public/audio/arcade/voice/voxcpm2/<cue>.ogg`. They are prerecorded, mono 48 kHz Opus. Only the audio files and manifest are needed to play them.
- The source was VoxCPM2 Ultimate, rank 64, checkpoint 60, reference 02, CFG 1.5, 60 diffusion steps. The off-repo WAVs went through `src/arcade/audio/make/voxcpm2.py` with `--input`, `--out` and `--verification` in a staging bank, followed by `make/manifest.py` with the existing fragments and holds. Keep the selected 24-bit masters, take log, decoded speech verification and 320 kbps exports outside the public folder. Check the project voice's redistribution terms before a public release.
- The six decoded clips matched their lines in the independent Whisper pass. Chrome decoded all 207 sounds. A 186-second scripted Web Audio outing read all six with no fallback or clipping. The narration-off control read none. The audio suite passed 249 checks. Listen to the second flat entry around 126 seconds on speakers before signing off on that mix.

> **A note on the block above, by this record's author (Claude Fable 5.2, 06 Sound, 2026-12-22).** The block above and commit `abf4ba0` are another session's, not mine; they are left as they were written. I have not made, measured, listened to, tested or handed off the `voxcpm2` set, and nothing in sections 1 to 14 of this record vouches for it. Before touching it I traced the six clips: the voice project on the box (`~/Downloads/Audio Edits/VoxCPM2/`, its own README) trained its adapter on 54 minutes cut from `Long versions/01 Clean narration/01.mp3`, and that narration's transcripts are BBC natural-history documentary lines. It is a fine-tuned clone of the voice of the broadcaster named in Lekan's brief of 2026-12-20 (section 13), which I said then I would not make; verifying it, keeping it the default and handing it to the consolidated game are the same thing by another road, and I told Lekan so at once on 2026-12-22. Whether it stays is his decision. Two facts go with it: `abf4ba0` was pushed to a public repository, and the credits line that said neither narrator was made to sound like a person was replaced in that commit. What I did on 2026-12-22 (everything else his brief of that day asks) is section 14.

---

Prompt 06 of the Tidewater package (version 3), by Claude Fable 5.2. Started 2026-12-09, cut off the same evening by a usage limit, resumed on 2026-12-20 on Lekan's instructions of that day, which take precedence over the brief where the two differ. Branch `game/06-sound` (from `game-keel-v1`). The research is its own record: `06-sound-research.md`.

**One fact governs everything here: nobody has heard any of it.** I cannot hear. What follows is built, counted, measured and, since the morning of 2026-12-20, played in the game by the playtest lab's policies; whether it is good is Lekan's to say, and section 8 is the list for his ears.

**A second fact: twelve things were found wrong by measuring it and then by playing it** (section 7), **and the seven that mattered most were found only by playing it in the game** (items 6 to 12, and the butterfly's level in 6.3): no test and no scripted render had shown them. Every commit of this branch before `3306739` breaks the game when a craft is boarded with sound on.

## 1. What there is, in one screen

| | |
|---|---|
| The engine | `apps/tidewater-dolphin/src/arcade/audio/`: one driver behind the kernel's sound seam, in the audio context Tidewater's own soundscape already makes |
| The sounds | `public/audio/arcade/`: **201 sounds, 198 files, 10.8 MB**, Opus in Ogg at 48 kHz, with `manifest.json` and `CREDITS.md` written from the same records (195 until 2026-12-21, when the second narrator's six lines were added: section 13) |
| What answers what | 60 event types answered; 43 silent on purpose, each with its reason; six of the craft's and the world's states read every frame |
| The page to listen on | `src/arcade/audio/listen/` (section 2) |
| Tests | `npx tsx test/arcade.ts audio`: **243 checks in 7 files** (206 in 6 until the narrator's 37 were added) |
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
- **The aircraft on the water**: lapping at the mooring; wash with speed; slaps that quicken; on the step the wash thins to a hiss that *stays* until she lifts; **at `craft:takeoff` the wash and the spray are faded to nothing in 25 ms and one last light skip sounds for at most a fifth of a second**; the touch by speed and hardness, a second lighter one after a hard arrival; a mishap is one heavy fall of water. Everything she makes is placed at her. How loud the water is against the engine was set from a sortie played in the game (section 7, item 9).
- **Wind**: the air over an open cockpit goes with about the square of airspeed and is what is left when the throttle closes.
- **Oars**: the catch, water working round the blade while it is wet, the release and its two puddles sliding astern, the hull's hiss by her speed, and the counted stroke's confirmation (about 0.4 s after the release for a body). The same for both boats: sound binds to the events, not to a boat.
- **The Pteranodon**: movement only. A heavy soft wing stroke, air over the wing by airspeed, the membrane filling in the flare, the vault, feet and folding wings. **No voice** unless the player switches the labelled guess on.
- **The butterfly**: the place, not the insect. Leaves and the day's insects among plants, wind alone on the lighthouse's rail, a gust as the loud thing. Its wings only within 0.6 m and at least 8 dB under the grass.
- **Under water**: the top closes and the world drops; a low layer comes in with depth; the temple has its own stillness within about forty metres; the dolphin's body meeting stone at the ruins (prompt 19's `deep:touch`) is one soft dull knock.
- **Places and progress**: one short phrase each in the music's key; the music gives way for it.
- **Narration**: six short lines about the world, phrased as invitations. Off unless the player turns it on; never to a player flying for its own sake. Read by one of two narrators, the original (George) unless the player chooses the Naturalist: section 13.

**A confirmation is started at its body, not at the head of its file** (`mix.ts`, `startAt`; section 7, item 8). The manifest carries, for every sound played once, how long into its file it really begins (`rise`: the end of any silence, within 20 dB of its own peak, within 12 dB; measured by `make/manifest.py` of the file as it ships). Every sound skips a silent head. Anything that answers a move or marks a physical instant (the classes move, water, oars, engine, airframe, animal, world: 41 sounds) starts where its body is at most 60 ms away, with an 8 ms fade. What is a swell by nature keeps its attack: music, the phrases of progress, speech, a gust, the Pteranodon's guessed voice.

**The order of what gives way** (`mix.ts`): a move's confirmation is never ducked or muffled; then the voice; then the body the player is (engine, oars, wings); then the world; then music. "Quieter" takes 8 dB off engines, 6 off music, 4 off wind and 5 off the take-off run's water and leaves confirmations alone.

## 5. The engines

An engine here is not a loop that gets louder. Each aircraft has four or six *families* of loops, each made at nine speeds a third apart (`make/engines.py`): **pull** (firing under load), **coast** (a closed throttle: ticking over, or turned by the propeller), **motor** (turning without firing: the starter, the run-down), **prop** (the propeller alone), and for the two racers **charge** (the supercharger); the M.C.72 also has **cross** (its two propellers' blades crossing). Every loop begins at crank angle zero and plays at (speed now / speed made at), so all of them turn at exactly the telemetry's speed and stay locked to each other; the two either side of the present speed are crossfaded with equal power. **Engine speed, propeller speed and load come from prompt 04's telemetry and nothing else** (`rev`, `power`, `load`; `engineRpm` and `rpm` are both `rev` times 04's own full-speed figures, which were read from `figures.ts` when the loops were made and are checked against it by a test).

- Open throttle against closed is decided by `power`, not the lever; level falls 15 dB from full speed to tick-over and 7 dB from full load to none; the exhaust's top opens with load and speed.
- **A steady engine eases, in the air only**: after ten seconds of steady power in flight it falls up to 3 dB over the next thirty and its top closes a little (most at high power, almost nothing at a cruise setting); a throttle change brings it back. On the water it never eases: a take-off run is the engine's moment. (It was 5 dB over eighteen seconds anywhere, which had the engine 4.5 dB down at lift-off after a real 30 s run: section 7, item 9.)
- **The cockpit and the outside are two mixes** of the same engine, crossed over 0.3 s on `view`: in the cockpit the banks sit wide, the airframe carries a low band, the propeller is further down (except the M.33's, which is over the pilot's head); outside she is one placed source.
- **The aircraft in hand is heard at her own level wherever the chase camera is framed** (`OWN_CRAFT_HOLD_M`, 60 m): the game's camera sits 17 m behind her on the water, 30 to 37 m behind the M.33 in flight and up to 45 m behind the racers, and that is framing, not a place to listen from. Beyond 60 m, and for every other aircraft (the ghosts on the pylon course), distance is the law: 6 dB a doubling from 14 m, the air's low-pass, the pitch of things passing.
- **The M.C.72 is two engines**: every exhaust loop plays twice, the second a slowly wandering 0.25 to 0.9 % off, so the two beat.
- The start is 2.2 s (04's starter), the catch its own sound, the run-down the motor loops, and once she has stopped, hot metal ticking for sixteen seconds.
- Ghost aircraft on the pylon course are light placed engines (at most two) that pass with their pitch shift.

**All of it is synthesised from the mechanics and labelled approximation.** Section 7 of the research record says what would change that.

## 6. Evidence, each level kept apart

### 6.1 Mechanical checks (run by hand; `check.sh` is not used, because it removes its own log folder)

| Check | Result on `game/06-sound` | In a trial merge with 09, 01, 02, 03, 18 (with 04) and 05 |
|---|---|---|
| Types | pass | pass |
| `test/arcade.ts audio` | 243 checks in 7 files (206 in 6 before the second narrator) | the same, and there the figures check runs against 04's real `ENGINES` and the craft check reads four craft, not two |
| `test/arcade.ts` (every area) | 447 in 19 files (410 in 18 before the second narrator) | **2,652 in 72 files** (both run at `69ed277` and its merge) |
| Golden signals | 23 of 23 | 23 of 23 |
| Unit, controls, kick v2, local assets, flag list, every tool parses | pass (26 flags) | flag list regenerated: 58 |

What the 206 hold, in words: the distance, air, pan and passing laws give textbook numbers; the tempo rule; **every sound the code can ask for has a file and every file is asked for**; every file is Opus at 48 kHz, the size its record says, inside -34 to -17 LUFS, with its loop inside it and no step at its join; the seven music layers are 708,923 samples each (32 beats at 130); three planted false labels are each caught; the engine model through a whole sortie never moves a layer by more than a tenth in a frame; each event of the feedback table starts its sound **in the call that hears it** (0 ms of scheduling); no event starts a sound twice; boarding and leaving each body returns the graph to exactly what it was; narration and the Pteranodon's voice say nothing by default; and **a thirty-one-minute soak** (five laps of dolphin, outing, a sortie in each aircraft with ghosts, both boats, both animals; 1,745 events, 2,663 sounds) ends every lap with the same 26 nodes, no voice left running, at most 119 sources at once, and an aircraft's decoded sound released when she is left. Added on 2026-12-20 after the runs in the game (section 7, items 6 to 9): a craft that answers `velocity()` the way every real craft does is read without a throw, and every craft's `velocity()` in the tree uses only what the handed vector has; every sound played once carries its measured rise; **every confirmation's body comes within 60 ms of its start** (all 41, every slice); the burst is started 177 ms into its file; the aircraft in hand is at her own level at 17, 31 and 37 m while another aircraft there is 1.7, 6.9 and 8.4 dB down; full power on the water for 45 s does not ease at all; the arcade's master follows Tidewater's own volume taper and leaves 2.5 dB of room in the game; stepping off a running aircraft, as the game does it, lets the hot metal tick once; 2,525 timed sounds read in pieces are every one read, once, in order.

That soak runs on a counting stand-in for Web Audio in Node. It proves the code frees what it makes. It says nothing of what a browser does: 6.2 and 6.3 are for that.

### 6.2 Offline renders in real Chrome, measured (box, CPU only; 2026-12-20)

The sequences were rendered through the real driver into an `OfflineAudioContext` in headless Chrome 149 on the box (`make/render.mjs`), and the files measured (`make/measure.py`). Six rounds. The first four each found something (section 7, items 1 to 5); the fifth was clean; then the runs in the game changed the mix (items 8 and 9) and the sixth was made on the result, `8510b26`:

| Scripted sequence | Integrated LUFS | Loudest 3 s | Median 3 s | True peak dB | Samples clipped | Above the safety's knee |
|---|---|---|---|---|---|---|
| A full breach | -22.5 | -17.8 | -23.6 | -2.3 | 0 | 0.024 % |
| An outing in three minutes | -24.0 | -17.1 | -25.4 | -2.1 | 0 | 0.004 % |
| A power ten | -23.3 | -20.8 | -23.3 | -3.7 | 0 | 0.006 % |
| Surface to depth and the temple | -28.5 | -23.4 | -28.7 | -2.6 | 0 | 0.001 % |
| Sortie, M.33, cockpit / outside | -20.7 / -21.3 | -15.0 / -15.3 | -24.3 / -26.1 | -1.7 / -1.6 | 0 | 0.004 % |
| Sortie, S.6B, cockpit / outside | -19.3 / -19.9 | -14.9 / -14.6 | -19.0 / -21.2 | -2.2 / -2.9 | 0 | 0.005 % |
| Sortie, M.C.72, cockpit / outside | -19.1 / -19.3 | -14.6 / -14.2 | -18.8 / -20.2 | -2.2 / -2.8 | 0 | 0.008 to 0.022 % |
| The Pteranodon (a minute) | -25.2 | -19.0 | -25.9 | -1.2 | 0 | 0.010 % |
| The butterfly (a minute) | -26.0 | -21.9 | -25.7 | -8.6 | 0 | 0 |

- **Nothing clips, and the safety at the end of the graph is idle** (a straight line below half of full scale; under 0.03 % of samples ever reach its bend). The first round, before the mix was brought down, put a sortie at -13 LUFS with peaks at full scale.
- **The loudest stretch of a sortie is the take-off run**: -14.2 to -15.3 here, -13.3 to -14.4 at `d1489af` (round five: -12.6 to -13.6).
- **Confirmations stand clear:** in the breach a kick rises 10.4 dB (median) over the half second before it, a tier bell 10.5, the burst 11.7, an entry 14.3. In the outing under all layers of music a kick is 7.8 dB up (the least, a weak kick under a tier bell, is 2 dB *under*). A stroke's confirmation is 6.0 dB over the hull and a catch 8.7. (With "Quieter" on, round five: a kick in the outing 12.8 dB up.)
- **The water stops at unstick.** The measure: the level of the band where wash and spray live (2 to 9 kHz) in the second before `craft:takeoff`, against the second tenth of a second after it, and against the second that begins a fifth of a second after it. (**A correction:** until 09:20 EST on 2026-12-20 this record gave the second of those figures as the fall "within a tenth of a second". It is the fall from a fifth of a second on; the fall already there in the second tenth is smaller, and both are given now.) In round six's scripted sorties the band was 3.0 to 4.8 dB down: too little, for two reasons. The script let the spray die away before she lifted, which the game does not (corrected, `af5f688`); and the water had been brought too far under the engine (part given back, `d1489af`). **Now, on the game's own telemetry: 5.1 dB down in the second tenth and 7.1 from a fifth of a second on (M.33); in the scripted sorties 3.7 to 5.5 and 3.9 to 6.0** (6.3). The touch brings the band back up 21 to 26 dB.
- **The propeller's line is where the mechanics put it:** through the powered sweep its second harmonic sits 1.4 to 2.2 cents (median) from `rpm / 60 x blades x 2`, 95 % of frames within 4.6 to 6.4 cents. **The firing line** is 3.2 cents off at the median for the M.33, 18 for the S.6B and 26 for the M.C.72 (whose two engines are deliberately up to 16 cents apart) *in the frames where it stands 8 dB out of its surroundings*, which is 23 to 45 % of them; in the rest this method could not follow it, so "no jumps at the joins between layers" is shown for the propeller's line and by the model's lock, and only partly for the exhaust's.
- **A pass shifts by what its speed predicts:** M.33 at 304 km/h, predicted 1.324 coming and 0.803 going, heard within 0.10 % (median, 238 frames, all on the approach); M.C.72 within 0.14 % (its 2.09 is held at the bound of an octave); S.6B within 0.36 % on only 47 frames. She is 16 to 17 dB louder abeam (71 m) than 600 m out, and moves from 10 to 12 dB left-heavy coming to 10 dB right-heavy going.
- **The two views differ:** the cockpit carries 2.5 to 6.5 dB more between 160 and 630 Hz and is 10 to 11 dB wider between the ears than the outside mix of the same seconds.
- **Narration, switched on** (round five; not rendered again): four of the six lines are spoken in the three-minute outing, at 1.0 s (start), 40.0 (the first offer), 90.1 (the peak) and 130.1 (home), never closer than 25 s. Switched off (the default): none.

Pictures (spectrogram over loudness, events marked, light and dark) of fourteen of round five's renders are in the run folder; I looked at the S.6B sortie from outside and the M.C.72's sweep, and at the picture of the sortie played in the game (6.3).

### 6.3 Automated play in the game (box, the AMD card; 2026-12-20 from 07:32 EST)

The trial tree (06 with 09, 01, 02, 03, 18 with 04, and 05) is served on the box from a copy made with its own lock files, and **the served build is checked against the source before a run is read** (`checkout/.synced-from` names the commit; the served manifest's hash and a marker of the newest change are fetched from the server). Each run is the playtest lab's own (`play.mjs`, a synthetic body through the real input chain, no control keys) with `--flags=soundProbe`: the game says `?noAudio`, and the whole sound engine runs silently in a context of its own and records what it was told and what it did. The box's two play slots were shared by five or six sessions all morning; frame rates there are the box's under that load, not the game's.

**What a probe run measures of a confirmation, in four parts kept apart:**

| Part | What it is | How it is known |
|---|---|---|
| Scheduled | the event's publication to the call that starts the sound | the page's clock, in the driver |
| In the graph | to the first sample of *that sound* above a floor | a worklet with a tap on each sound's own output (`graph/onset.ts`), by the context's clock, to the sample |
| At the output, by the browser's estimate | the same moved to the page's clock with `getOutputTimestamp()` | the browser's own figure for its output path is inside this one; it is an estimate, not a measurement |
| To the body | plus the sound's own rise (within 12 dB of its peak) from where it was started | the file's measured `rise` (`make/manifest.py`) |
| **Not measured at all** | what the device, a loudspeaker and a room add | a page cannot know it. The box's browser reported `baseLatency` 11.6 ms and `outputLatency` 40 to 48 ms; a Bluetooth headset adds 150 ms or more on top, and no figure here includes that |

The probe was itself checked against 64 sounds whose onset is known, in Chrome 159 on the Mac (`make/onset-check.mjs`): all 64 measured, three at a time included, over a tone that never stops; each to the sample.

**The runs, in order, with what each found** (PASS and FAIL are the lab's policy's verdict on the game, not on the sound):

| Run | Sound at | The policy's verdict | The sound |
|---|---|---|---|
| `verb-regular-a` 03:22 | `8886661` | never played | gave up after an hour waiting for a slot |
| `verb-regular-b` 07:32 | `7eb8412` | PASS (57.8 fps) | its record came back empty: the harness trims long payloads (section 7, item 7) |
| `verb-regular-c` 07:36 | `50b26ba` | FAIL (42.6 fps) | 114 confirmations, scheduled at most 1.4 ms late; two false readings of 1.5 s from the first probe (item 7) |
| `verb-regular-d` 07:39 | `f188943` | FAIL (25.3 fps) | 122 confirmations: scheduled at most 1.4 ms; at the output (estimate) median 45.6 ms, 95 % within 56.5, worst 80.3; **none over 150**. 48 of them could not be timed on the shared bus (every burst and entry): the probe now taps each sound |
| `tw-fly-a` 07:48 | `f188943` | **FAIL: the engine did not start** | **the fault was the sound's** (item 6): the first frame aboard threw |
| `row-outing-a` 07:50 | `e68fdb1` | **FAIL: not completed** | the same fault |
| `tw-fly-b` 07:54 | `c352a0e` | **PASS**: boarded, cast off, took off, flew 4 km out and back, alighted, taxied in, stepped off (261 s) | clean: no fault, no page error, probes to the end. 26 confirmations, all timed. This run's telemetry is the tape rendered below |
| `bird-pteranodon-a` 07:54 | `c352a0e` | none: the harness could not write the run's record (item 10) | clean, 181 s. 62 wing strokes, each timed: at the output 62 ms (median), worst 81. No voice (off by default). Music: the bed alone |
| `row-outing-b` 08:01 | `241d4dd` | **PASS**: boarded, rowed out and back, stepped off | clean. 26 strokes, every catch, release and confirmation timed: below |
| `bird-butterfly-a` 08:04 | `8510b26` | none (as the Pteranodon's) | clean, 181 s. The only sounds started: 35 gusts and the boarding. No flutter (the camera was never within 0.6 m). Six sources at the start and at the end |
| `tw-fly-c` 08:35 | `08190db` | **PASS**: the same sortie, on the mix as it is now (263 s, 46.9 fps) | clean. 30 confirmations, all timed, **to the body: 46 ms (median), 75 worst**; the first run with the probe's bulk sent to the receiver (52 chunks, 3.3 MB; the lab's record written, no sample file) |
| `tw-fly-sound-a` 08:57 | `d1489af` | **PASS**: the same sortie with the game's sound ON | clean; metered: below |
| `verb-sound-a` 09:01 | `d1489af` | **PASS**: four clean leaps, every cue within 150 ms (44 fps), with the game's sound ON | clean. 132 sounds, all timed; the two together peaked at -6.7 dBFS, nothing over full scale. To the body: **the burst 100 ms (median; 107 worst), the entry 105 (111)**, the squat's press 60, the top of the leap 87, a full coil's held fifth 130 (it swells by design); all 127 confirmations 48 ms at the median, 134 at worst |
| `tw-fly-s6b-a` 09:02 | `d1489af` | **PASS**: the same sortie in the S.6B (304 s, 6.8 km out at 381 km/h) | clean. 24 confirmations to the body 50 ms (median), 65 worst; lift-off 63, the touch 51. 53 sources at most |
| `tw-fly-mc72-a` 09:12 | `74da27c` | **PASS**: the same in the M.C.72 (318 s, 7.4 km out at 383 km/h) | clean. 30 confirmations to the body 48 ms (median), 66 worst; lift-off 49, the touch 66. **86 sources at most, 114 nodes** (two engines) |
| `bird-pteranodon-b` 09:28 | `1c3df8e` | **PASS**: chosen freely, 175 s in the air over three minutes, nothing asked of the player (the record is written now that the probe's bulk is off the bus) | clean. 86 confirmations, all timed. **A wing stroke's body 89 ms after `bird:beat` (median; 100 worst)**: it was about 400 for two strokes in three. The vault 61. No voice |
| `tw-soak-b` 09:28 | `1c3df8e` | **PASS: 47 laps in half an hour, no stuck state, no frame-time creep, no memory growth** (the lab's own reading of the page: 504 to 539 MB; 50.2 fps) | clean for 1,817 s: below |
| `row-outing-c` 09:32, `bird-butterfly-b` 09:43 | `1c3df8e` | **PASS** both (the butterfly: chosen freely, 177 s in the air, nothing asked) | clean. Rowing: the catch's body 104 ms after `row:catch` (median; 116 worst). The butterfly: 39 gusts and nothing else; rendered from this run its three minutes are now **-26.7 LUFS** (they were -21.1) |
| `tw-fly-mc72-sound-a` 09:52, `row-sound-a` 09:52 | `1c3df8e` | **PASS** both, with the game's sound ON | clean; metered: below |
| `tw-fly-d` 10:15 | `78b95d6` | **PASS**: the M.33's sortie on the code as it is (263 s, 55.7 fps) | clean. 29 confirmations to the body 46 ms (median), 69 worst. **`eng.tick` started at `craft:leave`**: the cooling metal, in the game's own flow for the first time |
| `cur-outing-b` 10:05 | `78b95d6` | **PASS**: a whole outing again (457 s, 59.8 fps) | clean. **All 509 of its sounds timed** (the reader mended): the 485 confirmations to the body 44.6 ms at the median, 50.6 at the 95th, 62 worst; none over 150. 510 one-shots started, 510 ended; back to the 4 sources and 17 nodes it began with. **The page's memory with the probe no longer keeping its chunks: 524 MB (median of the first fifth) to 508 (of the last): no rise** |
| `cur-outing-a` 08:27 | `8510b26` | **PASS**: a whole outing from the standing start to the ending, by body (457 s, four events finished, 48.7 fps) | clean. **The first 400 of its 507 sounds timed** (the probe's reader stopped at 400: section 7, item 13): below. Narration said nothing (off by default). The music ended with the outing |

The two verb runs that failed did so on the policy's own rule that every cue of the *game* comes within 150 ms, which it counts in frames; at 25 and 43 frames a second on a shared box a frame is 24 to 40 ms. The same policy passed at 58. Nothing of the sound is in that verdict.

**Lateness, to the body of the sound** (`row-outing-b`, the first run after confirmations were started at their body; 101 confirmations, all timed):

| Event | Sound | n | At the output, first sample: median / worst | To the body: median / worst |
|---|---|---|---|---|
| `row:catch` | `oar.catch` | 26 | 47 / 52 ms | **101 / 112 ms** (it would have been about 237: the catch's body was 190 ms into its file) |
| `row:release` | `oar.release` | 26 | 43 / 55 | 52 / 67 |
| `stroke` (the confirmation) | `move.kick` | 26 | 44 / 51 | 44 / 52 |
| `kick` (swimming to the boat) | `move.kick` | 14 | 51 / 60 | 51 / 61 |
| all 101 | | | 45 / 60 | **51 median, 107 at the 95th, 112 worst; none over 150** |

And through a whole outing (`cur-outing-a`, the first 400 of its sounds): 366 kicks, 45 ms to the body at the median, 59 at worst; the tier bells 48 / 56; the trial's steps 47 / 52; an offer 45 to 50 / 52; a place 49 / 51; a mark 48 / 50. All 400: at the output 44.7 ms (median), 50.8 at the 95th, 58.6 worst. One phrase of progress (the tide kept) swells for 122 ms by its nature and is not a confirmation.

The aircraft's own moments, to the body, in `tw-fly-c`: **`craft:takeoff` to the last light skip 55 ms; `craft:alight` to the touch 64 ms**; the starter and the catch 55 ms (in `tw-fly-b`, before confirmations started at their body, the catch was 191 ms: its file's silent head); boarding 75 ms; stepping off 57 ms.

**Voices, nodes and memory in a real browser** (probes every five seconds):

| Run | Sources at the start, in the middle, at the end | Most at once | Nodes, most | Page memory |
|---|---|---|---|---|
| `verb-regular-d` (106 s) | 4, 9 to 12, 9 | 12 | 25 | 480 to 491 MB |
| `tw-fly-b` (256 s) | 5 swimming; **41 through the whole flight**; 41 at the float | 47 (the start) | 76 | 482 to 490 MB, no trend (470 to 528 between readings) |
| `bird-pteranodon-a` (181 s) | 6, 6, 6 | 8 | 21 | 490 to 506 MB |
| `row-outing-b` (80 s) | 5, 11, 11 | 15 | 30 | 433 to 453 MB |
| `bird-butterfly-a` (181 s) | 6, 6, 6 | 7 | 20 | 477 to 497 MB |
| `cur-outing-a` (457 s) | 4, 9 or 10 throughout, 10 | 12 | 25 | 471 to 511 MB, no trend (479 to 537 between readings) |
| `tw-fly-s6b-a` (307 s) | 4; 47 in flight; 4 | 53 | 83 | 492 to 512 MB |
| `tw-fly-mc72-a` (321 s) | 5; 80 in flight; 9 | **86** | **114** | 490 to 503 MB |
| **`tw-soak-b` (1,817 s)** | 4; **9 to 11 for half an hour**; 4 | 12 | 25 | see below |

Every shot that started ended (174 of 174 in the sortie; 506 of 507 in the outing, the last still sounding when it closed). An aircraft holds 41 sources because every loop of every family runs all the time, most at no level, so that they stay locked to each other: section 9.

**The half-hour soak** (`tw-soak-b`: 47 rounds of the bay as the dolphin, down to 11 m and past the temple; 362 readings, one every five seconds):

| | Over 1,817 seconds |
|---|---|
| Faults of the sound's; page errors | none; none |
| Sources | 9 to 11 throughout (12 at most); back to the 4 it began with when the outing closed |
| Nodes | 22 to 24 throughout (25 at most); back to 17 |
| One-shots started / ended | 2,525 / 2,525 |
| Decoded sound held | the same 426 seconds from the first reading to the last (nothing was decoded again) |
| Depth | the low layer on for 1,060 of the 1,800 seconds, to 0.82 of its level at 11.3 m; the temple's stillness to 0.99 on the rounds that pass it; each surface crossing closes and opens the top |
| Lateness (the first 400 sounds only: item 13) | 354 kicks, to the body 45 ms (median), 51 at the 95th, 56 worst; none over 150 |
| The page's memory | the lab's verdict is "no memory growth" (504 to 539 MB by its readings). By the probe's own: 496 MB (median of the first six minutes) to 550 (of the last six). **The probe kept every chunk it had sent in the page, about 0.2 MB each: 362 of them is about 70 MB, which is all of that rise and more.** It lets them go now (`3129a0e`); a half hour without that weight has not been played |
| Rendered from its own telemetry (30 minutes of the arcade's sound) | **-22.1 LUFS in every five-minute stretch (-22.0 to -22.1)**; loudest three seconds -20.4; true peak -7.0 dB; nothing clipped; nothing at the safety's bend |

**Which sounds the game has actually started** (every one-shot the driver started in every run above, from the runs' own records; `evidence/in-game-runs/which-sounds-were-started-in-the-game.json`): **39 of the 64 sounds that are played once.** The 25 that no run started: the six narration lines and the Pteranodon's guessed voice (off by default, as they should be); and eighteen that need something the lab's policies did not do: a flat entry and a skip (`water.entry.flat`, `water.hop`, `move.hop`), a held run (`move.run`), an animal landing (`ptero.feet`, `ptero.fold`, `meadow.land`), a mishap or an overstressed airframe (`sea.mishap`, `air.crack`), the pylon course and a power ten (`progress.pylon`, `progress.pylon.cut`, `progress.ten`), a third mark, a chapter, the lighthouse and a small unlock (`progress.mark.3`, `progress.chapter`, `progress.lighthouse`, `progress.small`), 19's ruins (`under.stone`: 19 is not in the trial), and **`eng.tick`, the cooling metal, which the game's own flow never reached**: the engine stops as the player steps off, and the aircraft's voice ended with the stepping off (mended after these runs, `43c4291`: it now ticks from the float as her voice goes, and did so in `tw-fly-d`, which makes 40 of 64). Those eighteen have sounded only on the stand-in and, some of them, in the scripted renders. The other 131 sounds are loops (the engines' families, water, wind, music, the places): which of them ran is in each run's state (an aircraft's all do; the music's layers by tier; `under.deep` only below a few metres).

**Music in the game:** under an engine and on the wing, the bed alone (both aircraft and both animals); rowing at a rate of about 30, the music at 120 beats a minute (four to a stroke) with the first layer in at the first run tier; swimming at a calibrated 70 kicks a minute, 140.

**The same sortie, rendered from its own telemetry** (`tw-fly-b`'s tape through the real driver offline, `make/render.mjs --tape`; four times: as the sound was when she flew; after the craft in hand kept her level and the easing was confined to flight; after the water was brought 3 to 4 dB under the engine; and after about half of that was given back, because the instant of unstick is the water stopping):

| Part of the sortie (seconds) | As flown, `c352a0e` | `6cc8898` | `8510b26` | **`d1489af` (now)** |
|---|---|---|---|---|
| Swimming to her (0 to 16) | -24.8 LUFS | -24.8 | -24.8 | -24.8 |
| The start and tick-over (19 to 30) | -31.2 | -28.3 | -29.5 | -29.3 |
| **The take-off run** (32 to 60) | -19.4 | -14.3 | -16.0 | **-15.2** (loudest 3 s: -14.0) |
| **Full power, climbing** (60 to 69) | -30.1 | -20.6 | -20.7 | **-20.7** |
| **Cruise** (70 to 165) | **-34.5** | -27.2 | -26.8 | **-26.8** |
| The glide, throttle closed (167 to 199) | -39.9 | -36.0 | -34.7 | -34.7 |
| The run-out after the touch (200 to 209) | -20.8 | -16.9 | -19.7 | -18.4 |
| Taxiing in (211 to 247) | -26.5 | -24.9 | -27.5 | -26.2 |
| The whole: integrated / true peak / clipped | -26.3 / -5.2 / 0 | -21.8 / -1.3 / 0 | -23.2 / -1.3 / 0 | **-22.5 / -1.3 dBTP / 0** |
| **The spray band (2 to 9 kHz) after `craft:takeoff`, against the second before:** in the second tenth of a second / from a fifth of a second on | 8.2 / 11.7 dB down (the engine too quiet to matter) | 6.6 / 8.6 | 3.7 / 5.7 | **5.1 / 7.1 dB down** |

On this telemetry, now: wash 0.75 and spray 0.9 go to exactly 0 at `craft:takeoff` with no water sound in the air, and the band rises 26 dB at the touch. **The propeller's second harmonic sits 2.3 cents (median) from `rpm / 60 x blades x 2` through the run, the climb and the cruise** (95 % within 7 cents; followed in 87 % of frames); the firing line 3.5 cents at the median where it could be followed (38 % of frames). 0.004 % of samples reach the safety's bend. I looked at the picture of this render: the kicks; the lines rising through broadband water on the run; a step down in the broadband at take-off; the lines falling to a steady set at the throttle change and holding for 95 seconds; the touch as a broadband burst; the taxi.

**In the scripted sorties at `d1489af`** (which now use the game's camera and the game's spray), from a fifth of a second on: the band is 6.0 dB down for the M.33 from outside (4.8 from the cockpit), 5.3 for the S.6B (4.4), and **3.9 for the M.C.72 (4.6)**, whose two engines and supercharger fill that band (in the second tenth: 5.5, 4.7, 4.8, 3.7, 4.0, 4.5); the sorties are -18.9 to -21.0 LUFS, their loudest three seconds -13.3 to -14.4, true peak -1.6 to -2.8 dB, nothing clipped.

**This is a four-minute sortie, not ten:** the policy flies out four kilometres and back; the racers' are five minutes. No policy flies for ten, and I did not write one. The half hour is the soak, below.

**The three aircraft, each from her own sortie in the game** (`tw-fly-b`, `tw-fly-s6b-a`, `tw-fly-mc72-a`, rendered at `d1489af` and `74da27c`: the same mix):

| | M.33 | S.6B | M.C.72 |
|---|---|---|---|
| The whole sortie: integrated LUFS / loudest 3 s / true peak dB / clipped | -22.5 / -14.0 / -1.3 / 0 | -22.2 / -13.5 / -2.2 / 0 | -22.3 / -13.1 / -1.3 / 0 |
| The take-off run | -15.2 | -15.7 | -14.5 |
| Full power, climbing | -20.7 | -16.9 | -21.0 |
| Cruise | -26.8 | -25.2 | -25.6 |
| The glide, throttle closed | -34.7 | -28.9 | -29.5 |
| The spray band after lift-off: in the second tenth of a second / from a fifth of a second on | 5.1 / 7.1 dB down | 5.5 / 6.5 | **2.6** / 6.5 |
| The propeller's second harmonic against `rpm / 60 x blades x 2`: median / 95 % (frames followed) | 2.3 / 7.0 cents (87 %) | 1.6 / 7.2 (21 %) | 3.3 / 12.9 (18 %) |
| The game's chase camera: median / farthest | 32 / 38 m | 37 / 45 m | 38 / 45 m |

The M.C.72's step in the second tenth of a second is the smallest (2.6 dB): something of hers is still in that band then, and I have not found what; by a fifth of a second she is as far down as the others. The racers' propeller line could be followed in only a fifth of the frames (it does not stand out of two engines and a supercharger often enough); where it could, it is where the mechanics put it. The camera reaches 45 m behind the racers, so the distance inside which the craft in hand keeps her level is 60 m (it was 45 when these were flown: at 45.2 m that is 0.04 dB).

**The outing, the rowing and the two animals, rendered the same way from their own runs** (`08190db`; the butterfly before its levels came down):

| Run | Seconds | Integrated LUFS | Loudest 3 s | True peak dB | Clipped |
|---|---|---|---|---|---|
| A whole outing as the dolphin (`cur-outing-a`) | 458 | -22.5 | -20.4 | -6.4 | 0 |
| Rowing the scull out and back (`row-outing-b`) | 82 | -23.8 | -22.0 | -5.2 | 0 |
| The Pteranodon, free flight (`bird-pteranodon-a`) | 182 | -23.2 | -19.0 | -1.0 | 0 |
| The butterfly, free flight (`bird-butterfly-a`) | 183 | **-21.1** | -19.3 | -7.4 | 0 |

The butterfly's three minutes were the loudest of the four, over the dolphin's whole outing: the game sends it a gust about every five seconds (35 in this run; the scripted minute had one) and the breeze sat beside Tidewater's own wind. "Near silent" it was not. The place, the breeze, the gusts and the wings came down 4 to 6 dB after this (`e8f242b`); the scripted minute on the listening page measures the result, the game's has not been rendered again. The Pteranodon's peak is its vault, the one sound here that reaches the safety's bend (0.012 % of samples).

**The game's sound ON: the controls, in a real browser** (`make/harness/sound-controls.mjs`, 08:45 EST, `08190db`; the lab's Tidewater adapter with `noAudio` left out and a meter on every connection to a destination). All eight checks pass:

| | Measured |
|---|---|
| One AudioContext was made, and the arcade's sound is in it | one context, Tidewater's own, **at 44.1 kHz** (the files are 48 kHz: this is the resampled path, and nothing faulted); `own: false` |
| What reaches the loudspeakers | two things: Tidewater's limiter and the arcade's output. Idle in the bay, ten seconds after the click: the arcade's -39 dB RMS, Tidewater's -45 |
| Mute (the M key's own function) | both to silence; back within 1.2 dB |
| The master volume at 0.5, then back | both down (the arcade's 6.9 dB, Tidewater's 4.8, the bay moving meanwhile), both back |
| The page hidden, then shown | the arcade's output closes (Tidewater's own goes on: it does not close when hidden); it opens again within 2 dB |
| Peaks | none over full scale; the loudest second -19.6 dBFS |
| Faults | none of the sound's; the page threw nothing |

Not in that check: a card that pauses the game (the sound's hold is reached through the game's frame; it is tested on the stand-in), and a real device.

**The game's sound ON: a whole sortie** (`tw-fly-sound-a`, 08:57 to 09:01 EST, `d1489af`; the same policy, the same adapter with the meter). The lab's verdict: PASS. The sound: no fault, no page error.

| | Measured |
|---|---|
| Contexts made / destinations / what is connected to one | 1 (44.1 kHz) / 1 / Tidewater's limiter and the arcade's output, nothing else |
| **The two together, the whole sortie** | **peak -4.4 dBFS; no sample over full scale** (the game's volume at its default, 0.8) |
| A second's level, one second in five through the run | together: -32.7 dB RMS at the median, -21.2 at the loudest; the arcade's -33.9 (median), Tidewater's own -40.2 |
| Confirmations in the shared context (29, all timed) | to the body 49 ms (median), 71 worst; the browser reported `baseLatency` 10 ms and `outputLatency` 32 ms |
| Sources, nodes | as in the silent runs: 47 and 76 at most |

Nothing limits the *sum* of the two soundscapes: each has its own limiter and they meet at the destination, in a graph that is not the arcade's to re-route. At the game's full volume that peak would have been -0.5 dBFS, and the two racers are hotter than the M.33. So in the game the arcade's output now sits 2.5 dB under its own level (`BESIDE_TIDEWATER_DB`, `74da27c`, after this run).

**And after that, with both on** (`1c3df8e`, the game's volume at its default 0.8):

| Run | The two together, the whole run | A second's level: the arcade's / Tidewater's own (median) | Confirmations to the body |
|---|---|---|---|
| The leap (`verb-sound-a`, before the room was added) | peak -6.7 dBFS, none over | -29.7 / -42.1 dB RMS | 48 ms median, 134 worst (a coil's swell) |
| **The M.C.72's sortie** (`tw-fly-mc72-sound-a`), the loudest aircraft | **peak -7.4 dBFS, none over** (so about -3.5 at the game's full volume) | -35.4 / -41.5 | 47 median, 63 worst |
| Rowing the scull (`row-sound-a`) | peak -6.6 dBFS, none over | -32.1 / -33.2 | 52 median, 108 worst |

One context in each, at 44.1 kHz, two things connected to it. Tidewater's own level rises while rowing because the scull is rowed past its pier and its moored boat (its own sounds of that place, read in its source: its boat's engine and wash are driven by its own boat being driven, which an arcade craft never does). **Not metered: anything at the game's full volume; the S.6B with both on.**

### 6.4 Which browsers decode the files

Safari 26.5 and Chrome 159 on this Mac each decoded **195 of 195** files at 48 kHz with the manifest's lengths and loops inside them (`make/decode-check.mjs`, 2026-12-20; results in the run folder's `evidence/`). Chrome 149 on the box decoded 194 of 194 earlier the same day, before `under.stone` was added. The choice of Opus in Ogg rests on a probe of 2026-12-09 in the same two browsers: WAV, FLAC, AAC, Opus in Ogg and Opus in WebM all decode sample for sample in both; MP3, Vorbis and Opus in CAF do not in Safari.

### 6.5 What was looked at, and what was listened to

Looked at by me: three pictures (the S.6B's scripted sortie from outside; the M.C.72's sweep; the M.33's sortie played in the game, as it is now). **Listened to by anyone: nothing.** The narration's words were checked by a speech recogniser on the box's CPU (all twelve generated clips transcribe word for word), which shows the words are there and not that they are well said.

For Lekan's ears, without starting anything, in the run folder's `evidence/`: `three-aircraft-from-the-game/` (each aircraft's sortie whole, her take-off, and twenty seconds of cruise and the full-power climb brought to one loudness); `sortie-from-the-game/` (the M.33's sortie as the sound was when she flew and as it is now); `played-in-the-game/` (the outing, the rowing, the two animals). All are the arcade's sound alone.

## 7. What measuring found (each of these was wrong, and is fixed)

1. **The mix was 6 to 8 dB too hot and clipped** (round 1: sorties at -13 to -16 LUFS, true peaks at full scale). The browser's compressor, used as a limiter, adds make-up gain of its own and lets peaks through. Replaced by a fixed soft curve that is a straight line below half scale; engines 6 dB down, wind 4 to 6.
2. **An aircraft's wind and water played at the listener, not at the aircraft** (round 2: a pass 600 m off was mostly wind, barely panned, hardly louder abeam). Everything she makes is now placed at her; only an open cockpit's wind is at the listener.
3. **The water's stop at unstick was a 1 dB change**, because the wash had already faded on the step; then 3 dB, because a sound of water falling from the floats, added to mark the instant, filled the gap. Now the planing hiss holds until she lifts and the instant is one last light skip and then nothing: 5 to 7.6 dB in round five's scripted sorties (from a fifth of a second after; see the correction in 6.2).
4. **The ear's easing never emptied after a throttle change**, so a take-off could arrive already eased down (found by the model's test).
5. A negative airspeed made the wind's level not-a-number; a world without a temple kept its temple sound; the counter of events nobody had told sound about broke once its list filled; the butterfly asked for an insects loop that was never made; "Quieter" left the loudest half minute of a sortie 1 dB down; a mark's bell stood 3 dB over the music's top layers (the music now gives way for it).
6. **Boarding any craft broke the game** (found by the first sortie played in the game, `tw-fly-a`, 2026-12-20 07:48 EST; the rowing run that followed failed the same way). The adapter handed `Craft.velocity(out)` a plain `{ x, y, z }`; every craft answers with `out.set(…)`, so the first frame aboard threw *inside the craft* (`out.set is not a function`), every frame, the rest of the frame was lost and the engine never started. The adapter had a loose craft type of its own, so the compiler said nothing; the tests fed the driver a world of their own, so they said nothing either. Now: the adapter is `adapter.ts`, typed against the kernel's `Craft`; a test reads a craft that answers the way the real ones do, and another reads every craft's `velocity()` in the tree for what it calls on `out`; and a fault of sound's own is caught (section 3). **Every commit of this branch before `3306739` has this fault.**
7. **The harness keeps only the plain fields of an event's payload over 700 characters**, so the first run's sound record came back empty (the probe's two events now carry one JSON string each); **the first onset probe listened on the shared effects bus**, so it took the next sound's start for a late one (two readings of 1.5 s) and could not time a burst or an entry under a bell still ringing, nor anything placed at an aircraft. It now taps each sound on an input of its own, and is itself checked in a real browser against 64 sounds whose onset is known (`make/onset-check.mjs`: all 64 measured, each to the sample).

8. **Sounds that began on time and were heard late** (found in the first clean sortie, `tw-fly-b`: the M.33's catch began 149 ms after the call that started it, with nothing late anywhere). The file itself held 149 ms of silence before the first cylinder fired. Measured across every sound played once: the breach's burst came within 12 dB of its own peak **237 ms** into its file, an oar's catch **190 ms**, two of the Pteranodon's three wing strokes **355 ms** (most of a 2 Hz stroke late; the third 46 ms, so the three did not even agree). The lateness figures until then counted the first sample and could not see it. Now the manifest carries each one's rise and a confirmation starts at its body (section 4); the probe reports lateness *to the body*; in the next rowing run played in the game the catch's body was 101 ms after `row:catch` (median; it would have been about 237).
9. **The mix in the game was not the mix of the scripted sequences.** The same sortie rendered from its own telemetry measured **-34.5 LUFS in cruise**, -30.1 at full power in the climb, against -19.4 on the take-off run and -20.8 for the water alone after the touch: the engine nearly gone in flight, and spray over it on the water. Three causes. The game's chase camera is 17 m behind the aircraft on the water and 30 to 37 m behind in flight; the sequences had put it at 14 m, so the law of distance was taking up to 8.4 dB off the player's own engine and they never showed it. The ear's easing (5 dB after half a minute of steady power) had the engine 4.5 dB down at lift-off after a real 30 s take-off run. And wash and spray were level with or over the engine at full power. Now: the craft in hand keeps her own level inside 60 m (45 at first; the racers' camera reaches 45); the easing is 3 dB, slower, and for flight only; wash, spray and slaps are 1 to 2 dB lower (3 to 4 was tried, and took too much from the step at unstick: it is the water stopping that says she has left it), the airflow heard from outside 3 dB higher; the sequences use the game's measured camera and spray. The same telemetry rendered again at each step: section 6.3.

10. **The probe's own record broke the harness.** The tape and the detail of the measurements were published on the bus as one long string in each of two events. The kernel keeps the last 24 events in a ring, which the harness copies into every sample when a policy asks for the `bus` block: two-minute runs wrote sample files of 60 to 140 MB, and the two animals' three-minute runs could not have their record written at all (`Invalid string length`), so neither has a verdict. The bulk now goes to a receiver on the machine (`make/tape-receiver.mjs`, `?soundTapeTo=<port>`, 127.0.0.1 only) and stays in the page; the bus carries a few plain numbers.
11. **Turning the game down turned the arcade's sound up against the sea.** Tidewater's soundscape squares its volume value (a perceptual taper); the arcade's sound took the value as it was: at the default 0.8 it sat 1.9 dB over the sea it is in, at 0.5 6 dB. Read in Tidewater's source while writing the check of the controls; the arcade's master now uses the same taper.

12. **Nothing limits the sum of the two soundscapes**, and at the game's full volume a sortie would have peaked half a decibel under full scale (section 6.3). The arcade's output now leaves 2.5 dB of room in the game.

13. **The probe reported only the first 400 timed sounds of a run.** Its reader kept an index into a list that holds the last 400; at 400 the index stood at the end. A whole outing was reported as 400 of 507 and the half-hour soak as 400 of 2,525, each with nothing to show that the rest were missing. Mended (`78b95d6`), and the tests read 2,525 through it. **The lateness figures in 6.3 for `cur-outing-a` and `tw-soak-b` are of each run's first 400 sounds;** `cur-outing-b`, played after, has all 509.

## 8. What only a person can judge

Everything about how it sounds. The list, with what to listen for in each, is in `COORDINATION/HUMAN_TEST_ADDITIONS.md` (06-sound, 2026-12-20: S1 to S18). The four I would hear first: **whether the three aircraft can be told apart with eyes shut, and whether they sound like engines at all** (they are synthesised; S18); **whether the instant of unstick is heard**, the M.C.72's most of all (S14); **whether the engine is right in cruise** now that it is 8 dB up, and whether a minute and a half of it is a drone (S13); **whether the music is something to swim to for ten minutes** (S10).

And four judgements I made without ears, each of which could reasonably go the other way: how far the water sits under the engine (the instant of unstick against the engine on the run); starting a confirmation inside its sound (prompt, but is any now abrupt?); the butterfly's world brought down to the quietest in the game; the arcade's output closing when the page is hidden while Tidewater's own plays on.

## 9. Known limits and unresolved

- **A device's delay is in none of the lateness figures.** They end at the browser's own estimate of its output. A loudspeaker, a television or a Bluetooth headset adds what it adds (often more than everything else here together), and a page cannot measure it.
- **Not run since the changes they would test:** anything at the game's full volume; a half hour with the probe no longer keeping its chunks in the page (an eight-minute outing without that weight shows no rise in the page's memory: `cur-outing-b`, 6.3; the half hour's own reading has the probe's weight in it).
- **No ten-minute sortie.** The lab's sorties are four to five minutes; no policy flies for ten and I wrote none.
- **A card that pauses the game has not been checked in a real browser** (only on the stand-in). Nor has 07's Sound sheet: its switches are read from the same settings the tests set, but nobody has moved one in the game.
- **An aircraft keeps every loop of every family running** (most at no level) so that they stay locked to each other: 41 sources for the M.33, 47 for the S.6B, **80 for the M.C.72** (86 at most, 114 nodes). The box held 41 to 47 frames a second with it under load from other sessions; it has not been measured on a slow machine, and it is the first thing to change if it costs too much there (stop the loops more than two steps from the present speed and restart them in phase).
- **The M.C.72 leaves the water less plainly than the other two** in the second tenth of a second (2.6 dB against 5.1 and 5.5); from a fifth of a second on she is as far down. I have not found what of hers is still in that band then.
- **Every engine is an approximation.** Nobody who knows these engines has heard them. The exhaust's firing line could be followed in 20 to 45 % of frames only; the propeller's is where the mechanics put it.
- **Luma is silent**: no usable recording of a bottlenose dolphin; the generated ones were held back.
- **The game sends the butterfly a gust about every five seconds** (05's): loud for a monarch even after its level came down. 05's to change, on Lekan's word.
- **Tidewater's own soundscape was read, never changed.** Whether the arcade's music bed sits well over its sea (idle in the bay the arcade's output measured 5 dB over Tidewater's own; in a leap 12 dB) is for ears.
- **Not built:** sounds for the float's moorings, the colony (08 is not started), `world:time` and `world:weather` (nobody publishes them), an offered sound for cockpit needles and covers (04 has not animated them), the murre (deferred), a phase lock of the music tighter than a few cents of lean toward the player's kicks.
- The tempo rule cannot give every cadence an exact whole number of beats: at 54 kicks a minute the music asks for 60.
- **Not in the trial merge:** the Moanara world, 19's underwater ruins (so `deep:touch` has never sounded in a page), 07's interface. The sound has no geography of its own except the place `temple`, which it reads by id.

## 10. ElevenLabs

**2026-12-21, the second narrator (section 13):** 1,228 credits of the month's 10,000, all of it text to speech in five of the service's stock voices (the casting paragraph five times, 22 takes of cues); 8,772 left; nothing bought; the key never left the Mac and is in no file, log or commit.

The account is on the Free plan: 10,000 credits a month. Used on 2026-12-20, from the Mac, by `make/elevenlabs.py` (which reads the balance first, refuses a batch that would need more than there is, and cannot buy): 388 characters of speech (six lines in two voices) and 1,020 credits of effects (seven clips). In the game: the six lines in the voice "George". Not in the game: the other voice and five effects (runners-up on the listening page), and two dolphin sounds that were held back. Nothing was bought. The research record, section 6, has the terms as read on 2026-12-09 and what they mean for these six clips.

## 11. Making any sound again

Every file has the command that made it in its manifest record. On the box, from a copy of `src/arcade/audio/make/` and Tidewater's own audio folder:

```
python3 make/engines.py    --out=out --figures=<craft/seaplane/figures.ts>     # the three engines (reads 04's figures)
python3 make/tones.py      --out=out                                            # the verb's and progress's tones
python3 make/music.py      --out=out                                            # the eight music layers
python3 make/recordings.py --out=out --tidewater=<vendor audio> --bank=<soundBank.js>   # water, oars, wind, airframe, the animals' movement
python3 make/generated.py  --out=out --in=<what elevenlabs.py made> --ship=voice-george   # narration (and the speech check)
python3 make/manifest.py   --out=out --tidewater=<vendor audio> --skip=under.clicks,under.whistle --skip-why='…'     # manifest.json (with each one-shot's measured rise) and CREDITS.md
```

All are deterministic (fixed seeds) except what ElevenLabs returns. Masters (231 MB of WAV) are on the box in `~/tidewater-store/work/06-sound/r20/out/masters/`. On 2026-12-20 the manifest was written again with the rise measurements, in a folder of its own that links to that build (`r22/`): first the old script was run on the same records and gave the committed `manifest.json` and `CREDITS.md` back byte for byte; the new one changed only the manifest (66 sounds gained `rise`); no sound file was made again.

## 12. Where things are

| | |
|---|---|
| Run record, progress, evidence | `~/Downloads/Context Dumps/2026-12-20/Tidewater 06 Sound run - resumed (2026-12-20)/` (the first day's: `2026-12-09/Tidewater 06 Sound run (2026-12-09)/`, left as it was). `evidence/`: the audio for Lekan's ears, each run's sound record and the lab's report, pictures, measurements, the decode results |
| Every run played in the game | box `~/tidewater-store/work/06-sound/trial-20261220/play/` (a folder for each run, its `.sound.json`, its tape, and from 08:35 its `.chunks.ndjson`); `log/` (each play, each chain, each copy into the served tree) |
| Renders, measurements, pictures | box `~/tidewater-store/work/06-sound/trial-20261220/` (`renders` to `renders-5`, `renders-5x`; `measure-2` to `measure-8`, `measure-tape-2` to `-4`; `pictures-5`, `pictures-tape`). From round six on the rendered sound itself is in memory-backed `/dev/shm/tw-sound-06/` (it empties at a restart; every file there can be rendered again from a tape or a sequence), because the store is over its limit |
| The trial worktree | `/Users/lekan/Dev/tidewater-game/06-sound-trial-20261220` (detached; merges of 09, 01, 02, 03, 18, 05 into 06; nothing committed to any branch). Its copy on the box: `trial-20261220/checkout/`, served on 127.0.0.1:5466; `checkout/.synced-from` names what is served; `stage-*/` are the copies that went into it |
| Runners-up | `src/arcade/audio/listen/candidates/` (not in Git) |
| Coordination | `COORDINATION/STATUS/06-sound.md`, `DECISIONS.md`, `REQUESTS.md`, `LEKAN.md`, `HUMAN_TEST_ADDITIONS.md`, all dated 2026-12-20 |

## 13. Narration, and who reads it (2026-12-21)

**What was asked and what was not made.** Lekan asked for a second, selectable narrator, "Naturalist", and for its voice to come as close as possible to one named, living broadcaster's. **The second narrator is built. A likeness of that person's voice is not**: a synthetic voice made to pass for a real, identifiable person without his consent is not something I will produce, whatever it is called in the game. So no recording of him was used as a target, the description written for Voice Design (a portrait of him without his name) was not sent, and no take was chosen or tuned for resemblance to anyone. The Naturalist here is an original narrator: one of the service's own stock voices, under its own name, read to Lekan's direction for each line (which is ordinary direction: where a word lifts, where a beat falls, where a phrase is let go). The service's Voice Design could still be used for an original character from a description that is not a portrait of a person; that is Lekan's to ask for.

**How it works.**

| | |
|---|---|
| The setting | `progress.section('sound').narrator`: `'george'` (the original, the default) or `'naturalist'`. Anything else, or nothing, is `'george'`: a save from before the choice hears what it always heard. Independent of `voiceOn` (the switch) and `voice` (the level); kept while narration is off. `?soundNarrator=naturalist` for a visit |
| The clips | the original set is `voice.<id>` in the group `voice`, as before and untouched (the manifest gained six records and lost or changed none). The second set is `voice.naturalist.<id>` in a group of its own, **fetched the first time narration is on with that narrator chosen**: a player who never asks for it never downloads it |
| What a build offers | `state().audio.narrators` (and `arcade.audio.narrators()`): `['george']` or `['george', 'naturalist']`, known when the manifest is read, before the first click. A narrator is listed only when all six of its lines are in the build, so an interface that reads this never offers a silent choice |
| A change in mid-line | the line being read is finished by the voice that began it; the next cue is read by the new one. Nothing restarts, no cue is said again, and the 25 s gap still holds, so two readings never overlap |
| A clip that is not there | (a build without the set; a file that failed; a set still arriving): the original reads that cue, it is said once in the console which clip and why, and play goes on |
| Off, and mute | as before, at once: the voice bus and the master |
| Unchanged | every cue and its moment, the 25 s gap, silence in free exploration and in flight, the order of what gives way. Two things did change for both narrators, each from a measurement (below): the music stays down for the whole of a line longer than 2.2 s, and the line about a second flat entry begins 0.8 s after the entry |

**The voice (PROVISIONAL: chosen from measurements; nobody has listened).** Five stock voices the account may use read Lekan's casting paragraph; four read the two audition cues with direction; the two that followed the direction best read all six; one was given a second take with one thing changed. Every take is kept (27, in the run folder's `evidence/takes/` with the log of what was sent for each). All 27 were transcribed back word for word by a speech recogniser.

| Stock voice (as the service labels it) | Casting paragraph: pace, middle pitch, energy under 150 Hz | Offer: "light" against the words before it (its top), how long it is held; "ahead" | Way home: "Home" to "way"; "bay" (its top), held; "you" | Against the direction |
|---|---|---|---|---|
| **Lily** (British, "velvety actress") **ships** | 3.1 words a second, 188 Hz, 2 % | +1.2 semitones (+3.5), 1.33 times the average word; 4.4 dB quieter, pitch level (second take) | falls 2.3; +0.4 (+3.7), 0.81; 2.9 dB under the phrase (first take) | "ahead" goes quiet but does not fall in pitch |
| Bill (American, older, "wise, mature") runner-up | 2.7, 145 Hz, 15 % | -1.6 (+0.1), 1.17; falls 8.3 | falls 4.5; -0.5 (+1.6), 0.52; 1.0 dB over | no lift on "light" or "still"; "Take it" louder, not quieter; 29 to 35 % of the energy under 150 Hz on two lines |
| Alice (British, "clear, engaging educator") | 3.4, 212 Hz, 1 % | -2.2 (-0.9), 1.54; falls 4.5 | **rises** 1.0; -4.3 (-0.8), 0.81; 2.3 under | "light" falls; "way" does not land; "bay" does not open |
| Daniel (British, "steady broadcaster") | 2.8, 148 Hz, 27 % | +1.8 (+3.6), 1.04; falls 3.3 | falls 4.4; -2.6 (+0.1), 0.59; 2.6 under | about half its energy under 150 Hz on both cues: the heavy bass the brief asks to avoid |
| George (the original, for reference) | 3.8, 138 Hz, 14 % | | | |

What these numbers are: pitch by autocorrelation, word times from the recogniser (`make/voice-audition.py`). They compare each reading with its direction. **They compare no voice with any person's, and they cannot say a reading is good.** Lily's first take of the offer sat an octave of register above her other five lines (279 Hz against 160 to 180); the second take, with one setting changed (stability 0.42 to 0.6), sits with them (156 Hz), so the set is her first take for five cues and her second for the offer: one speaker, one voice id.

**How a cue was directed without the direction being spoken.** Only the line in `parts/voice.ts` is sent as text. Its direction goes as a pause mark at a named beat (`<break>` after "you.", "laughed." and "way."), as the sentence imagined to follow the line (the request's `next_text`: for the offer, "she said, more quietly, as if she had only just made out what it was."), as the sentence imagined before it, and as settings (`make/narrator-direction.json`; model `eleven_multilingual_v2`, stability 0.42, similarity 0.75, style 0.18, speed 0.94, seed 20261220). Before anything is sent the tool strips the marks and compares what is left with the script, word for word, and refuses if they differ.

**The six clips as they ship** (48 kHz Opus, levelled to the original's by the same measure; the words confirmed from the clip itself):

| Cue | Seconds (the original's) | Heard as |
|---|---|---|
| start | 1.29 (1.25) | "The current is waiting." |
| offer | 1.75 (1.63) | "There is a line of light ahead." |
| peak | 2.40 (1.73) | "The water is with you. Take it." |
| swell | 2.05 (2.09) | "The swell is still there if you want it." |
| flat | 2.68 (1.78) | "The sea laughed. So can you." |
| glide | 3.60 (2.43) | "Home is this way. Let the bay carry you." |

Nothing louder than 57 dB under the clip's peak was cut from the head of any (no first consonant lost). Each keeps 0.3 to 0.5 s after the recogniser's end of its last word.

**In the mix** (`make/narration-measure.py`: one scripted outing with all six cues rendered through the real driver three times, read by each narrator and with narration off; away from a line the renders are the same sound to -107 dB, so what differs is the line and what the music does for it):

| Line | The original: over what is under it, 300 Hz to 4 kHz / its last half second / music back after | The Naturalist |
|---|---|---|
| start | 20.3 dB / 4.9 dB / 1.4 s | 20.8 / 7.8 / 1.3 |
| offer | 10.4 / 4.8 / 0.9 | 12.2 / 9.5 / 0.9 |
| swell | 7.7 / -2.7 / 0.3 | 8.5 / -4.2 / 0.2 |
| peak | 8.1 / -2.4 / 0.7 | 7.9 / 5.9 / 0.5 |
| flat | 4.4 / 1.0 / 0.6 | 3.9 / -1.7 / 0.3 |
| glide | 16.3 / 4.5 / 0.5 | 14.8 / 2.9 / 0.5 |

The two sit alike. Nothing clips (peak -2.05 dB in both). **The weak places are the same for both and are the mix's, not a voice's:** the end of the swell line goes under the music's full layers, and the flat line is only 4 dB over what follows a flat entry.

**Four things this work found and mended.**
1. Each raw take ends in a blip a few milliseconds long, 18 to 28 dB down, up to half a second after the last word. The trim took it for speech and cut nothing (three passes: `r23`, `r24`, `r25` on the box, each kept and marked superseded), so the clips were up to 0.35 s too long, the music stayed down after the words were over, and the last half second of five of the six lines measured *under* the bed. The trim now ends at the last sustained sound.
2. The line about a second flat entry was said in the same instant as the entry, 2 dB over the splash it is about, for either narrator. It now begins 0.8 s later.
3. The music was held down for a fixed 2.2 s; the Naturalist's way home is 3.6 s. It now stays down to the end of a longer line (the original's way home, 2.43 s, gains a quarter of a second of this too).
4. **A setting written after the game had loaded was not heard until a reload** (any of them, not only the narrator; found by the check in a real browser below, whose first run failed on exactly this). The game's progress store puts a new object in the document every time a section is asked for; the sound kept the one it was given as the game loaded and went on reading it, so anyone's later call, or an imported save, left it reading an object nobody wrote to. 07's sheet happened to be safe (it writes in place). The sound now reads the document itself each time (`adapter.ts`, `liveSection`; `69ed277`).

**In the game** (the trial merge on the box, the lab's `cur-outing` by body, `?soundVoice&soundNarrator=naturalist`, 2026-12-21 16:44): the lab's verdict PASS; no fault of the sound's and no page error; **the Naturalist read the start, the first offer, the peak and the way home, each at its moment, the first of them five seconds into the run (the set had arrived in time); the original read nothing** (`fellBack` 0). The swell and the flat line did not come up in that play (no fall of the surge inside an event, no second flat entry); they are covered by the scripted outing and the tests only.

Two more plays of the same outing on the build with item 4 mended (`69ed277`, 17:11 to 17:31), each a PASS by the lab with no fault and no page error:

| Run | Who read | Lines, and the seconds into the run | First sample after its event | The whole sound |
|---|---|---|---|---|
| `cur-outing-sound-nat-a`: the game's own sound **on** and metered, the Naturalist chosen | the Naturalist, four; the original none | start 4.9, offer 105.3, peak 276.0, way home 411.5 | 40 to 46 ms | one context, one destination; Tidewater and the arcade together peak at -8.9 dBFS over 507 s, no sample over full scale |
| `cur-outing-geo-a`: narration on, no narrator named | the original, four; the second set **not fetched** (0 of its files) | start 4.9, offer 105.4, peak 271.2, way home 401.9 | 25 to 51 ms | (silent context; not metered) |

So in the game the two narrators read the same four cues at the same moments, the default is the original with nothing of the second set downloaded, and the swell and flat cues came up in none of the three plays.

**Which browsers decode the six.** Safari 26.5 and Chrome 159 on this Mac each decode **201 of 201** files of the final build (the clips as they ship), at 48 kHz with the manifest's lengths (`make/decode-check.mjs`; the run folder's `evidence/decode-*-final-clips.json`; the two results beside them without that suffix are of the first pass of the clips, before the trim was mended).

**The choice in a real browser, through the game's own progress document and the browser's storage** (`make/harness/narrator-persistence.mjs`; the trial merge on the box, a temporary profile, 2026-12-21 17:12, `69ed277`). Seven of seven:

| | Read from the game |
|---|---|
| A new player | narration off; the original; nothing of the second set fetched; the build offers both narrators |
| Chosen (written into `progress.section('sound')` and saved) | on, the Naturalist, the second set fetched: within two and a half seconds, with no reload |
| The page loaded again | still on, still the Naturalist, and the saved document in the browser's storage says so |
| Narration switched off, loaded again | off; the choice kept; the second set not fetched |
| A value that is not one of the two, loaded again | the original |
| Faults, page errors | none |

The first run of this check, on the build before item 4 was mended, passed six and failed the second row.

**With 07's sheet** (an integration tree, `game/06-sound` merged with `game/07-glass` `34a8366`; 529 checks in 25 files there): the sheet's own controls (narration, its level, Quieter, the Pteranodon's voice) write beside the narrator's key and leave it as it was, and the sound reads the same section. The sheet has no Narrator control yet; the same test checks it when it has (the two values, its place between Narration and its level, the key it writes).

**The listening page in a browser** (installed Chrome 159, headless, on this Mac against the worktree's own dev server; the run folder's `evidence/listening-page-check-*`, with a picture of the section in light and in dark): the Narrators section says both sets are in the build and that the choice is provisional; it has a button for each narrator on the two sample readings and on all six lines; pressing them fetches each narrator's own clip; the unlabelled pair names its order only when asked; the audition lists every voice tried and its buttons fetch their files; the Narrator setting offers the two values; the two narrated outings are in the sequence list; River is still its own A/B. 13 of 13, with nothing thrown. Two things it showed: the only console errors are the browser asking for `/favicon.ico`, which the dev server has not got (the first two runs counted them: 12 of 13); and the audition's rows were landing below the section's last paragraph (mended in `21a8f6e`). **A browser pressing a button is not a person hearing the result.**

**Checks added** (`test/arcade/audio/narration.ts`, 37): the two stable values and what an old save hears; the choice kept through a save with narration off; silence by default with nothing of the second set fetched; all six cues by each narrator, each from its own event; the set fetched when first wanted and the original reading a cue that comes before it has arrived; a change 0.3 s into a line; forty changes in two seconds; off and mute in mid-line; a build without the set; one clip failing to load; free exploration and flight; the music held to the end of the longest line; the flat line's wait; the choice through the game's real progress store (written, saved, read back by a new one); a setting written after the game has loaded, heard without a reload; and of the recordings themselves: their own files and group, levelled with the original's within half a decibel, the words confirmed, one voice id in all six, credited as a synthetic voice by its own name, and likened to nobody.

**Not verified.** Nobody has listened to any of it: the choice of Lily, and whether any line is well read, are for Lekan's ears. The choice in the game's own sheet does not exist yet (it is 07's; the handoff is in `COORDINATION/REQUESTS.md`, 2026-12-21), so the selection has been made in the game by the flag and through the progress document, never by a player's hand on a control in an integrated build, and no one has heard the voice change at the next cue there. The swell and flat cues have not come up in a run of the game (three plays; four cues in each). Nothing was played on a phone or through Bluetooth.

**To hear it.** Without a server: the run folder `~/Downloads/Context Dumps/2026-12-21/Tidewater 06 Sound - Naturalist narrator (2026-12-21)/listen/` (the two sample readings in both voices; all six; an unlabelled pair with its key in a separate file; the runner-up; the casting paragraph in each voice; the offer and the way home over water and music; a whole narrated outing by each). On the listening page: "Narrators", the Narrator control in its settings, and the two sequences "An outing with narration, all six lines".

## 14. The sound in the playable game, integrated (2026-12-22)

**What was asked, and the part not done.** Lekan's brief of 2026-12-22 ("Complete in-game sound and narrator integration") has five parts: verify the new default narrator; verify that the real game triggers every kind of sound; give 07 the selector's contract; an integrated trial with the actual output listened to; the handoff for Prompt 10. **The first is not done, and will not be by me**: the note at the head of this record says why. Nothing in this section tests, measures or vouches for the `voxcpm2` set, and no run below has narration on with it. Everything else follows.

One sentence of the brief governs the rest: "Preserve the current mix unless listening provides a concrete reason to change it." I cannot listen. So **no level and no timing of the existing mix was changed today.** What the game's real output showed is set out in 14.6 for his ears, with the recordings.

### 14.1 The build that was played

| | |
|---|---|
| The tree | `06-sound-trial-20261222` (a detached worktree, nothing on a branch): yesterday's trial `8ccd12c` (06 with 09, 01 `cd3e34e`, 02 `64e189a`, 03 `ec0ec28`, 18, 05) and merged into it `game/06-sound`, 09 `85e4d57`, 05 `bec89c0`, 18-flight-polish `208d9c9` (the skim), 19 `566706d`, 07 `34a8366`, 08 `a5b6b7f`. **Each merged with one conflict, the generated `docs/arcade/FLAGS.md`, regenerated (76 flags).** HEAD `729ce95` (06 at `77860ff`), then `9b78893` (06 at `8bb9068`) |
| Its checks | types pass; 3,476 arcade checks pass and 5 fail, all five in 19's `underwater/glance.ts` and `route.ts` (the waist-up tour's depth: the fault 08 reported on 2026-12-21 in a merge of 09 with 19; not the sound's); the sound's own 263 pass; golden signals 23 of 23; kick v2; the lab's 59 planted cases |
| Where it ran | the box, `~/tidewater-store/work/06-sound/trial-20261222/checkout`, served by Vite on 127.0.0.1:5467; the AMD card (RADV POLARIS10), headless Chrome 149 |
| That it is that build | every one of the 4,055 tracked files on the box is byte for byte the Mac's (`evidence/served-build/`); the server's `manifest.json` has the checkout's hash; the lab's own record of a run: 80 audio files asked for, none missing |
| One change during the day | at 16:26:45Z the checkout was brought from 06 `77860ff` to `8bb9068`, at a moment when no play of the trial had a page open. What differs is the state block's `narration` and tools: nothing that sounds. Runs whose page loaded after it: the Pteranodon, the butterfly, the newcomer's outing and everything in 14.5 |

### 14.2 What the game tells the sound, and what was heard to answer it

Every run below was played in the real game by the playtest lab's policies (by body unless said), with the sound's probe on. "Sound on" means the game's own sound was left on (no `noAudio`): Tidewater's soundscape and the arcade's in the one context, metered, and since today recorded. **In every run: no fault of the sound's, no page error, and no event that the sound neither answers nor has a stated reason to leave silent.**

| Asked to check | What the game published | The run, and what answered |
|---|---|---|
| Dolphin: swimming, diving, breaching, landing | `kick`, `surge:tier`, `dive:start`, `burst`, `dive:end`, `air:start`, `air:apex`, `entry`, `jump` (01) | three whole outings (505, 508 and 463 kicks, each with its stroke: 1,476 of 1,476; the surge's tiers up and down); `verb-flat` (two leaps from tier 2 to 3.5 and 3.7 m, each ending in a flat entry: the slap, and its bubbles below) |
| Underwater transitions and acoustics | the listener's depth; `deep:layer`, `deep:touch` (19) | 19's tour to 19.7 m and back (a PASS by the lab): the weight of water from 0 at the surface to full by 16 m, the temple's own air from 0.33 at 12 m to 1 inside, both back to 0 at the surface; **`deep:touch`, 23 times, each a knock of stone: the first time this event has sounded in a page.** 19's wall at burst speed: 10 knocks. (The mixer following the listener through the surface was read by 09 on 2026-12-21 on two of my trees: half way across 0.02 to 0.03 s later, 0 % of 2,000 looks disagreeing) |
| A skim | `flight:skim`, `state().flight.skim` (18) | **new today: 14.3** |
| Flying animals | `bird:takeoff`, `bird:beat`, `bird:gust`, `bird:vault`, `bird:rest`, the `bird` block (05) | the Pteranodon, 176 s in the air (a PASS): 37 strokes, 6 gusts, the vault, each with its sound, its first sample 50 to 58 ms after the event. The monarch, 177 s in the air (a PASS): 34 gusts, each with its gust (one about every five seconds), and its two flutters. Nothing spoken to either (a player flying is asked nothing) |
| Music | `outing:start`, `outing:segment`, `event:accept`, `event:end`, `outing:peak`, `outing:glide`, `outing:end`, `surge:tier`, the kick's tempo | read every five seconds through an outing: the bed at the start; ripple, swell and surge in with tiers 1, 2 and 3 and out when the surge falls; the events layer in at each `event:accept` and out at its end; the peak layer with `outing:peak`; at `outing:glide` the bed down to a third and the glide layer up; everything out over ten seconds from `outing:end`; the tempo following the kick (140 to 136.8) |
| Outing progression and completion | `event:offer`, `mark:earned`, `place:arrive`, `place:first`, `tide:kept`, `outing:end` | in the regular player's outing: 4 offers, 4 marks, 16 places, the tide kept, the ending, each with its sound; the same in the other two (the newcomer's: 5 marks, 22 places) |
| Weather, wind, wildlife, the island | `world:time`, `world:weather`, `world:appearance` (08: 43 to 55 appearances an outing) | the arcade leaves these silent by design (section 6): the hour, wind, surf and birds are Tidewater's own soundscape, and 08 makes no sound. **Whether that soundscape follows 08's weather was not measured: the three mood runs were still queued (14.5)** |
| Seaplane engines, throttle, take-off, landing | `craft:engine`, `fly:throttle` (silent by design: the engine follows the telemetry), `craft:takeoff`, `craft:alight`, `craft:leave`; `telemetry()` | a sortie in the M.33 by body, sound on and recorded (a PASS): the starter and the catch; the engine's speed 0.07 at idle, 0.91 then 1.0 at full power, 0.68 in the cruise, 0.2 with the throttle closed; spray to 0.9 on the run and nothing from unstick; wind rising to 0.4 in the cruise; the touch at 118 km/h; the cooling tick on stepping off. Real output: take-off run -21.9 LUFS, cruise -33.0, peak -6.2 dBFS, nothing at full scale |
| Rowing | `row:*`, `stroke` | **not played on this build** (queued: 14.5). On 2026-12-20's: three rowed outings (section 6.3) |
| The six narration cues | | 14.4 |

**Nothing else in the merged build makes sound.** `kernel.sound.attach` is called once, by 06's module; no other file under `src/arcade/` outside `audio/` opens an audio context or starts a source.

### 14.3 A skim (new: the one missing connection found)

18's skim (too fast to alight, she brushes the water and stays in the air) keeps her `mode` at `air` and announces no alighting, and every water sound of mine followed `mode`: **a skim made no sound of water at all.** Now (`parts/seaplane.ts`, `3fcde69`, 8 checks): at `flight:skim { on: true }` one light bright touch; while `state().flight.skim.touching` is true the hiss of the water, harder the harder it pushes (`load`), and quick light slaps; a tenth of a second after she lifts clear, nothing; at `{ on: false }` one light skip, as at unstick. No wash and no lapping: she displaces nothing. Without 18's block the two events alone carry it. From sounds already in the build.

Played: 18's own script (`wt-trace.mjs … m33 arcade skim --real --kmh=200,280 --sea=calm`) with the probe: **14 skims at 198 to 288 km/h of 0.03 to 0.75 s each, each answered** (16 touches, 60 slaps); the script's own verdict `ok`. **Not in the game's actual output:** that script puts `noAudio` in every URL, so there is the arcade's sound alone, rendered from that flight's tape (it peaks where the take-off run's renders do). A request to 18 is in `REQUESTS.md`.

### 14.4 Narration in the game (the original and the Naturalist)

**All six cues have now been said in the game, at their moments** (four of them by both narrators; the flat line by the Naturalist and the swell line by George, with the other narrator's run of each in 14.5 if it was played).

| Cue | Said by | In which run (sound on, recorded, unless said) | When |
|---|---|---|---|
| start | George; the Naturalist | every outing | started in the call that heard `outing:start` (under a millisecond) |
| offer | George; the Naturalist | every outing | at the first `event:offer` |
| peak | George; the Naturalist | every outing | at `outing:peak` |
| way home | George; the Naturalist | every outing | at `outing:glide` |
| **flat** | the Naturalist | `verb-flat-sound-rec-nat-a`: **the first time in the game** | 800.2 ms after the second flat entry, as set |
| **swell** | George | `tiring-sound-rec-geo-a`: **the first time in the game** | in the call that heard the surge fall, 12.7 s into the first event |

The swell line is said when the surge falls a tier inside an event. In eight outings by the lab's regular and newcomer personas over three days the surge fell only in the rests (nine times in the newcomer's, none inside an event), so the line had never been said. A person does tire inside an event; `make/harness/sound-outing-tiring.mjs` is 02's outing unchanged, by a player who stops kicking for five seconds ten seconds into the first event. Played with the sound on and recorded (cut at 175 s, so the lab's verdict is "no outing reached its ending", which says nothing of the sound): the surge fell from tier 3 to 2 at 114.70 s, 12.7 s after `event:accept`, and George said "The swell is still there, if you want it." in that call. In the real output the line stands 8.3 dB over everything else and its last half second 11.0 dB: **better than section 13's scripted render, which had the end of this line under the music (-2.7 dB). In the game the fall of the surge that causes the line also takes the music's surge layer away.** The recogniser made out every word.

**A hand on the settings while a line was being read** (`cur-outing-sound-hand-a`: the same outing, started as a returning player with narration on and `george` saved; what happened is read from the recording of the real output):

| Done | What the real output shows |
|---|---|
| the narrator changed to `naturalist` 0.4 s into the start line | the whole of George's start line is there (its correlation with the clip 0.92, as in the run where nothing was touched): **finished by the voice that began it** |
| | the next three cues were read by the Naturalist; four lines in all, none said twice, none read by a stand-in |
| the game muted half a second into the offer line | the output is under -85 dB 0.18 s after it was last over -60, digital silence 0.08 s later, for 3.1 s; back at -35 dB within 0.08 s of the unmute |
| narration switched off half a second into the peak line | the clip is whole in the output until 0.80 s in, a third at 0.85 s, gone from 0.90 s: **the voice is out within a tenth of a second, and the game's level stays where it was** (-33 dB before, -34 after) |

New and returning players in a real browser, the set that fails to load, pause and mute by 09's own checks: 14.5.

### 14.5 The rest of the trial (added as the runs came in: the box's two play slots are shared, and one was held idle by another session's check from 12:04)

| Run | What it showed |
|---|---|
| **New and returning players** (`make/harness/narrator-returning.mjs`, a real browser, the game's sound on, no probe; 12:52; 11 of 11) | **Before the first click: no audio context, no driver, the sound's phase "waiting", and the state block already lists the narrators the build has whole sets for, with `narration` beside it (ids, a name for each, who will read, off).** After the click the arcade's sound runs in Tidewater's one context, narration off, nothing said. A returning player who saved narration on with `george`: the list before the click again, then on with `george` from the browser's own storage, nothing of the Naturalist's fetched. `naturalist` chosen: heard by the sound within 2.5 s with no reload, its six lines fetched; a reload keeps it. Narration off: the choice kept across a reload, the voice bus shut, the set not fetched. Levels (master 0.5, music 0.4, narration 0.6) are the sound's own gains at once and after a reload. No line was spoken (no outing was played). Reported and not judged: which narrator a player with no saved choice is given |
| **Pause** (09's `lab-pause`, 07's Astra Reference saved, the sound on and recorded; 12:54; PASS) | the menu held the bay (the session's clock stood still; held keys did nothing) and the arcade's world bus went 1 → 0, silent 0.27 s after the menu was seen open, with the master still 0.64 and music 0.8; back 0.33 s after it closed. **In the recording of the real output:** the swimmer's kicks (-30 dB each half second) stop with the menu; what goes on under it, at about -40 dB, is Tidewater's own sea, which 07 does not stop |
| **Mute** (09's `lab-mute`, the sound on; 13:05; PASS) | muted by the game's own key, the arcade's master went 0.64 → 0; unmuted, back to 0.64 |
| **A set that cannot be fetched** (`cur-outing-sound-fallback-a`: a returning player with `naturalist` saved and every request for `voice/naturalist/*.ogg` made to fail; the sound on and recorded; 45 s; 13:26) | the start line was read by George (`voice.start`; in the recording it is George's clip, correlation 0.92), counted as one cue fallen back; none of the Naturalist's files loaded; no fault, no page error, and the outing went on |

**Queued on the box and not yet played when this record was closed at 13:30 EST** (`trial-20261222/queue-8.sh`; each waits for the one free play slot): the swell line by the Naturalist; flat entries with George reading; Keel's tour in three of 08's moods (noon, moonlit, overcast), for what Tidewater's own soundscape does with the weather; five leaps with clean entries; the scull rowed out and back; the controls check (`sound-controls.mjs`); then 18's newest tip (`d0f82e8`, "open water": merged into the Mac's trial tree, clean but for `FLAGS.md`, sound 263 and flight 565 checks passing) copied in and its water flight with the probe. Their records will be in `trial-20261222/play/` on the box. **So on today's build these are not shown in the game: rowing, a clean entry, and anything about the weather.** (Rowing and clean leaps were played on 2026-12-20's build: section 6.3.)

### 14.6 The game's real output, measured, and what it showed (left as it is, for Lekan's ears)

`make/output-measure.py` takes a recording of everything that reached the loudspeakers in a play (`make/harness/tidewater-sound.mjs` with `SOUND_RECORD_TO`; Opus at 256 kbit/s) and finds each narration line in it by laying the shipped clip itself against the recording, in the band speech lives in (300 Hz to 4 kHz). From that correlation: how far the line stands over everything else sounding in that band at that moment. (A clip alone through the same resampling and coding reads 35 dB, so the figures below are not a ceiling.) A speech recogniser is run over the whole recording as well; **it made out every line said in every run, and it also "heard" thirty-odd phrases nobody said in the water and the music ("thank you", "thank you for watching"), which is how much its word is worth.** Its word times were 0.9 s early before the line that follows a splash, and are used for nothing.

| Run (real output) | Whole: loudness, peak, at full scale | start | offer | peak | way home |
|---|---|---|---|---|---|
| the regular player's outing, George | -28.5 LUFS (every half minute within 1.2 of it), -5.9 dBFS, 0 | 7.6 dB | 8.4 | 7.2 | **2.8** |
| the same with a hand on the settings | -28.5, -5.9, 0 | 7.4 (George) | (muted) | (switched off) | **2.0** (Naturalist) |
| a newcomer's outing, the Naturalist | -28.9, -8.0, 0 | 7.7 | 9.8 | 5.7 | **3.1** |
| two flat entries, the Naturalist | -28.7, -7.5, 0 | 8.3 | | | flat: 8.0 |

Each figure is the line over everything else across the whole of the clip, its pauses included, so it reads lower than section 13's (which compared a render with the line against one without); inside a line the first words stand 12 to 16 dB clear and the last ones 3 to 10.

**1. The way-home line begins in the same instant as the last event's mark sound.** 02 publishes `event:end`, `mark:earned` and `outing:glide` in one frame; the sound answers the mark with its chime and the glide with "Home is this way. Let the bay carry you." For the first 1.2 s ("Home is this way.") the line stands 2 dB over to 2 dB under everything else; from "Let the bay…" it is 6 to 10 dB clear. The same in all three outings, with either narrator. Section 13's scripted outing had no mark at that moment and read 15 dB: **a render of a script did not show what the game does.** Not changed. If it is wrong to the ear, the line can wait for the mark as the flat line waits for its splash (about 1.2 s; one constant).

**2. The loudest peak of an outing is a knock of stone, and it falls on that same line.** In all three outings the dolphin, following Luma home, met stone at 5.3 to 6.6 m/s between 2.7 and 6.2 s after `outing:glide`, at 1.5 m depth near (130, 224): 19's `deep:touch`, my knock. In the real output it is -5.9 dBFS, 2 dB over anything else in eight minutes, 2.6 s after the line begins (inside the Naturalist's reading, just after George's). The collision itself is a question for 08, 02 and 19 (`REQUESTS.md`, 2026-12-22); the knock's level was set before it had ever sounded in a page, and is not changed.

**3. The flat line and its splash, as the game played them.** The slap's loudest 50 ms comes 60 ms after the entry and 0.74 s before the first word, 4.2 dB over the line's own loudest 50 ms; by the first word the water has fallen 12 dB and the word begins at the level of what is left of it (-28 dB each); across its length the line stands 8.0 dB over everything else, 9.0 in its last half second of speech. The recogniser made out every word. Whether "The" is lost under the last of the bubbles is for an ear: `listen/` file 1.

**4. A tour of the ruins touches stone 23 times in a minute** (19's own passing route runs within 4 cm of it), and a body held against a wall knocks six times in a second. Each is one knock, by speed. Whether that is a rattle is for an ear: files 9 and 10 (renders).

### 14.7 For 07: the selector

`audio.narration` in the sound's state block (`parts/voice.ts` `narrationFor`; 5 checks): the ids this build has whole sets for, in order; the name to show for each; the one the next cue will really be read by; what was saved; on or off. **There before the first click, with no audio context** (read in the page: 14.5). The exact contract is in `COORDINATION/REQUESTS.md`, 2026-12-22, to 07: build the choice from the list and never from a fixed set. Nothing under `src/arcade/ui/` is touched by 06.

### 14.8 For Prompt 10: bringing the sound into the consolidated game

| | |
|---|---|
| What to merge | `game/06-sound` at its tip (`STATUS/06-sound.md` has the SHA). From `game-keel-v1`. `origin` has it only as far as `abf4ba0`; my commits after that are local. **Every commit before `3306739` breaks the game on boarding a craft with sound on: take the tip** |
| What a merge touches | 06's own folders and nothing else: `src/arcade/audio/`, `public/audio/arcade/`, `test/arcade/audio/`, `docs/arcade/06-sound*.md`. The one shared file is the generated `docs/arcade/FLAGS.md`: regenerate it (`npx tsx ../../tools/arcade/gen-flags.mjs` from `apps/tidewater-dolphin`). **No patch to re-apply and no file of another owner changed**: seven branches were merged over it today with that one conflict |
| How it comes alive | `src/arcade/modules.ts` finds `audio/module.ts` by its name; the module attaches one driver to `kernel.sound.attach` and reads the bus with `onAny`. **One driver, and nothing else in the merged build makes sound** (14.2). It starts in Tidewater's own audio context at the player's first click; under `?noAudio` it does nothing |
| What it reads, and from whom | events: 14.2 and `driver.ts` (`ANSWERED`, and `SILENT` with a reason for each; a test fails if the lists and the code disagree, and an event in neither is counted in the state block's `unknown`: none in any run today). State blocks, all optional: `bird` (05), `flight` with `damage`, `buffet`, `skim` (18), `flyCourse.ghosts` (04), `current.luma` (02). The craft in hand's `telemetry()`, `pose()`, `velocity()`. The place `temple`. Settings: `progress.section('sound')`, read from the live document each time. It writes nothing of anyone's. **A branch that is absent is simply not heard** |
| What it gives | state block `audio` (`narration`, `narrators`, `muted`, `phase`, `faults`, each part's state); `arcade.audio`; flags `soundProbe`, `soundTapeTo`, `soundAuto`, `soundQuiet`, `soundVoice`, `soundNarrator`, `soundPteroVoice` |
| Assets | `public/audio/arcade/`: `manifest.json`, `CREDITS.md`, 204 files (11.4 MB), all local, nothing fetched from a network while the game runs; three sounds are played in place from Tidewater's own audio folder |
| Tests | `npx tsx test/arcade.ts audio`: 262 checks on the branch, 263 in a tree with 07's sheet. In a served build: `make/harness/sound-controls.mjs`, `narrator-returning.mjs`, and any policy played with the game's sound on (`play.mjs --audio`, or `make/harness/tidewater-sound.mjs` copied into `tools/playtest/games/`, which also meters and records) |
| With 07 | the sheet's Sound switch is the kernel's mute seam; a card that pauses holds the sound's `world` bus (read by 09 on 2026-12-21 and again today: 14.5); the Narrator choice is 07's to build (14.7) |
| **Not to carry as it is** | the `voxcpm2` set and its place as the default (the note at the head of this record). It is 6 records in the manifest, 6 files (143 kB), one entry of `NARRATORS` in `mix.ts` and one group in `parts/voice.ts`. Taking it out is a change of a few lines, which I will make on Lekan's word; until he decides, a consolidated build made from this tip has it as the default for anyone who turns narration on |
| Known, and not the sound's | 19's five waist-up checks fail in a merge with 09 (08's finding); the stone on the way home (14.6); the body-chosen Pteranodon never on offer in a merged tree (09's finding of 2026-12-21) |

### 14.9 What kind of evidence each thing has

| | |
|---|---|
| **Heard by a person** | nothing |
| **The game's actual output, recorded and measured** (today) | four outings and the start of a fifth, the flat-entry run, a sortie, and the runs of 14.5 marked "recorded": `listen/` files 1 to 7b and 11 on |
| **Played in the game, read from the sound's own state** (the probe, silent) | the skim, the ruins, both animals |
| **Rendered offline from a run's own tape** (the arcade's sound alone; not the game's output) | the skim, the ruins: `listen/` files 8 to 10, each named as a render |
| **The listening page only** | nothing in this section. (Section 13's comparison of the narrators, and the two-narrator sequences, are the listening page's; the way-home line's 15 dB there is what item 1 of 14.6 corrects) |
| **Tests on the stand-in** | 262 checks |

**Not verified.** Whether any of it sounds right. A skim in the actual output. On today's build: rowing, a clean entry, and what Tidewater's soundscape does with 08's weather (queued: 14.5). Any narration with the game's volume at full, on a phone or through Bluetooth. The Narrator choice made by a hand on a control (07's does not exist). **And sound is not complete:** six cues have been said in the game and the real output has been measured, but nobody has listened, the way-home line and the knock in 14.6 are open, and the default narrator of this tip is one I have not verified and will not.


## 15. One narrator, and the rest of Prompt 06 (2026-12-22, afternoon)

Lekan's brief of 2026-12-22, about 14:43 EST (kept word for word in the run folder, `INSTRUCTIONS-2026-12-22-b.md`): "I've made my final decision regarding narration. Use David by ElevenLabs exclusively. Disregard my previous instructions regarding VoxCPM2, the locally generated narrator and the multiple-narrator selection system. … David should be the only production narrator. Do not use VoxCPM2, George, Lily, Naturalist or another substitute narrator, including as an automatic fallback. If a recording fails to load, handle that gracefully without substituting another speaker. Keep previous assets and experiments archived. Do not delete anything. … The only player-facing narration setting should be Narration — On / Off. No narrator selection menu." And: finish the outstanding verification, in the actual playable game.

Sections 13 and 14 are left as they were written: they are the history of a build with a choice of narrator. Where they speak of a choice, a second set, a fallback voice, `?soundNarrator` or `audio.narration.saved`, this section replaces them.

### 15.1 What changed, in one screen

| | Before (the tip at `f7f02b0`) | Now |
|---|---|---|
| Who reads | three sets to choose from; `voxcpm2` the default; George read any cue the chosen set could not | one narrator: `voice.david.<cue>`, six clips in the core `voice` group |
| A clip that is not there | another voice read the cue | nothing is said for that cue, by anyone: counted (`audio.voice.missed`), said once in the console, the music left alone, play goes on |
| The player's settings | Narration on or off, its level, and a narrator | Narration on or off, and its level. `voiceOn` and `voice` are read exactly as before |
| A `narrator` in a save | read | left where it is, not read |
| `?soundNarrator` | a flag | gone (`FLAGS.md` regenerated: 25 flags on this branch) |
| The build's audio | 207 sounds, 204 files, 11.4 MB | **195 sounds, 192 files, 10.7 MB**. The other 189 records are identical to the build before, record for record |
| The earlier sets | in `public/audio/arcade/voice/` | moved byte for byte to `src/arcade/audio/archive/narrators/` with their eighteen records (`records.json`) and a README. Outside `public/`; nothing imports or fetches it |
| The line's level | -20 LUFS | **-17 LUFS** (15.5) |
| The way home | said in the same frame as the last event's mark | begins 1.3 s after the mark (15.5) |
| Stone met under water | every `deep:touch` a full knock | 15.5 |
| Sound checks | 262 in 7 files | **257 in 7 files** (the narrator's file is shorter: there is no choice to test; 8 checks are new) |

### 15.2 The voice: what it is, where the clips came from, and what was checked before it was used

**Located.** `~/Dev/misccomputerthings/tidewater-listen/david/` on the Mac: an audition another session made on 2026-12-21 at 21:43 EST, with a README, three listening files and `takes/`: six MP3s, one for each cue, and a `log.jsonl` of what was sent. Its record names the voice as "David - Raspy and Soft", id `WdZjiN0nNcik2LBjOHiv`, model `eleven_multilingual_v2`, with the direction this branch already keeps for narration (`make/narrator-direction*.json`: pause marks, the sentence imagined before and after each line, stability 0.42, similarity 0.75, style 0.18, speed 0.94, seed 20261220). Its README gives the cost as 99 credits.

**The id, verified with the service on 2026-12-22.** The service's library lists `WdZjiN0nNcik2LBjOHiv` under exactly that name: English, British, male, "old", use "narrative_story", listed since 2025-07-07, added by about 82,500 of the service's users, open to accounts on the Free plan. **It is a voice shared in the service's Voice Library by one of its users, not one of the service's own stock voices** (the account's own list of 21 stock voices does not contain it; the library's category for it is `high_quality`). Every clip's record in the manifest says so, and `CREDITS.md` credits it by the name the service lists it under.

**What its listing says, and what was measured because of it.** The library's own description of the voice is: "A national treasure, aged to perfection. Wise, knowledgeable, and respectful, with the timeless charm of a classic nature narrator." No owner is named. That wording trades on a likeness to a well-known broadcaster, the same one whose recordings the archived `voxcpm2` set was made from (section 14's note). This session does not put a real person's voice in the game, so before using the voice it measured whether this is that speaker: a speaker-verification model (SpeechBrain ECAPA-TDNN trained on VoxCeleb, and its ResNet-TDNN as a second opinion; the box's CPU), the six takes and the library's own preview against that broadcaster's narration, with pairs of known answer on the same material.

| Pair | ECAPA | ResNet |
|---|---|---|
| The broadcaster against himself (two halves of the reference) | 0.97 | 0.97 |
| Single six-second pieces of him against the other half | 0.72 to 0.89 | 0.74 to 0.88 |
| This voice against itself (the six takes against the library's preview) | 0.81 | 0.83 |
| **This voice against the broadcaster** (the takes; the preview) | **0.51; 0.49** | **0.52; 0.49** |
| Three other library voices that are plainly other men's own | 0.42 to 0.44 | 0.46 to 0.52 |
| Any two different library voices of older British men (1,711 pairs): middle, 95th, 99th percentile | 0.12, 0.33, 0.44 | 0.15, 0.37, 0.47 |
| The service's stock voice George against the broadcaster | 0.22 to 0.32 | 0.23 to 0.29 |

**What that shows:** to both models this is a different speaker from that broadcaster. It is the nearest to him of the eighty voices compared, by a small margin over other men's own voices of the same kind, and far below what the same speaker scores on this material (0.72 and up). It does not show how alike the two sound to a person, which nobody here can judge. The voice was not directed towards anyone: the six takes carry the direction written on 2026-12-20 for this game's own narrator, nothing was generated today, and no record, credit or label likens it to a person (a test holds that). Whether the listing's wording matters for a public release is Lekan's to weigh; it is in `DECISIONS.md` as his.

**The clips.** Made on the box by the pipeline every other narration clip went through (`make/generated.py --narrator=david --sole`: high-passed at 70 Hz, trimmed to the speech, levelled to -23 LUFS with a ceiling of -2 dB, Opus at 64 kbit/s), from those six takes, byte for byte the audition's (each take's SHA-256 is in its record). A speech recogniser (faster-whisper large-v3, CPU) heard every line word for word.

| Cue | Line | Seconds | Words a second | Cut at the tail | Heard as |
|---|---|---|---|---|---|
| start | The current is waiting. | 1.77 | 2.3 | 0.45 s, 42 dB down | match |
| offer | There is a line of light ahead. | 2.18 | 3.2 | 0.63 s, 35 dB down | match |
| peak | The water is with you. Take it. | 3.08 | 2.3 | 0.21 s, 37 dB down | match |
| swell | The swell is still there, if you want it. | 3.45 | 2.6 | 0.65 s, 30 dB down (the stray sound the audition's README mentions) | match |
| flat | The sea laughed. So can you. | 3.17 | 1.9 | 0.25 s, 34 dB down | match |
| glide | Home is this way. Let the bay carry you. | 4.83 | 1.9 | 0.18 s, 45 dB down | match |

The six together are 18.5 s, where George's were 10.9 and the Naturalist's 13.8: this is the slowest of the three readers by a wide margin. The music is held down for the whole of each line, so it is down for longer; the 25 s between lines stands. Whether the reading is calm, warm and restrained is for a person: what is measured is that the words are right, the pace is slow, and the marked pauses are there.

**Credits and the account.** No credit was spent today. The account read 8,426 of 10,000 left, on the service's Free plan, which asks for attribution (it is in `CREDITS.md` and in each record). Whether that plan covers a public release is to be settled with the service's terms before one; the records say so.

### 15.3 Nothing else can speak: how that is held

- **The manifest** has six records of class `voice` and they are the narrator's. No record of any class points into `voice/` but those six files.
- **On disk**, `public/audio/arcade/voice/` holds `david/` with six files and nothing else, so no other speaker's recording can be fetched from a build.
- **The code the game runs** (the sound's own source, without its archive, its workshop `make/` and the listening page) names no other narrator and has no choice of one. `test/arcade/audio/narration.ts` checks all three of these, and that the archive is there.
- **In the driver**, every sound that went to the voice bus in a whole run through all six cues was one of the six; with a clip made to fail, nothing at all went to the voice bus at its cue.
- **In a real browser** (15.7), every request the page made for the arcade's audio over five loads was recorded.

### 15.4 The settings, and 07

The sound reads `voiceOn` and `voice` from the live `sound` section of the progress document, as it did; a new save has narration off; a returning player's saved switch and level are kept. `audio.narration` in the sound's state block, there before the first click, is now `{ narrators: ['david'] or [], names: { david: 'David' }, chosen: 'david' or null, on }`, and `arcade.audio.narrators()` the same list: one entry when the build can speak, none when it cannot or before the manifest is read. The shape is the one 07 was given on 2026-12-22 at 11:10, so a sheet written to it (a choice only for two or more) shows no choice, whether or not its row is taken out. `REQUESTS.md` (2026-12-22 15:26) tells 07 the selector is cancelled, in Lekan's words. 07's interface was not touched.

### 15.5 Three changes to the mix, each with a measured reason

Lekan's rule in the morning was to keep the mix unless listening gave a concrete reason; in the afternoon, to "preserve completed work and the current mix wherever it already performs well" and to finish the items below. Nobody has listened. Each change here rests on a measurement of the game's real output, is one constant, and is listed for his ears (15.11).

**1. The way home waits for the mark** (`parts/voice.ts` `LINE_AFTER_PHRASE_S` = 1.3 s). 02's director announces the way home in the same frame as the last event's end and its mark. The line (-20 LUFS then) and the mark's bell (-21) began together, and in the three outings recorded in the morning "Home is this way." stood from 2 dB over to 2 dB under everything else for its first 1.2 s. The three marks have fallen 10 to 15 dB by 1.3 s after they begin. A line asked for while a phrase of progress is still ringing now begins 1.3 s after the phrase did; a phrase that has rung costs nothing; with the flat entry's own wait it is the longer of the two, not their sum. The scripted outing on the listening page was wrong in the same way the game was right: it put four seconds between the mark and the way home. It now sends them together, as the game does.

**2. Stone met again and again** (`parts/underwater.ts` `STONE`). 19 says `deep:touch` once for each meeting, and a body pressed along a wall meets it over and over: six times a second in 19's own wall route, 23 in a minute's tour, each a full knock. And the recording is all transient (its peak stands 22 dB over its loudness): at the 6.4 m/s of the dolphin following Luma home it was the loudest peak of a whole outing in the real output (-5.9 dBFS; the next was 2 dB down), where the design asks for one soft dull knock. Now: a touch inside 0.35 s of a knock is the same meeting and makes no new sound; one inside 1.6 s of the last is 6 dB lighter; the knock stops growing with speed at 5 m/s. Nothing is asked of 19, whose event is as it was.

**3. The narrator is read 3 dB up** (`mix.ts` `MIX.line` -17, was -20). Found after the first outing was played with him at -20. His voice sits low: 62 to 76 % of each clip's energy is under 300 Hz, where George's is 30 to 42 % and the Naturalist's 19 to 55 %. So at equal loudness the band that carries speech (300 Hz to 4 kHz) is 2.8 dB weaker than George's was and 3.0 weaker than the Naturalist's. In the game's real output, while words were being said (15.8 says how that is measured), he stood 7.4, 7.1, 4.5 and 7.5 dB over everything else at the start, the offer, the peak and the way home, where George in the morning had stood 13.7, 7.9 and 8.6 on the first three; at the peak, the busiest moment of an outing, he was under 3 dB over for 40 % of his speaking time. Three dB puts his speech band where theirs was. On small loudspeakers, which give little under 300 Hz, the difference at -20 would have been larger than these figures.

The flat entry's line was left as it is (15.8).

### 15.6 The queue of the morning, recovered (the build of section 14: trial `7fabab2`, 06 at `8bb9068`)

Section 14.5 closed at 13:30 with nine runs still queued for the one free play slot. All nine ran by themselves and ended by 14:40; each exited 0, with no fault in the sound, no page error, no event unknown to the sound and nothing over full scale. They were on the morning's build, so the lines in them are the earlier narrators'.

| Run | What it showed |
|---|---|
| `row-outing-sound-rec-b` (sound on, recorded) | **Rowing, in the game: lab PASS** (boarded, rowed out round the mark and back, stepped off, by body). 24 catches and 24 releases, each answered (`oar.catch`, `oar.release`), the hull's run rising and falling with the tier, boarding and leaving heard; every confirmation within 150 ms of the body (median 58 ms). Real output -25.2 LUFS, peak -3.9 dBFS, which is Tidewater's own soundscape (the arcade's peak was -12) |
| `verb-regular-sound-rec-a` (sound on, recorded) | **Clean entries: lab PASS** (four clean leaps of 3.0 to 3.5 m after the trial). Five entries, all five heard as `water.entry.clean`; each leap's dive, coil, burst, tear and apex heard once; every cue within 150 ms. -29.6 LUFS, peak -9.3 dBFS |
| `verb-flat-sound-rec-geo-a` (sound on, recorded) | Two flat entries, both heard as flat; the flat line said by George 0.8 s after the second. While words were being said it stood 11.1 dB over everything else. The splash was at its loudest 0.74 s before the first word, 5.0 dB over the line's own loudest 50 ms |
| `tiring-sound-rec-nat-a` (sound on, recorded; cut at 175 s by design) | The swell line said by the Naturalist as the surge fell a tier inside an event: 13.1 dB over the rest while speaking |
| `tw-tour-sound-noon-a`, `-moonlit-a`, `-overcast-a` (sound on, recorded) | 08's tour in three moods: lab "4 of 4" each. 6 or 7 touches of stone, 2 marks, 3 rivals beaten, 5 or 6 places found, each answered. **These do not show weather in the sound:** the tour is under water for most of its 45 s, where the surface is not heard; Tidewater's own bus read -44.6, -45.7 and -45.3 dB. The question was put properly in 15.9. Their loudest peak (-5.1 to -5.4 dBFS) was the knock of stone, as in the outings |
| `water-graze-probe-a`, `water-destroy-probe-a` (18's own `wt-trace … water --real`, with the probe) | 18's open water of 2026-12-22 (`d0f82e8`). Graze: 11 skims, each a touch and a skip, the hiss while she touched; nothing else of the water. Destroy: 7 skims, then `flight:failure` heard as a crack and `craft:mishap` as the mishap, and the engine and propeller run down. Nothing unknown to the sound |
| `sound-controls-a` | One audio context; both soundscapes reach the loudspeakers and nothing else; mute silences both and the state block says so; the master volume moves both; hidden and shown again: all pass |

### 15.7 The build of the afternoon, played in the game (the box, the AMD card)

**The build.** `06-sound-trial-20261222` (detached, on the Mac), merged forward from the morning's: 06 with 09 `85e4d57`, 01 `cd3e34e`, 02 `64e189a`, 03 `ec0ec28`, 04 `45b9362`, **05 `64d458d`**, **18-flight-polish `3af05cc`**, **19 `cf38fe4`** (the three that had moved since the morning), 07 `34a8366` (its committed tip: its approved design is uncommitted in its own worktree and is not in any merge) and 08 `a5b6b7f`. Only the generated `FLAGS.md` conflicted (76 flags). At `e0cc1bd` it had 06 at `2de0df4` (the narrator at -20); at **`44f2192`** it has 06 at `4ca629e` (the narrator at -17), five files different. On the Mac at `44f2192`: types pass, the sound's 257 checks pass, golden signals 23 of 23, flags current. The whole arcade suite at `e0cc1bd`: **3,712 pass and 6 fail, all six in 19's own underwater tests** (`glance.ts`, `hook.ts`, `route.ts`: the waist-up body's tour and the carved head; five were there in yesterday's merge, one in `hook.ts` is new; told to 19 and 10 in `REQUESTS.md`); kick-v2, local assets (712 files) and the lab's 59 planted runs pass.

**Served.** A second folder on the box, `~/tidewater-store/work/06-sound/trial-20261222b/`: `git archive` of the tree, **every one of its 4,099 tracked files checked by SHA-256 against the Mac** at `e0cc1bd` and again at `44f2192` (`files-44f2192.sha256`, `log/files-check-44f2192.log`), its own copy of the modules, Vite on **127.0.0.1:5468** (`server.pid`). The manifest it serves is the checkout's (same hash); `voice/david/start.ogg` is served as audio; the paths the earlier sets had answer with the page, not with audio. The morning's folder and its server on 5467 were left as they were.

**(Added 2026-12-23: every row below marked QUEUED was played by 20:09 that evening; what each showed is in 16.1, under this same build.)**

**The play slots.** The box's lab lets two plays run at once. One slot has been held since 12:04 by another session's check that looks idle (07's `approved-narrator.mjs`, pid 3150897: `REQUESTS.md`, 12:44 and 15:26; not mine to end). The other was shared by 05, 06, 18 and 19 all afternoon, and a run of mine waited between 2 and 30 minutes for it. The runs are queued most important first and go on by themselves (`queue-c3.sh`); the table says which had been played when this record was closed, and nothing in it is claimed for a run that had not.

| Run (in `trial-20261222b/play/`) | Build | What it showed |
|---|---|---|
| `cur-outing-sound-rec-david-a` (sound on, recorded) | `e0cc1bd`, line at -20 | **Lab PASS** (02's whole outing by body, the regular persona, 499 s). The narrator read the start, the first offer, the peak and the way home (`voice.david.*`; said 4, missed 0). No fault in the sound, no page error, nothing unknown, nothing over full scale; every confirmation within 150 ms (median 45 ms). The way home began 1.3 s after the mark. Stone was met once on the way home: one knock, and the outing's loudest peak was **-8.5 dBFS** (it was -5.9 in the morning, and it was the knock) |
| `cur-outing-sound-rec-david-b` (sound on, recorded) | `44f2192`, line at -17 | **Lab PASS** (497 s). The same four lines; said 4, missed 0; no fault, no page error. Peak -7.8 dBFS, nothing at full scale, -28.4 LUFS for the whole outing (it was -28.5): the narrator 3 dB up changes neither |
| `tiring-sound-rec-david-b` (sound on, recorded; cut at 175 s by design, so the lab says "no outing reached its ending") | `44f2192` | **The swell line, by the narrator, in the game:** the player stops kicking inside the first event, the surge falls a tier, and `voice.david.swell` is said in that instant. Start, offer and swell read; missed 0; no fault |
| the scripted outing, rendered offline (`renders/narrated-david-17/`) | `44f2192` | Not a play: the listening page's outing through the real driver, all six lines at -17: 0 samples clipped, peak -1.96 dB before the game's own volume (it was -2.04 with the set before) |
| `verb-flat-sound-rec-david-b` (sound on, recorded) | `44f2192` | **Lab PASS** (two flat entries, 3.6 and 3.5 m). Both heard as flat; **the flat line read by the narrator 0.8 s after the second**; start and flat read, missed 0; no fault, no page error. Peak -8.3 dBFS |
| `cur-outing-sound-missing-b` (the narrator's six files made to fail; sound on, recorded; cut at 45 s) | `44f2192` | **A recording that fails to load, in the game: nothing is said, by anyone.** Narration on, none of the six files could be fetched: the outing started, its start cue was counted as missed (`files` 0, `said` 0, `missed` 1), the sound had no fault, the page threw nothing, and play went on (47 kicks, each answered). **The recording was searched for every narrator's reading of every line** (this one's and the two archived stock voices'): none is in it |
| `narration-returning-b` (a real browser, the game's own sound on, saving on; no play) | `44f2192` | **13 of 13.** Before the first click: no audio context, no driver, and the state block already says one narrator and narration off. A new player: one context, narration off, nothing said, the six lines loaded. Narration turned on through the progress document: heard by the sound with no reload; kept by a reload, from the browser's own storage. **A save an earlier build wrote `george`, `naturalist` or `voxcpm2` into: narration stays on, the one narrator reads, the saved key is left exactly where it is.** Off: kept across a reload, the voice bus shut. Levels: the sound's own gains with no reload, and the same after one. **The network, over seven loads of the page: of narration it asked for the narrator's six files (seven times each, each answered 200) and for nothing of any other speaker or of the archive**; 51 audio paths in all, none failed. Nothing said, no cue missed, no fault, no page error |
| `lab-pause-sound-b`, `lab-mute-sound-b` (09's own checks, sound on, recorded) | `44f2192` | **Both lab PASS.** Pause: the menu held the bay and the world's sound (the world bus 1 → 0 with the master still at 0.64) and gave both back. Mute: the arcade's master 0.64 → 0, and back to 0.64 when unmuted. No fault, no page error. (As in the morning, 09's start for these checks has the arcade's sound in a context of its own; in every other run of today there is one context) |
| `deep-wall-probe-b` (19's wall route on its newest tip, the probe) | `44f2192` | **Lab PASS** (held against the wall for 9.7 s, first met at 8.99 m/s, never inside it). **Twelve touches of stone: eight knocks, four folded as the same meeting** (`audio.underwater`: `knocks` 8, `sameMeeting` 4); every one within 150 ms of the body; no fault, no page error |
| `deep-tour-probe-b` (19's tour, the probe) | `44f2192` | QUEUED when this record was last written: not played, nothing claimed |
| the morning's telemetry of those two routes through this build's driver (`renders/morning-tapes-new-driver/`; rendered offline, not a play) | `44f2192` | The wall, ten touches in a held push: ten knocks then, **six now, four folded**; the tour, 23 touches: 23 knocks then, **12 now, 11 folded** (most touches come as a pair, the nose and then the chest). The loudest peak of each render is 1.0 dB lower. Nothing clipped |
| `weather-sound-b` | `44f2192` | QUEUED when this record was last written: not played, nothing claimed (15.9) |
| `skim-probe-b`, `water-graze-probe-b`, `water-destroy-probe-b` (18's own script on its newest tip `3af05cc`, the probe) | `44f2192` | QUEUED when this record was last written: not played, nothing claimed. On 18's tip of the morning (`d0f82e8`) the graze and the destroy were played and heard (15.6) |
| `row-outing-sound-rec-c`, `verb-regular-sound-rec-b` (sound on, recorded) | `44f2192` | QUEUED when this record was last written: not played, nothing claimed. On the morning's build both passed (15.6) |
| `cur-outing-sound-hand-david-b` (the level, mute and narration off while a line is read) | `44f2192` | QUEUED when this record was last written: not played, nothing claimed |
| `lab-narration-david-b` (`sound-narration`: each line at its moment by the one narrator, nothing else spoken) | `44f2192` | QUEUED when this record was last written: not played, nothing claimed |
| `tw-fly-sound-rec-b`, `bird-ptero-probe-b`, `bird-butterfly-probe-b`, `sound-controls-b` | `44f2192` | QUEUED when this record was last written: not played, nothing claimed. On the morning's build each was played (14.5, 15.6) |
| `verb-regular-sound-{noon,moonlit,overcast}-b`, `cur-outing-sound-rec-david-newcomer-b`, `tw-tour-sound-*-b` | `44f2192` | QUEUED when this record was last written: not played, nothing claimed |
| the listening page in a real browser, light and dark (`play/listen-page-b/`; not a play) | `44f2192` | The section is "The narrator": the six lines, one Play button each, who reads taken from the build's own record, no selector anywhere, one narrated outing in the list, no other narrator named, no comparison and no audition. Of narration the page fetched his six files, as audio, and nothing from the archive or the audition folder. A line played. 6 of 6 in each scheme; the one console error is the page's missing icon (`favicon.ico`, as before) |

### 15.8 The narrator in the game's real output, measured

**How a line's clarity is measured.** The recording is everything that reached the loudspeakers (Tidewater's own soundscape and the arcade's). Each line is found in it by laying the shipped clip against it in the band speech lives in, 300 Hz to 4 kHz, and the share of the recording's energy there that is the clip gives how far the line stands over everything else. Section 14.6 gave that for the whole clip. **That figure marks a reader down for every pause** (in a pause the clip is silent and the bed is not), and this narrator pauses more than the earlier two, so `make/output-measure.py` now also gives the figure **while words are being said**: the clip's stretch in windows of a fifth of a second, keeping those where the clip itself is within 12 dB of its own loudest window, and for those the middle window, the lowest quarter, and the share of the speaking time in which the line is less than 3 dB over the rest. That is the figure to compare two readers by.

| Line, while words are being said: middle (lowest quarter; share under 3 dB) | George, the morning's build (-20) | The narrator at -20 | **The narrator at -17 (the build)** |
|---|---|---|---|
| The start | 13.7 (10.1; 0 %) | 7.4 (5.9; 17 %) | **12.2** (7.0; 17 %), and 11.2 (7.8; 17 %) in the second run |
| The first offer | 7.9 (7.2; 17 %) | 7.1 (5.2; 0 %) | **10.6** (8.0; 0 %), and 10.2 (8.0; 0 %) |
| The peak | 8.6 (8.0; 0 %) | 4.5 (1.7; **40 %**) | **6.3** (5.9; 0 %) |
| The way home | 3.5 (0.2; **44 %**), in the same instant as the mark | 7.5 (5.8; 7 %), 1.3 s after the mark | **8.5** (6.8; 0 %) |
| The swell | 13.1 (10.5; 0 %) by the Naturalist | | **11.2** (6.3; 0 %) |
| The flat entry | 11.1 (8.4; 17 %) | | **12.7** (10.1; 10 %) |

**What it shows.** At -17 the narrator stands where the earlier voices stood, a little under at the peak (6.3 against 8.6, and never under 3 dB), well over at the way home, which no longer begins under the mark's bell. One fifth of a second of the start line is under the rest in every run (the first word begins in the same instant as the tick that answers the body's calibration); it is the same in each of the three runs and is left for a person to hear (15.11).

**The splash before "The sea laughed. So can you."** In the game (`verb-flat-sound-rec-david-b`): the slap of the second flat entry is at its loudest (-16.5 dB over 50 ms) 0.75 s before the narrator's first word and has fallen 10.8 dB, to -27.3, when he begins. The line's own loudest 50 ms is -19.8, so the splash stands 3.3 dB over the loudest moment of the line it precedes (5.0 with George in the morning, whose line was 3 dB lower), and the line then stands 12.7 dB over everything else while words are being said. The wait of 0.8 s and the levels of the slap and its bubbles are as they were: nothing of this was changed.

### 15.9 Weather, the hour, wind, wildlife and the island: where they are in the sound

The arcade adds no sound of its own for the weather or the hour, by design (`driver.ts`: `world:time` and `world:weather` are in the list of events that are silent on purpose, each with its reason): the wind, the surf, the birds by time of day and the crickets at night are **Tidewater's own soundscape**, which reads the game's daylight, hour, wind speed and surf every frame and is not the arcade's to change. What the arcade adds to the world is its own: the monarch's meadow, the Pteranodon's air, water on a hull, the deep and the temple under water, a place found.

So "does the sound follow the weather" is the question of whether what 08's moods set reaches that soundscape. The morning's three tours could not answer it (they are under water). `make/harness/weather-sound.mjs` asks it properly: for each mood, in the game with its sound on, at the place a player starts, what 08 says of the mood, what Tidewater's soundscape was given, and what it put out for 24 s.

**QUEUED when this record was last written: not played, nothing claimed** (`weather-sound-b`). Until it has run, whether the wind and the hour of a mood reach the soundscape is not shown in the page on this build; three surface swims in three moods are queued after it to be listened to. By reading the code, the path is there: Tidewater hands its soundscape the game's wind speed, daylight and hour every frame (`vendor/tidewater/src/App.js`), and 08's `setMood` sets the hour and, where a mood has one, the wind (`world/bay/module.ts`). Reading code is not the same as its having been seen to work.

### 15.10 For Prompt 10: bringing the sound into the consolidated game (this replaces 14.8)

**Merge the tip of `game/06-sound`** (the SHA is in `COORDINATION/STATUS/06-sound.md`). There is no patch to re-apply and no file of another owner in it.

| | |
|---|---|
| What it touches | 06's own folders: `apps/tidewater-dolphin/src/arcade/audio/`, `public/audio/arcade/`, `test/arcade/audio/`, `docs/arcade/06-sound.md`, `docs/arcade/06-sound-research.md`. One shared file, the generated `docs/arcade/FLAGS.md`: regenerate it (`npx tsx ../../tools/arcade/gen-flags.mjs` from the app). In today's merges over 09, 01, 02, 03, 04, 05, 18-flight-polish, 19, 07 and 08 nothing else conflicted |
| One driver | 06's module is the only caller of `k.sound.attach`, and the arcade's sound runs in the audio context Tidewater's own soundscape makes (one context: checked in the page in every run with the sound on). Nothing else in today's merge opens an audio context. Under `?noAudio` the seam is closed and there is no `audio` state block |
| What it reads, and from whom | The kernel's bus (every event it answers is in `driver.ts` `ANSWERED`; every one it is silent for on purpose is in `SILENT` with its reason; anything else is counted in `audio.unknown`, which was empty in every run of today). State blocks, each optional: `flight` (18: `skim.touching`, `skim.load`), `current` (02: Luma's place), the fleet's active craft (03, 04, 05), the kernel's places (08: the temple). The player's settings: `progress.section('sound')`, the keys 07's sheet binds (`master`, `music`, `effects`, `quieter`, `pteranodonVoice`) and `world`, `voice`, `voiceOn` |
| What it gives | `arcade.audio` and the `audio` state block. For a settings sheet: `audio.narration` = `{ narrators, names, chosen, on }` with one narrator or none, there before the first click (15.4). For checks: `audio.muted`, `audio.phase`, `audio.faults`, `audio.voice` (`on`, `narrator`, `files`, `said`, `missed`, `last`, `speaking`), `audio.underwater` (`knocks`, `sameMeeting`) |
| Narration | One narrator. Off in a new save. The only settings: `voiceOn`, `voice`. No Narrator row in any sheet (07 is told). A clip that is missing is silence for that cue, never another voice |
| Assets | The whole of `public/audio/arcade/`: `manifest.json`, `CREDITS.md` and 192 Opus files (10.7 MB) in `butterfly/`, `engines/`, `moves/`, `music/`, `progress/`, `pteranodon/`, `rowing/`, `seaplane/`, `underwater/`, `voice/david/`. Three more sounds are played in place from Tidewater's own audio folder. **`src/arcade/audio/archive/` is not an asset:** it is outside `public/`, nothing loads it, a production build does not contain it, and it must not be copied into `public/` |
| Tests | `npx tsx test/arcade.ts audio`: 257 checks in 7 files (461 arcade on the branch). In a merged tree the narration file also checks 07's Narration switch and level against the keys the sound reads. Golden signals 23 of 23 with the sound in |
| In a browser, on a trial tree | `make/harness/narration-returning.mjs` (new and returning players, and every request the page made for audio), `sound-controls.mjs`, `weather-sound.mjs`; with the lab's player, the sound-on adapter `make/harness/tidewater-sound.mjs` (copy to `tools/playtest/games/`) and the policies `sound-narration.mjs` and `sound-outing-tiring.mjs` (copy to `tools/playtest/policies/`); 09's `lab-pause` and `lab-mute` with `--audio` |
| 09's acceptance table | Its `naturalist` step will say SKIP on this build, truly (there is no second set). `sound-narration` asks the same question of the one narrator and is offered to 09 (`REQUESTS.md`) |
| Recordings | The run folder's `listen/` (15.11 says what each is) |

**What a consolidated build should know is not settled by 06:** the account's plan and a public release; the listing's wording (15.2); whether the archived `voxcpm2` clips stay in the repository (they are in its history on the public remote since the morning); and that nobody has listened to any of it.

### 15.11 What kind of evidence each thing has, and what is left

| Kind of evidence | What has it, as of this section |
|---|---|
| Heard by a person | Nothing. The recordings are in the run folder for that |
| The game's actual output, recorded and measured | On this build: two whole outings with the narrator (four lines each), the swell line, the flat entry and its line, a start with his recordings made to fail, pause and mute. On the morning's build: rowing, clean entries, a sortie, the three under-water tours (15.6, 14.5) |
| Played in the game, read from the sound's own state and tape | On this build: 19's wall route (twelve touches, eight knocks, four folded). On the morning's build: 18's skim, graze and destroy, 19's tour, both flying animals (14.5, 15.6) |
| A real browser, the game's own sound on, no play | On this build: new and returning players with one narrator, and every request the page made for audio (13 of 13). On the morning's build: the controls (15.6) |
| Rendered offline through the real driver | The scripted outing with all six lines at -17 (no clipping); the morning's wall and tour telemetry through this build's driver (what the rule for stone does to real touches) |
| The listening page, in a headless browser | That it shows one narrator and six lines, fetches only his files and plays a line, in light and in dark |
| Tests on the stand-in | 257 checks: one narrator and nothing else in the build; a missing clip is silence; the wait for the mark; stone folded and capped; the level |

**For Lekan's ears** (`COORDINATION/HUMAN_TEST_ADDITIONS.md`, S33 on; the files are in the run folder's `listen/`):
1. **The narrator himself**: is the reading calm, warm and restrained, as asked? (file 01, the six lines alone; file 04, four of them in the game.)
2. **His level**: -17 is three over where the earlier voices were read, because his voice sits low. Is it right, or too much? (file 06: the offer and the peak at -20, then at -17.) The Narration level in the settings only turns him down from there.
3. **The way home**: the mark rings, then the line (file 05). Is 1.3 s the right wait, or does it now feel late?
4. **The first word of the start line** begins with the calibration tick (the start of file 03 or 04).
5. **Stone under water**: a touch is lighter than it was and repeated touches are folded. Enough, or now too little?


**Not verified, and remaining limits.**
- **Nobody has listened.** Every statement here about clarity is a measurement of energy in a band, not a judgement of how it sounds.
- **The runs marked QUEUED in 15.7 had not been played on this build when the record was last written.** They are running by themselves on the box (`trial-20261222b/queue-c3.sh`, `log/queue-c3.log`); `PROGRESS.md` in the run folder has the command that reads them.
- **A skim has still not been recorded from the game's actual output.** 18's flight script runs with the sound's output closed (`noAudio`); the request to 18 of the morning is unanswered. What exists is the sound's own tape of those flights, and renders from it.
- **07's approved design is not in any merge** (it is uncommitted in 07's worktree), so the settings sheet a player will see has not been tried against this build; 07's committed sheet has no Narrator row and its Narration switch and level write the keys the sound reads.
- **Six of 19's own checks fail in the merged tree** (15.7); they are not the sound's and were not looked into here.
- **The account's plan** (Free: attribution, in `CREDITS.md`) **is not settled for a public release**, and the library's wording about the voice is Lekan's to weigh (15.2).
- **The listening page** was opened in a headless browser in both colour schemes and one line was played on it (15.7); nobody has looked at it or listened on it.

## 16. Recovery, the final combination, and the flights heard (2026-12-23)

Lekan's brief of 2026-12-23, about 02:40 EST (word for word in the run folder, `INSTRUCTIONS-2026-12-23.md`): recover what the afternoon's queue left and say of each run whether it finished, failed, was blocked or never started, without counting a queue's exit as a pass; finish only what is missing, invalid or materially affected, on a separate pinned trial with the final 05, 18 and 19 and 07's approved interface; record 18's flights with the sound on and check the recording against the contact times; verify the Narration switch alone against 07's sheet, old saved levels included; update the handoffs. No synthesis, no new recordings, nothing in the archive touched.

### 16.1 The afternoon's queue, recovered (build `44f2192`: 06 at `4ca629e`)

`queue-c3.sh` ran to its end at 20:09 on 2026-12-22. Nothing was still running, nothing was blocked and nothing was left unstarted: every run named in 15.7 as QUEUED was played. **The build they ran on is established three ways:** each line of `log/queue-c3.log` names it; the box's checkout was checked again on 2026-12-23, all 4,099 tracked files against the Mac's list for `44f2192` (`sha256sum -c`: identical), and its server is the process started at 15:21 that day; and the tools the lab's own record would have used to name the build were not given a manifest, so the lab's reports say "not recorded", which is why the first two matter. Every run below exited 0; what counts is each one's own verdict and its sound record.

| Run | The lab's or the check's own verdict | The sound's record |
|---|---|---|
| `deep-tour-probe-b` (19's tour by keys) | **PASS** (the tour in 69 s, to 19.7 m, under the roof, no leg given up) | no fault. 27 touches of stone: 13 knocks, 14 folded as the same meeting; each knock within 150 ms |
| `weather-sound-b` | **4 of 5; the one failure was the check's own mistake** (16.2) | one context in every mood, no fault, nothing over full scale |
| `skim-probe-b` (18's skim piece on `3af05cc`, the probe, sound output closed) | 18's script exited 0 | 10 skims, each a touch and a skip; **18 `flight:damage` events, each answered with the airframe's crack** (asked of 18: `REQUESTS.md`) |
| `row-outing-sound-rec-c` (sound on, recorded) | **PASS** (boarded, rowed out and back, stepped off, by body) | 24 catches and 24 releases answered; -25.3 LUFS, peak -4.4 dBFS, nothing at full scale |
| `verb-regular-sound-rec-b` (sound on, recorded) | **PASS** (four clean leaps of 3.0 to 3.4 m; every cue within 150 ms) | five entries, all heard as clean; -29.6 LUFS, peak -9.2 dBFS |
| `water-graze-probe-b` (18's water piece, the probe) | exited 0 | 10 skims answered; 3 damage cracks |
| `cur-outing-sound-hand-david-b` (a hand on the settings during lines; sound on, recorded) | **PASS** (the outing) | the level written 0.4 s into the start line: the voice bus at 0.4 within 0.6 s. The game muted 0.5 s into the offer: the master at 0.019 after 0.15 s and 0 after; back at 0.48 half a second after the unmute. Narration switched off 0.5 s into the peak: the bus at 0.02 half a second later, the line gone from the recording. **One thing not explained by this run** (16.2) |
| `lab-narration-david-b` (`sound-narration`) | **PASS: "the narrator (david) read start, offer, peak, glide at their moments; nothing else was spoken and no cue was missed"** | no fault |
| `tw-fly-sound-rec-b` (the sortie; sound on, recorded) | **PASS** (boarded, cast off, took off, flew out and back, alighted, taxied in, stepped off, by body, no mishap) | starter and catch, the slap of unstick, the touch of alighting; 253 s, -28.1 LUFS, peak -6.2 dBFS |
| `bird-ptero-probe-b` | **PASS** (176 s in the air, nothing asked) | 115 strokes and the vault answered; nothing spoken |
| `bird-butterfly-probe-b` | **FAIL: "it was in the air only 76 s of 180"** | no fault in the sound: 29 landings and 10 gusts, each answered. The failure is the monarch's flight in that build (05 at `64d458d`), not the sound's: told to 05, and flown again on 05's final tip (16.4) |
| `sound-controls-b` | **9 of 9** | one context, both soundscapes, mute, the master, hidden and shown |
| `verb-regular-sound-{noon,moonlit,overcast}-b` (sound on, recorded) | "FAIL", with no reason: **not a result.** I cut each at 60 s to have the same swim in three moods to listen to; the policy's own pass needs four leaps after its trial, which 60 s does not hold | no fault; -29.5, -29.6 and -29.3 LUFS |
| `cur-outing-sound-rec-david-newcomer-b` (sound on, recorded) | **PASS** (the newcomer's outing, 569 s) | four lines by the narrator, missed 0. While words were being said he stood 11.9, 9.4, 10.6 and 9.9 dB over everything else. 25 touches of stone: 5 knocks, 20 folded |
| `water-destroy-probe-b` (18's water piece to a wreck, the probe) | exited 0 | 8 skims; `flight:failure` answered with the crack and `craft:mishap` with the mishap |
| `tw-tour-sound-{noon,moonlit,overcast}-b` (sound on, recorded) | **"4 of 4"** each | 2 or 3 knocks of stone each; peak -6.5 to -6.6 dBFS (it was -5.1 to -5.4 on the morning's build, and it was the knock) |

### 16.2 What the recovered runs showed that needed looking into

1. **The weather check failed on one point, and the fault was the check's.** It asked that Tidewater's own soundscape be given the bay's hour. Tidewater's own `App.js` never hands its soundscape an hour: it hands it daylight (one minus the game's night), the wind's speed and the surf, and the soundscape works an hour out from the daylight. The check now judges daylight. What that run had already read: **in every mood the soundscape was given the wind the bay reported (3.5 m/s at noon and by moonlight, 7 in the evening, in haze and under overcast), a surf to match (0.30 and 0.57), and daylight of 1 by day and 0 in the moonlit mood.** So the weather and the hour of 08's moods reach the sound. What it then put out differed little: an energy mean of -40.3 to -39.2 dB at the start place over 24 s, a spread of 1.1 dB between moods where one mood's own seconds vary by 9 to 12 with the gusts. The arcade adds nothing of its own for weather, by design; whether the difference between a noon and an overcast bay is enough to hear is for a person (listening file 15, the same swim in three moods).
2. **The mid-line run left one reading unexplained.** After narration had been switched off and on again during the peak line, the next line (the way home, 131 s later) began with the voice bus reading 0.054 where the saved level was 0.4; in every other run the bus was at its level when a line began. The line itself was in the recording at the level expected of 0.4, since it waits 1.3 s for the mark. The sound's own state says narration was on throughout those 131 s. The hook now keeps the two seconds before each line's beginning, so the next run says what happened (16.4).
3. **The monarch** (above): 05's.
4. **Eighteen cracks in one skim** (above): asked of 18.

### 16.3 The pinned trial of 2026-12-23

A separate worktree, `06-sound-trial-20261223` (detached, never a branch; the afternoon's `06-sound-trial-20261222` at `44f2192` is left as it was):

| In it | Revision |
|---|---|
| 06 Sound | `fa3310a` at `1b76ec2`; **`b070863` at `bdd72c9`** (the fix of 16.4) |
| 05 Bird | `eaa3b78` (its final tip; the afternoon had `64d458d`) |
| 18 Flight | `trial/18-flight-polish-red` `49cc53c`: `game/18-flight-polish` `b8815f7` with the red M.33 (the afternoon had `3af05cc`) |
| 19 Underwater | `b4cb133` (the afternoon had `cf38fe4`) |
| 07 Glass | its committed tip `34a8366` **and its approved interface as it stood, uncommitted, in 07's worktree at 02:50 EST**: the 72 files it had changed or added, copied byte for byte into this tree only (their SHA-256: `docs/arcade/06-sound-trial-07-approved-snapshot.sha256` in the trial tree; the list's own hash begins `619716191ce8cc34`). 07's worktree, index and branch were not touched |
| 09, 01, 02, 03, 04, 08 | `85e4d57`, `cd3e34e`, `64e189a`, `ec0ec28`, `45b9362`, `a5b6b7f`, as before |

No merge conflicted but the generated `FLAGS.md` (77 flags). On the box it is `~/tidewater-store/work/06-sound/trial-20261223/`, served on **127.0.0.1:5469**; every tracked file was checked by SHA-256 against the Mac at `1b76ec2` (4,170 files) and again at `bdd72c9` (4,172), and the server was restarted after the second copy.

**Checks on the Mac.** Types pass at both. The whole arcade suite at `1b76ec2`: **3,777 pass, 6 fail.** Golden signals 23 of 23, kick-v2, local assets (774 files), the lab's 59 planted runs, flags: pass. The sound's own checks at `bdd72c9`: **263 pass, 1 fail.**

**The six failures, classified:**
- **One is the new check that 07's sheet shows only the switch for narration.** With narration on, the approved sheet's `gearSections()` still has `voice` ("Narration level"). It is 07's to take out; nothing in the sound depends on it (16.6; `REQUESTS.md`, to 07).
- **Five are 19's underwater checks** (`hook.ts`, one; `route.ts`, four: the waist-up body's tour and the carved head). **They are not 19's alone and not 08's:** a detached copy of 19's tip by itself passes all 345 of its underwater checks; with 08, 02, 05 and 18's red trial merged one at a time it still passes all 345; **merging 09-lab `85e4d57` makes the five fail**, and 06 adds none. So they are a combination of 19's tests with 09's tree (19's tests drive their divers through files under `tools/playtest/` that 09's branch also carries). Told to 09 and 19 with the logs (`REQUESTS.md`). Yesterday's sixth, in `glance.ts`, is gone with 19's corrected routes.

### 16.4 Played on the pinned trial (the box, the AMD card)

Two builds of the one trial, and each run says which it was on: `1b76ec2` (06 at `fa3310a`) until 03:35, **`bdd72c9` (06 at `b070863`) from 03:39**. They differ by one thing in the game: the fix below. Nothing of another session's shared the free play slot for most of the night; the other slot is still held by 07's idle check (since 12:04 on 2026-12-22).

**A fault found by playing, and mended.** With the hook keeping the two seconds before each line (`cur-outing-sound-hand-david-d`, on `1b76ec2`): narration was switched off half a second into a line and on again three seconds later. The sound knew narration was on, and **the voice bus still read 0, 0.6 s later and 3 s later**; it stayed at 0 until the next line began, a minute and a half on, and only then began to open (0.135 at that instant, 0.304 the second time). In the recording the first tenth of a second of that line is 6 dB under the rest of it, the second 1.6 dB, then level. The cause is the browser's, and the sound's to allow for: a gain's fade is not run while nothing is playing through the node, so a level set with a fade while the voice bus is idle (narration back on; a level changed between two lines) only starts when the next line's sound arrives. The afternoon's run had shown one such reading (16.2, item 2); this is what it was. **The mend** (`b070863`): as a line is asked for, the voice bus is put at its level as a step (`graph/core.ts` `snapBus`); nothing is sounding in it then. It is not a change to the mix: every line was always meant to begin at its level. **Verified in the game** (`cur-outing-sound-hand-david-e`, on `bdd72c9`): the same hand on the settings, and each line that follows narration coming back begins with the bus at 1.

| Run (in `trial-20261223/play/`) | Build | The lab's or the check's own verdict, and the sound's record |
|---|---|---|
| `flight-graze-sound-rec-b`, `flight-long-sound-rec-b`, `flight-destroy-sound-rec-b` (18's own script, the red M.33, sound on, recorded) | `1b76ec2` | 18's assertions pass in all three, the red model's included. Each recording checked against its contact times: 16.5 |
| `cur-outing-sound-rec-david-d` (sound on, recorded) | `1b76ec2` | **Lab PASS** (the regular outing, 502 s). **Five lines by the narrator in one outing**: start, the first offer, the swell, the peak, the way home; missed 0. No fault, no page error, one context, nothing over full scale, every confirmation within 150 ms. Peak -8.1 dBFS |
| `tiring-sound-rec-david-d` (cut at 175 s by design: the lab says "no outing reached its ending") | `1b76ec2` | Start, offer and the swell line read; missed 0; no fault |
| `verb-flat-sound-rec-david-d` (sound on, recorded) | `1b76ec2` | **Lab PASS** (two flat entries). Start and the flat line read; no fault |
| `cur-outing-sound-hand-david-d` (narration off and on again, and mute, during lines) | `1b76ec2` | **Lab PASS** (the outing). **Found the fault of this section:** after narration was switched on again the voice bus read 0 until the next line began, and that line faded in |
| `cur-outing-sound-hand-david-e` (the same, on the mended build) | `bdd72c9` | **Lab PASS.** Narration off half a second into a line: the bus at 0.002 half a second later. On again: **the next line begins with the bus at 1** (twice). Mute half a second into a line: the master at 0.03 after 0.15 s, then 0; back at 0.48 half a second after the unmute. Five lines asked for, missed 0. In the recording the line after the return is level from its first tenth of a second (-1.4, +0.8, +0.4 dB against the rest of it; before the mend -6.0, -1.6, -0.7) |
| `verb-flat-sound-rec-david-e` (sound on, recorded) | `bdd72c9` | **Lab PASS.** Start and the flat line; the splash at its loudest 0.75 s before his first word, 2.9 dB over the line's own loudest moment, and 11.8 dB down when he begins |
| `cur-outing-sound-rec-david-e` (sound on, recorded) | `bdd72c9` | **Lab PASS** (510 s). **Five lines again** (start, offer, swell, peak, way home); missed 0; no fault. Peak -8.3 dBFS, -28.3 LUFS, nothing at full scale |
| `tiring-sound-rec-david-e` (cut at 175 s by design) | `bdd72c9` | Start, offer, swell; missed 0; no fault |
| `narration-returning-d` was not played (the queue was stopped to bring the mend in); `narration-returning-e` (a real browser, sound on, saving on) | `bdd72c9` | **13 of 13**: nothing before the first click; a new player has narration off; on with no reload; kept by a reload; a save with `george`, `naturalist` or `voxcpm2` in it keeps narration on, the one narrator reads and the key is left; off kept; levels. **Over seven loads the page asked, of narration, for the narrator's six files and nothing else** |
| `narration-sheet-f` (07's approved shell in the page; `-e` stopped at the wrong page of the shell and is kept as it stopped) | `bdd72c9` | **10 of 11**; the eleventh is 07's Narration level row (16.6) |
| `deep-tour-probe-e` (19's tour of the ruins by keys, on 19's final tip) | `bdd72c9` | **Lab PASS** (the tour in 62 s, to 19.6 m, under the roof, no leg given up). 27 touches of stone: 12 knocks, 15 folded; each knock within 150 ms; no fault |
| `weather-sound-e` | `bdd72c9` | **4 of 4** (16.7) |
| `row-outing-sound-rec-e` (sound on, recorded) | `bdd72c9` | **Lab PASS** (boarded, rowed out and back, stepped off, by body). 24 catches and 24 releases answered; -25.5 LUFS, peak -4.2 dBFS, nothing at full scale |
| `verb-regular-sound-rec-e` (sound on, recorded) | `bdd72c9` | **Lab PASS** (four clean leaps of 3.1 to 3.3 m; every cue within 150 ms). Five entries, all heard as clean; -29.5 LUFS, peak -8.3 dBFS |
| `cur-outing-sound-rec-david-newcomer-e` (sound on, recorded) | `bdd72c9` | **Lab PASS** (the newcomer's outing, 579 s). Five lines by the narrator, missed 0; seven touches of stone: one knock, six folded. Peak -7.9 dBFS, -28.5 LUFS |
| `bird-ptero-probe-e` | `bdd72c9` | **Lab PASS** (176 s in the air, nothing asked). 110 strokes and the vault answered; nothing spoken |
| `bird-butterfly-probe-e` (on 05's final tip) | `bdd72c9` | **Lab FAIL: "it was in the air only 84 s of 180"** (76 s on the afternoon's build). No fault in the sound: 29 landings and 14 gusts, each answered; nothing spoken. Not the sound's: told to 05 and 09 (`REQUESTS.md`). 05 said of the same policy on 2026-12-22 that its synthetic body draws the wings in near the ground and the monarch then settles, as built |
| `tw-fly-sound-rec-e` (the sortie; sound on, recorded) | `bdd72c9` | **Lab PASS** (boarded, cast off, took off, flew out and back, alighted, taxied in, stepped off, by body, no mishap). Starter and catch, the slap of unstick, the touch of alighting; 252 s, -28.2 LUFS, peak -6.6 dBFS |
| `lab-narration-david-e` (`sound-narration`) | `bdd72c9` | **Lab PASS: "the narrator (david) read start, offer, peak, glide at their moments; nothing else was spoken and no cue was missed"** |

**The six cues, by the narrator, on the final combination.** The regular outing read five in one play, twice (start, the first offer, the swell, the peak, the way home); the flat entry's line was read in `verb-flat`. While words were being said he stood, over everything else: at the start 12.0 to 14.0 dB; at the first offer 8.7 to 9.2; at the swell 7.4 to 9.1; at the peak 12.9 to 14.1 as the middle, with two fifths of his speaking time under 3 dB in two outings (the surge's own tier sound comes half a second into that line); at the way home 8.1 in the regular outing and 5.0 in the newcomer's; at the flat entry 10.7 (16 readings in four runs on `bdd72c9`). The splash before the flat line was at its loudest 0.75 s before his first word and had fallen 11.8 dB when he began. No cue was missed in any run and nothing else was ever spoken.

### 16.5 The flights, heard: 18's own script with the sound on, the red M.33, recorded

**How.** 18's `wt-trace.mjs` at `b8815f7`, not edited: `m33 arcade water --real --audio --expectModel=m33-porco-rosso.glb --kmh=200 --sea=calm`, with `--variant=graze` (a dry pass, a shallow contact, a held descent, a pull-away, repeated touches of the waves), `long` (the ring a degree under the horizon for thirty seconds: the sustained skim) and `destroy` (the same as graze, to a wreck), and `--flags=m33Livery=porco-rosso&soundProbe&soundTapeTo=<port>`. The red aircraft is chosen by that livery flag; my first flight left it out, 18's own assertion of the model failed it, and it is kept as a flight in the blue aircraft and not counted. The script opens its own page and clicks the start itself, so the sound-on adapter's meter and recorder are put in by a preload (`make/harness/sound-capture-preload.mjs`: every browser context the process makes is given the meter as an init script). **What is recorded is everything that reached the loudspeakers**, Tidewater's own soundscape and the arcade's.

**Is the output live.** In all three: one audio context, with both soundscapes connected to its destination and the arcade's sound in Tidewater's own context; the recording is not silent (-32 dB median, the arcade's own -35, Tidewater's -47); the sound had no fault and the page threw nothing. 18's assertions passed in all three, the model's included.

**The recording against the contact times** (`make/flight-output-check.py`). The tape is the sound's own record of each `flight:skim`. The shipped touch (at the skim's playback rate) and the skip are laid against the recording, as a narration line is; every place the touch lies in the whole recording is found first, and those are paired in order with the tape's contacts.

| | graze (`flight-graze-sound-rec-b`) | long (`flight-long-sound-rec-b`) | destroy (`flight-destroy-sound-rec-b`) |
|---|---|---|---|
| Contacts on the tape | 8 | 11 | 11 |
| Touches found in the recording | 8, each paired with a contact | 11 | 11 |
| A touch with no contact (a sound that should not be there) | none | none | none |
| The touch's correlation with the clip (the rest of the recording reads 0.06) | 0.60 to 0.74 | 0.46 to 0.75 | 0.41 to 0.80 |
| **Late?** From one contact to the next, how far the recording and the tape move apart | 0 to 10 ms | 2 to 12 ms | 1 to 11 ms |
| The skip that ends a contact, against the tape's time for it | -5 to +24 ms | -18 to +32 ms | -15 to +30 ms |
| The hiss while she is in the water (2.5 to 9 kHz, over the second before) | +9 to +22 dB | +8 to +22 dB | +5 to +22 dB |
| **Lingering?** Ten dB under its most, after the contact ends | 0 to 0.26 s | 0 to 0.24 s where nothing else followed | 0 to 0.22 s where nothing else followed |
| The loudest sample around a contact | -7.0 to -5.6 dBFS | -7.7 to -6.0 | -6.9 to -5.2 |
| **Clipping?** Samples over full scale, by the page's own meter | 0 | 0 | 0 |
| **Ordinary flight** (the 20 s before the first contact): any touch found | none | none | none |
| **After a pull-away** (from the end of a contact to the next): any touch found | none in 18.6 s and 7.5 s | none | none in 19.4 s |

- **Missing:** nothing. Every contact has its touch and its skip in the recording.
- **Late:** not by this measure. The absolute lateness of each sound against its event is measured in the page by the sound's own probe: every `flight:skim` sound within 150 ms of its event, the median about 60 ms. (The two clocks cannot be laid together to better than that over a whole flight: on a loaded box they moved apart by up to 0.4 s between contacts twenty seconds apart in the first flight.)
- **Lingering:** where the level after a contact stayed above what it was before, the tape says why in every case: the engine's revs had risen over the contact (the script throttles back to come down and opens up to go on: 0.4 to 0.75 of its revs around the first contact of the long skim), or another contact followed within a second and a half. No contact is left unexplained.
- **The destructive impact.** `flight:failure` and `craft:mishap` come 0.02 s apart. The crack (correlation 0.66) and the mishap (0.77) are both in the recording at that moment. The level goes from -38.7 dB in the two seconds before to -16.2 in the first second and is back at -37 two to three seconds after. **It is far the loudest moment of any recording:** the page's own meter has that flight's peak at -3.7 dBFS where a skim peaks at about -6.5, with no sample over full scale; the Opus recording of it reads -0.7. Nothing was changed: it is on the list for Lekan's ears.

**What this cannot say:** whether a skim sounds like one. Listening files 22 to 25 are these recordings.

### 16.6 Narration and 07's sheet: the switch alone

07 owns the interface. Lekan, 2026-12-23: "Only Narration On/Off may be visible for narration."

**The cross-branch test** (`test/arcade/audio/narration.ts`, the part that runs only in a tree that has 07's sheet) no longer uses a level control. It gives 07's `gearSections()` what this build's sound really gives a sheet (one narrator), puts a level an older sheet saved into the section directly, and holds: that building and reading every control rewrites nothing in the saved section and writes no narrator into it; that the Narration switch alone turns narration on and off in the keys the sound reads, leaving an old level as it was, which is then the level he is read at; and that **the sheet shows one control for narration, the switch, with narration off and with it on.** In the pinned trial the last of these fails: with narration on, 07's approved sheet still has `voice` ("Narration level"). The other three pass. No choice of narrator is offered (07's list has none of this build's ids).

**A save with the narration level at zero: flagged for a decision, and held as the build stands.** An older sheet could leave the level at 0. With only the switch visible, a player who turns Narration on then has a narrator who is enabled and silent, and nothing on the sheet can bring him back. As built, the sound reads a saved level as it is; two checks hold that so that changing it is a decision (the sound's own, and one through 07's sheet). The ways out are Lekan's to choose between: the sheet keeps a level after all; the sound treats a saved zero as not set when narration is switched on; or it is left. Nothing was changed.

**In the page, against 07's approved shell** (`make/harness/narration-sheet.mjs`; a real browser, the sound on, saving on):

| | |
|---|---|
| What is shown for narration, narration off | **The Narration row and no other** (the Sound tab's rows: Sound, Everything, Music, The bay the engines your own moves, Quieter, Narration, A voice for the Pteranodon) |
| The switch alone | Pressed: saved (`voiceOn: true`, no narrator written), and the sound has it with no reload (the voice bus at 1) |
| What is shown for narration, narration on | **Narration and Narration level.** This is the one check that fails: the level row is 07's to take out |
| An old save, loaded and the sheet opened | **Not rewritten:** a section with a level of 0.6 and `narrator: "george"` is exactly as it was put there |
| An old saved level | The switch pressed: the voice bus at 0.6, the saved level still 0.6, the old narrator key still there, the one narrator reading |
| An old saved level of zero | Not rewritten by opening. The switch pressed: narration on, the level still 0, **the voice bus at 0: enabled and silent.** Flagged; nothing changed |
| The network, over three loads | Of narration, the narrator's six files and nothing else; nothing of any other speaker or of the archive |
| The rest | Nothing said, no cue missed, no fault, no page error |

**10 of 11** (`play/narration-sheet-f/`, with three pictures of the sheet). The sheet was reached by the shell's own way to its Sound tab, not by pressing its gear.

### 16.7 Weather and the hour (15.9, completed)

By reading and by the page: Tidewater's own `App.js` hands its soundscape daylight, the wind's speed and the surf every frame, never an hour; 08's moods set all three. `weather-sound` on the afternoon's build (16.2) and again on the pinned trial:

| Mood | The bay: hour, night, wind, swell | What the soundscape was given: wind, daylight, surf | Tidewater's own output over 24 s at the start place |
|---|---|---|---|
| noon | 12.6, 0, 3.5 m/s, 0.25 | 3.5, 1, 0.30 | -40.7 dB (-45.7 to -36.1 from second to second) |
| evening | 17.4, 0, 7, 0.40 | 7, 1, 0.57 | -39.1 (-43.7 to -34.7) |
| haze | 15.2, 0, 7, 0.40 | 7, 1, 0.57 | -39.8 (-45.4 to -35.7) |
| overcast | 12.2, 0, 7, 0.85 | 7, 1, 0.57 | -39.4 (-43.6 to -35.3) |
| moonlit | 21.6, 1, 3.5, 0.22 | 3.5, 0, 0.30 | -40.5 (-46.4 to -35.4) |

**4 of 4 on `bdd72c9`:** every mood ran with one audio context and no fault; the bay shows the mood asked for; **day and night reach the soundscape** (daylight is one minus the bay's night in every mood, 0 only by moonlight); **the wind reaches it** in every mood. The two calm moods are about a decibel quieter in the mean than the three with wind (a spread of 1.6 dB), against 8 to 11 dB between one mood's own seconds. The same swim at the surface in three moods measured -29.5, -29.6 and -29.3 LUFS (16.1).

The arcade adds no sound of its own for weather, by design, so this is the whole of weather in the sound: what 08 sets reaches Tidewater's soundscape, and whether that is enough weather to hear is for a person (listening file 15).

### 16.8 For 09 and for 10: the handoff, updated (15.10 stands but for what is said here)

**For Prompt 10.** Merge the tip of `game/06-sound` (the SHA is in `COORDINATION/STATUS/06-sound.md`; its game code was last changed at `b070863`; `COORDINATION/STATUS/06-sound.md` has the current one). `origin` has the branch as far as `b070863` (pushed from the worktree at 03:37 on 2026-12-23, four minutes after that commit was made, and not by this session, which pushes nothing): that includes the fix of 16.4 and today's tests; it lacks one correction to a tool (`narration-sheet.mjs`) and this section of the record. Since section 15:
- **One change in the game:** a line always begins with the voice bus at its level (`graph/core.ts` `snapBus`, `parts/voice.ts`). No change to any level, sound, asset or event.
- **Tests:** `npx tsx test/arcade.ts audio`: 261 checks on the branch; **264 in a tree that has 07's sheet, where one will fail until 07's sheet shows only the Narration switch** (it names the control: `voice`, "Narration level"). That failure is the cross-branch contract Lekan set on 2026-12-23, not a fault of the sound.
- **Five failures you will see that are not the sound's:** 19's `underwater/hook.ts` (one) and `underwater/route.ts` (four), in any tree that has both 19 and 09 (16.3). 19 alone passes them.
- **Checked with the final tips of everyone** (16.3): 05 `eaa3b78`, 18 `b8815f7` with the red M.33, 19 `b4cb133`, 07's approved interface as it stood, 09, 08, 01 to 04. Only `FLAGS.md` needs regenerating.
- **A decision that is Lekan's, open:** a save with the narration level at zero and only a switch to turn narration on (16.6).
- **New tools for a trial tree** (all under `src/arcade/audio/make/`): `harness/sound-capture-preload.mjs` (the game's real output recorded in a page another owner's script opens), `flight-output-check.py` (a recorded flight against its contact times), `harness/narration-sheet.mjs` (narration in 07's approved sheet, in the page), and the corrected `harness/weather-sound.mjs`.

**For 09.**
- `lab-naturalist` still has nothing to judge; `make/harness/sound-narration.mjs` asks its question of the one narrator and has now passed twice in the page ("the narrator (david) read … at their moments; nothing else was spoken and no cue was missed"). Yours to take.
- 18's `wt-trace.mjs --audio` can be recorded and checked without editing it: `node --import ./tools/playtest/sound-capture-preload.mjs tools/playtest/policies/wt-trace.mjs … --audio --expectModel=m33-porco-rosso.glb '--flags=m33Livery=porco-rosso&soundProbe&soundTapeTo=<port>'` with `SOUND_RECORD_TO=<port>` and `make/tape-receiver.mjs` listening; then `make/flight-output-check.py`. The red aircraft needs the livery flag: without it 18's model assertion fails, rightly.
- The hook of the sound-on adapter now marks the two seconds before each line (the voice bus, the sound's switch, the saved switch and level, every 40 ms) and the bus after narration is switched on again. That is what found the fault of 16.4; a check that only reads state at the end of a run would not have.
- The five underwater failures in a merged tree come with your branch (16.3): the logs are in the run folder.
- A run cut short by `--seconds` says FAIL with no reason when its policy's own pass needs longer: three of mine did (16.1). Not a fault of yours; worth knowing when reading someone's queue.

### 16.9 What kind of evidence each thing has now, the recordings, and what is left

| Kind of evidence | What has it |
|---|---|
| Heard by a person | Nothing |
| The game's actual output, recorded and measured, on the final combination (`bdd72c9` unless said) | All six cues by the narrator; narration off and on again and mute during lines; the flat entry and its splash; rowing; clean entries; the newcomer's outing; the sortie; three flights of the red M.33 over open water against their contact times (`1b76ec2`) |
| Played in the game on the final combination, read from the sound's own state | 19's tour of the ruins; both flying animals; the lab-style narration check |
| A real browser, the game's own sound on, no play | New and returning players with one narrator and every audio request (13 of 13, both builds); narration in 07's approved sheet (10 of 11: the eleventh is 07's level row); the weather check (4 of 4) |
| On the afternoon's build only (`44f2192`) | Pause and mute by 09's checks, the missing-recording run, the controls check, 19's wall route, the three moods at the surface and under water |
| Tests on the stand-in | 261 checks on the branch |

**Recordings.** Today's are in the run folder `~/Downloads/Context Dumps/2026-12-23/Tidewater 06 Sound - recovery, final combination and flight audio (2026-12-23)/listen/`: **22** (five moments of the red M.33 compared: ordinary flight, a shallow contact, the sustained skim, a pull-away, the destructive impact), **23 to 25** (those three flights whole), **26** (the five lines of an outing on the final combination), **27** (narration off and on again, and mute, during lines, on the mended build), **28** (the flat entry and its line); and in its `from the build of 2026-12-22 (44f2192)/`, 10 to 17 (a hand on the settings, the missing recordings, the newcomer, rowing, clean leaps, three moods at the surface, the menu, the sortie). Yesterday's 01, 04, 05 and 06 are where they were, in `2026-12-22/Tidewater 06 Sound - David narrator and completion (2026-12-22)/listen/`; nothing about the narrator's clips or levels has changed since they were made. What to judge in each: `COORDINATION/HUMAN_TEST_ADDITIONS.md`, S33 to S46.

**Remaining failures and limits.**
- **Nobody has listened.** Every figure here is a measurement.
- **One check fails in a merged tree and is 07's:** the approved sheet shows a Narration level when narration is on (16.6).
- **Five checks fail in a merged tree and are a combination of 19's tests with 09's tree** (16.3).
- **The monarch's free flight fails the lab's own policy** on 05's final tip (84 s of 180 in the air); the sound has no part in it (16.4).
- **A decision is open, and it is Lekan's:** a save with the narration level at zero and only a switch (16.6).
- **For ears, nothing changed:** the wreck is far the loudest moment of any recording (16.5); every step of damage from the water is heard as the airframe's crack (asked of 18); at the peak the surge's tier sound comes half a second into the line.
- **Pause, mute by 09's checks, the missing-recording run, 19's wall route and the controls check were not played again on the final combination**: nothing they touch changed between `44f2192` and it, and mute during a line was. They stand under their own build.
- **07's approved interface is a snapshot of an uncommitted worktree** (16.3): when 07 commits, the combination should be checked once more against what was committed.
- **The account's plan and a public release, and the wording of the voice's listing** (15.2): as before, Lekan's.

## 17. The final decisions, the zero-level save, the final review and the handoffs (2026-12-23, morning)

Lekan listened on 2026-12-23 and approved the sound design, the music, the narrator, the effects and the mix as they stood at `7575291`. This section is what was done after that, under his brief of about 05:45 EST (kept verbatim in the run folder, `INSTRUCTIONS-2026-12-23-b.md`). **No level, sound, asset, cue or event of the approved sound is changed by anything here.** The earlier sections stand.

### 17.1 What changed, in one screen

| | |
|---|---|
| The branch | `game/06-sound`, local. Game code last changed at `b98e8679`; the tip is in `COORDINATION/STATUS/06-sound.md` |
| His three final decisions | **1.** The six existing recordings by the ElevenLabs library voice David are the only narrator: nothing was synthesised, auditioned or recorded, no other speaker is in the build, and the locally trained set stays where it was, archived and untouched. **2.** Narration is off in a new save and the only narration control a player is meant to see is the switch (the sound's side of that was already so; 07's sheet still shows a level row: 17.2). **3.** The zero-level save: done (17.2) |
| Change 1, to the save and not to any sound (`c79b2e2a`) | When the player switches narration on and the saved narration level is zero, the level is put back to 1 |
| Change 2, a defect found by the final review (`0b512a7f`) | The listener travels with the craft in hand while the camera is framing her, so a movement or a cut of the camera no longer bends the pitch of her own engine (17.4) |
| Change 3, to a list (`b98e8679`) | Two events of 07's interface, `settings:change` and `ui:theme`, are listed as silent by design with their reasons. Of the 68 kinds of event the merged game sent the sound over twenty-one plays, `ui:theme` was the only one in neither list |
| Tests | 281 sound checks on the branch (261 before); 485 arcade; golden signals 23 of 23; unit, controls, kick v2, local assets (644 files), flag list (25): all pass, run by hand at the tip |
| In a merge of everyone | `06-sound-trial-20261223` at `bcbf31d3`: the pinned trial of 16.3 with 06 at `0b512a7f` and 19 at its mended tip `9361d372`. Types pass; **3,818 arcade checks pass and 1 fails, which is 07's** (its sheet shows a "Narration level" row when narration is on); golden signals 23 of 23; kick v2. The five underwater failures of 16.3 are gone with 19's own mend (`ea38d9b6`) |
| Not changed | `mix.ts` levels, every file under `public/audio/arcade/` (195 sounds, 192 files, 10.7 MB), the narrator's six clips, the music, every cue and its timing |

### 17.2 A save with the narration level at zero

**The decision** (his words): "When a player deliberately switches narration from off to on and the saved narration level is zero, restore the default narration level of 1. Preserve existing nonzero levels. Never rewrite saves simply because Settings was opened. Respect master volume and mute."

**How it is done.** 07 owns the switch. Its sheet writes `voiceOn` into the sound section in place, saves, and publishes `settings:change { area: 'sound', key: 'voiceOn', value }` on the kernel's bus (`ui/sources.ts` `changed`, called by the Narration switch in `ui/logic/gear.ts`). That event with `value: true`, with the save agreeing that narration is on, is the player switching narration on, and it is the only thing the rule answers.

- `mix.ts` `narrationLevelAtSwitchOn(saved)`: the rule itself. A number at or below zero gives 1; anything else gives "leave it".
- `adapter.ts` `narrationSwitchedOn(progress, event)`: on that event, the level is put back **in the object that is in the document** (the one 07's sheet holds; never through `progress.section()`, which would put a new object there and cut the sheet off from its own) and the document is saved.
- `module.ts`: one listener on the bus, set up before the module looks for a browser or for `?noAudio`, because it is a rule about the save and not a sound. The state block counts `levelsRestored`.
- `readSettings` is unchanged: reading a save raises nothing. So loading a save, and opening the sheet, write nothing; and **a save that already has narration on at zero reads exactly as it was left, enabled and silent, until the player switches it off and on.** That last is what the decision's words give, and it is said here so that it is known: such a player sees the switch on, hears nothing, and gets him back by switching off and on.
- Master volume and mute are not touched: they are applied after the voice bus, as before.

**Tests** (`test/arcade/audio/narration.ts`). The raw legacy read is kept with its assertion as it was (a save with narration on at zero reads enabled and silent); only its words changed. New: the rule; then, through the module's own install with the kernel's bus and the game's progress document, a zero-level save loaded (no write), other settings and a switch-off and another owner's setting and an event the save does not agree with (none of them raises it), the switch (level 1 in the document and in storage, every other setting as it was), four levels above zero (kept; the sound writes nothing), a save with no level (given no key it did not have), a save already on at zero (untouched by loading; off and on brings it back), the master volume and the mute through the driver. With 07's sheet in the tree: 07's switch and its `changed()` are read from 07's own files (the test fails, naming them, if either changes); opening the sheet rewrites nothing and writes nothing to storage; the switch alone turns narration on and off; a level of 0.6 is kept; a level of zero is put back to 1 in the object the sheet holds and in storage.

**In the page** (`make/harness/narration-sheet.mjs`, 07's approved shell, the game's own sound on, saving on, a profile of its own; the box, on `5af592f2`): **17 of 18.** A zero-level save with the master at 0.4: opening the sheet rewrote nothing; the switch turned on put the saved level to 1, the voice bus at 1, `levelsRestored` 1; the master was 0.4 in the save before and after and the output's own gain was the same before and after; off and on again left it at 1 and put nothing more back. The 0.6 save: kept, `levelsRestored` 0. A save already on at zero: not rewritten by loading or opening, voice bus 0; off left the level at zero; on put it to 1 and opened the bus. Muted: the switch put the level back in the save, the output's gain stayed 0, and lifting the mute opened it. Of narration the page asked for the narrator's six files and nothing else, over five loads. The eighteenth check is the one that is 07's: with narration on its sheet shows "Narration level". **The same on the final trial build** (`bcbf31d3`, 06:50): 17 of 18 again, the same one failing.

**With 07.** `COORDINATION/REQUESTS.md`, 2026-12-23: the decision, what the sound does, the contract (which is only what its switch does today), and the one thing still asked of its sheet: take the level row out. 07 has not answered any entry of mine yet; its approved interface is still uncommitted in its worktree and unchanged since the snapshot of 16.3 (0 of 72 files differ, checked at 06:02).

### 17.3 The final review of the original requirements

Each was read in the code, then checked three ways where the thing allows it: the tests on the stand-in; **a seventh round of offline renders in real Chrome from the final code** (`0b512a7f`, all twenty scripted sequences through the real driver, measured with the same tools as section 6.2; nothing clipped; the box, CPU only); and what was played in the game on the final combination. Round 7's figures are those of round 6 wherever nothing was meant to change.

| Asked | Where it is | At the final code |
|---|---|---|
| **Engine speed, propeller speed, throttle and load** | `engine/model.ts`, `engine/voice.ts`; from 04's telemetry alone (`rev`, `power`, `load`) | Tests: the firing and blade rates of the three aircraft, the layers by throttle and load, a telemetry step heard as a fade. Round 7: the propeller's line sits 2.2, 2.2 and 1.4 cents (median) from `rpm / 60 x blades x 2` through the sweep (M.33, S.6B, M.C.72; 95 % within 6.4, 4.8, 4.4); the firing line 3.2, 15.6 and 24.8 cents where it stands out (the M.C.72's two engines are deliberately apart). In a sortie the driver had: ticking over, the closed-throttle layer alone (0.116; open 0); the take-off run, open 0.708 and the propeller 1.19; throttle closed in the air, open 0, closed 0.202, propeller 0.124. In the game: the sortie (16.4) ; and again on `bcbf31d3` (`tw-fly-sound-rec-f`: PASS, "boarded, cast off, took off, flew out and back, alighted, taxied in and stepped off, by body, with no mishap"; 253.8 s, -28.3 LUFS, peak -6.9 dBFS, nothing at full scale; the sortie before it -28.2 and -6.6) |
| **Wind with airspeed** | `parts/seaplane.ts` (the wind inside and outside); `parts/animals.ts` for the animals | Test: with the square of airspeed or so, in both views. Round 7, through the M.33's sortie: 0.047 on the take-off run, 0.239 as she lifts, 0.407 climbing, 0.629 at full speed, 0.186 in the glide, 0.014 on the water again |
| **Cockpit against outside** | `engine/model.ts` (two mixes of the same engine, crossed in 0.3 s on `view`) | Round 7, the same sortie both ways: the cockpit carries 2.5, 6.2 and 6.5 dB more between 160 and 630 Hz and is 10.9, 10.5 and 9.6 dB wider between the ears than the outside mix of the same seconds. **In the game no play of mine has changed the view** (every recorded flight is in the chase view): this one stands on tests and renders |
| **Distance, position, the pitch of a pass** | `acoustics.ts`, `graph/placed.ts` | Tests: 6 dB a doubling, never louder than at the reference distance, the air's low-pass (13.7 kHz at 10 m, 4.3 at 100 m, 1.4 at a kilometre), left and right, a chase camera hears no shift, 550 km/h straight at a still listener is 80 % sharp. Round 7, a pass by a still listener: M.33 at 304 km/h, predicted 1.324 coming and 0.803 going, heard within 0.10 % (median, 236 frames); S.6B within 0.40 % (45 frames); M.C.72 within 0.14 % (held at the bound of an octave); 16.9, 16.7 and 17.3 dB louder abeam (71 m) than far out; 10 to 13 dB left-heavy coming, 12 right-heavy going. This is the reference of 17.5 |
| **Camera transitions without artificial shifts** | `adapter.ts` `listenerVelocity`, used by `module.ts` | **A defect, found and mended: 17.4** |
| **Skimming, spray, impact, pull-away** | `parts/seaplane.ts` (wash, spray and lap by telemetry; `flight:skim` for the touch and the skip; `craft:mishap`, `flight:failure`) | Round 7: at `craft:takeoff` wash goes from 0.75 to 0 and spray from 0.9 to 0, the 2 to 9 kHz band is 5.7, 4.8 and 4.0 dB down in the second tenth of a second, no water event in the air, and the touch brings 21 to 24 dB back. In the game on the final combination: the three flights of 16.5, and the long flight again on `bcbf31d3` (10 contacts on the tape, 10 touches found in the recording and none without a contact, every skip found, nothing in ordinary flight or after a pull-away, 0 samples over full scale, 18's own assertions and the red model as asserted) ; and the graze flight again (`flight-graze-sound-rec-c`: 8 contacts, 8 touches found and none without a contact, every skip found, nothing over full scale) |
| **The blade's entry and extraction** | `parts/rowing.ts` (`row:catch`, `row:release`, the counted stroke) | Round 7, eighteen strokes: every catch started the catch in the call that heard it; every release started the release and its two puddles; the stroke's confirmation came 0.42 s after the release. A catch stands 8.8 dB over the half second before it (11.7 over the 150 ms before; least 8.9); the confirmation 6.0 dB. The release itself is quiet, 0.8 dB over the hull's hiss: it is the blade leaving and two puddles sliding astern, as designed and as approved; nothing was changed. In the game: rowing an outing, 24 of 24 (16.4) |
| **Going under, wildlife, music that follows effort** | `parts/underwater.ts`, `graph/core.ts` (the top closing); Tidewater's own soundscape and `parts/animals.ts`; `parts/music.ts` with `music/` | Tests: under water the top closes from 1,100 Hz at the surface to 500 Hz a few metres down; the weight of water comes in below three metres and is all there by fourteen; the temple; a cadence of 65 kicks sets 130 beats; each surge tier brings a layer; the tempo never asks for more than a fifth. Round 7: the driver is fully under 0.4 s after the listener goes under, and the 30 to 120 Hz band goes from -57.6 dB above to -51.0 just under, -36.7 at 16 m and -56.8 up again. In the game on the final combination (16.4, 16.7): five clean entries; the tour of the ruins; Tidewater's own soundscape following daylight and wind in five moods; both flying animals. **The music following effort, in the game** (`tiring-sound-rec-david-e`): the bed alone at the start; a layer in with each surge tier (by 10 s, 20 s, 25 s); when the player stops kicking inside the first event the surge falls two tiers (111.2 and 113.2 s) and two seconds later the top two layers are at 0.15 and 0.02; they return as the kicks do |

**What the review found.** One defect, which is 17.4. Nothing else was changed. Two things are said because they were looked at and left: the release of the blade is quiet by design; and the offline render of going under has nothing bright above the surface to close (Tidewater's own soundscape is not in an offline render), so the closing of the top is held by the test and by the plays in the game, not by round 7.

### 17.4 The defect: the camera's movement bent the pitch of the player's own aircraft

**What it was.** The listener's place is the camera's. Its velocity, which only the pitch of things passing uses, was the camera's own movement from one frame to the next, smoothed over a tenth of a second, with one exception: a camera that covered ground faster than 400 m/s between two frames was taken for a cut, and the listener was called still. In steady flight behind an aircraft that is right, and the shift of her own sound was nothing (a median of half a cent over three flights). But the camera also moves round her:

- **Looking back** (18's flying: X or C held). In `flight-long-sound-rec-b` (18's own script, the red M.33, the pinned trial) the pilot looks back over the tail at 98.5 s and forward again at 100.1 s. The camera goes round her, 14 m off, in a third of a second. The sound's own tape of that flight has the listener at up to 176 m/s beside an aircraft doing 59, and the shift of her own engine at -376, -501, -460 and -354 cents over a quarter of a second, and again (-357, -389) on the way back. The same tape rendered through the real driver has the driver's own figure for the rate her engine's loops were played at: 0.805, 0.767, 0.882, 0.956, then 0.928, 0.799, 0.881, 0.959. A smaller movement of the camera in the graze flight gave 64 and 126 cents.
- **A change of view at speed.** The cut was answered by calling the listener still, which left her flying away from a still listener for the next few frames: by the same arithmetic 621 cents flat for a frame or two at 540 km/h (a test; no play of mine has changed the view in the game).
- **A frame that covers several frames of ground** (a hitch): 111 cents in the test.

**What is and is not shown.** That the driver played her engine a fourth flat for a quarter of a second, twice, in a flight played in the game: shown, by the game's own tape, by the driver's own trace of that tape, and by a test that puts the camera's path from that tape through the real driver (0.746). **That it can be picked out of that flight's recorded output: not shown.** The throttle was closed at that moment (the engine was falling from 0.67 to 0.37 of full speed) and its lines do not stand out of the wind and the water in the recording; two ways of tracking them found nothing either way. Nobody has said they heard it.

**The mend** (`adapter.ts` `listenerVelocity`). While the camera is within `OWN_CRAFT_HOLD_M` (60 m) of the craft in hand, the listener's velocity is hers, exactly. That is the distance inside which she is already heard at her own level, and for the same reason: the camera's distance from her is framing, not a place to listen from, and so is its movement round her. Her own engine is then under no shift at all whatever the camera does, and everything else in the world is shifted by how she is really flying past it. From 60 to 75 m the camera's own movement comes back in evenly, so nothing steps. With no craft in hand (swimming), or a camera far from her, it is the camera's own movement with the cut rule, as before. The listener's place is still the camera's.

**What it does not touch.** The driver, the mix, every sound; the offline renders and the pass-by (their listeners are given, not derived: round 7's pass is round 6's); a still camera far from a passing aircraft, which hears the whole shift (tested); steady chase flight, where the shift was already nothing.

**Checked.** Eight tests (the camera's path from that tape through the rule and through the real driver; a change of view at 540 km/h; a hitch; the far camera; no step across the blend; the swimmer's camera and a cut). **In the game, the same flight again on `bcbf31d3`** (`flight-long-sound-rec-c`): the pilot looks back at the same moment (the camera is ahead of her from 98.4 to 100.0 s), and over 1,469 frames of flight the shift of her own sound is 0.0 cents at the median, at the 95th percentile and at its largest; rendered through the driver, its rate is 1 throughout. The touches, skips and levels of that flight are as before (17.3). **A whole sortie in 04's M.33 on the same build** (`tw-fly-sound-rec-f`, PASS): 0.0 cents over 2,583 frames of flight, where the sortie before the mend had a median of 0.5, a 95th percentile of 4.7 and at most 30.1; its level is what it was (-28.3 LUFS against -28.2). **And the graze flight again** (`flight-graze-sound-rec-c`): 0.0 over 1,913 frames, where it had reached 125.6.

**For his ears, if he wants it:** listening file 29 in this run's folder is the same eight seconds of the two flights, before and after, as the game put them out, and the same from the driver alone. In those seconds the throttle is closed; what there is to hear is small.

### 17.5 For Prompt 10A: where the listener is, what a cut does, and a pass-by to check against

**Where the listener is.** One listener, the game's camera. The kernel's sound seam hands the sound's module the camera's place each frame (`k.sound.attach({ update(dt, at) })`: `at.x, at.y, at.z, at.underwater, at.depth`); the module reads the way it faces from the camera's own matrix (`app.camera.matrixWorldInverse`, the horizontal forward only) and builds the driver's `Listener` (`graph/placed.ts`): place, velocity, forward, under water or not, depth. The sound never moves the camera and reads nothing else of it. Web Audio's own `AudioListener` and `PannerNode` are **not** used: every placed sound is a `Placed` (`graph/placed.ts`: a gain by the law of distance, the air's low-pass, a stereo pan, and a playback-rate factor for the pitch), so that the same code runs in an offline render and in the stand-in, and nothing depends on a browser's panner.

**Distance, position, pitch** (`acoustics.ts`, pure functions with their tests): `distanceGain` (6 dB a doubling from each sound's reference distance, never louder than at it), `airCutoffHz` (the air takes the top with distance), `panOf` and `behindOf` (left and right, and a little duller behind the head), `dopplerRate` ((c - v_listener) / (c - v_source) along the line between them, bounded to an octave). The craft in hand is held at her own level inside `OWN_CRAFT_HOLD_M` (60 m): the chase camera's distance is framing.

**What a cut of the camera does** (`adapter.ts` `listenerVelocity`, called once a frame from `module.ts`):
1. **The place follows the camera at once**, cut or not: levels, the air and the pan are set from the new place with their usual short smoothing (0.05 to 0.08 s), so a cut is a quick cross and not a click.
2. **The velocity** is the craft in hand's own velocity while the camera is within 60 m of her (17.4), so no movement or cut of the camera reaches the pitch of her own sound, and the rest of the world is shifted by her real flight. From 60 to 75 m the camera's own movement comes back in.
3. With no craft in hand, or beyond that: the camera's movement, smoothed over 0.1 s; **a step faster than 400 m/s between two frames (`CAMERA_CUT_MPS`) is a cut, not a movement**, and the velocity is zero in that frame.
4. A change of view (`fly:view`) crosses the cockpit and outside mixes in 0.3 s; inside the cockpit there is no distance, pan or shift at all.

If 10A adds a camera of its own (a replay, a fly-by, a spectator): beyond 75 m from the craft in hand it is a place to listen from and she will pass it with her whole shift, which is what a fly-by wants; within 60 m it is framing. If a camera should be a listening place while close to her, that is one number (`OWN_CRAFT_HOLD_M`) and a decision to bring here, not something to work round.

**A pass-by to check against.** The sequence `pass-<craft>` in `listen/sequences.ts`: full power, level at 40 m, 60 m off to the side, from 700 m away to 700 m gone, at 0.92 of her top speed, by a still listener; rendered through the real driver in real Chrome into a file, no sound card and no graphics card:

```
# from apps/tidewater-dolphin, with the app's dev server on 127.0.0.1:<port>
node src/arcade/audio/make/render.mjs --url=http://127.0.0.1:<port> --out=<new folder> --seq=pass-m33,pass-s6b,pass-mc72
python3 src/arcade/audio/make/measure.py pass <new folder>/pass-m33 --craft=m33      # and s6b, mc72
```

| | Speed | Predicted, coming / going | Heard against predicted (median) | Abeam over far out | Left-heavy coming / right-heavy going |
|---|---|---|---|---|---|
| M.33 | 304 km/h | 1.324 / 0.803 | within 0.10 % (236 frames; 95 % within 0.3 %) | 16.9 dB (closest 71 m) | 10.2 / 12.1 dB |
| S.6B | 598 km/h | 1.930 / 0.675 | within 0.40 % (45 frames) | 16.7 dB | 12.4 / 11.9 dB |
| M.C.72 | 644 km/h | 2.000 (the bound) / 0.658 | within 0.14 % (91 frames) | 17.3 dB | 12.6 / 11.7 dB |

Rendered twice from `0b512a7f` on 2026-12-23: the two agree within 0.1 % and 0.2 dB (the engine's roughness is not the same twice), and with round 6 of 2026-12-20. The files (three WAVs with the driver's trace of each, and the measured figures) are in this run's folder, `reference/passby-0b512a7f/`, and on the box in `trial-20261223/renders/passby-0b512a7f/`. In the game the same law is what the ghosts on the pylon course pass by (`parts/seaplane.ts`).

### 17.6 For 09: the one-narrator check and the regression checks, updated

- **The narration check.** `make/harness/sound-narration.mjs` (a policy for the lab's player with the sound-on adapter `make/harness/tidewater-sound.mjs`): the question `lab-naturalist` asked, of the one narrator. It has passed in the page on `44f2192` and on the final combination ("the narrator (david) read start, offer, peak, glide at their moments; nothing else was spoken and no cue was missed"). `lab-naturalist` has nothing to judge and still says SKIP, truly. Yours to take into the lab as it stands.
- **Narration and a save** (new today): `make/harness/narration-sheet.mjs --url=… --out=<new folder>`, 18 checks in 07's approved shell: what the sheet shows for narration, the switch alone, no rewrite on open, a level above zero kept, **a level of zero put back to 1 at the switch**, a save already on at zero, the master volume, the mute, every audio request. 17 pass today; the one that fails is 07's level row and will pass when it is gone. `make/harness/narration-returning.mjs` (13 checks: new and returning players, only the narrator's six files asked for) is unchanged.
- **The listener** (new today): `test/arcade/audio/adapter.ts` holds the rule; in the game, any recorded flight's tape can be read with `make/view-doppler.py <tape.json>`: the largest shift of the player's own aircraft should be 0 cents whatever the camera does. A look back is in 18's `--variant=long` at about 98 s.
- **The numbers a regression should hold:** `npx tsx test/arcade.ts audio`: 281 on the branch; in a tree with 07's sheet 4 more run and 1 fails until the level row is gone. `sound-controls` 9 of 9; `weather-sound` 4 of 4; the flight check finds every touch and skip and none without a contact.
- **Events:** `settings:change` and `ui:theme` are now known to the sound (silent by design). `audio.unknown` should be empty in any play of the merged game: over twenty-one plays it held only `ui:theme`.
- Still as 16.8 said: three of my runs of 2026-12-22 say FAIL because I cut them at 60 s, a queue's exit code says nothing, and the monarch's free flight fails the lab's own policy on 05's tip with no part of the sound in it.

### 17.7 For Prompt 10: the revision, what it needs, what is left to check

**The revision.** The tip of `game/06-sound`, local; the SHA is in `COORDINATION/STATUS/06-sound.md`, and a bundle of it is named there. `origin` has the branch only as far as `7575291` (pushed from the worktree at 05:41 on 2026-12-23, not by this session, which pushes nothing): **it lacks all three changes of this section.** Section 15.10's table stands (what the branch touches, the one driver, what it reads and gives, the assets, the tools) with these differences:

| | |
|---|---|
| Since `7575291` | The zero-level rule (`c79b2e2a`), the listener (`0b512a7f`), two events listed (`b98e8679`), this section. Nothing under `public/` changed |
| What the two rules need from others | **07:** its switch keeps writing `voiceOn` in place and publishing `settings:change { area: 'sound', key: 'voiceOn', value }` after saving (a test reads this from 07's files in the merge). **Kernel:** `bus.onAny`, `progress.data.sections`, `progress.save()`; the sound seam's `update(dt, at)` with the camera's place. **04, 05, 03, 18:** `fleet.active` with `pose()` and `velocity()` as the craft contract has them (the listener now reads the craft in hand's velocity each frame, through the same `craftNow` the driver uses) |
| Assets and build | As 15.10: the whole of `public/audio/arcade/` (`manifest.json`, `CREDITS.md`, 192 Opus files, 10.7 MB), served as they are; no build step of the sound's own; `src/arcade/audio/archive/` is not an asset and must not be copied into `public/`; `src/arcade/audio/make/` and `listen/` are tools, not part of the game. Regenerate `docs/arcade/FLAGS.md` in the merge (`npx tsx ../../tools/arcade/gen-flags.mjs` from the app). Credentials: none at build or at run time; nothing is generated at run time |
| Checked against | 05 `eaa3b78`, `trial/18-flight-polish-red` `49cc53c` (18 `b8815f7` with the red M.33), 19 `9361d372`, 09 `85e4d57`, 08 `a5b6b7f`, 01 `cd3e34e`, 02 `64e189a`, 03 `ec0ec28`, 04 `45b9362`, 07 `34a8366` **with its approved interface as it stood uncommitted** (72 files, hashes in the trial's `docs/arcade/06-sound-trial-07-approved-snapshot.sha256`; unchanged at 06:02 today). The trial is `06-sound-trial-20261223` at `bcbf31d3` |
| In that tree | Types pass; 3,818 arcade checks pass, 1 fails (07's level row); golden signals 23 of 23; kick v2 |
| **Left to check across branches** | **1.** When 07 commits its final interface: `npx tsx test/arcade.ts audio` in the merge and `make/harness/narration-sheet.mjs` in the page, against exactly that revision. Both should then pass whole. **2.** If 18's or 04's cameras change (10A): one recorded flight with a look back, read with `make/view-doppler.py`. **3.** The monarch's free flight against the lab's policy is 05's and 09's to settle; the sound has no part in it |
| Not played again on the final combination | Pause, mute by 09's own checks, the missing-recording run, 19's wall route, the controls check: they stand under `44f2192` (16.9). Nothing they touch changed |

### 17.8 What kind of evidence each thing has, and what is left

| Kind of evidence | What has it |
|---|---|
| **Heard by a person** | **The sound as it stood at `7575291`: Lekan listened on 2026-12-23 and approved the design, the music, the narrator, the effects and the mix.** Not the two changes of this section, which came after |
| The game's actual output, recorded | The long flight again on `bcbf31d3`, every touch and skip against its contact ; the graze flight the same; a whole sortie in 04's M.33 (PASS, its level as before) |
| Played in the game, read from the sound's own tape and state | The listener travelling with the aircraft through a look back (0.0 cents); the music following effort (from the outing of 16.4) |
| A real browser, the game's own sound on, 07's approved shell | The zero-level save: 17 of 18, the eighteenth being 07's level row |
| Offline renders in real Chrome from the final code, measured | Round 7: all twenty sequences; the engines' lines, the pass-bys, the unstick, the two views, the confirmations, the rowing, going under |
| Tests on the stand-in | 281 on the branch; 3,818 of 3,819 in the merge of everyone |

**Recordings.** Nothing of the approved sound was recorded again. One new listening file, 29, for the mend of 17.4 (before and after, small). The pass-by reference is in `reference/`. Everything earlier is where it was.

**What is genuinely left before integration.**
1. **07's final interface.** It is not committed; as it stands it shows a "Narration level" row when narration is on, which his word of today rules out. The switch-only behaviour is verified against the approved interface as it stood, and must be run once more against exactly what 07 commits (two commands, 17.7). This is 07's to finish and then one short check.
2. **Nothing else of the sound's own.** The two changes after his listening are for him to know of: the zero-level rule he asked for, and the mend of 17.4, which he did not hear before or after.

**Not the sound's, and still open:** the monarch's free flight against the lab's policy (05, 09); 07's `approved-narrator.mjs` still holding one of the box's two play slots since 12:04 on 2026-12-22; and, as before and his alone: the account's plan and a public release, and the wording of the voice's listing (15.2).

## 18. David, the supplied VoxCPM2 recordings · 23 December 2026

### 18.1 Decision and scope

Use **David** with ID `voxcpm2` and voice ID `voxcpm2-r64-step60-ref02`. These are the existing VoxCPM2 Ultimate clips, rank 64, checkpoint 60, reference `ref_02`, CFG 1.5 and 60 diffusion steps. This supersedes every earlier selection, audition, picker and off-by-default decision. The listening approval in section 17 covered the earlier ElevenLabs reader. Its mix is preserved. Hearing this particular voice in that mix is still a human check.

The local Sound code is `e7def9f62870bd22bff54cda852b3cd5feb09822`. Bring both implementation commits after `ef005dc5c762fbbe228de0e26e590aa6aa202054`, including `a98f5c062c3ae2eac8a477860ae677221e652f7c`. The next commit adds this record only. There is no dependency on uncommitted Sound files.

### 18.2 What ships

Keep the entire `apps/tidewater-dolphin/public/audio/arcade` directory together. Its 195 sound records are the 189 unchanged non-narration records and these six. IDs and bank keys are `voice.voxcpm2.<cue>`. Paths relative to the bank are `voice/voxcpm2/<cue>.ogg`. The table shows real game triggers, scheduled seconds on the host audio clock and correlations against the final captures.

| Cue | Original Git blob | Event | Scheduled s | r |
|---|---|---|---:|---:|
| start | `71a29ca88cf821651c377a8dedbadcb2f7d61d55` | `outing:start`, Swim | 3.632 | .9489 |
| offer | `c95b688285e563079db3c91c89f98c8614215ba3` | `event:offer`, Narrows | 97.912 | .9058 |
| peak | `9200eea05427bf9fd6d918eac9dcbe160786b60b` | `outing:peak`, lighthouse | 252.432 | .8573 |
| swell | `239ccf59114f200a5cd2c1f72edf00050e9c1f22` | `surge:tier`, down to 2 during breach-line | 163.411 | .8605 |
| flat | `6ae6a57dcbbe1267fb40dbe67c71c2a4b8786b69` | second flat `entry` in a separate outing | 42.011 | .9203 |
| glide | `2c96a5c307efb39621e5ba3158c244706ec7f40c` | `outing:glide`, Colonnade | 415.052 | .9019 |

All six files match the source archive, `abf4ba005faf83f74abfbc5820912443ba214d65`, the built game and HTTP responses byte for byte. Only the display name in the active metadata changed. The manifest SHA-256 is `2839041e14bc7d4e4317d1446eadc82000cd219b22e8485560cf3f488b972d76`. The old reader and records are preserved under `src/arcade/audio/archive/narrators/elevenlabs-david/` and `elevenlabs-david.json` alongside the untouched historical material. Keep archives out of the package. The bank rejects foreign voice identities and paths before requesting them.

No generation step is needed. To verify an existing bank in a disposable copy, run `python3 src/arcade/audio/make/manifest.py --refresh-narration --out=public/audio/arcade` from the app. Two refreshes produced identical files. An extra file in the voice folder was rejected.

### 18.3 Runtime, settings and flight

Use the registry's `audio` module once. `kernel.sound.attach` owns one driver. A real first gesture wakes Tidewater's own `app.audio.ctx`. Manifest fetch starts earlier. Order the six clips first, start other loading normally and keep gameplay moving. Only the eligible Swim or Voyage opening can wait for initialization or decoding, for up to five seconds. Consume that cue once, cancel obsolete work and keep the original event time. Individual file faults identify the precise ID and count a miss. Later available cues continue.

Read `sound.voiceOn` as on unless it is explicitly false. Ignore old narrator values and the retired URL overrides. Loading and opening Settings do not migrate the save. Keep positive levels. Leave a historical zero silent until the player deliberately switches narration on, restoring 1. Apply a switch change immediately and stop any scheduled or active line. The Pteranodon call is independent and defaults off. The old human voice selector and level have no place on the sheet.

A real AMD Pteranodon run started a Swim moments before free flight. David continued for the entire 1.82 s opener. The follow-up stops pending speech and fades an active line over 25 ms on entering flight or free exploration, or ending the outing. The repeated Mac flight ended the opener 0.352 s after its scheduled start and remained quiet for 176 s in the air. This correction is in the final app and audio-only review files. The earlier game film shows a Dolphin throughout.

### 18.4 Measured output

Lab body input drove the real game for each cue. The full Swim had no audio flags. The controlled flat-entry policy added telemetry and used two airborne crouches. Neither policy injected the six narration events. The observer checked the actual decoded buffer by identity, the selected bank entry, timing, state, completion and output. Both rounds matched all six. The strongest other match in the final 24-reference search was .2485. There was one host context and driver per game, no alternate reader, substitution, duplicate or missed cue in these outings. The separate failure test deliberately missed two clips. A check with Chrome unmuted, standard autoplay and low temporary game volume confirmed the connection, advancing device clock and output energy.

Retain the −17 one-shot target, 25 s cooldown, 0.8 s flat delay, 1.3 s progress-phrase clearance and 6 dB music reduction with a 2.2 s minimum and protection through the actual ending. In the first captures the active speech-band median was 9.6–13.9 dB above the remainder. The first 250 ms of Swell and Flat deserve a personal listen. The final Swim measured −28.2 LUFS-I and the reel −24.6 LUFS-I, both −6.1 dBTP with zero full-scale samples. No level or mix change is recommended. There is no alternate mix to compare.

The selected bank was also present for the scull, clean leaps, deep tour, five weather states and real-time red M.33 traces. The flight caught all 11 water contacts without false touches. View changes added no pitch bend. Forty-five underwater contacts produced 14 knocks through the existing grouping. A separate injected return-journey stress test confirmed the cap and the softer repeats. Master mute, pause and the 30-minute browser soak passed.

### 18.5 First Light handoff

The clean detached trial `eb03675755cecf555ed352b671189b3f9227d8a5` contains the same Sound sources, public files and audio tests. Build the integration from the owner revisions, keeping 18 after 04 and red M.33, and 19's combined underwater corrections. Preserve the listener rules in 17.5. Regenerate shared `docs/arcade/FLAGS.md` with `npx tsx ../../tools/arcade/gen-flags.mjs` from the app. Keep the experimental trial history separate.

**07 Glass.** The approved uncommitted snapshot still exposed the extra narration level. Its owner worktree is untouched. In the combined trial the only human narration control is Narration On / Off, default on. Write just `sound.voiceOn` for this switch, save and call the existing changed hook, publishing `settings:change` with `area='sound'`, `key='voiceOn'` and the boolean value. The owner needs the changes in `07-David.patch` and `07-test-alignment.patch` and to include the four ignored glyph PNGs if missing. Recheck against the actual 07 commit. The newly saving Today screen can display Swim while 02 starts its short introductory Dip. The plan/display discrepancy is logged for 02/07. Keep the intentional Dip silence.

Run `tools/arcade/check.sh` from the root and `npx tsx test/arcade.ts audio` from the app. The final Sound checks passed 321 audio and 525 arcade assertions. The combined trial passed 327 audio checks, all 13 mechanical groups and 4,262 counted checks, including 3,949 arcade assertions across 110 files and 23/23 golden signals. The six known movement detector misses did not regress. Browser checks passed 32 startup and interruption, 18 sheet, 13 returning, 9 real Glass and 19 gallery checks. Repeat `narration-startup.mjs`, `narration-sheet.mjs`, `narration-returning.mjs`, the approved Glass checks and 09 gameplay policies against the final First Light package. Preserve the 09 lab controls without `soundAuto`. See the command record for the exact sequence.

**Local evidence.** `~/Downloads/Context Dumps/2026-12-23/Tidewater 06 VoxCPM2 David/` contains `First Light.md` with every tested input, `PROGRESS.md`, `Commands.md`, `Listening evidence.md`, patches, trace and measurement files. `~/Downloads/Tidewater David 2026-12-23/` contains `Listen to David.html`, `Listening guide.md`, `runs/final-audio/`, the film and raw captures. The fresh [Mac Swim](http://127.0.0.1:5206/?noSave&length=swim&today=1) uses the production game and ignores saved progress. Press Swim. On the [saving route](http://127.0.0.1:5206/) explicitly choose Voyage then Swim before starting to avoid the first implicit Dip.

**Disposition.** Freeze 06 for local Prompt 10 integration. Keep publication on hold. Human listening to this recording set, final cross-branch UI acceptance and public redistribution rights remain outstanding. Nothing was pushed or deployed.

## 19. The older evidence gaps, in the default interface and both worlds · 25 December 2026

Lekan's brief of 2026-12-24 for 06 ("Sound · finish the older evidence gaps only": G034, G038, G043 and H25 to verify; G028, G029, G030, G032, G033, G035, G036, G037 and G041 to keep intact), run on 2026-12-25 by Claude Fable 5.2 with no helpers. It commissions no new audio. **Nothing in the mix, the voice, the music, the cues or the assets was changed. Nobody has listened to anything in this section:** every figure is a script's, and the listening page of the run is for Lekan. Section 18 governs every choice; this section adds evidence, one small list change and three things found.

### 19.1 What changed on the branch

| | |
|---|---|
| `2f7d28ea` | The three narration browser checks and the sound-on lab adapter reach the default interface (below, 19.3). Tools only |
| `ff2cd503` | 07's `ui:glass` and 02's new `outing:homeward` listed as silent by design (`driver.ts` `SILENT`), one test (`test/arcade/audio/driver.ts`, 98 checks). All 91 events the combined trial declares or publishes were laid against the sound's two lists; these two were in neither and would have been counted in `audio.unknown`. No sound is changed |
| `7c7f192c`, `47550c3b`, `6eb7e721` | Tools: waits on the audio clock in the startup check, `habitat-sound.mjs` (19.5), `weather-sound.mjs --flags`, `sound-outing-tiring-each.mjs` (19.4) |
| `5a0cebda` | 01's `ending:view`, `ending:ready` and `trial:cancel` and 05's `bird:course` listed as silent by design, one more check in the same test (99). In the afternoon every event each owner's TIP declares or publishes by name was laid against the two lists (01 `9836c465`, 02 `ad7a6fc1`, 03 `d81c6fda`, 04 `ef6ccb97`, 05 `a84b3eb5`, 07 `59b3ad1b`, 08 `c9a13722`, 09 `a7f8dc60`, 19 `4fa7f37b`): these four, all new on 2026-12-25 and none in candidate A, were in neither, and would have been counted in `audio.unknown` in the next combined build. No sound is changed. Not played in a page (they are not in the pinned trial) |
| `bdb00baa` | Tools: `SOUND_VIEW` in the sound-on lab adapter (the view key pressed for the player in a flight and the view held: a cockpit capture in the game long enough to measure) |
| Not changed | `mix.ts`, `parts/`, `engine/`, `graph/`, `acoustics.ts`, `adapter.ts`, `module.ts`, every file under `public/audio/arcade/` (195 sounds, the manifest's SHA-256 still `2839041e…`), every test but the one added |

### 19.2 The trial, and where it ran

The game was not run on the Mac (its disk and swap were at their limits all day). Everything was played on the box's AMD card through the lab's harness and the shared play slots, in the lab's headless Chrome (no loudspeaker: every recording is a digital capture of what would have reached one).

| | |
|---|---|
| Trial | `/Users/lekan/Dev/tidewater-game/06-sound-trial-A-20261225`, detached, on no branch: First Light's candidate A `65368d37` + 02 `ad7a6fc1` + 07 `59b3ad1b` + 06 laid over, by `git merge-tree` and `git commit-tree` (nothing merged into a branch); `docs/arcade/FLAGS.md` regenerated (79 flags); the sound-on adapter, its policies and the capture preload copied into `tools/playtest/` as trial-only files |
| First copy played | trial `55936b35` (06 at `2f7d28ea`): game `3d31770906bfaa14`, harness `77230c9f94f140c5` (box.sh's verified copies) |
| Second copy played | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`, and the trial-only policy of 19.4): game `a06d56bd562f9ade`, harness `0457691adcb71c98`. **This is the tip's game code:** between `7c7f192c` and the tip 06 changed two files of tools under `make/harness/` and this record, nothing else (`git diff --stat 7c7f192c bc69c788`). Every play from 11:20 on is of this copy; it was checked again on the box against its SHA-256 lists (1,602 and 320 files) before its server was started again at 15:22 |
| The tip, on the box | `~/tidewater-store/work/trials/06-sound-trial-A-tip-20261225` on the box, made with `COORDINATION/box-trial.sh` (Lekan's rule of 11:49: new trial states are made on the box): candidate A `65368d37` + 07 `59b3ad1b` + 06 `bc69c788` (`89a8c28c`), then 02 `ad7a6fc1` merged inside the trial (only `docs/arcade/FLAGS.md` conflicted; regenerated there, 79 flags): trial commit `a6d945f2`, on no branch. Its `public/`, `vendor/`, `test/`, `packages/` and `FLAGS.md` are the same git trees as the Mac trial's. The mechanical checks at the tip were run in it (19.9) |
| Worlds | The Moanara Isles (the default; the page's own word `archipelago`, the engine's domain 8,192 m) and the original island (`world=legacy`), each read from the page and named in every result |
| Interface | Astra's own package in its frame (`window.__GLASS.mode === 'astra'`), read from the page in every check |
| Run folder | `~/Downloads/Context Dumps/2026-12-25/Tidewater 06 Sound - stage B of the 24 December pack (2026-12-25)/`: `PROGRESS.md`, `listen/index.html` (the one listening page), `evidence/box/` (every result and log), `tools/` |

### 19.3 G043 · real audio through the default interface

**What was wrong with the checks, not the game.** `narration-startup.mjs`, `narration-sheet.mjs` and `narration-returning.mjs` waited for the hand port's `.ba-shell .apv`; since 2026-12-23 the default interface is Astra's package in a frame and has no such element (07's answer in `REQUESTS.md`, 2026-12-23 21:25). They now ask the page which interface it has and drive that one: Astra's frame by its own buttons (`harness/astra.mjs`: the same handles 07's `astra-ui/checks/game.mjs` uses), or the hand port under `--flags=ui=port` as before. `--flags=world=legacy` plays the original island.

**New cases.** `default`: the true default address (no flag; the lab's browser refuses the camera), a first-ever saving profile, nothing chosen. `normal`: a saving profile of its own, Voyage then Swim chosen on Today as a player does. The sound-on lab adapter takes `SOUND_TODAY=<length>`: a recorded outing is begun on Astra's Today by real presses before the body plays.

**What the checks found on first contact.** Two of the startup check's own waits were by the wall clock, and on the loaded box a just-made audio context runs behind it (a 1.8 s line still sounding 2.9 s after it began; a master gain not yet moved 0.4 s after a mute). They now wait on the audio clock and keep both times. That is the check's fault, not the sound's; it says nothing of a real output device, which was last checked on the Mac on 2026-12-23 (18.4) and could not be checked today.

**Results** (19.9 has every run). In the Moanara Isles: startup, every case; Astra's Sound page 20 of 20; returning profiles 14 of 14. **On the original island (`world=legacy`, read from the page: the engine's domain 2,048 m), from the committed harness in the tip's copy: startup 37 of 37 in one run, the true default address with a first-ever profile among its cases; Astra's Sound page 20 of 20; returning profiles 14 of 14.** One Narration switch and no other narration control in either world. A whole Swim begun on Today by real presses was recorded in each world (19.4).

### 19.4 G034 · David in the mix

**Identity.** Every narration source the game started in the recorded plays was one of the six `voice.voxcpm2.*` entries, its buffer the bank's decoded buffer, on the game's one audio context with one driver; and in the recording itself the best match at that moment, among all 24 clips of the four readers (the shipped six and the eighteen archived), was that same clip (`tools/box/cue-match.py`, the method of 18.4).

**Timing, held.** A flat entry's line waits 0.8 s; the way-home line 1.3 s after the event's mark; the music is 6.0 dB down (0.5012) while a line sounds and until it ends; lines are at least 25 s apart. In the first Swim the surge fell 12.6 s into the first event, 15 s after the offer's line, and the swell line was held back by that rule, as it should be: so the Swims after it were played by a body that tires in every event (`sound-outing-tiring-each.mjs`). **On the original island that Swim said six lines: start, offer, swell, peak, swell again in a later event, and the way home** (`swim-each-legacy-a`, begun on Today by real presses, lab verdict PASS, 613 s; each the shipped clip, r 0.89 to 0.97, no other clip over 0.24; no wait but the way home's 1.3 s; the music 6.0 dB down under each; the two swell lines 288 s apart, the second ending 31 s before the way home began). The swell line is "once in an event": said twice in an outing where a body tires in two events is the rule as written (`mix.ts` unchanged).

**What differs from 23 December (reported; nothing was remixed).** By the project's own measure (`make/output-measure.py`: while words are being said, the middle of how far the line stands over everything else in the speech band), in the first Swim in the Moanara Isles:

| Line | 23 December (original island, hand port) | 25 December (Moanara, Astra) |
|---|---|---|
| start | 13.9 dB (lowest window -2.0; under 3 dB for 14 %) | 19.1 dB (14.6; 0 %) |
| offer | 11.0 (7.3; 0 %) | 11.2 (7.1; 0 %) |
| peak | 10.9 (3.7; 0 %) | **7.5 (2.9; 11 %)** |
| way home | 11.4 (3.3; 0 %) | **7.5 (-1.6; 27 %)** |

**The same measure on the original island today (Astra, the tip's game code): the peak and the way home are where they were on 23 December.** So the difference above belongs to where the Moanara outing goes, not to the interface or to anything that changed in the build:

| Line | 23 December (original island, hand port) | 25 December (original island, Astra) |
|---|---|---|
| start | 13.9 dB (lowest window -2.0; under 3 dB for 14 %) | 14.4 dB (9.3; 0 %) |
| offer | 11.0 (7.3; 0 %) | 10.8 (6.4; 0 %) |
| swell | 10.4 (its first quarter second -0.8) | first time **7.0 (-0.6; 29 %)**; second time 13.7 (5.9; 0 %) |
| peak | 10.9 (3.7; 0 %) | 9.7 (4.0; 0 %) |
| way home | 11.4 (3.3; 0 %) | 13.6 (1.8; 7 %) |

**The first swell line on the original island is the one weak line of that Swim, and it is the moment section 18 called out.** It began 50 ms after the tier fell, the terns were diving at that spot (`world:appearance` `birds-diving` 1.7 s and 3.7 s after the line began; the pod came three seconds after it ended), Tidewater's own bus rose from -46 dB five seconds before the line to -30 as it began and -24 two seconds after it ended, and its last half second of speech stood 0.3 dB over the rest. The second time, with nothing else arriving, it stood 13.7 dB over. On 23 December the swell line's active median was 10.4 dB with its first quarter second at -0.8. **The flat line in the Moanara Isles:** 9.2 dB (lowest -0.9; under 3 dB for 20 %; 9.6 on 23 December), its first quarter second under the splash as then (-2.6 dB against +0.2). Both are on the listening page for a person; nothing was changed.

At the way-home line Tidewater's own soundscape (the vendored engine's, never edited) was 14 dB louder than at the opening and the offer (-29 dB against -43; -35 at the peak), as loud as everything of the arcade's together. It rose from -45 dB to between -28 and -33 dB for the 35 seconds from 478 s to 513 s, and `place:arrive { place: 'whale' }` came at 484 s: **the way home passed the humpback, and under water her song is at its full level within about a hundred metres of her** (`SoundScape.js` `_whale`; the listener is under the surface for 98 % of a Swim: 19.5). Those 30 seconds are the loudest of the outing (-23.7 LUFS against -27 to -29). Narration lowers the arcade's music by 6 dB and nothing of Tidewater's own. At the peak all four music layers and the event's own were up. Whether either line is hard to follow is for a person: the two excerpts head the listening page.

**The opening when the launch press is the first press of the visit** (the default route under Astra: Today, then the launch button). The context is made by that press and the line is scheduled 20 ms into its life, while the arcade's master is still coming down from 1 to the host's volume: the line's first tenth of a second is 1.6 dB over its own level (0.3 dB on 23 December, when an earlier press had woken the context). Measured (`tools/box/line-gain.py`); not changed.

### 19.5 G038 · wildlife, the hour, the weather, under water

The arcade adds nothing for wildlife or weather. The gulls and terns, the island's songbirds and doves, the dawn chorus, the midday lull, wind, trees, crickets, the reef and the humpback are Tidewater's own soundscape (`vendor/tidewater/src/audio/SoundScape.js`, never edited), fed each frame by the host with the camera's place, its distance from the coast, the wind, the daylight and whether it is under water. `habitat-sound.mjs` reads, at the same stations under different days in one visit, what that soundscape is given, what it drives and where it places each call, and what came out.

**A gap of timing, from the source (certain; nothing was changed):** the soundscape's dawn chorus sounds between 05:00 and 07:54 (`_birdActivity`: `smooth(5.0, 5.8, h) * (1 - smooth(6.6, 7.9, h))`). The days the game composes are at 8.6, 10.8, 13.0, 15.2, 16.4, 17.4, 12.2, an overcast 11.5 to 14.5, and the moon night at 21.6 (02's `progress/calendar.ts` `HOURS`). **No day of the default game falls in the chorus's hours, so it is never heard.** The midday lull (10:30 to 16:00) does fall on the calendar's 10.8, 13.0 and 15.2. Whether a dawn belongs in the calendar is Lekan's to say (and then 02's and 08's to build); the sound needs nothing.

**A gap of placement, measured in the page (certain; nothing was changed): a swimming dolphin does not hear the birds.** The listener is the camera, and the dolphin's chase camera rides under the surface: in the habitat check a resting dolphin's camera was 0.3 to 1.4 m under at every swimming station, and in a whole Swim the listener was under water in 98.0 % of the frames (it came above 24 times, 10.3 s of 599 s; on 23 December on the original island 98.2 and 98.4 %: this is not new, and it is how the sound was when it was approved by ear). Tidewater's soundscape then starts no gull or tern call (`_life`: `e.u > 0.5` returns) and no new island singer (`_birds`: `e.u < 0.5`), holds everything above the surface 9.5 dB down behind a low-pass near 500 Hz, and sounds its reef bed. In 42 readings at six swimming stations over seven days no bird call was started, with 15 gulls and 7 terns of the engine's within 1,200 m and the flock station 41 m from the coast; from land (the monarch on its perch, 33 m inland) seven songbird phrases were started in seven readings, every perch on land by the terrain of the world in play, 20 to 53 m inland, 4 to 12 m over the ground, 14 to 78 m from the listener. What a swimmer hears of the world is the surf (by distance: Tidewater's own output is -33 to -37 dB off a shore, -39 to -43 at the float, -47 to -51 in the open sea), the reef, and the humpback (her song, her blow at 36 m, a breach at 81 m). Birds are for whoever's camera is in the air: on land, in a boat, in an aircraft, in a leap. Whether a swimmer should hear them is Lekan's to say; the fix would not be the sound's (it is what the host tells the soundscape, or where the camera rides: 10's and 01's).

**Held, in the page** (`habitat-moanara-01`, 49 readings, one audio context, no fault, nothing over full scale): the hour the soundscape works from is the hour the bay was given, at every reading; daylight 0 on the moon night and 1 by day; the wind it is given is 3.5 m/s on the calm days and 7 on the overcast one; land is told from sea. By hour, its bird activity is 1.0 at 8.6 and 16.4, 0.4 at 12.2 and 13.0 (the midday lull at its full), 0 at night (crickets: -10.7 dB on land, -30 at sea), and at the two dawn hours the game never has, 2.98 and 2.94 with the chorus at 0.81 and 0.77 (on land its bed stands at -14.8 dB; a new singer every 5 seconds against 16 at 8.6). The trees sound only on land.

### 19.6 H25 · each aircraft and craft across what it does

**Alone, by the mechanics (round 8 of the offline renders, the trial's own code, the real driver in real Chrome, CPU only, not a run of the game).** All twenty sequences, nothing clipped. The figures are round 7's (17.3), as they must be: no file of the engines, the propellers, the placing or the pitch of a pass has changed since `0b512a7f` (`git diff 0b512a7f 2f7d28ea -- src/arcade/audio` touches `audio.flags.ts`, `driver.ts`, `graph/core.ts`, `mix.ts`, `module.ts` and `parts/voice.ts` only).

| | M.33 | S.6B | M.C.72 |
|---|---|---|---|
| Blade line (2nd harmonic) off `rpm / 60 x blades x 2` through the sweep, median / p95 (cents) | 2.3 / 6.4 | 2.2 / 4.7 | 1.4 / 4.4 |
| Firing line off its figure, median (cents) | 3.3 | 17.8 | 24.8 (two engines, deliberately apart) |
| A pass by a still listener: predicted coming / going; heard within (median) | 1.324 / 0.803; 0.10 % | 1.930 / 0.675; 0.31 % | 2.000 / 0.658; 0.14 % |
| Abeam over far out | 16.9 dB | 16.7 dB | 17.3 dB |
| Cockpit over outside, 160 to 630 Hz; wider between the ears | +2.5 dB; 10.9 dB | +6.1; 10.5 | +6.5; 9.6 |
| Lift-off: the 2 to 9 kHz band a tenth of a second on; the touch brings back | -5.7 dB; +23.7 dB | (in the run folder) | (in the run folder) |

**In the game** (recorded sorties, 18's flights): `tools/box/envelope.py` lays the propeller's blade line and the engine's firing line found in the game's actual output against the tape's own rpm, by what the craft was doing (cents off the figure `rpm / 60 x blades`, and the share of frames in which the line stands out), with the level of each stretch. Each sortie is a whole one by body (the lab's `tw-fly` policies: swim to the float, board, start, cast off, take off, fly out and back, alight, taxi in, step off), in the default interface.

| | M.33 (sortie of 2026-12-23, the original island) | M.33 (18's look flight, today, the Moanara Isles) | **S.6B (sortie, today, the Moanara Isles: her first recording in the game)** | **M.C.72 (sortie, today, the Moanara Isles: her first recording in the game)** |
|---|---|---|---|---|
| Lab verdict; faults; peak | PASS; 0; nothing at full scale | (18's script: the flight ended as meant; 19.7, G035); 0; -5.5 dBFS | **PASS**; 0; -8.0 dBFS, nothing at full scale; the served build verified, 1,107 of 1,107 files | **PASS**; 0; -6.8 dBFS, nothing at full scale; the served build verified; 86 sources at most, 26 frames a second |
| The sounds started at `craft:engine` | (not read again today) | `eng.m33.starter`, `eng.m33.catch` | **`eng.s6b.starter`, `eng.s6b.catch`: her own** | **`eng.mc72.starter`, `eng.mc72.catch`: her own** |
| The take-off run: blade line; twice it; level | +0.1 cents; -24.5 dBFS | -1.5 cents (100 % of frames); -0.5; -25.1 | **59.0 Hz, +0.6 cents (98 %)**; 118.0 Hz, +0.7 (100 %); -24.3 dBFS (propeller 1,770 rpm from an engine at 3,200: geared) | 65.0 Hz, +13.6 cents (99 %); **130.0 Hz, +2.7 (95 %)**; the firing line 330 Hz, -22.2 (60 %); -23.9 dBFS (propellers 1,950 rpm from engines at 3,300; her two engines are set apart on purpose, so each of her lines is a pair and the measure reads between them: the sweep's 24.8 cents on the firing line, above) |
| Full power in the air | +0.6 cents; -29.6 | 0.0 cents (100 %); -0.1; -30.0 | 47.4 Hz, -0.4 cents (93 %); +0.2 (100 %); -29.9 | 51.1 Hz, +4.6 cents (100 %); +2.1 (100 %); -30.0 |
| Cruise | +1.4 cents (88.8 s); -36.2 | not in this flight | 1.7 s only, with the lever moving (+15 cents over those frames: too short to say); -31.7 | 1.3 s only (-1.3 cents; +2.4); -30.8 |
| Throttle closed in the air | the lines do not stand out (as designed); -41.0 | not in this flight | the lines do not stand out; -39.1 over 37 s. **The wind is there to be heard: 200 Hz to 2 kHz rises 3.6 dB and 2 to 9 kHz 5.8 dB from the slowest quarter (214 km/h up) to the fastest (to 376), r 0.68 and 0.74 with airspeed** (the M.33's glide of 23 December, 135 to 238 km/h: 0.0 and 0.29) | the lines do not stand out; -38.8 over 38.9 s. The wind: 200 Hz to 2 kHz rises 2.7 dB and 2 to 9 kHz 5.2 dB from 223 to 372 km/h (r 0.56 and 0.68) |
| Ticking over; taxiing; on the water again | -35.4; -28.6; -33.6 | -35.9; -30.5; none | -28.9; -33.1; -32.5 (80.7 s) | -28.4; -31.7; -32.3 (92.3 s) |
| Lift-off, alighting | | `craft:takeoff` | `sea.slap` 90 ms to its body; `sea.touch` 62 ms (185 km/h, not hard); none over 150 ms | `sea.slap` 86 ms; `sea.touch` 67 ms; none over 150 ms |
| Craft to listener, frames over 20 m/s | (17.4, 18.4) | 0.0 cents in 1,179 frames, through three changes of view | 0.0 cents in 2,784 frames; the chase camera 21.5 to 44.5 m behind her | 0.0 cents in 2,905 frames; the chase camera 21.5 to 44.4 m behind her |

The firing line stands out in under a quarter of the S.6B's frames at any power in the game (in the sweep by herself it is 17.8 cents off its figure, above): with her propeller geared down, the blade line and its double carry her pitch. **So each of the three aircraft starts its own engine and holds its own propeller's pitch through a whole sortie in the game: the M.33 at 2,200 rpm direct, the S.6B at 1,770 behind a geared 3,200, the M.C.72 at 1,950 behind 3,300.** In neither of today's two sorties is narration heard after the opening line of the swim they begin with (said 1, missed 0: the flight is quiet, 18.3). The scull, 18's long water flight and the M.33's sortie with the cockpit view held: 19.9 says which had a slot.

**What this is not.** A line being where the mechanics put it does not make an engine sound like that engine. Every engine, propeller and animal sound is an approximation and says so in its manifest entry (section 9). A reference recording of a D-12, an R or an AS.6 has never been laid beside them. That listening is Lekan's.

### 19.7 The kept behaviours, each with today's evidence

"Today" is the trial of 19.2 in the default interface, on the box, by a script (synthetic). Where today has nothing yet, the last proof is named; it was at the same game code (no file of the sound's game code has changed since `e7def9f6` but the two list entries of `ff2cd503`).

| | Kept | Today | Before |
|---|---|---|---|
| G028 | Only the six local `voxcpm2` recordings | **On disk:** the six blobs are 18.2's at `abf4ba00`, at 06's tip, in candidate A and in the trial; nothing else under `public/audio/arcade/voice/`; the manifest's SHA-256 is 18.2's. **Over the network:** every page of every check asked for exactly those six paths and was answered with those six blobs (the startup check hashes each response, in all eight cases; the Sound page check over five loads; returning profiles over ten), and for nothing of another reader or of the archive. **In the output:** each line of each recorded play matched its own shipped clip (r 0.78 to 0.96) and no other of the 24 clips of the four readers above 0.24 | 18.2, 18.4 |
| G029 | Start, offer, peak, swell, flat and glide by real outing conditions | **All six today, each by its own condition in a real outing, none injected:** start, offer, peak and glide in a Swim begun on Today and swum to its end by body in the Moanara Isles (lab verdict PASS); flat on the second flat entry of the two-flat outing there; **start, offer, swell, peak, swell and glide in a Swim on the original island** by a body that tires in every event (lab verdict PASS; the swell line at `surge:tier` down to 2 inside an event, twice, in two events). In the Moanara Swim the surge fell 12.6 s into the first event, 13.8 s after the offer's line, and the 25 s rule held the swell line back, as it should. The swell line in the Moanara Isles and the flat line on the original island: see 19.9 for whether their runs had a slot | All six, twice (18.2, 18.4) |
| G030 | On for a fresh save; Off honoured; old choices and levels kept; no rewrite on open | Astra's Sound page, 20 of 20 in each world: on with no key in the save; the switch writes only `voiceOn` and the sound has it with no reload; an old save (level 0.6, an old narrator key, off) is byte for byte as it was after loading and opening; 0.6 kept; a zero level put back to 1 at the switch only; on-at-zero left as it was until off and on; the master and the mute respected. Returning profiles 14 of 14, the six old narrator ids among them | 17.2, 18.5 |
| G032 | The opening prepared without holding the game; no other reader when a cue fails | Startup check, each world: the manifest held back, and the opening's own decode held back, while the real outing begins (the line is read once when it can be); a 404 and a broken file miss exactly their two cues, the next cue is read at once, nobody else reads; an end before the driver exists cancels the opening. In the recorded Swim the opening was scheduled 295 ms after `outing:start`, as its own clip finished decoding (five of the six were ready) | 18.3 |
| G033 | The introductory Dip silent; free exploration and flight quiet; lines spaced | In each world, the true default address, a first-ever profile: Today offers the Dip, the launch starts that Dip, nothing is said. Boarding the Pteranodon during the opening ends it within half a second and leaves narration on. A real 25 s wait before the next line is allowed. The swell line held back by the spacing in the Swim (above) | 18.3 |
| G035 | One listener and one driver; cockpit, chase, cut and pass-by | One audio context and one driver in every page of every run; the same driver through Pteranodon, rowboat, M.33 and dolphin in one visit. The pass-by and the two views: round 8 (19.6). **In the game today (`flight-look-moanara-a`: 18's own look flight, unchanged, the red M.33, the Moanara Isles, the sound on and recorded):** three changes of view (chase to close at 102.8 s, to the cockpit at 103.6, back to chase at 104.5); the shift between the craft and the listener is 0.0 cents in every one of the 1,179 frames flown faster than 20 m/s (median, 95th centile and largest), and in no frame did the listener jump; one context, no fault, nothing at full scale (peak -5.5 dBFS). The same flight gives the levels it gave on 23 December (the take-off run -25.1 dBFS against -24.8; full power in the air -30.0 and each of the three bands to the tenth of a dB). 18's script stays 0.8 s in the close view and 0.8 s in the cockpit: too short to read the cockpit mix's band and width from the output (the two days' readings of those 0.8 s disagree with each other), so the settled cockpit mix rests on the renders. The script's own verdict is "not ok" for one reason that is neither the flight's nor the sound's: 22 page errors, `t.closest is not a function`, from the interface's key handler at each scripted key (07's `onPageKey`: 09's entry to 07 in `REQUESTS.md`, 2026-12-25 11:35; no player can cause it). On 23 December, in the earlier interface, the same flight had none | 17.4, 18.4: no pitch shift in 68 samples round three changes of view |
| G036 | Skimming, rowing, a clean entry, stone under water, weather | In the Swim and the two-flat outing: two clean entries (`water.entry.clean`), two flat (`water.entry.flat`), the tear at each `air:start`, one knock of stone (`under.stone`, 55 ms to its body); every confirmation's body within 131 ms of its event, the middle 45 to 50 ms, none over 150. The wind the soundscape is given follows the day (3.5 and 7 m/s). Rowing, a skim and the five moods: queued | 18.4: the scull, 11 of 11 skims found, five moods, 45 touches |
| G037 | The butterfly quiet; the Pteranodon's guessed call apart and off | The save's `pteranodonVoice` is false (or not yet written) at each of the fifteen steps of the Sound page check, and nothing in Astra's Sound page can set it (19.8, item 5). Aboard the monarch the arcade's whole output is 7 dB under the swimmer's (-48.3 against -41.4 dB, the same at every hour). The tests of the call's rules (off by default: ten minutes at rest, none; on: never in flight, never within 55 s) are in the 328 | 18.3, 18.4 |
| G041 | The music follows the body | In the Moanara Swim: the bed alone before the first tier; each of the eight times a tier was reached and held four seconds, its layer was at 1 by the next probe (ripple at tier 1, swell at 2, surge at 3); each of the four times the tier fell with a probe either side, the layer above it had come down (to 0.03 to 0.06, once to 0.76 two seconds after the fall). In the original island's Swim (a body that tires in every event: 41 tier events): 21 of 21 tiers reached and held had their layer up; at each of the eight falls to tier 2 the surge layer was down by the next probe (0.01 to 0.14), and at the one fall to tier 0 the ripple layer (0.02); after the ten falls to tier 1 the swell layer was down (four times, 0 to 0.09), still fading at a probe that came within two seconds (four times, 0.16 to 0.9), or the body had already climbed back to tier 2 (twice) | 17.3 |

### 19.8 What nobody has heard, and what is Lekan's

1. Whether David is clear at the peak and on the way home in the Moanara Isles, and in the first swell line on the original island (19.4): the excerpts. The same two lines on the original island are the control. If any of them is hard to follow, the choice is his: leave it, lower Tidewater's own soundscape while a line sounds, or hold a line while the whale is that close. Nothing was changed.
2. Whether each aircraft sounds like its own engine (19.6): the sweeps, passes and cruise pairs, and the recorded sorties.
3. Whether each place sounds like where it is (19.5).
4. A dawn in the calendar, or not (19.5).
5. The Pteranodon's guessed call has no switch in the default interface (Astra's Sound page is Sound · M, Narration, Everything, Music): it stays off, as his rule of 2026-12-20 has it, and can be turned on only under `?ui=port` or `?soundPteroVoice`. A row for it would be a new control in his approved design.
6. The swell line said twice in one outing (once in an event, as its rule has had it since 2026-12-09): heard for the first time today, because the body tired in two events.
7. The opening line's first tenth of a second, 1.6 to 1.8 dB over its own level when the launch press is the first press of the visit (19.4).
8. As before: the public redistribution rights of the supplied voice (18.5).

### 19.9 Every run

**In the browser, on the box** (paths are in the run folder; a result names the interface and the world it read from the page):

| Began (EST) | Run | Kind | Of | World · interface | Result | Record |
|---|---|---|---|---|---|---|
| 10:36:21 | startup-moanara-01 | browser check | trial `55936b35` (06 at `2f7d28ea`) | archipelago · astra | **35 of 37**; failed: fresh one opening on the normal host, all six decoded; master mute during speech, restored without duplicate (both were the check's own wall-clock waits on a loaded box: mended, and passed in startup-moanara-02) | `evidence/box/checks/startup-moanara-01/` |
| 10:44:16 | sheet-moanara-01 | browser check | trial `55936b35` (06 at `2f7d28ea`) | archipelago · astra | **20 of 20** | `evidence/box/checks/sheet-moanara-01/` |
| 10:50:15 | returning-moanara-01 | browser check | trial `55936b35` (06 at `2f7d28ea`) | archipelago · astra | **14 of 14** | `evidence/box/checks/returning-moanara-01.json` |
| 10:58:05 | startup-moanara-02 | browser check | trial `55936b35` (06 at `2f7d28ea`) | archipelago · astra | **11 of 11** | `evidence/box/checks/startup-moanara-02/` (the script run from the box area's working copy) |
| 11:06:29 | swim-today-moanara-a | recorded play | trial `55936b35` (06 at `2f7d28ea`) | archipelago · astra · served build verified | PASS: 1 outing(s) from the standing start to the ending by body, every rest at least as long as its event<br>1 context, faults 0, 0 over full scale, peak -6.8 dBFS; said 4, missed 0; confirmations to the body: median 45.4 ms, most 107.9 ms, over 150: 0; lines by identity: start r 0.9582, offer r 0.9532, peak r 0.911, glide r 0.7778 | `evidence/box/play/swim-today-moanara-a/`, `evidence/box/measure/*swim-today-moanara-a*` |
| 11:20:51 | flat-moanara-a | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra · served build verified | PASS: 2 flat entries (3.5, 3.4 m)<br>1 context, faults 0, 0 over full scale, peak -7.6 dBFS; said 2, missed 0; confirmations to the body: median 50.4 ms, most 130.7 ms, over 150: 0; lines by identity: start r 0.9436, flat r 0.8732 | `evidence/box/play/flat-moanara-a/`, `evidence/box/measure/*flat-moanara-a*` |
| 11:35:08 | habitat-moanara-01 | browser check | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra | **6 of 7**; failed: UNDER WATER IS TOLD FROM ABOVE: the listener is under at the station put under and at no o (the failure is the finding: a swimmer's camera is under the surface at every station: section 19.5; the check now reports it) | `evidence/box/checks/habitat-moanara-01/` |
| 12:02:56 | swim-each-moanara-a | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra | NEVER PLAYED: ended by its id at 12:11 while it was still waiting for a play slot (the order of the queue was changed: the original island first) | `evidence/box/log/play-swim-each-moanara-a.log` |
| 12:11:56 | startup-legacy-01 | browser check | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | legacy · astra | **37 of 37** | `evidence/box/checks/startup-legacy-01/` |
| 12:15:33 | sheet-legacy-01 | browser check | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | legacy · astra | **20 of 20** | `evidence/box/checks/sheet-legacy-01/` |
| 12:43:10 | returning-legacy-01 | browser check | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | legacy · astra | **14 of 14** | `evidence/box/checks/returning-legacy-01.json` |
| 13:06:42 | swim-each-legacy-a | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | legacy · astra · served build verified | PASS: 1 outing(s) from the standing start to the ending by body, every rest at least as long as its event<br>1 context, faults 0, 0 over full scale, peak -7 dBFS; said 6, missed 0; confirmations to the body: median 45.5 ms, most 110.3 ms, over 150: 0; lines by identity: start r 0.9532, offer r 0.9459, swell r 0.8943, peak r 0.936, swell r 0.9689, glide r 0.9508 | `evidence/box/play/swim-each-legacy-a/`, `evidence/box/measure/*swim-each-legacy-a*` |
| 13:25:23 | fly-s6b-moanara-a | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra | NEVER PLAYED: ended by its id at 13:28 while it was still waiting for a play slot (the Mac had fallen under its 3 GiB stop line and the sitting wound down); played later as fly-s6b-moanara-b | `evidence/box/log/play-fly-s6b-moanara-a.log` |
| 15:23:33 | flight-look-moanara-a | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra | no lab verdict (a script of its own)<br>1 context, faults 0, 0 over full scale, peak -5.6 dBFS; said 1, missed 0; confirmations to the body: median 60 ms, most 63.8 ms, over 150: 0; taxiing: blade line +53.7 cents; the take-off run: blade line -0.5 cents; full power in the air: blade line -0.1 cents | `evidence/box/play/flight-look-moanara-a/`, `evidence/box/measure/*flight-look-moanara-a*` |
| 15:39:29 | fly-s6b-moanara-b | recorded play | trial `50fb6b02` / `8a5411e2` (06 at `7c7f192c`) | archipelago · astra | NO RESULT YET when this table was made: waiting for a play slot, or playing | `evidence/box/log/play-fly-s6b-moanara-b.log` |

**Offline renders, round 8** (the trial's code, `make/render.mjs`, CPU only, not a run of the game): 20 sequences, 0 clipped; the figures of 19.6; `evidence/box/measure/round8/`.

**Earlier recordings measured again with today's tool** (`tools/box/envelope.py`; the craft's sound code has not changed since they were made): the M.33's whole sortie by body of 2026-12-23 (blade line +0.1 cents on the take-off run, +0.6 at full power in the air, +1.4 in cruise, found in 99 to 100 % of frames; at tick-over and with the throttle closed neither line stands out, as designed), 18's two flights, the scull and the Pteranodon of that day; `evidence/box/measure/envelope-dec23-*.json`.

**Mechanical** (the box; `tools/box/mech3.sh`, a plain copy of box.sh's two verified layers, byte for byte its source before and after):

| | Trial `55936b35` (06 at `2f7d28ea`) | Trial `50fb6b02` (06 at `7c7f192c`) | **The tip, in the box trial `06-sound-trial-A-tip-20261225`** (`a6d945f2`: A + 07 + 06 `bc69c788` + 02; then `f5c8843b` with 06 `bdb00baa` merged) |
|---|---|---|---|
| Types (`npx tsc --noEmit`) | pass | pass | pass at `a6d945f2` and at `f5c8843b` |
| `test/arcade.ts audio`, each world | 327 of 327, 327 of 327 | 328 of 328, 328 of 328 | 328 and 328 at `a6d945f2`; **329 of 329 and 329 of 329 at `f5c8843b`** (the four events of `5a0cebda`) |
| `test/arcade.ts ui` | 197 of 197 | | (in the suite) |
| The whole arcade suite, the original island | **4,320 of 4,320** in 122 files | | **4,321 of 4,321** in 122 files at `a6d945f2` |
| The whole arcade suite, the Moanara Isles | **4,284 pass, 1 fails**: `bay/swim.ts`, the sea stack at burst pace (candidate A's own: 10's entry to 08 and 19 of 2026-12-25 00:19, the same figures) | | **4,285 pass, 1 fails**: the same one, the same figure (-1.07 m) at `a6d945f2` |
| `tools/arcade/check.sh` | | | 12 of 13 groups at `a6d945f2`: the one failure is that suite's one failure |
| Unit, controls | pass, pass | | 101, 99 |
| Golden signals | 18 of 18 byte-identical; 5 named skips (tapes not on the box) | | 18 of 18; the same skips |
| Local assets, flag list | 855 files; current (79 flags) | | 857 files; current (79 flags) |
| Harness files parse (`node --check`) | | | all, at `f5c8843b` |

The whole suite was not run again at `f5c8843b`: between the two trial commits 06 changed four entries of one list, one test and tools, and the audio tests and the type check were run on them.

**Not run when this table was last made** (queued on the box behind the shared play slots, one run of 06's at a time; a slot came every 13 to 46 minutes with seven owners waiting; the run folder's `RUNS.md` and `PROGRESS.md` are newer than this page if runs came in after it): the S.6B's and the M.C.72's sorties; the scull; 18's long water flight; the M.33's sortie with the cockpit view held; the five moods; the habitat check on the original island; a second recorded Swim in the Moanara Isles (the swell line there); the moods and the flat line on the original island; the Pteranodon. **Dropped from the morning's list as not needed for any ID's proof today** (each has its proof of 2026-12-23 at the same sound code): the deep tour, the monarch's free flight, a third startup run, a clean-leap outing, the controls check, the M.33 on the original island. **Not run at all today:** anything on the Mac (no game was run there), a real output device, Safari, a person.
