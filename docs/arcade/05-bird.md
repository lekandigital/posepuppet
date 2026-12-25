# 05 Bird: a Pteranodon and a butterfly, flown by body (record)

Prompt 05 of the Tidewater game package (v3), run by Claude Fable 5.2 on 2026-12-09 from the
MacBook, with all play and pictures on the box's AMD card. Branch `game/05-bird`, from tag
`game-keel-v1`. One helper was used: a research helper (Claude Fable 5.2, web research only),
which compiled the published figures for the two animals; they are in the species files and in
"The species record" below.

**What Lekan changed on 2026-12-09, on top of the prompt.** The Pteranodon and the butterfly
first, fully playable, on the models he chose and had rigged. The common murre is left out if its
rig will not do; he will mend the bird himself later, and it must not hold up the other two.
Everything else in the prompt stands. The murre's rig will not do (the scan's wings cannot open:
`src/arcade/craft/bird/murre/README.md`), so **there are two animals here, not three**, and the
dive through the surface, which was the murre's, is not built.

**What Lekan asked on 2026-12-20, resuming it.** "Let me choose the monarch, take off from the
lighthouse into open air, steer smoothly down to the flowers, land and fly again. Keep the
Pteranodon's excellent glide intact." With it: the lighthouse as a real perch; a camera that follows
the flight path and not every wingbeat; an animal Mouse Aim after 18's separation of aim, heading
and view; V for the view and held C for free look; proof in play. Licensing is settled (he has the
approvals and rights; provenance and credits stay). The murre stays deferred. Nothing on the box
is deleted or overwritten. The sections "What the flights of 2026-12-20 showed", "The monarch on
the lighthouse", "Mouse Aim", "The camera", "The Pteranodon's glide, held" and "The wind over a
wood" are that day's work; "Evidence" covers both days and says which.

