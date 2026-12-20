# 06 Sound: what is known about how these things sounded, and what the game does about it

Written by prompt 06 Sound (Claude Fable 5.2), 2026-12-09 and 2026-12-20. It is the record the prompt's item 12 asks for: for each engine and each animal, what it was or is, what is known of its sound and from whom, what survives, what recordings exist and who owns them, and what its mechanics predict.

**Every statement carries a grade:**

| Grade | Meaning |
|---|---|
| **Measured** | Measured on a surviving machine, a living animal or a fossil, or written down at the time. |
| **Modelled** | Calculated from drawings, bones or first principles. It depends on assumptions, which are named. |
| **Reconstruction** | A reasoned picture that rests on relatives or that specialists still argue over. |
| **Unknown** | No evidence. Anything the game does here is a choice, and is labelled as one. |

**How far this research went, said plainly.** It began from the package's `RESEARCH_ADDENDUM_FLIGHT_AND_SOUND.md` (2026-12-09) and from prompt 04's own sourced table (`craft/seaplane/figures.ts`, printed in `docs/arcade/04-seaplanes.md`). Two research helpers were started on 2026-12-09; both were cut off by a usage limit. The engine helper wrote nothing; the other got as far as the ElevenLabs terms (section 6). On 2026-12-20 I ran three web searches of my own. **Where a line below says "search summary", I read a search engine's summary of a page, not the page.** Nothing here was checked against a primary document by me except prompt 04's table, which cites its own.

**The result for the game, in one paragraph.** No recording of a running Curtiss D-12 or Rolls-Royce R was found, with any licence. Authentic recordings of a Fiat AS.6 exist (a restored engine was run in public in 2023) and belong to the people who made them. No recording of a named relative with a clear public-domain or CC0 licence was found and verified in the time there was. So **every engine and propeller sound in the game is an approximation, synthesised from the mechanics below, and is labelled so** in the manifest, the credits and the listening page. Neither animal has a recording either: a Pteranodon cannot have one, and a monarch makes no sound a person hears. Their sounds are approximations too, and say what was really recorded.

---

## 1. Curtiss D-12 (Macchi M.33, 1925)