**What Lekan asked on 2026-12-22.** The butterfly was still incomplete in ordinary wind: the bay's
normal breeze carried the monarch away from the lighthouse, kept it from the nearby flowers and
made coming home practically impossible (08's flights of 12-21 in the finished bay). Mend that,
plausibly for the animal, without making it a miniature airplane, without taking the wind away and
without touching the other fliers; coordinate with 08's 19 headland flowers; fly the route in calm
noon, sunny haze, evening and moonlit by ordinary controls, with recordings and measurements. The
section "The monarch in the ordinary breeze" is that day's work, and "Evidence of 2026-12-22" what
shows it.

The rules everyone works to are in `CONTRACT.md`. This file is the record: what was built, the
species and where each figure comes from, what each level of evidence shows, what is left for a
person, and what the other prompts need from it.

## What was built

| | Where |
|---|---|
| Wing beats made with the arms, counted from the camera | `packages/body-input/src/flap.ts`; wired by the commit labelled `kernel(request)`, `154c4fd` |
| One flight for every winged animal: a body with mass in moving air, a wing that is held, beaten, cambered or drawn in | `src/arcade/craft/bird/core/flight.ts`, `types.ts`, `polar.ts` |
| The air: the game's own wind with height, gusts, the island's wake, slope lift, rising air over warm ground, the shelter of plants | `core/air.ts`; `butterfly/plants.ts` |
| Body or keyboard turned into what the player is asking | `core/intent.ts` |
| The craft every animal is; the model; the chase camera; where they live; what they publish | `shared/FlyingAnimal.ts`, `AnimalModel.js`, `camera.ts`, `home.ts`, `events.ts` |
| The Pteranodon: its figures, the vault, the flare, the walk, the sea | `pteranodon/species.ts`, `Pteranodon.ts` |
| The butterfly: its figures, flowers to settle on, warmth, plants that shelter and shade | `butterfly/species.ts`, `Butterfly.ts`, `flowers.ts`, `plants.ts` |
| The lighthouse as where the monarch lives: the gallery's rail, home asked each time it goes home, the walls kept out of its path | `butterfly/lighthouse.ts`; `module.ts` (`findHome`) |
| Mouse Aim: an aim, the animal's own steering to it | `core/aim.ts` |
| Settings and rebindable keys; the mouse (pointer lock, focus loss, a test's stand-in) | `shared/settings.ts`, `shared/pointer.ts` |
| A flight written down frame by frame, for tests | `shared/trace.ts` |
| Registration (`chapter: 0`), choosing, settings, the `bird` state block | `craft/bird/module.ts`, `bird.flags.ts` |
| Two events | `src/arcade/events/bird/cards.ts`, `module.ts` |
| The models, reduced; how they were made; the membrane audit | `public/models/arcade/bird/`; `tools/assets/bird/` |
| Where a swimmer chooses an animal at the float | `shared/choose.ts`; one line of `world/Fleet.js`, the commit labelled `kernel(request)`, `14467c7` |
| Tests (348 checks in 14 files) | `test/arcade/bird/{flap,species,air,flowers,intent,home,approach,soar,glide,lighthouse,aim,camera,settings,choose}.ts` |
| Policies and drivers | `tools/playtest/policies/bird-*.mjs` (listed under "Evidence"); the box runner that deletes nothing, `bird-box.sh` |
| Credits | `public/models/arcade/bird/CREDITS.md` |

A species is a definition (`species.ts`: mass, span, wing area, how lift and drag change with the
wing's shape, what a beat does, how it turns) and a class for what is truly its own: how it leaves
the ground and meets it. A fourth animal is those two files and a model. There is no second
integrator and no flight code in either animal's class.

## How each is flown

The same key and the same gesture do the same thing in both. What the animal makes of it differs.

| The body | The keys | Pteranodon | Butterfly |
|---|---|---|---|
| Lean sideways, or tilt the arms like wings | A / D, ← / → | Banks: a wide turn that answers late (a full circle takes about eleven seconds) | A new heading at once (about 180° a second while the wings work) |
| Lean back / forward | W / S, ↑ / ↓ | Nose up: slower, down to its slowest clean flight / nose down: faster | Climb / dip |
| Beat the arms: out to the sides, up and down together | Space (tap, or hold) | One deep stroke for each beat. Dear: it has about 35 seconds of them and gets them back slowly | A burst of five wingbeats for each beat. Its wings beat 9.8 times a second whatever the arms do: the player sets when and how hard |
| Arms held wide | (nothing held) | Soars | Glides between bursts |
| Arms down at the sides | Q, held | Wings swept back: faster, sinking | Wings drawn in: beside a flower, or flying at one from under three metres, or low over the ground, it settles there; in the open it falls until they open again |
| Arms wide and high, held | Shift, held | The flare: cambered wings, slow, for landing on its feet | At rest: opens its wings to the sun |
| On the ground: squat, then stand fast; or one beat | Space (hold to gather, let go) | The vault from all fours | Lifts off |
| Both arms straight up, held 1.2 s, at rest | Enter at rest; Backspace anywhere | Leave it: a dolphin again | The same |
| | V | The next view: near, far | The same |
| | C, held (and the mouse) | Free look: the view turns round the animal and the animal is not steered; let go and the view comes back | The same |
| | X, held | Look back | The same |
| | R | Go home | The same: to the lighthouse's rail |
| | The mouse, after a click on the picture (Mouse Aim) | Point where to go: the view follows the hand, and it banks round to the aim, wide and slow. The left button beats | Point where to go: it turns to the aim at once and flies the slope the aim has. The left button beats |

On the ground the Pteranodon also walks (W) and turns (A / D). Every key in the table can be
rebound (`progress.section('bird').bindings`). Until 2026-12-20 C stepped the view; V and held C
are the aircraft's keys (18 Flight), so a player meets one grammar. By keys the butterfly's turn
and nose keys come on over an eighth of a second, and Space held with neither nose key holds the
height it has (W climbs, S dips): see "What the traced flights showed".

**It lands on what it aims at.** Drawing the wings in settles the butterfly on a flower within
1.1 m all round, or within 3 m and no more than 35° off its heading (`butterfly/flowers.ts`,
`inAim`); the last of the way is the animal's own, begun at the speed it came in with. This is an
invention for play, and it was needed: see "What the first flights showed" below.

**Framings.** A beat is read from the arms alone and a lean from the shoulders, so nothing needs
legs in the picture: a player framed from the waist up, or sitting, launches with a beat instead of
a squat and flies everything else the same way. The `seated` policies fly it that way.

**Settings, not difficulties.** `progress.section('bird')` holds `realism`, `armSteer`, `view`,
`mouseAim`, `aimSensitivity`, `aimInvertY` and `bindings` for 07's gear sheet (the exact table,
with labels and help text, is in `COORDINATION/REQUESTS.md`, 2026-12-20). With `realism` off
(`?birdRealism=off`) the wings stay spread when the arms rest and the air is gentled to under half
its lumps. Nothing is scored by any of them. An older save (three fields) is made whole without
losing what was set.

**Choosing one.** `fleet.board('pteranodon' | 'butterfly')`, from anywhere and at any chapter: what
07's menu will call. The player becomes the animal where it lives: the Pteranodon on its sea
stack, the monarch on the lighthouse's rail. Until there is a menu, `?animal=<id>` does it from the
address bar, and two spots on the water seaward of the float's west end carry the fleet's own
boarding prompt (Enter, or both arms up): the Pteranodon's ten metres west of the float's end and
five out, the monarch's twelve metres further out to sea. They were beside the float's end until
2026-12-20, inside a moored seaplane's reach, and a swimmer was offered the seaplane. (`?fly=` could not be used: Tidewater's free camera answers to it.)

**Free flight asks nothing.** Outside an event no cue, number, card, timer, target or ending is
put up. The read-out bar (height, airspeed, climb, the air, strength; for the butterfly the breeze
and its warmth) is information. Coming down is the player's business: both animals can rest for
as long as they like and nothing happens.

## The two are not one animal

From the tests (`test/arcade/bird/species.ts`), on the same core:

| | Pteranodon | Monarch |
|---|---|---|
| Mass, span, wing area | 26.4 kg, 6.0 m, 2.85 m² | 0.57 g, 9.9 cm, 31 cm² |
| Wing loading | 91 N/m² | 1.8 N/m² (a fiftieth) |
| Glides at | 10 to 12 m/s, 12 to 1, sinking 0.8 m/s | 2.6 m/s, 3.4 to 1, sinking 0.7 m/s |
| Slowest clean flight | 9.7 m/s (8.5 m/s flared) | it has none to speak of: it hangs on its wingbeats |
| Flat out | 14 m/s nose down | 4 to 5 m/s under steady beating; never more than a few |
| A full turn | 11 s, 19 m radius at 30° of bank | about two seconds |
| A beat | muscle power: thrust that buys speed and height, 2 m/s of climb, for 35 s | its own lift and push: 1.2 weights up, 0.75 forward, bobbing 5 mm a beat |
| Level flight by flapping | cannot be held (150 W sustained; 214 W needed) | is how it flies |
| A 2 m/s gust for a second | moves it a centimetre | carries it two metres |
| Rising air | its living: 2 m/s of lift carries it up at over 1 m/s | rides it too, when it finds it |
| Wind | a 3 m/s gust changes its wing's load by a whole weight | a breeze as fast as it flies: it keeps low and among plants |

## The species record

Each figure and each behaviour carries a grade and a source, in the species files as data
(`FIGURES`, `BEHAVIOUR`: the log and the menu can show them) and here.

- **measured**: a number someone measured on the animal, or for the Pteranodon on its bones or on
  a model of its wing in a tunnel.
- **modelled**: computed by published work from measurements, or by this game from such figures.
- **reconstruction**: an informed account of something no one can measure.
- **invention**: this game's own, chosen for play. Said plainly.

### Pteranodon (*Pteranodon longiceps*, a large male)

| Figure | Value | Grade | Source |
|---|---|---|---|
| Wingspan | 6.0 m | measured | large males 6 to 7 m from bones; Witton 2008's large morph is 5.96 m. The model file is 5.43 m and is drawn at 1.105 |
| Mass | 26.4 kg | modelled | Henderson 2010: 18.6 kg at 5.34 m (as used by Goto et al. 2022), scaled to 6.0 m. The published range for an animal this size is about 14 to 37 kg |
| Wing area | 2.85 m² | modelled | Henderson 2010: 2.26 m² at 5.34 m, aspect ratio 12.6, scaled |
| Greatest lift coefficient | 1.6; 2.1 with full camber | modelled | Palmer 2011: wing sections reached about 2.0 in the tunnel |
| Profile drag coefficient | 0.05 | measured | Palmer 2011, wind-tunnel sections with the bone faired (0.077 unfaired), as used by Goto et al. 2022 |
| Induced drag factor | 1.1 | modelled | Goto et al. 2022 |
| Body drag | 0.01 of the wing's area | modelled | Goto et al. 2022 |
| Wing beat | 2 a second | reconstruction | seabird scaling (Sato et al. 2009) gives 2.0 to 2.5 Hz at this mass, and its use for pterosaurs is disputed; the model's own clip is 2 a second |
| Burst power | 1300 W | invention | no muscle power is published for Pteranodon; sized so that flat-out beating climbs 2 to 3 m/s and can hold it for a moment at a standstill |
| Sustained power | 150 W | reconstruction | Brower 1983: sustained power "not enough for continuous level flapping"; set at three quarters of what level flight needs |
| How long a burst lasts | 35 s | modelled | Witton & Habib 2010: anaerobic burst flapping of 30 to 60 s (computed for *Quetzalcoatlus*) |
| Greatest bank | 35° | invention | a limit for play; Goto et al. 2022 compute circling to 40° |

| Behaviour | Grade | Why |
|---|---|---|
| Soars: gains height in rising air, spends it gliding | modelled | Palmer 2011: a slow soarer in thermals and along slopes |
| Sinks about 0.8 m/s at 10 m/s; glides about 12 to 1 | modelled | the glide relations with Palmer's drag and Henderson's mass (published for this drag: 11.6 to 1, least sink 0.90 m/s) |
| Beats its wings only in bursts; cannot hold level by flapping | reconstruction | Brower 1983; Witton & Habib 2010 |
| Launches by a vault from all fours | reconstruction | Habib 2008, from bone strength. No kinematics are published: the vault's speed and angle here are invented |
| Lands slowly with deeply cambered wings, stalling onto its feet | reconstruction | Palmer 2011; a trackway of a small pterodactyloid landing feet first (Mazin et al. 2009) |
| Rough air and strong wind trouble it | modelled | Palmer 2011: "extreme vulnerability to strong winds and turbulence"; here it follows from its light wing loading |
| Dips its head to the surface for a fish | reconstruction | fish in the gut of specimens (measured); how it took them is not known; skimming is ruled out (Humphries et al. 2007) |
| Can leave the water again with a push, at a cost | modelled | water launch is modelled as feasible for a small pterosaur (Pittman et al. 2022); for an animal this size it is this game's decision |
| Does not rest afloat for long | modelled | Hone & Henderson 2014: it floats low with the head near the water |
| Circles at 35° of bank at most, answers slowly | invention | chosen for play, within what its wing allows |
| It is silent | invention | its voice is unknown; none is given |

### Monarch (*Danaus plexippus*)

| Figure | Value | Grade | Source |
|---|---|---|---|
| Mass | 0.57 g | measured | Gibo & Pallett 1979: 566 ± 81 mg, 18 migrants |
| Wingspan | 9.9 cm | measured | COSEWIC 2016: 9.3 to 10.5 cm; the model is fitted to 9.9 |
| Wing area | 31 cm² | measured | from Gibo & Pallett's wing loading, 0.018 g/cm² |
| Wing beat | 9.8 a second | measured | Kang et al. 2018: 75 climbing flights of 9 monarchs, "fairly constant" |
| Bob of the body | 4.9 mm a beat | measured | Kang et al. 2018; here it follows from the beat's own lift (tested) |
| Glide | 3.5 to 1 at 2.7 m/s | measured | Gibo & Pallett 1979: 3.5 to 4 to 1 on dried specimens at 2.6 m/s; 3.0 m/s assumed alive |
| Cruise | 4.5 m/s | measured | Urquhart 1960 (18 km/h, paced by car); Knight et al. 2019 (about 4.1 m/s airspeed) |
| Turning | 185° a second | measured | Jantzen & Eisner 2008, on *Pieris rapae*: taken as the order of size for a butterfly |
| A beat's lift | 1.2 weights | invention | set so that a fresh, warm monarch climbs about 1 m/s and bobs 5 mm a beat |
| A beat's push | 0.75 weights | modelled | this wing's drag at 4 to 5 m/s is about 0.6 of its weight, and part of the push holds the nose up; at take-off the measured thrust is a ninth of the lift (Johansson & Henningsson 2021, on a fritillary) |
| Flies well warm | thorax about 30 °C | measured | flies well in the upper 20s and 30s (Kammer 1970; Masters et al. 1988: bare flight from 12.7 to 16 °C) |

| Behaviour | Grade | Why |
|---|---|---|
| Beats its wings 9.8 times a second whatever the player's arms do | measured | Kang et al. 2018 |
| Rises and falls with every beat; flies in bursts with glides between | measured | Kang et al. 2018 (the bob); monarchs glide and soar (Gibo & Pallett 1979) |
| Changes heading quickly, banks little | measured | Jantzen & Eisner 2008 |
| Wanders: every beat throws the path about | reconstruction | erratic flight is measured; its size here is chosen |
| A breeze carries it; it keeps low and in the lee of plants | measured | Gibo & Pallett: in headwinds, flapping within a metre of the ground, or grounded |
| Among plants the breeze is slack: about a third of the open wind at their tops, less below | modelled | the lifted wind profile over vegetation (displacement 0.7 of its height, roughness 0.1 of it) and the exponential profile inside it (Cionco 1965); the bay's plants are not a measured canopy |
| Rides rising air | measured | Gibo & Pallett; Gibo 1981: soaring to 300 m and more |
| Flies better warm: basks with wings open, cools in shade | measured | Masters et al. 1988; Kammer 1970. How much it matters by the hour is this game's: in the tropics by day, little |
| Lands feet first on flowers and on the ground; rests with wings closed | measured | ordinary behaviour; the time on a flower is not from a measured source |
| Cannot settle on water: it touches and lifts away | invention | a gentle rule for play; a real one would be lost |
| It makes no sound | measured | inaudible at any ordinary distance |

### References

Brower 1983, *J. Vertebrate Paleontology* 3(2) (Pteranodon as a glider and soarer; sustained power).
Cionco 1965, *J. Applied Meteorology* 4 (wind inside a plant canopy).
COSEWIC 2016, assessment of the monarch (size).
Gibo & Pallett 1979, *Canadian J. Zoology* 57 (monarch mass, wing loading, glide; soaring and flight in headwinds). Gibo 1981 (soaring height).
Goto, Yoda, Weimerskirch & Sato 2022, *PNAS Nexus* 1 (soaring performance of extinct giants; uses Henderson's and Palmer's figures).
Habib 2008, *Zitteliana* B28 (the quadrupedal launch).
Henderson 2010, *J. Vertebrate Paleontology* 30 (pterosaur body mass from three-dimensional models).
Hone & Henderson 2014, *Palaeogeography, Palaeoclimatology, Palaeoecology* 394 (floating posture).
Humphries, Bonser, Witton & Martill 2007, *PLoS Biology* 5 (skimming ruled out).
Jantzen & Eisner 2008, *PNAS* 105 (turning rates of a butterfly).
Johansson & Henningsson 2021, *J. Royal Society Interface* 18 (take-off forces of a butterfly).
Kammer 1970, *Zeitschrift für vergleichende Physiologie* 68; Masters, Malcolm & Brower 1988, *Ecology* 69 (thoracic temperature and flight).
Kang, Cranford, Sridhar, Kodali, Landrum & Slegers 2018, *Bioinspiration & Biomimetics* 13 (monarch wing beat and body motion).
Knight, Pitman, Flockhart & Norris 2019, *Biology Letters* 15 (airspeed of migrating monarchs). Urquhart 1960, *The Monarch Butterfly*.
Mazin, Billon-Bruyat & Padian 2009, *Proc. Royal Society B* 276 (a pterosaur landing track).
Palmer 2011, *Proc. Royal Society B* 278 (wind-tunnel tests of pterosaur wing sections; slow soaring, flared landing).
Pittman et al. 2022, *Scientific Reports* 12 (water launch of a small pterosaur).
Sato et al. 2009, *PLoS ONE* 4 (wing-beat scaling in seabirds).
Witton 2008, *Zitteliana* B28; Witton & Habib 2010, *PLoS ONE* 5 (size, mass and burst flapping of giant pterosaurs).

The figures were compiled by the research helper from these papers' texts and abstracts on
2026-12-09. Where only an abstract or a secondary quotation could be read, the figure is the one
quoted there; none was measured by this work.

## The air

The animals fly in the wind the waves have (`fleet.ctx.wind`, read and never written; by default
7 m/s at ten metres, blowing off the land). `core/air.ts` makes of it what a flier meets:

- **Height.** The log law: three quarters of the ten-metre wind at two metres over land.
- **Gusts.** Travelling lumps, a fifth of the wind over land, less over the sea, more in the lee.
- **The island's wake.** Behind ground that stands above the flier, upwind, the wind falls to a
  third. The home bay lies in the island's wake for the default wind.
- **Slope lift.** The wind's speed up the ground's slope; on the lee side the air sinks less than
  it rose on the other.
- **Rising air over warm ground.** Found once from the ground cover (sand, the village, open
  grass are warm; forest is cool): 14 plumes in the home bay, each 100 to 160 m across, rising up
  to 3 to 6 m/s in the afternoon, slanting with the wind they rise through.
- **Plants.** For the butterfly: the lee of each plant upwind, and the canopy it flies in or over.
  Over plants the wind's profile is lifted (about a third of the ten-metre wind at their tops),
  and it dies away down through them.

All of it is modelled or invented (the grades are in `core/air.ts`'s header); none of it is a
measurement of this bay, which has no weather to measure. **Rising air cannot be seen yet.** A
player finds it by the read-out (`AIR rising 2.6`) and by being lifted. A real soarer reads
clouds, birds and the ground; a request to 08 asks for a sign in the world.

**The water is untouched.** No file of the water, the waves, the wake or the vendored engine was
edited. An animal asks the water one thing, as every craft does: how high it is at a point.

## The Moanara Isles, and 18's flying

Neither is duplicated. The homes, the thermals and the flower perches are found from whatever
world the app built (`findLedge`, `findThermals`, the vegetation's own records), not from
coordinates of the home bay. 18's layer wraps craft of kind `fly` (aircraft); these are kind
`bird` and use none of its controls, cameras or physics. What the trial merges on the box showed
is under "Evidence".

## The models

Both were made for the engine by `tools/assets/bird/pack-animal.mjs`, run on the box
(`box-pack.sh`), from the lab's packages, which were read and never changed. The engine draws one
skinned mesh with embedded buffers and no morph targets, so every skinned mesh is joined into one
on the one skeleton; tangents and spare texture coordinates are dropped; textures are reduced;
clips are renamed, and keys that add nothing are thinned. Shape, weights and poses are the
authors'. The numbers are in each `*.pack-report.json` and in `CREDITS.md`. Both are by Animal
Animator under CC-BY-4.0 by their downloads' own licence files; the model lab's record said
"unknown: keep local". Lekan settled it on 2026-12-20 (he has the approvals and rights); the
credit and both records stay in `CREDITS.md`.

| | Was | Is |
|---|---|---|
| Pteranodon | 35.3 MB, textures to 4096 px | 3.86 MB, 69,542 triangles, 69 joints, four textures (2048, 1024, 1024, 256 px), seven clips |
| Monarch | 16.4 MB | 2.36 MB, 35,528 triangles, 60 joints, five 1024 px textures, eight clips |

The lab's flying clips carry the body about a metre and a half higher than its standing clips, so
the model is held by a body joint (`notarium`, `thorax`), not by its origin.

**The butterfly is a matter of data.** `MODELS` in `butterfly/Butterfly.ts` maps one model's file,
clip names, body joint and span; `ulysses` or another of Lekan's butterflies is one more entry and
a pack file. The monarch's figures are a monarch's: another species wants its own `species.ts`.

### The folded membrane (not mended: for Lekan)

The Pteranodon's wing membrane passes through itself. The lab found it; its bone offsets did not
cure it. The prompt set a bounded repair: weights or keying, on copies, on the box, the lab's own
audit before and after, and if that fails, a write-up. It failed. What was done:

**The lab's audit, made a script** (`tools/assets/bird/membrane-audit.py`, `box-audit.sh`; Blender
4.5 on the box's processor; the lab's method: wing triangles only, pairs that are not neighbours,
a crossing is an edge through another triangle with a chord over 10 micrometres). On the lab's
file it gives the lab's counts exactly. On the game's file:

| Pose | Crossings | Over 1 cm | Over 3 cm | Largest |
|---|---|---|---|---|
| `glide` (four frames) | 13 to 14 | 3 | 1 to 2 | 3.1 cm |
| `flap` (four frames) | 18 to 59 | 3 to 10 | 0 to 2 | 3.1 cm |
| `landing`, still flying (frame 73) | 17 | 3 | 0 | 2.3 cm |
| `stand` | 711 to 715 | 128 | 11 to 16 | 10.1 cm |
| `walk` | 748 to 759 | 143 to 146 | 14 to 15 | 9.9 cm |
| `launch`, crouched | 713 to 772 | 128 to 130 | 14 | 10.0 cm |
| `landing`, folded again (frame 97) | 791 | 141 | 14 | 10.0 cm |

Of 6,684 wing triangles. In flight the crossings are few and small. Folded, there are hundreds,
and over half of them are at one place: the membrane behind the first wing-finger joint
(`wing_phalanx_1`, about 200 on each wing), where the finger is keyed folded back through 118°
and the skin between finger and arm has nowhere to go.

**Repair 1: the weights at the knuckle** (`membrane-probe.py`, on a copy). Pairing coincident
vertices, smoothing the weights across the fold, widening the band, sharpening it:

| Variant | Folded (launch) | Flap | Glide |
|---|---|---|---|
| as it is | 768 | 55 | 13 |
| pair coincident vertices | 772 | 56 | 14 |
| smooth (3 passes; 8 passes) | 832; 862 | 117; 157 | 112; 114 |
| widen and smooth | 881 to 907 | 178 to 213 | 171 to 212 |
| sharpen | 1000 to 1083 | 353 to 403 | 118 |

Every variant is worse, and the ones that reduce the largest crossing (to 4 to 6 cm) spoil the
flying poses, which are the ones a player looks at longest.

**Repair 2: the keying of the fold** (`membrane-unfold-probe.py`, on a copy): the finger's fold
eased to a share of what is keyed.

| Fold kept | Crossings | Over 1 cm | Largest |
|---|---|---|---|
| all of it (118°) | 768 | 132 | 10.5 cm |
| 0.9 | 714 | 128 | 6.6 cm |
| 0.8 | 690 | 112 | 4.0 cm |
| 0.7 | 621 | 99 | 4.6 cm |
| 0.6 | 501 | 83 | 3.9 cm |
| 0.5 | 444 | 60 | 3.3 cm |
| 0.5, and the metacarpal too | 388 | 59 | 3.3 cm |

Half the fold removes four crossings in ten, and by then the finger is folded through 59° where
the author keyed 118°: a wing held half open on the ground (reasoned from the angle; that pose was
not rendered). The
target was no crossing a player can see; an order of magnitude was the least worth keeping.
Neither repair comes near it. **The membrane needs modelling, not weighting:** folded skin that is
gathered into pleats in the mesh, or a second, folded wing swapped in on the ground. That is work
on the model in Blender by someone who can look at it (`COORDINATION/LEKAN.md`, 2026-12-20).

**What a player sees of it** (stills `wing1`, 2026-12-09, looked at on 2026-12-20: each pose from
where the chase camera is, from two metres and from one). From the player's camera, on the ground
7.5 m behind it and in the air 9 m, nothing of it can be seen. From two metres the folded wing reads
as creased leather: the crossings look like wrinkles. From one metre there is a dark slit and a
sharp fold beside the wrist, where the membrane passes through itself; no camera of the game goes
that near (the far and near views are 2 and 1.25 spans on the ground). The game file has the
author's poses, unchanged.

## What the first flights showed

Nothing below was found by a test that existed beforehand. Each came from flying the animal in a
real page on the box, by keys or by a synthetic body, and reading what happened.

1. **A wing-beat was never counted** in the first body flight. The detector was written and tested;
   the craft did not turn it on (`bodyConfig()` was missing). It does now, and only while an animal
   is the player.
2. **Full nose-up stalled the Pteranodon, over and over.** Its range of attitude reached past the
   stall. A full lean back is now its slowest clean flight (10 m/s) and no more; the flare adds
   camber and a further 1.5 m/s.
3. **It could not leave flat ground or the sea.** A vault and a burst of beats sank back. Thrust is
   now muscle power over airspeed, with the induced speed of a hover in the divisor so that it is
   finite at a standstill, and the body steepens when slow so that the beats hold it up. Tested: a
   vault alone is a hop of 2.4 m; a vault with its burst of beats is ten metres up ten seconds on.
4. **Rising air stood upright in a seven-metre wind** and could not be circled in: the first sortie
   was carried 1.7 km out to sea. Plumes now slant with the wind they rise through; the island has
   a wake; the lee side of a slope sinks less than the windward side rises; thermals are broad
   enough to hold a 19 m circle. Offline, on the real terrain, a sortie now gains 145 m and comes
   home; in the page the keyboard flight gained 90 m and the body flight 60 m.
5. **The chase camera fell behind** (a metre behind a butterfly that should have been a quarter of
   a metre ahead of it). It now carries its smoothed animal along at a smoothed velocity.
6. **The flying clips carry the body a metre and a half above the standing clips.** The model is
   held by a body joint.
7. **Sea drops on the lens** on top of a cliff: the dolphin's wet lens came with the player. Held
   dry for a second and a half after becoming an animal.
8. **The butterfly could not land on a flower.** Five keyboard flights and three body flights went
   to the flower nearest its home, 2.6 m away, and none settled on it in ninety seconds. The first
   guess was wind; a probe of the page (`bird-probe.mjs`) showed the home garden is nearly still
   (0.3 m/s at flower height: it lies in the island's wake, among plants). The second was its
   turning circle while gliding, wider than the 1.1 m within which drawn-in wings settled it:
   true, and not all of it. The recorded track of the fifth flight (`track.json`) showed the rest:
   for 80 % of the ninety seconds it was within 2.5 m of the flower, and for a quarter of them
   directly over it, a metre too high. It cannot slow down without rising, so every pass ended
   above the flower and beyond it. Two changes: in the game, drawn-in wings now settle it on a
   flower it is beside, over, or flying at from under three metres (the last of the way is the
   animal's own); and the test player holds the flower's height and goes round again after passing
   it, with no fine control of speed, which is what a person would do. An earlier commit message
   (`b9388aa`) blames the open breeze for this; that was wrong, and is corrected here.
9. **Fifty-eight stalls and seventy-one gusts in three minutes** were published for the butterfly.
   A stall is news only for a wing that soars; a gust is told when it arrives, at most every four
   seconds.
10. **A policy counted a hint on the water as something asked in the air**, because it read the
    prompt a reaction time after it read the animal. Fixed in the policy; the game says nothing
    in the air.

The offline tests now hold each of these: `species.ts` (2, 3), `soar.ts` and `air.ts` (4),
`approach.ts` and `flowers.ts` (8).

## What the flights of 2026-12-20 showed

As on the first day: none of these was found by a test that existed beforehand. Each came from
flying the route in a page on the box (keys, Mouse Aim, a synthetic body), reading the trace it
left frame by frame, and looking at the film.

11. **The camera carried the insect's every lurch.** In the first traced flight 89 % of the
    monarch's quick up-and-down and 83 % of its quick sideways movement was in the camera. See
    "The camera".
12. **The whole breeze blew three metres over the trees.** See "The wind over a wood".
13. **A hand on a nose key was the largest cause of its bobbing** (69 mm, against 3 mm of its own
    wingbeat and 14 mm from the bay's gusts): keys now come on over an eighth of a second for the
    butterfly, and Space held holds its height. See "The camera".
14. **A body could not come down.** The synthetic body beat without a pause and leaned forward to
    descend; a lean is 0.6 of a nose key at most, and the beats and the air rising over the
    headland more than made it up: it hung thirty metres over the wood for four minutes, then rose
    to 74 m over its own lighthouse. A body keeps height with its wings (arms out to glide down,
    beats to climb): that was a fault of the test's player, and is mended there
    (`bird-fly.mjs`, `toPoint`). Its next flight folded its wings to come down while "higher than
    the flower" over ground that rises toward the hill, and went into the headland: also the
    player's, also mended (it keeps a metre and a half of air under it on the way).
15. **A body's launch sagged.** One lift of the arms took it off the rail; with the arms then left
    at the player's sides it was 0.3 to 0.7 m under the rail two seconds later, and falling: after
    the first 1.2 s arms down meant "fold", as everywhere. A game fault: `bodyLaunch`, under
    "Leaving it".
16. **Neither animal could ever be chosen at the float.** The choosing test of 2026-12-09 failed
    and its cause was not found that day. Two causes, read from that run's samples and reproduced:
    the fleet measured a swimmer's reach to the animal at the animal's own height (20 and 35 m up;
    the boarding rule allows six), so it was never in reach at all; and the Pteranodon's spot lay
    inside a moored seaplane's reach. Mended: one line of `world/Fleet.js`
    (`kernel(request)`, `14467c7`) and the two spots moved (`shared/choose.ts`, with a test against
    the fleet's own rule). See "How each is flown", Choosing.
17. **Lift-off snapped the picture's tilt** (150° a second in its first frame). See "The camera",
    From rest to flight.
18. **A film made on the box can stand still while the game does not.** The box's headless
    browser presents no picture; a film there is made from a copy of each finished frame read
    back from the card (`fly-mirror.mjs`, 04's), and under load the copies arrive late or are
    skipped. In `f-route-keys/route.mp4` the picture stands for 1.1 s at lift-off, on one
    motion-blurred frame, while the read-out in the same film goes on counting: that second is
    the capture's, not the game's (the trace of the same flight has a frame every 17 ms through
    it, and the camera moving smoothly). A film from the box shows what is in the picture, not how
    smoothly it moved; smoothness is judged from traces here, and by Lekan on the Mac.

19. **The monarch was out of its own picture for nearly half of every flight.** Found in the film
    (whole seconds of open air with no butterfly in them), then counted from the traces: under the
    bottom or over the top of the picture for 43 % of the frames of a flight by keys, 40 % by Mouse
    Aim, 65 % by body, for up to ten seconds at a time. The cause was finding 11's cure: its
    height was smoothed over seconds behind a leash of 0.32 m, and from 0.36 m the view shows
    0.2 m above it and below. No check had asked where the animal was in the picture; the first
    look at the film sheets took its absence for leaves in the way. See "The camera", In the
    picture. The route driver now asks, frame by frame.

20. **The Pteranodon's vault was never given at a steady sixty frames a second.** In the code
    since 2026-12-09, and the worst thing found: the push was worked out from the frame's time
    ("this frame, if the clock less this frame's time is under the wind-up"). Fifteen frames of a
    sixtieth of a second add up to a hair under a quarter of a second in floating point, the
    sixteenth less its own time comes to a quarter exactly, and the push was skipped: it gathered
    itself, did not leave the ground, and dropped back onto its feet. Frames of 16.7, 16.7 and
    16.6 ms did the same. Every flight of both days had been made on a box sharing its card, with
    uneven frames; it showed in one keyboard flight on the final build in a quiet minute
    (`q-keys-pteranodon`: a vault, no take-off, a landing half a second later at 2.4 m/s, which is
    a quarter of a second of free fall from standing height), and then by arithmetic. Now the
    push is remembered, not worked out (`vaultClock`). **On a quiet 60 Hz machine, which is how
    Lekan plays, the vault may have failed often before this**: unverified, since no flight was
    recorded on such a machine.
21. **An event's last read-out threw in the page** at the end of every round since 2026-12-09
    (`TypeError: s.replace is not a function`): the runner handed the interface `true` where its
    contract asks for a string. And **the flower round's test player never left its first
    flower**: it asked for one frame of a lift every 1.2 s. That was the "one flower" of both
    days' runs; the round itself was sound.
22. **The Pteranodon by Mouse Aim hardly followed an aim that was lowered** after gliding with
    the aim on the horizon. See "Mouse Aim", What it had learned.
23. **Three checks failed on a loaded box that pass on a quiet one, and one that asked for
    exactly nothing failed on five thousandths of a millimetre.** The tests' own: a movement of
    the test's hand given as so much a tick (fewer ticks, a smaller movement); a "left alone"
    test of lazy lifts flown where the air itself rises; an approach to the beach begun from
    whatever height the thermal had given. Each is mended in the tests and named where it sits.

24. **In the Moanara Isles the monarch was thrown 2.6 m in one frame beside the lighthouse.**
    The tower stands on a slope there and its foot is clear of the ground on the downhill side;
    the keep-out began at the base, so a monarch that came in under the base and then rose past
    it was inside the stonework all at once and was put outside it at once
    (`s-moanara-route-keys`, the second Moanara flight; the first had not gone that way). The
    keep-out now goes on down under the base. The same check had passed in every flight on the
    original island, where the tower's foot is on the ground.

The offline tests hold these: `camera.ts` (11, 17, 19), `air.ts` and `flowers.ts` (12),
`settings.ts` (13, 15), `choose.ts` (16), `species.ts` (20), `aim.ts` (22), `lighthouse.ts` (24).

## The monarch on the lighthouse (2026-12-20)

**Where.** The headland's lighthouse is one of the scenery additions (`src/additions/
SceneryAdditions.js`, model `lighthouse`, placed by `_placeHeadland`, marked `solid: false`). Its
gallery has a handrail: a ring 2.855 m from the tower's axis whose top is 14.152 m above the model's
base and five centimetres wide, on eight posts; the deck lies 0.83 m below it and reaches 2.7 m
out; inside is the lantern's glass at 2.0 m; outside is open air, except over the keeper's house.
The monarch sits on the rail midway between two posts, facing out: its feet on the rail's top,
the chase camera over the walkway behind it. In the home bay that is 35.0 m above the sea, on the
side that looks toward the nearest flowers (a heliconia 165 m off and 14 m lower).

**How it is found.** Nothing of the scenery is changed and nothing in the game collides with the
lighthouse any more than before. `butterfly/lighthouse.ts` knows where the rail is in the model's
own frame, and `test/arcade/bird/lighthouse.ts` holds those figures to the model file itself
(`public/models/additions/lighthouse.glb`: a ray down onto each of the eight places meets the
rail's top within a centimetre; the walkway is behind; the air in front is open). The lighthouse's
place in the world is read from the scenery's own manifest (the record the Places list reads), so
the perch is where the lighthouse is in whichever world was built.

**Home is asked, not stored.** Changing where it starts would have sent it back to the village's
flowers at the first reset: `toHome()` is what a fresh choice of it, R, leaving it and being let go
all call. So where it lives is asked each time (`module.ts` `findHome`): the rail while the
headland stands; the flower it lived on before when there are no scenery additions, when the
`headland` category is switched off, or when the world has no site for the lighthouse. The rail's
eight places are perches like any flower (`Perches.setExtras`): it can fly home and settle, and
they vanish as perches when the lighthouse does.

**Leaving it.** A beat lifts it off as from any perch: up and out along the way it faces. Three
things were added for every perch, because a body showed they were needed: nothing is settled on
in its first 1.2 s in the air; a body's dropped arms do not close its wings then (the beat that
launches it ends with the arms down, and arms down is "wings drawn in"), nor for three seconds if
the arms simply stay where that beat left them (`bodyLaunch`: the first time they move the hold is
over, and the next arms-down is the player's fold); and the perch it left is nowhere to settle
until it is 1.6 m from it. Its path and its camera are kept out of the tower's stonework and
lantern (`insideTower`): for the butterfly only.

In the page, one tap of Space and hands off: 1.3 m above the rail a second later and 2.9 m out
from it after two, still rising gently (the breeze rises over the headland at up to 1.7 m/s
there), its heading unchanged. By one lift of a synthetic body's arms: 3.3 m out and 1.4 m above
the rail after two seconds (before the three-second hold it was 0.3 to 0.7 m under the rail by
then, and falling).

**Not done.** If the headland is switched off while the player is sitting on the rail, the
monarch sits in the air where the rail was until it flies or goes home.

## Mouse Aim (2026-12-20)

After 18 Flight's separation, which its entry of 2026-12-20 in `COORDINATION/DECISIONS.md` sets
out for the aircraft: three things kept apart.

- **The aim** is a direction in the world that the hand moves (`core/aim.ts`: 0.126° a count at
  sensitivity 1, the aircraft's figure; never steeper than 66°).
- **The view** looks along the aim, at once (`shared/camera.ts`).
- **The heading** is the animal's, and the animal brings it to the aim: a turn in proportion to how
  far off the aim is, saturating at what its kind can do (the butterfly's turning rate; the
  Pteranodon's 35° of bank), and its nose leaned by how far its real path is from the aim's slope,
  keeping what it learns it needs.

What that writes is two numbers of the player's intent, `turn` and `pitch`, each within −1..1:
what a key or a lean writes. **The flight core is not touched**: it still decides speed, lift,
stamina and the stall. So an aim on the horizon does not make a Pteranodon fly level (it has no
power for that: it slows toward its least sink and is never stalled), and an aim straight up
does not make a gliding monarch climb. A beat (Space or the left button), a glide, drawn-in wings,
the flare and settling stay the player's own keys. A turn or nose key that is held takes its
channel back while it is held, and the aim is carried along so that letting go changes nothing.

It is on by default and does nothing until the player clicks the picture (the pointer is then
locked to it; Esc gives it back; so do leaving the animal, a sheet of the interface, the free
camera, and switching it off). A window that loses focus forgets every button and count.
**What it had learned, it gives up.** The Pteranodon's nose is learned slowly (its path answers
its nose over seconds). Aimed at the horizon it ends with its nose as high as it goes; an aim
then lowered ten degrees found the nose still a third up seven seconds later and the path hardly
steeper (in a page: 10.5 m/s before, 10.9 after). It now gives up a nose it had learned for a
slope the aim has left six times as fast as it learns one (`forget`): seven seconds after the
same lowering its path is 2° steeper and it is 2.8 m/s faster, and nothing pumps. Its own flying
by keys and body does not pass through this file.

**With a body.** While the pointer is locked the aim steers and a lean does not (a held key
does). A body player does not lock the pointer; if one clicks the picture, Esc gives the lean
back. Not changed: for 07's settings sheet to say, or for Lekan to ask otherwise.

`aim.ts` (31 checks) flies it on the real core: the monarch is within 10° of an aim moved a
quarter turn one second later and does not hunt; with its wings working it flies the slope the aim
has within 3 to 4°; the Pteranodon comes round in 4.3 s inside its bank, lies on the aim with
wings level, and is not pumped by an aim moved down and up; at 30, 60, 120 and 144 frames a second
the flight is the same.

## The camera (2026-12-20)

**What was wrong.** The first flight written down frame by frame (keys, lighthouse to the
flowers, 116 s; `out/r20-route-keys-1/trace.json`) showed the camera carrying 89 % of the
monarch's quick up-and-down movement and 83 % of its sideways movement: the picture shook with
it. The smoothing was there; a 9 cm leash overrode it.

**What moves a monarch quickly**, one cause at a time, on the flight core without a page
(movement quicker than 0.6 s, root mean square):

| Cause | Up and down | Sideways |
|---|---|---|
| Its own bob, wings beating steadily | 3 mm | 3 mm |
| The bay's gusts (7 m/s at ten metres) | 14 mm | 10 mm |
| Bursts tapped one and a half times a second | 34 mm | 2 mm |
| **A hand on the nose key twice a second (how level flight was held by keys)** | **69 mm** | 3 mm |
| A weave on the turn keys | 3 mm | 65 mm |

Most of the shake was the keyboard itself. Two changes to the keys, for the butterfly only: a turn
or nose key comes on over an eighth of a second (a tap of 80 ms is a small correction), and Space
held with neither nose key holds the height it has (W climbs 1.6 m/s, S dips 2 m/s; before, held
beats climbed two thirds of a metre a second and level flight meant jabbing S).

**The camera now.** It follows a smoothed animal: carried along at the animal's smoothed speed
and drawn gently to its true place, so steady flight has no lag at all. Height is smoothed long
(0.8 s, and 1.8 s to its true place): the bob of a beat, the lift of a burst and most of a gust
are up and down and stay on the insect. Place over the ground is smoothed short (0.12 s), so a
turn does not leave the camera beside it. The leash is soft (it pulls harder the further past, and
catches up with a teleport). The view's heading follows a real turn up to three times as fast as
the wander of the heading. The look point eases between the resting and the flying view. The
monarch's near view is 0.36 m behind it (it was 0.26 m; 18's rule for aircraft, "do not push a
flying camera back to look tidy", is why it is no further: by reckoning, at 0.26 m a burst of
34 mm moves the insect through about a third of the picture's height when the camera does not
follow it; at 0.36 m, a quarter). At rest on the rail the camera is higher, so the
rail's inner edge does not hide its feet.

**In the picture.** What the smoothing may not do is lose the animal. Two limits on its height
(`leashUp`, `leashDown`: 0.4 and 0.15 of the camera's distance, 14 and 5 cm in the near view) say
how far above and below its smoothed place the monarch may get before the camera is drawn after
it: softly at the limit (over a tenth of a second), harder the further past, never snapped. They
are set by the picture: in level flight it sits a third of the way from the middle to the bottom
(the way ahead is over it), and with them a dive of 2.5 m/s holds it at 0.77 of the way to the
bottom edge and a climb at 0.6 of the way to the top. Replaying the day's three recorded flights
through this camera: out of the picture for 0.1 % of the frames by keys (0.07 s at the longest),
never by Mouse Aim, 0.5 % by body (once, for 0.37 s, in a drop with the wings drawn in). Its
wingbeat (3 mm), the rise of a burst (34 mm) and a gust's shiver (14 mm) are inside the limits
and stay on the insect. What is larger is a change of its path, and the camera goes with it:
**of everything quicker than 0.6 s in those flights the camera now carries about three quarters
by keys and nine tenths by Mouse Aim and by body** (it was half, with the insect out of the
picture; and 89 % on the first day's camera, 0.26 m behind it). At a third of a metre from an
insect that climbs and dips by half a metre, a steady picture and the insect in it cannot both
be had; the further view (V) shows twice as much air and moves half as much.

**From rest to flight.** On the rail the view looks down at the monarch (28°); in flight it is
nearly level (6°). That change, and the change between the near and far views, is made as a
critically damped spring of 0.4 s (`poseEase`: from still, to still, never past; about two
seconds in all, never faster than 35° a second). With the plain ease it had before, the tilt
began at 150° a second in the first frame of lift-off, and the engine's own motion blur smeared
the picture: seen in the film of the first lift-off. Only the monarch asks for it.

`camera.ts` (29 checks): under a twentieth of the wingbeat reaches the camera, under a fifth of
the bursts, under a third of a hand's jabs; a climb over twelve seconds is followed; through a
120° turn in 0.8 s the animal stays in front of the camera; through a dive of 2.5 m/s and a climb
of 1.5 it never comes within a twentieth of the picture's edge (and without the two limits it is
under the bottom of the picture for seconds); thrown 0.8 m in a sixth of a second it never
leaves the picture and the camera goes after it no faster than it goes itself; lift-off tilts the
picture at no more than 35° a second, from still; an aim moved 60° has the view within 3° a
quarter of a second later; free look turns the view and gives it back without a snap; the same
at four frame rates. **For the Pteranodon this camera and the checkpoint's are the same
camera to the millimetre** (the old one is kept in the test, word for word, and flown beside it).

**V, C and X.** V steps the view (near, far). C, held, is free look: the mouse turns the view
round the animal and the animal is not steered; let go and it comes back in about half a second.
X, held, looks back. They are read only while an animal is the player and the free camera is not
out, so the dolphin's C, the walker's V and the Fly camera's keys are as they were.

## The Pteranodon's glide, held (2026-12-20)

"Keep the Pteranodon's excellent glide intact." Before anything else was changed, six of its
unpowered flights were recorded from the checkpoint's own code (commit `7de5276`: the core, the
air, its species file) and kept as numbers: still air; the bay's wind and gusts; a bank asked for
and released; nose up and down; wings swept and flared; a steady circle in rising air.
`test/arcade/bird/glide.ts` flies the same six from the same initial conditions on every run and
compares them number for number (to two millionths). In those traces: it sinks 1.03 m/s at 12 m/s
hands off, covers 11.6 m for each metre lost, is past 30° of bank three seconds after a lean and
at its 35° by eight, is level five seconds after letting go, and gains 199 m in two minutes of
circling in a 4.6 m/s plume. Nothing of its definition, its craft's flying, or the shared core was
changed on 2026-12-20; its keys are all-or-nothing as before; its camera is the checkpoint's.
What is new for it is only what a player may add: Mouse Aim, V, held C and X.

In the page, from one start (120 m over the bay mouth, heading up the bay, left alone) on the
checkpoint build and on the new one: 11.82 m/s through the air in both, sinking 1.18 and 1.12 m/s,
506 and 499 m over the ground in 85 and 89 s (two runs in the same gusts are never quite the same
run).

## The wind over a wood (2026-12-20)

The monarch's way from the lighthouse to the nearest flowers is up the wind (the default breeze
blows off the land) and over a wood of seven-metre trees. Until this day `canopyShelter` joined the
lifted wind profile over plants to the open one at ten metres, which gave the whole 7 m/s three
metres over those trees. It is joined at thirty metres now: a metre over the trees 3.5 m/s, three
metres over them 4.7, eight over them 6.3. A monarch cruises at 4.3 m/s. It is still a slow
crossing in the default breeze (53 to 73 s in the final runs), and that is the animal: see
"Remaining visible faults" and "What is left".

## The monarch in the ordinary breeze (2026-12-22)

**What Lekan asked.** The butterfly "is still incomplete under ordinary wind conditions": it must
begin at the lighthouse and be enjoyable to fly in the finished bay, and the normal breeze must not
carry it away from the lighthouse, keep it from nearby flowers or make returning practically
impossible. Biologically plausible; not a miniature airplane; the wind not removed; the other
flying animals and the Pteranodon's glide untouched; coordinated with 08's 19 headland flowers.

**What 08 had found** (`REQUESTS.md`, 2026-12-21 19:06 and 20:25; `08-bay/.local/firstflight/`).
In a build with 08's bay, by this file's own steering rule: on a calm day (3.5 m/s) the route
passed; on a breezy one (7 m/s, the bay's ordinary afternoon and evening) the monarch reached no
flower near the lighthouse, was "carried to 54 m and 190 m out over the sea" on the sunny haze
afternoon, and did not get home. "The breeze, not the flowers, is the difference."

### What was wrong

The same flights were flown here with no page (the island's own terrain, 08's headland as
Tidewater's scatter and 08's placement give it, the game's air and flight: `test/arcade/bird/_bay.ts`),
and the air was measured along them. A monarch flaps along at about 4.8 m/s, sinks 0.75 m/s gliding,
and came down 2 m/s at most with its nose all the way down. The bay's ordinary breeze is 7 m/s at
ten metres, blowing east across the headland. Against that:

| What the air did at a butterfly's size | Figure | Why it was wrong for an insect |
|---|---|---|
| It rose over every slope at the WHOLE breeze's speed times the slope, at any height | 1.3 to 2.5 m/s of rising air from a hand to two metres over the headland's grass | Air over ground rises at its own speed there, and the air a hand above the ground moves at a third of the breeze. The shared air is a soaring animal's (the Pteranodon flies it at fifty to two hundred metres) |
| Rising air off sun-warmed ground was as strong at two metres as at twenty | 0.7 to 1.9 m/s near the ground under a high sun (one of the island's thermals stands over the lighthouse headland) | A plume gathers speed with height; the ground stops air moving through it |
| Nothing kept the wind off low down but plants | no lee behind a bank or a knoll under forty metres; no wind shadow behind the lighthouse | A hummock ten metres upwind, and a stone tower eight metres across, are exactly where a small flier goes in a breeze |
| W held gave all of the nose-up there is | 2.4 m/s ahead, 1.6 up | Slower than the wind anywhere but the ground: it was carried backwards while it climbed |

So a monarch that left the rail on a breezy afternoon was lifted faster than it could come down
and carried east faster than it could fly west; where the wind was slack enough to fly in (a metre
or two over the ground) the air there was rising two metres a second; and at the rail, nine metres
up a tower with nothing round it, there was nowhere out of the wind to come home to. With the
air as it was, the player of `bird-bay-player.mjs` (below) fails every breezy flight offline:
carried 184 m from the tower and 15 m above the rail on the sunny haze afternoon, held 12 m over
the rail and never down to a flower in the evening and on a breezy night.

### What was changed, and on what grounds

Everything here is the butterfly's own. The shared air (`core/air.ts`), the flight core
(`core/flight.ts`) and the Pteranodon are as they were: the shared animal class gained hooks that
do nothing unless a species overrides them (`shapeAir`, `drift`, the nose-up share in `keyRamp`),
the Pteranodon overrides none (a test reads its file for it), its glide baseline holds to the
number, and its camera is the same camera. The breeze itself is not turned down: at ten metres over
open ground it is the game's 7 m/s, and a monarch still cannot fly against it there.

| Asked to be looked at | What was found and done | Grade |
|---|---|---|
| Local wind exposure; altitude-dependent wind | The wind already fell toward the ground (a log profile: 7 m/s at ten metres is 3.9 at one metre over grass, 2.5 at a hand's height). What did not follow it was the air's RISE over a slope, which used the ten-metre wind at every height. Now (`butterfly/nearAir.ts`, `nearGround`) the air rises at its own speed there times the slope it follows, and from higher up only ground of a size to match that height is felt (a two-metre hummock no longer moves the air ten metres over it). Rising air off warm ground gathers with height: nothing at the ground, half at five metres, whole from twenty | modelled (air over ground follows the ground; a plume accelerates with height). The sizes are chosen |
| Shelter near terrain | The lee of a bank (`bankLee`): ground standing above the flier within 24 m upwind at one in four or more keeps three quarters of the wind off; level ground none | modelled, as the island's own wake already was |
| Shelter near the lighthouse | The tower's wind shadow (`lighthouse.ts`, `towerShadow`): most of the breeze kept off close behind it, half by twenty metres, little at forty; narrower and weaker near its top; the stopped air against its windward wall; the keeper's house the same, lower. The speeding of the wind round its flanks is NOT modelled | modelled (the mean wake of a bluff body, the usual sizes for a cylinder; not measured for this tower) |
| Shelter near vegetation | Already there (12-09, 12-20) and needed: without the plants' own shelter the keeper's flowers stand in a 4.9 m/s wind at flower height and cannot be settled on. 08's flowering plants are now in the shelter as well as in the perches, and both are made again when the scenery's flowers change | as before |
| The ability to descend toward a flower | `butterfly/manner.ts`. Nose asked down to seven tenths: as it was (it leans forward on working wings and hurries, 5.1 to 5.3 m/s, down 0.5 to 1 m/s). From there the stroke is eased; all the way down it stops beating and draws its wings HALF in (the stoop): down 3.9 m/s, still going ahead at 4.1 and still steered, never faster than 5.6 m/s through the air. Let go, the wings are open and working within half a second. A tap of S is a dip (1 m/s down for a moment), not a stoop. Within a metre or so of the ground or the sea the stoop gives way to working wings, so S held all the way down meets the ground on its wings at 2 m/s, touches and is off again as it always did. Nothing is added: the half-drawn wing is the flight core's own `spread`, flown by its own lift and drag | modelled (fliers that flap come down by easing the stroke, and fast by flexing the wing); the shares are chosen |
| Active steering authority; aerodynamic response | W held asks 0.55 of the nose (`KEY_NOSE_UP`): 3.3 m/s ahead and 1.3 up, a climb that still makes way; Mouse Aim asks no more nose-up than W (an aim pointed steeply up stood it on its tail the same way, and the breeze took it backwards off the lighthouse's wall). Turning is what it was: the monarch's 185 degrees a second, its keys coming on over an eighth of a second so that a tap is a small correction. Rising ground flown into is now ground (`touchGround`): until now only a FALL onto the ground counted, and a monarch climbing at a slope steeper than its climb went on into the hill | the cruise and the turn are the species record's; the nose share is chosen |
| Keep aiming responsive and predictable | Under Mouse Aim the monarch holds its TRACK on the aim, not its heading (`core/aim.ts`, `crabFor`): it heads into a wind across the aim far enough that where it goes is where the aim points, up to sixty degrees. In a 3 m/s crosswind it ends within a tenth of the way to one side where before it went more than half as far sideways as ahead. The hand moves the aim exactly as before; the view still looks along the aim. The drift it corrects for starts from nothing at lift-off (no swing into the wind off the perch), and when the aim comes on or a turn key is let go the aim is set to the track it is already holding, so neither moves the animal by itself. In still air the flight is the same to the millimetre | measured in kind (insects flying near the ground hold a track against a crosswind by the ground moving under them: Srygley & Dudley 2008); the sixty degrees is chosen |
| Banking | It is not a banking animal and was not made one. It turns by turning its body (slip dies in a sixth of a second); the lean it shows in a turn is under 20 degrees in the page flights. The Pteranodon banks and is pulled round by its lift; the two are kept apart ("The two are not one animal") | measured (Jantzen & Eisner 2008), as before |
| The keeper's house | Found in the films of the first page flights: only the tower was solid for the monarch, and coming home round the lee of the lighthouse it flew through the keeper's house (one frame of the moonlit film is the dark inside of it). The house is solid for the monarch and its camera now, as the tower is (`lighthouse.ts` `insideWalls`; the block is measured from the model file, a hand's width out from its walls and roof), and the route's player sees it and goes round its far corner | measured (the model file) |
| The camera | Found in the first breezy page flight: for its third of a second of take-off the camera was told the monarch stood still, and the breeze had it out of the side of its own picture for 0.4 s. The camera is carried along at its speed from the moment it leaves its perch, and has a keep to either side like the ones above and below (never met in ordinary flight). Replayed through the camera, that flight's 0.40 s becomes 0.05 s | |

Why this is the animal and not a convenience (the grounds, with what each is):
- Monarchs flap along at 16 to 19 km/h (4.4 to 5.3 m/s) and are reported to reach about 40 km/h
  when alarmed (a 1986 news report of D. L. Gibo's field work, read at second hand); they glide at
  2.6 to 3.0 m/s with a ratio of 3.5 (Gibo & Pallett 1979). Here: 4.8 m/s level by keys, never over
  5.6 m/s even in the stoop. No dash was added.
- In head winds they flap "within a metre of the ground", or sit it out (Gibo & Pallett 1979). Small
  insects fly where their own speed is more than the wind's: near the ground and the canopy, the
  "flight boundary layer" (Taylor 1974; Srygley & Dudley 2008). That layer is what was missing
  here: the wind fell toward the ground, but the air next to the ground rose like a ridge's.
- They do not stop in the open wind to feed: the flowers a monarch can use in a breeze are the ones
  in shelter. 08 planted a lee bed for that reason, and the keeper's flowers are among plants.

### Which parts are needed

Flown offline with each part left out in turn (measured at `96e9075`, before the house was made
solid; `test/arcade/bird/bay.ts` holds the three that matter at the final commit):

| Left out | The breezy flights (9: haze, evening and a breezy night, three seeds each, by keys) |
|---|---|
| nothing | 9 of 9 |
| the near-ground air | 2 of 9 (held up over the headland on the sunny afternoon; no way home at night) |
| the tower's wind shadow | 0 of 9: the flower is reached and the rail is not |
| the plants' shelter (which it had) | 0 of 9: the flowers cannot be settled on |
| the lee of a bank | 9 of 9 (not needed by this route) |
| the stoop | 9 of 9, the flower two to four seconds later (a player's comfort, and the only fast way down in rising air) |
| W as 0.55 of the nose | 9 of 9 by keys with this player; by Mouse Aim the same limit took the flights that come at the tower a second time from 6 in 15 to 1 or 2 in 15 |

### How it is flown in a breeze

What the read-out says when the breeze is more than the monarch ("stronger than you: slack low
down and behind things") is the whole method, and it is the insect's: off the rail, S held to come
down out of the wind; low over the ground to the flowers, which stand among plants; home round the
keeper's house to the foot of the tower's sheltered side, up the wall in its wind shadow with the
nose at the rail, and Q when the rail is within reach. Blown out of the shadow, down and round
again. In a calm it flies
straight there and straight back. `tools/playtest/policies/bird-bay-player.mjs` is that method
written down once and flown twice: by `bird-bay.mjs` in a real page and by `test/arcade/bird/bay.ts`
with no page. It has what a player has (where the animal is and how it heads, its height over the
ground, the wind's direction) and ordinary controls: A D W S Space Q, each turn or nose key held for
a large change and tapped for a small one as a hand does, or Mouse Aim laid on a bearing and a
slope with the left button for the wings. It never asks for R, a warp or a debug move and has no
way to.

### Measurements

Offline (no page; five moods, three seeds each; `npx tsx test/arcade/bird/bay.ts` at `b867bbe`):

| Day | Breeze | By keys: flower, home | By Mouse Aim: flower, home | Furthest from the tower |
|---|---|---|---|---|
| calm noon, 12.6 h | 3.5 m/s | 8.0 to 8.2 s, 16 to 17 s | 9.4 to 10 s, 15 to 18 s | 16 m |
| sunny haze, 15.2 h | 7 m/s | 12.6 to 13.2 s, 21 to 24 s | 16 to 19 s, 15 to 17 s | 19 m |
| evening, 17.4 h | 7 m/s | 11.4 to 12.4 s, 19 to 21 s | 15 to 16 s, 15 to 19 s | 18 m |
| moonlit, calm, 21.6 h | 3.5 m/s | 6.8 to 7.0 s, 20 to 22 s | 8.2 to 8.4 s, 19 to 22 s | 19 m |
| moonlit, breezy (a calendar night) | 7 m/s | 11.2 to 11.8 s, 21 to 24 s | 14 to 16 s, 16 to 20 s | 18 m |

"Flower": from the beat that lifts it off the rail to rest on the plant flown at (the keeper's
nearest, 10.9 m out and 8.0 m below the rail). "Home": from the beat off the flower to rest on the
rail. Over six seeds each: 60 of 60 by keys and by Mouse Aim, none of them settling on the ground on
the way and none coming at the tower a third time; to the lee bed (39 m off, behind the knoll) and
back on the breezy days, 6 of 6. The same player on the air as it was: every breezy flight fails
(184 m from the tower on the sunny afternoon); the calm one reaches the flower in 30 s where it is 8
now.

In a page (this branch merged with `game/08-bay` `a5b6b7f` and `game/02-current` `64e189a`, on the
box, at the final game code; every run of the day, with its build, is in "Evidence of 2026-12-22"):

| Day | Breeze | By keys: flower, home | By Mouse Aim: flower, home | Furthest from the tower |
|---|---|---|---|---|
| calm noon, 12.6 h | 3.5 m/s | 8.0 s, 14.1 s | 8.5 s, 32.4 s (it came at the tower a second time) | 20.5 m |
| sunny haze, 15.2 h | 7 m/s | 12.7 s, 15.2 s | 14.9 s, 17.3 s | 17.0 m |
| evening, 17.4 h | 7 m/s | 10.7 s, 16.2 s | 14.0 s, 14.2 s | 15.8 m |
| moonlit, 21.6 h | 3.5 m/s | 6.9 s, 26.6 s | 6.8 s, 18.8 s | 15.1 m |

One flight each, every check passing; never more than 3.1 m over the rail. The first seconds differ
from flight to flight on a breezy day (the gusts are the page's own): on earlier builds of the day
the same sunny haze afternoon took 11.8, 26.2 and 28.9 s to the flower by keys and 22.3 s by Mouse
Aim, and one moonlit flight took 48.8 s to come home.

### 08's flowers as perches

`additions.flowers()` (08's answer of 12-21 17:45) is read beside Tidewater's own records, and
looked at again every two seconds: when the list changes the perches and the plants' shelter are
made again in place, a monarch at rest on a flower that has gone lifts off, and one nobody is
flying goes home. Before this a flower switched off in the Play tab kept its perch until the page
was loaded again. The home perch is where it was, with and without the flowers: the rail's side 3,
(223.37, 35.01, 135.37). In a page (`bay22-noon-perches-g`, the final build): 370 perches, 312 on
Tidewater's own 86 flowering plants and 58 on 08's 19, every one of the 19 with a perch; the
headland's flowers switched off as the Play tab switches them (`additions.setCategory`), 1.5 s
later there are 312 perches and 19 fewer plants in the shelter, the monarch that sat on one of them
is in the air, and it still lives on the lighthouse; switched on, 1.3 s later all 370 are back
where they were.

### What it does not do

- It does not make the lighthouse a calm place on a breezy day. At the rail's flank the monarch sits
  in 4.6 m/s (the tower keeps three tenths off); the instant it lifts off, the breeze has it going
  east at seven metres a second, and on a sunny afternoon the air over the windward face of the
  headland lifts it three to four metres before the stoop wins. It stays within about 30 m of the
  tower, comes down in the lee of the keeper's house and flies on from there. That is a windy
  headland; whether it is how the first seconds should feel is Lekan's (see "For a person").
- The shadow behind the tower and the house is a mean wake: no eddies, no gusts of its own, no
  speeding round the flanks. The tower's real flow would be rougher than this.
- The offline flights use the island's thermals as recorded on 12-09 and the moods' wind and sun as
  figures; the page has its own gusts and finds its own thermals. On the sunny breezy afternoon the
  page's flight by keys took longer than the offline one twice in four (26 and 29 s to the flower
  against 13 offline, held over the keeper's house by 1.8 to 3 m/s of rising air while it stooped;
  11.8 and 12.7 s the other two).
- S held is a different thing from what it was (a stoop, not a hurry). Lekan has not flown it.
- A breeze stronger than the bay's ordinary one, or from another quarter, was not flown in a page.
  The rule is general (the shadow turns with the wind; the player comes home to whichever side of
  the rail is in the lee), and offline it was only flown with the bay's wind.

## Evidence

Four kinds, kept apart. **Mechanical checks** run without a page. **Automated play** is the game
in a real browser on the box's AMD card, flown by a script: keys, a stand-in for the mouse, or a
synthetic body whose camera landmarks go through the real body-input chain. **Looked at** means
stills and films that Claude (a model, reading frames) opened and describes; a film from the box
is made from copies of frames and shows what is in the picture, not how smoothly it moved.
**For a person** is what none of that can say.

Everything of 2026-12-20 is under `.local/evidence/r20/<run>/` in the worktree (results, traces,
stills, contact sheets) and whole, with its film and samples, under
`~/tidewater-store/work/05-bird-r20/out/<run>/` on the box. The first day's is under
`.local/evidence/<run>/` and `~/tidewater-store/work/05-bird/out/` (33 folders, read on the 20th
and never written). `ledger.py` in the run's Context Dumps folder lists every run folder of the
20th with its verdict and its page errors.

### 1. Mechanical checks

At the final commit, on the Mac, each command of `tools/arcade/check.sh` run by hand with its log
kept (`.local/evidence/r20/checks-*/`; `check.sh` itself removes its logs when it passes):
| Check | Result at `c747edc` (the last change to the game's code; later commits change only this record and the tests' players) |
|---|---|
| Type check (`npx tsc --noEmit`) | clean |
| `test/unit.ts`, `test/controls.ts` | all passed |
| `test/arcade.ts` (every area on this branch) | 552 checks in 26 files, all passed |
| `test/arcade.ts bird` | 348 checks in 14 files, all passed |
| Golden signals | 23 of 23 streams byte-identical to the baseline |
| Kick v2; local assets only; flag list current (25 flags); every tool parses | all passed |
| Untracked output in the worktree | 204 MB of the 300 MB allowed |

`npx tsx test/arcade.ts bird`: 348 checks in 14 files. New on the 20th: the vault at eleven frame cadences (in `species.ts`), `glide.ts` (11: the
Pteranodon's six unpowered flights against the checkpoint's numbers), `lighthouse.ts` (39: the
rail read from the model file, and the tower's foot on a slope), `aim.ts` (31), `camera.ts` (29, with the checkpoint's camera kept
word for word beside the new one), `settings.ts` (27), `choose.ts` (10, against the fleet's own
boarding rule).

Merged without a branch (`bird-box.sh tree`, `git merge-tree`; nothing is written to any branch):
with `bodyarcade-tidewater-archipelago` `aa4cfad` and with `game/02-current` `64e189a` the type
check is clean and every arcade test of both sides passes (520 checks in 25 files and 1406 in 41,
at `413fe75` and `d3121ba`; 02's `freebody` 31 of 31). One file conflicts in each and is
generated or the harness's (`tools/playtest/lib/browser.mjs`, `docs/arcade/FLAGS.md`);
`world/Fleet.js`, which 02 and this branch both changed, merges itself.

Since the pushed checkpoint `7de5276`: nothing under `vendor/tidewater` or `apps/flight`; outside
the bird's own places only `world/Fleet.js` (the one line, labelled `kernel(request)`) and the
generated `FLAGS.md`.

### 2. Automated play (the box, AMD, a page)

Every run below is one page on the box's AMD card (`amd gcn-4`), loaded with `noCamera` and
`noSave`. "Build" is the commit the page said it was served from (`/bird-build.json`), a copy
checked byte for byte against that commit. The box was shared all day with other sessions' runs:
frame rates are what a shared card gave, not the product's.

**The monarch's route** (`bird-route.mjs`): at rest on the rail; one beat and nothing more; down
to the hill's flowers; a missed approach (flown at the flower and past it, wings not drawn in: it
does not land); round again and down on it, feet first; wings open to the sun; off again, and not
back onto the flower it left; home onto the rail; R from the air; V twice; C held and let go;
never inside the lighthouse's walls; never out of its own picture; no jump of animal or camera;
nothing asked of the player; no page error.

| Run | Build | Flown by | Verdict | To the flowers | Two seconds after the one beat | Out of its picture |
|---|---|---|---|---|---|---|
| `n-route-keys` (filmed) | `aaf2fb2` | keys | PASS, 27 checks | 60.3 s | 3.0 m out, 1.6 m above the rail | never |
| `n-route-mouse` (filmed) | `aaf2fb2` | Mouse Aim (the aim steering for 95 % of the flight) | PASS, 28 | 53.6 s | 2.8 m out, 1.7 m above | never |
| `n-route-keys-cpu3` | `aaf2fb2` | keys, the page's processor slowed threefold | PASS, 27 | 59.9 s | 2.8 m out, 1.6 m above | never |
| `q-chapter1-route-keys` | `38c4040` merged with `game/02-current`, `?journey`, a fresh profile | keys | PASS, 27 | 73.1 s | 2.7 m out, 2.5 m above | 0.1 % of frames (0.08 s) |
| `q-moanara-route-keys` (filmed) | `38c4040` merged with the archipelago | keys | 26 of 27 | 26.8 s (130 m away, 54 m down) | 3.5 m out, 2.3 m BELOW (the air falls there) | never |
| `w-moanara-route-keys` | `c747edc` merged with the archipelago (the tower's foot mended) | keys | PASS, 27 | 26.7 s | 3.0 m out, 2.7 m below | never |
| `t-route-keys` | `d02bdd1` | keys | PASS, 27 | 60.8 s | 3.1 m out, 1.5 m above | 0.2 % (0.1 s) |
| `w-route-keys` | `c747edc` (the last change to the game's code) | keys | PASS, 27 | 63.8 s | 2.8 m out, 1.6 m above | 0.1 % (0.05 s) |
| `n-bird-route-body` | `aaf2fb2` | a standing synthetic body | PASS | 107.6 s | 3.3 m out, 1.4 m above | 0.8 % (0.47 s at the longest, in a drop with the wings drawn in) |
| `h-bird-route-body-seated` | `98a75d9` (before the camera's two limits) | a seated synthetic body, framed from the waist up | PASS (the flight; that build's camera lost it for 62 % of the frames) | 115.6 s | 3.3 m out, 1.45 m above | (that camera) |
| `s-bird-route-body-seated` | `38c4040` | a seated synthetic body, on the final camera | PASS (187 lifts of the arms) | 112.2 s | 3.3 m out, 1.4 m above | 0.5 % (0.28 s at the longest) |

The one check of the Moanara run that failed asked that nothing was ever inside the lighthouse's
walls by any amount at all; held AT the lantern's wall for a quarter of a second on the way
home, the monarch was inside it by five thousandths of a millimetre (measured from the run's
trace). The check now allows a millimetre. Flown again for a clean verdict
(`s-moanara-route-keys`, same build), it failed a different check and found a real fault: finding
24. With that mended, `w-moanara-route-keys` passes all 27 (it touched the lantern's wall in eight
frames, never deeper than 0.005 mm).

**Frame cadences.** The route's pages ran at 39 to 60 frames a second with single frames of up to
100 ms; `--cpu=3` slows the page's processor threefold. Offline, `aim.ts` and `camera.ts` fly at
30, 60, 120 and 144 frames a second and `species.ts` gives the vault at eleven cadences. And in a
page with every frame told an exact time step (`bird-vault.mjs`):

| Run | Build | 60 a second exactly | 16.7, 16.7, 16.6 ms | 120, 50 and 30 a second; uneven |
|---|---|---|---|---|
| `u-vault-before-fix` | `38c4040` (the vault as it had been since 2026-12-09) | **FAIL: a vault, then a landing at 2.4 m/s; never higher than it stood** | vaults (it depends on the frame the hold ends on) | vaults |
| `u-vault-after-fix` | `d02bdd1` (the push remembered) | **vaults: off the rock and over the sea** | vaults | vaults (PASS, 7 of 7) |

**The traces compared** (the longest flight in each run; "quick" is what is faster than 0.6 s):

| | Keys (`n-route-keys`) | Mouse Aim (`n-route-mouse`) | Body (`n-bird-route-body`) |
|---|---|---|---|
| Wings beating, share of the flight | 93 % | 93 % | 58 % (and drawn in, dropping, for a quarter of it) |
| The monarch's quick up-and-down, rms | 52 mm | 24 mm | 50 mm |
| The camera's | 38 mm | 21 mm | 48 mm |
| Its quick sideways movement, rms | 41 mm | 66 mm | 25 mm |
| The view's heading, quick, rms | 1.0° | 0.7° (the view is the hand's) | 0.03° |
| Where it sits in the picture (bottom −1, top +1): 2 %, middle, 98 % | −0.75, −0.15, +0.71 | −0.72, −0.10, +0.64 | −0.79, −0.09, +0.85 |
| The camera's distance behind it | 0.29 to 0.58 m | 0.28 to 0.54 m | 0.29 to 0.56 m |

Mouse Aim flies the smoothest path of the three (half the keyboard's up-and-down): the hand asks
for a direction and the animal's own steering makes the corrections. The body's flight has the
largest single movements, its own drops. The same measures on the first camera of the day
(`r20-route-keys-1`, 0.26 m behind) and on the one that lost it (`f-route-keys`) are in the run's
`PROGRESS.md`.

**The Pteranodon.**

| Run | Build | What | Verdict |
|---|---|---|---|
| `r20-glide-checkpoint-1` | the checkpoint's code | left alone from 120 m over the bay mouth | 11.82 m/s through the air, sinking 1.18; 506 m in 85.3 s |
| `n-pteranodon-glide` (filmed) | `aaf2fb2` | the same | PASS, 6 checks: 11.82 m/s, sinking 1.19; 507 m in 83.9 s; in its picture throughout |
| `t-pteranodon-glide` | `d02bdd1` | the same, after the vault's fix | PASS, 6: 11.81 m/s, sinking 1.20; down in 83.3 s; in its picture throughout |
| `s-pteranodon-mouse` | `38c4040` | Mouse Aim: the aim moved 90° in 0.6 s; lowered 11°; raised; the left button; C; V | PASS, 14: the view on the aim a second later with the heading 10° round; never past 34° of bank, on the aim sixteen seconds on; lowered, 10.2 to 13.3 m/s; raised, slower again and not stalled; in its picture throughout |
| `t-keys-pteranodon` | `d02bdd1` | the whole keyboard flight (30 checks) | 27 of 30: vault, climb on beats (23 to 79 m), the rising air found and 84 m gained in it wings still, glide 11.84 m/s sinking 1.06, turns of 159° and 126°, 9.98 m/s nose up and 14.5 down, the crossing, the flare, a clean touch at 9.4 m/s. Failed: it touched down in the sea short of the sand (the driver flared three metres over the bay), so did not walk; and a passage clock of 02's came up |
| `v-keys-pteranodon` | `d02bdd1`, the driver flaring for the sand | the same flight again | **29 of 30: every check of the animal's own.** In the air 1.6 s after Space is let go; 23 to 83 m on beats; 90 m gained circling; glide 11.6 m/s sinking 0.9; turns of 153° and 108°; 10.5 m/s nose up, 14.8 down; **a clean landing on the sand at 10 m/s with the flare**; walks; a vault and a burst from flat ground; the sea and off it again. Failed: a passage clock of 02's ("Home to the pier") |
| `t-bird-fly` | `d02bdd1` | the whole flight by a standing synthetic body | PASS: vaulted by a squat and a stand, 23 m on beats, glide 12.8 m/s sinking 0.8, turned 142° and 69° by a lean, 60 m gained circling, crossed, flared and landed on its feet, left by both arms |
| `t-bird-seated` | `d02bdd1` | the whole flight by a seated synthetic body (the one that had no clean landing on 2026-12-09) | PASS: vaulted by a beat of the arms, glide 11.4 m/s sinking 1.3, turned 146° and 76°, 60 m gained circling, crossed, flared and landed standing |
| `q-base-keys-pteranodon` | the checkpoint's code, today's driver | the same flight, for comparison | 28 of 30: landed on the sand at 9.5 m/s with the flare. Failed: nose up read 11.0 m/s for "about 10"; a passage clock of 02's |

**Choosing, the events, and the first day's failures flown again.**

| Run | Build | What | Verdict |
|---|---|---|---|
| `k-bird-choose`, `k-bird-choose-butterfly` | `c05b28b` | a synthetic dolphin swims to each animal's spot and raises both arms | PASS: offered it after 13.7 and 12.1 s, became it 1.4 s after the arms went up |
| `q-bird-event-flowers` | `38c4040` | the flower round, by body | PASS: 2 flowers, mark 1 (the round began 30 m from the flowers; one plant is in reach there) |
| `p-bird-event-warm-air` | `5eb99ac` | the warm air, by body | PASS: 44 m gained in rising air with the wings still, mark 1; no page error |
| `q-bird-butterfly-lazy` | `38c4040` | a third of a lift of the arms | PASS: 24 m up in twenty seconds while the air itself rose 29 m: nothing of its own |
| `h-bird-butterfly`, `h-bird-butterfly-seated` | `98a75d9` | the monarch's whole body flight, standing and seated | PASS: basked, lifted off, 5.2 m/s on bursts, glided, turned by a lean, settled on a heliconia where it aimed, rested, basked, came down, left by both arms |
| `r20-chapter1-bird-free-butterfly-2`, `-pteranodon-2` | `d3121ba` merged with `game/02-current`, chapter one | three minutes of free flight | PASS: 176 s in the air each; chosen by `fleet.board(id)` with nothing in the way; nothing asked |

**What failed during the day, and why** (each of these runs is kept): `r20-route-keys-1` and `-2`,
`r20-route-mouse-1` (the driver's own first checks: a tail wind counted as a teleport, a look of
0.000 as "not back", the test's mouse button left down); `r20-route-body-1`, `f-bird-route-body`,
`f-bird-route-body-seated`, `f2-bird-route-body` (findings 14 and 15); `g-bird-choose*` (16);
`f-bird-event-flowers`, `p-bird-event-flowers` (21, and the next flower 86 m off);
`h-bird-butterfly-lazy` (23); `n-pteranodon-mouse` (22), `q-pteranodon-mouse` (23);
`f-keys-pteranodon` (the driver's approach: a touch at 12.8 m/s from a dive), `q-keys-pteranodon`
(20: the vault); `f-bird-fly` and `f-bird-seated` (`7a286a4`: the Pteranodon by body: a left turn
of 19° in six seconds where 50 is asked, and no clean landing seated: neither came back on
`d02bdd1`, with the same players; two flights of each do not say which it is, the animal's
variety in gusts or a fault that comes and goes).

**2026-12-09** (33 run folders; their verdicts as read from each run's own report on the 20th):
the keyboard flights `keys-pteranodon-3` PASS, 30 checks (a clean landing on the sand at 9.5 m/s)
and `keys-butterfly-6` 15 of 16; by body `body-pteranodon-2` PASS, `b-bird-lazy` PASS,
`b-bird-event-warm-air` PASS (46 m, mark 2), `t02-bird-free-pteranodon` and `-butterfly` PASS
(176 and 143 s in the air, nothing asked); and failed that day: `body-butterfly-4`,
`b-bird-butterfly-seated`, `b-bird-butterfly-lazy`, `b-bird-event-flowers`, `b-bird-choose`,
`b-bird-seated`. All but the last are flown again and pass above; why each failed is in the
findings (8, 16, 21, 23).

### 3. Looked at

**2026-12-20** (each opened as an image and read):

- **The lighthouse as a perch, both worlds.** Eight stills each of `r20-lighthouse-look-1` (the
  original island) and `r20-moanara-lighthouse-look-2` (the Moanara Isles, where the same
  lighthouse stands elsewhere, its rail 75 m up): the tower from 34 m, the gallery from 6 m, the
  monarch on the rail from 1 m and from the side, where the chase camera rests, from above, wings
  open, the way it faces. Seen in both: its feet on the top of the rail, the open wings clear of
  the lantern, the bay beyond it. Seen and not liked: at rest the rail is a bar across the lower
  third of the picture.
- **The route, filmed.** Contact sheets of `f-route-keys` and `f-route-mouse` (`7a286a4`: the
  whole film, its first twelve seconds, the lift-off at ten frames a second). **This is where two
  faults were found**: a lift-off that stands for a second on one smeared frame (findings 17 and
  18), and whole stretches of open air with no butterfly in the picture (finding 19), which at
  first sight I took for leaves in the way. Then `m-route-keys` (`a044c4d`, the eased lift-off),
  and on the final camera `n-route-keys` and `n-route-mouse` (`aaf2fb2`: 48 frames across each
  film): the monarch is in every frame of flight, small among the trees in two or three of them;
  on the rail, away from it over the wood, on the heliconia, off it again, the lighthouse growing
  on the way home, on the rail. Frames in a fast turn of the view are smeared by the engine's own
  motion blur.
- **The Pteranodon's glide, filmed** (`n-pteranodon-glide`, 48 frames across ninety seconds): in
  the same place in its picture from 120 m over the bay mouth to standing on the ground among
  trees; wings spread throughout; nothing of the folded wing to be seen from there.
- **The folded wing** (`wing1`, 18 stills of 2026-12-09, looked at on the 20th): under "The folded
  membrane".

**2026-12-09:** the stills of every keyboard flight (`keys-*`: chosen, gathered, airborne, in the
thermal, banked, over the bay, touchdown, standing) and three sets of clips (`clips1` to
`clips3`), looked at that day while the first flights were mended.

**Not looked at:** any film of a body flight (they are not filmed; their traces are read); the
Moanara route's film (`q-moanara-route-keys/route.mp4`: made, and its trace read); anything on the
Mac's own screen, where the picture is presented directly and smoothness can be seen.

### 4. For a person

`COORDINATION/HUMAN_TEST_ADDITIONS.md`, under 05-bird, is the list, one thing to do and one thing
to look for at a time; `COORDINATION/LEKAN.md` has the eight things that are decisions. In short:
whether Mouse Aim feels right for each animal; whether the picture is steady enough at a third
of a metre, or the further view should be the first; whether a minute's crossing against the
default breeze is the butterfly he meant; whether air that lifts it off the lighthouse is a
delight or a nuisance; how the last metre onto a flower looks; whether a body's arms tire (182
lifts in three minutes, by the synthetic one); the folded wing from near. And one recording that
does not exist: a person's arms beating as wings.

### What was lost, and what is only unverified

**Confirmed lost** (looked for on 2026-12-20 and absent): the box's checkout of 2026-12-09,
`~/tidewater-store/work/05-bird/checkout/`, with its installed dependencies, and its dev server.
Nothing of evidence was in it: the commit it was a copy of is `7de5276`.
**Survives, read and not written:** that day's 33 run folders (`out/`), `snap/`, `trial/`,
`models/`, `audit/`, `tools/`, `tmp/`.
**Unverified:** who removed the checkout, and when. That the 12-09 runs were made from exactly
`7de5276` (the checkout that could have said is gone; their results agree with it).
**Made again, in a new place:** `~/tidewater-store/work/05-bird-r20/`: each copy is `git archive`
of a commit, checked byte for byte against that commit's tree (`bird-box.sh verify`), and says
what it is to the page (`/bird-build.json`, which every route result records). Nothing there was
removed by me; its size is in "What is left".

### Evidence of 2026-12-22

The same four kinds. Everything is under `.local/evidence/r20/bay22-*/` in the worktree (results,
traces, tracks, stills, a contact sheet of each film) and whole, with its film, under
`~/tidewater-store/work/05-bird-r20/out/bay22-*/` on the box. The run names end in a letter for the
build they flew: `-a` `96e9075`, `-c` `59e9424`, `-d` `8ec1768`, `-f` `e979020`, `-g` `f9d852c`,
`-i` `d76e3f6` (**the final game code**; later commits change only this record). What changed
between them: the pull-out near the ground (`59e9424`), the camera at lift-off (`8ec1768`), the
keeper's house made solid and gone round (`e979020`), the camera's keep toward itself (`f9d852c`)
and below (`d76e3f6`). The air and the manner are the same from `-a` on; the way home goes round the
house from `-f` on. A check that failed on an earlier build and was mended is left in the table as
it was flown.

**1. Mechanical** (the Mac, no page; each command of `tools/arcade/check.sh` by hand at `a46ae05`,
whose game code is the final `d76e3f6`; logs in `.local/evidence/r22/checks-a46ae057-142359/`, and
the earlier runs of the day beside it):

| Check | Result |
|---|---|
| Type check | clean |
| `test/unit.ts`, `test/controls.ts` | all passed |
| `test/arcade.ts` (every area on this branch) | 659 checks in 29 files, all passed (552 in 26 on the 20th) |
| `test/arcade.ts bird` | 455 checks in 17 files, all passed (348 in 14 on the 20th) |
| Golden signals | 23 of 23 streams byte-identical to the baseline |
| Kick v2; local assets only; flag list current (25 flags); every tool parses | all passed |
| `vendor/tidewater`, `apps/flight` | not one line changed since the checkpoint `7de5276` |

New on the 22nd: `nearair.ts` (25: the slope's rise at the air's own speed, rising air gathering
with height, the lee of a bank, the lighthouse's wind shadow, a touch of rising ground),
`manner.ts` (32: the eased stroke, the stoop and its pull-out, W as a climb that makes way, Mouse
Aim holding its track across a wind and asking no more nose-up than W, the Pteranodon given none
of it), `bay.ts` (35: the route in the finished bay in five moods by keys and by Mouse Aim, the
lee bed, the same player failing on the air as it was and with each needed part left out, perches
and shelter made again), eight more in `lighthouse.ts` (47: the keeper's house against the model
file) and seven more in `camera.ts` (36: lift-off in a breeze, a hard turn while hardly moving, the
stoop).
`glide.ts` (the Pteranodon's six unpowered flights against the checkpoint's numbers) passes
unchanged.

**2. Automated play** (the box's AMD card, a real page; `tools/playtest/policies/bird-bay.mjs`
with the player of `bird-bay-player.mjs`; `?noAudio&noCamera&noSave&birdDebug&animal=butterfly`
and the mood). A route's 21 checks (22 by Mouse Aim): chosen at rest on the rail; the day is the
one asked for; all 19 of 08's plants have perches; nothing moves in a second and a half at rest;
one beat lifts it off; it settles on a flower, on the plant it flew at, without settling anywhere
else on the way; it flies again; it settles on the rail with its feet on the rail's top; only A D
W S Space Q (and the mouse) were used; it was never carried away; neither it nor its camera was
inside the tower's walls or the house; no step between two frames that its own speed does not
explain, and no camera jump; never under the ground; in its own picture; nothing asked of the
player; no page error.

| Run | Build | Day, hands, flowers | Result |
|---|---|---|---|
| `bay22-noon-keys-i` | `bay-f50f2114` | calm noon, 12.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 8 s, home 14.1 s; at most 14.8 m from the tower and 2.7 m over the rail; out of its picture 0 % (longest 0 s); 59.5 frames a second |
| `bay22-haze-keys-i` | `bay-f50f2114` | sunny haze, 15.2 h, 7 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 12.7 s, home 15.2 s; at most 17 m from the tower and 3.1 m over the rail; out of its picture 0.5 % (longest 0.12 s); 59.5 frames a second |
| `bay22-evening-keys-j` | `bay-f50f2114` | evening, 17.4 h, 7 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 10.7 s, home 16.2 s; at most 15.8 m from the tower and 2 m over the rail; out of its picture 0 % (longest 0 s); 59.3 frames a second |
| `bay22-moonlit-keys-i` | `bay-f50f2114` | moonlit, 21.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 6.9 s, home 26.6 s; at most 14.5 m from the tower and 1.6 m over the rail; out of its picture 0 % (longest 0 s); 57.8 frames a second |
| `bay22-noon-mouse-i` | `bay-f50f2114` | calm noon, 12.6 h, 3.5 m/s; Mouse Aim; the nearest flowers (10.9 m) | PASS, 22 of 22. Flower 8.5 s, home 32.4 s (it came at the tower a second time); at most 20.5 m from the tower and 2.6 m over the rail; out of its picture 0 % (longest 0 s); 59.3 frames a second |
| `bay22-haze-mouse-j` | `bay-f50f2114` | sunny haze, 15.2 h, 7 m/s; Mouse Aim; the nearest flowers (10.9 m) | PASS, 22 of 22. Flower 14.9 s, home 17.3 s; at most 14.9 m from the tower and 2.5 m over the rail; out of its picture 0.2 % (longest 0.05 s); 59.4 frames a second |
| `bay22-evening-mouse-i` | `bay-f50f2114` | evening, 17.4 h, 7 m/s; Mouse Aim; the nearest flowers (10.9 m) | PASS, 22 of 22. Flower 14 s, home 14.2 s; at most 14.5 m from the tower and 2.1 m over the rail; out of its picture 0 % (longest 0 s); 59.2 frames a second |
| `bay22-moonlit-mouse-i` | `bay-f50f2114` | moonlit, 21.6 h, 3.5 m/s; Mouse Aim; the nearest flowers (10.9 m) | PASS, 22 of 22. Flower 6.8 s, home 18.8 s; at most 15.1 m from the tower and 1.4 m over the rail; out of its picture 0 % (longest 0 s); 59.4 frames a second |
| `bay22-noon-perches-g` | `bay-f9d852c1` | perches, noon (`?animal=butterfly&bayMood=noon`) | PASS, 18 of 18 |
| `bay22-noon-keys-a` | `bay-96e90757` | calm noon, 12.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 7.9 s, home 18.7 s (it came at the tower a second time); at most 13.5 m from the tower and 2.9 m over the rail; out of its picture 0 % (longest 0 s); 57.7 frames a second |
| `bay22-noon-keys-g` | `bay-f9d852c1` | calm noon, 12.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 8 s, home 14.4 s; at most 14.8 m from the tower and 2.9 m over the rail; out of its picture 0 % (longest 0 s); 59.4 frames a second |
| `bay22-haze-keys-c` | `bay-59e94248` | sunny haze, 15.2 h, 7 m/s; keys; the nearest flowers (10.9 m) | 20 of 21; FAIL: in flight the monarch is in its own picture. Flower 26.2 s, home 19.7 s (it came at the tower a second time); at most 22.5 m from the tower and 3.8 m over the rail; out of its picture 1.2 % (longest 0.4 s); 51.1 frames a second |
| `bay22-haze-keys-d` | `bay-8ec1768b` | sunny haze, 15.2 h, 7 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 28.9 s, home 19.6 s (it came at the tower a second time); at most 23.4 m from the tower and 4 m over the rail; out of its picture 0 % (longest 0.02 s); 52.4 frames a second |
| `bay22-haze-keys-f` | `bay-e979020d` | sunny haze, 15.2 h, 7 m/s; keys; the nearest flowers (10.9 m) | 20 of 21; FAIL: in flight the monarch is in its own picture. Flower 11.8 s, home 15.8 s; at most 16.6 m from the tower and 2.6 m over the rail; out of its picture 1.2 % (longest 0.25 s); 59.2 frames a second |
| `bay22-haze-mouse-f` | `bay-e979020d` | sunny haze, 15.2 h, 7 m/s; Mouse Aim; the nearest flowers (10.9 m) | PASS, 22 of 22. Flower 22.3 s, home 14.2 s; at most 30.5 m from the tower and 2.2 m over the rail; out of its picture 0.9 % (longest 0.13 s); 59.4 frames a second |
| `bay22-evening-keys-c` | `bay-59e94248` | evening, 17.4 h, 7 m/s; keys; the nearest flowers (10.9 m) | 20 of 21; FAIL: in flight the monarch is in its own picture. Flower 11.3 s, home 15.6 s; at most 16.4 m from the tower and 2.2 m over the rail; out of its picture 1.6 % (longest 0.32 s); 52.2 frames a second |
| `bay22-evening-keys-g` | `bay-f9d852c1` | evening, 17.4 h, 7 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 11.8 s, home 17 s; at most 16.4 m from the tower and 2.5 m over the rail; out of its picture 0.3 % (longest 0.07 s); 59.1 frames a second |
| `bay22-moonlit-keys-c` | `bay-59e94248` | moonlit, 21.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | PASS, 21 of 21. Flower 10.5 s, home 48.8 s (it came at the tower 3 times); at most 20.9 m from the tower and 1.2 m over the rail; out of its picture 0.9 % (longest 0.12 s); 42.2 frames a second |
| `bay22-moonlit-keys-g` | `bay-f9d852c1` | moonlit, 21.6 h, 3.5 m/s; keys; the nearest flowers (10.9 m) | 20 of 21; FAIL: in flight the monarch is in its own picture. Flower 6.8 s, home 37.6 s (it came at the tower a second time); at most 14.1 m from the tower and 1.6 m over the rail; out of its picture 1.9 % (longest 0.4 s); 59.2 frames a second |

The first eight rows are the final game code (`-i` and `-j`: the same build): **all four moods by
keys and all four by Mouse Aim, every check passing.** The perches were flown one build earlier
(`-g`, which differs only in how closely the camera keeps the monarch from below). Under them, the
earlier flights of the day as they were flown.

**This branch alone, at the final code** (the regressions; `tools/playtest/policies/bird-route.mjs`,
unchanged since 12-20):

| Run | What | Result |
|---|---|---|
| `bay22-base-glide-i` | The Pteranodon left alone from 120 m | PASS, 6 of 6: it glides to the surface in 83.8 s without a wingbeat, 11.81 m/s through the air sinking 1.20 (11.82 and 1.19 on 12-20; the checkpoint's 11.82 and 1.18), in its picture throughout |
| `bay22-base-pteranodon-mouse-i` | The Pteranodon by Mouse Aim (a still hand, the aim moved 90 degrees, lowered and raised, the left button's beats, held C, V) | PASS, 14 of 14, the same fourteen as on 12-20 |
| `bay22-base-monarch-i` | The monarch's route of 12-20 by keys (the old steering rule, which holds S; the old stand of flowers 165 m off; R; V; held C) | PASS, 27 of 27: at the flowers in 62.6 s, settled feet first, home on the rail's side 3, never out of its picture in 6,815 frames |

**Not flown in a page.** The box's two play slots are shared by every session and for most of the
day one was held by another session's run; these were queued and the day's work was closed with
them unflown: the lee bed (offline: 6 of 6); overcast; a breezy calendar night
(`?date=2026-12-21`; offline "moonlit, breezy": 6 of 6); the old route flown in the bay on a breezy
day; the 12-20 route by Mouse Aim on this branch alone; the perches on the very last build. None of
the flights by a synthetic body was flown again today: a body's nose comes from its lean, and
whether a lean ever reaches the seven tenths where the stroke begins to ease was not measured.
(Measured that afternoon, and the flights flown: "The completion pass", below.)

**3. Looked at** (contact sheets of the films, a frame every one and a half or two seconds, opened
and read by Claude; they show what is in the picture, not how smoothly it moved):

| Film | What is in it |
|---|---|
| `bay22-noon-keys-a` (38 s) | At rest on the rail, the monarch small in the middle; over the headland; at the heliconias and on one; off past the tower's foot; low over the bluff with the sea beyond; up the tower's stone wall, the monarch against it; the gallery; the rail. It is in every frame looked at |
| `bay22-haze-keys-c` (58 s) | The same route on the breezy afternoon. After lift-off about sixteen seconds beside the keeper's house and the tree by it, the read-out saying "stronger than you: slack low down and behind things", before it is down; then the flowers, the bluff, the wall, the rail |
| `bay22-evening-keys-c` (35 s) | Low sun and long shadows; the route entire; the monarch in every frame looked at |
| `bay22-moonlit-keys-c` (74 s; the first 60 s looked at) | The route by night, readable throughout. **One frame is the dark inside of the keeper's house, and one a wall filling the picture**: the monarch flew through the house on its way home. That is the fault mended in `e979020` |
| `bay22-noon-keys-g` (30 s; the house solid) | Calm noon: the rail; the heliconias; round the house's east end among the trees; the bluff and the sea; the tower's base, its wall, the gallery, the rail. No frame inside anything |
| `bay22-moonlit-keys-i` (44 s; the final code) | By night: the house's white wall beside it as it goes round, outside it; the moonlit sea from the bluff; up the tower's stone, leaf shadows on it, the monarch against it in ten frames; the lantern; the rail. No dark frame |
| `bay22-haze-mouse-f` (45 s; the house solid) | By Mouse Aim on the breezy afternoon: swept off the rail and down; low over the grass beside the house's wall and its doorway, outside it; the flowers; round the house's corner; the bluff; the wall; the lantern and the rail. No frame inside the house. One frame is a leaf filling the picture as it sits on the heliconia |

A film of each of the eight final flights is on the box. Of the last four flown,
`bay22-haze-mouse-j` (42 s: sunny haze by Mouse Aim on the final code) was opened: the route
entire, along the house's wall and never in it, the monarch in every frame. The sheets of
`bay22-noon-keys-i`, `bay22-moonlit-mouse-i` and `bay22-evening-keys-j` were made and not opened.

**4. For a person:** `COORDINATION/HUMAN_TEST_ADDITIONS.md`, 05-bird, the lines of 2026-12-22. In
short: whether the first seconds off the rail on a breezy afternoon are a pleasure or a fight;
whether S held (the stoop) feels like the animal coming down or like a mode; whether coming home up
the tower's sheltered side is a thing one would find without being told; whether Mouse Aim across a
wind feels like pointing where one goes.

## The completion pass (2026-12-22, afternoon)

Lekan's brief of 15:00: finish the flights left unflown, meet the monarch as an ordinary player
would, finish the body checks, review the camera and the picture, mend what is 05's and send the
rest to its owner, verify. Three commits of game code after `64d458d` (`7f6dd527`, `32c2ec6a`,
`6fefa5bb`) and one of tools (`950293c8`); nothing pushed. The decisions are in
`COORDINATION/DECISIONS.md` (15:45).

### What was found and mended

| Found | Where it was seen | What was done |
|---|---|---|
| **"Come down and settle first (or Backspace to leave from the air)" on the screen from the instant of lift-off, and again all the way up the tower coming home** | every film of the morning; in the frame-by-frame sheets it sits exactly where the monarch is when it comes down, and hid it | `FlyingAnimal.canLeave()` gave its reason whenever the animal was in the air, and the fleet shows a reason whenever a craft is within its home radius. The reason is now given for 3.5 s after the player presses Enter in the air, and otherwise not. Both animals. `Fleet.js` untouched |
| **At lift-off the monarch went to the very top of its picture, its wings cut by the edge** (out of it for 0.12 s on the breezy afternoon), and rode the side edge when swept off the rail | `dense/bay22-haze-keys-i-dense-launch.jpg`, `…noon…launch.jpg`; nine traced flights replayed through the camera: 0.90 of the way up in the calm, 1.07 in the haze, 0.80 across | The keep above is 0.3 of the camera's distance (was 0.4) and to the sides 0.45 (0.6). The same flights: 0.55 to 0.74 up, 0.68 across at most, never out |
| **Coming down, the view stayed level**: the monarch two thirds of the way down a picture of the far shore, the bed it was landing in under the bottom edge (the picture's bottom looks 35 degrees below level; it comes down at 25 to 45) | `dense/bay22-noon-keys-i-dense-launch.jpg` and `…tree.jpg`; the page's own camera in the traces | In a long descent by keys or by body the view tips down by up to 18 degrees, slowly (never over 30 degrees a second; the smoothed sink it goes by ignores a tapped S and the glide). Butterfly only: the Pteranodon's camera is frame for frame the camera it was. `FRAME_DIVE = 0` turns it off |
| **A body's lean could reach the stoop, and the stoop takes no beats** | the reader, measured: 12 degrees of lean is all of the nose and the reader's gain is 1.6, so 5.5 degrees is seven tenths and 7.5 is all of it | `manner.ts` passes a body's intent through untouched: by body the nose is the lean and the wings are the arms, as on 12-20 |
| **The read-out said a flower was "within reach" and not what to do** | read as a newcomer | The row says "· Q to settle" (the key as bound; "arms down to settle" by body), is "Rail" at the lighthouse, and the Breeze row's hint names the lighthouse when it is within thirty metres |

### The ordinary player

Three pilots fly the same route with the same keys, offline in the bay's air (the same module
that flies the page; `test/arcade/bird/bay.ts`) and in a page:

| Pilot | What it knows | Sunny, breezy afternoon and evening (7 m/s), three seeds each | Calm noon and moonlit night |
|---|---|---|---|
| reads nothing (`--knows=nothing`: the steering rule of 12-20: nose at the flower, hold the height) | the keys | **11 of 24 (twelve seeds each): 3 of 12 on the hazy afternoon, 8 of 12 in the evening.** When it fails it is carried downwind of the flowers at height and never comes down to them; when it makes it, flower in 14 to 17 s and home in 21 to 235 s | flower in 9 to 10 s, home in 7 s |
| reads the screen (`--knows=screen`) | the keys, the Breeze row, the Flower and Rail rows | 6 of 6: flower in 12 to 13 s; **home in 18 to 149 s**: it finds slack air by going low round the tower the way it is carried, 12 to 79 degrees round from the wind's line | 15 of 15 over five moods |
| knows the route (`--knows=route`, the morning's player) | where the wind comes from and that the tower's far side is slack | 6 of 6: 11 to 13 s; home in 19 to 24 s | straight home in 6 to 10 s |

In a page the pilot who reads nothing was flown once on the hazy afternoon and made it
(`qa22m-naive-haze-keys`: flower in 14.9 s, home in 22.3 s), and the 12-20 route's own pilot,
which is as blind, twice did not (below). So in a breeze the monarch is flown surely by reading
the Breeze row, and by luck otherwise: that is the finding to put to Lekan, not something a test
can settle. The hint is on the screen exactly while
it applies. What the keys do, measured (no page; `scratchpad` figures in the run's PROGRESS):

- **S tapped against S held.** Pressed 60 to 150 ms it dips 1 to 13 cm with the wings unchanged;
  200 ms 25 cm; 300 ms half a metre; 600 ms 1.5 m; a second 3 m at 3.7 m/s with the wings half in.
  Level again a tenth of a second after it is let go. There is no step between the two.
- **W.** 80 ms lifts it 8 cm; 300 ms 0.38 m; a second 1.36 m, never slower than 3.5 m/s.
- **Turning.** A held: 10 degrees in 0.10 s, 45 in 0.30 s, 90 in 0.53 s.
- **Height held.** Space held for twenty seconds: it wanders 0.32 m, airspeed 4.6 to 5.0 m/s. One
  tap of Space is 0.22 m. The glide is 2.74 m/s sinking 0.74.
- **Across a wind.** By keys the heading is held, not the track: 23, 36 and 46 degrees off the nose
  in 2, 3.5 and 5 m/s. By Mouse Aim it goes where the aim points (the morning's change).
- **The perch was tried on the rail's sheltered side** (offline): the flight to the flowers then
  takes 42 to 46 s against 13, and goes 69 to 77 m from the tower against 18. It stays where it is.

In a page, chosen through the game itself (`--choose`: the page opens as the dolphin, which swims
to the monarch's place by keys and takes it with Enter): see the table below.

### The flights that were left

Flown in a page, 05 merged with 08 `a5b6b7f` and 02 `64e189a`. "Morning's code" is game code
`d76e3f6` (`bay-f50f2114`, the box). "Final" is game code `6fefa5bb`: on the box (AMD) the copies
`bay-6fefa5bb-153625` and `base-6fefa5bb-153645`, verified byte for byte against their trees
(runs `qa22f-*`, filmed); on the Mac (Apple GPU) the trial worktree at `8af8ff04` and this
worktree (runs `qa22m-*`, no films). The Mac was used because the box had one play slot for four
sessions all afternoon (the other was held from 12:04 by another session's check): a run there
waited eighteen to forty minutes. The afternoon's changes do not touch the air or the flight,
only what is shown and said.

| Case | Run | Build | Result |
|---|---|---|---|
| The sheltered bed, sunny haze, 7 m/s, keys | `qa22-lee-haze-keys` | morning's | PASS, 21 of 21: a heliconia 39 m from the rail and 9.6 m below it in 7.6 s (the wind behind it: 7.9 m/s over the ground), settled 0.5 m off; home in 15.9 s; 38.5 m from the tower at most |
| Overcast, 7 m/s, keys | `qa22-overcast-keys` | morning's | PASS, 21 of 21: the day read from the page: overcast, 12.2 h, sea Breezy, wind 7 m/s. Flower (10.9 m off, 8 m down) in 13.2 s, home in 17.6 s, 17.1 m from the tower at most |
| `?date=2026-12-21`, keys | `qa22-night1221-keys` | morning's | PASS, 20 of 20, **and it is not a night**: the page says haze, 8.6 h, sea Breezy, night 0, wind 7 m/s. 02's `?date=` starts its clock at noon, and its calendar gives a moonlit night only to a player whose own clock is past dusk on a moon night (`progress/calendar.ts`). Flower in 12 s, home in 15.7 s |
| The real breezy calendar night (the player's clock at 21:00 on 2026-12-21: `--clock`) | `qa22m-night1221-clock-keys` | final, Mac | PASS, 21 of 21: the page says **moonlit, 21.6 h, night 1, sea Breezy, wind 7 m/s**. Flower in 10.9 s, home in 15.9 s, 15.6 m from the tower at most, never out of its picture |
| The 12-20 route (`bird-route.mjs monarch`) in the breezy bay | `qa22-oldroute-bay-haze` | morning's | **FAIL at the flowers, 24 of 27**: its own pilot is the one that reads nothing; 240 s, never nearer than 20.9 m. Home, R, V and held C pass. It is the first row of the table above, in a page. The route stays what it was: a regression test for the calm |
| The 12-20 route by Mouse Aim, this branch alone | `qa22m-base-monarch-mouse` | final, Mac | PASS, 28 of 28, never out of its picture (0.44 up and 0.63 down at most) |
| The perches | `qa22m-perches-noon` | final, Mac | PASS, 18 of 18: all 19 of 08's headland plants registered, each with a perch; switched off and on again the perches and the plants' shelter follow; a monarch at rest on a flower that is switched off lifts off it |
| The monarch chosen through the game, sunny haze, 7 m/s, keys | `qa22f-chosen-haze-keys-2` (box, filmed), `qa22m-chosen-haze-keys` (Mac) | final | PASS, 24 of 24, both: the page opens as the dolphin 48 m from the monarch's place; swum there by keys in 10.8 s (11.1); the game offers "Fly as the butterfly · Enter, or raise both arms"; Enter, and it is at rest on the rail. One beat; flower in 12.5 s (12.1); home in 14.2 s (14.7); 16.9 m from the tower at most. **From lift-off to settling the fleet's line said nothing.** Never out of its picture: 0.52 of the way up at its highest (it was 1.07 on this afternoon in the morning). Keys used: Space A S W Q D. (A first try, `qa22f-chosen-haze-keys`, never got there: the driver turned the dolphin the wrong way, `steerSign`, and swam it out to sea. The driver's fault; mended in `1620e188`.) |
| The same by Mouse Aim, evening, 7 m/s | `qa22m-chosen-evening-mouse` | final, Mac | PASS, 25 of 25: flower in 14.6 s, home in 13.8 s, 14.4 m from the tower at most; the aim steered for 97 % of its time in the air; the fleet's line said nothing; out of its picture for 0.05 s once |
| The newcomer who reads only the screen, sunny haze, keys | `qa22m-newcomer-haze-keys` | final, Mac | PASS, 22 of 22: flower in 12.2 s; **home in 56.4 s** (the pilot who knows the route: 14); never out of its picture |
| What the fleet's line says (`leave-line`) | `qa22m-leave-line-noon` | final, Mac | PASS, 17 of 17: nothing after the beat that lifts it; Enter in the air, and it says "Come down and settle first (or Backspace to leave from the air)"; five seconds on it is empty again; Backspace leaves from the air |
| The Pteranodon left alone from 120 m | `qa22m-base-glide` | final, Mac | PASS, 6 of 6: to the surface in 84.3 s without a wingbeat, 11.81 m/s sinking 1.20 (the morning: 11.81 and 1.20; the checkpoint: 11.82 and 1.18), in its picture throughout |

Flown again on the final code, and what must not have changed:

| Case | Run | Result |
|---|---|---|
| Overcast, 7 m/s, keys | `qa22m-overcast-keys` (Mac) | PASS, 22 of 22: flower in 11.8 s, home in 14.7 s, 16.4 m from the tower at most |
| The sheltered bed, sunny haze, keys | `qa22m-lee-haze-keys` (Mac) | PASS, 22 of 22: the heliconia 39 m off in 7.3 s, home in 16.5 s, 38.4 m from the tower at most |
| The 12-20 route by keys, this branch alone | `qa22m-base-monarch` (Mac) | PASS, 27 of 27, never out of its picture |
| The Pteranodon by Mouse Aim, this branch alone | `qa22m-base-pteranodon-mouse` (Mac) | PASS, 14 of 14, the same fourteen as on 12-20 |
| The 12-20 route in the breezy bay, again | `qa22m-oldroute-bay-haze` (Mac) | the same FAIL at the flowers (240 s, 19.9 m short): its pilot reads nothing |
| A standing body, on the box as well | `qa22f-body-standing` (AMD) | PASS: a heliconia in 111.8 s, home in 52 s (the Mac: 110.1 and 52.4) |

And by Mouse Aim and in the moods again, on the final code (the Mac; every check of each passing,
the monarch never out of its picture in any of them):

| Run | Day read from the page | Flower | Home | Furthest from the tower |
|---|---|---|---|---|
| `qa22m-lee-evening-mouse` (the sheltered bed) | evening, 17.4 h, 7 m/s | 39 m off in 7.0 s | 17.6 s | 38.5 m |
| `qa22m-overcast-mouse` | overcast, 12.2 h, 7 m/s | 15.6 s | 13.0 s | 14.6 m |
| `qa22m-night1221-clock-mouse` | moonlit, 21.6 h, night 1, 7 m/s | 13.4 s | 16.0 s | 14.7 m |
| `qa22m-noon-keys` | noon, 12.6 h, 3.5 m/s | 7.8 s | 5.5 s (straight home: it is calm) | 13.6 m |
| `qa22m-moonlit-keys` (`?bayMood=moonlit`) | moonlit, 21.6 h, 3.5 m/s | 6.9 s | 6.2 s | 13.6 m |
| `qa22m-evening-keys` | evening, 17.4 h, 7 m/s | 11.1 s | 15.3 s | 15.8 m |

And the last of the afternoon:

| Run | Result |
|---|---|
| `qa22m-haze-mouse` (sunny haze by Mouse Aim, Mac) | PASS, 23 of 23, **but home took 74.4 s**: 65 s of it low at the tower's foot (under "Remaining visible faults") |
| `qa22m-naive-haze-keys` (the pilot who reads nothing, in a page) | PASS, 22 of 22: flower in 14.9 s, home in 22.3 s (offline it makes the flowers in 3 of 12) |
| `qa22m-newcomer-evening-keys` | PASS, 22 of 22: flower in 11.6 s, home in 69.5 s |
| `qa22m-body-standing-bay-noon` (a synthetic standing body in the merged bay, calm noon) | PASS: 7.0 m out two seconds after one lift, a heliconia in 8.7 s, home in 14 s, left by both arms |
| `qa22f-chosen-evening-mouse` (box, AMD, filmed: chosen through the game, Mouse Aim) | PASS, 25 of 25: flower in 13.7 s, home in 14.7 s, never out of its picture. Its film, a frame a second: the route entire, no line of text over the flight, the view looking where the hand aims; the low sun washes out two or three frames by the flowers |
| `qa22f-night1221-clock-keys` (box, AMD, filmed: the calendar night) | PASS, 21 of 21: moonlit, 21.6 h, night 1, sea Breezy, 7 m/s; flower in 10.8 s, home in 17.7 s. Its film: readable throughout by moonlight, the monarch in every frame |
| `qa22f-body-seated` (box, AMD) | PASS: a heliconia in 118.1 s, home in 53.8 s |
| `qa22m-pteranodon-seated` (the Pteranodon by a seated body, Mac) | PASS: vaulted by a beat of the arms and flew the whole flight |
| `qa22m-pteranodon-body`, `-2`, `-3` (the Pteranodon by a standing body, Mac) | **FAIL, three of three, at the landing only** (under "Remaining visible faults": it is not this week's code) |
| `qa22f-pteranodon-body` (the same, box, AMD) | PASS: vaulted by body, climbed 23 m on beats, glided, turned 144 and 76 degrees, gained 60 m circling, crossed, flared and landed on its feet (clean, 10 m/s), left by both arms |

### The body

- **Does an ordinary simulated lean reach seven tenths of the nose?** The route's synthetic bodies
  (standing and seated, through the real body-input chain, in a page) lean 7 degrees: in the two
  traced flights of 12-20 (`n-bird-route-body`, `s-bird-route-body-seated`; 13,784 frames in the
  air) the nose they asked was never under −0.63. So that lean stops just short of it. The free
  flight policies lean 9 and 10 degrees, which is −0.97 and all of it. Through the reader
  (`test/arcade/bird/manner.ts`): an axis of 0.46 is −0.70 and 0.63 and over is −1, which is 5.5
  and 7.5 degrees of lean. A person leaning to come down would have gone through the eased stroke
  into the stoop within two degrees, with the arms then doing nothing. That is why a body is out of
  it (above).
- **On the final code** (`qa22m-body-standing`, `qa22m-body-seated`: this branch alone, the Mac,
  the synthetic body through the real body-input chain, every frame traced): both PASS. Off the
  rail by one lift (3.4 m out and 0.95 m above it two seconds on), down to a heliconia in 110 and
  115 s, off again, home in 52 and 58 s, left by both arms. The nose the body asked was never
  under −0.64 standing and −0.63 seated (no frame of 20,090 at seven tenths). Leaning down (the
  nose at or under −0.5, 2,684 frames): it sinks 1.15 m/s in the middle and 2.6 at the fastest
  with its wings open (0.88 to 1.00) and still turning as asked; arms down it drops at up to
  6.6 m/s. **In its own picture in every one of 20,090 frames** (on 12-20 a standing body lost it
  under the bottom edge twice, for up to half a second); 0.63 of the way up and 0.84 down at most;
  the view tipped down by up to seventeen degrees in the arms-down drops.
- **What a synthetic body cannot say, and a person must** (never to be read as a person's result):
  whether nine degrees of lean is a comfortable "all the way down"; whether the lean drifts while
  the arms beat (the synthetic one holds still); whether arms tire on the climb up the tower
  (twenty to thirty beats); whether seated leaning forward reads at all on a laptop's camera;
  whether the view tipping down in a descent helps or unsettles someone who is themselves leaning.

### The camera and the picture, looked at

Frame by frame (ten a second) from the morning's final films, opened and read; and the page's own
camera read back from the traces (every frame: where it stood and looked).

- **Launch:** above, mended. **Vertical movement:** the picture tilts at most 31 degrees a second
  (the eased change from the resting view); it never jumps.
- **Rapid turns:** in the hardest turn of the 12-20 route (179 degrees a second) the picture turns
  at 159 to 183 degrees a second with it and the monarch is 0.62 across at most; by the house's
  corner in the haze it sat at the left edge for about 0.4 s (0.93 across; 0.68 with the new keep,
  replayed). A fast turn still smears for a frame or a few (the engine's motion blur).
- **C held and V:** no frame out of the picture; the camera moves against the animal by 77 mm in a
  frame at most. The free look's first frame turns the picture 11 degrees at once: that is the
  test's hand (a mouse moved in one step), not the camera.
- **Coming down with the wings in:** in its picture throughout, low in it (0.55 to 0.68 down; 0.83
  to 0.93 at worst); the level view is mended above.
- **By the keeper's house:** outside it in every frame; the wall or a pillar fills the picture for
  several frames as it goes round; no dark frame.
- **Foliage:** through a tree's crown a leaf fills the picture and the monarch is hidden for about
  half a second (`dense/bay22-noon-keys-i-dense-tree.jpg`). Trees are not solid and are not 05's.
- **Back to the rail:** up the wall in the upper third of the picture; at the gallery it goes to
  the right edge for three or four frames behind the gallery's roof; on the rail the view comes
  round to it without a jump.
- **Evening:** strong bloom round the low sun in several frames (08's light; an observation).
- **On the final build** (`dense/qa22f-chosen-haze-keys-2-dense-launch-descent.jpg`, ten frames a
  second from the box's film, and `sheets/qa22f-chosen-haze-keys-2-coarse.jpg`, one a second):
  at lift-off the monarch goes to the upper right of the picture and is whole in it; there is no
  line of text over the flight in any frame; coming down, the horizon climbs in the picture as the
  view tips, and the keeper's roof and the grass under the monarch come into it. In every final
  flight it was in its picture in all frames, or out for a twentieth of a second once (0.44 to
  0.60 of the way up at its highest; 0.62 to 0.89 down at its lowest). **One new thing seen:** the
  read-out's Breeze row with its hint is a long strip across the lower left of the picture, and
  the monarch coming down sits just at the end of it.

### The Pteranodon's shadows

`bird-qa.mjs shadow` (`qa22-shadow-base`): the Pteranodon over the bay at 13 m/s, the near view
(9 m) and the far one (16 m), twelve consecutive frames read back from the card with the engine's
redraw periods `[1, 2, 4]` and again with every map redrawn every frame. Brightness round the
animal alternating from frame to frame: 0.13 of 255 at worst near and 0.12 far with the engine's
periods; 0.08 and 0.15 with every map every frame. **No flicker**: the difference is under the
noise, where 18 measured ±20 of 255 on an aircraft. The twelve frames of each are on the box and
their sheets in the run's folder; they are the same picture twelve times. Its glide is unchanged
(`glide.ts`, number for number).

### The passage clock over an animal

02 starts a passage when a traveller LEAVES a place, and counts a place's height by half
(`play/Passages.ts`, `kernel/places.ts`): the drowned temple, 16.5 m down with a radius of 17 m,
holds anything up to 17.5 m over the sea above it. A first probe 45 m over it
(`qa22-passage-bay`) was never in it and saw no clock, which settles nothing.
A second, 12 m over the sea above it and so inside it (`qa22f-passage-low-bay`, the final build
merged with 02 `64e189a`), flew out of it toward the pier for 46 s with its wings beating: **no
number, no passage on the bus, nothing in the `passage` state.** 02 mended it on its own branch
after the request of 12-20 (`efca2169`, `play/passages.module.ts`: "a body that asks nothing … is
never timed: no passage starts under it, and one in hand when it is boarded is put down without a
word"). On this branch alone the file is still the checkpoint's and the clock would still start;
it goes when 02 is merged. Nothing left to ask of 02.

## Stage B of the 24 December pack (2026-12-25)

Lekan's prompt 05 of the pack ("Bird · recover the original control promises": F027, F029, F031,
F032, F033, F035, F036, F037, F038, H16; F026, F028, F030, F034 to be kept intact), run by one
session with no helpers; the old 05 conversation was not running. The baseline is First Light's
candidate A (`65368d37`, which holds this branch at `eaa3b786`). Game code after `eaa3b786`:
`f019698d`, `7134795b`, `67cf4e8b`; the rest are tools, tests and this record. Nothing pushed,
merged or deployed. Decisions: `COORDINATION/DECISIONS.md`, 2026-12-25 11:15.

**Where it was tried.** Two trial commits on no branch (git plumbing only): candidate A with this
branch laid over (no conflict), and the same with 07's committed follow-up `59b3ad1b` and the few
lines 05 proposes for 07's Astra file (below). On the Mac they are the folders
`/Users/lekan/Dev/tidewater-game/05-bird-trial-A-20261225` and `…/05-bird-trial-A07-20261225`
(copy-on-write clones of candidate A's folder, which was read and never written). On the box each
is a copy of the verified copy of candidate A with the changed files laid over, verified again
byte for byte against its tree, served on 127.0.0.1, and flown on the AMD card under the play lock.

### What was found, and what was done

| | Found | Done |
|---|---|---|
| **F029** Astra's Climb and Skim did nothing for an animal | 07's `ui/astra-ui/game.ts` (`59b3ad1b`): `signal('climb')` returns false for a bird ("05 offers no aim from outside"); `descend` and `level` go through an aim that only an aircraft has | **The animals' side:** `arcade.animals = { course('climb' or 'descend'), release(), state() }` (`craft/bird/module.ts`, `shared/course.ts`, `FlyingAnimal.ask`). A course writes the two numbers of the player's intent that a key writes, so every limit of the species holds. The exact lines for 07 are a 69-line patch of one file (`REQUESTS.md`, and the run folder) |
| The animal flew on behind a menu | Under a card that pauses, an animal in hand was stepped with nobody's hand on it (07 asked on 12-20; Lekan's rule for the dolphin on 12-25) | It is held where it is, as it already was while the free camera is out, and flies on with the speed it had (`AnimalLinks.held`) |
| **F031** In the default interface a monarch's player was told nothing about the wind | 07's Astra draws no read-out (`hud.gauges`): the Breeze row, the only thing the monarch said about the air, is not on the screen there. What Astra does draw (from `59b3ad1b`): the craft's own line, and the kernel's home label | `butterfly/guide.ts`: one line (`Craft.hint`) and one mark (`Craft.homeMark`): how to settle; in a breeze stronger than it is, where the wind is from as the player sees it and "fly low" or "get behind the lighthouse"; "Sheltered side" and then "Rail" on a breezy day near the lighthouse; "Lighthouse" from far off; nothing in a calm near home. The air itself is untouched |
| **F032** The 65-second dither of 12-22 | It was not at the tower's foot but against the corner of the KEEPER'S HOUSE (5.5 to 7 m from the tower's axis), the aim into the wall. The cause is in the flight core: a monarch hanging on its wingbeats at under a metre a second was treated as a stalled glider, and its nose was swung to wherever it was drifting (up when it rose, down when it sank). No nose asked short of the stoop made it fly on | One term of `core/flight.ts`: a wing that is beating and carries the animal by its beat is not a weathervane while hardly any air goes past it level. The aim's law is as it was |
| A settling could not be taken back | Once begun it ran its whole course (up to 2.2 s, then 0.4 s on the perch) | A new beat before four fifths of it is done takes it back (`settleAborted`) |
| **F033** The wingbeat was in the picture whenever the path changed | Level, the 5 mm bob stayed inside the camera's leash. On any real climb or dip the animal rode the leash, and a sixth to a quarter of the bob rode through into the camera's own height (three traced page flights of 12-22, the beat's own phase used to find it) | `shared/camera.ts` `CamSpec.beatS`: the monarch's height is averaged over exactly one wingbeat, and carried forward at the averaged speed, before the camera is held to it; only while the wings beat |
| **F035** A first landing was a tumble unless the player knew to flare AND raise the nose | The flare alone lands it with 0.14 m/s to spare (11.32 against 11.46 m/s); nothing on the screen said how. The Mac's hard arrivals of 12-22 were the script leaning forward in its flare (offline: 18.8 m/s) | A line on the way down (`approachLine`): how to flare; flaring, to raise the nose; too fast, that a beat goes round again. **The flared flight itself is not changed**: it is one of the six flights held by `glide.ts`. What a flare that raised the nose itself would do is measured (`landing.ts`) and put to Lekan |
| **H16** | Nothing to mend: at the same airspeed the swept wing already meets a different drag, by the wing's own figures | `posture.ts` holds it |

### F029: the course, as numbers (no page)

`test/arcade/bird/course.ts`, 31 checks, on the game's own flight core.

| | Left alone | Asked to climb | Asked down |
|---|---|---|---|
| Pteranodon, from its glide | sinks 10.3 m in ten seconds | **+27.8 m in ten seconds** (3.0 m/s), 29 % of its strength; the same height TO THE MILLIMETRE as its own beat key held; then it lets go | 2.85 m/s down at 17.9 m/s (its glide: 1.03 at 12.0), exactly its own nose-down key at six tenths; lets go 8 m over the surface, and three seconds later is level at 5.9 m, sinking 0.17 |
| Monarch | sinks 0.73 m/s in a glide | **1.34 m/s up** making 3.5 m/s ahead (its own W and beat keys: 7.81 m against 7.79 m in six seconds) | **3.82 m/s down** with its wings half in (its own S key: the stoop); in air rising 2 m/s still 1.83 down; arrives 1.2 m up, never under 1.0, and skims between 1.5 and 1.6 m at 4.8 m/s to the end of its fourteen seconds |

Refused: asked down at rest; a Pteranodon on under a quarter of its strength asked to climb. A climb
on little strength stops with an eighth in hand. Taken back at once by: a nose key, the wings-in
key, the flare; a beat on the way down; the mouse moved up or down thirty counts under Mouse Aim;
a body leaning a quarter of the whole nose further than it was. Not by a body's arms hanging at its
sides. A beat given for the player is flagged and is never counted as the player's work.

### F032: the monarch at low speed (no page)

`test/arcade/bird/slow.ts`, 10 checks. Under Mouse Aim, its beat button held, flown at a wall with
the aim into it:

| The aim | Before (the flight core of `eaa3b786`) | Now |
|---|---|---|
| level, a 4 m wall | nose 50 down to 54 up, 17 swings in 21 s; never over | 10 down to 2 down, no swing; over in 7.0 s |
| 3 degrees up | 56 down to 49 up, 14 swings; never over | 6 down to 8 up; over in 5.7 s |
| 10 degrees up | 56 down to 53 up, 39 swings; never over | 1 down to 12 up; over in 5.0 s |
| 18 degrees up | 57 down to 50 up, 17 swings; over in 15.2 s | 8 to 15 up; over in 4.4 s |
| 30 degrees up | 32 down to 52 up, one swing; over in 7.3 s | 16 to 20 up; over in 4.2 s |
| 10 degrees up, a 12 m wall (the tower's) | 56 down to 53 up, 39 swings; never over | 1 down to 14 up; over in 14.5 s |
| 30 and 45 degrees up, a 12 m wall | 19 down to 47 up and over in 18.8 s; 12 to 52 up and never over | 16 to 21 up; over in 12.5 and 12.3 s |

(A swing: the nose through twenty degrees up and then twenty down, or the other way. The same aim,
law and manner in both columns; only the flight core differs: `.local/scratch25/wallbefore.mts`.)

Hanging with its nose asked ALL THE WAY up (a body leaning right back) it still stops making way,
hangs and climbs exactly as it did: that is left alone on purpose. Eased from there it is flying
ahead at three metres a second within 2.2 s whatever nose it is eased to (a second, eased to
level); before, nothing short of the eased stroke did. **Unchanged**, compared bit for bit with the
core of `eaa3b786` on one machine and held in the test to a billionth of a metre: the Pteranodon
slow, stalled and beating; the monarch gliding stalled, cruising and turning, and that hang.

What it changed that was not meant, and is said: the monarch climbs the tower's lee wall making way
now where it used to hang, so a pilot script written for the hang can fly out over the rail into
the wind. The route's pilot was mended in two places that were the SCRIPT's own (a hand turning
right round keeps turning the way it began; a corner of the house once set out for is kept), and
then: sixty offline flights of sixty (six seeds, five moods, keys and Mouse Aim). Home by keys:
5.4 to 6.8 s calm, 16.8 to 23.4 s in a breeze (it was 5.6 to 7.2 and 17.2 to 24.4). By Mouse Aim:
5.4 to 10.4 s calm, 15 to 29 s in a breeze with three flights of eighteen going round once more and
one taking 49.8 s (it was 6.4 to 22.8 and 15 to 19.6, none going round). And the experiment that
said the perch must not move to the rail's lee side ("three times as long") no longer says that:
begun there, the flight to the flowers is one to two seconds slower every time on the sunny
afternoon and, one evening flight in six, much worse (40 s). Nothing is gained by moving it; that
it would be ruinous was the hang.

### F031: a newcomer with only what the default interface shows (no page)

`test/arcade/bird/guide.ts` (17 checks: the words, the sides, the marks) and `bay.ts`. A pilot that
has the keys, the picture, the monarch's one line and its one mark, and nothing of the wind, the
place or the read-out (`bird-bay-player.mjs`, `knows: 'guide'`):

| | Flower | Home |
|---|---|---|
| calm noon, moonlit (six seeds each) | 7.0 to 8.6 s | 5.0 to 7.0 s, nothing marked |
| sunny haze, evening, moonlit breeze, 7 m/s (six seeds each) | 11.6 to 13.4 s | **15.0 to 26.0 s**; four flights of eighteen go round once more |
| the same by Mouse Aim (three seeds each) | 8.0 to 16.4 s | 5.4 to 17.4 s, never round again |

Thirty of thirty by keys and fifteen of fifteen by Mouse Aim, never more than 18 m from the tower.
On 12-22, with the read-out's Breeze row alone, home took 18 to 149 s and two or three tries. (The
pilot of that day, who goes round the tower low until the Breeze figure falls and does not look at
the mark, now finds the lee in two hazy flights of six: it read its figure while the monarch hung
in the dead air, and the monarch no longer hangs there. It is kept in `bay.ts` as a measure, not a
promise; the mark is drawn in every interface.)

### F033: the camera and the wingbeat (no page; five page flights replayed)

`test/arcade/bird/camera.ts` (51 checks): on a descent steepening by 1.5 m/s every second, 3.24 mm
of the 5 mm bob was in the camera's height and 0.13 mm is; on a climb steepening by 0.7 m/s, 1.25
and 0.18; the monarch is where it was in its picture to within a fiftieth of it; with the wings not
beating the camera is exactly where it was. Five traced page flights of 12-22 replayed through the
camera as it was and as it is: the part of the camera's height in step with the beat falls from
1.27, 3.49, 0.89, 0.92 and 1.45 mm to 0.73, 2.64, 0.15, 0.01 and 0.70 mm, which is the floor of
that measure (a flight with no wingbeat in it at all reads 0.79, 2.67, 0.10, 0.11 and 0.61: a
hand's own rhythm is in step with its beats); its lowest place in its picture is the same in all
five. The Pteranodon's camera has no such figure and is frame for frame what it was.

### F035: the Pteranodon's landing, as numbers (no page)

`test/arcade/bird/landing.ts`, 17 checks. A landing is on its feet under 11.46 m/s over the ground
and 2.6 m/s of sink.

| Approach from its glide | Touch | |
|---|---|---|
| nothing asked | 11.94 m/s, sinking 1.03 | a tumble (the ordinary miss) |
| the flare from 10 m, the nose raised over the last 3 m | 8.89, sinking 0.76 | on its feet |
| the nose raised alone | 10.31, 0.63 | on its feet |
| **the flare alone**, from 10 m or from 5 m | **11.32, 1.65** | on its feet, by 0.14 m/s |
| the flare begun under 3 m; the flare alone after a dive | 11.51; 12.64 | tumbles |
| a dive, then the flare with the nose raised from 8 m | 8.53, 1.03 | on its feet |
| the flare with the nose held DOWN (the script of 12-22) | 18.81, 3.59 | a hard arrival |
| the whole landing down a 4 m/s wind; into a 5 m/s wind | 13 over the ground; under 4 | a tumble; on its feet |
| a beat from 3 m, from 1.5 m, with the flare still held, after a dive | never touches (lowest 2.5, 1.4, 1.0 and 1.5 m); 35 m up and climbing 2.9 m/s twenty seconds on | half its strength |

The same approach with the same hands at 30, 50, 60, 90 and 144 frames a second, steady or uneven:
the same landing to within a twentieth of a metre a second. So the three hard arrivals on the Mac
against the clean one on the box on 12-22 were one script arriving differently, as was concluded
then, and "matching the hosts" is matching the approach. **For Lekan** (`LEKAN.md`): with the flare
itself raising the nose by six tenths of what the cambered wing allows, the flare alone would
arrive at 10.7 m/s, a late flare and a flare after a dive would both land, and the flare with the
nose right up would still not drop it (all of it in the flare stalled it onto the ground at 5 m/s).
It is one number (`camber.self`) and it changes one of the six held flights.

### H16: posture and the air's resistance (no page)

`test/arcade/bird/posture.ts`, 9 checks. The Pteranodon's wing swept back by the player (Q, or
arms at the sides): span 6.0 to 3.6 m, area 2.85 to 1.88 m², induced-drag factor 0.0277 to 0.0508;
profile 0.05 and body 0.0285 m² the same. **At the same airspeed the drag differs**: at 12 m/s the
swept wing drags 41 % more (31.6 N against 22.3); the same at 16 m/s (30.5 N); 9 % less at 18,
16 % less at 20, 22 % less at 24, 25 % less at 28. Flown from one start: swept it settles at 14.7
m/s sinking 1.69 against 12.0 sinking 1.03; against the bay's 7 m/s breeze the spread wing still
covers more for the height spent (6.3 m against 5.1 for each metre lost), against a 10 m/s wind
the swept wing does (3.6 against 3.5). In every case the lift is its weight and no more (259 N):
no speed is given for a posture, and nothing asks for a crouch. No defect; nothing changed.

### In a page on 2026-12-25 (the box, the AMD card; candidate A with this branch)

Every run is a script's, in a page at 15 to 30 frames a second on a machine eight sessions shared; nobody flew
any of it by hand. The builds: **A** is unchanged candidate A `65368d37` (this branch at `eaa3b786`); **T7** and
**X7** are candidate A with this branch at `7134795b` (trial commit `8d1b698b`) and the same with `game/07-glass`
`59b3ad1b` and the lines proposed for 07 (`2d03e31a`); **T** and **X** are the same two at `99185ece` (`c092b6b6`,
`d820207a`), whose game code is `67cf4e8b`: the commits after it up to `a84b3eb5` are tools and tests. Runs are
under `~/tidewater-store/work/05-bird-r20/out/` on the box; the results, logs and stills of the `t25*` runs named
here are in the day's Context Dumps folder under `runs/` (films stay on the box).

| Run | Build | What | Result |
|---|---|---|---|
| `b25a-choose-*` (four) | A | each animal chosen by a synthetic body, both worlds | pass: the Pteranodon offered after 12.4 s, the butterfly after 10.6 s; the S.6B never offered there |
| `b25a-chosen-haze-keys-legacy`, `-keys-moanara` | A | the monarch chosen through the game by keys; rail, flower, rail | 24 of 24 (flower 12.7 s, home 18.8 s); 23 of 23 (8.2 s, 23.6 s) |
| `b25a-glide-legacy`, `-moanara` | A | the Pteranodon's glide | 6 of 6 twice: 11.94 m/s sinking 1.14; 11.95 sinking 0.65 |
| `t25-m1-course-guide-wall-settle` | T7 | the course for both animals (Moanara); the breezy flight by the line and the mark; the wall; the settling (original island) | 39 of 40; the one was the driver's threshold for a descent in rising air |
| `t25-n2-astra-guide-menu-swim` | T7, X7 | Astra's buttons, the guide under 07's follow-up, the roster, the swim | Astra's and the guide's as below; the swim on T7 is not a result (the driver had handed Astra the frame mirror, which stops its keys) |
| `t25f-p1-landing-posture-astra-swim` | T, X | the landing four ways with pictures; posture; Astra's buttons in its own order; each animal by keys at its place | 32 pass, 6 fail, all six the driver's (below) |
| `t25g-q1-events-swim-astra-posture` | T, X | the two events; each animal by keys with pictures; Astra's buttons and pause; posture with pictures | 30 pass, 7 fail: the events' two are told under F038; the swim with pictures lost its keys again (four); the monarch's "Climb" was not on offer at 25 m (two, the driver's) |
| `t25g-q2-wallBEFORE-settle-wall-guide` (three films) | A, X | the wall on unchanged A; the settling, the wall and the breezy flight by the line and the mark on X | 15 pass, 2 fail: A's nose swings (the "before", as expected), and one page error of 07's key handler on X |
| `t25g-choose-pteranodon-moanara`, `-butterfly-moanara` | T | each animal chosen by a synthetic body | PASS twice (below) |
| `t25g-look-wing` | T | the Pteranodon's six poses, as played and from 2 m and 1 m, no interface drawn | 18 stills |
| `t25g-pteranodon-body` | T, original island | a synthetic standing body: vault, climb, rising air, glide, turns, crossing, flare, landing | PASS: landed on its feet, left by both arms |
| `t25g-body-standing-legacy` | T, original island | the monarch's body route of 12-20 (rail, flower, rail) on the calendar's breezy afternoon | FAIL: the flowers never reached in 260 s, home never (the same pilot fails the same way on unchanged A: the lab's run) |
| `t25g-chosen-haze-keys-legacy` | T | the monarch chosen through the game by keys; rail, flower, rail; sunny 7 m/s | 23 of 24: flower 13.4 s, home 23.2 s; the one is the route's old check that nothing is said in flight (the animal's own line is said now) |
| `t25g-haze-mouse-legacy` | T | the same day by Mouse Aim | 21 of 22 by its own checks (the same one), **but home took 70.5 s: 45 s of it stopped against the keeper's house** (below) |
| `t25g-glide-moanara` | T | the Pteranodon's glide | 6 of 6: 11.93 m/s sinking 0.65 (A: 11.95, 0.65) |
| `t25g-pteranodon-mouse-legacy` | T | the Pteranodon by Mouse Aim | 14 of 14, the checks of 12-20 |
| `t25g-q6-edge-legacy-course-menu-swim` | X, T | the terrain's limit under Astra (07's request); the course, the roster and the swim on the original island | 48 pass, 2 fail (the monarch's course on a breezy day, below) |
| `t25g-pteranodon-seated`, `t25g-body-seated-legacy` | T, original island | a synthetic SEATED body: the Pteranodon's whole flight; the monarch's route | PASS (vaulted by a beat of the arms, landed on its feet); FAIL (the flowers never reached, as standing) |
| `t25h-haze-mouse-legacy-a` | F: candidate A + `75928d45`, the box trial | the flight that stuck, on the mended code | 23 of 23: home in 18.6 s |
| `t25h-r1-flowers-noon-warm-air` (three films) | X | the two events with pictures | what a player is shown: nothing of the event ("F038, later the same day"); its flights are the driver's and the mirror's |

**F027, choosing an animal from the water.** By keys, nothing injected, T, Moanara (`t25f-p1`): the game opens as
the dolphin 60 m from the Pteranodon's place. Swum there, the Pteranodon is offered after 11.4 s ("Fly as the
Pteranodon · Enter, or raise both arms · N for the next craft") with the swimmer 5.5 m from its spot (the reach
is 5.5 m) and the next craft 19.1 m away (the S.6B; the scull 26.9 m, the M.C.72 30 m). Enter: the player is the
Pteranodon, standing on its rock. The butterfly: offered after 8.9 s at 5.4 m, the next craft 26.4 m away; Enter:
the monarch, perched on the lighthouse. On the original island under 07's follow-up (X, `t25g-q6`): 11.4 s, 5.4 m,
the S.6B 19.8 m; 9.1 s, 5.3 m, the S.6B 26.4 m; and Astra's bar is then the animal's, offering "Lift off". By a
synthetic body on T, Moanara (`t25g-choose-*`): the Pteranodon after 12.4 s at 5.4 m (the S.6B 18 m off), taken by
both arms in 1.4 s; the butterfly after 10.6 s at 5.4 m (the S.6B 25.6 m), in 1.5 s. The same two on unchanged A
in both worlds this morning. The S.6B was never offered at either place in any of these. The failure the lab met
on 2026-12-21 (the Pteranodon not offered on 06's old trial tree) was mended on 12-20 after that tree was made,
and has not come back. From Astra's roster (T7 in Moanara, T on the original island): Dolphin, Pteranodon,
Butterfly; each animal launched from Today is at rest where it lives, with no clock, number, event or passage in
ten seconds. **Twice the swim with pictures failed** (`t25-n2` on T7, `t25g-q1` on X): the driver had handed
Astra the frame mirror for its stills, and after that the keys Astra passes on to the dolphin stop arriving (the
page throws "W.KeyboardEvent is not a constructor", 07's handler; the monarch was reached after 114 s, the
Pteranodon never). It is the driver's doing, on 07's `59b3ad1b` as much as on `24986a9d`; no picture of the
swimmer at the Pteranodon's place exists from today.

**F029 under Astra (X: 07's follow-up plus the proposed lines).** Launched from Astra's own roster and Today
(`t25f-p1`, and again `t25g-q1`). "Lift off" at rest: the Pteranodon leaves its rock and gains 26.59 m (26.47)
until the climb ends by itself ("time"); the monarch 6.32 m (5.63). "Skim" from up high: the Pteranodon comes down
at 2.95 m/s (1.11 before) to 7.81 m over the surface and lets go ("reached"); the monarch at 2.22 m/s (1.72
before). While either lasts Astra shows "Descending" and offers "Level out". "Climb" from down low: 3.66 m/s up
(0.21 down before); the monarch 5.08 (1.77 before). "Level out": the course is let go ("released"). A pause from
Astra's own Escape with a descent in hand (`t25g-q1`, both animals): moved 0.00 m, the course let go ("paused"),
and resumed it flies on (the Pteranodon 11.42 m/s before, 12.32 after). In `t25g-q1` the monarch's Skim ran out
of its time 25 m up, where Astra offers only "Skim": "Climb" and "Level out" were not pressed for it in that run
(they were in `t25f-p1`). Without Astra (`t25-m1` in Moanara, `t25g-q6` on the original island): a climb of 25.65
m in 10.1 s leaving 0.72 of its strength; a turn of 46 degrees while climbing; the nose key takes it back
("player"); a card that pauses holds it and refuses a course ("The bay is held"); tired, a climb is refused;
Backspace ends it ("left"). On the original island's breezy afternoon two of the monarch's checks failed the
driver's thresholds and were not looked into further: A held for 2.5 s through a climb turned it 36 degrees (100
in Moanara; the threshold is 57), and a descent asked for at 77 m over the sea ended with its time 35 m up (it
comes down 3.2 m/s for fourteen seconds and lets go: from that high one press does not reach the ground).
**At the terrain's limit (07's request of 07:32; `t25g-q6`, X):** set down 260 m inside the limit and heading out,
each animal is told "Edge of the bay" by Astra (the Pteranodon 167 m from the limit, the butterfly 131 m) and
offered "Turn back"; pressed, it is brought round to within 4 and 8 degrees of home eighteen seconds on, and the
nearest it came to the limit was 73 m and 116 m.

**F035 in a page (X, staged 25 m over open sea at 12 m/s; `t25f-p1`, four films).**

| Case | Lines shown, and from what height | Over the surface near 1 m | Outcome |
|---|---|---|---|
| flare from 10 m, nose raised from 3 m | "Hold Shift to flare for landing" (12.9 m); "Too fast to land on its feet: hold W, or Space to go round again" (9.9 m); "Flaring: hold W to slow it" (1.9 m); "Flaring: it will land on its feet" (0.9 m) | 10.4 m/s (through the air 9.3) | on its feet at 10.2 m/s |
| flare alone | the first two, down to the surface | 12.5 m/s (through the air 11.6) | not on its feet (11.46 is the most a landing on its feet allows); then "A push will lift it off the water" |
| nothing asked | the first | 12.9 m/s | a tumble at its gliding speed; nothing lost |
| flare, then a beat from 3 m | the first two | lowest 2.27 m | round again: 20.45 m up, 0.82 of its strength left |

About 1 m/s of wind was behind it. In still air offline the first two are 8.89 and 11.32 m/s (the table above):
through the air the page and the test agree to 0.3 to 0.4 m/s; over the surface the wind is the difference. So a
flare alone lands it on its feet in still air or into the wind and not with the wind behind it, and the line then
says so and what to do. In the still at four metres the wings are spread and raised and the legs are down. The
second and third cases have no landing event in the result (the driver read it before it was published; mended);
their figures are the run's own rows. **Tracked (a synthetic standing body, T, the original island;
`t25g-pteranodon-body`):** vaulted by its legs, climbed 31 m on its beats, gained 60 m circling in rising air,
crossed 114 m, was told "Arms wide and high to flare for landing" and then "Flaring: it will land on its feet",
and landed on its feet on the ground; left by both arms. One approach, one landing: an ordinary miss and a
go-around by body were not flown.

**H16 in a page (T, staged 160 m over the sea; `t25f-p1`; again on X with pictures, `t25g-q1`).** Q held: the wing
sweeps right back and spreads again when it is let go. Spread 11.98 m/s sinking 1.03; swept 14.59 sinking 1.75;
spread again 12.13 sinking 0.99 (the second run: 11.99 and 1.03; 14.60 and 1.74; 12.11 and 0.99). Drag 22.25 N
spread and 29.89 N swept; lift 257.6 and 258.8 N against a weight of 259.0 N. Nothing is added to its speed for a
posture, and no posture is asked for. In the still of the swept wing (`t25g-q1`, `22-swept.jpg`) the animal is
seen from behind with both wings drawn back, over the sea.

**F032 in a page.** At the keeper's wall under Mouse Aim, the aim five degrees up, calm noon, the original island
(`t25g-q2`): on unchanged A the nose swung four times between 47 degrees down and 45 up before it was over the
wall after 6.6 s; on X no swing, the nose between 31 and 5 degrees down, over after 6.1 s (on T7, `t25-m1`: 10.3 s
against it, 38 down to 11 up, no swing, over in 13.1 s). Two rounds rail, flower, rail by keys at noon on X: the
flower in 7.9 and 11.8 s, home in 5.8 s twice; in the second a settling was taken back by a new beat (flying
again a third of a second later, no landing published) and then made (the same on T7).
**What is NOT mended (`t25g-haze-mouse-legacy`, T, sunny 7 m/s, the route's own Mouse Aim pilot):** leaving the
flower for home it flew to the east corner of the keeper's house and stayed there from 29 s to 74 s, within half
a metre of one place (233.5, 26.5, 134.0), a metre over the ground, beating, making 1 to 2.7 m/s through the air
and none over the ground, its nose between 41 and 6 degrees down (no swing of the old kind: never up). Its
pilot's aim lay across the corner at 25 degrees west of north and a few degrees down; its heading stayed 55 to 60
degrees to the left of the aim, at the wall. That is the aim's own law: to hold its track across a wind it heads
off the aim by asin(the wind across / its speed through the air), its speed taken as at least 1.5 m/s
(`core/aim.ts` `crabFor`). Stopped by a wall, its speed through the air is only the wind's, so any wind across
the aim over 1.3 m/s (there, 1.2 to 2 m/s in the house's lee) asks for the full sixty degrees into the wind,
which on the lee side of a building is into the building; and the nose it has learned for a slope it cannot
fly (down, at the wall's foot) runs to its limit. It left when the pilot's own rule gave up and went round again
(home 70.5 s after the flower; 13 to 18 s in four of five such flights on 12-22, 65 s in the fifth: the "dither at
the tower's foot" was this place). The pilot laid its aim through the corner because it was already inside the
margin it keeps from the house; a person would see the wall and move the mouse. But the law pins the animal
harder the longer it is held, and that is the animal's. Mended after this run was read: "The monarch held
against a wall", below.

**F033 and F031 in a page.** The breezy afternoon by the line and the mark alone (keys; T7 `t25-m1`, X7
`t25-n2`, X `t25g-q2`): flower in 13.1, 12.8 and 12.7 s, home in 14.2, 11.8 and 13.9 s. The page said "Wind from
the left, stronger than you: fly low", "Headwind, …", "Q to settle on the heliconia", "Slack air here: climb to
the rail", "Q to settle on the rail", and marked "Sheltered side" and then "Rail". In the contact sheet cut from
the film of the X flight (`runs/t25g-q2-…/sheet-guide-haze-legacy-1fps.jpg`, 34 frames, looked at): the monarch
is in every frame but the two taken inside a tree's crown; the label "Sheltered side" and then "Rail" is drawn
with its dot; Astra's pill carries the line ("Slack air here: climb to the rail") and, when the mark is out of the
picture, "Sheltered side is behind you" / "Rail is behind you"; for a second coming round the keeper's house a
wall fills the picture, and for two frames in the crown of a tree the picture is leaves and dark (faults 5 and 6
of the list below, still there). Astra's bar says "Dolphin" with "Kick" and "Dive" in this film because the
flight was begun by `?animal=`. From the traces of four flights on the final code, five times out to a flower and
home (`tools/camera_measures.py`): the monarch is in its picture in every frame; in the second and a half before a
settling the flower is in the picture for 100, 100, 100, 100 and 46 % of the time and the rail for 76, 14, 8, 8
and 3 %. **The rail is seldom in the
picture as it comes up to it from below; not mended.** The box drew these at 15 to 25 frames a second, two frames
to a wingbeat, so how much of the wingbeat is in the camera cannot be read from them: that rests on the five
flights of 12-22 replayed offline ("F033" above).

**F037.** Nothing of the model or its rig was changed. `t25g-look-wing` (T, no interface drawn) took each of six
poses as played and from two metres and one. Looked at: standing as played (the animal whole and small on its
rock, wings folded); gliding from two metres (the open wing clean, the crest and beak as they were); standing
from one metre (the folded membrane fills the picture as one creased sheet with a dark seam at the body: the
known fault, "The folded membrane"). In the stills of the flare at four metres, a descent seen from behind and at
rest on the water no fault of the model shows from the game's own camera. No camera of the game goes near enough
to show the fold, and both repairs that keep the model failed on 12-09. Not looked at: the other fourteen stills.

**F038.** The two cards are registered for 02's director (`warm-air` for the Pteranodon, `flower-round` for the
butterfly; easy, optional), and 05's runner begins, scores and ends them. There is no offline test of the two
events (the page policies `bird-event-warm-air` and `bird-event-flowers` of 12-20 are their checks). Today
(`t25g-q1`, T):
- **Through 02's director, by name** (`?events=warm-air` in Moanara, `?events=flower-round` on the original
  island, as the dolphin the game opens as): the director composed a Swim of 400 s (380 s) with the event as its
  one event, 180 s in, after a warm-up and a skill stretch, "easy". Nothing was offered in the 45 s the driver
  watched; the outing was not played to its third minute. Read in candidate A's source, not played: at that
  segment an outing whose player is not the event's body waits for them at the float ("The pteranodon lies at the
  float. Come alongside and raise both arms."), and lays the event's gate from where the animal then is
  (`director/Outing.ts`, `enterGate`). 02's later tip `ad7a6fc1` composes an animal's event only when the address
  names it and begins no outing for a free body: in the default game nothing offers either event.
- **05's own runner, The warm air** (`?birdEvent=warm-air`, the Pteranodon staged in the nearest plume 60 m up):
  one number, metres gained, 0 to 92 in 100 s; it ended by itself with mark 3; six seconds later nothing of it was
  on the screen and the animal was in free flight. The check that it "begins" failed only because the event had
  begun before the driver was listening.
- **Flower to flower** (`?birdEvent=flower-round`, the monarch on its rail, the calendar's breezy afternoon): it
  began two seconds after lift-off, showed its number, ran its 80 s and ended by itself with **0 flowers, mark
  0**: the driver's simple hand reached no flower in that wind. So the count of different flowers was NOT shown in
  a page today. Nothing of either event is in a picture: both stills are Astra's display over black (T has
  candidate A's 07, which draws the bay itself).

**F036.** A synthetic standing body flew the Pteranodon on the final code (above: PASS, landed on its feet). The
monarch's body route of 12-20 FAILS on the calendar's breezy afternoon in the bay, on this code as on unchanged
A (flowers never reached; told "Headwind, stronger than you: get behind the lighthouse" and "… fly low"): that
pilot reads no wind, and no body pilot yet flies by the line and the mark. Seated (`t25g-pteranodon-seated`,
`t25g-body-seated-legacy`): the Pteranodon PASSES (vaulted by a beat of the arms, flew the whole flight, was told
"Too fast to land on its feet: lean back, or beat your arms to go round again" and then "Flaring: it will land on
its feet", and landed on the ground on its feet); the monarch's seated route FAILS as the standing one does (the
flowers never reached in 260 s of beating into the wind). **So by a synthetic body the monarch does not get to the
flowers on a breezy afternoon in the bay. Whether a person's arms do is not known.** Offline nothing of the body's path changed except that a settling can be taken back by
lifting the arms, and that a course asked for the player is not counted as the player's beats.

**What must not have changed (F026, F028, F030, F034), on T.** The roster and a launch from Today with nothing
asked, in both worlds; the Pteranodon by Mouse Aim 14 of 14; the monarch chosen through the game and flown rail,
flower, rail by keys on the breezy afternoon; the glide 11.93 m/s sinking 0.65 in Moanara against 11.95 and 0.65
on unchanged A.

### F032, the second mend: the monarch held against a wall (`75928d45`)

`butterfly/Butterfly.ts`, `driftStep` and `WALL_HOLD_S`. The wind a monarch corrects for under Mouse Aim was the
air's movement over the last half second, and none at rest ("off a perch it finds its drift as it goes"). Now it
is also none for 0.3 s after the lighthouse's or the keeper's wall has taken speed from it: held by a wall it is
carried nowhere, so it heads where the aim points and goes along the wall; free of the wall it finds its drift
again over a second. The aim's law itself (`core/aim.ts`) is not changed, and away from a wall the figure is
computed as it was, to the last digit. The offline copy of the frame (`test/arcade/bird/_bay.ts`) calls the same
function.

`test/arcade/bird/slow.ts`, five new checks (15 in all), flown on the box in a trial of candidate A with this
commit (`05-bird-trial-A-75928d45-20261225`, trial merge `e65a834a`). The case is the page's own, turned so that
the wall is a plane: the aim laid across the wall thirty degrees off straight at it and five degrees down, the air
moving 1.34 m/s along the wall and out from it, a metre over level ground, the beat held.

| | In the ten seconds after it touches | Heading off the aim | Swings |
|---|---|---|---|
| before (three seeds) | 0.01, -0.09 and -0.13 m along the wall the aim's way | 60 degrees | none: it does not move |
| now | 24.7 m | 0 degrees | none |
| now, the wind pressing it onto the wall | 9.7 m | 0 degrees | none |

`bay.ts` on the same trial: 46 of 46 (the sixty flights in five moods by keys and by Mouse Aim, and the newcomer's;
by Mouse Aim home in 5.4 to 17.6 s). `tools/arcade/check.sh` there: 12 of 13, the one being candidate A's own sea
stack in Moanara (arcade 4,003 pass, 1 fails; types, unit 101, controls 99, golden 18 of 18, 78 flags); the suite
on the original island there, 4,039 of 4,039 in 116 files.

**In a page on the mended code** (the same box trial served on the box, the same pilot, day and address as the
flight that stuck; the trial's `.local/runs/`, copied to `runs/`):

| Run | To the flower | Home | At one place in the air (within a metre, at most) | Checks |
|---|---|---|---|---|
| `t25g-haze-mouse-legacy` (before: `99185ece`) | 16.5 s | 70.5 s, once round the tower | 45 s, at the keeper's house | 21 of 22 (the old line check) |
| `t25h-haze-mouse-legacy-a` (`75928d45`) | 15.9 s | 18.6 s, straight up the lee side | 4.2 s (its climb up the tower's wall) | 23 of 23 |
| `t25h-haze-mouse-legacy-b` (`75928d45`, the same flight again) | queued when this was written: `STATUS/05-bird.md` | | | |

One flight before and one after is not a rate: on 12-22 four flights of five came home in 13 to 18 s on the old
code too. What the offline case adds is the reason, and that the same held animal goes nowhere before and along
the wall now. The stills of these runs are Astra's display over black (candidate A's 07 draws the bay itself and
this driver hands it no mirror); in them the label "Rail" is on the picture's edge, so the mark is drawn by
candidate A's 07 as well, and only the line in the pill needs `59b3ad1b`.

### F038, later the same day: what a player is shown, the count, and one mend (`3a36f9ee`)

`t25h-r1-flowers-noon-warm-air` (X, with pictures and films; calm noon for the flower round in both worlds; the
warm air in Moanara):

- **Under the default interface nothing of either event is on the screen.** In the still taken while The warm air
  ran, in the contact sheet of the whole flower round on the original island (18 frames, five seconds apart) and in
  the still after The warm air had ended there is Astra's bar, its speed dial, its buttons and, at rest, the
  animal's own line; no number, no name of the event, no cue, no "leave it any time", no mark at the end
  (`runs/t25h-r1-flowers-noon-warm-air/05-event-warm-air-running.jpg`, `sheet-event-flower-round-noon-legacy-every-5s.jpg`,
  `06-event-warm-air-ended.jpg`). 05's runner writes all of that to `hud.number`, which Astra does not draw (03
  met the same for its regatta: `REQUESTS.md`, 2026-12-25 11:48, to 07). So in a page the scoring is clear on the
  bus and in the state, and invisible to a player of the default game. 07's.
- **The flower round counted no flower again, in both worlds, at calm noon:** the `events` plan's simple hand flies
  at the nearest perch, and off the rail that is the rail it has just left; in the film the monarch is out over
  the bay for the whole eighty seconds. The driver's, three runs running. Plan `round` (`70d28028`) flies the event
  with the pilot of `settle` instead: `STATUS/05-bird.md` has its run.
- With the mirror handed to Astra (`:pic=1`) the keys of an animal in hand were lost too this time (the page threw
  "W.KeyboardEvent is not a constructor" in each of the three plans): The warm air gained 4 m and the Pteranodon
  came down in a wood, where it had gained 92 m on T. Its figures of this run say nothing of the event.
- **One fault of the game's, mended:** six seconds after the Moanara round had ended with 0, its own figure read 1.
  A landing on a flower was added to the round's count whether or not the round was running. Since `3a36f9ee`
  (`events/bird/cards.ts`, one flag) it counts from its beginning to its end. What was published at the end was
  right before and after; what a later reader of the card found was not.

`test/arcade/bird/events.ts` (new, 16 checks, the two cards alone, no page), on the box in a trial of candidate A
with `3a36f9ee` (`05-bird-trial-A-3a36f9ee-20261225`, trial merge `c4e8cc88`): 16 of 16, types clean. A flower
settled on twice is counted once (a flower is a place a fifth of a metre across); three different flowers, the
first three times in all, are three; two, four and six flowers are the three marks; nothing is counted before the
round begins or after it ends. The warm air counts the metres risen in rising air with the wings still, not what
a beat gave, not height gained outside rising air, and sinking takes nothing back; twenty, forty-five and eighty
metres are its marks. Both are easy, ask nothing of the legs, and are nobody's peak.

### Three things about the driver's own hand

`bird-stage.mjs` hands Astra the frame mirror only where a plan asks for pictures (`:pic=1`). Where it does, the
keys Astra passes on to the dolphin stop arriving ("W.KeyboardEvent is not a constructor"), on 07's `59b3ad1b`
as on `24986a9d`: an animal already in hand still takes its keys, a swimmer does not. A start through `?animal=`
or `?birdAt=` is a test's way in: in the stills of those runs Astra's bar says "Dolphin" with "Kick" and "Dive"
and counts wingbeats as kicks, while the animal's own line is in the pill (launched from Astra's roster, or
chosen from the water, it says "Pteranodon" or "Butterfly" and offers "Lift off"). And `bird-bay.mjs` still held
that nothing is said from lift-off to settling: the animal's own line is said now, so that check failed in both
route flights of today and is mended to tell the animal's lines from anything else.

## Remaining visible faults

What a player can see that is not right, or that I could not make right. In rough order of how
soon it is met.

1. ~~For a few seconds after lift-off, near home, a line of the fleet's is on the screen:
   "Come down and settle first (or Backspace to leave from the air)".~~ **Mended on the afternoon
   of 2026-12-22** (`7f6dd527`): it is said only for 3.5 s after Enter in the air. Flown in a
   page: `qa22m-leave-line-noon`, and the line check of every `route` run.
2. **At rest on the rail the rail is a grey bar across the lower third of the picture.**
3. **The picture goes with every real climb and dip of the monarch** (three quarters of its quick
   up-and-down by keys, nine tenths by Mouse Aim and body). That is the price of keeping it in the
   picture from a third of a metre. The further view moves half as much.
4. **In a drop with the wings drawn in** (falling four or five metres a second) **the monarch can
   be under the bottom of the picture for up to half a second** (twice in 107 s by a standing
   body; 0.28 s at the longest seated). By keys and Mouse Aim it was out for a tenth of a second
   at most, in under one frame in five hundred, in the eight final flights.
5. **Low among trees, leaves hide the monarch, and a leaf the camera is inside smears across the
   picture.** The plants are not solid and are the vendored engine's.
6. **A fast turn of the view smears the picture for a frame or a few** (the engine's motion blur):
   the go-round at a flower, the turn for home.
7. **Coming down from the lighthouse takes a deliberate nose-down**: over the headland the default
   breeze rises faster than a monarch sinks. In the Moanara Isles the same launch goes out and
   DOWN (3.5 m out and 2.3 m under the rail two seconds after one beat): the air falls there.
8. **The crossing to the flowers is a minute against the default breeze** (53 to 73 s in the
   final runs; 165 m).
9. ~~A passage clock can start over a flying animal.~~ **Mended by 02** (`efca2169`) and flown
   on 2026-12-22 in the merged build (`qa22f-passage-low-bay`: no clock). On this branch alone
   the file is still the checkpoint's: it goes when 02 is merged.
10. **"The lighthouse", the Keel's place card, comes up as the monarch comes home to it.** A
    place found is the game's own; it is over the top of the picture for a few seconds.
11. **The flower round at the hill's heliconia has one plant in reach** (three flowers a third of
    a metre apart; the next plant is 86 m off): two flowers in eighty seconds by body. The round
    needs flowers nearer one another: 08's.
12. **The Pteranodon's folded wing passes through itself** (not visible from the game's cameras;
    a slit by the wrist from one metre). Under "The folded membrane".
13. ~~Not checked: the Pteranodon's own shadows.~~ **Checked on 2026-12-22** (`qa22-shadow-base`):
    twelve consecutive frames in the near and the far view, the engine's periods against every
    map every frame: no flicker (0.13 of 255 at worst, the same either way).
14. **A 404 in the console** on the stills pages only (`bird-look.mjs`; the address was not
    recorded). No route, flight or event run has it.

Added 2026-12-22, afternoon (the completion pass):

- **In a breeze the monarch is flown surely only by reading the Breeze row.** A pilot who does
  not is carried downwind of the flowers on a sunny 7 m/s afternoon in three flights of four
  (offline, twelve seeds: 3 reach them; the 12-20 route in a page: neither of two; its steering
  rule transplanted into the bay's driver, in a page: the one flight did); one who reads only
  the screen gets to them in 12 s every time and takes 18 to 149 s to find the way home (56 s in
  the page). Whether that is the right game is Lekan's to say.
- **By Mouse Aim, low and slow in the dead air at the tower's foot, it can dither**: one flight of
  five on the final code (`qa22m-haze-mouse`) spent 65 s there, half a metre up at a metre a
  second with its nose swinging between 58 degrees down and 45 up, before it climbed (the other
  four came home in 13 to 18 s). It is the slow flight of 12-09 met by a script; not changed.
- **The Pteranodon by a synthetic standing body does not land cleanly on the Mac.** Three flights
  of three on the final code touched the beach at 15.4 to 16.2 m/s (`qa22m-pteranodon-body`, `-2`,
  `-3`). The vault, the climb on beats, the glide (11.6 m/s sinking 1.14), both turns, the circle
  up to 122 m in rising air and the crossing are as they were; the script comes over its beach
  high, leans forward in its flare and is on the ground two and a half seconds later. **It is not
  this week's code:** flown against the revision of 12-20 (`bec89c0`, a detached worktree;
  `qa22m-OLD-bec89c0-pteranodon-body-2`) the same script does the same on the same machine
  (13.4 m/s); no file of the Pteranodon, of the flight core or of body-input has changed since;
  the seated body's flight passes; its glide, its keys and its Mouse Aim are to the number. On
  12-20, on the box, the standing flight landed on its feet in one run and the seated one did
  not in another. **On the box, on the final code, the same flight landed on its feet**
  (`qa22f-pteranodon-body`: PASS, clean, 10 m/s; the crossing took 82 s there and 19 s on the
  Mac, where the circle had carried it to 122 m: it arrives higher and nearer on the Mac and
  dives at its beach). So it is how the script's flight unfolds on that machine, not the animal.
  What matters is a person's landing by body, which nobody has made.
- **The read-out's Breeze row with its hint is a long strip** across the lower left of the
  picture; coming down, the monarch sits at the end of it.
- **Through a tree's crown a leaf fills the picture** and the monarch is hidden for about half a
  second; by the keeper's house a wall or a pillar fills it for several frames.
- **At the gallery, coming home,** it goes to the right edge of the picture for three or four
  frames behind the gallery's roof.
- **Evening: strong bloom round the low sun** (08's light).
- **By keys the heading is held across a wind, not the track** (23 to 46 degrees of drift in 2 to
  5 m/s); Mouse Aim holds the track.
- **The view tips down in a long descent** (new this afternoon): right or wrong is a person's
  call; `FRAME_DIVE = 0` turns it off.

Added 2026-12-22 (the monarch in the bay's breeze):

- **The first seconds off the rail on a breezy day are the wind's.** The breeze has it going east
  at seven metres a second within a third of a second of lift-off, and on a sunny afternoon the
  air over the headland lifts it three to four metres; it comes down in the lee of the keeper's
  house, between 4 and 22 s later in the page flights (4 to 8 s in the four breezy flights on the
  final code). It is not carried away (23.4 m from the
  tower at most by keys, 30.5 m by Mouse Aim), and the camera keeps it in the picture now.
- **Stopped against the tower's wall it hangs on its wingbeats and backs off the wall.** With no
  speed and its nose up, a monarch's beats lift it and lean it backwards (the flight core's slow
  flight, as built on 12-09); coming home up the wall it can drift off and have to come in again:
  14 to 19 s home in six of the eight final flights, 27 and 32 s in two; 49 s once on an earlier build. A climbing circle in
  the tower's lee was tried offline: steadier by keys (13 to 27 s), worse by Mouse Aim, not flown
  in a page; the player's rule is still the wall.
- **The tower's and the house's wind shadow is a smooth one.** No eddies and no speeding round the
  flanks; the house is a drum for the wind and a block for the monarch.
- **Only the lighthouse and the keeper's house are solid for it.** Trees, the stone of the bay
  and every other building are still air to a monarch.
- **Out of its picture for up to an eighth of a second** now and then (0.5 % of the frames of one of
  the eight flights on the final code, 0.12 s at the longest; a twentieth of a second in another;
  none in the other six).

## What the other prompts need

- **07 Glass.** The settings table of 2026-12-20 03:21 in `REQUESTS.md` stands unchanged
  (`mouseAim`, `aimSensitivity`, `aimInvertY`, the eleven bindings with `lookBack`, labels and
  help text). Choosing: call `fleet.board('pteranodon' | 'butterfly')`; the two spots on the
  water are a stand-in until you do. One thing to say on the sheet: while the pointer is locked,
  the aim steers and a lean does not.
- **08 (the world).** Flowers within a monarch's reach of the lighthouse, or more than one plant
  at the hill's stand, would make the first flight shorter and the flower round a round. The
  lighthouse is read from `additions.manifest()` and its model file: if the model changes,
  `butterfly/lighthouse.ts` (`RAIL`) and `test/arcade/bird/lighthouse.ts` say at once.
- **02 The Current.** The passage clock (above). The animals are `chapter: 0` and the route
  passes on a fresh chapter-one profile merged with `game/02-current` (27 checks). The flower
  round has `ready()` for a runner with no gate; your director's gate should stand among flowers.
- **06 Sound.** `bird:land` can be `on: 'lighthouse'` (`plant: 'lighthouse rail'`); `Surface` has
  `'lighthouse'`. A `bird:vault` is always followed by `bird:takeoff` now.
- **09 Lab.** `bird-box.sh` (deletes nothing; a copy is a commit, verified); `pictureOf` in
  `bird-route.mjs`; the caveats under "What the flights of 2026-12-20 showed", 18; a movement of
  a test's hand must be so much over so long, not so much a tick.
- **00 Keel / 10 First Light.** Two commits labelled `kernel(request)`: `154c4fd` (the flap
  detector wired in `pipeline.ts`, 2026-12-09) and `14467c7` (one line of `world/Fleet.js`,
  2026-12-20). Merging with the archipelago, with 02 and with 18 conflicts only in
  `tools/playtest/lib/browser.mjs` and the generated `docs/arcade/FLAGS.md`.
- **18 Flight.** Followed: V the view, C held free look, X held look back, a camera not pushed
  back. Not taken: your shadow periods (they act on aircraft).

Added 2026-12-22: **08** has its answers in `REQUESTS.md` (its flowers are read by
`additions.flowers()`; the route in its moods). If 08 moves the lighthouse or the keeper's house,
nothing here holds a position: the tower, the rail, the house's block and the wind shadow are all
taken from the scenery's own placement record. **09**: the bay route's driver and player are
`bird-bay.mjs` and `bird-bay-player.mjs` (a plain module; the offline test imports the same one);
`bird-route.mjs` is unchanged and is the old way of flying it (it holds S, which is now a stoop).
**10 First Light**: merging with 08 and 02 conflicts only in the generated `docs/arcade/FLAGS.md`.
**07**: the monarch's help text changed in one place (S: "a tap dips, held it stoops with its wings
half in"). **06**: nothing new to bind; a stoop has no wingbeats.

## What is left

- **The murre**: deferred by Lekan; `murre/README.md` says what its scan needs.
- **The folded membrane**: re-modelling, or accepting.
- **A person**: everything under "For a person", and a recording of real arms beating as wings.
- **Flowers nearer the lighthouse**, or a gentler default breeze for the animals, if a minute's
  crossing is not what was meant (Lekan's to say; `LEKAN.md`).
- **The resting view on the rail**, and whether the near or the far view is the first.
- **The passage clock over an animal** (02).
- **On the box, left where it is** (nothing was deleted; Lekan's word is needed to remove any of
  it): `~/tidewater-store/work/05-bird-r20/`, 7.4 GB in all: eighteen copies of commits in
  `trees/` (278 MB each; one holds the installed dependencies the rest link to), nine `toolsets/`
  (63 MB), `out/` (75 run folders, 2.0 GB: every run of the 20th with its film and samples) and
  `tmp/`. `bird-box.sh status` gives the list. Twelve of the run folders are empty (runs that
  could not start, gave up waiting for a play slot, or that I stopped while they waited); they
  are named in the run's `PROGRESS.md`. Every server of mine there is stopped. The box had 36 GB
  free at the end. On the Mac: a full bundle of the branch (208 MB), made by mistake for a small
  one, was moved out of the worktree to `/Users/lekan/Dev/tidewater-game/05-bird-backups/`; the
  small ones in `.local/` are enough.
- **From 2026-12-22:** Lekan's own flight in the bay's breeze (the lines in
  `HUMAN_TEST_ADDITIONS.md`); whether the home perch should be on the rail's sheltered side on a
  breezy day (it was left exactly where it is); a rougher, truer wake behind the tower; trees and
  the bay's stone as things a monarch cannot fly through.
- **On the box and the Mac, left where it is on 2026-12-22** (nothing was deleted; Lekan's word is
  needed to remove any of it): `~/tidewater-store/work/05-bird-r20/` is 12 GB now (7.4 on the
  20th): thirteen more copies of commits in `trees/` (seven `bay-*`, the merged build as it grew
  through the day, and six `base-*`; 280 MB each), nine more `toolsets/`, and twenty-eight `bay22-*`
  run folders in `out/` (520 MB with their films). Six of those are empty: runs I stopped while
  they waited for a slot because their build had been superseded (`bay22-haze-keys-a`, `-b`, `-g`,
  `bay22-evening-keys-d`, `-e`), and one stopped to let a regression go first (`bay22-haze-mouse-i`; it
  was flown afterwards as `-j`). Every
  server of mine there is stopped. The box had 380 GB free. On the Mac: the trial worktree
  `/Users/lekan/Dev/tidewater-game/05-bird-trial-bay` (280 MB), 152 MB of films and 7 MB of
  contact sheets in the day's Context Dumps folder, and about 45 MB of fetched results, logs and
  small bundles of the branch (one per milestone, none removed) in `.local/` (265 MB in all, of the
  300 allowed).
- **From the afternoon of 2026-12-22:** Lekan's own flight (the list of 16:46 in
  `HUMAN_TEST_ADDITIONS.md`), above all a first flight on a breezy afternoon with nothing but the
  screen; a real body, standing and seated (no synthetic run stands for one); whether the view's
  tip in a descent stays; whether the read-out's hint should be shorter. On the box, left where
  they are: four more copies of commits in `trees/` (`bay-` and `base-6fefa5bb`), three more
  `toolsets/`, the run folders `qa22-*` and `qa22f-*` with their films, `qa22-sheets/`, and five
  chain scripts in `tmp/`. On the Mac: `/Users/lekan/Dev/tidewater-game/05-bird-backups/qa22m-runs/`
  (the afternoon's page flights there; the two body runs are 70 MB each).
- **Nothing is pushed, merged or deployed.** `origin/game/05-bird` is `64d458d` (Lekan pushed it);
  the afternoon's commits are local.