| | | Grade | Source |
|---|---|---|---|
| Layout | Water-cooled 60-degree V-12, unsupercharged, bore 4.5 in, stroke 6 in (about 18.8 litres) | Measured | Wikipedia, "Curtiss D-12" (search summary 12-20); the addendum |
| Drive | Direct: the propeller turns at engine speed. The "D" is for direct drive | Measured | the same |
| Speed and power | 04 uses 2,200 rpm and about 450 hp. The US Air Force museum's fact sheet gives a rated 2,250 rpm (search summary). An endurance report rates an early engine 350 hp at 1,800 | Measured, with a small disagreement (below) | `figures.ts` (END12); nationalmuseum.af.mil |
| Propeller | Two blades, 7 ft 6 in (2.28 m), fixed pitch, tractor | Measured (secondary) | `figures.ts` (CARLE) |
| Where it sits | In a nacelle on struts above the hull, above and behind the pilot's head | Measured | the addendum; 04's record |
| Its condition in 1925 | The M.33s' engines were used 1923 engines; de Briganti finished third without using full throttle for fear of his, the other was withdrawn with ignition trouble ("misfired and needed careful handling") | Measured (contemporary accounts) | the addendum; `figures.ts` |
| Exhaust | Individual short stacks, one to a cylinder, open | Reconstruction (from photographs of D-12 installations; not checked for the M.33's nacelle) | |
| Survivors | The Smithsonian holds the CD-12 prototype, in storage or on loan; a D-12 is displayed at the US Air Force museum. **No evidence that any D-12 runs today** (a search on 12-20 and the addendum's on 12-09 both found none; the addendum notes one in a 1932 Gar Wood speedboat, not verified) | Search result, not a proof | si.edu; nationalmuseum.af.mil; warbirdinformationexchange.org |
| Recordings | **None found**, authentic or otherwise | Search result | |
| How it sounded, from anyone who heard it | **Not found.** 04's `character` line ("a hard, even bark") is its author's reading of the mechanics, not a quotation | Unknown | |

**What the mechanics predict (modelled).** A four-stroke fires each cylinder once in two turns, so twelve cylinders fire at `rpm / 60 x 6`: **220 a second at 2,200 rpm**, 33 at a tick-over of 330. In a 60-degree V-12 the twelve are evenly spaced, so that is a clean line with harmonics; the cylinders' small inequalities put a weaker line at every half engine order between. Two blades pass at `rpm / 60 x 2`: **73 a second at full speed**. Because nothing stands between crankshaft and propeller, **exhaust note and propeller beat keep the ratio 3 to 1 at every speed**: they rise and fall as one. Tip speed at rest at full speed is `2 pi x 1.14 m x 36.7 /s` = 263 m/s, Mach 0.77: a propeller that is loud and fairly buzzy, not yet rasping. Low-revving, open, uneven at tick-over.

**What the game does.** `make/engines.py`, `m33`: stub length 0.30 m (an assumption: it puts the stacks' own ring near 430 Hz), cylinders unequal by 15 % with misfires at tick-over (7 % of firings) for "tired"; open intakes breathing at the firing rate (it is unsupercharged); no supercharger layer. Kind: **approximation**.

**Disagreement with 04's figure.** 2,250 rpm (the museum's "rated rpm", search summary) against 04's 2,200 ("the standard D-12's 2,200"). It is 2 %, a third of a semitone, and I did not read the museum's page. Not raised as a request; noted here for whoever checks.

## 2. Rolls-Royce R (Supermarine S.6B, 1931)

| | | Grade | Source |
|---|---|---|---|
| Layout | Supercharged 60-degree V-12 of 36.7 litres | Measured | the addendum; Wikipedia "Rolls-Royce R" |
| Speed and power | 3,200 rpm and about 2,350 hp in 1931 race trim (sources give 2,300 to 2,530) | Measured, the sources differ | `figures.ts`; Wikipedia (search summary 12-20) |
| Drive | A reduction gear. 04 uses 3,200 to 1,770 rpm, a ratio of 0.553 (from Weyl's NACA memorandum, whose take-off torque figure agrees). My memory has 0.605 for one mark of the engine; a search on 12-20 did not confirm it and its summary of the page was garbled | Measured (04's source); my figure is unverified | `figures.ts` (TM712) |
| Propeller | Fairey two-blade fixed-pitch duralumin airscrew, 9 ft 1.5 in (2.78 m) | Measured (maker's figure) | `figures.ts` (AC154, FL31) |
| Supercharger | Single-stage, with a double-sided centrifugal impeller turning at "almost 8 to 1" of crankshaft speed; boost up to about 18 psi | Measured (secondary; search summary 12-20) | Wikipedia "Rolls-Royce R" |
| Impeller vane count | Not found | **Unknown** | |
| Exhaust | Short open stubs, a metre or two ahead of the pilot | Measured (photographs; the addendum) | |
| Survivors | Three on display in British museums. **No evidence that any R has run since the 1930s**; the type is absent from lists of airworthy Rolls-Royce piston engines | Search result, not a proof | the addendum |
| Recordings | None found of a running engine. Sound newsreels of the 1929 and 1931 contests exist and belong to commercial archives (British Pathé, British Movietone / AP Archive): not located or verified by me | Search result; the newsreels are a lead | the addendum |
| How it sounded | 04's line: "Very loud: 2,350 hp through stub exhausts with a supercharger whine above it, the big airscrew turning slowly (blade tips near the speed of sound at full power)". No first-hand description was found by me | Reconstruction | `figures.ts` |

**What the mechanics predict (modelled).** Firing at `3,200 / 60 x 6` = **320 a second**; blades at `1,770 / 60 x 2` = **59 a second**. The gear puts the exhaust note 5.4 times above the propeller's beat (the D-12's is 3.0): **a high, hard exhaust over a slow heavy beat** is this aircraft's signature. The impeller at about 7.9 times crankshaft speed turns at about 420 a second at full speed: a whine that climbs with the engine, with a vane-passing tone some multiple above it (which multiple is unknown). Tip speed at rest: 258 m/s, Mach 0.75; at 650 km/h the blade tips' own path through the air is at about Mach 0.92, which is where "near the speed of sound" comes from.

**What the game does.** `s6b`: stub length 0.14 m (ring near 1 kHz: a harder, brighter crack), cylinders unequal by 7 %, more popping in the stubs on a closed throttle (racing fuel, short stubs), no intake breath. Supercharger layer: impeller at 7.9 x crankshaft; **16 vanes is an assumption** (the count is unknown), so its upper tone is a guess at a real thing's pitch. Kind: **approximation**.

## 3. Fiat AS.6 (Macchi-Castoldi M.C.72, 1931 to 1934)

| | | Grade | Source |
|---|---|---|---|
| Layout | Two Fiat AS.5 V-12s in tandem on one crankcase line: 24 cylinders, about 50.3 litres, supercharged | Measured | Wikipedia "Fiat AS.6"; oldmachinepress.com (the addendum's sources) |
| Drive | Each half drives one of two coaxial two-blade propellers turning opposite ways, through one shaft inside the other. 04 uses 3,300 engine rpm and 1,950 at the propellers (a 0.60 gear) | Measured (secondary); 04 marks the propeller speed as derived | `figures.ts` (OMP, TM944) |
| Were the two halves locked together? | No: they were not mechanically coupled, which was the point (each half starts and runs by itself; the pair cancel torque) | Measured (secondary) | the addendum |
| Supercharger | One, driven by the rear half, at about 17,000 rpm, taking about 250 hp | Measured (secondary) | the addendum |
| Propellers | 8.5 ft (2.59 m), fixed pitch, the two set to different pitches | Measured (secondary) | `figures.ts` (OMP) |
| Power | 2,300 hp on a one-hour run in 1931; about 2,850 to 3,100 by the 1934 record of 709 km/h, which still stands for piston seaplanes | Measured (the sources differ) | the addendum |
| Survivors | Three. **One was restored to running order and run in public on 22 October 2023 at the Idroscalo di Desenzano**, the seaplane base the M.C.72 flew from; the first successful test run was a few days before | Measured (reported) | vintageaviationnews.com (search summary 12-20) |
| Recordings | **Authentic recordings exist** (the 2023 runs were filmed). They belong to whoever made them. Whether both halves and the propellers were run is not established | Measured that they exist; their content is unverified by me | section 7 |

**What the mechanics predict (modelled).** Each half is a V-12 firing at `3,300 / 60 x 6` = **330 a second**. Two engines that are not locked never turn at exactly the same speed: **their two notes beat slowly against each other**, a few times a second at most. That is a real and defensible signature, and the M.C.72's alone among the three. Each propeller's two blades pass at 65 a second; turning opposite ways, a blade of one meets a blade of the other **four times a turn, 130 a second**, twice one propeller's blade rate: the harsh buzz contra-rotating aircraft are known for (the general result is in the Cambridge paper the addendum cites). The supercharger at 17,000 rpm is 283 a second.

**What the game does.** `mc72`: every exhaust loop is one V-12 half; the engine plays each loop **twice**, the second a slowly wandering 0.25 to 0.9 % away from the first (so the two beat one to three times a second at full speed: the amount is an assumption inside "not locked"); each propeller is its own loop set, the second likewise a shade off; a third loop set is the blades crossing, at the sum of the two propellers' rates. Supercharger: 17,000 rpm at full speed; **16 vanes is an assumption**. Kind: **approximation**. This is the engine for which an authentic recording could replace an approximation, if its owners agree (section 7).

## 4. The three side by side: what should tell them apart by ear

| | M.33 | S.6B | M.C.72 |
|---|---|---|---|
| Exhaust note at full speed | 220 Hz | 320 Hz | 330 Hz, twice over, beating |
| Propeller beat | 73 Hz | 59 Hz | 65 Hz each, and 130 Hz where they cross |
| Note over beat | 3.0 | 5.4 | 5.1 |
| Supercharger | none | a whine, about 420 Hz at full speed and a tone above | a whine, 283 Hz and a tone above |
| Character from the mechanics | low, open, exhaust and propeller as one; uneven at tick-over | a high hard exhaust over a slow heavy beat, a whine over both | two engines that drift against each other; a buzz in the propellers |

These are what `test/arcade/audio/engine.ts` checks in the model and what `make/measure.py lines` looks for in the rendered sound.

**What is assumed in every engine, and is not evidence:** the shape of one exhaust pulse (a fast front, a slower tail, the stub's quarter-wave ring, a burst of jet noise); the speed of sound in the exhaust gas (520 to 570 m/s); the firing order (a common 60-degree V-12 order, the banks alternating); that the starter is a compressed-air start for the two racers and a hand swing for the D-12, compressed into the 2.2 seconds prompt 04's starter takes (04's own note calls that a convenience: these engines took minutes). The propeller's harmonic strengths follow Gutin's formula for the tip speed, which is modelled physics and not an assumption of mine.

---

## 5. The animals

### Pteranodon

| | | Grade | Source |
|---|---|---|---|
| The wing | A membrane from a very long fourth finger to the hind limb, stiffened by internal fibres, its camber and tension under the animal's control; spans of 6 to 7 m in large adults | Measured for soft tissue in other pterosaurs, reconstruction for Pteranodon | the addendum, section 1 (Palmer 2011; Witton and Habib 2010) |
| How it flew | A slow soarer in rising air; flapping brief and costly (the launch, a few strokes to reach lift, the flare) | Modelled | the same |
| Wing stroke rate | 05 flies it at 2 strokes a second for a player's beat | A choice of prompt 05's, inside published estimates it cites | `craft/bird/pteranodon/species.ts` |
| The launch | A four-limbed vault off the folded wings (Habib 2008) | Reconstruction from measured bone strength | the addendum |
| **The sound of its wing** | **No evidence at all.** What can be argued: a large flexible membrane under tension moves air broadly and has no hard feathered edge, so a stroke is a low, soft-edged push of air, and a cambered wing shedding speed fills and luffs as sailcloth does | **Reconstruction** (from physics and analogy; large bats are audible in flight, sails are) | |
| **Its voice** | **No part of any pterosaur's vocal anatomy is preserved.** Its living relatives make sound in different organs (birds a syrinx, crocodilians a larynx). Nobody knows whether it called, or how | **Unknown** | the addendum |

**What the game does.** Movement only, all approximations, each saying what was really recorded: a wing stroke is a fishing rod swung through the air, slowed four times (a broad whoosh of about the right length, nothing sharp in it); the air over the wing is coastal wind with its gusts levelled and its top removed, following airspeed; the flare is wind in palm fronds, slowed, following how low, slow and pitched-up it is; the vault and the landing are footsteps on stone, slowed, with the rod again for the wings. **It has no voice.** The game's one guess at a voice (a slow hiss of breath and five dry knocks of a long bill: no call) is marked speculative in the manifest, the credits and the listening page, is **off unless the player switches it on** (Lekan, 2026-12-20), and even then plays only at rest, rarely. Prompt 05 asked that it be given no call presented as known (REQUESTS.md, 2026-12-09); it is not.

### Monarch butterfly

| | | Grade | Source |
|---|---|---|---|
| Wingbeat | About ten a second; 05 uses 9.8 | Measured | `craft/bird/butterfly/species.ts`; the addendum, section 2 |
| Sound | **Silent to a person at any ordinary distance.** A few centimetres from the ear, a faint soft flutter | Measured | the addendum |

**What the game does.** Nothing is invented. Being a butterfly sounds like the place from ten centimetres up: one field recording of wind in fronds with the day's insects in it, sped up a little (smaller leaves), loudest low in the grass and fading with height; a breeze; a gust as the one loud thing in its world. A wing sound exists only with the listener within 0.6 m, is five soft puffs at the wingbeat rate, and is held at least 8 dB under the grass by a tested rule. Landing on a flower is a tenth of a second of a grass stem, 17 dB under the grass.

### Common murre

Deferred (Lekan, 2026-12-09: its scan cannot open its wings). Nothing was made. For when it is: fast whirring wings, a pattering run off the water, a rolling growl at the colony; real recordings exist and many forbid commercial use, so each licence has to be read (the addendum, section 5).

### Under water: what is really heard in a warm bay

Tidewater already plays a hydrophone recording of a cove (snapping shrimp crackle and low rumble) and the humpback's song by distance. The addendum and the prompt list what else belongs: bottlenose dolphins' whistles and clicks. A person under water hears through the skull: the top end and all sense of direction go (reconstruction from human hearing; not sourced further here). **What the game does:** closes its own world's top from 1,100 Hz just under the surface to 500 Hz a few metres down and drops it 22 dB; adds the low band of that same hydrophone recording below three metres ("the weight of water"); gives the drowned temple a hollow layer made from the same recording through five narrow resonances. **Luma's whistle and clicks are not in the game:** the two that were generated do not measure like a bottlenose dolphin's (nothing above 3 kHz; its whistles are several kilohertz and up), so they are held back and she is silent. Authentic recordings exist in public archives (NOAA's among them); none was fetched or verified.

---

## 6. ElevenLabs: what the terms said on 2026-12-09, and what was done on 2026-12-20

Read by the second helper on 2026-12-09 from the pages themselves (its note is `research/H2-animals-world-elevenlabs.md` in the first run folder):

- Terms of Service 1(c), dated 9 October 2026: a free user "may only use the Services for non-commercial purposes"; a paid user "may use the Services for commercial purposes".
- Help centre: the free plan "does not include a commercial license"; content published from it must be attributed ("elevenlabs.io"); "Content created outside of a paid subscription (before or after) cannot be used commercially".
- ElevenCreative Terms, Exhibit 4: output may be built into games and other productions "for commercial purposes only where your plan permits commercial use", and may not be sold or distributed as stand-alone sound files or a library.
- Prices: sound effects 200 credits a generation, or 40 a second with a set length. Free 10,000 credits a month; Starter 6 dollars for 30,000; Creator 22 dollars for 121,000.

**The account is on the Free plan.** On 2026-12-09 I held all generation for that reason and put the question to Lekan. On 2026-12-20 he answered: the licensing question is resolved, he has the approvals and rights, and the narration is to be generated under the existing account and spending arrangements. So, on 2026-12-20, from the Mac (the key never left it):

| | Made | Credits | Used in the game |
|---|---|---|---|
| Narration, six lines, voice "George" | 6 clips | 194 | **Yes** (`voice.*`; narration is off unless the player turns it on) |
| The same six, voice "River" | 6 clips | 194 | No: runner-up, on the listening page |
| Effects: a dolphin whistle, dolphin clicks, a membrane wing stroke, a sail filling, and one loop for each engine | 7 clips | 1,020 | **No.** The two dolphin sounds are held back (section 5); the other five are runners-up for A/B on the listening page |

Nothing was bought. The manifest's source line for each narration clip records the model, the voice, the date and **that the account was on the Free plan when it was made**, and the credits carry the attribution that plan asks for. If the game is ever sold, the plan's own words above are what apply to those six clips: that is Lekan's call, and this record is here so that it can be made knowingly. Regenerating them on a paid plan is one command (`make/elevenlabs.py tts`) and about 200 credits.

---

## 7. Recordings worth asking their owners for (asking is Lekan's; nobody was contacted)

| What | Who appears to hold it | Where it was seen | Why it matters |
|---|---|---|---|
| **The Fiat AS.6 running, October 2023, Desenzano del Garda** | The restoration is associated in the coverage with **Leonardo Sordi** ("more than three decades of experience working with antique engines") and a workshop named **Il Magnete**; the public run was an event at the Idroscalo di Desenzano. Who owns the footage and its sound is **not established**: the organisers, the restorer, or whoever filmed | Vintage Aviation News, "Awakening of the Myth: Fiat AS.6 Engine of Macchi-Castoldi Fame Roars to Life" (vintageaviationnews.com); a start-up video posted by Stormo Magazine on 28 October 2023 (stormomagazine.com forum); La Nazione's report (all search summaries, 12-20) | The only authentic sound of any of the three engines. A minute of it, start to steady running, would let the M.C.72 be labelled authentic for its exhaust. Ask also whether both halves and the propellers were turning |
| Sound newsreels of the 1929 and 1931 Schneider contests | British Pathé; British Movietone (AP Archive) | Not located by me; the addendum's lead | The only period sound of a Rolls-Royce R, if any of it is the engine and not a dub |
| A running Curtiss D-12 | Unknown. The addendum names a 1932 Gar Wood speedboat with a running engine (unverified) | | The only path to an authentic D-12 |
| Named relatives with clear licences | Not found and verified in the time there was. Candidates the addendum names: Curtiss Conqueror or Liberty for the D-12; Rolls-Royce Griffon (Spitfire XIV / XIX, Shackleton) for the R; the Shackleton for contra-rotating propellers | | A "related" recording, honestly labelled, could be layered under an approximation or replace it |
| Bottlenose dolphin whistles and clicks | NOAA and other public archives | Not fetched | Luma is silent until one is in the manifest |

## 8. Not done, and not verified

- H1's engine research was never written; section 1 to 4 rest on the addendum, on 04's table and on three searches read as summaries.
- No recording was downloaded from anywhere outside the repository. Every recording in the game is one of Tidewater's own CC0 files, re-cut.
- The firing order, stub lengths, gas temperature, vane counts and the amount by which the AS.6's halves drift are assumptions of the synthesis, named as such above and in `make/engines.py` (`ACOUSTIC`).
- Nobody has heard any of it. Whether a person who knows these engines would recognise each is the one question this record cannot answer.
